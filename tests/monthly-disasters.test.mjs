import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {buildMonthlyDisasterPayload as build} from '../lib/monthly-disasters.js';
const DAY=86400000,now=Date.parse('2026-09-08T06:00:00Z'),start=now-30*DAY;
const quake=(id,time,extra={})=>({id,time,mag:5,lat:36,lng:128,place:id,...extra});
const hazard=(id,fromAt,extra={})=>({id,fromAt,lat:35,lng:127,name:id,updatedAt:now,...extra});
const volcano=(id,dates,extra={})=>({id,title:id,categories:[{id:'volcanoes'}],closed:'2026-09-07T00:00:00Z',geometry:dates.map(at=>({type:'Point',coordinates:[139,35],date:new Date(at).toISOString()})),...extra});
test('rolling 30-day window includes both boundaries but excludes old edits, future events and invalid locations',()=>{
  const p=build({now,earthquakes:[quake('start',start),quake('end',now),quake('old',start-1),quake('future',now+1),quake('bad',now,{lat:null})],floods:{events:[hazard('closed',start,{isCurrent:false}),hazard('old-edited',start-1),hazard('future',now+1)]},wildfires:{events:[hazard('fire',now-1),hazard('old-fire',start-1)]}});
  assert.deepEqual(p.counts,{earthquake:2,flood:1,wildfire:1,typhoon:0,volcano:0});assert.equal(p.start,start);assert.equal(p.end,now);
  assert.ok(p.events.every(e=>e.at>=start&&e.at<=now));assert.equal(p.events.find(e=>e.kind==='flood').data.isCurrent,false);
});
test('world magnitude threshold and domestic threshold apply before agency deduplication',()=>{
  const p=build({now,earthquakes:[quake('usgs',now-1000),quake('small',now-2000,{mag:4.4}),quake('far',now-10000,{lat:0})],kma:[quake('kma',now-1100,{source:'KMA',mag:5}),quake('domestic-small',now-DAY,{source:'KMA',mag:2}),quake('too-small',now-DAY,{source:'KMA',mag:1.9})]});
  assert.deepEqual(p.events.map(e=>e.data.id),['kma','far','domestic-small']);
});
test('monthly storms use past observations or original report dates, and never use forecasts',()=>{
  const point=(kind,validAt)=>({kind,validAt,lat:20,lng:130});
  const p=build({now,typhoons:{typhoons:[{id:'observed',firstAt:start-10*DAY,isCurrent:false,points:[point('observed',now-DAY),point('forecast',now+DAY)]},{id:'forecast-only',firstAt:now-DAY,points:[point('forecast',now+DAY)]},{id:'old-edit',firstAt:start-1,points:[point('reported',now)]},{id:'report',firstAt:start,points:[point('reported',now)]}]}});
  assert.deepEqual(p.events.map(e=>e.data.id),['observed','report']);assert.equal(p.events[1].at,start);
});
test('volcanoes require dated event geometry, include ended events and reject catalog entries or future-only points',()=>{
  const p=build({now,volcanoEvents:[null,volcano('recent',[start-10*DAY,now-DAY]),volcano('old',[start-1]),volcano('future',[now+1]),volcano('no-point',[now],{geometry:[{type:'Point',coordinates:[139],date:new Date(now).toISOString()}]}),{id:'catalog',title:'Catalog',lat:35,lng:139}]});
  assert.equal(p.counts.volcano,1);assert.equal(p.events[0].at,now-DAY);assert.equal(p.events[0].data.isCurrent,false);assert.equal(p.events[0].data.icon,'🌋');
});
test('partial source failures preserve available events and report degradation',()=>{
  const p=build({now,floods:{events:[hazard('same',now),hazard('same',now)]},availability:{usgs:false,flood:true,wildfire:false}});
  assert.equal(p.count,1);assert.equal(p.degraded,true);assert.equal(p.availability.usgs,false);assert.match(p.coverageNote,/빠짐없이 포함하지 않/);
});
const source=readFileSync(new URL('../lib/earthquake-worker.js',import.meta.url),'utf8');
const block=source.slice(source.indexOf('  // BEGIN MONTHLY MAP'),source.indexOf('  // END MONTHLY MAP'));
function client(){
  const nodes=new Map(),groups=[],layers=new Set(),timers=[];let calls=0,resolve,reject;
  const el=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',innerHTML:'',classList:{remove(){}},disabled:false});return nodes.get(id)};
  const c=vm.createContext({Date,Array,Object,Number,Error,Promise,mapMode:'month',mapModeMessage:'',el,esc:String,fmtDate:String,fmtTime:String,placeNamesKo:{place:value=>value},document:{hidden:false,createElement:()=>({innerHTML:''})},
    L:{divIcon:options=>({options}),markerClusterGroup:options=>{const group={options,rows:[],clearLayers(){this.rows=[]},addLayers(rows){this.rows.push(...rows)}};groups.push(group);return group},marker:(coords,options)=>({coords,options,bindPopup(fn){this.popup=fn;return this}})},
    map:{hasLayer:layer=>layers.has(layer),addLayer:layer=>layers.add(layer)},prepareDisasterClusters:async()=>{},fetchJson:()=>{calls++;return new Promise((a,b)=>{resolve=a;reject=b})},setInterval:fn=>{timers.push(fn);return timers.length},
    markerIcon:()=>({options:{html:'quake'}}),kmaIcon:()=>({options:{html:'kma'}}),floodIcon:()=>({options:{html:'flood'}}),wildfireIcon:()=>({options:{html:'fire'}}),issueIcon:()=>({options:{html:'volcano'}})
  });vm.runInContext(block,c);
  return {c,nodes,groups,layers,timers,get calls(){return calls},resolve:p=>resolve(p),reject:e=>reject(e)};
}
const sample=()=>build({now:Date.now(),earthquakes:[quake('q',Date.now()-1000)],floods:{events:[hazard('f',Date.now()-1000)]},wildfires:{events:[hazard('w',Date.now()-1000)]}});
test('different disaster kinds share one cluster group with small icons and 44px targets; filtering replaces its markers',()=>{
  const h=client();h.c.monthlyData=sample();h.c.renderMonthlyDisasters();assert.equal(h.groups.length,1);const group=h.groups[0];assert.equal(group.rows.length,3);assert.equal(group.options.spiderfyOnMaxZoom,true);assert.equal(group.options.disableClusteringAtZoom,undefined);
  assert.ok(group.rows.every(m=>m.options.icon.options.iconSize[0]===44));assert.match(h.nodes.get('monthlyFilters').innerHTML,/화산 분화/);
  h.c.monthlyType='flood';h.c.renderMonthlyDisasters();assert.equal(h.groups.length,1);assert.equal(group.rows.length,1);assert.equal(group.rows[0].options.monthlyKind,'flood');
});
test('pending monthly loading cannot restore markers after reset and repeated selection reuses data and one timer',async()=>{
  const h=client(),pending=h.c.loadMonthlyDisasters();await new Promise(r=>setImmediate(r));h.c.mapMode='none';h.resolve(sample());await pending;assert.equal(h.layers.size,0);
  h.c.mapMode='month';await h.c.loadMonthlyDisasters();await h.c.loadMonthlyDisasters();assert.equal(h.calls,1);assert.equal(h.timers.length,1);assert.equal(h.layers.size,1);
  const timer=h.timers[0];timer();await new Promise(r=>setImmediate(r));h.c.mapMode='none';h.reject(Error('offline'));await new Promise(r=>setImmediate(r));assert.equal(h.c.mapModeMessage,'');
});
test('monthly hurricane query includes ended storms while normal live mode retains its source scope',async()=>{
  const fn=source.slice(source.indexOf('async function fetchEonetEvents('),source.indexOf('async function fetchCemsJson('));const urls=[];
  const c=vm.createContext({Set,Error,Array,AbortSignal,encodeURIComponent,EONET_API_ENDPOINT:'https://eonet.gsfc.nasa.gov/api/v3/events',fetch:async url=>{urls.push(new URL(url));return {ok:true,json:async()=>({events:[]})}}});vm.runInContext(fn,c);
  await c.fetchEonetEvents('severeStorms',true);await c.fetchEonetEvents('severeStorms');assert.equal(urls[0].searchParams.get('status'),'all');assert.equal(urls[1].searchParams.get('status'),'open');
});

test('monthly flood and fire reports resolve their own events even when the standalone layers have never loaded',()=>{
  const c=vm.createContext({mapMode:'month',monthlyData:sample(),floodEvents:[],wildfireEvents:[],compoundRiskSites:[],String});vm.runInContext(source.split('\n').find(l=>l.includes('function findDisasterEvent(')),c);assert.equal(c.findDisasterEvent('flood','f').name,'f');assert.equal(c.findDisasterEvent('wildfire','w').name,'w');assert.equal(c.findDisasterEvent('flood','missing'),undefined);
});
