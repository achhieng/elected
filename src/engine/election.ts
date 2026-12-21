import { leadershipPrompt } from './usLeadership';
import { blocPolitics } from './mmp';
import { postElectionTeam } from './reshuffle';
import { allocateCoalition, offerToPlayer } from './coalition';
import { electionWinBonus } from './decisions';
import { electSpeaker } from './speaker';
import { startFormation, concludeFormation, openParliament } from './formation';
import { partyList, lockLists, clearLists } from './partyList';
import { adoptReform } from './electoral';
import { destabEvent } from './destab';
import { eligibleSeats, realignAfterElection } from './realign';
import { isCoalition, blocOf, BLOCS, MINOR_PARTIES, type PollBloc } from '../data/parties';
import { PORTFOLIOS } from '../data/creator';
import { contestHolder, SEATS, SEAT_BY_ID, STATES, hareClarkPeople, flowFor, modelPrimaries, seatOutcome, normalise, coalitionSeats, MAJORITY, lastFederal, listPlace, seatStateDefaults, syncListPlaces } from './model';
import { allocate, blocShare, placeOrder, mmpGovernment, listElectorates, nordicCabinet } from './mmp';
import { createNight, advanceNight } from './night';
import { runStv, type StvGroup } from './stv';
import { generatePerson, addHistory, fullName, newId, ageOf } from './people';
import { ideologyOf, ideologyDistance } from './ideology';
import { leaderKey, leadershipVacancy, trackOffices } from './leadership';
import { caucusOf, syncFactionShares } from './party';
import { ensureSenators, ensureTickets, runSenateElection } from './senate';
import { usApplyResults, usGovernment, usCabinet, usNewCongress } from './usa';
import { msg, news, log, player, playerParty, partyName, withRng, clamp, isLeader, chief, inGovernment, govLeadIds, govLeadParty, oppLeadParty } from './helpers';
import { addDays, fmtDate, playerPersonalVote } from './setup';
import type { ElectionRecord, GameState, Person, SeatResult, SenateResult, Government, Ministry } from './types';
import type { Rng } from './rng';
import { standsIn } from '../data/fringe';
import { sideLead, seatsNow, blocOfParty } from './mmp';
import { crossbenchTakeover, blocDrift } from './blocs';
import { JUR, statePollingDay } from './jur';

export function startElectionNight(s: GameState) {
  withRng(s, (rng) => {
    ensureSenators(s, rng);
    ensureTickets(s, rng);
    // a new electoral system passed this term is used from this election
    adoptReform(s);
    fillCandidacies(s, rng, true);
    s.night = createNight(s, rng);
  });
  s.phase = 'electionNight';
  s.date = s.electionDate;
  advanceNight(s, s.night!, 1080);
}

/** Finish counting everything (including post-election postal counts). */
export function completeCount(s: GameState) {
  if (!s.night) return;
  advanceNight(s, s.night, 1440 * 5);
  s.night.done = true;
}

// ---------------------------------------------------------------- results
export function ensureCandidate(s: GameState, rng: Rng, seatId: string, party: string): string {
  const s0 = s.seats[seatId];
  if (s0.candidates[party] && s.people[s0.candidates[party]]) return s0.candidates[party];
  const p = generatePerson(s, rng, { party, kind: 'candidate', state: SEAT_BY_ID[seatId].state, year: new Date(s.date).getFullYear(), minAge: 28, maxAge: 62 });
  p.seatId = seatId;
  s0.candidates[party] = p.id;
  return p.id;
}

export function finishElection(s: GameState) {
  if (!s.night) return;
  completeCount(s);
  const bloc = s.government.bloc;
  const oppKey = oppLeadParty(s);
  const govKey = govLeadParty(s);
  withRng(s, (rng) => applyResults(s, rng));
  syncFactionShares(s);
  // losing government (or failing to win it from opposition) puts the leader on notice
  if (s.government.bloc !== bloc) destabEvent(s, govKey, 45, 'losing government');
  else destabEvent(s, oppKey, 30, 'another election loss');
}

function applyResults(s: GameState, rng: Rng) {
  const night = s.night!;
  const flow = flowFor(s);
  const year = new Date(s.electionDate).getFullYear();
  const prevRecord = lastFederal(s);
  const seats: Record<string, SeatResult> = {};
  const partySeats: Record<string, number> = {};
  const blocVotes: Record<string, number> = {};
  let tppNum = 0;
  let totalFormal = 0;
  const me = player(s);
  const myParty = me.party;
  const playerSeat = me.seatId;
  const wasMP = playerSeat ? s.seats[playerSeat].memberId === me.id : false;
  let playerResult: string | undefined;
  const changed: string[] = [];

  // multi-member electorates: count every place before any member changes (the personal votes
  // that decide who fills a party's seats depend on who sits now), and give each party's seats to
  // its candidates with the most personal votes
  const pre: Record<string, ReturnType<typeof seatOutcome>> = {};
  const hcPeople: Record<string, string> = {};
  if (JUR.hareClark) {
    const byElectorate: Record<string, Record<string, string>> = {};
    for (const d of SEATS) {
      if (d.list || !d.electorate) continue;
      pre[d.id] = seatOutcome(s, d.id, normalise(night.seats[d.id].counted), flow);
      (byElectorate[d.electorate] = byElectorate[d.electorate] ?? {})[d.id] = pre[d.id].winner;
    }
    for (const [e, assign] of Object.entries(byElectorate)) Object.assign(hcPeople, hareClarkPeople(s, e, assign));
  }
  const hcElected = new Set(Object.values(hcPeople));
  // who sat in each electorate before the count (a member re-elected to another place is re-elected)
  const sitting: Record<string, string> = {};
  if (JUR.hareClark) for (const d of SEATS) if (d.electorate && s.seats[d.id]?.memberId) sitting[s.seats[d.id].memberId] = d.electorate;
  let playerWonAt: string | undefined;
  for (const d of SEATS) {
    // MMP: the list places are filled from the party vote below, not counted here
    if (d.list) continue;
    const ns = night.seats[d.id];
    const seat = s.seats[d.id];
    const prim = normalise(ns.counted);
    const o = pre[d.id] ?? seatOutcome(s, d.id, prim, flow);
    const formal = ns.formalTotal;
    const prevHolder = contestHolder(s, d.id);
    for (const p of Object.keys(prim)) ensureCandidate(s, rng, d.id, p);
    const candidates = Object.entries(prim)
      .sort((a, b) => b[1] - a[1])
      .map(([party, pct]) => ({ party, pct, votes: Math.round((pct / 100) * formal), personId: seat.candidates[party] }));
    const tcp = o.tcp.map((t) => ({ party: t.party, pct: t.pct, votes: Math.round((t.pct / 100) * formal), personId: seat.candidates[t.party] }));
    const prevTcp = prevRecord?.seats[d.id]?.tcp;
    let swing: number | undefined;
    if (prevTcp && prevTcp.some((x) => x.party === tcp[0].party) && prevTcp.some((x) => x.party === tcp[1].party)) swing = tcp[0].pct - prevTcp.find((x) => x.party === tcp[0].party)!.pct;
    const winnerId = hcPeople[d.id] ?? seat.candidates[o.winner];
    seats[d.id] = {
      seatId: d.id,
      winner: o.winner,
      winnerId,
      candidates,
      tcp,
      tppAlp: o.tppAlp,
      enrolment: d.enrolment,
      turnout: (formal / d.enrolment / 0.95) * 100,
      informal: 5 + rng.range(-1, 2),
      formal,
      prevHolder,
      swing,
      rounds: o.rounds,
    };
    partySeats[o.winner] = (partySeats[o.winner] ?? 0) + 1;
    for (const [p, pct] of Object.entries(prim)) blocVotes[blocOf(p, s.parties)] = (blocVotes[blocOf(p, s.parties)] ?? 0) + (pct / 100) * formal;
    tppNum += o.tppAlp * formal;
    totalFormal += formal;

    // apply to the seat
    const oldMember = s.people[seat.memberId];
    if (o.winner !== prevHolder) changed.push(d.id);
    const newMember = s.people[winnerId];
    if (oldMember && oldMember.id !== winnerId && !hcElected.has(oldMember.id)) {
      if (oldMember.retiringAtElection) {
        oldMember.retired = true;
        addHistory(oldMember, s.electionDate, `Retired as Member for ${d.name}`);
      } else {
        addHistory(oldMember, s.electionDate, `Defeated as Member for ${d.name}`);
        oldMember.seatId = d.id;
        if (!oldMember.isPlayer) oldMember.retired = rng.chance(0.6);
      }
      if (!oldMember.isPlayer) {
        oldMember.office = undefined;
        oldMember.portfolio = undefined;
      }
    }
    if (newMember) {
      if (d.electorate && JUR.hareClark) newMember.seatId = d.id;
      if (newMember.id === me.id) playerWonAt = d.id;
      if (oldMember?.id !== newMember.id && sitting[newMember.id] !== d.electorate) {
        addHistory(newMember, s.electionDate, `Elected Member for ${d.name}${o.winner !== prevHolder ? ` (${partyName(s, o.winner)} gain from ${partyName(s, prevHolder)})` : ''}`);
        newMember.firstElected = year;
        newMember.kind = 'politician';
      } else addHistory(newMember, s.electionDate, `Re-elected Member for ${d.name}`);
    }
    // defeated candidates
    for (const c of candidates) {
      if (c.personId && c.personId !== winnerId && c.personId !== oldMember?.id && !hcElected.has(c.personId)) {
        const p = s.people[c.personId];
        if (p) addHistory(p, s.electionDate, `Unsuccessful ${partyName(s, c.party)} candidate for ${d.name} (${c.pct.toFixed(1)}%)`);
      }
    }
    seat.firstTermHolder = oldMember?.id !== winnerId;
    seat.vacant = false;
    seat.holder = o.winner;
    seat.memberId = winnerId;
    seat.retiring = false;
    seat.campaign = {};
    seat.visits = 0;
    seat.localSwing = Object.fromEntries(Object.entries(seat.localSwing).map(([k, v]) => [k, v * 0.5]));
    if (d.id === playerSeat) playerResult = o.winner === myParty && winnerId === me.id ? 'won' : seat.candidates[myParty] === me.id ? 'lost' : undefined;
  }
  // multi-member: the player may have won a place other than the one they nominally stood for
  if (playerWonAt && playerResult !== 'won') playerResult = 'won';

  // ---- MMP: the list seats, shared out by the party vote
  const myListEntry = JUR.mmp ? partyList(s, myParty).findIndex((e) => e.id === me.id) : -1;
  const myPlace = myListEntry >= 0 ? `#${myListEntry + 1}` : '';
  let mmpRec: ElectionRecord['mmp'];
  let listNote = '';
  if (JUR.mmp && night.mmp) {
    const pv = night.mmp.truth;
    const won = listElectorates(partySeats);
    const a = allocate(pv, won);
    mmpRec = { electorates: won, list: a.list, overhang: a.overhang, qualified: a.qualified };
    // who sat on each party's list before
    const oldList: Record<string, string[]> = {};
    for (const [id, st] of Object.entries(s.seats)) {
      if (!id.startsWith('list-')) continue;
      if (st.memberId && st.holder) (oldList[st.holder] = oldList[st.holder] ?? []).push(st.memberId);
      delete s.seats[id];
    }
    const taken = new Set(Object.values(s.seats).map((x) => x.memberId).filter(Boolean));
    // each party goes down its list in order, skipping anyone who won an electorate
    const ok = (p?: Person) => !!p && p.alive !== false && !p.retired && !taken.has(p.id);
    const queues: Record<string, { ids: string[]; at: Record<string, number> }> = {};
    const queueOf = (party: string) => {
      if (!queues[party]) {
        const list = partyList(s, party);
        queues[party] = { ids: list.map((e) => e.id), at: Object.fromEntries(list.map((e, i) => [e.id, i + 1])) };
      }
      return queues[party];
    };
    const listFor = (party: string) => {
      const q = queueOf(party);
      return { shift: () => {
        while (q.ids.length) {
          const id = q.ids.shift()!;
          if (ok(s.people[id])) return s.people[id];
        }
        return undefined;
      }, get length() { return q.ids.length; } };
    };
    placeOrder(a.list).forEach((party, i) => {
      const id = `list-${i + 1}`;
      const pool = listFor(party);
      const m = pool.shift() ?? generatePerson(s, rng, { party, kind: 'candidate', state: JUR.id === 'nz' ? 'NI' : SEATS.find((d) => !d.list)?.state ?? 'NSW', year, minAge: 30, maxAge: 62, quality: rng.range(4, 7.5) });
      taken.add(m.id);
      const returning = (oldList[party] ?? []).includes(m.id);
      m.seatId = id;
      m.kind = 'politician';
      m.firstElected = returning ? m.firstElected ?? year : m.firstElected ?? year;
      addHistory(m, s.electionDate, `${returning ? 'Re-elected' : 'Elected'} as a ${partyName(s, party)} list MP`);
      s.seats[id] = { ...seatStateDefaults(listPlace(i + 1, party)), holder: party, memberId: m.id, candidates: {}, firstTermHolder: !returning };
      seats[id] = { seatId: id, winner: party, winnerId: m.id, candidates: [], tcp: [{ party, pct: 100, votes: 0, personId: m.id }], tppAlp: 50, enrolment: 0, turnout: 0, informal: 0, formal: 0, prevHolder: party };
      partySeats[party] = (partySeats[party] ?? 0) + 1;
      if (m.isPlayer) {
        playerResult = 'list';
        listNote = `${partyName(s, party)} list place ${queueOf(party).at[m.id] ?? '?'}`;
      }
    });
    // list MPs the voters did not return
    for (const ids of Object.values(oldList))
      for (const pid of ids) {
        const p = s.people[pid];
        if (!p || taken.has(pid)) continue;
        addHistory(p, s.electionDate, `Not returned to Parliament on the ${partyName(s, p.party)} list`);
        if (!p.isPlayer) {
          p.office = undefined;
          p.portfolio = undefined;
          p.retired = rng.chance(0.5);
        }
      }
    syncListPlaces(s);
    clearLists(s);
  }
  const primary: Record<string, number> = {};
  if (JUR.mmp && night.mmp) for (const [p, v] of Object.entries(night.mmp.truth)) primary[p === 'LIB' ? 'COAL' : p] = v;
  else for (const b of new Set<string>([...BLOCS, ...Object.keys(blocVotes)])) primary[b] = ((blocVotes[b] ?? 0) / totalFormal) * 100;
  for (const b of BLOCS) primary[b] = primary[b] ?? 0;
  const tpp = JUR.mmp && night.mmp ? blocShare(primary) : tppNum / totalFormal;
  const record: ElectionRecord = {
    id: `${JUR.state ? JUR.id : 'fed'}-${year}`,
    label: `${year} ${JUR.election}`,
    date: s.electionDate,
    kind: 'federal',
    real: false,
    seats,
    partySeats,
    primary,
    tpp,
    leaders: { ...s.leaders },
    // whoever led the government into the election (not whoever won the one before)
    pmBefore: s.government.pmId,
    turnout: night.turnout * 100,
    ...(mmpRec ? { mmp: mmpRec } : {}),
  };
  // Queensland has one house: nothing else to count. The United States counts its Senate races,
  // governors and the Electoral College statewide, from the same ballots
  if (JUR.presidential) {
    usApplyResults(s, rng, night);
    if (night.us) record.us = night.us;
  } else if (!JUR.unicameral) record.senate = runSenateElection(s, rng);
  s.elections.push(record);
  // the 2025 election is behind us: from now on every seat swings from the result the game produced
  delete s.flags.track2025;
  s.national.primary = { ...(primary as Record<PollBloc, number>) };

  // ---- the player's result
  if (playerResult === 'list') {
    me.firstElected = me.firstElected ?? year;
    if (s.player.role === 'candidate' || s.player.role === 'member') s.player.role = 'backbencher';
    s.player.stats.experience += 8;
    s.player.pc += 5;
    s.lastResult = { personal: `You return to Parliament as a list MP (${listNote}). Electorate or list, your vote in the House counts the same.` };
  } else if (playerResult === 'won') {
    me.firstElected = me.firstElected ?? year;
    if (s.player.role === 'candidate' || s.player.role === 'member') s.player.role = 'backbencher';
    s.player.stats.experience += 10;
    s.player.pc += 8;
    const fpp = JUR.mmp || JUR.fptp;
    const mineP = seats[playerSeat!].candidates.find((c) => c.party === myParty)?.pct ?? seats[playerSeat!].tcp[0].pct;
    s.lastResult = { personal: fpp ? `You won ${SEAT_BY_ID[playerSeat!].name} with ${mineP.toFixed(1)}% of the electorate vote.` : `You won ${SEAT_BY_ID[playerSeat!].name} with ${seats[playerSeat!].tcp[0].pct.toFixed(1)}% of the two-candidate-preferred vote.` };
  } else if (playerResult === 'lost') {
    const r = seats[playerSeat!];
    const mine = r.tcp.find((x) => x.party === myParty);
    s.lastResult = {
      personal: wasMP
        ? `You lost ${SEAT_BY_ID[playerSeat!].name}. ${partyName(s, r.winner)} won it with ${r.tcp[0].pct.toFixed(1)}%.`
        : JUR.listPR
          ? `You were not elected in ${SEAT_BY_ID[playerSeat!].name}: the ${partyName(s, myParty)} won ${Object.values(seats).filter((x) => SEAT_BY_ID[x.seatId]?.electorate === SEAT_BY_ID[playerSeat!].electorate && x.winner === myParty).length} seat(s) there, and you were #${Math.round(me.listRank ?? 99)} on its ${JUR.listPR.open ? 'list (personal votes decide the order)' : 'list'}.`
          : JUR.mmp || JUR.fptp
          ? `You fell short in ${SEAT_BY_ID[playerSeat!].name} with ${(r.candidates.find((c) => c.party === myParty)?.pct ?? 0).toFixed(1)}% of the electorate vote${myPlace ? `, and your list place (${myPlace}) was too low to bring you in` : ''}.`
          : `You fell short in ${SEAT_BY_ID[playerSeat!].name}${mine ? ` with ${mine.pct.toFixed(1)}% after preferences` : ` (${(r.candidates.find((c) => c.party === myParty)?.pct ?? 0).toFixed(1)}% of first preferences)`}.`,
    };
    // a leader whose party won no seats at all still leads it, from outside parliament; with members
    // elected, the party room chooses one of its own
    const stillLeads = Object.keys(s.leaders).some((k) => s.leaders[k] === me.id) && !Object.values(seats).some((x) => x.winner === myParty);
    if (stillLeads) {
      s.player.role = 'leader';
      me.portfolio = undefined;
      me.office = `Leader of the ${s.parties[myParty]?.name ?? 'party'}`;
    } else {
      s.player.role = 'member';
      me.office = undefined;
      me.portfolio = undefined;
      for (const k of Object.keys(s.leaders)) if (s.leaders[k] === me.id) s.leaders[k] = '';
    }
    if (wasMP) msg(s, { from: s.chiefOfStaffId, title: 'Life after Parliament', body: 'Losing your seat is not the end. Many members come back. In the meantime you can take a job outside politics (Jobs): law, commerce, banking, a union, the building site and more. Each pays differently and builds different connections for a comeback.', kind: 'info' });
  } else if (myPlace) {
    s.lastResult = { personal: `You stood on the ${partyName(s, myParty)} list at ${myPlace}, but the party's list seats ran out before your place.` };
    if (s.player.role === 'backbencher' || s.player.role === 'frontbencher') s.player.role = 'member';
  } else {
    s.lastResult = { personal: 'You were not a candidate at this election.' };
  }
  // the United States: a run for the Senate or the White House is reported in its own words
  if (JUR.presidential && s.flags.usPersonal) {
    s.lastResult.personal = String(s.flags.usPersonal);
    delete s.flags.usPersonal;
  }
  // (a multi-member winner sits for the place they won)
  if (playerWonAt && playerWonAt !== playerSeat && playerSeat) {
    s.seats[playerWonAt].playerPop = s.seats[playerSeat].playerPop;
    s.seats[playerSeat].playerPop = 0;
  }
  s.seats[me.seatId ?? '']?.candidates && (s.seats[me.seatId!].playerPop = playerPersonalVote(s));

  // ---- government formation
  const alp = partySeats.ALP ?? 0;
  const coal = coalitionSeats(partySeats);
  const house = Object.values(partySeats).reduce((a, b) => a + b, 0);
  const summary = blocPolitics() || JUR.presidential || JUR.noTpp
    ? Object.entries(partySeats)
        .sort((a, b) => b[1] - a[1])
        .map(([p, n]) => `${s.parties[p]?.short ?? p} ${n}`)
        .join(' · ')
    : `Labor ${alp} · Coalition ${coal} · Crossbench ${house - alp - coal}`;
  s.lastResult.summary = summary;
  log(s, { kind: 'election', text: JUR.presidential ? `${year} ${JUR.election}: House ${summary}.` : JUR.noTpp ? `${year} ${JUR.election}: ${summary}.` : `${year} ${JUR.election}: ${summary}. Two-party-preferred ${tpp.toFixed(1)}% to Labor.` });
  for (const id of changed) log(s, { kind: 'election', text: `${SEAT_BY_ID[id].name}: ${partyName(s, seats[id].winner)} gain from ${partyName(s, seats[id].prevHolder)}`, seats: [id] });

  // replace leaders who lost their seats
  // In the player's own party this opens a leadership contest (an acting leader holds
  // the job until it is decided); a party whose only member of the House is the
  // player makes the player leader.
  const myKey = leaderKey(myParty);
  for (const party of [...new Set(['ALP', 'LIB', 'NAT', myParty === 'IND' ? '' : myKey])].filter(Boolean)) {
    const lid = s.leaders[party];
    const l = s.people[lid];
    const lost = !l || !l.seatId || s.seats[l.seatId]?.memberId !== l.id;
    // the President leads the governing party from the White House, not from a seat
    if (JUR.presidential && l && (l.id === s.us?.presidentId || l.senate)) continue;
    if (!lost) continue;
    const reason = l ? `after ${fullName(l)} lost their seat` : 'after the election';
    const room = caucusOf(s, party);
    const iAmIn = party === myKey && room.some((p) => p.isPlayer);
    if (iAmIn && room.length === 1) {
      if (l?.office) l.office = undefined;
      leadershipVacancy(s, rng, party, reason);
      continue;
    }
    if (!['ALP', 'LIB', 'NAT'].includes(party) && !iAmIn) continue;
    if (l?.office) l.office = undefined;
    const acting = newLeader(s, rng, party, reason);
    if (iAmIn && acting) {
      acting.office = `Acting ${acting.office}`;
      leadershipVacancy(s, rng, party, reason, acting.id);
    }
  }

  s.formation = undefined;
  s.firstSitting = undefined;
  s.flags.snapElection = false;
  if (JUR.presidential) {
    // the President's party runs the executive until the next presidential election, whoever holds
    // Congress; a new President brings a new Cabinet
    const g = usGovernment(s);
    if (g.changed) {
      formGovernment(s, rng, g.party === 'ALP' ? 'labor' : 'coalition', 'majority', []);
      usCabinet(s, rng, g.party, `${year + 1}-01-20`);
    }
    if (s.us) {
      s.government.pmId = s.us.presidentId;
      s.government.deputyId = s.us.vpId;
    }
    usNewCongress(s);
    leadershipPrompt(s);
  } else if (blocPolitics()) {
    // coalition government is the rule under MMP: a bloc with a majority forms one; otherwise the
    // parties outside the blocs decide, in talks
    // a party outside both blocs that has outgrown one of them takes that side over
    crossbenchTakeover(s, partySeats);
    const m = mmpGovernment(partySeats, house);
    if (JUR.nordic && m.type === 'majority') {
      // a bloc with a majority: its main party governs with the partners it chooses, the rest support it
      const c = nordicCabinet(partySeats, m.bloc === 'labor' ? 'left' : 'right', s.government);
      const cab = [sideLead(partySeats, m.bloc === 'labor' ? 'left' : 'right'), ...c.partners].reduce((a, p) => a + (partySeats[p] ?? 0), 0);
      const sup = SEATS.filter((d) => c.support.includes(s.seats[d.id].holder)).map((d) => s.seats[d.id].memberId);
      formGovernment(s, rng, m.bloc, cab >= Math.floor(house / 2) + 1 ? 'majority' : 'minority', sup, c.partners);
      openParliament(s, rng);
    } else if (m.type === 'majority') {
      formGovernment(s, rng, m.bloc, m.type, [], m.partners);
      openParliament(s, rng);
    } else startFormation(s, rng);
  } else if (alp >= MAJORITY || coal >= MAJORITY) {
    formGovernment(s, rng, alp >= MAJORITY ? 'labor' : 'coalition', 'majority', []);
    openParliament(s, rng);
  } else startFormation(s, rng);

  // the party system shifts: repositioning and mergers
  realignAfterElection(s, rng);
  // and, under bloc politics, the smaller parties think again about where they sit
  if (!(s as GameState).formation?.active) blocDrift(s, rng);
  // new candidates for the next election
  prepareNextElection(s, rng);
  s.phase = s.negotiation?.active || (s as GameState).formation?.active ? 'negotiation' : 'results';
}

function newLeader(s: GameState, rng: Rng, party: string, reason: string) {
  const parties = party === 'LIB' ? ['LIB', 'LNP'] : [party];
  const mps = SEATS.map((d) => s.seats[d.id]).filter((x) => parties.includes(x.holder)).map((x) => s.people[x.memberId]).filter((p) => p && !p.isPlayer);
  if (!mps.length) return;
  const pick = mps.sort((a, b) => b.quality + b.ambition * 0.2 + rng.normal(0, 1) - (a.quality + a.ambition * 0.2))[0];
  const prev = s.leaders[party];
  if (prev && s.leaderHistory[party]) {
    const last = s.leaderHistory[party][s.leaderHistory[party].length - 1];
    if (last && !last.to) last.to = s.date;
  }
  s.leaders[party] = pick.id;
  (s.leaderHistory[party] = s.leaderHistory[party] ?? []).push({ personId: pick.id, from: s.date });
  (s.leadershipHistory = s.leadershipHistory ?? []).push({ id: newId(s, 'ldr'), party, date: s.date, kind: 'vacancy', reason, previousId: prev, candidates: [pick.id], winnerId: pick.id, unopposed: true, outcome: `${fullName(pick)} elected unopposed ${reason}` });
  addHistory(pick, s.date, `Elected leader of the ${s.parties[party].name}`);
  pick.office = party === 'NAT' ? 'Leader of The Nationals' : `Leader of the ${s.parties[party].short} Party`;
  log(s, { kind: 'leadership', text: `${fullName(pick)} became leader of the ${s.parties[party].name} ${reason}`, people: [pick.id] });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(pick)} elected ${partyName(s, party)} leader`, tone: 'neutral', about: [pick.id] });
  return pick;
}

export function formGovernment(s: GameState, rng: Rng, bloc: 'labor' | 'coalition', type: 'majority' | 'minority', confidence: string[], partners: string[] = []) {
  const prev = s.government;
  // bloc politics: the largest party of the governing side leads the government, and the largest
  // party outside it is the official opposition, whichever parties those are
  const usualLead = bloc === 'labor' ? 'ALP' : 'LIB';
  const usualOpp = bloc === 'labor' ? 'LIB' : 'ALP';
  const held = seatsNow(s);
  const leadParty = blocPolitics() ? sideLead(held, bloc === 'labor' ? 'left' : 'right') : usualLead;
  partners = partners.filter((p) => p !== leadParty);
  const supportParties = new Set(confidence.map((id) => s.people[id]?.party).filter(Boolean));
  const outside = Object.keys(held).filter((p) => p !== 'IND' && p !== 'OTH' && s.parties[p] && p !== leadParty && !partners.includes(p) && !supportParties.has(p) && blocOfParty(p) !== (bloc === 'labor' ? 'left' : 'right') && !(leadParty === usualLead && bloc === 'coalition' && isCoalition(p)));
  const otherLead = sideLead(held, bloc === 'labor' ? 'right' : 'left');
  const oppParty = blocPolitics() ? outside.sort((a, b) => (held[b] ?? 0) - (held[a] ?? 0) || Number(b === otherLead) - Number(a === otherLead))[0] ?? usualOpp : usualOpp;
  const dynLead = leadParty !== usualLead;
  const dynOpp = oppParty !== usualOpp;
  // a new Prime Minister's party is a change of government, even inside the same bloc
  const changedHands = prev.bloc !== bloc || (blocPolitics() && !!prev.party && govLeadParty({ government: prev }) !== leadParty);
  if (changedHands) {
    // the losing leader usually resigns
    const loser = s.people[s.leaders[oppParty]];
    if (loser && !loser.isPlayer && rng.chance(0.85)) {
      loser.office = undefined;
      newLeader(s, rng, oppParty, 'after the election defeat');
    }
  }
  const pm = s.people[s.leaders[leadParty]];
  const opp = s.people[s.leaders[oppParty]];
  const isMember = (p?: Person) => !!p && !!p.seatId && s.seats[p.seatId]?.memberId === p.id;
  // the frontbench comes mostly from the House, with the strongest senators alongside
  const mps = (parties: string[]) => [
    ...SEATS.map((d) => s.seats[d.id]).filter((x) => parties.includes(x.holder)).map((x) => s.people[x.memberId]).filter(Boolean),
    ...Object.values(s.people).filter((p) => p.senate && p.alive && !p.retired && parties.includes(p.party) && (p.quality >= 6.5 || (p.isPlayer && oldPortfolioIds.has(p.id)))),
  ];
  const govParties = dynLead ? [leadParty, ...partners] : bloc === 'labor' ? ['ALP', ...partners] : ['LIB', 'LNP', 'NAT', 'CLP', ...partners];
  const oppParties = dynOpp ? [oppParty] : bloc === 'labor' ? ['LIB', 'LNP', 'NAT', 'CLP'] : ['ALP'];
  // reset offices
  for (const p of Object.values(s.people)) {
    if (p.kind !== 'politician' && p.kind !== 'candidate') continue;
    if (Object.values(s.leaders).includes(p.id)) continue;
    if (p.office && /Minister|Treasurer|Attorney|Deputy/.test(p.office)) {
      p.office = undefined;
    }
  }
  const oldPortfolio: Record<string, string> = {};
  for (const m of [...prev.ministry, ...prev.shadow]) if (m.personId) oldPortfolio[m.personId] = m.role;
  const oldPortfolioIds = new Set(Object.keys(oldPortfolio));
  const build = (pool: Person[], minister: boolean): Ministry[] => {
    const used = new Set<string>();
    const out: Ministry[] = [];
    const leaderIds = new Set(Object.values(s.leaders));
    for (const port of PORTFOLIOS) {
      // keep people in the same portfolio where possible
      let pick = pool.find((p) => oldPortfolio[p.id] === port && !used.has(p.id) && !leaderIds.has(p.id));
      if (!pick) pick = pool.filter((p) => !used.has(p.id) && !leaderIds.has(p.id)).sort((a, b) => b.quality + (b.isPlayer ? 1.5 : 0) - a.quality + rng.normal(0, 1))[0];
      if (!pick) continue;
      used.add(pick.id);
      pick.portfolio = port;
      pick.office = minister ? (port === 'Treasury' ? 'Treasurer' : port === 'Attorney-General' ? 'Attorney-General' : `Minister for ${port}`) : port === 'Treasury' ? 'Shadow Treasurer' : `Shadow Minister for ${port}`;
      out.push({ role: port, personId: pick.id });
    }
    return out;
  };
  // the player keeps a frontbench role only if they had one (or are promoted later)
  const govPool = mps(govParties).filter((p) => !p.isPlayer || !!oldPortfolio[p.id]);
  const oppPool = mps(oppParties).filter((p) => !p.isPlayer || !!oldPortfolio[p.id]);
  for (const p of [...govPool, ...oppPool]) p.portfolio = undefined;
  const ministry = build(govPool, true);
  const shadow = build(oppPool, false);
  const pickDeputy = (parties: string[], exclude?: string) => mps(parties).filter((p) => p.id !== exclude && !p.isPlayer).sort((a, b) => b.quality - a.quality)[0];
  // MMP: the deputy usually goes to the leader of the largest partner
  const dpm = blocPolitics() && partners.length ? s.people[s.leaders[partners[0]]] ?? pickDeputy([leadParty], pm?.id) : dynLead ? pickDeputy([leadParty], pm?.id) : bloc === 'coalition' ? s.people[s.leaders.NAT] ?? pickDeputy(['NAT']) : pickDeputy(['ALP'], pm?.id);
  const dop = dynOpp ? pickDeputy([oppParty], opp?.id) : bloc === 'coalition' ? pickDeputy(['ALP'], opp?.id) : pickDeputy(['LIB', 'LNP'], opp?.id);
  if (pm) pm.office = 'Prime Minister';
  if (opp) opp.office = 'Leader of the Opposition';
  if (dpm && dpm !== pm) dpm.office = 'Deputy Prime Minister';
  if (dop && dop !== opp) dop.office = 'Deputy Leader of the Opposition';
  s.government = {
    party: leadParty,
    ...(dynOpp ? { oppParty } : {}),
    bloc,
    type,
    pmId: pm?.id ?? '',
    deputyId: dpm?.id ?? '',
    oppLeaderId: opp?.id ?? '',
    oppDeputyId: dop?.id ?? '',
    ministry,
    shadow,
    confidence,
    since: s.date,
    ...(partners.length ? { partners } : {}),
  };
  if (pm) addHistory(pm, s.date, changedHands ? 'Sworn in as Prime Minister' : 'Government returned at the election');
  // a new government: the new Premier or Prime Minister starts on a honeymoon, the new Opposition
  // Leader from scratch; old shocks belonged to the old roles
  s.national.pmApproval = changedHands ? 52 : s.national.pmApproval;
  s.national.oppApproval = changedHands ? 36 : s.national.oppApproval;
  if (changedHands) s.national.apprShock = { pm: 0, opp: 0 };
  const name = blocPolitics() || JUR.noTpp ? `${s.parties[leadParty]?.short ?? leadParty}${partners.length ? `–${partners.map((p) => s.parties[p]?.short ?? p).join('–')}` : ''}` : bloc === 'labor' ? 'Labor' : 'Coalition';
  const rec = lastFederal(s);
  if (rec && !rec.real && !rec.government) {
    rec.government = leadParty;
    rec.govType = type;
    if (partners.length) rec.partners = partners;
    rec.pmId = pm?.id;
    // a won election: political capital for the side that forms government
    if (inGovernment(s, player(s).party)) electionWinBonus(s);
  }
  log(s, { kind: 'election', text: `${name} ${type === 'majority' ? 'majority' : 'minority'} government formed with ${fullName(pm)} as Prime Minister` });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(pm)} sworn in as Prime Minister${type === 'minority' ? ' at the head of a minority government' : ''}`, tone: 'neutral', about: pm ? [pm.id] : [] });
  // the player's role
  const me = player(s);
  if (isMember(me) && me.portfolio) s.player.role = 'frontbencher';
  else if (isMember(me) && !isLeader(s)) s.player.role = s.player.role === 'leader' ? 'leader' : 'backbencher';
  if (s.leaders[leadParty] === me.id || s.leaders[oppParty] === me.id) s.player.role = 'leader';
  s.negotiation = undefined;
  // the new Parliament elects its Speaker
  electSpeaker(s);
  // the leaders name their teams: the player chooses if they lead a side
  postElectionTeam(s, changedHands);
  // a coalition shares the ministry out by seats; a player leading a partner gets to negotiate
  if (partners.length) {
    allocateCoalition(s);
    offerToPlayer(s);
  }
  trackOffices(s);
}

// ---------------------------------------------------------------- hung parliament
export function crossbenchers(s: GameState) {
  return SEATS.map((d) => s.seats[d.id])
    .filter((x) => x.holder !== 'ALP' && !isCoalition(x.holder))
    .map((x) => s.people[x.memberId])
    .filter(Boolean);
}

export function leaningOf(s: GameState, p: Person): 'labor' | 'coalition' | 'undecided' {
  const i = ideologyOf(p.beliefs);
  const party = s.parties[p.party];
  const me = { econ: (i.econ + (party?.econ ?? 0)) / 2, social: (i.social + (party?.social ?? 0)) / 2 };
  const dl = ideologyDistance(me, s.parties.ALP);
  const dc = ideologyDistance(me, s.parties.LIB);
  if (Math.abs(dl - dc) < 1.5) return 'undecided';
  return dl < dc ? 'labor' : 'coalition';
}

function startNegotiation(s: GameState, rng: Rng) {
  const cb = crossbenchers(s);
  s.negotiation = {
    active: true,
    seats: { labor: lastFederal(s)!.partySeats.ALP ?? 0, coalition: coalitionSeats(lastFederal(s)!.partySeats) },
    crossbench: cb.map((p) => ({ personId: p.id, leaning: leaningOf(s, p), unit: negotiatingUnit(p) })),
    offers: {},
  };
  // a party's members negotiate as one bloc, led by its most senior member
  for (const unit of new Set(s.negotiation.crossbench.map((c) => c.unit!))) {
    const members = s.negotiation.crossbench.filter((c) => c.unit === unit);
    const lean = members[0].leaning;
    for (const m of members) m.leaning = lean;
  }
  log(s, { kind: 'election', text: 'The election produced a hung parliament. Negotiations with the crossbench have begun.' });
  news(s, { outlet: 'The National Ledger', headline: 'Hung parliament: crossbench holds the balance of power', tone: 'neutral' });
  if (!playerCanNegotiate(s) && !playerOnCrossbench(s)) {
    // the AI leaders negotiate; resolve straight away
    concludeNegotiation(s, rng);
  }
}

export const CONCESSIONS = [
  { id: 'integrity', name: 'Stronger integrity commission powers', pc: 4, appeal: (p: Person) => (p.party === 'IND' ? 2 : p.party === 'CA' ? 2 : 0.5) },
  { id: 'climate', name: 'A higher 2035 emissions target', pc: 5, appeal: (p: Person) => (p.party === 'GRN' ? 3 : p.party === 'IND' ? 2 : -1) },
  { id: 'regional', name: 'A $2 billion regional infrastructure fund', pc: 4, appeal: (p: Person) => (['KAP', 'NAT', 'ONP'].includes(p.party) ? 3 : 0.6) },
  { id: 'localHospital', name: "A new hospital in the member's electorate", pc: 3, appeal: () => 1.4 },
  { id: 'housing', name: 'Rent caps and a public housing build', pc: 5, appeal: (p: Person) => (p.party === 'GRN' ? 3 : 0.3) },
  { id: 'resources', name: 'Gas and mining project approvals', pc: 4, appeal: (p: Person) => (['KAP', 'ONP'].includes(p.party) ? 3 : p.party === 'GRN' ? -3 : -0.5) },
];

export function negotiatingUnit(p: Person) {
  return p.party && p.party !== 'IND' ? p.party : p.id;
}
export function unitLabel(s: GameState, unit: string) {
  return s.parties[unit] ? s.parties[unit].name : fullName(s.people[unit]);
}
/** Major-party MPs can negotiate for their side (the leader most effectively). */
export function playerCanNegotiate(s: GameState) {
  const me = player(s);
  return isMember(s, me) && ['ALP', 'LIB', 'LNP', 'NAT'].includes(me.party);
}
/** The player is a crossbencher who decides their own (or their party's) support. */
export function playerOnCrossbench(s: GameState) {
  const me = player(s);
  if (!isMember(s, me) || ['ALP', 'LIB', 'LNP', 'NAT', 'CLP'].includes(me.party)) return false;
  return me.party === 'IND' || s.leaders[me.party] === me.id || !s.people[s.leaders[me.party]] || !isMember(s, s.people[s.leaders[me.party]]);
}
const isMember = (s: GameState, p?: Person) => !!p && !!p.seatId && s.seats[p.seatId]?.memberId === p.id && !s.seats[p.seatId].vacant;

export function offerConcession(s: GameState, unit: string, concessionId: string) {
  const c = CONCESSIONS.find((x) => x.id === concessionId);
  const n = s.negotiation;
  if (!c || !n) return 'Nothing to negotiate.';
  const cost = c.pc + (isLeader(s) ? 0 : 1);
  if (s.player.pc < cost) return 'Not enough political capital.';
  const offers = (n.offers[unit] = n.offers[unit] ?? []);
  if (offers.includes(concessionId)) return 'Already offered.';
  s.player.pc -= cost;
  offers.push(concessionId);
  const members = n.crossbench.filter((x) => (x.unit ?? x.personId) === unit).map((x) => s.people[x.personId]).filter(Boolean);
  const rep = members[0];
  if (!rep) return 'Nobody to negotiate with.';
  const appeal = c.appeal(rep);
  const lift = appeal * 12 + s.player.skills.persuasion * 1.5 + (isLeader(s) ? 2 : 0);
  for (const p of members) p.warmth = clamp(p.warmth + lift, -100, 100);
  s.player.promises.push(`${c.name} (deal with ${unitLabel(s, unit)})`);
  return `${unitLabel(s, unit)}${members.length > 1 ? ` (${members.length} MPs, as a bloc)` : ''} ${appeal > 1.5 ? 'is very interested' : appeal > 0 ? 'is listening' : 'is unimpressed'}.`;
}

/** A crossbench player declares their support, and what they want for it. */
export function declareSupport(s: GameState, side: 'labor' | 'coalition' | 'none', demand?: string) {
  const n = s.negotiation;
  if (!n) return '';
  n.playerChoice = { side, demand };
  const c = CONCESSIONS.find((x) => x.id === demand);
  return side === 'none' ? 'You will sit on the crossbench without guaranteeing confidence to either side.' : `You will back ${side === 'labor' ? 'Labor' : 'the Coalition'}${c ? ` in exchange for ${c.name.toLowerCase()}` : ''}.`;
}

export function concludeNegotiation(s: GameState, rngIn?: Rng) {
  if (s.formation?.active) {
    concludeFormation(s, rngIn);
    s.phase = 'results';
    return;
  }
  if (!s.negotiation) {
    s.phase = 'results';
    return;
  }
  const run = (rng: Rng) => {
    const n = s.negotiation!;
    const myBloc = playerParty(s) === 'ALP' ? 'labor' : ['LIB', 'LNP', 'NAT'].includes(playerParty(s)) ? 'coalition' : null;
    let labor = n.seats.labor;
    let coalition = n.seats.coalition;
    const support: string[] = [];
    const supportOther: string[] = [];
    const me = player(s);
    const myUnit = playerOnCrossbench(s) ? negotiatingUnit(me) : undefined;
    const decided: Record<string, 'labor' | 'coalition' | 'none'> = {};
    for (const cb of n.crossbench) {
      const p = s.people[cb.personId];
      const unit = cb.unit ?? cb.personId;
      if (!decided[unit]) {
        if (unit === myUnit && n.playerChoice) decided[unit] = n.playerChoice.side;
        else {
          const members = n.crossbench.filter((x) => (x.unit ?? x.personId) === unit).map((x) => s.people[x.personId]);
          let score = cb.leaning === 'labor' ? 1 : cb.leaning === 'coalition' ? -1 : 0;
          // the incumbent government gets the benefit of the doubt
          score += s.government.bloc === 'labor' ? 0.3 : -0.3;
          // the bigger party has the stronger claim
          score += (labor - coalition) * 0.08;
          if (myBloc && playerCanNegotiate(s)) {
            const avgWarmth = members.reduce((a, m) => a + m.warmth, 0) / members.length;
            score += (avgWarmth / (isLeader(s) ? 25 : 32)) * (myBloc === 'labor' ? 1 : -1);
          }
          score += rng.normal(0, 0.6);
          decided[unit] = score > 0.35 ? 'labor' : score < -0.35 ? 'coalition' : 'none';
        }
      }
      const side = decided[unit];
      cb.support = side;
      if (side === 'labor') labor++;
      if (side === 'coalition') coalition++;
      if (side === myBloc) support.push(p.id);
      else if (side !== 'none') supportOther.push(p.id);
    }
    const winner: 'labor' | 'coalition' = labor >= coalition ? 'labor' : 'coalition';
    const conf = n.crossbench.filter((c) => c.support === winner).map((c) => c.personId);
    log(s, { kind: 'election', text: `${winner === 'labor' ? 'Labor' : 'The Coalition'} secured confidence and supply from ${conf.length} crossbenchers (${winner === 'labor' ? labor : coalition} seats)` });
    if (n.playerChoice && n.playerChoice.side === winner && n.playerChoice.demand) {
      const c = CONCESSIONS.find((x) => x.id === n.playerChoice!.demand);
      if (c) {
        s.player.promises.push(`Won from the new government: ${c.name}`);
        s.player.pc += 4;
        s.player.stats.localPopularity = clamp(s.player.stats.localPopularity + 4, 0, 100);
        s.player.stats.recognition += 8;
        addHistory(player(s), s.date, `Secured ${c.name.toLowerCase()} in return for confidence and supply`);
      }
    }
    formGovernment(s, rng, winner, (winner === 'labor' ? n.seats.labor : n.seats.coalition) >= MAJORITY ? 'majority' : 'minority', conf);
    s.phase = 'results';
  };
  if (rngIn) run(rngIn);
  else withRng(s, run);
}

// ---------------------------------------------------------------- next election
function prepareNextElection(s: GameState, rng: Rng) {
  const d = new Date(s.electionDate + 'T00:00:00Z');
  if (JUR.fixedTerm) {
    // the states: fixed four-year terms (the fourth Saturday in March in NSW, the last Saturday in November in Victoria)
    s.electionDate = statePollingDay(JUR.id, d.getUTCFullYear() + JUR.termYears);
  } else {
    d.setUTCFullYear(d.getUTCFullYear() + 3);
    while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() - 1);
    s.electionDate = d.toISOString().slice(0, 10);
  }
  s.writsIssued = false;
  const me = player(s);
  for (const data of SEATS) {
    const seat = s.seats[data.id];
    // MMP: list places have no candidates; their members stand again on the lists (or in electorates)
    if (data.list) {
      seat.candidates = {};
      continue;
    }
    const keep: Record<string, string> = {};
    const member = s.people[seat.memberId];
    if (member) keep[seat.holder] = member.id;
    for (const [party, pid] of Object.entries(seat.candidates)) {
      if (keep[party]) continue;
      const p = s.people[pid];
      if (!p) continue;
      if (p.isPlayer) {
        // the player decides later (Jobs → preselection); keep them as candidate if they lost
        keep[party] = pid;
        continue;
      }
      if (p.retired || ageOf(p, s.date) > 64 || !rng.chance(s.settings.recontest ?? 0.66)) continue;
      // a defeated independent with no old party behind them rarely tries again
      if (party === 'IND' && !p.formerParty && !rng.chance(JUR.mmp ? 0.15 : 0.4)) continue;
      keep[party] = pid;
    }
    seat.candidates = keep;
    // members who will retire next time
    // (members who will retire next time make up their minds in the December before the election:
    // see retirementAnnouncements)
    const prev = lastFederal(s)!.seats[data.id];
    const want = new Set(prev.candidates.filter((c) => c.pct > 2.5 || c.party === 'ALP' || isCoalition(c.party) || c.party === 'GRN' || c.party === 'TOP' || (MINOR_PARTIES.includes(c.party) && rng.chance(0.85))).map((c) => c.party));
    want.delete('OTH');
    // a fresh independent is rare: the sitting one recontests, otherwise only where an independent ran
    // strongly last time, and then only sometimes (in New Zealand, almost never)
    if (want.has('IND') && seat.holder !== 'IND') {
      const ip = prev.candidates.find((c) => c.party === 'IND')?.pct ?? 0;
      if (!(ip > 15 && rng.chance(JUR.mmp ? 0.1 : 0.35))) want.delete('IND');
    }
    // parties that stand everywhere, and parties that are gone
    for (const [pid, party] of Object.entries(s.parties)) {
      if (party.defunct) want.delete(pid);
      else if (party.contestAll && eligibleSeats(s, pid).some((x) => x.id === data.id)) want.add(pid);
      else if (standsIn(party, data.id)) want.add(pid);
    }
    for (const pid of Object.keys(seat.candidates)) if (s.parties[pid]?.defunct && !s.people[seat.candidates[pid]]?.isPlayer) delete seat.candidates[pid];
    // parties that will not run again lose their place on the ballot
    for (const p of Object.keys(seat.candidates)) if (!want.has(p) && p !== seat.holder && !s.people[seat.candidates[p]]?.isPlayer && MINOR_PARTIES.includes(p)) delete seat.candidates[p];
    for (const p of want) {
      if (!seat.candidates[p] || (seat.retiring && p === seat.holder)) {
        const c = generatePerson(s, rng, { party: p, kind: 'candidate', state: data.state, year: new Date(s.date).getFullYear(), minAge: 26, maxAge: 62 });
        c.seatId = data.id;
        seat.candidates[p] = c.id;
        addHistory(c, s.date, `Preselected as ${partyName(s, p)} candidate for ${data.name}`);
      }
    }
  }
  // the player stays a candidate only if they choose to (lost candidates can recontest)
  if (me.seatId && s.seats[me.seatId].candidates[me.party] === me.id && s.seats[me.seatId].memberId !== me.id) {
    msg(s, { from: s.chiefOfStaffId, title: 'Recontest?', body: `You remain the endorsed candidate for ${SEAT_BY_ID[me.seatId].name} at the next election unless you stand aside. Use Jobs to seek preselection somewhere else, or keep building your local vote.`, kind: 'action' });
  }
}

// ---------------------------------------------------------------- by-elections
export function runByElection(s: GameState, rng: Rng, seatId: string) {
  const seat = s.seats[seatId];
  const d = SEAT_BY_ID[seatId];
  const oldHolder = contestHolder(s, seatId);
  const oldMember = s.people[seat.memberId];
  if (oldMember) {
    oldMember.retired = true;
    oldMember.office = undefined;
  }
  seat.retiring = true;
  if (oldHolder !== 'IND') ensureCandidate(s, rng, seatId, oldHolder);
  else delete seat.candidates.IND;
  // by-elections usually swing against the government
  const govBloc = govLeadIds(s);
  const prim0 = modelPrimaries(s, seatId, { rng, noise: 1.6 });
  for (const p of Object.keys(prim0)) if (govBloc.includes(p)) prim0[p] -= rng.range(1.5, 5);
  if (!seat.candidates.IND) prim0.IND = (prim0.IND ?? 0) * 0.4;
  const prim = normalise(prim0);
  for (const p of Object.keys(prim)) ensureCandidate(s, rng, seatId, p);
  const o = seatOutcome(s, seatId, prim);
  const formal = Math.round(d.enrolment * 0.8 * 0.95);
  const winnerId = seat.candidates[o.winner];
  const result: SeatResult = {
    seatId,
    winner: o.winner,
    winnerId,
    candidates: Object.entries(prim).sort((a, b) => b[1] - a[1]).map(([party, pct]) => ({ party, pct, votes: Math.round((pct / 100) * formal), personId: seat.candidates[party] })),
    tcp: o.tcp.map((t) => ({ party: t.party, pct: t.pct, votes: Math.round((t.pct / 100) * formal), personId: seat.candidates[t.party] })),
    tppAlp: o.tppAlp,
    enrolment: d.enrolment,
    turnout: 80,
    informal: 6,
    formal,
    prevHolder: oldHolder,
  };
  const rec: ElectionRecord = {
    id: newId(s, 'by'),
    label: `${new Date(s.date).getFullYear()} ${d.name} by-election`,
    date: s.date,
    kind: 'by-election',
    real: false,
    seats: { [seatId]: result },
    partySeats: { [o.winner]: 1 },
    primary: {},
    tpp: o.tppAlp,
    turnout: 80,
  };
  s.elections.push(rec);
  seat.holder = o.winner;
  seat.memberId = winnerId;
  seat.retiring = false;
  seat.firstTermHolder = true;
  const w = s.people[winnerId];
  if (w) {
    addHistory(w, s.date, `Won the ${d.name} by-election`);
    w.kind = 'politician';
    w.firstElected = new Date(s.date).getFullYear();
  }
  const gain = o.winner !== oldHolder;
  log(s, { kind: 'election', text: `${d.name} by-election: ${partyName(s, o.winner)} ${gain ? `gain from ${partyName(s, oldHolder)}` : 'retain'} (${o.tcp[0].pct.toFixed(1)}% 2CP)`, seats: [seatId], people: winnerId ? [winnerId] : [] });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: gain ? `${partyName(s, o.winner)} snatches ${d.name} in by-election upset` : `${partyName(s, o.winner)} holds ${d.name} at by-election`, tone: 'neutral', about: [seatId] });
  if (w?.isPlayer) {
    s.player.role = 'backbencher';
    msg(s, { from: s.chiefOfStaffId, title: `You won the ${d.name} by-election!`, body: `You are now the Member for ${d.name}.`, kind: 'info', popup: true });
  }
}

export function seatCountsNow(s: GameState) {
  const c: Record<string, number> = {};
  for (const d of SEATS) c[s.seats[d.id].holder] = (c[s.seats[d.id].holder] ?? 0) + 1;
  return c;
}

export { fmtDate, addDays, chief };

/**
 * The December before an election year, sitting members decide whether to go round again. Those who
 * will not recontest announce it now, so their parties can preselect. The player hears the list, and
 * is told which seats in their party are open (to run for themselves, or to put up a protégé).
 */
export function retirementAnnouncements(s: GameState, rng: Rng) {
  const d = new Date(s.date);
  const elecYear = new Date(s.electionDate).getFullYear();
  // the end of December: just before nominations close for the pre-selections
  if (d.getMonth() !== 11 || d.getDate() < 18 || d.getFullYear() !== elecYear - 1) return;
  const flag = `retirements_${elecYear}`;
  if (s.flags[flag]) return;
  s.flags[flag] = true;
  const me = player(s);
  const out: { seatId: string; id: string; party: string }[] = [];
  for (const data of SEATS) {
    const seat = s.seats[data.id];
    const m = s.people[seat?.memberId ?? ''];
    if (!seat || seat.vacant || !m || m.isPlayer || m.retiringAtElection || Object.values(s.leaders).includes(m.id)) continue;
    const age = ageOf(m, s.date);
    const years = m.firstElected ? d.getFullYear() - m.firstElected : 0;
    // older members and long-serving ones are likelier to call it a day
    const p = age > 70 ? 0.6 : age > 64 ? 0.35 : years > 18 ? 0.18 : age > 55 ? 0.05 : 0.015;
    if (!rng.chance(p)) continue;
    m.retiringAtElection = true;
    seat.retiring = true;
    if (seat.candidates[seat.holder] === m.id) delete seat.candidates[seat.holder];
    addHistory(m, s.date, `Announced they will not recontest ${data.name} at the ${elecYear} election`);
    out.push({ seatId: data.id, id: m.id, party: seat.holder });
  }
  if (!out.length) return;
  const name = (x: (typeof out)[number]) => `${fullName(s.people[x.id])} (${s.parties[x.party]?.short ?? x.party}, ${SEAT_BY_ID[x.seatId].name})`;
  news(s, { outlet: 'The National Ledger', headline: `${out.length} MP${out.length === 1 ? '' : 's'} will not recontest at the ${elecYear} election`, tone: 'neutral', about: out.slice(0, 4).map((x) => x.id) });
  const mine = out.filter((x) => x.party === me.party);
  const free = !me.seatId || !Object.values(s.seats).some((x) => x.memberId === me.id);
  const preselected = Object.values(s.seats).some((x) => x.candidates[me.party] === me.id);
  msg(s, {
    from: s.chiefOfStaffId,
    title: `Retirements ahead of the ${elecYear} election`,
    body: `These members have announced they will not recontest:\n${out.map((x) => `• ${name(x)}`).join('\n')}${mine.length ? `\n\nOpen seats in our party: ${mine.map((x) => SEAT_BY_ID[x.seatId].name).join(', ')}. Nominations for the pre-selections close in January.${free && !preselected ? ' You are not in Parliament or preselected: one of these could be yours.' : ' If you have a protégé, put them forward for one of these seats now.'}` : ''}`,
    kind: 'info',
    // in an election year the final call to nominate carries the news
    popup: !s.primary,
  });
}

/**
 * Every party that ought to stand in a seat has a live candidate: a member retiring, dying,
 * defecting, quitting or being expelled leaves a gap the party's branch fills. Weekly in the run-up
 * (so the new candidate is announced and campaigns) and once more as the polls open.
 */
export function fillCandidacies(s: GameState, rng: Rng, final = false) {
  const days = (new Date(s.electionDate).getTime() - new Date(s.date).getTime()) / 864e5;
  if (!final && days > 210) return;
  const last = lastFederal(s);
  const pending = new Set((s.preselections ?? []).map((c) => `${c.seatId}|${c.party}`));
  const named: string[] = [];
  for (const data of SEATS) {
    if (data.list) continue;
    const seat = s.seats[data.id];
    if (!seat) continue;
    const want = new Set<string>();
    const live = (pid: string) => !!pid && !s.parties[pid]?.defunct && pid !== 'OTH' && pid !== 'IND';
    if (live(seat.holder)) want.add(seat.holder);
    for (const c of last?.seats[data.id]?.candidates ?? []) {
      if (!live(c.party) || !s.parties[c.party]) continue;
      if (c.pct > 2.5 || c.party === 'ALP' || isCoalition(c.party) || c.party === 'GRN' || c.party === seat.holder) want.add(c.party);
    }
    for (const [pid, party] of Object.entries(s.parties)) if (!party.defunct && party.contestAll && eligibleSeats(s, pid).some((x) => x.id === data.id)) want.add(pid);
    for (const p of want) {
      const cur = s.people[seat.candidates[p] ?? ''];
      if (cur?.isPlayer) continue;
      const ok = cur && cur.alive !== false && !cur.retired && !cur.retiringAtElection && cur.party === p && !(cur.seatId && cur.seatId !== data.id && s.seats[cur.seatId]?.memberId === cur.id);
      if (ok) continue;
      // a branch ballot the player (or a protégé) is in decides it, unless the polls are opening
      if (!final && pending.has(`${data.id}|${p}`)) continue;
      if (seat.candidates[p] && !ok) delete seat.candidates[p];
      const c = generatePerson(s, rng, { party: p, kind: 'candidate', state: data.state, year: new Date(s.date).getFullYear(), minAge: 26, maxAge: 62 });
      c.seatId = data.id;
      seat.candidates[p] = c.id;
      addHistory(c, s.date, `Preselected as ${partyName(s, p)} candidate for ${data.name}`);
      if (p === seat.holder) named.push(`${fullName(c)} (${s.parties[p]?.short ?? p}, ${data.name})`);
    }
  }
  if (named.length && !final) {
    news(s, { outlet: 'The National Ledger', headline: `New candidates for ${named.length} open seat${named.length === 1 ? '' : 's'}`, body: `Branches have chosen: ${named.slice(0, 8).join('; ')}${named.length > 8 ? ` and ${named.length - 8} more` : ''}.`, tone: 'neutral' });
  }
}
