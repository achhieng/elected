// Election night in the United States on the blank canvas: the forecast needle and the two sides down
// the left, the map filling in across the rest of the screen (states, counties or House districts,
// with a state's own page one click away), the tally against the winning post along the bottom, and
// the count's controls under it. One layout for President, Senate, House and Governors.
import { useMemo, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { useSticky } from '../ui/useSticky';
import { Avatar } from '../ui/Avatar';
import { LogoMark } from '../ui/Logo';
import { partyColor } from '../ui/common';
import { mixHex, countyFill } from '../ui/UsCountyMap';
import { UsCountyLive } from '../ui/UsCountyLive';
import { UsCanvasMap, Gauge, Hatches, clock12, type HoverAt, type Layer } from '../ui/UsBase';
import { racesOf, senateTonight, governorsTonight, usOffices } from './UsNight';
import { raceCount, stateHouseCount, electoralVotes, type UsRace } from '../engine/usa';
import { raceCounties, type CountyResult } from '../engine/usCounty';
import { tally } from '../engine/night';
import { lastFederal, SEATS, SEAT_BY_ID } from '../engine/model';
import { US_STATE, US_STATE_NAMES, DC } from '../data/us';
import { STATE_D24, COUNTIES_BY_STATE, countyWord } from '../data/usCounties';
import type { ElectionNight, GameState, NightSeat } from '../engine/types';

const D = 'ALP';
const R = 'LIB';
export type UsChamber = 'house' | 'senate' | 'governor' | 'president';
const OFFICE: Record<UsChamber, string> = { president: 'President', senate: 'Senate', house: 'House', governor: 'Governors' };
const OFFICE_ONE: Record<UsChamber, string> = { president: 'President', senate: 'U.S. Senate', house: 'U.S. House', governor: 'Governor' };
const sideName = (p: string) => (p === R ? 'Republicans' : p === 'IND' ? 'Independent' : 'Democrats');
const sideAdj = (p: string) => (p === R ? 'Republican' : p === 'IND' ? 'Independent' : 'Democratic');
const phi = (z: number) => {
  // the normal curve's running total (Abramowitz and Stegun 26.2.17)
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
};
/** How far the whole country may yet move, in points of margin: wide before the count, narrow at its end. */
const natS = (inPct: number) => 0.5 + 5 * (1 - Math.min(1, inPct * 1.6));
const big = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : `${Math.round(n)}`);
const rating = (m: number) => {
  const a = Math.abs(m);
  return a < 3 ? 'Toss-up' : `${a < 8 ? 'Lean' : a < 15 ? 'Likely' : 'Safe'} ${m > 0 ? 'D' : 'R'}`;
};

/** A statewide race as it stands: who leads, by how much, how much is in, and how it compares with 2024. */
export function raceNow(night: ElectionNight, r: UsRace) {
  const c = raceCount(night, r);
  const closed = night.clock >= (r.st === 'DC' ? DC.close : US_STATE[r.st]?.close ?? 1200);
  const left = r.cands.IND && !r.cands[D] ? 'IND' : D;
  const total = r.st === 'DC' ? 330000 : stateHouseCount(night, r.st).votes;
  const counted = closed ? c.counted : 0;
  const dem2 = ((c.pct[left] ?? 0) / Math.max(1, (c.pct[left] ?? 0) + (c.pct[R] ?? 0))) * 100;
  const was = r.st === 'DC' ? DC.dem24 : STATE_D24[r.st] ?? 50;
  const holder = r.office === 'president' ? (was >= 50 ? D : R) : r.incParty;
  const lead = c.winner;
  const called = !!r.calledAt && !!r.winner;
  const flip = called && !!holder && (r.winner === 'IND' ? D : r.winner) !== (holder === 'IND' ? D : holder);
  return { c, closed, left, total, counted, votes: total * counted, dem2, was, shift: dem2 - was, holder, lead: called ? r.winner! : lead, called, flip, margin: (c.pct[left] ?? 0) - (c.pct[R] ?? 0) };
}
type Now = ReturnType<typeof raceNow>;

/** The chance the left side reaches the post, from what is called, what is counted and what is still to come.
 *  Each race has a margin (points, + for the left) and an uncertainty; the races also move together with the
 *  national mood, which is why an early lead in a few states says something about the rest. */
function chance(items: { m: number; s: number; w: number }[], have: number, need: number, natSigma: number) {
  let tot = 0;
  let ws = 0;
  for (const z of [-2, -1.33, -0.67, 0, 0.67, 1.33, 2]) {
    let mean = have;
    let v = 0;
    for (const x of items) {
      const p = phi((x.m + z * natSigma) / x.s);
      mean += p * x.w;
      v += p * (1 - p) * x.w * x.w;
    }
    const P = v < 1e-6 ? (mean >= need ? 1 : 0) : 1 - phi((need - 0.5 - mean) / Math.sqrt(v));
    const wt = Math.exp((-z * z) / 2);
    tot += P * wt;
    ws += wt;
  }
  return tot / ws;
}
const raceMS = (n: Now) => ({ m: n.counted > 0 ? n.margin : (n.was - 50) * 2, s: n.counted > 0 ? Math.max(1.2, 8 - 7 * n.counted) : 9 });
const raceP = (n: Now) => (n.called ? ((n.lead === 'IND' ? D : n.lead) === D ? 1 : 0) : phi(raceMS(n).m / raceMS(n).s));

function seatNow(g: GameState, night: ElectionNight, id: string) {
  const ns: NightSeat | undefined = night.seats[id];
  const holder = g.seats[id]?.holder ?? SEAT_BY_ID[id]?.holder ?? '';
  const done = !!ns && (ns.status === 'called' || ns.status === 'won');
  const lead = ns && ns.status !== 'awaiting' ? ns.calledFor ?? ns.projection?.winner : undefined;
  const tcp = ns?.projection?.tcp ?? [];
  const dPct = tcp.find((x) => x.party === D)?.pct;
  const was = +((SEAT_BY_ID[id] as unknown as { tppAlp?: number | string } | undefined)?.tppAlp ?? 50) || 50;
  const classic = dPct !== undefined && tcp.some((x) => x.party === R);
  const counted = ns && ns.formalTotal ? ns.countedTotal / ns.formalTotal : 0;
  const m = classic && counted > 0 ? (dPct! - 50) * 2 : lead && !classic && counted > 0 ? (lead === D ? 8 : -8) : (was - 50) * 2;
  const sg = classic && counted > 0 ? Math.max(1.5, (ns!.projection?.sigma ?? 4) * 2) : counted > 0 ? 6 : 9;
  return { ns, holder, done, lead, tcp, dPct, was, classic, counted, m, sg, flip: done && !!lead && lead !== holder, shift: classic ? dPct! - was : undefined };
}

export function UsCanvas({
  g, night, theme, setTheme, speed, setSpeed, chamber, setChamber, nightOver, finish, onSeat, seatCard, jump,
}: {
  g: GameState;
  night: ElectionNight;
  theme: 'light' | 'dark';
  setTheme: (t: 'light' | 'dark') => void;
  speed: number;
  setSpeed: (v: number) => void;
  chamber: UsChamber;
  setChamber: (c: UsChamber) => void;
  nightOver: boolean;
  finish: () => void;
  onSeat: (id: string) => void;
  seatCard?: ReactNode;
  /** run the count straight to a time on the clock */
  jump: (clock: number) => void;
}) {
  const dark = theme === 'dark';
  const [view, setView] = useSticky<'states' | 'counties' | 'live'>('usc.view', 'states');
  const [mode, setMode] = useSticky<'result' | 'shift'>('usc.mode', 'result');
  const [hoverFull, setHoverFull] = useSticky<boolean>('usc.hoverFull', true);
  const [cities, setCities] = useSticky<boolean>('usc.cities', true);
  const [needle, setNeedle] = useSticky<boolean>('usc.needle', true);
  const [st, setSt] = useState<string | null>(null);
  const [hover, setHover] = useState<HoverAt | null>(null);
  const [calls, setCalls] = useState(false);
  const [lastSpeed, setLastSpeed] = useState(1);
  const year = +night.date.slice(0, 4);
  const offices: UsChamber[] = [...usOffices(night).filter((o) => o === 'president'), ...usOffices(night).filter((o) => o === 'senate'), 'house', ...usOffices(night).filter((o) => o === 'governor')];
  const statewide = chamber !== 'house';
  const races = statewide ? racesOf(night, chamber) : [];
  const dCol = partyColor(g, D);
  const rCol = partyColor(g, R);
  const col = (p?: string) => (p === R ? rCol : p === 'IND' ? partyColor(g, 'IND') : dCol);
  const tick = Math.floor(night.clock / 4);

  // every race tonight for this office, as it stands
  const byState = useMemo(() => {
    const m = new Map<string, { r: UsRace; n: Now }>();
    for (const r of races) if (!m.has(r.st) || !r.special) m.set(r.st, { r, n: raceNow(night, r) });
    return m;
  }, [tick, chamber, night.us]); // eslint-disable-line react-hooks/exhaustive-deps
  const seatsNow = useMemo(() => (chamber === 'house' ? Object.fromEntries(SEATS.map((s) => [s.id, seatNow(g, night, s.id)])) : {}), [tick, chamber]); // eslint-disable-line react-hooks/exhaustive-deps
  const counties = useMemo(() => {
    const m = new Map<string, CountyResult>();
    if (!statewide || (view !== 'counties' && !st)) return m;
    for (const { r } of byState.values()) if (!st || r.st === st) for (const x of raceCounties(r, night)) m.set(x.c.fips, x);
    return m;
  }, [tick, chamber, view, st]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- the national tallies
  type Nat = { post: number; total: number; have: Record<string, number>; lead: Record<string, number>; tonight: Record<string, number>; flips: Record<string, number>; votes: Record<string, number>; all: number; inPct: number; toCall: number; n: number; called: number; p: number };
  const nat = useMemo((): Nat => {
    if (chamber === 'house') {
      const t = tally(night);
      const won = (p: string) => t.won[p] ?? 0;
      const ahead = (p: string) => (t.likely[p] ?? 0) + (t.leading[p] ?? 0);
      let dv = 0, rv = 0, all = 0, total = 0;
      for (const ns of Object.values(night.seats)) {
        dv += ns.counted[D] ?? 0;
        rv += ns.counted[R] ?? 0;
        all += ns.countedTotal;
        total += ns.formalTotal;
      }
      const list = Object.values(seatsNow);
      const flips = (p: string) => list.filter((x) => x.flip && x.lead === p).length;
      return { post: 218, total: 435, have: { [D]: won(D), [R]: won(R) }, lead: { [D]: ahead(D), [R]: ahead(R) }, tonight: { [D]: won(D), [R]: won(R) }, flips: { [D]: flips(D), [R]: flips(R) }, votes: { [D]: dv, [R]: rv }, all, inPct: total ? all / total : 0, toCall: 435 - won(D) - won(R) - Object.entries(t.won).filter(([p]) => p !== D && p !== R).reduce((a, [, v]) => a + v, 0), n: 435, called: Object.values(t.won).reduce((a, v) => a + v, 0), p: chance(list.filter((x) => !x.done).map((x) => ({ m: x.m, s: x.sg, w: 1 })), won(D), 218, natS(total ? all / total : 0)) };
    }
    const all = [...byState.values()];
    let dv = 0, rv = 0, votes = 0, total = 0;
    for (const { n } of all) {
      dv += (n.votes * (n.c.pct[n.left] ?? 0)) / 100;
      rv += (n.votes * (n.c.pct[R] ?? 0)) / 100;
      votes += n.votes;
      total += n.total;
    }
    const side = (p: string) => (p === 'IND' ? D : p);
    const flips = (p: string) => all.filter((x) => x.n.flip && side(x.n.lead) === p).length;
    const called = all.filter((x) => x.n.called).length;
    const sig = natS(total ? votes / total : 0);
    const base = { votes: { [D]: dv, [R]: rv }, all: votes, inPct: total ? votes / total : 0, n: all.length, called, flips: { [D]: flips(D), [R]: flips(R) } };
    if (chamber === 'president') {
      const { won, lead } = electoralVotes(night);
      const ev = (s: string) => (s === 'DC' ? DC.ev : US_STATE[s]?.ev ?? 0);
      return { ...base, post: 270, total: 538, have: { [D]: won[D] ?? 0, [R]: won[R] ?? 0 }, lead: { [D]: lead[D] ?? 0, [R]: lead[R] ?? 0 }, tonight: { [D]: won[D] ?? 0, [R]: won[R] ?? 0 }, toCall: 538 - (won[D] ?? 0) - (won[R] ?? 0), p: chance(all.filter((x) => !x.n.called).map((x) => ({ ...raceMS(x.n), w: ev(x.r.st) })), won[D] ?? 0, 270, sig) };
    }
    const t = chamber === 'senate' ? senateTonight(g, night) : governorsTonight(g, night);
    const have = (p: string) => (t.notUp[p] ?? 0) + (t.won[p] ?? 0);
    const post = chamber === 'senate' ? 51 : 26;
    return { ...base, post, total: chamber === 'senate' ? 100 : 50, have: { [D]: have(D), [R]: have(R) }, lead: { [D]: t.lead[D] ?? 0, [R]: t.lead[R] ?? 0 }, tonight: { [D]: t.won[D] ?? 0, [R]: t.won[R] ?? 0 }, toCall: t.up - (t.won[D] ?? 0) - (t.won[R] ?? 0), p: chance(all.filter((x) => !x.n.called).map((x) => ({ ...raceMS(x.n), w: 1 })), have(D), post, sig) };
  }, [tick, chamber, byState, seatsNow]); // eslint-disable-line react-hooks/exhaustive-deps

  const decided = nat.have[D] >= nat.post ? D : nat.have[R] >= nat.post ? R : nat.toCall === 0 ? (nat.have[D] > nat.have[R] ? D : R) : null;
  const anyPres = races.find((r) => r.office === 'president');
  const who = (p: string) => {
    if (chamber === 'president') return g.people[anyPres?.cands[p] ?? ''] ?? g.people[g.us?.nominees?.[p]?.personId ?? ''];
    return g.people[g.leaders[p] ?? ''];
  };
  const one = st ? byState.get(st) : undefined;

  // ---------------------------------------------------------------- the map's colours
  const blank = dark ? '#343a38' : '#d6d2ca';
  const tint = (c: string, margin: number) => mixHex(dark ? '#3a403e' : '#e9e6e0', c, 0.2 + Math.min(1, Math.abs(margin) / 18) * 0.42);
  const shiftCol = (s: number) => mixHex(dark ? '#3a403e' : '#eeebe5', s >= 0 ? dCol : rCol, 0.14 + Math.min(1, Math.abs(s) / 10) * 0.86);
  const fillState = (code: string) => {
    const x = byState.get(code);
    if (!x) return chamber === 'president' ? undefined : dark ? '#2c3130' : '#e6e3dc';
    const { n } = x;
    if (!n.closed) return undefined;
    if (n.counted <= 0 && !n.called) return dark ? '#444b48' : '#e2dfd8';
    if (mode === 'shift') return n.counted > 0 ? shiftCol(n.shift) : undefined;
    if (n.called) return n.flip ? `url(#usc-h-${n.lead === R ? 'R' : n.lead === 'IND' ? 'I' : 'D'})` : col(n.lead);
    return tint(col(n.lead), n.margin);
  };
  const fillCounty = (fips: string) => {
    const x = counties.get(fips);
    if (!x || x.counted <= 0) return undefined;
    return countyFill(g, x, mode === 'shift' ? 'shift' : 'result', dark);
  };
  const fillSeat = (id: string) => {
    const x = seatsNow[id];
    if (!x || !x.lead || x.counted <= 0) return undefined;
    if (mode === 'shift') return x.shift === undefined ? undefined : shiftCol(x.shift);
    const c = x.lead === D || x.lead === R ? col(x.lead) : partyColor(g, x.lead);
    if (x.done) return x.flip && (x.lead === D || x.lead === R) ? `url(#usc-h-${x.lead === R ? 'R' : 'D'})` : c;
    return tint(c, x.classic ? (x.dPct! - 50) * 2 : 8);
  };
  const layer: Layer = chamber === 'house' ? 'districts' : st ? 'counties' : view === 'counties' ? 'counties' : 'states';
  const dc = chamber === 'president' && !st && byState.get('DC') ? [{ id: 'DC', x: 1712, y: 505, fill: fillState('DC') ?? blank, label: 'DC' }] : undefined;

  // ---------------------------------------------------------------- the left column
  const headline = (() => {
    if (one) {
      const { r, n } = one;
      const nm = g.people[r.cands[n.lead] ?? '']?.last ?? sideName(n.lead);
      if (n.called) return <><b style={{ color: col(n.lead) }}>{nm}</b> wins</>;
      if (!n.closed) return <>Polls close at <b>{clock12(US_STATE[r.st]?.close ?? 1200)}</b></>;
      const p = raceP(n);
      const lead = p >= 0.5 ? n.left : R;
      return <><b className="pct" style={{ color: col(lead) }}>{Math.round(Math.max(p, 1 - p) * 100)}<i>%</i></b> <b>{g.people[r.cands[lead] ?? '']?.last ?? sideName(lead)}</b> to win</>;
    }
    const noun = chamber === 'president' ? (p: string) => who(p)?.last ?? sideName(p) : sideName;
    if (decided) return chamber === 'president' ? <><b style={{ color: col(decided) }}>{noun(decided)}</b> wins</> : <><b style={{ color: col(decided) }}>{sideName(decided)}</b> {chamber === 'governor' ? 'hold most governorships' : `control the ${OFFICE[chamber]}`}</>;
    const lead = nat.p >= 0.5 ? D : R;
    return <><b className="pct" style={{ color: col(lead) }}>{Math.round(Math.max(nat.p, 1 - nat.p) * 100)}<i>%</i></b> <b>{noun(lead)}</b> {chamber === 'president' ? 'to win' : chamber === 'governor' ? 'to hold most' : 'to control'}</>;
  })();
  const sub = one
    ? `${Math.round(one.n.counted * 100)}% in${one.n.called ? (one.n.counted >= 0.995 ? ' · all counted' : ' · called') : one.n.closed ? ' · counting' : ''}`
    : `${Math.round(nat.inPct * 100)}% in · ${nat.toCall} to call${chamber === 'house' && nat.flips[D] + nat.flips[R] ? ` · ${nat.flips[D] >= nat.flips[R] ? 'D' : 'R'} +${Math.abs(nat.flips[D] - nat.flips[R])} net` : ''}`;
  const gaugeP = one ? raceP(one.n) : decided ? (decided === D ? 0.99 : 0.01) : nat.p;

  const panel = (p: string) => {
    const person = one ? g.people[one.r.cands[p === D ? one.n.left : p] ?? ''] : who(p);
    const c = col(one && p === D ? one.n.left : p);
    if (one) {
      const { n, r } = one;
      const k = p === D ? n.left : R;
      const pct = n.counted > 0 ? n.c.pct[k] ?? 0 : 0;
      const clear = n.counted > 0 && n.lead === k ? Math.abs(n.margin) : null;
      const won = n.called && n.lead === k;
      return (
        <div className="usc-side" key={p} style={{ ['--c' as string]: c }}>
          <div className="usc-art">{person ? <Avatar spec={person.avatar} party={c} size={132} rounded={0} bare /> : <span className="usc-glyph">{k === R ? 'R' : k === 'IND' ? 'I' : 'D'}</span>}</div>
          <div className="usc-txt">
            <small className="usc-kick"><b>{sideAdj(k)}</b>{won ? ` · wins${r.office === 'president' ? ` ${r.st === 'DC' ? DC.ev : US_STATE[r.st]?.ev} electoral votes` : ''}` : r.incParty === k && r.office !== 'president' ? ' · incumbent party' : ''}</small>
            <h3>{person ? <>{person.first} <b>{person.last}</b></> : <b>{sideName(k)}</b>}{won && <span className="usc-tick" aria-label="winner">✓</span>}</h3>
            <div className="usc-nums">
              <b className="usc-big num">{pct.toFixed(1)}<i>%</i></b>
              {clear !== null && <span className="usc-n2"><b className="num">+{clear.toFixed(1)}</b><small>points clear</small></span>}
            </div>
            <small className="usc-votes num">{Math.round((n.votes * pct) / 100).toLocaleString()} votes</small>
          </div>
          <div className="usc-sbar"><i style={{ width: `${Math.min(100, pct * 1.6)}%` }} /></div>
        </div>
      );
    }
    const pct = nat.all > 0 ? (nat.votes[p] / nat.all) * 100 : 0;
    const need = Math.max(0, nat.post - nat.have[p]);
    const vp = chamber === 'president' ? g.people[g.us?.nominees?.[p]?.vpId ?? ''] : undefined;
    const won = decided === p;
    const unit = chamber === 'president' ? ['ELECTORAL', 'VOTES'] : chamber === 'governor' ? ['GOVERNORS', ''] : ['SEATS', ''];
    return (
      <div className="usc-side" key={p} style={{ ['--c' as string]: c }}>
        <div className="usc-art">{person ? <Avatar spec={person.avatar} party={c} size={132} rounded={0} bare /> : <span className="usc-glyph">{p === R ? 'R' : 'D'}</span>}</div>
        <div className="usc-txt">
          <small className="usc-kick">{chamber === 'president' ? <><b>{sideAdj(p)}</b>{vp ? ` · + ${vp.first} ${vp.last}` : ''}</> : <><b>{person ? `${person.first} ${person.last}` : sideName(p)}</b>{person ? ' · Leader' : ''}</>}</small>
          <h3>{chamber === 'president' && person ? <>{person.first} <b>{person.last}</b></> : <>The <b>{sideName(p)}</b></>}{won && <span className="usc-tick" aria-label="winner">✓</span>}</h3>
          {chamber === 'president' ? (
            <div className="usc-nums">
              <b className="usc-big num">{pct.toFixed(1)}<i>%</i></b>
              <span className="usc-n2"><b className="num">{nat.have[p]}</b><small>{unit[0]}<br />{unit[1]}</small></span>
            </div>
          ) : (
            <div className="usc-nums">
              <b className="usc-big num">{nat.have[p]}<small>{unit[0]}</small></b>
              <span className="usc-n2"><b className="num">{pct.toFixed(1)}<i>%</i></b></span>
            </div>
          )}
          <small className="usc-votes num">
            {chamber === 'president'
              ? `${Math.round(nat.votes[p]).toLocaleString()} votes${nat.lead[p] ? ` · ahead for ${nat.lead[p]} more` : !decided && nat.all > 0 ? ` · needs ${need} more` : ''}`
              : `${nat.tonight[p]} won tonight · ${nat.lead[p]} ahead${nat.flips[p] ? ` · ${nat.flips[p]} flipped` : ''}`}
          </small>
          {chamber !== 'president' && <small className="usc-votes num">{Math.round(nat.votes[p]).toLocaleString()} votes</small>}
        </div>
        <div className="usc-sbar"><i style={{ width: `${Math.min(100, (nat.have[p] / nat.post) * 100)}%` }} /></div>
      </div>
    );
  };

  // ---------------------------------------------------------------- the hover card
  const card = (() => {
    if (!hover) return null;
    let body: ReactNode = null;
    if (hover.kind === 's') {
      const x = byState.get(hover.id);
      if (!x) return null;
      body = <RaceHover g={g} r={x.r} n={x.n} full={hoverFull} col={col} demo={stateDemo(hover.id)} />;
    } else if (hover.kind === 'c') {
      const x = counties.get(hover.id);
      if (!x) return null;
      const race = byState.get(x.c.st);
      body = <CountyHover g={g} x={x} r={race?.r} full={hoverFull} col={col} />;
    } else {
      const x = seatsNow[hover.id];
      if (!x) return null;
      body = <SeatHover g={g} id={hover.id} x={x} full={hoverFull} col={(p) => (p === D || p === R ? col(p) : partyColor(g, p))} />;
    }
    const right = hover.x > 520;
    return <div className={`usc-hover ${hoverFull ? 'full' : 'compact'}`} style={{ left: right ? undefined : hover.x + 18, right: right ? `calc(100% - ${hover.x - 18}px)` : undefined, top: Math.max(8, hover.y - 120) }}>{body}</div>;
  })();

  // ---------------------------------------------------------------- the feed of calls
  const feed = useMemo(() => {
    if (chamber === 'house') return [...night.calls].reverse().slice(0, 40).map((c) => ({ key: c.seatId + c.minute, at: c.minute, text: c.text, party: c.party, gain: c.gain }));
    return races.filter((r) => r.calledAt && r.winner).sort((a, b) => b.calledAt! - a.calledAt!).map((r) => {
      const n = raceNow(night, r);
      return { key: r.id, at: r.calledAt!, text: `${US_STATE_NAMES[r.st]}${r.special ? ' (special)' : ''}: ${g.people[r.cands[r.winner!] ?? ''] ? `${g.people[r.cands[r.winner!]].first} ${g.people[r.cands[r.winner!]].last}` : sideName(r.winner!)} ${n.flip ? 'gains it' : 'holds it'} for the ${sideName(r.winner!)}`, party: r.winner!, gain: n.flip };
    });
  }, [tick, chamber]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- the bar along the bottom
  const bar = (() => {
    if (one) {
      const { n } = one;
      const l = n.counted > 0 ? n.c.pct[n.left] ?? 0 : 0;
      const r = n.counted > 0 ? n.c.pct[R] ?? 0 : 0;
      return { label: n.votes > 0 ? `Half of ${big(n.votes)} votes` : 'No votes yet', segs: [{ w: l, c: col(n.left) }, { w: Math.max(0, 100 - l - r), c: n.counted > 0 ? (dark ? '#59605d' : '#b9b4aa') : 'transparent' }, { w: r, c: rCol }] };
    }
    const k = 100 / nat.total;
    const fl = (p: string) => Math.min(nat.have[p], chamber === 'president' ? [...byState.values()].filter((x) => x.n.flip && (x.n.lead === 'IND' ? D : x.n.lead) === p).reduce((a, x) => a + (x.r.st === 'DC' ? DC.ev : US_STATE[x.r.st]?.ev ?? 0), 0) : nat.flips[p]);
    const mid = nat.total - nat.have[D] - nat.have[R] - nat.lead[D] - nat.lead[R];
    return {
      label: `${nat.post} ${chamber === 'president' ? 'to win' : chamber === 'governor' ? 'for a majority' : 'for control'}`,
      segs: [
        { w: (nat.have[D] - fl(D)) * k, c: dCol },
        { w: fl(D) * k, c: dCol, hatch: true },
        { w: nat.lead[D] * k, c: dCol, soft: true },
        { w: Math.max(0, mid) * k, c: 'transparent' },
        { w: nat.lead[R] * k, c: rCol, soft: true },
        { w: fl(R) * k, c: rCol, hatch: true },
        { w: (nat.have[R] - fl(R)) * k, c: rCol },
      ],
    };
  })();

  const title = st ? US_STATE_NAMES[st] : null;
  const playing = speed > 0;
  const cap = 1780;
  return (
    <div className={`usc ${theme}`} data-noloc>
      <header className="usc-top">
        <div className="usc-brand">
          <LogoMark size={34} />
          <div><b>Elected</b><small>Election night {year}</small></div>
        </div>
        <nav className="usc-tabs" aria-label="Office">
          {offices.map((o) => (
            <button key={o} className={chamber === o ? 'on' : ''} onClick={() => { setChamber(o); setSt(null); setHover(null); }}>{OFFICE[o]}</button>
          ))}
        </nav>
        <div className="usc-opts">
          <label>Hover<span className="usc-pill"><button className={hoverFull ? 'on' : ''} onClick={() => setHoverFull(true)}>Full</button><button className={!hoverFull ? 'on' : ''} onClick={() => setHoverFull(false)}>Compact</button></span></label>
          <label>Cities<span className="usc-pill"><button className={cities ? 'on' : ''} onClick={() => setCities(true)}>On</button><button className={!cities ? 'on' : ''} onClick={() => setCities(false)}>Off</button></span></label>
          <label>Needle<span className="usc-pill"><button className={needle ? 'on' : ''} onClick={() => setNeedle(true)}>On</button><button className={!needle ? 'on' : ''} onClick={() => setNeedle(false)}>Off</button></span></label>
          <span className="usc-pill"><button className={!dark ? 'on' : ''} onClick={() => setTheme('light')}>Light</button><button className={dark ? 'on' : ''} onClick={() => setTheme('dark')}>Dark</button></span>
          <button className="usc-btn" onClick={() => useStore.getState().setNightView('web')}>Web Page Results</button>
          <button className="usc-btn primary" onClick={finish}>{nightOver ? 'Declare The Result' : 'Skip To The Result'} ›</button>
        </div>
      </header>

      <div className="usc-body">
        <aside className="usc-left">
          <div className="usc-head">
            {needle && <Gauge p={gaugeP} left={one ? col(one.n.left) : dCol} right={rCol} dark={dark} size={184} />}
            <div className="usc-headline">
              <h2>{headline}</h2>
              <i className="usc-inbar"><i style={{ width: `${(one ? one.n.counted : nat.inPct) * 100}%` }} /></i>
              <small className="num">{sub}</small>
            </div>
          </div>
          {panel(D)}
          {panel(R)}
          <button className="usc-more" onClick={() => setCalls(!calls)}>{calls ? 'Hide the calls ↑' : `Calls so far (${feed.length}) ↓`}</button>
          {calls && (
            <div className="usc-feed">
              {feed.length ? feed.map((c) => (
                <div key={c.key} className={c.gain ? 'gain' : ''}><i style={{ background: c.party === D || c.party === R || c.party === 'IND' ? col(c.party) : partyColor(g, c.party) }} /><span>{c.text}</span><small className="num">{clock12(c.at)}</small></div>
              )) : <small>Nothing has been called yet.</small>}
            </div>
          )}
        </aside>
        <main className="usc-main">
          {st && (
            <div className="usc-crumb">
              <button onClick={() => { setSt(null); setHover(null); }}>‹ National map</button>
              <h2><b>{title}</b> {OFFICE_ONE[chamber]}</h2>
              <small>{chamber === 'president' ? `${US_STATE[st]?.ev ?? DC.ev} electoral votes` : chamber === 'house' ? `${SEATS.filter((s) => s.state === st).length} districts` : one?.r.special ? 'special election' : ''}</small>
            </div>
          )}
          {view === 'live' && statewide ? (
            <div className="usc-live"><UsCountyLive g={g} races={st ? races.filter((r) => r.st === st) : races} night={night} st={st ?? undefined} mode={mode === 'shift' ? 'shift' : 'result'} theme={dark ? 'dark' : 'light'} height={9999} /></div>
          ) : (
            <UsCanvasMap
              dark={dark}
              st={st}
              layer={layer}
              cities={cities}
              fillState={fillState}
              fillCounty={fillCounty}
              fillSeat={fillSeat}
              labelOn={(code) => { const x = byState.get(code); return !!x && x.n.closed && (x.n.called || x.n.counted > 0); }}
              version={`${chamber}|${mode}|${tick}|${view}`}
              defs={<Hatches colors={{ D: dCol, R: rCol, I: partyColor(g, 'IND') }} />}
              extraDots={dc}
              onHover={setHover}
              onPick={(kind, id) => {
                setHover(null);
                if (kind === 'd') return st || SEATS.filter((s) => s.state === SEAT_BY_ID[id]?.state).length < 2 ? onSeat(id) : setSt(SEAT_BY_ID[id].state);
                if (kind === 's' && !st) return (statewide ? byState.has(id) && id !== 'DC' : true) ? setSt(id) : undefined;
                if (kind === 'c' && !st) { const s2 = [...counties.values()].find((x) => x.c.fips === id)?.c.st; if (s2) setSt(s2); }
              }}
              overlay={card}
            />
          )}
        </main>
      </div>

      <div className="usc-tally">
        <span className="usc-post">{bar.label}</span>
        <div className="usc-track">
          {bar.segs.map((s, i) => (
            <i key={i} style={{ width: `${s.w}%`, background: 'hatch' in s && s.hatch ? `repeating-linear-gradient(-45deg, ${s.c} 0 5px, color-mix(in srgb, ${s.c} 45%, #fff) 5px 8px)` : s.c, opacity: 'soft' in s && s.soft ? 0.42 : 1 }} />
          ))}
          <em />
        </div>
      </div>

      <footer className="usc-foot">
        <div className="usc-latest">{feed[0] ? <><i style={{ background: col(feed[0].party) }} /><span>{feed[0].text}</span></> : <span>Polls close from {clock12(1080)} Eastern.</span>}</div>
        <div className="usc-play">
          <button className="usc-go" onClick={() => { if (playing) { setLastSpeed(speed); setSpeed(0); } else setSpeed(lastSpeed || 1); }} aria-label={playing ? 'Pause the count' : 'Run the count'}>{playing ? '❙❙' : '▶'}</button>
          <div className="usc-clock"><b className="num">{clock12(night.clock)}</b><small>ET</small></div>
          <div className="usc-called">
            <span><b className="num">{nat.called}/{nat.n} called</b> {nightOver ? 'final' : playing ? 'counting' : night.clock <= 1080 ? 'ready: press play' : 'paused'}</span>
            <i><i style={{ width: `${Math.min(100, ((night.clock - 1080) / (cap - 90 - 1080)) * 100)}%` }} /></i>
          </div>
          <span className="usc-speeds">
            {[1, 5, 20].map((v) => (
              <button key={v} className={speed === v ? 'on' : ''} onClick={() => { setSpeed(v); setLastSpeed(v); }}>{v}×</button>
            ))}
          </span>
          <button className="usc-ico" title="Jump an hour ahead" onClick={() => jump(Math.min(cap, night.clock + 60))} disabled={night.clock >= cap}>»</button>
          <button className="usc-ico" title="Run the count to the end" onClick={() => jump(cap)} disabled={night.clock >= cap}>⏭</button>
        </div>
        <div className="usc-views">
          {statewide && (
            <span className="usc-seg">
              <button className={view === 'states' && !st ? 'on' : ''} onClick={() => { setView('states'); setSt(null); }}>States</button>
              <button className={view === 'counties' || (!!st && view !== 'live') ? 'on' : ''} onClick={() => setView('counties')}>Counties</button>
              <button className={view === 'live' ? 'on' : ''} onClick={() => setView('live')}>Live Map</button>
            </span>
          )}
          <span className="usc-seg">
            <button className={mode === 'result' ? 'on' : ''} onClick={() => setMode('result')}>Results</button>
            <button className={mode === 'shift' ? 'on' : ''} onClick={() => setMode('shift')}>Shift from {chamber === 'house' ? year - 2 : 2024}</button>
          </span>
        </div>
      </footer>
      <p className="usc-legend">
        {mode === 'shift'
          ? `Each ${layer === 'states' ? 'state' : layer === 'counties' ? 'county' : 'district'} in the colour of the party it has moved towards since ${chamber === 'house' ? year - 2 : 2024}, deeper the bigger the move.`
          : layer === 'counties'
            ? `${st ? `${title}'s ${countyWord(st) === 'parish' ? 'parishes' : countyWord(st) === 'borough' ? 'boroughs' : 'counties'}` : 'Every county'} in the colour of the candidate ahead, deeper the wider the lead: under 5 points, 5 to 15, and more. Grey: no votes yet.`
            : `A called ${layer === 'states' ? 'state' : 'district'} is its winner's solid colour; a race still being counted is a light tint of the leader's colour, deeper the wider the lead. Hatched: it changes hands. Click a ${layer === 'states' ? 'state for its counties' : 'district for its page'}.`}
      </p>
      {seatCard}
    </div>
  );

  function stateDemo(code: string) {
    const list = SEATS.filter((s) => s.state === code);
    if (!list.length) return undefined;
    const w = list.reduce((a, s) => a + (+s.enrolment || 1), 0);
    const avg = (k: 'degree' | 'renters' | 'bornOverseas' | 'medianAge' | 'income') => list.reduce((a, s) => a + (s.demo?.[k] ?? 0) * (+s.enrolment || 1), 0) / w;
    return { degree: avg('degree'), renters: avg('renters'), bornOverseas: avg('bornOverseas'), medianAge: avg('medianAge'), income: avg('income') };
  }
}

// ---------------------------------------------------------------- hover cards
type Demo = { degree: number; renters: number; bornOverseas: number; medianAge: number; income: number };
let NAT_DEMO: Demo | undefined;
function natDemo(): Demo {
  if (NAT_DEMO) return NAT_DEMO;
  const w = SEATS.reduce((a, s) => a + (+s.enrolment || 1), 0);
  const avg = (k: keyof Demo) => SEATS.reduce((a, s) => a + (s.demo?.[k] ?? 0) * (+s.enrolment || 1), 0) / w;
  return (NAT_DEMO = { degree: avg('degree'), renters: avg('renters'), bornOverseas: avg('bornOverseas'), medianAge: avg('medianAge'), income: avg('income') });
}
function DemoRow({ d, against }: { d: Demo; against: string }) {
  const n = natDemo();
  const items: [string, string, number, number, number][] = [
    ['Degree', `${Math.round(d.degree)}%`, d.degree, n.degree, 60],
    ['Renters', `${Math.round(d.renters)}%`, d.renters, n.renters, 70],
    ['Born abroad', `${Math.round(d.bornOverseas)}%`, d.bornOverseas, n.bornOverseas, 40],
    ['Median age', `${Math.round(d.medianAge)}`, d.medianAge, n.medianAge, 55],
    ['Income', `$${Math.round(d.income >= 1000 ? d.income / 1000 : d.income)}K`, d.income, n.income, d.income >= 1000 ? 140000 : 140],
  ];
  return (
    <div className="usc-demo">
      <div className="usc-demo-h"><span>Who lives <b>here</b></span><small><i /> {against}</small></div>
      <div className="usc-demo-row">
        {items.map(([l, v, x, nat, max]) => (
          <div key={l}>
            <b className="num">{v}</b>
            <u><i style={{ width: `${Math.min(100, (x / max) * 100)}%` }} /><em style={{ left: `${Math.min(100, (nat / max) * 100)}%` }} /></u>
            <small>{l}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
/** Tonight against last time, on one line: the dot is tonight, the tick is last time. */
function ShiftLine({ now, was, col, since, nowLabel, wasLabel }: { now: number; was: number; col: (p: string) => string; since: string; nowLabel: string; wasLabel: string }) {
  const x = (m: number) => 50 - Math.max(-30, Math.min(30, m)) * (50 / 30);
  const sw = now - was;
  return (
    <div className="usc-shift">
      <div className="usc-shift-h"><span>Since <b>{since}</b></span><small>{Math.abs(sw) < 0.05 ? 'no swing' : `swing ${Math.abs(sw / 2).toFixed(1)} to the ${sw > 0 ? 'Democrats' : 'Republicans'}`}</small></div>
      <u>
        <i style={{ left: `${Math.min(x(now), x(was))}%`, width: `${Math.abs(x(now) - x(was))}%`, background: col(sw > 0 ? D : R) }} />
        <em style={{ left: `${x(was)}%` }} />
        <b style={{ left: `${x(now)}%`, borderColor: col(now >= 0 ? D : R) }} />
      </u>
      <div className="usc-shift-f"><span>Tonight <b>{nowLabel}</b></span><span>{since} <b>{wasLabel}</b></span></div>
    </div>
  );
}
const lead = (m: number, d = 'D', r = 'R') => `${m >= 0 ? d : r} +${Math.abs(m).toFixed(1)}`;

function Duel({ rows }: { rows: { name: string; pct?: number; votes?: number; col: string; won?: boolean; avatar?: ReactNode }[] }) {
  return (
    <div className="usc-duel">
      {rows.map((r, i) => (
        <div key={i} className={i ? 'r' : 'l'}>
          {r.avatar}
          <div>
            <span>{r.name}{r.won ? ' ✓' : ''}</span>
            <b className="num" style={{ color: r.col }}>{r.pct === undefined ? '–' : r.pct.toFixed(1)}<i>%</i></b>
            <small className="num">{r.votes === undefined ? '' : Math.round(r.votes).toLocaleString()}</small>
          </div>
        </div>
      ))}
    </div>
  );
}
function Bars({ rows }: { rows: { name: string; pct?: number; col: string; won?: boolean }[] }) {
  return (
    <div className="usc-cbars">
      {rows.map((r) => (
        <div key={r.name}>
          <span>{r.name}{r.won ? ' ✓' : ''}</span>
          <u><i style={{ width: `${r.pct ?? 0}%`, background: r.col }} /></u>
          <b className="num">{r.pct === undefined ? '–' : r.pct.toFixed(1)}</b>
        </div>
      ))}
    </div>
  );
}

function RaceHover({ g, r, n, full, col, demo }: { g: GameState; r: UsRace; n: Now; full: boolean; col: (p?: string) => string; demo?: Demo }) {
  const pl = g.people[r.cands[n.left] ?? ''];
  const pr = g.people[r.cands[R] ?? ''];
  const last = (p?: { last: string }, fb = '') => p?.last ?? fb;
  const on = n.closed && n.counted > 0;
  const status = n.called ? `${last(g.people[r.cands[n.lead] ?? ''], sideName(n.lead))} wins` : !n.closed ? `Polls close ${clock12(r.st === 'DC' ? DC.close : US_STATE[r.st]?.close ?? 1200)}` : on ? `${last(g.people[r.cands[n.lead] ?? ''], sideName(n.lead))} ahead` : 'Too early to call';
  const rows = [
    { name: last(pl, sideName(n.left)), pct: on ? n.c.pct[n.left] : undefined, votes: on ? (n.votes * (n.c.pct[n.left] ?? 0)) / 100 : undefined, col: col(n.left), won: n.called && n.lead === n.left, avatar: pl ? <Avatar spec={pl.avatar} party={col(n.left)} size={62} rounded={8} /> : undefined },
    { name: last(pr, 'Republican'), pct: on ? n.c.pct[R] : undefined, votes: on ? (n.votes * (n.c.pct[R] ?? 0)) / 100 : undefined, col: col(R), won: n.called && n.lead === R, avatar: pr ? <Avatar spec={pr.avatar} party={col(R)} size={62} rounded={8} /> : undefined },
  ];
  const ev = r.st === 'DC' ? DC.ev : US_STATE[r.st]?.ev ?? 0;
  return (
    <>
      <div className="usc-hh">
        <div><h4>{US_STATE_NAMES[r.st]}</h4><small>{OFFICE_ONE[r.office]}{r.office === 'president' ? ` · ${ev} electoral votes` : r.special ? ' · special election' : ''}</small></div>
        <b style={{ color: n.called || on ? col(n.lead) : undefined }}>{status}</b>
      </div>
      {full ? <Duel rows={rows} /> : <Bars rows={rows} />}
      {full && (
        <>
          <i className="usc-hbar"><i style={{ width: `${on ? n.c.pct[n.left] : 0}%`, background: col(n.left) }} /><i style={{ width: `${on ? n.c.pct[R] : 0}%`, background: col(R) }} /></i>
          {on && (n.c.pct.OTH ?? 0) > 0.05 && <small className="usc-oth">Others {(n.c.pct.OTH ?? 0).toFixed(1)}%</small>}
          {on && <ShiftLine now={n.margin} was={(n.was - 50) * 2} col={col} since="2024" nowLabel={lead(n.margin, last(pl, 'D'), last(pr, 'R'))} wasLabel={lead((n.was - 50) * 2, 'Harris', 'Trump')} />}
          {demo && <DemoRow d={demo} against="the U.S." />}
          <p className="usc-note">
            {n.flip && <><b>A flip:</b> {r.office === 'president' ? `won by the ${sideName(n.holder ?? R)} in 2024.` : `held by the ${sideName(n.holder ?? R)} going in.`}<br /></>}
            Rated <b>{rating((n.was - 50) * 2)}</b> on 2024 · {n.counted >= 0.995 ? `all ${big(n.total)} votes counted` : n.closed ? `${Math.round(n.counted * 100)}% of about ${big(n.total)} votes counted` : 'polls still open'}
          </p>
        </>
      )}
      {!full && <small className="usc-oth">{n.closed ? `${Math.round(n.counted * 100)}% in` : 'Polls still open'}{r.office === 'president' ? ` · ${ev} electoral votes` : ''}</small>}
    </>
  );
}

function CountyHover({ g, x, r, full, col }: { g: GameState; x: CountyResult; r?: UsRace; full: boolean; col: (p?: string) => string }) {
  const left = Object.keys(x.pct).find((p) => p !== R && p !== 'OTH') ?? D;
  const last = (id?: string, fb = '') => g.people[id ?? '']?.last ?? fb;
  const on = x.counted > 0;
  const rows = [
    { name: last(r?.cands[left], sideName(left)), pct: on ? x.pct[left] : undefined, col: col(left), won: x.counted >= 0.995 && x.winner === left },
    { name: last(r?.cands[R], 'Republican'), pct: on ? x.pct[R] : undefined, col: col(R), won: x.counted >= 0.995 && x.winner === R },
  ];
  const m = (x.pct[left] ?? 0) - (x.pct[R] ?? 0);
  return (
    <>
      <div className="usc-hh">
        <div><h4>{x.c.name.replace(/,\s*[A-Z]{2}$/, '')}</h4><small>{US_STATE_NAMES[x.c.st]} · {countyWord(x.c.st)}{COUNTIES_BY_STATE[x.c.st] ? ` · ${big(x.c.votes)} voters in 2024` : ''}</small></div>
        <b style={{ color: on ? col(x.winner) : undefined }}>{on ? `${Math.round(x.counted * 100)}% in` : 'No votes yet'}</b>
      </div>
      <Bars rows={rows} />
      {full && on && <ShiftLine now={m} was={(x.c.d24 - 50) * 2} col={col} since="2024" nowLabel={lead(m)} wasLabel={lead((x.c.d24 - 50) * 2, 'Harris', 'Trump')} />}
      {full && <p className="usc-note">{on ? `${x.votes.toLocaleString()} votes counted` : 'Awaiting the first returns'} · 2020: {lead((x.c.d20 - 50) * 2, 'Biden', 'Trump')}</p>}
    </>
  );
}

function SeatHover({ g, id, x, full, col }: { g: GameState; id: string; x: ReturnType<typeof seatNow>; full: boolean; col: (p: string) => string }) {
  const seat = SEAT_BY_ID[id];
  const pair = x.tcp.length ? x.tcp : [{ party: D, pct: NaN }, { party: R, pct: NaN }];
  const on = x.counted > 0 && !!x.ns;
  const nm = (p: string) => g.people[g.seats[id]?.candidates[p] ?? '']?.last ?? (p === D ? 'Democrat' : p === R ? 'Republican' : g.parties[p]?.short ?? p);
  const rows = pair.slice(0, 2).map((t) => {
    const per = g.people[g.seats[id]?.candidates[t.party] ?? ''];
    return { name: nm(t.party), pct: on && Number.isFinite(t.pct) ? t.pct : undefined, votes: on && Number.isFinite(t.pct) ? (x.ns!.countedTotal * t.pct) / 100 : undefined, col: col(t.party), won: x.done && x.lead === t.party, avatar: per ? <Avatar spec={per.avatar} party={col(t.party)} size={62} rounded={8} /> : undefined };
  });
  const status = x.done && x.lead ? `${nm(x.lead)} wins` : on && x.lead ? `${nm(x.lead)} ahead` : 'No votes yet';
  const d = seat?.demo;
  return (
    <>
      <div className="usc-hh">
        <div><h4>{seat?.name}</h4><small>U.S. House · {on ? (x.counted >= 0.995 ? `all ${big(x.ns!.formalTotal)} votes counted` : `${Math.round(x.counted * 100)}% in`) : 'polls open or just closed'}</small></div>
        <b style={{ color: x.lead && on ? col(x.lead) : undefined }}>{status}</b>
      </div>
      {full ? <Duel rows={rows} /> : <Bars rows={rows} />}
      {full && on && x.classic && <ShiftLine now={(x.dPct! - 50) * 2} was={(x.was - 50) * 2} col={col} since="last time" nowLabel={lead((x.dPct! - 50) * 2, nm(D), nm(R))} wasLabel={lead((x.was - 50) * 2)} />}
      {full && d && <DemoRow d={{ degree: d.degree, renters: d.renters, bornOverseas: d.bornOverseas, medianAge: d.medianAge, income: d.income }} against="the U.S." />}
      {full && (
        <p className="usc-note">
          {x.flip && <><b>A flip:</b> held by the {x.holder === D ? 'Democrats' : x.holder === R ? 'Republicans' : g.parties[x.holder]?.short ?? x.holder} going in.<br /></>}
          Rated <b>{rating((x.was - 50) * 2)}</b> on last time · click the district for its page
        </p>
      )}
    </>
  );
}
