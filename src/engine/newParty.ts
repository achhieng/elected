// New parties founded in the game (a breakaway, or the player's own): where they stand, which
// seats suit them, how their voters preference, what they poll at launch, and how they are
// polled from then on as a series of their own rather than inside "Others".
import { syncMmpBlocs } from './mmp';
import { BLOCS, DEFAULT_PARTIES, ISSUES, OWN_POLL, OWN_TPP, blocOf, isCoalition, type Party, type PollBloc } from '../data/parties';
import { htvOrder } from './preferential';
import { protectNames } from './terms';
import type { GameState, SeatData } from './types';

export interface Direction {
  id: string;
  name: string;
  blurb: string;
  econ: number;
  social: number;
  /** how its vote runs by seat type */
  cls: Record<string, number>;
  /** the issues it is naturally strong on */
  issues: Record<string, number>;
}

/** Political directions a new party can take: a starting point the player then fine-tunes. */
export const DIRECTIONS: Direction[] = [
  { id: 'socialist', name: 'Democratic Socialist', blurb: 'Public ownership, renters and workers first, tax the top end.', econ: -8, social: -6, cls: { inner: 1.7, outer: 1, provincial: 0.6, rural: 0.4 }, issues: { welfare: 0.9, housing: 0.9, economy: -0.2, health: 0.8 } },
  { id: 'progressive', name: 'Progressive', blurb: 'Climate action, integrity, social reform and a fairer go.', econ: -4, social: -7, cls: { inner: 1.6, outer: 0.9, provincial: 0.75, rural: 0.55 }, issues: { climate: 0.9, education: 0.7, health: 0.6 } },
  { id: 'labour', name: 'Traditional Labour', blurb: 'Jobs, wages, unions and manufacturing, socially cautious.', econ: -5, social: 1, cls: { inner: 0.8, outer: 1.3, provincial: 1.2, rural: 0.8 }, issues: { economy: 0.7, welfare: 0.6, transport: 0.5 } },
  { id: 'centrist', name: 'Centrist', blurb: 'Evidence over ideology, budget discipline with a social conscience.', econ: 0, social: -1, cls: { inner: 1.15, outer: 1.05, provincial: 0.95, rural: 0.8 }, issues: { economy: 0.6, health: 0.5, education: 0.5 } },
  { id: 'teal', name: 'Liberal Independent ("Teal")', blurb: 'Small-l liberal: climate, integrity and fiscal responsibility.', econ: 2, social: -5, cls: { inner: 1.7, outer: 0.85, provincial: 0.7, rural: 0.55 }, issues: { climate: 0.8, economy: 0.6 } },
  { id: 'conservative', name: 'Conservative', blurb: 'Family, faith, tradition, strong borders and lower taxes.', econ: 5, social: 6, cls: { inner: 0.6, outer: 1.15, provincial: 1.15, rural: 1.2 }, issues: { crime: 0.7, defence: 0.7, immigration: -0.5, economy: 0.6 } },
  { id: 'populist', name: 'Populist Right', blurb: 'Cost of living, cut migration, the elites have let you down.', econ: 1, social: 7, cls: { inner: 0.45, outer: 1.25, provincial: 1.3, rural: 1.25 }, issues: { immigration: -0.9, crime: 0.8, economy: 0.4 } },
  { id: 'libertarian', name: 'Libertarian', blurb: 'Smaller government, lower taxes, personal freedom.', econ: 8, social: -2, cls: { inner: 1.1, outer: 1.1, provincial: 0.9, rural: 0.85 }, issues: { economy: 0.9, welfare: -0.6 } },
  { id: 'regional', name: 'Regional & Agrarian', blurb: 'The bush first: farmers, water, roads and regional services.', econ: 2, social: 4, cls: { inner: 0.25, outer: 0.6, provincial: 1.5, rural: 2.1 }, issues: { transport: 0.8, economy: 0.6, health: 0.5 } },
];
export const directionOf = (id?: string) => DIRECTIONS.find((d) => d.id === id);

/** Where each poll bloc stands, in party units (−10 left … +10 right). */
const BLOC_POS: Record<string, { econ: number; social: number }> = Object.fromEntries(
  [['ALP', -3, -3], ['COAL', 5, 4], ['GRN', -7, -8], ['ONP', 2, 8], ['IND', 0, -2], ['OTH', 1, 1], ['ACTNZ', 7, 1], ['TPM', -6, -5], ['TOPNZ', -1, -5]].map(([k, e, so]) => [k, { econ: e as number, social: so as number }]),
);

// ---------------------------------------------------------------------------- polling

/** Every series the pollsters ask about: the fixed blocs, then any new party polled in its own right. */
export function pollKeys(s: Pick<GameState, 'parties'>): string[] {
  // the United States has no One Nation: its bloc is never polled
  const noOnp = !!s.parties && !s.parties.ONP && !s.parties.NAT && !s.parties.LNP;
  // nor is a Green bloc where no Green party stands (Québec, Newfoundland and Labrador)
  return [...BLOCS.filter((b) => !(noOnp && b === 'ONP') && !(noOnp && b === 'GRN' && !s.parties.GRN)), ...ownPollParties(s)];
}
export function ownPollParties(s: Pick<GameState, 'parties'>): string[] {
  return Object.values(s.parties ?? {})
    .filter((p) => p.ownPoll && !p.defunct)
    .map((p) => p.id);
}

/** Keep the module-level registry (used where no game is to hand) in step with the game. */
export function syncPollParties(...worlds: (GameState | undefined)[]) {
  for (const w of worlds) {
    if (!w) continue;
    if (w === worlds[0] && w.parties) syncMmpBlocs(w.parties, w.blocNames);
    protectNames(Object.values(w.parties ?? {}).filter((p) => p.custom || p.renamed).flatMap((p) => [p.name, p.short]));
    for (const p of Object.values(w.parties ?? {})) {
      if (p.ownPoll && !p.defunct) {
        OWN_POLL.add(p.id);
        OWN_TPP[p.id] = p.prefTpp ?? 50;
      } else if (p.defunct) OWN_POLL.delete(p.id);
    }
    for (const o of Object.values(w.others ?? {})) if (o && o !== w) syncPollParties(o as GameState);
  }
}

/** A series' display name and colour, for poll tables and charts. */
export function seriesName(s: Pick<GameState, 'parties'>, key: string, coalName = 'Coalition') {
  // each parliament's own names (New Zealand: Labour, NZ First), from the game's parties where it has them
  const fixed: Record<string, string> = { COAL: coalName, IND: 'Independents', OTH: 'Others' };
  const fallback: Record<string, string> = { ALP: 'Labor', GRN: 'Greens', ONP: 'One Nation' };
  return fixed[key] ?? s.parties[key]?.short ?? fallback[key] ?? key;
}
export function seriesShort(s: Pick<GameState, 'parties'>, key: string) {
  const nz = !!s.parties.ACTNZ;
  const fixed: Record<string, string> = nz ? { ALP: 'LAB', COAL: 'NAT', GRN: 'GRN', ONP: 'NZF', IND: 'IND', OTH: 'OTH', ACTNZ: 'ACT', TPM: 'TPM', TOPNZ: 'TOP' } : { ALP: 'ALP', COAL: 'L/NP', GRN: 'GRN', ONP: 'ONP', IND: 'IND', OTH: 'OTH' };
  // a party with letters of its own (A, V, KOK, CPC) goes by them
  const slot = key === 'COAL' ? 'LIB' : key;
  const own = key !== 'IND' && key !== 'OTH' && !nz && (key !== 'COAL' || (!s.parties.NAT && !s.parties.LNP)) ? s.parties[slot]?.abbr : undefined;
  return own ?? fixed[key] ?? (s.parties[key]?.short ?? key).toUpperCase().slice(0, 6);
}

// ---------------------------------------------------------------------------- seats

/** How a new party's vote in a seat compares with its national vote (about 1 on average). */
export function seatAffinity(s: Pick<GameState, 'parties' | 'seats'>, party: string, d: SeatData): number {
  const p = s.parties[party];
  if (!p) return 1;
  const dir = directionOf(p.direction);
  let m = dir?.cls[d.cls] ?? 1;
  // a breakaway is strongest where the party it left is strong
  if (p.origin) {
    const ob = blocOf(p.origin, s.parties as Record<string, Party>);
    const prim = d.primaries as Record<string, number>;
    const here = Object.entries(prim).filter(([k]) => blocOf(k) === ob).reduce((a, [, v]) => a + v, 0);
    const nat = ob === 'ALP' ? 34.6 : ob === 'COAL' ? 31.8 : ob === 'GRN' ? 12.2 : ob === 'ONP' ? 6.4 : 8;
    m *= Math.max(0.55, Math.min(1.6, Math.sqrt(Math.max(1, here) / nat)));
  }
  // a little seat-by-seat texture
  let h = 0;
  for (const c of d.id + party) h = (h * 31 + c.charCodeAt(0)) % 997;
  return m * (0.85 + (h / 997) * 0.3);
}

// ---------------------------------------------------------------------------- preferences

/** Which side a party's voters lean to after their own: the share reaching Labor over the Coalition. */
export function naturalTpp(s: Pick<GameState, 'parties'>, econ: number, social: number, origin: string | undefined, order: string[] | undefined) {
  const lean = econ * 0.6 + social * 0.4;
  let t = 50 - lean * 4.6;
  const ob = origin ? blocOf(origin, s.parties as Record<string, Party>) : undefined;
  if (ob === 'ALP') t += 7;
  else if (ob === 'COAL') t -= 7;
  else if (ob === 'GRN') t += 5;
  else if (ob === 'ONP') t -= 5;
  // the how-to-vote card: Labor above the Coalition, or the other way round
  if (order?.length) {
    const ai = order.indexOf('ALP');
    const ci = order.findIndex((p) => isCoalition(p));
    if (ai >= 0 && ci >= 0) t += ai < ci ? 7 : -7;
  }
  return Math.round(Math.max(10, Math.min(90, t)) * 10) / 10;
}

/** The order a new party's ideas would suggest for its card: closest first. */
export function suggestedOrder(s: GameState, self: { econ: number; social: number; origin?: string }, exclude: string): string[] {
  const others = prefCandidates(s, exclude);
  const tmp = { bloc: 'other', econ: self.econ, social: self.social };
  return htvOrder('__new', others, (p) => (p === '__new' ? tmp : s.parties[p]));
}

/** The parties a new party would number on its card: everyone with a real presence. */
export function prefCandidates(s: GameState, exclude: string): string[] {
  const seen = new Set<string>();
  for (const st of Object.values(s.seats)) for (const p of Object.keys(st.candidates)) seen.add(p);
  for (const p of ['ALP', 'GRN', 'ONP', 'IND']) seen.add(p);
  const coal = Object.keys(s.parties).filter((p) => isCoalition(p) && [...seen].includes(p));
  if (!coal.length) seen.add('LIB');
  return [...seen].filter((p) => p !== exclude && p !== 'OTH' && s.parties[p] && !s.parties[p].defunct);
}

/** Where a party's voters' preferences go, as a share of each party on its card (for display). */
export function prefSplit(s: GameState, econ: number, social: number, tpp: number, order: string[]) {
  const tmp = { bloc: 'other', econ, social, prefTpp: tpp, prefOrder: order };
  const raw = order.map((p, i) => {
    const q = s.parties[p];
    const dist = q ? Math.abs(q.econ - econ) + Math.abs(q.social - social) : 10;
    const big = p === 'ALP' || isCoalition(p) ? 2.2 : p === 'GRN' || p === 'ONP' ? 1.3 : p === 'IND' ? 1 : 0.55;
    return { p, w: (1.6 - i / Math.max(1, order.length - 1)) * big * Math.exp(-dist / 14) };
  });
  // hold the Labor/Coalition split to the party's own figure
  const alp = raw.find((r) => r.p === 'ALP');
  const coal = raw.filter((r) => isCoalition(r.p));
  const coalW = coal.reduce((a, r) => a + r.w, 0);
  if (alp && coalW > 0) {
    const both = alp.w + coalW;
    alp.w = both * (tpp / 100);
    for (const r of coal) r.w = (r.w / coalW) * both * (1 - tpp / 100);
  }
  const tot = raw.reduce((a, r) => a + r.w, 0) || 1;
  void tmp;
  return raw.map((r) => ({ party: r.p, pct: (r.w / tot) * 100 }));
}

// ---------------------------------------------------------------------------- launch

export interface NewPartyPlan {
  name: string;
  short: string;
  /** a three-letter abbreviation for tickers and results graphics */
  abbr?: string;
  color: string;
  slogan?: string;
  direction: string;
  econ: number;
  social: number;
  flagship: string[];
  issues: Record<string, number>;
  prefOrder: string[];
  /** MMP: the bloc it will sit with */
  mmpBloc?: 'left' | 'right' | 'none';
  /** first candidates: the followers' seats only, the best N seats, or as many as money allows */
  slate: 'followers' | 'target' | 'max';
  targetN?: number;
}

const dist = (a: { econ: number; social: number }, b: { econ: number; social: number }) => Math.abs(a.econ - b.econ) + Math.abs(a.social - b.social);

/** How much a flagship issue is worth: how much voters care about it right now (0–10 salience). */
export function flagshipFit(s: GameState, flagship: string[]) {
  const sal = s.national.salience as Record<string, number>;
  return flagship.reduce((a, i) => a + ((sal[i] ?? 5) - 5) * 0.22, 0);
}

/**
 * The launch poll a new party can expect, and where the vote comes from. Recognition and
 * popularity, colleagues who follow, issues voters care about, and room in the political
 * market (a party sitting right on top of a big one gains less than one in open space).
 */
export function launchEstimate(s: GameState, plan: Pick<NewPartyPlan, 'econ' | 'social' | 'flagship'>, origin: string | undefined, followers: number) {
  const me = s.people[s.player.personId];
  const st = s.player.stats;
  const pos = { econ: plan.econ, social: plan.social };
  const ob = origin ? blocOf(origin, s.parties) : undefined;
  const oPos = ob ? BLOC_POS[ob] : undefined;
  // room: distance to the nearest big bloc (sitting on top of Labor or the Coalition leaves little room)
  const room = Math.min(...(['ALP', 'COAL', 'GRN', 'ONP'] as const).map((b) => dist(pos, BLOC_POS[b])));
  const parts = {
    base: 1.2,
    profile: st.recognition * 0.025 + (st.popularity - 30) * 0.03,
    followers: followers * 0.45,
    issues: flagshipFit(s, plan.flagship),
    room: Math.min(1.6, room * 0.12),
    split: oPos ? Math.max(0, 1.4 - dist(pos, oPos) * 0.08) : 0,
  };
  for (const k of Object.keys(parts) as (keyof typeof parts)[]) if (!Number.isFinite(parts[k])) parts[k] = 0;
  const vote = Math.max(0.8, Math.min(14, Object.values(parts).reduce((a, b) => a + b, 0)));
  // who it takes from: its old party most, then the blocs nearest to it
  const take: Record<string, number> = {};
  const near = ([...(['ALP', 'COAL', 'GRN', 'ONP', 'OTH'] as const), ...(['ACTNZ', 'TPM', 'TOPNZ'] as const).filter((k) => k in s.national.primary)] as string[]).map((b) => ({ b, w: 1 / (1.5 + dist(pos, BLOC_POS[b])) * ((s.national.primary as Record<string, number>)[b] ?? 5) }));
  const tw = near.reduce((a, x) => a + x.w, 0);
  const fromOrigin = ob && ob !== 'IND' && ob in s.national.primary ? 0.5 : 0;
  for (const x of near) take[x.b] = vote * (1 - fromOrigin) * (x.w / tw);
  if (fromOrigin && ob) take[ob] = (take[ob] ?? 0) + vote * fromOrigin;
  void me;
  return { vote: Math.round(vote * 10) / 10, parts, take };
}

/** The colleagues who might come over, and how likely each is. */
export function likelyFollowers(s: GameState, plan: Pick<NewPartyPlan, 'econ' | 'social'>) {
  const me = s.people[s.player.personId];
  const from = me.party;
  const fac = s.parties[from]?.factions.find((f) => f.id === me.faction);
  return Object.values(s.people)
    .filter((p) => !p.isPlayer && p.alive && !p.retired && p.party === from && p.kind === 'politician' && (p.seatId ? s.seats[p.seatId]?.memberId === p.id : !!p.senate))
    .map((p) => {
      const pf = s.parties[from]?.factions.find((f) => f.id === p.faction);
      const close = pf ? Math.max(0, 1 - dist(pf, plan) / 14) : 0.3;
      const same = p.faction === me.faction ? 0.18 : 0;
      const chance = Math.max(0, Math.min(0.85, (p.warmth - 25) / 120 + close * 0.35 + same - (p.office ? 0.15 : 0)));
      return { p, chance };
    })
    .filter((x) => x.chance > 0.04)
    .sort((a, b) => b.chance - a.chance)
    .slice(0, 12)
    .map((x) => ({ ...x, faction: fac }));
}

/** Start polling a new party: take its launch vote from the blocs it draws on. */
export function startPolling(s: GameState, partyId: string, vote: number, take: Record<string, number>) {
  const p = s.parties[partyId];
  const prim = s.national.primary as Record<string, number>;
  for (const [b, v] of Object.entries(take)) if (prim[b] !== undefined && Number.isFinite(v)) prim[b] = Math.max(0.3, prim[b] - v);
  prim[partyId] = Number.isFinite(vote) ? vote : 1.5;
  for (const k of Object.keys(prim)) if (!Number.isFinite(prim[k])) prim[k] = 0.5;
  const t = Object.values(prim).reduce((a, b) => a + b, 0);
  for (const k of Object.keys(prim)) prim[k] = (prim[k] / t) * 100;
  p.ownPoll = true;
  p.pollBase = prim[partyId];
  p.pollTarget = prim[partyId] * 0.85;
  (s.national.pressure as Record<string, number>)[partyId] = 0;
  // recent polls and the trend get the new series too, so the charts start it from launch
  for (const poll of s.polls.slice(0, 3)) (poll.primary as Record<string, number>)[partyId] = (poll.primary as Record<string, number>)[partyId] ?? 0;
  syncPollParties(s);
}

/** Weekly: a new party's vote heads for its natural level, lifted when its issues are in the news. */
export function newPartyTarget(s: GameState, partyId: string, base: Record<string, number>) {
  const p = s.parties[partyId];
  const lastE = base[partyId];
  const t = lastE ?? p.pollTarget ?? 1;
  return Math.max(0.4, t + flagshipFit(s, p.flagship ?? []) * 0.35);
}

/** Old saves and new parties: a sensible default card and preference split. */
export function ensurePartyPlatform(s: GameState, partyId: string) {
  const p = s.parties[partyId];
  if (!p) return;
  p.prefOrder = p.prefOrder ?? suggestedOrder(s, p, partyId);
  p.prefTpp = p.prefTpp ?? naturalTpp(s, p.econ, p.social, p.origin, p.prefOrder);
}

export const ISSUE_NAME = (id: string) => ISSUES.find((i) => i.id === id)?.name ?? id;
export const defaultIssues = (dir: Direction) => {
  const base: Record<string, number> = {};
  for (const i of ISSUES) base[i.id] = dir.issues[i.id] ?? 0.2;
  return base;
};
export const PRESET_COLOURS = ['#7a4bb3', '#0b8a8a', '#e67e22', '#c0392b', '#2e86de', '#16a085', '#8e44ad', '#d35400', '#b8860b', '#1abc9c', '#e84393', '#34495e'];
export const isOwnPollKey = (k: string) => OWN_POLL.has(k) && !DEFAULT_PARTIES.some((p) => p.id === k);
export type { PollBloc };
