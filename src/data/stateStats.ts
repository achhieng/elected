// State statistics. The game models the national economy and society in detail; each state's
// figures are drawn from them with the state's own standing relative to the nation (from the ABS,
// AIHW, the Productivity Commission's Report on Government Services and the 2025–26 state budgets,
// rounded). They move with the national figures and with the policies that drive them.
export type StateId = 'NSW' | 'VIC' | 'QLD' | 'WA' | 'SA' | 'TAS' | 'ACT' | 'NT';
export const STATE_IDS: StateId[] = ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'];
export const STATE_FULL: Record<StateId, string> = {
  NSW: 'New South Wales', VIC: 'Victoria', QLD: 'Queensland', WA: 'Western Australia', SA: 'South Australia', TAS: 'Tasmania', ACT: 'the Australian Capital Territory', NT: 'the Northern Territory',
};

type Row = Record<StateId, number>;
const row = (NSW: number, VIC: number, QLD: number, WA: number, SA: number, TAS: number, ACT: number, NT: number): Row => ({ NSW, VIC, QLD, WA, SA, TAS, ACT, NT });

/** How a state figure is drawn from the national one. */
type Rule =
  | { add: Row } // national + offset (rates and percentages)
  | { mul: Row } // national × ratio (prices, waits, rates per 100,000)
  | { share: Row }; // national × the state's share (totals)

export const STATE_RULES: Record<string, Rule> = {
  // people
  'pop.growth': { add: row(-0.3, 0.2, 0.3, 0.8, -0.4, -1.0, 0.1, -0.6) },
  'pop.seniors': { add: row(0.2, -0.6, 0, -1.5, 2.4, 4.0, -2.5, -8.0) },
  // economy and jobs
  growth: { add: row(-0.2, -0.1, 0.3, 0.8, 0, -0.4, 0.4, 0.2) },
  unemployment: { add: row(-0.2, 0.4, 0, -0.6, 0.2, 0.1, -0.9, 0.3) },
  'jobs.partic': { add: row(-1.0, -0.3, 0.4, 2.4, -3.0, -4.6, 4.2, 4.5) },
  wages: { add: row(-0.1, 0, 0.1, 0.4, 0, -0.1, -0.1, 0) },
  inflation: { add: row(0, -0.2, 0.2, 0.3, 0, -0.3, -0.4, 0) },
  'inc.median': { mul: row(1.04, 0.98, 0.97, 1.09, 0.93, 0.88, 1.28, 1.12) },
  // housing
  housePrice: { mul: row(1.4, 0.95, 1.02, 0.96, 0.94, 0.8, 1.1, 0.62) },
  housePriceGrowth: { add: row(-1.5, -4, 3.5, 9, 5, -2, -3, -1) },
  'rent.median': { mul: row(1.13, 0.88, 1.02, 1.05, 0.88, 0.82, 1.06, 0.92) },
  'home.own': { add: row(-2.5, 0.9, -2.5, 3.5, 2, 4, 0.5, -11) },
  'homeless.total': { share: row(0.34, 0.25, 0.18, 0.086, 0.06, 0.017, 0.013, 0.056) },
  'housing.supply': { share: row(0.27, 0.3, 0.21, 0.11, 0.06, 0.015, 0.02, 0.005) },
  // health (public hospitals are run by the states)
  'h.edOnTime': { add: row(4, -1, -3, -8, -8, -14, -16, -6) },
  'h.elective': { mul: row(1, 0.8, 0.85, 1, 1.1, 1.6, 1.4, 1) },
  'h.life': { add: row(0, 0.3, -0.3, 0.3, -0.1, -1.3, 1, -4.5) },
  'h.sat': { add: row(0, 1, -1, -1, -2, -4, 1, -3) },
  // schools and TAFE
  'ed.y12': { add: row(-1, 2, 1, -2, 1, -6, 3, -16) },
  'ed.score': { add: row(5, 7, -6, 2, -8, -10, 15, -40) },
  'ed.tafeEnrol': { share: row(0.3, 0.3, 0.19, 0.09, 0.07, 0.02, 0.02, 0.01) },
  // police, courts and prisons
  'cr.rate': { mul: row(0.92, 1, 1.15, 1.15, 1.05, 0.85, 0.85, 2.6) },
  'cr.violent': { mul: row(0.95, 0.95, 1.1, 1.25, 1.05, 0.8, 0.75, 3.5) },
  'cr.property': { mul: row(0.85, 1.05, 1.2, 1.2, 1.05, 0.9, 0.9, 2.2) },
  'cr.fdv': { mul: row(0.95, 1.15, 1.1, 1, 0.9, 0.7, 0.7, 4) },
  'cr.incarc': { mul: row(0.9, 0.6, 1.15, 1.6, 1.15, 0.75, 0.6, 4.4) },
  'cr.safety': { add: row(0, -0.2, -0.2, -0.3, 0, 0.3, 0.5, -1.2) },
  // transport, energy and the environment
  'inf.congestion': { add: row(6, 4, 1, -2, -5, -8, -10, -14) },
  'inf.pt': { add: row(6, 4, -2, -2, -6, -14, -4, -20) },
  'inf.power': { mul: row(1.04, 0.88, 1, 0.95, 1.25, 0.88, 0.85, 0.85) },
  'env.emissions': { share: row(0.26, 0.19, 0.31, 0.19, 0.045, 0.002, 0.002, 0.04) },
};

/** Renewable share of each state's electricity (2024), moving with the national share. */
export const RENEW_2024 = row(34, 40, 27, 36, 72, 99, 100, 12);
export const NAT_RENEW_2024 = 39;

/** Each state's share of national output (gross state product over GDP). */
export const GSP_SHARE = row(0.315, 0.232, 0.193, 0.162, 0.058, 0.017, 0.023, 0.012);

/** The 2025–26 state budgets: revenue and spending ($bn), and net debt as a share of GSP. */
export const STATE_BUDGET: Record<StateId, { rev: number; spend: number; debt: number }> = {
  NSW: { rev: 129, spend: 131.7, debt: 10.6 },
  VIC: { rev: 100.3, spend: 101.8, debt: 25 },
  QLD: { rev: 90, spend: 98.6, debt: 11 },
  WA: { rev: 52.5, spend: 50, debt: 7 },
  SA: { rev: 27.4, spend: 27.2, debt: 13 },
  TAS: { rev: 9.6, spend: 11, debt: 9 },
  ACT: { rev: 8.4, spend: 8.9, debt: 15 },
  NT: { rev: 9, spend: 10, debt: 30 },
};
