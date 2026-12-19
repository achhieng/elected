import sys, json, random, re
sys.path.insert(0, '/home/claude/ca')
from wiki import *
from common_ca import *
from build_fed import key, ALIAS, PROV, AREA
from shapely.geometry import shape
rng = random.Random(2026)
raw = json.load(open('out/fed-raw.json'))
R, M = raw['results'], raw['members']
M['london centre'] = M.pop('london north centre')
# the 2026 renames (An Act to change the names of certain electoral districts, 2026)
RENAME = {}
for t in tables('45th_Canadian_Parliament'):
    pass
for t in tables('List_of_House_members_of_the_45th_Parliament_of_Canada'):
    if t['heading'] == 'Riding name changes':
        for r in grid(t)[2:]:
            if len(r) >= 3: RENAME[key(r[1]['t'])] = r[2]['t']
print(len(RENAME), 'renamed')
# fixes: Sudbury East—Manitoulin—Nickel Belt went Conservative in 2025 (Jim Belanger); Parry Sound—Muskoka is vacant
M[key('Sudbury East—Manitoulin—Nickel Belt')] = {'member': 'Jim Belanger', 'party': 'LIB', 'until': False}
# geometry: represent (Live Map, area) and the game map (the uploaded SVG)
rep = {key(f['properties']['name']): f for f in json.load(open('raw/ca-ca.json'))['features']}
north = {key(f['properties']['name']): f for f in json.load(open('raw/ca-fed-north.json'))['features']}
svg = json.load(open('out/geo-ca-svg.json'))
svgk = {key(ALIAS.get(n, n)): n for n in svg['seats']}
METRO = {'Toronto', 'Vancouver', 'Montreal', 'Calgary', 'Edmonton', 'Ottawa', 'Winnipeg', 'Hamilton', 'Quebec', 'Mississauga', 'Brampton', 'Halifax', 'Surrey', 'Laval', 'Gatineau', 'Burnaby', 'Richmond', 'Markham', 'Scarborough', 'Etobicoke', 'York', 'Vaughan', 'Longueuil', 'Kitchener', 'London', 'Victoria', 'Regina', 'Saskatoon'}
seats = []; geo_seats = {}; live = []
num_of = {k: f['properties']['num'] for k, f in rep.items()}
assert set(R) == set(rep), (set(R) ^ set(rep))
for k in sorted(R, key=lambda k: num_of[k]):
    r = R[k]; m = M[k]
    name = RENAME.get(k, r['name'])
    sid = slug(name)
    prov = PROV[num_of[k][:2]]
    g = shape(rep[k]['geometry'])
    km2 = area_km2(g)
    metro = any(w.lower() in norm(name) for w in METRO) or km2 < 300
    cls = cls_of(km2, metro)
    holder = m['party'] if not m['until'] else max(r['votes'], key=r['votes'].get)
    member = None if m['until'] else m['member']
    rec = seat_record(sid, name, prov, cls, r['region'], AREA[prov], r['votes'], holder, member, demo_of(cls, prov, metro, rng))
    seats.append(rec)
    gs = svg['seats'][svgk[k]]
    geo_seats[sid] = {'main': gs['main'], 'insets': gs['insets'], 'label': gs['label']}
    lf = north.get(k) or rep[k]
    live.append({'type': 'Feature', 'properties': {'name': name.replace(' ¦', '').strip()}, 'geometry': lf['geometry']})
from collections import Counter
print(len(seats), Counter(s['holder'] for s in seats), Counter(s['cls'] for s in seats))
panels = [dict(p, seats=sorted(slug(RENAME.get(key(ALIAS.get(n, n)), R[key(ALIAS.get(n, n))]['name'])) for n in p['seats'])) for p in svg['panels']]
OUT = '/home/claude/hung-parliament'
json.dump(seats, open(f'{OUT}/src/data/caSeats.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump({'width': svg['width'], 'height': svg['height'], 'panels': panels, 'seats': geo_seats, 'source': 'Wikimedia Commons, Canada Election 2025 Results Map (2023 Representation Order)'}, open(f'{OUT}/src/data/caGeo.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump({'type': 'FeatureCollection', 'features': live}, open(f'{OUT}/geodata/ca.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print([ (s['name'], s['holder'], s.get('member')) for s in seats[:3]])
