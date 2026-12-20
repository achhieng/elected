// The Senate as people: 76 senators (12 per state, 2 per territory), half of each state's
// senators up at each election, party tickets ranked by preselection, and a single
// transferable vote count that elects named candidates in ticket order.
import { nominateUpper } from './primaries';
import { isCoalition, MINOR_PARTIES } from '../data/parties';
import { SEATS, STATES, flowFor, modelPrimaries, normalise } from './model';
import { runCandidateStv, type StvBallot, type StvCand } from './stv';
import { addHistory, fullName, generatePerson } from './people';
import { msg, news, log, player } from './helpers';
import { Rng, seedFrom } from './rng';
import type { GameState, Person, SenateGroup, SenateResult, SenateStateResult } from './types';
import { JUR } from './jur';

/** Members of the whole upper house (76 senators, or 42 members of the NSW Legislative Council). */
export const upperTotal = () => JUR.upperTotal;
export const isTerritory = (st: string) => !JUR.state && (st === 'ACT' || st === 'NT');
/** A Legislative Council elected by the whole state (New South Wales, Western Australia, South Australia). */
const statewide = () => JUR.state && !JUR.upperRegions && JUR.upperTotal > 0;
/** Every seat is filled at each election (the territories, Victoria's Council regions, and WA's Council since 2025). */
export const allUp = (st: string) => JUR.upperRegions || isTerritory(st) || (statewide() && JUR.upperVacancies >= JUR.upperTotal);
/** Seats in a state's whole delegation (the whole Council in a state, elected statewide). */
export const delegation = (st: string) => (statewide() ? JUR.upperTotal : JUR.upperRegions ? 5 : isTerritory(st) ? 2 : 12);
/** Seats filled at a normal (half-Senate, or periodic Council) election. */
export const vacancies = (st: string) => (statewide() ? JUR.upperVacancies : JUR.upperRegions ? 5 : isTerritory(st) ? 2 : 6);

export function senatorsOf(s: GameState, st?: string): Person[] {
  return Object.values(s.people).filter((p) => p.senate && p.alive && !p.retired && (!st || p.senate.state === st));
}

/** The joint Coalition ticket runs under the Liberal (LNP in Queensland, CLP in the NT) banner. */
export function coalitionParty(st: string) {
  return st === 'QLD' ? 'LNP' : st === 'NT' ? 'CLP' : 'LIB';
}
export const groupOfParty = (party: string) => (isCoalition(party) ? 'COAL' : party);

/** Recount the party composition from the senators themselves. */
export function syncSenate(s: GameState) {
  if (JUR.unicameral && JUR.noTpp) return;
  const out: Record<string, Record<string, number>> = {};
  for (const st of STATES) out[st] = {};
  for (const p of senatorsOf(s)) {
    const st = p.senate!.state;
    out[st][p.party] = (out[st][p.party] ?? 0) + 1;
  }
  s.senate = out;
}

/** The half of a state's senators who were elected most recently (they continue past the next election). */
function continuingHalf(comp: Record<string, number>, seats: number) {
  const quotas = Object.entries(comp).map(([p, n]) => ({ p, q: n / 2 }));
  const res: Record<string, number> = {};
  let used = 0;
  for (const { p, q } of quotas) {
    res[p] = Math.floor(q);
    used += res[p];
  }
  quotas.sort((a, b) => (b.q % 1) - (a.q % 1) || (comp[b.p] ?? 0) - (comp[a.p] ?? 0));
  for (const { p, q } of quotas) {
    if (used >= seats) break;
    if (q % 1 > 0) {
      res[p] = (res[p] ?? 0) + 1;
      used++;
    }
  }
  return res;
}

/** Older saves and new games: create the senators behind the party counts. */
export function ensureSenators(s: GameState, rng: Rng) {
  // one house and no upper chamber to keep (Canada, the Nordic countries, Cambodia)
  if (JUR.unicameral && JUR.noTpp) return;
  if (Object.values(s.people).some((p) => p.senate)) return;
  const stored = s.flags.senateContinuing ? (JSON.parse(String(s.flags.senateContinuing)) as Record<string, Record<string, number>>) : undefined;
  const year = new Date(s.date).getFullYear();
  for (const st of STATES) {
    const comp = s.senate[st] ?? {};
    const cont = allUp(st) ? {} : stored?.[st] ?? continuingHalf(comp, 6);
    for (const [party, n] of Object.entries(comp)) {
      for (let i = 0; i < n; i++) {
        const p = generatePerson(s, rng, { party, kind: 'politician', state: st, year, minAge: 34, maxAge: 66 });
        const continuing = i < (cont[party] ?? 0);
        p.senate = { state: st, cls: continuing ? 'continuing' : 'next', since: continuing ? JUR.upperSince[0] : JUR.upperSince[1] };
        p.firstElected = +p.senate.since!.slice(0, 4);
        p.history = p.history.filter((h) => !/Preselected/.test(h.text));
        addHistory(p, p.senate.since!, JUR.state ? `Elected to the Legislative Council${JUR.upperRegions ? ` for ${STATE_NAME[st]} Region` : ''}` : `Elected as a Senator for ${STATE_NAME[st]}`);
      }
    }
  }
  delete s.flags.senateContinuing;
  syncSenate(s);
}

const STATE_NAME: Record<string, string> = {
  NMR: 'Northern Metropolitan', NEMR: 'North-Eastern Metropolitan', SMR: 'Southern Metropolitan', SEMR: 'South-Eastern Metropolitan', WMR: 'Western Metropolitan', EVR: 'Eastern Victoria', NVR: 'Northern Victoria', WVR: 'Western Victoria', NSW: 'New South Wales', VIC: 'Victoria', QLD: 'Queensland', WA: 'Western Australia', SA: 'South Australia', TAS: 'Tasmania', ACT: 'the Australian Capital Territory', NT: 'the Northern Territory' };
export const senateStateName = (st: string) => STATE_NAME[st] ?? st;

/** Weekly: casual vacancies (a senator retires or dies mid-term) are filled by their party. */
export function senateWeekly(s: GameState, rng: Rng) {
  // one house and no upper chamber to keep (Canada, the Nordic countries, Cambodia)
  if (JUR.unicameral && JUR.noTpp) return;
  const before = s.senate;
  syncSenate(s);
  const year = new Date(s.date).getFullYear();
  for (const st of STATES) {
    const had = before[st] ?? {};
    const now = s.senate[st];
    for (const [party, n] of Object.entries(had)) {
      for (let i = now[party] ?? 0; i < n; i++) {
        if (!s.parties[party] || s.parties[party].defunct) continue;
        const p = generatePerson(s, rng, { party, kind: 'politician', state: st, year, minAge: 32, maxAge: 60 });
        // a casual vacancy is filled for the rest of the term: take the class with a missing member
        const cls = senatorsOf(s, st).filter((x) => x.senate!.cls === 'continuing').length < vacancies(st) && !allUp(st) ? 'continuing' : 'next';
        p.senate = { state: st, cls, since: s.date };
        addHistory(p, s.date, JUR.state ? 'Appointed to the Legislative Council to fill a casual vacancy' : `Appointed a Senator for ${STATE_NAME[st]} to fill a casual vacancy`);
        news(s, { outlet: 'The National Ledger', headline: JUR.state ? `${fullName(p)} fills ${s.parties[party].short} Legislative Council vacancy` : `${fullName(p)} fills ${s.parties[party].short} Senate vacancy in ${st}`, tone: 'neutral', about: [p.id] });
      }
    }
  }
  syncSenate(s);
}

// ---------------------------------------------------------------- tickets
interface TicketGroup {
  key: string;
  party: string;
  size: number;
}

/** House primary votes in a state, by party (the night's count when there is one). */
export function statePrimaries(s: GameState, st: string, night = true) {
  const agg: Record<string, number> = {};
  let formal = 0;
  for (const d of SEATS.filter((x) => x.state === st)) {
    const ns = night ? s.night?.seats[d.id] : undefined;
    const prim = ns && ns.countedTotal > 0 ? normalise(ns.counted) : modelPrimaries(s, d.id);
    const f = ns?.formalTotal ?? d.enrolment * 0.85;
    const w = ns && ns.countedTotal > 0 ? ns.countedTotal : f;
    formal += w;
    for (const [p, v] of Object.entries(prim)) agg[p] = (agg[p] ?? 0) + (v / 100) * w;
  }
  const share: Record<string, number> = {};
  for (const [p, v] of Object.entries(agg)) share[p] = v / (formal || 1);
  return { share, formal: SEATS.filter((x) => x.state === st).reduce((a, d) => a + (s.night?.seats[d.id]?.formalTotal ?? d.enrolment * 0.85), 0) };
}

/** Who runs a Senate ticket in a state, and how many candidates. */
export function ticketGroups(s: GameState, st: string): TicketGroup[] {
  const terr = isTerritory(st) || JUR.upperRegions;
  const nsw = JUR.nsw;
  const big = statewide();
  const vac = vacancies(st);
  const out: TicketGroup[] = [
    { key: 'ALP', party: 'ALP', size: nsw ? 12 : big ? Math.min(vac, Math.ceil(vac * 0.55) + 1) : vac },
    { key: 'COAL', party: coalitionParty(st), size: nsw ? 12 : big ? Math.min(vac, Math.ceil(vac * 0.5) + 1) : vac },
    { key: 'GRN', party: 'GRN', size: nsw ? 5 : big ? Math.ceil(vac / 5) + 1 : JUR.upperRegions ? 2 : terr ? 2 : 3 },
  ];
  if (s.parties.ONP && !s.parties.ONP.defunct) out.push({ key: 'ONP', party: 'ONP', size: nsw ? 3 : big ? Math.ceil(vac / 6) + 1 : 2 });
  const { share } = statePrimaries(s, st, false);
  const minors = Object.keys(s.parties)
    .filter((p) => (MINOR_PARTIES.includes(p) || (!['ALP', 'GRN', 'ONP', 'IND', 'OTH'].includes(p) && !isCoalition(p))) && !s.parties[p].defunct && (!s.parties[p].states || s.parties[p].states!.includes(st) || s.parties[p].national))
    .sort((a, b) => (share[b] ?? 0) - (share[a] ?? 0));
  const up = senatorsOf(s, st).filter((p) => p.senate!.cls === 'next');
  for (const p of minors.slice(0, nsw ? 7 : big ? Math.min(8, Math.ceil(vac / 4)) : JUR.upperRegions ? 5 : terr ? 1 : 3)) out.push({ key: p, party: p, size: 2 });
  // sitting senators from smaller groups recontest under their own banner
  for (const sen of up) {
    const k = groupOfParty(sen.party);
    if (!out.some((g) => g.key === k)) out.push({ key: k, party: sen.party, size: sen.party === 'IND' ? 1 : 2 });
  }
  // the player's own party, if they lead it or seek a Senate spot in it
  const me = player(s);
  const mk = groupOfParty(me.party);
  if (s.parties[me.party] && !out.some((g) => g.key === mk) && (me.senateRun === st || s.leaders[me.party] === me.id)) out.push({ key: mk, party: me.party, size: 2 });
  if (!out.some((g) => g.key === 'IND') && (st === 'ACT' || st === 'TAS')) out.push({ key: 'IND', party: 'IND', size: 1 });
  return out;
}

/** The party each place on the joint Coalition ticket belongs to. */
function coalitionSlotParty(st: string, i: number) {
  if (JUR.nsw) return i % 3 === 2 ? 'NAT' : 'LIB';
  // Western Australia: the Liberals' ticket with a Nationals candidate in every sixth place
  if (JUR.id === 'wa') return i % 6 === 5 ? 'NAT' : 'LIB';
  if (JUR.id === 'sa') return 'LIB';
  // Victoria: the Nationals lead the joint ticket in the two country regions they contest
  if (JUR.vic) return (st === 'EVR' || st === 'NVR') && i === 1 ? 'NAT' : 'LIB';
  if (st === 'QLD') return i % 2 === 1 ? 'NAT' : 'LIB';
  if (st === 'NSW' || st === 'VIC') return i === 2 ? 'NAT' : 'LIB';
  if (st === 'NT') return 'CLP';
  return 'LIB';
}

/** Build any missing tickets: sitting senators whose terms are up first, then new candidates. */
export function ensureTickets(s: GameState, rng: Rng) {
  // a single-chamber parliament (New Zealand, Queensland, the territories) has no upper-house tickets
  if (JUR.unicameral) return;
  s.senateTickets = s.senateTickets ?? {};
  const year = new Date(s.date).getFullYear();
  for (const st of STATES) {
    const t = (s.senateTickets[st] = s.senateTickets[st] ?? {});
    for (const grp of ticketGroups(s, st)) {
      if (t[grp.key]?.length) continue;
      const up = senatorsOf(s, st)
        .filter((p) => p.senate!.cls === 'next' && groupOfParty(p.party) === grp.key && !p.retiringAtElection)
        .sort((a, b) => b.quality - a.quality);
      const ticket: string[] = [];
      for (let i = 0; i < grp.size; i++) {
        const want = grp.key === 'COAL' ? coalitionSlotParty(st, i) : grp.party;
        const inc = up.find((p) => !ticket.includes(p.id) && (grp.key !== 'COAL' || p.party === want)) ?? (i >= 2 ? up.find((p) => !ticket.includes(p.id)) : undefined);
        if (inc && !inc.isPlayer) {
          ticket.push(inc.id);
          inc.senateRun = st;
          continue;
        }
        const party = grp.key === 'COAL' ? want : grp.party;
        if (!s.parties[party]) continue;
        const c = generatePerson(s, rng, { party, kind: 'candidate', state: st, year, minAge: 30, maxAge: 60 });
        c.senateRun = st;
        addHistory(c, s.date, JUR.state ? `Preselected at number ${i + 1} on the ${s.parties[party]?.short ?? party} Legislative Council ticket${JUR.upperRegions ? ` for ${STATE_NAME[st]} Region` : ''}` : `Preselected at number ${i + 1} on the ${s.parties[party]?.short ?? party} Senate ticket for ${STATE_NAME[st]}`);
        ticket.push(c.id);
      }
      t[grp.key] = ticket;
    }
  }
}

/** Put someone on a ticket at a given place (1-based), moving the others down. */
export function placeOnTicket(s: GameState, st: string, key: string, personId: string, rank: number) {
  s.senateTickets = s.senateTickets ?? {};
  const t = (s.senateTickets[st] = s.senateTickets[st] ?? {});
  const list = (t[key] ?? []).filter((id) => id !== personId);
  list.splice(Math.max(0, Math.min(list.length, rank - 1)), 0, personId);
  t[key] = list;
  const p = s.people[personId];
  if (p) p.senateRun = st;
}

// ---------------------------------------------------------------- the count
const GROUP_NAME = (s: GameState, key: string, st: string) =>
  key === 'COAL' ? (st === 'QLD' ? 'Liberal/National Coalition (LNP)' : st === 'NT' ? 'Coalition (Country Liberal Party)' : 'Liberal/National Coalition') : key === 'IND' ? 'Independent' : key === 'OTH' ? 'Other Groups' : s.parties[key]?.name ?? key;

/** Each group's above-the-line vote in a state, derived from the House vote there. */
function groupVotes(s: GameState, st: string, groups: TicketGroup[], seed: string) {
  const { share, formal } = statePrimaries(s, st);
  const rng = new Rng(seedFrom(seed + st));
  const coal = Object.entries(share).filter(([p]) => isCoalition(p)).reduce((a, [, v]) => a + v, 0);
  const indKeep = st === 'ACT' ? 0.95 : st === 'TAS' ? 0.6 : 0.12;
  const raw = groups.map((g) => {
    let v = 0;
    if (g.key === 'ALP') v = (share.ALP ?? 0) * 0.93;
    else if (g.key === 'COAL') v = coal * 0.94;
    else if (g.key === 'GRN') v = (share.GRN ?? 0) * 1.04;
    else if (g.key === 'ONP') v = (share.ONP ?? 0) * 1.3 + rng.normal(0, 0.004);
    else if (g.key === 'IND') v = (share.IND ?? 0) * indKeep * (st === 'ACT' ? 1.6 : 1);
    else if (g.key === 'OTH') v = (share.OTH ?? 0) * 0.9 + 0.012 + rng.normal(0, 0.003);
    else v = (share[g.key] ?? 0) * 1.5 + 0.006 + rng.normal(0, 0.003);
    return Math.max(0.0005, v);
  });
  const tot = raw.reduce((a, b) => a + b, 0);
  return { votes: raw.map((v) => Math.round((v / tot) * formal)), formal: Math.round(formal) };
}

/**
 * Count the half-Senate election in every state (pure: nothing changes). On election night
 * this runs on the votes counted so far.
 */
export function computeSenate(s: GameState, seed = s.night?.date ?? s.electionDate): Record<string, SenateStateResult> {
  const flow = flowFor(s);
  const out: Record<string, SenateStateResult> = {};
  const tickets = s.senateTickets ?? {};
  for (const st of STATES) {
    const groups = ticketGroups(s, st).filter((g) => tickets[st]?.[g.key]?.length);
    const { votes, formal } = groupVotes(s, st, groups, seed);
    const rng = new Rng(seedFrom(seed + st + 'stv'));
    const partyOf = (key: string) => (key === 'COAL' ? coalitionParty(st) : groups.find((g) => g.key === key)?.party ?? key);
    const cands: StvCand[] = groups.flatMap((g) => tickets[st][g.key].map((pid) => ({ id: pid, group: g.key })));
    const ballots = senateBallots(groups.map((g, i) => ({ key: g.key, party: partyOf(g.key), votes: votes[i], cands: tickets[st][g.key] })), flow, rng, JUR.nsw ? 0.78 : statewide() ? 0.5 : 0);
    const name = (id: string) => {
      const p = s.people[id];
      return p ? `${fullName(p)} (${s.parties[p.party]?.short ?? p.party})` : id;
    };
    const r = runCandidateStv(cands, ballots.papers, vacancies(st), name);
    const groupOf = new Map(cands.map((c) => [c.id, c.group]));
    const elected = r.elected.map((e) => ({ party: s.people[e.id]?.party ?? partyOf(groupOf.get(e.id) ?? ''), seatNo: e.seatNo, personId: e.id }));
    const electedAt = new Map(r.elected.map((e) => [e.id, e]));
    const excludedAt = new Map<string, number>();
    r.rounds.forEach((rd, i) => rd.excluded && excludedAt.set(rd.excluded, i + 1));
    const res: SenateGroup[] = groups.map((g, i) => ({
      key: g.key,
      party: partyOf(g.key),
      name: GROUP_NAME(s, g.key, st),
      votes: votes[i],
      pct: (votes[i] / (formal || 1)) * 100,
      quotas: votes[i] / r.quota,
      candidates: tickets[st][g.key].map((pid) => {
        const p = s.people[pid];
        const inc = !!p?.senate && p.senate.state === st;
        const e = electedAt.get(pid);
        return {
          personId: pid,
          party: p?.party ?? g.party,
          incumbent: inc,
          status: e ? (inc ? 'reelected' : 'elected') : inc ? 'defeated' : 'notElected',
          votes: Math.round(ballots.first[pid] ?? 0),
          seatNo: e?.seatNo,
          round: e?.round ?? excludedAt.get(pid),
        };
      }),
    }));
    res.sort((a, b) => b.votes - a.votes);
    const rounds = r.rounds.map((rd) => {
      const gsum: Record<string, number> = {};
      for (const [id, v] of Object.entries(rd.c)) {
        const k = groupOf.get(id);
        if (k) gsum[k] = (gsum[k] ?? 0) + v;
      }
      return { g: gsum, note: rd.note, elected: rd.elected, excluded: rd.excluded, exhausted: rd.exhausted };
    });
    const continuingIds = allUp(st) ? [] : senatorsOf(s, st).filter((p) => p.senate!.cls === 'continuing').map((p) => p.id);
    out[st] = { elected, quota: r.quota, log: r.rounds.map((x) => x.note), formal, groups: res, continuingIds, rounds, exhausted: Math.round(r.exhausted) };
  }
  return out;
}

/**
 * The ballot papers for a state. Most voters number at least six boxes above the line: their own
 * group first, then groups they lean to (most follow their party's how-to-vote card; the rest
 * spread their numbers their own way). A minority vote below the line, often starting with a
 * candidate further down their party's ticket.
 */
export function senateBallots(groups: { key: string; party: string; votes: number; cands: string[] }[], flow: (a: string, b: string) => number, rng: Rng, onlyOwn = 0) {
  const papers: StvBallot[] = [];
  const first: Record<string, number> = {};
  const byKey = new Map(groups.map((g) => [g.key, g]));
  const order = (g: (typeof groups)[number], n: number, noise: number) =>
    groups
      .filter((o) => o.key !== g.key)
      .map((o) => ({ o, w: Math.max(0.0001, flow(g.party, o.party)) * Math.exp(rng.normal(0, noise)) }))
      .sort((a, b) => b.w - a.w)
      .slice(0, n)
      .map((x) => x.o.key);
  const expand = (keys: string[]) => keys.flatMap((k) => byKey.get(k)?.cands ?? []);
  for (const g of groups) {
    if (g.votes <= 0 || !g.cands.length) continue;
    const btl = g.key === 'IND' || g.key === 'OTH' ? 0.18 : g.cands.length <= 2 ? 0.08 : 0.05;
    const atl = g.votes * (1 - btl);
    // above the line: the how-to-vote card, then voters' own orderings (six boxes or more)
    // (in NSW most voters number one box above the line and their vote exhausts with that group)
    const streams: [number, string[]][] = [[0.45 * (1 - onlyOwn), order(g, 5, 0.05)]];
    if (onlyOwn) streams.push([onlyOwn, []]);
    for (let i = 0; i < 6; i++) streams.push([(0.55 * (1 - onlyOwn)) / 6, order(g, 5 + rng.int(0, 3) + (rng.chance(0.15) ? 6 : 0), 0.9)]);
    for (const [share, rest] of streams) papers.push({ prefs: [...g.cands, ...expand(rest)], w: atl * share });
    first[g.cands[0]] = (first[g.cands[0]] ?? 0) + atl;
    // below the line: a share start with someone other than the lead candidate
    const b = g.votes * btl;
    const lead = g.cands.length > 1 ? [0.55, ...g.cands.slice(1).map((_, i) => (0.45 * Math.pow(0.5, i)) / g.cands.slice(1).reduce((a, __, j) => a + Math.pow(0.5, j), 0))] : [1];
    g.cands.forEach((c, i) => {
      const w = b * lead[i];
      if (w <= 0) return;
      const own = [c, ...g.cands.filter((x) => x !== c)];
      papers.push({ prefs: [...own, ...expand(order(g, 4 + rng.int(0, 4), 0.7))], w });
      first[c] = (first[c] ?? 0) + w;
    });
  }
  return { papers, first };
}

/** Apply a counted half-Senate election: the elected take their seats and the defeated leave. */
export function applySenate(s: GameState, states: Record<string, SenateStateResult>): SenateResult {
  const me = player(s);
  const continuing: Record<string, Record<string, number>> = {};
  for (const st of STATES) {
    const r = states[st];
    const electedIds = new Set(r.elected.map((e) => e.personId).filter(Boolean) as string[]);
    const cont: Record<string, number> = {};
    for (const p of senatorsOf(s, st)) {
      if (p.senate!.cls === 'continuing' && !allUp(st)) {
        cont[p.party] = (cont[p.party] ?? 0) + 1;
        continue;
      }
      if (electedIds.has(p.id)) continue;
      // term over and not re-elected
      addHistory(p, s.date, p.retiringAtElection ? 'Retired from the Senate' : `Defeated as a Senator for ${STATE_NAME[st]}`);
      p.senate = undefined;
      p.senateRun = undefined;
      p.office = undefined;
      p.portfolio = undefined;
      if (p.isPlayer && !p.portfolio) s.player.role = 'member';
      if (p.isPlayer) msg(s, { from: s.chiefOfStaffId, title: 'You have lost your Senate seat', body: `Your term as a Senator for ${STATE_NAME[st]} ends on 30 June. The party will want to know whether you plan to fight on.`, kind: 'info', popup: true });
      else p.retired = true;
    }
    continuing[st] = cont;
    // the class that was continuing is now the one up next time
    for (const p of senatorsOf(s, st)) if (p.senate!.cls === 'continuing') p.senate!.cls = 'next';
    for (const e of r.elected) {
      const p = s.people[e.personId ?? ''];
      if (!p) continue;
      const again = !!p.senate;
      p.senate = { state: st, cls: allUp(st) ? 'next' : 'continuing', since: again ? p.senate!.since : s.date };
      p.kind = 'politician';
      p.senateRun = undefined;
      p.seatId = p.isPlayer ? p.seatId : undefined;
      p.firstElected = p.firstElected ?? new Date(s.date).getFullYear();
      addHistory(p, s.date, `${again ? 'Re-elected' : 'Elected'} as a Senator for ${STATE_NAME[st]}`);
      if (p.isPlayer) {
        if (p.seatId && s.seats[p.seatId]?.candidates[p.party] === p.id) delete s.seats[p.seatId].candidates[p.party];
        if (s.player.role === 'member' || s.player.role === 'candidate') s.player.role = 'backbencher';
        msg(s, { from: s.chiefOfStaffId, title: again ? 'Re-elected to the Senate' : 'You are a Senator', body: `You have been ${again ? 're-elected' : 'elected'} as a Senator for ${STATE_NAME[st]} (seat ${e.seatNo} of ${vacancies(st)} filled). Your six-year term begins on 1 July.`, kind: 'info', popup: true });
      }
    }
    // unsuccessful candidates drop off the ballot
    for (const g of r.groups ?? []) for (const c of g.candidates) if (c.status === 'notElected' && s.people[c.personId]) s.people[c.personId].senateRun = undefined;
  }
  syncSenate(s);
  s.senateTickets = {};
  const composition: Record<string, number> = {};
  for (const comp of Object.values(s.senate)) for (const [p, n] of Object.entries(comp)) composition[p] = (composition[p] ?? 0) + n;
  log(s, { kind: 'election', text: `Senate: ${Object.entries(composition).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${s.parties[p]?.short ?? p} ${n}`).join(', ')}` });
  void me;
  // the round-by-round count is for election night; the record keeps the result
  const kept = Object.fromEntries(Object.entries(states).map(([k, v]) => [k, { ...v, rounds: undefined }]));
  return { states: kept, composition, continuing };
}

/** Count and apply the half-Senate election at a federal election. */
export function runSenateElection(s: GameState, rng: Rng): SenateResult {
  ensureSenators(s, rng);
  ensureTickets(s, rng);
  return applySenate(s, computeSenate(s));
}

// ---------------------------------------------------------------- the player and the Senate
export const groupKeyOf = (party: string) => groupOfParty(party);

/** The state the player would stand for: where they sit, stand or live. */
export function playerSenateState(s: GameState) {
  const me = player(s);
  return me.senate?.state ?? me.senateRun ?? (me.seatId ? SEATS.find((d) => d.id === me.seatId)?.state : undefined) ?? 'NSW';
}

/** Why the player cannot seek a Senate place right now (null if they can). */
export function senatePreselBlocked(s: GameState): string | null {
  const me = player(s);
  if (!s.parties[me.party] || me.party === 'IND') return 'Independents stand as their own group: there is no ticket to win a place on';
  if (me.seatId && s.seats[me.seatId]?.memberId === me.id && !s.seats[me.seatId].vacant) return 'Members of the House must resign before seeking a Senate place';
  if (me.senate?.cls === 'continuing') return 'Your Senate term runs past the next election';
  return null;
}

/** Chance of winning a branch ballot for a ticket place (1 = top of the ticket). */
export function senatePreselChance(s: GameState, st: string, rank: number) {
  const me = player(s);
  const key = groupOfParty(me.party);
  const ticket = s.senateTickets?.[st]?.[key] ?? [];
  const holder = s.people[ticket[rank - 1] ?? ''];
  const st2 = s.player.stats;
  let c = 0.5 + ((s.player.factionInfluence ?? 10) - 15) / 90 + (st2.recognition - 20) / 220 + (st2.partyLoyalty - 50) / 220 + (s.player.skills.networking ?? 4) * 0.02;
  c += [-0.38, -0.24, -0.1, 0, 0.08, 0.14][Math.min(5, rank - 1)];
  if (holder && holder.senate && !holder.isPlayer) c -= 0.15;
  if (me.senate) c += 0.15;
  if (s.leaders[me.party] === me.id) c += 0.35;
  return Math.max(0.05, Math.min(0.95, c));
}

/** The ticket places for the player's party in a state, with who holds each now. */
export function ticketPlaces(s: GameState, st: string) {
  const me = player(s);
  const key = groupOfParty(me.party);
  const grp = ticketGroups(s, st).find((g) => g.key === key);
  const ticket = s.senateTickets?.[st]?.[key] ?? [];
  const size = Math.max(grp?.size ?? 2, ticket.length);
  return Array.from({ length: size }, (_, i) => ({ rank: i + 1, holder: s.people[ticket[i] ?? ''], chance: senatePreselChance(s, st, i + 1) }));
}

/** A branch ballot for a place on the Senate ticket. */
export function seekSenateSpot(s: GameState, rng: Rng, stIn: string | undefined, _rank: number): string {
  const me = player(s);
  const blocked = senatePreselBlocked(s);
  if (blocked) return blocked;
  const st = stIn ?? playerSenateState(s);
  // tickets are chosen by the members on pre-selection night
  return nominateUpper(s, rng, st, me.id);
}

/**
 * A state's upper-house race on current polling: each ticket's vote in quotas, the places it is on
 * track for (whole quotas first, then the largest remainders, as preferences usually settle it), and
 * where the player sits on their own ticket.
 */
export function senateOutlook(s: GameState, st: string) {
  const vac = vacancies(st);
  const Q = 100 / (vac + 1);
  const { share } = statePrimaries(s, st, false);
  const byGroup: Record<string, number> = {};
  for (const [p, v] of Object.entries(share)) byGroup[groupOfParty(p)] = (byGroup[groupOfParty(p)] ?? 0) + v * 100;
  const seats: Record<string, number> = {};
  let left = vac;
  for (const [k, v] of Object.entries(byGroup)) {
    const n = Math.min(left, Math.floor(v / Q));
    if (n > 0) seats[k] = n;
    left -= n;
  }
  const rem = Object.entries(byGroup).map(([k, v]) => [k, v / Q - (seats[k] ?? 0)] as [string, number]).filter(([k]) => k !== 'OTH').sort((a, b) => b[1] - a[1]);
  for (let i = 0; i < left && i < rem.length; i++) seats[rem[i][0]] = (seats[rem[i][0]] ?? 0) + 1;
  const me = player(s);
  const key = groupOfParty(me.party);
  const ticket = s.senateTickets?.[st]?.[key] ?? [];
  const rank = ticket.indexOf(me.id) + 1;
  const n = seats[key] ?? 0;
  const q = (byGroup[key] ?? 0) / Q;
  const status = !rank ? undefined : rank <= Math.floor(q) ? 'safe' : rank <= n ? 'likely' : rank === n + 1 && q - n > 0.4 ? 'contest' : 'outside';
  return { vac, Q, byGroup, seats, rank, status, q, key };
}
