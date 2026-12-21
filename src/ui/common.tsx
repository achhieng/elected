import { useEffect, type ReactNode } from 'react';
import { useStore } from '../store';
import type { GameState, Person } from '../engine/types';
import { SEAT_BY_ID } from '../engine/model';
import { JUR } from '../engine/jur';
import { isCoalition } from '../data/parties';
import { blocOfParty } from '../engine/mmp';

const P: Record<string, string> = {
  folder: 'M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  inbox: 'M4 13h4l2 3h4l2-3h4M4 13l2.5-7h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z',
  sliders: 'M5 6h10M19 6h0M5 12h4M13 12h6M5 18h12M17 6a2 2 0 1 1 0 .01M11 12a2 2 0 1 1 0 .01M19 18a2 2 0 1 1 0 .01',
  chart: 'M5 19V9M10 19V5M15 19v-7M20 19v-4M3 19h18',
  stats: 'M4 19h16M4 15l5-5 4 3 7-7M15 6h5v5',
  wallet: 'M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1zM4 7l11-3v3M16 13h1',
  doc: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  book: 'M5 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H5zM19 4h-6M19 4v14h-6',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  play: 'M8 5l10 7-10 7z',
  pause: 'M8 5v14M16 5v14',
  ff: 'M5 6l7 6-7 6zM12 6l7 6-7 6z',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
  parliament: 'M3 19a9 9 0 0 1 18 0M7 19a5 5 0 0 1 10 0M3 19h18',
  network: 'M12 5a2 2 0 1 1 0 .01M5 18a2 2 0 1 1 0 .01M19 18a2 2 0 1 1 0 .01M12 7l-6 9M12 7l6 9M7 18h10',
  grid: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  home: 'M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16 16l4 4',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7',
  fwd: 'M9 5l7 7-7 7',
  dice: 'M5 5h14v14H5zM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01',
  help: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h0',
  user: 'M12 12a4 4 0 1 1 0-8 4 4 0 0 1 0 8zM4 20c1-4 4-6 8-6s7 2 8 6',
  flag: 'M6 21V4M6 4h11l-2 4 2 4H6',
  briefcase: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  megaphone: 'M4 10v4h3l8 4V6L7 10zM18 9a4 4 0 0 1 0 6',
  pin: 'M12 21s-6-6-6-11a6 6 0 1 1 12 0c0 5-6 11-6 11zM12 12a2 2 0 1 0 0-.01',
  smartphone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
  phone: 'M6 3h3l2 5-2 1a11 11 0 0 0 6 6l1-2 5 2v3a2 2 0 0 1-2 2A17 17 0 0 1 4 5a2 2 0 0 1 2-2z',
  news: 'M5 5h11v14H6a1 1 0 0 1-1-1zM16 9h3v9a1 1 0 0 1-1 1h-2M8 9h5M8 13h5M8 16h3',
  clock: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM12 7v5l3 2',
  scale: 'M12 4v16M6 20h12M5 8h14M5 8l-2 6a3 3 0 0 0 4 0zM19 8l-2 6a3 3 0 0 0 4 0z',
  users: 'M9 11a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7zM2 20c.7-3.4 3.4-5 7-5s6.3 1.6 7 5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 15c2 .6 3.4 2.2 4 5',
  vote: 'M5 12l4-8h8l2 8M3 12h18v8H3zM9 8l2 2 4-4',
  check: 'M5 12l5 5 9-10',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  cog: 'M12 15a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM19 12l2-1-1-3-2 .3-1.2-1.4.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6 7.3 4 7l-1 3 2 1v2l-2 1 1 3 2-.3 1.2 1.4-.5 2 3 1 1-2h2l1 2 3-1-.5-2L18 16.7l2 .3 1-3-2-1z',
  bolt: 'M13 3L5 13h6l-1 8 8-10h-6z',
  cap: 'M3 9l9-4 9 4-9 4zM7 11v5c3 2 7 2 10 0v-5',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
};

export function Icon({ name, size = 18, stroke = 1.8, className }: { name: keyof typeof P | string; size?: number; stroke?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={P[name] ?? P.help} />
    </svg>
  );
}

export function Modal({ title, onClose, children, foot, size, head }: { title: ReactNode; onClose: () => void; children: ReactNode; foot?: ReactNode; size?: 'wide' | 'narrow'; head?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${size ?? ''}`} role="dialog" aria-modal="true">
        <div className="modal-head">
          {typeof title === 'string' ? <h2>{title}</h2> : title}
          <div className="grow" />
          {head}
          <button className="btn ghost icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {foot && <div className="modal-foot">{foot}</div>}
      </div>
    </div>
  );
}

export function Segments({ value, max = 10, color }: { value: number; max?: number; color?: string }) {
  return (
    <div className="seg" aria-label={`${value} of ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={i < value ? 'on' : ''} style={i < value && color ? { background: color } : undefined} />
      ))}
    </div>
  );
}

export function Bar({ value, max = 100, color }: { value: number; max?: number; color?: string }) {
  return (
    <div className="bar">
      <i style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`, background: color }} />
    </div>
  );
}

export function partyColor(g: GameState | null, id?: string) {
  if (!id) return '#8a8f98';
  return g?.parties[id]?.color ?? '#8a8f98';
}

export function PartyDot({ id, size = 10 }: { id: string; size?: number }) {
  const g = useStore((s) => s.game);
  return <span className="dot" style={{ background: partyColor(g, id), width: size, height: size }} />;
}

export function PersonLink({ id, children }: { id?: string; children?: ReactNode }) {
  const g = useStore((s) => s.game);
  const openWiki = useStore((s) => s.openWiki);
  const p = id ? g?.people[id] : undefined;
  if (!p) return <span className="muted">{children ?? '—'}</span>;
  return (
    <button className="link" onClick={() => openWiki(`person:${p.id}`)}>
      {children ?? `${p.first} ${p.last}`}
    </button>
  );
}

export function SeatLink({ id, children }: { id: string; children?: ReactNode }) {
  const openWiki = useStore((s) => s.openWiki);
  return (
    <button className="link" onClick={() => openWiki(`seat:${id}`)}>
      {children ?? SEAT_BY_ID[id]?.name ?? id}
    </button>
  );
}

export function PartyLink({ id, children, short = true }: { id: string; children?: ReactNode; short?: boolean }) {
  const g = useStore((s) => s.game);
  const openWiki = useStore((s) => s.openWiki);
  const p = g?.parties[id];
  if (!p) return <span>{id}</span>;
  return (
    <button className="link" onClick={() => openWiki(`party:${id}`)}>
      {children ?? (short ? p.short : p.name)}
    </button>
  );
}

export function personName(p?: Person) {
  return p ? `${p.first} ${p.last}` : '—';
}

export function pct(v: number | undefined, d = 1) {
  return v === undefined || isNaN(v) ? '—' : `${v.toFixed(d)}%`;
}

export function signed(v: number, d = 1) {
  return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;
}

export function PartyPill({ id }: { id: string }) {
  const g = useStore((s) => s.game);
  const c = partyColor(g, id);
  return (
    <span className="pill" style={{ background: `${c}1f`, color: c }}>
      <span className="dot" style={{ background: c }} />
      {g?.parties[id]?.short ?? id}
    </span>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const drop = useStore((s) => s.dropToast);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div className="toast" key={t.id}>
          <span>{t.text}</span>
          <button onClick={() => drop(t.id)} aria-label="Dismiss">
            <Icon name="close" size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

/** Small inline line chart (no dependencies). */
export function LineChart({ series, height = 180, yMin, yMax, labels, marker }: { series: { name: string; color: string; values: number[] }[]; height?: number; yMin?: number; yMax?: number; labels?: string[]; marker?: number }) {
  const n = Math.max(...series.map((s) => s.values.length), 2);
  const all = series.flatMap((s) => s.values).filter((v) => !isNaN(v));
  const lo = yMin ?? Math.floor(Math.min(...all) - 2);
  const hi = yMax ?? Math.ceil(Math.max(...all) + 2);
  const W = 600;
  const H = height;
  const pad = { l: 32, r: 12, t: 10, b: 22 };
  const x = (i: number) => pad.l + (i / (n - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * (H - pad.t - pad.b);
  const ticks = 4;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Chart">
      {Array.from({ length: ticks + 1 }, (_, i) => {
        const v = lo + ((hi - lo) * i) / ticks;
        return (
          <g key={i}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#e6ece9" />
            <text x={pad.l - 6} y={y(v) + 4} fontSize="10" textAnchor="end" fill="#6b7a73">
              {Math.round(v)}
            </text>
          </g>
        );
      })}
      {marker !== undefined && <line x1={pad.l} x2={W - pad.r} y1={y(marker)} y2={y(marker)} stroke="#17201c" strokeDasharray="3 3" opacity={0.5} />}
      {labels &&
        labels.map((l, i) =>
          i % Math.ceil(labels.length / 6) === 0 ? (
            <text key={i} x={x(i)} y={H - 6} fontSize="10" fill="#6b7a73" textAnchor="middle">
              {l}
            </text>
          ) : null,
        )}
      {series.map((s) => (
        <polyline key={s.name} fill="none" stroke={s.color} strokeWidth={2.2} strokeLinejoin="round" points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
      ))}
      {series.map((s) =>
        s.values.length > 1 ? (
          <text key={s.name + 'l'} x={x(s.values.length - 1) - 4} y={y(s.values[s.values.length - 1]) - 6} fontSize="11" fontWeight="700" fill={s.color} textAnchor="end">
            {s.name} {s.values[s.values.length - 1].toFixed(1)}
          </text>
        ) : null,
      )}
    </svg>
  );
}

/** Seat positions for a hemicycle with exactly n seats, ordered left to right. */
export function hemicyclePoints(n: number, rows: number, cx: number, cy: number, r0: number, dr: number) {
  const radii = Array.from({ length: rows }, (_, i) => r0 + i * dr);
  const total = radii.reduce((a, r) => a + r, 0);
  const counts = radii.map((r) => Math.floor((r / total) * n));
  let left = n - counts.reduce((a, b) => a + b, 0);
  for (let i = rows - 1; left > 0; i = (i - 1 + rows) % rows, left--) counts[i]++;
  const pts: { x: number; y: number; a: number }[] = [];
  radii.forEach((r, i) => {
    const k = counts[i];
    for (let j = 0; j < k; j++) {
      const a = Math.PI - (k === 1 ? 0.5 : j / (k - 1)) * Math.PI;
      pts.push({ x: cx + r * Math.cos(a), y: cy - r * Math.sin(a), a });
    }
  });
  return pts.sort((p, q) => q.a - p.a);
}

/** Darken (negative) or lighten a hex colour. */
export function shade(hex: string, amt: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = (x: number) => Math.max(0, Math.min(255, Math.round(x + amt)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

/**
 * A candidate's result as a bar, drawn the same way as the election-night seat graphic: the party
 * tag, then a fill in proportion to the leading candidate's vote.
 */
export function CandBar({ color, tag, name, votes, pct, max, mp }: { color: string; tag: string; name: ReactNode; votes?: number; pct: number; max: number; mp?: boolean }) {
  return (
    <div className="cand-bar">
      <span className="cb-fill" style={{ width: `calc((100% - 46px) * ${Math.min(1, pct / Math.max(0.01, max)).toFixed(4)})`, background: color }} />
      <span className="cb-ab" style={{ background: shade(color, -25) }}>{tag}</span>
      <span className="cb-name">
        {name}
        {mp && <em className="mp">{JUR.presidential ? 'INC' : 'MP'}</em>}
      </span>
      {votes !== undefined && <span className="cb-votes num">{votes.toLocaleString()}</span>}
      <b className="num">
        {pct.toFixed(1)}
        <small>%</small>
      </b>
    </div>
  );
}

/**
 * A House from left to right: the left's largest party, its smaller partners (most left first),
 * anyone unaligned, the right's smaller parties (NZ First before ACT), the right's largest party.
 */
export function leftRightOrder(g: GameState, ids: string[], size: Record<string, number>): string[] {
  const sc = (p: string) => (p === 'IND' || p === 'OTH' ? 0 : (g.parties[p]?.econ ?? 0) + 0.25 * (g.parties[p]?.social ?? 0));
  const side = (p: string): 'left' | 'right' | 'none' => {
    if (p === 'IND' || p === 'OTH') return 'none';
    if (JUR.mmp) return blocOfParty(p === 'COAL' ? 'LIB' : p);
    return p === 'ALP' || p === 'GRN' ? 'left' : isCoalition(p) ? 'right' : sc(p) < -2 ? 'left' : sc(p) > 2 ? 'right' : 'none';
  };
  const big = (xs: string[]) => [...xs].sort((a, b) => (size[b] ?? 0) - (size[a] ?? 0))[0];
  const L = ids.filter((p) => side(p) === 'left');
  const R = ids.filter((p) => side(p) === 'right');
  const M = ids.filter((p) => side(p) === 'none').sort((a, b) => (a === 'OTH' ? 1 : b === 'OTH' ? -1 : sc(a) - sc(b)));
  const lb = big(L);
  const rb = big(R);
  return [...(lb ? [lb] : []), ...L.filter((p) => p !== lb).sort((a, b) => sc(a) - sc(b)), ...M, ...R.filter((p) => p !== rb).sort((a, b) => sc(a) - sc(b)), ...(rb ? [rb] : [])];
}
