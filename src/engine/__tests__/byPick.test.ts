import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar, generatePerson } from '../people';
import { Rng } from '../rng';
import { callByElection } from '../byelection';
import { resolveChallenge } from '../events';
import { nextWeek } from '../tick';
import { SEATS } from '../model';

const cfg = (role: string) => ({ first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'unaligned', role, beliefs: [{ id: 'socialDemocracy', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed: 'nation' } } as unknown as CreatorConfig);

describe('a leader puts a protégé up for a by-election from the protégé menu', () => {
  it('they become the candidate at once, not at the next pre-selections', async () => {
    const { performAction } = await import('../actions');
    const s = newGame(cfg('leader'));
    const me = s.people[s.player.personId];
    const party = me.party;
    s.leaders[party === 'LNP' ? 'LIB' : party] = me.id;
    s.player.role = 'leader';
    s.date = '2026-03-02';
    s.electionDate = '2028-05-13';
    s.player.pc = 100;
    s.player.hours = 40;
    const pro = generatePerson(s, new Rng(5), { party, kind: 'candidate', state: 'VIC', year: 2026 });
    s.proteges = [pro.id];
    const seat = SEATS.find((d) => s.seats[d.id].holder === party && d.id !== me.seatId && s.seats[d.id].memberId)!;
    callByElection(s, new Rng(2), seat.id, 'The member resigned.');
    const out = performAction(s, 'protegePresel', { person: pro.id, seat: seat.id });
    expect(out).toMatch(/candidate for the .* by-election/);
    expect(s.seats[seat.id].candidates[party]).toBe(pro.id);
  });
});

describe('a leader handpicks a by-election candidate', () => {
  it('the protégé chosen is the one who stands on the night', () => {
    const s = newGame(cfg('leader'));
    const me = s.people[s.player.personId];
    const party = me.party;
    s.leaders[party === 'LNP' ? 'LIB' : party] = me.id;
    s.player.role = 'leader';
    s.date = '2027-11-29';
    s.electionDate = '2028-09-30';
    s.writsIssued = false;
    // into the pre-selection season: the seat's branch ballot is open
    for (let i = 0; i < 3; i++) {
      for (const x of s.inbox) { x.acked = true; if (x.choices && !x.resolved) x.resolved = x.choices[x.choices.length - 1].id; }
      nextWeek(s);
    }
    const pro = generatePerson(s, new Rng(5), { party, kind: 'candidate', state: 'VIC', year: 2026 });
    s.proteges = [pro.id];
    const seat = SEATS.find((d) => s.seats[d.id].holder === party && d.id !== me.seatId && s.seats[d.id].memberId)!;
    callByElection(s, new Rng(2), seat.id, 'The member resigned.');
    expect(s.primary && !s.primary.done).toBe(true);
    const m = s.inbox.find((x) => x.eventId === 'byPick')!;
    expect(m).toBeTruthy();
    resolveChallenge(s, m.id, 'pro:' + pro.id);
    expect(s.seats[seat.id].candidates[party]).toBe(pro.id);
    for (let i = 0; i < 10 && s.phase !== 'byElectionNight'; i++) {
      for (const x of s.inbox) { x.acked = true; if (x.choices && !x.resolved) x.resolved = x.choices[x.choices.length - 1].id; }
      nextWeek(s);
      if (s.seats[seat.id].candidates[party] !== pro.id) throw new Error('replaced in week ' + i + ' by ' + s.people[s.seats[seat.id].candidates[party]]?.first + ' phase ' + s.phase);
    }
    expect(s.seats[seat.id].candidates[party]).toBe(pro.id);
  });
});
