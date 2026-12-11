import {ahnUrl} from '../public/sea-level/elevation.mjs';
const LIMIT=524288;
export async function serveSeaElevation(request,path,cache=null,fetcher=fetch) {
  const m=/^ahn\/(\d+)\/(\d+)\/(\d+)$/.exec(path);
  if(!m)return new Response('Unknown elevation tile',{status:404});
  let upstreamUrl;
  try{upstreamUrl=ahnUrl({z:Number(m[1]),x:Number(m[2]),y:Number(m[3])});}catch{return new Response('Outside elevation coverage',{status:404});}
  const key=new Request(new URL('/api/sea-elevation/'+path,request.url));
  let cached;try{cached=await cache?.match(key);}catch{}
  if(cached)return cached;
  try {
    const response=await fetcher(upstreamUrl,{signal:AbortSignal.timeout(15000),redirect:'manual'});
    if(!response.ok||!response.headers.get('content-type')?.includes('tiff')||Number(response.headers.get('content-length'))>LIMIT)throw Error('Invalid elevation response');
    const reader=response.body.getReader(),chunks=[];let size=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>LIMIT)throw Error('Elevation size limit');chunks.push(value);}}
    finally{await reader.cancel();}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    if(size<8||!((bytes[0]===73&&bytes[1]===73&&bytes[2]===42&&bytes[3]===0)||(bytes[0]===77&&bytes[1]===77&&bytes[2]===0&&bytes[3]===42)))throw Error('Not a GeoTIFF');
    const result=new Response(bytes,{headers:{'content-type':'image/tiff','cache-control':'public, max-age=86400','x-elevation-source':'PDOK AHN dtm_05m; NAP; nearest; 256x256'}});
    try{await cache?.put(key,result.clone());}catch{}
    return result;
  } catch(error){console.warn('Official elevation unavailable:',error.message);return new Response('Official elevation temporarily unavailable',{status:502,headers:{'cache-control':'no-store'}});}
}
