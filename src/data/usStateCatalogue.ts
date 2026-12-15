// What a state legislature legislates: the state budget's big lines (schools, Medicaid, prisons,
// roads), state taxes, and the issues the Supreme Court and Congress have left to the states
// (abortion, guns, marijuana, voting, the minimum wage). Dollar figures are for a mid-sized state
// ($bn a year; + is money in, − money out).
import type { CatPolicy, CatOption } from './catalogue';

const now = (label: string): CatOption => ({ label });

export const USST_CATEGORIES = ['Tax', 'Health', 'Education and Skills', 'Housing and Planning', 'Transport and Roads', 'Police and Justice', 'Families and Communities', 'Energy and Environment', 'Workplace and Public Sector', 'Guns and Social Issues', 'Rural America', 'Democracy and Integrity'];

export const USST_AGENDA_TITLE: Record<string, string> = {
  Tax: 'Taxpayer Relief',
  Health: 'Health Care Access',
  'Education and Skills': 'School Funding Reform',
  'Housing and Planning': 'Housing Affordability',
  'Transport and Roads': 'Roads and Bridges',
  'Police and Justice': 'Public Safety',
  'Families and Communities': 'Working Families',
  'Energy and Environment': 'Energy and Environment',
  'Workplace and Public Sector': 'Workers and Jobs',
  'Guns and Social Issues': 'Freedom and Families',
  'Rural America': 'Rural Communities',
  'Democracy and Integrity': 'Elections and Ethics',
};

export const USST_CATALOGUE: CatPolicy[] = [
  {
    id: 'stIncomeTax', name: 'State Income Tax', cat: 'Tax', icon: '💵', issue: 'economy', desc: 'Most states tax income; nine do not. Several have cut to a flat rate since 2021.', ln: 'tax:income',
    measures: [
      { id: 'rate', label: 'Income tax rates', cur: 0, options: [now('Current rates'), { label: 'Cut to a flat 3.5%', a: -2.4, g: 0.04, e: 0.6, grp: { biz: 0.8, wk: 0.4, low: -0.4 }, pro: ['Americans for Prosperity', 'Club for Growth'], con: ['Teachers unions', 'Budget watchdogs'] }, { label: 'Millionaire’s surtax of 4%', a: 1.6, g: -0.02, e: -0.6, grp: { biz: -0.6 }, pro: ['Teachers unions', 'Progressive Democrats'], con: ['Chamber of Commerce'] }, { label: 'Phase out the income tax entirely', a: -8, g: 0.06, j: -3, e: 0.9, grp: { biz: 1, low: -1 }, pro: ['National Populist Republicans', 'Club for Growth'], con: ['Teachers unions', 'Hospitals'] }] },
      { id: 'eitc', label: 'State Earned Income Tax Credit', cur: 0, options: [now('Current credit'), { label: 'Double it and add a child tax credit', a: -0.6, e: -0.4, grp: { low: 1.6, fam: 1 }, pro: ['Anti-poverty groups'], con: ['Fiscal Hawks'] }] },
    ],
  },
  {
    id: 'stSalesTax', name: 'Sales And Property Taxes', cat: 'Tax', icon: '🧾', issue: 'economy', desc: 'The sales tax, the grocery tax and property tax relief.', ln: 'tax:income',
    measures: [
      { id: 'grocery', label: 'Sales tax on groceries', cur: 0, options: [now('Current treatment'), { label: 'End the grocery tax', a: -0.5, i: -0.05, e: 0.1, grp: { low: 1, fam: 0.6 }, pro: ['Both parties’ populists'], con: ['Cities and counties'] }] },
      { id: 'property', label: 'Property tax', cur: 0, options: [now('Set locally, with state limits'), { label: 'Cap assessment growth at 3% a year', a: -0.8, e: 0.4, grp: { ret: 0.8, fam: 0.4, rnt: -0.2 }, pro: ['Homeowners', 'Seniors groups'], con: ['School districts'] }, { label: 'Homestead exemption for seniors', a: -0.3, grp: { ret: 1 }, pro: ['Seniors groups'] }] },
    ],
  },
  {
    id: 'stMedicaid', name: 'Medicaid', cat: 'Health', icon: '🏥', issue: 'health', desc: 'The state’s share of Medicaid is its biggest bill after schools. Ten states never expanded it.', ln: 'spend:health',
    measures: [
      { id: 'expand', label: 'Medicaid expansion', cur: 0, options: [now('As the state now runs it'), { label: 'Expand Medicaid (90% federally funded)', a: -0.4, j: 4, e: -0.5, grp: { low: 2, reg: 0.6 }, x: { 'h.sat': 2 }, pro: ['Hospitals', 'Health care advocates'], con: ['Fiscal Hawks', 'Freedom Caucus'] }, { label: 'Add work requirements', a: 0.3, e: 0.5, grp: { low: -1.2 }, pro: ['Freedom Caucus'], con: ['Hospitals'] }] },
      { id: 'rural', label: 'Rural hospitals', cur: 0, options: [now('Current funding'), { label: 'A rural hospital rescue fund', a: -0.3, j: 2, grp: { reg: 1.2 }, pro: ['Hospitals', 'Farm Bureau'] }] },
      { id: 'insulin', label: 'Drug costs', cur: 0, options: [now('No state caps'), { label: 'Cap insulin at $35 and create a drug affordability board', a: -0.05, e: -0.3, grp: { ret: 0.6, low: 0.5 }, pro: ['AARP'], con: ['PhRMA'] }] },
    ],
  },
  {
    id: 'stAbortion', name: 'Abortion', cat: 'Health', icon: '⚕️', issue: 'health', desc: 'Since Dobbs (2022), each state sets its own abortion law.',
    measures: [
      { id: 'law', label: 'State abortion law', cur: 0, options: [now('Current state law'), { label: 'Protect abortion rights in state law', s: -0.9, grp: { yng: 1 }, pro: ['Planned Parenthood', 'Progressive Democrats'], con: ['State Right to Life'] }, { label: 'Ban abortion after six weeks', s: 0.9, grp: { yng: -1 }, pro: ['State Right to Life', 'Evangelicals'], con: ['Planned Parenthood', 'Moderate Republicans'] }] },
      { id: 'amend', label: 'A constitutional amendment', cur: 0, options: [now('None proposed'), { label: 'Put a reproductive rights amendment on the ballot', s: -0.6, pro: ['Planned Parenthood'], con: ['State Right to Life'] }] },
    ],
  },
  {
    id: 'stSchools', name: 'K-12 School Funding', cat: 'Education and Skills', icon: '🏫', issue: 'education', desc: 'States pay close to half of what public schools spend.', ln: 'spend:education',
    measures: [
      { id: 'formula', label: 'School funding formula', cur: 0, options: [now('Current formula'), { label: '$1bn more for the poorest districts', a: -1, j: 8, e: -0.4, grp: { fam: 1.2, low: 0.8 }, x: { 'ed.score': 2 }, pro: ['Teachers unions', 'School boards'], con: ['Fiscal Hawks'] }] },
      { id: 'pay', label: 'Teacher pay', cur: 0, options: [now('Set by districts'), { label: 'A $60,000 minimum teacher salary', a: -0.4, w: 0.02, e: -0.3, grp: { wk: 0.4, fam: 0.4 }, x: { 'ed.score': 1 }, pro: ['Teachers unions'], con: ['Fiscal Hawks'] }] },
      { id: 'vouchers', label: 'School choice', cur: 0, options: [now('Limited programs'), { label: 'Universal education savings accounts', a: -0.8, e: 0.6, s: 0.5, grp: { fam: 0.6 }, pro: ['School choice advocates', 'Catholic schools'], con: ['Teachers unions', 'Rural school boards'] }] },
      { id: 'prek', label: 'Pre-K', cur: 0, options: [now('Targeted pre-K'), { label: 'Free universal pre-K for four-year-olds', a: -0.7, j: 5, e: -0.4, grp: { fam: 1.4, wk: 0.4 }, pro: ['Child advocates', 'Teachers unions'], con: ['Fiscal Hawks'] }] },
    ],
  },
  {
    id: 'stColleges', name: 'State Universities', cat: 'Education and Skills', icon: '🎓', issue: 'education', desc: 'Funding for the state university system and community colleges.', ln: 'spend:education',
    measures: [
      { id: 'tuition', label: 'Tuition', cur: 0, options: [now('Current tuition'), { label: 'Free community college', a: -0.3, j: 2, e: -0.4, grp: { yng: 1.2, low: 0.6 }, pro: ['Community colleges'], con: ['Fiscal Hawks'] }, { label: 'Freeze in-state tuition for four years', a: -0.2, grp: { yng: 0.8, fam: 0.4 }, pro: ['Student groups'] }] },
      { id: 'dei', label: 'Diversity offices', cur: 0, options: [now('Run by each campus'), { label: 'Ban DEI offices at public universities', s: 0.6, pro: ['National Populist Republicans'], con: ['Faculty unions', 'Civil rights groups'] }] },
    ],
  },
  {
    id: 'stHousing', name: 'Housing And Zoning', cat: 'Housing and Planning', icon: '🏗️', issue: 'housing', desc: 'States are taking zoning back from cities to build more homes.', ln: 'spend:housing',
    measures: [
      { id: 'zoning', label: 'Zoning', cur: 0, options: [now('Set by each city and town'), { label: 'Allow duplexes and triplexes on every lot; homes near transit', j: 3, e: 0.1, grp: { yng: 1, rnt: 1 }, x: { 'rent.afford': 2 }, pro: ['YIMBY groups', 'Homebuilders'], con: ['Suburban homeowners', 'Local officials'] }] },
      { id: 'rent', label: 'Rent', cur: 0, options: [now('Statewide ban on rent control'), { label: 'Allow cities to cap rent increases', e: -0.5, grp: { rnt: 1.4 }, pro: ['Tenant unions', 'DSA'], con: ['Landlords', 'Realtors'] }, { label: 'Cap annual rent increases at 7% plus inflation', e: -0.3, grp: { rnt: 1 }, pro: ['Tenant unions'], con: ['Landlords'] }] },
      { id: 'trust', label: 'Housing trust fund', cur: 0, options: [now('Current fund'), { label: '$500 million for affordable homes', a: -0.5, j: 4, e: -0.3, grp: { rnt: 0.8, low: 0.8 }, pro: ['Housing advocates'] }] },
    ],
  },
  {
    id: 'stRoads', name: 'Roads And Transit', cat: 'Transport and Roads', icon: '🛣️', issue: 'transport', desc: 'The gas tax, roads and bridges, and the transit agencies.', ln: 'spend:transport',
    measures: [
      { id: 'gas', label: 'State gas tax', cur: 0, options: [now('Current rate'), { label: 'Raise it 10 cents for roads and bridges', a: 0.6, j: 4, i: 0.03, e: 0.1, grp: { wk: -0.4, reg: -0.4 }, x: { 'inf.score': 2 }, pro: ['Building trades', 'Chamber of Commerce'], con: ['Americans for Tax Reform'] }, { label: 'Suspend the gas tax for a year', a: -0.6, e: 0.2, grp: { wk: 0.6, reg: 0.6 }, pro: ['Both parties’ populists'], con: ['Road builders'] }] },
      { id: 'transit', label: 'Public transit', cur: 0, options: [now('Current operating funds'), { label: 'Rescue transit from the fiscal cliff: $400 million', a: -0.4, j: 2, e: -0.3, grp: { wk: 0.4, yng: 0.4 }, pro: ['Transit unions', 'Big-city mayors'], con: ['Rural legislators'] }] },
    ],
  },
  {
    id: 'stCrime', name: 'Public Safety', cat: 'Police and Justice', icon: '🚔', issue: 'crime', desc: 'State police, bail, sentencing and prisons.', ln: 'spend:justice',
    measures: [
      { id: 'bail', label: 'Bail', cur: 0, options: [now('Judges set cash bail'), { label: 'End cash bail', s: -0.6, pro: ['Criminal justice reformers'], con: ['Sheriffs', 'Prosecutors'] }, { label: 'Mandatory detention for violent felonies', a: -0.1, s: 0.6, x: { 'cr.rate': -1 }, pro: ['Sheriffs', 'Prosecutors'], con: ['ACLU'] }] },
      { id: 'police', label: 'Police funding', cur: 0, options: [now('Current grants'), { label: 'Fund 1,000 more officers', a: -0.15, j: 1, s: 0.4, x: { 'cr.rate': -1 }, pro: ['Fraternal Order of Police'], con: ['Criminal justice reformers'] }] },
      { id: 'prisons', label: 'Prisons', cur: 0, options: [now('Current sentencing'), { label: 'Release elderly and low-risk prisoners early', a: 0.2, s: -0.4, pro: ['Criminal justice reformers', 'Fiscal Hawks'], con: ['Prosecutors'] }] },
      { id: 'cannabis', label: 'Marijuana', cur: 0, options: [now('Current state law'), { label: 'Legalize and tax recreational marijuana', a: 0.3, s: -0.5, grp: { yng: 0.8 }, pro: ['Cannabis industry', 'Libertarians'], con: ['Sheriffs', 'Social conservatives'] }] },
    ],
  },
  {
    id: 'stFamilies', name: 'Working Families', cat: 'Families and Communities', icon: '👨‍👩‍👧', issue: 'welfare', desc: 'Child care, paid leave and food assistance the state runs.', ln: 'spend:social',
    measures: [
      { id: 'childcare', label: 'Child care', cur: 0, options: [now('Subsidies for low-income families'), { label: 'Cap child care at 7% of income', a: -0.6, j: 5, e: -0.5, grp: { fam: 1.8 }, pro: ['Child advocates', 'Unions'], con: ['Fiscal Hawks'] }] },
      { id: 'leave', label: 'Paid family leave', cur: 0, options: [now('None'), { label: 'Twelve weeks of paid leave (a payroll premium)', a: 0, e: -0.5, grp: { fam: 1.4, wk: 0.6, biz: -0.4 }, pro: ['Unions'], con: ['Small business groups'] }] },
      { id: 'meals', label: 'School meals', cur: 0, options: [now('Free meals for low-income children'), { label: 'Free school breakfast and lunch for every child', a: -0.2, e: -0.3, grp: { fam: 1, low: 0.6 }, pro: ['Anti-hunger advocates'], con: ['Fiscal Hawks'] }] },
    ],
  },
  {
    id: 'stEnergy', name: 'Energy And Climate', cat: 'Energy and Environment', icon: '⚡', issue: 'climate', desc: 'Clean energy standards, utilities and data centers.', ln: 'spend:environment',
    measures: [
      { id: 'clean', label: 'Clean electricity standard', cur: 0, options: [now('Current standard'), { label: '100% clean electricity by 2040', a: -0.1, j: 3, i: 0.03, e: -0.5, x: { 'env.emit': -4 }, pro: ['Environmental groups'], con: ['Utilities', 'Coal and gas producers'] }, { label: 'Repeal the renewable mandate', a: 0, e: 0.5, x: { 'env.emit': 2 }, pro: ['Coal and gas producers'], con: ['Environmental groups'] }] },
      { id: 'datacenters', label: 'Data centers', cur: 0, options: [now('Sales tax breaks for data centers'), { label: 'Make data centers pay for their own power plants and grid', a: 0.1, e: -0.1, grp: { fam: 0.4 }, pro: ['Ratepayer advocates'], con: ['Tech Sector'] }] },
      { id: 'bills', label: 'Utility bills', cur: 0, options: [now('Set by the utility commission'), { label: 'Freeze residential rates for two years', e: -0.2, grp: { fam: 0.8, low: 0.6 }, pro: ['Ratepayer advocates'], con: ['Utilities'] }] },
    ],
  },
  {
    id: 'stWorkers', name: 'Wages And Work', cat: 'Workplace and Public Sector', icon: '⚒️', issue: 'economy', desc: 'The state minimum wage, unions and the state workforce.',
    measures: [
      { id: 'min', label: 'State minimum wage', cur: 0, options: [now('Current state minimum'), { label: '$15 an hour by 2028, indexed', j: -2, w: 0.06, i: 0.03, e: -0.5, grp: { low: 1.6, wk: 0.6, biz: -0.6 }, pro: ['Unions', 'Progressive Democrats'], con: ['Restaurant Association', 'Chamber of Commerce'] }] },
      { id: 'rtw', label: 'Right to work', cur: 0, options: [now('Current law'), { label: 'Pass a right-to-work law', w: -0.03, e: 0.7, grp: { wk: -0.8, biz: 0.8 }, pro: ['National Right to Work Committee', 'Chamber of Commerce'], con: ['Unions'] }, { label: 'Repeal right-to-work', w: 0.03, e: -0.7, grp: { wk: 0.8 }, pro: ['Unions'], con: ['Chamber of Commerce'] }] },
      { id: 'incentives', label: 'Business incentives', cur: 0, options: [now('Case-by-case megadeals'), { label: 'A $1bn site-readiness fund for factories', a: -0.3, g: 0.03, j: 4, e: 0.2, grp: { biz: 0.6, reg: 0.4 }, pro: ['Chamber of Commerce'], con: ['Budget watchdogs'] }] },
    ],
  },
  {
    id: 'stGuns', name: 'Guns', cat: 'Guns and Social Issues', icon: '🔫', issue: 'crime', desc: 'Permits, background checks and red flag laws are state law.',
    measures: [
      { id: 'carry', label: 'Carrying a handgun', cur: 0, options: [now('Current permit rules'), { label: 'Permitless (constitutional) carry', s: 0.8, grp: { reg: 0.6 }, pro: ['NRA', 'Gun Owners of America'], con: ['Police chiefs', 'Moms Demand Action'] }] },
      { id: 'redflag', label: 'Red flag law', cur: 0, options: [now('Current law'), { label: 'Pass an extreme risk protection order law', s: -0.5, x: { 'cr.rate': -0.3 }, pro: ['Moms Demand Action'], con: ['NRA'] }] },
      { id: 'checks', label: 'Background checks', cur: 0, options: [now('Federal checks at dealers'), { label: 'Universal background checks and a 72-hour wait', s: -0.6, pro: ['Everytown'], con: ['NRA'] }] },
    ],
  },
  {
    id: 'stSocial', name: 'Social Issues', cat: 'Guns and Social Issues', icon: '⚖️', issue: 'welfare', desc: 'Transgender policy, books in schools and religious liberty.',
    measures: [
      { id: 'trans', label: 'Transgender minors', cur: 0, options: [now('Current law'), { label: 'Ban gender-affirming care for minors', s: 0.8, pro: ['Family-values conservatives'], con: ['Doctors', 'Human Rights Campaign'] }, { label: 'Shield law protecting gender-affirming care', s: -0.8, pro: ['Human Rights Campaign'], con: ['Family-values conservatives'] }] },
      { id: 'books', label: 'School library books', cur: 0, options: [now('Set by school boards'), { label: 'Parents’ rights law: review panels for library books', s: 0.6, pro: ['Moms for Liberty'], con: ['Librarians', 'Teachers unions'] }, { label: 'Freedom to read law: ban book bans', s: -0.5, pro: ['Librarians'], con: ['Moms for Liberty'] }] },
    ],
  },
  {
    id: 'stRural', name: 'Farms And Rural Towns', cat: 'Rural America', icon: '🌾', issue: 'economy', desc: 'Agriculture, water and rural broadband.', ln: 'spend:regional',
    measures: [
      { id: 'broadband', label: 'Rural broadband', cur: 0, options: [now('Federal BEAD money'), { label: 'A state match: $300 million', a: -0.3, j: 2, grp: { reg: 1.2 }, pro: ['Farm Bureau'] }] },
      { id: 'water', label: 'Water', cur: 0, options: [now('Current water plan'), { label: 'Fund new reservoirs and aquifer recharge', a: -0.4, j: 2, grp: { reg: 1 }, pro: ['Farm Bureau', 'Water districts'] }] },
    ],
  },
  {
    id: 'stElections', name: 'Elections', cat: 'Democracy and Integrity', icon: '🗳️', issue: 'economy', desc: 'States run elections: voter ID, mail voting and who draws the districts.',
    measures: [
      { id: 'id', label: 'Voter ID', cur: 0, options: [now('Current rules'), { label: 'Strict photo ID to vote', s: 0.5, grp: { yng: -0.2 }, pro: ['Election integrity groups'], con: ['Voting rights groups'] }] },
      { id: 'mail', label: 'Mail voting', cur: 0, options: [now('Current rules'), { label: 'No-excuse mail voting and drop boxes', s: -0.4, pro: ['Voting rights groups'], con: ['Election integrity groups'] }, { label: 'End mail voting except for the absent and disabled', s: 0.5, pro: ['Election integrity groups'], con: ['Voting rights groups', 'AARP'] }] },
      { id: 'maps', label: 'Redistricting', cur: 0, options: [now('The legislature draws the maps'), { label: 'An independent redistricting commission', s: -0.2, pro: ['Good-government groups'], con: ['Legislative leaders'] }, { label: 'Redraw the congressional map mid-decade', s: 0.2, pro: ['The governing party’s national committee'], con: ['Good-government groups'] }] },
    ],
  },
];

export const USST_TEMPLATES: { id: string; name: string; icon: string; desc: string; picks: Record<string, Record<string, number>> }[] = [
  { id: 'stTaxCut', name: 'Cut Taxes', icon: '💵', desc: 'A flat income tax and no tax on groceries.', picks: { stIncomeTax: { rate: 1 }, stSalesTax: { grocery: 1 } } },
  { id: 'stKids', name: 'Invest In Kids', icon: '🏫', desc: 'More for the poorest schools, free pre-K and school meals.', picks: { stSchools: { formula: 1, prek: 1 }, stFamilies: { meals: 1 } } },
  { id: 'stChoice', name: 'Parents’ Choice', icon: '🎒', desc: 'Universal education savings accounts and a parents’ rights law.', picks: { stSchools: { vouchers: 1 }, stSocial: { books: 1 } } },
  { id: 'stHealth', name: 'Health Care For All', icon: '🏥', desc: 'Expand Medicaid and save rural hospitals.', picks: { stMedicaid: { expand: 1, rural: 1 } } },
  { id: 'stSafe', name: 'Safe Streets', icon: '🚔', desc: 'More police and tougher bail.', picks: { stCrime: { police: 1, bail: 2 } } },
  { id: 'stHomes', name: 'Build Homes', icon: '🏗️', desc: 'Zoning reform and a housing trust fund.', picks: { stHousing: { zoning: 1, trust: 1 } } },
];
