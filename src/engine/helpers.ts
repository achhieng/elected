import { outsideJob } from '../data/outsideJobs';
import type { GameState, Message, NewsItem, LogEvent, Person, SkillId } from './types';
import { Rng } from './rng';
import { newId, fullName } from './people';
import { blocOf, isCoalition, type PollBloc } from '../data/parties';

export function withRng<T>(state: GameState, fn: (rng: Rng) => T): T {
  const rng = new Rng(state.rng);
  const out = fn(rng);
  state.rng = rng.s;
  return out;
}

export function msg(state: GameState, m: Omit<Message, 'id' | 'week' | 'date' | 'read'> & { read?: boolean }) {
  const full: Message = { id: newId(state, 'm'), week: state.week, date: state.date, read: false, ...m };
  state.inbox.unshift(full);
  if (state.inbox.length > 200) state.inbox.length = 200;
  return full;
}

export function news(state: GameState, n: Omit<NewsItem, 'id' | 'week' | 'date'>) {
  state.news.unshift({ id: newId(state, 'n'), week: state.week, date: state.date, ...n });
  if (state.news.length > 250) state.news.length = 250;
}

export function log(state: GameState, e: Omit<LogEvent, 'id' | 'week' | 'date'>) {
  state.log.unshift({ id: newId(state, 'e'), week: state.week, date: state.date, ...e });
  if (state.log.length > 600) state.log.length = 600;
}

export function player(state: GameState): Person {
  return state.people[state.player.personId];
}

export function playerParty(state: GameState) {
  return player(state).party;
}

export function partyName(state: GameState, id: string) {
  // never an empty name in a headline ("has quit the …"): an unknown party reads as "party"
  if (!id) return 'party';
  if (id === 'IND') return 'independents';
  return state.parties[id]?.short ?? id;
}

const SLOT_PARTIES = new Set(['ALP', 'LIB', 'LNP', 'NAT', 'CLP']);
/**
 * Under bloc politics the largest party of a side leads it. When that is not the side's usual party
 * (Labor or the Liberals, and whoever sits in their place abroad), the government records it as its
 * party; everything that asks who leads the government, or the opposition, goes through these.
 */
const dynLead = (g?: GameState['government']) => (g?.party && !SLOT_PARTIES.has(g.party) && g.bloc !== 'other' ? g.party : undefined);
/** The party that leads the government. */
export function govLeadParty(state: Pick<GameState, 'government'>): string {
  const g = state.government;
  return dynLead(g) ?? (g?.bloc === 'labor' ? 'ALP' : 'LIB');
}
/** The government's lead party, as the list of party ids its members sit under. */
export function govLeadIds(state: Pick<GameState, 'government'>): string[] {
  const g = state.government;
  const d = dynLead(g);
  return d ? [d] : g?.bloc === 'labor' ? ['ALP'] : ['LIB', 'LNP', 'NAT', 'CLP'];
}
/** The series the government's lead party is polled under. */
export function govPoll(state: Pick<GameState, 'government' | 'parties'>): PollBloc {
  const g = state.government;
  const d = dynLead(g);
  return d ? blocOf(d, state.parties) : g?.bloc === 'labor' ? 'ALP' : 'COAL';
}
/** The party of the official opposition: the largest party outside the government. */
export function oppLeadParty(state: Pick<GameState, 'government'>): string {
  const g = state.government;
  return g?.oppParty ?? (g?.bloc === 'labor' ? 'LIB' : 'ALP');
}
export function oppLeadIds(state: Pick<GameState, 'government'>): string[] {
  const g = state.government;
  return g?.oppParty ? [g.oppParty] : g?.bloc === 'labor' ? ['LIB', 'LNP', 'NAT', 'CLP'] : ['ALP'];
}
export function oppPoll(state: Pick<GameState, 'government' | 'parties'>): PollBloc {
  const g = state.government;
  if (g?.oppParty) return blocOf(g.oppParty, state.parties);
  // a government led from outside the usual pair faces the side's usual opponent
  return g?.bloc === 'labor' ? 'COAL' : 'ALP';
}

export function inGovernment(state: GameState, party: string) {
  const d = dynLead(state.government);
  if (d) return party === d;
  if (state.government.bloc === 'labor') return party === 'ALP';
  if (state.government.bloc === 'coalition') return isCoalition(party);
  return party === state.government.party;
}

export function isMP(state: GameState, p: Person = player(state)) {
  return !!p.seatId && state.seats[p.seatId]?.memberId === p.id && !state.seats[p.seatId].vacant;
}

export function chief(state: GameState) {
  return state.people[state.chiefOfStaffId];
}

export function skill(state: GameState, s: SkillId) {
  return state.player.skills[s] ?? 0;
}

/** Practice makes perfect: using a skill slowly improves it. */
export function practise(state: GameState, s: SkillId, amount = 1) {
  const xp = (state.player.skillXp[s] ?? 0) + amount;
  state.player.skillXp[s] = xp;
  const level = state.player.skills[s];
  const need = 6 + level * 3;
  if (xp >= need && level < 10) {
    state.player.skills[s] = level + 1;
    state.player.skillXp[s] = 0;
    msg(state, { from: state.chiefOfStaffId, title: `Skill improved: ${s}`, body: `All that practice is paying off. Your ${s.replace(/([A-Z])/g, ' $1').toLowerCase()} is now ${level + 1}/10.`, kind: 'info' });
  }
}

/**
 * Push a bloc's vote up or down. Pressure feeds the weekly polls (about 0.9 points of primary vote
 * for each unit, over the following weeks); the cause is recorded for the quarterly report, and
 * pressure on the government or the opposition also moves its leader's approval.
 */
/**
 * How many elections in a row the government's side has won (1 in its first term). A government
 * wears: the longer it has been in, the harder bad news lands.
 */
export function termsInOffice(state: GameState) {
  const left = state.government?.bloc === 'labor';
  const sideOf = (p?: string) => (!p ? undefined : ['ALP', 'GRN'].includes(p) || state.parties[p]?.bloc === 'labor' ? 'L' : 'R');
  const mine = left ? 'L' : 'R';
  let n = 0;
  for (const e of [...(state.elections ?? [])].reverse()) {
    if (e.kind !== 'federal') continue;
    if (!e.government) break;
    if (sideOf(e.government) !== mine) break;
    n++;
  }
  return Math.max(1, n);
}
/** The multiplier on a blow to the government: 1 in a first term, about 1.15 in a second, 1.35 in a third, 1.55 in a fourth, up to 1.8. Good news is not multiplied. */
export function incumbencyMult(state: GameState) {
  const t = termsInOffice(state);
  return Math.min(1.8, 1 + 0.17 * (t - 1) + (t >= 3 ? 0.03 * (t - 2) : 0));
}

export function pressure(state: GameState, bloc: PollBloc, amountIn: number, label = 'Events and the news cycle') {
  const govB: PollBloc = state.government ? govPoll(state) : 'COAL';
  // a long-serving government feels its bad news more
  const amount = amountIn < 0 && bloc === govB ? amountIn * incumbencyMult(state) : amountIn;
  state.national.pressure[bloc] = (state.national.pressure[bloc] ?? 0) + amount;
  notePoll(state, label, bloc, amount * 0.9);
  const govBloc: PollBloc = govB;
  const oppBloc: PollBloc = state.government ? oppPoll(state) : 'ALP';
  const sh = (state.national.apprShock = state.national.apprShock ?? { pm: 0, opp: 0 });
  if (bloc === govBloc) sh.pm += amount * 5;
  else if (bloc === oppBloc) sh.opp += amount * 5;
}

/** Record what moved a bloc's vote (points of primary vote) for the quarterly report. */
export function notePoll(state: GameState, label: string, bloc: PollBloc, points: number) {
  if (!points) return;
  const d = (state.pollDrivers = state.pollDrivers ?? { economy: 0, laws: {} });
  const items = (d.items = d.items ?? {});
  if (!items[label] && Object.keys(items).length > 80) {
    // keep the list short: drop the smallest cause
    const small = Object.entries(items).sort((a, b) => Object.values(a[1]).reduce((x, y) => x + Math.abs(y ?? 0), 0) - Object.values(b[1]).reduce((x, y) => x + Math.abs(y ?? 0), 0))[0];
    if (small) delete items[small[0]];
  }
  const row = (items[label] = items[label] ?? {});
  row[bloc] = (row[bloc] ?? 0) + points;
  const bd = (state.briefDrivers = state.briefDrivers ?? {});
  if (bd[label] || Object.keys(bd).length < 80) {
    const r2 = (bd[label] = bd[label] ?? {});
    r2[bloc] = (r2[bloc] ?? 0) + points;
  }
}

/** A hit to (or boost for) a leader's approval that lingers rather than snapping back next week. */
export function approvalHit(state: GameState, who: 'pm' | 'opp', amount: number) {
  // half lands at once (the first poll after it), the rest builds through the lingering effect
  const now = clamp(amount, -8, 8) * 0.5;
  if (who === 'pm') state.national.pmApproval = clamp(state.national.pmApproval + now, 5, 95);
  else state.national.oppApproval = clamp(state.national.oppApproval + now, 5, 95);
  const sh = (state.national.apprShock = state.national.apprShock ?? { pm: 0, opp: 0 });
  sh[who] += amount * 0.8;
}

/** Ratings and approval are percentages: keep them between 0 and 100. */
export function keepInBounds(state: GameState) {
  const st = state.player?.stats as unknown as Record<string, number> | undefined;
  // political capital, hours and money are whole numbers (floating-point sums leave 75.00000000000006)
  if (state.player) {
    state.player.pc = Math.round(state.player.pc ?? 0);
    state.player.hours = Math.round((state.player.hours ?? 0) * 10) / 10;
    state.player.money = Math.round(state.player.money ?? 0);
  }
  if (st) for (const k of ['popularity', 'localPopularity', 'ruralPopularity', 'recognition', 'integrity', 'discipline', 'partyLoyalty']) if (typeof st[k] === 'number') st[k] = clamp(st[k], 0, 100);
  const n = state.national;
  if (n) {
    n.pmApproval = clamp(n.pmApproval, 5, 95);
    n.oppApproval = clamp(n.oppApproval, 5, 95);
  }
  if (state.mood) state.mood.approval = clamp(state.mood.approval, 0, 100);
}

/**
 * How well the player is regarded at each level: in their electorate (local work), across their
 * state and nationally. The level of the parliament they sit in is their popularity (or, as a
 * leader, their approval rating, so it compares directly with the other leader's); the other level
 * reaches only as far as they are known.
 */
export function popularityLevels(state: GameState): { electorate: number; state: number; national: number; home: 'state' | 'national' } {
  const st = state.player.stats;
  const me = player(state);
  const appr = state.government.pmId === me.id ? state.national.pmApproval : state.government.oppLeaderId === me.id ? state.national.oppApproval : undefined;
  const pop = clamp(appr ?? st.popularity, 0, 100);
  const reach = clamp(0.25 + st.recognition / 200, 0.25, 0.9);
  const electorate = clamp(st.localPopularity, 0, 100);
  const stateJur = !!(state.settings.jurisdiction && state.settings.jurisdiction !== 'federal');
  return stateJur
    ? { electorate, state: pop, national: clamp(pop * reach, 0, 100), home: 'state' }
    : { electorate, national: pop, state: clamp(pop * 0.75 + electorate * 0.25 * reach + pop * 0.25 * (1 - reach), 0, 100), home: 'national' };
}

export function playerBloc(state: GameState): PollBloc {
  return blocOf(playerParty(state), state.parties);
}

export function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

export function money(v: number) {
  const a = Math.abs(v);
  const s = a >= 1e6 ? `$${(a / 1e6).toFixed(1)}m` : a >= 1000 ? `$${Math.round(a / 1000)}k` : `$${Math.round(a)}`;
  return v < 0 ? `−${s}` : s;
}

export function nameOf(state: GameState, id?: string) {
  return id ? fullName(state.people[id]) : '';
}

export function partyOfLeaderRole(state: GameState) {
  const p = player(state);
  return Object.entries(state.leaders).find(([, id]) => id === p.id)?.[0];
}

export function isLeader(state: GameState) {
  return !!partyOfLeaderRole(state);
}

export function isPM(state: GameState) {
  return state.government.pmId === state.player.personId;
}

export function hoursCap(state: GameState) {
  const job = outsideJob(state.player.outsideJob?.id);
  return (state.phase === 'campaign' ? 60 : 40) - (job?.hours ?? 0);
}

/** Pick from a list while avoiding the last few picks under this key, so stories do not repeat. */
export function pickFresh<T>(state: GameState, rng: Rng, key: string, list: T[], keep = 4): T {
  const fk = `recent_${key}`;
  let recent: number[] = [];
  try {
    recent = JSON.parse(String(state.flags[fk] ?? '[]'));
  } catch {
    recent = [];
  }
  const avail = list.map((_, i) => i).filter((i) => !recent.includes(i));
  const i = rng.pick(avail.length ? avail : list.map((_, k) => k));
  state.flags[fk] = JSON.stringify([...recent, i].slice(-Math.min(keep, list.length - 1)));
  return list[i];
}

/** Everyone the player mentors (the heir first). */
export function protegeIds(s: GameState): string[] {
  const ids = [...new Set([s.protegeId, ...(s.proteges ?? [])].filter(Boolean) as string[])];
  return ids.filter((id) => s.people[id] && s.people[id].alive && !s.people[id].retired);
}


/** A sitting senator. */
export function isSenator(state: GameState, p: Person = player(state)) {
  return !!p.senate && p.alive && !p.retired;
}

/** A member of either chamber. */
export function inParliament(state: GameState, p: Person = player(state)) {
  return isMP(state, p) || isSenator(state, p);
}

const SENATE_STATE: Record<string, string> = {
  NMR: 'Northern Metropolitan Region', NEMR: 'North-Eastern Metropolitan Region', SMR: 'Southern Metropolitan Region', SEMR: 'South-Eastern Metropolitan Region', WMR: 'Western Metropolitan Region', EVR: 'Eastern Victoria Region', NVR: 'Northern Victoria Region', WVR: 'Western Victoria Region',
  NSW: 'New South Wales', VIC: 'Victoria', QLD: 'Queensland', WA: 'Western Australia', SA: 'South Australia', TAS: 'Tasmania', ACT: 'the ACT', NT: 'the Northern Territory' };
/** "Senator for Victoria", or "Senate candidate for Victoria" for someone on a ticket. */
export function senatorTitle(p: Person): string | undefined {
  if (p.senate) return `Senator for ${SENATE_STATE[p.senate.state] ?? p.senate.state}`;
  if (p.senateRun) return `Senate candidate for ${SENATE_STATE[p.senateRun] ?? p.senateRun}`;
  return undefined;
}
