import { it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { registerSystems } from '../electoral';
import { SEATS, seatOutcome } from '../model';

const cfg = (seed: string): CreatorConfig =>
  ({
    first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'preston', avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'unaligned', role: 'backbencher', beliefs: [{ id: 'socialDemocracy', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'vic', seed },
  }) as unknown as CreatorConfig;

afterAll(() => {
  registerSystems(null);
  applyJurisdiction('federal');
});

it('a candidate with a majority of first preferences can never lose the two-candidate count', () => {
  registerSystems(null);
  applyJurisdiction('vic');
  const s = newGame(cfg('cf1'));
  let checked = 0;
  for (const d of SEATS) {
    const cal = s.seats[d.id]?.calib;
    if (!cal || Math.abs(cal.offset) < 1) continue;
    const [a, b] = cal.pair;
    // the side the calibration works against wins a clear majority on primaries
    const loser = cal.offset > 0 ? b : a;
    const other = loser === a ? b : a;
    const prim: Record<string, number> = { [loser]: 53.6, [other]: 35.4 };
    for (const [p, v] of [['ONP', 7.1], ['FF', 1.6], ['IND', 2.3]] as const) if (!(p in prim)) prim[p] = v;
    const o = seatOutcome(s, d.id, prim);
    expect(o.winner, d.id).toBe(loser);
    expect(o.tcp.find((x) => x.party === loser)!.pct, d.id).toBeGreaterThanOrEqual(53.6);
    checked++;
  }
  expect(checked).toBeGreaterThan(3);
  // at the base election the calibration still reproduces the real result
  const pr = SEATS.find((d) => d.id === 'preston')!;
  if (pr && pr.tcp.length === 2) {
    const o = seatOutcome(s, pr.id, pr.primaries);
    expect(o.tcp.find((x) => x.party === pr.tcp[0].party)!.pct).toBeCloseTo(pr.tcp[0].pct, 0);
  }
});
