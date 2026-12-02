import json, math, re, sys
import numpy as np
src = open('/home/claude/tools/boothgeo.py').read()
ns = {}
exec("import math, re\n" + src[src.index('def path_rings'):src.index('def fit(')], ns)
ROOT = '/home/claude/hung-parliament'
bg = json.load(open(ROOT + '/src/data/boothGeo.json'))
GEOF = {'federal': 'electorates.json', 'nsw': 'nswGeo.json', 'vic': 'vicGeo.json', 'qld': 'qldGeo.json', 'wa': 'waGeo.json', 'sa': 'saGeo.json', 'nt': 'ntGeo.json'}
def feats(lon, lat, deg):
    Y = np.degrees(np.log(np.tan(np.pi / 4 + np.radians(lat) / 2)))
    cols = [np.ones_like(lon), lon, Y]
    if deg >= 2: cols += [lon * lon, lon * Y, Y * Y]
    if deg >= 3: cols += [lon ** 3, lon * lon * Y, lon * Y * Y, Y ** 3]
    return np.stack(cols, 1)
def inside(x, y, rings):
    c = False
    for r in rings:
        for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1]):
            if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0 + 1e-12) + x0: c = not c
    return c
def nearest(x, y, rings):
    best = (1e18, x, y)
    for r in rings:
        for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1]):
            dx, dy = x1 - x0, y1 - y0; L = dx * dx + dy * dy
            t = 0 if L == 0 else max(0, min(1, ((x - x0) * dx + (y - y0) * dy) / L))
            px, py = x0 + t * dx, y0 + t * dy; d = (px - x) ** 2 + (py - y) ** 2
            if d < best[0]: best = (d, px, py)
    return best[1], best[2]
for j, gf in GEOF.items():
    geo = json.load(open(ROOT + '/src/data/' + gf))
    for pan, f in list(bg[j]['fit'].items()):
        rows = []
        for sid, cs in bg[j]['places'].items():
            sg = geo['seats'].get(sid)
            if not sg: continue
            d = sg['main'] if pan == 'main' else sg['insets'].get(pan)
            if not d: continue
            rings = ns['path_rings'](d); c = ns['centroid'](d)
            if not c: continue
            for p, (lon, lat) in cs.items(): rows.append((lon, lat, rings, c))
        if len(rows) < 12: continue
        lon = np.array([r[0] for r in rows]); lat = np.array([r[1] for r in rows])
        deg = 3 if len(rows) > 300 else 2 if len(rows) > 40 else 1
        F0 = feats(lon, lat, 2 if f['q'] else 1)
        X = F0 @ np.array(f['x']); Yv = F0 @ np.array(f['y'])
        F = feats(lon, lat, deg)
        def score(X, Yv): return sum(inside(X[i], Yv[i], rows[i][2]) for i in range(len(rows)))
        best = (score(X, Yv), None, None, X, Yv)
        for it in range(14):
            tx = X.copy(); ty = Yv.copy()
            for i, (lo, la, rings, c) in enumerate(rows):
                if not inside(X[i], Yv[i], rings):
                    nx, ny = nearest(X[i], Yv[i], rings)
                    tx[i] = nx + (c[0] - nx) * 0.25; ty[i] = ny + (c[1] - ny) * 0.25
            cx, *_ = np.linalg.lstsq(F, tx, rcond=None); cy, *_ = np.linalg.lstsq(F, ty, rcond=None)
            X = F @ cx; Yv = F @ cy
            sc = score(X, Yv)
            if sc > best[0]: best = (sc, cx, cy, X, Yv)
        if best[1] is not None:
            bg[j]['fit'][pan] = {'d': deg, 'x': [float(round(v, 9)) for v in best[1]], 'y': [float(round(v, 9)) for v in best[2]]}
        else:
            bg[j]['fit'][pan] = {'d': 2 if f['q'] else 1, 'x': f['x'], 'y': f['y']}
        print(j, pan, f"{best[0]}/{len(rows)} {round(100*best[0]/len(rows))}%", 'deg', bg[j]['fit'][pan]['d'], file=sys.stderr)
    for pan, f in bg[j]['fit'].items():
        if 'q' in f: bg[j]['fit'][pan] = {'d': 2 if f['q'] else 1, 'x': f['x'], 'y': f['y']}
for j in ('tas', 'act'):
    bg.pop(j, None)
json.dump(bg, open(ROOT + '/src/data/boothGeo.json', 'w'), separators=(',', ':'))
