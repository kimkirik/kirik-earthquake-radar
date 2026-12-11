import test from 'node:test';
import assert from 'node:assert/strict';
import {EARTHQUAKE_ALERT_LOOKBACK_MS, earthquakePushReasons, recentEarthquakeAlertEvents} from '../lib/earthquake-alert-policy.js';

test('recovers eligible events after a dispatch pause without stale or future events', () => {
  const now = 1_800_000_000_000;
  const events = [{id:'late',time:now-23*60*60*1000},{id:'too-old',time:now-EARTHQUAKE_ALERT_LOOKBACK_MS-1},{id:'future',time:now+60_001}];
  assert.deepEqual(recentEarthquakeAlertEvents(events,now).map(event=>event.id),['late']);
});

test('Hamakita M5.5 qualifies for the East Asia alert', () => {
  const event = {mag:5.5,lat:34.8611,lng:137.691};
  const regionOf = (lat,lng) => lat >= 20 && lat <= 65 && lng >= 110 && lng <= 180 ? 'eastasia' : 'other';
  assert.deepEqual(earthquakePushReasons(event,{korea:true,eastasia:true,world:true},() => 5000,regionOf),['동아시아']);
  assert.deepEqual(earthquakePushReasons(event,{korea:true,eastasia:false,world:true},() => 5000,regionOf),[]);
});
