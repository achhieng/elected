// A Hare-Clark electorate at candidate level: each party's ticket, how its vote splits between its
// candidates (sitting members and leaders draw the most; Robson rotation spreads the rest), and the
// order in which the winners reach the quota. It is drawn from the party result, so the candidates it
// elects are always the members the count returned.
import { HERITAGE_NAMES } from '../data/heritageNames';
import { fullName } from './people';
import type { GameState, Person, SenateCandidate, SenateGroup, SenateStateResult } from './types';
import { SEATS, personalScore } from './model';
import { JUR } from './jur';

export interface HcCandidate {
  party: string;
  name: string;
  personId?: string;
  votes: number;
  pct: number;
  /** 1-based order of election, if elected */
  elected?: number;
  sitting?: boolean;
  /** share of a quota on first preferences */
  quotas: number;
  /** list PR: the candidate's place on the party's list, and their personal votes (none on a closed list) */
  listNo?: number;
  personal?: number;
}

export interface HcBallot {
  electorate: string;
  k: number;
  quota: number;
  formal: number;
  candidates: HcCandidate[];
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const pick = <T,>(xs: T[], h: number) => xs[h % xs.length];

/** A plausible name for a ticket's lower-placed candidate, the same every time for the same slot. */
function ticketName(key: string) {
  const h = hash(key);
  const pools = Object.entries(HERITAGE_NAMES);
  // mostly Anglo/Celtic, with the rest of the country mixed in
  const pool = h % 10 < 6 ? HERITAGE_NAMES['Anglo-Australian'] : pick(pools, h >>> 4)[1];
  const fem = (h >>> 8) % 2 === 0;
  return `${pick(fem ? pool.f : pool.m, h >>> 9)} ${pick(pool.last, h >>> 13)}`;
}

/** How many candidates a party runs in a k-member electorate. */
function ticketSize(party: string, k: number, pct: number) {
  if (party === 'IND') return Math.max(1, Math.min(4, Math.round(pct / 4)));
  if (['ALP', 'LIB', 'GRN', 'LNP', 'CLP'].includes(party)) return k;
  return pct > 6 ? Math.min(k, 3) : 2;
}

/**
 * Build the ticket and the first-preference split for one electorate.
 * prim: party -> votes (or percentages); winners: place id -> { party, personId }.
 */
export function hcBallot(
  g: Pick<GameState, 'people' | 'seats' | 'leaders'>,
  electorate: string,
  prim: Record<string, number>,
  winners: Record<string, { party?: string; personId?: string }>,
  formal: number,
  seed: string,
): HcBallot {
  const places = SEATS.filter((d) => d.electorate === electorate);
  const k = places.length;
  const total = Object.values(prim).reduce((a, b) => a + Math.max(0, b), 0) || 1;
  const quota = Math.floor(formal / (k + 1)) + 1;
  const cands: HcCandidate[] = [];
  for (const [party, raw] of Object.entries(prim).sort((a, b) => b[1] - a[1])) {
    if (raw <= 0) continue;
    const pct = (raw / total) * 100;
    const votes = Math.round((raw / total) * formal);
    // the ticket: elected members first, then the party's other people in this electorate, then the rest
    const people: Person[] = [];
    const add = (id?: string) => {
      const p = id ? g.people[id] : undefined;
      if (p && !people.includes(p) && (p.party === party || party === 'IND')) people.push(p);
    };
    for (const pl of places) if (winners[pl.id]?.party === party) add(winners[pl.id]?.personId);
    for (const pl of places) add(g.seats[pl.id]?.candidates[party]);
    for (const pl of places) if (g.seats[pl.id]?.holder === party) add(g.seats[pl.id]?.memberId);
    if (JUR.listPR) {
      // a party list: every candidate the party nominated here, the elected first, then in the order
      // the personal votes (open lists) or the list (closed lists) put them
      const L = JUR.listPR;
      const wonIds = new Set(Object.values(winners).filter((w) => w.party === party && w.personId).map((w) => w.personId));
      const place = (p: Person) => places.find((pl) => g.seats[pl.id]?.candidates[party] === p.id)?.id;
      // down the list in list order: number one, number two, number three …
      const order = (p: Person) => -(p.listRank ?? 99) + (place(p) ? 0 : -0.5);
      void L.open;
      people.sort((a, b) => Number(wonIds.has(b.id)) - Number(wonIds.has(a.id)) || order(b) - order(a));
      const leaders = new Set(Object.values(g.leaders ?? {}));
      // personal votes fall away down the list: the head of the list takes a quarter to a half of them,
      // number two about half of that, and the last names a few hundred. A party leader, a minister or
      // a well-known sitting member draws more than their place alone would.
      const steep = L.open ? 1.05 : 1.15;
      const ws = people.map((p, i) => {
        const h = hash(`${seed}|${electorate}|${party}|${p.id}`);
        const noise = 0.82 + ((h % 1000) / 1000) * 0.4;
        const sits = places.some((pl) => g.seats[pl.id]?.memberId === p.id);
        const profile = (leaders.has(p.id) ? 1.9 : 1) * (p.portfolio ? 1.25 : 1) * (sits ? 1.2 : 1) * Math.exp(((p.quality ?? 5) - 5) * 0.06);
        return (profile * noise) / Math.pow(i + 1, steep);
      });
      // nobody who missed out polls above a candidate of the same party who got in
      const nWon = people.filter((p) => wonIds.has(p.id)).length;
      const floor = nWon ? Math.min(...ws.slice(0, nWon)) : Infinity;
      for (let i = nWon; i < ws.length; i++) ws[i] = Math.min(ws[i], floor * 0.94);
      // even a Prime Minister at the head of a list does not take more than half of it
      const rest = ws.slice(1).reduce((a, b) => a + b, 0);
      if (ws.length > 2 && ws[0] > rest) ws[0] = rest;
      const tw = ws.reduce((a, b) => a + b, 0) || 1;
      const share = L.personal ?? (L.open ? 0.5 : 0);
      people.forEach((p, i) => {
        const v = Math.round((votes * ws[i]) / tw);
        cands.push({ party, name: fullName(p), personId: p.id, votes: v, pct: (pct * ws[i]) / tw, quotas: v / quota, sitting: places.some((pl) => g.seats[pl.id]?.memberId === p.id), listNo: Math.round(p.listRank ?? i + 1), personal: Math.round(v * share) });
      });
      if (people.length) continue;
    }
    const n = Math.max(ticketSize(party, k, pct), Object.values(winners).filter((w) => w.party === party).length, Math.min(k, people.length));
    const won = new Set(Object.values(winners).filter((w) => w.party === party && w.personId).map((w) => w.personId));
    const wonN = Object.values(winners).filter((w) => w.party === party).length;
    // weights: each candidate's personal pull, the same measure the campaign polls use (sitting
    // members, leaders and a candidate who has worked the electorate draw the most); the ticket's
    // unnamed lower places share what is left
    const ticket = Array.from({ length: n }, (_, i) => {
      const p = people[i];
      const h = hash(`${seed}|${electorate}|${party}|${i}`);
      const elected = p ? won.has(p.id) : i < wonN && people.filter((x) => won.has(x.id)).length <= i;
      const seatId = p ? places.find((pl) => g.seats[pl.id]?.candidates[party] === p.id)?.id : undefined;
      const score = p ? (seatId ? personalScore(g, seatId, party) : (p.quality ?? 4) + (places.some((pl) => g.seats[pl.id]?.memberId === p.id) ? 2 : 0)) : 1.2 + ((h % 100) / 100) * 2.2 + (elected ? 2 : 0);
      const w = Math.exp(score * 0.32);
      return { p, w, elected, name: p ? fullName(p) : ticketName(`${seed}|${electorate}|${party}|${i}`) };
    });
    // the party's first preferences, split by those weights (unelected candidates always trail the elected)
    const tw = ticket.reduce((a, t) => a + t.w, 0);
    for (const t of ticket) {
      const v = Math.round((votes * t.w) / tw);
      cands.push({ party, name: t.name, personId: t.p?.id, votes: v, pct: (pct * t.w) / tw, quotas: v / quota, sitting: !!t.p && places.some((pl) => g.seats[pl.id]?.memberId === t.p!.id) });
    }
  }
  // the winners, in the order they would reach the quota: full quotas first, then by votes
  const elected = cands
    .filter((c) => (c.personId && Object.values(winners).some((w) => w.personId === c.personId)) || false)
    .sort((a, b) => b.votes - a.votes);
  // places won with no named person (a party's spare place): its leading unnamed candidate
  for (const party of new Set(Object.values(winners).map((w) => w.party).filter((x): x is string => !!x))) {
    const need = Object.values(winners).filter((w) => w.party === party).length - elected.filter((c) => c.party === party).length;
    if (need > 0)
      elected.push(
        ...cands
          .filter((c) => c.party === party && !elected.includes(c))
          .sort((a, b) => b.votes - a.votes)
          .slice(0, need),
      );
  }
  elected.sort((a, b) => b.votes - a.votes).forEach((c, i) => (c.elected = i + 1));
  return { electorate, k, quota, formal, candidates: cands };
}

/**
 * The full count for a Hare-Clark electorate, in the same shape as a Senate state's: groups (one per
 * party), the quota, and the count round by round, electing exactly the members the party count
 * returned. Surpluses and the votes of excluded parties pass on by the parties' preference flows.
 */
export function hcCount(
  g: Pick<GameState, 'people' | 'seats' | 'leaders' | 'parties'>,
  ballot: HcBallot,
  target: Record<string, number>,
  flow: (from: string, to: string) => number,
): SenateStateResult {
  const { k, formal } = ballot;
  const Q = ballot.quota;
  const names: Record<string, { first: string; last: string; party: string }> = {};
  const parties = [...new Set(ballot.candidates.map((c) => c.party))];
  // candidate ids: characters keep theirs; other ticket names get a stable stand-in
  const ticket: Record<string, { id: string; c: HcCandidate }[]> = {};
  for (const p of parties) {
    ticket[p] = ballot.candidates
      .filter((c) => c.party === p)
      .sort((a, b) => (a.elected ?? 99) - (b.elected ?? 99) || b.votes - a.votes)
      .map((c, i) => {
        const id = c.personId ?? `hc:${ballot.electorate}:${p}:${i}`;
        if (!c.personId) {
          const [first, ...rest] = c.name.split(' ');
          names[id] = { first, last: rest.join(' ') || first, party: p };
        }
        return { id, c };
      });
  }
  const tot: Record<string, number> = {};
  for (const p of parties) tot[p] = ticket[p].reduce((a, t) => a + t.c.votes, 0);
  const first = { ...tot };
  const held: Record<string, number> = Object.fromEntries(parties.map((p) => [p, 0]));
  const out = new Set<string>();
  const rounds: NonNullable<SenateStateResult['rounds']> = [{ g: { ...tot }, note: 'First preferences', exhausted: 0 }];
  const elected: SenateStateResult['elected'] = [];
  const roundOf: Record<string, number> = {};
  let exhausted = 0;
  const avail = (p: string) => tot[p] - held[p] * Q;
  const pass = (from: string, amount: number) => {
    // votes go to parties still in the count that have not already filled their places
    const live = parties.filter((p) => p !== from && !out.has(p) && !((target[p] ?? 0) > 0 && held[p] >= (target[p] ?? 0)));
    const w = live.map((p) => Math.max(0.0001, flow(from, p)));
    const tw = w.reduce((a, b) => a + b, 0) || 1;
    const lost = amount * 0.04;
    exhausted += lost;
    live.forEach((p, i) => (tot[p] += ((amount - lost) * w[i]) / tw));
    tot[from] -= amount;
  };
  const nameOf = (id: string) => (g.people[id] ? fullName(g.people[id]) : `${names[id]?.first ?? ''} ${names[id]?.last ?? ''}`.trim());
  for (let guard = 0; elected.length < k && guard < 80; guard++) {
    const needers = parties.filter((p) => held[p] < (target[p] ?? 0));
    if (!needers.length) break;
    // a candidate with a quota of their own on first preferences is elected first; then the party
    // closest to (or furthest over) a quota fills its next place
    const own = (p: string) => (held[p] === 0 && (ticket[p][0]?.c.votes ?? 0) >= Q ? 1e9 + ticket[p][0].c.votes : avail(p));
    const ready = needers.filter((p) => avail(p) >= Q - 0.5).sort((a, b) => own(b) - own(a))[0];
    const others = parties.filter((p) => !out.has(p) && !needers.includes(p) && avail(p) > 0.5).sort((a, b) => avail(a) - avail(b));
    if (ready || !others.length) {
      // elect the next candidate on the ticket (with no-one left to exclude, the strongest remaining takes the place)
      const p = ready ?? needers.sort((a, b) => avail(b) - avail(a))[0];
      const t = ticket[p][held[p]];
      held[p]++;
      elected.push({ party: p, seatNo: elected.length + 1, personId: t.id });
      roundOf[t.id] = rounds.length;
      let note = `${nameOf(t.id)} elected${ready ? ' with a quota' : ', the last place'}`;
      if (held[p] >= (target[p] ?? 0) && avail(p) > 0.5) {
        const sur = avail(p);
        pass(p, sur);
        note += `; surplus of ${Math.round(sur).toLocaleString()} distributed`;
      }
      rounds.push({ g: { ...tot }, note, elected: t.id, exhausted });
      continue;
    }
    const low = others[0];
    const t = ticket[low][held[low]] ?? ticket[low][0];
    out.add(low);
    roundOf[t.id] = rounds.length;
    pass(low, avail(low));
    rounds.push({ g: { ...tot }, note: `${g.parties[low]?.short ?? low} excluded; its votes are distributed`, excluded: t.id, exhausted });
  }
  const groups: SenateGroup[] = parties
    .map((p) => ({
      key: p,
      party: p,
      name: p === 'IND' ? 'Independents' : g.parties[p]?.name ?? p,
      votes: first[p],
      pct: (first[p] / Math.max(1, formal)) * 100,
      quotas: first[p] / Q,
      candidates: ticket[p].map((t): SenateCandidate => {
        const e = elected.find((x) => x.personId === t.id);
        return { personId: t.id, party: p, status: e ? (t.c.sitting ? 'reelected' : 'elected') : 'notElected', incumbent: t.c.sitting, votes: t.c.votes, seatNo: e?.seatNo, round: roundOf[t.id], listNo: t.c.listNo, personal: t.c.personal };
      }),
    }))
    .sort((a, b) => b.votes - a.votes);
  return { elected, quota: Q, log: rounds.map((r) => r.note), formal, groups, rounds, exhausted, names };
}
