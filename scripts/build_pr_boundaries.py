#!/usr/bin/env python3
"""Real-world boundaries for the list-PR nations' Live Map (geodata/no|se|dk|fi|kh.json).

Source: Natural Earth 1:10m admin-1 (public domain), ne_10m_admin_1_states_provinces.shp.
  Norway   the 19 counties the Storting constituencies still follow: used as they are.
  Finland  the regions merged into the 13 electoral districts; Helsinki cut out of Uusimaa (approximate).
  Cambodia the provinces; Tboung Khmum cut from Kampong Cham along the Mekong (approximate).
  Sweden   the counties; Stockholm, Skane and Vastra Gotaland divided among their constituencies by the
           nearest municipal seat (approximate: Natural Earth has no municipal boundaries).
  Denmark  the regions; the capital region and central Jutland divided the same way; Bornholm and Funen
           by island; the Faroe Islands and Greenland whole.
Usage: python3 scripts/build_pr_boundaries.py <path to the .shp> <out dir>
"""
import json, sys
import shapefile
from shapely.geometry import shape, mapping, MultiPoint, Point, Polygon, LineString, MultiPolygon
from shapely.ops import unary_union, voronoi_diagram, split

SHP, OUT = sys.argv[1], sys.argv[2]
r = shapefile.Reader(SHP, encoding='utf-8')
ix = {f[0]: i for i, f in enumerate(r.fields[1:])}
BY = {}
for sr in r.iterShapeRecords():
    a = sr.record[ix['iso_a2']]
    if a in ('NO', 'SE', 'DK', 'FI', 'KH', 'GL', 'FO', 'AX'):
        g = shape(sr.shape.__geo_interface__).buffer(0)
        BY.setdefault(a, {})[sr.record[ix['name']]] = g

def polys(g):
    return [g] if g.geom_type == 'Polygon' else [p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon']

def by_seeds(area, seeds):
    """Divide an area among names by the nearest seed point (several seeds a name)."""
    pts, owner = [], []
    for name, lst in seeds.items():
        for xy in lst:
            pts.append(Point(xy)); owner.append(name)
    cells = voronoi_diagram(MultiPoint(pts), envelope=area.envelope.buffer(2))
    out = {}
    for c in cells.geoms:
        k = next((owner[i] for i, p in enumerate(pts) if c.contains(p)), None)
        if k is None:
            continue
        out.setdefault(k, []).append(c)
    return {k: unary_union(v).intersection(area).buffer(0) for k, v in out.items()}

def write(code, feats, tol):
    fs = []
    for name, g in feats.items():
        g = g.simplify(tol, preserve_topology=True).buffer(0)
        ps = sorted(polys(g), key=lambda p: -p.area)
        # the smallest islets go: they are specks at any zoom the map is read at
        keep = [p for p in ps if p.area >= ps[0].area * 0.0004 or p.area > 2e-4][:140]
        geom = mapping(MultiPolygon(keep))
        def rnd(c):
            return [rnd(x) for x in c] if isinstance(c[0], (list, tuple)) else [round(c[0], 4), round(c[1], 4)]
        fs.append({'type': 'Feature', 'properties': {'name': name}, 'geometry': {'type': 'MultiPolygon', 'coordinates': rnd(json.loads(json.dumps(geom['coordinates'])))}})
    with open(f'{OUT}/{code}.json', 'w') as f:
        json.dump({'type': 'FeatureCollection', 'features': fs}, f, ensure_ascii=False, separators=(',', ':'))
    print(code, len(fs), 'features')

# ---------------------------------------------------------------- Norway
NO = {k: v for k, v in BY['NO'].items() if k not in ('Svalbard', 'Bouvet Island')}
write('no', NO, 0.004)

# ---------------------------------------------------------------- Finland
F = BY['FI']
helsinki_box = Polygon([(24.78, 60.08), (25.27, 60.08), (25.27, 60.30), (24.93, 60.30), (24.83, 60.26), (24.78, 60.20)])
FI = {
    'Helsinki': F['Uusimaa'].intersection(helsinki_box),
    'Uusimaa': F['Uusimaa'].difference(helsinki_box),
    'Varsinais-Suomi': F['Finland Proper'],
    'Satakunta': F['Satakunta'],
    'Åland': unary_union(list(BY['AX'].values())),
    'Häme': unary_union([F['Tavastia Proper'], F['Päijät-Häme']]),
    'Pirkanmaa': F['Pirkanmaa'],
    'Southeast Finland': unary_union([F['Kymenlaakso'], F['South Karelia'], F['Southern Savonia']]),
    'Savo-Karelia': unary_union([F['Northern Savonia'], F['North Karelia']]),
    'Vaasa': unary_union([F['Ostrobothnia'], F['Southern Ostrobothnia'], F['Central Ostrobothnia']]),
    'Central Finland': F['Central Finland'],
    'Oulu': unary_union([F['Northern Ostrobothnia'], F['Kainuu']]),
    'Lapland': F['Lapland'],
}
write('fi', FI, 0.004)

# ---------------------------------------------------------------- Cambodia
K = BY['KH']
KH_NAMES = {
    'Bântéay Méanchey': 'Banteay Meanchey', 'Batdâmbâng': 'Battambang', 'Kâmpóng Chhnang': 'Kampong Chhnang', 'Kâmpóng Spœ': 'Kampong Speu',
    'Kâmpóng Thum': 'Kampong Thom', 'Kâmpôt': 'Kampot', 'Kândal': 'Kandal', 'Kaôh Kong': 'Koh Kong', 'Krâchéh': 'Kratie', 'Môndól Kiri': 'Mondulkiri',
    'Phnom Penh': 'Phnom Penh', 'Preah Vihéar': 'Preah Vihear', 'Prey Vêng': 'Prey Veng', 'Pouthisat': 'Pursat', 'Rôtânôkiri': 'Ratanakiri',
    'Siemréab': 'Siem Reap', 'Krong Preah Sihanouk': 'Preah Sihanouk', 'Stœng Trêng': 'Stung Treng', 'Svay Rieng': 'Svay Rieng', 'Takêv': 'Takeo',
    'Otdar Mean Chey': 'Oddar Meanchey', 'Kep': 'Kep', 'Krong Pailin': 'Pailin',
}
KH = {KH_NAMES[k]: v for k, v in K.items() if k in KH_NAMES}
mekong = LineString([(105.92, 12.70), (105.90, 12.30), (105.76, 12.22), (105.66, 12.29), (105.55, 12.24), (105.49, 12.10), (105.47, 11.98), (105.46, 11.85), (105.40, 11.75), (105.33, 11.40)])
west, east = [], []
for part in polys(K['Kâmpóng Cham']):
    for piece in split(part, mekong).geoms:
        (east if piece.representative_point().x > 105.58 else west).append(piece)
KH['Kampong Cham'] = unary_union(west)
KH['Tboung Khmum'] = unary_union(east)
write('kh', KH, 0.002)

# ---------------------------------------------------------------- Sweden
S = BY['SE']
SE = {
    'Uppsala': S['Uppsala'], 'Södermanland': S['Södermanland'], 'Östergötland': S['Östergötland'], 'Jönköping': S['Jönköping'], 'Kronoberg': S['Kronoberg'],
    'Kalmar': S['Kalmar'], 'Gotland': S['Gotland'], 'Blekinge': S['Blekinge'], 'Halland': S['Halland'], 'Värmland': S['Värmland'], 'Örebro': S['Orebro'],
    'Västmanland': S['Västmanland'], 'Dalarna': S['Dalarna'], 'Gävleborg': S['Gävleborg'], 'Västernorrland': S['Västernorrland'], 'Jämtland': S['Jämtland'],
    'Västerbotten': S['Västerbotten'], 'Norrbotten': S['Norrbotten'],
}
SE.update(by_seeds(S['Stockholm'], {
    'Stockholm Municipality': [(18.07, 59.33), (17.95, 59.345), (17.87, 59.365), (18.03, 59.29), (18.08, 59.27), (18.0, 59.275), (18.13, 59.265), (17.95, 59.395), (17.90, 59.28), (18.09, 59.24), (18.10, 59.35), (17.93, 59.31)],
    'Stockholm County': [(18.0, 59.365), (17.97, 59.375), (18.16, 59.365), (18.04, 59.405), (18.07, 59.44), (17.95, 59.43), (17.83, 59.42), (18.17, 59.31), (17.98, 59.235), (18.23, 59.24), (17.83, 59.20), (17.80, 59.29),
                         (18.14, 59.17), (17.63, 59.20), (17.95, 58.90), (18.70, 59.76), (17.72, 59.62), (17.91, 59.52), (18.08, 59.53), (18.30, 59.48), (18.33, 59.40), (18.40, 59.32), (17.63, 59.52), (17.43, 59.18), (17.77, 59.20),
                         (18.9, 59.5), (18.6, 59.2), (18.2, 59.0), (18.4, 60.0), (17.75, 59.35)],
}))
SE.update(by_seeds(S['Skåne'], {
    'Malmö Municipality': [(13.0, 55.60), (13.05, 55.57), (12.94, 55.57), (13.10, 55.545), (13.08, 55.585), (13.02, 55.55)],
    'Skåne W': [(12.70, 56.05), (12.83, 55.87), (12.56, 56.20), (12.92, 56.08), (13.11, 55.91), (13.30, 55.84), (13.54, 55.93), (13.66, 55.85), (12.78, 55.98), (13.0, 55.85), (13.4, 55.88)],
    'Skåne NE': [(12.86, 56.24), (12.85, 56.43), (12.94, 56.13), (13.13, 56.13), (13.28, 56.28), (13.39, 56.14), (13.77, 56.16), (13.99, 56.38), (14.08, 56.25), (14.16, 56.03), (14.47, 56.07), (13.95, 55.54), (14.35, 55.56),
                 (14.3, 55.92), (14.1, 55.72), (14.09, 55.83), (13.98, 55.93), (13.66, 56.34), (13.6, 56.16), (14.2, 55.45), (13.9, 55.6)],
    'Skåne S': [(13.19, 55.70), (13.07, 55.67), (13.11, 55.79), (13.07, 55.63), (13.21, 55.64), (13.23, 55.51), (13.02, 55.47), (13.16, 55.38), (13.50, 55.48), (13.82, 55.43), (13.71, 55.63), (13.49, 55.63), (13.35, 55.67),
                (13.4, 55.6), (13.35, 55.72), (12.84, 55.40), (13.36, 55.34), (13.78, 55.70), (13.0, 55.75)],
}))
SE.update(by_seeds(S['Västra Götaland'], {
    'Göteborg Municipality': [(11.97, 57.71), (11.90, 57.74), (11.77, 57.72), (12.13, 57.80), (11.91, 57.65), (11.94, 57.63), (12.07, 57.75), (11.9, 57.78), (11.79, 57.62), (12.0, 57.68), (11.82, 57.68)],
    'Västra Götaland W': [(12.12, 57.66), (12.30, 57.69), (12.45, 57.70), (11.97, 57.87), (11.59, 57.89), (11.43, 58.27), (11.68, 58.47), (12.02, 57.65), (12.05, 57.61), (11.68, 58.24), (12.10, 57.74), (11.25, 58.36), (11.82, 58.07),
                          (11.17, 58.94), (11.32, 58.72), (11.55, 57.99), (11.94, 58.35), (11.92, 58.22), (11.65, 57.71), (11.85, 57.94), (11.53, 58.58), (11.26, 58.93), (11.5, 58.75), (11.8, 58.63)],
    'Västra Götaland N': [(12.05, 57.90), (12.12, 57.96), (12.2, 58.0), (12.53, 57.93), (12.53, 58.12), (12.23, 59.03), (11.93, 58.91), (11.99, 58.57), (13.02, 58.08), (12.27, 57.77), (12.36, 57.81), (12.3, 57.84), (12.13, 58.13),
                          (12.45, 58.70), (12.29, 58.28), (12.81, 58.03), (12.32, 58.38), (12.36, 58.56), (12.70, 59.05), (12.2, 58.2), (12.1, 58.75)],
    'Västra Götaland S': [(12.57, 57.67), (12.94, 57.72), (13.0, 57.83), (12.69, 57.51), (12.43, 57.55), (12.47, 57.35), (13.11, 57.50), (13.35, 57.48), (13.42, 57.79), (13.09, 57.72), (12.85, 57.63), (12.9, 57.36), (13.28, 57.85), (13.4, 57.3)],
    'Västra Götaland E': [(12.72, 58.19), (13.55, 58.17), (12.68, 58.33), (14.10, 58.99), (13.49, 58.53), (14.28, 58.30), (14.51, 58.54), (13.16, 58.50), (13.82, 58.71), (13.44, 58.39), (13.85, 58.39), (14.16, 58.42), (13.96, 58.18),
                          (14.13, 58.71), (12.95, 58.26), (13.18, 58.3), (13.33, 58.13), (13.72, 58.27), (14.22, 58.86), (13.9, 57.98)],
}))
write('se', SE, 0.004)

# ---------------------------------------------------------------- Denmark
D = BY['DK']
hov = polys(D['Hovedstaden'])
born = unary_union([p for p in hov if p.centroid.x > 14.3])
cap = unary_union([p for p in hov if p.centroid.x <= 14.3])
syd = polys(D['Syddanmark'])
main = max(syd, key=lambda p: p.area)
funen = unary_union([p for p in syd if p is not main and p.centroid.x >= 10.05])
DK = {
    'North Jutland': D['Nordjylland'], 'Zealand': D['Sjaælland'], 'Bornholm': born, 'Funen': funen,
    'South Jutland': unary_union([p for p in syd if p is main or p.centroid.x < 10.05]),
    'Faroe Islands': unary_union(list(BY['FO'].values())), 'Greenland': unary_union(list(BY['GL'].values())),
}
DK.update(by_seeds(cap, {
    'Copenhagen': [(12.57, 55.68), (12.53, 55.68), (12.60, 55.63), (12.67, 55.59), (12.50, 55.705), (12.51, 55.66), (12.60, 55.65), (12.58, 55.71), (12.62, 55.61)],
    'Greater Copenhagen': [(12.55, 55.75), (12.50, 55.77), (12.47, 55.74), (12.44, 55.72), (12.45, 55.68), (12.47, 55.64), (12.42, 55.65), (12.40, 55.67), (12.36, 55.66), (12.37, 55.63), (12.35, 55.61), (12.27, 55.65), (12.36, 55.73), (12.2, 55.66)],
    'North Zealand': [(12.50, 55.82), (12.50, 55.88), (12.40, 55.97), (12.59, 56.03), (12.30, 56.07), (12.31, 55.93), (12.36, 55.87), (12.37, 55.79), (12.22, 55.76), (12.07, 55.84), (12.02, 55.97), (12.15, 55.72)],
}))
DK.update(by_seeds(D['Midtjylland'], {
    'East Jutland': [(10.2, 56.15), (10.04, 56.46), (10.87, 56.41), (10.68, 56.2), (10.48, 56.3), (10.06, 56.27), (10.05, 56.33), (9.55, 56.17), (9.93, 56.04), (10.15, 55.97), (9.85, 55.86), (9.70, 55.77), (10.6, 55.85), (9.61, 55.97),
                     (9.43, 56.28), (9.9, 56.39), (10.0, 55.71), (10.3, 56.55), (9.45, 56.05)],
    'West Jutland': [(9.40, 56.45), (9.03, 56.57), (8.62, 56.36), (8.59, 56.49), (8.31, 56.55), (8.97, 56.14), (9.16, 56.14), (9.13, 55.94), (8.24, 56.09), (8.49, 55.95), (9.66, 56.38), (9.17, 56.31), (9.5, 56.61), (8.52, 55.9), (9.4, 55.96), (9.0, 56.8), (9.75, 56.5)],
}))
write('dk', DK, 0.003)
