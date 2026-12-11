import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { placeNamesKo, createPlaceNamesKo, COUNTRY_NAMES_KO } from '../lib/place-names-ko.js';
import { koreanMapStyle } from '../lib/korean-basemap.js';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';

test('Korean location display preserves source identity, distance, and direction',()=>{
  assert.equal(placeNamesKo.place('215 km SSW of Severo-Kuril’sk, Russia'),'세베로쿠릴스크, 러시아에서 남남서쪽 215㎞');
  assert.equal(placeNamesKo.place('off the east coast of Honshu, Japan'),'혼슈 동쪽 해역, 일본');
  assert.equal(placeNamesKo.place('Kermadec Islands region'),'케르마데크 제도 지역');
  assert.equal(placeNamesKo.place('서울 동쪽 10km'),'서울 동쪽 10km');
  assert.equal(placeNamesKo.place('19 km ENE of Unverified Town, Philippines'),'Unverified Town, 필리핀에서 동북동쪽 19㎞');
  assert.equal(placeNamesKo.place('Iranville'),'Iranville');
});

test('country names cover ISO aliases and multiple affected countries',()=>{
  assert.equal(placeNamesKo.country('United States'),'미국');
  assert.equal(placeNamesKo.country('Republic of Korea'),'대한민국');
  assert.equal(placeNamesKo.country('', 'NLD'),'네덜란드');
  assert.equal(placeNamesKo.country('Chile-Argentina','CHL'),'칠레-아르헨티나');
  assert.equal(placeNamesKo.country('Location identified by NASA EONET'),'NASA 확인 위치');
  assert.equal(placeNamesKo.country(''),'지역 미상');
});

test('the same dependency-free translator can run inside the HTML client',()=>{
  const client=new Function('return ('+createPlaceNamesKo.toString()+')')()(COUNTRY_NAMES_KO);
  assert.equal(client.place('Wildfire in Canada'), '산불 · 캐나다');
});

test('Korean vector style is valid and keeps place geometry and collision rules',async()=>{
  const base=JSON.parse(await readFile(new URL('../public/map/liberty.json',import.meta.url),'utf8'));
  const style=koreanMapStyle(base,COUNTRY_NAMES_KO);
  assert.deepEqual(validateStyleMin(style),[]);
  assert.deepEqual(style.sources,base.sources);
  const city=style.layers.find(l=>l.id==='label_city');
  assert.deepEqual(city.layout['text-field'].slice(0,3),['coalesce',['get','name:ko'],['get','name_ko']]);
  assert.equal(city.layout['text-allow-overlap'],false);
  // A city with no Korean name must remain that city, never its country name.
  assert.deepEqual(city.layout['text-field'][3].slice(0,2),['case',['==',['get','class'],'country']]);
  assert.notDeepEqual(base.layers.find(l=>l.id==='label_city').layout,city.layout);
});
