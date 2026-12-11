import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as warming from '../public/sea-level/warming.mjs';
import * as longTerm from '../public/sea-level/long-term.mjs';
import * as elevation from '../public/sea-level/elevation.mjs';
import * as core from '../public/sea-level/core.mjs';
import * as regional from '../public/sea-level/regional.mjs';
import * as overviewCore from '../public/sea-level/overview.mjs';
import {SEA_LEVEL_HTML,SEA_LEVEL_CSS,SEA_COASTS} from '../lib/sea-level-ui.js';
const projections=JSON.parse(readFileSync(new URL('../public/sea-level/projections.json',import.meta.url)));
const overviewSource=readFileSync(new URL('../lib/sea-level-overview.js',import.meta.url),'utf8').replace(/^import .*\n/gm,'').replaceAll('export function ','function ');
const source=readFileSync(new URL('../lib/sea-level-map.js',import.meta.url),'utf8').replace(/^import .*\n/gm,'').replaceAll('export function ','function ');
function harness(zoom=2,{failFetch=false,legacy=false,regionalFetch}={}) {
  const nodes=new Map(),timers=new Map(),workers=[],views=[],layers=new Set();let seq=0,draws=0;const mapEvents={};let center={lat:37.46,lng:126.59};
  function node(){return {hidden:false,dataset:{},handlers:{},attributes:{},classList:{toggle(){}},setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,v){this.handlers[k]=v;},focus(){},removeAttribute(){},scrollIntoView(){},querySelectorAll(){return [];}};}
  for(const match of SEA_LEVEL_HTML.matchAll(/id="([^"]+)"/g))nodes.set(match[1],node());
  nodes.set('seaLevelMapToggle',node());nodes.set('seaLevelRiskOverlay',node());
  const section=node(),menu=node(),panel=nodes.get('seaLevelPanel');panel.closest=()=>section; Object.defineProperty(panel,'innerHTML',{set(html){for(const match of html.matchAll(/id="([^"]+)"/g))nodes.set(match[1],node());}});if(legacy){nodes.delete('seaLevelZoom');nodes.delete('seaLevelCompare');nodes.delete('seaLevelLocationNote');}
  const scenarios=['ssp126','ssp245','ssp370'].map(seaScenario=>({...node(),dataset:{seaScenario}}));
  const experiments=['thwaites','westAntarctic','allIce'].map(seaExperiment=>({...node(),dataset:{seaExperiment}}));
  const yearSteps=[...SEA_LEVEL_HTML.matchAll(/data-sea-year-step="([^"]+)"/g)].map(match=>({...node(),dataset:{seaYearStep:match[1]}}));
  const extras=[0,.5,1,2].map(seaExtra=>({...node(),dataset:{seaExtra:String(seaExtra)}}));
  panel.querySelectorAll=selector=>selector==='[data-sea-extra]'?extras:selector==='[data-sea-year-step]'?yearSteps:selector==='[data-sea-scenario]'?scenarios:selector==='[data-sea-experiment]'?experiments:[];
  const document={head:{append(n){nodes.set(n.id,n);}},getElementById:id=>nodes.get(id),querySelector:()=>menu,createElement:()=>({...node(),getContext(){const canvas=this;return {clearRect(){},putImageData(image){canvas.rendered=image;if(canvas.seaRecord)draws++;}};}})};
  class FakeWorker{constructor(){workers.push(this);}postMessage(value){this.message=value;}terminate(){this.terminated=true;}}
  class Layer{constructor(options){this.options=options;}on(){}redraw(){} }
  const L={GridLayer:{extend:methods=>{class Extended extends Layer{}Object.assign(Extended.prototype,methods);return Extended;}}};
  const map={createPane(){},getPane:()=>({style:{}}),getCenter:()=>center,getZoom:()=>zoom,setView(point,next){views.push({center:[...point],zoom:next});center={lat:point[0],lng:point[1]};zoom=next;},fitBounds(bounds){views.push({bounds:Array.from(bounds,row=>Array.from(row))});center={lat:(bounds[0][0]+bounds[1][0])/2,lng:(bounds[0][1]+bounds[1][1])/2};zoom=5;},setZoom(next){zoom=next;},closePopup(){},invalidateSize(){},on(events,fn){mapEvents[events]=fn;},hasLayer:layer=>layers.has(layer),removeLayer:layer=>layers.delete(layer),addLayer(layer){layers.add(layer);layer.createdTile=layer.createTile(layer.options.maxZoom===9.5?{x:16,y:10,z:5}:{x:6976,y:3175,z:13},()=>{});}};
  const context=vm.createContext({...warming,...longTerm,...elevation,...core,...regional,...overviewCore,Float32Array,Uint16Array,createOverviewReader:()=>async()=>({buckets:new Map(),zoom:6,points:0}),createRegionalLoader:()=>regional.createRegionalLoader(regionalFetch|| (async()=>({ok:true,json:async()=>({...projections,scope:'regional',grid:{lat:37,lon:126}})}))),SEA_LEVEL_HTML,SEA_LEVEL_CSS,SEA_COASTS,document,window:{Worker:FakeWorker,OffscreenCanvas:true,createImageBitmap:true},Worker:FakeWorker,ImageData:class{constructor(data){this.data=data;}},AbortSignal,
    fetch:async()=>{if(failFetch)throw Error('offline');return {ok:true,json:async()=>projections};},requestAnimationFrame:fn=>fn(),setTimeout:fn=>{timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id)});
  vm.runInContext(overviewSource+'\n'+source,context);const controller=context.mountSeaLevel(map,L);
  return {nodes,yearSteps,scenarios,experiments,extras,workers,views,layers,controller,click(latlng){mapEvents.click?.({latlng});},zoom(next){zoom=next;mapEvents['zoomend moveend']?.();},move(next){center=next;mapEvents['zoomend moveend']?.();},get draws(){return draws;},flush(){const todo=[...timers.values()];timers.clear();todo.forEach(fn=>fn());}};
}
test('opening preserves the world view and any selected foreign country until a coast is picked',async()=>{
  const h=harness();await h.controller.open();
  assert.equal(h.views.length,0);assert.equal(h.nodes.get('seaLevelPanel').hidden,false);
  assert.equal(h.nodes.get('seaLevelVisibility').hidden,false);
  h.click({lat:4.175,lng:73.51});await new Promise(resolve=>setImmediate(resolve));h.flush();
  assert.deepEqual(h.views,[{center:[4.175,73.51],zoom:13}]);
  assert.equal(h.nodes.get('seaLevelYearControls').hidden,false);
  const revision=h.workers[0].message.levels.revision;
  h.workers[0].onmessage({data:{type:'tile',key:'13/6976/3175',revision,pixels:new Uint8ClampedArray(4),dark:2,light:1,added:1}});
  assert.equal(h.draws,1);assert.match(h.nodes.get('seaLevelStatus').textContent,/표시 완료/);
  await h.controller.open();assert.equal(h.nodes.get('seaLevelPanel').hidden,false);
  await h.controller.toggle();assert(h.workers[0].terminated);assert.equal(h.layers.size,0);
});
test('country search preserves its bounds and resets old comparison filters without resetting the year',async()=>{
  const h=harness(13);await h.controller.open();
  h.nodes.get('seaLevelYear').handlers.input({target:{value:'2130'}});
  h.nodes.get('seaLevelExpansionOnly').handlers.click();
  h.controller.focusPlace({name:'뉴질랜드',lat:-41,lng:173,bbox:[-48,-34,166,179]});
  await new Promise(resolve=>setImmediate(resolve));h.flush();
  assert.deepEqual(h.views.at(-1),{bounds:[[-48,166],[-34,179]]});
  assert.equal(h.nodes.get('seaLevelExpansionOnly').attributes['aria-pressed'],'false');
  assert.equal(h.nodes.get('seaLevelYear').value,'2130');
  assert.equal(h.nodes.get('seaLevelVisibility').hidden,false);
  h.nodes.get('seaLevelPlace').handlers.change({target:{value:'tuvalu'}});
  await new Promise(resolve=>setImmediate(resolve));h.flush();
  assert.deepEqual(h.views.at(-1),{center:[-8.52,179.20],zoom:13});
  assert.equal(h.nodes.get('seaLevelYearControls').hidden,false);
});
test('zooming out shows an overview and keeps the year controls usable',async()=>{
  const h=harness(13);await h.controller.toggle();h.zoom(8);
  assert.equal(h.nodes.get('seaLevelVisibility').hidden,false);assert.equal(h.nodes.get('seaLevelYearControls').hidden,false);
  assert.equal(h.nodes.get('seaLevelZoom').hidden,false);
  h.nodes.get('seaLevelZoom').handlers.click();h.zoom(13);
  assert.equal(h.nodes.get('seaLevelVisibility').hidden,true);assert.equal(h.nodes.get('seaLevelYearControls').hidden,false);
});
test('a failed projection request exposes recovery instead of silently leaving an empty map',async()=>{
  const h=harness(13,{failFetch:true});await h.controller.toggle();
  assert.equal(h.nodes.get('seaLevelRetry').hidden,false);assert.equal(h.workers.length,0);assert.equal(h.layers.size,0);
  assert(h.nodes.get('seaLevelStatus').textContent);
});
test('year and scenario controls precede optional explanations while status stays visible',()=>{
  const controls=SEA_LEVEL_HTML.indexOf('id="seaLevelScenarioControls"');
  assert(SEA_LEVEL_HTML.indexOf('id="seaLevelYearControls"')<controls);
  assert(controls<SEA_LEVEL_HTML.indexOf('id="seaLevelWaterDetails"'));
  assert.match(SEA_LEVEL_HTML, /id="seaLevelStatus" class="seaLevelStatus" role="status"/);
  assert.match(SEA_LEVEL_HTML, /<summary>세계 해안 바로가기<\/summary><select id="seaLevelPlace"/u);
});

test('an older open page missing newly introduced controls is upgraded before mounting',async()=>{
  const h=harness(2,{legacy:true});await h.controller.toggle();h.flush();
  assert(h.nodes.get('seaLevelZoom'));assert(h.nodes.get('seaLevelCompare'));assert(h.nodes.get('seaLevelClientStyle'));
  assert.equal(h.workers.length,1);assert.equal(h.workers[0].message.tiles.length,1);
});

test('short and long forward jumps use source years and never silently shorten a jump',async()=>{
  const h=harness(13);await h.controller.toggle();
  const step=amount=>h.yearSteps.find(b=>Number(b.dataset.seaYearStep)===amount);
  const select=year=>h.nodes.get('seaLevelYear').handlers.input({target:{value:String(year)}});
  assert.equal(h.nodes.get('seaLevelYear').value,'2030');
  h.nodes.get('seaLevelCompare').handlers.click();
  step(50).handlers.click();h.flush();
  assert.equal(h.nodes.get('seaLevelYearValue').textContent,'2080년');
  assert.equal(h.nodes.get('seaLevelCompare').attributes['aria-pressed'],'false');
  assert.equal(h.workers[0].message.levels.median,core.projectionAt(projections,'ssp245',2080).median);
  assert.equal(step(100).disabled,true);
  step(100).handlers.click();assert.equal(h.nodes.get('seaLevelYear').value,'2080');
  select(2030);step(100).handlers.click();h.flush();
  assert.equal(h.nodes.get('seaLevelYear').value,'2130');
  assert.equal(h.workers[0].message.levels.median,core.projectionAt(projections,'ssp245',2130).median);
  step(10).handlers.click();step(5).handlers.click();assert.equal(h.nodes.get('seaLevelYear').value,'2145');
  assert(step(10).disabled);assert.equal(step(5).disabled,false);
  h.nodes.get('seaLevelYearEnd').handlers.click();h.flush();
  assert.equal(h.nodes.get('seaLevelYear').value,'2150');
  assert.equal(h.workers[0].message.levels.median,core.projectionAt(projections,'ssp245',2150).median);
  assert(h.yearSteps.every(b=>b.disabled));assert(h.nodes.get('seaLevelYearEnd').disabled);
  select(2030);assert(h.yearSteps.every(b=>!b.disabled));
  assert.deepEqual(h.yearSteps.map(b=>Number(b.dataset.seaYearStep)),[5,10,50,100]);
});

test('five-year change view uses the previous upper bound, focuses a real changed cell, and ignores stale results',async()=>{
  const h=harness(13);await h.controller.toggle();
  assert(h.nodes.get('seaLevelChangesOnly').disabled);
  h.nodes.get('seaLevelYear').handlers.input({target:{value:'2035'}});
  assert.match(h.nodes.get('seaLevelStepChange').textContent,/2\.45cm/);
  h.nodes.get('seaLevelChangesOnly').handlers.click();h.flush();
  const levels=h.workers[0].message.levels;
  assert.equal(levels.changesOnly,true);assert.equal(levels.previousUpper,.117);
  assert.equal(levels.upper,.1485);
  const response={type:'tile',key:'13/6976/3175',revision:levels.revision,pixels:new Uint8ClampedArray(4),dark:3,light:2,added:1,stepAdded:1,stepPixel:128*256+128};
  h.workers[0].onmessage({data:response});
  assert.equal(h.nodes.get('seaLevelFocusChange').hidden,false);assert.equal(h.nodes.get('seaLevelFocusChange').disabled,false);
  h.nodes.get('seaLevelFocusChange').handlers.click();
  assert.equal(h.views[0].zoom,16);assert(h.views[0].center[0]>37&&h.views[0].center[0]<38);assert(h.views[0].center[1]>126&&h.views[0].center[1]<127);
  h.nodes.get('seaLevelYear').handlers.input({target:{value:'2040'}});h.flush();
  const next=h.workers[0].message.levels;
  assert.equal(next.previousUpper,.1485);
  h.workers[0].onmessage({data:response});assert.equal(h.draws,1);
  h.workers[0].onmessage({data:{...response,revision:next.revision,stepAdded:0,stepPixel:-1}});
  assert(h.nodes.get('seaLevelFocusChange').disabled);assert.match(h.nodes.get('seaLevelStatus').textContent,/격자는 없습니다/);
  h.nodes.get('seaLevelCompare').handlers.click();h.flush();assert.equal(h.workers[0].message.levels.changesOnly,false);
});


test('candidate colors are the default and optional interval colors survive scenario and experiment changes',async()=>{
  const h=harness(13);await h.controller.toggle();h.flush();
  assert.equal(h.workers[0].message.levels.bands,undefined);assert.equal(h.nodes.get('seaLevelDarkKey').hidden,false);
  h.nodes.get('seaLevelHighlight').handlers.click();h.flush();
  assert.equal(h.workers[0].message.levels.bands.length,1);
  h.nodes.get('seaLevelYear').handlers.input({target:{value:'2050'}});h.flush();
  const initial=h.workers[0].message.levels.bands;
  assert.equal(initial.length,5);assert.equal(h.nodes.get('seaLevelBandLegend').hidden,false);
  assert.equal(h.nodes.get('seaLevelUpperLegend').hidden,true);assert.equal(h.nodes.get('seaLevelDarkKey').hidden,true);
  assert.match(h.nodes.get('seaLevelBandList').innerHTML,/2030–2035년 추가/);
  h.nodes.get('seaLevelBandList').handlers.click({target:{closest:()=>({dataset:{seaBandYear:'2035'}})}});h.flush();
  assert.equal(h.nodes.get('seaLevelYear').value,'2035');assert.equal(h.workers[0].message.levels.changesOnly,true);
  assert.deepEqual(h.workers[0].message.levels.bands[1].color,initial[1].color);
  assert.match(h.nodes.get('seaLevelBandCurrent').innerHTML,/2030–2035년 추가만 표시 중/);
  h.scenarios[2].handlers.click();h.flush();
  assert.equal(h.workers[0].message.levels.bands[1].upper,core.projectionAt(projections,'ssp370',2035).upper);
  assert.deepEqual(h.workers[0].message.levels.bands[1].color,initial[1].color);
  h.nodes.get('seaLevelCompare').handlers.click();h.flush();
  assert.equal(h.workers[0].message.levels.bands,undefined);assert(h.nodes.get('seaLevelBandLegend').hidden);
  h.nodes.get('seaLevelCompare').handlers.click();h.flush();
  assert.equal(h.workers[0].message.levels.bands.length,2);
  h.experiments[0].handlers.click();h.flush();
  assert.equal(h.workers[0].message.levels.median,.65);assert.equal(h.workers[0].message.levels.bands,undefined);
  assert(h.nodes.get('seaLevelBandLegend').hidden);assert(h.nodes.get('seaLevelYearControls').hidden);
  h.nodes.get('seaLevelBack').handlers.click();h.flush();assert.equal(h.workers[0].message.levels.bands.length,2);
  h.nodes.get('seaLevelHighlight').handlers.click();h.flush();assert.equal(h.workers[0].message.levels.bands,undefined);
  assert.equal(h.nodes.get('seaLevelDarkKey').hidden,false);assert.equal(h.nodes.get('seaLevelUpperLegend').hidden,true);assert.equal(h.workers[0].message.levels.highlightExpansion,true);
});


test('long jumps highlight all additions since 2030, leave a five-year-only view, and focus cumulative changes',async()=>{
  const h=harness(13);await h.controller.toggle();
  h.nodes.get('seaLevelYear').handlers.input({target:{value:'2035'}});
  h.nodes.get('seaLevelChangesOnly').handlers.click();h.flush();assert.equal(h.workers[0].message.levels.changesOnly,true);
  h.nodes.get('seaLevelYear').handlers.input({target:{value:'2130'}});h.flush();
  const levels=h.workers[0].message.levels;
  assert.equal(levels.changesOnly,false);assert.equal(levels.baselineUpper,.117);assert.equal(levels.highlightExpansion,true);
  assert.match(h.nodes.get('seaLevelStepChange').textContent,/2030년 대비 수위 \+68\.20cm/);
  h.workers[0].onmessage({data:{type:'tile',key:'13/6976/3175',revision:levels.revision,pixels:new Uint8ClampedArray(4),dark:10,light:2,stepAdded:0,stepPixel:-1,expansionAdded:8,expansionPixel:128*256+128}});
  assert.match(h.nodes.get('seaLevelStatus').textContent,/2030→2130년/);assert.equal(h.nodes.get('seaLevelFocusChange').disabled,false);
  assert.match(h.nodes.get('seaLevelStepChange').textContent,/추가 8칸/);
  h.nodes.get('seaLevelFocusChange').handlers.click();h.flush();assert.equal(h.views[0].zoom,16);
  assert.equal(h.workers[0].message.levels.expansionOnly,true);assert.equal(h.workers[0].message.levels.changesOnly,false);
  assert.doesNotMatch(h.nodes.get('seaLevelStepChange').textContent,/추가 8칸/);
  h.nodes.get('seaLevelYear').handlers.input({target:{value:'2035'}});h.flush();assert.equal(h.workers[0].message.levels.expansionOnly,true);assert.equal(h.workers[0].message.levels.baselineUpper,.117);
  h.nodes.get('seaLevelCompare').handlers.click();h.flush();assert.equal(h.workers[0].message.levels.expansionOnly,false);assert.equal(h.workers[0].message.levels.highlightExpansion,false);
  h.nodes.get('seaLevelYear').handlers.input({target:{value:'2030'}});assert(h.nodes.get('seaLevelExpansionOnly').disabled);
});

test('old errors and retired workers cannot erase the current selection or stop its renderer',async()=>{
  const h=harness(13);await h.controller.toggle();h.flush();
  const first=h.workers[0],oldRevision=first.message.levels.revision;
  h.nodes.get('seaLevelYear').handlers.input({target:{value:'2130'}});h.flush();
  const current=first.message.levels.revision;
  first.onmessage({data:{type:'tile',key:'13/6976/3175',revision:current,pixels:new Uint8ClampedArray(4),dark:1,light:1,expansionAdded:1,expansionPixel:128}});
  first.onmessage({data:{type:'error',key:'13/6976/3175',revision:oldRevision}});
  assert.equal(h.nodes.get('seaLevelRetry').hidden,true);
  assert.match(h.nodes.get('seaLevelStatus').textContent,/갱신 완료/);
  await h.controller.toggle();await h.controller.toggle();h.flush();
  const second=h.workers[1];first.onerror();
  assert.equal(Boolean(second.terminated),false);
  assert.equal(h.nodes.get('seaLevelRetry').hidden,true);
});

test('a continuous slider gesture leaves the last-five-years filter even when every input advances only five years',async()=>{
  const h=harness(13);await h.controller.toggle();
  const select=y=>h.nodes.get('seaLevelYear').handlers.input({target:{value:String(y)}});
  select(2035);h.nodes.get('seaLevelChangesOnly').handlers.click();h.flush();
  assert.equal(h.workers[0].message.levels.changesOnly,true);
  for(let year=2040;year<=2130;year+=5)select(year);
  h.flush();assert.equal(h.workers[0].message.levels.changesOnly,false);
  assert.match(h.nodes.get('seaLevelStepChange').textContent,/2030년 대비/);
});

test('baseline comparison identifies the displayed year and returns directly to the selected scenario',async()=>{
  const h=harness(13);await h.controller.toggle();
  h.nodes.get('seaLevelYear').handlers.input({target:{value:'2130'}});
  h.nodes.get('seaLevelCompare').handlers.click();h.flush();
  assert.equal(h.nodes.get('seaLevelYearControls').hidden,true);
  assert.equal(h.nodes.get('seaLevelBack').hidden,false);
  assert.match(h.nodes.get('seaLevelBack').textContent,/2130년/);
  assert.match(h.nodes.get('seaLevelMode').textContent,/2030년/);
  assert.equal(h.workers[0].message.levels.median,.093);
  h.nodes.get('seaLevelBack').handlers.click();h.flush();
  assert.equal(h.nodes.get('seaLevelYearControls').hidden,false);
  assert.equal(h.nodes.get('seaLevelYearValue').textContent,'2130년');
  assert.equal(h.workers[0].message.levels.median,.775);
});

const regionData=(lat,lon,offset=0)=>({...projections,scope:'regional',grid:{lat,lon},scenarios:Object.fromEntries(Object.entries(projections.scenarios).map(([scenario,row])=>[scenario,{...row,...Object.fromEntries(['height_17','height_50','height_83'].map(k=>[k,row[k].map(v=>v+offset)]))}]))});
const settleRegion=()=>new Promise(resolve=>setImmediate(resolve));
test('moving between regions ignores late source responses and applies the matching regional values',async()=>{
  const pending=[];
  const h=harness(13,{regionalFetch:async url=>{if(url.includes('lat=37&'))return {ok:true,json:async()=>regionData(37,126)};return new Promise(resolve=>pending.push({url,resolve}));}});
  await h.controller.toggle();h.flush();
  h.move({lat:51.95,lng:4.22});h.flush();assert.match(h.nodes.get('seaLevelStatus').textContent,/확인하고/);
  h.move({lat:25.78,lng:-80.16});assert.equal(pending.length,2);
  pending[1].resolve({ok:true,json:async()=>regionData(25,-81,.2)});await settleRegion();h.flush();
  assert.match(h.nodes.get('seaLevelRegion').textContent,/25°, -81°/);
  assert(Math.abs(h.workers[0].message.levels.median-.293)<1e-9);
  pending[0].resolve({ok:true,json:async()=>regionData(51,4,.9)});await settleRegion();h.flush();
  assert.match(h.nodes.get('seaLevelRegion').textContent,/25°, -81°/);assert(Math.abs(h.workers[0].message.levels.median-.293)<1e-9);
});
test('regional failure is visibly distinguished from global data and can be retried',async()=>{
  let fail=true;const h=harness(13,{regionalFetch:async()=>{if(fail)throw Error('offline');return {ok:true,json:async()=>regionData(37,126,.1)};}});
  await h.controller.toggle();h.flush();
  assert.match(h.nodes.get('seaLevelRegion').textContent,/전 지구 평균/);assert.equal(h.nodes.get('seaLevelRetry').hidden,false);
  fail=false;h.nodes.get('seaLevelRetry').handlers.click();await settleRegion();h.flush();
  assert.match(h.nodes.get('seaLevelRegion').textContent,/지역 자료 적용/);assert(Math.abs(h.workers[0].message.levels.median-.193)<1e-9);
});
test('closing the panel while a regional lookup is pending cannot revive the map or renderer',async()=>{
  let resolve;const h=harness(13,{regionalFetch:async url=>url.includes('lat=37&')?{ok:true,json:async()=>regionData(37,126)}:new Promise(r=>{resolve=r;})});
  await h.controller.toggle();h.flush();h.move({lat:25.78,lng:-80.16});await h.controller.toggle();
  resolve({ok:true,json:async()=>regionData(25,-81,.2)});await settleRegion();h.flush();
  assert.equal(h.nodes.get('seaLevelPanel').hidden,true);assert.equal(h.layers.size,0);assert.equal(h.workers.length,1);assert(h.workers[0].terminated);
});


test('additional water is a labeled opt-in experiment and returns to the exact source projection',async()=>{
  const h=harness(13);await h.controller.open();
  h.nodes.get('seaLevelYear').handlers.input({target:{value:'2130'}});h.flush();
  const baseline=h.workers[0].message.levels;
  assert.equal(baseline.additionalMetres,undefined);
  h.nodes.get('seaLevelExpansionOnly').handlers.click();
  h.extras[2].handlers.click();h.flush();
  const extra=h.workers[0].message.levels;
  assert.equal(extra.median,baseline.median+1);assert.equal(extra.upper,baseline.upper+1);
  assert.equal(extra.additionalMetres,1);assert.equal(extra.highlightExpansion,false);assert.equal(extra.expansionOnly,false);assert.equal(extra.bands,undefined);
  assert.equal(h.nodes.get('seaLevelYear').value,'2130');assert.equal(h.nodes.get('seaLevelComparison').hidden,true);assert(h.nodes.get('seaLevelCompare').disabled);
  assert.match(h.nodes.get('seaLevelRiskOverlay').textContent,/가정.*실제 만조 아님/);
  assert.match(h.nodes.get('seaLevelBasis').textContent,/발생 확률을 뜻하지/);
  h.workers[0].onmessage({data:{type:'tile',key:'13/6976/3175',revision:extra.revision,pixels:new Uint8ClampedArray(4),dark:0,light:0}});
  assert.match(h.nodes.get('seaLevelStatus').textContent,/안전하다고 판단할 수 없습니다/);
  assert.doesNotMatch(h.nodes.get('seaLevelStatus').textContent,/2030→/);
  h.extras[0].handlers.click();h.flush();
  assert.equal(h.workers[0].message.levels.median,baseline.median);assert.equal(h.workers[0].message.levels.upper,baseline.upper);
  assert.equal(h.nodes.get('seaLevelCompare').disabled,false);assert.equal(h.nodes.get('seaLevelRiskOverlay').textContent,'만조·파도 미반영');
});
test('water assumptions do not silently carry into another coast or an independent ice experiment',async()=>{
  const h=harness(13);await h.controller.open();h.extras[3].handlers.click();
  h.experiments[0].handlers.click();h.flush();assert.equal(h.workers[0].message.levels.median,.65);assert.equal(h.workers[0].message.levels.additionalMetres,undefined);
  h.extras[1].handlers.click();h.flush();assert.equal(h.workers[0].message.levels.experiment,undefined);assert.equal(h.workers[0].message.levels.additionalMetres,.5);
  h.controller.focusPlace({lat:4.175,lng:73.51});await new Promise(resolve=>setImmediate(resolve));h.flush();
  assert.equal(h.workers[0].message.levels.additionalMetres,undefined);assert.equal(h.extras[0].attributes['aria-pressed'],'true');
});


test('a detailed coastal candidate remains as a visible location after zoom-out and updates with the year',async()=>{
  const h=harness(13);await h.controller.open();h.nodes.get('seaLevelYear').handlers.input({target:{value:'2150'}});h.flush();
  const message=h.workers[0].message;
  h.workers[0].onmessage({data:{type:'tile',key:'13/6976/3175',revision:message.levels.revision,pixels:new Uint8ClampedArray(4),overview:Float32Array.of(30,40,.5),dark:1,light:0,partial:false}});
  h.zoom(8);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.nodes.get('seaLevelYearControls').hidden,false);
  assert.match(h.nodes.get('seaLevelRiskOverlay').textContent,/개요.*면적 아님/);
  assert.match(h.nodes.get('seaLevelStatus').textContent,/개요/);
  const layer=[...h.layers].find(l=>l.options.maxZoom===9.5);
  // The fake map's default tile is in Europe; explicitly render Incheon's
  // parent tile just as Leaflet does after zooming out around that coast.
  const canvas=layer.createTile({x:Math.floor(6976/32),y:Math.floor(3175/32),z:8},()=>{});
  assert(canvas.rendered.data.some(v=>v>0));
  h.nodes.get('seaLevelYear').handlers.input({target:{value:'2030'}});
  assert(!canvas.rendered.data.some(v=>v>0));
  await h.controller.toggle();assert.equal(h.layers.size,0);
});


test('quarter-step zoom transitions align overview with Leaflet rounded tile zoom, down to world minimum',async()=>{
  const h=harness(13);await h.controller.open();
  h.zoom(9.25);await new Promise(resolve=>setImmediate(resolve));assert([...h.layers].some(l=>l.options.maxZoom===9.5));
  h.zoom(9.5);await new Promise(resolve=>setImmediate(resolve));assert(![...h.layers].some(l=>l.options.maxZoom===9.5));
  h.zoom(1);await new Promise(resolve=>setImmediate(resolve));assert([...h.layers].some(l=>l.options.minZoom===1));
  assert.equal(h.nodes.get('seaLevelYearControls').hidden,false);
});

test('long-term selection updates the worker, source labels, search and overview without changing the normal year',async()=>{
  const h=harness(13);await h.controller.open();h.nodes.get('seaLevelYear').handlers.input({target:{value:'2130'}});
  h.nodes.get('seaHorizonLong').handlers.click();h.flush();
  assert.equal(h.nodes.get('seaLevelYearControls').hidden,true);assert.equal(h.nodes.get('seaLongControls').hidden,false);
  assert.match(h.nodes.get('seaLevelMedianLabel').textContent,/하단/);assert.match(h.nodes.get('seaLevelRegion').textContent,/지역별 전망 아님/);
  h.nodes.get('seaLong300').handlers.click();h.flush();
  assert.equal(h.nodes.get('seaLongYear').value,'2325');assert.equal(h.workers[0].message.levels.upper,longTerm.longTermProjection('turner','ssp245',2325).upper);
  h.controller.focusPlace({lat:4.175,lng:73.51,name:'몰디브'});h.flush();assert.equal(h.nodes.get('seaLongYear').value,'2325');
  h.zoom(5);assert.equal(h.nodes.get('seaLevelYearControls').hidden,true);assert.match(h.nodes.get('seaLevelDarkLegend').textContent,/범위 하단/);
  h.nodes.get('seaLongEnd').handlers.click();assert.match(h.nodes.get('seaLevelRiskOverlay').textContent,/2500/);
  h.nodes.get('seaLongSource').handlers.change({target:{value:'ipcc'}});h.flush();
  assert.equal(h.nodes.get('seaLongYear').value,'2300');assert(h.nodes.get('seaLongYear').disabled);assert(h.nodes.get('seaLongRange').disabled);
  assert.equal(h.nodes.get('seaLongScenario').value,'ssp126');
  h.nodes.get('seaLongScenario').handlers.change({target:{value:'ssp585'}});h.flush();assert.equal(h.workers[0].message.levels.upper,6.8);
  h.nodes.get('seaHorizonNear').handlers.click();await new Promise(r=>setImmediate(r));h.flush();
  assert.equal(h.nodes.get('seaLevelYear').value,'2130');assert.equal(h.nodes.get('seaLongControls').hidden,true);assert.equal(h.nodes.get('seaLevelScenarioControls').hidden,false);
  assert.match(h.nodes.get('seaLevelMedianLabel').textContent,/중간값/);
  h.nodes.get('seaHorizonLong').handlers.click();await h.controller.toggle();assert.equal(h.layers.size,0);assert(h.workers.at(-1).terminated);
});

test('a late NASA regional response cannot overwrite the long-term choice',async()=>{
  let resolve;const h=harness(13,{regionalFetch:()=>new Promise(r=>{resolve=r;})});const opening=h.controller.open();
  await new Promise(r=>setImmediate(r));h.nodes.get('seaHorizonLong').handlers.click();h.nodes.get('seaLongEnd').handlers.click();
  h.flush();assert.equal(h.workers.length,1);assert(h.layers.size>0);assert.equal(h.workers[0].message.levels.upper,longTerm.longTermProjection('turner','ssp245',2500).upper);
  resolve({ok:true,json:async()=>({...projections,scope:'regional',grid:{lat:37,lon:126}})});await opening;h.flush();
  assert.equal(h.nodes.get('seaLongYear').value,'2500');assert.match(h.nodes.get('seaLevelRegion').textContent,/전 지구 평균/);
  assert.equal(h.workers[0].message.levels.upper,longTerm.longTermProjection('turner','ssp245',2500).upper);
});

test('warming mode starts with source numbers, requires explicit terrain comparison and restores near-year state',async()=>{
  const h=harness(13);await h.controller.open();h.nodes.get('seaLevelYear').handlers.input({target:{value:'2130'}});h.flush();
  const old=h.workers.at(-1);
  h.nodes.get('seaHorizonWarming').handlers.click();h.flush();
  assert.equal(h.nodes.get('seaWarmingControls').hidden,false);assert.equal(h.nodes.get('seaLongControls').hidden,true);
  assert.equal(h.nodes.get('seaLevelYearControls').hidden,true);assert.equal(h.layers.size,0);assert(old.terminated);
  assert.match(h.nodes.get('seaWarmingSummary').textContent,/2100년.*0.40–0.69/);
  assert.equal(h.nodes.get('seaWarmingMap').attributes['aria-pressed'],'false');
  h.nodes.get('seaWarmingTemperature').handlers.change({target:{value:'3'}});
  h.nodes.get('seaWarmingHorizon').handlers.change({target:{value:'commitment2000'}});
  assert.match(h.nodes.get('seaWarmingSummary').textContent,/2,000년.*4.00–10.00/);
  assert.doesNotMatch(h.nodes.get('seaWarmingSummary').textContent,/중간값/);
  assert.match(h.nodes.get('seaLevelMedianLabel').textContent,/범위 하단/);
  h.nodes.get('seaWarmingMap').handlers.click();h.flush();
  assert(h.layers.size>0);assert.equal(h.workers.at(-1).message.levels.median,4);assert.equal(h.workers.at(-1).message.levels.upper,10);
  h.controller.focusPlace({lat:4.175,lng:73.51,name:'몰디브'});h.flush();
  assert.equal(h.nodes.get('seaWarmingTemperature').value,'3');assert.equal(h.workers.at(-1).message.levels.upper,10);
  h.zoom(5);h.flush();assert.match(h.nodes.get('seaLevelRiskOverlay').textContent,/2,000년/);
  assert.match(h.nodes.get('seaLevelDarkLegend').textContent,/범위 하단.*저지대/);
  h.nodes.get('seaWarmingHorizon').handlers.change({target:{value:'2100'}});h.flush();
  assert.equal(h.workers.at(-1).message.levels.median,.61);assert.match(h.nodes.get('seaLevelMedianLabel').textContent,/중간값/);
  h.nodes.get('seaWarmingMap').handlers.click();h.flush();assert.equal(h.layers.size,0);
  h.nodes.get('seaHorizonNear').handlers.click();await settleRegion();h.flush();
  assert(h.layers.size>0);assert.equal(h.nodes.get('seaLevelYear').value,'2130');assert.equal(h.nodes.get('seaWarmingControls').hidden,true);
  assert.equal(h.nodes.get('seaLevelWaterDetails').hidden,false);
});

test('late regional response and retired terrain messages cannot overwrite warming or revive disabled colors',async()=>{
  let resolve;const h=harness(13,{regionalFetch:()=>new Promise(r=>{resolve=r;})});const opening=h.controller.open();
  await settleRegion();h.nodes.get('seaHorizonWarming').handlers.click();
  h.nodes.get('seaWarmingMap').handlers.click();h.flush();
  const w=h.workers.at(-1),revision=w.message.levels.revision;
  h.nodes.get('seaWarmingTemperature').handlers.change({target:{value:'5'}});
  resolve({ok:true,json:async()=>regionData(37,126,20)});await opening;h.flush();
  assert.equal(h.workers.at(-1).message.levels.upper,1.05);assert.match(h.nodes.get('seaLevelRegion').textContent,/전 지구/);
  h.nodes.get('seaWarmingMap').handlers.click();h.flush();
  w.onmessage({data:{type:'tile',key:'13/6976/3175',revision,pixels:new Uint8ClampedArray(4),dark:10,light:0}});
  assert.equal(h.draws,0);assert.equal(h.layers.size,0);assert(w.terminated);
});

test('bundled warming data and its terrain comparison still work after NASA fetch failure',async()=>{
  const h=harness(13,{failFetch:true});await h.controller.open();
  h.nodes.get('seaHorizonWarming').handlers.click();h.flush();
  assert.match(h.nodes.get('seaWarmingSummary').textContent,/0.40–0.69/);
  h.nodes.get('seaWarmingMap').handlers.click();h.flush();
  assert.equal(h.workers.at(-1).message.levels.upper,.69);
  h.zoom(5);h.flush();assert([...h.layers].some(l=>l.options.maxZoom===9.5));
  h.nodes.get('seaHorizonNear').handlers.click();await settleRegion();h.flush();
  assert.equal(h.layers.size,0);assert.equal(h.nodes.get('seaLevelMedian').textContent,'—');
  assert.equal(h.nodes.get('seaLevelRetry').hidden,false);
  h.nodes.get('seaHorizonWarming').handlers.click();h.nodes.get('seaWarmingMap').handlers.click();h.flush();
  await h.controller.toggle();assert.equal(h.layers.size,0);assert(h.workers.at(-1).terminated);
});
