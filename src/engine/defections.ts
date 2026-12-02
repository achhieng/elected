// Members who break ranks: crossing the floor, threatening to quit, walking out to the crossbench,
// and the way back. A leader, minister or frontbencher can try to talk a colleague round (with
// political capital, a concession or a promise), and can court independents back into the fold.
// Independents with a strong personal following sometimes start parties of their own; the ones
// that win seats stick (as Katter's Australian Party and Centre Alliance did).
import { openVacancyBallot } from './primaries';
import { SEATS, SEAT_BY_ID, MAJORITY, heldSeat, isListSeat } from './model';
import { fillListVacancy } from './byelection';
import { addHistory, fullName, generatePerson } from './people';
import { clamp, isLeader, isMP, isPM, log, msg, news, partyName, player, practise, pressure, skill, inGovernment } from './helpers';
import { ideologyOf } from './ideology';
import { isCoalition, blocOf } from '../data/parties';
import { personalShare } from './independents';
import { JUR } from './jur';
import type { GameState, Person } from './types';
import type { Rng } from './rng';

const sameSide = (a: string, b: string) => a === b || (isCoalition(a) && isCoalition(b));
const govParties = (s: GameState) => [...(s.government.bloc === 'labor' ? ['ALP'] : ['LIB', 'LNP', 'NAT', 'CLP']), ...(s.government.partners ?? [])];
const sitting = (s: GameState, p: Person) => !!p.seatId && s.seats[p.seatId]?.memberId === p.id && !s.seats[p.seatId].vacant;

/** The player has standing to deal with a colleague in this party: the leader, a minister or a frontbencher. */
export function canIntervene(s: GameState, party: string) {
  const me = player(s);
  if (!isMP(s) || me.party === 'IND' || !sameSide(me.party, party)) return false;
  return isLeader(s) || isPM(s) || !!me.portfolio || s.player.role === 'frontbencher';
}

/** Seats the government holds, after any change. */
export function governmentSeatCount(s: GameState) {
  const g = govParties(s);
  return SEATS.filter((d) => !s.seats[d.id].vacant && g.includes(s.seats[d.id].holder)).length;
}

/** A short line on what a member's departure means for the numbers. */
function numbersLine(s: GameState, p: Person) {
  const gov = govParties(s).includes(p.party);
  const now = governmentSeatCount(s);
  const after = gov ? now - 1 : now;
  if (!gov) return `The government holds ${now} seats; ${MAJORITY} is a majority.`;
  if (now >= MAJORITY && after < MAJORITY) return `The government holds ${now} seats. Without them it falls to ${after}, short of the ${MAJORITY} it needs for a majority: it would govern in minority, relying on the crossbench.`;
  return `The government holds ${now} seats; without them it would hold ${after} (${MAJORITY} is a majority).`;
}

// ---------------------------------------------------------------- leaving the party
/** A member walks out of their party to sit as an independent. */
export function quitParty(s: GameState, rng: Rng, p: Person, why: string) {
  if (!p.seatId || p.party === 'IND') return;
  // New Zealand: a list MP who leaves their party leaves Parliament (the seat is the party's); the
  // next on the party's list takes it
  if (JUR.mmp && isListSeat(p.seatId) && !p.isPlayer) {
    const old = p.party;
    const seatId = p.seatId;
    fillListVacancy(s, rng, seatId, `Left the ${partyName(s, old)}, and with it their list seat: ${why}`);
    p.formerParty = old;
    p.party = 'IND';
    p.faction = '';
    p.grievance = s.date;
    news(s, { outlet: 'The National Ledger', headline: `${fullName(p)} quits the ${partyName(s, old)} over ${why}, and leaves Parliament`, tone: 'bad', about: [p.id] });
    pressure(s, blocOf(old, s.parties), -0.12, 'Events and scandals');
    return;
  }
  const seat = s.seats[p.seatId];
  const old = p.party;
  const d = SEAT_BY_ID[p.seatId];
  for (const l of [s.government.ministry, s.government.shadow]) for (const slot of l) if (slot.personId === p.id) slot.personId = '';
  p.portfolio = undefined;
  if (p.office && !/Prime Minister|Leader of the Opposition|Premier/.test(p.office)) p.office = undefined;
  p.party = 'IND';
  p.formerParty = old;
  p.faction = '';
  p.grievance = s.date;
  if (seat.memberId === p.id) seat.holder = 'IND';
  if (seat.candidates[old] === p.id) delete seat.candidates[old];
  seat.candidates.IND = p.id;
  addHistory(p, s.date, `Resigned from the ${partyName(s, old)} over ${why} to sit as an independent`);
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(p)} quits the ${partyName(s, old)} over ${why} and moves to the crossbench`, tone: 'bad', about: [p.id] });
  log(s, { kind: 'career', text: `${fullName(p)}, Member for ${d?.name ?? p.seatId}, left the ${partyName(s, old)} over ${why} to sit as an independent`, people: [p.id], seats: [p.seatId] });
  // the old party needs a new candidate
  const c = generatePerson(s, rng, { party: old, kind: 'candidate', state: d?.state ?? 'NSW', year: new Date(s.date).getFullYear(), minAge: 28, maxAge: 60 });
  c.seatId = p.seatId;
  seat.candidates[old] = c.id;
  addHistory(c, s.date, `Preselected as ${partyName(s, old)} candidate for ${d?.name ?? p.seatId}`);
  // the branches choose a new candidate for good three weeks later (the stand-in is one of the nominees)
  openVacancyBallot(s, rng, p.seatId, old);
  pressure(s, old === 'ALP' ? 'ALP' : isCoalition(old) ? 'COAL' : 'OTH', -0.18, 'Events and scandals');
  const org = s.partyOrg?.[old];
  if (org) org.stability = clamp((org.stability ?? 70) - 3, 0, 100);
}

/** Why someone would walk out: grievances, the polls, a faction at war, or their seat. */
function grievanceOf(s: GameState, rng: Rng, p: Person) {
  if (p.grievance) return 'the way they have been treated';
  const fac = s.parties[p.party]?.factions.find((f) => f.id === p.faction);
  return rng.pick([
    fac ? `the party's direction (the ${fac.name} has lost the argument)` : "the party's direction",
    'a local issue the party will not back',
    'being passed over for promotion',
    'the leadership',
    `${inGovernment(s, p.party) ? 'the government' : 'the party'}'s position on ${rng.pick(['climate', 'housing', 'immigration', 'integrity', 'the regions'])}`,
  ]);
}

/**
 * An MP is about to quit. If the player has the standing to stop it, they get a say; otherwise the
 * party's own leaders try, and the player hears about it.
 */
export function threatenToQuit(s: GameState, rng: Rng, p: Person, why?: string) {
  if (!sitting(s, p) || p.isPlayer || p.party === 'IND') return;
  const reason = why ?? grievanceOf(s, rng, p);
  const d = SEAT_BY_ID[p.seatId!];
  if (canIntervene(s, p.party)) {
    const pcTalk = Math.round(clamp(6 + (p.grievance ? 3 : 0) - p.warmth / 30, 3, 12));
    msg(s, {
      from: s.chiefOfStaffId,
      title: `${fullName(p)} is threatening to quit the party`,
      body: `${fullName(p)}, the Member for ${d?.name ?? ''}, has told the whip they are ready to resign from the ${partyName(s, p.party)} over ${reason} and sit on the crossbench. The press gallery has got wind of it.\n${numbersLine(s, p)}`,
      kind: 'challenge',
      eventId: 'defectionThreat',
      popup: true,
      choices: [
        { id: 'meet', label: 'Meet them face to face', hint: `−8 energy; ${Math.round(meetChance(s, p) * 100)}% chance they stay` },
        { id: 'concede', label: 'Give them what they want on the issue', hint: `${pcTalk} political capital; ${Math.round(clamp(0.8 + p.warmth / 300, 0.55, 0.95) * 100)}% chance` },
        { id: 'promote', label: 'Offer a committee chair or a promotion', hint: `${pcTalk + 4} political capital; very likely to work; others will notice` },
        { id: 'release', label: 'Let them go', hint: 'They sit as an independent; some say good riddance' },
      ],
      data: { personId: p.id, reason, pc: pcTalk, mpCards: [p.id] },
    });
    return;
  }
  // the party's own leaders try to keep them
  if (rng.chance(0.45)) {
    news(s, { outlet: 'The National Ledger', headline: `${fullName(p)} talked out of quitting the ${partyName(s, p.party)} after crisis talks`, tone: 'neutral', about: [p.id] });
    p.grievance = undefined;
    return;
  }
  const mine = sameSide(player(s).party, p.party);
  const oldParty = p.party;
  const listSeat = JUR.mmp && !!p.seatId && isListSeat(p.seatId);
  const listId = p.seatId;
  quitParty(s, rng, p, reason);
  if (listSeat && (mine || govParties(s).includes(oldParty) || isMP(s))) {
    const next = s.people[s.seats[listId!]?.memberId ?? ''];
    msg(s, {
      from: s.chiefOfStaffId,
      title: `${fullName(p)} has quit the ${partyName(s, oldParty)}`,
      body: `${fullName(p)}, a ${partyName(s, oldParty)} list MP, has resigned from the party over ${reason}. A list seat belongs to the party, so ${p.gender === 'Female' ? 'she' : p.gender === 'Male' ? 'he' : 'they'} also leaves Parliament.${next ? `\n${fullName(next)}, the next on the ${partyName(s, oldParty)} list at the last election, takes the seat: the numbers in the House do not change.` : ''}`,
      kind: 'info',
      popup: true,
      data: { breaking: true, mpCards: [p.id, ...(next ? [next.id] : [])] },
    });
    return;
  }
  if (mine || govParties(s).includes(p.formerParty ?? '') || isMP(s))
    msg(s, {
      from: s.chiefOfStaffId,
      title: `${fullName(p)} has quit the ${partyName(s, oldParty)}`,
      body: `${fullName(p)}, the Member for ${d?.name ?? ''}, has resigned from the ${partyName(s, oldParty)} over ${reason} and will sit as an independent.\n${numbersLine(s, p)}${mine ? '\nA leader, minister or frontbencher could court them back to the party (Party tab, Party Actions).' : ''}`,
      kind: 'info',
      popup: true,
      data: { breaking: true, mpCards: [p.id] },
    });
}

function meetChance(s: GameState, p: Person) {
  return clamp(0.3 + p.warmth / 220 + skill(s, 'persuasion') * 0.04 + (isLeader(s) ? 0.08 : 0) - (p.grievance ? 0.12 : 0), 0.08, 0.85);
}

function resolveThreat(s: GameState, rng: Rng, choice: string, data: Record<string, unknown>) {
  const p = s.people[String(data.personId)];
  if (!p || p.party === 'IND' || !sitting(s, p)) return 'It is too late: they have already gone.';
  const reason = String(data.reason ?? 'their grievances');
  const pc = Number(data.pc ?? 6);
  const stay = (how: string) => {
    p.grievance = undefined;
    addHistory(p, s.date, `Stayed in the ${partyName(s, p.party)} after ${how}`);
    news(s, { outlet: 'The National Ledger', headline: `${fullName(p)} stays in the ${partyName(s, p.party)} after ${how}`, tone: 'neutral', about: [p.id] });
    practise(s, 'persuasion');
  };
  if (choice === 'meet') {
    s.player.energy = Math.max(0, s.player.energy - 8);
    if (rng.chance(meetChance(s, p))) {
      p.warmth = clamp(p.warmth + 12, -100, 100);
      stay(`a long talk with ${fullName(player(s))}`);
      return `${fullName(p)} agreed to stay. They wanted to be heard, and you heard them.`;
    }
    quitParty(s, rng, p, reason);
    return `${fullName(p)} listened, thanked you, and resigned from the party anyway. They now sit as an independent.`;
  }
  if (choice === 'concede' || choice === 'promote') {
    const cost = choice === 'promote' ? pc + 4 : pc;
    if (s.player.pc < cost) return `You need ${cost} political capital to make that offer.`;
    s.player.pc -= cost;
    const chance = choice === 'promote' ? clamp(0.94 + p.warmth / 400, 0.8, 0.99) : clamp(0.8 + p.warmth / 300, 0.55, 0.95);
    if (rng.chance(chance)) {
      p.warmth = clamp(p.warmth + (choice === 'promote' ? 20 : 10), -100, 100);
      if (choice === 'promote') {
        p.office = p.office ?? 'Committee Chair';
        // the rest of the backbench notices that threats get results
        const org = s.partyOrg?.[p.party];
        if (org) org.stability = clamp((org.stability ?? 70) - 1, 0, 100);
      }
      stay(choice === 'promote' ? 'being offered a promotion' : 'winning concessions');
      return choice === 'promote' ? `${fullName(p)} takes the job and stays. A few backbenchers have noticed what it takes to get one.` : `${fullName(p)} accepts the concession and stays in the party.`;
    }
    quitParty(s, rng, p, reason);
    return `${fullName(p)} turned the offer down and quit the party. You are out ${cost} political capital.`;
  }
  quitParty(s, rng, p, reason);
  const org = s.partyOrg?.[p.formerParty ?? ''];
  if (org) org.stability = clamp((org.stability ?? 70) + 1, 0, 100);
  return `You let ${fullName(p)} go. They now sit on the crossbench.`;
}

// ---------------------------------------------------------------- crossing the floor
/** After the divisions: members who voted against their party. */
export function floorCrossers(s: GameState, crossings: { billId: string; ids: string[] }[]) {
  const me = player(s);
  if (me.party === 'IND') return;
  const rows: { id: string; bill: string }[] = [];
  for (const c of crossings) {
    const b = s.bills.find((x) => x.id === c.billId);
    for (const id of c.ids) {
      const p = s.people[id];
      if (!p || !sameSide(p.party, me.party)) continue;
      if (!rows.some((r) => r.id === id)) rows.push({ id, bill: b?.title ?? 'a bill' });
      addHistory(p, s.date, `Crossed the floor on the ${b?.title ?? 'bill'}`);
    }
  }
  if (!rows.length) return;
  const oneBill = new Set(rows.map((r) => r.bill)).size === 1;
  const names = rows.map((r) => (oneBill ? fullName(s.people[r.id]) : `${fullName(s.people[r.id])} (${r.bill.replace(/ \d{4}$/, '')})`));
  const list = (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]) + (oneBill ? ` on the ${rows[0].bill}` : '');
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: rows.length > 1 ? `${rows.length} ${partyName(s, me.party)} MPs cross the floor` : `${fullName(s.people[rows[0].id])} crosses the floor`, tone: 'bad', about: rows.map((r) => r.id) });
  if (canIntervene(s, me.party))
    msg(s, {
      from: s.chiefOfStaffId,
      title: rows.length > 1 ? `${rows.length} of our MPs crossed the floor` : `${fullName(s.people[rows[0].id])} crossed the floor`,
      body: `In today's divisions ${list} voted against the party. The gallery wants to know what you will do about it.`,
      kind: 'challenge',
      eventId: 'floorCrossers',
      popup: true,
      choices: [
        { id: 'talk', label: 'Have a quiet word', hint: 'Keeps the peace; they may do it again' },
        { id: 'discipline', label: 'Discipline them', hint: '2 political capital; strips any role; they may quit the party' },
        { id: 'expel', label: 'Withdraw the whip', hint: 'They are out of the party room and sit as independents' },
        { id: 'ignore', label: 'Let it go', hint: 'Party discipline slips a little' },
      ],
      data: { ids: rows.map((r) => r.id), mpCards: rows.map((r) => r.id) },
    });
  else
    msg(s, {
      from: s.chiefOfStaffId,
      title: rows.length > 1 ? `${rows.length} colleagues crossed the floor` : `${fullName(s.people[rows[0].id])} crossed the floor`,
      body: `In today's divisions ${list} voted against the ${partyName(s, me.party)}. The whips are furious.`,
      kind: 'info',
      popup: true,
      data: { mpCards: rows.map((r) => r.id) },
    });
}

function resolveCrossers(s: GameState, rng: Rng, choice: string, data: Record<string, unknown>) {
  const ids = ((data.ids as string[] | undefined) ?? []).filter((id) => s.people[id] && s.people[id].party !== 'IND');
  const org = s.partyOrg?.[player(s).party];
  if (!ids.length) return 'They have already left the party room.';
  if (choice === 'talk') {
    for (const id of ids) s.people[id].warmth = clamp(s.people[id].warmth + 4, -100, 100);
    if (org) org.stability = clamp((org.stability ?? 70) + 1, 0, 100);
    return 'A quiet word in the corridor. They know where you stand, and you know where they stand.';
  }
  if (choice === 'discipline') {
    if (s.player.pc < 2) return 'You need 2 political capital to discipline them.';
    s.player.pc -= 2;
    const quit: string[] = [];
    for (const id of ids) {
      const p = s.people[id];
      for (const l of [s.government.ministry, s.government.shadow]) for (const slot of l) if (slot.personId === p.id) slot.personId = '';
      p.portfolio = undefined;
      if (p.office && /Minister|Shadow|Chair|Whip|Secretary/.test(p.office)) p.office = undefined;
      p.warmth = clamp(p.warmth - 15, -100, 100);
      if (rng.chance(0.18 + (p.grievance ? 0.15 : 0))) {
        quitParty(s, rng, p, 'being disciplined for crossing the floor');
        quit.push(fullName(p));
      } else p.grievance = s.date;
    }
    if (org) org.stability = clamp((org.stability ?? 70) + 2, 0, 100);
    return `Disciplined.${quit.length ? ` ${quit.join(' and ')} quit the party in protest and now sit as independents.` : ' They are sulking, but they are still in the party room.'}`;
  }
  if (choice === 'expel') {
    for (const id of ids) quitParty(s, rng, s.people[id], 'crossing the floor (the whip was withdrawn)');
    if (org) org.stability = clamp((org.stability ?? 70) + 3, 0, 100);
    return `The whip is withdrawn. ${ids.length > 1 ? 'They now sit' : 'They now sit'} on the crossbench. ${numbersLine(s, s.people[ids[0]])}`;
  }
  if (org) org.stability = clamp((org.stability ?? 70) - 1.5, 0, 100);
  return 'You let it go. The backbench takes note: crossing the floor costs nothing here.';
}

// ---------------------------------------------------------------- courting independents
/** How likely an independent is to come (back) into the player's party. */
export function courtChance(s: GameState, p: Person, how: 'talk' | 'deal') {
  const me = player(s);
  const ideo = ideologyOf(p.beliefs);
  const party = s.parties[me.party];
  const dist = party ? Math.abs(ideo.econ - party.econ) + Math.abs(ideo.social - party.social) : 1;
  const formerly = p.formerParty && sameSide(p.formerParty, me.party);
  const strong = p.seatId ? personalShare(s, p, p.seatId) : 0.1;
  return clamp(0.08 + (formerly ? 0.22 : 0) - dist * 0.25 + p.warmth / 250 + skill(s, 'persuasion') * 0.03 + (how === 'deal' ? 0.28 : 0) - (p.grievance && formerly ? 0.12 : 0) - Math.max(0, strong - 0.15) * 0.8 + (isLeader(s) ? 0.06 : 0), 0.02, 0.9);
}

export function courtIndependent(s: GameState, rng: Rng, id: string | undefined, how: 'talk' | 'deal' = 'talk'): string {
  const me = player(s);
  const p = s.people[id ?? ''];
  if (!p || p.party !== 'IND' || !sitting(s, p)) return 'Pick an independent member.';
  if (!canIntervene(s, me.party)) return 'Only the leader, a minister or a frontbencher can make that offer.';
  const chance = courtChance(s, p, how);
  practise(s, 'persuasion');
  if (!rng.chance(chance)) {
    p.warmth = clamp(p.warmth + 3, -100, 100);
    return `${fullName(p)} heard you out but is staying on the crossbench${how === 'deal' ? ', and you are out the political capital' : ''}. (${Math.round(chance * 100)}% chance)`;
  }
  const seat = s.seats[p.seatId!];
  const party = me.party;
  const back = p.formerParty && sameSide(p.formerParty, party);
  // the party's candidate for the seat stands aside
  const old = s.people[seat.candidates[party] ?? ''];
  if (old && old.id !== p.id) {
    old.retired = true;
    addHistory(old, s.date, `Stood aside as candidate for ${SEAT_BY_ID[p.seatId!]?.name} when ${fullName(p)} joined the ${partyName(s, party)}`);
  }
  if (seat.candidates.IND === p.id) delete seat.candidates.IND;
  p.party = party;
  p.formerParty = undefined;
  p.grievance = undefined;
  p.warmth = clamp(p.warmth + 15, -100, 100);
  const facs = s.parties[party]?.factions ?? [];
  if (facs.length) {
    const ideo = ideologyOf(p.beliefs);
    p.faction = [...facs].sort((a, b) => Math.abs(a.econ - ideo.econ) + Math.abs(a.social - ideo.social) - (Math.abs(b.econ - ideo.econ) + Math.abs(b.social - ideo.social)))[0].id;
  }
  seat.holder = party;
  seat.candidates[party] = p.id;
  addHistory(p, s.date, `${back ? 'Rejoined' : 'Joined'} the ${partyName(s, party)} at the invitation of ${fullName(me)}`);
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(p)} ${back ? 'returns to' : 'joins'} the ${partyName(s, party)}`, tone: 'good', about: [p.id, me.id] });
  log(s, { kind: 'career', text: `${fullName(p)}, Member for ${SEAT_BY_ID[p.seatId!]?.name}, ${back ? 'rejoined' : 'joined'} the ${partyName(s, party)}`, people: [p.id] });
  pressure(s, party === 'ALP' ? 'ALP' : isCoalition(party) ? 'COAL' : 'OTH', 0.08, 'Events and scandals');
  s.player.stats.recognition += 2;
  return `${fullName(p)} ${back ? 'is back in' : 'has joined'} the ${partyName(s, party)}. ${numbersLine(s, p)}`;
}

// ---------------------------------------------------------------- winning colleagues to a faction
export function recruitChance(s: GameState, p: Person, how: 'talk' | 'offer') {
  const me = player(s);
  const party = s.parties[me.party];
  const mine = party?.factions.find((f) => f.id === me.faction);
  if (!mine) return 0;
  const ideo = ideologyOf(p.beliefs);
  const dist = Math.abs(ideo.econ - mine.econ) + Math.abs(ideo.social - mine.social);
  const theirs = party.factions.find((f) => f.id === p.faction);
  const leader = theirs && s.partyOrg?.[me.party]?.factionLeaders[theirs.id] === p.id;
  return clamp(0.15 + p.warmth / 200 - dist * 0.3 + skill(s, 'persuasion') * 0.035 + (s.player.factionInfluence ?? 10) / 300 + (how === 'offer' ? 0.25 : 0) + (theirs ? 0 : 0.15) - (leader ? 0.5 : 0), 0.02, 0.9);
}

export function recruitToFaction(s: GameState, rng: Rng, id: string | undefined, how: 'talk' | 'offer' = 'talk'): string {
  const me = player(s);
  const p = s.people[id ?? ''];
  const party = s.parties[me.party];
  const mine = party?.factions.find((f) => f.id === me.faction);
  if (!mine) return 'Join a faction first (Manage Factions).';
  if (!p || !sameSide(p.party, me.party) || p.isPlayer) return 'Pick a colleague in your party.';
  if (p.faction === me.faction) return `${fullName(p)} is already in the ${mine.name}.`;
  const chance = recruitChance(s, p, how);
  practise(s, 'persuasion');
  if (!rng.chance(chance)) {
    p.warmth = clamp(p.warmth + (how === 'offer' ? 2 : -2), -100, 100);
    return `${fullName(p)} is staying where they are. (${Math.round(chance * 100)}% chance)`;
  }
  const old = party.factions.find((f) => f.id === p.faction);
  p.faction = mine.id;
  p.warmth = clamp(p.warmth + 10, -100, 100);
  s.player.factionInfluence = clamp((s.player.factionInfluence ?? 10) + 4, 0, 100);
  // the faction they left is not pleased
  if (old) {
    const ol = s.people[s.partyOrg?.[me.party]?.factionLeaders[old.id] ?? ''];
    if (ol && !ol.isPlayer) ol.warmth = clamp(ol.warmth - 10, -100, 100);
  }
  addHistory(p, s.date, `Joined the ${mine.name}${old ? ` from the ${old.name}` : ''}, recruited by ${fullName(me)}`);
  if (rng.chance(0.4)) news(s, { outlet: 'The Daily Bulletin', headline: `${fullName(p)} switches to the ${mine.name}${old ? ` from the ${old.name}` : ''}, a coup for ${fullName(me)}`, tone: 'neutral', about: [p.id, me.id] });
  return `${fullName(p)} has joined the ${mine.name}.${old ? ` The ${old.name} is short one vote.` : ''} Faction influence +4.`;
}

// ---------------------------------------------------------------- independents found parties
const PARTY_STYLES: ((p: Person, region: string, state: string) => [string, string])[] = [
  (p, _r, st) => [`${p.last}'s ${st === 'NZ' ? 'New Zealand' : stateName(st)} Party`, `${p.last.slice(0, 4).toUpperCase()}`],
  (_p, r) => [`${r} Alliance`, `${r.split(' ')[0].slice(0, 3).toUpperCase()}A`],
  (_p, _r, st) => [st === 'NZ' ? 'The Alliance' : 'Centre Alliance', st === 'NZ' ? 'ALL' : 'CA'],
  (_p, r) => [`${r} First`, `${r.split(' ')[0].slice(0, 3).toUpperCase()}F`],
  (p) => [`${p.last} Independents`, `${p.last.slice(0, 3).toUpperCase()}I`],
];
function stateName(code: string) {
  return ({ NSW: 'New South Wales', VIC: 'Victorian', QLD: 'Queensland', WA: 'Western Australian', SA: 'South Australian', TAS: 'Tasmanian', ACT: 'Canberra', NT: 'Territory' } as Record<string, string>)[code] ?? 'Australian';
}

/** Weekly: a popular independent may found a party of their own. */
export function independentPartiesWeekly(s: GameState, rng: Rng) {
  if (s.phase !== 'term') return;
  const founded = Object.values(s.parties).filter((x) => x.id.startsWith('IP') && !x.defunct).length;
  if (founded >= 2) return;
  for (const d of SEATS) {
    const seat = s.seats[d.id];
    const p = s.people[seat.memberId];
    if (!p || p.isPlayer || p.party !== 'IND' || seat.vacant) continue;
    const share = personalShare(s, p, d.id);
    const chance = clamp((share - 0.14) * 0.03 + (p.ambition - 6) * 0.0012, 0, 0.012);
    if (!rng.chance(chance)) continue;
    foundParty(s, rng, p);
    return;
  }
}

export function foundParty(s: GameState, rng: Rng, p: Person) {
  const d = SEAT_BY_ID[p.seatId!];
  const region = (d?.region ?? d?.state ?? 'Local').replace(/^(The |the )/, '');
  const names = rng.shuffle([...PARTY_STYLES]).map((f) => f(p, region, JUR.mmp ? 'NZ' : d?.state ?? 'NSW'));
  const pickName = names.find(([n]) => !Object.values(s.parties).some((x) => x.name === n));
  if (!pickName) return;
  const [name, short0] = pickName;
  const id = 'IP' + s.idCounter++;
  const ideo = ideologyOf(p.beliefs);
  const year = new Date(s.date).getFullYear();
  const short = Object.values(s.parties).some((x) => x.short === short0) ? short0 + '2' : short0;
  s.parties[id] = {
    id,
    name,
    short,
    color: rng.pick(['#7a4bb3', '#0b8a8a', '#e67e22', '#8e44ad', '#b8860b', '#16a085', '#d35400', '#2e86de']),
    bloc: 'other',
    founded: year,
    econ: ideo.econ,
    social: ideo.social,
    factions: [{ id: 'founders', name: 'Founders', econ: ideo.econ, social: ideo.social, share: 1 }],
    custom: true,
    blurb: `Founded in ${year} by ${fullName(p)}, the independent Member for ${d?.name}${p.formerParty ? ` and a former ${partyName(s, p.formerParty)} MP` : ''}, to give ${region} a stronger voice.`,
    issues: { ...(s.parties[p.formerParty ?? '']?.issues ?? {}) },
    origin: p.formerParty,
    states: JUR.mmp ? undefined : d ? [d.state] : undefined,
  };
  s.partyOrg = s.partyOrg ?? {};
  s.partyOrg[id] = { members: rng.int(300, 1500), fee: 3, funds: 40000, officers: [], factionLeaders: { founders: p.id } };
  const seat = s.seats[p.seatId!];
  if (seat.candidates.IND === p.id) delete seat.candidates.IND;
  p.party = id;
  p.faction = 'founders';
  seat.holder = id;
  seat.candidates[id] = p.id;
  s.leaders[id] = p.id;
  s.leaderHistory[id] = [{ personId: p.id, from: s.date }];
  p.office = `Leader of the ${name}`;
  addHistory(p, s.date, `Founded the ${name}`);
  // candidates in the seats nearby where the founder's name carries
  const near = SEATS.filter((x) => x.id !== d?.id && x.state === d?.state && (x.region === d?.region || x.cls === d?.cls) && !x.list)
    .sort(() => rng.next() - 0.5)
    .slice(0, rng.int(2, 5));
  for (const x of near) {
    const c = generatePerson(s, rng, { party: id, kind: 'candidate', state: x.state, year, minAge: 30, maxAge: 62 });
    c.seatId = x.id;
    s.seats[x.id].candidates[id] = c.id;
    addHistory(c, s.date, `Preselected as ${name} candidate for ${x.name}`);
  }
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(p)} launches the ${name}`, tone: 'neutral', about: [p.id] });
  log(s, { kind: 'career', text: `${fullName(p)}, the independent Member for ${d?.name}, founded the ${name}, with candidates in ${near.length} more seats`, people: [p.id] });
  if (isMP(s))
    msg(s, {
      from: s.chiefOfStaffId,
      title: `A new party: the ${name}`,
      body: `${fullName(p)}, the independent Member for ${d?.name}, has launched the ${name} and will run candidates in ${near.map((x) => x.name).join(', ') || 'nearby seats'}. If it wins seats at the election it will be here to stay; if not, it will likely fold.`,
      kind: 'info',
      popup: true,
      data: { breaking: true, mpCards: [p.id] },
    });
}

/** Now and then an unhappy member threatens to walk: the aggrieved and the cold-shouldered most of all. */
export function defectionEvent(s: GameState, rng: Rng) {
  if (s.phase !== 'term') return;
  const pool = SEATS.map((d) => s.people[s.seats[d.id].memberId])
    .filter((p): p is Person => !!p && !p.isPlayer && p.party !== 'IND' && !Object.values(s.leaders).includes(p.id) && !p.portfolio)
    .map((p) => ({ p, w: 1 + (p.grievance ? 5 : 0) + Math.max(0, -p.warmth) / 25 + (p.seatId && (heldSeat(s, p.seatId).margin ?? 10) > 12 ? 0.5 : 0) }));
  const total = pool.reduce((a, x) => a + x.w, 0);
  let r = rng.next() * total;
  for (const x of pool) {
    r -= x.w;
    if (r <= 0) {
      threatenToQuit(s, rng, x.p);
      return;
    }
  }
}

export const DEFECTION_RESOLVERS: Record<string, (s: GameState, rng: Rng, choice: string, data: Record<string, unknown>) => string> = {
  defectionThreat: resolveThreat,
  floorCrossers: resolveCrossers,
};
