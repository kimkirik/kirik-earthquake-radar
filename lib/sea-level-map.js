import {WARMING_HORIZONS, WARMING_TEMPERATURES, warmingProjection, warmingTerrainLevels} from '../public/sea-level/warming.mjs';
import {EXPERIMENTS, SCENARIOS, selectedLevels, additionalWaterLevels, projectionAt, projectionRange, projectionBands} from '../public/sea-level/core.mjs';
import {LONG_SOURCES, LONG_SCENARIOS, longTermProjection, longTermTerrainLevels} from '../public/sea-level/long-term.mjs';
import {terrainRegion, ELEVATION_SOURCES} from '../public/sea-level/elevation.mjs';
import {regionalCell, increasingProjection, createRegionalLoader} from '../public/sea-level/regional.mjs';

import {SEA_LEVEL_HTML, SEA_LEVEL_CSS, SEA_COASTS} from './sea-level-ui.js';
import {mountSeaLevelOverview} from './sea-level-overview.js';

export function prepareSeaLevelPanel(document) {
  const panel = document.getElementById('seaLevelPanel');
  if (!panel) throw Error('해수면 화면이 오래되었습니다. 새로고침 후 다시 열어 주세요.');
  // The lazy controller brings its own matching controls, including on an older open page.
  panel.innerHTML = SEA_LEVEL_HTML.slice(SEA_LEVEL_HTML.indexOf('>', SEA_LEVEL_HTML.indexOf('<section')) + 1, SEA_LEVEL_HTML.lastIndexOf('</section>'));
  let style = document.getElementById('seaLevelClientStyle');
  if (!style) {style = document.createElement('style'); style.id = 'seaLevelClientStyle'; document.head.append(style);}
  style.textContent = SEA_LEVEL_CSS;
  return panel;
}

export function mountSeaLevel(map, L) {
  const el = id => document.getElementById(id), panel = prepareSeaLevelPanel(document), section = panel.closest('.mapSection');
  const button = el('seaLevelMapToggle'), records = new Map();
  function scrollPanelToStart(){const parent=panel.parentElement;const scroller=parent?.classList?.contains('mapDetailBody')?parent:panel;scroller.scrollTop=0;}
  let enabled = false, revision = 0, timer, worker, data, dataPromise, year = 2030, scenario = 'ssp245', experiment = '', levels;
  let yearRange = {min: 2030, max: 2150}, stepChangeText = '', extraWater = 0;
  let compareBaseline = false, intervalColors = false, changesOnly = false, expansionOnly = false;
  let warmingView = false, warmingTemperature = 2, warmingHorizon = '2100', warmingMap = false, warmingData;
  const referenceView = () => longView || warmingView;
  const drawingEnabled = () => enabled && (!warmingView || warmingMap);
  let longView = false, longSource = 'turner', longYear = 2300, longScenario = 'ssp245', longRange = 'central', longProjection;
  let globalData, regionKey = '', regionRevision = 0, regionLoading = false, regionError = false;
  const loadRegional = createRegionalLoader();
  const number = value => value.toLocaleString('ko-KR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const signed = value => `${value < 0 ? '' : '+'}${number(value)}`;
  if (!map.getPane('seaLevelPane')) map.createPane('seaLevelPane'); map.getPane('seaLevelPane').style.zIndex = '405'; map.getPane('seaLevelPane').style.pointerEvents = 'none';
  const Layer = L.GridLayer.extend({
    createTile(coords, done) {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256; canvas.setAttribute('aria-hidden', 'true');
      const key = `${coords.z}/${coords.x}/${coords.y}`;
      const record = {canvas, coords: {x: coords.x, y: coords.y, z: coords.z}, done, finished: false, revision: -1, dark: 0, light: 0, stepAdded: 0, stepPixel: -1, error: false};
      canvas.seaRecord = record; record.key = key;
      if (!records.has(key)) records.set(key, new Set()); records.get(key).add(record);
      schedule(); return canvas;
    }
  });
  const layer = new Layer({pane: 'seaLevelPane', tileSize: 256, minZoom: 9.5, maxZoom: 19, maxNativeZoom: 13, updateWhenIdle: true, updateWhenZooming: false, keepBuffer: 0, className: 'seaLevelTiles', attribution: '<a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Mapzen terrain</a> · <a href="https://www.ahn.nl/" target="_blank" rel="noopener">AHN/PDOK</a> · <a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">GSI</a> · <a href="https://esa-worldcover.org/en/data-access" target="_blank" rel="noopener">© ESA WorldCover project 2021</a> · Natural Earth · IPCC/NASA'});
  layer.on('tileunload', e => {
    const record = e.tile.seaRecord; if (!record) return;
    const set = records.get(record.key); set?.delete(record); if (!set?.size) records.delete(record.key);
    schedule();
  });
  const overview = mountSeaLevelOverview(map, L, () => {if(enabled && Math.round(map.getZoom())<10)updateStatus();});
  function syncOverview() {overview.setState({enabled:drawingEnabled(),data:globalData,options:{scenario,year,experiment,extraWater,compareBaseline,changesOnly,expansionOnly,intervalColors,longTermLevels:referenceView()?levels:null}});}
  function updateStatus() {
    if (!enabled) return;
    const hiddenByZoom = Math.round(map.getZoom()) < 10;
    el('seaLevelVisibility').hidden = !hiddenByZoom || (warmingView && !warmingMap);
    updateTerrainQuality(hiddenByZoom);
    el('seaLevelYearControls').hidden = referenceView() || Boolean(experiment) || compareBaseline;
    el('seaLevelStepChange').textContent = stepChangeText;
    el('seaLevelStepChange').title = '추가 칸 수는 불러온 지도 조각 전체의 계산 격자 수입니다. 화면 밖 일부도 포함하며, 실제 침수 면적·확률·정확도가 아닙니다.';
    const showChangeTools = !referenceView() && year > yearRange.min && !experiment && !extraWater && !compareBaseline && data && increasingProjection(data, scenario);
    el('seaLevelFocusChange').hidden = hiddenByZoom || !showChangeTools;
    el('seaLevelChangeCaution').hidden = !(changesOnly || expansionOnly);
    el('seaLevelFocusChange').disabled = true;
    el('seaLevelZoom').hidden = !hiddenByZoom;
    if (!data && !referenceView()) {el('seaLevelStatus').textContent = 'IPCC 기준값을 불러오는 중입니다.'; return;}
    if (warmingView && !warmingMap) {
      el('seaLevelStatus').textContent = '원문 수치를 표시 중입니다. 지형 비교를 켜면 참고 색칠을 표시합니다.';
      el('seaLevelConnectionStatus').textContent = '';el('seaLevelRetry').hidden = true;
      paintWarmingLabels(hiddenByZoom); return;
    }
    if (regionLoading) {el('seaLevelStatus').textContent = '현재 지역의 NASA 수위 자료를 확인하고 있습니다…'; return;}
    if (hiddenByZoom) {
      const info=overview.status();
      el('seaLevelStatus').textContent = info.loading ? '전 세계 해안 저지대 개요를 불러오는 중입니다. 확인한 상세 후보는 유지합니다.' : info.error ? '세계 개요를 불러오지 못했습니다. 확인한 상세 후보만 표시합니다. 자료 다시 확인을 눌러 주세요.' : '세계 해안 저지대 위치 개요 · 확대하면 지형별 상세 후보로 전환됩니다.';
      el('seaLevelConnectionStatus').textContent = '작은 빨강·주황 표시는 위치를 찾기 위한 강조이며 실제 면적이 아닙니다. 세계 개요는 낮은 해안 지형을 선별하며 바다 연결·방어시설을 확인한 침수 예측이 아닙니다.';
      el('seaLevelRegion').textContent = '세계 개요: 전 지구 평균 수위 사용 · 확인한 상세 지역은 해당 지역 수위로 비교';
      el('seaLevelDarkLegend').textContent = experiment ? '빨강: 가상 수위 이하 저지대 위치' : changesOnly || expansionOnly ? '주황: 비교 구간에 추가된 저지대 위치' : !extraWater && !compareBaseline && year>2030 ? '빨강: 2030년 기준 · 주황: 이후 추가 저지대 위치' : '빨강: 중간값 이하 저지대 위치';
      el('seaLevelUpperLegendText').textContent = '주황: 예상 범위 상단 이하 저지대 위치';
      el('seaLevelColorMeaning').textContent = '축소 표시 = 저지대 위치 개요 · 실제 침수 면적 아님';
      el('seaLevelRiskOverlay').textContent = (experiment ? '빙하 가상실험 · ' : extraWater ? `가정 +${extraWater}m · ` : '') + '개요 · 면적 아님';
      el('seaLevelRetry').hidden = !info.error;
      if(longView) paintLongLabels(true);
      if(warmingView) paintWarmingLabels(true);
      return;
    }
    const all = [...records.values()].map(set => [...set][0]);
    const errors = all.filter(r => r.error).length, pending = all.filter(r => r.revision !== revision && !r.error).length;
    const count = all.filter(r => r.revision === revision).reduce((sum, r) => sum + r.dark + r.light, 0);
    const unconfirmed = all.filter(r => r.revision === revision).reduce((sum, r) => sum + (r.unconfirmed || 0), 0), partial = all.some(r => r.partial);
    if (errors || pending || !all.length) el('seaLevelStepChange').textContent = stepChangeText + (errors ? ' · 일부 표시 실패' : ' · 지형 계산 중');
    el('seaLevelConnectionStatus').textContent = unconfirmed && (changesOnly || expansionOnly) ? '연결 미확인 저지대는 추가 영역 비교에서 제외했습니다. 전체 영역에서 회색 빗금으로 볼 수 있습니다.' : unconfirmed ? '회색 빗금: 수위 이하지만 바다 연결을 확인하지 못한 저지대입니다. 안전하다는 뜻이 아닙니다.' : '바다 연결은 주변 지형 안에서 확인합니다. 색칠되지 않은 곳의 안전을 판정하지 않습니다.';
    el('seaLevelStatus').textContent = errors ? '일부 물·육지 또는 고도 자료가 지연됩니다. 해당 구역은 표시를 보류합니다.' : pending || !all.length ? '주변 지형에서 바다와 이어지는 경로를 확인하고 있습니다…' : count ? '바다 연결 후보 표시 완료' : unconfirmed ? '수위 이하 저지대는 있지만 바다 연결을 확인하지 못했습니다. 회색 빗금으로 구분했습니다.' : '현재 자료에서 수위 이하의 육지를 찾지 못했습니다. 미분류·경계 혼합 격자도 제외하며, 안전 판정이 아닙니다.';
    if (!referenceView() && !errors && !pending && all.length && !experiment && !extraWater && !compareBaseline && increasingProjection(data, scenario)) {
      const stepAdded = all.reduce((sum,r)=>sum+(r.stepAdded||0),0);
      const expansionAdded = all.reduce((sum,r)=>sum+(r.expansionAdded||0),0);
      if (year > yearRange.min) {
        const from = changesOnly ? year - 5 : yearRange.min, changeCount = changesOnly ? stepAdded : expansionAdded;
        el('seaLevelStatus').textContent = `${from}→${year}년 갱신 완료 · ` + (changeCount ? intervalColors ? '추가 영역을 5년 구간 색상으로 표시했습니다.' : '주황이 이 기간에 추가된 후보 육지입니다. ‘변화 확대’로 추가 부분만 크게 볼 수 있습니다.' : '이 지형 범위에서 새로 색칠되는 격자는 없습니다. 수위 상승과 지도 면적 변화는 비례하지 않습니다.');
        el('seaLevelStepChange').textContent = stepChangeText + (partial ? ' · 일부 자료 누락' : ` · 추가 ${changeCount.toLocaleString('ko-KR')}칸`);
        el('seaLevelFocusChange').disabled = !changeCount;
      } else el('seaLevelStatus').textContent += ' · 시작 연도';
    }
    if (extraWater && !errors && !pending && all.length) el('seaLevelStatus').textContent = `가정 수위 +${number(extraWater)}m 계산 완료 · 실제 만조·해일 예측이 아닙니다. ` + (count ? '가정 수위에서 바다로 연결되는 후보를 표시했습니다.' : '표시 후보가 없어도 안전하다고 판단할 수 없습니다.');
    if (partial && !pending) el('seaLevelStatus').textContent += ' · 주변 자료 일부 누락: 연결 여부를 덜 확인했을 수 있습니다.';
    el('seaLevelRetry').hidden = !errors && !partial && !regionError;
    if(longView) paintLongLabels(false);
    if(warmingView) paintWarmingLabels(false);
  }
  function updateTerrainQuality(coarse) {
    const qualityEl=el('seaLevelTerrainQuality');
    if(coarse){qualityEl.textContent='축소 개요 · 정밀 지형 경계가 아닙니다';return;}
    const rows=[...records.values()].map(set=>[...set][0]).filter(r=>r.revision===revision&&!r.error&&r.quality);
    const sources=[...new Set(rows.map(r=>r.quality.source))];
    const missing=rows.reduce((n,r)=>n+r.quality.missing,0),fallback=rows.some(r=>r.quality.fallbacks?.length);
    const labels=sources.map(s=>ELEVATION_SOURCES[s]?.label).filter(Boolean);
    qualityEl.textContent=(labels.length?labels.join(' · '):'사용할 지형 자료 확인 중')+(missing?' · 일부 육지 고도 없음':'')+(fallback?' · 미제공/실패한 자료는 다음 고도 자료 사용':'')+' · 현지 평균해수면 기준 미보정';
    const center=map.getCenter(),nativeZoom=Math.min(Math.round(map.getZoom()),layer.options.maxNativeZoom);
    const metres=156543.03392*Math.cos(center.lat*Math.PI/180)/2**nativeZoom;
    el('seaLevelTerrainDetail').textContent=`계산 격자 약 ${metres.toFixed(1)}m · 물·육지 구분 10m급. 원자료 해상도와 침수 경계 정확도는 다릅니다. 고도 없는 육지는 침수·안전 어느 쪽으로도 판정하지 않습니다. ${sources.map(s=>ELEVATION_SOURCES[s]?.datum).filter(Boolean).join(' / ')} 기준 높이를 사용하며, ${longView?LONG_SOURCES[longSource].baseline:'1995–2014'} 현지 평균해수면과의 차이를 보정하지 않은 지형 비교입니다.`;
  }
  function syncTerrainResolution() {
    const c=map.getCenter(),next=terrainRegion(c.lat,c.lng)?14:13;
    if(layer.options.maxNativeZoom!==next){layer.options.maxNativeZoom=next;if(map.hasLayer(layer)){map.removeLayer(layer);map.addLayer(layer);}}
  }
  function ensureWorker() {
    if (worker) return;
    if (!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap) throw Error('이 브라우저는 지형 계산을 지원하지 않습니다. 최신 Safari 또는 Chrome에서 열어 주세요.');
    const activeWorker = new Worker('/sea-level/terrain-worker.mjs', {type: 'module'});
    worker = activeWorker;
    activeWorker.onmessage = ({data: response}) => {
      if (!drawingEnabled() || worker !== activeWorker) return;
      const set = records.get(response.key); if (!set) return;
      if (response.revision !== revision) return;
      if (response.type !== 'tile' && response.type !== 'error') return;
      if(response.type === 'tile') overview.remember([...set][0].coords,response.overview,data,response.partial);
      for (const r of set) {
        if (response.type === 'tile') {
          r.canvas.getContext('2d').putImageData(new ImageData(response.pixels, 256, 256), 0, 0);
          r.quality = response.quality; r.revision = revision; r.dark = response.dark; r.light = response.light; r.unconfirmed = response.unconfirmed || 0; r.partial = response.partial; r.added = response.added; r.stepAdded = response.stepAdded || 0; r.stepPixel = response.stepPixel ?? -1; r.expansionAdded = response.expansionAdded || 0; r.expansionPixel = response.expansionPixel ?? -1; r.error = false;
        } else {r.error = true; r.canvas.getContext('2d').clearRect(0, 0, 256, 256);}
        if (!r.finished) {r.finished = true; r.done(null, r.canvas);}
      }
      updateStatus();
    };
    activeWorker.onerror = () => {
      if (!drawingEnabled() || worker !== activeWorker) return;
      worker?.terminate(); worker = null;
      for (const set of records.values()) for (const r of set) {r.error = true; r.canvas.getContext('2d').clearRect(0, 0, 256, 256); if (!r.finished) {r.finished = true; r.done(null, r.canvas);}}
      updateStatus();
    };
  }
  function schedule() {
    clearTimeout(timer);
    if (!drawingEnabled() || (!data && !referenceView()) || regionLoading) return;
    timer = setTimeout(() => {
      if (!drawingEnabled()) return;
      try {
        ensureWorker();
        const tiles = [...records.values()].filter(set => [...set].some(r => r.revision !== revision && !r.error)).map(set => [...set][0].coords);
        worker.postMessage({type: 'render', tiles, levels: {...levels, revision}}); updateStatus();
      } catch (error) {el('seaLevelStatus').textContent = error.message; el('seaLevelRetry').hidden = false;}
    }, 90);
  }
  function resetDrawing() {
    revision++;
    for(const set of records.values()) for(const r of set){r.error=false;r.canvas.getContext('2d').clearRect(0,0,256,256);}
    syncOverview(); schedule(); updateStatus();
  }
  function paintLongLabels(coarse) {
    if(!longProjection)return;
    el('seaLevelRegion').textContent='전 지구 평균 상승량을 현재 지형에 대입 · 지역별 전망 아님';
    el('seaLevelDarkLegend').textContent=coarse?'빨강: 범위 하단 이하 저지대 위치':'빨강: 범위 하단에서 바다로 연결되는 후보';
    el('seaLevelUpperLegendText').textContent=coarse?'주황: 범위 상단까지의 추가 저지대 위치':'주황: 범위 상단까지 추가로 연결되는 후보';
    el('seaLevelColorMeaning').textContent=coarse?'장기 저지대 위치 개요 · 실제 침수 면적 아님':'장기 수위 범위와 현재 지형 비교 · 미래 해안선 아님';
    el('seaLevelRiskOverlay').textContent=`${longYear}년 · 전 지구 평균 참고${coarse?' · 면적 아님':''}`;
  }
  function paintWarmingLabels(coarse) {
    if(!warmingData)return;
    const p=warmingData, inner=p.median===null?'범위 하단':'중간값';
    el('seaLevelRegion').textContent='전 지구 평균 평가 · 지역별 해수면·침수 확률 아님';
    el('seaLevelDarkLegend').textContent=`빨강: ${inner} 이하 ${coarse?'저지대 위치':'바다 연결 후보'}`;
    el('seaLevelUpperLegendText').textContent=`주황: 범위 상단까지 ${coarse?'추가 저지대 위치':'추가 연결 후보'}`;
    el('seaLevelColorMeaning').textContent=warmingMap?(coarse?'저지대 위치 개요 · 실제 침수 면적 아님':'현재 지형과 수치 비교 · 실제 미래 해안선 아님'):'지도 색칠 꺼짐 · 원문 수치 비교';
    el('seaLevelRiskOverlay').textContent=`+${p.temperature}°C · ${p.label} · ${warmingMap?'지형 참고 / 현지 수위 미보정':'수치만 표시'}`;
  }
  function updateWarmingSelection() {
    warmingData=warmingProjection(warmingTemperature,warmingHorizon);
    const p=warmingData;
    levels=warmingTerrainLevels(p);
    el('seaWarmingTemperature').value=String(p.temperature);el('seaWarmingHorizon').value=p.horizon;
    el('seaWarmingTemperatureLabel').textContent=p.year?'세기말 지구 평균 온난화':'최고 지구 평균 온난화';
    el('seaWarmingSummary').textContent=`${p.label} · 약 ${number(p.lower)}–${number(p.upper)}m${p.median===null?'':` / 중간값 ${number(p.median)}m`}`;
    el('seaWarmingTimeNote').textContent=p.year?`1850–1900년 대비 세기말(2081–2100) 평균 +${p.temperature}°C에 이르는 경로의 ${p.year}년 예시 전망입니다. ${p.year===2050?'2050년에 이 온도에 도달한다는 뜻이 아닙니다.':'단년 기온이나 현재 대비 추가 상승량이 아닙니다.'}`:`1850–1900년 대비 최고 온난화 +${p.temperature}°C 조건의 수천 년 반응입니다. ‘${p.timeScaleYears.toLocaleString('ko-KR')}년’은 시간 규모이며 서기 연도나 2100년 예측이 아닙니다.`;
    el('seaWarmingConfidence').textContent=p.quantiles?'17–83백분위 · 중간 신뢰도 과정만 반영. 빙상 불안정성에 따라 상단을 넘는 결과도 가능합니다.':'낮은 신뢰도 · 제한된 연구의 평가 범위. 중간값·백분위·지역 침수 확률은 제공하지 않습니다.';
    el('seaWarmingMap').setAttribute('aria-pressed',String(warmingMap));
    el('seaWarmingMap').textContent=warmingMap?'지형 비교 끄기':'현재 지형에 범위 비교';
    el('seaLevelMode').textContent=`온도별 참고 · +${p.temperature}°C · ${p.label}`;
    el('seaLevelMedianLabel').textContent=p.quantiles?'중간값 · 50백분위':'평가 범위 하단';
    el('seaLevelUpperLabel').textContent=p.quantiles?'범위 상단 · 83백분위':'평가 범위 상단';
    el('seaLevelMedian').textContent=`${signed(p.median??p.lower)}m`;el('seaLevelUpper').textContent=`${signed(p.upper)}m`;
    el('seaLevelBasis').textContent='IPCC 표 9.10 · 1995–2014 평균 대비 전 지구 변화량. 원문 수치를 그대로 사용하며 임의 보간·지역 변환·수위 합산을 하지 않습니다. 지형 비교는 현지 높이 기준 미보정입니다.';
    for(const id of ['seaLevelYearControls','seaLevelYearRange','seaLevelComparison','seaLevelBack','seaLevelBandLegend','seaLevelChangeCaution','seaLevelFocusChange'])el(id).hidden=true;
    for(const id of ['seaLevelDarkKey','seaLevelUpperLegend','seaLevelUpperMetric'])el(id).hidden=false;
    section.classList.toggle('seaChangesOnly',false);section.classList.toggle('seaExpansionComparison',false);
    if(!warmingMap){
      clearTimeout(timer);worker?.terminate();worker=null;
      if(map.hasLayer(layer))map.removeLayer(layer);records.clear();
    }
    stepChangeText='온도·시간 조건별 원문 범위';resetDrawing();
  }
  function updateLongSelection() {
    const profile=LONG_SOURCES[longSource];
    longProjection=longTermProjection(longSource,longScenario,longYear,longRange);
    levels=longTermTerrainLevels(longProjection);
    el('seaLongSource').value=longSource;
    el('seaLongScenario').innerHTML=profile.scenarios.map(s=>`<option value="${s}">${LONG_SCENARIOS[s]}</option>`).join('');
    el('seaLongScenario').value=longScenario;
    el('seaLongRange').value=longRange;el('seaLongRange').disabled=longSource==='ipcc';
    el('seaLongYear').min=String(profile.years[0]);el('seaLongYear').max=String(profile.years.at(-1));
    el('seaLongYear').value=String(longYear);el('seaLongYear').disabled=profile.years.length===1;
    el('seaLongYear').setAttribute('aria-valuetext',`${longYear}년 · ${profile.label}`);
    el('seaLongYearValue').textContent=`${longYear}년`;
    el('seaLongYearLabel').textContent=longSource==='ipcc'?'IPCC 제공 기준연도':'장기 연구 · 5년 간격';
    el('seaLong200').disabled=!profile.years.includes(2225);el('seaLong300').disabled=!profile.years.includes(2325);
    el('seaLongEnd').textContent=`${profile.years.at(-1)}년`;el('seaLongEnd').disabled=longYear===profile.years.at(-1);
    const quantiles=longRange==='wide'?[5,95]:[17,83];
    el('seaLongSummary').textContent=`${signed(longProjection.lower)}–${signed(longProjection.upper)}m · ${profile.baseline}년 기준`;
    el('seaLongSelection').textContent=`${longSource==='ipcc'?'IPCC':'Turner 등'} · ${LONG_SCENARIOS[longScenario]} · ${quantiles.join('–')}백분위`;
    el('seaLongExplanation').textContent=longSource==='ipcc'?'2300년 전 지구 평가 · 낮은 신뢰도. 중간값·중간 연도는 제공하지 않습니다.':'장기 연구의 예시 전망 · 2300년 이후는 저자의 외삽 가정 포함. 5년 간격은 시점을 정밀하게 예측한다는 뜻이 아닙니다.';
    el('seaLevelMode').textContent=`장기 참고: ${longYear}년 · ${LONG_SCENARIOS[longScenario]}`;
    el('seaLevelMedianLabel').textContent=`범위 하단 · ${quantiles[0]}백분위`;
    el('seaLevelUpperLabel').textContent=`범위 상단 · ${quantiles[1]}백분위`;
    el('seaLevelMedian').textContent=`${signed(longProjection.lower)}m`;el('seaLevelUpper').textContent=`${signed(longProjection.upper)}m`;
    el('seaLevelBasis').textContent=`${profile.baseline} 평균 대비 전 지구 변화량. 범위의 하단·상단을 각각 비교하며 중간값을 임의로 만들지 않습니다. 다른 기준기간의 자료와 합산하지 않습니다.`;
    for(const id of ['seaLevelYearControls','seaLevelYearRange','seaLevelComparison','seaLevelBack','seaLevelBandLegend','seaLevelChangeCaution','seaLevelFocusChange'])el(id).hidden=true;
    for(const id of ['seaLevelDarkKey','seaLevelUpperLegend','seaLevelUpperMetric'])el(id).hidden=false;
    section.classList.toggle('seaChangesOnly',false);section.classList.toggle('seaExpansionComparison',false);
    stepChangeText='장기 범위 비교';
    paintLongLabels(Math.round(map.getZoom())<10);resetDrawing();
  }
  function updateSelection() {
    el('seaLongControls').hidden=!longView;el('seaWarmingControls').hidden=!warmingView;
    el('seaHorizonNear').setAttribute('aria-pressed',String(!referenceView()));el('seaHorizonLong').setAttribute('aria-pressed',String(longView));
    el('seaHorizonWarming').setAttribute('aria-pressed',String(warmingView));
    for(const id of ['seaLevelWaterDetails','seaLevelIceDetails','seaLevelReadingDetails','seaLevelScenarioControls'])el(id).hidden=referenceView();
    if(longView){updateLongSelection();return;}
    if(warmingView){updateWarmingSelection();return;}

    if (data) yearRange = projectionRange(data, scenario);
    year = Math.min(yearRange.max, Math.max(yearRange.min, year));
    el('seaLevelYear').min = String(yearRange.min); el('seaLevelYear').max = String(yearRange.max);
    el('seaLevelYear').value = String(year);
    el('seaLevelYearValue').textContent = `${year}년`;
    el('seaLevelYear').setAttribute('aria-valuetext', `${year}년`);
    panel.querySelectorAll('[data-sea-year-step]').forEach(b => {b.disabled = year + Number(b.dataset.seaYearStep) > yearRange.max;});
    el('seaLevelYearEnd').disabled = year === yearRange.max;
    el('seaLevelYearEnd').setAttribute('aria-label', `마지막 예측 연도 ${yearRange.max}년으로 이동`);
    el('seaLevelYearEndValue').textContent = `${yearRange.max}년`;
    el('seaLevelYearMin').textContent = String(yearRange.min);
    const increasing = !data || increasingProjection(data, scenario);
    if (extraWater) {changesOnly = false; expansionOnly = false; intervalColors = false; compareBaseline = false;}
    if (!increasing) {changesOnly = false; expansionOnly = false; intervalColors = false;}
    if (year === yearRange.min || experiment || compareBaseline) {changesOnly = false; expansionOnly = false;}
    el('seaLevelChangesOnly').disabled = year === yearRange.min || !increasing || Boolean(extraWater);
    el('seaLevelChangesOnly').setAttribute('aria-pressed', String(changesOnly));
    el('seaLevelExpansionOnly').disabled = year === yearRange.min || !increasing || Boolean(extraWater);
    el('seaLevelHighlight').disabled = !increasing || Boolean(extraWater);
    el('seaLevelExpansionOnly').setAttribute('aria-pressed', String(expansionOnly));
    el('seaLevelExpansionOnly').textContent = expansionOnly ? '전체 영역 보기' : '추가 영역만';
    section.classList.toggle('seaChangesOnly', enabled && (changesOnly || expansionOnly));
    el('seaLevelYearRange').textContent = `NASA/IPCC 자료 · ${yearRange.min}~${yearRange.max}년. +버튼은 선택한 연도에서 이동합니다. 범위를 넘는 버튼은 비활성화됩니다.`;
    panel.querySelectorAll('[data-sea-scenario]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.seaScenario === scenario)));
    panel.querySelectorAll('[data-sea-experiment]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.seaExperiment === experiment)));
    el('seaLevelScenarioControls').disabled = Boolean(experiment);
    el('seaLevelYearControls').hidden = referenceView() || Boolean(experiment) || compareBaseline;
    el('seaLevelYearRange').hidden = Boolean(experiment) || compareBaseline;
    el('seaLevelBack').hidden = !experiment && !compareBaseline;
    el('seaLevelBack').textContent = compareBaseline ? `${year}년 지도로 돌아가기` : '연도별 시나리오로 돌아가기';
    const showBands = intervalColors && !extraWater && !experiment && !compareBaseline;
    el('seaLevelBandLegend').hidden = !showBands;
    el('seaLevelDarkKey').hidden = showBands;
    const showExpansion = increasing && year > yearRange.min && !extraWater && !experiment && !compareBaseline && !changesOnly && !showBands;
    section.classList.toggle('seaExpansionComparison', enabled && showExpansion);
    el('seaLevelUpperLegend').hidden = Boolean(experiment) || changesOnly || showBands || showExpansion;
    el('seaLevelComparison').hidden = Boolean(experiment) || Boolean(extraWater) || compareBaseline;
    el('seaLevelCompare').setAttribute('aria-pressed',String(compareBaseline));
    el('seaLevelCompare').textContent = '2030 비교';
    el('seaLevelCompare').disabled = year === yearRange.min || Boolean(extraWater);
    el('seaLevelHighlight').setAttribute('aria-pressed',String(intervalColors));
    el('seaLevelHighlight').textContent = intervalColors ? '5년 구간 색상 켜짐' : '5년 구간 색상 보기';
    if (!data) {
      // Fail closed when returning from a bundled mode without NASA data.
      // Never leave its metres or colors labeled as a near-term projection.
      revision++;clearTimeout(timer);worker?.terminate();worker=null;levels=null;
      if(map.hasLayer(layer))map.removeLayer(layer);records.clear();
      overview.setState({enabled:false});
      el('seaLevelMedian').textContent='—';el('seaLevelUpper').textContent='—';
      el('seaLevelMode').textContent='연도별 자료 확인 중';el('seaLevelRiskOverlay').textContent='자료 확인 중 · 색칠 보류';
      updateStatus();return;
    }
    const mapYear=compareBaseline&&!experiment?2030:year;
    levels = additionalWaterLevels(selectedLevels(data, scenario, mapYear, experiment), extraWater);
    if(!experiment){const baseline=projectionAt(data,scenario,2030),selected=projectionAt(data,scenario,year),previous=projectionAt(data,scenario,Math.max(2030,year-5));levels={...levels,baselineMedian:baseline.median,baselineUpper:baseline.upper,highlightExpansion:showExpansion,bands:showBands?projectionBands(data,scenario,mapYear):undefined,previousUpper:previous.upper,changesOnly,expansionOnly};el('seaLevelChange').textContent=`${year}년 중간값은 2030년보다 ${signed((selected.median-baseline.median)*100)}cm${year>2030?` · 직전 5년보다 ${signed((selected.median-previous.median)*100)}cm`:''}.`;stepChangeText=year>yearRange.min?changesOnly?`지난 5년 수위 ${signed((selected.median-previous.median)*100)}cm`:`2030년 대비 수위 ${signed((selected.median-baseline.median)*100)}cm`:'시작 연도 · 5년 단위로 비교';}
    if (extraWater) stepChangeText = `가정 +${extraWater}m · 실제 만조 아님`;
    if (showBands) {
      const bands = levels.bands, current = bands.at(-1);
      const swatch = band => `<i class="seaLevelSwatch" style="background:rgb(${band.color.slice(0,3).join(',')})" aria-hidden="true"></i>`;
      const label = band => band.year === yearRange.min ? `${band.year}년 기준` : `${band.year - 5}–${band.year}년 추가`;
      el('seaLevelBandCurrent').innerHTML = `${swatch(current)}<span>${label(current)}${changesOnly ? '만 표시 중' : ''}</span>`;
      el('seaLevelBandList').innerHTML = bands.map(band => `<button type="button" data-sea-band-year="${band.year}" aria-label="${label(band)}만 보기" aria-pressed="${changesOnly && band.year === year}">${swatch(band)}<span>${label(band)}</span></button>`).join('');
    }
    el('seaLevelUpperLegendText').textContent = '주황: 예상 범위 상단에서 바다와 연결되는 후보';
    el('seaLevelMedian').textContent = `${levels.median < 0 ? '' : '+'}${number(levels.median)}m`;
    el('seaLevelUpper').textContent = `${levels.upper < 0 ? '' : '+'}${number(levels.upper)}m`;
    el('seaLevelUpperMetric').hidden = Boolean(experiment);
    el('seaLevelMedianLabel').textContent = experiment ? '가상 수위' : compareBaseline ? '2030년 중간값 · 50백분위' : '중간값 · 50백분위';
    el('seaLevelMode').textContent = experiment ? `가상실험 · ${EXPERIMENTS[experiment].label}` : compareBaseline ? `지금 지도: 2030년 비교 기준 · ${SCENARIOS[scenario]}` : changesOnly ? `${year - 5}→${year}년 추가 · ${SCENARIOS[scenario].split(' · ')[0]}` : expansionOnly ? `2030→${year}년 추가 · ${SCENARIOS[scenario].split(' · ')[0]}` : `지금 지도: ${year}년 · ${SCENARIOS[scenario]}`;
    el('seaLevelColorMeaning').textContent = showExpansion ? expansionOnly ? '주황:2030년 이후 추가 후보' : '빨강:2030 · 주황:이후 추가' : changesOnly ? '색칠:직전 5년 추가 후보' : '색칠 = 물에 잠길 후보 육지 · 새 땅이 아닙니다';
    el('seaLevelRegion').textContent = regionLoading ? '현재 지역 자료 확인 중 · 이전 지역의 색칠은 숨겼습니다.' : experiment ? '가상 수위 실험 · 지역별 예측과 별개' : data.scope === 'regional' ? `NASA 지역 자료 적용 · 지도 중심 격자 ${data.grid.lat}°, ${data.grid.lon}°` : regionError ? '이 지역의 수위 자료를 받지 못해 전 지구 평균을 사용 중입니다.' : '전 지구 평균 자료 사용 중';
    el('seaLevelBasis').textContent = experiment ? '발생 연도·발생 가능성을 정하지 않은 독립 실험입니다. 연도별 시나리오에 더하지 않으며, 빙하 실험끼리도 합산하지 않습니다.' : `1995–2014 평균 대비 ${data.scope === 'regional' ? '지도 중심 1° 격자의 지역별 상대' : '전 지구 평균'} 해수면 변화량. ${levels.interpolated ? `${levels.anchors[0]}·${levels.anchors[1]}년 IPCC 기준값 사이를 선형 보간한 추정치입니다.` : '이 연도는 NASA가 제공하는 IPCC 기준값입니다. 5년 사이 값은 기준연도 사이를 보간합니다.'}${!increasing ? ' 해수면이 낮아지는 구간이 있어 추가 영역·5년 색상 기능은 끕니다.' : ''}`;
    el('seaLevelDarkLegend').textContent = experiment ? '빨강: 가상 수위 이하의 잠재 침수 지역' : changesOnly ? '주황: 지난 5년 새로 추가된 영역 · 예상 범위 상단 포함' : expansionOnly ? '주황: 2030년 이후 추가된 후보 육지 · 예상 범위 상단 포함' : showExpansion ? '빨강: 2030년 후보 육지 · 주황: 선택 연도까지 추가 · 모두 예상 범위 상단 포함' : '빨강: 중간값 기준 잠재 침수 지역';
    panel.querySelectorAll('[data-sea-extra]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.seaExtra) === extraWater)));
    const overlay = el('seaLevelRiskOverlay');
    if (overlay) overlay.textContent = experiment ? '빙하 가상실험 · 실제 예측 아님' : extraWater ? `가정 +${extraWater}m · 실제 만조 아님` : '만조·파도 미반영';
    el('seaLevelExtraNote').textContent = extraWater ? `가정 +${number(extraWater)}m 적용 중 · 실제 조석·해일 예측이 아닙니다.` : '추가 수위 없음 · 실제 조석을 계산하지 않습니다.';
    el('seaLevelUpperLabel').textContent = extraWater ? '가정 합산 상단 · 83백분위 + 추가 수위' : '예상 범위 상단 · 83백분위';
    if (extraWater) {
      el('seaLevelMedianLabel').textContent = '가정 합산 중간값';
      el('seaLevelMode').textContent = `${year}년 + ${number(extraWater)}m 수위 가정`;
      el('seaLevelColorMeaning').textContent = '가정 수위에서의 후보 육지 · 실제 만조·해일 예측 아님';
      el('seaLevelDarkLegend').textContent = '빨강: 중간값에 가정 수위를 더한 후보';
      el('seaLevelBasis').textContent = `${year}년 ${data.scope === 'regional' ? '지역별 상대' : '전 지구 평균'} 해수면 변화량에 +${number(extraWater)}m를 더한 민감도 실험입니다. 실제 간조·만조 높이·시각·발생 확률을 뜻하지 않습니다. 현지 높이 기준 보정, 파도·해일의 흐름, 제방과 배수는 계산하지 않습니다.`;
    }
    revision++;
    // Clear old colors immediately: never display a previous year's layer as current.
    for (const set of records.values()) for (const r of set) {r.error = false; r.canvas.getContext('2d').clearRect(0, 0, 256, 256);}
    syncOverview(); schedule(); updateStatus();
  }
  async function refreshRegion(force = false) {
    if (!enabled || !globalData || referenceView()) return;
    const center = map.getCenter(), cell = Math.round(map.getZoom()) >= 10 ? regionalCell(center.lat, center.lng) : null;
    const key = cell ? `${cell.lat}/${cell.lon}` : 'global';
    if (!force && key === regionKey) return;
    regionKey = key; const ticket = ++regionRevision; regionLoading = true; revision++;
    for (const set of records.values()) for (const r of set) r.canvas.getContext('2d').clearRect(0, 0, 256, 256);
    updateStatus(); let next = globalData, failed = false;
    if (cell) try {next = await loadRegional(cell);} catch {failed = true;}
    if (!enabled || ticket !== regionRevision) return;
    data = next; regionError = failed; regionLoading = false; updateSelection();
  }
  async function setEnabled(value) {
    enabled = value; panel.hidden = !value; section.classList.toggle('seaMode', value);
    button.setAttribute('aria-pressed', String(value)); button.setAttribute('aria-expanded', String(value));
    if (!value) {
      regionRevision++; regionKey = ''; regionLoading = false;
      section.classList.toggle('seaChangesOnly', false);
      clearTimeout(timer); worker?.terminate(); worker = null;
      if (map.hasLayer(layer)) map.removeLayer(layer); records.clear(); syncOverview(); document.querySelector('.layerMenu > summary')?.focus();
    } else {
      map.closePopup(); document.querySelector('.layerMenu')?.removeAttribute('open');
      scrollPanelToStart(); section.scrollIntoView({block: 'start'}); el('seaLevelTitle').focus({preventScroll: true});
      // Keep every searched country's extent. The user chooses the coast to inspect.
      updateStatus();
      try {
        if (!globalData && !referenceView()) {
          if (!dataPromise) dataPromise = fetch('/sea-level/projections.json', {signal: AbortSignal.timeout(12000)}).then(r => {if (!r.ok) throw Error(); return r.json();}).catch(e => {dataPromise = null; throw e;});
          globalData = await dataPromise; data = globalData;
        }
        if (!enabled) return;
        await refreshRegion(); if (!enabled) return;
        syncTerrainResolution(); updateSelection(); if(drawingEnabled()){ensureWorker(); if (!map.hasLayer(layer)) map.addLayer(layer);}
      } catch (error) {
        if(referenceView())updateSelection();
        else {el('seaLevelStatus').textContent = error.message || '자료를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'; el('seaLevelRetry').hidden = false;}
      }
    }
    requestAnimationFrame(() => map.invalidateSize({pan: false}));
  }
  function selectHorizon(next) {
    if((next==='long'&&longView)||(next==='warming'&&warmingView)||(next==='near'&&!referenceView()))return;
    longView=next==='long';warmingView=next==='warming';warmingMap=false;regionRevision++;regionKey='';regionLoading=false;regionError=false;
    data=globalData;experiment='';extraWater=0;compareBaseline=false;intervalColors=false;changesOnly=false;expansionOnly=false;
    updateSelection();
    if(drawingEnabled() && (globalData || referenceView())){
      // Bundled global long-term data must not wait for an obsolete regional request.
      try{syncTerrainResolution();ensureWorker();if(!map.hasLayer(layer))map.addLayer(layer);}
      catch(error){el('seaLevelStatus').textContent=error.message;el('seaLevelRetry').hidden=false;}
    }
    if(!referenceView()){if(globalData)refreshRegion();else setEnabled(true);}scrollPanelToStart();
  }
  el('seaHorizonNear').addEventListener('click',()=>selectHorizon('near'));
  el('seaHorizonLong').addEventListener('click',()=>selectHorizon('long'));
  el('seaHorizonWarming').addEventListener('click',()=>selectHorizon('warming'));
  el('seaWarmingTemperature').addEventListener('change',e=>{
    const next=Number(e.target.value);if(!warmingView||!WARMING_TEMPERATURES.includes(next))return;
    warmingTemperature=next;updateSelection();
  });
  el('seaWarmingHorizon').addEventListener('change',e=>{
    if(!warmingView||!Object.hasOwn(WARMING_HORIZONS,e.target.value))return;
    warmingHorizon=e.target.value;updateSelection();
  });
  el('seaWarmingMap').addEventListener('click',()=>{
    if(!warmingView)return;warmingMap=!warmingMap;updateSelection();
    if(warmingMap&&enabled)try{syncTerrainResolution();ensureWorker();if(!map.hasLayer(layer))map.addLayer(layer);}
    catch(error){el('seaLevelStatus').textContent=error.message;el('seaLevelRetry').hidden=false;}
  });
  function selectLongYear(next){if(!longView||!LONG_SOURCES[longSource].years.includes(next))return;longYear=next;updateSelection();scrollPanelToStart();section.scrollIntoView({block:'start'});}
  el('seaLongYear').addEventListener('input',e=>selectLongYear(Number(e.target.value)));
  el('seaLong200').addEventListener('click',()=>selectLongYear(2225));
  el('seaLong300').addEventListener('click',()=>selectLongYear(2325));
  el('seaLongEnd').addEventListener('click',()=>selectLongYear(LONG_SOURCES[longSource].years.at(-1)));
  el('seaLongSource').addEventListener('change',e=>{
    const next=e.target.value;if(!LONG_SOURCES[next])return;
    longSource=next;const profile=LONG_SOURCES[next];
    if(!profile.scenarios.includes(longScenario))longScenario=profile.scenarios[0];
    if(!profile.years.includes(longYear))longYear=2300;
    if(next==='ipcc')longRange='central';updateSelection();
  });
  el('seaLongScenario').addEventListener('change',e=>{if(!LONG_SOURCES[longSource].scenarios.includes(e.target.value))return;longScenario=e.target.value;updateSelection();});
  el('seaLongRange').addEventListener('change',e=>{if(!['central','wide'].includes(e.target.value)||longSource==='ipcc')return;longRange=e.target.value;updateSelection();});
  el('seaLevelClose').addEventListener('click', () => setEnabled(false));
  function selectYear(next) {
    if (!Number.isInteger(next) || next % 5 || next < yearRange.min || next > yearRange.max) return;
    // A long jump should show the cumulative change, not silently keep a
    // last-five-years-only view that can look similar at every endpoint.
    if (Math.abs(next - year) !== 5) changesOnly = false;
    year = next; compareBaseline = false; updateSelection();
    scrollPanelToStart(); section.scrollIntoView({block: 'start'});
  }
  el('seaLevelYear').addEventListener('input', e => {changesOnly = false; selectYear(Number(e.target.value));});
  panel.querySelectorAll('[data-sea-year-step]').forEach(b => b.addEventListener('click', () => selectYear(year + Number(b.dataset.seaYearStep))));
  el('seaLevelYearEnd').addEventListener('click', () => selectYear(yearRange.max));
  el('seaLevelChangesOnly').addEventListener('click', () => {if (extraWater || year === yearRange.min) return; changesOnly = !changesOnly; expansionOnly = false; compareBaseline = false; updateSelection();scrollPanelToStart();section.scrollIntoView({block:'start'});});
  el('seaLevelExpansionOnly').addEventListener('click', () => {if (extraWater || year === yearRange.min) return; expansionOnly = !expansionOnly; changesOnly = false; intervalColors = false; compareBaseline = false; updateSelection();scrollPanelToStart();section.scrollIntoView({block:'start'});});
  el('seaLevelBandList').addEventListener('click', e => {
    const choice = e.target.closest('[data-sea-band-year]');
    if (!choice) return;
    const next = Number(choice.dataset.seaBandYear);
    if (!Number.isInteger(next) || next % 5 || next < yearRange.min || next > year) return;
    intervalColors = true; expansionOnly = false; selectYear(next); changesOnly = next > yearRange.min; updateSelection();
    scrollPanelToStart(); section.scrollIntoView({block: 'start'}); el('seaLevelChangesOnly').focus({preventScroll: true});
  });
  el('seaLevelFocusChange').addEventListener('click', () => {
    const center = map.getCenter();
    const points = [...records.values()].flatMap(set => [...set].filter(r => r.revision === revision && !r.error && (changesOnly ? r.stepPixel : r.expansionPixel) >= 0).map(r => {
      const pixel = changesOnly ? r.stepPixel : r.expansionPixel;
      const n = 2 ** r.coords.z, lng = ((r.coords.x + (pixel % 256 + .5) / 256) / n) * 360 - 180;
      const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (r.coords.y + (Math.floor(pixel / 256) + .5) / 256) / n))) * 180 / Math.PI;
      const dx = ((lng - center.lng + 540) % 360 - 180) * Math.cos(center.lat * Math.PI / 180);
      return {lat, lng, distance: dx * dx + (lat - center.lat) ** 2};
    })).sort((a,b) => a.distance - b.distance);
    if (points.length) {expansionOnly = !changesOnly; intervalColors = false; compareBaseline = false; updateSelection(); map.setView([points[0].lat, points[0].lng], Math.max(16,map.getZoom()), {animate:false}); scrollPanelToStart(); section.scrollIntoView({block:'start'});}
  });
  el('seaLevelCompare').addEventListener('click',()=>{if(extraWater)return;compareBaseline=!compareBaseline;updateSelection();scrollPanelToStart();section.scrollIntoView({block:'start'});if(compareBaseline)el('seaLevelBack').focus({preventScroll:true});});
  el('seaLevelHighlight').addEventListener('click',()=>{if(extraWater)return;intervalColors=!intervalColors;expansionOnly=false;updateSelection();});
  panel.querySelectorAll('[data-sea-scenario]').forEach(b => b.addEventListener('click', () => {scenario = b.dataset.seaScenario; experiment = ''; compareBaseline=false; updateSelection();}));
  panel.querySelectorAll('[data-sea-experiment]').forEach(b => b.addEventListener('click', () => {extraWater = 0; experiment = experiment === b.dataset.seaExperiment ? '' : b.dataset.seaExperiment; compareBaseline=false; updateSelection(); scrollPanelToStart();}));
  panel.querySelectorAll('[data-sea-extra]').forEach(b => b.addEventListener('click', () => {const next = Number(b.dataset.seaExtra); if (![0,.5,1,2].includes(next)) return; extraWater = next; experiment = ''; compareBaseline = false; updateSelection(); scrollPanelToStart(); section.scrollIntoView({block:'start'});}));
  el('seaLevelBack').addEventListener('click', () => {experiment = ''; compareBaseline=false; updateSelection();scrollPanelToStart();section.scrollIntoView({block:'start'});});
  el('seaLevelRetry').addEventListener('click', () => {if(Math.round(map.getZoom())<10 && data){overview.retry();return;} if (!data || !worker) setEnabled(true); else if (regionError) refreshRegion(true); else updateSelection();});
  el('seaLevelZoom').addEventListener('click', () => {map.setZoom(13); scrollPanelToStart();});
  function focusPlace(place) {
    if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return;
    compareBaseline = false; changesOnly = false; expansionOnly = false; intervalColors = false; experiment = ''; extraWater = 0;
    map.closePopup(); el('seaLevelPlace').value = place.id || '';
    const b = place.bbox;
    if (Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) && b[1] > b[0] && b[3] > b[2]) map.fitBounds([[b[0], b[2]], [b[1], b[3]]], {padding:[24,24],maxZoom:13,animate:false});
    else map.setView([place.lat, place.lng], 13, {animate:false});
    el('seaLevelLocationNote').hidden = !place.name;
    el('seaLevelLocationNote').textContent = place.name ? `살펴보는 지역: ${place.name} · 축소하면 해안 저지대 위치 개요, 확대하면 지형별 상세 후보를 표시합니다.` : '';
    scrollPanelToStart(); section.scrollIntoView({block:'start'});
    if (enabled) {refreshRegion(); updateSelection();}
  }
  el('seaLevelPlace').addEventListener('change', e => {const place = SEA_COASTS.find(p => p.id === e.target.value); if (place) focusPlace(place);});
  map.on('click', e => {if (enabled && Math.round(map.getZoom()) < 10 && e.latlng) focusPlace({lat:e.latlng.lat,lng:e.latlng.lng});});
  map.on('zoomend moveend', () => {if (enabled) {syncTerrainResolution(); refreshRegion(); syncOverview(); schedule(); updateSelection();}});
  panel.addEventListener('keydown', e => {if (e.key === 'Escape') {e.preventDefault(); setEnabled(false);}});
  return {toggle: () => setEnabled(!enabled), open: () => setEnabled(true), focusPlace};
}
