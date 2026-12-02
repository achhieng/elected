import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { withRng } from '../helpers';
import { SEATS, modelPrimaries } from '../model';
import { contestAllSeats, eligibleSeats, realignAfterElection } from '../realign';

const cfg = (party: string, seatId: string, state: string): CreatorConfig => ({
  first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])) as CreatorConfig['skills'], party, faction: 'unaligned', role: 'candidate', beliefs: [{ id: 'socialDemocracy', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed: 'realign' },
} as CreatorConfig);

describe('the changing party system', () => {
  it('The Socialists stand where they stood in 2025', () => {
    const s = newGame(cfg('ALP', 'aston', 'VIC'));
    expect(s.parties.SOC?.name).toBe('The Socialists');
    expect(s.parties.VS).toBeUndefined();
    const standing = SEATS.filter((d) => s.seats[d.id].candidates.SOC).length;
    // the Victorian Socialists and Socialist Alliance ran in a handful of divisions in 2025
    expect(standing).toBeGreaterThan(10);
    expect(standing).toBeLessThan(40);
  });
  it('a state-based party can contest every seat in its state, or go national', () => {
    const sa = SEATS.find((d) => d.state === 'SA')!;
    const s = newGame(cfg('CA', sa.id, 'SA'));
    s.leaders.CA = s.player.personId;
    if (s.partyOrg?.CA) s.partyOrg.CA.funds = 10_000_000;
    const r = withRng(s, (rng) => contestAllSeats(s, rng, false));
    expect(r).toMatch(/preselected|already/);
    const inSA = eligibleSeats(s, 'CA');
    expect(inSA.every((d) => d.state === 'SA')).toBe(true);
    expect(inSA.filter((d) => s.seats[d.id].candidates.CA).length).toBeGreaterThan(inSA.length * 0.3);
    withRng(s, (rng) => contestAllSeats(s, rng, true));
    const nsw = SEATS.filter((d) => d.state === 'NSW' && s.seats[d.id].candidates.CA);
    expect(nsw.length).toBeGreaterThan(0);
    const prim = modelPrimaries(s, nsw[0].id);
    expect(prim.CA).toBeGreaterThan(0.1);
  });
  it('minor parties merge after three seatless elections', () => {
    const s = newGame(cfg('ALP', 'aston', 'VIC'));
    for (let i = 0; i < 3; i++) withRng(s, (rng) => realignAfterElection(s, rng));
    expect(s.parties.FF.defunct).toBe(true);
    expect(s.parties.FF.mergedInto).toBeTruthy();
    expect(SEATS.some((d) => s.seats[d.id].candidates.FF)).toBe(false);
    expect(s.parties.GRN.defunct).toBeFalsy();
    expect(['ONP', 'KAP', 'TOP']).toContain(s.parties.FF.mergedInto);
    // Trumpet of Patriots holds a Senate seat (Ralph Babet), so it survives
    expect(s.parties.TOP.defunct).toBeFalsy();
  });
});
