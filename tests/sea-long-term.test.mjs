import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LONG_TERM_DATA as data} from '../public/sea-level/long-term-data.mjs';
import {LONG_SOURCES,longTermProjection,longTermTerrainLevels,knmiComparisonRows} from '../public/sea-level/long-term.mjs';
import {overviewLevels,overviewColor} from '../public/sea-level/overview.mjs';
import {classifyTerrain} from '../public/sea-level/core.mjs';
const components=JSON.parse(readFileSync(new URL('../data/sea-level-long-term/components.json',import.meta.url)));

test('final p-box reproduces all 24 published total values in Turner Table 2',()=>{
  const published={ssp126:{2300:[.2,.5,2.6,2.9],2400:[.3,.6,3,3.6],2500:[.3,.7,3.6,4.3]},ssp245:{2300:[.7,1.1,4,4.7],2400:[.9,1.3,5.2,6],2500:[1,1.5,6.4,7.6]}};
  for(const [scenario,years] of Object.entries(published))for(const [year,expected] of Object.entries(years))assert.deepEqual(data.turner[scenario][year].map(v=>Number(v.toFixed(1))),expected);
});
test('all source years use the final author ice-sheet envelope and correlated total, not averaged GMSL',()=>{
  for(const [r,s] of [['26','126'],['45','245']])for(const year of LONG_SOURCES.turner.years){
    const values=data.turner['ssp'+s][year];
    for(let i=0;i<4;i++){
      const bound=i<2?Math.min:Math.max;
      const ais=bound(...['DeConto','Bulthuis','Lowry'].map(x=>components[`${x}_2500_RCP${r}_quantiles.csv`][year][i]),components[`LARMIP_2500_SSP${s}_quantiles.csv`][year][i]);
      const gris=bound(components[`Aschwanden_2500_RCP${r}_quantiles.csv`][year][i],components[`GrIS_AR6_2500_SSP${s}_quantiles.csv`][year][i]);
      const other=components[`Glaciers_2500_SSP${s}_quantiles.csv`][year][i]+components[`THE_2500_RCP${r}_quantiles.csv`][year][i]+components[`LWS_2500_RCP${r}_quantiles.csv`][year][i];
      assert.equal(values[i],ais+gris+other);
      if(i)assert(values[i]>=values[i-1]);
    }
  }
});
test('unsupported years/scenarios/ranges fail closed without extrapolation or fake medians',()=>{
  for(const args of [['turner','ssp585',2300],['turner','ssp245',2505],['turner','ssp245',2326],['ipcc','ssp245',2300],['ipcc','ssp126',2250],['ipcc','ssp126',2300,'wide'],['missing','ssp126',2300]])assert.throws(()=>longTermProjection(...args));
  assert.equal(longTermProjection('turner','ssp245',2325).median,null);
  assert.equal(longTermProjection('turner','ssp245',2300).baseline,'2020');
  assert.equal(longTermProjection('ipcc','ssp126',2300).baseline,'1995–2014');
});
test('wider uncertainty includes central range and later source years recolor detail and overview',()=>{
  const early=longTermTerrainLevels(longTermProjection('turner','ssp245',2150)),late=longTermTerrainLevels(longTermProjection('turner','ssp245',2500));
  const wide=longTermProjection('turner','ssp245',2500,'wide');
  assert(wide.lower<late.median&&wide.upper>late.upper);
  assert.equal(overviewColor(3,early),null);assert(overviewColor(3,late));
  assert.deepEqual(overviewLevels(null,{year:2500,scenario:'ssp585',longTermLevels:late}),late);
  const n=256*256,heights=new Float32Array(n).fill(3),mask=new Uint8Array(n).fill(1),connection=new Float32Array(n).fill(3);
  assert.equal(classifyTerrain(heights,mask,early,connection).light,0);
  assert.equal(classifyTerrain(heights,mask,late,connection).light,n);
});
test('KNMI regional comparison retains its own baseline, real endpoint, and absent median',()=>{
  assert.equal(knmiComparisonRows().length,3);
  for(const row of knmiComparisonRows()){assert.equal(row.baseline,'1995–2014');assert.equal(row.sourceTime,2300.5);assert.equal(row.median,null);}
  assert.deepEqual(knmiComparisonRows()[0].ssp585,[2.1026244816687383,5.986941519046839]);
});
