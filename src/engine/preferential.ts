// Preferential (instant-runoff) counting for single-member seats.
// Votes are counted at party level: when a candidate is excluded, their ballots
// are distributed to the remaining candidates according to preference-flow weights
// (how-to-vote cards plus leakage). Full preferential by default; optional
// preferential (NSW state) can exhaust a share of ballots at each transfer.

export interface Cand {
  id: string; // candidate key (usually party code, e.g. 'ALP', 'IND')
  party: string;
  votes: number;
}

export type FlowFn = ((from: string, to: string) => number) & {
  /** Where an excluded party's votes go given exactly who is left, when known (shares, any scale). */
  set?: (from: string, to: string[]) => number[] | undefined;
};

export interface IrvRound {
  counts: Record<string, number>;
  excluded?: string;
  exhausted: number;
}

export interface IrvResult {
  winner: string;
  rounds: IrvRound[];
  final: { id: string; party: string; votes: number; pct: number }[]; // last two standing
  exhausted: number;
}

export interface IrvOptions {
  optional?: boolean; // optional preferential voting
  exhaustRate?: (from: string) => number; // share exhausting at each transfer (optional only)
  stopAtTwo?: boolean; // always count down to two candidates (AEC 2CP) - default true
  keep?: [string, string]; // force these two to be the final pair (2PP / notional 2CP)
}

/** Distribute `amount` of ballots from `from` among remaining candidates. */
function distribute(from: Cand, remaining: Cand[], flow: FlowFn): Record<string, number> {
  const known = flow.set?.(from.party, remaining.map((c) => c.party));
  const weights = (known ?? remaining.map((c) => flow(from.party, c.party))).map((w) => Math.max(0.0001, w));
  const total = weights.reduce((a, b) => a + b, 0);
  const out: Record<string, number> = {};
  remaining.forEach((c, i) => (out[c.id] = (from.votes * weights[i]) / total));
  return out;
}

export function runIrv(cands: Cand[], flow: FlowFn, opts: IrvOptions = {}): IrvResult {
  let live = cands.filter((c) => c.votes > 0).map((c) => ({ ...c }));
  if (live.length === 0) throw new Error('no candidates');
  if (opts.keep) {
    for (const k of opts.keep) if (!live.find((c) => c.id === k)) live.push({ id: k, party: k, votes: 0 });
  }
  const rounds: IrvRound[] = [];
  let exhausted = 0;
  const total = () => live.reduce((a, c) => a + c.votes, 0);
  const snapshot = (excluded?: string): IrvRound => ({
    counts: Object.fromEntries(live.map((c) => [c.id, c.votes])),
    excluded,
    exhausted,
  });
  rounds.push(snapshot());
  while (live.length > 2) {
    const t = total();
    // without a forced pair, stop when someone has an absolute majority and we
    // are not required to go to the last two
    if (opts.stopAtTwo === false && !opts.keep) {
      const top = live.reduce((a, b) => (a.votes >= b.votes ? a : b));
      if (top.votes > t / 2) break;
    }
    const candidatesForExclusion = opts.keep ? live.filter((c) => !opts.keep!.includes(c.id)) : live;
    // lowest first; ties broken by id for determinism
    const lowest = candidatesForExclusion.reduce((a, b) => (b.votes < a.votes || (b.votes === a.votes && b.id > a.id) ? b : a));
    live = live.filter((c) => c.id !== lowest.id);
    let pool = lowest.votes;
    if (opts.optional) {
      const rate = opts.exhaustRate ? opts.exhaustRate(lowest.party) : 0.4;
      exhausted += pool * rate;
      pool *= 1 - rate;
    }
    const shares = distribute({ ...lowest, votes: pool }, live, flow);
    for (const c of live) c.votes += shares[c.id] || 0;
    rounds.push(snapshot(lowest.id));
  }
  const t = total();
  const final = live
    .map((c) => ({ id: c.id, party: c.party, votes: c.votes, pct: t > 0 ? (c.votes / t) * 100 : 0 }))
    .sort((a, b) => b.votes - a.votes);
  return { winner: final[0].id, rounds, final, exhausted };
}

/** Two-candidate preferred between a forced pair (e.g. ALP vs Coalition 2PP). */
export function twoCandidate(cands: Cand[], pair: [string, string], flow: FlowFn) {
  const r = runIrv(cands, flow, { keep: pair });
  const a = r.final.find((f) => f.id === pair[0])!;
  return a ? a.pct : 50;
}

// ---------------------------------------------------------------------------
// Preference-flow affinities between party groups. Calibrated loosely on the
// AEC 2025 two-party-preferred flows (e.g. Greens ~85% to Labor, One Nation
// ~75% to the Coalition). Seat-level calibration offsets correct the rest.

type Group = 'ALP' | 'COAL' | 'GRN' | 'ONP' | 'IND' | 'KAP' | 'CA' | 'OTH' | 'RMIN' | 'LMIN';

/** How each minor party's voters tend to direct preferences. */
/** Right-wing minor parties preference each other first, then One Nation and the Coalition;
 *  left-wing minor parties each other, then the Greens and Labor. */
const MINOR_GROUP: Record<string, Group> = { TOP: 'RMIN', FF: 'RMIN', PF: 'RMIN', ACP: 'RMIN', SFF: 'RMIN', LBT: 'RMIN', CIT: 'RMIN', SOC: 'LMIN', VS: 'LMIN', AJP: 'LMIN', LCA: 'LMIN' };

export function groupOf(party: string, bloc?: string, pos?: { econ: number; social: number }): Group {
  if (party === 'ALP') return 'ALP';
  if (MINOR_GROUP[party]) return MINOR_GROUP[party];
  // new and renamed parties: placed by where they stand
  if (pos && !['LIB', 'LNP', 'NAT', 'CLP', 'GRN', 'ONP', 'IND', 'KAP', 'CA', 'OTH'].includes(party) && bloc !== 'labor' && bloc !== 'coalition' && bloc !== 'greens') {
    const lean = pos.econ * 0.6 + pos.social * 0.4;
    if (lean > 2.5) return 'RMIN';
    if (lean < -2.5) return 'LMIN';
  }
  if (['LIB', 'LNP', 'NAT', 'CLP'].includes(party)) return 'COAL';
  if (party === 'GRN' || party === 'ONP' || party === 'IND' || party === 'KAP' || party === 'CA' || party === 'OTH') return party as Group;
  switch (bloc) {
    case 'labor':
      return 'ALP';
    case 'coalition':
      return 'COAL';
    case 'greens':
      return 'GRN';
    case 'right':
      return 'RMIN';
    case 'centre':
      return 'CA';
    case 'independent':
      return 'IND';
    default:
      return 'OTH';
  }
}

const AFF: Record<Group, Partial<Record<Group, number>>> = {
  GRN: { LMIN: 9, ALP: 8.5, IND: 6, COAL: 1.4, ONP: 0.2, RMIN: 0.25, KAP: 0.6, CA: 3, OTH: 1 },
  LMIN: { LMIN: 9, GRN: 8, ALP: 4.5, IND: 3, CA: 2, OTH: 1.5, COAL: 1.1, KAP: 0.5, ONP: 0.25, RMIN: 0.3 },
  ONP: { RMIN: 7.5, KAP: 7, COAL: 6.5, ALP: 2.0, IND: 1.8, GRN: 0.3, LMIN: 0.3, CA: 1.4, OTH: 2.5 },
  RMIN: { RMIN: 9, ONP: 8, KAP: 7, COAL: 6, IND: 1.8, CA: 1.2, OTH: 1.5, ALP: 1.4, GRN: 0.25, LMIN: 0.3 },
  IND: { ALP: 4.5, COAL: 3.6, GRN: 4, ONP: 0.8, OTH: 1, KAP: 1, CA: 2, IND: 3, LMIN: 2, RMIN: 1 },
  OTH: { COAL: 4.4, ALP: 3.2, GRN: 1.6, ONP: 3.2, IND: 2.2, KAP: 2, CA: 2, OTH: 2, LMIN: 1.8, RMIN: 2.6 },
  ALP: { GRN: 7, IND: 6, COAL: 2, ONP: 0.6, CA: 5, KAP: 1.5, OTH: 1.5, LMIN: 4, RMIN: 0.8 },
  COAL: { COAL: 8, ONP: 3, IND: 3, ALP: 2.4, GRN: 0.8, KAP: 3, CA: 2.5, OTH: 2, RMIN: 3.2, LMIN: 0.6 },
  KAP: { COAL: 5, ONP: 5.5, RMIN: 5.5, ALP: 2.5, IND: 2, GRN: 0.5, CA: 1, OTH: 2, LMIN: 0.4 },
  CA: { ALP: 4, COAL: 3, GRN: 3, IND: 3, ONP: 0.8, KAP: 1, OTH: 1, LMIN: 1.5, RMIN: 1 },
};

/**
 * Real two-party-preferred flows: the share of each party's preferences that reached Labor
 * rather than the Coalition at the 2025 federal election (AEC, national House TPP flows).
 * Every exclusion splits a party's votes between Labor and the Coalition in this ratio.
 */
export const REAL_TPP_FLOW: Record<string, number> = {
  GRN: 88.19, CA: 60.67, KAP: 37.48, IND: 67.15, ONP: 25.5, TOP: 36.19, FF: 35.02, LBT: 27.46, LCA: 60.99, CIT: 55.77, PF: 22.14,
  AJP: 66.02, ACP: 24.69, SFF: 42.26, SOC: 87.84, VS: 87.84, OTH: 49.82, LIB: 12.47, NAT: 18.97, LNP: 12.47, CLP: 12.47,
};
const REAL_GROUP_FLOW: Partial<Record<Group, number>> = { RMIN: 30, LMIN: 75, OTH: 49.82, IND: 67.15, CA: 60.67, KAP: 37.48, ONP: 25.5, GRN: 88.19 };

/**
 * Measured preference flows, by who is excluded and exactly who remains (the calibration set
 * behind the polling graphs). Groups: C Coalition, G Greens, L Labor, N One Nation,
 * OL other left-leaning, OR other right-leaning. Shares are percentages of the excluded vote.
 */
type FlowGroup = 'C' | 'G' | 'L' | 'N' | 'OL' | 'OR';
const FG_ORDER: FlowGroup[] = ['C', 'G', 'L', 'N', 'OL', 'OR'];
const MEASURED: [FlowGroup, string, Partial<Record<FlowGroup, number>>][] = [
  ['C', 'L N', { N: 65.6, L: 34.4 }],
  ['G', 'L N', { L: 79.9, N: 20.1 }],
  ['L', 'C N', { C: 71.5, N: 28.5 }],
  ['C', 'G L N', { N: 52.5, L: 28.4, G: 19.2 }],
  ['L', 'C N OL', { OL: 66.5, C: 19.7, N: 13.8 }],
  ['L', 'C N OR', { OR: 48.8, C: 30.3, N: 20.9 }],
  ['N', 'C G L', { C: 61.9, G: 19.9, L: 18.2 }],
  ['OR', 'C G L N', { N: 48.4, C: 21.1, G: 15.7, L: 14.8 }],
  ['OR', 'C G L N OL', { N: 43.1, C: 20.2, OL: 16.6, L: 10.9, G: 9.1 }],
  ['OR', 'C G L N OR', { N: 37.1, OR: 22.1, C: 17.8, L: 12.2, G: 10.8 }],
  ['OR', 'C G L N OL OR', { N: 35.8, C: 17.4, OR: 16.4, OL: 13.2, L: 9.6, G: 7.6 }],
  ['OL', 'C G L N', { G: 35.8, L: 26.0, N: 23.3, C: 14.9 }],
  ['N', 'C G L OL', { C: 56.7, OL: 25.8, L: 10.0, G: 7.6 }],
  ['OR', 'C G L N OL OR OR', { OR: 31.2, N: 25.3, C: 15.2, OL: 11.2, L: 9.5, G: 7.6 }],
  ['N', 'C L', { C: 69.9, L: 30.1 }],
  ['G', 'C L OL', { OL: 50.3, L: 42.4, C: 7.3 }],
  ['G', 'C L N', { L: 69.4, C: 15.4, N: 15.2 }],
  ['OR', 'C G L N OR OR', { OR: 37.1, N: 25.7, C: 16.2, G: 10.7, L: 10.2 }],
  ['OL', 'C G L N OR OR', { G: 35.3, OR: 26.9, L: 19.7, N: 9.8, C: 8.3 }],
  ['OR', 'C G L N OL OL OR', { N: 38.5, OL: 22.0, C: 15.6, OR: 13.2, L: 6.4, G: 4.3 }],
  ['OL', 'C G L N OL', { G: 27.0, OL: 24.0, L: 19.2, N: 17.8, C: 12.0 }],
  ['L', 'C OL', { OL: 75.8, C: 24.2 }],
  ['OL', 'C G L N OR', { G: 33.4, L: 23.3, N: 17.0, OR: 15.6, C: 10.7 }],
  ['OR', 'C G L N OL OL', { N: 38.6, OL: 26.1, C: 20.5, L: 9.4, G: 5.4 }],
];
const MEASURED_MAP = new Map(MEASURED.map(([f, rest, sh]) => [`${f}>${rest}`, sh]));
export const MEASURED_FLOWS = MEASURED;

function flowGroup(party: string, info: PartyInfo): FlowGroup {
  const pos = info.econ !== undefined ? { econ: info.econ, social: info.social ?? 0 } : undefined;
  const g = groupOf(party, info.bloc, pos);
  switch (g) {
    case 'COAL':
      return 'C';
    case 'ALP':
      return 'L';
    case 'GRN':
      return 'G';
    case 'ONP':
      return 'N';
    case 'LMIN':
    case 'CA':
      return 'OL';
    case 'IND':
      return pos && pos.econ * 0.6 + pos.social * 0.4 > 0.5 ? 'OR' : 'OL';
    default:
      return 'OR';
  }
}

export interface PartyInfo {
  bloc?: string;
  econ?: number;
  social?: number;
  /** a new party's own split of preferences between Labor and the Coalition (% to Labor) */
  prefTpp?: number;
  /** a new party's how-to-vote card: the other parties in order */
  prefOrder?: string[];
}

/** How much a how-to-vote card shifts a party's preferences: first on the card draws the most. */
export function cardWeight(order: string[] | undefined, to: string) {
  if (!order?.length) return 1;
  const i = order.indexOf(to);
  if (i < 0) return 0.8;
  return 1.6 - (1.0 * i) / Math.max(1, order.length - 1);
}

/** Preference flows: group affinities, nudged by how close two parties stand. */
export function makeFlow(info: (p: string) => PartyInfo | string | undefined = () => undefined, deals: Record<string, Record<string, number>> = {}): FlowFn {
  const get = (p: string): PartyInfo => {
    const x = info(p);
    return typeof x === 'string' ? { bloc: x } : x ?? {};
  };
  const pair: FlowFn = (from, to) => {
    const a = get(from);
    const b = get(to);
    const pa = a.econ !== undefined ? { econ: a.econ, social: a.social ?? 0 } : undefined;
    const pb = b.econ !== undefined ? { econ: b.econ, social: b.social ?? 0 } : undefined;
    const g1 = groupOf(from, a.bloc, pa);
    const g2 = groupOf(to, b.bloc, pb);
    let w = AFF[g1]?.[g2] ?? 1;
    // hold the Labor/Coalition split of this party's preferences to the real 2025 flow
    if ((g2 === 'ALP' || g2 === 'COAL') && g1 !== 'ALP') {
      const real = (a.prefTpp ?? REAL_TPP_FLOW[from] ?? REAL_GROUP_FLOW[g1]) as number | undefined;
      const aA = AFF[g1]?.ALP;
      const aC = AFF[g1]?.COAL;
      if (real !== undefined && aA && aC) w *= g2 === 'ALP' ? ((aA + aC) * (real / 100)) / aA : ((aA + aC) * (1 - real / 100)) / aC;
    }
    // within a camp, closer parties come first
    if (pa && pb) w *= 0.85 + 0.3 * Math.exp(-(Math.abs(pa.econ - pb.econ) + Math.abs(pa.social - pb.social)) / 8);
    // a new party's how-to-vote card (the Labor/Coalition split is already in its prefTpp)
    if (a.prefOrder && g2 !== 'ALP' && g2 !== 'COAL') w *= cardWeight(a.prefOrder, to);
    const d = deals[from]?.[to];
    if (d) w *= d; // preference deals / how-to-vote card changes
    return w;
  };
  pair.set = (from, to) => {
    // a new party's voters follow its own card, not the measured flows of the old parties
    if (get(from).prefOrder || get(from).prefTpp !== undefined) return undefined;
    const g1 = flowGroup(from, get(from));
    const gs = to.map((p) => flowGroup(p, get(p)));
    const key = `${g1}>${[...gs].sort((x, y) => FG_ORDER.indexOf(x) - FG_ORDER.indexOf(y)).join(' ')}`;
    const shares = MEASURED_MAP.get(key);
    if (!shares) return undefined;
    // a group's share is split among its members by how close they stand (the pairwise flow)
    const w = to.map((p) => pair(from, p) / (deals[from]?.[p] || 1));
    return to.map((p, i) => {
      const peers = gs.map((g, j) => (g === gs[i] ? j : -1)).filter((j) => j >= 0);
      const tot = peers.reduce((a, j) => a + w[j], 0) || 1;
      return (shares[gs[i]] ?? 0) * (w[i] / tot) * (deals[from]?.[p] || 1);
    });
  };
  return pair;
}

export const defaultFlow = makeFlow();

// ---------------------------------------------------------------------------
// How-to-vote cards. A party's card is not just its voters' flows sorted: parties number
// the ballot in ideological tiers (their own camp first, the far side last) and order
// parties within a tier by how close they stand.

const OTHER_RIGHT: Group[] = ['ONP', 'KAP', 'RMIN'];
const CENTRE: Group[] = ['IND', 'CA', 'OTH'];
const OTHER_LEFT: Group[] = ['GRN', 'LMIN'];
const TIERS: Record<Group, Group[][]> = {
  RMIN: [['RMIN'], ['ONP', 'KAP'], ['COAL'], CENTRE, ['ALP'], OTHER_LEFT],
  ONP: [['RMIN', 'KAP'], ['COAL'], CENTRE, ['ALP'], OTHER_LEFT],
  KAP: [['ONP', 'RMIN'], ['COAL'], CENTRE, ['ALP'], OTHER_LEFT],
  COAL: [['COAL'], OTHER_RIGHT, CENTRE, ['ALP'], OTHER_LEFT],
  ALP: [['GRN'], ['LMIN'], CENTRE, ['COAL'], OTHER_RIGHT],
  GRN: [['LMIN'], ['ALP'], CENTRE, ['COAL'], OTHER_RIGHT],
  LMIN: [['LMIN'], ['GRN'], ['ALP'], CENTRE, ['COAL'], OTHER_RIGHT],
  IND: [],
  CA: [],
  OTH: [],
};

/** The order a party numbers the other candidates on its how-to-vote card (best first). */
export function htvOrder(
  from: string,
  others: string[],
  info: (p: string) => PartyInfo | string | undefined = () => undefined,
  deals: Record<string, Record<string, number>> = {},
): string[] {
  const get = (p: string): PartyInfo => {
    const x = info(p);
    return typeof x === 'string' ? { bloc: x } : x ?? {};
  };
  const pos = (i: PartyInfo) => (i.econ !== undefined ? { econ: i.econ, social: i.social ?? 0 } : undefined);
  const a = get(from);
  const pa = pos(a);
  const g1 = groupOf(from, a.bloc, pa);
  const flow = makeFlow(info, deals);
  // a party that has set its own card numbers the ballot in that order
  if (a.prefOrder?.length) {
    const ord = a.prefOrder;
    const rank = (p: string) => (ord.includes(p) ? ord.indexOf(p) : ord.length + 1);
    return [...others].sort((x, y) => rank(x) - rank(y) || flow(from, y) - flow(from, x));
  }
  const tiers = TIERS[g1];
  const rows = others.map((p) => {
    const b = get(p);
    const pb = pos(b);
    const g2 = groupOf(p, b.bloc, pb);
    let tier = tiers.length ? tiers.findIndex((t) => t.includes(g2)) : 0;
    if (tier < 0) tier = tiers.length;
    // a preference deal lifts a party a tier; a falling-out drops it one
    const d = deals[from]?.[p];
    if (d && d > 1.1) tier -= 1;
    if (d && d < 0.9) tier += 1;
    const dist = pa && pb ? Math.abs(pa.econ - pb.econ) + Math.abs(pa.social - pb.social) : Infinity;
    return { p, tier, dist, w: flow(from, p) };
  });
  rows.sort((x, y) => x.tier - y.tier || (isFinite(x.dist) && isFinite(y.dist) ? x.dist - y.dist : 0) || y.w - x.w || (x.p < y.p ? -1 : 1));
  return rows.map((r) => r.p);
}

// ---------------------------------------------------------------------------
// The distribution of preferences, step by step, for display.

export interface PrefRow {
  party: string;
  pct: number;
  /** change since the previous round (percentage points) */
  delta: number;
  /** excluded at the end of this round */
  out?: boolean;
}
export interface PrefStep {
  /** the party excluded before this round (undefined for first preferences) */
  excluded?: string;
  /** share of the vote it held, now redistributed */
  moved: number;
  rows: PrefRow[];
  final: boolean;
}

/** Turn a count's rounds into steps; the final step uses the published 2CP when given. */
export function prefSteps(rounds: { counts: Record<string, number>; excluded?: string }[], tcp?: { party: string; pct: number }[]): PrefStep[] {
  if (!rounds.length) return [];
  const total = (c: Record<string, number>) => Object.values(c).reduce((a, b) => a + b, 0) || 1;
  const pct = rounds.map((r) => Object.fromEntries(Object.entries(r.counts).map(([p, v]) => [p, (v / total(r.counts)) * 100])));
  const last = rounds.length - 1;
  if (tcp && tcp.length === 2 && Object.keys(pct[last]).length === 2 && tcp.every((t) => t.party in pct[last])) {
    for (const t of tcp) pct[last][t.party] = t.pct;
  }
  return rounds.map((r, i) => {
    const prev = i > 0 ? pct[i - 1] : undefined;
    const next = rounds[i + 1]?.excluded;
    const rows = Object.entries(pct[i])
      .map(([party, v]) => ({ party, pct: v, delta: prev ? v - (prev[party] ?? 0) : 0, out: party === next }))
      .sort((a, b) => b.pct - a.pct);
    return { excluded: r.excluded, moved: prev && r.excluded ? prev[r.excluded] ?? 0 : 0, rows, final: i === last };
  });
}
