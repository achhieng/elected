import json
from shapely.geometry import Polygon, MultiPolygon
from shapely.ops import unary_union
from shapely.validation import make_valid
P=json.load(open('polys.json'))
def geom(entries):
    ps=[]
    for e in entries:
        for r in e['rings']:
            if len(r)>=3:
                g=make_valid(Polygon(r)); 
                if not g.is_empty: ps.append(g.buffer(0))
    return unary_union(ps)
st={}
for k,v in P.items():
    if not any('Lower48' in e['anc'] for e in v) or k=='State_Borders': continue
    s=k.split('-')[0]
    st.setdefault(s,[]).append(geom(v))
cent={s:list(unary_union(gs).centroid.coords[0]) for s,gs in st.items()}
json.dump(cent,open('svgcent.json','w')); print(len(cent))
