const RADII=new Set([25,100,250]);
function coordinate(value,min,max){if(value==null||typeof value==='boolean'||String(value).trim()==='')return null;const n=Number(value);return Number.isFinite(n)&&n>=min&&n<=max?n:null}
export function webcamQuery(params){
  const lat=coordinate(params.get('lat'),-90,90),lng=coordinate(params.get('lng'),-180,180),radius=Number(params.get('radius')||25);
  return lat===null||lng===null||!RADII.has(radius)?null:{lat,lng,radius};
}
export function cameraDistanceKm(a,b){
  const rad=Math.PI/180,dlat=(b.lat-a.lat)*rad,dlng=(b.lng-a.lng)*rad,h=Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlng/2)**2;
  return 6371.0088*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}
function windyUrl(value){try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&(url.hostname==='windy.com'||url.hostname.endsWith('.windy.com'))?url.href:null}catch{return null}}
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
  return {status:'ok',provider:'Windy',checkedAt:now,center:{lat:query.lat,lng:query.lng},radiusKm:query.radius,totalCandidates:Number.isFinite(Number(payload.total))?Number(payload.total):null,partial:Number(payload.total)>payload.webcams.length,cameras:cameras.slice(0,6)};
}
export async function nearbyWebcams(params,{apiKey,fetcher=fetch,now=Date.now}={}){
  const query=webcamQuery(params);if(!query)return {status:400,body:{status:'invalid_request'}};
  if(!apiKey)return {status:503,body:{status:'not_configured',radiusKm:query.radius,cameras:[]}};
  const url=new URL('https://api.windy.com/webcams/api/v3/webcams');url.searchParams.set('nearby',[query.lat,query.lng,query.radius].join(','));url.searchParams.set('limit','50');url.searchParams.set('include','location,images,player,urls');
  try{
    const response=await fetcher(url.href,{headers:{'x-windy-api-key':apiKey,accept:'application/json'},signal:AbortSignal.timeout(10000),redirect:'manual'});
    if(!response.ok)return {status:502,body:{status:response.status===401||response.status===403?'provider_setup_required':response.status===429?'rate_limited':'unavailable',cameras:[]}};
    return {status:200,body:normalizeWebcams(await response.json(),query,now())};
  }catch{return {status:502,body:{status:'unavailable',cameras:[]}}}
}
