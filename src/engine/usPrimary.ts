// America's primaries, beyond the House ballots the branches run (engine/primaries.ts): the
// statewide primaries for the Senate and for governor, the presidential primaries from Iowa to June,
// and the player's own primary campaign, whichever office it is for.
//
// A primary electorate is made of the party's wings (Progressive, Moderate and Conservative
// Democrats, with the Democratic Socialists inside the progressives; National Populist,
// Conservative and Moderate Republicans). Each wing's voters choose among the candidates by how
// close each is to them and by what each candidate brings: name recognition, money, endorsements,
// momentum and the turnout operation that gets their voters to the polls in an election where most
// people stay home. The player's campaign works on all of those, week by week: rallies, turnout
// drives, fundraisers, ad buys, town halls, debates and endorsements. Polls come out every month,
// and every week in the final two months.
import { presRunOpen } from './usa';
import { JUR, US_STATE_CODE } from './jur';
import { US_LEGIS } from '../data/usState';
import { allies } from './allies';
import { primaryTrailBoost } from './usTrail';
import { SEATS, SEAT_BY_ID } from './model';
import { generatePerson, addHistory, fullName } from './people';
import { msg, news, log, player, clamp, skill } from './helpers';
import { addDays, fmtDate } from './setup';
import { US_STATES, US_STATE, US_STATE_NAMES, senateClassIn, govNextAfter, usPrimaryDay, SENATE_SPECIALS } from '../data/us';
import type { Rng } from './rng';
import { applyPrimaryRace } from './primaries';
import type { GameState, Person } from './types';
import type { PrimaryRace } from './primaries';

const D = 'ALP';
const R = 'LIB';
const yearOf = (d: string) => +d.slice(0, 4);
const stName = (st: string) => US_STATE_NAMES[st] ?? st;
const days = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 864e5);

// ---------------------------------------------------------------- types
export type UsPOffice = 'house' | 'senate' | 'governor' | 'president';
export interface UsPCand {
  id: string;
  name: string;
  party: string;
  faction: string;
  /** the campaign's colour on the results graphics */
  color: string;
  q: number;
  inc?: 1;
  player?: 1;
  /** cash raised ($) */
  money: number;
  /** paid media so far (points) */
  ads: number;
  /** the turnout operation (0–100) */
  field: number;
  momentum: number;
  endorse: string[];
  /** a fixed draw: the candidate's own appeal beyond the numbers */
  x: number;
  /** a district (House) or state (President) they call home */
  home?: string;
  out?: 1;
  /** what they did before */
  job?: string;
}
export interface UsPPoll {
  date: string;
  pollster: string;
  n: number;
  pct: Record<string, number>;
  und: number;
}
export interface UsPResult {
  pct: Record<string, number>;
  votes: Record<string, number>;
  turnout: number;
  /** by congressional district (statewide) or by state (President) */
  by: Record<string, Record<string, number>>;
  /** President: delegates won */
  dels?: Record<string, number>;
}
export interface UsPRace {
  id: string;
  office: UsPOffice;
  st: string;
  seatId?: string;
  party: string;
  name: string;
  date: string;
  special?: boolean;
  cands: UsPCand[];
  /** the House ballot the branches run, for the player's own House race */
  prId?: string;
  polls: UsPPoll[];
  result?: UsPResult;
  winner?: string;
  runoff?: { date: string; ids: [string, string]; result?: UsPResult; winner?: string };
  /** President: the calendar's contests counted so far, and the delegates */
  contests?: { date: string; label: string; states: string[]; done?: boolean }[];
  delegates?: Record<string, number>;
  needed?: number;
  clinched?: string;
}
export interface UsCamp {
  raceId: string;
  raised: number;
  spent: number;
  log: { date: string; text: string }[];
  debated?: string;
  pledges?: string[];
}
export interface UsNightCall {
  date: string;
  title: string;
  st?: string;
  raceIds: string[];
  /** House ballots the branches ran that night in the player's state */
  houseIds?: string[];
  pres?: string[];
}
export interface UsPrimState {
  year: number;
  races: UsPRace[];
  nominees: Record<string, string>;
  camp?: UsCamp;
  night?: UsNightCall;
  /** openings already put to the player */
  offered?: string[];
  /** past nights, for the archive */
  nights?: UsNightCall[];
}

// ---------------------------------------------------------------- the wings and the endorsers
/** A candidate's colour in a primary is a shade of their own party's: blues for the Democrats, reds for
 *  the Republicans, and for any other party steps lighter and darker from its colour. No colour stands
 *  for a wing or an ideology. */
export const PARTY_SHADES: Record<string, string[]> = {
  ALP: ['#1f57c9', '#7fb0f5', '#0b2a6b', '#3f8fd9', '#5a6fd6', '#a9c8f8', '#16457f', '#2f9ed0', '#8292e6', '#0f3f9e', '#bcd6fb', '#4c7fb8'],
  LIB: ['#c8261d', '#f08f80', '#6f0f0b', '#e5533f', '#b23355', '#f6b8ae', '#8f2418', '#ea6f86', '#d44a2a', '#a01c1c', '#f9cfc8', '#b85a50'],
};
const STEPS: [string, number][] = [['#000000', 0], ['#ffffff', 0.42], ['#000000', 0.42], ['#ffffff', 0.2], ['#000000', 0.22], ['#ffffff', 0.62], ['#000000', 0.6], ['#ffffff', 0.32]];
function mix(a: string, b: string, k: number) {
  const h = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  if (!/^#[0-9a-fA-F]{6}$/.test(a)) return a;
  const x = h(a);
  const y = h(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}
export function candShade(party: string, i: number, base = '#6b7280') {
  const list = PARTY_SHADES[party];
  if (list) return list[i % list.length];
  const [to, k] = STEPS[i % STEPS.length];
  return mix(base, to, k);
}
/** Kept for older callers: the Democratic shades. */
export const CAND_COLORS = PARTY_SHADES.ALP;
/** Every candidate in every primary takes their place's shade (also brings older saves into line). */
/** The Democratic Socialists of America are not a faction of the Democratic Party (older saves had them as one):
 *  the faction goes, its share and its members with the progressives. The DSA still endorses in primaries. */
export function dropDsaFaction(s: GameState) {
  const P = s.parties?.ALP;
  const f = P?.factions?.find((x) => x.id === 'dsa');
  if (P && f) {
    const prog = P.factions.find((x) => x.id === 'prog');
    if (prog) prog.share = (prog.share ?? 0) + (f.share ?? 0);
    P.factions = P.factions.filter((x) => x.id !== 'dsa');
    for (const p of Object.values(s.people)) if (p.faction === 'dsa') p.faction = 'prog';
    for (const set of [s.usPrim?.races ?? [], ...(s.usPrimArchive ?? []).map((a) => a.races)]) for (const r of set) for (const c of r.cands) if (c.faction === 'dsa') c.faction = 'prog';
    for (const season of [s.primary, ...(s.primaryArchive ?? [])]) for (const r of season?.races ?? []) for (const c of r.cands) if (c.faction === 'dsa') c.faction = 'prog';
  }
}
export function shadePrimaries(s: GameState) {
  if (s.us) dropDsaFaction(s);
  for (const set of [s.usPrim?.races ?? [], ...(s.usPrimArchive ?? []).map((a) => a.races)])
    for (const r of set) r.cands.forEach((c, i) => { const col = candShade(r.party, i, s.parties[r.party]?.color); if (c.color !== col) c.color = col; });
}
export const FACTION_LABEL: Record<string, Record<string, string>> = {
  [D]: { prog: 'Progressive', mod: 'Moderate', cons: 'Conservative Democrat' },
  [R]: { maga: 'National Populist', cons: 'Conservative', mod: 'Moderate Republican' },
};
export const factionLabel = (party: string, f: string) => FACTION_LABEL[party]?.[f] ?? f;

/** The wings of a party's primary electorate in a state (or one district). */
export function electorate(party: string, st: string, seatId?: string): Record<string, number> {
  const d = seatId ? SEAT_BY_ID[seatId] : undefined;
  const lean = d ? 50 + ((d as { pvi?: number }).pvi ?? 0) * 1.0 : US_STATE[st]?.dem24 ?? 50;
  const urban = d ? (d.cls === 'inner' ? 1 : d.cls === 'outer' ? 0.5 : 0) : 0.4;
  if (party === D) {
    const prog = clamp(0.27 + (lean - 50) * 0.007 + urban * 0.06, 0.12, 0.5);
    // (the party's own wings: the Democratic Socialists are an organisation that endorses, counted among the progressives)
    const cons = clamp(0.13 - (lean - 50) * 0.006, 0.03, 0.32);
    return { prog, cons, mod: Math.max(0.15, 1 - prog - cons) };
  }
  const maga = clamp(0.54 - (lean - 50) * 0.004, 0.38, 0.66);
  const mod = clamp(0.12 + (lean - 50) * 0.008, 0.05, 0.36);
  return { maga, mod, cons: Math.max(0.12, 1 - maga - mod) };
}
/** How a wing's voters see a candidate of another wing (1: their own). */
function affinity(party: string, a: string, b: string) {
  if (a === b) return 1;
  const k = [a, b].sort().join('-');
  const D_AFF: Record<string, number> = { 'mod-prog': 0.45, 'cons-mod': 0.55, 'cons-prog': 0.12, 'dsa-prog': 0.75, 'dsa-mod': 0.2, 'cons-dsa': 0.05 };
  const R_AFF: Record<string, number> = { 'cons-maga': 0.5, 'cons-mod': 0.45, 'maga-mod': 0.12 };
  return (party === D ? D_AFF : R_AFF)[k] ?? 0.3;
}

export interface Endorser {
  id: string;
  name: string;
  party: string;
  /** the wings it backs, and how much its word moves each wing's voters */
  wings: Record<string, number>;
  /** the weight of the endorsement (appeal points) */
  w: number;
  /** volunteers it brings to the turnout operation */
  field?: number;
  /** outside money it spends ($) */
  spend?: number;
  offices?: UsPOffice[];
  blurb: string;
}
export const ENDORSERS: Endorser[] = [
  // Democrats
  { id: 'dsa', name: 'Democratic Socialists of America', party: D, wings: { dsa: 1.4, prog: 0.8 }, w: 0.9, field: 16, blurb: 'The socialist membership organization: door-knockers by the thousand in the cities.' },
  { id: 'jd', name: 'Justice Democrats', party: D, wings: { dsa: 1, prog: 1 }, w: 0.7, field: 6, spend: 400000, offices: ['house'], blurb: 'Recruits insurgent progressives to challenge sitting Democrats.' },
  { id: 'cpc', name: 'Congressional Progressive Caucus PAC', party: D, wings: { prog: 1, dsa: 0.7 }, w: 0.6, spend: 250000, blurb: 'The House progressives’ political arm.' },
  { id: 'newdem', name: 'New Democrat Action Fund', party: D, wings: { mod: 1 }, w: 0.6, spend: 600000, blurb: 'The pro-growth, centrist Democrats.' },
  { id: 'bluedog', name: 'Blue Dog Democrats', party: D, wings: { cons: 1.2, mod: 0.4 }, w: 0.55, spend: 200000, blurb: 'Fiscally conservative Democrats from swing and rural seats.' },
  { id: 'aflcio', name: 'AFL-CIO', party: D, wings: { prog: 0.8, mod: 0.8, cons: 0.6, dsa: 0.6 }, w: 0.8, field: 12, spend: 300000, blurb: 'The federation of unions: phone banks, canvassers and members who vote.' },
  { id: 'seiu', name: 'SEIU', party: D, wings: { prog: 1, dsa: 0.7, mod: 0.5 }, w: 0.55, field: 9, blurb: 'Two million service workers, and a famous field program.' },
  { id: 'emily', name: 'EMILY’s List', party: D, wings: { mod: 0.9, prog: 0.8 }, w: 0.6, spend: 700000, blurb: 'Elects pro-choice Democratic women.' },
  { id: 'lcv', name: 'League of Conservation Voters', party: D, wings: { prog: 1, mod: 0.7, dsa: 0.6 }, w: 0.4, spend: 300000, blurb: 'The environmental movement’s electoral arm.' },
  { id: 'dleader', name: 'House Democratic Leader', party: D, wings: { mod: 1, prog: 0.6, cons: 0.6 }, w: 0.7, offices: ['house'], blurb: 'The caucus leadership protects its incumbents and picks its recruits.' },
  { id: 'dsenlead', name: 'Senate Democratic Leader', party: D, wings: { mod: 1, cons: 0.7, prog: 0.5 }, w: 0.8, spend: 1500000, offices: ['senate'], blurb: 'The leadership’s choice, with the Senate Majority PAC’s money behind it.' },
  { id: 'dexpres', name: 'Former President', party: D, wings: { mod: 1, prog: 0.8, cons: 0.8, dsa: 0.4 }, w: 1.4, blurb: 'The party’s most popular figure. Rarely weighs in.' },
  // Republicans
  { id: 'potus', name: 'The President', party: R, wings: { maga: 1.6, cons: 1, mod: 0.5 }, w: 2.4, blurb: 'In a Republican primary, the endorsement that decides most races.' },
  { id: 'hfc', name: 'House Freedom Caucus', party: R, wings: { maga: 1.2, cons: 0.6 }, w: 0.6, spend: 200000, offices: ['house'], blurb: 'The hard-right bloc in the House.' },
  { id: 'cfg', name: 'Club for Growth', party: R, wings: { cons: 1.2, maga: 0.5 }, w: 0.6, spend: 1800000, blurb: 'Low taxes, free trade, and very deep pockets.' },
  { id: 'afp', name: 'Americans for Prosperity Action', party: R, wings: { cons: 1, mod: 0.5 }, w: 0.5, field: 10, spend: 900000, blurb: 'The Koch network: a ground game in every swing state.' },
  { id: 'tpusa', name: 'Turning Point Action', party: R, wings: { maga: 1.3 }, w: 0.5, field: 12, blurb: 'Young conservative activists and chase programs.' },
  { id: 'nra', name: 'National Rifle Association', party: R, wings: { maga: 1, cons: 1 }, w: 0.5, blurb: 'The A+ rating every Republican wants.' },
  { id: 'sba', name: 'SBA Pro-Life America', party: R, wings: { maga: 0.9, cons: 1 }, w: 0.45, field: 8, blurb: 'The anti-abortion movement’s door-knockers.' },
  { id: 'chamber', name: 'U.S. Chamber of Commerce', party: R, wings: { mod: 1.1, cons: 0.8 }, w: 0.45, spend: 800000, blurb: 'Business: steady, establishment and well funded.' },
  { id: 'msp', name: 'Republican Main Street Partnership', party: R, wings: { mod: 1.2, cons: 0.4 }, w: 0.5, spend: 300000, blurb: 'The governing wing of the House Republicans.' },
  { id: 'slf', name: 'Senate Leadership Fund', party: R, wings: { cons: 1, mod: 0.9, maga: 0.4 }, w: 0.6, spend: 3000000, offices: ['senate'], blurb: 'The Senate Republican leadership’s super PAC.' },
  // both
  { id: 'paper', name: 'The state’s largest newspaper', party: '*', wings: { mod: 1, cons: 0.6, prog: 0.6 }, w: 0.3, blurb: 'The editorial board’s endorsement: a line on every mailer.' },
  { id: 'gov', name: 'The Governor', party: '*', wings: { mod: 1, cons: 1, prog: 0.7, maga: 0.8 }, w: 0.7, field: 5, offices: ['house', 'senate'], blurb: 'Your state’s governor, if they share your party.' },
];
export const endorserById = (id: string) => ENDORSERS.find((e) => e.id === id);
function endorsersFor(s: GameState, r: UsPRace) {
  return ENDORSERS.filter((e) => (e.party === r.party || e.party === '*') && (!e.offices || e.offices.includes(r.office)) && !(e.id === 'potus' && s.us?.presParty !== R) && !(e.id === 'gov' && s.us?.governors[r.st]?.party !== r.party) && !(r.office === 'president' && ['gov', 'paper'].includes(e.id)));
}

// ---------------------------------------------------------------- the model
const MONEY_SCALE: Record<UsPOffice, number> = { house: 300000, senate: 2500000, governor: 2500000, president: 30000000 };
/** What a candidate brings beyond their wing, in appeal points. */
function appeal(s: GameState, r: UsPRace, c: UsPCand) {
  let a = c.x + c.q * 0.32 + (c.inc ? 1.5 : 0) + Math.log1p(c.money / MONEY_SCALE[r.office]) * 0.6 + (c.ads / 100) * 0.7 + c.momentum / 18;
  // endorsements: the first counts in full, each one after it for less (a tenth name on the list moves nobody)
  c.endorse.map((id) => endorserById(id)?.w ?? 0).sort((x, y) => y - x).forEach((w, i) => (a += w * Math.pow(0.55, i)));
  if (c.player) {
    const st = s.player.stats;
    a += (st.recognition - 30) / 45 + (st.popularity - 40) / 60 + ((s.player.skills.charisma ?? 5) - 5) * 0.08;
    // colleagues the player has helped stand with them: each ally in the state is a voice in the primary
    a += Math.min(0.7, allies(s, r.office === 'president' ? undefined : r.st).length * 0.07);
  }
  return a;
}
/** The vote each candidate would take today (shares summing to 1), with each wing's turnout. */
export function shares(s: GameState, r: UsPRace, area?: string, ids?: string[]): Record<string, number> {
  const live = r.cands.filter((c) => !c.out && (!ids || ids.includes(c.id)));
  if (!live.length) return {};
  const e = electorate(r.party, area && r.office === 'president' ? area : r.st, r.office === 'house' ? r.seatId : area && r.office !== 'president' ? area : undefined);
  // the player's work on the trail counts where it was done (engine/usTrail.ts)
  const ap = Object.fromEntries(live.map((c) => [c.id, appeal(s, r, c) + (c.player ? primaryTrailBoost(s, r.office, r.st, area && r.office === 'president' ? area : undefined) : 0)]));
  const out: Record<string, number> = Object.fromEntries(live.map((c) => [c.id, 0]));
  for (const [wing, w] of Object.entries(e)) {
    const sc = live.map((c) => {
      let v = affinity(r.party, c.faction, wing) * 3.2 + ap[c.id];
      v += Math.min(0.6, c.endorse.reduce((x, id) => x + (endorserById(id)?.wings[wing] ?? 0) * 0.25, 0));
      if (area && c.home === area) v += r.office === 'president' ? 1.6 : 0.8;
      return v;
    });
    const mx = Math.max(...sc);
    const ex = sc.map((v) => Math.exp(v - mx));
    // the turnout operation: a campaign's own voters turn out at higher rates
    const tw = live.map((c, i) => ex[i] * (1 + c.field / 100 * 0.55));
    const tot = tw.reduce((a, b) => a + b, 0) || 1;
    live.forEach((c, i) => (out[c.id] += (w * tw[i]) / tot));
  }
  const sum = Object.values(out).reduce((a, b) => a + b, 0) || 1;
  for (const k of Object.keys(out)) out[k] /= sum;
  return out;
}

// ---------------------------------------------------------------- building a season
function pickColor(used: string[], i: number, party = D) {
  return candShade(party, i);
}
function cand(s: GameState, rng: Rng, r: Pick<UsPRace, 'office' | 'party'>, p: Person, used: string[], o: Partial<UsPCand> = {}): UsPCand {
  const color = pickColor(used, used.length, r.party);
  used.push(color);
  const q = p.isPlayer ? 5 + ((s.player.skills.charisma ?? 5) + (s.player.skills.networking ?? 5)) / 4 : p.quality ?? 5;
  return {
    id: p.id,
    name: fullName(p),
    party: p.party,
    faction: p.faction || (r.party === D ? 'mod' : 'maga'),
    color,
    q,
    money: p.isPlayer ? 0 : MONEY_SCALE[r.office] * (0.08 + q * 0.03) * rng.range(0.5, 1.4) * (o.inc ? 2 : 1),
    ads: 0,
    field: rng.range(4, 14) + (o.inc ? 8 : 0),
    momentum: 0,
    endorse: [],
    x: rng.normal(0, 0.35),
    job: p.occupation,
    ...(p.isPlayer ? { player: 1 } : {}),
    ...o,
  };
}
const JOBS_SENATE = ['State senator', 'State attorney general', 'Lieutenant governor', 'Former prosecutor', 'Businessman', 'Mayor', 'Army veteran', 'State treasurer', 'Physician', 'Former governor', 'Secretary of state'];
const JOBS_GOV = ['Lieutenant governor', 'State attorney general', 'Mayor', 'State senate leader', 'Businesswoman', 'Former congressman', 'County executive', 'Secretary of state', 'State treasurer'];
function newcomer(s: GameState, rng: Rng, party: string, st: string, year: number, jobs: string[], faction?: string, minAge = 38) {
  const p = generatePerson(s, rng, { party, state: st, year, kind: 'candidate', minAge, maxAge: 70, quality: rng.range(4, 8.2), occupation: rng.pick(jobs), faction });
  p.kind = 'candidate';
  return p;
}
const wingDraw = (rng: Rng, party: string, st: string) => rng.weighted(Object.entries(electorate(party, st)), ([, w]) => w)[0];

/** Each party's field for the Senate seats and governorships up in a year. */
function statewideRaces(s: GameState, rng: Rng, year: number): UsPRace[] {
  const out: UsPRace[] = [];
  const cls = senateClassIn(year);
  const specials = SENATE_SPECIALS[year] ?? [];
  for (const st of US_STATES) {
    const date = usPrimaryDay(st.code, year);
    // the Senate
    const senators = JUR.id === 'usst' ? [] : Object.values(s.people).filter((p) => p.senate?.state === st.code && p.alive !== false && !p.retired);
    for (const inc of senators) {
      const special = specials.includes(st.code) && inc.senate!.usClass !== cls;
      if (inc.senate!.usClass !== cls && !special) continue;
      for (const party of [D, R]) {
        if (inc.party === 'IND' && party === D) continue; // an independent who caucuses with the Democrats: no Democrat runs
        const used: string[] = [];
        const cands: UsPCand[] = [];
        const runs = inc.party === party && !inc.retiringAtElection && !inc.isPlayer && rng.chance(0.9);
        if (inc.party === party && inc.isPlayer) cands.push(cand(s, rng, { office: 'senate', party }, inc, used, { inc: 1 }));
        else if (runs) cands.push(cand(s, rng, { office: 'senate', party }, inc, used, { inc: 1 }));
        if (inc.party === party && !runs && !inc.isPlayer) inc.retiringAtElection = true;
        const n = cands.length ? (rng.chance(0.28) ? 1 : 0) : 2 + rng.int(0, 2);
        for (let i = 0; i < n; i++) {
          const fac = cands.length ? rng.pick(Object.keys(electorate(party, st.code)).filter((f) => f !== cands[0].faction)) : wingDraw(rng, party, st.code);
          const p = newcomer(s, rng, party, st.code, year, JOBS_SENATE, fac);
          cands.push(cand(s, rng, { office: 'senate', party }, p, used));
        }
        out.push({ id: `p-sen-${st.code}${special ? '-s' : ''}-${party}`, office: 'senate', st: st.code, party, name: `${stName(st.code)} Senate${special ? ' (special)' : ''}`, date, special, cands, polls: [] });
      }
    }
    // governors
    if (govNextAfter(st.code, year - 1) === year && s.us?.governors[st.code]) {
      const g = s.us.governors[st.code];
      const inc = s.people[g.personId];
      const canRun = inc && !st.govLimited && inc.alive !== false;
      for (const party of [D, R]) {
        const used: string[] = [];
        const cands: UsPCand[] = [];
        if (canRun && inc.party === party && rng.chance(0.85)) cands.push(cand(s, rng, { office: 'governor', party }, inc, used, { inc: 1 }));
        const n = cands.length ? (rng.chance(0.2) ? 1 : 0) : 2 + rng.int(0, 2);
        for (let i = 0; i < n; i++) {
          const p = newcomer(s, rng, party, st.code, year, JOBS_GOV, wingDraw(rng, party, st.code));
          cands.push(cand(s, rng, { office: 'governor', party }, p, used));
        }
        out.push({ id: `p-gov-${st.code}-${party}`, office: 'governor', st: st.code, party, name: `${stName(st.code)} Governor`, date, cands, polls: [] });
      }
    }
  }
  return out;
}

// ---- the presidential calendar (the 2024 calendar, on the same weekdays)
const PRES_CAL: [number, number, string, string[]][] = [
  [0, 15, 'Iowa caucuses', ['IA']],
  [0, 23, 'New Hampshire primary', ['NH']],
  [1, 3, 'South Carolina primary', ['SC']],
  [1, 6, 'Nevada primary', ['NV']],
  [1, 27, 'Michigan primary', ['MI']],
  [2, 5, 'Super Tuesday', ['AL', 'AR', 'CA', 'CO', 'ME', 'MA', 'MN', 'NC', 'OK', 'TN', 'TX', 'UT', 'VT', 'VA', 'AK']],
  [2, 12, 'Georgia, Mississippi, Washington and Hawaii', ['GA', 'MS', 'WA', 'HI']],
  [2, 19, 'Arizona, Florida, Illinois, Kansas and Ohio', ['AZ', 'FL', 'IL', 'KS', 'OH']],
  [2, 23, 'Louisiana and Missouri', ['LA', 'MO']],
  [3, 2, 'Acela primaries and Wisconsin', ['CT', 'DE', 'NY', 'RI', 'WI']],
  [3, 23, 'Pennsylvania primary', ['PA']],
  [4, 7, 'Indiana primary', ['IN']],
  [4, 14, 'Maryland, Nebraska and West Virginia', ['MD', 'NE', 'WV']],
  [4, 21, 'Kentucky, Oregon and Idaho', ['KY', 'OR', 'ID']],
  [5, 4, 'The last primaries', ['MT', 'NJ', 'NM', 'SD', 'ND', 'WY']],
];
function shiftDay(year: number, m: number, day: number) {
  const ref = new Date(Date.UTC(2024, m, day));
  const d = new Date(Date.UTC(year, m, day));
  while (d.getUTCDay() !== ref.getUTCDay()) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
export const delegatesIn = (party: string, st: string) => Math.max(party === D ? 14 : 9, Math.round((US_STATE[st]?.ev ?? 3) * (party === D ? 7.4 : 4.5)));
export const delegatesTotal = (party: string) => US_STATES.reduce((a, st) => a + delegatesIn(party, st.code), 0);

function presRaces(s: GameState, rng: Rng, year: number): UsPRace[] {
  if (!s.us) return [];
  const out: UsPRace[] = [];
  const contests = PRES_CAL.map(([m, d, label, states]) => ({ date: shiftDay(year, m, d), label, states }));
  for (const party of [D, R]) {
    const used: string[] = [];
    const cands: UsPCand[] = [];
    const pres = s.people[s.us.presidentId];
    const incRuns = party === s.us.presParty && s.us.presTerm === 1 && pres && pres.alive !== false && !pres.isPlayer;
    if (incRuns) {
      cands.push(cand(s, rng, { office: 'president', party }, pres, used, { inc: 1, money: 120000000, field: 40 }));
      cands.push(cand(s, rng, { office: 'president', party }, newcomer(s, rng, party, rng.pick(US_STATES).code, year, ['Businessman', 'Author', 'Former congressman'], undefined, 40), used, { q: 2.5 }));
    } else {
      const pool: Person[] = [];
      if (party === s.us.presParty && s.people[s.us.vpId] && !s.people[s.us.vpId].isPlayer) pool.push(s.people[s.us.vpId]);
      for (const g of Object.values(s.us.governors)) if (g.party === party && s.people[g.personId] && !s.people[g.personId].isPlayer) pool.push(s.people[g.personId]);
      for (const p of Object.values(s.people)) if (p.senate && p.party === party && !p.isPlayer && p.alive !== false && !p.retired) pool.push(p);
      const field = pool.sort((a, b) => b.quality + rng.normal(0, 1.4) - a.quality).slice(0, 5 + rng.int(0, 2));
      if (party === s.us.presParty && s.people[s.us.vpId] && !field.includes(s.people[s.us.vpId]) && !s.people[s.us.vpId].isPlayer) field.unshift(s.people[s.us.vpId]);
      if (rng.chance(0.6)) field.push(newcomer(s, rng, party, rng.pick(US_STATES).code, year, ['Businessman', 'Television host', 'Tech entrepreneur', 'Author'], party === R ? 'maga' : 'prog', 40));
      for (const p of field.slice(0, 7)) {
        const home = p.senate?.state ?? Object.entries(s.us.governors).find(([, g]) => g.personId === p.id)?.[0] ?? SEAT_BY_ID[p.seatId ?? '']?.state;
        cands.push(cand(s, rng, { office: 'president', party }, p, used, { home, money: MONEY_SCALE.president * rng.range(0.15, 0.9) }));
      }
    }
    out.push({ id: `p-pres-${party}`, office: 'president', st: 'US', party, name: `${s.parties[party]?.short ?? party} presidential primaries`, date: contests[contests.length - 1].date, cands, polls: [], contests: contests.map((c) => ({ ...c })), delegates: {}, needed: Math.floor(delegatesTotal(party) / 2) + 1 });
  }
  return out;
}

/** Open the season: December before an election year. */
function openSeason(s: GameState, rng: Rng, year: number) {
  if (s.usPrim) {
    const old = s.usPrim;
    s.usPrimArchive = [...(s.usPrimArchive ?? []), { ...old, camp: undefined, night: undefined, races: old.races.map((r) => ({ ...r, polls: [] })) }].slice(-3);
  }
  const races = [...statewideRaces(s, rng, year), ...(year % 4 === 0 && JUR.id === 'us' ? presRaces(s, rng, year) : [])];
  s.usPrim = { year, races, nominees: {}, offered: [], nights: [] };
  // the endorsers make their early picks
  for (const r of races) for (let i = 0; i < 3; i++) endorseRound(s, rng, r, 0.5);
  log(s, { kind: 'election', text: `The ${year} primary season opens: ${races.filter((r) => r.cands.length > 1).length} contested statewide primaries` });
}

// ---------------------------------------------------------------- the player
/** The race the player is running in, if any. */
export function myPRace(s: GameState): UsPRace | undefined {
  const id = s.usPrim?.camp?.raceId;
  return id ? s.usPrim!.races.find((r) => r.id === id) : undefined;
}
export function myPCand(s: GameState): UsPCand | undefined {
  return myPRace(s)?.cands.find((c) => c.player);
}
export const playerState = (s: GameState) => {
  const me = player(s);
  return me.senate?.state ?? SEAT_BY_ID[me.seatId ?? '']?.state ?? s.player.homeState ?? '';
};
/** The player's own House ballot, made into a campaign: the branches' candidates with their records. */
function houseRaceFor(s: GameState, rng: Rng, pr: PrimaryRace): UsPRace {
  const used: string[] = [];
  const cands = pr.cands.map((c) => {
    const p = s.people[c.id];
    const uc = p ? cand(s, rng, { office: 'house', party: pr.party }, p, used, c.inc ? { inc: 1 } : {}) : { id: c.id, name: c.name, party: pr.party, faction: c.faction, color: pickColor(used, used.length, pr.party), q: 5, money: 100000, ads: 0, field: 8, momentum: 0, endorse: [], x: 0 };
    uc.x += (c.sup - 50) / 40;
    return uc;
  });
  return { id: `p-house-${pr.seatId}-${pr.party}`, office: 'house', st: pr.state, seatId: pr.seatId, party: pr.party, name: pr.name, date: pr.date ?? usPrimaryDay(pr.state, s.usPrim?.year ?? yearOf(s.date)), cands, prId: pr.id, polls: [] };
}
/** Join a race as a candidate (an opening the player took, or a Senate or presidential run). */
export function enterRace(s: GameState, rng: Rng, raceId: string): string {
  const pr = s.usPrim;
  if (!pr) return 'The primary season has not opened.';
  const r = pr.races.find((x) => x.id === raceId);
  if (!r) return 'No such race.';
  const me = player(s);
  if (r.party !== me.party) return `That is the ${s.parties[r.party]?.short} primary.`;
  // one campaign at a time, but a House candidate may step up to a statewide or presidential race:
  // the House primary then runs on without their time
  const cur = myPRace(s);
  if (pr.camp && cur && !cur.winner && !(cur.office === 'house' && r.office !== 'house')) return 'You are already running in a primary.';
  if (s.date > addDays(r.date, -21) && r.office !== 'president') return 'The filing deadline has passed.';
  if (!r.cands.some((c) => c.player)) r.cands.push(cand(s, rng, r, me, r.cands.map((c) => c.color)));
  pr.camp = { raceId: r.id, raised: 0, spent: 0, log: [{ date: s.date, text: `Filed to run in the ${s.parties[r.party]?.short} primary for ${r.office === 'president' ? 'President' : r.office === 'senate' ? `the Senate in ${stName(r.st)}` : r.office === 'governor' ? `governor of ${stName(r.st)}` : r.name}` }] };
  addHistory(me, s.date, pr.camp.log[0].text);
  news(s, { outlet: 'The National Ledger', headline: `${fullName(me)} enters the ${stName(r.st) === 'US' ? 'presidential' : stName(r.st)} ${r.office === 'house' ? 'House' : r.office === 'senate' ? 'Senate' : r.office === 'governor' ? 'governor’s' : ''} race`.replace(/ +/g, ' '), tone: 'neutral', about: [me.id] });
  return `You are a candidate. Primary day is ${fmtDate(r.date)}. Build the campaign in Campaign HQ: raise money, win endorsements, and above all build a turnout operation — primary turnout is low, and the side whose voters show up wins.`;
}
/** A House seat in another district: the player moves their home and runs there. */
export function relocateAndRun(s: GameState, rng: Rng, seatId: string): string {
  const me = player(s);
  const d = SEAT_BY_ID[seatId];
  const season = s.primary;
  if (!d || !season) return 'There is no primary for that seat this year.';
  const pr = season.races.find((x) => x.kind === 'seat' && x.seatId === seatId && x.party === me.party && !x.counted);
  if (!pr) return 'That primary has already been decided.';
  if (me.seatId && s.seats[me.seatId]?.memberId === me.id && me.seatId !== seatId) {
    // a sitting member gives up their own seat to run in another
    s.seats[me.seatId].retiring = true;
    me.retiringAtElection = true;
  }
  if (!pr.cands.some((c) => c.id === me.id)) pr.cands.push({ id: me.id, name: fullName(me), faction: me.faction, g: me.gender, born: me.born, her: me.heritage, sup: 45 + (s.player.stats.recognition ?? 20) / 3 });
  const outOfState = d.state !== playerState(s);
  s.player.homeState = d.state;
  const r = houseRaceFor(s, rng, pr);
  const mine = r.cands.find((c) => c.id === me.id);
  if (mine) {
    mine.player = 1;
    // a newcomer to the district: "carpetbagger" is the first word in every attack ad
    mine.x -= outOfState ? 0.9 : 0.35;
  }
  const pool = s.usPrim!;
  pool.races = pool.races.filter((x) => x.id !== r.id);
  pool.races.push(r);
  pool.camp = { raceId: r.id, raised: 0, spent: 0, log: [{ date: s.date, text: `Moved to ${d.name} and filed for the primary` }] };
  addHistory(me, s.date, `Moved to ${d.name} and entered the ${s.parties[me.party]?.short} primary`);
  news(s, { outlet: 'The National Ledger', headline: `${fullName(me)} moves to ${d.name}, enters open-seat primary`, tone: 'neutral', about: [me.id] });
  return `You have moved to ${d.name} and filed for the ${s.parties[me.party]?.short} primary on ${fmtDate(r.date)}.${outOfState ? ' Expect to be called a carpetbagger.' : ''}`;
}

// ---------------------------------------------------------------- the Democratic Socialists
/** Each cycle the DSA runs and endorses a slate: its own members against sitting Democrats in deep-blue
 *  city seats, and endorsements for the left-most candidate in open primaries. */
function dsaSlate(s: GameState, rng: Rng, year: number) {
  const pr = s.primary;
  if (!pr || pr.done || pr.year !== year || s.flags[`dsaSlate-${year}`]) return;
  s.flags[`dsaSlate-${year}`] = true;
  const endorsed: string[] = [];
  // the members the DSA already counts as its own
  const before = dsaEndorsed(s);
  let challengers = 0;
  for (const r of pr.races) {
    if (r.kind !== 'seat' || r.party !== D || r.counted || !r.seatId) continue;
    const d = SEAT_BY_ID[r.seatId];
    const pvi = (d as { pvi?: number } | undefined)?.pvi ?? 0;
    const urban = d?.cls === 'inner' || d?.cls === 'outer';
    if (pvi < 15 || !urban) continue;
    const inc = r.cands.find((c) => c.inc);
    if (inc && !before.includes(inc.id) && inc.id !== s.player.personId && rng.chance(0.16)) {
      // a member of the DSA files against the sitting Democrat
      const p = generatePerson(s, rng, { party: D, faction: 'prog', kind: 'aspirant', state: r.state, year, minAge: 27, maxAge: 45, occupation: rng.pick(['Tenant organizer', 'Union organizer', 'Public school teacher', 'Nurse', 'Community organizer', 'State assembly member']) });
      addHistory(p, s.date, `Filed to challenge ${inc.name} in the Democratic primary for ${r.name}, backed by the DSA`);
      r.cands.push({ id: p.id, name: fullName(p), faction: 'prog', g: p.gender, born: p.born, her: p.heritage, sup: inc.sup * rng.range(0.55, 0.85), gen: 1 });
      endorsed.push(p.id);
      challengers++;
      continue;
    }
    // an open seat: the DSA backs the candidate closest to it
    if (!inc && r.cands.length > 1) {
      const best = [...r.cands].sort((a, b) => Number(b.faction === 'prog') - Number(a.faction === 'prog'))[0];
      if (best && best.faction === 'prog' && rng.chance(0.6)) {
        best.sup *= 1.15;
        endorsed.push(best.id);
      }
    } else if (inc && before.includes(inc.id)) endorsed.push(inc.id);
  }
  s.flags.dsaEndorsed = JSON.stringify(endorsed);
  if (challengers) news(s, { outlet: 'The National Ledger', headline: `Democratic Socialists of America back ${challengers} primary challenger${challengers === 1 ? '' : 's'} to sitting House Democrats`, tone: 'neutral' });
}
export const dsaEndorsed = (s: GameState): string[] => {
  try {
    return JSON.parse(String(s.flags.dsaEndorsed ?? '[]'));
  } catch {
    return [];
  }
};

// ---------------------------------------------------------------- openings
export interface Opening {
  key: string;
  kind: 'house' | 'senate' | 'governor';
  st: string;
  seatId?: string;
  raceId?: string;
  title: string;
  why: string;
  date: string;
}
/** Seats the player could run for this cycle in their own state (and any open House seat they could move to). */
export function openings(s: GameState): Opening[] {
  const pr = s.usPrim;
  if (!pr || !s.primary) return [];
  const me = player(s);
  const st = playerState(s);
  const out: Opening[] = [];
  for (const r of s.primary.races) {
    if (r.kind !== 'seat' || r.party !== me.party || r.counted || !r.seatId || r.seatId === me.seatId) continue;
    const seat = s.seats[r.seatId];
    if (s.date > addDays(r.date ?? '9999', -21)) continue;
    const open = !r.cands.some((c) => c.inc);
    if (!open || r.state !== st) continue;
    const mp = s.people[seat?.memberId ?? ''];
    const why = mp && mp.party === me.party ? `${fullName(mp)} is retiring` : seat?.holder !== me.party ? `held by the ${s.parties[seat?.holder ?? '']?.short ?? 'other party'}: an open primary` : 'an open seat';
    out.push({ key: `h-${r.seatId}`, kind: 'house', st: r.state, seatId: r.seatId, title: r.name, why, date: r.date ?? '' });
  }
  for (const r of pr.races) {
    if (r.office === 'house' || r.office === 'president' || r.party !== me.party || r.st !== st || r.winner) continue;
    if (s.date > addDays(r.date, -21)) continue;
    const inc = r.cands.find((c) => c.inc);
    out.push({ key: r.id, kind: r.office, st: r.st, raceId: r.id, title: r.name, why: inc ? `${inc.name} is running again: a challenge` : r.office === 'senate' ? 'an open Senate seat' : 'an open governorship', date: r.date });
  }
  return out.sort((a, b) => (a.kind === b.kind ? a.title.localeCompare(b.title) : a.kind === 'senate' ? -1 : b.kind === 'senate' ? 1 : a.kind === 'governor' ? -1 : 1));
}
function offerOpenings(s: GameState) {
  const pr = s.usPrim!;
  const me = player(s);
  if (myPRace(s) && !myPRace(s)!.winner) return;
  for (const o of openings(s)) {
    if (pr.offered?.includes(o.key)) continue;
    // the big ones (a Senate seat, the governorship, a House seat opening up in the state) each get a note
    (pr.offered = pr.offered ?? []).push(o.key);
    if ((o.kind === 'house' && !/retiring/.test(o.why)) || /challenge/.test(o.why)) continue;
    msg(s, {
      from: s.chiefOfStaffId,
      title: o.kind === 'senate' ? `Opening: ${o.title}` : o.kind === 'governor' ? `Opening: ${o.title}` : `Opening: ${o.title}`,
      body: `${o.why[0].toUpperCase()}${o.why.slice(1)}. The ${s.parties[me.party]?.short} primary is on ${fmtDate(o.date)}${o.kind === 'house' ? '; you would have to move into the district' : ''}. Filing closes three weeks before.\n\nWe could run for it. Campaign HQ has every opening in ${stName(o.st)}.`,
      kind: 'info',
      popup: o.kind !== 'house' || !me.seatId,
      choices: [
        { id: 'run', label: o.kind === 'house' ? 'Move there and run' : 'Run for it', hint: 'Enter the primary' },
        { id: 'pass', label: 'Not this time' },
      ],
      eventId: 'usOpening',
      data: { key: o.key, seat: o.seatId ?? '', race: o.raceId ?? '' },
    });
  }
}
/** What is on the ballot next year, as the player would be told on the first of December: the country's
 *  races, the ones in the player's own state, and the ones the player could enter. */
export function upNext(s: GameState, year: number) {
  const pr = s.usPrim;
  const me = player(s);
  const st = playerState(s);
  const races = pr?.races ?? [];
  const of = (office: UsPOffice) => [...new Set(races.filter((r) => r.office === office).map((r) => `${r.st}${r.special ? '-s' : ''}`))];
  const mine = (office: UsPOffice) => races.filter((r) => r.office === office && r.st === st && r.party === me.party && !r.winner);
  const lines: string[] = [];
  const pres = year % 4 === 0 && races.some((r) => r.office === 'president');
  if (pres) {
    const first = races.find((r) => r.office === 'president')?.contests?.[0];
    lines.push(`The presidency. Both parties choose a nominee state by state${first ? `, starting with ${first.label} on ${fmtDate(first.date)}` : ''}; the general election is in November.`);
  }
  const sen = of('senate');
  const gov = of('governor');
  const state = JUR.id === 'usst';
  const home = US_STATE_NAMES[US_STATE_CODE] ?? US_STATE_CODE;
  const lower = US_LEGIS[US_STATE_CODE];
  const lowerName = US_STATE_CODE === 'NE' ? 'Legislature' : lower?.lower ?? 'House of Representatives';
  const houseUp = lower ? (year - lower.next) % (lower.term || 2) === 0 : year % 2 === 0;
  if (state) lines.push(`${home}: ${yearOf(s.electionDate) === year ? `all ${SEATS.length} seats of the ${lowerName} on ${fmtDate(s.electionDate)}` : `the ${lowerName} is not up this year`}${gov.length ? ', and the governorship' : ''}. In Washington, every seat in the U.S. House is up${year % 4 === 0 ? ', and so is the presidency' : ''}.`);
  else lines.push(`Congress: all 435 House seats${sen.length ? ` and ${sen.length} Senate seats` : ''}.${gov.length ? ` ${gov.length} governorships.` : ''}${lower && houseUp ? ` At home, the ${home} ${lowerName} (${lower.n} seats) is elected the same day.` : ''}`);
  const here: string[] = [];
  for (const r of mine('senate')) { const inc = r.cands.find((c) => c.inc); here.push(`${r.name}: primary ${fmtDate(r.date)}${inc ? `, ${inc.name} running again` : ', an open seat'}`); }
  for (const r of mine('governor')) { const inc = r.cands.find((c) => c.inc); here.push(`${r.name}: primary ${fmtDate(r.date)}${inc ? `, ${inc.name} running again` : ', an open race'}`); }
  const own = s.primary?.races.find((r) => r.kind === 'seat' && r.seatId === me.seatId && r.party === me.party);
  if (me.seatId) here.push(`Your own seat, ${SEAT_BY_ID[me.seatId]?.name ?? 'your district'}${own?.date ? `: primary ${fmtDate(own.date)}` : ''}`);
  const openHouse = openings(s).filter((o) => o.kind === 'house');
  if (openHouse.length) here.push(`Open ${state ? lowerName : 'House'} seats in your party's primaries: ${openHouse.slice(0, 4).map((o) => o.title).join(', ')}`);
  // the other level of politics: a state legislator can run for Congress, and a member of Congress can come home
  const fedSeat = state ? (SEAT_BY_ID[me.seatId ?? ''] as unknown as { fed?: string } | undefined)?.fed : undefined;
  if (state && fedSeat) here.push(`Your congressional district (${fedSeat.replace(/^([a-z]{2})-(\d+)$/, (_, a: string, b: string) => `${a.toUpperCase()}-${b.padStart(2, '0')}`)}) elects its member of the U.S. House in November`);
  const canPres = pres && presRunOpen(s).ok;
  const moves = s.flags.spectator ? [] : state
    ? [{ id: 'move:us', label: 'Run for Congress', hint: 'Leave the state house for a U.S. House seat, or the Senate when a seat is up' }]
    : lower && houseUp ? [{ id: 'move:usst', label: `Run for the ${home} ${lowerName}`, hint: 'Leave Washington for the state legislature' }] : [];
  const options = [
    ...mine('senate').filter((r) => !r.cands.some((c) => c.player)).slice(0, 1).map((r) => ({ id: `race:${r.id}`, label: `Run for the Senate in ${stName(r.st)}`, hint: r.cands.some((c) => c.inc) ? 'A primary challenge to a sitting senator' : 'An open seat' })),
    ...mine('governor').filter((r) => !r.cands.some((c) => c.player)).slice(0, 1).map((r) => ({ id: `race:${r.id}`, label: `Run for Governor of ${stName(r.st)}`, hint: r.cands.some((c) => c.inc) ? 'A primary challenge to the Governor' : 'An open race' })),
    ...(canPres ? [{ id: 'president', label: 'Run for President', hint: 'Enter your party’s primaries' }] : []),
    ...moves,
  ];
  return { lines, here, options, st };
}
function upNextBriefing(s: GameState, year: number) {
  if (s.flags.playerAway || s.flags.spectator) return;
  const u = upNext(s, year);
  msg(s, {
    from: s.chiefOfStaffId,
    title: `What is up for grabs in ${year}`,
    body: `${u.lines.join(' ')}\n\nIn ${stName(u.st)}: ${u.here.length ? `${u.here.join('; ')}.` : 'nothing statewide this cycle.'}\n\n${u.options.length ? 'You can enter a primary now, or later from Jobs and Career, up to three weeks before it is held. Running for another office means giving up the seat you hold if you win; moving between the state house and Congress means resigning the seat you hold now.' : 'There is no other office open to you this cycle: defend your own seat.'}`,
    kind: 'info',
    popup: true,
    choices: [...u.options, { id: 'stay', label: u.options.length ? 'Stay where I am' : 'Noted' }],
    eventId: 'usUpNext',
    data: {},
  });
}
export function resolveUpNext(s: GameState, rng: Rng, choice: string) {
  if (choice.startsWith('move:')) return 'Choose the seat to run for: the move is made when you confirm it.';
  if (choice.startsWith('race:')) return enterRace(s, rng, choice.slice(5));
  if (choice === 'president') return enterUsRun(s, rng, 'president');
  return 'You will defend the seat you hold.';
}
export function resolveOpening(s: GameState, rng: Rng, choice: string, data: Record<string, unknown>) {
  if (choice !== 'run') return 'You let it pass.';
  if (data.seat) return relocateAndRun(s, rng, String(data.seat));
  return enterRace(s, rng, String(data.race));
}

// ---------------------------------------------------------------- the campaign: the player's tools
export type CampAct = 'rally' | 'turnout' | 'fundraise' | 'ads' | 'townhall' | 'contrast' | 'endorse' | 'debate' | 'mail';
export const CAMP_ACTS: { id: CampAct; name: string; icon: string; desc: string; hours: number; energy: number; money?: (r: UsPRace) => number }[] = [
  { id: 'turnout', name: 'Turnout Drive', icon: '🚪', desc: 'Door-knocking, phone banks and rides to the polls. Builds the field operation: your supporters actually vote.', hours: 12, energy: 14, money: (r) => (r.office === 'house' ? 15000 : r.office === 'president' ? 400000 : 90000) },
  { id: 'rally', name: 'Hold A Rally', icon: '📣', desc: 'A big crowd, local news and a jolt of momentum. Grows recognition and volunteers.', hours: 8, energy: 12, money: (r) => (r.office === 'house' ? 5000 : r.office === 'president' ? 150000 : 30000) },
  { id: 'fundraise', name: 'Call Time And Fundraisers', icon: '💵', desc: 'Hours on the phone and a donor dinner. Money pays for everything else.', hours: 10, energy: 8 },
  { id: 'ads', name: 'Buy TV And Digital Ads', icon: '📺', desc: 'Introduce yourself to voters who have never heard of you.', hours: 3, energy: 3, money: (r) => (r.office === 'house' ? 60000 : r.office === 'president' ? 2500000 : 450000) },
  { id: 'mail', name: 'Send Mailers', icon: '✉️', desc: 'Glossy mail to the voters most likely to turn out in a primary.', hours: 2, energy: 2, money: (r) => (r.office === 'house' ? 20000 : r.office === 'president' ? 600000 : 120000) },
  { id: 'townhall', name: 'Town Hall Meetings', icon: '🎤', desc: 'Take questions from the base. Wins over voters in your own wing of the party.', hours: 8, energy: 10 },
  { id: 'contrast', name: 'Run A Contrast Ad', icon: '⚔️', desc: 'Hit the front-runner on their record. It works, until it backfires.', hours: 3, energy: 4, money: (r) => (r.office === 'house' ? 40000 : r.office === 'president' ? 1500000 : 300000) },
  { id: 'debate', name: 'Prepare For The Debate', icon: '🎙️', desc: 'Mock debates with your staff before the televised debate.', hours: 10, energy: 10 },
];
export function campLeft(s: GameState) {
  return { hours: s.player.hours, energy: s.player.energy, money: s.player.money };
}
function note(s: GameState, text: string) {
  const c = s.usPrim?.camp;
  if (!c) return;
  c.log.unshift({ date: s.date, text });
  if (c.log.length > 40) c.log.length = 40;
}
/** Do one thing on the campaign. */
export function campaignAct(s: GameState, rng: Rng, act: CampAct, arg?: string): string {
  const r = myPRace(s);
  const c = myPCand(s);
  if (!r || !c || r.winner) return 'You are not in a primary right now.';
  if (s.phase !== 'term' && s.phase !== 'campaign') return 'Not now.';
  const def = CAMP_ACTS.find((x) => x.id === act);
  const hours = def?.hours ?? 6;
  const energy = def?.energy ?? 6;
  const cost = def?.money?.(r) ?? 0;
  if (s.player.hours < hours) return 'Not enough hours left this week.';
  if (s.player.energy < energy) return 'You are too tired. Rest up first.';
  if (cost && s.player.money < cost) return `That costs $${Math.round(cost).toLocaleString()}: raise more money first.`;
  const camp = s.usPrim!.camp!;
  s.player.hours -= hours;
  s.player.energy -= energy;
  s.player.money -= cost;
  camp.spent += cost;
  const char = skill(s, 'charisma');
  const left = days(s.date, r.date);
  let out = '';
  switch (act) {
    case 'turnout': {
      const gain = (9 + skill(s, 'management') * 0.6 + s.player.volunteers / 60) * (1 - c.field / 140);
      c.field = clamp(c.field + gain, 0, 100);
      s.player.volunteers += 8;
      out = `Your field team knocked on ${Math.round(2000 + gain * 900).toLocaleString()} doors. Turnout operation now ${Math.round(c.field)}/100.`;
      break;
    }
    case 'rally': {
      const crowd = Math.round((300 + char * 120 + s.player.stats.recognition * 15) * (r.office === 'house' ? 1 : r.office === 'president' ? 8 : 3) * rng.range(0.7, 1.3));
      c.momentum = clamp(c.momentum + 4 + char * 0.6, -30, 60);
      s.player.stats.recognition += r.office === 'house' ? 2 : 1;
      s.player.volunteers += Math.round(crowd / 60);
      c.field = clamp(c.field + 2, 0, 100);
      out = `${crowd.toLocaleString()} people came out. Momentum up, and a sign-up sheet full of volunteers.`;
      break;
    }
    case 'fundraise': {
      const amt = Math.round((r.office === 'house' ? 45000 : r.office === 'president' ? 2200000 : 260000) * (0.6 + skill(s, 'networking') * 0.09 + s.player.stats.recognition / 120) * rng.range(0.75, 1.3) * (1 + c.momentum / 80));
      s.player.money += amt;
      camp.raised += amt;
      c.money += amt;
      out = `You raised $${amt.toLocaleString()}.`;
      break;
    }
    case 'ads': {
      c.ads += 22 + rng.range(0, 8);
      s.player.stats.recognition += r.office === 'house' ? 3 : 2;
      out = `The ads are up. Name recognition is climbing.`;
      break;
    }
    case 'mail': {
      c.ads += 8;
      c.field = clamp(c.field + 3, 0, 100);
      out = 'The mailers land in the mailboxes of the most reliable primary voters.';
      break;
    }
    case 'townhall': {
      c.x += 0.05 + skill(s, 'persuasion') * 0.012;
      c.momentum = clamp(c.momentum + 1.5, -30, 60);
      out = 'Packed rooms and hard questions. The base liked what it heard.';
      break;
    }
    case 'contrast': {
      const lead = r.cands.filter((x) => !x.out && !x.player).sort((a, b) => (shares(s, r)[b.id] ?? 0) - (shares(s, r)[a.id] ?? 0))[0];
      if (!lead) return 'There is no one to contrast yourself with.';
      if (rng.chance(0.22 - skill(s, 'darkArts') * 0.012)) {
        c.momentum -= 5;
        s.player.stats.integrity -= 2;
        out = `The ad against ${lead.name} backfired: fact-checkers called it misleading, and the story became your attack.`;
      } else {
        lead.momentum -= 5 + skill(s, 'darkArts') * 0.5;
        lead.x -= 0.08;
        out = `The ad landed. ${lead.name}’s numbers are softening.`;
      }
      break;
    }
    case 'debate': {
      if (camp.debated) return 'The debate has been held.';
      if (left > 60) return 'The debate is not scheduled until the last two months.';
      if (r.cands.filter((x) => !x.out).length < 2) return 'You are unopposed: no debate.';
      const perf = skill(s, 'debate') * 0.5 + skill(s, 'charisma') * 0.3 + skill(s, 'intelligence') * 0.2 + rng.normal(0, 1.6);
      camp.debated = s.date;
      const won = perf >= 5.2;
      c.momentum = clamp(c.momentum + (won ? 8 + (perf - 5) * 2 : -6), -30, 60);
      s.player.stats.recognition += 4;
      out = won ? `Debate night: the clip of your closing answer is everywhere. Momentum ${Math.round(c.momentum)}.` : 'Debate night went badly: a flat answer, and the attack lines landed.';
      break;
    }
    case 'endorse': {
      const e = endorserById(arg ?? '');
      if (!e) return 'Pick an endorser.';
      out = seekEndorsement(s, rng, r, c, e);
      break;
    }
  }
  note(s, out);
  s.player.stats.recognition = clamp(s.player.stats.recognition, 0, 100);
  return out;
}
/** Ask an organization for its endorsement. */
export function endorseChance(s: GameState, r: UsPRace, c: UsPCand, e: Endorser) {
  const others = r.cands.filter((x) => x.endorse.includes(e.id));
  if (others.length) return 0;
  const fit = e.wings[c.faction] ?? 0;
  const sh = shares(s, r);
  const rank = Object.entries(sh).sort((a, b) => b[1] - a[1]).findIndex(([k]) => k === c.id);
  const lead = rank === 0 ? 0.18 : rank === 1 ? 0.06 : -0.08;
  const inc = r.cands.some((x) => x.inc && !x.player) && ['dleader', 'dsenlead', 'slf', 'gov', 'msp', 'chamber'].includes(e.id) ? -0.35 : 0;
  const pledge = e.id === 'dsa' && !(s.usPrim?.camp?.pledges ?? []).includes('m4a') ? -0.15 : 0;
  // an endorser asks around: allies among the party's sitting members speak up for the player
  const friends = c.player ? Math.min(0.18, allies(s).length * 0.02) : 0;
  return clamp(0.08 + fit * 0.32 + lead + inc + pledge + friends + skill(s, 'networking') * 0.025 + (s.player.factionInfluence ?? 10) / 250, 0.02, 0.92);
}
function seekEndorsement(s: GameState, rng: Rng, r: UsPRace, c: UsPCand, e: Endorser) {
  if (c.endorse.includes(e.id)) return `You already have the ${e.name}’s endorsement.`;
  if (r.cands.some((x) => x.endorse.includes(e.id))) return `${e.name} has already endorsed someone else.`;
  const p = endorseChance(s, r, c, e);
  const asked = (s.flags[`usAsk-${r.id}-${e.id}`] as number) ?? 0;
  s.flags[`usAsk-${r.id}-${e.id}`] = asked + 1;
  if (rng.chance(p * (asked ? 0.6 : 1))) {
    giveEndorsement(s, r, c, e);
    return `${e.name} endorses you.${e.field ? ' Their volunteers join your field operation.' : ''}${e.spend ? ` They will spend about $${Math.round(e.spend / 1000)}k.` : ''}`;
  }
  return `${e.name} is staying out of the race for now${asked ? ', and is tired of being asked' : ''}.`;
}
function giveEndorsement(s: GameState, r: UsPRace, c: UsPCand, e: Endorser) {
  c.endorse.push(e.id);
  if (e.field) c.field = clamp(c.field + e.field, 0, 100);
  if (e.spend) c.ads += (e.spend / MONEY_SCALE[r.office]) * 18;
  c.momentum = clamp(c.momentum + 2, -30, 60);
  if (c.player || r.office !== 'house') news(s, { outlet: 'The National Ledger', headline: `${e.name} endorses ${c.name} in ${r.office === 'president' ? 'the presidential race' : r.name}`, tone: 'neutral', about: [c.id] });
}
/** The endorsers who have not chosen, choosing (more often as the primary nears). */
function endorseRound(s: GameState, rng: Rng, r: UsPRace, p: number) {
  const live = r.cands.filter((c) => !c.out);
  if (live.length < 2) return;
  const sh = shares(s, r);
  for (const e of endorsersFor(s, r)) {
    if (live.some((c) => c.endorse.includes(e.id)) || !rng.chance(p * 0.12)) continue;
    const best = live
      .filter((c) => !c.player)
      // an endorser looks for its own kind first, then for a winner, and is slower to pile on to a list already long
      .map((c) => ({ c, v: (e.wings[c.faction] ?? 0) * 1.5 + Math.min(0.6, sh[c.id] ?? 0) * 1.4 - c.endorse.length * 0.3 + (c.inc ? (['dleader', 'dsenlead', 'slf', 'gov', 'potus', 'msp'].includes(e.id) ? 2 : 0.5) : 0) + rng.normal(0, 0.4) }))
      .sort((a, b) => b.v - a.v)[0];
    if (best && best.v > 1.3) giveEndorsement(s, r, best.c, e);
  }
}

// ---------------------------------------------------------------- the campaign's events
const EVENTS: { id: string; title: string; body: (r: UsPRace, opp: string) => string; choices: { id: string; label: string; hint?: string }[]; when?: (s: GameState, r: UsPRace) => boolean }[] = [
  {
    id: 'superpac',
    title: 'A super PAC comes in against you',
    body: (_r, opp) => `An outside group backing ${opp} has booked $1.2 million of ads calling you "out of touch with this district". The first spot runs tonight.`,
    choices: [
      { id: 'respond', label: 'Answer it on air', hint: 'Costs money; blunts the attack' },
      { id: 'grass', label: 'Make it the story: "dark money"', hint: 'A rally against outside money' },
      { id: 'ignore', label: 'Ignore it' },
    ],
  },
  {
    id: 'pledge',
    title: 'A pledge, or no endorsement',
    body: (r) => (r.party === D ? 'The Democratic Socialists of America will consider endorsing you if you sign their pledge: Medicare for All, no corporate PAC money.' : 'Americans for Tax Reform wants your signature on the Taxpayer Protection Pledge: no tax increases, ever.'),
    choices: [
      { id: 'sign', label: 'Sign the pledge', hint: 'The base cheers; the general election gets harder' },
      { id: 'decline', label: 'Decline politely' },
    ],
  },
  {
    id: 'oppo',
    title: 'Opposition research on your record',
    body: (_r, opp) => `${opp}’s campaign has found an old vote and an older quote, and a reporter wants your response by five o’clock.`,
    choices: [
      { id: 'own', label: 'Own it and explain', hint: 'Integrity' },
      { id: 'hit', label: 'Hit back with their record', hint: 'Dark arts' },
      { id: 'quiet', label: 'No comment' },
    ],
  },
  {
    id: 'viral',
    title: 'A clip of you is going viral',
    body: () => 'Forty seconds of you at a diner, taking on a heckler, has two million views overnight. The cable bookers are calling.',
    choices: [
      { id: 'tour', label: 'Do the media tour', hint: 'Recognition and money' },
      { id: 'stay', label: 'Stay on the doors' },
    ],
  },
  {
    id: 'union',
    title: 'The union hall wants you',
    body: (r) => (r.party === D ? 'The building trades are holding a candidate forum on Saturday. A good showing brings their members out on primary day.' : 'The county Republican clubs are holding a straw poll at the Lincoln Day dinner. The activists who knock doors will be there.'),
    choices: [
      { id: 'go', label: 'Go, and stay late' },
      { id: 'send', label: 'Send a surrogate' },
    ],
  },
  {
    id: 'potus',
    title: 'The President is watching the race',
    body: () => 'The White House political shop has been in touch. The President may weigh in, and wants to know you are "loyal".',
    choices: [
      { id: 'praise', label: 'Praise the President on TV', hint: 'A shot at the endorsement' },
      { id: 'own', label: 'Run as your own person' },
    ],
    when: (s, r) => r.party === R && s.us?.presParty === R,
  },
];
function campaignEvent(s: GameState, rng: Rng, r: UsPRace) {
  const left = days(s.date, r.date);
  if (left < 0 || left > 120 || !rng.chance(left <= 60 ? 0.32 : 0.16)) return;
  const opp = r.cands.filter((c) => !c.out && !c.player).sort((a, b) => (shares(s, r)[b.id] ?? 0) - (shares(s, r)[a.id] ?? 0))[0];
  if (!opp) return;
  const pool = EVENTS.filter((e) => (!e.when || e.when(s, r)) && !s.flags[`usEv-${r.id}-${e.id}`]);
  if (!pool.length) return;
  const e = rng.pick(pool);
  s.flags[`usEv-${r.id}-${e.id}`] = true;
  msg(s, { from: s.chiefOfStaffId, title: e.title, body: e.body(r, opp.name), kind: 'info', popup: true, choices: e.choices, eventId: 'usPrimEvent', data: { ev: e.id, opp: opp.id } });
}
export function resolveCampEvent(s: GameState, rng: Rng, choice: string, data: Record<string, unknown>) {
  const r = myPRace(s);
  const c = myPCand(s);
  if (!r || !c) return 'The race is over.';
  const opp = r.cands.find((x) => x.id === data.opp);
  const camp = s.usPrim!.camp!;
  let out = '';
  switch (`${data.ev}:${choice}`) {
    case 'superpac:respond': {
      const cost = r.office === 'house' ? 50000 : 400000;
      if (s.player.money < cost) {
        c.momentum -= 4;
        out = 'You could not afford to answer. The ads ran unanswered.';
      } else {
        s.player.money -= cost;
        camp.spent += cost;
        c.ads += 15;
        out = 'Your response ad ran alongside theirs. A wash.';
      }
      break;
    }
    case 'superpac:grass':
      c.momentum += 3;
      s.player.money += r.office === 'house' ? 30000 : 200000;
      out = 'Small-dollar donors rallied: "they are trying to buy this seat."';
      break;
    case 'superpac:ignore':
      c.momentum -= 6;
      if (opp) opp.ads += 20;
      out = 'The ads ran for three weeks unanswered.';
      break;
    case 'pledge:sign':
      (camp.pledges = camp.pledges ?? []).push(r.party === D ? 'm4a' : 'tax');
      c.x += 0.15;
      if (r.party === D && rng.chance(0.55) && !r.cands.some((x) => x.endorse.includes('dsa'))) {
        giveEndorsement(s, r, c, endorserById('dsa')!);
        out = 'You signed. The DSA endorsed you a week later, and its canvassers are already out.';
      } else out = 'You signed. The base noticed; so did the other party’s researchers.';
      s.player.stats.integrity += 1;
      break;
    case 'pledge:decline':
      out = 'You declined. Some activists are unhappy.';
      c.momentum -= 1;
      break;
    case 'oppo:own':
      s.player.stats.integrity += 2;
      c.momentum -= 1;
      out = 'Your answer was candid. The story ran for a day.';
      break;
    case 'oppo:hit':
      if (rng.chance(0.45 + skill(s, 'darkArts') * 0.04)) {
        if (opp) opp.momentum -= 6;
        out = `The counter-punch landed: ${opp?.name ?? 'your opponent'} spent the week explaining.`;
      } else {
        c.momentum -= 5;
        out = 'It looked desperate.';
      }
      break;
    case 'oppo:quiet':
      c.momentum -= 3;
      out = '"Declined to comment" was the headline.';
      break;
    case 'viral:tour':
      s.player.stats.recognition += 6;
      s.player.money += r.office === 'house' ? 80000 : 500000;
      c.momentum += 5;
      out = 'Every network had you on. Donations poured in.';
      break;
    case 'viral:stay':
      c.field = clamp(c.field + 5, 0, 100);
      out = 'You stayed on the doors. The volunteers loved it.';
      break;
    case 'union:go':
      c.field = clamp(c.field + 8, 0, 100);
      c.momentum += 2;
      s.player.energy -= 8;
      out = 'A long night, and a room full of people who will knock doors for you.';
      break;
    case 'union:send':
      out = 'Your surrogate did fine. Nobody remembers it.';
      break;
    case 'potus:praise':
      if (rng.chance(0.3 + (s.player.stats.recognition ?? 20) / 200) && !r.cands.some((x) => x.endorse.includes('potus'))) {
        giveEndorsement(s, r, c, endorserById('potus')!);
        out = 'The President endorsed you on social media at 6:12 the next morning. The race is changed.';
      } else out = 'The praise was noticed. The endorsement has not come.';
      break;
    case 'potus:own':
      c.x += 0.05;
      out = 'Independent-minded. The moderates liked it.';
      break;
  }
  note(s, out);
  return out;
}

// ---------------------------------------------------------------- polls
const POLLSTERS = ['Emerson College', 'Public Policy Polling', 'Siena College', 'Quinnipiac', 'Marist', 'Data for Progress', 'Trafalgar Group', 'co/efficient', 'Cygnal', 'Monmouth', 'Suffolk University', 'local TV station'];
function publishPoll(s: GameState, rng: Rng, r: UsPRace) {
  const sh = shares(s, r);
  const left = Math.max(0, days(s.date, r.date));
  const und = clamp(6 + left / 6, 5, 38);
  const n = Math.round(rng.range(350, 900));
  const house: Record<string, number> = {};
  const pct: Record<string, number> = {};
  let tot = 0;
  for (const [k, v] of Object.entries(sh)) {
    house[k] = rng.normal(0, 0.02);
    // early polls track name recognition: the unknown poll low
    const c = r.cands.find((x) => x.id === k)!;
    const known = clamp(0.45 + c.q * 0.04 + (c.inc ? 0.3 : 0) + c.ads / 300 + (c.player ? s.player.stats.recognition / 200 : 0) - left / 600, 0.25, 1);
    pct[k] = Math.max(0.5, v * known + house[k] + rng.normal(0, Math.sqrt((v * (1 - v)) / n)));
    tot += pct[k];
  }
  for (const k of Object.keys(pct)) pct[k] = Math.round((pct[k] / tot) * (100 - und) * 10) / 10;
  r.polls.unshift({ date: s.date, pollster: rng.pick(POLLSTERS), n, pct, und: Math.round(und) });
  if (r.polls.length > 30) r.polls.length = 30;
}
/** The polling average: the last three polls. */
export function pollAvg(r: UsPRace): Record<string, number> | undefined {
  const use = r.polls.slice(0, 3);
  if (!use.length) return undefined;
  const out: Record<string, number> = {};
  for (const p of use) for (const [k, v] of Object.entries(p.pct)) out[k] = (out[k] ?? 0) + v / use.length;
  return out;
}

// ---------------------------------------------------------------- the count
const RUNOFF_DAYS: Record<string, number> = { TX: 84, GA: 28, AL: 42, MS: 21, AR: 28, OK: 63, NC: 70, SC: 14, LA: 35, SD: 70 };
function primaryTurnout(s: GameState, r: UsPRace, area: string) {
  const year = yearOf(r.date);
  const rate = (year % 4 === 0 ? 0.31 : 0.24) * (r.office === 'president' ? 1.2 : 1);
  if (r.office === 'house' || (r.office !== 'president' && area.includes('-'))) {
    const d = SEAT_BY_ID[area.includes('-') ? area : r.seatId ?? ''];
    if (!d) return 40000;
    return Math.round(d.enrolment * rate * ((d.primaries[r.party] ?? 45) / 100));
  }
  const st = area;
  return SEATS.filter((x) => x.state === st).reduce((a, d) => a + d.enrolment * rate * ((d.primaries[r.party] ?? 45) / 100), 0);
}
/** Count a race among the candidates given (all, or a runoff's two). */
function countIt(s: GameState, rng: Rng, r: UsPRace, ids?: string[]): UsPResult {
  const by: Record<string, Record<string, number>> = {};
  const votes: Record<string, number> = {};
  let turnout = 0;
  // statewide: district by district (each district's wings, and each candidate's home turf)
  const areas = r.office === 'house' ? [r.seatId!] : SEATS.filter((d) => d.state === r.st).map((d) => d.id);
  const noise: Record<string, number> = {};
  for (const c of r.cands) noise[c.id] = rng.normal(0, 0.05);
  for (const a of areas) {
    const sh = shares(s, r, r.office === 'house' ? undefined : a, ids);
    const t = primaryTurnout(s, r, a) * (ids ? 0.7 : 1) * rng.range(0.9, 1.1);
    const local: Record<string, number> = {};
    let tot = 0;
    for (const [k, v] of Object.entries(sh)) {
      local[k] = Math.max(0.001, v * (1 + noise[k] + rng.normal(0, 0.08)));
      tot += local[k];
    }
    for (const k of Object.keys(local)) {
      local[k] /= tot;
      votes[k] = (votes[k] ?? 0) + Math.round(local[k] * t);
    }
    by[a] = Object.fromEntries(Object.entries(local).map(([k, v]) => [k, Math.round(v * 1000) / 10]));
    turnout += t;
  }
  const tot = Object.values(votes).reduce((a, b) => a + b, 0) || 1;
  const pct = Object.fromEntries(Object.entries(votes).map(([k, v]) => [k, Math.round((v / tot) * 1000) / 10]));
  return { pct, votes, turnout: Math.round(turnout), by };
}
const ranked = (res: UsPResult) => Object.entries(res.pct).sort((a, b) => b[1] - a[1]).map(([k]) => k);

function settle(s: GameState, rng: Rng, r: UsPRace, winner: string) {
  r.winner = winner;
  const key = r.office === 'senate' ? `senate-${r.st}${r.special ? '-s' : ''}-${r.party}` : `${r.office}-${r.st}-${r.party}`;
  if (r.office !== 'house') s.usPrim!.nominees[key] = winner;
  const w = s.people[winner];
  if (w) addHistory(w, s.date, `Won the ${s.parties[r.party]?.short ?? r.party} primary${r.office === 'house' ? ` for ${r.name}` : r.office === 'president' ? ' for President' : ` for ${r.office === 'senate' ? 'the Senate' : 'governor'} in ${stName(r.st)}`}`);
  for (const c of r.cands) {
    if (c.id === winner) continue;
    const p = s.people[c.id];
    if (p && !p.isPlayer && p.kind === 'candidate' && !p.seatId && !p.senate) p.kind = 'politician';
    if (p) addHistory(p, s.date, `Lost the ${s.parties[r.party]?.short ?? r.party} primary${r.office === 'house' ? ` for ${r.name}` : r.office === 'president' ? ' for President' : ` in ${stName(r.st)}`}`);
  }
  // a member of the House who wins statewide gives up the House seat; the party finds a new candidate
  if (w && w.seatId && r.office !== 'house' && s.seats[w.seatId] && (s.seats[w.seatId].memberId === w.id || s.seats[w.seatId].candidates[w.party] === w.id)) {
    const seat = s.seats[w.seatId];
    if (seat.memberId === w.id) {
      w.retiringAtElection = true;
      seat.retiring = true;
    }
    if (seat.candidates[w.party] === w.id) {
      const c = generatePerson(s, rng, { party: w.party, state: SEAT_BY_ID[w.seatId].state, year: yearOf(s.date), kind: 'candidate', minAge: 30, maxAge: 60, quality: rng.range(4, 7) });
      c.seatId = w.seatId;
      seat.candidates[w.party] = c.id;
    }
  }
  // the player's own race: the branches' ballot follows the voters
  if (r.prId && s.primary) {
    const pr = s.primary.races.find((x) => x.id === r.prId);
    if (pr) {
      pr.turnout = r.result?.turnout;
      pr.rounds = [{ ...(r.result?.votes ?? {}) }];
      pr.exhausted = [0];
      pr.order = [winner, ...r.cands.map((c) => c.id).filter((k) => k !== winner)];
      if (r.runoff) pr.runoff = 1;
      pr.counted = 1;
      applyPrimaryRace(s, rng, pr);
    }
  }
  const me = player(s);
  if (r.cands.some((c) => c.player)) {
    const won = winner === me.id;
    const res = r.runoff?.result ?? r.result!;
    const lines = ranked(res).map((k) => `${r.cands.find((c) => c.id === k)?.name ?? k} ${res.pct[k].toFixed(1)}%`).join(' · ');
    msg(s, {
      from: s.chiefOfStaffId,
      title: won ? `You won the ${r.office === 'house' ? '' : r.office === 'president' ? 'presidential ' : stName(r.st) + ' '}primary` : 'The primary is lost',
      body: won
        ? `${lines}\n\nYou are the ${s.parties[r.party]?.short} nominee${r.office === 'president' ? ' for President' : ` for ${r.name}`}. On to November.`
        : `${lines}\n\n${r.cands.find((c) => c.id === winner)?.name} is the nominee. ${r.office === 'house' && !me.seatId ? 'There will be other races.' : me.seatId ? 'You keep your seat until January.' : ''}`,
      kind: 'info',
      popup: true,
    });
    if (won && r.office === 'senate') {
      // the Senate run the usa engine follows into November
      s.flags.usRun = JSON.stringify({ office: 'senate', year: yearOf(r.date), st: r.st, party: r.party, momentum: 0, decided: true, won: true });
    }
    if (won && r.office === 'president') {
      s.flags[`presWon-${yearOf(r.date)}`] = true;
      s.flags[`presRun-${yearOf(r.date)}`] = r.party;
    }
    if (won && r.office === 'governor') s.flags.usGovRun = JSON.stringify({ st: r.st, year: yearOf(r.date), party: r.party });
    if (won && me.seatId && s.seats[me.seatId]?.memberId === me.id && r.office !== 'house') {
      me.retiringAtElection = true;
      s.seats[me.seatId].retiring = true;
      const seat = s.seats[me.seatId];
      if (seat.candidates[me.party] === me.id) {
        const c = generatePerson(s, rng, { party: me.party, state: SEAT_BY_ID[me.seatId].state, year: yearOf(s.date), kind: 'candidate', minAge: 30, maxAge: 60, quality: rng.range(4, 7) });
        c.seatId = me.seatId;
        seat.candidates[me.party] = c.id;
      }
    }
  }
}

function countStatewide(s: GameState, rng: Rng, r: UsPRace) {
  const live = r.cands.filter((c) => !c.out);
  if (live.length === 1) {
    r.result = { pct: { [live[0].id]: 100 }, votes: { [live[0].id]: Math.round(primaryTurnout(s, r, r.office === 'house' ? r.seatId! : r.st) * 0.8) }, turnout: 0, by: {} };
    settle(s, rng, r, live[0].id);
    return;
  }
  r.result = countIt(s, rng, r);
  const order = ranked(r.result);
  const need = r.st === 'NC' ? 30 : 50;
  if (US_STATE[r.st]?.runoff && r.result.pct[order[0]] < need && order.length > 2) {
    r.runoff = { date: addDays(r.date, RUNOFF_DAYS[r.st] ?? 42), ids: [order[0], order[1]] };
    for (const c of r.cands) if (!r.runoff.ids.includes(c.id)) c.out = 1;
    news(s, { outlet: 'The National Ledger', headline: `${r.name} primary (${s.parties[r.party]?.short}) heads to a runoff: ${r.cands.find((c) => c.id === order[0])?.name} v ${r.cands.find((c) => c.id === order[1])?.name}`, tone: 'neutral' });
    return;
  }
  settle(s, rng, r, order[0]);
}
function countRunoff(s: GameState, rng: Rng, r: UsPRace) {
  if (!r.runoff || r.runoff.result) return;
  r.runoff.result = countIt(s, rng, r, r.runoff.ids);
  r.runoff.winner = ranked(r.runoff.result)[0];
  settle(s, rng, r, r.runoff.winner);
}

// ---- the presidential contests
function countContest(s: GameState, rng: Rng, r: UsPRace, k: NonNullable<UsPRace['contests']>[number]) {
  const res = r.result ?? (r.result = { pct: {}, votes: {}, turnout: 0, by: {}, dels: {} });
  r.delegates = r.delegates ?? {};
  const before = { ...r.delegates };
  let tot: Record<string, number> = {};
  for (const st of k.states) {
    const sh = shares(s, r, st);
    const t = primaryTurnout(s, r, st);
    const local: Record<string, number> = {};
    let sum = 0;
    for (const [id, v] of Object.entries(sh)) {
      local[id] = Math.max(0.001, v * (1 + rng.normal(0, 0.1)));
      sum += local[id];
    }
    for (const id of Object.keys(local)) {
      local[id] /= sum;
      res.votes[id] = (res.votes[id] ?? 0) + Math.round(local[id] * t);
      tot[id] = (tot[id] ?? 0) + local[id] * t;
    }
    res.turnout += Math.round(t);
    res.by[st] = Object.fromEntries(Object.entries(local).map(([id, v]) => [id, Math.round(v * 1000) / 10]));
    // delegates: the Democrats split them in proportion above 15%; the Republicans give a state to a
    // majority winner, otherwise split above 20%
    const dels = delegatesIn(r.party, st);
    const order = Object.entries(local).sort((a, b) => b[1] - a[1]);
    let elig = order.filter(([, v]) => v >= (r.party === D ? 0.15 : 0.2));
    if (!elig.length) elig = [order[0]];
    if (r.party === R && (order[0][1] > 0.5 || k.date >= `${yearOf(k.date)}-03-15`)) elig = [order[0]];
    const es = elig.reduce((a, [, v]) => a + v, 0);
    let given = 0;
    elig.forEach(([id, v], i) => {
      const n = i === elig.length - 1 ? dels - given : Math.round((dels * v) / es);
      given += n;
      r.delegates![id] = (r.delegates![id] ?? 0) + n;
    });
  }
  const all = Object.values(res.votes).reduce((a, b) => a + b, 0) || 1;
  res.pct = Object.fromEntries(Object.entries(res.votes).map(([id, v]) => [id, Math.round((v / all) * 1000) / 10]));
  res.dels = { ...r.delegates };
  k.done = true;
  // momentum: the night's winners rise
  const night = Object.entries(tot).sort((a, b) => b[1] - a[1]);
  night.forEach(([id], i) => {
    const c = r.cands.find((x) => x.id === id);
    if (c) c.momentum = clamp(c.momentum + (i === 0 ? 6 : i === 1 ? 1.5 : -2.5), -30, 60);
  });
  const winner = r.cands.find((c) => c.id === night[0]?.[0]);
  if (winner) news(s, { outlet: 'The National Ledger', headline: `${k.label}: ${winner.name} wins${k.states.length > 1 ? ` ${night.length ? Object.values(res.by).filter((b, i) => i >= 0 && Object.entries(b).sort((a, z) => z[1] - a[1])[0]?.[0] === winner.id && k.states.includes(Object.keys(res.by)[i])).length : 0} of ${k.states.length} states` : ''} (${s.parties[r.party]?.short})`, tone: 'neutral', about: [winner.id] });
  // the field narrows
  const done = (r.contests ?? []).filter((x) => x.done).length;
  const lead = Math.max(...Object.values(r.delegates));
  for (const c of r.cands) {
    if (c.out || c.player || c.inc) continue;
    const avg = (res.pct[c.id] ?? 0);
    const dl = r.delegates[c.id] ?? 0;
    if ((done >= 2 && avg < 7) || (done >= 6 && dl < lead * 0.25) || (done >= 9 && dl < lead * 0.5)) {
      c.out = 1;
      const leader = r.cands.find((x) => (r.delegates![x.id] ?? 0) === lead);
      news(s, { outlet: 'The National Ledger', headline: `${c.name} suspends ${s.parties[r.party]?.short} presidential campaign${leader && leader.id !== c.id ? `, endorses ${leader.name}` : ''}`, tone: 'neutral', about: [c.id] });
      if (leader && leader.id !== c.id) leader.momentum += 3;
    }
  }
  void before;
  // a majority of the delegates clinches it
  const top = Object.entries(r.delegates).sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] >= (r.needed ?? 1e9) && !r.clinched) {
    r.clinched = top[0];
    settle(s, rng, r, top[0]);
  }
  if ((r.contests ?? []).every((x) => x.done) && !r.winner && top) {
    r.clinched = top[0];
    settle(s, rng, r, top[0]);
  }
}

// ---------------------------------------------------------------- the weekly cycle
export function usPrimaryWeekly(s: GameState, rng: Rng) {
  if (!s.us || !JUR.presidential) return;
  const y = yearOf(s.date);
  const year = y % 2 === 0 ? y : y + 1;
  // the season opens on 1 December the year before
  if ((!s.usPrim || s.usPrim.year < year) && s.date >= `${year - 1}-12-01`) {
    openSeason(s, rng, year);
    upNextBriefing(s, year);
  }
  shadePrimaries(s);
  const pr = s.usPrim;
  if (!pr || pr.year !== year) return;
  // the player's own House ballot, made a campaign when it is contested
  const me = player(s);
  if (!pr.camp && s.primary && !s.primary.done) {
    const mine = s.primary.races.find((r) => r.kind === 'seat' && !r.counted && r.cands.some((c) => c.id === me.id) && r.cands.length > 1);
    if (mine) {
      const hr = houseRaceFor(s, rng, mine);
      const pc = hr.cands.find((c) => c.id === me.id);
      if (pc) pc.player = 1;
      pr.races = pr.races.filter((x) => x.id !== hr.id);
      pr.races.push(hr);
      pr.camp = { raceId: hr.id, raised: 0, spent: 0, log: [{ date: s.date, text: `A primary challenge in ${mine.name}` }] };
      msg(s, { from: s.chiefOfStaffId, title: 'You have a primary', body: `${hr.cands.filter((c) => !c.player).map((c) => `${c.name} (${factionLabel(hr.party, c.faction)})`).join(', ')} filed against you in ${mine.name}. Primary day is ${fmtDate(hr.date)}. Campaign HQ has the polls, the endorsements and the field plan. Do not take this for granted: primaries are won by the side whose voters show up.`, kind: 'info', popup: true });
    }
  }
  // a run declared the old way (the Senate or the presidency) becomes a campaign in its race
  if (!pr.camp && s.flags.usRun) {
    try {
      const run = JSON.parse(String(s.flags.usRun)) as { office: string; st: string; party: string; decided?: boolean };
      if (!run.decided) {
        const r = pr.races.find((x) => x.office === run.office && (x.office === 'president' || x.st === run.st) && x.party === run.party && !x.winner);
        if (r) enterRace(s, rng, r.id);
      }
    } catch {
      /* an old save */
    }
  }
  dsaSlate(s, rng, year);
  offerOpenings(s);
  // the races go on: money, endorsements, momentum fading, the field narrowing, the polls
  const st = playerState(s);
  const myR = myPRace(s);
  for (const r of pr.races) {
    if (r.winner) continue;
    const left = days(s.date, r.date);
    for (const c of r.cands) {
      c.momentum *= 0.9;
      if (c.player) {
        c.money = s.player.money;
        c.field = clamp(c.field - 0.6 + s.player.volunteers / 900, 0, 100);
        continue;
      }
      c.money += MONEY_SCALE[r.office] * (0.01 + c.q * 0.004) * rng.range(0.6, 1.4) * (c.inc ? 1.5 : 1);
      if (left < 70) c.ads += (c.money / MONEY_SCALE[r.office]) * 1.4 * rng.range(0.5, 1.2);
      if (left < 90) c.field = clamp(c.field + rng.range(0, 1.6), 0, 100);
    }
    endorseRound(s, rng, r, left < 60 ? 0.9 : 0.35);
    const watched = r === myR || (r.st === st && r.office !== 'house') || r.office === 'president';
    if (watched && r.cands.filter((c) => !c.out).length > 1 && left >= 0) {
      const weekly = left <= 56;
      const monthly = (Math.floor(days(`${pr.year - 1}-12-01`, s.date) / 7) % 4) === 0;
      if (weekly || monthly) publishPoll(s, rng, r);
    }
  }
  if (myR && !myR.winner) campaignEvent(s, rng, myR);
  // primary day: every race decided today, in every state that votes today; the night is shown
  // when the player's state votes, the player is on a ballot, or it is a big presidential night
  const nightRaces: string[] = [];
  const nightPres: string[] = [];
  let watch = false;
  for (const r of pr.races) {
    if (r.office === 'president') {
      for (const k of r.contests ?? []) {
        if (k.done || k.date > s.date || r.winner) continue;
        countContest(s, rng, r, k);
        nightRaces.push(r.id);
        nightPres.push(k.label);
        // every presidential contest is offered as a night of its own, in the calendar's order, for both parties
        if (r.cands.filter((c) => !c.out).length > 1 || r.cands.some((c) => c.player) || k.states.includes(st)) watch = true;
      }
      continue;
    }
    if (!r.result && r.date <= s.date) {
      countStatewide(s, rng, r);
      nightRaces.push(r.id);
      // a contested Senate or Governor primary anywhere is offered too; the player can skip it at the prompt
      if (r === myR || r.st === st || r.cands.filter((c) => !c.out).length > 1) watch = true;
    } else if (r.runoff && !r.runoff.result && r.runoff.date <= s.date) {
      countRunoff(s, rng, r);
      nightRaces.push(r.id);
      watch = true;
    }
  }
  // the district primaries (and, in a state game, the legislature's) the parties hold this week
  const houseIds = (s.primary?.races ?? []).filter((x) => x.kind === 'seat' && x.date && x.date <= s.date && x.date > addDays(s.date, -7)).map((x) => x.id);
  if (houseIds.some((id) => s.primary!.races.find((x) => x.id === id)!.state === st)) watch = true;
  if (watch && (nightRaces.length || houseIds.length)) {
    const states = [...new Set([...pr.races.filter((r) => nightRaces.includes(r.id) && r.office !== 'president').map((r) => r.st), ...(s.primary?.races ?? []).filter((x) => houseIds.includes(x.id)).map((x) => x.state)])];
    const named = [st, ...states.filter((x) => x !== st)].filter((x) => states.includes(x));
    const title = nightPres.length ? [...new Set(nightPres)].join(' · ') : named.length > 1 ? `Primary night: ${named.slice(0, 3).map(stName).join(', ')}${named.length > 3 ? ` and ${named.length - 3} more` : ''}` : `${stName(named[0] ?? st)} primary night`;
    const call: UsNightCall = { date: s.date, title, st, raceIds: [...new Set(nightRaces)], houseIds, pres: nightPres.length ? [...new Set(nightPres)] : undefined };
    pr.night = call;
    (pr.nights = pr.nights ?? []).push(call);
    if (pr.nights.length > 20) pr.nights.shift();
  }
}
/** The House ballots the branches ran in the player's state that week are counted after this module,
 *  so the night picks them up when it opens. */
export function closeNight(s: GameState) {
  if (s.usPrim) s.usPrim.night = undefined;
}

/** For racesFor: the primary's nominee for an office, if there was a primary. */
export function primaryNominee(s: GameState, office: 'senate' | 'governor', st: string, party: string, special?: boolean) {
  const pr = s.usPrim;
  if (!pr) return undefined;
  const key = office === 'senate' ? `senate-${st}${special ? '-s' : ''}-${party}` : `governor-${st}-${party}`;
  const id = pr.nominees[key];
  return id && s.people[id] && s.people[id].alive !== false ? id : undefined;
}
export function presidentialNominee(s: GameState, party: string) {
  const id = s.usPrim?.nominees[`president-US-${party}`];
  return id && s.people[id] ? id : undefined;
}

/** "Run for the Senate" / "Run for President": file in this cycle's race. */
export function enterUsRun(s: GameState, rng: Rng, office: 'senate' | 'president' | 'governor'): string {
  const pr = s.usPrim;
  const me = player(s);
  if (!pr) return 'The primary season opens on 1 December.';
  const st = playerState(s);
  const r = pr.races
    .filter((x) => x.office === office && x.party === me.party && !x.winner && (office === 'president' || x.st === st))
    .sort((a, b) => Number(!!a.special) - Number(!!b.special))[0];
  if (!r) return office === 'president' ? 'There is no presidential race this cycle.' : `No ${office === 'senate' ? 'Senate seat' : 'governorship'} in ${stName(st)} is up this cycle.`;
  return enterRace(s, rng, r.id);
}
