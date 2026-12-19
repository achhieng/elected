# Canada's ridings for the game: the game map (projected, with city insets) and the Live Map
# boundaries (longitude/latitude), for the House of Commons and the ten legislatures.
import json, math, os, sys
from shapely.geometry import shape, mapping, MultiPolygon, Polygon, box
from shapely.ops import transform, unary_union, polylabel
from shapely.validation import make_valid
from pyproj import Transformer
T = Transformer.from_crs('EPSG:4326', 'EPSG:3347', always_xy=True)
CENTRE = {}
OUT = '/home/claude/hung-parliament'
SRC = {'ca': 'raw/ca-ca.json', 'ON': 'raw/ca-caprov-ON.json', 'QC': 'raw/ca-qc2026.json', 'BC': 'raw/ca-caprov-BC.json', 'AB': 'raw/ca-caprov-AB.json',
       'SK': 'raw/ca-caprov-SK.json', 'MB': 'raw/ca-caprov-MB.json', 'NB': 'raw/ca-caprov-NB.json', 'NS': 'raw/ca-caprov-NS.json', 'PE': 'raw/ca-caprov-PE.json', 'NL': 'raw/ca-caprov-NL.json'}
INSETS = {
  'ca': [('van', 'Vancouver', [-123.3, 49.0, -122.45, 49.42]), ('cal', 'Calgary', [-114.35, 50.84, -113.85, 51.22]), ('edm', 'Edmonton', [-113.8, 53.38, -113.25, 53.7]),
         ('wpg', 'Winnipeg', [-97.35, 49.75, -96.95, 50.0]), ('son', 'Southern Ontario', [-83.2, 41.9, -76.5, 45.2]), ('gta', 'Greater Toronto', [-80.05, 43.3, -78.75, 44.2]),
         ('tor', 'Toronto', [-79.65, 43.57, -79.1, 43.87]), ('ott', 'Ottawa–Gatineau', [-76.05, 45.2, -75.4, 45.55]), ('mtl', 'Montréal', [-74.05, 45.35, -73.35, 45.75]),
         ('mtr', 'Greater Montréal', [-74.6, 45.0, -72.8, 46.1]), ('qc', 'Québec City', [-71.55, 46.7, -71.05, 47.0]), ('hfx', 'Halifax', [-63.8, 44.55, -63.4, 44.85])],
  'ON': [('son', 'Southern Ontario', [-83.2, 41.9, -74.3, 46.3]), ('gta', 'Greater Toronto', [-80.05, 43.3, -78.75, 44.2]), ('tor', 'Toronto', [-79.65, 43.57, -79.1, 43.87]),
         ('ham', 'Hamilton–Niagara', [-80.2, 42.85, -78.9, 43.4]), ('ott', 'Ottawa', [-76.1, 45.1, -75.3, 45.55]), ('lon', 'London–Kitchener', [-81.5, 42.85, -80.1, 43.6])],
  'QC': [('mtr', 'Greater Montréal', [-74.6, 45.0, -72.8, 46.1]), ('mtl', 'Montréal', [-74.05, 45.38, -73.45, 45.72]), ('qc', 'Québec City', [-71.6, 46.65, -70.95, 47.05]),
         ('sud', 'Southern Québec', [-76.6, 45.0, -69.5, 47.6])],
  'BC': [('low', 'Lower Mainland', [-123.4, 48.95, -121.7, 49.5]), ('van', 'Vancouver', [-123.27, 49.18, -122.85, 49.33]), ('vic', 'Victoria', [-123.65, 48.38, -123.25, 48.62]),
         ('kel', 'Okanagan', [-119.9, 49.7, -119.2, 50.4])],
  'AB': [('cal', 'Calgary', [-114.35, 50.84, -113.85, 51.22]), ('edm', 'Edmonton', [-113.8, 53.38, -113.25, 53.7])],
  'SK': [('reg', 'Regina', [-104.8, 50.38, -104.5, 50.53]), ('sas', 'Saskatoon', [-106.8, 52.05, -106.5, 52.22])],
  'MB': [('wpg', 'Winnipeg', [-97.35, 49.75, -96.95, 50.0])],
  'NB': [('mon', 'Moncton', [-64.95, 46.02, -64.65, 46.18]), ('sj', 'Saint John', [-66.25, 45.2, -65.9, 45.38]), ('fre', 'Fredericton', [-66.85, 45.88, -66.5, 46.03])],
  'NS': [('hfx', 'Halifax', [-63.8, 44.55, -63.4, 44.85]), ('cb', 'Cape Breton', [-60.6, 45.9, -59.8, 46.35])],
  'PE': [('cha', 'Charlottetown', [-63.25, 46.2, -63.03, 46.33])],
  'NL': [('sjn', "St. John's", [-52.95, 47.42, -52.62, 47.67])],
}
NAME_KEY = {'QC': 'NM_CEP'}

def feats(j):
    d = json.load(open(SRC[j]))
    out = []
    for f in d['features']:
        name = f['properties'].get(NAME_KEY.get(j, 'name'))
        g = make_valid(shape(f['geometry'])).buffer(0)
        out.append((name, f['properties'].get('num', '') or str(f['properties'].get('CO_CEP', '')), g))
    return out

def path_of(geom, nd=1):
    out = []
    polys = geom.geoms if hasattr(geom, 'geoms') else [geom]
    for p in polys:
        if p.geom_type != 'Polygon' or p.is_empty: continue
        for r in [p.exterior, *p.interiors]:
            c = list(r.coords)
            if len(c) < 4: continue
            x0, y0 = c[0]; s = f"M{x0:.{nd}f} {y0:.{nd}f}"; px, py = round(x0, nd), round(y0, nd)
            for x, y in c[1:]:
                x, y = round(x, nd), round(y, nd); dx, dy = round(x - px, nd), round(y - py, nd)
                if dx == 0 and dy == 0: continue
                s += f"l{dx:g} {dy:g}"; px, py = x, y
            out.append(s + 'z')
    return ''.join(out)

def label(g):
    big = max(g.geoms, key=lambda p: p.area) if hasattr(g, 'geoms') else g
    try: pt = polylabel(big, max(0.3, math.sqrt(big.area) / 60))
    except Exception: pt = big.representative_point()
    return [round(pt.x, 1), round(pt.y, 1)]

def clean(g, min_area):
    polys = [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon' and p.area >= min_area]
    if not polys:
        polys = [max((p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon'), key=lambda p: p.area)]
    return MultiPolygon(polys) if len(polys) > 1 else polys[0]

def build(j):
    global T
    fs = feats(j)
    if j != 'ca':
        # each province in a Lambert conic of its own, so its north is up
        b = unary_union([g for _, _, g in fs]).bounds
        lon0 = (b[0] + b[2]) / 2; la, lb = b[1] + (b[3] - b[1]) / 6, b[3] - (b[3] - b[1]) / 6
        T = Transformer.from_crs('EPSG:4326', f'+proj=lcc +lat_1={la} +lat_2={lb} +lat_0={(b[1]+b[3])/2} +lon_0={lon0} +datum=WGS84 +units=m', always_xy=True)
    else:
        T = Transformer.from_crs('EPSG:4326', 'EPSG:3347', always_xy=True)
    proj = [(n, num, transform(T.transform, g), g) for n, num, g in fs]
    allp = unary_union([p for _, _, p, _ in proj])
    x0, y0, x1, y1 = allp.bounds
    # the main map, up to 1300 x 1000, north up
    W, H = 1300, 1000
    k = min(W / (x1 - x0), H / (y1 - y0))
    mw, mh = (x1 - x0) * k, (y1 - y0) * k
    to_main = lambda x, y, z=None: ((x - x0) * k + 10, (y1 - y) * k + 10)
    # insets, in a column of two on the right
    ins = INSETS.get(j, [])
    col_w = 300; gap = 14
    cx = [mw + 40, mw + 40 + col_w + gap]
    cy = [10, 10]
    panels = []; shapes = {}
    seats = {}
    tol = 0.35 / k
    for n, num, p, g in proj:
        m = transform(to_main, p.simplify(tol))
        m = clean(make_valid(m).buffer(0), 0.04)
        seats[n] = {'main': path_of(m), 'insets': {}, 'label': {'main': label(m)}, 'num': num}
    for i, (pid, pname, bb) in enumerate(ins):
        bx0, by0 = T.transform(bb[0], bb[1]); bx1, by1 = T.transform(bb[2], bb[3])
        # the projected box (a little wider than the corner points: Lambert curves the parallels)
        corners = [T.transform(x, y) for x in (bb[0], bb[2]) for y in (bb[1], bb[3])]
        bx0 = min(c[0] for c in corners); bx1 = max(c[0] for c in corners); by0 = min(c[1] for c in corners); by1 = max(c[1] for c in corners)
        aspect = (by1 - by0) / (bx1 - bx0)
        w = col_w; h = min(320, w * aspect)
        if h < w * aspect: w = h / aspect
        c = 0 if cy[0] <= cy[1] else 1
        rx, ry = cx[c], cy[c] + 22
        cy[c] = ry + h + gap
        kk = w / (bx1 - bx0)
        to_in = lambda x, y, z=None, kk=kk, rx=rx, ry=ry, bx0=bx0, by1=by1: ((x - bx0) * kk + rx, (by1 - y) * kk + ry)
        fx0, fy0 = to_main(bx0, by1); fx1, fy1 = to_main(bx1, by0)
        clip = box(bx0, by0, bx1, by1)
        inside = []
        for n, num, p, g in proj:
            if not p.intersects(clip): continue
            q = p.intersection(clip)
            if q.is_empty or q.area < (bx1 - bx0) * (by1 - by0) * 0.0004: continue
            q = transform(to_in, q.simplify(0.4 / kk))
            q = make_valid(q).buffer(0)
            if q.is_empty: continue
            q = clean(q, 0.5)
            seats[n]['insets'][pid] = path_of(q)
            seats[n]['label'][pid] = label(q)
            inside.append(n)
        panels.append({'id': pid, 'name': pname, 'frame': [round(fx0, 1), round(fy0, 1), round(fx1 - fx0, 1), round(fy1 - fy0, 1)],
                       'rect': [round(rx, 1), round(ry, 1), round(w, 1), round(h, 1)], 'seats': inside})
    width = max(mw + 20, (max(cx) + col_w + 10) if ins else 0)
    height = max(mh + 20, max(cy) + 10 if ins else 0)
    # Live Map: longitude and latitude, simplified
    lt = 0.0015 if j == 'ca' else 0.0006
    live = []
    for n, num, p, g in proj:
        s = make_valid(g.simplify(lt, preserve_topology=True)).buffer(0)
        s = clean(s, 1e-7)
        coords = mapping(s)['coordinates']
        if s.geom_type == 'Polygon': coords = [coords]
        rnd = lambda o: round(o, 4) if isinstance(o, float) else [rnd(x) for x in o]
        live.append({'type': 'Feature', 'properties': {'name': n}, 'geometry': {'type': 'MultiPolygon', 'coordinates': rnd(coords)}})
    # province outlines (the federal map) and province centroids
    extra = {}
    return {'width': round(width), 'height': round(height), 'panels': panels, 'seats': seats}, {'type': 'FeatureCollection', 'features': live}, proj

if __name__ == '__main__':
    import pickle
    which = sys.argv[1:] or list(SRC)
    for j in which:
        geo, live, proj = build(j)
        json.dump(geo, open(f'out/geo-{j}.json', 'w'), separators=(',', ':'))
        json.dump(live, open(f'out/live-{j}.json', 'w'), separators=(',', ':'))
        pickle.dump([(n, num, g.centroid.x, g.centroid.y, g.area) for n, num, p, g in proj], open(f'out/cent-{j}.pkl', 'wb'))
        print(j, len(geo['seats']), geo['width'], geo['height'], os.path.getsize(f'out/geo-{j}.json') // 1024, 'KB', os.path.getsize(f'out/live-{j}.json') // 1024, 'KB live')
