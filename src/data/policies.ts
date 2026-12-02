import type { JurId } from '../engine/jur';
import { CATALOGUE, CATEGORIES, TEMPLATES, type CatFx, type CatOption, type CatPolicy, type GroupKey } from './catalogue';
import { PORTFOLIOS } from './australia';
import { pack } from './statePack';
import { programsOf, type ProgramDef } from './programs';
import { ideasFor } from './ideas';

/** The parliament the policy world is set up for, and its economy against Australia's ($2,650bn). */
let JUR_ID: JurId = 'federal';
let GDP_K = 1;

// Policy areas for the bill builder. Each area has provisions the player sets, and a
// model that turns them into a costing (budget effect per year, $bn) and projected
// effects on the economy and on voter groups. Positive `annual` = revenue (improves
// the budget); negative = cost.

export type GroupId = 'workers' | 'families' | 'retirees' | 'business' | 'young' | 'regional' | 'renters' | 'lowIncome';
export const GROUPS: { id: GroupId; name: string; weight: number }[] = [
  { id: 'workers', name: 'Workers', weight: 0.3 },
  { id: 'families', name: 'Families', weight: 0.2 },
  { id: 'retirees', name: 'Retirees', weight: 0.18 },
  { id: 'business', name: 'Business owners', weight: 0.07 },
  { id: 'young', name: 'Young people', weight: 0.15 },
  { id: 'regional', name: 'Regional Australians', weight: 0.12 },
  { id: 'renters', name: 'Renters', weight: 0.15 },
  { id: 'lowIncome', name: 'Low-income households', weight: 0.15 },
];

export interface Provision {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  unit?: string;
  /** discrete choices instead of a slider */
  options?: { value: number; label: string }[];
  /** what a strongly left (econ -10) or right (econ +10) party would choose */
  left: number;
  right: number;
  help?: string;
  /** catalogue measures: the options' effects, and which one is current law */
  choices?: CatOption[];
  current?: number;
  /** funding levers: effects per unit */
  perUnit?: CatFx;
}

export interface PolicyEffect {
  /** $bn per year at full effect: + revenue / − cost */
  annual: number;
  growth: number;
  unemployment: number;
  inflation: number;
  wages: number;
  groups: Partial<Record<GroupId, number>>;
  /** where the bill sits: econ −1 (left) .. +1 (right), social −1 (progressive) .. +1 (conservative) */
  lean: { econ: number; social: number };
  goal: string;
}

export interface PolicyArea {
  id: string;
  category?: string;
  desc?: string;
  /** a policy from the catalogue (options), the funding levers, or a package of several */
  kind?: 'catalogue' | 'funding' | 'package';
  components?: string[];
  name: string;
  issue: string;
  icon: string;
  provisions: Provision[];
  model: (p: Record<string, number>) => PolicyEffect;
  title: (p: Record<string, number>) => string;
  /** the budget line a slider policy's money lands on (when not set per provision) */
  line?: string;
}


const sgn = (x: number) => (x > 0 ? 1 : x < 0 ? -1 : 0);
const clampLean = (x: number) => Math.max(-1, Math.min(1, x));

/** Every bill also chooses when it starts and how quickly it phases in. */
export const TIMING: Provision[] = [
  { id: 'start', label: 'Starts', min: 0, max: 2, step: 1, default: 0, left: 0, right: 0, options: [{ value: 0, label: 'Next financial year' }, { value: 1, label: 'In 1 year' }, { value: 2, label: 'In 2 years' }] },
  { id: 'phase', label: 'Phased in over', min: 1, max: 4, step: 1, default: 1, left: 1, right: 1, options: [{ value: 1, label: 'Immediately' }, { value: 2, label: '2 years' }, { value: 3, label: '3 years' }, { value: 4, label: '4 years' }] },
];

export const POLICY_AREAS: PolicyArea[] = [
  {
    id: 'incomeTax',
    name: 'Income tax',
    issue: 'economy',
    icon: '💵',
    provisions: [
      { id: 'low', label: 'Lower and middle tax rates', min: -5, max: 5, step: 0.5, default: -1, unit: 'pts', left: 0.5, right: -3, help: 'Change to the 16% and 30% brackets' },
      { id: 'top', label: 'Top marginal rate', min: -8, max: 8, step: 0.5, default: 0, unit: 'pts', left: 3, right: -4 },
      { id: 'threshold', label: 'Tax-free threshold', min: -5000, max: 15000, step: 1000, default: 0, unit: '$', left: 3000, right: 2000 },
      { id: 'mid', label: '30% bracket only', min: -6, max: 6, step: 0.5, default: 0, unit: 'pts', left: 0, right: 0, help: 'On top of the change to the lower and middle rates' },
      { id: 'third', label: '37% bracket rate', min: -7, max: 5, step: 0.5, default: 0, unit: 'pts', left: 1, right: -3 },
      { id: 't3', label: 'Where the 37% bracket starts', min: -20000, max: 40000, step: 5000, default: 0, unit: '$', left: 0, right: 15000 },
      { id: 't4', label: 'Where the top rate starts', min: -40000, max: 60000, step: 5000, default: 0, unit: '$', left: -10000, right: 20000 },
      { id: 'lito', label: 'Low income tax offset', min: -700, max: 1000, step: 50, default: 0, unit: '$', left: 300, right: 0 },
    ],
    model: (p) => ({
      annual: p.low * 6 + (p.mid ?? 0) * 4.2 + p.top * 2.2 - (p.threshold / 1000) * 1.9 + (p.third ?? 0) * 1.6 - ((p.t3 ?? 0) / 1000) * 0.14 - ((p.t4 ?? 0) / 1000) * 0.08 - ((p.lito ?? 0) / 100) * 0.6,
      growth: -p.low * 0.04 - (p.mid ?? 0) * 0.028 - p.top * 0.015 + (p.threshold / 1000) * 0.01,
      unemployment: p.low * 0.015 + (p.mid ?? 0) * 0.01,
      inflation: -p.low * 0.03 - (p.mid ?? 0) * 0.02 + (p.threshold / 1000) * 0.008,
      wages: 0,
      groups: { workers: -p.low * 1.1 - (p.mid ?? 0) * 0.8 + (p.threshold / 1000) * 0.35 - (p.third ?? 0) * 0.3 + ((p.t3 ?? 0) / 10000) * 0.3, lowIncome: (p.threshold / 1000) * 0.5 - p.low * 0.6 + ((p.lito ?? 0) / 100) * 0.4, business: -p.top * 0.35 - (p.third ?? 0) * 0.2 + ((p.t4 ?? 0) / 10000) * 0.3, retirees: -p.low * 0.2, young: -p.low * 0.5 + (p.threshold / 1000) * 0.2 },
      lean: { econ: clampLean(-(p.low * 0.12 + (p.mid ?? 0) * 0.08 + p.top * 0.1 + (p.third ?? 0) * 0.08) - (p.threshold / 1000) * 0.03 + ((p.t4 ?? 0) / 10000) * 0.05 - ((p.lito ?? 0) / 100) * 0.03), social: 0 },
      goal: p.low < 0 || (p.mid ?? 0) < 0 || p.threshold > 0 ? 'Cost-of-living relief for taxpayers' : 'Raise revenue to repair the budget',
    }),
    title: (p) => (p.low < 0 || p.threshold > 0 ? 'Treasury Laws Amendment (Tax Relief) Bill' : p.top > 0 ? 'Income Tax Rates Amendment (Fairer Tax) Bill' : 'Income Tax Amendment Bill'),
  },
  {
    id: 'companyTax',
    name: 'Company tax',
    issue: 'economy',
    icon: '🏢',
    provisions: [
      { id: 'rate', label: 'Company tax rate (large business, now 30%)', min: -10, max: 5, step: 1, default: -2, unit: 'pts', left: 2, right: -5 },
      { id: 'small', label: 'Small business rate (now 25%)', min: -10, max: 5, step: 1, default: 0, unit: 'pts', left: 0, right: -3 },
      { id: 'writeoff', label: 'Instant asset write-off threshold', min: 0, max: 150, step: 10, default: 20, unit: '$k', left: 20, right: 80 },
    ],
    model: (p) => ({
      annual: p.rate * 3.6 + (p.small ?? 0) * 1.2 - p.writeoff * 0.025,
      growth: -p.rate * 0.045 - (p.small ?? 0) * 0.02 + p.writeoff * 0.001,
      unemployment: p.rate * 0.02 - p.writeoff * 0.0005,
      inflation: 0,
      wages: -p.rate * 0.03,
      groups: { business: -p.rate * 1.4 - (p.small ?? 0) * 0.8 + p.writeoff * 0.012, workers: p.rate * 0.15, lowIncome: p.rate * 0.1 },
      lean: { econ: clampLean(-p.rate * 0.12 - (p.small ?? 0) * 0.06 + p.writeoff * 0.003), social: 0 },
      goal: p.rate < 0 ? 'Boost investment and business competitiveness' : 'Make big business pay its share',
    }),
    title: (p) => (p.rate < 0 ? 'Treasury Laws Amendment (Business Investment) Bill' : 'Corporations Tax Amendment (Fair Share) Bill'),
  },
  {
    id: 'gst',
    name: 'GST',
    issue: 'economy',
    icon: '🧾',
    provisions: [
      { id: 'rate', label: 'GST rate change (now 10%)', min: -3, max: 5, step: 0.5, default: 1, unit: 'pts', left: 0, right: 2 },
      { id: 'food', label: 'Fresh food, health and education', min: 0, max: 1, step: 1, default: 0, options: [{ value: 0, label: 'Stay GST-free' }, { value: 1, label: 'Broaden the base (tax them)' }], left: 0, right: 0 },
    ],
    model: (p) => ({
      annual: p.rate * 9 + (p.food ?? 0) * 22,
      growth: -p.rate * 0.06 - (p.food ?? 0) * 0.1,
      unemployment: p.rate * 0.02 + (p.food ?? 0) * 0.03,
      inflation: p.rate * 0.3 + (p.food ?? 0) * 1.4,
      wages: 0,
      groups: { lowIncome: -p.rate * 0.9 - (p.food ?? 0) * 3, retirees: -p.rate * 0.6 - (p.food ?? 0) * 2, families: -p.rate * 0.5 - (p.food ?? 0) * 2.2, business: p.rate * 0.1 },
      lean: { econ: clampLean(p.rate * 0.15 + (p.food ?? 0) * 0.5), social: 0 },
      goal: p.rate > 0 ? 'Broaden the tax base' : 'Ease the cost of living',
    }),
    title: (p) => (p.rate > 0 || p.food ? 'A New Tax System (Goods and Services Tax) Amendment Bill' : 'GST Relief Bill'),
  },
  {
    id: 'health',
    name: 'Health',
    issue: 'health',
    icon: '🏥',
    provisions: [
      { id: 'medicare', label: 'Extra Medicare and bulk-billing funding', min: 0, max: 10, step: 0.5, default: 2, unit: '$bn/yr', left: 4, right: 0.5 },
      { id: 'hospitals', label: 'Public hospital funding', min: 0, max: 10, step: 0.5, default: 1, unit: '$bn/yr', left: 3, right: 1 },
      { id: 'dental', label: 'Medicare dental scheme', min: 0, max: 1, step: 1, default: 0, options: [{ value: 0, label: 'No' }, { value: 1, label: 'Yes ($4bn/yr)' }], left: 1, right: 0 },
      { id: 'pbs', label: 'New PBS medicine listings', min: 0, max: 4, step: 0.5, default: 0, unit: '$bn/yr', left: 1, right: 0.5 },
      { id: 'aged', label: 'Aged care workforce and quality', min: 0, max: 5, step: 0.5, default: 0, unit: '$bn/yr', left: 1.5, right: 0.5 },
    ],
    model: (p) => {
      const spend = p.medicare + p.hospitals + p.dental * 4 + (p.pbs ?? 0) + (p.aged ?? 0);
      return {
        annual: -spend,
        growth: spend * 0.012,
        unemployment: -spend * 0.006,
        inflation: spend * 0.01,
        wages: 0,
        groups: { retirees: spend * 0.25, families: spend * 0.2, lowIncome: spend * 0.25 + p.dental * 0.8, workers: spend * 0.08 },
        lean: { econ: clampLean(-spend * 0.06), social: 0 },
        goal: 'Cheaper, faster access to doctors and hospitals',
      };
    },
    title: (p) => (p.dental ? 'Health Insurance Amendment (Medicare Dental) Bill' : 'Health Legislation Amendment (Strengthening Medicare) Bill'),
  },
  {
    id: 'education',
    name: 'Education',
    issue: 'education',
    icon: '🎓',
    provisions: [
      { id: 'schools', label: 'Public school funding', min: 0, max: 8, step: 0.5, default: 1.5, unit: '$bn/yr', left: 3, right: 0.5 },
      { id: 'tafe', label: 'Fee-free TAFE places', min: 0, max: 300, step: 25, default: 100, unit: 'k', left: 200, right: 25 },
      { id: 'uni', label: 'University fee change', min: -50, max: 30, step: 5, default: 0, unit: '%', left: -20, right: 10 },
    ],
    model: (p) => ({
      annual: -(p.schools + p.tafe * 0.009) + p.uni * 0.05,
      growth: p.schools * 0.01 + p.tafe * 0.0004,
      unemployment: -p.tafe * 0.0012,
      inflation: p.schools * 0.005,
      wages: p.tafe * 0.0005,
      groups: { young: p.tafe * 0.008 - p.uni * 0.06, families: p.schools * 0.35 - p.uni * 0.02, workers: p.tafe * 0.003 },
      lean: { econ: clampLean(-(p.schools * 0.08 + p.tafe * 0.002) + p.uni * 0.01), social: 0 },
      goal: 'Skills, training and better schools',
    }),
    title: (p) => (p.tafe >= 100 ? 'Fee-Free TAFE and Skills Bill' : 'Education Legislation Amendment (Better Schools) Bill'),
  },
  {
    id: 'welfare',
    name: 'Welfare',
    issue: 'welfare',
    icon: '🤝',
    provisions: [
      { id: 'jobseeker', label: 'JobSeeker increase', min: 0, max: 200, step: 10, default: 40, unit: '$/fn', left: 100, right: 0 },
      { id: 'pension', label: 'Age Pension increase', min: 0, max: 100, step: 5, default: 20, unit: '$/fn', left: 40, right: 15 },
      { id: 'age', label: 'Pension age change', min: -2, max: 2, step: 1, default: 0, unit: 'yrs', left: 0, right: 1 },
      { id: 'dsp', label: 'Disability Support Pension increase', min: 0, max: 100, step: 5, default: 0, unit: '$/fn', left: 30, right: 0 },
      { id: 'ftb', label: 'Family Tax Benefit increase (per child)', min: 0, max: 100, step: 5, default: 0, unit: '$/fn', left: 25, right: 5 },
      { id: 'rent', label: 'Rent Assistance increase', min: 0, max: 100, step: 5, default: 0, unit: '$/fn', left: 40, right: 10 },
    ],
    model: (p) => ({
      annual: -(p.jobseeker * 0.055 + p.pension * 0.14 + (p.dsp ?? 0) * 0.04 + (p.ftb ?? 0) * 0.08 + (p.rent ?? 0) * 0.035) + p.age * 2.6,
      growth: p.jobseeker * 0.0008 + p.pension * 0.001,
      unemployment: p.jobseeker * 0.0008,
      inflation: p.jobseeker * 0.0006 + p.pension * 0.001,
      wages: 0,
      groups: { lowIncome: p.jobseeker * 0.025 + p.pension * 0.01 + (p.dsp ?? 0) * 0.015 + (p.rent ?? 0) * 0.015, retirees: p.pension * 0.05 - p.age * 1.8, young: p.jobseeker * 0.006 + (p.rent ?? 0) * 0.01, workers: -p.age * 0.4, families: (p.ftb ?? 0) * 0.04, renters: (p.rent ?? 0) * 0.03 },
      lean: { econ: clampLean(-(p.jobseeker * 0.004 + p.pension * 0.004 + (p.dsp ?? 0) * 0.003 + (p.ftb ?? 0) * 0.003 + (p.rent ?? 0) * 0.003) + p.age * 0.2), social: 0 },
      goal: 'Reduce poverty and support pensioners',
    }),
    title: (p) => (p.jobseeker >= 50 ? 'Social Security Amendment (Raise the Rate) Bill' : 'Social Services Legislation Amendment (Pension Support) Bill'),
  },
  {
    id: 'infrastructure',
    name: 'Infrastructure',
    issue: 'transport',
    icon: '🚆',
    provisions: [
      { id: 'spend', label: 'Infrastructure investment', min: 0, max: 25, step: 1, default: 5, unit: '$bn/yr', left: 8, right: 5 },
      { id: 'type', label: 'Focus', min: 0, max: 3, step: 1, default: 0, options: [{ value: 0, label: 'Roads' }, { value: 1, label: 'Urban rail' }, { value: 2, label: 'Energy grid' }, { value: 3, label: 'Regional water' }, { value: 4, label: 'NBN and digital' }], left: 1, right: 0 },
    ],
    model: (p) => ({
      annual: -p.spend,
      growth: p.spend * 0.03,
      unemployment: -p.spend * 0.018,
      inflation: p.spend * 0.012,
      wages: p.spend * 0.004,
      groups: { regional: p.type === 0 || p.type === 3 ? p.spend * 0.15 : p.spend * 0.03, workers: p.spend * 0.06, young: p.type === 1 ? p.spend * 0.1 : 0, renters: p.type === 1 ? p.spend * 0.06 : 0 },
      lean: { econ: clampLean(-p.spend * 0.02), social: 0 },
      goal: 'Build for growth and jobs',
    }),
    title: (p) => ['Roads to Recovery Bill', 'Urban Rail Investment Bill', 'Rewiring the Nation Bill', 'National Water Grid Bill', 'Telecommunications (NBN Upgrade) Bill'][p.type] ?? 'Infrastructure Investment Bill',
  },
  {
    id: 'environment',
    name: 'Environment and energy',
    issue: 'climate',
    icon: '🌏',
    provisions: [
      { id: 'target', label: '2035 emissions reduction target', min: 43, max: 85, step: 1, default: 60, unit: '%', left: 75, right: 43 },
      { id: 'subsidy', label: 'Renewables and storage subsidies', min: 0, max: 10, step: 0.5, default: 2, unit: '$bn/yr', left: 4, right: 0.5 },
      { id: 'carbon', label: 'Carbon price', min: 0, max: 60, step: 5, default: 0, unit: '$/t', left: 25, right: 0 },
    ],
    model: (p) => ({
      annual: -p.subsidy + p.carbon * 0.45,
      growth: -p.carbon * 0.004 - (p.target - 43) * 0.002 + p.subsidy * 0.012,
      unemployment: p.carbon * 0.002 - p.subsidy * 0.005,
      inflation: p.carbon * 0.008,
      wages: 0,
      groups: { young: (p.target - 43) * 0.04 + p.subsidy * 0.12, regional: -p.carbon * 0.04 - (p.target - 43) * 0.02, business: -p.carbon * 0.03, lowIncome: -p.carbon * 0.02, families: -p.carbon * 0.01 + p.subsidy * 0.04 },
      lean: { econ: clampLean(-(p.carbon * 0.012 + p.subsidy * 0.04)), social: clampLean(-(p.target - 43) * 0.02) },
      goal: 'Cut emissions and build clean energy',
    }),
    title: (p) => (p.carbon > 0 ? 'Clean Energy (Carbon Pricing) Bill' : 'Climate Change Amendment (Stronger Targets) Bill'),
  },
  {
    id: 'housing',
    name: 'Housing',
    issue: 'housing',
    icon: '🏠',
    provisions: [
      { id: 'grant', label: 'First home buyer grant', min: 0, max: 50, step: 5, default: 10, unit: '$k', left: 0, right: 20 },
      { id: 'homes', label: 'Social and affordable homes built', min: 0, max: 100, step: 5, default: 20, unit: 'k', left: 50, right: 5 },
      { id: 'gearing', label: 'Negative gearing', min: 0, max: 2, step: 1, default: 0, options: [{ value: 0, label: 'Keep as is' }, { value: 1, label: 'Limit to new builds' }, { value: 2, label: 'Abolish' }], left: 1, right: 0 },
    ],
    model: (p) => ({
      annual: -(p.grant * 0.1) - p.homes * 0.4 + p.gearing * 2.2,
      growth: p.homes * 0.004 + p.grant * 0.002 - p.gearing * 0.02,
      unemployment: -p.homes * 0.002,
      inflation: p.grant * 0.004 + p.homes * 0.001,
      wages: 0,
      groups: { renters: p.homes * 0.07 + p.gearing * 0.4, young: p.grant * 0.05 + p.homes * 0.04 + p.gearing * 0.3, retirees: -p.gearing * 0.5, business: -p.gearing * 0.3, families: p.grant * 0.03 },
      lean: { econ: clampLean(-(p.homes * 0.012 + p.gearing * 0.25) + p.grant * 0.01), social: 0 },
      goal: 'Make housing more affordable',
    }),
    title: (p) => (p.gearing > 0 ? 'Housing Affordability (Tax Reform) Bill' : p.homes >= 20 ? 'Housing Australia Future Fund Bill' : 'First Home Buyers Assistance Bill'),
  },
  {
    id: 'industrial',
    name: 'Industrial relations',
    issue: 'economy',
    icon: '👷',
    provisions: [
      { id: 'minwage', label: 'Minimum wage increase', min: 0, max: 10, step: 0.5, default: 3, unit: '%', left: 6, right: 1 },
      { id: 'gig', label: 'Gig worker protections', min: 0, max: 1, step: 1, default: 0, options: [{ value: 0, label: 'No' }, { value: 1, label: 'Yes' }], left: 1, right: 0 },
      { id: 'union', label: 'Union right of entry', min: -1, max: 1, step: 1, default: 0, options: [{ value: -1, label: 'Restrict' }, { value: 0, label: 'Unchanged' }, { value: 1, label: 'Expand' }], left: 1, right: -1 },
    ],
    model: (p) => ({
      annual: p.minwage * 0.25,
      growth: -p.minwage * 0.02 - p.union * 0.02,
      unemployment: p.minwage * 0.035 + p.gig * 0.03,
      inflation: p.minwage * 0.05,
      wages: p.minwage * 0.18 + p.union * 0.08,
      groups: { workers: p.minwage * 0.45 + p.gig * 0.8 + p.union * 0.5, lowIncome: p.minwage * 0.35, business: -p.minwage * 0.35 - p.union * 0.9 - p.gig * 0.4, young: p.gig * 0.5 + p.minwage * 0.15 },
      lean: { econ: clampLean(-(p.minwage * 0.06 + p.gig * 0.2 + p.union * 0.3)), social: 0 },
      goal: 'Get wages moving',
    }),
    title: (p) => (p.union < 0 ? 'Fair Work Amendment (Workplace Flexibility) Bill' : 'Fair Work Legislation Amendment (Secure Jobs, Better Pay) Bill'),
  },
  {
    id: 'defence',
    name: 'Defence',
    issue: 'defence',
    icon: '🛡️',
    provisions: [{ id: 'pct', label: 'Defence spending change', min: -0.5, max: 1, step: 0.1, default: 0.2, unit: '% of GDP', left: -0.1, right: 0.5 }],
    model: (p) => {
      const bn = p.pct * 27;
      return {
        annual: -bn,
        growth: bn * 0.006,
        unemployment: -bn * 0.006,
        inflation: bn * 0.004,
        wages: 0,
        groups: { regional: bn * 0.03, retirees: bn * 0.04, young: -bn * 0.015, workers: bn * 0.01 },
        lean: { econ: clampLean(p.pct * 0.3), social: clampLean(p.pct * 0.6) },
        goal: p.pct >= 0 ? 'Strengthen national security' : 'Redirect defence spending',
      };
    },
    title: (p) => (p.pct >= 0 ? 'Defence Amendment (Capability) Bill' : 'Defence Budget Reprioritisation Bill'),
  },
  {
    id: 'childcare',
    name: 'Childcare',
    issue: 'education',
    icon: '🧸',
    provisions: [{ id: 'subsidy', label: 'Childcare subsidy increase', min: 0, max: 40, step: 5, default: 10, unit: '%', left: 25, right: 5 }],
    model: (p) => ({
      annual: -p.subsidy * 0.24,
      growth: p.subsidy * 0.004,
      unemployment: -p.subsidy * 0.005,
      inflation: p.subsidy * 0.001,
      wages: 0,
      groups: { families: p.subsidy * 0.07, workers: p.subsidy * 0.02, young: p.subsidy * 0.015 },
      lean: { econ: clampLean(-p.subsidy * 0.015), social: clampLean(-p.subsidy * 0.005) },
      goal: 'Cheaper childcare and more parents in work',
    }),
    title: () => 'Family Assistance Amendment (Cheaper Child Care) Bill',
  },
  {
    id: 'levies',
    name: 'Medicare levy',
    issue: 'health',
    icon: '⚕️',
    provisions: [
      { id: 'levy', label: 'Medicare levy (now 2%)', min: -1, max: 1.5, step: 0.25, default: 0, unit: 'pts', left: 0.5, right: -0.25 },
      { id: 'mls', label: 'Medicare levy surcharge (now 1–1.5%)', min: -1, max: 1.5, step: 0.25, default: 0, unit: 'pts', left: 0, right: 0.5 },
    ],
    model: (p) => ({
      annual: p.levy * 11 + p.mls * 0.5,
      growth: -p.levy * 0.05,
      unemployment: p.levy * 0.01,
      inflation: 0,
      wages: 0,
      groups: { workers: -p.levy * 1.2, families: -p.levy * 0.6, business: -p.mls * 0.2, lowIncome: -p.levy * 0.2 },
      lean: { econ: clampLean(-p.levy * 0.25 + p.mls * 0.1), social: 0 },
      goal: p.levy > 0 ? 'Fund Medicare from the levy' : 'Lower taxes on working families',
    }),
    title: (p) => (p.levy !== 0 ? 'Medicare Levy Amendment Bill' : 'Medicare Levy Surcharge Amendment Bill'),
  },
  {
    id: 'investment',
    name: 'CGT, super and concessions',
    issue: 'economy',
    icon: '📈',
    provisions: [
      { id: 'cgt', label: 'Capital gains discount (now 50%)', min: -50, max: 10, step: 5, default: -25, unit: 'pts', left: -25, right: 0 },
      { id: 'franking', label: 'Cash refunds of franking credits', min: 0, max: 1, step: 1, default: 0, options: [{ value: 0, label: 'Keep' }, { value: 1, label: 'End cash refunds' }], left: 1, right: 0 },
      { id: 'supTax', label: 'Tax on super contributions and earnings (now 15%)', min: -5, max: 10, step: 1, default: 0, unit: 'pts', left: 2, right: -1 },
      { id: 'div296', label: 'Extra tax on super balances over $3m', min: 0, max: 1, step: 1, default: 0, options: [{ value: 0, label: 'No' }, { value: 1, label: 'Yes (30% on earnings)' }], left: 1, right: 0 },
      { id: 'sg', label: 'Superannuation Guarantee (now 12%)', min: -2, max: 3, step: 0.5, default: 0, unit: 'pts', left: 1, right: 0 },
    ],
    model: (p) => ({
      annual: -p.cgt * 0.24 + p.franking * 5 + p.supTax * 1.2 + p.div296 * 2.3 - p.sg * 2,
      growth: p.cgt * 0.004 - p.franking * 0.02 - p.supTax * 0.01 + p.sg * 0.01,
      unemployment: -p.cgt * 0.001 + p.sg * 0.01,
      inflation: 0,
      wages: -p.sg * 0.3,
      groups: { retirees: -p.franking * 2.5 - p.supTax * 0.4 - p.div296 * 0.3 + p.sg * 0.2, business: p.cgt * 0.03 - p.div296 * 0.4, young: -p.cgt * 0.02 + p.sg * 0.15, workers: p.sg * 0.3, renters: -p.cgt * 0.02 },
      lean: { econ: clampLean(p.cgt * 0.012 - p.franking * 0.4 - p.supTax * 0.04 - p.div296 * 0.3 - p.sg * 0.08), social: 0 },
      goal: p.cgt < 0 || p.franking || p.div296 ? 'Make tax concessions fairer and raise revenue' : 'Reward saving and investment',
    }),
    title: (p) => (p.div296 || p.supTax ? 'Treasury Laws Amendment (Better Targeted Superannuation Concessions) Bill' : p.franking ? 'Treasury Laws Amendment (Franking Credits) Bill' : p.sg ? 'Superannuation Guarantee Amendment Bill' : 'Income Tax Assessment Amendment (Capital Gains) Bill'),
  },
  {
    id: 'excise',
    name: 'Excise and other taxes',
    issue: 'economy',
    icon: '⛽',
    provisions: [
      { id: 'fuel', label: 'Fuel excise (now about 51c/L)', min: -26, max: 20, step: 1, default: 0, unit: 'c/L', left: 5, right: -5 },
      { id: 'tobacco', label: 'Tobacco excise', min: -30, max: 30, step: 5, default: 0, unit: '%', left: 5, right: -5 },
      { id: 'alcohol', label: 'Alcohol excise', min: -20, max: 30, step: 5, default: 0, unit: '%', left: 5, right: -5 },
      { id: 'wet', label: 'Wine equalisation tax (now 29%)', min: -10, max: 10, step: 1, default: 0, unit: 'pts', left: 2, right: -2 },
      { id: 'lct', label: 'Luxury car tax (now 33%)', min: -33, max: 10, step: 1, default: 0, unit: 'pts', left: 2, right: -10 },
      { id: 'tariff', label: 'General tariff rate (now 5%)', min: -5, max: 10, step: 1, default: 0, unit: 'pts', left: 0, right: -2 },
      { id: 'fbt', label: 'Fringe benefits tax (now 47%)', min: -15, max: 5, step: 1, default: 0, unit: 'pts', left: 0, right: -2 },
      { id: 'prrt', label: 'Petroleum resource rent tax (now 40%)', min: -15, max: 20, step: 5, default: 0, unit: 'pts', left: 10, right: -5 },
    ],
    model: (p) => ({
      annual: p.fuel * 0.3 + p.tobacco * 0.03 + p.alcohol * 0.06 + p.wet * 0.04 + p.lct * 0.03 + p.tariff * 0.8 + p.fbt * 0.1 + p.prrt * 0.06,
      growth: -p.fuel * 0.004 - p.tariff * 0.03 - p.prrt * 0.002,
      unemployment: p.tariff * 0.01 + p.fuel * 0.001,
      inflation: p.fuel * 0.02 + p.tariff * 0.06 + p.tobacco * 0.004 + p.alcohol * 0.003,
      wages: 0,
      groups: { regional: -p.fuel * 0.12, workers: -p.fuel * 0.05 - p.alcohol * 0.01, lowIncome: -p.tobacco * 0.02 - p.fuel * 0.04 - p.tariff * 0.1, business: -p.tariff * 0.15 - p.fbt * 0.05 - p.prrt * 0.03, families: -p.fuel * 0.04 },
      lean: { econ: clampLean(-(p.prrt * 0.02) + p.tariff * 0.0 - p.lct * 0.005), social: clampLean(p.tobacco * -0.005 + p.tariff * 0.05) },
      goal: p.fuel < 0 ? 'Ease the cost of fuel' : p.prrt > 0 ? 'A fairer return on our gas' : 'Rebalance indirect taxes',
    }),
    title: (p) => (p.fuel !== 0 ? 'Excise Tariff Amendment (Fuel) Bill' : p.prrt !== 0 ? 'Petroleum Resource Rent Tax Amendment Bill' : p.tariff !== 0 ? 'Customs Tariff Amendment Bill' : p.tobacco || p.alcohol ? 'Excise Tariff Amendment (Tobacco and Alcohol) Bill' : 'Taxation Laws Amendment Bill'),
  },
  {
    id: 'immigration',
    name: 'Immigration',
    issue: 'immigration',
    icon: '🛂',
    provisions: [
      { id: 'permanent', label: 'Permanent migration program (now 185k)', min: -100, max: 80, step: 5, default: 0, unit: 'k', left: 10, right: -40 },
      { id: 'students', label: 'International student cap (new places)', min: -150, max: 100, step: 10, default: 0, unit: 'k', left: 0, right: -60 },
      { id: 'humanitarian', label: 'Humanitarian intake (now 20k)', min: -10, max: 30, step: 1, default: 0, unit: 'k', left: 7, right: -5 },
    ],
    model: (p) => ({
      annual: p.permanent * 0.035 + p.students * 0.01 - p.humanitarian * 0.06,
      growth: p.permanent * 0.003 + p.students * 0.002,
      unemployment: p.permanent * 0.0005,
      inflation: (p.permanent + p.students) * 0.0008,
      wages: -(p.permanent + p.students) * 0.0008,
      groups: { business: (p.permanent + p.students) * 0.012, renters: -(p.permanent + p.students) * 0.01, young: -(p.permanent + p.students) * 0.006, regional: -p.permanent * 0.004, workers: -p.permanent * 0.004 },
      lean: { econ: clampLean((p.permanent + p.students) * 0.003), social: clampLean(-(p.permanent * 0.006 + p.humanitarian * 0.04)) },
      goal: p.permanent + p.students < 0 ? 'Ease pressure on housing and services' : 'Fill skills shortages',
    }),
    title: (p) => (p.permanent + p.students < 0 ? 'Migration Amendment (Sustainable Population) Bill' : p.humanitarian > 0 ? 'Migration Amendment (Humanitarian Program) Bill' : 'Migration Amendment (Skills) Bill'),
  },
  {
    id: 'justice',
    name: 'Justice and policing',
    issue: 'crime',
    icon: '⚖️',
    provisions: [
      { id: 'afp', label: 'Australian Federal Police funding', min: 0, max: 3, step: 0.25, default: 0.5, unit: '$bn/yr', left: 0.25, right: 1 },
      { id: 'fdv', label: 'Family and domestic violence programs', min: 0, max: 3, step: 0.25, default: 0.5, unit: '$bn/yr', left: 1, right: 0.25 },
      { id: 'divert', label: 'Rehabilitation and diversion programs', min: 0, max: 2, step: 0.25, default: 0.25, unit: '$bn/yr', left: 0.75, right: 0 },
      { id: 'sentencing', label: 'Sentencing for federal offences', min: -1, max: 1, step: 1, default: 0, options: [{ value: -1, label: 'More non-custodial' }, { value: 0, label: 'Unchanged' }, { value: 1, label: 'Tougher mandatory minimums' }], left: -1, right: 1 },
    ],
    model: (p) => ({
      annual: -(p.afp + p.fdv + p.divert) - p.sentencing * 0.4,
      growth: 0,
      unemployment: 0,
      inflation: 0,
      wages: 0,
      groups: { families: p.fdv * 0.5 + p.afp * 0.2, retirees: p.afp * 0.3 + p.sentencing * 0.4, regional: p.sentencing * 0.3, young: -p.sentencing * 0.2 + p.divert * 0.2 },
      lean: { econ: clampLean(-(p.fdv + p.divert) * 0.05), social: clampLean(p.sentencing * 0.5 + p.afp * 0.08 - p.divert * 0.15) },
      goal: p.sentencing > 0 ? 'Tougher on crime' : 'Safer communities',
    }),
    title: (p) => (p.sentencing > 0 ? 'Crimes Amendment (Mandatory Minimums) Bill' : p.fdv >= 1 ? 'Family Safety Bill' : 'Australian Federal Police Amendment Bill'),
  },
  {
    id: 'integrity',
    name: 'Democracy and integrity',
    issue: 'integrity',
    icon: '🗳️',
    provisions: [
      { id: 'voterId', label: 'Voter ID at polling places', min: 0, max: 1, step: 1, default: 0, options: [{ value: 0, label: 'Not required' }, { value: 1, label: 'Required' }], left: 0, right: 1 },
      { id: 'truth', label: 'Truth in political advertising', min: 0, max: 1, step: 1, default: 1, options: [{ value: 0, label: 'No' }, { value: 1, label: 'Yes, enforced by the AEC' }], left: 1, right: 0 },
      { id: 'donations', label: 'Donation disclosure threshold', min: 0, max: 2, step: 1, default: 1, options: [{ value: 0, label: 'Real-time, over $1,000' }, { value: 1, label: 'Over $5,000' }, { value: 2, label: 'Over about $17,000 (current)' }], left: 0, right: 2 },
      { id: 'votingAge', label: 'Voting age', min: 16, max: 18, step: 2, default: 18, options: [{ value: 16, label: '16' }, { value: 18, label: '18 (current)' }], left: 16, right: 18 },
      { id: 'prisoners', label: 'Prisoner voting', min: 0, max: 2, step: 1, default: 1, options: [{ value: 0, label: 'No prisoners vote' }, { value: 1, label: 'Sentences under 3 years (current)' }, { value: 2, label: 'All prisoners' }], left: 2, right: 0 },
    ],
    model: (p) => ({
      annual: -p.voterId * 0.15 - p.truth * 0.02 - (2 - p.donations) * 0.01,
      growth: 0,
      unemployment: 0,
      inflation: 0,
      wages: 0,
      groups: { young: (18 - p.votingAge) * 0.4 - p.voterId * 0.3, retirees: p.voterId * 0.3, lowIncome: -p.voterId * 0.3 },
      lean: { econ: 0, social: clampLean(p.voterId * 0.4 - p.truth * 0.15 + (p.donations - 2) * -0.08 - (18 - p.votingAge) * 0.15 - (p.prisoners - 1) * 0.2) },
      goal: p.voterId ? 'Secure elections' : 'Cleaner politics and a stronger democracy',
    }),
    title: (p) => (p.voterId ? 'Electoral Legislation Amendment (Voter Integrity) Bill' : p.votingAge < 18 ? 'Electoral Amendment (Voting Age) Bill' : p.truth ? 'Electoral Legislation Amendment (Truth in Political Advertising) Bill' : 'Electoral Legislation Amendment (Donations Reform) Bill'),
  },
];


export function defaultProvisions(area: PolicyArea) {
  const out: Record<string, number> = {};
  for (const p of [...area.provisions, ...TIMING]) out[p.id] = p.default;
  return out;
}

/** The law as it stands: provisions that change nothing. */
const NEUTRAL: Record<string, Record<string, number>> = {
  environment: { target: 43 },
  integrity: { votingAge: 18, prisoners: 1, donations: 2, truth: 0 },
  companyTax: { writeoff: 20 },
};
export function neutralProvisions(area: PolicyArea) {
  const out: Record<string, number> = { start: 0, phase: 1 };
  for (const p of area.provisions) out[p.id] = p.current ?? NEUTRAL[area.id]?.[p.id] ?? (p.perUnit ? 0 : 0);
  if (area.kind === 'package')
    for (const c of area.components ?? []) {
      const ca = areaOf(c);
      if (ca) for (const [k, v] of Object.entries(neutralProvisions(ca))) if (k !== 'start' && k !== 'phase') out[`${c}.${k}`] = v;
    }
  return out;
}
/** Measures that differ from the law as it stands. */
export function changedMeasures(area: PolicyArea, prov: Record<string, number>) {
  const n = neutralProvisions(area);
  return area.provisions.filter((p) => Math.abs((prov[p.id] ?? p.default) - (n[p.id] ?? 0)) > 1e-9);
}

const GDP_BN = 2650;

/** Full costing over the four years of the forward estimates. */
export function costBill(area: PolicyArea, prov: Record<string, number>) {
  const fx = area.model(prov);
  const start = prov.start ?? 0;
  const phase = Math.max(1, prov.phase ?? 1);
  const years = [0, 1, 2, 3].map((y) => {
    const f = y < start ? 0 : Math.min(1, (y - start + 1) / phase);
    return Math.round(fx.annual * f * 10) / 10;
  });
  const total = years.reduce((a, b) => a + b, 0);
  return {
    years,
    total: Math.round(total * 10) / 10,
    balancePct: Math.round((fx.annual / GDP_BN) * 1000) / 10,
    debtBn: Math.round(-total * 10) / 10,
    effect: fx,
  };
}

/** A party's preferred settings for an area: interpolated by its economic position, with some variety. */
export function aiProvisions(area: PolicyArea, econ: number, noise: () => number, social = 0) {
  const t = Math.max(0, Math.min(1, (econ + 10) / 20));
  const out: Record<string, number> = {};
  const gains: { id: string; to: number; gain: number }[] = [];
  for (const p of area.provisions) {
    if (p.perUnit) {
      out[p.id] = 0;
      continue;
    }
    if (p.choices) {
      const score = (o: CatOption) => -Math.abs((o.e ?? 0) - econ / 10) * 1.2 - Math.abs((o.s ?? 0) - social / 10) * 0.6 + popularityOf(o) * 0.05 + noise() * 0.15;
      const cur = p.current ?? 0;
      out[p.id] = cur;
      let best = cur;
      let bestScore = -Infinity;
      // the option a law already put in force is not legislated again
      const already = IN_FORCE[`${area.id}.${p.id}`]?.opt;
      p.choices.forEach((o, i) => {
        if (i === already) return;
        const sc = i === cur ? -Math.abs(econ / 10) * 0.4 - Math.abs(social / 10) * 0.2 + 0.1 : score(o);
        if (sc > bestScore) {
          bestScore = sc;
          best = i;
        }
      });
      if (best !== cur) gains.push({ id: p.id, to: best, gain: bestScore });
      continue;
    }
    let v = p.left + (p.right - p.left) * t + noise() * (p.max - p.min) * 0.08;
    v = Math.round(v / p.step) * p.step;
    out[p.id] = Math.max(p.min, Math.min(p.max, Number(v.toFixed(2))));
  }
  if (area.provisions.some((p) => p.choices)) {
    // a party legislates its top one or two changes, not everything at once
    gains.sort((a, b) => b.gain - a.gain);
    const pick = gains.length ? gains.slice(0, 1 + (noise() > 0.3 ? 1 : 0)) : [];
    if (!pick.length) {
      const p = area.provisions.find((x) => x.choices);
      if (p) pick.push({ id: p.id, to: p.current === 0 ? 1 : 0, gain: 0 });
    }
    for (const g of pick) out[g.id] = g.to;
  }
  out.start = 0;
  out.phase = 1 + Math.floor(Math.abs(noise()) * 2);
  return out;
}

export function describeProvision(p: Provision, v: number) {
  if (p.choices && v === REPEAL) return `Repeal: back to ${p.choices[p.current ?? 0]?.label ?? 'the old law'}`;
  if (p.options) return p.options.find((o) => o.value === v)?.label ?? String(v);
  const sign = p.unit === 'pts' || p.unit === '%' ? (v > 0 ? '+' : '') : '';
  if (p.unit === '$') return `${v >= 0 ? '+' : '−'}$${Math.abs(v).toLocaleString()}`;
  return `${sign}${v}${p.unit ? ` ${p.unit}` : ''}`;
}

export { sgn };


// ================================================================ laws in force
/** A measure's value that repeals whatever law set it, returning to the law as it was. */
export const REPEAL = -1;
/** Which option of each catalogue measure a law in force has set (`policy.measure`), and by which bill. */
export const IN_FORCE: Record<string, { opt: number; bill: string; title: string }> = {};
/** Catalogue policies with a bill before Parliament, and the bill's title. */
export const PENDING: Record<string, { bill: string; title: string }> = {};
export function setInForce(f: typeof IN_FORCE, p: typeof PENDING) {
  for (const k of Object.keys(IN_FORCE)) delete IN_FORCE[k];
  for (const k of Object.keys(PENDING)) delete PENDING[k];
  Object.assign(IN_FORCE, f);
  Object.assign(PENDING, p);
}
export const inForceOf = (areaId: string, pid: string) => IN_FORCE[`${areaId}.${pid}`];

// ================================================================ the catalogue
const GK: Record<GroupKey, GroupId> = { wk: 'workers', fam: 'families', ret: 'retirees', biz: 'business', yng: 'young', reg: 'regional', rnt: 'renters', low: 'lowIncome' };
const LF = 152; // labour force, thousands per point of unemployment

export function popularityOf(o: CatFx) {
  return GROUPS.reduce((a, g) => a + (o.grp?.[(Object.keys(GK) as GroupKey[]).find((k) => GK[k] === g.id)!] ?? 0) * g.weight, 0);
}

/** Add up option effects (each scaled by a multiplier) into a PolicyEffect. */
function sumFx(items: { fx: CatFx; mult: number }[], goal: string): PolicyEffect {
  const out: PolicyEffect = { annual: 0, growth: 0, unemployment: 0, inflation: 0, wages: 0, groups: {}, lean: { econ: 0, social: 0 }, goal };
  let we = 0;
  for (const { fx, mult } of items) {
    out.annual += (fx.a ?? 0) * mult;
    out.growth += (fx.g ?? 0) * mult;
    out.unemployment += (-(fx.j ?? 0) / LF) * mult;
    out.inflation += (fx.i ?? 0) * mult;
    out.wages += (fx.w ?? 0) * mult;
    for (const [k, v] of Object.entries(fx.grp ?? {})) out.groups[GK[k as GroupKey]] = (out.groups[GK[k as GroupKey]] ?? 0) + (v ?? 0) * mult;
    out.lean.econ += (fx.e ?? 0) * Math.min(1, Math.abs(mult));
    out.lean.social += (fx.s ?? 0) * Math.min(1, Math.abs(mult));
    if (fx.e || fx.s) we += 1;
  }
  const k = we > 1 ? 1 / Math.sqrt(we) : 1;
  out.lean = { econ: clampLean(out.lean.econ * k), social: clampLean(out.lean.social * k) };
  return out;
}

/** The option effects a catalogue or funding policy's provisions select. */
export function fxItems(area: PolicyArea, prov: Record<string, number>): { fx: CatFx; mult: number; label: string; provision: string; ln?: string }[] | null {
  if (area.kind !== 'catalogue' && area.kind !== 'funding') return null;
  const pol = area.kind === 'catalogue' ? CATALOGUE.find((c) => c.id === area.id) : undefined;
  const out: { fx: CatFx; mult: number; label: string; provision: string; ln?: string }[] = [];
  for (const p of area.provisions) {
    const v = prov[p.id] ?? p.default;
    if (p.choices) {
      if (v === p.current) continue;
      const o = p.choices[Math.round(v)];
      if (!o) continue;
      const m = pol?.measures.find((x) => x.id === p.id);
      out.push({ fx: o, mult: 1, label: o.label, provision: p.id, ln: o.ln ?? m?.ln ?? pol?.ln });
    } else if (p.perUnit && v) out.push({ fx: p.perUnit, mult: v, label: p.label, provision: p.id, ln: p.perUnit.ln });
  }
  return out;
}

function catalogueArea(c: CatPolicy): PolicyArea {
  const area: PolicyArea = {
    id: c.id,
    name: c.name,
    issue: c.issue,
    icon: c.icon,
    category: c.cat,
    desc: c.desc,
    kind: 'catalogue',
    provisions: c.measures.map((m, mi) => {
      const firstChange = m.options.findIndex((_, i) => i !== m.cur);
      const econs = m.options.map((o) => o.e ?? 0);
      return {
        id: m.id,
        label: m.label,
        help: m.help,
        min: 0,
        max: m.options.length - 1,
        step: 1,
        default: mi === 0 ? firstChange : m.cur,
        options: m.options.map((o, i) => ({ value: i, label: o.label })),
        left: econs.indexOf(Math.min(...econs)),
        right: econs.indexOf(Math.max(...econs)),
        choices: m.options,
        current: m.cur,
      };
    }),
    model: (p) => sumFx(fxItems(area, p) ?? [], c.desc),
    title: () => `${c.name} Bill`,
  };
  return area;
}

// ---------------------------------------------------------------- paying for it
const CUTS: [string, number, CatFx][] = [
  ['social', 15, { grp: { low: -0.12, ret: -0.06 }, x: { 'pov.rate': 0.12 } }],
  ['health', 20, { grp: { fam: -0.05, ret: -0.08 }, x: { 'h.edOnTime': -0.3, 'h.elective': 0.5, 'h.bulk': -0.2 } }],
  ['education', 25, { grp: { fam: -0.08, yng: -0.05 }, x: { 'ed.score': -0.4 } }],
  ['ndis', 15, { grp: { fam: -0.04, low: -0.06 } }],
  ['defence', 40, { grp: { reg: -0.02 }, x: { 'def.ready': -0.4 } }],
  ['infrastructure', 60, { grp: { wk: -0.02, reg: -0.03 }, x: { 'inf.roads': -0.3, 'inf.congestion': 0.1 } }],
  ['environment', 80, { grp: { yng: -0.02 }, x: { 'env.renew': -0.03 } }],
  ['housing', 80, { grp: { rnt: -0.03, low: -0.02 }, x: { 'homeless.total': 0.3 } }],
  ['justice', 40, { x: { 'cr.property': 6 } }],
  ['other', 30, { grp: { wk: -0.02 } }],
];
/** The spending portfolios the Budget and "Paying For It" work with (federal or state). */
let SPEND_BASE: { id: string; name: string; base: number; info: string }[] = PORTFOLIOS;
export const spendBase = (id: string) => SPEND_BASE.find((x) => x.id === id)?.base ?? 0;
export const spendPortfolios = () => SPEND_BASE;
const cutProvisions = (cuts: [string, number, CatFx][]) =>
    cuts.map(([id, max, fx]): Provision => {
      const base = SPEND_BASE.find((x) => x.id === id)!;
      const perPct = base.base / 100;
      return {
        id: 'cut.' + id, label: base.name, min: 0, max, step: 1, default: 0, unit: '%', left: 0, right: Math.round(max / 2),
        help: `$${base.base}bn a year`,
        perUnit: { a: perPct, g: -0.008 * perPct, j: -0.9 * perPct, e: 0.02, grp: Object.fromEntries(Object.entries(fx.grp ?? {}).map(([k, v]) => [k, (v ?? 0) * perPct])), x: fx.x ? Object.fromEntries(Object.entries(fx.x).map(([k, v]) => [k, v * (perPct / 1)])) : undefined, ln: 'spend:' + id },
      };
    });
const FED_FUNDING_TAX: Provision[] = [
    { id: 'tax.levy', label: 'Temporary income tax levy', min: 0, max: 2, step: 0.25, default: 0, unit: 'pts', left: 1, right: 0, help: 'About $11bn a year per point', perUnit: { a: 11, g: -0.05, j: -2, e: -0.25, grp: { wk: -0.9, fam: -0.4 }, set: { ml: ['add', 1] }, ln: 'tax:medicare' } },
    { id: 'tax.company', label: 'Company tax on large business', min: 0, max: 5, step: 1, default: 0, unit: 'pts', left: 2, right: 0, help: 'About $3.6bn a year per point', perUnit: { a: 3.6, g: -0.045, j: -3, w: -0.03, e: -0.15, grp: { biz: -1.2 }, set: { 'co.large': ['add', 1] }, ln: 'tax:company' } },
    { id: 'tax.gst', label: 'GST', min: 0, max: 5, step: 0.5, default: 0, unit: 'pts', left: 0, right: 1, help: 'About $9bn a year per point', perUnit: { a: 9, g: -0.06, j: -3, i: 0.3, e: 0.1, grp: { low: -0.8, ret: -0.5, fam: -0.4 }, set: { gst: ['add', 1] }, ln: 'tax:gst' } },
    { id: 'tax.fuel', label: 'Fuel excise', min: 0, max: 20, step: 1, default: 0, unit: 'c/L', left: 0, right: 0, help: 'About $0.3bn a year per cent', perUnit: { a: 0.3, g: -0.004, i: 0.02, grp: { reg: -0.12, wk: -0.05 }, set: { 'ex.fuel': ['add', 1] }, ln: 'tax:fuel' } },
    { id: 'tax.super', label: 'Tax on super earnings over $3m', min: 0, max: 1, step: 1, default: 0, options: [{ value: 0, label: 'No' }, { value: 1, label: 'Yes' }], left: 1, right: 0, help: 'About $2.3bn a year', perUnit: { a: 2.3, e: -0.2, grp: { ret: -0.3, biz: -0.3 }, set: { div296: 1 }, ln: 'tax:super' } },
    { id: 'tax.bank', label: 'Double the major bank levy', min: 0, max: 1, step: 1, default: 0, options: [{ value: 0, label: 'No' }, { value: 1, label: 'Yes' }], left: 1, right: 0, help: 'About $1.8bn a year', perUnit: { a: 1.8, i: 0.01, e: -0.2, grp: { fam: -0.1 }, ln: 'tax:company' } },
];
const FUNDING: PolicyArea = {
  id: 'funding',
  name: 'Paying For It',
  issue: 'economy',
  icon: '💰',
  kind: 'funding',
  category: 'Funding',
  provisions: [...cutProvisions(CUTS), ...FED_FUNDING_TAX],
  model: (p) => sumFx(fxItems(FUNDING, p) ?? [], 'Paying for new measures'),
  title: () => 'Budget Savings Bill',
};

// ---------------------------------------------------------------- the Budget: program spending
/** Effects of spending 1% more on a portfolio (per $bn, scaled by the portfolio's size). */
type SpendFx = Record<string, { grp?: Partial<Record<GroupKey, number>>; x?: Record<string, number>; set?: CatFx['set']; name: string; econ: number }>;
const FED_SPEND_FX: SpendFx = {
  social: { name: 'Social security and welfare', grp: { low: 0.12, ret: 0.06, fam: 0.04 }, x: { 'pov.rate': -0.12 }, econ: -0.02 },
  health: { name: 'Health and aged care', grp: { fam: 0.05, ret: 0.08 }, x: { 'h.edOnTime': 0.3, 'h.elective': -0.5, 'h.bulk': 0.2 }, econ: -0.015 },
  ndis: { name: 'NDIS', grp: { fam: 0.04, low: 0.06 }, econ: -0.015 },
  education: { name: 'Education', grp: { fam: 0.08, yng: 0.05 }, x: { 'ed.score': 0.4 }, econ: -0.015 },
  defence: { name: 'Defence', grp: { reg: 0.02 }, x: { 'def.ready': 0.4 }, set: { def: ['add', 0.02] }, econ: 0.01 },
  infrastructure: { name: 'Transport and infrastructure', grp: { wk: 0.03, reg: 0.03 }, x: { 'inf.roads': 0.3, 'inf.congestion': -0.1 }, econ: -0.005 },
  environment: { name: 'Environment and energy', grp: { yng: 0.03 }, x: { 'env.renew': 0.03 }, econ: -0.02 },
  housing: { name: 'Housing and community', grp: { rnt: 0.04, low: 0.03 }, x: { 'homeless.total': -0.3 }, econ: -0.02 },
  justice: { name: 'Public order and safety', grp: { fam: 0.01 }, x: { 'cr.property': -6 }, econ: 0.005 },
  other: { name: 'General government and other', grp: { wk: 0.02 }, econ: -0.005 },
};
let SPEND_FX: SpendFx = FED_SPEND_FX;
export const SPEND_PORTFOLIOS = Object.keys(SPEND_FX);
const spendProvisions = () =>
  SPEND_PORTFOLIOS.map((id): Provision => {
    const base = SPEND_BASE.find((x) => x.id === id)!;
    const f = SPEND_FX[id];
    const perPct = base.base / 100;
    const jobs = deptJobs(id);
    return {
      id: 'sp.' + id, label: f.name, min: -100, max: 200, step: 1, default: 0, unit: '%', left: 4, right: -3,
      help: `$${base.base}bn a year now: each 1% is about $${perPct.toFixed(2)}bn`,
      perUnit: {
        a: -perPct, g: 0.008 * perPct, j: (jobs.dj + jobs.ij) * perPct, jd: jobs.dj * perPct, i: 0.006 * perPct,
        grp: Object.fromEntries(Object.entries(f.grp ?? {}).map(([k, v]) => [k, (v ?? 0) * perPct])),
        x: f.x ? Object.fromEntries(Object.entries(f.x).map(([k, v]) => [k, v * perPct])) : undefined,
        set: f.set, ln: 'spend:' + id,
      },
    };
  });
const BUDGET_SPEND: PolicyArea = {
  id: 'budgetSpend',
  name: 'Program Spending',
  issue: 'economy',
  icon: '🏛️',
  kind: 'funding',
  category: 'Funding',
  provisions: spendProvisions(),
  model: (p) => {
    const out = sumFx(fxItems(BUDGET_SPEND, p) ?? [], 'Fund government programs');
    // more spending sits to the left, cuts to the right (sumFx ignores the sign of the slider)
    let econ = 0;
    for (const id of SPEND_PORTFOLIOS) econ += (p['sp.' + id] ?? 0) * SPEND_FX[id].econ * (spendBase(id) / 60);
    out.lean = { econ: clampLean(econ), social: 0 };
    const net = out.annual;
    out.goal = net < -2 ? 'Invest more in government services' : net > 2 ? 'Rein in spending to repair the budget' : 'Rebalance government spending';
    return out;
  },
  title: () => 'Appropriation Bill',
};
export const BUDGET_SPEND_AREA = BUDGET_SPEND;

// ---------------------------------------------------------------- the Budget: programs inside each department
export interface ProgramLine extends ProgramDef {
  dept: string;
  /** $bn a year at the start */
  base: number;
  /** the Budget provision that changes it */
  key: string;
}
/** Every program in every spending portfolio, with its dollars at the start. */
export function budgetPrograms(): ProgramLine[] {
  return SPEND_BASE.flatMap((dept) => {
    const defs = programsOf(JUR_ID, dept.id);
    const tot = defs.reduce((a, p) => a + p.share, 0) || 1;
    return defs.map((p) => ({ ...p, dept: dept.id, base: (dept.base * p.share) / tot, key: `pg.${dept.id}.${p.id}` }));
  });
}
/** Jobs per $bn across a portfolio (weighted by its programs). */
export function deptJobs(dept: string) {
  const list = budgetPrograms().filter((p) => p.dept === dept);
  const tot = list.reduce((a, p) => a + p.base, 0);
  if (!tot) return { dj: 2.5, ij: 2.5 };
  return { dj: list.reduce((a, p) => a + p.dj * p.base, 0) / tot, ij: list.reduce((a, p) => a + p.ij * p.base, 0) / tot };
}
const scaleRec = <K extends string>(o: Partial<Record<K, number>> | undefined, k: number) => (o ? (Object.fromEntries(Object.entries(o).map(([a, v]) => [a, (v as number) * k])) as Partial<Record<K, number>>) : undefined);
const programProvisions = (): Provision[] =>
  budgetPrograms()
    .filter((p) => !p.locked && SPEND_FX[p.dept])
    .map((p) => {
      const f = SPEND_FX[p.dept];
      const perPct = p.base / 100;
      return {
        id: p.key, label: p.name, min: -100, max: 300, step: 1, default: 0, unit: '%', left: 0, right: 0,
        help: `${p.mandatory ? 'Mandatory' : 'Discretionary'} · $${p.base.toFixed(p.base < 10 ? 2 : 1)}bn a year`,
        perUnit: { a: -perPct, g: 0.008 * perPct, j: (p.dj + p.ij) * perPct, jd: p.dj * perPct, i: 0.006 * perPct, grp: scaleRec(p.grp ?? f.grp, perPct), x: scaleRec(p.x, perPct) as Record<string, number> | undefined, ln: 'spend:' + p.dept },
      };
    });
const BUDGET_PROGRAMS: PolicyArea = {
  id: 'budgetPrograms',
  name: 'Department programs',
  issue: 'economy',
  icon: '🗂️',
  kind: 'funding',
  category: 'Funding',
  provisions: [],
  model: (p) => {
    const out = sumFx(fxItems(BUDGET_PROGRAMS, p) ?? [], 'Fund government programs');
    let econ = 0;
    for (const pr of budgetPrograms()) if (SPEND_FX[pr.dept]) econ += (p[pr.key] ?? 0) * SPEND_FX[pr.dept].econ * (pr.base / 60);
    out.lean = { econ: clampLean(econ), social: 0 };
    out.goal = out.annual < -2 ? 'Invest more in government services' : out.annual > 2 ? 'Cut programs to repair the budget' : 'Rebalance government programs';
    return out;
  },
  title: () => 'Appropriation Bill',
};
export const BUDGET_PROGRAMS_AREA = BUDGET_PROGRAMS;

// ---------------------------------------------------------------- the Budget: new ways to raise revenue
const yesNo = [{ value: 0, label: 'No' }, { value: 1, label: 'Yes' }];
function revenueProvisions(): Provision[] {
  const k = GDP_K;
  const P = (id: string, label: string, max: number, step: number, unit: string, help: string, fx: CatFx, min = 0): Provision => ({ id, label, min, max, step, default: 0, unit, left: 0, right: 0, help, perUnit: fx });
  const nat = JUR_ID === 'federal' || JUR_ID === 'nz';
  const out: Provision[] = [];
  if (JUR_ID === 'federal') {
    out.push(
      P('rv.gas', 'Levy on offshore oil and gas exports', 30, 1, '%', 'About $0.65bn a year per point of export value', { a: 0.65, g: -0.004, j: -0.15, e: -0.04, grp: { biz: -0.06, reg: -0.02 }, ln: 'tax:gaslevy' }),
      { ...P('rv.prrt', 'Close PRRT deduction loopholes', 1, 1, '', 'About $2.4bn a year', { a: 2.4, g: -0.01, j: -0.4, e: -0.25, grp: { biz: -0.2 }, ln: 'tax:prrt' }), options: yesNo },
      P('rv.bank', 'Major bank levy (now 0.06% of liabilities)', 0.3, 0.02, '%', 'About $2.5bn a year per 0.1%', { a: 25, i: 0.1, e: -2, grp: { fam: -2, biz: -1 }, ln: 'tax:company' }),
      P('rv.ftt', 'Financial transactions tax', 0.5, 0.05, '%', 'About $4bn a year per 0.1%', { a: 40, g: -0.3, j: -6, e: -2, grp: { biz: -1.5, ret: -0.5 }, ln: 'tax:ftt' }),
    );
  }
  if (nat)
    out.push(
      P('rv.windfall', 'Windfall profits tax on energy companies', 60, 5, '%', `About $${(0.18 * k).toFixed(2)}bn a year per point`, { a: 0.18 * k, g: -0.002 * k, j: -0.05 * k, e: -0.012, grp: { biz: -0.03 }, ln: 'tax:windfall' }),
      P('rv.wealth', 'Annual wealth tax on net wealth over $10m', 5, 0.25, '%', `About $${(9 * k).toFixed(1)}bn a year per point, after avoidance`, { a: 9 * k, g: -0.06, j: -1.5 * k, e: -0.35, grp: { biz: -0.5, ret: -0.15 }, ln: 'tax:wealth' }),
      P('rv.estate', 'Inheritance tax on estates over $5m', 50, 5, '%', `About $${(0.12 * k).toFixed(2)}bn a year per point`, { a: 0.12 * k, e: -0.015, grp: { ret: -0.02, fam: -0.01 }, ln: 'tax:estate' }),
      P('rv.land', 'National land value tax (not on the family home)', 2, 0.1, '%', `About $${(2.2 * k).toFixed(1)}bn a year per 0.1%`, { a: 22 * k, g: -0.03, j: -1 * k, e: -0.2, grp: { ret: -0.6, biz: -0.5, rnt: 0.1 }, ln: 'tax:land' }),
      P('rv.digital', 'Digital services tax on big tech', 10, 1, '%', `About $${(0.3 * k).toFixed(2)}bn a year per point`, { a: 0.3 * k, i: 0.005, e: -0.03, grp: { biz: -0.01 }, ln: 'tax:digital' }),
      P('rv.sugar', 'Levy on sugary drinks', 50, 5, 'c/L', `About $${(0.03 * k).toFixed(3)}bn a year per cent`, { a: 0.03 * k, i: 0.0008, e: 0.005, s: -0.004, grp: { low: -0.004 }, x: { 'h.obesity': -0.01 }, ln: 'tax:sugar' }),
    );
  if (JUR_ID === 'nz') out.push(P('rv.cgt', 'Capital gains tax (not on the family home)', 39, 1, '%', `About $${(0.1 * k * 6).toFixed(2)}bn a year per point`, { a: 0.6 * k, g: -0.003, e: -0.03, grp: { ret: -0.04, biz: -0.04 }, ln: 'tax:cgt' }));
  if (!nat) {
    const roy = pack(JUR_ID).revenue.find((r) => r.id === 'royalties')?.base ?? 0;
    if (roy > 0) out.push(P('rv.royalty', 'Mining and gas royalty rate increase', 10, 0.5, 'pts', `About $${(roy * 0.08).toFixed(2)}bn a year per point`, { a: roy * 0.08, g: -0.002 * roy, j: -0.05 * roy, e: -0.04, grp: { reg: -0.02 * roy, biz: -0.02 * roy }, ln: 'tax:royalties' }));
    out.push(
      P('rv.vacancy', 'Levy on homes left empty', 5, 0.5, '%', `About $${(0.15 * k * 10).toFixed(2)}bn a year per point of value`, { a: 1.5 * k, e: -0.05, grp: { rnt: 0.03, ret: -0.02 }, x: { 'housing.supply': 0.3 }, ln: 'tax:land' }),
      P('rv.congestion', 'CBD congestion charge', 20, 1, '$/day', `About $${(0.6 * k).toFixed(2)}bn a year per dollar`, { a: 0.6 * k, i: 0.002, e: -0.02, grp: { wk: -0.04 }, x: { 'inf.congestion': -0.04 }, ln: 'tax:motor' }),
      P('rv.betting', 'Point-of-consumption betting tax increase', 20, 1, 'pts', `About $${(0.25 * k).toFixed(2)}bn a year per point`, { a: 0.25 * k, e: -0.01, s: -0.01, ln: 'tax:gambling' }),
    );
  }
  out.push(
    P('rv.compliance', 'Funding for the tax office to chase unpaid tax', 5, 0.25, '$bn', 'Each $1bn spent recovers about $4.5bn', { a: 3.5, jd: 5.5, j: 5.5, e: -0.05, grp: { biz: -0.1 }, ln: JUR_ID === 'federal' || JUR_ID === 'nz' ? 'tax:income' : 'tax:payroll' }),
    P('rv.assets', 'Sell government assets (spread over the forward estimates)', 20 * Math.max(0.25, k), 0.5, '$bn/yr', 'One-off sales: the money stops when the assets are gone, and their dividends with them', { a: 1, jd: -0.4, j: -0.3, e: 0.12, grp: { wk: -0.01 }, ln: 'tax:assetSales' }),
  );
  return out;
}
const REVENUE_AREA: PolicyArea = {
  id: 'revenueRaising',
  name: 'New ways to raise revenue',
  issue: 'economy',
  icon: '🏦',
  kind: 'funding',
  category: 'Tax',
  desc: 'Wealth, land, resource and windfall taxes, levies, tax enforcement and asset sales.',
  provisions: [],
  model: (p) => {
    const out = sumFx(fxItems(REVENUE_AREA, p) ?? [], 'Raise new revenue');
    out.goal = out.annual > 1 ? 'Raise new revenue to fund services and repair the budget' : 'Rebalance the tax base';
    return out;
  },
  title: (p) => (p['rv.wealth'] || p['rv.estate'] ? 'Wealth and Estates Taxation Bill' : p['rv.gas'] || p['rv.prrt'] || p['rv.windfall'] ? 'Resources (Fair Return) Bill' : p['rv.land'] ? 'Land Value Tax Bill' : 'Revenue Measures Bill'),
};
export const REVENUE_AREA_DEF = REVENUE_AREA;

// ---------------------------------------------------------------- the Budget: a sovereign wealth fund and public energy
/** Offshore oil and gas (or royalty) revenue a year that a fund could bank, $bn. */
export function resourceRevenueBase() {
  if (JUR_ID === 'federal') return 4;
  if (JUR_ID === 'nz') return 0.4;
  return Math.max(0.2, (pack(JUR_ID).revenue.find((r) => r.id === 'royalties')?.base ?? 0) * 0.5);
}
function fundProvisions(): Provision[] {
  const k = GDP_K;
  const res = resourceRevenueBase();
  const nat = JUR_ID === 'federal';
  const fundName = JUR_ID === 'nz' ? 'the fund' : 'the fund';
  return [
    { id: 'swf.resource', label: nat ? 'Share of offshore oil and gas revenue banked in the fund' : JUR_ID === 'nz' ? 'Share of oil, gas and mineral royalties banked in the fund' : 'Share of mining and gas royalties banked in the fund', min: 0, max: 100, step: 5, default: 0, unit: '%', left: 0, right: 0, help: `About $${res.toFixed(1)}bn a year now, more with a gas levy: each point is $${(res / 100).toFixed(3)}bn kept out of the Budget`, perUnit: { a: -res / 100, e: -0.002, ln: 'spend:swf' } },
    { id: 'swf.annual', label: `Contribution to ${fundName} from the Budget`, min: 0, max: Math.round(60 * Math.max(0.25, k)), step: 0.5, default: 0, unit: '$bn/yr', left: 0, right: 0, help: 'Invested for future generations: it earns a return instead of paying down debt', perUnit: { a: -1, e: 0.01, ln: 'spend:swf' } },
    { id: 'swf.wind', label: 'Public wind farms (onshore and offshore)', min: 0, max: Math.round(30 * Math.max(0.25, k)), step: 0.5, default: 0, unit: '$bn/yr', left: 0, right: 0, help: 'Owned by the fund: about 6,500 jobs per $1bn, and dividends once they generate', perUnit: { a: -1, g: 0.012, j: 6.5, jd: 3.6, i: 0.004, e: -0.08, grp: { reg: 0.05, yng: 0.03, wk: 0.03 }, x: { 'env.renew': 0.12, 'env.emissions': -0.4 }, ln: 'spend:energy' } },
    { id: 'swf.solar', label: 'Public solar farms and big batteries', min: 0, max: Math.round(20 * Math.max(0.25, k)), step: 0.5, default: 0, unit: '$bn/yr', left: 0, right: 0, help: 'Owned by the fund: about 6,000 jobs per $1bn', perUnit: { a: -1, g: 0.011, j: 6, jd: 3.2, i: 0.004, e: -0.08, grp: { reg: 0.04, yng: 0.03 }, x: { 'env.renew': 0.1, 'env.emissions': -0.35, 'inf.power': -0.05 }, ln: 'spend:energy' } },
    { id: 'swf.grid', label: 'A public transmission and grid company', min: 0, max: Math.round(20 * Math.max(0.25, k)), step: 0.5, default: 0, unit: '$bn/yr', left: 0, right: 0, help: 'New interconnectors and lines, built and owned publicly', perUnit: { a: -1, g: 0.01, j: 5.5, jd: 3.2, i: 0.003, e: -0.06, grp: { reg: 0.04 }, x: { 'env.renew': 0.05, 'inf.grid': 0.8 }, ln: 'spend:energy' } },
    {
      id: 'swf.retailer', label: 'Public energy company', min: 0, max: 2, step: 1, default: 0, left: 0, right: 0, current: 0,
      options: [{ value: 0, label: 'None (private market)' }, { value: 1, label: 'A public energy retailer' }, { value: 2, label: 'A public retailer and generator' }],
      choices: [
        { label: 'None (private market)' },
        { label: 'A public energy retailer', a: -0.6 * k, jd: 1.5 * k, j: 2 * k, i: -0.03, e: -0.3, grp: { low: 0.3, fam: 0.25, biz: -0.05 }, x: { 'inf.power': -0.4 }, set: { 'energy.public': 1 }, ln: 'spend:energy', pro: ['Unions', 'Greens', 'Labor Left'], con: ['Business Groups'] },
        { label: 'A public retailer and generator', a: -2.5 * k, jd: 4 * k, j: 7 * k, i: -0.08, e: -0.6, grp: { low: 0.6, fam: 0.5, reg: 0.15, biz: -0.1 }, x: { 'inf.power': -1, 'env.renew': 0.4 }, set: { 'energy.public': 2 }, ln: 'spend:energy', pro: ['Unions', 'Greens', 'Labor Left'], con: ['Business Groups', 'Libertarians'] },
      ],
    },
    {
      id: 'swf.mandate', label: 'How the fund invests', min: 0, max: 2, step: 1, default: 0, left: 0, right: 0, current: 0,
      options: [{ value: 0, label: 'Balanced global portfolio (about 6% a year)' }, { value: 1, label: 'Home first: infrastructure and clean energy (about 5%, more local jobs)' }, { value: 2, label: 'Growth: mostly shares (about 7.5%, bigger swings)' }],
      choices: [
        { label: 'Balanced global portfolio' },
        { label: 'Home first: infrastructure and clean energy', g: 0.02, j: 4 * k, e: -0.1, grp: { wk: 0.05, reg: 0.05 }, set: { 'swf.mandate': 1 } },
        { label: 'Growth: mostly shares', e: 0.05, set: { 'swf.mandate': 2 } },
      ],
    },
    { id: 'swf.draw', label: 'Share of the fund’s earnings paid into the Budget', min: 0, max: 100, step: 5, default: 0, unit: '%', left: 0, right: 0, help: 'Spend the returns (and keep the capital) or let them compound', perUnit: { e: 0.002, set: { 'swf.draw': ['add', 1] } } },
  ];
}
const WEALTH_FUND: PolicyArea = {
  id: 'wealthFund',
  name: 'Sovereign wealth fund and public energy',
  issue: 'economy',
  icon: '🪙',
  kind: 'funding',
  category: 'Economy and Industry',
  desc: 'Bank resource revenue for future generations, and build publicly owned wind, solar and grid assets.',
  provisions: [],
  model: (p) => {
    const out = sumFx(fxItems(WEALTH_FUND, p) ?? [], 'Build public wealth');
    out.goal = (p['swf.wind'] ?? 0) + (p['swf.solar'] ?? 0) + (p['swf.grid'] ?? 0) + (p['swf.retailer'] ?? 0) > 0 ? 'Publicly owned clean energy and a wealth fund for future generations' : 'A sovereign wealth fund for future generations';
    return out;
  },
  title: (p) => ((p['swf.wind'] ?? 0) + (p['swf.solar'] ?? 0) + (p['swf.retailer'] ?? 0) > 0 ? 'Public Energy and National Wealth Fund Bill' : 'National Wealth Fund Bill'),
};
export const WEALTH_FUND_AREA = WEALTH_FUND;

/** The parts every Budget is drafted from (with any specific policies on top). */
export const budgetParts = () => [...BUDGET_TAX_AREAS, 'budgetSpend', 'budgetPrograms', 'revenueRaising', 'wealthFund'];
export const BUDGET_FIXED_PARTS = ['budgetSpend', 'budgetPrograms', 'revenueRaising', 'wealthFund'];

/** Rebuild the generated areas for the parliament in play. */
function rebuildFiscalAreas(id: JurId) {
  JUR_ID = id;
  GDP_K = id === 'federal' ? 1 : (pack(id).gsp || 600) / 2650;
  BUDGET_PROGRAMS.provisions = programProvisions();
  REVENUE_AREA.provisions = revenueProvisions();
  WEALTH_FUND.provisions = fundProvisions();
}

/** Jobs a bill creates (or costs), in thousands: paid for directly, and supported indirectly. */
export function jobsOf(areaId: string | undefined, prov: Record<string, number>) {
  let total = 0;
  let direct = 0;
  for (const leaf of leaves(areaId, prov)) {
    const items = fxItems(leaf.area, leaf.prov);
    if (items) {
      for (const it of items) {
        total += (it.fx.j ?? 0) * it.mult;
        direct += (it.fx.jd ?? 0) * it.mult;
      }
      continue;
    }
    const n = neutralProvisions(leaf.area);
    total += -(leaf.area.model(leaf.prov).unemployment - leaf.area.model(n).unemployment) * LF;
  }
  return { total, direct, indirect: total - direct };
}
/** Jobs created and lost (thousands), measure by measure: public sector (paid for directly) and private sector (supported indirectly). */
export interface JobsGross {
  pubUp: number;
  pubDown: number;
  privUp: number;
  privDown: number;
}
export function jobsGross(areaId: string | undefined, prov: Record<string, number>): JobsGross {
  const g: JobsGross = { pubUp: 0, pubDown: 0, privUp: 0, privDown: 0 };
  const add = (pub: number, priv: number) => {
    if (pub > 0) g.pubUp += pub;
    else g.pubDown += pub;
    if (priv > 0) g.privUp += priv;
    else g.privDown += priv;
  };
  for (const leaf of leaves(areaId, prov)) {
    const items = fxItems(leaf.area, leaf.prov);
    if (items) {
      for (const it of items) {
        const d = (it.fx.jd ?? 0) * it.mult;
        add(d, (it.fx.j ?? 0) * it.mult - d);
      }
      continue;
    }
    const n = neutralProvisions(leaf.area);
    add(0, -(leaf.area.model(leaf.prov).unemployment - leaf.area.model(n).unemployment) * LF);
  }
  return g;
}
/** The tax policies a Budget can change. */
export const BUDGET_TAX_AREAS = ['incomeTax', 'levies', 'companyTax', 'gst', 'investment', 'excise'];
const FED_TAX_AREAS = [...BUDGET_TAX_AREAS];

// ---------------------------------------------------------------- the full list
const OLD_CATEGORY: Record<string, string> = {
  incomeTax: 'Tax', companyTax: 'Tax', gst: 'Tax', levies: 'Tax', investment: 'Tax', excise: 'Tax', health: 'Health', education: 'Education', welfare: 'Social Services', childcare: 'Social Services',
  infrastructure: 'Infrastructure', environment: 'Environment and Energy', housing: 'Housing', industrial: 'Employment and Workplace', defence: 'Defence', immigration: 'Immigration', justice: 'Justice and Policing', integrity: 'Democracy and Integrity',
};
for (const a of POLICY_AREAS) a.category = OLD_CATEGORY[a.id] ?? a.category;
// no artificial caps: rates can go as high (or low) as the law allows, but the further they go the
// less each point raises (people work, invest and spend less, and avoid more)
const WIDE: Record<string, Record<string, [number, number]>> = {
  incomeTax: { low: [-15, 20], top: [-45, 40], threshold: [-18000, 60000], mid: [-25, 30], third: [-30, 30], t3: [-60000, 150000], t4: [-100000, 300000], lito: [-700, 3000] },
  companyTax: { rate: [-30, 30], small: [-25, 30], writeoff: [0, 1000] },
  gst: { rate: [-10, 20] },
  levies: { levy: [-2, 8], mls: [-1.5, 5] },
  investment: { cgt: [-50, 50], supTax: [-15, 30], sg: [-12, 8] },
  excise: { fuel: [-51, 60], tobacco: [-100, 200], alcohol: [-100, 200], wet: [-29, 30], lct: [-33, 40], tariff: [-5, 45], fbt: [-47, 20], prrt: [-40, 40] },
};
const PEAK: Record<string, Record<string, number>> = { incomeTax: { low: 30, mid: 35, top: 40, third: 35 }, companyTax: { rate: 35, small: 35 }, gst: { rate: 30 }, levies: { levy: 12 } };
/** A rise of v points raises less and less as it grows: revenue peaks at twice `peak`. */
const diminish = (v: number, peak: number) => (v > 0 ? v * Math.max(0, 1 - v / (2 * peak)) : v);
for (const a of POLICY_AREAS) {
  for (const pr of a.provisions) {
    const w = WIDE[a.id]?.[pr.id];
    if (w) [pr.min, pr.max] = w;
  }
  const peaks = PEAK[a.id];
  if (!peaks) continue;
  const base = a.model;
  a.model = (p) => {
    const q = { ...p };
    let drag = 0;
    for (const [k, pk] of Object.entries(peaks)) {
      const v = p[k] ?? 0;
      q[k] = diminish(v, pk);
      if (v > 0) drag += (v / pk) * (v / pk) * 0.25;
    }
    const out = base(q);
    // the damage does not diminish: a heavy rise weighs on growth and jobs beyond the straight-line estimate
    const lin = base(p);
    return { ...out, growth: lin.growth - drag, unemployment: lin.unemployment + drag * 0.4 };
  };
}
const FED_LEGACY = [...POLICY_AREAS];
const FED_CATALOGUE = [...CATALOGUE];
const FED_CATEGORIES = [...CATEGORIES];
const FED_TEMPLATES = [...TEMPLATES];
POLICY_AREAS.push(...CATALOGUE.map(catalogueArea));

/** Swap the policy world between the Commonwealth and New South Wales. */
// ---------------------------------------------------------------- the electoral system
/** The electoral systems a parliament can legislate for, as provision values. */
export const SYSTEM_VALUES = ['irv', 'fptp', 'mmp', 'stv'] as const;
const SYSTEM_LABELS = [
  'Preferential voting (instant runoff) in single-member seats',
  'First past the post in single-member seats',
  'Mixed-member proportional (electorates plus party lists)',
  'Multi-member electorates (single transferable vote)',
];
/**
 * Change how the lower house is elected. Proportional systems suit the Greens and the minor
 * parties; first past the post suits the two big parties. The new system takes effect at the next
 * general election.
 */
export const ELECTORAL_SYSTEM_AREA: PolicyArea = {
  id: 'electoralSystem',
  category: 'Democracy and Integrity',
  name: 'Electoral System',
  issue: 'integrity',
  icon: '🗳️',
  desc: 'How the lower house is elected: preferential, first past the post, MMP or multi-member electorates. Takes effect at the next general election.',
  provisions: [
    {
      id: 'system',
      label: 'Electoral system',
      min: 0,
      max: 3,
      step: 1,
      default: 2,
      current: 0,
      options: SYSTEM_LABELS.map((label, value) => ({ value, label })),
      left: 2,
      right: 1,
      help: 'Preferential and first past the post elect one member per seat. MMP adds list seats so each party gets its share of the party vote (5% or one electorate to qualify). Multi-member electorates elect several members each by quota.',
    },
  ],
  model: (p) => ({
    annual: -0.02,
    growth: 0,
    unemployment: 0,
    inflation: 0,
    wages: 0,
    groups: { young: p.system === 2 || p.system === 3 ? 0.4 : p.system === 1 ? -0.3 : 0, regional: p.system === 1 ? 0.2 : p.system === 2 ? -0.15 : 0 },
    lean: { econ: 0, social: p.system === 2 ? -0.35 : p.system === 3 ? -0.3 : p.system === 1 ? 0.35 : 0 },
    goal: p.system === 1 ? 'Simple, decisive elections' : p.system === 0 ? 'Majority winners in every seat' : 'A parliament that looks like the vote',
  }),
  title: (p) =>
    ['Electoral Reform (Preferential Voting) Bill', 'Electoral Reform (First Past the Post) Bill', 'Electoral Reform (Mixed-Member Proportional) Bill', 'Electoral Reform (Multi-Member Electorates) Bill'][p.system] ?? 'Electoral Reform Bill',
};
/** Mark the system the parliament uses now ("current") and offer a change by default. */
export function setElectoralCurrent(value: number) {
  const pr = ELECTORAL_SYSTEM_AREA.provisions[0];
  pr.current = value;
  pr.default = value === 2 ? 1 : 2;
  pr.options = SYSTEM_LABELS.map((label, v) => ({ value: v, label: v === value ? `${label} (current)` : label }));
  if (!POLICY_AREAS.includes(ELECTORAL_SYSTEM_AREA)) POLICY_AREAS.push(ELECTORAL_SYSTEM_AREA);
}

export function setPolicyJurisdiction(id: JurId) {
  const nsw = id !== 'federal';
  const P = pack(id);
  const swap = <T,>(arr: T[], items: T[]) => arr.splice(0, arr.length, ...items);
  const cats = nsw ? P.categories : (FED_CATEGORIES as string[]);
  const kIdeas = id === 'federal' ? 1 : (P.gsp || 600) / 2650;
  swap(CATALOGUE, [...(nsw ? P.catalogue : FED_CATALOGUE), ...ideasFor(id, kIdeas, cats)]);
  swap(CATEGORIES as unknown as string[], cats);
  swap(TEMPLATES, nsw ? P.templates : FED_TEMPLATES);
  swap(POLICY_AREAS, [...(nsw ? P.taxAreas : FED_LEGACY), ...CATALOGUE.map(catalogueArea), ELECTORAL_SYSTEM_AREA, REVENUE_AREA, WEALTH_FUND]);
  swap(BUDGET_TAX_AREAS, nsw ? P.taxIds : FED_TAX_AREAS);
  SPEND_BASE = nsw ? P.portfolios : PORTFOLIOS;
  SPEND_FX = nsw ? (P.spendFx as SpendFx) : FED_SPEND_FX;
  swap(SPEND_PORTFOLIOS, Object.keys(SPEND_FX));
  FUNDING.provisions = [...cutProvisions(nsw ? P.cuts : CUTS), ...(nsw ? P.fundingTax : FED_FUNDING_TAX)];
  rebuildFiscalAreas(id);
  BUDGET_SPEND.provisions = spendProvisions();
  BUDGET_SPEND.title = () => (nsw ? 'Appropriation Bill' : 'Appropriation Bill');
  pkgCache.clear();
}
export const FUNDING_AREA = FUNDING;
export { CATEGORIES };

// ---------------------------------------------------------------- packages: several policies in one bill
const pkgCache = new Map<string, PolicyArea>();
export const packageId = (ids: string[]) => (ids.length === 1 ? ids[0] : 'pkg:' + ids.join('+'));
export function packageParts(id: string) {
  return id.startsWith('pkg:') ? id.slice(4).split('+') : [id];
}

function buildPackage(id: string): PolicyArea | undefined {
  const comps = packageParts(id).map((c) => (c === 'funding' || c === 'budgetSpend' || c === 'budgetPrograms' || c === 'revenueRaising' || c === 'wealthFund' ? areaOf(c) : POLICY_AREAS.find((a) => a.id === c))).filter((a): a is PolicyArea => !!a);
  if (!comps.length) return undefined;
  const main = comps.filter((c) => c.kind !== 'funding');
  const lead = main[0] ?? comps[0];
  const sub = (p: Record<string, number>, c: PolicyArea) => {
    const o: Record<string, number> = { start: p.start ?? 0, phase: p.phase ?? 1 };
    for (const pr of c.provisions) o[pr.id] = p[`${c.id}.${pr.id}`] ?? pr.default;
    return o;
  };
  const area: PolicyArea = {
    id,
    name: main.map((c) => c.name).join(', ') || lead.name,
    issue: lead.issue,
    icon: lead.icon,
    category: lead.category,
    desc: main.map((c) => c.desc ?? c.name).join(' '),
    kind: 'package',
    components: comps.map((c) => c.id),
    provisions: comps.flatMap((c) => c.provisions.map((pr) => ({ ...pr, id: `${c.id}.${pr.id}`, label: pr.label, help: pr.help ? pr.help : c.name }))),
    model: (p) => {
      const parts = comps.map((c) => c.model(sub(p, c)));
      const out: PolicyEffect = { annual: 0, growth: 0, unemployment: 0, inflation: 0, wages: 0, groups: {}, lean: { econ: 0, social: 0 }, goal: parts[comps.indexOf(lead)]?.goal ?? '' };
      let n = 0;
      for (const e of parts) {
        out.annual += e.annual;
        out.growth += e.growth;
        out.unemployment += e.unemployment;
        out.inflation += e.inflation;
        out.wages += e.wages;
        for (const [k, v] of Object.entries(e.groups)) out.groups[k as GroupId] = (out.groups[k as GroupId] ?? 0) + (v ?? 0);
        if (e.lean.econ || e.lean.social) {
          out.lean.econ += e.lean.econ;
          out.lean.social += e.lean.social;
          n++;
        }
      }
      if (n > 1) out.lean = { econ: clampLean(out.lean.econ / Math.sqrt(n)), social: clampLean(out.lean.social / Math.sqrt(n)) };
      return out;
    },
    title: (p) => {
      if (main.length <= 1) return lead.title(sub(p, lead));
      if (main.length === 2) return `${main[0].name} and ${main[1].name} Bill`;
      return `${main[0].name} and Other Measures Bill`;
    },
  };
  return area;
}

export function areaOf(id?: string): PolicyArea | undefined {
  if (!id) return undefined;
  if (id === 'funding') return FUNDING;
  if (id === 'budgetSpend') return BUDGET_SPEND;
  if (id === 'budgetPrograms') return BUDGET_PROGRAMS;
  if (id === 'revenueRaising') return REVENUE_AREA;
  if (id === 'wealthFund') return WEALTH_FUND;
  if (!id.startsWith('pkg:')) return POLICY_AREAS.find((a) => a.id === id);
  let a = pkgCache.get(id);
  if (!a) {
    a = buildPackage(id);
    if (a) pkgCache.set(id, a);
  }
  return a;
}

/** A bill's single policies with their own provisions (packages split apart). */
export function leaves(areaId: string | undefined, prov: Record<string, number>): { area: PolicyArea; prov: Record<string, number> }[] {
  const area = areaOf(areaId);
  if (!area) return [];
  if (area.kind !== 'package') return [{ area, prov }];
  return (area.components ?? []).map((cid) => {
    const c = areaOf(cid)!;
    const o: Record<string, number> = { start: prov.start ?? 0, phase: prov.phase ?? 1 };
    for (const pr of c.provisions) o[pr.id] = prov[`${cid}.${pr.id}`] ?? pr.default;
    return { area: c, prov: o };
  });
}

// ---------------------------------------------------------------- who likes it
const AUTO = (fx: CatFx): { pro: string[]; con: string[] } => {
  const pro: string[] = [];
  const con: string[] = [];
  const e = fx.e ?? 0;
  const s = fx.s ?? 0;
  if (e < -0.15) (pro.push('Labor Left', 'Unions'), con.push('Fiscal Hawks'));
  if (e > 0.15) (pro.push('Fiscal Hawks', 'Business Groups'), con.push('Unions'));
  if (s < -0.15) (pro.push('Social Progressives', 'Greens'), con.push('Conservatives'));
  if (s > 0.15) (pro.push('Conservatives', 'One Nation'), con.push('Social Progressives'));
  const g = fx.grp ?? {};
  if ((g.reg ?? 0) > 0.3) pro.push('Regional Australians');
  if ((g.reg ?? 0) < -0.3) con.push('Nationals');
  if ((g.ret ?? 0) > 0.3) pro.push('Retirees');
  if ((g.rnt ?? 0) > 0.3) pro.push('Renters');
  if ((g.yng ?? 0) > 0.3) pro.push('Young Voters');
  if ((g.biz ?? 0) < -0.3) con.push('Small Business');
  if ((g.biz ?? 0) > 0.3) pro.push('Small Business');
  if ((fx.x?.['env.emissions'] ?? 0) < 0) pro.push('Environmentalists');
  if ((fx.a ?? 0) < -3) con.push('Fiscal Hawks');
  return { pro: [...new Set(pro)], con: [...new Set(con)] };
};
export function tagsOf(fx: CatFx) {
  const a = AUTO(fx);
  return { pro: [...new Set(fx.pro?.length ? fx.pro : a.pro)], con: [...new Set(fx.con?.length ? fx.con : a.con)] };
}
/** Who a bill will be popular and unpopular with. */
export function supportTags(areaId: string, prov: Record<string, number>) {
  const pro = new Map<string, number>();
  const con = new Map<string, number>();
  for (const l of leaves(areaId, prov)) {
    const items = fxItems(l.area, l.prov);
    const list = items ? items.map((x) => x.fx) : [(() => {
      const e = l.area.model(l.prov);
      return { e: e.lean.econ, s: e.lean.social, a: e.annual, grp: Object.fromEntries((Object.keys(GK) as GroupKey[]).map((k) => [k, e.groups[GK[k]] ?? 0])) } as CatFx;
    })()];
    for (const fx of list) {
      const t = tagsOf(fx);
      for (const x of t.pro) pro.set(x, (pro.get(x) ?? 0) + 1);
      for (const x of t.con) con.set(x, (con.get(x) ?? 0) + 1);
    }
  }
  const top = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const p = top(pro);
  const c = top(con).filter((x) => !p.slice(0, 3).includes(x));
  return { pro: p.slice(0, 5), con: c.slice(0, 5) };
}

// the federal Parliament is the default world
rebuildFiscalAreas('federal');
POLICY_AREAS.push(REVENUE_AREA, WEALTH_FUND);
