import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { registerSystems } from '../electoral';
import { retiringLeaders } from '../leadership';
import { nextWeek } from '../tick';
import type { GameState } from '../types';

const cfg = (jurisdiction: 'federal' | 'tas', seatId: string, state: string, party: string, role: CreatorConfig['role'], start: CreatorConfig['settings']['start']): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party, faction: '', role, beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start, jurisdiction, seed: 'retire-' + jurisdiction + party },
});

const retire = (s: GameState, id: string) => {
  const p = s.people[id];
  p.retiringAtElection = true;
  if (p.seatId) s.seats[p.seatId].retiring = true;
};

describe('a retiring leader hands over before the election', () => {
  afterAll(() => {
    registerSystems(null);
    applyJurisdiction('federal');
  });

  it('nobody leads their party into an election they are retiring at', () => {
    for (const j of ['federal', 'tas'] as const) {
      registerSystems(null);
      applyJurisdiction(j);
      const s = newGame(cfg(j, j === 'tas' ? 'bass-1' : 'grayndler', j === 'tas' ? 'TAS' : 'NSW', 'GRN', 'candidate', 'campaign'));
      for (const id of Object.values(s.leaders)) expect(s.people[id].retiringAtElection, `${j} ${s.people[id].last}`).toBeFalsy();
    }
  });

  it('a retiring Prime Minister stands down in an orderly handover, and the successor becomes PM', () => {
    registerSystems(null);
    applyJurisdiction('federal');
    const s = newGame(cfg('federal', 'grayndler', 'NSW', 'GRN', 'candidate', 'jan2025'));
    s.phase = 'term';
    const pmKey = s.government.bloc === 'labor' ? 'ALP' : 'LIB';
    const old = s.people[s.government.pmId];
    retire(s, old.id);
    retiringLeaders(s, new Rng(4));
    const pm = s.people[s.government.pmId];
    expect(pm.id).not.toBe(old.id);
    expect(s.leaders[pmKey]).toBe(pm.id);
    expect(pm.office).toBe('Prime Minister');
    expect(pm.retiringAtElection).toBeFalsy();
    expect(old.office).toBeUndefined();
    expect(old.history.some((h) => /Stood down as leader/.test(h.text))).toBe(true);
    const rec = s.leadershipHistory![s.leadershipHistory!.length - 1];
    expect(rec.previousId).toBe(old.id);
    expect(rec.winnerId).toBe(pm.id);
  });

  it("with the player in the party room, the leadership goes to a contest they can enter", () => {
    registerSystems(null);
    applyJurisdiction('federal');
    const s = newGame(cfg('federal', 'grayndler', 'NSW', 'ALP', 'backbencher', 'jan2025'));
    s.phase = 'term';
    s.writsIssued = false;
    s.electionDate = '2028-05-20';
    const old = s.people[s.leaders.ALP];
    retire(s, old.id);
    retiringLeaders(s, new Rng(5));
    const c = s.leadershipContest!;
    expect(c.party).toBe('ALP');
    expect(c.actingId).toBe(old.id);
    expect(c.candidates).not.toContain(old.id);
    expect(s.inbox.some((m) => m.eventId === 'leadNominate')).toBe(true);
  });

  it('a Tasmanian Premier retiring as the election is called hands over before the campaign', () => {
    registerSystems(null);
    applyJurisdiction('tas');
    const s = newGame(cfg('tas', 'bass-1', 'TAS', 'GRN', 'candidate', 'jan2025'));
    s.phase = 'term';
    s.writsIssued = false;
    const old = s.people[s.government.pmId];
    retire(s, old.id);
    // the election comes up: the handover happens when the writs are issued at the latest
    s.electionDate = new Date(new Date(s.date).getTime() + 20 * 864e5).toISOString().slice(0, 10);
    for (const m of s.inbox) m.acked = true;
    nextWeek(s);
    expect(s.writsIssued).toBe(true);
    expect(s.government.pmId).not.toBe(old.id);
    expect(s.people[s.government.pmId].party).toBe(old.party);
  });
});

import { SEATS as ALL_SEATS, hareClarkAssign, hareClarkPeople } from '../model';
import { hcBallot } from '../hcBallot';

describe('Hare-Clark: the campaign carries into the count', () => {
  afterAll(() => {
    registerSystems(null);
    applyJurisdiction('federal');
  });
  it("a candidate who has built a big personal vote polls the most first preferences on their party's ticket, and is elected first", () => {
    registerSystems(null);
    applyJurisdiction('tas');
    const s = newGame(cfg('tas', 'bass-1', 'TAS', 'LIB', 'candidate', 'campaign'));
    const me = s.people[s.player.personId];
    const seat = Object.keys(s.seats).find((id) => s.seats[id].candidates.LIB === me.id)!;
    s.seats[seat].playerPop = 30;
    s.seats[seat].campaign.LIB = 20;
    const e = ALL_SEATS.find((d) => d.id === seat)!.electorate!;
    const assign = hareClarkAssign(s, e, { LIB: 3, ALP: 3, GRN: 1 });
    const winners = Object.fromEntries(Object.entries(assign).map(([id, party]) => [id, { party, personId: s.seats[id].candidates[party] }]));
    expect(assign[seat]).toBe('LIB');
    const b = hcBallot(s, e, { LIB: 40, ALP: 35, GRN: 15, IND: 10 }, winners, 70000, '2027-03-01');
    const lib = b.candidates.filter((c) => c.party === 'LIB').sort((a, c) => c.votes - a.votes);
    expect(lib[0].personId).toBe(me.id);
    const first = b.candidates.reduce((a, c) => (c.votes > a.votes ? c : a));
    expect(first.personId).toBe(me.id);
    expect(b.candidates.find((c) => c.personId === me.id)!.elected).toBe(1);
  });

  it("the party's seats go to its candidates with the most personal votes, whichever place another party takes", () => {
    registerSystems(null);
    applyJurisdiction('tas');
    const s = newGame(cfg('tas', 'bass-1', 'TAS', 'LIB', 'candidate', 'campaign'));
    const me = s.people[s.player.personId];
    const seat = Object.keys(s.seats).find((id) => s.seats[id].candidates.LIB === me.id)!;
    s.seats[seat].playerPop = 12;
    const e = ALL_SEATS.find((d) => d.id === seat)!.electorate!;
    const places = ALL_SEATS.filter((d) => d.electorate === e).map((d) => d.id);
    // Labor wins the player's own place; the Liberals win two others
    const others = places.filter((id) => id !== seat);
    const assign: Record<string, string> = { [seat]: 'ALP', [others[0]]: 'LIB', [others[1]]: 'LIB', [others[2]]: 'ALP', [others[3]]: 'GRN' };
    const people = hareClarkPeople(s, e, assign);
    expect(Object.values(people)).toContain(me.id);
    expect(s.people[people[seat]].party).toBe('ALP');
  });
});
