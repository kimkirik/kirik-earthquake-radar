const DAY_MS = 86400000;

function number(value) {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function text(value, max = 180) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function validPoint(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

function safeUrl(value) {
  try {
    const url = new URL(String(value || ""), "https://eonet.gsfc.nasa.gov");
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

export function normalizeEonetVolcanoIssue(event, now = Date.now()) {
  if (!event || !Array.isArray(event.categories) || !event.categories.some((item) => String(item && item.id).toLowerCase() === "volcanoes")) return null;
  const geometries = (Array.isArray(event.geometry) ? event.geometry : []).filter((item) => item && item.type === "Point" && Array.isArray(item.coordinates));
  const points = geometries.map((item) => ({lng:number(item.coordinates[0]),lat:number(item.coordinates[1]),at:Date.parse(item.date || "")})).filter((item) => validPoint(item.lat,item.lng) && Number.isFinite(item.at)).sort((a,b) => a.at-b.at);
  if (!points.length) return null;
  const latest = points[points.length-1];
  const first = points[0];
  const id = text(event.id,80);
  const title = text(event.title,180);
  if (!id || !title || latest.at > now + DAY_MS) return null;
  const source = (Array.isArray(event.sources) ? event.sources : []).map((item) => ({label:text(item && item.id,40) || "NASA EONET 원자료",url:safeUrl(item && item.url)})).find((item) => item.url);
  return {id:"volcano-"+id,type:"volcano",typeLabel:"화산 분화",icon:"🌋",title,country:"",lat:latest.lat,lng:latest.lng,firstAt:first.at,updatedAt:latest.at,severity:"event",severityLabel:"공개 사건 확인",isCurrent:event.closed == null,source:"NASA EONET",sourceUrl:source ? source.url : safeUrl(event.link),summary:"NASA EONET에 공개된 현재 화산 사건입니다. 분화 규모와 현지 대피 여부는 연결된 공식 자료를 확인하세요."};
}

function typhoonIssues(payload) {
  return (payload && payload.typhoons || []).filter(storm=>storm.isCurrent!==false).map((storm) => {
    const current = (storm.points || []).find((point) => point.kind === "current") || (storm.points || [])[0];
    if (!current || !validPoint(Number(current.lat),Number(current.lng))) return null;
    const wind = number(current.maxWindMs);
    const level = ['red','orange'].includes(storm.alertLevel) ? storm.alertLevel : wind != null && wind >= 44 ? "red" : wind != null && wind >= 33 ? "orange" : "event";
    return {id:"typhoon-"+text(storm.id,80),type:"typhoon",typeLabel:"열대저기압",icon:"🌀",title:text(storm.displayName || storm.name || storm.japaneseName || storm.number || storm.id),country:text(current.location,100),lat:Number(current.lat),lng:Number(current.lng),firstAt:Number(storm.firstAt || storm.issueAt || current.validAt),updatedAt:Number(storm.issueAt || current.validAt),severity:level,severityLabel:storm.sourceType === 'gdacs' ? (level === 'red' ? '적색 영향 경보' : level === 'orange' ? '주황 영향 경보' : '활동 중') : level === "red" ? "매우 강한 바람" : level === "orange" ? "강한 바람" : "활동 중",isCurrent:true,source:storm.source || "일본 기상청",sourceUrl:storm.sourceUrl || payload.sourceUrl || "https://www.jma.go.jp/bosai/typhoon/",summary:(current.kind==="reported"?"사건 대표점 · ":current.kind==="observed"?"최근 관측 · ":"현재 중심 ")+(current.pressureHpa == null ? "기압 정보 확인 중" : current.pressureHpa+"hPa")+(wind == null ? "" : " · 최대풍속 "+Math.round(wind*3.6)+"㎞/h")};
  }).filter(Boolean);
}

function mappedIssues(payload, type, typeLabel, icon) {
  return (payload && payload.events || []).filter((event) => event && event.isCurrent && validPoint(Number(event.lat),Number(event.lng))).map((event) => {
    const level = String(event.alertLevel || "Unknown").toLowerCase();
    const severity = level === "red" ? "red" : level === "orange" ? "orange" : "event";
    return {id:type+"-"+text(event.id,100),type,typeLabel,icon,title:text(event.name || event.description,180),country:text(event.country,100),lat:Number(event.lat),lng:Number(event.lng),firstAt:Number(event.fromAt || event.verifiedAt || event.updatedAt),updatedAt:Number(event.updatedAt || event.verifiedAt || event.fromAt),severity,severityLabel:severity === "red" ? "적색 경보" : severity === "orange" ? "주황 경보" : "활동 중",isCurrent:true,source:text(event.source,80) || (type === "flood" ? "GDACS·NASA·Copernicus" : "GDACS·NASA·산림청"),sourceUrl:safeUrl(event.reportUrl || event.sources && event.sources[0] && event.sources[0].url),summary:text(event.impactSummary || event.description || "공식 자료에서 현재 사건으로 확인되었습니다.",260)};
  });
}

export function buildDisasterIssuePayload({typhoons, floods, wildfires, volcanoEvents, volcanoActivity, now = Date.now(), availability = {}} = {}) {
  // Agency reports preserve whether this is an eruption, unrest, or a weekly report.
  // A report timestamp is never substituted for an unknown eruption start time.
  const volcanoes = volcanoActivity ? (volcanoActivity.events || []).filter(event => !event.stale && event.status !== 'unknown').map(event => ({...event, id:'volcano-' + (event.volcanoId || event.id), alertEligible:!['paused','quiet'].includes(event.status)}))
    : (Array.isArray(volcanoEvents) ? volcanoEvents : []).map((event) => normalizeEonetVolcanoIssue(event,now)).filter(event => event?.isCurrent);
  const issues = [...typhoonIssues(typhoons),...mappedIssues(floods,"flood","홍수","🌊"),...mappedIssues(wildfires,"wildfire","산불","🔥"),...volcanoes]
    .filter((issue) => issue.updatedAt > 0 && issue.updatedAt <= now + 60000)
    .sort((a,b) => b.updatedAt-a.updatedAt);
  const seen = new Set();
  const oneHourAgo = now-60*60*1000;
  const unique = issues.filter((issue) => issue.firstAt >= oneHourAgo && issue.firstAt <= now+60*1000 && !seen.has(issue.id) && seen.add(issue.id)).map((issue) => ({...issue,isNew:true}));
  return {generated:now,count:unique.length,newCount:unique.length,windowMinutes:60,scope:"source onset within one hour; alert discovery uses a separate durable inventory",availability,issues:unique,currentIssues:issues};
}
