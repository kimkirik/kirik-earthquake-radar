import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {normalizeOpenMeteoWeather,weatherCodeDetails} from '../lib/weather.js';
import {validPushEndpoint,validPushSubscription} from '../lib/push-validation.js';
const source=readFileSync(new URL('../lib/earthquake-worker.js',import.meta.url),'utf8');
function line(name){return source.split('\n').find(s=>s.includes('function '+name+'('));}
function scope(code,globals={}){const context=vm.createContext(globals);vm.runInContext(code,context);return context;}
test('weather keeps real zero distinct from missing readings',()=>{
  const base={latitude:37,longitude:127,current:{temperature_2m:0,rain:0,snowfall:0,wind_speed_10m:0,relative_humidity_2m:0,weather_code:0}};
  const zero=normalizeOpenMeteoWeather(base);assert.equal(zero.temperature,0);assert.equal(zero.rain,0);assert.equal(zero.label,'맑음');
  assert.equal(normalizeOpenMeteoWeather({...base,current:{...base.current,temperature_2m:null}}),null);
  const absent=normalizeOpenMeteoWeather({...base,current:{temperature_2m:21}});assert.equal(absent.rain,null);assert.equal(absent.snowfall,null);assert.equal(absent.windSpeed,null);assert.equal(absent.label,'날씨 정보');assert.equal(weatherCodeDetails(null).code,null);
});
test('rendered weather preserves 0 and escapes markup; unknown depth is not sea level',()=>{
  const esc=source.split('\n').find(s=>s.includes('var esc=function'));
  const c=scope([esc,line('weatherMetric'),line('placeWeatherHtml'),line('fmtDepth'),line('depthText')].join('\n'));
  const html=c.placeWeatherHtml({rain:0,snowfall:0,temperature:0,apparentTemperature:null,windSpeed:0,humidity:0,label:'<script>'});
  assert.match(html,/0㎜/);assert.match(html,/0㎝/);assert.match(html,/0°/);assert.match(html,/자료 없음/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/알 수 없는 위치/);
  assert.equal(c.depthText(null),'깊이 정보 없음');assert.equal(c.depthText(0),'깊이 0㎞');
});
test('push targets accept supported providers but reject arbitrary servers and malformed keys',()=>{
  for(const url of ['https://fcm.googleapis.com/fcm/send/a','https://web.push.apple.com/a','https://updates.push.services.mozilla.com/wpush/v2/a','https://wns2-by3p.notify.windows.com/a'])assert.equal(validPushEndpoint(url),true,url);
  for(const url of ['http://fcm.googleapis.com/a','https://fcm.googleapis.com.evil.test/a','https://localhost/a','https://127.0.0.1/a','https://name@fcm.googleapis.com/a','https://fcm.googleapis.com:4430/a'])assert.equal(validPushEndpoint(url),false,url);
  const sub={endpoint:'https://fcm.googleapis.com/a',keys:{p256dh:Buffer.concat([Buffer.from([4]),Buffer.alloc(64)]).toString('base64url'),auth:Buffer.alloc(16).toString('base64url')}};
  assert.equal(validPushSubscription(sub),true);assert.equal(validPushSubscription({...sub,keys:{p256dh:'bad',auth:'bad'}}),false);
});
function refreshScope({failure=false,history=false}={}){
  const nodes=new Map();const get=id=>{if(!nodes.has(id))nodes.set(id,{style:{},textContent:''});return nodes.get(id)};
  const now=Date.now();const code=source.slice(source.indexOf('  var liveRefreshBusy='),source.indexOf('  setInterval(function(){refreshLiveData'));
  const calls=[];const c=scope(code,{Date,Promise,Map,document:{hidden:false},navigator:{onLine:true},el:get,stepIndex:history?2:5,periodSteps:6,playTimer:null,periodDays:.25,DAY:86400000,eventLoadedDays:30,events:[{id:'old',time:now-10*86400000},{id:'removed',time:now-1000}],markerCache:{},fetchJson:async()=>{calls.push('fetch');if(failure)throw Error('offline');return {events:[{id:'fresh',time:now}],generated:now}},loadKmaLayer:async()=>[],kmaLoadedDays:1,kmaReady:true,normalize:p=>p.events,saveEventCache:()=>{},renderDataQuality:()=>{},setSourceState:(state)=>calls.push(state),analyse:()=>{},setPeriod:()=>calls.push('follow'),render:()=>calls.push('render'),renderKmaLayer:()=>{},refreshAlertHealth:()=>{},fmtTime:()=>''});return {c,calls,nodes};
}
test('refresh updates current events without deleting requested history or resetting a scrubbed timeline',async()=>{
  const {c,calls}=refreshScope({history:true});await c.refreshLiveData(true);assert.deepEqual(Array.from(c.events,e=>e.id),['old','fresh']);assert.equal(c.stepIndex,2);assert.ok(!calls.includes('follow'));assert.ok(calls.includes('live'));
  const latest=refreshScope();await latest.c.refreshLiveData(true);assert.ok(latest.calls.includes('follow'));
});
test('failed refresh retains data, reports stale status and releases the refresh control',async()=>{
  const {c,calls,nodes}=refreshScope({failure:true});await c.refreshLiveData(true);assert.deepEqual(Array.from(c.events,e=>e.id),['old','removed']);assert.ok(calls.includes('stale'));assert.equal(nodes.get('refreshData').disabled,false);assert.equal(c.liveRefreshBusy,false);
});
const sw=new Function('return '+source.match(/const SERVICE_WORKER = (`[\s\S]*?`);/)?.[1])();
function worker({failDisplay=false}={}){
  const handlers={},saved=[],messages=[],actions=[];let complete;
  const window={url:'https://radar.test/',focus:async()=>{},navigate:async url=>{actions.push(['navigate',url]);return {focus:async()=>actions.push(['focus'])}},postMessage:m=>messages.push(m)};
  scope(sw,{URL,Response,Date,caches:{open:async()=>({put:async(key,value)=>saved.push({key,value:await value.json()})})},clients:{matchAll:async()=>[window],openWindow:async url=>actions.push(['open',url])},self:{location:{origin:'https://radar.test'},addEventListener:(name,fn)=>handlers[name]=fn,registration:{showNotification:async()=>{if(failDisplay)throw Error('denied')}}}});
  return {handlers,saved,messages,actions,wait:p=>complete=p,done:()=>complete};
}
test('self-test receipt is recorded only after the worker successfully requests notification display',async()=>{
  const w=worker();w.handlers.push({data:{json:()=>({data:{testId:'abc',url:'/'}})},waitUntil:w.wait});await w.done();assert.equal(w.saved[0].value.testId,'abc');assert.equal(w.messages[0].type,'push-test-displayed');
  const denied=worker({failDisplay:true});denied.handlers.push({data:{json:()=>({data:{testId:'abc'}})},waitUntil:denied.wait});await assert.rejects(denied.done());assert.equal(denied.saved.length,0);
});
test('notification click stays on the app origin and awaits navigation before focus',async()=>{
  const w=worker();w.handlers.notificationclick({notification:{data:{url:'https://other.test/'},close(){}},waitUntil:w.wait});await w.done();assert.deepEqual(w.actions,[['navigate','https://radar.test/'],['focus']]);
});
test('failed preference save restores the prior settings instead of silently changing only this browser',async()=>{
  const previous={korea:true,eastasia:true,world:true,outlook:true,issues:true};const local=new Map([['ringquake-alert-prefs',JSON.stringify(previous)]]),nodes=new Map();
  for(const id of ['alertKorea','alertEastAsia','alertWorld','alertOutlook','alertIssues'])nodes.set(id,{checked:id!=='alertIssues',disabled:false});
  nodes.set('alertSettings',{querySelectorAll:()=>Array.from(nodes.values()).filter(n=>'checked'in n)});nodes.set('alertStatus',{textContent:''});
  const c=scope([line('alertPrefs'),line('applyAlertPrefs'),line('saveAlertPrefs')].join('\n'),{localStorage:{getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)},el:id=>nodes.get(id),alertEnabled:()=>true,currentPushSubscription:async()=>({}),savePushSubscription:async()=>{throw Error('offline')}});
  await c.saveAlertPrefs();assert.equal(nodes.get('alertIssues').checked,true);assert.equal(JSON.parse(local.get('ringquake-alert-prefs')).issues,true);assert.match(nodes.get('alertStatus').textContent,/이전 조건/);assert.equal(nodes.get('alertIssues').disabled,false);
});
test('changed NEW ISSUE preference reaches the server before being persisted locally',async()=>{
  const local=new Map(),nodes=new Map(),sent=[];for(const id of ['alertKorea','alertEastAsia','alertWorld','alertOutlook','alertIssues'])nodes.set(id,{checked:id!=='alertIssues',disabled:false});nodes.set('alertSettings',{querySelectorAll:()=>Array.from(nodes.values()).filter(n=>'checked'in n)});nodes.set('alertStatus',{});
  const c=scope([line('alertPrefs'),line('applyAlertPrefs'),line('saveAlertPrefs')].join('\n'),{localStorage:{getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)},el:id=>nodes.get(id),alertEnabled:()=>true,currentPushSubscription:async()=>({}),savePushSubscription:async(sub,prefs)=>sent.push({...prefs})});
  await c.saveAlertPrefs();assert.equal(sent[0].issues,false);assert.equal(JSON.parse(local.get('ringquake-alert-prefs')).issues,false);
});
test('popup content fits between fixed navigation and the desktop timeline after resize',()=>{
  const content={style:{maxHeight:''}},popup={options:{},getContent:()=>({}),getElement:()=>({querySelector:()=>content}),update(){}};
  const canvas={getBoundingClientRect:()=>({top:125,bottom:768,height:643})},nav={getBoundingClientRect:()=>({bottom:125})},timeline={offsetHeight:195};
  const c=scope(line('positionMapPopup'),{activeMapPopup:popup,map:{},document:{querySelector:s=>s==='.mapCanvas'?canvas:s==='.quickNav'?nav:timeline},window:{innerHeight:768},getComputedStyle:e=>e===timeline?{position:'absolute'}:{maxHeight:'none'},L:{point:(x,y)=>({x,y})}});
  c.positionMapPopup();const used=parseFloat(content.style.maxHeight)+popup.options.autoPanPaddingTopLeft.y+popup.options.autoPanPaddingBottomRight.y+40;assert.ok(used<=643);assert.ok(parseFloat(content.style.maxHeight)>=80);
});
test('responsive popup layout preserves expanded source details from lazy content',()=>{
  const expanded={open:true},children=[expanded],content={style:{},get firstChild(){return children[0]}},wrapper={appendChild(node){assert.equal(children.shift(),node);this.child=node}},popup={options:{},getContent:()=>()=>'<details>source</details>',getElement:()=>({querySelector:()=>content}),setContent(node){this.saved=node;}};
  const canvas={getBoundingClientRect:()=>({top:121,bottom:543,height:422})},nav={getBoundingClientRect:()=>({bottom:121})},timeline={offsetHeight:0};
  const c=scope(line('positionMapPopup'),{activeMapPopup:popup,map:{},document:{createElement:()=>wrapper,querySelector:s=>s==='.mapCanvas'?canvas:s==='.quickNav'?nav:timeline},window:{innerHeight:844},getComputedStyle:e=>e===timeline?{position:'static'}:{maxHeight:'280px'},L:{point:(x,y)=>({x,y})}});
  c.positionMapPopup();assert.equal(popup.saved.child,expanded);assert.equal(expanded.open,true);assert.equal(content.style.maxHeight,'280px');
});
test('high-resolution imagery doubles sampling density without requesting unsupported zoom levels',()=>{
  const c=scope(line('satelliteTileOptions'));const high=c.satelliteTileOptions(true),standard=c.satelliteTileOptions(false);
  assert.equal(high.tileSize*2,standard.tileSize);assert.equal(high.zoomOffset,1);assert.equal(high.detectRetina,false);assert.equal(high.maxNativeZoom+high.zoomOffset,19);assert.equal(standard.maxNativeZoom+standard.zoomOffset,19);assert.equal(high.maxZoom,standard.maxZoom);
});
test('satellite quality respects an explicit preference and reduces requests for data-saving connections',()=>{
  const choose=(saved,connection)=>scope(line('preferredSatelliteQuality'),{localStorage:{getItem:()=>saved},navigator:{connection}}).preferredSatelliteQuality();
  assert.equal(choose(null,{}),'high');assert.equal(choose(null,{saveData:true}),'standard');assert.equal(choose(null,{effectiveType:'slow-2g'}),'standard');assert.equal(choose('high',{saveData:true}),'high');assert.equal(choose('standard',{}),'standard');
});

test('explicit high-quality selection switches street maps to satellite and never toggles back to standard',()=>{
  const layers=new Set(),stored=new Map(),created=[];
  function layer(options={}){return {options,addTo(){layers.add(this);return this;},bringToBack(){return this;}};}
  const old=layer(),street=layer(),reference=layer();layers.add(street);
  const c=scope([line('satelliteTileOptions'),line('createSatelliteLayer'),line('setSatelliteQuality'),line('setBaseMap')].join('\n'),{
    satelliteQuality:'standard',baseMapMode:'street',satelliteLayer:old,streetLayer:street,referenceLayer:reference,koreanBasemap:null,
    L:{tileLayer(url,options){const value=layer(options);created.push(value);return value;}},
    map:{hasLayer:l=>layers.has(l),removeLayer:l=>layers.delete(l)},localStorage:{setItem:(k,v)=>stored.set(k,v)},updateSatelliteQualityButton(){},updateBaseMapButton(){}
  });
  c.setSatelliteQuality('high');assert.equal(c.baseMapMode,'satellite');assert.equal(c.satelliteQuality,'high');
  assert(!layers.has(street));assert(layers.has(c.satelliteLayer));assert(layers.has(reference));
  assert.equal(c.satelliteLayer.options.tileSize,128);assert.equal(c.satelliteLayer.options.zoomOffset,1);
  const high=c.satelliteLayer;c.setSatelliteQuality('high');assert.equal(c.satelliteLayer,high);assert.equal(created.length,1);
  c.setSatelliteQuality('standard');assert.equal(c.satelliteLayer.options.tileSize,256);assert.equal(c.satelliteLayer.options.zoomOffset,0);assert(!layers.has(high));
  assert.equal(stored.get('ringquake-map-style'),'satellite');
});

test('failed sea-level imports use a fresh retry URL and restore the normal button after success',async()=>{
  const nodes=new Map(),urls=[];let toggles=0;
  for(const id of ['seaLevelMapToggle','seaLevelPanel','seaLevelStatus','seaLevelLoadRecovery'])nodes.set(id,{handlers:{},classList:{add(){}},addEventListener(k,fn){this.handlers[k]=fn;},removeAttribute(){},closest(){return this;}});
  const code="var seaController=null,seaModulePromise=null,seaLoadAttempt=0,pendingSeaPlace=null;\n"+source.split('\n').find(x=>x.includes("el('seaLevelMapToggle').addEventListener('click',async")).replace("import('${SEA_LEVEL_CLIENT_URL}'+", "importModule('/sea-level/test-app.mjs'+");
  scope(code,{closePlaceSearch(){},mapMode:'sea',mapModeRevision:1,setMapModeState(){},el:id=>nodes.get(id),boundedWait:async promise=>promise,stopPlay(){},map:{closePopup(){}},L:{},document:{querySelector:()=>({removeAttribute(){}})},importModule:async url=>{urls.push(url);if(urls.length===1)throw Error('network failed');return {mountSeaLevel:()=>({open:async()=>{toggles++;}})};}});
  const button=nodes.get('seaLevelMapToggle');await button.handlers.click();
  assert.match(button.textContent,/다시 시도/);assert.equal(nodes.get('seaLevelLoadRecovery').hidden,false);
  await button.handlers.click();assert.equal(toggles,1);assert.notEqual(urls[0],urls[1]);assert.equal(button.textContent,'🌊 미래 해수면');assert.equal(button.disabled,false);
});
