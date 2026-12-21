import { settleHelped } from './allies';
import { localWeekly } from './localElections';
import { slateWeekly } from './grassroots';
import { refreshOpposition } from './blocs';
import { regimeWeekly } from './regime';
import { presidentWeekly } from './president';
import { usWeekly, usNoOneNation, purgeForeignParties } from './usa';
import { DEFAULT_PARTIES } from '../data/parties';
const AU_JURS = ['federal', 'nsw', 'vic', 'qld', 'wa', 'sa', 'tas', 'act', 'nt'];
import { usPrimaryWeekly } from './usPrimary';
import { usTrailWeekly } from './usTrail';
import { steerToReal } from './realSteer';
import { caRealWeekly, caTrack } from './canadaReal';
import { factionWeekly } from './subfaction';
import { syncInForce } from './legislation';
import { checkpoints, rollFlows } from './flows';
import { votersWeekly } from './voterTypes';
import { unrestWeekly } from './budgetPolitics';
import { lockLists } from './partyList';
import { pack } from '../data/statePack';
import { independentsDecide } from './independents';
import { conferenceWeekly } from './conferences';
import { BLOCS, blocOf, isCoalition, ISSUES, type PollBloc } from '../data/parties';
import { spillAllowed, spillUsed } from './spillGate';
import { flagshipFit, newPartyTarget, ownPollParties, syncPollParties } from './newParty';
import { OUTLETS } from '../data/names';
import { SEATS, SEAT_BY_ID, MAJORITY, lastNationalPrimary, projectAll, seatMargin, coalitionSeats, tracking2025 } from './model';
import { track2025, realMood } from '../data/federal2025';
import { publishPoll, recordTrend, stateSwingDrift, pollAverage, repairNational, nzNoIndependentPartyVote } from './polls';
import { runEvents } from './events';
import { nationEventsWeekly } from './nationEvents';
import { startElectionNight, seatCountsNow, ensureCandidate, retirementAnnouncements, fillCandidacies } from './election';
import { isSittingWeek, runAutomation, courseTick } from './actions';
import { ensurePartyOrg, partyWeekly } from './party';
import { pollDynamics, BASE_SALIENCE } from './dynamics';
import { breakingTick } from './breaking';
import { legislationWeekly } from './legislation';
import { economyWeekly } from './economy';
import { quarterTick } from './quarterly';
import { callCaucus, caucusWeekly } from './caucus';
import { outsideJobTick } from './outsideJobs';
import { leadershipTick, aiChallengeInMyParty, leaderKey, trackOffices, retiringLeaders } from './leadership';
import { debateTick } from './debate';
import { dueByElections, startByElectionNight, byElectionTick } from './byelection';
import { lifeEventsTick } from './lifeEvents';
import { preselTick } from './preselection';
import { primaryWeekly } from './primaries';
import { stepApproval } from './approval';
import { makePollBrief } from './brief';
import { fullName, addHistory, newId, ageAvatar } from './people';
import { Rng as AgeRng } from './rng';
import { gramWeekly } from './pollygram';
import { chirpWeekly } from './chirp';
import { ensureSenators, senateWeekly, ensureTickets } from './senate';
import { isSenator, govPoll, oppPoll } from './helpers';
import { nominationSeason } from './listpr';
import { msg, news, log, player, playerParty, partyName, withRng, clamp, isMP, isLeader, isPM, inGovernment, hoursCap, playerBloc, pressure, notePoll, keepInBounds } from './helpers';
import { addDays, fmtDate, playerPersonalVote } from './setup';
import type { GameState, Bill, Person } from './types';
import { budgetWeekly } from './budget';
import { confidenceTick } from './crisis';
import { supplyWeekly } from './supply';
import { independentPartiesWeekly } from './defections';
import { destabTick, destabEvent } from './destab';
import { syncFactionShares } from './party';
import { moodWeekly } from './mood';
import type { Rng } from './rng';
import { CAMPAIGN_DAYS, JUR, JUR_ADJ, calledBanner, calledTitle } from './jur';
import { advanceOther } from './switch';
import { pledgesWeekly } from './pledges';
import { nationWeekly } from './nation';
import { decisionsWeekly } from './decisions';
import { nationalFocusWeekly } from './nationalFocus';
import { ministersWeekly } from './ministers';

export function daysUntilElection(s: GameState) {
  return (new Date(s.electionDate).getTime() - new Date(s.date).getTime()) / 864e5;
}

export function nextWeek(s: GameState) {
  if (s.phase !== 'term' && s.phase !== 'campaign') return;
  // polling day falls in this week
  if (new Date(addDays(s.date, 7)).getTime() > new Date(s.electionDate).getTime()) {
    startElectionNight(s);
    return;
  }
  const due = dueByElections(s);
  if (due.length) {
    startByElectionNight(s, due);
    return;
  }
  repairNational(s);
  withRng(s, (rng) => weekly(s, rng));
}

function weekly(s: GameState, rng: Rng) {
  const prevDate = s.date;
  s.date = addDays(s.date, 7);
  s.week++;
  // Pollygram: other politicians post through the week
  if (!s.flags.playerAway) gramWeekly(s, new AgeRng(s.week * 104729 + 3));
  // a new year: everyone is a year older, and some of them look it (its own random stream, so nothing else shifts)
  if (s.date.slice(0, 4) !== prevDate.slice(0, 4)) {
    const ar = new AgeRng(s.week * 7919 + 17);
    const y = Number(s.date.slice(0, 4));
    for (const p of Object.values(s.people)) if (p.alive && p.avatar) ageAvatar(ar, p, y - p.born);
  }
  const days = daysUntilElection(s);
  // federal: the Prime Minister calls the election about 40 days out. NSW: the date is fixed in law;
  // the Premier formally launches the campaign 60 days out and the Governor issues the writs.
  if (!s.writsIssued && days <= (JUR.state ? CAMPAIGN_DAYS(JUR.id) : 40)) {
    s.writsIssued = true;
    s.phase = 'campaign';
    withRng(s, (r) => retiringLeaders(s, r, true));
    lockLists(s);
    if (JUR.state) {
      log(s, { kind: 'election', text: `The Premier launched the campaign for the state election on ${fmtDate(s.electionDate)}` });
      news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${JUR.nsw ? 'Sixty days to go: the NSW' : `Writs issued: the ${JUR_ADJ[JUR.id]}`} election campaign is on for ${fmtDate(s.electionDate)}`, tone: 'neutral' });
    } else {
      log(s, { kind: 'election', text: `The federal election was called for ${fmtDate(s.electionDate)}` });
      news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `It's on: federal election set for ${fmtDate(s.electionDate)}`, tone: 'neutral' });
    }
    // a party leader decides where the party stands
    if (isLeader(s) && s.parties[player(s).party]) s.flags.candidatePlan = true;
    // independents who used to be in a party decide whether they can hold on
    independentsDecide(s, rng);
    msg(s, { from: s.chiefOfStaffId, title: calledTitle(JUR.id), data: calledBanner(JUR.id, false, s.electionDate), body: `${JUR.id === 'nz' ? `The Prime Minister has announced that New Zealand will vote on ${fmtDate(s.electionDate)}, and the Governor-General has dissolved Parliament. Advance voting opens two weeks before polling day.` : JUR.id === 'tas' ? `The Parliament's four years are almost up: polling day is ${fmtDate(s.electionDate)}. The Premier has advised the Governor, and the writs are out.` : JUR.state ? `${JUR.name.replace(/^the /, 'The ')} has fixed four-year terms, so polling day was always going to be ${fmtDate(s.electionDate)}. The ${JUR.leader} has now launched the campaign, the parties are in campaign mode, and the writs will be issued shortly.` : `Polling day is ${fmtDate(s.electionDate)}.`} You now get 60 hours a week, and every campaign action counts for more. Focus on marginal seats, raise money, and keep your volunteers busy.`, kind: 'action', popup: true });
  }
  // Tasmania: no fixed terms, and premiers in minority go early when the polls favour them
  if (JUR.id === 'tas' && !s.writsIssued && s.government.pmId !== s.player.personId) tasSnapElection(s);
  if (s.writsIssued) s.phase = 'campaign';
  // weekly resources
  if (s.player.ledger) s.player.ledger = { now: {}, last: s.player.ledger.now };
  rollFlows(s);
  const cp = checkpoints(s);
  s.player.hours = hoursCap(s);
  courseTick(s);
  s.player.energy = Math.min(100, s.player.energy + 28 + s.player.skills.stamina * 2);
  s.player.scandalRisk = Math.max(0, s.player.scandalRisk * 0.985);
  const st = s.player.stats;
  st.recognition = Math.max(0, st.recognition * 0.992);
  st.popularity += (25 - st.popularity) * 0.01;
  if (isMP(s)) {
    st.localPopularity += 0.3;
    st.experience += 0.5;
  } else if (isSenator(s)) st.experience += 0.5;
  if (s.flags.committee) {
    st.recognition += 1;
    st.experience += 1;
  }
  if (isLeader(s)) {
    st.recognition = Math.max(st.recognition, 60);
    // leading a party brings authority: political capital every week (more as Prime Minister)
    const pm = s.government.pmId === s.player.personId;
    s.player.pc = Math.min(999, s.player.pc + (pm ? 3 : 2));
  }
  for (const k of Object.keys(st) as (keyof typeof st)[]) st[k] = clamp(st[k], -50, 150);

  cp('Recovery and leadership bonus');
  pollDynamics(s, rng);
  nationWeekly(s, rng);
  cp('Weekly allowance, volunteers and the political screen');
  decisionsWeekly(s, rng);
  cp('Decisions and projects');
  nationalFocusWeekly(s, rng);
  cp('Focuses');
  ministersWeekly(s);
  cp('Ministry');
  syncPollParties(s);
  nationalDrift(s, rng);
  stateSwingDrift(s, rng);
  steerToReal(s);
  caRealWeekly(s, rng);
  nominationSeason(s);
  regimeWeekly(s, rng);
  presidentWeekly(s, rng);
  localWeekly(s);
  slateWeekly(s);
  refreshOpposition(s);
  syncInForce(s);
  economyWeekly(s, rng, prevDate);
  votersWeekly(s, prevDate);
  aiCampaign(s, rng);
  for (const d of SEATS) {
    const seat = s.seats[d.id];
    if (s.phase === 'term') for (const k of Object.keys(seat.campaign)) seat.campaign[k] *= 0.992;
    seat.visits = Math.max(0, (seat.visits ?? 0) * 0.9);
  }
  ensurePartyOrg(s, rng);
  ensureSenators(s, rng);
  senateWeekly(s, rng);
  if (s.writsIssued) ensureTickets(s, rng);
  partyWeekly(s, rng);
  factionWeekly(s, rng);
  syncFactionShares(s);
  lifeEventsTick(s, rng);
  byElectionTick(s);
  retirementAnnouncements(s, rng);
  preselTick(s, rng);
  if (JUR.presidential) usPrimaryWeekly(s, rng);
  if (JUR.presidential) usTrailWeekly(s, rng);
  primaryWeekly(s, rng);
  if (JUR.presidential) usWeekly(s, rng);
  settleHelped(s);
  // Canada has no One Nation: its weekly share goes back to the Canadian parties
  if (JUR.canada) usNoOneNation(s);
  fillCandidacies(s, rng);
  // outside Australia: no Australian party stands, however many years the game has run
  if (!AU_JURS.includes(JUR.id)) purgeForeignParties(s, DEFAULT_PARTIES.map((p) => p.id));
  breakingTick(s, rng);
  unrestWeekly(s, rng);
  leadershipTick(s, rng);
  retiringLeaders(s, rng);
  trackOffices(s);
  debateTick(s, rng);
  const me = player(s);
  if (me.seatId) s.seats[me.seatId].playerPop = playerPersonalVote(s);
  cp('The week in politics');
  const automated = runAutomation(s);
  cp('Staff (automated actions)');
  if (automated.length) {
    msg(s, { from: s.chiefOfStaffId, title: `Staff report: automated activities, week of ${fmtDate(s.date, { day: 'numeric', month: 'short' })}`, body: automated.join('\n'), kind: 'info', read: false });
    const done = automated.filter((x) => !/skipped/.test(x)).map((x) => x.split(':')[0]);
    const counts: Record<string, number> = {};
    for (const d of done) counts[d] = (counts[d] ?? 0) + 1;
    if (done.length) log(s, { kind: 'player', text: `Your staff ran ${Object.entries(counts).map(([k, n]) => `${k}${n > 1 ? ` ×${n}` : ''}`).join(', ')}`, people: [s.player.personId] });
  }

  // polls
  const nPolls = s.phase === 'campaign' ? 3 : rng.chance(0.75) ? 1 : 2;
  for (let i = 0; i < nPolls; i++) publishPoll(s, rng);
  // Chirper: the new polls, the week's stories and everyone's take on them (its own random stream)
  if (!s.flags.playerAway) chirpWeekly(s, new AgeRng(s.week * 7177 + 11));
  recordTrend(s);
  // the polls brief: every week of a campaign, and once a quarter between elections
  if (!s.flags.playerAway && (s.phase === 'campaign' || (s.phase === 'term' && s.week % 13 === 7))) makePollBrief(s, s.phase === 'campaign' ? 'weekly' : 'quarterly');

  cp('Polls and the press');
  runEvents(s, rng);
  cp('Events');
  nationEventsWeekly(s, rng);
  budgetWeekly(s, rng);
  confidenceTick(s, rng);
  supplyWeekly(s, rng);
  independentPartiesWeekly(s, rng);
  cp('Events');
  legislationWeekly(s, rng, prevDate);
  cp('Legislation');
  moodWeekly(s, rng);
  destabTick(s, rng);
  agePeople(s);
  pledgesWeekly(s);
  // the other parliament lives through the same week
  advanceOther(s);

  // pre-election nudges
  if (Math.round(days / 7) === 12 && !s.writsIssued) msg(s, { from: s.chiefOfStaffId, title: 'Twelve weeks to go', body: 'The election is about three months away. Now is the time to lock in money and volunteers.', kind: 'info' });
  const p = player(s);
  if (!s.writsIssued && days < 120 && s.player.role === 'member' && !s.flags.noSeatWarned) {
    s.flags.noSeatWarned = true;
    msg(s, { from: s.chiefOfStaffId, title: 'You still need a seat', body: 'You are not a candidate yet. Open Jobs and win a preselection before nominations close when the election is called.', kind: 'action' });
  }
  cp('Parliament and the party');
  outsideJobTick(s);
  cp('Outside job');
  const hadQ = s.quarterly?.id;
  quarterTick(s, prevDate);
  // after each quarterly report, the player's caucus meets
  if (s.quarterly && s.quarterly.id !== hadQ) callCaucus(s, rng, 'quarterly');
  else caucusWeekly(s, rng);
  conferenceWeekly(s, rng);
  cp('Caucus, conference and the quarter');
  keepInBounds(s);
  cp('Limits (caps and floors)');
  if (p.retired) s.phase = 'retired';
}

function nationalDrift(s: GameState, rng: Rng) {
  const custom = s.flags.startVote && s.elections.filter((e) => e.kind === 'federal').length === 1;
  // a state game that began before its 2025 or 2026 election: the vote heads for that result, not back to the last one
  const preTrack = !custom && !!s.flags.statePre && JUR.state && s.date < (pack().pre?.electionDate ?? '');
  const base = custom ? (JSON.parse(String(s.flags.startVote)) as Record<PollBloc, number>) : preTrack ? (pack().primary as Record<PollBloc, number>) : lastNationalPrimary(s);
  const weeksIn = (new Date(s.date).getTime() - new Date(s.government.since).getTime()) / (7 * 864e5);
  const govBloc: PollBloc = govPoll(s);
  const oppBloc: PollBloc = oppPoll(s);
  // the real world since the last election: One Nation's surge from late 2025 (not before a state's own pre-election track)
  const lastE = [...s.elections].reverse().find((e) => e.kind === 'federal');
  const mood = !custom && !preTrack && !tracking2025(s) ? realMood(JUR.id, lastE?.date ?? s.startDate, s.date) : null;
  // the real polls already carry the government's wear and tear
  const fatigue = Math.min(4.5, weeksIn * 0.03) * (mood ? 0.25 : 1);
  const target: Record<PollBloc, number> = { ...(base as Record<PollBloc, number>) };
  if (mood) for (const [k, v] of Object.entries(mood)) if (target[k as PollBloc] !== undefined) target[k as PollBloc] = Math.max(0.3, target[k as PollBloc] + (v ?? 0));
  target[govBloc] -= fatigue;
  target[oppBloc] += fatigue * 0.55;
  target.ONP += fatigue * 0.2;
  target.GRN += fatigue * 0.15;
  // the player as a party leader
  if (isLeader(s)) pressure(s, playerBloc(s), (s.player.stats.popularity - 30) * 0.004, 'Your leadership');
  // AI leaders' quality
  const pmQ = s.people[s.government.pmId]?.quality ?? 6;
  const opQ = s.people[s.government.oppLeaderId]?.quality ?? 6;
  if (!isPM(s)) pressure(s, govBloc, (pmQ - 6) * 0.02, 'The leaders');
  if (s.government.oppLeaderId !== s.player.personId) pressure(s, oppBloc, (opQ - 6) * 0.02, 'The leaders');
  // salience: issues each bloc "owns"
  const sal = s.national.salience;
  pressure(s, 'GRN', (sal.climate - 5 + sal.housing - 7) * 0.006, 'Issues in the news');
  pressure(s, 'ONP', (sal.immigration - 5 + sal.crime - 4) * 0.006, 'Issues in the news');
  const sd: Record<PollBloc, number> = { ALP: 0.5, COAL: 0.5, GRN: 0.2, ONP: 0.22, IND: 0.08, OTH: 0.14 };
  // before the 2025 election the vote follows the real path to the result (the player's pressure still counts)
  const track = tracking2025(s);
  // with real-world events moving the target, the polls follow them within a couple of months
  let pull = mood && Object.values(mood).some((v) => Math.abs(v ?? 0) > 1) ? 0.12 : 0.022;
  // a game that starts in the middle of it begins where the real polls were
  if (mood && !s.flags.moodSet) {
    s.flags.moodSet = true;
    pull = 0.95;
  }
  // a surging One Nation stands a candidate in every seat
  if (s.national.primary.ONP > 9 && !s.flags.onpEverywhere && s.parties.ONP && s.phase === 'term') {
    s.flags.onpEverywhere = true;
    for (const d of SEATS) if (!d.list && !s.seats[d.id].candidates.ONP && !s.seats[d.id].vacant) ensureCandidate(s, rng, d.id, 'ONP');
  }
  if (track) {
    // aimed a little ahead, so the weekly pull lands on the track rather than trailing it
    Object.assign(target, track2025(addDays(s.date, 10)));
    pull = 0.5;
    for (const b of BLOCS) sd[b] *= 0.5;
  }
  const p = s.national.primary;
  // new parties polled in their own right: their own target, lifted when their issues are in the news
  const own = ownPollParties(s) as PollBloc[];
  for (const b of own) {
    target[b] = newPartyTarget(s, b, base as Record<string, number>);
    sd[b] = 0.16;
    if (p[b] === undefined) p[b] = target[b];
    if (s.parties[b]?.flagship?.length) notePoll(s, `${s.parties[b].short}'s issues in the news`, b, flagshipFit(s, s.parties[b].flagship!) * 0.01);
  }
  // Canada before 28 April 2025: the real polls, Conservatives far ahead in January to the Liberals'
  // win (the player's pressure still counts)
  const caT = caTrack(s, addDays(s.date, 10));
  if (caT) {
    for (const [k, v] of Object.entries(caT)) if (k in target || own.includes(k as PollBloc)) target[k as PollBloc] = v;
    pull = s.flags.caTrackSet ? 0.5 : 0.95;
    s.flags.caTrackSet = true;
  }
  // no One Nation outside Australia: it is not polled at all
  const keys = ([...BLOCS, ...own] as PollBloc[]).filter((b) => b !== 'ONP' || !!s.parties.ONP);
  for (const b of keys) {
    const push = (s.national.pressure[b] ?? 0) * 0.55;
    const drift = pull * ((target[b] ?? p[b]) - p[b]);
    const noise = rng.normal(0, sd[b] ?? 0.15);
    p[b] = Math.max(own.includes(b) ? 0.2 : 0.5, p[b] + drift + push + noise);
    s.national.pressure[b] = (s.national.pressure[b] ?? 0) * 0.4;
    notePoll(s, track ? 'Election campaign' : 'Long-run trend', b, drift);
    notePoll(s, 'Week-to-week polling noise', b, noise);
  }
  // gone: a merged or deregistered party's vote returns to the pool
  for (const k of Object.keys(p) as PollBloc[]) if (!keys.includes(k)) {
    p.OTH += p[k] ?? 0;
    if (k === 'ONP') p.ONP = 0;
    else delete p[k];
  }
  const t = keys.reduce((a, b) => a + p[b], 0);
  for (const b of keys) p[b] = (p[b] / t) * 100;
  // approval ratings: the party's standing, the leader's quality, the government's record (for the
  // Prime Minister or Premier), what has happened lately (decisions, scandals, wins) and, for a
  // player who leads, their own popularity
  const govChange = p[govBloc] - base[govBloc];
  const oppChange = p[oppBloc] - base[oppBloc];
  nzNoIndependentPartyVote(s);
  stepApproval(s, rng);
  for (const i of ISSUES) {
    const def = BASE_SALIENCE[i.id] ?? 4;
    sal[i.id] = clamp(sal[i.id] + 0.06 * (def - sal[i.id]) + rng.normal(0, 0.15), 0, 10);
  }
}

function economyDrift(s: GameState, rng: Rng) {
  const e = s.national.economy;
  e.unemployment = clamp(e.unemployment + rng.normal(0, 0.03) + (4.3 - e.unemployment) * 0.02, 2.8, 9);
  e.inflation = clamp(e.inflation + rng.normal(0, 0.05) + (2.6 - e.inflation) * 0.02, 0.5, 8);
  e.growth = clamp(e.growth + rng.normal(0, 0.06) + (2 - e.growth) * 0.03, -2, 5);
  e.wages = clamp(e.wages + rng.normal(0, 0.04) + (3.2 - e.wages) * 0.03, 1, 6);
}

/** The other campaigns do not stand still: AI parties target marginal seats. */
function aiCampaign(s: GameState, rng: Rng) {
  const intensity = s.phase === 'campaign' ? 1 : 0.12;
  const aggr = s.settings.aiAggression === 'ruthless' ? 1.4 : s.settings.aiAggression === 'passive' ? 0.6 : 1;
  const proj = projectAll(s);
  const marginal = SEATS.filter((d) => seatMargin(proj[d.id]) < 6);
  const me = player(s);
  for (const d of marginal) {
    const o = proj[d.id];
    const seat = s.seats[d.id];
    // who is out-campaigning whom here: the leading effort sets the pace the others answer
    const top = Math.max(0, ...o.tcp.map((t) => seat.campaign[t.party] ?? 0));
    for (const t of o.tcp) {
      if (t.party === me.party && me.seatId === d.id) continue; // the player runs their own campaign
      let amt = rng.range(0.04, 0.16) * intensity * aggr * (isCoalition(t.party) || t.party === 'ALP' ? 1 : 0.8);
      // a party being outworked in a seat it can win or lose sends the machine in
      const gap = top - (seat.campaign[t.party] ?? 0);
      if (gap > 0.15) amt += Math.min(0.35, gap * 0.35) * aggr * (0.4 + intensity * 0.6);
      seat.campaign[t.party] = (seat.campaign[t.party] ?? 0) + amt;
    }
  }
  // the national campaigns answer each other: a party sliding over the last month fights back, the
  // big parties squeeze a minor-party surge, and seats a surging party threatens get defended
  const tr = s.trend;
  const then = tr.length > 5 ? tr[tr.length - 5].primary : undefined;
  if (then) {
    const nowP = s.national.primary as Record<string, number>;
    const was = then as Record<string, number>;
    const moves = Object.keys(nowP).map((k) => ({ k, d: (nowP[k] ?? 0) - (was[k] ?? nowP[k] ?? 0) }));
    const big = (k: string) => k === 'ALP' || k === 'COAL';
    const me = player(s);
    const mine = me.party === 'ALP' ? 'ALP' : isCoalition(me.party) ? 'COAL' : me.party;
    for (const { k, d } of moves) {
      if (k === 'OTH' || k === 'IND' || d > -1.2) continue;
      // the player's own party leaves the national answer to its leader if that is the player
      if (k === mine && isLeader(s)) continue;
      pressure(s, k as PollBloc, Math.min(0.14, -d * 0.04) * aggr * (0.5 + intensity * 0.5) * (big(k) ? 1 : 0.7), 'Campaign response');
    }
    const oth = moves.find((x) => x.k === 'OTH');
    if (oth && oth.d > 1.2) pressure(s, 'OTH', -Math.min(0.12, oth.d * 0.035) * aggr, 'The big parties squeeze the minor vote');
    const surger = moves.filter((x) => x.k !== 'OTH' && x.k !== 'IND').sort((a, b) => b.d - a.d)[0];
    if (surger && surger.d > 1.2) {
      for (const d of marginal) {
        const o = proj[d.id];
        if (o.tcp[1]?.party && blocOf(o.tcp[1].party, s.parties) === surger.k && o.tcp[0].party !== me.party) {
          const def = o.tcp[0].party;
          s.seats[d.id].campaign[def] = (s.seats[d.id].campaign[def] ?? 0) + 0.08 * aggr * (0.5 + intensity);
        }
      }
    }
  }
  // the player's own party campaigns in the player's seat too (party machine)
  if (me.seatId && me.party !== 'IND' && me.party !== 'NEW') {
    const pm = rng.range(0.02, 0.08) * intensity * (1 + s.player.stats.partyLoyalty / 100);
    s.seats[me.seatId].campaign[me.party] = (s.seats[me.seatId].campaign[me.party] ?? 0) + pm;
  }
}

// ---------------------------------------------------------------- legislation
const GOV_BILLS = [
  ['Social Security Amendment (Cost of Living Support) Bill', 'welfare'],
  ['Housing Australia Future Fund Amendment Bill', 'housing'],
  ['Health Insurance Amendment (Bulk Billing) Bill', 'health'],
  ['Climate Change Authority Amendment Bill', 'climate'],
  ['Migration Amendment (Strengthening Integrity) Bill', 'immigration'],
  ['Defence Amendment (Capability) Bill', 'defence'],
  ['Universities Accord Implementation Bill', 'education'],
  ['Crimes Amendment (Strengthening Penalties) Bill', 'crime'],
  ['Infrastructure Investment (Rail and Roads) Bill', 'transport'],
  ['Fair Work Legislation Amendment Bill', 'economy'],
];

function supports(s: GameState, party: string, bill: Bill) {
  const sponsorStance = s.parties[bill.party]?.issues[bill.issue] ?? 0.4;
  const stance = s.parties[party]?.issues[bill.issue] ?? 0.2;
  if (party === bill.party) return true;
  if (bill.party === 'ALP' && party === 'ALP') return true;
  if (isCoalition(bill.party) && isCoalition(party)) return true;
  return Math.abs(stance - sponsorStance) < 0.45 && stance > 0;
}

function bills(s: GameState, rng: Rng) {
  const sitting = isSittingWeek(s.date) && s.phase === 'term';
  // the government introduces legislation
  if (sitting && rng.chance(0.35)) {
    const [title, issue] = rng.pick(GOV_BILLS);
    const minister = s.government.ministry.find((m) => m.personId && rng.chance(0.3)) ?? s.government.ministry[0];
    s.bills.unshift({
      id: newId(s, 'bill'),
      title: `${title} ${new Date(s.date).getFullYear()}`,
      sponsorId: minister?.personId ?? s.government.pmId,
      party: s.government.party,
      issue,
      stage: 'introduced',
      introduced: s.date,
      purpose: `Government legislation on ${ISSUES.find((i) => i.id === issue)?.name.toLowerCase()}.`,
      cost: rng.int(1, 30) * 100,
      history: [{ date: s.date, text: 'Introduced and read a first time' }],
    });
  }
  if (!sitting) return;
  const govSeats = (() => {
    const c = seatCountsNow(s);
    return (s.government.bloc === 'labor' ? c.ALP ?? 0 : coalitionSeats(c)) + s.government.confidence.length;
  })();
  for (const b of s.bills) {
    if (['assent', 'defeated', 'lapsed'].includes(b.stage)) continue;
    const isGov = inGovernment(s, b.party) && s.people[b.sponsorId]?.portfolio !== undefined || b.party === s.government.party && !b.playerBill;
    const speed = isGov ? 0.6 : 0.3;
    if (!rng.chance(speed)) continue;
    const next: Record<string, Bill['stage']> = { introduced: 'secondReading', secondReading: 'committee', committee: 'house', house: 'senate', senate: 'assent' };
    if (b.stage === 'committee') {
      // House vote
      let ayes = 0;
      const counts = seatCountsNow(s);
      for (const [party, n] of Object.entries(counts)) if (supports(s, party, b)) ayes += n;
      if (isGov && govSeats >= MAJORITY) ayes = Math.max(ayes, govSeats);
      if (!isGov && !supports(s, s.government.party, b)) ayes = Math.min(ayes, 150 - govSeats);
      const noes = 150 - ayes - 1;
      b.houseVotes = { ayes, noes };
      b.houseVoteDate = s.date;
      if (isMP(s)) b.playerVote = supports(s, player(s).party, b) ? 'Aye' : 'No';
      if (isGov && ayes <= noes) b.govDefeat = true;
      b.history.push({ date: s.date, text: `House of Representatives: ayes ${ayes}, noes ${noes}` });
      if (ayes <= noes) {
        b.stage = 'defeated';
        b.history.push({ date: s.date, text: 'Defeated in the House' });
        billDone(s, b, false);
        continue;
      }
      b.stage = 'senate';
      // one house: the bill goes straight to the Governor for assent
      if (JUR.unicameral) {
        b.stage = 'assent';
        b.history.push({ date: s.date, text: 'Passed the Legislative Assembly; received Royal Assent' });
        billDone(s, b, true);
      }
      continue;
    }
    if (b.stage === 'senate') {
      let ayes = 0;
      let total = 0;
      for (const st of Object.values(s.senate))
        for (const [party, n] of Object.entries(st)) {
          total += n;
          if (supports(s, party, b) || (party === 'IND' && rng.chance(0.5)) || (party === 'OTH' && rng.chance(0.4))) ayes += n;
        }
      const noes = total - ayes;
      b.senateVotes = { ayes, noes };
      b.history.push({ date: s.date, text: `Senate: ayes ${ayes}, noes ${noes}` });
      if (ayes > noes) {
        b.stage = 'assent';
        b.history.push({ date: s.date, text: 'Passed both houses; received Royal Assent' });
        billDone(s, b, true);
      } else {
        b.stage = 'defeated';
        b.history.push({ date: s.date, text: 'Defeated in the Senate' });
        billDone(s, b, false);
      }
      continue;
    }
    b.stage = next[b.stage] ?? b.stage;
    b.history.push({ date: s.date, text: b.stage === 'secondReading' ? 'Second reading debate' : b.stage === 'committee' ? 'Referred to a Senate committee inquiry' : 'Progressed' });
  }
}

function billDone(s: GameState, b: Bill, passed: boolean) {
  log(s, { kind: 'bill', text: `${b.title} ${passed ? 'passed into law' : 'was defeated'}`, people: [b.sponsorId] });
  if (passed) {
    s.national.salience[b.issue] = clamp((s.national.salience[b.issue] ?? 4) - 0.5, 0, 10);
    pressure(s, govPoll(s), 0.08, 'Laws passed');
  }
  const sponsor = s.people[b.sponsorId];
  if (sponsor) addHistory(sponsor, s.date, `${b.title} ${passed ? 'passed into law' : 'was defeated'}`);
  if (b.playerBill) {
    if (passed) {
      s.player.pc += 6;
      s.player.stats.popularity += 3;
      s.player.stats.experience += 6;
      s.player.stats.recognition += 5;
      news(s, { outlet: 'The National Ledger', headline: `${fullName(sponsor)}'s ${b.title.replace(/ \d{4}$/, '')} becomes law`, tone: 'good', about: [b.sponsorId] });
      msg(s, { from: s.chiefOfStaffId, title: 'Your bill passed!', body: `The ${b.title} has received Royal Assent.`, kind: 'info', popup: true });
    } else {
      msg(s, { from: s.chiefOfStaffId, title: 'Your bill was defeated', body: `The ${b.title} did not have the numbers. Building relationships with the government and crossbench would help next time.`, kind: 'info', popup: true });
    }
  }
}

// ---------------------------------------------------------------- leadership
function aiLeadership(s: GameState, rng: Rng) {
  const check = (party: string, approval: number) => {
    const leaderId = s.leaders[party];
    const leader = s.people[leaderId];
    if (!leader || s.phase !== 'term') return;
    const ruthless = s.settings.aiAggression === 'ruthless' ? 1.6 : s.settings.aiAggression === 'passive' ? 0.5 : 1;
    const unity = s.partyOrg?.[party]?.stability ?? 72;
    // only after three quarters of falling polls, or of a government on track to lose its majority
    if (!spillAllowed(s, party)) return;
    if (approval - (72 - unity) * 0.35 > 36 || !rng.chance(0.03 * ruthless)) return;
    if (s.leadershipContest?.party === party) return;
    spillUsed(s, party);
    const me = player(s);
    if (leaderKey(me.party) === party && isMP(s)) {
      // the player's own party room: an interactive spill
      const members = SEATS.map((d) => s.seats[d.id]).filter((x) => (party === 'LIB' ? ['LIB', 'LNP'] : [party]).includes(x.holder)).map((x) => s.people[x.memberId]).filter((p) => p && !p.isPlayer && p.id !== leaderId);
      const challenger = members.sort((a, b) => b.ambition + b.quality - (a.ambition + a.quality))[0];
      if (challenger && (leader.isPlayer || rng.chance(0.5))) aiChallengeInMyParty(s, rng, party, challenger);
      return;
    }
    if (leader.isPlayer) {
      // a challenge to the player
      const members = SEATS.map((d) => s.seats[d.id]).filter((x) => (party === 'LIB' ? ['LIB', 'LNP'] : [party]).includes(x.holder)).map((x) => s.people[x.memberId]).filter((p) => p && !p.isPlayer);
      const challenger = members.sort((a, b) => b.ambition + b.quality - (a.ambition + a.quality))[0];
      if (!challenger) return;
      let forMe = 1;
      let forThem = 1;
      for (const m of members) {
        if (m.id === challenger.id) continue;
        const x = -0.2 + m.warmth / 50 + s.player.stats.partyLoyalty / 120 + (approval - 30) / 25 + s.player.skills.persuasion * 0.05 + rng.normal(0, 0.4);
        if (x > 0) forMe++;
        else forThem++;
      }
      log(s, { kind: 'leadership', text: `${fullName(challenger)} challenged ${fullName(leader)} for the ${partyName(s, party)} leadership: ${forMe} to ${forThem}`, people: [challenger.id, leader.id] });
      if (forThem > forMe) {
        replaceLeader(s, party, challenger, `in a spill (${forThem}–${forMe})`);
        s.player.role = 'backbencher';
        msg(s, { from: s.chiefOfStaffId, title: 'You have been rolled', body: `${fullName(challenger)} won the party-room ballot ${forThem} votes to ${forMe}. You are now a backbencher.`, kind: 'info', popup: true });
      } else {
        msg(s, { from: s.chiefOfStaffId, title: 'You survived a spill', body: `${fullName(challenger)} challenged you and lost, ${forMe} votes to ${forThem}. The party is bruised.`, kind: 'info', popup: true });
        pressure(s, party === 'ALP' ? 'ALP' : 'COAL', -0.2, 'Leadership turmoil');
      }
      return;
    }
    const members = SEATS.map((d) => s.seats[d.id]).filter((x) => (party === 'LIB' ? ['LIB', 'LNP'] : [party]).includes(x.holder)).map((x) => s.people[x.memberId]).filter((p) => p && !p.isPlayer && p.id !== leaderId);
    const challenger = members.sort((a, b) => b.ambition + b.quality - (a.ambition + a.quality))[0];
    if (!challenger || !rng.chance(0.5)) return;
    replaceLeader(s, party, challenger, 'in a party-room spill');
  };
  check('ALP', s.government.bloc === 'labor' ? s.national.pmApproval : s.national.oppApproval);
  check('LIB', s.government.bloc === 'coalition' ? s.national.pmApproval : s.national.oppApproval);
}


function replaceLeader(s: GameState, party: string, p: Person, how: string) {
  const old = s.people[s.leaders[party]];
  // on the record: Pollypedia lists every spill on the leader's and the challenger's pages
  (s.leadershipHistory = s.leadershipHistory ?? []).push({ id: newId(s, 'ldr'), party, date: s.date, kind: 'spill', reason: how, previousId: old?.id, candidates: old ? [p.id, old.id] : [p.id], winnerId: p.id, outcome: old ? `${fullName(p)} replaced ${fullName(old)} ${how}` : `${fullName(p)} became leader ${how}` });
  const hist = (s.leaderHistory[party] = s.leaderHistory[party] ?? []);
  const last = hist[hist.length - 1];
  if (last && !last.to) last.to = s.date;
  hist.push({ personId: p.id, from: s.date });
  s.leaders[party] = p.id;
  if (old) {
    old.office = undefined;
    old.grievance = s.date;
    addHistory(old, s.date, `Lost the leadership of the ${s.parties[party].name} ${how}`);
  }
  // swap roles
  for (const l of [s.government.ministry, s.government.shadow]) {
    const slot = l.find((m) => m.personId === p.id);
    if (slot) slot.personId = old?.id ?? '';
    if (slot && old) {
      old.portfolio = slot.role;
      old.office = undefined;
    }
  }
  p.portfolio = undefined;
  const govt = (s.government.bloc === 'labor' && party === 'ALP') || (s.government.bloc === 'coalition' && party === 'LIB');
  if (govt) {
    s.government.pmId = p.id;
    p.office = 'Prime Minister';
    s.national.pmApproval = 50;
  } else {
    s.government.oppLeaderId = p.id;
    p.office = 'Leader of the Opposition';
    s.national.oppApproval = 40;
  }
  addHistory(p, s.date, `Became leader of the ${s.parties[party].name} ${how}`);
  log(s, { kind: 'leadership', text: `${fullName(p)} replaced ${fullName(old)} as ${partyName(s, party)} leader ${how}`, people: [p.id, old?.id ?? ''] });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: govt ? `${fullName(p)} becomes Prime Minister after ${partyName(s, party)} spill` : `${fullName(p)} takes over as Opposition Leader`, tone: 'neutral', about: [p.id] });
  if (!p.isPlayer) msg(s, { from: s.chiefOfStaffId, title: govt ? `New Prime Minister: ${fullName(p)}` : `New Opposition Leader: ${fullName(p)}`, body: `${fullName(p)} has replaced ${fullName(old)} as ${partyName(s, party)} leader ${how}.${p.party === player(s).party || (isCoalition(p.party) && isCoalition(player(s).party)) ? ' Your relationship with the new leader matters for your career now.' : ''}`, kind: 'info', popup: true });
}

function budgetNight(s: GameState, rng: Rng) {
  const d = new Date(s.date + 'T00:00:00Z');
  if (d.getUTCMonth() !== 4 || d.getUTCDate() < 8 || d.getUTCDate() > 14 || s.phase !== 'term') return;
  const tr = s.government.ministry.find((m) => m.role === 'Treasury');
  const treasurer = s.people[tr?.personId ?? ''];
  const q = treasurer ? (treasurer.isPlayer ? s.player.skills.economics : treasurer.skills.economics ?? 5) : 5;
  const good = q + rng.normal(0, 2.5) > 5;
  s.national.economy.budget += good ? 0.4 : -0.3;
  news(s, { outlet: 'The National Ledger', headline: good ? `Budget ${d.getUTCFullYear()}: cost-of-living relief and a smaller deficit` : `Budget ${d.getUTCFullYear()}: deficit blowout overshadows sweeteners`, tone: good ? 'good' : 'bad', about: treasurer ? [treasurer.id] : [] });
  pressure(s, govPoll(s), good ? 0.35 : -0.35, 'Budget night');
  log(s, { kind: 'bill', text: `The ${d.getUTCFullYear()} federal budget was handed down by ${fullName(treasurer)}` });
  if (treasurer?.isPlayer) {
    s.player.stats.recognition += 10;
    s.player.stats.popularity += good ? 4 : -4;
    msg(s, { from: s.chiefOfStaffId, title: 'Budget night', body: good ? 'Your budget was well received.' : 'Your budget got a rough reception.', kind: 'info', popup: true });
  }
}

function agePeople(s: GameState) {
  // occasional deaths of very old people keep the world moving
  const d = new Date(s.date + 'T00:00:00Z');
  if (d.getUTCMonth() !== 0 || d.getUTCDate() > 7) return;
  // (ageing is implicit in birth years; retirements are handled by events)
}

export function seatProjectionSummary(s: GameState) {
  const avg = pollAverage(s);
  const proj = projectAll(s, avg.primary as Record<PollBloc, number>);
  const c: Record<string, number> = {};
  for (const o of Object.values(proj)) c[o.winner] = (c[o.winner] ?? 0) + 1;
  return { proj, counts: c };
}

/** An AI Premier of Tasmania may call an early election: a minority government, at least eighteen
 *  months in, with a clear lead in the polls and the due date still months away. */
function tasSnapElection(s: GameState) {
  const last = s.elections.filter((e) => e.kind === 'federal').slice(-1)[0];
  if (!last) return;
  const months = (new Date(s.date).getTime() - new Date(last.date).getTime()) / (30.4 * 864e5);
  const left = (new Date(s.electionDate).getTime() - new Date(s.date).getTime()) / 864e5;
  if (months < 18 || left < 150 || s.government.type !== 'minority') return;
  const p = s.national.primary;
  const lead = s.government.bloc === 'labor' ? p.ALP - p.COAL : p.COAL - p.ALP;
  withRng(s, (rng) => {
    if (lead < 6 || !rng.chance(0.03 + (lead - 6) * 0.01)) return;
    const d = new Date(s.date + 'T00:00:00Z');
    s.electionDate = addDays(s.date, ((6 - d.getUTCDay() + 7) % 7) + 35);
    s.writsIssued = true;
    s.phase = 'campaign';
    withRng(s, (r) => retiringLeaders(s, r, true));
    lockLists(s);
    const pm = s.people[s.government.pmId];
    log(s, { kind: 'election', text: `Premier ${pm ? fullName(pm) : ''} called an early state election for ${fmtDate(s.electionDate)}` });
    news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Snap election: Tasmania votes on ${fmtDate(s.electionDate)}`, tone: 'neutral' });
    independentsDecide(s, rng);
    msg(s, { from: s.chiefOfStaffId, title: calledTitle(JUR.id, true), data: calledBanner(JUR.id, true, s.electionDate), body: `The Premier has visited the Governor and called an early election, with the government ahead in the polls. Polling day is ${fmtDate(s.electionDate)}. You now get 60 hours a week, and every campaign action counts for more.`, kind: 'action', popup: true });
  });
}
