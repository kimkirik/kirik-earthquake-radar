"""Snapshot official WorldCover COG coverage, not display RGB tiles."""
import hashlib,json,urllib.request
from pathlib import Path
url='https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/esa_worldcover_grid.geojson'
raw=urllib.request.urlopen(url,timeout=30).read()
data=json.loads(raw)
tiles=sorted({f['properties']['ll_tile'] for f in data['features']})
assert len(tiles)==2651
out={'source':url,'sourceSha256':hashlib.sha256(raw).hexdigest(),'accessed':'2026-09-08','year':2021,'resolutionMetres':10,'license':'CC BY 4.0','tiles':tiles}
p=Path(__file__).resolve().parents[1]/'public/sea-level/worldcover-index.json'
p.write_text(json.dumps(out,separators=(',',':')))
print('Saved',len(tiles),'official COG tile identifiers')
