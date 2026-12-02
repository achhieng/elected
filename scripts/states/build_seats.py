# Builds src/data/{wa,sa,nt,tas,act}Seats.json from scripts/<state>/results.txt.
#   WA: 59 Legislative Assembly districts, 2025 election (WAEC; Wikipedia results page)
#   SA: 47 House of Assembly districts, 2026 election (ECSA; Wikipedia, Antony Green's results)
#   NT: 25 Legislative Assembly divisions, 2024 election (NTEC; Wikipedia)
#   TAS: 5 House of Assembly divisions x 7 members, 2025 election (TEC; Wikipedia)
#   ACT: 5 Legislative Assembly electorates x 5 members, 2024 election (Elections ACT; Wikipedia)
# Hare-Clark electorates are stored one entry per member ("Bass 1" ... "Bass 7"), each carrying the
# electorate's first preferences and the party that holds that member's place.
# Demographics are borrowed from the federal division covering most of each district.
import json, re, os
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, '..', '..')
fed = {d['id']: d for d in json.load(open(os.path.join(root, 'src/data/seats.json')))}
slug = lambda n: re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-')

CODE = {'Labor': 'ALP', 'Liberal': 'LIB', 'National': 'NAT', 'Greens': 'GRN', 'One Nation': 'ONP', 'Christians': 'ACP', 'Legalise Cannabis': 'LCA',
        'Shooters, Fishers, Farmers': 'SFF', 'Animal Justice': 'AJP', 'Libertarian': 'LBT', 'Family First': 'FF', 'Australian Family': 'FF', 'Country Liberal': 'CLP',
        'Independent Socialist': 'SOC', 'Independents for Canberra': 'IND'}
code = lambda p: CODE.get(p, 'IND')

def fedmap(s): return dict(x.split(':') for x in s.split())

CFG = {
 'wa': dict(state='WA', file='wa/results.txt', fed=fedmap('''kimberley:durack pilbara:durack mid-west:durack geraldton:durack central-wheatbelt:o-connor kalgoorlie:o-connor roe:o-connor albany:o-connor
   warren-blackwood:forrest vasse:forrest bunbury:forrest collie-preston:forrest murray-wellington:canning butler:pearce wanneroo:pearce mindarie:pearce joondalup:moore
   hillarys:moore carine:moore kingsley:moore landsdale:cowan girrawheen:cowan west-swan:cowan swan-hills:bullwinkel kalamunda:bullwinkel forrestfield:hasluck midland:hasluck
   bassendean:perth morley:cowan maylands:perth mount-lawley:perth balcatta:perth scarborough:curtin churchlands:curtin cottesloe:curtin nedlands:curtin perth:perth
   south-perth:swan victoria-park:swan belmont:swan cannington:burt riverton:tangney bateman:tangney bicton:fremantle fremantle:fremantle bibra-lake:fremantle cockburn:fremantle
   jandakot:tangney southern-river:burt thornlie:burt armadale:burt oakford:canning darling-range:bullwinkel kwinana:brand rockingham:brand baldivis:brand
   secret-harbour:brand mandurah:canning dawesville:canning'''),
   regions={'Mining and Pastoral': 'kimberley pilbara kalgoorlie', 'Agricultural': 'mid-west geraldton central-wheatbelt roe',
            'South West': 'albany warren-blackwood vasse bunbury collie-preston murray-wellington',
            'Peel': 'mandurah dawesville', 'North Metropolitan': 'butler wanneroo mindarie joondalup hillarys carine kingsley landsdale girrawheen balcatta scarborough churchlands cottesloe nedlands perth mount-lawley',
            'East Metropolitan': 'west-swan swan-hills kalamunda forrestfield midland bassendean morley maylands belmont darling-range armadale',
            'South Metropolitan': 'south-perth victoria-park cannington riverton bateman bicton fremantle bibra-lake cockburn jandakot southern-river thornlie oakford kwinana rockingham baldivis secret-harbour'},
   area=lambda r: 'Regional Western Australia' if r in ('Mining and Pastoral', 'Agricultural', 'South West') else 'Greater Perth',
   inner='perth mount-lawley maylands victoria-park nedlands cottesloe churchlands south-perth fremantle bicton scarborough',
   city='bunbury geraldton albany kalgoorlie mandurah dawesville', turnout=0.86, tpp=57.2),
 'sa': dict(state='SA', file='sa/results.txt', fed=fedmap('''flinders:grey giles:grey stuart:grey narungga:grey ngadjuri:grey chaffey:barker schubert:barker kavel:mayo heysen:mayo
   mawson:mayo finniss:mayo hammond:barker mackillop:barker mount-gambier:barker taylor:spence light:spence elizabeth:spence king:makin ramsay:spence playford:makin
   florey:makin wright:makin newland:makin morialta:sturt bragg:sturt dunstan:sturt hartley:sturt torrens:makin enfield:adelaide port-adelaide:hindmarsh lee:hindmarsh
   cheltenham:hindmarsh croydon:adelaide adelaide:adelaide west-torrens:hindmarsh colton:hindmarsh morphett:boothby badcoe:adelaide unley:adelaide waite:boothby
   elder:boothby gibson:boothby davenport:boothby black:kingston reynell:kingston hurtle-vale:kingston kaurna:kingston'''),
   regions={'Outback and Eyre': 'flinders giles stuart', 'Mid North and Riverland': 'narungga ngadjuri chaffey schubert', 'Hills and Fleurieu': 'kavel heysen mawson finniss',
            'South East and Murraylands': 'hammond mackillop mount-gambier', 'Northern Adelaide': 'taylor light elizabeth king ramsay playford florey wright newland',
            'Eastern Adelaide': 'morialta bragg dunstan hartley torrens', 'Western Adelaide': 'enfield port-adelaide lee cheltenham croydon adelaide west-torrens colton',
            'Southern Adelaide': 'morphett badcoe unley waite elder gibson davenport black reynell hurtle-vale kaurna'},
   area=lambda r: 'Greater Adelaide' if 'Adelaide' in r else 'Regional South Australia',
   inner='adelaide unley dunstan bragg croydon badcoe west-torrens enfield', city='mount-gambier giles stuart', turnout=0.88, tpp=55.7),
 'nt': dict(state='NT', file='nt/results.txt', fed=fedmap('''namatjira:lingiari araluen:lingiari braitling:lingiari gwoja:lingiari barkly:lingiari arnhem:lingiari mulka:lingiari
   arafura:lingiari katherine:lingiari daly:lingiari goyder:lingiari nelson:lingiari brennan:solomon blain:solomon drysdale:solomon spillett:solomon fong-lim:solomon
   karama:solomon sanderson:solomon johnston:solomon wanguri:solomon casuarina:solomon nightcliff:solomon fannie-bay:solomon port-darwin:solomon'''),
   regions={'Darwin': 'fong-lim karama sanderson johnston wanguri casuarina nightcliff fannie-bay port-darwin', 'Palmerston and Rural': 'brennan blain drysdale spillett nelson goyder',
            'Alice Springs': 'araluen braitling', 'The Bush': 'namatjira gwoja barkly arnhem mulka arafura katherine daly'},
   area=lambda r: 'Greater Darwin' if r in ('Darwin', 'Palmerston and Rural') else 'Regional Territory',
   inner='nightcliff fannie-bay port-darwin casuarina johnston', city='araluen braitling katherine', turnout=0.72, tpp=42.7),
 'tas': dict(state='TAS', file='tas/results.txt', members=7, fed=lambda e: slug(e), regions=None, turnout=0.9),
 'act': dict(state='ACT', file='act/results.txt', members=5, fed=lambda e: {'brindabella': 'bean', 'ginninderra': 'fenner', 'kurrajong': 'canberra', 'murrumbidgee': 'bean', 'yerrabi': 'fenner'}[slug(e)], regions=None, turnout=0.87),
}

def parse_votes(part):
    out = {}
    for x in part.split(':', 1)[1].split(';'):
        p, pct = x.strip().rsplit(' ', 1)
        k = code(p)
        out[k] = round(out.get(k, 0) + float(pct), 2)
    return out

def build(jur):
    c = CFG[jur]
    seats = []
    for line in open(os.path.join(here, '..', c['file'])):
        line = line.strip()
        if not line or line.startswith('#'): continue
        name, fp, third, formal = line.split('|')
        formal = int(formal.replace('formal=', '').replace(',', ''))
        prim = dict(sorted(parse_votes(fp).items(), key=lambda x: -x[1]))
        if third.startswith('TCP'):
            pair = sorted([{'party': p, 'pct': v} for p, v in parse_votes(third).items()], key=lambda x: -x['pct'])
            sid = slug(name)
            region = next(r for r, ids in c['regions'].items() if sid in ids.split())
            cls = 'inner' if sid in c['inner'].split() else 'outer' if c['area'](region).startswith('Greater') else 'provincial' if sid in c['city'].split() else 'rural'
            parties = {t['party'] for t in pair}
            coal = 'CLP' if 'CLP' in prim else 'LIB' if prim.get('LIB', 0) >= prim.get('NAT', 0) else 'NAT'
            if parties == {'ALP', coal}:
                tpp = next(t['pct'] for t in pair if t['party'] == 'ALP')
            else:
                right = sum(prim.get(p, 0) for p in ('LIB', 'NAT', 'CLP'))
                tpp = 50 + (prim.get('ALP', 0) - right) * 0.75 + prim.get('GRN', 0) * 0.35 - (prim.get('ONP', 0) + prim.get('FF', 0) + prim.get('SFF', 0) + prim.get('ACP', 0)) * 0.25
                tpp = max(15, min(85, round(tpp, 2)))
            f = c['fed'][sid]
            seats.append({'id': sid, 'name': name, 'state': c['state'], 'cls': cls, 'region': region, 'area': c['area'](region), 'enrolment': round(formal / c['turnout']),
                          'holder': pair[0]['party'], 'primaries': prim, 'tcp': pair, 'tppAlp': tpp, 'nonClassic': parties != {'ALP', coal}, 'estimated': [], 'demo': fed[f]['demo'], 'fed': f})
        else:
            # a Hare-Clark electorate: one entry per member, in the order the parties hold them
            elected = []
            for x in third.split(':', 1)[1].split(';'):
                p, n = x.strip().rsplit(' ', 1)
                elected += [p] * int(n)
            k = c['members']
            assert len(elected) == k, (name, elected)
            elected.sort(key=lambda p: (-prim.get(p, 0), p))
            f = c['fed'](name)
            right = prim.get('LIB', 0)
            tpp = max(15, min(85, round(50 + (prim.get('ALP', 0) - right) * 0.75 + prim.get('GRN', 0) * 0.4 - prim.get('SFF', 0) * 0.25, 2)))
            for i, p in enumerate(elected):
                other = next((q for q in prim if q != p), 'IND')
                seats.append({'id': f'{slug(name)}-{i + 1}', 'name': name, 'state': c['state'], 'cls': 'inner' if jur == 'act' and name == 'Kurrajong' else 'outer' if jur == 'act' or name in ('Clark', 'Franklin') else 'provincial' if name in ('Bass', 'Braddon') else 'rural',
                              'region': name, 'area': name, 'enrolment': round(formal / c['turnout'] / k), 'holder': p, 'primaries': prim,
                              'tcp': [{'party': p, 'pct': 55.0}, {'party': other, 'pct': 45.0}], 'tppAlp': tpp, 'nonClassic': True, 'estimated': [], 'demo': fed[f]['demo'], 'fed': f,
                              'electorate': name, 'slot': i + 1, 'members': k, 'elected': elected})
    # non-classic seats carry an estimated Labor two-party vote: shift those estimates together so
    # the statewide figure matches the published two-party-preferred result
    if c.get('tpp'):
        est = [x for x in seats if x['nonClassic']]
        allv = sum(x['enrolment'] for x in seats)
        now = sum(x['tppAlp'] * x['enrolment'] for x in seats) / allv
        shift = (c['tpp'] - now) * allv / max(1, sum(x['enrolment'] for x in est))
        for x in est: x['tppAlp'] = max(12, min(88, round(x['tppAlp'] + shift, 2)))
    tot, totv = {}, 0
    for s in seats:
        for p, v in s['primaries'].items(): tot[p] = tot.get(p, 0) + v * s['enrolment']
        totv += s['enrolment']
    from collections import Counter
    print(jur, len(seats), dict(Counter(s['holder'] for s in seats)), {p: round(v / totv, 2) for p, v in sorted(tot.items(), key=lambda x: -x[1])[:6]},
          'tpp', round(sum(s['tppAlp'] * s['enrolment'] for s in seats) / totv, 2))
    json.dump(seats, open(os.path.join(root, f'src/data/{jur}Seats.json'), 'w'), separators=(',', ':'))

for j in CFG: build(j)
