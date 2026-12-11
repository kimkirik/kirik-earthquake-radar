import {mergeKmaAndUsgsEvents} from './kma-events.js';
import {normalizeEonetVolcanoIssue} from './disaster-issues.js';
const DAY=86400000;
const validPoint=e=>typeof e?.lat==='number'&&typeof e?.lng==='number'&&Number.isFinite(e.lat)&&Number.isFinite(e.lng)&&Math.abs(e.lat)<=90&&Math.abs(e.lng)<=180;

// Observation/occurrence dates only: a later administrative edit cannot renew an old event.
export function buildMonthlyDisasterPayload({earthquakes=[],kma=[],floods={},wildfires={},typhoons={},volcanoEvents=[],volcanoActivity=null,now=Date.now(),availability={}}={}) {
  const start=now-30*DAY,rows=[],seen=new Set();
  function add(kind,event,at,title){
    if(!validPoint(event)||!Number.isFinite(at)||at<start||at>now||!event.id)return;
    const id=kind+':'+event.id;if(seen.has(id))return;seen.add(id);
    rows.push({id,kind,at,lat:event.lat,lng:event.lng,title:String(title||event.title||event.name||event.place||'').slice(0,250),data:event});
  }
  const inWindow=e=>validPoint(e)&&Number.isFinite(e.time)&&e.time>=start&&e.time<=now;
  for(const e of mergeKmaAndUsgsEvents(kma.filter(e=>inWindow(e)&&e.mag>=2),earthquakes.filter(e=>inWindow(e)&&e.mag>=4.5)))add('earthquake',e,e.time,e.place);
  for(const [kind,payload] of [['flood',floods],['wildfire',wildfires]])for(const e of payload.events||[])add(kind,e,e.fromAt,e.name);
  for(const storm of typhoons.typhoons||[]){
    const point=(storm.points||[]).filter(p=>['current','observed','reported'].includes(p.kind)&&Number.isFinite(p.validAt)&&p.validAt<=now).sort((a,b)=>b.validAt-a.validAt)[0];
    if(!point)continue;
    // GDACS reported-point dates are report edits, unlike an observed storm position.
    const at=point.kind==='reported'?storm.firstAt:point.validAt;
    add('typhoon',{...storm,lat:point.lat,lng:point.lng,monthlyPoint:point},at,storm.displayName||storm.name);
  }
  for(const event of volcanoActivity?.events||[])add('volcano',event,event.updatedAt,event.title);
  for(const raw of volcanoActivity?[]:volcanoEvents){
    const geometry=(raw?.geometry||[]).filter(g=>g&&g.type==='Point'&&Array.isArray(g.coordinates)&&g.coordinates.length>=2&&g.coordinates.slice(0,2).every(n=>typeof n==='number'&&Number.isFinite(n))&&Number.isFinite(Date.parse(g.date))&&Date.parse(g.date)<=now);
    const event=normalizeEonetVolcanoIssue({...raw,geometry},now);
    if(event){event.summary='NASA EONET에 보고된 화산 분화·활동 기록입니다. 현재 경보와 실제 분화 규모는 연결된 관측기관 원문을 확인하세요.';add('volcano',event,event.updatedAt,event.title);}
  }
  rows.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
  const counts=Object.fromEntries(['earthquake','flood','wildfire','typhoon','volcano'].map(kind=>[kind,rows.filter(e=>e.kind===kind).length]));
  return {generated:now,start,end:now,days:30,counts,count:rows.length,events:rows,availability,volcanoSources:volcanoActivity?.availability||null,degraded:Object.values(availability).some(v=>v!==true),dateBasis:'지진·홍수·산불은 발생·최초확인일, 태풍은 관측일(사건 대표점은 최초확인일), 화산은 관측일·공식 발표일·주간 보고기간 기준입니다. 화산 발표일은 새 분화 시작일이 아닙니다.',coverageNote:'공식·공개 자료의 최근 30일 기록입니다. 지진은 세계 M4.5+·국내 M2.0+입니다. 모든 재난을 빠짐없이 포함하지 않으며, 사건 대표점은 실제 피해 범위가 아닙니다.'};
}
