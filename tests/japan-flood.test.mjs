import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {buildGdacsFloodPayload} from '../lib/flood-events.js';
import {buildVerifiedJapanFloodEvents} from '../lib/japan-flood-context.js';
const now=Date.parse('2026-09-08T00:00:00+09:00');
const japanFeatures=JSON.parse(readFileSync(new URL('./fixtures/gdacs-japan-20260908.json',import.meta.url))).features;
const source=readFileSync(new URL('../lib/earthquake-worker.js',import.meta.url),'utf8');
const line=name=>source.split('\n').find(s=>s.includes('function '+name+'('));

test('Japan country search restores both current and recent records omitted from the global map feed',()=>{
  const result=buildGdacsFloodPayload({japanFeatures,now});
  assert.equal(result.japanEventCount,2);assert.equal(result.japanCurrentCount,1);
  assert.equal(result.events.find(e=>e.eventId===1104090).isCurrent,false);
});
test('local damage reports merge only known event aliases and keep September 7 separate from September 3',()=>{
  const result=buildGdacsFloodPayload({japanFeatures,supplementalEvents:buildVerifiedJapanFloodEvents(now),now});
  assert.equal(result.japanEventCount,5);assert.equal(result.japanCurrentCount,1);
  const iwaki=result.events.find(e=>e.id==='JP-IWAKI-20260907');
  assert.equal(iwaki.status,'reported');assert.equal(iwaki.isCurrent,false);
  assert.equal(iwaki.eventTimePrecision,'day');assert.equal(iwaki.alertLevel,'Unknown');
  const toyama=result.events.find(e=>e.aliases.includes('GDACS-FL-1104140'));
  assert.equal(toyama.isCurrent,true);assert.equal(toyama.alertLevel,'Green');assert.notEqual(toyama.id,iwaki.id);
  assert.match(result.events.find(e=>e.aliases.includes('GDACS-FL-1104090')).name,/지바/);
});
test('dated reports never claim ongoing flooding, never refresh their publication clock, and expire',()=>{
  const first=buildVerifiedJapanFloodEvents(now),later=buildVerifiedJapanFloodEvents(now+86400000);
  assert.deepEqual(first,later);assert(first.every(e=>!e.isCurrent&&e.snapshot));
  assert.equal(buildVerifiedJapanFloodEvents(Date.parse('2026-08-01')).length,0);
  assert.equal(buildVerifiedJapanFloodEvents(Date.parse('2026-10-24')).length,0);
  assert(!buildVerifiedJapanFloodEvents(Date.parse('2026-09-07T16:59:00+09:00')).some(e=>e.id==='JP-IWAKI-20260907'));
});
test('Japan connection failures remain visible while dated official evidence stays available',()=>{
  const result=buildGdacsFloodPayload({now,supplementalEvents:buildVerifiedJapanFloodEvents(now),sourceAvailability:{recent:false}});
  assert.equal(result.degraded,true);assert.equal(result.japanEventCount,5);assert.equal(result.japanCurrentCount,0);
  assert.match(result.coverageNote,/実時間|실시간/);
});
test('the server requests every country and retains bounded official context during an upstream outage',async()=>{
  const code=source.slice(source.indexOf('async function fetchGdacsFloods('),source.indexOf('async function fetchGdacsWildfireFeatureCollection('));
  const urls=[];
  const context=vm.createContext({Date,Promise,encodeURIComponent,DAY_MS:86400000,GDACS_FLOOD_MAP_ENDPOINT:'https://gdacs.test/map',
    buildGdacsFloodPayload,buildVerifiedJapanFloodEvents,buildVerifiedRasuwaFloodEvent:()=>null,
    fetchGdacsFloodFeatureCollection:async()=>[],fetchGlobalGdacsRecent:async(type,days)=>{urls.push([type,days]);return {features:japanFeatures,complete:true};},
    fetchEonetEvents:async()=>[],fetchCemsFloodActivations:async()=>[]});
  vm.runInContext(code,context);const data=await context.fetchGdacsFloods(now);
  assert.equal(data.japanEventCount,5);assert.deepEqual(urls,[['FL',45]]);
  context.fetchGlobalGdacsRecent=context.fetchGdacsFloodFeatureCollection=context.fetchEonetEvents=context.fetchCemsFloodActivations=async()=>{throw Error('offline');};
  const degraded=await context.fetchGdacsFloods(now);assert(degraded.degraded);assert.equal(degraded.japanEventCount,5);
  await assert.rejects(context.fetchGdacsFloods(Date.parse('2026-11-01')));
});
test('default flood focus includes all records; Japan focus chooses its latest occurrence instead of Nepal',()=>{
  const events=buildVerifiedJapanFloodEvents(now);events.push({id:'nepal',iso3:'NPL',lat:28,lng:85,fromAt:now+1,updatedAt:now+1,isCurrent:true});
  const focused=[],bounds=[];
  const context=vm.createContext({floodEvents:events,focusFloodEvent:e=>focused.push(e.id),L:{latLngBounds:x=>x},map:{fitBounds:x=>bounds.push(x)}});
  vm.runInContext([line('fitFloods'),line('focusRequestedFlood')].join('\n'),context);
  context.focusRequestedFlood();assert.equal(bounds[0].length,6);assert.equal(focused.length,0);
  context.focusRequestedFlood('JPN');assert.deepEqual(focused,['JP-IWAKI-20260907']);
  context.focusRequestedFlood('NPL');assert.equal(focused[1],'nepal');
});
test('Japan controls and evidence distinguish report dates, exact times and current warning links',()=>{
  for(const id of ['floodJapanFocus','floodNepalFocus'])assert(source.includes('id="'+id+'"'));
  const context=vm.createContext({Intl,Date,fmtTime:()=> '2026. 9. 7. 17:00'});
  vm.runInContext([line('disasterStatusLabel'),line('disasterEventTime'),line('floodContextNote')].join('\n'),context);
  const e=buildVerifiedJapanFloodEvents(now)[0];
  assert.match(context.disasterStatusLabel(e),/현재 상태 미확인/);
  assert.match(context.disasterEventTime(e),/시각 미확인/);
  assert.match(context.floodContextNote(e),/자동 갱신되지 않습니다/);
  assert(source.includes('https://www.jma.go.jp/bosai/#contents=warning'));
});
