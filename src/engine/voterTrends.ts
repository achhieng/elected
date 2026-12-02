// The Elected Times' "Voter Trends": how each group of voters split, estimated the way a newsroom
// does on election night. Each group starts from what surveys say about it (the young lean to the
// Greens, older voters to the Coalition, graduates to the Greens and teal independents, and so on),
// is pulled towards what the seats themselves show (places with more renters, graduates or migrants
// voting differently), and every split is then balanced so the groups add back up to the actual
// count. Areas and states are not estimates: they are the seats' own results added up.
import { SEAT_BY_ID } from './model';
import { blocOf } from '../data/parties';
import { VOTER_TYPES, alignment, type VoterType } from './voterTypes';
import type { GameState } from './types';

export type Shares = Record<string, number>;
export interface TrendRow {
  key: string;
  label: string;
  /** the group's share of all voters */
  weight: number;
  primary: Shares;
  /** estimated from the seats themselves, not modelled */
  counted?: boolean;
}
export interface TrendSection {
  title: string;
  rows: TrendRow[];
}
export interface SeatVote {
  id: string;
  /** primary (or electorate) vote shares by party, summing to 100 */
  pct: Record<string, number>;
  /** how many votes the seat has counted (the weight it carries) */
  votes: number;
}

type Mult = Partial<Record<string, number>>;
// how much more (or less) likely than the average voter each group is to back each bloc
const AU: Record<string, Mult> = {
  men: { ALP: 0.96, COAL: 1.06, GRN: 0.84, ONP: 1.25, IND: 0.95, OTH: 1.06 },
  women: { ALP: 1.04, COAL: 0.94, GRN: 1.15, ONP: 0.77, IND: 1.05, OTH: 0.94 },
  young: { ALP: 1.08, COAL: 0.62, GRN: 1.95, ONP: 0.85, IND: 0.95, OTH: 1.3 },
  mid: { ALP: 1.03, COAL: 0.95, GRN: 1.0, ONP: 1.1, IND: 1.05, OTH: 1.05 },
  old: { ALP: 0.92, COAL: 1.33, GRN: 0.42, ONP: 1.02, IND: 1.0, OTH: 0.75 },
  degree: { ALP: 1.0, COAL: 0.82, GRN: 1.55, ONP: 0.45, IND: 1.35, OTH: 0.8 },
  noDegree: { ALP: 1.0, COAL: 1.09, GRN: 0.73, ONP: 1.27, IND: 0.83, OTH: 1.1 },
  renters: { ALP: 1.12, COAL: 0.7, GRN: 1.6, ONP: 1.0, IND: 0.85, OTH: 1.15 },
  owners: { ALP: 0.95, COAL: 1.14, GRN: 0.73, ONP: 1.0, IND: 1.07, OTH: 0.93 },
  local: { ALP: 0.97, COAL: 1.04, GRN: 1.0, ONP: 1.15, IND: 1.0, OTH: 1.0 },
  overseas: { ALP: 1.07, COAL: 0.92, GRN: 1.0, ONP: 0.7, IND: 1.0, OTH: 1.0 },
};
// New Zealand's party vote
const NZ: Record<string, Mult> = {
  men: { ALP: 0.93, COAL: 1.05, GRN: 0.85, ONP: 1.12, ACTNZ: 1.2, TPM: 0.95, TOPNZ: 1.15, OTH: 1.05 },
  women: { ALP: 1.07, COAL: 0.95, GRN: 1.15, ONP: 0.88, ACTNZ: 0.8, TPM: 1.05, TOPNZ: 0.85, OTH: 0.95 },
  young: { ALP: 1.0, COAL: 0.7, GRN: 2.0, ONP: 0.6, ACTNZ: 1.1, TPM: 1.6, TOPNZ: 1.5, OTH: 1.2 },
  mid: { ALP: 1.02, COAL: 1.0, GRN: 0.95, ONP: 0.9, ACTNZ: 1.1, TPM: 1.0, TOPNZ: 1.0, OTH: 1.0 },
  old: { ALP: 0.97, COAL: 1.28, GRN: 0.4, ONP: 1.5, ACTNZ: 0.85, TPM: 0.55, TOPNZ: 0.6, OTH: 0.85 },
  degree: { ALP: 1.02, COAL: 0.9, GRN: 1.6, ONP: 0.5, ACTNZ: 1.05, TPM: 0.8, TOPNZ: 1.6, OTH: 0.8 },
  noDegree: { ALP: 0.99, COAL: 1.05, GRN: 0.7, ONP: 1.25, ACTNZ: 0.97, TPM: 1.1, TOPNZ: 0.7, OTH: 1.1 },
  renters: { ALP: 1.1, COAL: 0.72, GRN: 1.6, ONP: 0.95, ACTNZ: 0.85, TPM: 1.5, TOPNZ: 1.2, OTH: 1.1 },
  owners: { ALP: 0.95, COAL: 1.13, GRN: 0.72, ONP: 1.02, ACTNZ: 1.07, TPM: 0.75, TOPNZ: 0.9, OTH: 0.95 },
};

const norm = (s: Shares) => {
  const t = Object.values(s).reduce((a, b) => a + Math.max(0, b), 0) || 1;
  const o: Shares = {};
  for (const [k, v] of Object.entries(s)) o[k] = (Math.max(0, v) / t) * 100;
  return o;
};

/** Balance a set of groups (weights summing to 1) so their weighted split equals the national result. */
function rake(groups: { w: number; s: Shares }[], nat: Shares) {
  for (let it = 0; it < 12; it++) {
    for (const k of Object.keys(nat)) {
      const now = groups.reduce((a, gr) => a + gr.w * (gr.s[k] ?? 0), 0);
      if (now <= 0) continue;
      const f = nat[k] / now;
      for (const gr of groups) gr.s[k] = (gr.s[k] ?? 0) * f;
    }
    for (const gr of groups) gr.s = norm(gr.s);
  }
  return groups;
}

/** Seat-level evidence: a weighted regression of each bloc's vote on the share of a group in each seat. */
function ecological(seats: { pct: Shares; votes: number; x: number }[], blocs: string[]) {
  const W = seats.reduce((a, s) => a + s.votes, 0);
  if (W <= 0 || seats.length < 8) return null;
  const mx = seats.reduce((a, s) => a + s.votes * s.x, 0) / W;
  const vx = seats.reduce((a, s) => a + s.votes * (s.x - mx) ** 2, 0) / W;
  if (vx < 1e-4) return null;
  const inG: Shares = {};
  const outG: Shares = {};
  for (const b of blocs) {
    const my = seats.reduce((a, s) => a + s.votes * (s.pct[b] ?? 0), 0) / W;
    const cov = seats.reduce((a, s) => a + s.votes * (s.x - mx) * ((s.pct[b] ?? 0) - my), 0) / W;
    const slope = cov / vx;
    const a = my - slope * mx;
    // the group's own share (x = 1) and everyone else's (x = 0), kept within reason
    inG[b] = Math.min(my * 3, Math.max(my * 0.2, a + slope));
    outG[b] = Math.min(my * 3, Math.max(my * 0.2, a));
  }
  return { inG: norm(inG), outG: norm(outG) };
}

const byBloc = (g: GameState, pct: Record<string, number>) => {
  const o: Shares = {};
  for (const [p, v] of Object.entries(pct)) {
    const b = blocOf(p, g.parties);
    o[b] = (o[b] ?? 0) + v;
  }
  return o;
};

/**
 * The night's (or an election's) Voter Trends. `national` is the bloc vote to balance to (the
 * primary vote, or New Zealand's party vote); `seats` are the counted seats' results.
 */
export function voterTrends(g: GameState, national: Shares, seats: SeatVote[], nz: boolean, seatId?: string): TrendSection[] {
  const nat = norm(Object.fromEntries(Object.entries(national).filter(([, v]) => v > 0)));
  const blocs = Object.keys(nat);
  const M = nz ? NZ : AU;
  const withMult = (m: Mult) => norm(Object.fromEntries(blocs.map((b) => [b, nat[b] * (m[b] ?? 1)])));
  const sv = seats.map((s) => ({ ...s, bloc: byBloc(g, s.pct), demo: SEAT_BY_ID[s.id]?.demo }));
  const evidence = (fn: (d: NonNullable<(typeof sv)[number]['demo']>) => number) =>
    nz ? null : ecological(sv.filter((s) => s.demo && s.votes > 0).map((s) => ({ pct: s.bloc, votes: s.votes, x: fn(s.demo!) })), blocs);
  const blend = (prior: Shares, eco?: Shares) => (eco ? norm(Object.fromEntries(blocs.map((b) => [b, prior[b] * 0.55 + eco[b] * 0.45]))) : prior);
  const two = (a: [string, string, number, string, string?], b: [string, string, number, string, string?], eco: ReturnType<typeof ecological>) => {
    const ga = { w: a[2], s: blend(withMult(M[a[3]]), eco?.inG) };
    const gb = { w: b[2], s: blend(withMult(M[b[3]]), eco?.outG) };
    rake([ga, gb], nat);
    return [
      { key: a[0], label: a[1], weight: a[2], primary: ga.s },
      { key: b[0], label: b[1], weight: b[2], primary: gb.s },
    ];
  };
  const out: TrendSection[] = [{ title: '', rows: [{ key: 'all', label: 'All voters', weight: 1, primary: nat }] }];
  out.push({ title: 'Gender', rows: two(['men', 'Men', 0.49, 'men'], ['women', 'Women', 0.51, 'women'], null) });
  const ages = rake([{ w: 0.3, s: withMult(M.young) }, { w: 0.33, s: withMult(M.mid) }, { w: 0.37, s: withMult(M.old) }], nat);
  out.push({ title: 'Age', rows: [['18–34', 0], ['35–54', 1], ['55 and over', 2]].map(([l, i]) => ({ key: `age${i}`, label: l as string, weight: ages[i as number].w, primary: ages[i as number].s })) });
  out.push({ title: 'Education', rows: two(['degree', 'University degree', nz ? 0.3 : 0.33, 'degree'], ['noDegree', 'No degree', nz ? 0.7 : 0.67, 'noDegree'], evidence((d) => d.degree / 100)) });
  out.push({ title: 'Housing', rows: two(['renters', 'Renters', nz ? 0.35 : 0.31, 'renters'], ['owners', 'Homeowners', nz ? 0.65 : 0.69, 'owners'], evidence((d) => d.renters / 100)) });
  if (!nz) out.push({ title: 'Background', rows: two(['overseas', 'Born overseas', 0.34, 'overseas'], ['local', 'Born in Australia', 0.66, 'local'], evidence((d) => d.bornOverseas / 100)) });
  // the seats' own results, added up by kind of place
  const area = (key: (id: string) => string | undefined, labels: Record<string, string>, title: string) => {
    const acc: Record<string, { v: number; s: Shares }> = {};
    for (const s of sv) {
      const k = key(s.id);
      if (!k || !labels[k] || s.votes <= 0) continue;
      const a = (acc[k] = acc[k] ?? { v: 0, s: {} });
      a.v += s.votes;
      for (const [b, v] of Object.entries(s.bloc)) a.s[b] = (a.s[b] ?? 0) + v * s.votes;
    }
    const tot = Object.values(acc).reduce((a, x) => a + x.v, 0) || 1;
    const rows = Object.keys(labels)
      .filter((k) => acc[k])
      .map((k) => ({ key: k, label: labels[k], weight: acc[k].v / tot, primary: norm(acc[k].s), counted: true }));
    if (rows.length > 1) out.push({ title, rows });
  };
  // the game's voter groups, banner by banner: each estimated against everyone else, from what
  // surveys say about them (how well each party's views fit the group, and how the group feels about
  // the government) and from how seats with more of them voted
  if (!nz) {
    const counted = sv.filter((s) => s.demo && s.votes > 0);
    const W = counted.reduce((a, s) => a + s.votes, 0);
    for (const [title, ids] of GROUP_BANNERS) {
      const rows: TrendRow[] = [];
      for (const id of ids) {
        const t = VOTER_TYPES.find((x) => x.id === id);
        const one = seatId ? SEAT_BY_ID[seatId] : undefined;
        if (!t || (!W && !one?.demo)) continue;
        // one seat: the group's share there; the whole count: its share across the counted seats
        const w = one?.demo ? t.share(one) / 100 : counted.reduce((a, s) => a + s.votes * t.share(SEAT_BY_ID[s.id]), 0) / W / 100;
        if (w <= 0.005) continue;
        const eco = one ? null : ecological(counted.map((s) => ({ pct: s.bloc, votes: s.votes, x: t.share(SEAT_BY_ID[s.id]) / 100 })), blocs);
        // surveys first; how seats with more of the group voted is a light correction
        const soft = (prior: Shares, e?: Shares) => (e ? norm(Object.fromEntries(blocs.map((b) => [b, prior[b] * 0.8 + e[b] * 0.2]))) : prior);
        const ga = { w, s: soft(groupPrior(g, t, nat, blocs), eco?.inG) };
        const gb = { w: 1 - w, s: soft({ ...nat }, eco?.outG) };
        rake([ga, gb], nat);
        rows.push({ key: 'vg-' + id, label: t.name, weight: w, primary: ga.s });
      }
      if (rows.length) out.push({ title: `Voter groups: ${title}`, rows });
    }
  }
  if (nz) area((id) => (SEAT_BY_ID[id]?.state === 'MAO' ? 'mao' : 'gen'), { gen: 'General electorates', mao: 'Māori electorates' }, 'Electorate vote');
  else area((id) => SEAT_BY_ID[id]?.cls, { inner: 'Inner metropolitan', outer: 'Outer metropolitan', provincial: 'Provincial', rural: 'Rural' }, 'Where voters live');
  return out;
}

/** The game's voter groups, under the banners the results page shows them in. */
export const GROUP_BANNERS: [string, string[]][] = [
  ['Life stage', ['youth', 'parents', 'retired']],
  ['Money and work', ['poor', 'middle', 'wealthy', 'unionist', 'stateEmp', 'selfEmp', 'capitalist']],
  ['Getting around', ['commuter', 'motorist']],
  ['Community', ['migrant', 'religious', 'farmers']],
  ['Values', ['socialist', 'enviro', 'liberal', 'conservative', 'patriot']],
];

// how much more (or less) likely than the average voter each group is to back each bloc, from
// election surveys of Australian voters
const GROUP_MULT: Record<string, Mult> = {
  youth: { ALP: 1.08, COAL: 0.62, GRN: 1.95, ONP: 0.85, IND: 0.95, OTH: 1.3 },
  parents: { ALP: 1.02, COAL: 1.02, GRN: 0.95, ONP: 1.05, IND: 0.95, OTH: 1.05 },
  retired: { ALP: 0.9, COAL: 1.4, GRN: 0.35, ONP: 1.05, IND: 1.0, OTH: 0.75 },
  poor: { ALP: 1.15, COAL: 0.78, GRN: 1.0, ONP: 1.35, IND: 0.85, OTH: 1.15 },
  middle: { ALP: 1.0, COAL: 1.02, GRN: 0.95, ONP: 1.0, IND: 1.0, OTH: 1.0 },
  wealthy: { ALP: 0.78, COAL: 1.3, GRN: 1.0, ONP: 0.45, IND: 1.6, OTH: 0.8 },
  unionist: { ALP: 1.45, COAL: 0.6, GRN: 1.05, ONP: 1.0, IND: 0.8, OTH: 0.9 },
  stateEmp: { ALP: 1.25, COAL: 0.72, GRN: 1.35, ONP: 0.6, IND: 1.1, OTH: 0.8 },
  selfEmp: { ALP: 0.82, COAL: 1.3, GRN: 0.75, ONP: 1.15, IND: 1.0, OTH: 1.15 },
  capitalist: { ALP: 0.75, COAL: 1.45, GRN: 0.7, ONP: 0.7, IND: 1.2, OTH: 0.9 },
  commuter: { ALP: 1.08, COAL: 0.88, GRN: 1.3, ONP: 0.85, IND: 1.05, OTH: 0.95 },
  motorist: { ALP: 0.97, COAL: 1.08, GRN: 0.7, ONP: 1.25, IND: 0.95, OTH: 1.1 },
  migrant: { ALP: 1.12, COAL: 0.95, GRN: 0.9, ONP: 0.55, IND: 0.95, OTH: 1.0 },
  religious: { ALP: 0.92, COAL: 1.3, GRN: 0.5, ONP: 1.1, IND: 0.8, OTH: 1.5 },
  farmers: { ALP: 0.55, COAL: 1.65, GRN: 0.45, ONP: 1.4, IND: 1.1, OTH: 1.3 },
  socialist: { ALP: 1.3, COAL: 0.25, GRN: 2.6, ONP: 0.4, IND: 0.8, OTH: 1.0 },
  enviro: { ALP: 0.95, COAL: 0.45, GRN: 3.0, ONP: 0.3, IND: 1.4, OTH: 0.9 },
  liberal: { ALP: 1.05, COAL: 0.8, GRN: 1.7, ONP: 0.35, IND: 1.6, OTH: 0.8 },
  conservative: { ALP: 0.65, COAL: 1.65, GRN: 0.25, ONP: 1.5, IND: 0.8, OTH: 1.2 },
  patriot: { ALP: 0.75, COAL: 1.3, GRN: 0.25, ONP: 2.4, IND: 0.8, OTH: 1.4 },
};

/** A group's lean towards one party (or bloc): what surveys say, moved by how far the party's views
 *  now fit the group, and for the government by how the group feels about the government. */
function groupMult(g: GameState, t: VoterType, key: string) {
  const bloc = blocOf(key, g.parties);
  const base = GROUP_MULT[t.id]?.[bloc] ?? GROUP_MULT[t.id]?.[key] ?? 1;
  const p = g.parties[key === 'COAL' ? 'LIB' : key];
  let m = base;
  if (p && key !== 'IND' && key !== 'OTH' && p.bloc !== 'independent') m *= Math.exp(alignment(t, p.econ ?? 0, p.social ?? 0) * 0.3);
  const govBloc = blocOf(g.government.party, g.parties);
  if (bloc === govBloc) m *= Math.exp((((g.voters?.mood?.[t.id] ?? 50) - 50) / 50) * 0.35);
  return m;
}

function groupPrior(g: GameState, t: VoterType, nat: Shares, blocs: string[]): Shares {
  return norm(Object.fromEntries(blocs.map((b) => [b, nat[b] * groupMult(g, t, b)])));
}

/** One seat's voter groups: their size there, and how each split, balanced to the seat's own result. */
export function seatGroupTrends(g: GameState, seatId: string, pct: Record<string, number>) {
  const d = SEAT_BY_ID[seatId];
  if (!d?.demo) return [];
  const seat = norm(Object.fromEntries(Object.entries(pct).filter(([, v]) => v > 0)));
  const parties = Object.keys(seat);
  return VOTER_TYPES.map((t) => {
    const w = t.share(d) / 100;
    // the parties themselves (a seat's contest is between candidates, not blocs)
    const prior: Shares = Object.fromEntries(parties.map((k) => [k, seat[k] * groupMult(g, t, k)]));
    const ga = { w, s: norm(prior) };
    const gb = { w: 1 - w, s: { ...seat } };
    rake([ga, gb], seat);
    return { t, share: w * 100, primary: ga.s };
  });
}
