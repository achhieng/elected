// The Elected Times: one shape for a count in progress (election night) and a finished election
// from the archive, so the same web page shows both.
import { JUR, JURISDICTIONS, COAL_NAME, COAL_SHORT, type JurId } from '../engine/jur';
import { contestHolder, SEATS, SEAT_BY_ID, STATE_NAMES, MAJORITY, lastFederal, normalise, nationalTwoParty, twoPartyShare, reconcileRounds } from '../engine/model';
import { tally, nightPrimary, nightPrimaryVotes, countedPct, nightPartyVote, nightTpp } from '../engine/night';
import { allocate, listElectorates, mmpBlocs } from '../engine/mmp';
import { blocOf, isCoalition } from '../data/parties';
import type { ElectionRecord, GameState, SeatResult } from '../engine/types';

export type TStatus = 'awaiting' | 'leading' | 'likely' | 'called' | 'won' | 'tooClose';
export interface TCand {
  party: string;
  personId?: string;
  pct: number;
  votes: number;
}
export interface TSeat {
  id: string;
  name: string;
  /** state (federal), region (states, New Zealand) */
  area: string;
  electorate?: string;
  status: TStatus;
  pctIn: number;
  winner?: string;
  /** who held it going in */
  prev: string;
  flip: boolean;
  cands: TCand[];
  tcp: { party: string; pct: number }[];
  /** the leader's margin: points above 50 after preferences */
  lead: number;
  /** the two-party (Labor v Coalition) vote, and its change since last time */
  tpp?: number;
  tppSwing?: number;
  /** the margin it was held on going in (points), and by whom */
  prevMargin?: number;
  prevWinner?: string;
  sigma?: number;
  /** last time's result in the seat */
  prevCands?: TCand[];
  prevTcp?: { party: string; pct: number }[];
  /** the shift since last time, in two-party (or Labor–main right party) points: + is towards Labor */
  shift?: number;
  /** the shift in this seat's own contest: which party it moved towards, and by how many points
   *  (the final two's share after preferences, or their first-preference gap where the pair is new) */
  shiftTo?: string;
  shiftBy?: number;
  /** the distribution of preferences: first preferences, then each exclusion down to the final two (shares) */
  rounds?: { counts: Record<string, number>; excluded?: string }[];
  /** the sitting member going into this election */
  member?: string;
  votesCounted: number;
  votesExpected: number;
  enrolment: number;
}
export interface TimesData {
  live: boolean;
  by: boolean;
  jur: JurId;
  date: string;
  clock?: number;
  done: boolean;
  title: string;
  label: string;
  seats: TSeat[];
  house: number;
  majority: number;
  /** seats won (or ahead) by party */
  won: Record<string, number>;
  ahead: Record<string, number>;
  primary: Record<string, number>;
  primaryPrev: Record<string, number>;
  votes: Record<string, number>;
  votesTotal: number;
  counted: number;
  two: { a: string; b: string; pct: number; classic: boolean };
  twoPrev?: number;
  prevYear?: number;
  prevLabel?: string;
  /** New Zealand: the party vote (by bloc key) and the House it elects */
  nz?: { partyVote: Record<string, number>; seats: Record<string, number>; electorates: Record<string, number>; list: Record<string, number> };
  calls: { minute?: number; seatId: string; text: string; party: string; gain: boolean }[];
  /** the record (archive) */
  rec?: ElectionRecord;
}

/** The margin, as the papers give it: points above 50 after preferences (half the gap between the two). */
const lead2 = (tcp: { pct: number }[], cands: TCand[]) => (tcp.length >= 2 ? tcp[0].pct - 50 : cands.length >= 2 ? (cands[0].pct - cands[1].pct) / 2 : cands[0] ? cands[0].pct / 2 : 0);
/** New Zealand: the party vote is kept by poll series, where National is filed under the Coalition's key */
const nzKeys = (v: Record<string, number>) => Object.fromEntries(Object.entries(v).map(([k, n]) => [k === 'COAL' ? 'LIB' : k, n]));
export const areaOf = (id: string) => {
  const d = SEAT_BY_ID[id];
  if (!d) return '';
  if (JUR.id === 'federal') return STATE_NAMES[d.state] ?? d.state;
  return d.area ?? d.region ?? d.state;
};

/** The election before this one (the general election a count is measured against). */
function prevGeneral(g: GameState, rec?: ElectionRecord) {
  const i = rec ? g.elections.indexOf(rec) : g.elections.length;
  return g.elections.slice(0, i).reverse().find((x) => x.kind === 'federal');
}
export function titleFor(jur: JurId, by: boolean, names: string[]) {
  if (by) return `${names.length > 2 ? `${names.length} By-Elections` : `${names.join(' and ')} By-Election${names.length > 1 ? 's' : ''}`} Results`;
  if (jur === 'federal') return 'Australian Federal Election Results';
  if (jur === 'nz') return 'New Zealand General Election Results';
  if (jur === 'ca') return 'Canadian Federal Election Results';
  if (jur === 'caprov') return `${JURISDICTIONS.caprov.name} Provincial Election Results`;
  if (jur === 'us') return 'United States House Election Results';
  if (jur === 'usst') return `${JURISDICTIONS.usst.name} ${JURISDICTIONS.usst.house} Election Results`;
  if (jur === 'act') return 'ACT Election Results';
  if (jur === 'nt') return 'Northern Territory Election Results';
  return `${JUR.name} State Election Results`;
}

function seatFrom(g: GameState, id: string, r: SeatResult | undefined, prev: SeatResult | undefined, live?: NonNullable<GameState['night']>['seats'][string]): TSeat {
  const d = SEAT_BY_ID[id];
  const prevHolder = live ? (g.seats[id] ? contestHolder(g, id) : d?.holder) : r?.prevHolder ?? prev?.winner ?? d?.holder;
  let cands: TCand[] = [];
  let tcp: { party: string; pct: number }[] = [];
  let status: TStatus = 'won';
  let winner: string | undefined;
  let pctIn = 100;
  let tpp: number | undefined;
  let sigma: number | undefined;
  let votesCounted = 0;
  let votesExpected = 0;
  let rounds: { counts: Record<string, number>; excluded?: string }[] | undefined;
  if (live) {
    rounds = live.projection?.rounds;
    const pct = normalise(live.counted);
    cands = Object.entries(live.counted)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([party, v]) => ({ party, personId: g.seats[id]?.candidates?.[party], votes: Math.round(v), pct: pct[party] ?? 0 }));
    tcp = live.projection?.tcp ?? [];
    status = live.status;
    winner = live.projection?.winner;
    pctIn = live.formalTotal ? (live.countedTotal / live.formalTotal) * 100 : 0;
    tpp = live.projection?.tpp;
    sigma = live.projection?.sigma;
    votesCounted = live.countedTotal;
    votesExpected = live.formalTotal;
  } else if (r) {
    cands = [...r.candidates].sort((a, b) => b.pct - a.pct).map((c) => ({ party: c.party, personId: c.personId, pct: c.pct, votes: c.votes }));
    tcp = r.tcp.map((t) => ({ party: t.party, pct: t.pct }));
    winner = r.winner;
    tpp = r.tppAlp;
    rounds = r.rounds;
    votesCounted = votesExpected = r.formal;
  }
  // the distribution always ends on the two-candidate result (older saved counts did not carry the
  // seat's local preference flows through the rounds)
  if (rounds && rounds.length > 1 && tcp.length >= 2) {
    const fin = rounds[rounds.length - 1].counts;
    const [ta, tb] = [tcp[0], tcp[1]];
    const sum = (fin[ta.party] ?? 0) + (fin[tb.party] ?? 0);
    if (sum > 0 && ta.party in fin && tb.party in fin) {
      const off = ta.pct - ((fin[ta.party] ?? 0) / sum) * 100;
      if (Math.abs(off) > 0.05) rounds = reconcileRounds(rounds, ta.party, tb.party, off);
    }
  }
  const prevMargin = prev ? (prev.tcp.length >= 2 ? prev.tcp[0].pct - 50 : ((prev.candidates[0]?.pct ?? 0) - ([...prev.candidates].sort((a, b) => b.pct - a.pct)[1]?.pct ?? 0)) / 2) : undefined;
  const prevCands = prev ? [...prev.candidates].sort((a, b) => b.pct - a.pct).map((c) => ({ party: c.party, personId: c.personId, pct: c.pct, votes: c.votes })) : undefined;
  const tppSwing = tpp !== undefined && prev?.tppAlp !== undefined && !JUR.mmp && !JUR.hareClark && !JUR.presidential ? tpp - prev.tppAlp : undefined;
  // where there is no two-party count (first past the post, Hare-Clark): Labor against the main party of the right
  let shift = tppSwing;
  if (shift === undefined && prevCands && cands.length && status !== 'awaiting') {
    const right = (list: TCand[]) => list.filter((c) => isCoalition(c.party)).reduce((a, c) => a + c.pct, 0);
    const alp = (list: TCand[]) => list.find((c) => c.party === 'ALP')?.pct ?? 0;
    shift = (alp(cands) - right(cands) - (alp(prevCands) - right(prevCands))) / 2;
  }
  // the seat's own shift: between this year's final two, Greens, One Nation, independents and all
  let shiftTo: string | undefined;
  let shiftBy: number | undefined;
  if (status !== 'awaiting' && prev && cands.length >= 2) {
    const A = tcp[0]?.party ?? cands[0].party;
    const B = tcp[1]?.party ?? cands[1].party;
    const pt = prev.tcp.find((t) => t.party === A);
    const sameTcp = tcp.length >= 2 && !!pt && prev.tcp.some((t) => t.party === B) && !JUR.mmp && !JUR.fptp && !JUR.hareClark;
    let dlt: number;
    if (sameTcp) dlt = tcp[0].pct - pt!.pct;
    else {
      const p = (list: TCand[] | undefined, k: string) => list?.find((c) => c.party === k)?.pct ?? 0;
      dlt = (p(cands, A) - p(cands, B) - (p(prevCands, A) - p(prevCands, B))) / 2;
    }
    shiftTo = dlt >= 0 ? A : B;
    shiftBy = Math.abs(dlt);
    // a party new to the final two: the shift is theirs, taken from the side that held the seat
    if (!sameTcp && prev.tcp.length >= 2) {
      const fresh = [A, B].find((k) => !prev.tcp.some((t) => t.party === k));
      const other = fresh === A ? B : A;
      if (fresh) {
        const p = (list: TCand[] | undefined, k: string) => list?.find((c) => c.party === k)?.pct ?? 0;
        const gap = (p(cands, fresh) - p(cands, other) - (p(prevCands, fresh) - p(prevCands, other))) / 2;
        if (gap > 0) {
          shiftTo = fresh;
          shiftBy = gap;
        }
      }
    }
  }
  return {
    id,
    name: d?.name ?? id,
    area: areaOf(id),
    electorate: d?.electorate,
    status,
    pctIn,
    winner,
    prev: prevHolder ?? 'IND',
    flip: !!winner && status !== 'awaiting' && !!prevHolder && winner !== prevHolder,
    cands,
    tcp,
    lead: lead2(tcp, cands),
    tpp,
    tppSwing,
    shift,
    shiftTo,
    shiftBy,
    rounds,
    prevCands,
    prevTcp: prev?.tcp.map((t) => ({ party: t.party, pct: t.pct })),
    prevMargin,
    prevWinner: prev?.winner,
    member: live ? g.seats[id]?.memberId : prev?.winnerId,
    sigma,
    votesCounted,
    votesExpected,
    enrolment: d?.enrolment ?? r?.enrolment ?? 0,
  };
}

const byBloc = (g: GameState, v: Record<string, number>) => {
  const o: Record<string, number> = {};
  for (const [p, x] of Object.entries(v)) {
    const b = blocOf(p, g.parties);
    o[b] = (o[b] ?? 0) + x;
  }
  return o;
};

/** The count in progress on election night. */
export function liveData(g: GameState): TimesData | null {
  const night = g.night;
  if (!night) return null;
  const prevRec = lastFederal(g);
  const by = !!night.byElection;
  const ids = Object.keys(night.seats).filter((id) => !SEAT_BY_ID[id]?.list);
  const seats = ids.map((id) => seatFrom(g, id, undefined, prevRec?.seats[id], night.seats[id]));
  const t = tally(night);
  const won: Record<string, number> = { ...t.won };
  const ahead: Record<string, number> = {};
  for (const o of [t.won, t.likely, t.leading]) for (const [p, n] of Object.entries(o)) ahead[p] = (ahead[p] ?? 0) + n;
  const primary = nightPrimary(night);
  const pv = nightPrimaryVotes(night);
  let nz: TimesData['nz'];
  let house = ids.length;
  let majority = by ? Math.ceil(ids.length / 2) : MAJORITY;
  if (JUR.mmp && !by) {
    const p = nightPartyVote(night);
    const proj = p.counted > 20 ? allocate(p.vote, listElectorates(t.total)) : null; // no projection before a fifth of the vote is in
    // every seat: the parties' share-out, and electorates won by independents or parties outside it
    const seatsNz = proj ? Object.fromEntries(Object.entries(proj.total).filter(([, n]) => n > 0)) : {};
    nz = { partyVote: nzKeys(byBloc(g, p.vote)), seats: seatsNz, electorates: proj?.electorates ?? {}, list: proj?.list ?? {} };
    house = proj ? Object.values(seatsNz).reduce((a, b) => a + b, 0) : SEATS.length;
    majority = Math.floor(house / 2) + 1;
  }
  const basis = nz ? nz.partyVote : primary;
  const two = Object.keys(basis).length ? nationalTwoParty(basis) : { a: 'ALP', b: 'COAL', pct: 50, classic: true };
  // the classic two-party count is the seats' own, counted booth by booth (as the TV coverage shows it)
  if (two.classic && !JUR.mmp) {
    const t2 = nightTpp(g, night);
    if (t2 !== null && t2 !== undefined) two.pct = t2 > 1 ? t2 : t2 * 100;
  }
  return {
    live: true,
    by,
    jur: JUR.id,
    date: night.date,
    clock: night.clock,
    done: night.done || night.clock >= 1560,
    title: titleFor(JUR.id, by, ids.map((id) => SEAT_BY_ID[id]?.name ?? id)),
    label: `${new Date(night.date).getFullYear()} ${by ? 'by-election' : 'election'}`,
    seats,
    house,
    majority,
    won,
    ahead,
    primary,
    primaryPrev: (prevRec?.primary ?? {}) as Record<string, number>,
    votes: pv.votes,
    votesTotal: pv.total,
    counted: countedPct(night),
    two,
    twoPrev: prevRec ? (two.classic ? prevRec.tpp : twoPartyShare(prevRec.primary as Record<string, number>, two.a, two.b)) : undefined,
    prevYear: prevRec ? new Date(prevRec.date).getFullYear() : undefined,
    prevLabel: prevRec?.label,
    nz,
    calls: night.calls.map((c) => ({ ...c })),
  };
}

/** A finished election from the archive. */
export function recordData(g: GameState, rec: ElectionRecord): TimesData {
  const prevRec = prevGeneral(g, rec);
  const by = rec.kind === 'by-election';
  const ids = Object.keys(rec.seats).filter((id) => SEAT_BY_ID[id] && !SEAT_BY_ID[id].list);
  const seats = ids.map((id) => seatFrom(g, id, rec.seats[id], prevRec?.seats[id]));
  const won: Record<string, number> = {};
  for (const s of seats) if (s.winner) won[s.winner] = (won[s.winner] ?? 0) + 1;
  const votes: Record<string, number> = {};
  let votesTotal = 0;
  for (const id of ids)
    for (const c of rec.seats[id].candidates) {
      const b = blocOf(c.party, g.parties);
      votes[b] = (votes[b] ?? 0) + c.votes;
      votesTotal += c.votes;
    }
  const primary = by ? Object.fromEntries(Object.entries(votes).map(([k, v]) => [k, (v / (votesTotal || 1)) * 100])) : (rec.primary as Record<string, number>);
  let nz: TimesData['nz'];
  let house = by ? ids.length : Object.values(rec.partySeats).reduce((a, b) => a + b, 0) || ids.length;
  if (JUR.mmp && !by && rec.mmp) nz = { partyVote: nzKeys(rec.primary as Record<string, number>), seats: rec.partySeats, electorates: rec.mmp.electorates, list: rec.mmp.list };
  const two = nationalTwoParty(primary);
  if (!by && rec.partySeats) Object.assign(won, rec.partySeats);
  if (!by && !nz) house = ids.length;
  return {
    live: false,
    by,
    jur: JUR.id,
    date: rec.date,
    done: true,
    title: titleFor(JUR.id, by, ids.map((id) => SEAT_BY_ID[id]?.name ?? id)),
    label: rec.label,
    seats,
    house,
    majority: by ? Math.ceil(ids.length / 2) : JUR.mmp ? Math.floor(house / 2) + 1 : MAJORITY,
    won,
    ahead: { ...won },
    primary,
    primaryPrev: (prevRec?.primary ?? {}) as Record<string, number>,
    votes,
    votesTotal,
    counted: 100,
    two: two.classic ? { ...two, pct: rec.tpp } : two,
    twoPrev: prevRec ? (two.classic ? prevRec.tpp : twoPartyShare(prevRec.primary as Record<string, number>, two.a, two.b)) : undefined,
    prevYear: prevRec ? new Date(prevRec.date).getFullYear() : undefined,
    prevLabel: prevRec?.label,
    nz,
    calls: seats
      .filter((s) => s.flip)
      .map((s) => ({ seatId: s.id, party: s.winner!, gain: true, text: '' })),
    rec,
  };
}

// ---------------------------------------------------------------- the two sides
/** The two sides at the top of the page: Labor and the Coalition (or One Nation, if it has passed
 *  them), or New Zealand's left and right blocs. */
export function sides(g: GameState, d: TimesData) {
  const seatsBy = (src: Record<string, number>, pred: (p: string) => boolean) => Object.entries(src).filter(([p]) => pred(p)).reduce((a, [, n]) => a + n, 0);
  if (JUR.mmp && !d.by) {
    const B = mmpBlocs();
    const src = d.nz?.seats ?? d.won;
    return {
      a: { key: 'ALP', name: 'Left', short: 'Left', color: g.parties.ALP?.color ?? '#d8232a', won: seatsBy(src, (p) => B.left.includes(p)), ahead: seatsBy(src, (p) => B.left.includes(p)), parties: B.left },
      b: { key: 'LIB', name: 'Right', short: 'Right', color: g.parties.LIB?.color ?? '#1c4f9c', won: seatsBy(src, (p) => B.right.includes(p)), ahead: seatsBy(src, (p) => B.right.includes(p)), parties: B.right },
    };
  }
  const coalKey = Object.keys(g.parties).find((p) => isCoalition(p) && (d.ahead[p] ?? 0) > 0) ?? 'LIB';
  const coal = { key: coalKey, name: COAL_NAME[JUR.id], short: COAL_SHORT[JUR.id], color: g.parties[coalKey]?.color ?? '#1c4f9c', won: seatsBy(d.won, isCoalition), ahead: seatsBy(d.ahead, isCoalition), parties: Object.keys(g.parties).filter(isCoalition) };
  // a third party that has passed the Coalition takes its place on the right
  const third = Object.keys(d.ahead).filter((p) => p !== 'ALP' && !isCoalition(p) && p !== 'IND').sort((x, y) => (d.ahead[y] ?? 0) - (d.ahead[x] ?? 0))[0];
  const right = third && (d.ahead[third] ?? 0) > coal.ahead ? { key: third, name: g.parties[third]?.short ?? third, short: third, color: g.parties[third]?.color ?? '#888', won: d.won[third] ?? 0, ahead: d.ahead[third] ?? 0, parties: [third] } : coal;
  return {
    a: { key: 'ALP', name: g.parties.ALP?.short ?? 'Labor', short: 'ALP', color: g.parties.ALP?.color ?? '#d8232a', won: d.won.ALP ?? 0, ahead: d.ahead.ALP ?? 0, parties: ['ALP'] },
    b: right,
  };
}

// ---------------------------------------------------------------- forecasts
const erf = (x: number) => {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-x * x);
  return x >= 0 ? y : -y;
};
export const phi = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));

/** The chance the seat's leader holds on (or, before any votes, the sitting party). */
export function seatChance(s: TSeat) {
  if (s.status === 'called' || s.status === 'won') return 1;
  if (s.status === 'awaiting' || !s.winner) return phi((s.prevMargin ?? 2) / 5);
  const sd = Math.max(0.3, s.sigma ?? 3);
  return phi(s.lead / sd);
}
/** The chance each side wins a majority, and the chance of a hung parliament. */
export function majorityChance(d: TimesData, a: string[], b: string[]) {
  // MMP: the seats come from the party vote, so the chance is the bloc's projected seats against a majority
  if (d.nz && !d.by && Object.keys(d.nz.seats).length) {
    const sum = (ps: string[]) => ps.reduce((x, p) => x + (d.nz!.seats[p] ?? 0), 0);
    const sA = sum(a), sB = sum(b);
    const sd = 0.6 + 7 * (1 - d.counted / 100);
    const need = d.majority - 0.5;
    const pA = 1 - phi((need - sA) / sd);
    const pB = 1 - phi((need - sB) / sd);
    return { a: pA, b: pB, hung: Math.max(0, 1 - pA - pB), muA: sA, muB: sB };
  }
  let muA = 0, vA = 0, muB = 0, vB = 0;
  for (const s of d.seats) {
    const lead = s.winner ?? s.prev;
    const p = seatChance(s);
    const second = s.tcp[1]?.party ?? s.cands[1]?.party;
    const pa = a.includes(lead) ? p : second && a.includes(second) ? 1 - p : 0;
    const pb = b.includes(lead) ? p : second && b.includes(second) ? 1 - p : 0;
    muA += pa;
    vA += pa * (1 - pa);
    muB += pb;
    vB += pb * (1 - pb);
  }
  const need = d.majority - 0.5;
  const pA = 1 - phi((need - muA) / Math.sqrt(vA + 0.25));
  const pB = 1 - phi((need - muB) / Math.sqrt(vB + 0.25));
  return { a: pA, b: pB, hung: Math.max(0, 1 - pA - pB), muA, muB };
}

/** The lead after preferences in votes actually counted: each finalist's share of the counted vote,
 *  rounded as the count shows it, and the gap between them (100 to 97 is a lead of 3). */
export function tcpLeadVotes(s: { tcp: { pct: number }[]; votesCounted: number }) {
  if (s.tcp.length < 2 || !s.votesCounted) return undefined;
  const a = Math.round((s.tcp[0].pct / 100) * s.votesCounted);
  const b = Math.round((s.tcp[1].pct / 100) * s.votesCounted);
  return Math.abs(a - b);
}
