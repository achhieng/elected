import { useEffect } from 'react';
import { COAL_NAME, JUR, JURISDICTIONS, coalParty, type JurId } from '../engine/jur';
import { useMemo, useState } from 'react';
import { BigCount, NationalVote } from '../ui/Times';
import { CouncilPage, FlipsTable, Hemicycle, Pendulum, hasUpper } from '../ui/TimesPages';
import { recordData, sides } from '../ui/timesData';
import { useStore } from '../store';
import { sfx } from '../ui/sfx';
import { GeoMap } from '../ui/GeoMap';
import { PartyResultsTable, electorateVotes } from '../ui/PartyTable';
import { mmpBlocs } from '../engine/mmp';
import { partyColor, PartyDot, PersonLink, Icon } from '../ui/common';
import { Avatar } from '../ui/Avatar';
import { SEATS, SEAT_BY_ID, lastFederal, coalitionSeats, MAJORITY } from '../engine/model';
import { CONCESSIONS, offerConcession, concludeNegotiation, leaningOf, playerCanNegotiate, playerOnCrossbench, declareSupport } from '../engine/election';
import { fullName } from '../engine/people';
import { fmtDate } from '../engine/setup';
import { msg, isLeader, govLeadIds } from '../engine/helpers';
import { retire } from '../engine/career';
import { dissolveParliament } from '../engine/crisis';
import { nationalTwoParty } from '../engine/model';
import { FormationPanel, FirstSittingCard } from '../ui/Formation';
import type { ElectionRecord, GameState } from '../engine/types';

const CN_ = () => COAL_NAME[JUR.id];

export function ResultsScreen() {
  const CN = CN_();
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const openWiki = useStore((s) => s.openWiki);
  const save = useStore((s) => s.save);
  const endSpectate = useStore((s) => s.endSpectate);
  // the tally room applauds the result
  useEffect(() => {
    // the result is in
    sfx('fanfare');
  }, []);
  const sp = useStore((s) => s.spectating);
  const spectator = !!g.flags.spectator && !!sp;
  const rec = lastFederal(g)!;
  const prev = g.elections.filter((e) => e.kind === 'federal').slice(-2)[0];
  const alp = rec.partySeats.ALP ?? 0;
  const coal = coalitionSeats(rec.partySeats);
  const me = g.people[g.player.personId];
  const nzGov = [g.government.party, ...(g.government.partners ?? [])].map((p) => g.parties[p]?.short ?? p);
  const nzHeadline = `${nzGov[0]}${nzGov.length > 1 ? `–${nzGov.slice(1).join('–')} coalition` : ''} ${prev.government === g.government.party || (!prev.government && g.government.party === 'LIB') ? 'returned to government' : 'wins government'}`;
  // the United States: the House changes hands or not; the presidency is its own story
  const usHouse = alp > coal ? 'ALP' : 'LIB';
  const usPrevHouse = prev ? ((prev.partySeats.ALP ?? 0) > coalitionSeats(prev.partySeats) ? 'ALP' : 'LIB') : usHouse;
  const usPres = rec.us?.presWinner;
  const usHeadline = usPres
    ? `${g.people[g.government.pmId] ? `${g.people[g.government.pmId].first} ${g.people[g.government.pmId].last}` : g.parties[usPres]?.short} wins the White House`
    : `${usHouse === 'ALP' ? 'Democrats' : 'Republicans'} ${usHouse === usPrevHouse ? 'hold' : 'win'} the House`;
  const headline = JUR.presidential ? usHeadline : g.phase === 'negotiation' ? 'Hung parliament' : g.flags.snapElection ? 'Parliament deadlocked' : JUR.mmp || JUR.nordic ? nzHeadline : g.government.bloc === 'labor' ? (prev.government === 'ALP' || prev.real ? 'Labor returned to government' : 'Labor wins government') : prev.government === 'LIB' ? `The ${CN} is returned` : `The ${CN} wins government`;
  const changed = Object.values(rec.seats).filter((r) => r.winner !== r.prevHolder);
  const pm = g.people[g.government.pmId];
  const continueGame = () => {
    act((d) => {
      d.phase = 'term';
      d.night = undefined;
      if (d.flags.snapElection) {
        d.flags.snapElection = false;
        dissolveParliament(d, 'the confidence of the new Parliament');
        return;
      }
      d.player.hours = 40;
      d.player.energy = Math.min(100, d.player.energy + 40);
      msg(d, { from: d.chiefOfStaffId, title: 'A new term begins', body: `${d.lastResult?.personal ?? ''} The next federal election is due by ${fmtDate(d.electionDate)}.`, kind: 'info' });
    });
    save('autosave');
  };
  // the page as the Elected Times reports it: the same headline type, seat count and vote table
  const td = useMemo(() => recordData(g, rec), [g, rec]);
  const TS = sides(g, td);
  const winSide = TS.a.won >= td.majority ? TS.a : TS.b.won >= td.majority ? TS.b : null;
  return (
    <div className="results tt tt-results">
      <header className="results-head tt-rs-head">
        <div className="tt-rs-kicker">{rec.label} · {fmtDate(rec.date)}</div>
        <h1 className="results-title tt-rs-title">{headline}</h1>
        {g.phase !== 'negotiation' && pm && (
          <div className="tt-rs-dek">
            <Avatar spec={pm.avatar} party={partyColor(g, pm.party)} size={40} rounded="circle" />
            <span>
              {JUR.presidential ? (
                <>
                  <PersonLink id={pm.id} /> {JUR.id === 'usst' ? `${(g.government.since ?? '') > rec.date ? 'will be Governor' : 'remains Governor'}, with ${usHouse === g.government.party ? 'the Governor’s party' : 'the other party'} in control of the ${JUR.house}.` : usPres ? (rec.us?.ev ? `will be President, with ${rec.us.ev[usPres] ?? 0} electoral votes.` : 'will be President.') : `remains President, with ${usHouse === g.government.party ? 'the President’s party in control of the House' : 'the opposition in control of the House'}.`}
                </>
              ) : (
                <>
                  <PersonLink id={pm.id} /> will be Prime Minister of a {JUR.mmp && nzGov.length > 1 ? `${g.government.type === 'minority' ? 'minority ' : ''}coalition` : g.government.type} government.
                </>
              )}
            </span>
          </div>
        )}
      </header>
      {spectator ? (
        <div className="results-foot tt-rs-actions">
          {g.phase === 'negotiation' && <span className="small muted grow">No party has a majority. The crossbench will decide who governs; you will hear the outcome.</span>}
          <button className="btn" onClick={() => openWiki(`election:${rec.id}`)}>
            <Icon name="book" /> Read the Election in Pollypedia
          </button>
          <button className="btn" onClick={() => useStore.getState().openModal({ kind: 'times', recId: rec.id })}>
            <Icon name="news" /> The Elected Times Results
          </button>
          <button className="btn primary lg" onClick={endSpectate} data-noloc>
            Back To {sp!.main.settings.jurisdiction === 'federal' || !sp!.main.settings.jurisdiction ? 'Federal Parliament' : `${JURISDICTIONS[sp!.main.settings.jurisdiction as JurId].name} Parliament`} <Icon name="fwd" />
          </button>
        </div>
      ) : g.phase === 'negotiation' ? null : (
        <div className="results-foot tt-rs-actions">
          {g.player.role === 'member' && !me.seatId ? null : null}
          <button className="btn" onClick={() => openWiki(`election:${rec.id}`)}>
            <Icon name="book" /> Read the Election in Pollypedia
          </button>
          <button className="btn" onClick={() => useStore.getState().openModal({ kind: 'times', recId: rec.id })}>
            <Icon name="news" /> The Elected Times Results
          </button>
          {g.player.role === 'member' && (
            <button className="btn" onClick={() => act((d) => retire(d))}>
              Retire from Politics
            </button>
          )}
          <button className="btn primary lg" onClick={continueGame}>
            {g.flags.snapElection ? 'To the Snap Election' : g.player.role === 'member' ? 'Carry on as a Party Member' : 'Begin the New Term'} <Icon name="fwd" />
          </button>
        </div>
      )}
      <BigCount g={g} d={td} S={TS} winner={winSide} />
      {!JUR.hareClark && <Hemicycle g={g} d={td} />}
      {g.phase === 'negotiation' && (g.formation?.active ? <FormationPanel /> : <Negotiation />)}
      <div className="tt-rs-cards">
        {!spectator && (
          <div className="panel results-box">
            <div className="row" style={{ gap: 12 }}>
              <Avatar spec={me.avatar} party={partyColor(g, me.party)} size={56} rounded="circle" />
              <div>
                <b>Your result</b>
                <p className="small" style={{ margin: 0 }}>{g.lastResult?.personal}</p>
              </div>
            </div>
          </div>
        )}
      </div>
      {/* the vote across the whole state or nation, full width, with the two-party count beside it */}
      <section className="tt-rs-full">
        <NationalVote g={g} d={td} />
      </section>
      <div className="tt-rs-two">
        <section className="tt-rs-flips">
          <FlipsTable g={g} d={td} onPick={(id) => openWiki(`seat:${id}`)} />
          {changed.length === 0 && <p className="tt-muted">No seats changed hands.</p>}
        </section>
        <section className="tt-rs-map">
          <h3 className="tt-rs-h">The New Map</h3>
          <div className="results-map">
            <GeoMap fill={(id) => partyColor(g, rec.seats[id].winner)} opacity={(id) => (rec.seats[id].winner !== rec.seats[id].prevHolder ? 1 : 0.55)} onSelect={(id) => openWiki(`seat:${id}`)} />
          </div>
          <div className="tt-muted tt-rs-note">Bright seats changed hands. Click a seat for its Pollypedia page.</div>
        </section>
      </div>
      <section className="tt-rs-full">
        <Pendulum g={g} d={td} S={TS} onPick={(id) => openWiki(`seat:${id}`)} />
      </section>
      {rec.senate && hasUpper() && (
        <section className="tt-rs-full">
          <CouncilPage g={g} d={td} results={rec.senate.states} done />
        </section>
      )}
    </div>
  );
}

/** New Zealand: every party's seats, the blocs together, and the party and electorate votes, largest first. */
function NzTally({ g, rec }: { g: GameState; rec: ElectionRecord }) {
  const seats = rec.partySeats;
  const house = Object.values(seats).reduce((a, b) => a + b, 0);
  const maj = Math.floor(house / 2) + 1;
  const name = (p: string) => (p === 'IND' ? 'Independents' : p === 'OTH' ? 'Others' : g.parties[p]?.short ?? p);
  const gov = (g.phase as string) === 'negotiation' ? [] : [g.government.party, ...(g.government.partners ?? [])];
  const govRight = gov.includes('LIB');
  const blocs = [
    { key: 'right', label: 'Right', parties: mmpBlocs().right },
    { key: 'left', label: 'Left', parties: mmpBlocs().left },
  ].sort((a, b) => (govRight ? (a.key === 'right' ? -1 : 1) : a.key === 'left' ? -1 : 1));
  const others = Object.keys(seats).filter((p) => seats[p] > 0 && !mmpBlocs().left.includes(p) && !mmpBlocs().right.includes(p));
  const pv = Object.entries(rec.primary as Record<string, number>)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => [k === 'COAL' ? 'LIB' : k, v] as [string, number])
    .sort((a, b) => b[1] - a[1]);
  const ev = electorateVotes(rec);
  const evRows = Object.entries(ev.pct).sort((a, b) => b[1] - a[1]);
  const split = (p: string) => (rec.mmp ? [rec.mmp.electorates[p] ?? 0, rec.mmp.list[p] ?? 0] : undefined);
  return (
    <div className="nzr">
      {[...blocs.map((b) => ({ ...b, parties: b.parties.filter((p) => (seats[p] ?? 0) > 0).sort((x, y) => (seats[y] ?? 0) - (seats[x] ?? 0)) })), { key: 'other', label: 'Others', parties: others }]
        .filter((b) => b.parties.length)
        .map((b) => {
          const total = b.parties.reduce((a, p) => a + (seats[p] ?? 0), 0);
          const governing = b.parties.some((p) => gov.includes(p));
          return (
            <div key={b.key} className={`nzr-bloc ${governing ? 'gov' : ''}`}>
              <div className="nzr-head">
                <b>{b.label}</b>
                {b.key !== 'other' && (
                  <span className="tiny muted">
                    {total} of {house} · {total >= maj ? 'a majority' : `${maj - total} short`}
                    {governing ? ' · Government' : ''}
                  </span>
                )}
              </div>
              <div className="nzr-parties">
                {b.parties.map((p) => {
                  const sp = split(p);
                  return (
                    <div key={p} className="nzr-party" style={{ ['--pc' as string]: partyColor(g, p) }}>
                      <span className="num">{seats[p]}</span>
                      <b>{name(p)}</b>
                      {sp && (
                        <small>
                          {sp[0]} electorate · {sp[1]} list
                        </small>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      {(g.phase as string) !== 'negotiation' && (g.government.agreement ?? []).length > 0 && (
        <div className="small">
          <b>Coalition agreement:</b>{' '}
          {g.government.agreement!.map((x) => `${name(x.party)}: ${x.ministers} minister${x.ministers === 1 ? '' : 's'}${x.deputyPm ? ' and the Deputy Prime Minister' : ''}${x.portfolios.length ? ` (${x.portfolios.slice(0, 4).join(', ')})` : ''}`).join(' · ')}
        </div>
      )}
      <div className="small">
        <b>Party vote:</b> {pv.map(([p, v]) => `${name(p)} ${v.toFixed(1)}%`).join(' · ')}
      </div>
      <div className="small muted">
        <b>Electorate vote:</b> {evRows.map(([p, v]) => `${name(p)} ${v.toFixed(1)}%`).join(' · ')}
      </div>
    </div>
  );
}

function Negotiation() {
  const CN = CN_();
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const n = g.negotiation!;
  const me = g.people[g.player.personId];
  const canNegotiate = playerCanNegotiate(g);
  const onCross = playerOnCrossbench(g);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [demand, setDemand] = useState('');
  const units = [...new Set(n.crossbench.map((c) => c.unit ?? c.personId))];
  const myUnit = onCross ? (me.party && me.party !== 'IND' ? me.party : me.id) : undefined;
  return (
    <div className="panel results-box negotiation">
      <h2>Negotiating with the Crossbench</h2>
      <p className="small">
        Labor has {n.seats.labor} seats and the {CN} {n.seats.coalition}. {MAJORITY} are needed to govern. Crossbench parties negotiate as a bloc; independents negotiate one by one.{' '}
        {canNegotiate ? `${isLeader(g) ? 'As leader' : 'As one of your party’s negotiators (concessions cost 1 PC more than for the leader)'}, you have ${g.player.pc} political capital to spend.` : onCross ? 'You hold part of the balance of power. Decide who you will back, and what you want for it.' : 'The leaders are negotiating behind closed doors.'}
      </p>
      {onCross && (
        <div className="card neg-me">
          <b className="small">Your Position</b>
          <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
            <select className="input" style={{ padding: '4px 6px' }} value={demand} onChange={(e) => setDemand(e.target.value)}>
              <option value="">Your price: choose a demand…</option>
              {CONCESSIONS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {(['labor', 'coalition', 'none'] as const).map((side) => (
              <button key={side} className={`btn sm ${n.playerChoice?.side === side ? 'primary' : ''}`} onClick={() => toast(act((d) => declareSupport(d, side, demand || undefined)) as string)}>
                {side === 'labor' ? 'Back Labor' : side === 'coalition' ? `Back the ${CN}` : 'Back Neither'}
              </button>
            ))}
          </div>
        </div>
      )}
      <table className="data">
        <thead>
          <tr><th>Negotiating as</th><th>Members</th><th>Leaning</th><th>Relationship</th>{canNegotiate && <th>Offer</th>}</tr>
        </thead>
        <tbody>
          {units.map((u) => {
            const rows = n.crossbench.filter((c) => (c.unit ?? c.personId) === u);
            const people = rows.map((c) => g.people[c.personId]).filter(Boolean);
            const lean = rows[0]?.leaning;
            const warmth = people.reduce((a, p) => a + p.warmth, 0) / Math.max(1, people.length);
            const isBloc = !!g.parties[u];
            return (
              <tr key={u} className={u === myUnit ? 'neg-mine' : ''}>
                <td>
                  <PartyDot id={people[0]?.party ?? 'IND'} size={8} /> {isBloc ? <b>{g.parties[u].name}</b> : <PersonLink id={u} />}
                  <div className="tiny muted">{isBloc ? `Bloc of ${people.length}` : 'Independent'}{u === myUnit ? ' · you' : ''}</div>
                </td>
                <td className="small">{people.map((p) => `${fullName(p)}${p.seatId ? ` (${SEAT_BY_ID[p.seatId].name})` : ''}`).join(', ')}</td>
                <td className="small">{lean === 'labor' ? 'Leans Labor' : lean === 'coalition' ? `Leans ${CN}` : 'Undecided'}</td>
                <td className="small num">{warmth > 0 ? '+' : ''}{Math.round(warmth)}{(n.offers[u] ?? []).length ? ` · offered ${(n.offers[u] ?? []).length}` : ''}</td>
                {canNegotiate && (
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      <select className="input" style={{ padding: '4px 6px' }} value={pick[u] ?? ''} onChange={(e) => setPick({ ...pick, [u]: e.target.value })}>
                        <option value="">Choose a concession…</option>
                        {CONCESSIONS.map((c2) => (
                          <option key={c2.id} value={c2.id} disabled={(n.offers[u] ?? []).includes(c2.id)}>
                            {c2.name} ({c2.pc + (isLeader(g) ? 0 : 1)} PC)
                          </option>
                        ))}
                      </select>
                      <button className="btn sm" disabled={!pick[u]} onClick={() => toast(act((d) => offerConcession(d, u, pick[u])) as string)}>
                        Offer
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
        <button className="btn primary" disabled={onCross && !n.playerChoice} title={onCross && !n.playerChoice ? 'Declare your position first' : undefined} onClick={() => act((d) => concludeNegotiation(d))}>
          {canNegotiate || onCross ? 'Conclude Negotiations' : 'See Who Forms Government'}
        </button>
      </div>
    </div>
  );
}

export function leaning(g: GameState, id: string) {
  return leaningOf(g, g.people[id]);
}

export { fullName, SEATS };

/**
 * Australia (and Hare-Clark): each side's parties as shaded seat cards with the change in seats,
 * then every party's primary vote and swing, and the two-party-preferred with its swing.
 */
function AuTally({ g, rec, prev }: { g: GameState; rec: ElectionRecord; prev?: ElectionRecord }) {
  const CN = CN_();
  const seats = rec.partySeats;
  const house = Object.values(seats).reduce((a, b) => a + b, 0);
  const maj = Math.floor(house / 2) + 1;
  const before = (p: string) => prev?.partySeats[p] ?? 0;
  const name = (p: string) => (p === 'IND' ? 'Independents' : p === 'OTH' ? 'Others' : g.parties[p]?.short ?? p);
  const coalP = (p: string) => ['LIB', 'NAT', 'LNP', 'CLP'].includes(p);
  const gov = (g.phase as string) === 'negotiation' ? [] : govLeadIds(g);
  const all = Object.keys({ ...seats, ...(prev?.partySeats ?? {}) }).filter((p) => (seats[p] ?? 0) > 0 || before(p) > 0);
  const groups = [
    { key: 'alp', label: 'Labor', parties: all.filter((p) => p === 'ALP') },
    { key: 'coal', label: CN, parties: all.filter(coalP) },
    { key: 'cross', label: 'Crossbench', parties: all.filter((p) => p !== 'ALP' && !coalP(p)) },
  ]
    .map((x) => ({ ...x, parties: x.parties.sort((a, b) => (seats[b] ?? 0) - (seats[a] ?? 0)) }))
    .filter((x) => x.parties.length)
    .sort((a, b) => (a.parties.some((p) => gov.includes(p)) ? -1 : b.parties.some((p) => gov.includes(p)) ? 1 : 0));
  const blocName = (b: string) => (b === 'COAL' ? CN : b === 'IND' ? 'Independents' : b === 'OTH' ? 'Others' : g.parties[b]?.short ?? b);
  const blocColour = (b: string) => partyColor(g, b === 'COAL' ? coalParty() : b === 'OTH' ? undefined : b);
  const prim = Object.entries(rec.primary).filter(([, v]) => v > 0.05).sort((a, b) => b[1] - a[1]);
  const maxP = Math.max(10, ...prim.map(([, v]) => v));
  const tppSwing = prev ? rec.tpp - prev.tpp : undefined;
  return (
    <div className="nzr au">
      {groups.map((x) => {
        const total = x.parties.reduce((a, p) => a + (seats[p] ?? 0), 0);
        const governing = x.parties.some((p) => gov.includes(p)) && x.key !== 'cross';
        return (
          <div key={x.key} className={`nzr-bloc ${governing ? 'gov' : ''}`}>
            <div className="nzr-head">
              <b>{x.label}</b>
              <span className="tiny muted">
                {total} of {house}
                {x.key !== 'cross' ? ` · ${total >= maj ? 'a majority' : `${maj - total} short`}` : ''}
                {governing ? ' · Government' : ''}
              </span>
            </div>
            <div className="nzr-parties">
              {x.parties.map((p) => {
                const d = (seats[p] ?? 0) - before(p);
                return (
                  <div key={p} className="nzr-party" style={{ ['--pc' as string]: partyColor(g, p) }}>
                    <span className="num">{seats[p] ?? 0}</span>
                    <b>{name(p)}</b>
                    {prev && <small className={d > 0 ? 'pos-t' : d < 0 ? 'neg-t' : ''}>{d === 0 ? 'no change' : `${d > 0 ? '+' : '−'}${Math.abs(d)} seat${Math.abs(d) === 1 ? '' : 's'}`}</small>}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      <div className="aur-votes">
        <div className="aur-col">
          <span className="aur-h">Primary Vote</span>
          {prim.map(([b, v]) => {
            const was = (prev?.primary as Record<string, number> | undefined)?.[b];
            const sw = was !== undefined ? v - was : undefined;
            return (
              <div key={b} className="aur-row">
                <span className="aur-sq" style={{ background: blocColour(b) }} />
                <span className="aur-name">{blocName(b)}</span>
                <span className="aur-bar"><i style={{ width: `${(v / maxP) * 100}%`, background: blocColour(b) }} /></span>
                <b className="num">{v.toFixed(1)}</b>
                <span className={`num tiny ${sw === undefined ? 'muted' : sw >= 0 ? 'pos-t' : 'neg-t'}`}>{sw === undefined ? '' : `${sw >= 0 ? '+' : '−'}${Math.abs(sw).toFixed(1)}`}</span>
              </div>
            );
          })}
        </div>
        <div className="aur-col">
          {!JUR.noTpp && (() => {
            const two = nationalTwoParty(rec.primary as Record<string, number>);
            const pct = two.classic ? rec.tpp : two.pct;
            return (
              <>
                <span className="aur-h">{two.classic ? 'Two-Party Preferred' : `Two-Candidate Preferred: ${blocName(two.a)} v ${blocName(two.b)}`}</span>
                <div className="aur-tpp-l">
                  <span style={{ color: blocColour(two.a) }}><b className="num">{pct.toFixed(1)}</b> {blocName(two.a)}</span>
                  <span style={{ color: blocColour(two.b) }}>{blocName(two.b)} <b className="num">{(100 - pct).toFixed(1)}</b></span>
                </div>
                <div className="aur-tpp">
                  <i style={{ width: `${pct}%`, background: blocColour(two.a) }} />
                  <i style={{ width: `${100 - pct}%`, background: blocColour(two.b) }} />
                  <em />
                </div>
                {two.classic && tppSwing !== undefined && <span className="small">{Math.abs(tppSwing).toFixed(1)}% swing to {tppSwing >= 0 ? 'Labor' : `the ${CN}`}</span>}
                {!two.classic && <span className="small">{blocName([two.a, two.b].find((x) => x !== 'ALP' && x !== 'COAL') ?? two.b)} has broken the two-party mould: the national count is no longer Labor against the {CN}.</span>}
              </>
            );
          })()}
          <span className="tiny muted">{maj} seats for a majority of {house}.</span>
        </div>
      </div>
    </div>
  );
}
