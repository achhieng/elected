// Wikipedia-style national results: party table with the Coalition grouped,
// a hemicycle, and the leaders' infobox.
import { Fragment, useState, type ReactNode } from 'react';
import { GeoMap } from './GeoMap';
import { useStore } from '../store';
import { partyColor, hemicyclePoints } from './common';
import { Avatar } from './Avatar';
import { SEATS, SEAT_BY_ID, MAJORITY } from '../engine/model';
import { JUR, COAL_NAME, coalParty } from '../engine/jur';
import { seatOrder, MMP_THRESHOLD } from '../engine/mmp';
import { fullName } from '../engine/people';
import { isCoalition } from '../data/parties';
import type { ElectionRecord, GameState } from '../engine/types';

export interface PartyRow {
  key: string;
  /** MMP: electorate seats and list seats */
  split?: [number, number];
  party?: string; // game party id (link + colour)
  name: string;
  color: string;
  votes: number;
  pct: number;
  swing?: number;
  seats: number;
  change?: number;
  sub?: PartyRow[];
}

/** Official AEC House of Representatives figures for 2025 (seat changes vs 2022). */
const OFFICIAL_2025: { party?: string; name: string; color?: string; votes: number; pct: number; swing: number; seats: number; change: number }[] = [
  { party: 'ALP', name: 'Labor', votes: 5354138, pct: 34.56, swing: 1.98, seats: 94, change: 17 },
  { party: 'LIB', name: 'Liberal', votes: 3205216, pct: 20.69, swing: -3.2, seats: 18, change: -9 },
  { party: 'LNP', name: 'Liberal National Party', votes: 1099623, pct: 7.1, swing: -0.9, seats: 16, change: -5 },
  { party: 'NAT', name: 'Nationals', votes: 588778, pct: 3.8, swing: 0.2, seats: 9, change: -1 },
  { party: 'CLP', name: 'Country Liberal (NT)', votes: 35785, pct: 0.23, swing: 0.03, seats: 0, change: 0 },
  { party: 'GRN', name: 'Greens', votes: 1889977, pct: 12.2, swing: -0.05, seats: 1, change: -3 },
  { party: 'ONP', name: 'One Nation', votes: 991814, pct: 6.4, swing: 1.44, seats: 0, change: 0 },
  { party: 'TOP', name: 'Trumpet of Patriots', color: '#d8b02c', votes: 296076, pct: 1.91, swing: 1.52, seats: 0, change: 0 },
  { party: 'FF', name: 'Family First', color: '#3a78b5', votes: 273681, pct: 1.77, swing: 1.77, seats: 0, change: 0 },
  { party: 'LCA', name: 'Legalise Cannabis', color: '#4caf50', votes: 186335, pct: 1.2, swing: 1.16, seats: 0, change: 0 },
  { party: 'LBT', name: 'Libertarian', color: '#e6a817', votes: 83474, pct: 0.54, swing: -1.19, seats: 0, change: 0 },
  { party: 'PF', name: 'People First', color: '#7a4ea3', votes: 71892, pct: 0.46, swing: 0.46, seats: 0, change: 0 },
  { party: 'KAP', name: "Katter's Australian", votes: 51775, pct: 0.33, swing: -0.05, seats: 1, change: 0 },
  { party: 'CA', name: 'Centre Alliance', votes: 37453, pct: 0.24, swing: -0.01, seats: 1, change: 0 },
  { party: 'AJP', name: 'Animal Justice', color: '#2b6f6b', votes: 35312, pct: 0.23, swing: -0.37, seats: 0, change: 0 },
  { party: 'ACP', name: 'Christians', color: '#5b6fa8', votes: 31365, pct: 0.2, swing: 0.06, seats: 0, change: 0 },
  { party: 'SFF', name: 'Shooters, Fishers, Farmers', color: '#8a6d3b', votes: 26968, pct: 0.17, swing: 0.04, seats: 0, change: 0 },
  { party: 'SOC', name: 'The Socialists', color: '#1a1a1a', votes: 23652, pct: 0.15, swing: -0.04, seats: 0, change: 0 },
  { party: 'CIT', name: 'Citizens', color: '#6d6d6d', votes: 20770, pct: 0.13, swing: 0.1, seats: 0, change: 0 },
  { party: 'IND', name: 'Independents', votes: 1126051, pct: 7.27, swing: 1.98, seats: 10, change: 0 },
];
const OFFICIAL_FORMAL_2025 = Math.round(5354138 / 0.3456);
export const SEATS_2022: Record<string, number> = { ALP: 77, LIB: 27, LNP: 21, NAT: 10, CLP: 0, GRN: 4, IND: 10, KAP: 1, CA: 1, ONP: 0 };

/** Party vote shares (%) and seats for an election, by game party id. */
/** The AEC's 2025 national table (the 2022 record, on the 2025 boundaries, is totalled from its seats). */
const official2025 = (e: ElectionRecord) => e.real && !JUR.state && e.date >= '2025-05-03';

export function partyTotals(e: ElectionRecord): { votes: Record<string, number>; pct: Record<string, number>; total: number } {
  if (official2025(e)) {
    const votes: Record<string, number> = {};
    const pct: Record<string, number> = {};
    for (const r of OFFICIAL_2025) {
      const k = r.party ?? 'OTH';
      votes[k] = (votes[k] ?? 0) + r.votes;
      pct[k] = (pct[k] ?? 0) + r.pct;
    }
    return { votes, pct, total: OFFICIAL_FORMAL_2025 };
  }
  const votes: Record<string, number> = {};
  let total = 0;
  for (const r of Object.values(e.seats))
    for (const c of r.candidates) {
      votes[c.party] = (votes[c.party] ?? 0) + c.votes;
      total += c.votes;
    }
  // MMP: the party vote decides the seats, so it is the party vote that is reported
  if (JUR.mmp) {
    const pv: Record<string, number> = {};
    for (const [k, v] of Object.entries(e.primary)) if (v > 0) pv[k === 'COAL' ? 'LIB' : k] = v;
    // the official figures stand as published (they include parties folded into 'others')
    const t = e.real ? 100 : Object.values(pv).reduce((a, b) => a + b, 0) || 1;
    for (const k of Object.keys(votes)) delete votes[k];
    // the 2023 count: 2,850,804 valid party votes
    const pvTotal = e.real ? 2850804 : total;
    for (const [k, v] of Object.entries(pv)) votes[k] = Math.round((v / t) * pvTotal);
    return { votes, pct: Object.fromEntries(Object.entries(pv).map(([k, v]) => [k, (v / t) * 100])), total: pvTotal };
  }
  const pct = Object.fromEntries(Object.entries(votes).map(([p, v]) => [p, (v / total) * 100]));
  return { votes, pct, total };
}

/** MMP: a party's electorate and list seats at an election (from its record, or counted from the seats). */
function mmpSplit(e: ElectionRecord, p: string): [number, number] {
  if (e.mmp) return [e.mmp.electorates[p] ?? 0, e.mmp.list[p] ?? 0];
  let el = 0;
  let li = 0;
  for (const [id, r] of Object.entries(e.seats)) if (r.winner === p) id.startsWith('list-') ? li++ : el++;
  return [el, li];
}

const prevSeats = (prev: ElectionRecord | undefined, p: string) => (prev ? prev.partySeats[p] ?? 0 : undefined);

export function partyRows(g: GameState, e: ElectionRecord, prev?: ElectionRecord): { rows: PartyRow[]; total: number } {
  let flat: PartyRow[];
  let total: number;
  if (official2025(e)) {
    total = OFFICIAL_FORMAL_2025;
    flat = OFFICIAL_2025.map((r) => ({ key: r.party ?? r.name, party: r.party, name: r.name, color: r.party ? partyColor(g, r.party) : r.color!, votes: r.votes, pct: r.pct, swing: r.swing, seats: r.seats, change: r.change }));
  } else {
    const t = partyTotals(e);
    total = t.total;
    const pt = prev ? partyTotals(prev) : undefined;
    const ids = new Set([...Object.keys(t.votes), ...Object.keys(e.partySeats)]);
    flat = [...ids].map((p) => ({
      key: p,
      party: p,
      name: p === 'IND' ? 'Independents' : p === 'LNP' ? 'Liberal National (Qld)' : p === 'CLP' ? 'Country Liberal (NT)' : g.parties[p]?.short ?? p,
      color: partyColor(g, p),
      votes: t.votes[p] ?? 0,
      pct: t.pct[p] ?? 0,
      swing: pt ? (t.pct[p] ?? 0) - (pt.pct[p] ?? 0) : histOf(e)?.last?.[p] ? (t.pct[p] ?? 0) - histOf(e)!.last![p][1] : undefined,
      seats: e.partySeats[p] ?? 0,
      change: prev ? (e.partySeats[p] ?? 0) - (prevSeats(prev, p) ?? 0) : histOf(e)?.last?.[p] ? (e.partySeats[p] ?? 0) - histOf(e)!.last![p][0] : undefined,
      ...(JUR.mmp ? { split: mmpSplit(e, p) } : {}),
    }));
  }
  const coal = flat.filter((r) => r.party && isCoalition(r.party)).sort((a, b) => b.seats - a.seats || b.votes - a.votes);
  const rest = flat.filter((r) => !(r.party && isCoalition(r.party)));
  const rows: PartyRow[] = [];
  if (coal.length === 1) rows.push(coal[0]);
  else if (coal.length) {
    const sum = (f: (r: PartyRow) => number | undefined) => (coal.some((r) => f(r) === undefined) ? undefined : coal.reduce((a, r) => a + (f(r) ?? 0), 0));
    rows.push({
      key: 'COAL',
      name: JUR.state ? COAL_NAME[JUR.id] : 'Liberal–National Coalition',
      color: partyColor(g, coalParty(JUR.id)),
      votes: coal.reduce((a, r) => a + r.votes, 0),
      pct: official2025(e) ? 31.82 : coal.reduce((a, r) => a + r.pct, 0),
      swing: official2025(e) ? -3.88 : sum((r) => r.swing),
      seats: coal.reduce((a, r) => a + r.seats, 0),
      change: sum((r) => r.change),
      sub: coal,
    });
  }
  const tail = (r: PartyRow) => (r.party === 'IND' ? 1 : r.party === 'OTH' ? 2 : 0);
  rows.push(...rest);
  // largest party first, by seats and then by votes; independents and others last
  rows.sort((a, b) => tail(a) - tail(b) || b.seats - a.seats || b.votes - a.votes);
  return { rows, total };
}

const fmtSwing = (v?: number): ReactNode =>
  v === undefined ? '' : Math.abs(v) < 0.005 ? <span className="chg flat">—</span> : <span className={`chg ${v > 0 ? 'up' : 'down'}`}>{v > 0 ? '▲' : '▼'} {Math.abs(v).toFixed(2)}</span>;
function Change({ v }: { v?: number }) {
  if (v === undefined) return null;
  if (v === 0) return <span className="chg flat">—</span>;
  return <span className={`chg ${v > 0 ? 'up' : 'down'}`}>{v > 0 ? '▲' : '▼'}{Math.abs(v)}</span>;
}

/** MMP: each party's electorate (candidate) vote, summed over the electorates. */
export function electorateVotes(e: ElectionRecord): { votes: Record<string, number>; pct: Record<string, number>; total: number } {
  const votes: Record<string, number> = {};
  let total = 0;
  for (const [id, r] of Object.entries(e.seats)) {
    if (id.startsWith('list-')) continue;
    for (const c of r.candidates) {
      votes[c.party] = (votes[c.party] ?? 0) + c.votes;
      total += c.votes;
    }
  }
  return { votes, pct: Object.fromEntries(Object.entries(votes).map(([p, v]) => [p, (v / (total || 1)) * 100])), total };
}

/**
 * The New Zealand results table, as the Electoral Commission and Wikipedia set it out: the party vote
 * and the electorate vote side by side, then electorate, list and total seats. No two-party figure:
 * under MMP there is none.
 */
function MmpResultsTable({ g, e, prev, compact }: { g: GameState; e: ElectionRecord; prev?: ElectionRecord; compact?: boolean }) {
  const nav = useStore((s) => s.openWiki);
  const { rows, total } = partyRows(g, e, prev);
  const ev = electorateVotes(e);
  const evPrev = prev ? electorateVotes(prev) : undefined;
  const flat = rows.flatMap((r) => (r.sub ? r.sub : [r]));
  for (const p of Object.keys(ev.votes)) if (!flat.some((r) => r.party === p)) flat.push({ key: p, party: p, name: p === 'IND' ? 'Independents' : g.parties[p]?.short ?? p, color: partyColor(g, p), votes: 0, pct: 0, seats: 0, split: [0, 0] });
  const tail = (r: PartyRow) => (r.party === 'IND' ? 1 : r.party === 'OTH' ? 2 : 0);
  flat.sort((a, b) => tail(a) - tail(b) || b.seats - a.seats || b.votes - a.votes);
  const totalSeats = flat.reduce((a, r) => a + r.seats, 0);
  const elSeats = flat.reduce((a, r) => a + (r.split?.[0] ?? 0), 0);
  const name = (r: PartyRow): ReactNode =>
    r.party && g.parties[r.party] ? (
      <button className="wlink" data-page={`party:${r.party}`} onClick={() => nav(`party:${r.party}`)}>
        {r.name}
      </button>
    ) : (
      r.name
    );
  const pctCell = (v?: number) => (v === undefined || v === 0 ? '' : v.toFixed(2));
  return (
    <table className={`wtable results-table mmp-table ${compact ? 'compact' : ''}`}>
      <thead>
        <tr>
          <th colSpan={2} rowSpan={2}>Party</th>
          <th colSpan={3} className="c" data-noloc>Party vote</th>
          <th colSpan={3} className="c" data-noloc>Electorate vote</th>
          <th colSpan={4} className="c">Seats</th>
        </tr>
        <tr>
          <th className="r">Votes</th>
          <th className="r">%</th>
          <th className="r">±pp</th>
          <th className="r">Votes</th>
          <th className="r">%</th>
          <th className="r">±pp</th>
          <th className="r">Elect.</th>
          <th className="r">List</th>
          <th className="r">Total</th>
          <th className="r">±</th>
        </tr>
      </thead>
      <tbody>
        {flat.map((r) => {
          const p = r.party ?? r.key;
          const evp = ev.pct[p];
          const evSwing = evPrev && evp !== undefined ? evp - (evPrev.pct[p] ?? 0) : undefined;
          const under = r.pct > 0 && r.pct < MMP_THRESHOLD && !(r.split?.[0] ?? 0) && p !== 'IND' && p !== 'OTH';
          return (
            <tr key={r.key} className={under ? 'under' : ''}>
              <td className="swatch" style={{ background: r.color }} />
              <td>{name(r)}</td>
              <td className="r num">{r.votes ? r.votes.toLocaleString() : ''}</td>
              <td className="r num">{pctCell(r.pct)}</td>
              <td className="r num">{fmtSwing(r.votes ? r.swing : undefined)}</td>
              <td className="r num">{ev.votes[p] ? ev.votes[p].toLocaleString() : ''}</td>
              <td className="r num">{pctCell(evp)}</td>
              <td className="r num">{fmtSwing(evSwing)}</td>
              <td className="r num">{r.split?.[0] || ''}</td>
              <td className="r num">{r.split?.[1] || ''}</td>
              <td className="r num">{r.seats > 0 ? <b>{r.seats}</b> : r.change ? 0 : ''}</td>
              <td className="r num">
                <Change v={r.change} />
              </td>
            </tr>
          );
        })}
        <tr className="total">
          <td colSpan={2}>Total</td>
          <td className="r num">{total.toLocaleString()}</td>
          <td colSpan={2} />
          <td className="r num">{ev.total.toLocaleString()}</td>
          <td colSpan={2} />
          <td className="r num">{elSeats}</td>
          <td className="r num">{totalSeats - elSeats}</td>
          <td className="r num">{totalSeats}</td>
          <td />
        </tr>
        <tr className="foot">
          <td colSpan={12}>
            Turnout {e.turnout.toFixed(2)}% · A party needs {MMP_THRESHOLD}% of the party vote or one electorate to share in the list seats{e.mmp?.overhang ? ` · Overhang: ${e.mmp.overhang} seat${e.mmp.overhang === 1 ? '' : 's'}` : totalSeats > 120 ? ` · Overhang: ${totalSeats - 120} seat${totalSeats - 120 === 1 ? '' : 's'}` : ''}
            {e.real ? ' · Source: Electoral Commission' : ''}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export function PartyResultsTable({ g, e, prev, compact }: { g: GameState; e: ElectionRecord; prev?: ElectionRecord; compact?: boolean }) {
  if (JUR.mmp) return <MmpResultsTable g={g} e={e} prev={prev} compact={compact} />;
  return <AusResultsTable g={g} e={e} prev={prev} compact={compact} />;
}

function AusResultsTable({ g, e, prev, compact }: { g: GameState; e: ElectionRecord; prev?: ElectionRecord; compact?: boolean }) {
  const nav = useStore((s) => s.openWiki);
  const { rows, total } = partyRows(g, e, prev);
  const name = (r: PartyRow): ReactNode =>
    r.key === 'COAL' ? (
      <button className="wlink" data-page={`party:${coalParty(JUR.id)}`} onClick={() => nav(`party:${coalParty(JUR.id)}`)}>
        {r.name}
      </button>
    ) : r.party && g.parties[r.party] ? (
      <button className="wlink" data-page={`party:${r.party}`} onClick={() => nav(`party:${r.party}`)}>
        {r.name}
      </button>
    ) : (
      r.name
    );
  const line = (r: PartyRow, sub?: boolean) => (
    <tr key={r.key} className={sub ? 'sub' : r.sub ? 'group' : ''}>
      <td className="swatch" style={{ background: r.color }} />
      <td className={sub ? 'indent' : ''}>{name(r)}</td>
      <td className="r num">{r.votes.toLocaleString()}</td>
      <td className="r num">{r.pct.toFixed(2)}</td>
      <td className="r num">{fmtSwing(r.swing)}</td>
      <td className="r num">
        {r.seats > 0 || r.change ? r.seats : ''}
        {r.split && r.seats > 0 && <small className="pt-split" title="Electorate seats + list seats"> {r.split[0]} + {r.split[1]}</small>}
      </td>
      <td className="r num">
        <Change v={r.change} />
      </td>
    </tr>
  );
  const tppSwing = prev ? e.tpp - prev.tpp : e.real ? (histOf(e) ? histOf(e)!.tppSwing : JUR.nsw ? 6.3 : JUR.vic ? -2.3 : JUR.qld ? -7.0 : 3.09) : undefined;
  return (
    <table className={`wtable results-table ${compact ? 'compact' : ''}`}>
      <thead>
        <tr>
          <th colSpan={2}>Party</th>
          <th className="r">Votes</th>
          <th className="r">%</th>
          <th className="r">Swing (pp)</th>
          <th className="r">Seats</th>
          <th className="r">Change</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <Fragment key={r.key}>
            {line(r)}
            {r.sub?.map((s) => line(s, true))}
          </Fragment>
        ))}
        <tr className="total">
          <td colSpan={2}>Total</td>
          <td className="r num">{total.toLocaleString()}</td>
          <td colSpan={2} />
          <td className="r num">{SEATS.length}</td>
          <td />
        </tr>
        {!JUR.noTpp && (
        <>
        <tr className="head2">
          <td colSpan={7} data-noloc>{JUR.mmp ? 'Bloc vote (party vote of the Left and Right blocs)' : 'Two-party-preferred vote'}</td>
        </tr>
        {[
          { k: 'ALP', n: JUR.mmp ? 'Left (Labour, Greens, Te Pāti Māori)' : 'Labor', v: e.tpp, s: tppSwing },
          { k: 'COAL', n: JUR.mmp ? 'Right (National, ACT, NZ First)' : JUR.state ? COAL_NAME[JUR.id] : 'Liberal–National Coalition', v: 100 - e.tpp, s: tppSwing === undefined ? undefined : -tppSwing },
        ].map((r) => (
          <tr key={r.k}>
            <td className="swatch" style={{ background: partyColor(g, r.k === 'ALP' ? 'ALP' : coalParty(JUR.id)) }} />
            <td><button className="wlink" data-page={`party:${r.k === 'ALP' ? 'ALP' : coalParty(JUR.id)}`} onClick={() => nav(`party:${r.k === 'ALP' ? 'ALP' : coalParty(JUR.id)}`)}>{r.n}</button></td>
            <td className="r num">{Math.round((r.v / 100) * total).toLocaleString()}</td>
            <td className="r num">{r.v.toFixed(2)}</td>
            <td className="r num">{fmtSwing(r.s)}</td>
            <td colSpan={2} />
          </tr>
        ))}
        </>
        )}
        <tr className="foot">
          <td colSpan={7}>
            Turnout {e.turnout.toFixed(2)}%{e.real ? ' · Source: Australian Electoral Commission' : ''}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** Wikipedia-style hemicycle with the total in the middle. */
export function Hemicycle({ g, counts, width = 300 }: { g: GameState; counts: Record<string, number>; width?: number }) {
  const order = JUR.mmp ? seatOrder() : ['GRN', 'ALP', 'IND', 'CA', 'KAP', 'ONP', 'NEW', 'OTH', 'NAT', 'LNP', 'LIB', 'CLP'];
  const seats: string[] = [];
  for (const p of order) for (let i = 0; i < (counts[p] ?? 0); i++) seats.push(p);
  for (const [p, n] of Object.entries(counts)) if (!order.includes(p)) for (let i = 0; i < n; i++) seats.push(p);
  const pts = hemicyclePoints(seats.length, 7, 150, 140, 62, 12);
  return (
    <svg viewBox="0 0 300 150" width={width} style={{ display: 'block', margin: '0 auto 8px', maxWidth: '100%' }} role="img" aria-label="Seats won by party">
      {seats.map((p, i) => (pts[i] ? <circle key={i} cx={pts[i].x} cy={pts[i].y} r={4.1} fill={partyColor(g, p)} /> : null))}
      <text x={150} y={138} textAnchor="middle" fontSize={30} fontWeight={700} fill="currentColor">
        {seats.length}
      </text>
    </svg>
  );
}

/** A plain Australian flag (public-domain design), drawn small for the infobox. */
export function AusFlag({ width = 54 }: { width?: number }) {
  const star = (cx: number, cy: number, r: number, n = 7) => {
    const pts: string[] = [];
    for (let i = 0; i < n * 2; i++) {
      const rr = i % 2 ? r * 0.45 : r;
      const a = (Math.PI * i) / n - Math.PI / 2;
      pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
    }
    return <polygon points={pts.join(' ')} fill="#fff" />;
  };
  const ensign = (
    <g>
      <rect width="120" height="60" fill="#012169" />
      <path d="M0 0L60 30M60 0L0 30" stroke="#fff" strokeWidth="6" />
      <path d="M0 0L60 30M60 0L0 30" stroke="#C8102E" strokeWidth="2" />
      <path d="M30 0V30M0 15H60" stroke="#fff" strokeWidth="10" />
      <path d="M30 0V30M0 15H60" stroke="#C8102E" strokeWidth="6" />
    </g>
  );
  const flag = (label: string, body: ReactNode) => (
    <svg viewBox="0 0 120 60" width={width} height={width / 2} role="img" aria-label={label} style={{ display: 'block', margin: '4px auto', border: '1px solid #ccc' }}>
      {body}
    </svg>
  );
  // the United States: thirteen stripes and fifty stars
  if (JUR.id === 'us' || JUR.id === 'usst')
    return (
      <svg viewBox="0 0 190 100" width={width} height={(width * 100) / 190} role="img" aria-label="Flag of the United States" style={{ display: 'block', margin: '4px auto', border: '1px solid #ccc' }}>
        {Array.from({ length: 13 }, (_, i) => (
          <rect key={i} y={(i * 100) / 13} width="190" height={100 / 13 + 0.2} fill={i % 2 ? '#fff' : '#B22234'} />
        ))}
        <rect width="76" height={(7 * 100) / 13} fill="#3C3B6E" />
        {Array.from({ length: 9 }, (_, r) => Array.from({ length: r % 2 ? 5 : 6 }, (_, c) => <circle key={`${r}-${c}`} cx={6.3 + c * 12.6 + (r % 2 ? 6.3 : 0)} cy={5.4 + r * 5.38} r={1.9} fill="#fff" />))}
      </svg>
    );
  // the Nordic crosses
  if (JUR.nordic) {
    const [bg, cross, inner, label] = JUR.nordic === 'no' ? ['#BA0C2F', '#fff', '#00205B', 'Flag of Norway'] : JUR.nordic === 'se' ? ['#006AA7', '#FECC02', '', 'Flag of Sweden'] : ['#C60C30', '#fff', '', 'Flag of Denmark'];
    return (
      <svg viewBox="0 0 110 80" width={width} height={(width * 8) / 11} role="img" aria-label={label} style={{ display: 'block', margin: '4px auto', border: '1px solid #ccc' }}>
        <rect width="110" height="80" fill={bg} />
        <rect x="30" width="20" height="80" fill={cross} />
        <rect y="30" width="110" height="20" fill={cross} />
        {inner && <rect x="35" width="10" height="80" fill={inner} />}
        {inner && <rect y="35" width="110" height="10" fill={inner} />}
      </svg>
    );
  }
  // Canada: the Maple Leaf (for the House of Commons and the provinces alike)
  if (JUR.canada)
    return (
      <svg viewBox="0 0 240 120" width={width} height={width / 2} role="img" aria-label="Flag of Canada" style={{ display: 'block', margin: '4px auto', border: '1px solid #ccc' }}>
        <rect width="240" height="120" fill="#fff" />
        <rect width="60" height="120" fill="#D52B1E" />
        <rect x="180" width="60" height="120" fill="#D52B1E" />
        <path fill="#D52B1E" d="M120 18l-7.5 14c-.9 1.5-2.4 1.4-3.9.6l-5.4-2.8 4 21.4c.9 3.9-1.9 3.9-3.3 2.2l-9.5-10.6-1.5 5.4c-.2.7-1 1.4-2.1 1.2l-12-2.5 3.2 11.5c.7 2.6 1.2 3.6-.7 4.3l-4.3 2 20.6 16.8c.8.6 1.2 1.7.9 2.7l-1.8 6c7.1-.8 13.5-2.1 20.6-2.8.6-.1 1.7 1 1.7 1.7l-.9 21.9h3.5l-.6-21.9c0-.7 1-1.8 1.7-1.7 7.1.7 13.5 2 20.6 2.8l-1.8-6c-.3-1 .1-2.1.9-2.7l20.6-16.8-4.3-2c-1.9-.7-1.4-1.7-.7-4.3l3.2-11.5-12 2.5c-1.1.2-1.9-.5-2.1-1.2l-1.5-5.4-9.5 10.6c-1.4 1.7-4.2 1.7-3.3-2.2l4-21.4-5.4 2.8c-1.5.8-3 .9-3.9-.6z" />
      </svg>
    );
  // New Zealand: the Blue Ensign with the Southern Cross in four red stars edged in white
  if (JUR.id === 'nz') {
    const red = (cx: number, cy: number, r: number) => {
      const pts = (rr: number) =>
        Array.from({ length: 10 }, (_, i) => {
          const a = (Math.PI * i) / 5 - Math.PI / 2;
          const k = i % 2 ? rr * 0.4 : rr;
          return `${(cx + k * Math.cos(a)).toFixed(2)},${(cy + k * Math.sin(a)).toFixed(2)}`;
        }).join(' ');
      return (
        <g key={`${cx}${cy}`}>
          <polygon points={pts(r + 1.1)} fill="#fff" />
          <polygon points={pts(r)} fill="#C8102E" />
        </g>
      );
    };
    return flag('Flag of New Zealand', <>{ensign}{red(90, 47, 3.6)}{red(80, 27, 3)}{red(99, 22, 2.8)}{red(90, 10, 3.3)}</>);
  }
  // Western Australia: the Blue Ensign with a black swan on a yellow disc
  if (JUR.id === 'wa')
    return flag('Flag of Western Australia', <>{ensign}<circle cx="90" cy="30" r="17" fill="#ffd200" /><path d="M80 36c4-1 9-1 13 1 3 1 6 0 7-3-2 1-4 1-6-1-1-4 0-9 2-12-3 1-5 4-5 8 0 2-1 3-3 2-3-1-6 0-8 2z" fill="#111" /><path d="M100 33l3 1-3 1z" fill="#c8102e" /></>);
  // South Australia: the Blue Ensign with the piping shrike on a yellow disc
  if (JUR.id === 'sa')
    return flag('Flag of South Australia', <>{ensign}<circle cx="90" cy="30" r="17" fill="#ffd200" /><path d="M78 34c5-2 9-6 14-6 3 0 5-3 7-3l-1 3c2 0 3 1 3 2-3 0-5 1-6 3l-5 3c-3 2-7 2-12 0z" fill="#111" /><path d="M84 38l-4 5M88 38l-1 6" stroke="#111" strokeWidth="1.2" /></>);
  // Tasmania: the Blue Ensign with a red lion on a white disc
  if (JUR.id === 'tas')
    return flag('Flag of Tasmania', <>{ensign}<circle cx="90" cy="30" r="17" fill="#fff" /><path d="M79 38l3-7c1-3 4-5 7-5l3-4 3 2 2-1 1 3-2 2 1 3 4 1-2 3-5-1-2 4h3l-1 2-6-1-1 3h-3l1-4-4 1z" fill="#c8102e" /></>);
  // the ACT: blue at the hoist with the Southern Cross, gold in the fly with the city's arms
  if (JUR.id === 'act')
    return flag('Flag of the Australian Capital Territory', <><rect width="40" height="60" fill="#1d4b9c" /><rect x="40" width="80" height="60" fill="#ffd200" />{star(20, 12, 3.4, 5)}{star(28, 28, 3.4, 5)}{star(20, 48, 3.8, 5)}{star(12, 30, 3.4, 5)}<rect x="68" y="16" width="24" height="26" rx="4" fill="#1d4b9c" /><path d="M72 30h16M80 20v20" stroke="#fff" strokeWidth="3" /></>);
  // the Northern Territory: black at the hoist with the Southern Cross, ochre in the fly with a Sturt's desert rose
  if (JUR.id === 'nt')
    return flag('Flag of the Northern Territory', <><rect width="40" height="60" fill="#111" /><rect x="40" width="80" height="60" fill="#c45f1c" />{star(20, 12, 3.4, 5)}{star(28, 28, 3.4, 5)}{star(20, 48, 3.8, 5)}{star(12, 30, 3.4, 5)}{[0, 1, 2, 3, 4, 5, 6].map((i) => <ellipse key={i} cx="80" cy="20" rx="4" ry="10" fill="#fff" transform={`rotate(${(i * 360) / 7} 80 30)`} />)}<circle cx="80" cy="30" r="5" fill="#111" />{star(80, 30, 3.2, 7)}</>);
  if (JUR.qld)
    // the Queensland state flag: the Blue Ensign with the state badge (a light-blue Maltese cross
    // on white, with St Edward's Crown at its centre)
    return (
      <svg viewBox="0 0 120 60" width={width} height={width / 2} role="img" aria-label="Flag of Queensland" style={{ display: 'block', margin: '4px auto', border: '1px solid #ccc' }}>
        <rect width="120" height="60" fill="#012169" />
        <g>
          <path d="M0 0L60 30M60 0L0 30" stroke="#fff" strokeWidth="6" />
          <path d="M0 0L60 30M60 0L0 30" stroke="#C8102E" strokeWidth="2" />
          <path d="M30 0V30M0 15H60" stroke="#fff" strokeWidth="10" />
          <path d="M30 0V30M0 15H60" stroke="#C8102E" strokeWidth="6" />
        </g>
        <circle cx="90" cy="30" r="17" fill="#fff" />
        <path d="M90 30L84 15H96Z M90 30L84 45H96Z M90 30L75 24V36Z M90 30L105 24V36Z" fill="#3a8fd8" />
        <path d="M85.5 33h9l-1-4.5-2.2 2-1.3-3-1.3 3-2.2-2z" fill="#e5b62b" />
      </svg>
    );
  if (JUR.vic)
    // the Victorian state flag: the Blue Ensign with the Southern Cross under the Crown
    return (
      <svg viewBox="0 0 120 60" width={width} height={width / 2} role="img" aria-label="Flag of Victoria" style={{ display: 'block', margin: '4px auto', border: '1px solid #ccc' }}>
        <rect width="120" height="60" fill="#012169" />
        <g>
          <path d="M0 0L60 30M60 0L0 30" stroke="#fff" strokeWidth="6" />
          <path d="M0 0L60 30M60 0L0 30" stroke="#C8102E" strokeWidth="2" />
          <path d="M30 0V30M0 15H60" stroke="#fff" strokeWidth="10" />
          <path d="M30 0V30M0 15H60" stroke="#C8102E" strokeWidth="6" />
        </g>
        <path d="M82 9h16l-2 6H84z M84 6l3 3 3-4 3 4 3-3" fill="#e5b62b" stroke="#e5b62b" strokeWidth="1" strokeLinejoin="round" />
        {star(90, 24, 4.6)}
        {star(103, 33, 4.2)}
        {star(90, 50, 5)}
        {star(78, 37, 4.2)}
        {star(96, 41, 2.6, 5)}
      </svg>
    );
  if (JUR.nsw)
    // the New South Wales state flag: the Blue Ensign with the state badge (a red cross of St George
    // on white, with a gold lion and four gold stars)
    return (
      <svg viewBox="0 0 120 60" width={width} height={width / 2} role="img" aria-label="Flag of New South Wales" style={{ display: 'block', margin: '4px auto', border: '1px solid #ccc' }}>
        <rect width="120" height="60" fill="#012169" />
        <g>
          <path d="M0 0L60 30M60 0L0 30" stroke="#fff" strokeWidth="6" />
          <path d="M0 0L60 30M60 0L0 30" stroke="#C8102E" strokeWidth="2" />
          <path d="M30 0V30M0 15H60" stroke="#fff" strokeWidth="10" />
          <path d="M30 0V30M0 15H60" stroke="#C8102E" strokeWidth="6" />
        </g>
        <circle cx="90" cy="30" r="17" fill="#fff" />
        <path d="M90 13V47M73 30H107" stroke="#C8102E" strokeWidth="5" />
        <circle cx="90" cy="30" r="3.2" fill="#e5b62b" />
        {[[90, 21], [99, 30], [90, 39], [81, 30]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.6" fill="#e5b62b" />)}
      </svg>
    );
  return (
    <svg viewBox="0 0 120 60" width={width} height={width / 2} role="img" aria-label="Flag of Australia" style={{ display: 'block', margin: '4px auto', border: '1px solid #ccc' }}>
      <rect width="120" height="60" fill="#012169" />
      <g>
        <path d="M0 0L60 30M60 0L0 30" stroke="#fff" strokeWidth="6" />
        <path d="M0 0L60 30M60 0L0 30" stroke="#C8102E" strokeWidth="2" />
        <path d="M30 0V30M0 15H60" stroke="#fff" strokeWidth="10" />
        <path d="M30 0V30M0 15H60" stroke="#C8102E" strokeWidth="6" />
      </g>
      {star(30, 45, 9)}
      {star(90, 48, 4.2)}
      {star(76, 26, 4.2)}
      {star(90, 9, 4.2)}
      {star(102, 22, 4.2)}
      {star(96, 31, 2.4, 5)}
    </svg>
  );
}

/** The new parliaments' base elections: the seats going in, the swing, the roll, the previous turnout and year. */
const BASE_HISTORY: Partial<Record<string, { before: Record<string, number>; tppSwing?: number; registered: number; prevTurnout: number; prevYear: number; last?: Record<string, [number, number]> }>> = {
  // New Zealand 2023: the House at dissolution, and each party's seats and party vote in 2020
  nz: {
    before: { LIB: 34, ALP: 62, GRN: 9, ACTNZ: 10, ONP: 0, TPM: 2 },
    registered: 3688292,
    prevTurnout: 82.24,
    prevYear: 2020,
    last: { LIB: [33, 25.58], ALP: [65, 50.01], GRN: [10, 7.86], ACTNZ: [10, 7.59], ONP: [0, 2.6], TPM: [2, 1.17], TOPNZ: [0, 1.51], NZL: [0, 0] },
  },
  wa: { before: { ALP: 53, COAL: 6, LIB: 2, NAT: 4 }, tppSwing: -12.5, registered: 1826000, prevTurnout: 85.5, prevYear: 2021 },
  sa: { before: { ALP: 27, COAL: 16, LIB: 16, IND: 4 }, tppSwing: 1.1, registered: 1290000, prevTurnout: 88.6, prevYear: 2022 },
  tas: { before: { LIB: 14, COAL: 14, ALP: 10, GRN: 5, JLN: 3, IND: 3 }, registered: 411000, prevTurnout: 90.6, prevYear: 2024 },
  act: { before: { ALP: 10, LIB: 9, COAL: 9, GRN: 6 }, registered: 321721, prevTurnout: 86.6, prevYear: 2020 },
  nt: { before: { ALP: 14, CLP: 8, COAL: 8, IND: 3 }, tppSwing: -10.5, registered: 145000, prevTurnout: 75.0, prevYear: 2020 },
  // the earlier parliaments a January 2025 start meets
  'wa-2021': { before: { ALP: 41, COAL: 18, LIB: 13, NAT: 5 }, tppSwing: 14.1, registered: 1710000, prevTurnout: 86.0, prevYear: 2017 },
  'sa-2022': { before: { LIB: 25, COAL: 25, ALP: 19, IND: 3 }, tppSwing: 6.6, registered: 1240000, prevTurnout: 91.9, prevYear: 2018 },
};
/** The history of a real election: by its id, or the parliament's base election. */
const histOf = (e: { id: string; real?: boolean }) => (e.real ? BASE_HISTORY[e.id] ?? (e.id.startsWith(JUR.id + '-') ? BASE_HISTORY[JUR.id] : undefined) : undefined);
const SEATS_BEFORE_2025: Record<string, number> = { ALP: 77, COAL: 53, LIB: 53, NAT: 10, GRN: 4, KAP: 1, CA: 1, IND: 13 };
/** The Legislative Assembly elected in 2019, before the 2023 state election. */
const SEATS_BEFORE_2023_NSW: Record<string, number> = { ALP: 36, COAL: 48, LIB: 35, NAT: 13, GRN: 3, SFF: 3, IND: 3 };
/** The Legislative Assembly elected in 2018, before the 2022 Victorian election. */
const SEATS_BEFORE_2022_VIC: Record<string, number> = { ALP: 55, COAL: 27, LIB: 21, NAT: 6, GRN: 3, IND: 3 };
/** The Legislative Assembly elected in 2020, before the 2024 Queensland election. */
const SEATS_BEFORE_2024_QLD: Record<string, number> = { ALP: 52, COAL: 34, LNP: 34, KAP: 3, GRN: 2, ONP: 1, IND: 1 };
/** The House elected in 2019, before the 2022 federal election. */
const SEATS_BEFORE_2022: Record<string, number> = { ALP: 68, COAL: 77, LIB: 67, NAT: 10, GRN: 1, KAP: 1, CA: 1, IND: 3 };

function seatsBefore(g: GameState, e: ElectionRecord, prev: ElectionRecord | undefined, key: string, parties: string[]): number | undefined {
  if (e.real && histOf(e)) return histOf(e)!.before[key];
  if (e.real) return (JUR.nsw ? SEATS_BEFORE_2023_NSW : JUR.vic ? SEATS_BEFORE_2022_VIC : JUR.qld ? SEATS_BEFORE_2024_QLD : e.id === 'fed-2022' ? SEATS_BEFORE_2022 : SEATS_BEFORE_2025)[key];
  if (!prev) return undefined;
  let n = parties.reduce((a, p) => a + (prev.partySeats[p] ?? 0), 0);
  for (const b of g.elections) {
    if (b.kind !== 'by-election' || b.date <= prev.date || b.date >= e.date) continue;
    for (const r of Object.values(b.seats)) {
      if (parties.includes(r.prevHolder) && !parties.includes(r.winner)) n--;
      if (!parties.includes(r.prevHolder) && parties.includes(r.winner)) n++;
    }
  }
  return n;
}

/** New Zealand's party leaders at the 2023 election took over on these dates. */
const LEADER_SINCE_NZ: Record<string, string> = { LIB: '2021-11-30', ALP: '2023-01-22', GRN: '2018-04-08', ACTNZ: '2014-10-04', ONP: '1993-07-18', TPM: '2020-04-15' };
const LEADER_SINCE_REAL: Record<string, string> = { ALP: '2019-05-30', LIB: '2022-05-30', GRN: '2020-02-04', NAT: '2022-05-30', LNP: '2022-05-30', KAP: '2011-06-01', ONP: '1997-04-11' };

/** Wikipedia-style election infobox with up to six party columns. */
export function ElectionInfobox({ g, e, prev }: { g: GameState; e: ElectionRecord; prev?: ElectionRecord }) {
  const nav = useStore((s) => s.openWiki);
  const { rows } = partyRows(g, e, prev);
  const leaders = e.leaders ?? g.leaders;
  const feds = g.elections.filter((x) => x.kind === 'federal');
  const idx = feds.indexOf(e);
  const next = feds[idx + 1];
  const coal = rows.find((r) => r.key === 'COAL');
  const flat = rows.flatMap((r) => (r.sub ? r.sub : [r]));
  // columns: Labor, Coalition (Liberal leader), then the biggest others with a leader
  type Col = { key: string; row: PartyRow; leadParty: string; parties: string[]; alliance?: string };
  const cols: Col[] = [];
  const alp = JUR.mmp ? undefined : rows.find((r) => r.party === 'ALP');
  if (alp) cols.push({ key: 'ALP', row: alp, leadParty: 'ALP', parties: ['ALP'] });
  const cLead = coalParty(JUR.id);
  // the Coalition's parties are one column: their votes, shares and seats together (a lone Coalition party still gets the column)
  const coalOne = !coal ? rows.find((r) => r.party && isCoalition(r.party)) : undefined;
  if (!JUR.mmp && (coal || coalOne)) cols.push({ key: 'COAL', row: coal ?? coalOne!, leadParty: cLead, parties: ['LIB', 'LNP', 'NAT', 'CLP'], alliance: coal ? 'Coalition' : undefined });
  // MMP: every party in the House (and any near the threshold), biggest first, as on Wikipedia
  const extra = JUR.mmp
    ? flat.filter((r) => r.party && !['IND', 'OTH'].includes(r.party) && (r.seats > 0 || r.pct >= 3)).sort((a, b) => b.seats - a.seats || b.votes - a.votes)
    : flat
    .filter((r) => r.party && r.party !== 'ALP' && !isCoalition(r.party) && !['IND', 'OTH'].includes(r.party) && leaders[r.party] && (r.seats > 0 || r.pct >= 3 || (r.change ?? 0) !== 0))
    .sort((a, b) => b.votes - a.votes);
  for (const r of extra) cols.push({ key: r.party!, row: r, leadParty: r.party!, parties: [r.party!], alliance: !JUR.mmp && isCoalition(r.party!) ? 'Coalition' : undefined });
  const shown = cols.slice(0, 6);
  // only the leading figure in each row is bold, as on Wikipedia
  const maxSeats = Math.max(...shown.map((c) => c.row.seats));
  const maxVotes = Math.max(...shown.map((c) => c.row.votes));
  const groups = [shown.slice(0, 3), shown.slice(3, 6)].filter((x) => x.length);
  const H = histOf(e);
  const tppSwing = prev ? e.tpp - prev.tpp : e.real ? (H ? H.tppSwing : JUR.nsw ? 6.3 : JUR.vic ? -2.3 : JUR.qld ? -7.0 : 3.09) : undefined;
  const registered = e.real ? (H ? H.registered : JUR.nsw ? 5521688 : JUR.vic ? 4394465 : JUR.qld ? 3683368 : 18098797) : Object.values(e.seats).reduce((a, r) => a + r.enrolment, 0);
  const prevTurnout = prev?.turnout ?? (e.real ? (H ? H.prevTurnout : JUR.nsw ? 90.0 : JUR.vic ? 90.2 : JUR.qld ? 87.2 : 89.82) : undefined);
  const arrow = (v: number, d = 2, unit = '') => (
    <span className={v > 0 ? 'up' : v < 0 ? 'down' : ''}>
      {v > 0 ? '▲' : v < 0 ? '▼' : ''} {Math.abs(v).toFixed(d)}
      {unit}
    </span>
  );
  const lead = (c: Col) => {
    const pid = leaders[c.leadParty] ?? (c.key === 'COAL' ? leaders.LIB ?? leaders.LNP ?? leaders.CLP : undefined);
    return pid ? g.people[pid] : undefined;
  };
  const color = (c: Col) => (c.key === 'COAL' ? partyColor(g, cLead) : c.row.color);
  return (
    <aside className="infobox wp-election">
      <div className="wp-title">{e.label.replace(/^./, (x) => x.toUpperCase())}</div>
      <AusFlag />
      <div className="wp-nav">
        <span>{prev ? <button className="wlink" data-page={`election:${prev.id}`} onClick={() => nav(`election:${prev.id}`)}>← {new Date(prev.date).getFullYear()}</button> : <span className="muted">← {histOf(e) ? histOf(e)!.prevYear : JUR.nsw ? 2019 : JUR.vic ? 2018 : JUR.qld ? 2020 : e.id === 'fed-2022' ? 2019 : 2022}</span>}</span>
        <b>{fmtLong(e.date)}</b>
        <span>{next ? <button className="wlink" data-page={`election:${next.id}`} onClick={() => nav(`election:${next.id}`)}>{new Date(next.date).getFullYear()} →</button> : <span className="muted">Next →</span>}</span>
      </div>
      <div className="wp-nav small">
        <button className="wlink" data-page={'list:people'} onClick={() => nav('list:people')}>← outgoing members</button>
        <button className="wlink" data-page={'list:people'} onClick={() => nav('list:people')}>elected members →</button>
      </div>
      <div className="wp-center">
        {(() => {
          const n = Object.values(e.partySeats).reduce((a, b) => a + b, 0) || SEATS.length;
          const over = JUR.mmp ? e.mmp?.overhang ?? Math.max(0, n - 120) : 0;
          return (
            <>
              <div>
                All {n} seats in the {JUR.house}
                {over ? `, including ${over === 1 ? 'one' : over === 2 ? 'two' : over === 3 ? 'three' : over} overhang seat${over === 1 ? '' : 's'}` : ''}
              </div>
              <div>{JUR.mmp ? Math.floor(n / 2) + 1 : MAJORITY} seats needed for a majority</div>
            </>
          );
        })()}
        {!JUR.unicameral && <div>{JUR.upperVacancies} of {JUR.upperTotal} seats in the {JUR.upper}</div>}
      </div>
      <table className="wp-kv">
        <tbody>
          <tr>
            <th>Registered</th>
            <td>{registered.toLocaleString()}</td>
          </tr>
          <tr>
            <th>Turnout</th>
            <td>
              {e.turnout.toFixed(2)}% {prevTurnout !== undefined && <>({arrow(e.turnout - prevTurnout, 2, ' pp')})</>}
            </td>
          </tr>
        </tbody>
      </table>
      {groups.map((grp, gi) => (
        <table key={gi} className="wp-leaders">
          <colgroup>
            <col style={{ width: 92 }} />
            {grp.map((c) => (
              <col key={c.key} />
            ))}
            {Array.from({ length: 3 - grp.length }, (_, i) => (
              <col key={'pad' + i} />
            ))}
          </colgroup>
          <tbody>
            <tr className="wp-photos">
              <th />
              {grp.map((c) => {
                const p = lead(c);
                return (
                  <td key={c.key}>
                    <div className="wp-photo" style={{ borderBottomColor: color(c) }}>
                      {p ? <Avatar spec={p.avatar} party={color(c)} size={92} rounded={0} /> : <div className="wp-nophoto" />}
                    </div>
                  </td>
                );
              })}
            </tr>
            <InfoRow label="Leader" cols={grp} cell={(c) => { const p = lead(c); return p ? <button className="wlink" data-page={`person:${p.id}`} onClick={() => nav(`person:${p.id}`)}>{fullName(p)}</button> : '—'; }} />
            <InfoRow label="Party" cols={grp} cell={(c) => (c.key === 'COAL' ? <button className="wlink" data-page={`party:${cLead}`} onClick={() => nav(`party:${cLead}`)}>{g.parties[cLead]?.short ?? 'Liberal'}</button> : c.row.party && g.parties[c.row.party] ? <button className="wlink" data-page={`party:${c.row.party}`} onClick={() => nav(`party:${c.row.party}`)}>{c.row.name}</button> : c.row.name)} />
            {grp.some((c) => c.alliance) && <InfoRow label="Alliance" cols={grp} cell={(c) => (c.alliance ? <button className="wlink" data-page={`party:${cLead}`} onClick={() => nav(`party:${cLead}`)}>{c.alliance}</button> : '')} />}
            <InfoRow
              label="Leader Since"
              cols={grp}
              cell={(c) => {
                const p = lead(c);
                const h = (g.leaderHistory[c.leadParty] ?? []).filter((x) => x.personId === p?.id && x.from <= e.date).slice(-1)[0];
                const since = JUR.id === 'nz' ? h?.from ?? (e.real ? LEADER_SINCE_NZ[c.leadParty] : undefined) : JUR.state ? h?.from : h?.from ?? (e.real || !h ? LEADER_SINCE_REAL[c.leadParty] : undefined);
                return since ? fmtLong(since) : '—';
              }}
            />
            <InfoRow
              label="Leader's Seat"
              cols={grp}
              cell={(c) => {
                const p = lead(c);
                if (!p) return '—';
                const res = Object.values(e.seats).find((x) => x.winnerId === p.id || x.candidates.some((k) => k.personId === p.id));
                if (!res) return JUR.mmp ? 'List' : JUR.unicameral ? '—' : 'Senate';
                const lost = res.winnerId !== p.id;
                if (res.seatId.startsWith('list-')) return 'List';
                return (
                  <>
                    <button className="wlink" data-page={`seat:${res.seatId}`} onClick={() => nav(`seat:${res.seatId}`)}>{SEAT_BY_ID[res.seatId].name}</button> ({SEAT_BY_ID[res.seatId].state})
                    {lost && <div className="tiny">(lost seat)</div>}
                  </>
                );
              }}
            />
            <InfoRow label="Last Election" cols={grp} cell={(c) => (c.row.change !== undefined ? `${c.row.seats - c.row.change} seats${JUR.mmp && c.row.swing !== undefined ? `, ${(c.row.pct - c.row.swing).toFixed(2)}%` : ''}` : '—')} />
            <InfoRow label="Seats Before" cols={grp} cell={(c) => seatsBefore(g, e, prev, c.key, c.parties) ?? '—'} />
            <InfoRow label="Seats Won" cols={grp} cell={(c) => (c.row.seats === maxSeats ? <b>{c.row.seats}</b> : c.row.seats)} />
            <InfoRow label="Seat Change" cols={grp} cell={(c) => (c.row.change === undefined ? '—' : c.row.change === 0 ? '—' : arrow(c.row.change, 0))} />
            <InfoRow label={JUR.mmp ? '\u2060Party Vote' : 'Primary Vote'} cols={grp} cell={(c) => (c.row.votes === maxVotes ? <b className="num">{c.row.votes.toLocaleString()}</b> : <span className="num">{c.row.votes.toLocaleString()}</span>)} />
            <InfoRow label="Percentage" cols={grp} cell={(c) => (c.row.votes === maxVotes ? <b>{c.row.pct.toFixed(2)}%</b> : `${c.row.pct.toFixed(2)}%`)} />
            <InfoRow label="Swing" cols={grp} cell={(c) => (c.row.swing === undefined ? '—' : arrow(c.row.swing, 2, ' pp'))} />
            {!JUR.mmp && !JUR.noTpp && grp.some((c) => c.key === 'ALP' || c.key === 'COAL') && (
              <>
                <InfoRow label="TPP" cols={grp} cell={(c) => {
                  const v = c.key === 'ALP' ? e.tpp : c.key === 'COAL' ? 100 - e.tpp : undefined;
                  if (v === undefined) return '';
                  return v >= 50 ? <b>{v.toFixed(2)}%</b> : `${v.toFixed(2)}%`;
                }} />
                <InfoRow label="TPP Swing" cols={grp} cell={(c) => (tppSwing === undefined ? '' : c.key === 'ALP' ? arrow(tppSwing, 2, ' pp') : c.key === 'COAL' ? arrow(-tppSwing, 2, ' pp') : '')} />
              </>
            )}
          </tbody>
        </table>
      ))}
      <div className="wp-section">Results</div>
      <Hemicycle g={g} counts={e.partySeats} width={240} />
      <ResultsMap g={g} e={e} />
      <table className="wp-pm">
        <tbody>
          <tr>
            <th>{JUR.state ? 'Premier' : 'Prime Minister'} Before Election</th>
            <th>Subsequent {JUR.state ? 'Premier' : 'Prime Minister'}</th>
          </tr>
          <tr>
            <td>{(() => {
              // who actually led the government into this election: recorded at the time, or read from the office history
              const before = e.pmBefore ?? g.officeHistory?.pm.filter((h) => h.from < e.date).slice(-1)[0]?.personId ?? prev?.pmId ?? (e.real ? e.pmId : undefined);
              return before ? <PmCell g={g} id={before} /> : '—';
            })()}</td>
            <td>{e.pmId ? <PmCell g={g} id={e.pmId} /> : '—'}</td>
          </tr>
        </tbody>
      </table>
    </aside>
  );
}

type RMode = 'party' | 'tpp' | 'senate';
const hx = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mixHex = (a: string, b: string, t: number) => {
  const [x, y] = [hx(a), hx(b)];
  const k = Math.max(0, Math.min(1, t));
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(',')})`;
};
const solid = (c: string) => (c.startsWith('#') && c.length === 7 ? c : '#888888');

/** The election's results drawn on the map, Wikipedia-style: who won each seat, the two-party vote, or the Senate by state. */
export function ResultsMap({ g, e }: { g: GameState; e: ElectionRecord }) {
  const nav = useStore((s) => s.openWiki);
  const [mode, setMode] = useState<RMode>('party');
  const [hover, setHover] = useState<string | null>(null);
  const alpC = solid(partyColor(g, 'ALP'));
  const coaC = solid(partyColor(g, coalParty(JUR.id)));
  // the Senate: each state shaded by the party that won most of its places this time
  const senLead: Record<string, string> = {};
  if (e.senate)
    for (const [st, r] of Object.entries(e.senate.states)) {
      const n: Record<string, number> = {};
      for (const x of r.elected) n[isCoalition(x.party) ? coalParty(JUR.id) : x.party] = (n[isCoalition(x.party) ? coalParty(JUR.id) : x.party] ?? 0) + 1;
      senLead[st] = Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'IND';
    }
  const modes: { id: RMode; name: string }[] = [
    { id: 'party', name: 'Winning party' },
    // MMP has no two-party count
    ...(JUR.mmp ? [] : [{ id: 'tpp' as RMode, name: 'Two-party preferred' }]),
  ];
  const r = hover ? e.seats[hover] : undefined;
  const d = hover ? SEAT_BY_ID[hover] : undefined;
  return (
    <div className="wp-map">
      <GeoMap
        className="wp-geomap"
        showInsets
        fill={(id) => {
          const x = e.seats[id];
          if (!x) return '#d8dadc';
          if (mode === 'tpp') return x.tppAlp >= 50 ? mixHex('#f2f2f2', alpC, 0.25 + ((x.tppAlp - 50) / 20) * 0.75) : mixHex('#f2f2f2', coaC, 0.25 + ((50 - x.tppAlp) / 20) * 0.75);
          if (mode === 'senate') return partyColor(g, senLead[SEAT_BY_ID[id]?.state] ?? x.winner);
          return partyColor(g, x.winner);
        }}
        opacity={(id) => (mode === 'party' && e.seats[id] ? 0.45 + Math.min(1, Math.abs((e.seats[id].tcp[0]?.pct ?? 60) - 50) / 15) * 0.55 : 1)}
        onHover={(id) => setHover(id)}
        onSelect={(id) => nav(`seat:${id}`)}
      />
      <div className="wp-map-tip tiny">
        {r && d ? (
          <>
            <b>{d.name}</b> ({d.state}): <span style={{ color: partyColor(g, r.winner) }}>{g.parties[r.winner]?.short ?? r.winner}</span> {r.tcp[0] ? `${r.tcp[0].pct.toFixed(1)}%` : ''}{JUR.noTpp ? '' : ` · ${g.parties.ALP?.short ?? 'ALP'} 2PP ${r.tppAlp.toFixed(1)}%`}
            {mode === 'senate' && e.senate?.states[d.state] && <> · Senate: {e.senate.states[d.state].elected.map((x) => g.parties[x.party]?.short ?? x.party).join(', ')}</>}
          </>
        ) : (
          <span className="muted">Click a seat to open its article</span>
        )}
      </div>
      <div className="wp-map-modes" role="radiogroup" aria-label="Map shows">
        {modes.map((m) => (
          <label key={m.id}>
            <input type="radio" name={`wpmap-${e.id}`} checked={mode === m.id} onChange={() => setMode(m.id)} /> {m.name}
          </label>
        ))}
      </div>
      {mode === 'tpp' && (
        <div className="wp-map-scale tiny">
          <span>{COAL_NAME[JUR.id]} 70%</span>
          <i style={{ background: `linear-gradient(90deg, ${coaC}, #f2f2f2, ${alpC})` }} />
          <span>Labor 70%</span>
        </div>
      )}
      {mode === 'senate' && e.senate && (
        <div className="wp-senate-strip tiny">
          {Object.entries(e.senate.states).map(([st, x]) => (
            <div key={st}>
              <b>{st}</b>
              {x.elected.map((y, i) => (
                <i key={i} title={g.parties[y.party]?.short ?? y.party} style={{ background: partyColor(g, y.party) }} />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PmCell({ g, id }: { g: GameState; id: string }) {
  const nav = useStore((s) => s.openWiki);
  const p = g.people[id];
  if (!p) return <>—</>;
  return (
    <div className="wp-pmcell">
      <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={56} rounded={0} />
      <button className="wlink" data-page={`person:${p.id}`} onClick={() => nav(`person:${p.id}`)}>{fullName(p)}</button>
      <span className="tiny" style={{ color: partyColor(g, p.party) }}>{g.parties[p.party]?.short}</span>
    </div>
  );
}

function InfoRow<C extends { key: string }>({ label, cols, cell }: { label: string; cols: C[]; cell: (c: C) => ReactNode }) {
  return (
    <tr>
      <th>{label}</th>
      {cols.map((c) => (
        <td key={c.key}>{cell(c)}</td>
      ))}
    </tr>
  );
}

function fmtLong(iso: string) {
  return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Seat composition with the Coalition grouped and its parties ordered by seats. */
export function CompositionTable({ g, house, senate }: { g: GameState; house: Record<string, number>; senate?: Record<string, number> }) {
  const nav = useStore((s) => s.openWiki);
  const ids = [...new Set([...Object.keys(house), ...Object.keys(senate ?? {})])];
  const coal = ids.filter(isCoalition).sort((a, b) => (house[b] ?? 0) - (house[a] ?? 0) || (senate?.[b] ?? 0) - (senate?.[a] ?? 0));
  const rest = ids.filter((p) => !isCoalition(p)).sort((a, b) => (a === 'IND' ? 1 : 0) - (b === 'IND' ? 1 : 0) || (house[b] ?? 0) - (house[a] ?? 0) || (senate?.[b] ?? 0) - (senate?.[a] ?? 0));
  const sum = (o: Record<string, number> | undefined) => coal.reduce((a, p) => a + (o?.[p] ?? 0), 0);
  const line = (p: string, sub?: boolean) => (
    <tr key={p} className={sub ? 'sub' : ''}>
      <td className="swatch" style={{ background: partyColor(g, p) }} />
      <td className={sub ? 'indent' : ''}>
        {g.parties[p] ? <button className="wlink" data-page={`party:${p}`} onClick={() => nav(`party:${p}`)}>{p === 'IND' ? 'Independents' : g.parties[p].short}</button> : p}
      </td>
      <td className="r num">{house[p] ?? 0}</td>
      {senate && <td className="r num">{senate[p] ?? 0}</td>}
    </tr>
  );
  const ordered = [...rest];
  const insertAt = ordered.findIndex((p) => (house[p] ?? 0) < sum(house));
  const coalBlock = coal.length ? (
    <Fragment key="COAL">
      <tr className="group">
        <td className="swatch" style={{ background: partyColor(g, 'LIB') }} />
        <td>Liberal–National Coalition</td>
        <td className="r num">{sum(house)}</td>
        {senate && <td className="r num">{sum(senate)}</td>}
      </tr>
      {coal.map((p) => line(p, true))}
    </Fragment>
  ) : null;
  const body: ReactNode[] = ordered.map((p) => line(p));
  body.splice(insertAt < 0 ? body.length : insertAt, 0, coalBlock);
  return (
    <table className="wtable results-table" style={{ maxWidth: 460 }}>
      <thead>
        <tr>
          <th colSpan={2}>Party</th>
          <th className="r">House</th>
          {senate && <th className="r">Senate</th>}
        </tr>
      </thead>
      <tbody>
        {body}
        <tr className="total">
          <td colSpan={2}>Total</td>
          <td className="r num">{Object.values(house).reduce((a, b) => a + b, 0)}</td>
          {senate && <td className="r num">{Object.values(senate).reduce((a, b) => a + b, 0)}</td>}
        </tr>
      </tbody>
    </table>
  );
}
