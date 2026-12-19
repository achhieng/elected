import json, os
from shapely.geometry import shape, mapping, MultiPolygon
from shapely.validation import make_valid
D='/home/claude/hung-parliament/geodata/'
def simp(f, tol, minA):
    d=json.load(open(D+f))
    for ft in d['features']:
        g=make_valid(shape(ft['geometry']).simplify(tol, preserve_topology=True)).buffer(0)
        ps=[p for p in (g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='Polygon' and p.area>=minA] or [max((p for p in (g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='Polygon'), key=lambda p:p.area)]
        rnd=lambda o: round(o,4) if isinstance(o,float) else [rnd(x) for x in o]
        ft['geometry']={'type':'MultiPolygon','coordinates':rnd(mapping(MultiPolygon(ps))['coordinates'])}
    json.dump(d,open(D+f,'w'),ensure_ascii=False,separators=(',',':'))
    print(f, os.path.getsize(D+f)//1024,'KB')
simp('ca.json', 0.0025, 0.0005)
for p in ['NL','QC','BC']: simp(f'caprov-{p}.json', 0.001, 0.00005)
