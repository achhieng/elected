import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { withRng } from '../helpers';
import { callByElection } from '../byelection';
import { eligibleSeats, runCandidatesIn } from '../realign';
import { resolveChallenge } from '../events';

const cfg = (party: string, role: string, seatId = 'aston', state = 'VIC') => ({ first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party, faction: 'unaligned', role, beliefs: [{ id: 'socialDemocracy', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed: 'cands' } } as unknown as CreatorConfig);

describe('running candidates', () => {
  it('a leader runs candidates in chosen seats, paid from party funds', () => {
    const s = newGame(cfg('GRN', 'leader', 'melbourne'));
    const open = eligibleSeats(s, 'GRN').filter((d) => !s.seats[d.id].candidates.GRN).slice(0, 3).map((d) => d.id);
    if (!open.length) return;
    const funds = s.partyOrg!.GRN.funds;
    withRng(s, (rng) => runCandidatesIn(s, rng, open));
    expect(open.every((id) => s.seats[id].candidates.GRN)).toBe(true);
    expect(s.partyOrg!.GRN.funds).toBeLessThan(funds);
  });
  it('by-elections draw extra parties, and a leader of a party with no candidate is asked', () => {
    const s = newGame(cfg('ONP', 'candidate', 'aston'));
    s.leaders.ONP = s.player.personId;
    s.electionDate = '2028-05-20';
    const seat = 'bruce';
    delete s.seats[seat].candidates.ONP;
    const before = Object.keys(s.seats[seat].candidates).length;
    withRng(s, (rng) => callByElection(s, rng, seat, 'Test vacancy.'));
    const ask = s.inbox.find((m) => m.eventId === 'byRun');
    expect(ask).toBeTruthy();
    resolveChallenge(s, ask!.id, 'run');
    expect(s.seats[seat].candidates.ONP).toBeTruthy();
    expect(Object.keys(s.seats[seat].candidates).length).toBeGreaterThanOrEqual(before);
  });
});
