import test from 'node:test';
import assert from 'node:assert/strict';
import {coverTileId,coverParts,applyCoverRaster,landFromSamples} from '../public/sea-level/landcover.mjs';
import {classifyTerrain} from '../public/sea-level/core.mjs';
import {serveSeaLandCover} from '../lib/sea-landcover-route.js';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const coverage=new Set(JSON.parse(readFileSync(new URL('../public/sea-level/worldcover-index.json',import.meta.url))).tiles);
test('global COG selection handles southern/western boundaries and never wraps into another coastline',()=>{
  assert.equal(coverTileId(37.46,126.59),'N36E126');assert.equal(coverTileId(51.95,4.22),'N51E003');assert.equal(coverTileId(25.78,-80.16),'N24W081');assert.equal(coverTileId(-.01,-.01),'S03W003');
  const parts=coverParts({x:6976,y:3175,z:13},coverage);assert.equal(parts.length,1);assert.equal(parts[0].id,'N36E126');assert.equal(parts[0].width,512);assert.equal(parts[0].height,512);
  const equator=coverParts({x:31,y:31,z:6},coverage);assert.ok(equator.every(p=>p.width<=512&&p.height<=512));assert.throws(()=>coverParts({x:0,y:0,z:13},coverage));
});
test('water, unknown and mixed boundary cells remain transparent for every selected water level, including negative land',()=>{
  assert.equal(landFromSamples([80,80,80,80]),false);assert.equal(landFromSamples([50,50,50,80]),false);assert.equal(landFromSamples([50,0,50,50]),false);assert.equal(landFromSamples([50,50,999,50]),false);assert.equal(landFromSamples([10,50,60,90]),true);
  const mask=Uint8Array.from([landFromSamples([50,50,50,50]),landFromSamples([80,80,80,80]),landFromSamples([50,80,50,50])]);
  for(const upper of [.1,.5,1,3.3,70]){const r=classifyTerrain(Float32Array.from([-3,-10,-.5]),mask,{median:upper,upper});assert.equal(r.dark,1);assert.ok(r.pixels[3]);assert.equal(r.pixels[7],0);assert.equal(r.pixels[11],0);}
});
test('Mercator resampling uses categorical nearest samples with four subcell checks',()=>{
  const coords={x:6976,y:3175,z:13},part=coverParts(coords,coverage)[0],mask=new Uint8Array(65536),raster=new Uint8Array(512*512).fill(50);
  // Left half is known water; mixed boundary cells must also stay excluded.
  for(let y=0;y<512;y++)raster.fill(80,y*512,y*512+256);
  applyCoverRaster(mask,coords,part,raster);assert.equal(mask[128*256+10],0);assert.equal(mask[128*256+230],1);
  assert.throws(()=>applyCoverRaster(mask,coords,part,new Uint8Array(2)));
});
const req=(range,tile='N36E126')=>new Request('https://site.test/api/sea-landcover/'+tile,{headers:range?{Range:range}:{}});
test('COG proxy only permits known public tiles and bounded single byte ranges',async()=>{
  let calls=0;const fetcher=async()=>{calls++;throw Error('must not run')};
  for(const range of [null,'bytes=0-','bytes=0-3,10-20','bytes=10-1','bytes=0-1048576','bytes=2147483648-2147483649'])assert.equal((await serveSeaLandCover(req(range),'N36E126',null,fetcher)).status,416);
  assert.equal((await serveSeaLandCover(req('bytes=0-3'),'evil',null,fetcher)).status,404);assert.equal(calls,0);
});
test('proxy serves exact bytes, reuses range-specific cache, and rejects redirects/full-file fallback',async()=>{
  let calls=0;const entries=new Map(),cache={match:async k=>entries.get(k.url)?.clone(),put:async(k,v)=>entries.set(k.url,v)};
  const fetcher=async(url,options)=>{calls++;assert.match(url,/ESA_WorldCover_10m_2021_v200_N36E126_Map.tif$/);assert.equal(options.redirect,'manual');assert.equal(options.headers.Range,'bytes=0-3');return new Response(Uint8Array.from([73,73,42,0]),{status:206,headers:{'content-range':'bytes 0-3/100'}})};
  for(let i=0;i<2;i++){const r=await serveSeaLandCover(req('bytes=0-3'),'N36E126',cache,fetcher);assert.equal(r.status,206);assert.equal(r.headers.get('content-range'),'bytes 0-3/100');assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[73,73,42,0]);}assert.equal(calls,1);
  for(const status of [200,302]){const r=await serveSeaLandCover(req('bytes=0-3'),'N36E126',null,async()=>new Response('bad',{status}));assert.equal(r.status,502);}
});
test('the visible Map only navigation clears overlays before scrolling, without changing alert settings',()=>{
  const source=readFileSync(new URL('../lib/earthquake-worker.js',import.meta.url),'utf8');
  const line=source.split('\n').find(l=>l.includes("document.querySelectorAll('.quickNav a')"));const calls=[],target={scrollIntoView(){calls.push('scroll')},focus(){}};let click;
  const link={addEventListener:(event,fn)=>{click=fn},getAttribute:()=> '#map'};
  const c=vm.createContext({document:{querySelectorAll:()=>[link],querySelector:()=>target},selectMapMode:mode=>calls.push(mode),matchMedia:()=>({matches:true})});vm.runInContext(line,c);click({preventDefault(){}});assert.deepEqual(calls,['none','scroll']);assert.match(source,/href="#map"[^>]*>지도만<\/a>/);
});
test('unavailable cache never prevents a valid public COG range response',async()=>{
  for(const cache of [{match(){throw Error('unavailable')},put(){throw Error('unavailable')}},{match:async()=>{throw Error('unavailable')},put:async()=>{throw Error('unavailable')}}]){
    const r=await serveSeaLandCover(req('bytes=0-3'),'N36E126',cache,async()=>new Response(Uint8Array.from([73,73,42,0]),{status:206,headers:{'content-range':'bytes 0-3/100'}}));
    assert.equal(r.status,206);assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[73,73,42,0]);
  }
});
