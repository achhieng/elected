import sys, json, re, math, pickle
sys.path.insert(0, '/home/claude/ca')
from wiki import *
from shapely.geometry import shape
from pyproj import Geod
GEOD = Geod(ellps='WGS84')
def key(s):
    s = s.replace('--', '—').replace('–', '—').replace('œ', 'oe').replace('Œ', 'Oe').replace('’', "'")
    return norm(s.replace('—', ' '))
ALIAS = {'Calgary Crowfood': 'Calgary Crowfoot', 'Grand Prairie': 'Grande Prairie', 'Surrey South--White Rock': 'South Surrey—White Rock', "Les Payes-d'en-Haut": "Les Pays-d'en-Haut",
         'Argenteuil--La Patite-Nation': 'Argenteuil—La Petite-Nation', "La Point-de-l'Île": "La Pointe-de-l'Île", 'Mont-Royal': 'Mount Royal', 'Bossard--Saint-Lambert': 'Brossard—Saint-Lambert'}
PCODE = {'Liberal': 'ALP', 'Conservative': 'LIB', 'NDP': 'NDP', 'New Democratic': 'NDP', 'Bloc Québécois': 'BQ', 'Bloc': 'BQ', 'BQ': 'BQ', 'Green': 'GRN', 'PPC': 'PPC', "People's": 'PPC', 'Other': 'OTH', 'Independent': 'IND'}
PROV = {'10': 'NL', '11': 'PE', '12': 'NS', '13': 'NB', '24': 'QC', '35': 'ON', '46': 'MB', '47': 'SK', '48': 'AB', '59': 'BC', '60': 'YT', '61': 'NT', '62': 'NU'}
AREA = {'NL': 'Atlantic Canada', 'PE': 'Atlantic Canada', 'NS': 'Atlantic Canada', 'NB': 'Atlantic Canada', 'QC': 'Québec', 'ON': 'Ontario', 'MB': 'The Prairies', 'SK': 'The Prairies', 'AB': 'Alberta', 'BC': 'British Columbia', 'YT': 'The North', 'NT': 'The North', 'NU': 'The North'}
REGION_FIX = {'Territories': 'The North'}
# ---- the 2025 results
results = {}
R2 = json.load(open('/home/claude/ca/raw/ca-fedres2.json'))
for t in R2['tables']:
    g = grid(t)
    if not g or 'Electoral district' not in ' '.join(c['t'] for c in g[0]): continue
    parties = [PCODE.get(c['t'], 'OTH') for c in g[1]]
    for r in g[2:]:
        name = r[0]['t'].replace('(judicially certified)', '').strip()
        if not name or key(name) in results: continue
        votes = {}; total = 0
        seen = set()
        for i, c in enumerate(r[1:], start=1):
            if id(c) in seen: continue
            seen.add(id(c))
            # which party column (the header of the same column)
            hp = PCODE.get(g[1][i]['t'], None) if i < len(g[1]) else None
            if hp is None: continue
            parts = [x.strip() for x in c['t'].split('¦')]
            for q in range(len(parts) - 2):
                nm, v, pct = parts[q], parts[q + 1], parts[q + 2]
                if not re.fullmatch(r'[\d,]+', v) or not re.fullmatch(r'[\d.]+%', pct): continue
                v = int(v.replace(',', ''))
                p = hp
                if hp == 'OTH' and '(Ind.)' in nm: p = 'IND'
                votes[p] = votes.get(p, 0) + v
        if not votes: continue
        results[key(name)] = {'name': name, 'region': REGION_FIX.get(t['heading'], t['heading']), 'votes': votes}
print('results', len(results))
# ---- the members today (December 2026)
members = {}
for t in tables('List_of_House_members_of_the_45th_Parliament_of_Canada')[1:]:
    g = grid(t)
    hdr = [c['t'] for c in g[0]]
    if 'Name' not in hdr: continue
    ni, pi, di = hdr.index('Name'), hdr.index('Party'), hdr.index('Electoral district')
    for r in g[1:]:
        nm, party, dist = r[ni]['t'], r[pi]['t'], r[di]['t']
        if not dist: continue
        k = key(dist)
        until = re.search(r'\((?:until|Until)', nm)
        clean_nm = re.sub(r'\(.*?\)', '', nm).strip().rstrip('‡†¢$*#').strip()
        clean_nm = re.sub(r'[‡†¢$*#]+', '', clean_nm).strip()
        cur = members.get(k)
        if until and cur: continue
        members[k] = {'member': clean_nm, 'party': PCODE.get(party, 'IND' if 'Independent' in party else party), 'until': bool(until)}
print('members', len(members), sum(1 for m in members.values() if m['until']), 'left without a successor')
from collections import Counter
print(Counter(m['party'] for m in members.values()))
json.dump({'results': results, 'members': members}, open('out/fed-raw.json', 'w'), ensure_ascii=False)
