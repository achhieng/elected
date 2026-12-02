import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { withRng } from '../helpers';
import { introducePlayerBill, resolveDivisions } from '../legislation';
import { lawEffects } from '../economy';
import { costBill, defaultProvisions, POLICY_AREAS } from '../../data/policies';

function cfg(): CreatorConfig {
  return {
    first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
    state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler', 'union'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
    party: 'ALP', faction: 'left', role: 'backbencher', beliefs: [{ id: 'socialDemocracy', strength: 6 }, { id: 'medicare', strength: 6 }, { id: 'unionRights', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'year', jurisdiction: 'federal', seed: 'leg-seed' },
  };
}

/** advance, voting with the whip whenever divisions are called */
function weeks(s: ReturnType<typeof newGame>, n: number) {
  for (let i = 0; i < n; i++) {
    if (s.divisions && !s.divisions.results) withRng(s, (rng) => resolveDivisions(s, rng, {}));
    if (s.divisions?.results) s.divisions = undefined;
    s.quarterly = undefined;
    s.annualReport = undefined;
    nextWeek(s);
  }
}

describe('legislation and economy', () => {
  it('costs every policy area over the forward estimates', () => {
    for (const a of POLICY_AREAS) {
      const c = costBill(a, defaultProvisions(a));
      expect(c.years.length).toBe(4);
      expect(Number.isFinite(c.total)).toBe(true);
      expect(c.effect.groups).toBeTruthy();
    }
  });
  it('takes a player bill through divisions to a decision', () => {
    const s = newGame(cfg());
    s.player.energy = 100;
    s.player.pc = 50;
    const area = POLICY_AREAS.find((a) => a.id === 'health')!;
    const msg = introducePlayerBill(s, 'health', defaultProvisions(area));
    const b = s.bills.find((x) => x.playerBill)!;
    expect(b, msg).toBeTruthy();
    expect(b.costing?.years.length).toBe(4);
    let sawDivision = false;
    for (let i = 0; i < 12 && !['assent', 'defeated'].includes(b.stage); i++) {
      if (s.divisions && !s.divisions.results) {
        sawDivision = true;
        expect(s.divisions.billIds).toContain(b.id);
        withRng(s, (rng) => resolveDivisions(s, rng, { [b.id]: 'A' }));
        expect((s.divisions as { results?: unknown[] } | undefined)?.results?.length).toBeGreaterThan(0);
        s.divisions = undefined;
      }
      if (!['assent', 'defeated'].includes(b.stage)) { s.quarterly = undefined; nextWeek(s); }
    }
    const fin = s.bills.find((x) => x.id === b.id)!;
    expect(sawDivision).toBe(true);
    expect(['assent', 'defeated']).toContain(fin.stage);
    expect(fin.house?.ayes).toBeGreaterThan(0);
    if (fin.stage === 'assent') {
      expect(fin.startDate).toBeTruthy();
      const later = lawEffects(s, '2035-01-01');
      expect(later.by[fin.id]).toBeTruthy();
    }
  });
  it('generates AI bills, economy updates and a quarterly report with all blocs', () => {
    const s = newGame(cfg());
    let quarter = false;
    let ai = 0;
    for (let i = 0; i < 30; i++) {
      weeks(s, 1);
      ai = s.bills.filter((b) => b.area && !b.playerBill).length;
      if (s.quarterly) quarter = true;
      if (quarter && ai) break;
      // capture the report before weeks() clears it
    }
    expect(ai).toBeGreaterThan(0);
    const s2 = newGame(cfg());
    let rep = s2.quarterly;
    for (let i = 0; i < 16 && !rep; i++) {
      if (s2.divisions && !s2.divisions.results) withRng(s2, (rng) => resolveDivisions(s2, rng, {}));
      s2.divisions = undefined;
      nextWeek(s2);
      rep = s2.quarterly;
    }
    expect(rep).toBeTruthy();
    expect(rep!.drivers).toBeTruthy();
    expect(Number.isFinite(s2.national.economy.debt)).toBe(true);
    expect(Number.isFinite(s2.national.economy.cashRate)).toBe(true);
  });
});
