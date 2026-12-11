"""Extract the published Table 9.10 independently of the application module.

Usage: python verify-sea-warming-source.py /path/to/IPCC_AR6_WGI_Chapter09.pdf
Requires pypdf. The PDF is not redistributed with the application.
"""
import hashlib
import json
import re
import sys
from pathlib import Path
from pypdf import PdfReader

source = Path(sys.argv[1])
text = PdfReader(source).pages[94].extract_text()
assert '1305' in text and 'Table\u00a09.1 0' in text and '1995–2014 baseline' in text
temperatures = [1.5, 2, 3, 4, 5]
rows = {}
for year in [2050, 2100]:
    line = re.search(rf'Total \({year}\)([^\n]+)', text).group(1)
    matches = re.findall(r'(\d+\.\d+) \((\d+\.\d+)–(\d+\.\d+)\) m', line)
    assert len(matches) == 6  # Five warming levels + independent SSP5-8.5 LC column.
    rows[str(year)] = [[float(low), float(median), float(high)] for median, low, high in matches[:5]]
for label, key in [('2000-yr', 'commitment2000'), ('10,000-yr', 'commitment10000')]:
    line = re.search(rf'{label}\s+commitment ([^\n]+)', text).group(1)
    matches = re.findall(r'(\d+) to (\d+) m', line)
    assert len(matches) == 5
    rows[key] = [[int(low), None, int(high)] for low, high in matches]

result = {
    'source': 'https://www.ipcc.ch/report/ar6/wg1/downloads/report/IPCC_AR6_WGI_Chapter09.pdf',
    'table': '9.10', 'printedPage': 1305, 'pdfPage': 95,
    'pdfSha256': hashlib.sha256(source.read_bytes()).hexdigest(),
    'checked': '2026-09-11', 'temperatureBaseline': '1850–1900', 'seaLevelBaseline': '1995–2014',
    'units': 'metres', 'tuple': ['lower', 'median', 'upper'],
    'temperatures': temperatures, 'rows': rows,
    'method': 'pypdf extraction from published table; page also visually inspected. No interpolation; null medians retained.'
}
target = Path(__file__).resolve().parents[1] / 'data/sea-level-warming/ipcc-table-9-10.json'
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
print(f'Extracted {sum(map(len, rows.values()))} source records to {target}')
