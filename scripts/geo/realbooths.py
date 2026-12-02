# Real polling places and boundaries for the Times "GeoView" booth maps.
#
#   python3 -I scripts/geo/realbooths.py <repo> <aec2025.json> <aec2022.geojson> <fedDir> <australia.geojson> <roads.geojson> <postcodes.csv>
#
# - federal seats: the AEC's 2025 division boundaries (longitude/latitude, simplified), and their
#   election-day polling places by division (AEC 2025 list, with each booth's expected ordinary votes);
# - state seats: the game's own map outline turned back into longitude/latitude (the inverse of the
#   map fit in boothGeo.json), and the AEC polling places that fall inside it (the same schools and
#   halls are used at state elections);
# - early voting centres: the AEC's 2022 pre-poll centres, placed by where they are;
# - the base map: the coast, major roads (Natural Earth) and locality names (postcode list).
# Writes src/data/geoView.json.
import csv, json, math, re, sys, os
import numpy as np
from shapely.geometry import shape, Point, Polygon, MultiPolygon, mapping, LineString, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

ROOT, AEC25, AEC22, FEDDIR, AUS, ROADS, PCS = sys.argv[1:8]
DATA = os.path.join(ROOT, 'src', 'data')
def norm(s): return re.sub(r'[^a-z]', '', (s or '').lower())
def r5(v): return round(v, 4)

# ---------------------------------------------------------------- game data
seats_of = {}
for jur, fn in [('federal', 'seats.json'), ('nsw', 'nswSeats.json'), ('vic', 'vicSeats.json'), ('qld', 'qldSeats.json'), ('wa', 'waSeats.json'), ('sa', 'saSeats.json'), ('nt', 'ntSeats.json')]:
    d = json.load(open(os.path.join(DATA, fn)))
    seats_of[jur] = d if isinstance(d, list) else list(d.values())
JUR_STATE = {'nsw': 'NSW', 'vic': 'VIC', 'qld': 'QLD', 'wa': 'WA', 'sa': 'SA', 'nt': 'NT'}
BG = json.load(open(os.path.join(DATA, 'boothGeo.json')))

# ---------------------------------------------------------------- svg path -> rings (absolute)
def path_rings(d):
    toks = re.findall(r'[MmLlHhVvZzCcSsQqTtAa]|-?\d*\.?\d+(?:e-?\d+)?', d)
    rings = []; cur = []; x = y = 0; cmd = None; i = 0; sx = sy = 0
    def num():
        nonlocal i; v = float(toks[i]); i += 1; return v
    while i < len(toks):
        t = toks[i]
        if re.match(r'[A-Za-z]', t): cmd = t; i += 1
        if cmd in 'Zz':
            if cur: rings.append(cur); cur = []
            x, y = sx, sy; continue
        if cmd == 'M': x, y = num(), num(); sx, sy = x, y; cur = [(x, y)]; cmd = 'L'
        elif cmd == 'm':
            x += num(); y += num(); sx, sy = x, y
            if cur: rings.append(cur)
            cur = [(x, y)]; cmd = 'l'
        elif cmd == 'L': x, y = num(), num(); cur.append((x, y))
        elif cmd == 'l': x += num(); y += num(); cur.append((x, y))
        elif cmd == 'H': x = num(); cur.append((x, y))
        elif cmd == 'h': x += num(); cur.append((x, y))
        elif cmd == 'V': y = num(); cur.append((x, y))
        elif cmd == 'v': y += num(); cur.append((x, y))
        elif cmd in 'Cc':
            v = [num() for _ in range(6)]
            if cmd == 'c': x += v[4]; y += v[5]
            else: x, y = v[4], v[5]
            cur.append((x, y))
        elif cmd in 'SsQq':
            v = [num() for _ in range(4)]
            if cmd in 'sq': x += v[2]; y += v[3]
            else: x, y = v[2], v[3]
            cur.append((x, y))
        elif cmd in 'Tt':
            a, b = num(), num()
            if cmd == 't': x += a; y += b
            else: x, y = a, b
            cur.append((x, y))
        elif cmd in 'Aa':
            v = [num() for _ in range(7)]
            if cmd == 'a': x += v[5]; y += v[6]
            else: x, y = v[5], v[6]
            cur.append((x, y))
        else: i += 1
    if cur: rings.append(cur)
    return rings

# ---------------------------------------------------------------- the map fit and its inverse
def feats(lon, Y, d):
    c = [1, lon, Y]
    if d >= 2: c += [lon * lon, lon * Y, Y * Y]
    if d >= 3: c += [lon ** 3, lon * lon * Y, lon * Y * Y, Y ** 3]
    return c
def fwd(q, lon, Y):
    c = feats(lon, Y, q['d'])
    return (sum(a * b for a, b in zip(c, q['x'])), sum(a * b for a, b in zip(c, q['y'])))
def merc(lat): return math.degrees(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))
def unmerc(Y): return math.degrees(2 * math.atan(math.exp(math.radians(Y))) - math.pi / 2)
def inverse(q, x, y, guess):
    lon, Y = guess
    for _ in range(30):
        fx, fy = fwd(q, lon, Y)
        ex, ey = fx - x, fy - y
        if abs(ex) < 1e-6 and abs(ey) < 1e-6: break
        h = 1e-5
        a1, b1 = fwd(q, lon + h, Y); a2, b2 = fwd(q, lon, Y + h)
        J = np.array([[(a1 - fx) / h, (a2 - fx) / h], [(b1 - fy) / h, (b2 - fy) / h]])
        try: dl, dY = np.linalg.solve(J, [ex, ey])
        except Exception: break
        lon -= dl; Y -= dY
    return lon, Y

def game_polys(jur):
    """The game's seat outlines in each panel's own drawing coordinates."""
    geo = json.load(open(os.path.join(DATA, f'{jur}Geo.json')))
    out = {}
    for sid, v in geo['seats'].items():
        parts = {'main': v['main'] if isinstance(v, dict) else v}
        if isinstance(v, dict): parts.update(v.get('insets') or {})
        for key, d in parts.items():
            polys = [Polygon(r).buffer(0) for r in path_rings(d) if len(r) >= 3]
            g = unary_union([p for p in polys if not p.is_empty])
            if not g.is_empty: out.setdefault(key, {})[sid] = g
    return out

def project(jur, key, lon, lat):
    fit = BG[jur]['fit']; q = fit.get(key)
    if not q: return None
    Y = merc(lat)
    if 'via' in q:
        m = fit['main']; x, y = fwd(m, lon, Y)
        fx, fy, fw, fh = q['frame']; rx, ry, rw, rh = q['rect']
        return rx + (x - fx) * rw / fw, ry + (y - fy) * rh / fh
    return fwd(q, lon, Y)

def state_polys(jur, st):
    """Each seat as the localities that belong to it, drawn as the area nearer to them than to any other
    locality, clipped to the state. A locality belongs to a seat when the game lists it for that seat
    alone; otherwise, when it falls inside the seat on the game's map."""
    from shapely.ops import voronoi_diagram
    from shapely.geometry import MultiPoint
    sj = json.load(open(os.path.join(os.path.dirname(AUS), f'{jur}_10.geojson')))
    state = unary_union([shape(f['geometry']).buffer(0) for f in (sj['features'] if 'features' in sj else [sj])])
    pts = [(n, lon, lat) for (sst, n), (lon, lat) in LOCS.items() if sst == st]
    listed = {}
    for sid, names in PLACES.get(jur, {}).items():
        for nm in names: listed.setdefault(norm(nm), set()).add(sid)
    gp = game_polys(jur)
    # inset panels first: they are drawn larger, so their outlines are the finer ones
    order = [k for k in gp if k != 'main'] + ['main']
    trees = {k: (list(gp[k]), STRtree([gp[k][i] for i in gp[k]])) for k in order}
    by_name = {norm(x['name']): x['id'] for x in seats_of[jur]}
    def on_map(lon, lat, among=None):
        for k in order:
            xy = project(jur, k, lon, lat)
            if not xy: continue
            ids, tree = trees[k]
            P = Point(xy)
            hit = [ids[i] for i in tree.query(P) if gp[k][ids[i]].contains(P)]
            if among: hit = [h for h in hit if h in among]
            if hit: return hit[0]
        return None
    lab = {}
    for n, lon, lat in pts:
        sids = listed.get(norm(n))
        # 1. the game lists the locality for one seat only
        sid = next(iter(sids)) if sids and len(sids) == 1 else None
        # 2. listed for several: whichever of them it falls in on the game's map
        if not sid and sids: sid = on_map(lon, lat, sids)
        # 3. the state district the postcode list gives (older boundaries, but right away from the edges)
        if not sid and SED.get((st, n)):
            cand = by_name.get(norm(SED[(st, n)]))
            if cand and (not sids or cand in sids): sid = cand
        # 4. wherever it falls on the game's map
        if not sid: sid = on_map(lon, lat)
        if sid: lab[n] = (lon, lat, sid)
    # every seat keeps at least the localities the game lists for it
    have = {v[2] for v in lab.values()}
    for sid, names in PLACES.get(jur, {}).items():
        if sid in have: continue
        for nm in names:
            k = (st, nm.title())
            if k in LOCS: lab[nm.title()] = (LOCS[k][0], LOCS[k][1], sid)
    lab = list(lab.values())
    if not lab: return {}
    mp = MultiPoint([(x, y) for x, y, _ in lab])
    vor = voronoi_diagram(mp, envelope=state.envelope.buffer(1))
    cells = {}
    tree = STRtree([Point(x, y) for x, y, _ in lab])
    for cell in vor.geoms:
        idx = tree.query(cell)
        inside = [i for i in idx if cell.contains(Point(lab[i][0], lab[i][1]))]
        if not inside: continue
        cells.setdefault(lab[inside[0]][2], []).append(cell)
    out = {}
    for sid, cs in cells.items():
        g = unary_union(cs).intersection(state)
        # soften the cells' straight edges a little
        g = g.buffer(0.004).buffer(-0.004)
        if not g.is_empty: out[sid] = g
    return out

def fed_polys():
    ids = {norm(s['name']): s['id'] for s in seats_of['federal']}
    out = {}
    for fn in os.listdir(FEDDIR):
        if not fn.endswith('_10.geojson'): continue
        d = json.load(open(os.path.join(FEDDIR, fn)))
        f = d['features'][0] if 'features' in d else d
        sid = ids.get(norm(f['properties']['electorateName']))
        if sid: out[sid] = shape(f['geometry']).buffer(0)
    return out

def simplify(g):
    minx, miny, maxx, maxy = g.bounds
    size = max(maxx - minx, maxy - miny)
    s = g.simplify(max(0.00008, size * 0.0025), preserve_topology=True)
    # drop specks far smaller than the seat
    if isinstance(s, MultiPolygon):
        big = max(p.area for p in s.geoms)
        s = MultiPolygon([p for p in s.geoms if p.area > big * 0.002])
    return s
def rings_of(g):
    polys = g.geoms if isinstance(g, MultiPolygon) else [g]
    out = []
    for p in polys:
        out.append([[r5(x), r5(y)] for x, y in p.exterior.coords])
    return out

LOCS = {}
SED = {}
with open(PCS, newline='', encoding='utf-8-sig') as f:
    _acc = {}; _any = {}
    for r in csv.DictReader(f):
        try: lon = float(r.get('Long_precise') or r['long']); lat = float(r.get('Lat_precise') or r['lat'])
        except Exception: continue
        if not lon or not lat: continue
        k = (r['state'], r['locality'].title())
        if r.get('type') in ('Delivery Area', ''):
            _acc.setdefault(k, []).append((lon, lat))
            if r.get('sed_name'): SED.setdefault(k, re.sub(r'\s*\(.*$', '', r['sed_name']))
        else: _any.setdefault(k, []).append((lon, lat))
    for k, v in list(_acc.items()) + [(k, v) for k, v in _any.items() if k not in _acc]:
        LOCS[k] = (sum(p[0] for p in v) / len(v), sum(p[1] for p in v) / len(v))
PLACES = json.load(open(os.path.join(DATA, 'pollingPlaces.json')))

# ---------------------------------------------------------------- polling places
a25 = json.load(open(AEC25))['customCoordinates']
ord_booths = []
for x in a25:
    e = x['extra']
    nm = re.sub(r'\s*\([^)]*\)\s*$', '', e['PPName'].strip())
    ord_booths.append({'st': e['StateAb'], 'div': e['DivName'].strip(), 'name': nm, 'lon': x['lng'], 'lat': x['lat'], 'est': int(e.get('OrdVoteEst') or 0)})
g22 = json.load(open(AEC22))['features']
pre = {}
for f in g22:
    p = f['properties']
    if p.get('PollingPlaceTypeID') != 5 or not f.get('geometry'): continue
    lon, lat = f['geometry']['coordinates'][:2]
    if not lon or not lat: continue
    nm = re.sub(r'\s+[A-Z][A-Z\s\-\']+\s+PPVC$', '', p['PollingPlaceNm']).replace(' PPVC', '').strip()
    k = (round(lon, 4), round(lat, 4))
    pre.setdefault(k, {'st': p['State'], 'name': nm, 'lon': lon, 'lat': lat})
pre = list(pre.values())
# the 2025 list leaves some booths out: add 2022 election-day booths that are not already there
have = STRtree([Point(b['lon'], b['lat']) for b in ord_booths])
extra = []
seen22 = set()
for f in g22:
    p = f['properties']
    if p.get('PollingPlaceTypeID') != 1 or not f.get('geometry'): continue
    lon, lat = f['geometry']['coordinates'][:2]
    if not lon or not lat: continue
    k = (round(lon, 4), round(lat, 4))
    if k in seen22: continue
    seen22.add(k)
    P = Point(lon, lat)
    j = have.nearest(P)
    if Point(ord_booths[j]['lon'], ord_booths[j]['lat']).distance(P) < 0.0015: continue
    extra.append({'st': p['State'], 'div': None, 'name': p['PollingPlaceNm'].strip(), 'lon': lon, 'lat': lat, 'est': 0})
ord_booths += extra
print('booths', len(ord_booths), f'({len(extra)} from 2022)', 'pre-poll centres', len(pre))

def assign(polys, pts, maxkm=1.5):
    ids = list(polys); geoms = [polys[i] for i in ids]
    tree = STRtree(geoms)
    out = {}
    for b in pts:
        P = Point(b['lon'], b['lat'])
        hit = [ids[i] for i in tree.query(P) if geoms[i].contains(P)]
        if not hit:
            j = tree.nearest(P)
            if geoms[j].distance(P) * 100 > maxkm: continue
            hit = [ids[j]]
        out.setdefault(hit[0], []).append(b)
    return out

result = {}
fed = fed_polys()
print('federal boundaries', len(fed))
name_to_id = {norm(s['name']): s['id'] for s in seats_of['federal']}
jurs = {'federal': {}}
for b in ord_booths:
    sid = name_to_id.get(norm(b['div'])) if b['div'] else None
    if sid: jurs['federal'].setdefault(sid, {'ord': [], 'pre': []})['ord'].append(b)
for sid, bs in assign(fed, [b for b in ord_booths if not b['div']], 0.5).items():
    jurs['federal'].setdefault(sid, {'ord': [], 'pre': []})['ord'].extend(bs)
for sid, bs in assign(fed, pre).items():
    jurs['federal'].setdefault(sid, {'ord': [], 'pre': []})['pre'] = bs
bounds = {'federal': {sid: rings_of(simplify(g)) for sid, g in fed.items()}}
for jur, st in JUR_STATE.items():
    polys = state_polys(jur, st)
    print(jur, 'outlines', len(polys), 'of', len(seats_of[jur]))
    jurs[jur] = {}
    for sid, bs in assign(polys, [b for b in ord_booths if b['st'] == st]).items():
        jurs[jur].setdefault(sid, {'ord': [], 'pre': []})['ord'] = bs
    for sid, bs in assign(polys, [b for b in pre if b['st'] == st]).items():
        jurs[jur].setdefault(sid, {'ord': [], 'pre': []})['pre'] = bs
    bounds[jur] = {sid: rings_of(simplify(g)) for sid, g in polys.items()}

def dedupe_names(bs):
    seen = {}
    out = []
    for b in sorted(bs, key=lambda b: -b.get('est', 0)):
        n = b['name']
        if n in seen:
            seen[n] += 1
            n = f"{n} {seen[n]}"
        else: seen[n] = 1
        out.append({**b, 'name': n})
    return out
booths = {}
for jur, ss in jurs.items():
    booths[jur] = {}
    for sid, v in ss.items():
        o = dedupe_names(v['ord'])
        p = dedupe_names(v['pre'])
        booths[jur][sid] = {
            'o': [[b['name'], r5(b['lon']), r5(b['lat']), b['est']] for b in o],
            'e': [[b['name'], r5(b['lon']), r5(b['lat'])] for b in p],
        }
    n = [len(v['o']) for v in booths[jur].values()]
    print(jur, 'seats with booths', len(n), 'median booths', sorted(n)[len(n) // 2] if n else 0, 'with early centres', sum(1 for v in booths[jur].values() if v['e']))

# ---------------------------------------------------------------- base map
aus = json.load(open(AUS))
coast = unary_union([shape(f['geometry']).buffer(0) for f in (aus['features'] if 'features' in aus else [aus])]).simplify(0.0025, preserve_topology=True)
coast = MultiPolygon([p for p in (coast.geoms if isinstance(coast, MultiPolygon) else [coast]) if p.area > 0.0005])
coast_rings = [[[round(x, 4), round(y, 4)] for x, y in p.exterior.coords] for p in coast.geoms]
rd = json.load(open(ROADS))['features']
roads = []
AUSBOX = box(112, -44.5, 154.5, -9)
for f in rd:
    pr = f['properties']
    if pr.get('sov_a3') != 'AUS' and pr.get('continent') != 'Oceania': continue
    g = shape(f['geometry'])
    if not g.intersects(AUSBOX): continue
    lines = g.geoms if g.geom_type == 'MultiLineString' else [g]
    kind = 1 if pr.get('type') == 'Major Highway' or pr.get('expressway') else 2
    for ln in lines:
        s = ln.simplify(0.0015)
        roads.append([kind, [[round(x, 4), round(y, 4)] for x, y in s.coords]])
localities = [[k[1], round(v[0], 4), round(v[1], 4)] for k, v in LOCS.items()]
print('roads', len(roads), 'localities', len(localities))

# the game keeps only the polling places (pass --full for the boundaries and base map too)
out = {'booths': booths} if '--full' not in sys.argv else {'booths': booths, 'bounds': bounds, 'coast': coast_rings, 'roads': roads, 'localities': localities,
       'source': 'Boundaries: AEC 2025 (federal), state outlines from localities. Roads: Natural Earth. Localities: Australian postcode list.'}
out['source'] = 'Polling places: Australian Electoral Commission (2025 election-day, 2022 pre-poll), assigned to seats by where they stand.'
json.dump(out, open(os.path.join(DATA, 'geoView.json'), 'w'), separators=(',', ':'))
print('wrote', os.path.getsize(os.path.join(DATA, 'geoView.json')) // 1024, 'KB')
