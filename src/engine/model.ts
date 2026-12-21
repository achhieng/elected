import { CA_PROV_NAMES } from '../data/canada';
// Seat-level vote model: previous result + national swing + state swing +
// seat-specific effects (campaigning, candidates, incumbency, personal vote).
import { US_STATE_NAMES } from '../data/us';
import { applyPersonalVote } from './independents';
import type { JurId } from './jur';
import seatsJson from '../data/seats.json';
import { SEAT_LISTS, STATE_CODE } from '../data/allSeats';
import { fringeVote } from '../data/fringe';
import { plainView } from './plain';
import { listPRCount, listRankOf, setElectorateLookup } from './listpr';
import { ballotVote } from './ballot';
import { JUR, nswExhaust } from './jur';
import { blocOf, isCoalition, OWN_POLL, OWN_TPP, PRIMARY_2025, type PollBloc } from '../data/parties';
import { seatAffinity } from './newParty';
import { runIrv, makeFlow, type Cand, type FlowFn } from './preferential';
import type { GameState, SeatData, SeatState } from './types';
import type { Rng } from './rng';
import { newContestVote } from './realign';
import { blocShare, fillPlaces, partyVoteOf, placeOrder , listElectorates } from './mmp';

const FED_SEATS = seatsJson as unknown as SeatData[];
/** Victoria's Legislative Council regions, eleven Assembly districts each. */
export const VIC_REGION_IDS = ['NMR', 'NEMR', 'SMR', 'SEMR', 'WMR', 'EVR', 'NVR', 'WVR'];
/** The seats of the current lower house (swapped in place by setSeatsFor). */
export const SEATS: SeatData[] = [...FED_SEATS];

// ---- the AEC page used gives minor parties only as "other": split that share
// among the minor parties that actually ran, in seats where each made sense.
function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}
const MINOR_RULES: { id: string; nat: number; runs: (d: SeatData, r: number) => boolean; mult: (d: SeatData) => number }[] = [
  { id: 'TOP', nat: 1.91, runs: () => true, mult: (d) => (d.cls === 'inner' ? 0.6 : d.cls === 'outer' ? 1.2 : 1.15) * (d.state === 'QLD' ? 1.2 : 1) },
  { id: 'FF', nat: 1.77, runs: (d, r) => d.state !== 'TAS' && d.state !== 'NT' && r < (d.cls === 'inner' ? 0.45 : 0.8), mult: (d) => (d.cls === 'inner' ? 0.6 : 1.1) * (d.state === 'SA' ? 1.5 : 1) },
  { id: 'LCA', nat: 1.2, runs: (_, r) => r < 0.5, mult: (d) => (d.cls === 'rural' || d.cls === 'provincial' ? 1.3 : 0.85) },
  { id: 'LBT', nat: 0.54, runs: (_, r) => r < 0.3, mult: () => 1 },
  { id: 'PF', nat: 0.46, runs: (d, r) => (d.state === 'QLD' ? true : d.state === 'NSW' ? r < 0.3 : r < 0.08), mult: (d) => (d.state === 'QLD' ? 1.6 : 0.8) },
  { id: 'AJP', nat: 0.23, runs: (d, r) => (d.cls === 'inner' || d.cls === 'outer') && r < 0.3, mult: (d) => (d.cls === 'inner' ? 1.2 : 0.9) },
  { id: 'ACP', nat: 0.2, runs: (d) => d.state === 'WA', mult: () => 1 },
  { id: 'SFF', nat: 0.17, runs: (d, r) => ['NSW', 'WA', 'QLD', 'VIC'].includes(d.state) && (d.cls === 'rural' || d.cls === 'provincial') && r < 0.35, mult: (d) => (d.cls === 'rural' ? 1.3 : 1) },
  { id: 'SOC', nat: 0.45, runs: () => true, mult: (d) => (d.cls === 'inner' ? 1.8 : d.cls === 'outer' ? 1 : 0.6) * (d.state === 'VIC' ? 1.5 : 1) },
  { id: 'CIT', nat: 0.13, runs: (_, r) => r < 0.15, mult: () => 1 },
];
export const RUN_SHARE: Record<string, number> = {};
for (const rule of MINOR_RULES) RUN_SHARE[rule.id] = SEATS.filter((d) => rule.runs(d, hash(d.id + rule.id))).length / SEATS.length;
for (const d of SEATS) {
  const pr = d.primaries as Record<string, number>;
  let pool = pr.OTH ?? 0;
  // a tiny "independent" share without a real candidate joins the pool
  if ((pr.IND ?? 0) > 0 && pr.IND < 1.5 && d.holder !== 'IND') {
    pool += pr.IND;
    delete pr.IND;
  }
  if (pool <= 0) continue;
  const w: Record<string, number> = {};
  for (const rule of MINOR_RULES) {
    if (!rule.runs(d, hash(d.id + rule.id))) continue;
    w[rule.id] = (rule.nat / Math.max(0.05, RUN_SHARE[rule.id])) * rule.mult(d) * (0.75 + hash(d.id + rule.id + 'v') * 0.5);
  }
  const tw = Object.values(w).reduce((a, b) => a + b, 0);
  delete pr.OTH;
  for (const [id, x] of Object.entries(w)) pr[id] = Math.round(((pool * x) / tw) * 100) / 100;
  if (d.estimated.includes('OTH')) d.estimated.push(...Object.keys(w));
}
export const SEAT_BY_ID: Record<string, SeatData> = Object.fromEntries(SEATS.map((s) => [s.id, s]));
const CA_ORDER = ['BC', 'AB', 'SK', 'MB', 'ON', 'QC', 'NB', 'NS', 'PE', 'NL', 'YT', 'NT', 'NU'];
export const STATES = ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'];
const FED_ALL = [...FED_SEATS];
const FED_STATES = [...STATES];
export const STATE_NAMES: Record<string, string> = {
  NSW: 'New South Wales', VIC: 'Victoria', QLD: 'Queensland', WA: 'Western Australia', SA: 'South Australia', TAS: 'Tasmania', ACT: 'Australian Capital Territory', NT: 'Northern Territory',
  NI: 'North Island', SI: 'South Island', MAO: 'Māori Electorates', LIST: 'Party List',
  NMR: 'Northern Metropolitan', NEMR: 'North-Eastern Metropolitan', SMR: 'Southern Metropolitan', SEMR: 'South-Eastern Metropolitan', WMR: 'Western Metropolitan', EVR: 'Eastern Victoria', NVR: 'Northern Victoria', WVR: 'Western Victoria',
};
const AU_STATE_NAMES = { WA: 'Western Australia', SA: 'South Australia', NT: 'Northern Territory' };
export let MAJORITY = 76;

/** Swap the lower house between the House of Representatives and the NSW Legislative Assembly. */
export function setSeatsFor(id: JurId) {
  const list = id === 'federal' ? FED_ALL : SEAT_LISTS[id];
  SEATS.splice(0, SEATS.length, ...list);
  for (const k of Object.keys(SEAT_BY_ID)) delete SEAT_BY_ID[k];
  for (const d of list) SEAT_BY_ID[d.id] = d;
  if (id === 'nz') for (let i = 1; i <= 70; i++) SEAT_BY_ID[`list-${i}`] ??= listPlace(i);
  STATES.splice(0, STATES.length, ...(id === 'ca' ? CA_ORDER.filter((c) => list.some((d) => d.state === c)) : id === 'caprov' ? [...new Set(list.map((d) => d.state))] : id === 'nz' ? ['NI', 'SI', 'MAO'] : id === 'us' ? Object.keys(US_STATE_NAMES).filter((c) => c !== 'DC') : id === 'usst' ? [...new Set(list.map((d) => d.state))] : id === 'vic' ? VIC_REGION_IDS : id === 'federal' ? FED_STATES : [STATE_CODE[id]]));
  // the United States shares some two-letter codes with Australia (WA, SA? no: WA is Washington)
  Object.assign(STATE_NAMES, id === 'us' || id === 'usst' ? US_STATE_NAMES : id === 'ca' || id === 'caprov' ? CA_PROV_NAMES : AU_STATE_NAMES);
  MAJORITY = Math.floor(list.length / 2) + 1;
}

/** MMP: a list place (filled from a party list, not by an electorate). */
export const isListSeat = (id: string) => !!SEAT_BY_ID[id]?.list || id.startsWith('list-');
/** A list place's seat record (the list grows and shrinks with any overhang). */
export function listPlace(n: number, holder = 'OTH'): SeatData {
  return { id: `list-${n}`, name: 'List', state: 'LIST', cls: 'inner', region: 'Party List', area: 'Party List', enrolment: 0, holder, primaries: { [holder]: 100 }, tcp: [{ party: holder, pct: 100 }], tppAlp: 50, nonClassic: false, estimated: [], demo: { medianAge: 38, renters: 33, bornOverseas: 27, degree: 30, income: 100, mining: 0, agriculture: 0 }, list: true };
}
/** MMP: make the House the size a game's seats say it is (72 electorates plus its list places). */
export function syncListPlaces(state: Pick<GameState, 'seats'>) {
  const want = Object.keys(state.seats).filter((id) => id.startsWith('list-')).length;
  // nothing to do for a parliament with no list seats, now or in its tables
  if (!JUR.mmp && !want && !SEATS.some((d) => d.list)) return;
  const own = JUR.id === 'federal' ? FED_ALL : SEAT_LISTS[JUR.id];
  const base = own.filter((d) => !d.list);
  const list = Array.from({ length: want }, (_, i) => own.find((d) => d.id === `list-${i + 1}`) ?? listPlace(i + 1, state.seats[`list-${i + 1}`]?.holder));
  const all = [...base, ...list];
  SEATS.splice(0, SEATS.length, ...all);
  for (const k of Object.keys(SEAT_BY_ID)) delete SEAT_BY_ID[k];
  for (const d of all) SEAT_BY_ID[d.id] = d;
  // list places of earlier Parliaments (a bigger overhang) stay known by id, for the history books
  for (let i = want + 1; i <= Math.max(70, JUR.mmpSeats ?? 0); i++) SEAT_BY_ID[`list-${i}`] ??= listPlace(i);
  MAJORITY = Math.floor(all.length / 2) + 1;
}

/** Optional preferential voting in NSW: some ballots exhaust at each exclusion. */
export const irvMode = () => (JUR.nsw ? { optional: true, exhaustRate: nswExhaust } : {});

export function flowFor(state: Pick<GameState, 'parties' | 'deals'>): FlowFn {
  return makeFlow((p) => state.parties[p], state.deals);
}

const norm = (o: Record<string, number>) => {
  const t = Object.values(o).reduce((a, b) => a + Math.max(0, b), 0);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(o)) out[k] = t > 0 ? (Math.max(0, v) / t) * 100 : 0;
  return out;
};
export const normalise = norm;

/** The previous-election primaries for a seat (last in-game election or AEC 2025). */
export function lastFederal(state: Pick<GameState, 'elections'>) {
  for (let i = state.elections.length - 1; i >= 0; i--) if (state.elections[i].kind === 'federal') return state.elections[i];
  return undefined;
}

/**
 * "Others" is a label for the minor parties, not a party: any vote recorded under it goes to the
 * minor parties that stand (One Nation as the base, then independents, Animal Justice and the Socialists).
 */
export function spreadOthers(prim: Record<string, number>, metro = false): Record<string, number> {
  const o = prim.OTH;
  if (!o) return prim;
  const out = { ...prim };
  delete out.OTH;
  const split: Record<string, number> = metro ? { ONP: 0.45, IND: 0.2, AJP: 0.15, SOC: 0.2 } : { ONP: 0.55, IND: 0.25, AJP: 0.15, SOC: 0.05 };
  for (const [k, f] of Object.entries(split)) out[k] = Math.round(((out[k] ?? 0) + o * f) * 100) / 100;
  return out;
}
const metroSeat = (seatId: string) => ['inner', 'outer'].includes(SEAT_BY_ID[seatId]?.cls ?? '');

/**
 * Before the 2025 federal election the record on file is the 2022 result, but the vote is modelled
 * from the real 2025 result in each seat: at the 2025 polling-day national vote the game reproduces
 * the 2025 result, and every swing the player causes is measured from there.
 */
export const tracking2025 = (state: Pick<GameState, 'flags'>) => !!state.flags?.track2025 && !JUR.state;

export function prevPrimaries(state: GameState, seatId: string): Record<string, number> {
  if (tracking2025(state)) return spreadOthers(SEAT_BY_ID[seatId].primaries, metroSeat(seatId));
  const last = lastFederal(state);
  const r = last?.seats[seatId];
  if (r) return spreadOthers(Object.fromEntries(r.candidates.map((c) => [c.party, c.pct])), metroSeat(seatId));
  return spreadOthers(SEAT_BY_ID[seatId].primaries, metroSeat(seatId));
}

/** Older saves: results recorded with an "Others" candidate are re-counted to the minor parties. */
export function migrateOthers(state: GameState) {
  for (const e of state.elections) {
    for (const [id, r] of Object.entries(e.seats)) {
      const oth = r.candidates.find((c) => c.party === 'OTH');
      if (!oth) continue;
      const spread = spreadOthers({ OTH: oth.pct }, metroSeat(id));
      const rest = r.candidates.filter((c) => c.party !== 'OTH');
      for (const [p, pct] of Object.entries(spread)) {
        const c = rest.find((x) => x.party === p);
        if (c) {
          c.pct = Math.round((c.pct + pct) * 100) / 100;
          c.votes += Math.round((oth.votes * pct) / Math.max(0.01, oth.pct));
        } else rest.push({ party: p, pct, votes: Math.round((oth.votes * pct) / Math.max(0.01, oth.pct)) });
      }
      r.candidates = rest.sort((a, b) => b.pct - a.pct);
    }
  }
  for (const seat of Object.values(state.seats)) delete seat.candidates.OTH;
  for (const p of Object.values(state.people)) if (p.party === 'OTH' && (p.senate || p.kind === 'politician')) p.party = 'IND';
}

/** Parties contesting a seat at the next election. */
export function contestants(state: GameState, seatId: string): string[] {
  const s = state.seats[seatId];
  const set = new Set(Object.keys(prevPrimaries(state, seatId)).filter((p) => p !== 'OTH' || true));
  for (const p of Object.keys(s.candidates)) set.add(p);
  return [...set];
}

export interface ModelOpts {
  rng?: Rng;
  noise?: number; // sd multiplier
  baseline?: boolean; // ignore all swings (for calibration)
  nationalOverride?: Record<PollBloc, number>;
}

setElectorateLookup((id) => SEAT_BY_ID[id]?.electorate);
/** The members' places in a Hare-Clark electorate (every seat of the electorate a place belongs to). */
export function electorateSeats(seatId: string): SeatData[] {
  const e = SEAT_BY_ID[seatId]?.electorate;
  return e ? SEATS.filter((d) => d.electorate === e) : SEAT_BY_ID[seatId] ? [SEAT_BY_ID[seatId]] : [];
}

/**
 * A seat's first preferences. In a Hare-Clark electorate every member's place shares one ballot:
 * the electorate's vote is the average of what each place's candidates and campaigns would draw.
 */
export function modelPrimaries(state: GameState, seatId: string, opts: ModelOpts = {}): Record<string, number> {
  const data = SEAT_BY_ID[seatId];
  if (JUR.hareClark && data?.electorate) {
    const all = electorateSeats(seatId).map((d) => seatPrimaries(state, d.id, opts));
    const sum: Record<string, number> = {};
    for (const one of all) for (const [p, v] of Object.entries(one)) sum[p] = (sum[p] ?? 0) + v / all.length;
    // a dominant-party state: only what the regime lets onto the ballot paper is counted
    return norm(JUR.oneParty ? ballotVote(state, sum) : sum);
  }
  return seatPrimaries(state, seatId, opts);
}

function seatPrimaries(state: GameState, seatId: string, opts: ModelOpts = {}): Record<string, number> {
  const data = SEAT_BY_ID[seatId];
  // a list place has no ballot of its own: its party holds it until the next share-out
  if (data?.list || seatId.startsWith('list-')) return { [state.seats[seatId]?.holder || 'OTH']: 100 };
  const s = state.seats[seatId];
  const prev = prevPrimaries(state, seatId);
  const nat = opts.nationalOverride ?? state.national.primary;
  const basis = lastNationalPrimary(state);
  const out: Record<string, number> = {};
  const coalInSeat = Object.entries(prev).filter(([p]) => isCoalition(p)).reduce((a, [, v]) => a + v, 0);
  const parties = new Set([...Object.keys(prev), ...Object.keys(s.candidates)]);
  // Te Pāti Māori stands electorate candidates only in the Māori electorates
  if (JUR.id === 'nz' && !data.maori) parties.delete('TPM');
  for (const p of parties) {
    let v = prev[p] ?? 0;
    if (opts.baseline) {
      out[p] = v;
      continue;
    }
    // a minor party not polled nationally: its own small vote where it stands
    const fp = state.parties[p];
    if (fp?.fringe) {
      if (s.candidates[p]) out[p] = fringeVote(fp, seatId);
      continue;
    }
    // a party standing here for the first time starts from its average elsewhere
    if (!v && s.candidates[p] && p !== 'IND' && p !== 'OTH' && !state.parties[p]?.custom) v = newContestVote(state, p, data);
    const b = blocOf(p, state.parties);
    const np = state.parties[p];
    const natB = nat[b] ?? 0;
    const baseB = basis[b] ?? np?.pollBase ?? natB;
    const swing = natB - baseB;
    const st = state.national.state[data.state]?.[b] ?? 0;
    if (np?.ownPoll && !(prev[p] > 0)) {
      // a new party standing here for the first time: its national vote, shaped to the seat
      v = natB * seatAffinity(state, p, data);
    } else if (b === 'ALP') v += swing + st;
    else if (b === 'COAL') {
      const share = coalInSeat > 0 ? v / coalInSeat : 1;
      v += (swing + st) * share;
    } else if (b === 'ONP' && v > 0 && natB + st > baseB) {
      // a surge lands hardest in the regions and the outer suburbs, not in proportion to the old vote
      v += (natB + st - baseB) * onpAffinity(data);
    } else if (v > 0) {
      let ratio = Math.max(0.05, (natB + st) / Math.max(0.5, baseB));
      if (b === 'IND' && s.holder === 'IND' && !s.retiring) ratio = Math.sqrt(ratio);
      // New Zealand: an independent's electorate vote is their own, not a share of a national tide
      // (there is no party vote for independents to follow), so it stays where it was
      if (b === 'IND' && JUR.mmp) ratio = 1;
      // and nowhere does a national independent mood multiply a tiny local vote many times over
      if (b === 'IND') ratio = Math.min(ratio, s.holder === 'IND' ? 1.6 : 1.35);
      v *= ratio;
    } else if (state.parties[p]?.custom) {
      v = 0.4 + ((nat.OTH ?? 0) - (basis.OTH ?? 0)) * 0.1;
    }
    if (JUR.hareClark && data.electorate) {
      // one ballot for the whole electorate: every campaign in it counts in full
      for (const x of electorateSeats(seatId)) {
        const o = state.seats[x.id];
        v += (o?.localSwing[p] ?? 0) + (o?.campaign[p] ?? 0);
      }
    } else {
      v += s.localSwing[p] ?? 0;
      v += s.campaign[p] ?? 0;
      // America: the enthusiasm the player's campaigning has built for their party in the state
      if (state.usTrail && state.usTrail.cycle === state.elections.reduce((a, e) => a + (e.kind === 'by-election' ? 0 : 1), 0) && p === state.people[state.player.personId]?.party) v += (state.usTrail.pep[data.state] ?? 0) * 0.012;
    }
    if (s.holder === p && !tracking2025(state)) {
      if (s.firstTermHolder && !s.retiring) v += p === 'IND' ? 2.5 : 1.4;
      if (s.retiring) v -= p === 'IND' ? v * 0.55 : 1.8;
    }
    const candId = s.candidates[p];
    const cand = candId ? state.people[candId] : undefined;
    // nobody on the ballot for this party: its vote scatters to the others
    if (!cand && p !== 'OTH' && Object.keys(s.candidates).length > 1) {
      out[p] = 0;
      continue;
    }
    if (cand) {
      v += (cand.quality - 5) * 0.22;
      if (cand.isPlayer) v += s.playerPop;
    }
    if (opts.rng) {
      const sd = (opts.noise ?? 1) * (b === 'ALP' || b === 'COAL' ? 2.2 : Math.max(0.6, Math.sqrt(Math.max(v, 0.1)) * 0.45));
      v += opts.rng.normal(0, sd);
    }
    out[p] = Math.max(p === 'IND' && !(prev[p] > 0) ? 0 : 0.15, v);
  }
  // an independent who used to be in a party takes part of its vote with them
  if (!opts.baseline) applyPersonalVote(state, seatId, out);
  return norm(out);
}

export function lastNationalPrimary(state: GameState): Record<PollBloc, number> {
  if (tracking2025(state)) return PRIMARY_2025;
  const last = lastFederal(state);
  if (!last) return PRIMARY_2025;
  return last.primary as Record<PollBloc, number>;
}

export interface Outcome {
  winner: string;
  tcp: { party: string; pct: number }[];
  tppAlp: number;
  rounds: { counts: Record<string, number>; excluded?: string }[];
}

function localFlow(f: FlowFn, boost?: Record<string, number>): FlowFn {
  if (!boost) return f;
  const g: FlowFn = (from, to) => f(from, to) * (boost[to] ?? 1);
  g.set = (from, to) => f.set?.(from, to)?.map((w, i) => w * (boost[to[i]] ?? 1));
  return g;
}

// ---------------------------------------------------------------- Hare-Clark
/**
 * A party-level Hare-Clark count: the Droop quota is a 1/(k+1) share of the vote; any party with
 * a quota elects a member and keeps its surplus; otherwise the party with the smallest remainder
 * is excluded and its votes flow on by preference. Returns the parties elected, the biggest
 * delegations first, and how close the last place was.
 */
/** The count of a multi-member constituency: list PR (the Nordic countries) or Hare-Clark. */
export function multiCount(prim: Record<string, number>, k: number, flow: FlowFn, national?: Record<string, number>) {
  return JUR.listPR ? listPRCount(prim, k, national) : hareClarkCount(prim, k, flow);
}
export function hareClarkCount(prim: Record<string, number>, k: number, flow: FlowFn) {
  const total = Object.values(prim).reduce((a, b) => a + Math.max(0, b), 0) || 1;
  const Q = total / (k + 1);
  let live = Object.entries(prim)
    .filter(([, v]) => v > 0)
    .map(([party, v]) => ({ party, v }));
  const won: string[] = [];
  const rounds: { counts: Record<string, number>; excluded?: string }[] = [{ counts: Object.fromEntries(live.map((c) => [c.party, c.v])) }];
  for (let guard = 0; won.length < k && live.length && guard < 200; guard++) {
    live.sort((a, b) => b.v - a.v || a.party.localeCompare(b.party));
    const top = live[0];
    const left = k - won.length;
    if (top.v >= Q - 1e-9 || live.length === 1 || live.filter((c) => c.v > 0.05).length <= left) {
      won.push(top.party);
      top.v = Math.max(0, top.v - Q);
      continue;
    }
    // exclude the smallest remainder; its ballots go on to the parties still in the count
    const low = live[live.length - 1];
    live = live.slice(0, -1);
    const known = flow.set?.(low.party, live.map((c) => c.party));
    const w = (known ?? live.map((c) => flow(low.party, c.party))).map((x) => Math.max(0.0001, x));
    const tw = w.reduce((a, b) => a + b, 0);
    live.forEach((c, i) => (c.v += (low.v * w[i]) / tw));
    rounds.push({ counts: Object.fromEntries(live.map((c) => [c.party, c.v])), excluded: low.party });
  }
  const count: Record<string, number> = {};
  for (const p of won) count[p] = (count[p] ?? 0) + 1;
  const order = Object.keys(count)
    .sort((a, b) => count[b] - count[a] || (prim[b] ?? 0) - (prim[a] ?? 0))
    .flatMap((p) => Array(count[p]).fill(p) as string[]);
  // the strongest party left out: who would take a place if the result moved
  live.sort((a, b) => b.v - a.v);
  const next = live.find((c) => !count[c.party] || c.v > 0.05) ?? live[0];
  return { order, count, Q, next: next?.party, nextQuotas: next ? next.v / Q : 0, rounds };
}

const HC_ONCE = new WeakMap<object, { e: string; adj: string; state: unknown; p2: Record<string, number>; c: ReturnType<typeof multiCount>; assign: Record<string, string> }>();
/** One member's place in a Hare-Clark electorate: which party fills it, and how safely. */
function hareClarkOutcome(state: Pick<GameState, 'parties' | 'deals' | 'seats'>, seatId: string, prim: Record<string, number>, f: FlowFn): Outcome {
  const d = SEAT_BY_ID[seatId];
  const k = d.members ?? JUR.hareClark;
  const adj = state.seats[seatId]?.calib?.hc;
  // every place in a constituency is counted from the same ballots: when the caller hands the same vote to
  // each of them (a whole-House projection does), count the constituency once, not once per member
  const adjKey = adj ? JSON.stringify(adj) : '';
  const hit = HC_ONCE.get(prim);
  const once = hit && hit.e === d.electorate && hit.adj === adjKey && hit.state === state.seats ? hit : undefined;
  const p2 = once ? once.p2 : adj ? norm(Object.fromEntries(Object.entries(prim).map(([p, v]) => [p, Math.max(0.01, v + (adj[p] ?? 0))]))) : prim;
  const c = once ? once.c : multiCount(p2, k, f, (state as Partial<GameState>).national?.primary as Record<string, number> | undefined);
  // which of the party's candidates take its seats: the sitting members first, then the
  // strongest (Hare-Clark ballots rotate candidates, so personal votes decide it)
  const assign = once ? once.assign : hareClarkAssign(state, d.electorate!, c.count);
  if (!once) HC_ONCE.set(prim, { e: d.electorate!, adj: adjKey, state: state.seats, p2, c, assign });
  const winner = assign[seatId] ?? c.order[0] ?? Object.keys(prim).sort((a, b) => prim[b] - prim[a])[0];
  const mine = Object.entries(assign).filter(([, p]) => p === winner).map(([id]) => id);
  const j = Math.max(1, mine.indexOf(seatId) + 1);
  const inHand = (p2[winner] ?? 0) / c.Q - (j - 1);
  const rival = c.next && c.next !== winner ? c.next : Object.keys(p2).filter((p) => p !== winner).sort((a, b) => p2[b] - p2[a])[0] ?? 'IND';
  const lead = Math.max(0.4, Math.min(30, (inHand - Math.min(1, c.nextQuotas)) * 11));
  const tcp = [
    { party: winner, pct: 50 + lead },
    { party: rival, pct: 50 - lead },
  ];
  // (list PR has no two-party count to keep)
  const tppAlp = JUR.listPR ? 50 : seatTpp(state, seatId, prim, f);
  return { winner, tcp, tppAlp, rounds: c.rounds };
}

/** A candidate's personal pull within their party ticket. */
export function personalScore(state: Pick<GameState, 'seats'>, seatId: string, party: string) {
  const st = state.seats[seatId];
  const id = st?.candidates[party];
  if (!id) return -10;
  const p = (state as Partial<GameState>).people?.[id];
  let x = p?.quality ?? 4;
  // a sitting member of the electorate (wherever their "place" is) keeps their personal following
  const own = p?.seatId ? state.seats[p.seatId] : undefined;
  if ((st.memberId === id && st.holder === party && !st.retiring) || (own && own !== st && own.memberId === id && own.holder === party && !own.retiring && SEAT_BY_ID[p!.seatId!]?.electorate === SEAT_BY_ID[seatId]?.electorate)) x += 3;
  if (p?.isPlayer) x += st.playerPop * 0.6 + (st.campaign[party] ?? 0) * 0.5;
  // a little of each candidate's own (fixed) local standing, so no two poll exactly alike
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  x += ((h >>> 0) % 1000) / 1000 - 0.5;
  // a party leader heads the ticket in their own electorate
  if (p && Object.values((state as Partial<GameState>).leaders ?? {}).includes(p.id)) x += 2.5;
  return x;
}
/**
 * Share an electorate's places between the parties winning seats in it. The places are only
 * bookkeeping (who fills a party's seats is decided by personal votes: see hareClarkPeople), so a party
 * keeps the places it already holds where it can, and otherwise takes those of its strongest candidates.
 */
export function hareClarkAssign(state: Pick<GameState, 'seats'>, electorate: string, count: Record<string, number>): Record<string, string> {
  const places = SEATS.filter((d) => d.electorate === electorate).map((d) => d.id);
  const out: Record<string, string> = {};
  const parties = Object.keys(count).filter((p) => count[p] > 0).sort((a, b) => count[b] - count[a] || a.localeCompare(b));
  const slots = parties.flatMap((p) => Array.from({ length: count[p] }, () => p)).slice(0, places.length);
  if (places.length <= 9 && slots.length) {
    const score: Record<string, number[]> = {};
    // a party keeps the places it holds where it can (so a place only "changes hands" when the party's
    // seat count does), then its strongest candidates' places
    for (const p of parties) score[p] = places.map((id) => personalScore(state, id, p) + (state.seats[id]?.holder === p ? 50 : 0));
    // best total pull: slot i (a seat for party slots[i]) goes to an unused place
    const memo = new Map<number, { v: number; pick: number }>();
    const best = (i: number, used: number): number => {
      if (i >= slots.length) return 0;
      const key = i * 8192 + used;
      const hit = memo.get(key);
      if (hit) return hit.v;
      let v = -Infinity;
      let pick = -1;
      for (let j = 0; j < places.length; j++) {
        if (used & (1 << j)) continue;
        const x = score[slots[i]][j] + best(i + 1, used | (1 << j));
        if (x > v + 1e-9) {
          v = x;
          pick = j;
        }
      }
      memo.set(key, { v, pick });
      return v;
    };
    best(0, 0);
    let used = 0;
    for (let i = 0; i < slots.length; i++) {
      const j = memo.get(i * 8192 + used)!.pick;
      out[places[j]] = slots[i];
      used |= 1 << j;
    }
    return out;
  }
  const free = new Set(places);
  for (const party of parties) {
    // a party keeps the places it already holds first, then its strongest candidates' places
    const keep = (id: string) => (state.seats[id]?.holder === party ? 50 : 0);
    const best = [...free].sort((a, b) => personalScore(state, b, party) + keep(b) - personalScore(state, a, party) - keep(a) || a.localeCompare(b)).slice(0, count[party]);
    for (const id of best) {
      out[id] = party;
      free.delete(id);
    }
  }
  return out;
}

/**
 * Who fills each place a party wins in a multi-member electorate: its candidates with the most personal
 * pull, wherever their nominal place is (a candidate whose own place the party won keeps it).
 */
export function hareClarkPeople(state: Pick<GameState, 'seats'>, electorate: string, assign: Record<string, string>): Record<string, string> {
  const places = SEATS.filter((d) => d.electorate === electorate).map((d) => d.id);
  const out: Record<string, string> = {};
  for (const party of new Set(Object.values(assign))) {
    const won = places.filter((id) => assign[id] === party);
    const seen = new Set<string>();
    const cands: { id: string; score: number; place: string }[] = [];
    for (const id of places) {
      const pid = state.seats[id]?.candidates[party];
      if (!pid || seen.has(pid)) continue;
      seen.add(pid);
      // list PR: the list order decides (Denmark's open lists: the personal votes, with the list order behind them)
      const score = JUR.listPR ? (JUR.listPR.open ? personalScore(state, id, party) - listRankOf(state, id, party) * 0.35 : -listRankOf(state, id, party) * 10 + personalScore(state, id, party) * 0.01) : personalScore(state, id, party);
      cands.push({ id: pid, score, place: id });
    }
    const top = cands.sort((a, b) => b.score - a.score || a.place.localeCompare(b.place)).slice(0, won.length);
    const free = won.filter((id) => !top.some((c) => c.place === id));
    for (const c of top) out[won.includes(c.place) ? c.place : free.shift()!] = c.id;
  }
  return out;
}

/**
 * A seat's calibration to its last real two-candidate result is a difference in preference flows,
 * so it only applies to the preferences actually handed on: it shrinks as the two finalists' own
 * primary vote grows. And no count can take a finalist below their own primary vote, or above
 * everything but their rival's primary: a candidate with a majority of first preferences wins.
 */
export function calibrated(seatId: string, prim: Record<string, number>, a: string, b: string, pctA: number, offset: number) {
  const tot = Object.values(prim).reduce((x, y) => x + Math.max(0, y), 0) || 1;
  const sa = ((prim[a] ?? 0) / tot) * 100;
  const sb = ((prim[b] ?? 0) / tot) * 100;
  const base = SEAT_BY_ID[seatId]?.primaries ?? {};
  const btot = Object.values(base).reduce((x, y) => x + Math.max(0, y), 0) || 1;
  const dist0 = Math.max(5, 100 - (((base[a] ?? 0) + (base[b] ?? 0)) / btot) * 100);
  const dist = Math.max(0, 100 - sa - sb);
  const pct = pctA + offset * Math.min(1.5, dist / dist0);
  return Math.min(100 - sb, Math.max(sa, pct));
}

/** Count a seat from primaries using preference flows and the seat's calibration. */
export function seatOutcome(state: Pick<GameState, 'parties' | 'deals' | 'seats'>, seatId: string, prim: Record<string, number>, flow?: FlowFn): Outcome {
  const f = flow ?? flowFor(state as GameState);
  if (JUR.hareClark && SEAT_BY_ID[seatId]?.electorate) return hareClarkOutcome(state, seatId, prim, f);
  if (JUR.mmp || JUR.fptp) return fptpOutcome(state, seatId, prim);
  const cands: Cand[] = Object.entries(prim)
    .filter(([, v]) => v > 0)
    .map(([p, v]) => ({ id: p, party: p, votes: v }));
  // A strict count: the lowest candidate is excluded every round, whoever they are. Local
  // preference flows (how-to-vote deals in the seat) are part of the seat's calibration.
  const cal = state.seats[seatId]?.calib;
  const r = runIrv(cands, localFlow(f, cal?.boost), irvMode());
  let tcp = r.final.map((x) => ({ party: x.party, pct: x.pct }));
  let rounds = r.rounds;
  if (cal && tcp.length === 2) {
    const [a, b] = cal.pair;
    if ((tcp[0].party === a && tcp[1].party === b) || (tcp[0].party === b && tcp[1].party === a)) {
      const pa = tcp.find((x) => x.party === a)!.pct;
      const off = calibrated(seatId, prim, a, b, pa, cal.offset) - pa;
      tcp = tcp.map((x) => ({ ...x, pct: x.pct + (x.party === a ? off : -off) }));
      rounds = reconcileRounds(r.rounds, a, b, off);
    }
  }
  tcp.sort((x, y) => y.pct - x.pct);
  const tppAlp = seatTpp(state, seatId, prim, f);
  return { winner: tcp[0].party, tcp, tppAlp, rounds };
}

/**
 * The seat's local preference flows (how-to-vote cards) move the final count by `offset` points
 * toward `a`. Carry that through the distribution itself, spread over the preferences each
 * exclusion hands on, so the last round of the count is exactly the two-candidate result.
 */
export function reconcileRounds<R extends { counts: Record<string, number>; excluded?: string }>(rounds: R[], a: string, b: string, offset: number): R[] {
  if (!offset || rounds.length < 2) return rounds;
  const last = rounds[rounds.length - 1].counts;
  const fin = (last[a] ?? 0) + (last[b] ?? 0);
  if (!fin) return rounds;
  const delta = (offset / 100) * fin;
  // the preferences handed on at each exclusion
  const moved = rounds.map((r, i) => (i === 0 || !r.excluded ? 0 : rounds[i - 1].counts[r.excluded] ?? 0));
  const total = moved.reduce((x, y) => x + y, 0);
  if (!total) return rounds;
  // the side giving up votes never drops below the candidate excluded next, so the count still
  // excludes the lowest candidate every round; the last round takes the full shift
  const loser = delta >= 0 ? b : a;
  let cum = 0;
  return rounds.map((r, i) => {
    cum += moved[i];
    if (!cum || !(a in r.counts) || !(b in r.counts)) return r;
    let d = Math.abs((delta * cum) / total);
    const nx = rounds[i + 1]?.excluded;
    if (i < rounds.length - 1 && nx && nx !== a && nx !== b) d = Math.max(0, Math.min(d, r.counts[loser] - (r.counts[nx] ?? 0) - 1e-6));
    const sd = delta >= 0 ? d : -d;
    return { ...r, counts: { ...r.counts, [a]: r.counts[a] + sd, [b]: Math.max(0, r.counts[b] - sd) } };
  });
}

/**
 * First past the post (a New Zealand electorate): the candidate with the most votes wins. The
 * "two-candidate" figures are the top two's shares of their combined vote, so a margin reads the
 * same way as everywhere else in the game.
 */
function fptpOutcome(state: Pick<GameState, 'seats'>, seatId: string, prim: Record<string, number>): Outcome {
  if (isListSeat(seatId)) {
    const holder = state.seats[seatId]?.holder || Object.keys(prim)[0] || 'OTH';
    return { winner: holder, tcp: [{ party: holder, pct: 100 }], tppAlp: 50, rounds: [{ counts: { [holder]: 100 } }] };
  }
  const order = Object.entries(prim)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  const [a, b] = [order[0] ?? ['OTH', 100], order[1] ?? ['OTH', 0]];
  const two = a[1] + b[1] || 1;
  const tcp = [
    { party: a[0], pct: (a[1] / two) * 100 },
    { party: b[0], pct: (b[1] / two) * 100 },
  ];
  const alp = prim.ALP ?? 0;
  const nat = prim.LIB ?? 0;
  return { winner: a[0], tcp, tppAlp: alp + nat > 0 ? (alp / (alp + nat)) * 100 : 50, rounds: [{ counts: { ...prim } }] };
}

export function mainCoalitionParty(prim: Record<string, number>): string | undefined {
  return Object.keys(prim)
    .filter(isCoalition)
    .sort((a, b) => prim[b] - prim[a])[0];
}

export function seatTpp(state: Pick<GameState, 'parties' | 'deals' | 'seats'>, seatId: string, prim: Record<string, number>, flow: FlowFn): number {
  const coal = mainCoalitionParty(prim);
  if (!coal || !(prim.ALP > 0)) return 50;
  const cands: Cand[] = Object.entries(prim)
    .filter(([, v]) => v > 0)
    .map(([p, v]) => ({ id: p, party: p, votes: v }));
  const r = runIrv(cands, flow, { keep: ['ALP', coal], ...irvMode() });
  const alp = r.final.find((x) => x.id === 'ALP')?.pct ?? 50;
  return alp + (state.seats[seatId]?.tppCalib ?? 0);
}

/** Calibrate every seat so the model reproduces the AEC 2025 result exactly. */
export function calibrate(state: GameState) {
  const flow = flowFor(state);
  const calibDone: Record<string, { calib: NonNullable<SeatState['calib']>; tpp: number }> = {};
  for (const data of SEATS) {
    const s = state.seats[data.id];
    s.calib = { pair: ['ALP', 'LIB'], offset: 0 };
    s.tppCalib = 0;
    // first past the post needs no preference calibration: the primaries decide it
    if (JUR.mmp || JUR.fptp) continue;
    if (JUR.hareClark && data.electorate && data.elected) {
      // nudge the party count until it elects the members who actually won (preference flows
      // within the electorate the count cannot see)
      const want: Record<string, number> = {};
      for (const p of data.elected) want[p] = (want[p] ?? 0) + 1;
      // (every place in the constituency shares the answer: work it out for the first)
      const done = calibDone[data.electorate];
      if (done) {
        s.calib = { ...done.calib, ...(done.calib.hc ? { hc: { ...done.calib.hc } } : {}) };
        s.tppCalib = done.tpp;
        continue;
      }
      const adj: Record<string, number> = {};
      // calibrate on the vote the model gives at the start (candidates, incumbents and all), so the
      // opening projection is the result the voters actually returned
      const base = state.seats[data.id].memberId ? modelPrimaries(state, data.id) : data.primaries;
      for (let i = 0; i < 80; i++) {
        const p2 = norm(Object.fromEntries(Object.entries(base).map(([p, v]) => [p, Math.max(0.01, v + (adj[p] ?? 0))])));
        const got = multiCount(p2, data.members ?? JUR.hareClark, flow).count;
        const keys = new Set([...Object.keys(want), ...Object.keys(got)]);
        const over = [...keys].filter((p) => (got[p] ?? 0) > (want[p] ?? 0));
        const under = [...keys].filter((p) => (got[p] ?? 0) < (want[p] ?? 0));
        if (!over.length && !under.length) break;
        for (const p of over) adj[p] = (adj[p] ?? 0) - 0.4;
        for (const p of under) adj[p] = (adj[p] ?? 0) + 0.4;
      }
      s.calib = { pair: [data.tcp[0].party, data.tcp[1].party], offset: 0, ...(Object.keys(adj).length ? { hc: adj } : {}) };
      const cands0: Cand[] = Object.entries(data.primaries).map(([p, v]) => ({ id: p, party: p, votes: v }));
      const coal0 = mainCoalitionParty(data.primaries);
      if (coal0) s.tppCalib = data.tppAlp - (runIrv(cands0, flow, { keep: ['ALP', coal0] }).final.find((x) => x.id === 'ALP')?.pct ?? 50);
      calibDone[data.electorate] = { calib: s.calib, tpp: s.tppCalib ?? 0 };
      continue;
    }
    const cands: Cand[] = Object.entries(data.primaries).map(([p, v]) => ({ id: p, party: p, votes: v }));
    const pair: [string, string] = [data.tcp[0].party, data.tcp[1].party];
    // If a strict count of the real primaries would exclude one of the real finalists, the
    // local preference flows must have favoured them: find the smallest boost that keeps them in.
    let boost: Record<string, number> | undefined;
    const strict = (b?: Record<string, number>) => runIrv(cands, localFlow(flow, b), irvMode()).final.map((x) => x.party);
    if (!pair.every((p) => strict().includes(p))) {
      for (let k = 1.1; k <= 6; k += 0.1) {
        const b = Object.fromEntries(pair.filter((p) => !strict().includes(p)).map((p) => [p, +k.toFixed(2)]));
        if (pair.every((p) => strict(b).includes(p))) {
          boost = b;
          break;
        }
      }
    }
    const r = runIrv(cands, localFlow(flow, boost), { keep: pair, ...irvMode() });
    const modelled = r.final.find((x) => x.id === pair[0])!.pct;
    s.calib = { pair, offset: data.tcp[0].pct - modelled, ...(boost ? { boost } : {}) };
    const coal = mainCoalitionParty(data.primaries);
    if (coal) {
      const t = runIrv(cands, flow, { keep: ['ALP', coal], ...irvMode() });
      s.tppCalib = data.tppAlp - (t.final.find((x) => x.id === 'ALP')?.pct ?? 50);
    }
  }
}

/** Approximate national 2PP (ALP) from national primary votes. */
export function nationalTpp(p: Record<PollBloc, number>): number {
  // New Zealand: the centre-left bloc's share of the two blocs' party vote
  if (JUR.mmp) return blocShare(p as Record<string, number>);
  const v = (k: PollBloc) => p[k] ?? 0;
  let alp = v('ALP') + 0.86 * v('GRN') + 0.27 * v('ONP') + 0.6 * v('IND') + 0.53 * v('OTH');
  let coal = v('COAL') + 0.14 * v('GRN') + 0.73 * v('ONP') + 0.4 * v('IND') + 0.47 * v('OTH');
  // new parties: their voters' preferences split by the party's own flow
  for (const [k, v] of Object.entries(p)) {
    if (!OWN_POLL.has(k) || !v) continue;
    const f = (OWN_TPP[k] ?? 50) / 100;
    alp += v * f;
    coal += v * (1 - f);
  }
  return (alp / (alp + coal)) * 100;
}

/** Where each group's voters sit, left to right, for working out where their preferences flow. */
function prefPos(k: string) {
  const fixed: Record<string, number> = { GRN: -1, ALP: -0.45, IND: 0, OTH: 0.1, COAL: 0.5, ONP: 1 };
  if (k in fixed) return fixed[k];
  return ((50 - (OWN_TPP[k] ?? 50)) / 50) * 0.9;
}
/**
 * The national two-party contest: Labor against the Coalition as a rule, but when another party
 * (One Nation, the Greens, a new party) outpolls one of them, the count is between the two leaders.
 * Returns the two groups and the first one's share after preferences.
 */
export function nationalTwoParty(p: Record<string, number>): { a: string; b: string; pct: number; classic: boolean } {
  if (JUR.mmp) return { a: 'ALP', b: 'COAL', pct: nationalTpp(p as Record<PollBloc, number>), classic: true };
  const top = finalTwo(p);
  if (top.length < 2 || (top.includes('ALP') && top.includes('COAL'))) return { a: 'ALP', b: 'COAL', pct: nationalTpp(p as Record<PollBloc, number>), classic: true };
  // keep Labor (or else the Coalition) on the left of the count, as the classic 2PP does
  const [a, b] = top.includes('ALP') ? ['ALP', top.find((x) => x !== 'ALP')!] : top.includes('COAL') ? [top.find((x) => x !== 'COAL')!, 'COAL'] : (top as [string, string]);
  return { a, b, pct: twoPartyShare(p, a, b), classic: false };
}

/**
 * The two groups left at the end of a statewide (or national) preferential count: the smallest are
 * excluded one by one and their votes flow on by where their voters sit (the Greens mostly to Labor,
 * One Nation mostly to the Coalition), so Labor usually survives a three-way split on preferences.
 */
export function finalTwo(p: Record<string, number>): string[] {
  const votes: Record<string, number> = {};
  for (const [k, v] of Object.entries(p)) if (v > 0) votes[k] = v;
  const flowOut = (from: string, live: string[]) => {
    const z = prefPos(from);
    const w = live.map((k) => 1 / (Math.abs(z - prefPos(k)) + 0.12) ** 2);
    const t = w.reduce((a, b) => a + b, 0) || 1;
    live.forEach((k, i) => (votes[k] += (votes[from] * w[i]) / t));
    delete votes[from];
  };
  // independents and others are not a statewide group: their votes flow first
  for (const k of ['OTH', 'IND']) if (votes[k] !== undefined) flowOut(k, Object.keys(votes).filter((x) => x !== 'IND' && x !== 'OTH'));
  let live = Object.keys(votes);
  while (live.length > 2) {
    const lo = live.reduce((a, b) => (votes[a] <= votes[b] ? a : b));
    live = live.filter((k) => k !== lo);
    flowOut(lo, live);
  }
  return live.sort((a, b) => votes[b] - votes[a]);
}

/** Group `a`'s share after preferences in a head-to-head with `b` (Labor v Coalition uses the 2PP flows). */
export function twoPartyShare(p: Record<string, number>, a: string, b: string): number {
  if (JUR.mmp) return blocShare(p);
  if (a === 'ALP' && b === 'COAL') return nationalTpp(p as Record<PollBloc, number>);
  const pa = prefPos(a);
  const pb = prefPos(b);
  let va = p[a] ?? 0;
  let vb = p[b] ?? 0;
  for (const [k, v] of Object.entries(p)) {
    if (k === a || k === b || !v) continue;
    const z = prefPos(k);
    const da = Math.abs(z - pa) + 0.15;
    const db = Math.abs(z - pb) + 0.15;
    va += (v * db) / (da + db);
    vb += (v * da) / (da + db);
  }
  return va + vb > 0 ? (va / (va + vb)) * 100 : 50;
}

/** Project every seat with the current (hidden true) national vote. */
export function projectAll(stateIn: GameState, nationalOverride?: Record<PollBloc, number>) {
  // inside a game action the state is a draft, and every read of a draft goes through a proxy: a projection
  // reads everything and writes nothing, so it works from a plain snapshot (several times faster)
  const state = plainView(stateIn);
  const flow = flowFor(state);
  const out: Record<string, Outcome & { prim: Record<string, number> }> = {};
  const shared: Record<string, Record<string, number>> = {};
  for (const data of SEATS) {
    if (JUR.mmp && data.list) continue;
    // a multi-member constituency has one vote, shared by all its places: model it once
    const e = JUR.hareClark ? data.electorate : undefined;
    const prim = e ? (shared[e] ??= modelPrimaries(state, data.id, { nationalOverride })) : modelPrimaries(state, data.id, { nationalOverride });
    out[data.id] = { ...seatOutcome(state, data.id, prim, flow), prim };
  }
  // MMP: the list places go to the parties the party vote entitles to them
  if (JUR.mmp) {
    const won: Record<string, number> = {};
    for (const o of Object.values(out)) won[o.winner] = (won[o.winner] ?? 0) + 1;
    const places = SEATS.filter((d) => d.list);
    const order = placeOrder(fillPlaces(partyVoteOf((nationalOverride ?? state.national.primary) as Record<string, number>), listElectorates(won), places.length));
    places.forEach((d, i) => {
      const p = order[i] ?? state.seats[d.id]?.holder ?? 'OTH';
      out[d.id] = { winner: p, tcp: [{ party: p, pct: 100 }], tppAlp: 50, rounds: [{ counts: { [p]: 100 } }], prim: { [p]: 100 } };
    });
  }
  return out;
}

/**
 * The sitting party's margin from the last result on file: its two-candidate share less 50. If the
 * seat was redrawn (or the member changed party) and the holder was not in that count, the margin
 * is the notional winner's, shown negative (the holder starts behind on paper).
 */
export function heldMargin(rec: { tcp: { party: string; pct: number }[]; winner: string } | undefined, holder: string): number | undefined {
  if (!rec?.tcp.length) return undefined;
  const mine = rec.tcp.find((t) => t.party === holder);
  if (mine) return mine.pct - 50;
  return rec.winner === holder ? rec.tcp[0].pct - 50 : -(rec.tcp[0].pct - 50);
}

/** A seat's sitting party, its margin on the last result, and who it is against. */
export function heldSeat(state: Pick<GameState, 'seats' | 'elections'>, id: string): { holder: string; margin?: number; vs?: string; notional: boolean } {
  const holder = state.seats[id]?.holder ?? SEAT_BY_ID[id]?.holder;
  const rec = lastFederal(state)?.seats[id];
  const margin = heldMargin(rec, holder);
  const vs = rec ? (rec.tcp.find((t) => t.party !== holder) ?? rec.tcp[1])?.party : undefined;
  return { holder, margin, vs, notional: !!rec && rec.winner !== holder };
}

export function seatMargin(o: Outcome) {
  return o.tcp[0].pct - 50;
}

export function seatsByParty(results: Record<string, { winner: string }>) {
  const c: Record<string, number> = {};
  for (const r of Object.values(results)) c[r.winner] = (c[r.winner] || 0) + 1;
  return c;
}

export function coalitionSeats(c: Record<string, number>) {
  return (c.LIB || 0) + (c.LNP || 0) + (c.NAT || 0) + (c.CLP || 0);
}

export function seatStateDefaults(data: SeatData): SeatState {
  return {
    id: data.id,
    holder: data.holder,
    memberId: '',
    candidates: {},
    campaign: {},
    localSwing: {},
    firstTermHolder: false,
    retiring: false,
    calib: { pair: [data.tcp[0].party, data.tcp[1]?.party ?? data.tcp[0].party], offset: 0 },
    tppCalib: 0,
    playerPop: 0,
    visits: 0,
  };
}

// ---------------------------------------------------------------- where One Nation's vote grows
const AFF_CLS: Record<string, number> = { rural: 1.5, provincial: 1.35, outer: 1.15, inner: 0.45 };
/** Victorian seats where the surge ran hardest: Eastern Victoria, and Labor's outer south-east heartland. */
const VIC_SURGE = new Set(['cranbourne', 'narre-warren-north', 'narre-warren-south', 'frankston', 'carrum', 'bass', 'pakenham', 'hastings', 'berwick', 'clyde', 'morwell', 'narracan', 'gippsland-east', 'gippsland-south', 'monbulk', 'mornington', 'nepean', 'evelyn', 'dandenong', 'melton', 'kororoit', 'sunbury']);
let affMean: { jur: string; n: number; mean: number } | null = null;
function rawAff(d: SeatData) {
  let a = AFF_CLS[d.cls] ?? 1;
  if (JUR.id === 'vic') {
    if (d.state === 'EVR') a *= 1.3;
    if (VIC_SURGE.has(d.id)) a *= 1.25;
  }
  if (JUR.id === 'federal' && (d.state === 'QLD' || d.state === 'NT')) a *= 1.1;
  if (JUR.id === 'federal' && (d.state === 'ACT' || d.state === 'TAS')) a *= 0.7;
  return a;
}
/** A seat's share of a One Nation surge, about 1 on average across the parliament. */
export function onpAffinity(d: SeatData) {
  if (!affMean || affMean.jur !== JUR.id || affMean.n !== SEATS.length) {
    const list = SEATS.filter((x) => !x.list);
    affMean = { jur: JUR.id, n: SEATS.length, mean: list.reduce((a, x) => a + rawAff(x), 0) / Math.max(1, list.length) };
  }
  return rawAff(d) / affMean.mean;
}

/**
 * Who a seat counts as held by when a hold or a gain is called. Normally its holder; but when the
 * member who won it has since left that party (to sit as an independent, say), the seat still
 * belongs to the party that won it at the election, unless the member is running again under the
 * new colours, in which case it is theirs to lose (and a loss is a gain from them).
 */
export function contestHolder(state: Pick<GameState, 'elections' | 'seats' | 'people'>, id: string): string {
  const seat = state.seats[id];
  if (!seat) return 'IND';
  let won: string | undefined;
  for (let i = state.elections.length - 1; i >= 0; i--) {
    const r = state.elections[i].seats?.[id];
    if (r) {
      won = r.winner;
      break;
    }
  }
  if (!won || won === seat.holder) return seat.holder;
  const m = seat.memberId ? state.people[seat.memberId] : undefined;
  const running = !!m && m.alive && !m.retired && !m.retiringAtElection && Object.values(seat.candidates ?? {}).includes(m.id);
  return running ? seat.holder : won;
}
