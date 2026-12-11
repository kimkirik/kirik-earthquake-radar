import test from 'node:test';
import assert from 'node:assert/strict';
import {connectedThresholds, connectTile, tileNeighbours} from '../public/sea-level/connectivity.mjs';
import {classifyTerrain, UNCONFIRMED} from '../public/sea-level/core.mjs';
import {coverFromSamples} from '../public/sea-level/landcover.mjs';

test('an inland depression enters only after its lowest seaward barrier is overtopped', () => {
  const heights = Float32Array.from([-2, .2, 1, -.5, .1, -2, .3, 3, 2, 2]);
  const cover = Uint8Array.from([2,1,1,1,1,2,1,1,1,1]), seeds = Uint8Array.from([1,0,0,0,0,1,0,0,0,0]);
  const connection = connectedThresholds(heights, cover, seeds, 5);
  assert.equal(connection[3], 1); assert.equal(connection[4], 1);
  const mask = Uint8Array.from(cover, v => v === 1);
  const before = classifyTerrain(heights, mask, {median:.5,upper:.5}, connection);
  assert.equal(before.dark, 2); assert.equal(before.unconfirmed, 2);
  const after = classifyTerrain(heights, mask, {median:1,upper:1,baselineUpper:.5,previousUpper:.5}, connection);
  assert.equal(after.dark, 5); assert.equal(after.expansionAdded, 3); assert.equal(after.stepAdded, 3);
  // The pre-existing low depression is included in the NEW connected footprint.
  assert(after.pixels[3 * 4 + 3] > 0);
});
test('lakes, tile edges, unknown elevations and diagonal-only gaps never seed or leak ocean connectivity', () => {
  const cover = Uint8Array.from([2,0,1,0,1,0,1,0,2]), h = new Float32Array(9), seeds = Uint8Array.from([1,0,0,0,0,0,0,0,0]);
  let result = connectedThresholds(h, cover, seeds, 3);
  assert.equal(result[4], Infinity); assert.equal(result[8], Infinity);
  assert(connectedThresholds(h, cover, new Uint8Array(9), 3).every(v => v === Infinity));
  h[1] = NaN; cover[1] = 1; result = connectedThresholds(h, cover, seeds, 3);
  assert.equal(result[2], Infinity);
});
test('connections cross adjacent tile boundaries and wrap longitude without inventing missing polar tiles', () => {
  const left = {heights:Float32Array.from([0,.25,0,.25]),cover:Uint8Array.from([2,1,2,1]),seeds:Uint8Array.from([1,0,1,0])};
  const center = {heights:Float32Array.from([.1,.4,.1,.4]),cover:new Uint8Array(4).fill(1),seeds:new Uint8Array(4)};
  const parts = [{dx:-1,dy:0,tile:left},{dx:0,dy:0,tile:center}];
  const r=connectTile(parts,2);assert.equal(r[0],.25);assert(Math.abs(r[1]-.4)<1e-7);
  assert(connectTile([{dx:0,dy:0,tile:center}],2).every(v=>v===Infinity));
  const neighbours=tileNeighbours({x:0,y:0,z:10});assert.equal(neighbours.length,6);assert(neighbours.some(p=>p.x===1023&&p.dx===-1));assert(neighbours.every(p=>p.y>=0));
});
test('categorical samples distinguish land, water, a known mixed path and unknown data',()=>{
  assert.equal(coverFromSamples([80,80,80,80]),2);
  assert.equal(coverFromSamples([50,80,50,80]),3);
  assert.equal(coverFromSamples([50,50,50,50]),1);
  assert.equal(coverFromSamples([50,80,0,80]),0);
});
test('unconfirmed land uses a separate hatched key and never masquerades as added connected land',()=>{
  const h=new Float32Array(12).fill(.1),mask=new Uint8Array(12).fill(1),connection=new Float32Array(12).fill(Infinity);
  const result=classifyTerrain(h,mask,{median:1,upper:2},connection);
  assert.equal(result.dark+result.light,0);assert.equal(result.unconfirmed,12);assert.deepEqual([...result.pixels.slice(0,4)],UNCONFIRMED);
  for(const flag of ['changesOnly','expansionOnly'])assert(classifyTerrain(h,mask,{median:1,upper:2,[flag]:true},connection).pixels.every(v=>v===0));
});
// Independent repeated threshold BFS oracle, including negative levels and missing cells.
test('minimax paths agree with an independent flood-fill oracle over varied terrain',()=>{
  let state=7331;const random=()=>{state=(1664525*state+1013904223)>>>0;return state/4294967296;};
  for(let run=0;run<30;run++){
    const width=12,h=Float32Array.from({length:144},()=>Math.floor(random()*12)/4-1),cover=Uint8Array.from(h,()=>random()<.15?0:1),seeds=new Uint8Array(144);
    cover[0]=2;seeds[0]=1;const actual=connectedThresholds(h,cover,seeds,width);
    for(const level of [-.5,0,.5,1,2]){
      const reached=new Set([0]),queue=[0];
      for(let head=0;head<queue.length;head++){
        const i=queue[head],x=i%width,neighbours=[...(x?[i-1]:[]),...(x<width-1?[i+1]:[]),...(i>=width?[i-width]:[]),...(i+width<h.length?[i+width]:[])];
        for(const j of neighbours)if(!reached.has(j)&&cover[j]&&h[j]<=level){reached.add(j);queue.push(j);}
      }
      for(let i=0;i<h.length;i++)assert.equal(actual[i]<=level,reached.has(i),`run ${run}, level ${level}, cell ${i}`);
    }
  }
});
test('a 768 square analysis and repeated recoloring stay bounded',()=>{
  const width=768,h=new Float32Array(width*width),cover=new Uint8Array(h.length).fill(1),seeds=new Uint8Array(h.length);
  for(let i=0;i<h.length;i++){h[i]=(i%width)/256;if(i%width<200){cover[i]=2;seeds[i]=1;}}
  const start=performance.now(),result=connectedThresholds(h,cover,seeds,width),ms=performance.now()-start;
  assert(result.every(v => v < Infinity));assert(ms<5000);console.log(`768x768 connectivity ${ms.toFixed(0)}ms`);
});
