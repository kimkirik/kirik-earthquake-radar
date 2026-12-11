import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {summarizeTerrain,overviewColor,overviewLevels,validateOverview,overviewTilePoints,createOverviewReader} from '../public/sea-level/overview.mjs';
import {DARK,ADDED} from '../public/sea-level/core.mjs';
const projections=JSON.parse(readFileSync(new URL('../public/sea-level/projections.json',import.meta.url)));
const options={scenario:'ssp245',year:2150,experiment:'',extraWater:0,compareBaseline:false,changesOnly:false,expansionOnly:false,intervalColors:false};
test('detail presence summaries preserve real land positions and ocean-path thresholds, excluding unknown connections',()=>{
 const tile={heights:new Float32Array(65536).fill(10),mask:new Uint8Array(65536),connection:new Float32Array(65536).fill(Infinity)};
 tile.mask[1]=1;tile.heights[1]=-.5;tile.connection[1]=1.5;
 tile.mask[2]=1;tile.heights[2]=-3; // unknown path must not make a summary
 tile.heights[3]=-10;tile.connection[3]=0; // water must not be painted
 tile.mask[10]=1;tile.heights[10]=.1;tile.connection[10]=.2;
 const points=summarizeTerrain(tile);assert.deepEqual([...points].slice(0,3),[1,0,1.5]);
 assert.equal(points.length,6);assert.equal(points[3],10);assert(Math.abs(points[5]-.2)<1e-6);
 const before=overviewLevels(projections,{...options,year:2030}),later=overviewLevels(projections,options);
 assert.equal(overviewColor(1.5,before),null);assert(overviewColor(.2,later));
});
test('overview selection re-evaluates year, comparison, independent ice and additional-water assumptions',()=>{
 const start=overviewLevels(projections,{...options,year:2030}),end=overviewLevels(projections,options),h=(start.upper+end.upper)/2;
 assert.equal(overviewColor(h,start),null);assert.deepEqual(overviewColor(h,end),ADDED);
 assert.equal(overviewColor(h,overviewLevels(projections,{...options,compareBaseline:true})),null);
 assert.equal(overviewColor(start.upper,overviewLevels(projections,{...options,expansionOnly:true})),null);
 assert.deepEqual(overviewColor(h,overviewLevels(projections,{...options,extraWater:2})),DARK);
 const ice=overviewLevels(projections,{...options,experiment:'allIce'});assert.equal(ice.median,70);assert.deepEqual(overviewColor(60,ice),DARK);
});
test('world index is complete, bounded, hash-verified and contains low coastal samples on multiple continents',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../public/sea-level/overview-index.json',import.meta.url)));
 const bytes=readFileSync(new URL('../public'+manifest.url,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.sha256);
 const index=validateOverview(manifest,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
 assert.equal(index.points,manifest.points);assert.equal(manifest.sourceTiles.length,1146);assert(bytes.length<4000000);
 for(const [name,west,south,east,north] of [['Netherlands',3.3,51,7,54],['Bangladesh',88,20,93,25],['Vietnam',104,8,108,12],['US Gulf',-95,27,-87,31]]){
  let found=0;for(const points of index.buckets.values())for(let i=0;i<points.length;i+=3){const lng=(points[i]+.5)/16384*360-180,lat=Math.atan(Math.sinh(Math.PI*(1-2*(points[i+1]+.5)/16384)))*180/Math.PI;
    if(lng>=west&&lng<=east&&lat>=south&&lat<=north&&(points[i+2]-32768)/100<=2)found++;}
  assert(found>10,name+' missing low coastal samples');
 }
 const tile=overviewTilePoints(index,{x:16,y:10,z:5});assert(tile.parts.length>0);
 assert.throws(()=>validateOverview({...manifest,points:manifest.points+1},bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)));
});
test('overview loading deduplicates downloads and permits retry after failure',async()=>{
 const manifest={schema:2,zoom:6,url:'/sea-level/overview-0000000000000000.bin',points:1,buckets:{'8/5':[0,1]}};
 let calls=0,fail=true;const read=createOverviewReader(async url=>{calls++;if(fail)throw Error('offline');return {ok:true,json:async()=>manifest,arrayBuffer:async()=>new Uint16Array([8192,5120,32768]).buffer};});
 await assert.rejects(read());fail=false;const [a,b]=await Promise.all([read(),read()]);assert.equal(a,b);assert.equal(calls,3);
});
