// The policy catalogue: federal Australian policies the player (and the AI parties) can
// legislate. Each policy has measures; each measure has options, one of which is the law
// as it stands. Options carry a costing ($bn a year, + revenue / − cost), economic effects,
// effects on voter groups and on the statistics, and who likes or dislikes them.
//
// Effect keys: a annual $bn · g GDP growth (pts) · j jobs (thousands) · i inflation (pts)
// w wages growth (pts) · e/s economic and social lean (−1 left/progressive … +1 right/conservative)
// grp voter groups · x statistics (level change, or a yearly flow for emissions and renewables)
// set settings changed (number = set to; ['add', n] = change by; ['pct', n] = change by n%)

export type GroupKey = 'wk' | 'fam' | 'ret' | 'biz' | 'yng' | 'reg' | 'rnt' | 'low';
export interface CatFx {
  a?: number;
  g?: number;
  j?: number;
  /** of those jobs (thousands), how many the program pays for directly (public servants, teachers, care workers, crews on public projects) */
  jd?: number;
  i?: number;
  w?: number;
  e?: number;
  s?: number;
  grp?: Partial<Record<GroupKey, number>>;
  x?: Record<string, number>;
  set?: Record<string, number | ['add' | 'pct', number]>;
  pro?: string[];
  con?: string[];
  /** budget line for this option's money */
  ln?: string;
}
export interface CatOption extends CatFx {
  label: string;
}
export interface CatMeasure {
  id: string;
  label: string;
  help?: string;
  /** index of the option that is current law */
  cur: number;
  options: CatOption[];
  ln?: string;
}
export interface CatPolicy {
  id: string;
  name: string;
  cat: string;
  icon: string;
  desc: string;
  issue: string;
  measures: CatMeasure[];
  ln?: string;
}

const now = (label: string): CatOption => ({ label });

export const CATALOGUE: CatPolicy[] = [
  // ================================================================ social services
  {
    id: 'jobseekerReform', name: 'Income Support Reform', cat: 'Social Services', icon: '🤝', issue: 'welfare', desc: 'Change the rate and rules for JobSeeker and Youth Allowance.', ln: 'spend:social',
    measures: [
      { id: 'rate', label: 'JobSeeker rate', cur: 0, options: [now('Keep the current rate (about $790 a fortnight)'), { label: 'Raise it by $100 a fortnight', a: -5.5, g: 0.04, j: 4, i: 0.03, e: -0.35, grp: { low: 2.2, yng: 0.6 }, x: { 'pov.rate': -0.5 }, set: { 'w.js': ['add', 100] }, pro: ['Welfare Advocates', 'Labor Left', 'Greens'], con: ['Fiscal Hawks'] }, { label: 'Lift it to 90% of the Age Pension', a: -12, g: 0.08, j: 7, i: 0.06, e: -0.6, grp: { low: 3.5, yng: 1 }, x: { 'pov.rate': -1.2, 'pov.child': -0.8 }, set: { 'w.js': ['add', 270] }, pro: ['Welfare Advocates', 'Greens', 'Economists'], con: ['Fiscal Hawks', 'Conservatives'] }, { label: 'Cut it by $50 a fortnight', a: 2.8, g: -0.02, j: -2, e: 0.4, grp: { low: -1.6 }, x: { 'pov.rate': 0.3 }, set: { 'w.js': ['add', -50] }, pro: ['Fiscal Hawks'], con: ['Welfare Advocates', 'Labor Left', 'Greens'] }] },
      { id: 'obligations', label: 'Mutual obligations', cur: 0, options: [now('Workforce Australia points system'), { label: 'Simplify and remove automatic payment suspensions', a: -0.3, e: -0.2, grp: { low: 0.6 }, x: { 'pov.rate': -0.1 }, pro: ['Welfare Advocates', 'Unions'], con: ['Conservatives'] }, { label: 'Tougher Work for the Dole', a: 0.4, j: 2, e: 0.3, s: 0.2, grp: { low: -0.6 }, pro: ['Conservatives', 'One Nation'], con: ['Welfare Advocates', 'Greens'] }] },
      { id: 'youth', label: 'Youth Allowance', cur: 0, options: [now('Current rate'), { label: 'Raise by $60 a fortnight', a: -1.1, e: -0.2, grp: { yng: 1.2, low: 0.4 }, x: { 'ed.uni': 15 }, pro: ['Young Voters', 'Educators'] }, { label: 'Lower the age of independence to 18', a: -1.8, e: -0.25, grp: { yng: 1.6, fam: 0.3 }, x: { 'ed.uni': 25 }, pro: ['Young Voters', 'Greens'] }] },
    ],
  },
  {
    id: 'pensions', name: 'Pensions And Retirement', cat: 'Social Services', icon: '👵', issue: 'welfare', desc: 'The Age Pension, the pension age, deeming and the work bonus.', ln: 'spend:social',
    measures: [
      { id: 'rate', label: 'Age Pension rate', cur: 0, options: [now('Current rate, indexed twice a year'), { label: 'Raise by $40 a fortnight', a: -5.6, i: 0.03, e: -0.2, grp: { ret: 2.2, low: 0.5 }, x: { 'pov.retiree': -1.2 }, set: { 'w.pen': ['add', 40] }, pro: ['Retirees', 'Welfare Advocates'] }, { label: 'Tighter assets test for wealthy pensioners', a: 2.5, e: 0.15, grp: { ret: -1.4 }, x: { 'pov.retiree': 0.2 }, pro: ['Fiscal Hawks', 'Economists'], con: ['Retirees'] }] },
      { id: 'age', label: 'Pension age', cur: 0, options: [now('67'), { label: 'Raise to 70 by 2035', a: 5.2, j: 25, e: 0.4, grp: { ret: -1.5, wk: -0.8 }, set: { 'w.penAge': ['add', 3] }, x: { 'jobs.partic': 0.6 }, pro: ['Fiscal Hawks'], con: ['Unions', 'Retirees', 'Labor Left'] }, { label: 'Earlier pension for manual workers at 65', a: -1.6, j: -6, e: -0.3, grp: { wk: 1, ret: 0.6 }, pro: ['Unions', 'Labor Left'], con: ['Fiscal Hawks'] }] },
      { id: 'workBonus', label: 'Pensioner work bonus', cur: 0, options: [now('$300 a fortnight before the pension is reduced'), { label: 'Double it to $600', a: -0.4, j: 8, e: 0.1, grp: { ret: 0.8 }, x: { 'jobs.partic': 0.2 }, pro: ['Retirees', 'Small Business'] }, { label: 'Let pensioners work without any reduction', a: -1.2, j: 18, e: 0.2, grp: { ret: 1.4 }, x: { 'jobs.partic': 0.4 }, pro: ['Retirees', 'Small Business', 'Conservatives'], con: ['Fiscal Hawks'] }] },
      { id: 'deeming', label: 'Deeming rates', cur: 0, options: [now('Deeming rates rise with interest rates'), { label: 'Freeze deeming rates for 3 years', a: -0.6, grp: { ret: 0.8 }, pro: ['Retirees'] }] },
    ],
  },
  {
    id: 'families', name: 'Family Support', cat: 'Social Services', icon: '👨‍👩‍👧', issue: 'welfare', desc: 'Family Tax Benefit, Paid Parental Leave and a child payment.', ln: 'spend:social',
    measures: [
      { id: 'ftb', label: 'Family Tax Benefit', cur: 0, options: [now('Current rates'), { label: 'Raise Part A by $30 a fortnight per child', a: -2.4, i: 0.02, e: -0.25, grp: { fam: 1.8, low: 0.8 }, x: { 'pov.child': -1 }, set: { 'w.ftb': ['add', 30] }, pro: ['Welfare Advocates', 'Labor Left'] }, { label: 'Tighten the income test', a: 1.5, e: 0.25, grp: { fam: -1 }, x: { 'pov.child': 0.3 }, pro: ['Fiscal Hawks'], con: ['Welfare Advocates'] }] },
      { id: 'ppl', label: 'Paid Parental Leave', cur: 0, options: [now('26 weeks at the minimum wage by 2026'), { label: 'Extend to 52 weeks', a: -3.2, j: 6, e: -0.3, s: -0.2, grp: { fam: 1.6, yng: 0.6, wk: 0.4 }, x: { 'jobs.partic': 0.3 }, set: { ppl: ['add', 26] }, pro: ['Social Progressives', 'Unions', 'Greens'], con: ['Fiscal Hawks'] }, { label: 'Pay it at the parent’s wage, up to $100k', a: -2.6, j: 5, e: -0.15, grp: { fam: 1.2, wk: 0.4 }, x: { 'jobs.partic': 0.25 }, pro: ['Social Progressives', 'Teal Independents'] }] },
      { id: 'child', label: 'Child payment', cur: 0, options: [now('None'), { label: 'Universal $20 a week per child', a: -5.8, i: 0.03, e: -0.45, grp: { fam: 2.5, low: 1 }, x: { 'pov.child': -2.1 }, pro: ['Welfare Advocates', 'Greens'], con: ['Fiscal Hawks'] }, { label: 'Baby bonus of $3,000 per birth', a: -0.9, e: 0.1, s: 0.3, grp: { fam: 0.8, yng: 0.3 }, pro: ['Conservatives', 'Religious Conservatives'], con: ['Economists'] }] },
    ],
  },
  {
    id: 'disability', name: 'Disability And The NDIS', cat: 'Social Services', icon: '♿', issue: 'welfare', desc: 'NDIS growth, the Disability Support Pension and carers.', ln: 'spend:ndis',
    measures: [
      { id: 'growth', label: 'NDIS cost growth', cur: 0, options: [now('Target 8% a year'), { label: 'Cap growth at 5% a year', a: 2.5, j: -12, e: 0.35, grp: { low: -0.8, fam: -0.4 }, pro: ['Fiscal Hawks'], con: ['Welfare Advocates', 'Labor Left', 'Greens'] }, { label: 'No cap: fund every eligible plan in full', a: -3, j: 18, e: -0.35, grp: { low: 0.8, fam: 0.6 }, pro: ['Welfare Advocates', 'Greens'], con: ['Fiscal Hawks'] }] },
      { id: 'foundational', label: 'Foundational supports outside the NDIS', cur: 0, options: [now('Being negotiated with the states'), { label: 'Fund $2bn a year of foundational supports', a: -2, j: 8, e: -0.2, grp: { fam: 0.5, low: 0.5 }, x: { 'h.mental': 1 }, pro: ['Welfare Advocates', 'Health Advocates'] }] },
      { id: 'dsp', label: 'Disability Support Pension', cur: 0, options: [now('Current rate and assessment'), { label: 'Raise by $50 a fortnight', a: -2.1, e: -0.2, grp: { low: 1 }, x: { 'pov.rate': -0.2 }, set: { 'w.dsp': ['add', 50] }, pro: ['Welfare Advocates'] }, { label: 'Stricter work capacity assessments', a: 1.2, j: 3, e: 0.3, grp: { low: -0.8 }, x: { 'pov.rate': 0.15 }, pro: ['Fiscal Hawks'], con: ['Welfare Advocates'] }] },
      { id: 'carers', label: 'Carer Payment', cur: 0, options: [now('Current rules: 100 hours a month of work allowed'), { label: 'Let carers work more and raise the supplement', a: -0.8, j: 5, e: -0.1, grp: { fam: 0.6, low: 0.4 }, pro: ['Welfare Advocates'] }] },
    ],
  },
  {
    id: 'childcareReform', name: 'Early Childhood And Care', cat: 'Social Services', icon: '🧸', issue: 'education', desc: 'Childcare subsidies, the activity test and the early childhood workforce.', ln: 'spend:social',
    measures: [
      { id: 'universal', label: 'Childcare subsidy', cur: 0, options: [now('Up to 90%, means-tested'), { label: 'Flat $10 a day childcare', a: -6.5, j: 22, i: -0.1, e: -0.45, s: -0.2, grp: { fam: 3, wk: 0.8, yng: 0.6 }, x: { 'jobs.partic': 0.7 }, set: { 'cc.subsidy': ['add', 8] }, pro: ['Social Progressives', 'Unions', 'Greens'], con: ['Fiscal Hawks'] }, { label: 'Free childcare for all', a: -12, j: 30, i: -0.15, e: -0.6, s: -0.2, grp: { fam: 4, wk: 1 }, x: { 'jobs.partic': 0.9 }, set: { 'cc.subsidy': ['add', 10] }, pro: ['Greens', 'Social Progressives'], con: ['Fiscal Hawks', 'Conservatives'] }, { label: 'Cut the top subsidy to 80%', a: 1.5, j: -6, e: 0.3, grp: { fam: -1.2 }, x: { 'jobs.partic': -0.2 }, set: { 'cc.subsidy': ['add', -10] }, pro: ['Fiscal Hawks'], con: ['Social Progressives'] }] },
      { id: 'activity', label: 'Activity test', cur: 0, options: [now('Three days a week guaranteed'), { label: 'Scrap it entirely', a: -0.6, e: -0.2, grp: { fam: 0.6, low: 0.5 }, pro: ['Welfare Advocates', 'Educators'] }, { label: 'Restore a strict activity test', a: 0.5, e: 0.3, s: 0.2, grp: { fam: -0.4, low: -0.4 }, pro: ['Conservatives'] }] },
      { id: 'workforce', label: 'Early educator pay', cur: 0, options: [now('15% wage rise over two years, funded'), { label: 'A further 10% funded rise', a: -1.2, w: 0.04, e: -0.25, grp: { wk: 0.6 }, x: { 'ed.score': 1 }, pro: ['Unions', 'Educators'] }] },
    ],
  },
  // ================================================================ health
  {
    id: 'medicareRenewal', name: 'Medicare Renewal', cat: 'Health', icon: '🩺', issue: 'health', desc: 'Bulk billing, urgent care clinics and the GP workforce.', ln: 'spend:health',
    measures: [
      { id: 'bulk', label: 'Bulk-billing incentives', cur: 0, options: [now('Tripled incentives for all patients'), { label: 'A further $2bn for free GP visits', a: -2, j: 4, e: -0.25, grp: { fam: 0.6, low: 0.8, ret: 0.5 }, x: { 'h.bulk': 4, 'h.gpDelay': -1.5 }, set: { 'h.medicare': ['add', 2] }, pro: ['Health Advocates', 'Labor Left'] }, { label: 'Cut incentives back to concession card holders', a: 2.6, e: 0.35, grp: { fam: -0.8, wk: -0.4 }, x: { 'h.bulk': -6, 'h.gpDelay': 2 }, set: { 'h.medicare': ['add', -2.6] }, pro: ['Fiscal Hawks'], con: ['Health Advocates', 'Unions'] }] },
      { id: 'urgent', label: 'Urgent care clinics', cur: 0, options: [now('About 90 clinics'), { label: '100 more clinics', a: -0.6, j: 2, e: -0.1, grp: { fam: 0.4, reg: 0.3 }, x: { 'h.edOnTime': 2 }, set: { 'h.hosp': ['add', 0.6] }, pro: ['Health Advocates'] }] },
      { id: 'gps', label: 'GP workforce', cur: 0, options: [now('Current training places'), { label: 'Rural GP bonus and 1,000 extra trainees', a: -0.5, j: 1, grp: { reg: 0.8 }, x: { 'h.gpDelay': -0.6, 'inf.regionGap': -1 }, pro: ['Nationals', 'Regional Australians', 'Health Advocates'] }, { label: 'Let pharmacists and nurses prescribe more', a: 0.2, e: 0.1, grp: { reg: 0.4, fam: 0.2 }, x: { 'h.gpDelay': -0.8 }, pro: ['Economists', 'Small Business'], con: ['Doctors’ Lobby'] }] },
    ],
  },
  {
    id: 'hospitals', name: 'Public Hospitals', cat: 'Health', icon: '🏥', issue: 'health', desc: 'Commonwealth funding for state public hospitals and elective surgery.', ln: 'spend:health',
    measures: [
      { id: 'share', label: 'Commonwealth share of hospital costs', cur: 0, options: [now('45% of growth, with a cap'), { label: 'Lift to 50% by 2030', a: -3.5, j: 10, e: -0.3, grp: { fam: 0.6, ret: 0.8 }, x: { 'h.edOnTime': 4, 'h.elective': -6 }, set: { 'h.hosp': ['add', 3.5] }, pro: ['Health Advocates', 'Unions'] }, { label: 'Hold funding flat in real terms', a: 2, j: -6, e: 0.3, grp: { ret: -0.8, fam: -0.4 }, x: { 'h.edOnTime': -3, 'h.elective': 5 }, set: { 'h.hosp': ['add', -2] }, pro: ['Fiscal Hawks'], con: ['Health Advocates'] }] },
      { id: 'elective', label: 'Elective surgery blitz', cur: 0, options: [now('None'), { label: '$1bn to clear waiting lists', a: -1, j: 3, grp: { ret: 0.8, fam: 0.3 }, x: { 'h.elective': -8 }, set: { 'h.hosp': ['add', 1] }, pro: ['Health Advocates', 'Retirees'] }, { label: 'Pay private hospitals to treat public patients', a: -0.8, e: 0.25, grp: { ret: 0.6 }, x: { 'h.elective': -6 }, pro: ['Moderate Liberals', 'Health Advocates'], con: ['Unions'] }] },
      { id: 'nurses', label: 'Nurse-to-patient ratios', cur: 0, options: [now('Set by the states'), { label: 'National minimum ratios, funded', a: -1.2, j: 8, w: 0.02, e: -0.3, grp: { wk: 0.4 }, x: { 'h.edOnTime': 2, 'h.sat': 2 }, pro: ['Unions', 'Health Advocates'] }] },
    ],
  },
  {
    id: 'medicines', name: 'Cheaper Medicines', cat: 'Health', icon: '💊', issue: 'health', desc: 'PBS co-payments, new listings and pharmacy.', ln: 'spend:health',
    measures: [
      { id: 'copay', label: 'PBS co-payment', cur: 0, options: [now('$25 a script'), { label: 'Cut to $15 a script', a: -0.9, i: -0.03, e: -0.2, grp: { ret: 0.8, low: 0.6, fam: 0.4 }, x: { 'h.life': 0.05 }, pro: ['Health Advocates', 'Retirees'] }, { label: 'Raise to $35 a script', a: 0.8, i: 0.03, e: 0.25, grp: { ret: -0.8, low: -0.6 }, pro: ['Fiscal Hawks'], con: ['Health Advocates', 'Retirees'] }] },
      { id: 'listings', label: 'New medicine listings', cur: 0, options: [now('Normal PBAC process'), { label: 'Fast-track listings with $1.5bn', a: -1.5, j: 1, grp: { ret: 0.6, fam: 0.3 }, x: { 'h.life': 0.1 }, set: { 'h.pbs': ['add', 1.5] }, pro: ['Health Advocates'] }] },
      { id: 'dispensing', label: '60-day dispensing', cur: 0, options: [now('In place for 300 medicines'), { label: 'Extend to all stable medicines', a: 0.3, grp: { ret: 0.4 }, pro: ['Economists', 'Health Advocates'], con: ['Pharmacy Guild'] }] },
    ],
  },
  {
    id: 'mentalHealth', name: 'Mental Health', cat: 'Health', icon: '🧠', issue: 'health', desc: 'Psychology sessions, youth services and suicide prevention.', ln: 'spend:health',
    measures: [
      { id: 'sessions', label: 'Medicare psychology sessions', cur: 0, options: [now('10 sessions a year'), { label: '20 sessions a year', a: -0.7, e: -0.15, grp: { yng: 0.6, fam: 0.3 }, x: { 'h.mental': 3 }, pro: ['Health Advocates', 'Young Voters'] }] },
      { id: 'youth', label: 'Youth mental health services', cur: 0, options: [now('Current Headspace network'), { label: '50 more Headspace centres', a: -0.4, j: 1, grp: { yng: 0.8, reg: 0.2 }, x: { 'h.mental': 2 }, pro: ['Young Voters', 'Health Advocates'] }] },
      { id: 'free', label: 'Free walk-in mental health clinics', cur: 0, options: [now('61 Medicare Mental Health Centres'), { label: 'Free clinics in every region', a: -1.2, j: 3, e: -0.2, grp: { low: 0.6, reg: 0.4, yng: 0.4 }, x: { 'h.mental': 4 }, pro: ['Health Advocates', 'Labor Left', 'Greens'] }] },
    ],
  },
  {
    id: 'dentalAged', name: 'Dental And Aged Care', cat: 'Health', icon: '🦷', issue: 'health', desc: 'Dental in Medicare and the aged care workforce.', ln: 'spend:health',
    measures: [
      { id: 'dental', label: 'Dental care', cur: 0, options: [now('Child Dental Benefits Schedule only'), { label: 'Free dental for pensioners and concession card holders', a: -1.8, j: 3, e: -0.25, grp: { ret: 1.4, low: 1 }, x: { 'h.dental': -6 }, pro: ['Retirees', 'Welfare Advocates'] }, { label: 'Dental in Medicare for everyone', a: -8.5, j: 12, e: -0.6, grp: { fam: 1.5, ret: 1.4, low: 1.5 }, x: { 'h.dental': -14 }, set: { 'h.dental': 1 }, pro: ['Greens', 'Health Advocates'], con: ['Fiscal Hawks'] }] },
      { id: 'aged', label: 'Aged care', cur: 0, options: [now('New Aged Care Act, means-tested co-payments'), { label: '24/7 nurses and more care minutes, funded', a: -1.5, j: 8, e: -0.2, grp: { ret: 1, fam: 0.4 }, x: { 'h.aged': 0.3 }, set: { 'h.aged': ['add', 1.5] }, pro: ['Retirees', 'Unions'] }, { label: 'Larger user-pays contributions', a: 1.2, e: 0.35, grp: { ret: -1 }, x: { 'h.aged': 0.05 }, pro: ['Fiscal Hawks'], con: ['Retirees'] }] },
    ],
  },
  {
    id: 'preventive', name: 'Preventive Health', cat: 'Health', icon: '🥗', issue: 'health', desc: 'Sugar, vaping, gambling ads and junk food marketing.', ln: 'tax:alcohol',
    measures: [
      { id: 'sugar', label: 'Sugar tax', cur: 0, options: [now('None'), { label: '20% levy on sugary drinks', a: 0.8, i: 0.02, e: -0.1, s: -0.1, grp: { low: -0.3 }, x: { 'h.life': 0.05 }, pro: ['Health Advocates'], con: ['Business Groups', 'One Nation'] }] },
      { id: 'gambling', label: 'Gambling advertising', cur: 0, options: [now('Limited restrictions'), { label: 'Ban gambling ads on TV and online', s: -0.1, grp: { fam: 0.4 }, x: { cohesion: 0.5 }, pro: ['Health Advocates', 'Teal Independents', 'Religious Conservatives'], con: ['Broadcasters', 'Sports Codes'] }] },
      { id: 'vapes', label: 'Vapes', cur: 0, options: [now('Pharmacy only'), { label: 'Regulated retail sale with excise', a: 0.6, e: 0.2, s: 0.2, x: { 'h.smoking': 0.2 }, pro: ['Libertarians'], con: ['Health Advocates'] }] },
    ],
  },
  // ================================================================ education
  {
    id: 'schoolsFunding', name: 'Schools Funding', cat: 'Education', icon: '🏫', issue: 'education', desc: 'Public school funding, teachers and tutoring.', ln: 'spend:education',
    measures: [
      { id: 'srs', label: 'Public schools', cur: 0, options: [now('Commonwealth share rising to 25% of the standard'), { label: 'Fund public schools to 100% of the standard by 2028', a: -2.5, j: 6, e: -0.3, grp: { fam: 1.2 }, x: { 'ed.score': 4, 'ed.y12': 0.6 }, set: { 'ed.schools': ['add', 2.5] }, pro: ['Educators', 'Unions', 'Greens'] }, { label: 'Freeze funding in real terms', a: 1.5, j: -3, e: 0.3, grp: { fam: -0.8 }, x: { 'ed.score': -2 }, set: { 'ed.schools': ['add', -1.5] }, pro: ['Fiscal Hawks'], con: ['Educators'] }] },
      { id: 'teachers', label: 'Teachers', cur: 0, options: [now('Current pay and pipeline'), { label: 'Teacher pay rise and HECS forgiveness for new teachers', a: -1.4, w: 0.03, j: 3, e: -0.2, grp: { wk: 0.4, yng: 0.3 }, x: { 'ed.score': 3 }, pro: ['Educators', 'Unions'] }] },
      { id: 'tutoring', label: 'Catch-up tutoring', cur: 0, options: [now('None nationally'), { label: 'Free small-group tutoring for students who fall behind', a: -0.8, grp: { fam: 0.6, low: 0.3 }, x: { 'ed.score': 3, 'ed.y12': 0.3 }, pro: ['Educators'] }] },
      { id: 'private', label: 'Non-government schools', cur: 0, options: [now('Needs-based funding'), { label: 'Cut funding to wealthy private schools', a: 0.7, e: -0.3, s: -0.1, grp: { fam: -0.3 }, pro: ['Greens', 'Labor Left'], con: ['Religious Conservatives', 'Conservatives'] }] },
    ],
  },
  {
    id: 'tertiary', name: 'Universities And HECS', cat: 'Education', icon: '🎓', issue: 'education', desc: 'Student debt, fees, research and international student caps.', ln: 'spend:education',
    measures: [
      { id: 'hecs', label: 'HECS debt', cur: 0, options: [now('20% cut already made; indexed to the lower of CPI and wages'), { label: 'Wipe a further 20% of student debt', a: -1.3, e: -0.3, grp: { yng: 2, wk: 0.4 }, x: { 'ed.uni': 10 }, pro: ['Young Voters', 'Greens'], con: ['Fiscal Hawks'] }, { label: 'Free university', a: -9, j: 6, e: -0.65, grp: { yng: 3, fam: 0.6 }, x: { 'ed.uni': 120, 'jobs.skilled': 1 }, set: { 'ed.uni': ['add', -100] }, pro: ['Greens', 'Young Voters'], con: ['Fiscal Hawks', 'Conservatives'] }] },
      { id: 'fees', label: 'Humanities and law fees', cur: 0, options: [now('Job-ready Graduates pricing'), { label: 'Cut fees by half', a: -0.7, e: -0.2, grp: { yng: 0.8 }, set: { 'ed.uni': ['add', -15] }, pro: ['Young Voters', 'Educators'] }] },
      { id: 'research', label: 'Research funding', cur: 0, options: [now('About 1.7% of GDP all sectors'), { label: '$1.5bn a year more for research', a: -1.5, g: 0.04, j: 3, e: -0.1, grp: { yng: 0.3, biz: 0.3 }, x: { 'biz.score': 0.5 }, pro: ['Educators', 'Tech Sector', 'Economists'] }] },
    ],
  },
  {
    id: 'skillsTafe', name: 'Apprenticeships And Skills', cat: 'Education', icon: '🛠️', issue: 'education', desc: 'Fee-free TAFE, apprentices and skills levies.', ln: 'spend:education',
    measures: [
      { id: 'tafe', label: 'Fee-free TAFE', cur: 0, options: [now('100,000 places a year'), { label: 'Double to 200,000 places', a: -0.9, j: 4, jd: 1.8, w: 0.01, e: -0.2, grp: { yng: 0.8, wk: 0.4 }, x: { 'jobs.skilled': 0.5 }, set: { 'ed.tafe': ['add', 100] }, pro: ['Unions', 'Educators', 'Young Voters'] }, { label: 'Triple to 300,000 places', a: -1.9, j: 9, jd: 3.6, w: 0.02, e: -0.3, grp: { yng: 1.3, wk: 0.6, reg: 0.3 }, x: { 'jobs.skilled': 1 }, set: { 'ed.tafe': ['add', 200] }, pro: ['Unions', 'Educators', 'Young Voters', 'Greens'], con: ['Fiscal Hawks'] }, { label: 'Make every TAFE course fee-free', a: -3.6, j: 16, jd: 6.5, w: 0.03, e: -0.5, grp: { yng: 1.8, wk: 0.9, reg: 0.5, low: 0.4 }, x: { 'jobs.skilled': 1.6 }, set: { 'ed.tafe': ['add', 400] }, pro: ['Unions', 'Greens', 'Educators'], con: ['Fiscal Hawks', 'Economists'] }, { label: 'End fee-free TAFE', a: 0.9, j: -4, jd: -1.8, e: 0.3, grp: { yng: -0.8 }, x: { 'jobs.skilled': -0.4 }, set: { 'ed.tafe': ['add', -100] }, pro: ['Fiscal Hawks'], con: ['Unions', 'Educators'] }] },
      { id: 'apprentices', label: 'Apprentice support', cur: 0, options: [now('$10,000 for housing construction apprentices'), { label: '$5,000 incentive for every apprentice', a: -0.8, j: 6, e: 0, grp: { yng: 0.6, biz: 0.4 }, x: { 'jobs.skilled': 0.4, 'housing.supply': 2 }, pro: ['Small Business', 'Unions'] }, { label: '50% wage subsidy for first-year apprentices', a: -1.8, j: 22, g: 0.03, e: -0.1, grp: { yng: 0.9, biz: 0.7 }, x: { 'jobs.skilled': 0.8, 'housing.supply': 3 }, pro: ['Small Business', 'Unions', 'Business Groups'] }, { label: 'Pay half their wages for two years (Boosting Apprenticeships)', a: -4.5, j: 45, g: 0.06, i: 0.02, e: -0.2, grp: { yng: 1.4, biz: 1 }, x: { 'jobs.skilled': 1.4, 'housing.supply': 5 }, pro: ['Small Business', 'Unions', 'Business Groups'], con: ['Fiscal Hawks'] }, { label: 'Cut apprentice incentives', a: 0.5, j: -6, e: 0.2, grp: { yng: -0.5, biz: -0.3 }, x: { 'jobs.skilled': -0.4 }, pro: ['Fiscal Hawks'], con: ['Unions', 'Small Business'] }] },
      { id: 'teachers', label: 'TAFE teachers', cur: 0, options: [now('About 30,000 TAFE teachers'), { label: 'Hire 5,000 more TAFE teachers', a: -0.65, j: 6, jd: 5, e: -0.15, grp: { yng: 0.3, wk: 0.1 }, x: { 'jobs.skilled': 0.3 }, pro: ['Educators', 'Unions'] }, { label: 'Hire 12,000 more and lift their pay', a: -1.8, j: 14, jd: 12, w: 0.01, e: -0.3, grp: { yng: 0.6, wk: 0.2 }, x: { 'jobs.skilled': 0.7 }, pro: ['Educators', 'Unions', 'Greens'], con: ['Fiscal Hawks'] }] },
      { id: 'campuses', label: 'TAFE campuses', cur: 0, options: [now('Existing campuses and the TAFE Technology Fund'), { label: '$1bn for Centres of Excellence and equipment', a: -0.25, j: 2, jd: 0.8, e: -0.05, grp: { yng: 0.2 }, x: { 'jobs.skilled': 0.2 }, pro: ['Educators'] }, { label: '$4bn for new campuses in the regions and outer suburbs', a: -1, j: 8, jd: 3.5, g: 0.01, e: -0.15, grp: { reg: 0.5, yng: 0.4 }, x: { 'jobs.skilled': 0.4 }, pro: ['Educators', 'Nationals', 'Unions'] }] },
      { id: 'guarantee', label: 'Australian Skills Guarantee', cur: 0, options: [now('10% of hours on big federal projects worked by apprentices'), { label: 'Raise it to 20%', a: -0.1, j: 6, e: -0.15, grp: { yng: 0.5, biz: -0.15 }, x: { 'jobs.skilled': 0.4 }, pro: ['Unions'], con: ['Business Groups'] }, { label: 'Scrap it', j: -3, e: 0.15, grp: { yng: -0.3, biz: 0.1 }, pro: ['Business Groups'], con: ['Unions'] }] },
      { id: 'clean', label: 'Clean energy apprenticeships', cur: 0, options: [now('$10,000 New Energy Apprenticeships'), { label: 'Expand to 40,000 places with guaranteed jobs', a: -0.5, j: 9, g: 0.01, e: -0.15, grp: { yng: 0.5, reg: 0.3 }, x: { 'jobs.skilled': 0.5, 'env.renew': 0.1 }, pro: ['Unions', 'Environmentalists'] }] },
      { id: 'foundation', label: 'Adult literacy and numeracy', cur: 0, options: [now('Foundation Skills program'), { label: 'Double the places', a: -0.15, j: 2, jd: 1, e: -0.05, grp: { low: 0.3 }, x: { 'jobs.partic': 0.05 }, pro: ['Educators', 'Welfare Advocates'] }] },
      { id: 'levy', label: 'Training levy on big employers', cur: 0, options: [now('None'), { label: '1% levy on payrolls over $10m, spent on training', a: 3.5, j: -2, w: -0.02, e: -0.3, grp: { biz: -0.8, yng: 0.4 }, x: { 'jobs.skilled': 0.6 }, ln: 'tax:company', pro: ['Unions', 'Labor Left'], con: ['Business Groups'] }] },
    ],
  },
  // ================================================================ housing
  {
    id: 'housingSupply', name: 'Housing Supply', cat: 'Housing', icon: '🏗️', issue: 'housing', desc: 'Building more homes: social housing, construction workers and planning incentives.', ln: 'spend:housing',
    measures: [
      { id: 'social', label: 'Social and affordable housing', cur: 0, options: [now('Housing Australia Future Fund: 30,000 homes'), { label: 'Build 20,000 more social homes a year', a: -4, j: 12, i: 0.02, e: -0.35, grp: { rnt: 1.6, low: 1, yng: 0.6 }, x: { 'homeless.total': -6, 'rent.afford': -0.5 }, set: { 'hs.homes': ['add', 20] }, pro: ['Welfare Advocates', 'Greens', 'Renters'] }, { label: 'A national public builder: 50,000 homes a year', a: -10, j: 30, i: 0.06, e: -0.6, grp: { rnt: 3, low: 1.5, yng: 1.4 }, x: { 'homeless.total': -14, 'rent.afford': -1.2 }, set: { 'hs.homes': ['add', 50] }, pro: ['Greens', 'Renters', 'Labor Left'], con: ['Fiscal Hawks', 'Property Developers'] }] },
      { id: 'incentives', label: 'Incentives for states to approve homes', cur: 0, options: [now('$15,000 per home above target'), { label: 'Double the payments and tie GST to approvals', a: -1.5, j: 6, e: 0.1, grp: { yng: 0.6, rnt: 0.4 }, x: { 'housing.supply': 10 }, pro: ['Economists', 'Young Voters', 'Moderate Liberals'], con: ['State Governments'] }] },
      { id: 'prefab', label: 'Prefabricated and modular homes', cur: 0, options: [now('No national scheme'), { label: 'National code and finance for modular builders', a: -0.3, j: 4, x: { 'housing.supply': 5 }, pro: ['Economists', 'Small Business'] }] },
    ],
  },
  {
    id: 'renters', name: 'Renters’ Rights', cat: 'Housing', icon: '🔑', issue: 'housing', desc: 'Rent increases, evictions and Rent Assistance.', ln: 'spend:social',
    measures: [
      { id: 'cap', label: 'Rent increases', cur: 0, options: [now('Once a year, set by the states'), { label: 'National cap: CPI + 2% a year', s: -0.1, e: -0.45, grp: { rnt: 2.2, yng: 1, biz: -0.6 }, x: { 'rent.afford': -1, 'housing.supply': -6 }, pro: ['Greens', 'Renters'], con: ['Property Investors', 'Economists', 'Fiscal Hawks'] }, { label: 'Rent freeze for two years', e: -0.65, grp: { rnt: 3, yng: 1.4, ret: -0.4 }, x: { 'rent.afford': -2, 'housing.supply': -14 }, pro: ['Greens', 'Renters'], con: ['Property Investors', 'Economists'] }] },
      { id: 'eviction', label: 'No-grounds evictions', cur: 0, options: [now('Banned in some states'), { label: 'Ban them nationally', e: -0.2, grp: { rnt: 1 }, x: { 'homeless.total': -2 }, pro: ['Renters', 'Greens'], con: ['Property Investors'] }] },
      { id: 'cra', label: 'Rent Assistance', cur: 0, options: [now('Current maximum'), { label: 'Raise by 25%', a: -1.5, e: -0.2, grp: { rnt: 1.2, low: 0.8 }, x: { 'pov.rate': -0.2 }, set: { 'w.cra': ['add', 54] }, pro: ['Welfare Advocates', 'Renters'] }] },
    ],
  },
  {
    id: 'homeOwnership', name: 'Home Ownership', cat: 'Housing', icon: '🏡', issue: 'housing', desc: 'Help to buy, deposits, super for housing and foreign buyers.', ln: 'spend:housing',
    measures: [
      { id: 'deposit', label: 'First home buyers', cur: 0, options: [now('5% deposit guarantee for all first buyers'), { label: 'Shared equity: government takes up to 40%', a: -1, e: -0.1, grp: { yng: 1.2, fam: 0.5 }, x: { 'home.own': 0.6 }, pro: ['Young Voters', 'Labor Right'], con: ['Economists'] }, { label: 'Use up to $50,000 of super for a deposit', a: -0.6, i: 0.02, e: 0.35, grp: { yng: 1, ret: -0.2 }, x: { 'home.own': 0.5 }, pro: ['Conservatives', 'Young Voters'], con: ['Economists', 'Unions'] }] },
      { id: 'foreign', label: 'Foreign buyers', cur: 0, options: [now('Two-year ban on buying established homes'), { label: 'Permanent ban and higher fees', a: 0.4, s: 0.2, grp: { yng: 0.4 }, pro: ['One Nation', 'Young Voters'], con: ['Business Groups'] }] },
      { id: 'stamp', label: 'Stamp duty to land tax', cur: 0, options: [now('States decide'), { label: 'Pay states to switch to land tax', a: -2, g: 0.04, e: 0.1, grp: { yng: 0.6, ret: -0.4 }, x: { 'home.own': 0.3 }, pro: ['Economists', 'Teal Independents'], con: ['Home Owners'] }] },
    ],
  },
  {
    id: 'homelessness', name: 'Ending Homelessness', cat: 'Housing', icon: '🛏️', issue: 'housing', desc: 'Housing First, crisis accommodation and support services.', ln: 'spend:housing',
    measures: [
      { id: 'first', label: 'Housing First', cur: 0, options: [now('Trials in some states'), { label: 'National Housing First program', a: -0.9, j: 2, e: -0.2, grp: { low: 0.8 }, x: { 'homeless.total': -5, 'cr.property': -40 }, pro: ['Welfare Advocates', 'Greens'] }] },
      { id: 'crisis', label: 'Crisis accommodation', cur: 0, options: [now('Current funding'), { label: '$500m for women and children leaving violence', a: -0.5, grp: { fam: 0.6, low: 0.4 }, x: { 'homeless.total': -2, 'cr.fdv': -20 }, pro: ['Welfare Advocates', 'Social Progressives'] }] },
    ],
  },
  // ================================================================ employment and workplace
  {
    id: 'wagesPolicy', name: 'Wages And Conditions', cat: 'Employment and Workplace', icon: '💼', issue: 'economy', desc: 'Minimum wages, the right to disconnect, wage theft and penalty rates.', ln: 'tax:income',
    measures: [
      { id: 'minwage', label: 'Minimum wage', cur: 0, options: [now('Set by the Fair Work Commission'), { label: 'Legislate a 5% rise above the review', a: 0.8, j: -10, w: 0.25, i: 0.1, e: -0.4, grp: { wk: 1.6, low: 1.2, biz: -1.2 }, x: { 'pov.rate': -0.2 }, set: { 'iw.minwage': ['pct', 5] }, pro: ['Unions', 'Labor Left', 'Greens'], con: ['Small Business', 'Business Groups'] }, { label: 'Freeze the minimum wage for a year', a: -0.3, j: 6, w: -0.15, i: -0.05, e: 0.45, grp: { wk: -1.4, low: -1, biz: 0.8 }, pro: ['Small Business', 'Business Groups'], con: ['Unions'] }] },
      { id: 'penalty', label: 'Penalty rates', cur: 0, options: [now('Protected in awards'), { label: 'Cut Sunday rates in retail and hospitality', j: 8, w: -0.05, e: 0.45, grp: { wk: -1.2, yng: -0.8, biz: 0.8 }, pro: ['Small Business'], con: ['Unions', 'Young Voters'] }] },
      { id: 'theft', label: 'Wage theft', cur: 0, options: [now('Criminal offence from 2025'), { label: 'Bigger penalties and back-pay fund', a: 0.1, w: 0.03, e: -0.2, grp: { wk: 0.6, yng: 0.4 }, pro: ['Unions'] }] },
      { id: 'disconnect', label: 'Right to disconnect', cur: 0, options: [now('In force'), { label: 'Repeal it', e: 0.3, grp: { wk: -0.4, biz: 0.4 }, pro: ['Business Groups'], con: ['Unions'] }] },
    ],
  },
  {
    id: 'industrialRelations', name: 'Industrial Relations', cat: 'Employment and Workplace', icon: '⚙️', issue: 'economy', desc: 'Bargaining, casuals, unions on site and the construction regulator.', ln: 'spend:other',
    measures: [
      { id: 'bargaining', label: 'Enterprise bargaining', cur: 0, options: [now('Multi-employer bargaining allowed'), { label: 'Industry-wide bargaining for low-paid sectors', w: 0.12, j: -4, e: -0.45, grp: { wk: 1, biz: -0.8 }, pro: ['Unions', 'Labor Left'], con: ['Business Groups'] }, { label: 'Repeal multi-employer bargaining', w: -0.08, j: 4, e: 0.45, grp: { wk: -0.6, biz: 0.8 }, x: { 'biz.score': 1 }, pro: ['Business Groups'], con: ['Unions'] }] },
      { id: 'casuals', label: 'Casual employment', cur: 0, options: [now('Employee choice to convert after 6 months'), { label: 'Simpler definition, fewer conversions', j: 5, e: 0.35, grp: { biz: 0.6, wk: -0.4 }, x: { 'biz.score': 0.5 }, pro: ['Small Business'], con: ['Unions'] }] },
      { id: 'abcc', label: 'Construction watchdog', cur: 0, options: [now('Abolished in 2023'), { label: 'Restore the ABCC', a: -0.05, e: 0.4, s: 0.2, grp: { biz: 0.4, wk: -0.3 }, x: { 'housing.supply': 3, 'biz.score': 0.5 }, pro: ['Business Groups', 'Conservatives'], con: ['Unions'] }] },
      { id: 'gig', label: 'Gig workers', cur: 0, options: [now('Minimum standards via the Fair Work Commission'), { label: 'Treat platform workers as employees', w: 0.03, j: -5, e: -0.4, grp: { wk: 0.6, yng: 0.4, biz: -0.6 }, pro: ['Unions', 'Greens'], con: ['Tech Sector', 'Business Groups'] }] },
    ],
  },
  {
    id: 'jobsGuarantee', name: 'Jobs And Participation', cat: 'Employment and Workplace', icon: '📋', issue: 'economy', desc: 'Employment services, wage subsidies and a jobs guarantee.', ln: 'spend:social',
    measures: [
      { id: 'services', label: 'Employment services', cur: 0, options: [now('Workforce Australia, privately run'), { label: 'Bring employment services back into government', a: -0.6, j: 6, jd: 5, e: -0.4, grp: { low: 0.6 }, pro: ['Unions', 'Labor Left'], con: ['Business Groups'] }] },
      { id: 'subsidy', label: 'Wage subsidies', cur: 0, options: [now('Limited'), { label: '$10,000 to hire long-term unemployed', a: -0.8, j: 15, grp: { low: 0.6, biz: 0.3 }, pro: ['Small Business', 'Moderate Liberals'] }, { label: 'A federal jobs guarantee', a: -9, j: 140, jd: 120, i: 0.08, e: -0.7, grp: { low: 2.5, wk: 0.6, yng: 1 }, x: { 'pov.rate': -0.8 }, pro: ['Greens', 'Labor Left'], con: ['Fiscal Hawks', 'Economists'] }] },
      { id: 'mature', label: 'Mature-age workers', cur: 0, options: [now('No special program'), { label: 'Reskilling grants for over-50s', a: -0.3, j: 6, grp: { ret: 0.4, wk: 0.3 }, x: { 'jobs.partic': 0.15 }, pro: ['Retirees', 'Unions'] }] },
    ],
  },
  // ================================================================ tax extras
  {
    id: 'taxReform', name: 'Tax Reform', cat: 'Tax', icon: '🧮', issue: 'economy', desc: 'Bracket indexation, work deductions and multinational tax.', ln: 'tax:income',
    measures: [
      { id: 'index', label: 'Bracket creep', cur: 0, options: [now('Thresholds fixed in dollars'), { label: 'Index tax brackets to wages', a: -6, g: 0.05, e: 0.2, grp: { wk: 1.4, fam: 0.6 }, pro: ['Fiscal Conservatives', 'Moderate Liberals', 'Economists'], con: ['Fiscal Hawks'] }] },
      { id: 'deduction', label: 'Work-related deductions', cur: 0, options: [now('Itemised deductions'), { label: 'Instant $1,000 standard deduction', a: -2.4, grp: { wk: 0.8 }, pro: ['Labor Right', 'Moderate Liberals'] }, { label: 'Cap deductions at $3,000', a: 2.5, e: -0.1, grp: { wk: -0.6, biz: -0.2 }, pro: ['Economists'], con: ['Unions'] }] },
      { id: 'multinational', label: 'Multinational tax', cur: 0, options: [now('15% global minimum tax'), { label: 'Tougher anti-avoidance rules and public reporting', a: 2, e: -0.3, grp: { biz: -0.3 }, ln: 'tax:company', pro: ['Greens', 'Labor Left', 'Teal Independents'], con: ['Business Groups'] }] },
      { id: 'wealth', label: 'Wealth tax', cur: 0, options: [now('None'), { label: '1% tax on net wealth over $10m', a: 9, g: -0.05, j: -3, e: -0.75, grp: { biz: -1.2, ret: -0.2 }, pro: ['Greens'], con: ['Business Groups', 'Conservatives', 'Libertarians'] }] },
    ],
  },
  {
    id: 'resourcesTax', name: 'Resources And Gas Tax', cat: 'Tax', icon: '⛏️', issue: 'economy', desc: 'Taxing gas, mining profits and windfalls.', ln: 'tax:prrt',
    measures: [
      { id: 'gas', label: 'Gas exports', cur: 0, options: [now('PRRT with deductions capped at 90%'), { label: '25% royalty on gas exports', a: 12, g: -0.08, j: -4, e: -0.55, grp: { biz: -0.6, reg: -0.4 }, set: { prrt: ['add', 10] }, pro: ['Greens', 'Labor Left'], con: ['Miners', 'Business Groups'] }, { label: 'Windfall tax on super profits', a: 6, g: -0.04, j: -2, e: -0.45, grp: { biz: -0.4 }, pro: ['Greens', 'Teal Independents'], con: ['Miners'] }] },
      { id: 'mining', label: 'Mining profits', cur: 0, options: [now('Company tax and state royalties'), { label: 'A minerals resource rent tax on iron ore and coal', a: 8, g: -0.06, j: -5, e: -0.5, grp: { reg: -0.6, biz: -0.6 }, ln: 'tax:company', pro: ['Greens', 'Economists'], con: ['Miners', 'Nationals'] }] },
      { id: 'reserve', label: 'Domestic gas reservation', cur: 0, options: [now('Voluntary code'), { label: 'Reserve 15% of gas for Australians', a: -0.2, g: 0.02, i: -0.05, grp: { biz: 0.3, fam: 0.4 }, x: { 'inf.power': -0.8 }, pro: ['Manufacturers', 'One Nation', 'Unions'], con: ['Miners'] }] },
    ],
  },
  // ================================================================ economy and industry
  {
    id: 'smallBusiness', name: 'Small Business', cat: 'Economy and Industry', icon: '🏪', issue: 'economy', desc: 'Cutting costs and red tape for small business.', ln: 'tax:company',
    measures: [
      { id: 'writeoff', label: 'Instant asset write-off', cur: 0, options: [now('$20,000'), { label: 'Make $30,000 permanent', a: -1.1, g: 0.02, j: 3, e: 0.2, grp: { biz: 1 }, set: { 'co.iawo': 30 }, pro: ['Small Business'] }, { label: '$150,000 for two years', a: -4, g: 0.05, j: 6, e: 0.3, grp: { biz: 1.6 }, set: { 'co.iawo': 150 }, pro: ['Small Business', 'Business Groups'], con: ['Fiscal Hawks'] }] },
      { id: 'redTape', label: 'Red tape', cur: 0, options: [now('Normal regulation'), { label: 'One-in, two-out rule for regulation', a: 0.2, g: 0.03, j: 3, e: 0.35, s: 0.1, grp: { biz: 0.8 }, x: { 'biz.score': 2 }, pro: ['Small Business', 'Libertarians'], con: ['Unions', 'Environmentalists'] }] },
      { id: 'payments', label: 'Paying small business on time', cur: 0, options: [now('Payment times reporting'), { label: 'Big businesses must pay within 20 days', g: 0.01, grp: { biz: 0.6 }, pro: ['Small Business'], con: ['Business Groups'] }] },
      { id: 'energy', label: 'Energy bill relief for business', cur: 0, options: [now('Ended'), { label: '$325 credit for a million small businesses', a: -0.35, i: -0.02, grp: { biz: 0.4 }, pro: ['Small Business'] }] },
    ],
  },
  {
    id: 'futureMade', name: 'Industry And Manufacturing', cat: 'Economy and Industry', icon: '🏭', issue: 'economy', desc: 'Industry policy, green metals, critical minerals and local manufacturing.', ln: 'spend:other',
    measures: [
      { id: 'fmia', label: 'Future Made in Australia', cur: 0, options: [now('$22.7bn over a decade'), { label: 'Expand: green hydrogen and metals production credits', a: -2.5, g: 0.04, j: 10, e: -0.2, grp: { reg: 0.6, wk: 0.4 }, x: { 'env.emissions': -2 }, pro: ['Unions', 'Environmentalists'], con: ['Economists', 'Fiscal Hawks'] }, { label: 'Scrap it', a: 2.2, j: -6, e: 0.4, grp: { reg: -0.3 }, pro: ['Fiscal Hawks', 'Economists'], con: ['Unions'] }] },
      { id: 'critical', label: 'Critical minerals', cur: 0, options: [now('Strategic reserve announced'), { label: 'Processing tax credit and offtake deals', a: -1, g: 0.03, j: 5, grp: { reg: 0.6 }, pro: ['Miners', 'Defence Hawks'] }] },
      { id: 'local', label: 'Buy Australian', cur: 0, options: [now('Procurement rules'), { label: 'Local content rules for government contracts', a: -0.5, j: 4, i: 0.02, s: 0.2, grp: { wk: 0.4, reg: 0.3 }, pro: ['Unions', 'One Nation'], con: ['Economists'] }] },
      { id: 'competition', label: 'Competition policy', cur: 0, options: [now('ACCC powers'), { label: 'Break up the supermarket duopoly and divestiture powers', i: -0.08, e: -0.2, grp: { fam: 0.8, low: 0.4 }, x: { 'biz.score': -0.5 }, pro: ['Greens', 'Small Business', 'Teal Independents'], con: ['Business Groups'] }] },
    ],
  },
  {
    id: 'costOfLiving', name: 'Cost Of Living Relief', cat: 'Economy and Industry', icon: '🛒', issue: 'economy', desc: 'Energy bill relief, fuel, and price gouging.', ln: 'spend:social',
    measures: [
      { id: 'energyRebate', label: 'Energy bill rebates', cur: 0, options: [now('Ended'), { label: '$300 rebate for every household', a: -3.5, i: -0.25, e: -0.1, grp: { fam: 1, low: 0.8, ret: 0.6 }, pro: ['Labor Right', 'Retirees'], con: ['Economists'] }] },
      { id: 'fuel', label: 'Fuel excise', cur: 0, options: [now('Indexed'), { label: 'Halve fuel excise for six months', a: -3, i: -0.3, e: 0.1, grp: { reg: 1.4, wk: 0.6, fam: 0.6 }, ln: 'tax:fuel', pro: ['Regional Australians', 'Nationals', 'One Nation'], con: ['Economists', 'Environmentalists'] }] },
      { id: 'gouging', label: 'Price gouging', cur: 0, options: [now('Not an offence'), { label: 'Make supermarket price gouging illegal', i: -0.05, e: -0.3, grp: { fam: 0.6, low: 0.4 }, pro: ['Greens', 'Labor Left', 'Small Business'], con: ['Business Groups'] }] },
    ],
  },
  {
    id: 'tradePolicy', name: 'Trade', cat: 'Economy and Industry', icon: '🚢', issue: 'economy', desc: 'Free trade agreements, tariffs and anti-dumping.', ln: 'tax:customs',
    measures: [
      { id: 'fta', label: 'Free trade agreements', cur: 0, options: [now('Current agreements'), { label: 'Fast-track an EU and India deal', a: -0.4, g: 0.06, j: 6, i: -0.03, e: 0.3, grp: { biz: 0.6, reg: 0.4 }, pro: ['Business Groups', 'Farmers', 'Economists'], con: ['Unions'] }] },
      { id: 'tariff', label: 'Remaining tariffs', cur: 0, options: [now('5% general rate'), { label: 'Abolish nuisance tariffs', a: -0.6, g: 0.02, i: -0.05, e: 0.3, grp: { fam: 0.3, biz: 0.3 }, set: { tariff: ['add', -2] }, pro: ['Economists', 'Libertarians'] }, { label: 'Raise tariffs on steel and manufactured goods', a: 1.5, g: -0.05, j: 2, i: 0.1, e: 0.1, s: 0.3, grp: { wk: 0.2, fam: -0.4 }, set: { tariff: ['add', 3] }, pro: ['One Nation', 'Unions'], con: ['Economists', 'Farmers'] }] },
    ],
  },
  // ================================================================ environment and energy
  {
    id: 'netZero', name: 'Net Zero Plan', cat: 'Environment and Energy', icon: '🌏', issue: 'climate', desc: 'Emissions targets, the Safeguard Mechanism and coal and gas approvals.', ln: 'spend:environment',
    measures: [
      { id: 'target', label: '2035 target', cur: 0, options: [now('62–70% (not legislated); 43% by 2030 legislated'), { label: 'Legislate 75% by 2035', g: -0.03, j: 2, e: -0.25, s: -0.35, grp: { yng: 1, reg: -0.6 }, x: { 'env.emissions': -4 }, set: { 'env.target': 75 }, pro: ['Environmentalists', 'Greens', 'Teal Independents'], con: ['Miners', 'Nationals'] }, { label: 'Abandon net zero', g: 0.02, e: 0.4, s: 0.5, grp: { yng: -1.4, reg: 0.6 }, x: { 'env.emissions': 4 }, set: { 'env.target': 26 }, pro: ['One Nation', 'Nationals', 'Miners'], con: ['Environmentalists', 'Teal Independents', 'Young Voters'] }] },
      { id: 'coal', label: 'New coal and gas projects', cur: 0, options: [now('Assessed case by case'), { label: 'No new coal or gas mines', g: -0.05, j: -6, e: -0.4, s: -0.4, grp: { reg: -1, yng: 0.8 }, x: { 'env.emissions': -3 }, pro: ['Greens', 'Environmentalists'], con: ['Miners', 'Unions', 'Nationals'] }, { label: 'Fast-track gas approvals', g: 0.04, j: 4, i: -0.03, e: 0.35, s: 0.3, grp: { reg: 0.6 }, x: { 'env.emissions': 2, 'inf.power': -0.5 }, pro: ['Miners', 'Business Groups'], con: ['Environmentalists'] }] },
      { id: 'safeguard', label: 'Safeguard Mechanism', cur: 0, options: [now('Baselines fall 4.9% a year'), { label: 'Faster cuts and fewer offsets', g: -0.02, e: -0.2, s: -0.3, grp: { biz: -0.4 }, x: { 'env.emissions': -3 }, pro: ['Environmentalists', 'Teal Independents'], con: ['Business Groups', 'Miners'] }] },
      { id: 'carbon', label: 'Carbon price', cur: 0, options: [now('None'), { label: '$30 a tonne with household compensation', a: 4, i: 0.25, g: -0.05, e: -0.5, s: -0.3, grp: { low: -0.2, biz: -0.6, reg: -0.6 }, x: { 'env.emissions': -8 }, set: { 'env.carbon': 30 }, ln: 'tax:carbon', pro: ['Economists', 'Greens', 'Environmentalists'], con: ['One Nation', 'Nationals', 'Miners'] }] },
    ],
  },
  {
    id: 'cleanEnergy', name: 'Clean Energy', cat: 'Environment and Energy', icon: '⚡', issue: 'climate', desc: 'Renewables, home batteries, transmission and nuclear.', ln: 'spend:environment',
    measures: [
      { id: 'batteries', label: 'Home batteries', cur: 0, options: [now('30% discount on home batteries'), { label: 'Double it and add rooftop solar for renters', a: -1.2, i: -0.03, e: -0.2, grp: { fam: 0.6, rnt: 0.6 }, x: { 'env.renew': 0.8, 'inf.power': -0.6 }, set: { 'env.subsidy': ['add', 1.2] }, pro: ['Environmentalists', 'Renters'] }] },
      { id: 'cis', label: 'Capacity Investment Scheme', cur: 0, options: [now('40 GW underwritten'), { label: 'Expand to 60 GW', a: -1, j: 6, e: -0.15, x: { 'env.renew': 1.2, 'inf.grid': 2 }, set: { 'env.subsidy': ['add', 1] }, pro: ['Environmentalists', 'Unions'] }, { label: 'Scrap it', a: 0.8, e: 0.35, s: 0.2, x: { 'env.renew': -0.8 }, set: { 'env.subsidy': ['add', -0.8] }, pro: ['One Nation', 'Fiscal Hawks'], con: ['Environmentalists'] }] },
      { id: 'transmission', label: 'Transmission lines', cur: 0, options: [now('Rewiring the Nation: $20bn in low-cost finance'), { label: 'Public build of key interconnectors', a: -1.5, j: 5, e: -0.3, grp: { reg: 0.2 }, x: { 'inf.grid': 4, 'env.renew': 0.6, 'inf.power': -0.4 }, set: { 'inf.grid': ['add', 1.5] }, pro: ['Unions', 'Environmentalists'] }] },
      { id: 'nuclear', label: 'Nuclear power', cur: 0, options: [now('Banned under federal law'), { label: 'Lift the ban', e: 0.3, s: 0.3, grp: { reg: 0.2 }, pro: ['Conservatives', 'Libertarians', 'Nationals'], con: ['Greens', 'Environmentalists'] }, { label: 'Lift the ban and build seven public reactors', a: -6, j: 10, e: 0.1, s: 0.4, grp: { reg: 0.4 }, x: { 'env.emissions': -1, 'inf.grid': 2 }, pro: ['Conservatives', 'Nationals'], con: ['Greens', 'Environmentalists', 'Economists'] }] },
    ],
  },
  {
    id: 'environmentProtection', name: 'Nature And Environment', cat: 'Environment and Energy', icon: '🦘', issue: 'climate', desc: 'Environment laws, the EPA, the Great Barrier Reef and recycling.', ln: 'spend:environment',
    measures: [
      { id: 'epa', label: 'National EPA', cur: 0, options: [now('Shelved'), { label: 'Create an independent EPA with strong standards', a: -0.3, g: -0.01, e: -0.2, s: -0.3, grp: { biz: -0.3, yng: 0.4 }, x: { 'env.pollution': -0.3 }, pro: ['Environmentalists', 'Teal Independents', 'Greens'], con: ['Miners', 'Farmers'] }] },
      { id: 'forests', label: 'Native forest logging', cur: 0, options: [now('Regional Forest Agreements'), { label: 'End native forest logging', a: -0.2, j: -2, e: -0.2, s: -0.3, grp: { reg: -0.6, yng: 0.4 }, x: { 'env.emissions': -1 }, pro: ['Environmentalists', 'Greens'], con: ['Nationals', 'Unions'] }] },
      { id: 'reef', label: 'Great Barrier Reef', cur: 0, options: [now('$1.2bn plan'), { label: 'A further $1bn for water quality', a: -0.25, grp: { reg: 0.2 }, pro: ['Environmentalists'] }] },
      { id: 'recycling', label: 'Packaging and recycling', cur: 0, options: [now('Voluntary targets'), { label: 'Mandatory packaging standards', g: -0.01, x: { 'env.pollution': -0.2 }, pro: ['Environmentalists'], con: ['Business Groups'] }] },
    ],
  },
  {
    id: 'evs', name: 'Transport Emissions', cat: 'Environment and Energy', icon: '🚗', issue: 'climate', desc: 'Electric vehicles, vehicle standards and chargers.', ln: 'spend:environment',
    measures: [
      { id: 'nves', label: 'Vehicle efficiency standard', cur: 0, options: [now('In force since 2025'), { label: 'Repeal it', e: 0.3, s: 0.3, grp: { reg: 0.4 }, x: { 'env.emissions': 1.5 }, pro: ['One Nation', 'Nationals'], con: ['Environmentalists'] }, { label: 'Tighten it faster', e: -0.1, s: -0.2, grp: { reg: -0.2 }, x: { 'env.emissions': -1 }, pro: ['Environmentalists'] }] },
      { id: 'ev', label: 'Electric vehicle incentives', cur: 0, options: [now('FBT exemption for novated leases'), { label: '$5,000 rebate on EVs under $60k', a: -1.2, i: -0.01, e: -0.2, grp: { fam: 0.4 }, x: { 'env.emissions': -1 }, pro: ['Environmentalists'], con: ['Fiscal Hawks'] }, { label: 'End the FBT exemption', a: 0.6, e: 0.2, grp: { wk: -0.2 }, x: { 'env.emissions': 0.4 }, ln: 'tax:fbt', pro: ['Fiscal Hawks', 'Economists'] }] },
    ],
  },
  // ================================================================ infrastructure and communications
  {
    id: 'cities', name: 'Cities And Transport', cat: 'Infrastructure', icon: '🚇', issue: 'transport', desc: 'Rail, roads, high-speed rail and congestion.', ln: 'spend:infrastructure',
    measures: [
      { id: 'rail', label: 'Urban rail', cur: 0, options: [now('Project by project'), { label: '$4bn a year for metro and suburban rail', a: -4, g: 0.08, j: 12, i: 0.03, e: -0.2, grp: { rnt: 0.4, yng: 0.4, wk: 0.4 }, x: { 'inf.congestion': -1.5 }, set: { 'inf.rail': ['add', 4] }, pro: ['Unions', 'Environmentalists'] }] },
      { id: 'hsr', label: 'High-speed rail', cur: 0, options: [now('Planning authority only'), { label: 'Build Sydney to Newcastle first', a: -3, g: 0.06, j: 10, e: -0.1, grp: { reg: 0.4, wk: 0.3 }, x: { 'inf.pt': 4 }, set: { 'inf.rail': ['add', 3] }, pro: ['Unions', 'Regional Australians'], con: ['Fiscal Hawks'] }] },
      { id: 'roads', label: 'Roads', cur: 0, options: [now('Current pipeline'), { label: '$3bn a year for congestion-busting roads', a: -3, g: 0.06, j: 9, i: 0.02, e: 0.1, grp: { wk: 0.4, fam: 0.3 }, x: { 'inf.congestion': -1 }, set: { 'inf.roads': ['add', 3] }, pro: ['Conservatives', 'Business Groups'], con: ['Environmentalists'] }] },
      { id: 'pricing', label: 'Congestion pricing', cur: 0, options: [now('None'), { label: 'Fund states to trial road user charging', a: 0.5, g: 0.02, e: 0.1, grp: { wk: -0.4 }, x: { 'inf.congestion': -2 }, pro: ['Economists'], con: ['Regional Australians'] }] },
    ],
  },
  {
    id: 'regions', name: 'Regional Australia', cat: 'Agriculture and Regions', icon: '🌾', issue: 'transport', desc: 'Regional roads, water, drought support and decentralisation.', ln: 'spend:infrastructure',
    measures: [
      { id: 'roads', label: 'Regional roads and bridges', cur: 0, options: [now('Roads to Recovery'), { label: 'Double Roads to Recovery', a: -0.8, j: 3, e: 0.1, grp: { reg: 1.4 }, x: { 'inf.roads': 3, 'inf.regionGap': -2 }, set: { 'inf.roads': ['add', 0.8] }, pro: ['Nationals', 'Regional Australians'] }] },
      { id: 'water', label: 'Water', cur: 0, options: [now('Murray–Darling Basin Plan with buybacks'), { label: 'End water buybacks', a: 0.2, e: 0.2, s: 0.2, grp: { reg: 1 }, pro: ['Farmers', 'Nationals'], con: ['Environmentalists'] }, { label: '$1.5bn for dams and pipelines', a: -1.5, j: 4, grp: { reg: 1.2 }, x: { 'inf.water': 6 }, set: { 'inf.water': ['add', 1.5] }, pro: ['Farmers', 'Nationals'] }] },
      { id: 'drought', label: 'Drought and disaster resilience', cur: 0, options: [now('Future Drought Fund'), { label: 'Farm household support and a $1bn resilience fund', a: -1, grp: { reg: 1 }, pro: ['Farmers', 'Nationals'] }] },
      { id: 'decentral', label: 'Decentralisation', cur: 0, options: [now('None'), { label: 'Move 5,000 public servants to regional cities', a: -0.4, j: 1, grp: { reg: 0.8, wk: -0.2 }, x: { 'inf.regionGap': -1 }, pro: ['Nationals', 'Regional Australians'], con: ['Public Service Unions'] }] },
    ],
  },
  {
    id: 'agriculture', name: 'Agriculture', cat: 'Agriculture and Regions', icon: '🐄', issue: 'economy', desc: 'Farm trade, live exports, biosecurity and farm workers.', ln: 'spend:other',
    measures: [
      { id: 'livesheep', label: 'Live sheep exports by sea', cur: 0, options: [now('Ending in 2028'), { label: 'Reverse the phase-out', g: 0.01, e: 0.2, s: 0.3, grp: { reg: 0.8 }, pro: ['Farmers', 'Nationals'], con: ['Animal Welfare Groups', 'Greens'] }, { label: 'End it now', j: -1, e: -0.1, s: -0.3, grp: { reg: -0.6 }, pro: ['Animal Welfare Groups', 'Greens'], con: ['Farmers'] }] },
      { id: 'biosecurity', label: 'Biosecurity', cur: 0, options: [now('Levy on importers'), { label: '$1bn for biosecurity and a farm levy', a: -0.6, grp: { reg: 0.4 }, pro: ['Farmers'] }] },
      { id: 'visa', label: 'Agriculture workers', cur: 0, options: [now('PALM scheme'), { label: 'A dedicated agriculture visa', j: 3, i: -0.02, w: -0.01, s: 0.1, grp: { reg: 0.8, biz: 0.4 }, pro: ['Farmers', 'Nationals'], con: ['Unions'] }] },
    ],
  },
  {
    id: 'digital', name: 'Digital And Communications', cat: 'Communications and Arts', icon: '📡', issue: 'transport', desc: 'NBN, online safety, social media age limits and the ABC.', ln: 'spend:other',
    measures: [
      { id: 'nbn', label: 'NBN', cur: 0, options: [now('Fibre upgrades on demand'), { label: 'Fibre to every premises by 2030', a: -2, g: 0.04, j: 6, e: -0.25, grp: { reg: 0.6, biz: 0.3 }, x: { 'inf.nbnSpeed': 40 }, set: { 'inf.nbn': ['add', 2] }, pro: ['Tech Sector', 'Regional Australians'] }, { label: 'Privatise the NBN', a: 1, e: 0.55, grp: { reg: -0.4 }, ln: 'spend:other', pro: ['Libertarians', 'Fiscal Hawks'], con: ['Unions', 'Regional Australians'] }] },
      { id: 'social', label: 'Social media for under-16s', cur: 0, options: [now('Banned from December 2025'), { label: 'Repeal the ban', s: -0.2, grp: { yng: 0.4, fam: -0.4 }, pro: ['Civil Libertarians', 'Tech Sector'], con: ['Parents Groups'] }] },
      { id: 'news', label: 'News bargaining', cur: 0, options: [now('Code in place'), { label: 'Digital platforms levy for journalism', a: 0.3, e: -0.2, grp: { biz: -0.2 }, pro: ['Teal Independents', 'Media Companies'], con: ['Tech Sector'] }] },
      { id: 'abc', label: 'ABC and SBS funding', cur: 0, options: [now('Five-year funding terms'), { label: 'Increase funding by 20%', a: -0.3, e: -0.2, s: -0.2, grp: { reg: 0.2 }, x: { 'dem.trustParl': 0.3 }, pro: ['Greens', 'Teal Independents'], con: ['Conservatives'] }, { label: 'Cut funding by 20%', a: 0.3, e: 0.3, s: 0.3, pro: ['Conservatives', 'One Nation'], con: ['Greens'] }] },
    ],
  },
  {
    id: 'arts', name: 'Arts And Sport', cat: 'Communications and Arts', icon: '🎭', issue: 'education', desc: 'Arts funding, live music and community sport.', ln: 'spend:other',
    measures: [
      { id: 'arts', label: 'Arts funding', cur: 0, options: [now('Revive cultural policy'), { label: 'A further $300m for creative industries', a: -0.3, j: 2, e: -0.15, s: -0.15, grp: { yng: 0.3 }, x: { cohesion: 0.3 }, pro: ['Social Progressives', 'Greens'] }] },
      { id: 'sport', label: 'Community sport', cur: 0, options: [now('Grants'), { label: 'Women’s sport facilities fund', a: -0.25, s: -0.1, grp: { fam: 0.3 }, x: { cohesion: 0.3 }, pro: ['Social Progressives'] }] },
    ],
  },
  // ================================================================ justice and policing
  {
    id: 'familyViolence', name: 'Ending Violence Against Women', cat: 'Justice and Policing', icon: '🟣', issue: 'crime', desc: 'Frontline services, legal aid and leaving-violence support.', ln: 'spend:justice',
    measures: [
      { id: 'frontline', label: 'Frontline services', cur: 0, options: [now('National Plan funding'), { label: 'Double frontline funding', a: -0.8, j: 2, e: -0.15, s: -0.2, grp: { fam: 0.8 }, x: { 'cr.fdv': -40, 'homeless.total': -1 }, set: { 'j.fdv': ['add', 0.8] }, pro: ['Social Progressives', 'Welfare Advocates'] }] },
      { id: 'legalAid', label: 'Legal aid', cur: 0, options: [now('Current funding'), { label: '$400m a year more for legal aid', a: -0.4, e: -0.2, grp: { low: 0.4 }, x: { 'cr.reoffend': -0.5 }, pro: ['Civil Libertarians', 'Welfare Advocates'] }] },
      { id: 'coercive', label: 'Coercive control', cur: 0, options: [now('Criminalised in some states'), { label: 'National coercive control offence', s: 0.05, grp: { fam: 0.4 }, x: { 'cr.fdv': -15 }, pro: ['Social Progressives', 'Law and Order'] }] },
    ],
  },
  {
    id: 'organisedCrime', name: 'Organised Crime And Policing', cat: 'Justice and Policing', icon: '🚔', issue: 'crime', desc: 'The AFP, drugs, guns and online scams.', ln: 'spend:justice',
    measures: [
      { id: 'afp', label: 'AFP funding', cur: 0, options: [now('Current funding'), { label: '$500m a year more for the AFP', a: -0.5, s: 0.2, x: { 'cr.organised': -3, 'cr.drug': -30 }, set: { 'j.afp': ['add', 0.5] }, pro: ['Law and Order', 'Conservatives'] }] },
      { id: 'scams', label: 'Scams', cur: 0, options: [now('Scams Prevention Framework'), { label: 'Banks must refund scam victims', g: -0.01, e: -0.2, grp: { ret: 0.6, fam: 0.2 }, x: { 'cr.fraud': -60, 'cr.cyber': -20 }, pro: ['Retirees', 'Consumer Groups'], con: ['Banks'] }] },
      { id: 'guns', label: 'Gun laws', cur: 0, options: [now('National Firearms Agreement'), { label: 'National firearms register and limits', a: -0.1, s: -0.2, grp: { reg: -0.4 }, x: { 'cr.violent': -10 }, pro: ['Social Progressives', 'Health Advocates'], con: ['Shooters'] }] },
      { id: 'drugs', label: 'Drug policy', cur: 0, options: [now('Criminal penalties for possession'), { label: 'Treat personal use as a health issue', a: 0.3, e: -0.1, s: -0.45, x: { 'cr.drug': -150, 'cr.incarc': -6 }, pro: ['Greens', 'Health Advocates', 'Civil Libertarians'], con: ['Law and Order', 'Religious Conservatives'] }, { label: 'Tougher penalties for dealers', a: -0.2, s: 0.4, x: { 'cr.drug': -20, 'cr.incarc': 5 }, pro: ['Law and Order', 'Conservatives'], con: ['Civil Libertarians'] }] },
    ],
  },
  {
    id: 'justiceReform', name: 'Justice Reform', cat: 'Justice and Policing', icon: '⚖️', issue: 'crime', desc: 'Youth justice, bail, sentencing and Closing the Gap justice targets.', ln: 'spend:justice',
    measures: [
      { id: 'age', label: 'Age of criminal responsibility', cur: 0, options: [now('10 in most states'), { label: 'Fund states to raise it to 14', a: -0.2, s: -0.4, x: { 'cr.indig': -40, 'cr.reoffend': -0.5 }, pro: ['First Nations Advocates', 'Greens', 'Health Advocates'], con: ['Law and Order'] }] },
      { id: 'justiceReinvestment', label: 'Justice reinvestment', cur: 0, options: [now('$80m program'), { label: '$300m a year for community programs', a: -0.3, s: -0.2, x: { 'cr.indig': -60, 'cr.reoffend': -1, 'ctg.employ': 0.4 }, set: { 'j.divert': ['add', 0.3] }, pro: ['First Nations Advocates', 'Welfare Advocates'] }] },
      { id: 'sentencing', label: 'Sentencing', cur: 0, options: [now('Judicial discretion'), { label: 'Mandatory minimums for violent offences', a: -0.4, s: 0.45, x: { 'cr.violent': -15, 'cr.incarc': 15, 'cr.safety': 0.2 }, set: { 'j.sentencing': 1 }, pro: ['Law and Order', 'Conservatives', 'One Nation'], con: ['Civil Libertarians', 'First Nations Advocates'] }] },
    ],
  },
  {
    id: 'security', name: 'National Security', cat: 'Justice and Policing', icon: '🛡️', issue: 'crime', desc: 'Counter-terrorism, foreign interference and hate speech.', ln: 'spend:justice',
    measures: [
      { id: 'hate', label: 'Hate speech and antisemitism', cur: 0, options: [now('Federal hate crime offences from 2025'), { label: 'National hate crimes taskforce and tougher penalties', a: -0.1, s: 0.1, x: { cohesion: 0.5 }, pro: ['Law and Order', 'Migrant Communities'], con: ['Civil Libertarians'] }] },
      { id: 'interference', label: 'Foreign interference', cur: 0, options: [now('Current laws'), { label: 'Register of foreign agents with real penalties', a: -0.05, s: 0.2, x: { 'dem.corrupt': -1 }, pro: ['Defence Hawks', 'Teal Independents'] }] },
      { id: 'cyber', label: 'Cyber security', cur: 0, options: [now('2023–2030 strategy'), { label: 'Mandatory standards and a $500m cyber fund', a: -0.5, g: -0.01, grp: { biz: -0.1 }, x: { 'cr.cyber': -40 }, pro: ['Tech Sector', 'Defence Hawks'] }] },
    ],
  },
  // ================================================================ immigration
  {
    id: 'migrationSettings', name: 'Migration Settings', cat: 'Immigration', icon: '🛂', issue: 'immigration', desc: 'Overall intake, skilled visas, students and regional settlement.', ln: 'spend:other',
    measures: [
      { id: 'level', label: 'Permanent intake', cur: 0, options: [now('185,000 a year'), { label: 'Cut to 140,000', a: -1.4, g: -0.06, j: -4, w: 0.02, e: 0.1, s: 0.4, grp: { rnt: 0.6, yng: 0.4, biz: -0.6 }, x: { cohesion: 0.3 }, set: { 'mig.perm': ['add', -45] }, pro: ['One Nation', 'Conservatives'], con: ['Business Groups', 'Migrant Communities'] }, { label: 'Raise to 220,000, weighted to skills', a: 1.2, g: 0.06, j: 6, w: -0.02, e: 0.2, s: -0.2, grp: { biz: 0.6, rnt: -0.4 }, set: { 'mig.perm': ['add', 35] }, pro: ['Business Groups', 'Migrant Communities'], con: ['One Nation'] }] },
      { id: 'students', label: 'International students', cur: 0, options: [now('Planning level of 295,000'), { label: 'Hard cap at 240,000', a: -0.8, g: -0.04, s: 0.25, grp: { rnt: 0.6, biz: -0.3 }, set: { 'mig.stud': ['add', -50] }, pro: ['One Nation', 'Conservatives'], con: ['Universities', 'Business Groups'] }, { label: 'No cap', a: 0.6, g: 0.03, s: -0.1, grp: { rnt: -0.4 }, set: { 'mig.stud': ['add', 40] }, pro: ['Universities'], con: ['One Nation'] }] },
      { id: 'regional', label: 'Regional settlement', cur: 0, options: [now('Regional visa incentives'), { label: 'Half of skilled visas for the regions', g: 0.01, grp: { reg: 0.8 }, x: { 'mig.regional': 10 }, pro: ['Nationals', 'Regional Australians'] }] },
      { id: 'skills', label: 'Skills in Demand visa', cur: 0, options: [now('Introduced in 2024'), { label: 'Fast-track trades for housing', g: 0.02, j: 3, x: { 'housing.supply': 4, 'mig.skillsFilled': 4 }, pro: ['Business Groups', 'Small Business'] }] },
    ],
  },
  {
    id: 'refugees', name: 'Refugees And Borders', cat: 'Immigration', icon: '⛵', issue: 'immigration', desc: 'The humanitarian program, offshore processing and visa cancellations.', ln: 'spend:other',
    measures: [
      { id: 'humanitarian', label: 'Humanitarian program', cur: 0, options: [now('20,000 places'), { label: 'Raise to 27,000', a: -0.4, e: -0.1, s: -0.45, set: { 'mig.hum': ['add', 7] }, pro: ['Greens', 'Migrant Communities', 'Religious Groups'], con: ['One Nation'] }, { label: 'Cut to 13,750', a: 0.3, s: 0.45, set: { 'mig.hum': ['add', -6.25] }, pro: ['One Nation', 'Conservatives'], con: ['Greens'] }] },
      { id: 'offshore', label: 'Offshore processing', cur: 0, options: [now('Nauru kept open'), { label: 'End offshore detention', a: 0.4, s: -0.55, x: { 'mig.offshore': -100, 'mig.boats': 120 }, pro: ['Greens', 'Social Progressives'], con: ['Conservatives', 'One Nation'] }] },
      { id: 'character', label: 'Visa cancellations on character grounds', cur: 0, options: [now('Ministerial direction'), { label: 'Automatic cancellation for serious offenders', s: 0.4, x: { 'cr.violent': -3 }, pro: ['Law and Order', 'Conservatives'], con: ['Civil Libertarians'] }] },
    ],
  },
  // ================================================================ defence
  {
    id: 'defenceCapability', name: 'Defence Capability', cat: 'Defence', icon: '🛡️', issue: 'defence', desc: 'Spending, AUKUS, the navy, drones and recruitment.', ln: 'spend:defence',
    measures: [
      { id: 'spend', label: 'Defence spending', cur: 0, options: [now('About 2% of GDP, rising to 2.33% by 2033'), { label: '2.5% of GDP by 2030', a: -13, g: 0.03, j: 12, i: 0.03, e: 0.2, s: 0.35, grp: { reg: 0.4, ret: 0.4 }, x: { 'def.ready': 6 }, set: { def: ['add', 0.5] }, pro: ['Defence Hawks', 'Conservatives'], con: ['Greens', 'Fiscal Hawks'] }, { label: '3% of GDP', a: -26, g: 0.04, j: 22, i: 0.06, e: 0.25, s: 0.45, grp: { reg: 0.6 }, x: { 'def.ready': 12 }, set: { def: ['add', 1] }, pro: ['Defence Hawks'], con: ['Greens', 'Fiscal Hawks', 'Economists'] }] },
      { id: 'aukus', label: 'AUKUS submarines', cur: 0, options: [now('Full program: $368bn to the 2050s'), { label: 'Review and redirect to drones and missiles', a: 3, j: -4, e: -0.1, s: -0.1, x: { 'def.ready': 2, 'def.aukus': -8 }, pro: ['Economists', 'Labor Left'], con: ['Defence Hawks'] }, { label: 'Withdraw from AUKUS', a: 6, j: -8, e: -0.2, s: -0.4, x: { 'def.ready': -6, 'def.aukus': -30 }, pro: ['Greens'], con: ['Defence Hawks', 'Conservatives', 'Labor Right'] }] },
      { id: 'recruit', label: 'ADF recruitment', cur: 0, options: [now('Allies may enlist'), { label: '$50,000 retention bonus and housing', a: -0.6, j: 3, s: 0.1, x: { 'def.personnel': 2 }, pro: ['Defence Hawks', 'Veterans'] }] },
      { id: 'industry', label: 'Sovereign defence industry', cur: 0, options: [now('Defence industry plan'), { label: 'Build missiles and drones in Australia', a: -1, g: 0.02, j: 6, grp: { reg: 0.3, wk: 0.3 }, x: { 'def.industry': 8 }, pro: ['Unions', 'Defence Hawks'] }] },
    ],
  },
  {
    id: 'foreignAid', name: 'Foreign Aid And The Pacific', cat: 'Defence', icon: '🌏', issue: 'defence', desc: 'Overseas aid, the Pacific and climate finance.', ln: 'spend:other',
    measures: [
      { id: 'aid', label: 'Overseas aid', cur: 0, options: [now('About 0.19% of national income'), { label: 'Lift to 0.5% by 2030', a: -4.5, e: -0.3, s: -0.3, pro: ['Greens', 'Religious Groups', 'Aid Agencies'], con: ['One Nation', 'Fiscal Hawks'] }, { label: 'Cut aid by a third', a: 1.6, e: 0.3, s: 0.35, pro: ['One Nation', 'Fiscal Hawks'], con: ['Aid Agencies'] }] },
      { id: 'pacific', label: 'Pacific engagement', cur: 0, options: [now('Pacific Engagement Visa'), { label: 'Pacific infrastructure and policing fund', a: -0.6, s: 0.1, x: { 'def.ready': 1 }, pro: ['Defence Hawks', 'Aid Agencies'] }] },
    ],
  },
  // ================================================================ indigenous affairs
  {
    id: 'closingGap', name: 'Closing The Gap', cat: 'Indigenous Affairs', icon: '🪃', issue: 'welfare', desc: 'Community-controlled health, remote jobs, housing and voice arrangements.', ln: 'spend:other',
    measures: [
      { id: 'health', label: 'Aboriginal community-controlled health', cur: 0, options: [now('Current funding'), { label: 'Double funding over four years', a: -0.6, s: -0.2, x: { 'ctg.life': -0.3, 'ctg.childMort': -0.2 }, pro: ['First Nations Advocates', 'Health Advocates'] }] },
      { id: 'jobs', label: 'Remote jobs', cur: 0, options: [now('Remote Jobs and Economic Development Program'), { label: '3,000 more paid remote jobs', a: -0.5, j: 3, e: -0.15, x: { 'ctg.employ': 1.5 }, pro: ['First Nations Advocates'] }] },
      { id: 'housing', label: 'Remote housing', cur: 0, options: [now('Remote housing agreement in NT'), { label: '$1bn for remote housing', a: -0.25, j: 1, x: { 'ctg.life': -0.1, 'homeless.total': -1 }, pro: ['First Nations Advocates'] }] },
      { id: 'voice', label: 'Voice and treaty', cur: 0, options: [now('No national body after the 2023 referendum'), { label: 'Legislate a national advisory body', a: -0.05, s: -0.4, x: { cohesion: -0.2 }, pro: ['First Nations Advocates', 'Greens', 'Teal Independents'], con: ['Conservatives', 'One Nation'] }, { label: 'A national truth-telling commission', a: -0.03, s: -0.35, pro: ['First Nations Advocates', 'Greens'], con: ['Conservatives'] }] },
    ],
  },
  // ================================================================ democracy and integrity
  {
    id: 'integrityReform', name: 'Integrity And Transparency', cat: 'Democracy and Integrity', icon: '🔍', issue: 'integrity', desc: 'Donations, lobbying, the NACC and politicians’ expenses.', ln: 'spend:other',
    measures: [
      { id: 'donations', label: 'Political donations', cur: 0, options: [now('Caps and $5,000 disclosure from 2026'), { label: 'Real-time disclosure of everything over $1,000', a: -0.02, s: -0.1, x: { 'dem.corrupt': -3, 'dem.trustPol': 1 }, set: { 'd.donations': 0 }, pro: ['Teal Independents', 'Greens'], con: ['Major Party Machines'] }, { label: 'Ban corporate and union donations', a: -0.05, s: -0.1, x: { 'dem.corrupt': -4, 'dem.trustPol': 1.5 }, set: { 'd.donations': 0 }, pro: ['Teal Independents', 'Greens'], con: ['Unions', 'Business Groups'] }] },
      { id: 'nacc', label: 'NACC public hearings', cur: 0, options: [now('Only in exceptional circumstances'), { label: 'Public hearings when in the public interest', s: -0.1, x: { 'dem.corrupt': -3, 'dem.trustParl': 1.5 }, pro: ['Teal Independents', 'Greens'], con: ['Major Party Machines'] }] },
      { id: 'lobbying', label: 'Lobbyists', cur: 0, options: [now('Register for third-party lobbyists'), { label: 'Publish ministers’ diaries and ban success fees', x: { 'dem.corrupt': -2, 'dem.trustPol': 1 }, pro: ['Teal Independents'], con: ['Lobbyists'] }] },
      { id: 'truth', label: 'Truth in political advertising', cur: 0, options: [now('Not federally in force'), { label: 'Make misleading political ads an offence', a: -0.02, s: -0.1, x: { 'dem.trustPol': 1.5 }, set: { 'd.truth': 1 }, pro: ['Teal Independents', 'Greens'], con: ['Civil Libertarians'] }] },
    ],
  },
  {
    id: 'electoralReform', name: 'Electoral Reform', cat: 'Democracy and Integrity', icon: '🗳️', issue: 'integrity', desc: 'Voting age, terms, voter ID and the Senate.', ln: 'spend:other',
    measures: [
      { id: 'age', label: 'Voting age', cur: 0, options: [now('18'), { label: 'Optional voting from 16', s: -0.3, grp: { yng: 0.8 }, x: { 'el.enrol': 0.3 }, set: { 'd.votingAge': 16 }, pro: ['Greens', 'Young Voters'], con: ['Conservatives'] }] },
      { id: 'terms', label: 'Parliamentary terms', cur: 0, options: [now('Up to 3 years'), { label: 'Hold a referendum on fixed four-year terms', a: -0.3, x: { 'dem.sat': 0.5 }, pro: ['Business Groups', 'Economists'] }] },
      { id: 'voterId', label: 'Voter ID', cur: 0, options: [now('Not required'), { label: 'Require voter ID at polling places', a: -0.15, s: 0.4, grp: { ret: 0.2, low: -0.3 }, x: { 'el.turnout': -0.8 }, set: { 'd.voterId': 1 }, pro: ['Conservatives', 'One Nation'], con: ['Civil Libertarians', 'First Nations Advocates'] }] },
      { id: 'prisoners', label: 'Prisoner voting', cur: 0, options: [now('Sentences under three years'), { label: 'All prisoners can vote', s: -0.3, set: { 'd.prisoners': 2 }, pro: ['Civil Libertarians', 'Greens'], con: ['Law and Order'] }, { label: 'No prisoners vote', s: 0.3, set: { 'd.prisoners': 0 }, pro: ['Law and Order', 'One Nation'], con: ['Civil Libertarians'] }] },
    ],
  },
  {
    id: 'parliamentStandards', name: 'Parliamentary Standards', cat: 'Democracy and Integrity', icon: '🏛️', issue: 'integrity', desc: 'MPs’ conduct, pay and the standards commission.', ln: 'spend:other',
    measures: [
      { id: 'commission', label: 'Parliamentary Standards Commission', cur: 0, options: [now('Independent Parliamentary Standards Commission from 2024'), { label: 'Give it power to suspend MPs', s: -0.05, x: { 'dem.trustParl': 1.5 }, pro: ['Teal Independents'], con: ['Major Party Machines'] }] },
      { id: 'pay', label: 'MPs’ pay', cur: 0, options: [now('Set by the Remuneration Tribunal'), { label: 'Freeze MPs’ pay for two years', a: 0.01, x: { 'dem.trustPol': 1 }, pro: ['One Nation', 'Teal Independents'] }] },
      { id: 'secondJobs', label: 'Second jobs', cur: 0, options: [now('Allowed with disclosure'), { label: 'Ban paid second jobs for MPs', x: { 'dem.corrupt': -1, 'dem.trustPol': 0.5 }, pro: ['Teal Independents', 'Greens'] }] },
    ],
  },
  // ================================================================ added: fiscal rules, super, water, health workforce, online safety, consumers
  {
    id: 'fiscalRules', name: 'Fiscal Rules And Debt', cat: 'Tax', icon: '📉', issue: 'economy', desc: 'Lock in how surpluses are used: paying down debt, a sovereign fund, and savings across government.', ln: 'spend:other',
    measures: [
      { id: 'surplusRule', label: 'Surplus rule', cur: 0, options: [now('No legislated rule'), { label: 'Legislate that every surplus pays down gross debt', a: 1.2, i: -0.03, e: 0.3, grp: { biz: 0.6, ret: 0.3 }, x: { 'biz.score': 0.4 }, pro: ['Fiscal Hawks', 'Economists', 'Business Groups'], con: ['Labor Left', 'Welfare Advocates'] }, { label: 'Split surpluses: half to debt, half to a sovereign fund', a: 0.6, e: 0.15, grp: { biz: 0.3, yng: 0.3 }, pro: ['Economists'], con: ['Welfare Advocates'] }] },
      { id: 'efficiency', label: 'Public service efficiency dividend', cur: 0, options: [now('None'), { label: '2% a year across departments', a: 2.6, j: -6, e: 0.35, grp: { wk: -0.4 }, x: { 'dem.trustPol': -0.3 }, pro: ['Fiscal Hawks'], con: ['Unions', 'Public Service Association'] }, { label: 'Rebuild the public service and cut consultants', a: 0.8, j: 3, e: -0.15, x: { 'dem.corrupt': -0.5 }, pro: ['Unions', 'Teal Independents'], con: ['Business Groups'] }] },
      { id: 'buyback', label: 'Debt buyback', cur: 0, options: [now('Bonds held to maturity'), { label: 'Buy back $20bn of bonds early', a: -0.4, i: -0.02, e: 0.2, grp: { biz: 0.3 }, pro: ['Fiscal Hawks'], con: ['Economists'] }] },
    ],
  },
  {
    id: 'superannuation', name: 'Superannuation', cat: 'Tax', icon: '🏦', issue: 'economy', desc: 'Payday super, tax breaks on big balances and super for carers.', ln: 'tax:super',
    measures: [
      { id: 'payday', label: 'Paying super', cur: 0, options: [now('Paid quarterly'), { label: 'Payday super: paid with wages', a: -0.1, w: 0.02, e: -0.1, grp: { wk: 0.8, yng: 0.4 }, pro: ['Unions'], con: ['Small Business'] }] },
      { id: 'big', label: 'Tax on balances over $3 million', cur: 0, options: [now('Concessional rate on all balances'), { label: 'Extra 15% on earnings above $3m', a: 2.3, e: -0.3, grp: { ret: -0.6, biz: -0.4 }, pro: ['Economists', 'Labor Left', 'Greens'], con: ['Retirees', 'Fiscal Conservatives', 'Conservatives'] }, { label: 'Cut the concession for the top 1%', a: 3.4, e: -0.45, grp: { ret: -0.9, biz: -0.6 }, pro: ['Greens', 'Welfare Advocates'], con: ['Retirees', 'Business Groups'] }] },
      { id: 'ppl', label: 'Super on Paid Parental Leave', cur: 0, options: [now('Not paid'), { label: 'Pay super on government parental leave', a: -0.4, e: -0.15, s: -0.1, grp: { fam: 0.8, yng: 0.4 }, pro: ['Social Progressives', 'Unions'] }] },
    ],
  },
  {
    id: 'waterSecurity', name: 'Water Security', cat: 'Agriculture and Regions', icon: '💧', issue: 'climate', desc: 'The Murray–Darling, new dams and drought resilience.', ln: 'spend:regional',
    measures: [
      { id: 'basin', label: 'Murray–Darling water', cur: 0, options: [now('Current Basin Plan'), { label: 'Buy back 450GL for the environment', a: -1.1, e: -0.2, grp: { reg: -0.9 }, x: { 'env.pollution': -1 }, pro: ['Environmentalists', 'Greens'], con: ['Farmers', 'Nationals'] }, { label: 'Pause buybacks, fund efficiency projects instead', a: -0.6, e: 0.15, grp: { reg: 0.8 }, pro: ['Farmers', 'Nationals'], con: ['Environmentalists'] }] },
      { id: 'dams', label: 'Dams and pipelines', cur: 0, options: [now('Case by case'), { label: '$3bn National Water Grid fund', a: -0.8, j: 4, e: 0.15, grp: { reg: 1.2 }, x: { 'inf.water': 2, 'inf.regionGap': -0.5 }, pro: ['Farmers', 'Nationals', 'Regional Australians'], con: ['Environmentalists'] }] },
      { id: 'drought', label: 'Drought resilience', cur: 0, options: [now('Future Drought Fund'), { label: 'Double the Future Drought Fund grants', a: -0.25, grp: { reg: 0.7 }, pro: ['Farmers'] }] },
    ],
  },
  {
    id: 'healthWorkforce', name: 'Health Workforce', cat: 'Health', icon: '🩺', issue: 'health', desc: 'Doctors in the bush, nurses’ pay and training places.', ln: 'spend:health',
    measures: [
      { id: 'gps', label: 'GP training', cur: 0, options: [now('Current training places'), { label: '1,000 bonded GP places for the regions', a: -0.5, e: -0.05, grp: { reg: 1 }, x: { 'h.gpDelay': -0.8, 'inf.regionGap': -0.6 }, pro: ['Health Advocates', 'Regional Australians'] }] },
      { id: 'nurses', label: 'Nurses and midwives', cur: 0, options: [now('Award rates'), { label: 'Fund a 10% pay rise for aged care and hospital nurses', a: -2.4, w: 0.04, i: 0.02, e: -0.25, grp: { wk: 0.8, ret: 0.5 }, x: { 'h.edOnTime': 1.5, 'h.aged': 2 }, pro: ['Nurses and Midwives Association', 'Unions'], con: ['Fiscal Hawks'] }] },
      { id: 'scope', label: 'Pharmacists and nurse practitioners', cur: 0, options: [now('Limited prescribing'), { label: 'Let pharmacists treat common conditions', a: 0.1, e: 0.05, grp: { fam: 0.4, reg: 0.4 }, x: { 'h.gpDelay': -0.4 }, pro: ['Consumer Groups'], con: ['Health Advocates'] }] },
    ],
  },
  {
    id: 'onlineSafety', name: 'Online Safety', cat: 'Communications and Arts', icon: '📱', issue: 'crime', desc: 'Children on social media, scams and the tech giants.', ln: 'spend:other',
    measures: [
      { id: 'age', label: 'Social media minimum age', cur: 0, options: [now('No minimum in law'), { label: 'Ban under-16s from social media', a: -0.1, s: 0.2, grp: { fam: 1, yng: -0.6 }, pro: ['Families', 'Conservatives'], con: ['Civil Libertarians', 'Tech Sector', 'Young Voters'] }] },
      { id: 'scams', label: 'Scams', cur: 0, options: [now('Voluntary codes'), { label: 'Make banks and platforms refund scam losses', a: -0.05, e: -0.15, grp: { ret: 0.8, low: 0.4 }, x: { 'cr.cyber': -3 }, pro: ['Consumer Groups', 'Retirees'], con: ['Business Groups'] }] },
      { id: 'news', label: 'Digital platforms and news', cur: 0, options: [now('News bargaining code'), { label: 'A levy on platforms that do not pay for news', a: 0.3, e: -0.1, pro: ['Media Companies'], con: ['Tech Sector'] }] },
    ],
  },
  {
    id: 'consumers', name: 'Supermarkets And Consumers', cat: 'Economy and Industry', icon: '🛒', issue: 'economy', desc: 'Grocery prices, unit pricing and price gouging.', ln: 'spend:other',
    measures: [
      { id: 'code', label: 'Grocery code of conduct', cur: 0, options: [now('Mandatory code with fines'), { label: 'Ban excessive pricing, with divestiture as a last resort', e: -0.35, grp: { fam: 0.9, low: 0.6 }, x: { 'biz.score': -0.3 }, pro: ['Consumer Groups', 'Greens', 'One Nation'], con: ['Business Groups', 'Economists'] }] },
      { id: 'unit', label: 'Unit pricing and shrinkflation', cur: 0, options: [now('Unit pricing in big stores'), { label: 'Flag shrinkflation and extend unit pricing online', a: -0.02, grp: { fam: 0.4, ret: 0.3 }, pro: ['Consumer Groups'] }] },
    ],
  },
  // ================================================================ the public sector and direct employment
  {
    id: 'publicService', name: 'The Public Service', cat: 'Employment and Workplace', icon: '🏛️', issue: 'economy', desc: 'How many people the government employs directly, and whether it relies on consultants.', ln: 'spend:other',
    measures: [
      { id: 'staff', label: 'Public service staffing', cur: 0, options: [now('About 190,000 Commonwealth public servants'), { label: 'Hire 20,000 more, replacing consultants', a: -0.5, j: 16, jd: 20, e: -0.3, grp: { wk: 0.2 }, x: { 'dept.score': 3 }, pro: ['Unions', 'Labor Left', 'Greens'], con: ['Fiscal Hawks'] }, { label: 'Cut 30,000 public service jobs', a: 4.2, j: -36, jd: -30, g: -0.02, e: 0.5, grp: { wk: -0.3 }, x: { 'dept.score': -6 }, pro: ['Fiscal Hawks', 'Libertarians'], con: ['Unions', 'Welfare Advocates'] }] },
      { id: 'consultants', label: 'Consultants and labour hire', cur: 0, options: [now('About $4bn a year'), { label: 'Halve consultant spending', a: 1.8, j: -4, e: -0.1, x: { 'dept.score': 1 }, pro: ['Unions', 'Teal Independents', 'Greens'], con: ['Business Groups'] }] },
      { id: 'pay', label: 'Public service pay', cur: 0, options: [now('Bargained increases (about 3.8% a year)'), { label: 'Freeze pay for two years', a: 1.6, j: -2, w: -0.05, e: 0.3, grp: { wk: -0.3 }, pro: ['Fiscal Hawks'], con: ['Unions'] }, { label: 'An extra 3% for frontline staff', a: -0.9, j: 2, w: 0.04, e: -0.2, grp: { wk: 0.2 }, pro: ['Unions'] }] },
      { id: 'regional', label: 'Where public servants work', cur: 0, options: [now('Mostly Canberra and the capitals'), { label: 'Move 5,000 jobs to regional centres', a: -0.3, j: 1, jd: 0.5, e: 0, grp: { reg: 0.5 }, pro: ['Nationals', 'Regional Voters'], con: ['Unions'] }] },
    ],
  },
  {
    id: 'careWorkforce', name: 'Care Workforce', cat: 'Employment and Workplace', icon: '🧑‍⚕️', issue: 'health', desc: 'Pay and staffing for aged care, childcare and disability support workers, most of it funded by government.', ln: 'spend:health',
    measures: [
      { id: 'pay', label: 'Care worker pay', cur: 0, options: [now('Recent award increases'), { label: 'Fund a further 10% pay rise', a: -3, j: 8, w: 0.08, e: -0.4, grp: { wk: 0.3, fam: 0.1, ret: 0.15 }, x: { 'h.agedWait': -2 }, pro: ['Unions', 'Labor Left', 'Greens'], con: ['Fiscal Hawks'] }, { label: 'Fund a 25% pay rise', a: -7.5, j: 18, w: 0.18, i: 0.04, e: -0.6, grp: { wk: 0.6, fam: 0.2, ret: 0.3 }, x: { 'h.agedWait': -5 }, pro: ['Unions', 'Greens'], con: ['Fiscal Hawks', 'Economists'] }] },
      { id: 'staffing', label: 'Staffing ratios', cur: 0, options: [now('215 care minutes a day in aged care'), { label: 'Raise to 250 minutes, with a registered nurse 24/7', a: -2.2, j: 22, jd: 20, e: -0.3, grp: { ret: 0.5, fam: 0.2 }, x: { 'h.agedWait': -3 }, pro: ['Unions', 'Seniors Groups'] }] },
      { id: 'pipeline', label: 'Training care workers', cur: 0, options: [now('Fee-free TAFE care courses'), { label: 'Paid traineeships for 30,000 care workers', a: -0.9, j: 30, jd: 25, e: -0.2, grp: { yng: 0.3, low: 0.2 }, x: { 'jobs.skilled': 0.3 }, pro: ['Unions', 'Educators'] }] },
    ],
  },
  {
    id: 'publicBuilder', name: 'Public Home Building', cat: 'Housing', icon: '🏗️', issue: 'housing', desc: 'A national public builder that builds homes itself, employing its own construction workforce.', ln: 'spend:housing',
    measures: [
      { id: 'builder', label: 'A national public builder', cur: 0, options: [now('Grants to community housing providers'), { label: 'Build 20,000 public homes a year', a: -6, j: 45, jd: 25, g: 0.06, i: 0.04, e: -0.5, grp: { rnt: 1.2, low: 0.8, yng: 0.4 }, x: { 'homeless.total': -12, 'housing.supply': 10 }, pro: ['Greens', 'Unions', 'Labor Left'], con: ['Fiscal Hawks', 'Property Council'] }, { label: 'Build 50,000 public homes a year', a: -15, j: 110, jd: 60, g: 0.12, i: 0.12, e: -0.8, grp: { rnt: 2.4, low: 1.6, yng: 0.9 }, x: { 'homeless.total': -30, 'housing.supply': 25 }, pro: ['Greens', 'Unions'], con: ['Fiscal Hawks', 'Property Council', 'Economists'] }] },
      { id: 'prefab', label: 'Public factory-built homes', cur: 0, options: [now('None'), { label: 'Public modular home factories in the regions', a: -0.8, j: 6, jd: 4, e: -0.2, grp: { reg: 0.4, rnt: 0.2 }, x: { 'housing.supply': 2 }, pro: ['Unions', 'Regional Voters'] }] },
      { id: 'land', label: 'Public land for housing', cur: 0, options: [now('Ad hoc sales'), { label: 'Release Commonwealth land for public and affordable homes', a: 0.3, j: 2, e: -0.1, grp: { rnt: 0.3, yng: 0.2 }, x: { 'housing.supply': 3 }, pro: ['Greens', 'Housing Advocates'] }] },
    ],
  },
];

export const CATEGORIES = [
  'Tax', 'Social Services', 'Health', 'Education', 'Housing', 'Employment and Workplace', 'Economy and Industry', 'Environment and Energy', 'Infrastructure',
  'Agriculture and Regions', 'Communications and Arts', 'Justice and Policing', 'Immigration', 'Defence', 'Indigenous Affairs', 'Democracy and Integrity',
] as const;

/** Ready-made packages to start from. picks: policy id → measure id → option index. */
export const TEMPLATES: { id: string; name: string; icon: string; desc: string; picks: Record<string, Record<string, number>> }[] = [
  { id: 'costOfLiving', name: 'Cost Of Living Package', icon: '🛒', desc: 'Energy rebates, cheaper medicines and more Rent Assistance.', picks: { costOfLiving: { energyRebate: 1 }, medicines: { copay: 1 }, renters: { cra: 1 } } },
  { id: 'housingPlan', name: 'Housing Affordability Plan', icon: '🏗️', desc: 'Social housing, faster approvals and modular homes.', picks: { housingSupply: { social: 1, incentives: 1, prefab: 1 }, homelessness: { first: 1 } } },
  { id: 'medicarePlan', name: 'Fix Medicare', icon: '🩺', desc: 'Free GP visits, urgent care and hospital funding.', picks: { medicareRenewal: { bulk: 1, urgent: 1, gps: 1 }, hospitals: { elective: 1 } } },
  { id: 'climatePlan', name: 'Climate Action Plan', icon: '🌏', desc: 'A stronger target, faster Safeguard cuts and more renewables.', picks: { netZero: { target: 1, safeguard: 1 }, cleanEnergy: { batteries: 1, cis: 1, transmission: 1 } } },
  { id: 'smallBiz', name: 'Small Business Boost', icon: '🏪', desc: 'A bigger instant asset write-off, less red tape and faster payments.', picks: { smallBusiness: { writeoff: 1, redTape: 1, payments: 1, energy: 1 } } },
  { id: 'toughCrime', name: 'Tough On Crime', icon: '🚔', desc: 'AFP funding, dealer penalties and mandatory minimums.', picks: { organisedCrime: { afp: 1, drugs: 2 }, justiceReform: { sentencing: 1 }, refugees: { character: 1 } } },
  { id: 'integrity', name: 'Clean Up Politics', icon: '🔍', desc: 'Real-time donations, NACC hearings and truth in advertising.', picks: { integrityReform: { donations: 1, nacc: 1, lobbying: 1, truth: 1 } } },
  { id: 'families', name: 'Working Families', icon: '👨‍👩‍👧', desc: 'Cheaper childcare, longer parental leave and family payments.', picks: { childcareReform: { universal: 1 }, families: { ppl: 2, ftb: 1 } } },
  { id: 'budgetRepair', name: 'Budget Repair', icon: '📉', desc: 'Cap NDIS growth, tighten the pension assets test and gas royalties.', picks: { disability: { growth: 1 }, pensions: { rate: 2 }, resourcesTax: { gas: 2 } } },
  { id: 'regional', name: 'Back The Bush', icon: '🌾', desc: 'Regional roads, water and drought support.', picks: { regions: { roads: 1, water: 2, drought: 1 }, medicareRenewal: { gps: 1 } } },
  { id: 'migration', name: 'Sustainable Migration', icon: '🛂', desc: 'A lower intake, a student cap and regional settlement.', picks: { migrationSettings: { level: 1, students: 1, regional: 1 } } },
  { id: 'skills', name: 'Skills For The Future', icon: '🛠️', desc: 'More fee-free TAFE, apprentice incentives and research.', picks: { skillsTafe: { tafe: 1, apprentices: 1 }, tertiary: { research: 1 } } },
];
