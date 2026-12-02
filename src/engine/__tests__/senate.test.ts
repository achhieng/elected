import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { STATES } from '../model';
import { computeSenate, delegation, ensureTickets, placeOnTicket, runSenateElection, senatorsOf, vacancies } from '../senate';
import { isSenator, withRng } from '../helpers';

const cfg = { first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'NSW', seatId: 'bennelong', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'unaligned', role: 'member', beliefs: [{ id: 'socialDemocracy', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed: 'senate' } } as unknown as CreatorConfig;

describe('the Senate', () => {
  it('starts with 76 named senators matching the 2025 composition, half of each state continuing', () => {
    const s = newGame(cfg);
    expect(senatorsOf(s).length).toBe(76);
    for (const st of STATES) {
      const sen = senatorsOf(s, st);
      expect(sen.length, st).toBe(delegation(st));
      if (st !== 'ACT' && st !== 'NT') expect(sen.filter((p) => p.senate!.cls === 'continuing').length, st).toBe(6);
    }
    expect(s.senate.NSW.ALP).toBe(4);
  });
  it('a half-Senate election elects named candidates in ticket order and keeps 76 seats', () => {
    const s = newGame(cfg);
    withRng(s, (rng) => ensureTickets(s, rng));
    // the player tops the Labor ticket in New South Wales
    placeOnTicket(s, 'NSW', 'ALP', s.player.personId, 1);
    const preview = computeSenate(s);
    for (const st of STATES) {
      expect(preview[st].elected.length, st).toBe(vacancies(st));
      expect(preview[st].elected.every((e) => e.personId && s.people[e.personId]), st).toBe(true);
      expect(preview[st].groups!.length).toBeGreaterThan(3);
    }
    const alpNsw = preview.NSW.elected.filter((e) => preview.NSW.groups!.find((g) => g.key === 'ALP')!.candidates.some((c) => c.personId === e.personId));
    expect(alpNsw[0]?.personId).toBe(s.player.personId);
    const r = withRng(s, (rng) => runSenateElection(s, rng));
    expect(Object.values(r.composition).reduce((a, b) => a + b, 0)).toBe(76);
    expect(senatorsOf(s).length).toBe(76);
    expect(isSenator(s)).toBe(true);
    for (const st of ['NSW', 'VIC', 'QLD']) expect(senatorsOf(s, st).filter((p) => p.senate!.cls === 'continuing').length).toBe(6);
  });
});

describe('starting as a senator', () => {
  it('the player takes a party senator’s place for their state', () => {
    const s = newGame({ ...cfg, role: 'senator', state: 'VIC', seatId: 'aston' } as CreatorConfig);
    expect(isSenator(s)).toBe(true);
    expect(s.people[s.player.personId].senate!.state).toBe('VIC');
    expect(senatorsOf(s).length).toBe(76);
    expect(senatorsOf(s, 'VIC').length).toBe(12);
  });
});
