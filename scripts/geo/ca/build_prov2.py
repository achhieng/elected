import sys, json, pickle, random, re
sys.path.insert(0, '/home/claude/ca')
from common_ca import *
from build_prov import key, ALIAS, BOUNDS, fed_at, fedseats, PAGES
from shapely.geometry import shape
rng = random.Random(1867)
out = pickle.load(open('out/prov-raw.pkl', 'rb'))
OUTD = '/home/claude/hung-parliament'
AREA = {'ON': 'Ontario', 'QC': 'Québec', 'BC': 'British Columbia', 'AB': 'Alberta', 'SK': 'Saskatchewan', 'MB': 'Manitoba', 'NB': 'New Brunswick', 'NS': 'Nova Scotia', 'PE': 'Prince Edward Island', 'NL': 'Newfoundland and Labrador'}
allseats = {}; allgeo = {}
for P, (bnames, results, members) in out.items():
    geo = json.load(open(f'out/geo-{P}.json'))
    live = json.load(open(f'out/live-{P}.json'))
    nk = 'NM_CEP' if P == 'QC' else 'name'
    al = ALIAS.get(P, {}); K = lambda s: key(al.get(s, s))
    # names: the member list's spelling where it has one, else the boundary file's
    seats = []; gseats = {}; idof = {}
    for k, f in sorted(bnames.items(), key=lambda kv: kv[1]['properties'][nk]):
        bname = f['properties'][nk]
        name = results[k]['name'] if k in results else bname
        sid = f'{P.lower()}-{slug(name)}'
        idof[bname] = (sid, name)
        g = shape(f['geometry']).buffer(0)
        km2 = area_km2(g)
        c = g.representative_point()
        fname = fed_at(c)
        fs = fedseats.get(fname)
        metro = km2 < 250 or (fs and fs['cls'] in ('inner', 'outer'))
        cls = cls_of(km2, metro)
        r = results[k]; m = members.get(k, {'member': None, 'party': max(r['votes'], key=r['votes'].get), 'until': True})
        holder = m['party'] if not m['until'] else max(r['votes'], key=r['votes'].get)
        rec = seat_record(sid, name, P, cls, fs['region'] if fs else AREA[P], AREA[P], r['votes'], holder, None if m['until'] else m['member'], demo_of(cls, P, metro, rng))
        if fs: rec['fed'] = fs['id']
        seats.append(rec)
    for bname, s in geo['seats'].items():
        sid, name = idof[bname]
        gseats[sid] = {'main': s['main'], 'insets': s['insets'], 'label': s['label']}
    panels = [dict(p, seats=sorted(idof[n][0] for n in p['seats'])) for p in geo['panels']]
    allgeo[P] = {'width': geo['width'], 'height': geo['height'], 'panels': panels, 'seats': gseats, 'source': 'Elections boundaries via Represent (Open North); Élections Québec 2026 map'}
    for ft in live['features']: ft['properties'] = {'name': idof[ft['properties']['name']][1], 'st': P}
    json.dump(live, open(f'{OUTD}/geodata/caprov-{P}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    allseats[P] = seats
    from collections import Counter
    print(P, len(seats), dict(Counter(s['holder'] for s in seats)), sum(1 for s in seats if 'fed' not in s), 'without a federal riding')
json.dump(allseats, open(f'{OUTD}/src/data/caProvSeats.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(allgeo, open(f'{OUTD}/src/data/caProvGeo.json', 'w'), ensure_ascii=False, separators=(',', ':'))
import os
print(os.path.getsize(f'{OUTD}/src/data/caProvSeats.json') // 1024, 'KB seats', os.path.getsize(f'{OUTD}/src/data/caProvGeo.json') // 1024, 'KB geo')
