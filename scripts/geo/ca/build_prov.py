import sys, json, re, random, pickle
sys.path.insert(0, '/home/claude/ca')
from wiki import *
from common_ca import *
from prov_probe import PAGES, synopsis
from shapely.geometry import shape, Point
from shapely.strtree import STRtree
rng = random.Random(1867)
def key(s):
    s = s.replace('--', '—').replace('–', '—').replace('œ', 'oe').replace('’', "'").replace('St. ', 'St ').replace('Saint ', 'St ').replace('Ste. ', 'Ste ').replace('Sainte ', 'Ste ')
    return norm(s.replace('—', ' ').replace('-', ' '))
# each province's parties, by the abbreviations of its results table and the names in its member list
PMAP = {
  'ON': {'PC': 'LIB', 'NDP': 'ALP', 'Lib': 'PLIB', 'Green': 'GRN', 'Ind': 'IND'},
  'QC': {'PQ': 'ALP', 'PLQ': 'LIB', 'CAQ': 'CAQ', 'QS': 'QS', 'PCQ': 'PCQ', 'Ind': 'IND'},
  'BC': {'Con': 'LIB', 'NDP': 'ALP', 'Green': 'GRN', 'OneBC': 'ONEBC', 'Ind': 'IND'},
  'AB': {'UCP': 'LIB', 'NDP': 'ALP', 'Green': 'GRN', 'AP': 'ABP', 'Ind': 'IND'},
  'SK': {'Sask': 'LIB', 'NDP': 'ALP', 'Grn': 'GRN', 'SUP': 'SKU', 'Ind': 'IND'},
  'MB': {'NDP': 'ALP', 'PC': 'LIB', 'Lib': 'PLIB', 'Green': 'GRN', 'Ind': 'IND'},
  'NB': {'Lib': 'ALP', 'PC': 'LIB', 'Green': 'GRN', 'NDP': 'NDP', 'Ind': 'IND'},
  'NS': {'PC': 'LIB', 'NDP': 'ALP', 'Lib': 'PLIB', 'Grn': 'GRN', 'Ind': 'IND'},
  'PE': {'PC': 'LIB', 'Lib': 'ALP', 'Green': 'GRN', 'NDP': 'NDP', 'Ind': 'IND'},
  'NL': {'PC': 'LIB', 'Lib': 'ALP', 'NDP': 'NDP', 'Ind': 'IND'},
}
NAMEMAP = [('Progressive Conservative', 'PC'), ('New Democratic', 'NDP'), ('NDP', 'NDP'), ('United Conservative', 'UCP'), ('Saskatchewan Party', 'Sask'), ('Saskatchewan United', 'SUP'),
           ('Parti Québécois', 'PQ'), ('Liberal', 'Lib'), ('Green', 'Green'), ('Québec solidaire', 'QS'), ('Coalition Avenir', 'CAQ'), ('Conservative Party of Quebec', 'PCQ'), ('Conservative Party of Québec', 'PCQ'),
           ('Conservative', 'Con'), ('OneBC', 'OneBC'), ('Independent', 'Ind')]
def party_of(p, text):
    for k, v in NAMEMAP:
        if k.lower() in text.lower():
            if p == 'QC' and v == 'Lib': return 'LIB'
            if p == 'QC' and v == 'Con': return 'PCQ'
            if v == 'Green': return 'GRN'
            if v == 'Ind': return 'IND'
            if v == 'Sask' and p == 'SK': return 'LIB'
            m = PMAP[p]
            return m.get(v, m.get({'NDP': 'NDP', 'Lib': 'Lib'}.get(v, v), v))
    return 'IND'
BOUNDS = {p: f'raw/ca-caprov-{p}.json' for p in PAGES}
BOUNDS['QC'] = 'raw/ca-qc2026.json'
fedlive = json.load(open('/home/claude/hung-parliament/geodata/ca.json'))['features']
fedseats = {s['name']: s for s in json.load(open('/home/claude/hung-parliament/src/data/caSeats.json'))}
FG = [shape(f['geometry']).buffer(0) for f in fedlive]; FN = [f['properties']['name'] for f in fedlive]
tree = STRtree(FG)
def fed_at(pt):
    for i in tree.query(pt):
        if FG[i].contains(pt): return FN[i]
    d = [(FG[i].distance(pt), FN[i]) for i in tree.query(pt.buffer(0.5))]
    return min(d)[1] if d else None
ALIAS = json.load(open('aliases.json')) if __import__('os').path.exists('aliases.json') else {}
out = {}; report = {}
for P, (res, mem) in PAGES.items():
    al = ALIAS.get(P, {})
    K = lambda s: key(al.get(s, s))
    # ---- results
    t, g, hi, cols, ti = synopsis(res)
    results = {}
    for r in g[hi + 1:]:
        name = r[0]['t'].strip()
        if not name or r[1] is r[0]: continue
        votes = {}
        for i, ab in cols:
            v = r[i]['t'].replace(',', '').strip()
            if re.fullmatch(r'\d+', v) and int(v) > 0:
                pid = PMAP[P].get(ab, 'OTH')
                votes[pid] = votes.get(pid, 0) + int(v)
        if votes: results[K(name)] = {'name': name, 'votes': votes}
    # ---- members
    members = {}
    if mem:
        mt = next(t for t in tables(mem) if len(t['rows']) > 20 and 'Party' in ' '.join(t['rows'][0]))
        mg = grid(mt)
        hdr = [c['t'] for c in mg[0]]
        di = next(i for i, h in enumerate(hdr) if h in ('Electoral district', 'Riding', 'District', 'Constituency'))
        ni = next(i for i, h in enumerate(hdr) if h in ('Name', 'Member', 'MLA'))
        pi = hdr.index('Party')
        for r in mg[1:]:
            if len(r) <= max(di, ni, pi): continue
            d, n, pt = r[di]['t'], r[ni]['t'], r[pi]['t']
            if not d or d == hdr[di]: continue
            until = re.search(r'\(until|\(Until|resigned|died', n + ' ' + pt)
            nm = re.sub(r'\(.*?\)', '', n)
            nm = re.sub(r'[‡†¢$*#]+', '', nm).strip()
            k = K(d)
            if until and k in members: continue
            members[k] = {'member': None if (until and not nm) else nm, 'party': party_of(P, pt), 'until': bool(until)}
    else:
        # British Columbia: each riding's candidates by party (the winner from the results table)
        for tt in tables(res):
            gg = grid(tt)
            if not gg or 'Electoral district' not in ' '.join(c['t'] for c in gg[0]): continue
            for r in gg[2:]:
                k = K(r[0]['t'])
                if k not in results: continue
                win = max(results[k]['votes'], key=results[k]['votes'].get)
                for i, c in enumerate(r[1:], start=1):
                    if i >= len(gg[1]): continue
                    if party_of('BC', gg[1][i]['t']) == win and c['t'] and k not in members:
                        nm = re.sub(r'\(.*?\)|[\d.,]+%?|[‡†¢$*#]', '', c['t']).strip()
                        members[k] = {'member': nm, 'party': win, 'until': False}
    # ---- boundaries
    bf = json.load(open(BOUNDS[P]))['features']
    nk = 'NM_CEP' if P == 'QC' else 'name'
    bnames = {K(f['properties'][nk]): f for f in bf}
    miss_r = [n for n in bnames if n not in results]; miss_m = [n for n in bnames if n not in members]
    report[P] = (len(bnames), len(results), len(members), miss_r[:8], [r['name'] for k, r in results.items() if k not in bnames][:8], miss_m[:8])
    out[P] = (bnames, results, members)
pickle.dump(out, open('out/prov-raw.pkl', 'wb'))
for P, r in report.items(): print(P, r)
