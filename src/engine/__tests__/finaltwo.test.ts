import { it, expect } from 'vitest';
import { finalTwo, nationalTwoParty } from '../model';
it('the statewide two-candidate count follows preferences, not the first-preference order', () => {
  // One Nation narrowly first, but Greens preferences keep Labor in the final two
  const p = { ONP: 26.9, COAL: 26.5, ALP: 25.2, GRN: 12.9, IND: 4.2, OTH: 4.3 };
  expect(finalTwo(p)).toContain('ALP');
  expect(nationalTwoParty(p).a).toBe('ALP');
  // a collapse of the Coalition: Labor against One Nation
  expect(finalTwo({ ONP: 30, COAL: 18, ALP: 27, GRN: 13, IND: 6, OTH: 6 }).sort()).toEqual(['ALP', 'ONP']);
  expect(finalTwo({ ALP: 34, COAL: 32, GRN: 12, ONP: 10, IND: 6, OTH: 6 }).sort()).toEqual(['ALP', 'COAL']);
});
