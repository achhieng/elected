import { describe, it, expect } from 'vitest';
import { applyJurisdiction } from '../jurisdiction';
import { registerSystems } from '../electoral';
import { nationalTwoParty } from '../model';

describe('the national two-party contest', () => {
  it('stays Labor v Coalition as a rule', () => {
    registerSystems(null);
    applyJurisdiction('federal');
    const t = nationalTwoParty({ ALP: 34, COAL: 32, GRN: 12, ONP: 9, IND: 7, OTH: 6 });
    expect(t.classic).toBe(true);
    expect(t.a).toBe('ALP');
  });
  it('becomes Labor v One Nation when One Nation outpolls the Coalition', () => {
    const t = nationalTwoParty({ ALP: 30, COAL: 18, GRN: 11, ONP: 26, IND: 8, OTH: 7 });
    expect(t.classic).toBe(false);
    expect([t.a, t.b]).toEqual(['ALP', 'ONP']);
    // Coalition preferences flow mostly to One Nation, the Greens' to Labor
    expect(t.pct).toBeGreaterThan(45);
    expect(t.pct).toBeLessThan(65);
  });
  it('keeps Labor in the final two on Greens preferences, even third on first preferences', () => {
    const t = nationalTwoParty({ ALP: 19, COAL: 28, GRN: 12, ONP: 29, IND: 7, OTH: 5 });
    expect(t.a).toBe('ALP');
  });
  it('becomes One Nation v Coalition when Labor falls well behind', () => {
    const t = nationalTwoParty({ ALP: 13, COAL: 31, GRN: 7, ONP: 36, IND: 8, OTH: 5 });
    expect([t.a, t.b]).toEqual(['ONP', 'COAL']);
  });
});
