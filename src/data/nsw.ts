// New South Wales: the state's Parliament, parties, Budget, laws and policies. Used when a game
// is set in Macquarie Street rather than Canberra (see engine/jurisdiction.ts).
//
// Sources: NSW Electoral Commission 2023 results (Legislative Assembly district results and the
// Legislative Council count), NSW Budget 2025–26 papers, and the statutes named below.
import type { CatPolicy, CatOption, CatFx } from './catalogue';
import type { PolicyArea, Provision } from './policies';
import type { Party } from './parties';
import type { StartingLaw } from './australia';

const now = (label: string): CatOption => ({ label });
const cl = (x: number) => Math.max(-1, Math.min(1, x));

// ---------------------------------------------------------------- the 2023 election
/** 2023 NSW Legislative Assembly primary vote by bloc (NSWEC). */
export const NSW_PRIMARY_2023 = { ALP: 36.97, COAL: 35.37, GRN: 9.7, ONP: 1.8, IND: 8.34, OTH: 7.82 };
export const NSW_TPP_2023 = 54.27;

/** Legislative Council after the 2023 election (42 members), and the class elected in 2023 (continuing to 2031). */
export const NSW_LC: Record<string, Record<string, number>> = { NSW: { ALP: 15, LIB: 10, NAT: 5, GRN: 4, ONP: 3, SFF: 2, LCA: 1, LBT: 1, AJP: 1 } };
export const NSW_LC_CONTINUING: Record<string, Record<string, number>> = { NSW: { ALP: 8, LIB: 5, NAT: 2, GRN: 2, ONP: 1, LCA: 1, LBT: 1, SFF: 1 } };

export const NSW_SAP: Party = {
  id: 'SAP', name: 'Sustainable Australia Party', short: 'Sustainable Aus', color: '#2f8f83', bloc: 'other', founded: 2010, econ: 0, social: 1,
  blurb: 'Calls for lower immigration, slower development and an end to overdevelopment in Sydney.',
  factions: [{ id: 'unaligned', name: 'Unaligned', econ: 0, social: 1, share: 1 }],
  issues: { economy: 0, health: 0.3, education: 0.3, climate: 0.4, housing: 0.6, immigration: -0.8, crime: 0.2, defence: 0, transport: 0.4, welfare: 0.1 },
};

/** How voters weigh issues in state politics (defence and immigration are federal matters). */
export const NSW_SALIENCE = { economy: 8, housing: 9, health: 8, welfare: 4, climate: 4, immigration: 2, crime: 6, transport: 6, defence: 1, education: 6 };

// ---------------------------------------------------------------- the ministry
export const NSW_MINISTRY = [
  'Treasury', 'Finance', 'Health', 'Education & Early Learning', 'Transport', 'Police & Counter-terrorism', 'Attorney-General', 'Housing & Homelessness',
  'Planning & Public Spaces', 'Energy & Climate Change', 'Environment', 'Regional NSW', 'Agriculture', 'Roads', 'Families & Communities', 'Mental Health',
  'Skills, TAFE & Tertiary Education', 'Water', 'Industry & Trade', 'Aboriginal Affairs & Treaty',
];

/** Agencies whose performance the public judges (the minister responsible and the policy areas they run). */
export const NSW_DEPARTMENTS: { id: string; name: string; role: string; areas: string[]; cats: string[]; base: number }[] = [
  { id: 'nswTreasury', name: 'NSW Treasury', role: 'Treasury', areas: ['payrollTax', 'transferDuty', 'landTax', 'gamblingTax', 'royalties', 'motorTax'], cats: ['Tax'], base: 70 },
  { id: 'premiers', name: "The Premier's Department and The Cabinet Office", role: 'Prime Minister', areas: [], cats: ['Democracy and Integrity', 'Aboriginal Affairs'], base: 66 },
  { id: 'nswHealth', name: 'NSW Health', role: 'Health', areas: [], cats: ['Health'], base: 60 },
  { id: 'nswEducation', name: 'Department of Education', role: 'Education & Early Learning', areas: [], cats: ['Education and Skills'], base: 63 },
  { id: 'tfnsw', name: 'Transport for NSW', role: 'Transport', areas: [], cats: ['Transport and Roads'], base: 58 },
  { id: 'police', name: 'NSW Police Force', role: 'Police & Counter-terrorism', areas: [], cats: ['Police and Justice'], base: 64 },
  { id: 'dcj', name: 'Communities and Justice', role: 'Attorney-General', areas: [], cats: ['Police and Justice', 'Families and Communities'], base: 57 },
  { id: 'homesNsw', name: 'Homes NSW', role: 'Housing & Homelessness', areas: [], cats: ['Housing and Planning'], base: 52 },
  { id: 'planning', name: 'Planning, Housing and Infrastructure', role: 'Planning & Public Spaces', areas: [], cats: ['Housing and Planning'], base: 56 },
  { id: 'dcceew', name: 'Climate Change, Energy, the Environment and Water', role: 'Energy & Climate Change', areas: [], cats: ['Energy and Environment'], base: 60 },
  { id: 'dpird', name: 'Primary Industries and Regional Development', role: 'Regional NSW', areas: [], cats: ['Regional NSW'], base: 61 },
  { id: 'customer', name: 'Customer Service', role: 'Finance', areas: [], cats: ['Workplace and Public Sector', 'Gaming and Racing'], base: 64 },
];

// ---------------------------------------------------------------- the Budget
/** General government expenses by sector, 2025–26 ($bn). Total about $136.9bn. */
export const NSW_PORTFOLIOS: { id: string; name: string; base: number; info: string }[] = [
  { id: 'health', name: 'Health', base: 37, info: 'Public hospitals, NSW Ambulance, mental health services and the Local Health Districts.' },
  { id: 'education', name: 'Education and skills', base: 25.5, info: 'Public schools, TAFE NSW, preschools and funding for non-government schools.' },
  { id: 'transport', name: 'Transport and roads', base: 21, info: 'Trains, Metro, buses, ferries and light rail, roads, and toll relief.' },
  { id: 'justice', name: 'Police and justice', base: 15.5, info: 'The NSW Police Force, courts, prisons, youth justice and fire and emergency services.' },
  { id: 'social', name: 'Families, communities and disability', base: 9.5, info: 'Child protection and out-of-home care, domestic violence services, disability and concessions.' },
  { id: 'housing', name: 'Housing and homelessness', base: 4, info: 'Homes NSW, social and affordable housing, and homelessness services.' },
  { id: 'environment', name: 'Energy, climate and environment', base: 4.4, info: 'National parks, the EPA, energy rebates, Renewable Energy Zones and water.' },
  { id: 'regional', name: 'Regional NSW and agriculture', base: 3.2, info: 'Primary industries, biosecurity, drought support and regional development.' },
  { id: 'interest', name: 'Interest on debt', base: 8.5, info: 'Interest on the state’s borrowings through TCorp.' },
  { id: 'other', name: 'Premier, Cabinet and other', base: 8.3, info: 'The Premier’s Department, Treasury, Customer Service, Planning, sport, arts and grants to councils.' },
];

/** Revenue, 2025–26 ($bn). Total about $133.5bn. */
export const NSW_REVENUE: { id: string; name: string; base: number; info: string }[] = [
  { id: 'gst', name: 'GST payments from the Commonwealth', base: 25, info: 'NSW’s share of the GST pool, set by the Commonwealth Grants Commission.' },
  { id: 'grants', name: 'Other Commonwealth grants', base: 33.5, info: 'Hospital, schools, disability, housing and infrastructure funding from Canberra.' },
  { id: 'payroll', name: 'Payroll tax', base: 14.6, info: '5.45% of wages paid by employers with payrolls over $1.2 million.' },
  { id: 'duty', name: 'Transfer duty', base: 11.2, info: 'Stamp duty on property sales. First home buyers pay none up to $800,000.' },
  { id: 'land', name: 'Land tax', base: 7.1, info: '1.6% of land value above the threshold, 2% above the premium threshold. Homes are exempt.' },
  { id: 'gambling', name: 'Gambling and betting taxes', base: 4, info: 'Poker machine taxes on clubs and hotels, the casino, lotteries and the betting tax.' },
  { id: 'motor', name: 'Motor vehicle taxes', base: 3.6, info: 'Registration and motor vehicle weight tax.' },
  { id: 'insurance', name: 'Insurance duties', base: 3.4, info: 'Duty on general insurance premiums and the emergency services levy.' },
  { id: 'otherTax', name: 'Other taxes', base: 3.3, info: 'Parking space levy, health insurance levy and other duties.' },
  { id: 'royalties', name: 'Mining royalties', base: 2.9, info: 'Mostly coal, at 8.2% to 10.8% of value.' },
  { id: 'sales', name: 'Sales of goods and services', base: 9.4, info: 'Fees, fares, charges and rents.' },
  { id: 'otherRev', name: 'Interest, dividends and other revenue', base: 15.5, info: 'Returns from state-owned corporations, fines and other income.' },
];
export const NSW_GSP = 790;
export const NSW_DEBT_PCT = 19.6;

const SPEND_FX: Record<string, { grp: CatFx['grp']; x?: Record<string, number>; set?: CatFx['set']; name: string; econ: number }> = {
  health: { name: 'Health', grp: { fam: 0.06, ret: 0.08 }, x: { 'h.edOnTime': 0.4, 'h.elective': -0.6 }, econ: -0.015 },
  education: { name: 'Education and skills', grp: { fam: 0.09, yng: 0.06 }, x: { 'ed.score': 0.5 }, econ: -0.015 },
  transport: { name: 'Transport and roads', grp: { wk: 0.04, reg: 0.02 }, x: { 'inf.congestion': -0.15, 'inf.score': 0.3 }, econ: -0.005 },
  justice: { name: 'Police and justice', grp: { fam: 0.02, ret: 0.02 }, x: { 'cr.property': -8 }, econ: 0.01 },
  social: { name: 'Families, communities and disability', grp: { low: 0.1, fam: 0.04 }, x: { 'pov.child': -0.1 }, econ: -0.02 },
  housing: { name: 'Housing and homelessness', grp: { rnt: 0.08, low: 0.05 }, x: { 'homeless.total': -0.4 }, econ: -0.02 },
  environment: { name: 'Energy, climate and environment', grp: { yng: 0.04 }, x: { 'env.renew': 0.04 }, econ: -0.02 },
  regional: { name: 'Regional NSW and agriculture', grp: { reg: 0.12 }, econ: 0 },
  other: { name: 'Premier, Cabinet and other', grp: { wk: 0.02 }, econ: -0.005 },
};
export const NSW_SPEND_FX = SPEND_FX;
export const NSW_CUTS: [string, number, CatFx][] = [
  ['health', 15, { grp: { fam: -0.06, ret: -0.08 }, x: { 'h.edOnTime': -0.4, 'h.elective': 0.6 } }],
  ['education', 15, { grp: { fam: -0.09, yng: -0.06 }, x: { 'ed.score': -0.5 } }],
  ['transport', 25, { grp: { wk: -0.04, reg: -0.02 }, x: { 'inf.congestion': 0.15 } }],
  ['justice', 15, { grp: { fam: -0.02 }, x: { 'cr.property': 8 } }],
  ['social', 15, { grp: { low: -0.1, fam: -0.04 } }],
  ['housing', 30, { grp: { rnt: -0.08, low: -0.05 }, x: { 'homeless.total': 0.4 } }],
  ['environment', 40, { grp: { yng: -0.04 } }],
  ['regional', 40, { grp: { reg: -0.12 } }],
  ['other', 30, { grp: { wk: -0.02 } }],
];
/** Revenue levers on the "Paying For It" page. */
export const NSW_FUNDING_TAX: Provision[] = [
  { id: 'tax.payroll', label: 'Payroll tax rate', min: 0, max: 1, step: 0.25, default: 0, unit: 'pts', left: 0.25, right: 0, help: 'About $2.7bn a year per point', perUnit: { a: 2.7, g: -0.03, j: -4, e: -0.12, grp: { biz: -1.2, wk: -0.2 }, ln: 'tax:payroll' } },
  { id: 'tax.land', label: 'Land tax rate', min: 0, max: 0.6, step: 0.1, default: 0, unit: 'pts', left: 0.2, right: 0, help: 'About $4bn a year per point', perUnit: { a: 4, e: -0.15, grp: { biz: -0.6, rnt: -0.3, ret: -0.3 }, ln: 'tax:land' } },
  { id: 'tax.pokies', label: 'Poker machine tax', min: 0, max: 5, step: 1, default: 0, unit: 'pts', left: 2, right: 0, help: 'About $0.13bn a year per point', perUnit: { a: 0.13, e: -0.05, s: -0.05, grp: { biz: -0.08 }, ln: 'tax:gambling' } },
  { id: 'tax.coal', label: 'Coal royalties', min: 0, max: 3, step: 0.5, default: 0, unit: 'pts', left: 1, right: 0, help: 'About $0.32bn a year per point', perUnit: { a: 0.32, j: -0.4, e: -0.08, grp: { reg: -0.2 }, ln: 'tax:royalties' } },
];

// ---------------------------------------------------------------- state taxes: Budget sliders
const tax = ({ titleText, ...a }: Omit<PolicyArea, 'category' | 'title'> & { titleText?: string }): PolicyArea => ({ category: 'Tax', title: () => titleText ?? `${a.name} Amendment Bill`, ...a });
export const NSW_TAX_AREAS: PolicyArea[] = [
  tax({
    id: 'payrollTax', name: 'Payroll tax', issue: 'economy', icon: '🧾', line: 'tax:payroll', titleText: 'Payroll Tax Amendment Bill',
    provisions: [
      { id: 'rate', label: 'Payroll tax rate', min: -2, max: 2, step: 0.25, default: 0, unit: 'pts', left: 0.25, right: -0.5, help: 'Now 5.45% of wages above the threshold' },
      { id: 'threshold', label: 'Tax-free threshold', min: -400, max: 1000, step: 100, default: 0, unit: '$k', left: 0, right: 300, help: 'Now $1.2 million of wages a year' },
    ],
    model: (p) => ({
      annual: p.rate * 2.68 - (p.threshold / 100) * 0.26, growth: -p.rate * 0.03 + (p.threshold / 100) * 0.003, unemployment: p.rate * 0.02 - (p.threshold / 100) * 0.002, inflation: p.rate * 0.01, wages: -p.rate * 0.02,
      groups: { business: -p.rate * 1.3 + (p.threshold / 100) * 0.18, workers: -p.rate * 0.2 }, lean: { econ: cl(-p.rate * 0.18 + (p.threshold / 100) * 0.03), social: 0 },
      goal: p.rate < 0 || p.threshold > 0 ? 'Payroll tax relief for employers' : 'Raise revenue from big employers',
    }),
  }),
  tax({
    id: 'transferDuty', name: 'Transfer duty', issue: 'housing', icon: '🏡', line: 'tax:duty', titleText: 'Duties Amendment Bill',
    provisions: [
      { id: 'fhb', label: 'First home buyer exemption threshold', min: -200, max: 400, step: 50, default: 0, unit: '$k', left: 50, right: 100, help: 'Now no duty up to $800,000 and a concession up to $1 million' },
      { id: 'rates', label: 'Duty rates on all other purchases', min: -30, max: 20, step: 5, default: 0, unit: '%', left: 0, right: -10, help: 'Now about 4.5% to 7% of the price' },
      { id: 'foreign', label: 'Foreign purchaser surcharge', min: -9, max: 6, step: 1, default: 0, unit: 'pts', left: 1, right: 0, help: 'Now 9% on top of normal duty' },
    ],
    model: (p) => ({
      annual: -(p.fhb / 50) * 0.11 + p.rates * 0.105 + p.foreign * 0.06, growth: -p.rates * 0.002, unemployment: 0, inflation: (p.fhb / 100) * 0.01, wages: 0,
      groups: { young: (p.fhb / 100) * 0.8, families: (p.fhb / 100) * 0.3 - p.rates * 0.03, retirees: -p.rates * 0.02, renters: (p.fhb / 100) * 0.2 }, lean: { econ: cl(-p.rates * 0.01 - p.foreign * 0.03), social: cl(p.foreign * 0.03) },
      goal: p.fhb > 0 ? 'Help first home buyers into the market' : p.rates < 0 ? 'Cut stamp duty for everyone moving house' : 'Raise revenue from property sales',
    }),
  }),
  tax({
    id: 'landTax', name: 'Land tax', issue: 'housing', icon: '🗺️', line: 'tax:land', titleText: 'Land Tax Management Amendment Bill',
    provisions: [
      { id: 'rate', label: 'Land tax rate', min: -0.6, max: 1, step: 0.1, default: 0, unit: 'pts', left: 0.2, right: -0.2, help: 'Now 1.6% of land value above the threshold' },
      { id: 'threshold', label: 'Land tax threshold', min: -300, max: 500, step: 50, default: 0, unit: '$k', left: -50, right: 100, help: 'Now about $1.08 million of land value' },
      { id: 'foreign', label: 'Foreign owner surcharge', min: -5, max: 4, step: 1, default: 0, unit: 'pts', left: 1, right: 0, help: 'Now 5% a year' },
    ],
    model: (p) => ({
      annual: p.rate * 4.2 - (p.threshold / 100) * 0.22 + p.foreign * 0.14, growth: -p.rate * 0.01, unemployment: 0, inflation: p.rate * 0.02, wages: 0,
      groups: { business: -p.rate * 0.7, renters: -p.rate * 0.4, retirees: -p.rate * 0.4 + (p.threshold / 100) * 0.08 }, lean: { econ: cl(-p.rate * 0.4 + (p.threshold / 100) * 0.04), social: 0 },
      goal: p.rate > 0 ? 'Make property investors pay more' : 'Ease land tax on investors and small business',
    }),
  }),
  tax({
    id: 'gamblingTax', name: 'Gambling taxes', issue: 'economy', icon: '🎰', line: 'tax:gambling', titleText: 'Gaming Machine Tax Amendment Bill',
    provisions: [
      { id: 'pokies', label: 'Poker machine tax on clubs and hotels', min: -5, max: 10, step: 1, default: 0, unit: 'pts', left: 2, right: 0, help: 'Top marginal rates now about 50% of profits for hotels' },
      { id: 'betting', label: 'Point of consumption betting tax', min: -5, max: 10, step: 1, default: 0, unit: 'pts', left: 2, right: 0, help: 'Now 15% of net wagering revenue' },
    ],
    model: (p) => ({
      annual: p.pokies * 0.13 + p.betting * 0.06, growth: 0, unemployment: p.pokies * 0.003, inflation: 0, wages: 0,
      groups: { business: -p.pokies * 0.1, regional: -p.pokies * 0.03 }, lean: { econ: cl(-p.pokies * 0.04 - p.betting * 0.03), social: cl(-p.pokies * 0.03) },
      goal: p.pokies > 0 || p.betting > 0 ? 'Make gambling pay its way' : 'Ease taxes on clubs and pubs',
    }),
  }),
  tax({
    id: 'royalties', name: 'Mining royalties', issue: 'climate', icon: '⛏️', line: 'tax:royalties', titleText: 'Mining Amendment (Royalties) Bill',
    provisions: [{ id: 'coal', label: 'Coal royalty rates', min: -3, max: 4, step: 0.5, default: 0, unit: 'pts', left: 1, right: -0.5, help: 'Now 8.2% to 10.8% of value, raised 2.6 points in 2024' }],
    model: (p) => ({
      annual: p.coal * 0.32, growth: -p.coal * 0.005, unemployment: p.coal * 0.004, inflation: 0, wages: 0,
      groups: { regional: -p.coal * 0.25, business: -p.coal * 0.1 }, lean: { econ: cl(-p.coal * 0.12), social: cl(-p.coal * 0.05) },
      goal: p.coal > 0 ? 'A fairer return from coal' : 'Support mining jobs',
    }),
  }),
  tax({
    id: 'motorTax', name: 'Motor vehicle taxes', issue: 'transport', icon: '🚗', line: 'tax:motor', titleText: 'Motor Vehicles Taxation Amendment Bill',
    provisions: [
      { id: 'rego', label: 'Registration and weight tax', min: -50, max: 30, step: 10, default: 0, unit: '%', left: 0, right: -10, help: 'About $3.6bn a year now' },
      { id: 'ev', label: 'Electric vehicle road user charge', min: 0, max: 1, step: 1, default: 0, options: [{ value: 0, label: 'Not in force' }, { value: 1, label: '2.5c a kilometre' }], left: 0, right: 1 },
    ],
    model: (p) => ({
      annual: p.rego * 0.036 + p.ev * 0.15, growth: 0, unemployment: 0, inflation: p.rego * 0.002, wages: 0,
      groups: { workers: -p.rego * 0.02, regional: -p.rego * 0.03, families: -p.rego * 0.02, young: -p.ev * 0.1 }, lean: { econ: cl(p.ev * 0.1 - p.rego * 0.005), social: 0 },
      goal: p.rego < 0 ? 'Cut the cost of car registration' : 'Raise revenue from motorists',
    }),
  }),
];
export const NSW_TAX_IDS = NSW_TAX_AREAS.map((a) => a.id);

// ---------------------------------------------------------------- the policy catalogue
export const NSW_CATEGORIES = [
  'Tax', 'Health', 'Education and Skills', 'Housing and Planning', 'Transport and Roads', 'Police and Justice', 'Families and Communities', 'Energy and Environment',
  'Regional NSW', 'Workplace and Public Sector', 'Gaming and Racing', 'Aboriginal Affairs', 'Democracy and Integrity',
];

export const NSW_CATALOGUE: CatPolicy[] = [
  // ================================================================ tax and cost of living
  {
    id: 'costOfLivingNsw', name: 'Cost Of Living Relief', cat: 'Tax', icon: '🛒', issue: 'economy', desc: 'Energy rebates, vouchers and concessions paid by the state.', ln: 'spend:social',
    measures: [
      { id: 'energy', label: 'Energy bill relief', cur: 0, options: [now('Existing rebates for pensioners and low-income households'), { label: '$250 rebate for every household', a: -0.85, i: -0.05, e: -0.25, grp: { fam: 0.8, low: 0.6, ret: 0.5 }, pro: ['Families', 'Welfare Advocates'], con: ['Fiscal Hawks'] }] },
      { id: 'kids', label: 'Active Kids and school vouchers', cur: 0, options: [now('Means-tested Active and Creative Kids voucher'), { label: 'Universal $100 sport and $150 back-to-school vouchers', a: -0.4, e: -0.15, grp: { fam: 1 }, pro: ['Families', 'Sporting Clubs'] }] },
      { id: 'tolls', label: 'Toll relief', cur: 0, options: [now('$60 weekly toll cap'), { label: 'Lower the cap to $40 a week', a: -0.35, e: -0.1, grp: { wk: 0.6, fam: 0.4 }, pro: ['Western Sydney Motorists'], con: ['Fiscal Hawks', 'Public Transport Advocates'] }, { label: 'End the toll cap', a: 0.4, e: 0.15, grp: { wk: -0.6, fam: -0.3 }, pro: ['Fiscal Hawks'], con: ['Western Sydney Motorists'] }], ln: 'spend:transport' },
    ],
  },
  {
    id: 'firstHomeNsw', name: 'First Home Buyers', cat: 'Tax', icon: '🔑', issue: 'housing', desc: 'Grants, shared equity and the choice between stamp duty and a yearly property tax.', ln: 'tax:duty',
    measures: [
      { id: 'grant', label: 'First Home Owner Grant', cur: 0, options: [now('$10,000 for new homes up to $750,000'), { label: 'Raise to $25,000 for new homes', a: -0.25, e: -0.05, grp: { yng: 0.9, fam: 0.3 }, set: { 'hs.grant': ['add', 15] }, pro: ['Young Voters', 'Home Builders'], con: ['Economists'] }] },
      { id: 'shared', label: 'Shared equity', cur: 0, options: [now('Shared Equity Home Buyer Helper for key workers and single parents'), { label: 'Open shared equity to all first home buyers', a: -0.3, e: -0.1, grp: { yng: 1, rnt: 0.5 }, x: { 'home.own': 0.3 }, pro: ['Young Voters', 'Renters'] }] },
      { id: 'propertyTax', label: 'Stamp duty or property tax', cur: 0, options: [now('Stamp duty only'), { label: 'Let first home buyers choose an annual property tax', a: -0.45, g: 0.01, e: 0.15, grp: { yng: 0.8 }, x: { 'home.own': 0.2 }, pro: ['Economists', 'Young Voters'], con: ['Labor Left'] }] },
    ],
  },
  // ================================================================ health
  {
    id: 'hospitalsNsw', name: 'Public Hospitals', cat: 'Health', icon: '🏥', issue: 'health', desc: 'Emergency departments, beds, elective surgery and safe staffing in NSW hospitals.', ln: 'spend:health',
    measures: [
      { id: 'staffing', label: 'Safe staffing levels', cur: 0, options: [now('Ratios being phased into emergency departments'), { label: 'Legislated nurse-to-patient ratios on every ward', a: -1.2, j: 6, w: 0.02, e: -0.35, grp: { wk: 0.4, ret: 0.4 }, x: { 'h.edOnTime': 3, 'h.sat': 2 }, set: { 'h.hosp': ['add', 1.2] }, pro: ['Nurses and Midwives Association', 'Unions', 'Greens'], con: ['Fiscal Hawks'] }] },
      { id: 'ed', label: 'Emergency departments', cur: 0, options: [now('Current funding'), { label: '$1bn for more ED beds and urgent care', a: -1, j: 3, e: -0.15, grp: { fam: 0.5, ret: 0.6 }, x: { 'h.edOnTime': 4 }, set: { 'h.hosp': ['add', 1] }, pro: ['Health Advocates'] }] },
      { id: 'elective', label: 'Elective surgery', cur: 0, options: [now('Current waiting lists'), { label: 'Surgery blitz with private hospitals', a: -0.5, e: 0.15, grp: { ret: 0.7 }, x: { 'h.elective': -8 }, pro: ['Health Advocates', 'Moderate Liberals'], con: ['Unions'] }] },
      { id: 'regional', label: 'Rural and regional hospitals', cur: 0, options: [now('Current services'), { label: 'Incentives for doctors and nurses in the bush', a: -0.35, j: 1, grp: { reg: 1.1 }, x: { 'inf.regionGap': -1 }, pro: ['Nationals', 'Regional Australians'] }] },
    ],
  },
  {
    id: 'healthWorkforceNsw', name: 'Health Workforce', cat: 'Health', icon: '🩺', issue: 'health', desc: 'Pay for nurses, paramedics and doctors in the public system.', ln: 'spend:health',
    measures: [
      { id: 'nurses', label: 'Nurses and midwives pay', cur: 0, options: [now('Pay rises in line with the public sector wages policy'), { label: 'A 15% pay rise over three years', a: -0.9, w: 0.03, e: -0.35, grp: { wk: 0.6 }, x: { 'h.sat': 1.5 }, pro: ['Nurses and Midwives Association', 'Unions'], con: ['Fiscal Hawks'] }] },
      { id: 'paramedics', label: 'Paramedics', cur: 0, options: [now('500 extra paramedics hired since 2023'), { label: '750 more paramedics and new stations', a: -0.3, j: 1, grp: { reg: 0.4, ret: 0.3 }, x: { 'h.edOnTime': 1 }, pro: ['Health Advocates', 'Unions'] }] },
      { id: 'psych', label: 'Public psychiatrists', cur: 0, options: [now('Pay dispute and vacancies'), { label: 'Settle with a 25% pay rise to fill vacancies', a: -0.12, e: -0.1, grp: { fam: 0.3 }, x: { 'h.mental': 2 }, pro: ['Health Advocates', 'Mental Health Advocates'] }] },
    ],
  },
  {
    id: 'mentalHealthNsw', name: 'Mental Health', cat: 'Health', icon: '🧠', issue: 'health', desc: 'Community mental health, youth services and crisis care.', ln: 'spend:health',
    measures: [
      { id: 'community', label: 'Community mental health', cur: 0, options: [now('Current services'), { label: '$400m for community teams and safe havens', a: -0.4, j: 1.5, e: -0.15, grp: { yng: 0.5, fam: 0.3 }, x: { 'h.mental': 3 }, pro: ['Mental Health Advocates'] }] },
      { id: 'youth', label: 'Youth mental health', cur: 0, options: [now('headspace and school counsellors'), { label: 'A psychologist in every high school', a: -0.25, e: -0.1, grp: { fam: 0.6, yng: 0.4 }, x: { 'h.mental': 1.5 }, pro: ['Educators', 'Mental Health Advocates'] }] },
    ],
  },
  // ================================================================ education
  {
    id: 'schoolsNsw', name: 'Public Schools', cat: 'Education and Skills', icon: '🏫', issue: 'education', desc: 'Teacher pay, class sizes, new schools and funding.', ln: 'spend:education',
    measures: [
      { id: 'teachers', label: 'Teacher pay', cur: 0, options: [now('Pay rises won in 2023, among the best paid in Australia'), { label: 'A further 6% to fill shortages', a: -0.6, w: 0.02, e: -0.25, grp: { wk: 0.4, fam: 0.3 }, x: { 'ed.score': 1.5 }, pro: ['Teachers Federation', 'Unions'], con: ['Fiscal Hawks'] }] },
      { id: 'funding', label: 'School funding', cur: 0, options: [now('Public schools at about 91% of the Schooling Resource Standard'), { label: 'Fund public schools to 100% of the standard', a: -0.9, j: 3, e: -0.35, grp: { fam: 1.1, low: 0.4 }, x: { 'ed.score': 3, 'ed.y12': 0.6 }, set: { 'ed.schools': ['add', 0.9] }, pro: ['Teachers Federation', 'Greens', 'Educators'] }] },
      { id: 'growth', label: 'New schools in growth areas', cur: 0, options: [now('Current pipeline'), { label: '20 new schools in western and south-western Sydney', a: -0.5, j: 2, grp: { fam: 0.7 }, pro: ['Western Sydney Families', 'Educators'] }] },
      { id: 'selective', label: 'Selective schools', cur: 0, options: [now('Current selective places'), { label: 'More selective and opportunity class places', a: -0.05, s: 0.15, grp: { fam: 0.3 }, pro: ['Aspirational Families'], con: ['Teachers Federation'] }, { label: 'Phase out new selective places', a: 0.02, s: -0.15, e: -0.1, grp: { fam: -0.2 }, pro: ['Teachers Federation'], con: ['Aspirational Families'] }] },
    ],
  },
  {
    id: 'earlyLearningNsw', name: 'Early Learning', cat: 'Education and Skills', icon: '🧸', issue: 'education', desc: 'Preschool fee relief and new public preschools.', ln: 'spend:education',
    measures: [
      { id: 'preschool', label: 'Preschool fees', cur: 0, options: [now('Up to $4,220 a year of fee relief'), { label: 'Free preschool for every 4-year-old', a: -0.45, j: 3, e: -0.25, grp: { fam: 1.2 }, x: { 'jobs.partic': 0.2 }, pro: ['Families', 'Educators'] }, { label: 'Universal preschool for 3- and 4-year-olds', a: -0.9, j: 6, e: -0.4, grp: { fam: 1.8, wk: 0.3 }, x: { 'jobs.partic': 0.35 }, pro: ['Families', 'Educators', 'Greens'], con: ['Fiscal Hawks'] }] },
      { id: 'public', label: 'Public preschools', cur: 0, options: [now('100 new public preschools being built'), { label: '100 more on school sites', a: -0.2, j: 1, grp: { fam: 0.6 }, pro: ['Families'] }] },
    ],
  },
  {
    id: 'tafeNsw', name: 'TAFE And Skills', cat: 'Education and Skills', icon: '🛠️', issue: 'education', desc: 'TAFE funding, fee-free courses and apprenticeships.', ln: 'spend:education',
    measures: [
      { id: 'tafe', label: 'TAFE NSW', cur: 0, options: [now('Fee-free TAFE in priority courses with the Commonwealth'), { label: 'Rebuild TAFE: 70% of skills funding to TAFE', a: -0.35, j: 2, e: -0.25, grp: { yng: 0.8, wk: 0.3 }, set: { 'ed.tafe': ['add', 25] }, pro: ['Unions', 'Educators'], con: ['Private Colleges'] }] },
      { id: 'apprentices', label: 'Apprentices', cur: 0, options: [now('Fee-free apprenticeships'), { label: '$5,000 bonus for construction apprentices', a: -0.15, j: 3, grp: { yng: 0.6 }, x: { 'housing.supply': 1 }, pro: ['Home Builders', 'Unions'] }] },
    ],
  },
  // ================================================================ housing and planning
  {
    id: 'housingSupplyNsw', name: 'Housing Supply', cat: 'Housing and Planning', icon: '🏗️', issue: 'housing', desc: 'Planning rules for more homes near transport and in established suburbs.', ln: 'spend:other',
    measures: [
      { id: 'tod', label: 'Homes near stations', cur: 0, options: [now('Transport Oriented Development around 37 stations'), { label: 'Extend higher density to 50 more stations', a: -0.05, j: 3, g: 0.02, e: 0.15, s: -0.05, grp: { yng: 0.6, rnt: 0.4, ret: -0.2 }, x: { 'housing.supply': 4 }, pro: ['Property Developers', 'YIMBY Groups', 'Economists'], con: ['Local Councils', 'Heritage Groups'] }] },
      { id: 'midrise', label: 'Low and mid-rise housing', cur: 0, options: [now('Terraces and six-storey flats allowed near centres'), { label: 'Allow townhouses on every residential street', a: 0, j: 2, g: 0.02, e: 0.15, grp: { yng: 0.5, ret: -0.2 }, x: { 'housing.supply': 3 }, pro: ['YIMBY Groups', 'Economists'], con: ['Local Councils', 'Sydney Residents Groups'] }, { label: 'Hand planning powers back to councils', a: 0, j: -2, s: 0.2, grp: { ret: 0.3, yng: -0.4 }, x: { 'housing.supply': -3 }, pro: ['Local Councils', 'Heritage Groups'], con: ['YIMBY Groups'] }] },
      { id: 'approvals', label: 'Approvals', cur: 0, options: [now('Housing Delivery Authority fast-tracks large projects'), { label: 'Deemed approval if councils take over 60 days', a: 0, j: 1, e: 0.2, grp: { yng: 0.3, biz: 0.3 }, x: { 'housing.supply': 2 }, pro: ['Property Developers'], con: ['Local Councils'] }] },
      { id: 'build', label: 'Government-built homes', cur: 0, options: [now('None beyond social housing'), { label: 'A state builder for 10,000 affordable homes', a: -0.8, j: 4, e: -0.35, grp: { rnt: 0.8, yng: 0.6 }, x: { 'housing.supply': 2.5 }, set: { 'hs.homes': ['add', 2.5] }, pro: ['Renters', 'Greens', 'Unions'], con: ['Property Developers'] }] },
    ],
  },
  {
    id: 'socialHousingNsw', name: 'Social Housing And Homelessness', cat: 'Housing and Planning', icon: '🏘️', issue: 'housing', desc: 'Homes NSW, public housing maintenance and homelessness services.', ln: 'spend:housing',
    measures: [
      { id: 'build', label: 'New public homes', cur: 0, options: [now('8,400 new public homes under way, half for domestic violence survivors'), { label: '20,000 more public homes over ten years', a: -1.2, j: 6, e: -0.4, grp: { rnt: 1, low: 1.2 }, x: { 'homeless.total': -2 }, set: { 'hs.homes': ['add', 2] }, pro: ['Housing Advocates', 'Greens', 'Unions'], con: ['Fiscal Hawks'] }] },
      { id: 'repair', label: 'Maintenance backlog', cur: 0, options: [now('Repairs behind schedule'), { label: '$500m repair blitz', a: -0.5, j: 2, grp: { low: 0.7 }, pro: ['Housing Advocates'] }] },
      { id: 'homeless', label: 'Homelessness services', cur: 0, options: [now('Current funding'), { label: 'Housing First for rough sleepers', a: -0.25, e: -0.15, grp: { low: 0.6 }, x: { 'homeless.total': -1.5 }, pro: ['Housing Advocates', 'Welfare Advocates'] }] },
    ],
  },
  {
    id: 'rentersNsw', name: 'Renters’ Rights', cat: 'Housing and Planning', icon: '🔐', issue: 'housing', desc: 'Tenancy laws: evictions, rent increases, pets and bonds.', ln: 'spend:other',
    measures: [
      { id: 'evictions', label: 'No-grounds evictions', cur: 0, options: [now('Banned since May 2025: landlords need a reason'), { label: 'Restore no-grounds terminations', a: 0, e: 0.3, grp: { rnt: -1, biz: 0.2 }, pro: ['Property Investors'], con: ['Renters', 'Tenants Union'] }] },
      { id: 'rentCap', label: 'Rent increases', cur: 0, options: [now('Once a year, no cap'), { label: 'Cap increases at inflation', a: 0, j: -1, e: -0.4, grp: { rnt: 1.4, yng: 0.6 }, x: { 'rent.afford': -0.8, 'housing.supply': -1 }, pro: ['Renters', 'Greens', 'Tenants Union'], con: ['Property Investors', 'Economists'] }] },
      { id: 'bonds', label: 'Portable bonds', cur: 0, options: [now('Not yet in place'), { label: 'Portable rental bonds', a: -0.02, e: -0.05, grp: { rnt: 0.5 }, pro: ['Renters'] }] },
    ],
  },
  // ================================================================ transport
  {
    id: 'publicTransportNsw', name: 'Public Transport', cat: 'Transport and Roads', icon: '🚆', issue: 'transport', desc: 'Metro and rail projects, buses and fares.', ln: 'spend:transport',
    measures: [
      { id: 'metro', label: 'Metro and rail', cur: 0, options: [now('Metro West and Western Sydney Airport line under construction'), { label: 'Commit to Metro extensions to Macarthur and Tallawong–St Marys', a: -1.5, j: 8, g: 0.03, e: -0.15, grp: { wk: 0.6, fam: 0.4 }, x: { 'inf.congestion': -1 }, set: { 'inf.rail': ['add', 1.5] }, pro: ['Western Sydney Councils', 'Public Transport Advocates', 'Unions'], con: ['Fiscal Hawks'] }] },
      { id: 'buses', label: 'Buses', cur: 0, options: [now('Bus Industry Taskforce reforms'), { label: '400 new bus routes and services in the west', a: -0.4, j: 2, e: -0.15, grp: { wk: 0.4, yng: 0.3 }, x: { 'inf.congestion': -0.4 }, pro: ['Public Transport Advocates'] }] },
      { id: 'fares', label: 'Fares', cur: 0, options: [now('Opal fares with a $50 weekly cap'), { label: 'Half-price off-peak fares', a: -0.35, i: -0.02, e: -0.2, grp: { yng: 0.6, low: 0.4, wk: 0.3 }, pro: ['Public Transport Advocates', 'Greens'] }, { label: 'Raise fares 10%', a: 0.2, i: 0.01, e: 0.2, grp: { wk: -0.4, yng: -0.4 }, pro: ['Fiscal Hawks'], con: ['Public Transport Advocates'] }] },
    ],
  },
  {
    id: 'roadsNsw', name: 'Roads And Tolls', cat: 'Transport and Roads', icon: '🛣️', issue: 'transport', desc: 'Motorways, regional highways, potholes and the toll system.', ln: 'spend:transport',
    measures: [
      { id: 'potholes', label: 'Potholes', cur: 0, options: [now('Council grants as usual'), { label: '$500m pothole repair fund for councils', a: -0.5, j: 1.5, grp: { reg: 0.9, wk: 0.3 }, x: { 'inf.roads': 1 }, pro: ['NRMA', 'Local Councils'] }] },
      { id: 'regional', label: 'Regional roads', cur: 0, options: [now('Pothole repair program after the floods'), { label: '$1bn regional roads fund', a: -0.6, j: 3, grp: { reg: 1.2 }, x: { 'inf.roads': 1 }, set: { 'inf.roads': ['add', 0.6] }, pro: ['Nationals', 'Regional Australians'] }] },
      { id: 'motorways', label: 'Motorways', cur: 0, options: [now('Current pipeline'), { label: 'Build the Western Harbour Tunnel and M6 stage 2 sooner', a: -0.8, j: 5, g: 0.02, e: 0.1, grp: { wk: 0.4, biz: 0.3 }, x: { 'inf.congestion': -0.5 }, pro: ['Business Groups', 'NRMA'], con: ['Environmentalists'] }] },
      { id: 'toll', label: 'Toll reform', cur: 0, options: [now('Toll review recommendations being negotiated'), { label: 'Distance-based tolls across all Sydney motorways', a: 0.1, e: 0.1, grp: { wk: 0.2 }, pro: ['Economists'], con: ['Western Sydney Motorists'] }] },
      { id: 'speed', label: 'Road safety', cur: 0, options: [now('Mobile speed cameras with warning signs'), { label: 'Remove warning signs from speed cameras', a: 0.05, s: 0.1, grp: { wk: -0.1 }, pro: ['Road Safety Advocates'], con: ['NRMA', 'Motorists'] }] },
    ],
  },
  // ================================================================ police and justice
  {
    id: 'policingNsw', name: 'Policing', cat: 'Police and Justice', icon: '🚔', issue: 'crime', desc: 'Police numbers, pay and powers.', ln: 'spend:justice',
    measures: [
      { id: 'pay', label: 'Police pay', cur: 0, options: [now('Pay rise agreed in 2024 with paid training'), { label: 'A further 10% to stop officers leaving', a: -0.4, w: 0.01, s: 0.1, grp: { wk: 0.2 }, x: { 'cr.property': -15 }, pro: ['Police Association'], con: ['Fiscal Hawks'] }] },
      { id: 'numbers', label: 'Police numbers', cur: 0, options: [now('About 17,000 sworn officers, with vacancies'), { label: '1,000 extra officers, mostly regional', a: -0.25, j: 1, s: 0.2, grp: { reg: 0.5, ret: 0.3 }, x: { 'cr.property': -30 }, pro: ['Police Association', 'Nationals', 'Conservatives'] }] },
      { id: 'knives', label: 'Knife laws', cur: 0, options: [now('Metal detector wanding powers in crowded places'), { label: 'Ban the sale of machetes and longer sentences for knife crime', a: -0.02, s: 0.35, grp: { fam: 0.2 }, x: { 'cr.violent': -0.5 }, pro: ['Conservatives', 'Victims’ Groups'], con: ['Civil Liberties Council'] }] },
    ],
  },
  {
    id: 'bailYouthNsw', name: 'Bail And Youth Justice', cat: 'Police and Justice', icon: '⚖️', issue: 'crime', desc: 'Youth bail, the age of criminal responsibility and diversion.', ln: 'spend:justice',
    measures: [
      { id: 'bail', label: 'Youth bail', cur: 0, options: [now('Tougher test for 14–18-year-olds charged with serious break-ins, extended to 2026'), { label: 'Make the tougher bail test permanent and wider', a: -0.08, s: 0.5, grp: { reg: 0.4, ret: 0.3 }, x: { 'cr.property': -20 }, set: { 'j.sentencing': 1 }, pro: ['Conservatives', 'Nationals', 'Regional Australians'], con: ['Aboriginal Legal Service', 'Civil Liberties Council', 'Greens'] }, { label: 'Let the tougher test lapse', a: 0.03, s: -0.35, grp: { reg: -0.4 }, x: { 'cr.incarc': -3 }, pro: ['Aboriginal Legal Service', 'Greens'], con: ['Conservatives', 'Police Association'] }] },
      { id: 'age', label: 'Age of criminal responsibility', cur: 0, options: [now('10 years old'), { label: 'Raise it to 14', a: -0.05, s: -0.5, grp: { low: 0.3 }, x: { 'cr.incarc': -2, 'ctg.y12': 0.3 }, pro: ['Aboriginal Legal Service', 'Greens', 'Social Progressives'], con: ['Police Association', 'Conservatives'] }] },
      { id: 'diversion', label: 'Diversion programs', cur: 0, options: [now('Current programs'), { label: '$300m for youth diversion and bail accommodation', a: -0.3, e: -0.2, s: -0.15, grp: { reg: 0.2, low: 0.3 }, x: { 'cr.incarc': -2 }, set: { 'j.divert': ['add', 0.3] }, pro: ['Social Progressives', 'Aboriginal Legal Service'] }] },
    ],
  },
  {
    id: 'domesticViolenceNsw', name: 'Domestic And Family Violence', cat: 'Police and Justice', icon: '🛡️', issue: 'crime', desc: 'Bail for DV offenders, coercive control, refuges and frontline services.', ln: 'spend:justice',
    measures: [
      { id: 'bail', label: 'Bail for serious DV offences', cur: 0, options: [now('Presumption against bail and electronic monitoring for serious offences'), { label: 'Electronic monitoring for every high-risk offender on bail', a: -0.1, s: 0.2, grp: { fam: 0.4 }, x: { 'cr.fdv': -3 }, pro: ['Women’s Safety Advocates', 'Conservatives'], con: ['Civil Liberties Council'] }] },
      { id: 'services', label: 'Frontline services', cur: 0, options: [now('$245m emergency package of 2024'), { label: '$500m for refuges, case workers and men’s behaviour change', a: -0.5, j: 2, e: -0.2, grp: { fam: 0.6, low: 0.4 }, x: { 'cr.fdv': -4 }, set: { 'j.fdv': ['add', 0.5] }, pro: ['Women’s Safety Advocates', 'Welfare Advocates'] }] },
    ],
  },
  {
    id: 'drugsNsw', name: 'Drug Laws', cat: 'Police and Justice', icon: '💊', issue: 'crime', desc: 'Pill testing, possession offences and treatment after the 2024 Drug Summit.', ln: 'spend:justice',
    measures: [
      { id: 'possession', label: 'Possession of small quantities', cur: 0, options: [now('Criminal infringement notices: up to two $400 fines before charges'), { label: 'Decriminalise personal use and fund treatment', a: -0.1, s: -0.6, grp: { yng: 0.5 }, x: { 'cr.drug': -4, 'cr.incarc': -1 }, pro: ['Greens', 'Health Advocates', 'Social Progressives'], con: ['Police Association', 'Conservatives'] }, { label: 'Scrap the fines: charge every possession offence', a: 0, s: 0.4, grp: { yng: -0.3 }, pro: ['Conservatives', 'Police Association'], con: ['Health Advocates'] }] },
      { id: 'pills', label: 'Pill testing', cur: 0, options: [now('Not allowed at festivals'), { label: 'Pill testing at music festivals', a: -0.01, s: -0.4, grp: { yng: 0.6 }, pro: ['Young Voters', 'Health Advocates', 'Greens'], con: ['Conservatives', 'Police Association'] }] },
      { id: 'treatment', label: 'Treatment beds', cur: 0, options: [now('Current treatment services'), { label: '$500m for detox and rehabilitation, mostly regional', a: -0.5, j: 1, e: -0.15, grp: { reg: 0.4, low: 0.3 }, x: { 'cr.drug': -2 }, pro: ['Health Advocates', 'Regional Australians'] }] },
    ],
  },
  {
    id: 'courtsNsw', name: 'Courts And Prisons', cat: 'Police and Justice', icon: '🏛️', issue: 'crime', desc: 'Court backlogs, sentencing and prison capacity.', ln: 'spend:justice',
    measures: [
      { id: 'sentencing', label: 'Sentencing', cur: 0, options: [now('Judicial discretion with standard non-parole periods'), { label: 'Mandatory minimums for serious violent offences', a: -0.25, s: 0.55, grp: { ret: 0.3 }, x: { 'cr.incarc': 4 }, set: { 'j.sentencing': 1 }, pro: ['Conservatives', 'Victims’ Groups'], con: ['Bar Association', 'Civil Liberties Council'] }, { label: 'More community sentences and drug courts', a: 0.1, s: -0.4, grp: { low: 0.2 }, x: { 'cr.incarc': -3 }, set: { 'j.sentencing': -1 }, pro: ['Bar Association', 'Social Progressives'], con: ['Conservatives'] }] },
      { id: 'courts', label: 'Court delays', cur: 0, options: [now('Long delays in the District Court'), { label: 'More judges and legal aid', a: -0.15, e: -0.05, grp: { low: 0.2 }, pro: ['Bar Association', 'Legal Aid'] }] },
    ],
  },
  // ================================================================ families and communities
  {
    id: 'childProtectionNsw', name: 'Child Protection', cat: 'Families and Communities', icon: '👶', issue: 'welfare', desc: 'Out-of-home care, caseworkers and foster carers.', ln: 'spend:social',
    measures: [
      { id: 'caseworkers', label: 'Caseworkers', cur: 0, options: [now('Caseworker vacancies and costly emergency placements'), { label: '500 more caseworkers and an end to hotel placements', a: -0.35, j: 1, e: -0.2, grp: { fam: 0.4, low: 0.3 }, x: { 'pov.child': -0.2 }, pro: ['Welfare Advocates', 'Public Service Association'] }] },
      { id: 'carers', label: 'Foster and kinship carers', cur: 0, options: [now('Current allowances'), { label: 'Raise carer allowances by 20%', a: -0.15, e: -0.1, grp: { fam: 0.4 }, pro: ['Welfare Advocates'] }] },
    ],
  },
  {
    id: 'disabilityNsw', name: 'Disability And Inclusion', cat: 'Families and Communities', icon: '♿', issue: 'welfare', desc: 'Foundational supports outside the NDIS and inclusion in schools.', ln: 'spend:social',
    measures: [
      { id: 'foundational', label: 'Foundational supports', cur: 0, options: [now('Being negotiated with the Commonwealth'), { label: 'Fund autism and developmental support in every school', a: -0.45, j: 2, e: -0.2, grp: { fam: 0.8 }, pro: ['Disability Advocates', 'Educators'], con: ['Fiscal Hawks'] }] },
      { id: 'access', label: 'Accessible transport', cur: 0, options: [now('Station upgrades program'), { label: 'Make every station accessible by 2032', a: -0.3, j: 1, grp: { ret: 0.3 }, pro: ['Disability Advocates'] }] },
    ],
  },
  {
    id: 'multiculturalNsw', name: 'Social Cohesion', cat: 'Families and Communities', icon: '🤝', issue: 'welfare', desc: 'Hate speech, protest rules and support for multicultural communities.', ln: 'spend:other',
    measures: [
      { id: 'hate', label: 'Hate speech', cur: 0, options: [now('Offence of publicly inciting racial hatred, added in 2025'), { label: 'Extend vilification laws to religion and sexuality in all settings', a: -0.01, s: -0.25, grp: {}, pro: ['Multicultural Communities', 'Social Progressives'], con: ['Civil Liberties Council', 'Religious Conservatives'] }, { label: 'Repeal the new offence', a: 0, s: 0.2, pro: ['Civil Liberties Council'], con: ['Multicultural Communities'] }] },
      { id: 'protest', label: 'Protest rules', cur: 0, options: [now('Restrictions near places of worship'), { label: 'Repeal recent protest restrictions', a: 0, s: -0.35, grp: { yng: 0.2 }, pro: ['Civil Liberties Council', 'Greens', 'Unions'], con: ['Conservatives'] }, { label: 'Tougher penalties for unauthorised protests', a: -0.01, s: 0.4, grp: { ret: 0.2 }, pro: ['Conservatives'], con: ['Civil Liberties Council', 'Greens'] }] },
    ],
  },
  // ================================================================ energy and environment
  {
    id: 'energyNsw', name: 'Energy Transition', cat: 'Energy and Environment', icon: '⚡', issue: 'climate', desc: 'Renewable Energy Zones, transmission, coal closures and storage.', ln: 'spend:environment',
    measures: [
      { id: 'rez', label: 'Renewable Energy Zones', cur: 0, options: [now('Five zones under the Electricity Infrastructure Roadmap'), { label: 'Speed up transmission with $1bn more', a: -1, j: 4, e: -0.2, s: -0.2, grp: { yng: 0.3, reg: -0.1 }, x: { 'env.renew': 1, 'env.emissions': -2 }, set: { 'inf.grid': ['add', 1] }, pro: ['Environmentalists', 'Clean Energy Council'], con: ['Farmers Federation'] }] },
      { id: 'coal', label: 'Coal power', cur: 0, options: [now('Eraring kept open to 2027, possibly 2029'), { label: 'Keep coal plants open into the 2030s', a: -0.2, e: 0.3, s: 0.3, grp: { reg: 0.4 }, x: { 'env.emissions': 3, 'env.renew': -0.5 }, pro: ['Mining Union', 'Conservatives', 'One Nation'], con: ['Environmentalists', 'Greens'] }, { label: 'Close Eraring on schedule in 2027', a: 0, e: -0.1, s: -0.25, grp: { yng: 0.2 }, x: { 'env.emissions': -3 }, pro: ['Environmentalists', 'Greens'], con: ['Business Groups'] }] },
      { id: 'storage', label: 'Home batteries', cur: 0, options: [now('Peak Demand Reduction Scheme incentives'), { label: '$2,000 rebate for home batteries', a: -0.35, e: -0.15, s: -0.1, grp: { fam: 0.4, ret: 0.3 }, x: { 'env.renew': 0.3 }, set: { 'env.subsidy': ['add', 0.35] }, pro: ['Environmentalists', 'Families'] }] },
    ],
  },
  {
    id: 'netZeroNsw', name: 'Climate Targets', cat: 'Energy and Environment', icon: '🌏', issue: 'climate', desc: 'The Net Zero Future Act targets and gas use.', ln: 'spend:environment',
    measures: [
      { id: 'target', label: '2035 target', cur: 0, options: [now('50% below 2005 by 2030, 70% by 2035, net zero by 2050'), { label: '75% by 2035', a: -0.1, e: -0.15, s: -0.3, x: { 'env.emissions': -2 }, pro: ['Environmentalists', 'Greens', 'Teal Independents'], con: ['Business Groups', 'Nationals'] }, { label: 'Repeal the interim targets', a: 0, e: 0.25, s: 0.35, x: { 'env.emissions': 2 }, pro: ['Conservatives', 'One Nation'], con: ['Environmentalists', 'Teal Independents'] }] },
      { id: 'gas', label: 'Gas in new homes', cur: 0, options: [now('Allowed'), { label: 'Ban gas connections in new homes from 2027', a: 0, e: -0.1, s: -0.2, grp: { fam: -0.1 }, x: { 'env.emissions': -0.5 }, pro: ['Environmentalists'], con: ['Gas Industry', 'Home Builders'] }] },
    ],
  },
  {
    id: 'natureNsw', name: 'Forests And Nature', cat: 'Energy and Environment', icon: '🐨', issue: 'climate', desc: 'Native forest logging, the Great Koala National Park and land clearing.', ln: 'spend:environment',
    measures: [
      { id: 'koala', label: 'Great Koala National Park', cur: 0, options: [now('Announced in 2025: logging paused in 176,000 hectares'), { label: 'End all native forest logging on public land', a: -0.15, j: -1, e: -0.1, s: -0.35, grp: { reg: -0.4, yng: 0.4 }, pro: ['Environmentalists', 'Greens'], con: ['Timber Industry', 'Nationals'] }, { label: 'Scale back the park and resume logging', a: 0.03, j: 0.5, s: 0.3, grp: { reg: 0.4, yng: -0.3 }, pro: ['Timber Industry', 'Nationals'], con: ['Environmentalists'] }] },
      { id: 'clearing', label: 'Land clearing', cur: 0, options: [now('Biodiversity Conservation Act rules'), { label: 'Tighten land clearing controls', a: -0.02, s: -0.25, grp: { reg: -0.4 }, x: { 'env.emissions': -0.3 }, pro: ['Environmentalists'], con: ['Farmers Federation', 'Nationals'] }] },
    ],
  },
  // ================================================================ regional NSW
  {
    id: 'regionalNsw', name: 'Regional Development', cat: 'Regional NSW', icon: '🌾', issue: 'economy', desc: 'Regional jobs, water security, drought and biosecurity.', ln: 'spend:regional',
    measures: [
      { id: 'trust', label: 'Regional Development Trust', cur: 0, options: [now('$350m over four years'), { label: 'Double the Trust to $700m', a: -0.1, j: 1, grp: { reg: 0.9 }, pro: ['Nationals', 'Regional Australians'] }] },
      { id: 'water', label: 'Water security', cur: 0, options: [now('Current dam and pipeline projects'), { label: 'New dams and weirs for regional towns', a: -0.4, j: 2, s: 0.1, grp: { reg: 1 }, set: { 'inf.water': ['add', 0.4] }, pro: ['Nationals', 'Farmers Federation'], con: ['Environmentalists'] }] },
      { id: 'drought', label: 'Drought support', cur: 0, options: [now('Concessional loans and transport subsidies'), { label: 'Drought grants and freight rebates', a: -0.15, grp: { reg: 0.8 }, pro: ['Farmers Federation', 'Nationals'] }] },
      { id: 'biosecurity', label: 'Biosecurity', cur: 0, options: [now('Current funding'), { label: '300 more biosecurity officers', a: -0.08, j: 0.3, grp: { reg: 0.4 }, pro: ['Farmers Federation'] }] },
    ],
  },
  {
    id: 'farmersNsw', name: 'Farming And Mining', cat: 'Regional NSW', icon: '🚜', issue: 'economy', desc: 'Right to farm, new coal mines and coal seam gas.', ln: 'spend:regional',
    measures: [
      { id: 'mines', label: 'New coal mines', cur: 0, options: [now('Assessed case by case'), { label: 'No new coal mines', a: -0.05, j: -2, e: -0.1, s: -0.35, grp: { reg: -0.5 }, x: { 'env.emissions': -1 }, pro: ['Environmentalists', 'Greens'], con: ['Mining Union', 'Nationals', 'Business Groups'] }, { label: 'Fast-track approvals for mine extensions', a: 0.05, j: 2, e: 0.2, s: 0.2, grp: { reg: 0.4 }, x: { 'env.emissions': 1 }, pro: ['Mining Union', 'Business Groups', 'Nationals'], con: ['Environmentalists'] }] },
      { id: 'farm', label: 'Right to farm', cur: 0, options: [now('Right to Farm Act'), { label: 'Protect prime farmland from mining and solar farms', a: 0, j: -0.5, s: 0.15, grp: { reg: 0.6 }, pro: ['Farmers Federation', 'Nationals'], con: ['Clean Energy Council', 'Mining Union'] }] },
    ],
  },
  // ================================================================ workplace and public sector
  {
    id: 'publicSectorNsw', name: 'Public Sector Wages', cat: 'Workplace and Public Sector', icon: '👷', issue: 'economy', desc: 'The public sector wages policy and essential workers’ pay.', ln: 'spend:other',
    measures: [
      { id: 'wages', label: 'Wages policy', cur: 0, options: [now('Wage cap scrapped in 2023: bargaining within the budget'), { label: 'A 3% a year cap on public sector pay', a: 1.4, w: -0.05, e: 0.45, grp: { wk: -0.8 }, pro: ['Fiscal Hawks', 'Business Groups'], con: ['Unions', 'Public Service Association', 'Teachers Federation'] }, { label: 'Real pay rises of 4.5% a year for essential workers', a: -1.6, w: 0.06, i: 0.03, e: -0.5, grp: { wk: 1 }, pro: ['Unions', 'Labor Left', 'Greens'], con: ['Fiscal Hawks'] }] },
      { id: 'workcover', label: 'Workers compensation', cur: 0, options: [now('icare scheme reforms for psychological injury passed in 2025'), { label: 'Restore broader psychological injury claims', a: -0.2, e: -0.2, grp: { wk: 0.4, biz: -0.3 }, pro: ['Unions'], con: ['Business Groups'] }] },
    ],
  },
  {
    id: 'industryNsw', name: 'Jobs And Investment', cat: 'Workplace and Public Sector', icon: '🏭', issue: 'economy', desc: 'Industry policy, the Investment Delivery Authority and the night-time economy.', ln: 'spend:other',
    measures: [
      { id: 'invest', label: 'Investment attraction', cur: 0, options: [now('Investment Delivery Authority for projects over $1bn'), { label: '$1bn manufacturing and renewables fund', a: -0.25, j: 4, g: 0.02, e: -0.1, grp: { wk: 0.4, reg: 0.3 }, pro: ['Unions', 'Business Groups'] }] },
      { id: 'nightlife', label: 'Night-time economy', cur: 0, options: [now('Vibrancy reforms and special entertainment precincts'), { label: 'Later trading and live music grants', a: -0.03, j: 1, s: -0.15, grp: { yng: 0.5, biz: 0.2 }, pro: ['Young Voters', 'Live Music Office'], con: ['Residents Groups'] }] },
      { id: 'redTape', label: 'Business red tape', cur: 0, options: [now('Current regulation'), { label: 'Cut licensing and approval times for small business', a: 0, j: 1, e: 0.15, grp: { biz: 0.6 }, pro: ['Small Business'] }] },
    ],
  },
  // ================================================================ gaming and racing
  {
    id: 'pokiesNsw', name: 'Poker Machine Reform', cat: 'Gaming and Racing', icon: '🎰', issue: 'welfare', desc: 'Cashless gaming, machine numbers and harm minimisation in clubs and pubs.', ln: 'spend:other',
    measures: [
      { id: 'cashless', label: 'Cashless gaming', cur: 0, options: [now('Trials only; cash input limit cut to $500'), { label: 'Mandatory cashless gaming card statewide', a: -0.25, j: -1, s: -0.2, grp: { low: 0.4, biz: -0.3 }, pro: ['Anti-Gambling Advocates', 'Greens', 'Teal Independents'], con: ['ClubsNSW', 'Hotels Association'] }] },
      { id: 'numbers', label: 'Machine numbers', cur: 0, options: [now('Cap of about 95,000 machines, reduced through forfeiture'), { label: 'Cut machines by a third by 2030', a: -0.4, j: -2, s: -0.15, grp: { low: 0.3, biz: -0.4, reg: -0.2 }, pro: ['Anti-Gambling Advocates', 'Greens'], con: ['ClubsNSW', 'Hotels Association', 'Unions'] }] },
      { id: 'hours', label: 'Shutdown hours', cur: 0, options: [now('Machines off from 4am to 9am'), { label: 'Off from midnight to 10am', a: -0.15, s: -0.1, grp: { low: 0.2 }, pro: ['Anti-Gambling Advocates'], con: ['ClubsNSW'] }] },
    ],
  },
  // ================================================================ Aboriginal affairs
  {
    id: 'treatyNsw', name: 'Treaty And Closing The Gap', cat: 'Aboriginal Affairs', icon: '🪃', issue: 'welfare', desc: 'A path to treaty, land rights and Closing the Gap targets.', ln: 'spend:other',
    measures: [
      { id: 'treaty', label: 'Treaty', cur: 0, options: [now('Treaty commissioners consulting communities'), { label: 'Legislate a treaty negotiation framework', a: -0.05, s: -0.4, grp: {}, x: { cohesion: 0.5 }, pro: ['Aboriginal Land Councils', 'Social Progressives', 'Greens'], con: ['Conservatives', 'One Nation'] }, { label: 'End the treaty process', a: 0.02, s: 0.4, x: { cohesion: -0.5 }, pro: ['Conservatives', 'One Nation'], con: ['Aboriginal Land Councils'] }] },
      { id: 'ctg', label: 'Closing the Gap', cur: 0, options: [now('Current programs'), { label: '$300m for community-controlled health and housing', a: -0.3, e: -0.15, grp: { low: 0.3, reg: 0.2 }, x: { 'ctg.life': 0.2, 'ctg.y12': 0.4 }, pro: ['Aboriginal Land Councils', 'Health Advocates'] }] },
    ],
  },
  // ================================================================ democracy and integrity
  {
    id: 'integrityNsw', name: 'Integrity And Elections', cat: 'Democracy and Integrity', icon: '🔍', issue: 'economy', desc: 'ICAC, donations, lobbying and truth in political advertising.', ln: 'spend:other',
    measures: [
      { id: 'icac', label: 'ICAC funding', cur: 0, options: [now('Funded through the Parliament since 2023'), { label: 'A 20% funding increase and public hearings by default', a: -0.01, s: -0.1, x: { 'dem.corrupt': -1, 'dem.trustPol': 1 }, pro: ['Teal Independents', 'Greens'], con: ['Major Party Machines'] }] },
      { id: 'donations', label: 'Political donations', cur: 0, options: [now('Caps, real-time disclosure, developer and gambling donations banned'), { label: 'Cap election spending by third parties further', a: 0, s: 0.05, x: { 'dem.trustPol': 0.5 }, pro: ['Major Party Machines'], con: ['Unions', 'Business Groups', 'Teal Independents'] }] },
      { id: 'truth', label: 'Truth in political advertising', cur: 0, options: [now('Not in force'), { label: 'Truth in advertising laws enforced by the Electoral Commission', a: -0.005, s: -0.1, x: { 'dem.trustPol': 1 }, set: { 'd.truth': 1 }, pro: ['Teal Independents', 'Greens'] }] },
      { id: 'councils', label: 'Local councils', cur: 0, options: [now('128 councils'), { label: 'Allow councils to demerge after the 2016 amalgamations', a: -0.03, s: 0.1, grp: { ret: 0.2 }, pro: ['Residents Groups'], con: ['Economists'] }] },
    ],
  },
  // ================================================================ added: debt, schools, health, roads
  {
    id: 'stateDebtNsw', name: 'Debt And Budget Repair', cat: 'Tax', icon: '📉', issue: 'economy', desc: 'Pay down state debt, sell or keep assets, and savings across government.', ln: 'spend:other',
    measures: [
      { id: 'rule', label: 'Surplus rule', cur: 0, options: [now('No legislated rule'), { label: 'Every surplus pays down state debt', a: 0.4, e: 0.25, grp: { biz: 0.4 }, pro: ['Fiscal Hawks', 'Economists'], con: ['Public Service Association'] }] },
      { id: 'efficiency', label: 'Efficiency dividend', cur: 0, options: [now('None'), { label: '1.5% a year on agencies (not frontline)', a: 0.7, j: -2, e: 0.3, grp: { wk: -0.3 }, pro: ['Fiscal Hawks'], con: ['Public Service Association', 'Unions'] }] },
      { id: 'assets', label: 'State assets', cur: 0, options: [now('Keep what remains in public hands'), { label: 'Lease the remaining ports and land titles office', a: 0.9, e: 0.45, grp: { wk: -0.4 }, pro: ['Fiscal Hawks', 'Business Groups'], con: ['Unions', 'Labor Left'] }] },
    ],
  },
  {
    id: 'classroomsNsw', name: 'Classrooms And Teachers', cat: 'Education and Skills', icon: '🏫', issue: 'education', desc: 'Teacher numbers, phones in schools and new schools in growth areas.', ln: 'spend:education',
    measures: [
      { id: 'teachers', label: 'Teacher shortage', cur: 0, options: [now('Recent pay deal'), { label: '2,000 extra teachers for growth suburbs', a: -0.35, j: 2, e: -0.15, grp: { fam: 0.8 }, x: { 'ed.score': 0.4 }, pro: ['Teachers Federation', 'Families'] }] },
      { id: 'phones', label: 'Phones in schools', cur: 0, options: [now('Banned in public schools'), { label: 'Extend the ban to private schools and add social media lessons', s: 0.1, grp: { fam: 0.4 }, x: { 'ed.score': 0.1 }, pro: ['Families'] }] },
      { id: 'new', label: 'New schools', cur: 0, options: [now('Pipeline as funded'), { label: 'Build 15 new schools in growth areas', a: -0.6, j: 3, grp: { fam: 1, yng: 0.3 }, x: { 'ed.score': 0.3 }, pro: ['Western Sydney Families', 'Teachers Federation'] }] },
    ],
  },
  {
    id: 'emergencyNsw', name: 'Emergency Departments', cat: 'Health', icon: '🚑', issue: 'health', desc: 'Ambulance ramping, urgent care clinics and hospital beds.', ln: 'spend:health',
    measures: [
      { id: 'ramp', label: 'Ambulance ramping', cur: 0, options: [now('Ramping targets only'), { label: 'Legislated 30-minute handover limit, with extra staff', a: -0.4, e: -0.1, grp: { ret: 0.6 }, x: { 'h.edOnTime': 3 }, pro: ['Nurses and Midwives Association', 'Health Advocates'] }] },
      { id: 'urgent', label: 'Urgent care clinics', cur: 0, options: [now('25 clinics'), { label: '25 more urgent care clinics', a: -0.25, grp: { fam: 0.6, reg: 0.3 }, x: { 'h.edOnTime': 1.5 }, pro: ['Health Advocates'] }] },
      { id: 'beds', label: 'Hospital beds', cur: 0, options: [now('Current beds'), { label: '600 new beds in outer suburbs and regions', a: -0.7, j: 2, grp: { ret: 0.6, reg: 0.4 }, x: { 'h.edOnTime': 2, 'h.elective': -3 }, pro: ['Nurses and Midwives Association'], con: ['Fiscal Hawks'] }] },
    ],
  },
];

/** Ready-made packages to start from. */
export const NSW_TEMPLATES: { id: string; name: string; icon: string; desc: string; picks: Record<string, Record<string, number>> }[] = [
  { id: 'nswCostOfLiving', name: 'Cost Of Living Package', icon: '🛒', desc: 'Energy rebates, cheaper tolls and kids’ vouchers.', picks: { costOfLivingNsw: { energy: 1, tolls: 1, kids: 1 } } },
  { id: 'nswHousing', name: 'Build More Homes', icon: '🏗️', desc: 'Density near stations, faster approvals and public homes.', picks: { housingSupplyNsw: { tod: 1, approvals: 1 }, socialHousingNsw: { build: 1 } } },
  { id: 'nswRenters', name: 'A Fair Go For Renters', icon: '🔐', desc: 'Cap rent rises, portable bonds and shared equity.', picks: { rentersNsw: { rentCap: 1, bonds: 1 }, firstHomeNsw: { shared: 1 } } },
  { id: 'nswHospitals', name: 'Fix Our Hospitals', icon: '🏥', desc: 'Safe staffing, ED beds and nurses’ pay.', picks: { hospitalsNsw: { staffing: 1, ed: 1 }, healthWorkforceNsw: { nurses: 1 } } },
  { id: 'nswSchools', name: 'Every School A Great School', icon: '🏫', desc: 'Full funding, teacher pay and free preschool.', picks: { schoolsNsw: { funding: 1, teachers: 1 }, earlyLearningNsw: { preschool: 1 } } },
  { id: 'nswWest', name: 'Back Western Sydney', icon: '🚇', desc: 'Metro extensions, new buses and new schools.', picks: { publicTransportNsw: { metro: 1, buses: 1 }, schoolsNsw: { growth: 1 } } },
  { id: 'nswCrime', name: 'Tough On Crime', icon: '🚔', desc: 'More police, tougher bail and mandatory minimums.', picks: { policingNsw: { numbers: 1, knives: 1 }, bailYouthNsw: { bail: 1 }, courtsNsw: { sentencing: 1 } } },
  { id: 'nswClimate', name: 'Clean Energy Superpower', icon: '⚡', desc: 'Faster transmission, home batteries and a stronger target.', picks: { energyNsw: { rez: 1, storage: 1 }, netZeroNsw: { target: 1 } } },
  { id: 'nswBush', name: 'Back The Bush', icon: '🌾', desc: 'Regional roads, water security and rural doctors.', picks: { roadsNsw: { regional: 1 }, regionalNsw: { water: 1, trust: 1 }, hospitalsNsw: { regional: 1 } } },
  { id: 'nswPokies', name: 'Pokies Reform', icon: '🎰', desc: 'Cashless gaming and fewer machines.', picks: { pokiesNsw: { cashless: 1, numbers: 1 } } },
];

export const NSW_AGENDA_TITLE: Record<string, string> = {
  Tax: 'State Revenue Legislation Amendment',
  Health: 'Health Legislation Amendment',
  'Education and Skills': 'Education Legislation Amendment',
  'Housing and Planning': 'Environmental Planning and Assessment Amendment',
  'Transport and Roads': 'Transport Administration Amendment',
  'Police and Justice': 'Crimes Legislation Amendment',
  'Families and Communities': 'Children and Young Persons Legislation Amendment',
  'Energy and Environment': 'Climate Change and Energy Legislation Amendment',
  'Regional NSW': 'Primary Industries Legislation Amendment',
  'Workplace and Public Sector': 'Industrial Relations Amendment',
  'Gaming and Racing': 'Gaming Machines Amendment',
  'Aboriginal Affairs': 'Aboriginal Land Rights Amendment',
  'Democracy and Integrity': 'Electoral Legislation Amendment',
};

// ---------------------------------------------------------------- laws in force at the start
const L = (id: string, name: string, portfolio: string, year: number, by: string, what: string, cost: number, effects: string[], support: number, econ: number, social: number, extra: Partial<StartingLaw> = {}): StartingLaw =>
  ({ id, name, portfolio: portfolio as StartingLaw['portfolio'], year, by, what, cost, effects, support, lean: { econ, social }, ...extra });
export const NSW_STARTING_LAWS: StartingLaw[] = [
  L('healthServices', 'Health Services Act', 'Health', 1997, 'Coalition', 'Runs the public hospital system through Local Health Districts and NSW Ambulance.', -37, ['h.edOnTime', 'h.elective'], 85, -0.3, 0),
  L('vad', 'Voluntary Assisted Dying Act', 'Health', 2022, 'Conscience vote', 'Lets terminally ill adults with decision-making capacity request assistance to die, under strict safeguards.', -0.03, ['h.sat'], 72, 0, -0.5),
  L('abortion', 'Abortion Law Reform Act', 'Health', 2019, 'Conscience vote', 'Removed abortion from the Crimes Act and regulates it as health care.', 0, [], 64, 0, -0.5),
  L('education', 'Education Act', 'Education and Skills', 1990, 'Coalition', 'Free, compulsory and secular public education, and registration of non-government schools.', -25.5, ['ed.score', 'ed.y12'], 84, -0.2, 0),
  L('tafeAct', 'TAFE Commission Act', 'Education and Skills', 1990, 'Coalition', 'Establishes TAFE NSW as the public vocational training provider.', -2.2, ['jobs.skilled'], 78, -0.2, 0),
  L('tenancies', 'Residential Tenancies Act', 'Housing and Planning', 2010, 'Labor', 'Renters’ rights, amended in 2025 to end no-grounds evictions and make it easier to keep pets.', 0, ['rent.afford'], 70, -0.3, -0.1),
  L('planningAct', 'Environmental Planning and Assessment Act', 'Housing and Planning', 1979, 'Labor', 'The planning system: local plans, development approvals and state significant projects.', -0.4, ['housing.supply'], 52, 0, 0),
  L('housingAct', 'Housing Act', 'Housing and Planning', 2001, 'Labor', 'Social housing, now run by Homes NSW.', -4, ['homeless.total'], 74, -0.4, 0),
  L('transportAdmin', 'Transport Administration Act', 'Transport and Roads', 1988, 'Coalition', 'Transport for NSW, Sydney Trains, Metro and the public transport network.', -21, ['inf.congestion', 'inf.score'], 76, -0.1, 0),
  L('tollRelief', '$60 weekly toll cap', 'Transport and Roads', 2024, 'Labor', 'Motorists are refunded tolls above $60 a week.', -0.35, ['cpi.p.transport'], 74, -0.2, 0),
  L('crimes', 'Crimes Act', 'Police and Justice', 1900, 'Colonial Parliament', 'The main criminal law of the state.', 0, ['cr.rate'], 80, 0, 0.1),
  L('bail', 'Bail Act', 'Police and Justice', 2013, 'Coalition', 'Who gets bail. Tightened in 2024 for young people charged with serious break-ins, and for serious domestic violence offences.', -0.1, ['cr.incarc'], 58, 0, 0.3),
  L('police', 'Police Act', 'Police and Justice', 1990, 'Coalition', 'Establishes the NSW Police Force and the Commissioner.', -5.2, ['cr.property', 'cr.violent'], 82, 0, 0.2),
  L('dv', 'Crimes (Domestic and Personal Violence) Act', 'Police and Justice', 2007, 'Labor', 'Apprehended violence orders and, since July 2024, a coercive control offence.', -0.3, ['cr.fdv'], 86, 0, 0),
  L('drugs', 'Drug Misuse and Trafficking Act', 'Police and Justice', 1985, 'Labor', 'Drug offences, with criminal infringement notices for small quantities since 2024.', -0.2, ['cr.drug'], 55, 0, 0.3),
  L('care', 'Children and Young Persons (Care and Protection) Act', 'Families and Communities', 1998, 'Labor', 'Child protection, out-of-home care and the Children’s Court.', -3.5, ['pov.child'], 80, -0.2, 0),
  L('netZero', 'Climate Change (Net Zero Future) Act', 'Energy and Environment', 2023, 'Labor', 'Legislates emissions cuts of 50% by 2030, 70% by 2035 and net zero by 2050, with a Net Zero Commission.', 0, ['env.emissions'], 63, -0.2, -0.4),
  L('roadmap', 'Electricity Infrastructure Investment Act', 'Energy and Environment', 2020, 'Coalition', 'The Electricity Infrastructure Roadmap: Renewable Energy Zones, transmission and long-term contracts.', -0.6, ['env.renew', 'inf.power'], 66, 0, -0.2),
  L('biodiversity', 'Biodiversity Conservation Act', 'Energy and Environment', 2016, 'Coalition', 'Threatened species, biodiversity offsets and native vegetation.', -0.2, ['env.pollution'], 60, 0, -0.1),
  L('rightToFarm', 'Right to Farm Act', 'Regional NSW', 2019, 'Coalition', 'Protects farmers from nuisance claims and trespass.', 0, [], 68, 0.2, 0.2),
  L('irAct', 'Industrial Relations Act', 'Workplace and Public Sector', 1996, 'Labor', 'Awards and bargaining for the state public sector, with the Industrial Relations Commission.', 0, ['wages'], 58, -0.3, 0),
  L('gaming', 'Gaming Machines Act', 'Gaming and Racing', 2001, 'Labor', 'Licensing, caps and harm minimisation for poker machines in clubs and hotels.', 4, ['cr.rate'], 44, 0.2, 0),
  L('payrollTaxAct', 'Payroll Tax Act', 'Tax', 2007, 'Labor', '5.45% of wages paid above a $1.2 million threshold.', 14.6, ['biz.score'], 38, 0.1, 0, { area: 'payrollTax' }),
  L('duties', 'Duties Act', 'Tax', 1997, 'Labor', 'Transfer duty on property, with no duty for first home buyers up to $800,000.', 11.2, ['home.own'], 32, 0.1, 0, { area: 'transferDuty' }),
  L('landTaxAct', 'Land Tax Management Act', 'Tax', 1956, 'Labor', 'An annual tax of 1.6% on investment and commercial land above the threshold. Homes and farms are exempt.', 7.1, ['rent.afford'], 40, -0.1, 0, { area: 'landTax' }),
  L('alrAct', 'Aboriginal Land Rights Act', 'Aboriginal Affairs', 1983, 'Labor', 'Land councils and claims to Crown land, the first land rights law in NSW.', -0.1, ['cohesion'], 66, -0.2, -0.3),
  L('icac', 'Independent Commission Against Corruption Act', 'Democracy and Integrity', 1988, 'Coalition', 'An independent commission with royal commission powers to expose corruption in the public sector.', -0.04, ['dem.corrupt', 'dem.trustParl'], 80, 0, -0.1),
  L('funding', 'Electoral Funding Act', 'Democracy and Integrity', 2018, 'Coalition', 'Donation caps and bans (property developers, tobacco, alcohol and gambling), spending caps and public funding.', -0.05, ['dem.score'], 72, 0, 0),
  L('electoral', 'Electoral Act', 'Democracy and Integrity', 2017, 'Coalition', 'Fixed four-year terms, optional preferential voting and the NSW Electoral Commission.', -0.3, ['el.turnout', 'el.informal'], 70, 0, 0),
  L('conversion', 'Conversion Practices Ban Act', 'Families and Communities', 2024, 'Labor', 'Bans practices that try to change or suppress a person’s sexuality or gender identity, in force from April 2025.', 0, [], 63, 0, -0.5),
  L('truthNsw', 'Truth in political advertising', 'Democracy and Integrity', 0, '', 'Would make materially false electoral advertising an offence.', -0.005, ['dem.trustPol'], 84, 0, -0.2, { status: 'notInForce', settings: ['d.truth'], inForceWhen: { key: 'd.truth', value: 1 } }),
];
