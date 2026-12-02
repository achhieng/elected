import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { registerSystems } from '../electoral';
import { economyWeekly } from '../economy';
import { addDays } from '../setup';
import { settleDebt, treasury, setTreasury, employment } from '../treasury';
import { stateFinances } from '../budget';
import { makeBill, syncInForce } from '../legislation';
import { CATALOGUE } from '../../data/catalogue';
import { IN_FORCE, POLICY_AREAS, REPEAL, areaOf, neutralProvisions } from '../../data/policies';
import { VOTER_TYPES, lawReaction, seatShares, votersReactToLaw, ensureVoters } from '../voterTypes';
import { SEATS } from '../model';
import type { GameState } from '../types';

const cfg = (jurisdiction: 'federal' | 'nsw', seatId: string, state: string, seed: string): CreatorConfig =>
  ({
    first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'unaligned', role: 'backbencher', beliefs: [{ id: 'socialDemocracy', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction, seed },
  }) as unknown as CreatorConfig;

function law(s: GameState, areaId: string, prov: Record<string, number>) {
  const area = areaOf(areaId)!;
  const b = makeBill(s, area, { ...neutralProvisions(area), ...prov }, s.people[s.player.personId], { government: true });
  b.stage = 'assent';
  b.startDate = s.date;
  b.assentDate = s.date;
  s.bills.push(b);
  return b;
}

describe('the Treasury', () => {
  afterAll(() => {
    registerSystems(null);
    applyJurisdiction('federal');
  });

  it('a surplus with no debt builds reserves (or the fund), and a deficit spends reserves first', () => {
    registerSystems(null);
    applyJurisdiction('federal');
    const s = newGame(cfg('federal', 'aston', 'VIC', 't1'));
    const e = s.national.economy;
    e.debt = 0.01;
    e.budget = 2;
    e.surplusTo = 'reserves';
    e.debt = settleDebt(s, 0);
    expect(e.debt).toBe(0);
    expect(e.reserves ?? 0).toBeGreaterThan(0);
    const r = e.reserves!;
    setTreasury(s, { surplusTo: 'fund' });
    settleDebt(s, 0);
    expect(e.swf?.balance ?? 0).toBeGreaterThan(0);
    expect(e.fundDraw).toBe(50);
    e.budget = -1;
    settleDebt(s, 0);
    expect(e.reserves!).toBeLessThan(r);
    expect(treasury(s).income.some((x) => x.id === 'reservesInt')).toBe(true);
  });

  it('state payroll tax rises with the number of people in work', () => {
    registerSystems(null);
    applyJurisdiction('nsw');
    const s = newGame(cfg('nsw', 'albury', 'NSW', 't2'));
    s.national.economy.emp0 = employment(s).employed;
    const before = stateFinances(s).revenueLines.find((r) => r.id === 'payroll')!.value;
    s.national.economy.unemployment -= 1;
    const after = stateFinances(s).revenueLines.find((r) => r.id === 'payroll')!;
    expect(after.value).toBeGreaterThan(before);
    expect(after.jobs ?? 0).toBeGreaterThan(0);
    // and focuses with money attached are on the books
    (s.nation ??= {} as never).mods = [{ id: 'focus-x', label: 'Test focus', revenue: 0.5 }];
    expect(stateFinances(s).revenueLines.some((r) => r.id === 'focusRev')).toBe(true);
    expect(treasury(s).income.some((x) => x.name === 'Test focus')).toBe(true);
    applyJurisdiction('federal');
  });

  it('new policy ideas are offered, sized to the parliament', () => {
    registerSystems(null);
    applyJurisdiction('federal');
    const fed = CATALOGUE.find((c) => c.id === 'idea_automationTax')!;
    expect(fed).toBeTruthy();
    expect(CATALOGUE.some((c) => c.id === 'idea_spaceProgram')).toBe(true);
    expect(POLICY_AREAS.some((a) => a.id === 'idea_jobGuarantee')).toBe(true);
    const fedA = fed.measures[0].options[1].a!;
    applyJurisdiction('nsw');
    const st = CATALOGUE.find((c) => c.id === 'idea_automationTax')!;
    expect(st.measures[0].options[1].a!).toBeLessThan(fedA);
    expect(CATALOGUE.some((c) => c.id === 'idea_spaceProgram')).toBe(false);
    expect(CATALOGUE.some((c) => c.id === 'idea_freeTransit')).toBe(true);
    applyJurisdiction('federal');
  });

  it('a law already in force is not stacked: a newer law on the same measure replaces it, and a repeal ends it', () => {
    registerSystems(null);
    applyJurisdiction('federal');
    const s = newGame(cfg('federal', 'aston', 'VIC', 't3'));
    const first = law(s, 'jobseekerReform', { rate: 1 });
    syncInForce(s);
    expect(IN_FORCE['jobseekerReform.rate']?.opt).toBe(1);
    const cost1 = first.effect!.annual;
    expect(cost1).toBeLessThan(0);
    const second = law(s, 'jobseekerReform', { rate: 2 });
    second.startDate = addDays(s.date, 1);
    syncInForce(s);
    expect(IN_FORCE['jobseekerReform.rate']?.opt).toBe(2);
    // the first law no longer sets the rate, so its cost is gone
    expect(first.effect!.annual).toBeGreaterThan(cost1);
    expect(first.superseded?.[0]?.key).toBe('jobseekerReform.rate');
    const rep = law(s, 'jobseekerReform', { rate: REPEAL });
    rep.startDate = addDays(s.date, 2);
    syncInForce(s);
    expect(IN_FORCE['jobseekerReform.rate']).toBeUndefined();
    expect(Math.abs(second.effect!.annual)).toBeLessThan(0.01);
  });

  it('voter types: every seat has a mix, and laws move the groups they help', () => {
    registerSystems(null);
    applyJurisdiction('federal');
    const s = newGame(cfg('federal', 'aston', 'VIC', 't4'));
    const sh = seatShares(SEATS.find((d) => d.cls === 'rural')!);
    expect(sh.farmers).toBeGreaterThan(seatShares(SEATS.find((d) => d.cls === 'inner')!).farmers);
    expect(Object.keys(sh).length).toBe(VOTER_TYPES.length);
    const b = law(s, 'jobseekerReform', { rate: 1 });
    const fx = lawReaction(b);
    expect(fx.poor ?? 0).toBeGreaterThan(0);
    const before = ensureVoters(s).mood.poor;
    b.government = true;
    votersReactToLaw(s, b);
    expect(s.voters!.mood.poor).toBeGreaterThan(before);
    for (let i = 0; i < 3; i++) {
      const prev = s.date;
      s.date = addDays(s.date, 7);
      economyWeekly(s, new Rng(i + 1), prev);
    }
    expect((s.national.economy.books ?? []).length).toBeGreaterThan(0);
  });
});
