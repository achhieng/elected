// Australian federal settings, taxes, programs and laws as they stand at the start of the
// game (mid-2025). Figures are rounded and approximate; they seed the simulation and every
// later value is driven by the economy and the laws the player and AI pass.

// ---------------------------------------------------------------- policy settings
export interface SettingDef {
  key: string;
  label: string;
  value: number;
  unit: string;
  /** an option label for discrete settings */
  options?: Record<number, string>;
}

export const SETTINGS: SettingDef[] = [
  // income tax
  { key: 'it.free', label: 'Tax-free threshold', value: 18200, unit: '$' },
  { key: 'it.r1', label: 'First bracket rate ($18,201–$45,000)', value: 16, unit: '%' },
  { key: 'it.r2', label: 'Second bracket rate (to the 37% threshold)', value: 30, unit: '%' },
  { key: 'it.t3', label: 'Where the 37% bracket starts', value: 135000, unit: '$' },
  { key: 'it.r3', label: 'Third bracket rate', value: 37, unit: '%' },
  { key: 'it.t4', label: 'Where the top rate starts', value: 190000, unit: '$' },
  { key: 'it.r4', label: 'Top marginal rate', value: 45, unit: '%' },
  { key: 'it.lito', label: 'Low income tax offset (maximum)', value: 700, unit: '$' },
  { key: 'ml', label: 'Medicare levy', value: 2, unit: '%' },
  { key: 'mls', label: 'Medicare levy surcharge (average)', value: 1.25, unit: '%' },
  // business and consumption
  { key: 'co.large', label: 'Company tax rate (large business)', value: 30, unit: '%' },
  { key: 'co.small', label: 'Company tax rate (small and medium business)', value: 25, unit: '%' },
  { key: 'co.iawo', label: 'Instant asset write-off threshold', value: 20, unit: '$k' },
  { key: 'gst', label: 'GST rate', value: 10, unit: '%' },
  { key: 'gst.base', label: 'Fresh food, health and education', value: 0, unit: '', options: { 0: 'GST-free', 1: 'Taxed' } },
  { key: 'cgt', label: 'Capital gains discount', value: 50, unit: '%' },
  { key: 'ng', label: 'Negative gearing', value: 0, unit: '', options: { 0: 'Allowed on all property', 1: 'New builds only', 2: 'Abolished' } },
  { key: 'frank', label: 'Cash refunds of franking credits', value: 0, unit: '', options: { 0: 'Allowed', 1: 'Ended' } },
  { key: 'sup.tax', label: 'Tax on super contributions and earnings', value: 15, unit: '%' },
  { key: 'div296', label: 'Extra tax on super balances over $3m', value: 0, unit: '', options: { 0: 'Not in force', 1: 'In force' } },
  { key: 'sg', label: 'Superannuation Guarantee', value: 12, unit: '%' },
  { key: 'ex.fuel', label: 'Fuel excise', value: 50.8, unit: 'c/L' },
  { key: 'ex.tob', label: 'Tobacco excise (per stick)', value: 1.45, unit: '$' },
  { key: 'ex.alc', label: 'Spirits excise (per litre of alcohol)', value: 106, unit: '$' },
  { key: 'wet', label: 'Wine equalisation tax', value: 29, unit: '%' },
  { key: 'lct', label: 'Luxury car tax', value: 33, unit: '%' },
  { key: 'tariff', label: 'General tariff rate', value: 5, unit: '%' },
  { key: 'fbt', label: 'Fringe benefits tax', value: 47, unit: '%' },
  { key: 'prrt', label: 'Petroleum resource rent tax', value: 40, unit: '%' },
  // payments
  { key: 'w.js', label: 'JobSeeker (single, per fortnight)', value: 790, unit: '$' },
  { key: 'w.pen', label: 'Age Pension (single, per fortnight)', value: 1179, unit: '$' },
  { key: 'w.penAge', label: 'Age Pension age', value: 67, unit: 'yrs' },
  { key: 'w.dsp', label: 'Disability Support Pension (single, per fortnight)', value: 1179, unit: '$' },
  { key: 'w.ftb', label: 'Family Tax Benefit Part A (per child, per fortnight)', value: 236, unit: '$' },
  { key: 'w.cra', label: 'Rent Assistance (single, maximum per fortnight)', value: 215, unit: '$' },
  { key: 'cc.subsidy', label: 'Child Care Subsidy (maximum)', value: 90, unit: '%' },
  { key: 'ppl', label: 'Paid Parental Leave', value: 24, unit: 'weeks' },
  { key: 'iw.minwage', label: 'National minimum wage (per hour)', value: 24.95, unit: '$' },
  { key: 'iw.gig', label: 'Gig worker minimum standards', value: 1, unit: '', options: { 0: 'None', 1: 'In force' } },
  { key: 'iw.union', label: 'Union right of entry', value: 0, unit: '', options: { [-1]: 'Restricted', 0: 'Current law', 1: 'Expanded' } },
  // spending programs (extra over the starting baseline, $bn a year)
  { key: 'h.medicare', label: 'Extra Medicare and bulk-billing funding', value: 0, unit: '$bn' },
  { key: 'h.hosp', label: 'Extra public hospital funding', value: 0, unit: '$bn' },
  { key: 'h.dental', label: 'Medicare dental scheme', value: 0, unit: '', options: { 0: 'None', 1: 'In force' } },
  { key: 'h.pbs', label: 'Extra PBS listings', value: 0, unit: '$bn' },
  { key: 'h.aged', label: 'Extra aged care funding', value: 0, unit: '$bn' },
  { key: 'ed.schools', label: 'Extra public school funding', value: 0, unit: '$bn' },
  { key: 'ed.tafe', label: 'Fee-free TAFE places a year', value: 100, unit: 'k' },
  { key: 'ed.uni', label: 'University fee change', value: 0, unit: '%' },
  { key: 'inf.roads', label: 'Extra roads investment', value: 0, unit: '$bn' },
  { key: 'inf.rail', label: 'Extra urban rail investment', value: 0, unit: '$bn' },
  { key: 'inf.grid', label: 'Extra energy grid investment', value: 0, unit: '$bn' },
  { key: 'inf.water', label: 'Extra water infrastructure', value: 0, unit: '$bn' },
  { key: 'inf.nbn', label: 'Extra NBN investment', value: 0, unit: '$bn' },
  { key: 'env.target', label: 'Legislated emissions reduction target', value: 43, unit: '%' },
  { key: 'env.subsidy', label: 'Renewables and storage subsidies (extra)', value: 0, unit: '$bn' },
  { key: 'env.carbon', label: 'Carbon price', value: 0, unit: '$/t' },
  { key: 'hs.grant', label: 'First home buyer grant', value: 0, unit: '$k' },
  { key: 'hs.homes', label: 'Extra social and affordable homes a year', value: 0, unit: 'k' },
  { key: 'def', label: 'Defence spending', value: 2.0, unit: '% of GDP' },
  { key: 'mig.perm', label: 'Permanent migration program', value: 185, unit: 'k' },
  { key: 'mig.stud', label: 'International student commencements', value: 270, unit: 'k' },
  { key: 'mig.hum', label: 'Humanitarian program', value: 20, unit: 'k' },
  { key: 'j.afp', label: 'Australian Federal Police funding', value: 1.9, unit: '$bn' },
  { key: 'j.fdv', label: 'Family and domestic violence programs', value: 0.8, unit: '$bn' },
  { key: 'j.divert', label: 'Rehabilitation and diversion programs', value: 0.3, unit: '$bn' },
  { key: 'j.sentencing', label: 'Sentencing for federal offences', value: 0, unit: '', options: { [-1]: 'More non-custodial', 0: 'Current law', 1: 'Mandatory minimums' } },
  // democracy
  { key: 'd.voterId', label: 'Voter ID at polling places', value: 0, unit: '', options: { 0: 'Not required', 1: 'Required' } },
  { key: 'd.truth', label: 'Truth in political advertising', value: 0, unit: '', options: { 0: 'Not federally in force', 1: 'In force' } },
  { key: 'd.donations', label: 'Donation disclosure', value: 2, unit: '', options: { 0: 'Real time, over $1,000', 1: 'Over $5,000', 2: 'Over about $17,000' } },
  { key: 'd.votingAge', label: 'Voting age', value: 18, unit: '' },
  { key: 'd.prisoners', label: 'Prisoner voting', value: 1, unit: '', options: { 0: 'Not allowed', 1: 'Sentences under 3 years', 2: 'All prisoners' } },
];

export const SETTING = Object.fromEntries(SETTINGS.map((d) => [d.key, d])) as Record<string, SettingDef>;
export const POLICY0: Record<string, number> = Object.fromEntries(SETTINGS.map((d) => [d.key, d.value]));

/** How each bill provision changes the settings, and which budget line its money lands on. */
export interface ProvMap {
  key?: string | ((p: Record<string, number>) => string);
  keys?: string[];
  mode: 'add' | 'set' | 'pct';
  /** budget line for the money this provision raises or spends */
  fiscal?: string;
}
export const SETTING_MAP: Record<string, Record<string, ProvMap>> = {
  incomeTax: {
    low: { keys: ['it.r1', 'it.r2'], mode: 'add', fiscal: 'tax:income' },
    top: { key: 'it.r4', mode: 'add', fiscal: 'tax:income' },
    threshold: { key: 'it.free', mode: 'add', fiscal: 'tax:income' },
    mid: { key: 'it.r2', mode: 'add', fiscal: 'tax:income' },
    third: { key: 'it.r3', mode: 'add', fiscal: 'tax:income' },
    t3: { key: 'it.t3', mode: 'add', fiscal: 'tax:income' },
    t4: { key: 'it.t4', mode: 'add', fiscal: 'tax:income' },
    lito: { key: 'it.lito', mode: 'add', fiscal: 'tax:income' },
  },
  companyTax: { rate: { key: 'co.large', mode: 'add', fiscal: 'tax:company' }, small: { key: 'co.small', mode: 'add', fiscal: 'tax:company' }, writeoff: { key: 'co.iawo', mode: 'set', fiscal: 'tax:company' } },
  gst: { rate: { key: 'gst', mode: 'add', fiscal: 'tax:gst' }, food: { key: 'gst.base', mode: 'set', fiscal: 'tax:gst' } },
  health: {
    medicare: { key: 'h.medicare', mode: 'add', fiscal: 'spend:health' },
    hospitals: { key: 'h.hosp', mode: 'add', fiscal: 'spend:health' },
    dental: { key: 'h.dental', mode: 'set', fiscal: 'spend:health' },
    pbs: { key: 'h.pbs', mode: 'add', fiscal: 'spend:health' },
    aged: { key: 'h.aged', mode: 'add', fiscal: 'spend:health' },
  },
  education: { schools: { key: 'ed.schools', mode: 'add', fiscal: 'spend:education' }, tafe: { key: 'ed.tafe', mode: 'add', fiscal: 'spend:education' }, uni: { key: 'ed.uni', mode: 'add', fiscal: 'spend:education' } },
  welfare: {
    jobseeker: { key: 'w.js', mode: 'add', fiscal: 'spend:social' },
    pension: { key: 'w.pen', mode: 'add', fiscal: 'spend:social' },
    age: { key: 'w.penAge', mode: 'add', fiscal: 'spend:social' },
    dsp: { key: 'w.dsp', mode: 'add', fiscal: 'spend:social' },
    ftb: { key: 'w.ftb', mode: 'add', fiscal: 'spend:social' },
    rent: { key: 'w.cra', mode: 'add', fiscal: 'spend:social' },
  },
  infrastructure: { spend: { key: (p) => ['inf.roads', 'inf.rail', 'inf.grid', 'inf.water', 'inf.nbn'][p.type ?? 0] ?? 'inf.roads', mode: 'add', fiscal: 'spend:infrastructure' } },
  environment: { target: { key: 'env.target', mode: 'set' }, subsidy: { key: 'env.subsidy', mode: 'add', fiscal: 'spend:environment' }, carbon: { key: 'env.carbon', mode: 'set', fiscal: 'tax:carbon' } },
  housing: { grant: { key: 'hs.grant', mode: 'add', fiscal: 'spend:housing' }, homes: { key: 'hs.homes', mode: 'add', fiscal: 'spend:housing' }, gearing: { key: 'ng', mode: 'set', fiscal: 'tax:income' } },
  industrial: { minwage: { key: 'iw.minwage', mode: 'pct', fiscal: 'tax:income' }, gig: { key: 'iw.gig', mode: 'set' }, union: { key: 'iw.union', mode: 'set' } },
  defence: { pct: { key: 'def', mode: 'add', fiscal: 'spend:defence' } },
  childcare: { subsidy: { key: 'cc.subsidy', mode: 'add', fiscal: 'spend:social' } },
  levies: { levy: { key: 'ml', mode: 'add', fiscal: 'tax:medicare' }, mls: { key: 'mls', mode: 'add', fiscal: 'tax:mls' } },
  investment: {
    cgt: { key: 'cgt', mode: 'add', fiscal: 'tax:cgt' },
    franking: { key: 'frank', mode: 'set', fiscal: 'tax:company' },
    supTax: { key: 'sup.tax', mode: 'add', fiscal: 'tax:super' },
    div296: { key: 'div296', mode: 'set', fiscal: 'tax:super' },
    sg: { key: 'sg', mode: 'add', fiscal: 'tax:super' },
  },
  excise: {
    fuel: { key: 'ex.fuel', mode: 'add', fiscal: 'tax:fuel' },
    tobacco: { key: 'ex.tob', mode: 'pct', fiscal: 'tax:tobacco' },
    alcohol: { key: 'ex.alc', mode: 'pct', fiscal: 'tax:alcohol' },
    wet: { key: 'wet', mode: 'add', fiscal: 'tax:alcohol' },
    lct: { key: 'lct', mode: 'add', fiscal: 'tax:lct' },
    tariff: { key: 'tariff', mode: 'add', fiscal: 'tax:customs' },
    fbt: { key: 'fbt', mode: 'add', fiscal: 'tax:fbt' },
    prrt: { key: 'prrt', mode: 'add', fiscal: 'tax:prrt' },
  },
  immigration: { permanent: { key: 'mig.perm', mode: 'add', fiscal: 'tax:income' }, students: { key: 'mig.stud', mode: 'add', fiscal: 'tax:income' }, humanitarian: { key: 'mig.hum', mode: 'add', fiscal: 'spend:social' } },
  justice: { afp: { key: 'j.afp', mode: 'add', fiscal: 'spend:justice' }, fdv: { key: 'j.fdv', mode: 'add', fiscal: 'spend:justice' }, divert: { key: 'j.divert', mode: 'add', fiscal: 'spend:justice' }, sentencing: { key: 'j.sentencing', mode: 'set', fiscal: 'spend:justice' } },
  integrity: { voterId: { key: 'd.voterId', mode: 'set', fiscal: 'spend:other' }, truth: { key: 'd.truth', mode: 'set', fiscal: 'spend:other' }, donations: { key: 'd.donations', mode: 'set', fiscal: 'spend:other' }, votingAge: { key: 'd.votingAge', mode: 'set' }, prisoners: { key: 'd.prisoners', mode: 'set' } },
};

// ---------------------------------------------------------------- income groups
export interface IncomeGroup {
  id: string;
  name: string;
  /** share of adults */
  pop: number;
  /** average pre-tax income in 2025, $ a year */
  income: number;
}
export const INCOME_GROUPS: IncomeGroup[] = [
  { id: 'd1', name: 'Bottom 10%', pop: 0.1, income: 8000 },
  { id: 'd2', name: '10–20%', pop: 0.1, income: 18500 },
  { id: 'd3', name: '20–30%', pop: 0.1, income: 28000 },
  { id: 'd4', name: '30–40%', pop: 0.1, income: 39000 },
  { id: 'd5', name: '40–50%', pop: 0.1, income: 50000 },
  { id: 'd6', name: '50–60%', pop: 0.1, income: 62000 },
  { id: 'd7', name: '60–70%', pop: 0.1, income: 76000 },
  { id: 'd8', name: '70–80%', pop: 0.1, income: 93000 },
  { id: 'd9', name: '80–90%', pop: 0.1, income: 118000 },
  { id: 'p90', name: '90–99%', pop: 0.09, income: 178000 },
  { id: 'p99', name: 'Top 1%', pop: 0.009, income: 600000 },
  { id: 'p999', name: 'Top 0.1%', pop: 0.001, income: 4500000 },
];
export const ADULTS_M = 22.4;
/** share of income that is taxable after deductions and the capital gains discount */
export const TAXABLE = [0.95, 0.95, 0.95, 0.95, 0.95, 0.94, 0.94, 0.93, 0.92, 0.88, 0.8, 0.65];

/** who receives each payment, by income group (shares sum to 1) */
export const PAYMENTS: { id: string; name: string; base: number; setting?: string; shares: number[] }[] = [
  { id: 'js', name: 'JobSeeker', base: 15, setting: 'w.js', shares: [0.3, 0.25, 0.18, 0.1, 0.07, 0.04, 0.03, 0.02, 0.01, 0, 0, 0] },
  { id: 'pen', name: 'Age Pension', base: 62, setting: 'w.pen', shares: [0.1, 0.2, 0.2, 0.17, 0.12, 0.09, 0.06, 0.04, 0.02, 0, 0, 0] },
  { id: 'dsp', name: 'Disability Support Pension', base: 21, setting: 'w.dsp', shares: [0.25, 0.25, 0.2, 0.12, 0.08, 0.05, 0.03, 0.02, 0, 0, 0, 0] },
  { id: 'ftb', name: 'Family Tax Benefit', base: 19, setting: 'w.ftb', shares: [0.08, 0.1, 0.13, 0.15, 0.15, 0.14, 0.11, 0.08, 0.06, 0, 0, 0] },
  { id: 'cra', name: 'Rent Assistance', base: 6, setting: 'w.cra', shares: [0.25, 0.25, 0.2, 0.13, 0.08, 0.05, 0.03, 0.01, 0, 0, 0, 0] },
  { id: 'ccs', name: 'Child Care Subsidy', base: 14, setting: 'cc.subsidy', shares: [0.02, 0.03, 0.05, 0.07, 0.1, 0.13, 0.15, 0.17, 0.16, 0.12, 0, 0] },
  { id: 'medicare', name: 'Medicare (value of services)', base: 36, shares: [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.09, 0.009, 0.001] },
];

// ---------------------------------------------------------------- taxes
export type TaxDriver = 'wages' | 'jobs' | 'consumption' | 'prices' | 'profits' | 'commodities' | 'wealth' | 'population' | 'volume' | 'imports';
export interface TaxDef {
  id: string;
  name: string;
  /** revenue in 2025-26, $bn */
  base: number;
  /** the bill builder area that changes it */
  area: string;
  who: string;
  info: string;
  /** elasticity of revenue to each driver */
  el: Partial<Record<TaxDriver, number>>;
  /** share collected from each income group (computed for income tax and the levy) */
  shares?: number[];
}
export const TAXES: TaxDef[] = [
  {
    id: 'income', name: 'Individual income tax', base: 322, area: 'incomeTax',
    who: 'Everyone earning over the tax-free threshold, at marginal rates of 16%, 30%, 37% and 45%.',
    info: 'The biggest tax by far. Wage growth pushes people into higher brackets (bracket creep), so revenue grows faster than wages unless brackets are lifted.',
    el: { wages: 1.3, jobs: 1, population: 1 },
  },
  {
    id: 'company', name: 'Company tax', base: 145, area: 'companyTax',
    who: 'Companies, at 30% (25% for small and medium businesses). Shown here as borne by shareholders and workers; franking credits pass it through to Australian shareholders.',
    info: 'Rises and falls with company profits, especially mining profits when commodity prices are high.',
    el: { profits: 1.4, commodities: 0.4 },
    shares: [0.01, 0.015, 0.025, 0.04, 0.06, 0.08, 0.1, 0.12, 0.14, 0.25, 0.1, 0.06],
  },
  {
    id: 'gst', name: 'GST', base: 95, area: 'gst',
    who: 'Consumers, as 10% on most goods and services. Fresh food, health and education are GST-free. All GST goes to the states.',
    info: 'Follows household spending. Because lower-income households spend more of their income, it takes a bigger share of their income.',
    el: { consumption: 1 },
    shares: [0.05, 0.06, 0.07, 0.08, 0.09, 0.1, 0.11, 0.12, 0.13, 0.15, 0.03, 0.01],
  },
  {
    id: 'medicare', name: 'Medicare levy', base: 22, area: 'levies',
    who: 'Taxpayers, at 2% of taxable income. Low-income earners are exempt.',
    info: 'A flat levy on taxable income that helps fund Medicare. Grows with wages and employment.',
    el: { wages: 1.05, jobs: 1, population: 1 },
  },
  {
    id: 'cgt', name: 'Capital gains tax', base: 22, area: 'investment',
    who: 'People selling assets at a profit. Gains are taxed as income, with a 50% discount after 12 months. The family home is exempt.',
    info: 'Very sensitive to property and share prices. Concentrated at the top of the income scale.',
    el: { wealth: 2 },
    shares: [0, 0.01, 0.01, 0.02, 0.03, 0.04, 0.05, 0.07, 0.1, 0.3, 0.2, 0.17],
  },
  {
    id: 'super', name: 'Superannuation taxes', base: 20, area: 'investment',
    who: 'Super funds, at 15% on contributions and earnings.',
    info: 'Grows with wages (contributions) and investment returns (earnings).',
    el: { wages: 0.6, wealth: 0.6, population: 0.4 },
    shares: [0.01, 0.02, 0.03, 0.05, 0.07, 0.08, 0.1, 0.12, 0.14, 0.24, 0.09, 0.05],
  },
  {
    id: 'fuel', name: 'Fuel excise', base: 25, area: 'excise',
    who: 'Motorists and businesses, at about 51 cents a litre, indexed twice a year. Heavy vehicles and farms claim fuel tax credits.',
    info: 'Indexed to inflation, but slowly eroded as cars become more efficient and electric.',
    el: { prices: 1, population: 1, volume: -1.5 },
    shares: [0.04, 0.05, 0.07, 0.09, 0.1, 0.11, 0.12, 0.13, 0.13, 0.13, 0.02, 0.01],
  },
  {
    id: 'tobacco', name: 'Tobacco excise', base: 9, area: 'excise',
    who: 'Smokers, as a per-stick rate, indexed twice a year.',
    info: 'Falling fast as smoking declines and illicit tobacco takes market share.',
    el: { prices: 1, volume: -12 },
    shares: [0.14, 0.14, 0.13, 0.12, 0.11, 0.1, 0.09, 0.07, 0.05, 0.04, 0.007, 0.003],
  },
  {
    id: 'alcohol', name: 'Alcohol excise and WET', base: 7.5, area: 'excise',
    who: 'Drinkers, as per-litre-of-alcohol rates on beer and spirits, plus the 29% wine equalisation tax.',
    info: 'Indexed to inflation. Volumes are slowly falling as Australians drink less.',
    el: { prices: 1, population: 1, volume: -1 },
    shares: [0.04, 0.05, 0.06, 0.08, 0.09, 0.1, 0.12, 0.13, 0.14, 0.15, 0.03, 0.01],
  },
  {
    id: 'fbt', name: 'Fringe benefits tax', base: 4.5, area: 'excise',
    who: 'Employers, at 47% of the taxable value of benefits such as cars and entertainment.',
    info: 'Follows wages and employment in white-collar industries.',
    el: { wages: 1, jobs: 1 },
    shares: [0, 0, 0.01, 0.02, 0.04, 0.06, 0.08, 0.12, 0.17, 0.33, 0.12, 0.05],
  },
  {
    id: 'prrt', name: 'Petroleum resource rent tax', base: 1.8, area: 'excise',
    who: 'Offshore oil and gas projects, at 40% of profits after generous deductions.',
    info: 'Swings with oil and gas prices.',
    el: { commodities: 1.6 },
    shares: [0, 0, 0, 0, 0.01, 0.02, 0.03, 0.04, 0.05, 0.3, 0.3, 0.25],
  },
  {
    id: 'lct', name: 'Luxury car tax', base: 1, area: 'excise',
    who: 'Buyers of cars above the luxury threshold (about $80,000), at 33% of the amount above it.',
    info: 'Follows spending on new cars.',
    el: { consumption: 1.3 },
    shares: [0, 0, 0, 0.01, 0.02, 0.04, 0.06, 0.1, 0.17, 0.4, 0.14, 0.06],
  },
  {
    id: 'customs', name: 'Customs duties and tariffs', base: 3.5, area: 'excise',
    who: 'Importers, at a general 5% rate with many free trade exemptions. Most of the cost is passed on to consumers.',
    info: 'Follows imports. Higher tariffs raise prices and invite retaliation.',
    el: { imports: 1 },
    shares: [0.05, 0.06, 0.07, 0.08, 0.09, 0.1, 0.11, 0.12, 0.13, 0.15, 0.03, 0.01],
  },
  {
    id: 'mls', name: 'Medicare levy surcharge', base: 0.6, area: 'levies',
    who: 'Higher earners without private hospital cover, at 1% to 1.5% of income.',
    info: 'Mostly works as a nudge: people buy private cover rather than pay it.',
    el: { wages: 1 },
    shares: [0, 0, 0, 0, 0, 0.03, 0.07, 0.12, 0.2, 0.43, 0.1, 0.05],
  },
  {
    id: 'carbon', name: 'Carbon price', base: 0, area: 'environment',
    who: 'Large emitters, per tonne of carbon dioxide equivalent. Not in force at the start.',
    info: 'Only raises money if a carbon price is legislated.',
    el: { volume: -3 },
    shares: [0.05, 0.06, 0.07, 0.08, 0.09, 0.1, 0.11, 0.12, 0.13, 0.15, 0.03, 0.01],
  },
  {
    id: 'gaslevy', name: 'Offshore gas export levy', base: 0, area: 'revenueRaising',
    who: 'Exporters of offshore oil and LNG.',
    info: 'Only raised if a levy on oil and gas exports is legislated.',
    el: {},
  },
  {
    id: 'windfall', name: 'Windfall profits tax', base: 0, area: 'revenueRaising',
    who: 'Energy companies earning profits well above normal.',
    info: 'Only raised if a windfall profits tax is legislated.',
    el: {},
  },
  {
    id: 'wealth', name: 'Wealth tax', base: 0, area: 'revenueRaising',
    who: 'Households with net wealth over $10 million.',
    info: 'Only raised if an annual wealth tax is legislated.',
    el: {},
  },
  {
    id: 'estate', name: 'Inheritance tax', base: 0, area: 'revenueRaising',
    who: 'Estates worth more than $5 million.',
    info: 'Only raised if an inheritance tax is legislated.',
    el: {},
  },
  {
    id: 'land', name: 'Land value tax', base: 0, area: 'revenueRaising',
    who: 'Owners of land other than the family home.',
    info: 'Only raised if a national land value tax is legislated.',
    el: {},
  },
  {
    id: 'ftt', name: 'Financial transactions tax', base: 0, area: 'revenueRaising',
    who: 'Trades in shares, bonds and derivatives.',
    info: 'Only raised if a financial transactions tax is legislated.',
    el: {},
  },
  {
    id: 'digital', name: 'Digital services tax', base: 0, area: 'revenueRaising',
    who: 'Large digital platforms selling advertising and services here.',
    info: 'Only raised if a digital services tax is legislated.',
    el: {},
  },
  {
    id: 'sugar', name: 'Sugary drinks levy', base: 0, area: 'revenueRaising',
    who: 'Makers of sugar-sweetened drinks (passed on in prices).',
    info: 'Only raised if a sugary drinks levy is legislated.',
    el: {},
  },
  {
    id: 'assetSales', name: 'Asset sale proceeds', base: 0, area: 'revenueRaising',
    who: 'Buyers of government-owned assets.',
    info: 'One-off proceeds from selling public assets.',
    el: {},
  },
];
export const NON_TAX_REVENUE = 45;

export const CONCESSIONS: { id: string; name: string; cost: number; setting?: string; info: string; shares: number[] }[] = [
  { id: 'lito', name: 'Low income tax offset', cost: 5.5, setting: 'it.lito', info: 'Reduces tax for people earning under about $66,700. Worth up to $700.', shares: [0, 0.12, 0.22, 0.24, 0.2, 0.14, 0.08, 0, 0, 0, 0, 0] },
  { id: 'wrd', name: 'Work-related deductions', cost: 9, info: 'Deductions for work expenses such as tools, uniforms, travel and working from home.', shares: [0, 0.01, 0.03, 0.06, 0.09, 0.11, 0.13, 0.15, 0.17, 0.2, 0.04, 0.01] },
  { id: 'ng', name: 'Negative gearing', cost: 4.5, setting: 'ng', info: 'Investors can deduct rental losses from their other income.', shares: [0, 0, 0.01, 0.02, 0.04, 0.06, 0.09, 0.12, 0.17, 0.33, 0.12, 0.04] },
  { id: 'frank', name: 'Franking credit refunds', cost: 5, setting: 'frank', info: 'Shareholders with little taxable income get the company tax already paid refunded in cash.', shares: [0.15, 0.2, 0.17, 0.12, 0.09, 0.07, 0.06, 0.05, 0.04, 0.04, 0.01, 0] },
  { id: 'super', name: 'Superannuation concessions', cost: 50, setting: 'sup.tax', info: 'Super contributions and earnings are taxed at 15% instead of marginal rates.', shares: [0.01, 0.02, 0.03, 0.04, 0.05, 0.07, 0.09, 0.11, 0.14, 0.3, 0.1, 0.04] },
  { id: 'cgtd', name: 'Capital gains discount', cost: 19, setting: 'cgt', info: 'Only half of a capital gain is taxed when the asset is held for more than 12 months.', shares: [0, 0.01, 0.01, 0.01, 0.02, 0.03, 0.04, 0.05, 0.08, 0.25, 0.25, 0.25] },
  { id: 'home', name: 'Main residence exemption', cost: 47, info: 'No capital gains tax when you sell your own home.', shares: [0.02, 0.03, 0.04, 0.05, 0.07, 0.08, 0.1, 0.12, 0.14, 0.24, 0.08, 0.03] },
];

// ---------------------------------------------------------------- spending
export const PORTFOLIOS: { id: string; name: string; base: number; info: string }[] = [
  { id: 'social', name: 'Social security and welfare', base: 238, info: 'Pensions, JobSeeker, family payments, Rent Assistance and the Child Care Subsidy.' },
  { id: 'health', name: 'Health and aged care', base: 112, info: 'Medicare, the PBS, public hospital funding to the states and aged care.' },
  { id: 'states', name: 'GST payments to the states', base: 95, info: 'Every dollar of GST is passed on to the states and territories.' },
  { id: 'other', name: 'General government and other', base: 92, info: 'Running the public service, foreign aid, industry, agriculture and other programs.' },
  { id: 'defence', name: 'Defence', base: 53, info: 'The Australian Defence Force, AUKUS and military equipment.' },
  { id: 'ndis', name: 'NDIS', base: 52, info: 'The National Disability Insurance Scheme.' },
  { id: 'education', name: 'Education', base: 50, info: 'Schools funding to the states, universities, TAFE and student support.' },
  { id: 'interest', name: 'Interest on debt', base: 27, info: 'Interest paid on Commonwealth Government Securities.' },
  { id: 'infrastructure', name: 'Transport and infrastructure', base: 20, info: 'Road, rail and other infrastructure grants and investments.' },
  { id: 'environment', name: 'Environment and energy', base: 9, info: 'Climate, energy, water and environment programs.' },
  { id: 'justice', name: 'Public order and safety', base: 8, info: 'The AFP, courts, border enforcement and family violence programs.' },
  { id: 'housing', name: 'Housing and community', base: 7, info: 'Housing Australia, homelessness funding and first home buyer support.' },
];

// ---------------------------------------------------------------- CPI
export const CPI_CATS: { id: string; name: string; w: number; bias: number; info: string }[] = [
  { id: 'groceries', name: 'Groceries', w: 11, bias: 0.3, info: 'Food and non-alcoholic drinks from supermarkets.' },
  { id: 'eatingOut', name: 'Eating out and takeaway', w: 6, bias: 0.8, info: 'Restaurants, cafes and takeaway.' },
  { id: 'rents', name: 'Rents', w: 7, bias: 2.2, info: 'Rents paid by tenants, after Rent Assistance.' },
  { id: 'dwellings', name: 'New dwellings', w: 9, bias: 0.5, info: 'The cost of building a new home, net of grants.' },
  { id: 'electricity', name: 'Electricity', w: 2.5, bias: 1.5, info: 'Household power bills, after rebates.' },
  { id: 'gas', name: 'Gas', w: 0.8, bias: 1.5, info: 'Household gas bills.' },
  { id: 'petrol', name: 'Petrol', w: 3.5, bias: -0.5, info: 'Automotive fuel, including excise.' },
  { id: 'cars', name: 'Cars', w: 4, bias: -1, info: 'New and used motor vehicles.' },
  { id: 'insurance', name: 'Insurance', w: 3, bias: 4, info: 'Home, car and other insurance premiums.' },
  { id: 'health', name: 'Health', w: 6.5, bias: 1.2, info: 'Doctors, medicines, dental and private health insurance.' },
  { id: 'uni', name: 'University fees', w: 1.5, bias: 0.8, info: 'Tertiary education fees.' },
  { id: 'school', name: 'Private school fees', w: 1.5, bias: 2, info: 'Secondary and primary school fees.' },
  { id: 'childcare', name: 'Childcare', w: 1.2, bias: 1, info: 'Childcare fees after the Child Care Subsidy.' },
  { id: 'telecom', name: 'Telecommunications', w: 2, bias: -2.5, info: 'Phone and internet plans.' },
  { id: 'recreation', name: 'Recreation and culture', w: 12, bias: -0.3, info: 'Travel, sport, entertainment and hobbies.' },
  { id: 'clothing', name: 'Clothing and footwear', w: 3, bias: -2.2, info: 'Clothes and shoes.' },
  { id: 'other', name: 'Everything else', w: 25, bias: -0.4, info: 'Furniture, household goods, tobacco, alcohol and other items.' },
];

// ---------------------------------------------------------------- business environment
export const BIZ_FACTORS: { id: string; name: string; max: number; info: string }[] = [
  { id: 'companyTax', name: 'Company tax', max: 12, info: 'Lower company tax rates leave more profit to reinvest.' },
  { id: 'incomeTax', name: 'Income tax', max: 6, info: 'High personal tax rates make it harder to attract skilled staff.' },
  { id: 'gst', name: 'GST', max: 4, info: 'Higher GST cuts consumer demand.' },
  { id: 'payroll', name: 'Payroll tax (state)', max: 4, info: 'A state tax, fixed in the Federal view.' },
  { id: 'cgt', name: 'Capital gains tax', max: 4, info: 'Lower tax on gains encourages investment in new businesses.' },
  { id: 'tariffs', name: 'Tariffs', max: 4, info: 'Tariffs raise the cost of imported inputs.' },
  { id: 'writeoff', name: 'Deductions and instant asset write-off', max: 5, info: 'Immediate deductions for equipment make investment cheaper.' },
  { id: 'red', name: 'Regulation and red tape', max: 8, info: 'The compliance burden on business.' },
  { id: 'ir', name: 'Industrial relations laws', max: 8, info: 'Flexibility in hiring, rostering and bargaining.' },
  { id: 'minwage', name: 'Minimum wage', max: 6, info: 'A higher minimum wage raises labour costs for small business.' },
  { id: 'demand', name: 'Consumer spending', max: 8, info: 'Strong household spending means more customers.' },
  { id: 'skills', name: 'Skilled labour', max: 8, info: 'Access to skilled workers, through training and skilled migration.' },
  { id: 'rates', name: 'Cash rate', max: 7, info: 'Lower interest rates make borrowing to invest cheaper.' },
  { id: 'inflation', name: 'Inflation', max: 6, info: 'Stable prices make it easier to plan and price.' },
  { id: 'energy', name: 'Energy prices', max: 6, info: 'Cheaper, reliable energy cuts operating costs.' },
];

// ---------------------------------------------------------------- portfolios for laws
export const LAW_PORTFOLIOS = ['Tax', 'Social Services', 'Health', 'Education', 'Housing', 'Employment and Workplace', 'Economy and Industry', 'Justice and Policing', 'Environment and Energy', 'Infrastructure', 'Agriculture and Regions', 'Communications and Arts', 'Defence', 'Immigration', 'Indigenous Affairs', 'Democracy and Integrity'] as const;
export type LawPortfolio = (typeof LAW_PORTFOLIOS)[number];

export const AREA_PORTFOLIO: Record<string, LawPortfolio> = {
  incomeTax: 'Tax', companyTax: 'Tax', gst: 'Tax', levies: 'Tax', investment: 'Tax', excise: 'Tax',
  health: 'Health', education: 'Education', welfare: 'Social Services', childcare: 'Social Services',
  infrastructure: 'Infrastructure', environment: 'Environment and Energy', housing: 'Housing', industrial: 'Employment and Workplace',
  defence: 'Defence', immigration: 'Immigration', justice: 'Justice and Policing', integrity: 'Democracy and Integrity',
};

export interface StartingLaw {
  id: string;
  name: string;
  portfolio: LawPortfolio;
  year: number;
  by: string;
  what: string;
  /** settings this law sets */
  settings?: string[];
  /** annual cost, $bn (+ = revenue) */
  cost: number;
  /** statistics it drives */
  effects: string[];
  /** base public support (%) and lean (econ −1 left .. +1 right, social −1 progressive .. +1 conservative) */
  support: number;
  lean: { econ: number; social: number };
  status?: 'notInForce' | 'before';
  /** the setting value that repeals it */
  repealedWhen?: { key: string; value: number };
  /** the setting value that brings a not-in-force law into force */
  inForceWhen?: { key: string; value: number };
  area?: string;
}

export const STARTING_LAWS: StartingLaw[] = [
  { id: 'medicare', name: 'Medicare', portfolio: 'Health', year: 1984, by: 'Labor', what: 'Universal public health insurance: free treatment in public hospitals and rebates for GP and specialist visits.', settings: ['ml', 'h.medicare'], cost: -32, effects: ['h.coverage', 'h.bulk', 'h.gpDelay'], support: 86, lean: { econ: -0.4, social: -0.1 }, area: 'health' },
  { id: 'pbs', name: 'Pharmaceutical Benefits Scheme', portfolio: 'Health', year: 1948, by: 'Labor', what: 'Subsidises prescription medicines so patients pay a capped co-payment.', settings: ['h.pbs'], cost: -18, effects: ['h.pbsCost', 'h.pbsListed', 'h.life'], support: 88, lean: { econ: -0.3, social: 0 }, area: 'health' },
  { id: 'ndis', name: 'National Disability Insurance Scheme', portfolio: 'Social Services', year: 2013, by: 'Labor', what: 'Individualised funding for Australians with a permanent and significant disability.', cost: -52, effects: ['h.ndisPart', 'h.ndisCost'], support: 78, lean: { econ: -0.4, social: -0.2 } },
  { id: 'jobseeker', name: 'JobSeeker Payment', portfolio: 'Social Services', year: 2020, by: 'Coalition', what: 'Income support for people aged 22 to the pension age who are looking for work (formerly Newstart).', settings: ['w.js'], cost: -15, effects: ['pov.rate', 'pov.effect'], support: 62, lean: { econ: -0.3, social: 0 }, area: 'welfare' },
  { id: 'agepension', name: 'Age Pension', portfolio: 'Social Services', year: 1909, by: 'Commonwealth', what: 'A means-tested pension for Australians over the pension age.', settings: ['w.pen', 'w.penAge'], cost: -62, effects: ['pov.retiree', 'pov.rate'], support: 90, lean: { econ: -0.3, social: 0.1 }, area: 'welfare' },
  { id: 'dsp', name: 'Disability Support Pension', portfolio: 'Social Services', year: 1991, by: 'Labor', what: 'Income support for people with a permanent condition that stops them working 15 hours or more a week.', settings: ['w.dsp'], cost: -21, effects: ['pov.rate'], support: 80, lean: { econ: -0.3, social: 0 }, area: 'welfare' },
  { id: 'ftb', name: 'Family Tax Benefit', portfolio: 'Social Services', year: 2000, by: 'Coalition', what: 'Payments to help low and middle income families with the cost of raising children.', settings: ['w.ftb'], cost: -19, effects: ['pov.child', 'pov.rate'], support: 74, lean: { econ: -0.2, social: 0.1 }, area: 'welfare' },
  { id: 'cra', name: 'Commonwealth Rent Assistance', portfolio: 'Housing', year: 1958, by: 'Coalition', what: 'A supplement for renters on income support or Family Tax Benefit.', settings: ['w.cra'], cost: -6, effects: ['rent.afford', 'pov.rate'], support: 72, lean: { econ: -0.2, social: 0 }, area: 'welfare' },
  { id: 'ccs', name: 'Child Care Subsidy', portfolio: 'Social Services', year: 2018, by: 'Coalition', what: 'Subsidises childcare fees by up to 90%, depending on family income.', settings: ['cc.subsidy'], cost: -14, effects: ['jobs.partic', 'cpi.p.childcare'], support: 76, lean: { econ: -0.2, social: -0.1 }, area: 'childcare' },
  { id: 'help', name: 'HECS-HELP', portfolio: 'Education', year: 1989, by: 'Labor', what: 'Income-contingent loans for university fees, repaid through the tax system once you earn enough.', settings: ['ed.uni'], cost: -3, effects: ['ed.hecs', 'ed.uni'], support: 64, lean: { econ: -0.1, social: 0 }, area: 'education' },
  { id: 'schools', name: 'Needs-based school funding', portfolio: 'Education', year: 2013, by: 'Labor', what: 'Commonwealth school funding based on the Schooling Resource Standard, loaded for disadvantage.', settings: ['ed.schools'], cost: -30, effects: ['ed.score', 'ed.y12'], support: 75, lean: { econ: -0.3, social: -0.1 }, area: 'education' },
  { id: 'sg', name: 'Superannuation Guarantee', portfolio: 'Employment and Workplace', year: 1992, by: 'Labor', what: 'Employers must pay a share of wages (12% from July 2025) into workers’ super.', settings: ['sg', 'sup.tax'], cost: -2, effects: ['wealth.super', 'tax.rev.super'], support: 80, lean: { econ: -0.2, social: 0 }, area: 'investment' },
  { id: 'ppl', name: 'Paid Parental Leave', portfolio: 'Employment and Workplace', year: 2010, by: 'Labor', what: 'Government-funded parental leave at the minimum wage, now 24 weeks and rising to 26.', settings: ['ppl'], cost: -3.5, effects: ['jobs.partic'], support: 77, lean: { econ: -0.2, social: -0.2 } },
  { id: 'fairwork', name: 'Fair Work Act', portfolio: 'Employment and Workplace', year: 2009, by: 'Labor', what: 'The national workplace system: awards, the minimum wage, enterprise bargaining and unfair dismissal protections.', settings: ['iw.minwage', 'iw.union', 'iw.gig'], cost: 0, effects: ['jobs.minwage', 'wages', 'biz.f.ir'], support: 66, lean: { econ: -0.3, social: 0 }, area: 'industrial' },
  { id: 'safeguard', name: 'Safeguard Mechanism', portfolio: 'Environment and Energy', year: 2016, by: 'Coalition', what: 'Baselines for Australia’s largest emitters that decline each year, strengthened in 2023.', settings: ['env.target'], cost: 0, effects: ['env.emissions'], support: 63, lean: { econ: -0.1, social: -0.3 }, area: 'environment' },
  { id: 'climate', name: 'Climate Change Act', portfolio: 'Environment and Energy', year: 2022, by: 'Labor', what: 'Legislates net zero by 2050 and a 43% emissions reduction target for 2030.', settings: ['env.target'], cost: 0, effects: ['env.emissions', 'env.renew'], support: 64, lean: { econ: -0.2, social: -0.4 }, area: 'environment' },
  { id: 'nacc', name: 'National Anti-Corruption Commission', portfolio: 'Democracy and Integrity', year: 2022, by: 'Labor', what: 'An independent commission to investigate serious or systemic corruption in the Commonwealth public sector.', cost: -0.07, effects: ['dem.corrupt', 'dem.trustParl', 'dem.score'], support: 82, lean: { econ: 0, social: -0.2 } },
  { id: 'voting', name: 'Compulsory voting', portfolio: 'Democracy and Integrity', year: 1924, by: 'Commonwealth', what: 'Every enrolled Australian over 18 must vote in federal elections.', settings: ['d.votingAge'], cost: 0, effects: ['el.turnout', 'dem.score'], support: 72, lean: { econ: 0, social: 0 } },
  { id: 'aec', name: 'Commonwealth Electoral Act', portfolio: 'Democracy and Integrity', year: 1918, by: 'Commonwealth', what: 'Establishes the independent Australian Electoral Commission, preferential voting and donation disclosure.', settings: ['d.donations', 'd.voterId', 'd.prisoners'], cost: -0.4, effects: ['dem.score', 'el.informal'], support: 70, lean: { econ: 0, social: 0 }, area: 'integrity' },
  { id: 'gstact', name: 'A New Tax System (Goods and Services Tax) Act', portfolio: 'Tax', year: 1999, by: 'Coalition', what: 'A 10% tax on most goods and services, with fresh food, health and education exempt. Revenue goes to the states.', settings: ['gst', 'gst.base'], cost: 95, effects: ['tax.rev.gst', 'inflation'], support: 48, lean: { econ: 0.3, social: 0 }, area: 'gst' },
  { id: 'itaa', name: 'Income Tax Assessment Act', portfolio: 'Tax', year: 1997, by: 'Coalition', what: 'Personal income tax rates and thresholds, including the Stage 3 tax cuts as revised in 2024.', settings: ['it.free', 'it.r1', 'it.r2', 'it.r3', 'it.r4', 'it.t3', 'it.t4', 'it.lito'], cost: 322, effects: ['tax.rev.income', 'inc.post.d5'], support: 52, lean: { econ: 0, social: 0 }, area: 'incomeTax' },
  { id: 'company', name: 'Company tax rates', portfolio: 'Tax', year: 2017, by: 'Coalition', what: 'A 30% company tax rate, with 25% for base rate entities with turnover under $50 million.', settings: ['co.large', 'co.small'], cost: 145, effects: ['tax.rev.company', 'biz.score'], support: 50, lean: { econ: 0.3, social: 0 }, area: 'companyTax' },
  { id: 'ngear', name: 'Negative gearing', portfolio: 'Housing', year: 1987, by: 'Labor', what: 'Property investors can deduct rental losses against other income. Restored in 1987 after a brief quarantine.', settings: ['ng'], cost: -4.5, effects: ['home.own', 'housePrice'], support: 46, lean: { econ: 0.4, social: 0.1 }, repealedWhen: { key: 'ng', value: 2 }, area: 'housing' },
  { id: 'cgtdisc', name: 'Capital gains discount', portfolio: 'Tax', year: 1999, by: 'Coalition', what: 'Halves the taxable capital gain on assets held for more than 12 months.', settings: ['cgt'], cost: -19, effects: ['tax.rev.cgt', 'wealth.top10'], support: 44, lean: { econ: 0.4, social: 0 }, area: 'investment' },
  { id: 'franking', name: 'Franking credit refunds', portfolio: 'Tax', year: 2000, by: 'Coalition', what: 'Refunds unused franking credits in cash to shareholders with little taxable income.', settings: ['frank'], cost: -5, effects: ['pov.retiree'], support: 50, lean: { econ: 0.3, social: 0.1 }, repealedWhen: { key: 'frank', value: 1 }, area: 'investment' },
  { id: 'afp', name: 'Australian Federal Police Act', portfolio: 'Justice and Policing', year: 1979, by: 'Coalition', what: 'Establishes the AFP to police Commonwealth crime, organised crime and terrorism.', settings: ['j.afp'], cost: -1.9, effects: ['cr.organised', 'cr.drug'], support: 80, lean: { econ: 0, social: 0.3 }, area: 'justice' },
  { id: 'nap', name: 'National Plan to End Violence against Women and Children', portfolio: 'Justice and Policing', year: 2022, by: 'Labor', what: 'A ten-year plan funding prevention, frontline services and leaving-violence payments.', settings: ['j.fdv'], cost: -0.8, effects: ['cr.fdv'], support: 85, lean: { econ: -0.1, social: -0.2 }, area: 'justice' },
  { id: 'migration', name: 'Migration Act', portfolio: 'Immigration', year: 1958, by: 'Coalition', what: 'Governs visas, the permanent migration program and the humanitarian intake.', settings: ['mig.perm', 'mig.stud', 'mig.hum'], cost: 0, effects: ['mig.nom', 'pop.growth'], support: 55, lean: { econ: 0, social: 0.1 }, area: 'immigration' },
  { id: 'opb', name: 'Operation Sovereign Borders', portfolio: 'Immigration', year: 2013, by: 'Coalition', what: 'Boat turnbacks and regional processing of unauthorised maritime arrivals.', cost: -1.3, effects: ['mig.boats', 'mig.offshore'], support: 58, lean: { econ: 0.1, social: 0.6 } },
  { id: 'aukus', name: 'AUKUS', portfolio: 'Defence', year: 2021, by: 'Coalition', what: 'A partnership with the US and UK to acquire nuclear-powered submarines and share advanced technology.', settings: ['def'], cost: -6, effects: ['def.aukus', 'def.pct'], support: 57, lean: { econ: 0.1, social: 0.4 }, area: 'defence' },
  { id: 'nbn', name: 'National Broadband Network', portfolio: 'Infrastructure', year: 2009, by: 'Labor', what: 'A government-owned wholesale broadband network covering every Australian premises.', settings: ['inf.nbn'], cost: -1, effects: ['inf.nbnSpeed', 'inf.nbnCov'], support: 70, lean: { econ: -0.3, social: 0 }, area: 'infrastructure' },
  { id: 'iaust', name: 'Infrastructure Investment Program', portfolio: 'Infrastructure', year: 2014, by: 'Coalition', what: 'Commonwealth funding to the states for road and rail projects.', settings: ['inf.roads', 'inf.rail'], cost: -20, effects: ['inf.score', 'inf.congestion'], support: 74, lean: { econ: 0, social: 0 }, area: 'infrastructure' },
  { id: 'haff', name: 'Housing Australia Future Fund', portfolio: 'Housing', year: 2023, by: 'Labor', what: 'A $10 billion fund whose returns pay for social and affordable housing.', settings: ['hs.homes'], cost: -0.5, effects: ['housing.supply', 'homeless.total'], support: 67, lean: { econ: -0.3, social: 0 }, area: 'housing' },
  { id: 'ctg', name: 'National Agreement on Closing the Gap', portfolio: 'Indigenous Affairs', year: 2020, by: 'Coalition', what: 'Seventeen targets agreed by all governments and Aboriginal and Torres Strait Islander community-controlled organisations.', cost: -1.5, effects: ['ctg.life', 'ctg.y12', 'ctg.employ'], support: 73, lean: { econ: -0.2, social: -0.3 } },
  { id: 'nativetitle', name: 'Native Title Act', portfolio: 'Indigenous Affairs', year: 1993, by: 'Labor', what: 'Recognises the rights and interests of Aboriginal and Torres Strait Islander peoples in land and waters.', cost: -0.2, effects: ['cohesion'], support: 66, lean: { econ: -0.1, social: -0.3 } },
  // not in force or before parliament at the start
  { id: 'truth', name: 'Truth in political advertising', portfolio: 'Democracy and Integrity', year: 0, by: '', what: 'Would make it an offence to publish materially false electoral advertising, enforced by the AEC.', settings: ['d.truth'], cost: -0.02, effects: ['dem.score', 'dem.trustPol'], support: 84, lean: { econ: 0, social: -0.2 }, status: 'notInForce', inForceWhen: { key: 'd.truth', value: 1 }, area: 'integrity' },
  { id: 'voterid', name: 'Voter identification', portfolio: 'Democracy and Integrity', year: 0, by: '', what: 'Would require voters to show identification at polling places.', settings: ['d.voterId'], cost: -0.15, effects: ['dem.score', 'el.turnout'], support: 61, lean: { econ: 0, social: 0.5 }, status: 'notInForce', inForceWhen: { key: 'd.voterId', value: 1 }, area: 'integrity' },
  { id: 'div296', name: 'Better Targeted Superannuation Concessions', portfolio: 'Tax', year: 0, by: 'Labor', what: 'Would add a further tax on earnings on super balances above $3 million.', settings: ['div296'], cost: 2.3, effects: ['tax.rev.super'], support: 55, lean: { econ: -0.4, social: 0 }, status: 'before', inForceWhen: { key: 'div296', value: 1 }, area: 'investment' },
  { id: 'carbonprice', name: 'Carbon pricing', portfolio: 'Environment and Energy', year: 0, by: '', what: 'An economy-wide price on emissions. Repealed in 2014.', settings: ['env.carbon'], cost: 0, effects: ['env.emissions', 'inflation'], support: 45, lean: { econ: -0.5, social: -0.4 }, status: 'notInForce', inForceWhen: { key: 'env.carbon', value: 1 }, area: 'environment' },
];

// ---------------------------------------------------------------- democracy
export const DEMOCRACY: { id: string; name: string; state: (P: Record<string, number>) => string; points: (P: Record<string, number>) => number; max: number; info: string }[] = [
  { id: 'compulsory', name: 'Compulsory enrolment and voting', state: () => 'In force', points: () => 10, max: 10, info: 'Near-universal turnout means governments answer to all voters, not just motivated ones.' },
  { id: 'preferential', name: 'Preferential voting (House)', state: () => 'Full preferential, in force', points: () => 8, max: 8, info: 'Voters can back a minor party without wasting their vote.' },
  { id: 'senate', name: 'Senate voting', state: () => 'Proportional, optional preferential above the line', points: () => 8, max: 8, info: 'Seats in proportion to votes in each state.' },
  { id: 'aec', name: 'Independent electoral commission (AEC)', state: () => 'In force', points: () => 10, max: 10, info: 'Elections run by an independent statutory body.' },
  { id: 'redistrib', name: 'Independent redistributions of electorates', state: () => 'In force', points: () => 8, max: 8, info: 'Boundaries drawn by independent commissioners, not politicians.' },
  { id: 'equal', name: 'Equal enrolment across House electorates', state: () => 'In force, within set tolerances', points: () => 6, max: 6, info: 'Each vote carries about the same weight.' },
  { id: 'senateEqual', name: 'Equal Senate seats per state', state: () => 'In force (12 per state, 2 per territory)', points: () => 3, max: 4, info: 'Protects smaller states, but a Tasmanian vote outweighs a NSW vote.' },
  { id: 'early', name: 'Early and postal voting', state: () => 'Available', points: () => 5, max: 5, info: 'Makes voting easy for people who can’t attend on the day.' },
  { id: 'voterId', name: 'Voter ID at polling places', state: (P) => (P['d.voterId'] ? 'Required' : 'Not required'), points: (P) => (P['d.voterId'] ? 2 : 4), max: 4, info: 'ID requirements reduce impersonation risk but turn some eligible voters away.' },
  { id: 'age', name: 'Voting age', state: (P) => String(P['d.votingAge'] ?? 18), points: (P) => ((P['d.votingAge'] ?? 18) <= 16 ? 5 : 4), max: 5, info: 'A lower voting age widens the franchise.' },
  { id: 'prisoners', name: 'Prisoner voting', state: (P) => ['Not allowed', 'Allowed for sentences under 3 years', 'All prisoners'][P['d.prisoners'] ?? 1], points: (P) => [1, 3, 4][P['d.prisoners'] ?? 1], max: 4, info: 'Whether people in prison keep the vote.' },
  { id: 'term', name: 'Parliamentary term', state: () => 'Up to 3 years, no fixed date', points: () => 3, max: 5, info: 'Short terms keep governments accountable, but the PM chooses the date.' },
  { id: 'donations', name: 'Political donation disclosure', state: (P) => ['Real time, above $1,000', 'Required above $5,000', 'Required above a threshold (about $17,000)'][P['d.donations'] ?? 2], points: (P) => [7, 5, 3][P['d.donations'] ?? 2], max: 7, info: 'Disclosure shows voters who is funding their politicians.' },
  { id: 'truth', name: 'Truth in political advertising', state: (P) => (P['d.truth'] ? 'In force' : 'Not federally in force'), points: (P) => (P['d.truth'] ? 5 : 1), max: 5, info: 'Penalties for materially false electoral advertising.' },
  { id: 'nacc', name: 'National Anti-Corruption Commission', state: () => 'In force', points: () => 6, max: 6, info: 'An independent body that can investigate ministers and officials.' },
  { id: 'court', name: 'High Court appointments', state: () => 'Appointed by the government', points: () => 2, max: 4, info: 'Judges are appointed by the executive without a formal independent process.' },
];

// ---------------------------------------------------------------- departments
export const DEPARTMENTS: { id: string; name: string; role: string; areas: string[]; cats: string[]; base: number }[] = [
  { id: 'treasury', name: 'Treasury', role: 'Treasury', areas: ['incomeTax', 'companyTax', 'gst', 'levies', 'investment', 'excise'], cats: ['Tax'], base: 72 },
  { id: 'finance', name: 'Finance', role: 'Finance', areas: [], cats: [], base: 70 },
  { id: 'pmc', name: 'Prime Minister and Cabinet', role: 'Prime Minister', areas: ['integrity'], cats: ['Indigenous Affairs'], base: 68 },
  { id: 'health', name: 'Health, Disability and Ageing', role: 'Health', areas: ['health', 'levies'], cats: ['Health'], base: 64 },
  { id: 'education', name: 'Education', role: 'Education', areas: ['education'], cats: ['Education'], base: 63 },
  { id: 'dss', name: 'Social Services', role: 'Social Services', areas: ['welfare', 'childcare'], cats: ['Social Services'], base: 60 },
  { id: 'dewr', name: 'Employment and Workplace Relations', role: 'Employment', areas: ['industrial'], cats: ['Employment and Workplace'], base: 62 },
  { id: 'homeAffairs', name: 'Home Affairs', role: 'Home Affairs', areas: ['immigration', 'justice'], cats: ['Immigration'], base: 57 },
  { id: 'ag', name: 'Attorney-General’s', role: 'Attorney-General', areas: ['justice', 'integrity'], cats: ['Justice and Policing', 'Democracy and Integrity'], base: 64 },
  { id: 'defence', name: 'Defence', role: 'Defence', areas: ['defence'], cats: ['Defence'], base: 58 },
  { id: 'dfat', name: 'Foreign Affairs and Trade', role: 'Foreign Affairs', areas: [], cats: [], base: 70 },
  { id: 'infrastructure', name: 'Infrastructure, Transport and Regional Development', role: 'Infrastructure', areas: ['infrastructure'], cats: ['Infrastructure', 'Communications and Arts'], base: 61 },
  { id: 'dcceew', name: 'Climate Change, Energy, the Environment and Water', role: 'Climate Change', areas: ['environment'], cats: ['Environment and Energy'], base: 60 },
  { id: 'industry', name: 'Industry, Science and Resources', role: 'Industry', areas: ['companyTax'], cats: ['Economy and Industry'], base: 64 },
  { id: 'agriculture', name: 'Agriculture, Fisheries and Forestry', role: 'Agriculture', areas: [], cats: ['Agriculture and Regions'], base: 63 },
  { id: 'housing', name: 'Housing (Treasury portfolio)', role: 'Housing', areas: ['housing'], cats: ['Housing'], base: 55 },
];

// ---------------------------------------------------------------- history before the game
/** Approximate calendar-year history, 2016 to 2024, for headline series. */
export const HIST_YEARS = [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024];
export const HIST: Record<string, number[]> = {
  growth: [2.7, 2.4, 2.8, 1.9, -2.1, 5.2, 3.9, 2.0, 1.1],
  inflation: [1.5, 1.9, 1.8, 1.8, 0.9, 3.5, 7.8, 4.1, 2.4],
  'cpi.trimmed': [1.6, 1.9, 1.8, 1.6, 1.2, 2.6, 6.9, 4.2, 3.2],
  unemployment: [5.7, 5.5, 5.0, 5.1, 6.6, 4.2, 3.5, 3.9, 4.0],
  cashRate: [1.5, 1.5, 1.5, 0.75, 0.1, 0.1, 3.1, 4.35, 4.35],
  bond10: [2.75, 2.6, 2.3, 1.4, 1.0, 1.7, 4.0, 4.0, 4.4],
  wages: [1.9, 2.1, 2.3, 2.2, 1.4, 2.3, 3.3, 4.2, 3.2],
  'bud.balancePct': [-2.2, -1.9, -0.6, 0.0, -4.3, -6.5, -1.4, 0.9, 0.6],
  'debt.gross': [26, 28, 29, 29, 39, 40, 39, 35, 34],
  'debt.net': [17.5, 18.6, 18.8, 19.2, 25.0, 27.8, 22.4, 20.5, 20.8],
  pop: [24.19, 24.6, 24.98, 25.36, 25.65, 25.69, 26.0, 26.64, 27.2],
  'mig.nom': [207, 263, 237, 241, 194, -85, 202, 536, 446],
  'env.emissions': [527, 531, 528, 518, 491, 467, 448, 440, 440],
  'env.renew': [16, 17, 19, 23, 27, 30, 33, 36, 38],
  'h.bulk': [83, 84, 84, 85, 86, 85, 80, 76, 76],
  'tax.total': [380, 400, 430, 460, 445, 470, 555, 610, 640],
  'jobs.minwage': [17.7, 18.29, 18.93, 19.49, 19.84, 20.33, 21.38, 23.23, 24.1],
  'home.own': [67, 67, 66.5, 66.5, 66.5, 66, 66, 66, 66],
  'jobs.partic': [64.9, 65.5, 65.7, 66.0, 64.7, 66.1, 66.6, 66.9, 67.1],
  'dem.sat': [60, 61, 59, 59, 72, 70, 70, 68, 66],
};
