import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../lib/earthquake-worker.js',import.meta.url),'utf8');
const flow=source.slice(source.indexOf('  // BEGIN PLACE SEARCH FLOW'),source.indexOf('  // END PLACE SEARCH FLOW'));
const line=name=>source.split('\n').find(l=>l.includes('function '+name+'('));
function harness(){
  const nodes=new Map(),views=[],focused=[],popups=[];let fetchResolve;
  const el=id=>{if(!nodes.has(id))nodes.set(id,{value:'뉴질랜드',hidden:true,disabled:false,textContent:'',attributes:{},setAttribute(k,v){this.attributes[k]=v},blur(){},click(){this.clicked=true}});return nodes.get(id)};
  const c=vm.createContext({el,Number,Array,Date,isFinite,esc:String,coordText:()=>'',webcamPanel:()=>'',loadPlaceWeather(){},placeNamesKo:{place:value=>value},
    mapMode:'earthquake',seaController:{focusPlace:p=>focused.push(p)},pendingSeaPlace:null,
    map:{closePopup(){popups.length=0},fitBounds:b=>views.push(b),setView:p=>views.push(p)},
    L:{divIcon:v=>v,marker:()=>({bindPopup(html){this.html=html;return this},addTo(){return this},openPopup(){popups.push(this.html)}})},searchLayer:{clearLayers(){}},
    fetchJson:()=>new Promise(resolve=>{fetchResolve=resolve}),setMapModeState(kind){c.mapMode=kind;c.pendingSeaPlace=null;c.closePlaceSearch()}
  });
  vm.runInContext("var placeSearchItems=[],placeSearchRevision=0,selectedSearchPlace=null;\n"+[line('closePlaceSearch'),line('renderPlaceSearchResults'),flow].join('\n'),c);
  return {c,el,views,focused,popups,resolve:p=>fetchResolve(p)};
}
const place={name:'뉴질랜드',shortName:'뉴질랜드',lat:-41,lng:173,bbox:[-48,-34,166,179]};
test('all place results offer a closable popup and direct sea-level entry with the selected bounds',()=>{
  const h=harness();h.c.focusPlaceSearchResult(place);
  assert.equal(h.popups.length,1);assert.match(h.popups[0],/data-place-close/);assert.match(h.popups[0],/data-place-sea/);
  h.c.openSearchSea();assert.equal(h.popups.length,0);assert.equal(h.c.mapMode,'sea');assert.equal(h.c.pendingSeaPlace,place);assert(h.el('seaLevelMapToggle').clicked);
});
test('searching in sea mode keeps the panel and bypasses the weather popup for every country',()=>{
  const h=harness();h.c.mapMode='sea';
  for(const p of [place,{name:'몰디브',lat:3.72,lng:73.22,bbox:[-1,8,72,74]},{name:'일본',lat:36,lng:139,bbox:[24,46,123,146]}])h.c.focusPlaceSearchResult(p);
  assert.equal(h.popups.length,0);assert.equal(h.focused.length,3);assert.equal(h.focused[0],place);assert.equal(h.el('placeSearchResults').hidden,true);
});
test('closing search invalidates an in-flight request so it cannot reopen or move the map',async()=>{
  const h=harness();const pending=h.c.searchPlace();assert.equal(h.el('placeSearchResults').hidden,false);
  assert.match(h.el('placeSearchResults').innerHTML,/지역 검색 결과 닫기/);
  h.c.closePlaceSearch();h.resolve({results:[place]});await pending;
  assert.equal(h.el('placeSearchResults').hidden,true);assert.equal(h.views.length,0);assert.equal(h.el('placeSearchButton').disabled,false);
});
test('a successful single result ends the loading state without a delayed popup reopening',async()=>{
  const h=harness();const pending=h.c.searchPlace();h.resolve({results:[place]});await pending;
  assert.equal(h.el('placeSearchResults').hidden,true);assert.equal(h.el('placeSearchButton').disabled,false);assert.equal(h.popups.length,1);
});
