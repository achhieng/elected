import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { htvOrder } from '../preferential';

const cfg = { first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'unaligned', role: 'backbencher', beliefs: [{ id: 'socialDemocracy', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed: 'htv' } } as unknown as CreatorConfig;

describe('how-to-vote cards', () => {
  const s = newGame(cfg);
  const all = ['ALP', 'LIB', 'NAT', 'GRN', 'ONP', 'FF', 'TOP', 'SOC', 'AJP', 'IND', 'CA'].filter((p) => s.parties[p] || p === 'IND');
  const card = (from: string) => htvOrder(from, all.filter((p) => p !== from), (p) => s.parties[p], {});
  const before = (o: string[], a: string, b: string) => o.indexOf(a) >= 0 && o.indexOf(b) >= 0 && expect(o.indexOf(a), `${o.join('>')}`).toBeLessThan(o.indexOf(b));
  it('right minors: other right minors, One Nation, Coalition, centre, Labor, Greens last', () => {
    for (const from of ['FF', 'TOP']) {
      const o = card(from);
      const other = from === 'FF' ? 'TOP' : 'FF';
      before(o, other, 'ONP');
      before(o, 'ONP', 'LIB');
      before(o, 'LIB', 'IND');
      before(o, 'IND', 'ALP');
      before(o, 'ALP', 'GRN');
      before(o, 'ALP', 'SOC');
    }
  });
  it('left minors and Greens mirror it', () => {
    const o = card('SOC');
    before(o, 'AJP', 'GRN');
    before(o, 'GRN', 'ALP');
    before(o, 'ALP', 'IND');
    before(o, 'IND', 'LIB');
    before(o, 'LIB', 'ONP');
    const gr = card('GRN');
    before(gr, 'ALP', 'LIB');
    before(gr, 'LIB', 'ONP');
  });
  it('the majors put their own side first and the far side last', () => {
    const l = card('LIB');
    before(l, 'NAT', 'ONP');
    before(l, 'ONP', 'ALP');
    before(l, 'ALP', 'GRN');
    const a = card('ALP');
    before(a, 'GRN', 'AJP');
    before(a, 'AJP', 'IND');
    before(a, 'IND', 'LIB');
    before(a, 'LIB', 'ONP');
  });
});
