// The results of a list-PR election on the Elected Times, in the paper's own black and white with colour
// only for the parties: a map of the constituencies, each in the
// colour of the bloc or party that leads it, with its members as a block of dots; beside it the chamber as
// a hemicycle with the parties' (or blocs') seats and vote, and the party leaders with their results.
// Hovering a constituency shows its blocs and parties (seats, votes, share); clicking it opens the
// constituency: every party's vote, grouped by bloc, and then the members it elected.
import { useMemo, useState } from 'react';
import { JUR } from '../engine/jur';
import { seatOrder } from '../engine/mmp';
import { blocOf } from '../data/parties';
import { GeoMap } from './GeoMap';
import { partyColor } from './common';
import { Avatar } from './Avatar';
import { hcBallotOf, hcElectorates } from './TimesHc';
import { blocColor, blocName, leadColor, memberColor, partyRank, sideOf, electorateId, inkOn, type BlocSide } from './listMap';
import type { TimesData, TSeat } from './timesData';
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

export function ListResults({ g, d, onOpenEl }: { g: GameState; d: TimesData; onOpenEl?: (el: string) => void }) {
  const [bloc, setBloc] = useState(true);
  const [chamberBloc, setChamberBloc] = useState(false);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const byId = useMemo(() => Object.fromEntries(d.seats.map((s) => [s.id, s])), [d]);
  const els = useMemo(() => hcElectorates(d), [d]);
  // keyed by the constituency's id on the map (its places' ids without the place number)
  const byEl = useMemo(() => Object.fromEntries(els.filter((e) => e.places[0]).map((e) => [electorateId(e.places[0].id), e])), [els]);
  const rank = useMemo(() => partyRank(), [g.parties]);
  const blank = '#d4d4d0';
  const fill = (id: string) => {
    const s = byId[id];
    return s && decided(s) ? memberColor(g, s.winner!, bloc) : blank;
  };
  const wash = (eid: string) => {
    const e = byEl[eid];
    const first = e?.places[0];
    if (!first || !first.cands.length) return '#e9e9e6';
    return leadColor(g, Object.fromEntries(first.cands.map((c) => [c.party, c.pct])), bloc);
  };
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

  return (
    <div className="tl" data-noloc>
      <div className="tl-map">
        <div className="tl-map-bar">
          <b>{d.live && !d.done ? `${d.counted.toFixed(0)}% counted` : d.label}</b>
          <span className="tl-seg">
            <button className={bloc ? 'on' : ''} onClick={() => setBloc(true)}>Blocs</button>
            <button className={!bloc ? 'on' : ''} onClick={() => setBloc(false)}>Parties</button>
          </span>
        </div>
        <GeoMap
          fill={fill}
          rank={(id) => (byId[id] && decided(byId[id]) ? rank(byId[id].winner!) : 999)}
          wash={wash}
          selected={null}
          onSelect={(id) => setOpen(electorateId(id))}
          onElectorate={(eid) => setOpen(eid)}
          onHover={(id, pos) => setHover(id && pos ? { id, ...pos } : null)}
          version={`${bloc}${d.clock ?? ''}${d.date}`}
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
      </div>

      {oEl ? (
        <aside className="tl-side tl-el">
          <div className="tl-side-h">
            <b>{oEl.name}</b>
            <button className="tl-x" onClick={() => setOpen(null)} aria-label="Close">×</button>
          </div>
          {oRows ? (
            <>
              <small className="tl-sub">{oEl.places.length} {seatWord} · {oRows.counted >= 99.5 ? 'final' : `${oRows.counted.toFixed(0)}% counted`} · {Math.round(oRows.total).toLocaleString()} votes</small>
              {SIDES.filter((sd) => oRows.rows.some((r) => sideOf(r.party) === sd)).sort((a, b) => oRows.blocs[b].pct - oRows.blocs[a].pct).map((sd) => (
                <div key={sd} className="tl-bloc">
                  <div className="tl-bloc-h" style={{ borderColor: blocColor(g, sd) }}>
                    <i style={{ background: blocColor(g, sd) }} />
                    <b>{blocName(sd)}</b>
                    <em>{oRows.blocs[sd].seats}</em>
                    <span className="num">{Math.round(oRows.blocs[sd].votes).toLocaleString()}</span>
                    <b className="num">{oRows.blocs[sd].pct.toFixed(2)}%</b>
                  </div>
                  {oRows.rows.filter((r) => sideOf(r.party) === sd).map((r) => (
                    <div key={r.party} className="tl-prow">
                      <i style={{ background: partyColor(g, r.party) }} />
                      <span title={g.parties[r.party]?.name}>{nm(g, r.party)}</span>
                      <em>{r.seats || ''}</em>
                      <span className="num v">{Math.round(r.votes).toLocaleString()}</span>
                      <b className="num">{r.pct.toFixed(2)}%</b>
                      <Delta v={r.prevPct === undefined ? undefined : r.pct - r.prevPct} digits={1} />
                      <u><u style={{ width: `${Math.min(100, r.pct * 2)}%`, background: partyColor(g, r.party) }} /></u>
                    </div>
                  ))}
                </div>
              ))}
              <div className="tl-mps-h">Elected members</div>
              <div className="tl-mps">
                {(oBallot?.b.candidates.filter((c) => c.elected) ?? [])
                  .sort((a, b) => rank(a.party) - rank(b.party) || (a.elected ?? 0) - (b.elected ?? 0))
                  .map((c) => {
                    const per = c.personId ? g.people[c.personId] : undefined;
                    const col = partyColor(g, c.party);
                    return (
                      <div key={c.name + c.party} className="tl-mp">
                        {per ? <Avatar spec={per.avatar} party={col} size={30} rounded="circle" /> : <span className="tl-noface" style={{ background: col }} />}
                        <span className="tl-mp-n">{c.name}{c.sitting ? '' : <small> new</small>}</span>
                        <i style={{ background: col, color: inkOn(col) }}>{ab(g, c.party)}</i>
                      </div>
                    );
                  })}
                {!oBallot?.b.candidates.some((c) => c.elected) && <small className="tl-sub">No members declared yet.</small>}
              </div>
              {onOpenEl && <button className="tl-more" onClick={() => onOpenEl(oEl.id)}>The full count, every candidate ›</button>}
            </>
          ) : (
            <small className="tl-sub">No votes counted here yet.</small>
          )}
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
