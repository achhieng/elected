import { it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { registerSystems } from '../electoral';
import { nextWeek } from '../tick';
import { makeBill } from '../legislation';
import { areaOf, neutralProvisions } from '../../data/policies';

const cfg = (j: string, seat: string, st: string): CreatorConfig =>
  ({
    first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: st, seatId: seat, avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'unaligned', role: 'backbencher', beliefs: [{ id: 'socialDemocracy', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: j, seed: 'wk' },
  }) as unknown as CreatorConfig;

it('weeks run, and the week files where the player’s resources came from', () => {
  registerSystems(null);
  applyJurisdiction('federal');
  const s = newGame(cfg('federal', 'aston', 'VIC'));
  for (const [id, prov] of [['jobseekerReform', { rate: 1 }], ['idea_freeMeals', { meals: 2 }]] as const) {
    const area = areaOf(id)!;
    const b = makeBill(s, area, { ...neutralProvisions(area), ...prov }, s.people[s.player.personId], { government: true });
    b.stage = 'assent';
    b.startDate = s.date;
    s.bills.push(b);
  }
  nextWeek(s);
  s.nation!.mods = [{ id: 'focus-x', label: 'Fund', revenue: 2 }];
  for (let i = 0; i < 3; i++) nextWeek(s);
  expect(s.player.flows?.last).toBeDefined();
  expect(Object.keys(s.voters?.mood ?? {}).length).toBeGreaterThan(10);
}, 120000);
