import json, math, sys
src = open('/home/claude/tools/boothgeo.py').read(); ns = {}
exec("import math, re\n" + src[src.index('def path_rings'):src.index('def fit(')], ns)
ROOT = '/home/claude/hung-parliament'
bg = json.load(open(ROOT + '/src/data/boothGeo.json'))
GEOF = {'federal': 'electorates.json', 'nsw': 'nswGeo.json', 'vic': 'vicGeo.json', 'qld': 'qldGeo.json', 'wa': 'waGeo.json', 'sa': 'saGeo.json', 'nt': 'ntGeo.json'}
def feats(lon, lat, deg):
    Y = math.degrees(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))
    c = [1, lon, Y]
    if deg >= 2: c += [lon * lon, lon * Y, Y * Y]
    if deg >= 3: c += [lon ** 3, lon * lon * Y, lon * Y * Y, Y ** 3]
    return c
def ap(f, lon, lat):
    F = feats(lon, lat, f['d']); return sum(a * b for a, b in zip(F, f['x'])), sum(a * b for a, b in zip(F, f['y']))
def inside(x, y, rings):
    c = False
    for r in rings:
        for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1]):
            if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0 + 1e-12) + x0: c = not c
    return c
for j, gf in GEOF.items():
    geo = json.load(open(ROOT + '/src/data/' + gf)); fits = bg[j]['fit']
    main = fits.get('main')
    if not main: continue
    for p in geo['panels']:
        pan = p['id']; fx, fy, fw, fh = p['frame']; rx, ry, rw, rh = p['rect']
        def via(lon, lat):
            x, y = ap(main, lon, lat); return rx + (x - fx) * rw / fw, ry + (y - fy) * rh / fh
        a = b = tot = 0
        for sid, cs in bg[j]['places'].items():
            d = geo['seats'].get(sid, {}).get('insets', {}).get(pan)
            if not d: continue
            rings = ns['path_rings'](d)
            for _, (lon, lat) in cs.items():
                tot += 1
                if pan in fits: a += inside(*ap(fits[pan], lon, lat), rings)
                b += inside(*via(lon, lat), rings)
        use = 'via' if b >= a else 'own'
        if use == 'via': fits[pan] = {'via': 'main', 'frame': p['frame'], 'rect': p['rect']}
        print(j, pan, 'own', a, 'via', b, 'of', tot, '->', use, file=sys.stderr)
json.dump(bg, open(ROOT + '/src/data/boothGeo.json', 'w'), separators=(',', ':'))
