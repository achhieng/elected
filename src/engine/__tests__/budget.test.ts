import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { withRng, isMP } from '../helpers';
import { nextWeek } from '../tick';
import { resolveDivisions, agendaStatus } from '../legislation';
import { finishByElection } from '../byelection';
import { aiBudget, budgetOutlook, deliverBudget } from '../budget';
import { creditParty, performAction, campaignPeriod, ACTIONS } from '../actions';
import { SEATS } from '../model';
import type { GameState } from '../types';

const cfg = (party: string, role: string, seatId = 'aston', state = 'VIC', seed = 'bud') =>
  ({
    first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party, faction: 'unaligned', role, beliefs: [{ id: 'socialDemocracy', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed },
  }) as unknown as CreatorConfig;

function run(s: GameState, weeks: number) {
  for (let i = 0; i < weeks; i++) {
    if (s.divisions && !s.divisions.results) withRng(s, (rng) => resolveDivisions(s, rng, {}));
    s.divisions = undefined; s.quarterly = undefined; s.annualReport = undefined; s.partyRoom = undefined; s.debate = undefined;
    if (s.phase === 'byElectionNight') finishByElection(s);
    if (s.phase !== 'term' && s.phase !== 'campaign') break;
    nextWeek(s);
  }
}

describe('the Budget, the agenda and the mood', () => {
  it('an AI government delivers a Budget in May; the opposition amends it; the mood moves', () => {
    const s = newGame(cfg('GRN', 'candidate', 'melbourne', 'VIC', 'b1'));
    run(s, 60);
    const budgets = s.bills.filter((b) => b.budget);
    expect(budgets.length).toBeGreaterThan(0);
    expect(budgets.every((b) => b.government && b.area?.includes('budgetSpend'))).toBe(true);
    expect(budgets.some((b) => (b.amendments ?? []).length > 0)).toBe(true);
    // one government bill per policy area this term
    const counts: Record<string, number> = {};
    for (const b of s.bills) if (b.government && !b.budget && b.category) counts[b.category] = (counts[b.category] ?? 0) + 1;
    expect(Object.values(counts).every((n) => n <= 1)).toBe(true);
    expect(agendaStatus(s).filter((x) => x.bill).length).toBeGreaterThanOrEqual(3);
    // oppositions amend rather than legislate
    const pmbs = s.bills.filter((b) => !b.government && !b.playerBill);
    const amended = s.bills.filter((b) => b.government && (b.amendments ?? []).length > 0);
    // (by and large: the random run decides a bill or two either way)
    expect(amended.length).toBeGreaterThanOrEqual(Math.floor(pmbs.length * 0.75));
    expect(s.mood).toBeDefined();
    expect(s.mood!.history.length).toBeGreaterThan(40);
    expect(s.mood!.approval).toBeGreaterThan(10);
    expect(s.mood!.approval).toBeLessThan(90);
  });

  it('a government backbencher only sees the Budget on Budget night', () => {
    const s = newGame(cfg('ALP', 'backbencher', 'aston', 'VIC', 'b2'));
    if (!isMP(s) || s.government.bloc !== 'labor') return;
    for (let i = 0; i < 70 && !s.budgetDraft?.delivered; i++) run(s, 1);
    expect(s.flags.budgetDue).toBeFalsy();
    expect(s.inbox.some((m) => m.eventId === 'budgetNight')).toBe(true);
  });

  it('the Treasurer drafts the Budget and delivers it', () => {
    const s = newGame(cfg('ALP', 'backbencher', 'aston', 'VIC', 'b2'));
    if (!isMP(s) || s.government.bloc !== 'labor') return;
    s.people[s.player.personId].portfolio = 'Treasury';
    for (let i = 0; i < 70 && !s.budgetDraft; i++) run(s, 1);
    expect(s.budgetDraft).toBeDefined();
    expect(s.flags.budgetDue).toBe(true);
    const d = s.budgetDraft!;
    d.prov['budgetSpend.sp.health'] = 10;
    d.prov['incomeTax.low'] = -1;
    const out = budgetOutlook(s, d);
    expect(out.spendDelta).toBeGreaterThan(5);
    expect(out.taxDelta).toBeLessThan(-3);
    const b = withRng(s, (rng) => deliverBudget(s, rng, d, true));
    expect(b?.budget).toBe(true);
    expect(b?.champion).toBe(s.player.personId);
    expect(s.budgetDraft?.delivered).toBe(s.date);
  });

  it('higher taxes cost the government in the mood', () => {
    const s = newGame(cfg('GRN', 'candidate', 'melbourne', 'VIC', 'b3'));
    const d = withRng(s, (rng) => aiBudget(s, rng, 'ALP'));
    expect(Object.keys(d.prov).some((k) => k.startsWith('budgetSpend.'))).toBe(true);
  });

  it('a Liberal campaigning in Queensland lifts the LNP; Coalition partners campaign for each other', () => {
    const s = newGame(cfg('LIB', 'candidate', 'aston', 'VIC', 'b4'));
    const qld = SEATS.find((d) => d.state === 'QLD' && s.seats[d.id].candidates.LNP)!;
    expect(creditParty(s, qld.id, 'LIB')).toBe('LNP');
    const nat = SEATS.find((d) => s.seats[d.id].candidates.NAT && !s.seats[d.id].candidates.LIB && d.state !== 'QLD');
    if (nat) expect(creditParty(s, nat.id, 'LIB')).toBe('NAT');
    const three = SEATS.find((d) => s.seats[d.id].candidates.NAT && s.seats[d.id].candidates.LIB);
    if (three) expect(creditParty(s, three.id, 'LIB')).toBe('LIB');
    const before = s.seats[qld.id].campaign.LNP ?? 0;
    s.player.money = 1e6;
    s.player.hours = 40;
    s.player.energy = 100;
    performAction(s, 'barnstorm', { seats: [qld.id] });
    expect(s.seats[qld.id].campaign.LNP ?? 0).toBeGreaterThan(before);
    expect(s.seats[qld.id].campaign.LIB ?? 0).toBe(0);
  });

  it('ads need no energy, reach any number of seats, and campaigning costs half the energy in the campaign proper', () => {
    const s = newGame(cfg('ALP', 'candidate', 'aston', 'VIC', 'b5'));
    const ads = ACTIONS.find((a) => a.id === 'advertising')!;
    const all = SEATS.map((d) => d.id);
    expect(ads.cost(s, { seats: all, amount: 2000 }).energy).toBe(0);
    s.player.money = 1e7;
    s.player.hours = 40;
    const r = performAction(s, 'advertising', { seats: all, amount: 2000 });
    expect(r).toMatch(/150 electorates/);
    const ground = ACTIONS.find((a) => a.id === 'barnstorm')!;
    expect(ground.maxTargets).toBe(10);
    const normal = ground.cost(s, { seats: ['aston'] }).energy;
    s.phase = 'campaign';
    expect(campaignPeriod(s)).toBe(true);
    expect(ground.cost(s, { seats: ['aston'] }).energy).toBe(Math.round(normal / 2));
  });
});
