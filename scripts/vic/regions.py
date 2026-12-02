import json, re
from shapely.geometry import Polygon
from shapely.ops import unary_union
g=json.load(open('/home/claude/geo2/vicGeo.json'))
seats={s['id']:s for s in json.load(open('vic_seats.json'))}
def parse(d):
    polys=[]
    for sub in re.findall(r'M[^M]+',d):
        toks=re.findall(r'[Mlz]|-?[\d.]+',sub)
        pts=[];i=0;x=y=0
        while i<len(toks):
            t=toks[i]
            if t=='M': x=float(toks[i+1]);y=float(toks[i+2]);pts.append((x,y));i+=3
            elif t=='l': x+=float(toks[i+1]);y+=float(toks[i+2]);pts.append((x,y));i+=3
            elif t=='z': i+=1
            else: x+=float(toks[i]);y+=float(toks[i+1]);pts.append((x,y));i+=2
        if len(pts)>2: polys.append(Polygon(pts).buffer(0))
    return polys
out={}
by={}
for sid,s in g['seats'].items():
    by.setdefault(seats[sid]['state'],[]).extend(parse(s['main']))
def to_d(geom):
    gs=[geom] if geom.geom_type=='Polygon' else list(geom.geoms)
    parts=[]
    for pg in gs:
        if pg.area<20: continue
        for ring in [pg.exterior]:
            cs=[(round(x,1),round(y,1)) for x,y in ring.coords[:-1]]
            s=f'M{cs[0][0]:g} {cs[0][1]:g}'+''.join(f'L{x:g} {y:g}' for x,y in cs[1:])+'z'
            parts.append(s)
    return ''.join(parts)
for r,polys in by.items():
    u=unary_union([p.buffer(0.6) for p in polys]).buffer(-0.6).simplify(1.2)
    big=max(u.geoms,key=lambda x:x.area) if u.geom_type!='Polygon' else u
    c=big.representative_point()
    out[r]={'d':to_d(u),'label':[round(c.x,1),round(c.y,1)],'bbox':[round(v,1) for v in u.bounds]}
    print(r, out[r]['label'], out[r]['bbox'], len(out[r]['d']))
json.dump(out,open('vic_regions.json','w'),separators=(',',':'))
