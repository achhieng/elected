# New Zealand's voting places, by venue, and the electorates' outlines for the street map.
#
#   python3 -I scripts/geo/nzbooths.py <repo> <nz-voting-place-voronoi checkout> <bounds dir with nz.json>
#
# The places and their votes are the Electoral Commission's for the 2023 general election, the one the
# game's 72 electorates come from (via github.com/ariedotcodotnz/nz-voting-place-voronoi, which mirrors
# them unchanged): candidate-votes-by-voting-place-N.csv gives every voting place each electorate's
# voters used and the votes cast there; voting-place-coordinates.csv gives each place's address and
# coordinates. The general electorates' outlines are that project's 2023 outlines (the meshblocks whose
# voters used each electorate's own voting places), clipped to LINZ's coastline; the Māori electorates'
# are Stats NZ's (the 2025 review's, the latest at hand). Adds booths.nz to src/data/geoView.json and
# writes <bounds out dir>/nz.json.
import csv, json, os, re, sqlite3, sys, glob
from shapely import wkb
from shapely.geometry import Polygon, MultiPolygon, mapping, shape, Point
from shapely.ops import unary_union, transform
import shapely

ROOT, SRC, OUT = sys.argv[1:4]
DATA = os.path.join(ROOT, 'src', 'data')
D23 = os.path.join(SRC, 'data', '2023')
def norm(s): return re.sub(r'[^a-z0-9]', '', (s or '').lower().replace('ā', 'a').replace('ē', 'e').replace('ī', 'i').replace('ō', 'o').replace('ū', 'u'))

seats = json.load(open(os.path.join(DATA, 'nzSeats.json')))
seats = seats if isinstance(seats, list) else list(seats.values())
SEAT = {norm(s['name']): s['id'] for s in seats if not s.get('list')}

# ---------------------------------------------------------------- where each place is
coords = {}
with open(glob.glob(os.path.join(D23, 'voting-place-coordinates*.csv'))[0], encoding='utf-8-sig') as f:
    for r in csv.DictReader(f):
        try: lon, lat = float(r['WSG84 Longitude']), float(r['WSG84 Latitude'])
        except Exception: continue
        k = (norm(r['Voting Place Suburb']), norm(r['Voting Place Address']))
        coords[k] = (lon, lat, r['Voting Place Address'].strip(), r['Voting Place Suburb'].strip())
by_addr = {}
for (sub, ad), v in coords.items(): by_addr.setdefault(ad, []).append(v)

def split_name(addr, suburb):
    """'St Mary's College, 11 New Street' -> ('St Mary's College', '11 New Street, Ponsonby')."""
    parts = [p.strip() for p in re.sub(r'\s+', ' ', addr).split(',')]
    # the venue is everything before the first part that starts with a street number
    i = next((k for k, p in enumerate(parts) if k > 0 and re.match(r'^(\d|Corner|Cnr|Unit|Shop|Level)', p, re.I)), len(parts))
    venue = ', '.join(parts[:max(1, i)]) if i < len(parts) else parts[0]
    rest = ', '.join(parts[max(1, i):] if i < len(parts) else parts[1:])
    return venue, ', '.join(x for x in (rest, suburb) if x)

# ---------------------------------------------------------------- each electorate's places and votes
out = {}
missing = 0
MISS = []
for fn in sorted(glob.glob(os.path.join(D23, 'party-votes-by-voting-place-*.csv')), key=lambda p: int(re.search(r'-(\d+)\.csv$', p).group(1))):
    rows = list(csv.reader(open(fn, encoding='utf-8-sig')))
    name = re.sub(r'\s+\d+$', '', rows[1][0].split('\n')[0].strip()).strip()
    sid = SEAT.get(norm(name))
    if not sid:
        print('no seat for', name); continue
    kind = None
    o, e = [], []
    for r in rows[3:]:
        if not r or not r[0].strip() and len(r) < 3: continue
        head = r[0].strip()
        if len(r) == 1 or (len(r) >= 2 and not r[1].strip() and not any(x.strip() for x in r[2:])):
            if 'Advance' in head: kind = 'e'
            elif 'Voting Places' in head: kind = 'o'
            continue
        if kind is None or head.startswith('Taken in') or 'Total' in (r[1] if len(r) > 1 else ''): continue
        if len(r) < 4: continue
        sub, addr = head, r[1].strip()
        try: total = int(r[-2])
        except Exception: continue
        hit = coords.get((norm(sub), norm(addr)))
        if not hit:
            c = by_addr.get(norm(addr))
            hit = c[0] if c and len(c) == 1 else None
        if not hit:
            missing += 1; MISS.append((name, sub, addr)); continue
        venue, address = split_name(hit[2], hit[3])
        (e if kind == 'e' else o).append({'name': venue + (' (Advance)' if kind == 'e' else ''), 'lon': hit[0], 'lat': hit[1], 'est': total, 'addr': address})
    out[sid] = {'o': o, 'e': e}

def dedupe(bs):
    seen = {}; res = []
    for b in sorted(bs, key=lambda b: -b['est']):
        n = b['name']
        if n in seen:
            seen[n] += 1
            n = f"{b['name']} ({b['addr'].split(',')[-1].strip()})"
            if n in seen: n = f"{b['name']} {seen[b['name']]}"
        seen[n] = seen.get(n, 1)
        res.append({**b, 'name': n})
    return res

booths = {}
for sid, v in out.items():
    o, e = dedupe(v['o']), dedupe(v['e'])
    if len(o) < 2: continue
    row = lambda b: [b['name'], round(b['lon'], 6), round(b['lat'], 6), int(b['est']), {}, b['addr']]
    booths[sid] = {'o': [row(b) for b in o], 'e': [row(b) for b in e]}
print('nz:', len(booths), 'electorates,', sum(len(v['o']) for v in booths.values()), 'election-day places,', sum(len(v['e']) for v in booths.values()), 'advance places;', missing, 'rows with no coordinates')
import random; [print('  miss', m) for m in random.Random(1).sample(MISS, min(15, len(MISS)))]
gv_path = os.path.join(DATA, 'geoView.json')
gv = json.load(open(gv_path))
gv['booths']['nz'] = booths
gv['source'] += ' New Zealand: Electoral Commission, 2023 general election voting places and votes.'
json.dump(gv, open(gv_path, 'w'), separators=(',', ':'), ensure_ascii=False)

# ---------------------------------------------------------------- outlines
# <bounds out dir>/nz.json is built beforehand by scripts/geo/nzbounds.sh: Stats NZ's General Electorates
# 2020 (the boundaries the 2023 election was fought on) and its Māori electorates, clipped to LINZ's
# coastline and simplified with shared borders kept shared (mapshaper), so every electorate is whole.
feats = [(f['properties']['name'], shape(f['geometry'])) for f in json.load(open(os.path.join(OUT, 'nz.json')))['features']]

# ---------------------------------------------------------------- keep each electorate's own places
# An electorate's return lists every place its voters used, including ones across the country (voters
# can vote anywhere, as an ordinary vote at an out-of-electorate place). Keep the places inside the
# electorate, or within 2 km of its edge; the rest are a handful of votes each.
from shapely.prepared import prep
shp = {norm(n): prep(g.buffer(0.02)) for n, g in feats if not g.is_empty}
sname = {s['id']: norm(s['name']) for s in seats}
kept = dropped = 0
for sid, v in booths.items():
    p = shp.get(sname[sid])
    if not p: continue
    for k in ('o', 'e'):
        keep = [b for b in v[k] if p.contains(Point(b[1], b[2]))]
        dropped += len(v[k]) - len(keep); kept += len(keep); v[k] = keep
gv = json.load(open(gv_path)); gv['booths']['nz'] = booths
json.dump(gv, open(gv_path, 'w'), separators=(',', ':'), ensure_ascii=False)
print('kept', kept, 'places inside their electorate; dropped', dropped, 'out-of-electorate ones;',
      'fewest:', sorted((len(v['o']), sid) for sid, v in booths.items())[:4])
