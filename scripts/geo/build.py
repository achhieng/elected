import sys, json, re, subprocess, math, time
from svgelements import SVG, Path, Text, Point, Line, Close, Move, Shape
from shapely.geometry import Polygon, MultiPolygon, box, Point as SP, mapping, shape
from shapely.ops import unary_union
from shapely import affinity

def build(cfg):
    t0 = time.time()
    src = cfg['file']
    raw = SVG.parse(src, reify=False)
    svg = SVG.parse(src, reify=True)
    print('svg parsed', time.time() - t0, flush=True)
    vb = svg.viewbox
    k = vb.width / svg.width  # parsed units -> viewBox units
    T = lambda x, y: (x * k, y * k)
    # labels (numbers placed on the map)
    labels = []
    for e in raw.elements():
        if isinstance(e, Text) and e.text and re.fullmatch(r'\d{1,2}', e.text.strip()):
            p = Point(e.x, e.y) * e.transform
            labels.append((int(e.text.strip()), *T(p.x, p.y)))
    panels = cfg['panels']
    from shapely.geometry import Polygon as _PG
    for p in panels:
        if p.get('poly'): p['_poly'] = _PG(p['poly'])
    def panel_of(cx, cy):
        for p in panels:
            if p.get('_poly') is not None:
                if p['_poly'].contains(SP(cx, cy)): return p['id']
                continue
            x, y, w, h = p['rect']
            if x <= cx <= x + w and y <= cy <= y + h: return p['id']
        return 'main'
    items = []
    for e in svg.elements():
        if cfg.get('byid') and isinstance(e, Shape) and not isinstance(e, Path) and e.id:
            pid0 = e.id; e = Path(e); e.id = pid0
        if not isinstance(e, Path) or len(e) < cfg.get('minseg', 20): continue
        if e.id in cfg.get('skip', []): continue
        rings = {}
        for sp in e.as_subpaths():
            sp = Path(sp)
            pts = []
            for seg in sp:
                if isinstance(seg, Move): pts.append(T(seg.end.x, seg.end.y)); continue
                if isinstance(seg, (Line, Close)):
                    if seg.end is not None: pts.append(T(seg.end.x, seg.end.y))
                else:
                    for i in range(1, 7):
                        q = seg.point(i / 6); pts.append(T(q.x, q.y))
            if len(pts) < 4: continue
            xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
            pid = panel_of((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)
            pg = Polygon(pts)
            if not pg.is_valid: pg = pg.buffer(0)
            if pg.is_empty or pg.area < cfg.get('minarea', 0.5): continue
            rings.setdefault(pid, []).append(pg)
        if not rings: continue
        geoms = {}
        for pid, polys in rings.items():
            g = None
            for pg in polys:
                g = pg if g is None else g.symmetric_difference(pg)
            g = g.buffer(0)
            if pid != 'main':
                pp = next(p for p in panels if p['id'] == pid)
                x, y, w, h = pp['rect']
                g = g.intersection(pp['_poly'] if pp.get('_poly') is not None else box(x, y, x + w, y + h))
            if not g.is_empty and g.area > cfg.get('minarea', 0.5): geoms[pid] = g
        print('.', end='', flush=True)
        items.append({'id': e.id, 'fill': str(e.fill), 'geoms': geoms})
    # which district is each path? numbers inside any of its shapes
    names = cfg['names']
    seat_of = {}
    from shapely.prepared import prep
    for it in items: it['prep'] = [prep(g) for g in it['geoms'].values()]
    print('parsed', len(items), time.time() - t0, flush=True)
    for it in items:
        hits = []
        for n, x, y in labels:
            if n > len(names): continue
            for g in it['prep']:
                if g.contains(SP(x + 3, y - 3)) or g.contains(SP(x, y)) or g.contains(SP(x + 6, y - 6)):
                    hits.append(n); break
        it['hits'] = hits
    from collections import Counter
    if cfg.get('byid'):
        key = lambda x: re.sub(r'[^a-z]', '', x.lower())
        idx = {key(n): i + 1 for i, n in enumerate(names)}
        for a, b in cfg.get('alias', {}).items(): idx[key(a)] = idx[key(b)]
        for it in items:
            b = key((it['id'] or '').split('-')[0])
            if b in idx: seat_of[it['id']] = idx[b]
    for it in items:
        if it['id'] in seat_of: continue
        c = Counter(it['hits'])
        if it['id'] in cfg.get('fix', {}): seat_of[it['id']] = cfg['fix'][it['id']]
        elif c: seat_of[it['id']] = c.most_common(1)[0][0]
    # paths whose inset copy carries the number (ids share a base, e.g. path123 and path123-4-5)
    base = lambda i: i.split('-')[0]
    for it in items:
        if it['id'] not in seat_of:
            for o in items:
                if o is not it and base(o['id']) == base(it['id']) and o['id'] in seat_of:
                    seat_of[it['id']] = seat_of[o['id']]; break
    # main-map districts too small to carry a number: find them through the inset that enlarges
    # them. The unnumbered paths in the panel's 'match' box on the main map are the same shapes as
    # the districts drawn wholly inside the inset, so line the two groups up by their bounds.
    for p in panels:
        if not p.get('match'): continue
        mx, my, mw, mh = p['match']
        mb = box(mx, my, mx + mw, my + mh)
        x, y, w, h = p['rect']
        inner = box(x + 2, y + 2, x + w - 2, y + h - 2)
        small = [it for it in items if it['id'] not in seat_of and 'main' in it['geoms'] and mb.contains(it['geoms']['main'].centroid)]
        whole = {}
        for it in items:
            n = seat_of.get(it['id'])
            if n is not None and p['id'] in it['geoms'] and inner.contains(it['geoms'][p['id']]):
                whole[n] = it['geoms'][p['id']] if n not in whole else whole[n].union(it['geoms'][p['id']])
        if not small or not whole: continue
        a0, b0, a1, b1 = unary_union([it['geoms']['main'] for it in small]).bounds
        c0, d0, c1, d1 = unary_union(list(whole.values())).bounds
        kk = ((c1 - c0) / (a1 - a0) + (d1 - d0) / (b1 - b0)) / 2
        for it in small:
            q = it['geoms']['main'].representative_point()
            qi = SP(c0 + (q.x - a0) * kk, d0 + (q.y - b0) * kk)
            best = min(whole.items(), key=lambda kv: kv[1].distance(qi))
            if best[1].distance(qi) < 25: seat_of[it['id']] = best[0]
        print('matched', p['id'], len(small), 'scale', round(kk, 2))
    # islands and fragments without a number: the nearest district drawn in the same colour
    if cfg.get('nearest'):
        for it in items:
            if it['id'] in seat_of or not it['geoms']: continue
            best = None
            for o in items:
                if o['id'] not in seat_of or o['fill'] != it['fill']: continue
                for pid, g in it['geoms'].items():
                    if pid in o['geoms']:
                        d = o['geoms'][pid].distance(g)
                        if d < cfg['nearest'] and (best is None or d < best[0]): best = (d, seat_of[o['id']])
            if best: seat_of[it['id']] = best[1]
    # maps that paint small districts on top of a big one: what is painted later wins
    if cfg.get('overlay'):
        covered = {}
        for it in reversed(items):
            if it['id'] not in seat_of: continue
            for pid in list(it['geoms']):
                g = it['geoms'][pid]
                if pid in covered:
                    g = g.difference(covered[pid]).buffer(0)
                    covered[pid] = covered[pid].union(it['geoms'][pid]).buffer(0)
                else:
                    covered[pid] = g
                if g.is_empty: del it['geoms'][pid]
                else: it['geoms'][pid] = g
    # merge paths for the same district (NSW keeps insets in separate paths)
    seats = {}
    for it in items:
        n = seat_of.get(it['id'])
        if n is None:
            print('UNASSIGNED', it['id'], it['fill'], {p: round(g.area) for p, g in it['geoms'].items()}); continue
        s = seats.setdefault(n, {})
        for pid, g in it['geoms'].items():
            s[pid] = g if pid not in s else s[pid].union(g).buffer(0)
    miss = [n for n in range(1, len(names) + 1) if n not in seats]
    print('districts', len(seats), 'missing', miss)
    # topology-preserving simplification per panel with mapshaper
    out = {}
    for pid in ['main'] + [p['id'] for p in panels]:
        feats = [{'type': 'Feature', 'properties': {'n': n}, 'geometry': mapping(g[pid])} for n, g in seats.items() if pid in g]
        json.dump({'type': 'FeatureCollection', 'features': feats}, open(f'tmp_{pid}.json', 'w'))
        keep = cfg['keep'][pid] if isinstance(cfg['keep'], dict) else cfg['keep']
        subprocess.run(['npx', 'mapshaper', '-i', f'tmp_{pid}.json', 'snap', f"snap-interval={cfg.get('snap', 0.05)}", '-clean', f"gap-fill-area={cfg.get('gapfill', 4)}", '-simplify', 'visvalingam', 'weighted', f'{keep}%', 'keep-shapes', '-o', f'tmp_{pid}_s.json', 'precision=0.01', 'force'], check=True, capture_output=True)
        for f in json.load(open(f'tmp_{pid}_s.json'))['features']:
            out.setdefault(f['properties']['n'], {})[pid] = shape(f['geometry']).buffer(0)
    # panels without a drawn frame: work out where the inset sits on the main map from the
    # districts drawn wholly inside it (their inset and main-map outlines are the same shape)
    import statistics as stx
    for p in panels:
        if p.get('frame'): continue
        x, y, w, h = p['rect']
        inner = p['_poly'].buffer(-2) if p.get('_poly') is not None else box(x + 1, y + 1, x + w - 1, y + h - 1)
        ks, oxs, oys = [], [], []
        for n, s in out.items():
            if p['id'] not in s or 'main' not in s: continue
            gi, gm = s[p['id']], s['main']
            if not inner.contains(gi): continue
            a0, b0, a1, b1 = gi.bounds; c0, d0, c1, d1 = gm.bounds
            if a1 - a0 < 1 or b1 - b0 < 1: continue
            ks.append(((c1 - c0) / (a1 - a0) + (d1 - d0) / (b1 - b0)) / 2)
        if not ks:
            p['frame'] = [0, 0, 0, 0]; continue
        k2 = stx.median(ks)
        for n, s in out.items():
            if p['id'] not in s or 'main' not in s or not inner.contains(s[p['id']]): continue
            gi, gm = s[p['id']].centroid, s['main'].centroid
            oxs.append(gm.x - k2 * gi.x); oys.append(gm.y - k2 * gi.y)
        ox2, oy2 = stx.median(oxs), stx.median(oys)
        p['frame'] = [ox2 + k2 * x, oy2 + k2 * y, k2 * w, k2 * h]
        p['_map'] = (ox2, oy2, k2)
    # multi-member electorates (Hare-Clark): one cell of the electorate per member. Cells are a
    # centroidal Voronoi split (k-means over points spread evenly through the electorate), so each
    # member gets a compact patch of about equal area; the inset uses the same cells, scaled.
    if cfg.get('members') and not cfg.get('dots'):
        import random
        from shapely.ops import voronoi_diagram
        from shapely.geometry import MultiPoint
        from shapely.prepared import prep as _prep
        rnd = random.Random(7)
        def seeds(g, k):
            x0, y0, x1, y1 = g.bounds; pg = _prep(g); pts = []
            while len(pts) < 3000:
                q = SP(rnd.uniform(x0, x1), rnd.uniform(y0, y1))
                if pg.contains(q): pts.append((q.x, q.y))
            cs = rnd.sample(pts, k)
            for _ in range(40):
                groups = [[] for _ in cs]
                for px, py in pts:
                    j = min(range(k), key=lambda j: (px - cs[j][0]) ** 2 + (py - cs[j][1]) ** 2)
                    groups[j].append((px, py))
                cs = [(sum(a for a, _ in gr) / len(gr), sum(b for _, b in gr) / len(gr)) if gr else cs[j] for j, gr in enumerate(groups)]
            return sorted(cs, key=lambda c: (round(c[1] / ((y1 - y0) / 3 + 1e-9)), c[0]))
        def cells(cs, g):
            x0, y0, x1, y1 = g.bounds; env = box(x0 - 1e4, y0 - 1e4, x1 + 1e4, y1 + 1e4)
            vd = list(voronoi_diagram(MultiPoint(cs), envelope=env).geoms)
            return [g.intersection(next(c for c in vd if c.contains(SP(*q)))).buffer(0) for q in cs]
        out2, names2 = {}, []
        for n in sorted(out):
            k = cfg['members'].get(str(n), 1)
            cs = seeds(out[n]['main'], k) if k > 1 else None
            per = {}
            for pid, g in out[n].items():
                if k == 1: per[pid] = [g]; continue
                if pid == 'main': per[pid] = cells(cs, g); continue
                ox2, oy2, k2 = next(p['_map'] for p in panels if p['id'] == pid)
                per[pid] = cells([((a - ox2) / k2, (b - oy2) / k2) for a, b in cs], g)
            for i in range(k):
                names2.append(f"{names[n - 1]} {i + 1}" if k > 1 else names[n - 1])
                out2[len(names2)] = {pid: per[pid][i] for pid in per if not per[pid][i].is_empty}
        out, names = out2, names2
    # crop to content
    allg = unary_union([g for s in out.values() for g in s.values()])
    minx, miny, maxx, maxy = allg.bounds
    for p in panels:
        x, y, w, h = p['rect']; minx = min(minx, x); miny = min(miny, y); maxx = max(maxx, x + w); maxy = max(maxy, y + h)
    pad = 10
    ox, oy = minx - pad, miny - pad
    sc = cfg['width'] / (maxx - minx + 2 * pad)
    tr = lambda g: affinity.scale(affinity.translate(g, -ox, -oy), sc, sc, origin=(0, 0))
    def to_d(g):
        polys = [g] if isinstance(g, Polygon) else [x for x in getattr(g, 'geoms', []) if isinstance(x, Polygon)]
        parts = []
        for pg in polys:
            for ring in [pg.exterior, *pg.interiors]:
                cs = [(round(x, 1), round(y, 1)) for x, y in ring.coords[:-1]]
                # drop repeats
                dd = []
                for c in cs:
                    if not dd or dd[-1] != c: dd.append(c)
                if len(dd) < 3: continue
                s = f'M{dd[0][0]:g} {dd[0][1]:g}'
                px, py = dd[0]
                for x, y in dd[1:]:
                    s += f'l{round(x - px, 1):g} {round(y - py, 1):g}'
                    px, py = x, y
                parts.append(s + 'z')
        return ''.join(parts)
    def lab(g):
        if hasattr(g, 'geoms'): g = max(g.geoms, key=lambda x: x.area)
        p = g.representative_point(); return [round(p.x, 1), round(p.y, 1)]
    slug = lambda n: re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-')
    geo_seats = {}
    for n, s in sorted(out.items()):
        sid = slug(names[n - 1])
        m = tr(s['main'])
        geo_seats[sid] = {'main': to_d(m), 'insets': {}, 'label': {'main': lab(m)}}
        for p in panels:
            if p['id'] in s:
                g = tr(s[p['id']])
                geo_seats[sid]['insets'][p['id']] = to_d(g)
                geo_seats[sid]['label'][p['id']] = lab(g)
    T2 = lambda r: [round((r[0] - ox) * sc, 1), round((r[1] - oy) * sc, 1), round(r[2] * sc, 1), round(r[3] * sc, 1)]
    gp = [{'id': p['id'], 'name': p['name'], **({'poly': [[round((a - ox) * sc, 1), round((b - oy) * sc, 1)] for a, b in p['poly']]} if p.get('poly') else {}), 'frame': T2(p['frame']), 'rect': T2(p['rect']), 'seats': [slug(names[n - 1]) for n, s in out.items() if p['id'] in s]} for p in panels]
    geo = {'width': round((maxx - minx + 2 * pad) * sc, 1), 'height': round((maxy - miny + 2 * pad) * sc, 1), 'panels': gp, 'seats': geo_seats, 'source': cfg['source']}
    # Hare-Clark, drawn like the Senate: each electorate is a backdrop, and its members are a block
    # of circles inside it (one circle per member's place, numbered left to right, top row first)
    if cfg.get('members') and cfg.get('dots'):
        from shapely.ops import polylabel
        backdrop = geo_seats
        dots = {}
        def circle(cx, cy, r):
            # four quarter arcs (two half arcs are ambiguous to some renderers and come out lumpy)
            q = f'{r:.2f} {r:.2f} 0 0 1'
            return f'M{cx + r:.2f} {cy:.2f}A{q} {cx:.2f} {cy + r:.2f}A{q} {cx - r:.2f} {cy:.2f}A{q} {cx:.2f} {cy - r:.2f}A{q} {cx + r:.2f} {cy:.2f}z'
        def fit(g, k, max_r):
            pg = max(g.geoms, key=lambda x: x.area) if hasattr(g, 'geoms') else g
            c = polylabel(pg, tolerance=0.5)
            return max(cfg.get('min_r', 3), min(max_r, pg.exterior.distance(c) * 0.21))
        def block(g, k, max_r, fixed=None):
            pg = max(g.geoms, key=lambda x: x.area) if hasattr(g, 'geoms') else g
            c = polylabel(pg, tolerance=0.5)
            d = pg.exterior.distance(c)
            rows = [(k + 1) // 2, k // 2] if k > 3 else [k]
            r = fixed if fixed else max(cfg.get('min_r', 3), min(max_r, d * 0.21))
            gap = r * 2.5
            pts = []
            for ri, n in enumerate(rows):
                y = c.y + (ri - (len(rows) - 1) / 2) * gap
                for j in range(n):
                    pts.append((c.x + (j - (n - 1) / 2) * gap, y))
            return pts, r
        new_panels = {p['id']: [] for p in gp}
        # every member's circle is the same size: the size the tightest electorate allows (an
        # electorate drawn again in an inset keeps its own small circles on the main map)
        def has_inset(s):
            for p in panels:
                if p['id'] in s:
                    x, y, w, h = T2(p['rect'])
                    gi = tr(s[p['id']])
                    if box(x + 3, y + 3, x + w - 3, y + h - 3).contains(gi) or gi.area / max(1, tr(s['main']).area) > 3:
                        return True
            return False
        R = min(fit(tr(s['main']), cfg['members'].get(str(n), 1), cfg.get('max_r', 24)) for n, s in out.items() if not has_inset(s))
        for n, s in sorted(out.items()):
            name = names[n - 1]
            eid = slug(name)
            k = cfg['members'].get(str(n), 1)
            m = tr(s['main'])
            pts, r = block(m, k, cfg.get('max_r', 24), R if not has_inset(s) else min(R, fit(m, k, cfg.get('max_r', 24))))
            # the electorate's name sits just above its block of members
            backdrop[eid]['label']['main'] = [round(sum(x for x, _ in pts) / len(pts), 1), round(min(y for _, y in pts) - r - 9, 1)]
            backdrop[eid]['r'] = round(r, 1)
            ins = {}
            for p in panels:
                if p['id'] in s:
                    gi = tr(s[p['id']])
                    x, y, w, h = T2(p['rect'])
                    inner = box(x + 3, y + 3, x + w - 3, y + h - 3)
                    if inner.contains(gi) or gi.area / max(1, m.area) > 3:
                        ins[p['id']] = block(gi, k, cfg.get('max_r', 24), R)
            for i, (px, py) in enumerate(pts):
                sid = f'{eid}-{i + 1}'
                dots[sid] = {'main': circle(px, py, r), 'insets': {}, 'label': {'main': [round(px, 1), round(py, 1)]}}
                for pid, (ip, ir) in ins.items():
                    qx, qy = ip[i]
                    dots[sid]['insets'][pid] = circle(qx, qy, ir)
                    dots[sid]['label'][pid] = [round(qx, 1), round(qy, 1)]
                    new_panels[pid].append(sid)
        for p in gp:
            p['seats'] = new_panels[p['id']]
        geo['seats'] = dots
        geo['backdrop'] = backdrop
    [(p.pop('_poly', None), p.pop('_map', None)) for p in panels]
    js = json.dumps(geo, separators=(',', ':'))
    open(cfg['out'], 'w').write(js)
    print('bytes', len(js), 'size', geo['width'], geo['height'])
    return geo

if __name__ == '__main__':
    cfg = json.load(open(sys.argv[1]))
    build(cfg)
