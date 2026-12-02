// The nation's books in depth: what each program costs now, how spending splits between mandatory
// and discretionary, where revenue comes from, the jobs the laws in force create (or cost), and a
// sovereign wealth fund that grows from its contributions and returns.
import { BUDGET_FIXED_PARTS, budgetPrograms, jobsGross, jobsOf, leaves, type JobsGross, spendBase, spendPortfolios, type ProgramLine } from '../data/policies';
import { NON_TAX_REVENUE, TAXES } from '../data/australia';
import { JUR } from './jur';
import { clamp } from './helpers';
import { lawLines, latestReport, policyNow } from './stats';
import { laws, realised } from './economy';
import { lawDeltaSince, portfolioSpend, stateFinances } from './budget';
import { fundShare } from './treasury';
import type { Bill, GameState } from './types';
import type { Rng } from './rng';

const YEAR = 365.25 * 864e5;
const addYears = (d: string, y: number) => new Date(new Date(d).getTime() + y * YEAR).toISOString().slice(0, 10);

// ---------------------------------------------------------------- the wealth fund
/** Expected annual return, and its year-to-year swing, by investment mandate. */
export const FUND_MANDATES = [
  { name: 'Balanced global portfolio', ret: 0.06, vol: 0.08 },
  { name: 'Home first: infrastructure and clean energy', ret: 0.05, vol: 0.05 },
  { name: 'Growth: mostly shares', ret: 0.075, vol: 0.13 },
];
/** Public energy assets pay a dividend to the fund once they generate. */
export const ENERGY_YIELD = 0.055;

export function fundWeekly(s: GameState, rng: Rng) {
  const e = s.national.economy;
  const LL = lawLines(s).lines;
  const inflow = -(LL['spend:swf'] ?? 0);
  const energyIn = -(LL['spend:energy'] ?? 0);
  if (!e.swf && inflow <= 0.001 && energyIn <= 0.001) return;
  const f = (e.swf ??= { balance: 0, energy: 0, draw: 0, returnPct: 6, hist: [] });
  const P = policyNow(s).P;
  const m = FUND_MANDATES[Math.round(P['swf.mandate'] ?? 0)] ?? FUND_MANDATES[0];
  const r = m.ret / 52 + rng.normal(0, m.vol / Math.sqrt(52));
  const earnings = f.balance * r;
  const dividend = (f.energy * ENERGY_YIELD) / 52;
  const share = fundShare(s, P['swf.draw']);
  // the Budget takes its share of the expected earnings (smoothed, not the week's swings)
  const paid = Math.max(0, (f.balance * m.ret) / 52 + dividend) * share;
  f.balance = Math.max(0, f.balance + inflow / 52 + earnings + dividend - paid);
  f.energy = Math.max(0, f.energy + energyIn / 52 - (f.energy * 0.02) / 52);
  f.draw = paid * 52;
  f.returnPct = f.returnPct + (r * 52 * 100 - f.returnPct) * 0.04;
  const last = f.hist[f.hist.length - 1];
  if (!last || last.date.slice(0, 7) !== s.date.slice(0, 7)) f.hist.push({ date: s.date, balance: Math.round(f.balance * 10) / 10, energy: Math.round(f.energy * 10) / 10 });
  if (f.hist.length > 240) f.hist.splice(0, f.hist.length - 240);
}

/** Where the fund is heading: its value each year for the next decade at today's settings. */
export function fundProjection(s: GameState, extra = { inflow: 0, energy: 0, draw: undefined as number | undefined, mandate: undefined as number | undefined }) {
  const e = s.national.economy;
  const LL = lawLines(s).lines;
  const P = policyNow(s).P;
  const inflow = -(LL['spend:swf'] ?? 0) + extra.inflow;
  const energyIn = -(LL['spend:energy'] ?? 0) + extra.energy;
  const m = FUND_MANDATES[Math.round(extra.mandate ?? P['swf.mandate'] ?? 0)] ?? FUND_MANDATES[0];
  const share = extra.draw !== undefined ? clamp(extra.draw / 100, 0, 1) : fundShare(s, P['swf.draw']);
  let bal = e.swf?.balance ?? 0;
  let en = e.swf?.energy ?? 0;
  const out: { year: number; balance: number; energy: number; draw: number }[] = [];
  const y0 = new Date(s.date).getUTCFullYear();
  for (let y = 1; y <= 10; y++) {
    const earn = bal * m.ret + en * ENERGY_YIELD;
    const draw = earn * share;
    bal = bal + inflow + earn - draw;
    en = en * 0.98 + energyIn;
    out.push({ year: y0 + y, balance: bal, energy: en, draw });
  }
  return { rows: out, mandate: m };
}

// ---------------------------------------------------------------- programs
/** Each program's dollars now: its share of the portfolio, plus anything the laws in force changed for it. */
export function programSpendAll(s: GameState): Record<string, number> {
  const progs = budgetPrograms();
  const delta: Record<string, number> = {};
  for (const b of laws(s)) {
    if (!b.provisions) continue;
    const f = realised(b, s.date, 0) * (b.actualFactor ?? 1);
    if (!f) continue;
    for (const leaf of leaves(b.area, b.provisions)) {
      if (leaf.area.id !== 'budgetPrograms') continue;
      for (const p of progs) {
        const v = leaf.prov[p.key];
        if (v) delta[p.key] = (delta[p.key] ?? 0) + (v / 100) * p.base * f;
      }
    }
  }
  const out: Record<string, number> = {};
  for (const dept of spendPortfolios()) {
    const list = progs.filter((p) => p.dept === dept.id);
    const now = portfolioSpend(s, dept.id);
    const dSum = list.reduce((a, p) => a + (delta[p.key] ?? 0), 0);
    const base = spendBase(dept.id) || 1;
    for (const p of list) out[p.key] = Math.max(0, (now - dSum) * (p.base / base) + (delta[p.key] ?? 0));
  }
  return out;
}

export interface SpendSlice {
  id: string;
  name: string;
  value: number;
  mandatory: number;
}
/** Spending by portfolio (with the mandatory part of each), now or with a draft's changes. */
export function spendingBreakdown(s: GameState, draftProv?: Record<string, number>, lines?: Record<string, number>): SpendSlice[] {
  const progNow = programSpendAll(s);
  const progs = budgetPrograms();
  return spendPortfolios().map((dept) => {
    let value = portfolioSpend(s, dept.id);
    if (lines) value -= lines['spend:' + dept.id] ?? 0;
    const list = progs.filter((p) => p.dept === dept.id);
    const deptNow = list.reduce((a, p) => a + (progNow[p.key] ?? 0), 0) || 1;
    let mand = 0;
    for (const p of list) {
      const pct = (draftProv?.['budgetPrograms.' + p.key] ?? 0) + (draftProv?.['budgetSpend.sp.' + p.dept] ?? 0);
      const amt = (progNow[p.key] ?? 0) * (1 + pct / 100);
      if (p.mandatory) mand += amt;
    }
    // the mandatory share of the portfolio as drafted
    const progTotal = list.reduce((a, p) => a + (progNow[p.key] ?? 0) * (1 + ((draftProv?.['budgetPrograms.' + p.key] ?? 0) + (draftProv?.['budgetSpend.sp.' + p.dept] ?? 0)) / 100), 0) || deptNow;
    return { id: dept.id, name: dept.name, value: Math.max(0, value), mandatory: Math.max(0, value) * Math.min(1, mand / progTotal) };
  }).concat(fundSlice(s, lines));
}
/** Contributions to a wealth fund and public energy investment, from the laws in force (and a draft). */
function fundSlice(s: GameState, lines?: Record<string, number>): SpendSlice[] {
  const LL = lawLines(s).lines;
  const v = -((LL['spend:swf'] ?? 0) + (LL['spend:energy'] ?? 0) + (lines?.['spend:swf'] ?? 0) + (lines?.['spend:energy'] ?? 0));
  return v > 0.01 ? [{ id: 'fund', name: 'Wealth fund and public energy', value: v, mandatory: 0 }] : [];
}

/** Where the money comes from: each revenue source, $bn a year. */
export function revenueBreakdown(s: GameState): { id: string; name: string; value: number }[] {
  if (JUR.state) return stateFinances(s).revenueLines.map((r) => ({ id: r.id, name: r.name, value: Math.max(0, r.value) }));
  const rep = latestReport(s);
  const v = rep?.v ?? {};
  const delta = lawDeltaSince(s, rep?.date);
  const rows = TAXES.map((t) => ({ id: t.id, name: t.name, value: Math.max(0, (v['tax.rev.' + t.id] ?? t.base) + (delta['tax:' + t.id] ?? 0)) })).filter((r) => r.value > 0.05);
  rows.push({ id: 'nonTax', name: 'Non-tax revenue (dividends, fees, fund earnings)', value: v['bud.nonTax'] ?? NON_TAX_REVENUE + (s.national.economy.swf?.draw ?? 0) });
  return rows;
}

// ---------------------------------------------------------------- jobs
/** The labour force, in thousands. */
export const labourForce = () => 15200 * (JUR.gdp / 2650);

/** Jobs the laws in force have created or cost so far (thousands), law by law. */
export function lawJobs(s: GameState, date = s.date) {
  let direct = 0;
  let indirect = 0;
  const gross: JobsGross = { pubUp: 0, pubDown: 0, privUp: 0, privDown: 0 };
  const by: { id: string; title: string; direct: number; indirect: number; gross: JobsGross; full: { direct: number; indirect: number } }[] = [];
  for (const b of laws(s)) {
    if (!b.provisions) continue;
    const j = jobsOf(b.area, b.provisions);
    const f = realised(b, date, 0.5);
    const d = j.direct * f;
    const i = j.indirect * f;
    direct += d;
    indirect += i;
    const g0 = jobsGross(b.area, b.provisions);
    const g: JobsGross = { pubUp: g0.pubUp * f, pubDown: g0.pubDown * f, privUp: g0.privUp * f, privDown: g0.privDown * f };
    for (const k of Object.keys(gross) as (keyof JobsGross)[]) gross[k] += g[k];
    if (Math.abs(j.total) >= 0.05 || g0.pubUp - g0.pubDown + g0.privUp - g0.privDown >= 0.05) by.push({ id: b.id, title: b.title, direct: d, indirect: i, gross: g, full: { direct: j.direct, indirect: j.indirect } });
  }
  return { direct, indirect, total: direct + indirect, gross, by: by.sort((a, b) => Math.abs(b.full.direct + b.full.indirect) - Math.abs(a.full.direct + a.full.indirect)) };
}

/** Jobs from laws now and in each of the next four years, and employment at each step. */
export function jobsForecast(s: GameState) {
  const e = s.national.economy;
  const lf = labourForce();
  const now = lawJobs(s);
  const y0 = new Date(s.date).getUTCFullYear();
  return [0, 1, 2, 3, 4].map((y) => {
    const j = y === 0 ? now : lawJobs(s, addYears(s.date, y));
    // the laws' added jobs, on top of today's employment and trend growth of about 1.4% a year
    const employed = lf * (1 - e.unemployment / 100) * Math.pow(1.014, y) + (j.total - now.total);
    return { year: y0 + y, direct: j.direct, indirect: j.indirect, total: j.total, employed };
  });
}

/** True when a Budget part is one of the always-included components (not a specific policy). */
export const isFixedBudgetPart = (id: string) => BUDGET_FIXED_PARTS.includes(id);

export type { ProgramLine, Bill };
