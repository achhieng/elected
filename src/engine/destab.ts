// Destabilisation: when a party does badly (by-election losses, government defeats, polls falling
// quarter after quarter, a divided party room) a rival faction moves against the leader in stages.
// First the leaks, then white-anting in the corridors, then a stalking horse to wound the leader,
// and finally a full leadership coup.
import { spillAllowed, spillUsed } from './spillGate';
import { isMP, log, msg, news, player, pressure, clamp, approvalHit } from './helpers';
import { addHistory, fullName } from './people';
import { JUR, JURISDICTIONS, NEWS_TAG } from './jur';
import { partyRoomOf } from './party';
import { aiChallengeInMyParty, installLeader } from './leadership';
import { blocOf } from '../data/parties';
import { challengerShare } from './numbers';
import type { GameState, Person } from './types';
import type { Rng } from './rng';

export interface Plot {
  /** 0 calm, 1 leaking, 2 white-anting, 3 stalking horse, 4 coup */
  stage: number;
  heat: number;
  since: string;
  faction?: string;
  plotterId?: string;
  leaderId?: string;
  /** consecutive quarters of falling support */
  quartersDown: number;
  /** MPs in the plotting camp */
  plotters?: string[];
  /** a first strike failed and the plotters resigned to force a second */
  secondStrike?: boolean;
  /** when the leader last moved to shore up their position */
  lastResponse?: string;
  /** when a stalking horse last ran: the real challenge follows within three weeks */
  horseDate?: string;
  lastQ?: number;
  lastQDate?: string;
  reasons: string[];
  /** colleagues the leader has brought into line (until a date) */
  cowed?: Record<string, string>;
  /** colleagues the leader has squared away with a promise or a call (until a date) */
  squared?: Record<string, string>;
  /** when the leader last rang each colleague */
  called?: Record<string, string>;
  /** the leader has heard who is plotting (named in the count) */
  exposed?: boolean;
}

export const PLOT_STAGES = ['Calm', 'Leaking', 'White-anting', 'Stalking horse', 'Coup'];
const KEYS = ['ALP', 'LIB', 'NAT', 'GRN'];
const weeksSince = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / (7 * 864e5);

function plotOf(s: GameState, key: string): Plot {
  s.plots = s.plots ?? {};
  const leaderId = s.leaders[key];
  let p = s.plots[key];
  if (!p || p.leaderId !== leaderId) {
    // a new leader gets a clean slate (and a honeymoon)
    p = s.plots[key] = { stage: 0, heat: p && p.leaderId !== leaderId ? 0 : p?.heat ?? 0, since: s.date, quartersDown: 0, leaderId, reasons: [], lastQ: p?.lastQ, lastQDate: p?.lastQDate };
  }
  return p;
}

const share = (s: GameState, key: string) => {
  const b = blocOf(key, s.parties);
  return (s.national.primary as Record<string, number>)[b] ?? 0;
};

/** Something bad happened to a party: the plotters smell blood. */
export function destabEvent(s: GameState, party: string, heat: number, reason: string) {
  const key = party === 'LNP' ? 'LIB' : party;
  if (!KEYS.includes(key) || !s.leaders[key]) return;
  const p = plotOf(s, key);
  p.heat = clamp(p.heat + heat, 0, 120);
  p.reasons = [reason, ...p.reasons].slice(0, 4);
}

function rivalFaction(s: GameState, key: string, leader: Person) {
  const party = s.parties[key];
  if (!party?.factions?.length) return undefined;
  return [...party.factions].filter((f) => f.id !== leader.faction).sort((a, b) => b.share - a.share)[0];
}

function pickPlotter(s: GameState, key: string, faction: string | undefined, leaderId: string, wantAmbitious: boolean) {
  const room = partyRoomOf(s, key).filter((p) => p.id !== leaderId && !p.isPlayer && (!faction || p.faction === faction) && isMP(s, p));
  const pool = room.length ? room : partyRoomOf(s, key).filter((p) => p.id !== leaderId && !p.isPlayer && isMP(s, p));
  return pool.sort((a, b) => (wantAmbitious ? b.ambition + b.quality - (a.ambition + a.quality) : a.quality - b.quality))[0];
}

/** Weekly: heat builds from bad polls and a divided party, cools with time, and the plot escalates. */
export function destabTick(s: GameState, rng: Rng) {
  if (s.phase !== 'term') return;
  const me = player(s);
  const ruthless = s.settings.aiAggression === 'ruthless' ? 1.4 : s.settings.aiAggression === 'passive' ? 0.6 : 1;
  for (const key of KEYS) {
    const leader = s.people[s.leaders[key]];
    if (!leader || !s.parties[key] || partyRoomOf(s, key).length < 4) continue;
    // the President is not the party room's to depose
    if (s.us && leader.id === s.us.presidentId) continue;
    const p = plotOf(s, key);
    const unity = s.partyOrg?.[key]?.stability ?? 72;
    // quarterly polling: consecutive falls in support feed the plotters
    const month = new Date(s.date + 'T00:00:00Z').getUTCMonth();
    if (month % 3 === 0 && (!p.lastQDate || weeksSince(p.lastQDate, s.date) > 10)) {
      const now = share(s, key);
      if (p.lastQ !== undefined) {
        if (now < p.lastQ - 0.4) {
          p.quartersDown++;
          destabEvent(s, key, 6 + p.quartersDown * 6, `support fell for ${p.quartersDown} quarter${p.quartersDown > 1 ? 's' : ''} in a row`);
        } else p.quartersDown = 0;
      }
      p.lastQ = now;
      p.lastQDate = s.date;
    }
    // a divided party room and a leader the public has turned on
    const approval = key === 'ALP' ? (s.government.bloc === 'labor' ? s.national.pmApproval : s.national.oppApproval) : key === 'LIB' ? (s.government.bloc === 'coalition' ? s.national.pmApproval : s.national.oppApproval) : 45;
    p.heat += Math.max(0, 55 - unity) * 0.12 + Math.max(0, 38 - approval) * 0.08;
    // bad polls: a party sliding below its election result starts looking for a new leader
    const lastE = [...s.elections].reverse().find((e) => e.kind === 'federal');
    const was = lastE ? ((lastE.primary as Record<string, number>)[blocOf(key, s.parties)] ?? 0) : 0;
    const drop = was - share(s, key);
    if (was > 5 && drop > 1.5) {
      p.heat += (drop - 1.5) * 0.6;
      if (drop > 4 && !p.reasons.some((r) => /below its election/.test(r))) p.reasons = [`polling ${drop.toFixed(0)} points below its election result`, ...p.reasons].slice(0, 4);
    }
    // a leader the voters clearly prefer the other side's leader to
    const rival = approval === s.national.pmApproval ? s.national.oppApproval : s.national.pmApproval;
    if (key === 'ALP' || key === 'LIB') p.heat += Math.max(0, rival - approval - 12) * 0.05;
    // honeymoon and time heal
    const tenure = weeksSince(s.leaderHistory[key]?.[s.leaderHistory[key].length - 1]?.from ?? s.startDate, s.date);
    p.heat = Math.max(0, p.heat * (tenure < 20 ? 0.9 : 0.965) - 0.3);
    let target = p.heat >= 80 && (unity < 58 || p.quartersDown >= 2) ? 4 : p.heat >= 62 ? 3 : p.heat >= 42 ? 2 : p.heat >= 24 ? 1 : 0;
    // leaks and white-anting can come at any time, but a challenge (a stalking horse or a coup) only
    // after three quarterly reports of falling polls, or of a government on track to lose
    if (!spillAllowed(s, key) && !(p.stage === 3 && p.horseDate)) target = Math.min(target, 2);
    const dwell = weeksSince(p.since, s.date);
    // a stalking horse is the opening shot: the real challenge comes while it is still in the news (within three weeks)
    const horseWeeks = p.stage === 3 && p.horseDate ? weeksSince(p.horseDate, s.date) : -1;
    if (horseWeeks >= 0.9 && (horseWeeks >= 2.9 || rng.chance(horseWeeks < 1.9 ? 0.4 : 0.6))) advance(s, rng, key, p, leader, ruthless);
    else if (target > p.stage && dwell >= 3 && !(p.stage === 3 && p.horseDate)) advance(s, rng, key, p, leader, ruthless);
    else if (target < p.stage - 1 && dwell >= 6) {
      p.stage = Math.max(0, p.stage - 1);
      p.since = s.date;
      if (p.stage === 0) news(s, { outlet: 'The National Ledger', headline: `${s.parties[key].short} leadership tensions ease`, tone: 'neutral' });
    }
    ongoing(s, rng, key, p, leader);
    leaderResponds(s, rng, key, p, leader);
    approachPlayer(s, rng, key, p, leader);
  }
  void me;
}

function advance(s: GameState, rng: Rng, key: string, p: Plot, leader: Person, ruthless: number) {
  // against a player leader, a challenge needs the numbers: a plot that cannot find a third of the
  // room stalls (the leader's calls, promotions and promises are what stop it)
  if (leader.isPlayer && p.stage >= 2) {
    const share = challengerShare(s, key);
    if (share < 0.34) {
      p.heat = Math.max(0, p.heat - 8);
      p.since = s.date;
      if (!p.horseDate) {
        news(s, { outlet: 'The National Ledger', headline: `${s.parties[key].short} plotters short of the numbers to move on ${fullName(leader)}`, tone: 'neutral', about: [leader.id] });
        msg(s, { from: s.chiefOfStaffId, title: 'The plotters could not find the numbers', body: `The ${p.faction ? `${s.parties[key].factions.find((f) => f.id === p.faction)?.name ?? 'rival'} camp` : 'plotters'} counted the room and came up short: about ${Math.round(share * 100)}% would back a challenge today. Keep it that way: keep ringing the soft votes.`, kind: 'info' });
      }
      p.horseDate = undefined;
      return;
    }
  }
  p.stage++;
  p.since = s.date;
  const me = player(s);
  const fac = rivalFaction(s, key, leader);
  p.faction = fac?.id;
  const party = s.parties[key];
  const facName = fac ? `the ${fac.name}` : 'disgruntled backbenchers';
  const why = p.reasons[0] ? ` after ${p.reasons[0]}` : '';
  const mine = me.party === key || (key === 'LIB' && me.party === 'LNP');
  const iAmLeader = leader.isPlayer;
  if (p.stage === 1) {
    log(s, { kind: 'leadership', text: `Leaks from ${facName} began to undermine ${fullName(leader)}${why}`, people: [leader.id] });
    news(s, { outlet: 'The Daily Bulletin', headline: `${party.short} MPs leak party-room discussions${why}`, tone: 'bad', about: [leader.id] });
    if (mine) msg(s, { from: s.chiefOfStaffId, title: `Leaks in the ${party.short} party room`, body: `Someone in ${facName} is leaking to the press gallery${why}. ${iAmLeader ? 'Act now: count the numbers in the Party tab and ring the soft votes, or take it on at the next caucus meeting.' : 'Expect more if the polls stay bad.'}`, kind: 'info' });
    return;
  }
  if (p.stage === 2) {
    log(s, { kind: 'leadership', text: `${facName[0].toUpperCase() + facName.slice(1)} began white-anting ${fullName(leader)}`, people: [leader.id] });
    news(s, { outlet: 'The National Ledger', headline: `Colleagues privately brief that ${fullName(leader)} cannot win`, tone: 'bad', about: [leader.id] });
    if (mine) msg(s, { from: s.chiefOfStaffId, title: 'The white-anting has started', body: `${facName[0].toUpperCase() + facName.slice(1)} ${fac ? 'is' : 'are'} briefing colleagues and journalists that ${iAmLeader ? 'you' : fullName(leader)} cannot win${why}. ${iAmLeader ? 'Shore up the numbers: open Count the Numbers in the Party tab to see who is soft and work them one by one, or call the plotters\' bluff with a spill on your own terms.' : 'A spill is being talked about in the corridors.'}`, kind: 'info', popup: iAmLeader });
    return;
  }
  if (p.stage === 3) {
    // a stalking horse: a low-profile challenger to wound the leader
    const horse = pickPlotter(s, key, p.faction, leader.id, false);
    if (!horse) return;
    p.plotterId = horse.id;
    p.horseDate = s.date;
    p.heat = Math.max(p.heat, 72);
    const camp = plotCamp(s, key, p.faction, leader.id, horse.id);
    p.plotters = camp.map((x) => x.id);
    const room = partyRoomOf(s, key);
    const theirs = Math.round(room.length * clamp(0.18 + (p.heat - 60) / 150 + rng.normal(0, 0.05), 0.08, 0.45));
    log(s, { kind: 'leadership', text: `${fullName(horse)} ran as a stalking horse against ${fullName(leader)} and lost ${room.length - theirs}–${theirs}`, people: [horse.id, leader.id] });
    news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Stalking horse ${fullName(horse)} wounds ${fullName(leader)}: ${theirs} votes against the leader`, tone: 'bad', about: [leader.id, horse.id] });
    const fx = turmoil(s, key, leader, { primary: -0.15 - theirs / Math.max(1, room.length) * 0.4, approval: -3, unity: -8, people: [[horse.id, -0.2], [leader.id, -0.3]] });
    const lines = [
      `${fullName(horse)} (${facLabel(s, key, horse.faction)}) challenged ${fullName(leader)} (${facLabel(s, key, leader.faction)}) for the ${party.short} leadership.`,
      `Result: ${fullName(leader)} ${room.length - theirs}, ${fullName(horse)} ${theirs}.`,
      camp.length > 1 ? `Behind it: ${camp.filter((x) => x.id !== horse.id).map((x) => fullName(x)).join(', ')}.` : '',
      'Nobody expected the stalking horse to win: the point was to show the leader is vulnerable. Expect the real challenger to move within weeks.',
    ].filter(Boolean);
    if (!mine) leadershipAlert(s, `Leadership challenge between ${fullName(horse)} and ${fullName(leader)}`, lines.join('\n'), [leader.id, horse.id], fx);
    if (mine) msg(s, { from: s.chiefOfStaffId, title: `${NEWS_TAG[JUR.id]}: Leadership challenge between ${fullName(horse)} and ${iAmLeader ? 'you' : fullName(leader)}`, body: `${lines.join('\n')}${iAmLeader ? '\nYou survived, but the real challenger is now counting numbers.' : ''}`, kind: 'info', popup: true, data: { breaking: true, leadership: true, impactCard: fx } });
    return;
  }
  // the coup: the real challenger moves (and the count of bad quarters starts again)
  spillUsed(s, key);
  const challenger = pickPlotter(s, key, p.faction, leader.id, true);
  // a challenge that follows a stalking horse has the leader already wounded: much better odds
  const afterHorse = !!p.horseDate && weeksSince(p.horseDate, s.date) <= 3.5;
  p.horseDate = undefined;
  if (!challenger) return;
  p.plotterId = challenger.id;
  const camp = plotCamp(s, key, p.faction, leader.id, challenger.id);
  p.plotters = camp.map((x) => x.id);
  log(s, { kind: 'leadership', text: `${fullName(challenger)} moved against ${fullName(leader)} in a leadership coup`, people: [challenger.id, leader.id] });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Coup: ${fullName(challenger)} challenges ${fullName(leader)} for the ${party.short} leadership`, tone: 'bad', about: [leader.id, challenger.id] });
  if (mine && (isMP(s) || leader.isPlayer) && !s.leadershipContest) {
    // the player's party room votes: interactive
    aiChallengeInMyParty(s, rng, key, challenger);
    p.stage = 1;
    p.heat *= 0.5;
    return;
  }
  // between AI politicians: the coup succeeds if the numbers are there (a second strike, after mass
  // resignations, is harder to survive)
  const odds = clamp(0.35 + (p.heat - 80) / 80 + (55 - (s.partyOrg?.[key]?.stability ?? 72)) / 80 + (p.secondStrike ? 0.22 : 0) + (afterHorse ? 0.25 : 0), afterHorse ? 0.45 : 0.15, 0.9) * ruthless;
  const won = rng.chance(Math.min(0.92, odds));
  const room = partyRoomOf(s, key);
  const share = clamp(won ? 0.52 + rng.range(0, 0.12) : 0.48 - rng.range(0, 0.14), 0.2, 0.8);
  const forC = Math.round(room.length * share);
  const forL = room.length - forC;
  const wasPm = leader.id === s.government.pmId;
  const head = JURISDICTIONS[JUR.id].leader;
  const vote = `${fullName(challenger)} ${forC}, ${fullName(leader)} ${forL}`;
  const facs = `${fullName(challenger)} (${facLabel(s, key, challenger.faction)}) against ${fullName(leader)} (${facLabel(s, key, leader.faction)})`;
  const backers = camp.filter((x) => x.id !== challenger.id);
  if (won) {
    const fx = turmoil(s, key, leader, { primary: -0.1, approval: 0, unity: -10, people: [[leader.id, -0.6], [challenger.id, 0.3]] });
    installLeader(s, key, challenger, 'in a leadership coup');
    destabReset(s, key);
    leadershipAlert(
      s,
      wasPm ? `${fullName(challenger)} topples ${fullName(leader)}, new ${head}` : `${fullName(challenger)} topples ${fullName(leader)}, new ${party.short} leader`,
      [
        `The ${party.short} party room has voted ${fullName(leader)} out: ${vote}.`,
        `The contest: ${facs}.`,
        backers.length ? `The numbers men and women: ${backers.map((x) => fullName(x)).join(', ')}.` : '',
        p.secondStrike ? 'It came at the second attempt, after the plotters resigned en masse to force the issue.' : '',
        `${fullName(challenger)} is the new leader${wasPm ? ` and will be sworn in as ${head}` : ''}. Expect a reshuffle, a honeymoon in the polls if the party is lucky, and a long memory in the losing camp.`,
      ].filter(Boolean).join('\n'),
      [challenger.id, leader.id],
      fx,
    );
  } else {
    log(s, { kind: 'leadership', text: `${fullName(leader)} survived the coup attempt by ${fullName(challenger)} (${forL}–${forC})`, people: [leader.id, challenger.id] });
    news(s, { outlet: 'The National Ledger', headline: `${fullName(leader)} survives coup ${forL}–${forC}, but for how long?`, tone: 'neutral', about: [leader.id] });
    // the plotters resign en masse to keep the pressure on (unless this was already the second go)
    const resigners = p.secondStrike ? [] : [challenger, ...backers].filter((x) => x.portfolio || (x.office && !/Leader|Prime|Premier/.test(x.office)));
    for (const r of resigners) {
      vacateSeatOnFront(s, r);
      addHistory(r, s.date, `Resigned from the frontbench after the failed challenge to ${fullName(leader)}`);
    }
    if (resigners.length) refillFront(s, key, leader, camp.map((x) => x.id));
    const fx = turmoil(s, key, leader, { primary: -0.2 - resigners.length * 0.04, approval: -4 - resigners.length * 0.5, unity: -10 - resigners.length, people: [[challenger.id, -0.5], [leader.id, -0.4], ...backers.slice(0, 3).map((x) => [x.id, -0.2] as [string, number])] });
    addHistory(challenger, s.date, `Challenged ${fullName(leader)} for the ${party.short} leadership and lost ${forL}–${forC}`);
    leadershipAlert(
      s,
      `${fullName(leader)} survives leadership challenge from ${fullName(challenger)}`,
      [
        `${fullName(leader)} held on, ${forL} votes to ${forC}.`,
        `The contest: ${facs}.`,
        backers.length ? `The plotters: ${backers.map((x) => fullName(x)).join(', ')}.` : '',
        resigners.length ? `${resigners.length === 1 ? `${fullName(resigners[0])} has` : `${resigners.length} frontbenchers (${resigners.map((x) => fullName(x)).join(', ')}) have`} resigned to force a second spill.` : 'This was the second strike: the plotters are spent, for now.',
        `${fullName(leader)} stays on${wasPm ? ` as ${head}` : ''}, wounded.`,
      ].filter(Boolean).join('\n'),
      [leader.id, challenger.id],
      fx,
    );
    if (resigners.length) {
      news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${resigners.length} ${party.short} frontbencher${resigners.length > 1 ? 's' : ''} quit to force a second spill against ${fullName(leader)}`, tone: 'bad', about: [leader.id, ...resigners.map((x) => x.id)] });
      // the pressure stays on: a second strike can come within weeks
      p.secondStrike = true;
      p.stage = 3;
      p.heat = Math.max(p.heat * 0.9, 70);
    } else {
      p.secondStrike = false;
      p.stage = 2;
      p.heat *= 0.5;
    }
  }
}

/** The plotting camp: ambitious MPs of the rival faction (and the challenger). */
function plotCamp(s: GameState, key: string, faction: string | undefined, leaderId: string, challengerId: string): Person[] {
  const room = partyRoomOf(s, key).filter((x) => x.id !== leaderId && !x.isPlayer && isMP(s, x) && (!faction || x.faction === faction));
  const others = room.filter((x) => x.id !== challengerId).sort((a, b) => b.ambition + b.quality * 0.5 - (a.ambition + a.quality * 0.5)).slice(0, 4);
  const ch = s.people[challengerId];
  return ch ? [ch, ...others] : others;
}

function facLabel(s: GameState, key: string, fac?: string) {
  return s.parties[key]?.factions.find((f) => f.id === fac)?.name ?? 'unaligned';
}

function vacateSeatOnFront(s: GameState, p: Person) {
  for (const l of [s.government.ministry, s.government.shadow]) for (const slot of l) if (slot.personId === p.id) slot.personId = '';
  p.portfolio = undefined;
  if (p.office && !/Prime Minister|Premier|Leader of the Opposition/.test(p.office)) p.office = undefined;
}

/** The leader fills the gaps with loyalists. */
function refillFront(s: GameState, key: string, leader: Person, exclude: string[]) {
  const gov = s.government.party === key || (key === 'LIB' && s.government.bloc === 'coalition');
  const list = gov ? s.government.ministry : s.government.shadow;
  const pool = partyRoomOf(s, key)
    .filter((x) => !x.isPlayer && isMP(s, x) && !x.portfolio && !x.office && !exclude.includes(x.id) && x.id !== leader.id)
    .sort((a, b) => (b.faction === leader.faction ? 2 : 0) + b.quality - ((a.faction === leader.faction ? 2 : 0) + a.quality));
  for (const slot of list) {
    if (slot.personId) continue;
    const pick = pool.shift();
    if (!pick) break;
    slot.personId = pick.id;
    pick.portfolio = slot.role;
    addHistory(pick, s.date, `Promoted to ${gov ? 'Minister' : 'Shadow Minister'} (${slot.role}) after the leadership turmoil`);
  }
}

/**
 * The damage a leadership fight does, applied and itemised for the cue card the player sees when
 * they acknowledge the news: the party's vote, the leader's approval, party unity and the
 * standing of the people involved.
 */
function turmoil(s: GameState, key: string, leader: Person, o: { primary: number; approval: number; unity: number; people: [string, number][] }) {
  const bloc = blocOf(key, s.parties);
  const party = s.parties[key];
  const rows: { label: string; value: number; unit: string; party?: string }[] = [];
  pressure(s, bloc, o.primary, 'Leadership turmoil');
  rows.push({ label: `${party?.short ?? key} ${JUR.mmp ? 'party' : 'primary'} vote ${JUR.state && !JUR.nation ? 'statewide' : 'nationwide'}`, value: o.primary, unit: 'pts', party: key });
  if (o.approval) {
    if (leader.id === s.government.pmId) approvalHit(s, 'pm', o.approval);
    else if (leader.id === s.government.oppLeaderId) approvalHit(s, 'opp', o.approval);
    rows.push({ label: `${fullName(leader)}'s approval`, value: o.approval, unit: 'pts', party: leader.party });
  }
  const org = s.partyOrg?.[key];
  if (org) {
    const before = org.stability ?? 72;
    org.stability = clamp(before + o.unity, 0, 100);
    rows.push({ label: `${party?.short ?? key} party unity`, value: org.stability - before, unit: '', party: key });
  }
  for (const [id, dq] of o.people) {
    const p = s.people[id];
    if (!p) continue;
    p.quality = clamp(p.quality + dq, 0, 10);
    rows.push({ label: `Standing of ${fullName(p)}`, value: dq * 10, unit: '', party: p.party });
  }
  return { rows };
}

/**
 * The leader fights back. An AI leader under pressure addresses the party room, brings a rival
 * into the tent, or calls a spill on their own terms to lance the boil.
 */
function leaderResponds(s: GameState, rng: Rng, key: string, p: Plot, leader: Person) {
  if (leader.isPlayer || p.stage < 1) return;
  if (p.lastResponse && weeksSince(p.lastResponse, s.date) < 5) return;
  if (!rng.chance(0.18 + p.stage * 0.08)) return;
  p.lastResponse = s.date;
  const party = s.parties[key];
  const org = s.partyOrg?.[key];
  if (p.stage >= 3 && leader.quality >= 6 && rng.chance(0.35)) {
    // a pre-emptive spill: win it and the plotters are silenced
    const room = partyRoomOf(s, key);
    const support = clamp(0.62 - p.heat / 300 + (leader.quality - 6) * 0.03 + rng.normal(0, 0.05), 0.3, 0.85);
    const yes = Math.round(room.length * support);
    if (support > 0.5) {
      log(s, { kind: 'leadership', text: `${fullName(leader)} called a spill on their own leadership and won ${yes}–${room.length - yes}`, people: [leader.id] });
      if (org) org.stability = clamp((org.stability ?? 72) + 8, 0, 100);
      p.heat *= 0.35;
      p.stage = 0;
      p.since = s.date;
      p.secondStrike = false;
      leadershipAlert(s, `${fullName(leader)} wins spill unopposed`, `${fullName(leader)} declared the ${party.short} leadership vacant to flush out the plotters, and nobody stood against them. The vote of confidence was ${yes} to ${room.length - yes}. The plotters have been told to put up or shut up.`, [leader.id], { rows: [{ label: `${party.short} party unity`, value: 8, unit: '', party: key }] });
    } else {
      p.heat += 15;
      news(s, { outlet: 'The National Ledger', headline: `${fullName(leader)}'s gamble on a snap spill backfires`, tone: 'bad', about: [leader.id] });
    }
    return;
  }
  const rivalId = p.plotters?.find((id) => s.people[id] && !s.people[id].portfolio && !s.people[id].isPlayer);
  if (rivalId && rng.chance(0.5)) {
    // bring a rival into the tent
    const r = s.people[rivalId];
    const gov = s.government.party === key || (key === 'LIB' && s.government.bloc === 'coalition');
    const list = gov ? s.government.ministry : s.government.shadow;
    const slot = list.find((x) => !x.personId) ?? list.find((x) => s.people[x.personId] && s.people[x.personId].faction === leader.faction && !s.people[x.personId].isPlayer && s.people[x.personId].id !== leader.id && !/Deputy|Treasur/.test(x.role));
    if (slot) {
      const out = s.people[slot.personId];
      if (out) out.portfolio = undefined;
      slot.personId = r.id;
      r.portfolio = slot.role;
      addHistory(r, s.date, `Brought onto the frontbench (${slot.role}) by ${fullName(leader)} to settle the leadership tensions`);
      p.heat = Math.max(0, p.heat - 10);
      if (org) org.stability = clamp((org.stability ?? 72) + 4, 0, 100);
      news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(leader)} promotes rival ${fullName(r)} in bid to end the leadership talk`, tone: 'neutral', about: [leader.id, r.id] });
      return;
    }
  }
  // address the party room
  p.heat = Math.max(0, p.heat - 5);
  if (org) org.stability = clamp((org.stability ?? 72) + 3, 0, 100);
  news(s, { outlet: 'The National Ledger', headline: rng.pick([`${fullName(leader)} tells party room: "focus on the people, not ourselves"`, `${fullName(leader)} rallies ${party.short} MPs behind closed doors`, `"I have the full support of my colleagues": ${fullName(leader)}`]), tone: 'neutral', about: [leader.id] });
}

/** How secure each party's leader is (0 = finished, 100 = unassailable), for the Party tab and reports. */
export function leadershipStability(s: GameState, key: string) {
  const p = s.plots?.[key];
  const unity = s.partyOrg?.[key]?.stability ?? 72;
  const heat = p?.heat ?? 0;
  return Math.round(clamp(100 - heat * 0.75 - Math.max(0, 70 - unity) * 0.6 - (p?.stage ?? 0) * 6, 0, 100));
}

/** Week by week while a plot runs: the damage it does. */
function ongoing(s: GameState, rng: Rng, key: string, p: Plot, leader: Person) {
  if (!p.stage) return;
  const org = s.partyOrg?.[key];
  const bloc = blocOf(key, s.parties);
  if (p.stage >= 1 && rng.chance(0.25)) {
    if (org) org.stability = clamp((org.stability ?? 72) - 1.5, 0, 100);
    pressure(s, bloc, -0.03, 'Leadership turmoil');
    if (rng.chance(0.4)) news(s, { outlet: rng.pick(['The Daily Bulletin', 'The National Ledger', 'Commonwealth Broadcasting Service']), headline: rng.pick([`Leaked: ${s.parties[key].short} MPs vent about ${fullName(leader)} in party room`, `Senior ${s.parties[key].short} figure "not ruling anything out"`, `Anonymous ${s.parties[key].short} MPs question ${fullName(leader)}'s judgement`]), tone: 'bad', about: [leader.id] });
  }
  if (p.stage >= 2) {
    s.flags.spillMomentum = Number(s.flags.spillMomentum ?? 0) + (leader.isPlayer ? 0.3 : 0);
    if (leader.id === s.government.pmId) approvalHit(s, 'pm', -(0.3));
    else if (leader.id === s.government.oppLeaderId) approvalHit(s, 'opp', -(0.3));
  }
}

/** A leadership move anywhere is big news: it pops up for the player whichever party it is in. */
export function leadershipAlert(s: GameState, title: string, body: string, about: string[] = [], impactCard?: { rows: { label: string; value: number; unit: string; party?: string }[] }) {
  // filed under the parliament's code: "VIC: X topples Y, new Premier"
  const tagged = title.startsWith(`${NEWS_TAG[JUR.id]}: `) ? title : `${NEWS_TAG[JUR.id]}: ${title}`;
  msg(s, { from: 'Newsroom', title: tagged, body, kind: 'info', popup: true, data: { breaking: true, leadership: true, about, impactCard, jur: JUR.id } });
}

/**
 * Colleagues come to the player: a minister or shadow minister from a different faction to a
 * struggling leader is sounded out about running for the leadership.
 */
function approachPlayer(s: GameState, rng: Rng, key: string, p: Plot, leader: Person) {
  const me = player(s);
  const myKey = me.party === 'LNP' ? 'LIB' : me.party;
  if (myKey !== key || leader.isPlayer || !isMP(s) || !(me.portfolio || me.office)) return;
  if (!me.faction || me.faction === leader.faction) return;
  if (p.heat < 35 && p.stage < 2) return;
  const last = s.flags.approachedFor as string | undefined;
  if (last && weeksSince(last, s.date) < 10) return;
  if (s.inbox.some((m) => m.eventId === 'approachChallenge' && !m.resolved)) return;
  if (!rng.chance(0.12 + p.stage * 0.05)) return;
  s.flags.approachedFor = s.date;
  const camp = partyRoomOf(s, key).filter((x) => !x.isPlayer && x.faction === me.faction && isMP(s, x) && x.id !== leader.id).sort((a, b) => b.ambition - a.ambition).slice(0, 3);
  const envoy = camp[0];
  msg(s, {
    from: envoy?.id ?? s.chiefOfStaffId,
    title: 'Colleagues want you to run',
    body: `${envoy ? `${fullName(envoy)} and ${camp.length > 1 ? `${camp.length - 1} other colleague${camp.length > 2 ? 's' : ''}` : 'a few backbenchers'}` : 'A group of backbenchers'} from your faction came to see you after hours. ${fullName(leader)} is ${p.reasons[0] ? `under pressure after ${p.reasons[0]}` : 'in trouble'}, and they think you could win a party-room ballot. Leadership stability is ${leadershipStability(s, key)}/100.\nThey want an answer.`,
    kind: 'challenge',
    popup: true,
    eventId: 'approachChallenge',
    data: { key, camp: camp.map((x) => x.id) },
    choices: [
      { id: 'run', label: 'Challenge now', hint: 'Spill the leadership this week (political capital and energy, no turning back)' },
      { id: 'count', label: 'Not yet: count the numbers', hint: 'Build faction influence; the plot heats up and they will come back' },
      { id: 'loyal', label: 'Refuse: back the leader', hint: 'The leader owes you; the plotters will not forget' },
      { id: 'tell', label: 'Tip off the leader', hint: 'Big loyalty points, and the plotters lose a round' },
    ],
  });
}

export function destabReset(s: GameState, key: string) {
  if (s.plots?.[key]) s.plots[key] = { stage: 0, heat: 0, since: s.date, quartersDown: 0, leaderId: s.leaders[key], reasons: [] };
}

/** Where each party's plotting is up to (for the Party tab). */
export function plotStatus(s: GameState, key: string) {
  const p = s.plots?.[key];
  return p ? { stage: p.stage, label: PLOT_STAGES[p.stage], heat: Math.round(p.heat), reasons: p.reasons, plotter: p.plotterId ? s.people[p.plotterId] : undefined, faction: p.faction ? s.parties[key]?.factions.find((f) => f.id === p.faction)?.name : undefined } : { stage: 0, label: PLOT_STAGES[0], heat: 0, reasons: [] as string[], plotter: undefined, faction: undefined };
}

/** The leader's work in the party room cools a plot (and can knock it back a stage). */
export function coolPlot(s: GameState, party: string, by: number, dropPlotter?: string) {
  const key = party === 'LNP' ? 'LIB' : party;
  const p = s.plots?.[key];
  if (!p) return;
  p.heat = Math.max(0, p.heat - by);
  if (dropPlotter && p.plotters?.includes(dropPlotter)) p.plotters = p.plotters.filter((x) => x !== dropPlotter);
  // a cold plot falls back a stage (but a stalking horse already run stays run)
  const target = p.heat >= 62 ? 3 : p.heat >= 42 ? 2 : p.heat >= 24 ? 1 : 0;
  if (target < p.stage && p.stage <= 2) {
    p.stage = Math.max(target, p.stage - 1);
    p.since = s.date;
  }
}
