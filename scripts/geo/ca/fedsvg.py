# The House of Commons map from the uploaded 2025 federal results map (Wikimedia Commons, 2023
# Representation Order): every riding is drawn once, either on the main map or in a city inset; the
# insets' locator boxes give each city riding its place on the main map too.
import json, re, math
from svgelements import SVG, Path, Line, Move, Close
from shapely.geometry import Polygon, MultiPolygon
from shapely.validation import make_valid
from shapely.ops import polylabel, unary_union
from geo_build import path_of, clean
svg = SVG.parse('src/85236148-Canada_Election_2025_Results_Map.svg', reify=True)
LK='{http://www.inkscape.org/namespaces/inkscape}label'
def lab(e): return e.values.get(LK) or ''
def anc(e):
    out = []; p = e.parent if hasattr(e, 'parent') else None
    return out
def polys(e, step=4):
    rings = []; cur = []
    for seg in e:
        if isinstance(seg, Move):
            if len(cur) > 2: rings.append(cur)
            cur = [(seg.end.x, seg.end.y)]
        elif isinstance(seg, Close):
            if len(cur) > 2: rings.append(cur)
            cur = []
        elif isinstance(seg, Line):
            cur.append((seg.end.x, seg.end.y))
        else:
            for k in range(1, step + 1):
                p = seg.point(k / step); cur.append((p.x, p.y))
    if len(cur) > 2: rings.append(cur)
    g = None
    for r in rings:
        p = make_valid(Polygon(r)).buffer(0)
        g = p if g is None else g.symmetric_difference(p)
    return g
ridings = {}; frames = {}; markers = {}
def walk(g, layer):
    for e in g:
        l = lab(e)
        if isinstance(e, Path):
            if layer == '2023 Representation Order' and l:
                if l in ridings:
                    # the map labels two ridings Bécancour—Nicolet—Saurel—Alnôbak: the eastern one is Bellechasse—Les Etchemins—Lévis
                    a, b = ridings[l], e
                    ea = 'Bellechasse--Les Etchemins--Lévis'
                    if a.bbox()[2] > b.bbox()[2]: ridings[ea], ridings[l] = a, b
                    else: ridings[ea] = b
                else:
                    ridings[l] = e
            elif layer == 'Insets' and l.endswith(' Frame'):
                frames[l[:-6]] = e
            elif layer == 'Insets' and l and 'Title' not in l and 'fill-opacity:0.25' in (e.values.get('style') or ''):
                markers.setdefault(l, []).append(e)
        elif hasattr(e, '__iter__'):
            walk(e, layer)
for top in svg:
    if hasattr(top, 'values') and top.values.get('id') in ('layer3', 'layer1'):
        walk(top, lab(top))

print(len(ridings), sorted(frames), {k: len(v) for k, v in markers.items()})

import numpy as np
from shapely.geometry import box, Point
from shapely import affinity
geom = {n: polys(e) for n, e in ridings.items()}
fr = {k: e.bbox() for k, e in frames.items()}
fr = {k: [float(v) for v in b] for k, b in fr.items()}
def quad(e):
    g = polys(e, 1)
    g = max(g.geoms, key=lambda p: p.area) if hasattr(g, 'geoms') else g
    c = list(g.exterior.coords)[:-1]
    # the four corners: the hull's points furthest along the diagonals
    pts = np.array(c)
    tl = pts[np.argmin(pts[:, 0] + pts[:, 1])]; br = pts[np.argmax(pts[:, 0] + pts[:, 1])]
    tr = pts[np.argmax(pts[:, 0] - pts[:, 1])]; bl = pts[np.argmin(pts[:, 0] - pts[:, 1])]
    return [tuple(tl), tuple(tr), tuple(br), tuple(bl)]
mk = {k: quad(v[0]) for k, v in markers.items()}
def affine_from(rect, q):
    x0, y0, x1, y1 = rect
    src = np.array([[x0, y0, 1], [x1, y0, 1], [x1, y1, 1], [x0, y1, 1]])
    dst = np.array(q)
    A, *_ = np.linalg.lstsq(src, dst, rcond=None)
    # shapely affine: [a, b, d, e, xoff, yoff]  x' = a x + b y + xoff
    return [A[0, 0], A[1, 0], A[0, 1], A[1, 1], A[2, 0], A[2, 1]]
inside = lambda b, r: b[0] >= r[0] - 1 and b[1] >= r[1] - 1 and b[2] <= r[2] + 1 and b[3] <= r[3] + 1
# which inset each locator box sits in (Toronto's is inside the Golden Horseshoe's; Montréal's inside Southern Québec's)
parent = {}
for k, q in mk.items():
    qb = [min(p[0] for p in q), min(p[1] for p in q), max(p[0] for p in q), max(p[1] for p in q)]
    parent[k] = next((o for o, r in fr.items() if o != k and inside(qb, r)), None)
def to_main(k, g):
    while k:
        g = affinity.affine_transform(g, affine_from(fr[k], mk[k]))
        k = parent[k]
    return g
def parts(g):
    return list(g.geoms) if hasattr(g, 'geoms') else [g]
bysize = sorted(fr.items(), key=lambda kv: (kv[1][2] - kv[1][0]) * (kv[1][3] - kv[1][1]))
def label(g):
    big = max(g.geoms, key=lambda p: p.area) if hasattr(g, 'geoms') else g
    try: pt = polylabel(big, max(0.05, math.sqrt(big.area) / 60))
    except Exception: pt = big.representative_point()
    return [round(pt.x, 1), round(pt.y, 1)]
slug = lambda k: re.sub(r'[^a-z]+', '', k.lower())[:6]
pid = {k: slug(k) for k in fr}
def merge(ps):
    ps = [p for p in ps if p.area > 0.01]
    return None if not ps else (MultiPolygon(ps) if len(ps) > 1 else ps[0])
seats = {}; counts = {}
for n, g in geom.items():
    pieces = {}
    for p in parts(g):
        if p.geom_type != 'Polygon': continue
        k = next((k for k, r in bysize if inside(p.bounds, r)), None)
        pieces.setdefault(k, []).append(p)
    s = {'main': '', 'insets': {}, 'label': {}}
    for k, ps in pieces.items():
        gg = merge(ps)
        if gg is None: continue
        if k is None:
            s['main'] = path_of(gg.simplify(0.25)); s['label']['main'] = label(gg)
        else:
            s['insets'][pid[k]] = path_of(gg.simplify(0.2)); s['label'][pid[k]] = label(gg)
            counts[k] = counts.get(k, 0) + 1
    if not s['main']:
        # a city riding: its place on the main map, from the deepest inset it is drawn in
        k = min((k for k in pieces if k), key=lambda k: (fr[k][2] - fr[k][0]) * (fr[k][3] - fr[k][1]))
        m = to_main(k, merge(pieces[k]))
        s['main'] = path_of(m.simplify(0.05), 2); s['label']['main'] = label(m)
    seats[n] = s
print(counts, sum(1 for s in seats.values() if not s['insets']), 'only on the main map')
panels = []
for k, r in fr.items():
    q = mk[k]; qm = to_main(parent[k], Polygon(q)) if parent[k] else Polygon(q)
    b = qm.bounds
    panels.append({'id': pid[k], 'name': {'NCR': 'Ottawa–Gatineau', 'S. Québec': 'Southern Québec', 'Québec': 'Québec City'}.get(k, k), 'frame': [round(b[0], 1), round(b[1], 1), round(b[2] - b[0], 1), round(b[3] - b[1], 1)],
                   'rect': [round(r[0], 1), round(r[1], 1), round(r[2] - r[0], 1), round(r[3] - r[1], 1)], 'seats': sorted(n for n, s in seats.items() if pid[k] in s['insets'])})
json.dump({'width': 2550, 'height': 1900, 'panels': panels, 'seats': seats}, open('out/geo-ca-svg.json', 'w'), separators=(',', ':'))
print(len(seats), 'seats', len(panels), 'panels')
