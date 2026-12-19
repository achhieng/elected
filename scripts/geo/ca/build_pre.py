# Canada before the 28 April 2025 election: each 2025 riding's incumbent going in (the MP for the area
# under the 2013 map, with their party at dissolution, from the 44th Parliament's member list), and
# the candidates who stood in 2025 (names and votes) for the election night.
import sys, json, re
sys.path.insert(0, '/home/claude/ca')
from wiki import *
from common_ca import slug
from build_fed import key, PCODE
R2 = json.load(open('raw/ca-fedres2.json'))
RENAME = {}
for t in tables('List_of_House_members_of_the_45th_Parliament_of_Canada'):
    if t['heading'] == 'Riding name changes':
        for r in grid(t)[2:]:
            if len(r) >= 3: RENAME[key(r[1]['t'])] = r[2]['t']
seats = json.load(open('/home/claude/hung-parliament/src/data/caSeats.json'))
ids = {s['id'] for s in seats}
# the 44th Parliament at dissolution: name -> party (the later of two members for a seat)
party44 = {}
for line in open('scripts/geo/ca/m44.txt' if __import__('os').path.exists('scripts/geo/ca/m44.txt') else 'raw/m44.txt').read().split('\n'):
    for it in line.split(';'):
        if not it.strip(): continue
        nm, p, _ = it.split('~')
        until = '(until' in nm
        nm = re.sub(r'\(.*?\)', '', nm)
        nm = re.sub(r'[‡†¢$*#]+', '', nm).strip()
        party44[nm] = {'L': 'ALP', 'C': 'LIB', 'N': 'NDP', 'B': 'BQ', 'G': 'GRN', 'I': 'IND'}[p] if not until else 'GONE:' + p
def clean(n):
    return re.sub(r'\s+', ' ', re.sub(r'[‡†¢$*#]+', '', re.sub(r'\(.*?\)', '', n))).strip()
out = {}
for t in R2['tables']:
    g = grid(t)
    if not g or 'Electoral district' not in ' '.join(c['t'] for c in g[0]): continue
    for r in g[2:]:
        name = r[0]['t'].replace('(judicially certified)', '').strip()
        if not name: continue
        k = key(name)
        sid = slug(RENAME.get(k, name).replace(' ¦', ''))
        if sid not in ids or sid in out: continue
        cands = []
        seen = set()
        inc = ''
        for i, c in enumerate(r[1:], start=1):
            if id(c) in seen: continue
            seen.add(id(c))
            hp = PCODE.get(g[1][i]['t']) if i < len(g[1]) else None
            parts = [x.strip() for x in c['t'].split('¦')]
            if hp is None:
                # the incumbent column (last): "Name" or "Name ¦ old riding"
                if c['t'].strip(): inc = parts[0]
                continue
            for q in range(len(parts) - 2):
                nm, v, pct = parts[q], parts[q + 1], parts[q + 2]
                if not re.fullmatch(r'[\d,]+', v) or not re.fullmatch(r'[\d.]+%', pct): continue
                p = hp
                if hp == 'OTH' and '(Ind.)' in nm: p = 'IND'
                cands.append({'name': clean(nm), 'party': p, 'votes': int(v.replace(',', ''))})
        cands.sort(key=lambda x: -x['votes'])
        retiring = '†' in inc
        incn = clean(inc)
        ip = party44.get(incn)
        out[sid] = {'inc': incn, 'incParty': ip if ip and not ip.startswith('GONE') else None, 'retiring': retiring, 'cands': cands, 'winner': cands[0]['name'] if cands else None, 'winParty': cands[0]['party'] if cands else None}
print(len(out), 'of', len(ids))
miss = sorted(ids - set(out)); print('missing', miss[:10])
noinc = [k for k, v in out.items() if not v['incParty']]
print('no incumbent party', len(noinc), [(k, out[k]['inc']) for k in noinc][:40])
from collections import Counter
print('incumbent parties', Counter(v['incParty'] for v in out.values()))
print('winners', Counter(v['winParty'] for v in out.values()))
json.dump(out, open('out/fed-pre.json', 'w'), ensure_ascii=False)
# the gaps: spelling variants, seats vacant or about to fall vacant in January 2025, and the new seats
FIX = {'halifax-west-peggys-cove': ('ALP', 'Lena Metlege Diab'), 'terrebonne': ('BQ', 'Nathalie Sinclair-Desgagné'), 'nepean': ('ALP', 'Chandra Arya'),
       'yellowhead': ('LIB', 'Gerald Soroka'), 'calgary-east': ('LIB', 'Jasraj Singh Hallan'), 'honore-mercier': ('ALP', 'Pablo Rodríguez'),
       'eglinton-lawrence': ('ALP', 'Marco Mendicino'), 'esquimalt-saanich-sooke': ('NDP', 'Randall Garrison'), 'halifax': ('ALP', None),
       # new ridings, held notionally (the 2021 vote transposed by Elections Canada)
       'les-pays-den-haut': ('BQ', None), 'york-durham': ('LIB', None), 'brampton-chinguacousy-park': ('ALP', None), 'milton-east-halton-hills-south': ('ALP', None),
       'edmonton-northwest': ('LIB', None), 'edmonton-southeast': ('LIB', None), 'calgary-mcknight': ('ALP', None), 'vernon-lake-country-monashee': ('LIB', None)}
pre = {}
for sid, v in out.items():
    h, m = (v['incParty'], v['inc']) if v['incParty'] else FIX[sid]
    pre[sid] = {'h': h, 'm': m, 'r': 1 if v['retiring'] else 0, 'c': [[c['name'], c['party'], c['votes']] for c in v['cands']]}
print('January 2025 holders', Counter(p['h'] for p in pre.values()))
json.dump(pre, open('/home/claude/hung-parliament/src/data/caPre2025.json', 'w'), ensure_ascii=False, separators=(',', ':'))
