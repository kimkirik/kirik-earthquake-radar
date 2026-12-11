import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {classifyTerrain,validTile} from '../public/sea-level/core.mjs';
import {summarizeTerrain} from '../public/sea-level/overview.mjs';
const text=readFileSync(new URL('../public/sea-level/terrain-worker.mjs',import.meta.url),'utf8');
function queueHarness(){
  const pending=[],output=[];
  const context=vm.createContext({classifyTerrain,validTile,summarizeTerrain,self:{postMessage:r=>output.push(r)},loadTile:coords=>new Promise((resolve,reject)=>pending.push({coords,resolve,reject}))});
  vm.runInContext('const jobs=new Map(),controllers=new Set();let running=0,currentLevels,epoch=0;'+text.slice(text.indexOf('function pump()')),context);
  return {pending,output,render(revision,tiles){context.self.onmessage({data:{type:'render',tiles,levels:{median:revision/10,upper:revision/10,revision}}});},stop(){context.self.onmessage({data:{type:'stop'}});}};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const coords=x=>({x,y:3175,z:13});
const terrain={heights:new Float32Array(65536).fill(NaN),mask:new Uint8Array(65536),connection:new Float32Array(65536).fill(Infinity)};
terrain.heights[0]=.15;terrain.mask[0]=1;terrain.connection[0]=.15;
test('pending terrain reuses its fetch at the latest selection and stamps both successes and failures',async()=>{
  const h=queueHarness();h.render(1,[coords(6976),coords(6977)]);assert.equal(h.pending.length,2);
  h.render(2,[coords(6976),coords(6977)]);assert.equal(h.pending.length,2);
  h.pending[0].resolve(terrain);h.pending[1].reject(Error('timeout'));await settle();
  assert.equal(h.output.length,2);assert(h.output.every(r=>r.revision===2));
  assert.equal(h.output.find(r=>r.type==='tile').dark,1);assert.equal(h.output.find(r=>r.type==='tile').overview.length,3);assert(h.output.some(r=>r.type==='error'));
});
test('cancelled terrain work cannot publish after moving away or closing the layer',async()=>{
  const h=queueHarness();h.render(1,[coords(6976)]);h.render(2,[coords(6977)]);
  h.pending[0].reject(Error('old request failed'));await settle();assert.equal(h.output.length,0);
  h.stop();h.pending[1].resolve(terrain);await settle();assert.equal(h.output.length,0);
});
