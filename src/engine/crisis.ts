import { lockLists } from './partyList';
// Confidence and supply. A government that loses its Budget or a vote of no confidence in the
// House cannot carry on as it is. Either the Prime Minister resigns, the governing party room
// chooses a new leader, and the new leader is commissioned by the Governor-General and wins a
// motion of confidence; or the Prime Minister visits Government House and the Governor-General
// dissolves Parliament for a snap election.
import { MAJORITY, coalitionSeats } from './model';
import { seatCountsNow } from './election';
import { addDays, fmtDate } from './setup';
import { JUR, calledBanner, calledTitle } from './jur';
import { fullName } from './people';
import { inGovernment, isMP, isLeader, log, msg, news, player, pressure, withRng } from './helpers';
import { houseMembers } from './legislation';
import { leadershipVacancy, retiringLeaders } from './leadership';
import { isSittingWeek } from './actions';
import { isCoalition } from '../data/parties';
import type { GameState } from './types';
import type { Rng } from './rng';

const govKey = (s: GameState) => (s.government.bloc === 'labor' ? 'ALP' : s.government.bloc === 'coalition' ? 'LIB' : s.government.party);
const daysLeft = (s: GameState) => (new Date(s.electionDate).getTime() - new Date(s.date).getTime()) / 864e5;

/** Seats the government holds in its own right. */
export function governmentSeats(s: GameState) {
  const c = seatCountsNow(s);
  return s.government.bloc === 'labor' ? c.ALP ?? 0 : s.government.bloc === 'coalition' ? coalitionSeats(c) : c[s.government.party] ?? 0;
}

/** A motion of no confidence in the government: who votes which way. */
export function noConfidenceVote(s: GameState, rng: Rng) {
  let ayes = 0;
  let noes = 0;
  const approval = s.mood?.approval ?? 45;
  const supply = !!s.flags.supplyDefeated;
  const deals = new Set(s.government.confidence);
  for (const { seat } of houseMembers(s)) {
    const p = s.people[seat.memberId];
    let aye: boolean;
    if (inGovernment(s, p.party)) aye = rng.chance(0.004);
    else if (deals.has(p.id) || deals.has(p.party)) aye = rng.chance(supply ? 0.35 : 0.1);
    else if (p.party === 'ALP' || isCoalition(p.party)) aye = true;
    else aye = rng.chance(Math.min(0.95, Math.max(0.1, 0.5 - (approval - 45) / 60 + (supply ? 0.2 : 0))));
    if (aye) ayes++;
    else noes++;
  }
  return { ayes, noes, carried: ayes > noes };
}

/** Weekly: oppositions move no-confidence motions against weak minority governments, and a defeated Budget forces the issue. */
export function confidenceTick(s: GameState, rng: Rng) {
  // the United States: the President does not need the confidence of the House
  if (JUR.presidential) {
    s.flags.supplyDefeated = false;
    return;
  }
  if (s.phase !== 'term' || s.flags.govCrisis) return;
  if (daysLeft(s) < 50) return;
  const supply = s.flags.supplyDefeated as string | undefined;
  if (supply === 'House') {
    // losing the Budget in the House is a loss of confidence in itself
    s.flags.supplyDefeated = false;
    govCrisis(s, rng, 'the Budget in the House of Representatives');
    return;
  }
  if (!isSittingWeek(s.date) && !supply) return;
  const minority = governmentSeats(s) < MAJORITY;
  const approval = s.mood?.approval ?? 45;
  const chance = supply ? 1 : minority ? 0.03 + (approval < 40 ? 0.05 : 0) + (s.bills.filter((b) => b.govDefeat && b.houseVoteDate && (new Date(s.date).getTime() - new Date(b.houseVoteDate).getTime()) / 864e5 < 60).length ? 0.06 : 0) : 0;
  if (!rng.chance(chance)) return;
  const opp = s.people[s.government.oppLeaderId];
  const v = noConfidenceVote(s, rng);
  log(s, { kind: 'election', text: `${opp ? fullName(opp) : 'The opposition'} moved a motion of no confidence in the government: ayes ${v.ayes}, noes ${v.noes}` });
  s.flags.supplyDefeated = false;
  if (!v.carried) {
    news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Government survives no-confidence motion ${v.noes}–${v.ayes}${supply ? ' despite losing its Budget in the Senate' : ''}`, tone: 'neutral' });
    pressure(s, s.government.bloc === 'labor' ? 'ALP' : 'COAL', 0.05, 'Government crises');
    return;
  }
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Government loses no-confidence vote ${v.ayes}–${v.noes}`, tone: 'bad' });
  govCrisis(s, rng, `a vote of no confidence (${v.ayes}–${v.noes})`);
}

/** The government has lost confidence or supply: the Prime Minister must resign or seek a dissolution. */
export function govCrisis(s: GameState, rng: Rng, cause: string) {
  if (JUR.presidential) return;
  const pm = s.people[s.government.pmId];
  const me = player(s);
  if (!pm) return;
  pressure(s, s.government.bloc === 'labor' ? 'ALP' : 'COAL', -0.3, 'Government crises');
  if (pm.isPlayer) {
    msg(s, {
      from: s.chiefOfStaffId,
      title: 'The government has lost the confidence of the House',
      body: `Your government has lost ${cause}. By convention you cannot simply carry on. You can resign, letting the party room choose a new leader who will be commissioned by the Governor-General and seek the House's confidence, or you can visit Government House and advise the Governor-General to dissolve Parliament for an election.`,
      kind: 'challenge',
      eventId: 'govCrisis',
      choices: [
        { id: 'dissolve', label: 'Visit Government House and advise a dissolution', hint: 'A snap election in about five weeks' },
        { id: 'resign', label: 'Resign as Prime Minister', hint: 'The party room elects a new leader, who becomes Prime Minister' },
      ],
      data: { cause },
      popup: true,
    });
    return;
  }
  // an AI Prime Minister goes to the people if the polls are kind, and otherwise makes way
  const gov = s.government.bloc === 'labor' ? s.national.primary.ALP : s.national.primary.COAL;
  const opp = s.government.bloc === 'labor' ? s.national.primary.COAL : s.national.primary.ALP;
  const dissolve = daysLeft(s) < 200 || rng.chance(gov >= opp - 1 ? 0.7 : 0.3);
  if (isMP(s) || isLeader(s))
    msg(s, {
      from: s.chiefOfStaffId,
      title: 'The government has lost the confidence of the House',
      body: `The ${s.government.bloc === 'labor' ? 'Labor' : 'Coalition'} government has lost ${cause}. ${fullName(pm)} is on the way to Government House${dissolve ? ', and is expected to ask for an election.' : ' to resign.'}${inGovernment(s, me.party) ? '' : ' This is your chance.'}`,
      kind: 'info',
      popup: true,
    });
  if (dissolve) dissolveParliament(s, cause);
  else pmResigns(s, rng, cause);
}

export function resolveCrisis(s: GameState, rng: Rng, choice: string, cause: string) {
  if (choice === 'dissolve') {
    dissolveParliament(s, cause);
    return `The Governor-General accepted your advice and dissolved Parliament. Polling day is ${fmtDate(s.electionDate)}.`;
  }
  pmResigns(s, rng, cause);
  return 'You have resigned as Prime Minister. The party room will choose your successor, who will be commissioned by the Governor-General.';
}

/** The Prime Minister visits Government House and the Governor-General dissolves Parliament. */
export function dissolveParliament(s: GameState, cause: string) {
  if (JUR.presidential) return;
  const pm = s.people[s.government.pmId];
  // at least 33 days for the writs, rolled forward to a Saturday
  let d = addDays(s.date, 33);
  while (new Date(d + 'T00:00:00Z').getUTCDay() !== 6) d = addDays(d, 1);
  if (d < s.electionDate) s.electionDate = d;
  s.writsIssued = true;
  s.phase = 'campaign';
  withRng(s, (r) => retiringLeaders(s, r, true));
  lockLists(s);
  s.flags.govCrisis = false;
  if (isLeader(s)) s.flags.candidatePlan = true;
  log(s, { kind: 'election', text: `${pm ? fullName(pm) : 'The Prime Minister'} visited Government House after the government lost ${cause}. The Governor-General dissolved Parliament; polling day is ${fmtDate(s.electionDate)}` });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Governor-General dissolves Parliament: snap election on ${fmtDate(s.electionDate)}`, tone: 'neutral', about: pm ? [pm.id] : [] });
  news(s, { outlet: 'The National Ledger', headline: `${pm ? fullName(pm) : 'PM'} drives to Yarralumla after losing ${cause}`, tone: 'neutral', about: pm ? [pm.id] : [] });
  msg(s, { from: s.chiefOfStaffId, title: calledTitle(JUR.id, true), data: calledBanner(JUR.id, true, s.electionDate), body: `Parliament has been dissolved after the government lost ${cause}. Polling day is ${fmtDate(s.electionDate)}. The campaign starts now: every campaign action counts for more and costs half the energy.`, kind: 'action', popup: true });
}

/** The Prime Minister resigns; the party room elects a new leader, who becomes Prime Minister. */
export function pmResigns(s: GameState, rng: Rng, cause: string) {
  if (JUR.presidential) return;
  const pm = s.people[s.government.pmId];
  const key = govKey(s);
  const deputy = s.people[s.deputies[key] ?? ''];
  s.flags.govCrisis = true;
  log(s, { kind: 'leadership', text: `${pm ? fullName(pm) : 'The Prime Minister'} visited Government House and resigned as Prime Minister after the government lost ${cause}` });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${pm ? fullName(pm) : 'The Prime Minister'} resigns after losing ${cause}`, tone: 'bad', about: pm ? [pm.id] : [] });
  leadershipVacancy(s, rng, key, `after ${pm ? fullName(pm) : 'the Prime Minister'} resigned as Prime Minister`, deputy && isMP(s, deputy) ? deputy.id : undefined);
}

/** Called when a governing party installs its new leader during a crisis: commission and confidence. */
export function crisisNewLeader(s: GameState, newPmId: string) {
  if (!s.flags.govCrisis) return;
  const p = s.people[newPmId];
  s.flags.govCrisis = false;
  log(s, { kind: 'leadership', text: `The Governor-General commissioned ${fullName(p)} as Prime Minister; the House passed a motion of confidence in the new government` });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(p)} sworn in at Government House; new government wins confidence vote`, tone: 'neutral', about: [p.id] });
  pressure(s, s.government.bloc === 'labor' ? 'ALP' : 'COAL', 0.15, 'Government crises');
  if (p.isPlayer)
    msg(s, { from: s.chiefOfStaffId, title: 'Sworn in as Prime Minister', body: 'You visited Government House, were commissioned by the Governor-General, and the House has passed a motion of confidence in your government. Now you have to govern.', kind: 'info', popup: true });
}

export { daysLeft };
