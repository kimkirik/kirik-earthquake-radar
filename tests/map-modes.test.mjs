import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../lib/earthquake-worker.js',import.meta.url),'utf8');
const controller=source.slice(source.indexOf('  // BEGIN MAP MODES'),source.indexOf('  // END MAP MODES'));
const line=name=>source.split('\n').find(l=>l.includes('function '+name+'('));
function harness(){
  const nodes=new Map(),layers=new Set(),deferred=new Map(),fits=[],periods=[],timers=[];
  const el=id=>{if(!nodes.has(id))nodes.set(id,{hidden:id==='seaLevelPanel',dataset:{},textContent:'',innerHTML:'',style:{},classList:{remove(){},toggle(){}},setAttribute(){},click(){this.hidden=true}});return nodes.get(id)};
  const layerNames=['label','monthly','search','location','marker','major','cluster','kma','surgeArea','surgePoint','outlookArea','outlookPoint','plateBoundary','plateMajor','plateMinor','fireRing','flood','wildfire','typhoon','volcano','issue','compoundRisk'];
  const bindings=Object.fromEntries(layerNames.map(name=>[name+'Layer',{name,cleared:0,clearLayers(){this.cleared++}}]));
  let c;
  const loader=kind=>async()=>{if(deferred.has(kind))await deferred.get(kind).promise;if(c[kind+'Visible'])layers.add(c[(kind==='compound'?'compoundRisk':kind)+'Layer']);};
  c=vm.createContext({...bindings,Object,Number,String,Date,Math,Promise,DAY:86400000,HOUR:3600000,el,
    document:{hidden:false,querySelector:el,querySelectorAll:()=>[]},requestAnimationFrame:fn=>fn(),
    map:{getZoom:()=>c.testZoom||1,closePopup(){},invalidateSize(){},hasLayer:l=>layers.has(l),addLayer:l=>layers.add(l),removeLayer:l=>layers.delete(l),fitWorld:()=>fits.push('world')},
    locationRequestRevision:0,selectedSearchPlace:null,placeSearchItems:[],monthlyType:'all',volcanoView:'recent',selectedDisasterKind:null,selectedDisasterId:null,
    updateLocationButton(){},updateFloodToggle(){},updateWildfireToggle(){},updateTyphoonToggle(){},updateVolcanoToggle(){},updateIssueToggle(){},updateCompoundRiskToggle(){},
    closePlaceSearch(){},pendingSeaPlace:null,periodDays:.25,periodSteps:6,stepIndex:5,periodAnchor:Date.now(),periodStartMs:0,eventLoadedDays:366,
    kmaVisible:true,kmaReady:false,kmaLoadedDays:30,surgeVisible:false,outlookVisible:false,plateLabelsVisible:false,fireRingVisible:false,koreanLabelsReady:false,
    floodVisible:false,wildfireVisible:false,typhoonVisible:false,volcanoVisible:false,issueVisible:false,compoundRiskVisible:false,
    floodReady:false,wildfireReady:false,typhoonReady:false,renderFloods(){},renderWildfires(){},renderTyphoons(){},floodData:null,wildfireData:null,typhoonData:null,floodEvents:[],wildfireEvents:[],volcanoes:[],volcanoReady:false,compoundRiskReady:false,compoundRiskSites:[],issueReady:false,issueEvents:[],
    floodTimer:null,wildfireTimer:null,typhoonTimer:null,stopPlay(){},updatePlateToggle(){},updateFireRingToggle(){},updateSurgeToggle(){},updateOutlookToggle(){},updateKmaToggle(){},updateLatestButton(){},
    updateMonthlySummary(){},loadMonthlyDisasters:async()=>{if(deferred.has('month'))await deferred.get('month').promise;if(c.mapMode==='month')layers.add(c.monthlyLayer);},loadYear:async()=>{if(deferred.has('year'))await deferred.get('year').promise;c.eventLoadedDays=366;},loadEventRange:async()=>{},
    loadFloods:loader('flood'),loadWildfires:loader('wildfire'),loadTyphoons:loader('typhoon'),loadVolcanoes:loader('volcano'),loadIssues:loader('issue'),loadCompoundRisks:loader('compound'),
    fitWildfires:()=>fits.push('wildfire'),fitTyphoons:()=>fits.push('typhoon'),fitCompoundRisks:()=>fits.push('compound'),focusRequestedFlood:iso=>fits.push('flood'+(iso||'')),
    setInterval:fn=>{timers.push(fn);return timers.length;},esc:String,floodCountryName:()=>'',disasterStatusLabel:()=>'',setTicks(){},render:()=>periods.push(c.periodDays),renderKmaLayer(){},kmaDaysForPeriod:()=>30,loadKmaLayer:async()=>{}
  });
  vm.runInContext(controller+'\n'+['periodName','subtractKstMonths','setPeriod'].map(line).join('\n'),c);
  return {c,layers,nodes,fits,periods,timers,defer(kind){let resolve,reject;const promise=new Promise((ok,fail)=>{resolve=ok;reject=fail});deferred.set(kind,{promise});return {resolve,reject}}};
}
test('map-only and sea-level modes hide the sidebar, and disaster modes restore it',()=>{
  const h=harness();
  for(const kind of ['sea','none']){
    h.c.setMapModeState(kind);assert.equal(h.nodes.get('.side').hidden,true);assert.equal(h.nodes.get('mapModeCard').hidden,true);
    h.c.setMapModeState('flood');assert.equal(h.nodes.get('.side').hidden,false);assert.equal(h.nodes.get('mapModeCard').hidden,false);
  }
  h.c.setMapModeState('earthquake');assert.equal(h.nodes.get('.side').hidden,false);
});
test('each disaster preset removes earthquake and unrelated layers, and earthquake restores its own groups',async()=>{
  const h=harness();h.c.setMapModeState('earthquake');assert.deepEqual([...h.layers].map(l=>l.name),['marker','major','cluster','kma']);
  for(const [kind,layer] of [['month','monthly'],['flood','flood'],['wildfire','wildfire'],['typhoon','typhoon'],['volcano','volcano'],['issue','issue'],['compound','compoundRisk']]){
    await h.c.selectMapMode(kind);assert.deepEqual([...h.layers].map(l=>l.name),[layer]);assert.equal(h.nodes.get('.timeline').hidden,true);
  }
  await h.c.selectMapMode('earthquake');assert.deepEqual([...h.layers].map(l=>l.name),['marker','major','cluster','kma']);assert.equal(h.nodes.get('.timeline').hidden,false);
  assert.equal(h.c.surgeVisible,false);assert.equal(h.c.outlookVisible,false);assert.equal(h.c.plateLabelsVisible,false);
  h.c.setMapModeState('sea');assert.equal(h.layers.size,0);
});
test('a late flood response cannot repaint or refocus after selecting wildfire',async()=>{
  const h=harness(),pending=h.defer('flood');const first=h.c.selectMapMode('flood');await h.c.selectMapMode('wildfire');pending.resolve();await first;
  assert.equal(h.c.mapMode,'wildfire');assert.deepEqual([...h.layers].map(l=>l.name),['wildfire']);assert.deepEqual(h.fits,['wildfire']);
});
test('failed old requests cannot overwrite the current disaster status, and a selected failure remains retryable',async()=>{
  const h=harness(),pending=h.defer('flood');const first=h.c.selectMapMode('flood');await h.c.selectMapMode('wildfire');pending.reject(Error('offline'));await first;
  assert.equal(h.c.mapModeMessage,'');
  const fire=h.defer('wildfire'),second=h.c.selectMapMode('wildfire');fire.reject(Error('offline'));await second;
  assert.match(h.c.mapModeMessage,/같은 재난을 다시 선택/);assert.equal(h.c.mapMode,'wildfire');
});
test('six months uses calendar months and an obsolete period request cannot override a newer choice or disaster',async()=>{
  const h=harness();await h.c.selectEarthquakePeriod(180);assert.equal(h.c.periodDays,180);assert.equal(h.c.periodName(),'6개월');assert.equal(h.c.periodStartMs,h.c.subtractKstMonths(h.c.periodAnchor,6));assert.equal(h.c.periodSteps,26);
  h.c.eventLoadedDays=7;const pending=h.defer('year'),first=h.c.selectEarthquakePeriod(180);await h.c.selectEarthquakePeriod(1);pending.resolve();await first;assert.equal(h.c.periodDays,1);
  h.c.eventLoadedDays=7;const next=h.defer('year'),second=h.c.selectEarthquakePeriod(180);await h.c.selectMapMode('flood');next.resolve();await second;assert.equal(h.c.mapMode,'flood');assert.equal(h.c.periodDays,1);
});
test('same preset clicks reuse its single refresh timer and country focus remains within flood mode',async()=>{
  const h=harness();await h.c.selectMapMode('flood');await h.c.selectMapMode('flood','JPN');assert.equal(h.timers.length,1);assert.deepEqual(h.fits,['flood','floodJPN']);assert.equal(h.c.mapMode,'flood');
});


test('a late shorter feed retains the loaded six-month history while replacing recent observations',()=>{
  const now=Date.now(),c=vm.createContext({Date,DAY:86400000,events:[{id:'old',time:now-100*86400000},{id:'recent-old',time:now-1000}],eventLoadedDays:366,normalize:p=>p.events,saveEventCache(){},renderDataQuality(){},setSourceState(){},analyse(){},setPeriod(){},periodDays:180});
  vm.runInContext(line('applyEventPayload'),c);c.applyEventPayload({events:[{id:'recent-new',time:now}],generated:now},7);
  assert.equal(c.eventLoadedDays,366);assert.deepEqual(Array.from(c.events,e=>e.id),['old','recent-new']);
});

test('reset removes every thematic layer without fetching data or moving the map, and invalidates pending selection',async()=>{
  const h=harness();await h.c.selectMapMode('month');await h.c.selectMapMode('none');assert.equal(h.layers.size,0);assert.equal(h.c.kmaVisible,false);assert.equal(h.nodes.get('mapModeCard').hidden,true);assert.equal(h.nodes.get('.legend').hidden,true);assert.deepEqual(h.fits,['world']);
  const pending=h.defer('month'),first=h.c.selectMapMode('month');await h.c.selectMapMode('none');pending.resolve();await first;assert.equal(h.layers.size,0);assert.equal(h.c.mapMode,'none');assert.deepEqual(h.fits,['world']);
  h.nodes.get('seaLevelPanel').hidden=false;await h.c.selectMapMode('none');assert.equal(h.nodes.get('seaLevelClose').hidden,true);
  await h.c.selectMapMode('earthquake');assert.equal(h.nodes.get('.legend').hidden,false);assert.equal(h.layers.size,4);
});

test('map-only clears custom labels, searches and selected filters, and labels stay hidden after zoom or refresh',async()=>{
  const h=harness();h.c.testZoom=4;h.c.setMapModeState('earthquake');assert(h.layers.has(h.c.labelLayer));
  h.c.selectedSearchPlace={name:'Seoul'};h.c.placeSearchItems=[h.c.selectedSearchPlace];h.c.monthlyType='volcano';h.c.volcanoView='all';h.c.el('placeSearchInput').value='Seoul';h.c.el('volcanoNameSearch').value='Kilauea';
  await h.c.selectMapMode('none');assert.equal(h.layers.size,0);assert.equal(h.c.searchLayer.cleared,1);assert.equal(h.c.locationLayer.cleared,1);assert.equal(h.c.selectedSearchPlace,null);assert.equal(h.c.placeSearchItems.length,0);assert.equal(h.c.el('placeSearchInput').value,'');assert.equal(h.c.el('volcanoNameSearch').value,'');assert.equal(h.c.monthlyType,'all');assert.equal(h.c.volcanoView,'recent');assert.equal(h.c.locationRequestRevision,1);
  for(const zoom of [1,4,12]){h.c.testZoom=zoom;h.c.syncMapLabels();h.c.syncMapModeLayers();assert.equal(h.layers.size,0);}
  await h.c.selectMapMode('earthquake');assert(h.layers.has(h.c.labelLayer));assert(h.layers.has(h.c.markerLayer));
});

test('reset invalidates both pending geolocation results and a scheduled location popup',()=>{
  const h=harness();let success,failure,scheduled,painted=0,opened=0;
  Object.assign(h.c,{navigator:{geolocation:{getCurrentPosition(ok,fail){success=ok;failure=fail;}}},fmtTime:String,coordText:()=>'',setTimeout(fn){scheduled=fn;},L:{divIcon:x=>x,circle:()=>({addTo(){painted++}}),marker:()=>({bindPopup(){return this},addTo(){painted++;return this},openPopup(){opened++}})}});
  h.c.map.flyTo=()=>{};h.c.locationLayer.hasLayer=()=>true;vm.runInContext(line('showMyLocation'),h.c);
  const position={coords:{latitude:37.5,longitude:127,accuracy:30}};
  h.c.showMyLocation();h.c.setMapModeState('none');success(position);failure({code:1});assert.equal(painted,0);
  h.c.showMyLocation();success(position);assert.equal(painted,2);h.c.setMapModeState('none');scheduled();assert.equal(opened,0);
  h.c.showMyLocation();success(position);scheduled();assert.equal(opened,1);
});
