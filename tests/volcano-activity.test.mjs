import { placeNamesKo } from '../lib/place-names-ko.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {classifyUsgsActivity,normalizeUsgsVolcano,parseGvpWeekly,buildVolcanoActivity,createVolcanoActivityFetcher,VOLCANO_FEEDS} from '../lib/volcano-activity.js';
import {buildMonthlyDisasterPayload} from '../lib/monthly-disasters.js';
const now=Date.parse('2026-09-10T14:00:00Z'),DAY=86400000;
const usgs=JSON.parse(readFileSync(new URL('./fixtures/usgs-volcano-20260909.json',import.meta.url),'utf8'));
const xml=readFileSync(new URL('./fixtures/gvp-weekly-20260903.xml',import.meta.url),'utf8');
const weekly=parseGvpWeekly(xml,now),kilauea=usgs.find(r=>r.vnum==='332010');
test('live USGS examples distinguish actual lava eruption from unrest, quiet conditions and forecasts',()=>{
  assert.equal(normalizeUsgsVolcano(kilauea,now).status,'erupting');
  assert.equal(normalizeUsgsVolcano(usgs.find(r=>r.vnum==='311120'),now).status,'erupting');
  assert.equal(normalizeUsgsVolcano(usgs.find(r=>r.vnum==='311360'),now).status,'unrest');
  assert.equal(normalizeUsgsVolcano(usgs.find(r=>r.vnum==='284141'),now).status,'quiet');
  for(const text of ['An eruption could begin tomorrow.','A hazardous eruption is imminent.','An eruption is suspected.','The volcano may be erupting.','Elevated unrest continues. An eruption is likely.'])assert.notEqual(classifyUsgsActivity(text),'erupting',text);
  assert.equal(classifyUsgsActivity('Kilauea is not erupting. The eruption is paused.'),'paused');
  assert.equal(classifyUsgsActivity('Episode 55 ended today. The volcano is paused.'),'paused');
  assert.notEqual(classifyUsgsActivity('Kilauea is not currently erupting. Lava fountains may resume.'),'erupting');
  assert.equal(classifyUsgsActivity('Unrecognized wording.'),'unknown');
  assert.equal(classifyUsgsActivity('The volcano is erupting. The previous episode ended yesterday.'),'erupting');
});
test('warning levels, threat potential and old alert-change times never manufacture new eruptions',()=>{
  const e=normalizeUsgsVolcano({...kilauea,alertLevel:'WARNING',colorCode:'RED',noticeSynopsis:'Possible eruption in the coming days.'},now);
  assert.notEqual(e.status,'erupting');assert.equal(e.firstAt,null);assert.equal(e.dateBasis,'official-report');
  assert.equal(e.updatedAt,Date.parse('2026-09-09T17:49:20Z'));assert.match(e.sourceUrl,/hans-public\/notice/);
  assert.equal(normalizeUsgsVolcano({...kilauea,lat:null},now),null);
  assert.equal(normalizeUsgsVolcano({...kilauea,sentUtc:'2026-09-11 00:00:00'},now),null);
  assert.equal(normalizeUsgsVolcano({...kilauea,sentUtc:'2021-01-03 19:36:21'},now),null);
  const old=normalizeUsgsVolcano(kilauea,now+3*DAY);assert.equal(old.stale,true);assert.equal(old.isCurrent,false);
});
test('world weekly reports use their observation period, not the publication timestamp or current-eruption claims',()=>{
  assert.ok(weekly.length>=20);const event=weekly.find(e=>e.volcanoId==='267020');
  assert.equal(event.updatedAt,Date.parse('2026-09-02T00:00:00Z'));assert.equal(event.period.start,Date.parse('2026-08-27T00:00:00Z'));
  assert.equal(event.status,'reported');assert.equal(event.isCurrent,false);assert.equal(event.firstAt,null);
  assert.match(event.sourceUrl,/GVP.WVAR20260827-267020/);
  assert.equal(weekly.find(e=>e.volcanoId==='282110').status,'weeklyUnrest');
  assert.throws(()=>parseGvpWeekly('<html>upstream error</html>',now));
  assert.throws(()=>parseGvpWeekly(xml.replace('2.7810 125.4070','NaN 125.4070'),now));
  assert.throws(()=>parseGvpWeekly(xml.replaceAll('27 August-2 September 2026','31 September-2 October 2026'),now));
});
test('matching volcano IDs collapse agencies, a newer paused USGS notice supersedes an older weekly eruption',()=>{
  const nasa={id:'nasa-kilauea',title:'Kilauea',categories:[{id:'volcanoes'}],sources:[{url:'https://volcano.si.edu/volcano.cfm?vn=332010'}],geometry:[{type:'Point',coordinates:[-155.287,19.421],date:'2026-09-01T00:00:00Z'}],closed:null};
  const p=buildVolcanoActivity({usgs,weekly,eonet:[nasa],now});
  assert.equal(p.events.filter(e=>e.volcanoId==='332010').length,1);assert.equal(p.events.find(e=>e.volcanoId==='332010').source,'USGS HVO');
  const paused=buildVolcanoActivity({usgs:[{...kilauea,noticeSynopsis:'Kilauea is not erupting. Eruption is paused.'}],weekly,now});
  assert.equal(paused.events.find(e=>e.volcanoId==='332010').status,'paused');
  const monthly=buildMonthlyDisasterPayload({volcanoActivity:p,now});assert.equal(monthly.counts.volcano,p.count);assert.ok(monthly.events.every(e=>e.at<=now&&e.at>=now-30*DAY));
  assert.match(monthly.dateBasis,/발표일은 새 분화 시작일이 아닙니다/);
  assert.equal(buildVolcanoActivity({usgs,weekly,now:now+40*DAY}).count,0);
});
test('source failures are visible while remaining global records survive; failures do not become zero confirmed events',async()=>{
  const fetchImpl=async url=>{if(url===VOLCANO_FEEDS.usgs)throw Error('offline');return new Response(url===VOLCANO_FEEDS.gvp?xml:JSON.stringify({events:[]}))};
  const p=await createVolcanoActivityFetcher({fetchImpl,clock:()=>now})();assert.equal(p.availability.usgs,false);assert.equal(p.degraded,true);assert.equal(p.count,weekly.length);
  await assert.rejects(()=>createVolcanoActivityFetcher({fetchImpl:async()=>{throw Error('offline')},clock:()=>now})(),/unavailable/);
});
test('refresh requests share a bounded cache and failed requests are retryable',async()=>{
  let calls=0,time=now;const fetchImpl=async url=>{calls++;return new Response(url===VOLCANO_FEEDS.gvp?xml:JSON.stringify(url===VOLCANO_FEEDS.usgs?usgs:{events:[]}))};
  const get=createVolcanoActivityFetcher({fetchImpl,clock:()=>time});const [a,b]=await Promise.all([get(),get()]);assert.equal(a,b);assert.equal(calls,3);await get();assert.equal(calls,3);time+=121000;await get();assert.equal(calls,6);
});
const source=readFileSync(new URL('../lib/earthquake-worker.js',import.meta.url),'utf8');
const ui=source.slice(source.indexOf('  function volcanoIsStale('),source.indexOf('  async function toggleVolcanoes('));
function uiHarness(){
  const nodes=new Map();const el=id=>{if(!nodes.has(id))nodes.set(id,{value:id==='volcanoCountryFilter'?'all':'',textContent:'',innerHTML:'',disabled:false});return nodes.get(id)};
  const ctx=vm.createContext({placeNamesKo,Date,DAY,Map,Object,Array,String,Number,Math,Set,Promise,Error,el,esc:s=>String(s??'').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),fmtTime:String,issueMediaLinksHtml:()=>'<span>주변 웹캠</span>',volcanoNamesKo:{'332010':'킬라우에아산'},countryNamesKo:{'United States':'미국'},volcanoDisplayName:v=>v.id==='332010'?'킬라우에아산':v.name,volcanoCountryName:v=>v.countryName,wrapClientLng:x=>x,regionOf:()=>'',countryOf:()=>'',inRing:()=>false,
    volcanoes:[],volcanoView:'recent',volcanoCatalog:[],volcanoActivityData:buildVolcanoActivity({usgs,weekly,now}),volcanoRefreshError:false});vm.runInContext(ui,ctx);return {ctx,el};
}
test('recent view shows activity, all view preserves the catalog, and a country/name filter matches Korea-language aliases',()=>{
  const {ctx,el}=uiHarness();ctx.mergeVolcanoView();assert.equal(ctx.volcanoes.length,24);
  el('volcanoNameSearch').value='킬라우에아';assert.equal(ctx.activeVolcanoes().length,1);
  el('volcanoNameSearch').value='';ctx.volcanoCatalog=[{id:'306040',name:'Hallasan',countryName:'South Korea',lat:33.36,lng:126.53}];ctx.volcanoView='all';ctx.mergeVolcanoView();assert.equal(ctx.volcanoes.length,25);
  ctx.volcanoView='recent';ctx.mergeVolcanoView();assert.equal(ctx.volcanoes.some(v=>v.id==='306040'),false);
});
test('popup separates official timestamps and weekly report periods, escapes source markup and links Kilauea webcams',()=>{
  const {ctx}=uiHarness(),e=normalizeUsgsVolcano(kilauea,now);const html=ctx.volcanoActivityPopup({...e,originalSummary:'<img src=x onerror=alert(1)> forecast'});assert.match(html,/공식 발표/);assert.match(html,/USGS 현장 웹캠/);assert.match(html,/관측소 최신 속보/);assert.doesNotMatch(html,/<img/);assert.match(html,/&lt;img/);
  assert.match(ctx.volcanoActivityPopup(weekly[0]),/보고기간 2026-08-27 ~ 2026-09-02/);
});
test('unchanged refresh preserves an open volcano marker; revised observations update it',()=>{
  const {ctx}=uiHarness();let clears=0;const layer={clearLayers(){clears++},addLayers(){}};
  Object.assign(ctx,{ensureVolcanoLayer(){},volcanoLayer:layer,volcanoRenderSignature:null,volcanoMarkers:{},volcanoVisible:true,map:{hasLayer:()=>true},renderVolcanoResults(){},updateVolcanoToggle(){},L:{divIcon:x=>x,marker:()=>({bindPopup(){return this}})}});
  ctx.mergeVolcanoView();ctx.renderVolcanoes();const marker=ctx.volcanoMarkers['332010'];ctx.renderVolcanoes();assert.equal(clears,1);assert.equal(ctx.volcanoMarkers['332010'],marker);
  ctx.volcanoes.find(v=>v.id==='332010').activity={...ctx.volcanoes.find(v=>v.id==='332010').activity,status:'paused'};ctx.renderVolcanoes();assert.equal(clears,2);assert.notEqual(ctx.volcanoMarkers['332010'],marker);
});
