import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export async function prepareMapClient() {
  const root = new URL('../', import.meta.url);
  const files = {
    'maplibre.js': 'node_modules/maplibre-gl/dist/maplibre-gl.js',
    'maplibre.css': 'node_modules/maplibre-gl/dist/maplibre-gl.css',
    'leaflet-maplibre.js': 'node_modules/@maplibre/maplibre-gl-leaflet/leaflet-maplibre-gl.js',
    'maplibre-LICENSE.txt': 'node_modules/maplibre-gl/LICENSE.txt',
    'leaflet-maplibre-LICENSE.txt': 'node_modules/@maplibre/maplibre-gl-leaflet/LICENSE',
  };
  await mkdir(new URL('public/map/vendor/',root),{recursive:true});
  for(const [name,source] of Object.entries(files)) await copyFile(new URL(source,root),new URL('public/map/vendor/'+name,root));
  // An immutable module URL also avoids stale code in installed service workers.
  const source=await readFile(new URL('lib/korean-basemap.js',root),'utf8');
  const hash=createHash('sha256').update(source).digest('hex').slice(0,16);
  const url='/map/korean-basemap-'+hash+'.mjs';
  await writeFile(new URL('public'+url,root),source);
  await writeFile(new URL('lib/korean-map-assets.js',root),'export const KOREAN_MAP_CLIENT_URL = '+JSON.stringify(url)+';\n');
}
if(process.argv[1]===fileURLToPath(import.meta.url))await prepareMapClient();
