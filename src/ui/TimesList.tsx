// The results of a list-PR election on the Elected Times, in the paper's own black and white with colour
// only for the parties: a map of the constituencies, each in the
// colour of the bloc or party that leads it, with its members as a block of dots; beside it the chamber as
// a hemicycle with the parties' (or blocs') seats and vote, and the party leaders with their results.
// Hovering a constituency shows its blocs and parties (seats, votes, share); clicking it opens the
// constituency: every party's vote, grouped by bloc, and then the members it elected.
import { useMemo, useState, type ReactNode } from 'react';
import { useSticky } from './useSticky';
import { LiveMap } from './LiveMap';
import { JUR } from '../engine/jur';
import { seatOrder } from '../engine/mmp';
import { blocOf } from '../data/parties';
import { GeoMap, GEO } from './GeoMap';
import { partyColor } from './common';
import { Avatar } from './Avatar';
import { hcBallotOf, hcElectorates, HcElectorates } from './TimesHc';
import { blocColor, blocName, leadColor, memberColor, partyRank, sideOf, electorateId, inkOn, type BlocSide } from './listMap';
import type { TimesData, TSeat } from './timesData';
import { constituencySeats } from './listSeats';
import type { GameState } from '../engine/types';

const SIDES: BlocSide[] = ['left', 'centre', 'right'];
const ab = (g: GameState, p: string) => (p === 'OTH' ? 'Others' : g.parties[p]?.abbr ?? p);
const nm = (g: GameState, p: string) => (p === 'OTH' ? 'Others' : g.parties[p]?.short ?? p);
const decided = (s: TSeat) => s.status !== 'awaiting' && !!s.winner;

interface ElRow { party: string; votes: number; pct: number; seats: number; prevPct?: number }
/** One constituency: each party's vote and seats, and the blocs' totals. */
function electorateRows(places: TSeat[]): { rows: ElRow[]; blocs: Record<BlocSide, { votes: number; pct: number; seats: number }>; total: number; counted: number } {
  const first = places[0];
  const seats: Record<string, number> = {};
  for (const s of places) if (decided(s)) seats[s.winner!] = (seats[s.winner!] ?? 0) + 1;
  // each place carries the constituency's whole vote as shares, and its own slice of the ballots
  const k = places.length;
  const tot = first.cands.reduce((a, c) => a + c.votes, 0) * k;
  const rows: ElRow[] = first.cands
    .map((c) => ({ party: c.party, votes: c.votes * k, pct: c.pct, seats: seats[c.party] ?? 0, prevPct: first.prevCands?.find((x) => x.party === c.party)?.pct }))
    .filter((r) => r.pct >= 0.05 || r.seats > 0)
    .sort((a, b) => b.pct - a.pct);
  const blocs = { left: { votes: 0, pct: 0, seats: 0 }, right: { votes: 0, pct: 0, seats: 0 }, centre: { votes: 0, pct: 0, seats: 0 } };
  for (const r of rows) {
    const b = blocs[sideOf(r.party)];
    b.votes += r.votes;
    b.pct += r.pct;
    b.seats += r.seats;
  }
  return { rows, blocs, total: tot, counted: first.pctIn };
}

/** The dots of a hemicycle: n seats in concentric rows, returned left to right. */
function hemicycle(n: number, W = 340, H = 180) {
  const rows = n > 250 ? 9 : n > 160 ? 8 : n > 100 ? 7 : n > 60 ? 6 : 5;
  const R = H - 8;
  const r0 = R * 0.42;
  const gap = (R - r0) / (rows - 1 || 1);
  const lens = Array.from({ length: rows }, (_, i) => Math.PI * (r0 + i * gap));
  const totL = lens.reduce((a, b) => a + b, 0);
  const counts = lens.map((l) => Math.round((l / totL) * n));
  let diff = n - counts.reduce((a, b) => a + b, 0);
  for (let i = rows - 1; diff !== 0; i = (i - 1 + rows) % rows) {
    counts[i] += Math.sign(diff);
    diff -= Math.sign(diff);
  }
  const pts: { x: number; y: number; a: number; r: number }[] = [];
  counts.forEach((c, i) => {
    const rad = r0 + i * gap;
    for (let k = 0; k < c; k++) {
      const a = Math.PI - (c === 1 ? Math.PI / 2 : (k / (c - 1)) * Math.PI);
      pts.push({ x: W / 2 + rad * Math.cos(a), y: H - 4 - rad * Math.sin(a), a, r: rad });
    }
  });
  // left to right, each column of the fan filled from the inside out
  pts.sort((p, q) => q.a - p.a || p.r - q.r);
  return { pts, dot: Math.min(gap * 0.36, ((Math.PI * r0) / Math.max(1, counts[0] - 1)) * 0.36) };
}

function Delta({ v, digits = 0 }: { v: number | undefined; digits?: number }) {
  if (v === undefined || Number.isNaN(v)) return <span className="tl-d flat">–</span>;
  const z = Math.abs(v) < (digits ? 0.05 : 0.5);
  return <span className={`tl-d ${z ? 'flat' : v > 0 ? 'up' : 'down'}`}>{z ? '±0' : `${v > 0 ? '▲' : '▼'} ${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)}`}</span>;
}

type ListMode = 'result' | 'bloc' | 'key' | 'shift';
type ListView = 'geo' | 'prop' | 'live';
const PANEL_NAMES: Record<string, string> = { oslofjord: 'Oslo', stockholm: 'Stockholm', goteborg: 'Göteborg', skane: 'Skåne', helsinki: 'Helsinki', phnompenh: 'Phnom Penh' };
/** The map-mode buttons' pictures: the constituencies, drawn small, in the mode's colours. */
function ListThumb({ washOf, arrows }: { washOf: (eid: string) => string; arrows?: { x: number; y: number; left: boolean; col: string }[] }) {
  const W = GEO.width;
  const L = W / 8;
  return (
    <svg className="tt-thumb tl-thumb" viewBox={`0 0 ${GEO.width} ${GEO.height}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {Object.entries(GEO.backdrop ?? {}).map(([eid, b]) => (
        <path key={eid} d={(b as { main: string }).main} fill={washOf(eid)} stroke="#fff" strokeWidth={W / 500} />
      ))}
      {(arrows ?? []).map((a, i) => {
        const x2 = a.x + (a.left ? -L : L);
        const y2 = a.y - L * 0.55;
        return (
          <g key={i} stroke={a.col} strokeWidth={W / 120} strokeLinecap="round" fill="none">
            <line x1={a.x} y1={a.y} x2={x2} y2={y2} />
            <path d={`M${x2},${y2} l${(a.left ? 1 : -1) * L * 0.32},${L * 0.04} M${x2},${y2} l${(a.left ? 1 : -1) * L * 0.2},${L * 0.28}`} />
          </g>
        );
      })}
    </svg>
  );
}

/** One constituency in full, in the paper's results-table style, in list-PR form: every party's seats,
 *  votes, share and change (grouped by bloc, each bloc with its total), then the members it elected. */
export function ElDetail({ g, d, el, onClose, onFull }: { g: GameState; d: TimesData; el: { id: string; name: string; places: TSeat[] }; onClose?: () => void; onFull?: () => void }) {
  const R = el.places[0]?.cands.length ? electorateRows(el.places) : undefined;
  const ballot = R ? hcBallotOf(g, d, el.id) : undefined;
  const rank = partyRank();
  const seatWord = JUR.nordic === 'se' ? 'mandates' : 'seats';
  const max = Math.max(...(R?.rows.map((r) => r.pct) ?? [1]), 1);
  const final = !!R && R.counted >= 99.5;
  const personal = (JUR.listPR?.personal ?? 0) > 0;
  const elected = (ballot?.b.candidates.filter((c) => c.elected) ?? []).sort((a, b) => rank(a.party) - rank(b.party) || (a.listNo ?? 99) - (b.listNo ?? 99) || (a.elected ?? 0) - (b.elected ?? 0));
  return (
    <div className="tt-seat-box tl-detail">
      <div className="tl-side-h">
        <b>{el.name}</b>
        {onClose && <button className="tl-x" onClick={onClose} aria-label="Close">×</button>}
      </div>
      {R ? (
        <>
          <div className="tt-seat-in">
            <span>{final ? 'Final results' : d.live ? 'Latest results from just now' : 'Results'} · {el.places.length} {seatWord}</span>
            <span>
              <b>{R.counted >= 95 ? '>95' : Math.round(R.counted)}% OF VOTES IN</b> <i className="tt-inbar"><i style={{ width: `${Math.min(100, R.counted)}%` }} /></i> <small>ETT</small>
            </span>
          </div>
          <table className="tt-res compact tl-res">
            <thead>
              <tr>
                <th>Party</th>
                <th className="r">Seats</th>
                <th className="r">Votes</th>
                <th className="r">Pct.</th>
                <th className="r">+/−</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {SIDES.filter((sd) => R.rows.some((r) => sideOf(r.party) === sd)).sort((a, b) => R.blocs[b].pct - R.blocs[a].pct).flatMap((sd) => [
                <tr key={sd} className="tl-blocrow">
                  <td><i style={{ background: blocColor(g, sd) }} />{blocName(sd)}</td>
                  <td className="r num">{R.blocs[sd].seats}</td>
                  <td className="r num">{Math.round(R.blocs[sd].votes).toLocaleString()}</td>
                  <td className="r num">{R.blocs[sd].pct.toFixed(1)}%</td>
                  <td />
                  <td className="tt-pbar"><i style={{ width: `${Math.min(100, R.blocs[sd].pct)}%`, background: blocColor(g, sd) }} /></td>
                </tr>,
                ...R.rows.filter((r) => sideOf(r.party) === sd).map((r) => {
                  const col = partyColor(g, r.party);
                  return (
                    <tr key={r.party}>
                      <td>
                        <span className="tt-cand">
                          <i className="tt-cbar" style={{ background: col }} />
                          <em className="tl-letter" style={{ background: col, color: inkOn(col) }}>{ab(g, r.party)}</em>
                          <span title={g.parties[r.party]?.name}>{nm(g, r.party)}</span>
                        </span>
                      </td>
                      <td className="r num">{r.seats ? <b className="tl-seatn" style={{ background: col, color: inkOn(col) }}>{r.seats}</b> : ''}</td>
                      <td className="r num">{Math.round(r.votes).toLocaleString()}</td>
                      <td className="r num"><b>{r.pct.toFixed(1)}</b></td>
                      <td className="r"><Delta v={r.prevPct === undefined ? undefined : r.pct - r.prevPct} digits={1} /></td>
                      <td className="tt-pbar"><i style={{ width: `${(r.pct / max) * 100}%`, background: col }} /></td>
                    </tr>
                  );
                }),
              ])}
              <tr className="tt-tot">
                <td>Total reported</td>
                <td className="r num">{el.places.filter(decided).length} of {el.places.length}</td>
                <td className="r num">{Math.round(R.total).toLocaleString()}</td>
                <td colSpan={3} />
              </tr>
            </tbody>
          </table>
          <div className="tl-mps-h">Members elected</div>
          {elected.length ? (
            <table className="tt-res compact tl-res tl-members">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Party</th>
                  <th className="r">List</th>
                  {personal && <th className="r">Personal votes</th>}
                </tr>
              </thead>
              <tbody>
                {elected.map((c) => {
                  const per = c.personId ? g.people[c.personId] : undefined;
                  const col = partyColor(g, c.party);
                  return (
                    <tr key={c.name + c.party}>
                      <td>
                        <span className="tt-cand">
                          <i className="tt-cbar" style={{ background: col }} />
                          {per ? <Avatar spec={per.avatar} party={col} size={26} rounded="circle" /> : <span className="tt-noav" />}
                          <span>{c.name}{c.sitting ? '*' : ''}</span>
                        </span>
                      </td>
                      <td className="tt-pty">{nm(g, c.party)}</td>
                      <td className="r num">{c.listNo ? `No. ${c.listNo}` : ''}</td>
                      {personal && <td className="r num">{c.personal ? c.personal.toLocaleString() : ''}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <small className="tl-sub">No members declared yet.</small>
          )}
          <div className="tt-incumb">*Sitting member</div>
          {onFull && <button className="tl-more" onClick={onFull}>The full count, every candidate ›</button>}
        </>
      ) : (
        <small className="tl-sub">No votes counted here yet.</small>
      )}
    </div>
  );
}

export function ListResults({ g, d, onOpenEl }: { g: GameState; d: TimesData; onOpenEl?: (el: string) => void }) {
  const [mode, setMode] = useSticky<ListMode>('webListMode', 'result');
  const [view, setView] = useSticky<ListView>('webListView', 'geo');
  const bloc = mode === 'bloc';
  const [chamberBloc, setChamberBloc] = useState(false);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const byId = useMemo(() => Object.fromEntries(d.seats.map((s) => [s.id, s])), [d]);
  const els = useMemo(() => hcElectorates(d), [d]);
  // keyed by the constituency's id on the map (its places' ids without the place number)
  const byEl = useMemo(() => Object.fromEntries(els.filter((e) => e.places[0]).map((e) => [electorateId(e.places[0].id), e])), [els]);
  const rank = useMemo(() => partyRank(), [g.parties]);
  const blank = '#d4d4d0';
  // every constituency as one seat: what the key and shift modes, the thumbnails and the street map read
  const cons = useMemo(() => constituencySeats(g, els, bloc), [g, els, bloc]);
  const conById = useMemo(() => Object.fromEntries(cons.map((c) => [c.id, c])), [cons]);
  const isKey = (eid: string) => (conById[eid]?.prevMargin ?? 99) <= 6;
  const fill = (id: string) => {
    const s = byId[id];
    if (mode === 'shift') return '#c9c9c4';
    if (mode === 'key' && !isKey(electorateId(id))) return '#d9d9d5';
    return s && decided(s) ? memberColor(g, s.winner!, mode !== 'result') : blank;
  };
  const washFor = (m: ListMode) => (eid: string) => {
    const e = byEl[eid];
    const first = e?.places[0];
    if (!first || !first.cands.length) return '#e9e9e6';
    if (m === 'shift') return '#ecece9';
    if (m === 'key' && !isKey(eid)) return '#efefec';
    return leadColor(g, Object.fromEntries(first.cands.map((c) => [c.party, c.pct])), m !== 'result');
  };
  const wash = washFor(mode);
  // the middle of each constituency's block of seats, for the shift's arrows
  const centres = useMemo(() => {
    const out: Record<string, [number, number]> = {};
    for (const e of els) {
      const pts = e.places.map((x) => GEO.seats[x.id]?.label?.main).filter(Boolean) as [number, number][];
      if (pts.length && e.places[0]) out[electorateId(e.places[0].id)] = [pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length];
    }
    return out;
  }, [els]);
  const leftCol = blocColor(g, 'left');
  const rightCol = blocColor(g, 'right');
  const arrows =
    mode === 'shift' ? (
      <g className="tt-arrows" pointerEvents="none">
        {cons.map((c) => {
          const at = centres[c.id];
          if (!at || c.shift === undefined || Math.abs(c.shift) < 0.15) return null;
          const left = c.shift > 0;
          const col = left ? leftCol : rightCol;
          const len = Math.min(GEO.width / 9, (GEO.width / 900) * (16 + Math.abs(c.shift) * 9));
          const x2 = at[0] + (left ? -len : len) * 0.85;
          const y2 = at[1] - len * 0.5;
          const hx = (left ? 1 : -1) * len * 0.2;
          return (
            <g key={c.id}>
              <line x1={at[0]} y1={at[1]} x2={x2} y2={y2} stroke="#fff" strokeWidth={5} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
              <line x1={at[0]} y1={at[1]} x2={x2} y2={y2} stroke={col} strokeWidth={2.6} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
              <path d={`M${x2},${y2} l${hx},${len * 0.02} M${x2},${y2} l${hx * 0.7},${len * 0.17}`} stroke={col} strokeWidth={2.6} fill="none" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
            </g>
          );
        })}
      </g>
    ) : null;
  // the enlarged areas of the drawn map, as places the street map can fly to
  const jumps = useMemo(() => {
    const out: { label: string; ids: string[] }[] = [];
    for (const pn of GEO.panels) {
      const ids = [...new Set(d.seats.filter((x) => { const l = GEO.seats[x.id]?.label?.main; return !!l && l[0] >= pn.rect[0] && l[0] <= pn.rect[0] + pn.rect[2] && l[1] >= pn.rect[1] && l[1] <= pn.rect[1] + pn.rect[3]; }).map((x) => electorateId(x.id)))];
      if (ids.length) out.push({ label: PANEL_NAMES[pn.id] ?? pn.id, ids });
    }
    if (JUR.id === 'dk') out.push({ label: 'Copenhagen', ids: ['copenhagen', 'greater-copenhagen', 'north-zealand'] }, { label: 'Bornholm', ids: ['bornholm'] }, { label: 'Faroe Islands', ids: ['faroe-islands'] }, { label: 'Greenland', ids: ['greenland'] });
    return out;
  }, [d.date]); // eslint-disable-line react-hooks/exhaustive-deps
  // the chamber
  const order = seatOrder();
  // (ahead counts every place a party leads, won ones included)
  const seatsOf = (p: string) => Math.max(d.ahead[p] ?? 0, d.won[p] ?? 0);
  const prevSeats = useMemo(() => {
    const m: Record<string, number> = {};
    for (const s of d.seats) m[s.prev] = (m[s.prev] ?? 0) + 1;
    return m;
  }, [d]);
  const parties = Object.keys({ ...d.won, ...d.ahead, ...prevSeats }).filter((p) => p !== 'IND' || seatsOf(p) > 0 || prevSeats[p] > 0);
  const voteOf = (p: string) => d.primary[blocOf(p)] ?? 0;
  const prevVoteOf = (p: string) => d.primaryPrev[blocOf(p)];
  const table = [...new Set([...parties, ...Object.values(g.parties).filter((p) => !p.defunct && voteOf(p.id) >= 1).map((p) => p.id)])]
    .filter((p) => p !== 'OTH')
    .sort((a, b) => seatsOf(b) - seatsOf(a) || voteOf(b) - voteOf(a));
  const inOrder = table.slice().sort((a, b) => (order.indexOf(a) < 0 ? 50 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 50 : order.indexOf(b)));
  const H = useMemo(() => hemicycle(d.house), [d.house]);
  const dots = useMemo(() => {
    const list: string[] = [];
    for (const p of inOrder) for (let i = 0; i < seatsOf(p); i++) list.push(p);
    // the undecided sit in the middle of the fan
    const und = d.house - list.length;
    const mid = inOrder.findIndex((p) => sideOf(p) === 'right');
    const cut = mid < 0 ? list.length : list.findIndex((p) => inOrder.indexOf(p) >= mid);
    list.splice(cut < 0 ? list.length : cut, 0, ...Array(Math.max(0, und)).fill(''));
    return list;
  }, [d, inOrder.join(',')]);
  const blocTotals = SIDES.map((sd) => ({ sd, seats: table.filter((p) => sideOf(p) === sd).reduce((a, p) => a + seatsOf(p), 0), vote: table.filter((p) => sideOf(p) === sd).reduce((a, p) => a + voteOf(p), 0) })).filter((b) => b.sd !== 'centre' || b.seats > 0 || b.vote > 1);

  const hEl = hover ? byEl[electorateId(hover.id)] : undefined;
  const hRows = hEl && hEl.places[0]?.cands.length ? electorateRows(hEl.places) : undefined;
  const oEl = open ? byEl[open] : undefined;
  const oRows = oEl && oEl.places[0]?.cands.length ? electorateRows(oEl.places) : undefined;
  const oBallot = useMemo(() => (oEl ? hcBallotOf(g, d, oEl.id) : undefined), [g, d, oEl?.id]);
  const leaders = table.filter((p) => g.leaders[p] && g.people[g.leaders[p]] && !g.parties[p]?.states?.length).slice(0, 10);
  const seatWord = JUR.nordic === 'se' ? 'mandates' : 'seats';
  const MODES: [ListMode, string][] = [['result', 'By Winner'], ['bloc', 'By Bloc'], ['key', 'Key Seats'], ['shift', d.prevYear ? `Shift From ${d.prevYear}` : 'Shift']];
  const thumbArrows = cons.filter((c) => centres[c.id] && c.shift !== undefined).filter((_, i, all) => i % Math.max(1, Math.floor(all.length / 7)) === 0).slice(0, 7).map((c) => ({ x: centres[c.id][0], y: centres[c.id][1], left: (c.shift ?? 0) > 0, col: (c.shift ?? 0) > 0 ? leftCol : rightCol }));
  const liveData = useMemo(() => ({ ...d, seats: cons }), [d, cons]);

  return (
    <div className="tl" data-noloc>
      <div className="tt-map tl-std">
        <div className="tt-map-tabs">
          {MODES.map(([m, l]) => (
            <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
              <ListThumb washOf={washFor(m)} arrows={m === 'shift' ? thumbArrows : undefined} />
              {l}
            </button>
          ))}
          <div className="tt-legend">
            {mode === 'shift' ? (
              <>
                <b>SHIFT BETWEEN THE BLOCS</b>
                <span><i className="arw l" style={{ background: leftCol }} /> More {blocName('left')}</span>
                <span><i className="arw r" style={{ background: rightCol }} /> More {blocName('right')}</span>
                <small>The gap between the two blocs in each constituency, compared with {d.prevYear ?? 'last time'}. The longer the arrow, the bigger the move.</small>
              </>
            ) : mode === 'key' ? (
              <>
                <b>KEY CONSTITUENCIES</b>
                <small>Where the two blocs finished within 6 points of each other {d.prevYear ? `in ${d.prevYear}` : 'last time'}: {cons.filter((c) => isKey(c.id)).length} of {cons.length}. Coloured by the bloc that leads now.</small>
              </>
            ) : mode === 'bloc' ? (
              <>
                <b>LEADING BLOC</b>
                {blocTotals.map((b) => (
                  <span key={b.sd}><i style={{ background: blocColor(g, b.sd) }} /> {blocName(b.sd)} <b className="num">{b.seats}</b></span>
                ))}
                <small>Each constituency takes the colour of the bloc ahead in it; each dot is a seat.</small>
              </>
            ) : (
              <>
                <b>LARGEST PARTY</b>
                {table.filter((p) => seatsOf(p) > 0).slice(0, 9).map((p) => (
                  <span key={p}><i style={{ background: partyColor(g, p) }} /> {ab(g, p)} <b className="num">{seatsOf(p)}</b></span>
                ))}
                <small>Each constituency takes the colour of its largest party; each dot is a seat, in the colour of the party that won it.</small>
              </>
            )}
          </div>
        </div>
        <div className="tt-map-geo tl-geo" style={{ aspectRatio: `${GEO.width} / ${GEO.height}` }}>
          <div className="tl-map-bar">
            <b>{d.live && !d.done ? `${d.counted.toFixed(0)}% counted` : d.label}</b>
          </div>
          <div className="tt-seg tt-cartotoggle">
            <button className={view === 'geo' ? 'on' : ''} onClick={() => setView('geo')}>Geographic</button>
            <button className={view === 'prop' ? 'on' : ''} onClick={() => setView('prop')}>Proportional</button>
            <button className={view === 'live' ? 'on' : ''} onClick={() => setView('live')}>Live Map</button>
          </div>
          {view === 'live' && (
            <LiveMap
              g={g}
              d={liveData}
              seats={cons}
              sel={open}
              setSel={setOpen}
              mode={mode === 'bloc' ? 'result' : mode}
              shiftKind="seat"
              layer="seats"
              colour="primary"
              jumps={jumps}
              insetFullOnly
              renderSeat={(id, close) => (byEl[id] ? <ElDetail g={g} d={d} el={byEl[id]} onClose={close} onFull={onOpenEl ? () => onOpenEl(byEl[id].id) : undefined} /> : null)}
            />
          )}
          {view === 'prop' && (
            <div className="tl-prop">
              <HcElectorates g={g} d={d} onOpen={(el) => { const e = els.find((x) => x.id === el); if (e?.places[0]) setOpen(electorateId(e.places[0].id)); }} sel={null} />
            </div>
          )}
          {view === 'geo' && (
        <GeoMap
          fill={fill}
          rank={(id) => (byId[id] && decided(byId[id]) ? rank(byId[id].winner!) : 999)}
          wash={wash}
          selected={null}
          onSelect={(id) => setOpen(electorateId(id))}
          onElectorate={(eid) => setOpen(eid)}
          onHover={(id, pos) => setHover(id && pos ? { id, ...pos } : null)}
          version={`${mode}${d.clock ?? ''}${d.date}`}
          svgOverlay={arrows}
          overlay={
            hEl && hover ? (
              <div className="tl-tip" style={{ left: Math.min(hover.x + 16, 9999), top: hover.y + 12 }}>
                <b className="tl-tip-h">{hEl.name}</b>
                {hRows ? (
                  <>
                    {SIDES.filter((sd) => hRows.blocs[sd].pct > 0.5 && (sd !== 'centre' || hRows.blocs[sd].pct > 1)).sort((a, b) => hRows.blocs[b].pct - hRows.blocs[a].pct).map((sd) => (
                      <div key={sd} className="tl-tip-row bloc">
                        <i style={{ background: blocColor(g, sd) }} />
                        <span>{blocName(sd)}</span>
                        <em>{hRows.blocs[sd].seats || ''}</em>
                        <span className="num v">{Math.round(hRows.blocs[sd].votes).toLocaleString()}</span>
                        <b className="num">{hRows.blocs[sd].pct.toFixed(2)}%</b>
                        <u><u style={{ width: `${Math.min(100, hRows.blocs[sd].pct)}%`, background: blocColor(g, sd) }} /></u>
                      </div>
                    ))}
                    <hr />
                    {hRows.rows.slice(0, 7).map((r) => (
                      <div key={r.party} className="tl-tip-row">
                        <i style={{ background: partyColor(g, r.party) }} />
                        <span>{ab(g, r.party)}</span>
                        <em>{r.seats || ''}</em>
                        <span className="num v">{Math.round(r.votes).toLocaleString()}</span>
                        <b className="num">{r.pct.toFixed(2)}%</b>
                        <u><u style={{ width: `${Math.min(100, r.pct * 2)}%`, background: partyColor(g, r.party) }} /></u>
                      </div>
                    ))}
                    <small>{hEl.places.length} {seatWord} · click for the full result</small>
                  </>
                ) : (
                  <small>No votes counted yet</small>
                )}
              </div>
            ) : null
          }
        />
          )}
        </div>
      </div>

      {oEl ? (
        <aside className="tl-side tl-el">
          <ElDetail g={g} d={d} el={oEl} onClose={() => setOpen(null)} onFull={onOpenEl ? () => onOpenEl(oEl.id) : undefined} />
        </aside>
      ) : (
        <aside className="tl-side">
          <div className="tl-side-h">
            <b>{JUR.house}</b>
            <span className="tl-seg">
              <button className={!chamberBloc ? 'on' : ''} onClick={() => setChamberBloc(false)}>Parties</button>
              <button className={chamberBloc ? 'on' : ''} onClick={() => setChamberBloc(true)}>Blocs</button>
            </span>
          </div>
          <svg viewBox="0 0 340 184" className="tl-hemi" role="img" aria-label={`The ${JUR.house}: ${d.house} seats`}>
            {H.pts.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={H.dot} fill={dots[i] ? memberColor(g, dots[i], chamberBloc) : blank} />
            ))}
            <text x={170} y={176} textAnchor="middle" className="tl-hemi-n">{d.majority} for a majority</text>
          </svg>
          <div className="tl-legend">
            {(chamberBloc ? [] : inOrder.filter((p) => seatsOf(p) > 0)).map((p) => (
              <span key={p}><i style={{ background: partyColor(g, p) }} />{ab(g, p)}<b className="num">{seatsOf(p)}</b></span>
            ))}
          </div>
          <div className="tl-kicker">By bloc</div>
          <div className="tl-legend blocs">
            {blocTotals.map((b) => {
              // each side's largest party tonight leads it; the crossbench is listed party by party
              const ps = table.filter((p) => sideOf(p) === b.sd).sort((x, y) => seatsOf(y) - seatsOf(x) || voteOf(y) - voteOf(x));
              const head = ps[0];
              return (
                <span key={b.sd} className="tl-bloc">
                  <i style={{ background: b.sd === 'centre' ? '#8b929b' : partyColor(g, head ?? 'OTH') }} />
                  <span className="tl-bloc-n">
                    {blocName(b.sd)}
                    <em>
                      {b.sd === 'centre'
                        ? ps.filter((p) => seatsOf(p) > 0 || voteOf(p) >= 1).map((p) => `${ab(g, p)} ${seatsOf(p)}`).join(' · ')
                        : head
                          ? `Largest: ${g.parties[head]?.short ?? head} ${seatsOf(head)}${ps.length > 1 ? ` · ${ps.slice(1).filter((p) => seatsOf(p) > 0).map((p) => `${ab(g, p)} ${seatsOf(p)}`).join(' · ')}` : ''}`
                          : ''}
                    </em>
                  </span>
                  <b className="num">{b.seats}</b>
                  <small className="num">{b.vote.toFixed(1)}%</small>
                </span>
              );
            })}
          </div>
          <table className="tl-table">
            <thead>
              <tr><th>Party</th><th>Seats</th><th>+/−</th><th>Share</th><th>+/−</th></tr>
            </thead>
            <tbody>
              {table.map((p) => (
                <tr key={p}>
                  <td title={g.parties[p]?.name}><i style={{ background: partyColor(g, p) }} />{ab(g, p)}</td>
                  <td><span className="tl-pill num" style={{ background: partyColor(g, p), color: inkOn(partyColor(g, p)) }}>{seatsOf(p)}</span></td>
                  <td><Delta v={seatsOf(p) - (prevSeats[p] ?? 0)} /></td>
                  <td><span className="tl-pill num" style={{ background: `color-mix(in srgb, ${partyColor(g, p)} 16%, #fff)`, color: '#121212' }}>{voteOf(p).toFixed(1)}</span></td>
                  <td><Delta v={prevVoteOf(p) === undefined ? undefined : voteOf(p) - prevVoteOf(p)} digits={1} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </aside>
      )}

      <aside className="tl-leaders">
        {leaders.map((p) => {
          const per = g.people[g.leaders[p]];
          const col = partyColor(g, p);
          const votes = d.votes[blocOf(p)];
          return (
            <div key={p} className="tl-leader" style={{ borderLeftColor: col }}>
              <Avatar spec={per.avatar} party={col} size={40} rounded="circle" />
              <div className="tl-leader-n">
                <b>{per.last}</b>
                <small>{ab(g, p)}</small>
                <u><u style={{ width: `${Math.min(100, voteOf(p) * 2.6)}%`, background: col }} /></u>
              </div>
              <div className="tl-leader-v">
                <b className="num">{voteOf(p).toFixed(2)}%</b>
                {votes ? <small className="num">{Math.round(votes).toLocaleString()}</small> : null}
              </div>
              <b className="tl-leader-s num" style={{ background: col, color: inkOn(col) }}>{seatsOf(p)}</b>
            </div>
          );
        })}
      </aside>
    </div>
  );
}
