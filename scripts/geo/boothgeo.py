# Fit each parliament's map drawing to real longitude/latitude, so polling places sit where their
# localities are. Seat centroids on the drawing are matched against the mean position of the
# seat's localities (from the postcode/locality list), and a polynomial map is fitted per panel.
import csv, json, math, re, sys
ROOT = sys.argv[1]; CSV = sys.argv[2]
def norm(s): return re.sub(r'[^a-z]', '', s.lower())
loc = {}   # (state, norm name) -> list of (lon, lat)
ced = {}   # norm division -> list
with open(CSV, newline='', encoding='utf-8-sig') as f:
    for r in csv.DictReader(f):
        try: lon = float(r['long']); lat = float(r['lat'])
        except: continue
        if not lon or not lat: continue
        if r.get('type') and r['type'] not in ('Delivery Area', ''): pass
        loc.setdefault((r['state'], norm(r['locality'])), []).append((lon, lat))
        if r.get('ced'): ced.setdefault(norm(r['ced']), []).append((lon, lat))
def mean(pts): return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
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
        elif cmd == 'm': x += num(); y += num(); sx, sy = x, y; cur = [(x, y)]; cmd = 'l'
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
            if cmd.islower(): x += v[2]; y += v[3]
            else: x, y = v[2], v[3]
            cur.append((x, y))
        elif cmd in 'Aa':
            v = [num() for _ in range(7)]
            if cmd == 'a': x += v[5]; y += v[6]
            else: x, y = v[5], v[6]
            cur.append((x, y))
        else: i += 1
    if cur: rings.append(cur)
    return rings
def centroid(d):
    A = cx = cy = 0
    for r in path_rings(d):
        for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1]):
            c = x0 * y1 - x1 * y0; A += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c
    if abs(A) < 1e-9: return None
    return (cx / (3 * A), cy / (3 * A), abs(A) / 2)
def feats(lon, lat, quad):
    Y = math.degrees(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))
    b = [1, lon, Y]
    if quad: b += [lon * lon, lon * Y, Y * Y]
    return b
def lstsq(X, y):
    n = len(X[0]); A = [[sum(X[k][i] * X[k][j] for k in range(len(X))) for j in range(n)] for i in range(n)]
    b = [sum(X[k][i] * y[k] for k in range(len(X))) for i in range(n)]
    for i in range(n): A[i][i] += 1e-9
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(A[r][c])); A[c], A[p] = A[p], A[c]; b[c], b[p] = b[p], b[c]
        for r in range(n):
            if r != c and A[c][c]:
                f = A[r][c] / A[c][c]
                for k in range(c, n): A[r][k] -= f * A[c][k]
                b[r] -= f * b[c]
    return [b[i] / A[i][i] for i in range(n)]
def fit(samples):
    quad = len(samples) >= 30
    pts = samples[:]
    for it in range(3):
        X = [feats(s[0], s[1], quad) for s in pts]
        cx = lstsq(X, [s[2] for s in pts]); cy = lstsq(X, [s[3] for s in pts])
        res = [math.hypot(sum(a * b for a, b in zip(feats(s[0], s[1], quad), cx)) - s[2], sum(a * b for a, b in zip(feats(s[0], s[1], quad), cy)) - s[3]) for s in pts]
        med = sorted(res)[len(res) // 2]
        keep = [s for s, r in zip(pts, res) if r <= max(3 * med, 1e-6)]
        if len(keep) < 6 or len(keep) == len(pts): break
        pts = keep
    return {'q': quad, 'x': [round(v, 6) for v in cx], 'y': [round(v, 6) for v in cy], 'n': len(pts), 'err': round(sorted(res)[len(res) // 2], 2)}
GEOF = {'federal': 'electorates.json', 'nsw': 'nswGeo.json', 'vic': 'vicGeo.json', 'qld': 'qldGeo.json', 'wa': 'waGeo.json', 'sa': 'saGeo.json', 'tas': 'tasGeo.json', 'act': 'actGeo.json', 'nt': 'ntGeo.json'}
SEATF = {'federal': 'seats.json', 'nsw': 'nswSeats.json', 'vic': 'vicSeats.json', 'qld': 'qldSeats.json', 'wa': 'waSeats.json', 'sa': 'saSeats.json', 'tas': 'tasSeats.json', 'act': 'actSeats.json', 'nt': 'ntSeats.json'}
STATE = {'nsw': 'NSW', 'vic': 'VIC', 'qld': 'QLD', 'wa': 'WA', 'sa': 'SA', 'tas': 'TAS', 'act': 'ACT', 'nt': 'NT'}
places = json.load(open(f'{ROOT}/src/data/pollingPlaces.json'))
out = {}
for j, gf in GEOF.items():
    geo = json.load(open(f'{ROOT}/src/data/{gf}'))
    sd = json.load(open(f'{ROOT}/src/data/{SEATF[j]}')); sd = sd if isinstance(sd, list) else list(sd.values())
    seats = {s['id']: s for s in sd}
    pl = places.get(j, {})
    coords = {}
    seatGeoPt = {}
    for sid, s in seats.items():
        st = STATE.get(j) or s.get('state')
        key = sid if sid in pl else s.get('electorate')
        cs = {}
        for p in pl.get(key, []) if key else []:
            got = loc.get((st, norm(p)))
            if got: cs[p] = [round(v, 4) for v in mean(got)]
        if cs: coords[sid] = cs
        if j == 'federal' and ced.get(norm(s['name'])): seatGeoPt[sid] = mean(ced[norm(s['name'])])
        elif cs: seatGeoPt[sid] = mean(list(cs.values()))
    fits = {}
    panels = ['main'] + [p['id'] for p in geo.get('panels', [])]
    for pan in panels:
        samples = []
        for sid, gp in seatGeoPt.items():
            sg = geo['seats'].get(sid)
            if not sg: continue
            d = sg['main'] if pan == 'main' else sg['insets'].get(pan)
            if not d: continue
            c = centroid(d)
            if c: samples.append((gp[0], gp[1], c[0], c[1]))
        if len(samples) >= 6: fits[pan] = fit(samples)
    out[j] = {'fit': fits, 'places': coords}
    print(j, {k: (v['n'], v['err']) for k, v in fits.items()}, 'seats with places', len(coords), file=sys.stderr)
json.dump(out, open(f'{ROOT}/src/data/boothGeo.json', 'w'), separators=(',', ':'))
