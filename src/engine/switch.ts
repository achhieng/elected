import { US_STATE_CODE, CA_PROV_CODE } from './jur';
// Moving between parliaments. A state MP can resign to run for a federal seat, and a federal MP
// can quit Canberra for Macquarie Street. The parliament the player leaves is frozen (compressed
// into the save) exactly as they left it: their seat goes to a by-election and any leadership
// they held falls vacant. If they ever come back, that world is simulated forward to the present
// first, so the elections, spills and Budgets they missed have all happened.
import { followedJurs } from './primaries';
import { crossCampaignWeek, crossCampaignChoices, crossCampaignLabel } from './crossCampaign';
import LZ from 'lz-string';
import { JUR, JURISDICTIONS, calledBanner, calledTitle, JUR_IDS, JUR_TAG, NEWS_TAG, COAL_NAME, ELECTION_NAME, electionScope, statePollingDay, FIRST_STATE_ELECTION, electionPhrase, type JurId } from './jur';
import { SEAT_LISTS, DEFAULT_SEAT, DEFAULT_FED } from '../data/allSeats';
import { applyJurisdiction, configureUsState, configureCaProv, partiesInPlay } from './jurisdiction';
import { newGame, nextElectionAfter, playerPersonalVote, fmtDate, type CreatorConfig } from './setup';
import { SEAT_BY_ID, STATE_NAMES, projectAll } from './model';
import { nextWeek } from './tick';
import { advanceNight } from './night';
import { finishElection, concludeNegotiation } from './election';
import { finishByElection, callByElection } from './byelection';
import { leaderKey, leadershipVacancy, trackOffices } from './leadership';
import { dropFrontbench, ensurePartyOrg, syncFactionShares } from './party';
import { ensureSenators } from './senate';
import { publishPoll, recordTrend, pollAverage } from './polls';
import { ensureStats } from './stats';
import { addHistory, fullName } from './people';
import { isMP, msg, news, player, withRng } from './helpers';
import { closeCaucus } from './caucus';
import { termsText } from './terms';
import type { CareerEntry, GameState, Person } from './types';
import type { Rng } from './rng';

const houseOf = (j: JurId) => JURISDICTIONS[j].house;
const where = (j: JurId) => (j === 'federal' ? 'federal politics' : `${JURISDICTIONS[j].name} ${JURISDICTIONS[j].territory ? 'territory' : 'state'} politics`);
/** How a parliament's stories are labelled in another parliament's news and calendar. */
export { JUR_TAG };

/** Polling day for the next general election in a parliament after a date (whichever parliament is active). */
export function electionAfter(target: JurId, date: string) {
  const soon = new Date(new Date(date).getTime() + 42 * 864e5).toISOString().slice(0, 10);
  if (target !== 'federal') {
    let y = FIRST_STATE_ELECTION[target] ?? 2027;
    while (statePollingDay(target, y) <= soon) y += 4;
    return statePollingDay(target, y);
  }
  let d = date < '2025-05-03' ? '2025-05-03' : '2028-05-20';
  while (d <= soon) {
    const x = new Date(d + 'T00:00:00Z');
    x.setUTCFullYear(x.getUTCFullYear() + 3);
    while (x.getUTCDay() !== 6) x.setUTCDate(x.getUTCDate() - 1);
    d = x.toISOString().slice(0, 10);
  }
  return d;
}

/** Why the player cannot move parliaments right now (or null). */
export function switchBlocked(s: GameState): string | null {
  if (!['term', 'campaign'].includes(s.phase)) return 'Wait until the count is over and the new parliament has met.';
  if (s.leadershipContest?.candidates.includes(s.player.personId)) return 'You are in the middle of a leadership contest.';
  return null;
}

/** What leaving will cost, in plain words, for the move screen. */
export function switchConsequences(s: GameState): string[] {
  const me = player(s);
  const out: string[] = [];
  if (isMP(s, me) && me.seatId) out.push(`You resign as Member for ${SEAT_BY_ID[me.seatId]?.name}; a by-election follows.`);
  if (me.senate) out.push(`You resign from the ${JUR.upper}; your party fills the casual vacancy.`);
  if (s.leaders[leaderKey(me.party)] === me.id) out.push(s.government.pmId === me.id ? `You resign as ${JUR.leader}; the party room chooses your successor.` : 'You resign the party leadership; the party room chooses your successor.');
  else if (me.office) out.push(`You give up your office (${termsText(JUR.id, me.office)}).`);
  if (!isMP(s, me) && !me.senate && me.seatId) out.push(`You withdraw as candidate for ${SEAT_BY_ID[me.seatId]?.name}.`);
  out.push('Your skills, reputation, money and career history come with you. Promises and local campaigning do not.');
  return out;
}

/** The player walks away from this parliament (on a copy that will be frozen). */
function leave(s: GameState, rng: Rng, to: JurId) {
  const me = player(s);
  const key = leaderKey(me.party);
  const wasLeader = s.leaders[key] === me.id;
  const why = `after ${fullName(me)} left for ${where(to)}`;
  dropFrontbench(s, me);
  if (isMP(s, me) && me.seatId) {
    const seatId = me.seatId;
    if (s.seats[seatId].candidates[me.party] === me.id) delete s.seats[seatId].candidates[me.party];
    callByElection(s, rng, seatId, `${fullName(me)} has resigned as Member for ${SEAT_BY_ID[seatId].name} to run in ${where(to)}.`);
  }
  if (me.senate) me.senate = undefined;
  for (const seat of Object.values(s.seats)) for (const [p, id] of Object.entries(seat.candidates)) if (id === me.id) delete seat.candidates[p];
  // (they still live in the electorate: seatId stays as their home)
  me.office = undefined;
  me.portfolio = undefined;
  s.player.role = 'member';
  if (wasLeader) {
    const deputy = s.deputies[key];
    leadershipVacancy(s, rng, key, why, deputy && deputy !== me.id ? deputy : undefined);
  }
  addHistory(me, s.date, `Left ${where(to)}`);
  s.flags.playerAway = to;
}

/** Count a background parliament's election (or by-election) night to the end and get back to work. */
export function settleNight(s: GameState) {
  if (s.phase === 'byElectionNight') {
    finishByElection(s);
    return;
  }
  if (s.phase === 'electionNight' && s.night) {
    advanceNight(s, s.night, 1320);
    finishElection(s);
    if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
  }
  const ph = s.phase as string;
  if (ph === 'results' || ph === 'negotiation' || ph === 'electionNight') {
    s.phase = 'term';
    s.night = undefined;
    // a background parliament that deadlocks at its first sitting muddles on (its next election is due anyway)
    s.flags.snapElection = false;
  }
}

/**
 * Simulate a frozen parliament forward to a date, settling any election or by-election on the way.
 * With stopAtNight, a night that falls in the last week is left open so the player can watch it.
 */
export function catchUp(s: GameState, until: string, stopAtNight = false) {
  let guard = 0;
  while (s.date < until && guard++ < 900) {
    if (s.phase === 'byElectionNight' || s.phase === 'electionNight' || (s.phase as string) === 'results' || (s.phase as string) === 'negotiation') {
      settleNight(s);
      continue;
    }
    nextWeek(s);
    if (stopAtNight && ((s.phase as string) === 'electionNight' || (s.phase as string) === 'byElectionNight')) break;
    s.partyRoom = undefined;
    s.debate = undefined;
    s.quarterly = undefined;
    s.annualReport = undefined;
    s.divisions = undefined;
    s.conference = undefined;
    if (s.caucus) withRng(s, (r) => closeCaucus(s, r));
  }
  // what happened while the player was away is news, not a to-do list
  for (const m of s.inbox) {
    m.acked = true;
    m.popup = false;
    m.read = true;
    if (m.kind === 'challenge' && !m.resolved) m.resolved = 'away';
  }
  s.leadershipContest = s.leadershipContest?.candidates.includes(s.player.personId) ? undefined : s.leadershipContest;
}

/** A career entry as it should read in another parliament (state offices in that state's terms). */
function bake(h: CareerEntry, from: JurId): CareerEntry {
  if (h.jur) return h;
  return { ...h, text: termsText(from, h.text), jur: from };
}

/**
 * The background parliament is a big object that changes every week. Giving it a class prototype
 * keeps the store's immutable updates (immer) from drafting it: it is updated in place, which
 * makes a week about twice as fast. It is otherwise a plain GameState.
 */
class BackgroundWorld {}
export function markBackground(o: GameState) {
  if (Object.getPrototypeOf(o) !== BackgroundWorld.prototype) Object.setPrototypeOf(o, BackgroundWorld.prototype);
  return o;
}

/** The parliaments running in the background of a game set in one of them. */
export const otherJurs = (j: JurId): JurId[] => (j === 'us' ? ['usst'] : j === 'usst' ? ['us'] : j === 'ca' ? ['caprov'] : j === 'caprov' ? ['ca'] : JURISDICTIONS[j]?.nation ? [] : JUR_IDS.filter((x) => x !== j));
const mainOf = (s: GameState) => (s.settings.jurisdiction ?? 'federal') as JurId;

/** Run something with the module tables set to another parliament (the game's own one restored after). */
export function withJur<T>(s: GameState, j: JurId, fn: () => T): T {
  return inJur(j, mainOf(s), fn);
}

/** Run something with the module tables set to a parliament, always switching back. */
function inJur<T>(j: JurId, back: JurId, fn: () => T): T {
  applyJurisdiction(j);
  try {
    return fn();
  } finally {
    applyJurisdiction(back);
  }
}

/** Where the player lives in the other parliament's map. */
function homeSeat(s: GameState, to: JurId) {
  const me = player(s);
  const here = me.seatId ? SEAT_BY_ID[me.seatId] : undefined;
  const from = mainOf(s);
  // the federal division the player lives in
  const fed = from === 'federal' || from === 'us' || from === 'ca' ? me.seatId : (here as unknown as { fed?: string })?.fed;
  if (to === 'federal') return fed ?? DEFAULT_FED[from];
  if (to === 'us') return fed ?? 'ny-12';
  if (to === 'ca') return fed ?? 'ottawa-centre';
  if (to === 'usst') configureUsState(US_STATE_CODE);
  if (to === 'caprov') configureCaProv(CA_PROV_CODE);
  const list = SEAT_LISTS[to] as unknown as { id: string; fed?: string }[];
  return list.find((d) => d.fed === fed)?.id ?? (to === 'usst' || to === 'caprov' ? list[0]?.id : undefined) ?? DEFAULT_SEAT[to];
}

/** A fresh other parliament, at today's date, with the player in it only as a party member at home. */
function shadowWorld(sIn: GameState, to: JurId): GameState {
  // plain copies: this may run inside an immutable update, and nothing in the new world may point into it
  const plain = JSON.parse(JSON.stringify({ me: player(sIn), player: sIn.player, settings: sIn.settings, seed: sIn.seed, date: sIn.date, parties: Object.fromEntries(Object.entries(sIn.parties).map(([k, v]) => [k, { custom: v.custom }])) }));
  const s = { ...plain, people: { [plain.me.id]: plain.me } } as unknown as GameState;
  const me = plain.me as Person;
  const okParty = (p: string) => (to !== 'federal' ? (partiesInPlay(to) ?? []).includes(p) && p !== 'IND' : !s.parties[p]?.custom && p !== 'SAP' && p !== 'DLP');
  const seatId = homeSeat(sIn, to);
  const party = okParty(me.party) ? me.party : me.party === 'LNP' || me.party === 'CLP' ? 'LIB' : 'IND';
  return inJur(to, (s.settings.jurisdiction ?? 'federal') as JurId, () => {
    const cfg: CreatorConfig = {
      first: me.first, last: me.last, gender: me.gender, age: new Date(s.date).getUTCFullYear() - me.born, heritage: me.heritage, religion: me.religion, sexuality: 'Heterosexual',
      state: SEAT_BY_ID[seatId]?.state ?? 'NSW', seatId, avatar: me.avatar, backgrounds: s.player.backgrounds, skills: { ...s.player.skills }, party, faction: me.faction,
      role: 'member', beliefs: me.beliefs, values: s.player.values, settings: { ...s.settings, jurisdiction: to, start: 'jan2025', seed: `${s.settings.seed || s.seed}-${to}` }, startDate: s.date,
    };
    const w = newGame(cfg);
    withRng(w, (rng) => {
      for (let i = 0; i < 4; i++) publishPoll(w, rng);
    });
    recordTrend(w);
    withRng(w, (rng) => ensureStats(w, rng));
    w.flags.playerAway = s.settings.jurisdiction ?? 'federal';
    return w;
  });
}

/** The worlds running alongside a game, federal first. */
export function otherWorlds(s: GameState): { jur: JurId; w: GameState }[] {
  return otherJurs(mainOf(s))
    .map((jur) => ({ jur, w: s.others?.[jur] as GameState }))
    .filter((x) => !!x.w);
}

/** Make sure every other parliament exists and is up to date (they all run on the same calendar). */
export function ensureOthers(s: GameState) {
  const main = mainOf(s);
  s.others = s.others ?? {};
  // older saves kept a single background world
  if (s.other) {
    const j = (s.other.settings.jurisdiction ?? 'federal') as JurId;
    if (j !== main) s.others[j] = markBackground(s.other);
    s.other = undefined;
  }
  for (const to of otherJurs(main)) {
    if (s.others[to]) continue;
    const stored = s.worlds?.[to];
    let w: GameState | undefined;
    if (stored) {
      try {
        w = JSON.parse(LZ.decompressFromUTF16(stored)) as GameState;
      } catch {
        w = undefined;
      }
    }
    s.others[to] = markBackground(w ?? shadowWorld(s, to));
  }
  s.worlds = undefined;
  advanceOthers(s);
  return s.others;
}
/** For callers that want one particular parliament. */
export function ensureOther(s: GameState, j?: JurId) {
  const all = ensureOthers(s);
  return j ? all[j] : otherWorlds(s)[0]?.w;
}

/** Each week: the other parliaments live through the same week, and their big stories make our news. */
export function advanceOthers(s: GameState) {
  const main = mainOf(s);
  for (const { jur: oj, w: o } of otherWorlds(s)) {
    // a night the player left waiting is counted once time moves on
    const waiting = s.watch?.find((x) => x.jur === oj);
    if (waiting && o.date < s.date) {
      inJur(oj, main, () => settleNight(o));
      noteResult(s, oj, waiting.kind);
      s.watch = s.watch!.filter((x) => x !== waiting);
    }
    if (o.date >= s.date) continue;
    const since = o.date;
    const wasCalled = o.writsIssued;
    // in normal weekly play, stop at an election night so the player can choose to watch it
    const weekly = new Date(s.date).getTime() - new Date(o.date).getTime() <= 7 * 864e5;
    inJur(oj, main, () => catchUp(o, s.date, weekly));
    // a pre-selection night here, in the player's own state, comes to the player too
    if (o.primaryWatch) {
      if (inJur(main, main, () => followedJurs(s)).includes(oj)) s.primaryWatch = s.primaryWatch ?? o.primaryWatch;
      o.primaryWatch = undefined;
    }
    if (o.phase === 'electionNight' || o.phase === 'byElectionNight') {
      const kind = o.phase === 'electionNight' ? 'general' : 'by';
      const seats = kind === 'by' ? inJur(oj, main, () => Object.keys(o.night?.seats ?? {}).map((id) => SEAT_BY_ID[id]?.name ?? id)) : undefined;
      (s.watch = s.watch ?? []).push({ jur: oj, kind, date: o.night?.date ?? o.date, seats });
    }
    // the other parliament's election is called: tell the player, in that parliament's colours
    if (!wasCalled && o.writsIssued && o.phase === 'campaign') {
      const fixed = JURISDICTIONS[oj].fixedTerm;
      msg(s, {
        from: 'Newsroom',
        title: calledTitle(oj),
        body: `\u2060${oj === 'federal' ? `The Prime Minister has visited the Governor-General and the federal election is set for ${fmtDate(o.electionDate)}.` : `${JURISDICTIONS[oj].name} goes to the polls on ${fmtDate(o.electionDate)}${fixed ? ', the date fixed in law' : ''}. The writs are out and the campaign is under way.`} You will be asked whether to watch the count on election night.${crossCampaignChoices(s).some((c) => c.jur === oj) ? ` You can campaign for your side in it too: ${crossCampaignLabel(s)}, under Campaign actions.` : ''}`,
        kind: 'info',
        popup: true,
        data: calledBanner(oj, false, o.electionDate),
      });
    }
    o.date = s.date;
    if (o.inbox.length > 40) o.inbox = o.inbox.slice(-40);
    // a leadership challenge in another parliament is big news here too
    for (const m of o.inbox.filter((x) => x.data?.leadership && x.date > since))
      msg(s, { from: 'Newsroom', title: `\u2060${termsText(oj, m.title).startsWith(NEWS_TAG[oj] + ': ') ? termsText(oj, m.title) : `${NEWS_TAG[oj]}: ${termsText(oj, m.title)}`}`, body: `\u2060${termsText(oj, m.body)}`, kind: 'info', popup: true, data: { breaking: true, impactCard: m.data?.impactCard, jur: oj } });
    // the other parliament's headlines, labelled and in that parliament's own words
    const fresh = o.news.filter((n) => n.date > since).slice(0, oj === 'federal' ? 2 : 1);
    for (const n of fresh.reverse()) news(s, { outlet: n.outlet, headline: `\u2060${JUR_TAG[oj]}: ${termsText(oj, n.headline)}`, tone: n.tone });
  }
  // politicians from each parliament join the campaigns of the others in their state
  withRng(s, (rng) => crossCampaignWeek(s, rng));
}
/** Kept for older callers. */
export const advanceOther = advanceOthers;

/** A line in the player's own news and inbox about another parliament's result. */
export function noteResult(s: GameState, jur: JurId, kind: 'general' | 'by', popup = true) {
  const o = s.others?.[jur];
  if (!o) return;
  const text = resultSummary(o, jur, kind);
  if (!text) return;
  // general elections and federal by-elections are shown as they come; state by-elections go to the inbox
  const show = popup && (kind === 'general' || jur === 'federal');
  const recs = o.elections.filter((e) => (kind === 'general' ? e.kind === 'federal' : e.kind === 'by-election'));
  const e = recs[recs.length - 1];
  const seats = kind === 'general' && e ? Object.entries(e.partySeats).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([p, n]) => ({ party: p, name: o.parties[p]?.short ?? p, color: o.parties[p]?.color ?? '#8a8f98', n })) : undefined;
  msg(s, {
    from: 'Newsroom',
    // written in that parliament's own words: not to be re-worded for the player's parliament
    title: `\u2060${kind === 'general' ? `${ELECTION_NAME[jur]} Result` : `${JUR_TAG[jur]} By-Election Result`}`,
    body: `\u2060${text}`,
    kind: 'info',
    popup: show,
    data: seats ? { otherResult: { jur, seats, total: seats.reduce((a, x) => a + x.n, 0) } } : undefined,
  });
}

/** The result of another parliament's latest election or by-election, in a sentence or two. */
export function resultSummary(o: GameState, jur: JurId, kind: 'general' | 'by') {
  const recs = o.elections.filter((e) => (kind === 'general' ? e.kind === 'federal' : e.kind === 'by-election'));
  const e = recs[recs.length - 1];
  if (!e) return '';
  const name = (p: string) => o.parties[p]?.short ?? p;
  if (kind === 'by') {
    const lines = Object.values(e.seats).map((r) => {
      const held = r.winner === r.prevHolder;
      const top = r.tcp[0];
      return `${r.seatId.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}: ${name(r.winner)} ${held ? 'hold' : `gain from ${name(r.prevHolder)}`} (${top ? `${top.pct.toFixed(1)}% two-candidate` : ''}).`;
    });
    return `${JUR_TAG[jur]} by-election, ${e.date}. ${lines.join(' ')}`;
  }
  const seats = Object.entries(e.partySeats).sort((a, b) => b[1] - a[1]);
  const coal = seats.filter(([p]) => ['LIB', 'LNP', 'NAT', 'CLP'].includes(p)).reduce((a, [, n]) => a + n, 0);
  const alp = e.partySeats.ALP ?? 0;
  const total = seats.reduce((a, [, n]) => a + n, 0);
  const gov = o.government;
  const leader = o.people[gov.pmId];
  const cn = COAL_NAME[jur];
  return `${e.label}: Labor ${alp}, ${cn} ${coal}, others ${total - alp - coal} of ${total} seats. ${gov.bloc === 'labor' ? 'Labor' : `The ${cn}`} forms a ${gov.type} government${leader ? ` led by ${leader.first} ${leader.last}` : ''}. Two-party preferred: Labor ${e.tpp.toFixed(1)}%.`;
}

/** The player declines to watch: count the night in the background. */
export function skipWatch(s: GameState, jur: JurId) {
  const w = s.watch?.find((x) => x.jur === jur);
  const o = s.others?.[jur];
  if (!w) return;
  if (o) inJur(jur, mainOf(s), () => settleNight(o));
  s.watch = s.watch!.filter((x) => x !== w);
  noteResult(s, jur, w.kind);
}

/** Key dates in the other parliaments, for the calendar. */
export function otherDates(s: GameState) {
  const out: { date: string; text: string; kind: string; jur: JurId }[] = [];
  for (const { jur: oj, w: o } of otherWorlds(s)) {
    const tag = (t: string) => `\u2060${JUR_TAG[oj]}: ${t}`;
    const fed = oj === 'federal';
    out.push({ date: o.electionDate, text: tag(electionScope(oj)), kind: 'election', jur: oj });
    if (!o.writsIssued) out.push({ date: new Date(new Date(o.electionDate).getTime() - (oj === 'nsw' ? 60 : fed ? 36 : 32) * 864e5).toISOString().slice(0, 10), text: tag(fed ? 'election expected to be called' : `${JURISDICTIONS[oj].election} campaign begins`), kind: 'election', jur: oj });
    for (const b of o.byElections ?? []) out.push({ date: b.pollDate, text: tag('by-election'), kind: 'election', jur: oj });
    const bm = JURISDICTIONS[oj].budgetMonth;
    for (let y = new Date(s.date).getUTCFullYear(); y <= new Date(s.date).getUTCFullYear() + 1; y++) {
      const d = new Date(Date.UTC(y, bm, fed ? 8 : JURISDICTIONS[oj].budgetDays[0]));
      while (d.getUTCDay() !== 2) d.setUTCDate(d.getUTCDate() + 1);
      out.push({ date: d.toISOString().slice(0, 10), text: tag(fed ? 'Budget night' : 'Budget day'), kind: 'budget', jur: oj });
    }
  }
  return out.filter((x) => x.date >= s.date);
}

/**
 * Move the player to the other parliament as their party's candidate for a seat. Returns the new
 * game state (the jurisdiction's tables are switched as a side effect). The parliament left keeps
 * running in the background.
 */
export function switchParliament(gIn: GameState, to: JurId, seatId: string, partyIn: string): GameState {
  const from = (gIn.settings.jurisdiction ?? 'federal') as JurId;
  if (from === to) return gIn;
  const g = structuredClone(gIn);
  applyJurisdiction(from);
  ensureOthers(g);
  const w = g.others![to]!;
  const rest = Object.fromEntries(Object.entries(g.others!).filter(([j]) => j !== to)) as GameState['others'];
  // ---- the parliament being left carries on without the player
  const left = g;
  left.others = undefined;
  left.night = undefined;
  withRng(left, (rng) => leave(left, rng, to));
  const me: Person = structuredClone(left.people[left.player.personId]);
  const history = me.history.map((h) => bake(h, from));
  const customParty = left.parties[partyIn]?.custom ? left.parties[partyIn] : undefined;

  // ---- arrive in the other parliament
  applyJurisdiction(to);
  const seat = SEAT_BY_ID[seatId];
  if (!seat) throw new Error('No such seat');
  const party = partyIn;
  const stored = true;
  if (customParty && !w.parties[party]) w.parties[party] = structuredClone(customParty);
  w.date = g.date;

  // ---- the player, as they are now
  const pid = w.player.personId;
  const p = w.people[pid];
  Object.assign(p, {
    first: me.first, last: me.last, gender: me.gender, born: me.born, bornDay: me.bornDay, birthplace: me.birthplace, heritage: me.heritage, religion: me.religion,
    occupation: me.occupation, education: me.education, skills: me.skills, beliefs: me.beliefs, avatar: me.avatar, controversies: me.controversies, languages: me.languages,
    ambition: me.ambition, quality: me.quality, alive: true, retired: false, isPlayer: true, kind: 'politician',
  });
  p.party = party;
  p.faction = w.parties[party]?.factions.some((f) => f.id === me.faction) ? me.faction : w.parties[party]?.factions[0]?.id ?? '';
  p.office = undefined;
  p.portfolio = undefined;
  p.senate = undefined;
  p.history = history;
  const oldPlayer = left.player;
  w.player = {
    ...w.player,
    money: oldPlayer.money, energy: oldPlayer.energy, hours: oldPlayer.hours, pc: Math.round(oldPlayer.pc * 0.6), skills: { ...oldPlayer.skills }, values: oldPlayer.values,
    backgrounds: oldPlayer.backgrounds, traits: oldPlayer.traits, scandalRisk: oldPlayer.scandalRisk, volunteers: Math.round(oldPlayer.volunteers * 0.6), promises: [], commitments: [],
    skillXp: oldPlayer.skillXp, ideologyLabel: oldPlayer.ideologyLabel, econ: oldPlayer.econ, social: oldPlayer.social, env: oldPlayer.env, centralism: oldPlayer.centralism,
    muteRequests: oldPlayer.muteRequests, targets: [], role: 'candidate', outsideJob: undefined, commissioned: oldPlayer.commissioned,
    stats: { ...oldPlayer.stats, localPopularity: 15, recognition: Math.round(oldPlayer.stats.recognition * 0.85) },
  };
  // ---- preselected for the seat
  const st = w.seats[seatId];
  for (const s2 of Object.values(w.seats)) for (const [k, id] of Object.entries(s2.candidates)) if (id === pid) delete s2.candidates[k];
  const existing = st.candidates[party];
  if (existing && existing !== pid && existing !== st.memberId) delete w.people[existing];
  if (st.holder === party && st.memberId !== pid) {
    const m = w.people[st.memberId];
    if (m) m.retiringAtElection = true;
    st.retiring = true;
  }
  st.candidates[party] = pid;
  p.seatId = seatId;
  st.playerPop = playerPersonalVote(w);
  addHistory(p, w.date, `Left ${where(from)} to run for ${seat.name} in the ${houseOf(to)} as the ${w.parties[party]?.short ?? 'independent'} candidate`);
  p.history[p.history.length - 1].fixed = true;
  w.settings = { ...left.settings, jurisdiction: to };
  w.others = { ...rest, [from]: markBackground(left) };
  w.worlds = undefined;
  delete w.flags.playerAway;
  withRng(w, (rng) => {
    ensurePartyOrg(w, rng);
    ensureSenators(w, rng);
  });
  trackOffices(w);
  syncFactionShares(w);
  const next = w.electionDate ?? nextElectionAfter(w.date);
  msg(w, {
    from: w.chiefOfStaffId,
    title: `Welcome to ${JURISDICTIONS[to].street}`,
    body: `You are now the ${w.parties[party]?.short ?? 'independent'} candidate for ${seat.name} (${STATE_NAMES[seat.state] ?? seat.state}) at the ${to === 'federal' ? 'federal election' : `${JURISDICTIONS[to].short} state election`} on ${new Date(next + 'T00:00:00Z').toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}. ${stored ? 'A lot has happened here since you left: catch up in Pollypedia.' : ''} Nobody here owes you anything yet: build your local vote from scratch.`,
    kind: 'info',
    popup: true,
  });
  return w;
}

/** Another parliament's seats projected from its own polls (for viewing its map from here). */
export function otherProjection(s: GameState, jur: JurId) {
  const o = s.others?.[jur];
  if (!o) return {} as ReturnType<typeof projectAll>;
  return inJur(jur, mainOf(s), () => projectAll(o, pollAverage(o).primary as Parameters<typeof projectAll>[1]));
}
