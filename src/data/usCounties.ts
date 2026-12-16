// America's 3,142 counties: real boundaries (Census, via us-atlas) and the real 2024 and 2020
// presidential vote in each (built by scripts/geo/us/counties.mjs). The statewide races of the game
// are shown county by county: each county leans as it did in 2024, moved by the race's own swing.
import raw from './usCounties.json';

export interface County {
  fips: string;
  name: string;
  st: string;
  /** votes cast for President in 2024 */
  votes: number;
  /** the Democrats' share of the two-party vote, 2024 and 2020 */
  d24: number;
  d20: number;
  /** its shape on the game's map, and its middle */
  d: string;
  c: [number, number];
}
type Row = [string, string, string, number, number, number, string, [number, number]];
export const COUNTIES: County[] = (raw as unknown as Row[]).map(([fips, name, st, votes, d24, d20, d, c]) => ({ fips, name, st, votes, d24, d20, d, c }));
export const COUNTIES_BY_STATE: Record<string, County[]> = {};
for (const c of COUNTIES) (COUNTIES_BY_STATE[c.st] = COUNTIES_BY_STATE[c.st] ?? []).push(c);
/** A state's 2024 two-party Democratic share, from its counties. */
export const STATE_D24: Record<string, number> = Object.fromEntries(
  Object.entries(COUNTIES_BY_STATE).map(([st, cs]) => {
    const v = cs.reduce((a, c) => a + c.votes, 0) || 1;
    return [st, cs.reduce((a, c) => a + c.d24 * c.votes, 0) / v];
  }),
);
export const countyWord = (st: string) => (st === 'LA' ? 'parish' : st === 'AK' ? 'borough' : 'county');
