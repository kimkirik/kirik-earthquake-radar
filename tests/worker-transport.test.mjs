import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Miniflare} from 'miniflare';

test('webcam and push requests work in the deployment runtime and reject redirects without forwarding credentials',async()=>{
  const cameras=readFileSync(new URL('../lib/nearby-webcams.js',import.meta.url),'utf8').replaceAll('export ','');
  const source=readFileSync(new URL('../lib/earthquake-worker.js',import.meta.url),'utf8');
  const push=source.slice(source.indexOf('async function sendWebPush('),source.indexOf('\nfunction subscriptionFromRow('));
  const script=`${cameras}
  ${push}
  const configureWebPush=()=>{};
  const validPushEndpoint=()=>true;
  const webpush={generateRequestDetails:()=>({endpoint:'https://fcm.googleapis.com/test-only',method:'POST',headers:{authorization:'test-only'},body:'encrypted-test-payload'})};
  let upstreamStatus=200,requests=0,redirect;
  const fetch=async(url,options)=>{const request=new Request(url,options);requests++;redirect=request.redirect;return new Response(JSON.stringify({total:0,webcams:[]}),{status:upstreamStatus,headers:upstreamStatus===302?{location:'https://untrusted.test/'}:{}})};
  export default {async fetch(request){requests=0;const url=new URL(request.url);upstreamStatus=Number(url.searchParams.get('upstream'));if(url.pathname==='/camera'){const result=await nearbyWebcams(new URLSearchParams('lat=37&lng=127'),{apiKey:'test-only',fetcher:fetch});return Response.json({status:result.status,state:result.body.status,requests,redirect})}try{await sendWebPush({endpoint:'https://fcm.googleapis.com/test-only'},{title:'test'});return Response.json({status:200,requests,redirect})}catch(error){return Response.json({status:error.statusCode||500,requests,redirect,message:error.message})}}};`;
  const worker=new Miniflare({modules:true,script});
  try{
    for(const [path,status,expected] of [['camera',200,200],['camera',302,502],['push',201,200],['push',302,302]]){
      const result=await (await worker.dispatchFetch('http://local.test/'+path+'?upstream='+status)).json();
      assert.equal(result.status,expected,JSON.stringify(result));assert.equal(result.requests,1);assert.equal(result.redirect,'manual');
    }
  }finally{await worker.dispose()}
});

test('land-cover byte ranges work in the actual Worker transport and reject redirect responses',async()=>{
  const source=readFileSync(new URL('../lib/sea-landcover-route.js',import.meta.url),'utf8').replace(/^import .*\n/,'const catalog={tiles:["N36E126"]};\n').replace('export async function','async function');
  const script=`${source}\nexport default {async fetch(request){return serveSeaLandCover(request,'N36E126',null,async(url,options)=>{const checked=new Request(url,options);return new URL(request.url).searchParams.has('redirect')?new Response(null,{status:302,headers:{location:'https://other.test'}}):new Response(new Uint8Array(4),{status:206,headers:{'content-range':'bytes 0-3/100'}})})}}`;
  const worker=new Miniflare({modules:true,script});
  try{for(const [query,expected] of [['',206],['?redirect=1',502]]){const r=await worker.dispatchFetch('https://local.test/api/sea-landcover/N36E126'+query,{headers:{Range:'bytes=0-3'}});assert.equal(r.status,expected)}}finally{await worker.dispose()}
});

test('national elevation proxy uses supported Worker request options and never follows redirects',async()=>{
  const source=readFileSync(new URL('../lib/sea-elevation-route.js',import.meta.url),'utf8').replace(/^import .*\n/,'const ahnUrl=()=>"https://service.pdok.nl/rws/ahn/wcs/v1_0";\n').replace('export async function','async function');
  const script=`${source}\nexport default {async fetch(request){return serveSeaElevation(request,'ahn/13/4189/2706',null,async(url,options)=>{const checked=new Request(url,options);return new URL(request.url).searchParams.has('redirect')?new Response(null,{status:302,headers:{location:'https://other.test'}}):new Response(new Uint8Array([73,73,42,0,8,0,0,0]),{headers:{'content-type':'image/tiff'}})})}}`;
  const worker=new Miniflare({modules:true,script});
  try{for(const [query,status] of [['',200],['?redirect=1',502]])assert.equal((await worker.dispatchFetch('https://local.test/api/sea-elevation/ahn/13/4189/2706'+query)).status,status);}finally{await worker.dispose();}
});
