import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { makeBill } from '../legislation';
import { areaOf, POLICY_AREAS } from '../../data/policies';
import { newTaxIn } from '../taxBacklash';

const cfg = (): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state: 'NSW', seatId: 'grayndler', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'federal', seed: 'tax-seed' },
});

describe('tax rises', () => {
  it('cost the government votes and approval as soon as they are introduced', () => {
    applyJurisdiction('federal');
    const s = newGame(cfg());
    // find a policy area and setting that raises tax
    let found: { id: string; prov: Record<string, number> } | undefined;
    for (const a of POLICY_AREAS) {
      for (const p of a.provisions) {
        for (const v of [p.max, p.min]) {
          const prov = { [p.id]: v };
          if (newTaxIn({ area: a.id, provisions: prov, effect: undefined }) > 3) {
            found = { id: a.id, prov };
            break;
          }
        }
        if (found) break;
      }
      if (found) break;
    }
    expect(found).toBeTruthy();
    const pm = s.people[s.government.pmId];
    const before = { p: s.national.pressure.ALP ?? 0, shock: s.national.apprShock?.pm ?? 0 };
    const bb = makeBill(s, areaOf(found!.id)!, found!.prov, pm, { government: true });
    expect(s.national.pressure.ALP).toBeLessThan(before.p - 0.3);
    expect(s.national.apprShock!.pm).toBeLessThan(before.shock);
    expect(s.news.some((n) => /tax/i.test(n.headline))).toBe(true);
  });
});
