const RADII=new Set([25,100,250]);
function coordinate(value,min,max){if(value==null||typeof value==='boolean'||String(value).trim()==='')return null;const n=Number(value);return Number.isFinite(n)&&n>=min&&n<=max?n:null}
export function webcamQuery(params){
  const lat=coordinate(params.get('lat'),-90,90),lng=coordinate(params.get('lng'),-180,180),radius=Number(params.get('radius')||25);
  const place=String(params.get('place')||'').trim().slice(0,120);
  return lat===null||lng===null||!RADII.has(radius)?null:{lat,lng,radius,place};
}
export function cameraDistanceKm(a,b){
  const rad=Math.PI/180,dlat=(b.lat-a.lat)*rad,dlng=(b.lng-a.lng)*rad,h=Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlng/2)**2;
  return 6371.0088*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}
function windyUrl(value){try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&(url.hostname==='windy.com'||url.hostname.endsWith('.windy.com'))?url.href:null}catch{return null}}
function buildDirectWebcamLinks(query){
  const lat=query.lat.toFixed(4),lng=query.lng.toFixed(4);
  const inKorea=query.lat>=33&&query.lat<=39.5&&query.lng>=124&&query.lng<=132;
  const zoom=query.radius<=25?10:query.radius<=100?8:6;
  const cleanPlace=(query.place||'').replace(/^\d+(?:\.\d+)?\s*(?:km|㎞)\s+[NSEW]{1,3}\s+of\s+/i,'').trim();
  const ytQuery=cleanPlace?(inKorea?`${cleanPlace} 실시간 CCTV`:`${cleanPlace} live webcam`):`${lat},${lng} live webcam`;
  const links=[
    {id:'windy-map',title:'Windy 주변 야외 웹캠 지도',subtitle:`좌표 (${lat}, ${lng}) 중심 실시간 기상·야외 웹캠`,url:`https://www.windy.com/-Webcams/webcams?${lat},${lng},${zoom}`,badge:'지도 웹캠'},
    {id:'youtube-live',title:'YouTube 실시간 라이브 캠',subtitle:`"${ytQuery}" 현재 생방송 카메라 검색`,url:`https://www.youtube.com/results?search_query=${encodeURIComponent(ytQuery)}&sp=EgJAAQ%253D%253D`,badge:'LIVE'},
  ];
  if(inKorea){
    links.push({id:'utic-cctv',title:'국가교통정보센터(UTIC) CCTV',subtitle:'국내 도로·지역 실시간 공식 CCTV 지도',url:'https://www.utic.go.kr/map/map.do?menu=cctv',badge:'국내 공식'});
  }
  return links;
}
export function normalizeWebcams(payload,query,now=Date.now()){
  if(!payload||!Array.isArray(payload.webcams))throw Error('Invalid camera catalog');
  const unique=new Map();
  for(const item of payload.webcams){
    if(!item||item.status!=='active'||!/^\d{1,20}$/.test(String(item.webcamId)))continue;
    const lat=coordinate(item.location?.latitude,-90,90),lng=coordinate(item.location?.longitude,-180,180),url=windyUrl(item.urls?.detail);
    if(lat===null||lng===null||!url)continue;
    const distanceKm=cameraDistanceKm(query,{lat,lng});if(distanceKm>query.radius)continue;
    const parsed=typeof item.lastUpdatedOn==='string'?Date.parse(item.lastUpdatedOn):NaN,lastUpdatedAt=Number.isFinite(parsed)&&parsed>0&&parsed<=now+60000?parsed:null;
    const camera={id:String(item.webcamId),title:String(item.title||'이름 미제공').slice(0,200),lat,lng,distanceKm,lastUpdatedAt,stale:lastUpdatedAt!==null&&now-lastUpdatedAt>86400000,liveAvailable:!!windyUrl(item.player?.live),imageUrl:windyUrl(item.images?.current?.thumbnail||item.images?.current?.preview||item.images?.current?.icon),url,viewDirection:null};
    const prior=unique.get(camera.id);if(!prior||(camera.lastUpdatedAt||0)>(prior.lastUpdatedAt||0))unique.set(camera.id,camera);
  }
  const cameras=Array.from(unique.values()).sort((a,b)=>a.distanceKm-b.distanceKm||a.id.localeCompare(b.id));
  return {status:'ok',provider:'Windy',checkedAt:now,center:{lat:query.lat,lng:query.lng},radiusKm:query.radius,totalCandidates:Number.isFinite(Number(payload.total))?Number(payload.total):null,partial:Number(payload.total)>payload.webcams.length,cameras:cameras.slice(0,6),directLinks:buildDirectWebcamLinks(query)};
}
export async function nearbyWebcams(params,{apiKey,fetcher=fetch,now=Date.now}={}){
  const query=webcamQuery(params);if(!query)return {status:400,body:{status:'invalid_request'}};
  const directLinks=buildDirectWebcamLinks(query);
  if(!apiKey)return {status:200,body:{status:'direct_links',checkedAt:now(),center:{lat:query.lat,lng:query.lng},radiusKm:query.radius,cameras:[],directLinks}};
  const url=new URL('https://api.windy.com/webcams/api/v3/webcams');url.searchParams.set('nearby',[query.lat,query.lng,query.radius].join(','));url.searchParams.set('limit','50');url.searchParams.set('include','location,images,player,urls');
  try{
    const response=await fetcher(url.href,{headers:{'x-windy-api-key':apiKey,accept:'application/json'},signal:AbortSignal.timeout(10000),redirect:'manual'});
    if(!response.ok)return {status:200,body:{status:'direct_links',checkedAt:now(),center:{lat:query.lat,lng:query.lng},radiusKm:query.radius,cameras:[],directLinks}};
    return {status:200,body:normalizeWebcams(await response.json(),query,now())};
  }catch{return {status:200,body:{status:'direct_links',checkedAt:now(),center:{lat:query.lat,lng:query.lng},radiusKm:query.radius,cameras:[],directLinks}}}
}
