// The United States beside Congress: the President and Vice President, the Cabinet (drawn from
// outside Congress), the hundred senators in their three classes, the fifty governors, and the
// statewide races decided on Election Day (the Senate seats up that year, the governorships up that
// year and, every four years, the Electoral College).
//
// A statewide race is counted from the same ballots as the state's House races: on election night
// each race's vote is the House vote counted so far in the state's districts, moved by what is
// particular to that race (the candidates, incumbency, ticket-splitting the state is known for).
import { JUR } from './jur';
import { SEATS, SEAT_BY_ID, modelPrimaries } from './model';
import { generatePerson, addHistory, fullName } from './people';
import { news, log, msg, player } from './helpers';
import { US_STATES, US_STATE, US_STATE_NAMES, DC, senateClassIn, govNextAfter, usPrimaryDay, SENATE_SPECIALS, GOV_2025, SENATE_2026_FLIPS } from '../data/us';
import { PORTFOLIOS } from '../data/creator';
import { Rng } from './rng';
import { callByElection } from './byelection';
import { primaryNominee, presidentialNominee } from './usPrimary';
import { assignLeadership, leadersStale } from './usLeadership';
import { applyTrail, trailVerdict } from './usTrail';
import type { ElectionNight, GameState, Person } from './types';

export type UsParty = string;
export interface UsGovernor {
  party: string;
  personId: string;
  since: string;
}
/** One statewide race on a general election night. */
export interface UsRace {
  id: string;
  st: string;
  office: 'senate' | 'governor' | 'president';
  /** the Senate class, and whether it is a special election for the rest of a term */
  cls?: 1 | 2 | 3;
  special?: boolean;
  /** each party's candidate */
  cands: Record<string, string>;
  incParty?: string;
  /** the race's Democratic two-party share less the state's House vote (points) */
  offset: number;
  /** the minor-party share (%) */
  minor: number;
  winner?: string;
  pct?: Record<string, number>;
  calledAt?: number;
  /** the player's own race: what their campaign on the trail was worth (points, already in the offset),
   *  and how far each county runs from the state because of it (points of the Democratic share) */
  trail?: number;
  local?: Record<string, number>;
}
export interface UsYear {
  year: number;
  date: string;
  races: UsRace[];
  /** presidential years: electoral votes won */
  ev?: Record<string, number>;
  presWinner?: string;
}
export interface UsData {
  presidentId: string;
  vpId: string;
  presParty: string;
  presSince: string;
  /** the President's term: 1 or 2 (a second-term President cannot run again) */
  presTerm: 1 | 2;
  governors: Record<string, UsGovernor>;
  /** the parties' nominees for the next presidential election, and their running mates */
  nominees?: Record<string, { personId: string; vpId?: string }>;
  history: UsYear[];
  /** the leaders of Congress, by post and party (engine/usLeadership.ts) */
  leaders?: Record<string, string>;
}

const D = 'ALP';
const R = 'LIB';
export const isUS = () => JUR.id === 'us' || JUR.id === 'usst';
export const stateName = (st: string) => US_STATE_NAMES[st] ?? st;
const yearOf = (d: string) => +d.slice(0, 4);

// ---------------------------------------------------------------- the start of the game
/** Outsiders for the Cabinet: Secretaries who do not sit in Congress. */
export function usCabinet(s: GameState, rng: Rng, party: string, since: string) {
  const year = yearOf(s.date);
  const keep = new Set(s.government.ministry.filter((m) => s.people[m.personId]?.isPlayer).map((m) => m.personId));
  for (const m of s.government.ministry) {
    const old = s.people[m.personId];
    if (!old || keep.has(old.id)) continue;
    // a member of Congress keeps their seat and loses the Cabinet post
    if (old.seatId || old.senate) {
      old.office = undefined;
      old.portfolio = undefined;
    }
    const p = generatePerson(s, rng, { party, year, minAge: 42, maxAge: 72, quality: rng.range(5, 8.5), occupation: rng.pick(['Lawyer', 'Business executive', 'Former governor', 'Retired general', 'Investment banker', 'Former member of Congress', 'Economist']) });
    p.portfolio = m.role;
    p.office = m.role === 'Treasury' ? 'Treasurer' : m.role === 'Attorney-General' ? 'Attorney-General' : `Minister for ${m.role}`;
    addHistory(p, since, `Confirmed by the Senate as ${p.office}`);
    m.personId = p.id;
  }
}

/** The US State scenario: the Governor and Lieutenant Governor, the state's agencies and its
 *  senate (January 2025). */
export function usstSetup(s: GameState, rng: Rng) {
  const code = SEATS[0]?.state ?? 'PA';
  const st = US_STATE[code];
  const year = yearOf(s.date);
  const party = st?.gov ?? R;
  const gov = s.government;
  const houseLeader = s.people[gov.pmId];
  if (houseLeader && houseLeader.seatId) houseLeader.office = 'House Majority Leader';
  const g = generatePerson(s, rng, { party, state: code, year, minAge: 46, maxAge: 72, quality: rng.range(6, 8.5), occupation: rng.pick(['Lawyer', 'Former attorney general', 'Businessman', 'Former mayor', 'Former state senator']) });
  g.office = 'Prime Minister';
  g.kind = 'politician';
  const since = `${(st?.govNext ?? 2026) - (st?.govTerm ?? 4)}-01-${code === 'VA' || code === 'NJ' ? '15' : '06'}`;
  addHistory(g, since, `Inaugurated as Governor of ${stateName(code)}`);
  const lt = generatePerson(s, rng, { party, state: code, year, minAge: 38, maxAge: 66, quality: rng.range(5, 7.5) });
  lt.office = 'Deputy Prime Minister';
  lt.kind = 'politician';
  addHistory(lt, since, `Sworn in as Lieutenant Governor of ${stateName(code)}`);
  s.leaders[party] = g.id;
  s.deputies[party] = lt.id;
  gov.pmId = g.id;
  gov.deputyId = lt.id;
  gov.party = party;
  gov.bloc = party === D ? 'labor' : 'coalition';
  gov.since = since;
  usCabinet(s, rng, party, since);
  s.us = { presidentId: g.id, vpId: lt.id, presParty: party, presSince: since, presTerm: st?.govLimited ? 2 : 1, governors: { [code]: { party, personId: g.id, since } }, history: [] };
  usNewCongress(s);
}

/** The President, the Vice President, the Cabinet, the Senate and the governors (January 2025). */
export function usSetup(s: GameState, rng: Rng) {
  const year = yearOf(s.date);
  const gov = s.government;
  // the House member the setup chose to lead the governing party leads it in the House instead
  const houseLeader = s.people[gov.pmId];
  if (houseLeader && houseLeader.seatId) houseLeader.office = 'House Majority Leader';
  const houseDeputy = s.people[gov.deputyId];
  if (houseDeputy && houseDeputy.seatId) houseDeputy.office = 'House Majority Whip';
  const pres = generatePerson(s, rng, { party: R, faction: 'maga', year, minAge: 74, maxAge: 79, quality: 7.5, occupation: 'Businessman' });
  pres.office = 'Prime Minister';
  pres.kind = 'politician';
  pres.birthplace = 'New York, NY';
  addHistory(pres, '2017-01-20', 'Inaugurated as President of the United States');
  addHistory(pres, '2021-01-20', 'Left the White House');
  addHistory(pres, '2025-01-20', 'Inaugurated for a second term as President of the United States');
  const vp = generatePerson(s, rng, { party: R, faction: 'maga', year, minAge: 39, maxAge: 44, quality: 7, occupation: 'Lawyer' });
  vp.office = 'Deputy Prime Minister';
  vp.kind = 'politician';
  addHistory(vp, '2023-01-03', 'Sworn in as a Senator for Ohio');
  addHistory(vp, '2025-01-20', 'Sworn in as Vice President of the United States');
  s.leaders[R] = pres.id;
  s.leaderHistory[R] = [{ personId: pres.id, from: '2025-01-20' }];
  s.deputies[R] = vp.id;
  gov.pmId = pres.id;
  gov.deputyId = vp.id;
  gov.since = '2025-01-20';
  usCabinet(s, rng, R, '2025-01-20');
  // ---- the Senate: two senators a state, in three classes
  const sinceOf = (c: 1 | 2 | 3) => (c === 1 ? '2025-01-03' : c === 2 ? '2021-01-03' : '2023-01-03');
  for (const st of US_STATES) {
    for (const [c, party] of Object.entries(st.sen) as [string, string][]) {
      const cls = +c as 1 | 2 | 3;
      const p = generatePerson(s, rng, { party, state: st.code, year, minAge: 40, maxAge: 78, quality: rng.range(4.5, 8) });
      p.kind = 'politician';
      const special = SENATE_SPECIALS[2026]?.includes(st.code) && cls === 3;
      p.senate = { state: st.code, cls: cls === 2 || special ? 'next' : 'continuing', since: special ? '2025-01-21' : sinceOf(cls), usClass: cls, ...(special ? { special: 2026 } : {}) };
      p.firstElected = special ? 2025 : +sinceOf(cls).slice(0, 4) - 6 * rng.int(0, 3);
      addHistory(p, `${p.firstElected}-01-03`, special ? `Appointed a Senator for ${st.name}` : `Elected a Senator for ${st.name}`);
    }
  }
  // the parties' leaders in the Senate
  const sens = (party: string) => Object.values(s.people).filter((p) => p.senate && p.party === party).sort((a, b) => b.quality - a.quality);
  const smaj = sens(R)[0];
  if (smaj) smaj.office = 'Senate Majority Leader';
  const smin = sens(D)[0];
  if (smin) smin.office = 'Senate Minority Leader';
  syncUsSenate(s);
  // ---- the governors
  const governors: Record<string, UsGovernor> = {};
  for (const st of US_STATES) {
    const p = generatePerson(s, rng, { party: st.gov, state: st.code, year, minAge: 44, maxAge: 72, quality: rng.range(5, 8.5) });
    p.kind = 'politician';
    p.office = `Governor of ${st.name}`;
    const since = `${st.govNext - st.govTerm}-01-${st.code === 'VA' || st.code === 'NJ' ? '15' : '05'}`;
    addHistory(p, since, `Inaugurated as Governor of ${st.name}`);
    governors[st.code] = { party: st.gov, personId: p.id, since };
  }
  // the Democratic Socialists in the House (the Squad's seats)
  const squad: string[] = [];
  for (const id of ['ny-14', 'mi-12', 'pa-12', 'tx-35']) {
    const m = s.people[s.seats[id]?.memberId ?? ''];
    if (m && m.party === D && !m.isPlayer) { m.faction = 'prog'; squad.push(m.id); }
  }
  // (the DSA is an organisation that endorses Democrats, not a faction of the party: its members sit as progressives)
  s.flags.dsaEndorsed = JSON.stringify(squad);
  s.us = { presidentId: pres.id, vpId: vp.id, presParty: R, presSince: '2025-01-20', presTerm: 2, governors, history: [] };
  usNewCongress(s);
}

/** The Senate's composition by state, from the senators in the game. */
export function syncUsSenate(s: GameState) {
  const out: Record<string, Record<string, number>> = {};
  for (const p of Object.values(s.people)) {
    if (!p.senate || p.alive === false || p.retired) continue;
    const st = (out[p.senate.state] = out[p.senate.state] ?? {});
    st[p.party] = (st[p.party] ?? 0) + 1;
  }
  s.senate = out;
}

/** Senate seats by party (independents who caucus with the Democrats counted as independents). */
export function senateCount(s: GameState) {
  const out: Record<string, number> = {};
  for (const st of Object.values(s.senate)) for (const [p, n] of Object.entries(st)) out[p] = (out[p] ?? 0) + n;
  return out;
}
/** The Senate majority: 51, or 50 with the Vice President's casting vote. */
export function senateControl(s: GameState) {
  const c = senateCount(s);
  const dem = (c[D] ?? 0) + (c.IND ?? 0);
  const rep = c[R] ?? 0;
  const vpParty = s.us?.presParty ?? s.government.party;
  return dem > 50 || (dem === 50 && vpParty === D) ? D : rep > 50 || (rep === 50 && vpParty === R) ? R : vpParty;
}

// ---------------------------------------------------------------- the races in a year
/** The state's House vote at the base election, Democratic share of the two-party vote. */
function baseHouseDem(st: string) {
  let d = 0;
  let r = 0;
  for (const x of SEATS) {
    if (x.state !== st) continue;
    d += x.primaries.ALP ?? 0;
    r += x.primaries.LIB ?? 0;
  }
  return d + r > 0 ? (d / (d + r)) * 100 : 50;
}

/** The House vote in a state as it stands today: the Democrats' share of the two-party vote, from the
 *  model of every district (the same vote a statewide race is counted from on election night). */
export function stateHouseNow(s: GameState, st: string): number {
  let d = 0;
  let r = 0;
  for (const x of SEATS) {
    if (x.state !== st || x.list) continue;
    const v = modelPrimaries(s, x.id);
    const w = x.enrolment || 1;
    d += (v[D] ?? 0) * w;
    r += (v[R] ?? 0) * w;
  }
  return d + r > 0 ? (d / (d + r)) * 100 : STATE_DEM24(st);
}
const STATE_DEM24 = (st: string) => (st === 'DC' ? DC.dem24 : US_STATE[st]?.dem24 ?? 50);
/** Where a statewide race would be expected to finish today, before anyone's campaign on the trail:
 *  the Democrats' share of the two-party vote. `houseDem` is the state's House vote (stateHouseNow). */
export function raceOutlook(s: GameState, office: 'senate' | 'governor' | 'president', st: string, year: number, houseDem: number, special?: boolean): number {
  const q = (id?: string) => (id ? s.people[id]?.quality ?? 5 : 5);
  if (office === 'president') {
    const nom = s.us?.nominees ?? {};
    const pd = nom[D]?.personId ?? presidentialNominee(s, D);
    const pr = nom[R]?.personId ?? presidentialNominee(s, R);
    if (st === 'DC') return clampPct(houseDem + 40);
    return clampPct(houseDem + STATE_DEM24(st) - baseHouseDem(st) + (q(pd) - q(pr)) * 0.6);
  }
  const d = primaryNominee(s, office, st, D, special);
  const r = primaryNominee(s, office, st, R, special);
  const midterm = year % 4 === 2;
  const presParty = s.us?.presParty ?? s.government.party;
  if (office === 'governor') {
    const g = s.us?.governors[st];
    const runs = g && (d === g.personId || r === g.personId);
    return clampPct(houseDem + (50 - baseHouseDem(st)) * 0.22 + (runs ? (g!.party === D ? 4 : -4) : 0) + (q(d) - q(r)) * 0.9 + (midterm ? (presParty === D ? -1.5 : 1.5) : 0));
  }
  const cls = senateClassIn(year);
  const inc = Object.values(s.people).find((p) => p.senate?.state === st && p.alive !== false && !p.retired && (special ? p.senate.special === year && p.senate.usClass !== cls : p.senate.usClass === cls));
  const edge = inc && !inc.retiringAtElection && (inc.id === d || inc.id === r || (!d && !r)) ? (inc.party === R ? -3 : 3) : 0;
  return clampPct(houseDem + edge + (q(d) - q(r)) * 0.9);
}
const clampPct = (v: number) => Math.max(3, Math.min(97, v));

/** The statewide races on the ballot at a general election in a year. */
export function racesFor(s: GameState, rng: Rng, year: number): UsRace[] {
  const out: UsRace[] = [];
  const cls = senateClassIn(year);
  const q = (id?: string) => (id ? s.people[id]?.quality ?? 5 : 5);
  const run = usRun(s);
  const cand = (party: string, st: string, office: string, incumbent?: Person, special?: boolean) => {
    // the primary decided it
    const nom = s.usPrim?.year === year && (office === 'senate' || office === 'governor') ? primaryNominee(s, office, st, party, special) : undefined;
    if (nom) return nom;
    if (run?.won && run.office === office && run.st === st && run.party === party && run.year === year) return s.player.personId;
    if (incumbent && incumbent.party === party && !incumbent.retiringAtElection && !(run?.won && run.office === office && run.st === st && run.party === party && run.year === year)) return incumbent.id;
    // a member of the House from the state often runs statewide
    const reps = SEATS.filter((d) => d.state === st && s.seats[d.id]?.holder === party).map((d) => s.people[s.seats[d.id].memberId]).filter((p) => p && !p.isPlayer && !p.retiringAtElection);
    if (reps.length && rng.chance(office === 'senate' ? 0.45 : 0.3)) {
      const p = rng.pick(reps);
      return p.id;
    }
    const p = generatePerson(s, rng, { party, state: st, year, kind: 'candidate', minAge: 38, maxAge: 68, quality: rng.range(4, 8), occupation: rng.pick(['State senator', 'Attorney general', 'Businessman', 'Former prosecutor', 'Mayor', 'Veteran', 'Lieutenant governor', 'State treasurer']) });
    addHistory(p, `${year}-${String(US_STATE[st]?.primary[0] + 1 || 6).padStart(2, '0')}-15`, `Won the ${s.parties[party]?.short ?? party} primary for ${office === 'senate' ? 'the Senate' : 'governor'} in ${stateName(st)}`);
    return p.id;
  };
  const presParty = s.us?.presParty ?? s.government.party;
  const midterm = year % 4 === 2;
  for (const st of US_STATES) {
    // the Senate: the class up this year, and any special election
    // a state game's senators are the state senate's, not the US Senate's
    const senators = JUR.id === 'usst' ? [] : Object.values(s.people).filter((p) => p.senate?.state === st.code && p.alive !== false && !p.retired);
    const seats = senators.filter((p) => p.senate!.usClass === cls || p.senate!.special === year);
    for (const inc of seats) {
      const special = inc.senate!.special === year && inc.senate!.usClass !== cls;
      const cands: Record<string, string> = {};
      // an independent senator who caucuses with the Democrats runs without a Democrat against them
      if (inc.party === 'IND') cands.IND = inc.id;
      else cands[D] = cand(D, st.code, 'senate', inc, special);
      cands[R] = cand(R, st.code, 'senate', inc, special);
      if (inc.party === 'IND') delete cands[D];
      const incEdge = inc.retiringAtElection ? 0 : (inc.party === D || inc.party === 'IND' ? 1 : -1) * 3;
      out.push({ id: `sen-${st.code}${special ? '-s' : ''}`, st: st.code, office: 'senate', cls: inc.senate!.usClass, special, cands, incParty: inc.party, offset: incEdge + (q(cands[D] ?? cands.IND) - q(cands[R])) * 0.9 + rng.normal(0, 3.2), minor: rng.range(1, 3.5) });
    }
    // governors
    if (govNextAfter(st.code, year - 1) === year && s.us?.governors[st.code]) {
      const g = s.us.governors[st.code];
      const inc = s.people[g.personId];
      const runs = inc && !st.govLimited && rng.chance(0.85) ? inc : undefined;
      const cands: Record<string, string> = { [D]: cand(D, st.code, 'governor', runs), [R]: cand(R, st.code, 'governor', runs) };
      // governors run on their own records: the state's partisanship matters less than for Congress
      const local = (50 - baseHouseDem(st.code)) * 0.22;
      const edge = runs ? (runs.party === D ? 4 : -4) : 0;
      out.push({ id: `gov-${st.code}`, st: st.code, office: 'governor', cands, incParty: g.party, offset: local + edge + (q(cands[D]) - q(cands[R])) * 0.9 + rng.normal(0, 3.6) + (midterm ? (presParty === D ? -1.5 : 1.5) : 0), minor: rng.range(1, 3) });
    }
  }
  // the presidency
  if (year % 4 === 0 && JUR.id === 'us') {
    const nom = s.us?.nominees ?? {};
    const pd = nom[D]?.personId ?? s.leaders[D];
    const pr = nom[R]?.personId ?? s.leaders[R];
    for (const st of [...US_STATES, { code: 'DC' } as { code: string }]) {
      const pres = st.code === 'DC' ? DC.dem24 : US_STATE[st.code].dem24;
      const offset = st.code === 'DC' ? 40 : pres - baseHouseDem(st.code) + (q(pd) - q(pr)) * 0.6 + rng.normal(0, 1.2);
      out.push({ id: `pres-${st.code}`, st: st.code, office: 'president', cands: { [D]: pd, [R]: pr }, incParty: presParty, offset, minor: rng.range(1, 2.5) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- counting
/** The House vote counted so far in a state (two-party Democratic share and the share counted). */
export function stateHouseCount(night: ElectionNight, st: string, final = false) {
  let d = 0;
  let r = 0;
  let counted = 0;
  let total = 0;
  for (const [id, ns] of Object.entries(night.seats)) {
    if (SEAT_BY_ID[id]?.state !== st) continue;
    const src = final ? ns.truth ?? ns.counted : ns.counted;
    const k = final ? ns.formalTotal / 100 : 1;
    d += (src.ALP ?? 0) * k;
    r += (src.LIB ?? 0) * k;
    counted += ns.countedTotal;
    total += ns.formalTotal;
  }
  return { dem: d + r > 0 ? (d / (d + r)) * 100 : 50, counted: total ? counted / total : 0, votes: total };
}

/** A race's result as counted so far: each party's share, the share of the vote counted. */
export function raceCount(night: ElectionNight, r: UsRace, final = false) {
  const st = r.st === 'DC' ? null : stateHouseCount(night, r.st, final);
  // DC has no voting member: its count follows the clock from 8pm
  const counted = st ? (final ? 1 : st.counted) : final ? 1 : Math.max(0, Math.min(1, (night.clock - 1200) / 90));
  const base = st ? st.dem : 50;
  const dem2 = Math.max(3, Math.min(97, base + r.offset));
  const minor = r.minor;
  const pct: Record<string, number> = {};
  const left = r.cands.IND && !r.cands[D] ? 'IND' : D;
  pct[left] = (dem2 * (100 - minor)) / 100;
  pct[R] = ((100 - dem2) * (100 - minor)) / 100;
  pct.OTH = minor;
  return { pct, counted, winner: pct[left] > pct[R] ? left : R, margin: Math.abs(pct[left] - pct[R]) };
}

/** Call a race once the count makes it safe (the networks call landslides as the polls close). */
export function callRaces(night: ElectionNight & { us?: UsYear }, clock: number) {
  if (!night.us) return [] as UsRace[];
  const fresh: UsRace[] = [];
  for (const r of night.us.races) {
    if (r.calledAt) continue;
    const close = r.st === 'DC' ? DC.close : US_STATE[r.st]?.close ?? 1200;
    if (clock < close) continue;
    const c = raceCount(night, r);
    const fin = raceCount(night, r, true);
    // the exit polls call a safe state at poll closing; a close one waits for most of the vote
    const need = fin.margin > 18 ? 0 : fin.margin > 10 ? 0.25 : fin.margin > 5 ? 0.55 : fin.margin > 2 ? 0.8 : 0.97;
    if (c.counted >= need && c.winner === fin.winner) {
      r.calledAt = clock;
      r.winner = fin.winner;
      r.pct = fin.pct;
      fresh.push(r);
    }
  }
  return fresh;
}

/** Electoral votes won so far (called states), and what each candidate leads in. */
export function electoralVotes(night: ElectionNight & { us?: UsYear }) {
  const won: Record<string, number> = {};
  const lead: Record<string, number> = {};
  for (const r of night.us?.races ?? []) {
    if (r.office !== 'president') continue;
    const ev = r.st === 'DC' ? DC.ev : US_STATE[r.st]?.ev ?? 0;
    const c = raceCount(night, r);
    if (r.calledAt && r.winner) won[r.winner] = (won[r.winner] ?? 0) + ev;
    else if (c.counted > 0) lead[c.winner] = (lead[c.winner] ?? 0) + ev;
  }
  return { won, lead };
}

/** Set up the night's statewide races (a general election only). */
export function usNight(s: GameState, rng: Rng, night: ElectionNight) {
  const year = yearOf(night.date);
  const races = racesFor(s, rng, year);
  (night as ElectionNight & { us?: UsYear }).us = { year, date: night.date, races };
  // the real 2026 midterms: the Senate races land as they really did (the House has been steered
  // seat by seat, engine/realSteer.ts); the player's own race is theirs to win or lose
  if (night.date === '2026-11-03' && !s.flags.startVote) {
    const me = s.player.personId;
    for (const r of races) {
      if (r.office !== 'senate' || Object.values(r.cands).includes(me)) continue;
      const want = SENATE_2026_FLIPS.includes(r.st) ? D : r.incParty === 'IND' ? 'IND' : r.incParty;
      const dem2 = stateHouseCount(night, r.st, true).dem + r.offset;
      if ((want === D || want === 'IND') && dem2 < 51) r.offset += 51.2 + rng.range(0, 4) - dem2;
      if (want === R && dem2 > 49) r.offset -= dem2 - (48.8 - rng.range(0, 4));
    }
  }
  // the campaign trail: the player's own race, and the candidates they stood beside
  applyTrail(s, races);
}

// ---------------------------------------------------------------- after the count
/** Fill the offices the general election decided: senators, governors and the President. */
export function usApplyResults(s: GameState, rng: Rng, night: ElectionNight & { us?: UsYear }) {
  const yr = night.us;
  if (!yr || !s.us) return;
  const year = yr.year;
  const me = player(s);
  for (const r of yr.races) {
    const f = raceCount(night, r, true);
    r.winner = f.winner;
    r.pct = f.pct;
    r.calledAt = r.calledAt ?? 1600;
  }
  // ---- the Senate
  for (const r of yr.races.filter((x) => x.office === 'senate')) {
    const winId = r.cands[r.winner!];
    const win = s.people[winId];
    const olds = Object.values(s.people).filter((p) => p.senate?.state === r.st && (r.special ? p.senate.special === year : p.senate.usClass === r.cls && p.senate.special !== year) && p.alive !== false && !p.retired);
    for (const o of olds) {
      if (o.id === winId) continue;
      addHistory(o, s.electionDate, o.retiringAtElection ? `Retired from the Senate` : `Defeated for re-election to the Senate in ${stateName(r.st)}`);
      o.senate = undefined;
      if (!o.isPlayer) o.retired = true;
      o.office = undefined;
    }
    if (win) {
      const was = !!win.senate;
      if (win.seatId && !win.isPlayer) {
        // a member of the House elected to the Senate leaves the House: their district is open
        const seat = s.seats[win.seatId];
        if (seat && seat.memberId === win.id) seat.memberId = '';
        win.seatId = undefined;
      }
      win.senate = { state: r.st, cls: 'next', since: `${year + 1}-01-03`, usClass: r.cls ?? senateClassIn(year) };
      win.kind = 'politician';
      win.firstElected = win.firstElected ?? year;
      addHistory(win, s.electionDate, `${was ? 'Re-elected' : 'Elected'} a Senator for ${stateName(r.st)}${r.special ? ' (special election)' : ''} with ${r.pct![r.winner!].toFixed(1)}%`);
    }
    for (const [p, id] of Object.entries(r.cands)) if (p !== r.winner && s.people[id] && !olds.some((o) => o.id === id)) addHistory(s.people[id], s.electionDate, `Lost the Senate race in ${stateName(r.st)} (${r.pct![p]?.toFixed(1)}%)`);
  }
  syncUsSenate(s);
  // ---- governors
  for (const r of yr.races.filter((x) => x.office === 'governor')) {
    const g = s.us.governors[r.st];
    const winId = r.cands[r.winner!];
    const win = s.people[winId];
    const old = s.people[g?.personId];
    if (old && old.id !== winId) {
      addHistory(old, s.electionDate, `Left office as Governor of ${stateName(r.st)}`);
      old.office = undefined;
    }
    if (win && JUR.id === 'usst') {
      // the state's own governor: the executive
      const same = old?.id === winId;
      if (!same) {
        const oldLt = s.people[s.us.vpId];
        if (oldLt && oldLt.id !== winId) oldLt.office = undefined;
        if (old && !old.isPlayer) old.retired = true;
        const lt = generatePerson(s, rng, { party: r.winner!, state: r.st, year, minAge: 40, maxAge: 66, quality: rng.range(5, 7.5) });
        lt.kind = 'politician';
        lt.office = 'Deputy Prime Minister';
        addHistory(lt, `${year + 1}-01-06`, `Sworn in as Lieutenant Governor of ${stateName(r.st)}`);
        if (win.seatId) {
          const seat = s.seats[win.seatId];
          if (seat?.memberId === win.id) seat.memberId = '';
          win.seatId = undefined;
        }
        win.office = 'Prime Minister';
        s.us.presidentId = win.id;
        s.us.vpId = lt.id;
        s.us.presParty = r.winner!;
        s.us.presSince = `${year + 1}-01-06`;
        s.us.presTerm = 1;
        s.leaders[r.winner!] = win.id;
        s.deputies[r.winner!] = lt.id;
        if (win.isPlayer) {
          s.player.role = 'leader';
          s.flags.usPersonal = `You won the race for governor with ${r.pct![r.winner!].toFixed(1)}%. You will be sworn in in January.`;
        }
      } else s.us.presTerm = 2;
      addHistory(win, s.electionDate, `${same ? 'Re-elected' : 'Elected'} Governor of ${stateName(r.st)} with ${r.pct![r.winner!].toFixed(1)}%`);
      s.us.governors[r.st] = { party: r.winner!, personId: winId, since: same ? g.since : `${year + 1}-01-06` };
      continue;
    }
    if (win) {
      if (win.isPlayer) {
        s.flags.usPersonal = `You won the race for Governor of ${stateName(r.st)} with ${r.pct![r.winner!].toFixed(1)}%. You leave Congress in January for the governor’s mansion.`;
        s.player.role = 'member';
      }
      win.office = `Governor of ${stateName(r.st)}`;
      if (win.seatId && !win.isPlayer) {
        const seat = s.seats[win.seatId];
        if (seat && seat.memberId === win.id) seat.memberId = '';
        win.seatId = undefined;
      }
      addHistory(win, s.electionDate, `${old?.id === winId ? 'Re-elected' : 'Elected'} Governor of ${stateName(r.st)} with ${r.pct![r.winner!].toFixed(1)}%`);
      s.us.governors[r.st] = { party: r.winner!, personId: winId, since: old?.id === winId ? g.since : `${year + 1}-01-${r.st === 'VA' || r.st === 'NJ' ? '15' : '05'}` };
    }
  }
  // ---- the presidency
  if (yr.races.some((x) => x.office === 'president')) {
    const ev: Record<string, number> = {};
    for (const r of yr.races.filter((x) => x.office === 'president')) ev[r.winner!] = (ev[r.winner!] ?? 0) + (r.st === 'DC' ? DC.ev : US_STATE[r.st].ev);
    yr.ev = ev;
    const winner = (ev[D] ?? 0) >= 270 ? D : (ev[R] ?? 0) >= 270 ? R : (ev[D] ?? 0) > (ev[R] ?? 0) ? D : R;
    yr.presWinner = winner;
    const nomId = s.us.nominees?.[winner]?.personId ?? s.leaders[winner];
    const pres = s.people[nomId];
    const oldPres = s.people[s.us.presidentId];
    const oldVp = s.people[s.us.vpId];
    if (pres) {
      const same = pres.id === oldPres?.id;
      if (!same) {
        if (oldPres) {
          addHistory(oldPres, `${year + 1}-01-20`, 'Left the White House');
          oldPres.office = undefined;
          if (!oldPres.isPlayer) oldPres.retired = true;
        }
        if (oldVp && oldVp.id !== pres.id) oldVp.office = undefined;
        const vp = s.people[s.us.nominees?.[winner]?.vpId ?? ''] ?? generatePerson(s, rng, { party: winner, year, minAge: 45, maxAge: 66, quality: rng.range(6, 8) });
        vp.office = 'Deputy Prime Minister';
        addHistory(vp, `${year + 1}-01-20`, 'Sworn in as Vice President of the United States');
        if (pres.seatId) {
          const seat = s.seats[pres.seatId];
          if (seat?.memberId === pres.id) seat.memberId = '';
          pres.seatId = undefined;
        }
        pres.senate = undefined;
        pres.office = 'Prime Minister';
        addHistory(pres, `${year + 1}-01-20`, 'Inaugurated as President of the United States');
        s.us.presidentId = pres.id;
        s.us.vpId = vp.id;
        s.us.presParty = winner;
        s.us.presSince = `${year + 1}-01-20`;
        s.us.presTerm = 1;
        s.leaders[winner] = pres.id;
        s.deputies[winner] = vp.id;
      } else {
        s.us.presTerm = 2;
        addHistory(pres, s.electionDate, 'Re-elected President of the United States');
      }
    }
    s.us.nominees = undefined;
  }
  // the player's own statewide race
  const run = usRun(s);
  if (run?.won && run.year === year) {
    if (run.office === 'senate') {
      const r = yr.races.find((x) => x.office === 'senate' && x.st === run.st && Object.values(x.cands).includes(me.id));
      if (r) {
        const won = r.cands[r.winner!] === me.id;
        s.flags.usPersonal = won ? `You won the Senate race in ${stateName(r.st)} with ${r.pct![r.winner!].toFixed(1)}%. You will be sworn in as a Senator in January.` : `You lost the Senate race in ${stateName(r.st)}: ${r.pct![me.party]?.toFixed(1)}% to ${r.pct![r.winner!].toFixed(1)}%. You leave Congress in January.`;
        if (won) {
          me.seatId = undefined;
          s.player.role = 'backbencher';
        } else {
          me.seatId = undefined;
          s.player.role = 'member';
        }
      }
    } else if (yr.presWinner) {
      const won = s.us.presidentId === me.id;
      s.flags.usPersonal = won
        ? `You won the presidency with ${yr.ev?.[me.party] ?? 0} electoral votes. You will be inaugurated on January 20.`
        : `You lost the presidential election, ${yr.ev?.[me.party] ?? 0} electoral votes to ${yr.ev?.[yr.presWinner] ?? 0}.`;
      if (won) {
        me.seatId = undefined;
        me.senate = undefined;
        s.player.role = 'leader';
      } else if (!me.senate) {
        me.seatId = undefined;
        s.player.role = 'member';
      }
    }
    setRun(s, undefined);
  } else if (run && run.year <= year) setRun(s, undefined);
  // what the campaign trail was worth in the player's own race
  const verdict = trailVerdict(yr.races, me.id, me.party);
  if (verdict) {
    if (s.flags.usPersonal) s.flags.usPersonal = `${s.flags.usPersonal} ${verdict}`;
    msg(s, { from: s.chiefOfStaffId, title: 'What the trail was worth', body: `\u2060${verdict}`, kind: 'info' });
  }
  s.us.history = [...s.us.history, yr].slice(-12);
  if (JUR.id === 'usst') {
    usstSenate(s);
    return;
  }
  const sc = senateCount(s);
  log(s, { kind: 'election', text: `${year}: Senate Democrats ${(sc[D] ?? 0) + (sc.IND ?? 0)} (incl. independents), Republicans ${sc[R] ?? 0}` });
  if (me.senate && yr.races.some((r) => Object.values(r.cands).includes(me.id))) {
    /* the player's own statewide race is reported with the House result */
  }
}

/** A state's senate after an election: the seats up go much as the House districts went; the
 *  senators in mid-term stay. */
function usstSenate(s: GameState) {
  const code = SEATS[0]?.state;
  if (!code || !JUR.upperTotal) return;
  const cur = s.senate[code] ?? {};
  const total = Object.values(cur).reduce((a, b) => a + b, 0) || JUR.upperTotal;
  const n: Record<string, number> = {};
  for (const d of SEATS) {
    const h = s.seats[d.id]?.holder;
    if (h) n[h] = (n[h] ?? 0) + 1;
  }
  const dShare = (n[D] ?? 0) / Math.max(1, (n[D] ?? 0) + (n[R] ?? 0));
  const up = JUR.upperVacancies;
  const cont = total - up;
  const contD = Math.round((cont * (cur[D] ?? 0)) / total);
  const contI = Math.round((cont * (cur.IND ?? 0)) / total);
  const upD = Math.round(up * Math.max(0, Math.min(1, 0.5 + (dShare - 0.5) * 1.15)));
  const next: Record<string, number> = { [D]: contD + upD, [R]: total - contD - upD - contI };
  if (contI) next.IND = contI;
  s.senate[code] = next;
  log(s, { kind: 'election', text: `${JUR.upper}: Democrats ${next[D]}, Republicans ${next[R]}${contI ? `, independents ${contI}` : ''}` });
}

/** After the count: who runs the executive. The President's party governs until the next
 *  presidential election, whatever happens in Congress. */
export function usGovernment(s: GameState) {
  if (!s.us) return { party: s.government.party, changed: false };
  const party = s.us.presParty;
  return { party, changed: party !== s.government.party };
}

// ---------------------------------------------------------------- the calendar between elections
/** The seats that really fell vacant in 2025, and the special elections that filled them. */
const SPECIALS_2025: { date: string; seat: string; cause: string; poll: string }[] = [
  { date: '2025-01-06', seat: 'fl-1', cause: 'The member elected in November 2024 resigned before the new Congress met.', poll: '2025-04-01' },
  { date: '2025-01-20', seat: 'fl-6', cause: 'The member resigned to become the President’s National Security Adviser.', poll: '2025-04-01' },
  { date: '2025-03-05', seat: 'tx-18', cause: 'The member died in office.', poll: '2025-11-04' },
  { date: '2025-03-13', seat: 'az-7', cause: 'The member died in office.', poll: '2025-09-23' },
  { date: '2025-05-21', seat: 'va-11', cause: 'The member died in office.', poll: '2025-09-09' },
  { date: '2025-07-20', seat: 'tn-7', cause: 'The member resigned to take a job outside Congress.', poll: '2025-12-02' },
];

/** There is no One Nation in America: any share under its key belongs with the other minor parties. */
/** Australian parties that have no business outside Australia. In a game set anywhere else, a party
 *  with one of these labels that is not on the country's own roster is struck off: its candidates are
 *  withdrawn, its polling share goes back to the parties that are real there, and it stands nowhere.
 *  (They could reappear years in, through by-elections and the rules for small parties.) */
const AUSTRALIAN_ONLY = ['ONP', 'AJP', 'SOC', 'TOP', 'FF', 'LCA', 'PF', 'SFF', 'KAP', 'JLN', 'CLP', 'LNP', 'NAT', 'AC', 'CEC', 'LDP', 'DLP', 'UAP', 'VS'];
export function purgeForeignParties(s: GameState, roster: string[]) {
  const foreign = AUSTRALIAN_ONLY.filter((id) => !roster.includes(id) && id !== player(s).party);
  let n = 0;
  for (const id of foreign) {
    const party = s.parties[id];
    if (party && !party.defunct) {
      party.defunct = true;
      party.contestAll = false;
      n++;
    }
    for (const seat of Object.values(s.seats)) {
      if (seat.holder === id) continue;
      if (seat.candidates[id]) { delete seat.candidates[id]; n++; }
      if (seat.campaign?.[id]) delete seat.campaign[id];
      if (seat.localSwing?.[id]) delete seat.localSwing[id];
    }
  }
  const prim = s.national.primary as Record<string, number>;
  for (const id of foreign) {
    const v = prim[id];
    if (!v || id === 'ONP') continue; // One Nation's polling slot is handled where the country has no such bloc
    prim[id] = 0;
    const rest = Object.entries(prim).filter(([k]) => k !== id).reduce((x, [, y]) => x + (y || 0), 0) || 1;
    for (const k of Object.keys(prim)) if (k !== id) prim[k] += (prim[k] / rest) * v;
    n++;
  }
  return n;
}

export function usNoOneNation(s: GameState) {
  const prim = s.national.primary as Record<string, number>;
  if (prim.ONP) {
    // shared among the parties in proportion (piling it on Others made Others snowball)
    const v = prim.ONP;
    prim.ONP = 0;
    const rest = Object.entries(prim).filter(([k]) => k !== 'ONP').reduce((x, [, y]) => x + (y || 0), 0) || 1;
    for (const k of Object.keys(prim)) if (k !== 'ONP') prim[k] += (prim[k] / rest) * v;
  }
  // Others drifts back toward its usual size in American polling (about 2%)
  if ((prim.OTH ?? 0) > 3) {
    const extra = (prim.OTH - 2.2) * 0.25;
    prim.OTH -= extra;
    const two = (prim.ALP ?? 0) + (prim.COAL ?? 0) || 1;
    prim.ALP += (prim.ALP / two) * extra;
    prim.COAL += (prim.COAL / two) * extra;
  }
  const pr = s.national.pressure as Record<string, number> | undefined;
  if (pr?.ONP) pr.ONP = 0;
}

/** November 2025: Virginia and New Jersey choose governors (both went to the Democrats). */
export function usWeekly(s: GameState, rng: Rng) {
  if (!s.us) return;
  // the leadership lists follow the members: a leader who has left the chamber is replaced the same week
  if (leadersStale(s)) assignLeadership(s);
  usNoOneNation(s);
  const year = yearOf(s.date);
  for (const sp of SPECIALS_2025) {
    if (s.date < sp.date || s.flags[`usSpecial-${sp.seat}`] || s.date > sp.poll) continue;
    s.flags[`usSpecial-${sp.seat}`] = true;
    const seat = s.seats[sp.seat];
    if (!seat || s.people[seat.memberId]?.isPlayer) continue;
    callByElection(s, rng, sp.seat, sp.cause, { pollDate: sp.poll });
  }
  // the odd-year governors' races (Virginia and New Jersey; Kentucky, Louisiana and Mississippi)
  const day = new Date(Date.UTC(year, 10, 1));
  while (day.getUTCDay() !== 1) day.setUTCDate(day.getUTCDate() + 1);
  day.setUTCDate(day.getUTCDate() + 1);
  const eday = day.toISOString().slice(0, 10);
  if (year % 2 === 1 && JUR.id === 'us' && s.date >= eday && !s.flags[`usGov${year}`]) {
    s.flags[`usGov${year}`] = true;
    const lines: string[] = [];
    for (const st of US_STATES) {
      if (govNextAfter(st.code, year - 1) !== year) continue;
      const g = s.us.governors[st.code];
      const presParty = s.us.presParty;
      // the out-party wins most off-year races (Virginia has gone against the President's party in
      // almost every race since 1977)
      const real = year === 2025 ? GOV_2025[st.code] : undefined;
      const lean = (US_STATE[st.code].dem24 - 50) * 0.6 + (presParty === R ? 4 : -4) + rng.normal(0, 5);
      const winner = real ?? (lean > 0 ? D : R);
      const p = generatePerson(s, rng, { party: winner, state: st.code, year, minAge: 44, maxAge: 66, quality: rng.range(5, 8) });
      p.kind = 'politician';
      p.office = `Governor of ${st.name}`;
      addHistory(p, eday, `Elected Governor of ${st.name}`);
      const old = s.people[g?.personId];
      if (old) {
        old.office = undefined;
        addHistory(old, `${year + 1}-01-15`, `Left office as Governor of ${st.name}`);
      }
      s.us.governors[st.code] = { party: winner, personId: p.id, since: `${year + 1}-01-15` };
      const gain = g && g.party !== winner;
      lines.push(`${st.name}: ${fullName(p)} (${s.parties[winner]?.short ?? winner}) ${gain ? 'gains the governorship' : 'holds the governorship'}`);
      news(s, { outlet: 'The National Ledger', headline: `${s.parties[winner]?.short ?? winner} ${gain ? 'flip' : 'hold'} ${st.name}: ${fullName(p)} elected governor`, tone: gain ? 'bad' : 'neutral' });
    }
    if (lines.length) msg(s, { from: 'Newsroom', title: `Off-year elections: ${lines.length} governor${lines.length === 1 ? '' : 's'}`, body: lines.join('\n'), kind: 'info' });
  }
  // the President's party loses ground between elections, as it almost always does by the midterms.
  // Before the real 2026 midterms the generic ballot follows the real polls: Republicans 2.6 points
  // ahead in 2024, Democrats ahead from the spring of 2025, about 5 ahead by mid-2026
  if (!s.flags.startVote) {
    const p = s.national.primary as Record<string, number>;
    const two = (p.ALP ?? 0) + (p.COAL ?? 0);
    if (two > 0) {
      let want: number | undefined;
      if (s.electionDate === '2026-11-03' && s.date < '2026-09-20') {
        const t = (new Date(s.date).getTime() - new Date('2025-01-06').getTime()) / (new Date('2026-09-20').getTime() - new Date('2025-01-06').getTime());
        want = 48.7 + (53.6 - 48.7) * Math.min(1, Math.max(0, Math.sqrt(t)));
      } else if (s.date > '2026-11-03') {
        // later terms: the vote settles back toward an even contest, with the party out of the White
        // House a few points ahead, more so the longer the President has served
        const presD = s.us.presParty === D;
        const yrs = (new Date(s.date).getTime() - new Date(s.us.presSince).getTime()) / (365.25 * 864e5);
        const target = 50 + (presD ? -1 : 1) * (1.2 + Math.min(4, yrs) * 0.45);
        const dem = ((p.ALP ?? 0) / two) * 100;
        want = dem + (target - dem) * 0.35;
      }
      if (want !== undefined) {
        const dem = ((p.ALP ?? 0) / two) * 100;
        const step = (want - dem) * 0.12;
        p.ALP = (p.ALP ?? 0) + (step * two) / 100;
        p.COAL = (p.COAL ?? 0) - (step * two) / 100;
      }
    }
  }
  usRunWeekly(s, rng);
  shutdownWeekly(s, rng);
  // the presidential nominees are settled by the conventions in the summer
  if (year % 4 === 0 && JUR.id === 'us' && s.date >= `${year}-07-15` && !s.us.nominees) chooseNominees(s, rng, year);
}

/** The conventions: each party's nominee for President (the player can win it in the primaries). */
export function chooseNominees(s: GameState, rng: Rng, year: number) {
  if (!s.us) return;
  const nominees: Record<string, { personId: string; vpId?: string }> = {};
  for (const party of [D, R]) {
    const flagged = s.flags[`presRun-${year}`] === party && s.flags[`presWon-${year}`];
    if (flagged) {
      nominees[party] = { personId: s.player.personId };
      continue;
    }
    // the primaries chose
    const won = s.usPrim?.year === year ? presidentialNominee(s, party) : undefined;
    if (won) {
      nominees[party] = { personId: won, vpId: party === s.us.presParty && won === s.us.presidentId ? s.us.vpId : undefined };
      continue;
    }
    const pres = s.people[s.us.presidentId];
    if (party === s.us.presParty && s.us.presTerm === 1 && pres && pres.alive !== false) {
      nominees[party] = { personId: pres.id, vpId: s.us.vpId };
      continue;
    }
    // an open race: the Vice President, a governor or a senator
    const pool: Person[] = [];
    if (party === s.us.presParty && s.people[s.us.vpId]) pool.push(s.people[s.us.vpId]);
    for (const g of Object.values(s.us.governors)) if (g.party === party && s.people[g.personId]) pool.push(s.people[g.personId]);
    for (const p of Object.values(s.people)) if (p.senate && p.party === party && !p.isPlayer) pool.push(p);
    const best = pool.sort((a, b) => b.quality + rng.normal(0, 1.2) - a.quality)[0] ?? generatePerson(s, rng, { party, year, minAge: 50, maxAge: 70, quality: 7 });
    nominees[party] = { personId: best.id };
    addHistory(best, `${year}-08-20`, `Nominated for President by the ${s.parties[party]?.name ?? party}`);
  }
  s.us.nominees = nominees;
  for (const [party, n] of Object.entries(nominees)) {
    const p = s.people[n.personId];
    if (p) news(s, { outlet: 'The National Ledger', headline: `${fullName(p)} accepts the ${s.parties[party]?.short ?? party} nomination for President`, tone: 'neutral' });
  }
}

/** The real 2026 Senate result, for steering the midterm (Democratic gains). */
export const senateFlips2026 = SENATE_2026_FLIPS;

// ---------------------------------------------------------------- the new Congress
/** The party with a majority of the House (218 of 435), or the most seats. */
export function houseMajority(s: GameState) {
  const n: Record<string, number> = {};
  for (const d of SEATS) {
    const h = s.seats[d.id]?.holder;
    if (h) n[h] = (n[h] ?? 0) + 1;
  }
  return (n[D] ?? 0) >= (n[R] ?? 0) ? D : R;
}
const sitting = (s: GameState, p?: Person) => !!p && !!p.seatId && s.seats[p.seatId]?.memberId === p.id;
/** Each party's leader in the House: the majority's is Speaker, the other the Minority Leader.
 *  The engine's Leader of the Opposition is the leader of the party out of the White House. */
export function usNewCongress(s: GameState) {
  if (!s.us) return;
  const maj = houseMajority(s);
  const pres = s.us.presParty;
  const members = (party: string) =>
    SEATS.map((d) => s.seats[d.id])
      .filter((x) => x?.holder === party && x.memberId)
      .map((x) => s.people[x.memberId])
      .filter((p): p is Person => !!p && sitting(s, p));
  for (const party of [D, R]) {
    const pool = members(party);
    let lead: Person | undefined =
      party !== pres ? s.people[s.government.oppLeaderId] : pool.find((p) => /House (Majority|Minority) Leader|Speaker of the House/.test(p.office ?? ''));
    if (!lead || lead.party !== party || !sitting(s, lead)) lead = pool.filter((p) => !p.isPlayer).sort((a, b) => b.quality + (b.skills.charisma ?? 0) * 0.3 - (a.quality + (a.skills.charisma ?? 0) * 0.3))[0];
    if (!lead) continue;
    for (const p of pool) if (p.id !== lead.id && /House (Majority|Minority) Leader|Speaker of the House/.test(p.office ?? '')) p.office = undefined;
    lead.office = party === maj ? 'Speaker of the House' : party === pres ? 'House Minority Leader' : 'Leader of the Opposition';
    if (party === maj) s.speakerId = lead.id;
    if (party !== pres) {
      s.government.oppLeaderId = lead.id;
      s.leaders[party] = lead.id;
    }
  }
  assignLeadership(s);
}

// ---------------------------------------------------------------- the player's own ambitions
/** A statewide run the player has declared: for the Senate (this year's class or a special) or for
 *  President. Kept in the game's flags as JSON. */
export interface UsRun {
  office: 'senate' | 'president';
  year: number;
  st: string;
  party: string;
  /** the primary or the nomination is decided */
  decided?: boolean;
  won?: boolean;
  /** momentum built on the trail (Iowa, New Hampshire, South Carolina...) */
  momentum: number;
}
export const usRun = (s: GameState): UsRun | undefined => (s.flags.usRun ? (JSON.parse(String(s.flags.usRun)) as UsRun) : undefined);
const setRun = (s: GameState, r?: UsRun) => {
  if (r) s.flags.usRun = JSON.stringify(r);
  else delete s.flags.usRun;
};
const nextEven = (y: number) => (y % 2 ? y + 1 : y);
const nextPres = (y: number) => y + ((4 - (y % 4)) % 4);

/** Can the player run for the Senate this cycle, and in which state? */
export function senateRunOpen(s: GameState): { ok: boolean; why?: string; st?: string; year?: number } {
  const me = player(s);
  const year = nextEven(yearOf(s.date));
  const st = me.senate?.state ?? SEAT_BY_ID[me.seatId ?? '']?.state ?? '';
  if (!st) return { ok: false, why: 'You need a home state' };
  if (me.senate) return { ok: false, why: 'You are already in the Senate' };
  if (me.party !== D && me.party !== R) return { ok: false, why: 'Only the two major parties’ nominees win Senate seats' };
  if (usRun(s)) return { ok: false, why: 'You have already declared a run' };
  const cls = senateClassIn(year);
  const up = Object.values(s.people).some((p) => p.senate?.state === st && (p.senate.usClass === cls || p.senate.special === year));
  if (!up) return { ok: false, why: `No Senate seat for ${stateName(st)} is up in ${year}` };
  if (s.date > usPrimaryDay(st, year)) return { ok: false, why: `${stateName(st)}’s primary has passed` };
  return { ok: true, st, year };
}
export function presRunOpen(s: GameState): { ok: boolean; why?: string; year?: number } {
  const me = player(s);
  const y = yearOf(s.date);
  const year = nextPres(y);
  if (!s.us) return { ok: false };
  if (me.party !== D && me.party !== R) return { ok: false, why: 'Only a Democrat or a Republican can win the White House' };
  if (isPresident(s)) return { ok: false, why: 'You are the President' };
  if (usRun(s)) return { ok: false, why: 'You have already declared a run' };
  if (!(y === year - 1 || (y === year && s.date < `${year}-02-01`))) return { ok: false, why: `Campaigns for ${year} launch in ${year - 1}` };
  if (s.us.presParty === me.party && s.us.presTerm === 1) return { ok: false, why: 'Your party’s President is running for a second term' };
  if (me.born && year - me.born < 35) return { ok: false, why: 'The President must be at least 35' };
  return { ok: true, year };
}
export const isPresident = (s: GameState) => s.us?.presidentId === s.player.personId;

/** Declare a run. */
export function declareRun(s: GameState, office: 'senate' | 'president') {
  const me = player(s);
  if (office === 'senate') {
    const o = senateRunOpen(s);
    if (!o.ok) return o.why ?? 'Not now';
    setRun(s, { office, year: o.year!, st: o.st!, party: me.party, momentum: 0 });
    addHistory(me, s.date, `Announced a run for the Senate in ${stateName(o.st!)}`);
    news(s, { outlet: 'The National Ledger', headline: `${fullName(me)} launches ${stateName(o.st!)} Senate bid`, tone: 'neutral', about: [me.id] });
    return `You are running for the Senate in ${stateName(o.st!)}. The ${s.parties[me.party]?.short} primary is on ${usPrimaryDay(o.st!, o.year!)}; win it and you give up your House seat to run statewide in November.`;
  }
  const o = presRunOpen(s);
  if (!o.ok) return o.why ?? 'Not now';
  setRun(s, { office, year: o.year!, st: SEAT_BY_ID[me.seatId ?? '']?.state ?? me.senate?.state ?? 'IA', party: me.party, momentum: 0 });
  addHistory(me, s.date, `Announced a run for President of the United States`);
  news(s, { outlet: 'The National Ledger', headline: `${fullName(me)} announces a run for President`, tone: 'neutral', about: [me.id] });
  return `You are running for President. The primaries run from Iowa and New Hampshire in January to June; win enough delegates and the convention nominates you in the summer.`;
}

/** Campaign on the trail (the early states for President, the whole state for the Senate). */
export function campaignTrail(s: GameState, rng: Rng) {
  const r = usRun(s);
  if (!r || r.decided) return 'You are not running for anything right now.';
  const gain = 2 + (s.player.skills.charisma ?? 4) * 0.35 + (s.player.skills.oration ?? 4) * 0.2 + rng.range(-1, 2);
  r.momentum = Math.min(60, r.momentum + gain);
  setRun(s, r);
  s.player.stats.recognition += r.office === 'president' ? 3 : 1;
  return r.office === 'president' ? `Town halls in Iowa, diners in New Hampshire, a black church in South Carolina. Momentum ${Math.round(r.momentum)}.` : `Rallies across ${stateName(r.st)}. Momentum ${Math.round(r.momentum)}.`;
}

/** The player's chance in a primary for a statewide office (0 to 1). */
function runChance(s: GameState, r: UsRun) {
  const st = s.player.stats;
  const sk = s.player.skills;
  const base = r.office === 'president' ? -2.2 : -0.6;
  const z = base + (st.recognition - 30) / 25 + (st.popularity - 30) / 30 + (sk.charisma - 5) * 0.12 + r.momentum / 18 + (s.player.money > 200000 ? 0.3 : 0) + ((s.player.factionInfluence ?? 10) - 20) / 60 + (player(s).senate ? 0.4 : 0);
  return 1 / (1 + Math.exp(-z));
}
export function runOdds(s: GameState) {
  const r = usRun(s);
  return r && !r.decided ? runChance(s, r) : undefined;
}

/** Weekly: decide the player's primary when its day comes. */
export function usRunWeekly(s: GameState, rng: Rng) {
  const r = usRun(s);
  if (!r || r.decided) return;
  // the primaries engine runs the race once the season is open
  if (s.usPrim && s.usPrim.year === r.year) return;
  const me = player(s);
  const day = r.office === 'senate' ? usPrimaryDay(r.st, r.year) : `${r.year}-06-07`;
  if (s.date < day) {
    if (r.office === 'president' && s.date >= `${r.year}-02-01` && s.date < `${r.year}-02-08`) msg(s, { from: s.chiefOfStaffId, title: 'Iowa and New Hampshire', body: `The first contests are behind us. On today's numbers our chance of the nomination is about ${Math.round(runChance(s, r) * 100)}%. Keep campaigning on the trail.`, kind: 'info' });
    return;
  }
  const p = runChance(s, r);
  r.decided = true;
  r.won = rng.chance(p);
  setRun(s, r);
  const seat = me.seatId ? s.seats[me.seatId] : undefined;
  if (r.won) {
    if (r.office === 'president') s.flags[`presWon-${r.year}`] = true, (s.flags[`presRun-${r.year}`] = r.party);
    // a member of the House gives up their seat to run statewide: the party finds a new candidate
    if (seat && seat.memberId === me.id) {
      me.retiringAtElection = true;
      seat.retiring = true;
      if (seat.candidates[me.party] === me.id) {
        const c = generatePerson(s, rng, { party: me.party, state: SEAT_BY_ID[me.seatId!].state, year: r.year, kind: 'candidate', minAge: 30, maxAge: 60, quality: rng.range(4, 7) });
        c.seatId = me.seatId;
        seat.candidates[me.party] = c.id;
        addHistory(c, s.date, `Won the ${s.parties[me.party]?.short} primary for ${SEAT_BY_ID[me.seatId!].name}`);
      }
    }
    addHistory(me, s.date, r.office === 'president' ? 'Won the presidential primaries' : `Won the ${s.parties[me.party]?.short} primary for the Senate in ${stateName(r.st)}`);
    msg(s, { from: s.chiefOfStaffId, title: r.office === 'president' ? 'You have the delegates' : 'You won the Senate primary', body: r.office === 'president' ? 'The last primaries are in and you have a majority of the delegates. The convention will nominate you in August, and you will pick a running mate. Then it is you against the other party in November.' : `You are the ${s.parties[me.party]?.short} nominee for the Senate in ${stateName(r.st)}. Your House seat goes to a new candidate in November.`, kind: 'info', popup: true });
    news(s, { outlet: 'The National Ledger', headline: r.office === 'president' ? `${fullName(me)} clinches the ${s.parties[me.party]?.short} nomination` : `${fullName(me)} wins ${stateName(r.st)} Senate primary`, tone: 'good', about: [me.id] });
  } else {
    addHistory(me, s.date, r.office === 'president' ? 'Ended a campaign for President after the primaries' : `Lost the Senate primary in ${stateName(r.st)}`);
    msg(s, { from: s.chiefOfStaffId, title: r.office === 'president' ? 'The campaign is over' : 'The primary is lost', body: r.office === 'president' ? 'Another candidate has the delegates. You suspend the campaign and endorse the nominee. Your place in Congress is safe.' : 'Our opponent won the primary. You stay in the House and run for re-election.', kind: 'info', popup: true });
    setRun(s, undefined);
  }
}
export { senateClassIn };

// ---------------------------------------------------------------- shutdowns
/** Appropriations fail: the federal government shuts down until Congress passes a stopgap. */
export function usShutdown(s: GameState, title: string, where: string) {
  if (s.flags.shutdown) return;
  s.flags.shutdown = s.date;
  const pres = s.people[s.government.pmId];
  log(s, { kind: 'election', text: `The ${title} failed in the ${where}: the federal government shut down` });
  news(s, { outlet: 'The National Ledger', headline: `Government shuts down after ${where === 'House' ? 'the House' : 'the Senate'} rejects spending bill`, tone: 'bad', about: pres ? [pres.id] : [] });
  msg(s, { from: s.chiefOfStaffId, title: 'Shutdown', body: `The ${title} failed in the ${where}, and the money has run out. National parks close, federal workers are furloughed and air traffic controllers work without pay. Shutdowns hurt whoever the public blames: usually the side that looks less willing to deal.`, kind: 'info', popup: true });
  s.national.pmApproval = Math.max(10, s.national.pmApproval - 3);
}
/** Weekly: a shutdown ends after a few weeks with a continuing resolution. */
export function shutdownWeekly(s: GameState, rng: Rng) {
  const since = s.flags.shutdown as string | undefined;
  if (!since) return;
  const weeks = (new Date(s.date).getTime() - new Date(since).getTime()) / (7 * 864e5);
  s.national.pmApproval = Math.max(10, s.national.pmApproval - 0.6);
  if (weeks >= 2 && rng.chance(0.25 + weeks * 0.08)) {
    delete s.flags.shutdown;
    news(s, { outlet: 'The National Ledger', headline: `Congress passes stopgap: the ${Math.round(weeks)}-week shutdown is over`, tone: 'good' });
    log(s, { kind: 'election', text: `A continuing resolution ended the shutdown after ${Math.round(weeks)} weeks` });
  }
}
