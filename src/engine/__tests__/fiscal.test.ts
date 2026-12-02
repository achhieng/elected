import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { withRng } from '../helpers';
import { applyJurisdiction } from '../jurisdiction';
import { registerSystems } from '../electoral';
import { budgetOutlook, deliverBudget, emptyDraft } from '../budget';
import { economyWeekly } from '../economy';
import { addDays } from '../setup';
import { lawJobs, programSpendAll, spendingBreakdown, revenueBreakdown, fundProjection } from '../fiscal';
import { BUDGET_PROGRAMS_AREA, REVENUE_AREA_DEF, WEALTH_FUND_AREA, areaOf, budgetPrograms, jobsOf } from '../../data/policies';
import type { GameState } from '../types';

const cfg = (jurisdiction: 'federal' | 'nz' | 'nsw', seatId: string, state: string, seed: string): CreatorConfig =>
  ({
    first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'unaligned', role: 'backbencher', beliefs: [{ id: 'socialDemocracy', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction, seed },
  }) as unknown as CreatorConfig;

/** Put a Budget into law straight away, starting now. */
function enact(s: GameState, prov: Record<string, number>) {
  const d = emptyDraft(s);
  d.prov = prov;
  const b = withRng(s, (rng) => deliverBudget(s, rng, d, true))!;
  b.amendments = [];
  b.stage = 'assent';
  b.assentDate = s.date;
  b.startDate = s.date;
  return b;
}

describe('the Budget in depth', () => {
  afterAll(() => {
    registerSystems(null);
    applyJurisdiction('federal');
  });

  it('every portfolio breaks into programs, mandatory and discretionary, that add up to it', () => {
    registerSystems(null);
    applyJurisdiction('federal');
    const s = newGame(cfg('federal', 'aston', 'VIC', 'f1'));
    const progs = budgetPrograms();
    expect(progs.length).toBeGreaterThan(60);
    expect(progs.some((p) => p.mandatory) && progs.some((p) => !p.mandatory)).toBe(true);
    const now = programSpendAll(s);
    const health = progs.filter((p) => p.dept === 'health').reduce((a, p) => a + now[p.key], 0);
    expect(health).toBeGreaterThan(90);
    const sb = spendingBreakdown(s);
    const social = sb.find((x) => x.id === 'social')!;
    // pensions and payments: almost all of social security is mandatory
    expect(social.mandatory / social.value).toBeGreaterThan(0.8);
    const defence = sb.find((x) => x.id === 'defence')!;
    expect(defence.mandatory).toBe(0);
  });

  it('a program can be cut to nothing or tripled, and counts the jobs it pays for directly and supports indirectly', () => {
    registerSystems(null);
    applyJurisdiction('federal');
    const hosp = BUDGET_PROGRAMS_AREA.provisions.find((p) => p.id === 'pg.health.hospitals')!;
    expect(hosp.min).toBe(-100);
    expect(hosp.max).toBe(300);
    const up = jobsOf('budgetPrograms', { 'pg.health.hospitals': 20 });
    expect(up.direct).toBeGreaterThan(20);
    expect(up.indirect).toBeGreaterThan(0);
    // a payment supports jobs indirectly, not directly
    const pension = jobsOf('budgetPrograms', { 'pg.social.agePension': 10 });
    expect(pension.indirect).toBeGreaterThan(pension.direct * 5);
    // cutting welfare saves money and costs jobs
    const cut = BUDGET_PROGRAMS_AREA.model({ 'pg.social.jobseeker': -50 });
    expect(cut.annual).toBeGreaterThan(5);
    expect(jobsOf('budgetPrograms', { 'pg.social.jobseeker': -50 }).total).toBeLessThan(0);
  });

  it('taxes are no longer capped, but each extra point raises less', () => {
    registerSystems(null);
    applyJurisdiction('federal');
    const it = areaOf('incomeTax')!;
    const top = it.provisions.find((p) => p.id === 'top')!;
    expect(top.max).toBeGreaterThanOrEqual(40);
    const n = { low: 0, mid: 0, top: 0, threshold: 0, third: 0, t3: 0, t4: 0, lito: 0 };
    const r10 = it.model({ ...n, top: 10 }).annual;
    const r40 = it.model({ ...n, top: 40 }).annual;
    expect(r40).toBeLessThan(r10 * 4);
    expect(r40).toBeGreaterThan(r10);
    expect(it.model({ ...n, top: 40 }).growth).toBeLessThan(it.model({ ...n, top: 10 }).growth * 4);
  });

  it('new ways to raise revenue: a wealth tax, a gas levy and a land tax raise money and show up in the books', () => {
    registerSystems(null);
    applyJurisdiction('federal');
    const ids = REVENUE_AREA_DEF.provisions.map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining(['rv.wealth', 'rv.gas', 'rv.land', 'rv.windfall', 'rv.ftt']));
    const s = newGame(cfg('federal', 'aston', 'VIC', 'f2'));
    const out = budgetOutlook(s, { prov: { 'revenueRaising.rv.wealth': 1, 'revenueRaising.rv.gas': 10 }, picks: [] });
    expect(out.taxDelta).toBeGreaterThan(14);
    expect(out.lines['tax:wealth']).toBeGreaterThan(8);
    enact(s, { 'revenueRaising.rv.wealth': 1 });
    for (let i = 0; i < 8; i++) {
      s.date = addDays(s.date, 7);
      withRng(s, (rng) => economyWeekly(s, rng, addDays(s.date, -7)));
    }
    expect(revenueBreakdown(s).length).toBeGreaterThan(5);
  });

  it('a sovereign wealth fund banks gas revenue and contributions, owns public wind farms, and pays earnings into the Budget', () => {
    registerSystems(null);
    applyJurisdiction('federal');
    expect(WEALTH_FUND_AREA.provisions.map((p) => p.id)).toEqual(expect.arrayContaining(['swf.resource', 'swf.annual', 'swf.wind', 'swf.retailer', 'swf.draw', 'swf.mandate']));
    const s = newGame(cfg('federal', 'aston', 'VIC', 'f3'));
    const jw = jobsOf('wealthFund', { 'swf.wind': 5 });
    expect(jw.direct).toBeGreaterThan(10);
    enact(s, { 'wealthFund.swf.annual': 20, 'wealthFund.swf.resource': 100, 'wealthFund.swf.wind': 5, 'wealthFund.swf.draw': 50 });
    for (let i = 0; i < 104; i++) {
      const prev = s.date;
      s.date = addDays(s.date, 7);
      withRng(s, (rng) => economyWeekly(s, rng, prev));
    }
    const f = s.national.economy.swf!;
    expect(f).toBeDefined();
    expect(f.balance).toBeGreaterThan(30);
    expect(f.energy).toBeGreaterThan(5);
    expect(f.draw).toBeGreaterThan(0);
    expect(f.hist.length).toBeGreaterThan(12);
    expect(fundProjection(s).rows[9].balance).toBeGreaterThan(f.balance);
    // the laws' jobs are counted, direct and indirect
    expect(lawJobs(s).direct).toBeGreaterThan(5);
  });

  it('New Zealand and the states get their own programs, revenue ideas and a fund', () => {
    for (const [j, seat, st] of [['nz', 'nelson', 'NI'], ['nsw', 'sydney', 'NSW']] as const) {
      registerSystems(null);
      applyJurisdiction(j);
      const s = newGame({ ...cfg(j, seat, st, 'f4' + j), heritage: j === 'nz' ? 'New Zealander' : 'Anglo-Australian' });
      const progs = budgetPrograms();
      expect(progs.length, j).toBeGreaterThan(20);
      if (j === 'nz') expect(progs.some((p) => /New Zealand Superannuation/.test(p.name))).toBe(true);
      expect(REVENUE_AREA_DEF.provisions.length, j).toBeGreaterThan(2);
      const out = budgetOutlook(s, { prov: { 'wealthFund.swf.annual': 1, ['budgetPrograms.' + progs.find((p) => !p.locked)!.key]: 10 }, picks: [] });
      expect(out.spendDelta, j).toBeGreaterThan(1);
      enact(s, { 'wealthFund.swf.annual': 2, 'revenueRaising.rv.compliance': 1 });
      for (let i = 0; i < 20; i++) {
        const prev = s.date;
        s.date = addDays(s.date, 7);
        withRng(s, (rng) => economyWeekly(s, rng, prev));
      }
      expect(s.national.economy.swf?.balance ?? 0, j).toBeGreaterThan(0.1);
    }
  });
});
