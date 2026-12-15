// The look of an American primary result: each campaign in its own colour, with the candidate's
// face, their wing of the party, the vote and (for President) the delegates, the way the networks
// and the results sites show a primary night; and the maps, district by district or state by state.
import { useMemo } from 'react';
import { GEO } from '../data/geo';
import { SEATS } from '../engine/model';
import { US_STATE_NAMES } from '../data/us';
import { factionLabel, type UsPRace, type UsPResult, type UsPCand } from '../engine/usPrimary';
import { Avatar } from './Avatar';
import type { GameState } from '../engine/types';

const ORD = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH', '7TH', '8TH', '9TH', '10TH'];
const WING_ICON: Record<string, string> = { prog: '✊', dsa: '🌹', mod: '⚖', cons: '🛡', maga: '★' };

export function mixHex(a: string, b: string, k: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (!a.startsWith('#') || !b.startsWith('#')) return b;
  const x = p(a);
  const y = p(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}

/** The shown figures of a result at a stage of the count (0–1): the areas reporting so far. */
export function revealed(r: UsPRace, res: UsPResult | undefined, reveal: number, seedKey = r.id) {
  if (!res) return { pct: {} as Record<string, number>, votes: {} as Record<string, number>, counted: 0, areas: new Set<string>() };
  if (reveal >= 1) return { pct: res.pct, votes: res.votes, counted: 1, areas: new Set(Object.keys(res.by)) };
  const keys = Object.keys(res.by);
  // the areas report in a fixed order for this race
  const order = [...keys].sort((a, b) => hash(seedKey + a) - hash(seedKey + b));
  const n = Math.floor(order.length * reveal);
  const areas = new Set(order.slice(0, Math.max(reveal > 0 ? 1 : 0, n)));
  const votes: Record<string, number> = {};
  if (keys.length <= 1) {
    // one district: the precincts come in, the early ones a little off the final
    for (const [k, v] of Object.entries(res.votes)) votes[k] = v * reveal * (1 + (hash(seedKey + k) % 100 - 50) / 900 * (1 - reveal));
  } else {
    const tot = Object.values(res.votes).reduce((a, b) => a + b, 0);
    const per = tot / keys.length;
    for (const a of areas) for (const [k, v] of Object.entries(res.by[a])) votes[k] = (votes[k] ?? 0) + (v / 100) * per;
  }
  const t = Object.values(votes).reduce((a, b) => a + b, 0) || 1;
  const pct = Object.fromEntries(Object.entries(votes).map(([k, v]) => [k, (v / t) * 100]));
  return { pct, votes, counted: keys.length <= 1 ? reveal : areas.size / keys.length, areas };
}
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The candidate cards: biggest first, in each campaign's colour. */
export function CandCards({ g, r, res, reveal = 1, called, dels, compact = false, dark = false }: { g: GameState; r: UsPRace; res?: UsPResult; reveal?: number; called?: string; dels?: Record<string, number>; compact?: boolean; dark?: boolean }) {
  const f = revealed(r, res, reveal);
  const live = r.cands.filter((c) => f.pct[c.id] !== undefined || !res);
  const list = [...(res ? live : r.cands)].sort((a, b) => (dels ? (dels[b.id] ?? 0) - (dels[a.id] ?? 0) : 0) || (f.pct[b.id] ?? 0) - (f.pct[a.id] ?? 0));
  const top = list.slice(0, compact ? 3 : 6);
  const rest = list.slice(compact ? 3 : 6);
  return (
    <div className={`upc ${compact ? 'compact' : ''} ${dark ? 'dark' : ''}`}>
      {top.map((c, i) => (
        <Card key={c.id} g={g} r={r} c={c} i={i} pct={f.pct[c.id]} votes={f.votes[c.id]} won={called === c.id} dels={dels?.[c.id]} compact={compact} />
      ))}
      {rest.length > 0 && (
        <div className="upc-rest">
          {rest.map((c) => (
            <span key={c.id}>
              <i style={{ background: c.color }} />
              {c.name} <b>{f.pct[c.id] !== undefined ? `${f.pct[c.id].toFixed(1)}%` : ''}</b>
              {c.out ? <small> · withdrew</small> : null}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function Card({ g, r, c, i, pct, votes, won, dels, compact }: { g: GameState; r: UsPRace; c: UsPCand; i: number; pct?: number; votes?: number; won: boolean; dels?: number; compact: boolean }) {
  const p = g.people[c.id];
  const dark = mixHex(c.color, '#000000', 0.35);
  return (
    <div className={`upc-card ${won ? 'won' : ''} ${c.out ? 'out' : ''}`} style={{ background: `linear-gradient(100deg, ${dark} 0%, ${c.color} 46%, ${mixHex(c.color, '#ffffff', 0.18)} 100%)` }}>
      <span className="upc-face">{p && <Avatar spec={p.avatar} party={c.color} size={compact ? 46 : 64} rounded={0} />}</span>
      <span className="upc-main">
        <span className="upc-name">
          {p?.first ?? c.name.split(' ')[0]} <b>{p?.last ?? c.name.split(' ').slice(1).join(' ')}</b>
          {won && <span className="upc-check" aria-label="Winner">✓</span>}
          {c.player && <em className="upc-you">YOU</em>}
          {c.inc && <em className="upc-inc">INC</em>}
        </span>
        <span className="upc-wing">
          <span aria-hidden>{WING_ICON[c.faction] ?? '•'}</span> {factionLabel(r.party, c.faction)}
          {c.endorse.includes('dsa') && c.faction !== 'dsa' ? ' · DSA-backed' : ''}
          {c.endorse.includes('potus') ? ' · Endorsed by the President' : ''}
        </span>
        {pct !== undefined && (
          <span className="upc-bar">
            <i style={{ width: `${Math.min(100, pct)}%` }} />
          </span>
        )}
        {!compact && pct !== undefined && (
          <span className="upc-sub">
            {votes !== undefined ? `${Math.round(votes).toLocaleString('en-US')} votes` : ''}
            {c.job ? ` · ${c.job}` : ''}
          </span>
        )}
      </span>
      <span className="upc-fig">
        {dels !== undefined ? (
          <>
            <b className="num">{dels.toLocaleString('en-US')}</b>
            <small>DELEGATES</small>
            {pct !== undefined && <small className="num">{pct.toFixed(1)}%</small>}
          </>
        ) : (
          <>
            <b className="num">{pct !== undefined ? `${pct.toFixed(1)}%` : '—'}</b>
            <small>{ORD[i] ?? ''}</small>
          </>
        )}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------- maps
type Box = [number, number, number, number];
/** The bounding box of an SVG path (absolute and relative moves and lines). */
export function pathBox(d: string): Box {
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const re = /([MmLlHhVvZz])([^MmLlHhVvZz]*)/g;
  let m: RegExpExecArray | null;
  const see = () => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  while ((m = re.exec(d))) {
    const nums = (m[2].match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number);
    const c = m[1];
    if (c === 'Z' || c === 'z') {
      x = sx;
      y = sy;
      continue;
    }
    if (c === 'H' || c === 'h') {
      for (const n of nums) (x = c === 'H' ? n : x + n), see();
      continue;
    }
    if (c === 'V' || c === 'v') {
      for (const n of nums) (y = c === 'V' ? n : y + n), see();
      continue;
    }
    for (let i = 0; i + 1 < nums.length; i += 2) {
      if (c === 'M' || c === 'L' || (c === 'M' && i > 0)) {
        x = nums[i];
        y = nums[i + 1];
      } else {
        x += nums[i];
        y += nums[i + 1];
      }
      if (i === 0 && (c === 'M' || c === 'm')) {
        sx = x;
        sy = y;
      }
      see();
    }
  }
  return [minX, minY, maxX - minX, maxY - minY];
}

/** A state's districts, each coloured by the candidate ahead there (deeper the bigger the lead). */
export function DistrictMap({ g, r, res, reveal = 1, height = 300 }: { g: GameState; r: UsPRace; res?: UsPResult; reveal?: number; height?: number }) {
  const ids = useMemo(() => (r.office === 'house' ? [r.seatId!] : SEATS.filter((d) => d.state === r.st).map((d) => d.id)), [r.id]);
  const st = GEO.states?.[r.st];
  const box = useMemo(() => {
    const b = st ? pathBox(st.d) : ids.map((id) => pathBox(GEO.seats[id]?.main ?? '')).reduce((a, x) => [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[0] + a[2], x[0] + x[2]), Math.max(a[1] + a[3], x[1] + x[3])] as Box, [Infinity, Infinity, -Infinity, -Infinity] as Box);
    const bb: Box = st ? b : [b[0], b[1], b[2] - b[0], b[3] - b[1]];
    const pad = Math.max(bb[2], bb[3]) * 0.04;
    return [bb[0] - pad, bb[1] - pad, bb[2] + pad * 2, bb[3] + pad * 2];
  }, [r.id]);
  const f = revealed(r, res, reveal);
  const fill = (id: string) => {
    if (!res || !f.areas.has(id)) return '#e6e4df';
    const v = Object.entries(res.by[id] ?? {}).sort((a, b) => b[1] - a[1]);
    if (!v.length) return '#e6e4df';
    const c = r.cands.find((x) => x.id === v[0][0]);
    const lead = v[0][1] - (v[1]?.[1] ?? 0);
    return mixHex('#ffffff', c?.color ?? '#888888', lead >= 30 ? 1 : lead >= 15 ? 0.82 : lead >= 5 ? 0.62 : 0.42);
  };
  return (
    <svg className="upm" viewBox={box.join(' ')} style={{ height }} preserveAspectRatio="xMidYMid meet" aria-label={`${US_STATE_NAMES[r.st] ?? r.st} by district`}>
      {st && <path d={st.d} fill="#f3f1ec" stroke="#b9b5ab" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
      {ids.map((id) => GEO.seats[id] && <path key={id} d={GEO.seats[id].main} fill={fill(id)} stroke="#ffffff" strokeWidth={0.8} vectorEffect="non-scaling-stroke"><title>{SEATS.find((d) => d.id === id)?.name}</title></path>)}
      {st && <path d={st.d} fill="none" stroke="#6d6a63" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

/** The country, state by state, for the presidential primaries. */
export function PresPrimaryMap({ r, res, onlyStates }: { r: UsPRace; res?: UsPResult; onlyStates?: string[] }) {
  const fill = (st: string) => {
    const b = res?.by[st];
    if (!b || (onlyStates && !onlyStates.includes(st))) return res?.by[st] ? '#cfcac0' : '#ebe8e2';
    const v = Object.entries(b).sort((a, z) => z[1] - a[1]);
    const c = r.cands.find((x) => x.id === v[0][0]);
    const lead = v[0][1] - (v[1]?.[1] ?? 0);
    return mixHex('#ffffff', c?.color ?? '#888888', lead >= 20 ? 1 : lead >= 8 ? 0.75 : 0.5);
  };
  return (
    <svg className="upm" viewBox={`0 0 ${GEO.width} ${GEO.height}`} preserveAspectRatio="xMidYMid meet">
      {Object.entries(GEO.states ?? {}).map(([st, v]) => (
        <path key={st} d={v.d} fill={fill(st)} stroke="#ffffff" strokeWidth={1.2} vectorEffect="non-scaling-stroke">
          <title>{US_STATE_NAMES[st]}</title>
        </path>
      ))}
      {Object.entries(GEO.states ?? {}).map(([st, v]) =>
        res?.by[st] && (!onlyStates || onlyStates.includes(st)) ? (
          <text key={st + 't'} x={v.label[0]} y={v.label[1]} textAnchor="middle" dominantBaseline="middle" className="upm-lab">
            {st}
          </text>
        ) : null,
      )}
    </svg>
  );
}

/** The poll average through the campaign, one line per candidate. */
export function PrimaryPollChart({ r }: { r: UsPRace }) {
  const polls = [...r.polls].reverse();
  if (polls.length < 2) return <p className="small muted">{polls.length ? 'One poll so far.' : 'No polls yet. They come monthly, then weekly in the final two months.'}</p>;
  const W = 560;
  const H = 180;
  const t0 = new Date(polls[0].date).getTime();
  const t1 = new Date(polls[polls.length - 1].date).getTime() || t0 + 1;
  const max = Math.max(40, ...polls.flatMap((p) => Object.values(p.pct))) + 5;
  const X = (d: string) => 30 + ((new Date(d).getTime() - t0) / Math.max(1, t1 - t0)) * (W - 120);
  const Y = (v: number) => H - 20 - (v / max) * (H - 30);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="upp-chart">
      {[0, 10, 20, 30, 40, 50, 60].filter((v) => v < max).map((v) => (
        <g key={v}>
          <line x1={30} x2={W - 90} y1={Y(v)} y2={Y(v)} stroke="#e3e0da" />
          <text x={4} y={Y(v) + 4} fontSize={10} fill="#888">{v}%</text>
        </g>
      ))}
      {r.cands.map((c) => {
        const mine = polls.filter((p) => p.pct[c.id] !== undefined);
        const avg = mine.map((p, i) => {
          // a three-poll rolling average
          const w = mine.slice(Math.max(0, i - 2), i + 1);
          return w.reduce((s, q) => s + q.pct[c.id], 0) / w.length;
        });
        const pts = mine.map((p, i) => [X(p.date), Y(avg[i])] as [number, number]);
        if (pts.length < 2) return null;
        const last = pts[pts.length - 1];
        const lastV = avg[avg.length - 1];
        return (
          <g key={c.id}>
            <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={c.color} strokeWidth={c.player ? 3 : 2} />
            {polls.map((p) => (p.pct[c.id] !== undefined ? <circle key={p.date + c.id} cx={X(p.date)} cy={Y(p.pct[c.id])} r={2} fill={c.color} opacity={0.35} /> : null))}
            <text x={last[0] + 6} y={last[1] + 4} fontSize={11} fill={c.color} fontWeight={700}>
              {c.name.split(' ').slice(-1)[0]} {lastV.toFixed(0)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
