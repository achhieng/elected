#!/usr/bin/env python3
"""The state legislatures' lower houses on their real district lines (replaces build_states.py's drawn districts).

Boundaries: the Census Bureau's 2022 cartographic boundary files for state legislative districts, lower
chamber (public domain; from github.com/uscensusbureau/citysdk, v2/GeoJSON/500k/2022), and Nebraska's
one chamber from the upper-chamber file. These are the lines used at the 2022 elections; a few states
have redrawn some districts since.
Seats: legis.csv (each chamber's real size and party strength). Where a district elects more than one
member (Arizona, New Jersey, Washington, Idaho, the Dakotas, Maryland, New Hampshire, Vermont) it is
divided into that many parts, one a seat, so every seat has a place on the map.
Lean: each district's two-party vote for President in 2024, estimated from the counties it covers
(src/data/usCounties.json) with local variation inside the big counties, then the line between the
parties is set so the seats split as they really did.
Insets: where a state's districts are too small to read, the cluster is enlarged in a panel beside the
map, named for its biggest town (Natural Earth populated places).

Usage: python3 build_real.py <sldl.json> <nebraska sldu.json> <ne_10m_populated_places_simple.shp>
"""
import json, math, random, re, sys, os
import numpy as np
import shapefile
from shapely.geometry import shape, mapping, Point, Polygon, MultiPoint, box
from shapely.ops import unary_union, voronoi_diagram, polylabel
from shapely.validation import make_valid
from shapely.prepared import prep
from shapely.strtree import STRtree

SLDL, NE_SLDU, PLACES = sys.argv[1:4]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
HERE = os.path.dirname(os.path.abspath(__file__))
ROWS = [l.strip().split(',') for l in open(f'{HERE}/legis.csv') if l.strip()]
FED = json.load(open(f'{ROOT}/src/data/usSeats.json'))
FED_BY_NAME = {s['name']: s for s in FED}
# the states' names: the line that build_states.py carries
NAMES = eval(next(l for l in open(f'{HERE}/build_states.py') if l.startswith('NAMES = ')).split('=', 1)[1])

def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    if hasattr(g, 'geoms'): return [p for x in g.geoms for p in polys(x)]
    return []
def clean(g):
    try:
        g2 = g.buffer(0)
        if not g2.is_empty: return g2
    except Exception:
        pass
    try:
        ps = polys(make_valid(g))
    except Exception:
        ps = []
        for p in polys(g):
            try: ps += polys(p.buffer(0))
            except Exception: pass
    return unary_union(ps).buffer(0) if ps else Polygon()
def word(st, lower):
    if st == 'NE': return 'Legislative District'
    if 'Assembly' in lower and st != 'NJ': return 'Assembly District'
    if st == 'NJ': return 'Legislative District'
    if 'Delegates' in lower: return 'Delegate District'
    return 'House District'
def natural(s):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r'(\d+)', s)]
def fit_frame(geoms):
    allb = unary_union(geoms).bounds
    k = math.cos(math.radians((allb[1] + allb[3]) / 2))
    w = (allb[2] - allb[0]) * k; h = allb[3] - allb[1]
    sc = 1000 / max(w, h)
    return (lambda x, y: ((x - allb[0]) * k * sc, (allb[3] - y) * sc)), round(w * sc), round(h * sc)
def path(g, f, tol, min_area=0.5):
    s = ''
    for p in polys(g):
        for ring in [p.exterior] + list(p.interiors):
            pts = [f(x, y) for x, y in ring.coords]
            if len(pts) < 4: continue
            q = Polygon(pts).simplify(tol)
            if q.is_empty or q.geom_type != 'Polygon' or q.area < min_area: continue
            cs = list(q.exterior.coords)
            x0, y0 = cs[0]; out = f"M{x0:.1f} {y0:.1f}"; px, py = round(x0, 1), round(y0, 1)
            for x, y in cs[1:]:
                x, y = round(x, 1), round(y, 1); dx, dy = round(x - px, 1), round(y - py, 1)
                if dx == 0 and dy == 0: continue
                out += f"l{dx:g} {dy:g}"; px, py = x, y
            s += out + 'z'
    return s
def rnd(o):
    if isinstance(o, float): return round(o, 4)
    if isinstance(o, (list, tuple)): return [rnd(x) for x in o]
    return o
def split(g, m, rng):
    """A district that elects m members, as m parts of about the same size."""
    if m <= 1: return [g]
    minx, miny, maxx, maxy = g.bounds
    pg = prep(g); pts = []; tries = 0
    while len(pts) < max(240, 80 * m) and tries < 200000:
        tries += 1
        x = rng.uniform(minx, maxx); y = rng.uniform(miny, maxy)
        if pg.contains(Point(x, y)): pts.append((x, y))
    P = np.array(pts); C = P[rng.sample(range(len(P)), m)].copy()
    for _ in range(30):
        a = ((P[:, None, :] - C[None, :, :]) ** 2).sum(2).argmin(1)
        for j in range(m):
            if (a == j).any(): C[j] = P[a == j].mean(0)
    cells = voronoi_diagram(MultiPoint([tuple(c) for c in C]), envelope=box(minx - 1, miny - 1, maxx + 1, maxy + 1))
    out = [clean(c.intersection(g)) for c in cells.geoms]
    out = [p for p in out if not p.is_empty]
    while len(out) < m:
        bigp = max(out, key=lambda p: p.area); out.remove(bigp); out += split(bigp, 2, rng)
    out.sort(key=lambda p: (-round(p.centroid.y, 2), p.centroid.x))
    return out[:m]

# ---- sources
feats = json.load(open(SLDL))['features'] + json.load(open(NE_SLDU))['features']
BY_ST = {}
for f in feats:
    p = f['properties']
    if p.get('STUSPS') in NAMES and p.get('STUSPS') != 'DC': BY_ST.setdefault(p['STUSPS'], []).append(f)
counties_ll = {f['properties']['fips']: f for f in json.load(open(f'{ROOT}/geodata/uscounties.json'))['features']}
CNTY = {}
for fips, name, st, votes, d24, d20, d, c in json.load(open(f'{ROOT}/src/data/usCounties.json')):
    if fips in counties_ll: CNTY.setdefault(st, []).append((clean(shape(counties_ll[fips]['geometry'])), votes, d24))
CDS = {}
for f in json.load(open(f'{ROOT}/geodata/us.json'))['features']:
    s = FED_BY_NAME.get(f['properties']['name'])
    if s: CDS.setdefault(s['state'], []).append((clean(shape(f['geometry'])), s))
pr = shapefile.Reader(PLACES, encoding='utf-8'); pf = [x[0] for x in pr.fields[1:]]
TOWNS = [(d['longitude'], d['latitude'], d['pop_max'], d['name'], d['adm1name']) for d in (dict(zip(pf, r)) for r in pr.iterRecords()) if d['adm0_a3'] == 'USA']

seats_out, geo_out, inset_out = {}, {}, {}
os.makedirs(f'{ROOT}/geodata', exist_ok=True)
for row in ROWS:
    st, lower, n, nd, nr, no, upper, ut, ud, ur, uo, term, nxt = row
    n, nd, nr, no = int(n), int(nd), int(nr), int(no)
    rng = random.Random('elected-real-' + st)
    wd = word(st, lower)
    fs = sorted(BY_ST[st], key=lambda f: natural(f['properties']['NAME']))
    fs = [f for f in fs if not re.match(r'^ZZ', f['properties'].get('SLDLST', f['properties'].get('SLDUST', '')))]
    geoms = [clean(shape(f['geometry'])) for f in fs]
    # ---- each district's weight (its share of the state's voters) and its vote in 2024, from its counties
    cg = CNTY.get(st, []); tree = STRtree([c[0] for c in cg]) if cg else None
    hits = {}
    info = []
    for gi, g in enumerate(geoms):
        w = 0.0; dv = 0.0; parts = []
        for ci in (tree.query(g) if tree is not None else []):
            cgeo, votes, d24 = cg[int(ci)]
            a = g.intersection(cgeo).area
            if a <= 0: continue
            share = a / max(1e-12, cgeo.area)
            w += votes * share; dv += votes * share * d24; parts.append((int(ci), votes * share))
            if share > 0.03: hits[int(ci)] = hits.get(int(ci), 0) + 1
        info.append({'w': max(w, 1.0), 'd24': dv / w if w > 0 else 50.0, 'parts': parts})
    for d in info:
        crowd = sum(v for ci, v in d['parts'] if hits.get(ci, 0) >= 4) / max(1.0, sum(v for _, v in d['parts']))
        d['lean0'] = d['d24'] - 50 + rng.gauss(0, 2 + 7 * crowd)
    # ---- members a district
    k = len(geoms)
    names = [f['properties']['NAME'] for f in fs]
    if n == k: mem = [1] * k
    elif n % k == 0: mem = [n // k] * k
    else:
        mem = None
        if st in ('SD', 'ND'):
            trial = [1 if re.search(r'[A-Z]$', nm) else 2 for nm in names]
            if sum(trial) == n: mem = trial
        if mem is None:
            tot = sum(d['w'] for d in info)
            quota = [d['w'] / tot * n for d in info]
            mem = [max(1, int(q)) for q in quota]
            while sum(mem) > n:
                i = max((i for i in range(k) if mem[i] > 1), key=lambda i: mem[i] - quota[i]); mem[i] -= 1
            while sum(mem) < n:
                i = max(range(k), key=lambda i: quota[i] - mem[i]); mem[i] += 1
    # ---- the seats
    def label_of(f):
        p = f['properties']; nm = p['NAME']
        if st == 'MA': return p.get('NAMELSAD') or f'{nm} District'
        if st in ('NH', 'VT'): return re.sub(r'\b0+(\d)', r'\1', re.sub(r'^State House District ', '', nm)) + ' District'
        # the Census names some states' districts in full ("Legislative District 23"): keep the number or letter part
        nm = re.sub(r'^(State )?(House|Assembly|Legislative|Delegate|General Assembly|Representative)? ?(Subdistrict|District)? ?', '', nm).strip() or nm
        return f"{wd} {re.sub(r'^0+(?=[0-9])', '', nm)}"
    cds = CDS.get(st, []); ctree = STRtree([c[0] for c in cds]) if cds else None
    state_enrol = sum(int(c[1]['enrolment']) for c in cds) or 500000
    totw = sum(d['w'] for d in info)
    dists = []
    for gi, g in enumerate(geoms):
        m = mem[gi]
        pieces = split(g, m, rng) if m > 1 else [g]
        rp = g.representative_point()
        fed = None
        if ctree is not None:
            cand = [cds[int(i)] for i in ctree.query(rp) if cds[int(i)][0].contains(rp)]
            fed = (cand[0] if cand else min(cds, key=lambda c: c[0].distance(rp)))[1]
        for j, p in enumerate(pieces):
            dists.append({'g': p, 'label': label_of(fs[gi]) + (f', Seat {j + 1}' if m > 1 else ''), 'lean': info[gi]['lean0'] + (rng.gauss(0, 1.2) if m > 1 else 0), 'fed': fed['id'] if fed else '', 'enrol': int(state_enrol * info[gi]['w'] / totw / m)})
    assert len(dists) == n, (st, len(dists), n)
    # ---- the line between the parties falls where the seats really split
    order = sorted(range(n), key=lambda i: -dists[i]['lean'])
    cut = (dists[order[nd - 1]]['lean'] + dists[order[min(n - 1, nd + no)]]['lean']) / 2 if 0 < nd < n else 0
    for rank, i in enumerate(order):
        d = dists[i]; d['lean'] -= cut
        d['holder'] = 'D' if rank < nd else 'I' if rank < nd + no else 'R'
        if d['holder'] == 'D' and d['lean'] < 0.4: d['lean'] = 0.4 + rng.random()
        if d['holder'] == 'R' and d['lean'] > -0.4: d['lean'] = -0.4 - rng.random()
    # ---- the map
    f, W, H = fit_frame([d['g'] for d in dists])
    tol = 0.42 if n < 150 else 0.32
    px = []
    for d in dists:
        b = d['g'].bounds; x0, y1 = f(b[0], b[1]); x1, y0 = f(b[2], b[3])
        c = d['g'].centroid; cx, cy = f(c.x, c.y)
        area = sum(Polygon([f(x, y) for x, y in p.exterior.coords]).area for p in polys(d['g']))
        px.append({'box': (x0, y0, x1, y1), 'c': (cx, cy), 'area': area})
    # insets: clusters of districts too small to read
    small = [i for i in range(n) if px[i]['area'] < 260]
    parent = {i: i for i in small}
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i
    for a in range(len(small)):
        for b2 in range(a + 1, len(small)):
            i, j = small[a], small[b2]
            if math.hypot(px[i]['c'][0] - px[j]['c'][0], px[i]['c'][1] - px[j]['c'][1]) < 55: parent[find(i)] = find(j)
    groups = {}
    for i in small: groups.setdefault(find(i), []).append(i)
    clusters = sorted([g2 for g2 in groups.values() if len(g2) >= 6], key=lambda g2: -len(g2))[:4]
    # each cluster's frame; a big city inside a wider crowded region gets a closer frame of its own first
    def frame_of(ids, cap=380):
        x0 = min(px[i]['box'][0] for i in ids); y0 = min(px[i]['box'][1] for i in ids); x1 = max(px[i]['box'][2] for i in ids); y1 = max(px[i]['box'][3] for i in ids)
        side = max(x1 - x0, y1 - y0) * 1.1
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        if side > cap:
            side = cap
            cx = float(np.median([px[i]['c'][0] for i in ids])); cy = float(np.median([px[i]['c'][1] for i in ids]))
        return (cx, cy, side)
    frames = []
    for cl in clusters:
        wide = frame_of(cl)
        tiny = [i for i in cl if px[i]['area'] < 45]
        if len(tiny) >= 10:
            tight = frame_of(tiny, 200)
            if tight[2] < 0.55 * wide[2]: frames.append(('tight', tiny))
        frames.append(('wide', cl))
    frames = frames[:4]
    panels = []
    inv_k = math.cos(math.radians((unary_union([d['g'] for d in dists]).bounds[1] + unary_union([d['g'] for d in dists]).bounds[3]) / 2))
    if frames:
        below = W > 1.25 * H
        kk = len(frames)
        S = min(330, ((W if below else H) - 14 * (kk - 1)) / kk)
        while kk > 1 and S < 170:
            kk -= 1; frames = frames[:kk]; S = min(330, ((W if below else H) - 14 * (kk - 1)) / kk)
        S = max(150, S)
        b0 = unary_union([d['g'] for d in dists]).bounds
        sc = 1000 / max((b0[2] - b0[0]) * inv_k, b0[3] - b0[1])
        unf = lambda X, Y: (X / (inv_k * sc) + b0[0], b0[3] - Y / sc)
        for pi, (kind, ids) in enumerate(frames):
            # a panel always enlarges: at least twice for a region, three times for a city's core
            cx, cy, side = frame_of(ids, S / 2 if kind == 'wide' else S / 3)
            fx, fy = cx - side / 2, cy - side / 2
            rx, ry = (pi * (S + 14), H + 26) if below else (W + 26, pi * (S + 14))
            lon0, lat1 = unf(fx, fy); lon1, lat0 = unf(fx + side, fy + side)
            frame_ll = box(lon0, lat0, lon1, lat1)
            z = S / side
            tf = lambda x, y, fx=fx, fy=fy, rx=rx, ry=ry, z=z: (rx + (f(x, y)[0] - fx) * z, ry + (f(x, y)[1] - fy) * z)
            ins = {}
            for i, d in enumerate(dists):
                if not d['g'].intersects(frame_ll): continue
                piece = clean(d['g'].intersection(frame_ll))
                if piece.is_empty or piece.area < d['g'].area * 0.12 and not frame_ll.contains(d['g'].centroid): continue
                pth = path(piece, tf, 0.4, 1.2)
                if not pth: continue
                lp = max(polys(piece), key=lambda p: p.area)
                try: lab = polylabel(lp, (lon1 - lon0) / 400)
                except Exception: lab = lp.representative_point()
                lx, ly = tf(lab.x, lab.y)
                ins[i] = [pth, [round(lx, 1), round(ly, 1)]]
            towns = sorted([t for t in TOWNS if lon0 <= t[0] <= lon1 and lat0 <= t[1] <= lat1 and t[4] == NAMES[st]], key=lambda t: -t[2])
            if not towns:
                mx, my = (lon0 + lon1) / 2, (lat0 + lat1) / 2
                towns = sorted([t for t in TOWNS if abs(t[0] - mx) < 1.2 and abs(t[1] - my) < 1.2 and t[4] == NAMES[st]], key=lambda t: math.hypot(t[0] - mx, t[1] - my))
            nm = towns[0][3] if towns else f'Inset {pi + 1}'
            if any(p['name'] == nm for p in panels): nm = f'Greater {nm}'
            panels.append({'id': f'p{pi + 1}', 'name': nm, 'frame': [round(fx, 1), round(fy, 1), round(side, 1), round(side, 1)], 'rect': [round(rx, 1), round(ry, 1), round(S, 1), round(S, 1)], 'seats': sorted(ins.keys()), 'ins': ins})
        if below: H2, W2 = round(H + 26 + S), max(W, round(len(panels) * (S + 14) - 14))
        else: W2, H2 = round(W + 26 + S), max(H, round(len(panels) * (S + 14) - 14))
    else:
        W2, H2 = W, H
    rows = []; gseats = []; live = []; inset_seats = {}
    for i, d in enumerate(dists):
        rows.append([round(d['lean'], 1), d['holder'], d['fed'], d['enrol'], d['label']])
        lp = max(polys(d['g']), key=lambda p: p.area)
        try: lab = polylabel(lp, 0.0005)
        except Exception: lab = lp.representative_point()
        lx, ly = f(lab.x, lab.y)
        # a district too small to draw at the state's scale (Anchorage's, on a map of all Alaska) keeps a dot
        entry = [path(d['g'], f, tol) or path(d['g'], f, 0.05, 0.02) or f'M{lx - 0.6:.1f} {ly - 0.6:.1f}l1.2 0l0 1.2l-1.2 0z', [round(lx, 1), round(ly, 1)]]
        ins = {p['id']: p['ins'][i] for p in panels if i in p['ins']}
        if ins: inset_seats[str(i)] = ins
        gseats.append(entry)
        live.append({'type': 'Feature', 'properties': {'name': f"{NAMES[st]} {d['label']}", 'st': st}, 'geometry': rnd(mapping(d['g'].simplify(0.0026)))})
    seats_out[st] = {'lower': lower, 'upper': upper, 'word': wd, 'n': n, 'up': [int(ut), int(ud), int(ur), int(uo)], 'term': int(term), 'next': int(nxt), 'rows': rows}
    geo_out[st] = {'w': W2, 'h': H2, 'outline': path(unary_union([d['g'] for d in dists]), f, 0.6), 'seats': gseats}
    if panels: inset_out[st] = {'panels': [{k2: v for k2, v in p.items() if k2 != 'ins'} for p in panels], 'seats': inset_seats}
    json.dump({'type': 'FeatureCollection', 'features': live}, open(f'{ROOT}/geodata/usst-{st}.json', 'w'), separators=(',', ':'))
    print(st, 'districts', k, 'seats', n, 'D', sum(1 for d in dists if d['holder'] == 'D'), 'R', sum(1 for d in dists if d['holder'] == 'R'), 'insets', [(p['name'], len(p['seats'])) for p in panels])
json.dump(seats_out, open(f'{ROOT}/src/data/usStateSeats.json', 'w'), separators=(',', ':'), ensure_ascii=False)
json.dump(geo_out, open(f'{ROOT}/src/data/usStateGeo.json', 'w'), separators=(',', ':'), ensure_ascii=False)
json.dump(inset_out, open(f'{ROOT}/src/data/usStateInsets.json', 'w'), separators=(',', ':'), ensure_ascii=False)
