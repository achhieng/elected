// Victoria: the state's Parliament, parties, Budget, laws and policies, used when a game is set
// in Spring Street. Most state machinery (the policy catalogue and the tax levers) is shared with
// New South Wales and re-worded here for Victoria, with Victorian settings where they differ.
//
// Sources: Victorian Electoral Commission 2022 results (Legislative Assembly district results and
// the Legislative Council regions), Victorian Budget 2024–25 papers, and the statutes named below.
import type { CatPolicy, CatFx } from './catalogue';
import type { PolicyArea, Provision } from './policies';
import type { Party } from './parties';
import type { StartingLaw } from './australia';
import { NSW_CATALOGUE, NSW_CATEGORIES, NSW_CUTS, NSW_SPEND_FX, NSW_TAX_AREAS, NSW_TEMPLATES, NSW_AGENDA_TITLE } from './nsw';

// ---------------------------------------------------------------- the 2022 election
/** 2022 Legislative Assembly primary vote by bloc (VEC; Liberal 29.67 and Nationals 4.75). Minor candidates outside the listed parties (Freedom, Reason and others) are counted with One Nation, independents, Animal Justice and the Socialists. */
export const VIC_PRIMARY_2022 = { ALP: 36.66, COAL: 34.42, GRN: 11.5, ONP: 1.96, IND: 5.44, OTH: 10.02 };
export const VIC_TPP_2022 = 55.0;

/** The eight Legislative Council regions, five members each, all elected at every state election. */
export const VIC_REGIONS: Record<string, string> = {
  NMR: 'Northern Metropolitan',
  NEMR: 'North-Eastern Metropolitan',
  SMR: 'Southern Metropolitan',
  SEMR: 'South-Eastern Metropolitan',
  WMR: 'Western Metropolitan',
  EVR: 'Eastern Victoria',
  NVR: 'Northern Victoria',
  WVR: 'Western Victoria',
};

/** The Legislative Council as it stood in January 2025 (the 2022 result; Moira Deeming sits as an independent). */
export const VIC_LC: Record<string, Record<string, number>> = {
  NMR: { ALP: 2, LIB: 1, GRN: 1, DLP: 1 },
  NEMR: { ALP: 2, LIB: 2, GRN: 1 },
  SMR: { ALP: 2, LIB: 2, GRN: 1 },
  SEMR: { ALP: 2, LIB: 1, LCA: 1, LBT: 1 },
  WMR: { ALP: 2, LIB: 1, IND: 1, LCA: 1 },
  EVR: { ALP: 2, LIB: 1, NAT: 1, SFF: 1 },
  NVR: { ALP: 1, LIB: 1, NAT: 1, AJP: 1, ONP: 1 },
  WVR: { ALP: 2, LIB: 2, GRN: 1 },
};

/** Assembly seats that changed between the 2022 election and January 2025. */
export const VIC_HOLDERS_2025: Record<string, string> = {
  // Will Fowles left the Labor caucus in 2023 and sits as an independent
  ringwood: 'IND',
};

export const VIC_DLP: Party = {
  id: 'DLP', name: 'Democratic Labour Party', short: 'Democratic Labour', color: '#a0522d', bloc: 'right', founded: 1955, econ: -1, social: 7,
  blurb: 'A socially conservative party of the old Labor right, with a seat in the Victorian Legislative Council.',
  factions: [{ id: 'unaligned', name: 'Unaligned', econ: -1, social: 7, share: 1 }],
  issues: { economy: 0.2, health: 0.3, education: 0.3, climate: -0.2, housing: 0.4, immigration: -0.3, crime: 0.6, defence: 0.2, transport: 0.3, welfare: 0.4 },
};

/** The state branches of the national parties, as they are known in Spring Street. */
export const VIC_BRANCH: Record<string, { name: string; blurb: string; short?: string }> = {
  ALP: { name: 'Victorian Labor', blurb: 'The Victorian branch of the Australian Labor Party: Centre-Left, in government since 2014 and dominant in Melbourne’s suburbs.' },
  LIB: { name: 'Victorian Liberal Party', blurb: 'The Victorian Liberals; the senior partner in the Coalition, strongest in the eastern suburbs and on the coast.' },
  NAT: { name: 'The Nationals Victoria', blurb: 'The party of country Victoria; the junior partner in the Coalition.' },
  GRN: { name: 'The Victorian Greens', blurb: 'The Greens in Victoria: environmental and progressive, holding inner-Melbourne seats.' },
  ONP: { name: 'One Nation Victoria', blurb: "The Victorian branch of Pauline Hanson's One Nation, with a member in the Legislative Council." },
  SOC: { name: 'Victorian Socialists', short: 'Socialists', blurb: 'A socialist alliance strongest in Melbourne’s inner north and west.' },
};

/** How voters weigh issues in Victorian politics (crime and the cost of living loom large). */
export const VIC_SALIENCE = { economy: 8, housing: 8, health: 8, welfare: 4, climate: 5, immigration: 2, crime: 8, transport: 6, defence: 1, education: 6 };

// ---------------------------------------------------------------- the ministry
export const VIC_MINISTRY = [
  'Treasury', 'Finance', 'Health', 'Education', 'Transport Infrastructure', 'Police', 'Attorney-General', 'Housing & Building', 'Planning', 'Energy & Resources',
  'Environment', 'Regional Development', 'Agriculture', 'Roads & Road Safety', 'Children', 'Mental Health', 'Skills & TAFE', 'Public & Active Transport', 'Industry & Advanced Manufacturing', 'Treaty & First Peoples',
];

export const VIC_DEPARTMENTS: { id: string; name: string; role: string; areas: string[]; cats: string[]; base: number }[] = [
  { id: 'dtf', name: 'Department of Treasury and Finance', role: 'Treasury', areas: ['payrollTax', 'transferDuty', 'landTax', 'gamblingTax', 'royalties', 'motorTax'], cats: ['Tax'], base: 66 },
  { id: 'dpc', name: 'Department of Premier and Cabinet', role: 'Prime Minister', areas: [], cats: ['Democracy and Integrity', 'Aboriginal Affairs'], base: 64 },
  { id: 'vicHealth', name: 'Department of Health', role: 'Health', areas: [], cats: ['Health'], base: 58 },
  { id: 'vicEducation', name: 'Department of Education', role: 'Education', areas: [], cats: ['Education and Skills'], base: 63 },
  { id: 'dtp', name: 'Department of Transport and Planning', role: 'Transport Infrastructure', areas: [], cats: ['Transport and Roads', 'Housing and Planning'], base: 57 },
  { id: 'vicPol', name: 'Victoria Police', role: 'Police', areas: [], cats: ['Police and Justice'], base: 60 },
  { id: 'djcs', name: 'Department of Justice and Community Safety', role: 'Attorney-General', areas: [], cats: ['Police and Justice', 'Gaming and Racing'], base: 56 },
  { id: 'homesVic', name: 'Homes Victoria', role: 'Housing & Building', areas: [], cats: ['Housing and Planning'], base: 52 },
  { id: 'dffh', name: 'Department of Families, Fairness and Housing', role: 'Children', areas: [], cats: ['Families and Communities'], base: 55 },
  { id: 'deeca', name: 'Department of Energy, Environment and Climate Action', role: 'Energy & Resources', areas: [], cats: ['Energy and Environment'], base: 60 },
  { id: 'djsir', name: 'Department of Jobs, Skills, Industry and Regions', role: 'Regional Development', areas: [], cats: ['Regional Victoria', 'Workplace and Public Sector'], base: 61 },
];

// ---------------------------------------------------------------- the Budget
/** General government expenses by sector, 2024–25 ($bn). Total about $98bn. */
export const VIC_PORTFOLIOS: { id: string; name: string; base: number; info: string }[] = [
  { id: 'health', name: 'Health', base: 30.5, info: 'Public hospitals, Ambulance Victoria, mental health services and community health.' },
  { id: 'education', name: 'Education and skills', base: 20.5, info: 'Government schools, Free Kinder, TAFE and funding for non-government schools.' },
  { id: 'transport', name: 'Transport and roads', base: 10.5, info: 'Metro trains, trams, buses and V/Line, roads, and the Big Build’s running costs.' },
  { id: 'justice', name: 'Police and justice', base: 10.5, info: 'Victoria Police, courts, prisons, youth justice and emergency services.' },
  { id: 'social', name: 'Families, communities and disability', base: 6.8, info: 'Child protection, family violence services, disability and concessions.' },
  { id: 'housing', name: 'Housing and homelessness', base: 2.6, info: 'Homes Victoria, the Big Housing Build and homelessness services.' },
  { id: 'environment', name: 'Energy, climate and environment', base: 3.4, info: 'Parks Victoria, the EPA, the State Electricity Commission and water.' },
  { id: 'regional', name: 'Regional Victoria and agriculture', base: 1.8, info: 'Agriculture, biosecurity and regional development.' },
  { id: 'interest', name: 'Interest on debt', base: 6.6, info: 'Interest on the state’s borrowings through the Treasury Corporation of Victoria.' },
  { id: 'other', name: 'Premier, Cabinet and other', base: 4.8, info: 'The Department of Premier and Cabinet, Treasury, Government Services, the arts and grants to councils.' },
];

/** Revenue, 2024–25 ($bn). Total about $97bn. */
export const VIC_REVENUE: { id: string; name: string; base: number; info: string }[] = [
  { id: 'gst', name: 'GST payments from the Commonwealth', base: 21.2, info: 'Victoria’s share of the GST pool, set by the Commonwealth Grants Commission.' },
  { id: 'grants', name: 'Other Commonwealth grants', base: 19.5, info: 'Hospital, schools, disability, housing and infrastructure funding from Canberra.' },
  { id: 'payroll', name: 'Payroll tax', base: 9.9, info: '4.85% of wages above $1 million, plus the mental health levy and the COVID debt levy on big employers.' },
  { id: 'duty', name: 'Land transfer duty', base: 7.6, info: 'Stamp duty on property sales. First home buyers pay none up to $600,000.' },
  { id: 'land', name: 'Land tax', base: 7.4, info: 'A progressive tax on investment land, with the temporary COVID debt levy since 2024.' },
  { id: 'gambling', name: 'Gambling and betting taxes', base: 2.7, info: 'Poker machine taxes on clubs and hotels, Crown casino, lotteries and the betting tax.' },
  { id: 'motor', name: 'Motor vehicle taxes', base: 3.1, info: 'Registration fees and duty on vehicle purchases.' },
  { id: 'insurance', name: 'Insurance duties', base: 2.0, info: 'Duty on general insurance premiums.' },
  { id: 'otherTax', name: 'Other taxes', base: 2.8, info: 'The fire services property levy, congestion levy, windfall gains tax and other duties.' },
  { id: 'royalties', name: 'Resource royalties', base: 0.3, info: 'Brown coal, gas and minerals.' },
  { id: 'sales', name: 'Sales of goods and services', base: 8.6, info: 'Fees, fares, charges and rents.' },
  { id: 'otherRev', name: 'Interest, dividends and other revenue', base: 9.9, info: 'Returns from state-owned businesses, fines and other income.' },
];
export const VIC_GSP = 620;
export const VIC_DEBT_PCT = 25.6;

export const VIC_SPEND_FX = { ...NSW_SPEND_FX, regional: { ...NSW_SPEND_FX.regional, name: 'Regional Victoria and agriculture' } };
export const VIC_CUTS: [string, number, CatFx][] = NSW_CUTS.map(([id, pct, fx]) => [id, pct, fx]);
/** Revenue levers on the "Paying For It" page. */
export const VIC_FUNDING_TAX: Provision[] = [
  { id: 'tax.payroll', label: 'Payroll tax rate', min: 0, max: 1, step: 0.25, default: 0, unit: 'pts', left: 0.25, right: 0, help: 'About $1.9bn a year per point', perUnit: { a: 1.9, g: -0.03, j: -3, e: -0.12, grp: { biz: -1.2, wk: -0.2 }, ln: 'tax:payroll' } },
  { id: 'tax.land', label: 'Land tax rate', min: 0, max: 0.6, step: 0.1, default: 0, unit: 'pts', left: 0.2, right: 0, help: 'About $3.3bn a year per point', perUnit: { a: 3.3, e: -0.15, grp: { biz: -0.6, rnt: -0.3, ret: -0.3 }, ln: 'tax:land' } },
  { id: 'tax.pokies', label: 'Poker machine tax', min: 0, max: 5, step: 1, default: 0, unit: 'pts', left: 2, right: 0, help: 'About $0.09bn a year per point', perUnit: { a: 0.09, e: -0.05, s: -0.05, grp: { biz: -0.08 }, ln: 'tax:gambling' } },
  { id: 'tax.windfall', label: 'Windfall gains tax', min: 0, max: 3, step: 1, default: 0, unit: 'pts', left: 1, right: 0, help: 'About $0.05bn a year per point on land rezoned for housing', perUnit: { a: 0.05, e: -0.06, grp: { biz: -0.1 }, ln: 'tax:land' } },
];

// ---------------------------------------------------------------- re-wording NSW material for Victoria
const WORDS: [RegExp, string][] = [
  [/Build the Western Harbour Tunnel and M6 stage 2 sooner/g, 'Build North East Link and the Western Ring Road upgrade sooner'],
  [/Commit to Metro extensions to Macarthur and Tallawong–St Marys/g, 'Commit to the Suburban Rail Loop North and Airport Rail'],
  [/icare scheme reforms for psychological injury passed in 2025/g, 'WorkSafe scheme reforms for mental injury passed in 2023'],
  [/ClubsNSW/g, 'Clubs Victoria'],
  [/Native forest logging, the Great Koala National Park and land clearing\./g, 'Native forest protection, new national parks in the Central Highlands and land clearing.'],
  [/Great Koala National Park/g, 'Central Highlands national parks'],
  [/Net Zero Future Act/g, 'Climate Change Act'],
  [/Ban gas connections in new homes from 2027/g, 'Extend the gas ban to existing homes and businesses'],
  [/opportunity class places/g, 'selective-entry school places'],
  [/coal seam gas/g, 'onshore gas'],
  [/Western Sydney Motorists/g, 'Outer-Suburban Motorists'],
  [/Back Western Sydney/g, "Back Melbourne's West"],
  [/Western Sydney Airport line/g, 'Airport Rail'],
  [/Western Sydney/g, 'Melbourne’s west'],
  [/Greater Sydney/g, 'Greater Melbourne'],
  [/Sydney Metro/g, 'the Metro Tunnel'],
  [/Metro West/g, 'the Suburban Rail Loop'],
  [/Sydney/g, 'Melbourne'],
  [/Regional NSW/g, 'Regional Victoria'],
  [/Homes NSW/g, 'Homes Victoria'],
  [/TAFE NSW/g, 'TAFE'],
  [/Service NSW/g, 'Service Victoria'],
  [/NSW Health/g, 'the Department of Health'],
  [/NSW Police/g, 'Victoria Police'],
  [/Transport for NSW/g, 'the Department of Transport and Planning'],
  [/Macquarie Street/g, 'Spring Street'],
  [/New South Wales/g, 'Victoria'],
  [/\bNSW\b/g, 'Victoria'],
  [/Newcastle/g, 'Geelong'],
  [/Wollongong/g, 'Ballarat'],
  [/Illawarra/g, 'Bendigo'],
  [/Central Coast/g, 'Mornington Peninsula'],
  [/Hunter/g, 'Latrobe Valley'],
  [/Opal/g, 'Myki'],
  [/ICAC/g, 'IBAC'],
  [/Eraring/g, 'Yallourn'],
];
/** Victoria's settings where they differ from the NSW starting point (by the NSW wording). */
const NOW_VIC: Record<string, string> = {
  'Existing rebates for pensioners and low-income households': 'Concessions for pensioners and low-income households; the Power Saving Bonus has ended',
  'Means-tested Active and Creative Kids voucher': 'Means-tested Get Active Kids vouchers',
  '$60 weekly toll cap': 'No toll relief',
  'Shared Equity Home Buyer Helper for key workers and single parents': 'Victorian Homebuyer Fund for some first home buyers',
  'Ratios being phased into emergency departments': 'Nurse-to-patient ratios legislated since 2015, being extended',
  '500 extra paramedics hired since 2023': 'Ambulance response times well short of target',
  'Pay rises won in 2023, among the best paid in Australia': 'Teachers’ pay deal of 2022',
  'Up to $4,220 a year of fee relief': 'Free Kinder for three- and four-year-olds',
  '100 new public preschools being built': '50 government-owned childcare centres being built',
  'Fee-free TAFE in priority courses with the Commonwealth': 'Free TAFE in priority courses',
  'Transport Oriented Development around 37 stations': 'Activity centres plan for 60 suburbs',
  'Terraces and six-storey flats allowed near centres': 'Townhouse and low-rise code from 2025',
  'Housing Delivery Authority fast-tracks large projects': 'Development Facilitation Program fast-tracks large projects',
  '8,400 new public homes under way, half for domestic violence survivors': 'Big Housing Build: 12,000 social and affordable homes',
  'Banned since May 2025: landlords need a reason': 'No-grounds evictions banned at the end of fixed terms only',
  'Metro West and the Western Sydney Airport line under construction': 'Metro Tunnel opening; Suburban Rail Loop under construction',
  'Metro West and Western Sydney Airport line under construction': 'Metro Tunnel opening; Suburban Rail Loop under construction',
  'Bus Industry Taskforce reforms': 'Bus network reform plan',
  'Opal fares with a $50 weekly cap': 'Regional fares capped at the metropolitan price',
  'Pothole repair program after the floods': 'Road maintenance blitz after the floods',
  'Toll review recommendations being negotiated': 'West Gate Tunnel tolls from 2025',
  'Mobile speed cameras with warning signs': 'Fixed and mobile speed cameras without warning signs',
  'Pay rise agreed in 2024 with paid training': 'Pay dispute with the Police Association',
  'About 17,000 sworn officers, with vacancies': 'About 16,000 sworn officers, with 1,100 vacancies',
  'Metal detector wanding powers in crowded places': 'Machete ban and wanding powers in designated areas',
  'Tougher test for 14–18-year-olds charged with serious break-ins, extended to 2026': 'Bail laws tightened in 2025 for repeat and violent offenders',
  '10 years old': '12 years old',
  'Criminal infringement notices: up to two $400 fines before charges': 'Drug diversion for small quantities',
  'Offence of publicly inciting racial hatred, added in 2025': 'Anti-vilification laws expanded in 2025',
  'Five zones under the Electricity Infrastructure Roadmap': 'Renewable Energy Zones and the revived State Electricity Commission',
  'Eraring kept open to 2027, possibly 2029': 'Yallourn closing in 2028',
  'Yallourn kept open to 2027, possibly 2029': 'Yallourn closing in 2028',
  'Peak Demand Reduction Scheme incentives': 'Victorian Energy Upgrades incentives',
  '50% below 2005 by 2030, 70% by 2035, net zero by 2050': '75–80% below 2005 by 2035, net zero by 2045',
  'Announced in 2025: logging paused in 176,000 hectares': 'Native forest logging ended on 1 January 2024',
  'Trials only; cash input limit cut to $500': 'Carded play and $100 load-up limits being introduced',
  'Cap of about 95,000 machines, reduced through forfeiture': 'Statewide cap of about 27,000 machines',
  'Machines off from 4am to 9am': 'Machines off from 4am to 10am',
  'Treaty commissioners consulting communities': 'Statewide treaty negotiations with the First Peoples’ Assembly',
  'Funded through the Parliament since 2023': 'IBAC funded by the government of the day',
  'Caps, real-time disclosure, developer and gambling donations banned': 'Donation caps of about $4,600 and disclosure within 21 days',
  '128 councils': '79 councils',
  'Wage cap scrapped in 2023: bargaining within the budget': 'Wages policy of 3% a year',
  'Investment Delivery Authority for projects over $1bn': 'Invest Victoria for major projects',
};
function reword<T>(x: T): T {
  if (typeof x === 'string') {
    if (NOW_VIC[x]) return NOW_VIC[x] as T;
    let s: string = x;
    for (const [re, to] of WORDS) s = s.replace(re, to);
    return (NOW_VIC[s] ?? s) as T;
  }
  if (Array.isArray(x)) return x.map(reword) as T;
  if (x && typeof x === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) out[k] = typeof v === 'function' ? v : k === 'id' || k === 'ln' || k === 'line' || k === 'issue' ? v : reword(v);
    return out as T;
  }
  return x;
}

export const VIC_CATEGORIES = NSW_CATEGORIES.map((c) => (c === 'Regional NSW' ? 'Regional Victoria' : c));
export const VIC_CATALOGUE: CatPolicy[] = NSW_CATALOGUE.map((p) => ({ ...reword(p), cat: p.cat === 'Regional NSW' ? 'Regional Victoria' : p.cat }));
export const VIC_TEMPLATES = NSW_TEMPLATES.map((t) => ({ ...t, name: reword(t.name), desc: reword(t.desc) }));
export const VIC_AGENDA_TITLE: Record<string, string> = {
  ...NSW_AGENDA_TITLE,
  'Housing and Planning': 'Planning and Environment Amendment',
  'Transport and Roads': 'Transport Legislation Amendment',
  'Police and Justice': 'Justice Legislation Amendment',
  'Families and Communities': 'Children, Youth and Families Amendment',
  'Regional NSW': 'Agriculture Legislation Amendment',
  'Regional Victoria': 'Agriculture Legislation Amendment',
  'Gaming and Racing': 'Gambling Regulation Amendment',
  'Aboriginal Affairs': 'Treaty Legislation Amendment',
};

/** The state taxes, with Victoria's rates in the help text and revenue scaled to Victoria's tax base. */
const TAX_HELP: Record<string, string> = {
  'payrollTax.rate': 'Now 4.85% of wages above the threshold (plus levies on large employers)',
  'payrollTax.threshold': 'Now $1 million of wages a year',
  'transferDuty.fhb': 'Now no duty up to $600,000 and a concession up to $750,000',
  'transferDuty.rates': 'Now about 5.5% to 6.5% of the price',
  'transferDuty.foreign': 'Now 8% on top of normal duty',
  'landTax.rate': 'Now a progressive scale up to 2.65%, plus the COVID debt levy',
  'landTax.threshold': 'Now $50,000 of land value',
  'landTax.foreign': 'Now 4% a year',
  'gamblingTax.pokies': 'Now a sliding rate on venue revenue, up to about 50%',
  'gamblingTax.betting': 'Now 15% of net wagering revenue',
  'royalties.coal': 'Brown coal royalties are small: about $0.1bn a year',
  'motorTax.rego': 'About $3.1bn a year now',
  'motorTax.ev': 'Struck down by the High Court in 2023',
};
const TAX_SCALE: Record<string, number> = { payrollTax: 0.68, transferDuty: 0.68, landTax: 1.04, gamblingTax: 0.68, royalties: 0.1, motorTax: 0.86 };
export const VIC_TAX_AREAS: PolicyArea[] = NSW_TAX_AREAS.map((a) => ({
  ...a,
  name: a.id === 'royalties' ? 'Resource royalties' : a.id === 'transferDuty' ? 'Land transfer duty' : a.name,
  title: a.id === 'transferDuty' ? () => 'Duties Amendment Bill' : a.id === 'landTax' ? () => 'Land Tax Amendment Bill' : a.id === 'gamblingTax' ? () => 'Gambling Regulation Amendment (Taxation) Bill' : a.title,
  provisions: a.provisions.map((p) => ({ ...p, label: p.id === 'coal' ? 'Coal and resource royalty rates' : p.label, help: TAX_HELP[`${a.id}.${p.id}`] ?? p.help })),
  model: (p: Record<string, number>) => {
    const r = a.model(p);
    return { ...r, annual: r.annual * (TAX_SCALE[a.id] ?? 0.75) };
  },
}));
export const VIC_TAX_IDS = VIC_TAX_AREAS.map((a) => a.id);

// ---------------------------------------------------------------- laws in force at the start
const L = (id: string, name: string, portfolio: string, year: number, by: string, what: string, cost: number, effects: string[], support: number, econ: number, social: number, extra: Partial<StartingLaw> = {}): StartingLaw =>
  ({ id, name, portfolio: portfolio as StartingLaw['portfolio'], year, by, what, cost, effects, support, lean: { econ, social }, ...extra });
export const VIC_STARTING_LAWS: StartingLaw[] = [
  L('healthServices', 'Health Services Act', 'Health', 1988, 'Labor', 'Runs the public hospital system through health services and Ambulance Victoria.', -30.5, ['h.edOnTime', 'h.elective'], 85, -0.3, 0),
  L('ratios', 'Safe Patient Care (Nurse to Patient and Midwife to Patient Ratios) Act', 'Health', 2015, 'Labor', 'Australia’s first legislated nurse-to-patient ratios in public hospitals.', -0.6, ['h.sat'], 82, -0.4, 0),
  L('vad', 'Voluntary Assisted Dying Act', 'Health', 2017, 'Conscience vote', 'The first assisted dying law in Australia, in force since 2019.', -0.02, ['h.sat'], 72, 0, -0.5),
  L('abortion', 'Abortion Law Reform Act', 'Health', 2008, 'Conscience vote', 'Removed abortion from the Crimes Act and regulates it as health care.', 0, [], 64, 0, -0.5),
  L('education', 'Education and Training Reform Act', 'Education and Skills', 2006, 'Labor', 'Free, compulsory and secular government schooling, registration of non-government schools, and TAFE.', -20.5, ['ed.score', 'ed.y12'], 84, -0.2, 0),
  L('freeKinder', 'Free Kinder', 'Education and Skills', 2023, 'Labor', 'Free kindergarten for three- and four-year-olds, moving to 30 hours of Pre-Prep.', -0.6, ['ed.score'], 82, -0.4, 0),
  L('tenancies', 'Residential Tenancies Act', 'Housing and Planning', 1997, 'Coalition', 'Renters’ rights, rewritten in 2021 with minimum standards and limits on evictions.', 0, ['rent.afford'], 70, -0.3, -0.1),
  L('planningAct', 'Planning and Environment Act', 'Housing and Planning', 1987, 'Labor', 'The planning system: planning schemes, permits and the Minister’s call-in powers.', -0.4, ['housing.supply'], 52, 0, 0),
  L('housingAct', 'Housing Act', 'Housing and Planning', 1983, 'Labor', 'Social housing, run by Homes Victoria.', -2.6, ['homeless.total'], 74, -0.4, 0),
  L('transportIntegration', 'Transport Integration Act', 'Transport and Roads', 2010, 'Labor', 'The Department of Transport and Planning, Metro Trains, Yarra Trams and V/Line contracts.', -10.5, ['inf.congestion', 'inf.score'], 76, -0.1, 0),
  L('crimes', 'Crimes Act', 'Police and Justice', 1958, 'Coalition', 'The main criminal law of the state.', 0, ['cr.rate'], 80, 0, 0.1),
  L('bail', 'Bail Act', 'Police and Justice', 1977, 'Coalition', 'Who gets bail. Loosened in 2024, then tightened again in 2025 for repeat and violent offenders.', -0.1, ['cr.incarc'], 56, 0, 0.3),
  L('police', 'Victoria Police Act', 'Police and Justice', 2013, 'Coalition', 'Establishes Victoria Police and the Chief Commissioner.', -4.2, ['cr.property', 'cr.violent'], 82, 0, 0.2),
  L('fv', 'Family Violence Protection Act', 'Police and Justice', 2008, 'Labor', 'Family violence intervention orders, with reforms from the 2016 Royal Commission.', -0.6, ['cr.fdv'], 86, 0, 0),
  L('care', 'Children, Youth and Families Act', 'Families and Communities', 2005, 'Labor', 'Child protection, out-of-home care and the Children’s Court.', -2.5, ['pov.child'], 80, -0.2, 0),
  L('climate', 'Climate Change Act', 'Energy and Environment', 2017, 'Labor', 'Net zero emissions by 2045, with interim targets of 75–80% below 2005 by 2035.', 0, ['env.emissions'], 63, -0.2, -0.4),
  L('sec', 'State Electricity Commission Act', 'Energy and Environment', 2024, 'Labor', 'Revives the SEC as a publicly owned renewable energy investor and retailer.', -0.3, ['env.renew', 'inf.power'], 62, -0.5, -0.2),
  L('irAct', 'Fair Work (Commonwealth Powers) Act', 'Workplace and Public Sector', 2009, 'Labor', 'Refers industrial relations powers to the Commonwealth; public sector pay is set by the wages policy.', 0, ['wages'], 58, -0.2, 0),
  L('gaming', 'Gambling Regulation Act', 'Gaming and Racing', 2003, 'Labor', 'Licensing, caps and harm minimisation for poker machines, with carded play being introduced.', 2.7, ['cr.rate'], 46, 0.2, 0),
  L('payrollTaxAct', 'Payroll Tax Act', 'Tax', 2007, 'Labor', '4.85% of wages above $1 million, with levies on large employers since 2022.', 9.9, ['biz.score'], 38, 0.1, 0, { area: 'payrollTax' }),
  L('duties', 'Duties Act', 'Tax', 2000, 'Labor', 'Land transfer duty, with no duty for first home buyers up to $600,000.', 7.6, ['home.own'], 32, 0.1, 0, { area: 'transferDuty' }),
  L('landTaxAct', 'Land Tax Act', 'Tax', 2005, 'Labor', 'A progressive annual tax on investment and commercial land, with the COVID debt levy from 2024. Homes are exempt.', 7.4, ['rent.afford'], 38, -0.1, 0, { area: 'landTax' }),
  L('treaty', 'Advancing the Treaty Process with Aboriginal Victorians Act', 'Aboriginal Affairs', 2018, 'Labor', 'Australia’s first treaty law: the First Peoples’ Assembly and the treaty negotiation framework.', -0.1, ['cohesion'], 58, -0.3, -0.4),
  L('ibac', 'Independent Broad-based Anti-corruption Commission Act', 'Democracy and Integrity', 2011, 'Coalition', 'IBAC investigates corruption and police misconduct.', -0.05, ['dem.corrupt', 'dem.trustParl'], 78, 0, -0.1),
  L('electoral', 'Electoral Act', 'Democracy and Integrity', 2002, 'Labor', 'Fixed four-year terms, compulsory preferential voting and the Victorian Electoral Commission. Group voting tickets end at the 2026 election.', -0.3, ['el.turnout', 'el.informal'], 70, 0, 0),
  L('conversion', 'Change or Suppression (Conversion) Practices Prohibition Act', 'Families and Communities', 2021, 'Labor', 'Bans practices that try to change or suppress a person’s sexuality or gender identity.', 0, [], 63, 0, -0.5),
  L('truthVic', 'Truth in political advertising', 'Democracy and Integrity', 0, '', 'Would make materially false electoral advertising an offence.', -0.005, ['dem.trustPol'], 84, 0, -0.2, { status: 'notInForce', settings: ['d.truth'], inForceWhen: { key: 'd.truth', value: 1 } }),
];
