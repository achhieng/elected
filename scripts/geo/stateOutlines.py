"""The federal map's states as single outlines (each state's seats merged), the backdrop of the
proportional map. Needs the seat->state map dumped from the game (see v111 notes).
Run: python3 scripts/geo/stateOutlines.py /tmp/seatstate.json  -> src/data/fedStates.json"""
import json, re, os, sys
from shapely.geometry import Polygon
from shapely.ops import unary_union

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
SRC = sys.argv[2] if len(sys.argv) > 2 else 'electorates.json'
OUT = sys.argv[3] if len(sys.argv) > 3 else 'fedStates.json'
geo = json.load(open(os.path.join(ROOT, 'src/data', SRC)))
state_of = json.load(open(sys.argv[1]))

def rings(d):
    out, cur, x, y, cmd, nums = [], [], 0.0, 0.0, 'M', []
    for t in re.findall(r'[MmLlZz]|-?\d*\.?\d+(?:e-?\d+)?', d):
        if t.isalpha():
            if t in 'zZ':
                if len(cur) >= 3: out.append(cur)
                cur = []
            cmd = t; continue
        nums.append(float(t))
        if len(nums) < 2: continue
        nx, ny = nums; nums = []
        if cmd in 'Mm':
            if len(cur) >= 3: out.append(cur)
            x, y = (x + nx, y + ny) if cmd == 'm' else (nx, ny)
            cur = [(x, y)]; cmd = 'l' if cmd == 'm' else 'L'
        else:
            x, y = (x + nx, y + ny) if cmd == 'l' else (nx, ny)
            cur.append((x, y))
    if len(cur) >= 3: out.append(cur)
    return out

by = {}
for sid, sg in geo['seats'].items():
    st = state_of.get(sid)
    if not st or st == 'MAORI': continue
    for r in rings(sg['main']):
        p = Polygon(r).buffer(0)
        if not p.is_empty: by.setdefault(st, []).append(p)

def path(geom):
    polys = [geom] if geom.geom_type == 'Polygon' else list(geom.geoms)
    out = []
    for p in polys:
        for ring in [p.exterior, *p.interiors]:
            c = list(ring.coords)
            out.append('M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in c[:-1]) + 'Z')
    return ''.join(out)

res = {}
for st, polys in by.items():
    # merge, closing the hairline gaps between neighbouring seats, then simplify
    u = unary_union([p.buffer(0.6) for p in polys]).buffer(-0.6)
    total = u.area
    if u.geom_type == 'MultiPolygon':
        u = unary_union([g for g in u.geoms if g.area > total * 0.0015])
    u = u.simplify(0.9, preserve_topology=True)
    c = u.representative_point() if st in ('VIC',) else u.centroid
    x0, y0, x1, y1 = u.bounds
    res[st] = {'d': path(u), 'cx': round(u.centroid.x, 1), 'cy': round(u.centroid.y, 1), 'box': [round(x0, 1), round(y0, 1), round(x1, 1), round(y1, 1)]}
    print(st, len(res[st]['d']))
json.dump(res, open(os.path.join(ROOT, 'src/data', OUT), 'w'), separators=(',', ':'))
