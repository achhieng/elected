import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { withRng } from '../helpers';
import { destabEvent, destabTick } from '../destab';
import { addDays } from '../setup';
import { ACTIONS } from '../actions';

const cfg = { first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'melbourne', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'GRN', faction: 'unaligned', role: 'candidate', beliefs: [{ id: 'socialDemocracy', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed: 'destab' } } as unknown as CreatorConfig;

describe('destabilisation', () => {
  it('losses escalate from leaks to white-anting to a stalking horse and a coup', () => {
    const s = newGame(cfg);
    const leader = s.leaders.LIB;
    const stages: number[] = [];
    // three quarterly reports of falling polls: a challenge is now possible
    s.spillWatch = { LIB: { down: 3, losing: 0 } };
    for (let w = 0; w < 40; w++) {
      destabEvent(s, 'LIB', 9, 'losing a by-election');
      if (s.partyOrg?.LIB) s.partyOrg.LIB.stability = 40;
      s.date = addDays(s.date, 7);
      withRng(s, (rng) => destabTick(s, rng));
      stages.push(s.plots?.LIB?.stage ?? 0);
      if (s.leaders.LIB !== leader) break;
    }
    expect(Math.max(...stages)).toBeGreaterThanOrEqual(3);
    expect(s.log.some((l) => /stalking horse/.test(l.text))).toBe(true);
    expect(s.log.some((l) => /coup/.test(l.text))).toBe(true);
  });
  it('without three bad quarters the plot stops at white-anting: no stalking horse, no coup', () => {
    const s = newGame(cfg);
    const leader = s.leaders.LIB;
    let top = 0;
    for (let w = 0; w < 40; w++) {
      destabEvent(s, 'LIB', 9, 'losing a by-election');
      if (s.partyOrg?.LIB) s.partyOrg.LIB.stability = 40;
      s.date = addDays(s.date, 7);
      withRng(s, (rng) => destabTick(s, rng));
      top = Math.max(top, s.plots?.LIB?.stage ?? 0);
    }
    expect(top).toBeLessThanOrEqual(2);
    expect(s.leaders.LIB).toBe(leader);
  });

  it('every action description is a single short sentence', () => {
    for (const a of ACTIONS) {
      expect(a.desc.split(/\s+/).length, a.id).toBeLessThanOrEqual(20);
      expect((a.desc.match(/\. /g) ?? []).length, a.id).toBe(0);
    }
  });
});
