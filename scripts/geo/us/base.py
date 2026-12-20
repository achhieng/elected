#!/usr/bin/env python3
"""The blank-canvas base layers for the American maps: highways and cities in the game map's own space.

The game's map of the United States is an Albers equal-area map (the lower 48), with Alaska and Hawaii on
conic projections of their own, placed lower left. This script recovers that placement from the counties
(geodata/uscounties.json holds them in longitude and latitude, src/data/usCounties.json on the game map),
checks how exactly the two agree, and then draws Natural Earth's highways and towns into the same space.

Sources (public domain): Natural Earth 1:10m ne_10m_roads_north_america and ne_10m_populated_places_simple.
Usage: python3 scripts/geo/us/base.py <natural earth 10m_cultural dir>
Writes src/data/usBase.json and prints the fit (pixels on the 1900-wide map).
"""
import json, math, re, sys
import numpy as np
import shapefile
from shapely.geometry import LineString

NE = sys.argv[1]
ROOT = __file__.rsplit('/scripts/', 1)[0]
D2R = math.pi / 180

def conic(lam0, p1, p2):
    n = (math.sin(p1 * D2R) + math.sin(p2 * D2R)) / 2
    C = math.cos(p1 * D2R) ** 2 + 2 * n * math.sin(p1 * D2R)
    def f(lon, lat):
        rho = math.sqrt(max(0, C - 2 * n * math.sin(lat * D2R))) / n
        th = n * (lon - lam0) * D2R
        return rho * math.sin(th), -rho * math.cos(th)
    return f
PROJ = {'L48': conic(-96, 29.5, 45.5), 'AK': conic(-154, 55, 65), 'HI': conic(-157, 8, 18)}
region = lambda st: 'AK' if st == 'AK' else 'HI' if st == 'HI' else 'L48'

# ---- the counties, both ways
ll = {f['properties']['fips']: f for f in json.load(open(f'{ROOT}/geodata/uscounties.json'))['features']}
game = json.load(open(f'{ROOT}/src/data/usCounties.json'))
def rings(geom):
    polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
    for poly in polys:
        for ring in poly:
            yield ring
def bbox_mid(pts):
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    return (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, max(xs) - min(xs), max(ys) - min(ys)
pairs = {'L48': [], 'AK': [], 'HI': []}
for fips, name, st, votes, d24, d20, d, c in game:
    f = ll.get(fips)
    if not f: continue
    nums = [float(x) for x in re.findall(r'-?\d+\.?\d*', d)]
    gpts = list(zip(nums[0::2], nums[1::2]))
    reg = region(st)
    ppts = []
    for ring in rings(f['geometry']):
        for lon, lat in ring:
            if reg == 'AK' and lon > 0: lon -= 360  # the Aleutians across the date line
            ppts.append(PROJ[reg](lon, lat))
    pairs[reg].append((bbox_mid(ppts), bbox_mid(gpts), fips))
FIT = {}
report = {}
for reg, ps in pairs.items():
    A = np.array([[p[0][0], p[0][1], 1] for p in ps]); U = np.array([p[1][0] for p in ps]); V = np.array([p[1][1] for p in ps])
    # drop the few counties whose drawn shape was simplified apart, then fit again
    for _ in range(2):
        a, *_r = np.linalg.lstsq(A, U, rcond=None); b, *_r = np.linalg.lstsq(A, V, rcond=None)
        err = np.hypot(A @ a - U, A @ b - V)
        keep = err <= max(1.5, np.percentile(err, 97))
        A, U, V = A[keep], U[keep], V[keep]
    a, *_r = np.linalg.lstsq(A, U, rcond=None); b, *_r = np.linalg.lstsq(A, V, rcond=None)
    FIT[reg] = (a, b)
    A0 = np.array([[p[0][0], p[0][1], 1] for p in ps]); U0 = np.array([p[1][0] for p in ps]); V0 = np.array([p[1][1] for p in ps])
    e = np.hypot(A0 @ a - U0, A0 @ b - V0)
    report[reg] = dict(counties=len(ps), mean=round(float(e.mean()), 3), p95=round(float(np.percentile(e, 95)), 3), max=round(float(e.max()), 2), worst=ps[int(e.argmax())][2])
print(json.dumps(report))
def fwd(reg, lon, lat):
    if reg == 'AK' and lon > 0: lon -= 360
    x, y = PROJ[reg](lon, lat); a, b = FIT[reg]
    return a[0] * x + a[1] * y + a[2], b[0] * x + b[1] * y + b[2]

# ---- highways
NAMES = json.load(open(f'{ROOT}/geodata/usstates.json'))
r = shapefile.Reader(f'{NE}/ne_10m_roads_north_america.shp', encoding='latin-1')
fx = {f[0]: i for i, f in enumerate(r.fields[1:])}
major, minor = [], []
for sr in r.iterShapeRecords():
    rec = sr.record
    if rec[fx['country']] != 'United States': continue
    cls, typ, state = rec[fx['class']], rec[fx['type']], rec[fx['state']]
    tier = 1 if cls == 'Interstate' else 2 if (typ in ('Freeway', 'Primary') and cls in ('Federal', 'State')) else 0
    if not tier: continue
    reg = 'AK' if state == 'Alaska' else 'HI' if state == 'Hawaii' else 'L48'
    pts = sr.shape.points; parts = list(sr.shape.parts) + [len(pts)]
    for i in range(len(parts) - 1):
        seg = [fwd(reg, lon, lat) for lon, lat in pts[parts[i]:parts[i + 1]]]
        if len(seg) < 2: continue
        ls = LineString(seg).simplify(0.55 if tier == 1 else 0.8)
        if ls.length < (1.2 if tier == 1 else 4): continue
        (major if tier == 1 else minor).append('M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in ls.coords))

# ---- towns: the biggest in each state, kept apart so their names do not collide
p = shapefile.Reader(f'{NE}/ne_10m_populated_places_simple.shp', encoding='utf-8')
pf = [x[0] for x in p.fields[1:]]
CODE = {}
for f in NAMES['features']:
    pr = f['properties']
    nm = pr.get('name') or pr.get('NAME'); cd = pr.get('st') or pr.get('code') or pr.get('STUSPS') or pr.get('postal')
    if nm and cd: CODE[nm] = cd
if len(CODE) < 50:
    CODE = {v: k for k, v in json.load(open(f'{ROOT}/scripts/geo/us/state_names.json')).items()}
by = {}
for rec in p.iterRecords():
    d = dict(zip(pf, rec))
    if d['adm0_a3'] != 'USA': continue
    st = CODE.get(d['adm1name']) or ('DC' if d['adm1name'] == 'District of Columbia' else None)
    if not st: continue
    by.setdefault(st, []).append(d)
cities = []
for st, lst in sorted(by.items()):
    lst.sort(key=lambda d: -d['pop_max'])
    kept = []
    for d in lst:
        x, y = fwd(region(st), d['longitude'], d['latitude'])
        if any(math.hypot(x - k[0], y - k[1]) < 9 for k in kept): continue
        kept.append((x, y))
        cities.append([d['name'], st, round(x, 1), round(y, 1), int(d['pop_max'])])
        if len(kept) >= 14: break
out = {'major': ''.join(major), 'minor': ''.join(minor), 'cities': cities, 'fit': report}
json.dump(out, open(f'{ROOT}/src/data/usBase.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('major', len(major), len(out['major']), 'minor', len(minor), len(out['minor']), 'cities', len(cities))
