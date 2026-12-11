import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcamQuery,cameraDistanceKm,normalizeWebcams,nearbyWebcams} from '../lib/nearby-webcams.js';
const now=Date.parse('2026-09-06T12:00:00Z'),query={lat:37,lng:127,radius:25};
const camera=(id,lat=37,lng=127)=>({webcamId:id,status:'active',title:'Camera '+id,lastUpdatedOn:new Date(now-60000).toISOString(),location:{latitude:lat,longitude:lng},urls:{detail:'https://www.windy.com/webcams/'+id},images:{current:{thumbnail:'https://images.windy.com/'+id+'.jpg'}},player:{}});
test('camera query rejects missing or impossible coordinates instead of searching near 0,0',()=>{
  for(const input of ['','lat=&lng=0','lat=91&lng=0','lat=0&lng=181','lat=NaN&lng=0','lat=0&lng=0&radius=999'])assert.equal(webcamQuery(new URLSearchParams(input)),null,input);
  assert.deepEqual(webcamQuery(new URLSearchParams('lat=0&lng=0')),{lat:0,lng:0,radius:25});
});
test('camera distance handles the date line and poles without longitude-wrap errors',()=>{
  assert.ok(cameraDistanceKm({lat:0,lng:179.9},{lat:0,lng:-179.9})<23);
  assert.ok(cameraDistanceKm({lat:90,lng:0},{lat:90,lng:180})<.00001);
  assert.equal(cameraDistanceKm(query,query),0);
});
test('only active, coordinate-validated cameras within the selected radius are ranked by real distance',()=>{
  const invalid=camera(9);invalid.location.latitude=null;const off=camera(8);off.status='inactive';
  const output=normalizeWebcams({total:10,webcams:[camera(1,37.15),camera(2,37.01),camera(3,38),invalid,off]},query,now);
  assert.deepEqual(output.cameras.map(c=>c.id),['2','1']);assert.ok(output.cameras[0].distanceKm<2);assert.equal(output.partial,true);assert.equal(output.cameras[0].viewDirection,null);
});
test('duplicate revisions, outdated images, missing timestamps and actual stream links remain distinct',()=>{
  const old=camera(1);old.lastUpdatedOn=new Date(now-2*86400000).toISOString();const current=camera(1),unknown=camera(2),future=camera(3),stream=camera(4);unknown.lastUpdatedOn=null;future.lastUpdatedOn=new Date(now+86400000).toISOString();stream.player.live='https://webcams.windy.com/webcams/public/embed/player/4/live';
  const result=normalizeWebcams({webcams:[old,current,unknown,future,stream]},query,now);
  assert.equal(result.cameras.length,4);assert.equal(result.cameras.find(c=>c.id==='1').stale,false);assert.equal(result.cameras.find(c=>c.id==='2').lastUpdatedAt,null);assert.equal(result.cameras.find(c=>c.id==='3').lastUpdatedAt,null);assert.equal(result.cameras.find(c=>c.id==='4').liveAvailable,true);assert.equal(normalizeWebcams({webcams:[old]},query,now).cameras[0].stale,true);
});
test('camera links reject spoofed, insecure and arbitrary destinations',()=>{
  const data=['https://windy.com.evil.test/cam','javascript:alert(1)','http://www.windy.com/cam','https://user@windy.com/cam'].map((url,i)=>({...camera(i+1),urls:{detail:url}}));
  assert.equal(normalizeWebcams({webcams:data},query,now).cameras.length,0);
});
test('a missing provider key never pretends that no cameras exist and does not contact the provider',async()=>{
  let calls=0;const result=await nearbyWebcams(new URLSearchParams('lat=37&lng=127'),{fetcher:()=>calls++});assert.equal(result.status,503);assert.equal(result.body.status,'not_configured');assert.equal(calls,0);
});
test('provider requests use exact coordinates, bounded radius, server-only authentication and current catalog fields',async()=>{
  let seen;const result=await nearbyWebcams(new URLSearchParams('lat=37.123456&lng=127.456789&radius=100'),{apiKey:'test-secret',now:()=>now,fetcher:async(url,options)=>{seen={url,options};return Response.json({total:1,webcams:[camera(1,37.123456,127.456789)]})}});
  const u=new URL(seen.url);assert.equal(u.searchParams.get('nearby'),'37.123456,127.456789,100');assert.equal(u.searchParams.get('limit'),'50');assert.equal(seen.options.headers['x-windy-api-key'],'test-secret');assert.ok(!seen.url.includes('test-secret'));assert.equal(result.body.cameras[0].distanceKm,0);assert.equal(result.status,200);
});
test('provider errors and malformed data never become a successful empty camera search',async()=>{
  for(const response of [new Response('',{status:429}),Response.json({bad:true})]){const result=await nearbyWebcams(new URLSearchParams('lat=37&lng=127'),{apiKey:'test',fetcher:async()=>response});assert.equal(result.status,502);assert.notEqual(result.body.status,'ok')}
  const empty=await nearbyWebcams(new URLSearchParams('lat=37&lng=127'),{apiKey:'test',fetcher:async()=>Response.json({total:0,webcams:[]})});assert.equal(empty.body.status,'ok');assert.deepEqual(empty.body.cameras,[]);
});
test('camera UI escapes source titles and distinguishes distance from camera direction and image freshness',()=>{
  const source=readFileSync(new URL('../lib/earthquake-worker.js',import.meta.url),'utf8'),line=name=>source.split('\n').find(s=>s.includes('function '+name+'(')),esc=source.split('\n').find(s=>s.includes('var esc=function'));
  const c=vm.createContext({fmtTime:()=> '2026. 9. 6. 21:00'});vm.runInContext([esc,line('webcamPanel'),line('webcamResultsHtml')].join('\n'),c);
  assert.match(c.webcamPanel({lat:null,lng:127}),/좌표가 없어/);const payload=normalizeWebcams({webcams:[{...camera(1),title:'<script>alert(1)</script>'}]},query,now),html=c.webcamResultsHtml(payload);
  assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);assert.match(html,/직선 0.00㎞/);assert.match(html,/촬영 방향 미제공/);assert.match(html,/갱신 시각은 촬영 시각과 다를/);assert.match(html,/loading="lazy"/);assert.match(c.webcamResultsHtml({status:'not_configured'}),/목록 연결 준비 중/);
});
