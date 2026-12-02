import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { registerSystems } from '../electoral';
import { callByElection, startByElectionNight, finishByElection } from '../byelection';

describe('a New Zealand by-election', () => {
  it('is reported first past the post, with no preferences', () => {
    registerSystems(null);
    applyJurisdiction('nz');
    const s = newGame({
      first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'New Zealander', religion: 'No religion', sexuality: 'Heterosexual', state: 'NI', seatId: 'nelson', avatar: randomAvatar(new Rng(1), 'Female', 40),
      backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
      values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'nz', seed: 'nzby' },
    } as unknown as CreatorConfig);
    s.phase = 'term';
    callByElection(s, new Rng(2), 'napier', 'The member resigned.');
    startByElectionNight(s, ['napier']);
    finishByElection(s);
    const texts = [...s.log.slice(-6).map((l) => l.text), ...s.inbox.slice(-4).map((m) => `${m.title} ${m.body ?? ''}`)].join('\n');
    expect(texts).toMatch(/Napier/);
    expect(texts).not.toMatch(/preferences|2CP/);
  });
});
