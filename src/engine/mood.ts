// Public mood: how voters rate the government's handling of each issue, how they feel about
// the tax they pay and the state of the budget. It moves every week with the economy, laws
// and Budget measures in force, how well ministers run their departments, and the news, and
// it feeds the polls: an unpopular government bleeds support to the opposition.
import { ISSUES, type PollBloc } from '../data/parties';
import { DEPARTMENTS, POLICY0, PORTFOLIOS } from '../data/australia';
import { BASE_SALIENCE } from './dynamics';
import { lawLines, latestReport, policyNow } from './stats';
import { clamp, notePoll } from './helpers';
import type { GameState, Mood } from './types';
import type { Rng } from './rng';
import { JUR, debtComfort } from './jur';
import { spendBase } from '../data/policies';

/** The department that answers for each issue, and the spending line that funds it. */
const ISSUE_DEPT: Record<string, { depts: string[]; spend?: string[] }> = {
  economy: { depts: ['treasury', 'finance', 'industry'] },
  housing: { depts: ['housing'], spend: ['housing'] },
  health: { depts: ['health'], spend: ['health'] },
  welfare: { depts: ['dss', 'dewr'], spend: ['social', 'ndis'] },
  climate: { depts: ['dcceew'], spend: ['environment'] },
  immigration: { depts: ['homeAffairs'] },
  crime: { depts: ['ag', 'homeAffairs'], spend: ['justice'] },
  transport: { depts: ['infrastructure'], spend: ['infrastructure'] },
  defence: { depts: ['defence'], spend: ['defence'] },
  education: { depts: ['education'], spend: ['education'] },
};

/** The same for New South Wales: state agencies and Budget lines. */
const NSW_ISSUE_DEPT: Record<string, { depts: string[]; spend?: string[] }> = {
  economy: { depts: ['nswTreasury', 'customer'] },
  housing: { depts: ['homesNsw', 'planning'], spend: ['housing'] },
  health: { depts: ['nswHealth'], spend: ['health'] },
  welfare: { depts: ['dcj'], spend: ['social'] },
  climate: { depts: ['dcceew'], spend: ['environment'] },
  immigration: { depts: ['premiers'] },
  crime: { depts: ['police', 'dcj'], spend: ['justice'] },
  transport: { depts: ['tfnsw'], spend: ['transport'] },
  defence: { depts: ['premiers'] },
  education: { depts: ['nswEducation'], spend: ['education'] },
};
/** Victoria's agencies. */
const VIC_ISSUE_DEPT: Record<string, { depts: string[]; spend?: string[] }> = {
  economy: { depts: ['dtf', 'djsir'] },
  housing: { depts: ['homesVic', 'dtp'], spend: ['housing'] },
  health: { depts: ['vicHealth'], spend: ['health'] },
  welfare: { depts: ['dffh'], spend: ['social'] },
  climate: { depts: ['deeca'], spend: ['environment'] },
  immigration: { depts: ['dpc'] },
  crime: { depts: ['vicPol', 'djcs'], spend: ['justice'] },
  transport: { depts: ['dtp'], spend: ['transport'] },
  defence: { depts: ['dpc'] },
  education: { depts: ['vicEducation'], spend: ['education'] },
};
const QLD_ISSUE_DEPT: Record<string, { depts: string[]; spend?: string[] }> = {
  economy: { depts: ['qt', 'dsdip'] },
  housing: { depts: ['dhpw', 'dsdip'], spend: ['housing'] },
  health: { depts: ['qh'], spend: ['health'] },
  welfare: { depts: ['dfsds'], spend: ['social'] },
  climate: { depts: ['energy'], spend: ['environment'] },
  immigration: { depts: ['dpc'] },
  crime: { depts: ['qps', 'doj'], spend: ['justice'] },
  transport: { depts: ['tmr'], spend: ['transport'] },
  defence: { depts: ['dpc'] },
  education: { depts: ['qldEducation'], spend: ['education'] },
};
export const MOOD_ISSUES = Object.keys(ISSUE_DEPT);
/** The other states and territories: the agencies are found by the policy areas they run. */
const ISSUE_CAT: Record<string, string> = {
  economy: 'Tax', housing: 'Housing and Planning', health: 'Health', welfare: 'Families and Communities', climate: 'Energy and Environment', immigration: '', crime: 'Police and Justice',
  transport: 'Transport and Roads', defence: '', education: 'Education and Skills',
};
function genericIssueDept(id: string): { depts: string[]; spend?: string[] } {
  const cat = ISSUE_CAT[id];
  const depts = DEPARTMENTS.filter((d) => (cat ? d.cats.includes(cat) : d.role === 'Prime Minister')).map((d) => d.id);
  return { depts: depts.length ? depts : DEPARTMENTS.filter((d) => d.role === 'Prime Minister').map((d) => d.id), spend: NSW_ISSUE_DEPT[id]?.spend };
}

function minister(s: GameState, role: string) {
  if (role === 'Prime Minister') return s.people[s.government.pmId];
  return s.people[s.government.ministry.find((m) => m.role === role)?.personId ?? ''];
}

/** Where the mood is heading this week: what each issue, taxes and the budget would settle at. */
export function moodTargets(s: GameState) {
  const e = s.national.economy;
  const rep = latestReport(s);
  const v = rep?.v ?? {};
  const val = (k: string, d: number) => (Number.isFinite(v[k]) ? v[k] : d);
  const { P } = policyNow(s);
  const P0 = POLICY0;
  const LL = lawLines(s).lines;
  const funding = (ids: string[] = []) => ids.reduce((a, id) => a + (-(LL['spend:' + id] ?? 0) / ((JUR.state ? spendBase(id) : PORTFOLIOS.find((p) => p.id === id)?.base) || 50)) * 100, 0);
  const dept = (ids: string[]) => {
    let x = 0;
    for (const id of ids) {
      const d = DEPARTMENTS.find((k) => k.id === id);
      if (!d) continue;
      const m = minister(s, d.role);
      const skill = m ? ((m.skills.management ?? 5) + (m.skills.intelligence ?? 5)) / 2 : 4;
      x += (val('dept.' + id, d.base) - d.base) * 0.3 + (skill - 5) * 1.2;
    }
    return x / Math.max(1, ids.length);
  };
  const base: Record<string, number> = {
    economy: 50 + (e.growth - 2) * 5 - (e.unemployment - 4.3) * 6 - Math.max(0, e.inflation - 3) * 6 - (e.cashRate - 3.6) * 2 + (e.wages - e.inflation) * 3,
    health: 50 + (val('h.bulk', 78) - 78) * 0.6 + (val('h.edOnTime', 66) - 66) * 0.4 + (P['h.medicare'] - P0['h.medicare']) * 1.5,
    education: 48 + (val('ed.score', 520) - 520) * 0.3 + (P['ed.schools'] - P0['ed.schools']) * 1.2,
    housing: 42 - (val('rent.afford', 31.3) - 31.3) * 1.5 - (val('homeless.total', 122) - 122) / 5 + (val('home.own', 66) - 66) + (P['hs.homes'] - P0['hs.homes']) * 0.05,
    welfare: 50 - (val('pov.rate', 13.4) - 13.4) * 2 + (P['w.js'] - P0['w.js']) / 25,
    crime: 50 - (val('cr.rate', 7305) / 7305 - 1) * 40,
    climate: 47 + (val('env.renew', 41) - 41) * 0.5,
    immigration: 50 - Math.abs(val('mig.nom', 260) - 260) / 20,
    defence: 52 + (P.def - P0.def) * 15,
    transport: 50 + (val('inf.score', 63) - 63) * 0.4,
  };
  const issues: Record<string, number> = {};
  for (const id of MOOD_ISSUES) {
    const map = JUR.vic ? VIC_ISSUE_DEPT[id] : JUR.qld ? QLD_ISSUE_DEPT[id] : JUR.nsw ? NSW_ISSUE_DEPT[id] : JUR.state ? genericIssueDept(id) : ISSUE_DEPT[id];
    // what the Budget and laws put into the area, how the department is run, and the news
    const sal = s.national.salience[id] ?? 4;
    const news = -(sal - (BASE_SALIENCE[id] ?? 4)) * 1.6;
    issues[id] = clamp(base[id] + funding(map.spend) * 0.4 + dept(map.depts) + news, 8, 92);
  }
  // tax: rates above the starting schedule, bracket creep, and the overall tax take
  const taxIdx =
    (P['it.r1'] - P0['it.r1']) * 0.9 + (P['it.r2'] - P0['it.r2']) * 1.4 + (P['it.r3'] - P0['it.r3']) * 0.5 + (P['it.r4'] - P0['it.r4']) * 0.25 -
    ((P['it.free'] - P0['it.free']) / 1000) * 0.5 - ((P['it.lito'] - P0['it.lito']) / 100) * 0.3 + (P.gst - P0.gst) * 1.6 + (P.ml - P0.ml) * 1.2 +
    (P['co.large'] - P0['co.large']) * 0.12 + ((P['ex.fuel'] - P0['ex.fuel']) / 5) * 0.6;
  // state taxes: each $1bn a year more from households (less from businesses) weighs on the mood
  const stateTax = (LL['tax:duty'] ?? 0) * 1 + (LL['tax:land'] ?? 0) * 0.6 + (LL['tax:motor'] ?? 0) * 1.2 + (LL['tax:payroll'] ?? 0) * 0.3 + (LL['tax:gambling'] ?? 0) * 0.15;
  const creep = JUR.state ? 0 : (val('tax.gdp', 25.5) - 25.5) * 2.5;
  const tax = clamp(50 - (JUR.state ? stateTax * 2.5 : taxIdx * 4) - creep - Math.max(0, e.inflation - 3) * 1.5, 5, 95);
  // the budget: deficits and a rising debt worry voters (and surpluses reassure them)
  const debtPct = e.debt ?? 34;
  const debt = JUR.state ? clamp(55 - Math.max(0, debtPct - debtComfort()) * 1.6 + clamp(e.budget, -3, 1.5) * 8, 5, 95) : clamp(55 - Math.max(0, debtPct - 30) * 0.9 + clamp(e.budget, -6, 3) * 4, 5, 95);
  // overall approval: issues weighted by how much voters care, then taxes and the books
  let w = 0;
  let sum = 0;
  for (const id of MOOD_ISSUES) {
    const k = Math.max(0.5, s.national.salience[id] ?? 4);
    w += k;
    sum += issues[id] * k;
  }
  const weeksIn = (new Date(s.date).getTime() - new Date(s.government.since).getTime()) / (7 * 864e5);
  const honeymoon = weeksIn < 30 ? 7 * (1 - weeksIn / 30) : 0;
  const scandals = s.log.filter((l) => l.kind === 'scandal' && (new Date(s.date).getTime() - new Date(l.date).getTime()) / 864e5 < 70).length;
  const defeats = s.bills.filter((b) => b.govDefeat && (new Date(s.date).getTime() - new Date(b.houseVoteDate ?? '1900-01-01').getTime()) / 864e5 < 90).length;
  const approval = clamp((sum / w) * 0.65 + tax * 0.2 + debt * 0.15 + honeymoon - scandals * 2 - defeats * 1.5, 10, 90);
  return { issues, tax, debt, approval };
}

/** Weekly: the mood drifts toward where things stand, and moves the polls. */
export function moodWeekly(s: GameState, rng: Rng) {
  const t = moodTargets(s);
  if (!s.mood) {
    s.mood = { approval: t.approval, tax: t.tax, debt: t.debt, issues: { ...t.issues }, history: [] };
  }
  const m: Mood = s.mood;
  const k = 0.14;
  for (const id of MOOD_ISSUES) m.issues[id] = clamp((m.issues[id] ?? t.issues[id]) + (t.issues[id] - (m.issues[id] ?? t.issues[id])) * k + rng.normal(0, 0.8), 5, 95);
  m.tax = clamp(m.tax + (t.tax - m.tax) * k + rng.normal(0, 0.6), 3, 97);
  m.debt = clamp(m.debt + (t.debt - m.debt) * k + rng.normal(0, 0.6), 3, 97);
  m.approval = clamp(m.approval + (t.approval - m.approval) * 0.12 + rng.normal(0, 0.9), 8, 92);
  m.history.push({ date: s.date, approval: Math.round(m.approval * 10) / 10, tax: Math.round(m.tax * 10) / 10, debt: Math.round(m.debt * 10) / 10 });
  if (m.history.length > 260) m.history.splice(0, m.history.length - 260);
  if (s.phase !== 'term' && s.phase !== 'campaign') return;
  // the polls: approval of the government, and how people feel about taxes and debt
  const govBloc: PollBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  const oppBloc: PollBloc = govBloc === 'ALP' ? 'COAL' : 'ALP';
  const parts: { label: string; value: number }[] = [
    { label: 'Government approval', value: (m.approval - 45) * 0.0011 },
    { label: 'Tax burden', value: (m.tax - 50) * 0.0006 },
    { label: 'Budget and debt', value: (m.debt - 50) * 0.0004 },
  ];
  let total = 0;
  for (const p of parts) total += p.value;
  s.national.pressure[govBloc] += total;
  s.national.pressure[oppBloc] -= total * 0.55;
  notePoll(s, 'The government\u2019s record', govBloc, total * 0.9);
  notePoll(s, 'The government\u2019s record', oppBloc, -total * 0.55 * 0.9);
  // unhappy voters who will not go to the opposition drift to minor parties
  if (total < 0) {
    s.national.pressure.ONP -= total * 0.2;
    s.national.pressure.GRN -= total * 0.15;
    s.national.pressure.IND -= total * 0.1;
  }
  m.drivers = parts;
  s.pollDrivers = s.pollDrivers ?? { economy: 0, laws: {} };
  s.pollDrivers.laws['Public mood (approval, taxes, debt)'] = (s.pollDrivers.laws['Public mood (approval, taxes, debt)'] ?? 0) + total;
}

export function issueName(id: string) {
  return ISSUES.find((i) => i.id === id)?.name ?? id;
}

/** How a Budget's tax changes would move tax happiness (points, before the drift). */
export function taxMoodDelta(prov: Record<string, number>) {
  const g = (k: string) => prov[k] ?? 0;
  const idx =
    g('incomeTax.low') * 2.3 + g('incomeTax.mid') * 1.4 + g('incomeTax.third') * 0.5 + g('incomeTax.top') * 0.25 - (g('incomeTax.threshold') / 1000) * 0.5 -
    (g('incomeTax.lito') / 100) * 0.3 + g('gst.rate') * 1.6 + g('gst.food') * 6 + g('levies.levy') * 1.2 + g('companyTax.rate') * 0.12 + (g('excise.fuel') / 5) * 0.6;
  if (JUR.state) {
    // NSW: stamp duty and car rego are what households notice
    const st = -(g('transferDuty.fhb') / 50) * 0.11 + g('transferDuty.rates') * 0.105 + g('landTax.rate') * 2.5 + (g('motorTax.rego') / 10) * 0.43 + g('motorTax.ev') * 0.15 + g('payrollTax.rate') * 0.8;
    return -st * 2.5;
  }
  return -idx * 4;
}
