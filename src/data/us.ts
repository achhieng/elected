import { US_CATALOGUE, US_CATEGORIES, US_TEMPLATES, US_AGENDA_TITLE } from './usCatalogue';
// The United States: Congress in Washington, a President elected separately, and fifty states
// with governors of their own. The House of Representatives has 435 members, elected first past
// the post in single-member districts every two years (the first Tuesday after the first Monday in
// November of every even year). The Senate has 100 members, two from each state, elected statewide
// for six-year terms in three classes, so a third of the Senate faces the voters every two years.
// The President is chosen every four years by the Electoral College: 538 electors, 270 to win, given
// state by state to whoever carries the state (Maine and Nebraska also give one elector to the
// winner of each congressional district). Each state elects its own governor, most for four years.
//
// Sources: the Clerk of the House and the Senate Historical Office (membership of the 119th Congress
// on 3 January 2025); Cook Political Report Partisan Voting Index (2025); the Federal Election
// Commission and state certified results (2024 presidential vote by state); the 2020 census
// apportionment (electoral votes 2024–2028); state election codes (primary dates, poll closing
// times); the Congressional Budget Office (the federal budget, fiscal year 2025).
import type { Party, Faction } from './parties';
import type { StartingLaw } from './australia';
import { build, common, L, type Spec } from './smallStates';

const f = (id: string, name: string, econ: number, social: number, share: number, color?: string): Faction => ({ id, name, econ, social, share, ...(color ? { color } : {}) });

/** The parties. Ids reuse the game's blocs: the Democrats are ALP (the main party of the
 *  centre-left), the Republicans LIB (the main party of the right). The Green and Libertarian
 *  parties stand in some districts; independents and new parties can rise in any. */
export const US_PARTIES: Party[] = [
  {
    id: 'ALP', abbr: 'DEM', name: 'Democratic Party', short: 'Democrats', color: '#2f6fe0', bloc: 'labor', founded: 1828, econ: -3, social: -3,
    blurb: 'The party of Jefferson and Jackson, of Roosevelt’s New Deal and Johnson’s Great Society, and of Obama and Biden. A broad coalition of the cities and suburbs, organized labor and minority voters, in the minority in both houses since January 2025.',
    factions: [f('prog', 'Progressive Democrats', -6, -6, 0.33, '#5a8dff'), { ...f('dsa', 'Democratic Socialists of America', -8.5, -7, 0.05, '#c8102e'), parent: 'prog' }, f('mod', 'Moderate Democrats', -2.5, -2.5, 0.47, '#2459c4'), f('cons', 'Conservative Democrats', 0, 1.5, 0.15, '#13306b')],
    issues: { economy: 0.4, health: 0.9, education: 0.7, climate: 0.6, housing: 0.7, immigration: 0.4, crime: 0.2, defence: 0.2, transport: 0.4, welfare: 0.6 },
  },
  {
    id: 'LIB', abbr: 'REP', name: 'Republican Party', short: 'Republicans', color: '#e23b33', bloc: 'coalition', founded: 1854, econ: 4, social: 4,
    blurb: 'The Grand Old Party of Lincoln, Eisenhower and Reagan, holding the White House and both houses of Congress since January 2025. Its base is rural and small-town America, evangelical voters and, since 2016, a growing share of the working class.',
    factions: [f('maga', 'National Populist Republicans', 1.5, 7, 0.5, '#9e1a14'), f('cons', 'Conservative Republicans', 6, 4.5, 0.35, '#e0453c'), f('mod', 'Moderate Republicans', 3.5, 0.5, 0.15, '#f08a83')],
    issues: { economy: 0.9, health: 0.3, education: 0.4, climate: -0.6, housing: 0.4, immigration: 0.9, crime: 0.9, defence: 0.7, transport: 0.4, welfare: -0.4 },
  },
  {
    id: 'GRN', name: 'Green Party of the United States', short: 'Greens', color: '#17a34a', bloc: 'greens', founded: 2001, econ: -7, social: -7,
    blurb: 'The ecological, anti-war party of Ralph Nader’s 2000 campaign and Jill Stein’s, on the ballot in about half the states.',
    factions: [f('eco', 'Eco-socialists', -8, -8, 0.5, '#0c6b30'), f('prag', 'Green Pragmatists', -5, -6, 0.5, '#4cc77a')],
    issues: { economy: -0.2, health: 0.8, education: 0.6, climate: 1, housing: 0.8, immigration: 0.6, crime: -0.3, defence: -0.8, transport: 0.7, welfare: 0.9 },
  },
  {
    id: 'LBT', name: 'Libertarian Party', short: 'Libertarians', color: '#e8a90c', bloc: 'right', founded: 1971, econ: 9, social: -3, ownPoll: true,
    blurb: 'Small government and personal liberty: the largest third party by registration, on the ballot in most states.',
    factions: [f('classical', 'Classical Liberals', 7, -3, 0.55, '#b78300'), f('mises', 'Mises Caucus', 9, 2, 0.45, '#7a5800')],
    issues: { economy: 1, health: -0.3, education: 0.3, climate: -0.5, housing: 0.5, immigration: 0.2, crime: 0.3, defence: -0.4, transport: 0.1, welfare: -0.9 },
  },
];

// ---------------------------------------------------------------- the states
export interface UsState {
  code: string;
  name: string;
  /** electors, 2024–2028 (the 2020 census) */
  ev: number;
  /** the 2024 presidential vote, Democratic share of the two-party vote (%) */
  dem24: number;
  /** the party of each Senate seat on 3 January 2025, by class (1: next elected 2030, 2: 2026, 3: 2028) */
  sen: Partial<Record<1 | 2 | 3, 'ALP' | 'LIB' | 'IND'>>;
  /** the governor's party on 3 January 2025, the next gubernatorial election and the term */
  gov: 'ALP' | 'LIB';
  govNext: number;
  govTerm: 2 | 4;
  /** the governor cannot seek another term at the next election */
  govLimited?: boolean;
  /** when the last polls close, minutes after midnight Eastern Time (1140 = 7pm) */
  close: number;
  /** the state's primary for Congress in 2026: month (0-based), and the date */
  primary: [number, number];
  /** a top-two primary (California, Washington) or Alaska's top four: everyone on one ballot */
  topTwo?: boolean;
  /** a runoff when no one passes 50% (Georgia, Louisiana) */
  runoff?: boolean;
}
const S = (code: string, name: string, ev: number, dem24: number, sen: UsState['sen'], gov: 'ALP' | 'LIB', govNext: number, close: number, primary: [number, number], extra: Partial<UsState> = {}): UsState =>
  ({ code, name, ev, dem24, sen, gov, govNext, govTerm: 4, close, primary, ...extra });
const D = 'ALP' as const, R = 'LIB' as const, I = 'IND' as const;
export const US_STATES: UsState[] = [
  S('AL', 'Alabama', 9, 34.6, { 2: R, 3: R }, R, 2026, 1200, [4, 19], { govLimited: true, runoff: true }),
  S('AK', 'Alaska', 3, 42.8, { 2: R, 3: R }, R, 2026, 1500, [7, 18], { govLimited: true, topTwo: true }),
  S('AZ', 'Arizona', 11, 47.2, { 1: D, 3: D }, D, 2026, 1260, [6, 21]),
  S('AR', 'Arkansas', 6, 34.5, { 2: R, 3: R }, R, 2026, 1230, [2, 3], { runoff: true }),
  S('CA', 'California', 54, 60.2, { 1: D, 3: D }, D, 2026, 1380, [5, 2], { govLimited: true, topTwo: true }),
  S('CO', 'Colorado', 10, 55.6, { 2: D, 3: D }, D, 2026, 1260, [5, 30], { govLimited: true }),
  S('CT', 'Connecticut', 7, 57.3, { 1: D, 3: D }, D, 2026, 1200, [7, 11]),
  S('DE', 'Delaware', 3, 57.4, { 1: D, 2: D }, D, 2028, 1200, [8, 15]),
  S('FL', 'Florida', 30, 43.4, { 1: R, 3: R }, R, 2026, 1200, [7, 18], { govLimited: true }),
  S('GA', 'Georgia', 16, 48.9, { 2: D, 3: D }, R, 2026, 1140, [4, 19], { govLimited: true, runoff: true }),
  S('HI', 'Hawaii', 4, 61.6, { 1: D, 3: D }, D, 2026, 1440, [7, 8]),
  S('ID', 'Idaho', 4, 31.4, { 2: R, 3: R }, R, 2026, 1380, [4, 19]),
  S('IL', 'Illinois', 19, 55.5, { 2: D, 3: D }, D, 2026, 1200, [2, 17]),
  S('IN', 'Indiana', 11, 40.4, { 1: R, 3: R }, R, 2028, 1140, [4, 5]),
  S('IA', 'Iowa', 6, 43.3, { 2: R, 3: R }, R, 2026, 1320, [5, 2]),
  S('KS', 'Kansas', 6, 41.8, { 2: R, 3: R }, D, 2026, 1260, [7, 4], { govLimited: true }),
  S('KY', 'Kentucky', 8, 34.4, { 2: R, 3: R }, D, 2027, 1140, [4, 19], { govLimited: true }),
  S('LA', 'Louisiana', 8, 38.8, { 2: R, 3: R }, R, 2027, 1260, [3, 18], { runoff: true }),
  S('ME', 'Maine', 4, 53.5, { 1: I, 2: R }, D, 2026, 1200, [5, 9], { govLimited: true }),
  S('MD', 'Maryland', 10, 64.2, { 1: D, 3: D }, D, 2026, 1200, [5, 23]),
  S('MA', 'Massachusetts', 11, 62.6, { 1: D, 2: D }, D, 2026, 1200, [8, 1]),
  S('MI', 'Michigan', 15, 49.3, { 1: D, 2: D }, D, 2026, 1260, [7, 4], { govLimited: true }),
  S('MN', 'Minnesota', 10, 52.1, { 1: D, 2: D }, D, 2026, 1260, [7, 11]),
  S('MS', 'Mississippi', 6, 38.5, { 1: R, 2: R }, R, 2027, 1200, [2, 10], { runoff: true }),
  S('MO', 'Missouri', 10, 40.8, { 1: R, 3: R }, R, 2028, 1200, [7, 4]),
  S('MT', 'Montana', 4, 39.6, { 1: R, 2: R }, R, 2028, 1320, [5, 2]),
  S('NE', 'Nebraska', 5, 39.3, { 1: R, 2: R }, R, 2026, 1260, [4, 12]),
  S('NV', 'Nevada', 6, 48.4, { 1: D, 3: D }, R, 2026, 1320, [5, 9]),
  S('NH', 'New Hampshire', 4, 51.4, { 2: D, 3: D }, R, 2026, 1200, [8, 8], { govTerm: 2 }),
  S('NJ', 'New Jersey', 14, 52.9, { 1: D, 2: D }, D, 2025, 1200, [5, 2], { govLimited: true }),
  S('NM', 'New Mexico', 5, 53.0, { 1: D, 2: D }, D, 2026, 1260, [5, 2], { govLimited: true }),
  S('NY', 'New York', 28, 56.3, { 1: D, 3: D }, D, 2026, 1260, [5, 23]),
  S('NC', 'North Carolina', 16, 48.4, { 2: R, 3: R }, D, 2028, 1170, [2, 3]),
  S('ND', 'North Dakota', 3, 31.5, { 1: R, 3: R }, R, 2028, 1260, [5, 9]),
  S('OH', 'Ohio', 17, 44.3, { 1: R, 3: R }, R, 2026, 1170, [4, 5], { govLimited: true }),
  S('OK', 'Oklahoma', 7, 32.6, { 2: R, 3: R }, R, 2026, 1200, [5, 16], { govLimited: true, runoff: true }),
  S('OR', 'Oregon', 8, 57.2, { 2: D, 3: D }, D, 2026, 1380, [4, 19]),
  S('PA', 'Pennsylvania', 19, 49.1, { 1: R, 3: D }, D, 2026, 1200, [4, 19]),
  S('RI', 'Rhode Island', 4, 56.9, { 1: D, 2: D }, D, 2026, 1200, [8, 8]),
  S('SC', 'South Carolina', 9, 40.9, { 2: R, 3: R }, R, 2026, 1140, [5, 9], { govLimited: true, runoff: true }),
  S('SD', 'South Dakota', 3, 35.0, { 2: R, 3: R }, R, 2026, 1260, [5, 2]),
  S('TN', 'Tennessee', 11, 34.9, { 1: R, 2: R }, R, 2026, 1200, [7, 6], { govLimited: true }),
  S('TX', 'Texas', 40, 42.8, { 1: R, 2: R }, R, 2026, 1260, [2, 3], { runoff: true }),
  S('UT', 'Utah', 6, 38.4, { 1: R, 3: R }, R, 2028, 1320, [5, 23]),
  S('VT', 'Vermont', 3, 65.1, { 1: I, 3: D }, R, 2026, 1140, [7, 11], { govTerm: 2 }),
  S('VA', 'Virginia', 13, 53.0, { 1: D, 2: D }, R, 2025, 1140, [5, 16], { govLimited: true }),
  S('WA', 'Washington', 12, 59.6, { 1: D, 3: D }, D, 2028, 1380, [7, 4], { topTwo: true }),
  S('WV', 'West Virginia', 4, 28.9, { 1: R, 2: R }, R, 2028, 1170, [4, 12]),
  S('WI', 'Wisconsin', 10, 49.5, { 1: D, 3: R }, D, 2026, 1260, [7, 11]),
  S('WY', 'Wyoming', 3, 27.0, { 1: R, 2: R }, R, 2026, 1260, [7, 18], { govLimited: true }),
];
/** The District of Columbia: three electors, no voting member of Congress, no governor. */
export const DC = { code: 'DC', name: 'District of Columbia', ev: 3, dem24: 92.9, close: 1200 };
export const US_STATE: Record<string, UsState> = Object.fromEntries(US_STATES.map((s) => [s.code, s]));
export const US_STATE_NAMES: Record<string, string> = { ...Object.fromEntries(US_STATES.map((s) => [s.code, s.name])), DC: DC.name };
/** The 2024 national result: Trump 49.8%, Harris 48.3% (two-party: Democratic 49.2%). */
export const US_DEM_2024 = 49.2;
/** The 2024 House popular vote (two-party: Democratic 48.7%). */
export const US_HOUSE_DEM_2024 = 48.7;
/** The 2024 House vote by party, nationwide (%). */
export const US_PRIMARY_2024 = { ALP: 47.2, COAL: 49.8, GRN: 0.6, ONP: 0, IND: 0.8, OTH: 0.6, LBT: 1.0 };

/** Each state's time zone on election night (for the clock in the corner of a state's results). */
export const ZONE: Record<string, string> = {
  AL: 'CT', AK: 'AKT', AZ: 'MT', AR: 'CT', CA: 'PT', CO: 'MT', HI: 'HT', ID: 'MT', IL: 'CT', IA: 'CT', KS: 'CT', LA: 'CT', MN: 'CT', MS: 'CT', MO: 'CT', MT: 'MT', NE: 'CT', NV: 'PT', NM: 'MT',
  ND: 'CT', OK: 'CT', OR: 'PT', SD: 'CT', TN: 'CT', TX: 'CT', UT: 'MT', WA: 'PT', WI: 'CT', WY: 'MT',
};

export { usElectionDay } from '../engine/jur';
/** A state's primary in a given year: the 2026 calendar, moved to the same weekday each year. */
export function usPrimaryDay(code: string, year: number) {
  const st = US_STATE[code];
  if (!st) return `${year}-06-02`;
  const [m, day] = st.primary;
  const ref = new Date(Date.UTC(2026, m, day));
  const nth = Math.ceil(day / 7);
  const d = new Date(Date.UTC(year, m, 1));
  while (d.getUTCDay() !== ref.getUTCDay()) d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCDate(d.getUTCDate() + 7 * (nth - 1));
  if (d.getUTCMonth() !== m) d.setUTCDate(d.getUTCDate() - 7);
  return d.toISOString().slice(0, 10);
}
/** Which Senate class is elected in a year (class 2 in 2026, 3 in 2028, 1 in 2030). */
export const senateClassIn = (year: number): 1 | 2 | 3 => ([2, 3, 1] as const)[(((year - 2026) / 2) % 3 + 3) % 3];
/** The year a governor's seat next comes up after a given year. */
export function govNextAfter(code: string, year: number) {
  const st = US_STATE[code];
  if (!st) return 9999;
  let y = st.govNext;
  while (y <= year) y += st.govTerm;
  return y;
}
/** Senate special elections in 2026: the seats J. D. Vance (Ohio) and Marco Rubio (Florida) left. */
export const SENATE_SPECIALS: Record<number, string[]> = { 2026: ['OH', 'FL'] };

// ---------------------------------------------------------------- what really happened in 2025–2026
/** Governors elected in November 2025: Virginia (a Democratic gain) and New Jersey (held). */
export const GOV_2025: Record<string, 'ALP' | 'LIB'> = { VA: 'ALP', NJ: 'ALP' };
/** The 2026 Senate result: Democrats gained North Carolina, Ohio, Texas, South Carolina, Kansas,
 *  Iowa, Maine, Alaska and Mississippi for a majority of 56 to 44 (with the two independents). */
export const SENATE_2026_FLIPS = ['NC', 'OH', 'TX', 'SC', 'KS', 'IA', 'ME', 'AK', 'MS'];
/** The 2026 House result: Democrats 260, Republicans 175 (each district's winner is in the seat
 *  table as win2026). */
export const HOUSE_2026 = { ALP: 260, LIB: 175 };

// ---------------------------------------------------------------- policy book, budget and laws
const US_SPEC: Spec = {
  key: 'us', regional: 'Rural America',
  words: [
    [/Build the Western Harbour Tunnel and M6 stage 2 sooner/g, 'Fund the Hudson River tunnel and the I-95 corridor sooner'],
    [/Commit to Metro extensions to Macarthur and Tallawong–St Marys/g, 'Commit federal transit grants for new subway and light-rail lines'],
    [/Western Sydney Airport line/g, 'airport rail link'],
    [/Sydney Metro/g, 'the Gateway rail project'],
    [/Metro West/g, 'high-speed rail'],
    [/Homes NSW/g, 'HUD'],
    [/TAFE NSW/g, 'community colleges'],
    [/Service NSW/g, 'the General Services Administration'],
    [/icare scheme reforms for psychological injury passed in 2025/g, 'Workers’ compensation is set by each state'],
    [/NSW Health/g, 'the Department of Health and Human Services'],
    [/NSW Police/g, 'the FBI and federal law enforcement'],
    [/Transport for NSW/g, 'the Department of Transportation'],
    [/Newcastle/g, 'Pittsburgh'],
    [/Wollongong/g, 'Gary'],
    [/Illawarra/g, 'the Rust Belt'],
    [/Central Coast/g, 'the Sun Belt'],
    [/Hunter/g, 'Appalachia'],
    [/Eraring/g, 'the last coal plants'],
    [/Great Koala National Park/g, 'new national monuments'],
    [/Net Zero Future Act/g, 'Inflation Reduction Act'],
    [/Regional NSW/g, 'Rural America'],
    [/Labor Left/g, 'Progressive Democrats'],
    [/Moderate Liberals/g, 'Moderate Republicans'],
    [/\bNationals\b/g, 'the Farm Bureau'],
    [/Regional Australians/g, 'Rural Americans'],
    [/One Nation/g, 'the populist right'],
    [/\bNRMA\b/g, 'AAA'],
    [/Fee-free TAFE in priority courses with the Commonwealth/g, 'Tuition-free community college in priority courses'],
    [/Rebuild TAFE: 70% of skills funding to TAFE/g, 'Rebuild community colleges: 70% of workforce funding to public colleges'],
    [/TAFE And Skills/g, 'Community Colleges And Workforce'],
    [/TAFE funding/g, 'Community college funding'],
    [/\bTAFE\b/g, 'community college'],
    [/Being negotiated with the Commonwealth/g, 'Being negotiated with the states'],
    [/with the Commonwealth/g, 'with the states'],
    [/outside the NDIS/g, 'outside Medicaid'],
    [/\bNDIS\b/g, 'Medicaid disability services'],
    [/among the best paid in Australia/g, 'among the best paid in the country'],
    [/(?<![-\w])Australians?\b/g, 'Americans'],
    [/Aboriginal and Torres Strait Islander/g, 'Native American'],
    [/Aboriginal/g, 'Native American'],
    [/Closing the Gap/g, 'tribal equity targets'],
    [/the Premier/g, 'the President'],
    [/Premier/g, 'President'],
    [/Legislative Assembly/g, 'House of Representatives'],
    [/stamp duty/g, 'capital gains tax'],
    [/payroll tax/g, 'corporate tax'],
    [/pokies/g, 'slot machines'],
    [/poker machines/g, 'slot machines'],
    ...common('Washington', 'the United States', 'US'),
  ],
  now: {
    'Opal fares with a $50 weekly cap': 'Transit fares are set by local transit agencies',
    'Metro West and the Western Sydney Airport line under construction': 'The Gateway Hudson tunnel under construction',
    'Metro West and Western Sydney Airport line under construction': 'The Gateway Hudson tunnel under construction',
    '50% below 2005 by 2030, 70% by 2035, net zero by 2050': 'Withdrawn from the Paris Agreement (January 2025)',
    'Eraring kept open to 2027, possibly 2029': 'Coal plants ordered to stay open in 2025',
    '128 councils': 'About 90,000 local governments',
    'Banned since May 2025: landlords need a reason': 'Eviction law is set by each state',
    'Treaty commissioners consulting communities': '574 federally recognized tribal nations',
    'Funded through the Parliament since 2023': 'Inspectors general in every department',
    'Housing Delivery Authority fast-tracks large projects': 'Permitting reform stalled in Congress',
  },
  taxHelp: {
    'gamblingTax.rate': 'Federal excise tax on wagering: 0.25% of bets',
    'motorTax.rego': 'Federal fuel taxes: 18.4 cents a gallon on gasoline since 1993',
  },
  taxScale: { payrollTax: 0, transferDuty: 0, landTax: 0, gamblingTax: 0.08, royalties: 0, motorTax: 3.0 },
  payroll: 0, land: 0, pokies: 0.03,
};
const US_X = build(US_SPEC);
const CAT: Record<string, string> = { 'Aboriginal Affairs': 'Tribal Affairs', 'Gaming and Racing': 'Gambling and Racing' };
const recat = (c: string) => CAT[c] ?? c;

export const US_PACK = {
  ...US_X,
  // the federal policy book: American programs in American dollars (data/usCatalogue.ts)
  categories: US_CATEGORIES,
  catalogue: US_CATALOGUE,
  templates: US_TEMPLATES,
  agendaTitle: US_AGENDA_TITLE,
  fundingTax: [
    { id: 'tax.top', label: 'Top income tax rate (37%)', min: 0, max: 6, step: 1, default: 0, unit: 'pts', left: 2, right: 0, help: 'About $45bn a year per point', perUnit: { a: 45, g: -0.01, j: -0.4, e: -0.25, grp: { biz: -0.4, wk: -0.2 }, ln: 'tax:income' } },
    { id: 'tax.company', label: 'Corporate tax (21%)', min: 0, max: 7, step: 1, default: 0, unit: 'pts', left: 2, right: 0, help: 'About $25bn a year per point', perUnit: { a: 25, g: -0.03, j: -1, e: -0.15, grp: { biz: -1.2 }, ln: 'tax:company' } },
    { id: 'tax.tariff', label: 'Tariffs on imports', min: 0, max: 10, step: 1, default: 0, unit: 'pts', left: 0, right: 1, help: 'About $30bn a year per point of the average tariff', perUnit: { a: 30, g: -0.06, j: -0.6, i: 0.35, e: -0.1, grp: { low: -0.6, fam: -0.4, biz: -0.5 }, ln: 'tax:tariff' } },
  ],
  taxAreas: US_X.taxAreas.filter((a) => a.id === 'gamblingTax' || a.id === 'motorTax'),
  taxIds: ['gamblingTax', 'motorTax'],
  primary: US_PRIMARY_2024, tpp: US_HOUSE_DEM_2024,
  // the Senate on 3 January 2025, by state
  lc: Object.fromEntries(US_STATES.map((st) => [st.code, Object.values(st.sen).reduce((a: Record<string, number>, p) => ({ ...a, [p as string]: (a[p as string] ?? 0) + 1 }), {})])),
  government: 'coalition' as const, govType: 'majority' as const, regionalName: 'Rural America', leaderSince: '2025-01-20',
  branch: {},
  salience: { economy: 10, immigration: 8, health: 7, crime: 6, housing: 6, welfare: 5, defence: 5, climate: 4, education: 4, transport: 2 },
  ministry: ['Treasury', 'State', 'Defense', 'Attorney-General', 'Interior', 'Agriculture', 'Commerce', 'Labor', 'Health', 'Housing', 'Transport', 'Energy', 'Education', 'Veterans Affairs', 'Homeland Security', 'Environment', 'Budget', 'Trade', 'Small Business', 'Ambassador to the UN'],
  departments: [
    { id: 'treasury', name: 'Department of the Treasury', role: 'Treasury', areas: ['gamblingTax', 'motorTax'], cats: ['Tax'], base: 70 },
    { id: 'eop', name: 'Executive Office of the President', role: 'Prime Minister', areas: [], cats: ['Democracy and Integrity'], base: 62 },
    { id: 'hhs', name: 'Department of Health and Human Services', role: 'Health', areas: [], cats: ['Health'], base: 46 },
    { id: 'ed', name: 'Department of Education', role: 'Education', areas: [], cats: ['Education and Skills'], base: 52 },
    { id: 'dot', name: 'Department of Transportation', role: 'Transport', areas: [], cats: ['Transport and Roads'], base: 58 },
    { id: 'doj', name: 'Department of Justice', role: 'Attorney-General', areas: [], cats: ['Police and Justice', 'Guns and Social Issues'], base: 54 },
    { id: 'dhs', name: 'Department of Homeland Security', role: 'Homeland Security', areas: [], cats: ['Immigration'], base: 50 },
    { id: 'dod', name: 'Department of Defense and Veterans Affairs', role: 'Defense', areas: [], cats: ['Defense and Veterans'], base: 58 },
    { id: 'hud', name: 'Department of Housing and Urban Development', role: 'Housing', areas: [], cats: ['Housing and Planning'], base: 49 },
    { id: 'ssa', name: 'Social Security Administration', role: 'Labor', areas: [], cats: ['Families and Communities'], base: 64 },
    { id: 'commerce', name: 'Department of Commerce', role: 'Commerce', areas: [], cats: ['Workplace and Public Sector'], base: 57 },
    { id: 'epa', name: 'Environmental Protection Agency', role: 'Environment', areas: [], cats: ['Energy and Environment'], base: 55 },
    { id: 'usda', name: 'Department of Agriculture', role: 'Agriculture', areas: [], cats: ['Rural America'], base: 60 },
  ],
  portfolios: [
    { id: 'health', name: 'Health', base: 1950, info: 'Medicare ($1.0 trillion), the federal share of Medicaid ($620bn), the ACA subsidies, the NIH and the CDC.' },
    { id: 'education', name: 'Education', base: 85, info: 'Title I grants to schools, special education, Pell Grants and the student loan program.' },
    { id: 'social', name: 'Social Security and income security', base: 2200, info: 'Social Security ($1.5 trillion), SNAP food assistance, the refundable tax credits, SSI and unemployment insurance.' },
    { id: 'justice', name: 'Law enforcement and homeland security', base: 140, info: 'The FBI, the DEA, federal prisons, the courts, Immigration and Customs Enforcement and Customs and Border Protection.' },
    { id: 'transport', name: 'Transportation', base: 135, info: 'The Highway Trust Fund, transit grants, Amtrak and the FAA.' },
    { id: 'housing', name: 'Housing', base: 75, info: 'Section 8 housing vouchers, public housing, homelessness grants and the FHA.' },
    { id: 'environment', name: 'Environment and energy', base: 60, info: 'The EPA, the Department of Energy’s programs and the national parks.' },
    { id: 'regional', name: 'Agriculture and rural development', base: 55, info: 'Farm subsidies, crop insurance and rural development grants.' },
    { id: 'interest', name: 'Net interest', base: 1000, info: 'Interest on the federal debt held by the public.' },
    { id: 'other', name: 'Defense, veterans and the rest of government', base: 1350, info: 'The Pentagon ($900bn), veterans’ benefits and health care, foreign aid and the rest of the federal government.' },
  ],
  revenue: [
    { id: 'income', name: 'Individual income taxes', base: 2450, info: 'Rates from 10% to 37%, made permanent in 2025.' },
    { id: 'payroll', name: 'Payroll taxes', base: 1750, info: 'Social Security (12.4% up to the wage cap) and Medicare (2.9%) taxes on wages.' },
    { id: 'company', name: 'Corporate income taxes', base: 450, info: '21% of corporate profits.' },
    { id: 'customs', name: 'Customs duties', base: 195, info: 'Tariffs on imports, sharply higher since 2025.' },
    { id: 'excise', name: 'Excise taxes', base: 100, info: 'Taxes on gasoline and diesel, alcohol, tobacco and air travel.' },
    { id: 'gambling', name: 'Wagering excise', base: 0.4, info: 'The federal excise tax on wagering.' },
    { id: 'motor', name: 'Highway taxes', base: 42, info: 'Fuel taxes paid into the Highway Trust Fund.' },
    { id: 'otherRev', name: 'Estate taxes, Federal Reserve earnings and other revenue', base: 80, info: 'Estate and gift taxes, fees and other receipts.' },
  ],
  gsp: 29000, debtPct: 99, holders: {} as Record<string, string>,
  startingLaws: [
    L('socialSecurity', 'Social Security Act', 'Families and Communities', 1935, 'Democrats', 'Old-age pensions, disability insurance and survivors’ benefits, paid for by payroll taxes; Medicare and Medicaid were added in 1965.', -1500, ['ret.inc'], 85, -0.3, 0),
    L('aca', 'Affordable Care Act', 'Health', 2010, 'Democrats', 'Obamacare: insurance marketplaces with subsidies, the Medicaid expansion and protection for pre-existing conditions.', -150, ['h.sat'], 60, -0.4, -0.1),
    L('medicare', 'Medicare (Social Security Amendments)', 'Health', 1965, 'Democrats', 'Health insurance for everyone from 65, with prescription drugs (Part D) since 2006.', -1000, ['h.edOnTime', 'h.elective'], 82, -0.3, 0),
    L('obbba', 'One Big Beautiful Bill Act', 'Tax', 2025, 'Republicans', 'Made the 2017 tax cuts permanent, cut Medicaid and SNAP, and funded border enforcement.', -350, ['biz.score'], 41, 0.6, 0.4),
    L('ira', 'Inflation Reduction Act', 'Energy and Environment', 2022, 'Democrats', 'Clean-energy tax credits and Medicare drug price negotiation; many credits were ended in 2025.', -40, ['env.emit'], 52, -0.4, -0.2),
    L('iija', 'Infrastructure Investment and Jobs Act', 'Transport and Roads', 2021, 'Bipartisan', '$1.2 trillion for roads, bridges, rail, broadband and water.', -135, ['inf.congestion', 'inf.score'], 68, -0.1, 0),
    L('cleanAir', 'Clean Air Act', 'Energy and Environment', 1970, 'Bipartisan', 'National air quality standards, enforced by the EPA.', -10, ['env.emit'], 74, -0.1, 0),
    L('vra', 'Voting Rights Act', 'Democracy and Integrity', 1965, 'Bipartisan', 'Bans racial discrimination in voting; the Supreme Court struck down federal preclearance in 2013.', -0.1, ['el.turnout'], 77, 0, -0.3),
    L('fecaUs', 'Federal Election Campaign Act', 'Democracy and Integrity', 1971, 'Bipartisan', 'Contribution limits and disclosure; super PACs may raise without limit since 2010.', -0.1, ['dem.trustParl'], 55, 0, 0),
    L('ina', 'Immigration and Nationality Act', 'Immigration', 1965, 'Democrats', 'The immigration system: family and employment visas, refugees and deportation.', -25, ['cr.rate'], 50, 0, 0.2),
    L('crimeBill', 'First Step Act', 'Police and Justice', 2018, 'Bipartisan', 'Eased federal sentences and expanded prison rehabilitation programs.', -1, ['cr.rate'], 70, 0, -0.1),
    L('vawa', 'Violence Against Women Act', 'Police and Justice', 1994, 'Bipartisan', 'Grants and protections against domestic and sexual violence.', -1, ['cr.fdv'], 84, 0, 0),
    L('hea', 'Higher Education Act', 'Education and Skills', 1965, 'Democrats', 'Pell Grants and federal student loans.', -85, ['ed.score', 'ed.y12'], 66, -0.2, 0),
    L('fairHousing', 'Fair Housing Act', 'Housing and Planning', 1968, 'Democrats', 'Bans discrimination in renting and selling homes; HUD enforces it.', -2, ['rent.afford'], 80, 0, -0.2),
    L('farmBill', 'Farm Bill (Agriculture Improvement Act)', 'Rural America', 2018, 'Bipartisan', 'Crop insurance, farm subsidies and SNAP, renewed every five years.', -55, ['home.own'], 62, 0.1, 0.1),
    L('flsa', 'Fair Labor Standards Act', 'Workplace and Public Sector', 1938, 'Democrats', 'The federal minimum wage ($7.25 an hour since 2009) and overtime.', 0, ['biz.score'], 72, -0.2, 0),
  ] as StartingLaw[],
  inPlay: ['ALP', 'LIB', 'GRN', 'LBT', 'IND'],
  economy: { unemployment: 4.1, inflation: 2.9, cashRate: 4.38, growth: 2.3, wages: 3.9, budget: -6.2 },
  turnout: 64.1,
};
