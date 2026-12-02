// The Statistics report: every indicator the economic and legislative system tracks,
// compiled from the simulation at game start and at each yearly economic update.
// Values come from the economy, the settings that laws in force have set, and the stocks
// carried from the previous report. Each metric records the drivers pushing it up or down.
import { nationAdj } from './decisions';
import { lawJobs } from './fiscal';
import { stateFinances } from './budget';
import { JUR } from './jur';
import { areaOf, fxItems, leaves, neutralProvisions } from '../data/policies';
import {
  ADULTS_M, TAXABLE, BIZ_FACTORS, CONCESSIONS, CPI_CATS, DEMOCRACY, DEPARTMENTS, HIST, HIST_YEARS, INCOME_GROUPS, NON_TAX_REVENUE, PAYMENTS, POLICY0, PORTFOLIOS,
  SETTING, SETTING_MAP, STARTING_LAWS, TAXES, AREA_PORTFOLIO, type StartingLaw,
} from '../data/australia';
import { lawEffects, laws, realised } from './economy';
import { clamp, pressure } from './helpers';
import type { Bill, GameState } from './types';
import type { PollBloc } from '../data/parties';
import { Rng } from './rng';

export interface Driver {
  label: string;
  value: number;
  /** the bill (game law id) or starting law (sl:id) behind it */
  law?: string;
  sub?: string;
  detail?: { label: string; value: number }[];
}
export interface StatSnapshot {
  year: number;
  date: string;
  pre?: boolean;
  v: Record<string, number>;
  d?: Record<string, Driver[]>;
}
export interface StatsState {
  start: { date: string; econ: Record<string, number>; k: number };
  history: StatSnapshot[];
  ext: { commodity: number; aud: number; superReturn: number; effRate: number; deptLuck: Record<string, number> };
}

const YEAR = 365.25 * 864e5;
const yearsBetween = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / YEAR;
const yearOf = (d: string) => new Date(d).getUTCFullYear();
const addYears = (d: string, y: number) => new Date(new Date(d).getTime() + y * YEAR).toISOString().slice(0, 10);
const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;

export const BLOCS: { id: PollBloc; name: string; econ: number; social: number }[] = [
  { id: 'ALP', name: 'Labor', econ: -0.35, social: -0.3 },
  { id: 'COAL', name: 'Coalition', econ: 0.45, social: 0.35 },
  { id: 'GRN', name: 'Greens', econ: -0.7, social: -0.75 },
  { id: 'ONP', name: 'One Nation', econ: 0.2, social: 0.8 },
  { id: 'OTH', name: 'Independents and others', econ: 0, social: 0 },
];

// ---------------------------------------------------------------- settings from laws
export interface PolicyNow {
  P: Record<string, number>;
  /** how each law in force has moved each setting */
  by: Record<string, { law: string; title: string; delta: number }[]>;
}

function provKeys(m: (typeof SETTING_MAP)[string][string], prov: Record<string, number>) {
  if (m.keys) return m.keys;
  if (typeof m.key === 'function') return [m.key(prov)];
  return m.key ? [m.key] : [];
}

/** Settings fraction in force: step changes each year over the phase-in, from the start date. */
function settingFrac(b: Bill, date: string) {
  const t = yearsBetween(b.startDate!, date);
  if (t < 0) return 0;
  return Math.min(1, (Math.floor(t) + 1) / Math.max(1, b.provisions?.phase ?? 1));
}

export function policyNow(s: GameState, date = s.date): PolicyNow {
  const P = { ...POLICY0 };
  const by: PolicyNow['by'] = {};
  const inForce = laws(s).sort((a, b) => (a.assentDate ?? '').localeCompare(b.assentDate ?? ''));
  const apply = (b: Bill, key: string, mode: 'add' | 'pct' | 'set', v: number) => {
    if (!(key in P) && mode !== 'set') P[key] = 0;
    const before = P[key] ?? 0;
    if (mode === 'add') P[key] = before + v;
    else if (mode === 'pct') P[key] = before * (1 + v / 100);
    else P[key] = v;
    const delta = P[key] - before;
    if (Math.abs(delta) > 1e-9) (by[key] ??= []).push({ law: b.id, title: b.title, delta });
  };
  for (const b of inForce) {
    if (!b.provisions) continue;
    const f = settingFrac(b, date);
    if (f <= 0) continue;
    for (const leaf of leaves(b.area, b.provisions)) {
      const items = fxItems(leaf.area, leaf.prov);
      if (items) {
        for (const it of items)
          for (const [key, sv] of Object.entries(it.fx.set ?? {})) {
            if (typeof sv === 'number') apply(b, key, 'set', sv);
            else apply(b, key, sv[0], sv[1] * it.mult * f);
          }
        continue;
      }
      const map = SETTING_MAP[leaf.area.id];
      if (!map) continue;
      for (const [pid, m] of Object.entries(map)) {
        const v = leaf.prov[pid];
        if (v === undefined) continue;
        for (const key of provKeys(m, leaf.prov)) {
          if (m.mode === 'add') apply(b, key, 'add', v * f);
          else if (m.mode === 'pct') apply(b, key, 'pct', v * f);
          else apply(b, key, 'set', v);
        }
      }
    }
  }
  return { P, by };
}

const CAT_LINE: Record<string, string> = {
  Tax: 'tax:income', 'Social Services': 'spend:social', Health: 'spend:health', Education: 'spend:education', Housing: 'spend:housing', 'Employment and Workplace': 'spend:social',
  'Economy and Industry': 'spend:other', 'Environment and Energy': 'spend:environment', Infrastructure: 'spend:infrastructure', 'Agriculture and Regions': 'spend:other',
  'Communications and Arts': 'spend:other', 'Justice and Policing': 'spend:justice', Immigration: 'spend:other', Defence: 'spend:defence', 'Indigenous Affairs': 'spend:other', 'Democracy and Integrity': 'spend:other',
};

/** Money a bill's provisions move on each budget line at full effect ($bn a year, + = revenue / − = cost). */
export function billLines(areaId: string | undefined, provisions: Record<string, number>, total?: number, ratio = 1) {
    let assigned = 0;
    const out: Record<string, number> = {};
    for (const leaf of leaves(areaId, provisions)) {
      const area = leaf.area;
      const items = fxItems(area, leaf.prov);
      if (items) {
        for (const it of items) {
          const line = it.ln ?? CAT_LINE[area.category ?? ''] ?? 'spend:other';
          const c = (it.fx.a ?? 0) * it.mult * ratio;
          out[line] = (out[line] ?? 0) + c;
          assigned += c;
        }
        continue;
      }
      const map = SETTING_MAP[area.id];
      const neutral = neutralProvisions(area);
      const a0 = area.model(neutral).annual;
      for (const p of area.provisions) {
        const line = map?.[p.id]?.fiscal ?? area.line ?? (area.id === 'defence' ? 'spend:defence' : CAT_LINE[area.category ?? ''] ?? 'spend:other');
        const c = (area.model({ ...neutral, [p.id]: leaf.prov[p.id] ?? neutral[p.id] }).annual - a0) * ratio;
        out[line] = (out[line] ?? 0) + c;
        assigned += c;
      }
    }
    // anything the per-provision split misses (interactions) lands on the first line
    if (total !== undefined) {
      const first = Object.keys(out)[0] ?? 'spend:other';
      out[first] = (out[first] ?? 0) + (total * ratio - assigned);
    }
    return out;
}

/** Money each law moves on each budget line ($bn a year, + = revenue / − = cost). */
export function lawLines(s: GameState, date = s.date) {
  const lines: Record<string, number> = {};
  const byLaw: Record<string, Record<string, number>> = {};
  for (const b of laws(s)) {
    if (!b.provisions || !b.effect) continue;
    const ratio = realised(b, date, 0) * (b.actualFactor ?? 1);
    if (!ratio) continue;
    const out = billLines(b.area, b.provisions, b.effect.annual, ratio);
    byLaw[b.id] = out;
    for (const [k, v] of Object.entries(out)) lines[k] = (lines[k] ?? 0) + v;
  }
  return { lines, byLaw };
}

/** What laws in force do to the statistics directly (services, crime, emissions…). */
export function lawSocial(s: GameState, date = s.date) {
  const out: Record<string, { law: string; title: string; value: number }[]> = {};
  for (const b of laws(s)) {
    if (!b.provisions) continue;
    const f = realised(b, date, 0.25);
    if (!f) continue;
    for (const leaf of leaves(b.area, b.provisions)) {
      for (const it of fxItems(leaf.area, leaf.prov) ?? [])
        for (const [key, x] of Object.entries(it.fx.x ?? {})) {
          const value = x * it.mult * f;
          if (Math.abs(value) < 1e-6) continue;
          const list = (out[key] ??= []);
          const same = list.find((l) => l.law === b.id);
          if (same) same.value += value;
          else list.push({ law: b.id, title: b.title, value });
        }
    }
  }
  return out;
}

// ---------------------------------------------------------------- the tax schedule
function incomeTax(P: Record<string, number>, y: number) {
  const free = P['it.free'];
  const t2 = 45000;
  const t3 = P['it.t3'];
  const t4 = P['it.t4'];
  let tax = 0;
  if (y > free) tax += (Math.min(y, t2) - free) * (P['it.r1'] / 100);
  if (y > t2) tax += (Math.min(y, t3) - t2) * (P['it.r2'] / 100);
  if (y > t3) tax += (Math.min(y, t4) - t3) * (P['it.r3'] / 100);
  if (y > t4) tax += (y - t4) * (P['it.r4'] / 100);
  const scale = P['it.lito'] / 700;
  let lito = 0;
  if (y <= 37500) lito = 700;
  else if (y <= 45000) lito = 700 - (y - 37500) * 0.05;
  else if (y <= 66667) lito = Math.max(0, 325 - (y - 45000) * 0.015);
  return Math.max(0, tax - lito * scale);
}
function bracketRevenue(P: Record<string, number>, y: number) {
  const free = P['it.free'];
  const edges = [free, 45000, P['it.t3'], P['it.t4'], Infinity];
  const rates = [P['it.r1'], P['it.r2'], P['it.r3'], P['it.r4']];
  return rates.map((r, i) => Math.max(0, Math.min(y, edges[i + 1]) - edges[i]) * (r / 100));
}

// ---------------------------------------------------------------- compile
export function ensureStats(s: GameState, rng: Rng) {
  if (s.stats) return;
  compileStats(s, rng);
}

/** Week of the year (1–53) for the report stamp. */
export function weekOfYear(date: string) {
  const d = new Date(date + 'T00:00:00Z');
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.floor((d.getTime() - start) / (7 * 864e5)) + 1;
}

export function compileStats(s: GameState, rng: Rng) {
  const first = !s.stats;
  const e = s.national.economy;
  const econNow = { growth: e.growth, unemployment: e.unemployment, inflation: e.inflation, wages: e.wages, cashRate: e.cashRate, budget: e.budget, debt: e.debt ?? 34 };
  if (!s.stats) {
    const k = Math.max(0, yearsBetween('2025-07-01', s.date));
    s.stats = { start: { date: s.date, econ: { ...econNow }, k }, history: [], ext: { commodity: 100, aud: 65, superReturn: 7.5, effRate: 2.9, deptLuck: {} } };
    for (const d of DEPARTMENTS) s.stats.ext.deptLuck[d.id] = rng.normal(0, 2.5);
  }
  const st = s.stats;
  const k = st.start.k;
  const e0 = st.start.econ;
  const prevSnap = [...st.history].reverse().find((h) => !h.pre);
  const prev = prevSnap?.v;
  const dt = prevSnap ? Math.max(0, yearsBetween(prevSnap.date, s.date)) : 0;
  const yrs = yearsBetween(st.start.date, s.date);
  const lv = (x: number, g: number) => x * Math.pow(1 + g, k);
  const { P, by } = policyNow(s);
  const P0 = POLICY0;
  const Pprev = prev ? Object.fromEntries(Object.keys(P).map((key) => [key, prev['set.' + key] ?? P0[key]])) : P0;
  const L = lawEffects(s);
  const LL = lawLines(s);
  const SOC = lawSocial(s);
  const LLyear = lawLines(s, addYears(s.date, -1));
  const titleOf = (id: string) => s.bills.find((b) => b.id === id)?.title ?? id;
  const v: Record<string, number> = {};
  const D: Record<string, Driver[]> = {};
  const drive = (key: string, label: string, value: number, extra: Partial<Driver> = {}) => {
    if (!Number.isFinite(value) || Math.abs(value) < 1e-4) return;
    (D[key] ??= []).push({ label, value, ...extra });
  };
  /** law drivers for settings-based terms: the effect of removing each law's change */
  const lawDrivers = (key: string, keys: string[], fn: (P: Record<string, number>) => number, label?: (setting: string, delta: number) => string) => {
    const base = fn(P);
    for (const sk of keys)
      for (const c of by[sk] ?? []) {
        const Q = { ...P, [sk]: P[sk] - c.delta };
        const val = base - fn(Q);
        drive(key, label ? label(sk, c.delta) : `${SETTING[sk]?.label ?? sk} ${c.delta > 0 ? 'increase' : 'cut'}`, val, { law: c.law, sub: c.title });
      }
  };
  /** drivers for an economic indicator: its underlying level, the laws in force, interest rates and the business cycle */
  const econDrivers = (key: string, ind: 'growth' | 'unemployment' | 'wages' | 'cashRate', base: number, baseLabel: string, rateK: number, extra: [string, number][] = []) => {
    const value = (econNow as Record<string, number>)[ind];
    let used = base;
    drive(key, baseLabel, base);
    if (ind !== 'cashRate')
      for (const [id, fx] of Object.entries(L.by)) {
        const x = (fx as Record<string, number>)[ind];
        if (Math.abs(x) > 1e-4) {
          drive(key, titleOf(id), x, { law: id, sub: areaOf(s.bills.find((b) => b.id === id)?.area)?.name });
          used += x;
        }
      }
    if (rateK) {
      const rateFx = (e.cashRate - 3.6) * rateK;
      drive(key, `RBA cash rate (${e.cashRate.toFixed(2)}%)`, rateFx);
      used += rateFx;
    }
    for (const [label, x] of extra) {
      drive(key, label, x);
      used += x;
    }
    drive(key, ind === 'cashRate' ? 'Reserve Bank response to inflation and jobs' : 'The business cycle and global conditions', value - used);
  };

  // ---------------------------------------------------------------- external conditions
  if (!first && dt > 0) {
    const x = st.ext;
    x.commodity = clamp(x.commodity + (100 - x.commodity) * 0.3 * dt + rng.normal(0, 12) * Math.sqrt(dt), 55, 170);
    x.aud = clamp(65 + (x.commodity - 100) * 0.08 + (e.cashRate - 3.6) * 2 + rng.normal(0, 2), 50, 85);
    x.superReturn = clamp(7 + (e.growth - 2) * 1.5 + rng.normal(0, 4), -12, 22);
    x.effRate = x.effRate + ((prev?.bond10 ?? 4.4) - x.effRate) * 0.12 * dt;
  }
  const X = st.ext;
  v['ext.commodity'] = r1(X.commodity);
  v['ext.ironOre'] = Math.round(100 * (X.commodity / 100));
  v['ext.coal'] = Math.round(130 * Math.pow(X.commodity / 100, 1.1));
  v['ext.lng'] = r1(11 * Math.pow(X.commodity / 100, 0.9));
  v['ext.aud'] = r1(X.aud);

  // ---------------------------------------------------------------- settings snapshot
  for (const [key, val] of Object.entries(P)) v['set.' + key] = r2(val);

  // ---------------------------------------------------------------- population
  const natural = 0.42;
  const nom = Math.round(P['mig.perm'] * 0.55 + P['mig.stud'] * 0.55 + P['mig.hum'] * 0.9 + 60 + (4.3 - e.unemployment) * 10);
  v['mig.nom'] = nom;
  const pop = prev ? prev.pop * (1 + (natural / 100) * dt) + (nom / 1000) * dt : lv(27.6, 0.015);
  v.pop = r2(pop);
  v['pop.growth'] = r2(natural + (nom / 1000 / pop) * 100);
  v['pop.natural'] = Math.round(pop * natural * 10);
  drive('pop.growth', 'Natural increase (births minus deaths)', natural);
  drive('pop.growth', 'Net overseas migration', (nom / 1000 / pop) * 100);
  lawDrivers('mig.nom', ['mig.perm', 'mig.stud', 'mig.hum'], (Q) => Q['mig.perm'] * 0.55 + Q['mig.stud'] * 0.55 + Q['mig.hum'] * 0.9);
  drive('mig.nom', 'Permanent migration program', P['mig.perm'] * 0.55);
  drive('mig.nom', 'International students', P['mig.stud'] * 0.55);
  drive('mig.nom', 'Temporary workers and working holiday makers', 60);
  drive('mig.nom', 'Humanitarian program', P['mig.hum'] * 0.9);
  drive('mig.nom', 'Labour market (people come when jobs are plentiful)', (4.3 - e.unemployment) * 10);
  const tYrs = k + Math.max(0, yrs);
  v['pop.youth'] = r1(30.5 - 0.15 * tYrs + (nom - 300) / 1000);
  v['pop.seniors'] = r1(17.6 + 0.25 * tYrs - (nom - 300) / 1000);
  v['pop.working'] = r1(100 - v['pop.youth'] - v['pop.seniors']);
  const STATES: [string, number, number][] = [['NSW', 0.31, -0.0006], ['VIC', 0.258, 0.0001], ['QLD', 0.208, 0.0005], ['WA', 0.111, 0.0003], ['SA', 0.069, -0.0002], ['TAS', 0.021, -0.0001], ['ACT', 0.017, 0], ['NT', 0.009, 0]];
  const stShares = STATES.map(([, sh, d]) => sh + d * tYrs);
  const stSum = stShares.reduce((a, b) => a + b, 0);
  STATES.forEach(([id], i) => (v['pop.state.' + id] = r2((pop * stShares[i]) / stSum)));

  // ---------------------------------------------------------------- prices, wages, output
  const cpiIdx = prev ? prev['cpi.idx'] * (1 + (e.inflation / 100) * dt) : lv(100, 0.027);
  const wageIdx = prev ? prev['wage.idx'] * (1 + (e.wages / 100) * dt) : lv(100, 0.032);
  const gdp = prev ? prev.gdp * (1 + ((e.growth + e.inflation) / 100) * dt) : lv(2650, 0.05);
  v['cpi.idx'] = r2(cpiIdx);
  v['wage.idx'] = r2(wageIdx);
  v.gdp = Math.round(gdp);
  v.growth = r2(e.growth);
  v.inflation = r2(e.inflation);
  v.unemployment = r2(e.unemployment);
  v.wages = r2(e.wages);
  v.cashRate = r2(e.cashRate);
  v['gdp.pc'] = Math.round((gdp * 1e9) / (pop * 1e6));
  v['gdp.pcGrowth'] = r2(e.growth - (v['pop.growth'] - 0));
  econDrivers('growth', 'growth', 2, 'Trend growth (population and productivity)', -0.25);
  drive('gdp.pc', 'Population growth spreads output across more people', -((v['pop.growth'] / 100) * v['gdp.pc']));
  drive('gdp.pc', 'Real GDP growth', (e.growth / 100) * v['gdp.pc']);

  // ---------------------------------------------------------------- interest rates and debt
  const gross = e.debt ?? 34;
  const balPct = e.budget;
  v['bond10'] = r2(e.cashRate + 0.45 + (gross - 34) * 0.03 + Math.max(0, -balPct) * 0.1 + (prev ? rng.normal(0, 0.08) : 0));
  drive('bond10', 'RBA cash rate', e.cashRate);
  drive('bond10', 'Term premium (lending for 10 years)', 0.45);
  drive('bond10', 'Size of government debt', (gross - 34) * 0.03);
  drive('bond10', 'Budget deficit', Math.max(0, -balPct) * 0.1);
  v['debt.gross'] = r1(gross);
  v['debt.net'] = r1(gross - 13.2);
  v['debt.grossBn'] = Math.round((gross / 100) * gdp);
  v['debt.netBn'] = Math.round(((gross - 13.2) / 100) * gdp);
  v['debt.pp'] = Math.round(((gross / 100) * gdp * 1e9) / (pop * 1e6));
  const interest = (gross / 100) * gdp * (X.effRate / 100);
  v['debt.interest'] = r1(interest);
  v['debt.effRate'] = r2(X.effRate);
  v.mortgage = r2(e.cashRate + 2.25);
  const lawBal = (L.budgetBn / gdp) * 100;
  if (Math.abs(lawBal) > 0.001) for (const b of laws(s)) {
    const x = L.by[b.id]?.budgetBn ?? 0;
    if (Math.abs(x) > 0.05) drive('debt.gross', `${b.title}`, -(x / gdp) * 100 * Math.max(1, yrs), { law: b.id, sub: x < 0 ? 'Adds to deficits' : 'Reduces deficits' });
  }
  drive('debt.gross', 'Deficits and surpluses before new laws', gross - e0.debt - [...(D['debt.gross'] ?? [])].reduce((a, d) => a + d.value, 0));
  econDrivers('cashRate', 'cashRate', 3.6, 'Neutral cash rate', 0);

  // ---------------------------------------------------------------- the labour market
  const pop15 = pop * 0.82;
  const partic = clamp(
    67.0 - (e.unemployment - 4.2) * 0.35 + (P['cc.subsidy'] - 90) * 0.03 + (P['w.penAge'] - 67) * 0.25 + (P.ppl - 24) * 0.01 - (v['pop.seniors'] - 17.6) * 0.2,
    58, 72,
  );
  v['jobs.partic'] = r1(partic);
  const lf = (pop15 * partic) / 100;
  const employed = lf * (1 - e.unemployment / 100);
  v['jobs.employed'] = r2(employed);
  v['jobs.added'] = Math.round(prev && dt > 0.2 ? ((employed - prev['jobs.employed']) * 1000) / dt : employed * ((v['pop.growth'] + e.growth * 0.3) / 100) * 1000);
  // jobs the laws in force pay for directly, and support indirectly (thousands), and what each law added this year
  {
    const J = lawJobs(s);
    const J0 = lawJobs(s, addYears(s.date, -1));
    v['jobs.lawDirect'] = r1(J.direct);
    v['jobs.lawIndirect'] = r1(J.indirect);
    for (const x of J.by) {
      const was = J0.by.find((y) => y.id === x.id);
      const d = x.direct + x.indirect - ((was?.direct ?? 0) + (was?.indirect ?? 0));
      if (Math.abs(d) >= 0.5) drive('jobs.added', x.title, d, { law: x.id });
      if (Math.abs(x.direct) >= 0.5) drive('jobs.lawDirect', x.title, x.direct, { law: x.id });
      if (Math.abs(x.indirect) >= 0.5) drive('jobs.lawIndirect', x.title, x.indirect, { law: x.id });
    }
  }
  v['jobs.under'] = r1(6.0 + (e.unemployment - 4.2) * 0.8 - (P['iw.gig'] - 1) * 0.1);
  v['lf.unemployed'] = Math.round(lf * e.unemployment * 10);
  v['lf.under'] = Math.round(lf * v['jobs.under'] * 10);
  v['lf.nilf'] = r2(pop15 - lf);
  v['jobs.skilled'] = r1(clamp(68 + (P['ed.tafe'] - 100) * 0.01 + (P['mig.perm'] - 185) * 0.01 + P['ed.schools'] * 0.2 + 0.3 * Math.max(0, yrs), 50, 85));
  const minwageNom = P['iw.minwage'] * (wageIdx / lv(100, 0.032));
  v['jobs.minwage'] = r2(minwageNom);
  v['jobs.minwageWk'] = Math.round(minwageNom * 38);
  const seasonal = 0.3;
  const frictional = 1.5 + (v['pop.growth'] - 1.6) * 0.2;
  let structural = 1.6 - (v['jobs.skilled'] - 68) * 0.05 + (P['iw.minwage'] / 24.95 - 1) * 2;
  let cyclical = e.unemployment - seasonal - frictional - structural;
  if (cyclical < 0) {
    structural = Math.max(0.2, structural + cyclical);
    cyclical = Math.max(0, e.unemployment - seasonal - frictional - structural);
  }
  v['ue.seasonal'] = r2(seasonal);
  v['ue.frictional'] = r2(frictional);
  v['ue.structural'] = r2(structural);
  v['ue.cyclical'] = r2(cyclical);
  econDrivers('unemployment', 'unemployment', 4.3, 'Natural rate of unemployment', 0.15);
  lawDrivers('jobs.partic', ['cc.subsidy', 'w.penAge'], (Q) => (Q['cc.subsidy'] - 90) * 0.03 + (Q['w.penAge'] - 67) * 0.25);
  drive('jobs.partic', 'Population ageing', -(v['pop.seniors'] - 17.6) * 0.2);
  drive('jobs.partic', 'Discouraged workers when jobs are scarce', -(e.unemployment - 4.2) * 0.35);
  lawDrivers('jobs.skilled', ['ed.tafe', 'mig.perm', 'ed.schools'], (Q) => (Q['ed.tafe'] - 100) * 0.01 + (Q['mig.perm'] - 185) * 0.01 + Q['ed.schools'] * 0.2);
  lawDrivers('jobs.minwage', ['iw.minwage'], (Q) => Q['iw.minwage'] * (wageIdx / lv(100, 0.032)), () => 'Legislated minimum wage rise');
  drive('jobs.minwage', 'Annual Wage Review (follows wages growth)', minwageNom - P['iw.minwage']);
  econDrivers('wages', 'wages', 3.2, 'Underlying wage growth', 0, [['Tight or loose labour market', (4.3 - e.unemployment) * 0.3]]);

  // ---------------------------------------------------------------- house prices and wealth
  const hpG = clamp(5 + (e0.cashRate - e.cashRate) * 2.5 + (nom - 300) / 100 + P['hs.grant'] * 0.08 - P['hs.homes'] * 0.04 - P.ng * 1.6 + (P.cgt - 50) * 0.03 + rng.normal(0, prev ? 1.5 : 0), -10, 18);
  v['housePriceGrowth'] = r1(hpG);
  drive('housePriceGrowth', 'Interest rates', (e0.cashRate - e.cashRate) * 2.5);
  drive('housePriceGrowth', 'Population growth and migration', (nom - 300) / 100);
  lawDrivers('housePriceGrowth', ['hs.grant', 'hs.homes', 'ng', 'cgt'], (Q) => Q['hs.grant'] * 0.08 - Q['hs.homes'] * 0.04 - Q.ng * 1.6 + (Q.cgt - 50) * 0.03);
  drive('housePriceGrowth', 'Underlying demand and scarce supply', 5);
  const housePrice = prev ? prev.housePrice * (1 + (hpG / 100) * dt) : lv(830, 0.05);
  v.housePrice = Math.round(housePrice);
  const wH = prev ? prev['wealth.housing'] * (1 + (hpG / 100) * dt) : lv(11.2, 0.055);
  const wS = prev ? prev['wealth.super'] * (1 + ((X.superReturn + 2.5 - 1) / 100) * dt) : lv(4.3, 0.08);
  const wO = prev ? prev['wealth.other'] * (1 + ((e.growth + e.inflation) / 100) * dt) : lv(2.4, 0.05);
  v['wealth.housing'] = r2(wH);
  v['wealth.super'] = r2(wS);
  v['wealth.other'] = r2(wO);
  v['wealth.total'] = r2(wH + wS + wO);
  v['superReturn'] = r1(X.superReturn);
  const shares0 = { b50: 6.5, m40: 46, p90: 28.5, p99: 11, p999: 8 };
  const sh = prev ? { b50: prev['wealth.share.b50'], m40: prev['wealth.share.m40'], p90: prev['wealth.share.p90'], p99: prev['wealth.share.p99'], p999: prev['wealth.share.p999'] } : { ...shares0 };
  if (prev && dt > 0) {
    const dTop = ((X.superReturn - hpG) * 0.04 + 0.05 + (P.cgt - 50) * 0.01 - P.ng * 0.1 - P.div296 * 0.2 + (P.frank ? -0.05 : 0)) * dt;
    sh.p90 += dTop * 0.6;
    sh.p99 += dTop * 0.25;
    sh.p999 += dTop * 0.15;
    sh.m40 -= dTop * 0.75;
    sh.b50 -= dTop * 0.25;
  }
  for (const [g, x] of Object.entries(sh)) v['wealth.share.' + g] = r2(x);
  v['wealth.top10'] = r1(sh.p90 + sh.p99 + sh.p999);
  v['wealth.top1'] = r1(sh.p99 + sh.p999);
  v['wealth.median'] = Math.round(lv(640, 0.06) * ((wH + wS + wO) / lv(17.9, 0.06)) * (sh.m40 / 46) * 1);
  drive('wealth.total', 'Property prices', wH - (prev?.['wealth.housing'] ?? wH));
  drive('wealth.total', 'Superannuation returns and contributions', wS - (prev?.['wealth.super'] ?? wS));
  drive('wealth.total', 'Shares, deposits and other assets', wO - (prev?.['wealth.other'] ?? wO));
  drive('wealth.top10', 'Super and share returns versus house prices', (X.superReturn - hpG) * 0.04 * 0.85);
  drive('wealth.top10', 'Inheritance', 0.05 * 0.85);
  lawDrivers('wealth.top10', ['cgt', 'ng', 'div296'], (Q) => ((Q.cgt - 50) * 0.01 - Q.ng * 0.1 - Q.div296 * 0.2) * 0.85 * Math.max(1, yrs));
  if (e.inflation > 3) drive('wealth.top10', 'Inflation erodes cash savings', 0.03);

  // ---------------------------------------------------------------- incomes and payments
  const wageRatio = wageIdx / lv(100, 0.032);
  const priceRatio = cpiIdx / lv(100, 0.027);
  const wealthRatio = (wH + wS + wO) / lv(17.9, 0.06);
  const incomes = INCOME_GROUPS.map((g, i) => {
    let y = g.income * wageRatio * Math.pow(1.032, k);
    if (i < 3) y *= 1 - (e.unemployment - 4.2) * 0.02;
    if (i >= 1 && i <= 3) y *= 1 + (P['iw.minwage'] / 24.95 - 1) * 0.5;
    if (i >= 10) y *= 1 + (wealthRatio - 1) * 0.3;
    return y;
  });
  const progFactor = (id: string) => {
    switch (id) {
      case 'js': return (P['w.js'] / 790) * (e.unemployment / 4.2);
      case 'pen': return (P['w.pen'] / 1179) * (1 - (P['w.penAge'] - 67) * 0.08) * (v['pop.seniors'] / 17.6);
      case 'dsp': return P['w.dsp'] / 1179;
      case 'ftb': return P['w.ftb'] / 236;
      case 'cra': return P['w.cra'] / 215;
      case 'ccs': return P['cc.subsidy'] / 90;
      default: return 1 + (P['h.medicare'] + P['h.hosp'] + P['h.dental'] * 4 + P['h.pbs']) / 36;
    }
  };
  const progBn: Record<string, number> = {};
  for (const p of PAYMENTS) progBn[p.id] = lv(p.base, 0.045) * progFactor(p.id) * priceRatio * (pop / lv(27.6, 0.015));
  const payGroup = INCOME_GROUPS.map((g, i) => PAYMENTS.reduce((a, p) => a + (progBn[p.id] * 1e9 * p.shares[i]) / (ADULTS_M * 1e6 * (pop / 27.6) * g.pop), 0));
  const cashPay = INCOME_GROUPS.map((g, i) => PAYMENTS.filter((p) => p.id !== 'medicare').reduce((a, p) => a + (progBn[p.id] * 1e9 * p.shares[i]) / (ADULTS_M * 1e6 * (pop / 27.6) * g.pop), 0));
  INCOME_GROUPS.forEach((g, i) => {
    v['inc.pre.' + g.id] = Math.round(incomes[i]);
    v['pay.' + g.id] = Math.round(payGroup[i]);
  });
  v['inc.median'] = Math.round((incomes[4] + incomes[5]) / 2);
  v['inc.awe'] = Math.round(2010 * wageRatio * Math.pow(1.032, k));
  v['wages.real'] = r2(e.wages - e.inflation);
  for (const p of PAYMENTS) v['prog.' + p.id] = r1(progBn[p.id]);

  // ---------------------------------------------------------------- consumption, investment, trade
  const itLaw = LL.lines['tax:income'] ?? 0;
  const C0 = 52;
  const cTerms = {
    'After-tax income (real wages)': (e.wages - e.inflation) * 0.4,
    'Income tax changes': (-itLaw / gdp) * 100 * 0.6,
    'Mortgage rates and household debt': -(e.cashRate - e0.cashRate) * 0.4,
    'Population growth': (v['pop.growth'] - 1.6) * 0.3,
    'Consumer confidence': (e.growth - 2) * 0.2,
  };
  const iTerms = {
    'Company tax': -(P['co.large'] - 30) * 0.15 - (P['co.small'] - 25) * 0.05,
    'Instant asset write-off': (P['co.iawo'] - 20) * 0.01,
    'Cash rate': -(e.cashRate - e0.cashRate) * 0.5,
    'Bond yields': -(v.bond10 - 4.4) * 0.3,
    'Population growth (housing and business demand)': (v['pop.growth'] - 1.6) * 0.5,
    'After-tax income': (-itLaw / gdp) * 100 * 0.2,
  };
  const spendingShare0 = 28.9;
  const xTerms = {
    'Commodity prices (iron ore, coal, LNG)': 25 * (Math.sqrt(X.commodity / 100) - 1),
    'Australian dollar': 25 * (Math.pow(65 / X.aud, 0.3) - 1),
    'Tariffs and trade deals': -(P.tariff - 5) * 0.2,
  };
  let Cs = C0 + Object.values(cTerms).reduce((a, b) => a + b, 0);
  let Is = 23 + Object.values(iTerms).reduce((a, b) => a + b, 0);
  let Gs = 27 + (-(L.budgetBn) / gdp) * 100 * 0.5;
  const Xs = 25 + Object.values(xTerms).reduce((a, b) => a + b, 0);
  const Ms = 26 * Math.pow(X.aud / 65, 0.3) + (Cs - C0) * 0.3 - (P.tariff - 5) * 0.3;
  const scale = (100 - Xs + Ms) / (Cs + Is + Gs);
  Cs *= scale;
  Is *= scale;
  Gs *= scale;
  const comp: [string, number, Record<string, number>][] = [['cons', Cs, cTerms], ['inv', Is, iTerms], ['gov', Gs, {}], ['exp', Xs, xTerms], ['imp', Ms, {}]];
  for (const [id, share, terms] of comp) {
    v['gdp.' + id] = Math.round((share / 100) * gdp);
    v['gdp.' + id + 'Share'] = r1(share);
    for (const [label, val] of Object.entries(terms)) drive('gdp.' + id, label, (val / 100) * gdp);
  }
  drive('gdp.gov', 'Government spending from laws in force', (-(L.budgetBn) / gdp) * 100 * 0.5 * (gdp / 100));
  drive('gdp.imp', 'Australian dollar (a stronger dollar makes imports cheaper)', (26 * (Math.pow(X.aud / 65, 0.3) - 1) * gdp) / 100);
  drive('gdp.imp', 'Household spending', ((Cs - C0) * 0.3 * gdp) / 100);
  drive('gdp.imp', 'Tariffs', (-(P.tariff - 5) * 0.3 * gdp) / 100);
  void spendingShare0;

  // ---------------------------------------------------------------- inflation by category
  const dP = (key: string) => P[key] - (Pprev[key] ?? P0[key]);
  const adj: Record<string, number> = {
    rents: (nom - 260) / 100 * 0.8 - dP('w.cra') * 0.01 - P['hs.homes'] * 0.02,
    dwellings: -dP('hs.grant') * 0.05 - (e.cashRate - e0.cashRate) * 0.3,
    electricity: P['env.carbon'] * 0.06 - P['env.subsidy'] * 0.3 - P['inf.grid'] * 0.15,
    gas: P['env.carbon'] * 0.05,
    petrol: (X.commodity - 100) * 0.1 + (dP('ex.fuel') / 190) * 100,
    childcare: -dP('cc.subsidy') * 1.5,
    uni: dP('ed.uni'),
    health: -P['h.medicare'] * 0.1 - dP('h.dental') * 5,
    groceries: dP('gst.base') * 10,
    insurance: -(4 - 4 * Math.pow(0.8, Math.max(0, tYrs))),
    other: (dP('ex.tob') / Math.max(0.01, Pprev['ex.tob'])) * 100 * 0.1,
    cars: dP('lct') * 0.05 + dP('tariff') * 0.5,
    clothing: dP('tariff') * 0.6,
  };
  const gstAdj = (dP('gst') / (100 + Pprev.gst)) * 100;
  const raw = CPI_CATS.map((c) => c.bias + (adj[c.id] ?? 0) + gstAdj);
  const wsum = CPI_CATS.reduce((a, c) => a + c.w, 0);
  const common = (e.inflation * wsum - CPI_CATS.reduce((a, c, i) => a + c.w * raw[i], 0)) / wsum;
  CPI_CATS.forEach((c, i) => {
    const pi = common + raw[i];
    v['cpi.p.' + c.id] = r1(pi);
    v['cpi.c.' + c.id] = r2((c.w * pi) / wsum);
  });
  v['cpi.trimmed'] = r1(prev ? 0.6 * e.inflation + 0.4 * (prev['cpi.trimmed'] ?? e.inflation) - 0.05 : e.inflation + 0.1);
  for (const [id, fx] of Object.entries(L.by)) if (Math.abs(fx.inflation) > 1e-3) drive('inflation', titleOf(id), fx.inflation, { law: id, sub: areaOf(s.bills.find((b) => b.id === id)?.area)?.name });
  drive('inflation', 'RBA cash rate (pushes down)', -(e.cashRate - 3.6) * 0.35);
  drive('inflation', 'Award wage rises and a tight labour market', Math.max(0, 4.3 - e.unemployment) * 0.2);
  const expl = (D.inflation ?? []).reduce((a, d) => a + d.value, 0);
  drive('inflation', 'Corporate profit margins and global prices', e.inflation - 2.6 - expl);
  drive('inflation', 'Inflation expectations anchored near target', 2.6);

  // ---------------------------------------------------------------- taxes
  const C_now = v['gdp.cons'];
  const C_start = lv(2650, 0.05) * 0.52;
  const factor = (d: string): number => {
    switch (d) {
      case 'wages': return wageRatio * (employed / (lv(27.6, 0.015) * 0.82 * 0.67 * 0.958));
      case 'jobs': return employed / (lv(27.6, 0.015) * 0.82 * 0.67 * 0.958);
      case 'population': return pop / lv(27.6, 0.015);
      case 'consumption': return C_now / C_start;
      case 'prices': return priceRatio;
      case 'profits': return gdp / lv(2650, 0.05);
      case 'commodities': return X.commodity / 100;
      case 'wealth': return wealthRatio;
      case 'imports': return v['gdp.imp'] / (lv(2650, 0.05) * 0.26);
      default: return 1;
    }
  };
  const annualRate: Record<string, number> = {
    wages: e.wages + (v['jobs.added'] / (employed * 1000)) * 100,
    jobs: (v['jobs.added'] / (employed * 1000)) * 100,
    population: v['pop.growth'],
    consumption: e.growth * 0.9 + e.inflation,
    prices: e.inflation,
    profits: e.growth + e.inflation,
    commodities: prev && dt > 0 ? ((X.commodity / prev['ext.commodity'] - 1) / dt) * 100 : 0,
    wealth: prev && dt > 0 ? (((wH + wS + wO) / prev['wealth.total'] - 1) / dt) * 100 : 6,
    imports: e.growth + e.inflation,
  };
  const DRIVER_LABEL: Record<string, string> = {
    wages: 'Wage growth (and bracket creep)', jobs: 'More people in work', population: 'Population growth', consumption: 'Household spending', prices: 'Prices and indexation',
    profits: 'Company profits', commodities: 'Commodity prices', wealth: 'Asset prices', imports: 'Imports', volume: 'Falling volumes',
  };
  let taxTotal = 0;
  const taxRev: Record<string, number> = {};
  for (const t of TAXES) {
    let rev = lv(t.base, 0.045);
    for (const [d, el] of Object.entries(t.el)) if (d !== 'volume') rev *= Math.pow(factor(d), el!);
    if (t.el.volume) rev *= Math.exp((t.el.volume / 100) * Math.max(0, yrs));
    const lawFx = LL.lines['tax:' + t.id] ?? 0;
    rev = Math.max(0, rev + lawFx);
    taxRev[t.id] = rev;
    taxTotal += rev;
    v['tax.rev.' + t.id] = r1(rev);
    // drivers of revenue this year
    const key = 'tax.rev.' + t.id;
    for (const [d, el] of Object.entries(t.el)) {
      if (d === 'volume') drive(key, DRIVER_LABEL.volume, (rev - lawFx) * (el! / 100));
      else drive(key, DRIVER_LABEL[d], (rev - lawFx) * (el! * (annualRate[d] ?? 0)) / 100);
    }
    for (const [id, lines] of Object.entries(LL.byLaw)) {
      const now = lines['tax:' + t.id] ?? 0;
      const before = LLyear.byLaw[id]?.['tax:' + t.id] ?? 0;
      if (Math.abs(now - before) > 0.01) drive(key, titleOf(id), now - before, { law: id, sub: 'Rate change' });
    }
  }
  v['tax.total'] = r1(taxTotal);
  v['tax.gdp'] = r1((taxTotal / gdp) * 100);
  for (const t of TAXES) v['tax.share.' + t.id] = r1((taxRev[t.id] / taxTotal) * 100);
  // who pays: income tax and the levy from the schedule, others from incidence
  const nAdults = INCOME_GROUPS.map((g) => ADULTS_M * 1e6 * (pop / 27.6) * g.pop);
  const schedule = INCOME_GROUPS.map((_, i) => incomeTax(P, incomes[i] * TAXABLE[i]) * nAdults[i]);
  const schedSum = schedule.reduce((a, b) => a + b, 0);
  const levyRaw = INCOME_GROUPS.map((_, i) => (incomes[i] * TAXABLE[i] > 27222 ? incomes[i] * TAXABLE[i] * (P.ml / 100) : 0) * nAdults[i]);
  const levySum = levyRaw.reduce((a, b) => a + b, 0) || 1;
  const taxShares: Record<string, number[]> = {};
  for (const t of TAXES) {
    if (t.id === 'income') taxShares[t.id] = schedule.map((x) => x / schedSum);
    else if (t.id === 'medicare') taxShares[t.id] = levyRaw.map((x) => x / levySum);
    else taxShares[t.id] = t.shares ?? INCOME_GROUPS.map((g) => g.pop);
    taxShares[t.id].forEach((x, i) => (v[`tax.by.${t.id}.${INCOME_GROUPS[i].id}`] = r1(x * 100)));
  }
  const brackets = INCOME_GROUPS.map((_, i) => bracketRevenue(P, incomes[i] * TAXABLE[i]).map((x) => x * nAdults[i]));
  const bSum = [0, 1, 2, 3].map((b) => brackets.reduce((a, r) => a + r[b], 0));
  const bTot = bSum.reduce((a, b) => a + b, 0) || 1;
  bSum.forEach((x, b) => (v['tax.bracket.' + b] = r1((x / bTot) * taxRev.income)));
  let paidTotal = 0;
  INCOME_GROUPS.forEach((g, i) => {
    const paid = TAXES.reduce((a, t) => a + taxRev[t.id] * DOMESTIC(t.id) * 1e9 * taxShares[t.id][i], 0) / nAdults[i];
    paidTotal += paid * nAdults[i];
    v['tax.avg.' + g.id] = Math.round(paid);
    v['tax.eff.' + g.id] = r1(((paid - cashPay[i]) / incomes[i]) * 100);
    v['tax.effGross.' + g.id] = r1((paid / incomes[i]) * 100);
    v['inc.post.' + g.id] = Math.round(incomes[i] - (taxRev.income * 1e9 * taxShares.income[i] + taxRev.medicare * 1e9 * taxShares.medicare[i]) / nAdults[i] + payGroup[i]);
  });
  INCOME_GROUPS.forEach((g, i) => (v['tax.paidShare.' + g.id] = r1(((TAXES.reduce((a, t) => a + taxRev[t.id] * DOMESTIC(t.id) * 1e9 * taxShares[t.id][i], 0)) / paidTotal) * 100)));
  // after-tax income drivers: combined rows that expand by group
  const groupDetail = (fn: (i: number) => number) => INCOME_GROUPS.map((g, i) => ({ label: g.name, value: Math.round(fn(i)) }));
  const itChange = INCOME_GROUPS.map((_, i) => incomeTax(POLICY0, incomes[i] * TAXABLE[i]) - incomeTax(P, incomes[i] * TAXABLE[i]));
  const avgIt = itChange.reduce((a, x, i) => a + x * INCOME_GROUPS[i].pop, 0);
  if (Math.abs(avgIt) > 1) drive('inc.post', 'Income tax rate and threshold changes', avgIt, { detail: groupDetail((i) => itChange[i]), sub: 'Average across all adults' });
  const payChange = INCOME_GROUPS.map((_, i) => payGroup[i] - PAYMENTS.reduce((a, p) => a + (lv(p.base, 0.045) * priceRatio * (pop / lv(27.6, 0.015)) * 1e9 * p.shares[i]) / nAdults[i], 0));
  const avgPay = payChange.reduce((a, x, i) => a + x * INCOME_GROUPS[i].pop, 0);
  drive('inc.post', 'Centrelink payments, Family Tax Benefit, Rent Assistance and Medicare', avgPay, { detail: groupDetail((i) => payChange[i]), sub: 'Change since game start' });
  const wageChange = INCOME_GROUPS.map((_, i) => incomes[i] - INCOME_GROUPS[i].income * Math.pow(1.032, k));
  drive('inc.post', 'Wage growth', wageChange.reduce((a, x, i) => a + x * INCOME_GROUPS[i].pop, 0) * 0.75, { detail: groupDetail((i) => wageChange[i] * 0.75), sub: 'After tax' });
  drive('inc.post', 'Inflation eats into real incomes', -v['inc.median'] * ((priceRatio - 1) * 0.8), { sub: 'Real terms' });
  // concessions
  for (const c of CONCESSIONS) {
    let cost = lv(c.cost, 0.05) * wageRatio;
    if (c.id === 'lito') cost *= P['it.lito'] / 700;
    if (c.id === 'ng') cost *= [1, 0.55, 0][P.ng] ?? 1;
    if (c.id === 'frank') cost *= P.frank ? 0 : 1;
    if (c.id === 'super') cost *= Math.max(0, (32 - P['sup.tax']) / 17) * (wS / lv(4.3, 0.08));
    if (c.id === 'cgtd') cost *= (P.cgt / 50) * wealthRatio;
    if (c.id === 'home') cost *= wH / lv(11.2, 0.055);
    v['conc.' + c.id] = r1(cost);
  }

  // ---------------------------------------------------------------- the budget
  // non-tax revenue includes any wealth fund earnings paid into the Budget
  const nonTax = lv(NON_TAX_REVENUE, 0.045) * (gdp / lv(2650, 0.05)) + (e.swf?.draw ?? 0);
  const revenue = taxTotal + nonTax;
  const balance = (balPct / 100) * gdp;
  const spending = revenue - balance;
  v['bud.rev'] = r1(revenue);
  v['bud.nonTax'] = r1(nonTax);
  v['bud.balance'] = r1(balance);
  v['bud.balancePct'] = r2(balPct);
  v['bud.spend'] = r1(spending);
  const grow = gdp / lv(2650, 0.05);
  const fixed: Record<string, number> = { defence: (P.def / 100) * gdp, interest, states: taxRev.gst };
  const lawSpend: Record<string, number> = {};
  for (const p of PORTFOLIOS) lawSpend[p.id] = -(LL.lines['spend:' + p.id] ?? 0);
  // transfer changes from settings that work through payments rather than costed lines
  const flexBase: Record<string, number> = {};
  for (const p of PORTFOLIOS) if (!(p.id in fixed)) flexBase[p.id] = lv(p.base, 0.045) * Math.pow(grow, 0.9) * (p.id === 'ndis' ? Math.pow(1.08, Math.max(0, yrs)) / Math.pow(1.045, Math.max(0, yrs)) : 1);
  const fixedSum = Object.values(fixed).reduce((a, b) => a + b, 0) + Object.entries(lawSpend).filter(([id]) => id in fixed).reduce((a, [, x]) => a + x, 0);
  const lawFlex = Object.entries(lawSpend).filter(([id]) => !(id in fixed)).reduce((a, [, x]) => a + x, 0);
  const flexSum = Object.values(flexBase).reduce((a, b) => a + b, 0);
  const sc = clamp((spending - fixedSum - lawFlex) / flexSum, 0.6, 1.5);
  let spendSum = 0;
  for (const p of PORTFOLIOS) {
    const amt = p.id in fixed ? fixed[p.id] + (p.id === 'defence' ? 0 : lawSpend[p.id]) : flexBase[p.id] * sc + lawSpend[p.id];
    v['spend.' + p.id] = r1(amt);
    spendSum += amt;
  }
  v['spend.other'] = r1(v['spend.other'] + (spending - spendSum));
  for (const p of PORTFOLIOS) for (const [id, lines] of Object.entries(LL.byLaw)) {
    const x = -(lines['spend:' + p.id] ?? 0);
    if (Math.abs(x) > 0.05) drive('spend.' + p.id, titleOf(id), x, { law: id });
  }
  for (const b of laws(s)) {
    const x = L.by[b.id]?.budgetBn ?? 0;
    if (Math.abs(x) > 0.05) drive('bud.balance', b.title, x, { law: b.id });
  }
  {
    const lawSum = (D['bud.balance'] ?? []).reduce((a, d) => a + d.value, 0);
    const adj = nationAdj(s);
    const adjNet = adj.revenue - adj.spending;
    const resInt = ((e.reserves ?? 0) * Math.max(0.1, e.cashRate)) / 100;
    drive('bud.balance', 'Starting budget position', (e0.budget / 100) * gdp);
    if (Math.abs(adjNet) > 0.05) drive('bud.balance', 'Focuses, decisions, events and projects', adjNet);
    if (resInt > 0.05) drive('bud.balance', 'Interest on cash reserves', resInt);
    drive('bud.balance', 'Tax receipts and welfare costs moving with the economy (and jobs)', balance - (e0.budget / 100) * gdp - lawSum - (Math.abs(adjNet) > 0.05 ? adjNet : 0) - (resInt > 0.05 ? resInt : 0));
  }
  v['states.payments'] = r1(taxRev.gst + lv(70, 0.045) * grow + (lawSpend.infrastructure ?? 0) * 0.6 + P['ed.schools'] + P['h.hosp']);
  for (let yAhead = 1; yAhead <= 4; yAhead++) {
    const later = lawEffects(s, addYears(s.date, yAhead));
    v['bud.fe.' + yAhead] = r2(balPct + ((later.budgetBn - L.budgetBn) / gdp) * 100 + 0.1 * yAhead - (gross > 40 ? 0.05 * yAhead : 0));
  }
  v['bud.rating'] = gross < 45 && balPct > -3 ? 4 : gross < 60 && balPct > -5 ? 3 : gross < 80 ? 2 : 1;

  // ---------------------------------------------------------------- poverty and welfare
  const unem = e.unemployment / 4.2;
  const effects: Record<string, (Q: Record<string, number>) => number> = {
    js: (Q) => 3.2 * Math.pow(Q['w.js'] / 790, 1.3) * Math.sqrt(unem),
    pen: (Q) => 7.5 * Math.pow(Q['w.pen'] / 1179, 1.1) * (1 - (Q['w.penAge'] - 67) * 0.08),
    dsp: (Q) => 2.5 * Math.pow(Q['w.dsp'] / 1179, 1.1),
    ftb: (Q) => 2.1 * Math.pow(Q['w.ftb'] / 236, 1.1),
    cra: (Q) => 1.6 * Math.pow(Q['w.cra'] / 215, 1.2),
    ccs: (Q) => 0.7 * (Q['cc.subsidy'] / 90),
  };
  const PAY_KEYS: Record<string, string[]> = { js: ['w.js'], pen: ['w.pen', 'w.penAge'], dsp: ['w.dsp'], ftb: ['w.ftb'], cra: ['w.cra'], ccs: ['cc.subsidy'] };
  const before = 31 + (e.unemployment - 4.2) * 1.2;
  const rentStress0 = 31.3;
  const housingTerm = (Q: Record<string, number>) => -Q['hs.homes'] * 0.01;
  const povFn = (Q: Record<string, number>) => before - Object.values(effects).reduce((a, f) => a + f(Q), 0) - (Q['iw.minwage'] / 24.95 - 1) * 4 + housingTerm(Q);
  v['pov.before'] = r1(before);
  for (const [id, f] of Object.entries(effects)) v['pov.fx.' + id] = r2(f(P));
  const rentAfford = (Math.round(lv(640, 0.05) * Math.pow(1 + (v['cpi.p.rents'] ?? 3) / 100, Math.max(0, yrs)) ) * 52) / (v['inc.median'] * 1.9) * 100;
  const pov = povFn(P) + (rentAfford - rentStress0) * 0.1;
  v['pov.rate'] = r1(pov);
  v['pov.effect'] = r1(before - pov);
  v['pov.retiree'] = r1(14 - (P['w.pen'] / 1179 - 1) * 16 - (P['w.cra'] / 215 - 1) * 1.5 + P.frank * 0.3 + (P['w.penAge'] - 67) * 0.8);
  v['pov.child'] = r1(16.5 + (e.unemployment - 4.2) * 0.7 - (P['w.ftb'] / 236 - 1) * 4.2 - (P['w.js'] / 790 - 1) * 4 - (P['w.cra'] / 215 - 1) * 1.3);
  const PAY_NAMES: Record<string, string> = { js: 'JobSeeker', pen: 'Age Pension', dsp: 'Disability Support Pension', ftb: 'Family Tax Benefit', cra: 'Rent Assistance', ccs: 'Child Care Subsidy' };
  for (const [id, keys] of Object.entries(PAY_KEYS)) lawDrivers('pov.rate', keys, (Q) => -effects[id](Q), (sk, d) => `${PAY_NAMES[id]} ${sk === 'w.penAge' ? (d > 0 ? 'later pension age' : 'earlier pension age') : d > 0 ? 'rate increase' : 'rate cut'}`);
  lawDrivers('pov.rate', ['iw.minwage', 'hs.homes'], (Q) => -(Q['iw.minwage'] / 24.95 - 1) * 4 + housingTerm(Q));
  drive('pov.rate', 'Unemployment', (e.unemployment - 4.2) * 1.2 - (effects.js(P) - 3.2 * Math.pow(P['w.js'] / 790, 1.3)));
  drive('pov.rate', 'Rents', (rentAfford - rentStress0) * 0.1);
  for (const [id, f] of Object.entries(effects)) drive('pov.effect', PAY_NAMES[id], f(P));
  drive('pov.effect', 'Unemployment (more people below the line before payments)', (e.unemployment - 4.2) * 1.2);
  lawDrivers('pov.retiree', ['w.pen', 'w.cra', 'frank', 'w.penAge'], (Q) => 14 - (Q['w.pen'] / 1179 - 1) * 16 - (Q['w.cra'] / 215 - 1) * 1.5 + Q.frank * 0.3 + (Q['w.penAge'] - 67) * 0.8);
  lawDrivers('pov.child', ['w.ftb', 'w.js', 'w.cra'], (Q) => -(Q['w.ftb'] / 236 - 1) * 4.2 - (Q['w.js'] / 790 - 1) * 4 - (Q['w.cra'] / 215 - 1) * 1.3);
  drive('pov.child', 'Unemployment', (e.unemployment - 4.2) * 0.7);
  v['rcp.js'] = Math.round(lf * e.unemployment * 10 * 0.95 + 300);
  v['rcp.pen'] = r2(pop * (v['pop.seniors'] / 100) * 0.62 * (1 - (P['w.penAge'] - 67) * 0.08));
  v['rcp.dsp'] = Math.round(780 * (pop / 27.6));
  v['rcp.ftb'] = Math.round(1.25 * (pop / 27.6) * 1000);
  v['rcp.cra'] = Math.round(1.4 * (pop / 27.6) * 1000);

  // ---------------------------------------------------------------- housing
  const rentPrev = prev ? prev['rent.median'] : lv(640, 0.05);
  const rent = prev ? rentPrev * (1 + ((v['cpi.p.rents'] ?? 4) / 100) * dt) : lv(640, 0.05);
  v['rent.median'] = Math.round(rent);
  v['rent.afford'] = r1(((rent * 52) / (v['inc.median'] * 1.9)) * 100);
  v['home.own'] = r1(clamp(66 - 0.15 * tYrs - (hpG - e.wages) * 0.05 * Math.max(1, yrs) + P['hs.grant'] * 0.03 + P.ng * 0.4, 55, 75));
  v['housing.supply'] = Math.round(175 + P['hs.homes'] + (e0.cashRate - e.cashRate) * 12 + P['hs.grant'] * 0.5 + (P.ng === 1 ? 6 : P.ng === 2 ? -4 : 0));
  v['housing.target'] = 240;
  const homeless = clamp(122 + (v['rent.afford'] - 31.3) * 4 - P['hs.homes'] * 0.3 * Math.max(1, yrs) - (P['w.cra'] / 215 - 1) * 8 + (e.unemployment - 4.2) * 3, 60, 220);
  v['homeless.total'] = Math.round(homeless * 10) / 10;
  v['homeless.sheltered'] = r1(homeless * 0.94);
  v['homeless.unsheltered'] = r1(homeless * 0.06);
  drive('homeless.total', 'Rental affordability', (v['rent.afford'] - 31.3) * 4);
  lawDrivers('homeless.total', ['hs.homes', 'w.cra'], (Q) => -Q['hs.homes'] * 0.3 * Math.max(1, yrs) - (Q['w.cra'] / 215 - 1) * 8);
  drive('homeless.total', 'Unemployment', (e.unemployment - 4.2) * 3);
  drive('home.own', 'Long-run decline among younger Australians', -0.15 * tYrs + 0.15 * k);
  drive('home.own', 'House prices racing ahead of wages', -(hpG - e.wages) * 0.05 * Math.max(1, yrs));
  lawDrivers('home.own', ['hs.grant', 'ng'], (Q) => Q['hs.grant'] * 0.03 + Q.ng * 0.4);
  lawDrivers('housing.supply', ['hs.homes', 'hs.grant', 'ng'], (Q) => Q['hs.homes'] + Q['hs.grant'] * 0.5 + (Q.ng === 1 ? 6 : Q.ng === 2 ? -4 : 0));
  drive('housing.supply', 'Interest rates (building finance)', (e0.cashRate - e.cashRate) * 12);
  drive('housing.supply', 'Underlying construction pipeline', 175);
  drive('rent.afford', 'Rents', ((rent / rentPrev - 1) * 100) * 0.3);
  drive('rent.afford', 'Incomes', -(e.wages) * 0.3);

  // ---------------------------------------------------------------- education
  v['ed.y12'] = r1(clamp(90.6 + P['ed.schools'] * 0.15 + 0.1 * Math.max(0, yrs) - (v['pov.child'] - 16.5) * 0.1, 80, 98));
  v['ed.score'] = Math.round(520 + P['ed.schools'] * 1.8 - (v['pov.child'] - 16.5) * 0.8 + 0.4 * Math.max(0, yrs));
  lawDrivers('ed.score', ['ed.schools'], (Q) => Q['ed.schools'] * 1.8);
  drive('ed.score', 'Child poverty', -(v['pov.child'] - 16.5) * 0.8);
  lawDrivers('ed.y12', ['ed.schools'], (Q) => Q['ed.schools'] * 0.15);
  const youthRatio = (pop * v['pop.youth']) / (27.6 * 30.5);
  v['ed.s.k2'] = Math.round(930 * youthRatio);
  v['ed.s.36'] = Math.round(1240 * youthRatio);
  v['ed.s.710'] = Math.round(1250 * youthRatio);
  v['ed.s.1112'] = Math.round(590 * youthRatio * (v['ed.y12'] / 90.6));
  v['ed.uni'] = Math.round(1080 * (1 - P['ed.uni'] * 0.003) * (pop / 27.6));
  v['ed.uniIntl'] = Math.round(450 + (P['mig.stud'] - 270) * 1.6);
  v['ed.tafeEnrol'] = Math.round(1040 + (P['ed.tafe'] - 100) * 1.5);
  const hecs = prev ? prev['ed.hecs'] + (9 * (1 + P['ed.uni'] / 100) - 5.5 + prev['ed.hecs'] * Math.min(e.inflation, e.wages) / 100) * dt : 64;
  v['ed.hecs'] = r1(hecs);
  lawDrivers('ed.uni', ['ed.uni'], (Q) => 1080 * (1 - Q['ed.uni'] * 0.003) * (pop / 27.6), () => 'University fee change');
  drive('ed.hecs', 'New student loans', 9 * (1 + P['ed.uni'] / 100));
  drive('ed.hecs', 'Repayments', -5.5);
  drive('ed.hecs', 'Indexation', hecs * Math.min(e.inflation, e.wages) / 100);

  // ---------------------------------------------------------------- health
  const bulkTrend = Math.min(10, 2 * Math.max(0, tYrs - 0.3));
  v['h.coverage'] = 99.6;
  v['h.bulk'] = r1(clamp(78 + bulkTrend + P['h.medicare'] * 1.6 - Math.max(0, e.inflation - 3) * 0.5, 50, 97));
  drive('h.bulk', 'Bulk-billing incentives (2025 Strengthening Medicare package)', bulkTrend);
  lawDrivers('h.bulk', ['h.medicare'], (Q) => Q['h.medicare'] * 1.6);
  if (e.inflation > 3) drive('h.bulk', 'Inflation squeezes GP practice costs', -Math.max(0, e.inflation - 3) * 0.5);
  v['h.life'] = r1(83.2 + 0.1 * tYrs + P['h.pbs'] * 0.05 - (pov - 13.4) * 0.03);
  v['h.edOnTime'] = r1(clamp(66 + P['h.hosp'] * 1.2 - (v['pop.growth'] - 1.6) * 2, 40, 90));
  v['h.elective'] = Math.round(clamp(42 - P['h.hosp'] * 1.5 + (v['pop.seniors'] - 17.6) * 1.5, 15, 90));
  v['h.gpDelay'] = r1(clamp(9 - (v['h.bulk'] - 78) * 0.25, 2, 20));
  v['h.private'] = r1(clamp(45.5 + (P.mls - 1.25) * 4 + (e.wages - e.inflation) * 0.3, 30, 60));
  v['h.pbsCost'] = r1(lv(18, 0.05) * priceRatio + P['h.pbs']);
  v['h.pbsListed'] = Math.round(950 + P['h.pbs'] * 40 + 15 * Math.max(0, yrs));
  v['h.mental'] = r1(48 + P['h.medicare'] * 0.5);
  v['h.aged'] = r2(clamp(3.5 + P['h.aged'] * 0.08 + 0.05 * Math.max(0, yrs), 1, 5));
  v['h.ndisPart'] = Math.round(740 + 25 * tYrs);
  v['h.ndisCost'] = r1(v['spend.ndis']);
  v['h.dental'] = r1(22 - P['h.dental'] * 12);
  v['h.smoking'] = r1(clamp(8.3 - 0.3 * tYrs - (P['ex.tob'] / 1.45 - 1) * 2, 3, 12));
  v['h.sat'] = r1(clamp(72 + (v['h.bulk'] - 78) * 0.3 + (v['h.edOnTime'] - 66) * 0.2 - (v['h.elective'] - 42) * 0.1, 40, 92));
  lawDrivers('h.edOnTime', ['h.hosp'], (Q) => Q['h.hosp'] * 1.2);
  drive('h.edOnTime', 'Population growth', -(v['pop.growth'] - 1.6) * 2);
  lawDrivers('h.elective', ['h.hosp'], (Q) => -Q['h.hosp'] * 1.5);
  drive('h.elective', 'Ageing population', (v['pop.seniors'] - 17.6) * 1.5);
  lawDrivers('h.private', ['mls'], (Q) => (Q.mls - 1.25) * 4);
  drive('h.private', 'Real incomes', (e.wages - e.inflation) * 0.3);
  lawDrivers('h.life', ['h.pbs'], (Q) => Q['h.pbs'] * 0.05);
  lawDrivers('h.smoking', ['ex.tob'], (Q) => -(Q['ex.tob'] / 1.45 - 1) * 2);
  drive('h.smoking', 'Long-run decline in smoking', -0.3 * tYrs);
  lawDrivers('h.dental', ['h.dental'], (Q) => -Q['h.dental'] * 12);
  lawDrivers('h.aged', ['h.aged'], (Q) => Q['h.aged'] * 0.08);
  lawDrivers('h.mental', ['h.medicare'], (Q) => Q['h.medicare'] * 0.5);

  // ---------------------------------------------------------------- crime
  const crimeMul = {
    poverty: 1 + (pov - 13.4) * 0.02,
    unemp: 1 + (e.unemployment - 4.2) * 0.03,
    edu: 1 - (v['ed.score'] - 520) * 0.002,
    afp: 1 - (P['j.afp'] - 1.9) * 0.06,
    fdv: 1 - (P['j.fdv'] - 0.8) * 0.07,
    sentence: 1 - P['j.sentencing'] * 0.02,
  };
  const CR: [string, number, (Q: Record<string, number>) => number][] = [
    ['violent', 1200, (Q) => crimeMul.poverty * crimeMul.edu * (1 - Q['j.sentencing'] * 0.02) * (1 - (Q['j.divert'] - 0.3) * 0.05)],
    ['property', 3600, (Q) => crimeMul.poverty * crimeMul.unemp * (1 - Q['j.sentencing'] * 0.02) * (1 - (Q['j.divert'] - 0.3) * 0.05)],
    ['drug', 650, (Q) => 1 - (Q['j.afp'] - 1.9) * 0.04],
    ['fdv', 580, (Q) => 1 - (Q['j.fdv'] - 0.8) * 0.07 + (e.unemployment - 4.2) * 0.01],
    ['cyber', 345, (Q) => Math.pow(1.06, tYrs) * (1 - (Q['j.afp'] - 1.9) * 0.03)],
    ['fraud', 900, (Q) => Math.pow(1.03, tYrs) * (1 - (Q['j.afp'] - 1.9) * 0.02)],
    ['organised', 30, (Q) => 1 - (Q['j.afp'] - 1.9) * 0.06],
  ];
  let crimeTotal = 0;
  for (const [id, base, f] of CR) {
    const val = base * f(P);
    v['cr.' + id] = Math.round(val);
    crimeTotal += val;
    lawDrivers('cr.' + id, ['j.afp', 'j.fdv', 'j.divert', 'j.sentencing'], (Q) => base * f(Q));
  }
  v['cr.rate'] = Math.round(crimeTotal);
  drive('cr.property', 'Poverty and unemployment', 3600 * (crimeMul.poverty * crimeMul.unemp - 1));
  drive('cr.violent', 'Poverty', 1200 * (crimeMul.poverty - 1));
  drive('cr.violent', 'Education outcomes', 1200 * (crimeMul.edu - 1));
  drive('cr.cyber', 'More of life online', 345 * (Math.pow(1.06, tYrs) - 1));
  v['cr.incarc'] = Math.round(202 * (1 + P['j.sentencing'] * 0.12) * (1 - (P['j.divert'] - 0.3) * 0.1) * crimeMul.poverty);
  v['cr.indig'] = Math.round(2330 * (1 + P['j.sentencing'] * 0.15) * (1 - (P['j.divert'] - 0.3) * 0.12));
  v['cr.reoffend'] = r1(42 - (P['j.divert'] - 0.3) * 8 + P['j.sentencing'] * 1.5);
  v['cr.safety'] = r1(clamp(6.5 - (v['cr.violent'] / 1200 - 1) * 4 + (P['j.afp'] - 1.9) * 0.1, 2, 9.5));
  lawDrivers('cr.incarc', ['j.sentencing', 'j.divert'], (Q) => 202 * (1 + Q['j.sentencing'] * 0.12) * (1 - (Q['j.divert'] - 0.3) * 0.1) * crimeMul.poverty);
  lawDrivers('cr.reoffend', ['j.divert', 'j.sentencing'], (Q) => -(Q['j.divert'] - 0.3) * 8 + Q['j.sentencing'] * 1.5);
  void crimeMul.afp;
  void crimeMul.fdv;
  void crimeMul.sentence;

  // ---------------------------------------------------------------- infrastructure
  const popR = pop / lv(27.6, 0.015);
  v['inf.spend'] = r1(lv(20, 0.045) + P['inf.roads'] + P['inf.rail'] + P['inf.grid'] + P['inf.water'] + P['inf.nbn']);
  v['inf.roads'] = Math.round(clamp(62 + P['inf.roads'] * 1.2 - (popR - 1) * 40, 20, 98));
  v['inf.pt'] = Math.round(clamp(58 + P['inf.rail'] * 1.8 - (popR - 1) * 25, 20, 98));
  v['inf.freight'] = Math.round(clamp(60 + P['inf.rail'] * 0.6 + P['inf.roads'] * 0.3, 20, 98));
  v['inf.ports'] = Math.round(clamp(66 + (v['gdp.exp'] / (lv(2650, 0.05) * 0.25) - 1) * -10, 20, 98));
  v['inf.nbnSpeed'] = Math.round(68 + P['inf.nbn'] * 15 + 4 * tYrs);
  v['inf.nbnCov'] = r1(Math.min(99.9, 99.2 + P['inf.nbn'] * 0.1));
  v['inf.grid'] = Math.round(clamp(82 + P['inf.grid'] * 2.5 + P['env.subsidy'] * 0.5, 40, 99));
  v['inf.power'] = r1(clamp(33 + P['env.carbon'] * 0.06 - P['inf.grid'] * 0.4 - P['env.subsidy'] * 0.3 + 0.5 * tYrs, 15, 60));
  v['inf.water'] = Math.round(clamp(64 + P['inf.water'] * 3, 20, 98));
  v['inf.regionGap'] = Math.round(clamp(18 - (P['inf.roads'] + P['inf.water'] + P['inf.nbn']) * 0.8, 0, 40));
  v['inf.congestion'] = r1(lv(30, 0.04) * popR * popR - P['inf.rail'] * 0.8 - P['inf.roads'] * 0.5);
  v['inf.score'] = Math.round((v['inf.roads'] + v['inf.pt'] + v['inf.freight'] + v['inf.ports'] + Math.min(100, v['inf.nbnSpeed']) + v['inf.grid'] + v['inf.water'] + (100 - v['inf.regionGap'] * 2)) / 8);
  for (const key of ['inf.roads', 'inf.pt', 'inf.freight', 'inf.nbnSpeed', 'inf.grid', 'inf.water', 'inf.congestion', 'inf.power', 'inf.spend']) {
    const fns: Record<string, (Q: Record<string, number>) => number> = {
      'inf.roads': (Q) => Q['inf.roads'] * 1.2, 'inf.pt': (Q) => Q['inf.rail'] * 1.8, 'inf.freight': (Q) => Q['inf.rail'] * 0.6 + Q['inf.roads'] * 0.3,
      'inf.nbnSpeed': (Q) => Q['inf.nbn'] * 15, 'inf.grid': (Q) => Q['inf.grid'] * 2.5 + Q['env.subsidy'] * 0.5, 'inf.water': (Q) => Q['inf.water'] * 3,
      'inf.congestion': (Q) => -Q['inf.rail'] * 0.8 - Q['inf.roads'] * 0.5, 'inf.power': (Q) => Q['env.carbon'] * 0.06 - Q['inf.grid'] * 0.4 - Q['env.subsidy'] * 0.3,
      'inf.spend': (Q) => Q['inf.roads'] + Q['inf.rail'] + Q['inf.grid'] + Q['inf.water'] + Q['inf.nbn'],
    };
    lawDrivers(key, ['inf.roads', 'inf.rail', 'inf.grid', 'inf.water', 'inf.nbn', 'env.subsidy', 'env.carbon'], fns[key]);
  }
  drive('inf.roads', 'Population growth', -(popR - 1) * 40);
  drive('inf.congestion', 'Population growth', lv(30, 0.04) * (popR * popR - 1));
  drive('inf.nbnSpeed', 'Network upgrades already under way', 4 * tYrs);

  // ---------------------------------------------------------------- environment
  const socEnv = (k: string) => (SOC[k] ?? []).reduce((a, x) => a + x.value, 0);
  const cut = -socEnv('env.emissions') + 8 + P['env.subsidy'] * 1.5 + P['env.carbon'] * 0.5 + (P['env.target'] - 43) * 0.15 + P['inf.grid'] * 0.6 - (e.growth - 2) * 1;
  const emissions = prev ? prev['env.emissions'] - cut * dt : 435 - 8 * k;
  v['env.emissions'] = Math.round(Math.max(150, emissions));
  const renewUp = socEnv('env.renew') + 2.6 + P['env.subsidy'] * 0.6 + P['env.carbon'] * 0.05 + P['inf.grid'] * 0.4 + (P['env.target'] - 43) * 0.05;
  v['env.renew'] = r1(Math.min(98, prev ? prev['env.renew'] + renewUp * dt : 41 + 2.6 * k));
  v['env.pollution'] = r1(Math.max(3, 7.2 - (v['env.renew'] - 41) * 0.02));
  v['env.cut'] = r1(cut);
  drive('env.emissions', 'Coal plant closures and existing policy (per year)', -8);
  lawDrivers('env.emissions', ['env.subsidy', 'env.carbon', 'env.target', 'inf.grid'], (Q) => -(Q['env.subsidy'] * 1.5 + Q['env.carbon'] * 0.5 + (Q['env.target'] - 43) * 0.15 + Q['inf.grid'] * 0.6), (sk) => SETTING[sk].label);
  drive('env.emissions', 'Economic growth', (e.growth - 2) * 1);
  drive('env.renew', 'Rooftop solar and projects in the pipeline (per year)', 2.6);
  lawDrivers('env.renew', ['env.subsidy', 'env.carbon', 'inf.grid', 'env.target'], (Q) => Q['env.subsidy'] * 0.6 + Q['env.carbon'] * 0.05 + Q['inf.grid'] * 0.4 + (Q['env.target'] - 43) * 0.05, (sk) => SETTING[sk].label);

  // ---------------------------------------------------------------- immigration
  v['mig.popShare'] = r1((nom / (nom + v['pop.natural'])) * 100);
  v['mig.perm'] = Math.round(P['mig.perm']);
  v['mig.skilled'] = Math.round(P['mig.perm'] * 0.71);
  v['mig.family'] = Math.round(P['mig.perm'] * 0.28);
  v['mig.student'] = Math.round(P['mig.stud']);
  v['mig.tempSkilled'] = Math.round(110 * (1 - (e.unemployment - 4.2) * 0.1));
  v['mig.whm'] = 220;
  v['mig.hum'] = Math.round(P['mig.hum']);
  v['mig.boats'] = Math.round(300 + (s.stats.history.length ? rng.int(-80, 120) : 0));
  v['mig.offshore'] = 100;
  v['mig.citizen'] = Math.round(200 + (nom - 300) * 0.1);
  v['mig.regional'] = r1(25);
  v['mig.skillsFilled'] = r1(clamp(60 + (P['mig.perm'] - 185) * 0.08 + (v['jobs.skilled'] - 68) * 0.5, 30, 95));
  lawDrivers('mig.skillsFilled', ['mig.perm'], (Q) => (Q['mig.perm'] - 185) * 0.08);
  drive('mig.skillsFilled', 'Skills of the local workforce', (v['jobs.skilled'] - 68) * 0.5);

  // ---------------------------------------------------------------- defence
  v['def.pct'] = r2(P.def);
  v['def.spend'] = r1((P.def / 100) * gdp);
  v['def.personnel'] = r1(59 + (P.def - 2) * 8 + 0.6 * tYrs);
  v['def.ready'] = Math.round(clamp(62 + (P.def - 2) * 12 + 0.5 * tYrs, 20, 98));
  v['def.army'] = r1(v['def.spend'] * 0.3);
  v['def.navy'] = r1(v['def.spend'] * 0.28);
  v['def.air'] = r1(v['def.spend'] * 0.27);
  v['def.cyber'] = r1(v['def.spend'] * 0.15);
  v['def.aukus'] = Math.round(clamp(8 + 6 * tYrs * (P.def / 2), 0, 100));
  v['def.industry'] = Math.round(100 + (P.def - 2) * 40);
  const hawk: Record<string, number> = { ALP: 58, COAL: 68, GRN: 28, ONP: 62, OTH: 48 };
  const hawkK: Record<string, number> = { ALP: 4, COAL: 14, GRN: -14, ONP: 12, OTH: 2 };
  for (const b of BLOCS) v['def.appr.' + b.id] = Math.round(clamp(hawk[b.id] + (P.def - 2) * hawkK[b.id], 5, 95));
  lawDrivers('def.ready', ['def'], (Q) => (Q.def - 2) * 12);
  lawDrivers('def.personnel', ['def'], (Q) => (Q.def - 2) * 8);
  drive('def.ready', 'Recruitment programs and AUKUS investment', 0.5 * tYrs);

  // ---------------------------------------------------------------- business environment
  const biz: Record<string, number> = {
    companyTax: clamp((36 - P['co.large']) / 10, 0, 1),
    incomeTax: clamp((55 - P['it.r4']) / 16, 0, 1),
    gst: clamp((20 - P.gst - P['gst.base'] * 1.5) / 16, 0, 1),
    payroll: 0.5,
    cgt: clamp(P.cgt / 80, 0, 1),
    tariffs: clamp((10 - P.tariff) / 8, 0, 1),
    writeoff: clamp((P['co.iawo'] + 30) / 80, 0, 1),
    red: clamp(0.55 - P['iw.union'] * 0.02, 0, 1),
    ir: clamp(0.65 - P['iw.gig'] * 0.05 - P['iw.union'] * 0.2, 0, 1),
    minwage: clamp(0.6 - (P['iw.minwage'] / 24.95 - 1) * 3, 0, 1),
    demand: clamp(0.6 + (Cs - C0) * 0.05 + (e.growth - 2) * 0.08, 0, 1),
    skills: clamp(0.55 + (v['jobs.skilled'] - 68) * 0.03 + ((P['mig.perm'] - 185) / 185) * 0.3, 0, 1),
    rates: clamp((8 - e.cashRate) / 7, 0, 1),
    inflation: clamp(1 - Math.abs(e.inflation - 2.5) / 4, 0, 1),
    energy: clamp(0.5 - P['env.carbon'] * 0.004 + P['env.subsidy'] * 0.02 + P['inf.grid'] * 0.02 - (v['inf.power'] - 33) * 0.01, 0, 1),
  };
  let bizScore = 0;
  for (const f of BIZ_FACTORS) {
    const pts = biz[f.id] * f.max;
    v['biz.f.' + f.id] = r1(pts);
    bizScore += pts;
  }
  v['biz.score'] = Math.round(bizScore);
  const bizFns: Record<string, [string[], (Q: Record<string, number>) => number]> = {
    companyTax: [['co.large'], (Q) => clamp((36 - Q['co.large']) / 10, 0, 1) * 12],
    incomeTax: [['it.r4'], (Q) => clamp((55 - Q['it.r4']) / 16, 0, 1) * 6],
    gst: [['gst', 'gst.base'], (Q) => clamp((20 - Q.gst - Q['gst.base'] * 1.5) / 16, 0, 1) * 4],
    cgt: [['cgt'], (Q) => clamp(Q.cgt / 80, 0, 1) * 4],
    tariffs: [['tariff'], (Q) => clamp((10 - Q.tariff) / 8, 0, 1) * 4],
    writeoff: [['co.iawo'], (Q) => clamp((Q['co.iawo'] + 30) / 80, 0, 1) * 5],
    ir: [['iw.gig', 'iw.union'], (Q) => clamp(0.65 - Q['iw.gig'] * 0.05 - Q['iw.union'] * 0.2, 0, 1) * 8],
    minwage: [['iw.minwage'], (Q) => clamp(0.6 - (Q['iw.minwage'] / 24.95 - 1) * 3, 0, 1) * 6],
  };
  for (const [, [keys, fn]] of Object.entries(bizFns)) lawDrivers('biz.score', keys, fn);
  drive('biz.score', 'Interest rates', (biz.rates - clamp((8 - e0.cashRate) / 7, 0, 1)) * 7);
  drive('biz.score', 'Consumer spending', (biz.demand - 0.6) * 8);
  drive('biz.score', 'Inflation', (biz.inflation - clamp(1 - Math.abs(e0.inflation - 2.5) / 4, 0, 1)) * 6);

  // ---------------------------------------------------------------- departments
  for (const d of DEPARTMENTS) {
    const m = d.role === 'Prime Minister' ? s.people[s.government.pmId] : s.people[s.government.ministry.find((x) => x.role === d.role)?.personId ?? ''];
    const skill = m ? ((m.skills.management ?? 5) + (m.skills.intelligence ?? 5)) / 2 : 5;
    const funding = laws(s).filter((b) => leaves(b.area, b.provisions ?? {}).some((l) => d.areas.includes(l.area.id) || d.cats.includes(l.area.category ?? ''))).reduce((x, b) => x + Math.min(3, Math.abs(b.effect?.annual ?? 0) * 0.15), 0);
    v['dept.' + d.id] = Math.round(clamp(d.base + (skill - 5) * 2.5 + funding + (st.ext.deptLuck[d.id] ?? 0), 20, 98));
    drive('dept.' + d.id, m ? `Minister: ${m.first} ${m.last}` : 'No minister', (skill - 5) * 2.5);
    if (funding) drive('dept.' + d.id, 'New laws and funding in the portfolio', funding);
  }

  // ---------------------------------------------------------------- democracy and trust
  let demPts = 0;
  let demMax = 0;
  for (const d of DEMOCRACY) {
    const p = d.points(P);
    v['dem.p.' + d.id] = p;
    demPts += p;
    demMax += d.max;
  }
  v['dem.score'] = Math.round((demPts / demMax) * 100);
  for (const d of DEMOCRACY) {
    const p0 = d.points(POLICY0);
    const p = d.points(P);
    if (p !== p0) {
      const law = Object.entries(by).find(([key]) => key.startsWith('d.') && d.state(P) !== d.state(POLICY0))?.[1]?.[0];
      drive('dem.score', d.name, ((p - p0) / demMax) * 100, law ? { law: law.law, sub: law.title } : {});
    }
  }
  const since = prevSnap?.date ?? addYears(s.date, -1);
  const scandals = s.log.filter((l) => l.kind === 'scandal' && l.date >= since).length;
  const defeats = s.bills.filter((b) => b.govDefeat && (b.houseVoteDate ?? '') >= since).length;
  const govBloc: PollBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  const oppBloc: PollBloc = govBloc === 'ALP' ? 'COAL' : 'ALP';
  const intLaws = (P['d.truth'] ? 3 : 0) + (2 - P['d.donations']) * 1.5;
  const trustBase = (x: number) => x - scandals * 1.2 - defeats * 0.6 + intLaws;
  v['dem.scandals'] = scandals;
  v['dem.sat'] = r1(clamp(trustBase(66) + (v['dem.score'] - 84) * 0.3 + (e.growth - 2) * 0.8 - (e.unemployment - 4.2) * 1.2, 20, 92));
  v['dem.trustParl'] = r1(clamp(trustBase(36), 8, 80));
  v['dem.trustPol'] = r1(clamp(trustBase(24), 5, 70));
  v['dem.corrupt'] = r1(clamp(58 + scandals * 2 - intLaws * 0.8, 15, 95));
  for (const key of ['dem.sat', 'dem.trustParl', 'dem.trustPol']) {
    if (scandals) drive(key, `${scandals} political scandal${scandals > 1 ? 's' : ''} this year`, -scandals * 1.2);
    if (defeats) drive(key, 'Government losing votes on the floor', -defeats * 0.6);
    if (intLaws) drive(key, 'Integrity laws (truth in advertising, donations)', intLaws);
  }
  drive('dem.sat', 'The economy', (e.growth - 2) * 0.8 - (e.unemployment - 4.2) * 1.2);
  if (scandals) drive('dem.corrupt', 'Political scandals', scandals * 2);
  if (intLaws) drive('dem.corrupt', 'Integrity laws', -intLaws * 0.8);
  drive('dem.corrupt', 'National Anti-Corruption Commission', -4);
  const AGES: [string, number][] = [['young', -8], ['middle', -2], ['older', 6]];
  for (const [a, d] of AGES) {
    v['dem.sat.' + a] = r1(clamp(v['dem.sat'] + d, 5, 98));
    v['dem.trustParl.' + a] = r1(clamp(v['dem.trustParl'] + d * 0.6, 3, 95));
  }
  const partyAdj: Record<string, number> = { [govBloc]: 12, [oppBloc]: -8, GRN: -6, ONP: -18, OTH: -10 };
  for (const b of BLOCS) {
    v['dem.sat.' + b.id] = r1(clamp(v['dem.sat'] + (partyAdj[b.id] ?? 0), 5, 98));
    v['dem.trustParl.' + b.id] = r1(clamp(v['dem.trustParl'] + (partyAdj[b.id] ?? 0) * 0.8, 3, 95));
  }
  // elections
  const fed = s.elections.filter((x) => x.kind === 'federal');
  const last = fed[fed.length - 1];
  if (last) {
    const prim = last.primary as Record<string, number>;
    v['el.turnout'] = r1(last.turnout);
    v['el.tpp'] = r1(last.tpp);
    v['el.minor'] = r1(100 - (prim.ALP ?? 0) - (prim.COAL ?? 0));
    v['el.informal'] = r1(5 + (v['el.minor'] - 30) * 0.03 - (P['d.voterId'] ? 0 : 0));
  }
  v['el.enrol'] = r1(97.8 - P['d.voterId'] * 0.4 + (18 - P['d.votingAge']) * 0.2);
  // closing the gap and cohesion
  v['ctg.life'] = r1(8.6 - 0.1 * tYrs - P['h.medicare'] * 0.05 - P['ed.schools'] * 0.03);
  v['ctg.y12'] = r1(68.1 + 0.6 * tYrs + P['ed.schools'] * 0.3);
  v['ctg.employ'] = r1(55.7 + (e0.unemployment - e.unemployment) * 1.2 + 0.4 * tYrs);
  v['ctg.childMort'] = r1(Math.max(1, 3.9 - 0.05 * tYrs));
  v['ctg.incarc'] = v['cr.indig'];
  v.cohesion = r1(clamp(80 - ((nom - 260) / 100) * 0.6 - (pov - 13.4) * 0.5 - (e.unemployment - 4.2) * 0.5 - scandals * 0.3, 50, 95));
  drive('cohesion', 'Pace of migration', -((nom - 260) / 100) * 0.6);
  drive('cohesion', 'Poverty', -(pov - 13.4) * 0.5);
  drive('cohesion', 'Unemployment', -(e.unemployment - 4.2) * 0.5);
  lawDrivers('ctg.life', ['h.medicare', 'ed.schools'], (Q) => -Q['h.medicare'] * 0.05 - Q['ed.schools'] * 0.03);
  lawDrivers('ctg.y12', ['ed.schools'], (Q) => Q['ed.schools'] * 0.3);

  // ---------------------------------------------------------------- law support
  const shares = s.national.primary;
  const blocShare = (id: string) => (id === 'OTH' ? (shares.IND ?? 0) + (shares.OTH ?? 0) : (shares as Record<string, number>)[id] ?? 0);
  for (const law of allLaws(s)) {
    const base = law.supportBase + (law.inForce ? 0.6 * Math.max(0, yrs) : 0) + (law.game ? hashNoise(law.id + s.date) * 2 : 0);
    const raw = BLOCS.map((b) => base + 22 * (0.9 - Math.abs(law.lean.econ - b.econ) - Math.abs(law.lean.social - b.social)));
    const wsumB = BLOCS.reduce((a, b) => a + blocShare(b.id), 0) || 1;
    const avg = BLOCS.reduce((a, b, i) => a + raw[i] * blocShare(b.id), 0) / wsumB;
    const shift = base - avg;
    v['sup.' + law.id] = r1(clamp(base, 3, 97));
    BLOCS.forEach((b, i) => (v[`sup.${law.id}.${b.id}`] = r1(clamp(raw[i] + shift, 2, 98))));
  }

  // ---------------------------------------------------------------- direct effects of laws on services, crime and society
  for (const [key, list] of Object.entries(SOC)) {
    if (key === 'env.emissions' || key === 'env.renew') {
      for (const l of list) drive(key, l.title, l.value, { law: l.law, sub: 'Each year' });
      continue;
    }
    if (v[key] === undefined) continue;
    for (const l of list) {
      v[key] = Math.abs(v[key]) >= 100 ? Math.round(v[key] + l.value) : r2(v[key] + l.value);
      drive(key, l.title, l.value, { law: l.law });
    }
  }
  v['cr.rate'] = ['violent', 'property', 'drug', 'fdv', 'cyber', 'fraud', 'organised'].reduce((a, k) => a + (v['cr.' + k] ?? 0), 0);

  // ---------------------------------------------------------------- approval
  const contrib: Record<string, number> = {
    economy: (e.growth - 2) * 1.2 - Math.max(0, e.inflation - 3) * 1.5 - (e.cashRate - 3.6) * 0.6 + (e.wages - e.inflation) * 0.8,
    employment: -(e.unemployment - 4.3) * 2,
    taxes: -(v['tax.gdp'] - 25.5) * 0.4 + (avgIt / 1000) * 0.6,
    budget: (balPct + 1) * 0.6 - Math.max(0, gross - 40) * 0.1,
    poverty: -(v['pov.rate'] - 13.4) * 0.8,
    housing: -(v['rent.afford'] - 31.3) * 0.3 - ((v['homeless.total'] - 122) / 10) * 0.4 + (v['home.own'] - 66) * 0.3,
    education: ((v['ed.score'] - 520) / 10) * 0.5 + (v['ed.y12'] - 90.6) * 0.3,
    health: (v['h.bulk'] - 78) * 0.12 + (v['h.edOnTime'] - 66) * 0.08,
    crime: -(v['cr.rate'] / 7305 - 1) * 10,
    infrastructure: (v['inf.score'] - 63) * 0.08 - (v['inf.congestion'] / lv(30, 0.04) - 1) * 2,
    environment: (v['env.renew'] - 41) * 0.06 - (v['env.emissions'] - 435) / 10 * 0.08,
    immigration: -(Math.abs(nom - 260) / 50) * 0.3 + 0.5,
    defence: (P.def - 2) * 0.6,
    democracy: (v['dem.trustParl'] - 36) * 0.1,
  };
  let approval = 42;
  for (const [cat, x] of Object.entries(contrib)) {
    v['appr.' + cat] = r2(x);
    approval += x;
  }
  v.approval = r1(clamp(approval, 10, 85));
  for (const [cat, x] of Object.entries(contrib)) drive('approval', cat[0].toUpperCase() + cat.slice(1), x);

  // ---------------------------------------------------------------- a state's (or New Zealand's) own books
  // recorded every year, so the statistics show how each Budget moved them rather than today's books
  if (JUR.state) {
    const f = stateFinances(s);
    v['own.rev'] = r1(f.revenue);
    v['own.spend'] = r1(f.spending);
    v['own.balance'] = r1(f.balance);
    v['own.debt'] = r2(f.debtPct);
    v['own.gsp'] = r1(f.gsp);
    for (const l of f.spendLines) v['own.spend.' + l.id] = r1(l.value);
    for (const l of f.revenueLines) v['own.rev.' + l.id] = r1(l.value);
    for (const [id, lines] of Object.entries(LL.byLaw)) {
      const net = Object.values(lines).reduce((a, x) => a + x, 0);
      if (Math.abs(net) > 0.02) drive('own.balance', titleOf(id), net, { law: id });
      for (const l of f.spendLines) {
        const x = -(lines['spend:' + l.id] ?? 0);
        if (Math.abs(x) > 0.02) drive('own.spend.' + l.id, titleOf(id), x, { law: id });
      }
    }
  }

  // ---------------------------------------------------------------- record the report
  const snap: StatSnapshot = { year: yearOf(s.date), date: s.date, v, d: D };
  // replace a report for the same year (e.g. a reload on the first week)
  st.history = st.history.filter((h) => h.pre || h.year !== snap.year);
  st.history.push(snap);
  if (first) backfill(st, snap);
  // a yearly update moves the polls a little
  if (prev) {
    const dA = v.approval - (prev.approval ?? v.approval);
    const amt = clamp(dA * 0.03, -0.3, 0.3);
    if (Math.abs(amt) > 0.01) {
      pressure(s, govBloc, amt, 'Annual statistics report');
      s.pollDrivers = s.pollDrivers ?? { economy: 0, laws: {} };
      s.pollDrivers.laws['Annual statistics report'] = (s.pollDrivers.laws['Annual statistics report'] ?? 0) + amt;
    }
  }
  return snap;
}

/** share of each tax borne by Australian households (the rest falls on foreign owners) */
const DOMESTIC = (id: string) => (id === 'company' ? 0.7 : id === 'prrt' ? 0.3 : 1);

function hashNoise(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

// ---------------------------------------------------------------- history before the game
const LEVEL_GROWTH: [RegExp, number][] = [
  [/^(pop|pop\.state\.|jobs\.employed|lf\.|ed\.s\.|ed\.uni$|rcp\.|h\.ndisPart|mig\.citizen)/, 0.015],
  [/^(gdp|tax\.rev\.|spend\.|bud\.(rev|spend|nonTax)|states\.|prog\.|conc\.|def\.(spend|army|navy|air|cyber)|inf\.spend|h\.pbsCost|debt\.(interest|grossBn|netBn)|inc\.|pay\.|tax\.avg\.|rent\.median|jobs\.minwage)/, 0.042],
  [/^(wealth\.(total|housing|super|other|median)|housePrice)/, 0.06],
  [/^(h\.ndisCost|spend\.ndis)/, 0.11],
  [/^(cr\.cyber)/, 0.07],
  [/^(cpi\.idx|wage\.idx)/, 0.025],
];

function backfill(st: StatsState, snap: StatSnapshot) {
  const startYear = snap.year;
  const pre: StatSnapshot[] = [];
  for (let y = 2016; y < startYear; y++) pre.push({ year: y, date: `${y}-12-31`, pre: true, v: {} });
  for (const [key, now] of Object.entries(snap.v)) {
    const hist = HIST[key];
    const g = LEVEL_GROWTH.find(([re]) => re.test(key))?.[1];
    for (const p of pre) {
      const back = startYear - p.year;
      let val: number;
      if (hist) {
        const i = HIST_YEARS.indexOf(p.year);
        if (i >= 0) val = hist[i];
        else {
          // years between the record and the game start: ease from the last record to now
          const lastY = HIST_YEARS[HIST_YEARS.length - 1];
          const t = (p.year - lastY) / (startYear - lastY);
          val = hist[hist.length - 1] + (now - hist[hist.length - 1]) * t;
        }
      } else if (key.startsWith('set.') || key.startsWith('dem.p.') || key.startsWith('appr.') || key === 'approval' || ['bud.rating', 'mig.whm', 'mig.offshore', 'h.coverage', 'housing.target', 'mig.regional', 'ue.seasonal'].includes(key)) val = now;
      else if (g !== undefined) val = now / Math.pow(1 + g, back);
      else val = now * (1 + hashNoise(key + p.year) * 0.025 * Math.min(1, back / 3)) + hashNoise(p.year + key) * 0.15 * Math.min(1, back / 3) * (Math.abs(now) < 20 ? 1 : 0);
      p.v[key] = Math.abs(val) >= 100 ? Math.round(val) : r2(val);
    }
  }
  // keep a few derived series consistent with the recorded history
  let gdp = snap.v.gdp;
  for (let i = pre.length - 1; i >= 0; i--) {
    const nextYear = i === pre.length - 1 ? snap.v : pre[i + 1].v;
    gdp = gdp / (1 + ((nextYear.growth ?? 2) + (nextYear.inflation ?? 2.5)) / 100);
    const p = pre[i].v;
    p.gdp = Math.round(gdp);
    p['gdp.pc'] = Math.round((gdp * 1e9) / (p.pop * 1e6));
    p['tax.gdp'] = r1((p['tax.total'] / gdp) * 100);
    p['debt.pp'] = Math.round(((p['debt.gross'] / 100) * gdp * 1e9) / (p.pop * 1e6));
    p['bud.balance'] = r1((p['bud.balancePct'] / 100) * gdp);
    p['wages.real'] = r2(p.wages - p.inflation);
    p.mortgage = r2(p.cashRate + 2.25);
    p['debt.net'] = p['debt.net'] ?? r1(p['debt.gross'] - 13.2);
  }
  st.history = [...pre, ...st.history];
}

// ---------------------------------------------------------------- the laws register
export interface LawEntry {
  id: string;
  name: string;
  portfolio: string;
  status: 'inForce' | 'notInForce' | 'repealed' | 'before';
  year?: number;
  by: string;
  what: string;
  settings: string[];
  cost: number;
  effects: string[];
  lean: { econ: number; social: number };
  supportBase: number;
  inForce: boolean;
  game?: Bill;
  starting?: StartingLaw;
  area?: string;
}

const AREA_EFFECTS: Record<string, string[]> = {
  incomeTax: ['tax.rev.income', 'inc.post.d5', 'tax.eff.d5'], companyTax: ['tax.rev.company', 'biz.score', 'gdp.inv'], gst: ['tax.rev.gst', 'inflation'],
  health: ['h.bulk', 'h.edOnTime', 'h.elective'], education: ['ed.score', 'ed.y12', 'jobs.skilled'], welfare: ['pov.rate', 'pov.child', 'pov.retiree'],
  infrastructure: ['inf.score', 'inf.congestion'], environment: ['env.emissions', 'env.renew', 'inf.power'], housing: ['housing.supply', 'home.own', 'homeless.total'],
  industrial: ['jobs.minwage', 'wages', 'biz.score'], defence: ['def.ready', 'def.pct'], childcare: ['jobs.partic', 'cpi.p.childcare'],
  levies: ['tax.rev.medicare', 'h.private'], investment: ['tax.rev.cgt', 'tax.rev.super', 'wealth.top10'], excise: ['tax.rev.fuel', 'inflation'],
  immigration: ['mig.nom', 'pop.growth', 'rent.afford'], justice: ['cr.rate', 'cr.incarc'], integrity: ['dem.score', 'dem.trustParl'],
};

export function allLaws(s: GameState): LawEntry[] {
  const P = policyNow(s).P;
  const out: LawEntry[] = [];
  for (const l of STARTING_LAWS) {
    let status: LawEntry['status'] = l.status ?? 'inForce';
    if (l.repealedWhen && P[l.repealedWhen.key] === l.repealedWhen.value) status = 'repealed';
    if (l.inForceWhen && P[l.inForceWhen.key] >= l.inForceWhen.value) status = 'inForce';
    out.push({
      id: 'sl:' + l.id, name: l.name, portfolio: l.portfolio, status, year: l.year || undefined, by: l.by, what: l.what, settings: l.settings ?? [], cost: l.cost,
      effects: l.effects, lean: l.lean, supportBase: l.support, inForce: status === 'inForce', starting: l, area: l.area,
    });
  }
  for (const b of s.bills) {
    if (!b.area || b.stage === 'lapsed') continue;
    const status: LawEntry['status'] = b.stage === 'assent' ? 'inForce' : b.stage === 'defeated' ? 'notInForce' : 'before';
    const settings: string[] = [];
    const effects: string[] = [];
    for (const leaf of leaves(b.area, b.provisions ?? {})) {
      const items = fxItems(leaf.area, leaf.prov);
      if (items) {
        for (const it of items) {
          settings.push(...Object.keys(it.fx.set ?? {}));
          effects.push(...Object.keys(it.fx.x ?? {}));
        }
      } else {
        const map = SETTING_MAP[leaf.area.id] ?? {};
        settings.push(...Object.entries(map).flatMap(([pid, m]) => (leaf.prov[pid] !== undefined ? provKeys(m, leaf.prov) : [])));
        effects.push(...(AREA_EFFECTS[leaf.area.id] ?? []));
      }
    }
    if (b.effect && Math.abs(b.effect.growth) > 0.01) effects.push('growth');
    if (b.effect && Math.abs(b.effect.unemployment) > 0.005) effects.push('unemployment');
    if (b.effect && Math.abs(b.effect.inflation) > 0.01) effects.push('inflation');
    effects.push('bud.balance');
    const pop = b.effect ? Object.values(b.effect.groups).reduce((a, x) => a + (x ?? 0), 0) : 0;
    out.push({
      id: b.id, name: b.title, portfolio: portfolioOf(b.area), status, year: yearOf(b.assentDate ?? b.introduced), by: s.parties[b.party]?.short ?? b.party, what: b.effect?.goal ?? b.purpose,
      settings: [...new Set(settings)], cost: b.effect?.annual ?? 0, effects: [...new Set(effects)].slice(0, 10), lean: b.effect?.lean ?? { econ: 0, social: 0 }, supportBase: clamp(52 + pop * 2, 20, 85),
      inForce: status === 'inForce', game: b, area: b.area,
    });
  }
  return out;
}

export function portfolioOf(area?: string) {
  const lead = leaves(area, {})[0]?.area;
  return (area && AREA_PORTFOLIO[area]) || (lead && (AREA_PORTFOLIO[lead.id] ?? lead.category)) || 'Tax';
}

export function latestReport(s: GameState) {
  return s.stats ? [...s.stats.history].reverse().find((h) => !h.pre) : undefined;
}
