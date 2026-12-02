// The economy: laws in force drive the indicators (with realistic lags), the Reserve
// Bank sets interest rates, the budget and debt follow, and the economy moves the polls.
import { pack } from '../data/statePack';
import { areaOf } from '../data/policies';
import { clamp, msg, news, pressure } from './helpers';
import { newId } from './people';
import { fmtDate } from './setup';
import type { AnnualReport, Bill, GameState } from './types';
import type { Rng } from './rng';
import { JUR } from './jur';
import { stateFinances } from './budget';
import { compileStats, ensureStats } from './stats';
import { fundWeekly, labourForce, lawJobs } from './fiscal';
import { nationAdj } from './decisions';
import { booksMonthly, reservesIncome, settleDebt } from './treasury';

const gdpBn = () => JUR.gdp;
const yearsSince = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / (365.25 * 864e5);

export const laws = (s: GameState) => s.bills.filter((b) => b.stage === 'assent' && b.area && b.effect && b.startDate);

/** How far a law's effect has come through by a date, given its phase-in and a lag. */
export function realised(b: Bill, date: string, lag: number) {
  const t = yearsSince(b.startDate!, date) - lag;
  if (t <= 0) return 0;
  return Math.min(1, t / Math.max(1, b.provisions?.phase ?? 1));
}

export function lawEffects(s: GameState, date = s.date) {
  const out = { growth: 0, unemployment: 0, inflation: 0, wages: 0, budgetBn: 0 };
  const by: Record<string, { growth: number; unemployment: number; inflation: number; wages: number; budgetBn: number }> = {};
  for (const b of laws(s)) {
    const e = b.effect!;
    const slow = realised(b, date, 0.5);
    const fast = realised(b, date, 0.25);
    const fiscal = realised(b, date, 0);
    const x = { growth: e.growth * slow, unemployment: e.unemployment * slow, inflation: e.inflation * fast, wages: e.wages * fast, budgetBn: e.annual * (b.actualFactor ?? 1) * fiscal };
    by[b.id] = x;
    out.growth += x.growth;
    out.unemployment += x.unemployment;
    out.inflation += x.inflation;
    out.wages += x.wages;
    out.budgetBn += x.budgetBn;
  }
  return { ...out, by };
}

/** Weekly economic update: indicators drift toward targets set by laws, rates and conditions. */
export function economyWeekly(s: GameState, rng: Rng, prevDate: string) {
  ensureStats(s, rng);
  const e = s.national.economy;
  if (e.debt === undefined) e.debt = 34;
  const L = lawEffects(s);
  const r = e.cashRate - 3.6;
  const target = {
    unemployment: clamp(4.3 + L.unemployment + r * 0.15, 2.5, 10),
    growth: clamp(2 + L.growth - r * 0.25, -3, 6),
    inflation: clamp(2.6 + L.inflation - r * 0.35 + Math.max(0, 4.3 - e.unemployment) * 0.2, 0, 9),
    wages: clamp(3.2 + L.wages + (4.3 - e.unemployment) * 0.3, 0.5, 7),
  };
  e.unemployment = clamp(e.unemployment + (target.unemployment - e.unemployment) * 0.03 + rng.normal(0, 0.025), 2.5, 10);
  e.growth = clamp(e.growth + (target.growth - e.growth) * 0.04 + rng.normal(0, 0.05), -3, 6);
  e.inflation = clamp(e.inflation + (target.inflation - e.inflation) * 0.035 + rng.normal(0, 0.04), 0, 9);
  e.wages = clamp(e.wages + (target.wages - e.wages) * 0.035 + rng.normal(0, 0.03), 0.5, 7);
  // budget balance (% of GDP) and debt
  const nswBooks = JUR.state ? stateFinances(s) : undefined;
  // a wealth fund grows from its contributions and returns, and can pay some earnings into the Budget
  fundWeekly(s, rng);
  // focuses, decisions, events and projects with money attached, and interest on cash reserves
  const adj = nswBooks ? { revenue: 0, spending: 0 } : nationAdj(s);
  const extra = nswBooks ? 0 : adj.revenue - adj.spending + reservesIncome(s);
  // the state books already count payroll tax moving with jobs; the federal figure does it here
  const budgetTarget = nswBooks ? (nswBooks.balance / nswBooks.gsp) * 100 : JUR.budgetBase + (e.growth - 2) * (JUR.state ? 0.06 : 0.15) - (e.unemployment - 4.3) * (JUR.state ? 0.1 : 0.25) + (L.budgetBn / gdpBn()) * 100 + ((e.swf?.draw ?? 0) / gdpBn()) * 100 + (extra / gdpBn()) * 100;
  // interest: debt above where it started costs the budget, at roughly the cash rate plus a margin
  const baseDebt = JUR.state ? pack().debtPct : 34;
  const interest = Math.max(-1, (e.debt - baseDebt) * ((e.cashRate + 1.2) / 100));
  e.budget = e.budget + (budgetTarget - interest - e.budget) * 0.08;
  const nominal = (e.growth + e.inflation) / 100;
  e.debt = settleDebt(s, nominal);
  booksMonthly(s, prevDate);
  // a year on: is debt falling or rising? Voters notice either way
  e.debtYearAgo = e.debtYearAgo ?? e.debt;
  if (new Date(prevDate).getUTCMonth() !== new Date(s.date).getUTCMonth() && new Date(s.date).getUTCMonth() === 6) {
    const change = e.debt - e.debtYearAgo;
    const govB = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
    if (change < -0.4) {
      pressure(s, govB, Math.min(0.35, -change * 0.12), 'Paying down debt');
      news(s, { outlet: 'The National Ledger', headline: `Debt falls to ${e.debt.toFixed(1)}% of ${JUR.state ? 'GSP' : 'GDP'} as the books improve`, tone: 'good' });
    } else if (change > 1) {
      pressure(s, govB, -Math.min(0.3, change * 0.06), 'Rising debt');
      news(s, { outlet: 'The National Ledger', headline: `Debt climbs to ${e.debt.toFixed(1)}% of ${JUR.state ? 'GSP' : 'GDP'}`, tone: 'bad' });
    }
    e.debtYearAgo = e.debt;
  }
  // the Reserve Bank meets monthly
  if (new Date(prevDate).getUTCMonth() !== new Date(s.date).getUTCMonth()) rbaDecision(s);
  // a strong economy helps the government; a weak one hurts
  const score = (e.growth - 2) * 0.25 - (e.unemployment - 4.3) * 0.45 - Math.max(0, e.inflation - 3) * 0.35 + (e.wages - e.inflation) * 0.1;
  const govBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  const amt = clamp(score * 0.02, -0.06, 0.06);
  pressure(s, govBloc, amt, 'The economy');
  s.pollDrivers = s.pollDrivers ?? { economy: 0, laws: {} };
  s.pollDrivers.economy += amt;
  annualEvents(s, prevDate, rng);
}

function rbaDecision(s: GameState) {
  const e = s.national.economy;
  let move = 0;
  if (e.inflation > 3.2) move = 0.25;
  else if (e.inflation < 2.3 && e.unemployment > 4.6) move = -0.25;
  else if (e.inflation < 2.6 && e.growth < 1.2) move = -0.25;
  if (!move) return;
  e.cashRate = clamp(Math.round((e.cashRate + move) * 100) / 100, 0.1, 8);
  news(s, { outlet: 'The National Ledger', headline: `Reserve Bank ${move > 0 ? 'raises' : 'cuts'} the cash rate to ${e.cashRate.toFixed(2)}%`, tone: move > 0 ? 'bad' : 'good' });
}

// ---------------------------------------------------------------- annual budget and review
const ECON_KEYS: { key: 'growth' | 'unemployment' | 'employed' | 'lawJobs' | 'inflation' | 'wages' | 'cashRate' | 'budget' | 'debt'; label: string; unit: string }[] = [
  { key: 'growth', label: 'GDP growth', unit: '%' },
  { key: 'unemployment', label: 'Unemployment', unit: '%' },
  { key: 'employed', label: 'People employed', unit: 'm' },
  { key: 'lawJobs', label: 'Jobs from laws in force', unit: 'k' },
  { key: 'inflation', label: 'Inflation', unit: '%' },
  { key: 'wages', label: 'Wages growth', unit: '%' },
  { key: 'cashRate', label: 'Cash rate', unit: '%' },
  { key: 'budget', label: 'Budget balance', unit: '% of GDP' },
  { key: 'debt', label: 'Gross debt', unit: '% of GDP' },
];

function econValues(s: GameState) {
  const e = s.national.economy;
  const lj = lawJobs(s);
  return { growth: e.growth, unemployment: e.unemployment, employed: (labourForce() * (1 - e.unemployment / 100)) / 1000, lawJobs: lj.total, inflation: e.inflation, wages: e.wages, cashRate: e.cashRate, budget: e.budget, debt: e.debt ?? 34 } as Record<string, number>;
}

export function budgetFigures(s: GameState) {
  const e = s.national.economy;
  const year = new Date(s.date).getUTCFullYear();
  const st = JUR.state ? stateFinances(s) : undefined;
  const revenue = st ? Math.round(st.revenue) : Math.round(720 * Math.pow(1.045, year - 2025) * (1 + (e.growth - 2) * 0.01));
  const balance = st ? Math.round(st.balance * 10) / 10 : Math.round((e.budget / 100) * gdpBn() * Math.pow(1.05, year - 2025));
  const L = lawEffects(s);
  const measures = laws(s)
    .map((b) => ({ title: b.title, amount: Math.round((L.by[b.id]?.budgetBn ?? 0) * 10) / 10 }))
    .filter((m) => m.amount !== 0)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  return { revenue, spending: revenue - balance, balance, balancePct: Math.round(e.budget * 10) / 10, debtPct: Math.round((e.debt ?? 34) * 10) / 10, measures };
}

function annualEvents(s: GameState, prevDate: string, rng: Rng) {
  const a = new Date(prevDate + 'T00:00:00Z');
  const b = new Date(s.date + 'T00:00:00Z');
  if (!s.yearSnap) s.yearSnap = { date: s.date, economy: econValues(s) };
  // the federal Budget is delivered in May (see budget.ts), which files the budget report
  // the year in review, at the turn of the year
  if (a.getUTCFullYear() !== b.getUTCFullYear()) {
    yearInReview(s, a.getUTCFullYear());
    compileStats(s, rng);
  }
}

export function budgetReport(s: GameState) {
  const fig = budgetFigures(s);
  const y = new Date(s.date).getUTCFullYear();
  const treasurer = s.people[s.government.ministry.find((m) => m.role === 'Treasury')?.personId ?? ''];
  s.annualReport = {
    id: newId(s, 'ar'),
    kind: 'budget',
    title: `${JUR.id === 'federal' ? 'Federal' : JUR.id === 'nz' ? 'New Zealand' : JUR.name} Budget ${y}–${String((y + 1) % 100).padStart(2, '0')}`,
    economy: ECON_KEYS.map((k) => ({ key: k.key, label: k.label, unit: k.unit, start: s.yearSnap?.economy[k.key] ?? econValues(s)[k.key], end: econValues(s)[k.key], reasons: [] })),
    laws: [],
    budget: fig,
    reaction: s.budgetReaction && s.budgetReaction.date === s.date ? s.budgetReaction : undefined,
    jobs: jobsSummary(s),
  };
  const good = fig.balancePct > -1.5;
  news(s, { outlet: 'The National Ledger', headline: `Budget ${y}: ${fig.balance >= 0 ? `$${fig.balance}bn surplus` : `$${-fig.balance}bn deficit`} as debt hits ${fig.debtPct}% of GDP`, tone: good ? 'good' : 'bad', about: treasurer ? [treasurer.id] : [] });
  if (treasurer?.isPlayer) {
    s.player.stats.recognition += 10;
    msg(s, { from: s.chiefOfStaffId, title: 'Budget night', body: good ? 'Your budget was well received.' : 'Your budget got a rough reception.', kind: 'info' });
  }
}

function jobsSummary(s: GameState) {
  const j = lawJobs(s);
  return { direct: j.direct, indirect: j.indirect, gross: j.gross, byLaw: j.by.slice(0, 12).map((x) => ({ title: x.title, direct: x.direct, indirect: x.indirect, gross: x.gross })) };
}

function yearInReview(s: GameState, year: number) {
  const start = s.yearSnap?.economy ?? econValues(s);
  const end = econValues(s);
  const L0 = lawEffects(s, s.yearSnap?.date ?? s.date);
  const L1 = lawEffects(s);
  const cashMove = end.cashRate - start.cashRate;
  const reasons = (key: string) => {
    const out: { label: string; value: number }[] = [];
    if (['growth', 'unemployment', 'inflation', 'wages'].includes(key)) {
      for (const b of laws(s)) {
        const d = ((L1.by[b.id] as Record<string, number> | undefined)?.[key] ?? 0) - ((L0.by[b.id] as Record<string, number> | undefined)?.[key] ?? 0);
        if (Math.abs(d) >= 0.02) out.push({ label: b.title, value: d });
      }
      const rateFx = key === 'inflation' ? -cashMove * 0.35 : key === 'growth' ? -cashMove * 0.25 : key === 'unemployment' ? cashMove * 0.15 : 0;
      if (Math.abs(rateFx) >= 0.02) out.push({ label: `Interest rates (${cashMove > 0 ? 'up' : 'down'} ${Math.abs(cashMove).toFixed(2)} pts)`, value: rateFx });
      const explained = out.reduce((a, r) => a + r.value, 0);
      const rest = end[key] - start[key] - explained;
      if (Math.abs(rest) >= 0.02) out.push({ label: 'Global conditions and the business cycle', value: rest });
    } else if (key === 'budget' || key === 'debt') {
      const lawPct = ((L1.budgetBn - L0.budgetBn) / gdpBn()) * 100;
      if (Math.abs(lawPct) >= 0.02) out.push({ label: 'New laws coming into effect', value: key === 'debt' ? -lawPct : lawPct });
      const rest = end[key] - start[key] - (key === 'debt' ? -lawPct : lawPct);
      if (Math.abs(rest) >= 0.02) out.push({ label: key === 'debt' ? 'Deficits and growth' : 'The economy (tax receipts and welfare)', value: rest });
    } else if (key === 'employed' || key === 'lawJobs') {
      // jobs each law added (or cost) this year, in millions or thousands
      const J1 = lawJobs(s);
      const J0 = lawJobs(s, s.yearSnap?.date ?? s.date);
      const scale = key === 'employed' ? 1 / 1000 : 1;
      let lawSum = 0;
      for (const x of J1.by) {
        const was = J0.by.find((y) => y.id === x.id);
        const d = (x.direct + x.indirect - ((was?.direct ?? 0) + (was?.indirect ?? 0))) * scale;
        lawSum += d;
        if (Math.abs(d) >= (key === 'employed' ? 0.0005 : 0.5)) out.push({ label: x.title, value: d });
      }
      if (key === 'employed') {
        const rest = end[key] - (start[key] ?? end[key]) - lawSum;
        if (Math.abs(rest) >= 0.001) out.push({ label: 'Population growth and the business cycle', value: rest });
      }
    } else if (key === 'cashRate' && Math.abs(cashMove) > 0) out.push({ label: 'Reserve Bank decisions', value: cashMove });
    return out.sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 4);
  };
  const lawRows = laws(s).map((b) => {
    const proj = b.effect!.annual;
    const actual = Math.round(proj * (b.actualFactor ?? 1) * 10) / 10;
    const fx = L1.by[b.id];
    const lj = lawJobs(s).by.find((x) => x.id === b.id);
    const effects = [
      { label: 'Direct jobs (k)', value: lj?.direct ?? 0 },
      { label: 'Indirect jobs (k)', value: lj?.indirect ?? 0 },
      { label: 'Growth', value: fx?.growth ?? 0 },
      { label: 'Unemployment', value: fx?.unemployment ?? 0 },
      { label: 'Inflation', value: fx?.inflation ?? 0 },
      { label: 'Wages', value: fx?.wages ?? 0 },
    ].filter((x) => Math.abs(x.value) >= (x.label.includes('jobs') ? 0.05 : 0.01));
    const started = b.startDate! <= s.date;
    const over = proj < 0 && actual < proj * 1.1;
    const verdict = !started ? `Starts ${fmtDate(b.startDate!, { month: 'short', year: 'numeric' })}` : over ? 'Over budget' : (b.actualFactor ?? 1) < 0.9 && proj > 0 ? 'Raising less than forecast' : 'On track';
    return { id: b.id, title: b.title, goal: b.effect!.goal, projected: Math.round(proj * 10) / 10, actual, effects, verdict };
  });
  s.annualReport = {
    id: newId(s, 'ar'),
    kind: 'review',
    title: `${year}: The Year in Review`,
    economy: ECON_KEYS.map((k) => ({ key: k.key, label: k.label, unit: k.unit, start: start[k.key] ?? end[k.key], end: end[k.key], reasons: reasons(k.key) })),
    laws: lawRows,
    budget: budgetFigures(s),
    jobs: jobsSummary(s),
  };
  s.yearSnap = { date: s.date, economy: end };
}

export { areaOf };
