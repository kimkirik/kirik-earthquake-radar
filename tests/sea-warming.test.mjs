import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WARMING_SOURCE,WARMING_TEMPERATURES,WARMING_HORIZONS,warmingProjection,warmingTerrainLevels} from '../public/sea-level/warming.mjs';
import {classifyTerrain,DARK,LIGHT} from '../public/sea-level/core.mjs';
import {overviewLevels,overviewColor} from '../public/sea-level/overview.mjs';
const source=JSON.parse(readFileSync(new URL('../data/sea-level-warming/ipcc-table-9-10.json',import.meta.url)));

test('all 20 records match independently extracted published IPCC table values',()=>{
  assert.deepEqual(WARMING_TEMPERATURES,source.temperatures);
  assert.equal(WARMING_SOURCE.seaLevelBaseline,source.seaLevelBaseline);
  for(const [horizon,rows] of Object.entries(source.rows))rows.forEach(([lower,median,upper],i)=>{
    const p=warmingProjection(source.temperatures[i],horizon);
    assert.deepEqual([p.lower,p.median,p.upper],[lower,median,upper]);
    assert.equal(p.scope,'global');assert.equal(p.interpolated,false);
    assert.equal(p.quantiles,median!==null);
  });
});
test('calendar years, temperature definitions and millennial time scales stay separate',()=>{
  const near=warmingProjection(3,'2100'),far=warmingProjection(3,'commitment2000');
  assert.equal(near.year,2100);assert.equal(near.timeScaleYears,null);assert.equal(near.median,.61);
  assert.equal(near.temperatureDefinition,'2081–2100 mean warming');
  assert.equal(far.year,null);assert.equal(far.timeScaleYears,2000);assert.equal(far.median,null);
  assert.equal(far.temperatureDefinition,'peak warming');assert.equal(far.confidence,'low');
  assert.deepEqual([far.lower,far.upper],[4,10]);
});
test('unsupported temperatures, years and altered source values cannot enter the painter',()=>{
  for(const t of [0,1,2.5,3.5,6,NaN,Infinity,'3'])assert.throws(()=>warmingProjection(t,'2100'));
  for(const h of ['2035','2200','2000','4026','__proto__','toString',''])assert.throws(()=>warmingProjection(2,h));
  const p=warmingProjection(2,'commitment2000');assert.throws(()=>warmingTerrainLevels({...p,upper:70}));
  p.upper=200;assert.equal(warmingProjection(2,'commitment2000').upper,6);
});
test('published warming changes alter detail and overview at real height thresholds, without inflating area',()=>{
  const heights=Float32Array.of(0,1,2,3,4,6,10,12,16,19,22,30,37,38);
  const mask=new Uint8Array(heights.length).fill(1), connection=new Float32Array(heights.length);
  let prior=0;
  for(const t of WARMING_TEMPERATURES){
    const p=warmingProjection(t,'commitment2000'),levels=warmingTerrainLevels(p);
    const tile=classifyTerrain(heights,mask,levels,connection);
    const expected=heights.filter(h=>h<=p.upper).length;
    assert.equal(tile.dark+tile.light,expected);assert(expected>=prior);prior=expected;
    const overview=overviewLevels(null,{longTermLevels:levels});
    for(const h of heights)assert.deepEqual(overviewColor(h,overview),h<=p.lower?DARK:h<=p.upper?LIGHT:null);
  }
  assert(warmingTerrainLevels(warmingProjection(5,'commitment2000')).upper>10);
  assert.equal(Object.keys(WARMING_HORIZONS).length,4);
});
