import { useSticky } from './useSticky';
// The Elected Times: shared pieces. Colours for held and gained seats, the results table that
// re-orders and flashes as the count moves, the live forecast's two dials, the seat-focused map,
// the full-page result for one seat, voter trends by state, and the sortable table of states.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { JUR, COAL_SHORT, seatKind, nightOffset } from '../engine/jur';
import { partyColor, shade } from './common';
import { Avatar } from './Avatar';
import { abbr } from './SeatCard';
import { SeatLocator } from '../screens/ElectionNight';
import { GEO } from '../data/geo';
import { fullName } from '../engine/people';
import { SEAT_BY_ID, STATE_NAMES, twoPartyShare, seatOutcome, reconcileRounds } from '../engine/model';
import { blocOf, isCoalition } from '../data/parties';
import { voterTrends, type TrendSection } from '../engine/voterTrends';
import { seatChance, tcpLeadVotes, type TSeat, type TimesData } from './timesData';
import type { GameState } from '../engine/types';
import { blocOfParty } from '../engine/mmp';

// ---------------------------------------------------------------- words and colours
export const pct1 = (v: number) => `${v.toFixed(1)}%`;
export const blocName = (g: GameState, k: string) =>
  JUR.nordic && k !== 'IND' && k !== 'OTH' && g.parties[k === 'COAL' ? 'LIB' : k]
    ? g.parties[k === 'COAL' ? 'LIB' : k].short
    : JUR.mmp
    ? ({ ALP: 'Labour', COAL: 'National', GRN: 'Greens', ONP: 'NZ First', ACTNZ: 'ACT', TPM: 'Te Pāti Māori', TOPNZ: 'TOP', IND: 'Independents', OTH: 'Others' } as Record<string, string>)[k] ?? g.parties[k]?.short ?? k
    : ({ ALP: 'Labor', COAL: 'Coalition', GRN: 'Greens', ONP: 'One Nation', IND: 'Independents', OTH: 'Others' } as Record<string, string>)[k] ?? g.parties[k]?.short ?? k;
export const blocColor = (g: GameState, k: string) => (k === 'COAL' ? partyColor(g, JUR.mmp ? 'LIB' : g.parties.LNP && JUR.qld ? 'LNP' : 'LIB') : k === 'OTH' ? '#8a8f98' : k === 'IND' ? '#1fa59a' : partyColor(g, k === 'ONP' && JUR.mmp ? (g.parties.NZF ? 'NZF' : 'ONP') : k));
export const blocAbbr = (k: string) => (k === 'COAL' ? (JUR.mmp ? 'NAT' : COAL_SHORT[JUR.id]) : JUR.mmp && k === 'ALP' ? 'LAB' : JUR.mmp && k === 'ONP' ? 'NZF' : k === 'ACTNZ' ? 'ACT' : k);
export const margin = (g: GameState, p: string | undefined, v: number) => (p ? `${abbr(g, p)}+${v < 1 ? v.toFixed(1) : Math.round(v)}` : '—');
export const clockText = (c: number) => {
  const m = (((c + nightOffset()) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = Math.floor(m % 60);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(mm).padStart(2, '0')} ${h >= 12 ? 'p.m.' : 'a.m.'}`;
};
export function mixHex(a: string, b: string, t: number) {
  const p = (h: string) => {
    const x = h.replace('#', '');
    const f = x.length === 3 ? x.split('').map((c) => c + c).join('') : x;
    return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) || 0);
  };
  const [r1, g1, b1] = p(a);
  const [r2, g2, b2] = p(b);
  const m = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  return `#${m(r1, r2)}${m(g1, g2)}${m(b1, b2)}`;
}
/** A seat a party held: its colour softened. */
export const holdFill = (c: string) => mixHex(c, '#ffffff', 0.42);
/** A seat a party is only leading in (not yet called). */
export const leadFill = (c: string) => mixHex(c, '#ffffff', 0.74);
/** A seat a party gained: its colour deepened, striped darker still. */
export const flipBase = (c: string) => shade(c, -8);
export const flipStripe = (c: string) => shade(c, -46);
export const flipCss = (c: string, w = 4) => `repeating-linear-gradient(45deg, ${flipBase(c)} 0 ${w}px, ${flipStripe(c)} ${w}px ${w + 2.5}px)`;
/** The map patterns for gains, and for seats still counting. */
export function TimesPatterns({ g, parties, prefix = 'tt' }: { g: GameState; parties: string[]; prefix?: string }) {
  // patterns are drawn in the map's own units, so scale them to the map: hatching visible at any size
  const k = Math.max(1, GEO.width / 700);
  return (
    <>
      <pattern id={`${prefix}-reporting`} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform={`rotate(45) scale(${k})`}>
        <rect width="6" height="6" fill="#f0f0ee" />
        <rect width="2.2" height="6" fill="#d0d0cc" />
      </pattern>
      {parties.map((p) => (
        <g key={p}>
          <pattern id={`${prefix}-flip-${p}`} patternUnits="userSpaceOnUse" width="7" height="7" patternTransform={`rotate(45) scale(${k})`}>
            <rect width="7" height="7" fill={flipBase(partyColor(g, p))} />
            <rect width="2.6" height="7" fill={flipStripe(partyColor(g, p))} />
          </pattern>
          <pattern id={`${prefix}-flipl-${p}`} patternUnits="userSpaceOnUse" width="7" height="7" patternTransform={`rotate(45) scale(${k})`}>
            <rect width="7" height="7" fill={leadFill(partyColor(g, p))} />
            <rect width="2.6" height="7" fill={mixHex(partyColor(g, p), '#ffffff', 0.35)} />
          </pattern>
        </g>
      ))}
    </>
  );
}
/** How a seat is drawn on the map: held (pastel), gained (dark, striped), leading (paler). */
export function seatFill(g: GameState, s: TSeat | undefined, prefix = 'tt') {
  // first booths in, too early to project: a pale tint of whoever is ahead on the count so far
  if (s && (!s.winner || s.status === 'awaiting') && s.votesCounted > 0 && s.cands[0]) return mixHex(partyColor(g, s.cands[0].party), '#ffffff', 0.72);
  if (!s || !s.winner || s.status === 'awaiting') return `url(#${prefix}-reporting)`;
  const called = s.status === 'won' || s.status === 'called' || s.status === 'likely';
  const c = partyColor(g, s.winner);
  if (s.flip) return called ? `url(#${prefix}-flip-${s.winner})` : `url(#${prefix}-flipl-${s.winner})`;
  return called ? holdFill(c) : leadFill(c);
}
export const Check = ({ color = '#fff', bg }: { color?: string; bg?: string }) => (
  <svg className="tt-check" viewBox="0 0 16 16" width={13} height={13} aria-label="called">
    <circle cx="8" cy="8" r="8" fill={bg ?? color} />
    <path d="M4.5 8.3l2.3 2.2 4.7-5" stroke={bg ? color : '#fff'} strokeWidth="2" fill="none" strokeLinecap="round" />
  </svg>
);
/** A seat's margin, as a coloured box: pastel for a hold, dark and striped for a gain. */
export function MarginBox({ g, s }: { g: GameState; s: TSeat }) {
  if (!s.winner || s.status === 'awaiting') return <span className="tt-muted">—</span>;
  const called = s.status === 'called' || s.status === 'won';
  const c = partyColor(g, s.winner);
  const style = !called ? { color: shade(c, -20) } : s.flip ? { background: flipCss(c), color: '#fff' } : { background: holdFill(c), color: shade(c, -48) };
  return (
    <span className={`tt-mbox ${called ? 'on' : ''}`} style={style}>
      {margin(g, s.winner, s.lead)} {called && <Check color={s.flip ? c : shade(c, -30)} bg="#fff" />}
    </span>
  );
}

// ---------------------------------------------------------------- numbers that roll
/** A figure whose changed digits roll up into place, each one on its own, as the count moves. */
export function Roll({ text, className }: { text: string; className?: string }) {
  const prev = useRef(text);
  const vers = useRef<number[]>([]);
  const n = useRef(0);
  if (prev.current !== text) {
    n.current++;
    const a = [...text].reverse();
    const b = [...prev.current].reverse();
    a.forEach((ch, k) => {
      if (ch !== b[k]) vers.current[k] = n.current;
    });
    prev.current = text;
  }
  const chars = [...text];
  return (
    <span className={`tt-roll ${className ?? ''}`}>
      {chars.map((ch, i) => {
        const k = chars.length - 1 - i;
        const v = vers.current[k] ?? 0;
        return (
          <span key={`${k}-${v}`} className={v && /\d/.test(ch) ? 'tt-rd up' : 'tt-rd'}>
            {ch}
          </span>
        );
      })}
    </span>
  );
}

// ---------------------------------------------------------------- the results table that moves
/**
 * The candidates in a seat, largest first. When the count moves, the figures that changed flash
 * yellow with the change in share beside them, and a candidate who is overtaken slides down.
 */
export function ResultsTable({ g, s, live, all = true, compact }: { g: GameState; s: TSeat; live: boolean; all?: boolean; compact?: boolean }) {
  const rows = all ? s.cands : s.cands.slice(0, 3);
  const max = Math.max(1, ...s.cands.map((c) => c.pct));
  const called = s.status === 'called' || s.status === 'won';
  const total = s.cands.reduce((a, c) => a + c.votes, 0);
  // what changed since the last report
  const prev = useRef<Record<string, { votes: number; pct: number }>>({});
  const deltas = useRef<Record<string, { d: number; n: number }>>({});
  const bump = useRef(0);
  const last = prev.current;
  let changed = false;
  for (const c of s.cands) {
    const p = last[c.party];
    if (p && p.votes !== c.votes) {
      changed = true;
      deltas.current[c.party] = { d: c.pct - p.pct, n: bump.current + 1 };
    }
  }
  if (changed) bump.current++;
  prev.current = Object.fromEntries(s.cands.map((c) => [c.party, { votes: c.votes, pct: c.pct }]));
  // slide rows to their new places, only when the order changes (not when the page scrolls or reflows)
  const refs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const tops = useRef<Record<string, number>>({});
  const order = rows.map((c) => c.party).join('|');
  const lastOrder = useRef(order);
  useLayoutEffect(() => {
    const moved = lastOrder.current !== order;
    lastOrder.current = order;
    for (const c of rows) {
      const el = refs.current[c.party];
      if (!el) continue;
      const top = el.offsetTop;
      const was = tops.current[c.party];
      tops.current[c.party] = top;
      if (!moved || was === undefined || Math.abs(was - top) < 2) continue;
      el.style.transition = 'none';
      el.style.transform = `translateY(${was - top}px)`;
      el.style.zIndex = top < was ? '2' : '1';
      el.getBoundingClientRect();
      el.style.transition = 'transform .8s cubic-bezier(.25,.8,.25,1)';
      el.style.transform = 'translateY(0)';
      const done = () => {
        el.style.transition = '';
        el.style.transform = '';
        el.style.zIndex = '';
        el.removeEventListener('transitionend', done);
      };
      el.addEventListener('transitionend', done);
    }
  }, [order]);
  const seatPrev = (p: string) => s.prevCands?.find((x) => x.party === p)?.pct;
  return (
    <div className="tt-seat-box">
      <div className="tt-seat-in">
        <span>{live ? (s.status === 'awaiting' ? 'Awaiting results' : 'Latest results from just now') : 'Final results'}</span>
        <span>
          <b>{s.pctIn >= 95 ? '>95' : Math.round(s.pctIn)}% OF VOTES IN</b> <i className="tt-inbar"><i style={{ width: `${Math.min(100, s.pctIn)}%` }} /></i> <small>ETT</small>
        </span>
      </div>
      <table className={`tt-res ${compact ? 'compact' : ''}`}>
        <thead>
          <tr>
            <th>Candidate</th>
            <th>Party</th>
            <th className="r">Votes</th>
            <th className="r">Pct.</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((c, i) => {
            const per = c.personId ? g.people[c.personId] : undefined;
            const win = i === 0 && called && c.party === s.winner && !(s.tcp.length >= 2 && !JUR.mmp && !JUR.hareClark && !JUR.fptp);
            const dl = deltas.current[c.party];
            const fresh = live && dl && dl.n === bump.current;
            const was = seatPrev(c.party);
            const inc = !!per && s.member === per.id;
            return (
              <tr key={c.party} ref={(el) => (refs.current[c.party] = el)}>
                <td className={win ? 'tt-wincell' : ''} style={win ? { background: partyColor(g, c.party) } : undefined}>
                  <span className="tt-cand">
                    <i className="tt-cbar" style={{ background: partyColor(g, c.party) }} />
                    {per ? <Avatar spec={per.avatar} party={partyColor(g, c.party)} size={compact ? 28 : 34} rounded="circle" bare={win} /> : <span className="tt-noav" />}
                    <span>
                      {per ? fullName(per) : c.party === 'IND' ? 'Independent' : g.parties[c.party]?.short ?? c.party}
                      {inc ? '*' : ''}
                    </span>
                    {win && <Check color={partyColor(g, c.party)} bg="#fff" />}
                  </span>
                </td>
                <td className="tt-pty">{c.party === 'IND' ? 'Independent' : g.parties[c.party]?.short ?? c.party}</td>
                <td className="r num">
                  <span className="tt-fcell">{fresh && <i key={`v${bump.current}`} className="tt-flashbg" />}<Roll text={c.votes.toLocaleString()} /></span>
                </td>
                <td className="r num tt-pctcell">
                  {fresh && Math.abs(dl!.d) >= 0.05 && (
                    <span key={`d${bump.current}`} className="tt-delta" style={{ background: partyColor(g, c.party) }}>
                      {dl!.d > 0 ? '+' : '−'}
                      {Math.abs(dl!.d).toFixed(1)}%
                    </span>
                  )}
                  <b className="tt-fcell">{fresh && <i key={`p${bump.current}`} className="tt-flashbg" />}<span className="tt-num"><Roll text={c.pct.toFixed(1)} />{i === 0 && <span className="tt-pcts">%</span>}</span></b>
                </td>
                <td className="tt-pbar">
                  <i style={{ width: `${(c.pct / max) * 100}%`, background: partyColor(g, c.party) }} />
                </td>
              </tr>
            );
          })}
          <tr className="tt-tot">
            <td colSpan={2}>Total reported</td>
            <td className="r num">{total.toLocaleString()}</td>
            <td colSpan={2} />
          </tr>
        </tbody>
      </table>
      <div className="tt-incumb">*Sitting member</div>
    </div>
  );
}

/** The final two after preferences (instant-runoff seats). */
export function TcpBar({ g, s }: { g: GameState; s: TSeat }) {
  if (s.tcp.length < 2 || JUR.mmp || JUR.hareClark || JUR.fptp) return null;
  return (
    <div className="tt-tcp">
      <span className="tt-k">After preferences</span>
      <div className="tt-tcpbar">
        <i style={{ width: `${s.tcp[0].pct}%`, background: partyColor(g, s.tcp[0].party) }}>{abbr(g, s.tcp[0].party)} {s.tcp[0].pct.toFixed(1)}</i>
        <i style={{ width: `${s.tcp[1].pct}%`, background: partyColor(g, s.tcp[1].party) }}>{abbr(g, s.tcp[1].party)} {s.tcp[1].pct.toFixed(1)}</i>
        <em />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the dials
const CX = 120;
const CY = 112;
const polar = (r: number, a: number) => [CX + Math.cos(a) * r, CY - Math.sin(a) * r] as const;
const arc = (r0: number, r1: number, a0: number, a1: number) => {
  const [x0, y0] = polar(r1, a0);
  const [x1, y1] = polar(r1, a1);
  const [x2, y2] = polar(r0, a1);
  const [x3, y3] = polar(r0, a0);
  return `M${x0},${y0} A${r1},${r1} 0 0 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 0 0 ${x3},${y3} Z`;
};
/**
 * The chance of winning: seven bands from very likely one side to very likely the other.
 * `p` is the left side's chance (0..1). The labels name the sides (parties, blocs, or "hung").
 */
/**
 * A live needle's wobble: while the count is running the needle twitches inside its uncertainty, the
 * way the paper's does, and settles as the count completes. Returns an offset in -1..1.
 */
export function useWobble(on: boolean, key: unknown) {
  // a new reading only when new votes come in: the needle eases to it and stays there
  const [w, setW] = useState(0);
  const cur = useRef(0);
  useEffect(() => {
    if (!on) {
      cur.current = 0;
      setW(0);
      return;
    }
    const from = cur.current;
    const to = (Math.random() * 2 - 1) * 0.8;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      const e = 1 - Math.pow(1 - k, 3);
      cur.current = from + (to - from) * e;
      setW(cur.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [on, key]);
  return w;
}

export function ChanceDial({ p: p0, left, right, caption, title = 'Chance of winning', live, spread = 0, tick }: { p: number; left: string; right: string; caption: ReactNode; title?: string; live?: boolean; spread?: number; /** changes when new votes are counted */ tick?: unknown }) {
  const wob = useWobble(!!live && spread > 0.003, tick);
  const p = Math.max(0, Math.min(1, p0 + wob * spread));
  const bands = [
    ['VERY LIKELY', left, 0.55],
    ['LIKELY', left, 0.34],
    ['LEAN', left, 0.17],
    ['TOSSUP', '#9a9a9a', 0.1],
    ['LEAN', right, 0.17],
    ['LIKELY', right, 0.34],
    ['VERY LIKELY', right, 0.55],
  ] as const;
  // the needle: certain for the left side at the far left
  const a = Math.PI * Math.max(0, Math.min(1, p));
  const step = Math.PI / bands.length;
  const [nx, ny] = polar(100, a);
  const col = p >= 0.5 ? left : right;
  return (
    <div className="tt-dial">
      <b className="tt-gh">{title}</b>
      <svg viewBox="0 0 240 124">
        {bands.map(([txt, c, op], i) => {
          const a0 = Math.PI - i * step;
          const a1 = Math.PI - (i + 1) * step;
          const mid = (a0 + a1) / 2;
          const [tx, ty] = polar(76, mid);
          return (
            <g key={i}>
              <path d={arc(38, 104, a0, a1)} fill={mixHex(c, '#ffffff', 1 - op)} stroke="#fff" strokeWidth={1} />
              <text x={tx} y={ty} className="tt-dtxt" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${90 - (mid * 180) / Math.PI} ${tx} ${ty})`}>
                {/* two words go on two lines so they sit inside the band */}
                {txt.includes(' ') ? txt.split(' ').map((w, k) => <tspan key={k} x={tx} dy={k ? 8 : -4}>{w}</tspan>) : txt}
              </text>
            </g>
          );
        })}
        <line x1={CX} y1={CY} x2={nx} y2={ny} stroke={col} strokeWidth={4} strokeLinecap="round" className="tt-needle" />
        <circle cx={CX} cy={CY} r={9} fill={col} />
      </svg>
      <div className="tt-gcap">{caption}</div>
    </div>
  );
}
/** The estimated margin: a dial from +20 one side to +20 the other, with the likely range shaded. */
export function MarginDial({ m: m0, lo, hi, left, right, caption, title = 'Estimated margin', max = 20, live, tick }: { m: number; lo: number; hi: number; left: string; right: string; caption: ReactNode; title?: string; max?: number; live?: boolean; tick?: unknown }) {
  const half = Math.abs(hi - lo) / 2;
  const wob = useWobble(!!live && half > 0.05, tick);
  const m = m0 + wob * half * 0.8;
  const ang = (v: number) => Math.PI * (1 - (Math.max(-max, Math.min(max, -v)) + max) / (2 * max));
  const [nx, ny] = polar(98, ang(m));
  const col = m >= 0 ? left : right;
  const ticks = [];
  for (let t = -max; t <= max; t += max / (max % 4 === 0 ? 4 : max % 3 === 0 ? 3 : 2)) ticks.push(t);
  return (
    <div className="tt-dial">
      <b className="tt-gh">{title}</b>
      <svg viewBox="0 0 240 124">
        <path d={arc(0, 104, Math.PI, Math.PI / 2)} fill={mixHex(left, '#ffffff', 0.94)} />
        <path d={arc(0, 104, Math.PI / 2, 0)} fill={mixHex(right, '#ffffff', 0.94)} />
        <path d={arc(84, 104, ang(Math.max(lo, hi)), ang(Math.min(lo, hi)))} fill={col} opacity={0.22} />
        {ticks.map((t) => {
          const a = ang(t);
          const [x0, y0] = polar(104, a);
          const [x1, y1] = polar(t === 0 ? 84 : 96, a);
          const [lx, ly] = polar(114, a);
          return (
            <g key={t}>
              <line x1={x0} y1={y0} x2={x1} y2={y1} stroke={t === 0 ? '#333' : '#aaa'} strokeWidth={t === 0 ? 1.5 : 1} />
              {t !== 0 && <text x={lx} y={ly + 3} className="tt-dtick" textAnchor="middle" fill={t > 0 ? left : right}>+{Math.round(Math.abs(t) * 10) / 10 === Math.round(Math.abs(t)) ? Math.round(Math.abs(t)) : Math.abs(t).toFixed(1)}</text>}
            </g>
          );
        })}
        <path d={`M${polar(104, Math.PI)[0]},${CY} A104,104 0 0 1 ${polar(104, 0)[0]},${CY}`} fill="none" stroke="#bbb" />
        <line x1={CX} y1={CY} x2={nx} y2={ny} stroke={col} strokeWidth={4} strokeLinecap="round" className="tt-needle" />
        <circle cx={CX} cy={CY} r={9} fill={col} />
      </svg>
      <div className="tt-gcap">{caption}</div>
    </div>
  );
}

// ---------------------------------------------------------------- a map focused on one seat
export function FocusMap({ g, d, id, onPick, mode = 'result' }: { g: GameState; d: TimesData; id: string; onPick?: (id: string) => void; mode?: 'result' | 'lead' }) {
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const byId = useMemo(() => Object.fromEntries(d.seats.map((s) => [s.id, s])), [d]);
  const s = byId[id];
  const h = hover ? byId[hover.id] : undefined;
  const col = s?.winner ? partyColor(g, s.winner) : '#bbb';
  const lead = mode === 'lead';
  // size of lead: every seat a pale outline, with a circle on it as big as the leader's margin
  const bubbles = (key: string, w: number) => {
    if (!lead) return null;
    const items = d.seats
      .filter((x) => x.winner && x.status !== 'awaiting' && GEO_LABEL(x.id, key))
      .map((x) => ({ x, p: GEO_LABEL(x.id, key)!, r: w * (0.006 + 0.032 * Math.sqrt(Math.min(20, x.lead) / 20)) }))
      .sort((a, b) => b.r - a.r);
    return (
      <g className="tt-bubbles">
        {items.map(({ x, p, r }) => {
          const c = partyColor(g, x.winner!);
          return <circle key={x.id} cx={p[0]} cy={p[1]} r={r} fill={mixHex(c, '#ffffff', 0.55)} fillOpacity={0.78} stroke={shade(c, -12)} strokeWidth={x.id === id ? 2.4 : 1.1} vectorEffect="non-scaling-stroke" />;
        })}
      </g>
    );
  };
  return (
    <div className={`tt-focus ${lead ? 'lead' : ''}`}>
      <div className="wiki-seatmap tt-loc">
        <SeatLocator
          id={id}
          color={lead ? '#e2e2de' : s?.flip && s.winner ? flipBase(col) : col}
          fit={0.92}
          neighbourFill={(nid) => {
            if (lead) return '#f1f1ee';
            const n = byId[nid];
            if (!n?.winner || n.status === 'awaiting') return undefined;
            return mixHex(partyColor(g, n.winner), '#ffffff', 0.62);
          }}
          onHover={(nid, pos) => setHover(nid && pos ? { id: nid, ...pos } : null)}
          onPick={onPick}
          overlay={bubbles}
        />
      </div>
      {h && hover && <SeatTip g={g} s={h} x={hover.x} y={hover.y} />}
    </div>
  );
}
const GEO_LABEL = (id: string, key: string) => GEO.seats[id]?.label?.[key];
/** The hover card for a seat: its result, and in the shift map the change since last time. */
export function SeatTip({ g, s, x, y, shift, sub }: { g: GameState; s: TSeat; x: number; y: number; shift?: boolean | 'seat' | 'two'; /** a line under the name: a polling place's street address */ sub?: string }) {
  const right = JUR.mmp ? 'National' : 'Coalition';
  const called = s.status === 'called' || s.status === 'won';
  const pref = s.tcp.length >= 2 && !JUR.mmp && !JUR.hareClark && !JUR.fptp;
  const total = Math.max(1, s.votesCounted);
  const row = (party: string, personId: string | undefined, votes: number, pct: number, win: boolean) => {
    const per = personId ? g.people[personId] : undefined;
    const c = partyColor(g, party);
    return (
      <tr key={party} className={win ? 'win' : ''} style={win ? { background: c } : undefined}>
        <td>
          <span className="tt-sw" style={{ background: win ? '#fff' : c }} />
          {per ? per.last : party === 'IND' ? 'Independent' : abbr(g, party)}
          {per && per.id === s.member ? '*' : ''}
          {win && ' ✓'}
        </td>
        <td>{abbr(g, party)}</td>
        <td className="r">{votes.toLocaleString()}</td>
        <td className="r"><b>{pct.toFixed(0)}%</b></td>
      </tr>
    );
  };
  return (
    <div className="tt-tip" style={{ left: x + 14, top: y + 10, transform: y > 240 ? 'translateY(calc(-100% - 24px))' : undefined }}>
      <div className="tt-tip-h">
        <b>{s.name}</b>
        {s.winner && s.status !== 'awaiting' && <RatingChip g={g} s={s} called={called} />}
      </div>
      {sub && <div className="tt-tip-addr">{sub}</div>}
      {shift === 'seat' || (shift === true && s.shiftTo) ? (
        s.shiftTo && s.shiftBy !== undefined ? (
          <span style={{ color: partyColor(g, s.shiftTo), fontWeight: 700 }}>
            {s.shiftBy.toFixed(1)} pts more {s.shiftTo === 'IND' ? 'independent' : g.parties[s.shiftTo]?.short ?? s.shiftTo} than in the last election
          </span>
        ) : (
          <small>No comparison with last time</small>
        )
      ) : shift && s.shift !== undefined ? (
        <span style={{ color: s.shift >= 0 ? partyColor(g, 'ALP') : blocColor(g, 'COAL'), fontWeight: 700 }}>
          {Math.abs(s.shift).toFixed(1)} pts more {s.shift >= 0 ? (JUR.mmp ? 'Labour' : 'Labor') : right} than in the last election
        </span>
      ) : (
        <small>{s.area}{s.prev ? ` · held by ${g.parties[s.prev]?.short ?? s.prev}` : ''}</small>
      )}
      <table>
        <thead><tr><th>Candidate</th><th>Party</th><th className="r">Votes</th><th className="r">Pct.</th></tr></thead>
        <tbody>{s.cands.slice(0, 4).map((c) => row(c.party, c.personId, c.votes, c.pct, called && c.party === s.winner && !pref))}</tbody>
      </table>
      {pref && (
        <>
          <span className="tt-tip-k">After preferences</span>
          <table>
            <tbody>{s.tcp.slice(0, 2).map((t, i) => row(t.party, s.cands.find((c) => c.party === t.party)?.personId, Math.round((t.pct / 100) * total), t.pct, called && i === 0 && t.party === s.winner))}</tbody>
          </table>
        </>
      )}
      <div className="tt-tip-f">
        <small>{s.status === 'awaiting' ? 'Awaiting results' : `${s.pctIn >= 95 ? '>95' : Math.round(s.pctIn)}% of votes in`}</small>
        {s.member && <small>*Incumbent</small>}
      </div>
    </div>
  );
}

/** The final two after preferences, laid out like the first-preference table. */
export function TcpTable({ g, s, live = true }: { g: GameState; s: TSeat; live?: boolean }) {
  const called = s.status === 'called' || s.status === 'won';
  // optional preferential voting: only the ballots that reach one of the final two count in it
  const fin = s.rounds && s.rounds.length > 1 ? s.rounds[s.rounds.length - 1].counts : undefined;
  const first = s.rounds?.[0] ? Object.values(s.rounds[0].counts).reduce((a, b) => a + b, 0) : 0;
  const reach = fin && first && s.tcp.length >= 2 ? Math.min(1, ((fin[s.tcp[0].party] ?? 0) + (fin[s.tcp[1].party] ?? 0)) / first) : 1;
  const total = Math.max(1, s.votesCounted * (reach > 0.3 ? reach : 1));
  const rows = s.tcp.slice(0, 2).map((t) => ({ party: t.party, pct: t.pct, votes: Math.round((t.pct / 100) * total) }));
  // what moved since the last report: yellow flash, a +/- badge, and a slide if the lead changes hands
  const prev = useRef<Record<string, { votes: number; pct: number }>>({});
  const deltas = useRef<Record<string, { d: number; n: number }>>({});
  const bump = useRef(0);
  let changed = false;
  for (const r of rows) {
    const p = prev.current[r.party];
    if (p && p.votes !== r.votes) {
      changed = true;
      deltas.current[r.party] = { d: r.pct - p.pct, n: bump.current + 1 };
    }
  }
  if (changed) bump.current++;
  prev.current = Object.fromEntries(rows.map((r) => [r.party, { votes: r.votes, pct: r.pct }]));
  const refs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const tops = useRef<Record<string, number>>({});
  const order = rows.map((r) => r.party).join('|');
  const lastOrder = useRef(order);
  useLayoutEffect(() => {
    const moved = lastOrder.current !== order;
    lastOrder.current = order;
    for (const r of rows) {
      const el = refs.current[r.party];
      if (!el) continue;
      const top = el.offsetTop;
      const was = tops.current[r.party];
      tops.current[r.party] = top;
      if (!moved || was === undefined || Math.abs(was - top) < 2) continue;
      el.style.transition = 'none';
      el.style.transform = `translateY(${was - top}px)`;
      el.getBoundingClientRect();
      el.style.transition = 'transform .8s cubic-bezier(.25,.8,.25,1)';
      el.style.transform = 'translateY(0)';
    }
  }, [order]);
  if (s.tcp.length < 2 || JUR.mmp || JUR.hareClark || JUR.fptp) return null;
  return (
    <div className="tt-seat-box tt-tcpbox">
      <div className="tt-seat-in">
        <span>After preferences: {JUR.id === 'federal' || JUR.state ? 'two-candidate preferred count' : 'final two'}</span>
        <span>{called ? '' : 'Projected from the count so far'}</span>
      </div>
      <table className="tt-res compact">
        <thead><tr><th>Candidate</th><th>Party</th><th className="r">Votes</th><th className="r">Pct.</th><th /></tr></thead>
        <tbody>
          {rows.map((t, i) => {
            const pid = s.cands.find((c) => c.party === t.party)?.personId;
            const per = pid ? g.people[pid] : undefined;
            const win = i === 0 && called && t.party === s.winner;
            const c = partyColor(g, t.party);
            const dl = deltas.current[t.party];
            const fresh = live && !!dl && dl.n === bump.current;
            return (
              <tr key={t.party} ref={(el) => (refs.current[t.party] = el)} className={win ? 'tt-winrow' : ''} style={win ? { background: c } : undefined}>
                <td>
                  <span className="tt-cand">
                    <i className="tt-cbar" style={{ background: c }} />
                    {per ? <Avatar spec={per.avatar} party={c} size={28} rounded="circle" bare={win} /> : <span className="tt-noav" />}
                    <span>{per ? fullName(per) : t.party === 'IND' ? 'Independent' : g.parties[t.party]?.short ?? t.party}{per && per.id === s.member ? '*' : ''}</span>
                    {win && <Check color={c} bg="#fff" />}
                  </span>
                </td>
                <td className="tt-pty">{t.party === 'IND' ? 'Independent' : g.parties[t.party]?.short ?? t.party}</td>
                <td className="r num"><span className="tt-fcell">{fresh && <i key={`v${bump.current}`} className="tt-flashbg" />}<Roll text={t.votes.toLocaleString()} /></span></td>
                <td className="r num tt-pctcell">
                  {fresh && Math.abs(dl!.d) >= 0.05 && (
                    <span key={`d${bump.current}`} className="tt-delta" style={{ background: c }}>
                      {dl!.d > 0 ? '+' : '−'}
                      {Math.abs(dl!.d).toFixed(1)}%
                    </span>
                  )}
                  <b className="tt-fcell">{fresh && <i key={`p${bump.current}`} className="tt-flashbg" />}<span className="tt-num"><Roll text={t.pct.toFixed(1)} />{i === 0 && <span className="tt-pcts">%</span>}</span></b>
                </td>
                <td className="tt-pbar"><i style={{ width: `${t.pct}%`, background: win ? '#fff' : c }} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------- New Zealand blocs, with the unaligned between
/**
 * Under MMP the Left and Right are not the whole vote: parties that sit with neither
 * (a party the player founded, NZ First when it has gone its own way) are shown between them, each
 * in its own colour, with the minor parties and independents as Others.
 */
export function nzBlocSplit(g: GameState, prim: Record<string, number>) {
  const out = { L: 0, R: 0, O: 0, mid: {} as Record<string, number> };
  for (const [k0, v] of Object.entries(prim)) {
    if (!(v > 0)) continue;
    const k = k0 === 'COAL' ? 'LIB' : k0;
    if (k === 'OTH' || k === 'IND') out.O += v;
    else {
      const side = blocOfParty(k);
      if (side === 'left') out.L += v;
      else if (side === 'right') out.R += v;
      else out.mid[k] = (out.mid[k] ?? 0) + v;
    }
  }
  const t = out.L + out.R + out.O + Object.values(out.mid).reduce((a, b) => a + b, 0) || 1;
  out.L = (out.L / t) * 100;
  out.R = (out.R / t) * 100;
  out.O = (out.O / t) * 100;
  for (const k of Object.keys(out.mid)) out.mid[k] = (out.mid[k] / t) * 100;
  return out;
}
/** Seats each party holds in the House now (electorate and list). */
export function nzSeatsHeld(g: GameState) {
  const out: Record<string, number> = {};
  for (const x of Object.values(g.seats)) out[x.holder] = (out[x.holder] ?? 0) + 1;
  return out;
}
/** The unaligned parties worth a segment, in a fixed order for every row. */
export function nzMidKeys(g: GameState, rows: Record<string, number>[], seats?: Record<string, number>) {
  const tot: Record<string, number> = {};
  for (const r of rows) for (const [k, v] of Object.entries(nzBlocSplit(g, r).mid)) tot[k] = (tot[k] ?? 0) + v;
  // a party with no seat anywhere (on the list or in an electorate) is one of the Others
  const held = seats ?? nzSeatsHeld(g);
  return Object.keys(tot)
    .filter((k) => tot[k] / Math.max(1, rows.length) >= 0.5 && (held[k] ?? 0) > 0)
    .sort((a, b) => ((g.parties[a]?.econ ?? 0) + (g.parties[a]?.social ?? 0)) - ((g.parties[b]?.econ ?? 0) + (g.parties[b]?.social ?? 0)));
}
export function NzBlocBar({ g, prim, mids }: { g: GameState; prim: Record<string, number>; mids: string[] }) {
  const x = nzBlocSplit(g, prim);
  const other = x.O + Object.entries(x.mid).filter(([k]) => !mids.includes(k)).reduce((a, [, v]) => a + v, 0);
  const segs: [string, number, string, string][] = [
    ['L', x.L, partyColor(g, 'ALP'), 'Left'],
    ...mids.map((k) => [k, x.mid[k] ?? 0, partyColor(g, k), g.parties[k]?.short ?? k] as [string, number, string, string]),
    ['O', other, '#a3a3a3', 'Others'],
    ['R', x.R, partyColor(g, 'LIB'), 'Right'],
  ];
  return (
    <div className="tt-trbar multi">
      {segs.map(([k, v, c, n]) => (
        <i key={k} style={{ flex: `${Math.max(0.0001, v)} 1 0`, background: c }} title={`${n} ${v.toFixed(0)}%`}>
          {v >= 7 ? `${Math.round(v)}%` : ''}
        </i>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- voter trends, area by area
const short = (a: string) => {
  const code = Object.entries(STATE_NAMES).find(([, v]) => v === a)?.[0];
  if (code) return code;
  return a.replace(/^Greater /, '').replace(/^Regional /, 'Reg. ').slice(0, 12);
};
export function TrendsGrid({ g, d, a, b, aCol, bCol, aAbbr, bAbbr, part = 'demo' }: { g: GameState; d: TimesData; a: string; b: string; aCol: string; bCol: string; aAbbr: string; bAbbr: string; part?: 'demo' | 'groups' }) {
  const nz = !!JUR.mmp;
  const areas = useMemo(() => {
    const by: Record<string, TSeat[]> = {};
    for (const s of d.seats) if (s.votesCounted > 0) (by[s.area] = by[s.area] ?? []).push(s);
    return Object.entries(by)
      .filter(([, l]) => l.length >= 2)
      .sort((x, y) => y[1].length - x[1].length)
      .slice(0, 10)
      .map(([k, list]) => {
        const prim: Record<string, number> = {};
        let tot = 0;
        for (const s of list)
          for (const c of s.cands) {
            const bl = blocOf(c.party, g.parties);
            prim[bl] = (prim[bl] ?? 0) + c.votes;
            tot += c.votes;
          }
        for (const kk of Object.keys(prim)) prim[kk] = (prim[kk] / (tot || 1)) * 100;
        const secs = voterTrends(g, prim, list.map((s) => ({ id: s.id, pct: Object.fromEntries(s.cands.map((c) => [c.party, c.pct])), votes: s.votesCounted })), nz).filter((x) => x.title && !x.rows.some((r) => r.counted));
        // each area's own two-party figure, so the groups line up with its actual result
        const tw = twoPartyShare(prim, a, b);
        const actual = list.some((s) => s.tpp !== undefined) && a === 'ALP' && b === 'COAL' && !nz ? list.reduce((acc, s) => acc + (s.tpp ?? 50) * s.votesCounted, 0) / list.reduce((acc, s) => acc + s.votesCounted, 0) : tw;
        return { k, secs, off: actual - tw };
      });
  }, [d.counted, d.seats.length]);
  if (!areas.length) return <p className="tt-muted">State-by-state estimates appear once seats have counted.</p>;
  const isG = (t: string) => t.startsWith('Voter groups');
  const rows = areas[0].secs.filter((sec) => (part === 'groups') === isG(sec.title));
  return (
    <div className="tt-grid-wrap">
      <table className="tt-grid">
        <thead>
          <tr>
            <th />
            {areas.map((x) => <th key={x.k} title={x.k}>{short(x.k)}</th>)}
          </tr>
        </thead>
        {rows.map((sec, si) => (
          <tbody key={sec.title}>
            <tr className="tt-trh"><td colSpan={areas.length + 1}>{sec.title.replace(/^Voter groups: /, '')}</td></tr>
            {sec.rows.map((r, ri) => (
              <tr key={r.key}>
                <td>{r.label}<small>{Math.round(r.weight * 100)}%</small></td>
                {areas.map((x) => {
                  const row = x.secs.find((y) => y.title === sec.title)?.rows.find((y) => y.key === r.key);
                  if (!row) return <td key={x.k} />;
                  const v = Math.max(1, Math.min(99, twoPartyShare(row.primary, a, b) + x.off));
                  const mg = v - 50;
                  const c = Math.abs(mg) < 0.5 ? '#888' : mg > 0 ? aCol : bCol;
                  return (
                    <td key={x.k} className="tt-gcell" style={{ background: Math.abs(mg) < 0.5 ? '#eee' : mixHex(c, '#ffffff', Math.max(0.7, 0.93 - Math.abs(mg) / 120)), color: shade(c, -10) }}>
                      {Math.abs(mg) < 0.5 ? 'Even' : `${mg > 0 ? aAbbr : bAbbr}+${Math.abs(mg).toFixed(0)}`}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

/** Voter trends for one seat (modelled from the seat's own result and its make-up). */
export function SeatTrends({ g, s, pv, held }: { g: GameState; s: TSeat; a?: string; b?: string; aCol?: string; bCol?: string; aAbbr?: string; bAbbr?: string; /** New Zealand: read the electorate's party vote instead of its electorate vote */ pv?: Record<string, number>; /** seats each party is winning nationwide (a party with none is one of the Others) */ held?: Record<string, number> }) {
  const base: { party: string; pct: number }[] = pv ? Object.entries(pv).map(([party, pct]) => ({ party, pct })) : s.cands;
  // this seat's own estimate: its first preferences, split across its voters by group
  const secs: TrendSection[] = useMemo(() => {
    const prim: Record<string, number> = {};
    for (const c of base) {
      const bl = blocOf(c.party, g.parties);
      prim[bl] = (prim[bl] ?? 0) + c.pct;
    }
    return Object.keys(prim).length ? voterTrends(g, prim, [], !!JUR.mmp, s.id).filter((x) => !x.rows.some((r) => r.counted)) : [];
  }, [s.votesCounted, s.id, !!pv]);
  // two ways to read it: the generic two-party vote (Labor v Coalition), or the seat's own final two
  const t0 = s.tcp[0]?.party, t1 = s.tcp[1]?.party;
  const ca = t0 ? blocOf(t0, g.parties) : undefined, cb = t1 ? blocOf(t1, g.parties) : undefined;
  const canTcp = !!ca && !!cb && ca !== cb && !JUR.mmp;
  const classic = canTcp && ((ca === 'ALP' && cb === 'COAL') || (ca === 'COAL' && cb === 'ALP'));
  const [mode, setMode] = useState<'tpp' | 'tcp' | 'party'>(JUR.noTpp ? 'party' : canTcp && !classic ? 'tcp' : 'tpp');
  // party by party: the same groups, each split across every party standing, left to right
  const partySecs: TrendSection[] = useMemo(() => {
    const prim: Record<string, number> = {};
    for (const c of base) prim[c.party] = (prim[c.party] ?? 0) + c.pct;
    return Object.keys(prim).length ? voterTrends(g, prim, [], !!JUR.mmp, s.id).filter((x) => !x.rows.some((r) => r.counted)) : [];
  }, [s.votesCounted, s.id, !!pv]);
  const [part, setPart] = useSticky<'demo' | 'groups'>('trends.part', 'demo');
  if (!secs.length) return null;
  const keep = (list: TrendSection[]) => list.filter((sec) => !sec.title || (part === 'groups') === sec.title.startsWith('Voter groups'));
  const hasGroups = secs.some((sec) => sec.title.startsWith('Voter groups'));
  const partyPrim = (sec: TrendSection, key: string) => partySecs.find((x) => x.title === sec.title)?.rows.find((r) => r.key === key)?.primary ?? sec.rows.find((r) => r.key === key)?.primary ?? {};
  const lr = (k: string) => {
    const p = g.parties[k];
    if (!p || k === 'IND' || p.bloc === 'independent' || p.bloc === 'centre') return 0;
    return (p.econ ?? 0) + (p.social ?? 0);
  };
  const modeBar = (
    <div className="tt-trbar">
      {hasGroups && (
        <div className="tt-seg">
          <button className={part === 'demo' ? 'on' : ''} onClick={() => setPart('demo')}>Demographics</button>
          <button className={part === 'groups' ? 'on' : ''} onClick={() => setPart('groups')}>Voter Groups</button>
        </div>
      )}
      <div className="tt-seg">
        {canTcp && !classic && <button className={mode === 'tcp' ? 'on' : ''} onClick={() => setMode('tcp')}>2CP</button>}
        {!JUR.noTpp && <button className={mode === 'tpp' ? 'on' : ''} onClick={() => setMode('tpp')}>{JUR.mmp ? 'Blocs' : '2PP'}</button>}
        <button className={mode === 'party' ? 'on' : ''} onClick={() => setMode('party')}>Party</button>
      </div>
    </div>
  );
  if (mode === 'party' && partySecs.length) {
    const keys = Object.keys(partySecs[0].rows[0].primary).filter((k) => partySecs[0].rows[0].primary[k] > 0.5).sort((x, y) => lr(x) - lr(y));
    return (
      <>
        {modeBar}
        <table className="tt-tr compact tt-trp">
          <thead><tr><th /><th colSpan={2}>{keys.map((k) => <span key={k} className="tt-trp-k"><i style={{ background: partyColor(g, k) }} />{abbr(g, k)}</span>)}</th></tr></thead>
          {keep(partySecs).map((sec) => (
            <tbody key={sec.title || 'all'}>
              {sec.title && <tr className="tt-trh"><td colSpan={3}>{sec.title.replace(/^Voter groups: /, '')}</td></tr>}
              {sec.rows.map((r) => {
                const tot = keys.reduce((x, k) => x + (r.primary[k] ?? 0), 0) || 1;
                return (
                  <tr key={r.key}>
                    <td>{r.label}</td>
                    <td colSpan={2}>
                      <div className="tt-trbar multi">
                        {keys.map((k) => {
                          const v = ((r.primary[k] ?? 0) / tot) * 100;
                          return <i key={k} style={{ flex: `${Math.max(0.0001, v)} 1 0`, background: partyColor(g, k) }} title={`${abbr(g, k)} ${v.toFixed(0)}%`}>{v >= 9 ? Math.round(v) : ''}</i>;
                        })}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </>
    );
  }
  if (JUR.mmp) {
    const mids = nzMidKeys(g, secs.flatMap((sec) => sec.rows.map((r) => partyPrim(sec, r.key))), held);
    return (
      <>
        {modeBar}
        <table className="tt-tr compact tt-trp">
          <thead>
            <tr>
              <th />
              <th colSpan={2}>
                <span className="tt-trp-k"><i style={{ background: partyColor(g, 'ALP') }} />Left</span>
                {mids.map((k) => <span key={k} className="tt-trp-k"><i style={{ background: partyColor(g, k) }} />{g.parties[k]?.short ?? k}</span>)}
                <span className="tt-trp-k"><i style={{ background: '#a3a3a3' }} />Others</span>
                <span className="tt-trp-k"><i style={{ background: partyColor(g, 'LIB') }} />Right</span>
              </th>
            </tr>
          </thead>
          {keep(secs).map((sec) => (
            <tbody key={sec.title || 'all'}>
              {sec.title && <tr className="tt-trh"><td colSpan={3}>{sec.title.replace(/^Voter groups: /, '')}</td></tr>}
              {sec.rows.map((r) => (
                <tr key={r.key}>
                  <td>{r.label}</td>
                  <td colSpan={2}><NzBlocBar g={g} prim={partyPrim(sec, r.key)} mids={mids} /></td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </>
    );
  }
  const tcpMode = mode === 'tcp' && canTcp;
  const a = tcpMode ? ca! : 'ALP';
  const b = tcpMode ? cb! : 'COAL';
  const aCol = tcpMode ? partyColor(g, t0!) : blocColor(g, 'ALP');
  const bCol = tcpMode ? partyColor(g, t1!) : blocColor(g, 'COAL');
  const nameOf = (party: string) => {
    const pid = s.cands.find((c) => c.party === party)?.personId;
    return pid && g.people[pid] ? `${g.people[pid].last} (${abbr(g, party)})` : g.parties[party]?.short ?? party;
  };
  const aName = tcpMode ? nameOf(t0!) : blocName(g, 'ALP');
  const bName = tcpMode ? nameOf(t1!) : blocName(g, 'COAL');
  const aAbbr = tcpMode ? abbr(g, t0!) : blocAbbr('ALP');
  const bAbbr = tcpMode ? abbr(g, t1!) : blocAbbr('COAL');
  const nat = secs[0].rows[0].primary;
  const actual = tcpMode ? s.tcp[0].pct : s.tpp !== undefined ? s.tpp : twoPartyShare(nat, a, b);
  const off = actual - twoPartyShare(nat, a, b);
  return (
    <>
    {modeBar}
    <table className="tt-tr compact">
      <thead>
        <tr><th /><th>Margin</th><th style={{ color: aCol }}>{aName}</th><th style={{ color: bCol, textAlign: 'right' }}>{bName}</th></tr>
      </thead>
      {keep(secs).map((sec) => (
        <tbody key={sec.title || 'all'}>
          {sec.title && <tr className="tt-trh"><td colSpan={4}>{sec.title.replace(/^Voter groups: /, '')}</td></tr>}
          {sec.rows.map((r) => {
            const v = Math.max(1, Math.min(99, twoPartyShare(r.primary, a, b) + off));
            const mg = v - 50;
            return (
              <tr key={r.key}>
                <td>{r.label}</td>
                <td className="tt-mg" style={{ color: mg >= 0 ? aCol : bCol }}>{Math.abs(mg) < 0.5 ? 'Even' : `${mg >= 0 ? aAbbr : bAbbr}+${Math.abs(mg).toFixed(0)}`}</td>
                <td colSpan={2}>
                  <div className="tt-trbar">
                    <i style={{ width: `${v}%`, background: aCol }}>{Math.round(v)}%</i>
                    <i style={{ width: `${100 - v}%`, background: bCol }}>{Math.round(100 - v)}%</i>
                    <em />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      ))}
    </table>
    </>
  );
}

// ---------------------------------------------------------------- the states, sortable
type Col = 'area' | 'seats' | 'two' | 'swing' | 'gain' | string;
export function AreaTable({ g, d, a, b, onArea }: { g: GameState; d: TimesData; a: { parties: string[]; short: string; color: string }; b: { parties: string[]; short: string; color: string }; onArea?: (area: string) => void }) {
  const [sort, setSort] = useState<{ c: Col; dir: 1 | -1 }>({ c: 'seats', dir: -1 });
  // New Zealand: every party with seats in its own column, left to right
  const blocs = JUR.mmp ? ['ALP', 'GRN', 'TPM', 'ONP', 'ACTNZ', 'COAL'] : ['ALP', 'COAL', 'GRN', 'ONP', 'IND'];
  const order = JUR.mmp ? ['ALP', 'GRN', 'TPM', 'ONP', 'ACTNZ', 'COAL', 'IND', 'OTH'] : ['ALP', 'COAL', 'GRN', 'ONP', 'IND', 'OTH'];
  const rows = useMemo(() => {
    const by: Record<string, TSeat[]> = {};
    for (const s of d.seats) (by[s.area] = by[s.area] ?? []).push(s);
    return Object.entries(by).map(([k, list]) => {
      const v: Record<string, number> = {};
      const pv: Record<string, number> = {};
      let tot = 0;
      let ptot = 0;
      for (const s of list) {
        for (const c of s.cands) {
          const bl = blocOf(c.party, g.parties);
          v[bl] = (v[bl] ?? 0) + c.votes;
          tot += c.votes;
        }
        for (const c of s.prevCands ?? []) {
          const bl = blocOf(c.party, g.parties);
          pv[bl] = (pv[bl] ?? 0) + c.votes;
          ptot += c.votes;
        }
      }
      const pct = (m: Record<string, number>, t: number) => Object.fromEntries(Object.entries(m).map(([kk, x]) => [kk, (x / (t || 1)) * 100]));
      const prim = pct(v, tot);
      const prev = pct(pv, ptot);
      prim.OTH = Math.max(0, 100 - blocs.reduce((x, kk) => x + (prim[kk] ?? 0), 0));
      if (ptot) prev.OTH = Math.max(0, 100 - blocs.reduce((x, kk) => x + (prev[kk] ?? 0), 0));
      // the region's own two-party contest: its two largest blocs on the vote. Under MMP there are no
      // preferences: it is the Left's share of the Left and Right together, against the same last time
      const pair = Object.entries(prim).filter(([kk]) => kk !== 'OTH').sort((x, y) => y[1] - x[1]).slice(0, 2).map(([kk]) => kk);
      const sideSum = (m: Record<string, number>, side: 'left' | 'right') => Object.entries(m).filter(([kk]) => kk !== 'OTH' && kk !== 'IND' && blocOfParty(kk === 'COAL' ? 'LIB' : kk) === side).reduce((x, [, y]) => x + y, 0);
      const lrShare = (m: Record<string, number>) => {
        const l = sideSum(m, 'left');
        const r = sideSum(m, 'right');
        return l + r > 0 ? (l / (l + r)) * 100 : undefined;
      };
      const A = JUR.mmp ? 'L' : pair[0] ?? 'ALP';
      const B = JUR.mmp ? 'R' : pair[1] ?? 'COAL';
      const two = !tot ? undefined : JUR.mmp ? lrShare(prim) : twoPartyShare(prim, A, B);
      const twoPrev = !ptot ? undefined : JUR.mmp ? lrShare(prev) : twoPartyShare(prev, A, B);
      const done = list.filter((s) => s.winner && s.status !== 'awaiting');
      const tally = (pick: (s: TSeat) => string | undefined) => {
        const out: Record<string, number> = {};
        for (const s of done) {
          const p = pick(s);
          if (p) out[blocOf(p, g.parties)] = (out[blocOf(p, g.parties)] ?? 0) + 1;
        }
        return out;
      };
      const gains = tally((s) => (s.flip ? s.winner : undefined));
      const losses = tally((s) => (s.flip ? s.prev : undefined));
      const won = tally((s) => s.winner);
      return { area: k, seats: list.length, A, B, two, swing: two !== undefined && twoPrev !== undefined ? two - twoPrev : undefined, prim, prev, gains, losses, won, gainN: Object.values(gains).reduce((x, y) => x + y, 0), counted: list.reduce((acc, s) => acc + s.votesCounted, 0) / Math.max(1, list.reduce((acc, s) => acc + s.votesExpected, 0)) };
    });
  }, [d.counted, d.seats.length]);
  const val = (r: (typeof rows)[number], c: Col) => (c === 'area' ? r.area : c === 'seats' ? r.seats : c === 'two' ? r.two ?? 0 : c === 'swing' ? Math.abs(r.swing ?? 0) : c === 'gain' ? r.gainN : r.prim[c] ?? 0);
  const sorted = [...rows].sort((x, y) => {
    const vx = val(x, sort.c);
    const vy = val(y, sort.c);
    return (typeof vx === 'string' ? String(vx).localeCompare(String(vy)) : (vx as number) - (vy as number)) * sort.dir;
  });
  const head = (c: Col, label: ReactNode, cls = 'r') => (
    <th className={`${cls} tt-sort ${sort.c === c ? 'on' : ''}`} onClick={() => setSort({ c, dir: sort.c === c ? (-sort.dir as 1 | -1) : c === 'area' ? 1 : -1 })}>
      {label}{sort.c === c ? (sort.dir === -1 ? ' ▾' : ' ▴') : ''}
    </th>
  );
  const col = (k: string) => (k === 'OTH' ? '#8a8a8a' : k === 'L' ? partyColor(g, 'ALP') : k === 'R' ? partyColor(g, 'LIB') : blocColor(g, k));
  const ab = (k: string) => (k === 'OTH' ? 'OTH' : k === 'IND' ? 'IND' : k === 'L' || k === 'R' ? k : JUR.mmp ? abbr(g, k === 'COAL' ? 'LIB' : k) : blocAbbr(k));
  // a party with no votes anywhere (it stood nowhere) gets no column
  const shown = [...blocs, 'OTH'].filter((k) => k === 'ALP' || k === 'COAL' || rows.some((r) => (r.prim[k] ?? 0) >= 0.05));
  // first past the post in America: no two-party column, no two-party swing
  const twoCols = !JUR.noTpp;
  const chips = (m: Record<string, number>, sign: string) => {
    const e = order.filter((k) => m[k]);
    return e.length ? e.map((k) => <span key={k} style={{ color: col(k), fontWeight: 700, marginLeft: 4 }}>{sign}{m[k]} {ab(k)}</span>) : '—';
  };
  return (
    <div className="tt-areatable">
      <table className="tt-vt compact">
        <thead>
          <tr>
            {head('area', JUR.id === 'federal' ? 'State' : JUR.id === 'ca' ? 'Province' : 'Region', '')}
            {head('seats', 'Seats')}
            {twoCols && head('two', JUR.mmp ? <span title="The Left's share of the Left and Right party votes together (electorate vote here)">Bloc vote</span> : '2PP')}
            {twoCols && head('swing', 'Swing')}
            {shown.map((k) => head(k, <span style={{ color: col(k) }}>{ab(k)}</span>))}
            {head('gain', 'Gains')}
            <th className="r">Losses</th>
            <th className="r">Won</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const lead = r.two === undefined ? undefined : r.two >= 50 ? r.A : r.B;
            const to = r.swing === undefined ? undefined : r.swing >= 0 ? r.A : r.B;
            return (
              <tr key={r.area} onClick={() => onArea?.(r.area)} className={onArea ? 'tt-click' : ''}>
                <td><u>{r.area}</u><small className="tt-muted"> {Math.round(r.counted * 100)}% in</small></td>
                <td className="r num">{r.seats}</td>
                {twoCols && <td className="r num" style={{ color: lead ? col(lead) : undefined, fontWeight: 700 }}>{r.two === undefined ? '—' : `${ab(lead!)} ${Math.max(r.two, 100 - r.two).toFixed(1)}`}</td>}
                {twoCols && <td className="r num" style={{ color: to ? col(to) : undefined, fontWeight: 600 }}>{r.swing === undefined || Math.abs(r.swing) < 0.05 ? '—' : `${ab(to!)} +${Math.abs(r.swing).toFixed(1)}`}</td>}
                {shown.map((k) => {
                  const ch = Object.keys(r.prev).length && r.prev[k] !== undefined ? (r.prim[k] ?? 0) - r.prev[k] : undefined;
                  return (
                    <td key={k} className="r num">
                      {(r.prim[k] ?? 0).toFixed(1)}
                      {ch !== undefined && <small style={{ color: k === 'OTH' ? '#6b6b6b' : col(k), fontWeight: 600 }}> {ch >= 0 ? '+' : '−'}{Math.abs(ch).toFixed(1)}</small>}
                    </td>
                  );
                })}
                <td className="r num">{chips(r.gains, '+')}</td>
                <td className="r num">{chips(r.losses, '−')}</td>
                <td className="r num tt-won">
                  {order.filter((k) => r.won[k]).map((k, i) => (
                    <span key={k}>{i ? '–' : ''}<b style={{ color: col(k) }}>{r.won[k]}</b></span>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export const seatChanceOf = seatChance;
export { isCoalition, SEAT_BY_ID };

// ---------------------------------------------------------------- who a candidate is
/** How the paper describes a candidate: the sitting member, an MP from another seat, a senator,
 *  a former member, or a candidate. */
export function candDesc(g: GameState, s: TSeat, personId: string | undefined, party: string): string {
  const per = personId ? g.people[personId] : undefined;
  const pw = party === 'IND' ? 'independent' : g.parties[party]?.short ?? party;
  const an = (w: string) => (/^[AEIOU]/i.test(w) && !/^One\b|^Uni/i.test(w) ? 'an' : 'a');
  const upper = JUR.id === 'federal' ? 'senator' : JUR.state ? 'MLC' : 'member';
  if (!per) return `${an(pw)} ${pw} candidate`;
  if (per.id === s.member) {
    const was = per.formerParty && per.formerParty !== party ? `, formerly ${g.parties[per.formerParty]?.short ?? per.formerParty}` : '';
    return `the sitting ${pw} MP${was}`;
  }
  if (per.office && /Minister|Premier|Treasurer|Leader/.test(per.office) && per.seatId !== s.id) return `the ${pw} ${per.office}`;
  if (per.kind === 'politician' && per.seatId && per.seatId !== s.id && g.seats[per.seatId]?.memberId === per.id) return `the ${pw} MP for ${SEAT_BY_ID[per.seatId]?.name ?? per.seatId}`;
  if (per.senate) return `${an(pw)} ${pw} ${upper}`;
  if (per.history?.some((h) => /^Elected (as )?(the )?Member for|was elected (as )?Member for/i.test(h.text)) || (per.firstElected && per.kind !== 'candidate')) return `the former ${pw} MP`;
  return party === 'IND' ? 'an independent candidate' : `${an(pw)} ${pw} candidate`;
}

// ---------------------------------------------------------------- the race, set up
/** A few sentences that set up a seat's contest: who held it and how, what has happened to them since
 *  (a defection, a new party, a ministry, a faction), and who is challenging. */
export function raceSetup(g: GameState, s: TSeat, prevYear?: number, by?: { cause?: string }): string[] {
  const out: string[] = [];
  const pn = (p?: string) => (!p ? '' : p === 'IND' ? 'independent' : g.parties[p]?.short ?? p);
  const plural = (p: string) => {
    const n = g.parties[p]?.short ?? p;
    if (p === 'IND') return 'an independent';
    if (/s$/.test(n)) return `the ${n}`;
    if (/^(Labor|Labour)$/.test(n)) return n;
    if (/^(Liberal|National|Liberal National|Country Liberal)$/.test(n)) return `the ${n}s`;
    return n;
  };
  const me = g.player.personId;
  const nm = (id: string) => `${fullName(g.people[id])}${id === me ? ' (you)' : ''}`;
  const kind = `${seatKind().one} of ${s.electorate ?? s.name}`;
  // 1. why there is a by-election
  if (by) {
    const c = by.cause ?? '';
    const why = /died|death|passed away/i.test(c) ? 'the death of the sitting member' : /disqualif|section 44|ineligib/i.test(c) ? 'a disqualification' : /resign/i.test(c) ? 'a resignation' : 'a vacancy';
    out.push(c ? `By-election triggered by ${why}: ${c.replace(/\.?$/, '.')}` : `By-election triggered by ${why}.`);
  }
  // 2. what kind of seat it is
  if (s.prevMargin !== undefined && s.prevWinner) {
    const m = s.prevMargin;
    const rating = m < 5 ? 'marginal' : m < 10 ? 'fairly safe' : m < 15 ? 'safe' : 'very safe';
    out.push(`The ${kind} is a ${rating} seat, held by ${plural(s.prev)} on a margin of ${m.toFixed(1)}%${prevYear && !by ? ` from ${prevYear}` : ''}.`);
  }
  // 3. the holding side: the sitting member standing again, or the party's new candidate
  const m = s.member ? g.people[s.member] : undefined;
  const running = !!m && s.cands.some((c) => c.personId === m.id);
  if (m && running) {
    const party = m.party || 'IND';
    // what they are, said plainly: "is the Minister for Health and Leader of the Left Faction"
    const roles: string[] = [];
    const tc = (t: string) => t.replace(/\b\w/g, (c) => c.toUpperCase());
    if (m.office) roles.push(`the ${m.office}`);
    const org = g.partyOrg?.[party];
    if (org && m.faction && org.factionLeaders?.[m.faction] === m.id) roles.push(`Leader of the ${tc(m.faction)} Faction`);
    else if (org?.factionConvenors?.[m.faction]?.includes(m.id)) roles.push(`Convenor of the ${tc(m.faction)} Faction`);
    const moved = s.prevWinner && party !== s.prevWinner && s.prevWinner !== 'IND' ? `was elected for ${plural(s.prevWinner)} but now sits ${party === 'IND' ? 'as an independent' : `with ${plural(party)}`}, and ` : '';
    out.push(`The sitting member, ${nm(m.id)}, ${roles.length ? `is ${roles.join(' and ')}, and ` : ''}${moved}is standing again${party === 'IND' ? ' as an independent' : ` for ${plural(party)}`}.`);
    const ev = !by ? g.log.find((e) => e.kind === 'career' && e.people?.includes(m.id) && /left the|founded|joined|rejoined|lost the whip|defected/i.test(e.text)) : undefined;
    if (ev) out.push(`${ev.text.replace(/\.$/, '')} (${new Date(ev.date).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' })}).`);
  } else if (m && !by) out.push(`The sitting member, ${nm(m.id)}, is not recontesting, so the seat is open.`);
  const hold = running ? m!.party || 'IND' : s.prev;
  const all = (s.cands.length ? s.cands : s.prevCands ?? []).filter((c) => c.personId && c.personId !== s.member);
  const defender = !running && hold && hold !== 'IND' ? all.find((c) => c.party === hold) : undefined;
  if (defender) {
    const who = plural(hold);
    out.push(`${who.charAt(0).toUpperCase() + who.slice(1)}${/s$/.test(who) ? "'" : "'s"} candidate is ${nm(defender.personId!)}.`);
  }
  // 4. the two main challengers
  const ch = all.filter((c) => c !== defender && c.party !== hold).slice(0, 2).map((c) => c.party === 'IND' ? `${nm(c.personId!)}, an independent` : `${nm(c.personId!)} for ${plural(c.party)}`);
  if (ch.length) out.push(`${ch.length > 1 ? 'The main challengers are' : 'The main challenger is'} ${ch.join(' and ')}.`);
  return out;
}

// ---------------------------------------------------------------- the seat, as the count stands
/** The desk's running notes on one seat: the state of the count, first preferences against the
 *  final two, the swing against the national one, the big movers, and what is still to come. */
export function seatNotes(g: GameState, s: TSeat, d: TimesData): string[] {
  const out: string[] = [];
  const pn = (p?: string) => (!p ? '' : p === 'IND' ? 'the independent' : g.parties[p]?.short ?? p);
  const called = s.status === 'called' || s.status === 'won';
  const pl = (p?: string) => {
    const n = pn(p);
    return /s$/.test(n) ? `the ${n}` : /^(Liberal|National|Liberal National)$/.test(n) ? `the ${n}s` : n;
  };
  if (s.status === 'awaiting' || !s.winner) return [`No votes have been counted in ${s.name} yet. It was held by ${pn(s.prev)}${s.prevMargin !== undefined ? ` on a ${s.prevMargin.toFixed(1)}% margin` : ''}.`];
  const ns = d.live ? g.night?.seats[s.id] : undefined;
  const left = ns ? ns.booths.filter((b) => !b.reported) : [];
  out.push(
    called
      ? `Called for ${pl(s.winner)}${s.flip ? `, a gain from ${pl(s.prev)}` : ', a hold'}, with ${s.pctIn >= 95 ? 'more than 95' : Math.round(s.pctIn)}% of the vote counted.`
      : s.status === 'tooClose'
        ? `Too close to call: ${pl(s.winner)} ahead by a margin of ${s.lead.toFixed(1)}% with ${Math.round(s.pctIn)}% counted.`
        : `Ahead: ${pl(s.winner)}${s.flip ? `, on track to gain it from ${pl(s.prev)}` : ''}, on a margin of ${s.lead.toFixed(1)}% with ${Math.round(s.pctIn)}% counted. ${s.pctIn <= 20 ? 'It is too early to call.' : ''}`,
  );
  if (s.cands[0] && s.tcp[0] && s.cands[0].party !== s.tcp[0].party && !JUR.mmp && !JUR.fptp)
    out.push(`${pn(s.cands[0].party)} leads on first preferences (${s.cands[0].pct.toFixed(1)}%), but ${pn(s.tcp[0].party)} is ahead once preferences are distributed.`);
  if (!JUR.noTpp && s.tppSwing !== undefined && d.twoPrev !== undefined && d.two.classic) {
    const nat = d.two.pct - d.twoPrev;
    const sw = s.tppSwing;
    out.push(`The two-party swing here is ${Math.abs(sw).toFixed(1)}% to ${sw >= 0 ? 'Labor' : 'the Coalition'}, ${Math.abs(sw - nat) < 1 ? 'in line with' : Math.sign(sw) === Math.sign(nat) && Math.abs(sw) > Math.abs(nat) ? 'bigger than' : 'against the run of'} the ${JUR.state ? 'statewide' : 'national'} swing (${Math.abs(nat).toFixed(1)}% to ${nat >= 0 ? 'Labor' : 'the Coalition'}).`);
  }
  if (s.prevCands) {
    const moves = s.cands
      .map((c) => ({ p: c.party, d: c.pct - (s.prevCands!.find((x) => x.party === c.party)?.pct ?? 0) }))
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
      .filter((x) => Math.abs(x.d) >= 2)
      .slice(0, 2);
    if (moves.length) out.push(`Biggest movers on the primary vote: ${moves.map((x) => `${pn(x.p)} ${x.d > 0 ? 'up' : 'down'} ${Math.abs(x.d).toFixed(1)}`).join(', ')}.`);
  }
  if (left.length) {
    const post = left.filter((b) => b.kind === 'postal').length;
    const pre = left.filter((b) => b.kind === 'prepoll').length;
    out.push(`Still to report: ${left.length} ${JUR.mmp ? 'voting places and batches' : 'booths and batches'}, about ${left.reduce((a, b) => a + b.votes, 0).toLocaleString()} votes${pre ? `, including ${pre} ${JUR.mmp ? 'advance voting' : 'early voting'} centre${pre === 1 ? '' : 's'}` : ''}${post ? ` and ${post} ${JUR.mmp ? 'special' : 'postal'} batch${post === 1 ? '' : 'es'}` : ''}.${post && !JUR.mmp ? ' Postal votes usually lean to the Coalition.' : ''}`);
  }
  return out;
}

/** The count in a seat as short labelled rows: who leads and by how many votes, who held it, how much is
 *  counted, what is still to come, the swing and the biggest movers. */
export function countRows(g: GameState, s: TSeat, d: TimesData): { k: string; v: ReactNode; sub?: string }[] {
  const out: { k: string; v: ReactNode; sub?: string }[] = [];
  const pn = (p?: string) => (!p ? '' : p === 'IND' ? 'Independent' : g.parties[p]?.short ?? p);
  const col = (p?: string) => (p ? { color: partyColor(g, p), fontWeight: 700 } : undefined);
  const called = s.status === 'called' || s.status === 'won';
  const nameOf = (party: string) => {
    const c = s.cands.find((x) => x.party === party);
    const p = c?.personId ? g.people[c.personId] : undefined;
    return p ? fullName(p) : pn(party);
  };
  const held = s.prev ? (
    <>
      <span style={col(s.prev)}>{pn(s.prev)}</span>
      {s.prevMargin !== undefined ? `, ${Math.abs(s.prevMargin).toFixed(1)}% margin` : ''}
    </>
  ) : undefined;
  if (s.status === 'awaiting' || !s.winner) {
    out.push({ k: 'Status', v: 'No votes counted yet' });
    if (held) out.push({ k: 'Held by', v: held });
    return out;
  }
  out.push({
    k: 'Status',
    v: called ? (
      <>
        Called for <span style={col(s.winner)}>{pn(s.winner)}</span>
        {s.flip ? `, a gain from ${pn(s.prev)}` : ', a hold'}
      </>
    ) : s.status === 'tooClose' ? (
      <>Too close to call</>
    ) : (
      <>
        <span style={col(s.winner)}>{pn(s.winner)}</span> ahead{s.flip ? `, on track to gain it from ${pn(s.prev)}` : ''}
        {s.pctIn <= 20 ? ' · too early to call' : ''}
      </>
    ),
  });
  const two = s.tcp.length >= 2 ? s.tcp : [];
  const votes = tcpLeadVotes(s);
  if (two.length >= 2 && votes !== undefined) {
    out.push({
      k: called ? 'Won by' : 'Leads by',
      v: (
        <>
          <b>{nameOf(s.winner)}</b> (<span style={col(s.winner)}>{pn(s.winner)}</span>) by <b>{votes.toLocaleString()}</b> vote{votes === 1 ? '' : 's'}
        </>
      ),
      sub: `${Math.max(two[0].pct, two[1].pct).toFixed(1)}% to ${Math.min(two[0].pct, two[1].pct).toFixed(1)}% after preferences${d.live && !called && s.pctIn < 99.95 ? `, of ${s.votesCounted.toLocaleString()} counted` : ''}`,
    });
  }
  if (s.cands[0] && s.tcp[0] && s.cands[0].party !== s.tcp[0].party && !JUR.mmp && !JUR.fptp)
    out.push({ k: 'First preferences', v: <><span style={col(s.cands[0].party)}>{pn(s.cands[0].party)}</span> leads on {s.cands[0].pct.toFixed(1)}%</> });
  if (held) out.push({ k: 'Previously held', v: held });
  const ns = d.live ? g.night?.seats[s.id] : undefined;
  // once the count is done: how many turned out, from the formal vote and the seat's usual informal rate
  const turnoutRow = () => {
    const rec = [...g.elections].reverse().find((e) => e.seats[s.id] && e.date <= d.date);
    const inf = rec?.seats[s.id]?.informal ?? 4.5;
    const formal = s.votesCounted || s.votesExpected;
    const voted = Math.round(formal / (1 - inf / 100));
    const enrol = s.enrolment || SEAT_BY_ID[s.id]?.enrolment || voted;
    const t = Math.min(99, (voted / Math.max(1, enrol)) * 100);
    return {
      k: 'Turnout',
      v: (
        <>
          <b>{t.toFixed(1)}%</b> turnout, final figures
        </>
      ),
      sub: `${voted.toLocaleString()} votes cast of ${enrol.toLocaleString()} enrolled`,
    };
  };
  out.push({
    k: 'Counted',
    v: (
      <>
        <b>{s.pctIn >= 99.95 ? '100' : s.pctIn.toFixed(1)}%</b> of the expected vote
      </>
    ),
    sub: s.votesCounted ? `${s.votesCounted.toLocaleString()} of about ${Math.max(s.votesCounted, s.votesExpected).toLocaleString()} votes` : undefined,
  });
  if (ns) {
    const left = ns.booths.filter((b) => !b.reported);
    if (left.length) {
      const post = left.filter((b) => b.kind === 'postal').length;
      const pre = left.filter((b) => b.kind === 'prepoll').length;
      const ord = left.length - post - pre;
      const bits = [ord ? `${ord} ${JUR.mmp ? 'voting place' : 'booth'}${ord === 1 ? '' : 's'}` : '', pre ? `${pre} ${JUR.mmp ? 'advance' : 'early voting'} centre${pre === 1 ? '' : 's'}` : '', post ? `${post} ${JUR.mmp ? 'special' : 'postal'} batch${post === 1 ? '' : 'es'}` : ''].filter(Boolean);
      out.push({
        k: 'Still to count',
        v: (
          <>
            <b>{left.length}</b> to report, about <b>{left.reduce((a, b) => a + b.votes, 0).toLocaleString()}</b> votes
          </>
        ),
        sub: `${bits.join(', ')}${post && !JUR.mmp ? '. Postals usually lean to the Coalition' : ''}`,
      });
    } else out.push(turnoutRow());
  } else if (s.pctIn >= 99.95) out.push(turnoutRow());
  if (!JUR.noTpp && s.tppSwing !== undefined && d.twoPrev !== undefined && d.two.classic) {
    const nat = d.two.pct - d.twoPrev;
    const sw = s.tppSwing;
    const to = (x: number) => (x >= 0 ? 'Labor' : 'the Coalition');
    out.push({
      k: '2PP swing',
      v: (
        <>
          <b>{Math.abs(sw).toFixed(1)}%</b> to {to(sw)}
        </>
      ),
      sub: `${JUR.state ? 'Statewide' : 'Nationally'} ${Math.abs(nat).toFixed(1)}% to ${to(nat)}`,
    });
  }
  return out;
}

// ---------------------------------------------------------------- the distribution of preferences
/** The count after first preferences: the lowest candidate is excluded and their votes flow on, step by
 *  step, until two remain. Each step flashes the receiving candidates and shows what they gained. */
export function PrefFlow({ g, s, live }: { g: GameState; s: TSeat; live: boolean }) {
  // live: distribute the first preferences actually counted, then carry the seat's projected
  // two-candidate result through, so the first round is the count and the last is the 2CP
  const counted = live ? s.cands.map((c) => `${c.party}:${c.pct.toFixed(2)}`).join('|') : '';
  const rounds = useMemo(() => {
    const base = s.rounds ?? [];
    if (!live || s.cands.length < 2 || s.tcp.length < 2 || JUR.mmp || JUR.fptp || JUR.hareClark) return base;
    const prim = Object.fromEntries(s.cands.filter((c) => c.pct > 0).map((c) => [c.party, c.pct]));
    let r = seatOutcome(g, s.id, prim).rounds;
    const fin = r[r.length - 1]?.counts;
    const [ta, tb] = [s.tcp[0], s.tcp[1]];
    if (!fin || !(ta.party in fin) || !(tb.party in fin)) return base;
    const sum = fin[ta.party] + fin[tb.party];
    if (sum > 0) r = reconcileRounds(r, ta.party, tb.party, ta.pct - (fin[ta.party] / sum) * 100);
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counted, s.id, s.tcp[0]?.pct, s.tcp[0]?.party, live]);
  const [step, setStep] = useState(0);
  const last = Math.max(0, rounds.length - 1);
  const k = Math.min(step, last);
  // live: as the count moves, the shares at this distribution move too; flash what changed
  const seen = useRef<Record<string, number>>({});
  const moved = useRef<Record<string, { d: number; n: number }>>({});
  const bump = useRef(0);
  const total0 = rounds.length ? Object.values(rounds[0].counts).reduce((a, b) => a + b, 0) || 1 : 1;
  // shares are of the votes still in the count (exhausted ballots drop out), so the last
  // distribution reads exactly as the two-candidate result does
  const live0 = (r: number) => Object.values(rounds[r]?.counts ?? {}).reduce((a, b) => a + b, 0) || total0;
  const pct = (r: number, p: string) => ((rounds[r]?.counts[p] ?? 0) / live0(r)) * 100;
  if (rounds.length) {
    let ch = false;
    for (const p of Object.keys(rounds[k].counts)) {
      const key = `${k}:${p}`;
      const v = pct(k, p);
      const was = seen.current[key];
      if (was !== undefined && Math.abs(v - was) >= 0.05) {
        moved.current[p] = { d: v - was, n: bump.current + 1 };
        ch = true;
      }
      seen.current[key] = v;
    }
    if (ch) bump.current++;
  }
  if (rounds.length < 2 || JUR.mmp || JUR.fptp || JUR.hareClark) return null;
  const votes = (r: number, p: string) => Math.round(((rounds[r]?.counts[p] ?? 0) / total0) * Math.max(1, s.votesCounted));
  // when each candidate was excluded
  const outAt: Record<string, number> = {};
  rounds.forEach((r, i) => {
    if (r.excluded) outAt[r.excluded] = i;
  });
  const parties = Object.keys(rounds[0].counts);
  const alive = parties.filter((p) => outAt[p] === undefined || outAt[p] > k).sort((a, b) => pct(k, b) - pct(k, a));
  const gone = parties.filter((p) => outAt[p] !== undefined && outAt[p] <= k).sort((a, b) => outAt[b] - outAt[a]);
  const excludedNow = rounds[k].excluded;
  const next = rounds[k + 1]?.excluded;
  const exhausted = Math.max(0, 100 - (live0(k) / total0) * 100);
  const called = s.status === 'called' || s.status === 'won';
  const pid = (p: string) => s.cands.find((c) => c.party === p)?.personId;
  const label = (p: string) => {
    const per = pid(p) ? g.people[pid(p)!] : undefined;
    return per ? fullName(per) : p === 'IND' ? 'Independent' : g.parties[p]?.short ?? p;
  };
  return (
    <section className="tt-sp-sec tt-prefs">
      <div className="tt-sechead">
        <h4>Preference Distribution</h4>
        <small className="tt-muted">{live && s.status !== 'won' ? 'Projected from the count so far' : 'As counted'}</small>
      </div>
      <b className="tt-pf-sub">{k === 0 ? 'First preferences' : `Distribution ${k}${k === last ? ': the final two' : ''}`} <small className="tt-muted">· {k + 1} of {rounds.length}</small></b>
      <div className="tt-pf-ctl">
        <button onClick={() => setStep(Math.max(0, k - 1))} disabled={k === 0}>‹ Back</button>
        <button className="go" onClick={() => setStep(Math.min(last, k + 1))} disabled={k >= last}>
          {next ? `Distribution ${k + 1}: exclude ${label(next)} ›` : 'Final two'}
        </button>
        <button onClick={() => setStep(last)} disabled={k >= last}>Skip to final two</button>
        <button onClick={() => setStep(0)} disabled={k === 0}>Reset</button>
      </div>
      {excludedNow && (
        <p className="tt-sub">
          <b>{label(excludedNow)}</b> is excluded; their {votes(k - 1, excludedNow).toLocaleString()} votes are distributed to the remaining candidates by preference.
        </p>
      )}
      <table className="tt-res compact">
        <thead><tr><th>Candidate</th><th>Party</th><th className="r">Votes</th><th className="r">Pct.</th><th /></tr></thead>
        <tbody>
          {alive.map((p, i) => {
            const lv = moved.current[p];
            const liveNow = live && !!lv && lv.n === bump.current;
            const gain = liveNow ? lv!.d : k > 0 ? pct(k, p) - pct(k - 1, p) : 0;
            const fresh = liveNow || gain >= 0.05;
            const fk = liveNow ? `l${bump.current}` : `s${k}`;
            const c = partyColor(g, p);
            const win = k === last && i === 0 && called && p === s.winner;
            const per = pid(p) ? g.people[pid(p)!] : undefined;
            return (
              <tr key={p} className={win ? 'tt-winrow' : ''} style={win ? { background: c } : undefined}>
                <td>
                  <span className="tt-cand">
                    <i className="tt-cbar" style={{ background: c }} />
                    {per ? <Avatar spec={per.avatar} party={c} size={26} rounded="circle" bare={win} /> : <span className="tt-noav" />}
                    <span>{label(p)}{per && per.id === s.member ? '*' : ''}</span>
                    {win && <Check color={c} bg="#fff" />}
                  </span>
                </td>
                <td className="tt-pty">{p === 'IND' ? 'Independent' : g.parties[p]?.short ?? p}</td>
                <td className="r num"><span className="tt-fcell">{fresh && <i key={`v${fk}`} className="tt-flashbg" />}<Roll text={votes(k, p).toLocaleString()} /></span></td>
                <td className="r num tt-pctcell">
                  {fresh && Math.abs(gain) >= 0.05 && <span key={`d${fk}`} className="tt-delta" style={{ background: c }}>{gain > 0 ? '+' : '−'}{Math.abs(gain).toFixed(1)}%</span>}
                  <b className="tt-fcell">{fresh && <i key={`p${fk}`} className="tt-flashbg" />}<span className="tt-num"><Roll text={pct(k, p).toFixed(1)} />{i === 0 && <span className="tt-pcts">%</span>}</span></b>
                </td>
                <td className="tt-pbar"><i style={{ width: `${pct(k, p)}%`, background: win ? '#fff' : c, transition: 'width .6s' }} /></td>
              </tr>
            );
          })}
          {gone.map((p) => (
            <tr key={p} className="tt-pf-out">
              <td><span className="tt-cand"><i className="tt-cbar" style={{ background: partyColor(g, p) }} /><span className="tt-noav" /><span>{label(p)}</span></span></td>
              <td className="tt-pty">{p === 'IND' ? 'Independent' : g.parties[p]?.short ?? p}</td>
              <td className="r tt-muted" colSpan={3}>Excluded · Distribution {outAt[p]}</td>
            </tr>
          ))}
          {exhausted >= 0.05 && (
            <tr className="tt-pf-out"><td colSpan={2}>Exhausted (no further preference)</td><td className="r num">{Math.round((exhausted / 100) * s.votesCounted).toLocaleString()}</td><td className="r num tt-muted">{exhausted.toFixed(1)}% of all</td><td /></tr>
          )}
        </tbody>
      </table>
    </section>
  );
}

// ---------------------------------------------------------------- titles for the well known
/** A high-profile member's title as the paper writes it before their name: "Prime Minister",
 *  "Opposition Leader", "Greens Leader", "Minister for Health". Undefined for a backbencher. */
export function roleOf(g: GameState, personId?: string): string | undefined {
  const per = personId ? g.people[personId] : undefined;
  if (!per) return undefined;
  const head = JUR.mmp ? 'Prime Minister' : JUR.state ? (JUR.territory ? 'Chief Minister' : 'Premier') : 'Prime Minister';
  if (per.id === g.government.pmId) return head;
  if (per.id === g.government.oppLeaderId) return 'Opposition Leader';
  const led = Object.entries(g.leaders ?? {}).find(([, id]) => id === per.id)?.[0];
  if (led && led !== 'IND') return `${g.parties[led]?.short ?? led} Leader`;
  if (per.office && /Minister|Treasurer|Attorney|Deputy|Leader|Whip|Speaker/.test(per.office)) return per.office;
  return undefined;
}
/** "Prime Minister Shane Murray is re-elected in Robertson", or the plain form for everyone else, and
 *  who was defeated if they were someone. */
export function winLine(g: GameState, s: TSeat, personId: string | undefined, party: string): { who: string; rest: string } {
  const per = personId ? g.people[personId] : undefined;
  const role = roleOf(g, personId);
  const prevParty = g.parties[s.prev]?.short ?? s.prev;
  const who = per ? (role ? `${role} ${fullName(per)}` : `${fullName(per)}, ${candDesc(g, s, per.id, party)},`) : g.parties[party]?.short ?? party;
  let rest = s.flip ? `wins ${s.name}, gaining it from ${prevParty}` : per && per.id === s.member ? `is re-elected in ${s.name}` : `wins ${s.name}`;
  const lost = s.member && s.member !== personId ? roleOf(g, s.member) : undefined;
  if (lost && s.cands.some((c) => c.personId === s.member)) rest += `, defeating ${lost} ${fullName(g.people[s.member!])}`;
  return { who, rest };
}

/** A party colour made readable as text on a pale chip: darkened, and near-black for bright yellows. */
export function inkOf(hex: string) {
  const h = hex.replace('#', '');
  if (h.length !== 6) return '#333';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  if (lum > 170) return '#2b2b2b';
  return mixHex(hex, '#000000', lum > 120 ? 0.42 : 0.22);
}

/**
 * The race rating, as the paper's forecast has it: a small gauge whose needle leans toward the side
 * ahead (straight up for a tossup), then Lean, Likely or Very likely and the party. A called seat
 * needs no rating; only a gain is flagged.
 */
export function RatingChip({ g, s, called }: { g: GameState; s: TSeat; called: boolean }) {
  const col = partyColor(g, s.winner!);
  const ab = abbr(g, s.winner!);
  if (called) {
    if (!s.flip) return null;
    return (
      <span className="tt-rating gain" style={{ background: flipCss(col, 3), color: '#fff' }}>{ab} GAIN</span>
    );
  }
  const p = seatChance(s);
  const tier = p < 0.6 ? 0 : p < 0.75 ? 1 : p < 0.9 ? 2 : 3;
  const label = tier === 0 ? 'TOSSUP' : `${['', 'LEAN', 'LIKELY', 'VERY LIKELY'][tier]} ${ab}`;
  const left = ['ALP', 'GRN'].includes(blocOf(s.winner!, g.parties));
  const ang = tier === 0 ? 0 : (left ? -1 : 1) * [0, 25, 50, 75][tier];
  const ink = tier === 0 ? '#6b6b6b' : inkOf(col);
  const bg = tier === 0 ? '#f0f0f0' : mixHex(col, '#ffffff', 0.86);
  return (
    <span className="tt-rating" style={{ background: bg, color: ink }}>
      <svg width="20" height="12" viewBox="0 0 20 12" aria-hidden="true">
        <path d="M1,11 A9,9 0 0 1 19,11 Z" fill={tier === 0 ? '#ffffff' : mixHex(col, '#ffffff', 0.6)} stroke={ink} strokeOpacity={0.35} strokeWidth="0.8" />
        <g transform={`rotate(${ang} 10 11)`}>
          <path d="M9.2,11 L10,2.2 L10.8,11 Z" fill={ink} />
        </g>
        <circle cx="10" cy="11" r="1.6" fill={ink} />
      </svg>
      {label}
    </span>
  );
}
