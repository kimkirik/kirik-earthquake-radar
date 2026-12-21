// Public derived statistics only. Live observations and push delivery bypass this cache.
export function createAnalysisCache({now=Date.now,maxEntries=4}={}) {
  const entries=new Map();
  return async function cachedAnalysis(key,expiresAt,compute,edgeCache) {
    for(const [entryKey,entry] of entries)if(entry.expiresAt<=now())entries.delete(entryKey);
    let entry=entries.get(key);
    if(!entry){
      entry={expiresAt};
      entry.promise=(async()=>{
        try {
          const cached=await edgeCache?.match(key);
          if(cached?.ok&&Number(cached.headers.get('x-analysis-expires'))>now())return await cached.text();
        } catch { /* A cache failure must not hide the underlying data. */ }
        const body=JSON.stringify(await compute());
        if(edgeCache&&expiresAt>now())try{await edgeCache.put(key,response(body,expiresAt,now()))}catch{ /* Serve fresh results even if storage is unavailable. */ }
        return body;
      })();
      entries.set(key,entry);
      while(entries.size>maxEntries)entries.delete(entries.keys().next().value);
    }
    try{return response(await entry.promise,expiresAt,now())}
    catch(error){if(entries.get(key)===entry)entries.delete(key);throw error}
  };
}
function response(body,expiresAt,now){
  const ttl=Math.max(0,Math.floor((expiresAt-now)/1000));
  const browserMaxAge=Math.min(ttl,300);
  return new Response(body,{headers:{'content-type':'application/json; charset=utf-8','cache-control':'public, max-age='+browserMaxAge+', s-maxage='+ttl+', stale-while-revalidate=600','cdn-cache-control':'public, s-maxage='+ttl+', stale-while-revalidate=600','x-analysis-expires':String(expiresAt)}});
}
