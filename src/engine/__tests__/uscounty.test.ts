import { describe, it, expect } from 'vitest';
import { COUNTIES, COUNTIES_BY_STATE, STATE_D24 } from '../../data/usCounties';
import { countyShares, countyCounted, primaryCounties } from '../usCounty';

describe('US counties', () => {
  it('has every county with its 2024 result', () => {
    expect(COUNTIES.length).toBeGreaterThan(3100);
    expect(Object.keys(COUNTIES_BY_STATE).length).toBe(51);
    // Georgia and Pennsylvania two-party 2024 shares (Harris ~49.1, ~49.0)
    expect(STATE_D24.GA).toBeGreaterThan(48);
    expect(STATE_D24.GA).toBeLessThan(50.5);
  });
  it('county shares add back to the statewide share', () => {
    for (const [st, d] of [['PA', 53], ['TX', 44], ['WY', 30], ['MA', 66]] as const) {
      const sh = countyShares(st, d, 'test');
      const cs = COUNTIES_BY_STATE[st];
      const v = cs.reduce((a, c) => a + c.votes, 0);
      const avg = cs.reduce((a, c) => a + sh[c.fips] * c.votes, 0) / v;
      expect(Math.abs(avg - d)).toBeLessThan(0.3);
    }
  });
  it('counties report as the state counts', () => {
    const half = Object.values(countyCounted('OH', 0.5, 'x'));
    expect(half.some((k) => k === 0) || half.some((k) => k < 1)).toBe(true);
    expect(Object.values(countyCounted('OH', 1, 'x')).every((k) => k === 1)).toBe(true);
  });
  it('a statewide primary adds up county by county', () => {
    const rows = primaryCounties('MI', 'p', [{ id: 'a', pct: 48, wing: 1 }, { id: 'b', pct: 37, wing: -1 }, { id: 'c', pct: 15 }], 1);
    const v = rows.reduce((a, r) => a + r.c.votes, 0);
    const a = rows.reduce((s, r) => s + r.pct.a * r.c.votes, 0) / v;
    expect(Math.abs(a - 48)).toBeLessThan(1);
  });
});
