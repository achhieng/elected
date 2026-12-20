import { leadershipAlert } from './destab';
import { crisisNewLeader } from './crisis';
// Party leadership: spills, vacancies and leadership contests.
//
// Spill motions and ballots are decided by the members of the House in the party
// room, voter by voter, and every vote is recorded so the party-room screen can
// replay it. When the leader loses their seat, or a Labor spill motion carries, the
// leadership is declared vacant: candidates nominate and campaign for three weeks
// before the caucus ballot. Labor then sends the top two to a three-week ballot of
// party members, weighted 50/50 with the caucus vote.
import { caucusOf, partyRoomOf, replaceConvenor, resignSeat } from './party';
import { callByElection } from './byelection';
import { runSpill, spillProb } from './career';
import { addHistory, fullName, newId } from './people';
import { clamp, inGovernment, inParliament, isMP, log, msg, news, partyName, player, playerBloc, pressure, skill, practise, withRng, govLeadParty, oppLeadParty } from './helpers';
import { createLeadershipDebate } from './debate';
import { blocPolitics } from './mmp';
import type { GameState, LeadershipContest, LeadershipRecord, Person, PartyRoomVote } from './types';
import type { Rng } from './rng';

export const leaderKey = (party: string) => (party === 'LNP' ? 'LIB' : party);
const labourRules = (key: string) => key === 'ALP';

function partyTitle(s: GameState, key: string) {
  return s.parties[key]?.name ?? key;
}

/** Make someone leader, sorting out offices, the ministry and the leader history. */
export function installLeader(s: GameState, key: string, p: Person, how: string) {
  const old = s.people[s.leaders[key]];
  if (old?.id === p.id) {
    addHistory(p, s.date, `Confirmed as leader of the ${partyTitle(s, key)} ${how}`);
    return;
  }
  const hist = (s.leaderHistory[key] = s.leaderHistory[key] ?? []);
  const last = hist[hist.length - 1];
  if (last && !last.to) last.to = s.date;
  hist.push({ personId: p.id, from: s.date });
  s.leaders[key] = p.id;
  if (p.party === 'LNP' || (key === 'LIB' && s.leaders.LNP === old?.id)) s.leaders.LNP = p.id;
  // the old leader takes the new leader's frontbench job, if they are still in Parliament
  for (const l of [s.government.ministry, s.government.shadow]) {
    const slot = l.find((m) => m.personId === p.id);
    if (slot) slot.personId = old && isMP(s, old) ? old.id : '';
    if (slot && old && isMP(s, old)) old.portfolio = slot.role;
  }
  if (old) {
    old.office = undefined;
    if (!old.isPlayer) old.grievance = s.date;
    else s.player.role = old.portfolio ? 'frontbencher' : isMP(s) ? 'backbencher' : 'member';
  }
  p.portfolio = undefined;
  const govKey = s.government.bloc === 'labor' || s.government.bloc === 'coalition' ? govLeadParty(s) : '';
  if (key === govKey) {
    s.government.pmId = p.id;
    p.office = 'Prime Minister';
    s.national.pmApproval = 50;
    crisisNewLeader(s, p.id);
  } else if (s.government.oppParty ? key === s.government.oppParty : (key === 'ALP' || key === 'LIB') && !(blocPolitics() && s.government.party !== govKey && key !== oppLeadParty(s))) {
    s.government.oppLeaderId = p.id;
    p.office = 'Leader of the Opposition';
    s.national.oppApproval = 42;
  } else p.office = key === 'NAT' ? 'Leader of The Nationals' : `Leader of the ${partyTitle(s, key)}`;
  if (p.isPlayer) {
    s.player.role = 'leader';
    s.player.stats.recognition += 30;
  }
  trackOffices(s);
  addHistory(p, s.date, `Became leader of the ${partyTitle(s, key)} ${how}`);
  // a leader cannot also run a faction
  withRng(s, (rng) => replaceConvenor(s, rng, key, p));
  log(s, { kind: 'leadership', text: `${fullName(p)} became leader of the ${partyTitle(s, key)} ${how}`, people: [p.id, old?.id ?? ''] });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: p.office === 'Prime Minister' ? `${fullName(p)} becomes Prime Minister` : `${fullName(p)} elected ${partyName(s, key)} leader`, tone: 'neutral', about: [p.id] });
  // other parties' changes are big news for the player too (a coup has its own alert)
  const mine = player(s);
  const myKey = mine.party === 'LNP' ? 'LIB' : mine.party;
  if (!p.isPlayer && key !== myKey && how !== 'in a leadership coup' && (key === 'ALP' || key === 'LIB' || key === 'NAT' || key === 'GRN'))
    leadershipAlert(s, p.office === 'Prime Minister' ? `${fullName(p)} becomes Prime Minister` : `New ${partyName(s, key)} leader: ${fullName(p)}`, `${fullName(p)} has become leader of the ${partyTitle(s, key)} ${how}${old ? `, replacing ${fullName(old)}` : ''}.`, [p.id]);
}

function leaderApproval(s: GameState, key: string) {
  return inGovernment(s, key) ? s.national.pmApproval : key === oppLeadParty(s) ? s.national.oppApproval : 45;
}

function playerQuality(s: GameState) {
  return (skill(s, 'persuasion') + skill(s, 'debate') + skill(s, 'charisma') + skill(s, 'networking')) / 4;
}

function factionFit(a: Person, b: Person) {
  if (!a.faction || !b.faction) return 0;
  if (a.faction === b.faction) return 0.9;
  if (a.faction === 'unaligned' || b.faction === 'unaligned') return 0.1;
  return -0.25;
}

/** Deterministic standard-normal draw from a string, so a voter's hidden lean is stable across a contest. */
export function seededNormal(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  const u1 = (((h >>> 0) % 99991) + 1) / 99993;
  h = Math.imul(h ^ 0x9e3779b9, 16777619);
  const u2 = (((h >>> 0) % 99991) + 1) / 99993;
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
const seededUnit = (key: string) => (Math.atan(seededNormal(key)) / Math.PI + 0.5);

export interface BallotCtx {
  /** stable seed for this ballot or contest */
  seed: string;
  incumbentId?: string;
  approval: number;
  contest?: LeadershipContest;
  /** voters who backed the spill motion lean to the challenger */
  yes?: Set<string>;
  challengerId?: string;
  playerChoice?: string;
}

/** Personal ties between two colleagues (AI to AI): a stable random friendship plus state delegation. */
function personalTie(s: GameState, v: Person, c: Person) {
  const key = v.id < c.id ? v.id + c.id : c.id + v.id;
  const sameState = v.seatId && c.seatId && v.seatId !== c.seatId && SEAT_STATE(v.seatId) === SEAT_STATE(c.seatId) ? 0.25 : 0;
  return seededNormal('tie' + key) * 0.45 + sameState;
}
import { SEAT_BY_ID } from './model';
const SEAT_STATE = (id: string) => SEAT_BY_ID[id]?.state;

/** What a voter thinks of a candidate before the hidden on-the-day noise. */
export function baseUtility(s: GameState, voter: Person, cand: Person, ctx: BallotCtx) {
  let u = (cand.isPlayer ? playerQuality(s) : cand.quality) * 0.15 + factionFit(voter, cand);
  if (cand.isPlayer) {
    u += voter.warmth / (cand.id === ctx.incumbentId ? 90 : 45) + (ctx.contest?.effort.caucus ?? 0) * 0.12 + (ctx.contest?.pledges?.[voter.id] ?? 0) + (s.player.stats.partyLoyalty - 50) / 200;
  } else if (!voter.isPlayer) u += personalTie(s, voter, cand);
  // a candidate the player has endorsed benefits from the player's relationships and campaigning
  if (!cand.isPlayer && ctx.contest?.championId === cand.id && !voter.isPlayer) {
    u += voter.warmth / 90 + (ctx.contest.effort.caucus ?? 0) * 0.1 + (ctx.contest.pledges?.[voter.id] ?? 0) + (isLeaderId(s, s.player.personId) ? 0.2 : 0);
  }
  if (cand.id === ctx.incumbentId) u += (ctx.approval - 40) / 20;
  if (ctx.yes && cand.id === ctx.challengerId) u += ctx.yes.has(voter.id) ? 1.4 : -0.7;
  return u;
}

const BIND = (key: string) => (key === 'ALP' ? 0.8 : key === 'GRN' ? 0.6 : 0.45);

/** Each faction settles on a candidate: one of its own if it has one, otherwise whoever its members prefer. */
export function factionPicks(s: GameState, room: Person[], cands: Person[], ctx: BallotCtx) {
  const picks: Record<string, string> = {};
  const factions = [...new Set(room.map((p) => p.faction).filter((f) => f && f !== 'unaligned'))];
  const tickets = ctx.contest?.tickets ?? {};
  for (const f of factions) {
    const members = room.filter((p) => p.faction === f);
    const own = cands.filter((c) => c.faction === f);
    // a faction with a running mate on someone's ticket backs that ticket
    const viaDeputy = cands.filter((c) => tickets[c.id] && s.people[tickets[c.id]]?.faction === f);
    const pool = own.length ? own : viaDeputy.length ? viaDeputy : cands;
    const score = (c: Person) => members.reduce((a, v) => a + (v.id === c.id ? 0 : baseUtility(s, v, c, ctx)), 0) + (c.isPlayer ? ((s.player.factionInfluence ?? 10) - 15) * 0.15 : 0);
    picks[f] = [...pool].sort((a, b) => score(b) - score(a))[0].id;
  }
  return picks;
}

/** A voter's full preference order. Faction members are bound to the faction's pick unless a personal tie is strong enough to break ranks. */
export function preferenceOrder(s: GameState, v: Person, cands: Person[], ctx: BallotCtx, picks: Record<string, string>, key: string, hidden = true) {
  if (cands.some((c) => c.id === v.id)) return [v.id, ...cands.filter((c) => c.id !== v.id).map((c) => c.id)];
  const ticketOf = Object.entries(ctx.contest?.tickets ?? {}).find(([, d]) => d === v.id)?.[0];
  if (ticketOf && cands.some((c) => c.id === ticketOf)) return [ticketOf, ...cands.filter((c) => c.id !== ticketOf).map((c) => c.id)];
  if (v.isPlayer) {
    const pick = ctx.playerChoice && cands.some((c) => c.id === ctx.playerChoice) ? ctx.playerChoice : [...cands].sort((a, b) => b.warmth - a.warmth)[0].id;
    return [pick, ...cands.filter((c) => c.id !== pick).map((c) => c.id)];
  }
  const us = cands.map((c) => ({ id: c.id, u: baseUtility(s, v, c, ctx) + (hidden ? seededNormal(ctx.seed + v.id + c.id) * 0.4 : 0) }));
  const pick = v.faction ? picks[v.faction] : undefined;
  const bound = pick && (!hidden || seededUnit(ctx.seed + v.id + 'bind') < BIND(key));
  if (bound) {
    const pu = us.find((x) => x.id === pick)!.u;
    // only a strong personal pull breaks faction discipline
    for (const x of us) if (x.id === pick) x.u = pu + 1.6;
  }
  return us.sort((a, b) => b.u - a.u).map((x) => x.id);
}

/** Exhaustive ballot: lowest candidate drops out each round until someone has a majority. */
function exhaustive(s: GameState, _rng: Rng, room: Person[], cands: Person[], ctx: BallotCtx, stopAtTwo = false, key = '') {
  const picks = factionPicks(s, room, cands, ctx);
  const prefs = new Map<string, string[]>();
  for (const v of room) prefs.set(v.id, preferenceOrder(s, v, cands, ctx, picks, key));
  const rounds: PartyRoomVote['rounds'] = [];
  let left = cands.map((c) => c.id);
  for (let r = 1; r <= cands.length + 1; r++) {
    const tallies = left.map((id) => ({ id, voters: [] as string[] }));
    for (const v of room) {
      const top = prefs.get(v.id)!.find((x) => left.includes(x))!;
      tallies.find((t) => t.id === top)!.voters.push(v.id);
    }
    tallies.sort((a, b) => b.voters.length - a.voters.length);
    const round: PartyRoomVote['rounds'][number] = { label: left.length === cands.length ? 'First Ballot' : `Ballot ${r}`, tallies };
    rounds.push(round);
    const majority = tallies[0].voters.length * 2 > room.length;
    if (left.length <= 2 || (!stopAtTwo && majority)) break;
    const out = tallies[tallies.length - 1].id;
    round.eliminated = out;
    left = left.filter((x) => x !== out);
  }
  const final = rounds[rounds.length - 1].tallies;
  return { rounds, winner: final[0].id, final };
}

function showRoom(s: GameState, r: Omit<PartyRoomVote, 'id'>) {
  s.partyRoom = { id: newId(s, 'pr'), ...r };
}

// ---------------------------------------------------------------- player challenges
export function playerSpill(s: GameState, rng: Rng): string {
  const me = player(s);
  const key = leaderKey(me.party);
  const leader = s.people[s.leaders[key]];
  if (!leader) return 'There is no leader to challenge.';
  if (s.leadershipContest) return 'A leadership contest is already under way.';
  const room = partyRoomOf(s, me.party);
  const approval = leaderApproval(s, key);
  const yes: string[] = [me.id];
  const no: string[] = [];
  const seed = newId(s, 'sp');
  for (const p of room) {
    if (p.isPlayer) continue;
    if (p.id === leader.id) no.push(p.id);
    else {
      const free = rng.chance(spillProb(s, p, approval));
      const bound = motionBinding(s, p, leader, me, seed, key);
      (bound === 'yes' || (bound === undefined && free) ? yes : no).push(p.id);
    }
  }
  s.flags.spillInvited = false;
  const need = Math.floor(room.length / 2) + 1;
  const passed = yes.length >= need;
  const motion = { label: `That the leadership of the ${partyTitle(s, key)} be declared vacant`, yes, no, passed, need };
  const title = `${partyName(s, key)} Party Room`;
  const rec = newRecord(s, key, 'spill', `${fullName(me)} moved a spill motion against ${fullName(leader)}`, [leader.id, me.id], me.id);
  rec.motion = { yes: yes.length, no: no.length, passed };
  if (!passed) {
    closeRecord(s, rec, leader.id, `The spill motion was defeated ${no.length}–${yes.length}`);
    showRoom(s, { title, party: key, subtitle: `Spill Motion Moved By ${fullName(me)}`, room: room.map((p) => p.id), motion, rounds: [], outcome: `The spill motion was defeated ${no.length} votes to ${yes.length}. ${fullName(leader)} remains leader.` });
    failedChallenge(s, `${yes.length}–${no.length}`);
    return `The spill motion failed, ${yes.length} votes to ${no.length}.`;
  }
  if (leader.id === s.government.pmId) return pmSpilled(s, rng, key, leader, me, yes, no, rec, room, motion, title, `Spill Motion Moved By ${fullName(me)}`);
  if (labourRules(key)) {
    const c = beginContest(s, key, `after a spill motion carried ${yes.length}–${no.length}`, [me.id, leader.id], leader.id, { motionYes: yes, challengerId: me.id, recordId: rec.id });
    showRoom(s, { title, party: key, subtitle: `Spill Motion Moved By ${fullName(me)}`, room: room.map((p) => p.id), motion, rounds: [], outcome: `The motion carried ${yes.length} votes to ${no.length}. The leadership is vacant: ${fullName(me)} and ${fullName(leader)} now campaign for three weeks before the caucus votes, then three weeks for the members' ballot.` });
    news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Labor leadership spilled: ${fullName(me)} takes on ${fullName(leader)}`, tone: 'neutral', about: [me.id, leader.id] });
    return `The motion carried. A ${c.labor ? 'six' : 'three'}-week leadership contest has begun.`;
  }
  const b = exhaustive(s, rng, room, [me, leader], { seed, incumbentId: leader.id, approval, yes: new Set(yes), challengerId: me.id }, false, key);
  const won = b.winner === me.id;
  const score = `${b.final[0].voters.length}–${b.final[1]?.voters.length ?? 0}`;
  addRounds(rec, 'Party room', b.rounds);
  rec.support = supportOf(b.final);
  closeRecord(s, rec, b.winner, won ? `${fullName(me)} defeated ${fullName(leader)} ${score}` : `${fullName(leader)} retained the leadership ${score}`);
  showRoom(s, {
    title,
    party: key,
    subtitle: `Spill Motion Moved By ${fullName(me)}`,
    room: room.map((p) => p.id),
    motion,
    rounds: b.rounds,
    outcome: won ? `${fullName(me)} defeated ${fullName(leader)} ${score} and is the new leader.` : `${fullName(leader)} survived, winning the ballot ${score}.`,
  });
  if (won) {
    playerWon(s, key, leader, `in a party-room spill (${score})`);
    return `You won the ballot ${score}. You are now ${me.office}.`;
  }
  failedChallenge(s, score);
  return `The spill carried but you lost the ballot ${score}.`;
}

function playerWon(s: GameState, key: string, old: Person | undefined, how: string) {
  const me = player(s);
  installLeader(s, key, me, how);
  const org = s.partyOrg?.[key] ?? s.partyOrg?.[me.party];
  if (org) org.stability = Math.max(20, (org.stability ?? 72) - 12);
  if (old && !old.isPlayer) old.warmth = -50;
  s.player.stats.partyLoyalty -= 10;
  msg(s, {
    from: s.chiefOfStaffId,
    title: 'Rebuilding after the contest',
    body: `The contest has left the party bruised: unity is ${Math.round(org?.stability ?? 60)}.${old ? ` ${fullName(old)} and their backers are sore.` : ''}\nYour options are under the Party tab, in "Leading The Party: Unity": address the party room, bring a rival into the tent, broker a factional peace deal, crack down on leakers or hold a retreat. Higher unity lifts your vote and protects you from a challenge.`,
    kind: 'info',
    popup: true,
  });
}

function failedChallenge(s: GameState, score: string) {
  const me = player(s);
  s.player.stats.partyLoyalty -= 20;
  s.player.pc = Math.max(0, s.player.pc - 5);
  if (me.portfolio) {
    for (const l of [s.government.ministry, s.government.shadow]) {
      const slot = l.find((m) => m.personId === me.id);
      if (slot) slot.personId = '';
    }
    me.portfolio = undefined;
    me.office = undefined;
    s.player.role = 'backbencher';
  }
  addHistory(me, s.date, `Unsuccessfully challenged for the party leadership (${score})`);
  news(s, { outlet: 'The Daily Bulletin', headline: `Failed coup: ${fullName(me)} humiliated in spill`, tone: 'bad', about: [me.id] });
}

// ---------------------------------------------------------------- AI challenges in the player's party
/** An AI challenger moves a spill in the player's party. If the player is a backbencher they are asked how they will vote first. */
export function aiChallengeInMyParty(s: GameState, rng: Rng, key: string, challenger: Person) {
  const me = player(s);
  const leader = s.people[s.leaders[key]];
  if (!leader || s.leadershipContest) return;
  if (leader.isPlayer) {
    // a hopeless challenger can be talked out of it
    const room = partyRoomOf(s, key);
    const ctx: BallotCtx = { seed: 'est' + s.week, approval: leaderApproval(s, key), incumbentId: leader.id };
    const picks = factionPicks(s, room, [leader, challenger], ctx);
    const theirs = room.filter((v) => preferenceOrder(s, v, [leader, challenger], ctx, picks, key, false)[0] === challenger.id).length;
    if (theirs / room.length < 0.2) {
      msg(s, {
        from: s.chiefOfStaffId,
        title: `${fullName(challenger)} is threatening a spill`,
        body: `${fullName(challenger)} is ringing around for a spill, but our count gives them only about ${theirs} of ${room.length} votes (${Math.round((theirs / room.length) * 100)}%). We could ask them to withdraw before it reaches the party room.`,
        kind: 'challenge',
        eventId: 'withdrawSpill',
        data: { key, challengerId: challenger.id },
        choices: [
          { id: 'cabinet', label: `Offer ${fullName(challenger)} a cabinet spot to stand down`, hint: '3 PC; likely to work' },
          { id: 'concession', label: 'Offer their faction a policy concession', hint: '5 PC' },
          { id: 'fight', label: 'Call their bluff and let the party room vote', hint: 'A big win would end the speculation' },
        ],
        popup: true,
      });
      return;
    }
    withSpill(s, key, challenger, undefined, rng);
    return;
  }
  msg(s, {
    from: challenger.id,
    title: `Spill motion: ${fullName(challenger)} moves against ${fullName(leader)}`,
    body: `${fullName(challenger)} has called a party-room meeting to spill the leadership. Every member's vote will be known by the end of the day. How will you vote on the motion?`,
    kind: 'challenge',
    eventId: 'spillVote',
    data: { key, challengerId: challenger.id },
    choices: [
      { id: 'no', label: `Vote no: stand by ${fullName(leader)}`, hint: 'The leader will remember your loyalty' },
      { id: 'yes', label: `Vote yes: back ${fullName(challenger)}`, hint: 'If they win, you are on the winning side' },
    ],
    popup: true,
  });
  void me;
}

/**
 * How a member leans in a spill against the leader (above zero: for the challenger), before the
 * day's noise: the polls, a divided room, faction ties, the plot, and loyalty earned by a player leader.
 */
export function spillLean(s: GameState, key: string, p: Person, challenger: Person) {
  const leader = s.people[s.leaders[key]];
  const approval = leaderApproval(s, key);
  const unity = s.partyOrg?.[key]?.stability ?? 72;
  // the plot and the polls: heat, a party polling below its election result
  const plot = s.plots?.[key];
  const lastE = [...s.elections].reverse().find((e) => e.kind === 'federal');
  const bloc = (key === 'LIB' ? 'COAL' : key) as keyof typeof s.national.primary;
  const drop = lastE ? (((lastE.primary as Record<string, number>)[bloc] ?? 0) - (s.national.primary[bloc] ?? 0)) : 0;
  const plotPush = (plot ? Math.max(0, plot.heat - 40) / 70 + (plot.stage >= 3 ? 0.25 : 0) + (plot.secondStrike ? 0.3 : 0) : 0) + Math.max(0, drop - 1) / 6;
  // a leader's personal loyalty counts, but not for everything: a player leader with bad polls,
  // a divided room and an active plot can be rolled like anyone else
  const loyalToPlayer = leader?.isPlayer ? Math.max(0, p.warmth) / 120 + (s.player.stats.partyLoyalty - 50) / 250 + skill(s, 'persuasion') * 0.025 : 0;
  let x = -0.35 + (40 - approval) / 18 + (72 - unity) / 40 + factionFit(p, challenger) * 0.8 - loyalToPlayer + plotPush;
  // the numbers the leader has worked: a colleague brought into line, or one in the plotting camp
  if ((plot?.cowed?.[p.id] ?? '') > s.date) x -= 0.6;
  if (plot?.plotters?.includes(p.id)) x += 0.35;
  if ((plot?.squared?.[p.id] ?? '') > s.date) x -= 0.35;
  return x;
}

/** The player, as leader, declares their own leadership vacant to flush out the plotters. */
export function callOwnSpill(s: GameState, rng: Rng, key: string) {
  const me = player(s);
  if (s.leaders[key] !== me.id) return 'Only the leader can do that.';
  const plot = s.plots?.[key];
  const room = partyRoomOf(s, key).filter((p) => !p.isPlayer && isMP(s, p));
  const ch = (plot?.plotterId ? s.people[plot.plotterId] : undefined) ?? room.sort((a, b) => b.ambition + b.quality - (a.ambition + a.quality))[0];
  if (!ch) return 'There is nobody to stand against you.';
  withSpill(s, key, ch, undefined, rng);
  if (s.leaders[key] === me.id) {
    if (plot) {
      plot.heat *= 0.3;
      plot.stage = 0;
      plot.since = s.date;
      plot.secondStrike = false;
      plot.plotters = [];
    }
    const org = s.partyOrg?.[key];
    if (org) org.stability = clamp((org.stability ?? 72) + 8, 0, 100);
    s.flags.spillMomentum = 0;
    news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(me)} calls the plotters' bluff and wins`, tone: 'good', about: [me.id] });
    return `You survived. The plotters have been told to put up or shut up, and the room has gone quiet.`;
  }
  return `The gamble failed. ${fullName(s.people[s.leaders[key]])} leads the party now.`;
}

function withSpill(s: GameState, key: string, challenger: Person, playerVote: 'yes' | 'no' | undefined, rng: Rng) {
  {
    const me = player(s);
    const leader = s.people[s.leaders[key]];
    const room = partyRoomOf(s, key);
    const approval = leaderApproval(s, key);
    const seed = newId(s, 'sp');
    const yes: string[] = [challenger.id];
    const no: string[] = [leader.id];
    for (const p of room) {
      if (p.id === challenger.id || p.id === leader.id) continue;
      if (p.isPlayer) {
        (playerVote === 'yes' ? yes : no).push(p.id);
        continue;
      }
      const x = spillLean(s, key, p, challenger) + rng.normal(0, 0.55);
      const bound = motionBinding(s, p, leader, challenger, seed, key);
      (bound === 'yes' || (bound === undefined && x > 0) ? yes : no).push(p.id);
    }
    const need = Math.floor(room.length / 2) + 1;
    const passed = yes.length >= need;
    const motion = { label: `That the leadership of the ${partyTitle(s, key)} be declared vacant`, yes, no, passed, need };
    const title = `${partyName(s, key)} Party Room`;
    const subtitle = `Spill Motion Moved By ${fullName(challenger)}`;
    const rec = newRecord(s, key, 'spill', `${fullName(challenger)} moved a spill motion against ${fullName(leader)}`, [leader.id, challenger.id], challenger.id);
    rec.motion = { yes: yes.length, no: no.length, passed };
    if (!passed) {
      closeRecord(s, rec, leader.id, `The spill motion was defeated ${no.length}–${yes.length}`);
      showRoom(s, { title, party: key, subtitle, room: room.map((p) => p.id), motion, rounds: [], outcome: `The spill motion was defeated ${no.length} votes to ${yes.length}. ${fullName(leader)} remains leader.` });
      pressure(s, playerBloc(s), -0.15, 'Leadership changes');
      if (playerVote === 'no') leader.warmth = clamp(leader.warmth + 12, -100, 100);
      if (playerVote === 'yes') leader.warmth = clamp(leader.warmth - 20, -100, 100);
      return;
    }
    if (leader.id === s.government.pmId) {
      pmSpilled(s, rng, key, leader, challenger, yes, no, rec, room, motion, title, subtitle);
      return;
    }
    if (labourRules(key)) {
      beginContest(s, key, `after a spill motion carried ${yes.length}–${no.length}`, [leader.id, challenger.id], leader.id, { motionYes: yes, challengerId: challenger.id, recordId: rec.id });
      showRoom(s, { title, party: key, subtitle, room: room.map((p) => p.id), motion, rounds: [], outcome: `The motion carried ${yes.length} votes to ${no.length}. ${fullName(leader)} and ${fullName(challenger)} now face a three-week caucus campaign, then a three-week members' ballot.` });
      return;
    }
    const b = exhaustive(s, rng, room, [leader, challenger], { seed, incumbentId: leader.id, approval, yes: new Set(yes), challengerId: challenger.id, playerChoice: playerVote === 'yes' ? challenger.id : leader.id }, false, key);
    const score = `${b.final[0].voters.length}–${b.final[1]?.voters.length ?? 0}`;
    const winner = s.people[b.winner];
    addRounds(rec, 'Party room', b.rounds);
    rec.support = supportOf(b.final);
    closeRecord(s, rec, winner.id, winner.id === leader.id ? `${fullName(leader)} retained the leadership ${score}` : `${fullName(challenger)} defeated ${fullName(leader)} ${score}`);
    showRoom(s, { title, party: key, subtitle, room: room.map((p) => p.id), motion, rounds: b.rounds, outcome: winner.id === leader.id ? `${fullName(leader)} survived the ballot ${score}.` : `${fullName(challenger)} defeated ${fullName(leader)} ${score} and is the new leader.` });
    if (winner.id !== leader.id) {
      installLeader(s, key, winner, `in a party-room spill (${score})`);
      if (playerVote === 'yes') winner.warmth = clamp(winner.warmth + 15, -100, 100);
      if (playerVote === 'no') winner.warmth = clamp(winner.warmth - 10, -100, 100);
      if (leader.isPlayer) addHistory(me, s.date, `Lost the leadership to ${fullName(winner)} (${score})`);
    } else {
      pressure(s, playerBloc(s), -0.2, 'Leadership changes');
      if (playerVote === 'no' && !leader.isPlayer) leader.warmth = clamp(leader.warmth + 12, -100, 100);
    }
  }
}

// ---------------------------------------------------------------- vacancies and contests
/** Pick likely nominees from the caucus (not the player). */
function aiNominees(s: GameState, rng: Rng, key: string, exclude: string[] = []) {
  const pool = caucusOf(s, key)
    .filter((p) => !p.isPlayer && !p.retiringAtElection && !exclude.includes(p.id))
    .sort((a, b) => b.ambition * 0.6 + b.quality + rng.normal(0, 1) - (a.ambition * 0.6 + a.quality));
  const out = pool.slice(0, 1);
  if (pool[1] && rng.chance(0.7)) out.push(pool[1]);
  if (pool[2] && rng.chance(0.3)) out.push(pool[2]);
  return out;
}

function beginContest(s: GameState, key: string, reason: string, candidates: string[], actingId?: string, extra: Partial<LeadershipContest> = {}, silent = false): LeadershipContest {
  const c: LeadershipContest = { id: newId(s, 'lc'), party: key, reason, stage: 'caucus', stageEnds: s.week + 3, candidates, effort: { caucus: 0, members: 0 }, debated: {}, actingId, labor: labourRules(key), pledges: {}, called: {}, memberPolls: [], endorsements: [], tickets: {}, ...extra };
  s.leadershipContest = c;
  const me = player(s);
  aiRunningMates(s, c);
  const rec = recordOf(s, c.recordId);
  if (rec && actingId) rec.interimId = actingId;
  if (rec) rec.candidates = [...c.candidates];
  if (c.candidates.includes(me.id) && !c.tickets?.[me.id] && (c.labor || !silent)) askRunningMate(s, c);
  if (silent) return c;
  msg(s, {
    from: s.chiefOfStaffId,
    title: `${partyName(s, key)} leadership contest`,
    body: `The ${partyTitle(s, key)} leadership is vacant ${reason}. Candidates: ${candidates.map((id) => fullName(s.people[id])).join(', ')}.\nThe caucus votes in three weeks${c.labor ? '; the top two then go to a three-week ballot of party members, counted 50/50 with the caucus vote' : ''}.${candidates.includes(me.id) ? '\nWork the phones with colleagues (Party tab) and prepare for the leadership debate.' : ''}`,
    kind: 'info',
    popup: true,
  });
  return c;
}

/** The leader is gone (lost their seat, quit). Start a contest in the player's party, or settle it at once. */
export function leadershipVacancy(s: GameState, rng: Rng, key: string, reason: string, actingId?: string) {
  const me = player(s);
  const room = caucusOf(s, key);
  if (room.length === 1 && room[0].isPlayer) {
    const r0 = newRecord(s, key, 'vacancy', reason, [me.id]);
    r0.unopposed = true;
    closeRecord(s, r0, me.id, `${fullName(me)} became leader as the party's only member of the House`);
    installLeader(s, key, me, `as the party's only member of the House`);
    msg(s, { from: s.chiefOfStaffId, title: `You lead the ${partyName(s, key)}`, body: `As the ${partyTitle(s, key)}'s only member of the House of Representatives, you are now its leader.`, kind: 'info', popup: true });
    return;
  }
  const nominees = aiNominees(s, rng, key, actingId ? [actingId] : []);
  const c: LeadershipContest = { id: newId(s, 'lc'), party: key, reason, stage: 'nominations', stageEnds: s.week + 1, candidates: nominees.map((p) => p.id), effort: { caucus: 0, members: 0 }, debated: {}, actingId, labor: labourRules(key) };
  c.recordId = newRecord(s, key, 'vacancy', reason, c.candidates).id;
  s.leadershipContest = c;
  if (isMP(s) && room.some((p) => p.isPlayer)) {
    const m = msg(s, {
      from: s.chiefOfStaffId,
      title: `Nominations open: ${partyName(s, key)} leadership`,
      body: `The leadership is vacant ${reason}.${actingId ? ` ${fullName(s.people[actingId])} is acting leader.` : ''} ${nominees.length ? `${nominees.map(fullName).join(' and ')} ${nominees.length > 1 ? 'have' : 'has'} nominated.` : 'Nobody has nominated yet.'}\nIf it is contested, the caucus votes after a three-week campaign${c.labor ? ', and the top two then face a three-week ballot of party members' : ''}. Will you run?`,
      kind: 'challenge',
      eventId: 'leadNominate',
      choices: [
        { id: 'run', label: 'Nominate for the leadership', hint: 'You will choose a running mate for deputy' },
        ...nominees.slice(0, 2).map((p) => ({ id: `back:${p.id}`, label: `Back ${fullName(p)}`, hint: 'Earns their goodwill' })),
        ...unityOptions(s, key, nominees),
        { id: 'out', label: 'Stay out of it' },
      ],
      popup: true,
    });
    c.msgId = m.id;
  } else closeNominations(s, rng);
}

export function closeNominations(s: GameState, rng: Rng) {
  const c = s.leadershipContest;
  if (!c || c.stage !== 'nominations') return;
  if (!c.candidates.length) c.candidates = aiNominees(s, rng, c.party).slice(0, 1).map((p) => p.id);
  if (!c.candidates.length) {
    s.leadershipContest = undefined;
    return;
  }
  const rec = recordOf(s, c.recordId);
  if (rec) rec.candidates = [...c.candidates];
  if (c.candidates.length === 1) {
    const w = s.people[c.candidates[0]];
    if (rec) rec.unopposed = true;
    closeRecord(s, rec, w.id, `${fullName(w)} was elected unopposed`);
    installLeader(s, c.party, w, 'unopposed');
    const dep = s.people[c.tickets?.[w.id] ?? ''];
    if (dep && isMP(s, dep)) {
      installDeputy(s, c.party, dep);
      if (rec) {
        rec.deputyId = dep.id;
        rec.tickets = { ...(c.tickets ?? {}) };
      }
    }
    msg(s, { from: s.chiefOfStaffId, title: `${fullName(w)} elected unopposed`, body: `Nominations closed with one candidate. ${fullName(w)} is the new leader of the ${partyTitle(s, c.party)}.`, kind: 'info', popup: true });
    s.leadershipContest = undefined;
    return;
  }
  s.leadershipContest = undefined;
  beginContest(s, c.party, c.reason, c.candidates, c.actingId, { recordId: c.recordId, tickets: c.tickets ?? {} });
}

export function leadershipTick(s: GameState, rng: Rng) {
  if (s.phase !== 'term' && s.phase !== 'campaign') return;
  const me = player(s);
  // a leader who has no seat gives way to the party's only member of the House
  const key = leaderKey(me.party);
  if (me.party !== 'IND' && isMP(s) && !s.leadershipContest) {
    const leader = s.people[s.leaders[key]];
    const room = caucusOf(s, key);
    if ((!leader || !isMP(s, leader)) && room.length === 1 && room[0].isPlayer) leadershipVacancy(s, rng, key, 'as the party has no other member of the House');
  }
  const c = s.leadershipContest;
  if (!c) return;
  if (c.stage === 'nominations') {
    if (s.week > c.stageEnds) {
      const m = s.inbox.find((x) => x.id === c.msgId);
      if (m && !m.resolved) {
        m.resolved = 'out';
        m.read = true;
      }
      closeNominations(s, rng);
    }
    return;
  }
  if (c.stage === 'caucus' && s.week >= c.stageEnds - 2) maybeOfferWithdrawal(s, c);
  const mine = c.candidates.includes(me.id);
  if (c.stage === 'caucus' && !mine) caucusApproach(s, c);
  if (mine && !s.debate && !c.debated?.[c.stage] && s.week >= c.stageEnds - 2) {
    const rival = c.candidates.filter((x) => x !== me.id).map((x) => s.people[x]).sort((a, b) => b.quality - a.quality)[0];
    if (rival) {
      createLeadershipDebate(s, rng, c, rival);
      (c.debated = c.debated ?? {})[c.stage] = true;
    }
  }
  if (c.stage === 'members' && !isMP(s) && me.party === 'ALP' && !c.myVote && !s.inbox.some((m) => m.eventId === 'memberVote' && m.data?.contest === c.id)) {
    msg(s, {
      from: 'Australian Labor Party',
      title: 'Your ballot: Labor leadership',
      body: 'As a party member you have a vote in the leadership ballot. Who do you support?',
      kind: 'challenge',
      eventId: 'memberVote',
      data: { contest: c.id },
      choices: c.candidates.map((id) => ({ id, label: fullName(s.people[id]) })),
      popup: true,
    });
  }
  if (s.week < c.stageEnds) return;
  if (c.stage === 'caucus') caucusBallot(s, rng, c);
  else membersBallot(s, rng, c);
}

function caucusBallot(s: GameState, rng: Rng, c: LeadershipContest) {
  const room = partyRoomOf(s, c.party);
  const cands = c.candidates.map((id) => s.people[id]).filter((p) => p && p.alive && !p.retired);
  const ctx = contestCtx(s, c);
  const title = `${partyName(s, c.party)} Caucus Ballot`;
  if (c.labor) {
    const b = exhaustive(s, rng, room, cands, ctx, true, c.party);
    const final = b.final.slice(0, 2);
    const tot = final.reduce((a, t) => a + t.voters.length, 0) || 1;
    c.caucusShare = Object.fromEntries(final.map((t) => [t.id, (t.voters.length / tot) * 100]));
    addRounds(recordOf(s, c.recordId), 'Caucus', b.rounds);
    const recL = recordOf(s, c.recordId);
    if (recL) recL.support = supportOf(final);
    c.candidates = final.map((t) => t.id);
    c.stage = 'members';
    c.stageEnds = s.week + 3;
    showRoom(s, { title, party: c.party, subtitle: 'Leadership Ballot Of The Parliamentary Party', room: room.map((p) => p.id), rounds: b.rounds, outcome: `${final.map((t) => `${fullName(s.people[t.id])} (${t.voters.length})`).join(' and ')} go to the ballot of party members. Members vote over the next three weeks; caucus and members count 50/50.` });
    return;
  }
  const b = exhaustive(s, rng, room, cands, ctx, false, c.party);
  const winner = s.people[b.winner];
  const score = b.final.map((t) => t.voters.length).join('–');
  addRounds(recordOf(s, c.recordId), 'Party room', b.rounds);
  closeRecord(s, recordOf(s, c.recordId), winner.id, `${fullName(winner)} was elected leader ${score}`);
  showRoom(s, { title, party: c.party, subtitle: 'Leadership Ballot Of The Parliamentary Party', room: room.map((p) => p.id), rounds: b.rounds, outcome: `${fullName(winner)} is elected leader of the ${partyTitle(s, c.party)} (${score}).` });
  const recC = recordOf(s, c.recordId);
  if (recC) recC.support = supportOf(b.final);
  finishContest(s, c, winner, `in a party-room ballot (${score})`, rng);
}

function membersBallot(s: GameState, rng: Rng, c: LeadershipContest) {
  const me = player(s);
  const est = memberEstimate(s, c);
  const [a, b] = c.candidates.map((id) => s.people[id]);
  // the real result differs from the estimate by a stable, hidden polling error
  let ma = clamp(est[a.id] + seededNormal(c.id + 'members') * 4, 8, 92);
  if (c.myVote) ma += c.myVote === a.id ? 0.01 : -0.01;
  const rows = [
    { id: a.id, caucus: c.caucusShare?.[a.id] ?? 50, members: ma, total: 0 },
    { id: b.id, caucus: c.caucusShare?.[b.id] ?? 50, members: 100 - ma, total: 0 },
  ];
  for (const r of rows) r.total = r.caucus * 0.5 + r.members * 0.5;
  rows.sort((x, y) => y.total - x.total);
  const winner = s.people[rows[0].id];
  const room = partyRoomOf(s, c.party);
  const rec = recordOf(s, c.recordId);
  if (rec) {
    rec.members = rows.map((r) => ({ ...r }));
    const enrolled = s.partyOrg?.[c.party]?.members ?? 50000;
    const turnout = 0.55 + seededUnit(c.id + 'turnout') * 0.2;
    rec.memberVotes = Object.fromEntries(rows.map((r) => [r.id, Math.round((enrolled * turnout * r.members) / 100)]));
  }
  closeRecord(s, rec, winner.id, `${fullName(winner)} won with ${rows[0].total.toFixed(1)}% of the combined vote`);
  showRoom(s, {
    title: `${partyName(s, c.party)} Leadership Ballot: Result`,
    party: c.party,
    subtitle: 'Caucus And Party Members, Counted 50/50',
    room: room.map((p) => p.id),
    rounds: [],
    members: { label: 'Final result', rows },
    outcome: `${fullName(winner)} wins with ${rows[0].total.toFixed(1)}% (caucus ${rows[0].caucus.toFixed(1)}%, members ${rows[0].members.toFixed(1)}%).`,
  });
  finishContest(s, c, winner, `in a ballot of caucus and party members (${rows[0].total.toFixed(1)}%)`, rng);
  void me;
}

function finishContest(s: GameState, c: LeadershipContest, winner: Person, how: string, rng?: Rng) {
  const me = player(s);
  const old = s.people[s.leaders[c.party]];
  s.leadershipContest = undefined;
  const rec = recordOf(s, c.recordId);
  if (rec) rec.tickets = { ...(c.tickets ?? {}) };
  const dep = s.people[c.tickets?.[winner.id] ?? ''];
  if (winner.isPlayer) {
    if (old?.id === me.id) installLeader(s, c.party, me, how);
    else playerWon(s, c.party, old, how);
  } else {
    installLeader(s, c.party, winner, how);
    if (c.candidates.includes(me.id)) {
      addHistory(me, s.date, `Lost the ${partyTitle(s, c.party)} leadership contest to ${fullName(winner)}`);
      msg(s, { from: s.chiefOfStaffId, title: `${fullName(winner)} wins the leadership`, body: `You fell short. ${fullName(winner)} is the new leader of the ${partyTitle(s, c.party)}. How you handle defeat will shape your future in the party.`, kind: 'info', popup: true });
    }
  }
  if (dep && dep.alive && isMP(s, dep)) {
    installDeputy(s, c.party, dep);
    if (rec) rec.deputyId = dep.id;
  }
  const org = s.partyOrg?.[c.party];
  if (org) org.stability = clamp((org.stability ?? 72) - 4, 0, 100);
  if (c.spilledPmId) spilledPmFuture(s, c.spilledPmId, rng);
  if (c.departingId && c.departingId !== c.spilledPmId) spilledPmFuture(s, c.departingId, rng);
  if (c.caucusVote && !c.championId && !c.candidates.includes(me.id) && inParliament(s)) {
    if (c.caucusVote === winner.id) {
      winner.warmth = clamp(winner.warmth + 12, -100, 100);
      s.player.pc += 3;
      msg(s, { from: s.chiefOfStaffId, title: `You backed the winner: ${fullName(winner)}`, body: `${fullName(winner)} knows you voted for them. That loyalty will be remembered when the frontbench is chosen.`, kind: 'info', popup: false });
    } else {
      winner.warmth = clamp(winner.warmth - 6, -100, 100);
      msg(s, { from: s.chiefOfStaffId, title: `Your candidate lost`, body: `You voted for ${fullName(s.people[c.caucusVote]) }, but ${fullName(winner)} won. The new leader's camp has a long memory; some fence-mending is in order.`, kind: 'info', popup: false });
    }
  }
  if (c.championId && c.championId === winner.id) {
    winner.warmth = clamp(winner.warmth + 20, -100, 100);
    s.player.pc += 5;
    msg(s, { from: s.chiefOfStaffId, title: `Your candidate won: ${fullName(winner)}`, body: `${fullName(winner)}, whom you endorsed, is the new leader. They owe you, and the party knows it.`, kind: 'info', popup: true });
  }
}

/**
 * A member of the caucus who is not standing is sounded out by the camps: the two leading
 * candidates' numbers people ring, and the player decides how to cast their vote.
 */
function caucusApproach(s: GameState, c: LeadershipContest) {
  const me = player(s);
  if (!inParliament(s) || c.caucusVote || !partyRoomOf(s, c.party).some((p) => p.isPlayer)) return;
  if (s.inbox.some((m) => m.eventId === 'caucusVote' && m.data?.contest === c.id)) return;
  if (c.championId && c.candidates.includes(c.championId)) {
    c.caucusVote = c.championId;
    return;
  }
  const cands = c.candidates.map((id) => s.people[id]).filter(Boolean);
  if (cands.length < 2) return;
  const ranked = [...cands].sort((a, b) => b.quality + b.warmth / 25 - (a.quality + a.warmth / 25));
  const [a, b] = ranked;
  const offer = (p: Person) => (me.portfolio ? 'keeps your portfolio' : p.warmth > 25 ? 'promises you a frontbench role' : 'promises a fair hearing for your seat');
  const numbers = (p: Person) => {
    const ally = Object.values(s.people).find((x) => x.party === p.party && x.kind === 'politician' && x.faction === p.faction && x.id !== p.id && x.id !== me.id && isMP(s, x) && !c.candidates.includes(x.id));
    return ally ? `${fullName(ally)}, counting numbers for ${p.first},` : `${fullName(p)}'s office`;
  };
  msg(s, {
    from: s.chiefOfStaffId,
    title: `The camps want your vote: ${partyName(s, c.party)} leadership`,
    body: `${numbers(a)} rang this morning: ${a.first} ${offer(a)} if you vote ${a.gender === 'Female' ? 'her' : a.gender === 'Male' ? 'his' : 'their'} way. An hour later ${numbers(b)} called with the same question.${cands.length > 2 ? ` ${cands.length - 2} other candidate${cands.length > 3 ? 's are' : ' is'} also in the field.` : ''}\nThe caucus votes ${c.stageEnds - s.week <= 0 ? 'this week' : `in ${c.stageEnds - s.week} week${c.stageEnds - s.week === 1 ? '' : 's'}`}. The ballot is secret, but the camps will remember what you promised.`,
    kind: 'challenge',
    eventId: 'caucusVote',
    data: { contest: c.id },
    choices: [
      ...ranked.slice(0, 4).map((p) => ({ id: p.id, label: `Vote for ${fullName(p)}`, hint: p.id === a.id || p.id === b.id ? `${p.first} ${offer(p)}` : 'An outside chance' })),
      { id: 'secret', label: 'Keep your vote to yourself', hint: 'Nobody owes you anything, and nobody holds it against you' },
    ],
    popup: true,
  });
}

// ---------------------------------------------------------------- choices
export const LEADERSHIP_RESOLVERS: Record<string, (s: GameState, rng: Rng, choice: string, data: Record<string, unknown>) => string> = {
  leadNominate: (s, rng, choice) => {
    const c = s.leadershipContest;
    if (!c || c.stage !== 'nominations') return 'Nominations have closed.';
    const me = player(s);
    if (choice === 'run') {
      c.candidates.push(me.id);
      closeNominations(s, rng);
      return 'You have nominated. The campaign begins.';
    }
    if (choice.startsWith('unity:')) {
      const [, lid, did] = choice.split(':');
      const l = s.people[lid];
      const d = s.people[did];
      if (!l || !d) return '';
      c.candidates = [lid];
      c.tickets = { [lid]: did };
      l.warmth = clamp(l.warmth + 15, -100, 100);
      if (!d.isPlayer) d.warmth = clamp(d.warmth + 12, -100, 100);
      s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty + 6, 0, 100);
      const org = s.partyOrg?.[c.party];
      if (org) org.stability = clamp((org.stability ?? 72) + 6, 0, 100);
      closeNominations(s, rng);
      return `You brokered a unity ticket: ${fullName(l)} as leader and ${d.isPlayer ? 'you' : fullName(d)} as deputy, unopposed.`;
    }
    if (choice.startsWith('back:')) {
      const p = s.people[choice.slice(5)];
      if (p) p.warmth = clamp(p.warmth + 15, -100, 100);
      closeNominations(s, rng);
      return p ? `You publicly backed ${fullName(p)}.` : '';
    }
    closeNominations(s, rng);
    return 'You stayed out of the contest.';
  },
  spillVote: (s, rng, choice, data) => {
    const challenger = s.people[String(data.challengerId)];
    if (!challenger) return '';
    withSpill(s, String(data.key), challenger, choice === 'yes' ? 'yes' : 'no', rng);
    return choice === 'yes' ? 'You voted for the spill.' : 'You voted against the spill.';
  },
  pickDeputy: (s, _rng, choice) => {
    const c = s.leadershipContest;
    const me = player(s);
    if (!c || choice === 'alone') return 'You will run without a running mate.';
    const d = s.people[choice];
    if (!d) return '';
    (c.tickets = c.tickets ?? {})[me.id] = d.id;
    d.warmth = clamp(d.warmth + 10, -100, 100);
    addHistory(d, s.date, `Ran for deputy on ${fullName(me)}'s leadership ticket`);
    news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(me)} names ${fullName(d)} as running mate`, tone: 'neutral', about: [me.id, d.id] });
    return `${fullName(d)} joins your ticket as deputy. Their faction now leans your way.`;
  },
  pmAlly: (s, rng, choice) => {
    const c = s.leadershipContest;
    if (!c) return '';
    if (choice !== 'none' && s.people[choice]) {
      c.candidates.push(choice);
      s.people[choice].warmth = clamp(s.people[choice].warmth + 15, -100, 100);
    }
    continueAfterAlly(s, rng, c);
    return choice === 'none' ? 'You stood aside without backing anyone.' : `${fullName(s.people[choice])} will carry your camp's hopes.`;
  },
  allyAsk: (s, rng, choice) => {
    const c = s.leadershipContest;
    if (!c) return '';
    const me = player(s);
    if (choice === 'run') c.candidates.push(me.id);
    else {
      const next = allyOptions(s, c.party, s.people[c.spilledPmId!], s.people[c.challengerId!]).find((p) => !p.isPlayer);
      if (next) c.candidates.push(next.id);
    }
    if (choice === 'run' && !c.tickets?.[me.id]) askRunningMate(s, c);
    continueAfterAlly(s, rng, c);
    return choice === 'run' ? 'You agreed to stand against the challenger.' : 'You declined to run.';
  },
  pmFuture: (s, rng, choice) => {
    if (choice === 'resign') return resignSeat(s, rng);
    s.player.stats.integrity = clamp(s.player.stats.integrity + 2, 0, 100);
    return 'You will stay on as a backbencher.';
  },
  caucusVote: (s, _rng, choice) => {
    const c = s.leadershipContest;
    if (!c || c.stage !== 'caucus') return 'The caucus has already voted.';
    if (choice === 'secret') {
      c.caucusVote = [...c.candidates].sort((a, b) => s.people[b].warmth - s.people[a].warmth)[0];
      return 'You kept your counsel. Your vote goes to whoever you are closest to.';
    }
    const p = s.people[choice];
    if (!p || !c.candidates.includes(p.id)) return '';
    c.caucusVote = p.id;
    p.warmth = clamp(p.warmth + 10, -100, 100);
    for (const id of c.candidates) if (id !== p.id && s.people[id]) s.people[id].warmth = clamp(s.people[id].warmth - 4, -100, 100);
    return `You told ${p.first}'s camp you will vote for ${fullName(p)}.`;
  },
  memberVote: (s, _rng, choice) => {
    const c = s.leadershipContest;
    if (c) c.myVote = choice;
    return `Your ballot for ${fullName(s.people[choice])} is in the post.`;
  },
};

/** The ballot context for a running contest (shared by the ballot and the War Room). */
export function contestCtx(s: GameState, c: LeadershipContest): BallotCtx {
  return { seed: c.id, approval: leaderApproval(s, c.party), contest: c, incumbentId: c.actingId, yes: c.motionYes ? new Set(c.motionYes) : undefined, challengerId: c.challengerId, playerChoice: c.caucusVote ?? c.championId };
}

/** Faction discipline on a spill motion: the challenger's faction backs it, the leader's opposes it. */
function motionBinding(s: GameState, p: Person, leader: Person, challenger: Person, seed: string, key: string): 'yes' | 'no' | undefined {
  if (!p.faction || p.faction === 'unaligned' || p.faction === leader.faction && p.faction === challenger.faction) return undefined;
  if (seededUnit(seed + p.id + 'm') > BIND(key)) return undefined;
  if (p.faction === challenger.faction && (!challenger.isPlayer || (s.player.factionInfluence ?? 10) >= 20)) return 'yes';
  if (p.faction === leader.faction && (!leader.isPlayer || (s.player.factionInfluence ?? 10) >= 20)) return 'no';
  return undefined;
}

// ---------------------------------------------------------------- records for Pollypedia
function newRecord(s: GameState, key: string, kind: LeadershipRecord['kind'], reason: string, candidates: string[], movedBy?: string): LeadershipRecord {
  const rec: LeadershipRecord = { id: newId(s, 'ldr'), party: key, date: s.date, kind, reason, movedBy, previousId: s.leaders[key], candidates: [...candidates] };
  (s.leadershipHistory = s.leadershipHistory ?? []).push(rec);
  return rec;
}
function recordOf(s: GameState, id?: string) {
  return s.leadershipHistory?.find((r) => r.id === id);
}
function addRounds(rec: LeadershipRecord | undefined, stage: string, rounds: PartyRoomVote['rounds']) {
  if (!rec) return;
  rec.rounds = [...(rec.rounds ?? []), ...rounds.map((r) => ({ stage, label: r.label, tallies: r.tallies.map((t) => ({ id: t.id, votes: t.voters.length })), eliminated: r.eliminated }))];
  for (const r of rounds) for (const t of r.tallies) if (!rec.candidates.includes(t.id)) rec.candidates.push(t.id);
}
function closeRecord(s: GameState, rec: LeadershipRecord | undefined, winnerId: string, outcome: string) {
  if (!rec) return;
  rec.winnerId = winnerId;
  rec.outcome = outcome;
  rec.ended = s.date;
}

// ---------------------------------------------------------------- members' ballot model
/** Best estimate of the members' vote today (share for each of the final two). */
export function memberEstimate(s: GameState, c: LeadershipContest): Record<string, number> {
  const factions = s.parties[c.party]?.factions ?? [];
  const weeksIn = c.stage === 'members' ? Math.max(0, 3 - (c.stageEnds - s.week)) : 0;
  const appeal = (p: Person) => {
    const fac = factions.find((f) => f.id === p.faction)?.share ?? 0.3;
    const endorse = (c.endorsements ?? []).filter((e) => e.endsWith(':' + p.id)).length * 0.3;
    const base = p.isPlayer
      ? s.player.stats.popularity / 25 + s.player.stats.recognition / 70 + c.effort.members * 0.25 + playerQuality(s) * 0.08
      : p.quality * 0.2 + p.ambition * 0.04 + (p.office ? 0.3 : 0) + seededNormal(c.id + p.id + 'm') * 0.25 + weeksIn * 0.2 + (c.championId === p.id ? c.effort.members * 0.22 + s.player.stats.popularity / 60 : 0);
    return base + fac * 1.2 + endorse;
  };
  const [a, b] = c.candidates.map((id) => s.people[id]);
  if (!a || !b) return {};
  const ma = clamp(50 + (appeal(a) - appeal(b)) * 14, 10, 90);
  return { [a.id]: ma, [b.id]: 100 - ma };
}

export function pollMembers(s: GameState, rng: Rng) {
  const c = s.leadershipContest;
  if (!c || c.candidates.length < 2) return 'There is no ballot to poll.';
  const est = c.stage === 'members' ? memberEstimate(s, c) : memberEstimate(s, { ...c, candidates: c.candidates.slice(0, 2) });
  const ids = Object.keys(est);
  const a = clamp(est[ids[0]] + seededNormal(c.id + 'members') * 4 * 0.6 + rng.normal(0, 2.5), 5, 95);
  const poll = { week: s.week, date: s.date, shares: { [ids[0]]: a, [ids[1]]: 100 - a }, moe: 4 };
  (c.memberPolls = c.memberPolls ?? []).push(poll);
  return `Members' poll: ${ids.map((id) => `${fullName(s.people[id])} ${poll.shares[id].toFixed(0)}%`).join(', ')} (±4).`;
}

const ENDORSERS: Record<string, string[]> = {
  ALP: ["Australian Workers' Union", 'Shop, Distributive and Allied Employees', 'Labor Left convenors', 'Young Labor', 'Australian Manufacturing Workers Union', 'Construction and maritime unions', 'Health Services Union', 'Rank-and-file members network'],
  default: ['State division president', 'Young members network', 'Moderate faction convenors', 'Conservative faction convenors', 'Women’s council', 'Rural and regional branches'],
};

export function seekEndorsement(s: GameState, rng: Rng) {
  const c = s.leadershipContest;
  if (!c) return '';
  const me = player(s);
  const list = (ENDORSERS[c.party] ?? ENDORSERS.default).filter((o) => !(c.endorsements ?? []).some((e) => e.startsWith(o + ':')));
  if (!list.length) return 'Every major group has already declared.';
  const org = rng.pick(list);
  const chance = clamp(0.3 + skill(s, 'networking') * 0.05 + skill(s, 'persuasion') * 0.03 + s.player.stats.partyLoyalty / 400, 0.1, 0.85);
  const focus = c.candidates.includes(me.id) ? me.id : c.championId ?? me.id;
  const rival = c.candidates.find((x) => x !== focus) ?? '';
  const won = rng.chance(chance);
  (c.endorsements = c.endorsements ?? []).push(`${org}:${won ? focus : rival}`);
  if (won) c.effort.caucus += 0.3;
  return won ? `${org} endorsed ${focus === me.id ? 'you' : fullName(s.people[focus])}. Members take notice.` : `${org} declared for ${fullName(s.people[rival])}.`;
}

// ---------------------------------------------------------------- War Room
export type Lean = 'firm' | 'leaning' | 'undecided' | 'leaningRival' | 'firmRival';
export interface WarRoomRow {
  id: string;
  top: string;
  lean: Lean;
  margin: number;
  bound?: string;
  pledge: number;
  calledThisWeek: boolean;
}

/** The player's whip count: how each colleague is likely to vote, without the hidden on-the-day noise. */
export function warRoom(s: GameState): { rows: WarRoomRow[]; tally: Record<string, number> } | null {
  const c = s.leadershipContest;
  if (!c || c.stage === 'nominations') return null;
  const me = player(s);
  const focus = c.candidates.includes(me.id) ? me.id : c.championId && c.candidates.includes(c.championId) ? c.championId : me.id;
  const room = partyRoomOf(s, c.party);
  const cands = c.candidates.map((id) => s.people[id]).filter(Boolean);
  const ctx = contestCtx(s, c);
  const picks = factionPicks(s, room, cands, ctx);
  const rows: WarRoomRow[] = [];
  const tally: Record<string, number> = {};
  for (const v of room) {
    if (v.isPlayer) continue;
    const order = preferenceOrder(s, v, cands, ctx, picks, c.party, false);
    const top = order[0];
    tally[top] = (tally[top] ?? 0) + 1;
    if (cands.some((x) => x.id === v.id)) {
      rows.push({ id: v.id, top, lean: v.id === focus ? 'firm' : 'firmRival', margin: 9, pledge: 0, calledThisWeek: false });
      continue;
    }
    const pick = v.faction ? picks[v.faction] : undefined;
    const u = (id: string) => baseUtility(s, v, s.people[id], ctx) + (pick === id ? 1.6 * BIND(c.party) : 0);
    const mine = cands.some((x) => x.id === focus) ? u(focus) : 0;
    const bestOther = Math.max(...cands.filter((x) => x.id !== focus).map((x) => u(x.id)));
    const margin = mine - bestOther;
    const lean: Lean = margin > 1 ? 'firm' : margin > 0.35 ? 'leaning' : margin > -0.35 ? 'undecided' : margin > -1 ? 'leaningRival' : 'firmRival';
    rows.push({ id: v.id, top, lean, margin, bound: pick, pledge: c.pledges?.[v.id] ?? 0, calledThisWeek: c.called?.[v.id] === s.week });
  }
  if (cands.some((x) => x.id === me.id)) tally[me.id] = (tally[me.id] ?? 0) + 1;
  rows.sort((a, b) => b.margin - a.margin);
  return { rows, tally };
}

/** Work on one colleague: a call, or the offer of a frontbench job. */
export function lobbyColleague(s: GameState, rng: Rng, id: string, how: 'call' | 'offer'): string {
  const c = s.leadershipContest;
  const me = player(s);
  const v = s.people[id];
  const focus = c?.candidates.includes(me.id) ? me.id : c?.championId;
  if (!c || !v || !focus || !c.candidates.includes(focus) || c.stage !== 'caucus') return 'You can only lobby colleagues during the caucus campaign for yourself or a candidate you have endorsed.';
  const cost = how === 'call' ? { hours: 1, energy: 3, pc: 0 } : { hours: 2, energy: 4, pc: 3 };
  if (s.player.hours < cost.hours || s.player.energy < cost.energy || s.player.pc < cost.pc) return 'Not enough time, energy or political capital.';
  if (how === 'call' && c.called?.[id] === s.week) return `You already called ${fullName(v)} this week.`;
  s.player.hours -= cost.hours;
  s.player.energy -= cost.energy;
  s.player.pc -= cost.pc;
  (c.called = c.called ?? {})[id] = s.week;
  const rival = c.candidates.find((x) => x !== focus);
  const tough = v.faction && rival && s.people[rival]?.faction === v.faction ? 0.55 : 1;
  const gain = (how === 'call' ? rng.range(0.12, 0.45) : rng.range(0.8, 1.4)) * (1 + skill(s, 'persuasion') * 0.06) * tough;
  (c.pledges = c.pledges ?? {})[id] = (c.pledges[id] ?? 0) + gain;
  v.warmth = clamp(v.warmth + (how === 'call' ? 3 : 8), -100, 100);
  practise(s, 'persuasion', 0.3);
  if (how === 'offer') addHistory(v, s.date, `Offered a frontbench role by ${fullName(me)} during the leadership contest`);
  const words = gain > 0.9 ? 'is now firmly in your camp' : gain > 0.4 ? 'is coming round' : gain > 0.2 ? 'listened politely' : 'was non-committal';
  return `${fullName(v)} ${words}${tough < 1 ? ' (their faction is backing your rival)' : ''}.`;
}

// ---------------------------------------------------------------- office history
/** Keep a running list of Prime Ministers and Opposition Leaders for Pollypedia. */
export function trackOffices(s: GameState) {
  const pmParty = govLeadParty(s);
  const oppParty = oppLeadParty(s);
  const start = (key: string, id: string) => s.leaderHistory[key]?.slice().reverse().find((e) => e.personId === id)?.from ?? s.date;
  if (!s.officeHistory) {
    s.officeHistory = { pm: [], opp: [] };
  }
  const h = s.officeHistory;
  const upd = (list: { personId: string; party: string; from: string; to?: string }[], id: string, party: string) => {
    if (!id || !s.people[id]) return;
    const last = list[list.length - 1];
    if (last && last.personId === id && !last.to) return;
    if (last && !last.to) last.to = s.date;
    list.push({ personId: id, party: s.people[id].party || party, from: list.length ? s.date : start(party, id) });
  };
  upd(h.pm, s.government.pmId, pmParty);
  upd(h.opp, s.government.oppLeaderId, oppParty);
}

// ---------------------------------------------------------------- spilling a sitting Prime Minister
function supportOf(final: { id: string; voters: string[] }[]) {
  return Object.fromEntries(final.map((t) => [t.id, [...t.voters]]));
}

/** Colleagues who could carry an outgoing PM's camp against the challenger. */
function allyOptions(s: GameState, key: string, pm: Person | undefined, challenger: Person | undefined) {
  return caucusOf(s, key)
    .filter((p) => p.id !== pm?.id && p.id !== challenger?.id)
    .map((p) => ({ p, score: (p.isPlayer ? playerQuality(s) + (s.player.factionInfluence ?? 10) / 15 : p.quality + p.ambition * 0.3) + (challenger && p.faction !== challenger.faction ? 2 : 0) + (pm && p.faction === pm.faction ? 1 : 0) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p);
}

function pmSpilled(s: GameState, rng: Rng, key: string, pm: Person, challenger: Person, yes: string[], no: string[], rec: LeadershipRecord, room: Person[], motion: NonNullable<PartyRoomVote['motion']>, title: string, subtitle: string): string {
  const labor = labourRules(key);
  const reason = `after a spill motion against Prime Minister ${fullName(pm)} carried ${yes.length}–${no.length}`;
  addHistory(pm, s.date, `Lost a spill motion as Prime Minister (${yes.length}–${no.length}); could not recontest`);
  const extra: Partial<LeadershipContest> = { motionYes: yes, challengerId: challenger.id, recordId: rec.id, spilledPmId: pm.id };
  const c = beginContest(s, key, reason, [challenger.id], pm.id, extra, true);
  if (!labor) c.stageEnds = s.week; // the Liberal party room votes on the day
  const me = player(s);
  const allies = allyOptions(s, key, pm, challenger);
  const room0 = { title, party: key, subtitle, room: room.map((p) => p.id), motion, rounds: [] as PartyRoomVote['rounds'] };
  if (pm.isPlayer) {
    msg(s, {
      from: s.chiefOfStaffId,
      title: 'The spill carried: who will carry your camp?',
      body: `The party room voted ${yes.length}–${no.length} to spill the leadership. As the sitting Prime Minister you cannot recontest, but your backers want a candidate against ${fullName(challenger)}. Who will you put forward?`,
      kind: 'challenge',
      eventId: 'pmAlly',
      choices: [
        ...allies.slice(0, 3).map((p) => ({ id: p.id, label: `Back ${fullName(p)}`, hint: `${s.parties[key]?.factions.find((f) => f.id === p.faction)?.name ?? 'Unaligned'} · ${p.office ?? 'backbencher'}` })),
        { id: 'none', label: `Let ${fullName(challenger)} take it unopposed` },
      ],
      popup: true,
    });
    showRoom(s, { ...room0, outcome: `The motion carried ${yes.length} votes to ${no.length}. As the sitting Prime Minister, ${fullName(pm)} cannot recontest.` });
    return 'The spill carried. Choose who will run in your place.';
  }
  const ally = allies[0];
  if (ally?.isPlayer) {
    msg(s, {
      from: pm.id,
      title: `${fullName(pm)} asks you to run`,
      body: `The spill motion carried ${yes.length}–${no.length}. ${fullName(pm)} cannot recontest and wants you to stand against ${fullName(challenger)} for the leadership.`,
      kind: 'challenge',
      eventId: 'allyAsk',
      choices: [
        { id: 'run', label: `Stand against ${fullName(challenger)}`, hint: labor ? 'A three-week caucus campaign, then the members' : 'The party room votes today' },
        { id: 'decline', label: 'Decline' },
      ],
      popup: true,
    });
    showRoom(s, { ...room0, outcome: `The motion carried ${yes.length} votes to ${no.length}. ${fullName(pm)} cannot recontest and has asked you to run.` });
    return 'The spill carried.';
  }
  if (ally) c.candidates.push(ally.id);
  aiRunningMates(s, c);
  rec.candidates = [...c.candidates];
  showRoom(s, { ...room0, outcome: `The motion carried ${yes.length} votes to ${no.length}. As the sitting Prime Minister, ${fullName(pm)} cannot recontest${ally ? `; ${fullName(ally)} runs in their place against ${fullName(challenger)}` : ''}.` });
  if (!labor) {
    // queue the party-room ballot straight after the motion
    s.flags.pendingBallot = true;
    continueAfterAlly(s, rng, c, room0);
  } else announceContest(s, c);
  return 'The spill motion carried.';
}

function announceContest(s: GameState, c: LeadershipContest) {
  msg(s, {
    from: s.chiefOfStaffId,
    title: `${partyName(s, c.party)} leadership contest`,
    body: `The ${partyTitle(s, c.party)} leadership is vacant ${c.reason}. Candidates: ${c.candidates.map((id) => fullName(s.people[id])).join(', ')}.\nThe caucus votes in three weeks${c.labor ? '; the top two then go to a three-week ballot of party members, counted 50/50 with the caucus vote' : ''}.`,
    kind: 'info',
    popup: true,
  });
}

/** Once the outgoing PM's camp has a candidate (or none), the contest proceeds. */
function continueAfterAlly(s: GameState, rng: Rng, c: LeadershipContest, room0?: Omit<PartyRoomVote, 'id' | 'outcome'>) {
  s.flags.pendingBallot = false;
  aiRunningMates(s, c);
  const recA = recordOf(s, c.recordId);
  if (recA) recA.candidates = [...c.candidates];
  if (c.candidates.length === 1) {
    const w = s.people[c.candidates[0]];
    const rec = recordOf(s, c.recordId);
    if (rec) rec.unopposed = true;
    closeRecord(s, rec, w.id, `${fullName(w)} was elected unopposed after the spill`);
    finishContest(s, c, w, 'unopposed after a spill', rng);
    return;
  }
  if (c.labor) {
    announceContest(s, c);
    return;
  }
  const keepMotion = room0?.motion ?? s.partyRoom?.motion;
  caucusBallot(s, rng, c);
  if (s.partyRoom && keepMotion) s.partyRoom.motion = keepMotion;
}

/** The outgoing PM decides whether to stay in Parliament. An AI PM resigns half the time, forcing a by-election. */
function spilledPmFuture(s: GameState, id: string, rng?: Rng) {
  const pm = s.people[id];
  if (!pm || !isMP(s, pm)) return;
  if (pm.isPlayer) {
    msg(s, {
      from: s.chiefOfStaffId,
      title: 'Your future after the leadership',
      body: 'You are no longer leader. Former leaders often leave Parliament rather than sit on the back bench. What will you do?',
      kind: 'challenge',
      eventId: 'pmFuture',
      choices: [
        { id: 'stay', label: 'Stay on as a backbencher', hint: 'Keep your seat and your options open' },
        { id: 'resign', label: 'Resign from Parliament', hint: 'Triggers a by-election in your seat' },
      ],
      popup: true,
    });
    return;
  }
  if (!rng || !rng.chance(0.5) || !pm.seatId) return;
  addHistory(pm, s.date, 'Resigned from Parliament after losing the prime ministership');
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Former PM ${fullName(pm)} quits Parliament, forcing a by-election`, tone: 'neutral', about: [pm.id] });
  callByElection(s, rng, pm.seatId, `${fullName(pm)}, the former Prime Minister, has resigned from Parliament after losing the leadership.`);
}

// ---------------------------------------------------------------- tickets and deputies
function deputyOptions(s: GameState, c: LeadershipContest, leaderId: string) {
  const leader = s.people[leaderId];
  const taken = new Set([...c.candidates, ...Object.values(c.tickets ?? {})]);
  const factions = s.parties[c.party]?.factions ?? [];
  return caucusOf(s, c.party)
    .filter((p) => !taken.has(p.id) && p.id !== leaderId && !p.isPlayer)
    .map((p) => ({ p, score: (p.faction !== leader?.faction ? 2 : 0) + (factions.find((f) => f.id === p.faction)?.share ?? 0.2) * 3 + p.quality * 0.2 + (leader?.isPlayer ? p.warmth / 40 : 0) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p);
}

function aiRunningMates(s: GameState, c: LeadershipContest) {
  c.tickets = c.tickets ?? {};
  for (const id of c.candidates) {
    const p = s.people[id];
    if (!p || p.isPlayer || c.tickets[id]) continue;
    if (seededUnit(c.id + id + 'ticket') > 0.6) continue;
    const d = deputyOptions(s, c, id)[0];
    if (d) c.tickets[id] = d.id;
  }
}

function askRunningMate(s: GameState, c: LeadershipContest) {
  const me = player(s);
  const opts = deputyOptions(s, c, me.id).slice(0, 3);
  if (!opts.length) return;
  const fname = (p: Person) => s.parties[c.party]?.factions.find((f) => f.id === p.faction)?.name ?? 'Unaligned';
  msg(s, {
    from: s.chiefOfStaffId,
    title: 'Choose a running mate',
    body: 'Run as a ticket with a deputy from another faction to bring their colleagues with you, or run alone.',
    kind: 'challenge',
    eventId: 'pickDeputy',
    choices: [...opts.map((p) => ({ id: p.id, label: `Run with ${fullName(p)} as deputy`, hint: `${fname(p)} · ${p.office ?? 'backbencher'}` })), { id: 'alone', label: 'Run without a running mate' }],
    popup: true,
  });
}

/** Unity tickets the player could broker: a leader from one side, a deputy from the other, unopposed. */
function unityOptions(s: GameState, key: string, nominees: Person[]) {
  const me = player(s);
  const out: { id: string; label: string; hint?: string }[] = [];
  const lead = nominees[0];
  if (!lead) return out;
  const fake: LeadershipContest = { id: 'u' + lead.id, party: key, reason: '', stage: 'nominations', stageEnds: 0, candidates: [lead.id], effort: { caucus: 0, members: 0 }, labor: false, tickets: {} };
  const other = deputyOptions(s, fake, lead.id).find((p) => p.faction !== lead.faction);
  if (other) out.push({ id: `unity:${lead.id}:${other.id}`, label: `Broker a unity ticket: ${fullName(lead)} and ${fullName(other)}`, hint: 'Both sides of the party, elected unopposed' });
  if (me.faction && me.faction !== lead.faction) out.push({ id: `unity:${lead.id}:${me.id}`, label: `Unity ticket: ${fullName(lead)} as leader, you as deputy`, hint: 'You become deputy leader, unopposed' });
  return out;
}

export function installDeputy(s: GameState, key: string, p: Person) {
  const title = s.government.bloc === 'labor' && key === 'ALP' ? 'Deputy Prime Minister' : (key === 'ALP' || key === 'LIB') && !inGovernment(s, key) ? 'Deputy Leader of the Opposition' : `Deputy Leader of the ${partyTitle(s, key)}`;
  for (const q of caucusOf(s, key)) if (q.id !== p.id && q.office === title) q.office = undefined;
  p.office = title;
  if (title === 'Deputy Prime Minister') s.government.deputyId = p.id;
  if (p.isPlayer && s.player.role !== 'leader') s.player.role = 'frontbencher';
  addHistory(p, s.date, `Became ${title}`);
  log(s, { kind: 'leadership', text: `${fullName(p)} became ${title}`, people: [p.id] });
}

const isLeaderId = (s: GameState, id: string) => Object.values(s.leaders).includes(id);

// ---------------------------------------------------------------- resigning the leadership
export function resignLeadership(s: GameState, rng: Rng): string {
  const me = player(s);
  const key = leaderKey(me.party);
  if (s.leaders[key] !== me.id) return 'You are not the leader.';
  if (s.leadershipContest) return 'A contest is already under way.';
  const pm = s.government.pmId === me.id;
  const reason = `after ${pm ? 'Prime Minister ' : ''}${fullName(me)} announced their resignation`;
  addHistory(me, s.date, `Announced resignation as ${pm ? 'Prime Minister' : 'party leader'}`);
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(me)} to step down as ${pm ? 'Prime Minister' : `${partyName(s, key)} leader`}`, tone: 'neutral', about: [me.id] });
  const nominees = aiNominees(s, rng, key, [me.id]);
  if (!nominees.length) return 'There is no one to hand over to.';
  const rec = newRecord(s, key, 'vacancy', reason, nominees.map((p) => p.id));
  const c = beginContest(s, key, reason, nominees.map((p) => p.id), me.id, { recordId: rec.id, departingId: me.id }, true);
  rec.interimId = me.id;
  msg(s, {
    from: s.chiefOfStaffId,
    title: 'Endorse a successor?',
    body: `${nominees.map(fullName).join(nominees.length > 1 ? ' and ' : '')} ${nominees.length > 1 ? 'have' : 'has'} nominated to replace you. You stay on as acting leader until the ballot. Endorsing someone puts your weight behind them: your relationships count for them, and you can work the War Room on their behalf.`,
    kind: 'challenge',
    eventId: 'endorseSuccessor',
    choices: [...nominees.map((p) => ({ id: p.id, label: `Endorse ${fullName(p)}`, hint: `${s.parties[key]?.factions.find((f) => f.id === p.faction)?.name ?? 'Unaligned'} · ${p.office ?? 'backbencher'}` })), { id: 'none', label: 'Stay neutral' }],
    popup: true,
  });
  if (c.candidates.length === 1) {
    const w = s.people[c.candidates[0]];
    closeRecord(s, rec, w.id, `${fullName(w)} was elected unopposed`);
    rec.unopposed = true;
    finishContest(s, c, w, 'unopposed', rng);
    return `${fullName(w)} was the only nominee and is elected unopposed.`;
  }
  announceContest(s, c);
  return 'You have announced your resignation. The leadership contest begins.';
}

// ---------------------------------------------------------------- withdrawal deals
/** Give a colleague a frontbench job (replacing the weakest holder). */
export function giveFrontbenchSpot(s: GameState, p: Person) {
  const govt = inGovernment(s, p.party);
  const list = govt ? s.government.ministry : s.government.shadow;
  const slot = [...list].filter((m) => !s.people[m.personId]?.isPlayer && m.personId !== p.id).sort((a, b) => (s.people[a.personId]?.quality ?? 0) - (s.people[b.personId]?.quality ?? 0))[0];
  if (!slot) return '';
  const prev = s.people[slot.personId];
  if (prev) {
    prev.portfolio = undefined;
    prev.office = undefined;
    prev.warmth = clamp(prev.warmth - 15, -100, 100);
    prev.grievance = s.date;
  }
  for (const l of [s.government.ministry, s.government.shadow]) for (const m of l) if (m.personId === p.id) m.personId = '';
  slot.personId = p.id;
  p.portfolio = slot.role;
  p.office = govt ? (slot.role === 'Treasury' ? 'Treasurer' : `Minister for ${slot.role}`) : slot.role === 'Treasury' ? 'Shadow Treasurer' : `Shadow Minister for ${slot.role}`;
  addHistory(p, s.date, `Appointed ${p.office}`);
  return p.office;
}

/** If an AI challenger looks hopeless (<20% of the caucus), offer the player a chance to buy them off. */
function maybeOfferWithdrawal(s: GameState, c: LeadershipContest) {
  const me = player(s);
  const focus = c.candidates.includes(me.id) ? me.id : c.championId;
  if (!focus || c.stage !== 'caucus') return;
  const wr = warRoom(s);
  if (!wr) return;
  const total = wr.rows.length + 1;
  for (const id of c.candidates) {
    if (id === focus || s.people[id]?.isPlayer || c.withdrawOffered?.[id]) continue;
    const share = (wr.tally[id] ?? 0) / total;
    if (share >= 0.2) continue;
    (c.withdrawOffered = c.withdrawOffered ?? {})[id] = true;
    const p = s.people[id];
    msg(s, {
      from: s.chiefOfStaffId,
      title: `${fullName(p)} is short of numbers`,
      body: `Our count has ${fullName(p)} on about ${wr.tally[id] ?? 0} of ${total} votes (${Math.round(share * 100)}%). They might withdraw for the right offer, which would spare the party a bruising ballot.`,
      kind: 'challenge',
      eventId: 'withdrawOffer',
      data: { id },
      choices: [
        { id: 'cabinet', label: `Offer ${fullName(p)} a frontbench portfolio`, hint: '3 PC; they withdraw and become a minister or shadow minister' },
        { id: 'concession', label: 'Offer a policy concession to their faction', hint: '5 PC; likely to work, their faction warms to you' },
        { id: 'fight', label: 'Let them run and lose' },
      ],
      popup: true,
    });
  }
}
export function withdrawalCheck(s: GameState) {
  const c = s.leadershipContest;
  if (c) maybeOfferWithdrawal(s, c);
}

function withdrawCandidate(s: GameState, rng: Rng, c: LeadershipContest, id: string) {
  c.candidates = c.candidates.filter((x) => x !== id);
  const rec = recordOf(s, c.recordId);
  if (rec) rec.candidates = rec.candidates.filter((x) => x !== id);
  if (c.tickets) delete c.tickets[id];
  if (c.candidates.length === 1) {
    const w = s.people[c.candidates[0]];
    if (rec) rec.unopposed = true;
    closeRecord(s, rec, w.id, `${fullName(w)} was elected unopposed after ${fullName(s.people[id])} withdrew`);
    finishContest(s, c, w, 'unopposed', rng);
  }
}

LEADERSHIP_RESOLVERS.endorseSuccessor = (s, _rng, choice) => {
  const c = s.leadershipContest;
  if (!c || choice === 'none' || !s.people[choice]) return 'You will stay neutral.';
  c.championId = choice;
  s.people[choice].warmth = clamp(s.people[choice].warmth + 15, -100, 100);
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(player(s))} endorses ${fullName(s.people[choice])} as successor`, tone: 'neutral', about: [choice] });
  return `You endorsed ${fullName(s.people[choice])}. Open the War Room (Party tab) to help them win.`;
};

LEADERSHIP_RESOLVERS.withdrawOffer = (s, rng, choice, data) => {
  const c = s.leadershipContest;
  const p = s.people[String(data.id)];
  if (!c || !p || !c.candidates.includes(p.id)) return 'The moment has passed.';
  if (choice === 'fight') return `${fullName(p)} stays in the race.`;
  const cost = choice === 'cabinet' ? 3 : 5;
  if (s.player.pc < cost) return 'You do not have the political capital to make that offer.';
  s.player.pc -= cost;
  const chance = choice === 'cabinet' ? 0.8 : 0.65;
  if (!rng.chance(chance)) {
    p.warmth = clamp(p.warmth - 5, -100, 100);
    return `${fullName(p)} turned the offer down and is staying in.`;
  }
  let extra = '';
  if (choice === 'cabinet') extra = giveFrontbenchSpot(s, p);
  else for (const q of caucusOf(s, c.party)) if (q.faction === p.faction && !q.isPlayer) q.warmth = clamp(q.warmth + 6, -100, 100);
  p.warmth = clamp(p.warmth + 12, -100, 100);
  addHistory(p, s.date, `Withdrew from the leadership contest${extra ? ` and was appointed ${extra}` : ''}`);
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(p)} withdraws from leadership race`, tone: 'neutral', about: [p.id] });
  withdrawCandidate(s, rng, c, p.id);
  return `${fullName(p)} withdrew${extra ? ` and becomes ${extra}` : ''}.`;
};

LEADERSHIP_RESOLVERS.withdrawSpill = (s, rng, choice, data) => {
  const key = String(data.key);
  const ch = s.people[String(data.challengerId)];
  if (!ch) return '';
  if (choice === 'fight') {
    withSpill(s, key, ch, undefined, rng);
    return 'The party room will decide.';
  }
  const cost = choice === 'cabinet' ? 3 : 5;
  if (s.player.pc < cost) {
    withSpill(s, key, ch, undefined, rng);
    return 'You lacked the political capital to make an offer, so the spill went ahead.';
  }
  s.player.pc -= cost;
  if (!rng.chance(choice === 'cabinet' ? 0.8 : 0.65)) {
    withSpill(s, key, ch, undefined, rng);
    return `${fullName(ch)} refused your offer and pressed ahead with the spill.`;
  }
  const office = choice === 'cabinet' ? giveFrontbenchSpot(s, ch) : '';
  if (choice === 'concession') for (const q of caucusOf(s, key)) if (q.faction === ch.faction && !q.isPlayer) q.warmth = clamp(q.warmth + 6, -100, 100);
  ch.warmth = clamp(ch.warmth + 10, -100, 100);
  addHistory(ch, s.date, `Abandoned a leadership challenge${office ? ` and was appointed ${office}` : ''}`);
  const org = s.partyOrg?.[key];
  if (org) org.stability = clamp((org.stability ?? 72) + 4, 0, 100);
  return `${fullName(ch)} stood down${office ? ` and becomes ${office}` : ''}. The challenge is over.`;
};

/** Colleagues asked the player to run for the leadership. */
LEADERSHIP_RESOLVERS.approachChallenge = (s, rng, choice, data) => {
  const key = String(data.key ?? '');
  const leader = s.people[s.leaders[key]];
  const camp = ((data.camp as string[]) ?? []).map((id) => s.people[id]).filter(Boolean);
  const plot = s.plots?.[key];
  if (!leader || leader.isPlayer) return 'The moment has passed.';
  if (choice === 'run') {
    if (s.player.pc < 15) {
      for (const p of camp) p.warmth = clamp(p.warmth - 5, -100, 100);
      return `You do not have the political capital to mount a challenge (you need 15). They will wait.`;
    }
    s.player.pc -= 15;
    s.player.energy = Math.max(0, s.player.energy - 30);
    for (const p of camp) p.warmth = clamp(p.warmth + 10, -100, 100);
    return runSpill(s, rng);
  }
  if (choice === 'count') {
    s.player.factionInfluence = clamp((s.player.factionInfluence ?? 10) + 6, 0, 100);
    for (const p of camp) p.warmth = clamp(p.warmth + 5, -100, 100);
    if (plot) plot.heat = Math.min(120, plot.heat + 6);
    return 'You tell them you need to see the numbers first. They will keep counting, and they will be back.';
  }
  if (choice === 'tell') {
    leader.warmth = clamp(leader.warmth + 25, -100, 100);
    s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty + 10, 0, 100);
    s.player.pc += 3;
    for (const p of camp) p.warmth = clamp(p.warmth - 30, -100, 100);
    if (plot) plot.heat = Math.max(0, plot.heat - 15);
    return `${fullName(leader)} knows who came to see you, and is grateful. Your faction colleagues are not.`;
  }
  leader.warmth = clamp(leader.warmth + 12, -100, 100);
  s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty + 5, 0, 100);
  for (const p of camp) p.warmth = clamp(p.warmth - 12, -100, 100);
  if (plot) plot.heat = Math.max(0, plot.heat - 6);
  return `You tell them you back ${fullName(leader)}. Word gets back to the leader's office.`;
};

/**
 * Saves from version 74: a coalition partner's MP could start as the governing party's leader (and so
 * Prime Minister). Give each party its own leader back, the Prime Minister from the governing party.
 */
export function repairLeaders(s: GameState) {
  if (s.settings?.jurisdiction !== 'nz') return;
  // National's factions: the Liberals and the Conservatives
  for (const f of s.parties.LIB?.factions ?? []) if (f.name === 'Bluegreens and Liberals') f.name = 'Liberals';
  for (const [key, id] of Object.entries(s.leaders)) {
    const p = s.people[id];
    if (!p || p.party === key || (key === 'LIB' && p.party === 'LNP')) continue;
    // the wrong person leads this party: the party's best MP takes over
    const pick = caucusOf(s, key).filter((x) => !x.isPlayer || x.party === key).sort((a, b) => b.quality - a.quality)[0];
    if (!pick) continue;
    s.leaders[key] = pick.id;
    (s.leaderHistory[key] = s.leaderHistory[key] ?? []).push({ personId: pick.id, from: s.date });
    if (s.government.pmId === p.id) {
      s.government.pmId = pick.id;
      pick.office = 'Prime Minister';
      p.office = s.leaders[p.party] === p.id ? (s.government.partners?.includes(p.party) ? 'Deputy Prime Minister' : `Leader of ${s.parties[p.party]?.name ?? p.party}`) : undefined;
    } else if (s.government.oppLeaderId === p.id) {
      s.government.oppLeaderId = pick.id;
      pick.office = 'Leader of the Opposition';
      p.office = undefined;
    } else pick.office = `Leader of the ${s.parties[key]?.short ?? key} Party`;
  }
}

// ---------------------------------------------------------------- retiring leaders
const isRetiring = (s: GameState, p: Person) => !!p.retiringAtElection || (!!p.seatId && s.seats[p.seatId]?.memberId === p.id && !!s.seats[p.seatId].retiring);

/**
 * A leader who is retiring at the election does not lead the party into it: they stand down while
 * Parliament still sits, and the party chooses a successor to take it to the polls. With time in hand
 * and the player in the party room, that is a leadership contest; otherwise the party settles on an
 * heir (usually the deputy) in an orderly handover. `calling` is the last chance, as the election is
 * called: any retiring leader left hands over at once.
 */
export function retiringLeaders(s: GameState, rng: Rng, calling = false) {
  if (!calling && (s.phase !== 'term' || s.writsIssued)) return;
  for (const [key, id] of Object.entries(s.leaders)) {
    if (key === 'LNP' && s.leaders.LIB === id) continue;
    const old = s.people[id];
    if (!old || old.isPlayer || old.alive === false || !isRetiring(s, old)) continue;
    // a contest to succeed them is already under way
    if (s.leadershipContest?.party === key) continue;
    const room = caucusOf(s, key).filter((p) => p.id !== old.id && !isRetiring(s, p));
    if (!room.length) continue;
    const reason = `after ${fullName(old)} announced their retirement from Parliament`;
    const days = (new Date(s.electionDate).getTime() - new Date(s.date).getTime()) / 864e5;
    const me = player(s);
    if (!calling && !s.leadershipContest && isMP(s) && room.some((p) => p.isPlayer) && days > 120) {
      addHistory(old, s.date, `Announced they would stand down as leader of the ${partyTitle(s, key)} ahead of retiring`);
      news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(old)} to stand down: ${partyName(s, key)} leadership up for grabs`, tone: 'neutral', about: [old.id] });
      log(s, { kind: 'leadership', text: `${fullName(old)} announced they would stand down as ${partyName(s, key)} leader before the election; they stay on until a successor is chosen`, people: [old.id] });
      leadershipVacancy(s, rng, key, reason, old.id);
      continue;
    }
    // the anointed successor: the deputy if there is one, otherwise the strongest contender
    const dep = s.deputies?.[key];
    const heir = room
      .filter((p) => !p.isPlayer)
      .map((p) => ({ p, v: (p.id === dep ? 6 : 0) + p.quality + p.ambition * 0.4 + rng.normal(0, 0.8) }))
      .sort((a, b) => b.v - a.v)[0]?.p;
    if (!heir) continue;
    const wasDpm = s.government.deputyId === old.id;
    const rec = newRecord(s, key, 'vacancy', reason, [heir.id]);
    rec.unopposed = true;
    rec.interimId = old.id;
    closeRecord(s, rec, heir.id, `${fullName(heir)} was elected unopposed in an orderly handover`);
    installLeader(s, key, heir, `unopposed, succeeding ${fullName(old)} ahead of the election`);
    old.grievance = undefined;
    addHistory(old, s.date, `Stood down as leader of the ${partyTitle(s, key)} ahead of retiring at the election`);
    if (wasDpm) {
      s.government.deputyId = heir.id;
      heir.office = 'Deputy Prime Minister';
    }
    // the heir was the deputy: the party room fills the deputy's job too
    if (s.deputies?.[key] === heir.id) {
      const next = room.filter((p) => p.id !== heir.id && !p.isPlayer).sort((a, b) => b.quality - a.quality)[0];
      if (next) {
        s.deputies[key] = next.id;
        installDeputy(s, key, next);
      } else delete s.deputies[key];
    }
    if (me.party && leaderKey(me.party) === key && isMP(s))
      msg(s, { from: s.chiefOfStaffId, title: `${fullName(old)} hands over to ${fullName(heir)}`, body: `${fullName(old)}, who is retiring at the election, has stood down as leader so that someone else can take the party to the polls. The party room has settled on ${fullName(heir)}, elected unopposed.`, kind: 'info', popup: true });
  }
  trackOffices(s);
}
