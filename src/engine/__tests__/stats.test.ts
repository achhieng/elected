import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { withRng } from '../helpers';
import { ensureStats, latestReport, policyNow, allLaws } from '../stats';
import { resolveDivisions, makeBill } from '../legislation';
import { finishByElection } from '../byelection';
import { areaOf } from '../../data/policies';

function cfg(start: 'term' | 'year' = 'term'): CreatorConfig {
  return {
    first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
    state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler', 'union'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
    party: 'ALP', faction: 'left', role: 'backbencher', beliefs: [{ id: 'socialDemocracy', strength: 6 }, { id: 'medicare', strength: 6 }, { id: 'unionRights', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start, jurisdiction: 'federal', seed: 'stats-seed' },
  };
}
const run = (s: ReturnType<typeof newGame>, n: number) => {
  for (let i = 0; i < n; i++) {
    if (s.divisions && !s.divisions.results) withRng(s, (rng) => resolveDivisions(s, rng, {}));
    s.divisions = undefined;
    s.quarterly = undefined;
    s.annualReport = undefined;
    s.partyRoom = undefined;
    s.debate = undefined;
    if (s.phase === 'byElectionNight') finishByElection(s);
    nextWeek(s);
  }
};

describe('statistics', () => {
  it('seeds plausible Australian figures and history from 2016', () => {
    const s = newGame(cfg());
    withRng(s, (rng) => ensureStats(s, rng));
    const r = latestReport(s)!;
    const v = r.v;
    expect(v.pop).toBeGreaterThan(26.5);
    expect(v.pop).toBeLessThan(28.5);
    expect(v.gdp).toBeGreaterThan(2500);
    expect(v.gdp).toBeLessThan(2800);
    expect(v['tax.total']).toBeGreaterThan(600);
    expect(v['tax.total']).toBeLessThan(760);
    expect(v['pov.rate']).toBeGreaterThan(10);
    expect(v['pov.rate']).toBeLessThan(17);
    expect(v['biz.score']).toBeGreaterThan(45);
    expect(v['dem.score']).toBeGreaterThan(75);
    expect(v['tax.eff.d1']).toBeLessThan(0);
    expect(v['tax.eff.p999']).toBeGreaterThan(30);
    expect(s.stats!.history[0].year).toBe(2016);
    expect(s.stats!.history.filter((h) => h.pre).length).toBe(9);
    for (const [k, x] of Object.entries(v)) expect(Number.isFinite(x), k).toBe(true);
  });
  it('flows a passed tax bill into settings and the yearly report', () => {
    const s = newGame(cfg());
    withRng(s, (rng) => ensureStats(s, rng));
    const area = areaOf('welfare')!;
    const b = makeBill(s, area, { jobseeker: 100, pension: 0, age: 0, dsp: 0, ftb: 0, rent: 0, start: 0, phase: 1 }, s.people[s.player.personId], { government: true });
    b.stage = 'assent';
    b.assentDate = s.date;
    b.startDate = s.date;
    b.actualFactor = 1;
    expect(policyNow(s).P['w.js']).toBeCloseTo(890);
    const before = latestReport(s)!.v['pov.rate'];
    run(s, 40);
    const r = latestReport(s)!;
    expect(r.year).toBeGreaterThanOrEqual(2026);
    expect(r.v['set.w.js']).toBeCloseTo(890);
    expect(r.v['pov.rate']).toBeLessThan(before + 0.5);
    expect((r.d!['pov.rate'] ?? []).some((d) => d.law === b.id)).toBe(true);
    expect(allLaws(s).find((l) => l.id === b.id)?.status).toBe('inForce');
    for (const [k, x] of Object.entries(r.v)) expect(Number.isFinite(x), k).toBe(true);
  });
  it('works for a 2028 start', () => {
    const s = newGame(cfg('year'));
    withRng(s, (rng) => ensureStats(s, rng));
    const v = latestReport(s)!.v;
    expect(v.pop).toBeGreaterThan(28);
    expect(s.stats!.history.filter((h) => h.pre).length).toBe(12);
  });
});
