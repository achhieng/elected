import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { advanceNight, tally } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { finishByElection } from '../byelection';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { SEATS, MAJORITY, projectAll, coalitionSeats } from '../model';
import { applyJurisdiction } from '../jurisdiction';
import { ACTIONS } from '../actions';
import { senatorsOf, vacancies } from '../senate';
import { budgetOutlook, stateFinances, BUDGET_TABS } from '../budget';
import { POLICY_AREAS, areaOf } from '../../data/policies';
import { CATALOGUE, TEMPLATES } from '../../data/catalogue';
import { nswPollingDay } from '../jur';

const cfg = (over: Partial<CreatorConfig> = {}): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state: 'NSW', seatId: 'parramatta', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'nsw', seed: 'nsw-seed' },
  ...over,
});

describe('New South Wales', () => {
  afterAll(() => applyJurisdiction('federal'));

  it('polling day is the fourth Saturday in March', () => {
    expect(nswPollingDay(2023)).toBe('2023-03-25');
    expect(nswPollingDay(2027)).toBe('2027-03-27');
    expect(nswPollingDay(2031)).toBe('2031-03-22');
  });

  it('starts with the 2023 Legislative Assembly after the by-elections, and a 42-member Council', () => {
    applyJurisdiction('nsw');
    expect(SEATS.length).toBe(93);
    expect(MAJORITY).toBe(47);
    const s = newGame(cfg());
    expect(s.electionDate).toBe('2027-03-27');
    const c: Record<string, number> = {};
    for (const d of SEATS) c[s.seats[d.id].holder] = (c[s.seats[d.id].holder] || 0) + 1;
    expect(c).toEqual({ ALP: 46, LIB: 24, NAT: 11, IND: 9, GRN: 3 });
    expect(coalitionSeats(c)).toBe(35);
    const proj = projectAll(s);
    expect(SEATS.filter((d) => proj[d.id].winner === s.seats[d.id].holder).length).toBeGreaterThan(84);
    const mlcs = senatorsOf(s);
    expect(mlcs.length).toBe(42);
    expect(mlcs.filter((p) => p.senate!.cls === 'next').length).toBe(21);
    expect(vacancies('NSW')).toBe(21);
    expect(s.people[s.government.pmId].party).toBe('ALP');
    // fixed terms: the Premier cannot call an early election
    expect(ACTIONS.find((a) => a.id === 'callElection')!.unavailable!(s)).toMatch(/fixed four-year terms/);
  });

  it('has a state Budget and state policies', () => {
    applyJurisdiction('nsw');
    expect(BUDGET_TABS.map((t) => t.id)).toContain('transport');
    expect(POLICY_AREAS.some((a) => a.id === 'incomeTax')).toBe(false);
    expect(POLICY_AREAS.some((a) => a.id === 'payrollTax')).toBe(true);
    for (const t of TEMPLATES) for (const pid of Object.keys(t.picks)) expect(areaOf(pid)).toBeTruthy();
    expect(CATALOGUE.length).toBeGreaterThan(20);
    const s = newGame(cfg());
    const f = stateFinances(s);
    expect(f.revenue).toBeGreaterThan(125);
    expect(f.balance).toBeLessThan(0);
    const o = budgetOutlook(s, { prov: { 'payrollTax.rate': 0.5 }, picks: [] });
    expect(o.taxDelta).toBeGreaterThan(1);
  });

  it('plays to the March 2027 election: the Assembly and half the Council', () => {
    applyJurisdiction('nsw');
    const s = newGame(cfg({ settings: { ...cfg().settings, start: 'campaign' } }));
    let guard = 0;
    let budget = false;
    while (s.phase === 'term' || s.phase === 'campaign' || s.phase === 'byElectionNight') {
      if (s.phase === 'byElectionNight') finishByElection(s);
      nextWeek(s);
      if (s.bills.some((b) => b.budget)) budget = true;
      if (++guard > 40) break;
    }
    void budget;
    expect(s.phase).toBe('electionNight');
    expect(s.night!.date ?? s.electionDate).toBe('2027-03-27');
    advanceNight(s, s.night!, 1260);
    const t = tally(s.night!);
    expect(Object.values(t.total).reduce((a, b) => a + b, 0)).toBeGreaterThan(80);
    finishElection(s);
    if (s.phase === 'negotiation') concludeNegotiation(s);
    expect(s.phase).toBe('results');
    const rec = s.elections[s.elections.length - 1];
    expect(Object.values(rec.partySeats).reduce((a, b) => a + b, 0)).toBe(93);
    expect(Object.values(rec.senate!.composition).reduce((a, b) => a + b, 0)).toBe(42);
    expect(s.electionDate).toBe('2031-03-22');
  });
});
