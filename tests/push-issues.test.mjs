import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {enqueueDisasterIssues,issueAlertId} from '../lib/push-issues.js';
import {buildDisasterIssuePayload} from '../lib/disaster-issues.js';
import {drainAlerts} from '../lib/push-delivery.js';

const now=Date.parse('2026-09-16T09:00:00Z'), hour=3600000;
const availability={typhoons:true,floods:true,wildfires:true,volcanoes:true};
const issue=(type,id,changes={})=>({id,type,severity:'event',firstAt:now-48*hour,updatedAt:now-hour,...changes});
function database(){
  const sql=new DatabaseSync(':memory:');
  const dir=new URL('../drizzle/',import.meta.url);
  for(const file of readdirSync(dir).filter(name=>name.endsWith('.sql')).sort())sql.exec(readFileSync(new URL(file,dir),'utf8'));
  const db={prepare(query){const statement=sql.prepare(query);let args=[];return {bind(...values){args=values;return this},async run(){return {meta:{changes:Number(statement.run(...args).changes)}}},async all(){return {results:statement.all(...args)}},async first(){return statement.get(...args)}}},async batch(statements){sql.exec('BEGIN');try{const result=[];for(const s of statements)result.push(await s.run());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}}};
  const recipients=[{endpoint:'https://device/a'},{endpoint:'https://device/b'}];
  for(const row of recipients)sql.prepare("INSERT INTO push_subscriptions (endpoint,p256dh,auth,preferences) VALUES (?,'key','auth','{}')").run(row.endpoint);
  const ingest=(rows,extra={})=>enqueueDisasterIssues(db,{currentIssues:rows,availability,...extra},recipients,(e,reason)=>({kind:e.type,reason}),now);
  return {db,sql,ingest,recipients};
}

test('first inventory stays quiet; later discoveries alert all four categories even with delayed onset',async()=>{
  const {db,sql,ingest}=database();
  const baseline=['flood','wildfire','typhoon','volcano'].map(type=>issue(type,type+'-old'));
  await ingest(baseline);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM push_deliveries').get().n,0);
  const discoveries=baseline.map(e=>({...e,id:e.id.replace('old','new')}));
  await ingest([...baseline,...discoveries]);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM push_deliveries').get().n,8);
  const sent=[];await drainAlerts(db,async(sub,payload)=>sent.push(payload.kind),now);
  assert.deepEqual([...new Set(sent)].sort(),['flood','typhoon','volcano','wildfire']);
  await ingest(discoveries);assert.equal(sql.prepare('SELECT COUNT(*) n FROM push_deliveries').get().n,8);
});

test('GDACS episode changes are the same event; a severity rise alerts once',async()=>{
  const {sql,ingest}=database();
  await ingest([issue('flood','flood-FL-123-1')]);
  await ingest([issue('flood','flood-FL-123-2',{updatedAt:now})]);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM push_deliveries').get().n,0);
  const elevated=issue('flood','flood-FL-123-3',{updatedAt:now,severity:'red'});
  await ingest([elevated]);await ingest([elevated]);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM push_deliveries').get().n,2);
  assert.equal(issueAlertId(issue('wildfire','wildfire-WF-456-7')),'wildfire-WF-456');
  assert.equal(issueAlertId(issue('wildfire','wildfire-KFS-WF-123')),'wildfire-KFS-WF-123');
});

test('a recovered source is baselined without replay; fresh events still reach existing outbox deduplication',async()=>{
  const {sql,ingest}=database();
  await ingest([],{availability:{...availability,floods:false}});
  await ingest([issue('flood','flood-old')]);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM push_deliveries').get().n,0);
  const fire=issue('wildfire','wildfire-KFS-WF-777',{firstAt:now-1000,updatedAt:now});
  sql.prepare('INSERT INTO push_events (event_id,event_time) VALUES (?,?)').run('issue:'+fire.id+':event',now);
  await ingest([fire]);assert.equal(sql.prepare('SELECT COUNT(*) n FROM push_deliveries').get().n,0);
});

test('eruption after a reported pause alerts again; older reports cannot regress state',async()=>{
  const {sql,ingest}=database();
  const eruption=issue('volcano','volcano-311120',{firstAt:null,severity:'red'});
  await ingest([eruption]);
  await ingest([{...eruption,updatedAt:now-1000,alertEligible:false}]);
  await ingest([{...eruption,updatedAt:now}]);
  await ingest([{...eruption,updatedAt:now-2000,alertEligible:false}]);
  await ingest([{...eruption,updatedAt:now}]);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM push_deliveries').get().n,2);
  assert.equal(sql.prepare('SELECT severity_rank FROM push_issue_state').get().severity_rank,2);
});

test('a failed queue write does not mark the event as observed',async()=>{
  const {db,sql,ingest}=database();await ingest([]);
  await assert.rejects(enqueueDisasterIssues(db,{currentIssues:[issue('flood','bad')],availability},[{}],()=>({}),now));
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM push_issue_state WHERE issue_id='bad'").get().n,0);
});

test('late floods remain alert candidates and official volcano reports retain unknown onset',()=>{
  const payload=buildDisasterIssuePayload({now,floods:{events:[{id:'FL-1-2',isCurrent:true,lat:35,lng:129,name:'Flood',fromAt:now-48*hour,updatedAt:now-hour}]},volcanoActivity:{events:[{id:'usgs-volcano-311120',volcanoId:'311120',type:'volcano',status:'erupting',stale:false,lat:52,lng:-176,firstAt:null,updatedAt:now-2*hour,severity:'red'}]}});
  assert.equal(payload.issues.length,0);
  assert.equal(payload.currentIssues.length,2);
  assert.equal(payload.currentIssues.find(e=>e.type==='volcano').firstAt,null);
  assert.equal(payload.currentIssues.find(e=>e.type==='volcano').id,'volcano-311120');
});

test('unknown cyclone wind stays unknown; GDACS impact levels do not claim measured winds',()=>{
  const payload=buildDisasterIssuePayload({now,typhoons:{typhoons:[{id:'TC-1',sourceType:'gdacs',alertLevel:'orange',isCurrent:true,issueAt:now,points:[{lat:20,lng:150,kind:'reported',maxWindMs:null}]}]}});
  assert.equal(payload.currentIssues[0].severity,'orange');
  assert.equal(payload.currentIssues[0].severityLabel,'주황 영향 경보');
  assert.doesNotMatch(payload.currentIssues[0].summary,/최대풍속/);
});
