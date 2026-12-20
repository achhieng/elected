# Seat blocks for multi-member constituency maps: each constituency's name, then its members as
# centred rows of circles (like a chamber, read left to right). A block that does not fit inside its
# constituency is set beside it, out to sea or over the neighbours' edge, with a leader line back.
import math
from shapely.geometry import box, Point, LineString
from shapely.ops import polylabel, unary_union, nearest_points
from shapely.prepared import prep


def largest(geom):
    parts = list(geom.geoms) if hasattr(geom, 'geoms') else [geom]
    return max((p for p in parts if p.geom_type == 'Polygon'), key=lambda p: p.area)


def grid(k):
    """rows of a block of k members: as wide as tall-and-a-half, balanced, the short row last."""
    if k <= 0: return []
    cols = max(1, math.ceil(math.sqrt(k * 1.5)))
    rows = math.ceil(k / cols)
    cols = math.ceil(k / rows)
    out, left = [], k
    for _ in range(rows):
        n = min(cols, left); out.append(n); left -= n
    return out


def block_size(k, name, R, fs):
    rows = grid(k)
    step = 2 * R * 1.18
    w = max(rows) * step
    tw = len(name) * fs * 0.56
    h = len(rows) * step
    return max(w, tw), h + fs * 1.15, w, h, step, rows


def slots_at(cx, top, k, name, R, fs):
    """the circle centres of a block whose name sits at the top, centred on cx."""
    W, H, w, h, step, rows = block_size(k, name, R, fs)
    pts = []
    y = top + fs * 1.15 + step / 2
    for n in rows:
        x0 = cx - (n - 1) * step / 2
        for i in range(n): pts.append((round(x0 + i * step, 1), round(y, 1)))
        y += step
    return pts


def _raster(geoms_by_val, W, H, cell):
    """an int16 label raster: 0 sea, i+1 for unit i."""
    import numpy as np
    from PIL import Image, ImageDraw
    img = Image.new('I', (int(W / cell) + 2, int(H / cell) + 2), 0)
    d = ImageDraw.Draw(img)
    for val, g in geoms_by_val:
        parts = list(g.geoms) if hasattr(g, 'geoms') else [g]
        for p in parts:
            if p.geom_type != 'Polygon' or p.is_empty: continue
            d.polygon([(x / cell, y / cell) for x, y in p.exterior.coords], fill=val)
            for hole in p.interiors: d.polygon([(x / cell, y / cell) for x, y in hole.coords], fill=0)
    return np.array(img, dtype=np.int32)


def _sat(a):
    import numpy as np
    s = np.zeros((a.shape[0] + 1, a.shape[1] + 1), dtype=np.int64)
    s[1:, 1:] = a.cumsum(0).cumsum(1)
    return s


def _sum(S, x0, y0, x1, y1, cell):
    """sum over the rect in map units."""
    i0, j0 = max(0, int(y0 / cell)), max(0, int(x0 / cell))
    i1, j1 = min(S.shape[0] - 1, int(y1 / cell) + 1), min(S.shape[1] - 1, int(x1 / cell) + 1)
    if i1 <= i0 or j1 <= j0: return 0
    return S[i1, j1] - S[i0, j1] - S[i1, j0] + S[i0, j0]


def place(units, R, fs, bounds, keepout=(), maxd=420, cell=2.0):
    """units: [{'id', 'name', 'geom', 'k', 'within': optional rect the block must stay inside}].
    bounds: (x0, y0, x1, y1) of the drawing. keepout: rects no block may cover (inset panels).
    Returns {id: {'slots', 'r', 'tag', 'fs', 'lead', 'box'}}"""
    import numpy as np
    W, H = bounds[2], bounds[3]
    lab = _raster([(i + 1, u['geom']) for i, u in enumerate(units)], W, H, cell)
    landS = _sat((lab > 0).astype(np.int32))
    ownS = {}
    occ = np.zeros_like(lab)
    keep = np.zeros_like(lab)
    for x0, y0, x1, y1 in keepout:
        keep[max(0, int(y0 / cell)):int(y1 / cell) + 1, max(0, int(x0 / cell)):int(x1 / cell) + 1] = 1
    occS = _sat(occ)
    keepS = _sat(keep)
    pole = {}
    for i, u in enumerate(units):
        ownS[u['id']] = _sat((lab == i + 1).astype(np.int32))
        big = largest(u['geom'])
        big = big.simplify(1.2)
        closed = big.buffer(8).buffer(-8)
        closed = largest(closed) if not closed.is_empty else big
        pole[u['id']] = polylabel(closed, tolerance=0.5)

    def dims(u):
        return block_size(u['k'], u['name'], R, fs)[:2]

    def ok(u, x0, y0, x1, y1):
        lim = u.get('within') or bounds
        if not (x0 >= lim[0] + 2 and y0 >= lim[1] + 2 and x1 <= lim[2] - 2 and y1 <= lim[3] - 2): return False
        # the inset panels are closed to the main map's blocks (an inset's own blocks stay inside it)
        if not u.get('within') and _sum(keepS, x0 - 3, y0 - 3, x1 + 3, y1 + 3, cell) > 0: return False
        return _sum(occS, x0 - 3, y0 - 3, x1 + 3, y1 + 3, cell) == 0

    def mark(x0, y0, x1, y1):
        nonlocal occS
        occ[max(0, int(y0 / cell)):int(y1 / cell) + 1, max(0, int(x0 / cell)):int(x1 / cell) + 1] = 1
        occS = _sat(occ)

    out = {}
    todo = []
    # pass 1: blocks that fit inside their own constituency, near its pole (biggest first)
    for u in sorted(units, key=lambda u: -u['k']):
        c = pole[u['id']]
        Wb, Hb = dims(u)
        area = (Wb / cell) * (Hb / cell)
        best = None
        for d in range(0, 80, 4):
            for a in range(0, 360, 20 if d else 360):
                cx, cy = c.x + d * math.cos(math.radians(a)), c.y + d * math.sin(math.radians(a))
                x0, y0, x1, y1 = cx - Wb / 2, cy - Hb / 2, cx + Wb / 2, cy + Hb / 2
                if not ok(u, x0, y0, x1, y1): continue
                own = _sum(ownS[u['id']], x0, y0, x1, y1, cell) / area
                if own > 0.9 and (best is None or d / 400 - own < best[0]): best = (d / 400 - own, cx, cy)
            if best and d > 16: break
        if best:
            _, cx, cy = best
            mark(cx - Wb / 2, cy - Hb / 2, cx + Wb / 2, cy + Hb / 2)
            out[u['id']] = (u, cx, cy, None)
        else:
            todo.append(u)
    # pass 2: the rest beside their constituency, over the sea where there is room, with a leader line
    for u in sorted(todo, key=lambda u: -u['k']):
        c = pole[u['id']]
        Wb, Hb = dims(u)
        area = (Wb / cell) * (Hb / cell)
        best = None
        for d in range(0, maxd, 5):
            for a in range(0, 360, 8 if d else 360):
                cx, cy = c.x + d * math.cos(math.radians(a)), c.y + d * math.sin(math.radians(a))
                x0, y0, x1, y1 = cx - Wb / 2, cy - Hb / 2, cx + Wb / 2, cy + Hb / 2
                if not ok(u, x0, y0, x1, y1): continue
                own = _sum(ownS[u['id']], x0, y0, x1, y1, cell) / area
                other = _sum(landS, x0, y0, x1, y1, cell) / area - own
                s = d + other * 220 - own * 25
                if best is None or s < best[0]: best = (s, cx, cy)
            if best and d > best[0] + 30: break
        if not best: print('  no room for', u['id'])
        cx, cy = (best[1], best[2]) if best else (c.x, c.y)
        mark(cx - Wb / 2, cy - Hb / 2, cx + Wb / 2, cy + Hb / 2)
        rb = box(cx - Wb / 2, cy - Hb / 2, cx + Wb / 2, cy + Hb / 2)
        g = u['geom']
        if rb.intersection(g).area / rb.area > 0.5:
            lead = None
        else:
            core = c if g.contains(c) else nearest_points(g, Point(cx, cy))[0]
            lead = [round(core.x, 1), round(core.y, 1), round(cx, 1), round(cy, 1)]
        out[u['id']] = (u, cx, cy, lead)
    res = {}
    for uid, (u, cx, cy, lead) in out.items():
        Wb, Hb = dims(u)
        top = cy - Hb / 2
        res[uid] = {
            'slots': [list(p) for p in slots_at(cx, top, u['k'], u['name'], R, fs)],
            'r': round(R, 2), 'fs': round(fs, 1),
            'tag': [round(cx, 1), round(top + fs * 0.9, 1)],
            'lead': lead, 'anchor': [round(cx, 1), round(cy, 1)],
            'box': [round(cx - Wb / 2, 1), round(top, 1), round(Wb, 1), round(Hb, 1)],
        }
    return res


def fit(geoms, rect, pad=14):
    """the affine transform [a, b, d, e, xoff, yoff] that fits geoms' bounds into rect (x, y, w, h)."""
    u = unary_union(geoms)
    x0, y0, x1, y1 = u.bounds
    s = min((rect[2] - 2 * pad) / (x1 - x0), (rect[3] - 2 * pad) / (y1 - y0))
    ox = rect[0] + (rect[2] - (x1 - x0) * s) / 2 - x0 * s
    oy = rect[1] + (rect[3] - (y1 - y0) * s) / 2 - y0 * s
    return [s, 0, 0, s, ox, oy], s
