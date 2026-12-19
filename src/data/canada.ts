// Canada: the House of Commons in Ottawa (343 ridings, first past the post, fixed four-year
// elections that can come early) and the ten provincial legislatures, each a single house elected
// first past the post. The game sets each parliament as it stood in December 2026.
//
// Ids reuse the game's blocs: in each parliament ALP is the main party of the centre-left that
// governs or forms the Official Opposition (the Liberals federally, the NDP in Ontario, British
// Columbia, Alberta, Saskatchewan, Manitoba and Nova Scotia, the Parti Québécois, the Liberals in
// New Brunswick, PEI and Newfoundland and Labrador) and LIB its main rival on the right (the
// Conservatives, the provincial PCs, the UCP, the Saskatchewan Party, the BC Conservatives, the
// Quebec Liberals). Third parties are polled in their own right.
//
// Sources: Elections Canada (2025 general election, by riding, via Wikipedia's results tables);
// the House of Commons and each legislature's list of members (December 2026); Élections Québec
// (the 2026 electoral map), Elections Ontario, Elections BC, Elections Alberta, Elections
// Saskatchewan, Elections Manitoba, Elections New Brunswick, Elections Nova Scotia, Elections PEI
// and Elections Newfoundland and Labrador (results by electoral district); riding boundaries from
// Open North's Represent service; the 2025–26 federal and provincial budgets.
import type { Party, Faction } from './parties';
import type { StartingLaw } from './australia';
import type { SeatData } from '../engine/types';
import type { GeoData } from './geo';
import type { Jurisdiction } from '../engine/jur';
import { build, common, L, type Spec } from './smallStates';
import provSeats from './caProvSeats.json';
import provGeo from './caProvGeo.json';

const f = (id: string, name: string, econ: number, social: number, share: number, color?: string): Faction => ({ id, name, econ, social, share, ...(color ? { color } : {}) });
const ISSUES_LEFT = { economy: 0.4, health: 0.9, education: 0.7, climate: 0.6, housing: 0.8, immigration: 0.3, crime: 0.3, defence: 0.2, transport: 0.5, welfare: 0.7 };
const ISSUES_RIGHT = { economy: 0.9, health: 0.4, education: 0.4, climate: -0.3, housing: 0.6, immigration: 0.6, crime: 0.8, defence: 0.6, transport: 0.5, welfare: -0.3 };
const ISSUES_CENTRE = { economy: 0.8, health: 0.7, education: 0.6, climate: 0.4, housing: 0.7, immigration: 0.4, crime: 0.5, defence: 0.6, transport: 0.5, welfare: 0.3 };

export type CaProv = 'ON' | 'QC' | 'BC' | 'AB' | 'SK' | 'MB' | 'NB' | 'NS' | 'PE' | 'NL';
export const CA_PROVS: CaProv[] = ['ON', 'QC', 'BC', 'AB', 'SK', 'MB', 'NB', 'NS', 'PE', 'NL'];
export const CA_PROV_NAMES: Record<string, string> = {
  NL: 'Newfoundland and Labrador', PE: 'Prince Edward Island', NS: 'Nova Scotia', NB: 'New Brunswick', QC: 'Québec', ON: 'Ontario', MB: 'Manitoba', SK: 'Saskatchewan',
  AB: 'Alberta', BC: 'British Columbia', YT: 'Yukon', NT: 'Northwest Territories', NU: 'Nunavut',
};

// ================================================================ the federal parties
const LPC: Party = {
  id: 'ALP', abbr: 'LPC', name: 'Liberal Party of Canada', short: 'Liberals', color: '#d71920', bloc: 'labor', founded: 1867, econ: -1.5, social: -3,
  blurb: 'The party of Laurier, Pearson and both Trudeaus, governing since 2015. Under Mark Carney it won a fourth term in April 2025 and a majority in 2026 through floor-crossings and by-elections.',
  factions: [f('centre', 'Business Liberals', 1.5, -1.5, 0.45, '#9e1116'), f('prog', 'Progressive Liberals', -3.5, -4.5, 0.4, '#f0545a'), f('blue', 'Blue Liberals', 3, 0.5, 0.15, '#6a0d10')],
  issues: { ...ISSUES_CENTRE, defence: 0.7, economy: 0.9 },
};
const CPC: Party = {
  id: 'LIB', abbr: 'CPC', name: 'Conservative Party of Canada', short: 'Conservatives', color: '#1a4782', bloc: 'coalition', founded: 2003, econ: 5, social: 3.5,
  blurb: 'The party of Harper and, since 2022, Pierre Poilievre: lower taxes, less spending and "common sense". Official Opposition, with its strongest result in votes since 1988 in April 2025.',
  factions: [f('pop', 'Populist Conservatives', 4, 5, 0.45, '#0d2a55'), f('fiscal', 'Fiscal Conservatives', 6.5, 2, 0.35, '#2f6db8'), f('red', 'Red Tories', 2.5, -0.5, 0.2, '#7aa6dc')],
  issues: ISSUES_RIGHT,
};
const NDP: Party = {
  id: 'NDP', name: 'New Democratic Party', short: 'NDP', color: '#f37021', bloc: 'labor', founded: 1961, econ: -6, social: -5.5, ownPoll: true,
  blurb: 'The social-democratic party of Tommy Douglas and Jack Layton. Reduced to seven seats in 2025, it chose Avi Lewis as leader in March 2026.',
  factions: [f('labour', 'Labour New Democrats', -5, -3.5, 0.45, '#c4550f'), f('left', 'New Democratic Left', -8, -7.5, 0.55, '#ff9a4d')],
  issues: ISSUES_LEFT,
};
const BQ: Party = {
  id: 'BQ', name: 'Bloc Québécois', short: 'Bloc', color: '#33b2cc', bloc: 'other', founded: 1991, econ: -2.5, social: -2.5, ownPoll: true, states: ['QC'],
  blurb: 'The sovereigntist party that stands only in Québec, led by Yves-François Blanchet: Québec’s interests in Ottawa, and independence in the long run.',
  factions: [f('sov', 'Sovereigntists', -2.5, -2, 0.7, '#1b8aa0'), f('auto', 'Autonomists', -1, 0, 0.3, '#78d2e4')],
  issues: { ...ISSUES_LEFT, immigration: 0.5 },
};
const GPC: Party = {
  id: 'GRN', name: 'Green Party of Canada', short: 'Greens', color: '#3d9b35', bloc: 'greens', founded: 1983, econ: -4, social: -6,
  blurb: 'Elizabeth May’s party, one seat in the House (Saanich—Gulf Islands). Mike Morrice became leader in November 2026.',
  factions: [f('eco', 'Eco-Socialists', -6, -7, 0.4, '#1f6b1a'), f('prag', 'Green Pragmatists', -2.5, -5, 0.6, '#6cc163')],
  issues: { economy: 0, health: 0.7, education: 0.6, climate: 1, housing: 0.8, immigration: 0.5, crime: -0.2, defence: -0.5, transport: 0.8, welfare: 0.8 },
};
const PPC: Party = {
  id: 'PPC', name: "People's Party of Canada", short: 'PPC', color: '#4e2e8f', bloc: 'right', founded: 2018, econ: 8, social: 7, ownPoll: true,
  blurb: 'Maxime Bernier’s party of the populist right: much less immigration, no carbon pricing, smaller government. No seats.',
  factions: [f('lib', 'Libertarians', 9, 4, 0.5, '#3a2070'), f('nat', 'Nationalists', 6, 9, 0.5, '#7a5bbf')],
  issues: { economy: 0.9, health: -0.2, education: 0.1, climate: -0.9, housing: 0.4, immigration: 1, crime: 0.6, defence: 0.3, transport: 0.1, welfare: -0.8 },
};
export const CA_FED_PARTIES: Party[] = [LPC, CPC, NDP, BQ, GPC, PPC];

// ================================================================ the provinces
/** Each legislature: its name and its members' letters, where it sits, its elections. */
export interface CaLegis {
  code: CaProv;
  name: string;
  /** the house ("Legislative Assembly of Ontario"), its short name and its members' letters */
  house: string;
  houseShort: string;
  member: string;
  street: string;
  capital: string;
  commission: string;
  /** the last general election, the next (fixed date, unless a premier calls one early) */
  base: string;
  next: string;
  govSince: string;
  leaderSince: string;
  govType: 'majority' | 'minority';
  /** the side in government: 'labor' when the ALP slot governs */
  government: 'labor' | 'coalition';
  gdp: number;
  budget: number;
  debt: number;
  parl: number;
  economy: { unemployment: number; inflation: number; cashRate: number; growth: number; wages: number; budget: number };
  turnout: number;
  parties: Party[];
  /** the leaders in office, by party: the member who leads (the name as the member list has it) */
  leaders: Record<string, string>;
}
const prov = (code: CaProv, name: string, short: string, color: string, extra: Partial<Party> & Pick<Party, 'id' | 'bloc' | 'econ' | 'social' | 'blurb'>): Party => ({
  name, short, color, founded: 1900, factions: [f('main', `${short} mainstream`, extra.econ, extra.social, 0.6), f('wing', `${short} activists`, extra.econ + (extra.econ < 0 ? -2 : 2), extra.social + (extra.social < 0 ? -2 : 2), 0.4)],
  issues: extra.econ < 0 ? ISSUES_LEFT : extra.econ > 3 ? ISSUES_RIGHT : ISSUES_CENTRE, states: [code], ...extra,
});
const NDP_F = (code: CaProv, name: string, short: string, blurb: string, id = 'ALP'): Party =>
  prov(code, name, short, '#f37021', { id, bloc: 'labor', econ: -4.5, social: -4.5, blurb, factions: [f('labour', 'Labour New Democrats', -4, -3, 0.55, '#c4550f'), f('left', 'New Democratic Left', -7, -6.5, 0.45, '#ff9a4d')], ...(id === 'ALP' ? {} : { ownPoll: true }) });
const PC_F = (code: CaProv, name: string, short: string, blurb: string, id = 'LIB'): Party =>
  prov(code, name, short, '#1a4782', { id, bloc: 'coalition', econ: 4, social: 2, blurb, factions: [f('fiscal', 'Fiscal Conservatives', 5, 2, 0.5, '#0d2a55'), f('red', 'Red Tories', 2.5, 0, 0.3, '#7aa6dc'), f('soc', 'Social Conservatives', 4.5, 6, 0.2, '#2f6db8')] });
const LIB_F = (code: CaProv, name: string, short: string, blurb: string, id: string, bloc: Party['bloc']): Party =>
  prov(code, name, short, '#d71920', { id, bloc, econ: -0.5, social: -2.5, blurb, factions: [f('centre', 'Centrist Liberals', 0.5, -1.5, 0.55, '#9e1116'), f('prog', 'Progressive Liberals', -2.5, -4, 0.45, '#f0545a')], ...(id === 'ALP' || id === 'LIB' ? {} : { ownPoll: true }) });
const GRN_F = (code: CaProv, name: string, short: string, blurb: string): Party =>
  prov(code, name, short, '#3d9b35', { id: 'GRN', bloc: 'greens', econ: -3, social: -5.5, blurb, issues: GPC.issues });

export const CA_LEGIS: Record<CaProv, CaLegis> = {
  ON: {
    code: 'ON', name: 'Ontario', house: 'Legislative Assembly of Ontario', houseShort: 'Legislative Assembly', member: 'MPP', street: "Queen's Park", capital: 'Toronto', commission: 'Elections Ontario',
    base: '2025-02-27', next: '2029-06-07', govSince: '2018-06-29', leaderSince: '2018-06-29', govType: 'majority', government: 'coalition', gdp: 1190, budget: -1.2, debt: 37, parl: 44,
    economy: { unemployment: 7.6, inflation: 2.2, cashRate: 2.25, growth: 1.1, wages: 3.3, budget: -1.2 }, turnout: 45.4,
    parties: [
      PC_F('ON', 'Progressive Conservative Party of Ontario', 'PCs', 'Doug Ford’s party, in government since 2018 and re-elected to a third majority in February 2025.'),
      NDP_F('ON', 'Ontario New Democratic Party', 'NDP', 'Marit Stiles’s New Democrats, the Official Opposition, strongest in Toronto, Hamilton, the Niagara and the North.'),
      LIB_F('ON', 'Ontario Liberal Party', 'Liberals', 'The party of Dalton McGuinty and Kathleen Wynne, back to official party status in 2025; Navdeep Bains became leader in November 2026.', 'PLIB', 'centre'),
      GRN_F('ON', 'Green Party of Ontario', 'Greens', 'Mike Schreiner’s Greens, with two seats: Guelph and Kitchener Centre.'),
    ],
    leaders: { LIB: 'Doug Ford', ALP: 'Marit Stiles', PLIB: 'Navdeep Bains', GRN: 'Mike Schreiner' },
  },
  QC: {
    code: 'QC', name: 'Québec', house: 'National Assembly of Québec', houseShort: 'National Assembly', member: 'MNA', street: 'the Parliament Building', capital: 'Québec City', commission: 'Élections Québec',
    base: '2026-10-05', next: '2030-10-07', govSince: '2026-10-21', leaderSince: '2026-10-21', govType: 'minority', government: 'labor', gdp: 610, budget: -2.2, debt: 38, parl: 44,
    economy: { unemployment: 5.9, inflation: 2.1, cashRate: 2.25, growth: 0.9, wages: 3.4, budget: -2.2 }, turnout: 66.9,
    parties: [
      prov('QC', 'Parti Québécois', 'PQ', '#0c4fa3', { id: 'ALP', bloc: 'labor', econ: -2, social: -2, founded: 1968, blurb: 'The sovereigntist party of René Lévesque, back in government in October 2026 under Paul St-Pierre Plamondon with a minority, promising a third referendum on independence.' }),
      prov('QC', 'Quebec Liberal Party', 'Liberals', '#d71920', { id: 'LIB', bloc: 'coalition', econ: 1.5, social: -1.5, founded: 1867, blurb: 'The federalist party of Jean Lesage and Robert Bourassa, the Official Opposition under Charles Milliard, with 40 seats in 2026.' }),
      prov('QC', 'Conservative Party of Quebec', 'Conservatives', '#1e2d6b', { id: 'PCQ', bloc: 'right', econ: 6, social: 3, founded: 2009, ownPoll: true, blurb: 'Éric Duhaime’s conservatives: smaller government, private health care and an end to the "CAQ consensus". From no seats to nineteen in 2026.' }),
      prov('QC', 'Coalition Avenir Québec', 'CAQ', '#1aa8d8', { id: 'CAQ', bloc: 'centre', econ: 3, social: 2.5, founded: 2011, ownPoll: true, blurb: 'François Legault’s nationalist party of the centre-right, in government from 2018 to 2026; wiped out in the October 2026 election.' }),
      prov('QC', 'Québec solidaire', 'QS', '#ff5605', { id: 'QS', bloc: 'greens', econ: -7, social: -7, founded: 2006, ownPoll: true, blurb: 'The left-wing sovereigntist party of Montréal and Québec City, led by co-spokespeople Ruba Ghazal and Sol Zanetti.' }),
    ],
    leaders: { ALP: 'Paul St-Pierre Plamondon', LIB: 'Charles Milliard', PCQ: 'Éric Duhaime', QS: 'Ruba Ghazal' },
  },
  BC: {
    code: 'BC', name: 'British Columbia', house: 'Legislative Assembly of British Columbia', houseShort: 'Legislative Assembly', member: 'MLA', street: 'the Legislature', capital: 'Victoria', commission: 'Elections BC',
    base: '2026-10-24', next: '2030-10-19', govSince: '2026-11-12', leaderSince: '2026-09-20', govType: 'majority', government: 'coalition', gdp: 430, budget: -2.6, debt: 25, parl: 45,
    economy: { unemployment: 6.4, inflation: 2.3, cashRate: 2.25, growth: 1.2, wages: 3.6, budget: -2.6 }, turnout: 58.1,
    parties: [
      PC_F('BC', 'Conservative Party of British Columbia', 'Conservatives', 'The BC Conservatives, brought to the brink of power under John Rustad in 2024 and into it in October 2026 under Lorne Doerkson: the first Conservative government since 1928.'),
      NDP_F('BC', 'British Columbia New Democratic Party', 'NDP', 'The party of Dave Barrett, Mike Harcourt, John Horgan and David Eby, in government from 2017 to 2026. Jennifer Whiteside is interim leader.'),
      GRN_F('BC', 'BC Greens', 'Greens', 'Emily Lowan’s Greens, with two seats on Vancouver Island and the Gulf Islands.'),
      prov('BC', 'OneBC', 'OneBC', '#5b3a8c', { id: 'ONEBC', bloc: 'right', econ: 5, social: 7, founded: 2025, ownPoll: true, blurb: 'A populist party founded in 2025 by two MLAs who left the BC Conservatives.' }),
    ],
    leaders: { LIB: 'Lorne Doerkson', ALP: 'Jennifer Whiteside', GRN: 'Emily Lowan' },
  },
  AB: {
    code: 'AB', name: 'Alberta', house: 'Legislative Assembly of Alberta', houseShort: 'Legislative Assembly', member: 'MLA', street: 'the Legislature', capital: 'Edmonton', commission: 'Elections Alberta',
    base: '2023-05-29', next: '2027-10-18', govSince: '2019-04-30', leaderSince: '2022-10-11', govType: 'majority', government: 'coalition', gdp: 470, budget: -1.1, debt: 13, parl: 31,
    economy: { unemployment: 7.1, inflation: 2.0, cashRate: 2.25, growth: 1.6, wages: 3.2, budget: -1.1 }, turnout: 59.5,
    parties: [
      PC_F('AB', 'United Conservative Party', 'UCP', 'Danielle Smith’s party, in government since 2019: low taxes, oil and gas, and a fight with Ottawa.'),
      NDP_F('AB', 'Alberta New Democratic Party', 'NDP', 'The party of Rachel Notley, led since 2024 by Naheed Nenshi, the former mayor of Calgary; the Official Opposition.'),
      GRN_F('AB', 'Green Party of Alberta', 'Greens', 'Alberta’s Greens, with no seats.'),
      prov('AB', 'Alberta Party', 'Alberta Party', '#36a0b8', { id: 'ABP', bloc: 'centre', econ: 1, social: -1, founded: 1985, ownPoll: true, blurb: 'A small party of the centre, with no seats since 2019.' }),
    ],
    leaders: { LIB: 'Danielle Smith', ALP: 'Naheed Nenshi' },
  },
  SK: {
    code: 'SK', name: 'Saskatchewan', house: 'Legislative Assembly of Saskatchewan', houseShort: 'Legislative Assembly', member: 'MLA', street: 'the Legislative Building', capital: 'Regina', commission: 'Elections Saskatchewan',
    base: '2024-10-28', next: '2028-10-30', govSince: '2007-11-21', leaderSince: '2018-02-02', govType: 'majority', government: 'coalition', gdp: 115, budget: -0.8, debt: 17, parl: 30,
    economy: { unemployment: 5.3, inflation: 2.0, cashRate: 2.25, growth: 1.4, wages: 3.0, budget: -0.8 }, turnout: 55.0,
    parties: [
      prov('SK', 'Saskatchewan Party', 'Sask Party', '#00703c', { id: 'LIB', bloc: 'coalition', econ: 4.5, social: 3, founded: 1997, blurb: 'Scott Moe’s party of the centre-right, in government since 2007 and re-elected to a fifth term in 2024.' }),
      NDP_F('SK', 'Saskatchewan New Democratic Party', 'NDP', 'The party of Tommy Douglas, led by Carla Beck, which swept Regina and Saskatoon in 2024.'),
      prov('SK', 'Saskatchewan United Party', 'Sask United', '#163f6c', { id: 'SKU', bloc: 'right', econ: 5, social: 7, founded: 2022, ownPoll: true, blurb: 'A party of the populist right, founded in 2022; no seats.' }),
      GRN_F('SK', 'Saskatchewan Green Party', 'Greens', 'Saskatchewan’s Greens, with no seats.'),
    ],
    leaders: { LIB: 'Scott Moe', ALP: 'Carla Beck' },
  },
  MB: {
    code: 'MB', name: 'Manitoba', house: 'Legislative Assembly of Manitoba', houseShort: 'Legislative Assembly', member: 'MLA', street: 'the Legislative Building', capital: 'Winnipeg', commission: 'Elections Manitoba',
    base: '2023-10-03', next: '2027-10-05', govSince: '2023-10-18', leaderSince: '2023-10-18', govType: 'majority', government: 'labor', gdp: 100, budget: -1.3, debt: 34, parl: 43,
    economy: { unemployment: 5.6, inflation: 2.1, cashRate: 2.25, growth: 1.2, wages: 3.0, budget: -1.3 }, turnout: 55.3,
    parties: [
      NDP_F('MB', 'New Democratic Party of Manitoba', 'NDP', 'Wab Kinew’s New Democrats, in government since October 2023: the first First Nations premier of a province.'),
      PC_F('MB', 'Progressive Conservative Party of Manitoba', 'PCs', 'The party of Gary Filmon and Brian Pallister, in government from 2016 to 2023; Konrad Narth became leader in November 2026.'),
      LIB_F('MB', 'Manitoba Liberal Party', 'Liberals', 'Manitoba’s Liberals, with one seat (Tyndall Park).', 'PLIB', 'centre'),
      GRN_F('MB', 'Green Party of Manitoba', 'Greens', 'Manitoba’s Greens, with no seats.'),
    ],
    leaders: { ALP: 'Wab Kinew', LIB: 'Konrad Narth', PLIB: 'Cindy Lamoureux' },
  },
  NB: {
    code: 'NB', name: 'New Brunswick', house: 'Legislative Assembly of New Brunswick', houseShort: 'Legislative Assembly', member: 'MLA', street: 'the Legislative Building', capital: 'Fredericton', commission: 'Elections New Brunswick',
    base: '2024-10-21', next: '2028-10-16', govSince: '2024-11-02', leaderSince: '2024-11-02', govType: 'majority', government: 'labor', gdp: 48, budget: -1.3, debt: 25, parl: 61,
    economy: { unemployment: 7.0, inflation: 2.1, cashRate: 2.25, growth: 0.9, wages: 3.1, budget: -1.3 }, turnout: 60.6,
    parties: [
      LIB_F('NB', 'New Brunswick Liberal Association', 'Liberals', 'Susan Holt’s Liberals, in government since November 2024: the province’s first woman premier.', 'ALP', 'labor'),
      PC_F('NB', 'Progressive Conservative Party of New Brunswick', 'PCs', 'The party of Richard Hatfield, Bernard Lord and Blaine Higgs; Margaret Johnson leads it in the Legislature.'),
      GRN_F('NB', 'Green Party of New Brunswick', 'Greens', 'David Coon’s Greens, with two seats in Fredericton and Kent North.'),
      NDP_F('NB', 'New Brunswick New Democratic Party', 'NDP', 'New Brunswick’s New Democrats, with no seats.', 'NDP'),
    ],
    leaders: { ALP: 'Susan Holt', LIB: 'Margaret Johnson', GRN: 'David Coon' },
  },
  NS: {
    code: 'NS', name: 'Nova Scotia', house: 'Nova Scotia House of Assembly', houseShort: 'House of Assembly', member: 'MLA', street: 'Province House', capital: 'Halifax', commission: 'Elections Nova Scotia',
    base: '2024-11-26', next: '2028-10-17', govSince: '2021-08-31', leaderSince: '2021-08-31', govType: 'majority', government: 'coalition', gdp: 62, budget: -2.0, debt: 33, parl: 65,
    economy: { unemployment: 6.5, inflation: 2.2, cashRate: 2.25, growth: 1.0, wages: 3.2, budget: -2.0 }, turnout: 45.0,
    parties: [
      PC_F('NS', 'Progressive Conservative Association of Nova Scotia', 'PCs', 'Tim Houston’s PCs, in government since 2021 and re-elected with a record majority in November 2024.'),
      NDP_F('NS', 'Nova Scotia New Democratic Party', 'NDP', 'Claudia Chender’s New Democrats, the Official Opposition since 2024.'),
      LIB_F('NS', 'Nova Scotia Liberal Party', 'Liberals', 'The party of Joseph Howe and Stephen McNeil, reduced to two seats in 2024; Becky Druhan became leader in November 2026.', 'PLIB', 'centre'),
      GRN_F('NS', 'Green Party of Nova Scotia', 'Greens', 'Nova Scotia’s Greens, with no seats.'),
    ],
    leaders: { LIB: 'Tim Houston', ALP: 'Claudia Chender', PLIB: 'Becky Druhan' },
  },
  PE: {
    code: 'PE', name: 'Prince Edward Island', house: 'Legislative Assembly of Prince Edward Island', houseShort: 'Legislative Assembly', member: 'MLA', street: 'Province House', capital: 'Charlottetown', commission: 'Elections PEI',
    base: '2023-04-03', next: '2027-10-04', govSince: '2019-05-09', leaderSince: '2026-02-09', govType: 'majority', government: 'coalition', gdp: 11, budget: -1.0, debt: 30, parl: 67,
    economy: { unemployment: 7.8, inflation: 2.3, cashRate: 2.25, growth: 1.5, wages: 3.3, budget: -1.0 }, turnout: 68.5,
    parties: [
      PC_F('PE', 'Progressive Conservative Party of Prince Edward Island', 'PCs', 'Rob Lantz’s PCs, in government since 2019; Lantz won the leadership in February 2026.'),
      LIB_F('PE', 'Prince Edward Island Liberal Party', 'Liberals', 'The Island’s Liberals, the Official Opposition, with Hal Perry as their leader in the Legislature.', 'ALP', 'labor'),
      GRN_F('PE', 'Green Party of Prince Edward Island', 'Greens', 'The Island Greens, the Official Opposition from 2019 to 2023.'),
      NDP_F('PE', 'New Democratic Party of Prince Edward Island', 'NDP', 'The Island’s New Democrats, with no seats.', 'NDP'),
    ],
    leaders: { LIB: 'Rob Lantz', ALP: 'Hal Perry' },
  },
  NL: {
    code: 'NL', name: 'Newfoundland and Labrador', house: 'House of Assembly of Newfoundland and Labrador', houseShort: 'House of Assembly', member: 'MHA', street: 'the Confederation Building', capital: "St. John's", commission: 'Elections Newfoundland and Labrador',
    base: '2025-10-14', next: '2029-10-09', govSince: '2025-10-29', leaderSince: '2025-10-29', govType: 'majority', government: 'coalition', gdp: 46, budget: -1.6, debt: 45, parl: 51,
    economy: { unemployment: 9.8, inflation: 2.0, cashRate: 2.25, growth: 1.3, wages: 3.0, budget: -1.6 }, turnout: 55.4,
    parties: [
      PC_F('NL', 'Progressive Conservative Party of Newfoundland and Labrador', 'PCs', 'Tony Wakeham’s PCs, back in government after the October 2025 election, ten years after losing it.'),
      LIB_F('NL', 'Liberal Party of Newfoundland and Labrador', 'Liberals', 'The party of Joey Smallwood and Danny Williams’s rivals, in government from 2015 to 2025; now the Official Opposition.', 'ALP', 'labor'),
      NDP_F('NL', 'Newfoundland and Labrador New Democratic Party', 'NDP', 'Jim Dinn’s New Democrats, with two seats in St. John’s and Labrador West.', 'NDP'),
    ],
    leaders: { LIB: 'Tony Wakeham', NDP: 'Jim Dinn' },
  },
};

// each party's letters on the ballot and the results boards
const ABBRS: Record<CaProv, string[]> = {
  ON: ['PC', 'NDP', 'OLP', 'GPO'], QC: ['PQ', 'PLQ', 'PCQ', 'CAQ', 'QS'], BC: ['BCC', 'NDP', 'GRN', 'ONEBC'], AB: ['UCP', 'NDP', 'GPA', 'ABP'], SK: ['SKP', 'NDP', 'SUP', 'GRN'],
  MB: ['NDP', 'PC', 'LIB', 'GRN'], NB: ['LIB', 'PC', 'GRN', 'NDP'], NS: ['PC', 'NDP', 'LIB', 'GRN'], PE: ['PC', 'LIB', 'GRN', 'NDP'], NL: ['PC', 'LIB', 'NDP'],
};
for (const c of CA_PROVS) CA_LEGIS[c].parties.forEach((p, i) => (p.abbr = ABBRS[c][i] ?? p.short.slice(0, 3).toUpperCase()));
for (const [id, ab] of [['NDP', 'NDP'], ['BQ', 'BQ'], ['GRN', 'GPC'], ['PPC', 'PPC']] as const) CA_FED_PARTIES.find((p) => p.id === id)!.abbr = ab;

// ================================================================ seats and maps
export const CA_PROV_SEATS = provSeats as unknown as Record<CaProv, SeatData[]>;
export const CA_PROV_GEO = provGeo as unknown as Record<CaProv, GeoData>;
/** The federal leaders and the parties' standing in Ottawa. */
export const CA_FED_LEADERS: Record<string, string> = { ALP: 'Mark Carney', LIB: 'Pierre Poilievre', BQ: 'Yves-François Blanchet', NDP: 'Avi Lewis', GRN: 'Mike Morrice', PPC: 'Maxime Bernier' };

// ================================================================ the vote (2025 federal; each province's last)
export const CA_FED_VOTE_2025 = { ALP: 43.88, COAL: 41.42, GRN: 1.22, ONP: 0, IND: 0.11, OTH: 0.1, BQ: 6.31, NDP: 6.3, PPC: 0.67 };
const VOTES: Record<CaProv, Record<string, number>> = {
  ON: { COAL: 42.99, PLIB: 29.97, ALP: 18.54, GRN: 4.83, OTH: 2.6, IND: 1.07, ONP: 0 },
  QC: { ALP: 28.02, COAL: 24.23, PCQ: 20.66, CAQ: 13.35, QS: 12.42, OTH: 1.23, IND: 0.09, GRN: 0, ONP: 0 },
  BC: { COAL: 47.71, ALP: 37.58, GRN: 11.15, OTH: 1.78, ONEBC: 1.46, IND: 0.32, ONP: 0 },
  AB: { COAL: 52.63, ALP: 44.05, OTH: 1.16, GRN: 0.76, ABP: 0.71, IND: 0.69, ONP: 0 },
  SK: { COAL: 52.26, ALP: 40.34, SKU: 3.86, OTH: 1.76, GRN: 1.7, IND: 0.07, ONP: 0 },
  MB: { ALP: 45.63, COAL: 41.86, PLIB: 10.63, OTH: 0.86, GRN: 0.74, IND: 0.28, ONP: 0 },
  NB: { ALP: 48.24, COAL: 35.04, GRN: 13.76, OTH: 1.53, NDP: 1.3, IND: 0.14, ONP: 0 },
  NS: { COAL: 52.82, PLIB: 22.83, ALP: 22.33, IND: 1.19, GRN: 0.83, OTH: 0, ONP: 0 },
  PE: { COAL: 55.93, GRN: 21.57, ALP: 17.22, NDP: 4.49, OTH: 0.55, IND: 0.25, ONP: 0 },
  NL: { COAL: 44.37, ALP: 43.43, NDP: 8.31, IND: 3.89, GRN: 0, OTH: 0, ONP: 0 },
};
const two = (v: Record<string, number>) => Math.round(((v.ALP ?? 0) / Math.max(1, (v.ALP ?? 0) + (v.COAL ?? 0))) * 10000) / 100;

// ================================================================ policy books: the NSW book in Canadian words
const CANADA_WORDS = (city: string, place: string, abbr: string, extra: [RegExp, string][] = []): [RegExp, string][] => [
  ...extra,
  [/Build the Western Harbour Tunnel and M6 stage 2 sooner/g, `Build ${city}'s next highway and bridge projects sooner`],
  [/Commit to Metro extensions to Macarthur and Tallawong–St Marys/g, `Commit to subway and LRT extensions in ${city}`],
  [/Western Sydney Airport line/g, 'airport rail link'],
  [/Sydney Metro/g, `${city}'s transit lines`],
  [/Metro West/g, `${city} light rail`],
  [/Homes NSW/g, `${place} Housing`],
  [/TAFE NSW/g, 'the community colleges'],
  [/Service NSW/g, `Service ${abbr}`],
  [/icare scheme reforms for psychological injury passed in 2025/g, 'Workers’ compensation coverage for mental injury, extended in 2025'],
  [/NSW Health/g, `${place} Health`],
  [/NSW Police/g, 'the police'],
  [/Transport for NSW/g, `the ${place} transportation ministry`],
  [/Eraring/g, 'the last fossil-fuel plants'],
  [/Great Koala National Park/g, 'new provincial parks'],
  [/Net Zero Future Act/g, 'climate accountability law'],
  [/Labor Left/g, 'the party’s left'],
  [/Moderate Liberals/g, 'Red Tories'],
  [/\bNationals\b/g, 'the farm lobby'],
  [/Regional Australians/g, 'Rural Canadians'],
  [/One Nation/g, 'the populist right'],
  [/\bNRMA\b/g, 'the CAA'],
  [/Fee-free TAFE in priority courses with the Commonwealth/g, 'Tuition-free college in priority trades with Ottawa'],
  [/Rebuild TAFE: 70% of skills funding to TAFE/g, 'Rebuild the colleges: 70% of skills funding to public colleges'],
  [/TAFE And Skills/g, 'Colleges And Skills'],
  [/TAFE funding/g, 'College funding'],
  [/\bTAFE\b/g, 'college'],
  [/Being negotiated with the Commonwealth/g, 'Being negotiated with Ottawa'],
  [/with the Commonwealth/g, 'with Ottawa'],
  [/the Commonwealth/g, 'Ottawa'],
  [/outside the NDIS/g, 'outside disability support programs'],
  [/\bNDIS\b/g, 'disability support'],
  [/among the best paid in Australia/g, 'among the best paid in Canada'],
  [/Aboriginal and Torres Strait Islander/g, 'First Nations, Inuit and Métis'],
  [/Aboriginal/g, 'Indigenous'],
  [/Closing the Gap/g, 'Truth and Reconciliation commitments'],
  [/stamp duty/g, 'land transfer tax'],
  [/pokies/g, 'VLTs'],
  [/Gaming and Racing/g, 'Gaming and Cannabis'],
  [/\$(\d)/g, 'C$$$1'],
  ...common(city, place, abbr),
];
const NOW_CA: Record<string, string> = {
  'Opal fares with a $50 weekly cap': 'Fare integration on regional transit since 2024',
  'Metro West and the Western Sydney Airport line under construction': 'Transit lines under construction',
  'Metro West and Western Sydney Airport line under construction': 'Transit lines under construction',
  '50% below 2005 by 2030, 70% by 2035, net zero by 2050': '45–50% below 2005 by 2035 (federal target), net zero by 2050',
  'Eraring kept open to 2027, possibly 2029': 'Coal power phased out by 2030',
  'Banned since May 2025: landlords need a reason': 'Rent control and tenant protections set by provincial law',
  'Treaty commissioners consulting communities': 'Treaty and self-government negotiations with First Nations',
  'Funded through the Parliament since 2023': 'An Integrity Commissioner and an Auditor General',
};
const CAT: Record<string, string> = { 'Aboriginal Affairs': 'Indigenous Relations', 'Gaming and Racing': 'Gaming and Cannabis' };
const recat = (c: string) => CAT[c] ?? c;
function bookFor(key: string, city: string, place: string, abbr: string, regional: string, payroll: number, extraWords: [RegExp, string][] = []) {
  const spec: Spec = {
    key, regional, words: CANADA_WORDS(city, place, abbr, extraWords), now: NOW_CA,
    taxHelp: { 'gamblingTax.rate': 'Lottery and gaming revenue', 'motorTax.rego': 'Vehicle registration and driver’s licence fees' },
    taxScale: { payrollTax: 0.4, transferDuty: 0.3, landTax: 0, gamblingTax: 0.5, royalties: key === 'AB' || key === 'SK' || key === 'NL' ? 1 : 0.1, motorTax: 0.4 },
    payroll, land: 0, pokies: 0.2,
  };
  const X = build(spec);
  return { ...X, categories: X.categories.map(recat), catalogue: X.catalogue.map((p) => ({ ...p, cat: recat(p.cat) })) };
}

const MINISTRY_PROV = ['Finance', 'Treasury Board', 'Health', 'Education', 'Transportation', 'Solicitor General', 'Attorney General', 'Housing', 'Municipal Affairs', 'Energy', 'Environment', 'Agriculture', 'Labour', 'Economic Development', 'Indigenous Relations', 'Mental Health and Addictions', 'Colleges and Universities', 'Natural Resources', 'Families and Children', 'Seniors'];
const MINISTRY_FED = ['Finance', 'Health', 'Foreign Affairs', 'National Defence', 'Public Safety', 'Justice', 'Housing, Infrastructure and Communities', 'Immigration', 'Industry', 'Environment and Climate Change', 'Energy and Natural Resources', 'Agriculture', 'Employment', 'Indigenous Services', 'Crown–Indigenous Relations', 'Transport', 'International Trade', 'Treasury Board', 'Families', 'Canada–U.S. Trade'];

/** Each legislature's budget lines, scaled from its economy. */
function lines(gdp: number) {
  const k = gdp / 100;
  return {
    portfolios: [
      { id: 'health', name: 'Health', base: +(8.4 * k).toFixed(1), info: 'Hospitals, doctors, long-term care and mental health: about 40% of provincial program spending.' },
      { id: 'education', name: 'Education', base: +(4.2 * k).toFixed(1), info: 'School boards, colleges and universities.' },
      { id: 'social', name: 'Social services', base: +(2.6 * k).toFixed(1), info: 'Income and disability assistance, child care and children’s services.' },
      { id: 'justice', name: 'Justice and policing', base: +(0.9 * k).toFixed(1), info: 'Courts, corrections and the provincial police.' },
      { id: 'transport', name: 'Transportation', base: +(0.9 * k).toFixed(1), info: 'Highways, transit capital and ferries.' },
      { id: 'housing', name: 'Housing', base: +(0.4 * k).toFixed(1), info: 'Social and affordable housing.' },
      { id: 'environment', name: 'Environment and energy', base: +(0.4 * k).toFixed(1), info: 'Parks, conservation and energy programs.' },
      { id: 'regional', name: 'Agriculture and rural', base: +(0.4 * k).toFixed(1), info: 'Farm programs, rural development and natural resources.' },
      { id: 'interest', name: 'Debt interest', base: +(1.1 * k).toFixed(1), info: 'Interest on the province’s debt.' },
      { id: 'other', name: 'Other programs', base: +(2.4 * k).toFixed(1), info: 'Municipal affairs, the public service and the rest of government.' },
    ],
    revenue: [
      { id: 'income', name: 'Personal income tax', base: +(5.4 * k).toFixed(1), info: 'The province’s share of income tax, collected by the Canada Revenue Agency.' },
      { id: 'gst', name: 'Sales tax (HST/PST/QST)', base: +(3.4 * k).toFixed(1), info: 'The provincial sales tax, or its part of the HST.' },
      { id: 'company', name: 'Corporate income tax', base: +(1.7 * k).toFixed(1), info: 'The province’s corporate tax.' },
      { id: 'transfers', name: 'Federal transfers', base: +(4.2 * k).toFixed(1), info: 'The Canada Health Transfer, the Canada Social Transfer and equalization.' },
      { id: 'resources', name: 'Natural resource revenue', base: +(0.6 * k).toFixed(1), info: 'Royalties on oil, gas, potash, minerals and forests.' },
      { id: 'otherRev', name: 'Other revenue', base: +(2.0 * k).toFixed(1), info: 'Fees, licences, Crown corporations and investment income.' },
    ],
  };
}

/** A legislature's whole pack (the game's StatePack fields). */
export function caProvPack(code: CaProv) {
  const P = CA_LEGIS[code];
  const book = bookFor(code, P.capital, P.name, code, `Rural ${P.name.replace(/^the /, '')}`, Math.max(0.05, P.gdp / 1000));
  const v = VOTES[code];
  return {
    ...book,
    ...lines(P.gdp),
    primary: v, tpp: two(v), lc: {}, government: P.government, govType: P.govType, regionalName: `Rural ${P.name}`, leaderSince: P.leaderSince,
    branch: {}, salience: { economy: 8, housing: 8, health: 9, welfare: 4, climate: code === 'BC' || code === 'QC' ? 5 : 3, immigration: 4, crime: 6, transport: 5, defence: 1, education: 6 },
    ministry: MINISTRY_PROV,
    departments: [
      { id: 'caFin', name: `Ministry of Finance (${P.name})`, role: 'Treasury', areas: [], cats: ['Tax'], base: 70 },
      { id: 'caHealth', name: `${P.name} Health`, role: 'Health', areas: [], cats: ['Health'], base: 48 },
      { id: 'caEd', name: 'Ministry of Education', role: 'Education & Early Learning', areas: [], cats: ['Education and Skills'], base: 60 },
      { id: 'caTrans', name: 'Ministry of Transportation', role: 'Transport', areas: [], cats: ['Transport and Roads'], base: 57 },
      { id: 'caJus', name: 'Ministry of the Attorney General', role: 'Attorney-General', areas: [], cats: ['Police and Justice'], base: 58 },
      { id: 'caHous', name: 'Ministry of Housing', role: 'Housing & Homelessness', areas: [], cats: ['Housing and Planning'], base: 50 },
      { id: 'caEnv', name: 'Ministry of the Environment', role: 'Environment', areas: [], cats: ['Energy and Environment'], base: 58 },
    ],
    gsp: P.gdp, debtPct: P.debt, holders: {} as Record<string, string>,
    startingLaws: [
      L('caHealthAct', 'Canada Health Act (in force in the province)', 'Health', 1984, 'Federal', 'Public, universal health insurance: no extra billing or user fees for insured services.', -P.gdp * 0.08, ['h.edOnTime', 'h.elective'], 86, -0.2, 0),
      L('caEdAct', `${P.name} Education Act`, 'Education and Skills', 1980, 'All parties', 'Free public schooling, with public and, in most provinces, Catholic or French school boards.', -P.gdp * 0.04, ['ed.score', 'ed.y12'], 80, -0.1, 0),
      L('caRta', 'Residential Tenancies Act', 'Housing and Planning', 2006, 'All parties', 'Tenants’ rights, rent increase rules and the landlord and tenant board.', 0, ['rent.afford'], 60, 0, 0),
      L('caElections', 'Election Act', 'Democracy and Integrity', 1990, 'All parties', 'First past the post in single-member ridings, fixed election dates and an independent chief electoral officer.', -0.05, ['el.turnout', 'el.informal'], 70, 0, 0),
      L('caClimate', 'Climate and energy plan', 'Energy and Environment', 2019, 'All parties', 'Clean electricity and emissions targets, now without a consumer carbon tax.', -0.2, ['env.emit'], 52, -0.2, -0.2),
    ] as StartingLaw[],
    inPlay: [...P.parties.map((p) => p.id), 'IND'],
    economy: P.economy,
    turnout: P.turnout,
    leaders: P.leaders,
  };
}

/** The federal pack (the House of Commons). */
const FED_BOOK = bookFor('ca', 'Ottawa', 'Canada', 'CA', 'Rural Canada', 2.4, [[/the provincial/g, 'the federal'], [/provincial/g, 'federal']]);
/** The House going into 2025 (elected 20 September 2021), on the 2025 ridings, for a game that
 *  starts before the 28 April 2025 election. */
import { CA_PRE_HOLDERS } from './caPre';
const CA_PRE_2021 = {
  electionDate: '2025-04-28',
  base: { baseYear: 2021, baseElection: '2021-09-20', baseLabel: '2021 federal election', govSince: '2015-11-04', upperSince: ['2021-09-20', '2021-09-20'] as [string, string] },
  statewide: { ALP: 32.62, LIB: 33.74, NDP: 17.82, BQ: 7.64, GRN: 2.33, PPC: 4.94 },
  primary: { ALP: 32.62, COAL: 33.74, GRN: 2.33, ONP: 0, IND: 0.2, OTH: 0.4, BQ: 7.64, NDP: 17.82, PPC: 4.94 },
  tpp: 49.15,
  holders: CA_PRE_HOLDERS,
  lc: {},
  turnout: 62.6,
};
export const CA_PACK = {
  ...FED_BOOK,
  pre: CA_PRE_2021,
  fundingTax: [
    { id: 'tax.top', label: 'Top income tax rate (33%)', min: 0, max: 6, step: 1, default: 0, unit: 'pts', left: 2, right: 0, help: 'About C$1.2bn a year per point', perUnit: { a: 1.2, g: -0.01, j: -0.4, e: -0.25, grp: { biz: -0.4, wk: -0.2 }, ln: 'tax:income' } },
    { id: 'tax.gst', label: 'GST (5%)', min: 0, max: 2, step: 1, default: 0, unit: 'pts', left: 0, right: 1, help: 'About C$9bn a year per point', perUnit: { a: 9, g: -0.05, j: -1, i: 0.3, e: 0.1, grp: { low: -0.8, ret: -0.5, fam: -0.4 }, ln: 'tax:gst' } },
    { id: 'tax.company', label: 'Corporate tax (15%)', min: 0, max: 4, step: 1, default: 0, unit: 'pts', left: 2, right: 0, help: 'About C$5bn a year per point', perUnit: { a: 5, g: -0.03, j: -1, e: -0.15, grp: { biz: -1.2 }, ln: 'tax:company' } },
  ],
  taxAreas: FED_BOOK.taxAreas.filter((a) => a.id === 'gamblingTax' || a.id === 'motorTax'),
  taxIds: ['gamblingTax', 'motorTax'],
  primary: CA_FED_VOTE_2025, tpp: two(CA_FED_VOTE_2025), lc: {}, government: 'labor' as const, govType: 'majority' as const, regionalName: 'Rural Canada', leaderSince: '2025-03-14',
  branch: {},
  salience: { economy: 10, housing: 8, health: 7, welfare: 4, climate: 4, immigration: 6, crime: 5, transport: 3, defence: 6, education: 3 },
  ministry: MINISTRY_FED,
  departments: [
    { id: 'fin', name: 'Department of Finance Canada', role: 'Treasury', areas: ['gamblingTax', 'motorTax'], cats: ['Tax'], base: 72 },
    { id: 'pco', name: 'Privy Council Office', role: 'Prime Minister', areas: [], cats: ['Democracy and Integrity', 'Indigenous Relations'], base: 66 },
    { id: 'hc', name: 'Health Canada', role: 'Health', areas: [], cats: ['Health'], base: 55 },
    { id: 'esdc', name: 'Employment and Social Development Canada', role: 'Families & Communities', areas: [], cats: ['Families and Communities', 'Education and Skills', 'Workplace and Public Sector'], base: 58 },
    { id: 'infc', name: 'Housing, Infrastructure and Communities Canada', role: 'Housing & Homelessness', areas: [], cats: ['Housing and Planning', 'Transport and Roads'], base: 52 },
    { id: 'ps', name: 'Public Safety Canada', role: 'Police & Counter-terrorism', areas: [], cats: ['Police and Justice'], base: 60 },
    { id: 'eccc', name: 'Environment and Climate Change Canada', role: 'Environment', areas: [], cats: ['Energy and Environment'], base: 58 },
    { id: 'aafc', name: 'Agriculture and Agri-Food Canada', role: 'Agriculture', areas: [], cats: ['Rural Canada'], base: 61 },
  ],
  portfolios: [
    { id: 'health', name: 'Health transfers', base: 54.7, info: 'The Canada Health Transfer to the provinces, and Health Canada.' },
    { id: 'education', name: 'Students and skills', base: 14.0, info: 'Student grants and loans, skills training and the Canada Social Transfer’s share.' },
    { id: 'social', name: 'Benefits for seniors, families and workers', base: 160.0, info: 'Old Age Security and the GIS (about C$80bn), the Canada Child Benefit, Employment Insurance and child care.' },
    { id: 'justice', name: 'Public safety and justice', base: 13.5, info: 'The RCMP, the CBSA, federal prisons and the courts.' },
    { id: 'transport', name: 'Transport and infrastructure', base: 14.0, info: 'Transit and infrastructure funds, VIA Rail and ports.' },
    { id: 'housing', name: 'Housing', base: 9.0, info: 'Build Canada Homes, the Housing Accelerator Fund and CMHC programs.' },
    { id: 'environment', name: 'Environment and climate', base: 6.5, info: 'Environment and Climate Change Canada, Parks Canada and clean-economy tax credits.' },
    { id: 'regional', name: 'Regions and agriculture', base: 5.5, info: 'Regional development agencies and farm programs.' },
    { id: 'interest', name: 'Public debt charges', base: 55.6, info: 'Interest on the federal debt.' },
    { id: 'other', name: 'Defence, Indigenous services and the rest', base: 210.0, info: 'National Defence (rising to 2% of GDP), Indigenous Services, equalization and the rest of government.' },
  ],
  revenue: [
    { id: 'income', name: 'Personal income tax', base: 250.0, info: 'Federal income tax: 14% (from July 2025) to 33%.' },
    { id: 'company', name: 'Corporate income tax', base: 90.0, info: '15% general rate on company profits.' },
    { id: 'gst', name: 'GST', base: 55.0, info: 'The Goods and Services Tax at 5%.' },
    { id: 'ei', name: 'Employment Insurance premiums', base: 31.0, info: 'Paid by workers and employers.' },
    { id: 'otherTax', name: 'Other taxes and duties', base: 30.0, info: 'Customs duties (including counter-tariffs), excise taxes on fuel, alcohol and tobacco.' },
    { id: 'otherRev', name: 'Other revenue', base: 50.0, info: 'Crown corporations, interest and fees.' },
  ],
  gsp: 3100, debtPct: 42, holders: {} as Record<string, string>,
  startingLaws: [
    L('cha', 'Canada Health Act', 'Health', 1984, 'Liberal', 'Public health insurance in every province: universal, comprehensive and free at the point of care.', -54.7, ['h.edOnTime', 'h.elective'], 86, -0.2, 0),
    L('pharmacare', 'Pharmacare Act', 'Health', 2024, 'Liberal', 'Free contraception and diabetes medication, the first step to national pharmacare.', -1.5, ['h.sat'], 66, -0.3, -0.2),
    L('dental', 'Canadian Dental Care Plan', 'Health', 2023, 'Liberal', 'Dental coverage for uninsured Canadians with family incomes under C$90,000.', -4.4, ['h.sat'], 70, -0.4, 0),
    L('childcare', 'Canada Early Learning and Child Care Act', 'Families and Communities', 2024, 'Liberal', 'C$10-a-day child care, funded with the provinces.', -8, ['fam.score'], 68, -0.4, -0.2),
    L('oas', 'Old Age Security Act', 'Families and Communities', 1951, 'Liberal', 'A pension for everyone 65 and over, with the Guaranteed Income Supplement for those on low incomes.', -80, ['ret.inc'], 88, -0.1, 0),
    L('ccb', 'Canada Child Benefit', 'Families and Communities', 2016, 'Liberal', 'A tax-free monthly payment to families, income-tested.', -27, ['fam.score', 'pov.child'], 80, -0.3, 0),
    L('ei', 'Employment Insurance Act', 'Workplace and Public Sector', 1996, 'Liberal', 'Benefits for workers who lose their jobs, and for parental and sickness leave.', -24, ['emp.rate'], 74, -0.1, 0),
    L('firearms', 'Firearms Act (Bill C-21)', 'Police and Justice', 2023, 'Liberal', 'A national freeze on handgun sales and a ban on assault-style weapons, with a buyback.', -0.5, ['cr.violent'], 58, -0.1, -0.4),
    L('elections', 'Canada Elections Act', 'Democracy and Integrity', 2000, 'Liberal', 'First past the post in 343 ridings, fixed election dates and Elections Canada.', -0.6, ['el.turnout', 'el.informal'], 72, 0, 0),
    L('netzero', 'Canadian Net-Zero Emissions Accountability Act', 'Energy and Environment', 2021, 'Liberal', 'Net zero by 2050, with five-year targets. The consumer carbon price was cut to zero in April 2025.', -0.3, ['env.emit'], 55, -0.3, -0.2),
    L('ita', 'Income Tax Act', 'Tax', 1971, 'Liberal', 'Federal income tax from 14% to 33%; the lowest rate cut in July 2025.', 250, ['biz.score'], 40, 0, 0, { area: 'income' }),
    L('gst', 'Excise Tax Act (GST)', 'Tax', 1991, 'Progressive Conservative', 'The Goods and Services Tax at 5% since 2008.', 55, ['home.own'], 38, 0.1, 0, { area: 'gst' }),
  ] as StartingLaw[],
  inPlay: ['ALP', 'LIB', 'NDP', 'BQ', 'GRN', 'PPC', 'IND'],
  economy: { unemployment: 6.6, inflation: 2.2, cashRate: 2.25, growth: 1.1, wages: 3.3, budget: -2.5 },
  turnout: 68.7,
  leaders: CA_FED_LEADERS,
};

// ================================================================ the jurisdictions
/** A legislature's place in the game's tables (JURISDICTIONS.caprov is filled with it). */
export function caProvJur(code: CaProv): Partial<Jurisdiction> {
  const P = CA_LEGIS[code];
  return {
    code, short: P.name, name: P.name, street: P.street, commission: P.commission, commissionShort: P.commission, house: P.houseShort,
    baseYear: +P.base.slice(0, 4), baseElection: P.base, baseLabel: `${P.base.slice(0, 4)} provincial election`, govSince: P.govSince, upperSince: [P.base, P.base],
    gdp: P.gdp, budgetBase: P.budget,
  };
}
export const caProvNext = (code: CaProv) => CA_LEGIS[code].next;
/** The parties of a parliament: the federal ones, or a province's. */
export const caPartiesFor = (code: CaProv | 'fed') => (code === 'fed' ? CA_FED_PARTIES : CA_LEGIS[code].parties);
export const CA_SOURCES = 'Elections Canada; Élections Québec; provincial chief electoral officers; Wikipedia (members and results, December 2026); Open North Represent (riding boundaries).';
