import test from 'node:test';
import assert from 'node:assert/strict';
import { earthquakePushReasons } from '../lib/earthquake-alert-policy.js';
import { normalizeJmaEarthquakeList, parseJmaCoordinates } from '../lib/jma-earthquake-events.js';

const kumamoto = {eid:'20261124011217',ttl:'震源・震度情報',at:'2026-11-24T01:12:00+09:00',rdt:'2026-11-24T01:14:00+09:00',anm:'熊本県天草・芦北地方',mag:'3.9',maxi:'3',cod:'+32.6+130.6-10000/'};
const offshore = {eid:'20261124210714',ttl:'震源・震度情報',at:'2026-11-24T21:07:00+09:00',rdt:'2026-11-24T21:09:00+09:00',anm:'福島県沖',mag:'4.0',maxi:'3',cod:'+37.0+141.1-20000/'};

test('normalizes official JMA felt land events and rejects unrelated bulletin types', () => {
  const events = normalizeJmaEarthquakeList([kumamoto,offshore,{...kumamoto,eid:'bad',ttl:'津波情報'}]);
  assert.equal(events.length,2);
  assert.deepEqual(events[0].id,'jma-20261124011217');
  assert.equal(events[0].surface,'land');
  assert.equal(events[0].jmaMaxIntensity,3);
  assert.equal(events[1].surface,'ocean');
});

test('supports JMA DDMM.m coordinates used by older notices', () => {
  assert.deepEqual(parseJmaCoordinates('+3218.4+13026.5-10000/'),{lat:32+18.4/60,lng:130+26.5/60,depth:10});
});

test('alerts for a Japanese felt land quake but preserves the offshore exclusion', () => {
  const [land,ocean] = normalizeJmaEarthquakeList([kumamoto,offshore]);
  const preferences = {korea:false,eastasia:true,world:false};
  assert.deepEqual(earthquakePushReasons(land,preferences,() => 5000,() => 'other'),['동아시아']);
  assert.deepEqual(earthquakePushReasons(ocean,preferences,() => 5000,() => 'eastasia'),[]);
});
