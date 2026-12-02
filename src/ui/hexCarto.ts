// The proportional map: every seat one equal hexagon. Each state's shape (or, for the federal map, a
// schematic Australia with each state's border) is filled exactly, with one hexagon per seat, every
// state in one unbroken piece, and each seat placed as near its real position as the shape allows.
import { GEO } from '../data/geo';
import { JUR } from '../engine/jur';
import { SEAT_BY_ID } from '../engine/model';
import FED_STATES from '../data/fedStates.json';
import NZ_ISLANDS from '../data/nzIslands.json';

export type HexLayout = {
  /** 'hex': every seat a hexagon in its state's shape; 'ap': the federal map, each state's seats a block
   *  of squares set inside the state's real outline */
  kind?: 'hex' | 'ap';
  ap?: { land?: { code: string; d: string }[]; s: number; states: { code: string; ids: string[]; lx: number; ly: number }[]; inset?: { x: number; y: number; w: number; h: number; code: string; ids: string[] }; hexIds: string[] };
  /** hexagon radius (centre to corner) and width (flat side to flat side) */
  R: number;
  W: number;
  /** kept for callers sized off a square cell: the hexagon's width */
  cell: number;
  pos: Record<string, [number, number]>;
  from: Record<string, [number, number]>;
  box: [number, number, number, number];
  group: Record<string, string>;
  /** the outline of the whole map, the borders between states (or electorates), and between regions */
  outer: string;
  inner: string;
  region: string;
  labels: { text: string; x: number; y: number; size: number; weight: number }[];
  seas: { text: string; x: number; y: number }[];
};

type Ring = { pts: number[]; box: [number, number, number, number] };
type Pt = [number, number];

// ------------------------------------------------------------------ outlines
function pathRings(d: string): Ring[] | null {
  if (/[AaCcQqSsTtHhVv]/.test(d)) return null;
  const tok = d.match(/[MmLlZz]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const rings: number[][] = [];
  let cur: number[] = [];
  let cmd = 'M';
  let x = 0, y = 0;
  for (let i = 0; i < tok.length; ) {
    const t = tok[i];
    if (/[A-Za-z]/.test(t)) {
      cmd = t;
      i++;
      if (cmd === 'z' || cmd === 'Z') {
        if (cur.length >= 6) rings.push(cur);
        cur = [];
      }
      continue;
    }
    const nx = parseFloat(tok[i]), ny = parseFloat(tok[i + 1]);
    i += 2;
    if (cmd === 'M' || cmd === 'm') {
      if (cur.length >= 6) rings.push(cur);
      x = cmd === 'm' ? x + nx : nx;
      y = cmd === 'm' ? y + ny : ny;
      cur = [x, y];
      cmd = cmd === 'm' ? 'l' : 'L';
    } else {
      x = cmd === 'l' ? x + nx : nx;
      y = cmd === 'l' ? y + ny : ny;
      cur.push(x, y);
    }
  }
  if (cur.length >= 6) rings.push(cur);
  return rings.map(ringOf);
}
/** Douglas-Peucker: drop the points that hardly bend the line, keep every corner that matters */
function simplify(r: number[], tol: number): number[] {
  const n = r.length / 2;
  if (n <= 8) return r;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const st: [number, number][] = [[0, n - 1]];
  while (st.length) {
    const [a, b] = st.pop()!;
    const ax = r[2 * a], ay = r[2 * a + 1], bx = r[2 * b], by = r[2 * b + 1];
    const L = Math.hypot(bx - ax, by - ay) || 1e-9;
    let md = -1, mi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - r[2 * i + 1]) - (ax - r[2 * i]) * (by - ay)) / L;
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(r[2 * i], r[2 * i + 1]);
  return out;
}
function ringOf(r: number[]): Ring {
  let x0r = Infinity, x1r = -Infinity, y0r = Infinity, y1r = -Infinity;
  for (let k = 0; k < r.length; k += 2) { x0r = Math.min(x0r, r[k]); x1r = Math.max(x1r, r[k]); y0r = Math.min(y0r, r[k + 1]); y1r = Math.max(y1r, r[k + 1]); }
  const pts = simplify(r, Math.max(x1r - x0r, y1r - y0r) / 400);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < pts.length; k += 2) {
    x0 = Math.min(x0, pts[k]); x1 = Math.max(x1, pts[k]);
    y0 = Math.min(y0, pts[k + 1]); y1 = Math.max(y1, pts[k + 1]);
  }
  return { pts, box: [x0, y0, x1, y1] };
}
/** inside any one of the outlines (a seat drawn in several overlapping pieces is still one seat) */
function inRings(rings: Ring[], x: number, y: number) {
  for (const r of rings) {
    if (x < r.box[0] || x > r.box[2] || y < r.box[1] || y > r.box[3]) continue;
    const p = r.pts;
    let inside = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

/**
 * The federal map is drawn on a schematic Australia: each state a simple straight-edged shape, sized
 * for its seats, the states touching along their borders, the ACT set between New South Wales and
 * Victoria and Tasmania across Bass Strait.
 */
const FED_SCHEMA: Record<string, number[]> = {
  ACT: [705, 620, 775, 610, 775, 660, 810, 680, 845, 670, 880, 690, 880, 730, 845, 750, 775, 750, 740, 730, 740, 690, 705, 670],
  NT: [250, 310, 390, 310, 390, 375, 250, 375],
  QLD: [705, 10, 845, 10, 845, 65, 1020, 330, 1020, 380, 460, 380, 460, 325, 530, 245, 530, 205, 565, 185, 635, 185, 635, 145, 705, 65],
  WA: [250, 375, 287, 380, 287, 795, 250, 805, 250, 850, 110, 870, 110, 810, 145, 790, 145, 770, 110, 750, 110, 690, 75, 670, 75, 630, 110, 570, 145, 510, 180, 450, 215, 390],
  SA: [287, 380, 390, 380, 390, 620, 355, 640, 390, 690, 390, 730, 355, 750, 355, 790, 320, 810, 287, 795],
  NSW: [390, 380, 1020, 380, 1055, 370, 1090, 430, 1090, 610, 1055, 630, 1055, 670, 1020, 690, 985, 750, 950, 770, 950, 815, 915, 800, 915, 750, 880, 730, 880, 690, 845, 670, 810, 680, 775, 660, 775, 610, 705, 620, 390, 620],
  VIC: [390, 620, 705, 620, 705, 670, 740, 690, 740, 730, 775, 750, 845, 750, 880, 730, 915, 750, 915, 800, 950, 815, 950, 850, 880, 930, 880, 975, 845, 995, 495, 995, 460, 975, 460, 935, 390, 855, 355, 790, 355, 750, 390, 730, 390, 690, 355, 640],
  TAS: [565, 1095, 600, 1075, 670, 1095, 740, 1075, 775, 1095, 775, 1135, 740, 1155, 740, 1195, 670, 1215, 600, 1195, 600, 1155, 565, 1135],
};

// ------------------------------------------------------------------ the hexagon grid (pointy-top, odd rows shifted right)
/** A plain square grid: every square the same size, in straight rows and columns, touching four others. */
class Grid {
  W: number;
  constructor(public R: number, public ox: number, public oy: number) {
    this.W = Math.sqrt(3) * R;
  }
  at(c: number, r: number): Pt {
    return [this.ox + c * this.W, this.oy + r * this.W];
  }
  cellAt(x: number, y: number): [number, number] {
    return [Math.round((x - this.ox) / this.W), Math.round((y - this.oy) / this.W)];
  }
  /** the four neighbours: above, right, below, left */
  nb(c: number, r: number, k: number): string {
    const d = DIRS4[k];
    return `${c + d[0]},${r + d[1]}`;
  }
  /** the side of a square it shares with neighbour k */
  edge(x: number, y: number, k: number): [Pt, Pt] {
    const h = this.W / 2;
    switch (k) {
      case 0: return [[x - h, y - h], [x + h, y - h]];
      case 1: return [[x + h, y - h], [x + h, y + h]];
      case 2: return [[x + h, y + h], [x - h, y + h]];
      default: return [[x - h, y + h], [x - h, y - h]];
    }
  }
}
const DIRS4: Pt[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const NB = [0, 1, 2, 3];
const K = (c: number, r: number) => `${c},${r}`;
const unK = (k: string) => k.split(',').map(Number) as [number, number];

/** a fine raster of the shape: for each sample, which group's outline it falls in (0 = none) */
function raster(groups: { rings: Ring[]; shapes?: Ring[][] }[], box: [number, number, number, number], N = 220) {
  const [x0, y0, x1, y1] = box;
  const fs = Math.max(x1 - x0, y1 - y0) / N;
  const fw = Math.ceil((x1 - x0) / fs) + 1, fh = Math.ceil((y1 - y0) / fs) + 1;
  const m = new Uint8Array(fw * fh);
  for (let j = 0; j < fh; j++)
    for (let i = 0; i < fw; i++) {
      const x = x0 + i * fs, y = y0 + j * fs;
      for (let g = 0; g < groups.length; g++) {
        const sh = groups[g].shapes ?? [groups[g].rings];
        if (sh.some((r) => inRings(r, x, y))) { m[j * fw + i] = g + 1; break; }
      }
    }
  return (x: number, y: number) => {
    const i = Math.round((x - x0) / fs), j = Math.round((y - y0) / fs);
    return i >= 0 && j >= 0 && i < fw && j < fh ? m[j * fw + i] : 0;
  };
}

/** The largest hexagons for which exactly n of them have their centres inside the shape. */
function fit(inside: (x: number, y: number) => number, box: [number, number, number, number], n: number) {
  const [x0, y0, x1, y1] = box;
  const span = Math.max(x1 - x0, y1 - y0);
  const cells = (g: Grid) => {
    const out: [number, number][] = [];
    const r0 = Math.floor((y0 - g.oy) / g.W) - 1, r1 = Math.ceil((y1 - g.oy) / g.W) + 1;
    const c0 = Math.floor((x0 - g.ox) / g.W) - 1, c1 = Math.ceil((x1 - g.ox) / g.W) + 1;
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const [x, y] = g.at(c, r);
        if (inside(x, y)) out.push([c, r]);
      }
    return out;
  };
  let fallback: { g: Grid; cs: [number, number][] } | undefined;
  for (let k = 0; k <= 700; k++) {
    const R = (span / 2) * Math.pow(1 / (6 * Math.sqrt(n)), k / 700);
    for (const fx of [0, 0.5, 0.25, 0.75])
      for (const fy of [0, 0.5]) {
        const g = new Grid(R, x0 + fx * Math.sqrt(3) * R, y0 + fy * Math.sqrt(3) * R);
        const cs = cells(g);
        if (cs.length === n) return { g, cs };
        if (cs.length > n && (!fallback || cs.length < fallback.cs.length)) fallback = { g, cs };
      }
    if (fallback && fallback.cs.length <= n * 1.02 + 1) break;
  }
  if (!fallback) return null;
  // take the spare hexagons off the edge
  let cs = fallback.cs;
  const g = fallback.g;
  while (cs.length > n) {
    const have = new Set(cs.map(([c, r]) => K(c, r)));
    let wi = 0, ws = Infinity;
    cs.forEach(([c, r], i) => {
      const s = NB.filter((k) => have.has(g.nb(c, r, k))).length;
      if (s < ws) { ws = s; wi = i; }
    });
    cs = cs.filter((_, i) => i !== wi);
  }
  return { g, cs };
}

/** the cheapest way to give each seat its own hexagon (rows: seats, columns: hexagons) */
function assign(cost: number[][]): number[] {
  const n = cost.length, m = cost[0]?.length ?? 0;
  const u = new Float64Array(n + 1), v = new Float64Array(m + 1);
  const p = new Int32Array(m + 1), way = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(m + 1).fill(Infinity);
    const used = new Uint8Array(m + 1);
    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity, j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const c = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (c < minv[j]) { minv[j] = c; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const out = new Array<number>(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j]) out[p[j] - 1] = j - 1;
  return out;
}

/** Move hexagons across borders until every group has exactly its seats, keeping the outline. */
function balance(g: Grid, owner: Map<string, number>, target: number[]) {
  const count = () => {
    const n = target.map(() => 0);
    for (const v of owner.values()) n[v]++;
    return n;
  };
  const same = (k: string, grp: number) => {
    const [c, r] = unK(k);
    return NB.filter((e) => owner.get(g.nb(c, r, e)) === grp).length;
  };
  for (let it = 0; it < 4000; it++) {
    const n = count();
    const S = n.map((x, i) => x - target[i]);
    const over = S.map((d, i) => [d, i]).filter(([d]) => d > 0).sort((a, b) => b[0] - a[0]);
    const under = S.map((d, i) => [d, i]).filter(([d]) => d < 0);
    if (!over.length && !under.length) return;
    // which groups touch
    const adj = target.map(() => new Set<number>());
    for (const [k, v] of owner) {
      const [c, r] = unK(k);
      for (let e = 0; e < 4; e++) {
        const o = owner.get(g.nb(c, r, e));
        if (o !== undefined && o !== v) adj[v].add(o);
      }
    }
    let done = false;
    for (const [, src] of over) {
      // the nearest group short of seats, through the groups in between
      const prev = new Map<number, number>([[src, -1]]);
      const q = [src];
      let hit = -1;
      while (q.length && hit < 0) {
        const x = q.shift()!;
        for (const y of adj[x]) if (!prev.has(y)) { prev.set(y, x); if (S[y] < 0) { hit = y; break; } q.push(y); }
      }
      if (hit < 0) continue;
      let step = hit;
      while (prev.get(step) !== src) step = prev.get(step)!;
      // hand over the hexagon most surrounded by the other group
      let bk: string | undefined, bs = -Infinity;
      for (const [k, v] of owner) {
        if (v !== src) continue;
        const [c, r] = unK(k);
        const to = NB.filter((e) => owner.get(g.nb(c, r, e)) === step).length;
        if (!to) continue;
        const sc = to * 2 - same(k, src);
        if (sc > bs) { bs = sc; bk = k; }
      }
      if (bk) { owner.set(bk, step); done = true; break; }
    }
    if (done) continue;
    // islands (Tasmania): grow or shrink at the coast
    if (over.length) {
      const src = over[0][1];
      let bk: string | undefined, bs = Infinity;
      for (const [k, v] of owner) {
        if (v !== src) continue;
        const [c, r] = unK(k);
        if (!NB.some((e) => !owner.has(g.nb(c, r, e)))) continue;
        const sc = same(k, src);
        if (sc < bs) { bs = sc; bk = k; }
      }
      if (bk) { owner.delete(bk); continue; }
    }
    if (under.length) {
      const dst = under[0][1];
      let bk: string | undefined, bs = -1;
      for (const [k, v] of [...owner]) {
        if (v !== dst) continue;
        const [c, r] = unK(k);
        for (let e = 0; e < 4; e++) {
          const nk = g.nb(c, r, e);
          if (owner.has(nk)) continue;
          const sc = same(nk, dst);
          if (sc > bs) { bs = sc; bk = nk; }
        }
      }
      if (bk) { owner.set(bk, dst); continue; }
    }
    return;
  }
}

/** a group cut into pieces is joined up: stray hexagons move to free places beside the main body */
function connect(g: Grid, owner: Map<string, number>, grp: number, all = true) {
  for (let guard = 0; guard < 200; guard++) {
    const mine = [...owner].filter(([, v]) => v === grp).map(([k]) => k);
    const comp = new Map<string, number>();
    let nc = 0;
    for (const k of mine) {
      if (comp.has(k)) continue;
      const st = [k];
      comp.set(k, nc);
      while (st.length) {
        const [c, r] = unK(st.pop()!);
        for (let e = 0; e < 4; e++) {
          const nk = g.nb(c, r, e);
          if (owner.get(nk) === grp && !comp.has(nk)) { comp.set(nk, nc); st.push(nk); }
        }
      }
      nc++;
    }
    if (nc <= 1) return;
    const size = new Array<number>(nc).fill(0);
    for (const v of comp.values()) size[v]++;
    const main = size.indexOf(Math.max(...size));
    // a real island (the South Island) keeps its place; a stray hexagon or two joins the main body
    const small = (c: number) => c !== main && (all || size[c] <= Math.max(2, mine.length * 0.06));
    if (!size.some((_, c) => small(c))) return;
    const free: string[] = [];
    for (const k of mine) {
      if (comp.get(k) !== main) continue;
      const [c, r] = unK(k);
      for (let e = 0; e < 4; e++) { const nk = g.nb(c, r, e); if (!owner.has(nk)) free.push(nk); }
    }
    let from: string | undefined, to: string | undefined, bd = Infinity;
    for (const k of mine) {
      if (!small(comp.get(k)!)) continue;
      const a = g.at(...unK(k));
      for (const f of free) {
        const b = g.at(...unK(f));
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d < bd) { bd = d; from = k; to = f; }
      }
    }
    if (!from || !to) return;
    owner.delete(from);
    owner.set(to, grp);
  }
}


/** how many extra pieces the groups are broken into (0: every group in one piece) */
function pieces(g: Grid, owner: Map<string, number>, skip?: number) {
  const seen = new Set<string>();
  const per = new Map<number, { size: number; cells: string[] }[]>();
  for (const [k, v] of owner) {
    if (seen.has(k)) continue;
    const comp: string[] = [];
    const st = [k];
    seen.add(k);
    while (st.length) {
      const x = st.pop()!;
      comp.push(x);
      const [c, r] = unK(x);
      for (let e = 0; e < 4; e++) {
        const nk = g.nb(c, r, e);
        if (owner.get(nk) === v && !seen.has(nk)) { seen.add(nk); st.push(nk); }
      }
    }
    (per.get(v) ?? per.set(v, []).get(v)!).push({ size: comp.length, cells: comp });
  }
  let extra = 0;
  for (const [v, list] of per) if (v !== skip) extra += list.length - 1;
  return { extra, per };
}
/** join every group into one piece by trading squares with neighbouring groups */
function swapJoin(g: Grid, owner: Map<string, number>, skip?: number) {
  for (let it = 0; it < 300; it++) {
    const { extra, per } = pieces(g, owner, skip);
    if (!extra) return;
    let improved = false;
    for (const [v, list] of per) {
      if (v === skip || list.length < 2 || improved) continue;
      const main = list.reduce((a, b) => (b.size > a.size ? b : a));
      const mainSet = new Set(main.cells);
      // squares of other groups touching the main piece
      const touch: string[] = [];
      for (const k of main.cells) {
        const [c, r] = unK(k);
        for (let e = 0; e < 4; e++) { const nk = g.nb(c, r, e); const o = owner.get(nk); if (o !== undefined && o !== v && !touch.includes(nk)) touch.push(nk); }
      }
      for (const stray of list.filter((x) => x !== main)) {
        for (const sk of stray.cells) {
          for (const tk of touch) {
            const o = owner.get(tk)!;
            owner.set(sk, o);
            owner.set(tk, v);
            if (pieces(g, owner, skip).extra < extra) { improved = true; break; }
            owner.set(sk, v);
            owner.set(tk, o);
          }
          if (improved) break;
        }
        if (improved) break;
      }
      void mainSet;
    }
    if (!improved) return;
  }
}

const CACHE: Record<string, HexLayout> = {};

type Group = { key: string; label?: string; rings: Ring[]; shapes?: Ring[][]; ids: string[]; target: Record<string, Pt> };

export function hexLayout(areaOf?: (id: string) => string | undefined): HexLayout | null {
  const cacheKey = `${JUR.id}:${GEO.width}:${Object.keys(GEO.seats).length}`;
  if (CACHE[cacheKey]) return CACHE[cacheKey];
  const ids = Object.keys(GEO.seats).filter((id) => GEO.seats[id]?.label?.main);
  const real: Record<string, Pt> = Object.fromEntries(ids.map((id) => [id, [...GEO.seats[id].label.main] as Pt]));
  const groups: Group[] = [];
  let cluster: { ids: string[]; label: string } | undefined;
  let schematic = false;
  if (JUR.id === 'federal') {
    // each state on the schematic map; its seats placed by where they are within the state
    schematic = true;
    const by: Record<string, string[]> = {};
    for (const id of ids) (by[SEAT_BY_ID[id]?.state ?? '?'] = by[SEAT_BY_ID[id]?.state ?? '?'] ?? []).push(id);
    for (const [st, poly] of Object.entries(FED_SCHEMA)) {
      const list = by[st] ?? [];
      if (!list.length) continue;
      const ring = ringOf(poly);
      const xs = list.map((id) => real[id][0]), ys = list.map((id) => real[id][1]);
      const rx0 = Math.min(...xs), rx1 = Math.max(...xs), ry0 = Math.min(...ys), ry1 = Math.max(...ys);
      const [sx0, sy0, sx1, sy1] = ring.box;
      const pad = 0.12;
      const target = Object.fromEntries(list.map((id) => [id, [
        sx0 + (sx1 - sx0) * (pad + (1 - 2 * pad) * (rx1 > rx0 ? (real[id][0] - rx0) / (rx1 - rx0) : 0.5)),
        sy0 + (sy1 - sy0) * (pad + (1 - 2 * pad) * (ry1 > ry0 ? (real[id][1] - ry0) / (ry1 - ry0) : 0.5)),
      ] as Pt]));
      groups.push({ key: st, label: st, rings: [ring], ids: list, target });
    }
    if (groups.reduce((a, g) => a + g.ids.length, 0) !== ids.length) return null;
  } else if (JUR.hareClark && GEO.backdrop) {
    // the multi-member electorates, each filled with its members
    const by: Record<string, string[]> = {};
    for (const id of ids) {
      const e = id.replace(/-\d+$/, '');
      (by[e] = by[e] ?? []).push(id);
    }
    for (const [e, list] of Object.entries(by)) {
      const shape = GEO.backdrop[e]?.main;
      const rings = shape ? pathRings(shape) : null;
      if (!rings) return null;
      groups.push({ key: e, label: SEAT_BY_ID[list[0]]?.electorate ?? e.replace(/^./, (c) => c.toUpperCase()), rings, ids: list, target: Object.fromEntries(list.map((id) => [id, real[id]])) });
    }
  } else {
    const isMaori = (id: string) => !!(SEAT_BY_ID[id] as { maori?: boolean } | undefined)?.maori;
    const main = ids.filter((id) => !isMaori(id));
    // New Zealand: the North and South Islands each a piece of their own
    const part = (id: string) => (JUR.mmp ? (SEAT_BY_ID[id] as { area?: string; region?: string } | undefined)?.area ?? 'all' : 'all');
    const parts = [...new Set(main.map(part))];
    for (const pk of parts) {
      const list = main.filter((id) => part(id) === pk);
      const rings: Ring[] = [];
      const shapes: Ring[][] = [];
      for (const id of list) {
        const r = pathRings(GEO.seats[id].main);
        if (!r) return null;
        rings.push(...r);
        shapes.push(r);
      }
      groups.push({ key: parts.length > 1 ? `isl:${pk}` : 'all', rings, shapes, ids: list, target: Object.fromEntries(list.map((id) => [id, real[id]])) });
    }
    const m = ids.filter(isMaori);
    if (m.length) cluster = { ids: m, label: 'Māori electorates' };
  }
  // small offshore islands (King Island, Kangaroo Island, Stewart Island) leave the outline; each
  // seat keeps its own largest piece, however small, so a city seat is never lost
  if (!schematic) {
    const area = (r: Ring) => {
      let a = 0;
      const p = r.pts;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1];
      return Math.abs(a / 2);
    };
    const total = groups.reduce((a, g) => a + (g.shapes ?? [g.rings]).reduce((b, sh) => b + sh.reduce((c, r) => c + area(r), 0), 0), 0);
    for (const g of groups) {
      const trim = (sh: Ring[]) => {
        if (sh.length <= 1) return sh;
        const big = sh.reduce((m, r) => (area(r) > area(m) ? r : m), sh[0]);
        return sh.filter((r) => r === big || area(r) > total * 0.03);
      };
      if (g.shapes) {
        g.shapes = g.shapes.map(trim);
        g.rings = g.shapes.flat();
      } else g.rings = trim(g.rings);
    }
  }
  // the shape, sampled once
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const g of groups) for (const r of g.rings) { x0 = Math.min(x0, r.box[0]); y0 = Math.min(y0, r.box[1]); x1 = Math.max(x1, r.box[2]); y1 = Math.max(y1, r.box[3]); }
  const box: [number, number, number, number] = [x0, y0, x1, y1];
  const mask = raster(groups, box, schematic ? 200 : 240);
  const N = groups.reduce((a, g) => a + g.ids.length, 0);
  const f = fit(mask, box, N);
  if (!f) return null;
  const grid = f.g;
  const owner = new Map<string, number>();
  for (const [c, r] of f.cs) owner.set(K(c, r), Math.max(0, mask(...grid.at(c, r)) - 1));
  if (groups.length > 1) {
    // a group too small to hold a hexagon of its own (Hobart's Clark) starts from the one nearest its centre
    groups.forEach((gr, gi) => {
      if ([...owner.values()].includes(gi)) return;
      let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
      for (const r of gr.rings) { bx0 = Math.min(bx0, r.box[0]); by0 = Math.min(by0, r.box[1]); bx1 = Math.max(bx1, r.box[2]); by1 = Math.max(by1, r.box[3]); }
      const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2;
      let bk: string | undefined, bd = Infinity;
      for (const k of owner.keys()) {
        const p = grid.at(...unK(k));
        const d = Math.hypot(p[0] - cx, p[1] - cy);
        if (d < bd) { bd = d; bk = k; }
      }
      if (bk) owner.set(bk, gi);
    });
    // every group gets exactly its seats' worth of hexagons: as many as possible inside its own
    // border, the rest the nearest to it
    {
      const keys = [...owner.keys()];
      const own = keys.map((k) => owner.get(k)!);
      const ctr = groups.map((_, gi) => {
        const mine = keys.filter((_, i) => own[i] === gi).map((k) => grid.at(...unK(k)));
        return mine.length ? ([mine.reduce((a, p) => a + p[0], 0) / mine.length, mine.reduce((a, p) => a + p[1], 0) / mine.length] as Pt) : grid.at(...unK(keys[0]));
      });
      const slots: number[] = [];
      groups.forEach((g, gi) => { for (let i = 0; i < g.ids.length; i++) slots.push(gi); });
      if (slots.length === keys.length) {
        const W2 = grid.W * grid.W;
        const cost = keys.map((k, i) => {
          const p = grid.at(...unK(k));
          return slots.map((gi) => (own[i] === gi ? 0 : 1 + ((p[0] - ctr[gi][0]) ** 2 + (p[1] - ctr[gi][1]) ** 2) / W2));
        });
        const pick = assign(cost);
        keys.forEach((k, i) => owner.set(k, slots[pick[i]]));
      }
    }
    balance(grid, owner, groups.map((g) => g.ids.length));
  }
  groups.forEach((gr, i) => connect(grid, owner, i, !(JUR.mmp && gr.key === 'all')));
  if (groups.length > 1) swapJoin(grid, owner, groups.findIndex((gr) => JUR.mmp && gr.key === 'all'));
  // each group's seats to its hexagons, nearest first
  const pos: Record<string, Pt> = {};
  const group: Record<string, string> = {};
  const cellOf: Record<string, string> = {};
  groups.forEach((gr, gi) => {
    const cells = [...owner].filter(([, v]) => v === gi).map(([k]) => k);
    const ids2 = gr.ids.slice(0, cells.length);
    if (!cells.length) return;
    const ctr = cells.map((k) => grid.at(...unK(k)));
    const pick = assign(ids2.map((id) => ctr.map((p) => (p[0] - gr.target[id][0]) ** 2 + (p[1] - gr.target[id][1]) ** 2)));
    ids2.forEach((id, i) => {
      pos[id] = ctr[pick[i]];
      group[id] = gr.key;
      cellOf[id] = cells[pick[i]];
    });
  });
  // the Māori electorates: their own compact group beside the North Island
  if (cluster) {
    const all = Object.values(pos);
    const ax = Math.max(...all.map((p) => p[0]));
    const north = all.filter((p) => p[1] < (Math.min(...all.map((q) => q[1])) + Math.max(...all.map((q) => q[1]))) / 2);
    const ay = north.length ? north.reduce((a, p) => a + p[1], 0) / north.length : all[0][1];
    const [cc, cr] = grid.cellAt(ax + grid.W * 2.2, ay);
    const cand: [number, number][] = [];
    for (let r = cr - 6; r <= cr + 6; r++) for (let c = cc - 6; c <= cc + 6; c++) cand.push([c, r]);
    const [hx, hy] = grid.at(cc, cr);
    cand.sort((a, b) => Math.hypot(...(grid.at(...a).map((v, i) => v - [hx, hy][i]) as Pt)) - Math.hypot(...(grid.at(...b).map((v, i) => v - [hx, hy][i]) as Pt)));
    const cells = cand.filter(([c, r]) => !owner.has(K(c, r))).slice(0, cluster.ids.length).map(([c, r]) => K(c, r));
    const ctr = cells.map((k) => grid.at(...unK(k)));
    // the electorates keep their north-to-south order within the group
    const mx = cluster.ids.reduce((a, id) => a + real[id][0], 0) / cluster.ids.length, my = cluster.ids.reduce((a, id) => a + real[id][1], 0) / cluster.ids.length;
    const sp = Math.max(...cluster.ids.map((id) => Math.hypot(real[id][0] - mx, real[id][1] - my))) || 1;
    const k = (grid.W * 1.5) / sp;
    const pick = assign(cluster.ids.map((id) => ctr.map((p) => (p[0] - hx - (real[id][0] - mx) * k) ** 2 + (p[1] - hy - (real[id][1] - my) * k) ** 2)));
    const gi = groups.length;
    groups.push({ key: 'maori', label: cluster.label, rings: [], ids: cluster.ids, target: {} });
    cluster.ids.forEach((id, i) => {
      pos[id] = ctr[pick[i]];
      group[id] = 'maori';
      cellOf[id] = cells[pick[i]];
      owner.set(cells[pick[i]], gi);
    });
  }
  // borders: the edge of the map, between groups, and between regions within a state
  const seatAt = new Map(Object.entries(cellOf).map(([id, k]) => [k, id]));
  const outer: string[] = [], inner: string[] = [], region: string[] = [];
  for (const [id, k] of Object.entries(cellOf)) {
    const [c, r] = unK(k);
    const [x, y] = grid.at(c, r);
    for (let e = 0; e < 4; e++) {
      const nk = grid.nb(c, r, e);
      const other = seatAt.get(nk);
      const [a, b] = grid.edge(x, y, e);
      const seg = `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}`;
      if (!other) outer.push(seg);
      else if (id < other) {
        if (group[other] !== group[id]) inner.push(seg);
        else if (areaOf && !schematic && !JUR.hareClark && (areaOf(other) ?? '') !== (areaOf(id) ?? '')) region.push(seg);
      }
    }
  }
  // labels: the state codes on the federal map, the electorates or regions elsewhere
  const labels: HexLayout['labels'] = [];
  const W = grid.W;
  const centroid = (list: string[]) => {
    const ps = list.map((id) => pos[id]).filter(Boolean);
    return [ps.reduce((a, p) => a + p[0], 0) / ps.length, ps.reduce((a, p) => a + p[1], 0) / ps.length] as Pt;
  };
  for (const gr of groups) {
    if (!gr.label || (!schematic && gr.key !== 'maori')) continue;
    const [lx, ly] = centroid(gr.ids);
    labels.push({ text: gr.label, x: lx, y: gr.key === 'maori' ? Math.min(...gr.ids.map((id) => pos[id][1])) - W * 0.9 : ly, size: schematic ? W * 0.5 : W * 0.3, weight: schematic ? 700 : 600 });
  }
  const px = Object.values(pos).map((p) => p[0]), py = Object.values(pos).map((p) => p[1]);
  const bx0 = Math.min(...px) - W * 1.2, by0 = Math.min(...py) - W * 1.2;
  const bw = Math.max(...px) - Math.min(...px) + W * 2.4, bh = Math.max(...py) - Math.min(...py) + W * 2.4;
  const seas = schematic ? [{ text: 'Indian Ocean', x: bx0 + bw * 0.1, y: by0 + bh * 0.88 }, { text: 'Tasman Sea', x: bx0 + bw * 0.94, y: by0 + bh * 0.86 }] : [];
  // where each hexagon grows from: its seat's real place, brought into the same frame
  let from: Record<string, Pt> = real;
  if (schematic) {
    const rx = ids.map((id) => real[id][0]), ry = ids.map((id) => real[id][1]);
    const s = Math.min(bw / (Math.max(...rx) - Math.min(...rx) || 1), bh / (Math.max(...ry) - Math.min(...ry) || 1));
    from = Object.fromEntries(ids.map((id) => [id, [bx0 + (real[id][0] - Math.min(...rx)) * s, by0 + (real[id][1] - Math.min(...ry)) * s] as Pt]));
  }
  return (CACHE[cacheKey] = { R: grid.R, W, cell: W, pos, from, box: [bx0, by0, bw, bh], group, outer: outer.join(''), inner: inner.join(''), region: region.join(''), labels, seas });
}


// ------------------------------------------------------------------ the federal map: squares on the states
let AP_CACHE: { key: string; L: HexLayout } | undefined;
/**
 * Each state drawn in its real outline, light grey, with its seats as a block of equal squares set in the
 * middle of it under the state's code; the ACT's three seats as hexagons in a box of their own.
 */
export function apLayout(): HexLayout | null {
  const key = `${JUR.id}:${GEO.width}:${Object.keys(GEO.seats).length}`;
  if (AP_CACHE?.key === key) return AP_CACHE.L;
  // New Zealand: the North and South Islands, with the Māori electorates in a box of their own
  const nz = !!JUR.mmp;
  const INSET = nz ? 'MAORI' : 'ACT';
  const groupOf = (id: string) => (nz && (SEAT_BY_ID[id] as { maori?: boolean } | undefined)?.maori ? 'MAORI' : SEAT_BY_ID[id]?.state);
  const ids = Object.keys(GEO.seats).filter((id) => GEO.seats[id]?.label?.main && groupOf(id) && !(nz && /^list-/.test(id)));
  const real: Record<string, Pt> = Object.fromEntries(ids.map((id) => [id, [...GEO.seats[id].label.main] as Pt]));
  const by: Record<string, string[]> = {};
  for (const id of ids) (by[groupOf(id)!] = by[groupOf(id)!] ?? []).push(id);
  // each state's outline (merged from its seats ahead of time): its middle, and its size
  const info: Record<string, { cx: number; cy: number; w: number; h: number }> = {};
  let mx0 = Infinity, my0 = Infinity, mx1 = -Infinity, my1 = -Infinity;
  const pre = (nz ? NZ_ISLANDS : FED_STATES) as unknown as Record<string, { d: string; cx: number; cy: number; box: [number, number, number, number] }>;
  if (Object.keys(by).every((st) => pre[st] || st === INSET)) {
    for (const st of Object.keys(by).filter((x) => pre[x])) {
      const v = pre[st];
      info[st] = { cx: v.cx, cy: v.cy, w: v.box[2] - v.box[0], h: v.box[3] - v.box[1] };
      mx0 = Math.min(mx0, v.box[0]); my0 = Math.min(my0, v.box[1]); mx1 = Math.max(mx1, v.box[2]); my1 = Math.max(my1, v.box[3]);
    }
  } else
    for (const [st, list] of Object.entries(by)) {
      let ax = 0, ay = 0, A = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const id of list) {
        const rings = pathRings(GEO.seats[id].main) ?? [];
        for (const r of rings) {
          const p = r.pts;
          for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
            const cr = p[j] * p[i + 1] - p[i] * p[j + 1];
            A += cr;
            ax += (p[j] + p[i]) * cr;
            ay += (p[j + 1] + p[i + 1]) * cr;
          }
          x0 = Math.min(x0, r.box[0]); y0 = Math.min(y0, r.box[1]); x1 = Math.max(x1, r.box[2]); y1 = Math.max(y1, r.box[3]);
        }
      }
      info[st] = { cx: A ? ax / (3 * A) : (x0 + x1) / 2, cy: A ? ay / (3 * A) : (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
      mx0 = Math.min(mx0, x0); my0 = Math.min(my0, y0); mx1 = Math.max(mx1, x1); my1 = Math.max(my1, y1);
    }
  const s = nz ? Math.max(mx1 - mx0, my1 - my0) / 26 : (mx1 - mx0) / 30;
  // where the blocks sit: the middle of each state, nudged where the land is narrow for the seats it has
  const nudge: Record<string, Pt> = { VIC: [0.05, 0.1], NSW: [0.1, -0.05], TAS: [0, 0.1], QLD: [0.05, 0.12], SA: [0, -0.05], NT: [0, -0.05], WA: [0, 0] };
  type Block = { st: string; cells: Pt[]; x: number; y: number; w: number; h: number };
  const blocks: Block[] = [];
  for (const [st, list] of Object.entries(by)) {
    if (st === INSET) continue;
    const n = list.length;
    const asp = Math.max(0.7, Math.min(1.6, info[st].w / info[st].h));
    const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * asp))));
    const rows = Math.ceil(n / cols);
    const cells: Pt[] = [];
    for (let r = 0; r < rows; r++) {
      const inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
      const off = (cols - inRow) / 2;
      for (let c = 0; c < inRow; c++) cells.push([(c + off) * s, r * s]);
    }
    const nd = nudge[st] ?? [0, 0];
    const w = cols * s, h = rows * s;
    blocks.push({ st, cells, x: info[st].cx + nd[0] * info[st].w - w / 2, y: info[st].cy + nd[1] * info[st].h - h / 2, w, h });
  }
  // blocks (with their labels) never overlap
  for (let it = 0; it < 200; it++) {
    let moved = false;
    for (let i = 0; i < blocks.length; i++)
      for (let j = i + 1; j < blocks.length; j++) {
        const A = blocks[i], B = blocks[j];
        const gap = s * 0.8;
        const ox = Math.min(A.x + A.w, B.x + B.w) + gap - Math.max(A.x, B.x);
        const oy = Math.min(A.y + A.h, B.y + B.h) + gap * 1.8 - Math.max(A.y, B.y) + s;
        if (ox <= 0 || oy <= 0) continue;
        // both blocks give way, half each, along the shorter way out
        const dx = A.x + A.w / 2 - (B.x + B.w / 2), dy = A.y + A.h / 2 - (B.y + B.h / 2);
        const st = Math.min(ox < oy ? ox : oy, s * 0.25) / 2;
        if (ox < oy) { A.x += Math.sign(dx || 1) * st; B.x -= Math.sign(dx || 1) * st; }
        else { A.y += Math.sign(dy || 1) * st; B.y -= Math.sign(dy || 1) * st; }
        moved = true;
      }
    if (!moved) break;
  }
  const pos: Record<string, Pt> = {};
  const group: Record<string, string> = {};
  const states: NonNullable<HexLayout['ap']>['states'] = [];
  for (const b of blocks) {
    const list = by[b.st];
    const xs = list.map((id) => real[id][0]), ys = list.map((id) => real[id][1]);
    const rx0 = Math.min(...xs), rx1 = Math.max(...xs), ry0 = Math.min(...ys), ry1 = Math.max(...ys);
    const ctr = b.cells.map((c) => [b.x + c[0] + s / 2, b.y + c[1] + s / 2] as Pt);
    const tgt = list.map((id) => [b.x + b.w * (rx1 > rx0 ? (real[id][0] - rx0) / (rx1 - rx0) : 0.5), b.y + b.h * (ry1 > ry0 ? (real[id][1] - ry0) / (ry1 - ry0) : 0.5)] as Pt);
    const pick = assign(tgt.map((t) => ctr.map((p) => (p[0] - t[0]) ** 2 + (p[1] - t[1]) ** 2)));
    list.forEach((id, i) => {
      pos[id] = ctr[pick[i]];
      group[id] = b.st;
    });
    states.push({ code: ({ NI: 'North Island', SI: 'South Island' } as Record<string, string>)[b.st] ?? b.st, ids: list, lx: b.x + b.w / 2, ly: b.y - s * 0.55 });
  }
  // the ACT: a box out in the Tasman Sea, its seats as squares
  let inset: NonNullable<HexLayout['ap']>['inset'];
  const act = by[INSET] ?? [];
  if (act.length) {
    const per = 3;
    const nswRight = Math.max(...blocks.map((b) => b.x + b.w));
    const iw = Math.min(per, act.length) * s + s * 0.2, ih = s * 1.1 + Math.ceil(act.length / per) * s + s * 0.1;
    // the Māori electorates in the bottom right corner; the ACT out in the Tasman Sea beside New South Wales
    // New Zealand: beside the South Island, its label level with the island's, clear of the North Island
    const siB = blocks.find((b) => b.st === 'SI');
    const niB = blocks.find((b) => b.st === 'NI');
    let bx = nz ? (siB ? siB.x + siB.w + s * 2.2 : mx1 - iw - s * 2) : Math.max(mx1 + s * 0.2, nswRight + s * 0.6);
    let byy = nz ? (siB ? siB.y - s * 1.1 : my1 - ih) : info.ACT ? info.ACT.cy - s * 0.4 : (my0 + my1) / 2;
    if (nz && niB && bx < niB.x + niB.w && byy < niB.y + niB.h + s * 0.6) byy = niB.y + niB.h + s * 0.6;
    if (nz) bx = Math.min(bx, mx1 - iw);
    // a short last row sits in the middle
    const lastN = act.length % per || per;
    const offs: Pt[] = act.map((_, i) => {
      const row = Math.floor(i / per);
      const lastRow = row === Math.floor((act.length - 1) / per);
      const shift = lastRow ? ((per - lastN) * s) / 2 : 0;
      return [(i % per) * s + shift, row * s] as Pt;
    });
    // the same gap between the label and the first row as the islands have (label centre to cell top: 0.55)
    const ctr = offs.map((o) => (nz ? [bx + s * 0.1 + s / 2 + o[0], byy + s * 1.1 + s / 2 + o[1]] : [bx + s * 0.6 + o[0], byy + s * 1.1 + o[1] + s * 0.1]) as Pt);
    const sorted = [...act].sort((a, b) => (nz ? real[a][1] - real[b][1] : real[a][0] - real[b][0]));
    sorted.forEach((id, i) => {
      pos[id] = ctr[i];
      group[id] = INSET;
    });
    inset = { x: bx, y: byy, w: iw, h: ih, code: nz ? 'Māori Electorates' : 'ACT', ids: act };
  }
  // the frame: the land, the blocks that run off it, and the ACT's box
  const xs = [mx0, mx1, ...blocks.flatMap((b) => [b.x, b.x + b.w]), ...(inset ? [inset.x + inset.w] : [])];
  const ys = [my0, my1, ...blocks.flatMap((b) => [b.y - s, b.y + b.h])];
  const box: [number, number, number, number] = [Math.min(...xs) - s * 0.6, Math.min(...ys) - s * 0.6, Math.max(...xs) - Math.min(...xs) + s * 1.2, Math.max(...ys) - Math.min(...ys) + s * 1.2];
  const L: HexLayout = { kind: 'ap', R: s / Math.sqrt(3), W: s, cell: s, pos, from: real, box, group, outer: '', inner: '', region: '', labels: [], seas: [], ap: { land: Object.keys(by).every((st) => pre[st] || st === INSET) ? Object.keys(by).filter((st) => pre[st]).map((st) => ({ code: st, d: pre[st].d })) : undefined, s, states, inset, hexIds: [] } };
  AP_CACHE = { key, L };
  return L;
}
