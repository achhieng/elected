// The blank-canvas map of the United States that the American election nights are built on: the
// states in a warm grey, the highways drawn faintly across them, the towns named when a state is
// opened, and on top whatever the night colours in (states, counties or districts). The highways and
// towns are Natural Earth's, placed in the game map's own space by scripts/geo/us/base.py, which
// also checks the counties against the real ones (they agree to a twelfth of a pixel).
import { useMemo, useRef, useState, type ReactNode } from 'react';
import raw from '../data/usBase.json';
import { geoFor, type GeoData } from '../data/geo';
import { SEAT_LISTS } from '../data/allSeats';
import { COUNTIES, COUNTIES_BY_STATE } from '../data/usCounties';

export const US_BASE = raw as unknown as { major: string; minor: string; cities: [string, string, number, number, number][]; fit: Record<string, { counties: number; mean: number; p95: number; max: number }> };
export type Box = [number, number, number, number];
// the country's own map and seats, whichever parliament the game is in (a state game draws the Governor's race on it too)
const GEO: GeoData = geoFor('us');
const SEATS = SEAT_LISTS.us as unknown as { id: string; state: string }[];

export function boxOfPath(d: string): Box {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const nums = d.match(/-?\d+\.?\d*/g) ?? [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = +nums[i], y = +nums[i + 1];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return [x0, y0, x1 - x0, y1 - y0];
}
const pad = (b: Box, k: number): Box => [b[0] - b[2] * k, b[1] - b[3] * k, b[2] * (1 + 2 * k), b[3] * (1 + 2 * k)];
let NATION: Box | undefined;
const STATE_BOX: Record<string, Box> = {};
/** The whole country (without the House map's city insets), with a little air around it. */
export function nationBox(): Box {
  if (NATION) return NATION;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const st of Object.keys(GEO.states ?? {})) {
    const b = stateBox(st, 0);
    x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[0] + b[2]); y1 = Math.max(y1, b[1] + b[3]);
  }
  return (NATION = pad([x0, y0, x1 - x0, y1 - y0], 0.015));
}
export function stateBox(st: string, air = 0.12): Box {
  // from the state's counties: their outlines are in plain coordinates (the states' own are drawn in steps)
  if (!STATE_BOX[st]) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const c of COUNTIES_BY_STATE[st] ?? []) {
      const b = boxOfPath(c.d);
      x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[0] + b[2]); y1 = Math.max(y1, b[1] + b[3]);
    }
    STATE_BOX[st] = x1 > x0 ? [x0, y0, x1 - x0, y1 - y0] : [0, 0, GEO.width, GEO.height];
  }
  const b = STATE_BOX[st];
  return air ? pad(b, air) : b;
}

/** 7:33 PM for the night's clock (minutes from midnight; the count runs past midnight). */
export function clock12(clock: number) {
  const m = ((Math.round(clock) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** The forecast needle: a dial from the left side's certainty (far left) to the right side's (far right). */
export function Gauge({ p, left, right, dark, size = 190 }: { p: number; left: string; right: string; dark?: boolean; size?: number }) {
  const R = 84;
  const cx = 100;
  const cy = 96;
  const arc = (a0: number, a1: number, r0: number, r1: number) => {
    const pt = (a: number, r: number) => `${(cx + r * Math.cos(Math.PI - a)).toFixed(1)},${(cy - r * Math.sin(Math.PI - a)).toFixed(1)}`;
    return `M${pt(a0, r1)}A${r1},${r1} 0 0 1 ${pt(a1, r1)}L${pt(a1, r0)}A${r0},${r0} 0 0 0 ${pt(a0, r0)}Z`;
  };
  const seg = (i: number, n: number) => [(Math.PI * i) / n + 0.012, (Math.PI * (i + 1)) / n - 0.012] as const;
  const mid = dark ? '#4a4f4d' : '#d9d5cd';
  const mixes = [1, 0.6, 0.3];
  const cols = [...mixes.map((k) => ({ c: left, o: k })), { c: mid, o: 1 }, { c: mid, o: 1 }, ...[...mixes].reverse().map((k) => ({ c: right, o: k }))];
  const a = Math.PI * (1 - Math.max(0.01, Math.min(0.99, p)));
  const nx = cx + (R - 6) * Math.cos(Math.PI - a);
  const ny = cy - (R - 6) * Math.sin(Math.PI - a);
  // the inner arc fills from the middle towards the side ahead
  const lead = Math.abs(p - 0.5) * 2;
  const inner = p >= 0.5 ? arc(Math.PI / 2 - (Math.PI / 2) * lead, Math.PI / 2, 60, 62.6) : arc(Math.PI / 2, Math.PI / 2 + (Math.PI / 2) * lead, 60, 62.6);
  return (
    <svg viewBox="0 0 200 112" width={size} className="usg" role="img" aria-label={`Forecast needle: ${(p * 100).toFixed(0)}% for the left side`}>
      {cols.map((s, i) => {
        const [a0, a1] = seg(i, cols.length);
        return <path key={i} d={arc(a0, a1, i === 0 || i === cols.length - 1 ? 70 : 76, R)} fill={s.c} opacity={s.o * (i > 0 && i < cols.length - 1 && s.c !== mid ? 0.55 : 1)} />;
      })}
      <path d={inner} fill={p >= 0.5 ? left : right} />
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={dark ? '#f2f0ea' : '#141414'} strokeWidth={3.2} strokeLinecap="round" style={{ transition: 'all .6s ease' }} />
      <circle cx={cx} cy={cy} r={5.2} fill={dark ? '#1b1f1e' : '#fff'} stroke={dark ? '#f2f0ea' : '#141414'} strokeWidth={2.6} />
    </svg>
  );
}

/** Hatching for a place that changes hands: stripes of the winner's colour. */
export function Hatches({ colors }: { colors: Record<string, string> }) {
  return (
    <defs>
      {Object.entries(colors).map(([id, col]) => (
        <pattern key={id} id={`usc-h-${id}`} width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <rect width={7} height={7} fill={col} />
          <rect width={2.6} height={7} fill="#fff" opacity={0.62} />
        </pattern>
      ))}
    </defs>
  );
}

export type Layer = 'states' | 'counties' | 'districts';
export type HoverAt = { kind: 's' | 'c' | 'd'; id: string; x: number; y: number };
const SMALL = new Set(['RI', 'DE', 'CT', 'NJ', 'MD', 'MA', 'NH', 'VT', 'HI', 'DC']);

/** The canvas. `st` opens one state (the rest of the country stays as a faint outline around it). */
export function UsCanvasMap({
  dark, st, layer, cities, fillState, fillCounty, fillSeat, labelOn, version, defs, overlay, onHover, onPick, extraDots, marks,
}: {
  /** drawn over the shapes, under the names: given the width of the view in map units */
  marks?: (w: number) => ReactNode;
  dark: boolean;
  st?: string | null;
  layer: Layer;
  cities: boolean;
  fillState?: (st: string) => string | undefined;
  fillCounty?: (fips: string, st: string) => string | undefined;
  fillSeat?: (id: string) => string | undefined;
  /** whether a state's label sits on colour (white) or on the blank canvas */
  labelOn?: (st: string) => boolean;
  /** changes when the colours do: the shapes are redrawn only then */
  version: string;
  defs?: ReactNode;
  overlay?: ReactNode;
  onHover?: (h: HoverAt | null) => void;
  onPick?: (kind: 's' | 'c' | 'd', id: string) => void;
  /** places off the map (the District of Columbia): a dot each */
  extraDots?: { id: string; x: number; y: number; fill: string; label: string }[];
}) {
  const base = st ? stateBox(st) : nationBox();
  const [zoom, setZoom] = useState<{ k: number; dx: number; dy: number }>({ k: 1, dx: 0, dy: 0 });
  const key = st ?? '';
  const last = useRef(key);
  if (last.current !== key) {
    last.current = key;
    if (zoom.k !== 1 || zoom.dx || zoom.dy) setZoom({ k: 1, dx: 0, dy: 0 });
  }
  const w = base[2] / zoom.k;
  const h = base[3] / zoom.k;
  const vb: Box = [base[0] + (base[2] - w) / 2 + zoom.dx, base[1] + (base[3] - h) / 2 + zoom.dy, w, h];
  const wrap = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null);
  const blank = dark ? '#343a38' : '#d6d2ca';
  const edge = dark ? '#1c2120' : '#f6f3ee';
  const states = GEO.states ?? {};
  const seatsOf = useMemo(() => SEATS.filter((s) => !st || s.state === st).map((s) => s.id), [st]);
  const shapes = useMemo(
    () => (
      <>
        {/* the blank canvas */}
        {Object.entries(states).map(([code, v]) => {
          const off = !!st && code !== st;
          const f = off ? undefined : layer === 'states' ? fillState?.(code) : undefined;
          return <path key={code} d={v.d} data-k="s" data-id={code} fill={off ? (dark ? '#272c2b' : '#e9e5de') : f ?? blank} stroke={edge} strokeWidth={off ? 0.8 : 1.3} vectorEffect="non-scaling-stroke" className={off ? 'usc-off' : 'usc-st'} />;
        })}
        {layer === 'counties' &&
          (st ? COUNTIES_BY_STATE[st] ?? [] : COUNTIES).map((c) => {
            const f = fillCounty?.(c.fips, c.st);
            return <path key={c.fips} d={c.d} data-k="c" data-id={c.fips} fill={f ?? blank} stroke={f ? (dark ? '#141817' : '#ffffff') : edge} strokeWidth={st ? 0.7 : 0.25} strokeOpacity={f ? 0.55 : 0.5} vectorEffect="non-scaling-stroke" className="usc-cty" />;
          })}
        {layer === 'districts' &&
          seatsOf.map((id) => {
            const d = GEO.seats[id]?.main;
            if (!d) return null;
            const f = fillSeat?.(id);
            return <path key={id} d={d} data-k="d" data-id={id} fill={f ?? blank} stroke={edge} strokeWidth={st ? 1 : 0.5} vectorEffect="non-scaling-stroke" className="usc-cty" />;
          })}
      </>
    ),
    [version, st, layer, dark], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const furniture = useMemo(
    () => (
      <>
        <path d={US_BASE.major} className="usc-road" fill="none" strokeWidth={st ? 1.1 : 0.7} vectorEffect="non-scaling-stroke" pointerEvents="none" />
        {st && <path d={US_BASE.minor} className="usc-road minor" fill="none" strokeWidth={0.7} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
        {layer !== 'states' && Object.entries(states).map(([code, v]) => (!st || code === st ? <path key={code} d={v.d} fill="none" stroke={dark ? '#0c0f0e' : '#3b3b3b'} strokeOpacity={st ? 0.9 : 0.45} strokeWidth={st ? 1.4 : 0.8} vectorEffect="non-scaling-stroke" pointerEvents="none" /> : null))}
      </>
    ),
    [st, layer, dark], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const fs = w / 105;
  const pos = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  };
  return (
    <div
      className={`usc-mapwrap ${zoom.k > 1 ? 'zoomed' : ''}`}
      ref={wrap}
      onPointerMove={(e) => {
        if (drag.current) {
          const r = wrap.current!.getBoundingClientRect();
          const mx = ((e.clientX - drag.current.x) / r.width) * w;
          const my = ((e.clientY - drag.current.y) / r.height) * h;
          if (Math.abs(e.clientX - drag.current.x) + Math.abs(e.clientY - drag.current.y) > 4) drag.current.moved = true;
          if (drag.current.moved) setZoom((z) => ({ ...z, dx: drag.current!.dx - mx, dy: drag.current!.dy - my }));
          return;
        }
        const t = (e.target as Element).closest?.('[data-k]') as HTMLElement | null;
        if (!t) return onHover?.(null);
        const kind = t.dataset.k as 's' | 'c' | 'd';
        if (kind === 's' && st && t.dataset.id !== st) return onHover?.(null);
        onHover?.({ kind, id: t.dataset.id!, ...pos(e) });
      }}
      onPointerLeave={() => { drag.current = null; onHover?.(null); }}
      onPointerDown={(e) => { if (zoom.k > 1) drag.current = { x: e.clientX, y: e.clientY, dx: zoom.dx, dy: zoom.dy, moved: false }; }}
      onPointerUp={() => { setTimeout(() => (drag.current = null), 0); }}
      onClick={(e) => {
        if (drag.current?.moved) return;
        const t = (e.target as Element).closest?.('[data-k]') as HTMLElement | null;
        if (t) onPick?.(t.dataset.k as 's' | 'c' | 'd', t.dataset.id!);
      }}
    >
      <svg viewBox={vb.map((x) => x.toFixed(1)).join(' ')} preserveAspectRatio="xMidYMid meet" className="usc-svg">
        {defs}
        <g className="usc-shadow">{Object.entries(states).map(([code, v]) => (!st || code === st ? <path key={code} d={v.d} /> : null))}</g>
        {shapes}
        {furniture}
        {marks?.(w)}
        {/* names of the states on the national map */}
        {!st &&
          Object.entries(states).map(([code, v]) => {
            if (SMALL.has(code) && layer !== 'states') return null;
            const on = layer === 'states' ? labelOn?.(code) ?? false : true;
            return (
              <text key={code} x={v.label[0]} y={v.label[1]} textAnchor="middle" dominantBaseline="middle" fontSize={SMALL.has(code) ? fs * 0.8 : fs} className={`usc-lab ${on ? 'on' : ''} ${layer !== 'states' ? 'halo' : ''}`} pointerEvents="none">
                {code}
              </text>
            );
          })}
        {(extraDots ?? []).map((d) => (
          <g key={d.id} data-k="s" data-id={d.id} className="usc-st">
            <circle cx={d.x} cy={d.y} r={fs * 0.9} fill={d.fill} stroke={edge} strokeWidth={1.3} vectorEffect="non-scaling-stroke" data-k="s" data-id={d.id} />
            <text x={d.x + fs * 1.3} y={d.y} dominantBaseline="middle" fontSize={fs * 0.8} className="usc-lab" pointerEvents="none">{d.label}</text>
          </g>
        ))}
        {/* the towns, once a state is open */}
        {st && cities &&
          US_BASE.cities.filter((c) => c[1] === st).map(([name, , x, y]) => (
            <g key={name} pointerEvents="none">
              <circle cx={x} cy={y} r={w / 260} className="usc-city-dot" />
              <text x={x + w / 95} y={y} dominantBaseline="middle" fontSize={w / 62} className="usc-city">{name}</text>
            </g>
          ))}
      </svg>
      {overlay}
      <div className="usc-zoom">
        <button onClick={() => setZoom((z) => ({ ...z, k: Math.min(12, z.k * 1.6) }))} aria-label="Zoom in">+</button>
        <button onClick={() => setZoom((z) => (z.k <= 1.6 ? { k: 1, dx: 0, dy: 0 } : { ...z, k: z.k / 1.6 }))} aria-label="Zoom out" disabled={zoom.k <= 1}>−</button>
        <button onClick={() => setZoom({ k: 1, dx: 0, dy: 0 })} aria-label="Reset the map" disabled={zoom.k <= 1 && !zoom.dx && !zoom.dy}>⤢</button>
      </div>
    </div>
  );
}

/** A state's lower house on the canvas: every district on the state's own map, with the crowded cities
 *  enlarged in panels beside it (data/usState.ts). Districts are hovered and picked like the national map's. */
export function UsStateHouseMap({
  dark, geo, fillSeat, version, defs, overlay, onHover, onPick, mark,
}: {
  dark: boolean;
  geo: GeoData;
  fillSeat?: (id: string) => string | undefined;
  version: string;
  defs?: ReactNode;
  overlay?: ReactNode;
  onHover?: (h: HoverAt | null) => void;
  onPick?: (kind: 's' | 'c' | 'd', id: string) => void;
  /** a district to ring (the player's own) */
  mark?: string;
}) {
  // (air above for the page's title)
  const air = 0.03;
  const base: Box = [-geo.width * air, -geo.height * 0.13, geo.width * (1 + 2 * air), geo.height * 1.16];
  const [zoom, setZoom] = useState<{ k: number; dx: number; dy: number }>({ k: 1, dx: 0, dy: 0 });
  const w = base[2] / zoom.k;
  const h = base[3] / zoom.k;
  const vb: Box = [base[0] + (base[2] - w) / 2 + zoom.dx, base[1] + (base[3] - h) / 2 + zoom.dy, w, h];
  const wrap = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null);
  const blank = dark ? '#343a38' : '#d6d2ca';
  const edge = dark ? '#1c2120' : '#f6f3ee';
  const outline = Object.values(geo.states ?? {})[0]?.d ?? '';
  const ids = useMemo(() => Object.keys(geo.seats), [geo]);
  const shapes = useMemo(
    () => (
      <>
        {ids.map((id) => {
          const f = fillSeat?.(id);
          return <path key={id} d={geo.seats[id].main} data-k="d" data-id={id} fill={f ?? blank} stroke={edge} strokeWidth={0.55} vectorEffect="non-scaling-stroke" className="usc-cty" />;
        })}
        {outline && <path d={outline} fill="none" stroke={dark ? '#0c0f0e' : '#3b3b3b'} strokeOpacity={0.85} strokeWidth={1.3} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
        {geo.panels.map((p) => (
          <g key={p.id}>
            <rect x={p.frame[0]} y={p.frame[1]} width={p.frame[2]} height={p.frame[3]} fill="none" stroke={dark ? '#e8e4dc' : '#22211e'} strokeOpacity={0.6} strokeWidth={0.9} strokeDasharray="3 2" vectorEffect="non-scaling-stroke" pointerEvents="none" />
            <rect x={p.rect[0]} y={p.rect[1]} width={p.rect[2]} height={p.rect[3]} rx={4} className="usc-panel" />
            <clipPath id={`uscp-${p.id}`}><rect x={p.rect[0]} y={p.rect[1]} width={p.rect[2]} height={p.rect[3]} rx={4} /></clipPath>
            <g clipPath={`url(#uscp-${p.id})`}>
              {p.seats.map((id) => {
                const d = geo.seats[id]?.insets[p.id];
                if (!d) return null;
                const f = fillSeat?.(id);
                return <path key={id} d={d} data-k="d" data-id={id} fill={f ?? blank} stroke={edge} strokeWidth={0.7} vectorEffect="non-scaling-stroke" className="usc-cty" />;
              })}
            </g>
            <rect x={p.rect[0]} y={p.rect[1]} width={p.rect[2]} height={p.rect[3]} rx={4} fill="none" stroke={dark ? '#e8e4dc' : '#22211e'} strokeOpacity={0.55} strokeWidth={1} vectorEffect="non-scaling-stroke" pointerEvents="none" />
            <text x={p.rect[0] + geo.width / 90} y={p.rect[1] + geo.width / 46} fontSize={geo.width / 52} className="usc-city" pointerEvents="none">{p.name}</text>
          </g>
        ))}
      </>
    ),
    [version, geo, dark], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const ring = mark && geo.seats[mark] ? (
    <>
      <path d={geo.seats[mark].main} fill="none" stroke={dark ? '#fff' : '#111'} strokeWidth={2.4} vectorEffect="non-scaling-stroke" pointerEvents="none" />
      {Object.values(geo.seats[mark].insets).map((d, i) => <path key={i} d={d} fill="none" stroke={dark ? '#fff' : '#111'} strokeWidth={2.4} vectorEffect="non-scaling-stroke" pointerEvents="none" />)}
    </>
  ) : null;
  const pos = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  };
  return (
    <div
      className={`usc-mapwrap ${zoom.k > 1 ? 'zoomed' : ''}`}
      ref={wrap}
      onPointerMove={(e) => {
        if (drag.current) {
          const r = wrap.current!.getBoundingClientRect();
          const mx = ((e.clientX - drag.current.x) / r.width) * w;
          const my = ((e.clientY - drag.current.y) / r.height) * h;
          if (Math.abs(e.clientX - drag.current.x) + Math.abs(e.clientY - drag.current.y) > 4) drag.current.moved = true;
          if (drag.current.moved) setZoom((z) => ({ ...z, dx: drag.current!.dx - mx, dy: drag.current!.dy - my }));
          return;
        }
        const t = (e.target as Element).closest?.('[data-k]') as HTMLElement | null;
        if (!t) return onHover?.(null);
        onHover?.({ kind: 'd', id: t.dataset.id!, ...pos(e) });
      }}
      onPointerLeave={() => { drag.current = null; onHover?.(null); }}
      onPointerDown={(e) => { if (zoom.k > 1) drag.current = { x: e.clientX, y: e.clientY, dx: zoom.dx, dy: zoom.dy, moved: false }; }}
      onPointerUp={() => { setTimeout(() => (drag.current = null), 0); }}
      onClick={(e) => {
        if (drag.current?.moved) return;
        const t = (e.target as Element).closest?.('[data-k]') as HTMLElement | null;
        if (t) onPick?.('d', t.dataset.id!);
      }}
    >
      <svg viewBox={vb.map((x) => x.toFixed(1)).join(' ')} preserveAspectRatio="xMidYMid meet" className="usc-svg">
        {defs}
        {outline && <g className="usc-shadow"><path d={outline} /></g>}
        {shapes}
        {ring}
      </svg>
      {overlay}
      <div className="usc-zoom">
        <button onClick={() => setZoom((z) => ({ ...z, k: Math.min(14, z.k * 1.6) }))} aria-label="Zoom in">+</button>
        <button onClick={() => setZoom((z) => (z.k <= 1.6 ? { k: 1, dx: 0, dy: 0 } : { ...z, k: z.k / 1.6 }))} aria-label="Zoom out" disabled={zoom.k <= 1}>−</button>
        <button onClick={() => setZoom({ k: 1, dx: 0, dy: 0 })} aria-label="Reset the map" disabled={zoom.k <= 1 && !zoom.dx && !zoom.dy}>⤢</button>
      </div>
    </div>
  );
}
