// Parties outside parliament. With no party room, the members choose the leader in a ballot of the
// whole membership; the leader decides where the party stands; and three months before a general
// election the chief of staff asks how wide a slate the party can put up.
import { SEATS } from './model';
import { JUR } from './jur';
import { partyRoomOf } from './party';
import { installLeader, leaderKey } from './leadership';
import { contestAllSeats, eligibleSeats, runCandidatesIn, slateCost } from './realign';
import { msg, news, log, player, skill, isLeader, money, clamp } from './helpers';
import { fullName, addHistory, newId } from './people';
import { fmtDate } from './setup';
import type { Rng } from './rng';
import type { GameState, Person } from './types';

/** No one from this party sits in parliament (the player apart): there is no party room to elect a leader. */
export function outsideParliament(s: GameState, party: string) {
  if (!party || party === 'IND' || !s.parties[party]) return false;
  return partyRoomOf(s, leaderKey(party)).filter((p) => !p.isPlayer).length === 0;
}

const BALLOT_GAP = 26;

/** Who the player would face, and how the members lean, before the campaign's last week. */
export function membersBallotOdds(s: GameState): { share: number; rival?: Person; sitting: boolean; members: number } {
  const me = player(s);
  const key = leaderKey(me.party);
  const org = s.partyOrg?.[key];
  const members = Math.max(20, org?.members ?? 150);
  const leader = s.people[s.leaders[key] ?? ''];
  const sitting = !!leader && leader.alive !== false && !leader.retired && leader.id !== me.id;
  const president = s.people[org?.officers.find((o) => /President|Chair/.test(o.role))?.personId ?? ''];
  const rival = sitting ? leader : president && president.id !== me.id && president.alive !== false ? president : undefined;
  const st = s.player.stats;
  const q = (skill(s, 'persuasion') + skill(s, 'oration') + skill(s, 'charisma') + skill(s, 'networking')) / 4;
  let share = 46 + (q - 5) * 3.5 + (st.partyLoyalty - 50) * 0.12 + st.recognition * 0.12 + (st.popularity - 50) * 0.08 + ((s.player.factionInfluence ?? 30) - 30) * 0.05;
  // the founder of a new party has the members who joined for them
  if (s.parties[key]?.custom && me.history.some((h) => /^Founded /.test(h.text))) share += 14;
  if (!rival) share += 18;
  else if (sitting) share -= 6 + (rival.quality - 5) * 2.5;
  else share -= (rival.quality - 5) * 2;
  return { share: clamp(share, 12, 90), rival, sitting, members };
}

/** Why the player cannot call a members' ballot now (or null if they can). */
export function membersBallotBlock(s: GameState): string | null {
  const me = player(s);
  if (me.party === 'IND' || !s.parties[me.party]) return 'Independents have no party to lead';
  if (isLeader(s)) return 'You are the leader';
  if (!outsideParliament(s, me.party)) return 'Your party has members in parliament: its leader is chosen in the party room';
  if (s.leadershipContest) return 'A leadership contest is already under way';
  const last = Number(s.flags.membersBallotWeek ?? -999);
  if (s.week - last < BALLOT_GAP) return `The members voted ${s.week - last} weeks ago: wait ${BALLOT_GAP - (s.week - last)} more`;
  return null;
}

/** A ballot of the whole membership for the leadership of a party with no one in parliament. */
export function membersBallot(s: GameState, rng: Rng): string {
  const block = membersBallotBlock(s);
  if (block) return block;
  const me = player(s);
  const key = leaderKey(me.party);
  const party = s.parties[key];
  const o = membersBallotOdds(s);
  const share = clamp(o.share + rng.normal(0, 4), 5, 95);
  const voted = Math.max(12, Math.round(o.members * (0.52 + rng.next() * 0.3)));
  const mine = Math.round((voted * share) / 100);
  const theirs = voted - mine;
  const won = mine > theirs;
  s.flags.membersBallotWeek = s.week;
  const rivalName = o.rival ? fullName(o.rival) : 'leaving the post vacant';
  const tally = `${mine.toLocaleString()} to ${theirs.toLocaleString()} (${share.toFixed(1)}%) of ${voted.toLocaleString()} members voting`;
  (s.leadershipHistory = s.leadershipHistory ?? []).push({
    id: newId(s, 'ldr'), party: key, date: s.date, kind: 'vacancy', reason: 'in a ballot of the party’s members', movedBy: me.id, previousId: o.sitting ? o.rival?.id : undefined,
    candidates: o.rival ? [me.id, o.rival.id] : [me.id],
    rounds: [{ stage: 'members', label: 'Ballot of the members', tallies: o.rival ? [{ id: me.id, votes: mine }, { id: o.rival.id, votes: theirs }] : [{ id: me.id, votes: mine }] }],
    winnerId: won ? me.id : o.rival?.id, outcome: won ? `${fullName(me)} elected by the members, ${tally}` : `${fullName(me)} defeated, ${tally}`,
  });
  if (won) {
    installLeader(s, key, me, 'in a ballot of the party’s members');
    s.player.pc += 5;
    s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty + 4, 0, 100);
    msg(s, {
      from: s.chiefOfStaffId, title: `You are leader of ${party.name}`, kind: 'info', popup: true,
      body: `The members have voted: ${tally}${o.rival ? `, against ${rivalName}` : ''}. You lead ${party.name} from outside parliament.\n\nAs leader you decide where the party stands. Under Actions → Leadership you can run candidates in every seat${JUR.nordic ? ', and three months before the local elections you will be asked how widely to contest them' : ''}.`,
    });
    return `The members elected you leader of ${party.name}: ${tally}.`;
  }
  s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty - 4, 0, 100);
  s.player.pc = Math.max(0, s.player.pc - 3);
  // with the post vacant, the candidate the members preferred takes it
  if (o.rival && !o.sitting) {
    installLeader(s, key, o.rival, 'in a ballot of the party’s members');
  } else if (o.rival) addHistory(o.rival, s.date, `Saw off a members’ ballot challenge from ${fullName(me)}`);
  news(s, { outlet: 'The National Ledger', headline: `${party.short} members ${o.rival ? `back ${fullName(o.rival)}` : `reject ${fullName(me)}`} in leadership ballot`, tone: 'neutral', about: [me.id] });
  log(s, { kind: 'leadership', text: `${fullName(me)} lost a ballot of ${party.name} members, ${tally}`, people: [me.id] });
  msg(s, {
    from: s.chiefOfStaffId, title: 'The members voted against you', kind: 'info', popup: true,
    body: `The ballot went ${tally}${o.rival ? `: ${rivalName} ${o.sitting ? 'stays' : 'becomes'} leader` : ''}. The members can be asked again in six months. Party standing, recognition and your speaking and persuasion skills decide a members’ ballot.`,
  });
  return `You lost the members’ ballot: ${tally}. You can stand again in six months.`;
}

// ---------------------------------------------------------------- three months out: the slate
const slateUnits = (s: GameState, party: string) => new Set(eligibleSeats(s, party).map((d) => d.electorate ?? d.id));
const slateHeld = (s: GameState, party: string) => new Set(eligibleSeats(s, party).filter((d) => s.seats[d.id].candidates[party]).map((d) => d.electorate ?? d.id));

/** Where the player's party stands now: constituencies (or seats) with a candidate, of all it could contest. */
export function slateStatus(s: GameState, party = player(s).party) {
  return { have: slateHeld(s, party).size, of: slateUnits(s, party).size };
}

/** Weekly: about three months before polling day, a leader whose party does not stand everywhere is asked. */
export function slateWeekly(s: GameState) {
  if (s.phase !== 'term' && s.phase !== 'campaign') return;
  if (!isLeader(s)) return;
  const me = player(s);
  const party = leaderKey(me.party);
  const p = s.parties[party];
  if (!p || party === 'IND') return;
  const days = Math.round((Date.parse(s.electionDate) - Date.parse(s.date)) / 86400000);
  if (days > 95 || days < 21) return;
  if (s.flags.slateAsked === s.electionDate) return;
  const st = slateStatus(s, party);
  if (st.have >= st.of) return;
  s.flags.slateAsked = s.electionDate;
  const unit = JUR.listPR ? 'constituency' : 'seat';
  const units = JUR.listPR ? 'constituencies' : 'seats';
  const missing = st.of - st.have;
  const cost = slateCost(s, party, missing);
  const org = s.partyOrg?.[party];
  msg(s, {
    from: s.chiefOfStaffId,
    title: `Three months out: where will ${p.short} stand?`,
    kind: 'challenge', eventId: 'slatePlan', popup: true,
    body: `Polling day is ${fmtDate(s.electionDate)}. ${p.name} has ${JUR.listPR ? 'a list' : 'a candidate'} in ${st.have} of ${st.of} ${units}. A party is only on the ballot paper where it has ${JUR.listPR ? 'a list' : 'a candidate'}: every ${unit} left empty is a ${unit} where nobody can vote for you.\n\nA full slate costs about ${money(cost)} (${money(slateCost(s, party, 1))} a ${unit}). Head office has ${money(org?.funds ?? 0)} and you can put in ${money(Math.max(0, s.player.money))} of your own.`,
    choices: [
      { id: 'all', label: `Stand in every ${unit}`, hint: `${missing} more ${missing === 1 ? unit : units}, as far as the money and the members stretch` },
      { id: 'best', label: 'Stand where we are strongest', hint: `About half of the ${units} still empty, chosen by where the party polls best` },
      { id: 'keep', label: 'Keep the slate as it is', hint: `${st.have} of ${st.of}; no cost` },
    ],
  });
}

export const GRASSROOTS_RESOLVERS: Record<string, (s: GameState, rng: Rng, choice: string, data: Record<string, unknown>) => string> = {
  slatePlan: (s, rng, choice) => {
    const party = leaderKey(player(s).party);
    if (choice === 'keep') return 'The slate stays as it is.';
    if (choice === 'all') return contestAllSeats(s, rng, false);
    const empty = eligibleSeats(s, party).filter((d) => !s.seats[d.id].candidates[party]);
    const units = [...new Set(empty.map((d) => d.electorate ?? d.id))];
    // the most promising are filled first, so offering every empty one and capping the count is enough
    return runCandidatesIn(s, rng, empty.map((d) => d.id), '', Math.max(1, Math.ceil(units.length / 2)));
  },
};

/** For the tests and the interface: every constituency (or seat) the party could contest. */
export const allUnits = (s: GameState, party: string) => [...slateUnits(s, party)];
export const unitOf = (id: string) => SEATS.find((d) => d.id === id)?.electorate ?? id;
