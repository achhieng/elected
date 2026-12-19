// The chamber, drawn as a room: walls, windows and horseshoe benches seen from the open end, with
// one seat for every member. The room comes up empty, then the members take their seats: the
// government on the right, the opposition on the left, the crossbench around the far curve.
import { useMemo, useState } from 'react';
import { ChamberRoom, THEMES, type RoomKind } from './ChamberRooms';

export interface ChamberMember {
  id: string;
  party: string;
  color: string;
  side: 'gov' | 'opp' | 'cross';
  vacant?: boolean;
  player?: boolean;
  label: string;
  /** a minister or shadow minister: sits on the front bench */
  front?: boolean;
  /** faded out while the key highlights someone else */
  dim?: boolean;
  /** a leader's mark on the seating plan: PM (the head of government) or L (the Leader of the Opposition) */
  mark?: string;
}

interface Slot {
  x: number;
  y: number;
  /** position around the horseshoe, 0 at the near right to 1 at the near left */
  u: number;
  row: number;
  /** which way the member faces: across the aisle on the benches, towards the Speaker (and the viewer) on the curve */
  facing: 'left' | 'right' | 'front';
}

const W = 900;
const H = 480;
const CX = W / 2;

/** Perspective: plan coordinates (x across, y from the far wall towards the viewer) to the screen. */
function project(x: number, y: number, depth: number) {
  const t = y / depth;
  const f = 0.6 + 0.45 * t;
  return { sx: CX + x * f, sy: 128 + t * 318, f };
}

/** Lay out n seats on horseshoe benches: rows of straight benches joined by a curve at the far end. */
function layout(n: number) {
  // fewer members: roomier benches
  const pitch = n > 120 ? 23 : n > 60 ? 27 : 32;
  const r0 = n > 60 ? 92 : 80;
  const dr = n > 120 ? 30 : 36;
  const straight = n > 120 ? 210 : n > 60 ? 190 : 150;
  const rows: { r: number; len: number }[] = [];
  let cap = 0;
  for (let i = 0; cap < n && i < 14; i++) {
    const r = r0 + i * dr;
    const len = straight * 2 + Math.PI * r;
    rows.push({ r, len });
    cap += Math.floor(len / pitch);
  }
  // share the seats between the rows by length, so every row is evenly filled
  const total = rows.reduce((a, x) => a + x.len, 0);
  const per = rows.map((x) => Math.floor((x.len / total) * n));
  for (let i = 0; per.reduce((a, b) => a + b, 0) < n; i = (i + 1) % rows.length) per[i]++;
  const slots: Slot[] = [];
  const K = 0.7;
  const y0 = 24 + rows[rows.length - 1].r * K; // the centre of the curve: the outer row's far edge sits just off the back wall
  rows.forEach((row, ri) => {
    const m = per[ri];
    for (let j = 0; j < m; j++) {
      const u = (j + 0.5) / m;
      const d = u * row.len;
      let x: number;
      let y: number;
      let facing: Slot['facing'] = 'front';
      if (d < straight) {
        facing = 'left';
        // the right-hand bench, from the near end towards the curve
        x = row.r;
        y = y0 + straight - d;
      } else if (d < straight + Math.PI * row.r) {
        const a = (d - straight) / row.r; // 0..π, right to left over the far end
        x = Math.cos(a) * row.r;
        y = y0 - Math.sin(a) * row.r * K;
      } else {
        facing = 'right';
        x = -row.r;
        y = y0 + (d - straight - Math.PI * row.r);
      }
      slots.push({ x, y, u, row: ri, facing });
    }
  });
  const depth = y0 + straight + 50;
  return { slots, rows, depth, y0, straight };
}

/** a colour made darker (k < 0) or lighter (k > 0) */
function tone(hex: string, k: number) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k));
  return `#${ch.map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, '0')).join('')}`;
}

function Figure({ x, y, f, color, player, vacant, facing }: { x: number; y: number; f: number; color: string; player?: boolean; vacant?: boolean; facing: Slot['facing'] }) {
  const s = 1.15 * f + 0.15;
  if (vacant)
    return <circle cx={x} cy={y - 10 * s} r={4 * s} fill="none" stroke="#9aa5a0" strokeDasharray="2 2" strokeWidth={1.2} />;
  // each member drawn with an edge a shade darker than the party colour and a light from the upper
  // left, so members of the same party still read as separate people
  const edge = tone(color, -0.42);
  const lit = tone(color, 0.35);
  const sw = 0.9;
  const ring = player ? (
    <g>
      <circle cx="0" cy="-19" r="7.4" fill="none" stroke="#e5b62b" strokeWidth={2.6} />
      <path d="M0,-30 L-3.5,-35 H3.5 Z" fill="#e5b62b" />
    </g>
  ) : null;
  const shadow = <ellipse cx="0.5" cy="9.5" rx="8" ry="2.2" fill="#000" opacity={0.16} />;
  if (facing === 'front')
    // facing the Speaker, square on: shoulders, both knees, head
    return (
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        {shadow}
        <path d="M-6,-5 C-6,-15 6,-15 6,-5 L6,3 L-6,3 Z" fill={color} stroke={edge} strokeWidth={sw} />
        <rect x="-6" y="2" width="5.2" height="7" rx="1.6" fill={tone(color, -0.12)} stroke={edge} strokeWidth={sw} />
        <rect x="0.8" y="2" width="5.2" height="7" rx="1.6" fill={tone(color, -0.12)} stroke={edge} strokeWidth={sw} />
        <path d="M-4.4,-6 C-4.4,-12 -1.5,-13.2 0.5,-13.2" fill="none" stroke={lit} strokeWidth={1.4} strokeLinecap="round" opacity={0.8} />
        <circle cx="0" cy="-19" r="4.8" fill={color} stroke={edge} strokeWidth={sw} />
        <circle cx="-1.6" cy="-20.6" r="1.5" fill="#fff" opacity={0.45} />
        <path d="M-6,-9 C-3,-6 3,-6 6,-9" fill="none" stroke="#000" strokeOpacity={0.18} strokeWidth={1.3} />
        {ring}
      </g>
    );
  // in profile, facing across the aisle: the right-hand benches face left, the left-hand benches face right
  const flip = facing === 'left' ? -1 : 1;
  return (
    <g transform={`translate(${x} ${y}) scale(${s * flip} ${s})`}>
      {shadow}
      <path d="M-5,-6 C-5,-15 4,-15 4,-6 L4,2 L-5,2 Z" fill={color} stroke={edge} strokeWidth={sw} />
      <path d="M-4,1 L8,1 L8,5.5 L-4,5.5 Z" fill={tone(color, -0.12)} stroke={edge} strokeWidth={sw} />
      <path d="M6,5 L8.6,5 L8.6,12 L6,12 Z" fill={tone(color, -0.2)} stroke={edge} strokeWidth={sw * 0.8} />
      <path d="M1,-9 L7,-4 L5.8,-2.6 L0,-7 Z" fill={tone(color, -0.08)} stroke={edge} strokeWidth={sw * 0.8} />
      <path d="M-3.4,-6.5 C-3.4,-11.5 -1.2,-13 1,-13" fill="none" stroke={lit} strokeWidth={1.3} strokeLinecap="round" opacity={0.8} />
      <circle cx="0" cy="-19" r="4.6" fill={color} stroke={edge} strokeWidth={sw} />
      <circle cx="-1.4" cy="-20.4" r="1.4" fill="#fff" opacity={0.45} />
      <path d="M4.2,-19.5 L6,-18 L4,-17.2 Z" fill={color} />
      {ring && <g transform={`scale(${flip} 1)`}>{ring}</g>}
    </g>
  );
}

function Chair({ x, y, f, tint }: { x: number; y: number; f: number; tint: string }) {
  const s = 1.15 * f + 0.15;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-7" y="-14" width="14" height="13" rx="3" fill={tint} stroke={tone(tint, -0.35)} strokeWidth={0.8} />
      <path d="M-5,-12 H4" stroke="#fff" strokeOpacity={0.35} strokeWidth={1.1} strokeLinecap="round" />
      <rect x="-8" y="-2" width="16" height="7" rx="2.5" fill={tone(tint, -0.08)} stroke={tone(tint, -0.35)} strokeWidth={0.8} />
      <rect x="-6" y="5" width="12" height="5" fill={tone(tint, -0.25)} />
    </g>
  );
}

export function Chamber(props: { members: ChamberMember[]; leanOf?: (party: string) => number; upper?: boolean; caption?: string; hover?: string | null; onHover: (id: string | null) => void; onClick: (id: string) => void; speaker?: { id: string; color: string; label: string }; room?: { kind: RoomKind; theme: keyof typeof THEMES } }) {
  // the American and Canadian chambers are drawn as their own rooms
  if (props.room) return <ChamberRoom {...props} kind={props.room.kind} theme={THEMES[props.room.theme]} />;
  return <HorseshoeChamber {...props} />;
}

function HorseshoeChamber({ members, upper, caption, onHover, onClick, hover, speaker, leanOf }: { members: ChamberMember[]; leanOf?: (party: string) => number; upper?: boolean; caption?: string; hover?: string | null; onHover: (id: string | null) => void; onClick: (id: string) => void; speaker?: { id: string; color: string; label: string } }) {
  const [nonce] = useState(() => Math.random().toString(36).slice(2, 7));
  const L = useMemo(() => layout(members.length), [members.length]);
  // seats in order around the horseshoe: the government takes the right (small u), the opposition the
  // left (large u), the crossbench the far curve between them; each side's parties sit together
  const placed = useMemo(() => {
    const byU = L.slots.map((s, i) => ({ s, i })).sort((a, b) => a.s.u - b.s.u || a.s.row - b.s.row);
    // Seated as the chamber reads left to right: the opposition's biggest party at the far left end, its
    // partners next to it; the government's biggest party at the far right end, its partners inside it;
    // the crossbench between, each party next to whichever side it is closest to in outlook.
    const size: Record<string, number> = {};
    for (const m of members) size[m.party] = (size[m.party] ?? 0) + 1;
    const bySize = (ms: ChamberMember[]) => [...ms].sort((a, b) => size[b.party] - size[a.party] || a.party.localeCompare(b.party));
    const gov = bySize(members.filter((m) => m.side === 'gov'));
    const opp = bySize(members.filter((m) => m.side === 'opp'));
    const lean = (p: string) => (leanOf ? leanOf(p) : 0);
    const mean = (ms: ChamberMember[]) => (ms.length ? ms.reduce((a, m) => a + lean(m.party), 0) / ms.length : 0);
    const gL = mean(gov);
    const oL = mean(opp);
    const span = gL - oL || 1;
    // 1 = right beside the government, 0 = right beside the opposition
    const t = (p: string) => (lean(p) - oL) / span;
    const cross = [...members.filter((m) => m.side === 'cross')].sort((a, b) => t(b.party) - t(a.party) || size[b.party] - size[a.party] || a.party.localeCompare(b.party));
    const out: { m: ChamberMember; s: Slot }[] = [];
    // each side's front bench takes its front row; the rest sit behind, party by party
    // each party keeps its own block of the benches (a wedge through every row, as on the diagram);
    // within the block its ministers or shadow ministers take the front row, the rest sit behind
    const seatSide = (ms: ChamberMember[], slots: Slot[]) => {
      let i = 0;
      while (i < ms.length) {
        let j = i;
        while (j < ms.length && ms[j].party === ms[i].party) j++;
        const block = slots.slice(i, j).sort((a, b) => a.row - b.row || a.u - b.u);
        const people = [...ms.slice(i, j).filter((m) => m.front), ...ms.slice(i, j).filter((m) => !m.front)];
        people.forEach((m, k) => out.push({ m, s: block[k] }));
        i = j;
      }
    };
    seatSide(gov, byU.slice(0, gov.length).map((x) => x.s));
    seatSide(opp, byU.slice(byU.length - opp.length).map((x) => x.s).reverse());
    cross.forEach((m, k) => out.push({ m, s: byU[gov.length + k].s }));
    return out;
  }, [L, members, leanOf]);
  const P = (x: number, y: number) => project(x, y, L.depth);
  const outer = L.rows[L.rows.length - 1].r + 30;
  // the room: floor, back wall with tall windows, side walls running towards the viewer
  const fl = [P(-outer - 40, 0), P(outer + 40, 0), P(outer + 40, L.depth), P(-outer - 40, L.depth)];
  const benchTint = upper ? '#c98f8f' : '#7fae8f';
  const drawOrder = [...placed].sort((a, b) => a.s.y - b.s.y);
  // the benches: a desk line along each row, drawn behind the seats
  const rowPath = (r: number, off: number) => {
    const pts: string[] = [];
    const steps = 40;
    const st = L.straight;
    const y0 = L.y0;
    const ro = r + off;
    for (let i = 0; i <= 10; i++) {
      const p = P(ro, y0 + st - (st * i) / 10);
      pts.push(`${p.sx},${p.sy}`);
    }
    for (let i = 0; i <= steps; i++) {
      const a = (Math.PI * i) / steps;
      const p = P(Math.cos(a) * ro, y0 - Math.sin(a) * ro * 0.7);
      pts.push(`${p.sx},${p.sy}`);
    }
    for (let i = 0; i <= 10; i++) {
      const p = P(-ro, y0 + (st * i) / 10);
      pts.push(`${p.sx},${p.sy}`);
    }
    return `M${pts.join(' L')}`;
  };
  const govN = members.filter((m) => m.side === 'gov').length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`chamber ${upper ? 'upper' : ''}`} role="img" aria-label="The chamber, seat by seat" key={nonce}>
      <defs>
        <linearGradient id={`chf${nonce}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={upper ? '#d9b3ae' : '#b9d3c2'} />
          <stop offset="1" stopColor={upper ? '#eed8d4' : '#dcebe1'} />
        </linearGradient>
        <pattern id={`chp${nonce}`} width="34" height="34" patternUnits="userSpaceOnUse">
          <rect width="34" height="34" fill="#efe6d8" />
          <rect x="1" y="1" width="32" height="32" fill="none" stroke="#d8c8b0" strokeWidth="1" />
        </pattern>
        <linearGradient id={`chw${nonce}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d9e0de" />
          <stop offset="1" stopColor="#eef2f1" />
        </linearGradient>
      </defs>
      <g className="ch-arch">
        {/* back wall */}
        <rect x={fl[0].sx - 30} y={14} width={fl[1].sx - fl[0].sx + 60} height={fl[0].sy - 14} fill={`url(#chw${nonce})`} stroke="#b9c2c0" />
        {Array.from({ length: 9 }, (_, i) => {
          const x = fl[0].sx + ((fl[1].sx - fl[0].sx) * (i + 0.5)) / 9;
          return (
            <g key={i}>
              <rect x={x - 13} y={24} width={26} height={fl[0].sy - 40} rx={2} fill="#f6f9f8" stroke="#b9c2c0" />
              <path d={`M${x},26 V${fl[0].sy - 16} M${x - 12},${(24 + fl[0].sy - 16) / 2} H${x + 12}`} stroke="#c9d1cf" />
            </g>
          );
        })}
        {/* timber panelling along the foot of the back wall, and the crest above the centre */}
        <rect x={fl[0].sx - 30} y={fl[0].sy - 30} width={fl[1].sx - fl[0].sx + 60} height={30} fill={`url(#chp${nonce})`} stroke="#c9b597" />
        <g transform={`translate(${CX} 34)`}>
          <circle r="11" fill="#e9dcc3" stroke="#b9a27a" strokeWidth="1.2" />
          <path d="M-5,-5 H5 V2 Q0,8 -5,2 Z" fill="#c9a85e" stroke="#8f7440" strokeWidth="0.8" />
        </g>
        {/* side walls */}
        <path d={`M${fl[0].sx - 30},14 L${fl[0].sx - 30},${fl[0].sy} L${fl[3].sx - 50},${fl[3].sy} L${fl[3].sx - 50},${H}  L0,${H} L0,0 Z`} fill="#dfe6e4" stroke="#b9c2c0" />
        <path d={`M${fl[1].sx + 30},14 L${fl[1].sx + 30},${fl[1].sy} L${fl[2].sx + 50},${fl[2].sy} L${fl[2].sx + 50},${H} L${W},${H} L${W},0 Z`} fill="#dfe6e4" stroke="#b9c2c0" />
        {[0.15, 0.45, 0.8].map((t) => {
          const l = { x: fl[0].sx - 30 + (fl[3].sx - 50 - (fl[0].sx - 30)) * t, y: fl[0].sy + (fl[3].sy - fl[0].sy) * t };
          const r = { x: fl[1].sx + 30 + (fl[2].sx + 50 - (fl[1].sx + 30)) * t, y: fl[1].sy + (fl[2].sy - fl[1].sy) * t };
          const h = 70 + t * 120;
          return (
            <g key={t} fill="#f3f6f5" stroke="#bcc5c3">
              <rect x={l.x - 18 - t * 10} y={l.y - h} width={12 + t * 10} height={h - 6} rx={2} />
              <rect x={r.x + 6} y={r.y - h} width={12 + t * 10} height={h - 6} rx={2} />
            </g>
          );
        })}
        {/* floor */}
        <path d={`M${fl[0].sx},${fl[0].sy} L${fl[1].sx},${fl[1].sy} L${fl[2].sx + 50},${fl[2].sy} L${fl[3].sx - 50},${fl[3].sy} Z`} fill={`url(#chf${nonce})`} />
        {/* the table between the benches, and the Speaker's (President's) chair at the open end, facing the curve */}
        {(() => {
          const tb = P(0, L.y0 + L.straight * 0.55);
          const sp = P(0, L.depth - 22);
          const c = upper ? '#b86a6a' : '#5f9e76';
          return (
            <g>
              <rect x={tb.sx - 28 * tb.f} y={tb.sy - 10} width={56 * tb.f} height={44 * tb.f} rx={3} fill="#d9dfdd" stroke="#a9b3b0" />
              <g transform={`translate(${sp.sx} ${sp.sy})`}>
                <rect x={-26} y={-16} width={52} height={20} rx={4} fill="#d3d9d7" stroke="#9aa3a0" />
                <path d="M-14,4 V-40 Q0,-50 14,-40 V4 Z" fill={c} stroke="#5b6b65" strokeWidth={1.2} />
                <rect x={-16} y={-2} width={32} height={10} rx={3} fill={c} stroke="#5b6b65" strokeWidth={1.2} />
                {speaker && (
                  // the Speaker in the chair
                  <g style={{ cursor: 'pointer' }} onMouseEnter={() => onHover(speaker.id)} onMouseLeave={() => onHover(null)} onClick={() => onClick(speaker.id)}>
                    <title>{speaker.label}</title>
                    <path d="M-9,-6 C-9,-22 9,-22 9,-6 L9,2 L-9,2 Z" fill={speaker.color} stroke={hover === speaker.id ? '#17201c' : '#fff'} strokeWidth={1.2} />
                    <circle cy={-27} r={6.5} fill="#e9c9a8" stroke={hover === speaker.id ? '#17201c' : '#fff'} strokeWidth={1} />
                  </g>
                )}
                <text y={22} textAnchor="middle" fontSize={10} fill="#5b6b65" fontWeight={700} letterSpacing="0.08em">{upper ? 'PRESIDENT' : 'SPEAKER'}</text>
              </g>
            </g>
          );
        })()}
        {L.rows.map((row, i) => (
          <path key={i} d={rowPath(row.r, 9)} fill="none" stroke={upper ? "#b98f8a" : "#93b59f"} strokeWidth={7 + i * 0.6} strokeLinejoin="round" strokeLinecap="round" opacity={0.9} />
        ))}
      </g>
      <g className="ch-seats">
        {drawOrder.map(({ s }, i) => {
          const p = P(s.x, s.y);
          return <Chair key={'c' + i} x={p.sx} y={p.sy} f={p.f} tint={benchTint} />;
        })}
      </g>
      <g className="ch-members">
        {drawOrder.map(({ m, s }) => {
          const p = P(s.x, s.y);
          // members come in government first, then opposition, then crossbench
          const order = m.side === 'gov' ? 0 : m.side === 'opp' ? 1 : 2;
          const k = placed.filter((x) => x.m.side === m.side).indexOf(placed.find((x) => x.m === m)!);
          const delay = 0.9 + order * 0.55 + k * Math.min(0.025, 1.1 / Math.max(1, members.length));
          return (
            <g
              key={m.id}
              className={`ch-m ${hover === m.id ? 'hov' : ''}`}
              style={{ animationDelay: `${delay.toFixed(2)}s`, cursor: 'pointer' }}
              onMouseEnter={() => onHover(m.id)}
              onMouseLeave={() => onHover(null)}
              onClick={() => onClick(m.id)}
            >
              <title>{m.label}</title>
              <g opacity={m.dim ? 0.12 : 1} style={{ transition: 'opacity 0.15s' }}>
                <Figure x={p.sx} y={p.sy - 2 * p.f} f={p.f} color={m.color} player={m.player} vacant={m.vacant} facing={s.facing} />
              </g>
            </g>
          );
        })}
      </g>
      <text x={W - 14} y={H - 10} textAnchor="end" fontSize="11" fill="#6b7a73" className="ch-cap">
        {members.length + (speaker ? 1 : 0)} seats{speaker ? ` (including the ${upper ? 'President' : 'Speaker'})` : ''}
      </text>
    </svg>
  );
}
