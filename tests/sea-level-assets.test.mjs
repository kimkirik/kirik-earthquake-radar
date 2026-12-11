import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {SEA_LEVEL_CLIENT_URL} from '../lib/sea-level-assets.js';
const read=path=>readFileSync(new URL('../public'+path,import.meta.url),'utf8');
const digest=text=>createHash('sha256').update(text).digest('hex').slice(0,16);
test('versioned sea-level modules contain their matching UI/core and retain the legacy entry point',async()=>{
  const client=read(SEA_LEVEL_CLIENT_URL);
  assert.equal(SEA_LEVEL_CLIENT_URL,'/sea-level/app-'+digest(client)+'.mjs');
  assert.equal(client,read('/sea-level/map.mjs'));assert.doesNotMatch(client,/^import\s/m);
  const workerUrl=client.match(/\/sea-level\/terrain-[a-f0-9]+\.mjs/)?.[0];assert(workerUrl);
  const worker=read(workerUrl);assert.equal(workerUrl,'/sea-level/terrain-'+digest(worker)+'.mjs');assert.doesNotMatch(worker,/^import\s/m);
  const module=await import(new URL('../public'+SEA_LEVEL_CLIENT_URL,import.meta.url));assert.equal(typeof module.mountSeaLevel,'function');assert.equal(typeof module.prepareSeaLevelPanel,'function');
  assert(client.includes('seaLevelZoom'));assert(client.includes('seaLevelCompare'));
});
