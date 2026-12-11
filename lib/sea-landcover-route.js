import catalog from '../public/sea-level/worldcover-index.json' with {type:'json'};
const tiles=new Set(catalog.tiles);
const BASE='https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/';
export async function serveSeaLandCover(request,tile,cache=null,fetcher=fetch){
  if(!tiles.has(tile))return new Response('Unknown land cover tile',{status:404});
  const match=/^bytes=(\d+)-(\d+)$/.exec(request.headers.get('range')||'');
  if(!match)return new Response('A single byte range is required',{status:416});
  const start=Number(match[1]),end=Number(match[2]);
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end<start||end>=2147483648||end-start>=1048576)return new Response('Range exceeds limit',{status:416});
  const key=new Request(new URL('/api/sea-landcover/'+tile+'?bytes='+start+'-'+end,request.url));
  // Cache access can be unavailable in a hosted dispatch runtime; it is optional.
  let response;try{response=await cache?.match(key);}catch{}
  if(!response){
    try{
      const upstream=await fetcher(BASE+'ESA_WorldCover_10m_2021_v200_'+tile+'_Map.tif',{headers:{Range:'bytes='+start+'-'+end},signal:AbortSignal.timeout(18000),redirect:'manual'});
      const range=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(upstream.headers.get('content-range')||'');
      if(upstream.status!==206||!range||Number(range[1])!==start||Number(range[2])>end||Number(range[2])!==Math.min(end,Number(range[3])-1))throw Error('Invalid upstream range');
      const body=await upstream.arrayBuffer();if(body.byteLength!==Number(range[2])-start+1||body.byteLength>1048576)throw Error('Invalid upstream size');
      response=new Response(body,{headers:{'content-type':'application/octet-stream','x-source-content-range':upstream.headers.get('content-range'),'cache-control':'public, max-age=31536000, immutable'}});
      if(cache)try{await cache.put(key,response.clone());}catch{}
    }catch(error){console.error('Land cover range unavailable:',error.message);return new Response('Land cover temporarily unavailable',{status:502,headers:{'cache-control':'no-store'}});}
  }
  return new Response(response.body,{status:206,headers:{'content-type':'application/octet-stream','content-range':response.headers.get('x-source-content-range'),'accept-ranges':'bytes','cache-control':'public, max-age=31536000, immutable','vary':'Range'}});
}
