// The campaign trail. A run for the Senate, for governor or for President is fought on the map:
// county by county in a state, state by state for the White House. Every stop is somewhere. A rally
// fills a fairground and its story runs in the next counties over; a canvass launch or a field office
// builds the organisation that turns a county's supporters into votes; a fundraiser raises most where
// the party's donors live; an ad buy covers a whole state. The other side is on the map too: it works
// the big, close counties every week of the general election, and what it has built is taken off
// what the player has.
//
// What the trail is worth is counted in points of the two-party vote. In each county the campaign's
// enthusiasm persuades (most where the county is close) and its organisation turns out the base
// (most where the party is strong); a state's number is its counties' added up by their size. In a
// primary that edge is added to the player's appeal; in November it is added to the race's own
// result, and each county's map shows where it was earned.
//
// The trail is also where the player works for the rest of the ticket: endorsing the party's
// candidates, and holding joint rallies, canvasses and fundraisers with them. Those help the
// candidate's own race, are remembered (engine/allies.ts), and build the party's enthusiasm in the
// state, which lifts its turnout and every one of its candidates a little on election day.
import { COUNTIES, COUNTIES_BY_STATE, type County } from '../data/usCounties';
import { US_STATE, US_STATE_NAMES, US_STATES, DC } from '../data/us';
import { JUR } from './jur';
import { SEATS, SEAT_BY_ID } from './model';
import { clamp, msg, player, popularityLevels, practise, skill } from './helpers';
import { fullName } from './people';
import { candidateIn, help } from './allies';
import { myPCand, myPRace } from './usPrimary';
import type { Rng } from './rng';
import type { GameState, Person } from './types';
import type { UsRace } from './usa';

const D = 'ALP';
const R = 'LIB';
const yearOf = (d: string) => +d.slice(0, 4);
const stName = (st: string) => US_STATE_NAMES[st] ?? st;
const daysTo = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 864e5);
export const countyShort = (c: County) => c.name.replace(/,\s*[A-Z]{2}$/, '');

// ---------------------------------------------------------------- the state of the trail
export type TrailOffice = 'senate' | 'governor' | 'president';
export interface TrailRun {
  office: TrailOffice;
  /** the state of a Senate or governor's race; 'US' for the presidency */
  st: string;
  year: number;
  party: string;
  phase: 'primary' | 'general';
  /** the day it is decided: primary day (the next contest for President), then election day */
  day: string;
  special?: boolean;
}
export interface TrailLog {
  date: string;
  kind: string;
  fips?: string;
  st?: string;
  text: string;
  rival?: 1;
}
export interface UsTrail {
  /** the general elections held when this trail began (special elections aside): a new cycle starts a new trail */
  cycle: number;
  /** by county: the organisation on the ground and the enthusiasm (each 0 to 100) */
  ground: Record<string, number>;
  buzz: Record<string, number>;
  /** by county: what the other side has built there */
  foe: Record<string, number>;
  /** by state: paid media on the air, the player's and the other side's */
  air: Record<string, number>;
  foeAir: Record<string, number>;
  visits: Record<string, number>;
  /** field offices, by county, with the day each opened */
  offices: Record<string, string>;
  /** by state: the party's enthusiasm (0 to 100), built by rallies and joint events */
  pep: Record<string, number>;
  /** the party's candidates the player has endorsed, and the joint events held with each */
  endorsed: Record<string, string>;
  joint: Record<string, number>;
  /** statewide candidates the player has worked for: points on their race */
  boost: Record<string, number>;
  raised: number;
  spent: number;
  /** stops made this week */
  stops: number;
  log: TrailLog[];
  /** the run the player has been briefed on */
  told?: string;
}
/** How many general elections the game has seen: what a cycle is counted by. */
export const cycleOf = (s: Pick<GameState, 'elections'>) => s.elections.reduce((a, e) => a + (e.kind === 'by-election' ? 0 : 1), 0);
const fresh = (s: GameState): UsTrail => ({ cycle: cycleOf(s), ground: {}, buzz: {}, foe: {}, air: {}, foeAir: {}, visits: {}, offices: {}, pep: {}, endorsed: {}, joint: {}, boost: {}, raised: 0, spent: 0, stops: 0, log: [] });
/** The trail of this cycle, begun if there is none. */
export function trailOf(s: GameState): UsTrail {
  if (!s.usTrail || s.usTrail.cycle !== cycleOf(s)) s.usTrail = fresh(s);
  return s.usTrail;
}
const EMPTY: UsTrail = { cycle: -1, ground: {}, buzz: {}, foe: {}, air: {}, foeAir: {}, visits: {}, offices: {}, pep: {}, endorsed: {}, joint: {}, boost: {}, raised: 0, spent: 0, stops: 0, log: [] };
/** The trail to read from (never written to): an empty one before the first stop. */
export const trailView = (s: GameState): UsTrail => (s.usTrail && s.usTrail.cycle === cycleOf(s) ? s.usTrail : EMPTY);

// ---------------------------------------------------------------- the run
/** The statewide or presidential race the player is a candidate in right now. */
export function trailRun(s: GameState): TrailRun | undefined {
  if (!s.us || !JUR.presidential) return undefined;
  const me = player(s);
  const pr = s.usPrim;
  const y = yearOf(s.date);
  const year = y % 2 === 0 ? y : y + 1;
  if (!pr || pr.year !== year) return undefined;
  const r = myPRace(s);
  const c = myPCand(s);
  if (r && c && !c.out && r.office !== 'house' && !r.winner) {
    const next = r.office === 'president' ? (r.contests ?? []).find((k) => !k.done)?.date ?? r.date : r.runoff && !r.runoff.result && r.result ? r.runoff.date : r.date;
    return { office: r.office, st: r.office === 'president' ? 'US' : r.st, year, party: r.party, phase: 'primary', day: next, special: r.special };
  }
  // the nominee, until the votes are counted
  const el = s.electionDate;
  if (yearOf(el) !== year || s.date > el || s.phase === 'electionNight') return undefined;
  for (const [key, id] of Object.entries(pr.nominees)) {
    if (id !== me.id) continue;
    const [office, st, a, b] = key.split('-');
    if (office === 'president') return { office: 'president', st: 'US', year, party: b ?? a ?? me.party, phase: 'general', day: el };
    if (office === 'senate' || office === 'governor') return { office, st, year, party: (a === 's' ? b : a) ?? me.party, phase: 'general', day: el, special: a === 's' };
  }
  if (year % 4 === 0 && s.us.nominees?.[me.party]?.personId === me.id) return { office: 'president', st: 'US', year, party: me.party, phase: 'general', day: el };
  return undefined;
}
const runKey = (r: TrailRun) => `${r.office}-${r.st}-${r.year}-${r.phase}`;
/** The states the player may campaign in: the whole country in a national game, the one state in a state game. */
export function trailStates(s: GameState): string[] {
  if (JUR.id === 'usst') {
    const st = SEATS[0]?.state;
    return st ? [st] : [];
  }
  return [...US_STATES.map((x) => x.code), 'DC'];
}
/** Where the trail opens: the state of the run, or the player's own. */
export function trailHome(s: GameState): string {
  const run = trailRun(s);
  if (run && run.st !== 'US') return run.st;
  const me = player(s);
  return me.senate?.state ?? SEAT_BY_ID[me.seatId ?? '']?.state ?? s.player.homeState ?? trailStates(s)[0] ?? 'IA';
}

// ---------------------------------------------------------------- counties
let BY_FIPS: Record<string, County> | undefined;
export const countyOf = (fips: string): County | undefined => (BY_FIPS ?? (BY_FIPS = Object.fromEntries(COUNTIES.map((c) => [c.fips, c]))))[fips];
const TOTAL: Record<string, number> = {};
export const stateVotes = (st: string) => TOTAL[st] ?? (TOTAL[st] = (COUNTIES_BY_STATE[st] ?? []).reduce((a, c) => a + c.votes, 0) || 1);
const NEAR = new Map<string, string[]>();
/** A county's nearest neighbours in its own state (the same television market, near enough). */
export function nearby(fips: string, n = 6): string[] {
  let all = NEAR.get(fips);
  if (!all) {
    const c = countyOf(fips);
    all = c ? (COUNTIES_BY_STATE[c.st] ?? []).filter((x) => x.fips !== fips).map((x) => [x.fips, Math.hypot(x.c[0] - c.c[0], x.c[1] - c.c[1])] as [string, number]).sort((a, b) => a[1] - b[1]).slice(0, 8).map((x) => x[0]) : [];
    NEAR.set(fips, all);
  }
  return all.slice(0, n);
}
/** The player's party's share of the two-party vote in a county in 2024. */
export const leanFor = (party: string, c: County) => (party === R ? 100 - c.d24 : c.d24);
/** How big a county is for the purposes of a crowd, a venue and a bill (1 is about 50,000 votes). */
const sizeOf = (c: County) => clamp(Math.sqrt(c.votes / 50000), 0.35, 4.5);

// ---------------------------------------------------------------- what the trail is worth
export interface CountyEdge {
  /** points of the two-party vote, for the player, in this county */
  edge: number;
  mine: number;
  theirs: number;
}
/** One county: what the player's enthusiasm and organisation are worth there, less the other side's. */
export function countyEdge(t: UsTrail, c: County, party: string, primary = false): CountyEdge {
  const g = t.ground[c.fips] ?? 0;
  const b = t.buzz[c.fips] ?? 0;
  const f = t.foe[c.fips] ?? 0;
  if (!g && !b && !f) return { edge: 0, mine: 0, theirs: 0 };
  if (primary) {
    const mine = b * 0.03 + g * 0.03;
    return { edge: mine, mine, theirs: 0 };
  }
  const lean = leanFor(party, c);
  // persuasion works where a county is close; turnout pays where the party's own voters live
  const swingy = clamp(1 - Math.abs(lean - 50) / 55, 0.35, 1);
  const base = clamp((lean - 35) / 30, 0, 1);
  const mine = (b * 0.03 + g * 0.015) * swingy + (g * 0.024 + b * 0.014) * base;
  const theirs = f * 0.026 * (swingy * 0.6 + (1 - base) * 0.4 + 0.2);
  return { edge: mine - theirs, mine, theirs };
}
export interface StateEdge {
  /** the whole state, in points of the two-party vote for the player (capped) */
  edge: number;
  /** its parts: the counties' work, the air war, the other side */
  field: number;
  air: number;
  foe: number;
  /** each county's own edge less the state's: where the map moves more or less than the state */
  local: Record<string, number>;
}
/** A state: its counties added up by size, with the air war on top. */
export function stateEdge(s: GameState, st: string, primary = false, party = player(s).party): StateEdge {
  const t = trailView(s);
  const cs = COUNTIES_BY_STATE[st] ?? [];
  let mine = 0;
  let theirs = 0;
  let w = 0;
  const each: Record<string, number> = {};
  for (const c of cs) {
    // a primary is decided by the party's own voters: its counties count for their share of them
    const k = primary ? c.votes * Math.max(8, leanFor(party, c)) : c.votes;
    w += k;
    const e = countyEdge(t, c, party, primary);
    if (!e.edge && !e.mine) continue;
    mine += e.mine * k;
    theirs += e.theirs * k;
    each[c.fips] = e.edge;
  }
  w = w || 1;
  const field = mine / w;
  const air = (t.air[st] ?? 0) * 0.025;
  const foe = primary ? 0 : theirs / w + (t.foeAir[st] ?? 0) * 0.022;
  const raw = field + air - foe;
  const edge = clamp(raw, -4, 7);
  const mean = Object.entries(each).reduce((a, [f, e]) => a + e * (countyOf(f)?.votes ?? 0), 0) / stateVotes(st);
  const local: Record<string, number> = {};
  for (const [f, e] of Object.entries(each)) local[f] = clamp(e - mean, -6, 8);
  if (mean) for (const c of cs) if (local[c.fips] === undefined) local[c.fips] = clamp(-mean, -6, 8);
  return { edge, field, air, foe, local };
}
/** The player's appeal in a primary from the trail (added on the scale the primaries are run on). */
export function primaryTrailBoost(s: GameState, office: string, st: string, area?: string): number {
  if (!s.usTrail || office === 'house') return 0;
  if (office !== 'president') return stateEdge(s, st, true).edge * 0.2;
  if (area) return stateEdge(s, area, true).edge * 0.22;
  // the national picture: every state worked counts for its size
  let sum = 0;
  let w = 0;
  const seen = new Set<string>();
  for (const f of [...Object.keys(s.usTrail.ground), ...Object.keys(s.usTrail.buzz)]) seen.add(countyOf(f)?.st ?? '');
  for (const x of Object.keys(s.usTrail.air)) seen.add(x);
  for (const x of US_STATES) {
    const v = stateVotes(x.code);
    w += v;
    if (seen.has(x.code)) sum += stateEdge(s, x.code, true).edge * v;
  }
  return (sum / (w || 1)) * 0.3;
}
/** The party's enthusiasm in a state (0 to 100). */
export const enthusiasm = (s: GameState, st: string) => trailView(s).pep[st] ?? 0;
/** Election day: what the enthusiasm is worth to each of the party's candidates in the state (points). */
export function trailCoattail(s: GameState, st: string, party: string): number {
  if (!s.usTrail || party !== s.people[s.player.personId]?.party) return 0;
  return (trailView(s).pep[st] ?? 0) * 0.012;
}
/** Election day: how much more of the state turns out (a share of the turnout it would have had). */
export const trailTurnout = (s: GameState, st: string) => (s.usTrail ? (trailView(s).pep[st] ?? 0) * 0.0006 : 0);

/** The player's influence with voters in a state: how much their name on a stage or a mailer is worth (0.15 to 1.2). */
export function clout(s: GameState, st: string): number {
  const me = player(s);
  const lv = popularityLevels(s);
  const home = (me.senate?.state ?? SEAT_BY_ID[me.seatId ?? '']?.state ?? s.player.homeState) === st;
  const pop = (JUR.id === 'usst' || home ? lv.state : lv.national) / 100;
  let office = 0;
  if (s.us?.presidentId === me.id) office = 0.35;
  else if (s.us?.governors[st]?.personId === me.id) office = 0.3;
  else if (me.senate?.state === st) office = 0.25;
  else if (home) office = 0.08;
  return clamp(0.15 + (s.player.stats.recognition / 100) * 0.35 + pop * 0.3 + office, 0.15, 1.2);
}

// ---------------------------------------------------------------- the stops
export type TrailAct = 'rally' | 'stop' | 'townhall' | 'canvass' | 'office' | 'fundraiser' | 'barnstorm' | 'ads';
export const TRAIL_ACTS: { id: TrailAct; name: string; desc: string; hours: number; energy: number }[] = [
  { id: 'rally', name: 'Hold A Rally', desc: 'A crowd, the local news and a sign-up sheet. Enthusiasm here and in the counties around it.', hours: 8, energy: 12 },
  { id: 'barnstorm', name: 'Barnstorm The Region', desc: 'A day on the bus: this county and the five nearest, a short stop in each.', hours: 13, energy: 20 },
  { id: 'stop', name: 'Main Street Stop', desc: 'A diner, a county fair, a shift change. Free, and worth most in small counties.', hours: 4, energy: 6 },
  { id: 'townhall', name: 'Town Hall', desc: 'Take the hard questions. Answers what the other side has been saying here.', hours: 6, energy: 9 },
  { id: 'canvass', name: 'Launch A Canvass', desc: 'Send the volunteers out with turf and clipboards. Builds the organisation here.', hours: 6, energy: 10 },
  { id: 'office', name: 'Open A Field Office', desc: 'A storefront with phones and a paid organiser. Keeps building here and next door, every week.', hours: 3, energy: 3 },
  { id: 'fundraiser', name: 'Hold A Fundraiser', desc: 'A donor evening. Raises most in big counties where your party is strong.', hours: 5, energy: 7 },
  { id: 'ads', name: 'Buy Ads In The State', desc: 'Television and digital across the whole state for two weeks.', hours: 2, energy: 2 },
];
const officeScale = (run?: TrailRun) => (run?.office === 'president' ? 2.5 : run ? 1 : 0.5);
/** What a stop costs here. */
export function trailCost(s: GameState, act: TrailAct, fips: string): { hours: number; energy: number; money: number } {
  const def = TRAIL_ACTS.find((a) => a.id === act)!;
  const c = countyOf(fips);
  const sz = c ? sizeOf(c) : 1;
  const k = officeScale(trailRun(s));
  const st = c?.st ?? '';
  const money =
    act === 'rally' ? 12000 * sz * k
    : act === 'barnstorm' ? 16000 * k
    : act === 'townhall' ? 3000 * sz * k
    : act === 'canvass' ? 8000 * sz * k
    : act === 'office' ? 30000 * Math.pow(sz, 0.8) * k
    : act === 'ads' ? 150000 * Math.sqrt(stateVotes(st) / 2e6) * k
    : 0;
  return { hours: def.hours, energy: def.energy, money: Math.round(money / 500) * 500 };
}
/** Why a stop cannot be made here (nothing when it can). */
export function trailBlock(s: GameState, act: TrailAct, fips: string): string | undefined {
  const c = countyOf(fips);
  if (!c) return 'Pick a county';
  if (!trailStates(s).includes(c.st)) return 'That is outside this game';
  if (s.phase !== 'term' && s.phase !== 'campaign') return 'Not now';
  const run = trailRun(s);
  if (!run && (act === 'office' || act === 'ads' || act === 'fundraiser' || act === 'canvass')) return 'For your own statewide or presidential campaign';
  if (run && run.st !== 'US' && run.st !== c.st && act !== 'rally' && act !== 'stop') return `Your race is in ${stName(run.st)}`;
  if (act === 'office' && trailView(s).offices[fips]) return 'You have an office here';
  const cost = trailCost(s, act, fips);
  if (s.player.hours < cost.hours) return 'Not enough hours left this week';
  if (s.player.energy < cost.energy) return 'You are too tired';
  if (s.player.money < cost.money) return `Costs $${cost.money.toLocaleString('en-US')}`;
  return undefined;
}
function note(s: GameState, t: UsTrail, kind: string, text: string, c?: County, rival?: boolean) {
  t.log.unshift({ date: s.date, kind, text, ...(c ? { fips: c.fips, st: c.st } : {}), ...(rival ? { rival: 1 as const } : {}) });
  if (t.log.length > 60) t.log.length = 60;
  // the primary campaign's own diary keeps a line too
  const camp = s.usPrim?.camp;
  if (!rival && camp && trailRun(s)?.phase === 'primary') {
    camp.log.unshift({ date: s.date, text });
    if (camp.log.length > 40) camp.log.length = 40;
  }
}
const add = (m: Record<string, number>, k: string, v: number, cap = 100) => (m[k] = clamp((m[k] ?? 0) + v, 0, cap));
const freshness = (t: UsTrail, fips: string) => 1 / (1 + (t.visits[fips] ?? 0) * 0.3);

/** Make a stop on the trail in a county. `withKey` shares the stage with one of the party's candidates. */
export function trailDo(s: GameState, rng: Rng, act: TrailAct, fips: string, withKey?: string): string {
  const why = trailBlock(s, act, fips);
  if (why) return why;
  const c = countyOf(fips)!;
  const t = trailOf(s);
  const run = trailRun(s);
  const me = player(s);
  const cost = trailCost(s, act, fips);
  s.player.hours -= cost.hours;
  s.player.energy -= cost.energy;
  s.player.money -= cost.money;
  t.spent += cost.money;
  const camp = run?.phase === 'primary' ? s.usPrim?.camp : undefined;
  const pc = run?.phase === 'primary' ? myPCand(s) : undefined;
  if (camp) camp.spent += cost.money;
  const cha = skill(s, 'charisma');
  const sz = sizeOf(c);
  const w = c.votes / stateVotes(c.st);
  const fr = freshness(t, fips);
  const name = `${countyShort(c)}, ${c.st}`;
  const mine = !run || run.st === 'US' || run.st === c.st;
  const guest = withKey ? ticket(s, c.st).find((x) => x.key === withKey) : undefined;
  let out = '';
  switch (act) {
    case 'rally': {
      const crowd = Math.round((250 + cha * 110 + s.player.stats.recognition * 14) * sz * (run?.office === 'president' ? 2.2 : 1) * (1 + (t.buzz[fips] ?? 0) / 120) * (guest ? 1.25 : 1) * rng.range(0.7, 1.3));
      const gain = (20 + cha * 1.3) * fr * (guest ? 1.15 : 1);
      if (mine) {
        add(t.buzz, fips, gain);
        for (const n of nearby(fips, 6)) add(t.buzz, n, gain * 0.35);
        add(t.ground, fips, 3);
      }
      add(t.pep, c.st, 2 + 9 * Math.sqrt(w) + (guest ? 2 : 0));
      s.player.volunteers += Math.round(crowd / 70);
      s.player.stats.recognition = clamp(s.player.stats.recognition + (run?.office === 'president' ? 0.6 : 0.4), 0, 100);
      if (pc) {
        pc.momentum = clamp(pc.momentum + (3 + cha * 0.45) * fr, -30, 60);
        pc.field = clamp(pc.field + 1.5, 0, 100);
      }
      practise(s, 'charisma', 0.4);
      out = `${crowd.toLocaleString('en-US')} people at your rally in ${name}${guest ? `, with ${fullName(guest.person)} on the stage beside you` : ''}. The local stations led with it.`;
      if (guest) out += ' ' + credit(s, t, guest, 'rally', rng);
      break;
    }
    case 'barnstorm': {
      const stops = [fips, ...nearby(fips, 5)];
      for (const f of stops) {
        const k = freshness(t, f);
        if (mine) {
          add(t.buzz, f, (11 + cha * 0.7) * k);
          add(t.ground, f, 2.5);
        }
        t.visits[f] = (t.visits[f] ?? 0) + 1;
      }
      t.visits[fips] -= 1;
      add(t.pep, c.st, 3 + 14 * Math.sqrt(stops.reduce((a, f) => a + (countyOf(f)?.votes ?? 0), 0) / stateVotes(c.st)));
      s.player.volunteers += Math.round(10 + cha * 2);
      if (pc) pc.momentum = clamp(pc.momentum + 2 * fr, -30, 60);
      out = `${stops.length} counties in a day, from ${countyShort(c)} to ${countyShort(countyOf(stops[stops.length - 1])!)}: courthouse steps, a diner, a union hall, a high-school gym.`;
      break;
    }
    case 'stop': {
      const small = clamp(1.6 - sz * 0.4, 0.6, 1.5);
      if (mine) {
        add(t.buzz, fips, 9 * fr * small);
        add(t.ground, fips, 4 * small);
      }
      add(t.pep, c.st, 0.6 + 3 * Math.sqrt(w));
      s.player.stats.recognition = clamp(s.player.stats.recognition + 0.15, 0, 100);
      out = `${rng.pick(['Coffee at the diner on the square', 'An hour at the county fair', 'The plant gate at shift change', 'Friday-night football and a lot of handshakes', 'The farmers’ market, stall by stall'])} in ${name}. ${rng.pick(['The weekly paper put it on the front page.', 'People said nobody running statewide had been through in years.', 'A dozen new volunteers signed up.'])}`;
      break;
    }
    case 'townhall': {
      const per = skill(s, 'persuasion');
      if (mine) {
        add(t.buzz, fips, 9 * fr);
        t.foe[fips] = Math.max(0, (t.foe[fips] ?? 0) - (10 + per * 1.2));
        for (const n of nearby(fips, 3)) t.foe[n] = Math.max(0, (t.foe[n] ?? 0) - 3);
      }
      add(t.pep, c.st, 0.5 + 3 * Math.sqrt(w));
      if (pc) pc.x += 0.02 + per * 0.004;
      practise(s, 'persuasion', 0.4);
      out = `Ninety minutes of questions in ${name}. ${(t.foe[fips] ?? 0) > 0 || !mine ? 'You took the other side’s attacks head on.' : 'Nobody left early.'}`;
      break;
    }
    case 'canvass': {
      const vol = 1 + Math.min(1.2, Math.sqrt(Math.max(0, s.player.volunteers)) / 22);
      const gain = (11 + skill(s, 'management') * 0.8) * vol * (1 - (t.ground[fips] ?? 0) / 130);
      add(t.ground, fips, gain);
      for (const n of nearby(fips, 2)) add(t.ground, n, gain * 0.2);
      if (pc) pc.field = clamp(pc.field + 3 + 25 * w, 0, 100);
      out = `Your volunteers knocked on ${Math.round((900 + gain * 260) * sz).toLocaleString('en-US')} doors in ${name}. Organisation there: ${Math.round(t.ground[fips])} of 100.`;
      break;
    }
    case 'office': {
      t.offices[fips] = s.date;
      add(t.ground, fips, 18);
      for (const n of nearby(fips, 4)) add(t.ground, n, 6);
      if (pc) pc.field = clamp(pc.field + 3 + 30 * w, 0, 100);
      out = `Your field office in ${name} is open: phones, turf maps and a paid organiser. It keeps building here and in the counties around it.`;
      break;
    }
    case 'fundraiser': {
      const lean = leanFor(me.party, c);
      const amt = Math.round(((60000 * Math.pow(sz, 0.9) * (0.45 + lean / 100) * (0.6 + skill(s, 'networking') * 0.09 + s.player.stats.recognition / 120) * rng.range(0.75, 1.3) * (run?.office === 'president' ? 6 : 1) * (1 + (pc?.momentum ?? 0) / 90)) / (1 + (t.visits['$' + fips] ?? 0) * 0.5)) / 100) * 100;
      t.visits['$' + fips] = (t.visits['$' + fips] ?? 0) + 1;
      s.player.money += amt;
      t.raised += amt;
      if (camp) camp.raised += amt;
      if (pc) pc.money += amt;
      practise(s, 'networking', 0.3);
      out = `The donor evening in ${name} raised $${amt.toLocaleString('en-US')}.`;
      break;
    }
    case 'ads': {
      add(t.air, c.st, 20 + rng.range(0, 8));
      if (pc) pc.ads += run?.office === 'president' ? 6 + 40 * (stateVotes(c.st) / 150e6) : 20;
      s.player.stats.recognition = clamp(s.player.stats.recognition + 0.5, 0, 100);
      out = `Your ads are on the air across ${stName(c.st)} for the next two weeks.`;
      break;
    }
  }
  if (act !== 'barnstorm' && act !== 'ads' && act !== 'fundraiser') t.visits[fips] = (t.visits[fips] ?? 0) + 1;
  if (act === 'barnstorm') t.visits[fips] = (t.visits[fips] ?? 0) + 1;
  t.stops += 1;
  note(s, t, act, out, c);
  return out;
}

// ---------------------------------------------------------------- the ticket
export interface TicketRow {
  key: string;
  kind: 'president' | 'senate' | 'governor' | 'house';
  st: string;
  /** what they are running for */
  title: string;
  person: Person;
  seatId?: string;
  /** sits in the office now */
  inc: boolean;
  endorsed: boolean;
  joint: number;
}
/** The party's candidates on the ballot in a state this November: the ones the player can stand beside. */
export function ticket(s: GameState, st: string): TicketRow[] {
  const me = player(s);
  const party = me.party;
  if (!s.us || (party !== D && party !== R)) return [];
  const t = trailView(s);
  const out: TicketRow[] = [];
  const y = yearOf(s.date);
  const year = y % 2 === 0 ? y : y + 1;
  const row = (key: string, kind: TicketRow['kind'], title: string, p: Person | undefined, inc: boolean, seatId?: string) => {
    if (!p || p.id === me.id || p.alive === false) return;
    out.push({ key, kind, st, title, person: p, seatId, inc, endorsed: !!t.endorsed[key], joint: t.joint[key] ?? 0 });
  };
  const pr = s.usPrim?.year === year ? s.usPrim : undefined;
  if (year % 4 === 0 && JUR.id === 'us') {
    const id = s.us.nominees?.[party]?.personId ?? pr?.nominees[`president-US-${party}`] ?? (s.us.presParty === party && s.us.presTerm === 1 ? s.us.presidentId : undefined);
    row('president', 'president', 'President', id ? s.people[id] : undefined, id === s.us.presidentId);
  }
  if (pr) {
    for (const [key, id] of Object.entries(pr.nominees)) {
      const [office, state, a, b] = key.split('-');
      if (state !== st || (office !== 'senate' && office !== 'governor')) continue;
      if (((a === 's' ? b : a) ?? '') !== party) continue;
      const p = s.people[id];
      row(`${office}-${st}${a === 's' ? '-s' : ''}`, office, office === 'senate' ? `U.S. Senate${a === 's' ? ' (special)' : ''}` : 'Governor', p, office === 'senate' ? !!p?.senate : s.us.governors[st]?.personId === id);
    }
    // before the primary: a sitting senator or governor who is running again with no one against them
    for (const r of pr.races) {
      if (r.st !== st || r.party !== party || r.winner || (r.office !== 'senate' && r.office !== 'governor')) continue;
      const live = r.cands.filter((c) => !c.out);
      if (live.length === 1 && !out.some((x) => x.key === `${r.office}-${st}${r.special ? '-s' : ''}`)) row(`${r.office}-${st}${r.special ? '-s' : ''}`, r.office, r.office === 'senate' ? 'U.S. Senate' : 'Governor', s.people[live[0].id], !!live[0].inc);
    }
  }
  for (const d of SEATS) {
    if (d.state !== st || d.list) continue;
    const p = candidateIn(s, d.id);
    if (p) row(`seat:${d.id}`, 'house', d.name, p, s.seats[d.id]?.memberId === p.id, d.id);
  }
  return out;
}
/** The good a joint event or an endorsement does the candidate's own race, and the favour it earns. */
function credit(s: GameState, t: UsTrail, x: TicketRow, kind: 'rally' | 'canvass' | 'fundraiser' | 'endorse', rng?: Rng, scale = 1): string {
  const k = clout(s, x.st);
  const tired = 1 / (1 + (t.joint[x.key] ?? 0) * 0.45);
  const pts = (kind === 'endorse' ? 0.2 + k * 0.45 : kind === 'rally' ? 0.25 + k * 0.5 : kind === 'canvass' ? 0.3 + k * 0.2 : 0.15 + k * 0.25) * tired * scale * (s.phase === 'campaign' ? 1.25 : 1);
  if (x.seatId) {
    const seat = s.seats[x.seatId];
    if (seat) {
      seat.campaign[x.person.party] = (seat.campaign[x.person.party] ?? 0) + pts;
      seat.visits = (seat.visits ?? 0) + (kind === 'endorse' ? 0 : 1);
    }
  } else {
    t.boost[x.key] = clamp((t.boost[x.key] ?? 0) + pts * 0.8, 0, 2.5);
  }
  if (kind === 'endorse') t.endorsed[x.key] = s.date;
  else t.joint[x.key] = (t.joint[x.key] ?? 0) + 1;
  help(s, x.person, (kind === 'endorse' ? 6 : kind === 'fundraiser' ? 10 : 9) * scale, kind === 'endorse' ? 1 : 2);
  void rng;
  return `Worth about ${pts.toFixed(1)} points to ${x.person.first} ${x.person.last}’s race.`;
}
/** Endorse one of the party's candidates. */
export function trailEndorse(s: GameState, st: string, key: string): string {
  const x = ticket(s, st).find((r) => r.key === key);
  if (!x) return 'There is no candidate of your party there.';
  if (x.endorsed) return `You have endorsed ${fullName(x.person)}.`;
  if (s.player.hours < 1) return 'Not enough hours left this week';
  s.player.hours -= 1;
  const t = trailOf(s);
  const out = `You endorsed ${fullName(x.person)} for ${x.kind === 'house' ? x.title : x.title + (x.kind === 'president' ? '' : ` in ${stName(st)}`)}. ${credit(s, t, x, 'endorse')}`;
  note(s, t, 'endorse', out);
  return out;
}
/** Endorse every candidate of the party in a state at once (each worth a little less than one by one). */
export function trailEndorseAll(s: GameState, st: string): string {
  const rows = ticket(s, st).filter((r) => !r.endorsed);
  if (!rows.length) return 'You have endorsed the whole ticket here.';
  if (s.player.hours < 3) return 'Not enough hours left this week';
  s.player.hours -= 3;
  const t = trailOf(s);
  for (const x of rows) credit(s, t, x, 'endorse', undefined, 0.7);
  add(t.pep, st, 2);
  const out = `You endorsed the whole ${player(s).party === R ? 'Republican' : 'Democratic'} ticket in ${stName(st)}: ${rows.length} candidate${rows.length === 1 ? '' : 's'}, in one statement and one photograph.`;
  note(s, t, 'endorse', out);
  return out;
}
export type JointAct = 'rally' | 'canvass' | 'fundraiser';
export const JOINT_ACTS: { id: JointAct; name: string; hours: number; energy: number; money: number }[] = [
  { id: 'rally', name: 'Rally Together', hours: 7, energy: 12, money: 8000 },
  { id: 'canvass', name: 'Canvass Their District', hours: 8, energy: 14, money: 0 },
  { id: 'fundraiser', name: 'Headline Their Fundraiser', hours: 5, energy: 8, money: 0 },
];
/** A joint event with one of the party's candidates, in their own race. */
export function trailJoint(s: GameState, rng: Rng, st: string, key: string, act: JointAct): string {
  const x = ticket(s, st).find((r) => r.key === key);
  if (!x) return 'There is no candidate of your party there.';
  if (s.phase !== 'term' && s.phase !== 'campaign') return 'Not now';
  const def = JOINT_ACTS.find((a) => a.id === act)!;
  if (s.player.hours < def.hours) return 'Not enough hours left this week';
  if (s.player.energy < def.energy) return 'You are too tired';
  if (s.player.money < def.money) return `Costs $${def.money.toLocaleString('en-US')}`;
  s.player.hours -= def.hours;
  s.player.energy -= def.energy;
  s.player.money -= def.money;
  const t = trailOf(s);
  t.spent += def.money;
  const who = fullName(x.person);
  const where = x.kind === 'house' ? x.title : stName(st);
  let out = '';
  if (act === 'rally') {
    const crowd = Math.round((300 + skill(s, 'charisma') * 120 + s.player.stats.recognition * 16) * (x.kind === 'house' ? 1 : 2.5) * rng.range(0.7, 1.3));
    add(t.pep, st, x.kind === 'house' ? 4 : 7);
    s.player.volunteers += Math.round(crowd / 90);
    out = `${crowd.toLocaleString('en-US')} people came out for you and ${who} in ${where}. ${credit(s, t, x, 'rally', rng)}`;
  } else if (act === 'canvass') {
    add(t.pep, st, x.kind === 'house' ? 3 : 4);
    out = `A day on the doors with ${who} in ${where}. ${credit(s, t, x, 'canvass', rng)}`;
  } else {
    const raised = Math.round(((x.kind === 'house' ? 9000 : 60000) + skill(s, 'networking') * (x.kind === 'house' ? 2600 : 14000) + s.player.stats.recognition * (x.kind === 'house' ? 150 : 900)) * rng.range(0.7, 1.3) / 100) * 100;
    out = `Your name on the invitation raised $${raised.toLocaleString('en-US')} for ${who}. ${credit(s, t, x, 'fundraiser', rng)}`;
  }
  t.stops += 1;
  note(s, t, 'joint', out);
  return out;
}

// ---------------------------------------------------------------- week by week
const closeness = (d24: number) => clamp(1 - Math.abs(d24 - 50) / 14, 0.05, 1);
/** A few different picks, each by weight. */
function pickSome<T>(rng: Rng, items: readonly T[], weight: (t: T) => number, n: number): T[] {
  const out = new Set<T>();
  for (let i = 0; i < n * 3 && out.size < Math.min(n, items.length); i++) out.add(rng.weighted(items, weight));
  return [...out];
}
/** The other side's week: it works the big, close counties, and buys time where the race is tight. */
function rivalWeek(s: GameState, rng: Rng, t: UsTrail, run: TrailRun) {
  const left = daysTo(s.date, run.day);
  if (left < 0) return;
  // the last two months are the heaviest
  const heat = left <= 60 ? 1.5 : left <= 120 ? 1 : 0.6;
  const states = run.st === 'US' ? pickSome(rng, US_STATES, (x) => x.ev * closeness(x.dem24) ** 2, 3).map((x) => x.code) : [run.st];
  let said = false;
  for (const st of states) {
    const cs = COUNTIES_BY_STATE[st] ?? [];
    if (!cs.length) continue;
    const picks = pickSome(rng, cs, (c) => Math.pow(c.votes, 0.75) * clamp(1 - Math.abs(c.d24 - 50) / 60, 0.3, 1), run.st === 'US' ? 1 : 2);
    for (const c of picks) {
      add(t.foe, c.fips, rng.range(9, 16) * heat);
      for (const n of nearby(c.fips, 5)) add(t.foe, n, 4 * heat);
      if (!said && rng.chance(0.7)) {
        said = true;
        note(s, t, 'rival', `${rivalName(s, run)} ${rng.pick(['held a rally in', 'opened an office in', 'spent the day in', 'went door to door in'])} ${countyShort(c)}, ${c.st}.`, c, true);
      }
    }
    add(t.foeAir, st, rng.range(1.5, 3.5) * heat * (run.st === 'US' ? closeness(US_STATE[st]?.dem24 ?? 50) + 0.2 : 1));
  }
}
/** The name of the player's opponent in November, if it is known. */
export function rivalName(s: GameState, run: TrailRun): string {
  const other = run.party === D ? R : D;
  const id = run.office === 'president' ? s.us?.nominees?.[other]?.personId ?? s.usPrim?.nominees[`president-US-${other}`] : s.usPrim?.nominees[`${run.office}-${run.st}${run.special ? '-s' : ''}-${other}`];
  const p = id ? s.people[id] : undefined;
  return p ? fullName(p) : `The ${other === D ? 'Democratic' : 'Republican'} campaign`;
}
/** Each week: enthusiasm fades, offices keep building, small donors give, and the other side moves. */
export function usTrailWeekly(s: GameState, rng: Rng) {
  if (!s.us || !JUR.presidential) return;
  if (s.usTrail && s.usTrail.cycle !== cycleOf(s)) delete s.usTrail;
  const run = trailRun(s);
  if (!run && !s.usTrail) return;
  const t = trailOf(s);
  t.stops = 0;
  for (const k of Object.keys(t.buzz)) if ((t.buzz[k] *= 0.94) < 0.5) delete t.buzz[k];
  for (const k of Object.keys(t.foe)) if ((t.foe[k] *= 0.96) < 0.5) delete t.foe[k];
  for (const k of Object.keys(t.air)) if ((t.air[k] *= 0.88) < 0.5) delete t.air[k];
  for (const k of Object.keys(t.foeAir)) if ((t.foeAir[k] *= 0.93) < 0.5) delete t.foeAir[k];
  for (const k of Object.keys(t.pep)) if ((t.pep[k] *= 0.975) < 0.3) delete t.pep[k];
  for (const f of Object.keys(t.offices)) {
    if ((t.ground[f] ?? 0) < 85) add(t.ground, f, 1.6, 85);
    for (const n of nearby(f, 4)) if ((t.ground[n] ?? 0) < 60) add(t.ground, n, 0.6, 60);
  }
  if (!run) return;
  if (t.told !== runKey(run)) {
    t.told = runKey(run);
    const where = run.st === 'US' ? 'every state in the country' : `every ${run.st === 'LA' ? 'parish' : 'county'} of ${stName(run.st)}`;
    msg(s, {
      from: s.chiefOfStaffId,
      title: run.phase === 'primary' ? 'The campaign map is open' : `The general election: ${run.office === 'president' ? 'fifty states' : stName(run.st)}`,
      body: `\u2060${run.phase === 'primary' ? `You are running for ${run.office === 'president' ? 'President' : run.office === 'senate' ? 'the Senate' : 'governor'}, and the race is on the map.` : `You are the nominee. From now to election day the other side is working the same map you are.`}\n\nOpen the Campaign view on the map bar. It shows ${where}: pick one and hold a rally, make a main street stop, launch a canvass, open a field office or hold a fundraiser there. Enthusiasm fades week by week and has to be renewed; organisation stays. Big, close counties are worth the most, and each visit to the same place is worth less than the last.\n\nThe Ticket tab lists every candidate of the party in the state. Endorse them and share a stage with them: it helps their races, they remember it, and it builds the enthusiasm that lifts the whole ticket.`,
      kind: 'info',
      popup: true,
    });
  }
  // small donors: they give to campaigns they have heard of and are excited by
  const pep = run.st === 'US' ? Object.values(t.pep).reduce((a, b) => a + b, 0) / 20 : t.pep[run.st] ?? 0;
  const online = Math.round(((run.office === 'president' ? 250000 : 20000) * (0.4 + s.player.stats.recognition / 60) * (1 + pep / 40) * rng.range(0.8, 1.25)) / 100) * 100;
  s.player.money += online;
  t.raised += online;
  if (run.phase === 'primary') {
    const camp = s.usPrim?.camp;
    const pc = myPCand(s);
    if (camp) camp.raised += online;
    if (pc) pc.money += online;
  } else rivalWeek(s, rng, t, run);
}

// ---------------------------------------------------------------- election day
/** Put the trail into the races counted on election night: the player's own, and the ticket's. */
export function applyTrail(s: GameState, races: UsRace[]) {
  if (!s.usTrail || s.usTrail.cycle !== cycleOf(s)) return;
  const me = player(s);
  const party = me.party;
  const sign = party === D ? 1 : party === R ? -1 : 0;
  if (!sign) return;
  const t = s.usTrail;
  for (const r of races) {
    const mineId = r.cands[party];
    if (!mineId) continue;
    if (mineId === me.id) {
      const e = stateEdge(s, r.st);
      r.offset += sign * e.edge;
      r.trail = Math.round(e.edge * 10) / 10;
      const local: Record<string, number> = {};
      for (const [f, v] of Object.entries(e.local)) if (Math.abs(v) >= 0.05) local[f] = Math.round(sign * v * 10) / 10;
      if (Object.keys(local).length) r.local = local;
    } else {
      const key = r.office === 'president' ? 'president' : `${r.office}-${r.st}${r.special ? '-s' : ''}`;
      const pts = (t.boost[key] ?? 0) * (r.office === 'president' ? 0.5 : 1) + (t.pep[r.st] ?? 0) * 0.012;
      if (pts) r.offset += sign * pts;
    }
  }
}

/** After the count: what the trail was worth in the player's own race, in a sentence (nothing if they did not run). */
export function trailVerdict(races: UsRace[], meId: string, party: string): string {
  const mine = races.filter((r) => r.cands[party] === meId && r.trail !== undefined && r.pct);
  if (!mine.length) return '';
  const fmt = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`;
  if (mine[0].office === 'president') {
    const top = [...mine].sort((a, b) => (b.trail ?? 0) - (a.trail ?? 0)).filter((r) => (r.trail ?? 0) >= 0.3).slice(0, 3);
    // a state is turned by the trail when its margin is smaller than twice what the trail was worth there
    const turned = mine.filter((r) => r.winner === party && (r.trail ?? 0) > 0 && Math.abs((r.pct![D] ?? r.pct!.IND ?? 0) - (r.pct![R] ?? 0)) < (r.trail ?? 0) * 2);
    if (!top.length) return 'Your campaign on the trail moved no state by much.';
    return `On the trail your campaign was worth most in ${top.map((r) => `${stName(r.st)} (${fmt(r.trail ?? 0)})`).join(', ')}.${turned.length ? ` It was the difference in ${turned.map((r) => stName(r.st)).join(', ')}.` : ''}`;
  }
  const r = mine[0];
  const margin = Math.abs((r.pct![D] ?? r.pct!.IND ?? 0) - (r.pct![R] ?? 0));
  const t = r.trail ?? 0;
  const won = r.winner === party;
  return `Your campaign on the trail was worth ${fmt(t)} points${won && t > 0 && margin < t * 2 ? ': more than you won by' : !won && t < 0 && margin < -t * 2 ? ': the other side out-organised you by more than you lost by' : ''}.`;
}

// ---------------------------------------------------------------- for the screen
export interface TrailSummary {
  run?: TrailRun;
  daysLeft?: number;
  /** the campaign's worth in the run's state (a statewide run), in points */
  edge?: StateEdge;
  offices: number;
  counties: number;
  endorsed: number;
}
export function trailSummary(s: GameState): TrailSummary {
  const run = trailRun(s);
  const t = trailView(s);
  return {
    run,
    daysLeft: run ? daysTo(s.date, run.day) : undefined,
    edge: run && run.st !== 'US' ? stateEdge(s, run.st, run.phase === 'primary') : undefined,
    offices: Object.keys(t.offices).length,
    counties: new Set([...Object.keys(t.ground), ...Object.keys(t.buzz)]).size,
    endorsed: Object.keys(t.endorsed).length,
  };
}
/** The electoral votes of a state. */
export const evOf = (st: string) => (st === 'DC' ? DC.ev : US_STATE[st]?.ev ?? 0);
