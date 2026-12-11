import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fetchGlobalGdacsRecent,cachedGlobalGdacsRecent} from '../lib/global-disaster-feeds.js';
import {buildGdacsFloodPayload} from '../lib/flood-events.js';
import {buildWildfirePayload} from '../lib/wildfire-events.js';
import {buildGlobalCyclonePayload,normalizeEonetCyclone,normalizeGdacsCyclone} from '../lib/global-cyclones.js';
const fixture=name=>JSON.parse(readFileSync(new URL('./fixtures/'+name,import.meta.url)));
const now=Date.parse('2026-09-08T00:00:00+09:00');
const globalFeatures=fixture('gdacs-global-floods-20260908.json').features;
test('global recent flood records retain every validated country, including inactive foreign records',()=>{
  const data=buildGdacsFloodPayload({recentFeatures:globalFeatures,now});
  assert.equal(data.eventCount,98);
  for(const code of ['CAN','JPN','AUS','BRA','NGA','FRA','VNM','ARG'])assert(data.events.some(e=>e.iso3===code),code);
  assert(data.events.some(e=>e.iso3!=='JPN'&&!e.isCurrent));assert(data.countryCount>40);
});
test('closed NASA events and standalone recent Copernicus mapping records are not hidden',()=>{
  const raw={id:'test',title:'Brazil flood',categories:[{id:'floods'}],link:'https://eonet.gsfc.nasa.gov/api/v3/events/test',closed:'2026-09-06T00:00:00Z',geometry:[{type:'Point',coordinates:[-50,-20],date:'2026-09-05T00:00:00Z'}]};
  const cems={code:'EMSR999',category:'Flood',name:'Australia flood',activationTime:'2026-09-05T00:00:00Z',eventTime:'2026-09-04T00:00:00Z',lastUpdate:'2026-09-06T00:00:00Z',centroid:'POINT (150 -30)',countries:['Australia'],closed:false};
  const result=buildGdacsFloodPayload({eonetEvents:[raw],cemsEvents:[cems],now});
  assert.equal(result.eventCount,2);assert.equal(result.currentCount,0);
  assert.equal(result.events.find(e=>e.id==='CEMS-EMSR999').status,'mapping-open');
});
test('wildfires retain recent foreign GDACS and closed NASA records without a Korea-only filter',()=>{
  const base=structuredClone(globalFeatures.find(f=>f.properties.iso3==='AUS'));base.properties.eventtype='WF';base.properties.iscurrent='false';
  base.properties.fromdate='2026-09-01T00:00:00Z';base.properties.todate='2026-09-05T00:00:00Z';base.properties.datemodified='2026-09-06T00:00:00Z';base.properties.url.report='https://www.gdacs.org/report.aspx?eventid=999&eventtype=WF';
  const result=buildWildfirePayload({recentFeatures:[base],now});assert.equal(result.eventCount,1);assert.equal(result.currentCount,0);assert.equal(result.events[0].iso3,'AUS');
});
const row=id=>({properties:{eventid:id,episodeid:1,eventtype:'FL'}});
test('global GDACS pagination fetches beyond page 1 and explicitly leaves country empty',async()=>{
  const urls=[];const result=await fetchGlobalGdacsRecent('FL',45,now,async url=>{const u=new URL(url);urls.push(u);return Response.json({type:'FeatureCollection',features:u.searchParams.get('pageNumber')==='1'?Array.from({length:100},(_,i)=>row(i)): [row(100)]});});
  assert.equal(result.features.length,101);assert(result.complete);assert.equal(urls.length,2);
  assert(urls.every(u=>u.searchParams.has('country')&&u.searchParams.get('country')===''));
});
test('partial, repeated and capped GDACS pages are flagged instead of masquerading as complete',async()=>{
  let n=0;const first=Array.from({length:100},(_,i)=>row(i));
  const partial=await fetchGlobalGdacsRecent('FL',45,now,async()=>{if(n++)throw Error('timeout');return Response.json({type:'FeatureCollection',features:first});});
  assert.equal(partial.features.length,100);assert.equal(partial.complete,false);
  const repeated=await fetchGlobalGdacsRecent('FL',45,now,async()=>Response.json({type:'FeatureCollection',features:first}));assert.equal(repeated.reason,'repeated-page');
  await assert.rejects(fetchGlobalGdacsRecent('unknown',45,now));
});
test('world cyclone feeds include the Atlantic and Pacific without manufacturing forecast tracks',()=>{
  const eonetEvents=fixture('eonet-cyclones-20260908.json').events,gdacsFeatures=fixture('gdacs-cyclones-20260908.json').features;
  const data=buildGlobalCyclonePayload({eonetEvents,gdacsFeatures,now,availability:{jma:false,eonet:true,gdacs:true}});
  assert(data.typhoons.some(s=>/Edouard/i.test(s.name)));assert(data.typhoons.some(s=>/Marie/i.test(s.name)));
  assert.equal(data.typhoons.filter(s=>/Marie/i.test(s.name)).length,1);assert(data.degraded);
  assert(data.typhoons.every(s=>s.points.every(p=>p.kind!=='forecast')));
  assert(data.typhoons.filter(s=>s.sourceType==='gdacs').every(s=>s.points[0].maxWindMs===null&&s.points[0].kind==='reported'));
});
test('cyclone sources reject bad geometry and distinguish actual observations from event centroids',()=>{
  const raw=structuredClone(fixture('eonet-cyclones-20260908.json').events[0]);raw.geometry=[{type:'Point',coordinates:[179,-15],date:'2026-09-06T00:00:00Z'},{type:'Point',coordinates:[-179,-16],date:'2026-09-07T00:00:00Z'}];
  const storm=normalizeEonetCyclone(raw,now);assert.equal(storm.observedTrack[1][1]-storm.observedTrack[0][1],2);assert.equal(storm.points[0].kind,'observed');
  raw.geometry[0].coordinates=[999,999];raw.geometry[1].coordinates=['0',null];assert.equal(normalizeEonetCyclone(raw,now),null);
  const gdacs=structuredClone(fixture('gdacs-cyclones-20260908.json').features[0]);gdacs.geometry.coordinates=[null,37];assert.equal(normalizeGdacsCyclone(gdacs,now),null);
});

test('newer GDACS ended revisions replace older current flags in either input order',()=>{
  for(const type of ['FL','WF']){
    const older=structuredClone(globalFeatures[0]);
    Object.assign(older.properties,{eventtype:type,iscurrent:'true',fromdate:'2026-09-01T00:00:00Z',todate:'2026-09-04T00:00:00Z',datemodified:'2026-09-04T00:00:00Z'});
    older.properties.url.report='https://www.gdacs.org/report.aspx?eventid='+older.properties.eventid+'&eventtype='+type;
    const newer=structuredClone(older);Object.assign(newer.properties,{iscurrent:'false',datemodified:'2026-09-06T00:00:00Z'});
    for(const rows of [[older,newer],[newer,older]]){
      const result=type==='FL'?buildGdacsFloodPayload({recentFeatures:rows,now}):buildWildfirePayload({recentFeatures:rows,now});
      assert.equal(result.eventCount,1);assert.equal(result.currentCount,0);assert.equal(result.events[0].status,'recent-ended');
      assert.equal(result.events[0].updatedAt,Date.parse(newer.properties.datemodified));
    }
  }
});
test('global source cache reuses fresh data and visibly marks stale data during background refresh',async()=>{
  let value={complete:true,features:[row(1)],fetchedAt:now-1000},fetches=0;const tasks=[];
  const cache={match:async()=>Response.json(value),put:async(key,response)=>{value=await response.json();}};
  const fetcher=async()=>{fetches++;return {complete:true,features:[row(2)]};};
  const fresh=await cachedGlobalGdacsRecent('FL',45,now,cache,p=>tasks.push(p),fetcher);
  assert.equal(fetches,0);assert.equal(fresh.features[0].properties.eventid,1);
  value.fetchedAt=now-400000;
  const stale=await cachedGlobalGdacsRecent('FL',45,now,cache,p=>tasks.push(p),fetcher);
  assert.equal(stale.complete,false);assert.equal(stale.stale,true);assert.equal(stale.features[0].properties.eventid,1);
  await Promise.all(tasks);assert.equal(value.features[0].properties.eventid,2);assert.equal(value.fetchedAt,now);
});
test('expired global source cache requires a new result; failed refresh cannot erase a complete snapshot',async()=>{
  let value={complete:true,features:[row(1)],fetchedAt:now-400000},writes=0;const tasks=[];
  const cache={match:async()=>Response.json(value),put:async()=>{writes++;}};
  const broken=async()=>{throw Error('source unavailable');};
  const stale=await cachedGlobalGdacsRecent('FL',45,now,cache,p=>tasks.push(p),broken);
  await Promise.all(tasks);assert.equal(stale.stale,true);assert.equal(writes,0);
  value.fetchedAt=now-86400001;
  await assert.rejects(cachedGlobalGdacsRecent('FL',45,now,cache,p=>tasks.push(p),broken));
  const partial=await cachedGlobalGdacsRecent('FL',45,now,cache,null,async()=>({complete:false,features:[row(2)]}));
  assert.equal(partial.complete,false);assert.equal(writes,0);
});
