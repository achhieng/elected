import re, unicodedata, math
from pyproj import Geod
GEOD = Geod(ellps='WGS84')
def slug(s):
    s = s.replace('—', '-').replace('–', '-').replace('œ', 'oe').replace('Œ', 'Oe')
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    s = s.replace("'", '')
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')
def area_km2(g):
    a, _ = GEOD.geometry_area_perimeter(g)
    return abs(a) / 1e6
def cls_of(km2, metro):
    if km2 < 45: return 'inner'
    if km2 < 400 or (metro and km2 < 1500): return 'outer'
    if km2 < 9000: return 'provincial'
    return 'rural'
def demo_of(cls, prov, metro, rng):
    base = {'inner': (37.5, 52, 38, 48, 104), 'outer': (40, 30, 30, 34, 108), 'provincial': (43, 26, 10, 23, 92), 'rural': (45, 22, 5, 18, 86)}[cls]
    age, rent, born, deg, inc = base
    if prov in ('ON', 'BC') and metro: born += 12
    if prov == 'QC': born *= 0.7
    if prov in ('NL', 'NB', 'NS', 'PE'): age += 2.5; born *= 0.45
    if prov in ('AB', 'SK'): age -= 2
    if prov in ('NT', 'NU', 'YT'): age -= 6; born = 8
    j = lambda x, s: round(x * (1 + (rng.random() - 0.5) * s), 1)
    return {'medianAge': j(age, 0.12), 'renters': j(rent, 0.3), 'bornOverseas': j(born, 0.4), 'degree': j(deg, 0.3), 'income': j(inc, 0.18),
            'mining': round((6 if prov in ('AB', 'SK', 'NL', 'NT', 'NU', 'YT') else 1.5) * (2 if cls == 'rural' else 0.6) * rng.random(), 1),
            'agriculture': round((7 if prov in ('SK', 'MB', 'AB', 'PE') else 2.5) * (2.2 if cls == 'rural' else 1 if cls == 'provincial' else 0.2) * rng.random(), 1)}
def shares(votes):
    t = sum(votes.values()) or 1
    return {k: round(v * 100 / t, 2) for k, v in sorted(votes.items(), key=lambda kv: -kv[1])}
def seat_record(sid, name, prov, cls, region, area, votes, holder, member, demo, enrol=None):
    name = name.replace(' ¦', '').strip()  # Wikipedia's recount footnote marker
    pr = shares(votes)
    top = sorted(pr.items(), key=lambda kv: -kv[1])[:2]
    a, b = top[0], top[1] if len(top) > 1 else (top[0][0], 0)
    tcp = [{'party': a[0], 'pct': round(a[1] * 100 / (a[1] + b[1]), 2)}, {'party': b[0], 'pct': round(b[1] * 100 / (a[1] + b[1]), 2)}]
    alp, lib = pr.get('ALP', 0), pr.get('LIB', 0)
    tpp = round(alp * 100 / (alp + lib), 2) if alp + lib else 50
    rec = {'id': sid, 'name': name, 'state': prov, 'cls': cls, 'region': region, 'area': area, 'enrolment': enrol or int(sum(votes.values()) / 0.66),
           'holder': holder, 'primaries': pr, 'tcp': tcp, 'tppAlp': tpp, 'nonClassic': {a[0], b[0]} != {'ALP', 'LIB'}, 'estimated': [], 'demo': demo}
    if member: rec['member'] = member
    return rec
