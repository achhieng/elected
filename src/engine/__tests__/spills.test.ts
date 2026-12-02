import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { destabTick, leadershipStability } from '../destab';
import { ensurePartyOrg } from '../party';

const cfg = (): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state: 'NSW', seatId: 'grayndler', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'GRN', faction: '', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'ruthless', ironman: false, start: 'jan2025', jurisdiction: 'federal', seed: 'spill-seed' },
});

describe('leadership spills', () => {
  it('a coup in another party is breaking news with the vote, the factions, the plotters and the fallout', () => {
    applyJurisdiction('federal');
    const s = newGame(cfg());
    s.phase = 'term';
    ensurePartyOrg(s, new Rng(3));
    s.partyOrg!.LIB.stability = 35;
    const before = leadershipStability(s, 'LIB');
    // three quarterly reports of falling polls: a challenge is now possible
    s.spillWatch = { LIB: { down: 3, losing: 0 } };
    let found = false;
    for (let i = 0; i < 40 && !found; i++) {
      s.plots = s.plots ?? {};
      const p = s.plots.LIB;
      if (p) {
        p.heat = 110;
        p.quartersDown = 3;
        p.since = '2000-01-01';
      } else s.plots.LIB = { stage: 3, heat: 110, since: '2000-01-01', quartersDown: 3, leaderId: s.leaders.LIB, reasons: ['a test'] };
      const r = new Rng(10 + i);
      destabTick(s, r);
      found = s.inbox.some((m) => m.data?.leadership && m.data?.impactCard && /\d+/.test(m.body) && /contest|challenged/i.test(m.body));
    }
    expect(found).toBe(true);
    const m = s.inbox.find((x) => x.data?.impactCard)!;
    expect((m.data!.impactCard as { rows: unknown[] }).rows.length).toBeGreaterThan(2);
    expect(leadershipStability(s, 'LIB')).toBeLessThanOrEqual(100);
    void before;
  });
});
