import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createAnalysisCache} from '../lib/analysis-cache.js';
const source=readFileSync(new URL('../lib/earthquake-worker.js',import.meta.url),'utf8');
const line=name=>source.split('\n').find(s=>s.includes('function '+name+'('));
function markerScope(){
  const counts={created:0,popups:0,added:0,removed:0,icons:0};
  function group(){const layers=new Set();return {eachLayer:fn=>layers.forEach(fn),hasLayer:m=>layers.has(m),addLayer(m){counts.added++;layers.add(m)},removeLayer(m){counts.removed++;layers.delete(m)},addLayers(ms){ms.forEach(m=>this.addLayer(m))},removeLayers(ms){ms.forEach(m=>this.removeLayer(m))},clearLayers(){Array.from(layers).forEach(m=>this.removeLayer(m))},size:()=>layers.size}}
  const mapLayers=new Set();
  const c=vm.createContext({document:{createElement:()=>({innerHTML:''})},Date:class extends Date{static now(){return 600000}},Set,periodDays:365,events:[],markerCache:{},markers:{},clusterLayer:null,markerLayer:group(),majorLayer:group(),map:{hasLayer:m=>mapLayers.has(m),addLayer:m=>mapLayers.add(m),removeLayer:m=>mapLayers.delete(m)},isFresh:()=>false,placeNamesKo:{place:value=>value},markerIcon:e=>{counts.icons++;return e.mag},popupHtml:e=>{counts.popups++;return e.place},L:{markerClusterGroup:group,marker:(latlng,options)=>{counts.created++;return {options,latlng,bindPopup(fn,options){this.popup=fn;this.popupOptions=options;return this},setLatLng(v){this.latlng=v},setIcon(v){this.icon=v},getElement:()=>null}}}});
  vm.runInContext(['earthquakePopupContent','makeMarker','syncMarkerGroup','renderEarthquakeMarkers'].map(line).join('\n'),c);
  return {c,counts};
}
test('5,000 unchanged earthquakes create zero popup documents and cause zero layer churn on a repeat render',()=>{
  const {c,counts}=markerScope();c.events=Array.from({length:5000},(_,i)=>({id:'e'+i,mag:5,time:1,lat:i%80,lng:i%180,place:'Place '+i}));
  c.renderEarthquakeMarkers(c.events);const cluster=c.clusterLayer;assert.equal(counts.created,5000);assert.equal(counts.popups,0);assert.equal(cluster.size(),5000);
  const before={...counts};c.renderEarthquakeMarkers(c.events.map(e=>({...e})));assert.deepEqual(counts,before);assert.equal(c.clusterLayer,cluster);
  c.renderEarthquakeMarkers(c.events.slice(1));assert.equal(counts.removed,before.removed+1);assert.equal(counts.added,before.added);
});
test('a revision updates the retained marker and lazy popup, including coordinates and major-quake pane',()=>{
  const {c}=markerScope();const e={id:'one',mag:5,lat:10,lng:20,time:1,place:'old'};c.events=[e];c.renderEarthquakeMarkers(c.events);const marker=c.markers.one;
  const initial=marker.popup();assert.equal(initial.innerHTML,'old');assert.equal(marker.popup(),initial);c.events=[{...e,place:'revised',lat:11}];c.renderEarthquakeMarkers(c.events);assert.equal(c.markers.one,marker);assert.equal(marker.popup().innerHTML,'revised');assert.equal(marker.latlng[0],11);
  c.events=[{...e,mag:6.2}];c.renderEarthquakeMarkers(c.events);assert.notEqual(c.markers.one,marker);assert.equal(c.majorLayer.size(),1);assert.equal(c.clusterLayer.size(),0);assert.equal(c.markers.one.options.pane,'majorPane');
});
test('period switches move markers between groups without losing them and deleted events leave the cache',()=>{
  const {c}=markerScope();c.events=[{id:'one',mag:5,lat:1,lng:2,time:1,place:'one'}];c.renderEarthquakeMarkers(c.events);const marker=c.markers.one;
  c.periodDays=7;c.renderEarthquakeMarkers(c.events);assert.equal(c.clusterLayer,null);assert.equal(c.markerLayer.size(),1);assert.equal(c.markers.one,marker);
  c.periodDays=365;c.renderEarthquakeMarkers(c.events);assert.equal(c.clusterLayer.size(),1);assert.equal(c.markerLayer.size(),0);assert.equal(c.markers.one,marker);
  c.events=[];c.renderEarthquakeMarkers([]);assert.equal(c.clusterLayer.size(),0);assert.equal(Object.keys(c.markerCache).length,0);
});
test('viewport resize uses Leaflet size invalidation without clearing any loaded imagery',()=>{
  let invalidates=0,popups=0,redraws=0;
  const c=vm.createContext({mapResizeTimer:null,setTimeout:fn=>fn(),clearTimeout:()=>{},requestAnimationFrame:fn=>fn(),positionMapPopup:()=>popups++,saveMapView:()=>{},map:{invalidateSize:()=>invalidates++,hasLayer:()=>true},satelliteLayer:{redraw:()=>redraws++},streetLayer:{redraw:()=>redraws++},referenceLayer:{redraw:()=>redraws++}});
  vm.runInContext(line('preserveMapViewOnResize'),c);for(let i=0;i<5;i++)c.preserveMapViewOnResize();assert.equal(invalidates,5);assert.equal(popups,5);assert.equal(redraws,0);
});
test('filter inputs are read once per frame while event results and time boundaries stay correct',()=>{
  let reads=0;const c=vm.createContext({el:id=>{reads++;return {value:({magFilter:5,depthFilter:'all',regionFilter:'all'})[id]}},periodStart:()=>10,periodEnd:()=>20});
  vm.runInContext(['currentEventFilter','eventPass','depthPass','areaPass'].map(line).join('\n'),c);const filter=c.currentEventFilter();
  const rows=Array.from({length:1000},()=>({mag:5,time:10,depth:1}));assert.equal(rows.filter(e=>c.eventPass(e,filter)).length,1000);assert.equal(reads,3);assert.equal(c.eventPass({mag:5,time:21,depth:1},filter),false);
});
test('concurrent analysis requests share one computation and responses remain independently readable',async()=>{
  let calls=0,release;const cache=createAnalysisCache({now:()=>1000});const compute=async()=>{calls++;await new Promise(r=>release=r);return {generated:1000}};
  const first=cache('key',10000,compute),second=cache('key',10000,compute);await Promise.resolve();release();const result=await Promise.all([first,second]);assert.equal(calls,1);assert.deepEqual(await result[0].json(),await result[1].json());assert.equal(result[0].headers.get('cache-control'),'public, max-age=9');
});
test('analysis expiration, bounded retention and computation failures cannot seal stale or failed results',async()=>{
  let now=0,calls=0;const cache=createAnalysisCache({now:()=>now,maxEntries:2}),compute=()=>({run:++calls});
  await cache('a',1000,compute);await cache('b',1000,compute);await cache('c',1000,compute);await cache('a',1000,compute);assert.equal(calls,4);
  now=1001;await cache('a',2000,compute);assert.equal(calls,5);
  await assert.rejects(cache('bad',2000,()=>{throw Error('upstream')}));assert.deepEqual(await (await cache('bad',2000,compute)).json(),{run:6});
});
test('edge analysis cache survives a new worker and unavailable cache storage still serves fresh data',async()=>{
  const stored=new Map(),edge={match:async key=>stored.get(key)?.clone(),put:async(key,value)=>stored.set(key,value)};let calls=0;const compute=()=>({run:++calls});
  await createAnalysisCache({now:()=>1000})('key',10000,compute,edge);
  const second=await createAnalysisCache({now:()=>2000})('key',10000,compute,edge);assert.equal(calls,1);assert.deepEqual(await second.json(),{run:1});assert.equal(second.headers.get('cache-control'),'public, max-age=8');
  const broken={match:async()=>{throw Error('cache')},put:async()=>{throw Error('cache')}};assert.deepEqual(await (await createAnalysisCache({now:()=>1000})('fresh',10000,compute,broken)).json(),{run:2});
});
