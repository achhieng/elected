# The local-election maps: Norway's 357 municipalities (2023, coloured by the largest party) and
# Denmark's 98 municipalities (2025, coloured by the mayor's party), from the Wikimedia Commons maps.
#   python3 local_build.py   (reads the SVGs in SRC; writes src/data/nordic/localGeo.json)
import json, os, sys
from svgelements import SVG, Path, Group
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import polys, to_d, SRC, OUT, LK
from shapely.affinity import affine_transform

NO_COL = {}
for c in ['#f07587', '#f5a3af', '#eb475f', '#e71837', '#b8142c']: NO_COL[c] = 'ALP'
for c in ['#99ddff', '#66ccff', '#33bbff', '#00aaff']: NO_COL[c] = 'HOY'
for c in ['#1ae57f', '#00cc65', '#33ff99', '#00994c']: NO_COL[c] = 'SP'
for c in ['#8c9af3', '#6c7fef', '#475deb']: NO_COL[c] = 'LIB'
for c in ['#f5dea3', '#f0cd75']: NO_COL[c] = 'KRF'
for c in ['#edabe1', '#dc56c3', '#e481d2']: NO_COL[c] = 'SV'
for c in ['#aaeedb']: NO_COL[c] = 'VENS'
DK_COL = {'#99b8ff': 'LIB', '#004fff': 'LIB', '#f7a5a1': 'ALP', '#ed1a12': 'ALP', '#b3e5b9': 'KF', '#40bf52': 'KF', '#ff006e': 'GRN', '#ff99c5': 'GRN', '#b2e1e6': 'LA', '#3fb3c0': 'LA', '#e5e1b3': 'DF', '#dbb6e2': 'DD'}

def read(f, layer, cmap, width):
    svg = SVG.parse(f, reify=True)
    items = []
    def walk(g, lay, depth=0):
        for e in g:
            if isinstance(e, Group):
                walk(e, (e.values.get(LK) or lay) if depth == 0 else lay, depth + 1)
            elif isinstance(e, Path) and lay == layer:
                items.append((e.values.get(LK) or '', str(e.fill).lower(), polys(e)))
    walk(svg, '')
    minx = min(g.bounds[0] for _, _, g in items); miny = min(g.bounds[1] for _, _, g in items)
    maxx = max(g.bounds[2] for _, _, g in items); maxy = max(g.bounds[3] for _, _, g in items)
    k = width / (maxx - minx)
    out = []
    for n, fill, g in items:
        g = affine_transform(g, [k, 0, 0, k, -minx * k, -miny * k])
        d = to_d(g, 0.6)
        if not d: continue
        c = g.representative_point()
        out.append({'n': n if n not in ('Kommunegrænser',) else '', 'd': d, 'w': cmap.get(fill, 'OTH'), 'c': [round(c.x, 1), round(c.y, 1)]})
    return {'width': round(width, 1), 'height': round((maxy - miny) * k, 1), 'munis': out}

data = {
    'no': read(f'{SRC}/063f9bd4-2023_Norwegian_local_elections.svg', 'Kommuner', NO_COL, 620),
    'dk': read(f'{SRC}/a1e37135-Danmark_kommunalvalg_2025_-_Borgmestre.svg', 'Kommunegrænser', DK_COL, 620),
}
json.dump(data, open(f'{OUT}/localGeo.json', 'w'), ensure_ascii=False, separators=(',', ':'))
for k, v in data.items():
    from collections import Counter
    print(k, len(v['munis']), v['width'], v['height'], Counter(m['w'] for m in v['munis']).most_common())
print(os.path.getsize(f'{OUT}/localGeo.json'))
