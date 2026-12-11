import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeGsi,cleanAhn,selectElevation,ahnUrl,mercatorBounds,terrainRegion} from '../public/sea-level/elevation.mjs';
import {serveSeaElevation} from '../lib/sea-elevation-route.js';
import {connectedThresholds} from '../public/sea-level/connectivity.mjs';
import {readFile} from 'node:fs/promises';
import {fromArrayBuffer} from 'geotiff';
const nl={z:13,x:4189,y:2706},jp={z:13,x:7277,y:3226};
test('retrieved official fixtures preserve georeferencing, negative ground and missing water',async()=>{
  const raw=await readFile(new URL('./fixtures/sea-elevation/ahn-13-4189-2706.tif',import.meta.url));
  const file=await fromArrayBuffer(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)),im=await file.getImage();
  assert.equal(im.getGeoKeys().ProjectedCSTypeGeoKey,3857);assert.equal(im.getWidth(),256);assert.equal(im.getHeight(),256);
  im.getBoundingBox().forEach((v,i)=>assert(Math.abs(v-mercatorBounds(nl)[i])<.01));
  const h=cleanAhn(await im.readRasters({samples:[0],interleave:true}),im.getGDALNoData()),finite=[...h].filter(Number.isFinite);
  assert.equal(finite.length,30841);assert(Math.abs(Math.min(...finite)+1.084355354309082)<1e-5);assert(h.some(Number.isNaN));
  const fixture=JSON.parse(await readFile(new URL('./fixtures/sea-elevation/gsi-samples.json',import.meta.url)));
  const rgba=new Uint8ClampedArray(65536*4);for(const sample of fixture.samples)rgba.set(sample.rgba,(sample.y*256+sample.x)*4);
  const gsi=decodeGsi(rgba);for(const {x,y,metres} of fixture.samples){const actual=gsi[y*256+x];if(metres===null)assert(Number.isNaN(actual));else assert(Math.abs(actual-metres)<1e-5);}
});
test('GSI signed centimetres, zero, negative heights and nodata decode independently of Terrarium',()=>{
  const rgba=new Uint8ClampedArray(65536*4);
  [[0,0,0],[0,0,123],[255,255,133],[128,0,0]].forEach((rgb,i)=>rgba.set([...rgb,255],i*4));
  const h=decodeGsi(rgba);assert.equal(h[0],0);assert(Math.abs(h[1]-1.23)<1e-6);assert(Math.abs(h[2]+1.23)<1e-6);assert(Number.isNaN(h[3]));assert(Number.isNaN(h[4]));
  const ahn=new Float32Array(65536).fill(3.4028234663852886e38);ahn[0]=-2.5;ahn[1]=0;ahn[2]=Infinity;
  const clean=cleanAhn(ahn,3.4028234663852886e38);assert.equal(clean[0],-2.5);assert.equal(clean[1],0);assert(Number.isNaN(clean[2]));assert(Number.isNaN(clean[3]));
});
test('official data retain internal gaps; fallback happens at source level and is disclosed',async()=>{
  const cover=Uint8Array.from([1,1,1,2]),calls=[];
  const partial=await selectElevation(nl,cover,async source=>{calls.push(source);return Float32Array.from([-.2,NaN,.5,NaN]);});
  assert.deepEqual(calls,['ahn']);assert.equal(partial.quality.missing,1);assert.equal(partial.quality.land,3);assert(Number.isNaN(partial.heights[1]));
  const fallback=await selectElevation(jp,cover,async source=>{if(source==='gsi5a')throw Error('404');return new Float32Array(4);});
  assert.equal(fallback.quality.source,'gsi10');assert.deepEqual(fallback.quality.fallbacks,['gsi5a']);
  const global=await selectElevation(nl,cover,async source=>new Float32Array(4).fill(source==='ahn'?NaN:1));
  assert.equal(global.quality.source,'mapzen');assert.deepEqual(global.quality.fallbacks,['ahn']);
  await assert.rejects(selectElevation(nl,cover,async()=>{throw new DOMException('Cancelled','AbortError');}),{name:'AbortError'});
});
test('missing water heights allow ocean paths but missing land, mixed coast and inland lakes remain closed',()=>{
  const h=Float32Array.from([NaN,NaN,.2,NaN,-1,NaN]),c=Uint8Array.from([2,2,1,1,1,2]),s=Uint8Array.from([1,0,0,0,0,0]);
  let result=connectedThresholds(h,c,s,6);assert.equal(result[1],-Infinity);assert(Math.abs(result[2]-.2)<1e-6);assert.equal(result[4],Infinity);assert.equal(result[5],Infinity);
  c[3]=3;result=connectedThresholds(h,c,s,6);assert.equal(result[4],Infinity);
  assert(connectedThresholds(h,c,new Uint8Array(6),6).every(x=>x===Infinity));
});
test('AHN requests use bounded numeric DTM geocoverage, matching projected pixel edges',()=>{
  const u=new URL(ahnUrl(nl));assert.equal(u.hostname,'service.pdok.nl');assert.equal(u.searchParams.get('COVERAGE'),'dtm_05m');assert.equal(u.searchParams.get('WIDTH'),'256');assert.equal(u.searchParams.get('CRS'),'EPSG:3857');
  const b=mercatorBounds(nl),next=mercatorBounds({...nl,x:nl.x+1});assert(Math.abs(b[2]-next[0])<1e-6);
  assert.throws(()=>ahnUrl(jp));assert.throws(()=>ahnUrl({...nl,z:25}));assert.equal(terrainRegion(37.5,127),'');
});
test('elevation proxy rejects arbitrary hosts, oversized bodies and XML exceptions, and tolerates missing cache',async()=>{
  let calls=0;const fetcher=async(url,options)=>{calls++;assert.equal(options.redirect,'manual');return new Response(Uint8Array.from([73,73,42,0,8,0,0,0]),{headers:{'content-type':'image/tiff'}});};
  const req=new Request('https://example.test/api/sea-elevation/ahn/13/4189/2706');
  for(const p of ['https://other.test/','ahn/20/4189/2706','ahn/13/7277/3226','ahn/-1/0/0'])assert.equal((await serveSeaElevation(req,p,null,fetcher)).status,404);
  assert.equal(calls,0);
  const result=await serveSeaElevation(req,'ahn/13/4189/2706',{match(){throw Error();},put(){throw Error();}},fetcher);assert.equal(result.status,200);assert.match(result.headers.get('cache-control'),/86400/);
  for(const response of [new Response('<exception/>',{headers:{'content-type':'application/xml'}}),new Response(new Uint8Array(524289),{headers:{'content-type':'image/tiff'}}),new Response('invalidtiff',{headers:{'content-type':'image/tiff'}})]){
    const error=await serveSeaElevation(req,'ahn/13/4189/2706',null,async()=>response);assert.equal(error.status,502);assert.equal(error.headers.get('cache-control'),'no-store');
  }
});
