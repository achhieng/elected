// Voter types: the groups every electorate is made of (retirees, parents, renters, farmers, trade
// unionists, the wealthy and more), how big each is seat by seat, and how each feels about the
// government. Laws move them: a law that helps renters lifts renters' mood, and seats full of renters
// swing with them. The economy moves them too (jobs, prices, wages). A candidate can court a group in
// a seat: the more of them live there, the more it pays off.
import { clamp, inGovernment, partyName, player } from './helpers';
import { SEATS, SEAT_BY_ID } from './model';
import { JUR } from './jur';
import { lawLines } from './stats';
import { nationAdj } from './decisions';
import { gdpNow } from './treasury';
import type { Bill, GameState, SeatData } from './types';
import type { GroupId } from '../data/policies';

export interface VoterType {
  id: string;
  name: string;
  glyph: string;
  /** where the group sits: economic (−1 left … +1 right) and social (−1 progressive … +1 conservative) */
  lean: [number, number];
  /** how much each of the law's voter-group effects counts for this type */
  w: Partial<Record<GroupId, number>>;
  /** issues the group cares about most (a law on one moves them more) */
  issues?: string[];
  /** share of a seat's voters (%), from its demographics */
  share: (d: SeatData) => number;
}

const C = (lo: number, x: number, hi: number) => clamp(x, lo, hi);
const cls = (d: SeatData, m: Partial<Record<SeatData['cls'], number>>) => m[d.cls] ?? 0;

export const VOTER_TYPES: VoterType[] = [
  { id: 'retired', name: 'Retirees', glyph: 'age', lean: [0.2, 0.4], w: { retirees: 1 }, issues: ['health', 'welfare'], share: (d) => C(6, (d.demo.medianAge - 28) * 1.7, 38) },
  { id: 'parents', name: 'Parents', glyph: 'family', lean: [0, 0.15], w: { families: 1 }, issues: ['education', 'cost'], share: (d) => C(10, 22 + cls(d, { outer: 10, provincial: 5, inner: -6 }) - (d.demo.medianAge - 39) * 0.6, 40) },
  { id: 'youth', name: 'Young Voters', glyph: 'phone', lean: [-0.3, -0.5], w: { young: 1, renters: 0.3 }, issues: ['housing', 'climate', 'education'], share: (d) => C(6, 14 + (39 - d.demo.medianAge) * 0.9 + cls(d, { inner: 4 }), 35) },
  { id: 'renters', name: 'Renters', glyph: 'key', lean: [-0.4, -0.2], w: { renters: 1, young: 0.2 }, issues: ['housing', 'cost'], share: (d) => C(8, d.demo.renters, 50) },
  { id: 'poor', name: 'Low Income', glyph: 'coin', lean: [-0.5, 0.1], w: { lowIncome: 1 }, issues: ['cost', 'welfare'], share: (d) => C(5, 18 + (100 - d.demo.income) * 0.45, 40) },
  { id: 'middle', name: 'Middle Income', glyph: 'house', lean: [0.05, 0.05], w: { workers: 0.5, families: 0.5 }, issues: ['cost', 'economy'], share: (d) => C(25, 44 - Math.abs(d.demo.income - 100) * 0.4, 50) },
  { id: 'wealthy', name: 'Wealthy', glyph: 'bank', lean: [0.7, -0.1], w: { business: 0.6, retirees: 0.1, lowIncome: -0.2 }, issues: ['economy'], share: (d) => C(2, 6 + (d.demo.income - 100) * 0.4, 26) },
  { id: 'unionist', name: 'Trade Unionists', glyph: 'fist', lean: [-0.6, 0.1], w: { workers: 1 }, issues: ['wages', 'economy'], share: (d) => C(6, 11 + d.demo.mining * 0.8 + cls(d, { outer: 3, provincial: 3 }) - d.demo.degree * 0.05, 28) },
  { id: 'selfEmp', name: 'Self Employed', glyph: 'shop', lean: [0.5, 0.1], w: { business: 1 }, issues: ['economy'], share: (d) => C(5, 9 + Math.max(0, d.demo.agriculture) * 0.8 + (d.demo.income - 100) * 0.05, 22) },
  { id: 'capitalist', name: 'Investors', glyph: 'up', lean: [0.9, 0], w: { business: 0.6, retirees: 0.2 }, issues: ['economy'], share: (d) => C(2, 5 + (d.demo.income - 100) * 0.25 + (d.demo.medianAge - 39) * 0.2, 18) },
  { id: 'stateEmp', name: 'Public Servants', glyph: 'columns', lean: [-0.4, -0.1], w: { workers: 0.4 }, issues: ['wages', 'health', 'education'], share: (d) => C(8, 14 + (d.state === 'ACT' ? 14 : 0) + d.demo.degree * 0.1, 32) },
  { id: 'commuter', name: 'Commuters', glyph: 'bus', lean: [-0.1, -0.1], w: { workers: 0.6 }, issues: ['transport', 'cost'], share: (d) => C(4, cls(d, { inner: 34, outer: 30, provincial: 14, rural: 6 }), 40) },
  { id: 'motorist', name: 'Motorists', glyph: 'road', lean: [0.2, 0.2], w: { regional: 0.4, workers: 0.3 }, issues: ['transport', 'cost'], share: (d) => C(20, cls(d, { outer: 55, provincial: 52, rural: 60, inner: 28 }), 65) },
  { id: 'farmers', name: 'Farmers', glyph: 'wheat', lean: [0.4, 0.4], w: { regional: 1 }, issues: ['economy', 'climate'], share: (d) => C(0.3, Math.max(0, d.demo.agriculture) * 2.2, 30) },
  { id: 'migrant', name: 'Migrant Communities', glyph: 'globe', lean: [-0.1, -0.2], w: { lowIncome: 0.3, families: 0.3 }, issues: ['immigration', 'cost'], share: (d) => C(2, d.demo.bornOverseas * 0.9, 45) },
  { id: 'liberal', name: 'Social Liberals', glyph: 'scale', lean: [0.1, -0.9], w: {}, issues: ['integrity', 'climate'], share: (d) => C(5, 8 + d.demo.degree * 0.45 + cls(d, { inner: 5 }), 40) },
  { id: 'enviro', name: 'Environmentalists', glyph: 'leaf', lean: [-0.4, -0.5], w: { young: 0.2 }, issues: ['climate'], share: (d) => C(3, 5 + d.demo.degree * 0.3 + cls(d, { inner: 3 }), 25) },
  { id: 'socialist', name: 'Socialists', glyph: 'megaphone', lean: [-1, -0.4], w: { lowIncome: 0.4, workers: 0.4, business: -0.3 }, issues: ['wages', 'housing'], share: (d) => C(2, 4 + d.demo.renters * 0.15 + d.demo.degree * 0.12 + cls(d, { inner: 4, rural: -2 }), 20) },
  { id: 'patriot', name: 'Patriots', glyph: 'flag', lean: [0.2, 0.8], w: { regional: 0.2 }, issues: ['immigration', 'defence', 'crime'], share: (d) => C(3, 10 + cls(d, { rural: 8, provincial: 6, outer: 4 }) - d.demo.degree * 0.15 - d.demo.bornOverseas * 0.1, 30) },
  { id: 'conservative', name: 'Conservatives', glyph: 'shield', lean: [0.6, 0.8], w: { retirees: 0.2, business: 0.2 }, issues: ['crime', 'economy'], share: (d) => C(8, 22 + cls(d, { rural: 8, provincial: 5, outer: 2, inner: -4 }) - d.demo.degree * 0.2 + (d.demo.medianAge - 39) * 0.3, 40) },
  { id: 'religious', name: 'Religious', glyph: 'church', lean: [0.2, 0.9], w: { families: 0.3 }, issues: ['education', 'welfare'], share: (d) => C(6, 14 + d.demo.bornOverseas * 0.15 + cls(d, { rural: 5 }) - d.demo.degree * 0.1, 32) },
];
export const TYPE_BY_ID = Object.fromEntries(VOTER_TYPES.map((t) => [t.id, t]));

/** Each group's share of a seat (%). */
export function seatShares(d: SeatData): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of VOTER_TYPES) out[t.id] = Math.round(t.share(d) * 10) / 10;
  return out;
}
let avgCache: { jur: string; n: number; avg: Record<string, number> } | null = null;
/** The average share across the parliament's seats (%). */
export function avgShares(): Record<string, number> {
  const list = SEATS.filter((d) => !d.list && d.demo);
  if (avgCache && avgCache.jur === JUR.id && avgCache.n === list.length) return avgCache.avg;
  const avg: Record<string, number> = {};
  for (const t of VOTER_TYPES) avg[t.id] = list.reduce((a, d) => a + t.share(d), 0) / Math.max(1, list.length);
  avgCache = { jur: JUR.id, n: list.length, avg };
  return avg;
}

const govParty = (s: GameState) => s.parties[s.government.party];
/** How well a party's views fit a group (−1 … 1). */
export function alignment(t: VoterType, econ: number, social: number) {
  const d = Math.hypot(econ / 10 - t.lean[0], (social / 10 - t.lean[1]) * 0.8);
  return clamp(1 - d, -1, 1);
}
/** Where a group's mood settles with no news: closer to 50 the less it likes the government's views, nudged by the economy. */
function baseline(s: GameState, t: VoterType) {
  const gp = govParty(s);
  const e = s.national.economy;
  let b = 50 + (gp ? alignment(t, gp.econ, gp.social) : 0) * 14;
  const unemp = e.unemployment - 4.3;
  const infl = Math.max(0, e.inflation - 2.5);
  const realW = e.wages - e.inflation;
  if (['poor', 'unionist', 'youth', 'socialist'].includes(t.id)) b -= unemp * 4;
  if (['retired', 'poor', 'renters', 'parents', 'middle'].includes(t.id)) b -= infl * 3;
  if (['unionist', 'middle', 'stateEmp', 'commuter'].includes(t.id)) b += realW * 3;
  if (['capitalist', 'wealthy', 'selfEmp'].includes(t.id)) b += (e.growth - 2) * 3;
  if (t.id === 'renters' || t.id === 'youth') b -= (e.cashRate - 3.6) * 1.5;
  b += moodDrivers(s, t.id).reduce((a, x) => a + x.value, 0);
  return clamp(b, 10, 90);
}

// how each group feels about the jurisdiction's spending, taxes and budget: mood points for each
// 1% of GDP (or GSP) a program gains, a tax raises, or the budget runs in surplus
const SPEND_W: Record<string, Record<string, number>> = {
  health: { retired: 6, parents: 4, stateEmp: 4, poor: 4, conservative: -1 },
  education: { parents: 6, youth: 5, stateEmp: 5, liberal: 2 },
  social: { poor: 7, retired: 3, socialist: 4, conservative: -3, capitalist: -3, wealthy: -2 },
  ndis: { poor: 3, parents: 2 },
  housing: { renters: 7, youth: 4, poor: 4, socialist: 3, capitalist: -2 },
  transport: { commuter: 7, motorist: 4, unionist: 2 },
  infrastructure: { commuter: 5, motorist: 5, unionist: 3 },
  environment: { enviro: 8, youth: 3, liberal: 2, farmers: -2, motorist: -2 },
  justice: { conservative: 5, patriot: 4, retired: 3, liberal: -2 },
  defence: { patriot: 6, conservative: 4, socialist: -3 },
  regional: { farmers: 7, motorist: 2 },
  other: { selfEmp: 2, capitalist: 2 },
  swf: { capitalist: 2, retired: 1 },
  energy: { enviro: 4, unionist: 1 },
};
const TAX_ALL: Record<string, number> = { wealthy: -6, capitalist: -6, selfEmp: -5, middle: -4, conservative: -4, socialist: 2 };
const TAX_W: Record<string, Record<string, number>> = {
  payroll: { selfEmp: -6, unionist: -1 },
  income: { middle: -5, unionist: -3 },
  medicare: { middle: -3 },
  land: { capitalist: -5, retired: -3, renters: 2 },
  duty: { capitalist: -3, youth: -2, renters: -1 },
  gst: { poor: -5, retired: -3 },
  company: { capitalist: -6, selfEmp: -3, socialist: 3 },
  royalties: { farmers: -2 },
  fuel: { motorist: -6, farmers: -3 },
  motor: { motorist: -6, commuter: -1 },
  gambling: { religious: 2 },
};
const SPEND_NAME: Record<string, string> = { health: 'Health funding', education: 'Education funding', social: 'Welfare and family payments', ndis: 'Disability funding', housing: 'Housing funding', transport: 'Transport funding', infrastructure: 'Infrastructure funding', environment: 'Environment and energy funding', justice: 'Police and justice funding', defence: 'Defence funding', regional: 'Regional funding', other: 'Industry and other programs', swf: 'Wealth fund contributions', energy: 'Public energy' };
const TAX_NAME: Record<string, string> = { payroll: 'Payroll tax', income: 'Income tax', medicare: 'Medicare levy', land: 'Land tax', duty: 'Stamp duty', gst: 'GST', company: 'Company tax', royalties: 'Royalties', fuel: 'Fuel excise', motor: 'Motor vehicle taxes', gambling: 'Gambling taxes' };

let driverCache: { key: string; out: Record<string, { label: string; value: number }[]> } | null = null;
/** What the government's laws, taxes and budget are doing to a group's mood (points, + or −), biggest first. */
export function moodDrivers(s: GameState, typeId: string): { label: string; value: number }[] {
  const key = `${JUR.id}|${s.date}|${s.bills.length}|${(s.nation?.mods ?? []).length}|${Math.round(s.national.economy.budget * 10)}`;
  if (!driverCache || driverCache.key !== key) driverCache = { key, out: computeDrivers(s) };
  return driverCache.out[typeId] ?? [];
}
function computeDrivers(s: GameState) {
  const out: Record<string, { label: string; value: number }[]> = {};
  const push = (id: string, label: string, v: number) => {
    if (Math.abs(v) < 0.05) return;
    const list = (out[id] ??= []);
    const same = list.find((x) => x.label === label);
    if (same) same.value += v;
    else list.push({ label, value: v });
  };
  let gdp = 1;
  let LL: Record<string, number> = {};
  try {
    gdp = gdpNow(s) || JUR.gdp;
    LL = lawLines(s).lines;
  } catch {
    return out;
  }
  const F = 3;
  for (const [k, v] of Object.entries(LL)) {
    const [kind, id] = k.split(':');
    const pct = (Math.abs(v) / gdp) * 100;
    if (pct < 0.005) continue;
    if (kind === 'spend') {
      const more = v < 0 ? 1 : -1;
      const w = SPEND_W[id];
      if (w) for (const [t, x] of Object.entries(w)) push(t, `${SPEND_NAME[id] ?? 'Programs'} ${more > 0 ? 'up' : 'cut'}`, more * pct * x * F);
    } else if (kind === 'tax') {
      const more = v > 0 ? 1 : -1;
      const label = `${TAX_NAME[id] ?? 'Taxes'} ${more > 0 ? 'up' : 'down'}`;
      for (const [t, x] of Object.entries(TAX_W[id] ?? {})) push(t, label, more * pct * x * F);
      for (const [t, x] of Object.entries(TAX_ALL)) push(t, label, more * pct * x * F * 0.5);
    }
  }
  // focuses, decisions and projects that spend money: felt by those who get the help
  const adj = nationAdj(s);
  const ap = (adj.spending / gdp) * 100;
  if (Math.abs(ap) >= 0.005) for (const [t, x] of Object.entries({ poor: 3, parents: 2, commuter: 2, unionist: 2, capitalist: -2 })) push(t, 'Focuses, decisions and projects', ap * x * F);
  // the budget itself: surpluses please the fiscally careful, deficits worry them
  const bal = s.national.economy.budget;
  for (const [t, x] of Object.entries({ conservative: 3, capitalist: 3, wealthy: 2, retired: 1, selfEmp: 1, socialist: -1 })) push(t, bal >= 0 ? 'Budget in surplus' : 'Budget in deficit', bal * x);
  const debt = s.national.economy.debt ?? 34;
  const comfort = JUR.state ? 20 : 35;
  if (debt > comfort) for (const [t, x] of Object.entries({ conservative: -0.25, capitalist: -0.25, retired: -0.1 })) push(t, 'High public debt', (debt - comfort) * x);
  for (const id of Object.keys(out)) {
    for (const d of out[id]) d.value = clamp(d.value, -12, 12);
    out[id].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  }
  return out;
}

export function ensureVoters(s: GameState) {
  if (s.voters?.mood && Object.keys(s.voters.mood).length === VOTER_TYPES.length) return s.voters;
  const mood: Record<string, number> = { ...(s.voters?.mood ?? {}) };
  for (const t of VOTER_TYPES) mood[t.id] ??= Math.round(baseline(s, t) * 10) / 10;
  s.voters = { mood, hist: s.voters?.hist ?? [], log: s.voters?.log ?? [], courted: s.voters?.courted ?? {}, warmth: s.voters?.warmth ?? {} };
  return s.voters;
}

/** Weekly: moods drift to where the economy and the government's views put them; a line a month for the chart. */
export function votersWeekly(s: GameState, prevDate: string) {
  const v = ensureVoters(s);
  for (const t of VOTER_TYPES) v.mood[t.id] = clamp(v.mood[t.id] + (baseline(s, t) - v.mood[t.id]) * 0.015, 2, 98);
  // local goodwill from courting fades over a few months
  for (const seat of Object.values(v.warmth ?? {})) for (const k of Object.keys(seat)) seat[k] = Math.abs(seat[k]) < 0.1 ? 0 : seat[k] * 0.96;
  if (!v.hist.length || prevDate.slice(0, 7) !== s.date.slice(0, 7)) {
    v.hist.push({ date: s.date, mood: Object.fromEntries(Object.entries(v.mood).map(([k, x]) => [k, Math.round(x * 10) / 10])) });
    if (v.hist.length > 120) v.hist.splice(0, v.hist.length - 120);
  }
}

/** How a law lands with each group (mood points). */
export function lawReaction(b: Pick<Bill, 'effect' | 'issue'>): Record<string, number> {
  const fx = b.effect;
  const out: Record<string, number> = {};
  if (!fx) return out;
  for (const t of VOTER_TYPES) {
    let d = 0;
    for (const [gid, w] of Object.entries(t.w)) d += (fx.groups[gid as GroupId] ?? 0) * (w ?? 0) * 1.6;
    // a law that moves things the group's way (left or right, progressive or conservative)
    d += (fx.lean.econ * t.lean[0] + fx.lean.social * t.lean[1] * 0.8) * 3;
    if (t.issues?.includes(b.issue)) d *= 1.3;
    if (Math.abs(d) >= 0.05) out[t.id] = clamp(Math.round(d * 10) / 10, -8, 8);
  }
  return out;
}

/** A law has passed: groups react, and seats full of the groups it helps (or hurts) swing with them. */
export function votersReactToLaw(s: GameState, b: Bill) {
  const v = ensureVoters(s);
  const fx = lawReaction(b);
  if (!Object.keys(fx).length) return;
  const gov = b.government || b.party === s.government.party;
  for (const [id, d] of Object.entries(fx)) v.mood[id] = clamp(v.mood[id] + (gov ? d : d * 0.4), 2, 98);
  v.log.unshift({ date: s.date, title: b.title, fx });
  if (v.log.length > 30) v.log.length = 30;
  // local effect: the gap between this seat's mix and the average
  const avg = avgShares();
  for (const d of SEATS) {
    if (d.list || !d.demo) continue;
    const sh = seatShares(d);
    let local = 0;
    for (const [id, x] of Object.entries(fx)) local += ((sh[id] - avg[id]) / 100) * x * 0.5;
    if (Math.abs(local) > 0.02) {
      const st = s.seats[d.id];
      if (st) st.localSwing[b.party] = clamp((st.localSwing[b.party] ?? 0) + clamp(local, -0.8, 0.8), -6, 6);
    }
  }
}

/** A party's standing with a group (0–100): how well its views fit, and for the government, the group's mood. */
export function partySupport(s: GameState, typeId: string, party: string) {
  const t = TYPE_BY_ID[typeId];
  const p = s.parties[party];
  if (!t || !p) return 50;
  const mood = ensureVoters(s).mood[typeId] ?? 50;
  const gov = inGovernment(s, party);
  return clamp(50 + alignment(t, p.econ, p.social) * 26 + (gov ? (mood - 50) * 0.8 : -(mood - 50) * 0.35), 2, 98);
}

/** The groups in a seat, biggest first, with how they feel. */
export function seatVoters(s: GameState, seatId: string, party = player(s).party) {
  const d = SEAT_BY_ID[seatId];
  if (!d?.demo) return [];
  const v = ensureVoters(s);
  const sh = seatShares(d);
  const avg = avgShares();
  const past = v.hist.length > 3 ? v.hist[v.hist.length - 4].mood : undefined;
  const courted = v.courted?.[seatId] ?? {};
  return VOTER_TYPES.map((t) => ({
    t,
    share: sh[t.id],
    vsAvg: sh[t.id] - avg[t.id],
    mood: v.mood[t.id],
    trend: past ? v.mood[t.id] - (past[t.id] ?? v.mood[t.id]) : 0,
    local: party === player(s).party ? v.warmth?.[seatId]?.[t.id] ?? 0 : 0,
    support: clamp(partySupport(s, t.id, party) + (party === player(s).party ? v.warmth?.[seatId]?.[t.id] ?? 0 : 0), 2, 98),
    courted: courted[t.id],
  })).sort((a, b) => b.share - a.share);
}

/** Days before the same group in the same seat can be courted again. */
export const COURT_COOLDOWN = 28;
export const COURT_ENERGY = 6;
/** Court a group in a seat: a forum, a visit, a promise. Pays off in proportion to how many live there. */
export function courtVoters(s: GameState, seatId: string, typeId: string): string {
  const d = SEAT_BY_ID[seatId];
  const t = TYPE_BY_ID[typeId];
  if (!d || !t) return 'Nothing to court.';
  const v = ensureVoters(s);
  const last = v.courted?.[seatId]?.[typeId];
  if (last && (new Date(s.date).getTime() - new Date(last).getTime()) / 864e5 < COURT_COOLDOWN) return `You courted ${t.name.toLowerCase()} in ${d.name} recently: give it a few weeks.`;
  if (s.player.energy < COURT_ENERGY) return 'You are too tired.';
  s.player.energy -= COURT_ENERGY;
  const me = player(s);
  const share = t.share(d);
  const fit = (alignment(t, s.parties[me.party]?.econ ?? 0, s.parties[me.party]?.social ?? 0) + 1) / 2;
  // the more groups courted here this month, the less each new one adds
  const recent = Object.values(v.courted?.[seatId] ?? {}).filter((x) => (new Date(s.date).getTime() - new Date(x).getTime()) / 864e5 < COURT_COOLDOWN).length;
  const gain = ((share / 100) * (0.3 + fit * 0.5)) / (1 + recent * 0.5);
  const st = s.seats[seatId];
  if (st) st.localSwing[me.party] = clamp((st.localSwing[me.party] ?? 0) + gain, -6, 6);
  if (me.seatId === seatId) s.player.stats.localPopularity = clamp(s.player.stats.localPopularity + share / 15, 0, 100);
  ((v.courted ??= {})[seatId] ??= {})[typeId] = s.date;
  // the goodwill is local: how the group feels about the government is set by its policies, taxes and budget
  const warm = ((v.warmth ??= {})[seatId] ??= {});
  warm[typeId] = Math.min(12, (warm[typeId] ?? 0) + (3 + fit * 4) / (1 + recent * 0.5));
  const how = { retired: 'a morning tea at the RSL', parents: 'a forum at the local primary school', youth: 'a Q&A at the TAFE', renters: 'a renters’ forum', poor: 'a visit to the food bank', middle: 'a street-corner meeting', wealthy: 'a business breakfast', unionist: 'a visit to the depot with the union', selfEmp: 'a tradies’ breakfast', capitalist: 'a chamber of commerce lunch', stateEmp: 'a visit to the hospital and the school staffroom', commuter: 'a station door-knock at dawn', motorist: 'a stop at the servo', farmers: 'a field day', migrant: 'a community festival', liberal: 'a town hall on integrity', enviro: 'a tree-planting with the Landcare group', socialist: 'a housing rally', patriot: 'a service at the cenotaph', conservative: 'a Rotary dinner', religious: 'a visit to the parish' }[t.id] ?? 'a meeting';
  return `You courted ${t.name.toLowerCase()} in ${d.name} with ${how}. They are ${share.toFixed(0)}% of the electorate: ${partyName(s, me.party)} +${gain.toFixed(2)} locally, and +${(warm[typeId] ?? 0).toFixed(0)} goodwill with them here.`;
}
