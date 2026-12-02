import { describe, it, expect } from 'vitest';
import { runIrv, twoCandidate, defaultFlow, type Cand } from '../preferential';
import { runStv, droopQuota } from '../stv';
import { SEATS, calibrate, seatOutcome, seatStateDefaults, nationalTpp } from '../model';
import { DEFAULT_PARTIES, PRIMARY_2025, TPP_2025 } from '../../data/parties';
import type { GameState } from '../types';

const c = (id: string, votes: number, party = id): Cand => ({ id, party, votes });

describe('instant-runoff (full preferential)', () => {
  it('elects a candidate with an absolute majority on primaries', () => {
    const r = runIrv([c('ALP', 55), c('LIB', 30), c('GRN', 15)], defaultFlow);
    expect(r.winner).toBe('ALP');
  });

  it('excludes the lowest candidate first and counts down to two', () => {
    const r = runIrv([c('ALP', 34), c('LIB', 40), c('GRN', 16), c('ONP', 10)], defaultFlow);
    expect(r.rounds[1].excluded).toBe('ONP');
    expect(r.rounds[2].excluded).toBe('GRN');
    expect(r.final).toHaveLength(2);
    // Greens preferences flow strongly to Labor and overturn the primary lead
    expect(r.winner).toBe('ALP');
  });

  it('conserves votes under full preferential voting', () => {
    const cands = [c('ALP', 31), c('LIB', 36), c('GRN', 14), c('ONP', 9), c('IND', 6), c('OTH', 4)];
    const r = runIrv(cands, defaultFlow);
    const total = r.final.reduce((a, f) => a + f.votes, 0);
    expect(total).toBeCloseTo(100, 6);
    expect(r.exhausted).toBe(0);
  });

  it('exhausts ballots under optional preferential voting', () => {
    const cands = [c('ALP', 31), c('LIB', 36), c('GRN', 14), c('ONP', 9), c('IND', 10)];
    const r = runIrv(cands, defaultFlow, { optional: true, exhaustRate: () => 0.4 });
    const total = r.final.reduce((a, f) => a + f.votes, 0);
    expect(r.exhausted).toBeGreaterThan(0);
    expect(total + r.exhausted).toBeCloseTo(100, 6);
  });

  it('can force a notional two-candidate count (2PP)', () => {
    const pct = twoCandidate([c('ALP', 30), c('LIB', 30), c('IND', 40)], ['ALP', 'LIB'], defaultFlow);
    expect(pct).toBeGreaterThan(50);
    expect(pct).toBeLessThan(65);
  });

  it('produces a realistic national 2PP from 2025 primaries', () => {
    expect(nationalTpp(PRIMARY_2025)).toBeCloseTo(TPP_2025, 0);
  });
});

describe('seat calibration against the AEC 2025 results', () => {
  const state = {
    parties: Object.fromEntries(DEFAULT_PARTIES.map((p) => [p.id, p])),
    deals: {},
    seats: Object.fromEntries(SEATS.map((s) => [s.id, seatStateDefaults(s)])),
  } as unknown as GameState;
  calibrate(state);

  it('has 150 divisions with ALP 94, Coalition 43, crossbench 13', () => {
    expect(SEATS).toHaveLength(150);
    const by: Record<string, number> = {};
    for (const s of SEATS) by[s.holder] = (by[s.holder] || 0) + 1;
    expect(by.ALP).toBe(94);
    expect((by.LIB || 0) + (by.LNP || 0) + (by.NAT || 0)).toBe(43);
  });

  it('reproduces every 2025 winner from 2025 primaries', () => {
    const wrong: string[] = [];
    for (const s of SEATS) {
      const o = seatOutcome(state, s.id, s.primaries);
      if (o.winner !== s.holder) wrong.push(`${s.name}: model ${o.winner}, actual ${s.holder}`);
    }
    expect(wrong).toEqual([]);
  });

  it('reproduces 2025 two-party-preferred results', () => {
    for (const s of SEATS) {
      const o = seatOutcome(state, s.id, s.primaries);
      expect(Math.abs(o.tppAlp - s.tppAlp)).toBeLessThan(0.05);
    }
  });
});

describe('Senate STV', () => {
  it('uses the Droop quota', () => {
    expect(droopQuota(700000, 6)).toBe(100001);
  });

  it('elects full quotas and fills six vacancies', () => {
    const groups = [
      { id: 'ALP', party: 'ALP', votes: 330000, candidates: 6 },
      { id: 'COAL', party: 'LIB', votes: 290000, candidates: 6 },
      { id: 'GRN', party: 'GRN', votes: 120000, candidates: 3 },
      { id: 'ONP', party: 'ONP', votes: 70000, candidates: 2 },
      { id: 'OTH', party: 'OTH', votes: 190000, candidates: 2 },
    ];
    const r = runStv(groups, 6, defaultFlow, 0.1);
    expect(r.elected).toHaveLength(6);
    const by: Record<string, number> = {};
    for (const e of r.elected) by[e.id] = (by[e.id] || 0) + 1;
    expect(by.ALP).toBe(2);
    expect(by.COAL).toBe(2);
  });

  it('never elects more candidates than a group runs', () => {
    const r = runStv([{ id: 'A', party: 'ALP', votes: 900, candidates: 1 }, { id: 'B', party: 'LIB', votes: 50, candidates: 3 }, { id: 'C', party: 'GRN', votes: 50, candidates: 3 }], 2, defaultFlow);
    expect(r.elected.filter((e) => e.id === 'A')).toHaveLength(1);
    expect(r.elected).toHaveLength(2);
  });
});
