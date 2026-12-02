import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { SEATS, projectAll, seatOutcome } from '../model';
import { prefSteps, defaultFlow, runIrv } from '../preferential';

const cfg = { first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'unaligned', role: 'backbencher', beliefs: [{ id: 'socialDemocracy', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed: 'prefs' } } as unknown as CreatorConfig;

describe('distribution of preferences', () => {
  const s = newGame(cfg);
  it('always excludes the lowest candidate, so the third-placed candidate in the last three never reaches the 2CP', () => {
    const proj = projectAll(s);
    for (const d of SEATS) {
      const rounds = proj[d.id].rounds;
      for (let i = 1; i < rounds.length; i++) {
        const prev = rounds[i - 1].counts;
        const lowest = Math.min(...Object.values(prev));
        expect(prev[rounds[i].excluded!], `${d.name} round ${i + 1}`).toBeCloseTo(lowest, 9);
      }
      const final = Object.keys(rounds[rounds.length - 1].counts);
      expect(proj[d.id].tcp.map((t) => t.party).sort(), d.name).toEqual(final.sort());
    }
  });
  it('the last distribution is exactly the two-candidate result in every seat', () => {
    const proj = projectAll(s);
    for (const d of SEATS) {
      const o = proj[d.id];
      if (o.tcp.length < 2 || o.rounds.length < 2) continue;
      const fin = o.rounds[o.rounds.length - 1].counts;
      const sum = (fin[o.tcp[0].party] ?? 0) + (fin[o.tcp[1].party] ?? 0);
      expect(((fin[o.tcp[0].party] ?? 0) / sum) * 100, d.name).toBeCloseTo(o.tcp[0].pct, 6);
    }
  });
  it('a close three-way count sends the third candidate out even if they would have won', () => {
    const o = seatOutcome(s, 'ryan', { LNP: 36, GRN: 31.9, ALP: 32.1 });
    expect(o.tcp.map((t) => t.party)).not.toContain('GRN');
  });
  it('steps show who went out, how much moved and where it went', () => {
    const r = runIrv([{ id: 'ALP', party: 'ALP', votes: 40 }, { id: 'LIB', party: 'LIB', votes: 38 }, { id: 'GRN', party: 'GRN', votes: 14 }, { id: 'ONP', party: 'ONP', votes: 8 }], defaultFlow);
    const st = prefSteps(r.rounds);
    expect(st.map((x) => x.excluded)).toEqual([undefined, 'ONP', 'GRN']);
    expect(st[1].moved).toBeCloseTo(8, 5);
    const gained = st[1].rows.reduce((a, x) => a + x.delta, 0);
    expect(gained).toBeCloseTo(8, 5);
    expect(st[0].rows.find((x) => x.party === 'ONP')!.out).toBe(true);
    expect(st[2].final).toBe(true);
    // One Nation preferences favour the Liberals; Greens preferences favour Labor
    expect(st[1].rows.find((x) => x.party === 'LIB')!.delta).toBeGreaterThan(st[1].rows.find((x) => x.party === 'ALP')!.delta);
    expect(st[2].rows.find((x) => x.party === 'ALP')!.delta).toBeGreaterThan(st[2].rows.find((x) => x.party === 'LIB')!.delta);
  });
});
