# The state legislatures' districts for the US State scenario. Real seat counts and the parties'
# real strength in January 2025 (legis.csv); the districts themselves are drawn here: each state's
# House districts are spread evenly over its congressional districts (each CD holds the same number
# of people), each CD is divided by a k-means Voronoi partition of its land, and each district's
# lean starts from its CD's Cook PVI with local variation, then the line between the parties is set
# so the seats split as they really did.
import json, pickle, math, random
import numpy as np
from shapely.geometry import Point, Polygon, MultiPolygon, mapping, box
from shapely.ops import unary_union, voronoi_diagram
from shapely.validation import make_valid
from shapely.prepared import prep

G = pickle.load(open('../dist_geom_fixed.pkl', 'rb'))
SEATS = {s['id']: s for s in json.load(open('/home/claude/hung-parliament/src/data/usSeats.json'))}
ROWS = [l.strip().split(',') for l in open('legis.csv') if l.strip()]
NAMES = {'AL':'Alabama','AK':'Alaska','AZ':'Arizona','AR':'Arkansas','CA':'California','CO':'Colorado','CT':'Connecticut','DE':'Delaware','FL':'Florida','GA':'Georgia','HI':'Hawaii','ID':'Idaho','IL':'Illinois','IN':'Indiana','IA':'Iowa','KS':'Kansas','KY':'Kentucky','LA':'Louisiana','ME':'Maine','MD':'Maryland','MA':'Massachusetts','MI':'Michigan','MN':'Minnesota','MS':'Mississippi','MO':'Missouri','MT':'Montana','NE':'Nebraska','NV':'Nevada','NH':'New Hampshire','NJ':'New Jersey','NM':'New Mexico','NY':'New York','NC':'North Carolina','ND':'North Dakota','OH':'Ohio','OK':'Oklahoma','OR':'Oregon','PA':'Pennsylvania','RI':'Rhode Island','SC':'South Carolina','SD':'South Dakota','TN':'Tennessee','TX':'Texas','UT':'Utah','VT':'Vermont','VA':'Virginia','WA':'Washington','WV':'West Virginia','WI':'Wisconsin','WY':'Wyoming'}

def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    if hasattr(g, 'geoms'): return [p for x in g.geoms for p in polys(x)]
    return []

def word(st, lower):
    if st == 'NE': return 'Legislative District'
    if 'Assembly' in lower and st != 'NJ': return 'Assembly District'
    if st == 'NJ': return 'Legislative District'
    if 'Delegates' in lower: return 'Delegate District'
    return 'House District'

def split(g, m, rng):
    """Divide a polygon into m pieces of roughly equal area."""
    if m <= 1: return [g]
    minx, miny, maxx, maxy = g.bounds
    pg = prep(g)
    pts = []
    tries = 0
    while len(pts) < max(400, m * 40) and tries < 200000:
        tries += 1
        x = rng.uniform(minx, maxx); y = rng.uniform(miny, maxy)
        if pg.contains(Point(x, y)): pts.append((x, y))
    P = np.array(pts)
    c = P[rng.sample(range(len(P)), m)]
    for _ in range(25):
        d = ((P[:, None, :] - c[None, :, :]) ** 2).sum(-1)
        a = d.argmin(1)
        for k in range(m):
            q = P[a == k]
            if len(q): c[k] = q.mean(0)
    from shapely.geometry import MultiPoint
    vd = voronoi_diagram(MultiPoint([tuple(x) for x in c]), envelope=box(minx - 1, miny - 1, maxx + 1, maxy + 1))
    cells = list(vd.geoms)
    out = []
    for k in range(m):
        cell = next((v for v in cells if v.contains(Point(*c[k]))), None)
        piece = make_valid(cell.intersection(g)).buffer(0) if cell is not None else None
        if piece is not None and not piece.is_empty: out.append(piece)
    return out

def fit_frame(geoms):
    allb = unary_union(geoms).bounds
    lat0 = (allb[1] + allb[3]) / 2
    k = math.cos(math.radians(lat0))
    w = (allb[2] - allb[0]) * k
    h = allb[3] - allb[1]
    sc = 1000 / max(w, h)
    W = round(w * sc); H = round(h * sc)
    return lambda x, y: ((x - allb[0]) * k * sc, (allb[3] - y) * sc), W, H

def path(g, f, tol):
    s = ''
    for p in polys(g):
        for ring in [p.exterior] + list(p.interiors):
            pts = [f(x, y) for x, y in ring.coords]
            if len(pts) < 3: continue
            q = Polygon(pts).simplify(tol)
            if q.is_empty or q.area < 0.6: continue
            cs = list(q.exterior.coords)
            x0, y0 = cs[0]; out = f"M{x0:.1f} {y0:.1f}"; px, py = round(x0, 1), round(y0, 1)
            for x, y in cs[1:]:
                x, y = round(x, 1), round(y, 1); dx, dy = round(x - px, 1), round(y - py, 1)
                if dx == 0 and dy == 0: continue
                out += f"l{dx:g} {dy:g}"; px, py = x, y
            s += out + 'z'
    return s

def rnd(o):
    if isinstance(o, float): return round(o, 3)
    if isinstance(o, (list, tuple)): return [rnd(x) for x in o]
    return o

seats_out = {}
geo_out = {}
feats = []
for row in ROWS:
    st, lower, n, nd, nr, no, upper, ut, ud, ur, uo, term, nxt = row
    n, nd, nr, no = int(n), int(nd), int(nr), int(no)
    rng = random.Random('elected-' + st)
    cds = sorted([k for k in G if k.startswith(st + '-')], key=lambda k: int(k.split('-')[1]))
    k = len(cds)
    base = n // k
    extra = rng.sample(range(k), n - base * k)
    dists = []
    for i, cd in enumerate(cds):
        m = base + (1 if i in extra else 0)
        g = G[cd]
        # the largest piece carries the subdivision; islands stay with the nearest piece
        pieces = split(make_valid(g).buffer(0), m, rng)
        while len(pieces) < m:
            big = max(pieces, key=lambda p: p.area); pieces.remove(big); pieces += split(big, 2, rng)
        sid = cd.lower()
        info = SEATS[sid]
        for p in pieces[:m]:
            dists.append({'g': p, 'fed': sid, 'pvi': info.get('pvi', 0), 'cls': info['cls'], 'enrol': info['enrolment'] / m, 'area': info['area']})
    # each district's lean: its CD's, with local variation (more in the big cities' CDs)
    for d in dists:
        d['lean'] = d['pvi'] + rng.gauss(0, 7 if d['cls'] in ('inner', 'outer') else 5)
    order = sorted(range(len(dists)), key=lambda i: -dists[i]['lean'])
    # the line between the parties falls where the seats really split
    if nd > 0 and nd < len(dists):
        cut = (dists[order[nd - 1]]['lean'] + dists[order[min(len(order) - 1, nd + no)]]['lean']) / 2
    else:
        cut = 0
    for rank, i in enumerate(order):
        d = dists[i]
        d['lean'] -= cut
        d['holder'] = 'ALP' if rank < nd else 'IND' if rank < nd + no else 'LIB'
        # a seat must lean to its holder
        if d['holder'] == 'ALP' and d['lean'] < 0.4: d['lean'] = 0.4 + rng.random()
        if d['holder'] == 'LIB' and d['lean'] > -0.4: d['lean'] = -0.4 - rng.random()
    # numbering: north to south in bands, west to east
    for d in dists:
        c = d['g'].representative_point(); d['cx'], d['cy'] = c.x, c.y
    band = (max(d['cy'] for d in dists) - min(d['cy'] for d in dists)) / max(1, round(math.sqrt(len(dists)))) or 1
    top = max(d['cy'] for d in dists)
    dists.sort(key=lambda d: (int((top - d['cy']) / band), d['cx'] if int((top - d['cy']) / band) % 2 == 0 else -d['cx']))
    f, W, H = fit_frame([d['g'] for d in dists])
    tol = 0.35 if len(dists) < 150 else 0.25
    rows = []
    gseats = []
    wd = word(st, lower)
    for i, d in enumerate(dists):
        num = i + 1
        rows.append([round(d['lean'], 1), {'ALP': 'D', 'LIB': 'R', 'IND': 'I'}[d['holder']], d['fed'], int(d['enrol'])])
        lp = max(polys(d['g']), key=lambda p: p.area)
        from shapely.ops import polylabel
        try: lab = polylabel(lp, 0.0005)
        except Exception: lab = lp.representative_point()
        lx, ly = f(lab.x, lab.y)
        gseats.append([path(d['g'], f, tol), [round(lx, 1), round(ly, 1)]])
        feats.append({'type': 'Feature', 'properties': {'name': f"{NAMES[st]} {wd} {num}", 'st': st}, 'geometry': rnd(mapping(d['g'].simplify(0.002)))})
    outline = unary_union([d['g'] for d in dists])
    seats_out[st] = {'lower': lower, 'upper': upper, 'word': wd, 'n': n, 'up': [int(ut), int(ud), int(ur), int(uo)], 'term': int(term), 'next': int(nxt), 'rows': rows}
    geo_out[st] = {'w': W, 'h': H, 'outline': path(outline, f, 0.6), 'seats': gseats}
    print(st, len(dists), 'D', sum(1 for d in dists if d['holder'] == 'ALP'), 'R', sum(1 for d in dists if d['holder'] == 'LIB'))
json.dump(seats_out, open('/home/claude/hung-parliament/src/data/usStateSeats.json', 'w'), separators=(',', ':'))
json.dump(geo_out, open('/home/claude/hung-parliament/src/data/usStateGeo.json', 'w'), separators=(',', ':'))
# one boundary file per state for the Live Map (geodata/usst-PA.json ...)
for st in seats_out:
    json.dump({'type': 'FeatureCollection', 'features': [f for f in feats if f['properties']['st'] == st]}, open(f'/home/claude/hung-parliament/geodata/usst-{st}.json', 'w'), separators=(',', ':'))
import os
for p in ['src/data/usStateSeats.json', 'src/data/usStateGeo.json', 'geodata/usst-PA.json', 'geodata/usst-NH.json']:
    print(p, os.path.getsize('/home/claude/hung-parliament/' + p) // 1024, 'KB')
