import json, re
from svgelements import SVG, Path, Shape, Group, Move, Close, Line, CubicBezier, QuadraticBezier, Arc
raw=open('house2026.svg').read()
labels={}
for m in re.finditer(r'<(?:path|g)\b[^>]*>',raw,re.S):
    t=m.group(0); i=re.search(r'\bid="([^"]+)"',t); l=re.search(r'inkscape:label="([^"]+)"',t)
    if i and l: labels[i.group(1)]=l.group(1)
svg = SVG.parse('house2026.svg', reify=True)
out={}
def rings(p):
    rs=[];cur=[]
    for seg in p:
        if isinstance(seg,Move):
            if len(cur)>2: rs.append(cur)
            cur=[(seg.end.x,seg.end.y)]
        elif isinstance(seg,Close):
            if len(cur)>2: rs.append(cur)
            cur=[]
        else:
            if isinstance(seg,Line):
                cur.append((seg.end.x,seg.end.y))
            else:
                n=6
                for k in range(1,n+1):
                    q=seg.point(k/n); cur.append((q.x,q.y))
    if len(cur)>2: rs.append(cur)
    return rs
def walk(el, anc):
    if isinstance(el, Group):
        a = anc + [labels.get(el.id, el.id)] if el.id else anc
        for c in el: walk(c, a); 
        return
    if isinstance(el, Shape) and el.id:
        p=Path(el); p.reify()
        fill = el.fill.hex if el.fill is not None and el.fill.value is not None else None
        name=labels.get(el.id, el.id)
        out.setdefault(name,[]).append(dict(anc=anc, fill=fill, rings=[[ (round(x,3),round(y,3)) for x,y in r] for r in rings(p)]))
walk(svg, [])
json.dump(out, open('polys.json','w'))
print(len(out))
names=sorted(k for k,v in out.items() if any('Lower48' in e['anc'] or 'HI' in e['anc'] for e in v) or k=='AK')
print(len(names)); print(names)
