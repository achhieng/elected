import { useLayoutEffect, useRef, useState } from 'react';
import type { GameState } from '../engine/types';
import { SEAT_BY_ID } from '../engine/model';
import { fullName } from '../engine/people';

import { PARTY_ABBR } from '../data/parties';
import { JUR } from '../engine/jur';
export const ABBR = PARTY_ABBR;
/** New Zealand's party codes (Labour is LAB, National NAT, NZ First NZF). */
const NZ_CODES: Record<string, string> = { LIB: 'NAT', ALP: 'LAB', GRN: 'GRN', ACTNZ: 'ACT', ONP: 'NZF', TPM: 'TPM', TOPNZ: 'TOP', NZL: 'LOY', IND: 'IND', OTH: 'OTH' };
/** A party founded in the game: its initials ("New Democrats" → ND), or the first three letters of a one-word name. */
export const customAbbr = (short: string, name?: string) => {
  if (/^[A-Z0-9]{2,4}$/.test(short)) return short;
  const words = (w: string) => w.replace(/\b(the|of|and|for|party)\b/gi, ' ').split(/[\s\-–]+/).filter(Boolean);
  const sw = words(short);
  const nw = words(name ?? short);
  const pick = sw.length >= 2 ? sw : nw.length >= 2 ? nw : sw;
  return (pick.length >= 2 ? pick.map((x) => x[0]).join('').slice(0, 3) : (pick[0] ?? short).slice(0, 3)).toUpperCase();
};
export const abbr = (g: GameState, p: string) => g.parties[p]?.abbr ?? (JUR.mmp ? NZ_CODES[p] : undefined) ?? ABBR[p] ?? (g.parties[p]?.custom ? customAbbr(g.parties[p].short, g.parties[p].name) : (g.parties[p]?.short ?? p).slice(0, 3).toUpperCase());

export interface SeatCardRow {
  party: string;
  personId?: string;
  votes: number;
  pct: number;
}

/** Hover card: primary votes and the two-candidate count for one seat. */
export function SeatCard({ g, seatId, primaries, tcp, note, x, y, dark }: { g: GameState; seatId: string; primaries: SeatCardRow[]; tcp: SeatCardRow[]; note?: string; x?: number; y?: number; dark?: boolean }) {
  const d = SEAT_BY_ID[seatId];
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.offsetParent as HTMLElement | null;
    if (!el || !host || x === undefined || y === undefined) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let left = x + 18;
    if (left + w > host.clientWidth - 8) left = x - 18 - w;
    left = Math.max(8, Math.min(left, host.clientWidth - w - 8));
    let top = y - 20;
    if (top + h > host.clientHeight - 8) top = host.clientHeight - h - 8;
    setPos({ left, top: Math.max(8, top) });
  }, [x, y, seatId]);
  const style = x !== undefined && y !== undefined ? (pos ?? { left: x + 18, top: y - 20, visibility: 'hidden' as const }) : undefined;
  const lead = primaries[0]?.party;
  return (
    <div ref={ref} className={`seatcard ${dark ? 'dark' : ''}`} style={style} role="status">
      <div className="seatcard-title">
        {d.name} <span>{d.state}</span>
      </div>
      {primaries.slice(0, 6).map((r) => (
        <Row key={r.party} g={g} r={r} bold={r.party === lead} />
      ))}
      {tcp.length === 2 && (
        <>
          <div className="seatcard-rule" />
          {tcp.map((r) => (
            <Row key={'t' + r.party} g={g} r={r} bold={r === tcp[0]} />
          ))}
        </>
      )}
      {note && <div className="seatcard-note">{note}</div>}
    </div>
  );
}

function Row({ g, r, bold }: { g: GameState; r: SeatCardRow; bold?: boolean }) {
  const c = g.parties[r.party]?.color ?? '#8a8f98';
  const p = r.personId ? g.people[r.personId] : undefined;
  return (
    <div className="seatcard-row">
      <div className="seatcard-line">
        <span className="sq" style={{ background: c }} />
        <span className={`nm ${bold ? 'b' : ''}`}>{g.parties[r.party]?.short ?? r.party}</span>
        <span className="cand">{p ? fullName(p) : ''}</span>
        <span className="v num">{r.votes.toLocaleString()}</span>
        <span className="pc num" style={{ color: c }}>
          {r.pct.toFixed(1)}%
        </span>
      </div>
      <div className="seatcard-bar">
        <i style={{ width: `${Math.min(100, r.pct)}%`, background: c }} />
      </div>
    </div>
  );
}

export interface ListCardRow {
  party: string;
  votes: number;
  pct: number;
  seats: number;
}
export interface ListCardBloc {
  name: string;
  color: string;
  votes: number;
  pct: number;
  seats: number;
}

/**
 * Hover card for a multi-member constituency: the blocs first (seats, votes, share), then every
 * party on the count with its seats, votes and share. Used wherever seats are shared out by
 * proportional representation.
 */
export function ListSeatCard({ g, title, sub, blocs, rows, note, x, y, dark }: { g: GameState; title: string; sub?: string; blocs: ListCardBloc[]; rows: ListCardRow[]; note?: string; x?: number; y?: number; dark?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.offsetParent as HTMLElement | null;
    if (!el || !host || x === undefined || y === undefined) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let left = x + 18;
    if (left + w > host.clientWidth - 8) left = x - 18 - w;
    left = Math.max(8, Math.min(left, host.clientWidth - w - 8));
    let top = y - 20;
    if (top + h > host.clientHeight - 8) top = host.clientHeight - h - 8;
    setPos({ left, top: Math.max(8, top) });
  }, [x, y, title, rows.length]);
  const style = x !== undefined && y !== undefined ? (pos ?? { left: x + 18, top: y - 20, visibility: 'hidden' as const }) : undefined;
  const max = Math.max(1, ...rows.map((r) => r.pct));
  const maxB = Math.max(1, ...blocs.map((b) => b.pct));
  return (
    <div ref={ref} className={`seatcard listcard ${dark ? 'dark' : ''}`} style={style} role="status">
      <div className="seatcard-title">
        {title} {sub && <span>{sub}</span>}
      </div>
      <div className="lc-head">
        <span />
        <span className="grow" />
        <span className="lc-s">Seats</span>
        <span className="lc-v">Votes</span>
        <span className="lc-p">Share</span>
      </div>
      {blocs.map((b) => (
        <div key={b.name} className="lc-row bloc">
          <span className="sq round" style={{ background: b.color }} />
          <span className="grow lc-n">{b.name}</span>
          <b className="lc-s num">{b.seats}</b>
          <span className="lc-v num">{Math.round(b.votes).toLocaleString()}</span>
          <b className="lc-p num">{b.pct.toFixed(1)}%</b>
          <i className="lc-bar"><i style={{ width: `${(b.pct / maxB) * 100}%`, background: b.color }} /></i>
        </div>
      ))}
      {blocs.length > 0 && <div className="seatcard-rule" />}
      {rows.map((r, i) => {
        const c = g.parties[r.party]?.color ?? '#8a8f98';
        return (
          <div key={r.party} className={`lc-row ${i === 0 ? 'top' : ''}`}>
            <span className="lc-ab" style={{ background: c, color: readable(c) }}>{abbr(g, r.party)}</span>
            <span className="grow lc-n">{r.party === 'IND' ? 'Independents' : r.party === 'OTH' ? 'Others' : g.parties[r.party]?.short ?? r.party}</span>
            <b className="lc-s num">{r.seats || ''}</b>
            <span className="lc-v num">{Math.round(r.votes).toLocaleString()}</span>
            <b className="lc-p num" style={{ color: dark ? undefined : shadeFor(c) }}>{r.pct.toFixed(1)}%</b>
            <i className="lc-bar"><i style={{ width: `${(r.pct / max) * 100}%`, background: c }} /></i>
          </div>
        );
      })}
      {note && <div className="seatcard-note">{note}</div>}
    </div>
  );
}
/** Black or white, whichever reads on the colour. */
function readable(hex: string) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  if (!m) return '#fff';
  const [r, gg, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16));
  return r * 0.299 + gg * 0.587 + b * 0.114 > 165 ? '#15201c' : '#fff';
}
/** A light party colour is darkened for figures on a white card. */
function shadeFor(hex: string) {
  return readable(hex) === '#fff' ? hex : '#15201c';
}
