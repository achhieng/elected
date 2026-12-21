// Pre-selection night: the parties' primaries. In every election year the branches of each party
// choose their candidates on one night, the last Saturday of February: a ranked ballot in every seat
// (counted preferentially), then a statewide ballot for the upper-house ticket (or, in New Zealand,
// the party list). Nominations open in the first week of January. A seat whose member quits the party
// between elections gets a ballot of its own three weeks later.
import { JUR, JURISDICTIONS, type JurId } from './jur';
import { US_STATE, usPrimaryDay } from '../data/us';
import { SEAT_BY_ID, SEATS, STATES, STATE_NAMES, heldSeat } from './model';
import { generatePerson, addHistory, fullName, newId, randomAvatar } from './people';
import { msg, news, log, player, partyName, clamp, skill, isMP, protegeIds, practise } from './helpers';
import { addDays, fmtDate } from './setup';
import { installCandidate, canContest, isMaori } from './preselection';
import { ensureTickets, ticketGroups } from './senate';
import { leaderKey } from './leadership';
import { lockLists } from './partyList';
import { Rng, seedFrom } from './rng';
import type { GameState, Person, SeatData } from './types';

// ---------------------------------------------------------------- types
export interface PrimaryCand {
  id: string;
  /** a snapshot, so a losing aspirant can be shown after they leave the game */
  name: string;
  faction: string;
  g: Person['gender'];
  born?: number;
  her?: string;
  /** latent branch support: first preferences follow it */
  sup: number;
  /** the sitting member (or sitting senator) */
  inc?: 1;
  /** made up for this ballot: dropped from the game if they lose */
  gen?: 1;
}

export interface PrimaryRace {
  id: string;
  kind: 'seat' | 'upper' | 'list';
  seatId?: string;
  /** upper house: the state (or Council region) */
  st?: string;
  /** seat or state name, for display in any parliament */
  name: string;
  state: string;
  party: string;
  /** seats are decided one place; upper tickets and lists rank several */
  places: number;
  /** branch members entitled to vote */
  members: number;
  cands: PrimaryCand[];
  // ---- the count
  turnout?: number;
  /** first preferences, then the count after each exclusion */
  rounds?: Record<string, number>[];
  exhausted?: number[];
  /** the winner first; for tickets and lists, the order elected */
  order?: string[];
  /** reopened after the sitting member retired */
  reopened?: 1;
  /** the ticket group key (upper house) */
  group?: string;
  /** the United States: the state's primary day, and a race already counted on it */
  date?: string;
  counted?: 1;
  /** a runoff decided it (no one passed 50% in the first round) */
  runoff?: 1;
  /** upper house: the quota a candidate needs to take a place */
  quota?: number;
  /** upper house: the factions' share of the members voting */
  fshare?: Record<string, number>;
  /** upper house: the order the count elected them (the ticket order is the factions' deal) */
  elected?: string[];
  /** upper house: the place nobody's deal could claim, won on the count */
  open?: string;
}

export interface PrimarySeason {
  id: string;
  jur: JurId;
  year: number;
  kind: 'general' | 'by';
  opened: string;
  /** pre-selection night */
  date: string;
  electionDate: string;
  races: PrimaryRace[];
  done?: boolean;
  /** the player's ranked ballots, by race */
  ballots?: Record<string, string[]>;
  /** the candidate the player is campaigning for, by race */
  backing?: Record<string, string>;
  asked?: boolean;
}

// ---------------------------------------------------------------- helpers
const h01 = (t: string) => (seedFrom(t) % 100000) / 100000;
const yearOf = (iso: string) => Number(iso.slice(0, 4));
/** Parties that hold branch pre-selections (independents are not a party). */
export function primaryParties(s: GameState) {
  const ids = JUR.presidential ? ['ALP', 'LIB'] : JUR.mmp ? ['ALP', 'LIB', 'GRN', 'ACTNZ', 'ONP', 'TPM'] : ['ALP', 'LIB', 'NAT', 'LNP', 'CLP', 'GRN', 'ONP'];
  return ids.filter((p) => s.parties[p] && !s.parties[p].defunct);
}
const isBackground = (s: GameState) => (s.settings?.jurisdiction ?? 'federal') !== JUR.id;

/** The last Saturday of January (or, for an election early in the year, six weeks before it). */
export function nightFor(year: number, electionDate: string) {
  const d = new Date(Date.UTC(year, 1, 0));
  while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() - 1);
  let night = d.toISOString().slice(0, 10);
  if (night > addDays(electionDate, -35)) night = addDays(electionDate, -42);
  return night;
}

/** The pre-selection night coming up for this parliament's next election, if there is one. */
export function nextNight(s: GameState): { year: number; night: string; open: string } | null {
  if (!s.electionDate) return null;
  const year = yearOf(s.electionDate);
  // the game starts with the parties' real candidates in place for the first election
  if (year <= yearOf(s.startDate ?? s.date)) return null;
  // the United States: each state's primary on its own day, from March to September; the season
  // ends with the last of them
  if (JUR.presidential) {
    const days = STATES.map((st) => usPrimaryDay(st, year)).sort();
    return { year, night: days[days.length - 1], open: `${year - 1}-12-01` };
  }
  const night = nightFor(year, s.electionDate);
  // nominations open at the start of December, and close a week before the night
  const open = `${yearOf(night) - 1}-12-01` < addDays(night, -42) ? `${yearOf(night) - 1}-12-01` : addDays(night, -42);
  return { year, night, open };
}

/** Every season this parliament has held, newest last, plus the one under way. */
export function seasonsOf(s: GameState): PrimarySeason[] {
  return [...(s.primaryArchive ?? []), ...(s.primary ? [s.primary] : []), ...(s.primaryBy ?? [])];
}

export function raceFor(s: GameState, seatId: string, party: string) {
  return s.primary && !s.primary.done ? s.primary.races.find((r) => r.kind === 'seat' && r.seatId === seatId && r.party === party) : undefined;
}

/** A candidate's look: their own if they are still in the game, otherwise rebuilt the way it was made. */
export function candAvatar(people: Record<string, Person>, c: PrimaryCand, year: number) {
  return people[c.id]?.avatar ?? randomAvatar(new Rng(seedFrom(c.id)), c.g ?? 'Male', Math.max(25, year - (c.born ?? year - 45)), c.her);
}

function snap(p: Person, sup: number, extra: Partial<PrimaryCand> = {}): PrimaryCand {
  return { id: p.id, name: fullName(p), faction: p.faction ?? '', g: p.gender, born: p.born, her: p.heritage, sup, ...extra };
}

/** How each party's local branches lean: the factions' shares, tilted by the seat. */
export function localFactions(s: GameState, party: string, d: Pick<SeatData, 'id' | 'cls' | 'demo'> | undefined): Record<string, number> {
  const P = s.parties[party];
  const fs = P?.factions ?? [];
  if (!fs.length) return {};
  const lean = !d ? 0 : (d.cls === 'inner' ? -1.6 : d.cls === 'outer' ? 0.3 : d.cls === 'provincial' ? 0.9 : 1.5) + ((d.demo?.degree ?? 25) < 20 ? 0.6 : (d.demo?.degree ?? 25) > 38 ? -0.6 : 0);
  const target = (P.social ?? 0) + lean * 1.2;
  const w = fs.map((f) => (f.share || 0.02) * Math.exp(-((f.social - target) ** 2) / 22) * (0.7 + h01((d?.id ?? 'x') + f.id) * 0.6));
  const t = w.reduce((a, b) => a + b, 0) || 1;
  return Object.fromEntries(fs.map((f, i) => [f.id, w[i] / t]));
}

/** How readily one faction's members give their next preference to another (same faction strongest). */
export function factionAffinity(s: GameState, party: string, a: string, b: string) {
  if (a === b) return 3.2;
  const fs = s.parties[party]?.factions ?? [];
  const fa = fs.find((f) => f.id === a);
  const fb = fs.find((f) => f.id === b);
  if (!fa || !fb) return 1;
  const d = Math.hypot(fa.econ - fb.econ, fa.social - fb.social);
  return 0.35 + 1.4 * Math.exp(-d / 2.6);
}

/** Branch members for a party in a seat: about a tenth of the electorate across all the parties,
 *  more in a contest that matters, fewer where the party has no hope or no rival. */
export function branchMembers(s: GameState, d: SeatData, party: string) {
  const parties = primaryParties(s).filter((p) => canContest(p, d));
  const sh = (p: string) => Math.max(1.5, d.primaries[p] ?? (p === 'LNP' ? (d.primaries.LIB ?? 0) + (d.primaries.NAT ?? 0) : 0));
  const tot = parties.reduce((a, p) => a + sh(p), 0) || 1;
  const m = Math.max(0, heldSeat(s, d.id).margin ?? 6);
  const compet = clamp(1.35 - m / 18, 0.45, 1.35);
  return Math.max(40, Math.round(d.enrolment * (JUR.presidential ? 0.22 : 0.1) * (sh(party) / tot) * compet));
}

function personSup(s: GameState, p: Person, fw: Record<string, number>, o: { inc?: boolean; presumptive?: boolean; rng: Rng; seatId?: string; party: string }) {
  let sup = 18 + (p.quality ?? 5) * 4 + (fw[p.faction] ?? 0.15) * 70 + o.rng.range(0, 10);
  if (p.isPlayer) sup += (s.player.skills.networking ?? 3) * 2 + (s.player.skills.persuasion ?? 3) * 1.5 + Math.max(0, s.player.stats.localPopularity) / 4 + (s.player.factionInfluence ?? 10) / 4;
  if (o.inc) {
    const seat = o.seatId ? s.seats[o.seatId] : undefined;
    const worked = Math.min(3, (seat?.campaign[o.party] ?? 0) + (seat?.visits ?? 0) * 0.1);
    sup += 22 + worked * 6 + (s.government.ministry.some((m) => m.personId === p.id) || s.government.shadow.some((m) => m.personId === p.id) ? 10 : 0);
  }
  if (o.presumptive) sup += 8;
  return Math.round(sup * 10) / 10;
}

function aspirant(s: GameState, rng: Rng, party: string, state: string, fw: Record<string, number>, year: number, want?: string) {
  const fs = Object.entries(fw);
  const faction = want ?? (fs.length ? rng.weighted(fs, ([, w]) => w)[0] : undefined);
  const p = generatePerson(s, rng, { party, faction, kind: 'aspirant', state, year, minAge: 27, maxAge: 62 });
  // a look that can be rebuilt from the id if they lose and leave the game
  p.avatar = randomAvatar(new Rng(seedFrom(p.id)), p.gender, year - p.born, p.heritage);
  return p;
}

// ---------------------------------------------------------------- building the races
/** Is a sitting member likely to face a challenge? Ministers and leaders rarely; a lazy or out-of-step member often. */
export function challengeRisk(s: GameState, p: Person, seatId: string, party: string) {
  const key = leaderKey(party);
  if (s.leaders[key] === p.id || s.deputies?.[key] === p.id) return 0.01;
  const front = s.government.ministry.some((m) => m.personId === p.id) || s.government.shadow.some((m) => m.personId === p.id) || !!p.office;
  const d = SEAT_BY_ID[seatId];
  const fw = localFactions(s, party, d);
  const seat = s.seats[seatId];
  const worked = (seat?.campaign[party] ?? 0) + (seat?.visits ?? 0) * 0.1;
  let r: number;
  if (p.isPlayer) r = 0.14 + (50 - s.player.stats.partyLoyalty) / 160 + (25 - s.player.stats.localPopularity) / 220 - (s.player.factionInfluence ?? 10) / 220;
  else r = 0.1 + (6 - (p.quality ?? 5)) * 0.06 + (worked < 0.3 ? 0.12 : 0) + ((fw[p.faction] ?? 0) < 0.28 ? 0.12 : 0) + (yearOf(s.date) - p.born > 68 ? 0.1 : 0);
  if (front) r *= 0.2;
  return clamp(r, 0.02, 0.65);
}

function seatRace(s: GameState, rng: Rng, d: SeatData, party: string, year: number, members = branchMembers(s, d, party)): PrimaryRace | null {
  const seat = s.seats[d.id];
  if (!seat) return null;
  const fw = localFactions(s, party, d);
  const cands: PrimaryCand[] = [];
  const cur = s.people[seat.candidates[party] ?? ''];
  const mp = s.people[seat.memberId];
  const sitting = mp && mp.party === party && seat.holder === party && !seat.retiring && !mp.retiringAtElection && mp.alive && !mp.retired ? mp : undefined;
  const share = d.primaries[party] ?? (party === 'LNP' ? (d.primaries.LIB ?? 0) + (d.primaries.NAT ?? 0) : 0);
  let contested: boolean;
  if (sitting) {
    cands.push(snap(sitting, personSup(s, sitting, fw, { inc: true, rng, seatId: d.id, party }), { inc: 1 }));
    contested = rng.chance(challengeRisk(s, sitting, d.id, party));
  } else {
    if (cur && cur.alive && !cur.retired && !cur.senate) cands.push(snap(cur, personSup(s, cur, fw, { presumptive: true, rng, party })));
    const minor = party === 'GRN' || party === 'ONP' || party === 'TPM' || party === 'ACTNZ';
    const winnable = minor ? share >= 18 : share >= 30;
    const marginal = minor ? share >= 11 : share >= 18;
    const retiring = seat.retiring && seat.holder === party;
    contested = rng.chance(retiring ? 0.85 : winnable ? 0.7 : marginal ? 0.42 : minor ? 0.05 : 0.1);
  }
  if (contested || !cands.length) {
    const n = !cands.length ? (contested ? 2 + (rng.chance(0.3) ? 1 : 0) : 1) : 1 + (rng.chance(0.38) ? 1 : 0) + (rng.chance(0.12) && share >= 30 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const a = aspirant(s, rng, party, d.state, fw, year);
      addHistory(a, s.date, `Nominated for ${partyName(s, party)} pre-selection in ${d.name}`);
      cands.push(snap(a, personSup(s, a, fw, { rng, party }), { gen: 1 }));
    }
  }
  if (JUR.id === 'nz' && d.state === 'MAO') for (const c of cands) if (!isMaori(s.people[c.id] ?? { heritage: c.her })) c.sup *= 0.3;
  return { id: newId(s, 'pr'), kind: 'seat', seatId: d.id, name: d.name, state: d.state, party, places: 1, members, cands, ...(JUR.presidential ? { date: usPrimaryDay(d.state, year) } : {}) };
}

/** The upper-house ticket ballots: each party's members across a state rank its top places. */
/** The factions' strength on a ticket ballot: the big factions run each other close (a deal gives
 *  each its share of the winnable places, and the last place is fought over), with the region's
 *  own lean on top. */
function ticketFactions(s: GameState, rng: Rng, party: string): Record<string, number> {
  const fw = localFactions(s, party, undefined);
  const main = Object.keys(fw).filter((f) => fw[f] >= 0.1 && !/unaligned|independent/i.test(f));
  if (main.length < 2) return fw;
  const even = 1 / main.length;
  const out: Record<string, number> = {};
  for (const [f, v] of Object.entries(fw)) out[f] = main.includes(f) ? Math.max(0.08, 0.4 * v + 0.6 * even * 0.9 + rng.range(-0.05, 0.05)) : Math.min(v, 0.06);
  const t = Object.values(out).reduce((a, b) => a + b, 0) || 1;
  for (const f of Object.keys(out)) out[f] = Math.round((out[f] / t) * 1000) / 1000;
  return out;
}

function upperRaces(s: GameState, rng: Rng, year: number, seatRaces: PrimaryRace[]): PrimaryRace[] {
  if (JUR.unicameral || JUR.mmp || JUR.hareClark || JUR.presidential) return [];
  ensureTickets(s, rng);
  const out: PrimaryRace[] = [];
  for (const st of STATES) {
    const t = s.senateTickets?.[st] ?? {};
    for (const grp of ticketGroups(s, st)) {
      // a joint Coalition ticket: the ballot is the lead partner's (the party of its first place)
      const lead = grp.key === 'COAL' ? s.people[(t[grp.key] ?? [])[0] ?? '']?.party ?? 'LIB' : grp.party;
      if (!primaryParties(s).includes(lead)) continue;
      const ticket = (t[grp.key] ?? []).map((id) => s.people[id]).filter((p): p is Person => !!p && p.party === lead);
      if (!ticket.length) continue;
      // the members rank every place the party holds on the ticket: the full slate up at this election
      const places = Math.max(1, Math.min(grp.size, Math.max(ticket.length, 2)));
      const fw = ticketFactions(s, rng, lead);
      const cands: PrimaryCand[] = ticket.slice(0, places).map((p) => snap(p, personSup(s, p, fw, { inc: !!p.senate, rng, party: lead }) + (p.senate ? 10 : 0), p.senate ? { inc: 1 } : {}));
      const major = ['ALP', 'LIB', 'LNP', 'CLP'].includes(lead);
      const cap = places + Math.max(3, Math.ceil(places * 0.6));
      const add = (faction?: string) => {
        const a = aspirant(s, rng, lead, st, fw, year, faction);
        addHistory(a, s.date, `Nominated for the ${partyName(s, lead)} ${JUR.upperShort} ticket`);
        cands.push(snap(a, personSup(s, a, fw, { rng, party: lead }), { gen: 1 }));
      };
      if (major && Object.keys(fw).length > 1) {
        // each faction runs a slate big enough for its share of the places, and a runner for the open one
        for (const [f, sh] of Object.entries(fw)) {
          if (sh < 0.12) continue;
          const want = Math.ceil(places * sh) + 1;
          while (cands.filter((c) => c.faction === f).length < want && cands.length < cap) add(f);
        }
        const more = rng.int(0, Math.max(1, Math.round(places * 0.3)));
        for (let i = 0; i < more && cands.length < cap; i++) add();
      } else {
        const field = rng.chance(major ? 0.9 : 0.6) ? Math.min(cap, places + (major ? rng.int(2, 9) : rng.int(1, 3))) : places;
        while (cands.length < field) add();
      }
      const members = Math.max(200, Math.round(seatRaces.filter((r) => (r.party === lead || (grp.key === 'COAL' && ['LIB', 'NAT', 'LNP', 'CLP'].includes(r.party))) && SEAT_BY_ID[r.seatId!]?.state === st).reduce((a, r) => a + r.members, 0) * 0.55) || 800);
      // one ticket ballot per party in each state or region
      if (out.some((x) => x.st === st && x.party === lead)) continue;
      out.push({ id: newId(s, 'pr'), kind: 'upper', st, name: stName(st), state: st, party: lead, places, members, cands, group: grp.key, fshare: fw });
    }
  }
  return out;
}

/** New Zealand: each party's members rank the list's top places (the leader and deputy stand above it). */
function listRaces(s: GameState, rng: Rng, year: number, seatRaces: PrimaryRace[]): PrimaryRace[] {
  if (!JUR.mmp) return [];
  const out: PrimaryRace[] = [];
  for (const party of primaryParties(s)) {
    const key = leaderKey(party);
    const pool = Object.values(s.people)
      .filter((p) => p.party === party && p.alive && !p.retired && !p.retiringAtElection && (p.kind === 'politician' || p.kind === 'candidate' || p.isPlayer) && s.leaders[key] !== p.id && s.deputies?.[key] !== p.id && !p.portfolio && !/Minister|Spokesperson|Treasurer|Attorney/.test(p.office ?? ''))
      .sort((a, b) => (b.quality ?? 5) - (a.quality ?? 5) + (isMP(s, b) ? 2 : 0) - (isMP(s, a) ? 2 : 0));
    const places = Math.min(8, Math.max(3, Math.round(pool.length / 3)));
    const fw = localFactions(s, party, undefined);
    const cands = pool.slice(0, places + 2).map((p) => snap(p, personSup(s, p, fw, { inc: isMP(s, p), rng, party }), isMP(s, p) ? { inc: 1 } : {}));
    if (cands.length < 2) continue;
    const members = Math.max(300, Math.round(seatRaces.filter((r) => r.party === party).reduce((a, r) => a + r.members, 0) * 0.6));
    out.push({ id: newId(s, 'pr'), kind: 'list', name: 'Party List', state: 'NZ', party, places: Math.min(places, cands.length - 1), members, cands });
  }
  return out;
}

function stName(st: string) {
  const names: Record<string, string> = { NSW: 'New South Wales', VIC: 'Victoria', QLD: 'Queensland', WA: 'Western Australia', SA: 'South Australia', TAS: 'Tasmania', ACT: 'Australian Capital Territory', NT: 'Northern Territory', NMR: 'Northern Metropolitan', NEMR: 'North-Eastern Metropolitan', SMR: 'Southern Metropolitan', SEMR: 'South-Eastern Metropolitan', WMR: 'Western Metropolitan', EVR: 'Eastern Victoria', NVR: 'Northern Victoria', WVR: 'Western Victoria' };
  return names[st] ?? st;
}

/** Nominations open: every seat each party contests gets a race (most with a single nominee). */
export function openSeason(s: GameState, rng: Rng, year: number, night: string) {
  const races: PrimaryRace[] = [];
  for (const d of SEATS) {
    if (d.list || d.electorate) continue;
    const seat = s.seats[d.id];
    if (!seat) continue;
    for (const party of primaryParties(s)) {
      if (!canContest(party, d)) continue;
      if (!seat.candidates[party] && !(seat.holder === party)) continue;
      const r = seatRace(s, rng, d, party, year);
      if (r) races.push(r);
    }
  }
  races.push(...upperRaces(s, rng, year, races), ...listRaces(s, rng, year, races));
  const season: PrimarySeason = { id: newId(s, 'ps'), jur: JUR.id, year, kind: 'general', opened: s.date, date: night, electionDate: s.electionDate, races, ballots: {}, backing: {} };
  s.primary = season;
  s.flags[`primarySeason-${year}`] = true;
  // nominees confirmed in advance go into the field now
  for (const q of s.primaryQueue ?? []) {
    const p = s.people[q.personId];
    if (!p || !p.alive || p.retired || p.party !== q.party) continue;
    nominate(s, rng, q.seatId, q.personId);
  }
  s.primaryQueue = [];
  if (isBackground(s)) return season;
  const contested = races.filter((r) => r.cands.length > 1);
  news(s, { outlet: 'The Elected Times', headline: `Pre-selections open: ${contested.length} contested ballots on ${fmtDate(night, { day: 'numeric', month: 'long' })}`, tone: 'neutral' });
  return season;
}

// ---------------------------------------------------------------- campaigning
/** Branch polling: first preferences as the race stands, give or take a few points (new each week). */
export function racePoll(s: GameState, r: PrimaryRace, exact = false): Record<string, number> {
  const w = r.cands.map((c) => Math.pow(Math.max(1, c.sup), 1.6) * (exact ? 1 : 1 + (h01(`${r.id}${c.id}${s.week}`) - 0.5) * 0.18));
  const t = w.reduce((a, b) => a + b, 0) || 1;
  return Object.fromEntries(r.cands.map((c, i) => [c.id, w[i] / t]));
}

export function seasonOpen(s: GameState) {
  return !!s.primary && !s.primary.done && !s.writsIssued && s.date < s.primary.date;
}
/** Nominations close a week before the night, when the ballot papers go out. */
export function nominationsOpen(s: GameState) {
  return seasonOpen(s) && s.date < addDays(s.primary!.date, -6);
}

/** Races the player has a stake in: their own, their protégés', and any they are campaigning in. */
export function myRaces(s: GameState): PrimaryRace[] {
  const ids = [s.player.personId, ...protegeIds(s)];
  return liveSeasons(s).flatMap((pr) => pr.races.filter((r) => r.cands.length > 1 && (r.cands.some((c) => ids.includes(c.id)) || pr.backing?.[r.id])));
}
/** The season under way and any off-cycle ballots still to be counted. */
export const liveSeasons = (s: GameState) => [...(s.primary && !s.primary.done ? [s.primary] : []), ...(s.primaryBy ?? [])];
const seasonOfRace = (s: GameState, id?: string) => liveSeasons(s).find((x) => x.races.some((r) => r.id === id));

/** Races the player can campaign in: their party's contested ballots. */
export function campaignRaces(s: GameState): PrimaryRace[] {
  const me = player(s);
  const mine = new Set(myRaces(s).map((r) => r.id));
  return liveSeasons(s)
    .flatMap((x) => x.races)
    .filter((r) => r.cands.length > 1 && (r.party === me.party || (me.party === 'LNP' && r.party === 'LIB') || mine.has(r.id)))
    .sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)) || (a.seatId === me.seatId ? -1 : b.seatId === me.seatId ? 1 : 0) || a.name.localeCompare(b.name));
}

export type PrimaryEffort = 'canvass' | 'endorse' | 'faction';
/** The player works for a candidate in a race. */
export function campaignFor(s: GameState, rng: Rng, raceId: string | undefined, candId: string | undefined, how: PrimaryEffort): string {
  const r0 = liveSeasons(s).flatMap((x) => x.races).find((x) => x.id === raceId) ?? myRaces(s)[0];
  const pr = seasonOfRace(s, r0?.id);
  const r = r0;
  if (!pr || !r || pr.done) return 'There is no pre-selection ballot under way.';
  const c = r.cands.find((x) => x.id === candId) ?? r.cands.find((x) => x.id === s.player.personId || protegeIds(s).includes(x.id)) ?? r.cands.find((x) => x.id === pr.backing?.[r.id]);
  if (!c) return 'Choose a candidate to campaign for.';
  if (pr.backing?.[r.id] && pr.backing[r.id] !== c.id) return `You are already campaigning for ${r.cands.find((x) => x.id === pr.backing![r.id])?.name ?? 'someone else'} in ${r.name}.`;
  const total = r.cands.reduce((a, x) => a + x.sup, 0);
  const self = c.id === s.player.personId;
  const pro = protegeIds(s).includes(c.id);
  const weight = self ? 1 : pro ? 0.85 : 0.7;
  const me = player(s);
  let gain: number;
  let line: string;
  if (how === 'canvass') {
    gain = total * 0.06 * (1 + skill(s, 'charisma') * 0.05 + skill(s, 'networking') * 0.04) * (1 + Math.min(2, Math.sqrt(Math.max(0, s.player.volunteers)) / 12) * 0.4) * rng.range(0.8, 1.2);
    practise(s, 'networking');
    line = `You and your volunteers canvassed ${rng.int(40, 120)} branch members in ${r.name}${self ? '' : ` for ${c.name}`}.`;
  } else if (how === 'endorse') {
    gain = total * Math.min(0.13, 0.03 + Math.max(0, s.player.stats.recognition) / 900 + (isMP(s) ? 0.02 : 0) + (me.office ? 0.03 : 0));
    line = `You publicly endorsed ${self ? 'your own campaign, with a letter to every member' : c.name} in ${r.name}.`;
  } else {
    const same = c.faction && c.faction === me.faction;
    gain = total * 0.045 * (1 + (s.player.factionInfluence ?? 10) / 25) * (same ? 1 : 0.4);
    s.player.factionInfluence = clamp((s.player.factionInfluence ?? 10) + 1, 0, 100);
    line = same ? `Your faction's numbers men worked the ${r.name} branches for ${self ? 'you' : c.name}.` : `You asked your faction to help ${c.name}, from another faction: a few came across.`;
  }
  c.sup += gain * weight;
  if (!self) (pr.backing = pr.backing ?? {})[r.id] = c.id;
  const sh = racePoll(s, r)[c.id];
  return `${line} Branch polling: ${self ? 'you' : c.name} about ${Math.round(sh * 100)}% of first preferences.`;
}

/** Nominate the player or a protégé in a seat (during nominations), joining the field there. */
export function nominate(s: GameState, rng: Rng, seatId: string, personId: string): string {
  const p = s.people[personId];
  const d = SEAT_BY_ID[seatId];
  const pr = s.primary;
  if (!p || !d) return 'Choose a seat.';
  if (!canContest(p.party, d)) return `${partyName(s, p.party)} does not run candidates in ${d.state}.`;
  if (!pr || pr.done || !nominationsOpen(s)) return queueNomination(s, seatId, personId);
  if (JUR.id === 'nz' && d.state === 'MAO' && !isMaori(p)) return `${d.name} is a Māori electorate: the parties select only Māori candidates to stand there.`;
  if (pr.races.some((r) => r.kind === 'seat' && r.cands.some((c) => c.id === personId))) {
    // move to the new seat: withdraw from the old ballot
    for (const r of pr.races) if (r.kind === 'seat' && r.seatId !== seatId) r.cands = r.cands.filter((c) => c.id !== personId);
  }
  let r = raceFor(s, seatId, p.party);
  if (!r) {
    r = seatRace(s, rng, d, p.party, pr.year) ?? undefined;
    if (!r) return 'That seat has no ballot.';
    pr.races.push(r);
  }
  if (r.cands.some((c) => c.id === personId)) return `${p.isPlayer ? 'You are' : `${fullName(p)} is`} already nominated in ${d.name}.`;
  const fw = localFactions(s, p.party, d);
  r.cands.push(snap(p, personSup(s, p, fw, { rng, party: p.party }) * (p.isPlayer ? 1 : 0.9 + (p.mentored ?? 0) * 0.03)));
  addHistory(p, s.date, `Nominated for ${partyName(s, p.party)} pre-selection in ${d.name}`);
  const rivals = r.cands.filter((c) => c.id !== personId);
  return `${p.isPlayer ? 'You have' : `${fullName(p)} has`} nominated in ${d.name}${rivals.length ? `, against ${rivals.map((c) => c.name).join(', ')}` : ', unopposed so far'}. Branch members vote on ${fmtDate(pr.date)}.`;
}

/** Nominations are not open yet: the nominee is confirmed for the seat's ballot at the next
 *  pre-selections, and goes into the field the day nominations open. */
export function queueNomination(s: GameState, seatId: string, personId: string): string {
  const p = s.people[personId];
  const d = SEAT_BY_ID[seatId];
  const nx = nextNight(s);
  if (!p || !d) return 'Choose a seat.';
  if (s.writsIssued) return 'Nominations have closed for this election.';
  if (s.primary && !s.primary.done) return `Nominations have closed: the branches vote on ${fmtDate(s.primary.date)}.`;
  if (JUR.id === 'nz' && d.state === 'MAO' && !isMaori(p)) return `${d.name} is a Māori electorate: the parties select only Māori candidates to stand there.`;
  const q = (s.primaryQueue = (s.primaryQueue ?? []).filter((x) => x.personId !== personId));
  q.push({ personId, seatId, party: p.party, since: s.date });
  addHistory(p, s.date, `Confirmed as a nominee for ${partyName(s, p.party)} pre-selection in ${d.name}`);
  const when = nx ? `the ${nx.year} pre-selections (nominations open ${fmtDate(nx.open)}, ballots ${fmtDate(nx.night)})` : 'the next pre-selections, the January of the next election year';
  return `${p.isPlayer ? 'You are' : `${fullName(p)} is`} confirmed as a nominee for ${d.name} at ${when}.`;
}
/** The queued nominee for a person, if any. */
export const queuedFor = (s: GameState, personId: string) => (s.primaryQueue ?? []).find((x) => x.personId === personId);

// ---------------------------------------------------------------- the count
interface Count {
  rounds: Record<string, number>[];
  exhausted: number[];
  winner: string;
}
/** A preferential count of branch ballots: the lowest is excluded and their votes flow on by faction
 *  (members mostly stay within their faction) and by how well-liked each remaining candidate is. */
function irv(s: GameState, rng: Rng, party: string, cands: PrimaryCand[], total: number, ballot?: string[]): Count {
  const live = cands.filter(Boolean);
  if (live.length === 1) return { rounds: [{ [live[0].id]: total }], exhausted: [0], winner: live[0].id };
  const w = live.map((c) => Math.pow(Math.max(1, c.sup), 1.6) * Math.exp(rng.normal(0, 0.12)));
  const tw = w.reduce((a, b) => a + b, 0);
  const mine = ballot?.find((id) => live.some((c) => c.id === id));
  const base = total - (mine ? 1 : 0);
  const first: Record<string, number> = {};
  live.forEach((c, i) => (first[c.id] = Math.floor((w[i] / tw) * base)));
  let short = base - Object.values(first).reduce((a, b) => a + b, 0);
  for (const c of [...live].sort((a, b) => b.sup - a.sup)) if (short-- > 0) first[c.id]++;
  if (mine) first[mine]++;
  let pv = mine;
  const rounds = [first];
  const exhausted = [0];
  let cur = { ...first };
  let ex = 0;
  const like = (id: string) => {
    const c = live.find((x) => x.id === id)!;
    return Math.sqrt(Math.max(1, c.sup)) * (0.6 + ((s.people[id]?.quality ?? 5) / 10) * 0.6);
  };
  while (Object.keys(cur).length > 1) {
    const sum = Object.values(cur).reduce((a, b) => a + b, 0);
    const top = Math.max(...Object.values(cur));
    if (top * 2 > sum || Object.keys(cur).length === 2) break;
    const loser = Object.entries(cur).sort((a, b) => a[1] - b[1] || h01(a[0]) - h01(b[0]))[0][0];
    const lf = live.find((c) => c.id === loser)!.faction;
    const rest = Object.keys(cur).filter((k) => k !== loser);
    let amount = cur[loser];
    let pvMove: string | undefined;
    if (pv === loser) {
      amount -= 1;
      pvMove = ballot?.find((id) => rest.includes(id));
      if (!pvMove) ex += 1;
    }
    const gone = Math.round(amount * rng.range(0.02, 0.06));
    ex += gone;
    amount -= gone;
    const wt = rest.map((k) => factionAffinity(s, party, lf, live.find((c) => c.id === k)!.faction) * like(k));
    const twt = wt.reduce((a, b) => a + b, 0);
    const next: Record<string, number> = {};
    let given = 0;
    rest.forEach((k, i) => {
      const add = Math.floor((amount * wt[i]) / twt);
      next[k] = cur[k] + add;
      given += add;
    });
    next[rest[wt.indexOf(Math.max(...wt))]] += amount - given;
    if (pvMove) {
      next[pvMove] += 1;
      pv = pvMove;
    }
    cur = next;
    rounds.push(cur);
    exhausted.push(ex);
  }
  const winner = Object.entries(cur).sort((a, b) => b[1] - a[1])[0][0];
  return { rounds, exhausted, winner };
}

/** Hare-Clark style: a quota of the members' ballots; the first to reach it takes place one, their
 *  surplus flows on (mostly within their faction), the lowest are excluded, and so on until the
 *  places are filled in order. */
function stv(s: GameState, rng: Rng, party: string, cands: PrimaryCand[], total: number, places: number, ballot?: string[], fshare?: Record<string, number>) {
  const quota = Math.floor(total / (places + 1)) + 1;
  let w = cands.map((c) => Math.pow(Math.max(1, c.sup), 1.6) * Math.exp(rng.normal(0, 0.12)));
  if (fshare && Object.keys(fshare).length > 1) {
    // members vote their faction's slate: each faction's bloc split among its own candidates
    const by: Record<string, number> = {};
    cands.forEach((c, i) => (by[c.faction] = (by[c.faction] ?? 0) + w[i]));
    const blocs = Object.keys(by);
    const fs = Object.fromEntries(blocs.map((f) => [f, (fshare[f] ?? 0.04) * Math.exp(rng.normal(0, 0.05))]));
    const ft = Object.values(fs).reduce((a, b) => a + b, 0) || 1;
    w = cands.map((c, i) => (fs[c.faction] / ft) * (w[i] / by[c.faction]));
  }
  const tw = w.reduce((a, b) => a + b, 0);
  let cur: Record<string, number> = {};
  cands.forEach((c, i) => (cur[c.id] = Math.floor((w[i] / tw) * total)));
  let short = total - Object.values(cur).reduce((a, b) => a + b, 0);
  for (const c of [...cands].sort((a, b) => b.sup - a.sup)) if (short-- > 0) cur[c.id]++;
  void ballot;
  const rounds = [{ ...cur }];
  const exhausted = [0];
  let ex = 0;
  const order: string[] = [];
  const fac = (id: string) => cands.find((c) => c.id === id)!.faction;
  const like = (id: string) => Math.sqrt(Math.max(1, cands.find((x) => x.id === id)!.sup));
  const flow = (from: string, amount: number, rest: string[]) => {
    const gone = Math.round(amount * rng.range(0.01, 0.04));
    ex += gone;
    amount -= gone;
    const wt = rest.map((k) => factionAffinity(s, party, fac(from), fac(k)) * like(k));
    const t = wt.reduce((a, b) => a + b, 0) || 1;
    let given = 0;
    rest.forEach((k, i) => {
      const add = Math.floor((amount * wt[i]) / t);
      cur[k] += add;
      given += add;
    });
    if (rest.length) cur[rest[wt.indexOf(Math.max(...wt))]] += amount - given;
  };
  let guard = 0;
  while (order.length < places && guard++ < 60) {
    const live = Object.keys(cur).filter((k) => !order.includes(k));
    if (live.length <= places - order.length) {
      order.push(...live.sort((a, b) => cur[b] - cur[a]));
      break;
    }
    const top = live.sort((a, b) => cur[b] - cur[a])[0];
    const next = { ...cur };
    if (cur[top] >= quota) {
      // elected: the surplus flows on
      order.push(top);
      const surplus = cur[top] - quota;
      cur[top] = quota;
      flow(top, surplus, live.filter((k) => k !== top));
    } else {
      const lo = live[live.length - 1];
      const v = cur[lo];
      delete cur[lo];
      flow(lo, v, live.filter((k) => k !== lo));
    }
    void next;
    rounds.push({ ...cur });
    exhausted.push(ex);
  }
  return { rounds, exhausted, order: order.slice(0, places), quota };
}

/** The ticket order from who the count elected: the factions alternate down the ticket in proportion
 *  to their vote (Left, Right, Left, Right…), and the last place elected, the one up for grabs, goes
 *  at the bottom. Within a faction its own members' order holds. */
function dealOrder(r: PrimaryRace, elected: string[]) {
  const fac = (id: string) => r.cands.find((c) => c.id === id)?.faction ?? '';
  const first = r.rounds?.[0] ?? {};
  const open = elected.length > 1 && r.cands.length > r.places ? elected[elected.length - 1] : undefined;
  const pool = elected.filter((id) => id !== open);
  const vf: Record<string, number> = {};
  for (const c of r.cands) vf[c.faction] = (vf[c.faction] ?? 0) + (first[c.id] ?? c.sup);
  const queue: Record<string, string[]> = {};
  for (const id of pool) (queue[fac(id)] = queue[fac(id)] ?? []).push(id);
  const k: Record<string, number> = {};
  const out: string[] = [];
  while (out.length < pool.length) {
    const f = Object.keys(queue).filter((x) => queue[x].length).sort((a, b) => vf[b] / (2 * (k[b] ?? 0) + 1) - vf[a] / (2 * (k[a] ?? 0) + 1))[0];
    out.push(queue[f].shift()!);
    k[f] = (k[f] ?? 0) + 1;
  }
  if (open) out.push(open);
  r.open = open;
  return out;
}

export function countRace(s: GameState, rng: Rng, r: PrimaryRace, ballot?: string[]) {
  const cands = r.cands.filter((c) => s.people[c.id]?.alive !== false);
  r.cands = cands;
  if (!cands.length) return;
  if (cands.length <= r.places) {
    r.order = [...cands].sort((a, b) => b.sup - a.sup).map((c) => c.id);
    if (r.kind === 'upper') r.order = dealOrder(r, r.order);
    // unopposed, but the branches still vote: members endorse their nominee (or the ticket in order)
    r.turnout = Math.round(r.members * rng.range(0.3, 0.55));
    const tw = cands.reduce((a, c) => a + c.sup, 0) || 1;
    r.rounds = [Object.fromEntries(cands.map((c) => [c.id, Math.round((r.turnout! * c.sup) / tw)]))];
    r.exhausted = [0];
    return;
  }
  r.turnout = Math.round(r.members * rng.range(0.62, 0.86));
  if (r.places === 1 && JUR.presidential) {
    // an American primary: most votes wins; in a runoff state a winner under 50% must beat the
    // runner-up again (the preferences of the rest decide the second round)
    const c = irv(s, rng, r.party, cands, r.turnout, ballot);
    const first = c.rounds[0];
    const tot = Object.values(first).reduce((a, b) => a + b, 0) || 1;
    const ranked = Object.entries(first).sort((a, b) => b[1] - a[1]).map(([k]) => k);
    const runoff = !!US_STATE[r.state]?.runoff && first[ranked[0]] / tot < 0.5 && ranked.length > 2;
    const winner = runoff ? c.winner : ranked[0];
    r.rounds = [first];
    r.exhausted = [0];
    r.order = [winner, ...ranked.filter((k) => k !== winner)];
    if (runoff) r.runoff = 1;
    return;
  }
  if (r.places === 1) {
    const c = irv(s, rng, r.party, cands, r.turnout, ballot);
    r.rounds = c.rounds;
    r.exhausted = c.exhausted;
    r.order = [c.winner, ...Object.entries(c.rounds[c.rounds.length - 1]).sort((a, b) => b[1] - a[1]).map(([k]) => k).filter((k) => k !== c.winner)];
    return;
  }
  if (r.kind === 'upper') {
    const c = stv(s, rng, r.party, cands, r.turnout, r.places, ballot, r.fshare);
    r.rounds = c.rounds;
    r.exhausted = c.exhausted;
    r.quota = c.quota;
    r.elected = [...c.order];
    const ticket = dealOrder(r, c.order);
    r.order = [...ticket, ...cands.filter((x) => !c.order.includes(x.id)).sort((a, b) => (c.rounds[c.rounds.length - 1][b.id] ?? 0) - (c.rounds[c.rounds.length - 1][a.id] ?? 0) || b.sup - a.sup).map((x) => x.id)];
    return;
  }
  // a list: elect place one, set them aside, count again for place two, and so on
  const order: string[] = [];
  let pool = [...cands];
  for (let place = 0; place < r.places && pool.length; place++) {
    if (pool.length === 1) {
      order.push(pool[0].id);
      break;
    }
    const c = irv(s, rng, r.party, pool, r.turnout, ballot?.filter((id) => !order.includes(id)));
    if (place === 0) {
      r.rounds = c.rounds;
      r.exhausted = c.exhausted;
    }
    order.push(c.winner);
    pool = pool.filter((x) => x.id !== c.winner);
  }
  r.order = [...order, ...pool.filter((x) => !order.includes(x.id)).sort((a, b) => b.sup - a.sup).map((x) => x.id)];
}

const roleName = (s: GameState, r: PrimaryRace) =>
  r.kind === 'seat' ? `${partyName(s, r.party)} candidate for ${r.name}` : r.kind === 'upper' ? `first ${s.parties[r.party]?.short ?? r.party} ${JUR.upper === 'Senate' ? 'Senate' : JUR.upperShort} candidate for ${r.name}` : `first on the ${s.parties[r.party]?.short ?? r.party} list`;

/** "X has defeated Y to be the Labor candidate for Aston" */
export function resultLine(s: GameState, r: PrimaryRace, people: Record<string, Person> = s.people) {
  const name = (id: string) => r.cands.find((c) => c.id === id)?.name ?? fullName(people[id]);
  const w = r.order?.[0];
  if (!w) return '';
  if (r.cands.length <= r.places) return `${name(w)} has been elected unopposed as the ${roleName(s, r)}.`;
  const losers = r.cands.filter((c) => c.id !== w && !(r.order ?? []).slice(1, r.places).includes(c.id)).map((c) => name(c.id));
  const beaten = r.places === 1 ? r.cands.filter((c) => c.id !== w).map((c) => name(c.id)) : losers;
  const list = beaten.length > 2 ? `${beaten.slice(0, -1).join(', ')} and ${beaten[beaten.length - 1]}` : beaten.join(' and ');
  return `${name(w)} has defeated ${list} to be the ${roleName(s, r)}.`;
}

export function applyPrimaryRace(s: GameState, rng: Rng, r: PrimaryRace) {
  applyRace(s, rng, r);
}
function applyRace(s: GameState, rng: Rng, r: PrimaryRace) {
  const w = r.order?.[0];
  if (!w) return;
  const winner = s.people[w];
  if (!winner) return;
  if (r.kind === 'seat') {
    if (winner.kind === 'aspirant') winner.kind = 'candidate';
    installCandidate(s, rng, r.seatId!, r.party, w);
    for (const c of r.cands) {
      if (c.id === w) continue;
      const p = s.people[c.id];
      if (!p) continue;
      addHistory(p, s.date, `Lost the ${partyName(s, r.party)} pre-selection ballot for ${r.name} to ${fullName(winner)}`);
    }
    if (r.cands.length > 1) addHistory(winner, s.date, `Won the ${partyName(s, r.party)} pre-selection ballot for ${r.name}`);
    return;
  }
  if (r.kind === 'upper') {
    const st = r.st!;
    const t = (s.senateTickets = s.senateTickets ?? {})[st] ?? (s.senateTickets[st] = {});
    const ticket = t[r.group ?? r.party] ?? [];
    const ranked = (r.order ?? []).slice(0, r.places);
    // the party's places on the ticket, in order, filled with the ballot's ranking; a partner's places stay
    const slots = ticket.map((id, i) => (s.people[id]?.party === r.party ? i : -1)).filter((i) => i >= 0).slice(0, r.places);
    const next = [...ticket];
    slots.forEach((i, k) => {
      if (ranked[k]) next[i] = ranked[k];
    });
    for (const id of ranked.slice(slots.length)) if (!next.includes(id)) next.push(id);
    // anyone pushed off: below the ballot's places, or out
    const dropped = ticket.filter((id) => !next.includes(id));
    t[r.group ?? r.party] = next;
    ranked.forEach((id, k) => {
      const p = s.people[id];
      if (!p) return;
      if (p.kind === 'aspirant') p.kind = 'candidate';
      p.senateRun = st;
      addHistory(p, s.date, `Pre-selected at number ${k + 1} on the ${s.parties[r.party]?.short ?? r.party} ${JUR.upperShort} ticket for ${r.name}`);
    });
    for (const id of dropped) {
      const p = s.people[id];
      if (!p) continue;
      p.senateRun = undefined;
      if (p.senate && p.senate.cls === 'next') {
        p.retiringAtElection = true;
        addHistory(p, s.date, `Lost ${JUR.upperShort} pre-selection: will leave Parliament at the end of the term`);
      }
    }
    return;
  }
  // the list: the ballot's ranking sets the top places below the leaders
  (s.listPrimary = s.listPrimary ?? {})[r.party] = (r.order ?? []).slice(0, r.places);
  (r.order ?? []).slice(0, r.places).forEach((id, k) => {
    const p = s.people[id];
    if (p) addHistory(p, s.date, `Ranked ${k + 1} in the ${s.parties[r.party]?.short ?? r.party} list ballot`);
  });
}

/** Count every race in a season, put the winners on the ballot paper and file the results. */
export function countSeason(s: GameState, rng: Rng, season: PrimarySeason) {
  const ballots = season.ballots ?? {};
  // one ballot per seat and party, and one seat per winner
  const seen = new Set<string>();
  season.races = season.races.filter((r) => r.kind !== 'seat' || (!seen.has(`${r.seatId}|${r.party}`) && !!seen.add(`${r.seatId}|${r.party}`)));
  for (const r of season.races) if (!r.counted) countRace(s, rng, r, ballots[r.id]);
  const won = new Set<string>();
  for (const r of season.races) {
    if (r.kind !== 'seat' || !r.order?.length || r.counted) continue;
    if (won.has(r.order[0]) && r.order.length > 1) r.order = [...r.order.slice(1), r.order[0]];
    won.add(r.order[0]);
  }
  for (const r of season.races) if (!r.counted) applyRace(s, rng, r);
  season.done = true;
  // the aspirants who lost leave the stage (their snapshot stays in the results)
  const keep = new Set([s.player.personId, ...protegeIds(s)]);
  for (const r of season.races)
    for (const c of r.cands) {
      const p = s.people[c.id];
      if (!c.gen || !p || keep.has(c.id) || (r.order ?? []).slice(0, r.places).includes(c.id)) continue;
      if (p.kind !== 'aspirant') continue;
      if (Object.values(s.seats).some((x) => Object.values(x.candidates).includes(c.id))) continue;
      delete s.people[c.id];
    }
  // lists locked early (a snap election) are drawn up again with the members' ranking
  if (JUR.mmp && s.partyLists) lockLists(s);
  // filed compactly: the look of anyone still in the game comes from the game
  for (const r of season.races)
    for (const c of r.cands) {
      c.sup = Math.round(c.sup);
      if (!c.gen || s.people[c.id]) {
        delete (c as Partial<PrimaryCand>).born;
        delete (c as Partial<PrimaryCand>).her;
      }
    }
  if (season.kind === 'general') {
    s.primaryArchive = [...(s.primaryArchive ?? []), season].slice(-4);
    s.primary = undefined;
  } else {
    s.primaryBy = (s.primaryBy ?? []).filter((x) => x !== season);
    s.primaryArchive = [...(s.primaryArchive ?? []), season].slice(-12);
  }
  const contested = season.races.filter((r) => r.cands.length > r.places);
  const beaten = contested.filter((r) => r.kind === 'seat' && r.cands.some((c) => c.inc) && !r.cands.find((c) => c.id === r.order?.[0])?.inc);
  log(s, { kind: 'election', text: `Pre-selection night: ${contested.length} contested ballots, ${beaten.length} sitting member${beaten.length === 1 ? '' : 's'} defeated` });
  if (isBackground(s)) {
    if (season.kind === 'general' && !JUR.presidential) s.primaryWatch = season.id;
    return;
  }
  for (const r of beaten.slice(0, 3)) news(s, { outlet: 'The Elected Times', headline: resultLine(s, r).replace(/\.$/, ''), tone: 'bad', about: [r.order![0]] });
  // the player's own results
  const me = player(s);
  const ids = [me.id, ...protegeIds(s)];
  const mine = season.races.filter((r) => r.cands.length > 1 && (r.cands.some((c) => ids.includes(c.id)) || season.backing?.[r.id]));
  // in America each primary night is shown as it happens (UsPrimaryNight)
  if (season.kind === 'general' && !JUR.presidential) s.primaryWatch = season.id;
  if (mine.length) {
    const lines = mine.map((r) => {
      const won = (r.order ?? []).slice(0, r.places).filter((id) => ids.includes(id) || season.backing?.[r.id] === id);
      return `${won.length ? '✓' : '✗'} ${resultLine(s, r)}`;
    });
    const lost = mine.some((r) => r.cands.some((c) => c.id === me.id) && !(r.order ?? []).slice(0, r.places).includes(me.id));
    msg(s, { from: s.chiefOfStaffId, title: season.kind === 'by' ? `${mine[0].name} pre-selection: ${lost ? 'lost' : 'result'}` : `Pre-selection night: your results`, body: lines.join('\n'), kind: 'info', popup: season.kind === 'by', data: { primarySeason: season.id } });
    for (const r of mine) {
      const backed = season.backing?.[r.id];
      if (!backed || r.order?.[0] === backed) continue;
      const inc = r.cands.find((c) => c.inc && c.id === r.order?.[0]);
      if (inc) s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty - 2, -50, 150);
    }
  }
}

// ---------------------------------------------------------------- the United States
/** Count the primaries of every state whose primary day has come. */
function countDueStates(s: GameState, rng: Rng, pr: PrimarySeason) {
  const due = pr.races.filter((r) => !r.counted && r.date && r.date <= s.date);
  if (!due.length) return;
  const ballots = pr.ballots ?? {};
  for (const r of due) {
    countRace(s, rng, r, ballots[r.id]);
    applyRace(s, rng, r);
    r.counted = 1;
  }
  if (isBackground(s)) return;
  const states = [...new Set(due.map((r) => r.state))];
  const contested = due.filter((r) => r.cands.length > 1);
  const beaten = contested.filter((r) => r.cands.some((c) => c.inc) && !r.cands.find((c) => c.id === r.order?.[0])?.inc);
  news(s, { outlet: 'The Elected Times', headline: `Primary day in ${states.map((st) => STATE_NAMES[st] ?? st).join(', ')}: ${contested.length} contested race${contested.length === 1 ? '' : 's'}${beaten.length ? `, ${beaten.length} incumbent${beaten.length === 1 ? '' : 's'} defeated` : ''}`, tone: beaten.length ? 'bad' : 'neutral' });
  for (const r of beaten.slice(0, 2)) news(s, { outlet: 'The Elected Times', headline: resultLine(s, r).replace(/\.$/, ''), tone: 'bad', about: [r.order![0]] });
  const me = player(s);
  const ids = [me.id, ...protegeIds(s)];
  const mine = due.filter((r) => r.cands.length > 1 && r.cands.some((c) => ids.includes(c.id)));
  if (mine.length) {
    const lost = mine.some((r) => r.cands.some((c) => c.id === me.id) && r.order?.[0] !== me.id);
    msg(s, { from: s.chiefOfStaffId, title: `Primary results: ${lost ? 'defeated' : 'you won'}`, body: mine.map((r) => `${r.order?.[0] === me.id || ids.includes(r.order?.[0] ?? '') ? '✓' : '✗'} ${resultLine(s, r)}${r.runoff ? ' (after a runoff)' : ''}`).join('\n'), kind: 'info', popup: true });
  }
}

// ---------------------------------------------------------------- the weekly cycle
/** Is there an election next calendar year, in this parliament or any other the player follows? */
export function electionsNextYear(s: GameState): { jur: JurId; date: string; night: string }[] {
  const y = yearOf(s.date) + 1;
  const out: { jur: JurId; date: string; night: string }[] = [];
  const add = (w: GameState, jur: JurId) => {
    if (w.electionDate && yearOf(w.electionDate) === y && y > yearOf(w.startDate ?? w.date)) out.push({ jur, date: w.electionDate, night: nightFor(y, w.electionDate) });
  };
  add(s, JUR.id);
  for (const [j, w] of Object.entries(s.others ?? {})) if (w) add(w as GameState, j as JurId);
  return out;
}

const JUR_LABEL: Record<string, string> = { federal: 'Federal', nsw: 'NSW', vic: 'Victorian', qld: 'Queensland', wa: 'WA', sa: 'SA', tas: 'Tasmanian', act: 'ACT', nt: 'NT', nz: 'New Zealand' };

/** The parliaments whose pre-selections the player takes part in: their own, and the other parliament
 *  covering their home (the federal one for a state player; their state's for a federal player). */
export function followedJurs(s: GameState): JurId[] {
  if (JUR.mmp) return [];
  const me = player(s);
  const home = JUR.id === 'federal' ? SEAT_BY_ID[me.seatId ?? '']?.state : JUR.code;
  return (Object.keys(s.others ?? {}) as JurId[]).filter((j) => j === 'federal' || JURISDICTIONS[j]?.code === home);
}
const worldsOf = (s: GameState) => [s, ...followedJurs(s).map((j) => s.others?.[j]).filter((w): w is GameState => !!w)];

/** The start of December: nominations open, and the player is asked to run and put their people up. */
function decemberNotice(s: GameState) {
  const d = new Date(s.date + 'T00:00:00Z');
  if (d.getUTCMonth() !== 11) return;
  const y = yearOf(s.date) + 1;
  if (s.flags[`primaryNotice-${y}`]) return;
  s.flags[`primaryNotice-${y}`] = true;
  const follow = new Set<string>([JUR.id, ...followedJurs(s)]);
  const up = electionsNextYear(s).filter((u) => follow.has(u.jur));
  if (!up.length) return;
  const me = player(s);
  const night = up.map((u) => u.night).sort()[0];
  const mine = s.primary?.races.find((r) => r.kind === 'seat' && r.cands.some((c) => c.id === me.id));
  const sitting = !!me.seatId && s.seats[me.seatId]?.memberId === me.id;
  const seat = mine ? { name: mine.name, rivals: mine.cands.length - 1 } : undefined;
  const pros = protegeIds(s).map((id) => s.people[id]).filter(Boolean).map((p) => ({ id: p.id, name: fullName(p), in: s.primary?.races.find((r) => r.cands.some((c) => c.id === p.id))?.name }));
  msg(s, {
    from: s.chiefOfStaffId,
    title: `Pre-Selections ${y}: Nominations Open`,
    body: `Nominate yourself and your protégés by ${fmtDate(addDays(night, -7), { day: 'numeric', month: 'long' })}. Branches vote on ${fmtDate(night, { weekday: 'long', day: 'numeric', month: 'long' })}.`,
    kind: 'info',
    popup: true,
    data: { primaryNotice: { year: y, night, elections: up, seat, sitting, risk: sitting && me.seatId ? challengeRisk(s, me, me.seatId, me.party) : 0, proteges: pros, candidate: !!mine || sitting } },
  });
}

/** The end of December, after the retirements: the last call to nominate before the ballots. */
function finalCall(s: GameState) {
  const d = new Date(s.date + 'T00:00:00Z');
  const pr = s.primary;
  if (d.getUTCMonth() !== 11 || d.getUTCDate() < 18 || !pr || pr.done || !nominationsOpen(s)) return;
  if (s.flags[`primaryFinal-${pr.year}`]) return;
  s.flags[`primaryFinal-${pr.year}`] = true;
  const me = player(s);
  if (!me.party || me.party === 'IND') return;
  const open = pr.races.filter((r) => r.kind === 'seat' && r.party === me.party && !r.cands.some((c) => c.inc) && (s.seats[r.seatId!]?.holder === me.party)).map((r) => r.name);
  const out = protegeIds(s).filter((id) => !pr.races.some((r) => r.cands.some((c) => c.id === id))).map((id) => fullName(s.people[id]));
  const running = pr.races.some((r) => r.cands.some((c) => c.id === me.id));
  msg(s, {
    from: s.chiefOfStaffId,
    title: `Final Call: Nominations Close ${fmtDate(addDays(pr.date, -7), { day: 'numeric', month: 'short' })}`,
    body: `Last chance to stand before the ${pr.year} pre-selections.`,
    kind: 'info',
    popup: true,
    data: { primaryFinal: { open, out, running, night: pr.date } },
  });
}

/** While nominations are open: a member who announces their retirement leaves an open contest. */
function refreshRaces(s: GameState, rng: Rng, pr: PrimarySeason) {
  for (const r of pr.races) {
    if (r.kind !== 'seat') continue;
    const seat = s.seats[r.seatId!];
    const before = r.cands.length;
    r.cands = r.cands.filter((c) => {
      const p = s.people[c.id];
      return p && p.alive !== false && !p.retired && !(c.inc && (p.retiringAtElection || seat?.retiring)) && p.party === r.party;
    });
    const cur = s.people[seat?.candidates[r.party] ?? ''];
    const d = SEAT_BY_ID[r.seatId!];
    if (cur && !r.cands.some((c) => c.id === cur.id) && !cur.retiringAtElection && cur.alive) r.cands.push(snap(cur, personSup(s, cur, localFactions(s, r.party, d), { presumptive: true, rng, party: r.party })));
    if (r.cands.length < before || (seat?.retiring && seat.holder === r.party && r.cands.length < 2 && !r.reopened)) {
      r.reopened = 1;
      const want = seat?.holder === r.party ? 2 + (rng.chance(0.4) ? 1 : 0) : 1;
      while (r.cands.length < want && d) {
        const a = aspirant(s, rng, r.party, d.state, localFactions(s, r.party, d), pr.year);
        addHistory(a, s.date, `Nominated for ${partyName(s, r.party)} pre-selection in ${d.name}`);
        r.cands.push(snap(a, personSup(s, a, localFactions(s, r.party, d), { rng, party: r.party }), { gen: 1 }));
      }
    }
  }
}

function askBallots(s: GameState) {
  // America: the player votes on primary day itself, on the state's own ballot (screens/BallotUsPrimary.tsx)
  if (JUR.presidential) return;
  const me = player(s);
  if (!me.party || me.party === 'IND' || !s.parties[me.party]) return;
  const due: { w: GameState; races: PrimaryRace[] }[] = [];
  for (const w of worldsOf(s)) {
    const pr = w.primary;
    if (!pr || pr.done || pr.asked || s.date < addDays(pr.date, -6) || s.date >= pr.date) continue;
    pr.asked = true;
    const races = playerBallotRaces(w);
    if (races.length) due.push({ w, races });
  }
  if (!due.length) return;
  const list = due.flatMap((x) => x.races.map((r) => `${x.w === s ? '' : `${JUR_LABEL[x.w.primary!.jur] ?? ''} `}${r.kind === 'seat' ? r.name : r.kind === 'upper' ? `${r.name} ticket` : 'party list'}`));
  msg(s, {
    from: s.chiefOfStaffId,
    title: `Your Pre-Selection Ballots`,
    body: `${list.length} ballot paper${list.length > 1 ? 's' : ''}: ${list.join(' · ')}. Branches vote on ${fmtDate(due[0].w.primary!.date, { weekday: 'long', day: 'numeric', month: 'long' })}.`,
    kind: 'challenge',
    popup: true,
    eventId: 'primaryBallot',
    choices: [
      { id: 'vote', label: 'Fill In My Ballots', hint: 'Number the boxes' },
      { id: 'skip', label: 'Leave Them', hint: 'Your votes lapse' },
    ],
    data: { primarySeason: due[0].w.primary!.id },
  });
}

/** The ballots the player gets in a parliament: their home seat's (if contested) and their state's ticket or the list. */
export function playerBallotRaces(s: GameState): PrimaryRace[] {
  const pr = s.primary;
  const me = s.people[s.player.personId];
  if (!pr || pr.done || !me?.party || me.party === 'IND') return [];
  const seatId = me.seatId;
  const st = pr.races.find((r) => r.kind === 'seat' && r.seatId === seatId)?.state;
  const coal = ['LIB', 'NAT', 'LNP', 'CLP'].includes(me.party);
  const seat = pr.races.find((r) => r.kind === 'seat' && r.seatId === seatId && r.party === me.party && r.cands.length > 1);
  // the ticket in the player's own state (a Coalition member votes in the joint ticket's ballot)
  // a parliament with one house (Queensland, the territories) has no upper-house ticket to vote on
  const ups = JURISDICTIONS[pr.jur]?.unicameral ? [] : pr.races.filter((r) => (r.kind === 'upper' || r.kind === 'list') && (r.group === 'COAL' ? coal : r.party === me.party) && r.cands.length > r.places);
  const STD = ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'];
  const up = ups.find((r) => r.kind === 'list' || r.st === st) ?? (ups.every((r) => !STD.includes(r.st ?? '')) ? ups[0] : undefined);
  return [seat, up].filter((r): r is PrimaryRace => !!r);
}

/** Every ballot the player is entitled to in a parliament, voted on or not: the seat and the upper house. */
export function ballotSlots(s: GameState): { kind: 'seat' | 'upper'; label: string; race?: PrimaryRace; status: 'contested' | 'unopposed' | 'none' }[] {
  const pr = s.primary;
  const me = s.people[s.player.personId];
  if (!pr || pr.done || !me?.party || me.party === 'IND') return [];
  const coal = ['LIB', 'NAT', 'LNP', 'CLP'].includes(me.party);
  const seat = pr.races.find((r) => r.kind === 'seat' && r.seatId === me.seatId && r.party === me.party);
  const st = pr.races.find((r) => r.kind === 'seat' && r.seatId === me.seatId)?.state;
  const out: ReturnType<typeof ballotSlots> = [{ kind: 'seat', label: seat?.name ?? 'Your seat', race: seat, status: !seat ? 'none' : seat.cands.length > 1 ? 'contested' : 'unopposed' }];
  if (!JURISDICTIONS[pr.jur]?.unicameral) {
    const up = pr.races.find((r) => (r.kind === 'upper' || r.kind === 'list') && (r.group === 'COAL' ? coal : r.party === me.party) && (r.kind === 'list' || r.st === st)) ?? pr.races.find((r) => r.kind === 'list' && r.party === me.party);
    out.push({ kind: 'upper', label: up?.name ?? 'Upper house', race: up, status: !up ? 'none' : up.cands.length > up.places ? 'contested' : 'unopposed' });
  }
  return out;
}

/** The player's ranked ballot. */
export function castBallot(s: GameState, raceId: string, order: string[]) {
  const pr = s.primary;
  if (!pr || pr.done) return;
  (pr.ballots = pr.ballots ?? {})[raceId] = order;
}

/** Each week: the year-end notice, nominations opening, the campaign among the members, the night. */
export function primaryWeekly(s: GameState, rng: Rng) {
  if (!isBackground(s)) askBallots(s);
  // off-cycle ballots (a member quit the party): three weeks after nominations open
  for (const b of [...(s.primaryBy ?? [])]) if (b.date <= s.date || s.writsIssued) countSeason(s, rng, b);
  const pr = s.primary;
  if (pr && !pr.done) {
    if (!isBackground(s)) decemberNotice(s);
    if (s.date >= pr.date || s.writsIssued) {
      countSeason(s, rng, pr);
      return;
    }
    // the United States: the states whose primary day has come count theirs
    if (JUR.presidential) countDueStates(s, rng, pr);
    if (nominationsOpen(s)) refreshRaces(s, rng, pr);
    if (!isBackground(s)) finalCall(s);
    // the candidates and their factions campaign among the members
    for (const r of pr.races) {
      if (r.cands.length < 2) continue;
      const ids = [s.player.personId, ...protegeIds(s)];
      for (const c of r.cands) {
        if (ids.includes(c.id)) continue;
        const fac = s.parties[r.party]?.factions.find((f) => f.id === c.faction);
        c.sup *= 1 + rng.range(-0.015, 0.035) + (fac?.share ?? 0.2) * 0.012;
      }
    }
    return;
  }
  const next = nextNight(s);
  if (!next || s.writsIssued || s.flags[`primarySeason-${next.year}`]) {
    if (!isBackground(s)) decemberNotice(s);
    return;
  }
  if (s.date >= next.open && s.date < addDays(next.night, -6)) openSeason(s, rng, next.year, next.night);
  if (!isBackground(s)) decemberNotice(s);
}

/** A member quits the party mid-term: the branches choose a new candidate three weeks later. */
export function openVacancyBallot(s: GameState, rng: Rng, seatId: string, party: string) {
  const d = SEAT_BY_ID[seatId];
  if (!d || s.writsIssued || !primaryParties(s).includes(party) || d.list || d.electorate) return;
  if (s.primary && !s.primary.done) {
    // during the season: the seat's race starts again with the new field
    s.primary.races = s.primary.races.filter((r) => !(r.kind === 'seat' && r.seatId === seatId && r.party === party));
    const r = seatRace(s, rng, d, party, s.primary.year);
    if (r) s.primary.races.push(r);
    return;
  }
  const r = seatRace(s, rng, d, party, yearOf(s.date));
  if (!r) return;
  if (r.cands.length < 2) {
    const a = aspirant(s, rng, party, d.state, localFactions(s, party, d), yearOf(s.date));
    r.cands.push(snap(a, personSup(s, a, localFactions(s, party, d), { rng, party }), { gen: 1 }));
  }
  const b: PrimarySeason = { id: newId(s, 'ps'), jur: JUR.id, year: yearOf(s.date), kind: 'by', opened: s.date, date: addDays(s.date, 21), electionDate: s.electionDate, races: [r], ballots: {}, backing: {} };
  (s.primaryBy = s.primaryBy ?? []).push(b);
  if (!isBackground(s)) news(s, { outlet: 'The Elected Times', headline: `${partyName(s, party)} opens pre-selection for ${d.name}: ${r.cands.length} nominees, ballot on ${fmtDate(b.date, { day: 'numeric', month: 'short' })}`, tone: 'neutral' });
}

/** Nominate for the upper-house ticket ballot in a state. */
export function nominateUpper(s: GameState, rng: Rng, st: string, personId: string): string {
  const p = s.people[personId];
  const pr = s.primary;
  if (!p || !pr || !nominationsOpen(s)) {
    const nx = nextNight(s);
    return nx ? `${JUR.upperShort} tickets are chosen on pre-selection night, ${fmtDate(nx.night)}. Nominations open on ${fmtDate(nx.open)}.` : `${JUR.upperShort} tickets are chosen on pre-selection night in the next election year.`;
  }
  const coal = ['LIB', 'NAT', 'LNP', 'CLP'].includes(p.party);
  const r = pr.races.find((x) => x.kind === 'upper' && x.st === st && (x.group === 'COAL' ? coal : x.party === p.party));
  if (!r) return `${partyName(s, p.party)} has no ${JUR.upperShort} ballot in ${stName(st)}.`;
  if (r.cands.some((c) => c.id === personId)) return `${p.isPlayer ? 'You are' : `${fullName(p)} is`} already nominated for the ${r.name} ticket.`;
  if (r.cands.length >= 15) return `The ${r.name} ballot already has fifteen nominees.`;
  r.cands.push(snap(p, personSup(s, p, localFactions(s, r.party, undefined), { rng, party: r.party })));
  addHistory(p, s.date, `Nominated for the ${partyName(s, r.party)} ${JUR.upperShort} ticket in ${r.name}`);
  return `${p.isPlayer ? 'You have' : `${fullName(p)} has`} nominated for the ${r.name} ${JUR.upperShort} ticket: ${r.cands.length} nominees for ${r.places} places, decided by quota on ${fmtDate(pr.date)}.`;
}

/** Join an off-cycle ballot (a member quit the party) while its nominations are open. */
export function joinVacancy(s: GameState, rng: Rng, seatId: string, party: string, personId: string): string | null {
  const b = (s.primaryBy ?? []).find((x) => x.races.some((r) => r.seatId === seatId && r.party === party));
  const p = s.people[personId];
  if (!b || !p) return null;
  if (s.date >= addDays(b.date, -6)) return `Nominations have closed: the ${b.races[0].name} branches vote on ${fmtDate(b.date)}.`;
  const r = b.races[0];
  if (r.cands.some((c) => c.id === personId)) return `${p.isPlayer ? 'You are' : `${fullName(p)} is`} already nominated.`;
  r.cands.push(snap(p, personSup(s, p, localFactions(s, party, SEAT_BY_ID[seatId]), { rng, party })));
  addHistory(p, s.date, `Nominated for ${partyName(s, party)} pre-selection in ${r.name}`);
  return `${p.isPlayer ? 'You have' : `${fullName(p)} has`} nominated in ${r.name}. The branches vote on ${fmtDate(b.date)}.`;
}

/** The parliament this state belongs to, for the UI. */
export const primaryJur = (s: GameState) => JUR.id;
