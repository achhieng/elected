# Address matching against G-NAF (Geoscape's Geocoded National Address File, through flat-white's
# per-state extracts, reduced by gnafx.py to one row per street address):
#   locality  postcode  street  type  suffix  numFirst  numLast  lot  siteName  building  lat  lon  stateElectorate  fedElectorate  geocodeType
# geocode(state, venue, address, suburb, postcode) gives (lon, lat, how, electorate) or None, trying in turn
#   the street number on that street in that suburb (or a suburb sharing its postcode), the nearest number on
#   the street, a corner of two streets, a named site (a school or a hall G-NAF knows by name), then the
#   middle of the street.
import re, os, statistics
from collections import defaultdict

TYPES = {
    'ST': 'STREET', 'STR': 'STREET', 'RD': 'ROAD', 'AVE': 'AVENUE', 'AV': 'AVENUE', 'DR': 'DRIVE', 'DRV': 'DRIVE', 'CRES': 'CRESCENT', 'CR': 'CRESCENT', 'CRS': 'CRESCENT',
    'PDE': 'PARADE', 'HWY': 'HIGHWAY', 'TCE': 'TERRACE', 'CT': 'COURT', 'PL': 'PLACE', 'BVD': 'BOULEVARD', 'BLVD': 'BOULEVARD', 'BVDE': 'BOULEVARD', 'CCT': 'CIRCUIT',
    'LN': 'LANE', 'GR': 'GROVE', 'GV': 'GROVE', 'CL': 'CLOSE', 'ESP': 'ESPLANADE', 'SQ': 'SQUARE', 'WY': 'WAY', 'HTS': 'HEIGHTS', 'PKWY': 'PARKWAY', 'PWY': 'PARKWAY',
    'RDGE': 'RIDGE', 'CIR': 'CIRCLE', 'CNR': 'CORNER', 'GDNS': 'GARDENS', 'MEWS': 'MEWS', 'RISE': 'RISE', 'ROW': 'ROW', 'TRL': 'TRAIL', 'TRK': 'TRACK', 'FWY': 'FREEWAY',
    'MWY': 'MOTORWAY', 'PROM': 'PROMENADE', 'QY': 'QUAY', 'RTT': 'RETREAT', 'VW': 'VIEW', 'WK': 'WALK', 'APP': 'APPROACH', 'ARC': 'ARCADE', 'BWAY': 'BROADWAY', 'CSWY': 'CAUSEWAY',
    'GLD': 'GLADE', 'GLN': 'GLEN', 'LOOP': 'LOOP', 'MALL': 'MALL', 'PASS': 'PASS', 'PATH': 'PATH', 'PL.': 'PLACE', 'ST.': 'STREET', 'RD.': 'ROAD',
}
FULL = set(TYPES.values()) | {'STREET', 'ROAD', 'AVENUE', 'DRIVE', 'CRESCENT', 'PARADE', 'HIGHWAY', 'TERRACE', 'COURT', 'PLACE', 'BOULEVARD', 'CIRCUIT', 'LANE', 'GROVE', 'CLOSE', 'ESPLANADE',
                              'SQUARE', 'WAY', 'MALL', 'TRACK', 'TRAIL', 'RISE', 'ROW', 'VIEW', 'WALK', 'BROADWAY', 'CIRCLE', 'PROMENADE', 'QUAY', 'RIDGE', 'GARDENS', 'BEND', 'VISTA', 'OUTLOOK', 'CHASE', 'ENTRANCE', 'GATE', 'GREEN', 'RETREAT', 'REACH', 'STRAND', 'CROSS', 'CRESCENT'}
SUFFIX = {'N': 'NORTH', 'S': 'SOUTH', 'E': 'EAST', 'W': 'WEST', 'NORTH': 'NORTH', 'SOUTH': 'SOUTH', 'EAST': 'EAST', 'WEST': 'WEST'}
def up(s): return re.sub(r'\s+', ' ', re.sub(r"[^A-Z0-9 \-/&']", ' ', (s or '').upper().replace('’', "'"))).strip()
def loc_key(s): return re.sub(r'[^A-Z]', '', up(s).replace('SAINT ', 'ST ').replace('MOUNT ', 'MT '))
def street_key(s): return re.sub(r"[^A-Z0-9]", '', up(s).replace('SAINT ', 'ST ').replace('MOUNT ', 'MT '))

UNIT_RE = re.compile(r"^(?:(?:UNITS?|SHOPS?|SUITES?|TENANCY|TENANCIES|KIOSK|BUILDING|BLDG|LEVEL|LVL|T)\s*)?[A-Z]?\d*[A-Z]?(?:\s*(?:-|&|AND|,)\s*[A-Z]?\d*[A-Z]?)*\s*/\s*")
PRE_RE = re.compile(r"^(?:(?:UNITS?|SHOPS?|SUITES?|TENANCY|TENANCIES|KIOSK|BUILDING|BLDG|BLOCK|LEVEL|LVL)\s+[A-Z]?\d+[A-Z]?(?:\s*(?:-|&|AND)\s*[A-Z]?\d+[A-Z]?)*|(?:GROUND|FIRST|SECOND|UPPER|LOWER)\s+(?:FLOOR|LEVEL)|T\d+(?:-\d+)?)\s*,?\s*")
def candidates(addr):
    """Every reading of an address line worth trying, best first."""
    a = up(re.sub(r'\(([^)]*)\)', lambda m: ' ' if not re.match(r'(?i)\s*cnr|\s*corner', m.group(1)) else ' ', addr or ''))
    out = []
    parts = [up(x) for x in re.split(r'[,()]', addr or '') if up(x)]
    for t in [a] + parts:
        t = PRE_RE.sub('', t.strip())
        t = UNIT_RE.sub('', t)
        t = PRE_RE.sub('', t)
        if t and t not in out: out.append(t)
    # readings that start with a number first
    return sorted(out, key=lambda t: (not re.match(r'^(LOT\s+)?\d', t), out.index(t)))

def parse_street(addr):
    a = up(addr)
    m = re.search(r'(?:^|\s)(?:CNR|CORNER|COR)(?:\s+OF)?\s+(.+?)\s*(?:&|\bAND\b|/)\s*(.+)$', a)
    if m:
        return {'corner': [parse_one(m.group(1)), parse_one(m.group(2))]}
    return parse_one(a)

def parse_one(a):
    a = up(a)
    nums, lot = [], None
    m = re.match(r'^LOT\s+(\d+)\s*,?\s*(.*)$', a)
    if m: lot, a = m.group(1), m.group(2)
    m = re.match(r'^(\d+)\s*[A-Z]?\s*(?:-\s*(\d+)\s*[A-Z]?)?\s+(.*)$', a)
    if m:
        nums = [int(m.group(1))] + ([int(m.group(2))] if m.group(2) else [])
        a = m.group(3)
    words = [w for w in a.replace(',', ' ').split() if w]
    if not words: return None
    if words[0] == 'THE' and len(words) <= 3:
        return {'nums': nums, 'lot': lot, 'name': ' '.join(words), 'type': '', 'suffix': ''}
    # 'New W Rd' -> 'NEW WEST ROAD'
    words = [SUFFIX.get(w, w) if 0 < i < len(words) - 1 and len(w) == 1 else w for i, w in enumerate(words)]
    suffix = ''
    if len(words) > 2 and words[-1] in SUFFIX and (words[-2] in FULL or words[-2] in TYPES):
        suffix = SUFFIX[words[-1]]; words = words[:-1]
    typ = ''
    if len(words) > 1 and (words[-1] in FULL or words[-1] in TYPES):
        typ = TYPES.get(words[-1], words[-1]); words = words[:-1]
    if typ == '' and len(words) > 1 and words[-1].rstrip('S') in FULL:  # 'Jones Rds'
        typ = words[-1].rstrip('S'); words = words[:-1]
    name = ' '.join(words)
    return {'nums': nums, 'lot': lot, 'name': name, 'type': typ, 'suffix': suffix}

RANK = ['address', 'lot', 'address (postcode)', 'corner', 'address (nearest number)', 'site name', 'street']
class Gnaf:
    def __init__(self, path):
        self.addr = defaultdict(list)     # (loc, street) -> [(num, type, lat, lon, se)]
        self.byname = defaultdict(list)   # (loc, siteword...) -> site rows
        self.pc_locs = defaultdict(set)
        self.loc_pts = defaultdict(list)
        self.street_any = defaultdict(set)  # street -> locs
        with open(path, encoding='utf-8') as f:
            for line in f:
                r = line.rstrip('\n').split('\t')
                if len(r) < 15: continue
                loc, pc, st, ty, sx, n1, n2, lot, site, bld, lat, lon, se = r[:13]
                L = loc_key(loc); S = street_key(st)
                lat, lon = float(lat), float(lon)
                self.pc_locs[pc].add(L)
                if S:
                    try: num = int(re.match(r'\d+', n1).group()) if n1 else None
                    except Exception: num = None
                    num2 = int(n2) if n2.isdigit() else None
                    self.addr[(L, S)].append((num, num2, ty, sx, lat, lon, se, lot))
                    self.street_any[S].add(L)
                for nm in (site, bld):
                    if nm and len(nm) > 3:
                        self.byname[L].append((up(nm), lat, lon, se))
                if len(self.loc_pts[L]) < 400: self.loc_pts[L].append((lat, lon))
        self.loc_pc = {}
        for pc, ls in self.pc_locs.items():
            for l in ls: self.loc_pc.setdefault(l, set()).add(pc)

    def _locs(self, suburb, pc):
        L = loc_key(suburb)
        out = [L] if L else []
        pcs = {str(pc)} if pc else set(self.loc_pc.get(L, ()))
        for p in pcs:
            out += sorted(self.pc_locs.get(p, ()))
        seen, res = set(), []
        for l in out:
            if l not in seen: seen.add(l); res.append(l)
        return res

    def _street(self, locs, p):
        S = street_key(p['name'])
        keys = [S] + ([street_key(p['name'][4:])] if p['name'].startswith('THE ') else [])
        for i, L in enumerate(locs):
            rows = None
            for k in keys:
                rows = self.addr.get((L, k))
                if rows: break
            if not rows and i == 0:
                # a misspelt street name ('Soloman' for Solomon) in the venue's own suburb
                import difflib
                streets = self.loc_streets().get(L, [])
                m = difflib.get_close_matches(S, streets, n=1, cutoff=0.84)
                if m: rows = self.addr.get((L, m[0]))
            if not rows: continue
            if p['type']:
                typed = [r for r in rows if r[2] == p['type']]
                if typed: rows = typed
                elif i > 0: continue
            if p.get('suffix'):
                sx = [r for r in rows if r[3] == p['suffix']]
                if sx: rows = sx
            return rows, i
        return None, None

    def lookup(self, venue, addr, suburb, pc=None):
        best = None
        for cand in (candidates(addr) if addr else [''])[:5]:
            hit = self._lookup(venue, cand, suburb, pc)
            if hit and (best is None or RANK.index(hit[2]) < RANK.index(best[2])): best = hit
            if best and best[2] in RANK[:5]: break
        return best

    def loc_streets(self):
        if not hasattr(self, '_ls'):
            self._ls = defaultdict(list)
            for (L, S) in self.addr: self._ls[L].append(S)
        return self._ls

    def _fuzzy_loc(self, suburb):
        import difflib
        if not hasattr(self, '_all_locs'): self._all_locs = list(self.loc_pc)
        k = loc_key(suburb)
        pre = [l for l in self._all_locs if l.startswith(k) and len(l) - len(k) <= 5]
        if pre: return min(pre, key=len)
        m = difflib.get_close_matches(k, self._all_locs, n=1, cutoff=0.84)
        return m[0] if m else None

    def _lookup(self, venue, addr, suburb, pc=None):
        locs = self._locs(suburb, pc)
        if suburb and loc_key(suburb) not in self.loc_pc:
            f = self._fuzzy_loc(suburb)
            if f: locs = self._locs(f, pc) + [l for l in locs if l != f]
        if not locs: return None
        p = parse_street(addr) if addr else None
        if p and 'corner' in p:
            a, b = p['corner']
            if a and b:
                ra, _ = self._street(locs, a); rb, _ = self._street(locs, b)
                if ra and rb:
                    best = min(((x, y) for x in ra[:4000] for y in rb[:400]), key=lambda q: (q[0][4] - q[1][4]) ** 2 + (q[0][5] - q[1][5]) ** 2)
                    d2 = (best[0][4] - best[1][4]) ** 2 + (best[0][5] - best[1][5]) ** 2
                    if d2 < 0.004 ** 2:
                        return ((best[0][5] + best[1][5]) / 2, (best[0][4] + best[1][4]) / 2, 'corner', best[0][6])
                p = a
        if p and p.get('name'):
            rows, li = self._street(locs, p)
            if rows:
                if p.get('lot'):
                    hit = [r for r in rows if r[7] == p['lot']]
                    if hit: return (hit[0][5], hit[0][4], 'lot', hit[0][6])
                for n in p['nums']:
                    hit = [r for r in rows if r[0] == n or (r[0] is not None and r[1] and r[0] <= n <= r[1])]
                    if hit:
                        return (statistics.median(r[5] for r in hit), statistics.median(r[4] for r in hit), 'address' if li == 0 else 'address (postcode)', hit[0][6])
                if p['nums']:
                    n = p['nums'][0]
                    numd = [r for r in rows if r[0] is not None and abs(r[0] - n) <= 12 and (r[0] - n) % 2 == 0]
                    if numd:
                        r = min(numd, key=lambda r: abs(r[0] - n))
                        return (r[5], r[4], 'address (nearest number)', r[6])
        # a site G-NAF knows by name (most schools, many halls)
        site = self._site(locs[:6], venue)
        if site: return site
        if p and p.get('name'):
            rows, li = self._street(locs, p)
            if rows:
                lon = statistics.median(r[5] for r in rows); lat = statistics.median(r[4] for r in rows)
                # the middle of the street, but snapped to the nearest address on it so it is on the street
                r = min(rows, key=lambda r: (r[4] - lat) ** 2 + (r[5] - lon) ** 2)
                return (r[5], r[4], 'street', r[6])
        return None

    def _site(self, locs, venue):
        V = set(w for w in up(re.sub(r'\(.*?\)', ' ', venue or '')).split() if len(w) > 2) - {'THE', 'AND', 'HALL', 'EVC', 'MAIN', 'ROOM', 'CENTRE', 'CENTER', 'BUILDING', 'CAMPUS'}
        if len(V) < 2: return None
        best, score = None, 0
        for L in locs:
            for nm, lat, lon, se in self.byname.get(L, ()):
                W = set(nm.split())
                sc = len(V & W) / len(V | W)
                if sc > score: best, score = (lon, lat, 'site name', se), sc
        return best if score >= 0.6 else None
