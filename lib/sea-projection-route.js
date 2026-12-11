import {normalizeRegional, regionalUrl} from '../public/sea-level/regional.mjs';
import examples from '../public/sea-level/regional-examples.json' with {type:'json'};
export async function serveSeaProjection(request, cache = null, fetcher = fetch, snapshots = examples) {
  const url = new URL(request.url), latText = url.searchParams.get('lat'), lonText = url.searchParams.get('lon');
  if (request.method !== 'GET') return new Response('GET required', {status: 405});
  if (!/^-?\d{1,3}$/.test(latText || '') || !/^-?\d{1,3}$/.test(lonText || '')) return new Response('Invalid grid', {status: 400});
  const cell = {lat: Number(latText), lon: Number(lonText)};
  if (cell.lat < -60 || cell.lat > 82 || cell.lon < -180 || cell.lon > 179) return new Response('Grid outside coverage', {status: 400});
  const snapshot = snapshots[`${cell.lat}/${cell.lon}`];
  if (snapshot) return Response.json(snapshot, {headers: {'cache-control': 'public, max-age=604800', 'x-sea-level-source': 'NASA-IPCC-AR6-regional'}});
  const key = new Request(new URL(`/api/sea-projection?lat=${cell.lat}&lon=${cell.lon}`, url));
  try {const cached = await cache?.match(key); if (cached) return new Response(cached.body, {status: cached.status, headers: new Headers(cached.headers)});} catch {}
  try {
    const upstream = await fetcher(regionalUrl(cell), {redirect: 'manual', signal: AbortSignal.timeout(15000)});
    if (!upstream.ok || Number(upstream.headers.get('content-length')) > 300000) throw Error('Regional source unavailable');
    // Read with an actual bound even when Content-Length is absent or incorrect.
    const reader = upstream.body.getReader(), chunks = []; let size = 0;
    for (;;) {const {done, value} = await reader.read(); if (done) break; size += value.byteLength; if (size > 300000) {await reader.cancel(); throw Error('Regional source too large');} chunks.push(value);}
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) {bytes.set(chunk, offset); offset += chunk.byteLength;}
    const result = normalizeRegional(JSON.parse(new TextDecoder().decode(bytes)), cell, new Date().toISOString().slice(0, 10));
    const response = Response.json(result, {headers: {'cache-control': 'public, max-age=604800', 'x-sea-level-source': 'NASA-IPCC-AR6-regional'}});
    try {await cache?.put(key, response.clone());} catch {}
    return response;
  } catch {
    return Response.json({error: 'Regional data unavailable', fallback: 'global'}, {status: 502, headers: {'cache-control': 'no-store'}});
  }
}
