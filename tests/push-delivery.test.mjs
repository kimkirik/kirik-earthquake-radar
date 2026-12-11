import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {enqueueAlert,drainAlerts} from '../lib/push-delivery.js';
function database(){
  const sql=new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../drizzle/0000_giant_invisible_woman.sql',import.meta.url),'utf8'));
  sql.exec(readFileSync(new URL('../drizzle/0001_smart_phantom_reporter.sql',import.meta.url),'utf8'));
  const db={prepare(query){const statement=sql.prepare(query);let args=[];return {bind(...values){args=values;return this},async run(){return {meta:{changes:Number(statement.run(...args).changes)}}},async all(){return {results:statement.all(...args)}},async first(){return statement.get(...args)}}},async batch(statements){sql.exec('BEGIN');try{const result=[];for(const s of statements)result.push(await s.run());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}}};
  for(const endpoint of ['https://device/a','https://device/b'])sql.prepare("INSERT INTO push_subscriptions (endpoint,p256dh,auth,preferences) VALUES (?,'key','auth','{}')").run(endpoint);
  return {db,sql,recipients:[{endpoint:'https://device/a'},{endpoint:'https://device/b'}]};
}
test('a transient failure retries only the failed device, including after the event leaves the source feed',async()=>{
  const {db,sql,recipients}=database(),now=Date.now();await enqueueAlert(db,'quake-1',now,recipients,{title:'test'},now);
  const calls=[];const first=await drainAlerts(db,async sub=>{calls.push(sub.endpoint);if(sub.endpoint.endsWith('/b'))throw {statusCode:503}},now);
  assert.equal(first.accepted,1);assert.equal(first.retrying,1);
  sql.exec("UPDATE push_deliveries SET next_attempt_at=0 WHERE status='pending'");
  const second=await drainAlerts(db,async sub=>calls.push(sub.endpoint),Date.now());
  assert.equal(second.accepted,1);assert.deepEqual(calls,['https://device/a','https://device/b','https://device/b']);
});
test('repeated ingestion and overlapping dispatch calls do not double-send',async()=>{
  const {db,recipients}=database(),now=Date.now();await enqueueAlert(db,'same',now,recipients,{},now);await enqueueAlert(db,'same',now,recipients,{},now);
  let sent=0;await Promise.all([drainAlerts(db,async()=>{sent++},now),drainAlerts(db,async()=>{sent++},now)]);assert.equal(sent,2);
});
test('legacy event seals prevent replay after migration',async()=>{
  const {db,sql,recipients}=database(),now=Date.now();sql.prepare('INSERT INTO push_events(event_id,event_time) VALUES (?,?)').run('old',now);
  await enqueueAlert(db,'old',now,recipients,{},now);assert.equal(sql.prepare('SELECT count(*) AS n FROM push_deliveries').get().n,0);
});
test('expired subscriptions are removed and another device still receives its alert',async()=>{
  const {db,sql,recipients}=database(),now=Date.now();await enqueueAlert(db,'gone',now,recipients,{},now);
  const result=await drainAlerts(db,async sub=>{if(sub.endpoint.endsWith('/a'))throw {statusCode:410}},now);
  assert.equal(result.accepted,1);assert.equal(result.expiredSubscriptions,1);assert.equal(sql.prepare('SELECT count(*) AS n FROM push_subscriptions').get().n,1);
});
test('an abandoned lease recovers; stale and permanent failures do not retry',async()=>{
  const {db,sql,recipients}=database(),now=Date.now();await enqueueAlert(db,'recover',now,recipients,{},now);
  sql.exec("UPDATE push_deliveries SET status='sending',lease_until=0");
  const result=await drainAlerts(db,async()=>{throw {statusCode:400}},now);assert.equal(result.permanentFailures,2);
  let sent=0;await drainAlerts(db,async()=>sent++,now+1000);assert.equal(sent,0);
  await enqueueAlert(db,'stale',now,recipients,{},now-7200000);await drainAlerts(db,async()=>sent++,now);assert.equal(sent,0);
});
test('a failed recipient insertion rolls back the event seal',async()=>{
  const {db,sql}=database();await assert.rejects(enqueueAlert(db,'bad',Date.now(),[{}],{}));assert.equal(sql.prepare("SELECT count(*) AS n FROM push_events WHERE event_id='bad'").get().n,0);
});
