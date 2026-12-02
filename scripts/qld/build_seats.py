# Builds src/data/qldSeats.json: the 93 Legislative Assembly districts at the 2024 Queensland
# state election. First preferences and the final two-candidate count for each district are from
# Wikipedia's "Results of the 2024 Queensland state election" and the district articles
# (scripts/qld/results.txt). Demographics are borrowed from the federal division that covers most
# of each district; classifications follow the ECQ's broad split of the state.
import json, re, os
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, '..', '..')
fed = {d['id']: d for d in json.load(open(os.path.join(root, 'src/data/seats.json')))}

FED = dict(x.split(':') for x in '''cook:leichhardt hill:kennedy hinchinbrook:kennedy traeger:kennedy burdekin:dawson whitsunday:dawson mirani:capricornia keppel:capricornia gregory:maranoa callide:flynn gladstone:flynn burnett:hinkler maryborough:wide-bay hervey-bay:hinkler gympie:wide-bay glass-house:fisher nanango:maranoa lockyer:wright scenic-rim:wright southern-downs:maranoa condamine:groom warrego:maranoa barron-river:leichhardt cairns:leichhardt mulgrave:leichhardt townsville:herbert thuringowa:herbert mundingburra:herbert mackay:dawson rockhampton:capricornia bundaberg:hinkler noosa:wide-bay nicklin:fairfax ninderry:fairfax maroochydore:fairfax buderim:fairfax kawana:fisher caloundra:fisher pumicestone:longman morayfield:longman bancroft:petrie kurwongbah:dickson murrumba:petrie redcliffe:petrie sandgate:lilley nudgee:lilley clayfield:brisbane stafford:brisbane aspley:lilley everton:dickson ferny-grove:dickson pine-rivers:dickson cooper:ryan moggill:ryan ipswich-west:blair ipswich:blair bundamba:blair jordan:oxley inala:oxley mount-ommaney:oxley maiwar:ryan mcconnel:brisbane south-brisbane:griffith miller:moreton greenslopes:griffith bulimba:griffith lytton:bonner chatsworth:bonner mansfield:bonner toohey:moreton algester:moreton stretton:rankin woodridge:rankin logan:forde waterford:rankin macalister:forde springwood:rankin capalaba:bowman oodgeroo:bowman redlands:bowman coomera:fadden broadwater:fadden theodore:fadden gaven:moncrieff bonney:moncrieff southport:moncrieff mudgeeraba:mcpherson surfers-paradise:moncrieff mermaid-beach:mcpherson burleigh:mcpherson currumbin:mcpherson toowoomba-north:groom toowoomba-south:groom'''.split())

GOLD = 'coomera broadwater theodore gaven bonney southport mudgeeraba surfers-paradise mermaid-beach burleigh currumbin'.split()
SUNSHINE = 'noosa nicklin ninderry maroochydore buderim kawana caloundra glass-house'.split()
BRISBANE = '''pumicestone morayfield bancroft kurwongbah murrumba redcliffe sandgate nudgee clayfield stafford aspley everton ferny-grove pine-rivers cooper moggill ipswich-west ipswich bundamba jordan inala mount-ommaney maiwar mcconnel south-brisbane miller greenslopes bulimba lytton chatsworth mansfield toohey algester stretton woodridge logan waterford macalister springwood capalaba oodgeroo redlands'''.split()
INNER = 'maiwar south-brisbane mcconnel cooper greenslopes bulimba miller clayfield stafford moggill toohey mansfield chatsworth nudgee everton'.split()
CITY = 'cairns barron-river mulgrave townsville thuringowa mundingburra mackay rockhampton keppel bundaberg hervey-bay toowoomba-north toowoomba-south gladstone maryborough'.split()

CODE = {'Labor': 'ALP', 'Liberal National': 'LNP', 'Greens': 'GRN', 'One Nation': 'ONP', "Katter's Australian": 'KAP', 'Family First': 'FF',
        'Legalise Cannabis': 'LCA', 'Animal Justice': 'AJP', 'Libertarian': 'LBT'}
code = lambda p: CODE.get(p, 'IND')  # independents (and independents for unregistered parties)
slug = lambda n: re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-')

seats = []
tot = {}
totv = 0
for line in open(os.path.join(here, 'results.txt')):
    if not line.strip():
        continue
    name, fp, tcp, formal = line.strip().split('|')
    sid = slug(name)
    prim = {}
    for part in fp.replace('FP:', '').split(';'):
        p, pct = part.strip().rsplit(' ', 1)
        k = code(p)
        prim[k] = round(prim.get(k, 0) + float(pct), 2)
    pair = []
    for part in tcp.replace('TCP:', '').split(';'):
        p, pct = part.strip().rsplit(' ', 1)
        pair.append({'party': code(p), 'pct': float(pct)})
    pair.sort(key=lambda x: -x['pct'])
    formal = int(formal.replace('formal=', '').replace(',', ''))
    f = fed[FED[sid]]
    region = 'Gold Coast' if sid in GOLD else 'Sunshine Coast' if sid in SUNSHINE else 'Greater Brisbane' if sid in BRISBANE else 'Regional Queensland'
    cls = 'inner' if sid in INNER else 'outer' if region in ('Greater Brisbane', 'Gold Coast') else 'provincial' if sid in CITY or region == 'Sunshine Coast' else 'rural'
    parties = {t['party'] for t in pair}
    classic = parties == {'ALP', 'LNP'}
    if classic:
        tpp = next(t['pct'] for t in pair if t['party'] == 'ALP')
    else:
        tpp = 50 + (prim.get('ALP', 0) - prim.get('LNP', 0)) * 0.75 + prim.get('GRN', 0) * 0.35 - (prim.get('ONP', 0) + prim.get('KAP', 0) + prim.get('FF', 0)) * 0.25
        tpp = max(15, min(85, round(tpp, 2)))
    seats.append({'id': sid, 'name': name, 'state': 'QLD', 'cls': cls, 'region': region, 'enrolment': round(formal / 0.84), 'holder': pair[0]['party'],
                  'primaries': dict(sorted(prim.items(), key=lambda x: -x[1])), 'tcp': pair, 'tppAlp': tpp, 'nonClassic': not classic, 'estimated': [], 'demo': f['demo'], 'fed': FED[sid]})
    for p, v in prim.items():
        tot[p] = tot.get(p, 0) + v * formal
    totv += formal

from collections import Counter
print({p: round(v / totv, 2) for p, v in sorted(tot.items(), key=lambda x: -x[1])})
print(Counter(s['holder'] for s in seats), len(seats))
w = sum(s['tppAlp'] * s['enrolment'] for s in seats) / sum(s['enrolment'] for s in seats)
print('tpp (ALP)', round(w, 2))
json.dump(seats, open(os.path.join(root, 'src/data/qldSeats.json'), 'w'), separators=(',', ':'))
