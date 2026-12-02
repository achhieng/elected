import { describe, it, expect } from 'vitest';
import { newGame, addDays, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { registerSystems } from '../electoral';
import { makeBill, legislationWeekly } from '../legislation';
import { areaOf } from '../../data/policies';
import { autoCaucus, callCaucus, caucusWeekly, leaderSpeech, nextItem, putQuestion, raiseItem, closeCaucus, speakOn } from '../caucus';
import { countNumbers, numbersMove } from '../numbers';
import { destabEvent } from '../destab';
import type { CreatorConfig as C } from '../setup';

const cfg = (role: string, seed: string): CreatorConfig =>
  ({
    first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'unaligned', role, beliefs: [{ id: 'socialDemocracy', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed },
  }) as unknown as C;
function fresh(role = 'backbencher', seed = 'cc1') {
  registerSystems(null);
  applyJurisdiction('federal');
  const s = newGame(cfg(role, seed));
  s.phase = 'term';
  return s;
}

describe('the caucus', () => {
  it('holds the party’s bills until the room approves them, then binds the party', () => {
    const s = fresh();
    const b = makeBill(s, areaOf('health')!, {}, s.people[s.government.pmId], { government: true });
    s.bills.push(b);
    legislationWeekly(s, new Rng(1), s.date);
    expect(b.caucus?.status).toBe('pending');
    expect(b.stage).toBe('introduced');
    s.flags.lastCaucus = addDays(s.date, -30);
    caucusWeekly(s, new Rng(2));
    const c = s.caucus!;
    expect(c).toBeDefined();
    const i = c.items.findIndex((x) => x.billId === b.id);
    expect(i).toBeGreaterThanOrEqual(0);
    c.step = i;
    speakOn(s, 'for');
    putQuestion(s, new Rng(3), 'yes');
    expect(c.items[i].result).toBeDefined();
    expect(['approved', 'rejected']).toContain(b.caucus!.status);
    if (b.caucus!.status === 'approved') {
      s.date = addDays(s.date, 7);
      legislationWeekly(s, new Rng(4), s.date);
      expect(b.stage).not.toBe('introduced');
    } else expect(b.stage).toBe('lapsed');
    closeCaucus(s, new Rng(5));
    expect(s.caucus).toBeUndefined();
  });

  it('a quarterly meeting lets the leader address the room and members move motions', () => {
    const s = fresh('leader', 'cc2');
    destabEvent(s, 'ALP', 50, 'a test');
    callCaucus(s, new Rng(7), 'quarterly');
    const c = s.caucus!;
    expect(c.items[0].kind).toBe('report');
    const heat = s.plots!.ALP.heat;
    leaderSpeech(s, new Rng(8), 'straight');
    expect(s.plots!.ALP.heat).toBeLessThan(heat);
    nextItem(s);
    let guard = 0;
    while (!c.done && guard++ < 12) {
      const it = c.items[c.step];
      if (it.kind === 'mine') raiseItem(s, new Rng(9), 'policy', 'housing', 1);
      else if (!it.done) putQuestion(s, new Rng(10 + guard), 'yes');
      nextItem(s);
    }
    expect(c.items.some((x) => x.movedBy === s.player.personId && x.result)).toBe(true);
    closeCaucus(s, new Rng(11));
  });

  it('a leader can work the numbers one colleague at a time', () => {
    const s = fresh('leader', 'cc3');
    destabEvent(s, 'ALP', 70, 'a test');
    s.player.pc = 50;
    s.player.hours = 40;
    s.player.energy = 100;
    const before = countNumbers(s, 'ALP');
    expect(before.rows.length).toBeGreaterThan(10);
    const soft = before.rows.slice(0, 5);
    for (const r of soft) numbersMove(s, new Rng(1), 'ALP', r.id, 'pork');
    const after = countNumbers(s, 'ALP');
    expect(after.forC).toBeLessThanOrEqual(before.forC);
  });

  it('with caucus pop-outs off, the meeting settles itself and the Whip reports back', () => {
    for (const [role, seed] of [['backbencher', 'ca1'], ['leader', 'ca2']] as const) {
      const s = fresh(role, seed);
      callCaucus(s, new Rng(11), 'quarterly');
      expect(s.caucus).toBeDefined();
      autoCaucus(s, new Rng(12));
      expect(s.caucus).toBeUndefined();
      expect(s.inbox.some((m) => /decided for you/.test(m.title))).toBe(true);
    }
  });
});
