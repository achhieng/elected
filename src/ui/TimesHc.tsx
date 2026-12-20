// Hare-Clark parliaments (Tasmania, the ACT) on the Elected Times: each electorate elects several
// members by quota, so the page shows electorates, not seats. The members each one returned, the
// party vote in quotas, and each party's candidates and how they fared.
import { useMemo, useState } from 'react';
import { JUR } from '../engine/jur';
import { SEAT_BY_ID } from '../engine/model';
import { fullName } from '../engine/people';
import { hcBallot, type HcBallot, type HcCandidate } from '../engine/hcBallot';
import { partyColor } from './common';
import { Avatar } from './Avatar';
import { abbr } from './SeatCard';
import { mixHex, Check } from './TimesParts';
import type { TimesData, TSeat } from './timesData';
import type { GameState } from '../engine/types';

const word = () => (JUR.id === 'tas' ? 'Division' : 'Electorate');
const electorateOf = (placeId: string) => (SEAT_BY_ID[placeId] as { electorate?: string } | undefined)?.electorate ?? placeId.replace(/-\d+$/, '');

/** The electorates and their places, in the order the map has them. */
export function hcElectorates(d: TimesData) {
  const by: Record<string, TSeat[]> = {};
  for (const s of d.seats) (by[electorateOf(s.id)] = by[electorateOf(s.id)] ?? []).push(s);
  return Object.entries(by).map(([id, places]) => ({ id, name: places[0]?.electorate ?? places[0]?.name ?? id, places }));
}

/** One electorate's ticket and count, from its places (each place carries the electorate's whole vote). */
export function hcBallotOf(g: GameState, d: TimesData, el: string): { b: HcBallot; places: TSeat[]; counted: number; final: boolean } | undefined {
  const places = d.seats.filter((s) => electorateOf(s.id) === el);
  const first = places[0];
  if (!first || !first.cands.length) return undefined;
  const prim: Record<string, number> = {};
  for (const c of first.cands) prim[c.party] = (prim[c.party] ?? 0) + (c.votes ?? c.pct);
  const winners = Object.fromEntries(places.map((s) => [s.id, s.status === 'awaiting' || !s.winner ? {} : { party: s.winner, personId: s.cands.find((c) => c.party === s.winner)?.personId }]));
  const formal = Math.max(1, (first.votesCounted || Object.values(prim).reduce((a, b) => a + b, 0)) * places.length);
  const b = hcBallot(g, el, prim, winners, formal, `${d.title}|${el}`);
  return { b, places, counted: first.pctIn, final: places.every((s) => s.status === 'won') };
}

const statusOf = (c: HcCandidate, final: boolean) => (c.elected ? (c.sitting ? (final ? 'Re-elected' : 'Re-elected (projected)') : final ? 'Elected' : 'Elected (projected)') : c.sitting ? (final ? 'Defeated' : 'Trailing') : '');

/** One electorate: its members as tiles in party colours, with a link to the full count. */
export function HcCard({ g, d, el, onOpen, sel }: { g: GameState; d: TimesData; el: string; onOpen: (el: string) => void; sel?: string | null }) {
  const r = useMemo(() => hcBallotOf(g, d, el), [g, d, el]);
  const name = r?.places[0]?.electorate ?? r?.places[0]?.name ?? el;
  const members = r ? r.b.candidates.filter((c) => c.elected).sort((a, b) => (a.elected ?? 0) - (b.elected ?? 0)) : [];
  const k = r?.places.length ?? 0;
  return (
    <div className={`thc-card ${sel && r?.places.some((p) => p.id === sel) ? 'on' : ''}`}>
      <div className="thc-card-h">
        <h4>{name}</h4>
        <small>{r ? (r.final ? 'Final' : `${Math.round(r.counted)}% counted`) : 'Awaiting results'}</small>
      </div>
      <div className="thc-tiles">
        {Array.from({ length: k }, (_, i) => {
          const c = members[i];
          const per = c?.personId ? g.people[c.personId] : undefined;
          const col = c ? partyColor(g, c.party) : '#d8d8d8';
          return (
            <button key={i} style={{ ['--tc' as string]: col }} className={`thc-tile ${c ? '' : 'empty'}`} onClick={() => onOpen(el)} title={c ? `${c.name} (${g.parties[c.party]?.short ?? c.party})` : 'Not yet decided'}>
              <span className="thc-face">{per ? <Avatar spec={per.avatar} party={col} size={46} /> : <span className="thc-noface" />}</span>
              <span className="thc-ab">{c ? abbr(g, c.party) : '…'}</span>
            </button>
          );
        })}
      </div>
      <button className="thc-more" onClick={() => onOpen(el)}>Full results ›</button>
    </div>
  );
}

/** Every electorate, after a tally of the seats each party has won so far. */
export function HcElectorates({ g, d, onOpen, sel }: { g: GameState; d: TimesData; onOpen: (el: string) => void; sel?: string | null }) {
  const els = hcElectorates(d);
  const tally: Record<string, number> = {};
  for (const s of d.seats) if (s.winner && s.status !== 'awaiting') tally[s.winner] = (tally[s.winner] ?? 0) + 1;
  const order = Object.entries(tally).sort((a, b) => b[1] - a[1]);
  return (
    <div className="thc-wrap">
      <div className="thc-overall">
        {order.map(([p, n]) => (
          <div key={p} className="thc-tot" style={{ borderBottomColor: partyColor(g, p) }}>
            <b style={{ color: partyColor(g, p) }}>{n}</b>
            <span>{abbr(g, p)}</span>
          </div>
        ))}
        {!order.length && <small className="tt-muted">No members declared yet.</small>}
      </div>
      <div className="thc-grid">
        {els.map((e) => <HcCard key={e.id} g={g} d={d} el={e.id} onOpen={onOpen} sel={sel} />)}
      </div>
    </div>
  );
}

/** The full count for one electorate: who was elected, then the party vote in quotas, party by party. */
export function HcElectoratePage({ g, d, el, onBack, onOpen }: { g: GameState; d: TimesData; el: string; onBack: () => void; onOpen: (el: string) => void }) {
  const r = useMemo(() => hcBallotOf(g, d, el), [g, d, el]);
  const [mode, setMode] = useState<'members' | 'all'>('members');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const first = r?.places[0];
  const name = first?.electorate ?? first?.name ?? el;
  if (!r || !first) {
    return (
      <div className="tt-seatpage thc-page">
        <button className="tt-back" onClick={onBack}>‹ See all {d.title.replace(/ Results$/, '')} results</button>
        <h2 className="tt-h1" data-noloc="">{word()} of {name} Results</h2>
        <p className="tt-dek">No votes have been counted here yet.</p>
      </div>
    );
  }
  const { b, final } = r;
  const total = b.candidates.reduce((a, c) => a + c.votes, 0) || 1;
  const parties = [...new Set(b.candidates.map((c) => c.party))]
    .map((p) => {
      const cs = b.candidates.filter((c) => c.party === p).sort((x, y) => y.votes - x.votes);
      const votes = cs.reduce((a, c) => a + c.votes, 0);
      const prev = first.prevCands?.find((c) => c.party === p)?.pct;
      return { p, cs, votes, pct: (votes / total) * 100, quotas: votes / b.quota, won: cs.filter((c) => c.elected).length, swing: prev !== undefined ? (votes / total) * 100 - prev : undefined };
    })
    .sort((x, y) => y.votes - x.votes);
  const maxQ = Math.max(1, ...parties.map((x) => x.quotas));
  const shown = (mode === 'members' ? b.candidates.filter((c) => c.elected || c.sitting) : [...b.candidates]).sort((x, y) => (x.elected && y.elected ? (x.elected ?? 0) - (y.elected ?? 0) : x.elected ? -1 : y.elected ? 1 : y.votes - x.votes));
  const maxV = Math.max(1, ...b.candidates.map((c) => c.votes));
  const others = hcElectorates(d).filter((x) => x.id !== el);
  const Row = ({ c, sub }: { c: HcCandidate; sub?: boolean }) => {
    const per = c.personId ? g.people[c.personId] : undefined;
    const col = partyColor(g, c.party);
    const st = statusOf(c, final);
    return (
      <div className={`thc-row ${sub ? 'sub' : ''} ${c.elected ? 'won' : ''}`} style={{ ['--pc' as string]: col }}>
        <i className="thc-fill" style={{ width: `${(c.votes / maxV) * 100}%`, background: mixHex(col, '#ffffff', 0.78) }} />
        {!sub && <span className="thc-face sm">{per ? <Avatar spec={per.avatar} party={col} size={34} /> : <span className="thc-noface" />}</span>}
        <span className="thc-who">
          <b>{c.name}{c.sitting ? <small> (MP)</small> : null}</b>
          {!sub && <small>{c.party === 'IND' ? 'Independent' : g.parties[c.party]?.name ?? c.party}</small>}
          {sub && st && <small className={`thc-st ${c.elected ? 'ok' : ''}`}>{c.elected ? '✓ ' : ''}{st}</small>}
        </span>
        <span className="thc-num">{c.pct.toFixed(1)}%</span>
        <span className="thc-num">{c.quotas.toFixed(2)}</span>
        {!sub && <span className={`thc-st ${c.elected ? 'ok' : ''}`}>{c.elected ? <><Check color={col} /> </> : null}{st || '—'}</span>}
      </div>
    );
  };
  return (
    <div className="tt-seatpage thc-page">
      <button className="tt-back" onClick={onBack}>‹ See all {d.title.replace(/ Results$/, '')} results</button>
      <h2 className="tt-h1" data-noloc="">{word()} of {name} Results</h2>
      <div className="tt-sp-meta">
        <span>{b.k} members</span>
        <span>{JUR.listPR ? `A seat's worth about ${Math.round(b.quota * (b.k + 1) / b.k).toLocaleString()} votes (${(100 / b.k).toFixed(1)}%)` : `Quota ${b.quota.toLocaleString()} votes (${(100 / (b.k + 1)).toFixed(1)}%)`}</span>
        <span>{final ? 'Final figures' : `${Math.round(r.counted)}% of the vote counted`}</span>
        <span>{(first.enrolment * b.k).toLocaleString()} enrolled</span>
      </div>
      <div className="thc-layout">
        <div>
          <section className="tt-sp-sec">
            <div className="tt-sechead">
              <h4>{mode === 'members' ? 'The members' : 'All candidates'}</h4>
              <div className="tt-seg">
                <button className={mode === 'members' ? 'on' : ''} onClick={() => setMode('members')}>Member summary</button>
                <button className={mode === 'all' ? 'on' : ''} onClick={() => setMode('all')}>All candidates</button>
              </div>
            </div>
            <div className="thc-head"><span /><span>Candidate</span><span className="r">{JUR.listPR ? (JUR.listPR.open ? 'Personal' : 'Share') : 'Vote'}</span><span className="r">{JUR.listPR ? 'Seats’ worth' : 'Quotas'}</span><span className="r">Status</span></div>
            {shown.map((c) => <Row key={c.party + c.name} c={c} />)}
          </section>
          <section className="tt-sp-sec">
            <div className="tt-sechead">
              <h4>{JUR.listPR ? 'The party lists' : 'Party vote count'}</h4>
              <small className="tt-muted">{JUR.listPR ? `Seats are shared by ${JUR.listPR.first === 1 ? 'Sainte-Laguë' : `modified Sainte-Laguë (first divisor ${JUR.listPR.first})`}. Open a party to see its list.` : `A quota is ${b.quota.toLocaleString()} votes. Open a party to see its candidates.`}</small>
            </div>
            <div className="thc-head party"><span>Party</span><span className="r">Vote</span><span className="r">{JUR.listPR ? 'Seats’ worth' : 'Quotas'}</span><span /></div>
            {parties.map((x) => {
              const col = partyColor(g, x.p);
              const isOpen = !!open[x.p];
              return (
                <div key={x.p} className="thc-party">
                  <button className="thc-prow" style={{ ['--pc' as string]: col }} onClick={() => setOpen({ ...open, [x.p]: !isOpen })}>
                    <i className="thc-fill" style={{ width: `${(x.quotas / maxQ) * 100}%`, background: mixHex(col, '#ffffff', 0.72) }} />
                    <span className="thc-who">
                      <b>{x.p === 'IND' ? 'Independents' : g.parties[x.p]?.name ?? x.p}</b>
                      <small>{x.won} elected{x.swing !== undefined ? ` · ${x.swing >= 0 ? '+' : '−'}${Math.abs(x.swing).toFixed(1)}% swing` : ''}</small>
                    </span>
                    <span className="thc-num"><b>{x.pct.toFixed(1)}%</b></span>
                    <span className="thc-num">{x.quotas.toFixed(2)}</span>
                    <span className="thc-caret">{isOpen ? '▴' : '▾'}</span>
                  </button>
                  {isOpen && x.cs.map((c) => <Row key={c.name} c={c} sub />)}
                </div>
              );
            })}
          </section>
        </div>
        <aside className="thc-side">
          <h4>Other electorates</h4>
          {others.map((o) => <HcCard key={o.id} g={g} d={d} el={o.id} onOpen={onOpen} />)}
        </aside>
      </div>
    </div>
  );
}

export { fullName };
