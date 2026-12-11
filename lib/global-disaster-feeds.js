// Country is explicitly empty: omitting it can stall the GDACS search API.
const pageCache=new Map();
export async function fetchGlobalGdacsRecent(type, days, now=Date.now(), fetcher=fetch) {
  if(!['FL','WF','TC'].includes(type))throw Error('Unsupported disaster type');
  const from=new Date(now-days*86400000).toISOString().slice(0,10),to=new Date(now+86400000).toISOString().slice(0,10);
  const signal=AbortSignal.timeout(28000),features=[],ids=new Set();
  for(let page=1;page<=5;page++) {
    const url=new URL('https://www.gdacs.org/gdacsapi/api/Events/geteventlist/search');
    for(const [key,value] of Object.entries({eventlist:type,alertlevel:'Green;Orange;Red',fromDate:from,toDate:to,pageSize:100,pageNumber:page,country:''}))url.searchParams.set(key,value);
    try {
      let data;const cached=fetcher===fetch?pageCache.get(url.href):null;
      if(cached&&cached.expiresAt>Date.now())data=cached.data;
      else {
        const response=await fetcher(url.href,{headers:{accept:'application/geo+json, application/json','user-agent':'Global-Quake-Radar-Disaster-Layers/1.0 (+https://kirik-earthquake-radar.vercel.app)'},signal});
        if(!response.ok)throw Error('GDACS HTTP '+response.status);
        const raw=await response.text();if(raw.length>2000000)throw Error('GDACS page too large');data=JSON.parse(raw);
      }
      if(data?.type!=='FeatureCollection'||!Array.isArray(data.features)||data.features.length>100)throw Error('Invalid GDACS page');
      if(fetcher===fetch&&(!cached||cached.expiresAt<=Date.now())){pageCache.set(url.href,{data,expiresAt:Date.now()+360000});while(pageCache.size>12)pageCache.delete(pageCache.keys().next().value);}
      let added=0;
      for(const row of data.features){const p=row?.properties,key=String(p?.eventtype)+'-'+p?.eventid+'-'+p?.episodeid;if(!ids.has(key)){ids.add(key);features.push(row);added++;}}
      if(data.features.length<100)return {features,complete:true,pages:page};
      if(!added)return {features,complete:false,pages:page,reason:'repeated-page'};
    }catch(error){if(!features.length)throw error;return {features,complete:false,pages:page,reason:'partial-fetch'};}
  }
  return {features,complete:false,pages:5,reason:'page-limit'};
}

export async function cachedGlobalGdacsRecent(type,days,now,edgeCache,background,fetchRecent=fetchGlobalGdacsRecent) {
  const key='https://kirik-earthquake-radar.vercel.app/_source-cache/gdacs-global-v1/'+type+'/'+days;
  let cached;
  try{const response=await edgeCache?.match(key);if(response?.ok)cached=await response.json();}catch{}
  const age=now-Number(cached?.fetchedAt||0),usable=cached?.complete&&Array.isArray(cached.features)&&age>=0&&age<86400000;
  if(usable&&age<360000)return cached;
  async function refresh(){const result={...await fetchRecent(type,days,now),fetchedAt:now};if(result.complete&&edgeCache)try{await edgeCache.put(key,Response.json(result,{headers:{'cache-control':'public, max-age=86400'}}));}catch{}return result;}
  if(usable&&background){background(refresh().catch(()=>{}));return {...cached,complete:false,stale:true};}
  return refresh();
}
