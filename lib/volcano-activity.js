import {normalizeEonetVolcanoIssue} from './disaster-issues.js';

const DAY = 86400000;
export const VOLCANO_FEEDS = {
  usgs:'https://volcanoes.usgs.gov/vsc/api/volcanoApi/elevated',
  gvp:'https://volcano.si.edu/news/WeeklyVolcanoRSS.xml',
  eonet:'https://eonet.gsfc.nasa.gov/api/v3/events?category=volcanoes&status=all&days=30&limit=5000',
};
const LABELS = {erupting:'분화 중 · 공식 발표',paused:'분화 일시 중단',unrest:'활동 증가·관측',quiet:'분화 미관측',unknown:'상태 원문 확인',reported:'분화 보고 · 주간',weeklyUnrest:'활동 보고 · 주간',record:'화산 활동 기록'};
const point = (lat,lng) => typeof lat==='number' && typeof lng==='number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat)<=90 && Math.abs(lng)<=180;
function decode(value){return String(value||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&#(x[0-9a-f]+|\d+);/gi,(_,v)=>{const n=v[0].toLowerCase()==='x'?parseInt(v.slice(1),16):Number(v);return n>0&&n<=0x10ffff?String.fromCodePoint(n):''}).replace(/&(lt|gt|amp|quot|apos|nbsp);/g,(_,v)=>({lt:'<',gt:'>',amp:'&',quot:'"',apos:"'",nbsp:' '})[v]);}
const plain = (value,max=1200) => decode(value).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
const utc = value => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(String(value)) ? Date.parse(value.replace(' ','T')+'Z') : NaN;

// Classify explicit present-tense observations, never a warning color or a forecast.
// An unfamiliar formulation stays unknown and retains the original source text.
export function classifyUsgsActivity(synopsis){
  const text=plain(synopsis).toLowerCase();
  const observation=text.split(/(?<=[.!?])\s+/)[0];
  if(/\b(?:not (?:currently )?erupting|no (?:ongoing )?eruption|no signs of (?:eruptive activity|unrest))\b/.test(observation))return /\bpause[ds]?\b/.test(text)?'paused':'quiet';
  if(/\b(?:eruption|fountaining|episode \d+)(?:\s+\w+){0,4}\s+(?:paused|ended|ceased|stopped)\b|\beruption is (?:currently )?paused\b/.test(observation))return 'paused';
  const statements=observation.split(/(?<=[.!?])\s+/).filter(s=>! /\b(?:could|may|might|likely|forecast|expected|potential|possible|imminent|suspected)\b/.test(s));
  if(statements.some(s=>/\b(?:is erupting|lava continues to erupt|(?:slow )?eruption of lava .*continues|lava effusion continues|eruption (?:is )?(?:underway|ongoing)|eruptive activity (?:is )?(?:continuing|ongoing))\b/.test(s)))return 'erupting';
  if(/\bunrest\b|\belevated (?:seismic|activity)|\bincreased seismic/.test(observation))return 'unrest';
  return 'unknown';
}

export function normalizeUsgsVolcano(row,now=Date.now()){
  if(!row||!/^\d{6}$/.test(String(row.vnum))||!point(row.lat,row.long))return null;
  const updatedAt=utc(row.sentUtc),title=plain(row.vName,140),originalSummary=plain(row.noticeSynopsis).replace(/^.*?\s-\s/,'');
  if(!title||!originalSummary||!Number.isFinite(updatedAt)||updatedAt>now||updatedAt<now-30*DAY)return null;
  const alertLevel=['NORMAL','ADVISORY','WATCH','WARNING','UNASSIGNED'].includes(row.alertLevel)?row.alertLevel:'UNASSIGNED';
  const colorCode=['GREEN','YELLOW','ORANGE','RED','UNASSIGNED'].includes(row.colorCode)?row.colorCode:'UNASSIGNED';
  const status=classifyUsgsActivity(originalSummary),stale=now-updatedAt>(['WATCH','WARNING'].includes(alertLevel)?2:9)*DAY;
  const noticeId=String(row.noticeId||''),sourceUrl=/^DOI-USGS-[A-Z]+-\d{4}-\d{2}-\d{2}T[\d:+.-]+$/.test(noticeId)?'https://volcanoes.usgs.gov/hans-public/notice/'+encodeURIComponent(noticeId):'https://volcanoes.usgs.gov/hans-public/volcano/'+row.vnum;
  return {id:'usgs-volcano-'+row.vnum,volcanoId:String(row.vnum),type:'volcano',typeLabel:'화산 분화·활동',icon:'🌋',title,name:title,country:'United States',lat:row.lat,lng:row.long,
    firstAt:null,updatedAt,status,statusLabel:LABELS[status],stale,isCurrent:!stale&&status==='erupting',dateBasis:'official-report',alertLevel,colorCode,
    severity:status==='erupting'?'red':status==='unrest'?'orange':'event',severityLabel:LABELS[status],source:'USGS '+plain(row.obs,12).toUpperCase(),sourceUrl,originalSummary,
    summary:'공식 발표 본문에서 확인한 상태입니다. 경보 색상만으로 분화를 판정하지 않습니다. 발표 시각은 분화 시작 시각이 아닙니다.',
    liveUrl:String(row.vnum)==='332010'?'https://www.usgs.gov/volcanoes/kilauea/summit-webcams':null,
    updatesUrl:String(row.vnum)==='332010'?'https://www.usgs.gov/observatories/hvo/observatory-messages':null};
}

const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
function reportPeriod(title){
  const match=title.match(/Report for (\d{1,2})(?: ([A-Za-z]+))?[-–](\d{1,2}) ([A-Za-z]+) (\d{4})/);
  if(!match)return null;
  const endMonth=MONTHS.indexOf(match[4]),startMonth=match[2]?MONTHS.indexOf(match[2]):endMonth,year=Number(match[5]);
  if(startMonth<0||endMonth<0)return null;
  const start=Date.UTC(year-(startMonth>endMonth?1:0),startMonth,Number(match[1])),end=Date.UTC(year,endMonth,Number(match[3]));
  if(end<start||end-start>8*DAY||new Date(start).getUTCDate()!==Number(match[1])||new Date(end).getUTCDate()!==Number(match[3]))return null;
  return {start,end,label:new Date(start).toISOString().slice(0,10)+' ~ '+new Date(end).toISOString().slice(0,10)};
}
function tag(xml,name){return (xml.match(new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+name+'>','i'))||[])[1]||'';}

export function parseGvpWeekly(xml,now=Date.now()){
  if(typeof xml!=='string'||xml.length>2000000||!/<rss\b/i.test(xml)||!/Smithsonian/i.test(xml))throw Error('Invalid GVP weekly feed');
  const items=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)];
  if(!items.length||items.length>200)throw Error('Incomplete GVP weekly feed');
  const events=items.map(([,item])=>{
    const heading=plain(tag(item,'title'),300),period=reportPeriod(heading),identity=heading.match(/^(.+?) \((.+?)\) - Report for/),id=plain(tag(item,'guid')).match(/#vn_(\d{6})/),coords=plain(tag(item,'georss:point')).split(/\s+/).map(Number);
    const publishedAt=Date.parse(plain(tag(item,'pubDate')));
    if(!identity||!id||!period||coords.length!==2||!point(coords[0],coords[1])||!Number.isFinite(publishedAt)||publishedAt>now||period.end>now)return null;
    const status=/ - (?:New|Continuing) Eruptive Activity$/.test(heading)?'reported':/ - (?:New|Continuing) Unrest$/.test(heading)?'weeklyUnrest':'record';
    return {id:'gvp-weekly-'+id[1],volcanoId:id[1],type:'volcano',typeLabel:'화산 분화·활동',icon:'🌋',title:identity[1],name:identity[1],country:identity[2],lat:coords[0],lng:coords[1],
      firstAt:null,updatedAt:period.end,publishedAt,period,status,statusLabel:LABELS[status],isCurrent:false,stale:now-period.end>10*DAY,dateBasis:'weekly-report',
      severity:status==='reported'?'orange':'event',severityLabel:LABELS[status],source:'Smithsonian·USGS 주간 보고',sourceUrl:'https://volcano.si.edu/showreport.cfm?gvpvar=GVP.WVAR'+new Date(period.start).toISOString().slice(0,10).replaceAll('-','')+'-'+id[1],
      originalSummary:plain(tag(item,'description'),1800),summary:'표시된 보고기간에 관측된 활동입니다. 현재도 분화 중이거나 새로 분화했다는 뜻은 아닙니다.'};
  }).filter(Boolean);
  if(events.length!==items.length)throw Error('GVP weekly records failed validation');
  return events;
}

function eonetVolcanoId(raw){for(const source of raw.sources||[]){try{const u=new URL(source.url);if(u.hostname==='volcano.si.edu'&&/^\d{6}$/.test(u.searchParams.get('vn')))return u.searchParams.get('vn')}catch{/* No usable GVP identifier. */}}return null;}
export function buildVolcanoActivity({usgs=[],weekly=[],eonet=[],now=Date.now(),availability={usgs:true,gvp:true,eonet:true},sourceErrors={}}={}){
  const byId=new Map();
  const rawEonet=eonet.map(raw=>{const geometry=(raw?.geometry||[]).filter(g=>g?.type==='Point'&&Array.isArray(g.coordinates)&&g.coordinates.length===2&&point(g.coordinates[1],g.coordinates[0])&&Date.parse(g.date)<=now);const e=normalizeEonetVolcanoIssue({...raw,geometry},now);return e?{...e,volcanoId:eonetVolcanoId(raw),status:'record',statusLabel:LABELS.record,isCurrent:false,dateBasis:'observation',summary:'NASA EONET 화산 활동 기록입니다. 목록이 열려 있다는 이유만으로 현재 분화 중이라고 판정하지 않습니다.',stale:now-e.updatedAt>10*DAY}:null}).filter(Boolean);
  // A volcano identifier joins agencies; nearby, distinct volcanoes are never merged by distance.
  for(const e of [...rawEonet,...weekly,...usgs.map(r=>normalizeUsgsVolcano(r,now)).filter(Boolean)]){
    if(e.updatedAt<now-30*DAY||e.updatedAt>now)continue;
    const key=e.volcanoId||e.id,previous=byId.get(key);
    if(previous&&previous.updatedAt>e.updatedAt)continue;
    byId.set(key,{...e,relatedSources:[...(previous?.relatedSources||[]),...(previous?[{label:previous.source,url:previous.sourceUrl}]:[])]});
  }
  const events=[...byId.values()].sort((a,b)=>(a.status==='erupting'?-1:0)-(b.status==='erupting'?-1:0)||b.updatedAt-a.updatedAt);
  return {generated:now,days:30,count:events.length,events,availability,sourceErrors,degraded:Object.values(availability).some(v=>!v),
    coverageNote:'미국은 USGS 공식 통보, 세계는 Smithsonian·USGS 최신 주간 보고와 NASA 사건 기록을 함께 표시합니다. 최근 30일 안의 가용 보고이며, 모든 분화나 한 달 전체 이력을 빠짐없이 수록하지는 않습니다.'};
}

// Small, bounded public feeds. Keep requests shared between the two map modes.
export function createVolcanoActivityFetcher({fetchImpl=fetch,clock=Date.now}={}){
  let pending=null,cached=null,expires=0;
  return async function fetchVolcanoActivity(){
    if(cached&&clock()<expires)return cached;
    if(pending)return pending;
    pending=(async()=>{
      const now=clock(),names=Object.keys(VOLCANO_FEEDS);
      const results=await Promise.allSettled(names.map(async name=>{
        const response=await fetchImpl(VOLCANO_FEEDS[name],{signal:AbortSignal.timeout(12000),cf:{cacheTtl:name==='usgs'?120:600,cacheEverything:true},...(name==='gvp'?{}:{headers:{accept:'application/json'}})});
        if(!response.ok)throw Error('HTTP '+response.status);
        const bytes=await response.arrayBuffer();if(bytes.byteLength>2000000)throw Error('Feed too large');
        const text=new TextDecoder(name==='gvp'?'windows-1252':'utf-8').decode(bytes);
        if(name==='gvp')return parseGvpWeekly(text,now);
        const data=JSON.parse(text);
        if(name==='usgs'){
          if(!Array.isArray(data)||data.length>300||data.some(row=>!normalizeUsgsVolcano(row,now)))throw Error('Invalid or stale USGS feed');
          return data;
        }
        if(!Array.isArray(data.events)||data.events.length>=5000)throw Error('Invalid NASA feed');
        return data.events;
      }));
      if(results.every(r=>r.status==='rejected'))throw Error('Volcano activity sources unavailable');
      const value=i=>results[i].status==='fulfilled'?results[i].value:[];
      results.forEach((result,i)=>{if(result.status==='rejected')console.warn('Volcano source unavailable',names[i],result.reason?.message)});
      const availability=Object.fromEntries(names.map((name,i)=>[name,results[i].status==='fulfilled']));
      const sourceErrors=Object.fromEntries(names.filter((_,i)=>results[i].status==='rejected').map(name=>[name,'자료 연결·검증 지연']));
      const payload=buildVolcanoActivity({usgs:value(0),weekly:value(1),eonet:value(2),availability,sourceErrors,now});
      cached=payload;expires=clock()+(payload.degraded?30000:120000);return payload;
    })();
    try{return await pending}finally{pending=null}
  };
}
