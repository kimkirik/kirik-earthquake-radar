const DAY=86400000;
const text=value=>String(value||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,250);
const time=value=>Date.parse(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(value||'')?value+'Z':value);
const point=coords=>Array.isArray(coords)&&coords.length>=2&&coords.slice(0,2).every(v=>typeof v==='number'&&Number.isFinite(v))&&Math.abs(coords[0])<=180&&Math.abs(coords[1])<=90;
function safeUrl(value,hosts){try{const u=new URL(value);return u.protocol==='https:'&&hosts.includes(u.hostname)?u.href:'';}catch{return '';}}
function nameKey(value){return text(value).toUpperCase().replace(/TROPICAL|CYCLONE|STORM|HURRICANE|TYPHOON|DEPRESSION/g,'').replace(/[^A-Z]/g,'');}
function continuousTrack(rows){const out=[];for(const row of rows){let lon=row.lng;if(out.length){const prev=out.at(-1)[1];while(lon-prev>180)lon-=360;while(lon-prev< -180)lon+=360;}out.push([row.lat,lon]);}return out;}

export function normalizeEonetCyclone(raw,now=Date.now()) {
  if(!raw?.categories?.some(c=>c.id==='severeStorms')||!/(?:tropical (?:storm|cyclone|depression)|hurricane|typhoon|cyclone)/i.test(raw.title||''))return null;
  const rows=(raw.geometry||[]).filter(g=>g.type==='Point'&&point(g.coordinates)&&Number.isFinite(time(g.date))&&time(g.date)<=now+60000).map(g=>({lat:g.coordinates[1],lng:g.coordinates[0],validAt:time(g.date),maxWindMs:g.magnitudeUnit==='kts'&&typeof g.magnitudeValue==='number'&&g.magnitudeValue>=0&&g.magnitudeValue<=250?g.magnitudeValue*.514444:null})).sort((a,b)=>a.validAt-b.validAt);
  if(!rows.length||rows.at(-1).validAt<now-30*DAY)return null;
  const url=safeUrl(raw.link,['eonet.gsfc.nasa.gov']);if(!url)return null;
  const latest=rows.at(-1),sources=[{label:'NASA EONET 세계 열대저기압 관측',url}];
  for(const s of raw.sources||[]){const link=safeUrl(s.url,['www.nhc.noaa.gov','www.metoc.navy.mil','www.jma.go.jp']);if(link)sources.push({label:text(s.id)||'관측 원문',url:link});}
  return {id:'EONET-'+text(raw.id),name:text(raw.title),displayName:text(raw.title),sourceType:'eonet',source:'NASA EONET',sourceUrl:url,sources,
    issueAt:latest.validAt,firstAt:rows[0].validAt,isCurrent:raw.closed==null,
    observedTrack:continuousTrack(rows).slice(-500),points:[{...latest,kind:'observed',location:'최근 제공된 관측 중심',advancedHours:0}],
    note:'실시간 위치가 아니라 표시된 시각의 관측 경로입니다. 예보 경로·확률 원은 이 자료에서 제공하지 않습니다. 현재 경보는 연결된 관측기관 원문을 확인하세요.'};
}

export function normalizeGdacsCyclone(feature,now=Date.now()) {
  const p=feature?.properties;if(p?.eventtype!=='TC'||feature?.geometry?.type!=='Point'||!point(feature.geometry.coordinates)||!Number.isInteger(Number(p.eventid))||Number(p.eventid)<=0)return null;
  const updated=time(p.datemodified),firstAt=time(p.fromdate),toAt=time(p.todate);
  if(!Number.isFinite(updated)||!Number.isFinite(firstAt)||updated>now+DAY||Math.max(updated,toAt||0)<now-30*DAY)return null;
  const url=safeUrl(p.url?.report,['www.gdacs.org','gdacs.org']);if(!url)return null;
  return {id:'GDACS-TC-'+p.eventid,name:text(p.eventname||p.name),displayName:text(p.name),sourceType:'gdacs',source:'GDACS',sourceUrl:url,sources:[{label:'GDACS 세계 열대저기압 사건',url}],
    issueAt:updated,firstAt,isCurrent:p.iscurrent===true||p.iscurrent==='true',observedTrack:[],alertLevel:['green','orange','red'].includes(String(p.alertlevel).toLowerCase())?String(p.alertlevel).toLowerCase():null,
    points:[{kind:'reported',advancedHours:0,validAt:updated,lat:feature.geometry.coordinates[1],lng:feature.geometry.coordinates[0],location:text(p.country)||'해상',maxWindMs:null}],
    note:'사건의 대표 위치입니다. 현재 폭풍 중심이나 예보 경로가 아닙니다. 사건 전체의 최대풍속을 현재 풍속으로 표시하지 않습니다.'};
}

export function buildGlobalCyclonePayload({jma=null,eonetEvents=[],gdacsFeatures=[],now=Date.now(),availability={}}={}) {
  const rows=[...(jma?.typhoons||[]).map(s=>({...s,sourceType:'jma',source:'일본 기상청',sourceUrl:'https://www.jma.go.jp/bosai/typhoon/',isCurrent:true,firstAt:s.issueAt})),...eonetEvents.map(e=>normalizeEonetCyclone(e,now)).filter(Boolean),...gdacsFeatures.map(e=>normalizeGdacsCyclone(e,now)).filter(Boolean)];
  const typhoons=[];
  for(const storm of rows){const key=nameKey(storm.name);const current=storm.points.find(p=>p.kind==='current')||storm.points[0];
    const existing=typhoons.find(s=>{const p=s.points.find(p=>p.kind==='current')||s.points[0];const lon=Math.min(Math.abs(p.lng-current.lng),360-Math.abs(p.lng-current.lng));return key&&nameKey(s.name)===key&&Math.abs(s.issueAt-storm.issueAt)<14*DAY&&Math.hypot((p.lat-current.lat),lon*Math.cos(p.lat*Math.PI/180))<35;});
    if(existing){existing.firstAt=Math.min(existing.firstAt,storm.firstAt);existing.sources=[...(existing.sources||[{label:existing.source,url:existing.sourceUrl}]),...(storm.sources||[])].filter((s,i,a)=>a.findIndex(x=>x.url===s.url)===i);continue;}typhoons.push(storm);
  }
  return {generated:now,scope:'worldwide tropical cyclones, hurricanes and typhoons',source:'JMA + NASA EONET + GDACS',sourceLabel:'전 세계 열대저기압 · 기관별 관측·사건 기록',sourceUrl:'https://eonet.gsfc.nasa.gov/',
    activeCount:typhoons.filter(s=>s.isCurrent).length,eventCount:typhoons.length,typhoons,sourceAvailability:availability,degraded:Object.values(availability).some(x=>!x),
    coverageNote:'전 세계 열대저기압 기록입니다. JMA 예보, NASA 관측 경로, GDACS 사건 대표점을 구분합니다. 자료원 갱신 시각과 현지 경보를 확인하세요.'};
}
