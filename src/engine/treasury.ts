// The Treasury: every dollar coming in and going out, line by line, and what happens to a surplus.
//
// Income and payroll tax move with the number of people in work: more jobs, more receipts. National
// and state focuses, decisions, projects and events that raise or cost money get lines of their own.
// Once the debt is paid off, a surplus builds cash reserves (which earn interest) or goes into a
// sovereign wealth fund (whose earnings can be paid back into the Budget). Running a deficit with
// reserves in the bank draws them down before any new borrowing.
import { JUR, debtComfort } from './jur';
import { pack } from '../data/statePack';
import { clamp, msg, news, player } from './helpers';
import { nationAdj, PROJECTS, bnScale } from './decisions';
import { labourForce, revenueBreakdown, spendingBreakdown } from './fiscal';
import { stateFinances } from './budget';
import { latestReport } from './stats';
import type { GameState } from './types';

const YEAR = 365.25 * 864e5;

/** People in work now, at the start, and the difference (thousands). */
export function employment(s: GameState) {
  const e = s.national.economy;
  const lf = labourForce();
  const employed = lf * (1 - e.unemployment / 100);
  const emp0 = e.emp0 ?? employed;
  return { employed, emp0, delta: employed - emp0, ratio: employed / Math.max(1, emp0) };
}

/** The economy's size now ($bn a year). */
export function gdpNow(s: GameState) {
  if (JUR.state) return stateFinances(s).gsp;
  const yrs = Math.max(0, (new Date(s.date).getTime() - new Date('2025-07-01').getTime()) / YEAR);
  return latestReport(s)?.v.gdp ?? JUR.gdp * Math.pow(1.05, yrs);
}

/** Interest the reserves earn a year ($bn): about the cash rate. */
export const reservesIncome = (s: GameState) => ((s.national.economy.reserves ?? 0) * Math.max(0.1, s.national.economy.cashRate)) / 100;

/** Where the debt sits on a ratings agency's scale. */
export function creditRating(s: GameState) {
  const d = s.national.economy.debt ?? 34;
  const c = JUR.state ? debtComfort() : 35;
  const r = d / Math.max(1, c);
  const res = s.national.economy.reserves ?? 0;
  if (d <= 0.05 && res > 0) return 'AAA';
  return r < 0.7 ? 'AAA' : r < 1 ? 'AA+' : r < 1.25 ? 'AA' : r < 1.5 ? 'AA−' : r < 1.8 ? 'A+' : r < 2.2 ? 'A' : r < 2.8 ? 'BBB' : 'BB';
}

export interface TLine {
  id: string;
  name: string;
  value: number;
  /** a black-and-white symbol (Glyph name) */
  glyph: string;
  note?: string;
  /** where the line comes from */
  src: 'tax' | 'jobs' | 'focus' | 'decision' | 'project' | 'fund' | 'reserves' | 'program' | 'interest' | 'law';
}

const TAX_GLYPH: [RegExp, string][] = [
  [/payroll/i, 'people'], [/income|paye/i, 'coin'], [/gst|consum/i, 'shop'], [/company/i, 'tower'], [/duty|stamp|land|property|vacan/i, 'house'], [/royalt|mining|resource|gas|prrt/i, 'pick'],
  [/motor|vehicle|fuel|excise|congestion/i, 'road'], [/gambl|gaming|betting/i, 'star'], [/grant|commonwealth/i, 'columns'], [/insur/i, 'shield'], [/super/i, 'bank'], [/fund|wealth/i, 'bank'],
  [/dividend|fees|non-tax|other/i, 'archive'], [/digital|tech/i, 'chip'], [/tobacco|alcohol|sugar/i, 'cross'], [/customs|import/i, 'anchor'], [/medicare|health/i, 'hospital'],
];
const SPEND_GLYPH: [RegExp, string][] = [
  [/health|hospital/i, 'hospital'], [/educat|school|skills/i, 'cap'], [/social|famil|communit|welfare/i, 'family'], [/ndis|disab/i, 'hands'], [/defen/i, 'shield'], [/infra|transport|road/i, 'road'],
  [/environ|energy|climate/i, 'leaf'], [/housing|planning/i, 'house'], [/justice|police|home affairs/i, 'police'], [/interest|debt/i, 'debt'], [/region|bush|agric/i, 'wheat'], [/state|grant/i, 'columns'],
  [/fund/i, 'bank'], [/premier|cabinet|other|industry/i, 'tower'],
];
const glyphOf = (name: string, list: [RegExp, string][], fallback: string) => list.find(([re]) => re.test(name))?.[1] ?? fallback;
const fmtK = (k: number) => (Math.abs(k) >= 1000 ? `${(Math.abs(k) / 1000).toFixed(2)}m` : `${Math.round(Math.abs(k)).toLocaleString()},000`);

/** Every line of the books, as the Treasury screen shows them ($bn a year). */
export function treasury(s: GameState) {
  const e = s.national.economy;
  const emp = employment(s);
  const income: TLine[] = [];
  const spend: TLine[] = [];
  const jobsNote = (v: number) =>
    Math.abs(emp.delta) >= 0.5 ? `${emp.delta >= 0 ? '+' : '−'}$${Math.abs(v).toFixed(2)}bn from ${fmtK(emp.delta)} ${emp.delta >= 0 ? 'more' : 'fewer'} people in work since the start` : 'Moves with the number of people in work';
  if (JUR.state) {
    const st = stateFinances(s);
    for (const r of st.revenueLines) {
      if (r.id === 'focusRev' || r.id === 'reservesInt') continue;
      const jobsPart = (r as { jobs?: number }).jobs;
      income.push({ id: r.id, name: r.name, value: r.value, glyph: glyphOf(r.name, TAX_GLYPH, 'coin'), src: r.id === 'fundEarnings' ? 'fund' : jobsPart !== undefined ? 'jobs' : 'tax', note: jobsPart !== undefined ? jobsNote(jobsPart) : r.law ? `Laws in force: ${r.law >= 0 ? '+' : '−'}$${Math.abs(r.law).toFixed(2)}bn` : undefined });
    }
    for (const r of st.spendLines) {
      if (r.id === 'focusSpend') continue;
      spend.push({ id: r.id, name: r.name, value: r.value, glyph: glyphOf(r.name, SPEND_GLYPH, 'columns'), src: r.id === 'interest' ? 'interest' : 'program', note: r.law ? `Laws in force: ${r.law >= 0 ? '+' : '−'}$${Math.abs(r.law).toFixed(2)}bn` : undefined });
    }
  } else {
    const rep = latestReport(s);
    const uRep = rep?.v.unemployment ?? e.unemployment;
    // receipts since the last statistics: income tax follows the number of people in work, week by week
    const live = (1 - e.unemployment / 100) / Math.max(0.5, 1 - uRep / 100);
    const draw = e.swf?.draw ?? 0;
    for (const r of revenueBreakdown(s)) {
      const isInc = r.id === 'income' || r.id === 'medicare';
      // the fund's earnings get a line of their own
      const value = isInc ? r.value * live : r.id === 'nonTax' ? Math.max(0, r.value - draw) : r.value;
      const jobsPart = isInc ? r.value * live - r.value / emp.ratio : 0;
      income.push({ id: r.id, name: r.name, value, glyph: glyphOf(r.name, TAX_GLYPH, 'coin'), src: isInc ? 'jobs' : 'tax', note: isInc ? jobsNote(jobsPart) : undefined });
    }
    for (const r of spendingBreakdown(s)) spend.push({ id: r.id, name: r.name, value: r.value, glyph: glyphOf(r.name, SPEND_GLYPH, 'columns'), src: r.id === 'interest' ? 'interest' : 'program', note: r.mandatory > 0.05 ? `$${r.mandatory.toFixed(1)}bn of it mandatory` : undefined });
  }
  // focuses, decisions and events with money attached
  for (const m of s.nation?.mods ?? []) {
    if (m.until && m.until < s.date) continue;
    const src: TLine['src'] = m.id.startsWith('cont:') ? 'focus' : /focus/i.test(m.id) ? 'focus' : 'decision';
    const until = m.until ? `until ${m.until.slice(0, 7)}` : 'ongoing';
    if (m.revenue) (m.revenue > 0 ? income : spend).push({ id: 'mod-r-' + m.id, name: m.label, value: Math.abs(m.revenue), glyph: m.revenue > 0 ? 'up' : 'down', src, note: m.revenue > 0 ? `Revenue, ${until}` : `Revenue forgone, ${until}` });
    if (m.spending) (m.spending > 0 ? spend : income).push({ id: 'mod-s-' + m.id, name: m.label, value: Math.abs(m.spending), glyph: m.spending > 0 ? 'down' : 'scissors', src, note: m.spending > 0 ? `Spending, ${until}` : `Savings, ${until}` });
  }
  for (const p of s.nation?.projects ?? []) {
    if (p.finished) continue;
    const d = PROJECTS.find((x) => x.id === p.id);
    if (d) spend.push({ id: 'proj-' + p.id, name: `${d.name} (under construction)`, value: (d.cost * bnScale()) / Math.max(0.5, d.days / 365), glyph: 'road', src: 'project', note: 'Built over ' + Math.round(d.days / 30) + ' months' });
  }
  const resInc = reservesIncome(s);
  if (resInc > 0.0005) income.push({ id: 'reservesInt', name: 'Interest on cash reserves', value: resInc, glyph: 'bank', src: 'reserves', note: `$${(e.reserves ?? 0).toFixed(1)}bn in reserves at ${e.cashRate.toFixed(2)}%` });
  if (!JUR.state && (e.swf?.draw ?? 0) > 0.0005 && !income.some((x) => x.id === 'fundEarnings')) income.push({ id: 'fundEarnings', name: 'Wealth fund earnings paid to the Budget', value: e.swf!.draw, glyph: 'bank', src: 'fund', note: `${Math.round(fundShare(s) * 100)}% of the fund's expected return` });
  const revenue = income.reduce((a, x) => a + x.value, 0);
  const spending = spend.reduce((a, x) => a + x.value, 0);
  const gdp = gdpNow(s);
  return {
    income: income.filter((x) => x.value > 0.0005).sort((a, b) => b.value - a.value),
    spend: spend.filter((x) => x.value > 0.0005).sort((a, b) => b.value - a.value),
    revenue,
    spending,
    balance: revenue - spending,
    gdp,
    debtPct: e.debt ?? 34,
    debtBn: ((e.debt ?? 34) / 100) * gdp,
    reserves: e.reserves ?? 0,
    fund: e.swf?.balance ?? 0,
    fundEnergy: e.swf?.energy ?? 0,
    fundDraw: e.swf?.draw ?? 0,
    fundReturn: e.swf?.returnPct ?? 0,
    interestRate: e.cashRate + 1.2,
    credit: creditRating(s),
    emp,
    surplusTo: e.surplusTo,
  };
}

/** The share of the fund's earnings the Budget takes (0..1). */
export function fundShare(s: GameState, lawShare?: number) {
  const e = s.national.economy;
  if (e.fundDraw !== undefined) return clamp(e.fundDraw / 100, 0, 1);
  return clamp((lawShare ?? 0) / 100, 0, 1);
}

/** Weekly: debt falls with a surplus; once it is gone the surplus goes to reserves or the fund, and a
 *  deficit spends reserves before it borrows. Returns the new debt (% of GDP). */
export function settleDebt(s: GameState, nominal: number) {
  const e = s.national.economy;
  const gdp = gdpNow(s);
  let debt = (e.debt ?? 34) - e.budget / 52 - (e.debt ?? 34) * (nominal / 52);
  // a deficit draws on the reserves first
  if (e.budget < 0 && (e.reserves ?? 0) > 0) {
    const need = (-e.budget / 100 / 52) * gdp;
    const take = Math.min(e.reserves!, need);
    e.reserves = Math.max(0, e.reserves! - take);
    debt -= (take / gdp) * 100;
  }
  if (debt < 0) {
    const bn = (-debt / 100) * gdp;
    debt = 0;
    routeSurplus(s, bn);
  }
  return clamp(debt, 0, 150);
}

function routeSurplus(s: GameState, bn: number) {
  const e = s.national.economy;
  if (!e.surplusTo) chooseSurplusPlan(s);
  if (e.surplusTo === 'fund') {
    const f = (e.swf ??= { balance: 0, energy: 0, draw: 0, returnPct: 6, hist: [] });
    f.balance += bn;
    if (e.fundDraw === undefined) e.fundDraw = 50;
  } else e.reserves = (e.reserves ?? 0) + bn;
}

/** The debt is gone: the government decides what a surplus is for. A player in charge is asked. */
export function chooseSurplusPlan(s: GameState) {
  const e = s.national.economy;
  if (e.surplusTo) return;
  const me = player(s);
  const decider = s.government.pmId === me.id || me.portfolio === 'Treasury' || me.portfolio === 'Finance';
  const gov = s.parties[s.government.party];
  // the default while the player decides: the cautious choice
  e.surplusTo = (gov?.econ ?? 0) < -2 ? 'fund' : 'reserves';
  news(s, { outlet: 'The National Ledger', headline: `Debt-free: ${JUR.id === 'federal' ? 'the Commonwealth' : JUR.name} pays off its last dollar of net debt`, tone: 'good' });
  if (decider && !s.flags.surplusAsked) {
    s.flags.surplusAsked = s.date;
    msg(s, {
      from: s.chiefOfStaffId,
      title: 'The debt is paid off',
      body: `The last of the debt is gone and the Budget is in surplus. Treasury needs to know where the surplus goes from here.\n\nCash reserves sit in the bank, earn about the cash rate (${e.cashRate.toFixed(2)}%) and cover any future deficit before a cent is borrowed. A sovereign wealth fund invests for higher returns (about 6% a year) and pays part of its earnings back into the Budget, but the money is tied up.\n\nYou can change this at any time on the Treasury screen.`,
      kind: 'challenge',
      eventId: 'surplusPlan',
      choices: [
        { id: 'reserves', label: 'Build cash reserves', hint: `Earn about ${e.cashRate.toFixed(1)}% · a buffer against deficits` },
        { id: 'fund', label: 'Invest in a sovereign wealth fund', hint: 'Earn about 6% · half the earnings paid into the Budget' },
      ],
      data: {},
    });
  } else if (gov) {
    news(s, { outlet: 'The Daily Bulletin', headline: e.surplusTo === 'fund' ? `${gov.short ?? gov.name} government will bank surpluses in a sovereign wealth fund` : `${gov.short ?? gov.name} government will build cash reserves from surpluses`, tone: 'neutral' });
  }
}

export function resolveSurplusPlan(s: GameState, choice: string) {
  const e = s.national.economy;
  e.surplusTo = choice === 'fund' ? 'fund' : 'reserves';
  if (choice === 'fund' && e.fundDraw === undefined) e.fundDraw = 50;
  return choice === 'fund' ? 'Surpluses now go into the sovereign wealth fund. Half its earnings come back to the Budget each year.' : 'Surpluses now build cash reserves, earning interest for the Budget.';
}

/** The Treasury screen's own settings: where a surplus goes, and how much of the fund's earnings the Budget takes. */
export function setTreasury(s: GameState, x: { surplusTo?: 'reserves' | 'fund'; fundDraw?: number; transfer?: 'toFund' | 'toReserves' }) {
  const e = s.national.economy;
  if (x.surplusTo) e.surplusTo = x.surplusTo;
  if (x.fundDraw !== undefined) e.fundDraw = clamp(Math.round(x.fundDraw), 0, 100);
  if (x.transfer === 'toFund' && (e.reserves ?? 0) > 0) {
    const f = (e.swf ??= { balance: 0, energy: 0, draw: 0, returnPct: 6, hist: [] });
    f.balance += e.reserves!;
    e.reserves = 0;
    if (e.fundDraw === undefined) e.fundDraw = 50;
  }
  if (x.transfer === 'toReserves' && (e.swf?.balance ?? 0) > 0) {
    // selling down the fund: a 2% cost to unwind the investments
    e.reserves = (e.reserves ?? 0) + e.swf!.balance * 0.98;
    e.swf!.balance = 0;
  }
}

/** Once a month: a line in the books for the charts. */
export function booksMonthly(s: GameState, prevDate: string) {
  const e = s.national.economy;
  if (e.emp0 === undefined) e.emp0 = employment(s).employed;
  const list = (e.books ??= []);
  if (list.length && prevDate.slice(0, 7) === s.date.slice(0, 7)) return;
  const t = treasury(s);
  list.push({ date: s.date, rev: round1(t.revenue), spend: round1(t.spending), debt: round1(t.debtPct), reserves: round1(t.reserves), fund: round1(t.fund), gdp: Math.round(t.gdp), unemp: Math.round(e.unemployment * 100) / 100 });
  if (list.length > 240) list.splice(0, list.length - 240);
}
const round1 = (x: number) => Math.round(x * 10) / 10;

export { pack };
