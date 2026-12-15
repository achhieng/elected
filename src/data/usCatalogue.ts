// The federal policy book of the United States: what Congress actually legislates, in American
// programs and American dollars ($bn a year; + is money in, − money out). Each measure starts at the
// law as it stood in January 2025.
import type { CatPolicy, CatOption } from './catalogue';

const now = (label: string): CatOption => ({ label });

export const US_CATEGORIES = [
  'Tax',
  'Health',
  'Families and Communities',
  'Education and Skills',
  'Housing and Planning',
  'Workplace and Public Sector',
  'Energy and Environment',
  'Transport and Roads',
  'Police and Justice',
  'Immigration',
  'Defense and Veterans',
  'Guns and Social Issues',
  'Rural America',
  'Democracy and Integrity',
];

export const US_AGENDA_TITLE: Record<string, string> = {
  Tax: 'Tax Relief and American Jobs',
  Health: 'Lower Health Care Costs',
  'Families and Communities': 'Strengthening Social Security and Families',
  'Education and Skills': 'Elementary and Secondary Education Reauthorization',
  'Housing and Planning': 'Housing Supply and Affordability',
  'Workplace and Public Sector': 'American Workers and Wages',
  'Energy and Environment': 'American Energy Security',
  'Transport and Roads': 'Surface Transportation Reauthorization',
  'Police and Justice': 'Safer Communities and Justice Reform',
  Immigration: 'Border Security and Immigration Reform',
  'Defense and Veterans': 'National Defense Authorization',
  'Guns and Social Issues': 'Protecting American Families',
  'Rural America': 'Farm, Food and National Security',
  'Democracy and Integrity': 'Election Integrity and Government Ethics',
};

export const US_CATALOGUE: CatPolicy[] = [
  // ================================================================ taxes and trade
  {
    id: 'usIncomeTax', name: 'Individual Income Tax', cat: 'Tax', icon: '💵', issue: 'economy', desc: 'Rates, brackets and the standard deduction, set permanently by the 2025 reconciliation law.', ln: 'tax:income',
    measures: [
      { id: 'top', label: 'Top rate (37%)', cur: 0, options: [now('37% above $626,350 (single)'), { label: 'Restore 39.6% on incomes over $400,000', a: 45, g: -0.02, e: -0.5, grp: { biz: -0.6 }, pro: ['Progressive Caucus', 'Unions', 'Fiscal Hawks'], con: ['Chamber of Commerce', 'Club for Growth'] }, { label: 'Cut the top rate to 35%', a: -40, g: 0.02, e: 0.5, grp: { biz: 0.6, low: -0.2 }, pro: ['Club for Growth', 'Freedom Caucus'], con: ['Progressive Caucus', 'Fiscal Hawks'] }] },
      { id: 'middle', label: 'Middle-class rates', cur: 0, options: [now('12% and 22% brackets'), { label: 'Cut the 12% bracket to 10%', a: -70, g: 0.05, i: 0.05, e: 0.2, grp: { wk: 1.4, fam: 0.8 }, pro: ['Moderate Republicans', 'Moderate Democrats'], con: ['Fiscal Hawks'] }, { label: 'Middle-class tax credit of $1,500 per worker', a: -110, g: 0.07, i: 0.08, e: -0.15, grp: { wk: 1.8, low: 1, fam: 0.8 }, pro: ['Unions', 'Progressive Caucus'], con: ['Fiscal Hawks'] }] },
      { id: 'tips', label: 'Tips and overtime', cur: 0, options: [now('Deductions for tips and overtime to 2028'), { label: 'Make no tax on tips and overtime permanent', a: -30, e: 0.1, grp: { wk: 1, low: 0.5 }, pro: ['The President', 'Service workers'], con: ['Economists', 'Fiscal Hawks'] }, { label: 'Repeal the tips and overtime deductions', a: 30, e: -0.1, grp: { wk: -0.8 }, pro: ['Economists', 'Fiscal Hawks'], con: ['Service workers'] }] },
      { id: 'salt', label: 'State and local tax (SALT) deduction', cur: 0, options: [now('Capped at $40,000'), { label: 'Repeal the cap entirely', a: -85, e: 0.1, grp: { fam: 0.4, biz: 0.3 }, pro: ['Suburban members from high-tax states'], con: ['Fiscal Hawks', 'Progressive Caucus'] }, { label: 'Cut the cap back to $10,000', a: 25, e: -0.05, grp: { fam: -0.4 }, pro: ['Fiscal Hawks'], con: ['Suburban members from high-tax states'] }] },
      { id: 'billionaire', label: 'A minimum tax on billionaires', cur: 0, options: [now('None'), { label: '25% minimum tax on households worth over $100 million', a: 50, g: -0.01, e: -0.7, grp: { biz: -0.5 }, pro: ['Progressive Caucus', 'DSA', 'Unions'], con: ['Chamber of Commerce', 'Club for Growth'] }] },
    ],
  },
  {
    id: 'usCorpTax', name: 'Corporate Tax', cat: 'Tax', icon: '🏢', issue: 'economy', desc: 'The 21% corporate rate, expensing, buybacks and the global minimum tax.', ln: 'tax:company',
    measures: [
      { id: 'rate', label: 'Corporate tax rate (21%)', cur: 0, options: [now('21%'), { label: 'Raise it to 28%', a: 130, g: -0.08, j: -6, w: -0.02, e: -0.6, grp: { biz: -1.6, wk: 0.2 }, pro: ['Progressive Caucus', 'Unions'], con: ['Chamber of Commerce', 'Business Roundtable'] }, { label: 'Raise it to 25%', a: 75, g: -0.04, j: -3, e: -0.35, grp: { biz: -1 }, pro: ['Moderate Democrats', 'Fiscal Hawks'], con: ['Chamber of Commerce'] }, { label: 'Cut it to 15% for domestic manufacturers', a: -25, g: 0.03, j: 3, e: 0.4, grp: { biz: 0.8, wk: 0.2 }, pro: ['The President', 'Manufacturers'], con: ['Fiscal Hawks', 'Progressive Caucus'] }] },
      { id: 'buyback', label: 'Stock buyback excise (1%)', cur: 0, options: [now('1% on buybacks'), { label: 'Quadruple it to 4%', a: 16, e: -0.3, grp: { biz: -0.4 }, pro: ['Progressive Caucus'], con: ['Wall Street'] }] },
      { id: 'expensing', label: 'Full expensing of equipment and research', cur: 0, options: [now('Permanent full expensing'), { label: 'Phase expensing back down to 5-year amortization', a: 35, g: -0.03, j: -2, e: -0.2, grp: { biz: -0.6 }, pro: ['Fiscal Hawks'], con: ['Manufacturers', 'Tech Sector'] }] },
    ],
  },
  {
    id: 'usTariffs', name: 'Tariffs And Trade', cat: 'Tax', icon: '🚢', issue: 'economy', desc: 'Tariffs imposed by executive order since 2025, and Congress’s power over trade.', ln: 'tax:tariff',
    measures: [
      { id: 'baseline', label: 'Baseline tariff on imports', cur: 0, options: [now('10% baseline, higher on China, steel and autos'), { label: 'Repeal the emergency tariffs (Congress takes back the power)', a: -190, g: 0.15, i: -0.4, e: -0.1, grp: { fam: 1.2, low: 0.8, biz: 0.8, reg: 0.5 }, pro: ['Chamber of Commerce', 'Farm Bureau', 'Economists'], con: ['The President', 'Steelworkers'] }, { label: 'Write a 20% universal tariff into law', a: 210, g: -0.25, j: -8, i: 0.7, e: 0.15, grp: { fam: -1.6, low: -1.2, biz: -0.8 }, pro: ['The President', 'Economic nationalists'], con: ['Chamber of Commerce', 'Economists', 'Farm Bureau'] }] },
      { id: 'china', label: 'Trade with China', cur: 0, options: [now('High tariffs, export controls on chips'), { label: 'Revoke permanent normal trade relations', a: 40, g: -0.06, i: 0.2, e: 0.1, grp: { biz: -0.5 }, pro: ['China hawks', 'Steelworkers'], con: ['Farm Bureau', 'Retailers'] }] },
      { id: 'rebate', label: 'Tariff rebate checks', cur: 0, options: [now('None'), { label: '$600 tariff dividend to every adult', a: -150, i: 0.15, e: -0.1, grp: { low: 1.6, fam: 1, wk: 0.8 }, pro: ['The President'], con: ['Fiscal Hawks'] }] },
    ],
  },
  {
    id: 'usDebt', name: 'Debt Limit And Spending Caps', cat: 'Tax', icon: '📉', issue: 'economy', desc: 'The statutory debt limit, discretionary spending caps and PAYGO.', ln: 'spend:other',
    measures: [
      { id: 'limit', label: 'The debt limit', cur: 0, options: [now('Raised by $5 trillion in 2025'), { label: 'Abolish the debt limit', a: 0, e: -0.2, pro: ['Economists', 'Moderate Democrats'], con: ['Freedom Caucus'] }, { label: 'Tie any increase to dollar-for-dollar cuts', a: 60, g: -0.05, e: 0.6, grp: { low: -0.8 }, pro: ['Freedom Caucus', 'Club for Growth'], con: ['Progressive Caucus', 'Unions'] }] },
      { id: 'caps', label: 'Discretionary spending caps', cur: 0, options: [now('Annual appropriations, no caps'), { label: 'Cap non-defense spending at 1% growth for ten years', a: 45, g: -0.04, j: -4, e: 0.5, grp: { low: -0.6, fam: -0.3 }, pro: ['Fiscal Hawks', 'Freedom Caucus'], con: ['Progressive Caucus', 'Federal employee unions'] }] },
    ],
  },
  // ================================================================ health care
  {
    id: 'usAca', name: 'Affordable Care Act', cat: 'Health', icon: '🩺', issue: 'health', desc: 'Marketplace subsidies, pre-existing conditions and the individual market.', ln: 'spend:health',
    measures: [
      { id: 'subsidies', label: 'Enhanced premium tax credits', cur: 0, options: [now('Expired at the end of 2025'), { label: 'Extend the enhanced subsidies permanently', a: -35, e: -0.4, grp: { fam: 1.2, low: 1, ret: 0.4, reg: 0.4 }, x: { 'h.sat': 2 }, pro: ['Health care advocates', 'Hospitals', 'Moderate Democrats'], con: ['Fiscal Hawks', 'Freedom Caucus'] }, { label: 'Extend them for two years with income caps', a: -20, e: -0.15, grp: { fam: 0.8, low: 0.6 }, pro: ['Moderate Republicans', 'Moderate Democrats'], con: ['Freedom Caucus'] }] },
      { id: 'repeal', label: 'The law itself', cur: 0, options: [now('In force'), { label: 'Repeal and replace with block grants to states', a: 90, j: -10, e: 0.8, s: 0.2, grp: { low: -2.4, fam: -1, ret: -0.6 }, x: { 'h.sat': -5 }, pro: ['Freedom Caucus', 'Club for Growth'], con: ['AARP', 'Hospitals', 'Health care advocates'] }, { label: 'Add a public option to the marketplaces', a: -15, j: 3, e: -0.5, grp: { fam: 1, low: 1 }, x: { 'h.sat': 2 }, pro: ['Progressive Caucus', 'Moderate Democrats'], con: ['Insurers', 'Chamber of Commerce'] }] },
    ],
  },
  {
    id: 'usMedicare', name: 'Medicare', cat: 'Health', icon: '👴', issue: 'health', desc: 'Health insurance for 68 million Americans over 65 and the disabled.', ln: 'spend:health',
    measures: [
      { id: 'drugs', label: 'Drug price negotiation', cur: 0, options: [now('Medicare negotiates prices for 20 drugs a year'), { label: 'Negotiate 50 drugs a year and cap insulin at $35 for everyone', a: 12, e: -0.35, grp: { ret: 1.4, low: 0.6, fam: 0.4 }, pro: ['AARP', 'Progressive Caucus'], con: ['PhRMA'] }, { label: 'Repeal negotiation', a: -10, e: 0.4, grp: { ret: -1.2 }, pro: ['PhRMA'], con: ['AARP'] }] },
      { id: 'forAll', label: 'Medicare for All', cur: 0, options: [now('No'), { label: 'Single-payer Medicare for every American', a: -900, g: 0.05, j: 20, i: 0.3, e: -1, grp: { low: 3, fam: 2, wk: 1.5, biz: -1.5 }, x: { 'h.sat': 6 }, pro: ['DSA', 'Progressive Caucus', 'National Nurses United'], con: ['Insurers', 'Chamber of Commerce', 'Blue Dog Democrats'] }, { label: 'Lower the Medicare age to 60', a: -55, j: 4, e: -0.5, grp: { ret: 1.5, wk: 0.6 }, pro: ['Progressive Caucus', 'AARP'], con: ['Hospitals', 'Fiscal Hawks'] }] },
      { id: 'advantage', label: 'Medicare Advantage', cur: 0, options: [now('Private plans, paid per enrollee'), { label: 'Cut overpayments to private plans', a: 30, e: -0.2, grp: { ret: -0.3 }, pro: ['Fiscal Hawks', 'Economists'], con: ['Insurers'] }] },
      { id: 'dental', label: 'Dental, vision and hearing', cur: 0, options: [now('Not covered by traditional Medicare'), { label: 'Add dental, vision and hearing coverage', a: -36, j: 3, e: -0.4, grp: { ret: 2 }, pro: ['AARP', 'Progressive Caucus'], con: ['Fiscal Hawks'] }] },
    ],
  },
  {
    id: 'usMedicaid', name: 'Medicaid', cat: 'Health', icon: '🏥', issue: 'health', desc: 'Health coverage for 70 million low-income Americans, run by the states.', ln: 'spend:health',
    measures: [
      { id: 'work', label: 'Work requirements', cur: 0, options: [now('80 hours a month for expansion adults from 2027'), { label: 'Repeal the work requirements', a: -33, e: -0.4, grp: { low: 1.6 }, pro: ['Health care advocates', 'Hospitals'], con: ['Freedom Caucus', 'Club for Growth'] }, { label: 'Extend them to parents and older adults', a: 25, j: 2, e: 0.45, s: 0.1, grp: { low: -1.4 }, pro: ['Freedom Caucus'], con: ['Hospitals', 'Health care advocates'] }] },
      { id: 'cuts', label: 'Federal funding', cur: 0, options: [now('About $1 trillion cut over ten years (2025 law)'), { label: 'Restore the 2025 cuts', a: -95, j: 8, e: -0.55, grp: { low: 2, reg: 0.8, ret: 0.4 }, x: { 'h.sat': 2 }, pro: ['Hospitals', 'Governors', 'Health care advocates'], con: ['Fiscal Hawks'] }, { label: 'Per-capita caps on federal funding', a: 70, j: -6, e: 0.6, grp: { low: -1.6, reg: -0.6 }, pro: ['Club for Growth'], con: ['Hospitals', 'Governors'] }] },
      { id: 'rural', label: 'Rural hospitals', cur: 0, options: [now('$50bn rural health transformation fund'), { label: 'Double the rural hospital fund', a: -10, j: 3, e: -0.1, grp: { reg: 1.2 }, pro: ['Hospitals', 'Farm Bureau'] }] },
    ],
  },
  {
    id: 'usAbortion', name: 'Abortion And Reproductive Health', cat: 'Health', icon: '⚕️', issue: 'health', desc: 'Since Dobbs (2022), abortion law is set by each state. Congress could set a national rule.', ln: 'spend:health',
    measures: [
      { id: 'law', label: 'Federal abortion law', cur: 0, options: [now('Left to the states'), { label: 'Codify Roe v. Wade', s: -0.9, e: -0.1, grp: { yng: 1, fam: 0.3 }, pro: ['Planned Parenthood', 'EMILY’s List', 'Progressive Caucus'], con: ['SBA Pro-Life America', 'Evangelicals'] }, { label: 'National ban after 15 weeks', s: 0.9, grp: { yng: -1 }, pro: ['SBA Pro-Life America', 'Evangelicals'], con: ['Planned Parenthood', 'Moderate Republicans'] }] },
      { id: 'pills', label: 'Medication abortion', cur: 0, options: [now('Mifepristone approved by the FDA, by mail'), { label: 'Ban mailing abortion pills (enforce the Comstock Act)', s: 0.8, grp: { yng: -0.8 }, pro: ['SBA Pro-Life America'], con: ['Planned Parenthood', 'Doctors'] }, { label: 'Protect access to mifepristone in federal law', s: -0.6, grp: { yng: 0.6 }, pro: ['Planned Parenthood'], con: ['SBA Pro-Life America'] }] },
      { id: 'ivf', label: 'IVF', cur: 0, options: [now('Legal; not federally protected'), { label: 'Protect IVF nationwide and cover it for federal workers', a: -2, s: -0.3, grp: { fam: 0.8, yng: 0.5 }, pro: ['Moderate Republicans', 'Moderate Democrats'], con: ['Catholic bishops'] }] },
    ],
  },
  // ================================================================ the safety net
  {
    id: 'usSocialSecurity', name: 'Social Security', cat: 'Families and Communities', icon: '🧓', issue: 'welfare', desc: 'Retirement and disability benefits for 69 million people. The trust fund runs short in the early 2030s.', ln: 'spend:social',
    measures: [
      { id: 'solvency', label: 'Solvency', cur: 0, options: [now('Trust fund depleted about 2033: a 23% automatic cut'), { label: 'Apply the payroll tax to wages over $250,000', a: 120, g: -0.02, e: -0.5, grp: { ret: 1.5, biz: -0.5 }, pro: ['AARP', 'Progressive Caucus', 'Unions'], con: ['Chamber of Commerce'] }, { label: 'Raise the retirement age to 69', a: 60, j: 10, e: 0.5, grp: { ret: -1.6, wk: -1 }, pro: ['Fiscal Hawks'], con: ['AARP', 'Unions'] }, { label: 'Fiscal commission to recommend a fix', a: 0, e: 0.05, pro: ['Fiscal Hawks', 'Moderate Republicans'], con: ['AARP'] }] },
      { id: 'benefits', label: 'Benefits', cur: 0, options: [now('Annual cost-of-living adjustment'), { label: 'Boost the minimum benefit and the COLA for seniors', a: -45, i: 0.03, e: -0.4, grp: { ret: 2, low: 0.6 }, pro: ['AARP', 'Progressive Caucus'], con: ['Fiscal Hawks'] }, { label: 'Means-test benefits for wealthy retirees', a: 25, e: 0.3, grp: { ret: -0.8 }, pro: ['Fiscal Hawks'], con: ['AARP'] }] },
      { id: 'notax', label: 'Tax on benefits', cur: 0, options: [now('$6,000 senior deduction to 2028'), { label: 'End all income tax on Social Security', a: -95, e: 0.15, grp: { ret: 1.8 }, pro: ['The President', 'AARP'], con: ['Fiscal Hawks', 'Economists'] }] },
    ],
  },
  {
    id: 'usSnap', name: 'Food Assistance (SNAP)', cat: 'Families and Communities', icon: '🍎', issue: 'welfare', desc: 'SNAP feeds 42 million people; the 2025 law shifted part of the cost to the states.', ln: 'spend:social',
    measures: [
      { id: 'benefit', label: 'SNAP benefits', cur: 0, options: [now('About $190 a person a month'), { label: 'Restore the 2025 cuts and raise benefits 15%', a: -30, j: 2, e: -0.4, grp: { low: 2, fam: 0.6 }, x: { 'pov.child': -1 }, pro: ['Anti-hunger advocates', 'Progressive Caucus'], con: ['Fiscal Hawks'] }, { label: 'Block-grant SNAP to the states', a: 30, j: -2, e: 0.5, grp: { low: -1.8 }, pro: ['Freedom Caucus'], con: ['Anti-hunger advocates', 'Farm Bureau'] }] },
      { id: 'work', label: 'Work requirements', cur: 0, options: [now('Able-bodied adults to 64, parents of children over 14'), { label: 'Roll back to adults under 50', a: -6, e: -0.25, grp: { low: 0.8 }, pro: ['Anti-hunger advocates'], con: ['Freedom Caucus'] }] },
    ],
  },
  {
    id: 'usChildCredit', name: 'Child Tax Credit And Child Care', cat: 'Families and Communities', icon: '👨‍👩‍👧', issue: 'welfare', desc: 'The $2,200 Child Tax Credit, paid leave and child care.', ln: 'spend:social',
    measures: [
      { id: 'ctc', label: 'Child Tax Credit', cur: 0, options: [now('$2,200 per child, partly refundable'), { label: 'Fully refundable $3,600 paid monthly', a: -110, i: 0.05, e: -0.6, grp: { fam: 2.6, low: 2 }, x: { 'pov.child': -3 }, pro: ['Progressive Caucus', 'Child advocates'], con: ['Fiscal Hawks'] }, { label: '$5,000 for newborns (a baby bonus)', a: -15, s: 0.2, grp: { fam: 1, yng: 0.4 }, pro: ['Family-values conservatives'], con: ['Fiscal Hawks'] }] },
      { id: 'leave', label: 'Paid family leave', cur: 0, options: [now('No national paid leave'), { label: '12 weeks of paid family and medical leave', a: -60, j: 6, e: -0.6, grp: { fam: 2, wk: 1, yng: 0.8 }, pro: ['Unions', 'Progressive Caucus'], con: ['Small business groups'] }, { label: 'Let new parents draw on Social Security early', a: -5, e: 0.2, grp: { fam: 0.6 }, pro: ['Moderate Republicans'], con: ['AARP'] }] },
      { id: 'childcare', label: 'Child care', cur: 0, options: [now('Block grants and a tax credit'), { label: 'Cap child care costs at 7% of income', a: -60, j: 20, e: -0.6, grp: { fam: 2.4, wk: 0.8 }, x: { 'jobs.partic': 0.6 }, pro: ['Unions', 'Child advocates'], con: ['Fiscal Hawks'] }] },
    ],
  },
  // ================================================================ education
  {
    id: 'usStudentLoans', name: 'Student Loans And College', cat: 'Education and Skills', icon: '🎓', issue: 'education', desc: '43 million borrowers owe $1.6 trillion; Pell Grants for low-income students.', ln: 'spend:education',
    measures: [
      { id: 'forgive', label: 'Student debt', cur: 0, options: [now('One income-driven repayment plan from 2026'), { label: 'Cancel up to $20,000 per borrower', a: -40, e: -0.6, grp: { yng: 2.6, wk: 0.4 }, pro: ['Progressive Caucus', 'Student advocates'], con: ['Fiscal Hawks', 'Freedom Caucus'] }, { label: 'End Parent PLUS and cap graduate loans', a: 15, e: 0.4, grp: { yng: -0.8, fam: -0.4 }, pro: ['Fiscal Hawks'], con: ['Universities'] }] },
      { id: 'free', label: 'Tuition', cur: 0, options: [now('Pell Grants up to $7,395'), { label: 'Tuition-free community college', a: -18, j: 4, e: -0.5, grp: { yng: 1.6, low: 0.8 }, pro: ['Progressive Caucus', 'Community colleges'], con: ['Fiscal Hawks'] }, { label: 'Raise the maximum Pell Grant to $10,000', a: -14, e: -0.3, grp: { yng: 1.2, low: 0.6 }, pro: ['Moderate Democrats', 'Universities'] }] },
      { id: 'endowment', label: 'Elite university endowments', cur: 0, options: [now('Tax of up to 8% on the richest'), { label: 'Tax them at 21% and tie funding to free speech rules', a: 4, e: 0.2, s: 0.5, grp: {}, pro: ['National Populist Republicans'], con: ['Universities'] }] },
    ],
  },
  {
    id: 'usSchools', name: 'K-12 Schools', cat: 'Education and Skills', icon: '🏫', issue: 'education', desc: 'Title I, special education (IDEA), the Department of Education and school choice.', ln: 'spend:education',
    measures: [
      { id: 'title1', label: 'Title I and IDEA funding', cur: 0, options: [now('$18bn Title I, $15bn IDEA'), { label: 'Triple Title I and fully fund IDEA', a: -45, j: 12, e: -0.5, grp: { fam: 1.6, low: 1 }, x: { 'ed.score': 2 }, pro: ['Teachers unions', 'Progressive Caucus'], con: ['Fiscal Hawks'] }, { label: 'Turn federal funding into block grants', a: 4, e: 0.5, s: 0.2, grp: { fam: -0.4 }, pro: ['Freedom Caucus', 'School choice advocates'], con: ['Teachers unions'] }] },
      { id: 'doe', label: 'The Department of Education', cur: 0, options: [now('Being wound down by executive order'), { label: 'Abolish it by statute', a: 3, j: -1, e: 0.4, s: 0.4, pro: ['Freedom Caucus', 'The President'], con: ['Teachers unions', 'Moderate Republicans'] }, { label: 'Protect it in law', a: 0, e: -0.2, pro: ['Teachers unions'], con: ['Freedom Caucus'] }] },
      { id: 'choice', label: 'School choice', cur: 0, options: [now('Federal tax credit for scholarship donations from 2027'), { label: 'Expand it: $10bn a year in scholarship credits', a: -10, e: 0.4, s: 0.4, grp: { fam: 0.6 }, pro: ['School choice advocates', 'Catholic schools'], con: ['Teachers unions'] }] },
    ],
  },
  // ================================================================ housing
  {
    id: 'usHousing', name: 'Housing Supply', cat: 'Housing and Planning', icon: '🏗️', issue: 'housing', desc: 'The country is short about 4 million homes.', ln: 'spend:housing',
    measures: [
      { id: 'lihtc', label: 'Low-Income Housing Tax Credit', cur: 0, options: [now('Expanded 12% in 2025'), { label: 'Double it: 2 million affordable homes', a: -12, j: 15, e: -0.3, grp: { rnt: 1.4, low: 1, yng: 0.6 }, x: { 'rent.afford': 2 }, pro: ['Homebuilders', 'Housing advocates'] }] },
      { id: 'zoning', label: 'Zoning', cur: 0, options: [now('Set locally'), { label: 'Tie transportation grants to zoning reform (YIMBY)', a: 0, j: 6, e: 0.1, grp: { rnt: 0.8, yng: 0.8 }, x: { 'rent.afford': 1.5 }, pro: ['YIMBY groups', 'Economists'], con: ['Suburban homeowners'] }] },
      { id: 'firstHome', label: 'First-time buyers', cur: 0, options: [now('No federal down-payment help'), { label: '$25,000 down-payment assistance', a: -20, i: 0.04, e: -0.2, grp: { yng: 1.6, fam: 0.6 }, x: { 'home.own': 1 }, pro: ['Realtors', 'Moderate Democrats'], con: ['Economists'] }, { label: 'Open federal land for new homes', a: 1, j: 4, e: 0.3, grp: { yng: 0.6, reg: 0.3 }, pro: ['Homebuilders', 'Western Republicans'], con: ['Environmental groups'] }] },
      { id: 'investors', label: 'Corporate landlords', cur: 0, options: [now('No limits'), { label: 'Ban large investors from buying single-family homes', a: 0, e: -0.3, grp: { yng: 0.6, rnt: 0.4 }, pro: ['Progressive Caucus', 'National Populist Republicans'], con: ['Wall Street'] }] },
    ],
  },
  {
    id: 'usRent', name: 'Rental Assistance And Homelessness', cat: 'Housing and Planning', icon: '🔐', issue: 'housing', desc: 'Section 8 vouchers reach one in four eligible families.', ln: 'spend:housing',
    measures: [
      { id: 'vouchers', label: 'Housing Choice Vouchers', cur: 0, options: [now('About 2.3 million vouchers'), { label: 'Vouchers for every eligible family', a: -60, j: 4, e: -0.6, grp: { rnt: 2.4, low: 2 }, x: { 'rent.afford': 3 }, pro: ['Housing advocates', 'Progressive Caucus'], con: ['Fiscal Hawks'] }, { label: 'Two-year time limits for able-bodied adults', a: 6, e: 0.4, grp: { rnt: -1, low: -0.8 }, pro: ['Freedom Caucus'], con: ['Housing advocates'] }] },
      { id: 'homeless', label: 'Homelessness', cur: 0, options: [now('Housing First grants'), { label: 'Fund treatment-first programs and allow encampment bans', a: -2, s: 0.4, e: 0.2, grp: {}, pro: ['Law enforcement groups', 'The President'], con: ['Housing advocates'] }] },
    ],
  },
  // ================================================================ workers and the economy
  {
    id: 'usWages', name: 'Minimum Wage And Overtime', cat: 'Workplace and Public Sector', icon: '⚒️', issue: 'economy', desc: 'The federal minimum wage has been $7.25 an hour since 2009.',
    measures: [
      { id: 'min', label: 'Federal minimum wage', cur: 0, options: [now('$7.25 an hour'), { label: '$17 by 2030', a: 2, j: -8, w: 0.12, i: 0.08, e: -0.6, grp: { low: 2.2, wk: 1, biz: -1.2, yng: 0.8 }, pro: ['Unions', 'Progressive Caucus', 'DSA'], con: ['Chamber of Commerce', 'Restaurant Association'] }, { label: '$12, indexed to inflation', a: 1, j: -3, w: 0.06, i: 0.04, e: -0.3, grp: { low: 1.4, wk: 0.6, biz: -0.6 }, pro: ['Moderate Democrats', 'Moderate Republicans'], con: ['Restaurant Association'] }] },
      { id: 'overtime', label: 'Overtime threshold', cur: 0, options: [now('$35,568 a year'), { label: 'Raise it to $58,656', a: 0, w: 0.03, e: -0.3, grp: { wk: 0.8, biz: -0.5 }, pro: ['Unions'], con: ['Small business groups'] }] },
    ],
  },
  {
    id: 'usUnions', name: 'Labor Unions', cat: 'Workplace and Public Sector', icon: '✊', issue: 'economy', desc: 'About 10% of workers belong to a union.',
    measures: [
      { id: 'pro', label: 'The PRO Act', cur: 0, options: [now('Not law'), { label: 'Pass the PRO Act: override right-to-work laws, penalize union-busting', w: 0.08, e: -0.7, grp: { wk: 1.6, biz: -1.4 }, pro: ['AFL-CIO', 'Teamsters', 'Progressive Caucus'], con: ['Chamber of Commerce', 'Right-to-work states'] }, { label: 'National right-to-work law', w: -0.04, e: 0.7, grp: { wk: -1, biz: 1 }, pro: ['National Right to Work Committee', 'Club for Growth'], con: ['AFL-CIO', 'Teamsters'] }] },
      { id: 'federal', label: 'Federal workforce', cur: 0, options: [now('Collective bargaining curtailed by executive order'), { label: 'Restore bargaining rights and civil service protections', a: -1, e: -0.3, grp: { wk: 0.6 }, pro: ['Federal employee unions'], con: ['Freedom Caucus'] }, { label: 'Make Schedule F law: political appointees can be fired at will', a: 2, e: 0.4, s: 0.2, pro: ['The President', 'Freedom Caucus'], con: ['Federal employee unions', 'Good-government groups'] }] },
    ],
  },
  {
    id: 'usTech', name: 'Technology And AI', cat: 'Workplace and Public Sector', icon: '🤖', issue: 'economy', desc: 'Artificial intelligence, Big Tech, privacy and children online.',
    measures: [
      { id: 'ai', label: 'Artificial intelligence', cur: 0, options: [now('No federal AI law; states regulate'), { label: 'Federal AI safety standards and testing', a: -1, e: -0.2, grp: {}, pro: ['AI safety advocates', 'Moderate Democrats'], con: ['Tech Sector'] }, { label: 'Pre-empt state AI laws for ten years', a: 0, g: 0.02, e: 0.4, grp: { biz: 0.4 }, pro: ['Tech Sector'], con: ['State attorneys general', 'AI safety advocates'] }] },
      { id: 'kids', label: 'Children online', cur: 0, options: [now('COPPA (1998)'), { label: 'Kids Online Safety Act', s: 0.1, grp: { fam: 0.8 }, pro: ['Parents groups'], con: ['Tech Sector', 'Civil Libertarians'] }] },
      { id: 'chips', label: 'Semiconductors', cur: 0, options: [now('CHIPS Act grants'), { label: 'A second CHIPS Act: $50bn more', a: -10, g: 0.03, j: 6, e: -0.1, grp: { wk: 0.4 }, pro: ['Tech Sector', 'China hawks'], con: ['Fiscal Hawks'] }] },
    ],
  },
  // ================================================================ energy and environment
  {
    id: 'usCleanEnergy', name: 'Energy And Climate', cat: 'Energy and Environment', icon: '⚡', issue: 'climate', desc: 'Most clean-energy tax credits were ended in 2025; the US has left the Paris Agreement.', ln: 'spend:environment',
    measures: [
      { id: 'credits', label: 'Clean energy tax credits', cur: 0, options: [now('Wind and solar credits ending 2027'), { label: 'Restore the Inflation Reduction Act credits', a: -45, j: 14, i: -0.05, e: -0.6, grp: { wk: 0.4, yng: 0.8 }, x: { 'env.emit': -6 }, pro: ['League of Conservation Voters', 'Clean energy industry'], con: ['Fiscal Hawks', 'Oil and gas industry'] }] },
      { id: 'drill', label: 'Oil and gas', cur: 0, options: [now('Expanded federal leasing'), { label: 'Ban new drilling on federal lands', a: -2, j: -4, e: -0.5, grp: { reg: -0.8 }, x: { 'env.emit': -2 }, pro: ['Environmental groups'], con: ['Oil and gas industry', 'Western Republicans'] }, { label: 'Open ANWR and the whole offshore shelf', a: 4, j: 5, e: 0.6, grp: { reg: 0.6, biz: 0.4 }, x: { 'env.emit': 2 }, pro: ['Oil and gas industry'], con: ['Environmental groups'] }] },
      { id: 'target', label: 'Climate target', cur: 0, options: [now('None (left the Paris Agreement)'), { label: 'Net zero by 2050 in law, rejoin Paris', a: -5, e: -0.6, grp: { yng: 1 }, x: { 'env.emit': -4 }, pro: ['Environmental groups', 'Progressive Caucus'], con: ['Oil and gas industry'] }, { label: 'Green New Deal', a: -400, j: 40, i: 0.2, e: -1, grp: { yng: 1.6, wk: 0.6, biz: -0.8 }, x: { 'env.emit': -10 }, pro: ['DSA', 'Sunrise Movement'], con: ['Chamber of Commerce', 'Blue Dog Democrats'] }] },
      { id: 'permits', label: 'Permitting', cur: 0, options: [now('Years of review under NEPA'), { label: 'Permitting reform: two-year limit on reviews, faster transmission', a: 0, g: 0.03, j: 5, e: 0.2, grp: { biz: 0.5 }, pro: ['Clean energy industry', 'Oil and gas industry', 'Economists'], con: ['Environmental groups'] }] },
    ],
  },
  {
    id: 'usNuclear', name: 'Nuclear Power And The Grid', cat: 'Energy and Environment', icon: '☢️', issue: 'climate', desc: 'Reactors, the electric grid and power for data centers.', ln: 'spend:environment',
    measures: [
      { id: 'nuke', label: 'Nuclear power', cur: 0, options: [now('Loan guarantees and production credits'), { label: 'Fund 20 new reactors by 2035', a: -8, j: 8, e: 0.1, x: { 'env.emit': -2 }, pro: ['Nuclear industry', 'Moderate Republicans'], con: ['Fiscal Hawks'] }] },
      { id: 'grid', label: 'Transmission', cur: 0, options: [now('States approve lines'), { label: 'Federal siting authority for interstate lines', a: -2, g: 0.02, j: 4, e: -0.1, pro: ['Clean energy industry', 'Economists'], con: ['Rural landowners'] }] },
    ],
  },
  // ================================================================ infrastructure
  {
    id: 'usHighways', name: 'Highways, Transit And Rail', cat: 'Transport and Roads', icon: '🛣️', issue: 'transport', desc: 'The surface transportation law expires in 2026; the Highway Trust Fund runs short.', ln: 'spend:transport',
    measures: [
      { id: 'reauth', label: 'Highway and transit funding', cur: 0, options: [now('The 2021 levels, expiring September 2026'), { label: 'Five-year reauthorization at $600bn', a: -25, j: 18, g: 0.04, e: -0.2, grp: { wk: 0.6, reg: 0.4 }, x: { 'inf.score': 2 }, pro: ['Building trades', 'Chamber of Commerce'], con: ['Fiscal Hawks'] }, { label: 'Cut transit and send highway money to the states', a: 8, j: -4, e: 0.4, grp: { reg: 0.3 }, pro: ['Freedom Caucus'], con: ['Transit agencies', 'Big-city mayors'] }] },
      { id: 'gas', label: 'Federal gas tax (18.4 cents)', cur: 0, options: [now('Unchanged since 1993'), { label: 'Index it to inflation', a: 15, i: 0.03, e: 0.05, grp: { reg: -0.4, wk: -0.3 }, pro: ['Economists', 'Building trades'], con: ['Americans for Tax Reform'] }, { label: 'Gas tax holiday for a year', a: -24, i: -0.05, e: 0.1, grp: { wk: 0.6, reg: 0.4 }, pro: ['Populists in both parties'], con: ['Economists'] }] },
      { id: 'rail', label: 'Passenger rail', cur: 0, options: [now('Amtrak grants'), { label: 'High-speed rail corridors: $20bn a year', a: -20, j: 10, e: -0.4, grp: { yng: 0.4 }, pro: ['Transit advocates', 'Progressive Caucus'], con: ['Fiscal Hawks'] }] },
    ],
  },
  {
    id: 'usAviation', name: 'Air Travel And Broadband', cat: 'Transport and Roads', icon: '✈️', issue: 'transport', desc: 'Air traffic control, the FAA and rural internet.', ln: 'spend:transport',
    measures: [
      { id: 'atc', label: 'Air traffic control', cur: 0, options: [now('Old equipment, controller shortages'), { label: '$31bn to modernize air traffic control', a: -6, j: 3, e: 0, grp: { biz: 0.4 }, pro: ['Airlines', 'Pilots union'] }] },
      { id: 'broadband', label: 'Rural broadband', cur: 0, options: [now('$42bn BEAD program'), { label: 'Add $20bn and allow satellite internet', a: -4, j: 3, grp: { reg: 1 }, pro: ['Farm Bureau', 'Rural members'] }] },
    ],
  },
  // ================================================================ justice
  {
    id: 'usPolicing', name: 'Policing And Crime', cat: 'Police and Justice', icon: '🚔', issue: 'crime', desc: 'Federal grants to local police, the FBI and federal sentencing.', ln: 'spend:justice',
    measures: [
      { id: 'cops', label: 'Police grants', cur: 0, options: [now('COPS and Byrne grants'), { label: 'Fund 100,000 more officers', a: -10, j: 10, e: 0.2, s: 0.5, grp: { fam: 0.4 }, x: { 'cr.rate': -2 }, pro: ['Fraternal Order of Police', 'Moderate Democrats'], con: ['Civil rights groups'] }, { label: 'George Floyd Justice in Policing Act', a: -1, s: -0.6, grp: {}, pro: ['Congressional Black Caucus', 'Civil rights groups'], con: ['Fraternal Order of Police'] }] },
      { id: 'fentanyl', label: 'Fentanyl', cur: 0, options: [now('Fentanyl analogues permanently Schedule I'), { label: 'Mandatory minimums for fentanyl dealing', a: -1, s: 0.5, x: { 'cr.rate': -1 }, pro: ['Law enforcement groups'], con: ['Civil Libertarians'] }, { label: 'Treatment on demand: $10bn a year', a: -10, j: 4, e: -0.3, s: -0.3, x: { 'cr.rate': -1 }, pro: ['Public health advocates'], con: ['Fiscal Hawks'] }] },
      { id: 'sentencing', label: 'Sentencing', cur: 0, options: [now('First Step Act'), { label: 'Second Step Act: end the crack-powder disparity', a: 0.5, s: -0.4, pro: ['Civil rights groups', 'Libertarians'], con: ['Law enforcement groups'] }] },
      { id: 'marijuana', label: 'Marijuana', cur: 0, options: [now('Federally illegal, legal in 24 states'), { label: 'Reschedule to Schedule III', a: 1, s: -0.2, pro: ['Cannabis industry', 'Moderate Republicans'], con: ['Social conservatives'] }, { label: 'End federal prohibition', a: 4, s: -0.6, grp: { yng: 0.8 }, pro: ['Libertarians', 'Progressive Caucus'], con: ['Social conservatives'] }] },
    ],
  },
  // ================================================================ immigration
  {
    id: 'usBorder', name: 'The Border', cat: 'Immigration', icon: '🛂', issue: 'immigration', desc: 'Border Patrol, the wall and asylum at the southern border.', ln: 'spend:justice',
    measures: [
      { id: 'wall', label: 'Border wall', cur: 0, options: [now('$46bn appropriated in 2025'), { label: 'Halt wall construction and redirect the money to technology', a: 5, e: -0.2, s: -0.5, pro: ['Progressive Caucus'], con: ['The President', 'Border-state Republicans'] }] },
      { id: 'asylum', label: 'Asylum', cur: 0, options: [now('Asylum largely closed by executive order'), { label: 'Hire 100 new immigration judges and restore asylum processing', a: -3, s: -0.5, grp: {}, pro: ['Immigrant advocates', 'Moderate Democrats'], con: ['National Populist Republicans'] }, { label: 'Write the asylum shutdown into law', a: 1, s: 0.7, pro: ['National Populist Republicans', 'The President'], con: ['Immigrant advocates'] }] },
      { id: 'agents', label: 'Border Patrol', cur: 0, options: [now('About 20,000 agents'), { label: 'Hire 3,000 more agents', a: -2, j: 1, s: 0.4, pro: ['Border Patrol union', 'Moderate Democrats', 'Republicans'] }] },
    ],
  },
  {
    id: 'usImmigrationReform', name: 'Immigration Reform', cat: 'Immigration', icon: '🗽', issue: 'immigration', desc: 'About 11 million people live in the US without legal status. ICE was funded for mass deportation in 2025.', ln: 'spend:justice',
    measures: [
      { id: 'dreamers', label: 'Dreamers', cur: 0, options: [now('DACA in court; no path to citizenship'), { label: 'The Dream Act: citizenship for those brought as children', a: 2, j: 3, s: -0.5, grp: { yng: 0.6 }, pro: ['Immigrant advocates', 'Chamber of Commerce'], con: ['National Populist Republicans'] }, { label: 'End DACA', a: -1, j: -3, s: 0.6, grp: { yng: -0.4 }, pro: ['National Populist Republicans'], con: ['Immigrant advocates', 'Chamber of Commerce'] }] },
      { id: 'deport', label: 'Deportations', cur: 0, options: [now('ICE funded for one million removals a year'), { label: 'Cut ICE funding and end workplace raids', a: 15, j: 4, s: -0.7, pro: ['Immigrant advocates', 'DSA'], con: ['The President', 'Border-state Republicans'] }, { label: 'Mandatory E-Verify for every employer', a: 0, j: -6, s: 0.5, grp: { biz: -0.6 }, pro: ['Immigration restrictionists'], con: ['Farm Bureau', 'Chamber of Commerce'] }] },
      { id: 'visas', label: 'Legal immigration', cur: 0, options: [now('H-1B lottery; $100,000 fee on new H-1B visas'), { label: 'More work visas for farms and building', a: 3, g: 0.05, j: 8, e: 0.2, s: -0.2, grp: { biz: 0.6, reg: 0.4 }, pro: ['Farm Bureau', 'Homebuilders'], con: ['Immigration restrictionists'] }, { label: 'Cut legal immigration by half', a: -4, g: -0.08, j: -8, s: 0.7, grp: { biz: -0.6 }, pro: ['Immigration restrictionists'], con: ['Chamber of Commerce', 'Tech Sector'] }] },
    ],
  },
  // ================================================================ defense
  {
    id: 'usDefense', name: 'Defense', cat: 'Defense and Veterans', icon: '🎖️', issue: 'defence', desc: 'The Pentagon’s budget, the Golden Dome and the military abroad.', ln: 'spend:other',
    measures: [
      { id: 'topline', label: 'Defense budget', cur: 0, options: [now('About $900bn, plus $150bn from the 2025 law'), { label: 'A $1 trillion budget', a: -60, j: 10, e: 0.3, s: 0.2, grp: { reg: 0.4 }, pro: ['Defense hawks', 'Defense contractors'], con: ['Fiscal Hawks', 'Progressive Caucus'] }, { label: 'Cut 10% and audit the Pentagon', a: 85, j: -10, e: -0.3, s: -0.2, pro: ['Progressive Caucus', 'Libertarians'], con: ['Defense hawks'] }] },
      { id: 'ukraine', label: 'Ukraine', cur: 0, options: [now('No new aid appropriated'), { label: '$40bn in military aid', a: -40, e: 0, s: -0.1, pro: ['Defense hawks', 'Moderate Democrats'], con: ['National Populist Republicans'] }] },
      { id: 'dome', label: 'Missile defense', cur: 0, options: [now('Golden Dome: $25bn down payment'), { label: 'Fully fund the Golden Dome ($175bn)', a: -25, j: 4, e: 0.2, pro: ['The President', 'Defense contractors'], con: ['Fiscal Hawks'] }] },
    ],
  },
  {
    id: 'usVeterans', name: 'Veterans', cat: 'Defense and Veterans', icon: '🇺🇸', issue: 'defence', desc: 'VA health care for 9 million veterans and disability benefits.', ln: 'spend:other',
    measures: [
      { id: 'va', label: 'VA health care', cur: 0, options: [now('VA hospitals and the Community Care program'), { label: 'Let any veteran see a private doctor at VA expense', a: -18, e: 0.4, grp: { ret: 0.4 }, pro: ['Concerned Veterans for America'], con: ['VA employees union'] }, { label: 'Hire 20,000 VA clinicians', a: -6, j: 4, e: -0.2, grp: { ret: 0.4 }, pro: ['Veterans of Foreign Wars', 'Unions'] }] },
      { id: 'burn', label: 'Toxic exposure', cur: 0, options: [now('The PACT Act'), { label: 'Extend PACT Act coverage to more conditions', a: -4, grp: { ret: 0.5 }, pro: ['Veterans of Foreign Wars'] }] },
    ],
  },
  // ================================================================ guns and social issues
  {
    id: 'usGuns', name: 'Guns', cat: 'Guns and Social Issues', icon: '🔫', issue: 'crime', desc: 'The Second Amendment, background checks and the 2022 Bipartisan Safer Communities Act.',
    measures: [
      { id: 'checks', label: 'Background checks', cur: 0, options: [now('Licensed dealers only'), { label: 'Universal background checks', s: -0.6, x: { 'cr.rate': -0.5 }, pro: ['Everytown', 'Moms Demand Action', 'Moderate Democrats'], con: ['NRA', 'Gun Owners of America'] }] },
      { id: 'assault', label: 'Semi-automatic rifles', cur: 0, options: [now('Legal; banned in 10 states'), { label: 'Ban assault weapons and high-capacity magazines', s: -0.9, grp: { reg: -0.6 }, pro: ['Everytown', 'Progressive Caucus'], con: ['NRA', 'Gun Owners of America'] }, { label: 'Raise the purchase age to 21', s: -0.3, pro: ['Moderate Republicans', 'Moms Demand Action'], con: ['NRA'] }] },
      { id: 'carry', label: 'Concealed carry', cur: 0, options: [now('Set by each state'), { label: 'National concealed carry reciprocity', s: 0.8, grp: { reg: 0.6 }, pro: ['NRA', 'Gun Owners of America'], con: ['Big-city police chiefs', 'Everytown'] }] },
      { id: 'redflag', label: 'Red flag laws', cur: 0, options: [now('Grants to states with red flag laws'), { label: 'A national red flag law', s: -0.4, x: { 'cr.rate': -0.3 }, pro: ['Moms Demand Action'], con: ['NRA'] }] },
    ],
  },
  {
    id: 'usCivilRights', name: 'Civil Rights', cat: 'Guns and Social Issues', icon: '⚖️', issue: 'welfare', desc: 'Discrimination law, transgender policy and religious liberty.',
    measures: [
      { id: 'equality', label: 'The Equality Act', cur: 0, options: [now('Not law'), { label: 'Add sexual orientation and gender identity to civil rights law', s: -0.8, grp: { yng: 0.8 }, pro: ['Human Rights Campaign', 'Progressive Caucus'], con: ['Religious liberty groups'] }] },
      { id: 'sports', label: 'School sports', cur: 0, options: [now('Executive order bars transgender girls from girls’ sports'), { label: 'Write the ban into Title IX', s: 0.7, pro: ['Family-values conservatives'], con: ['Human Rights Campaign'] }] },
      { id: 'dei', label: 'Diversity programs', cur: 0, options: [now('Federal DEI programs ended by executive order'), { label: 'Ban DEI at every federally funded college', s: 0.6, e: 0.1, pro: ['National Populist Republicans'], con: ['Universities', 'Civil rights groups'] }, { label: 'Restore federal diversity programs', s: -0.5, pro: ['Civil rights groups'], con: ['National Populist Republicans'] }] },
    ],
  },
  // ================================================================ farms
  {
    id: 'usFarmBill', name: 'The Farm Bill', cat: 'Rural America', icon: '🌾', issue: 'economy', desc: 'Crop insurance, commodity payments, conservation and rural development.', ln: 'spend:regional',
    measures: [
      { id: 'safety', label: 'Farm safety net', cur: 0, options: [now('Reference prices raised 10–20% in 2025'), { label: 'Tariff relief payments to farmers ($20bn)', a: -20, e: -0.05, grp: { reg: 1.6 }, pro: ['Farm Bureau', 'Rural members'], con: ['Fiscal Hawks'] }, { label: 'Cap payments to the largest farms', a: 4, e: -0.2, grp: { reg: -0.4 }, pro: ['Fiscal Hawks', 'Progressive Caucus'], con: ['Farm Bureau'] }] },
      { id: 'sugar', label: 'Sugar and dairy programs', cur: 0, options: [now('Price supports and import quotas'), { label: 'End sugar import quotas', a: 0, i: -0.02, e: 0.3, grp: { fam: 0.2 }, pro: ['Economists', 'Candy makers'], con: ['Sugar growers'] }] },
      { id: 'rural', label: 'Rural development', cur: 0, options: [now('USDA rural grants'), { label: 'A $5bn rural jobs and broadband fund', a: -5, j: 4, grp: { reg: 1.2 }, pro: ['Rural members'] }] },
    ],
  },
  // ================================================================ democracy
  {
    id: 'usElections', name: 'Elections', cat: 'Democracy and Integrity', icon: '🗳️', issue: 'economy', desc: 'Voter ID, mail voting, redistricting and the census.',
    measures: [
      { id: 'save', label: 'Proof of citizenship to register', cur: 0, options: [now('Sworn statement'), { label: 'The SAVE Act: documentary proof of citizenship', s: 0.6, grp: { yng: -0.3 }, pro: ['The President', 'Election integrity groups'], con: ['Voting rights groups', 'Election officials'] }] },
      { id: 'vra', label: 'Voting rights', cur: 0, options: [now('Preclearance struck down (2013)'), { label: 'John Lewis Voting Rights Advancement Act', s: -0.6, pro: ['Civil rights groups', 'Congressional Black Caucus'], con: ['Republican secretaries of state'] }] },
      { id: 'maps', label: 'Redistricting', cur: 0, options: [now('Drawn by state legislatures; mid-decade redraws in 2025'), { label: 'Ban partisan gerrymandering: independent commissions', s: -0.2, pro: ['Good-government groups', 'Moderate Democrats'], con: ['State legislators'] }] },
      { id: 'mail', label: 'Mail voting', cur: 0, options: [now('Set by the states'), { label: 'Ban mail ballots arriving after Election Day', s: 0.4, pro: ['Election integrity groups'], con: ['Election officials', 'Veterans abroad'] }, { label: 'No-excuse mail voting everywhere', s: -0.4, grp: { ret: 0.3 }, pro: ['Voting rights groups'], con: ['Election integrity groups'] }] },
    ],
  },
  {
    id: 'usEthics', name: 'Ethics And Campaign Money', cat: 'Democracy and Integrity', icon: '🏛️', issue: 'economy', desc: 'Stock trading by members of Congress, dark money and the Supreme Court.',
    measures: [
      { id: 'stocks', label: 'Stock trading in Congress', cur: 0, options: [now('Allowed, with 45-day disclosure'), { label: 'Ban members and spouses from trading stocks', s: 0, e: 0, pro: ['Good-government groups', 'Populists in both parties'], con: ['Leadership in both parties'] }] },
      { id: 'citizens', label: 'Campaign finance', cur: 0, options: [now('Super PACs raise without limit (Citizens United)'), { label: 'Disclose every donor over $10,000 (DISCLOSE Act)', e: -0.2, pro: ['Good-government groups', 'Progressive Caucus'], con: ['Club for Growth', 'Chamber of Commerce'] }] },
      { id: 'court', label: 'The Supreme Court', cur: 0, options: [now('Nine justices, life tenure'), { label: '18-year term limits and a binding ethics code', s: -0.4, pro: ['Progressive Caucus', 'Good-government groups'], con: ['Federalist Society'] }, { label: 'Expand the Court to 13 justices', s: -0.8, pro: ['DSA', 'Progressive Caucus'], con: ['Federalist Society', 'Moderate Democrats'] }] },
      { id: 'dc', label: 'DC statehood', cur: 0, options: [now('The District has no vote in Congress'), { label: 'Admit Washington, Douglass Commonwealth as the 51st state', s: -0.6, pro: ['Progressive Caucus', 'DC residents'], con: ['Republicans'] }] },
    ],
  },
];

export const US_TEMPLATES: { id: string; name: string; icon: string; desc: string; picks: Record<string, Record<string, number>> }[] = [
  { id: 'usCostOfLiving', name: 'Lower Costs For Families', icon: '🛒', desc: 'Extend the health care subsidies, a bigger Child Tax Credit and cheaper insulin.', picks: { usAca: { subsidies: 1 }, usChildCredit: { ctc: 1 }, usMedicare: { drugs: 1 } } },
  { id: 'usMiddleClass', name: 'Middle-Class Tax Cut', icon: '💵', desc: 'Cut taxes for working families, paid for by the top rate.', picks: { usIncomeTax: { middle: 2, top: 1 } } },
  { id: 'usBorderBill', name: 'Secure The Border', icon: '🛂', desc: 'More agents, the asylum shutdown in law and mandatory E-Verify.', picks: { usBorder: { asylum: 2, agents: 1 }, usImmigrationReform: { deport: 2 } } },
  { id: 'usHousingBill', name: 'Build More Homes', icon: '🏗️', desc: 'Double the housing tax credit, zoning reform and down-payment help.', picks: { usHousing: { lihtc: 1, zoning: 1, firstHome: 1 } } },
  { id: 'usSocSec', name: 'Save Social Security', icon: '🧓', desc: 'Lift the payroll cap and boost the minimum benefit.', picks: { usSocialSecurity: { solvency: 1, benefits: 1 } } },
  { id: 'usGunSafety', name: 'Gun Safety', icon: '🔫', desc: 'Universal background checks and a national red flag law.', picks: { usGuns: { checks: 1, redflag: 1 } } },
  { id: 'usWorkers', name: 'Raise The Wage', icon: '⚒️', desc: 'A $17 minimum wage and the PRO Act.', picks: { usWages: { min: 1 }, usUnions: { pro: 1 } } },
  { id: 'usEnergyDom', name: 'Energy Dominance', icon: '🛢️', desc: 'Drill on federal land, permitting reform and new reactors.', picks: { usCleanEnergy: { drill: 2, permits: 1 }, usNuclear: { nuke: 1 } } },
  { id: 'usClimate', name: 'Clean Energy Jobs', icon: '⚡', desc: 'Restore the clean energy credits and federal transmission siting.', picks: { usCleanEnergy: { credits: 1 }, usNuclear: { grid: 1 } } },
  { id: 'usStockBan', name: 'Clean Up Congress', icon: '🏛️', desc: 'Ban stock trading by members and disclose the dark money.', picks: { usEthics: { stocks: 1, citizens: 1 } } },
];
