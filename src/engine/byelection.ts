import { destabEvent } from './destab';
import { syncFactionShares } from './party';
// By-elections: a vacancy is announced, writs are issued, voters go to the polls
// five to seven weeks later (several vacancies can share a polling day), and the
// count is run as its own election night.
import { contestHolder, SEAT_BY_ID, seatOutcome, normalise, lastFederal, electorateSeats } from './model';
import { JUR } from './jur';
import { generatePerson } from './people';
import { createNight, advanceNight } from './night';
import { ensureCandidate } from './election';
import { CANDIDATE_COST, eligibleSeats, runCandidatesIn } from './realign';
import { addHistory, fullName, newId } from './people';
import { msg, news, log, partyName, withRng, player, protegeIds } from './helpers';
import { addDays, fmtDate, playerPersonalVote } from './setup';
import { installCandidate } from './preselection';
import type { ElectionRecord, GameState, Person, SeatResult } from './types';
import type { Rng } from './rng';

const days = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 864e5;
function saturdayOnOrAfter(iso: string) {
  const d = new Date(iso + 'T00:00:00Z');
  return addDays(iso, (6 - d.getUTCDay() + 7) % 7);
}

/** Remove someone from the ministry, shadow ministry and any office. */
export function vacateOffices(s: GameState, p: Person) {
  for (const l of [s.government.ministry, s.government.shadow]) for (const slot of l) if (slot.personId === p.id) slot.personId = '';
  p.portfolio = undefined;
  if (p.office && !/Prime Minister|Leader of the Opposition/.test(p.office)) p.office = undefined;
}

function candidateList(s: GameState, seatId: string) {
  const seat = s.seats[seatId];
  return Object.entries(seat.candidates)
    .filter(([, id]) => s.people[id])
    .map(([party, id]) => `• ${fullName(s.people[id])} (${partyName(s, party)})${s.people[id].isPlayer ? ' (you)' : ''}`)
    .join('\n');
}

/** MMP: the next candidate on the party list takes up a vacated list seat. */
export function fillListVacancy(s: GameState, rng: Rng, seatId: string, cause: string) {
  const seat = s.seats[seatId];
  if (!seat) return;
  const party = seat.holder;
  const old = s.people[seat.memberId];
  if (old) {
    addHistory(old, s.date, `Left Parliament as a list MP: ${cause.replace(/\s+/g, ' ').trim()}`);
    vacateOffices(s, old);
    if (!old.isPlayer) old.retired = true;
    if (old.seatId === seatId) old.seatId = undefined;
  }
  const sitting = new Set(Object.values(s.seats).map((x) => x.memberId));
  // the next on the list the party took to the last election, passing over anyone already in the
  // House, retired or dead; failing that, the party's best candidate not already in the House
  const list = s.lastLists?.[party] ?? [];
  const fromList = list.map((x) => s.people[x.id]).find((p) => p && p.alive !== false && !p.retired && !sitting.has(p.id) && p.party === party && !p.senate);
  const next =
    fromList ??
    Object.values(s.people)
      .filter((p) => p.party === party && p.alive !== false && !p.retired && !p.isPlayer && !sitting.has(p.id) && (p.kind === 'candidate' || p.kind === 'politician') && !p.senate)
      .sort((a, b) => b.quality - a.quality)[0] ??
    generatePerson(s, rng, { party, kind: 'candidate', state: JUR.id === 'nz' ? 'NI' : 'NSW', year: new Date(s.date).getFullYear(), minAge: 30, maxAge: 62, quality: rng.range(4, 7) });
  next.seatId = seatId;
  next.kind = 'politician';
  next.firstElected = next.firstElected ?? new Date(s.date).getFullYear();
  const rank = list.findIndex((x) => x.id === next.id);
  addHistory(next, s.date, `Entered Parliament as a ${partyName(s, party)} list MP${rank >= 0 ? `, number ${rank + 1} on the party's list at the last election` : ', the next on the list'}`);
  seat.memberId = next.id;
  seat.vacant = false;
  seat.retiring = false;
  log(s, { kind: 'election', text: `${fullName(next)} replaces ${old ? fullName(old) : 'a list MP'} as a ${partyName(s, party)} list MP`, people: [next.id] });
  news(s, { outlet: 'The National Ledger', headline: `${fullName(next)} enters Parliament off the ${partyName(s, party)} list`, tone: 'neutral', about: [next.id] });
}

/**
 * Announce a vacancy. Close to a general election (or once writs are out) no
 * by-election is held and the seat stays vacant until polling day.
 */
function tuesdayOnOrAfter(iso: string) {
  const d = new Date(iso + 'T00:00:00Z');
  while (d.getUTCDay() !== 2) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function callByElection(s: GameState, rng: Rng, seatId: string, cause: string, opts: { keepCandidate?: boolean; pollDate?: string } = {}) {
  const seat = s.seats[seatId];
  const d = SEAT_BY_ID[seatId];
  s.byElections = s.byElections ?? [];
  if (s.byElections.some((b) => b.seatId === seatId)) return;
  // Hare-Clark parliaments hold no by-elections: the departing member's ballots are recounted
  if (JUR.hareClark && d.electorate) return countback(s, rng, seatId, cause);
  // MMP: a list MP's place goes to the next person on the party's list, with no by-election
  if (d?.list || seatId.startsWith('list-')) return fillListVacancy(s, rng, seatId, cause);
  const member = s.people[seat.memberId];
  if (member) {
    // the reason goes on the record (their Pollypedia page)
    addHistory(member, s.date, `Left the seat of ${d.name}: ${cause.replace(/\s+/g, ' ').trim()}`);
    vacateOffices(s, member);
    if (!member.isPlayer) member.retired = true;
    if (!opts.keepCandidate && seat.candidates[seat.holder] === member.id) delete seat.candidates[seat.holder];
  }
  seat.vacant = true;
  seat.retiring = true;
  if (seat.holder !== 'IND') ensureCandidate(s, rng, seatId, seat.holder);
  for (const p of ['ALP', 'GRN']) if (!seat.candidates[p] && (lastFederal(s)?.seats[seatId]?.candidates.some((c) => c.party === p) ?? true)) ensureCandidate(s, rng, seatId, p);

  if (s.writsIssued || days(s.date, s.electionDate) < 150) {
    news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `No by-election for ${d.name}: seat to be filled at the general election`, tone: 'neutral', about: [seatId] });
    msg(s, { from: s.chiefOfStaffId, title: `${d.name} is vacant`, body: `${cause}\n\nWith the general election so close, the Speaker will not issue writs for a by-election. ${d.name} stays vacant until the federal election on ${fmtDate(s.electionDate)}.`, kind: 'info', popup: true });
    return;
  }
  byElectionEntrants(s, rng, seatId);
  // writs issued in the next week; join a by-election already called if it is far enough away
  // the United States: the governor sets a special election on a Tuesday, two to four months away
  const join = JUR.presidential ? undefined : s.byElections.find((b) => days(s.date, b.pollDate) >= 28);
  const pollDate = opts.pollDate ?? (join ? join.pollDate : JUR.presidential ? tuesdayOnOrAfter(addDays(s.date, rng.int(70, 120))) : saturdayOnOrAfter(addDays(s.date, rng.int(35, 48))));
  s.byElections.push({ seatId, cause, announced: s.date, pollDate });
  const others = s.byElections.filter((b) => b.pollDate === pollDate && b.seatId !== seatId).map((b) => SEAT_BY_ID[b.seatId].name);
  log(s, { kind: 'election', text: `By-election called for ${d.name} on ${fmtDate(pollDate)}`, seats: [seatId] });
  news(s, { outlet: 'The National Ledger', headline: `${d.name} by-election set for ${fmtDate(pollDate, { day: 'numeric', month: 'long' })}`, tone: 'neutral', about: [seatId] });
  msg(s, {
    from: s.chiefOfStaffId,
    title: `By-election in ${d.name}`,
    body: `${cause}\n\nThe Speaker has issued writs. Polling day is ${fmtDate(pollDate)}.${others.length ? ` It will be held on the same day as the ${others.join(' and ')} by-election${others.length > 1 ? 's' : ''}.` : ''}\n\nCandidates so far:\n${candidateList(s, seatId)}\n\nCampaign actions in ${d.name} count until polling day.`,
    kind: 'info',
    popup: true,
  });
}

/**
 * A casual vacancy under Hare-Clark: the departing member's votes are recounted among the
 * candidates who stood and lost at the last election, and the party's best-placed runner takes the
 * seat (a new candidate of the same party when none is left). The player wins it if they stood for
 * that party in the electorate and are not already a member.
 */
function countback(s: GameState, rng: Rng, seatId: string, cause: string) {
  if (JUR.listPR) return listSubstitute(s, rng, seatId, cause);
  const seat = s.seats[seatId];
  const d = SEAT_BY_ID[seatId];
  const party = seat.holder;
  const member = s.people[seat.memberId];
  if (member) {
    addHistory(member, s.date, `Left the House: ${cause.replace(/\s+/g, ' ').trim()}`);
    vacateOffices(s, member);
    if (!member.isPlayer) member.retired = true;
  }
  const sitting = new Set(Object.values(s.seats).map((x) => x.memberId));
  const siblings = electorateSeats(seatId);
  const where = d.electorate ?? d.name;
  const places = siblings.length;
  // who may contest it: the unsuccessful candidates at the last election in this electorate
  // who are still eligible and choose to nominate (in practice most do, and every one of the
  // departing member's own party does)
  const seen = new Set<string>();
  const pool: Person[] = [];
  for (const x of siblings)
    for (const [pt, id] of Object.entries(s.seats[x.id].candidates)) {
      const p = s.people[id];
      if (!p || seen.has(p.id) || p.retired || p.alive === false || sitting.has(p.id) || p.id === member?.id) continue;
      seen.add(p.id);
      if (p.isPlayer || pt === party || rng.chance(0.65)) pool.push(p);
    }
  // nobody from the party left on the ballot: the party nominates a new candidate
  if (!pool.some((p) => p.party === party)) {
    const c = generatePerson(s, rng, { party, kind: 'candidate', state: d.state, year: new Date(s.date).getFullYear(), minAge: 28, maxAge: 60 });
    c.seatId = seatId;
    addHistory(c, s.date, `Nominated by the ${partyName(s, party)} for the ${where} countback`);
    pool.push(c);
  }
  // the ballot papers: the quota the departing member was elected on at the last election
  const turnout = 0.88;
  const formal = Math.round(d.enrolment * places * turnout * 0.96);
  const quota = Math.floor(formal / (places + 1)) + 1;
  // on those papers, voters numbered the member's running mates next, then the rest of the field
  const weight = (p: Person) => (p.party === party ? 7 : p.party === 'IND' ? 0.9 : 1.2) * (2 + (p.quality ?? 5)) * rng.range(0.75, 1.25) * (p.isPlayer ? 1.15 : 1);
  const w = Object.fromEntries(pool.map((p) => [p.id, weight(p)]));
  const tw = Object.values(w).reduce((a, b) => a + b, 0);
  let counts: Record<string, number> = Object.fromEntries(pool.map((p) => [p.id, Math.round((w[p.id] / tw) * quota * 0.97)]));
  const exhaustedStart = quota - Object.values(counts).reduce((a, b) => a + b, 0);
  const rounds: { counts: Record<string, number>; excluded?: string; exhausted: number }[] = [{ counts: { ...counts }, exhausted: exhaustedStart }];
  let exhausted = exhaustedStart;
  let winnerId: string | undefined;
  for (let guard = 0; guard < 40; guard++) {
    const live = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const total = live.reduce((a, [, v]) => a + v, 0);
    // an absolute majority of the papers still in the count wins the vacancy
    if (live[0][1] * 2 > total || live.length === 1) {
      winnerId = live[0][0];
      break;
    }
    const [outId, outVotes] = live[live.length - 1];
    const out = s.people[outId];
    const rest = live.slice(0, -1).map(([id]) => id);
    const next: Record<string, number> = Object.fromEntries(rest.map((id) => [id, counts[id]]));
    // the excluded candidate's papers go to the next preference shown: their own party first
    const same = rest.filter((id) => s.people[id]?.party === out?.party);
    const shares = rest.map((id) => [id, (same.includes(id) ? 6 : 1) * (w[id] ?? 1)] as const);
    const st = shares.reduce((a, [, x]) => a + x, 0);
    const leak = Math.round(outVotes * (same.length ? 0.04 : 0.12));
    for (const [id, x] of shares) next[id] += Math.round(((outVotes - leak) * x) / st);
    exhausted += leak;
    counts = next;
    rounds.push({ counts: { ...counts }, excluded: outId, exhausted });
  }
  const next = s.people[winnerId!] ?? pool[0];
  const newParty = next.party;
  for (const x of siblings) if (s.seats[x.id].candidates[newParty] === next.id) delete s.seats[x.id].candidates[newParty];
  seat.candidates[newParty] = next.id;
  seat.holder = newParty;
  seat.memberId = next.id;
  seat.vacant = false;
  seat.retiring = false;
  seat.firstTermHolder = true;
  next.seatId = seatId;
  next.kind = 'politician';
  next.firstElected = new Date(s.date).getFullYear();
  const fin = rounds[rounds.length - 1].counts;
  const finTotal = Object.values(fin).reduce((a, b) => a + b, 0);
  const pct = ((fin[next.id] ?? 0) / Math.max(1, finTotal)) * 100;
  const rec = { id: newId(s, 'cb'), seatId, electorate: where, date: s.date, departedId: member?.id, party, quota, places, contenders: pool.map((p) => p.id), rounds, winnerId: next.id, pct };
  (s.countbacks = s.countbacks ?? []).push(rec);
  addHistory(next, s.date, `Elected Member for ${where} on a countback of ${member ? fullName(member) : 'the departing member'}'s ${quota.toLocaleString()} ballot papers (${pct.toFixed(1)}%)`);
  for (const p of pool) if (p.id !== next.id) addHistory(p, s.date, `Contested the ${where} countback (${(((rounds[0].counts[p.id] ?? 0) / quota) * 100).toFixed(1)}% on the first count)`);
  log(s, { kind: 'election', text: `${where}: ${fullName(next)} (${partyName(s, newParty)}) fills the vacancy on a countback of ${quota.toLocaleString()} papers${newParty !== party ? `, a gain from ${partyName(s, party)}` : ''}`, seats: [seatId], people: [next.id] });
  news(s, { outlet: 'The National Ledger', headline: newParty !== party ? `Countback upset in ${where}: ${fullName(next)} takes ${partyName(s, party)} seat` : `Countback in ${where}: ${fullName(next)} joins the House for ${partyName(s, newParty)}`, tone: 'neutral', about: [seatId] });
  const me = player(s);
  if (next.id === me.id) s.player.role = 'backbencher';
  msg(s, {
    from: s.chiefOfStaffId,
    title: next.id === me.id ? `You are elected for ${where}` : `Countback in ${where}`,
    body: `${cause}\n\nThere is no by-election under Hare-Clark. The ${JUR.id === 'act' ? 'Electoral Commission' : 'Tasmanian Electoral Commission'} recounted the ${quota.toLocaleString()} ballot papers that elected ${member ? fullName(member) : 'the departing member'} at the last election, among the ${pool.length} unsuccessful candidates who nominated. ${fullName(next)} (${partyName(s, newParty)}) won ${pct.toFixed(1)}% of them${rounds.length > 1 ? ` after ${rounds.length - 1} exclusion${rounds.length > 2 ? 's' : ''}` : ' on the first count'}${next.id === me.id ? '. You are now a Member.' : '.'}`,
    kind: 'info',
    popup: true,
    data: { countback: rec.id },
  });
}

/**
 * List PR: there are no by-elections. A member who leaves is replaced by the next candidate on their
 * party's list in the constituency (the first substitute), who serves the rest of the term.
 */
function listSubstitute(s: GameState, rng: Rng, seatId: string, cause: string) {
  const seat = s.seats[seatId];
  const d = SEAT_BY_ID[seatId];
  const party = seat.holder;
  const member = s.people[seat.memberId];
  if (member) {
    addHistory(member, s.date, `Left the ${JUR.house}: ${cause.replace(/\s+/g, ' ').trim()}`);
    vacateOffices(s, member);
    if (!member.isPlayer) member.retired = true;
  }
  const sitting = new Set(Object.values(s.seats).map((x) => x.memberId));
  const siblings = electorateSeats(seatId);
  const where = d.electorate ?? d.name;
  // the party's list in the constituency, in order: the first who is not already sitting takes the seat
  const list = [...new Set(siblings.map((x) => s.seats[x.id].candidates[party]).filter(Boolean))]
    .map((id) => s.people[id!])
    .filter((p): p is Person => !!p && p.alive !== false && !p.retired && !sitting.has(p.id) && p.id !== member?.id)
    .sort((a, b) => (a.listRank ?? 99) - (b.listRank ?? 99));
  let next = list[0];
  if (!next) {
    next = generatePerson(s, rng, { party, kind: 'candidate', state: d.state, year: new Date(s.date).getFullYear(), minAge: 28, maxAge: 60 });
    next.listRank = siblings.length + 1;
    addHistory(next, s.date, `Named by the ${partyName(s, party)} as substitute for ${where}`);
  }
  for (const x of siblings) if (s.seats[x.id].candidates[party] === next.id) delete s.seats[x.id].candidates[party];
  seat.candidates[party] = next.id;
  seat.memberId = next.id;
  seat.vacant = false;
  seat.retiring = false;
  seat.firstTermHolder = true;
  next.seatId = seatId;
  next.kind = 'politician';
  next.firstElected = new Date(s.date).getFullYear();
  addHistory(next, s.date, `Took the seat in the ${JUR.house} for ${where} as the next on the ${partyName(s, party)} list`);
  log(s, { kind: 'election', text: `${where}: ${fullName(next)} (${partyName(s, party)}) takes the seat as the next on the list`, seats: [seatId], people: [next.id] });
  news(s, { outlet: 'The National Ledger', headline: `${fullName(next)} enters the ${JUR.house} for ${where}`, tone: 'neutral', about: [seatId] });
  const me = player(s);
  if (next.id === me.id) s.player.role = 'backbencher';
  msg(s, {
    from: s.chiefOfStaffId,
    title: next.id === me.id ? `You enter the ${JUR.house} for ${where}` : `A new member for ${where}`,
    body: `${cause}\n\nThere are no by-elections under list PR: the seat passes to the next candidate on the ${partyName(s, party)} list in ${where}. ${fullName(next)}${next.listRank ? ` (#${Math.round(next.listRank)} on the list)` : ''} takes it for the rest of the term${next.id === me.id ? '. You are now a Member.' : '.'}`,
    kind: 'info',
    popup: true,
  });
}

/**
 * By-elections draw parties that would not normally stand in a seat: One Nation and the
 * minor parties see a cheap platform, and a local independent often has a go. A player who
 * leads a party with no candidate there is asked whether to put one up.
 */
function byElectionEntrants(s: GameState, rng: Rng, seatId: string) {
  const seat = s.seats[seatId];
  const d = SEAT_BY_ID[seatId];
  const me = player(s);
  const myParty = me.party;
  const iLead = s.leaders[myParty === 'LNP' ? 'LIB' : myParty] === me.id;
  const joined: string[] = [];
  for (const [pid, party] of Object.entries(s.parties)) {
    if (party.defunct || pid === 'OTH' || pid === 'IND' || seat.candidates[pid]) continue;
    if (iLead && pid === myParty) continue; // the player decides for their own party
    if (!eligibleSeats(s, pid).some((x) => x.id === seatId)) continue;
    const chance = pid === 'ONP' ? 0.75 : pid === 'NAT' || pid === 'LIB' ? (seat.holder === 'ALP' ? 0.2 : 0) : party.contestAll ? 0.85 : ['TOP', 'FF', 'LCA', 'LBT', 'AJP', 'SFF', 'SOC', 'PF', 'ACP', 'CIT'].includes(pid) ? 0.32 : 0.15;
    if (!rng.chance(chance)) continue;
    ensureCandidate(s, rng, seatId, pid);
    joined.push(party.short);
  }
  if (!seat.candidates.IND && rng.chance(seat.holder === 'IND' ? 0.9 : 0.4)) {
    ensureCandidate(s, rng, seatId, 'IND');
    joined.push('a local independent');
  }
  if (joined.length) news(s, { outlet: 'The National Ledger', headline: `${d.name} by-election draws ${joined.slice(0, 3).join(', ')}${joined.length > 3 ? ` and ${joined.length - 3} more` : ''}`, tone: 'neutral', about: [seatId] });
  // a party leader handpicks their party's by-election candidate: a protégé, a fresh face, or the branches' choice
  const pros = protegeIds(s).map((id) => s.people[id]).filter((p) => p && p.party === myParty && !(p.seatId && s.seats[p.seatId]?.memberId === p.id) && p.alive && !p.retired);
  const proChoices = pros.slice(0, 3).map((p) => ({ id: `pro:${p.id}`, label: `Handpick ${fullName(p)}`, hint: `Your protégé (quality ${Math.round(p.quality)}/10)` }));
  if (iLead && seat.candidates[myParty]) {
    const cur = s.people[seat.candidates[myParty]];
    msg(s, {
      from: s.chiefOfStaffId,
      title: `Handpick the ${s.parties[myParty]?.short ?? 'party'} candidate for ${d.name}`,
      body: `As leader you can choose who carries the party's colours in the ${d.name} by-election, rather than wait for a branch ballot.${cur && !cur.isPlayer ? ` The branches' nominee is ${fullName(cur)}.` : ''}`,
      kind: 'challenge',
      eventId: 'byPick',
      data: { seat: seatId },
      choices: [
        ...proChoices,
        { id: 'member', label: pros.length ? 'Handpick a fresh face' : 'Handpick a party member', hint: 'A new candidate chosen by head office' },
        ...(cur && !cur.isPlayer ? [{ id: 'branch', label: `Endorse ${fullName(cur)}`, hint: "The branches' nominee" }] : []),
        ...(!me.seatId || s.seats[me.seatId]?.memberId !== me.id ? [{ id: 'self', label: 'Stand yourself', hint: 'Lead from the front' }] : []),
      ],
      popup: true,
    });
  }
  if (iLead && !seat.candidates[myParty] && eligibleSeats(s, myParty).some((x) => x.id === seatId)) {
    const org = s.partyOrg?.[myParty];
    msg(s, {
      from: s.chiefOfStaffId,
      title: `Will the ${s.parties[myParty]?.short ?? 'party'} run in ${d.name}?`,
      body: `A by-election in ${d.name} is a chance to test the party's support and raise its profile. ${partyName(s, myParty)} has no candidate there.
A candidate costs $${CANDIDATE_COST.toLocaleString('en-AU')} of party funds (head office has ${org ? `$${Math.round(org.funds).toLocaleString('en-AU')}` : 'limited funds'}).`,
      kind: 'challenge',
      eventId: 'byRun',
      data: { seat: seatId },
      choices: [
        ...proChoices,
        { id: 'run', label: pros.length ? 'Preselect a fresh candidate' : 'Preselect a candidate', hint: `$${CANDIDATE_COST.toLocaleString('en-AU')} of party funds` },
        ...(!me.seatId || s.seats[me.seatId]?.memberId !== me.id ? [{ id: 'self', label: 'Stand yourself', hint: 'Lead from the front in a winnable fight' }] : []),
        { id: 'skip', label: 'Sit this one out' },
      ],
      popup: true,
    });
  }
}

/** The player's answer: run a candidate (or themselves) in a by-election. */
export function resolveByRun(s: GameState, rng: Rng, choice: string, seatId: string) {
  const d = SEAT_BY_ID[seatId];
  if (!(s.byElections ?? []).some((b) => b.seatId === seatId)) return 'The by-election is over.';
  const me = player(s);
  if (choice === 'skip') return `The party will not contest ${d.name}.`;
  if (choice.startsWith('pro:')) return handpick(s, rng, seatId, choice.slice(4));
  if (choice === 'self') {
    const old = me.seatId && s.seats[me.seatId]?.candidates[me.party] === me.id ? me.seatId : undefined;
    if (old && old !== seatId) delete s.seats[old].candidates[me.party];
    s.seats[seatId].candidates[me.party] = me.id;
    me.seatId = seatId;
    settleBallots(s, seatId, me.party, me.id);
    addHistory(me, s.date, `Stood for ${d.name} at the by-election`);
    news(s, { outlet: 'The National Ledger', headline: `${fullName(me)} to contest ${d.name} by-election`, tone: 'neutral', about: [me.id, seatId] });
    s.seats[seatId].playerPop = playerPersonalVote(s);
    return `You are the ${partyName(s, me.party)} candidate for ${d.name}. Campaign hard: polling day is close.`;
  }
  return runCandidatesIn(s, rng, [seatId], d.name);
}

/** A handpicked candidate is final: no branch ballot (this season's, a vacancy ballot, or a queued
 *  nomination) can unseat them, and they are not still standing anywhere else. */
export function settleBallots(s: GameState, seatId: string, party: string, personId: string) {
  const same = (r: { kind: string; seatId?: string; party: string }) => r.kind === 'seat' && r.seatId === seatId && (r.party === party || (party === 'LNP' && r.party === 'LIB'));
  if (s.primary && !s.primary.done) {
    s.primary.races = s.primary.races.filter((r) => !same(r));
    for (const r of s.primary.races) r.cands = r.cands.filter((c) => c.id !== personId);
  }
  s.primaryBy = (s.primaryBy ?? []).map((b) => ({ ...b, races: b.races.filter((r) => !same(r)) })).filter((b) => b.races.length);
  s.primaryQueue = (s.primaryQueue ?? []).filter((q) => q.personId !== personId && !(q.seatId === seatId));
  s.preselections = (s.preselections ?? []).filter((c) => !(c.seatId === seatId && c.party === party));
}

/** The leader's handpicked candidate for a by-election. */
function handpick(s: GameState, rng: Rng, seatId: string, personId: string) {
  const d = SEAT_BY_ID[seatId];
  const p = s.people[personId];
  const me = player(s);
  if (!p) return 'They are not available.';
  installCandidate(s, rng, seatId, me.party, p.id);
  p.seatId = seatId;
  settleBallots(s, seatId, me.party, p.id);
  addHistory(p, s.date, `Handpicked by the party leader to contest the ${d.name} by-election`);
  news(s, { outlet: 'The National Ledger', headline: `${fullName(me)} handpicks ${fullName(p)} for the ${d.name} by-election`, tone: 'neutral', about: [p.id, seatId] });
  return `${fullName(p)} is the ${partyName(s, me.party)} candidate for ${d.name}.`;
}

/** The leader's choice for a by-election their party already contests. */
export function resolveByPick(s: GameState, rng: Rng, choice: string, seatId: string) {
  const d = SEAT_BY_ID[seatId];
  if (!(s.byElections ?? []).some((b) => b.seatId === seatId)) return 'The by-election is over.';
  const me = player(s);
  if (choice.startsWith('pro:')) return handpick(s, rng, seatId, choice.slice(4));
  if (choice === 'self') return resolveByRun(s, rng, 'self', seatId);
  if (choice === 'member') {
    const p = generatePerson(s, rng, { party: me.party, kind: 'candidate', state: d.state, year: new Date(s.date).getFullYear(), minAge: 30, maxAge: 58, quality: rng.range(5, 8) });
    return handpick(s, rng, seatId, p.id);
  }
  const cur = s.people[s.seats[seatId].candidates[me.party] ?? ''];
  return cur ? `You endorse ${fullName(cur)} for ${d.name}.` : 'Noted.';
}

/** Weekly: 30-day reminders, and cancelling by-elections overtaken by a general election. */
export function byElectionTick(s: GameState) {
  if (!s.byElections?.length) return;
  if (s.writsIssued) {
    for (const b of s.byElections) news(s, { outlet: 'The National Ledger', headline: `${SEAT_BY_ID[b.seatId].name} by-election abandoned: the seat will be decided at the general election`, tone: 'neutral', about: [b.seatId] });
    s.byElections = [];
    return;
  }
  const byDate: Record<string, string[]> = {};
  for (const b of s.byElections) if (!b.reminded && days(s.date, b.pollDate) <= 30) (byDate[b.pollDate] = byDate[b.pollDate] ?? []).push(b.seatId);
  for (const [date, seats] of Object.entries(byDate)) {
    for (const b of s.byElections) if (seats.includes(b.seatId)) b.reminded = true;
    const names = seats.map((id) => SEAT_BY_ID[id].name);
    msg(s, {
      from: s.chiefOfStaffId,
      title: `30 days to the ${names.join(' and ')} by-election${seats.length > 1 ? 's' : ''}`,
      body: `Polling day is ${fmtDate(date)}.\n\n${seats.map((id) => `${SEAT_BY_ID[id].name}:\n${candidateList(s, id)}`).join('\n\n')}\n\nBy-elections usually swing against the government. Every campaign action in ${names.join(' and ')} counts.`,
      kind: 'action',
      popup: true,
    });
  }
  // the AI campaigns hard in by-election seats
  for (const b of s.byElections) {
    const seat = s.seats[b.seatId];
    for (const p of Object.keys(seat.candidates)) if (!s.people[seat.candidates[p]]?.isPlayer) seat.campaign[p] = (seat.campaign[p] ?? 0) + 0.05;
  }
}

/** By-elections whose polling day falls in the coming week. */
export function dueByElections(s: GameState): string[] {
  const end = addDays(s.date, 7);
  const due = (s.byElections ?? []).filter((b) => b.pollDate < end);
  if (!due.length) return [];
  const first = due.map((b) => b.pollDate).sort()[0];
  return due.filter((b) => b.pollDate === first).map((b) => b.seatId);
}

export function startByElectionNight(s: GameState, seatIds: string[]) {
  const date = (s.byElections ?? []).find((b) => seatIds.includes(b.seatId))?.pollDate ?? s.date;
  withRng(s, (rng) => {
    s.night = createNight(s, rng, { seats: seatIds, byElection: true, date });
  });
  s.night!.causes = Object.fromEntries((s.byElections ?? []).filter((b) => seatIds.includes(b.seatId)).map((b) => [b.seatId, b.cause]));
  s.phase = 'byElectionNight';
  advanceNight(s, s.night!, 1080);
}

export function finishByElection(s: GameState) {
  const night = s.night;
  if (!night) return;
  advanceNight(s, night, 1440 * 5);
  const lines: string[] = [];
  const before = Object.fromEntries(Object.keys(night.seats).map((id) => [id, s.seats[id].holder]));
  withRng(s, (rng) => {
    for (const [id, ns] of Object.entries(night.seats)) lines.push(recordByElection(s, rng, id, normalise(ns.counted), night.date, ns.countedTotal, night.turnout * 100));
  });
  const ids = Object.keys(night.seats);
  // a lost by-election (or a big swing against) puts the losing party's leader under pressure
  for (const id of ids) {
    const prev = before[id];
    const now = s.seats[id].holder;
    if (prev && now !== prev) destabEvent(s, prev, 28, `losing the ${SEAT_BY_ID[id].name} by-election`);
  }
  syncFactionShares(s);
  s.byElections = (s.byElections ?? []).filter((b) => !ids.includes(b.seatId));
  s.night = undefined;
  s.phase = s.writsIssued ? 'campaign' : 'term';
  const recs = s.elections.filter((e) => e.kind === 'by-election' && e.date === night.date && ids.some((id) => e.seats[id])).map((e) => e.id);
  msg(s, { from: s.chiefOfStaffId, title: ids.length > 1 ? 'By-election results' : `${SEAT_BY_ID[ids[0]].name} by-election result`, body: lines.join('\n\n'), kind: 'info', popup: true, data: { byResults: recs } });
}

function recordByElection(s: GameState, _rng: Rng, seatId: string, prim: Record<string, number>, date: string, formal: number, turnout: number): string {
  const seat = s.seats[seatId];
  const d = SEAT_BY_ID[seatId];
  const oldHolder = contestHolder(s, seatId);
  const oldMember = s.people[seat.memberId];
  const o = seatOutcome(s, seatId, prim);
  const winnerId = seat.candidates[o.winner];
  const prev = lastFederal(s)?.seats[seatId];
  let swing: number | undefined;
  const pw = prev?.tcp.find((t) => t.party === o.winner);
  if (JUR.mmp || JUR.fptp) {
    // first past the post: the swing is the change in the winner's share of the vote
    const was = prev?.candidates.find((c) => c.party === o.winner)?.pct;
    const now = prim[o.winner];
    if (was !== undefined && now !== undefined) swing = now - was;
  } else if (pw && prev?.tcp.some((t) => t.party === o.tcp[1].party)) swing = o.tcp[0].pct - pw.pct;
  const result: SeatResult = {
    seatId,
    winner: o.winner,
    winnerId,
    candidates: Object.entries(prim)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([party, pct]) => ({ party, pct, votes: Math.round((pct / 100) * formal), personId: seat.candidates[party] })),
    tcp: o.tcp.map((t) => ({ party: t.party, pct: t.pct, votes: Math.round((t.pct / 100) * formal), personId: seat.candidates[t.party] })),
    tppAlp: o.tppAlp,
    enrolment: d.enrolment,
    turnout,
    informal: 5.5,
    formal,
    prevHolder: oldHolder,
    swing,
    rounds: o.rounds,
  };
  const rec: ElectionRecord = {
    id: newId(s, 'by'),
    label: `${new Date(date).getFullYear()} ${d.name} by-election`,
    date,
    kind: 'by-election',
    real: false,
    seats: { [seatId]: result },
    partySeats: { [o.winner]: 1 },
    primary: {},
    tpp: o.tppAlp,
    causes: s.night?.causes?.[seatId] ? { [seatId]: s.night.causes[seatId] } : s.byElections?.find((b) => b.seatId === seatId)?.cause ? { [seatId]: s.byElections.find((b) => b.seatId === seatId)!.cause } : undefined,
    turnout,
  };
  s.elections.push(rec);
  seat.holder = o.winner;
  seat.memberId = winnerId;
  seat.vacant = false;
  seat.retiring = false;
  seat.firstTermHolder = true;
  const w = s.people[winnerId];
  if (w) {
    addHistory(w, date, `Won the ${d.name} by-election (${JUR.mmp || JUR.fptp ? `${(result.candidates.find((c) => c.party === o.winner)?.pct ?? 0).toFixed(1)}% of the vote` : `${o.tcp[0].pct.toFixed(1)}% 2CP`})`);
    w.kind = 'politician';
    w.seatId = seatId;
    w.firstElected = new Date(date).getFullYear();
  }
  for (const c of result.candidates) {
    const p = c.personId ? s.people[c.personId] : undefined;
    if (p && p.id !== winnerId) addHistory(p, date, `Unsuccessful ${partyName(s, c.party)} candidate at the ${d.name} by-election (${c.pct.toFixed(1)}%)`);
  }
  if (oldMember && oldMember.id !== winnerId && oldMember.isPlayer) s.player.role = s.seats[seatId].candidates[oldMember.party] === oldMember.id ? 'candidate' : 'member';
  const gain = o.winner !== oldHolder;
  log(s, { kind: 'election', text: `${d.name} by-election: ${partyName(s, o.winner)} ${gain ? `gain from ${partyName(s, oldHolder)}` : 'retain'} (${JUR.mmp || JUR.fptp ? `${(result.candidates.find((c) => c.party === o.winner)?.pct ?? 0).toFixed(1)}% of the vote` : `${o.tcp[0].pct.toFixed(1)}% 2CP`})`, seats: [seatId], people: winnerId ? [winnerId] : [] });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: gain ? `${partyName(s, o.winner)} snatches ${d.name} in by-election upset` : `${partyName(s, o.winner)} holds ${d.name} at by-election`, tone: 'neutral', about: [seatId] });
  if (w?.isPlayer) {
    s.player.role = 'backbencher';
    seat.playerPop = playerPersonalVote(s);
  }
  const me = player(s);
  const fpp = JUR.mmp || JUR.fptp;
  const ranked = [...result.candidates].sort((a, b) => b.pct - a.pct);
  const wonC = ranked[0];
  const runC = ranked[1];
  const swingText = swing !== undefined ? `, a ${Math.abs(swing).toFixed(1)}% swing ${swing >= 0 ? 'to' : 'against'} ${partyName(s, o.winner)}` : '';
  return `${d.name}: ${partyName(s, o.winner)} ${gain ? `GAIN from ${partyName(s, oldHolder)}` : 'retain'}. ${w ? fullName(w) : 'The candidate'}${w?.id === me.id ? ' (you)' : protegeIds(s).includes(w?.id ?? '') ? ' (your protégé)' : ''} won ${fpp ? `${(wonC?.pct ?? 0).toFixed(1)}% of the vote, ${((wonC?.pct ?? 0) - (runC?.pct ?? 0)).toFixed(1)} points clear of ${partyName(s, runC?.party ?? o.tcp[1].party)}` : `${o.tcp[0].pct.toFixed(1)}% after preferences against ${partyName(s, o.tcp[1].party)}`}${swingText}.`;
}
