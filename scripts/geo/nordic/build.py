# The Nordic parliaments (Norway's Storting, Sweden's Riksdag, Denmark's Folketing): every member's
# place in each multi-member constituency, with the real members in list order, the last general
# election's vote by constituency, and the constituency map from the Wikimedia Commons maps.
#
#   python3 build.py   (reads the *.txt files here and the SVGs in SRC; writes src/data/nordic/)
import json, math, os, re, sys, unicodedata
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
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
URBAN = {'Helsinki', 'Oslo', 'Stockholm Municipality', 'Göteborg Municipality', 'Malmö Municipality', 'Copenhagen'}
SUBURB = {'Uusimaa', 'Pirkanmaa', 'Varsinais-Suomi', 'Akershus', 'Stockholm County', 'Greater Copenhagen', 'North Zealand', 'Hordaland', 'Sør-Trøndelag', 'Skåne S', 'Uppsala', 'Halland', 'Västra Götaland W', 'Rogaland', 'East Jutland'}
REMOTE = {'Lapland', 'Oulu', 'Savo-Karelia', 'Åland', 'Finnmark', 'Troms', 'Nordland', 'Sogn og Fjordane', 'Nord-Trøndelag', 'Hedmark', 'Oppland', 'Norrbotten', 'Jämtland', 'Västerbotten', 'Gotland', 'Bornholm', 'Faroe Islands', 'Greenland', 'West Jutland', 'North Jutland', 'Dalarna', 'Värmland'}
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

# electors per member (the national roll over the seats): each place carries its share of its constituency's ballots
ENROL = {'no': 24000, 'se': 22300, 'dk': 24000, 'fi': 22500, 'kh': 77700}

def lean_sort(ms, order):
    return sorted(ms, key=lambda m: order.index(m[0]) if m[0] in order else 99)

def build(cc, results, mem, idmap, shapes, scale, crop, names_svg, pv_order=False, insets=(), R=4.6, fs=11, pad=(0, 0, 0, 0), ORIG=None):
    """pad: extra room (left, top, right, bottom) in output units around the crop, for insets and blocks out to sea."""
    from shapely.affinity import affine_transform
    from shapely.geometry import box as sbox
    from layout import place, fit
    seats, geo_seats, backdrop = [], {}, {}
    x0, y0 = crop[0], crop[1]
    W, H = (crop[2] - crop[0]) * scale + pad[0] + pad[2], (crop[3] - crop[1]) * scale + pad[1] + pad[3]
    G = {}
    for name in mem:
        G[name] = affine_transform(shapes[names_svg.get(name, name)], [scale, 0, 0, scale, -x0 * scale + pad[0], -y0 * scale + pad[1]])
    in_inset = {n: ins for ins in insets for n in ins['members']}
    panels, IG = [], {}
    for ins in insets:
        ms = [G[n] for n in ins['members']]
        u = unary_union(ms)
        bx0, by0, bx1, by1 = u.bounds
        m = ins.get('margin', 0.12)
        dx, dy = (bx1 - bx0) * m + 4, (by1 - by0) * m + 4
        view = sbox(bx0 - dx, by0 - dy, bx1 + dx, by1 + dy)
        T, s = fit([view], ins['rect'], pad=0)
        for n in ins['members']: IG[n] = affine_transform(G[n], T)
        ctx = [affine_transform(G[n].intersection(view), T) for n in G if n not in ins['members'] and G[n].intersects(view)]
        ctx += [affine_transform(g.intersection(view), T) for g in ins.get('extra', []) if g.intersects(view)]
        r = ins['rect']
        panels.append({'id': ins['id'], 'name': ins['name'], 'rect': list(r), 'frame': list(r), 'seats': [],
                       'land': to_d(unary_union(ctx), 0.4) if ctx else '', 'src': [round(v, 1) for v in (bx0 - dx, by0 - dy, bx1 - bx0 + 2 * dx, by1 - by0 + 2 * dy)]})
    # the circles are one size across a map, sized so they read the same on screen whatever the map's height
    f = max(1.0, min(1.5, max(W, H) / 1050))
    R, fs = R * f, fs * f
    units = []
    for name, ms in mem.items():
        ins = in_inset.get(name)
        units.append({'id': name, 'name': name, 'k': len(ms), 'geom': IG[name] if ins else G[name], 'within': (ins['rect'][0], ins['rect'][1] + 34, ins['rect'][0] + ins['rect'][2], ins['rect'][1] + ins['rect'][3]) if ins else None})
    lay = place(units, R, fs, (0, 0, W, H), keepout=[(r[0], r[1], r[0] + r[2], r[1] + r[3]) for r in (i['rect'] for i in insets)])
    # an inset's blocks may not sit outside it, but main blocks keep out of insets: lay those out against their own panel
    ORIG = ORIG or {'Jacob Harris': 'BP', 'Emilie Schytte': 'BP', 'Nadja Natalie Isaksen': 'BP', 'Cecilie Liv Hansen': 'LA', 'Preben Bang Henriksen': 'LIB'}
    for name, ms in mem.items():
        g = G[name]
        eid = slug(name)
        k = len(ms)
        byp = {}
        for p, n, pv in ms: byp.setdefault(idmap[p], []).append((n, pv))
        if pv_order:
            for v in byp.values(): v.sort(key=lambda x: -(x[1] or 0))
        prim = results[name]
        cls, dm = demo(name)
        L = lay[name]
        order = sorted(byp, key=lambda p: (-len(byp[p]), p))
        slot = 0
        elected = sorted([ORIG.get(n, p) for p in order for n, _ in byp[p]], key=lambda p: (-len(byp.get(p, [])), p))
        for p in order:
            for rank, (n, pv) in enumerate(byp[p]):
                slot += 1
                sid = f'{eid}-{slot}'
                top = sorted(prim.items(), key=lambda x: -x[1])
                st = cc.upper() if name not in ('Faroe Islands', 'Greenland', 'Åland') else {'Faroe Islands': 'FO', 'Greenland': 'GL', 'Åland': 'AX'}[name]
                seats.append({
                    'id': sid, 'name': name, 'state': st,
                    'cls': cls, 'region': name, 'area': name, 'enrolment': ENROL.get(cc, 0), 'holder': p, 'primaries': prim,
                    'tcp': [{'party': top[0][0], 'pct': 50 + (top[0][1] - top[1][1]) / 2}, {'party': top[1][0], 'pct': 50 - (top[0][1] - top[1][1]) / 2}],
                    'tppAlp': 50, 'nonClassic': True, 'estimated': [], 'demo': dm,
                    'electorate': name, 'slot': slot, 'members': k, 'elected': elected, 'member': '' if n == '?' else n, 'listRank': rank + 1, **({'pv': pv} if pv else {}),
                })
                x, y = L['slots'][slot - 1]
                geo_seats[sid] = {'main': circle(x, y, L['r']), 'insets': {}, 'label': {'main': [x, y]}}
        ins = in_inset.get(name)
        backdrop[eid] = {'main': to_d(g, 0.35), 'insets': {ins['id']: to_d(IG[name], 0.35)} if ins else {}, 'label': {'main': L['tag']}, 'name': name,
                         'r': L['r'], 'fs': L['fs'], 'slots': L['slots'], 'tag': L['tag'], 'lead': L['lead'], 'box': L['box'], 'anchor': L['anchor'], **({'panel': ins['id']} if ins else {})}
    return seats, {'width': round(W, 1), 'height': round(H, 1), 'panels': panels, 'seats': geo_seats, 'backdrop': backdrop, 'source': ''}

def shapes_by(f, layer, pick, tag=''):
    """(cached in /tmp by file, layer and tag: parsing the Commons maps is the slow part)"""
    import pickle, hashlib
    ck = '/tmp/shapes-' + hashlib.md5((f + layer + tag + str(os.path.getmtime(f))).encode()).hexdigest() + '.pkl'
    if tag and os.path.exists(ck): return pickle.load(open(ck, 'rb'))
    out = _shapes_by(f, layer, pick)
    if tag: pickle.dump(out, open(ck, 'wb'))
    return out

def _shapes_by(f, layer, pick):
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
no_shapes = shapes_by(f'{SRC}/837b000e-Stortingsvalget_2025.svg', 'Constituencies', lambda lab, bb, e: NO_PATH.get(e.id), 'no')
# Oslo: only the real city by Akershus, not the old enlarged copy in the top corner
no_shapes['Oslo'] = unary_union([p for p in (no_shapes['Oslo'].geoms if hasattr(no_shapes['Oslo'], 'geoms') else [no_shapes['Oslo']]) if p.centroid.y > 300])
no_mem = {k: [(p, n, pv) for p, n, pv in v] for k, v in members('no_members.txt').items()}
NO_INSETS = [{'id': 'oslofjord', 'name': 'Oslo and the Oslofjord', 'members': ['Oslo', 'Akershus', 'Østfold', 'Vestfold'], 'rect': (520, 600, 505, 670), 'margin': 0.06}]
seats, geo = build('no', no_res, no_mem, NO_ID, no_shapes, 1.7, (0, 0, 608, 756), {}, insets=NO_INSETS)
json.dump(seats, open(f'{OUT}/noSeats.json', 'w'), ensure_ascii=False)
geo['source'] = 'Wikimedia Commons, Stortingsvalget 2025 (constituency map); Oslo and the Oslofjord enlarged'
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
    # the three cities: their real outlines on the map, not the enlarged copies beside it (the game draws its own insets)
    if city and (bb[2] - bb[0]) >= 40: return None
    return n
se_shapes = shapes_by(f'{SRC}/e7ba074f-Riksdagsvalet_2026.svg', 'Constituencies', se_pick, 'se2')
SE_INSETS = [
    {'id': 'stockholm', 'name': 'Stockholm', 'members': ['Stockholm County', 'Stockholm Municipality'], 'rect': (838, 740, 410, 480), 'margin': 0.05},
    {'id': 'goteborg', 'name': 'Göteborg and Västra Götaland', 'members': ['Göteborg Municipality', 'Västra Götaland W', 'Västra Götaland N', 'Västra Götaland S', 'Västra Götaland E'], 'rect': (4, 700, 400, 520), 'margin': 0.04},
    {'id': 'skane', 'name': 'Skåne and Malmö', 'members': ['Malmö Municipality', 'Skåne W', 'Skåne S', 'Skåne NE'], 'rect': (748, 1245, 500, 305), 'margin': 0.04},
]
seats, geo = build('se', se_res, members('se_members.txt'), SE_ID, se_shapes, 1.75, (40, 45, 562, 860), {}, insets=SE_INSETS, pad=(340, 0, 0, 130))
json.dump(seats, open(f'{OUT}/seSeats.json', 'w'), ensure_ascii=False)
geo['source'] = 'Wikimedia Commons, Riksdagsvalet 2026 (constituency map); Stockholm, Göteborg and Skåne enlarged'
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
dk_shapes = shapes_by(f'{SRC}/81c82b5f-2026_Danish_Election_by_Bloc_1.svg', 'Storkredse', dk_pick, 'dk')
for lay, n in (('GL', 'Greenland'), ('FØ', 'Faroe Islands')):
    dk_shapes.update(shapes_by(f'{SRC}/81c82b5f-2026_Danish_Election_by_Bloc_1.svg', lay, lambda lab, bb, e, n=n: n, 'dk' + lay))
seats, geo = build('dk', dk_res, dk_mem, DK_ID, dk_shapes, 2.0, (0, 0, 510, 412), {}, pv_order=True, pad=(0, 0, 300, 0))
json.dump(seats, open(f'{OUT}/dkSeats.json', 'w'), ensure_ascii=False)
geo['source'] = 'Wikimedia Commons, 2026 Danish election by bloc (storkredse); Copenhagen, Greater Copenhagen and Bornholm enlarged; Greenland and the Faroe Islands'
json.dump(geo, open(f'{OUT}/dkGeo.json', 'w'), ensure_ascii=False)
print('DK', len(seats), sorted(set(dk_mem) - set(dk_shapes)))

# ---------------- Finland (the Eduskunta: 200 members from 13 electoral districts, D'Hondt, no levelling seats)
FI_P = ['LIB', 'PS', 'ALP', 'KESK', 'GRN', 'VAS', 'SFP', 'KD', 'LIIK']
FI_ID = {'KOK': 'LIB', 'PS': 'PS', 'SDP': 'ALP', 'KESK': 'KESK', 'VIHR': 'GRN', 'VAS': 'VAS', 'SFP': 'SFP', 'KD': 'KD', 'LIIK': 'LIIK', 'ÅL': 'ALAND', 'IND': 'IND'}
fi_res = {}
for line in open(os.path.join(HERE, 'fi2023.txt'), encoding='utf8'):
    if line.startswith('#'): continue
    f = line.strip().split('|')
    if f[0] == 'Åland': fi_res[f[0]] = {'ALAND': 85.57, 'OTH': 14.43}; continue
    v = dict(zip(FI_P, [float(x.split(';')[0]) for x in f[2:11]]))
    v['OTH'] = round(100 - sum(v.values()), 2)
    fi_res[f[0]] = v
FI_BOX = {'Lapland': (523, 66), 'Oulu': (761, 1152), 'Vaasa': (371, 1866), 'Savo-Karelia': (1086, 1893), 'Central Finland': (800, 2018), 'Southeast Finland': (1106, 2348), 'Satakunta': (396, 2393),
          'Pirkanmaa': (561, 2348), 'Häme': (650, 2566), 'Varsinais-Suomi': (328, 2746), 'Uusimaa': (587, 2853), 'Helsinki': (893, 3017), 'Åland': (92, 2902)}
def fi_pick(lab, bb, e):
    for n, b in FI_BOX.items():
        if abs(bb[0] - b[0]) < 2 and abs(bb[1] - b[1]) < 2: return n
    return None
fi_shapes = shapes_by(f'{SRC}/045beff2-2023_Finnish_election.svg', 'Valgkredse', fi_pick, 'fi')
# Uusimaa surrounds Helsinki: cut the city out of it
fi_shapes['Uusimaa'] = fi_shapes['Uusimaa'].difference(fi_shapes['Helsinki'])
FI_INSETS = [{'id': 'helsinki', 'name': 'Helsinki and Uusimaa', 'members': ['Helsinki', 'Uusimaa'], 'rect': (10, 560, 400, 330), 'margin': 0.05}]
FI_ORIG = {'Timo Vornanen': 'PS', 'Pekka Aittakumpu': 'KESK'}
seats, geo = build('fi', fi_res, members('fi_members.txt'), FI_ID, fi_shapes, 0.52, (60, 40, 1870, 3170), {}, pv_order=True, insets=FI_INSETS, ORIG=FI_ORIG)
json.dump(seats, open(f'{OUT}/fiSeats.json', 'w'), ensure_ascii=False)
geo['source'] = 'Wikimedia Commons, 2023 Finnish parliamentary election (electoral districts); Helsinki and Uusimaa enlarged'
json.dump(geo, open(f'{OUT}/fiGeo.json', 'w'), ensure_ascii=False)
print('FI', len(seats), sorted(set(fi_res) - set(fi_shapes)))

# ---------------- Cambodia (the National Assembly: 125 members from 25 provinces, D'Hondt)
KH_IDX = {0: 'Kampong Chhnang', 1: 'Phnom Penh', 2: 'Prey Veng', 3: 'Svay Rieng', 4: 'Kampong Speu', 5: 'Kampot', 6: 'Kandal', 7: 'Koh Kong', 8: 'Koh Kong', 9: 'Preah Sihanouk', 10: 'Preah Sihanouk', 11: 'Takeo',
          12: 'Kep', 13: 'Battambang', 14: 'Pursat', 15: 'Pailin', 16: 'Banteay Meanchey', 17: 'Kampong Thom', 18: 'Preah Vihear', 19: 'Siem Reap', 20: 'Oddar Meanchey', 21: 'Kampong Cham', 22: 'Tboung Khmum',
          23: 'Kratie', 24: 'Mondulkiri', 25: 'Ratanakiri', 26: 'Stung Treng'}
def kh_shapes_():
    import pickle
    ck = '/tmp/shapes-kh.pkl'
    if os.path.exists(ck): return pickle.load(open(ck, 'rb'))
    svg = SVG.parse(f'{SRC}/2432586d-2023_Cambodian_general_election_by_province.svg', reify=True)
    F = {'#002029', '#01556d', '#008cb4', '#000405', '#01b2e6', '#00a7d7', '#272c30'}
    out, i = {}, 0
    for e in svg.select():
        if isinstance(e, Path) and e.fill is not None and str(e.fill.hex).lower()[:7] in F:
            bb = e.bbox()
            if bb and max(bb[2] - bb[0], bb[3] - bb[1]) > 30:
                n = KH_IDX.get(i)
                if n:
                    g = polys(e)
                    out[n] = g if n not in out else unary_union([out[n], g])
                i += 1
    # Battambang surrounds Pailin, and Kandal surrounds Phnom Penh
    out['Battambang'] = out['Battambang'].difference(out['Pailin'])
    out['Kandal'] = out['Kandal'].difference(out['Phnom Penh'])
    pickle.dump(out, open(ck, 'wb'))
    return out
kh_shapes = kh_shapes_()
kh_mem = members('kh_members.txt')
# the vote by province: the latent vote (the 2022 commune elections, the last the Candlelight Party contested:
# CPP 74.3%, Candlelight 22.3%, FUNCINPEC 1.3%), leaning to how each province voted in 2023
KH_NAT = {'LIB': 73.6, 'ALP': 20.5, 'NPP': 2.0, 'FUN': 1.3, 'KWP': 0.8, 'KNUP': 0.6, 'GRN': 0.5, 'OTH': 0.7}
kh_res = {}
KH_OPP = {'Phnom Penh': 1.5, 'Kandal': 1.3, 'Kampong Cham': 1.3, 'Prey Veng': 1.2, 'Kampong Thom': 1.2, 'Tboung Khmum': 1.15, 'Takeo': 1.1, 'Siem Reap': 1.1, 'Battambang': 1.05, 'Kampong Speu': 1.0, 'Kampot': 1.0, 'Svay Rieng': 0.8,
          'Banteay Meanchey': 0.9, 'Kampong Chhnang': 0.9, 'Pursat': 0.7, 'Kratie': 0.9, 'Preah Sihanouk': 0.8, 'Koh Kong': 0.6, 'Mondulkiri': 0.5, 'Ratanakiri': 0.5, 'Stung Treng': 0.5, 'Preah Vihear': 0.5, 'Oddar Meanchey': 0.6, 'Kep': 0.6, 'Pailin': 0.7}
for name in kh_mem:
    o = KH_OPP[name]
    v = {p: x * (o if p != 'LIB' else 1) for p, x in KH_NAT.items()}
    v['LIB'] = 100 - sum(x for p, x in v.items() if p != 'LIB')
    kh_res[name] = {p: round(x, 2) for p, x in v.items()}
KH_INSETS = [{'id': 'phnompenh', 'name': 'Phnom Penh and Kandal', 'members': ['Phnom Penh', 'Kandal'], 'rect': (750, 505, 255, 255), 'margin': 0.04}]
URBAN.add('Phnom Penh'); SUBURB.update({'Kandal', 'Siem Reap', 'Preah Sihanouk'}); REMOTE.update({'Mondulkiri', 'Ratanakiri', 'Stung Treng', 'Preah Vihear', 'Oddar Meanchey', 'Koh Kong', 'Pailin', 'Kratie'})
seats, geo = build('kh', kh_res, kh_mem, {'CPP': 'LIB', 'FUN': 'FUN'}, kh_shapes, 0.66, (222, 332, 1765, 1508), {}, insets=KH_INSETS, pad=(0, 0, 330, 0))
json.dump(seats, open(f'{OUT}/khSeats.json', 'w'), ensure_ascii=False)
geo['source'] = 'Wikimedia Commons, 2023 Cambodian general election by province; Phnom Penh and Kandal enlarged'
json.dump(geo, open(f'{OUT}/khGeo.json', 'w'), ensure_ascii=False)
print('KH', len(seats), sorted(set(kh_mem) - set(kh_shapes)))
