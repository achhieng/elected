# The real 2026 Victorian results, voting centre by voting centre, joined to the game's venues.
#
#   python3 -I scripts/geo/realresults.py <repo> <Victoria_SE2026_voting_venues_spreadsheet.xlsx>
#
# scripts/geo/real/vic/<seat>.txt holds each district's first preferences by voting centre as the VEC
# published them (results.vec / "results by voting centre", provisional count of 2 December 2026):
#   C|party code of each candidate column     T|each candidate's total
#   <voting centre>|each candidate's votes    E|early votes  P|postal votes  A|absent votes
# The VEC's voting-venue spreadsheet ties each voting centre to its venue. Each venue in
# src/data/geoView.json (booths.vic) gets its real result: [formal votes, {party: % of formal}] as a 7th
# element, its size becomes the real formal vote, and each seat gets 'r': its real first preferences
# overall, for early votes and postal votes, and how its formal vote divided between them.
import json, os, re, sys, glob, zipfile
import xml.etree.ElementTree as ET
ROOT, XLSX = sys.argv[1:3]
D = os.path.join(ROOT, 'scripts', 'geo', 'real', 'vic')
NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}

def read_xlsx(fn, sheet):
    z = zipfile.ZipFile(fn)
    ss = [''.join(t.text or '' for t in si.iter('{%s}t' % NS['m'])) for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', NS)] if 'xl/sharedStrings.xml' in z.namelist() else []
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    rels = ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
    rid = next(s.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id') for s in wb.find('m:sheets', NS) if s.get('name') == sheet)
    target = next(r.get('Target') for r in rels if r.get('Id') == rid)
    x = ET.fromstring(z.read('xl/' + target.lstrip('/').replace('xl/', '')))
    rows = []
    for r in x.iter('{%s}row' % NS['m']):
        row = {}
        for c in r.findall('m:c', NS):
            ref = re.match(r'([A-Z]+)', c.get('r')).group(1)
            col = 0
            for ch in ref: col = col * 26 + ord(ch) - 64
            v = c.find('m:v', NS)
            val = (ss[int(v.text)] if c.get('t') == 's' else v.text) if v is not None else (''.join(t.text or '' for t in c.iter('{%s}t' % NS['m'])) or None)
            row[col - 1] = val
        rows.append([row.get(i) for i in range(max(row) + 1)] if row else [])
    return rows

def key(s): return re.sub(r'[^a-z0-9]', '', re.sub(r'\s*\(?\b(J?VC|JEVC|EVC)\)?\s*$', '', (s or '').strip(), flags=re.I).lower())
def seat_of(district): return re.sub(r'[^a-z0-9]+', '-', district.lower().replace(' district', '')).strip('-')

loc_venue = {}
ANY = {}
for r in read_xlsx(XLSX, 'VCs')[1:]:
    if not r or not r[0] or len(r) < 3: continue
    loc_venue.setdefault(seat_of(str(r[0])), {})[key(r[1])] = str(r[2] or '').strip()
    ANY.setdefault(key(r[1]), set()).add(str(r[2] or '').strip())

def shares(codes, votes):
    tot = sum(votes)
    out = {}
    for c, v in zip(codes, votes): out[c] = out.get(c, 0) + v
    return tot, {c: round(100 * v / tot, 1) for c, v in out.items() if v} if tot else {}

gv_path = os.path.join(ROOT, 'src', 'data', 'geoView.json')
gv = json.load(open(gv_path))
B = gv['booths']['vic']
matched = unmatched = 0
for fn in sorted(glob.glob(os.path.join(D, '*.txt'))):
    sid = os.path.basename(fn)[:-4]
    if sid not in B: continue
    rows = [l.split('|', 1) for l in open(fn).read().strip().split('\n')]
    codes = rows[0][1].split(',')
    tag = {a: [int(x) for x in b.split(',')] for a, b in rows if a in ('T', 'E', 'P', 'A')}
    vcs = [(a, [int(x) for x in b.split(',')]) for a, b in rows[2:] if a not in ('T', 'E', 'P', 'A')]
    lv = loc_venue.get(sid, {})
    # each venue's voting centres (a venue with two, or a name the dedupe suffixed with its centre)
    per = {}
    for name, v in vcs:
        venue = lv.get(key(name))
        if venue is None:
            # a joint voting centre: listed under the district it stands in
            here = {key(b[0]) for b in B[sid]['o']}
            c = [x for x in ANY.get(key(name), ()) if key(x) in here or any(h.startswith(key(x)) for h in here)]
            venue = c[0] if len(c) == 1 else None
        if venue is None:
            unmatched += 1
            continue
        per.setdefault(key(venue), []).append((name, v))
    for row in B[sid]['o']:
        n = row[0]
        m = re.match(r'^(.*) \(([^()]*)\)$', n)
        got = None
        if m and key(m.group(1)) in per:
            got = [x for x in per[key(m.group(1))] if key(x[0]) == key(m.group(2))] or None
        if got is None: got = per.get(key(n))
        if not got:
            continue
        v = [sum(x[1][i] for x in got) for i in range(len(codes))]
        tot, sh = shares(codes, v)
        if not tot: continue
        matched += 1
        while len(row) < 6: row.append('' if len(row) == 5 else {})
        row[3] = tot
        if len(row) == 6: row.append([tot, sh])
        else: row[6] = [tot, sh]
    ordinary = sum(sum(v) for _, v in vcs)
    early, post = sum(tag.get('E', [])), sum(tag.get('P', [])) + sum(tag.get('A', []))
    B[sid]['r'] = {'T': shares(codes, tag['T'])[1], 'E': shares(codes, tag.get('E', [0]))[1], 'P': shares(codes, [a + b for a, b in zip(tag.get('P', [0] * len(codes)), tag.get('A', [0] * len(codes)))])[1], 'k': [ordinary, early, post]}
T = ' Victoria 2026 results: VEC first preferences by voting centre (provisional, 2 December 2026).'
gv['source'] = gv['source'].replace(T, '') + T
json.dump(gv, open(gv_path, 'w'), separators=(',', ':'), ensure_ascii=False)
with_r = sum(1 for s in B.values() for b in s['o'] if len(b) > 6)
print('venues with a real result:', with_r, 'of', sum(len(s['o']) for s in B.values()), '| voting centres not in the seat:', unmatched)
