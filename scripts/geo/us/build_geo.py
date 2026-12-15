import json, pickle, re
from shapely.geometry import Polygon, MultiPolygon, mapping
from shapely.ops import unary_union
from shapely.validation import make_valid
from common import *
P=json.load(open('polys.json'))
G=pickle.load(open('dist_geom_fixed.pkl','rb'))  # gaps filled, overlaps resolved (fix_gaps.py)
# ---- lon/lat for the live map
def rnd(o):
    if isinstance(o,float): return round(o,4)
    if isinstance(o,(list,tuple)): return [rnd(x) for x in o]
    return o
feats=[]
for code,g in sorted(G.items()):
    feats.append({'type':'Feature','properties':{'name':seat_name(code)},'geometry':{'type':'MultiPolygon','coordinates':rnd(mapping(g)['coordinates'])}})
json.dump({'type':'FeatureCollection','features':feats},open('/home/claude/hung-parliament/geodata/us.json','w'),separators=(',',':'))
# states (union of districts)
bys={}
for code,g in G.items(): bys.setdefault(code.split('-')[0],[]).append(g.buffer(0.0008))
sf=[]
for st,gs in sorted(bys.items()):
    u=unary_union(gs).buffer(-0.0008).simplify(0.01)
    sf.append({'type':'Feature','properties':{'name':STATES[st],'code':st},'geometry':rnd(mapping(u))})
json.dump({'type':'FeatureCollection','features':sf},open('/home/claude/hung-parliament/geodata/usstates.json','w'),separators=(',',':'))
# ---- SVG game map
def code_of(k):
    m=re.match(r'^(Ill|Cal|N\.J|N\.Y|Conn|Ind|Wis)\.-(\d+)$',k)
    if m: return {'Ill':'IL','Cal':'CA','N.J':'NJ','N.Y':'NY','Conn':'CT','Ind':'IN','Wis':'WI'}[m.group(1)]+'-'+m.group(2)
    if k=='AK': return 'AK-1'
    if k=='qf': return 'HI-1'
    if k=='qg': return 'HI-2'
    if re.match(r'^[A-Z]{2}(-\d+)?$',k): return k if '-' in k else k+'-1'
    return None
def path_of(rings):
    out=[]
    for r in rings:
        if len(r)<3: continue
        x0,y0=r[0]; s=f"M{x0:.1f} {y0:.1f}"; px,py=round(x0,1),round(y0,1)
        for x,y in r[1:]:
            x,y=round(x,1),round(y,1)
            dx,dy=round(x-px,1),round(y-py,1)
            if dx==0 and dy==0: continue
            s+=f"l{dx:g} {dy:g}"; px,py=x,y
        out.append(s+'z')
    return ''.join(out)
def poly_of(rings):
    g=None
    for r in rings:
        if len(r)<3: continue
        p=make_valid(Polygon(r)).buffer(0)
        g=p if g is None else g.symmetric_difference(p)
    return g
def rings_of(u):
    rings=[]
    for p in (u.geoms if hasattr(u,'geoms') else [u]):
        if p.geom_type!='Polygon' or p.area<0.02: continue
        rings.append(list(p.exterior.coords))
        for h in p.interiors: rings.append(list(h.coords))
    return rings
def polys_of(g):
    return list(g.geoms) if hasattr(g,'geoms') else [g]
def label(g):
    from shapely.ops import polylabel
    big=max(g.geoms,key=lambda p:p.area) if hasattr(g,'geoms') else g
    try: pt=polylabel(big,0.5)
    except Exception: pt=big.representative_point()
    return [round(pt.x,1),round(pt.y,1)]
frames={}
for k,ents in P.items():
    if k.endswith('_Frame'):
        xs=[x for e in ents for r in e['rings'] for x,y in r]; ys=[y for e in ents for r in e['rings'] for x,y in r]
        frames[k]=[min(xs),min(ys),max(xs)-min(xs),max(ys)-min(ys)]
print(frames)
panels=[('nyc','New York City','NYC_Mini_Frame','New_York_City_Frame'),('chi','Chicagoland','Chicagoland_Mini_Frame','Chicagoland_Frame'),('la','Los Angeles','LAX_Mini_Frame','Los_Angeles_Frame')]
seats={}; svgshapes={}
for k,ents in P.items():
    c=code_of(k)
    if not c: continue
    anc=ents[0]['anc']
    rings=[r for e in ents for r in e['rings']]
    sid=seat_id(c)
    s=seats.setdefault(sid,{'main':'','insets':{},'label':{}})
    if 'Metros' in anc:
        pid='nyc' if 'NYC' in anc else 'chi' if 'Chicagoland' in anc else 'la'
        from shapely.geometry import box
        fr={'nyc':'New_York_City_Frame','chi':'Chicagoland_Frame','la':'Los_Angeles_Frame'}[pid]
        x,y,w,h=frames[fr]
        g=poly_of(rings).intersection(box(x,y,x+w,y+h)).simplify(0.35)
        if g.is_empty or g.area<1: continue
        s['insets'][pid]=path_of(rings_of(g)); s['label'][pid]=label(g)
    else:
        g=poly_of(rings); s['main']=path_of(rings_of(g.simplify(0.3))); s['label']['main']=label(g); svgshapes[sid]=g
# the main map: the gap-free districts, projected forward (fwd.mjs)
FS=json.load(open('fixed_svg.json'))
for code,mp in FS.items():
    sid=seat_id(code)
    g=MultiPolygon([Polygon(p[0],p[1:]) for p in mp if len(p[0])>=3]).buffer(0)
    s=seats.setdefault(sid,{'main':'','insets':{},'label':{}})
    s['main']=path_of(rings_of(g.simplify(0.18)) or [list(max(polys_of(g),key=lambda q:q.area).exterior.coords)])
    s['label']['main']=label(g)
    svgshapes[sid]=g
assert len(seats)==435, len(seats)
# state outlines in map space
st_paths={}
bys={}
for sid,g in svgshapes.items(): bys.setdefault(sid.split('-')[0].upper(),[]).append(g.buffer(0.35))
for st,gs in bys.items():
    u=unary_union(gs).buffer(-0.35).simplify(0.3)
    rings=[]
    for p in (u.geoms if hasattr(u,'geoms') else [u]):
        rings.append(list(p.exterior.coords))
        for h in p.interiors: rings.append(list(h.coords))
    st_paths[st]={'d':path_of(rings),'label':label(u)}
pan=[]
for pid,name,mini,big in panels:
    pan.append({'id':pid,'name':name,'frame':[round(v,1) for v in frames[mini]],'rect':[round(v,1) for v in frames[big]],'seats':sorted(s for s in seats if pid in seats[s]['insets'])})
geo={'width':1900,'height':1180,'panels':pan,'seats':seats,'states':st_paths,'source':'Wikimedia Commons, 2026 United States House of Representatives elections map (2026 district boundaries)'}
json.dump(geo,open('/home/claude/hung-parliament/src/data/usGeo.json','w'),separators=(',',':'))
import os
for f in ['/home/claude/hung-parliament/geodata/us.json','/home/claude/hung-parliament/geodata/usstates.json','/home/claude/hung-parliament/src/data/usGeo.json']: print(f, os.path.getsize(f)//1024,'KB')
