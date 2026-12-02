import { it, expect } from 'vitest';
import { termsText, termsFor, NSW_TERMS } from '../terms';
// the on-screen localiser re-runs on its own changes: every parliament's vocabulary must settle
it('each parliament\'s vocabulary settles after one pass', () => {
  const bad: string[] = [];
  const samples = ['The Prime Minister of Australia', 'Australian Government', 'the Australian Government', 'House of Representatives', 'Senate', 'Senator', 'federal election', 'Governor-General', 'Canberra', 'nationally', 'national vote', 'GDP', 'All of Australia', 'Division of Perth', 'Parliament of Australia', 'Commonwealth Parliament', 'Australian Electoral Commission', 'AEC', 'the Coalition', 'Coalition', 'Liberal–National Coalition', 'Premier', 'Deputy Prime Minister', 'Yarralumla', 'Leader of The Greens NSW', 'Leader of The Nationals', 'Federal Budget', 'electoral divisions', 'Statewide vote', 'statewide'];
  for (const j of ['wa', 'sa', 'tas', 'act', 'nt', 'qld', 'vic', 'nsw']) {
    for (const x of [...samples, ...NSW_TERMS.map(([, t]) => t), ...termsFor(j).map(([, t]) => t)]) {
      const a = termsText(j, x);
      const b = termsText(j, a);
      if (a !== b) bad.push(`${j}: ${x} -> ${a} -> ${b}`);
    }
  }
  expect(bad).toEqual([]);
});
