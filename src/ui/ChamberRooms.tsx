// The chambers of other parliaments, each drawn as its real room and seen from the public gallery:
//  - the United States House of Representatives (and the state Houses and Assemblies): curved rows of
//    leather benches fanning out from the Speaker's rostrum on a blue carpet, a centre aisle, the two
//    party tables, the flag behind the rostrum; Democrats on the left as you look at the rostrum,
//    Republicans on the right
//  - the United States Senate (and the state Senates): a hundred mahogany desks in curved rows around
//    the rostrum, the blue carpet with its stars, the blue wall panels; Democrats left, Republicans right
//  - the Canadian House of Commons: two sides of green chairs and desks facing each other across the
//    aisle, the Speaker's canopied chair at the far end, the Table and the Mace between the front
//    benches, stone walls and stained glass; the government on the Speaker's right (your left)
//  - the provincial legislatures: the same facing benches in a cream and mahogany room with the
//    Canadian and provincial flags behind the Speaker (Québec's National Assembly in blue)
// The room comes up first, then the chairs, then the members take their seats party by party.
import { useMemo, useState } from 'react';
import type { ChamberMember } from './Chamber';

export type RoomKind = 'usHouse' | 'usSenate' | 'commons' | 'storting' | 'riksdag' | 'folketing' | 'eduskunta' | 'rodthsaphea';
const NORDIC_ROOMS = ['storting', 'riksdag', 'folketing', 'eduskunta', 'rodthsaphea'];
export interface RoomTheme {
  carpet: string;
  carpet2: string;
  wall: string;
  wall2: string;
  wood: string;
  chair: string;
  desk: string;
  accent: string;
  /** what hangs behind the chair: the US flag and the Senate's, or the Canadian and a provincial flag */
  flags: 'us' | 'usSenate' | 'ca' | 'prov' | 'qc' | 'no' | 'se' | 'dk' | 'fi' | 'kh';
  /** the provincial chamber's cream and columns rather than the Commons' stone and stained glass */
  classical?: boolean;
  chairLabel: string;
}

export const THEMES: Record<string, RoomTheme> = {
  usHouse: { carpet: '#1f3f8c', carpet2: '#2d55aa', wall: '#efe5d2', wall2: '#6b4226', wood: '#7a4524', chair: '#8a3a26', desk: '#6a3a1f', accent: '#c9a54a', flags: 'us', chairLabel: 'SPEAKER' },
  usSenate: { carpet: '#22418f', carpet2: '#3a5fb3', wall: '#efe7d8', wall2: '#2c4b8e', wood: '#6a3a1f', chair: '#7b3424', desk: '#8a4a26', accent: '#c9a54a', flags: 'usSenate', chairLabel: 'PRESIDING OFFICER' },
  commons: { carpet: '#2f5e44', carpet2: '#3a7254', wall: '#d9cfbb', wall2: '#5a4128', wood: '#5a3d24', chair: '#2e6b4b', desk: '#6b4a2e', accent: '#c9a54a', flags: 'ca', chairLabel: 'SPEAKER' },
  prov: { carpet: '#4b6b4f', carpet2: '#5d7d60', wall: '#f1ead8', wall2: '#6d2228', wood: '#5b2a20', chair: '#2f5a44', desk: '#6a2a22', accent: '#c9a54a', flags: 'prov', classical: true, chairLabel: 'SPEAKER' },
  // the Storting: red carpet and chairs, light wood desks in a horseshoe, Wergeland's Eidsvoll 1814 behind the President
  storting: { carpet: '#9e1b20', carpet2: '#b5292c', wall: '#efe3c8', wall2: '#b08a4a', wood: '#c9a26a', chair: '#8e1c22', desk: '#d4b27c', accent: '#d8b04a', flags: 'no', chairLabel: 'PRESIDENT' },
  // the Riksdag: blue chairs and pale birch in a wide hemicycle, the grey-blue tapestry behind the Speaker
  riksdag: { carpet: '#7d8fa6', carpet2: '#8fa1b8', wall: '#e9e4da', wall2: '#cdb48a', wood: '#dcc193', chair: '#2a5ea6', desk: '#e2c999', accent: '#c9a54a', flags: 'se', chairLabel: 'TALMAN' },
  // the Folketing: dark carved wood, green leather chairs in a semicircle, the Speaker under the flag
  folketing: { carpet: '#5b2026', carpet2: '#6e2a30', wall: '#d8ccb4', wall2: '#3f2818', wood: '#4a2e1c', chair: '#2f6b46', desk: '#5a3822', accent: '#c9a54a', flags: 'dk', chairLabel: 'FORMAND' },
  // the Eduskunta's Session Hall: a round hall in pale grey-blue with dark wooden desks, the gallery above
  // and Wäinö Aaltonen's five gilded statues in their niches behind the Speaker
  eduskunta: { carpet: '#6f8193', carpet2: '#7f91a3', wall: '#e4ddd0', wall2: '#b9ad98', wood: '#6b4a32', chair: '#3c5a78', desk: '#7a5638', accent: '#c9a54a', flags: 'fi', chairLabel: 'PUHEMIES' },
  // Cambodia's National Assembly: a red-carpeted hemicycle of dark carved desks under a gilded Khmer backdrop
  rodthsaphea: { carpet: '#8f1d22', carpet2: '#a8282c', wall: '#f0dfb4', wall2: '#b8862b', wood: '#5a3018', chair: '#7a1c1f', desk: '#6a3a1c', accent: '#e0b84a', flags: 'kh', chairLabel: 'PRESIDENT' },
  qc: { carpet: '#2f4f86', carpet2: '#3d63a3', wall: '#e9e2cf', wall2: '#2f4f86', wood: '#5b3a24', chair: '#2c5aa0', desk: '#6a4227', accent: '#d4b25a', flags: 'qc', classical: true, chairLabel: 'PRÉSIDENT' },
};

type Facing = 'left' | 'right' | 'front' | 'back';
interface Seat {
  x: number;
  y: number;
  row: number;
  /** left to right across the room, for seating parties in order */
  k: number;
  facing: Facing;
  /** the Westminster sides: G government (your left), O opposition */
  side?: 'G' | 'O';
}

const W = 900;
const H = 480;
const CX = W / 2;

export function tone(hex: string, k: number) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k));
  return `#${ch.map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, '0')).join('')}`;
}

/** A member in their seat: from behind (facing the rostrum), from the front, or in profile across the aisle. */
function Person({ x, y, s, color, player, vacant, facing }: { x: number; y: number; s: number; color: string; player?: boolean; vacant?: boolean; facing: Facing }) {
  if (vacant) return <circle cx={x} cy={y - 10 * s} r={4 * s} fill="none" stroke="#c9d1cf" strokeDasharray="2 2" strokeWidth={1.2} />;
  const edge = tone(color, -0.42);
  const lit = tone(color, 0.35);
  const ring = player ? (
    <g>
      <circle cx="0" cy="-19" r="7.4" fill="none" stroke="#e5b62b" strokeWidth={2.6} />
      <path d="M0,-30 L-3.5,-35 H3.5 Z" fill="#e5b62b" />
    </g>
  ) : null;
  if (facing === 'back')
    // seen from behind, facing the rostrum: shoulders, the back of the head and its hair
    return (
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <path d="M-6.5,-4 C-6.5,-14 6.5,-14 6.5,-4 L6.5,3 L-6.5,3 Z" fill={color} stroke={edge} strokeWidth={0.9} />
        <path d="M-4.6,-5 C-4.6,-10.5 -1.6,-12 0.6,-12" fill="none" stroke={lit} strokeWidth={1.3} strokeLinecap="round" opacity={0.7} />
        <circle cx="0" cy="-18.5" r="4.8" fill="#d9b48f" stroke={tone('#d9b48f', -0.4)} strokeWidth={0.8} />
        <path d="M-4.8,-18.5 C-4.8,-24.5 4.8,-24.5 4.8,-18.5 C3,-16.5 -3,-16.5 -4.8,-18.5 Z" fill="#4a3426" />
        {ring}
      </g>
    );
  if (facing === 'front')
    return (
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <path d="M-6,-5 C-6,-15 6,-15 6,-5 L6,3 L-6,3 Z" fill={color} stroke={edge} strokeWidth={0.9} />
        <circle cx="0" cy="-19" r="4.8" fill="#e2c09d" stroke={tone('#e2c09d', -0.4)} strokeWidth={0.8} />
        <path d="M-4.8,-20 C-4.6,-25 4.6,-25 4.8,-20 C3,-22 -3,-22 -4.8,-20 Z" fill="#4a3426" />
        {ring}
      </g>
    );
  const flip = facing === 'left' ? -1 : 1;
  return (
    <g transform={`translate(${x} ${y}) scale(${s * flip} ${s})`}>
      <path d="M-5,-6 C-5,-15 4,-15 4,-6 L4,2 L-5,2 Z" fill={color} stroke={edge} strokeWidth={0.9} />
      <path d="M-4,1 L8,1 L8,5.5 L-4,5.5 Z" fill={tone(color, -0.12)} stroke={edge} strokeWidth={0.9} />
      <path d="M1,-9 L7,-4 L5.8,-2.6 L0,-7 Z" fill={tone(color, -0.08)} stroke={edge} strokeWidth={0.7} />
      <circle cx="0" cy="-19" r="4.6" fill="#e2c09d" stroke={tone('#e2c09d', -0.4)} strokeWidth={0.8} />
      <path d="M-4.6,-19 C-4.6,-24.5 4.4,-24.5 4.4,-20.5 C2,-22 -1,-21 -2.4,-17 Z" fill="#4a3426" />
      {ring && <g transform={`scale(${flip} 1)`}>{ring}</g>}
    </g>
  );
}

/** A leather chair, from behind or in profile. */
function Seatback({ x, y, s, tint, facing }: { x: number; y: number; s: number; tint: string; facing: Facing }) {
  const dark = tone(tint, -0.35);
  if (facing === 'left' || facing === 'right') {
    const flip = facing === 'left' ? -1 : 1;
    return (
      <g transform={`translate(${x} ${y}) scale(${s * flip} ${s})`}>
        <rect x="-9" y="-15" width="5" height="17" rx="2" fill={tint} stroke={dark} strokeWidth={0.7} />
        <rect x="-8" y="0" width="14" height="5" rx="2" fill={tone(tint, -0.1)} stroke={dark} strokeWidth={0.7} />
        <rect x="-5" y="5" width="3" height="6" fill={tone(tint, -0.4)} />
      </g>
    );
  }
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-7.5" y="-13" width="15" height="15" rx="3.5" fill={tint} stroke={dark} strokeWidth={0.7} />
      <path d="M-5,-10.5 H4.5" stroke="#fff" strokeOpacity={0.25} strokeWidth={1.1} strokeLinecap="round" />
      <rect x="-6" y="2" width="12" height="5" fill={tone(tint, -0.3)} />
    </g>
  );
}

/** Rows fanning out from the rostrum (the US House and Senate). Angles in degrees: 90 is the centre aisle. */
function fan(n: number, kind: RoomKind) {
  const senate = kind === 'usSenate';
  const nordic = NORDIC_ROOMS.includes(kind);
  const pitch = senate ? (n > 80 ? 30 : 36) : n > 300 ? 15.5 : n > 150 ? 18 : n > 80 ? 21 : 26;
  const r0 = senate ? 120 : 112;
  const dr = senate ? 42 : n > 300 ? 21 : 26;
  const a0 = kind === 'riksdag' ? 8 : 16;
  const a1 = kind === 'riksdag' ? 172 : 164;
  // the centre aisle, and in the House two side aisles (the Nordic chambers: the aisles between the sections)
  const aisles = senate || kind === 'folketing' ? [90] : kind === 'riksdag' || kind === 'eduskunta' ? [90, 46, 134] : kind === 'storting' ? [90, 50, 130] : [90, 52, 128];
  const gapW = senate ? 34 : 22;
  const rows: { r: number; spans: [number, number][]; cap: number }[] = [];
  let cap = 0;
  for (let i = 0; cap < n && i < 30; i++) {
    const r = r0 + i * dr;
    const g = ((gapW / r) * 180) / Math.PI / 2;
    const cuts = [...aisles].sort((a, b) => a - b);
    const spans: [number, number][] = [];
    let from = a0;
    for (const c of cuts) {
      spans.push([from, c - g]);
      from = c + g;
    }
    spans.push([from, a1]);
    const c = spans.reduce((a, [p, q]) => a + Math.max(0, Math.floor((((q - p) * Math.PI) / 180) * r / pitch)), 0);
    rows.push({ r, spans, cap: c });
    cap += c;
  }
  const scale = n / cap;
  const seats: Seat[] = [];
  const cy = 44;
  rows.forEach((row, ri) => {
    let want = Math.round(row.cap * scale);
    if (ri === rows.length - 1) want = n - seats.length;
    want = Math.min(want, row.cap, n - seats.length);
    // spread the row's seats over its spans in proportion to their length
    const lens = row.spans.map(([p, q]) => Math.max(0, q - p));
    const tot = lens.reduce((a, b) => a + b, 0) || 1;
    const per = lens.map((l) => Math.floor((l / tot) * want));
    for (let i = 0; per.reduce((a, b) => a + b, 0) < want; i = (i + 1) % per.length) per[i]++;
    row.spans.forEach(([p, q], si) => {
      for (let j = 0; j < per[si]; j++) {
        const a = ((p + ((j + 0.5) * (q - p)) / per[si]) * Math.PI) / 180;
        const x = -Math.cos(a) * row.r;
        const y = cy + Math.sin(a) * row.r;
        seats.push({ x, y, row: ri, k: x, facing: 'back' });
      }
    });
  });
  const rMax = rows[rows.length - 1].r;
  return { seats, rows, cy, depth: cy + rMax + 60, halfW: rMax + 40, a0, a1, gapW };
}

/** Two sides facing each other across the aisle, the Speaker at the far end (Westminster). */
function benches(nG: number, nO: number) {
  const side = Math.max(nG, nO);
  const rowsN = side > 120 ? 6 : side > 60 ? 5 : side > 30 ? 4 : side > 14 ? 3 : 2;
  const cols = Math.ceil(Math.max(nG, nO) / rowsN);
  const pitch = 24;
  const dr = 30;
  const aisle = 62 + Math.min(40, cols);
  const y0 = 150;
  const seats: Seat[] = [];
  for (const s of ['G', 'O'] as const) {
    for (let r = 0; r < rowsN; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (s === 'G' ? -1 : 1) * (aisle + r * dr);
        const y = y0 + c * pitch;
        // the front bench is row 0; along a row, the seats nearest the Speaker and the Table first
        seats.push({ x, y, row: r, k: c, facing: s === 'G' ? 'right' : 'left', side: s });
      }
    }
  }
  return { seats, rowsN, cols, pitch, dr, aisle, y0, depth: y0 + cols * pitch + 70, halfW: aisle + rowsN * dr + 40 };
}

export function ChamberRoom({ kind, theme, members, caption, onHover, onClick, hover, speaker, leanOf }: { kind: RoomKind; theme: RoomTheme; members: ChamberMember[]; leanOf?: (party: string) => number; caption?: string; hover?: string | null; onHover: (id: string | null) => void; onClick: (id: string) => void; speaker?: { id: string; color: string; label: string } }) {
  const [nonce] = useState(() => Math.random().toString(36).slice(2, 7));
  const westminster = kind === 'commons';
  const gov = members.filter((m) => m.side === 'gov');
  const rest = members.filter((m) => m.side !== 'gov');
  const nordic = NORDIC_ROOMS.includes(kind);
  const L = useMemo(() => (westminster ? benches(gov.length, rest.length) : fan(members.length, kind)), [westminster, kind, members.length, gov.length, rest.length]) as ReturnType<typeof fan> & ReturnType<typeof benches>;
  const lean = (p: string) => (leanOf ? leanOf(p) : 0);
  const size: Record<string, number> = {};
  for (const m of members) size[m.party] = (size[m.party] ?? 0) + 1;
  const placed = useMemo(() => {
    const out: { m: ChamberMember; s: Seat }[] = [];
    // within a party's block its leaders and front bench take the front row
    const fill = (ms: ChamberMember[], slots: Seat[]) => {
      let i = 0;
      while (i < ms.length) {
        let j = i;
        while (j < ms.length && ms[j].party === ms[i].party) j++;
        const block = slots.slice(i, j).sort((a, b) => a.row - b.row || a.k - b.k);
        const people = [...ms.slice(i, j).filter((m) => m.mark), ...ms.slice(i, j).filter((m) => m.front && !m.mark), ...ms.slice(i, j).filter((m) => !m.front && !m.mark)];
        people.forEach((m, n) => out.push({ m, s: block[n] }));
        i = j;
      }
    };
    if (westminster) {
      // the government on the Speaker's right; the Official Opposition opposite, the other parties
      // and independents further down the opposition side
      const g2 = [...gov].sort((a, b) => size[b.party] - size[a.party] || a.party.localeCompare(b.party));
      const o2 = [...rest].sort((a, b) => Number(a.side !== 'opp') - Number(b.side !== 'opp') || size[b.party] - size[a.party] || a.party.localeCompare(b.party));
      // a party's block runs down the rows: column by column from the Speaker's end
      const col = (s: 'G' | 'O') => L.seats.filter((x) => x.side === s).sort((a, b) => a.k - b.k || a.row - b.row);
      fill(g2, col('G'));
      fill(o2, col('O'));
    } else {
      // left to right by outlook: Democrats on the left as you face the rostrum
      const order = [...members].sort((a, b) => lean(a.party) - lean(b.party) || size[b.party] - size[a.party] || a.party.localeCompare(b.party));
      const ang = (q: Seat) => Math.atan2(q.y - 44, -q.x);
      const slots = [...L.seats].sort((a, b) => ang(a) - ang(b));
      fill(order, slots);
    }
    return out;
  }, [L, members, leanOf]);
  // the camera: from the public gallery at the near end, looking at the rostrum or the Speaker's chair
  // scaled so the benches fill the floor: the widest seat, at its depth, reaches near the walls
  const sc = useMemo(() => {
    let m = 1;
    for (const q of L.seats) m = Math.max(m, Math.abs(q.x) * (0.55 + 0.5 * Math.min(1, q.y / L.depth)) + 30);
    return Math.min(1.35, (W / 2 - 20) / m);
  }, [L]);
  const P = (x: number, y: number) => {
    const t = Math.max(0, Math.min(1.08, y / L.depth));
    const f = 0.55 + 0.5 * t;
    return { sx: CX + x * f * sc, sy: 150 + t * 300, f, s: (1.05 * f + 0.12) * Math.min(1, sc * 1.25) };
  };
  const T = theme;
  const back = P(0, 0);
  const near = P(0, L.depth);
  const wl = CX - L.halfW * 0.55 * sc - 60;
  const wr = CX + L.halfW * 0.55 * sc + 60;
  const floor = `M${wl},${back.sy} L${wr},${back.sy} L${W + 40},${near.sy + 40} L${-40},${near.sy + 40} Z`;
  const drawOrder = [...placed].sort((a, b) => a.s.y - b.s.y);
  const arc = (r: number, p: number, q: number, cy: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = ((p + ((q - p) * i) / 24) * Math.PI) / 180;
      const pt = P(-Math.cos(a) * r, cy + Math.sin(a) * r);
      pts.push(`${pt.sx.toFixed(1)},${pt.sy.toFixed(1)}`);
    }
    return `M${pts.join(' L')}`;
  };
  const sp = westminster ? P(0, 70) : P(0, 18);
  const id = (k: string) => `${k}${nonce}`;
  const flagUS = (x: number, y: number, w: number) => (
    <g transform={`translate(${x} ${y})`}>
      {Array.from({ length: 13 }, (_, i) => (
        <rect key={i} y={(i * w * 0.53) / 13} width={w} height={(w * 0.53) / 13 + 0.2} fill={i % 2 ? '#fff' : '#b22234'} />
      ))}
      <rect width={w * 0.4} height={(w * 0.53 * 7) / 13} fill="#3c3b6e" />
    </g>
  );
  const flagCA = (x: number, y: number, w: number) => (
    <g transform={`translate(${x} ${y})`}>
      <rect width={w} height={w / 2} fill="#fff" stroke="#b9b0a0" strokeWidth={0.5} />
      <rect width={w / 4} height={w / 2} fill="#d52b1e" />
      <rect x={(w * 3) / 4} width={w / 4} height={w / 2} fill="#d52b1e" />
      <path d={`M${w / 2},${w * 0.08} l${w * 0.07},${w * 0.14} l${w * 0.06},-${w * 0.03} l-${w * 0.03},${w * 0.13} l${w * 0.05},${w * 0.03} l-${w * 0.15},${w * 0.07} v${w * 0.06} h-${w * 0.02} v-${w * 0.06} l-${w * 0.15},-${w * 0.07} l${w * 0.05},-${w * 0.03} l-${w * 0.03},-${w * 0.13} l${w * 0.06},${w * 0.03} z`} fill="#d52b1e" />
    </g>
  );
  const flagQC = (x: number, y: number, w: number) => (
    <g transform={`translate(${x} ${y})`}>
      <rect width={w} height={w * 0.66} fill="#003da5" />
      <rect x={w * 0.43} width={w * 0.14} height={w * 0.66} fill="#fff" />
      <rect y={w * 0.26} width={w} height={w * 0.14} fill="#fff" />
    </g>
  );
  const banner = (x: number, y: number, w: number, c: string) => (
    <g transform={`translate(${x} ${y})`}>
      <rect width={w} height={w * 1.6} fill={c} />
      <path d={`M0,${w * 1.6} L${w / 2},${w * 1.9} L${w},${w * 1.6} Z`} fill={c} />
      <circle cx={w / 2} cy={w * 0.7} r={w * 0.22} fill={T.accent} />
    </g>
  );
  // ------------------------------------------------------------------ the room
  const room = (
    <g className="ch-arch">
      <defs>
        <linearGradient id={id('wl')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={tone(T.wall, -0.06)} />
          <stop offset="1" stopColor={T.wall} />
        </linearGradient>
        <linearGradient id={id('fl')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={tone(T.carpet, -0.25)} />
          <stop offset="1" stopColor={T.carpet} />
        </linearGradient>
        <pattern id={id('cp')} width="22" height="22" patternUnits="userSpaceOnUse">
          <rect width="22" height="22" fill="transparent" />
          {kind === 'usSenate' ? <path d="M11,6 l1.4,3 3.2,.3 -2.4,2.1 .7,3.1 -2.9,-1.7 -2.9,1.7 .7,-3.1 -2.4,-2.1 3.2,-.3z" fill={T.accent} opacity={0.32} /> : <circle cx="11" cy="11" r="1.6" fill={T.accent} opacity={kind === 'usHouse' ? 0.35 : 0.15} />}
        </pattern>
      </defs>
      {/* the far wall: the gallery above, panelling below */}
      <rect x={0} y={0} width={W} height={back.sy} fill={`url(#${id('wl')})`} />
      {nordic ? (
        <g>
          {/* the public gallery along the top */}
          <rect x={0} y={14} width={W} height={36} fill={tone(T.wall, -0.14)} />
          {Array.from({ length: 34 }, (_, i) => (
            <rect key={i} x={6 + i * 26.4} y={22} width={20} height={12} rx={3} fill={tone(T.wall2, -0.25)} opacity={0.5} />
          ))}
          {T.flags === 'no' ? (
            // the gilt frame of Oscar Wergeland's Eidsvoll 1814 above the President's rostrum
            <g>
              <rect x={CX - 170} y={56} width={340} height={back.sy - 104} fill="#6d5a3c" stroke="#d8b04a" strokeWidth={6} />
              <rect x={CX - 160} y={66} width={320} height={back.sy - 124} fill="#8a7756" />
              {Array.from({ length: 22 }, (_, i) => (
                <circle key={i} cx={CX - 148 + i * 14} cy={back.sy - 82 - (i % 3) * 6} r={5} fill={['#2b2b2b', '#7b2a22', '#3d4a5c'][i % 3]} opacity={0.75} />
              ))}
              {[-300, -240, 240, 300].map((dx) => (
                <rect key={dx} x={CX + dx - 16} y={60} width={32} height={back.sy - 104} fill={tone(T.wall, -0.06)} stroke={T.wall2} strokeWidth={2} />
              ))}
            </g>
          ) : T.flags === 'se' ? (
            // the grey-blue tapestry, Memory of a Landscape, behind the Speaker; pale birch panels
            <g>
              {Array.from({ length: 12 }, (_, i) => (
                <rect key={i} x={i * 75} y={52} width={73} height={back.sy - 52} fill={i % 2 ? tone(T.wall2, 0.25) : tone(T.wall2, 0.32)} />
              ))}
              <rect x={CX - 210} y={56} width={420} height={back.sy - 96} fill="#8796a6" />
              {Array.from({ length: 9 }, (_, i) => (
                <path key={i} d={`M${CX - 210},${80 + i * 12} Q${CX - 60},${66 + i * 13} ${CX + 40},${84 + i * 11} T${CX + 210},${76 + i * 12}`} fill="none" stroke={i % 2 ? '#a9b6c3' : '#6f7f90'} strokeWidth={4} opacity={0.75} />
              ))}
            </g>
          ) : T.flags === 'fi' ? (
            // pale stone walls with five niches: Aaltonen's gilded figures (Work and the Future) behind the Speaker
            <g>
              <rect x={0} y={50} width={W} height={back.sy - 50} fill={tone(T.wall, -0.03)} />
              {[-2, -1, 0, 1, 2].map((i) => (
                <g key={i}>
                  <path d={`M${CX + i * 84 - 24},${back.sy - 34} V${82} Q${CX + i * 84},${58} ${CX + i * 84 + 24},${82} V${back.sy - 34} Z`} fill={tone(T.wall2, -0.18)} />
                  <ellipse cx={CX + i * 84} cy={96} rx={7} ry={8} fill="#d8b04a" />
                  <path d={`M${CX + i * 84 - 9},${back.sy - 36} L${CX + i * 84 - 7},${106} H${CX + i * 84 + 7} L${CX + i * 84 + 9},${back.sy - 36} Z`} fill="#c9a54a" />
                </g>
              ))}
              {Array.from({ length: 8 }, (_, i) => (
                <rect key={i} x={i < 4 ? 20 + i * 62 : W - 20 - (i - 3) * 62} y={60} width={44} height={back.sy - 96} fill={tone(T.wall, 0.04)} stroke={T.wall2} strokeWidth={1.5} />
              ))}
            </g>
          ) : T.flags === 'kh' ? (
            // a gilded Khmer backdrop: tiered roof gables (kbach) over the royal arms, red drapes to each side
            <g>
              <rect x={0} y={50} width={W} height={back.sy - 50} fill={T.wall} />
              {Array.from({ length: 14 }, (_, i) => (
                <rect key={i} x={i * 64 + 6} y={56} width={52} height={back.sy - 88} fill={tone(T.wall2, 0.3)} stroke={T.accent} strokeWidth={1} opacity={0.7} />
              ))}
              <rect x={CX - 150} y={52} width={300} height={back.sy - 82} fill="#7a1c1f" stroke={T.accent} strokeWidth={4} />
              {[0, 1, 2].map((i) => (
                <path key={i} d={`M${CX - 120 + i * 26},${back.sy - 40 - i * 26} L${CX},${70 + i * 4 - (2 - i) * 2} L${CX + 120 - i * 26},${back.sy - 40 - i * 26} Z`} fill={i % 2 ? '#c9982e' : '#e0b84a'} stroke="#8a6414" strokeWidth={1.5} />
              ))}
              <circle cx={CX} cy={back.sy - 62} r={15} fill="#7a1c1f" stroke="#f3d98a" strokeWidth={3} />
            </g>
          ) : (
            // dark carved panelling with gilt lines, the gallery's balustrade above
            <g>
              <rect x={0} y={50} width={W} height={back.sy - 50} fill={T.wall2} />
              {Array.from({ length: 16 }, (_, i) => (
                <rect key={i} x={10 + i * 56} y={64} width={44} height={back.sy - 86} fill={tone(T.wall2, 0.08)} stroke={T.accent} strokeWidth={0.8} opacity={0.9} />
              ))}
            </g>
          )}
          <rect x={0} y={back.sy - 30} width={W} height={30} fill={tone(T.wood, -0.25)} />
        </g>
      ) : T.flags === 'ca' && !T.classical ? (
        // the Commons: stone, tall pointed windows with stained glass, carved oak below
        <g>
          {Array.from({ length: 7 }, (_, i) => {
            const x = 70 + i * ((W - 140) / 6);
            return (
              <g key={i}>
                <path d={`M${x - 26},${back.sy - 46} V40 Q${x},4 ${x + 26},40 V${back.sy - 46} Z`} fill="#b9ae96" />
                <path d={`M${x - 20},${back.sy - 52} V44 Q${x},14 ${x + 20},44 V${back.sy - 52} Z`} fill="#6b8fb8" />
                <path d={`M${x},20 V${back.sy - 52} M${x - 20},70 H${x + 20} M${x - 20},100 H${x + 20}`} stroke="#c9a54a" strokeWidth={1.2} opacity={0.7} />
                <circle cx={x} cy={56} r={6} fill="#d9b94a" opacity={0.7} />
              </g>
            );
          })}
          <rect x={0} y={back.sy - 46} width={W} height={46} fill={T.wall2} />
          {Array.from({ length: 30 }, (_, i) => (
            <path key={i} d={`M${i * 31 + 4},${back.sy - 4} V${back.sy - 34} Q${i * 31 + 15.5},${back.sy - 46} ${i * 31 + 27},${back.sy - 34} V${back.sy - 4}`} fill="none" stroke={tone(T.wall2, 0.25)} strokeWidth={1} />
          ))}
        </g>
      ) : T.classical ? (
        // a provincial chamber: cream walls, white columns, the gallery, deep red panelling
        <g>
          <rect x={0} y={20} width={W} height={46} fill={tone(T.wall, -0.15)} />
          {Array.from({ length: 34 }, (_, i) => (
            <rect key={i} x={6 + i * 26.4} y={30} width={20} height={14} rx={3} fill={tone(T.wall2, -0.3)} opacity={0.55} />
          ))}
          <rect x={0} y={64} width={W} height={6} fill="#fff" opacity={0.8} />
          {Array.from({ length: 8 }, (_, i) => {
            const x = 40 + i * ((W - 80) / 7);
            return <rect key={i} x={x - 9} y={70} width={18} height={back.sy - 70} fill="#faf7ef" stroke="#d6cdb8" />;
          })}
          <rect x={0} y={back.sy - 38} width={W} height={38} fill={T.wall2} />
        </g>
      ) : (
        // the Capitol: the gallery around the walls, panels (blue in the Senate), dark wood below
        <g>
          <rect x={0} y={16} width={W} height={40} fill={tone(T.wall, -0.18)} />
          {Array.from({ length: 34 }, (_, i) => (
            <rect key={i} x={6 + i * 26.4} y={24} width={20} height={14} rx={3} fill="#8a6a4a" opacity={0.5} />
          ))}
          {Array.from({ length: 8 }, (_, i) => {
            const x = 34 + i * ((W - 68) / 7);
            return kind === 'usSenate' ? (
              <rect key={i} x={x - 26} y={66} width={52} height={back.sy - 112} fill={T.wall2} stroke={T.accent} strokeWidth={2} />
            ) : (
              <g key={i}>
                <rect x={x - 5} y={60} width={10} height={back.sy - 60} fill="#e9dfc9" stroke="#cbbd9f" />
                {i % 2 === 1 && <rect x={x + 18} y={72} width={44} height={back.sy - 130} fill="#3d4a5c" stroke="#c9a54a" />}
              </g>
            );
          })}
          <rect x={0} y={back.sy - 40} width={W} height={40} fill={T.wall2} />
        </g>
      )}
      {/* the floor and its carpet */}
      <path d={floor} fill={`url(#${id('fl')})`} />
      <path d={floor} fill={`url(#${id('cp')})`} />
      {!westminster && (
        // the centre aisle, running from the gallery to the rostrum
        <path d={`M${P(-14, 40).sx},${P(-14, 40).sy} L${P(14, 40).sx},${P(14, 40).sy} L${P(18, L.depth + 20).sx},${P(18, L.depth + 20).sy} L${P(-18, L.depth + 20).sx},${P(-18, L.depth + 20).sy} Z`} fill={T.carpet2} opacity={0.9} />
      )}
      {westminster && (
        // the floor between the front benches, and the Table with the Mace on it
        <g>
          <path d={`M${P(-L.aisle + 14, 100).sx},${P(-L.aisle + 14, 100).sy} L${P(L.aisle - 14, 100).sx},${P(L.aisle - 14, 100).sy} L${P(L.aisle - 14, L.depth).sx},${P(L.aisle - 14, L.depth).sy} L${P(-L.aisle + 14, L.depth).sx},${P(-L.aisle + 14, L.depth).sy} Z`} fill={T.carpet2} opacity={0.65} />
          {(() => {
            const a = P(-26, 110);
            const b = P(26, 110);
            const c = P(26, 110 + Math.min(220, L.cols * L.pitch * 0.35));
            const d = P(-26, 110 + Math.min(220, L.cols * L.pitch * 0.35));
            const m1 = P(0, 120);
            const m2 = P(0, 110 + Math.min(200, L.cols * L.pitch * 0.3));
            return (
              <g>
                <path d={`M${a.sx},${a.sy} L${b.sx},${b.sy} L${c.sx},${c.sy} L${d.sx},${d.sy} Z`} fill={T.desk} stroke={tone(T.desk, -0.4)} />
                <path d={`M${a.sx},${a.sy} L${b.sx},${b.sy} L${b.sx},${b.sy + 6} L${a.sx},${a.sy + 6} Z`} fill={tone(T.desk, -0.3)} />
                {/* the Mace, gilt, lying on the Table */}
                <line x1={m1.sx} y1={m1.sy} x2={m2.sx} y2={m2.sy} stroke="#e2c35a" strokeWidth={3.2 * m2.f} strokeLinecap="round" />
                <circle cx={m1.sx} cy={m1.sy} r={4.5 * m1.f} fill="#e2c35a" stroke="#a8862f" />
                {/* the Clerk and the Table officers */}
                {[-14, 14].map((dx) => {
                  const t = P(dx, 104);
                  return <rect key={dx} x={t.sx - 5 * t.f} y={t.sy - 14 * t.f} width={10 * t.f} height={13 * t.f} rx={2} fill="#222" />;
                })}
              </g>
            );
          })()}
        </g>
      )}
      {/* the rostrum, or the Speaker's chair, with the flags behind it */}
      {(() => {
        const x = sp.sx;
        const y = sp.sy;
        if (westminster) {
          const fl = T.flags === 'ca' ? [flagCA(x - 92, y - 118, 40)] : T.flags === 'qc' ? [flagCA(x - 92, y - 118, 40), flagQC(x + 54, y - 118, 38)] : [flagCA(x - 92, y - 118, 40), banner(x + 60, y - 122, 22, '#2a5aa8')];
          return (
            <g>
              {fl}
              {/* the canopied chair: carved dark wood, a pointed canopy in the Commons, the arms above it in a province */}
              {!T.classical ? (
                <path d={`M${x - 30},${y} V${y - 84} L${x - 22},${y - 92} L${x - 14},${y - 84} L${x},${y - 128} L${x + 14},${y - 84} L${x + 22},${y - 92} L${x + 30},${y - 84} V${y} Z`} fill={T.wood} stroke={tone(T.wood, -0.4)} />
              ) : (
                <g>
                  <path d={`M${x - 30},${y} V${y - 86} Q${x},${y - 116} ${x + 30},${y - 86} V${y} Z`} fill={T.wood} stroke={tone(T.wood, -0.4)} />
                  <circle cx={x} cy={y - 96} r={8} fill={T.accent} />
                </g>
              )}
              <rect x={x - 20} y={y - 70} width={40} height={52} rx={4} fill={T.chair} />
              <rect x={x - 46} y={y - 6} width={92} height={10} fill={tone(T.wood, 0.1)} />
            </g>
          );
        }
        if (nordic) {
          // the President's or Speaker's rostrum in light or dark wood, the national flag beside it
          const fw = 48;
          const flag = T.flags === 'no' ? (
            <g transform={`translate(${x + 62} ${y - 120})`}>
              <rect width={fw} height={fw * 0.73} fill="#ba0c2f" />
              <rect x={fw * 0.27} width={fw * 0.18} height={fw * 0.73} fill="#fff" />
              <rect y={fw * 0.27} width={fw} height={fw * 0.18} fill="#fff" />
              <rect x={fw * 0.315} width={fw * 0.09} height={fw * 0.73} fill="#00205b" />
              <rect y={fw * 0.315} width={fw} height={fw * 0.09} fill="#00205b" />
            </g>
          ) : T.flags === 'se' ? (
            <g transform={`translate(${x + 62} ${y - 120})`}>
              <rect width={fw} height={fw * 0.63} fill="#006aa7" />
              <rect x={fw * 0.31} width={fw * 0.13} height={fw * 0.63} fill="#fecc02" />
              <rect y={fw * 0.25} width={fw} height={fw * 0.13} fill="#fecc02" />
            </g>
          ) : T.flags === 'fi' ? (
            <g transform={`translate(${x + 62} ${y - 120})`}>
              <rect width={fw} height={fw * 0.61} fill="#fff" stroke="#bbb" strokeWidth={0.5} />
              <rect x={fw * 0.28} width={fw * 0.17} height={fw * 0.61} fill="#003580" />
              <rect y={fw * 0.22} width={fw} height={fw * 0.17} fill="#003580" />
            </g>
          ) : T.flags === 'kh' ? (
            <g transform={`translate(${x + 62} ${y - 120})`}>
              <rect width={fw} height={fw * 0.64} fill="#032ea1" />
              <rect y={fw * 0.16} width={fw} height={fw * 0.32} fill="#e00025" />
              <path d={`M${fw * 0.3},${fw * 0.42} H${fw * 0.7} V${fw * 0.36} H${fw * 0.62} L${fw * 0.58},${fw * 0.27} L${fw * 0.54},${fw * 0.34} L${fw * 0.5},${fw * 0.2} L${fw * 0.46},${fw * 0.34} L${fw * 0.42},${fw * 0.27} L${fw * 0.38},${fw * 0.36} H${fw * 0.3} Z`} fill="#fff" />
            </g>
          ) : (
            <g transform={`translate(${x + 62} ${y - 120})`}>
              <rect width={fw} height={fw * 0.76} fill="#c60c30" />
              <rect x={fw * 0.3} width={fw * 0.11} height={fw * 0.76} fill="#fff" />
              <rect y={fw * 0.33} width={fw} height={fw * 0.11} fill="#fff" />
            </g>
          );
          return (
            <g>
              <rect x={x + 58} y={y - 124} width={3} height={110} fill="#8a7a66" />
              {flag}
              <rect x={x - 64} y={y - 40} width={128} height={26} fill={T.wood} stroke={tone(T.wood, -0.4)} />
              <rect x={x - 90} y={y - 14} width={180} height={20} fill={tone(T.wood, -0.12)} stroke={tone(T.wood, -0.4)} />
              <rect x={x - 112} y={y + 4} width={224} height={16} fill={tone(T.wood, 0.1)} stroke={tone(T.wood, -0.4)} />
              {[-60, -30, 30, 60].map((dx) => (
                <circle key={dx} cx={x + dx} cy={y + 1} r={4} fill="#2a2a2a" />
              ))}
              {/* the speakers' lectern in the well */}
              {(() => {
                const a = P(0, 66);
                return <rect x={a.sx - 12 * a.f} y={a.sy - 16 * a.f} width={24 * a.f} height={18 * a.f} rx={2} fill={T.desk} stroke={tone(T.desk, -0.4)} />;
              })()}
            </g>
          );
        }
        // the tiered rostrum of marble and wood; the flag behind the Speaker (and the Senate's beside it)
        return (
          <g>
            <rect x={x - 38} y={y - 132} width={14} height={112} fill="#3b2e2a" />
            <rect x={x + 24} y={y - 132} width={14} height={112} fill="#3b2e2a" />
            {flagUS(x - 22, y - 128, 44)}
            {kind === 'usSenate' && banner(x + 46, y - 126, 20, '#1d3f8f')}
            <rect x={x - 70} y={y - 34} width={140} height={22} fill={kind === 'usSenate' ? '#5a4a44' : '#d8cdb9'} stroke="#8a7a66" />
            <rect x={x - 92} y={y - 14} width={184} height={20} fill={T.wood} stroke={tone(T.wood, -0.4)} />
            <rect x={x - 112} y={y + 4} width={224} height={16} fill={tone(T.wood, 0.12)} stroke={tone(T.wood, -0.4)} />
            {/* the clerks at the tiers below */}
            {[-60, -30, 30, 60].map((dx) => (
              <circle key={dx} cx={x + dx} cy={y + 1} r={4} fill="#2a2a2a" />
            ))}
            {/* the two party tables in the well (the House) */}
            {kind === 'usHouse' &&
              [-1, 1].map((sgn) => {
                const a = P(sgn * 46, 70);
                const b = P(sgn * 96, 70);
                return <rect key={sgn} x={Math.min(a.sx, b.sx)} y={a.sy - 4} width={Math.abs(b.sx - a.sx)} height={12 * a.f} rx={2} fill={T.desk} stroke={tone(T.desk, -0.4)} />;
              })}
          </g>
        );
      })()}
      {speaker && (
        <g style={{ cursor: 'pointer' }} onMouseEnter={() => onHover(speaker.id)} onMouseLeave={() => onHover(null)} onClick={() => onClick(speaker.id)}>
          <title>{speaker.label}</title>
          <g transform={`translate(${sp.sx} ${westminster ? sp.sy - 26 : sp.sy - 38}) scale(1.3)`}>
            <path d="M-6,-5 C-6,-15 6,-15 6,-5 L6,3 L-6,3 Z" fill={speaker.color} stroke={hover === speaker.id ? '#17201c' : '#fff'} strokeWidth={0.9} />
            <circle cx="0" cy="-19" r="4.8" fill="#e2c09d" stroke="#fff" strokeWidth={0.8} />
          </g>
        </g>
      )}
      <text x={sp.sx} y={sp.sy - (westminster ? 136 : 140)} textAnchor="middle" fontSize={10} fill="#f5efe0" fontWeight={700} letterSpacing="0.08em" style={{ paintOrder: 'stroke' }} stroke="#000" strokeOpacity={0.35} strokeWidth={2}>
        {T.chairLabel}
      </text>
      {/* the benches and desks */}
      {westminster
        ? (['G', 'O'] as const).flatMap((s) =>
            Array.from({ length: L.rowsN }, (_, r) => {
              const x = (s === 'G' ? -1 : 1) * (L.aisle + r * L.dr - 12);
              const a = P(x, L.y0 - 14);
              const b = P(x, L.y0 + (L.cols - 0.4) * L.pitch);
              const a2 = P(x + (s === 'G' ? 7 : -7), L.y0 - 14);
              const b2 = P(x + (s === 'G' ? 7 : -7), L.y0 + (L.cols - 0.4) * L.pitch);
              return <path key={s + r} d={`M${a.sx},${a.sy} L${b.sx},${b.sy} L${b2.sx},${b2.sy} L${a2.sx},${a2.sy} Z`} fill={T.desk} stroke={tone(T.desk, -0.45)} strokeWidth={0.8} />;
            }),
          )
        : L.rows.flatMap((row, ri) =>
            row.spans.map(([p, q], si) => (
              <path key={`${ri}-${si}`} d={arc(row.r - (kind === 'usSenate' ? 13 : nordic ? 11 : 9), p, q, L.cy)} fill="none" stroke={kind === 'usSenate' ? T.desk : nordic ? T.desk : T.wood} strokeWidth={(kind === 'usSenate' ? 6 : nordic ? 7 : 5) + ri * 0.35} strokeLinecap="butt" opacity={kind === 'usSenate' ? 0 : 0.95} />
            )),
          )}
    </g>
  );
  const capText = `${members.length + (speaker ? 1 : 0)} seats${speaker ? ` (including the ${T.chairLabel === 'SPEAKER' ? 'Speaker' : T.chairLabel === 'PRÉSIDENT' ? 'Président' : T.chairLabel === 'PRESIDENT' ? 'President' : T.chairLabel === 'TALMAN' ? 'Speaker' : T.chairLabel === 'FORMAND' ? 'Speaker' : 'presiding officer'})` : ''}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`chamber room-${kind}`} role="img" aria-label="The chamber, seat by seat" key={nonce}>
      {room}
      <g className="ch-seats">
        {drawOrder.map(({ s }, i) => {
          const p = P(s.x, s.y);
          return (
            <g key={'c' + i}>
              {kind === 'usSenate' && (
                // each senator's own mahogany desk, in front of the chair
                (() => {
                  const d = P(s.x * 0.93, L.cy + (s.y - L.cy) * 0.93);
                  return <rect x={d.sx - 9 * d.s} y={d.sy - 12 * d.s} width={18 * d.s} height={9 * d.s} rx={1.5} fill={T.desk} stroke={tone(T.desk, -0.45)} strokeWidth={0.7} />;
                })()
              )}
              <Seatback x={p.sx} y={p.sy} s={p.s} tint={T.chair} facing={s.facing} />
            </g>
          );
        })}
      </g>
      <g className="ch-members">
        {drawOrder.map(({ m, s }) => {
          const p = P(s.x, s.y);
          const order = m.side === 'gov' ? 0 : m.side === 'opp' ? 1 : 2;
          const k = placed.filter((x) => x.m.side === m.side).indexOf(placed.find((x) => x.m === m)!);
          const delay = 0.9 + order * 0.55 + k * Math.min(0.022, 1.1 / Math.max(1, members.length));
          return (
            <g key={m.id} className={`ch-m ${hover === m.id ? 'hov' : ''}`} style={{ animationDelay: `${delay.toFixed(2)}s`, cursor: 'pointer' }} onMouseEnter={() => onHover(m.id)} onMouseLeave={() => onHover(null)} onClick={() => onClick(m.id)}>
              <title>{m.label}</title>
              <g opacity={m.dim ? 0.12 : 1} style={{ transition: 'opacity 0.15s' }}>
                <Person x={p.sx} y={p.sy - 2 * p.f} s={p.s} color={m.color} player={m.player} vacant={m.vacant} facing={s.facing} />
              </g>
            </g>
          );
        })}
      </g>
      {caption && (
        <text x={14} y={H - 10} fontSize="11" fill="#e9e4d8" className="ch-cap" style={{ paintOrder: 'stroke' }} stroke="#000" strokeOpacity={0.4} strokeWidth={2.5}>
          {caption}
        </text>
      )}
      <text x={W - 14} y={H - 10} textAnchor="end" fontSize="11" fill="#e9e4d8" className="ch-cap" style={{ paintOrder: 'stroke' }} stroke="#000" strokeOpacity={0.4} strokeWidth={2.5}>
        {capText}
      </text>
    </svg>
  );
}

/** The seating plan of a Westminster house, as Parliament publishes it: the government's rows along the
 *  bottom, the opposition's along the top, the Speaker at the end, the Table and the Mace between. */
export function WestminsterDiagram({ members, hover, onHover, onClick, leaderLabel, caption }: { members: ChamberMember[]; hover?: string | null; onHover: (id: string | null) => void; onClick: (id: string) => void; leaderLabel: string; caption?: string }) {
  const gov = members.filter((m) => m.side === 'gov');
  const rest = members.filter((m) => m.side !== 'gov');
  const size: Record<string, number> = {};
  for (const m of members) size[m.party] = (size[m.party] ?? 0) + 1;
  const g2 = [...gov].sort((a, b) => size[b.party] - size[a.party] || a.party.localeCompare(b.party));
  const o2 = [...rest].sort((a, b) => Number(a.side !== 'opp') - Number(b.side !== 'opp') || size[b.party] - size[a.party] || a.party.localeCompare(b.party));
  const side = Math.max(g2.length, o2.length);
  const rows = side > 120 ? 6 : side > 60 ? 5 : side > 30 ? 4 : side > 14 ? 3 : 2;
  const cols = Math.ceil(side / rows);
  const W2 = 900;
  const cell = Math.min(30, (W2 - 230) / cols);
  const box = cell * 0.88;
  const x0 = 200;
  const mid = 250;
  const gap = 46;
  const H2 = mid * 2;
  // seats column by column from the Speaker's end; within a party the front bench takes the front row
  const place = (ms: ChamberMember[], top: boolean) => {
    const out: { m: ChamberMember; x: number; y: number }[] = [];
    const slots: { c: number; r: number }[] = [];
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) slots.push({ c, r });
    let i = 0;
    while (i < ms.length) {
      let j = i;
      while (j < ms.length && ms[j].party === ms[i].party) j++;
      const block = slots.slice(i, j).sort((a, b) => a.r - b.r || a.c - b.c);
      const people = [...ms.slice(i, j).filter((m) => m.mark), ...ms.slice(i, j).filter((m) => m.front && !m.mark), ...ms.slice(i, j).filter((m) => !m.mark && !m.front)];
      people.forEach((m, n) => {
        const s = block[n];
        out.push({ m, x: x0 + s.c * cell, y: top ? mid - gap - (s.r + 1) * cell : mid + gap + s.r * cell });
      });
      i = j;
    }
    return out;
  };
  const all = [...place(g2, false), ...place(o2, true)];
  return (
    <svg viewBox={`0 0 ${W2} ${H2}`} className="hemicycle westminster" role="img" aria-label="Seating plan">
      <rect x={40} y={mid - 70} width={70} height={140} rx={10} fill="#e4e8e6" stroke="#b9c2c0" />
      <rect x={58} y={mid - 22} width={34} height={44} fill="#fff" stroke="#b9c2c0" />
      <text x={75} y={mid + 92} textAnchor="middle" fontSize={12} fill="#6b7a73" fontWeight={700}>
        Speaker
      </text>
      <rect x={x0 - 10} y={mid - 26} width={Math.min(cols * cell * 0.4, 260)} height={52} fill="#e4e8e6" stroke="#cfd6d3" />
      <line x1={x0 + 20} y1={mid} x2={x0 + Math.min(cols * cell * 0.4, 260) - 40} y2={mid} stroke="#b0a070" strokeWidth={3} strokeLinecap="round" />
      <circle cx={x0 + 20} cy={mid} r={5} fill="#b0a070" />
      <text x={x0 + cols * cell} y={mid - 6} textAnchor="end" fontSize={11} fill="#6b7a73" letterSpacing="0.06em">
        OPPOSITION
      </text>
      <text x={x0 + cols * cell} y={mid + 16} textAnchor="end" fontSize={11} fill="#6b7a73" letterSpacing="0.06em">
        GOVERNMENT
      </text>
      {all.map(({ m, x, y }) => (
        <g key={m.id} style={{ cursor: 'pointer' }} onMouseEnter={() => onHover(m.id)} onMouseLeave={() => onHover(null)} onClick={() => onClick(m.id)} opacity={m.dim ? 0.15 : 1}>
          <title>{m.label}</title>
          <rect x={x} y={y} width={box} height={box} fill={m.vacant ? '#fff' : m.color} stroke={m.player ? '#e5b62b' : hover === m.id ? '#17201c' : m.vacant ? m.color : '#fff'} strokeWidth={m.player ? 3 : hover === m.id ? 2 : 1} strokeDasharray={m.vacant ? '3 2' : undefined} />
          {m.mark ? (
            <text x={x + box / 2} y={y + box / 2 + 4} textAnchor="middle" fontSize={Math.min(12, box * 0.5)} fontWeight={800} fill="#fff">
              {m.mark === 'PM' ? leaderLabel : m.mark}
            </text>
          ) : m.front && m.side === 'gov' ? (
            <circle cx={x + box / 2} cy={y + box / 2} r={Math.max(2, box * 0.13)} fill="#fff" opacity={0.85} />
          ) : null}
        </g>
      ))}
      {caption && (
        <text x={W2 / 2} y={H2 - 8} textAnchor="middle" fontSize={12} fill="#6b7a73">
          {caption}
        </text>
      )}
    </svg>
  );
}
