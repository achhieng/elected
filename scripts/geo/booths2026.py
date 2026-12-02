# Real polling places, by venue, for every parliament the game draws booth maps for.
#
#   python3 -I scripts/geo/booths2026.py <repo> <uploads dir> <postcodes.csv>
#
# Sources (in <uploads dir>):
#   prdelms.gaz.statics.*.csv  AEC polling places (premises, address, latitude/longitude, expected votes)
#   prdelms.gaz.ppvcs.*.csv    AEC pre-poll voting centres
#   Victoria_SE2026_voting_venues_spreadsheet.xlsx   VEC voting centres and early voting centres, 2026
#   2026_South_Australian_Voting_Locations.xlsx      ECSA polling places, 2026
#   QueenslandEventVenues.xlsx                        ECQ booths and early voting centres, 2024
#   2025_Western_Australia_State_Election_Polling_Places.pdf (text via pdftotext -layout)
#   2024-Northern-Territory-Polling-Location-Election-Service-plan.pdf (text via pdftotext -layout)
# New South Wales has no state list here: its seats keep the AEC polling places inside them.
#
# Each venue is placed by its own coordinates where the AEC has the same building (matched by
# name or street address within the suburb), otherwise at its suburb. Then, for each panel the seat
# is drawn in, the venues are projected onto the game's map, shifted and scaled as a group so they
# sit inside the seat's outline, and any still outside are moved to the nearest point inside the
# seat (an island booth goes to the island, not across the water). Writes src/data/geoView.json:
#   booths[jur][seat] = { o: [[name, lon, lat, est, {panel: [x, y]}]], e: [...] }
import csv, json, math, os, re, subprocess, sys, glob
import numpy as np
import openpyxl
from shapely.geometry import Point, Polygon, MultiPolygon
from shapely.ops import unary_union, nearest_points

ROOT, UP, PCS = sys.argv[1:4]
DATA = os.path.join(ROOT, 'src', 'data')
BG = json.load(open(os.path.join(DATA, 'boothGeo.json')))
# New South Wales and the South Australian centres come from the earlier build (scripts/geo/realbooths.py)
OLD = json.load(open(sys.argv[4] if len(sys.argv) > 4 else os.path.join(DATA, 'geoView.json')))['booths']
def up(pat): return sorted(glob.glob(os.path.join(UP, pat)))[-1]

# ---------------------------------------------------------------- text helpers
STOP = {'the', 'of', 'and', 'hall', 'main', 'room', 'building', 'campus', 'site', 'inc', 'incorporated', 'centre', 'center', 'evc', 'jevc', 'jvc', 'ppvc'}
ABBR = {'ps': 'primary school', 'ss': 'state school', 'shs': 'state high school', 'sc': 'secondary college', 'pri': 'primary', 'sch': 'school', 'st': 'saint', 'coll': 'college', 'comm': 'community', 'cnr': 'corner', 'rd': 'road', 'ave': 'avenue', 'av': 'avenue', 'dr': 'drive', 'cres': 'crescent', 'pde': 'parade', 'hwy': 'highway', 'tce': 'terrace', 'ct': 'court', 'pl': 'place', 'bvd': 'boulevard', 'blvd': 'boulevard', 'cct': 'circuit', 'mt': 'mount'}
def toks(s):
    s = re.sub(r'\(.*?\)', ' ', (s or '').lower())
    out = []
    for w in re.findall(r'[a-z0-9]+', s):
        w = ABBR.get(w, w)
        out += [x for x in w.split() if x not in STOP]
    return out
def nkey(s): return ' '.join(toks(s))
def norm(s): return re.sub(r'[^a-z]', '', (s or '').lower())
GENERIC = {'primary', 'school', 'state', 'high', 'secondary', 'college', 'community', 'church', 'uniting', 'anglican', 'catholic', 'baptist', 'island', 'senior', 'citizens', 'club', 'scout', 'public', 'north', 'south', 'east', 'west', 'park', 'memorial', 'town', 'shire', 'sports', 'recreation', 'library', 'kindergarten', 'preschool', 'neighbourhood', 'house', 'district', 'saint', 'christian', 'lutheran', 'presbyterian', 'parish', 'early', 'voting', 'polling', 'place', 'returning', 'office', 'officer'}
def jacc(a, b):
    A, B = set(toks(a)), set(toks(b))
    dA, dB = A - GENERIC, B - GENERIC
    # the distinctive words must agree: "Lamb Island Community Hall" is not "Coochiemudlo Island Community Hall"
    if dA and dB and not (dA & dB): return 0
    return len(A & B) / max(1, len(A | B))
def street(s):
    m = re.search(r'(\d+[a-z]?)?\s*([a-z][a-z\s]+?)\s+(street|road|avenue|drive|crescent|parade|highway|terrace|court|place|boulevard|circuit|lane|way|grove|close|esplanade|square|mall)\b', ' '.join(toks(s)))
    return (m.group(1) or '', m.group(2).strip(), m.group(3)) if m else None

# ---------------------------------------------------------------- the AEC gazetteer
aec = []
with open(up('*gaz.statics*.csv'), encoding='utf-8-sig') as f:
    for r in csv.DictReader(f):
        try: lat, lon = float(r['Lat']), float(r['Long'])
        except Exception: continue
        if not lat or not lon: continue
        aec.append({'st': r['StateAb'], 'div': r['DivName'].strip(), 'pp': re.sub(r'\s*\([^)]*\)\s*$', '', r['PPName'].strip()), 'prem': r['PremisesName'].strip(), 'addr': r['Address1'].strip(), 'loc': r['Locality'].strip(), 'pc': r['Postcode'], 'lat': lat, 'lon': lon, 'est': int(r['OrdVoteEst'] or 0), 'status': r['Status'], 'kind': 'o'})
ppvc = {}
with open(up('*gaz.ppvcs*.csv'), encoding='utf-8-sig') as f:
    for r in csv.DictReader(f):
        try: lat, lon = float(r['Lat']), float(r['Long'])
        except Exception: continue
        k = r['PPId']
        e = ppvc.setdefault(k, {'st': r['StateAb'], 'div': r['DivName'].strip(), 'pp': re.sub(r'\s+[A-Z][A-Z\-\' ]+\s+PPVC$', '', r['PPName'].strip()).replace(' PPVC', '').strip(), 'prem': r['PremisesName'].strip(), 'addr': r['Address1'].strip(), 'loc': r['Locality'].strip(), 'pc': r['Postcode'], 'lat': lat, 'lon': lon, 'est': 0, 'kind': 'e'})
        e['est'] = max(e['est'], int(r['OrdVoteEst'] or 0) + int(r['DecVoteEst'] or 0))
ppvc = list(ppvc.values())
GAZ = aec + ppvc
by_loc = {}
for g in GAZ: by_loc.setdefault((g['st'], norm(g['loc'])), []).append(g)
by_pc = {}
for g in GAZ: by_pc.setdefault((g['st'], g['pc']), []).append(g)

LOCS = {}
with open(PCS, newline='', encoding='utf-8-sig') as f:
    acc = {}
    for r in csv.DictReader(f):
        try: lon = float(r.get('Long_precise') or r['long']); lat = float(r.get('Lat_precise') or r['lat'])
        except Exception: continue
        if not lon or not lat: continue
        acc.setdefault((r['state'], norm(r['locality'])), []).append((lon, lat))
        acc.setdefault((r['state'], 'pc' + r['postcode']), []).append((lon, lat))
    for k, v in acc.items(): LOCS[k] = (sum(p[0] for p in v) / len(v), sum(p[1] for p in v) / len(v))

STATS = {}
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gnafmatch import Gnaf
GNAF_DIR = os.environ.get('GNAF_DIR', '/home/claude/gnaf')
_GN = {}
def gnaf(st):
    if st not in _GN:
        fn = os.path.join(GNAF_DIR, st.lower() + '.tsv')
        _GN.clear()  # one state in memory at a time
        _GN[st] = Gnaf(fn) if os.path.exists(fn) else None
    return _GN[st]
EXACT = ('address', 'address (postcode)', 'lot', 'corner', 'address (nearest number)')
MISSES = []
def geocode(st, venue, addr, suburb, pc=None):
    """The venue's coordinates, by its street address in G-NAF where that finds it; else the AEC's
    coordinates for the same building; else a site G-NAF knows by the venue's name, or the street;
    else the suburb. Gives (lon, lat, how, electorate the address is in)."""
    S = STATS.setdefault(st, {})
    G = gnaf(st)
    hit = G.lookup(venue, addr, suburb, pc) if G else None
    if hit and hit[2] in EXACT:
        S[hit[2]] = S.get(hit[2], 0) + 1
        return hit
    pool = by_loc.get((st, norm(suburb)), []) + (by_pc.get((st, str(pc)), []) if pc else [])
    best, score = None, 0
    sa = street(addr or '')
    for g in pool:
        sc = jacc(venue, g['prem'])
        if sa:
            sg = street(g['addr'])
            if sg and sg[1] == sa[1] and sg[2] == sa[2] and (not sa[0] or not sg[0] or sa[0] == sg[0]): sc = max(sc, 0.8 if sa[0] and sa[0] == sg[0] else 0.62)
        if nkey(venue) and nkey(venue) == nkey(g['prem']): sc = 1
        if sc > score: best, score = g, sc
    if best and score >= 0.5:
        S['AEC building'] = S.get('AEC building', 0) + 1
        return best['lon'], best['lat'], 'AEC building', ''
    if hit:
        S[hit[2]] = S.get(hit[2], 0) + 1
        return hit
    if best and score >= 0.34:
        S['AEC building'] = S.get('AEC building', 0) + 1
        return best['lon'], best['lat'], 'AEC building', ''
    p = LOCS.get((st, norm(suburb))) or (LOCS.get((st, 'pc' + str(pc))) if pc else None)
    MISSES.append((st, venue, addr, suburb, pc))
    if p:
        S['suburb'] = S.get('suburb', 0) + 1
        return p[0], p[1], 'suburb', ''
    S['none'] = S.get('none', 0) + 1
    return None

# ---------------------------------------------------------------- game seats and maps
def seats(jur):
    fn = {'federal': 'seats.json'}.get(jur, f'{jur}Seats.json')
    d = json.load(open(os.path.join(DATA, fn)))
    return d if isinstance(d, list) else list(d.values())
def seat_id(jur, name):
    n = norm(re.sub(r'\s+district$', '', name.strip(), flags=re.I))
    for x in seats(jur):
        if norm(x['name']) == n: return x['id']
    return None

def path_rings(d):
    toks_ = re.findall(r'[MmLlHhVvZzCcSsQqTtAa]|-?\d*\.?\d+(?:e-?\d+)?', d)
    rings = []; cur = []; x = y = 0; cmd = None; i = 0; sx = sy = 0
    def num():
        nonlocal i; v = float(toks_[i]); i += 1; return v
    while i < len(toks_):
        t = toks_[i]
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

def game_polys(jur):
    fn = 'electorates.json' if jur == 'federal' else f'{jur}Geo.json'
    geo = json.load(open(os.path.join(DATA, fn)))
    out = {}
    for sid, v in geo['seats'].items():
        parts = {'main': v['main'] if isinstance(v, dict) else v}
        if isinstance(v, dict): parts.update(v.get('insets') or {})
        for key, d in parts.items():
            polys = [Polygon(r).buffer(0) for r in path_rings(d) if len(r) >= 3]
            g = unary_union([p for p in polys if not p.is_empty])
            if not g.is_empty: out.setdefault(sid, {})[key] = g
    return out

def feats(lon, Y, d):
    c = [1, lon, Y]
    if d >= 2: c += [lon * lon, lon * Y, Y * Y]
    if d >= 3: c += [lon ** 3, lon * lon * Y, lon * Y * Y, Y ** 3]
    return c
def fwd(q, lon, Y):
    c = feats(lon, Y, q['d'])
    return (sum(a * b for a, b in zip(c, q['x'])), sum(a * b for a, b in zip(c, q['y'])))
def merc(lat): return math.degrees(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))
def project(jur, key, lon, lat):
    fit = BG[jur]['fit']; q = fit.get(key)
    if not q: return None
    Y = merc(lat)
    if 'via' in q:
        x, y = fwd(fit['main'], lon, Y)
        fx, fy, fw, fh = q['frame']; rx, ry, rw, rh = q['rect']
        return rx + (x - fx) * rw / fw, ry + (y - fy) * rh / fh
    return fwd(q, lon, Y)

def raw_off(jur, poly, pts, key):
    """How far outside the seat each venue lands on this panel as projected, in seat widths."""
    minx, miny, maxx, maxy = poly.bounds
    size = max(maxx - minx, maxy - miny)
    out = []
    for lon, lat in pts:
        xy = project(jur, key, lon, lat)
        out.append(poly.distance(Point(xy)) / size if xy else 99)
    return out

def place_on_map(jur, poly, pts, key, use):
    """Project the venues, move and scale them together to sit inside the seat, then pull any
    stragglers to the nearest point inside it. Venues not in use (outside the part of the seat
    this panel shows) get no position here."""
    P = [project(jur, key, lon, lat) for lon, lat in pts]
    if not P or any(p is None for p in P): return None
    xs = np.array([p[0] for p in P]); ys = np.array([p[1] for p in P])
    U = np.array(use, dtype=bool)
    if not U.any(): return [(None, 99.0)] * len(P)
    minx, miny, maxx, maxy = poly.bounds
    size = max(maxx - minx, maxy - miny)
    cx, cy = xs[U].mean(), ys[U].mean()
    inner = poly.buffer(-size * 0.004) if poly.buffer(-size * 0.004).area > poly.area * 0.5 else poly
    def score(dx, dy, s):
        X = cx + (xs[U] - cx) * s + dx; Yv = cy + (ys[U] - cy) * s + dy
        return sum(1 for x, y in zip(X, Yv) if inner.contains(Point(x, y)))
    best = (score(0, 0, 1), 0, 0, 0, 1)
    if best[0] < U.sum():
        for s in (0.85, 0.92, 1.0, 1.08, 1.16):
            for dx in np.linspace(-0.22, 0.22, 11) * size:
                for dy in np.linspace(-0.22, 0.22, 11) * size:
                    sc = score(dx, dy, s)
                    shift = math.hypot(dx, dy) / size + abs(s - 1)
                    if sc > best[0] or (sc == best[0] and shift < best[1]): best = (sc, shift, dx, dy, s)
    if best[0] < U.sum() * 0.6 and U.sum() >= 3:
        # the projection is well out here (a far corner of a state map): lay the venues' spread over
        # the seat's own extent instead, north still north
        bx0, by0, bx1, by1 = xs[U].min(), ys[U].min(), xs[U].max(), ys[U].max()
        sc_ = 0.8 * min((maxx - minx) / max(1e-6, bx1 - bx0), (maxy - miny) / max(1e-6, by1 - by0))
        rp = poly.representative_point() if not poly.centroid.within(poly) else poly.centroid
        for f in (1.0, 0.8, 0.6):
            s2 = sc_ * f
            dx2, dy2 = rp.x - cx, rp.y - cy
            sc = score(dx2, dy2, s2)
            if sc > best[0]: best = (sc, 9, dx2, dy2, s2)
    _, _, dx, dy, s = best
    out = []
    for x, y, u in zip(cx + (xs - cx) * s + dx, cy + (ys - cy) * s + dy, U):
        q = Point(x, y)
        off = 0.0
        if not inner.contains(q):
            off = poly.distance(q) / size
            q = nearest_points(inner, q)[0]
        out.append(([round(q.x, 1), round(q.y, 1)] if u else None, off))
    return out

# ---------------------------------------------------------------- each parliament's list
def read_xlsx(fn, sheet=None):
    wb = openpyxl.load_workbook(fn, read_only=('Queensland' not in fn))
    ws = wb[sheet] if sheet else wb.worksheets[0]
    return list(ws.iter_rows(values_only=True))
def clean(v): return re.sub(r'\s+', ' ', str(v or '').replace('\xa0', ' ')).strip()

def federal():
    out = {}
    for g in aec:
        if g['status'] == 'Abolition': continue
        sid = seat_id('federal', g['div'])
        if sid: out.setdefault(sid, {'o': [], 'e': []})['o'].append({'name': g['prem'] or g['pp'], 'booth': g['pp'], 'lon': g['lon'], 'lat': g['lat'], 'est': g['est'], 'addr': fmt_addr(g['addr'], g['loc'])})
    for g in ppvc:
        sid = seat_id('federal', g['div'])
        if sid: out.setdefault(sid, {'o': [], 'e': []})['e'].append({'name': f"{g['prem']} (PPVC)", 'booth': g['pp'], 'lon': g['lon'], 'lat': g['lat'], 'est': g['est'], 'addr': fmt_addr(g['addr'], g['loc'])})
    return out

def vic():
    out = {}
    for kind, sheet, est_col in (('o', 'VCs', 8), ('e', 'EVCs', 8)):
        rows = read_xlsx(up('*Victoria_SE2026*'), sheet)
        for r in rows[1:]:
            if not r or not r[0]: continue
            sid = seat_id('vic', clean(r[0]))
            if not sid: continue
            venue, addr, sub, pc = clean(r[2]), clean(r[4]), clean(r[6]), clean(r[7])
            line2 = clean(r[5])
            # a reserve or a room name on the first line: the street is on the second
            if line2 and not line2.startswith('(') and not re.search(r'\d', addr): addr = f'{addr}, {line2}'
            g = geocode('VIC', re.sub(r'\s*\((J?EVC|JVC)\)', '', venue), addr, sub, pc)
            if not g: continue
            est = int(r[est_col] or 0) if isinstance(r[est_col], (int, float)) else 0
            if kind == 'e' and not venue.endswith(')'): venue += ' (EVC)'
            out.setdefault(sid, {'o': [], 'e': []})[kind].append({'name': venue, 'booth': clean(r[1]), 'lon': g[0], 'lat': g[1], 'est': est, 'how': g[2], 'se': g[3], 'addr': fmt_addr(addr, sub)})
    return out

def sa():
    out = {}
    for r in read_xlsx(up('*South_Australian_Voting*'))[2:]:
        if not r or not r[1] or not r[3]: continue
        sid = seat_id('sa', clean(r[1]))
        if not sid: continue
        venue, addr, sub = clean(r[4]), clean(r[6]), clean(r[7])
        if venue.lower() in ('', 'commercial premises', 'tbc'): venue = f"{clean(r[3])} ({venue.title() or 'Polling Place'})"
        g = geocode('SA', venue, addr, sub)
        if g: out.setdefault(sid, {'o': [], 'e': []})['o'].append({'name': venue, 'booth': clean(r[3]), 'lon': g[0], 'lat': g[1], 'est': 0, 'how': g[2], 'se': g[3], 'addr': fmt_addr(addr, sub)})
    # no state list of early voting centres: the AEC's pre-poll centres inside each seat stand in
    for sid, v in OLD.get('sa', {}).items():
        for e in v.get('e', []): out.setdefault(sid, {'o': [], 'e': []})['e'].append({'name': f"{e[0]} Early Voting Centre (EVC)", 'booth': e[0], 'lon': e[1], 'lat': e[2], 'est': 0})
    return out

def qld():
    out = {}
    for r in read_xlsx(up('*QueenslandEventVenues*'))[1:]:
        if not r or not r[0] or r[6] == 'Cancelled': continue
        typ = clean(r[3])
        if 'Polling Booth' not in typ and 'Early Voting' not in typ: continue
        sid = seat_id('qld', clean(r[0]))
        if not sid: continue
        lines = [clean(x) for x in str(r[2] or '').split('\n') if clean(x)]
        venue = lines[0] if lines else clean(r[1])
        rest = lines[1] if len(lines) > 1 else ''
        if venue.lower().startswith('returning office') and ',' in rest and not re.match(r'^\d', rest):
            # "Returning Office, Redlands" / "Redlands Rugby League Club, 226 Cleveland Redland Bay Road, ..."
            venue, rest = rest.split(',', 1)[0].strip(), rest.split(',', 1)[1].strip()
        m = re.match(r'(.*?),\s*([A-Za-z \'\-]+),\s*QLD(?: Australia)?\s*(\d{4})', rest)
        m2 = re.match(r'\s*([A-Za-z \'\-]+),\s*QLD(?: Australia)?\s*(\d{4})', rest)
        lead = ''
        if re.match(r'^(Shops?|Tenanc(y|ies)|Units?|Building|Lot|Suite|Level|Kiosk|&|/|\d)', venue):
            # the first line is the shop or unit: the place's name is the next one, or the booth's own name
            lead = venue
            first = rest.split(',')[0].strip() if m else ''
            venue = first if first and not re.match(r'^\d', first) and first != (m.group(1) if m else '') else clean(r[1])
        if m:
            addr, sub, pc = m.group(1), m.group(2), m.group(3)
        elif m2:
            # "Warwick Town Hall 72 Palmerin Street" / "Warwick, QLD Australia 4370"
            sub, pc = m2.group(1), m2.group(2)
            sp = re.match(r'^(.*?)[\s.]+(\d[\d\-/]*[A-Za-z]?\s+[A-Z][A-Za-z\' ]+)$', venue)
            sp2 = re.match(r'^(.*\))\s+([A-Z][A-Za-z\' ]+)$', venue)
            if sp: venue, addr = sp.group(1).strip(' .'), sp.group(2)
            elif sp2: venue, addr = sp2.group(1), sp2.group(2)
            else: addr = ''
        else:
            addr, sub, pc = rest, '', None
        if lead: addr = (lead + ', ' + addr) if addr else lead
        venue = venue.rstrip('. ')
        g = geocode('QLD', venue, addr, sub, pc)
        if not g: continue
        kind = 'e' if 'Early Voting' in typ else 'o'
        out.setdefault(sid, {'o': [], 'e': []})[kind].append({'name': venue + (' (EVC)' if kind == 'e' and 'early' not in venue.lower() else ''), 'booth': clean(r[1]), 'lon': g[0], 'lat': g[1], 'est': 0, 'how': g[2], 'se': g[3], 'addr': fmt_addr(addr, sub)})
    return out

def wa():
    txt = subprocess.run(['pdftotext', '-layout', up('*Western_Australia_State_Election*'), '-'], capture_output=True, text=True).stdout
    names = sorted([x['name'] for x in seats('wa')], key=len, reverse=True)
    out = {}
    def segs(line):
        return [(m.start(), m.group().strip()) for m in re.finditer(r'\S+(?: \S+)*', line)]
    for page in txt.split('\f'):
        lines = page.split('\n')
        recs = []
        for i, line in enumerate(lines):
            dist = next((n for n in names if line.startswith(n + ' ') or line == n), None)
            ms = list(re.finditer(r'\s(\d{4})(?=\s{2,}|\s*$|\s+Y\b)', line))
            m = ms[-1] if ms else None
            if not dist or not m: continue
            sg = [x for x in segs(line[:m.start()]) if x[0] >= len(dist)]
            # the suburb is the last column before the postcode
            sub = sg[-1] if sg else (m.start(), '')
            body = sg[:-1]
            recs.append({'i': i, 'dist': dist, 'pc': m.group(1), 'sub': sub, 'body': body})
        if not recs: continue
        starts = sorted(x[0] for r in recs for x in r['body'][1:2])
        acol = starts[len(starts) // 2] if starts else 60
        for r in recs:
            r['venue'] = [x[1] for x in r['body'] if x[0] < acol - 3]
            r['addr'] = [x[1] for x in r['body'] if x[0] >= acol - 3]
        rec_lines = {r['i'] for r in recs}
        for i, line in enumerate(lines):
            if i in rec_lines or not line.strip(): continue
            near = sorted(recs, key=lambda r: abs(r['i'] - i))
            if abs(near[0]['i'] - i) > 2: continue
            for col, t in segs(line):
                if col >= min(r['sub'][0] for r in near[:2]) - 1: continue
                slot = 'venue' if col < acol - 3 else 'addr'
                cands = [r for r in near[:2] if abs(r['i'] - i) <= 2]
                # a wrapped piece goes with the record whose own cell is empty, else the nearest
                empty = [r for r in cands if not r[slot]]
                r = empty[0] if empty else cands[0]
                r.setdefault(slot + '_wrap', []).append((i, t))
        for r in recs:
            for slot in ('venue', 'addr'):
                w = r.get(slot + '_wrap', [])
                before = [t for i, t in w if i < r['i']]; after = [t for i, t in w if i > r['i']]
                r[slot] = ' '.join(before + r[slot] + after).strip()
            venue, addr, sub, pc = r['venue'], r['addr'], r['sub'][1], r['pc']
            if not venue or 'CLOSED' in venue.upper(): continue
            if not addr:
                # the PDF ran the two columns together: split at the street part
                sp = re.match(r'^(.*?)[\s,]+((?:Unit\s+|Shop\s+|Lot\s+)?\d[\w/\-]*\s.*|Corner\s.*|Cnr\s.*)$', venue)
                sp2 = re.match(r'^(.*)[\s,]+((?:[A-Z][a-z]+ ){1,2}(?:Road|Street|Avenue|Drive|Highway|Terrace|Parade|Place|Way|Crescent))$', venue)
                if sp: venue, addr = sp.group(1).strip(' ,'), sp.group(2)
                elif sp2: venue, addr = sp2.group(1).strip(' ,'), sp2.group(2)
                if re.match(r'^\d', venue) and addr == '':
                    addr, venue = venue, ''
                if not venue: venue = addr
            sid = seat_id('wa', r['dist'])
            early = 'Early Polling Place' in venue
            g = geocode('WA', venue, addr, sub, pc)
            if not g or not sid: continue
            out.setdefault(sid, {'o': [], 'e': []})['e' if early else 'o'].append({'name': venue, 'booth': venue, 'lon': g[0], 'lat': g[1], 'est': 0, 'how': g[2], 'se': g[3], 'addr': fmt_addr(addr, sub)})
    return out

def nt():
    txt = subprocess.run(['pdftotext', '-layout', up('*Northern-Territory-Polling*'), '-'], capture_output=True, text=True).stdout
    lines = txt.split('\n')
    def table(title, stop):
        i = next(k for k, l in enumerate(lines) if title in l)
        rows = []
        for l in lines[i + 1:]:
            if stop(l): break
            m = re.match(r'^([A-Z][A-Za-z ]+?)\s{2,}(.+)$', l)
            if m and m.group(1).strip() not in ('Voting centre', 'Early voting centre'): rows.append((m.group(1).strip(), m.group(2).strip()))
        return rows
    day = table('Table 8:', lambda l: 'find my nearest' in l)
    early = {n for n, _ in table('Table 4:', lambda l: 'Table 4 provides' in l)}
    polys = game_polys('nt')
    out = {}
    for name, loc in day:
        venue, _, addr = loc.partition(' – ')
        if not addr: venue, _, addr = loc.partition(', ')
        sub = name if name not in ('Darwin City', 'Palmerston City') else name.split()[0]
        g = geocode('NT', venue, addr, sub)
        if not g: continue
        sid = seat_id('nt', name)
        if not sid:
            # the division whose outline the venue falls in, on the main map or an inset
            for k in ('darwin', 'alice', 'main'):
                xy = project('nt', k, g[0], g[1])
                if not xy: continue
                hit = [s for s, ps in polys.items() if k in ps and ps[k].contains(Point(xy))]
                if hit: sid = hit[0]; break
        if not sid: continue
        rec = {'name': venue.strip(), 'booth': name, 'lon': g[0], 'lat': g[1], 'est': 0, 'how': g[2], 'se': g[3], 'addr': fmt_addr(addr, sub)}
        out.setdefault(sid, {'o': [], 'e': []})['o'].append(rec)
        if name in early: out[sid]['e'].append({**rec, 'name': f"{venue.strip()} (EVC)"})
    return out

def nsw():
    # no state list: every AEC polling place and pre-poll centre in New South Wales, put in the state
    # district whose real boundary it stands in
    out = {}
    polys_ = REAL.get('nsw', {})
    from shapely.strtree import STRtree
    ids = list(polys_); tree = STRtree([polys_[i] for i in ids])
    seen = set()
    for g in [x for x in GAZ if x['st'] == 'NSW' and x.get('status') != 'Abolition']:
        k = (g['kind'], g['prem'].lower(), round(g['lon'], 4), round(g['lat'], 4))
        if k in seen: continue
        seen.add(k)
        pt = Point(g['lon'], g['lat'])
        hit = [ids[i] for i in tree.query(pt) if polys_[ids[i]].contains(pt)]
        if not hit: continue
        rec = {'name': g['prem'] or g['pp'], 'booth': g['pp'], 'lon': g['lon'], 'lat': g['lat'], 'est': g['est'] if g['kind'] == 'o' else 0, 'addr': fmt_addr(g['addr'], g['loc'])}
        if g['kind'] == 'e': rec['name'] = f"{rec['name']} (PPVC)"
        out.setdefault(hit[0], {'o': [], 'e': []})[g['kind']].append(rec)
    return out

def base(n): return re.sub(r'\s*\((Pre-Poll|Early Voting|EVC|JEVC|JVC)\)|^Returning Office,\s*', '', n).strip().lower()
def fmt_addr(addr, sub):
    t = lambda x: re.sub(r"\b([A-Za-z])([A-Za-z']*)", lambda m: m.group(1).upper() + m.group(2).lower(), x or '').replace("'S", "'s")
    a = clean(addr); su = clean(sub)
    a = t(a) if a.isupper() else a
    return ', '.join(x for x in (a, t(su)) if x)
def dedupe(bs):
    seen = {}
    res = []
    spots = set()
    for b in sorted(bs, key=lambda b: -b.get('est', 0)):
        k = (base(b['name']), round(b['lon'], 4), round(b['lat'], 4))
        if k in spots: continue
        spots.add(k)
        n = b['name']
        if n in seen:
            seen[n] += 1
            n = f"{n} ({b['booth']})" if b.get('booth') and b['booth'] != b['name'] else f"{n} {seen[n]}"
        else: seen[n] = 1
        res.append({**b, 'name': n})
    return res

FED = {}
for fn_ in glob.glob('/home/claude/dl/ae/Data/Maps/2025/Electorates/*_10.geojson'):
    d_ = json.load(open(fn_)); f_ = d_['features'][0] if 'features' in d_ else d_
    sid_ = seat_id('federal', f_['properties']['electorateName'])
    if sid_: FED[sid_] = __import__('shapely.geometry', fromlist=['shape']).shape(f_['geometry']).buffer(0.004)
BOUNDS_DIR = os.environ.get('BOUNDS_DIR', '/home/claude/pm/bounds')
REAL = {}
from shapely.geometry import shape as _shape
for jur_ in ('federal', 'vic', 'sa', 'qld', 'wa', 'nt', 'nsw'):
    fn_ = os.path.join(BOUNDS_DIR, ('au_builder' if jur_ == 'federal' else jur_) + '.json')
    if not os.path.exists(fn_): continue
    for f_ in json.load(open(fn_))['features']:
        sid_ = seat_id(jur_, f_['properties']['name'])
        if sid_: REAL.setdefault(jur_, {})[sid_] = _shape(f_['geometry']).buffer(0)
    print('real boundaries', jur_, len(REAL.get(jur_, {})))
DROPPED = {}
result = {}
for jur, fn in (('federal', federal), ('vic', vic), ('sa', sa), ('qld', qld), ('wa', wa), ('nt', nt), ('nsw', nsw)):
    data = fn()
    if jur not in ('federal', 'nsw'):
        nm = {x['id']: re.sub(r'[^A-Z]', '', x['name'].upper()) for x in seats(jur)}
        same = other = unk = 0
        for sid_, v_ in data.items():
            for b_ in v_['o']:
                se_ = re.sub(r'[^A-Z]', '', (b_.get('se') or '').upper())
                if not se_: unk += 1
                elif se_ == nm.get(sid_): same += 1
                else: other += 1
        print(f'{jur}: election-day venues whose address G-NAF puts in the same district {same}, a neighbouring one {other}, not by address {unk}')
    MANY = {}
    for v in data.values():
        for k in {(round(b['lon'], 3), round(b['lat'], 3)) for b in v['o'] + v['e']}: MANY[k] = MANY.get(k, 0) + 1
    polys = game_polys(jur)
    result[jur] = {}
    n_seat = n_ord = n_pre = 0
    n_drop = [0]
    for sid, v in data.items():
        o, e = dedupe(v['o']), dedupe(v['e'])
        allb = o + e
        if not allb or sid not in polys: continue
        def fit_all(bs):
            pos, offs = {}, []
            ll = [(b['lon'], b['lat']) for b in bs]
            keys = [k for k in polys[sid] if k in BG[jur]['fit']]
            main_off = raw_off(jur, polys[sid]['main'], ll, 'main') if 'main' in keys else [0.0] * len(bs)
            for key in keys:
                poly = polys[sid][key]
                if key == 'main': use = [True] * len(bs)
                else:
                    # an inset can show just part of a big seat: a venue in the seat on the main map but
                    # well away from the inset's piece of it isn't drawn there
                    io = raw_off(jur, poly, ll, key)
                    use = [a <= 0.35 or m > 0.35 for a, m in zip(io, main_off)]
                p = place_on_map(jur, poly, ll, key, use)
                if not p: continue
                pos[key] = [a for a, _ in p]
                offs.append([d for (q, d) in p if True])
            # inside the seat in any panel it is drawn in
            return pos, [min(c) for c in zip(*offs)] if offs else [0.0] * len(bs)
        pos, off = fit_all(allb)
        # a venue well outside the seat is a neighbouring seat's (the city early voting centres
        # take votes for many seats; a district's list names the joint venues next door): it can't be
        # pinned where it really is, so it is left off, keeping at least two booths and one centre
        rb = REAL.get(jur, {}).get(sid)
        if rb is not None:
            # the seat's real boundary decides. A venue a little over the line is a joint venue the
            # commission lists for this seat too, and stays (pinned where it really is); a hub that takes
            # votes for many seats, or one well away, is left off
            size = math.sqrt(rb.area) * 100
            def km_out(b): return rb.distance(Point(b['lon'], b['lat'])) * 100
            dist = [km_out(b) for b in allb]
            keep = []
            for i, (b, dk) in enumerate(zip(allb, dist)):
                hub = MANY.get((round(b['lon'], 3), round(b['lat'], 3)), 1) >= 4
                early = i >= len(o)
                if dk <= 0.3: keep.append(True)
                elif hub: keep.append(False)
                else: keep.append(dk <= (max(1.0, 0.1 * size) if early else max(1.5, 0.15 * size)))
            off = dist
        elif jur in ('federal', 'nsw'):
            keep = [d <= 0.05 for d in off]
        else:
            keep = [not ((MANY.get((round(b['lon'], 3), round(b['lat'], 3)), 1) >= 4 and d > 0.05) or d > 1.2) for b, d in zip(allb, off)]
            keep = [k and (i < len(o) or d <= 0.05) for i, (k, d) in enumerate(zip(keep, off))]
        for kind, lo, hi, need in (('o', 0, len(o), 2), ('e', len(o), len(allb), 1)):
            idx = list(range(lo, hi))
            if idx and sum(keep[i] for i in idx) < need:
                for i in sorted(idx, key=lambda i: off[i])[:need]: keep[i] = True
        if not all(keep):
            n_drop[0] += keep.count(False)
            DROPPED.setdefault(jur, {})[sid] = [(allb[i]['name'], round(off[i], 3)) for i in range(len(allb)) if not keep[i]]
            no = len(o)
            o = [b for i, b in enumerate(o) if keep[i]]
            e = [b for i, b in enumerate(e) if keep[no + i]]
            allb = o + e
            pos, _ = fit_all(allb)
        def row(b, i):
            return [b['name'], round(b['lon'], 6), round(b['lat'], 6), int(b.get('est', 0)), {k: v[i] for k, v in pos.items() if v[i] is not None}, b.get('addr', '')]
        result[jur][sid] = {'o': [row(b, i) for i, b in enumerate(o)], 'e': [row(b, len(o) + i) for i, b in enumerate(e)]}
        n_seat += 1; n_ord += len(o); n_pre += len(e)
    print(f'{jur}: {n_seat} seats, {n_ord} election-day venues, {n_pre} early voting centres, {n_drop[0]} outside their seat left off')
json.dump(DROPPED, open('/tmp/dropped.json', 'w'), indent=0)
json.dump(MISSES, open('/tmp/misses.json', 'w'), indent=0)
print('geocoded (venue, suburb only, missed):', STATS)
out = {'booths': result, 'source': 'Polling places by venue: AEC (federal, and New South Wales by location), VEC 2026, ECSA 2026, ECQ 2024, WAEC 2025, NTEC 2024. Placed at the AEC coordinates of the same building where it has one, otherwise at the suburb.'}
json.dump(out, open(os.path.join(DATA, 'geoView.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
print('wrote', os.path.getsize(os.path.join(DATA, 'geoView.json')) // 1024, 'KB')
