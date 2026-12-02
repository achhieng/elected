// New Zealand: the House of Representatives in Wellington, elected by mixed-member proportional
// representation (MMP). Every voter has two votes: an electorate vote, won first past the post in
// 72 electorates (65 general and 7 Māori), and a party vote that decides each party's share of the
// 120 seats by the Sainte-Laguë method. A party needs 5% of the party vote or one electorate to
// share in the list seats; a party that wins more electorates than its share keeps them, and the
// House grows (an overhang). One house, three-year terms, no fixed election date.
//
// Sources: Electoral Commission 2023 official results (party vote by electorate, electorate status);
// Treasury, Budget 2025 (core Crown revenue and expenses); the statutes named below.
import type { Party, Faction } from './parties';
import type { StartingLaw } from './australia';
import { build, common, L, type Spec } from './smallStates';

const f = (id: string, name: string, econ: number, social: number, share: number, color?: string): Faction => ({ id, name, econ, social, share, ...(color ? { color } : {}) });

/** The parties in the 54th Parliament (and those polling outside it). Ids reuse the game's blocs:
 *  Labour is ALP, National is LIB (the main party of the right), NZ First is ONP; ACT, Te Pāti
 *  Māori and The Opportunity Party are polled as series of their own. */
export const NZ_PARTIES: Party[] = [
  {
    id: 'ALP', name: 'New Zealand Labour Party', short: 'Labour', color: '#d82c20', bloc: 'labor', founded: 1916, econ: -3, social: -3,
    blurb: 'The Centre-Left party of Michael Joseph Savage, Norman Kirk and Helen Clark, in opposition since losing the 2023 election.',
    factions: [f('unaligned', 'Unaligned Labour', -3, -3, 0.15, '#3a3a3a'), f('left', 'Labour Left', -5.5, -5, 0.4, '#ff3b5c'), f('centre', 'Labour Centrists', -1.5, -1.5, 0.45, '#9e1b14')],
    issues: { economy: 0.4, health: 0.9, education: 0.7, climate: 0.6, housing: 0.8, immigration: 0.2, crime: 0.3, defence: 0.2, transport: 0.4, welfare: 0.6 },
  },
  {
    id: 'LIB', name: 'New Zealand National Party', short: 'National', color: '#00529f', bloc: 'coalition', founded: 1936, econ: 4, social: 2,
    blurb: 'The main party of the Centre-Right, leading a three-party coalition government with ACT and New Zealand First since 2023.',
    factions: [f('unaligned', 'Unaligned National', 4, 2, 0.15, '#3a3a3a'), f('blue', 'Lib\u2060erals', 3, -1, 0.42, '#3d8fd9'), f('cons', 'Conservatives', 5.5, 5, 0.43, '#0b2d5c')],
    issues: { economy: 0.9, health: 0.5, education: 0.5, climate: 0.2, housing: 0.5, immigration: 0.4, crime: 0.8, defence: 0.5, transport: 0.6, welfare: -0.2 },
  },
  {
    id: 'GRN', name: 'Green Party of Aotearoa New Zealand', short: 'Greens', color: '#098137', bloc: 'greens', founded: 1990, econ: -6, social: -7,
    blurb: 'Te Rōpū Kākāriki: environmental and progressive, holding three Auckland and Wellington electorates.',
    factions: [f('unaligned', 'Unaligned Greens', -6, -7, 0.2, '#3a3a3a'), f('prag', 'Pragmatists', -4, -6, 0.4, '#5cc46a'), f('act', 'Activists', -8, -8, 0.4, '#05551f')],
    issues: { economy: -0.2, health: 0.7, education: 0.6, climate: 1, housing: 0.9, immigration: 0.6, crime: -0.2, defence: -0.5, transport: 0.7, welfare: 0.9 },
  },
  {
    id: 'ACTNZ', name: 'ACT New Zealand', short: 'ACT', color: '#f2c80f', bloc: 'right', founded: 1994, econ: 8, social: -1, ownPoll: true,
    blurb: 'The free-market liberal party of Epsom and Tāmaki, a partner in the coalition government since 2023.',
    factions: [f('unaligned', 'Classical Liberals', 7, -1, 0.6, '#c79a00'), f('liberty', 'Libertarians', 9, -4, 0.4, '#7a5c00')],
    issues: { economy: 1, health: 0.2, education: 0.5, climate: -0.3, housing: 0.6, immigration: 0.3, crime: 0.8, defence: 0.4, transport: 0.4, welfare: -0.7 },
  },
  {
    id: 'ONP', name: 'New Zealand First', short: 'NZ First', color: '#2b2b2b', bloc: 'right', founded: 1993, econ: 0, social: 6,
    blurb: "Winston Peters's populist party of the regions and older voters, a partner in the coalition government since 2023.",
    factions: [f('unaligned', 'Conservatives', 2, 6, 0.55, '#555555'), f('populist', 'Populists', -1, 7, 0.45, '#1a1a1a')],
    issues: { economy: 0.5, health: 0.6, education: 0.3, climate: -0.4, housing: 0.4, immigration: -0.8, crime: 0.8, defence: 0.6, transport: 0.6, welfare: 0.3 },
  },
  {
    id: 'TPM', name: 'Te Pāti Māori', short: 'Te Pāti Māori', color: '#b5561f', bloc: 'other', founded: 2004, econ: -6, social: -5, ownPoll: true,
    blurb: 'The Māori Party: kaupapa Māori and tino rangatiratanga, holding six of the seven Māori electorates.',
    factions: [f('unaligned', 'Kaupapa Māori', -6, -5, 1, '#7a3412')],
    issues: { economy: 0, health: 0.9, education: 0.7, climate: 0.6, housing: 0.9, immigration: 0.2, crime: -0.3, defence: -0.4, transport: 0.2, welfare: 0.9 },
  },
  {
    id: 'TOPNZ', name: 'The Opportunity Party', short: 'TOP', color: '#2bbfae', bloc: 'centre', founded: 2016, econ: -1, social: -4, ownPoll: true,
    blurb: 'An evidence-first centrist party: a land tax, a universal basic income and a fairer go for young voters.',
    factions: [f('unaligned', 'Opportunity', -1, -4, 1, '#178c80')],
    issues: { economy: 0.5, health: 0.4, education: 0.6, climate: 0.8, housing: 0.9, immigration: 0.5, crime: 0, defence: 0, transport: 0.4, welfare: 0.5 },
  },
  {
    id: 'NZL', name: 'NZ Loyal', short: 'Loyal', color: '#5a3f8f', bloc: 'right', founded: 2023, econ: 3, social: 8, ownPoll: true,
    blurb: 'A protest party born of the pandemic mandates, strongest in the rural North Island.',
    factions: [f('unaligned', 'Loyalists', 3, 8, 1, '#3a2a60')],
    issues: { economy: 0.2, health: -0.3, education: 0.1, climate: -0.8, housing: 0.2, immigration: -0.6, crime: 0.4, defence: 0.2, transport: 0.1, welfare: 0 },
  },
];

/** 2023 party vote (Electoral Commission). National 38.06, Labour 26.91, Greens 11.60, ACT 8.64,
 *  NZ First 6.08, Te Pāti Māori 3.08, TOP 2.22, NZ Loyal 1.20, others 2.21. */
// (no party vote for independents: the electorate-only independent vote sits with Others)
export const NZ_PARTY_VOTE_2023 = { COAL: 38.06, ALP: 26.91, GRN: 11.6, ONP: 6.08, IND: 0, OTH: 2.81, ACTNZ: 8.64, TPM: 3.08, TOPNZ: 2.22, NZL: 1.2 };
/** The left bloc's share of the two blocs' party vote in 2023 (Labour, Greens and Te Pāti Māori
 *  against National, ACT and NZ First). */
export const NZ_BLOC_2023 = 44.07;

const NZ_SPEC: Spec = {
  key: 'nz', regional: 'Regions',
  words: [
    [/Build the Western Harbour Tunnel and M6 stage 2 sooner/g, 'Build the Auckland second harbour crossing sooner'],
    [/Commit to Metro extensions to Macarthur and Tallawong–St Marys/g, 'Commit to light rail to the airport and the North-West busway'],
    [/Western Sydney Airport line/g, 'airport line'],
    [/Sydney Metro/g, 'the City Rail Link'],
    [/Metro West/g, 'Auckland light rail'],
    [/Homes NSW/g, 'Kāinga Ora'],
    [/TAFE NSW/g, 'the polytechnics'],
    [/Service NSW/g, 'the Department of Internal Affairs'],
    [/icare scheme reforms for psychological injury passed in 2025/g, 'ACC cover for work-related mental injury, as extended in 2025'],
    [/NSW Health/g, 'Health New Zealand'],
    [/NSW Police/g, 'New Zealand Police'],
    [/Transport for NSW/g, 'the NZ Transport Agency'],
    [/Newcastle/g, 'Hamilton'],
    [/Wollongong/g, 'Tauranga'],
    [/Illawarra/g, 'the Bay of Plenty'],
    [/Central Coast/g, 'Kāpiti'],
    [/Hunter/g, 'the Waikato'],
    [/Eraring/g, 'Huntly'],
    [/Great Koala National Park/g, 'new marine reserves'],
    [/Net Zero Future Act/g, 'Zero Carbon Act'],
    [/Regional NSW/g, 'Regions'],
    // Australian parties, groups and institutions with New Zealand counterparts
    [/Labor Left/g, 'Labour Left'],
    [/Moderate Liberals/g, 'National Liberals'],
    [/\bNationals\b/g, 'Federated Farmers'],
    [/Regional Australians/g, 'Regional New Zealanders'],
    [/One Nation/g, 'NZ First'],
    [/\bNRMA\b/g, 'the AA'],
    [/Fee-free TAFE in priority courses with the Commonwealth/g, 'Fees-free polytechnic study in priority courses'],
    [/Rebuild TAFE: 70% of skills funding to TAFE/g, 'Rebuild the polytechnics: 70% of skills funding to public providers'],
    [/TAFE And Skills/g, 'Polytechnics And Skills'],
    [/TAFE funding/g, 'Polytechnic funding'],
    [/\bTAFE\b/g, 'polytechnic'],
    [/Being negotiated with the Commonwealth/g, 'Under review by the Ministry'],
    [/with the Commonwealth/g, 'with the Crown'],
    [/outside the NDIS/g, 'outside Whaikaha disability support'],
    [/\bNDIS\b/g, 'disability support'],
    [/among the best paid in Australia/g, 'among the best paid in the OECD'],
    [/(?<![-\w])Australians?\b/g, 'New Zealanders'],
    [/Aboriginal and Torres Strait Islander/g, 'Māori'],
    [/Aboriginal/g, 'Māori'],
    [/Closing the Gap/g, 'Māori wellbeing targets'],
    [/the Premier/g, 'the Prime Minister'],
    [/Premier/g, 'Prime Minister'],
    [/Legislative Assembly/g, 'House of Representatives'],
    [/stamp duty/g, 'bright-line tax'],
    [/payroll tax/g, 'company tax'],
    [/pokies/g, 'pokies'],
    [/\$(\d)/g, 'NZ$$$1'],
    ...common('Auckland', 'New Zealand', 'NZ'),
  ],
  now: {
    'Opal fares with a $50 weekly cap': 'Half-price fares for under-25s ended in 2024',
    'Metro West and the Western Sydney Airport line under construction': 'City Rail Link opening in 2026',
    'Metro West and Western Sydney Airport line under construction': 'City Rail Link opening in 2026',
    '50% below 2005 by 2030, 70% by 2035, net zero by 2050': 'Net zero long-lived gases by 2050 (Zero Carbon Act)',
    'Eraring kept open to 2027, possibly 2029': 'Huntly kept running as backup into the 2030s',
    '128 councils': '78 local councils',
    'Banned since May 2025: landlords need a reason': 'No-cause terminations restored in 2025',
    'Treaty commissioners consulting communities': 'The Treaty Principles Bill was voted down in April 2025',
    'Funded through the Parliament since 2023': 'The Serious Fraud Office and the Auditor-General; no anti-corruption commission',
    'Housing Delivery Authority fast-tracks large projects': 'The Fast-track Approvals Act 2024 fast-tracks large projects',
  },
  taxHelp: {
    'gamblingTax.rate': 'Gaming machine duty: 20% of profits',
    'motorTax.rego': 'Vehicle registration and road user charges',
  },
  taxScale: { payrollTax: 0, transferDuty: 0, landTax: 0, gamblingTax: 0.12, royalties: 0, motorTax: 0.5 },
  payroll: 0.6, land: 0, pokies: 0.03,
};
const NZ_X = build(NZ_SPEC);
// the NSW categories, in New Zealand's words
const CAT: Record<string, string> = { 'Aboriginal Affairs': 'Māori Development', 'Gaming and Racing': 'Gambling and Racing' };
const recat = (c: string) => CAT[c] ?? c;

export const NZ_PACK = {
  ...NZ_X,
  categories: NZ_X.categories.map(recat),
  catalogue: NZ_X.catalogue.map((p) => ({ ...p, cat: recat(p.cat) })),
  // national taxes rather than state ones: the top income tax rate, GST and company tax
  fundingTax: [
    { id: 'tax.top', label: 'Top income tax rate (39%)', min: 0, max: 6, step: 1, default: 0, unit: 'pts', left: 2, right: 0, help: 'About NZ$0.35bn a year per point', perUnit: { a: 0.35, g: -0.01, j: -0.4, e: -0.25, grp: { biz: -0.4, wk: -0.2 }, ln: 'tax:income' } },
    { id: 'tax.gst', label: 'GST (15%)', min: 0, max: 3, step: 0.5, default: 0, unit: 'pts', left: 0, right: 1, help: 'About NZ$1.9bn a year per point', perUnit: { a: 1.9, g: -0.05, j: -1, i: 0.3, e: 0.1, grp: { low: -0.8, ret: -0.5, fam: -0.4 }, ln: 'tax:gst' } },
    { id: 'tax.company', label: 'Company tax (28%)', min: 0, max: 4, step: 1, default: 0, unit: 'pts', left: 2, right: 0, help: 'About NZ$0.65bn a year per point', perUnit: { a: 0.65, g: -0.03, j: -1, e: -0.15, grp: { biz: -1.2 }, ln: 'tax:company' } },
  ],
  taxAreas: NZ_X.taxAreas.filter((a) => a.id === 'gamblingTax' || a.id === 'motorTax'),
  taxIds: ['gamblingTax', 'motorTax'],
  primary: NZ_PARTY_VOTE_2023, tpp: NZ_BLOC_2023, lc: {}, government: 'coalition' as const, govType: 'majority' as const, regionalName: 'Regions', leaderSince: '2023-11-27',
  branch: {},
  salience: { economy: 9, housing: 7, health: 8, welfare: 5, climate: 5, immigration: 4, crime: 6, transport: 5, defence: 2, education: 6 },
  ministry: ['Treasury', 'Health', 'Education', 'Transport', 'Police', 'Attorney-General', 'Housing', 'Social Development', 'Economic Development', 'Energy', 'Environment', 'Regional Development', 'Agriculture', 'Defence', 'Foreign Affairs', 'Immigration', 'Māori Development', 'Workplace Relations', 'Local Government', 'Climate Change'],
  departments: [
    { id: 'nzTreasury', name: 'The Treasury', role: 'Treasury', areas: ['gamblingTax', 'motorTax'], cats: ['Tax'], base: 72 },
    { id: 'dpmc', name: 'Department of the Prime Minister and Cabinet', role: 'Prime Minister', areas: [], cats: ['Democracy and Integrity', 'Māori Development'], base: 66 },
    { id: 'hnz', name: 'Health New Zealand Te Whatu Ora', role: 'Health', areas: [], cats: ['Health'], base: 48 },
    { id: 'moe', name: 'Ministry of Education', role: 'Education', areas: [], cats: ['Education and Skills'], base: 60 },
    { id: 'nzta', name: 'NZ Transport Agency Waka Kotahi', role: 'Transport', areas: [], cats: ['Transport and Roads'], base: 57 },
    { id: 'police', name: 'New Zealand Police', role: 'Police', areas: [], cats: ['Police and Justice'], base: 60 },
    { id: 'moj', name: 'Ministry of Justice', role: 'Attorney-General', areas: [], cats: ['Police and Justice', 'Gambling and Racing'], base: 58 },
    { id: 'hud', name: 'Ministry of Housing and Urban Development', role: 'Housing', areas: [], cats: ['Housing and Planning'], base: 50 },
    { id: 'msd', name: 'Ministry of Social Development', role: 'Social Development', areas: [], cats: ['Families and Communities'], base: 59 },
    { id: 'mbie', name: 'Ministry of Business, Innovation and Employment', role: 'Economic Development', areas: [], cats: ['Workplace and Public Sector'], base: 56 },
    { id: 'mfe', name: 'Ministry for the Environment', role: 'Environment', areas: [], cats: ['Energy and Environment'], base: 58 },
    { id: 'mpi', name: 'Ministry for Primary Industries', role: 'Agriculture', areas: [], cats: ['Regions'], base: 61 },
  ],
  portfolios: [
    { id: 'health', name: 'Health', base: 30.5, info: 'Health New Zealand: public hospitals, primary care, Pharmac and mental health.' },
    { id: 'education', name: 'Education', base: 19.5, info: 'State and integrated schools, early childhood education, universities and polytechnics.' },
    { id: 'social', name: 'Social security and welfare', base: 46.0, info: 'NZ Super (about NZ$24bn), Jobseeker, Working for Families and the accommodation supplement.' },
    { id: 'justice', name: 'Law and order', base: 6.6, info: 'New Zealand Police, the courts, Corrections and youth justice.' },
    { id: 'transport', name: 'Transport', base: 4.6, info: 'The Crown’s share of roads and rail on top of the National Land Transport Fund.' },
    { id: 'housing', name: 'Housing', base: 3.3, info: 'Kāinga Ora, public housing places and emergency housing.' },
    { id: 'environment', name: 'Environment and climate', base: 2.0, info: 'The Ministry for the Environment, the Department of Conservation and the emissions trading scheme.' },
    { id: 'regional', name: 'Regions and primary industries', base: 2.4, info: 'The Regional Infrastructure Fund, biosecurity and the Ministry for Primary Industries.' },
    { id: 'interest', name: 'Finance costs', base: 9.1, info: 'Interest on the Crown’s debt.' },
    { id: 'other', name: 'Defence, foreign affairs and core government', base: 25.0, info: 'The NZ Defence Force, foreign affairs and trade, ACC and the rest of core government.' },
  ],
  revenue: [
    { id: 'income', name: 'Individual income tax', base: 61.0, info: 'PAYE and tax on other income: 10.5% to 39%.' },
    { id: 'gst', name: 'GST', base: 27.5, info: 'Goods and services tax at 15%.' },
    { id: 'company', name: 'Company tax', base: 18.5, info: '28% of company profits.' },
    { id: 'otherTax', name: 'Other taxes', base: 9.8, info: 'Resident withholding tax, excise on fuel, alcohol and tobacco, and customs duty.' },
    { id: 'gambling', name: 'Gambling duties', base: 0.3, info: 'Duties on casinos, lotteries and gaming machines.' },
    { id: 'motor', name: 'Road user charges and registration', base: 2.6, info: 'Mostly passed on to the National Land Transport Fund.' },
    { id: 'sales', name: 'Sales of goods and services', base: 4.0, info: 'Fees, charges and Crown entity sales.' },
    { id: 'otherRev', name: 'Interest, dividends and other revenue', base: 16.0, info: 'ACC levies, interest and dividends from state-owned enterprises.' },
  ],
  gsp: 430, debtPct: 43, holders: {} as Record<string, string>,
  startingLaws: [
    L('paeOra', 'Pae Ora (Healthy Futures) Act', 'Health', 2022, 'Labour', 'One national health service, Health New Zealand, in place of the twenty district health boards.', -30, ['h.edOnTime', 'h.elective'], 62, -0.3, 0),
    L('eolc', 'End of Life Choice Act', 'Health', 2019, 'Conscience vote', 'Assisted dying for the terminally ill, approved at the 2020 referendum.', -0.02, ['h.sat'], 65, 0, -0.5),
    L('educationTraining', 'Education and Training Act', 'Education and Skills', 2020, 'Labour', 'Free state schooling to age 19, with a fees-free first year of tertiary study.', -19, ['ed.score', 'ed.y12'], 82, -0.2, 0),
    L('rtaNz', 'Residential Tenancies Act', 'Housing and Planning', 1986, 'Labour', 'Renters’ rights; no-cause terminations restored in 2025 after a ban from 2021.', 0, ['rent.afford'], 58, 0, 0),
    L('rma', 'Resource Management Act', 'Housing and Planning', 1991, 'National', 'Planning and consents for land, water and building, being replaced by two new laws.', -0.4, ['housing.supply'], 38, 0, 0),
    L('fastTrack', 'Fast-track Approvals Act', 'Housing and Planning', 2024, 'National', 'Lets ministers fast-track big infrastructure, housing and mining projects.', -0.1, ['housing.supply', 'biz.score'], 46, 0.5, 0.2),
    L('ltma', 'Land Transport Management Act', 'Transport and Roads', 2003, 'Labour', 'The National Land Transport Fund, with Roads of National Significance back since 2024.', -4.6, ['inf.congestion', 'inf.score'], 70, 0, 0),
    L('crimesAct', 'Crimes Act', 'Police and Justice', 1961, 'National', 'New Zealand’s main criminal law, with three strikes restored in 2025.', 0, ['cr.rate'], 78, 0.1, 0.3),
    L('policing', 'Policing Act', 'Police and Justice', 2008, 'Labour', 'New Zealand Police: about 10,500 sworn officers.', -2.8, ['cr.property', 'cr.violent'], 80, 0, 0.2),
    L('fvNz', 'Family Violence Act', 'Police and Justice', 2018, 'Labour', 'Protection orders and police safety orders against family violence.', -0.2, ['cr.fdv'], 86, 0, 0),
    L('gamblingNz', 'Gambling Act', 'Gambling and Racing', 2003, 'Labour', 'Pokies in pubs and clubs, with profits returned to the community through trusts.', 0.3, ['cr.rate'], 52, 0, 0.2),
    L('electoralNz', 'Electoral Act', 'Democracy and Integrity', 1993, 'National', 'MMP: 120 seats, the 5% threshold, the one-electorate rule and the Māori electorates.', -0.1, ['el.turnout', 'el.informal'], 74, 0, 0),
    L('treatyAct', 'Treaty of Waitangi Act', 'Māori Development', 1975, 'Labour', 'The Waitangi Tribunal hears claims against the Crown under Te Tiriti.', -0.3, ['dem.trustParl'], 60, -0.2, -0.3),
    L('zeroCarbon', 'Climate Change Response (Zero Carbon) Amendment Act', 'Energy and Environment', 2019, 'Labour', 'Net zero long-lived greenhouse gases by 2050, with the Climate Change Commission.', -0.2, ['env.emit'], 64, -0.3, -0.2),
    L('incomeTax', 'Income Tax Act', 'Tax', 2007, 'Labour', 'Rates from 10.5% to 39%, with bracket thresholds raised in 2024.', 61, ['biz.score'], 40, 0, 0, { area: 'income' }),
    L('gstAct', 'Goods and Services Tax Act', 'Tax', 1985, 'Labour', 'GST at 15% on almost everything, since 2010.', 27.5, ['home.own'], 42, 0.1, 0, { area: 'gst' }),
    L('nzSuper', 'New Zealand Superannuation and Retirement Income Act', 'Families and Communities', 2001, 'Labour', 'NZ Super for everyone from 65, whatever their means.', -24, ['ret.inc'], 84, -0.1, 0),
  ] as StartingLaw[],
  inPlay: ['ALP', 'LIB', 'GRN', 'ACTNZ', 'ONP', 'TPM', 'TOPNZ', 'NZL', 'IND'],
  economy: { unemployment: 5.1, inflation: 2.2, cashRate: 4.25, growth: 0.6, wages: 3.6, budget: -2.4 },
  turnout: 78.2,
};
