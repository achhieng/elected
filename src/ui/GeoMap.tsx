// Electorate map of Australia drawn from real 2025 boundaries, with insets for
// the capital cities and other dense regions. Every seat appears on the main
// map and, where it sits inside a dense region, again in that region's inset.
import { tint } from './theme';
import { memo, useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { GEO, type GeoData } from '../data/geo';
export { GEO };

export interface GeoMapProps {
  fill: (seatId: string) => string;
  opacity?: (seatId: string) => number;
  stroke?: (seatId: string) => string | undefined;
  selected?: string | null;
  highlight?: Set<string>;
  onSelect?: (seatId: string) => void;
  onHover?: (seatId: string | null, e?: { x: number; y: number }) => void;
  interactive?: boolean;
  showInsets?: boolean;
  animateIn?: boolean;
  theme?: 'light' | 'dark';
  className?: string;
  /** a value that changes whenever any fill changes, so memoised shapes refresh */
  version?: string | number;
  overlay?: ReactNode;
  /** extra <defs> (e.g. stripe patterns referenced by fill) */
  defs?: ReactNode;
  /** extra SVG drawn on top of the map, in map units */
  /** drawn over the map; a function gets the zoom (1 = whole map) so marks can stay the same size on screen */
  svgOverlay?: ReactNode | ((zoom: number) => ReactNode);
  /** draw another parliament's map (default: the current one) */
  geo?: GeoData;
}

type View = { x: number; y: number; w: number; h: number };
const full = (G: GeoData = GEO): View => ({ x: 0, y: 0, w: G.width, h: G.height });

const Shape = memo(function Shape({ id, d, fill, opacity, stroke, strokeW, delay, onEnter, onLeave, onClick, cls }: { id: string; d: string; fill: string; opacity: number; stroke: string; strokeW: number; delay?: number; onEnter: (id: string, e: React.PointerEvent) => void; onLeave: () => void; onClick: (id: string) => void; cls?: string }) {
  return (
    <path
      d={d}
      data-seat={id}
      fill={fill}
      fillOpacity={opacity}
      stroke={stroke}
      strokeWidth={strokeW}
      vectorEffect="non-scaling-stroke"
      className={cls}
      style={delay !== undefined ? { animationDelay: `${delay}ms` } : undefined}
      onPointerEnter={(e) => onEnter(id, e)}
      onPointerMove={(e) => onEnter(id, e)}
      onPointerLeave={onLeave}
      onClick={() => onClick(id)}
    />
  );
});

export function GeoMap({ fill, opacity, stroke, selected, highlight, onSelect, onHover, interactive = true, showInsets = true, animateIn, theme = 'light', className, overlay, defs, svgOverlay, geo }: GeoMapProps) {
  const G = geo ?? GEO;
  const [view, setView] = useState<View>(() => full(G));
  const drag = useRef<{ x: number; y: number; v: View; moved: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const dark = theme === 'dark';
  const water = tint(dark ? '#16241f' : '#e3ebe8');
  const frameCol = tint(dark ? '#6f857c' : '#5a6862');
  const border = dark ? 'rgba(10,18,15,0.9)' : 'rgba(255,255,255,0.95)';
  const ids = useMemo(() => Object.keys(G.seats), [G.seats]);
  const order = useMemo(() => {
    // map "comes in" from west to east
    const xs: Record<string, number> = {};
    for (const id of ids) xs[id] = G.seats[id].label.main?.[0] ?? 0;
    const max = Math.max(...Object.values(xs));
    return Object.fromEntries(ids.map((id) => [id, Math.round((xs[id] / max) * 900)]));
  }, [ids]);

  const toUnits = (dx: number, dy: number) => {
    const el = svgRef.current;
    if (!el) return [dx, dy];
    const r = el.getBoundingClientRect();
    const s = Math.max(view.w / r.width, view.h / r.height);
    return [dx * s, dy * s];
  };
  const zoomBy = (f: number, cx = view.x + view.w / 2, cy = view.y + view.h / 2) => {
    const w = Math.min(G.width, Math.max(G.width / 14, view.w * f));
    const h = (w / view.w) * view.h;
    setView({ x: cx - ((cx - view.x) * w) / view.w, y: cy - ((cy - view.y) * h) / view.h, w, h });
  };
  const cbs = useRef({ onHover, onSelect });
  cbs.current = { onHover, onSelect };
  const hoverHandler = useCallback((id: string, e: React.PointerEvent) => {
    if (drag.current?.moved) return;
    const host = svgRef.current?.parentElement?.getBoundingClientRect();
    cbs.current.onHover?.(id, host ? { x: e.clientX - host.left, y: e.clientY - host.top } : undefined);
  }, []);
  const leave = useCallback(() => cbs.current.onHover?.(null), []);
  const click = useCallback((id: string) => {
    if (drag.current?.moved) return;
    cbs.current.onSelect?.(id);
  }, []);

  const shapes: ReactNode[] = [];
  const top: ReactNode[] = [];
  for (const id of ids) {
    const s = G.seats[id];
    const f = fill(id);
    const op = opacity ? opacity(id) : 1;
    const st = stroke?.(id);
    const isSel = selected === id;
    const hi = highlight?.has(id);
    const props = {
      id,
      fill: f,
      opacity: op,
      stroke: isSel ? (dark ? '#ffffff' : '#111a16') : st ?? (hi ? '#e2b23a' : border),
      strokeW: isSel ? 2.6 : st || hi ? 2 : 0.6,
      onEnter: hoverHandler,
      onLeave: leave,
      onClick: click,
      cls: animateIn ? 'seat-in' : undefined,
      delay: animateIn ? order[id] : undefined,
    };
    const list = isSel || hi || st ? top : shapes;
    list.push(<Shape key={id + 'm'} d={s.main} {...props} />);
    if (showInsets) for (const [pid, d] of Object.entries(s.insets)) list.push(<Shape key={id + pid} d={d} {...props} />);
  }

  return (
    <div className={`geomap ${className ?? ''}`}>
      <svg
        ref={svgRef}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`Map of the ${Object.keys(G.seats).length} electorates`}
        style={{ cursor: interactive ? (drag.current?.moved ? 'grabbing' : 'pointer') : 'default' }}
        onWheel={(e) => {
          if (!interactive) return;
          const r = svgRef.current!.getBoundingClientRect();
          const s = Math.max(view.w / r.width, view.h / r.height);
          const cx = view.x + (e.clientX - r.left - (r.width - view.w / s) / 2) * s;
          const cy = view.y + (e.clientY - r.top - (r.height - view.h / s) / 2) * s;
          zoomBy(e.deltaY < 0 ? 0.85 : 1.18, cx, cy);
        }}
        onPointerDown={(e) => {
          if (!interactive) return;
          drag.current = { x: e.clientX, y: e.clientY, v: view, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (Math.abs(dx) + Math.abs(dy) > 5) d.moved = true;
          if (d.moved && view.w < G.width) {
            const [ux, uy] = toUnits(dx, dy);
            setView({ ...d.v, x: d.v.x - ux, y: d.v.y - uy });
          }
        }}
        onPointerUp={() => setTimeout(() => (drag.current = null), 0)}
        onPointerLeave={() => {
          drag.current = null;
          leave();
        }}
      >
        {defs && <defs>{defs}</defs>}
        {showInsets &&
          G.panels.map((p) => (
            <g key={p.id}>
              {p.poly ? (
                <polygon points={p.poly.map((q) => q.join(',')).join(' ')} fill={water} stroke={frameCol} strokeWidth={1.2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
              ) : (
                <rect x={p.rect[0]} y={p.rect[1]} width={p.rect[2]} height={p.rect[3]} fill={water} stroke={frameCol} strokeWidth={1.2} vectorEffect="non-scaling-stroke" rx={6} />
              )}
            </g>
          ))}
        {G.backdrop && (
          <g className="geo-backdrop">
            {Object.entries(G.backdrop).map(([eid, b]) => {
              // the electorate takes a wash of the colour most of its members wear
              const tally: Record<string, number> = {};
              for (const id of ids) if (id.startsWith(eid + '-')) tally[fill(id)] = (tally[fill(id)] ?? 0) + 1;
              const wash = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '#ccc';
              const paths = [b.main, ...(showInsets ? Object.values(b.insets) : [])];
              // the electorate itself is clickable (it opens the electorate's count), not just its members' circles
              const first = ids.find((id) => id.startsWith(eid + '-'));
              return paths.map((d, i) => (
                <path
                  key={eid + i}
                  d={d}
                  className="geo-bd"
                  fill={wash}
                  fillOpacity={0.28}
                  stroke={dark ? '#7d918a' : '#56645e'}
                  strokeWidth={1.1}
                  vectorEffect="non-scaling-stroke"
                  style={{ pointerEvents: interactive && first ? 'auto' : 'none', cursor: 'pointer' }}
                  onPointerMove={first ? (e) => hoverHandler(first, e) : undefined}
                  onPointerLeave={leave}
                  onClick={first ? () => click(first) : undefined}
                />
              ));
            })}
            {Object.entries(G.backdrop).map(([eid, b]) => {
              const [x, y] = b.label.main;
              return (
                <text key={eid + 't'} x={x} y={y} textAnchor="middle" fontSize={Math.max(11, Math.min(24, ((b as { r?: number }).r ?? 20) * 0.95))} fontWeight={800} fill={dark ? '#dfe8e4' : '#25302b'} style={{ pointerEvents: 'none', paintOrder: 'stroke' }} stroke={dark ? '#0e1714' : '#ffffffcc'} strokeWidth={4}>
                  {(b as { name?: string }).name ?? eid.replace(/(^|-)\w/g, (m) => m.toUpperCase()).replace(/-/g, ' ')}
                </text>
              );
            })}
          </g>
        )}
        <g>{shapes}</g>
        {G.states && (
          // the United States: the state lines over the districts
          <g style={{ pointerEvents: 'none' }}>
            {Object.entries(G.states).map(([st, v]) => (
              <path key={st} d={v.d} fill="none" stroke={dark ? '#c8d2ce' : '#2b2f33'} strokeWidth={0.9} strokeOpacity={0.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            ))}
          </g>
        )}
        <g>{top}</g>
        {typeof svgOverlay === 'function' ? svgOverlay(G.width / view.w) : svgOverlay}
        {showInsets &&
          G.panels.map((p) => (
            <g key={'f' + p.id} style={{ pointerEvents: 'none' }}>
              <rect x={p.frame[0]} y={p.frame[1]} width={p.frame[2]} height={p.frame[3]} fill="none" stroke={frameCol} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
              <text x={p.rect[0] + 10} y={p.rect[1] + 30} fontSize={Math.min(p.rect[2] < 200 ? 18 : 28, (p.rect[2] * 1.75) / p.name.length)} fontWeight={700} fill={dark ? '#cfdcd6' : '#2f3c36'} className="panel-name">
                {p.name}
              </text>
            </g>
          ))}
      </svg>
      {interactive && (
        <div className="map-zoom">
          <button className="btn icon-btn" onClick={() => zoomBy(0.75)} aria-label="Zoom in">
            +
          </button>
          <button className="btn icon-btn" onClick={() => zoomBy(1.33)} aria-label="Zoom Out">
            −
          </button>
          <select
            className="input zoom-to"
            value=""
            aria-label="Jump to region"
            onChange={(e) => {
              const p = G.panels.find((x) => x.id === e.target.value);
              if (e.target.value === 'all') setView(full(G));
              else if (p) setView({ x: p.rect[0] - 10, y: p.rect[1] - 10, w: p.rect[2] + 20, h: p.rect[3] + 20 });
            }}
          >
            <option value="">Jump to…</option>
            <option value="all">{G.states ? 'All of the United States' : 'All of Australia'}</option>
            {G.panels
              .slice()
              .sort((a, b) => b.seats.length - a.seats.length)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
          <button className="btn sm" onClick={() => setView(full(G))}>
            Reset
          </button>
        </div>
      )}
      {overlay}
    </div>
  );
}
