// Pre-selection night, counted and shown the way election night is: the Elected Times live results
// page, with each party's ballots counting in seat by seat. The factions stand where the parties do
// on election night (colours, holds and gains, the winner's banner), each candidate in a seat is a row
// of the results table, and the final two after preferences carry the decision.
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useStore } from '../store';
import type { GameState, Person } from '../engine/types';
import type { Party } from '../data/parties';
import type { TSeat, TCand } from './timesData';
import { ResultsTable, TcpTable, PrefFlow, TimesPatterns, seatFill, RatingChip, MarginBox, SeatTip, Check, Roll, FocusMap, ChanceDial, MarginDial, mixHex } from './TimesParts';
import { seatChance, type TimesData } from './timesData';
import { Avatar } from './Avatar';
import { GeoMap } from './GeoMap';
import { TicketBallot } from './TicketResults';
import { geoFor } from '../data/geo';
import fedSeats from '../data/seats.json';
import { SPEEDS, TICK_MS } from '../screens/ElectionNight';
import { factionAbbr } from './Primaries';
import { Glyph } from './Glyph';
import { fmtDate } from '../engine/setup';
import { NightMusic } from './NightMusic';
import { JUR, JURISDICTIONS, type JurId } from '../engine/jur';
import { JUR_NAME } from './jurs';
import { protegeIds } from '../engine/helpers';
import { candAvatar, resultLine, type PrimaryRace, type PrimarySeason } from '../engine/primaries';
import { nightOf, facColor, type World } from './Primaries';
import { candShade } from '../engine/usPrimary';
import { US_STATE_NAMES } from '../data/us';
import { US_STATE_CODE } from '../engine/jur';

/** America: a primary is not a contest of factions. The page counts sitting members renominated and new
 *  nominees, each candidate is a shade of the party's own colour, and the words are a primary's. */
const isUs = (jur: string) => jur === 'us' || jur === 'usst';
const usParty = (p: string, short?: string) => (p === 'ALP' ? 'Democratic' : p === 'LIB' ? 'Republican' : short ?? p);

const h01 = (t: string) => {
  let h = 2166136261;
  for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10000) / 10000;
};
const contested = (r: PrimaryRace) => r.cands.length > r.places;
const mainJur = (g: GameState) => (g.settings.jurisdiction ?? 'federal') as JurId;
const ORDER = ['ALP', 'LIB', 'LNP', 'NAT', 'CLP', 'GRN', 'ACTNZ', 'ONP', 'TPM'];
const partiesIn = (races: PrimaryRace[]) => [...new Set(races.map((r) => r.party))].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
/** How far a ballot has been counted at time t of the night (0 to 1). Unopposed ballots are declared at once. */
export const revealOf = (r: PrimaryRace, t: number) => (contested(r) ? Math.max(0, Math.min(1, (t - h01(r.id) * 0.62) / 0.36)) : 1);

interface View {
  us: boolean;
  g2: GameState;
  seats: TSeat[];
  map: Record<string, TSeat>;
  facs: { id: string; name: string; color: string; share: number }[];
  won: Record<string, number>;
  ahead: Record<string, number>;
  votes: Record<string, number>;
  total: number;
  counted: number;
  prevShare?: Record<string, number>;
  prevYear?: number;
  calls: { at: number; seatId: string; text: string; fac: string; gain: boolean }[];
}

/** The night as election-night data for one party's seat ballots, at time t. */
function buildView(w: GameState, season: PrimarySeason, party: string, t: number): View {
  const P = w.parties[party];
  const us = isUs(season.jur);
  const pcol = P?.color ?? '#6b7280';
  const facs = us
    ? [{ id: 'inc', name: 'Sitting Members', color: pcol, share: 0 }, { id: 'new', name: 'New Nominees', color: mixHex(pcol, '#ffffff', 0.5), share: 0 }]
    : (P?.factions ?? []).map((f) => ({ id: f.id, name: f.name, color: f.color ?? '#8a8f98', share: f.share ?? 0 }));
  const facOf = (id: string) => facs.find((f) => f.id === id);
  /** what a candidate counts as on the page: their faction, or in America whether they hold the seat */
  const kindOf = (c: { faction: string; inc?: unknown }) => (us ? (c.inc ? 'inc' : 'new') : c.faction);
  const year = Number(season.date.slice(0, 4));
  const races = season.races.filter((r) => r.kind === 'seat' && r.party === party);
  // a candidate is a "party" of the results table; a faction is a "party" of the map
  const parties: Record<string, Party> = { ...w.parties };
  const people: Record<string, Person> = { ...w.people };
  const facParty = (id: string, name: string, color: string, abbr: string) => ({ id, name, short: name, color, custom: true, abbr, bloc: 'other', factions: [] }) as unknown as Party;
  for (const f of facs) parties[f.id] = facParty(f.id, f.name, f.color, us ? (f.id === 'inc' ? 'INC' : 'NEW') : factionAbbr(w, party, f.id));
  for (const r of races)
    for (const [ci, c] of r.cands.entries()) {
      const f = facOf(kindOf(c));
      parties[c.id] = us
        ? facParty(c.id, c.inc ? 'Incumbent' : r.cands.some((y) => y.inc) ? 'Challenger' : 'Candidate', candShade(party, ci, pcol), (c.name.split(' ').slice(-1)[0] ?? '').slice(0, 3).toUpperCase())
        : facParty(c.id, f?.name ?? 'Unaligned', f?.color ?? '#8a8f98', factionAbbr(w, party, c.faction));
      if (!people[c.id]) {
        const [first, ...rest] = c.name.split(' ');
        people[c.id] = { id: c.id, first, last: rest.join(' '), gender: c.g, born: c.born ?? year - 45, avatar: candAvatar(w.people, c, year), party, faction: c.faction, history: [], alive: true } as unknown as Person;
      }
    }
  const g2 = { ...w, parties, people } as GameState;
  // the previous pre-selections, for the faction vote's change
  const prev = (w.primaryArchive ?? []).filter((y) => y.kind === 'general' && y.done && y.date < season.date).slice(-1)[0];
  const seats: TSeat[] = [];
  const map: Record<string, TSeat> = {};
  const won: Record<string, number> = {};
  const ahead: Record<string, number> = {};
  const votes: Record<string, number> = {};
  let total = 0;
  let full = 0;
  const calls: View['calls'] = [];
  for (const r of races) {
    const k = revealOf(r, t);
    const fp = r.rounds?.[0] ?? {};
    const inc = r.cands.find((c) => c.inc);
    const prevRace = prev?.races.find((y) => y.kind === 'seat' && y.seatId === r.seatId && y.party === party);
    const prevFac = us ? (inc ? 'inc' : undefined) : inc?.faction ?? prevRace?.cands.find((c) => c.id === prevRace.order?.[0])?.faction;
    let cands: TCand[];
    if (!contested(r)) cands = r.cands.map((c) => ({ party: c.id, personId: c.id, votes: Math.round(fp[c.id] ?? 0), pct: 100 }));
    else {
      const raw = r.cands.map((c) => {
        // the first branches in are not the whole picture: early counts wander before they settle
        const wob = 1 + (h01(r.id + c.id + 'w') - 0.5) * 0.4 * (1 - k);
        return { c, v: Math.round((fp[c.id] ?? 0) * k * wob) };
      });
      const sum = raw.reduce((a, x) => a + x.v, 0) || 1;
      cands = raw.map(({ c, v }) => ({ party: c.id, personId: c.id, votes: v, pct: (v / sum) * 100 })).sort((a, b) => b.votes - a.votes);
      for (const c of r.cands) {
        votes[kindOf(c)] = (votes[kindOf(c)] ?? 0) + (raw.find((x) => x.c.id === c.id)?.v ?? 0);
        full += fp[c.id] ?? 0;
      }
      total += raw.reduce((a, x) => a + x.v, 0);
    }
    // after preferences: the final two, once enough is counted to see where the preferences go
    const rounds = r.rounds ?? [];
    let tcp: { party: string; pct: number }[] = [];
    if (contested(r) && rounds.length > 1 && k >= 0.55) {
      const fin = rounds[rounds.length - 1];
      const two = Object.entries(fin).sort((a, b) => b[1] - a[1]).slice(0, 2);
      const sum = two.reduce((a, [, v]) => a + v, 0) || 1;
      tcp = two.map(([p, v]) => ({ party: p, pct: (v / sum) * 100 }));
    }
    const status: TSeat['status'] = !contested(r) ? 'won' : k <= 0 ? 'awaiting' : k >= 1 ? 'called' : k > 0.75 && Math.abs((tcp[0]?.pct ?? cands[0]?.pct ?? 50) - (tcp[1]?.pct ?? cands[1]?.pct ?? 50)) > 12 ? 'likely' : 'leading';
    const winner = status === 'awaiting' ? undefined : k >= 1 || !contested(r) ? r.order?.[0] : tcp[0]?.party ?? cands[0]?.party;
    const wCand = r.cands.find((c) => c.id === winner);
    const wFac = wCand ? kindOf(wCand) : undefined;
    const flip = !!winner && !!prevFac && !!wFac && wFac !== prevFac;
    const lead = tcp.length >= 2 ? tcp[0].pct - 50 : cands.length >= 2 ? (cands[0].pct - cands[1].pct) / 2 : 50;
    const roundsT = rounds.map((counts, i) => ({ counts, excluded: i + 1 < rounds.length ? Object.keys(counts).find((x) => !(x in rounds[i + 1])) : undefined }));
    const s: TSeat = {
      id: r.seatId!,
      name: r.name,
      area: r.state,
      status,
      pctIn: k * 100,
      winner,
      prev: inc?.id ?? prevRace?.order?.[0] ?? winner ?? '',
      flip,
      cands,
      tcp,
      lead,
      rounds: k >= 1 ? roundsT : undefined,
      member: inc?.id,
      votesCounted: cands.reduce((a, c) => a + c.votes, 0),
      votesExpected: r.turnout ?? 0,
      enrolment: r.members,
    };
    seats.push(s);
    if (winner && wFac) {
      if (status === 'called' || status === 'won') won[wFac] = (won[wFac] ?? 0) + 1;
      ahead[wFac] = (ahead[wFac] ?? 0) + 1;
    }
    map[r.seatId!] = { ...s, winner: wFac, prev: prevFac ?? wFac ?? '', cands: cands.map((c) => { const rc = r.cands.find((x) => x.id === c.party); return { ...c, party: rc ? kindOf(rc) : c.party }; }) };
    if (contested(r) && k >= 1) {
      const f = facOf(wFac ?? '');
      const pf = facOf(prevFac ?? '');
      const wName = r.cands.find((c) => c.id === winner)?.name ?? '';
      const ab = factionAbbr(w, party, wFac ?? '');
      calls.push({ at: h01(r.id) * 0.62 + 0.36, seatId: r.seatId!, fac: wFac ?? '', gain: flip, text: us ? `${flip ? 'NEW GAIN' : 'INC HOLD'} · ${r.name}: ${wName} ${inc && inc.id !== winner ? `defeats the sitting member, ${inc.name}` : inc ? 'is renominated' : 'wins the nomination'}` : `${ab} ${flip ? 'GAIN' : 'HOLD'} · ${r.name}: ${wName}${flip && pf ? `, taking it from ${pf.name}` : ''}${inc && inc.id !== winner ? `, defeating sitting member ${inc.name}` : ''}` });
    }
  }
  calls.sort((a, b) => b.at - a.at);
  let prevShare: Record<string, number> | undefined;
  if (prev) {
    const pv: Record<string, number> = {};
    let pt = 0;
    for (const r of prev.races.filter((y) => y.kind === 'seat' && y.party === party && contested(y)))
      for (const c of r.cands) {
        const v = r.rounds?.[0]?.[c.id] ?? 0;
        pv[kindOf(c)] = (pv[kindOf(c)] ?? 0) + v;
        pt += v;
      }
    if (pt) prevShare = Object.fromEntries(Object.entries(pv).map(([f, v]) => [f, (v / pt) * 100]));
  }
  return { us, g2, seats, map, facs: facs.filter((f) => races.some((r) => r.cands.some((c) => kindOf(c) === f.id))), won, ahead, votes, total, counted: full ? (total / full) * 100 : 100, prevShare, prevYear: prev ? Number(prev.date.slice(0, 4)) : undefined, calls };
}

const abbrOf = (name: string) => name.split(' ').map((x) => x[0]).join('').toUpperCase().slice(0, 3);
const clockOf = (t: number) => {
  const mins = 19 * 60 + Math.round(Math.min(1, t) * 240);
  const h = Math.floor(mins / 60);
  return `${h > 12 ? h - 12 : h}:${String(mins % 60).padStart(2, '0')} PM`;
};

export function PreselNight({ seasonId, live: live0, onClose }: { seasonId?: string; live?: boolean; onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const worlds = useMemo(() => nightOf(g, seasonId), [g.primaryArchive?.length, seasonId]);
  const [ji, setJi] = useState(() => Math.max(0, worlds.findIndex((y) => y.season.id === seasonId)));
  const x: World | undefined = worlds[Math.min(ji, worlds.length - 1)];
  const me = g.people[g.player.personId];
  const [chamber, setChamber] = useState<'house' | 'upper'>('house');
  const [party, setParty] = useState<string>(me?.party ?? 'ALP');
  const [t, setT] = useState(live0 ? 0 : 1.02);
  const [speed, setSpeed] = useState(5);
  const [sel, setSel] = useState<string | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [show, setShow] = useState<'key' | 'all'>('key');
  const live = t < 1.02;
  useEffect(() => {
    document.querySelector('.pn-screen')?.scrollTo({ top: 0 });
  }, [sel]);
  useEffect(() => {
    if (!live || !speed) return;
    // the same speeds as election night: 1× counts the night in about two minutes
    const h = window.setTimeout(() => setT((v) => Math.min(1.02, v + 0.0021 * speed)), TICK_MS);
    return () => window.clearTimeout(h);
  }, [t, speed, live]);
  const races = x ? x.season.races.filter((r) => (chamber === 'house' ? r.kind === 'seat' : r.kind !== 'seat')) : [];
  const parties = partiesIn(races);
  const pty = parties.includes(party) ? party : parties.includes(me?.party === 'LNP' ? 'LIB' : 'LNP') ? (me?.party === 'LNP' ? 'LIB' : 'LNP') : parties[0];
  const hasUpper = !!x && x.season.races.some((r) => r.kind !== 'seat') && !(JURISDICTIONS[x.jur]?.unicameral);
  const v = useMemo(() => (x && pty ? buildView(x.w, x.season, pty, t) : undefined), [x?.season.id, pty, Math.round(t * 250)]);
  if (!x || !v) {
    return (
      <div className="tt-screen tt-overlay">
        <div className="tt-closebar"><span className="grow" /><button className="btn sm" onClick={onClose}>Close <Glyph name="close" size={14} /></button></div>
        <div className="tt"><main className="tt-main"><h2 className="tt-h1">{JUR.presidential ? 'Primary Elections' : 'Pre-Selections'}</h2><p className="tt-dek">{JUR.presidential ? 'No primaries have been counted yet.' : 'No pre-selection ballots have been counted yet.'}</p></main></div>
      </div>
    );
  }
  const { w, season } = x;
  const P = w.parties[pty];
  const us = isUs(x.jur);
  const usPlace = x.jur === 'usst' ? US_STATE_NAMES[US_STATE_CODE] ?? 'State' : 'United States';
  const jurName = us ? usPlace : x.jur === 'federal' ? 'Federal' : x.jur === 'nz' ? 'New Zealand' : JUR_NAME[x.jur] ?? x.jur;
  const beaten = v.seats.filter((s2) => s2.member && (s2.status === 'called' || s2.status === 'won') && s2.winner && s2.winner !== s2.member).length;
  const upperName = x.jur === 'federal' ? 'Senate' : 'Legislative Council';
  const ids = [g.player.personId, ...protegeIds(g)];
  const n = v.seats.length;
  const half = Math.floor(n / 2) + 1;
  const leader = [...v.facs].sort((a, b) => (v.won[b.id] ?? 0) - (v.won[a.id] ?? 0))[0];
  const decided = leader && ((v.won[leader.id] ?? 0) >= half || !live);
  const onMap = x.jur === JUR.id;
  const geo = x.jur === JUR.id ? undefined : geoFor(x.jur);
  const seatById = (id: string) => v.seats.find((s) => s.id === id);
  const key = [...v.seats]
    .filter((s) => s.cands.length > 1)
    .sort((a, b) => {
      const mine = (s: TSeat) => Number(s.cands.some((c) => ids.includes(c.party)));
      return mine(b) - mine(a) || Number(!!b.member) - Number(!!a.member) || Number(b.flip) - Number(a.flip) || a.lead - b.lead;
    });
  const list = show === 'key' ? key.slice(0, 8) : key;
  const selSeat = sel ? seatById(sel) : undefined;
  return (
    <div className="tt-screen tt-overlay pn-screen">
      <NightMusic />
      <div className="tt-closebar pn-bar">
        <div className="pn-jtabs" role="tablist" aria-label="Ballot" data-noloc>
          {worlds.map((y, i) => {
            const J = JURISDICTIONS[y.jur];
            const fed = y.jur === 'federal';
            const up = y.season.races.some((r) => r.kind !== 'seat') && !J?.unicameral;
            const tab = (c: 'house' | 'upper', label: string) => (
              <button key={c} role="tab" aria-selected={i === ji && chamber === c} className={i === ji && chamber === c ? 'on' : ''} onClick={() => { setJi(i); setChamber(c); setSel(null); }}>{label}</button>
            );
            return (
              <span key={y.season.id} className="pn-jt-grp">
                <b>{y.jur === 'us' ? 'United States' : y.jur === 'usst' ? US_STATE_NAMES[US_STATE_CODE] ?? 'State' : fed ? 'Federal' : y.jur === 'nz' ? 'New Zealand' : `${JUR_NAME[y.jur] ?? y.jur} (State)`}</b>
                {tab('house', y.jur === 'us' ? 'U.S. House' : fed ? 'House of Representatives' : J?.house ?? 'Legislative Assembly')}
                {up && tab('upper', fed ? 'Senate' : J?.upper ?? 'Legislative Council')}
              </span>
            );
          })}
        </div>
        <span className="grow" />
        <button className="btn sm" onClick={onClose}>Close <Glyph name="close" size={14} /></button>
      </div>
      <div className="tt" {...(x.jur !== JUR.id ? { 'data-noloc': '' } : {})}>
        <header className="tt-mast">
          <div className="tt-mast-row">
            <span className="tt-sec" data-noloc>{us ? 'PRIMARY ELECTIONS' : 'PRE-SELECTIONS'}</span>
            <h1 className="tt-logo">The Elected Times</h1>
            <span className="tt-date">{fmtDate(season.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
          </div>
          <nav className="tt-nav pn-nav">
            <span className="tt-k">Party</span>
            {parties.map((p) => (
              <button key={p} className={`pn-pbtn ${p === pty ? 'on' : ''}`} style={{ ['--pc' as string]: w.parties[p]?.color } as CSSProperties} onClick={() => { setParty(p); setSel(null); }}>
                <i className="tt-sw" style={{ background: w.parties[p]?.color }} />{us ? usParty(p, w.parties[p]?.short) : w.parties[p]?.short ?? p} <small>{season.races.filter((r) => r.party === p && (chamber === 'house' ? r.kind === 'seat' : r.kind !== 'seat') && contested(r)).length}</small>
              </button>
            ))}
            <span className="grow" />
            <div className="tt-ctrl">
              <span className="tt-k">{live ? 'Results come in' : 'Replay the count'}</span>
              <div className="tt-seg" role="group" aria-label="Count speed">
                {SPEEDS.map((sp) => <button key={sp.v} className={live && speed === sp.v ? 'on' : ''} onClick={() => { if (!live) setT(0); setSpeed(sp.v); }}>{sp.v === 0 ? 'Pause' : sp.label}</button>)}
              </div>
              {live && <button className="tt-btn primary" onClick={() => setT(1.02)}>Skip to the result ›</button>}
            </div>
          </nav>
          {chamber === 'house' && <RaceStrip v={v} onPick={setSel} />}
        </header>
        <main className="tt-main">
          {live ? (
            <div className="tt-live"><span className="tt-badge">LIVE</span> {clockOf(t)} · {v.counted.toFixed(0)}% of {us ? 'the vote' : 'branch votes'} counted</div>
          ) : (
            <div className="tt-live pn-final"><Check color="#121212" /> {us ? 'All primaries called' : 'All ballots declared'}</div>
          )}
          {!(chamber === 'house' && selSeat) && (us
            ? <h2 className="tt-h1" data-noloc>{jurName} {usParty(pty, P?.short)} Primary Election Results {season.year}</h2>
            : <h2 className="tt-h1">{jurName} {P?.short ?? pty} {chamber === 'house' ? 'Pre-Selection' : `${upperName} Ticket`} Results {season.year}</h2>)}
          {chamber === 'house' && selSeat ? (
            <SeatPage v={v} s={selSeat} live={live} w={w} season={season} party={pty} onMap={onMap} onBack={() => setSel(null)} onSeat={(id) => setSel(seatById(id) ? id : null)} />
          ) : chamber === 'house' ? (
            <>
              {us ? (
                (!live || v.calls.length > 0) && (
                  <div className="pn-winner" style={{ background: P?.color ?? '#333' }} data-noloc>
                    <Check color={P?.color ?? '#333'} bg="#fff" /> <b>{(v.won.inc ?? 0) + (v.won.new ?? 0)} of {n}</b> {usParty(pty, P?.short)} nominations decided
                    <span>{v.won.inc ?? 0} sitting members renominated · {beaten} beaten</span>
                  </div>
                )
              ) : decided && leader && (
                <div className="pn-winner" style={{ background: leader.color }}>
                  <Check color={leader.color} bg="#fff" /> <b>{leader.name}</b> {live ? 'has won a majority of' : 'won the most'} {P?.short ?? pty} pre-selections
                  <span>{v.won[leader.id] ?? 0} of {n} seats</span>
                </div>
              )}
              {us ? (
                <p className="tt-dek" data-noloc>
                  {usParty(pty, P?.short)} voters {live ? 'are choosing' : 'chose'} their nominees in {n} district{n === 1 ? '' : 's'}: {v.seats.filter((s) => s.cands.length > 1).length} contested primaries, {v.seats.filter((s) => s.cands.length < 2).length} unopposed. {live ? `${v.calls.length} called so far.` : beaten ? `${beaten} sitting member${beaten === 1 ? ' was' : 's were'} beaten.` : 'No sitting member was beaten.'}
                </p>
              ) : (
              <p className="tt-dek">
                {P?.name ?? pty} branch members {live ? 'are choosing' : 'chose'} their candidates in {n} seats: {v.seats.filter((s) => s.cands.length > 1).length} contested, {v.seats.filter((s) => s.cands.length < 2).length} unopposed. {live ? `${v.calls.length} declared so far` : `${v.calls.filter((c) => c.gain).length} won by a different faction from last time`}.
              </p>
              )}
              <FactionCount v={v} n={n} half={half} />
              <div className="pn-top">
                {(onMap || geo) && (
                  <div className="pn-map">
                    <div className="tt-k" data-noloc>{us ? `Each ${usParty(pty, P?.short)} primary` : `Who leads each ${P?.short ?? pty} ballot`}</div>
                    <div className="pn-geo">
                      <GeoMap
                        geo={geo}
                        fill={(id) => (v.map[id] ? (v.map[id].cands.length < 2 && v.map[id].winner ? `${v.g2.parties[v.map[id].winner!]?.color ?? '#ccc'}66` : seatFill(v.g2, v.map[id], 'pn')) : '#ececec')}
                        opacity={() => 1}
                        defs={<TimesPatterns g={v.g2} parties={v.facs.map((f) => f.id)} prefix="pn" />}
                        selected={sel ?? undefined}
                        onSelect={(id) => setSel(id && seatById(id) ? id : null)}
                        onHover={(id, e) => setHover(id && e && seatById(id) ? { id, x: e.x, y: e.y } : null)}
                        overlay={hover && seatById(hover.id) ? <SeatTip g={v.g2} s={seatById(hover.id)!} x={hover.x} y={hover.y} /> : null}
                      />
                    </div>
                    <div className="pn-maplegend tiny">
                      {v.facs.map((f) => <span key={f.id}><i style={{ background: f.color }} />{f.name}</span>)}
                      <span className="muted">{us ? 'Striped: a sitting member beaten · Pale: unopposed' : 'Striped: gained from another faction · Pale: unopposed'}</span>
                    </div>
                  </div>
                )}
                <FactionVote v={v} />
              </div>
              <Updates v={v} onPick={setSel} />
              <div className="pn-filter">
                <h3 className="pn-h">{us ? 'Key Primaries' : 'Key Ballots'}</h3>
                <span className="grow" />
                <div className="tt-seg">
                  <button className={show === 'key' ? 'on' : ''} onClick={() => setShow('key')}>Key Races</button>
                  <button className={show === 'all' ? 'on' : ''} onClick={() => setShow('all')}>All Contested ({key.length})</button>
                </div>
              </div>
              <div className="pn-grid">
                {list.map((s) => (
                  <div key={s.id} className="tt-seat">
                    <h3>{s.name} <small>{s.area}</small> {s.winner && <RatingChip g={v.g2} s={s} called={s.status === 'called' || s.status === 'won'} />}</h3>
                    <p className="tt-seat-dek">{s.member ? `Sitting member ${v.g2.people[s.member] ? `${v.g2.people[s.member].first} ${v.g2.people[s.member].last}` : ''} faces ${s.cands.length - 1} challenger${s.cands.length > 2 ? 's' : ''}.` : us ? `An open seat: ${s.cands.length} candidates.` : `An open ballot: ${s.cands.length} nominees.`}</p>
                    <ResultsTable g={v.g2} s={s} live={live} all compact />
                    <TcpTable g={v.g2} s={s} live={live} />
                    <button className="tt-detail" onClick={() => setSel(s.id)}>See detailed results ›</button>
                  </div>
                ))}
              </div>
              <AllBallots v={v} onPick={setSel} />
            </>
          ) : (
            <>
              {x.jur === 'federal' && <SenateMap w={w} season={season} party={pty} t={t} />}
              <p className="tt-dek">Members rank the {P?.short ?? pty} candidates for the {upperName} ticket in each {x.jur === 'federal' ? 'state' : 'region'}: the first to reach a quota takes the top place, their surplus flows on, and so on down the ticket.</p>
              <div className="pn-grid">
                {season.races.filter((r, i, all) => r.kind !== 'seat' && r.party === pty && all.findIndex((y) => y.kind !== 'seat' && y.party === pty && (y.st ?? y.name) === (r.st ?? r.name)) === i).map((r) => <TicketBallot key={r.id} w={w} r={r} date={season.date} reveal={revealOf(r, t)} />)}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

/** One ballot, the full page: as a seat's detailed results on election night, without the commentary. */
function SeatPage({ v, s, live, w, season, party, onMap, onBack, onSeat }: { v: View; s: TSeat; live: boolean; w: GameState; season: PrimarySeason; party: string; onMap: boolean; onBack: () => void; onSeat: (id: string) => void }) {
  const g = v.g2;
  const r = season.races.find((y) => y.kind === 'seat' && y.seatId === s.id && y.party === party);
  const called = s.status === 'called' || s.status === 'won';
  const wp = s.winner ? g.people[s.winner] : undefined;
  const wCol = s.winner ? g.parties[s.winner]?.color ?? '#888' : '#888';
  const two = s.tcp.length >= 2 ? [s.tcp[0], s.tcp[1]] : s.cands.length >= 2 ? [s.cands[0], s.cands[1]] : undefined;
  const lCol = two ? g.parties[two[0].party]?.color ?? '#888' : '#888';
  const rCol = two ? g.parties[two[1].party]?.color ?? '#888' : '#888';
  const p = seatChance(s);
  const sd = Math.max(0.6, 6 * (1 - s.pctIn / 100));
  const ab = (id: string) => g.parties[id]?.abbr ?? '';
  const inc = s.member ? g.people[s.member] : undefined;
  const incFac = s.member ? g.parties[s.member]?.name : undefined;
  // the factions' shares here, now and at the last pre-selections
  const prevSeason = (w.primaryArchive ?? []).filter((y) => y.kind === 'general' && y.done && y.date < season.date).slice(-1)[0];
  const prevRace = prevSeason?.races.find((y) => y.kind === 'seat' && y.seatId === s.id && y.party === party && y.cands.length > 1);
  const facNow: Record<string, number> = {};
  for (const c of s.cands) {
    const f = r?.cands.find((x) => x.id === c.party)?.faction ?? '';
    facNow[f] = (facNow[f] ?? 0) + c.pct;
  }
  const facWas: Record<string, number> = {};
  if (prevRace) {
    const fp = prevRace.rounds?.[0] ?? {};
    const tot = Object.values(fp).reduce((a, b) => a + b, 0) || 1;
    for (const c of prevRace.cands) facWas[c.faction] = (facWas[c.faction] ?? 0) + ((fp[c.id] ?? 0) / tot) * 100;
  }
  const focus = useMemo(() => ({ seats: Object.values(v.map) }) as unknown as TimesData, [v]);
  return (
    <div className="tt-seatpage">
      {v.us ? <button className="tt-back" onClick={onBack} data-noloc>‹ See all {usParty(party, w.parties[party]?.short)} primary results</button> : <button className="tt-back" onClick={onBack}>‹ See all {w.parties[party]?.short ?? party} pre-selection results</button>}
      {v.us ? <h2 className="tt-h1" data-noloc>{s.name} {usParty(party, w.parties[party]?.short)} Primary Results</h2> : <h2 className="tt-h1">{s.name} {w.parties[party]?.short ?? party} Pre-Selection Results</h2>}
      <div className="tt-sp-meta">
        <span>{v.us ? US_STATE_NAMES[s.area] ?? s.area : s.area}</span>
        <span>{v.us ? (inc ? `Sitting member ${inc.first} ${inc.last}` : 'No sitting member: an open seat') : inc ? `Sitting member ${inc.first} ${inc.last} (${incFac})` : 'No sitting member: an open ballot'}</span>
        <span>{v.us ? `${s.votesExpected.toLocaleString('en-US')} votes expected` : `${s.enrolment.toLocaleString()} branch members`}</span>
      </div>
      <div className="tt-sp-grid">
        <div className="tt-sp-main">
          {called && s.winner && (
            <div className="tt-winner" style={{ background: wCol }}>
              <div>
                <span className="tt-k">WINNER <Check color={wCol} bg="#fff" /></span>
                <h3>{r ? resultLine(w, r, g.people) : `${wp?.first} ${wp?.last} wins ${s.name}.`}</h3>
                <small>{v.us ? 'Called by the Elected Times decision desk.' : 'Ballot declared by the returning officer.'}</small>
              </div>
              {wp && <Avatar spec={wp.avatar} party={wCol} size={64} rounded="circle" bare />}
            </div>
          )}
          <ResultsTable g={g} s={s} live={live} />
          <TcpTable g={g} s={s} live={live} />
          {s.rounds && s.rounds.length > 1 && <PrefFlow g={g} s={s} live={false} key={`pf-${s.id}`} />}
          {live && !called && two && s.status !== 'awaiting' && (
            <div className="tt-sp-fc">
              <div className="tt-fc-intro">
                <h3>Live forecast</h3>
              </div>
              <ChanceDial p={p} tick={s.votesCounted} live={!called} spread={Math.min(0.12, 0.5 * (1 - s.pctIn / 100))} left={lCol} right={rCol} caption={<b style={{ color: lCol }}>{ab(two[0].party)} {Math.round(p * 100)}% to win</b>} />
              <MarginDial tick={s.votesCounted} live={!called} m={s.lead} lo={s.lead - sd} hi={s.lead + sd} left={lCol} right={rCol} max={Math.max(10, Math.ceil((Math.abs(s.lead) + sd) / 5) * 5)} caption={<><b style={{ color: lCol }}>{ab(two[0].party)} +{s.lead.toFixed(1)}</b><br /><small>{ab(two[0].party)} +{Math.max(0, s.lead - sd).toFixed(1)} to +{(s.lead + sd).toFixed(1)}</small></>} />
            </div>
          )}
          {!v.us && prevRace && s.status !== 'awaiting' && (
            <section className="tt-sp-sec">
              <h4>Swing since {prevSeason!.year}: by faction</h4>
              <table className="tt-vt compact">
                <thead><tr><th>Faction</th><th className="r">{prevSeason!.year}</th><th className="r">Now</th><th className="r">Swing</th><th /></tr></thead>
                <tbody>
                  {[...new Set([...Object.keys(facNow), ...Object.keys(facWas)])].map((f) => {
                    const fc = g.parties[f]?.color ?? '#888';
                    const now = facNow[f] ?? 0;
                    const was = facWas[f] ?? 0;
                    const ch = now - was;
                    return (
                      <tr key={f}>
                        <td><span className="tt-sw" style={{ background: fc }} />{g.parties[f]?.name ?? 'Unaligned'}</td>
                        <td className="r num">{was ? was.toFixed(1) : '—'}</td>
                        <td className="r num"><b>{now ? now.toFixed(1) : '—'}</b></td>
                        <td className="r num" style={{ color: fc, fontWeight: 600 }}>{ch >= 0 ? '+' : '−'}{Math.abs(ch).toFixed(1)}</td>
                        <td className="tt-chbar"><i style={{ width: `${Math.min(50, Math.abs(ch) * 2.5)}%`, marginLeft: ch >= 0 ? '50%' : `${50 - Math.min(50, Math.abs(ch) * 2.5)}%`, background: fc }} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          )}
        </div>
        <aside className="tt-sp-side">
          {onMap && <FocusMap g={g} d={focus} id={s.id} onPick={onSeat} />}
          {onMap && (
            <div className="tt-sp-mapkey">
              {[...new Set(Object.values(v.map).map((x) => x.winner).filter(Boolean) as string[])].map((f) => (
                <span key={f}><i style={{ background: mixHex(g.parties[f]?.color ?? '#888', '#ffffff', 0.6) }} />{g.parties[f]?.name ?? f}</span>
              ))}
              <small>{v.us ? 'Neighbouring districts: a sitting member or a new nominee ahead. Click one to see it.' : `Neighbouring seats shaded by the faction leading their ${w.parties[party]?.short ?? party} ballot. Click one to see it.`}</small>
            </div>
          )}
          <div className="tt-sidenotes">
            <b className="tt-k">The count</b>
            <p>{v.us ? `${s.votesCounted.toLocaleString('en-US')} of ${s.votesExpected.toLocaleString('en-US')} votes counted (${Math.round(s.pctIn)}%).` : `${s.votesCounted.toLocaleString()} of ${s.votesExpected.toLocaleString()} ballots counted (${Math.round(s.pctIn)}%), from ${s.enrolment.toLocaleString()} members.`}</p>
            {r?.exhausted && called && <p>{r.exhausted[r.exhausted.length - 1]} ballots exhausted before the final count.</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}

/** The running strip across the top: incumbents under challenge, likely gains, holds and the unopposed. */
function RaceStrip({ v, onPick }: { v: View; onPick: (id: string) => void }) {
  const g = v.g2;
  const score = (s: TSeat) => (s.flip ? 0 : s.member && s.cands.length > 1 ? 1 : s.cands.length > 1 ? 2 : 3);
  const list = [...v.seats].sort((a, b) => score(a) - score(b) || a.lead - b.lead).slice(0, 40);
  const item = (s: TSeat, k: string) => {
    const col = s.winner ? g.parties[s.winner]?.color : undefined;
    const ab = s.winner ? g.parties[s.winner]?.abbr ?? '' : '';
    const done = s.status === 'called' || s.status === 'won';
    const what = s.cands.length < 2 ? 'Unopposed' : s.status === 'awaiting' ? (s.member ? (v.us ? 'Incumbent challenged' : 'MP challenged') : v.us ? 'Open seat' : 'Open ballot') : v.us ? (done ? (s.flip ? 'Incumbent beaten' : s.member ? 'Renominated' : 'Nominated') : `${g.people[s.winner ?? '']?.last ?? ''} +${s.lead.toFixed(1)}`) : s.flip ? `${ab} ${done ? 'GAIN' : 'leads: likely gain'}` : `${ab} ${done ? 'HOLD' : `leads ${s.lead.toFixed(1)}`}`;
    return (
      <button key={k} onClick={() => onPick(s.id)}>
        <b>{s.name}</b> <span style={{ color: col }}>{what}</span>
        {done && col && <Check color={col} />}
        <small>{s.member ? `${v.us ? 'Incumbent' : 'MP'} ${g.people[s.member]?.last ?? ''} · ` : ''}{s.cands.length < 2 ? (s.winner ? g.people[s.winner]?.last : '') : `${Math.round(s.pctIn)}% in`}</small>
      </button>
    );
  };
  return (
    <div className="tt-strip tt-ticker">
      <div className="tt-ticker-run" style={{ animationDuration: `${Math.max(70, list.length * 9)}s` }}>
        {list.map((s) => item(s, s.id))}
        {list.map((s) => item(s, s.id + '-2'))}
      </div>
    </div>
  );
}

/** The Senate tickets on the map: each state filled with the faction of the candidate heading (or leading) its ticket. */
function SenateMap({ w, season, party, t }: { w: GameState; season: PrimarySeason; party: string; t: number }) {
  const geo = JUR.id === 'federal' ? undefined : geoFor('federal');
  const stateOf = useMemo(() => Object.fromEntries((fedSeats as unknown as { id: string; state: string }[]).map((d) => [d.id, d.state])), []);
  const tix = season.races.filter((r) => r.kind === 'upper' && r.party === party);
  const fill = (st: string) => {
    const r = tix.find((x) => x.st === st);
    if (!r) return '#ececec';
    const k = revealOf(r, t);
    if (k <= 0) return '#e3e3e0';
    const top = k >= 1 ? r.order?.[0] : Object.entries(r.rounds?.[0] ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0];
    const c = r.cands.find((x) => x.id === top);
    const col = facColor(w, party, c?.faction ?? '');
    return k >= 1 ? col : mixHex(col, '#ffffff', 0.55);
  };
  return (
    <div className="pn-map pn-senmap">
      <div className="tt-k">Who heads each {w.parties[party]?.short ?? party} Senate ticket</div>
      <div className="pn-geo">
        <GeoMap geo={geo} fill={(id) => fill(stateOf[id] ?? '')} opacity={() => 1} stroke={(id: string) => fill(stateOf[id] ?? '')} selected={null} onSelect={() => undefined} onHover={() => undefined} overlay={null} />
      </div>
      <div className="pn-maplegend tiny">
        {(w.parties[party]?.factions ?? []).map((f) => <span key={f.id}><i style={{ background: f.color }} />{factionAbbr(w, party, f.id)} {f.name}</span>)}
      </div>
    </div>
  );
}

/** The factions' seats, as the election-night page counts the parties': won, ahead, and a majority line. */
function FactionCount({ v, n, half }: { v: View; n: number; half: number }) {
  const facs = [...v.facs].sort((a, b) => (v.ahead[b.id] ?? 0) - (v.ahead[a.id] ?? 0));
  return (
    <div className="pn-count">
      <div className="pn-count-row">
        {facs.slice(0, 4).map((f) => (
          <div key={f.id} className="pn-count-f" style={{ color: f.color }}>
            <span className="tt-big"><Roll text={String(v.won[f.id] ?? 0)} /></span>
            <b style={{ color: '#121212' }}>{f.name}</b>
            <small>{(v.ahead[f.id] ?? 0) - (v.won[f.id] ?? 0) > 0 ? `+${(v.ahead[f.id] ?? 0) - (v.won[f.id] ?? 0)} leading` : v.us ? 'nominated' : 'declared'}</small>
          </div>
        ))}
      </div>
      <div className="tt-bar pn-bar2">
        {facs.map((f) => <i key={f.id} style={{ width: `${((v.won[f.id] ?? 0) / Math.max(1, n)) * 100}%`, background: f.color }} />)}
        {facs.map((f) => <i key={f.id + 'a'} style={{ width: `${(((v.ahead[f.id] ?? 0) - (v.won[f.id] ?? 0)) / Math.max(1, n)) * 100}%`, background: `${f.color}55` }} />)}
        {!v.us && <span className="pn-half" style={{ left: `${(half / Math.max(1, n)) * 100}%` }} />}
      </div>
      <div className="tt-count-foot">{v.us ? <><span>{n} nominations</span><span>{v.seats.filter((x) => x.cands.length > 1).length} contested primaries</span></> : <><span>{n} ballots</span><span>{half} for a majority of the party's seats</span></>}</div>
    </div>
  );
}

/** Each faction's first preferences across the party's contested ballots, as the statewide vote is shown. */
function FactionVote({ v }: { v: View }) {
  const rows = [...v.facs].sort((a, b) => (v.votes[b.id] ?? 0) - (v.votes[a.id] ?? 0));
  const max = Math.max(1, ...rows.map((f) => v.votes[f.id] ?? 0));
  return (
    <div className="pn-fv">
      {v.us ? <h3 data-noloc>Primary Vote</h3> : <h3>Branch Vote</h3>}
      {v.us ? <p className="tt-sub" data-noloc>Votes across every contested primary: for sitting members, and for everyone else.</p> : <p className="tt-sub">First preferences across every contested ballot.</p>}
      <table className="tt-vt">
        <thead><tr><th>{v.us ? 'Votes For' : 'Faction'}</th><th className="r">Votes</th><th className="r">Pct.</th><th /><th className="r">Change</th><th className="r">Seats</th></tr></thead>
        <tbody>
          {rows.map((f) => {
            const pct = v.total ? ((v.votes[f.id] ?? 0) / v.total) * 100 : 0;
            const was = v.prevShare?.[f.id] ?? (v.us ? pct : f.share * 100);
            const ch = pct - was;
            return (
              <tr key={f.id}>
                <td><i className="tt-sw" style={{ background: f.color }} />{v.us ? (f.id === 'inc' ? 'Sitting members' : 'Challengers and open-seat candidates') : f.name}</td>
                <td className="r num"><Roll text={Math.round(v.votes[f.id] ?? 0).toLocaleString()} /></td>
                <td className="r num"><b>{v.total ? `${pct.toFixed(1)}%` : '–'}</b></td>
                <td className="tt-pbar"><i style={{ width: `${((v.votes[f.id] ?? 0) / max) * 100}%`, background: f.color }} /></td>
                <td className="r num" style={{ color: v.total ? (ch >= 0 ? f.color : '#727272') : undefined }}>{v.total && !(v.us && !v.prevShare) ? `${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(1)}` : ''}</td>
                <td className="r num"><b>{v.ahead[f.id] ?? 0}</b></td>
              </tr>
            );
          })}
          <tr className="tt-tot"><td>Total reported</td><td className="r num">{Math.round(v.total).toLocaleString()}</td><td colSpan={4} className="tiny">{v.us ? (v.prevYear ? `Change since the ${v.prevYear} primaries` : '') : v.prevYear ? `Change since the ${v.prevYear} pre-selections` : 'Change on each faction’s share of the party'}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

/** The latest declarations, newest first: holds and gains. */
function Updates({ v, onPick }: { v: View; onPick: (id: string) => void }) {
  if (!v.calls.length) return <div className="pn-upd"><h3 className="pn-h">Latest</h3><p className="tt-muted">{v.us ? 'The polls have closed and counting is under way. Nothing has been called yet.' : 'Counting is under way in branch halls. No ballot has been declared yet.'}</p></div>;
  return (
    <div className="pn-upd">
      <h3 className="pn-h">Latest</h3>
      <div className="pn-upd-list">
        {v.calls.slice(0, 8).map((c) => {
          const f = v.facs.find((x) => x.id === c.fac);
          return (
            <button key={c.seatId} className={`pn-upd-row ${c.gain ? 'gain' : ''}`} onClick={() => onPick(c.seatId)}>
              <span className="pn-upd-chip" style={{ background: c.gain ? undefined : `${f?.color ?? '#888'}33`, backgroundImage: c.gain ? `repeating-linear-gradient(45deg, ${f?.color} 0 4px, #0003 4px 6.5px)` : undefined, color: c.gain ? '#fff' : f?.color }}>{v.us ? (c.gain ? 'INCUMBENT BEATEN' : c.fac === 'inc' ? 'RENOMINATED' : 'NOMINATED') : `${v.g2.parties[c.fac]?.abbr ?? ''} ${c.gain ? 'GAIN' : 'HOLD'}`}</span>
              <span>{c.text.replace(/^[A-Z-]+ (GAIN|HOLD) · /, '')}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Every ballot, as the results page's seat table lists them. */
function AllBallots({ v, onPick }: { v: View; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const rows = open ? v.seats : v.seats.slice(0, 12);
  return (
    <div className="pn-all">
      <h3 className="pn-h">{v.us ? 'All Primaries' : 'All Ballots'}</h3>
      <table className="tt-vt pn-allt">
        <thead><tr><th>{v.us ? 'District' : 'Seat'}</th><th>{v.us ? 'Nominee' : 'Candidate'}</th><th>{v.us ? 'Status' : 'Faction'}</th><th className="r">Margin</th><th className="r">Counted</th></tr></thead>
        <tbody>
          {rows.map((s) => {
            const w = s.winner ? v.g2.people[s.winner] : undefined;
            return (
              <tr key={s.id} onClick={() => onPick(s.id)} className="pn-clk">
                <td><b>{s.name}</b> {!v.us && <small className="tt-muted">{s.area}</small>}</td>
                <td>{w ? `${w.first} ${w.last}` : '—'}{s.member && s.member === s.winner ? '*' : ''}</td>
                <td>{s.winner ? <><i className="tt-sw" style={{ background: v.g2.parties[s.winner]?.color }} />{v.g2.parties[s.winner]?.name}</> : '—'}</td>
                <td className="r">{s.cands.length < 2 ? <span className="tt-muted">Unopposed</span> : <MarginBox g={v.g2} s={s} />}</td>
                <td className="r num">{s.cands.length < 2 ? '' : `${Math.round(s.pctIn)}%`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {v.seats.length > 12 && <button className="tt-more" onClick={() => setOpen(!open)}>{open ? 'Show fewer' : `Show all ${v.seats.length} ${v.us ? 'primaries' : 'ballots'}`}</button>}
      <div className="tt-incumb">*Sitting member</div>
    </div>
  );
}

void facColor;
