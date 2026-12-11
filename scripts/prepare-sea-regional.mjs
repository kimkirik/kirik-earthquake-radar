// Explicit source refresh; never run during an app request or routine build.
import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {normalizeRegional, regionalUrl} from '../public/sea-level/regional.mjs';
// NASA returns no grid projection at 51°, 4°: do not invent a Netherlands value.
const examples = [{lat:37,lon:126},{lat:25,lon:-81},{lat:-9,lon:179},{lat:1,lon:173},{lat:4,lon:73}];
const rows = await Promise.all(examples.map(async cell => {
  const response = await fetch(regionalUrl(cell), {signal:AbortSignal.timeout(45000)});
  if(!response.ok)throw Error(`NASA response ${response.status}`);
  const raw = await response.text();
  const data = normalizeRegional(JSON.parse(raw), cell, new Date().toISOString().slice(0,10));
  data.sourceSha256 = createHash('sha256').update(raw).digest('hex');
  return [`${cell.lat}/${cell.lon}`,data];
}));
await writeFile(new URL('../public/sea-level/regional-examples.json',import.meta.url), JSON.stringify(Object.fromEntries(rows))+'\n');
console.log('Saved five NASA coastal grid snapshots');
