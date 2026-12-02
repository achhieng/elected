import json, math, sys
import numpy as np
src = open('/home/claude/tools/boothgeo.py').read(); ns = {}
exec("import math, re\n" + src[src.index('def path_rings'):src.index('def fit(')], ns)
exec(open('/home/claude/tools/viamain.py').read().split("for j, gf in GEOF.items():")[0].split("ROOT = ")[0])
R = open('/home/claude/tools/viamain.py').read()
exec(R[R.index('def feats'):R.index('for j, gf')])
rsrc = open('/home/claude/tools/refine.py').read()
exec(rsrc[rsrc.index('def nearest'):rsrc.index('for j, gf')])
ROOT = '/home/claude/hung-parliament'
bg = json.load(open(ROOT + '/src/data/boothGeo.json'))
GEOF = {'federal': 'electorates.json', 'nsw': 'nswGeo.json', 'vic': 'vicGeo.json', 'qld': 'qldGeo.json', 'wa': 'waGeo.json', 'sa': 'saGeo.json', 'nt': 'ntGeo.json'}
def F(lon, lat, deg): return np.array([feats(a, b, deg) for a, b in zip(lon, lat)])
for j, gf in GEOF.items():
    geo = json.load(open(ROOT + '/src/data/' + gf)); fits = bg[j]['fit']
    for pan in ['main'] + [p['id'] for p in geo['panels']]:
        f = fits.get(pan)
        if not f: continue
        rows = []
        for sid, cs in bg[j]['places'].items():
            sg = geo['seats'].get(sid)
            if not sg: continue
            d = sg['main'] if pan == 'main' else sg['insets'].get(pan)
            if not d: continue
            rings = ns['path_rings'](d); c = ns['centroid'](d)
            if c: rows += [(lon, lat, rings, c) for _, (lon, lat) in cs.items()]
        if len(rows) < 8: continue
        def cur(lon, lat):
            if f.get('via'):
                x, y = ap(fits['main'], lon, lat); fx, fy, fw, fh = f['frame']; rx, ry, rw, rh = f['rect']
                return rx + (x - fx) * rw / fw, ry + (y - fy) * rh / fh
            return ap(f, lon, lat)
        P = np.array([cur(r[0], r[1]) for r in rows]); X, Y = P[:, 0], P[:, 1]
        sc0 = sum(inside(X[i], Y[i], rows[i][2]) for i in range(len(rows)))
        deg = 2 if len(rows) >= 60 else 1
        A = F([r[0] for r in rows], [r[1] for r in rows], deg)
        best = (sc0, None)
        for it in range(16):
            tx, ty = X.copy(), Y.copy()
            for i, (_, _, rings, c) in enumerate(rows):
                if not inside(X[i], Y[i], rings):
                    nx, ny = nearest(X[i], Y[i], rings); tx[i] = nx + (c[0] - nx) * 0.2; ty[i] = ny + (c[1] - ny) * 0.2
            cx, *_ = np.linalg.lstsq(A, tx, rcond=None); cy, *_ = np.linalg.lstsq(A, ty, rcond=None)
            X, Y = A @ cx, A @ cy
            sc = sum(inside(X[i], Y[i], rows[i][2]) for i in range(len(rows)))
            if sc > best[0]: best = (sc, {'d': deg, 'x': [float(v) for v in cx], 'y': [float(v) for v in cy]})
        if best[1]: fits[pan] = best[1]
        print(j, pan, f'{sc0} -> {best[0]} of {len(rows)} ({round(100*best[0]/len(rows))}%)', file=sys.stderr)
json.dump(bg, open(ROOT + '/src/data/boothGeo.json', 'w'), separators=(',', ':'))
