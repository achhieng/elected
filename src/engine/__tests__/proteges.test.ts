import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { chooseProtege, recruitProtege, dismissProtege, protegeCandidates, protegeLimit, protegePosition, setHeir } from '../career';
import { protegeIds } from '../helpers';
import { performAction } from '../actions';

const cfg = (role: string) => ({ first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'unaligned', role, beliefs: [{ id: 'socialDemocracy', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed: 'prot' } } as unknown as CreatorConfig);

describe('protégés', () => {
  it('the limit grows with the career, and is enforced', () => {
    const member = newGame(cfg('member'));
    const mp = newGame(cfg('backbencher'));
    expect(protegeLimit(mp)).toBeGreaterThan(protegeLimit(member));
    mp.player.stats.experience = 85;
    const lim = protegeLimit(mp);
    const pool = protegeCandidates(mp);
    for (const p of pool.slice(0, lim)) chooseProtege(mp, p.id);
    expect(protegeIds(mp).length).toBe(lim);
    expect(chooseProtege(mp, pool[lim].id)).toMatch(/Dismiss one first/);
    expect(protegeIds(mp).length).toBe(lim);
  });
  it('mentoring a chosen protégé, choosing the heir, and dismissal', () => {
    const s = newGame(cfg('backbencher'));
    s.player.pc = 10;
    recruitProtege(s);
    recruitProtege(s);
    const [a, b] = protegeIds(s).map((id) => s.people[id]);
    expect(protegePosition(s, b).has).toBe(false);
    expect(s.protegeId).toBe(a.id);
    setHeir(s, b.id);
    expect(s.protegeId).toBe(b.id);
    const before = s.people[a.id].mentored ?? 0;
    performAction(s, 'mentor', { person: a.id });
    expect(s.people[a.id].mentored).toBe(before + 1);
    expect(dismissProtege(s, b.id)).toMatch(/left politics/);
    expect(s.people[b.id].retired).toBe(true);
    expect(s.protegeId).toBe(a.id);
  });
});
