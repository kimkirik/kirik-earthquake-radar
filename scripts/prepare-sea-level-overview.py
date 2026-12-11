"""Build a key-free, approximate world coastal-lowland location index.

This is NOT a detailed inundation map. Natural Earth 1:10M land and zoom-6
Mapzen elevations can miss islands and have mismatched coastlines/datums.
No ocean connectivity, local defenses or tidal hydraulics are inferred here.
Detailed-view summaries are added separately from the existing terrain worker.
"""
import concurrent.futures as futures
import hashlib, io, json, math, os, time, urllib.request
from datetime import datetime, timezone
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/sea-level'
CACHE=Path(os.environ.get('SEA_OVERVIEW_CACHE',str(ROOT.parent/'japan-flood-audit/overview-terrain')))
CACHE.mkdir(parents=True,exist_ok=True)
ZOOM=6

def land_tile(x,y):
 p=OUT/'land'/f'{x//2}-{y//2}.json'
 if not p.exists(): return None
 rings=json.loads(p.read_text())['rings']
 im=Image.new('1',(512,512)); d=ImageDraw.Draw(im)
 for ring in rings:
  d.polygon([((px*64-x)*512,(py*64-y)*512) for px,py in ring],fill=1)
 a=np.asarray(im,dtype=bool)
 land=a.reshape(256,2,256,2).all(axis=(1,3))
 # Overview covers coastal tiles; skip pure open sea and fully inland tiles.
 if not land.any() or land.all(): return None
 return land

def one(job):
 x,y,land=job; p=CACHE/f'{x}-{y}.png'
 url=f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{x}/{y}.png'
 if not p.exists():
  for attempt in range(3):
   try:
    with urllib.request.urlopen(url,timeout=30) as r: raw=r.read()
    im=Image.open(io.BytesIO(raw));im.load(); assert im.size==(256,256)
    p.write_bytes(raw);break
   except Exception:
    if attempt==2: raise
    time.sleep(attempt+1)
 raw=p.read_bytes(); rgba=np.asarray(Image.open(io.BytesIO(raw)).convert('RGBA'),dtype=np.float32)
 h=rgba[:,:,0]*256+rgba[:,:,1]+rgba[:,:,2]/256-32768
 # At this coarse scale, negative values may be coastal bathymetry rather
 # than below-sea-level land. Withhold them; the detailed WorldCover-based
 # summaries retain verified negative-elevation land independently.
 eligible=land&(rgba[:,:,3]>0)&np.isfinite(h)&(h>=0)&(h<=70)
 # One actual lowest eligible sample per 4x4 block. Never move the sample
 # onto water or use averaged elevations; symbols denote presence, not area.
 heights=np.where(eligible,h,np.inf).reshape(64,4,64,4).transpose(0,2,1,3).reshape(64,64,16)
 minima=heights.min(axis=2); positions=heights.argmin(axis=2)
 ys,xs=np.where(np.isfinite(minima))
 points=[]
 for by,bx in zip(ys,xs):
  at=int(positions[by,bx]);px=int(bx)*4+at%4;py=int(by)*4+at//4
  points.append([x*256+px,y*256+py,math.ceil(float(h[py,px])*100)])
 return points,{'x':x,'y':y,'sha256':hashlib.sha256(raw).hexdigest()}

jobs=[]
for y in range(2,62):
 for x in range(64):
  land=land_tile(x,y)
  if land is not None: jobs.append((x,y,land))
print(f'{len(jobs)} coastal tiles selected at zoom {ZOOM}',flush=True)
points=[];sources=[];errors=[]
with futures.ThreadPoolExecutor(max_workers=12) as pool:
 for i,(job,result) in enumerate(zip(jobs,pool.map(lambda j: (one(j)),jobs)),1):
  pts,src=result;points.extend(pts);sources.append(src)
  if i%100==0: print(f'{i}/{len(jobs)} tiles; {len(points)} lowland samples',flush=True)
points.sort(key=lambda p:(p[1],p[0]))
data={'schema':1,'zoom':ZOOM,'kind':'approximate-coastal-lowland-locations','accessed':datetime.now(timezone.utc).date().isoformat(),'terrainSource':'https://registry.opendata.aws/terrain-tiles/','landSource':'https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/','landScale':'1:10,000,000','aggregation':'minimum eligible sample in 4x4 cells; location only','heightUnit':'cm','heightRounding':'ceil','latitudeCoverage':'coastal tiles between about 84N and 84S','negativeElevationFloorMetres':0,'maxElevationMetres':70,'limitations':['not an inundation boundary','coarse elevation and generalized coastline','no ocean connectivity, local datum alignment, defenses, tides or waves','small islands and mixed coastal cells may be missing'],'points':points}
import struct
buckets={}
for point in points:
 key=f'{point[0]//1024}/{point[1]//1024}'
 buckets.setdefault(key,[]).append(point)
raw=bytearray(); offsets={};count=0
for key,rows in buckets.items():
 offsets[key]=[count,len(rows)];count+=len(rows)
 for x,y,h in rows: raw.extend(struct.pack('<HHH',x,y,h+32768))
digest=hashlib.sha256(raw).hexdigest();filename=f'overview-{digest[:16]}.bin'
(OUT/filename).write_bytes(raw)
data.update(schema=2,url='/sea-level/'+filename,sha256=digest,buckets=offsets,points=count,sourceTiles=sources)
(OUT/'overview-index.json').write_text(json.dumps(data,separators=(',',':')))
print(f'{filename}: {count} samples, {len(raw)} bytes',flush=True)
