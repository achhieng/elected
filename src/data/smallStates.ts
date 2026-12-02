// Western Australia, South Australia, Tasmania, the ACT and the Northern Territory: each
// parliament's results, parties, ministry, Budget, laws and policies. The policy catalogue and tax
// levers are shared with New South Wales and re-worded for each place, with that place's settings
// where they differ (as Queensland and Victoria do).
//
// Sources: WAEC 2025, ECSA 2026, TEC 2025, Elections ACT 2024 and NTEC 2024 results (via Wikipedia
// and Antony Green's results pages); the 2025–26 Budget papers of each government; the statutes named.
import type { CatPolicy, CatFx } from './catalogue';
import type { PolicyArea, Provision } from './policies';
import type { StartingLaw } from './australia';
import { NSW_CATALOGUE, NSW_CATEGORIES, NSW_CUTS, NSW_SPEND_FX, NSW_TAX_AREAS, NSW_TEMPLATES, NSW_AGENDA_TITLE } from './nsw';

type Dept = { id: string; name: string; role: string; areas: string[]; cats: string[]; base: number };
type Line = { id: string; name: string; base: number; info: string };

/** Everything that differs between the new parliaments, for the factory below. */
export interface Spec {
  key: string;
  regional: string;
  words: [RegExp, string][];
  now: Record<string, string>;
  taxHelp: Record<string, string>;
  taxScale: Record<string, number>;
  /** revenue per point of payroll and land tax ($bn), and the state's own resource lever */
  payroll: number;
  land: number;
  pokies: number;
  royalty?: { label: string; a: number; help: string };
}

// the NSW wording every place replaces (the place-specific ones come first)
export const common = (city: string, place: string, abbr: string): [RegExp, string][] => [
  [/Western Sydney Motorists/g, 'Outer-Suburban Motorists'],
  [/Back Western Sydney/g, `Back Outer ${city}`],
  [/Western Sydney/g, `outer ${city}`],
  [/Greater Sydney/g, `Greater ${city}`],
  [/Sydney/g, city],
  [/Macquarie Street/g, 'Parliament House'],
  [/New South Wales/g, place],
  [/\bNSW\b/g, abbr],
  [/ClubsNSW/g, 'the clubs lobby'],
  [/Opal/g, 'travel card'],
  [/ICAC/g, 'the integrity commission'],
  [/icare scheme reforms/g, 'Workers compensation scheme reforms'],
];

function makeReword(spec: Spec) {
  return function reword<T>(x: T): T {
    if (typeof x === 'string') {
      if (spec.now[x]) return spec.now[x] as T;
      let s: string = x;
      for (const [re, to] of spec.words) s = s.replace(re, to);
      return (spec.now[s] ?? s) as T;
    }
    if (Array.isArray(x)) return x.map(reword) as T;
    if (x && typeof x === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(x as Record<string, unknown>)) out[k] = typeof v === 'function' ? v : k === 'id' || k === 'ln' || k === 'line' || k === 'issue' ? v : reword(v);
      return out as T;
    }
    return x;
  };
}

export function build(spec: Spec) {
  const reword = makeReword(spec);
  const categories = NSW_CATEGORIES.map((c) => (c === 'Regional NSW' ? spec.regional : c));
  const catalogue: CatPolicy[] = NSW_CATALOGUE.map((p) => ({ ...reword(p), cat: p.cat === 'Regional NSW' ? spec.regional : p.cat }));
  const templates = NSW_TEMPLATES.map((t) => ({ ...t, name: reword(t.name), desc: reword(t.desc) }));
  const agendaTitle: Record<string, string> = { ...NSW_AGENDA_TITLE, [spec.regional]: NSW_AGENDA_TITLE['Regional NSW'] ?? 'Primary Industries Legislation Amendment' };
  const taxAreas: PolicyArea[] = NSW_TAX_AREAS.map((a) => ({
    ...a,
    provisions: a.provisions.map((p) => ({ ...p, help: spec.taxHelp[`${a.id}.${p.id}`] ?? p.help })),
    model: (p: Record<string, number>) => {
      const r = a.model(p);
      return { ...r, annual: r.annual * (spec.taxScale[a.id] ?? 0.1) };
    },
  }));
  const fundingTax: Provision[] = [
    { id: 'tax.payroll', label: 'Payroll tax rate', min: 0, max: 1, step: 0.25, default: 0, unit: 'pts', left: 0.25, right: 0, help: `About $${spec.payroll}bn a year per point`, perUnit: { a: spec.payroll, g: -0.03, j: -2, e: -0.12, grp: { biz: -1.2, wk: -0.2 }, ln: 'tax:payroll' } },
    ...(spec.land > 0 ? [{ id: 'tax.land', label: 'Land tax rate', min: 0, max: 0.6, step: 0.1, default: 0, unit: 'pts', left: 0.2, right: 0, help: `About $${spec.land}bn a year per point`, perUnit: { a: spec.land, e: -0.15, grp: { biz: -0.6, rnt: -0.3, ret: -0.3 }, ln: 'tax:land' } } as Provision] : []),
    { id: 'tax.pokies', label: 'Gaming machine tax', min: 0, max: 5, step: 1, default: 0, unit: 'pts', left: 2, right: 0, help: `About $${spec.pokies}bn a year per point`, perUnit: { a: spec.pokies, e: -0.05, s: -0.05, grp: { biz: -0.08 }, ln: 'tax:gambling' } },
    ...(spec.royalty ? [{ id: 'tax.coal', label: spec.royalty.label, min: 0, max: 3, step: 0.5, default: 0, unit: 'pts', left: 1, right: 0, help: spec.royalty.help, perUnit: { a: spec.royalty.a, j: -0.4, e: -0.08, grp: { reg: -0.2 }, ln: 'tax:royalties' } } as Provision] : []),
  ];
  return {
    categories, catalogue, templates, agendaTitle, taxAreas, taxIds: taxAreas.map((a) => a.id), fundingTax,
    spendFx: { ...NSW_SPEND_FX, regional: { ...NSW_SPEND_FX.regional, name: spec.regional === 'City Services' ? 'City services' : `${spec.regional} and agriculture` } },
    cuts: NSW_CUTS.map(([id, pct, fx]) => [id, pct, fx]) as [string, number, CatFx][],
  };
}

export const L = (id: string, name: string, portfolio: string, year: number, by: string, what: string, cost: number, effects: string[], support: number, econ: number, social: number, extra: Partial<StartingLaw> = {}): StartingLaw =>
  ({ id, name, portfolio: portfolio as StartingLaw['portfolio'], year, by, what, cost, effects, support, lean: { econ, social }, ...extra });

// ================================================================= Western Australia
/** 2025 Legislative Assembly primary vote by bloc (WAEC). */
export const WA_PRIMARY_2025 = { ALP: 41.43, COAL: 33.17, GRN: 11.06, ONP: 4.0, IND: 3.44, OTH: 6.9 };
export const WA_TPP_2025 = 57.2;
/** The Legislative Council elected in 2025: 37 members from one statewide electorate. */
export const WA_LC: Record<string, Record<string, number>> = { WA: { ALP: 16, LIB: 10, GRN: 4, NAT: 2, ONP: 2, LCA: 1, AJP: 1, ACP: 1 } };
const WA_SPEC: Spec = {
  key: 'wa', regional: 'Regional WA',
  words: [
    [/Build the Western Harbour Tunnel and M6 stage 2 sooner/g, 'Build the Tonkin Highway extension sooner'],
    [/Commit to Metro extensions to Macarthur and Tallawong–St Marys/g, 'Commit to METRONET extensions to Two Rocks and Byford'],
    [/Western Sydney Airport line/g, 'Ellenbrook line'],
    [/Sydney Metro/g, 'METRONET'],
    [/Metro West/g, 'METRONET'],
    [/Homes NSW/g, 'the Housing Authority'],
    [/TAFE NSW/g, 'TAFE WA'],
    [/Service NSW/g, 'ServiceWA'],
    [/NSW Health/g, 'WA Health'],
    [/NSW Police/g, 'WA Police'],
    [/Transport for NSW/g, 'the Department of Transport'],
    [/Newcastle/g, 'Bunbury'],
    [/Wollongong/g, 'Mandurah'],
    [/Illawarra/g, 'the South West'],
    [/Central Coast/g, 'Peel'],
    [/Hunter/g, 'the Pilbara'],
    [/Eraring/g, 'Muja'],
    [/Great Koala National Park/g, 'new South West national parks'],
    [/Net Zero Future Act/g, 'Climate Change and Greenhouse Gas Reduction Act'],
    [/Regional NSW/g, 'Regional WA'],
    ...common('Perth', 'Western Australia', 'WA'),
  ],
  now: {
    'Opal fares with a $50 weekly cap': 'Fares capped at the two-zone price; free travel for students',
    'Metro West and the Western Sydney Airport line under construction': 'METRONET: the Ellenbrook and Thornlie–Cockburn lines open',
    'Metro West and Western Sydney Airport line under construction': 'METRONET: the Ellenbrook and Thornlie–Cockburn lines open',
    '50% below 2005 by 2030, 70% by 2035, net zero by 2050': '80% below 2020 for government by 2030; net zero by 2050',
    'Eraring kept open to 2027, possibly 2029': 'State-owned coal power stations close by 2030',
    'Announced in 2025: logging paused in 176,000 hectares': 'Native forest logging ended in 2024',
    'Cap of about 95,000 machines, reduced through forfeiture': 'No poker machines outside the Crown Perth casino',
    'Trials only; cash input limit cut to $500': 'No pokies in pubs and clubs at all',
    'About 17,000 sworn officers, with vacancies': 'About 7,000 sworn officers, with a recruitment drive',
    'Banned since May 2025: landlords need a reason': 'Rent rises once a year since 2024; no-grounds evictions allowed',
    'Treaty commissioners consulting communities': 'No treaty process; the 2021 cultural heritage law was repealed in 2023',
    'Funded through the Parliament since 2023': 'The Corruption and Crime Commission, funded by the government',
    '128 councils': '137 local governments',
    'Housing Delivery Authority fast-tracks large projects': 'The State Development Assessment Unit fast-tracks big projects',
  },
  taxHelp: {
    'payrollTax.rate': 'Now 5.5% of wages above the threshold',
    'payrollTax.threshold': 'Now $1 million of wages a year',
    'transferDuty.fhb': 'Now no duty for first home buyers up to $500,000',
    'landTax.threshold': 'Now $300,000 of land value',
    'royalties.coal': 'Iron ore royalties: 7.5% of value (fines 5%)',
  },
  taxScale: { payrollTax: 0.34, transferDuty: 0.32, landTax: 0.14, gamblingTax: 0.15, royalties: 3.8, motorTax: 0.36 },
  payroll: 0.9, land: 0.6, pokies: 0.02, royalty: { label: 'Iron ore royalty rate', a: 1.2, help: 'About $1.2bn a year per point at today’s prices' },
};
const WA_X = build(WA_SPEC);
export const WA_PACK = {
  ...WA_X,
  primary: WA_PRIMARY_2025, tpp: WA_TPP_2025, lc: WA_LC, government: 'labor' as const, regionalName: 'Regional WA', leaderSince: '2023-06-08',
  branch: {
    SOC: { name: 'WA Socialists', short: 'Socialists', blurb: 'The socialist party in Western Australia: public ownership, renters and workers first.' },
    ALP: { name: 'WA Labor', blurb: 'The Western Australian branch of the Labor Party, in government since 2017 and re-elected in a landslide in March 2025.' },
    LIB: { name: 'Liberal Party (WA)', blurb: 'The WA Division of the Liberal Party: seven seats in the Assembly after 2025, rebuilding in the western suburbs.' },
    NAT: { name: 'Nationals WA', blurb: 'The Nationals in Western Australia, an independent party (not in coalition) that speaks for the wheatbelt and the regions.' },
    GRN: { name: 'Greens WA', blurb: 'The Greens in Western Australia: four seats in the Legislative Council.' },
    ONP: { name: 'One Nation WA', blurb: "Pauline Hanson's One Nation in Western Australia, with two members of the Council." },
  },
  salience: { economy: 8, housing: 9, health: 8, welfare: 3, climate: 4, immigration: 2, crime: 6, transport: 5, defence: 1, education: 5 },
  ministry: ['Treasury', 'Finance', 'Health', 'Education', 'Transport', 'Police', 'Attorney-General', 'Housing', 'Planning & Lands', 'Energy', 'Environment', 'Regional Development', 'Agriculture', 'Mines & Petroleum', 'Child Protection', 'Mental Health', 'Training', 'Water', 'State Development', 'Aboriginal Affairs'],
  departments: [
    { id: 'waTreasury', name: 'Department of Treasury', role: 'Treasury', areas: ['payrollTax', 'transferDuty', 'landTax', 'gamblingTax', 'royalties', 'motorTax'], cats: ['Tax'], base: 70 },
    { id: 'waDpc', name: 'Department of the Premier and Cabinet', role: 'Prime Minister', areas: [], cats: ['Democracy and Integrity', 'Aboriginal Affairs'], base: 64 },
    { id: 'waHealth', name: 'WA Health', role: 'Health', areas: [], cats: ['Health'], base: 54 },
    { id: 'waEd', name: 'Department of Education', role: 'Education', areas: [], cats: ['Education and Skills'], base: 62 },
    { id: 'waTransport', name: 'Department of Transport and Major Infrastructure', role: 'Transport', areas: [], cats: ['Transport and Roads'], base: 63 },
    { id: 'waPolice', name: 'WA Police Force', role: 'Police', areas: [], cats: ['Police and Justice'], base: 58 },
    { id: 'waHousing', name: 'Department of Housing and Works', role: 'Housing', areas: [], cats: ['Housing and Planning'], base: 50 },
    { id: 'waCommunities', name: 'Department of Communities', role: 'Child Protection', areas: [], cats: ['Families and Communities'], base: 53 },
    { id: 'waEnergy', name: 'Department of Energy and Economic Diversification', role: 'Energy', areas: [], cats: ['Energy and Environment'], base: 60 },
    { id: 'waDpird', name: 'Department of Primary Industries and Regional Development', role: 'Regional Development', areas: [], cats: ['Regional WA'], base: 61 },
  ] as Dept[],
  portfolios: [
    { id: 'health', name: 'Health', base: 14.0, info: 'Public hospitals, St John ambulance contracts and mental health.' },
    { id: 'education', name: 'Education and training', base: 8.5, info: 'Public schools, TAFE and the free TAFE courses.' },
    { id: 'transport', name: 'Transport and main roads', base: 4.0, info: 'Transperth, METRONET and Main Roads.' },
    { id: 'justice', name: 'Police, justice and corrections', base: 4.5, info: 'WA Police, the courts and prisons.' },
    { id: 'social', name: 'Communities, child protection and disability', base: 3.5, info: 'Child protection, family violence services, disability and seniors.' },
    { id: 'housing', name: 'Housing and homelessness', base: 1.5, info: 'Social housing and homelessness services.' },
    { id: 'environment', name: 'Energy, climate and environment', base: 1.2, info: 'Synergy and Western Power support, national parks and the energy transition.' },
    { id: 'regional', name: 'Regional WA and agriculture', base: 2.5, info: 'Royalties for Regions, primary industries and biosecurity.' },
    { id: 'interest', name: 'Interest on debt', base: 1.3, info: 'Interest on borrowings through the WA Treasury Corporation.' },
    { id: 'other', name: 'Premier, Cabinet and other', base: 6.0, info: 'The Premier’s department, Treasury and grants to local government.' },
  ] as Line[],
  revenue: [
    { id: 'gst', name: 'GST payments from the Commonwealth', base: 7.4, info: 'WA’s GST share, held up by the 70-cent floor since 2019.' },
    { id: 'grants', name: 'Other Commonwealth grants', base: 11.0, info: 'Hospital, schools, disability and infrastructure funding from Canberra.' },
    { id: 'payroll', name: 'Payroll tax', base: 5.0, info: '5.5% of wages above $1 million.' },
    { id: 'duty', name: 'Transfer duty', base: 3.6, info: 'Stamp duty on property sales.' },
    { id: 'land', name: 'Land tax', base: 1.0, info: 'An annual tax on investment land above $300,000.' },
    { id: 'gambling', name: 'Gambling taxes', base: 0.6, info: 'The casino tax, lotteries and betting. WA has no pokies in pubs and clubs.' },
    { id: 'motor', name: 'Motor vehicle taxes', base: 1.3, info: 'Registration fees and vehicle licence duty.' },
    { id: 'insurance', name: 'Insurance duties', base: 0.9, info: 'Duty on general insurance premiums.' },
    { id: 'otherTax', name: 'Other taxes', base: 0.6, info: 'The emergency services levy and other charges.' },
    { id: 'royalties', name: 'Iron ore and mineral royalties', base: 11.0, info: 'Iron ore royalties at 7.5% of value, plus gold, lithium and other minerals.' },
    { id: 'sales', name: 'Sales of goods and services', base: 3.5, info: 'Fees, fares, charges and rents.' },
    { id: 'otherRev', name: 'Interest, dividends and other revenue', base: 4.6, info: 'Dividends from Synergy, Western Power, Water Corporation and the ports.' },
  ] as Line[],
  gsp: 450, debtPct: 6.5, holders: {} as Record<string, string>,
  startingLaws: [
    L('healthServices', 'Health Services Act', 'Health', 2016, 'Coalition', 'Runs public hospitals through five health service providers.', -14.0, ['h.edOnTime', 'h.elective'], 82, -0.3, 0),
    L('vadWa', 'Voluntary Assisted Dying Act', 'Health', 2019, 'Conscience vote', 'The first assisted dying law in the country’s west, in force since 2021.', -0.02, ['h.sat'], 72, 0, -0.5),
    L('schoolEd', 'School Education Act', 'Education and Skills', 1999, 'Labor', 'Free public schooling to Year 12, with free kindy and TAFE alongside.', -8.5, ['ed.score', 'ed.y12'], 84, -0.2, 0),
    L('rtaWa', 'Residential Tenancies Act', 'Housing and Planning', 1987, 'Labor', 'Renters’ rights, with rent rises limited to once a year and pets allowed since 2024.', 0, ['rent.afford'], 64, -0.2, 0),
    L('planningWa', 'Planning and Development Act', 'Housing and Planning', 2005, 'Labor', 'The planning system, with the State Development Assessment Unit for big projects since 2020.', -0.3, ['housing.supply'], 52, 0, 0),
    L('metronet', 'Public Transport Authority Act', 'Transport and Roads', 2003, 'Labor', 'Transperth, the train lines and METRONET.', -4.0, ['inf.congestion', 'inf.score'], 78, -0.1, 0),
    L('criminalCodeWa', 'Criminal Code', 'Police and Justice', 1913, 'Ministerial', 'Western Australia’s main criminal law.', 0, ['cr.rate'], 80, 0, 0.1),
    L('policeWa', 'Police Act', 'Police and Justice', 1892, 'Ministerial', 'Establishes the WA Police Force.', -2.5, ['cr.property', 'cr.violent'], 80, 0, 0.2),
    L('fvWa', 'Family Violence Legislation Reform Act', 'Police and Justice', 2020, 'Labor', 'Tougher penalties for family violence; coercive control laws planned.', -0.3, ['cr.fdv'], 86, 0, 0),
    L('casino', 'Casino Control Act', 'Gaming and Racing', 1984, 'Labor', 'Licenses Crown Perth: the only place in the state with poker machines.', 0.6, ['cr.rate'], 70, 0, 0.3),
    L('ccc', 'Corruption, Crime and Misconduct Act', 'Democracy and Integrity', 2003, 'Labor', 'The Corruption and Crime Commission investigates misconduct in the public sector.', -0.04, ['dem.corrupt', 'dem.trustParl'], 76, 0, -0.1),
    L('electoralWa', 'Electoral Act', 'Democracy and Integrity', 1907, 'Labor', 'Fixed four-year terms and, since 2025, one statewide electorate for the Legislative Council.', -0.2, ['el.turnout', 'el.informal'], 66, 0, 0),
    L('payrollWa', 'Pay-roll Tax Assessment Act', 'Tax', 2002, 'Labor', '5.5% of wages above $1 million.', 5.0, ['biz.score'], 38, 0.1, 0, { area: 'payrollTax' }),
    L('dutiesWa', 'Duties Act', 'Tax', 2008, 'Labor', 'Transfer duty, with no duty for first home buyers up to $500,000.', 3.6, ['home.own'], 34, 0.1, 0, { area: 'transferDuty' }),
    L('landTaxWa', 'Land Tax Act', 'Tax', 2002, 'Labor', 'An annual tax on investment land. Homes are exempt.', 1.0, ['rent.afford'], 40, -0.1, 0, { area: 'landTax' }),
    L('miningWa', 'Mining Act', 'Tax', 1978, 'Coalition', 'Mining tenements and royalties: 7.5% on iron ore, the state’s biggest earner.', 11.0, ['biz.score'], 64, 0.1, 0, { area: 'royalties' }),
  ] as StartingLaw[],
  inPlay: ['ALP', 'LIB', 'NAT', 'GRN', 'ONP', 'IND', 'ACP', 'LCA', 'SFF', 'AJP', 'LBT'],
  economy: { unemployment: 3.6, inflation: 2.8, cashRate: 3.85, growth: 2.6, wages: 3.6, budget: 0.6 },
  turnout: 85.6,
};

// ================================================================= South Australia
/** 2026 House of Assembly primary vote by bloc (ECSA). */
export const SA_PRIMARY_2026 = { ALP: 37.47, COAL: 18.92, GRN: 10.37, ONP: 22.88, IND: 5.24, OTH: 5.12 };
export const SA_TPP_2026 = 55.7;
/** The Legislative Council: 22 members; the class elected in 2026 sits until 2034. */
export const SA_LC: Record<string, Record<string, number>> = { SA: { ALP: 8, LIB: 6, ONP: 4, GRN: 2, FF: 1, IND: 1 } };
export const SA_LC_CONTINUING: Record<string, Record<string, number>> = { SA: { ALP: 4, ONP: 3, LIB: 2, GRN: 1, FF: 1 } };
const SA_SPEC: Spec = {
  key: 'sa', regional: 'Regional SA',
  words: [
    [/Build the Western Harbour Tunnel and M6 stage 2 sooner/g, 'Finish the River Torrens to Darlington motorway sooner'],
    [/Commit to Metro extensions to Macarthur and Tallawong–St Marys/g, 'Commit to tram extensions to the north-east and Norwood'],
    [/Western Sydney Airport line/g, 'Gawler line'],
    [/Sydney Metro/g, 'Adelaide Metro'],
    [/Metro West/g, 'the T2D motorway'],
    [/Homes NSW/g, 'Housing SA'],
    [/TAFE NSW/g, 'TAFE SA'],
    [/Service NSW/g, 'Service SA'],
    [/NSW Health/g, 'SA Health'],
    [/NSW Police/g, 'SA Police'],
    [/Transport for NSW/g, 'the Department for Infrastructure and Transport'],
    [/Newcastle/g, 'Whyalla'],
    [/Wollongong/g, 'Mount Gambier'],
    [/Illawarra/g, 'the Limestone Coast'],
    [/Central Coast/g, 'the Fleurieu'],
    [/Hunter/g, 'the Upper Spencer Gulf'],
    [/Eraring/g, 'Torrens Island'],
    [/Great Koala National Park/g, 'new conservation parks'],
    [/Net Zero Future Act/g, 'Climate Change and Greenhouse Emissions Reduction Act'],
    [/Regional NSW/g, 'Regional SA'],
    ...common('Adelaide', 'South Australia', 'SA'),
  ],
  now: {
    'Opal fares with a $50 weekly cap': 'Metrocard fares; free travel for seniors at all times',
    'Metro West and the Western Sydney Airport line under construction': 'The River Torrens to Darlington motorway under construction',
    'Metro West and Western Sydney Airport line under construction': 'The River Torrens to Darlington motorway under construction',
    '50% below 2005 by 2030, 70% by 2035, net zero by 2050': '60% below 2005 by 2030, net zero by 2050',
    'Eraring kept open to 2027, possibly 2029': 'No coal power stations: wind, solar and gas',
    'Announced in 2025: logging paused in 176,000 hectares': 'Plantation forestry only',
    'Cap of about 95,000 machines, reduced through forfeiture': 'About 12,000 machines in hotels and clubs',
    'About 17,000 sworn officers, with vacancies': 'About 4,600 sworn officers, with a recruitment drive',
    'Banned since May 2025: landlords need a reason': 'No-grounds evictions banned since 2024',
    'Treaty commissioners consulting communities': 'A First Nations Voice to Parliament since 2024',
    'Funded through the Parliament since 2023': 'The ICAC, with its powers trimmed in 2021',
    '128 councils': '68 councils',
    'Ratios being phased into emergency departments': 'Ambulance ramping still above target',
  },
  taxHelp: {
    'payrollTax.rate': 'Now 4.95% of wages above the threshold',
    'payrollTax.threshold': 'Now $1.5 million of wages a year',
    'transferDuty.fhb': 'Now no duty for first home buyers on new homes',
    'landTax.threshold': 'Now $826,000 of land value',
  },
  taxScale: { payrollTax: 0.12, transferDuty: 0.14, landTax: 0.11, gamblingTax: 0.15, royalties: 0.14, motorTax: 0.25 },
  payroll: 0.35, land: 0.45, pokies: 0.04, royalty: { label: 'Mineral royalty rate', a: 0.08, help: 'About $0.08bn a year per point' },
};
const SA_X = build(SA_SPEC);
export const SA_PACK = {
  ...SA_X,
  primary: SA_PRIMARY_2026, tpp: SA_TPP_2026, lc: SA_LC, lcContinuing: SA_LC_CONTINUING, government: 'labor' as const, regionalName: 'Regional SA', leaderSince: '2022-03-21',
  branch: {
    SOC: { name: 'SA Socialists', short: 'Socialists', blurb: 'The socialist party in South Australia: public ownership, renters and workers first.' },
    ALP: { name: 'SA Labor', blurb: 'The South Australian branch of the Labor Party, in government since 2022 and returned with a bigger majority in March 2026.' },
    LIB: { name: 'Liberal Party (SA)', blurb: 'The SA Division of the Liberal Party, reduced to five seats in 2026.' },
    NAT: { name: 'Nationals SA', blurb: 'The Nationals in South Australia, with a small vote in the South East and the Riverland.' },
    GRN: { name: 'Greens SA', blurb: 'The Greens in South Australia, with members in the Legislative Council.' },
    ONP: { name: 'One Nation SA', blurb: "Pauline Hanson's One Nation in South Australia: four seats in the House of Assembly after its 2026 breakthrough." },
  },
  salience: { economy: 8, housing: 8, health: 9, welfare: 4, climate: 4, immigration: 3, crime: 5, transport: 5, defence: 2, education: 5 },
  ministry: ['Treasury', 'Finance', 'Health & Wellbeing', 'Education', 'Infrastructure & Transport', 'Police', 'Attorney-General', 'Housing & Urban Development', 'Planning', 'Energy & Mining', 'Environment & Water', 'Regional Development', 'Primary Industries', 'Defence & Space Industries', 'Child Protection', 'Mental Health', 'Skills', 'Trade & Investment', 'Tourism', 'Aboriginal Affairs'],
  departments: [
    { id: 'saTreasury', name: 'Department of Treasury and Finance', role: 'Treasury', areas: ['payrollTax', 'transferDuty', 'landTax', 'gamblingTax', 'royalties', 'motorTax'], cats: ['Tax'], base: 68 },
    { id: 'saDpc', name: 'Department of the Premier and Cabinet', role: 'Prime Minister', areas: [], cats: ['Democracy and Integrity', 'Aboriginal Affairs'], base: 62 },
    { id: 'saHealth', name: 'SA Health', role: 'Health & Wellbeing', areas: [], cats: ['Health'], base: 48 },
    { id: 'saEd', name: 'Department for Education', role: 'Education', areas: [], cats: ['Education and Skills'], base: 62 },
    { id: 'saDit', name: 'Department for Infrastructure and Transport', role: 'Infrastructure & Transport', areas: [], cats: ['Transport and Roads'], base: 58 },
    { id: 'saPolice', name: 'SA Police', role: 'Police', areas: [], cats: ['Police and Justice'], base: 60 },
    { id: 'saHousing', name: 'SA Housing Trust', role: 'Housing & Urban Development', areas: [], cats: ['Housing and Planning'], base: 52 },
    { id: 'saCp', name: 'Department for Child Protection', role: 'Child Protection', areas: [], cats: ['Families and Communities'], base: 50 },
    { id: 'saDem', name: 'Department for Energy and Mining', role: 'Energy & Mining', areas: [], cats: ['Energy and Environment'], base: 62 },
    { id: 'saPirsa', name: 'Department of Primary Industries and Regions', role: 'Primary Industries', areas: [], cats: ['Regional SA'], base: 60 },
  ] as Dept[],
  portfolios: [
    { id: 'health', name: 'Health', base: 9.5, info: 'Public hospitals, SA Ambulance and the new Women’s and Children’s Hospital.' },
    { id: 'education', name: 'Education and training', base: 5.6, info: 'Public schools, preschools, three-year-old preschool and TAFE SA.' },
    { id: 'transport', name: 'Transport and roads', base: 2.0, info: 'Adelaide Metro and the north–south road corridor.' },
    { id: 'justice', name: 'Police, justice and corrections', base: 2.3, info: 'SA Police, courts and prisons.' },
    { id: 'social', name: 'Child protection and human services', base: 2.2, info: 'Child protection, disability and concessions.' },
    { id: 'housing', name: 'Housing and homelessness', base: 0.6, info: 'The Housing Trust and homelessness services.' },
    { id: 'environment', name: 'Energy, water and environment', base: 0.6, info: 'The hydrogen plan’s end, national parks and the River Murray.' },
    { id: 'regional', name: 'Regional SA and agriculture', base: 0.5, info: 'Primary industries, biosecurity and regional development.' },
    { id: 'interest', name: 'Interest on debt', base: 1.3, info: 'Interest on borrowings through SAFA.' },
    { id: 'other', name: 'Premier, Cabinet and other', base: 1.9, info: 'The Premier’s department, Treasury, AUKUS readiness and grants to councils.' },
  ] as Line[],
  revenue: [
    { id: 'gst', name: 'GST payments from the Commonwealth', base: 8.5, info: 'South Australia’s share of the GST, well above its population share.' },
    { id: 'grants', name: 'Other Commonwealth grants', base: 6.5, info: 'Hospital, schools, disability and infrastructure funding.' },
    { id: 'payroll', name: 'Payroll tax', base: 1.8, info: '4.95% of wages above $1.5 million.' },
    { id: 'duty', name: 'Transfer duty', base: 1.6, info: 'Stamp duty on property sales.' },
    { id: 'land', name: 'Land tax', base: 0.8, info: 'An annual tax on investment land above $826,000.' },
    { id: 'gambling', name: 'Gambling taxes', base: 0.6, info: 'Gaming machine and casino taxes, lotteries and the betting tax.' },
    { id: 'motor', name: 'Motor vehicle taxes', base: 0.9, info: 'Registration fees and stamp duty on vehicles.' },
    { id: 'insurance', name: 'Insurance duties', base: 0.6, info: 'Duty on general insurance premiums.' },
    { id: 'otherTax', name: 'Other taxes', base: 0.4, info: 'The emergency services levy and other duties.' },
    { id: 'royalties', name: 'Mineral royalties', base: 0.4, info: 'Copper, uranium and gold from Olympic Dam and the Gawler Craton.' },
    { id: 'sales', name: 'Sales of goods and services', base: 2.3, info: 'Fees, fares, charges and rents.' },
    { id: 'otherRev', name: 'Interest, dividends and other revenue', base: 2.2, info: 'SA Water dividends, fines and other income.' },
  ] as Line[],
  gsp: 150, debtPct: 18, holders: {} as Record<string, string>,
  startingLaws: [
    L('healthCare', 'Health Care Act', 'Health', 2008, 'Labor', 'Runs SA Health through local health networks.', -9.5, ['h.edOnTime', 'h.elective'], 80, -0.3, 0),
    L('vadSa', 'Voluntary Assisted Dying Act', 'Health', 2021, 'Conscience vote', 'Assisted dying for adults with a terminal illness, in force since 2023.', -0.02, ['h.sat'], 72, 0, -0.5),
    L('educationSa', 'Education and Children’s Services Act', 'Education and Skills', 2019, 'Coalition', 'Free public schooling and preschool, with three-year-old preschool from 2026.', -5.6, ['ed.score', 'ed.y12'], 84, -0.2, 0),
    L('rtaSa', 'Residential Tenancies Act', 'Housing and Planning', 1995, 'Labor', 'Renters’ rights, with no-grounds evictions banned since 2024.', 0, ['rent.afford'], 68, -0.3, -0.1),
    L('pdiSa', 'Planning, Development and Infrastructure Act', 'Housing and Planning', 2016, 'Labor', 'The planning code and the State Planning Commission.', -0.2, ['housing.supply'], 52, 0, 0),
    L('passengerSa', 'Passenger Transport Act', 'Transport and Roads', 1994, 'Coalition', 'Adelaide Metro trains, trams and buses.', -2.0, ['inf.congestion', 'inf.score'], 74, -0.1, 0),
    L('clcSa', 'Criminal Law Consolidation Act', 'Police and Justice', 1935, 'Ministerial', 'South Australia’s main criminal law.', 0, ['cr.rate'], 80, 0, 0.1),
    L('policeSa', 'Police Act', 'Police and Justice', 1998, 'Labor', 'Establishes SA Police.', -1.3, ['cr.property', 'cr.violent'], 82, 0, 0.2),
    L('fvSa', 'Criminal Law Consolidation (Coercive Control) Amendment Act', 'Police and Justice', 2024, 'Labor', 'Makes coercive control a crime.', -0.1, ['cr.fdv'], 86, 0, 0),
    L('gamingSa', 'Gaming Machines Act', 'Gaming and Racing', 1992, 'Labor', 'Licences and taxes for about 12,000 machines in hotels and clubs.', 0.4, ['cr.rate'], 46, 0.2, 0),
    L('voice', 'First Nations Voice Act', 'Aboriginal Affairs', 2023, 'Labor', 'A state First Nations Voice that speaks to Parliament.', -0.01, [], 55, -0.2, -0.4),
    L('icacSa', 'Independent Commission Against Corruption Act', 'Democracy and Integrity', 2012, 'Labor', 'The ICAC, with its powers narrowed in 2021.', -0.02, ['dem.corrupt', 'dem.trustParl'], 70, 0, -0.1),
    L('electoralSa', 'Electoral Act', 'Democracy and Integrity', 1985, 'Labor', 'Fixed four-year terms on the third Saturday in March, compulsory preferential voting and a ban on political donations since 2025.', -0.2, ['el.turnout', 'el.informal'], 66, 0, 0),
    L('payrollSa', 'Payroll Tax Act', 'Tax', 2009, 'Labor', '4.95% of wages above $1.5 million.', 1.8, ['biz.score'], 38, 0.1, 0, { area: 'payrollTax' }),
    L('stampSa', 'Stamp Duties Act', 'Tax', 1923, 'Labor', 'Transfer duty on property, with no duty for first home buyers on new homes.', 1.6, ['home.own'], 34, 0.1, 0, { area: 'transferDuty' }),
    L('landTaxSa', 'Land Tax Act', 'Tax', 1936, 'Labor', 'An annual tax on investment land. Homes are exempt.', 0.8, ['rent.afford'], 40, -0.1, 0, { area: 'landTax' }),
  ] as StartingLaw[],
  inPlay: ['ALP', 'LIB', 'NAT', 'GRN', 'ONP', 'IND', 'FF', 'LCA', 'AJP', 'LBT', 'SOC'],
  economy: { unemployment: 4.0, inflation: 2.9, cashRate: 3.85, growth: 1.7, wages: 3.4, budget: 0.1 },
  turnout: 88.0,
};

// ================================================================= Tasmania
/** 2025 House of Assembly primary vote by bloc (TEC). */
export const TAS_PRIMARY_2025 = { ALP: 25.87, COAL: 39.87, GRN: 14.44, ONP: 0.5, IND: 15.3, OTH: 4.02 };
export const TAS_TPP_2025 = 45;
const TAS_SPEC: Spec = {
  key: 'tas', regional: 'Regional Tasmania',
  words: [
    [/Build the Western Harbour Tunnel and M6 stage 2 sooner/g, 'Build the Bridgewater Bridge and Midland Highway works sooner'],
    [/Commit to Metro extensions to Macarthur and Tallawong–St Marys/g, 'Commit to the Northern Suburbs Transit Corridor'],
    [/Western Sydney Airport line/g, 'Northern Suburbs Transit Corridor'],
    [/Sydney Metro/g, 'Metro Tasmania'],
    [/Metro West/g, 'the Macquarie Point stadium'],
    [/Homes NSW/g, 'Homes Tasmania'],
    [/TAFE NSW/g, 'TasTAFE'],
    [/Service NSW/g, 'Service Tasmania'],
    [/NSW Health/g, 'the Tasmanian Health Service'],
    [/NSW Police/g, 'Tasmania Police'],
    [/Transport for NSW/g, 'the Department of State Growth'],
    [/Newcastle/g, 'Launceston'],
    [/Wollongong/g, 'Devonport'],
    [/Illawarra/g, 'the North West'],
    [/Central Coast/g, 'the East Coast'],
    [/Hunter/g, 'the Tamar Valley'],
    [/Eraring/g, 'Basslink'],
    [/Great Koala National Park/g, 'the takayna/Tarkine reserve'],
    [/Net Zero Future Act/g, 'Climate Change (State Action) Act'],
    [/Regional NSW/g, 'Regional Tasmania'],
    ...common('Hobart', 'Tasmania', 'Tasmania'),
  ],
  now: {
    'Opal fares with a $50 weekly cap': 'Metro Tasmania buses, with cheap concession fares',
    'Metro West and the Western Sydney Airport line under construction': 'The Macquarie Point stadium approved in 2025',
    'Metro West and Western Sydney Airport line under construction': 'The Macquarie Point stadium approved in 2025',
    '50% below 2005 by 2030, 70% by 2035, net zero by 2050': 'Net zero (or lower) emissions since 2015, kept in law',
    'Eraring kept open to 2027, possibly 2029': 'No coal: hydro and wind supply nearly all of the state’s power',
    'Announced in 2025: logging paused in 176,000 hectares': 'Native forest logging continues in Permanent Timber Production Zones',
    'Cap of about 95,000 machines, reduced through forfeiture': 'About 2,300 machines in pubs and clubs',
    'About 17,000 sworn officers, with vacancies': 'About 1,400 sworn officers',
    'Banned since May 2025: landlords need a reason': 'No-grounds evictions only at the end of a fixed-term lease',
    'Treaty commissioners consulting communities': 'A Pathway to Truth-Telling and Treaty under way',
    'Funded through the Parliament since 2023': 'The Integrity Commission, without public hearings',
    '128 councils': '29 councils',
  },
  taxHelp: {
    'payrollTax.rate': 'Now 4% of wages between $1.25 million and $2 million, 6.1% above',
    'payrollTax.threshold': 'Now $1.25 million of wages a year',
    'transferDuty.fhb': 'Now no duty for first home buyers on established homes up to $750,000 (until 2026)',
  },
  taxScale: { payrollTax: 0.038, transferDuty: 0.04, landTax: 0.02, gamblingTax: 0.03, royalties: 0.02, motorTax: 0.07 },
  payroll: 0.1, land: 0.08, pokies: 0.01,
};
const TAS_X = build(TAS_SPEC);
export const TAS_PACK = {
  ...TAS_X,
  primary: TAS_PRIMARY_2025, tpp: TAS_TPP_2025, lc: {} as Record<string, Record<string, number>>, government: 'coalition' as const, govType: 'minority' as const, regionalName: 'Regional Tasmania', leaderSince: '2022-04-08',
  branch: {
    SOC: { name: 'Tasmanian Socialists', short: 'Socialists', blurb: 'The socialist party in Tasmania: public ownership, renters and workers first.' },
    ALP: { name: 'Tasmanian Labor', blurb: 'The Tasmanian branch of the Labor Party, in opposition since 2014.' },
    LIB: { name: 'Tasmanian Liberals', blurb: 'The Liberal Party in Tasmania, in government since 2014, in minority since 2024.' },
    GRN: { name: 'Tasmanian Greens', blurb: 'The party where the Australian Greens began: five members of the House of Assembly.' },
    JLN: { name: 'Jacqui Lambie Network', blurb: 'Senator Jacqui Lambie’s party, strong on the North West Coast.' },
    ONP: { name: 'One Nation Tasmania', blurb: "Pauline Hanson's One Nation, with little presence in Tasmania." },
  },
  salience: { economy: 8, housing: 8, health: 9, welfare: 4, climate: 5, immigration: 1, crime: 4, transport: 4, defence: 1, education: 6 },
  ministry: ['Treasury', 'Finance', 'Health', 'Education', 'Infrastructure & Transport', 'Police', 'Attorney-General', 'Housing & Planning', 'Energy & Renewables', 'Environment', 'Primary Industries', 'Resources', 'Community Services', 'Mental Health', 'Skills & Training', 'Tourism', 'Aboriginal Affairs'],
  departments: [
    { id: 'tasTreasury', name: 'Department of Treasury and Finance', role: 'Treasury', areas: ['payrollTax', 'transferDuty', 'landTax', 'gamblingTax', 'royalties', 'motorTax'], cats: ['Tax'], base: 62 },
    { id: 'tasDpac', name: 'Department of Premier and Cabinet', role: 'Prime Minister', areas: [], cats: ['Democracy and Integrity', 'Aboriginal Affairs'], base: 60 },
    { id: 'tasHealth', name: 'Department of Health', role: 'Health', areas: [], cats: ['Health'], base: 46 },
    { id: 'tasEd', name: 'Department for Education, Children and Young People', role: 'Education', areas: [], cats: ['Education and Skills'], base: 54 },
    { id: 'tasGrowth', name: 'Department of State Growth', role: 'Infrastructure & Transport', areas: [], cats: ['Transport and Roads'], base: 56 },
    { id: 'tasPolice', name: 'Department of Police, Fire and Emergency Management', role: 'Police', areas: [], cats: ['Police and Justice'], base: 60 },
    { id: 'tasHomes', name: 'Homes Tasmania', role: 'Housing & Planning', areas: [], cats: ['Housing and Planning'], base: 46 },
    { id: 'tasNre', name: 'Department of Natural Resources and Environment', role: 'Primary Industries', areas: [], cats: ['Regional Tasmania', 'Energy and Environment'], base: 58 },
  ] as Dept[],
  portfolios: [
    { id: 'health', name: 'Health', base: 3.4, info: 'The Royal Hobart, Launceston General and North West hospitals and Ambulance Tasmania.' },
    { id: 'education', name: 'Education and training', base: 2.0, info: 'Government schools, child safety and TasTAFE.' },
    { id: 'transport', name: 'Transport and roads', base: 0.6, info: 'Roads, bridges and Metro Tasmania.' },
    { id: 'justice', name: 'Police, justice and corrections', base: 0.8, info: 'Tasmania Police, the courts and Risdon Prison.' },
    { id: 'social', name: 'Community services', base: 0.6, info: 'Disability, family violence and concessions.' },
    { id: 'housing', name: 'Housing and homelessness', base: 0.3, info: 'Homes Tasmania and homelessness services.' },
    { id: 'environment', name: 'Energy and environment', base: 0.3, info: 'Parks and Wildlife, Marinus Link and the energy rebates.' },
    { id: 'regional', name: 'Primary industries and resources', base: 0.4, info: 'Agriculture, fisheries, forestry and biosecurity.' },
    { id: 'interest', name: 'Interest on debt', base: 0.4, info: 'Interest on borrowings through Tascorp, rising fast.' },
    { id: 'other', name: 'Premier, Cabinet and other', base: 0.6, info: 'The Premier’s department, Treasury, the stadium and grants to councils.' },
  ] as Line[],
  revenue: [
    { id: 'gst', name: 'GST payments from the Commonwealth', base: 3.4, info: 'Tasmania’s share of the GST: the biggest single line in its Budget.' },
    { id: 'grants', name: 'Other Commonwealth grants', base: 2.2, info: 'Hospital, schools and infrastructure funding.' },
    { id: 'payroll', name: 'Payroll tax', base: 0.55, info: '4% of wages above $1.25 million, 6.1% above $2 million.' },
    { id: 'duty', name: 'Transfer duty', base: 0.45, info: 'Stamp duty on property sales.' },
    { id: 'land', name: 'Land tax', base: 0.15, info: 'A tax on investment and shack land.' },
    { id: 'gambling', name: 'Gambling taxes', base: 0.12, info: 'Gaming machine and casino taxes.' },
    { id: 'motor', name: 'Motor vehicle taxes', base: 0.25, info: 'Registration and vehicle duty.' },
    { id: 'insurance', name: 'Insurance duties', base: 0.1, info: 'Duty on general insurance premiums.' },
    { id: 'otherTax', name: 'Other taxes', base: 0.08, info: 'The fire service levy and other duties.' },
    { id: 'royalties', name: 'Mineral royalties', base: 0.06, info: 'West Coast mines.' },
    { id: 'sales', name: 'Sales of goods and services', base: 0.5, info: 'Fees, charges and rents.' },
    { id: 'otherRev', name: 'Interest, dividends and other revenue', base: 0.54, info: 'Dividends from Hydro Tasmania, TasNetworks and TasPorts.' },
  ] as Line[],
  gsp: 45, debtPct: 15, holders: {} as Record<string, string>,
  startingLaws: [
    L('thsTas', 'Tasmanian Health Service Act', 'Health', 2018, 'Coalition', 'One statewide health service for the hospitals and ambulance.', -3.4, ['h.edOnTime', 'h.elective'], 76, -0.3, 0),
    L('vadTas', 'End-of-Life Choices (Voluntary Assisted Dying) Act', 'Health', 2021, 'Conscience vote', 'Assisted dying for adults with a terminal illness, in force since 2022.', -0.01, ['h.sat'], 74, 0, -0.5),
    L('educationTas', 'Education Act', 'Education and Skills', 2016, 'Coalition', 'Compulsory education to 18 (or a qualification), with free state schools.', -2.0, ['ed.score', 'ed.y12'], 82, -0.2, 0),
    L('rtaTas', 'Residential Tenancy Act', 'Housing and Planning', 1997, 'Coalition', 'Renters’ rights, with no-grounds evictions only at the end of a fixed lease.', 0, ['rent.afford'], 60, 0, 0),
    L('lupaTas', 'Land Use Planning and Approvals Act', 'Housing and Planning', 1993, 'Labor', 'The planning scheme and, since 2024, development assessment panels.', -0.05, ['housing.supply'], 50, 0, 0),
    L('stadium', 'Macquarie Point Stadium Enabling Act', 'Transport and Roads', 2025, 'Coalition', 'Approves the AFL stadium at Macquarie Point in Hobart.', -0.2, ['inf.score'], 44, 0.2, 0),
    L('criminalTas', 'Criminal Code Act', 'Police and Justice', 1924, 'Ministerial', 'Tasmania’s Criminal Code.', 0, ['cr.rate'], 80, 0, 0.1),
    L('policeTas', 'Police Service Act', 'Police and Justice', 2003, 'Labor', 'Establishes Tasmania Police.', -0.4, ['cr.property', 'cr.violent'], 82, 0, 0.2),
    L('fvTas', 'Family Violence Act', 'Police and Justice', 2004, 'Labor', 'Safe at Home: the first law to make emotional abuse and economic abuse crimes.', -0.05, ['cr.fdv'], 86, 0, 0),
    L('gamingTas', 'Gaming Control Act', 'Gaming and Racing', 1993, 'Labor', 'Pokies in pubs and clubs, with a card-based play system planned.', 0.12, ['cr.rate'], 44, 0.2, 0),
    L('climateTas', 'Climate Change (State Action) Act', 'Energy and Environment', 2008, 'Labor', 'Net zero emissions or lower, kept in law since 2022.', 0, ['env.emissions'], 66, -0.2, -0.3),
    L('integrityTas', 'Integrity Commission Act', 'Democracy and Integrity', 2009, 'Labor', 'The Integrity Commission investigates misconduct, without public hearings.', -0.01, ['dem.corrupt', 'dem.trustParl'], 70, 0, -0.1),
    L('electoralTas', 'Electoral Act', 'Democracy and Integrity', 2004, 'Labor', 'Hare-Clark proportional voting in five seven-member divisions (35 members since 2024).', -0.05, ['el.turnout', 'el.informal'], 70, 0, 0),
    L('payrollTas', 'Payroll Tax Act', 'Tax', 2008, 'Labor', '4% of wages above $1.25 million and 6.1% above $2 million.', 0.55, ['biz.score'], 38, 0.1, 0, { area: 'payrollTax' }),
    L('dutiesTas', 'Duties Act', 'Tax', 2001, 'Labor', 'Transfer duty on property.', 0.45, ['home.own'], 34, 0.1, 0, { area: 'transferDuty' }),
    L('landTaxTas', 'Land Tax Act', 'Tax', 2000, 'Labor', 'An annual tax on investment and shack land.', 0.15, ['rent.afford'], 40, -0.1, 0, { area: 'landTax' }),
  ] as StartingLaw[],
  inPlay: ['ALP', 'LIB', 'GRN', 'JLN', 'IND', 'SFF', 'ONP', 'AJP', 'LCA'],
  economy: { unemployment: 4.2, inflation: 2.6, cashRate: 3.85, growth: 1.0, wages: 3.3, budget: -2.2 },
  turnout: 90.0,
};

// ================================================================= the ACT
/** 2024 Legislative Assembly primary vote by bloc (Elections ACT). */
export const ACT_PRIMARY_2024 = { ALP: 34.15, COAL: 33.45, GRN: 12.18, ONP: 0.3, IND: 14.3, OTH: 5.62 };
export const ACT_TPP_2024 = 55.4;
const ACT_SPEC: Spec = {
  key: 'act', regional: 'City Services',
  words: [
    [/Build the Western Harbour Tunnel and M6 stage 2 sooner/g, 'Duplicate William Hovell Drive and the Monaro Highway sooner'],
    [/Commit to Metro extensions to Macarthur and Tallawong–St Marys/g, 'Commit to light rail Stage 3 to Belconnen and the airport'],
    [/Western Sydney Airport line/g, 'light rail to Woden'],
    [/Sydney Metro/g, 'Canberra light rail'],
    [/Metro West/g, 'light rail Stage 2'],
    [/Homes NSW/g, 'Housing ACT'],
    [/TAFE NSW/g, 'CIT'],
    [/Service NSW/g, 'Access Canberra'],
    [/NSW Health/g, 'Canberra Health Services'],
    [/NSW Police/g, 'ACT Policing'],
    [/Transport for NSW/g, 'Transport Canberra'],
    [/Newcastle/g, 'Belconnen'],
    [/Wollongong/g, 'Tuggeranong'],
    [/Illawarra/g, 'the Molonglo Valley'],
    [/Central Coast/g, 'Gungahlin'],
    [/Hunter/g, 'Fyshwick'],
    [/Eraring/g, 'interstate coal power'],
    [/Great Koala National Park/g, 'new nature reserves'],
    [/Net Zero Future Act/g, 'Climate Change and Greenhouse Gas Reduction Act'],
    [/Regional NSW/g, 'City Services'],
    [/regional/g, 'suburban'],
    ...common('Canberra', 'the ACT', 'ACT'),
  ],
  now: {
    'Opal fares with a $50 weekly cap': 'MyWay+ fares; free off-peak travel for concession card holders',
    'Metro West and the Western Sydney Airport line under construction': 'Light rail Stage 2 to Woden under construction',
    'Metro West and Western Sydney Airport line under construction': 'Light rail Stage 2 to Woden under construction',
    '50% below 2005 by 2030, 70% by 2035, net zero by 2050': '65–75% below 1990 by 2030, net zero by 2045',
    'Eraring kept open to 2027, possibly 2029': '100% renewable electricity under contract since 2020',
    'Announced in 2025: logging paused in 176,000 hectares': 'No native forest logging',
    'Cap of about 95,000 machines, reduced through forfeiture': 'About 3,500 machines in clubs, the cap falling to 1,000 by 2045',
    'About 17,000 sworn officers, with vacancies': 'ACT Policing: about 1,000 officers under contract with the AFP',
    'Banned since May 2025: landlords need a reason': 'No-grounds evictions banned since 2019',
    'Treaty commissioners consulting communities': 'The Ngunnawal Caring for Country Committee; no treaty yet',
    'Funded through the Parliament since 2023': 'The ACT Integrity Commission',
    '128 councils': 'No councils: the ACT Government runs city services',
  },
  taxHelp: {
    'payrollTax.rate': 'Now 6.85% of wages above the threshold',
    'payrollTax.threshold': 'Now $2 million of wages a year',
    'transferDuty.fhb': 'Now no duty for most first home buyers; duty is being phased out for general rates',
    'transferDuty.rates': 'Being cut each year and replaced by general rates (since 2012)',
  },
  taxScale: { payrollTax: 0.05, transferDuty: 0.03, landTax: 0.035, gamblingTax: 0.015, royalties: 0, motorTax: 0.055 },
  payroll: 0.14, land: 0.12, pokies: 0.01,
};
const ACT_X = build(ACT_SPEC);
export const ACT_PACK = {
  ...ACT_X,
  primary: ACT_PRIMARY_2024, tpp: ACT_TPP_2024, lc: {} as Record<string, Record<string, number>>, government: 'labor' as const, govType: 'minority' as const, regionalName: 'City Services', leaderSince: '2014-12-11',
  branch: {
    SOC: { name: 'ACT Socialists', short: 'Socialists', blurb: 'The socialist party in the ACT: public ownership, renters and workers first.' },
    ALP: { name: 'ACT Labor', blurb: 'The ACT branch of the Labor Party, in government since 2001.' },
    LIB: { name: 'Canberra Liberals', blurb: 'The Liberal Party in the ACT, in opposition since 2001.' },
    GRN: { name: 'ACT Greens', blurb: 'The Greens in the ACT, who supply Labor’s minority government with confidence.' },
  },
  salience: { economy: 7, housing: 9, health: 9, welfare: 4, climate: 6, immigration: 1, crime: 4, transport: 6, defence: 1, education: 6 },
  ministry: ['Treasury', 'Finance', 'Health', 'Education & Early Childhood', 'Transport', 'Police & Crime Prevention', 'Attorney-General', 'Housing & Homelessness', 'Planning & Sustainable Development', 'Climate Change & Energy', 'City & Government Services', 'Mental Health', 'Skills', 'Business & Arts', 'Aboriginal & Torres Strait Islander Affairs'],
  departments: [
    { id: 'actTreasury', name: 'ACT Treasury (Chief Minister, Treasury and Economic Development Directorate)', role: 'Treasury', areas: ['payrollTax', 'transferDuty', 'landTax', 'gamblingTax', 'royalties', 'motorTax'], cats: ['Tax'], base: 64 },
    { id: 'actCmtedd', name: 'Chief Minister’s Directorate', role: 'Prime Minister', areas: [], cats: ['Democracy and Integrity', 'Aboriginal Affairs'], base: 60 },
    { id: 'actHealth', name: 'Canberra Health Services', role: 'Health', areas: [], cats: ['Health'], base: 50 },
    { id: 'actEd', name: 'Education Directorate', role: 'Education & Early Childhood', areas: [], cats: ['Education and Skills'], base: 64 },
    { id: 'actTccs', name: 'Transport Canberra and City Services', role: 'City & Government Services', areas: [], cats: ['Transport and Roads', 'City Services'], base: 58 },
    { id: 'actPolicing', name: 'ACT Policing', role: 'Police & Crime Prevention', areas: [], cats: ['Police and Justice'], base: 62 },
    { id: 'actHousing', name: 'Housing ACT', role: 'Housing & Homelessness', areas: [], cats: ['Housing and Planning'], base: 48 },
    { id: 'actEpsdd', name: 'Environment, Planning and Sustainable Development Directorate', role: 'Climate Change & Energy', areas: [], cats: ['Energy and Environment'], base: 62 },
  ] as Dept[],
  portfolios: [
    { id: 'health', name: 'Health', base: 2.7, info: 'Canberra Hospital, North Canberra Hospital and community health.' },
    { id: 'education', name: 'Education and training', base: 1.6, info: 'Public schools, free three-year-old preschool days and CIT.' },
    { id: 'transport', name: 'Transport', base: 0.7, info: 'Buses, light rail and roads.' },
    { id: 'justice', name: 'Policing and justice', base: 0.6, info: 'ACT Policing, the courts and the Alexander Maconochie Centre.' },
    { id: 'social', name: 'Community services', base: 0.6, info: 'Child protection, disability and concessions.' },
    { id: 'housing', name: 'Housing and homelessness', base: 0.25, info: 'Public housing and homelessness services.' },
    { id: 'environment', name: 'Climate and environment', base: 0.35, info: 'Nature reserves, the Sustainable Household Scheme and electrification.' },
    { id: 'regional', name: 'City services', base: 0.1, info: 'Bins, parks, libraries and footpaths (the work of a council elsewhere).' },
    { id: 'interest', name: 'Interest on debt', base: 0.5, info: 'Interest on the Territory’s borrowings.' },
    { id: 'other', name: 'Chief Minister’s and other', base: 1.4, info: 'The Chief Minister’s directorate, Treasury and the Territory’s own corporations.' },
  ] as Line[],
  revenue: [
    { id: 'gst', name: 'GST payments from the Commonwealth', base: 1.6, info: 'The ACT’s share of the GST.' },
    { id: 'grants', name: 'Other Commonwealth grants', base: 1.6, info: 'Hospital, schools and national capital funding.' },
    { id: 'payroll', name: 'Payroll tax', base: 0.75, info: '6.85% of wages above $2 million.' },
    { id: 'duty', name: 'Conveyance duty', base: 0.35, info: 'Stamp duty on property, being cut each year since 2012.' },
    { id: 'land', name: 'Land tax', base: 0.25, info: 'A quarterly tax on rented homes and investment land.' },
    { id: 'gambling', name: 'Gambling taxes', base: 0.06, info: 'Club gaming machine tax and betting.' },
    { id: 'motor', name: 'Motor vehicle taxes', base: 0.2, info: 'Registration, with zero-emissions vehicles exempt from duty.' },
    { id: 'insurance', name: 'Insurance duties', base: 0.08, info: 'Duty on general insurance premiums.' },
    { id: 'otherTax', name: 'General rates and other taxes', base: 1.05, info: 'General rates on every block of land: the tax replacing stamp duty.' },
    { id: 'royalties', name: 'Royalties', base: 0, info: 'None: the ACT has no mining.' },
    { id: 'sales', name: 'Sales of goods and services', base: 0.7, info: 'Fees, fares, charges and land sales.' },
    { id: 'otherRev', name: 'Interest, dividends and other revenue', base: 0.86, info: 'Icon Water and Evoenergy dividends, fines and other income.' },
  ] as Line[],
  gsp: 55, debtPct: 20, holders: {} as Record<string, string>,
  startingLaws: [
    L('healthAct', 'Health Act', 'Health', 1993, 'Labor', 'Runs the public hospitals and community health, now Canberra Health Services.', -2.7, ['h.edOnTime', 'h.elective'], 76, -0.3, 0),
    L('vadAct', 'Voluntary Assisted Dying Act', 'Health', 2024, 'Labor', 'Assisted dying from November 2025, after the Commonwealth lifted its ban.', -0.01, ['h.sat'], 74, 0, -0.6),
    L('drugsAct', 'Drugs of Dependence (Personal Use) Amendment Act', 'Police and Justice', 2022, 'Labor', 'Small amounts of illicit drugs decriminalised since 2023.', 0.01, ['cr.rate'], 50, -0.1, -0.6),
    L('educationAct', 'Education Act', 'Education and Skills', 2004, 'Labor', 'Free public schooling, with free preschool days for three-year-olds.', -1.6, ['ed.score', 'ed.y12'], 84, -0.2, 0),
    L('rtaAct', 'Residential Tenancies Act', 'Housing and Planning', 1997, 'Labor', 'Renters’ rights: no-grounds evictions banned and rent rises capped near inflation.', 0, ['rent.afford'], 70, -0.4, -0.1),
    L('planningAct2023', 'Planning Act', 'Housing and Planning', 2023, 'Labor', 'An outcomes-focused planning system and the Missing Middle housing reforms.', -0.05, ['housing.supply'], 52, 0, 0),
    L('lightRail', 'Road Transport (Public Passenger Services) Act', 'Transport and Roads', 2001, 'Labor', 'Buses and light rail, with Stage 2 to Woden being built.', -0.7, ['inf.congestion', 'inf.score'], 66, -0.2, 0),
    L('crimesAct', 'Crimes Act', 'Police and Justice', 1900, 'Ministerial', 'The Territory’s main criminal law, with the age of criminal responsibility raised to 12 (14 from 2025).', 0, ['cr.rate'], 70, -0.1, -0.2),
    L('hra', 'Human Rights Act', 'Democracy and Integrity', 2004, 'Labor', 'The first human rights act in Australia.', -0.01, ['dem.trustParl'], 70, -0.1, -0.3),
    L('integrityAct', 'Integrity Commission Act', 'Democracy and Integrity', 2018, 'Labor', 'The ACT Integrity Commission investigates corruption.', -0.01, ['dem.corrupt', 'dem.trustParl'], 74, 0, -0.1),
    L('climateAct', 'Climate Change and Greenhouse Gas Reduction Act', 'Energy and Environment', 2010, 'Labor', 'Net zero by 2045 and 100% renewable electricity.', 0, ['env.emissions', 'env.renew'], 66, -0.3, -0.4),
    L('gamingAct', 'Gaming Machine Act', 'Gaming and Racing', 2004, 'Labor', 'Pokies only in clubs, with the cap being bought down to 1,000.', 0.06, ['cr.rate'], 52, 0, 0),
    L('electoralAct', 'Electoral Act', 'Democracy and Integrity', 1992, 'Labor', 'Hare-Clark voting in five five-member electorates and fixed four-year terms.', -0.02, ['el.turnout', 'el.informal'], 70, 0, 0),
    L('payrollAct', 'Payroll Tax Act', 'Tax', 2011, 'Labor', '6.85% of wages above $2 million.', 0.75, ['biz.score'], 38, 0.1, 0, { area: 'payrollTax' }),
    L('dutiesAct', 'Duties Act', 'Tax', 1999, 'Labor', 'Conveyance duty, being phased out in favour of general rates.', 0.35, ['home.own'], 40, 0.1, 0, { area: 'transferDuty' }),
    L('ratesAct', 'Rates Act', 'Tax', 2004, 'Labor', 'General rates on every block, and land tax on rented homes.', 1.3, ['rent.afford'], 36, -0.1, 0, { area: 'landTax' }),
  ] as StartingLaw[],
  inPlay: ['ALP', 'LIB', 'GRN', 'IND', 'FF', 'LBT', 'AJP', 'LCA'],
  economy: { unemployment: 3.7, inflation: 2.7, cashRate: 3.85, growth: 1.5, wages: 3.5, budget: -1.6 },
  turnout: 86.8,
};

// ================================================================= the Northern Territory
/** 2024 Legislative Assembly primary vote by bloc (NTEC). */
export const NT_PRIMARY_2024 = { ALP: 28.8, COAL: 48.9, GRN: 8.1, ONP: 0, IND: 14.2, OTH: 0 };
export const NT_TPP_2024 = 42.7;
const NT_SPEC: Spec = {
  key: 'nt', regional: 'The Bush',
  words: [
    [/Build the Western Harbour Tunnel and M6 stage 2 sooner/g, 'Seal the Tanami and Outback Way sooner'],
    [/Commit to Metro extensions to Macarthur and Tallawong–St Marys/g, 'Commit to a Darwin to Palmerston rapid bus line'],
    [/Western Sydney Airport line/g, 'Darwin ship lift'],
    [/Sydney Metro/g, 'Darwin buses'],
    [/Metro West/g, 'the Darwin ship lift'],
    [/Homes NSW/g, 'Territory Housing'],
    [/TAFE NSW/g, 'Charles Darwin University TAFE'],
    [/Service NSW/g, 'Territory Services'],
    [/NSW Health/g, 'NT Health'],
    [/NSW Police/g, 'NT Police'],
    [/Transport for NSW/g, 'the Department of Logistics and Infrastructure'],
    [/Newcastle/g, 'Palmerston'],
    [/Wollongong/g, 'Alice Springs'],
    [/Illawarra/g, 'Central Australia'],
    [/Central Coast/g, 'the Top End'],
    [/Hunter/g, 'the Beetaloo Basin'],
    [/Eraring/g, 'Channel Island'],
    [/Great Koala National Park/g, 'new national parks'],
    [/Net Zero Future Act/g, 'Climate Change Response'],
    [/Regional NSW/g, 'The Bush'],
    ...common('Darwin', 'the Northern Territory', 'NT'),
  ],
  now: {
    'Opal fares with a $50 weekly cap': 'Bus fares in Darwin and Alice Springs',
    'Metro West and the Western Sydney Airport line under construction': 'Darwin ship lift and Middle Arm precinct planned',
    'Metro West and Western Sydney Airport line under construction': 'Darwin ship lift and Middle Arm precinct planned',
    '50% below 2005 by 2030, 70% by 2035, net zero by 2050': 'Net zero by 2050, aspirational and not in law',
    'Eraring kept open to 2027, possibly 2029': 'Gas-fired power from Channel Island',
    'Announced in 2025: logging paused in 176,000 hectares': 'No native forest logging industry',
    'Cap of about 95,000 machines, reduced through forfeiture': 'About 1,000 machines in pubs and clubs',
    'About 17,000 sworn officers, with vacancies': 'About 1,600 sworn officers, with 200 more promised',
    'Banned since May 2025: landlords need a reason': 'No-grounds evictions still allowed',
    'Treaty commissioners consulting communities': 'The Treaty Commission wound up in 2024',
    'Funded through the Parliament since 2023': 'The Independent Commissioner Against Corruption',
    '128 councils': '17 councils, nine of them remote regional councils',
    'Tougher test for 14–18-year-olds charged with serious break-ins, extended to 2026': 'Age of criminal responsibility lowered back to 10 in 2024; tougher bail',
  },
  taxHelp: {
    'payrollTax.rate': 'Now 5.5% of wages above the threshold',
    'payrollTax.threshold': 'Now $2.5 million of wages a year',
    'landTax.threshold': 'The Territory has no land tax',
  },
  taxScale: { payrollTax: 0.024, transferDuty: 0.013, landTax: 0, gamblingTax: 0.025, royalties: 0.1, motorTax: 0.028 },
  payroll: 0.07, land: 0, pokies: 0.01, royalty: { label: 'Mineral and petroleum royalties', a: 0.04, help: 'About $0.04bn a year per point' },
};
const NT_X = build(NT_SPEC);
export const NT_PACK = {
  ...NT_X,
  primary: NT_PRIMARY_2024, tpp: NT_TPP_2024, lc: {} as Record<string, Record<string, number>>, government: 'coalition' as const, regionalName: 'The Bush', leaderSince: '2024-08-28',
  branch: {
    SOC: { name: 'Territory Socialists', short: 'Socialists', blurb: 'The socialist party in the Northern Territory: public ownership, renters and workers first.' },
    ALP: { name: 'Territory Labor', blurb: 'The Northern Territory branch of the Labor Party, reduced to four seats in 2024 after eight years in government.' },
    LIB: { name: 'Country Liberal Party', short: 'CLP', blurb: 'The Territory’s own conservative party, merged Liberal and Country, in government since 2024.' },
    CLP: { name: 'Country Liberal Party', short: 'CLP', blurb: 'The Territory’s own conservative party, merged Liberal and Country, in government since 2024.' },
    GRN: { name: 'Territory Greens', blurb: 'The Greens in the Northern Territory, who won Nightcliff in 2024: their first seat in the Assembly.' },
  },
  salience: { economy: 8, housing: 7, health: 7, welfare: 4, climate: 3, immigration: 1, crime: 10, transport: 3, defence: 2, education: 5 },
  ministry: ['Treasury', 'Health', 'Education', 'Infrastructure & Logistics', 'Police', 'Attorney-General', 'Housing', 'Lands & Planning', 'Energy & Mining', 'Environment', 'Agribusiness', 'Territory Families', 'Corrections', 'Tourism', 'Indigenous Affairs'],
  departments: [
    { id: 'ntTreasury', name: 'Department of Treasury and Finance', role: 'Treasury', areas: ['payrollTax', 'transferDuty', 'landTax', 'gamblingTax', 'royalties', 'motorTax'], cats: ['Tax'], base: 58 },
    { id: 'ntCmc', name: 'Department of the Chief Minister and Cabinet', role: 'Prime Minister', areas: [], cats: ['Democracy and Integrity', 'Aboriginal Affairs'], base: 58 },
    { id: 'ntHealth', name: 'NT Health', role: 'Health', areas: [], cats: ['Health'], base: 48 },
    { id: 'ntEd', name: 'Department of Education and Training', role: 'Education', areas: [], cats: ['Education and Skills'], base: 50 },
    { id: 'ntDli', name: 'Department of Logistics and Infrastructure', role: 'Infrastructure & Logistics', areas: [], cats: ['Transport and Roads'], base: 54 },
    { id: 'ntPolice', name: 'NT Police, Fire and Emergency Services', role: 'Police', areas: [], cats: ['Police and Justice'], base: 52 },
    { id: 'ntHousing', name: 'Department of Housing, Local Government and Community Development', role: 'Housing', areas: [], cats: ['Housing and Planning'], base: 44 },
    { id: 'ntFamilies', name: 'Territory Families', role: 'Territory Families', areas: [], cats: ['Families and Communities'], base: 44 },
    { id: 'ntMining', name: 'Department of Mining and Energy', role: 'Energy & Mining', areas: [], cats: ['Energy and Environment', 'The Bush'], base: 56 },
  ] as Dept[],
  portfolios: [
    { id: 'health', name: 'Health', base: 2.2, info: 'Royal Darwin, Alice Springs and the remote clinics.' },
    { id: 'education', name: 'Education and training', base: 1.5, info: 'Schools in town and in remote communities.' },
    { id: 'transport', name: 'Transport and roads', base: 0.5, info: 'Roads, barge landings and town buses.' },
    { id: 'justice', name: 'Police, justice and corrections', base: 1.2, info: 'NT Police, the courts and the overcrowded prisons.' },
    { id: 'social', name: 'Territory Families', base: 0.9, info: 'Child protection, youth justice and family violence services.' },
    { id: 'housing', name: 'Housing and remote housing', base: 0.6, info: 'Public housing in town and homes in remote communities.' },
    { id: 'environment', name: 'Environment and parks', base: 0.2, info: 'Parks and Wildlife and water licensing.' },
    { id: 'regional', name: 'The bush and agribusiness', base: 0.5, info: 'Remote services, cattle, fisheries and biosecurity.' },
    { id: 'interest', name: 'Interest on debt', base: 0.6, info: 'Interest on a debt that is large for a small economy.' },
    { id: 'other', name: 'Chief Minister’s and other', base: 0.4, info: 'The Chief Minister’s department and Treasury.' },
  ] as Line[],
  revenue: [
    { id: 'gst', name: 'GST payments from the Commonwealth', base: 4.3, info: 'The Territory gets far more GST per head than anywhere else.' },
    { id: 'grants', name: 'Other Commonwealth grants', base: 1.6, info: 'Remote housing, hospitals and schools funding.' },
    { id: 'payroll', name: 'Payroll tax', base: 0.35, info: '5.5% of wages above $2.5 million.' },
    { id: 'duty', name: 'Stamp duty', base: 0.15, info: 'Stamp duty on property.' },
    { id: 'land', name: 'Land tax', base: 0, info: 'None: the Territory does not tax land.' },
    { id: 'gambling', name: 'Gambling taxes', base: 0.1, info: 'Gaming machine, casino and betting taxes (the online bookmakers are licensed in Darwin).' },
    { id: 'motor', name: 'Motor vehicle taxes', base: 0.1, info: 'Registration.' },
    { id: 'insurance', name: 'Insurance duties', base: 0.08, info: 'Duty on general insurance premiums.' },
    { id: 'otherTax', name: 'Other taxes', base: 0.05, info: 'Other duties.' },
    { id: 'royalties', name: 'Mineral and petroleum royalties', base: 0.3, info: 'Manganese, gold and zinc, and gas.' },
    { id: 'sales', name: 'Sales of goods and services', base: 0.35, info: 'Fees, charges and rents.' },
    { id: 'otherRev', name: 'Interest, dividends and other revenue', base: 0.32, info: 'Power and Water dividends, fines and other income.' },
  ] as Line[],
  gsp: 32, debtPct: 34, holders: {} as Record<string, string>,
  startingLaws: [
    L('healthNt', 'Health Services Act', 'Health', 2014, 'Coalition', 'Runs NT Health: the hospitals and remote clinics.', -2.2, ['h.edOnTime', 'h.elective'], 72, -0.3, 0),
    L('educationNt', 'Education Act', 'Education and Skills', 2015, 'Coalition', 'Free schooling, with a funding model based on attendance since 2024.', -1.5, ['ed.score', 'ed.y12'], 78, -0.2, 0),
    L('rtaNt', 'Residential Tenancies Act', 'Housing and Planning', 1999, 'Labor', 'Renters’ rights; no-grounds evictions still allowed.', 0, ['rent.afford'], 56, 0.1, 0),
    L('planningNt', 'Planning Act', 'Housing and Planning', 1999, 'Labor', 'The planning scheme and the Development Consent Authority.', -0.05, ['housing.supply'], 50, 0, 0),
    L('criminalNt', 'Criminal Code Act', 'Police and Justice', 1983, 'Coalition', 'The Territory’s Criminal Code, with the age of criminal responsibility lowered back to 10 in 2024.', 0, ['cr.rate'], 70, 0.1, 0.5),
    L('bailNt', 'Bail Act', 'Police and Justice', 1982, 'Coalition', 'Who gets bail, tightened in 2024 (Declan’s Law).', -0.05, ['cr.incarc'], 72, 0.1, 0.5),
    L('policeNt', 'Police Administration Act', 'Police and Justice', 1978, 'Coalition', 'Establishes NT Police, with expanded powers since 2024.', -0.6, ['cr.property', 'cr.violent'], 80, 0, 0.3),
    L('youthNt', 'Youth Justice Act', 'Police and Justice', 2005, 'Coalition', 'Youth detention and diversion, with Don Dale still open.', -0.15, ['cr.incarc'], 56, 0, 0.4),
    L('alcoholNt', 'Liquor Act', 'Families and Communities', 2019, 'Labor', 'Alcohol rules, with dry communities and police at bottle shops.', 0, ['cr.violent'], 60, 0, 0.3),
    L('gamingNt', 'Gaming Machine Act', 'Gaming and Racing', 1995, 'Coalition', 'Licences and taxes for pokies in pubs and clubs.', 0.1, ['cr.rate'], 46, 0.2, 0),
    L('icacNt', 'Independent Commissioner Against Corruption Act', 'Democracy and Integrity', 2017, 'Labor', 'The ICAC investigates corruption in the public sector.', -0.01, ['dem.corrupt', 'dem.trustParl'], 70, 0, -0.1),
    L('electoralNt', 'Electoral Act', 'Democracy and Integrity', 2004, 'Labor', 'Fixed four-year terms and full preferential voting since 2024.', -0.02, ['el.turnout', 'el.informal'], 64, 0, 0),
    L('payrollNt', 'Payroll Tax Act', 'Tax', 2009, 'Labor', '5.5% of wages above $2.5 million.', 0.35, ['biz.score'], 38, 0.1, 0, { area: 'payrollTax' }),
    L('stampNt', 'Stamp Duty Act', 'Tax', 1978, 'Coalition', 'Duty on property, with a first home owner grant.', 0.15, ['home.own'], 34, 0.1, 0, { area: 'transferDuty' }),
    L('royaltiesNt', 'Mineral Royalty Act', 'Tax', 1982, 'Coalition', 'Profit-based royalties on mines.', 0.3, ['biz.score'], 60, 0.1, 0, { area: 'royalties' }),
  ] as StartingLaw[],
  inPlay: ['ALP', 'CLP', 'GRN', 'IND', 'LCA', 'SFF'],
  economy: { unemployment: 4.1, inflation: 2.7, cashRate: 3.85, growth: 2.0, wages: 3.2, budget: -2.8 },
  turnout: 72.4,
};

// ================================================================= before the 2025 and 2026 elections
/**
 * A game that starts before Western Australia's March 2025 election or South Australia's March
 * 2026 election begins in the parliament elected four years earlier. The maps are the new
 * boundaries, so each district carries a notional earlier result: the later result swung back to
 * the earlier statewide vote (Labor and the Liberals by points, the smaller parties in proportion),
 * with each district held by the party that held its area going in.
 */
export interface StatePre {
  electionDate: string;
  base: { baseYear: number; baseElection: string; baseLabel: string; govSince: string; upperSince: [string, string] };
  statewide: Record<string, number>;
  primary: Record<string, number>;
  tpp: number;
  holders: Record<string, string>;
  lc: Record<string, Record<string, number>>;
  lcContinuing?: Record<string, Record<string, number>>;
  turnout: number;
}
const held = (party: string, ids: string) => Object.fromEntries(ids.split(' ').map((id) => [id, party]));
/** WA: the Assembly elected on 13 March 2021 (Labor 53 of 59), notionally on the 2025 districts. */
export const WA_PRE: StatePre = {
  electionDate: '2025-03-08',
  base: { baseYear: 2021, baseElection: '2021-03-13', baseLabel: '2021 state election', govSince: '2021-03-19', upperSince: ['2021-05-22', '2021-05-22'] },
  statewide: { ALP: 59.92, LIB: 21.3, NAT: 4.0, GRN: 6.92, ONP: 1.25 },
  primary: { ALP: 59.92, COAL: 25.3, GRN: 6.92, ONP: 1.25, IND: 1.8, OTH: 4.81 },
  tpp: 69.68,
  holders: { ...held('NAT', 'central-wheatbelt roe mid-west'), ...held('LIB', 'cottesloe vasse') },
  lc: { WA: { ALP: 22, LIB: 7, NAT: 3, LCA: 2, GRN: 1, SFF: 1, IND: 1 } },
  turnout: 85.5,
};
/** SA: the House of Assembly elected on 19 March 2022 (with the Dunstan and Black by-elections and
 *  MacKillop's member gone independent), notionally on the 2026 districts. */
export const SA_PRE: StatePre = {
  electionDate: '2026-03-21',
  base: { baseYear: 2022, baseElection: '2022-03-19', baseLabel: '2022 state election', govSince: '2022-03-21', upperSince: ['2022-03-19', '2018-03-17'] },
  statewide: { ALP: 39.97, LIB: 35.67, GRN: 9.12, IND: 7.25, FF: 3.67, ONP: 2.63 },
  primary: { ALP: 39.97, COAL: 35.67, GRN: 9.12, ONP: 2.63, IND: 7.25, OTH: 5.36 },
  tpp: 54.59,
  holders: { ...held('LIB', 'bragg chaffey colton finniss flinders hammond hartley heysen morialta morphett schubert unley ngadjuri'), ...held('IND', 'mount-gambier stuart kavel narungga mackillop') },
  lc: { SA: { ALP: 9, LIB: 8, GRN: 2, IND: 2, ONP: 1 } },
  lcContinuing: { SA: { ALP: 4, LIB: 4, GRN: 1, ONP: 1, IND: 1 } },
  turnout: 88.6,
};
