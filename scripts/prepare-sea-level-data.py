"""Reproducible, key-free source snapshots. Run explicitly; never at app startup."""
import hashlib
import io
import json
import math
from pathlib import Path
import struct
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'sea-level'
OUT.mkdir(parents=True, exist_ok=True)

def download(url):
    with urllib.request.urlopen(url, timeout=60) as response:
        return response.read()

nasa_url = 'https://sealevel.nasa.gov/projection-passthru/?type=global&data_layer=ssp'
raw = download(nasa_url)
rows = json.loads(raw)
scenarios = {}
for key in ['ssp126', 'ssp245', 'ssp370']:
    matches = [r for r in rows if r.get('type') == 'global' and r.get('process') == 'total' and r.get('confidence') == 'medium' and r.get('scenario') == key]
    assert len(matches) == 1
    row = matches[0]
    scenarios[key] = {k: row[k] for k in ['year', 'height_17', 'height_50', 'height_83']}
    assert len(row['year']) == 14 and row['year'][-1] == 2150
    assert all(a <= b <= c for a, b, c in zip(row['height_17'], row['height_50'], row['height_83']))
data = {'source': nasa_url, 'sourcePage': 'https://sealevel.nasa.gov/ipcc-ar6-sea-level-projection-tool/', 'accessed': '2026-09-08', 'baseline': '1995–2014', 'scope': 'global', 'confidence': 'medium', 'unit': 'm', 'sourceSha256': hashlib.sha256(raw).hexdigest(), 'scenarios': scenarios}
(OUT / 'projections.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))

land_url = 'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_land.zip'
archive = download(land_url)
z = zipfile.ZipFile(io.BytesIO(archive))
shp = z.read('ne_10m_land.shp')
offset, polygons = 100, []
while offset < len(shp):
    _, length = struct.unpack_from('>ii', shp, offset)
    record = shp[offset + 8:offset + 8 + length * 2]
    offset += 8 + length * 2
    if struct.unpack_from('<i', record)[0] != 5:
        continue
    parts, points = struct.unpack_from('<ii', record, 36)
    indices = list(struct.unpack_from('<' + 'i' * parts, record, 44)) + [points]
    coords = [struct.unpack_from('<dd', record, 44 + parts * 4 + i * 16) for i in range(points)]
    rings = []
    for start, end in zip(indices, indices[1:]):
        ring = []
        for lon, lat in coords[start:end]:
            lat = max(-85.05112878, min(85.05112878, lat))
            point = [round((lon + 180) / 360, 7), round((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2, 7)]
            if not ring or ring[-1] != point:
                ring.append(point)
        if len(ring) > 3:
            rings.append(ring)
    if rings:
        all_points = [p for ring in rings for p in ring]
        bbox = [min(p[0] for p in all_points), min(p[1] for p in all_points), max(p[0] for p in all_points), max(p[1] for p in all_points)]
        polygons.append({'bbox': bbox, 'rings': rings})
assert polygons
land = {'source': land_url, 'accessed': '2026-09-08', 'scale': '1:10,000,000', 'license': 'public domain', 'sourceSha256': hashlib.sha256(archive).hexdigest(), 'projection': 'normalized Web Mercator', 'zoom': 5, 'tiles': []}
# Partition the source once, instead of sending a 10 MB world coastline to every phone.
def clip_ring(points, rect):
    for axis, edge, direction in [(0, rect[0], 1), (0, rect[2], -1), (1, rect[1], 1), (1, rect[3], -1)]:
        if not points:
            break
        output, prev = [], points[-1]
        for curr in points:
            inside, before = (curr[axis] - edge) * direction >= 0, (prev[axis] - edge) * direction >= 0
            if inside != before:
                t = (edge - prev[axis]) / (curr[axis] - prev[axis])
                output.append([round(prev[i] + t * (curr[i] - prev[i]), 7) for i in range(2)])
            if inside:
                output.append(curr)
            prev = curr
        points = output
    return points

rings = []
for polygon in polygons:
    for ring in polygon['rings']:
        rings.append(([min(p[0] for p in ring), min(p[1] for p in ring), max(p[0] for p in ring), max(p[1] for p in ring)], ring))
(OUT / 'land').mkdir(exist_ok=True)
for x in range(32):
    for y in range(32):
        rect = [x / 32, y / 32, (x + 1) / 32, (y + 1) / 32]
        pieces = []
        for bbox, ring in rings:
            if bbox[0] > rect[2] or bbox[2] < rect[0] or bbox[1] > rect[3] or bbox[3] < rect[1]:
                continue
            clipped = clip_ring(ring, rect)
            if len(clipped) >= 3:
                pieces.append(clipped)
        if pieces:
            key = f'{x}-{y}'
            land['tiles'].append(key)
            (OUT / 'land' / f'{key}.json').write_text(json.dumps({'bbox': rect, 'rings': pieces}, separators=(',', ':')))
(OUT / 'land-index.json').write_text(json.dumps(land, separators=(',', ':')))
(OUT / 'land.json').unlink(missing_ok=True)
print('Saved NASA projection anchors and', len(land['tiles']), 'small coastline tiles')
