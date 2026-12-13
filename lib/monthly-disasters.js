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

const SLIM_KINDS={earthquake:'e',wildfire:'w',flood:'f',typhoon:'t',volcano:'v'};
const roundCoord=(value,factor=1000)=>typeof value==='number'&&Number.isFinite(value)?Math.round(value*factor)/factor:value;

export function slimMonthlyDisasterPayload(payload){
  if(!payload||!Array.isArray(payload.events))return payload;
  const events=payload.events.map(row=>{
    const d=row.data||{},k=SLIM_KINDS[row.kind]||row.kind;
    const rawId=String(row.id||'').startsWith(row.kind+':')?String(row.id).slice(row.kind.length+1):String(d.id||row.id||'');
    const out={i:rawId,k,t:row.at,la:roundCoord(row.lat),ln:roundCoord(row.lng)};
    if(row.kind==='earthquake'){
      out.tt=row.title;
      const sd={m:d.mag};
      if(d.depth!=null)sd.d=roundCoord(d.depth,10);
      if(d.source&&d.source!=='USGS')sd.s=d.source;
      if(d.tsunami)sd.ts=1;
      if(d.alert)sd.al=d.alert;
      if(d.mmi>0)sd.mmi=roundCoord(d.mmi,10);
      if(d.cdi>0)sd.cdi=roundCoord(d.cdi,10);
      if(d.status&&d.status!=='reviewed')sd.st=d.status;
      if(d.url&&!String(d.url).startsWith('https://earthquake.usgs.gov/earthquakes/eventpage/'))sd.u=d.url;
      if(d.intensity)sd.in=d.intensity;
      if(d.note)sd.nt=d.note;
      out.d=sd;
    }else if(row.kind==='flood'||row.kind==='wildfire'){
      const sd={};
      if(row.kind==='wildfire'&&d.country&&row.title==='Forest fires in '+d.country){
        sd.c=d.country;
      }else{
        out.tt=row.title;
        if(d.country)sd.c=d.country;
      }
      if(d.iso3&&(!d.country||d.iso3==='JPN'||d.iso3==='NPL'))sd.i3=d.iso3;
      if(d.domestic)sd.dom=1;
      if(d.alertLevel&&d.alertLevel!=='Green')sd.al=d.alertLevel;
      if(!d.isCurrent)sd.cur=0;
      if(d.status&&d.status!==(d.isCurrent?'active':'recent'))sd.st=d.status;
      if(Number.isFinite(d.updatedAt)&&d.updatedAt!==row.at)sd.um=Math.round((d.updatedAt-row.at)/60000);
      if(d.source&&d.source!=='GDACS')sd.s=d.source;
      if(d.reportUrl&&!/^https:\/\/www\.gdacs\.org\/report\.aspx\?eventid=\d+&episodeid=\d+&eventtype=(WF|FL)$/.test(d.reportUrl))sd.u=d.reportUrl;
      if(d.severityText){
        const m=/^(Green|Orange|Red) impact for forestfire in (\d+) ha$/.exec(d.severityText);
        if(m&&m[1]===(d.alertLevel||'Green'))sd.ha=Number(m[2]);
        else sd.sv=d.severityText;
      }
      if(d.causeSummary)sd.cs=d.causeSummary;
      if(d.impactSummary&&d.impactSummary!==d.severityText)sd.im=d.impactSummary;
      if(d.statusNote)sd.sn=d.statusNote;
      if(d.eventTimePrecision==='day')sd.ep='day';
      if(d.snapshot){sd.snap=1;if(d.contextPublishedAt)sd.cp=d.contextPublishedAt;}
      out.d=sd;
    }else if(row.kind==='typhoon'){
      out.tt=row.title;
      out.d={
        name:d.name,displayName:d.displayName,sourceType:d.sourceType,source:d.source,
        sourceUrl:d.sourceUrl,isCurrent:d.isCurrent,note:d.note,
        sources:Array.isArray(d.sources)?d.sources.slice(0,2):undefined,
        monthlyPoint:d.monthlyPoint
      };
    }else{
      out.tt=row.title;
      const sd={};
      if(d.volcanoId&&d.volcanoId!==rawId)sd.vid=d.volcanoId;
      if(d.country)sd.c=d.country;
      if(d.status&&d.status!=='unknown')sd.st=d.status;
      if(d.statusLabel)sd.sl=d.statusLabel;
      if(d.severity)sd.sv=d.severity;
      if(d.source)sd.s=d.source;
      if(d.sourceUrl)sd.u=d.sourceUrl;
      if(d.liveUrl)sd.lu=d.liveUrl;
      if(d.updatesUrl)sd.uu=d.updatesUrl;
      if(d.alertLevel)sd.al=d.alertLevel;
      if(d.colorCode)sd.cc=d.colorCode;
      if(d.dateBasis)sd.db=d.dateBasis;
      if(d.period)sd.pr=d.period;
      if(d.summary)sd.sm=d.summary;
      if(d.isCurrent)sd.cur=1;
      if(d.eventTimePrecision)sd.ep=d.eventTimePrecision;
      out.d=sd;
    }
    return out;
  });
  return {...payload,slim:1,events};
}
