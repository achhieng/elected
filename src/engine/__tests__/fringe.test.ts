import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { SEATS, modelPrimaries } from '../model';

const cfg = (jur: 'ca' | 'us', code: string, seatId: string): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'Catholic', sexuality: 'Heterosexual',
  state: code, seatId, avatar: randomAvatar(new Rng(1), 'Female', 44),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: '', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: jur, seed: 'fr-seed' } as CreatorConfig['settings'],
});
afterAll(() => applyJurisdiction('federal'));

for (const [jur, code, fr] of [['ca', 'ON', ['MLPC', 'COMM', 'CHP', 'RHINO']], ['us', 'CA', ['CST', 'PSL']]] as const) {
  it(`${jur}: the fringe parties stand in some seats, with small votes, and no One Nation anywhere`, () => {
    applyJurisdiction(jur);
    const seat = SEATS.find((d) => d.state === code)!.id;
    const s = newGame(cfg(jur, code, seat));
    expect(s.parties.ONP).toBeUndefined();
    for (const p of fr) {
      const n = SEATS.filter((d) => s.seats[d.id].candidates[p]).length;
      expect(n, p).toBeGreaterThan(0);
      expect(n, p).toBeLessThan(SEATS.length * 0.5);
    }
    const withFringe = SEATS.find((d) => fr.some((p) => s.seats[d.id].candidates[p]))!;
    const prim = modelPrimaries(s, withFringe.id);
    const fp = fr.find((p) => s.seats[withFringe.id].candidates[p])!;
    expect(prim[fp]).toBeGreaterThan(0);
    expect(prim[fp]).toBeLessThan(5);
    expect(prim.ONP ?? 0).toBe(0);
  });
}
