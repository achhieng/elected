# The Nordic parliaments (Norway's Storting, Sweden's Riksdag, Denmark's Folketing): every member's
# place in each multi-member constituency, with the real members in list order, the last general
# election's vote by constituency, and the constituency map from the Wikimedia Commons maps.
#
#   python3 build.py   (reads the *.txt files here and the SVGs in SRC; writes src/data/nordic/)
import json, math, os, re, sys, unicodedata
from svgelements import SVG, Path, Group, Move, Close, Line
from shapely.geometry import Polygon, MultiPolygon
from shapely.validation import make_valid
from shapely.ops import polylabel, unary_union

SRC = os.environ.get('SRC', '/mnt/user-data/uploads')
OUT = os.path.join(os.path.dirname(__file__), '../../../src/data/nordic')
os.makedirs(OUT, exist_ok=True)
LK = '{http://www.inkscape.org/namespaces/inkscape}label'
HERE = os.path.dirname(os.path.abspath(__file__))

def slug(s):
    s = unicodedata.normalize('NFKD', s.replace('ø', 'o').replace('Ø', 'O').replace('æ', 'ae').replace('Æ', 'Ae').replace('å', 'a'))
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')

def polys(e, step=3):
    rings, cur = [], []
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

def collect(f, layer_want):
    svg = SVG.parse(f, reify=True)
    out = []
    def walk(g, layer, depth=0):
        for e in g:
            if isinstance(e, Group):
                walk(e, (e.values.get(LK) or layer) if depth == 0 else layer, depth + 1)
            elif isinstance(e, Path) and layer == layer_want:
                bb = e.bbox()
                if bb: out.append((e.values.get(LK) or e.id or '', bb, e))
    walk(svg, '')
    return out

def to_d(geom, tol):
    geom = geom.simplify(tol, preserve_topology=True)
    parts = list(geom.geoms) if hasattr(geom, 'geoms') else [geom]
    d = []
    for p in parts:
        if p.is_empty or p.geom_type != 'Polygon' or p.area < tol * tol * 3: continue
        for ring in [p.exterior, *p.interiors]:
            cs = list(ring.coords)[:-1]
            if len(cs) < 3: continue
            d.append('M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in cs) + 'Z')
    return ''.join(d)

def largest(geom):
    parts = list(geom.geoms) if hasattr(geom, 'geoms') else [geom]
    return max((p for p in parts if p.geom_type == 'Polygon'), key=lambda p: p.area)

def dots(geom, k):
    """k member circles packed inside the constituency's largest piece, around its pole, in rows."""
    big = largest(geom)
    # close up the fjords and inlets so the circles sit in one block
    big = largest(big.buffer(12).buffer(-12))
    c = polylabel(big, tolerance=0.5)
    from shapely.geometry import Point
    hi = min(26.0, math.sqrt(big.area / max(k, 1)) * 1.1)
    best = None
    s = hi
    while s > 5.5:
        inner = big.buffer(-s * 0.45)
        if not inner.is_empty:
            minx, miny, maxx, maxy = inner.bounds
            pts = []
            j = 0
            y = c.y - math.floor((c.y - miny) / (s * 0.9)) * s * 0.9
            while y <= maxy:
                off = (s / 2) if j % 2 else 0
                x = c.x + off - math.floor((c.x + off - minx) / s) * s
                while x <= maxx:
                    if inner.contains(Point(x, y)): pts.append((x, y))
                    x += s
                y += s * 0.9; j += 1
            if len(pts) >= k:
                pts.sort(key=lambda p: (p[0] - c.x) ** 2 + ((p[1] - c.y) * 1.3) ** 2)
                best = sorted(pts[:k], key=lambda p: (round(p[1], 1), p[0]))
                break
        s *= 0.92
    if best is None:
        # too small for its members: a tight grid over the pole
        s = 5.5
        cols = max(1, math.ceil(math.sqrt(k * 1.6)))
        best = [(c.x + ((i % cols) - (cols - 1) / 2) * s, c.y + (i // cols) * s * 0.9) for i in range(k)]
    r = s * 0.44
    top = min(p[1] for p in best)
    return (c.x, top - r - 6), [(x, y, r) for x, y in best], r

def circle(x, y, r):
    return f'M{x + r:.2f} {y:.2f}A{r:.2f} {r:.2f} 0 1 1 {x - r:.2f} {y:.2f}A{r:.2f} {r:.2f} 0 1 1 {x + r:.2f} {y:.2f}Z'

def members(file):
    out = {}
    for line in open(os.path.join(HERE, file), encoding='utf8'):
        if not line.startswith('##'): continue
        _, name, rest = line.split('##', 2)
        ms = []
        for m in rest.strip().split(' / '):
            p, n = m.split(' ', 1)
            pv = None
            mm = re.match(r'(.*) \((\d+)\)$', n)
            if mm: n, pv = mm.group(1), int(mm.group(2))
            ms.append((p, n.strip(), pv))
        out[name.strip()] = ms
    return out

# ---------------------------------------------------------------- demography (rough, by kind of place)
URBAN = {'Oslo', 'Stockholm Municipality', 'Göteborg Municipality', 'Malmö Municipality', 'Copenhagen'}
SUBURB = {'Akershus', 'Stockholm County', 'Greater Copenhagen', 'North Zealand', 'Hordaland', 'Sør-Trøndelag', 'Skåne S', 'Uppsala', 'Halland', 'Västra Götaland W', 'Rogaland', 'East Jutland'}
REMOTE = {'Finnmark', 'Troms', 'Nordland', 'Sogn og Fjordane', 'Nord-Trøndelag', 'Hedmark', 'Oppland', 'Norrbotten', 'Jämtland', 'Västerbotten', 'Gotland', 'Bornholm', 'Faroe Islands', 'Greenland', 'West Jutland', 'North Jutland', 'Dalarna', 'Värmland'}
def demo(name):
    if name in URBAN: return 'inner', {'medianAge': 36, 'renters': 52, 'bornOverseas': 28, 'degree': 52, 'income': 120, 'mining': 0.2, 'agriculture': 0.2}
    if name in SUBURB: return 'outer', {'medianAge': 39, 'renters': 30, 'bornOverseas': 20, 'degree': 40, 'income': 112, 'mining': 1, 'agriculture': 1.2}
    if name in REMOTE: return 'rural', {'medianAge': 45, 'renters': 24, 'bornOverseas': 9, 'degree': 24, 'income': 92, 'mining': 3, 'agriculture': 5}
    return 'provincial', {'medianAge': 43, 'renters': 28, 'bornOverseas': 14, 'degree': 29, 'income': 98, 'mining': 1.5, 'agriculture': 3}

# ---------------------------------------------------------------- the three countries
NO_P = ['ALP', 'LIB', 'HOY', 'SV', 'SP', 'RODT', 'GRN', 'KRF', 'VENS', 'OTH']
NO_ID = {'Ap': 'ALP', 'FrP': 'LIB', 'H': 'HOY', 'SV': 'SV', 'Sp': 'SP', 'R': 'RODT', 'MDG': 'GRN', 'KrF': 'KRF', 'V': 'VENS'}
SE_P = ['ALP', 'LIB', 'SD', 'VANS', 'CEN', 'KD', 'GRN', 'LIBS', 'OTH']
SE_ID = {'S': 'ALP', 'M': 'LIB', 'SD': 'SD', 'V': 'VANS', 'C': 'CEN', 'KD': 'KD', 'MP': 'GRN', 'L': 'LIBS'}
DK_ID = {'A': 'ALP', 'V': 'LIB', 'F': 'GRN', 'I': 'LA', 'O': 'DF', 'M': 'MOD', 'C': 'KF', 'Ø': 'EL', 'B': 'RV', 'Æ': 'DD', 'Å': 'ALT', 'H': 'BP', 'IND': 'IND', 'JF': 'JF', 'SP': 'SAMB', 'IA': 'IA', 'NA': 'NAL'}
DK_NAT = {'ALP': 21.84, 'GRN': 11.58, 'LIB': 10.14, 'LA': 9.37, 'DF': 9.10, 'MOD': 7.70, 'KF': 7.59, 'EL': 6.34, 'RV': 5.81, 'DD': 5.75, 'ALT': 2.57, 'BP': 2.13, 'OTH': 0.07}

def lean_sort(ms, order):
    return sorted(ms, key=lambda m: order.index(m[0]) if m[0] in order else 99)

def build(cc, results, mem, idmap, shapes, scale, crop, names_svg, pv_order=False):
    seats, geo_seats, backdrop = [], {}, {}
    x0, y0 = crop[0], crop[1]
    W, H = (crop[2] - crop[0]) * scale, (crop[3] - crop[1]) * scale
    from shapely.affinity import affine_transform
    for name, ms in mem.items():
        g = shapes[names_svg.get(name, name)]
        g = affine_transform(g, [scale, 0, 0, scale, -x0 * scale, -y0 * scale])
        eid = slug(name)
        k = len(ms)
        # list order inside each party: personal votes where they are published (Denmark), else as listed
        byp = {}
        for p, n, pv in ms: byp.setdefault(idmap[p], []).append((n, pv))
        if pv_order:
            for v in byp.values(): v.sort(key=lambda x: -(x[1] or 0))
        prim = results[name]
        cls, dm = demo(name)
        (lx, ly), circ, r = dots(g, k)
        # places grouped by party, largest party first (the circles read left to right like a chamber)
        order = sorted(byp, key=lambda p: (-len(byp[p]), p))
        slot = 0
        # the parties the voters elected (members who have since left their party count with it)
        ORIG = {'Jacob Harris': 'BP', 'Emilie Schytte': 'BP', 'Nadja Natalie Isaksen': 'BP', 'Cecilie Liv Hansen': 'LA', 'Preben Bang Henriksen': 'LIB'}
        elected = sorted([ORIG.get(n, p) if p == 'IND' else p for p in order for n, _ in byp[p]], key=lambda p: (-len(byp.get(p, [])), p))
        for p in order:
            for rank, (n, pv) in enumerate(byp[p]):
                slot += 1
                sid = f'{eid}-{slot}'
                hold = p if p != 'IND' else 'IND'
                top = sorted(prim.items(), key=lambda x: -x[1])
                seats.append({
                    'id': sid, 'name': name, 'state': cc.upper() if name not in ('Faroe Islands', 'Greenland') else ('FO' if name == 'Faroe Islands' else 'GL'),
                    'cls': cls, 'region': name, 'area': name, 'enrolment': 0, 'holder': hold, 'primaries': prim,
                    'tcp': [{'party': top[0][0], 'pct': 50 + (top[0][1] - top[1][1]) / 2}, {'party': top[1][0], 'pct': 50 - (top[0][1] - top[1][1]) / 2}],
                    'tppAlp': 50, 'nonClassic': True, 'estimated': [], 'demo': dm,
                    'electorate': name, 'slot': slot, 'members': k, 'elected': elected, 'member': n, 'listRank': rank + 1, **({'pv': pv} if pv else {}),
                })
                x, y, rr = circ[slot - 1]
                geo_seats[sid] = {'main': circle(x, y, rr * 0.92), 'insets': {}, 'label': {'main': [round(x, 1), round(y, 1)]}}
        backdrop[eid] = {'main': to_d(g, 0.35), 'insets': {}, 'label': {'main': [round(lx, 1), round(ly, 1)]}, 'r': round(r * 1.6, 1), 'name': name}
    return seats, {'width': round(W, 1), 'height': round(H, 1), 'panels': [], 'seats': geo_seats, 'backdrop': backdrop, 'source': ''}

def shapes_by(f, layer, pick):
    out = {}
    for lab, bb, e in collect(f, layer):
        key = pick(lab, bb, e)
        if not key: continue
        g = polys(e)
        out[key] = g if key not in out else unary_union([out[key], g])
    return out

# ---------------- Norway
no_res = {}
for line in open(os.path.join(HERE, 'no2025.txt'), encoding='utf8'):
    f = line.strip().split('|')
    if len(f) < 21: continue
    v = [float(f[1 + 2 * i]) for i in range(10)]
    no_res[f[0]] = dict(zip(NO_P, v))
NO_PATH = {'path16': 'Finnmark', 'path9-8': 'Troms', 'path10-8': 'Nordland', 'path3-6': 'Nord-Trøndelag', 'path5-4': 'Sør-Trøndelag', 'path21': 'Møre og Romsdal', 'path1-77': 'Sogn og Fjordane',
           'path19-7': 'Hordaland', 'path18': 'Rogaland', 'path7-7': 'Vest-Agder', 'path14-8': 'Aust-Agder', 'path2-1': 'Telemark', 'path12-2': 'Buskerud', 'path17-4': 'Oppland', 'path11-4': 'Hedmark',
           'path13-4': 'Akershus', 'path6-6': 'Vestfold', 'path8-9': 'Østfold', 'path35': 'Oslo'}
no_shapes = shapes_by(f'{SRC}/837b000e-Stortingsvalget_2025.svg', 'Constituencies', lambda lab, bb, e: NO_PATH.get(e.id))
no_mem = {k: [(p, n, pv) for p, n, pv in v] for k, v in members('no_members.txt').items()}
seats, geo = build('no', no_res, no_mem, NO_ID, no_shapes, 1.7, (0, 0, 608, 756), {})
json.dump(seats, open(f'{OUT}/noSeats.json', 'w'), ensure_ascii=False)
geo['source'] = 'Wikimedia Commons, Stortingsvalget 2025 (constituency map); each constituency drawn with its members'
json.dump(geo, open(f'{OUT}/noGeo.json', 'w'), ensure_ascii=False)
print('NO', len(seats))

# ---------------- Sweden
se_res = {}
for line in open(os.path.join(HERE, 'se2026.txt'), encoding='utf8'):
    if line.startswith('#'): continue
    f = line.strip().split('|')
    if len(f) < 11: continue
    se_res[f[0]] = dict(zip(SE_P, [float(x) for x in f[2:11]]))
SE_NAME = {'Östergötlands län': 'Östergötland', 'Örebro län': 'Örebro', 'Västra Götalands läns östra': 'Västra Götaland E', 'Västra Götalands läns västra': 'Västra Götaland W', 'Västra Götalands läns norra': 'Västra Götaland N',
           'Västra Götalands läns södra': 'Västra Götaland S', 'Västmanlands län': 'Västmanland', 'Västernorrlands län': 'Västernorrland', 'Västerbottens län': 'Västerbotten', 'Värmlands län': 'Värmland', 'Uppsala län': 'Uppsala',
           'Södermanlands län': 'Södermanland', 'Stockholms län': 'Stockholm County', 'Skåne läns västra': 'Skåne W', 'Skåne läns södra': 'Skåne S', 'Skåne läns norra och östra': 'Skåne NE', 'Norrbottens län': 'Norrbotten',
           'Kronobergs län': 'Kronoberg', 'Kalmar län': 'Kalmar', 'Jönköpings län': 'Jönköping', 'Jämtlands län': 'Jämtland', 'Hallands län': 'Halland', 'Gävleborgs län': 'Gävleborg', 'Gotlands län': 'Gotland', 'Dalarnas län': 'Dalarna',
           'Blekinge län': 'Blekinge', 'Göteborgs kommun': 'Göteborg Municipality', 'Stockholms kommun': 'Stockholm Municipality', 'Malmö kommun': 'Malmö Municipality'}
def se_pick(lab, bb, e):
    n = SE_NAME.get(lab)
    if not n or bb[0] > 560: return None
    city = n.endswith('Municipality')
    # the three cities: the enlarged insets beside the map, not their dots on it
    if city and (bb[2] - bb[0]) < 40: return None
    return n
se_shapes = shapes_by(f'{SRC}/e7ba074f-Riksdagsvalet_2026.svg', 'Constituencies', se_pick)
seats, geo = build('se', se_res, members('se_members.txt'), SE_ID, se_shapes, 1.75, (40, 45, 562, 860), {})
json.dump(seats, open(f'{OUT}/seSeats.json', 'w'), ensure_ascii=False)
geo['source'] = 'Wikimedia Commons, Riksdagsvalet 2026 (constituency map); the three city constituencies enlarged beside the map'
json.dump(geo, open(f'{OUT}/seGeo.json', 'w'), ensure_ascii=False)
print('SE', len(seats), sorted(set(se_res) - set(se_shapes)))

# ---------------- Denmark
dk_mem = members('dk_members.txt')
# the vote by storkreds: the national vote, leaning towards the parties each storkreds elected
dk_res = {}
for name, ms in dk_mem.items():
    if name == 'Faroe Islands': dk_res[name] = {'JF': 44.91, 'SAMB': 25.19, 'OTH': 29.9}; continue
    if name == 'Greenland': dk_res[name] = {'IA': 29.24, 'NAL': 25.12, 'OTH': 45.64}; continue
    k = len(ms)
    cnt = {}
    for p, n, pv in ms:
        q = DK_ID[p]
        if q == 'IND': q = {'Jacob Harris': 'BP', 'Emilie Schytte': 'BP', 'Nadja Natalie Isaksen': 'BP', 'Cecilie Liv Hansen': 'LA'}.get(n, 'LIB')
        cnt[q] = cnt.get(q, 0) + 1
    v = {p: 0.55 * DK_NAT[p] + 0.45 * 100 * cnt.get(p, 0) / k for p in DK_NAT}
    s = sum(v.values())
    dk_res[name] = {p: round(100 * x / s, 2) for p, x in v.items()}
DK_BOX = [('North Jutland', (15, 5, 225, 160)), ('West Jutland', (7, 123, 131, 258)), ('East Jutland', (97, 136, 257, 271)), ('South Jutland', (5, 235, 145, 378)), ('Funen', (116, 274, 208, 387)),
          ('Zealand', (201, 229, 320, 407)), ('North Zealand', (259, 205, 325, 268)), ('Copenhagen', (313, 168, 500, 285)), ('Greater Copenhagen', (291, 132, 480, 280)), ('Bornholm', (469, 314, 505, 355))]
def dk_pick(lab, bb, e):
    for n, b in DK_BOX:
        if all(abs(round(bb[i]) - b[i]) <= 1 for i in range(4)): return n
    return None
dk_shapes = shapes_by(f'{SRC}/81c82b5f-2026_Danish_Election_by_Bloc_1.svg', 'Storkredse', dk_pick)
for lay, n in (('GL', 'Greenland'), ('FØ', 'Faroe Islands')):
    dk_shapes.update(shapes_by(f'{SRC}/81c82b5f-2026_Danish_Election_by_Bloc_1.svg', lay, lambda lab, bb, e, n=n: n))
seats, geo = build('dk', dk_res, dk_mem, DK_ID, dk_shapes, 2.0, (0, 0, 510, 412), {}, pv_order=True)
json.dump(seats, open(f'{OUT}/dkSeats.json', 'w'), ensure_ascii=False)
geo['source'] = 'Wikimedia Commons, 2026 Danish election by bloc (storkredse); Copenhagen, Greater Copenhagen and Bornholm enlarged; Greenland and the Faroe Islands'
json.dump(geo, open(f'{OUT}/dkGeo.json', 'w'), ensure_ascii=False)
print('DK', len(seats), sorted(set(dk_mem) - set(dk_shapes)))
