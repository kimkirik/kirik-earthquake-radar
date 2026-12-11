import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {regionalCell,normalizeRegional,createRegionalLoader,increasingProjection} from '../public/sea-level/regional.mjs';
import {projectionAt} from '../public/sea-level/core.mjs';
import {serveSeaProjection} from '../lib/sea-projection-route.js';
const snapshots=JSON.parse(readFileSync(new URL('../public/sea-level/regional-examples.json',import.meta.url)));
const example=snapshots['37/126'],cell={lat:37,lon:126};
const rows=()=>Object.entries(example.scenarios).map(([scenario,row])=>({...structuredClone(row),scenario,type:'grid',process:'total',confidence:'medium',...cell}));
const request=(query='lat=37&lon=126')=>new Request('https://test.local/api/sea-projection?'+query);
test('regional snapshots retain actual source coordinates, quantiles, hashes and regional variation',()=>{
  const incheon=projectionAt(example,'ssp245',2130),miami=projectionAt(snapshots['25/-81'],'ssp245',2130);
  assert.equal(incheon.median,.779);assert.equal(incheon.upper,1.314);assert.notEqual(miami.median,incheon.median);
  for(const data of Object.values(snapshots)){
    assert.match(data.sourceSha256,/^[a-f0-9]{64}$/);assert.equal(data.baseline,'1995–2014');assert.equal(data.unit,'m');
    for(const scenario of ['ssp126','ssp245','ssp370'])for(let year=2030;year<=2150;year+=5){const p=projectionAt(data,scenario,year);assert(p.lower<=p.median&&p.median<=p.upper);}
  }
});
test('regional selection follows NASA floor convention with signed longitude and bounded polar coverage',()=>{
  assert.deepEqual(regionalCell(25.78,-80.16),{lat:25,lon:-81});assert.deepEqual(regionalCell(37.46,486.59),cell);
  assert.equal(regionalCell(85,0),null);assert.equal(regionalCell(NaN,0),null);
});
test('malformed, mixed-location and ambiguous source rows cannot replace the projection',()=>{
  assert.equal(normalizeRegional(rows(),cell,'2026-09-09').scope,'regional');
  for(const mutate of [r=>r.pop(),r=>r.push(r[0]),r=>r[0].lon++,r=>r[0].height_50.pop(),r=>r[0].height_83[1]=-5,r=>r[0].height_50[1]=null,r=>r[0].year[1]=2035]){
    const r=rows();mutate(r);assert.throws(()=>normalizeRegional(r,cell,'2026-09-09'));
  }
  assert.throws(()=>normalizeRegional([],cell,'2026-09-09'));
});
test('falling relative sea level remains signed and disables increasing-footprint shortcuts',()=>{
  const data=structuredClone(example);data.scenarios.ssp245.height_50=data.scenarios.ssp245.year.map((_,i)=>-.01*i);
  data.scenarios.ssp245.height_17=data.scenarios.ssp245.year.map((_,i)=>-.02*i);
  data.scenarios.ssp245.height_83=data.scenarios.ssp245.year.map((_,i)=>-.005*i);
  assert.equal(increasingProjection(data,'ssp245'),false);assert.equal(projectionAt(data,'ssp245',2030).median,-.01);
});
test('API accepts only bounded grid coordinates and never user-controlled upstream URLs',async()=>{
  let called=0;const fetcher=async()=>{called++;throw Error('must not fetch');};
  for(const query of ['lat=37.1&lon=126','lat=90&lon=1','lat=1&lon=180','lat=1&lon=https://example.com','lon=126'])assert.equal((await serveSeaProjection(request(query),null,fetcher)).status,400);
  assert.equal(called,0);
  const snapshot=await serveSeaProjection(request(),null,fetcher);assert.equal(snapshot.status,200);assert.equal((await snapshot.json()).scenarios.ssp245.height_50[11],.779);assert.equal(called,0);
});
test('regional requests validate upstream data, reuse cache and leave returned headers mutable',async()=>{
  let saved,calls=0;
  const cache={match:async()=>saved,put:async(_,r)=>{saved=r;}};
  const fetcher=async(url,options)=>{calls++;assert.match(url,/^https:\/\/sealevel.nasa.gov\/projection-passthru\//);assert.equal(options.redirect,'manual');return Response.json(rows());};
  for(let i=0;i<2;i++){const r=await serveSeaProjection(request(),cache,fetcher,{});assert.equal(r.status,200);r.headers.set('vary','RSC');assert.equal((await r.json()).grid.lon,126);}
  assert.equal(calls,1);
  for(const upstream of [()=>Response.json([]),()=>Response.json(rows(),{status:302}),()=>new Response('x'.repeat(300001)),()=>{throw Error('offline')}]){
    const r=await serveSeaProjection(request(),null,upstream,{});assert.equal(r.status,502);assert.equal((await r.json()).fallback,'global');
  }
});
test('client caches correct regional data and rejects a response for a different region',async()=>{
  let calls=0;const loader=createRegionalLoader(async()=>{calls++;return Response.json(example)});
  assert.equal((await loader(cell)).scope,'regional');await loader(cell);assert.equal(calls,1);
  await assert.rejects(loader({lat:25,lon:-81}));
});
