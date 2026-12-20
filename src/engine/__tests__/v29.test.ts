// 2.9: parties outside parliament. The members elect the leader, the leader decides where the party
// stands, and local elections build the branches for a national slate.
import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { JUR, type JurId } from '../jur';
import { SEATS, SEAT_BY_ID } from '../model';
import { isLeader, isMP } from '../helpers';
import { resolveChallenge } from '../events';
import { performAction, ACTIONS } from '../actions';
import { membersBallotOdds, outsideParliament, slateStatus } from '../grassroots';
import { localOf, LOCAL_COST } from '../localElections';
import { candidateCost, PAPER_COST, CANDIDATE_COST } from '../realign';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { concludeFormation } from '../formation';
import type { GameState } from '../types';

const mk = (jur: JurId, party: string, role: string, seed = 'v29') => {
  applyJurisdiction(jur);
  const seatId = SEATS[3].id;
  return newGame({
    first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'None', sexuality: 'Heterosexual',
    state: SEAT_BY_ID[seatId].state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 44), backgrounds: ['battler'],
    skills: Object.fromEntries(SKILLS.map((x) => [x.id, 6])) as CreatorConfig['skills'], party,
    newParty: { name: 'Khmer Democrats', short: 'Khmer Democrats', color: '#e84393', econ: 0, social: -2 },
    faction: '', role, beliefs: [{ id: 'medicare', strength: 6 }], values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: jur, seed } as CreatorConfig['settings'],
  } as CreatorConfig);
};
const seen: string[] = [];
const step = (s: GameState, pick: Record<string, string> = {}) => {
  if (s.phase === 'electionNight') {
    const n = s.night!;
    let g = 0;
    while (!n.done && g++ < 300) advanceNight(s, n, n.clock + 30);
    finishElection(s);
  }
  if ((s.phase as string) === 'negotiation') {
    if (s.formation?.active) concludeFormation(s);
    else concludeNegotiation(s);
  }
  if ((s.phase as string) === 'results') {
    s.phase = 'term';
    s.night = undefined;
  }
  for (const m of s.inbox) {
    if (m.choices && !m.resolved && m.eventId) {
      if (pick[m.eventId]) seen.push(`${m.eventId}@${s.date}`);
      resolveChallenge(s, m.id, pick[m.eventId] ?? m.choices[m.choices.length - 1].id);
    }
    m.acked = true;
  }
  delete (s as { debate?: unknown }).debate;
  delete (s as { partyRoom?: unknown }).partyRoom;
  s.divisions = undefined;
  s.flags.voted = s.electionDate;
  nextWeek(s);
};
afterAll(() => applyJurisdiction('federal'));

it('one jurisdiction’s flags do not carry into the next game', () => {
  applyJurisdiction('dk');
  expect(JUR.nordic).toBe('dk');
  expect(!!JUR.listPR).toBe(true);
  applyJurisdiction('federal');
  expect(JUR.nordic).toBeUndefined();
  expect(JUR.listPR).toBeUndefined();
  expect(JUR.noTpp).toBeUndefined();
  applyJurisdiction('kh');
  expect(JUR.oneParty).toBeTruthy();
  applyJurisdiction('ca');
  expect(JUR.oneParty).toBeUndefined();
  expect(JUR.nordic).toBeUndefined();
});

it('a leader of a party with no seats leads it from outside parliament, in nobody else’s seat', () => {
  for (const [jur, party] of [['kh', 'NPP'], ['federal', 'AJP'], ['dk', 'NEW'], ['ca', 'NEW']] as const) {
    const s = mk(jur, party, 'leader');
    const me = s.people[s.player.personId];
    expect(isLeader(s)).toBe(true);
    expect(isMP(s)).toBe(false);
    expect(s.seats[me.seatId!].memberId).not.toBe(me.id);
    expect(s.seats[me.seatId!].candidates[party]).toBe(me.id);
    expect(outsideParliament(s, party)).toBe(true);
    // volunteers who pay their own deposits: a slate is cheap for a party with nobody in parliament
    expect(candidateCost(s, party)).toBe(PAPER_COST);
    expect(candidateCost(s, jur === 'kh' ? 'LIB' : 'ALP')).toBe(CANDIDATE_COST);
    const before = slateStatus(s);
    const out = performAction(s, 'contestAll', {});
    const after = slateStatus(s);
    console.log(jur, party, `${before.have} → ${after.have} of ${after.of}:`, String(out).slice(0, 140));
    expect(after.have).toBeGreaterThanOrEqual(before.have);
    if (JUR.listPR) expect(after.have).toBe(after.of);
    else if (before.have < before.of) expect(after.have).toBeGreaterThan(before.have + 50);
    for (let i = 0; i < 20; i++) step(s);
    expect(isLeader(s)).toBe(true);
  }
}, 240000);

it('kh: a new party’s members elect its leader; the commune elections give it branches and a list in every province', () => {
  const s = mk('kh', 'NEW', 'candidate');
  expect(isLeader(s)).toBe(false);
  expect(slateStatus(s)).toEqual({ have: 1, of: 25 });
  const a = ACTIONS.find((x) => x.id === 'membersBallot')!;
  expect(a.hidden?.(s)).toBe(false);
  expect(a.unavailable(s)).toBeNull();
  // a party with members of parliament chooses its leader in the party room: no members' ballot there
  expect(ACTIONS.find((x) => x.id === 'challengeLeader')!.unavailable(s)).toMatch(/ballot of the members/);
  const odds = membersBallotOdds(s);
  expect(odds.share).toBeGreaterThan(50);
  const out = String(performAction(s, 'membersBallot', {}));
  console.log(out);
  expect(isLeader(s)).toBe(true);
  expect(s.leadershipHistory?.some((r) => r.party === 'NEW' && r.rounds?.[0].stage === 'members')).toBe(true);
  expect(a.unavailable(s)).toBe('You are the leader');
  const funds = s.partyOrg!.NEW.funds;
  let g = 0;
  while (localOf(s)!.history.length < 2 && g++ < 140) step(s, { localContest: 'all' });
  // asked about three months before the commune elections of 6 June 2027
  const asked = seen.find((x) => x.startsWith('localContest@'))!;
  expect(asked >= 'localContest@2027-03-01' && asked <= 'localContest@2027-03-15').toBe(true);
  const r = localOf(s)!.history[1].municipal.parties.NEW;
  console.log('commune elections', JSON.stringify(r), 'members', s.partyOrg!.NEW.members);
  expect(r.pct).toBeGreaterThan(0.5);
  expect(r.seats).toBeGreaterThan(0);
  expect(s.parties.NEW.branches).toBe(true);
  expect(s.parties.NEW.contestAll).toBe(true);
  expect(slateStatus(s)).toEqual({ have: 25, of: 25 });
  expect(s.partyOrg!.NEW.members).toBeGreaterThan(150);
  expect(funds - s.partyOrg!.NEW.funds).toBeGreaterThanOrEqual(LOCAL_COST.all - 12000);
  // through the 2028 general election: on the ballot in every province, and still leader afterwards
  g = 0;
  while (s.elections.filter((e) => !e.real).length === 0 && g++ < 90) step(s, { slatePlan: 'all' });
  expect(s.elections.filter((e) => !e.real).length).toBe(1);
  expect(slateStatus(s).have).toBe(25);
  expect(isLeader(s)).toBe(true);
}, 240000);

it('dk: three months before the election a leader without a full slate is asked where to stand', () => {
  const s = mk('dk', 'NEW', 'leader', 'v29-dk');
  seen.length = 0;
  let g = 0;
  while (!seen.some((x) => x.startsWith('slatePlan@')) && g++ < 260) step(s, { slatePlan: 'all', localContest: 'none' });
  const at = seen.find((x) => x.startsWith('slatePlan@'))!.slice(10);
  const days = (Date.parse(s.electionDate) - Date.parse(at)) / 86400000;
  console.log('asked', at, 'election', s.electionDate, Math.round(days), 'days out; slate', JSON.stringify(slateStatus(s)));
  expect(days).toBeGreaterThan(60);
  expect(days).toBeLessThan(110);
  expect(slateStatus(s).have).toBe(12);
}, 240000);
