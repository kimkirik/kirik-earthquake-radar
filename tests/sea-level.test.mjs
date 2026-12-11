import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, statSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import vm from 'node:vm';
import {SCENARIOS, EXPERIMENTS, projectionRange, projectionAt, selectedLevels, classifyTerrain, decodeTerrain, validTile, createLru, DARK, LIGHT, ADDED, projectionBands, intervalColor} from '../public/sea-level/core.mjs';
import {SEA_LEVEL_HTML, SEA_LEVEL_CSS} from '../lib/sea-level-ui.js';
const data = JSON.parse(readFileSync(new URL('../public/sea-level/projections.json', import.meta.url)));

test('delayed initial location cannot override a selected coast or an active sea level panel', () => {
  const source = readFileSync(new URL('../lib/earthquake-worker.js', import.meta.url), 'utf8');
  const code = source.split('\n').find(line => line.includes('function focusInitialLocation()'));
  function run({moved=false, seaMode=false, error=false}={}) {
    let success, failure, listener, cleaned=0, views=0;
    const context = vm.createContext({navigator:{geolocation:{getCurrentPosition(ok,fail){success=ok;failure=fail;}}},
      document:{querySelector(){return seaMode;}},
      map:{on(event,fn){assert.equal(event,'movestart');listener=fn;},off(event,fn){assert.equal(fn,listener);cleaned++;},setView(){views++;}}});
    vm.runInContext(code+';focusInitialLocation()',context);
    if(moved)listener();
    if(error)failure();else success({coords:{latitude:37.5,longitude:127}});
    assert.equal(cleaned,1);return views;
  }
  assert.equal(run(),1);assert.equal(run({moved:true}),0);
  assert.equal(run({seaMode:true}),0);assert.equal(run({error:true}),0);
});

test('NASA source anchors retain their baseline, actual medians and 83rd percentiles', () => {
  assert.equal(data.baseline, '1995–2014'); assert.equal(data.confidence, 'medium'); assert.equal(data.scope, 'global');
  for (const [scenario, median, upper] of [['ssp126', .436, .615], ['ssp245', .556, .759], ['ssp370', .679, .901]]) {
    assert.equal(projectionAt(data, scenario, 2100).median, median); assert.equal(projectionAt(data, scenario, 2100).upper, upper);
  }
  assert.equal(projectionAt(data, 'ssp370', 2150).upper, 1.652);
});

test('all 75 scenario/year combinations stay ordered and interpolate only between real anchors', () => {
  for (const scenario of Object.keys(SCENARIOS)) {
    let previous = 0;
    for (let year = 2030; year <= 2150; year += 5) {
      const p = projectionAt(data, scenario, year);
      assert(p.lower <= p.median && p.median <= p.upper); assert(p.median >= previous); previous = p.median;
      assert.equal(p.interpolated, year % 10 === 5);
      if (p.interpolated) assert.equal(p.median, (projectionAt(data, scenario, year - 5).median + projectionAt(data, scenario, year + 5).median) / 2);
    }
  }
  for (const year of [2025, 2155, 2032, NaN, '2030']) assert.throws(() => projectionAt(data, 'ssp245', year));
  assert.throws(() => projectionAt(data, 'unknown', 2050));
});

test('ice loss experiments replace the dated scenario and never double count projected ice loss', () => {
  for (const [id, experiment] of Object.entries(EXPERIMENTS)) {
    const a = selectedLevels(data, 'ssp126', 2030, id), b = selectedLevels(data, 'ssp370', 2150, id);
    assert.deepEqual(a, b); assert.equal(a.median, experiment.metres); assert.equal(a.upper, a.median);
  }
  assert.equal(selectedLevels(data, 'ssp245', 2100, '').median, .556);
  assert.throws(() => selectedLevels(data, 'ssp245', 2100, 'unknown'));
});

test('terrain decoding preserves fractions, negative land and nodata', () => {
  const decoded = decodeTerrain(new Uint8ClampedArray([128,0,128,255, 127,255,0,255, 0,0,0,255, 128,3,0,0]));
  assert.equal(decoded[0], .5); assert.equal(decoded[1], -1); assert(Number.isNaN(decoded[2])); assert(Number.isNaN(decoded[3]));
});

test('the two masks are disjoint, exclude present ocean and preserve below-sea-level land', () => {
  const heights = new Float32Array([-2, -2, 0, .5, .75, 1, 1.1, NaN]);
  const {pixels, dark, light} = classifyTerrain(heights, new Uint8Array([0,1,1,1,1,1,1,1]), {median:.5, upper:1});
  assert.equal(dark, 3); assert.equal(light, 2);
  assert.deepEqual([...pixels.slice(0,4)], [0,0,0,0]);
  assert.deepEqual([...pixels.slice(4,8)], DARK); assert.deepEqual([...pixels.slice(16,20)], LIGHT);
  assert.equal(pixels[27], 0); assert.equal(pixels[31], 0);
  assert.throws(() => classifyTerrain(heights, new Uint8Array(8), {median:1, upper:.5}));
});

test('terrain requests and retention are bounded', () => {
  assert(validTile({x:0,y:0,z:6})); assert(validTile({x:8191,y:8191,z:13})); assert(validTile({x:16383,y:16383,z:14}));
  for (const tile of [{x:-1,y:0,z:6},{x:64,y:0,z:6},{x:0,y:0,z:15},{x:0,y:0,z:5}]) assert(!validTile(tile));
  const cache = createLru(2); cache.set('a', 1); cache.set('b', 2); cache.get('a'); cache.set('c', 3);
  assert.equal(cache.size, 2); assert.equal(cache.get('b'), undefined); assert.equal(cache.get('a'), 1);
  cache.clear(); assert.equal(cache.size, 0);
});

function isLand(lat, lon) {
  const x = (lon + 180) / 360, y = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2;
  const index = JSON.parse(readFileSync(new URL('../public/sea-level/land-index.json', import.meta.url)));
  const key = `${Math.floor(x*32)}-${Math.floor(y*32)}`;
  if (!index.tiles.includes(key)) return false;
  const {rings} = JSON.parse(readFileSync(new URL(`../public/sea-level/land/${key}.json`, import.meta.url)));
  let inside = false;
  for (const ring of rings) for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const [xi,yi]=ring[i], [xj,yj]=ring[j];
    if ((yi>y)!==(yj>y) && x<(xj-xi)*(y-yi)/(yj-yi)+xi) inside=!inside;
  }
  return inside;
}
test('partitioned public coastline keeps real inland samples and excludes offshore ocean', () => {
  assert(isLand(37.56,126.98)); assert(isLand(51.92,4.48)); assert(isLand(25.78,-80.25));
  assert(!isLand(37.4,125.5)); assert(!isLand(25.78,-79.9)); assert(!isLand(0,-140));
  assert(statSync(new URL('../public/sea-level/land/27-12.json', import.meta.url)).size < 300000);
});

test('public controls distinguish 5-year estimates and undated experiments, with no overlapping absolute panel', () => {
  assert.match(SEA_LEVEL_HTML, /min="2030" max="2150" step="5"/);
  for (const id of ['seaLevelPanel','seaLevelClose','seaLevelBack','seaLevelRetry']) assert(SEA_LEVEL_HTML.includes(`id="${id}"`));
  assert.match(SEA_LEVEL_HTML, /확정 침수 예측이 아닙니다/); assert.match(SEA_LEVEL_HTML, /고도 기준면/);
  assert.match(SEA_LEVEL_CSS, /seaMode\{display:flex;flex-direction:column/);
});

test('changing all 25 years classifies cached terrain without any network operation', () => {
  const heights = Float32Array.from({length:256*256}, (_,i) => i % 200 / 100), land = new Uint8Array(heights.length).fill(1);
  const start = performance.now(); let total = 0;
  for(let year=2030;year<=2150;year+=5) total += classifyTerrain(heights,land,projectionAt(data,'ssp245',year)).dark;
  assert(total > 0); console.log(`25 cached 256px tile recolorings: ${(performance.now()-start).toFixed(1)}ms`);
});

test('every scenario expands or preserves median and total masks, while added highlights never expand the classified footprint',()=>{
  const heights=Float32Array.from({length:2048},(_,i)=>i/1000-.1),land=new Uint8Array(2048).fill(1);
  for(const scenario of Object.keys(SCENARIOS)){
    let dark=0,total=0,added=0;
    for(let year=2030;year<=2150;year+=5){const levels={...projectionAt(data,scenario,year),baselineMedian:projectionAt(data,scenario,2030).median};
      const normal=classifyTerrain(heights,land,levels),highlight=classifyTerrain(heights,land,{...levels,highlightAdded:true});
      assert(normal.dark>=dark);assert(normal.dark+normal.light>=total);assert(normal.added>=added);
      assert.equal(normal.dark,highlight.dark);assert.equal(normal.light,highlight.light);assert.equal(normal.added,highlight.added);
      if(year===2030)assert.equal(normal.added,0);else assert(normal.added>0);
      dark=normal.dark;total=normal.dark+normal.light;added=normal.added;
    }
  }
  const small=classifyTerrain(new Float32Array([0,2]),new Uint8Array([1,1]),{median:.2,upper:.3,baselineMedian:.1,highlightAdded:true});
  assert.equal(small.added,0);assert.equal(small.dark,1); // Small water-level changes need not cross a terrain-cell height.
  const cell=classifyTerrain(new Float32Array([.5]),new Uint8Array([1]),{median:.6,upper:.7,baselineMedian:.2,highlightAdded:true});
  assert.deepEqual([...cell.pixels],ADDED);
});


test('projection bounds come from available source anchors and reject extrapolation', () => {
  for(const scenario of Object.keys(SCENARIOS)) assert.deepEqual(projectionRange(data,scenario),{min:2030,max:2150});
  const shorter=structuredClone(data);
  for(const key of ['year','height_17','height_50','height_83']) shorter.scenarios.ssp245[key]=shorter.scenarios.ssp245[key].slice(0,9);
  assert.deepEqual(projectionRange(shorter,'ssp245'),{min:2030,max:2100});
  assert.throws(()=>projectionAt(shorter,'ssp245',2105));
  assert.equal(projectionAt(shorter,'ssp245',2100).median,.556);
});

test('five-year difference paints only newly covered cells and never enlarges the classified footprint',()=>{
  const heights=new Float32Array([0,.1,.1171875,.125,.1484375,.15,1,NaN]),land=new Uint8Array(8).fill(1);
  const previous=projectionAt(data,'ssp245',2030),current=projectionAt(data,'ssp245',2035);
  const full=classifyTerrain(heights,land,current);
  const delta=classifyTerrain(heights,land,{...current,previousUpper:previous.upper,changesOnly:true});
  assert.equal(delta.stepAdded,3);assert.equal(delta.stepPixel,2);
  assert.equal(delta.dark,full.dark);assert.equal(delta.light,full.light);
  for(let i=0;i<heights.length;i++) {
    const expected=Number.isFinite(heights[i])&&heights[i]>previous.upper&&heights[i]<=current.upper;
    assert.equal(delta.pixels[i*4+3]>0,expected);
    if(expected){assert(full.pixels[i*4+3]>0);assert.deepEqual([...delta.pixels.slice(i*4,i*4+4)],ADDED);}
  }
  const flat=classifyTerrain(new Float32Array([0,1]),new Uint8Array([1,1]),{...current,previousUpper:previous.upper,changesOnly:true});
  assert.equal(flat.stepAdded,0);assert.equal(flat.stepPixel,-1);assert(flat.pixels.every(v=>v===0));
});


test('five-year colors preserve the physical footprint and the first-entry color for every scenario and year', () => {
  const heights = Float64Array.from({length:2200}, (_,i) => i / 1000 - .2), land = new Uint8Array(heights.length).fill(1);
  land[201] = 0; heights[202] = NaN;
  const colors = new Set();
  for (let year=2030;year<=2150;year+=5) colors.add(intervalColor(year).join(','));
  assert.equal(colors.size,25);
  for (const scenario of Object.keys(SCENARIOS)) {
    let prior;
    for (let year=2030;year<=2150;year+=5) {
      const levels=projectionAt(data,scenario,year), bands=projectionBands(data,scenario,year);
      const full=classifyTerrain(heights,land,levels), colored=classifyTerrain(heights,land,{...levels,bands});
      assert.equal(colored.dark,full.dark);assert.equal(colored.light,full.light);
      for (let i=0;i<heights.length;i++) {
        assert.equal(colored.pixels[i*4+3]>0,full.pixels[i*4+3]>0);
        if(prior?.pixels[i*4+3]) assert.deepEqual(colored.pixels.slice(i*4,i*4+4),prior.pixels.slice(i*4,i*4+4));
      }
      prior=colored;
      // Test exact threshold equality without Float32 rounding hiding off-by-one errors.
      const boundaries=Float64Array.from(bands,b=>b.upper), mask=new Uint8Array(bands.length).fill(1);
      const atBoundary=classifyTerrain(boundaries,mask,{...levels,bands});
      bands.forEach((b,i)=>assert.deepEqual([...atBoundary.pixels.slice(i*4,i*4+4)],bands.find(first=>first.upper>=b.upper).color));
      if(year>2030) {
        const delta=classifyTerrain(heights,land,{...levels,bands,previousUpper:projectionAt(data,scenario,year-5).upper,changesOnly:true});
        for(let i=0;i<heights.length;i++) if(delta.pixels[i*4+3]) assert.deepEqual([...delta.pixels.slice(i*4,i*4+4)],intervalColor(year));
      }
    }
  }
  assert.throws(()=>projectionBands(data,'ssp245',2155));
});

test('all 25 interval-color renders reuse cached terrain without a network operation', () => {
  const heights=Float32Array.from({length:65536},(_,i)=>i%200/100),land=new Uint8Array(65536).fill(1);
  const start=performance.now();
  for(let year=2030;year<=2150;year+=5) classifyTerrain(heights,land,{...projectionAt(data,'ssp245',year),bands:projectionBands(data,'ssp245',year)});
  console.log(`25 cached interval-color renders: ${(performance.now()-start).toFixed(1)}ms`);
});

test('cumulative comparison only recolors the original footprint and isolates newly included upper-range land',()=>{
  const heights=Float32Array.from([-.5,.1,.117,.125,.14,.5,.8,1.1,2,NaN,-1]);
  const mask=Uint8Array.from([1,1,1,1,1,1,1,1,1,1,0]);
  for(const scenario of Object.keys(SCENARIOS)){
    const baselineUpper=projectionAt(data,scenario,2030).upper;
    for(let year=2030;year<=2150;year+=5){
      const levels=projectionAt(data,scenario,year),plain=classifyTerrain(heights,mask,levels);
      const highlighted=classifyTerrain(heights,mask,{...levels,baselineUpper,highlightExpansion:true});
      const only=classifyTerrain(heights,mask,{...levels,baselineUpper,expansionOnly:true});
      let added=0;
      for(let i=0;i<heights.length;i++){
        assert.equal(Boolean(highlighted.pixels[i*4+3]),Boolean(plain.pixels[i*4+3]));
        const newLand=Boolean(plain.pixels[i*4+3])&&heights[i]>baselineUpper;
        assert.equal(Boolean(only.pixels[i*4+3]),newLand);
        if(newLand){added++;assert.deepEqual([...only.pixels.slice(i*4,i*4+4)],ADDED);}
      }
      assert.equal(only.expansionAdded,added);
    }
  }
  // A light candidate becoming dark is not new land; compare against the
  // baseline upper range, not its median. Water remains excluded in both views.
  const short=classifyTerrain(heights,mask,{...projectionAt(data,'ssp245',2035),baselineUpper:.117,expansionOnly:true});
  const long=classifyTerrain(heights,mask,{...projectionAt(data,'ssp245',2130),baselineUpper:.117,expansionOnly:true});
  assert.equal(short.expansionAdded,2);assert.equal(long.expansionAdded,5);assert.equal(long.pixels[2*4+3],0);assert.equal(long.pixels[10*4+3],0);
});


test('additional-water sensitivity preserves source data and rejects unsupported combinations', async()=>{
  const {additionalWaterLevels}=await import('../public/sea-level/core.mjs');
  const original=Object.freeze({median:.6,upper:.9,lower:.4,anchors:[2100,2100]});
  assert.deepEqual(additionalWaterLevels(original,0),original);
  const shifted=additionalWaterLevels(original,2);
  assert.equal(shifted.median,2.6);assert.equal(shifted.upper,2.9);assert.equal(shifted.lower,2.4);assert.equal(original.median,.6);
  for(const value of [-1,NaN,Infinity,3,'1'])assert.throws(()=>additionalWaterLevels(original,value));
  assert.throws(()=>additionalWaterLevels({median:.65,upper:.65,experiment:'thwaites'},1));
});
