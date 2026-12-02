// Labels, units and plain-English explanations for every statistic.
export type Unit =
  | 'pct' | 'bn' | 'tn' | 'aud' | 'audk' | 'm' | 'k' | 'num' | 'score' | 'rate' | 'days' | 'yrs' | 'mbps' | 'ckwh' | 'mt' | 'stars' | 'ten'
  | 'cpl' | 'usc' | 'usdt' | 'mmbtu' | 'pm' | 'wk' | 'hr' | 'idx' | 'rating' | 'per1000';
export interface Meta {
  label: string;
  unit: Unit;
  /** which direction is good: colours changes and drivers */
  better?: 'up' | 'down';
  info: string;
}

const M: Record<string, Meta> = {};
function def(key: string, label: string, unit: Unit, better: Meta['better'] | '', info: string) {
  M[key] = { label, unit, better: better || undefined, info };
}

// overview
def('approval', 'Government approval', 'pct', 'up', 'How the public rates the government’s record across every area, from the statistics in this report. Each category adds to or takes away from it. A better yearly report lifts the government’s vote a little.');
// population
def('pop', 'Population', 'm', '', 'Estimated resident population of Australia.');
def('pop.growth', 'Population growth', 'pct', '', 'Natural increase (births minus deaths) plus net overseas migration, as a share of the population. Faster growth lifts GDP but adds to pressure on housing, roads and services.');
def('pop.natural', 'Natural increase', 'k', '', 'Births minus deaths each year.');
def('pop.youth', 'Young people (0–24)', 'pct', '', 'Share of the population aged under 25.');
def('pop.working', 'Working age (25–64)', 'pct', 'up', 'Share of the population aged 25 to 64. A bigger working-age share means more taxpayers for each retiree.');
def('pop.seniors', 'Seniors (65+)', 'pct', '', 'Share of the population aged 65 and over. An ageing population costs more in pensions, health and aged care.');
for (const [id, name] of [['NSW', 'New South Wales'], ['VIC', 'Victoria'], ['QLD', 'Queensland'], ['WA', 'Western Australia'], ['SA', 'South Australia'], ['TAS', 'Tasmania'], ['ACT', 'Australian Capital Territory'], ['NT', 'Northern Territory']]) def('pop.state.' + id, name, 'm', '', `Estimated resident population of ${name}.`);
// economy
def('gdp', 'Nominal GDP', 'bn', 'up', 'The value of everything Australia produces in a year, in today’s dollars.');
def('growth', 'Real GDP growth', 'pct', 'up', 'How much more the economy produced than a year earlier, after taking out inflation. Around 2–3% is a healthy pace for Australia.');
def('gdp.pc', 'GDP per person', 'aud', 'up', 'GDP divided by the population. A better guide to living standards than total GDP, which grows just because the population does.');
def('gdp.cons', 'Household consumption', 'bn', 'up', 'What households spend on goods and services. Over half of GDP.');
def('gdp.inv', 'Investment', 'bn', 'up', 'Business investment in equipment and buildings, plus new housing. It builds the economy’s future capacity.');
def('gdp.gov', 'Government spending', 'bn', '', 'Spending by all levels of government on services and infrastructure (not including welfare payments).');
def('gdp.exp', 'Exports', 'bn', 'up', 'What Australia sells to the world: iron ore, coal, LNG, education, tourism and agriculture.');
def('gdp.imp', 'Imports', 'bn', '', 'What Australia buys from the world. Imports are subtracted when GDP is measured.');
def('inflation', 'CPI inflation', 'pct', 'down', 'How fast consumer prices are rising, measured by the Consumer Price Index. The Reserve Bank targets 2–3%. Higher inflation erodes wages and savings and leads to higher interest rates.');
def('cpi.trimmed', 'Trimmed mean inflation', 'pct', 'down', 'Inflation with the most volatile price changes removed. The Reserve Bank watches it closely because it shows the underlying trend.');
def('cashRate', 'RBA cash rate', 'pct', '', 'The cash rate is set by the Reserve Bank board, not the government. Higher rates cool inflation but slow investment and raise mortgage costs. The Bank raises rates when inflation runs above 3% and cuts when it falls and unemployment rises.');
def('bond10', '10-year bond yield', 'pct', 'down', 'The interest rate the Commonwealth pays to borrow for 10 years. It rises with the cash rate, with debt and with deficits. Higher yields raise mortgage and business loan rates and cut investment.');
def('mortgage', 'Standard variable mortgage rate', 'pct', 'down', 'A typical owner-occupier variable rate: the cash rate plus the banks’ margin.');
def('debt.gross', 'Gross debt', 'pct', 'down', 'Total Commonwealth Government Securities on issue, as a share of GDP.');
def('debt.net', 'Net debt', 'pct', 'down', 'Gross debt minus the government’s financial assets, as a share of GDP. The standard measure of the Commonwealth’s debt burden.');
def('debt.pp', 'Debt per person', 'aud', 'down', 'Gross Commonwealth debt divided by the population.');
def('debt.interest', 'Interest paid on debt', 'bn', 'down', 'What the Commonwealth pays each year in interest. It rises as debt grows and as old bonds are refinanced at higher yields.');
def('debt.grossBn', 'Gross debt', 'bn', 'down', 'Total Commonwealth Government Securities on issue.');
def('debt.netBn', 'Net debt', 'bn', 'down', 'Gross debt minus financial assets.');
def('inc.median', 'Median income', 'aud', 'up', 'The income of the person in the middle: half earn more, half earn less. Individual pre-tax income from all sources.');
def('inc.awe', 'Average weekly earnings', 'wk', 'up', 'Average weekly ordinary-time earnings for full-time adults.');
def('wages', 'Wage growth', 'pct', 'up', 'Growth in the Wage Price Index over the year.');
def('wages.real', 'Real wage growth', 'pct', 'up', 'Wage growth minus inflation. Positive means wages are buying more.');
def('wealth.total', 'Household wealth', 'tn', 'up', 'The total net worth of Australian households: homes, super and other assets, less debts.');
def('wealth.median', 'Median household wealth', 'audk', 'up', 'The net worth of the household in the middle.');
def('wealth.top10', 'Wealth held by the top 10%', 'pct', 'down', 'Share of all household wealth owned by the richest 10% of households.');
def('wealth.top1', 'Wealth held by the top 1%', 'pct', 'down', 'Share of all household wealth owned by the richest 1% of households.');
def('wealth.housing', 'Housing wealth', 'tn', '', 'The value of homes owned by households, net of mortgages.');
def('wealth.super', 'Superannuation', 'tn', '', 'Money held in super funds.');
def('wealth.other', 'Shares, deposits and other assets', 'tn', '', 'Everything else households own, net of other debts.');
def('housePrice', 'Median dwelling price', 'audk', '', 'The middle price of houses and units across Australia.');
def('housePriceGrowth', 'House price growth', 'pct', '', 'Growth in dwelling prices over the year. Good for owners; bad for people trying to buy.');
def('superReturn', 'Super fund returns', 'pct', 'up', 'The average return on super funds this year.');
def('unemployment', 'Unemployment rate', 'pct', 'down', 'The share of the labour force who want work and can’t find it. Below about 4.5% is close to full employment.');
def('jobs.under', 'Underemployment rate', 'pct', 'down', 'Workers who have a job but want, and are available for, more hours.');
def('jobs.partic', 'Participation rate', 'pct', 'up', 'The share of people aged 15 and over who are working or looking for work.');
def('jobs.employed', 'People employed', 'm', 'up', 'Total number of people in work.');
def('jobs.added', 'Jobs added', 'k', 'up', 'Net new jobs over the past year.');
def('jobs.lawDirect', 'Jobs paid for by laws in force', 'k', 'up', 'Public servants, teachers, nurses, care workers, ADF members and crews on public projects that laws and Budgets since the game began pay for directly (negative where they cut them).');
def('jobs.lawIndirect', 'Jobs supported indirectly by laws in force', 'k', 'up', 'Jobs supported as the money from laws and Budgets moves through the economy, net of jobs lost to new taxes and cuts.');
def('jobs.skilled', 'Skilled workers', 'pct', 'up', 'Share of workers with a degree, diploma or trade qualification.');
def('jobs.minwage', 'National minimum wage', 'hr', '', 'Set each year by the Fair Work Commission’s Annual Wage Review, unless Parliament legislates a change.');
def('ue.frictional', 'Frictional', 'pct', 'down', 'People between jobs. Some is normal in a healthy economy.');
def('ue.structural', 'Structural', 'pct', 'down', 'A mismatch between the skills workers have and the jobs available. Training and skilled migration reduce it.');
def('ue.seasonal', 'Seasonal', 'pct', 'down', 'Jobs that come and go with the seasons, such as harvest and tourism.');
def('ue.cyclical', 'Cyclical', 'pct', 'down', 'Unemployment caused by weak demand in a slowdown.');
def('biz.score', 'Business environment', 'score', 'up', 'How attractive Australia is for business, scored out of 100 from taxes, regulation, workplace laws, costs, skills and demand.');
// prices
def('cpi.idx', 'Consumer Price Index', 'idx', '', 'The price level, 2025 = 100.');
// taxes
def('tax.total', 'Total tax revenue', 'bn', '', 'All Commonwealth taxes collected in a year.');
def('tax.gdp', 'Tax to GDP', 'pct', '', 'Tax revenue as a share of the economy. Around 23–25% in recent years.');
// budget
def('bud.balance', 'Budget balance', 'bn', 'up', 'Revenue minus spending. A surplus is positive, a deficit negative.');
def('bud.balancePct', 'Budget balance (% of GDP)', 'pct', 'up', 'The surplus or deficit as a share of the economy.');
def('bud.rev', 'Total revenue', 'bn', '', 'Tax plus non-tax revenue such as dividends and fees.');
def('bud.spend', 'Total spending', 'bn', '', 'All Commonwealth spending, including payments to the states.');
def('states.payments', 'Payments to the states', 'bn', '', 'GST plus grants for hospitals, schools and infrastructure.');
def('bud.rating', 'Credit rating', 'rating', 'up', 'How the ratings agencies judge the Commonwealth’s ability to repay. AAA is the highest; a downgrade raises borrowing costs.');
// poverty
def('pov.rate', 'Poverty rate', 'pct', 'down', 'Share of people living below the poverty line: half of median household income.');
def('pov.retiree', 'Retiree poverty', 'pct', 'down', 'Share of people over the pension age living below the poverty line.');
def('pov.child', 'Child poverty', 'pct', 'down', 'Share of children living in households below the poverty line.');
def('pov.before', 'Poverty before payments', 'pct', 'down', 'What the poverty rate would be on market income alone, before Centrelink and other payments.');
def('pov.effect', 'Poverty effect of payments', 'pct', 'up', 'How many percentage points of poverty government payments remove.');
// housing
def('homeless.total', 'People experiencing homelessness', 'k', 'down', 'Everyone without a safe, secure home: rough sleepers, people in supported accommodation, couch surfers and people in severely crowded dwellings.');
def('homeless.sheltered', 'Sheltered homeless', 'k', 'down', 'In supported accommodation, staying temporarily with others, or in severely crowded dwellings.');
def('homeless.unsheltered', 'Sleeping rough', 'k', 'down', 'Sleeping on the street, in parks, cars or improvised dwellings.');
def('home.own', 'Home ownership', 'pct', 'up', 'Share of households who own their home, outright or with a mortgage.');
def('rent.afford', 'Rent as a share of income', 'pct', 'down', 'The median rent as a share of a median household income. Above 30% is considered rental stress.');
def('rent.median', 'Median weekly rent', 'wk', 'down', 'The middle advertised rent across Australia.');
def('housing.supply', 'New homes completed', 'k', 'up', 'Dwellings completed each year. The national target is 240,000 a year (1.2 million over five years).');
// education
def('ed.y12', 'Year 12 completion', 'pct', 'up', 'Share of 20–24 year olds who have finished Year 12 or an equivalent qualification.');
def('ed.score', 'National assessment score', 'num', 'up', 'A NAPLAN-style average score for literacy and numeracy across Years 3, 5, 7 and 9.');
def('ed.uni', 'Domestic university students', 'k', 'up', 'Australian students enrolled at university.');
def('ed.uniIntl', 'International university students', 'k', '', 'Overseas students enrolled at Australian universities.');
def('ed.tafeEnrol', 'TAFE and VET students', 'k', 'up', 'People enrolled in government-funded vocational education and training.');
def('ed.hecs', 'Outstanding HECS-HELP debt', 'bn', '', 'Total student debt owed to the Commonwealth, repaid through the tax system.');
// health
def('h.coverage', 'Medicare coverage', 'pct', 'up', 'Share of residents covered by Medicare.');
def('h.bulk', 'GP bulk-billing rate', 'pct', 'up', 'Share of GP visits with no out-of-pocket cost.');
def('h.life', 'Life expectancy', 'yrs', 'up', 'Life expectancy at birth.');
def('h.sat', 'Satisfaction with health care', 'pct', 'up', 'Share of people satisfied with the health system.');
def('h.edOnTime', 'Emergency patients seen on time', 'pct', 'up', 'Share of emergency department patients seen within the recommended time.');
def('h.elective', 'Elective surgery wait (median)', 'days', 'down', 'Median days waited for elective surgery in public hospitals.');
def('h.gpDelay', 'Put off a GP visit because of cost', 'pct', 'down', 'Share of people who delayed or skipped seeing a GP because of the cost.');
def('h.private', 'Private hospital cover', 'pct', '', 'Share of the population with private hospital insurance.');
def('h.pbsCost', 'PBS cost', 'bn', '', 'What the Commonwealth spends subsidising medicines.');
def('h.pbsListed', 'Medicines listed on the PBS', 'num', 'up', 'Number of medicines subsidised by the Pharmaceutical Benefits Scheme.');
def('h.mental', 'Mental health treatment access', 'pct', 'up', 'Share of people with a mental health condition who received treatment.');
def('h.aged', 'Aged care quality (star rating)', 'stars', 'up', 'Average star rating of residential aged care homes, out of 5.');
def('h.ndisPart', 'NDIS participants', 'k', '', 'People with an approved NDIS plan.');
def('h.ndisCost', 'NDIS cost', 'bn', '', 'Commonwealth spending on the NDIS.');
def('h.dental', 'Put off the dentist because of cost', 'pct', 'down', 'Share of people who delayed dental care because of the cost.');
def('h.smoking', 'Daily smokers', 'pct', 'down', 'Share of adults who smoke daily.');
// crime
def('cr.rate', 'Total recorded crime', 'rate', 'down', 'All recorded offences per 100,000 people.');
def('cr.violent', 'Violent crime', 'rate', 'down', 'Assaults, sexual offences and robbery per 100,000 people.');
def('cr.property', 'Property crime', 'rate', 'down', 'Burglary, theft and property damage per 100,000 people.');
def('cr.drug', 'Drug offences', 'rate', 'down', 'Drug possession and trafficking offences per 100,000 people.');
def('cr.fdv', 'Family and domestic violence', 'rate', 'down', 'Recorded family and domestic violence offences per 100,000 people.');
def('cr.cyber', 'Cybercrime', 'rate', 'down', 'Cybercrime reports per 100,000 people.');
def('cr.fraud', 'Fraud', 'rate', 'down', 'Fraud and deception offences per 100,000 people.');
def('cr.organised', 'Organised crime', 'rate', 'down', 'Serious and organised crime offences per 100,000 people.');
def('cr.safety', 'Community safety rating', 'ten', 'up', 'How safe people feel in their community, out of 10.');
def('cr.incarc', 'Imprisonment rate', 'rate', 'down', 'Adults in prison per 100,000 adults.');
def('cr.indig', 'Indigenous imprisonment rate', 'rate', 'down', 'Aboriginal and Torres Strait Islander adults in prison per 100,000.');
def('cr.reoffend', 'Return to prison within 2 years', 'pct', 'down', 'Share of released prisoners who return within two years.');
// infrastructure
def('inf.score', 'Infrastructure quality', 'score', 'up', 'Average of road, transport, freight, port, broadband, energy and water scores.');
def('inf.congestion', 'Cost of congestion', 'bn', 'down', 'The yearly cost of traffic congestion in lost time and fuel.');
def('inf.spend', 'Commonwealth infrastructure spending', 'bn', '', 'Commonwealth investment in roads, rail and other infrastructure.');
def('inf.roads', 'Road quality', 'score', 'up', 'Condition and capacity of the national road network.');
def('inf.pt', 'Public transport', 'score', 'up', 'Coverage, frequency and reliability of public transport.');
def('inf.freight', 'Rail and freight', 'score', 'up', 'Capacity of rail and freight networks.');
def('inf.ports', 'Ports and airports', 'score', 'up', 'Capacity of ports and airports.');
def('inf.nbnSpeed', 'Average broadband speed', 'mbps', 'up', 'Average NBN download speed.');
def('inf.nbnCov', 'NBN coverage', 'pct', 'up', 'Share of premises able to connect to the NBN.');
def('inf.grid', 'Energy grid reliability', 'score', 'up', 'How reliably the grid keeps the lights on during peaks and the transition to renewables.');
def('inf.power', 'Household electricity price', 'ckwh', 'down', 'Average retail electricity price.');
def('inf.water', 'Water security', 'score', 'up', 'Reliability of water supply for cities and farms.');
def('inf.regionGap', 'City–regional infrastructure gap', 'num', 'down', 'Points by which regional infrastructure trails the cities.');
// environment
def('env.emissions', 'Greenhouse gas emissions', 'mt', 'down', 'Australia’s yearly emissions in millions of tonnes of carbon dioxide equivalent.');
def('env.renew', 'Renewable share of electricity', 'pct', 'up', 'Share of electricity generated from renewable sources.');
def('env.pollution', 'Air pollution (PM2.5)', 'pm', 'down', 'Average fine particle pollution in micrograms per cubic metre.');
// immigration
def('mig.nom', 'Net overseas migration', 'k', '', 'Arrivals minus departures of people staying 12 months or more. The biggest driver of population growth.');
def('mig.popShare', 'Population growth from migration', 'pct', '', 'Share of population growth that comes from net overseas migration.');
def('mig.perm', 'Permanent migration program', 'k', '', 'Places in the permanent migration program, set by the government each year.');
def('mig.skilled', 'Skilled stream', 'k', '', 'Permanent visas for skilled workers.');
def('mig.family', 'Family stream', 'k', '', 'Permanent visas for partners, children and parents.');
def('mig.student', 'Student visas granted', 'k', '', 'New international student commencements.');
def('mig.tempSkilled', 'Temporary skilled visas', 'k', '', 'Employer-sponsored temporary skilled visas.');
def('mig.whm', 'Working holiday makers', 'k', '', 'Working holiday visas granted.');
def('mig.hum', 'Humanitarian program', 'k', '', 'Refugees and others resettled on humanitarian grounds.');
def('mig.boats', 'Unauthorised boat arrivals', 'num', 'down', 'People intercepted arriving by boat without a visa.');
def('mig.offshore', 'People in regional processing', 'num', 'down', 'People held in offshore processing.');
def('mig.citizen', 'Citizenship grants', 'k', '', 'People who became Australian citizens.');
def('mig.regional', 'Settling in the regions', 'pct', 'up', 'Share of new permanent migrants settling outside the capital cities.');
def('mig.skillsFilled', 'Skills shortages filled', 'pct', 'up', 'Share of occupations on the skills shortage list where vacancies are being filled.');
// defence
def('def.pct', 'Defence spending', 'pct', '', 'Defence spending as a share of GDP. NATO allies aim for 2%; Australia’s strategic review recommends more.');
def('def.spend', 'Defence budget', 'bn', '', 'Total defence spending.');
def('def.personnel', 'ADF personnel', 'k', 'up', 'Permanent members of the Australian Defence Force.');
def('def.ready', 'Defence readiness', 'score', 'up', 'How prepared the ADF is to respond, scored out of 100.');
def('def.aukus', 'AUKUS submarine program', 'pct', 'up', 'Progress towards Australia’s first nuclear-powered submarine capability.');
def('def.industry', 'Defence industry jobs', 'k', 'up', 'People employed in the defence industry.');
def('def.army', 'Army', 'bn', '', 'Army spending.');
def('def.navy', 'Navy', 'bn', '', 'Navy spending, including AUKUS.');
def('def.air', 'Air Force', 'bn', '', 'Air Force spending.');
def('def.cyber', 'Cyber, space and joint', 'bn', '', 'Cyber, space and joint capabilities.');
// democracy
def('dem.score', 'Democracy score', 'score', 'up', 'How strong Australia’s democratic institutions are, scored out of 100 from the rules in force. Each setting adds or takes away points.');
def('dem.sat', 'Satisfaction with democracy', 'pct', 'up', 'Share of people satisfied with the way democracy works in Australia.');
def('dem.trustParl', 'Trust in federal parliament', 'pct', 'up', 'Share of people who trust the federal parliament.');
def('dem.trustPol', 'Trust in politicians', 'pct', 'up', 'Share of people who trust politicians to do the right thing.');
def('dem.corrupt', 'Perceived corruption', 'pct', 'down', 'Share of people who think corruption is common in federal politics.');
def('el.enrol', 'Enrolment rate', 'pct', 'up', 'Share of eligible Australians on the electoral roll.');
def('el.turnout', 'Turnout', 'pct', 'up', 'Share of enrolled voters who voted at the last federal election.');
def('el.informal', 'Informal vote', 'pct', 'down', 'Share of ballots that could not be counted.');
def('el.tpp', 'Labor two-party preferred', 'pct', '', 'Labor’s share of the two-party preferred vote at the last federal election.');
def('el.minor', 'Vote for minor parties and independents', 'pct', '', 'Share of first preferences that went to neither Labor nor the Coalition.');
def('ctg.life', 'Indigenous life expectancy gap', 'yrs', 'down', 'Years between Indigenous and non-Indigenous life expectancy.');
def('ctg.y12', 'Indigenous Year 12 attainment', 'pct', 'up', 'Share of Aboriginal and Torres Strait Islander 20–24 year olds with Year 12 or equivalent.');
def('ctg.employ', 'Indigenous employment', 'pct', 'up', 'Employment rate of Aboriginal and Torres Strait Islander people aged 25–64.');
def('ctg.childMort', 'Indigenous child mortality', 'per1000', 'down', 'Deaths of Indigenous children under 5 per 1,000.');
def('cohesion', 'Social cohesion index', 'score', 'up', 'A measure of belonging, trust, fairness and acceptance across the community.');
// external
def('ext.commodity', 'Commodity prices (index)', 'idx', '', 'An index of prices for Australia’s main exports, 2025 = 100.');
def('ext.ironOre', 'Iron ore', 'usdt', '', 'Iron ore price in US dollars a tonne.');
def('ext.coal', 'Thermal coal', 'usdt', '', 'Newcastle thermal coal price in US dollars a tonne.');
def('ext.lng', 'LNG', 'mmbtu', '', 'Asian LNG price in US dollars per million British thermal units.');
def('ext.aud', 'Australian dollar', 'usc', '', 'The value of the Australian dollar in US cents. A higher dollar makes exports dearer and imports cheaper.');

export function meta(key: string): Meta {
  if (M[key]) return M[key];
  return { label: key, unit: 'num', info: '' };
}
export function defineMeta(key: string, m: Meta) {
  M[key] = m;
}

const RATINGS: Record<number, string> = { 4: 'AAA', 3: 'AA+', 2: 'AA', 1: 'A' };

export function fmt(v: number | undefined, unit: Unit, opts: { short?: boolean } = {}): string {
  if (v === undefined || !Number.isFinite(v)) return '–';
  const neg = v < 0 ? '−' : '';
  const a = Math.abs(v);
  switch (unit) {
    case 'pct': return `${neg}${a.toFixed(1)}%`;
    case 'bn': return a >= 1000 ? `${neg}$${(a / 1000).toFixed(2)}tn` : `${neg}$${a >= 100 ? Math.round(a) : a.toFixed(1)}bn`;
    case 'tn': return `${neg}$${a.toFixed(2)}tn`;
    case 'aud': return `${neg}$${Math.round(a).toLocaleString('en-AU')}`;
    case 'audk': return a >= 1000 ? `${neg}$${(a / 1000).toFixed(2)}m` : `${neg}$${Math.round(a)}k`;
    case 'm': return `${neg}${a.toFixed(2)}m`;
    case 'k': return a >= 1000 && !opts.short ? `${neg}${(a / 1000).toFixed(2)}m` : `${neg}${Math.round(a).toLocaleString('en-AU')}k`;
    case 'num': return `${neg}${Math.round(a).toLocaleString('en-AU')}`;
    case 'score': return `${Math.round(v)}/100`;
    case 'rate': return `${neg}${Math.round(a).toLocaleString('en-AU')}${opts.short ? '' : ' per 100k'}`;
    case 'days': return `${Math.round(v)} days`;
    case 'yrs': return `${v.toFixed(1)} yrs`;
    case 'mbps': return `${Math.round(v)} Mbps`;
    case 'ckwh': return `${v.toFixed(1)}c/kWh`;
    case 'mt': return `${Math.round(v)} Mt`;
    case 'stars': return `${v.toFixed(1)} ★`;
    case 'ten': return `${v.toFixed(1)}/10`;
    case 'cpl': return `${v.toFixed(1)}c/L`;
    case 'usc': return `US${v.toFixed(1)}c`;
    case 'usdt': return `US$${Math.round(v)}/t`;
    case 'mmbtu': return `US$${v.toFixed(1)}`;
    case 'pm': return `${v.toFixed(1)} µg/m³`;
    case 'wk': return `$${Math.round(v).toLocaleString('en-AU')}/wk`;
    case 'hr': return `$${v.toFixed(2)}/hr`;
    case 'idx': return v.toFixed(1);
    case 'rating': return RATINGS[Math.round(v)] ?? '–';
    case 'per1000': return `${v.toFixed(1)} per 1,000`;
    default: return String(v);
  }
}

/** Percentage-style units change in points; levels change in per cent. */
export const ABS_UNITS: Unit[] = ['pct', 'score', 'ten', 'stars', 'yrs', 'days', 'idx', 'rating', 'per1000', 'pm', 'ckwh', 'mbps'];

export function fmtChange(now: number | undefined, then: number | undefined, unit: Unit) {
  if (now === undefined || then === undefined || !Number.isFinite(now) || !Number.isFinite(then)) return { text: '', dir: 0 };
  const d = now - then;
  const dir = Math.abs(d) < 1e-6 ? 0 : d > 0 ? 1 : -1;
  if (ABS_UNITS.includes(unit)) {
    const pts = unit === 'pct' ? `${Math.abs(d).toFixed(1)} pts` : unit === 'rating' ? (d ? `${Math.abs(d)} notch${Math.abs(d) > 1 ? 'es' : ''}` : '') : fmt(Math.abs(d), unit).replace(/^\$?/, (m) => m);
    return { text: dir ? pts : 'no change', dir };
  }
  if (Math.abs(then) < 1e-9 || then < 0 || now < 0) return { text: dir ? fmt(Math.abs(d), unit) : 'no change', dir };
  const pct = (d / Math.abs(then)) * 100;
  return { text: dir ? `${Math.abs(pct) < 0.05 ? '<0.1' : Math.abs(pct).toFixed(1)}%` : 'no change', dir };
}

/** Whether a change in this direction is good (1), bad (−1) or neither (0). */
export function goodness(key: string, dir: number) {
  const b = meta(key).better;
  if (!b || !dir) return 0;
  return (b === 'up' ? 1 : -1) * dir;
}
