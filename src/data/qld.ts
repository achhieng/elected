// Queensland: the state's Parliament, parties, Budget, laws and policies, used when a game is set
// in George Street. Queensland has one house: the 93-member Legislative Assembly (the Legislative
// Council was abolished in 1922), elected for fixed four-year terms on the last Saturday in
// October with compulsory preferential voting. The policy catalogue and tax levers are shared with
// New South Wales and re-worded here for Queensland, with Queensland settings where they differ.
//
// Sources: Electoral Commission of Queensland 2024 results (Legislative Assembly district results),
// Queensland Budget 2025–26 papers, and the statutes named below.
import type { CatPolicy, CatFx } from './catalogue';
import type { PolicyArea, Provision } from './policies';
import type { StartingLaw } from './australia';
import { NSW_CATALOGUE, NSW_CATEGORIES, NSW_CUTS, NSW_SPEND_FX, NSW_TAX_AREAS, NSW_TEMPLATES, NSW_AGENDA_TITLE } from './nsw';

// ---------------------------------------------------------------- the 2024 election
/**
 * 2024 Legislative Assembly primary vote by bloc (ECQ): LNP 41.52, Labor 32.56, Greens 9.89,
 * One Nation 8.00, independents 1.69; Katter's Australian 2.44, Family First 1.86, Legalise
 * Cannabis 1.60 and others make up the rest.
 */
export const QLD_PRIMARY_2024 = { ALP: 32.56, COAL: 41.52, GRN: 9.89, ONP: 8.0, IND: 1.69, OTH: 6.34 };
/** Labor's two-party-preferred vote in 2024 (the LNP won 53.8%). */
export const QLD_TPP_2024 = 46.2;

/** Assembly seats that changed between the 2024 election and January 2025 (none). */
export const QLD_HOLDERS_2025: Record<string, string> = {};

/** The state branches of the national parties, as they are known in George Street. */
export const QLD_BRANCH: Record<string, { name: string; blurb: string; short?: string }> = {
  ALP: { name: 'Queensland Labor', blurb: 'The Queensland branch of the Australian Labor Party: in government from 2015 to 2024, now in opposition after losing the 2024 election.' },
  LIB: { name: 'Liberal National Party', short: 'LNP', blurb: 'The Liberal National Party of Queensland, the merged Liberal and National party; in government since October 2024.' },
  LNP: { name: 'Liberal National Party', short: 'LNP', blurb: 'The Liberal National Party of Queensland, the merged Liberal and National party; in government since October 2024.' },
  GRN: { name: 'Queensland Greens', blurb: 'The Greens in Queensland: environmental and progressive, holding Maiwar in Brisbane’s inner west.' },
  ONP: { name: 'One Nation Queensland', blurb: "Pauline Hanson's home state branch, strongest in the regions and the outer suburbs." },
  SOC: { name: 'Queensland Socialists', short: 'Socialists', blurb: 'The socialist party in Queensland: public ownership, renters and workers first.' },
  KAP: { name: "Katter's Australian Party", blurb: 'A North Queensland party of farmers and miners, holding three seats in the Assembly.' },
};

/** How voters weigh issues in Queensland politics (youth crime and the cost of living loom large). */
export const QLD_SALIENCE = { economy: 8, housing: 8, health: 8, welfare: 4, climate: 4, immigration: 3, crime: 9, transport: 5, defence: 1, education: 5 };

// ---------------------------------------------------------------- the ministry
export const QLD_MINISTRY = [
  'Treasury', 'Finance', 'Health', 'Education', 'Transport & Main Roads', 'Police', 'Attorney-General', 'Housing & Public Works', 'State Development & Infrastructure', 'Energy',
  'Environment', 'Regional Development', 'Primary Industries', 'Youth Justice', 'Child Safety', 'Mental Health', 'Training', 'Natural Resources & Mines', 'Tourism', 'Olympic & Paralympic Games',
];

export const QLD_DEPARTMENTS: { id: string; name: string; role: string; areas: string[]; cats: string[]; base: number }[] = [
  { id: 'qt', name: 'Queensland Treasury', role: 'Treasury', areas: ['payrollTax', 'transferDuty', 'landTax', 'gamblingTax', 'royalties', 'motorTax'], cats: ['Tax'], base: 64 },
  { id: 'dpc', name: 'Department of the Premier and Cabinet', role: 'Prime Minister', areas: [], cats: ['Democracy and Integrity', 'Aboriginal Affairs'], base: 62 },
  { id: 'qh', name: 'Queensland Health', role: 'Health', areas: [], cats: ['Health'], base: 54 },
  { id: 'qldEducation', name: 'Department of Education', role: 'Education', areas: [], cats: ['Education and Skills'], base: 61 },
  { id: 'tmr', name: 'Department of Transport and Main Roads', role: 'Transport & Main Roads', areas: [], cats: ['Transport and Roads'], base: 58 },
  { id: 'qps', name: 'Queensland Police Service', role: 'Police', areas: [], cats: ['Police and Justice'], base: 57 },
  { id: 'doj', name: 'Department of Justice', role: 'Attorney-General', areas: [], cats: ['Police and Justice', 'Gaming and Racing'], base: 56 },
  { id: 'dhpw', name: 'Department of Housing and Public Works', role: 'Housing & Public Works', areas: [], cats: ['Housing and Planning'], base: 50 },
  { id: 'dsdip', name: 'Department of State Development, Infrastructure and Planning', role: 'State Development & Infrastructure', areas: [], cats: ['Housing and Planning', 'Workplace and Public Sector'], base: 60 },
  { id: 'dfsds', name: 'Department of Families, Seniors, Disability Services and Child Safety', role: 'Child Safety', areas: [], cats: ['Families and Communities'], base: 52 },
  { id: 'energy', name: 'Department of Energy and Climate', role: 'Energy', areas: [], cats: ['Energy and Environment'], base: 59 },
  { id: 'dpi', name: 'Department of Primary Industries', role: 'Primary Industries', areas: [], cats: ['Regional Queensland'], base: 62 },
];

// ---------------------------------------------------------------- the Budget
/** General government expenses by sector, 2025–26 ($bn). Total about $98bn. */
export const QLD_PORTFOLIOS: { id: string; name: string; base: number; info: string }[] = [
  { id: 'health', name: 'Health', base: 30.0, info: 'Public hospitals, the Queensland Ambulance Service, mental health and the hospital rescue plan.' },
  { id: 'education', name: 'Education and training', base: 21.0, info: 'State schools, free kindy, TAFE Queensland and funding for non-government schools.' },
  { id: 'transport', name: 'Transport and main roads', base: 9.5, info: 'Buses, Queensland Rail, the Bruce Highway and the 50-cent fares.' },
  { id: 'justice', name: 'Police, justice and youth justice', base: 9.0, info: 'The Queensland Police Service, courts, prisons, youth detention and emergency services.' },
  { id: 'social', name: 'Families, child safety and disability', base: 6.0, info: 'Child safety, family violence services, disability, seniors and concessions.' },
  { id: 'housing', name: 'Housing and homelessness', base: 3.0, info: 'Social housing, homelessness services and the Boost to Buy scheme.' },
  { id: 'environment', name: 'Energy, climate and environment', base: 3.0, info: 'National parks, the environment department and the electricity rebates.' },
  { id: 'regional', name: 'Regional Queensland and agriculture', base: 2.5, info: 'Primary industries, biosecurity, mines and regional development.' },
  { id: 'interest', name: 'Interest on debt', base: 4.5, info: 'Interest on the state’s borrowings through the Queensland Treasury Corporation.' },
  { id: 'other', name: 'Premier, Olympics and other', base: 9.5, info: 'The Department of the Premier and Cabinet, Treasury, the 2032 Olympic and Paralympic venues, and grants to councils.' },
];

/** Revenue, 2025–26 ($bn). Total about $89bn: coal royalties make Queensland unusual. */
export const QLD_REVENUE: { id: string; name: string; base: number; info: string }[] = [
  { id: 'gst', name: 'GST payments from the Commonwealth', base: 18.0, info: 'Queensland’s share of the GST pool, set by the Commonwealth Grants Commission.' },
  { id: 'grants', name: 'Other Commonwealth grants', base: 21.0, info: 'Hospital, schools, disability, housing and infrastructure funding from Canberra.' },
  { id: 'payroll', name: 'Payroll tax', base: 6.9, info: '4.75% of wages above $1.3 million (4.95% above $6.5 million), with a regional discount.' },
  { id: 'duty', name: 'Transfer duty', base: 6.2, info: 'Stamp duty on property sales. First home buyers pay none on new homes since May 2025.' },
  { id: 'land', name: 'Land tax', base: 2.5, info: 'An annual tax on investment land above $600,000 for individuals, up to 2.75%.' },
  { id: 'gambling', name: 'Gambling taxes', base: 1.8, info: 'Gaming machine taxes on clubs and hotels, casino taxes, lotteries and the betting tax.' },
  { id: 'motor', name: 'Motor vehicle taxes', base: 2.7, info: 'Registration fees and duty on vehicle purchases.' },
  { id: 'insurance', name: 'Insurance duties', base: 1.6, info: 'Duty on general insurance premiums.' },
  { id: 'otherTax', name: 'Other taxes', base: 1.0, info: 'The emergency management levy and other duties.' },
  { id: 'royalties', name: 'Coal and mineral royalties', base: 10.0, info: 'Coal royalties, with progressive tiers up to 40% at high prices since 2022, plus petroleum and minerals.' },
  { id: 'sales', name: 'Sales of goods and services', base: 6.0, info: 'Fees, fares, charges and rents.' },
  { id: 'otherRev', name: 'Interest, dividends and other revenue', base: 11.6, info: 'Dividends from the government-owned energy and water businesses, fines and other income.' },
];
export const QLD_GSP = 560;
export const QLD_DEBT_PCT = 9;

export const QLD_SPEND_FX = { ...NSW_SPEND_FX, regional: { ...NSW_SPEND_FX.regional, name: 'Regional Queensland and agriculture' } };
export const QLD_CUTS: [string, number, CatFx][] = NSW_CUTS.map(([id, pct, fx]) => [id, pct, fx]);
/** Revenue levers on the "Paying For It" page. */
export const QLD_FUNDING_TAX: Provision[] = [
  { id: 'tax.payroll', label: 'Payroll tax rate', min: 0, max: 1, step: 0.25, default: 0, unit: 'pts', left: 0.25, right: 0, help: 'About $1.4bn a year per point', perUnit: { a: 1.4, g: -0.03, j: -3, e: -0.12, grp: { biz: -1.2, wk: -0.2 }, ln: 'tax:payroll' } },
  { id: 'tax.land', label: 'Land tax rate', min: 0, max: 0.6, step: 0.1, default: 0, unit: 'pts', left: 0.2, right: 0, help: 'About $1.2bn a year per point', perUnit: { a: 1.2, e: -0.15, grp: { biz: -0.6, rnt: -0.3, ret: -0.3 }, ln: 'tax:land' } },
  { id: 'tax.coal', label: 'Top coal royalty tier', min: 0, max: 5, step: 1, default: 0, unit: 'pts', left: 0, right: 0, help: 'About $0.4bn a year per point at today’s prices', perUnit: { a: 0.4, g: -0.01, e: -0.1, grp: { biz: -0.3, reg: -0.2 }, ln: 'tax:royalties' } },
  { id: 'tax.pokies', label: 'Gaming machine tax', min: 0, max: 5, step: 1, default: 0, unit: 'pts', left: 2, right: 0, help: 'About $0.08bn a year per point', perUnit: { a: 0.08, e: -0.05, s: -0.05, grp: { biz: -0.08 }, ln: 'tax:gambling' } },
];

// ---------------------------------------------------------------- re-wording NSW material for Queensland
const WORDS: [RegExp, string][] = [
  [/Build the Western Harbour Tunnel and M6 stage 2 sooner/g, 'Build the Bruce Highway upgrades sooner'],
  [/Commit to Metro extensions to Macarthur and Tallawong–St Marys/g, 'Commit to the Sunshine Coast rail line and a Brisbane Metro extension'],
  [/icare scheme reforms for psychological injury passed in 2025/g, 'WorkCover Queensland reforms for psychological injury passed in 2024'],
  [/ClubsNSW/g, 'Clubs Queensland'],
  [/Native forest logging, the Great Koala National Park and land clearing\./g, 'Native forest logging, new national parks and land clearing.'],
  [/Great Koala National Park/g, 'new koala habitat national parks'],
  [/Net Zero Future Act/g, 'Clean Economy Jobs Act'],
  [/Ban gas connections in new homes from 2027/g, 'Require all-electric new public buildings'],
  [/opportunity class places/g, 'selective school places'],
  [/Western Sydney Motorists/g, 'Outer-Suburban Motorists'],
  [/Back Western Sydney/g, 'Back Logan and Ipswich'],
  [/Western Sydney Airport line/g, 'Sunshine Coast rail line'],
  [/Western Sydney/g, 'Logan and Ipswich'],
  [/Greater Sydney/g, 'South East Queensland'],
  [/Sydney Metro/g, 'Cross River Rail'],
  [/Metro West/g, 'Cross River Rail'],
  [/Sydney/g, 'Brisbane'],
  [/Regional NSW/g, 'Regional Queensland'],
  [/Homes NSW/g, 'the Department of Housing'],
  [/TAFE NSW/g, 'TAFE Queensland'],
  [/Service NSW/g, 'Smart Service Queensland'],
  [/NSW Health/g, 'Queensland Health'],
  [/NSW Police/g, 'Queensland Police'],
  [/Transport for NSW/g, 'the Department of Transport and Main Roads'],
  [/Macquarie Street/g, 'George Street'],
  [/New South Wales/g, 'Queensland'],
  [/\bNSW\b/g, 'Queensland'],
  [/Newcastle/g, 'Townsville'],
  [/Wollongong/g, 'Cairns'],
  [/Illawarra/g, 'Far North Queensland'],
  [/Central Coast/g, 'Sunshine Coast'],
  [/Hunter/g, 'Central Queensland'],
  [/Opal/g, 'go card'],
  [/ICAC/g, 'CCC'],
  [/Eraring/g, 'Callide'],
];
/** Queensland's settings where they differ from the NSW starting point (by the NSW wording). */
const NOW_QLD: Record<string, string> = {
  'Existing rebates for pensioners and low-income households': 'Pensioner and seniors electricity rebates; the $1,000 bill credit has ended',
  'Means-tested Active and Creative Kids voucher': 'Play On! sport vouchers for families',
  '$60 weekly toll cap': 'No toll relief',
  'Shared Equity Home Buyer Helper for key workers and single parents': 'Boost to Buy shared equity for first home buyers',
  'Ratios being phased into emergency departments': 'Nurse-to-patient ratios on public wards since 2016',
  '500 extra paramedics hired since 2023': 'Ambulance ramping well above target',
  'Pay rises won in 2023, among the best paid in Australia': 'Teachers’ pay deal of 2025',
  'Up to $4,220 a year of fee relief': '15 hours a week of free kindy',
  '100 new public preschools being built': 'Kindy places being expanded in growth suburbs',
  'Fee-free TAFE in priority courses with the Commonwealth': 'Free TAFE for under-25s',
  'Transport Oriented Development around 37 stations': 'Growth areas set by the SEQ Regional Plan',
  'Terraces and six-storey flats allowed near centres': 'Councils set their own density rules',
  'Housing Delivery Authority fast-tracks large projects': 'Economic Development Queensland fast-tracks priority projects',
  '8,400 new public homes under way, half for domestic violence survivors': 'Securing Our Housing Foundations: 53,500 social homes by 2044',
  'Banned since May 2025: landlords need a reason': 'No-grounds evictions banned since 2024',
  'Metro West and the Western Sydney Airport line under construction': 'Cross River Rail under construction, opening 2029',
  'Metro West and Western Sydney Airport line under construction': 'Cross River Rail under construction, opening 2029',
  'Bus Industry Taskforce reforms': 'Bus network review',
  'Opal fares with a $50 weekly cap': '50-cent public transport fares, made permanent in 2025',
  'Pothole repair program after the floods': 'Bruce Highway upgrade program',
  'Toll review recommendations being negotiated': 'Transurban tolls on Brisbane motorways',
  'Mobile speed cameras with warning signs': 'Mobile speed cameras without warning signs',
  'Pay rise agreed in 2024 with paid training': 'Police pay deal of 2025',
  'About 17,000 sworn officers, with vacancies': 'About 12,600 sworn officers, with a recruitment drive',
  'Metal detector wanding powers in crowded places': 'Jack’s Law wanding powers in safe night precincts',
  'Tougher test for 14–18-year-olds charged with serious break-ins, extended to 2026': 'Adult Crime, Adult Time: adult penalties for serious youth offences since December 2024',
  'Criminal infringement notices: up to two $400 fines before charges': 'Police drug diversion for small quantities',
  'Offence of publicly inciting racial hatred, added in 2025': 'Ban on hate symbols since 2024',
  'Five zones under the Electricity Infrastructure Roadmap': 'Renewable energy zones under the 2025 Energy Roadmap',
  'Eraring kept open to 2027, possibly 2029': 'Publicly owned coal stations kept open longer under the 2025 Energy Roadmap',
  'Callide kept open to 2027, possibly 2029': 'Publicly owned coal stations kept open longer under the 2025 Energy Roadmap',
  'Peak Demand Reduction Scheme incentives': 'Battery Booster rebates ended in 2025',
  '50% below 2005 by 2030, 70% by 2035, net zero by 2050': '30% below 2005 by 2030, 75% by 2035, net zero by 2050',
  'Announced in 2025: logging paused in 176,000 hectares': 'Native forest logging on state land ended in 2024',
  'Trials only; cash input limit cut to $500': 'No mandatory cashless gaming',
  'Cap of about 95,000 machines, reduced through forfeiture': 'About 46,000 machines in clubs and hotels',
  'Treaty commissioners consulting communities': 'Path to Treaty Act repealed in 2024',
  'Funded through the Parliament since 2023': 'CCC funded by the government of the day',
  'Caps, real-time disclosure, developer and gambling donations banned': 'Donation caps and a property developer donation ban',
  '128 councils': '77 councils',
  'Wage cap scrapped in 2023: bargaining within the budget': 'Public sector wages policy of 3% a year',
  'Investment Delivery Authority for projects over $1bn': 'The Coordinator-General for major projects',
};
function reword<T>(x: T): T {
  if (typeof x === 'string') {
    if (NOW_QLD[x]) return NOW_QLD[x] as T;
    let s: string = x;
    for (const [re, to] of WORDS) s = s.replace(re, to);
    return (NOW_QLD[s] ?? s) as T;
  }
  if (Array.isArray(x)) return x.map(reword) as T;
  if (x && typeof x === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) out[k] = typeof v === 'function' ? v : k === 'id' || k === 'ln' || k === 'line' || k === 'issue' ? v : reword(v);
    return out as T;
  }
  return x;
}

export const QLD_CATEGORIES = NSW_CATEGORIES.map((c) => (c === 'Regional NSW' ? 'Regional Queensland' : c));
export const QLD_CATALOGUE: CatPolicy[] = NSW_CATALOGUE.map((p) => ({ ...reword(p), cat: p.cat === 'Regional NSW' ? 'Regional Queensland' : p.cat }));
export const QLD_TEMPLATES = NSW_TEMPLATES.map((t) => ({ ...t, name: reword(t.name), desc: reword(t.desc) }));
export const QLD_AGENDA_TITLE: Record<string, string> = {
  ...NSW_AGENDA_TITLE,
  'Housing and Planning': 'Planning and Other Legislation Amendment',
  'Transport and Roads': 'Transport and Other Legislation Amendment',
  'Police and Justice': 'Police Powers and Responsibilities and Other Legislation Amendment',
  'Families and Communities': 'Child Protection and Other Legislation Amendment',
  'Regional NSW': 'Primary Industries Legislation Amendment',
  'Regional Queensland': 'Primary Industries Legislation Amendment',
  'Gaming and Racing': 'Gaming and Racing Legislation Amendment',
  'Aboriginal Affairs': 'Aboriginal and Torres Strait Islander Legislation Amendment',
};

/** The state taxes, with Queensland's rates in the help text and revenue scaled to Queensland's tax base. */
const TAX_HELP: Record<string, string> = {
  'payrollTax.rate': 'Now 4.75% of wages above the threshold (4.95% above $6.5 million)',
  'payrollTax.threshold': 'Now $1.3 million of wages a year',
  'transferDuty.fhb': 'Now no duty on new homes for first home buyers, and a concession on established homes up to $800,000',
  'transferDuty.rates': 'Now about 3.5% to 5.75% of the price',
  'transferDuty.foreign': 'Now 8% on top of normal duty',
  'landTax.rate': 'Now a progressive scale up to 2.75%',
  'landTax.threshold': 'Now $600,000 of land value for individuals',
  'landTax.foreign': 'Now 3% a year',
  'gamblingTax.pokies': 'Now a sliding rate on venue revenue, up to about 35% for hotels',
  'gamblingTax.betting': 'Now 20% of net wagering revenue',
  'royalties.coal': 'Now 7% to 40%, with the top tiers above $175, $225 and $300 a tonne',
  'motorTax.rego': 'About $2.7bn a year now',
  'motorTax.ev': 'Struck down by the High Court in 2023',
};
const TAX_SCALE: Record<string, number> = { payrollTax: 0.62, transferDuty: 0.55, landTax: 0.4, gamblingTax: 0.65, royalties: 3.3, motorTax: 0.8 };
export const QLD_TAX_AREAS: PolicyArea[] = NSW_TAX_AREAS.map((a) => ({
  ...a,
  name: a.id === 'royalties' ? 'Coal and mineral royalties' : a.name,
  title: a.id === 'transferDuty' ? () => 'Duties and Other Legislation Amendment Bill' : a.id === 'landTax' ? () => 'Land Tax and Other Legislation Amendment Bill' : a.id === 'royalties' ? () => 'Mineral Resources (Royalty) Amendment Bill' : a.title,
  provisions: a.provisions.map((p) => ({ ...p, help: TAX_HELP[`${a.id}.${p.id}`] ?? p.help })),
  model: (p: Record<string, number>) => {
    const r = a.model(p);
    return { ...r, annual: r.annual * (TAX_SCALE[a.id] ?? 0.7) };
  },
}));
export const QLD_TAX_IDS = QLD_TAX_AREAS.map((a) => a.id);

// ---------------------------------------------------------------- laws in force at the start
const L = (id: string, name: string, portfolio: string, year: number, by: string, what: string, cost: number, effects: string[], support: number, econ: number, social: number, extra: Partial<StartingLaw> = {}): StartingLaw =>
  ({ id, name, portfolio: portfolio as StartingLaw['portfolio'], year, by, what, cost, effects, support, lean: { econ, social }, ...extra });
export const QLD_STARTING_LAWS: StartingLaw[] = [
  L('hhb', 'Hospital and Health Boards Act', 'Health', 2011, 'Coalition', 'Runs the public hospital system through 16 hospital and health services, with nurse-to-patient ratios since 2016.', -30.0, ['h.edOnTime', 'h.elective'], 84, -0.3, 0),
  L('vad', 'Voluntary Assisted Dying Act', 'Health', 2021, 'Conscience vote', 'Assisted dying for adults with a terminal illness, in force since 2023.', -0.02, ['h.sat'], 70, 0, -0.5),
  L('top', 'Termination of Pregnancy Act', 'Health', 2018, 'Conscience vote', 'Removed abortion from the Criminal Code and regulates it as health care.', 0, [], 62, 0, -0.5),
  L('education', 'Education (General Provisions) Act', 'Education and Skills', 2006, 'Labor', 'Free, compulsory state schooling, with free kindy and TAFE Queensland alongside.', -21.0, ['ed.score', 'ed.y12'], 84, -0.2, 0),
  L('tenancies', 'Residential Tenancies and Rooming Accommodation Act', 'Housing and Planning', 2008, 'Labor', 'Renters’ rights: minimum standards, rent rises once a year and no-grounds evictions banned.', 0, ['rent.afford'], 68, -0.3, -0.1),
  L('planningAct', 'Planning Act', 'Housing and Planning', 2016, 'Labor', 'The planning system: council planning schemes, the SEQ Regional Plan and the Minister’s call-in powers.', -0.4, ['housing.supply'], 52, 0, 0),
  L('housingAct', 'Housing Act', 'Housing and Planning', 2003, 'Labor', 'Social housing and homelessness services.', -3.0, ['homeless.total'], 72, -0.4, 0),
  L('transport', 'Transport Operations (Passenger Transport) Act', 'Transport and Roads', 1994, 'Labor', 'Translink, Queensland Rail, bus contracts and the 50-cent fares.', -9.5, ['inf.congestion', 'inf.score'], 76, -0.1, 0),
  L('criminalCode', 'Criminal Code Act', 'Police and Justice', 1899, 'Ministerial', 'Sir Samuel Griffith’s Criminal Code, the state’s main criminal law.', 0, ['cr.rate'], 80, 0, 0.1),
  L('youthJustice', 'Making Queensland Safer Act', 'Police and Justice', 2024, 'Coalition', 'Adult Crime, Adult Time: adult penalties for young people convicted of serious offences, and detention as a last resort removed.', -0.6, ['cr.incarc', 'cr.property'], 66, 0.1, 0.5),
  L('bail', 'Bail Act', 'Police and Justice', 1980, 'Coalition', 'Who gets bail, with breach of bail an offence for children since 2024.', -0.1, ['cr.incarc'], 58, 0, 0.3),
  L('police', 'Police Service Administration Act', 'Police and Justice', 1990, 'Labor', 'Establishes the Queensland Police Service and the Commissioner.', -4.0, ['cr.property', 'cr.violent'], 82, 0, 0.2),
  L('fv', 'Domestic and Family Violence Protection Act', 'Police and Justice', 2012, 'Coalition', 'Protection orders, with coercive control made a crime from 2025.', -0.6, ['cr.fdv'], 86, 0, 0),
  L('care', 'Child Protection Act', 'Families and Communities', 1999, 'Labor', 'Child safety, foster and kinship care and the Childrens Court.', -2.5, ['pov.child'], 80, -0.2, 0),
  L('climate', 'Clean Economy Jobs Act', 'Energy and Environment', 2024, 'Labor', 'Emissions 30% below 2005 by 2030, 75% by 2035 and net zero by 2050.', 0, ['env.emissions'], 60, -0.2, -0.4),
  L('energy', 'Energy Roadmap Amendment Act', 'Energy and Environment', 2025, 'Coalition', 'Dropped the renewable energy targets and keeps the publicly owned coal stations running longer.', -0.2, ['env.renew', 'inf.power'], 52, 0.3, 0.2),
  L('irAct', 'Industrial Relations Act', 'Workplace and Public Sector', 2016, 'Labor', 'The state system for public servants and council workers, with the Queensland Industrial Relations Commission.', 0, ['wages'], 58, -0.2, 0),
  L('gaming', 'Gaming Machine Act', 'Gaming and Racing', 1991, 'Labor', 'Licences and taxes for poker machines in clubs and hotels.', 1.8, ['cr.rate'], 46, 0.2, 0),
  L('payrollTaxAct', 'Payroll Tax Act', 'Tax', 1971, 'Coalition', '4.75% of wages above $1.3 million, with a discount for regional employers.', 6.9, ['biz.score'], 38, 0.1, 0, { area: 'payrollTax' }),
  L('duties', 'Duties Act', 'Tax', 2001, 'Labor', 'Transfer duty, with no duty for first home buyers on new homes since 2025.', 6.2, ['home.own'], 34, 0.1, 0, { area: 'transferDuty' }),
  L('landTaxAct', 'Land Tax Act', 'Tax', 2010, 'Labor', 'An annual tax on investment and commercial land above $600,000. Homes are exempt.', 2.5, ['rent.afford'], 40, -0.1, 0, { area: 'landTax' }),
  L('royaltiesAct', 'Mineral Resources Act', 'Tax', 1989, 'Coalition', 'Mining leases and coal royalties, with progressive tiers up to 40% added in 2022.', 10.0, ['biz.score'], 58, -0.2, 0, { area: 'royalties' }),
  L('ccc', 'Crime and Corruption Act', 'Democracy and Integrity', 2001, 'Labor', 'The Crime and Corruption Commission investigates corruption in the public sector.', -0.05, ['dem.corrupt', 'dem.trustParl'], 76, 0, -0.1),
  L('electoral', 'Electoral Act', 'Democracy and Integrity', 1992, 'Labor', 'Fixed four-year terms (since the 2016 referendum), compulsory preferential voting, donation caps and the Electoral Commission of Queensland.', -0.3, ['el.turnout', 'el.informal'], 70, 0, 0),
  L('truthQld', 'Truth in political advertising', 'Democracy and Integrity', 0, '', 'Would make materially false electoral advertising an offence.', -0.005, ['dem.trustPol'], 84, 0, -0.2, { status: 'notInForce', settings: ['d.truth'], inForceWhen: { key: 'd.truth', value: 1 } }),
];
