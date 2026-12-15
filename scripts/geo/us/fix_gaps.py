# Fill the slivers between districts and resolve overlaps: every point of land in a state belongs to
# exactly one district. Gaps are given to the district they share the most edge with.
import pickle, json
from shapely.geometry import shape, Polygon, MultiPolygon
from shapely.ops import unary_union
from shapely.validation import make_valid
from shapely.strtree import STRtree
G=pickle.load(open('dist_geom.pkl','rb'))
keys=sorted(G)
geoms=[make_valid(G[k]).buffer(0) for k in keys]
def polys(g):
    if g.is_empty: return []
    if g.geom_type=='Polygon': return [g]
    if g.geom_type=='MultiPolygon': return list(g.geoms)
    if hasattr(g,'geoms'): return [p for x in g.geoms for p in polys(x)]
    return []
# 1. overlaps: smaller districts keep their shape, bigger ones give way
order=sorted(range(len(keys)),key=lambda i:geoms[i].area)
tree=STRtree(geoms)
done=[]
fixed=[None]*len(keys)
taken=[]
for i in order:
    g=geoms[i]
    near=[j for j in tree.query(g) if fixed[j] is not None and j!=i]
    if near: g=g.difference(unary_union([fixed[j] for j in near]))
    fixed[i]=MultiPolygon(polys(make_valid(g).buffer(0)))
U=unary_union(fixed)
# 2. the land to cover: the districts closed over slivers, plus the states inside 3 km of a district
st=json.load(open('states_ll.json'))
S=unary_union([make_valid(shape(f['geometry'])).buffer(0) for f in st['features']])
N=U.buffer(0.012,join_style=2).buffer(-0.012,join_style=2)
F=unary_union([N, S.intersection(U.buffer(0.03))])
gap=F.difference(U)
parts=[p for p in polys(gap) if p.area>1e-9]
print('gap parts',len(parts),'area',round(gap.area,4))
tree=STRtree(fixed)
add=[[] for _ in keys]
for p in parts:
    pb=p.buffer(0.0015)
    cand=tree.query(pb)
    best=None;bv=0
    for j in cand:
        v=pb.intersection(fixed[j]).area
        if v>bv: bv=v;best=j
    if best is None:
        # nearest
        best=min(range(len(keys)),key=lambda j:fixed[j].distance(p))
    add[best].append(p)
out={}
for i,k in enumerate(keys):
    g=unary_union([fixed[i]]+add[i]) if add[i] else fixed[i]
    g=make_valid(g).buffer(0)
    # drop specks
    ps=[q for q in polys(g) if q.area>2e-6]
    out[k]=MultiPolygon([Polygon(q.exterior.coords,[h.coords for h in q.interiors if Polygon(h).area>2e-6]) for q in ps])
U2=unary_union(list(out.values()))
tot=sum(g.area for g in out.values())
print('after: sum',round(tot,3),'union',round(U2.area,3),'overlap',round(tot-U2.area,4))
N2=U2.buffer(0.006,join_style=2).buffer(-0.006,join_style=2)
print('remaining slivers', round(N2.difference(U2).area,4))
pickle.dump(out,open('dist_geom_fixed.pkl','wb'))
