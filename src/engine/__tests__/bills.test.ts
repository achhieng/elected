import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { withRng } from '../helpers';
import { areaOf, costBill, leaves, packageId, POLICY_AREAS, neutralProvisions, supportTags, aiProvisions } from '../../data/policies';
import { CATALOGUE, TEMPLATES } from '../../data/catalogue';
import { introducePlayerBill, billCapital, billRoutes } from '../legislation';
import { policyNow, lawSocial, lawLines } from '../stats';
import { lobbyAsk, addCommitment, checkIntroduced } from '../commitments';

function cfg(): CreatorConfig {
  return {
    first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
    state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler', 'union'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
    party: 'ALP', faction: 'left', role: 'backbencher', beliefs: [{ id: 'socialDemocracy', strength: 6 }, { id: 'medicare', strength: 6 }, { id: 'unionRights', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed: 'bills-seed' },
  };
}

describe('policy catalogue and bills', () => {
  it('has a large, valid catalogue', () => {
    expect(CATALOGUE.length).toBeGreaterThanOrEqual(45);
    for (const p of CATALOGUE) for (const m of p.measures) expect(m.options[m.cur], `${p.id}.${m.id}`).toBeTruthy();
    for (const a of POLICY_AREAS) {
      const c = costBill(a, neutralProvisions(a));
      if (a.kind === 'catalogue') expect(Math.abs(c.total)).toBeLessThan(1e-9);
      expect(Number.isFinite(costBill(a, aiProvisions(a, 3, () => 0, -2)).total)).toBe(true);
    }
    for (const t of TEMPLATES) for (const pid of Object.keys(t.picks)) expect(areaOf(pid), pid).toBeTruthy();
  });
  it('builds a package with funding and costs it as the sum of its parts', () => {
    const id = packageId(['medicareRenewal', 'housingSupply', 'funding']);
    const a = areaOf(id)!;
    const prov: Record<string, number> = { start: 0, phase: 1, 'medicareRenewal.bulk': 1, 'housingSupply.social': 1, 'funding.cut.other': 10, 'funding.tax.levy': 0.5 };
    const total = costBill(a, prov).effect.annual;
    const parts = leaves(id, prov).reduce((s, l) => s + l.area.model(l.prov).annual, 0);
    expect(total).toBeCloseTo(parts, 5);
    expect(supportTags(id, prov).pro.length).toBeGreaterThan(0);
    expect(billCapital(id, prov)).toBeGreaterThan(2);
  });
  it('introduces a package, and once law it moves settings, budget lines and society', () => {
    const s = newGame(cfg());
    s.player.pc = 40;
    s.player.hours = 40;
    s.player.energy = 100;
    const me = s.people[s.player.personId];
    if (!me.seatId || s.seats[me.seatId].memberId !== me.id) {
      const st = s.seats[me.seatId!];
      st.memberId = me.id;
      st.holder = me.party;
      st.vacant = false;
    }
    expect(billRoutes(s).find((r) => r.id === 'own')!.why).toBeNull();
    const id = packageId(['jobseekerReform', 'netZero', 'funding']);
    const prov = { ...Object.fromEntries(Object.entries(neutralProvisions(areaOf(id)!))), 'jobseekerReform.rate': 1, 'netZero.target': 1, 'funding.tax.company': 1, start: 0, phase: 1 };
    const r = withRng(s, (rng) => introducePlayerBill(s, id, prov, 'Fair Go Bill', { route: 'own', rng }));
    expect(r).toMatch(/introduced/);
    const b = s.bills.find((x) => x.title.startsWith('Fair Go Bill'))!;
    b.stage = 'assent';
    b.assentDate = s.date;
    b.startDate = s.date;
    b.actualFactor = 1;
    const later = new Date(new Date(s.date).getTime() + 400 * 864e5).toISOString().slice(0, 10);
    const P = policyNow(s, later).P;
    expect(P['w.js']).toBeCloseTo(890);
    expect(P['env.target']).toBe(75);
    expect(P['co.large']).toBeCloseTo(31);
    const L = lawLines(s, later);
    expect(L.lines['spend:social']).toBeLessThan(0);
    expect(L.lines['tax:company']).toBeGreaterThan(0);
    const soc = lawSocial(s, later);
    expect(soc['pov.rate']?.[0].value).toBeLessThan(0);
    expect(soc['env.emissions']?.[0].value).toBeLessThan(0);
  });
  it('lobby groups ask for specific legislation, and delivering it keeps the promise', () => {
    const s = newGame(cfg());
    const org = Object.values(s.people).find((p) => p.kind === 'lobbyist' && /Farm/.test(p.org ?? ''))!;
    const ask = withRng(s, (rng) => lobbyAsk(s, rng, org));
    expect(ask.kind).toBe('introduce');
    const money = s.player.money;
    const c = addCommitment(s, ask);
    expect(s.player.money).toBeGreaterThan(money);
    const area = areaOf(ask.policy!)!;
    const prov = { ...neutralProvisions(area), [ask.measure!]: ask.option! };
    const fake = { id: 'x', title: 'T', area: area.id, provisions: prov } as unknown as Parameters<typeof checkIntroduced>[1];
    checkIntroduced(s, fake);
    expect(c.status).toBe('kept');
  });
});
