// Which parliament the game is set in. Kept free of imports so any module can read it;
// engine/jurisdiction.ts swaps the data (seats, map, parties, policies) to match.
export type JurId = 'federal' | 'nsw' | 'vic' | 'qld' | 'wa' | 'sa' | 'tas' | 'act' | 'nt' | 'nz' | 'us' | 'usst' | 'ca' | 'caprov' | 'no' | 'se' | 'dk' | 'fi' | 'kh';
/** Every parliament of the Australia scenario, federal first. */
export const JUR_IDS: JurId[] = ['federal', 'nsw', 'vic', 'qld', 'wa', 'sa', 'tas', 'act', 'nt'];
/** The scenarios: a country, and the parliaments played in it. */
/** One scenario per nation (the picker lists them alphabetically). */
export type Scenario = 'au' | 'nz' | 'us' | 'ca' | 'no' | 'se' | 'dk' | 'fi' | 'kh';
/** The nations that are one parliament each (list PR in multi-member constituencies). */
export const LIST_NATIONS = ['no', 'se', 'dk', 'fi', 'kh'] as const;
export const isListNation = (j: string | undefined): j is (typeof LIST_NATIONS)[number] => !!j && (LIST_NATIONS as readonly string[]).includes(j);
export const scenarioOf = (j: JurId | undefined): Scenario => (j === 'nz' ? 'nz' : j === 'us' || j === 'usst' ? 'us' : j === 'ca' || j === 'caprov' ? 'ca' : isListNation(j) ? j : 'au');
/** The state and territory parliaments. */
export type StateJur = Exclude<JurId, 'federal'>;

export interface Jurisdiction {
  id: JurId;
  /** a state parliament (NSW or Victoria) */
  state: boolean;
  /** New South Wales specifically (optional preferential voting, a periodic Council) */
  nsw: boolean;
  vic: boolean;
  qld: boolean;
  /** one house only (Queensland abolished its Legislative Council in 1922) */
  unicameral: boolean;
  /** members per electorate under Hare-Clark (Tasmania 7, the ACT 5); 0 for single-member seats */
  hareClark: number;
  /** a self-governing territory (Chief Minister, Administrator, Legislative Assembly only) */
  territory: boolean;
  /** what the government leader's party office is called in the House ("Premier", "Chief Minister") */
  partyLeaderNote?: string;
  /** the state's code in the federal map ('NSW', 'VIC') */
  code: string;
  /** short display name ('NSW', 'Victoria', 'Federal') */
  short: string;
  /** where the parliament sits, as the press says it */
  street: string;
  commission: string;
  commissionShort: string;
  name: string;
  /** the lower house, the upper house and their members */
  house: string;
  upper: string;
  upperShort: string;
  upperTotal: number;
  upperVacancies: number;
  leader: string;
  governor: string;
  election: string;
  /** the election the game starts after */
  baseYear: number;
  baseElection: string;
  baseLabel: string;
  govSince: string;
  /** dates the two classes of the upper house took their seats */
  upperSince: [string, string];
  termYears: number;
  fixedTerm: boolean;
  /** upper house elected in regions (Victoria), each filling all its seats every election */
  upperRegions: boolean;
  /** voters may stop numbering boxes (NSW) */
  optionalPreferential: boolean;
  /** Budget week (month index, first and last day the draft is prepared) */
  budgetMonth: number;
  budgetDays: [number, number];
  /** size of the economy the budget is measured against, $bn, and the underlying balance (% of it) */
  gdp: number;
  budgetBase: number;
  /** mixed-member proportional (New Zealand): first past the post in the electorates, list seats
   *  topped up from the party vote */
  mmp?: boolean;
  /** first past the post in single-member seats (set when a parliament legislates for it) */
  fptp?: boolean;
  /** MMP: the House before any overhang (120 in New Zealand) */
  mmpSeats?: number;
  /** a national parliament outside Australia (its own scenario, with no Australian parliaments alongside) */
  nation?: boolean;
  /** the currency the Budget is counted in */
  currency?: string;
  /** a presidential system (the United States): the President is elected apart from Congress and
   *  governs whoever holds the House; Congress cannot be dissolved */
  presidential?: boolean;
  /** Canada: the House of Commons or a provincial legislature (Westminster, first past the post, many parties) */
  canada?: boolean;
  /** no two-party-preferred count, no swing to one side, and no polling-place results (America, Canada) */
  noTpp?: boolean;
  /** what a member of this house is called ("MP", "MPP", "MNA", "MHA", "MLA") */
  memberTitle?: string;
  /** party-list proportional representation in multi-member constituencies (Norway, Sweden, Denmark):
   *  the first divisor of the modified Sainte-Laguë count (1.4 in Norway, 1.2 in Sweden, 1 in Denmark),
   *  the national threshold for a party's share of the levelling seats, a local threshold that also
   *  qualifies a party in a constituency (Sweden's 12%), and whether the voters' personal votes reorder
   *  the lists (Denmark's open lists) or the parties' nominations decide who is elected */
  listPR?: { first: number; threshold: number; local?: number; open: boolean; system: string; levelling: number; /** D'Hondt (divisors 1, 2, 3 …) instead of Sainte-Laguë: Finland and Cambodia */ dhondt?: boolean; /** the share of a party's voters who also mark a candidate: all of them in Finland, about half in Denmark, a quarter in Sweden, none where lists are closed */ personal?: number };
  /** the Nordic countries: a coalition-and-bloc parliament with a national-language name for the house */
  nordic?: 'no' | 'se' | 'dk' | 'fi' | 'kh';
  /** a dominant-party state (Cambodia): parties can be barred from the ballot, and the opposition organises under pressure (engine/regime.ts) */
  oneParty?: boolean;
  /** a directly elected head of state (Finland's President: two rounds, every six years; engine/president.ts) */
  electedPresident?: boolean;
}

const FEDERAL: Jurisdiction = {
  id: 'federal', state: false, nsw: false, vic: false, qld: false, unicameral: false, hareClark: 0, territory: false, code: 'AUS', short: 'Federal', street: 'Canberra', commission: 'Australian Electoral Commission', commissionShort: 'AEC', upperRegions: false, optionalPreferential: false, name: 'Australia', house: 'House of Representatives', upper: 'Senate', upperShort: 'Senate', upperTotal: 76, upperVacancies: 40,
  leader: 'Prime Minister', governor: 'Governor-General', election: 'federal election', baseYear: 2025, baseElection: '2025-05-03', baseLabel: '2025 federal election',
  govSince: '2025-05-13', upperSince: ['2025-07-01', '2022-07-01'], termYears: 3, fixedTerm: false, budgetMonth: 4, budgetDays: [6, 12], gdp: 2650, budgetBase: -1,
};
const NSW: Jurisdiction = {
  id: 'nsw', state: true, nsw: true, vic: false, qld: false, unicameral: false, hareClark: 0, territory: false, code: 'NSW', short: 'NSW', street: 'Macquarie Street', commission: 'NSW Electoral Commission', commissionShort: 'NSWEC', upperRegions: false, optionalPreferential: true, name: 'New South Wales', house: 'Legislative Assembly', upper: 'Legislative Council', upperShort: 'Council', upperTotal: 42, upperVacancies: 21,
  leader: 'Premier', governor: 'Governor', election: 'state election', baseYear: 2023, baseElection: '2023-03-25', baseLabel: '2023 state election',
  govSince: '2023-03-28', upperSince: ['2023-03-25', '2019-03-23'], termYears: 4, fixedTerm: true, budgetMonth: 5, budgetDays: [13, 19], gdp: 790, budgetBase: -0.45,
};
const VIC: Jurisdiction = {
  id: 'vic', state: true, nsw: false, vic: true, qld: false, unicameral: false, hareClark: 0, territory: false, code: 'VIC', short: 'Victoria', street: 'Spring Street', commission: 'Victorian Electoral Commission', commissionShort: 'VEC', upperRegions: true, optionalPreferential: false,
  name: 'Victoria', house: 'Legislative Assembly', upper: 'Legislative Council', upperShort: 'Council', upperTotal: 40, upperVacancies: 40,
  leader: 'Premier', governor: 'Governor', election: 'state election', baseYear: 2022, baseElection: '2022-11-26', baseLabel: '2022 state election',
  govSince: '2022-12-05', upperSince: ['2022-11-26', '2022-11-26'], termYears: 4, fixedTerm: true, budgetMonth: 4, budgetDays: [13, 19], gdp: 620, budgetBase: -0.3,
};
const QLD: Jurisdiction = {
  id: 'qld', state: true, nsw: false, vic: false, qld: true, unicameral: true, hareClark: 0, territory: false, code: 'QLD', short: 'Queensland', street: 'George Street', commission: 'Electoral Commission of Queensland', commissionShort: 'ECQ', upperRegions: false, optionalPreferential: false,
  name: 'Queensland', house: 'Legislative Assembly', upper: 'Legislative Council', upperShort: 'Council', upperTotal: 0, upperVacancies: 0,
  leader: 'Premier', governor: 'Governor', election: 'state election', baseYear: 2024, baseElection: '2024-10-26', baseLabel: '2024 state election',
  govSince: '2024-10-28', upperSince: ['2024-10-26', '2024-10-26'], termYears: 4, fixedTerm: true, budgetMonth: 5, budgetDays: [17, 23], gdp: 560, budgetBase: -1.5,
};
const NEW = { nsw: false, vic: false, qld: false, upperRegions: false, optionalPreferential: false, fixedTerm: true, termYears: 4, state: true, election: 'state election', house: 'Legislative Assembly', upperShort: 'Council', street: '' };
/** Western Australia: 59 Assembly districts; a 37-member Council elected statewide since 2025. */
const WA: Jurisdiction = {
  ...NEW, id: 'wa', unicameral: false, hareClark: 0, territory: false, code: 'WA', short: 'WA', street: 'Harvest Terrace', commission: 'Western Australian Electoral Commission', commissionShort: 'WAEC',
  name: 'Western Australia', upper: 'Legislative Council', upperTotal: 37, upperVacancies: 37, leader: 'Premier', governor: 'Governor', baseYear: 2025, baseElection: '2025-03-08', baseLabel: '2025 state election',
  govSince: '2025-03-19', upperSince: ['2025-05-22', '2025-05-22'], budgetMonth: 4, budgetDays: [6, 12], gdp: 450, budgetBase: 0.6,
};
/** South Australia: the 47-member House of Assembly and a 22-member Council, half elected each time. */
const SA: Jurisdiction = {
  ...NEW, id: 'sa', unicameral: false, hareClark: 0, territory: false, code: 'SA', short: 'SA', street: 'North Terrace', commission: 'Electoral Commission of South Australia', commissionShort: 'ECSA',
  name: 'South Australia', house: 'House of Assembly', upper: 'Legislative Council', upperTotal: 22, upperVacancies: 11, leader: 'Premier', governor: 'Governor', baseYear: 2026, baseElection: '2026-03-21',
  baseLabel: '2026 state election', govSince: '2026-03-24', upperSince: ['2026-03-21', '2022-03-19'], budgetMonth: 5, budgetDays: [3, 9], gdp: 150, budgetBase: 0.1,
};
/** Tasmania: 35 members from five seven-member divisions (Hare-Clark). Terms are not fixed. */
const TAS: Jurisdiction = {
  ...NEW, id: 'tas', unicameral: true, hareClark: 7, territory: false, code: 'TAS', short: 'Tasmania', street: 'Salamanca Place', commission: 'Tasmanian Electoral Commission', commissionShort: 'TEC',
  name: 'Tasmania', house: 'House of Assembly', upper: 'Legislative Council', upperTotal: 0, upperVacancies: 0, leader: 'Premier', governor: 'Governor', baseYear: 2025, baseElection: '2025-07-19',
  baseLabel: '2025 state election', govSince: '2025-08-06', upperSince: ['2025-07-19', '2025-07-19'], budgetMonth: 8, budgetDays: [21, 27], gdp: 45, budgetBase: -2.5,
};
/** The ACT: 25 members from five five-member electorates (Hare-Clark), one house. */
const ACT: Jurisdiction = {
  ...NEW, id: 'act', unicameral: true, hareClark: 5, territory: true, code: 'ACT', short: 'ACT', street: 'London Circuit', commission: 'Elections ACT', commissionShort: 'Elections ACT',
  name: 'the Australian Capital Territory', upper: 'Legislative Council', upperTotal: 0, upperVacancies: 0, leader: 'Chief Minister', governor: 'Governor-General', election: 'territory election',
  baseYear: 2024, baseElection: '2024-10-19', baseLabel: '2024 territory election', govSince: '2024-11-06', upperSince: ['2024-10-19', '2024-10-19'], budgetMonth: 5, budgetDays: [17, 23], gdp: 55, budgetBase: -1.8,
};
/** The Northern Territory: 25 single-member divisions, one house. */
const NT: Jurisdiction = {
  ...NEW, id: 'nt', unicameral: true, hareClark: 0, territory: true, code: 'NT', short: 'NT', street: 'Mitchell Street', commission: 'Northern Territory Electoral Commission', commissionShort: 'NTEC',
  name: 'the Northern Territory', upper: 'Legislative Council', upperTotal: 0, upperVacancies: 0, leader: 'Chief Minister', governor: 'Administrator', election: 'territory election',
  baseYear: 2024, baseElection: '2024-08-24', baseLabel: '2024 territory election', govSince: '2024-08-28', upperSince: ['2024-08-24', '2024-08-24'], budgetMonth: 4, budgetDays: [13, 19], gdp: 32, budgetBase: -3,
};
/** New Zealand: the House of Representatives, 120 seats (plus any overhang) by MMP, three-year terms. */
const NZ: Jurisdiction = {
  id: 'nz', state: true, nsw: false, vic: false, qld: false, unicameral: true, hareClark: 0, territory: false, code: 'NZ', short: 'New Zealand', street: 'Wellington', commission: 'Electoral Commission', commissionShort: 'Electoral Commission',
  upperRegions: false, optionalPreferential: false, name: 'New Zealand', house: 'House of Representatives', upper: 'Legislative Council', upperShort: 'Council', upperTotal: 0, upperVacancies: 0,
  leader: 'Prime Minister', governor: 'Governor-General', election: 'general election', baseYear: 2023, baseElection: '2023-10-14', baseLabel: '2023 general election',
  govSince: '2023-11-27', upperSince: ['2023-10-14', '2023-10-14'], termYears: 3, fixedTerm: true, budgetMonth: 4, budgetDays: [19, 25], gdp: 430, budgetBase: -2.4, mmp: true, nation: true, currency: 'NZ$',
};
/** The United States: the House of Representatives (435 districts, first past the post, two-year
 *  terms), the Senate (100, a third elected every two years) and a President elected every four. */
const US: Jurisdiction = {
  id: 'us', state: true, nsw: false, vic: false, qld: false, unicameral: false, hareClark: 0, territory: false, code: 'US', short: 'United States', street: 'Capitol Hill', commission: 'Federal Election Commission', commissionShort: 'FEC',
  upperRegions: false, optionalPreferential: false, name: 'the United States', house: 'House of Representatives', upper: 'Senate', upperShort: 'Senate', upperTotal: 100, upperVacancies: 33,
  leader: 'President', governor: 'Chief Justice', election: 'general election', baseYear: 2024, baseElection: '2024-11-05', baseLabel: '2024 general election',
  govSince: '2025-01-20', upperSince: ['2025-01-03', '2023-01-03'], termYears: 2, fixedTerm: true, budgetMonth: 1, budgetDays: [2, 8], gdp: 29000, budgetBase: -6.2, fptp: true, nation: true, currency: 'US$', presidential: true, noTpp: true,
};
/** An American state: its House (or Assembly, or House of Delegates), its Senate and its Governor,
 *  elected apart from the legislature. Which state is set by setUsStateCode (data/usState.ts fills
 *  in the names, sizes and dates). */
const USST: Jurisdiction = {
  ...US, id: 'usst', code: 'PA', short: 'Pennsylvania', street: 'the State Capitol', commission: 'State Board of Elections', commissionShort: 'the Board of Elections', name: 'Pennsylvania',
  house: 'House of Representatives', upper: 'State Senate', upperShort: 'Senate', upperTotal: 50, upperVacancies: 25, leader: 'Governor', governor: 'Chief Justice', election: 'state election',
  baseLabel: '2024 state election', govSince: '2025-01-07', upperSince: ['2025-01-07', '2023-01-03'], budgetMonth: 1, budgetDays: [2, 8], gdp: 1000, budgetBase: -0.5,
};
/** Canada: the House of Commons, 343 ridings, first past the post; the appointed Senate is not played. */
const CA: Jurisdiction = {
  id: 'ca', state: true, nsw: false, vic: false, qld: false, unicameral: true, hareClark: 0, territory: false, code: 'CA', short: 'Canada', street: 'Parliament Hill', commission: 'Elections Canada', commissionShort: 'Elections Canada',
  upperRegions: false, optionalPreferential: false, name: 'Canada', house: 'House of Commons', upper: 'Senate', upperShort: 'Senate', upperTotal: 0, upperVacancies: 0,
  leader: 'Prime Minister', governor: 'Governor General', election: 'federal election', baseYear: 2025, baseElection: '2025-04-28', baseLabel: '2025 federal election',
  govSince: '2025-05-13', upperSince: ['2025-04-28', '2025-04-28'], termYears: 4, fixedTerm: true, budgetMonth: 10, budgetDays: [3, 9], gdp: 3100, budgetBase: -2.5, fptp: true, nation: true, currency: 'C$',
  canada: true, noTpp: true, memberTitle: 'MP',
};
/** A Canadian province's legislature: one house, first past the post, a Premier. Which province is set
 *  by setCaProvCode (data/canada.ts fills in the names, sizes and dates). */
const CAPROV: Jurisdiction = {
  ...CA, id: 'caprov', code: 'ON', short: 'Ontario', street: "Queen's Park", commission: 'Elections Ontario', commissionShort: 'Elections Ontario', name: 'Ontario',
  house: 'Legislative Assembly', leader: 'Premier', governor: 'Lieutenant Governor', election: 'provincial election', baseLabel: '2025 provincial election', baseElection: '2025-02-27',
  govSince: '2018-06-29', upperSince: ['2025-02-27', '2025-02-27'], budgetMonth: 2, budgetDays: [16, 22], gdp: 1190, budgetBase: -1.2, memberTitle: 'MPP',
};
/** Norway: the Storting, 169 representatives from 19 constituencies by list PR (modified Sainte-Laguë,
 *  first divisor 1.4), 19 levelling seats; fixed four-year terms and no dissolution. */
const NORDIC_BASE = { state: true, nsw: false, vic: false, qld: false, unicameral: true, territory: false, upperRegions: false, optionalPreferential: false, upper: 'Senate', upperShort: 'Senate', upperTotal: 0, upperVacancies: 0, leader: 'Prime Minister', election: 'general election', termYears: 4, nation: true, noTpp: true };
const NO: Jurisdiction = {
  ...NORDIC_BASE, id: 'no', hareClark: 9, code: 'NO', short: 'Norway', street: 'Løvebakken', commission: 'Norwegian Directorate of Elections', commissionShort: 'Valgdirektoratet', name: 'Norway', house: 'Storting',
  governor: 'King', baseYear: 2025, baseElection: '2025-09-08', baseLabel: '2025 parliamentary election', govSince: '2025-02-04', upperSince: ['2025-09-08', '2025-09-08'], fixedTerm: true, budgetMonth: 9, budgetDays: [6, 12], gdp: 5300, budgetBase: 9.5,
  currency: 'NOK ', memberTitle: 'MP', nordic: 'no', listPR: { personal: 0, first: 1.4, threshold: 4, open: false, system: 'Party-list proportional representation in 19 constituencies (the old counties)', levelling: 19 },
};
const SE: Jurisdiction = {
  ...NORDIC_BASE, id: 'se', hareClark: 12, code: 'SE', short: 'Sweden', street: 'Helgeandsholmen', commission: 'Swedish Election Authority', commissionShort: 'Valmyndigheten', name: 'Sweden', house: 'Riksdag',
  governor: 'Speaker', baseYear: 2026, baseElection: '2026-09-13', baseLabel: '2026 general election', govSince: '2026-11-30', upperSince: ['2026-09-28', '2026-09-28'], fixedTerm: true, budgetMonth: 8, budgetDays: [14, 20], gdp: 6700, budgetBase: -1.2,
  currency: 'SEK ', memberTitle: 'MP', nordic: 'se', listPR: { personal: 0.26, first: 1.2, threshold: 4, local: 12, open: false, system: 'Party-list proportional representation in 29 constituencies, with personal votes', levelling: 39 },
};
const DK: Jurisdiction = {
  ...NORDIC_BASE, id: 'dk', hareClark: 17, code: 'DK', short: 'Denmark', street: 'Christiansborg', commission: 'Ministry of the Interior (elections)', commissionShort: 'the Interior Ministry', name: 'Denmark', house: 'Folketing',
  governor: 'King', baseYear: 2026, baseElection: '2026-03-24', baseLabel: '2026 general election', govSince: '2026-06-03', upperSince: ['2026-03-24', '2026-03-24'], fixedTerm: false, budgetMonth: 7, budgetDays: [25, 31], gdp: 2900, budgetBase: 1.5,
  currency: 'DKK ', memberTitle: 'MP', nordic: 'dk', listPR: { personal: 0.52, first: 1, threshold: 2, open: true, system: 'Open-list proportional representation in ten multi-member constituencies, with Greenland and the Faroe Islands electing two members each', levelling: 40 },
};
/** Finland: the Eduskunta, 200 members from 13 electoral districts by open-list D'Hondt, no levelling
 *  seats and no threshold; a President elected directly every six years. */
const FI: Jurisdiction = {
  ...NORDIC_BASE, id: 'fi', hareClark: 15, code: 'FI', short: 'Finland', street: 'Arkadianmäki', commission: 'Ministry of Justice (elections)', commissionShort: 'the Ministry of Justice', name: 'Finland', house: 'Eduskunta',
  governor: 'President', baseYear: 2023, baseElection: '2023-04-02', baseLabel: '2023 parliamentary election', govSince: '2023-06-20', upperSince: ['2023-04-02', '2023-04-02'], fixedTerm: true, budgetMonth: 8, budgetDays: [14, 20], gdp: 280, budgetBase: -3.9,
  currency: '€', memberTitle: 'MP', nordic: 'fi', electedPresident: true, listPR: { personal: 1, first: 1, threshold: 0, open: true, dhondt: true, system: 'Open-list proportional representation in 13 electoral districts (Åland elects one member)', levelling: 0 },
};
/** Cambodia: the National Assembly, 125 members from 25 provinces by closed-list D'Hondt; a dominant-party
 *  state where the ruling party decides who may stand. */
const KH: Jurisdiction = {
  ...NORDIC_BASE, id: 'kh', hareClark: 5, code: 'KH', short: 'Cambodia', street: 'Phnom Penh', commission: 'National Election Committee', commissionShort: 'the NEC', name: 'Cambodia', house: 'National Assembly', termYears: 5,
  governor: 'King', baseYear: 2023, baseElection: '2023-07-23', baseLabel: '2023 general election', govSince: '2023-08-22', upperSince: ['2023-07-23', '2023-07-23'], fixedTerm: true, budgetMonth: 10, budgetDays: [18, 24], gdp: 50, budgetBase: -3.1,
  currency: '$', memberTitle: 'MP', nordic: 'kh', oneParty: true, listPR: { personal: 0, first: 1, threshold: 0, open: false, dhondt: true, system: 'Closed-list proportional representation in 25 provinces', levelling: 0 },
};
export const JURISDICTIONS: Record<JurId, Jurisdiction> = { federal: FEDERAL, nsw: NSW, vic: VIC, qld: QLD, wa: WA, sa: SA, tas: TAS, act: ACT, nt: NT, nz: NZ, us: US, usst: USST, ca: CA, caprov: CAPROV, no: NO, se: SE, dk: DK, fi: FI, kh: KH };
/** The Canadian province played in the Canada Province scenario (two-letter code). */
export let CA_PROV_CODE = 'ON';
export function setCaProvCode(code: string) {
  CA_PROV_CODE = code;
}
/** Fixed-date elections that fall on "the nth weekday of a month": the same rule in another year. */
export function sameRuleIn(date: string, year: number) {
  const d = new Date(date + 'T00:00:00Z');
  const wd = d.getUTCDay();
  const nth = Math.ceil(d.getUTCDate() / 7);
  const x = new Date(Date.UTC(year, d.getUTCMonth(), 1));
  while (x.getUTCDay() !== wd) x.setUTCDate(x.getUTCDate() + 1);
  x.setUTCDate(x.getUTCDate() + 7 * (nth - 1));
  if (x.getUTCMonth() !== d.getUTCMonth()) x.setUTCDate(x.getUTCDate() - 7);
  return x.toISOString().slice(0, 10);
}
/** Each province's next fixed election (filled by data/canada.ts when a province is configured). */
export const CA_NEXT: Record<string, string> = { ON: '2029-06-07' };
/** The American state played in the US State scenario (two-letter code). */
export let US_STATE_CODE = 'PA';
export function setUsStateCode(code: string) {
  US_STATE_CODE = code;
}
export const isJur = (x: unknown): x is JurId => typeof x === 'string' && x in JURISDICTIONS;
/** A parliament's place name without "the" ("Northern Territory"), for headings. */
export const placeName = (id: JurId) => JURISDICTIONS[id].name.replace(/^the /, '');

/** The current jurisdiction (mutated in place by applyJurisdiction). */
export const JUR: Jurisdiction = { ...FEDERAL };

export function setJur(id: JurId) {
  // start clean: a flag one jurisdiction sets (list PR, no two-party vote, a one-party state) must not
  // carry into the next game played in the same session
  for (const k of Object.keys(JUR)) delete (JUR as unknown as Record<string, unknown>)[k];
  Object.assign(JUR, JURISDICTIONS[id] ?? FEDERAL);
}

/** NSW optional preferential voting: the share of a candidate's ballots that stop at them. */
export function nswExhaust(party: string) {
  if (party === 'GRN') return 0.32;
  if (party === 'ALP' || party === 'LIB' || party === 'NAT') return 0.45;
  if (party === 'IND') return 0.42;
  if (party === 'ONP') return 0.5;
  return 0.55;
}

/** The fourth Saturday in March of a year: polling day for a NSW general election. */
export function nswPollingDay(year: number) {
  const d = new Date(Date.UTC(year, 2, 1));
  while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCDate(d.getUTCDate() + 21);
  return d.toISOString().slice(0, 10);
}

/** The last Saturday in November of a year: polling day for a Victorian general election. */
export function vicPollingDay(year: number) {
  const d = new Date(Date.UTC(year, 10, 30));
  while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** The last Saturday in October of a year: polling day for a Queensland general election. */
export function qldPollingDay(year: number) {
  const d = new Date(Date.UTC(year, 9, 31));
  while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Election Day in the United States: the Tuesday after the first Monday in November. */
export function usElectionDay(year: number) {
  const d = new Date(Date.UTC(year, 10, 1));
  while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** The nth Saturday of a month (n from 1), or the last when n is 0. */
function saturday(year: number, month: number, n: number) {
  if (n === 0) {
    const d = new Date(Date.UTC(year, month + 1, 0));
    while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  const d = new Date(Date.UTC(year, month, 1));
  while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCDate(d.getUTCDate() + 7 * (n - 1));
  return d.toISOString().slice(0, 10);
}

/** Polling day for a state's general election in a given cycle year. WA votes on the second
 *  Saturday in March, SA on the third Saturday in March, the ACT on the third Saturday in October
 *  and the NT on the fourth Saturday in August. Tasmania has no fixed date: four years on from
 *  the last election is when one falls due, and the game expects it in late July. */
export function statePollingDay(id: JurId, year: number) {
  switch (id) {
    case 'vic': return vicPollingDay(year);
    case 'qld': return qldPollingDay(year);
    case 'wa': return saturday(year, 2, 2);
    case 'sa': return saturday(year, 2, 3);
    case 'act': return saturday(year, 9, 3);
    case 'nt': return saturday(year, 7, 4);
    case 'tas': return saturday(year, 6, 4);
    case 'nz': return year === 2026 ? '2026-11-07' : saturday(year, 9, 0);
    case 'us': return usElectionDay(year);
    case 'usst': return usElectionDay(year);
    // Canada: the third Monday in October four years on (15 October 2029); a province by its own rule
    case 'ca': return sameRuleIn('2029-10-15', year);
    case 'caprov': return sameRuleIn(CA_NEXT[CA_PROV_CODE] ?? '2029-10-15', year);
    // Norway: the second Monday in September; Sweden: the second Sunday in September; Denmark: within four years
    case 'no': return sameRuleIn('2029-09-10', year);
    case 'se': return sameRuleIn('2030-09-08', year);
    case 'dk': return year === 2030 ? '2030-03-12' : sameRuleIn('2030-03-12', year);
    // Finland: the third Sunday in April (18 April 2027); Cambodia: the fourth Sunday in July (23 July 2028)
    case 'fi': return sameRuleIn('2027-04-18', year);
    case 'kh': return sameRuleIn('2028-07-23', year);
    default: return nswPollingDay(year);
  }
}
/** The first general election year after the game's base, per state. */
export const FIRST_STATE_ELECTION: Partial<Record<JurId, number>> = { no: 2029, se: 2030, dk: 2030, fi: 2027, kh: 2028, ca: 2029, caprov: 2029, us: 2026, nz: 2026, nsw: 2027, vic: 2026, qld: 2028, wa: 2029, sa: 2030, tas: 2029, act: 2028, nt: 2028 };

/** Each parliament's general election, by name. */
export const ELECTION_NAME: Record<JurId, string> = {
  federal: 'Federal Election', nsw: 'NSW State Election', vic: 'Victorian State Election', qld: 'Queensland State Election', wa: 'WA State Election', sa: 'SA State Election',
  tas: 'Tasmanian State Election', act: 'ACT Election', nt: 'NT Election', nz: 'New Zealand General Election', us: 'US General Election', usst: 'State Election', ca: 'Canadian Federal Election', caprov: 'Provincial Election', no: 'Norwegian Parliamentary Election', se: 'Swedish General Election', dk: 'Danish General Election', fi: 'Finnish Parliamentary Election', kh: 'Cambodian General Election',
};
/** The banner shown when a general election is called, in that parliament's colours. */
export function calledBanner(jur: JurId, snap = false, date?: string) {
  return { called: { jur, snap, date, text: `The ${ELECTION_NAME[jur]} Has Been Called` } };
}
/** The title of the "election called" message (kept in its own words by the localiser). */
export const calledTitle = (jur: JurId, snap = false) => `⁠${snap ? 'Snap Election: ' : ''}The ${ELECTION_NAME[jur]} Has Been Called`;

/** How a parliament's stories are labelled in another parliament's news and calendar. */
export const JUR_TAG: Record<JurId, string> = { federal: 'Federal', nsw: 'NSW', vic: 'Victoria', qld: 'Queensland', wa: 'WA', sa: 'SA', tas: 'Tasmania', act: 'ACT', nt: 'NT', nz: 'New Zealand', us: 'United States', usst: 'State', ca: 'Canada', caprov: 'Province', no: 'Norway', se: 'Sweden', dk: 'Denmark', fi: 'Finland', kh: 'Cambodia' };
/** The short code a breaking leadership story is filed under ("VIC: …"). */
export const NEWS_TAG: Record<JurId, string> = { federal: 'Federal', nsw: 'NSW', vic: 'VIC', qld: 'QLD', wa: 'WA', sa: 'SA', tas: 'TAS', act: 'ACT', nt: 'NT', nz: 'NZ', us: 'US', usst: 'STATE', ca: 'CANADA', caprov: 'PROV', no: 'NORWAY', se: 'SWEDEN', dk: 'DENMARK', fi: 'FINLAND', kh: 'CAMBODIA' };
/** A parliament as an adjective ("the Victorian campaign"). */
export const JUR_ADJ: Record<JurId, string> = { federal: 'Federal', nsw: 'NSW', vic: 'Victorian', qld: 'Queensland', wa: 'WA', sa: 'SA', tas: 'Tasmanian', act: 'ACT', nt: 'Territory', nz: 'New Zealand', us: 'American', usst: 'State', ca: 'Federal', caprov: 'Provincial', no: 'Norwegian', se: 'Swedish', dk: 'Danish', fi: 'Finnish', kh: 'Cambodian' };
/** The word for a party branch in that parliament ("Campaign For Victorian Labor"). */
export const STATE_WORD: Record<JurId, string> = { federal: 'Australian', nsw: 'NSW', vic: 'Victorian', qld: 'Queensland', wa: 'WA', sa: 'SA', tas: 'Tasmanian', act: 'ACT', nt: 'Territory', nz: 'New Zealand', us: 'American', usst: 'State', ca: 'Canadian', caprov: 'Provincial', no: 'Norwegian', se: 'Swedish', dk: 'Danish', fi: 'Finnish', kh: 'Cambodian' };
/** A parliament's general election in a phrase ("the Victoria state election", "the ACT election"). */
export const electionPhrase = (j: JurId) => (j === 'federal' || j === 'ca' ? 'federal election' : j === 'caprov' ? `${JURISDICTIONS.caprov.name} provincial election` : j === 'usst' ? `${JURISDICTIONS.usst.name} state election` : j === 'nz' || j === 'us' || j === 'se' || j === 'dk' || j === 'kh' ? 'general election' : j === 'no' || j === 'fi' ? 'parliamentary election' : JURISDICTIONS[j].territory ? `${JUR_ADJ[j] === 'Territory' ? 'Northern Territory' : JUR_ADJ[j]} election` : `${placeName(j)} state election`);
/** The head of government's title in a parliament. */
export const leaderTitle = (j: JurId) => JURISDICTIONS[j].leader;
/** What the general election elects, for calendars ("state election (House of Assembly and half the Legislative Council)"). */
export function electionScope(j: JurId) {
  if (j === 'federal') return 'election (House and half-Senate)';
  if (j === 'nz') return 'general election (House of Representatives, by MMP)';
  if (j === 'ca') return 'federal election (the House of Commons)';
  if (j === 'no') return 'parliamentary election (the Storting, by list PR)';
  if (j === 'se') return 'general election (the Riksdag, by list PR, with the regional and municipal elections)';
  if (j === 'dk') return 'general election (the Folketing, by list PR)';
  if (j === 'fi') return 'parliamentary election (the Eduskunta, by list PR)';
  if (j === 'kh') return 'general election (the National Assembly, by list PR)';
  if (j === 'caprov') return `provincial election (the ${JURISDICTIONS.caprov.house})`;
  if (j === 'us') return 'general election (the House, a third of the Senate, governors; the President every four years)';
  if (j === 'usst') return `state election (the ${JURISDICTIONS.usst.house}${JURISDICTIONS.usst.unicameral ? '' : ` and part of the ${JURISDICTIONS.usst.upper}`}; the Governor in some years)`;
  const J = JURISDICTIONS[j];
  const upper = J.unicameral ? '' : J.upperVacancies >= J.upperTotal ? ' and the whole Legislative Council' : ' and half the Legislative Council';
  return `${J.election} (${J.house}${upper})`;
}
/** The name for the Liberal–National side in a parliament ("the LNP" in Queensland, "the CLP" in the Territory). */
export const COAL_NAME: Record<JurId, string> = { federal: 'Coalition', nsw: 'Coalition', vic: 'Coalition', qld: 'LNP', wa: 'Liberal–National', sa: 'Liberals', tas: 'Liberals', act: 'Liberals', nt: 'CLP', nz: 'National', us: 'Republicans', usst: 'Republicans', ca: 'Conservatives', caprov: 'Conservatives', no: 'Progress', se: 'Moderates', dk: 'Venstre', fi: 'National Coalition', kh: 'CPP' };
/** The number of the current parliament at the base election (the 58th Parliament of NSW ...). */
export const PARLIAMENT_NO: Partial<Record<string, number>> = { nz: 54, nsw: 58, vic: 60, qld: 58, wa: 42, sa: 56, tas: 52, act: 11, nt: 15, 'wa-2021': 41, 'sa-2022': 55 };
/** Labor's two-party swing at the base election, where one was published. */
export const BASE_TPP_SWING: Partial<Record<string, number>> = { nsw: 6.3, vic: -2.3, qld: -7.0, wa: -12.5, sa: 1.1, nt: -10.5, 'wa-2021': 14.1, 'sa-2022': 6.6 };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** When a parliament's Budget is delivered, in words ("the second half of June"). */
export function budgetWhen(j: JurId) {
  const J = JURISDICTIONS[j];
  const d = J.budgetDays[0];
  return `${d <= 7 ? 'the first week of' : d <= 14 ? 'the second week of' : 'the second half of'} ${MONTHS[J.budgetMonth]}`;
}
/** The government's formal name, as the Budget papers carry it. */
export const GOV_NAME: Record<JurId, string> = {
  federal: 'Commonwealth of Australia', nsw: 'New South Wales Government', vic: 'Victorian Government', qld: 'Queensland Government', wa: 'Government of Western Australia',
  sa: 'Government of South Australia', tas: 'Tasmanian Government', act: 'ACT Government', nt: 'Northern Territory Government', nz: 'New Zealand Government', us: 'United States Government', usst: 'State Government', ca: 'Government of Canada', caprov: 'Provincial Government', no: 'Government of Norway', se: 'Government of Sweden', dk: 'Government of Denmark', fi: 'Government of Finland', kh: 'Royal Government of Cambodia',
};
/** Days before polling day the campaign formally starts (NSW 60; the writs elsewhere). */
export const CAMPAIGN_DAYS = (j: JurId) => (j === 'nsw' ? 60 : j === 'federal' ? 36 : j === 'nz' ? 42 : j === 'us' || j === 'usst' ? 63 : j === 'ca' ? 37 : j === 'caprov' ? 29 : j === 'dk' || j === 'kh' ? 21 : j === 'no' || j === 'se' || j === 'fi' ? 42 : 40);
/** The debt (% of the economy) voters in each state are used to before it starts to worry them. */
const DEBT_COMFORT: Partial<Record<JurId, number>> = { no: 30, se: 40, dk: 40, fi: 60, kh: 35, ca: 45, caprov: 30, us: 100, usst: 15, nz: 45, nsw: 20, vic: 24, qld: 12, wa: 9, sa: 20, tas: 17, act: 22, nt: 36 };
export const debtComfort = (j: JurId = JUR.id) => DEBT_COMFORT[j] ?? 20;
/** The time zone a state counts its votes in, on a date (daylight saving from October to early April). */
export function localZone(j: JurId, date: string) {
  const m = date.slice(5, 7);
  const summer = m <= '03' || m >= '10' || (m === '04' && date.slice(8, 10) <= '05');
  switch (j) {
    case 'nz': return summer ? 'NZDT' : 'NZST';
    case 'us':
    case 'usst': return date.slice(5, 7) >= '03' && date.slice(5, 10) < '11-02' ? 'EDT' : 'EST';
    case 'ca':
    case 'caprov': {
      const dst = date.slice(5, 7) >= '03' && date.slice(5, 10) < '11-02';
      const z = j === 'ca' ? 'E' : ({ BC: 'P', AB: 'M', SK: 'C', MB: 'C', NB: 'A', NS: 'A', PE: 'A', NL: 'N' } as Record<string, string>)[CA_PROV_CODE] ?? 'E';
      if (z === 'C' && CA_PROV_CODE === 'SK') return 'CST';
      return `${z}${dst ? 'D' : 'S'}T`;
    }
    case 'no':
    case 'se':
    case 'dk': return date.slice(5, 7) >= '04' && date.slice(5, 10) < '10-26' ? 'CEST' : 'CET';
    case 'fi': return date.slice(5, 7) >= '04' && date.slice(5, 10) < '10-26' ? 'EEST' : 'EET';
    case 'kh': return 'ICT';
    case 'qld': return 'AEST';
    case 'wa': return 'AWST';
    case 'nt': return 'ACST';
    case 'sa': return summer ? 'ACDT' : 'ACST';
    default: return summer ? 'AEDT' : 'AEST';
  }
}
/**
 * Election night keeps one clock that starts at 1080 (6pm, when Australia's polls close). Elsewhere the
 * polls close at another hour: the minutes to add so the clock reads local time. Canada's federal night
 * is in Eastern time and starts at 7pm, when Newfoundland closes; the provinces close at 8pm (Ontario
 * at 9pm); Norway at 9pm; Sweden, Denmark and Finland at 8pm; Cambodia at 3pm.
 */
export function nightOffset(j: JurId = JUR.id) {
  switch (j) {
    case 'ca': return 60;
    case 'caprov': return CA_PROV_CODE === 'ON' ? 180 : 120;
    case 'no': return 180;
    case 'se':
    case 'dk':
    case 'fi': return 120;
    case 'kh': return -180;
    default: return 0;
  }
}
/**
 * Canada's federal polls close in stages so most of the country reports together (on the night's clock,
 * where 1080 is 7pm Eastern): Newfoundland at 7pm ET, the Maritimes at 7:30, Québec to Alberta at 9:30,
 * British Columbia and Yukon at 10pm. Québec's count comes fastest, then Ontario's, then the Prairies'.
 */
export const CA_CLOSE: Record<string, number> = { NL: 1080, PE: 1110, NS: 1110, NB: 1110, QC: 1230, ON: 1236, MB: 1242, NU: 1244, SK: 1246, AB: 1250, NT: 1252, BC: 1260, YT: 1262 };
/** The short label for the Liberal–National side in a parliament's tallies. */
export const COAL_SHORT: Record<JurId, string> = { federal: 'L/NP', nsw: 'L/NP', vic: 'L/NP', qld: 'LNP', wa: 'L/NP', sa: 'LIB', tas: 'LIB', act: 'LIB', nt: 'CLP', nz: 'NAT', us: 'REP', usst: 'REP', ca: 'CPC', caprov: 'PC', no: 'FrP', se: 'M', dk: 'V', fi: 'KOK', kh: 'CPP' };
/** The party whose colours the Liberal–National side wears in a parliament (the LNP, the CLP, the Liberals). */
export const coalParty = (j: JurId = JUR.id) => (j === 'qld' ? 'LNP' : j === 'nt' ? 'CLP' : 'LIB');

/** What a parliament calls its seats, capitalised as a title: the Division of Bass, the Electoral
 *  District of Albert Park, the Electorate of Ginninderra or of Wellington Central. */
export function seatKind(id: JurId = JUR.id): { one: string; many: string } {
  if (id === 'federal' || id === 'tas') return { one: 'Division', many: 'Divisions' };
  if (id === 'act' || id === 'nz') return { one: 'Electorate', many: 'Electorates' };
  if (id === 'us') return { one: 'Congressional District', many: 'Congressional Districts' };
  if (id === 'usst') return { one: 'District', many: 'Districts' };
  if (id === 'ca' || id === 'caprov') return { one: 'Riding', many: 'Ridings' };
  if (id === 'no' || id === 'se') return { one: 'Constituency', many: 'Constituencies' };
  if (id === 'dk') return { one: 'Multi-member Constituency', many: 'Multi-member Constituencies' };
  if (id === 'fi') return { one: 'Electoral District', many: 'Electoral Districts' };
  if (id === 'kh') return { one: 'Province', many: 'Provinces' };
  return { one: 'Electoral District', many: 'Electoral Districts' };
}
