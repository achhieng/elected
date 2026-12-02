# Draw every candidate path with its id at its centre, to assign districts by eye.
import sys, json
from svgelements import SVG, Path, Line, Close, Move
from shapely.geometry import Polygon
src, out = sys.argv[1], sys.argv[2]
minseg = int(sys.argv[3]) if len(sys.argv) > 3 else 20
svg = SVG.parse(src, reify=True)
vb = svg.viewbox; k = vb.width / svg.width
items = []
for e in svg.elements():
    if not isinstance(e, Path) or len(e) < minseg: continue
    polys = []
    for sp in e.as_subpaths():
        sp = Path(sp); pts = []
        for seg in sp:
            if isinstance(seg, Move): pts.append((seg.end.x * k, seg.end.y * k)); continue
            if isinstance(seg, (Line, Close)):
                if seg.end is not None: pts.append((seg.end.x * k, seg.end.y * k))
            else:
                for i in range(1, 5):
                    q = seg.point(i / 4); pts.append((q.x * k, q.y * k))
        if len(pts) >= 4:
            pg = Polygon(pts).buffer(0)
            if not pg.is_empty and pg.area > 1: polys.append(pg)
    if not polys: continue
    big = max(polys, key=lambda p: p.area)
    c = big.representative_point()
    items.append({'id': e.id, 'fill': str(e.fill), 'x': c.x, 'y': c.y, 'area': sum(p.area for p in polys), 'polys': polys})
W, H = vb.width, vb.height
parts = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb.x} {vb.y} {W} {H}" width="1800" height="{int(1800*H/W)}"><rect x="{vb.x}" y="{vb.y}" width="{W}" height="{H}" fill="white"/>']
for it in items:
    for p in it['polys']:
        d = 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y in p.exterior.coords) + 'Z' if p.geom_type == 'Polygon' else ''
        parts.append(f'<path d="{d}" fill="{it["fill"] if it["fill"] != "None" else "#ddd"}" stroke="#000" stroke-width="{W/1500}"/>')
fs = W / 110
for i, it in enumerate(items):
    parts.append(f'<text x="{it["x"]:.1f}" y="{it["y"]:.1f}" font-size="{fs}" font-family="Arial" font-weight="bold" fill="#000" stroke="#fff" stroke-width="{fs/6}" paint-order="stroke">{i}</text>')
parts.append('</svg>')
open(out, 'w').write(''.join(parts))
json.dump([{'i': i, 'id': it['id'], 'fill': it['fill'], 'x': round(it['x'], 1), 'y': round(it['y'], 1), 'area': round(it['area'])} for i, it in enumerate(items)], open(out + '.json', 'w'), indent=0)
print(len(items))
