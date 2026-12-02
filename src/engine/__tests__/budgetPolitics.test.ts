import { describe, it, expect } from 'vitest';
import { newGame, addDays, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { withRng, isLeader, isPM } from '../helpers';
import { applyJurisdiction } from '../jurisdiction';
import { registerSystems } from '../electoral';
import { deliverBudget, emptyDraft } from '../budget';
import { objectionsTo, reactionsTo, summarise, unrestWeekly, UNREST_RESOLVERS } from '../budgetPolitics';
import { makeBill, resolveDivisions, whipFor } from '../legislation';
import { areaOf, packageId } from '../../data/policies';
import type { GameState } from '../types';

const cfg = (role: string, party = 'ALP', seed = 'bp'): CreatorConfig =>
  ({
    first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party, faction: 'unaligned', role, beliefs: [{ id: 'socialDemocracy', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed },
  }) as unknown as CreatorConfig;

const AUSTERITY = {
  'budgetPrograms.pg.other.aps': -30,
  'budgetPrograms.pg.social.jobseeker': -25,
  'budgetPrograms.pg.health.hospitals': -15,
  'budgetPrograms.pg.education.govSchools': -10,
};

function fresh(role = 'backbencher', seed = 'bp1') {
  registerSystems(null);
  applyJurisdiction('federal');
  return newGame(cfg(role, 'ALP', seed));
}

describe('the politics of the Budget', () => {
  it('cutting the public service, welfare, hospitals and schools enrages unions and welfare groups, and the government pays in the polls', () => {
    const s = fresh();
    const d = emptyDraft(s);
    d.prov = { ...AUSTERITY };
    const sm = summarise(packageId(['incomeTax', 'budgetSpend', 'budgetPrograms']), Object.fromEntries(Object.entries(AUSTERITY).map(([k, v]) => [k, v])));
    expect(sm.directCut).toBeGreaterThan(5);
    const rs = reactionsTo(sm);
    expect(rs.find((r) => r.group === 'unions')!.score).toBeLessThan(-3.5);
    expect(rs.find((r) => r.group === 'welfare')!.score).toBeLessThan(-3);
    expect(rs.find((r) => r.group === 'nurses')!.score).toBeLessThan(-3);
    const before = { gov: s.national.pressure.ALP ?? 0, opp: s.national.pressure.COAL ?? 0, pm: s.national.pmApproval };
    withRng(s, (rng) => deliverBudget(s, rng, d, true));
    expect(s.budgetReaction).toBeDefined();
    expect(s.budgetReaction!.poll).toBeLessThan(-0.3);
    expect(s.budgetReaction!.jobs.direct).toBeLessThan(-5);
    expect((s.national.pressure.ALP ?? 0) - before.gov).toBeLessThan(-0.3);
    expect((s.national.pressure.COAL ?? 0) - before.opp).toBeGreaterThan(0.05);
    expect(s.national.pmApproval).toBeLessThan(before.pm);
    // the angriest groups start campaigns
    expect((s.unrest ?? []).length).toBeGreaterThan(1);
    expect(s.news.some((n) => /ACTU|ACOSS/.test(n.headline))).toBe(true);
    expect(s.annualReport?.reaction?.reactions.length).toBeGreaterThan(2);
  });

  it('campaigns build into rallies and strikes; the government can restore funding to end them', () => {
    const s = fresh('frontbencher', 'bp2');
    // the response is the Treasurer's call (anyone else is told what the government did)
    s.people[s.player.personId].portfolio = 'Treasury';
    const d = emptyDraft(s);
    d.prov = { ...AUSTERITY };
    withRng(s, (rng) => deliverBudget(s, rng, d, true));
    const rng = new Rng(9);
    for (let i = 0; i < 30 && !s.inbox.some((m) => m.eventId === 'unrestResponse'); i++) {
      s.date = addDays(s.date, 7);
      unrestWeekly(s, rng);
    }
    const m = s.inbox.find((x) => x.eventId === 'unrestResponse')!;
    expect(m).toBeDefined();
    expect(m.choices!.map((c) => c.id)).toEqual(expect.arrayContaining(['meet', 'pc', 'firm']));
    const u = s.unrest!.find((x) => x.id === m.data!.unrest)!;
    if (m.choices!.some((c) => c.id === 'restore')) {
      s.player.pc = 50;
      const before = s.bills.length;
      const r = UNREST_RESOLVERS.unrestResponse(s, rng, 'restore', m.data as Record<string, unknown>);

      expect(r).toMatch(/Restoring Funding|Cabinet/);
      if (/Restoring/.test(r)) {
        expect(s.bills.length).toBe(before + 1);
        expect(u.stage).toBe('settled');
        expect(s.bills.find((b) => /Restoring Funding/.test(b.title))!.effect!.annual).toBeLessThan(0);
      }
    } else {
      s.player.pc = 50;
      UNREST_RESOLVERS.unrestResponse(s, rng, 'pc', m.data as Record<string, unknown>);
      expect(u.intensity).toBeLessThan(60);
    }
  });

  it('a backbencher is told how the government answered a rally, not asked', () => {
    const s = fresh('frontbencher', 'bp2');
    s.people[s.player.personId].portfolio = undefined;
    s.people[s.player.personId].office = undefined;
    const d = emptyDraft(s);
    d.prov = { ...AUSTERITY };
    withRng(s, (rng) => deliverBudget(s, rng, d, true));
    const rng = new Rng(9);
    for (let i = 0; i < 30 && !s.inbox.some((m) => m.data?.breaking && /rally|strike|blitz/i.test(m.title)); i++) {
      s.date = addDays(s.date, 7);
      unrestWeekly(s, rng);
    }
    expect(s.inbox.some((m) => m.eventId === 'unrestResponse')).toBe(false);
    const m = s.inbox.find((x) => x.data?.breaking && /rally|strike|blitz/i.test(x.title));
    expect(m).toBeDefined();
    expect(m!.choices).toBeUndefined();
  });

  it('the left of the governing party objects to welfare and job cuts; ignored, they may cross the floor', () => {
    const s = fresh('backbencher', 'bp3');
    const id = packageId(['budgetPrograms']);
    const prov = { start: 0, phase: 1, 'pg.social.jobseeker': -40, 'pg.other.aps': -40 };
    const objs = objectionsTo(s, 'budgetPrograms', prov);
    const left = objs.find((o) => o.kind === 'faction' && /Left/.test(o.from));
    expect(left).toBeDefined();
    expect(left!.severity).toBeGreaterThanOrEqual(2);
    expect(Object.keys(left!.compromise)).toEqual(expect.arrayContaining(['pg.social.jobseeker']));
    expect(left!.compromise['pg.social.jobseeker']).toBe(-20);
    void id;
  });

  it('a party leader decides how the party votes: a Prime Minister who votes down their own bill takes the government with them', () => {
    const s = fresh('leader', 'bp4');
    expect(isLeader(s) && isPM(s)).toBe(true);
    const area = areaOf('budgetPrograms')!;
    const b = makeBill(s, area, { start: 0, phase: 1, 'pg.health.mental': 20 }, s.people[s.government.pmId], { title: 'Mental Health Funding Bill', government: true });
    b.stage = 'committee';
    s.divisions = { date: s.date, billIds: [b.id] };
    withRng(s, (rng) => resolveDivisions(s, rng, { [b.id]: 'N' }));
    expect(b.stage).toBe('defeated');
    expect(b.whips?.ALP).toBe('no');
    expect(s.news.some((n) => /votes down the government/.test(n.headline))).toBe(true);
  });

  it('a coalition partner whose objection was ignored will not back the bill', () => {
    const s = fresh('backbencher', 'bp5');
    const area = areaOf('budgetPrograms')!;
    const b = makeBill(s, area, { start: 0, phase: 1, 'pg.health.mental': 5 }, s.people[s.government.pmId], { title: 'Test Bill', government: true });
    const partner = s.government.bloc === 'coalition' ? 'NAT' : 'GRN';
    if (partner === 'GRN') s.government.partners = ['GRN'];
    expect(whipFor(s, partner, b)).toBe('aye');
    b.rebels = [{ party: partner, strength: 3, partner: true, from: 'Partner' }];
    expect(whipFor(s, partner, b)).toBe('no');
    b.rebels = [{ party: partner, strength: 2, partner: true, from: 'Partner' }];
    expect(whipFor(s, partner, b)).toBe('free');
  });

  it('ignored faction objections turn into votes against on the floor', () => {
    const s = fresh('backbencher', 'bp6');
    const area = areaOf('budgetPrograms')!;
    const count = (rebels: boolean) => {
      let noes = 0;
      for (let k = 0; k < 4; k++) {
        const b = makeBill(s, area, { start: 0, phase: 1, 'pg.social.jobseeker': -40 }, s.people[s.government.pmId], { title: 'Savings Bill ' + k, government: true });
        if (rebels) b.rebels = [{ party: 'ALP', faction: 'left', strength: 3, from: 'Labor Left' }];
        b.stage = 'committee';
        s.divisions = { date: s.date, billIds: [b.id] };
        withRng(s, (rng) => resolveDivisions(s, rng, {}));
        noes += b.house?.byParty?.ALP?.n ?? 0;
      }
      return noes;
    };
    expect(count(true)).toBeGreaterThan(count(false) + 4);
  });
});

export type { GameState };
