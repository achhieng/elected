// The federal Budget, delivered on the second Tuesday in May. The Treasurer sets tax rates
// and program spending for the year ahead and can fund specific new policies. The Budget is
// a government bill like any other: it is costed, whipped, amended by the opposition and
// voted on in both houses, and once law it flows into the economy, the statistics and the mood.
import { approvalHit } from './helpers';
import { nationAdj } from './decisions';
import type { JurId } from './jur';
import { BUDGET_FIXED_PARTS, BUDGET_PROGRAMS_AREA, budgetParts, BUDGET_SPEND_AREA, BUDGET_TAX_AREAS, CATEGORIES, POLICY_AREAS, SPEND_PORTFOLIOS, aiProvisions, areaOf, costBill, neutralProvisions, packageId, spendBase, type PolicyArea } from '../data/policies';
import { pack } from '../data/statePack';
import { JUR, debtComfort } from './jur';
import { CATALOGUE } from '../data/catalogue';
import { PORTFOLIOS } from '../data/australia';
import { addDays, fmtDate } from './setup';
import { clamp, inGovernment, inParliament, msg, news, player, pressure } from './helpers';
import { fullName, addHistory } from './people';
import { aiAmendment, makeBill } from './legislation';
import { aiReview, applyReview, objectionsTo, reactToBill } from './budgetPolitics';
import { billLines, latestReport, lawLines, policyNow } from './stats';
import { budgetReport, laws } from './economy';
import { labourForce } from './fiscal';
import type { Bill, BudgetDraft, GameState } from './types';
import type { Rng } from './rng';

export let BUDGET_TITLE = 'Appropriation and Budget Measures Bill';

/** Which issue each spending portfolio speaks to. */
export const SPEND_ISSUE: Record<string, string> = {
  social: 'welfare', health: 'health', ndis: 'welfare', education: 'education', defence: 'defence',
  infrastructure: 'transport', environment: 'climate', housing: 'housing', justice: 'crime', other: 'economy',
  transport: 'transport', regional: 'economy',
};

/** The departments shown as tabs on the Budget screen. */
export const BUDGET_TABS: { id: string; name: string; icon: string; spend?: string; taxes?: string[]; cats: string[] }[] = [
  { id: 'treasury', name: 'Taxes And Treasury', icon: '💵', taxes: BUDGET_TAX_AREAS, cats: ['Tax'] },
  { id: 'social', name: 'Social Services', icon: '🤝', spend: 'social', cats: ['Social Services', 'Employment and Workplace'] },
  { id: 'health', name: 'Health And Aged Care', icon: '🏥', spend: 'health', cats: ['Health'] },
  { id: 'ndis', name: 'Disability (NDIS)', icon: '♿', spend: 'ndis', cats: [] },
  { id: 'education', name: 'Education', icon: '🎓', spend: 'education', cats: ['Education'] },
  { id: 'housing', name: 'Housing', icon: '🏠', spend: 'housing', cats: ['Housing'] },
  { id: 'defence', name: 'Defence', icon: '🛡️', spend: 'defence', cats: ['Defence'] },
  { id: 'infrastructure', name: 'Infrastructure And Transport', icon: '🚆', spend: 'infrastructure', cats: ['Infrastructure', 'Communications and Arts'] },
  { id: 'environment', name: 'Environment And Energy', icon: '🌏', spend: 'environment', cats: ['Environment and Energy'] },
  { id: 'justice', name: 'Justice And Home Affairs', icon: '⚖️', spend: 'justice', cats: ['Justice and Policing', 'Immigration'] },
  { id: 'other', name: 'Industry, Regions And Other', icon: '🏭', spend: 'other', cats: ['Economy and Industry', 'Agriculture and Regions', 'Indigenous Affairs', 'Democracy and Integrity'] },
];
const FED_TABS = [...BUDGET_TABS];
const NSW_TABS: typeof BUDGET_TABS = [
  { id: 'treasury', name: 'Taxes And Treasury', icon: '💵', taxes: BUDGET_TAX_AREAS, cats: ['Tax', 'Gaming and Racing'] },
  { id: 'health', name: 'Health', icon: '🏥', spend: 'health', cats: ['Health'] },
  { id: 'education', name: 'Education And Skills', icon: '🎓', spend: 'education', cats: ['Education and Skills'] },
  { id: 'transport', name: 'Transport And Roads', icon: '🚆', spend: 'transport', cats: ['Transport and Roads'] },
  { id: 'justice', name: 'Police And Justice', icon: '⚖️', spend: 'justice', cats: ['Police and Justice'] },
  { id: 'social', name: 'Families And Communities', icon: '🤝', spend: 'social', cats: ['Families and Communities', 'Aboriginal Affairs'] },
  { id: 'housing', name: 'Housing And Planning', icon: '🏠', spend: 'housing', cats: ['Housing and Planning'] },
  { id: 'environment', name: 'Energy And Environment', icon: '🌏', spend: 'environment', cats: ['Energy and Environment'] },
  { id: 'regional', name: 'Regional NSW', icon: '🌾', spend: 'regional', cats: ['Regional NSW', 'Regional Victoria', 'Regional Queensland', 'Regional WA', 'Regional SA', 'Regional Tasmania', 'City Services', 'The Bush'] },
  { id: 'other', name: 'Premier, Cabinet And Other', icon: '🏛️', spend: 'other', cats: ['Workplace and Public Sector', 'Democracy and Integrity'] },
];
/** Swap the Budget between the Commonwealth and NSW. */
export function setBudgetJurisdiction(id: JurId) {
  const regional = id === 'vic' ? 'Regional Victoria' : id === 'qld' ? 'Regional Queensland' : id !== 'federal' ? pack(id).regionalName : undefined;
  const tabs = regional ? NSW_TABS.map((t) => (t.id === 'regional' ? { ...t, name: regional } : t)) : NSW_TABS;
  BUDGET_TABS.splice(0, BUDGET_TABS.length, ...(id !== 'federal' ? tabs : FED_TABS));
  BUDGET_TITLE = id !== 'federal' ? 'Appropriation Bill' : 'Appropriation and Budget Measures Bill';
}

/** The state's books: revenue and spending this year, from the 2025–26 Budget plus every law in force. */
export function stateFinances(s: GameState) {
  const yrs = (new Date(s.date).getTime() - new Date(JUR.vic ? '2024-07-01' : JUR.id === 'sa' ? '2026-07-01' : '2025-07-01').getTime()) / (365.25 * 864e5);
  const e = s.national.economy;
  const LL = lawLines(s).lines;
  // payroll and income tax are paid on wages: they rise and fall with the number of people in work
  const lf = labourForce();
  const employed = lf * (1 - e.unemployment / 100);
  const jobsRatio = employed / Math.max(1, e.emp0 ?? employed);
  const revenueLines = pack().revenue.map((r) => {
    const grow = r.id === 'duty' ? 1.05 + (3.85 - e.cashRate) * 0.01 : r.id === 'royalties' ? 0.98 : r.id === 'gst' || r.id === 'grants' ? 1.045 : 1.04 + (e.wages - 3.3) * 0.004;
    const law = LL['tax:' + r.id] ?? 0;
    const trend = r.base * Math.pow(grow, Math.max(0, yrs));
    if (r.id === 'payroll' || r.id === 'income') {
      const jobs = trend * (jobsRatio - 1);
      return { ...r, value: trend + jobs + law, law, jobs };
    }
    return { ...r, value: trend + law, law, jobs: undefined as number | undefined };
  });
  const spendLines = pack().portfolios.map((p) => {
    const law = -(LL['spend:' + p.id] ?? 0);
    const grow = p.id === 'interest' ? 1.06 : p.id === 'health' ? 1.055 : 1.042;
    return { ...p, value: p.base * Math.pow(grow, Math.max(0, yrs)) + law, law };
  });
  // laws that raise or spend on lines the state's books don't list (new taxes, a wealth fund,
  // public energy) get lines of their own
  const knownRev = new Set(revenueLines.map((r) => 'tax:' + r.id));
  const knownSpend = new Set(spendLines.map((r) => 'spend:' + r.id));
  const newRev = Object.entries(LL).filter(([k]) => k.startsWith('tax:') && !knownRev.has(k)).reduce((a, [, v]) => a + v, 0);
  const fundDraw = e.swf?.draw ?? 0;
  if (Math.abs(newRev) > 0.001) revenueLines.push({ id: 'newTaxes', name: 'New taxes and levies', base: 0, info: 'Revenue from taxes and levies legislated since the last election.', value: newRev, law: newRev, jobs: undefined });
  if (fundDraw > 0.001) revenueLines.push({ id: 'fundEarnings', name: 'Wealth fund earnings', base: 0, info: 'The share of the wealth fund’s returns paid into the Budget.', value: fundDraw, law: 0, jobs: undefined });
  const fundIn = -Object.entries(LL).filter(([k]) => k === 'spend:swf' || k === 'spend:energy').reduce((a, [, v]) => a + v, 0);
  const newSpend = -Object.entries(LL).filter(([k]) => k.startsWith('spend:') && !knownSpend.has(k) && k !== 'spend:swf' && k !== 'spend:energy').reduce((a, [, v]) => a + v, 0);
  if (Math.abs(fundIn) > 0.001) spendLines.push({ id: 'fund', name: 'Wealth fund and public energy', base: 0, info: 'Contributions to the wealth fund and investment in publicly owned energy.', value: fundIn, law: fundIn });
  if (Math.abs(newSpend) > 0.001) spendLines.push({ id: 'newPrograms', name: 'Other new programs', base: 0, info: 'Spending on programs outside the usual portfolios.', value: newSpend, law: newSpend });
  // focuses, decisions, events and projects with money attached, and interest on any cash reserves
  const adj = nationAdj(s);
  if (adj.revenue > 0.0005 || adj.revenue < -0.0005) revenueLines.push({ id: 'focusRev', name: 'Focuses, decisions and events', base: 0, info: 'Revenue from state focuses, decisions and events in force.', value: adj.revenue, law: 0, jobs: undefined });
  if (adj.spending > 0.0005 || adj.spending < -0.0005) spendLines.push({ id: 'focusSpend', name: 'Focuses, decisions and projects', base: 0, info: 'Spending on state focuses, decisions and projects under construction.', value: adj.spending, law: 0 });
  const resInt = ((e.reserves ?? 0) * Math.max(0.1, e.cashRate)) / 100;
  if (resInt > 0.0005) revenueLines.push({ id: 'reservesInt', name: 'Interest on cash reserves', base: 0, info: 'The cash rate earned on reserves built from surpluses.', value: resInt, law: 0, jobs: undefined });
  const revenue = revenueLines.reduce((a, r) => a + r.value, 0);
  const spending = spendLines.reduce((a, r) => a + r.value, 0);
  const gsp = JUR.gdp * Math.pow(1.05, Math.max(0, yrs));
  return { revenue, spending, balance: revenue - spending, gsp, revenueLines, spendLines, debtPct: e.debt ?? pack().debtPct };
}

/** Catalogue policies that belong under a Budget tab. */
export function tabPolicies(tabId: string): PolicyArea[] {
  const tab = BUDGET_TABS.find((t) => t.id === tabId);
  if (!tab) return [];
  return POLICY_AREAS.filter((a) => a.kind === 'catalogue' && tab.cats.includes(a.category ?? ''));
}

export function budgetAreaId(picks: string[]) {
  return packageId([...budgetParts(), ...picks.filter((p) => !BUDGET_TAX_AREAS.includes(p) && !BUDGET_FIXED_PARTS.includes(p))]);
}

/** A complete set of package provisions for a draft: the law as it stands, with the draft's changes on top. */
export function budgetProvisions(d: Pick<BudgetDraft, 'prov' | 'picks'>) {
  const out: Record<string, number> = { start: 0, phase: 1 };
  for (const cid of [...budgetParts(), ...d.picks.filter((p) => !BUDGET_FIXED_PARTS.includes(p))]) {
    const a = areaOf(cid);
    if (!a) continue;
    const n = neutralProvisions(a);
    for (const p of a.provisions) out[`${cid}.${p.id}`] = d.prov[`${cid}.${p.id}`] ?? n[p.id] ?? 0;
  }
  return out;
}

export function emptyDraft(s: GameState): BudgetDraft {
  const year = new Date(s.date).getUTCFullYear();
  return { year, prov: {}, picks: [], due: addDays(s.date, 7) };
}

/** What the governing party would put in its Budget. */
export function aiBudget(s: GameState, rng: Rng, party: string): BudgetDraft {
  const d = emptyDraft(s);
  const p = s.parties[party] ?? s.parties.ALP;
  const e = s.national.economy;
  const left = clamp(-p.econ / 10, -1, 1); // +1 = left
  const debt = e.debt ?? 34;
  const tight = JUR.state ? e.budget < -0.6 || debt > debtComfort() + 5 : e.budget < -2 || debt > 45;
  const loose = JUR.state ? e.budget > 0.2 && debt < debtComfort() - 2 : e.budget > 0.5 && debt < 35;
  const preElection = (new Date(s.electionDate).getTime() - new Date(s.date).getTime()) / 864e5 < 420;
  // program spending: the left spends more, the right less; priorities follow the party's issues
  for (const id of SPEND_PORTFOLIOS) {
    const issue = SPEND_ISSUE[id];
    let v = left * 2.5 + (p.issues[issue] ?? 0) * 3 + (tight ? -2 : loose ? 1 : 0) + rng.normal(0, 1.2);
    if (id === 'defence') v = (p.econ > 0 ? 2 : 0.5) + rng.normal(0, 1);
    if (id === 'other') v = (tight ? -3 : -1) + rng.normal(0, 1);
    if (JUR.state) v *= 0.45; // state budgets move in smaller steps
    d.prov['budgetSpend.sp.' + id] = Math.round(clamp(v, -8, 10));
  }
  if (JUR.state) {
    // state taxes: first home buyers before an election, payroll or land tax when the books are tight
    if (preElection && !tight) d.prov['transferDuty.fhb'] = left > 0 ? 50 : 100;
    if (tight) {
      if (left > 0.2) d.prov['landTax.foreign'] = 1;
      else d.prov['motorTax.ev'] = 1;
      if (left > 0.4) d.prov['gamblingTax.pokies'] = 2;
    }
    if (!tight && p.econ > 3 && rng.chance(0.5)) d.prov['payrollTax.threshold'] = 200;
  }
  // tax: a sweetener before an election, repair when the books are in trouble
  if (JUR.state) {
    /* state taxes set above */
  } else if (preElection && !tight) {
    if (left > 0) d.prov['incomeTax.lito'] = 200;
    else d.prov['incomeTax.low'] = -0.5;
    d.prov['incomeTax.threshold'] = 1000;
  }
  if (tight && !JUR.state) {
    if (left > 0.2) {
      d.prov['incomeTax.top'] = 1;
      d.prov['excise.tobacco'] = 5;
    } else d.prov['excise.fuel'] = 2;
  }
  if (!tight && p.econ > 3 && !JUR.state && rng.chance(0.5)) d.prov['companyTax.rate'] = -1;
  // program by program: the left favours skills and homelessness, the right trims aid and consultants;
  // a government with money to spare may start banking it in a wealth fund
  const progs = new Set(BUDGET_PROGRAMS_AREA.provisions.map((p) => p.id));
  const setProg = (key: string, v: number) => progs.has(key) && (d.prov['budgetPrograms.' + key] = Math.round(v));
  if (left > 0.1) {
    setProg('pg.education.tafe', 5 + rng.next() * 15);
    setProg('pg.housing.homeless', 5 + rng.next() * 15);
  } else if (left < -0.1) {
    if (tight || rng.chance(0.5)) setProg('pg.other.aid', -(5 + rng.next() * 15));
    setProg('pg.other.consultants', -(10 + rng.next() * 20));
    // a government with the books in trouble goes after the public service and welfare
    if (tight && rng.chance(0.6)) {
      for (const k of ['pg.other.aps', 'pg.other.publicService']) setProg(k, -(4 + rng.next() * 10));
      if (rng.chance(0.5)) setProg('pg.social.jobseeker', -(4 + rng.next() * 8));
    }
  }
  if (loose && rng.chance(0.2)) d.prov['wealthFund.swf.annual'] = Math.round((1 + rng.next() * 4) * 2) / 2;
  // one or two signature measures from the party's priorities
  const ranked = CATALOGUE.map((c) => ({ c, w: (p.issues[c.issue] ?? 0) + (s.national.salience[c.issue] ?? 4) / 10 + rng.next() * 0.6 }))
    .filter((x) => x.c.cat !== 'Tax')
    .sort((a, b) => b.w - a.w);
  for (const { c } of ranked.slice(0, rng.chance(0.5) ? 2 : 1)) {
    const area = areaOf(c.id);
    if (!area) continue;
    const want = aiProvisions(area, p.econ, () => rng.normal(0, 1), p.social);
    d.picks.push(c.id);
    for (const pr of area.provisions) d.prov[`${c.id}.${pr.id}`] = want[pr.id];
  }
  return d;
}

/** The Budget's numbers: what it does to each line, the economy and the bottom line. */
export function budgetOutlook(s: GameState, d: Pick<BudgetDraft, 'prov' | 'picks'>) {
  const areaId = budgetAreaId(d.picks);
  const area = areaOf(areaId)!;
  const prov = budgetProvisions(d);
  const c = costBill(area, prov);
  const lines = billLines(areaId, prov, c.effect.annual);
  const rep = latestReport(s);
  const v = rep?.v ?? {};
  const st = JUR.state ? stateFinances(s) : undefined;
  // the federal figures come from the last statistics, plus the laws that have taken effect since
  const dl = st ? {} : lawDeltaSince(s, rep?.date);
  const dTax = Object.entries(dl).filter(([k]) => k.startsWith('tax:')).reduce((a, [, x]) => a + x, 0);
  const dSpend = -Object.entries(dl).filter(([k]) => !k.startsWith('tax:')).reduce((a, [, x]) => a + x, 0);
  // projects and decisions from the political screen
  const adj = nationAdj(s);
  // the state books already carry focuses, decisions and projects as lines of their own
  const revenue = st ? st.revenue : (v['bud.rev'] ?? 700) + dTax + adj.revenue;
  const spending = st ? st.spending : (v['bud.spend'] ?? 720) + dSpend + adj.spending;
  const gdp = st ? st.gsp : v.gdp ?? 2650;
  const taxDelta = Object.entries(lines).filter(([k]) => k.startsWith('tax:')).reduce((a, [, x]) => a + x, 0);
  const spendDelta = -Object.entries(lines).filter(([k]) => !k.startsWith('tax:')).reduce((a, [, x]) => a + x, 0);
  const balanceNow = revenue - spending;
  const balance = balanceNow + c.effect.annual;
  const debtPct = s.national.economy.debt ?? (JUR.state ? pack().debtPct : 34);
  // interest on the debt ($bn a year), at about the cash rate plus a margin
  const interest = (debtPct / 100) * gdp * ((s.national.economy.cashRate + 1.2) / 100);
  const debtBn = (debtPct / 100) * gdp;
  return {
    interest,
    debtBn,
    yearsToClear: balance > 0 ? debtBn / balance : undefined,
    areaId,
    prov,
    costing: c,
    lines,
    revenue,
    spending,
    newRevenue: revenue + taxDelta,
    newSpending: spending + spendDelta,
    taxDelta,
    spendDelta,
    balanceNow,
    balance,
    balancePct: (balance / gdp) * 100,
    debtPct,
    debtNext: debtPct - (balance / gdp) * 100 - debtPct * 0.05,
    gdp,
  };
}

/** Rates and settings in force now, for the Budget screen. */
export function taxSettings(s: GameState) {
  return policyNow(s).P;
}

/** Only the head of government, the Treasurer or the Finance Minister writes the Budget. */
export function budgetDecider(s: GameState) {
  const me = player(s);
  if (!inGovernment(s, me.party) || !inParliament(s)) return false;
  return s.government.pmId === me.id || me.portfolio === 'Treasury' || me.portfolio === 'Finance';
}

const LINE_NAME: Record<string, string> = { 'spend:ndis': 'NDIS', 'spend:social': 'Social Services', 'spend:other': 'Other Programs', 'spend:defence': 'Defence', 'spend:infra': 'Infrastructure' };
function lineName(k: string) {
  if (LINE_NAME[k]) return LINE_NAME[k];
  const [kind, raw] = k.split(':');
  const w = (raw ?? k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
  return kind === 'tax' ? (/tax/i.test(w) ? w : `${w} Tax`) : w;
}

/** The headline changes in a Budget, largest first: one line each, for the Budget-night summary. */
export function budgetHighlights(out: ReturnType<typeof budgetOutlook>, n = 5) {
  return Object.entries(out.lines)
    .filter(([, x]) => Math.abs(x) >= 0.2)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, n)
    .map(([k, x]) => {
      const tax = k.startsWith('tax:');
      // a tax line is revenue; a spending line is its cost to the bottom line
      const amt = tax ? x : -x;
      return `${lineName(k)}: ${amt >= 0 ? '+' : '−'}$${Math.abs(amt).toFixed(1)}bn${tax ? (amt >= 0 ? ' raised' : ' tax relief') : amt >= 0 ? ' more spending' : ' cut'}`;
    });
}

const LINE_ICON: Record<string, string> = { health: 'hospital', ndis: 'hands', social: 'family', welfare: 'family', education: 'cap', defence: 'shield', infra: 'road', infrastructure: 'road', housing: 'house', climate: 'leaf', environment: 'leaf', energy: 'bolt', police: 'police', justice: 'scale', other: 'star', income: 'coin', company: 'tower', gst: 'coin', fuel: 'bolt', excise: 'paper', super: 'bank', property: 'house' };
/** The biggest changes as rows for the Budget Night card: name, symbol, and revenue or spending change. */
export function budgetCardLines(out: ReturnType<typeof budgetOutlook>, n = 5) {
  return Object.entries(out.lines)
    .filter(([, x]) => Math.abs(x) >= 0.2)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, n)
    .map(([k, x]) => {
      const tax = k.startsWith('tax:');
      const raw = (k.split(':')[1] ?? k).toLowerCase();
      return { label: lineName(k), icon: LINE_ICON[raw] ?? (tax ? 'coin' : 'bank'), amt: Math.round((tax ? x : -x) * 10) / 10, tax };
    });
}

/** Bring the Budget down: it becomes a government bill and goes to a vote at the end of the month. */
export function deliverBudget(s: GameState, rng: Rng, d: BudgetDraft, byPlayer: boolean): Bill | undefined {
  const me = player(s);
  const out = budgetOutlook(s, d);
  const area = areaOf(out.areaId);
  if (!area) return;
  const treasurerId = s.government.ministry.find((m) => m.role === 'Treasury')?.personId;
  const sponsor = s.people[treasurerId ?? ''] ?? s.people[s.government.pmId] ?? me;
  const b = makeBill(s, area, out.prov, byPlayer ? me : sponsor, { title: BUDGET_TITLE, government: true, playerBill: byPlayer && sponsor.id === me.id });
  b.budget = true;
  b.category = 'Budget';
  b.track = 'fast';
  b.purpose = `The ${d.year}–${String((d.year + 1) % 100).padStart(2, '0')} Budget: ${out.costing.effect.goal.toLowerCase()}`;
  if (byPlayer) b.champion = me.id;
  b.history.push({ date: s.date, text: `Budget delivered by ${fullName(byPlayer ? me : sponsor)}` });
  d.delivered = s.date;
  s.budgetDraft = d;
  s.flags.budgetDue = false;
  // the government's own side and its partners have their say before it goes in
  if (byPlayer && d.review) applyReview(s, b, objectionsTo(s, b.area, b.provisions ?? {}), d.review);
  else if (!byPlayer) aiReview(s, rng, b);
  // the opposition goes after the Budget's weak points
  aiAmendment(s, rng, b, { opposition: true, force: true });
  if (rng.chance(0.6)) aiAmendment(s, rng, b, { opposition: true, force: true });
  if (rng.chance(0.4)) aiAmendment(s, rng, b, { force: true });
  // the Budget-night reaction: unions, business and the rest, voters, and whether the books look responsible
  const fiscal = clamp(out.balancePct + 1, -3, 2) * 0.06;
  const govBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  const night = reactToBill(s, rng, b, { budget: true });
  const react = clamp((night?.swing ?? 0) + fiscal, -1.6, 1.2);
  pressure(s, govBloc, fiscal, 'Budget night');
  // a surplus goes to paying down debt, and voters like a government that pays its way
  if (out.balance > 0) {
    const pay = clamp(0.08 + out.balancePct * 0.12, 0.08, 0.45);
    pressure(s, govBloc, pay, 'Paying down debt');
    approvalHit(s, 'pm', pay * 4);
    news(s, { outlet: 'The Australian', headline: `$${out.balance.toFixed(1)}bn surplus to pay down debt, ${out.debtNext.toFixed(1)}% of ${JUR.state ? 'GSP' : 'GDP'} next year`, tone: 'good', about: [b.sponsorId] });
  } else if (out.balancePct < -2) {
    const hit = clamp((-2 - out.balancePct) * 0.08, 0.05, 0.3);
    pressure(s, govBloc, -hit, 'Deficit and debt');
    news(s, { outlet: 'The Australian', headline: `Red ink: $${(-out.balance).toFixed(1)}bn deficit pushes debt to ${out.debtNext.toFixed(1)}%`, tone: 'bad', about: [b.sponsorId] });
  }
  s.pollDrivers = s.pollDrivers ?? { economy: 0, laws: {} };
  s.pollDrivers.laws['Budget night'] = (s.pollDrivers.laws['Budget night'] ?? 0) + react;
  const bal = out.balance;
  news(s, {
    outlet: 'The National Ledger',
    headline: `Budget ${d.year}: ${bal >= 0 ? `$${bal.toFixed(1)}bn surplus` : `$${(-bal).toFixed(1)}bn deficit`} as ${out.spendDelta >= 0 ? `spending rises $${out.spendDelta.toFixed(1)}bn` : `$${(-out.spendDelta).toFixed(1)}bn is cut from spending`}${Math.abs(out.taxDelta) > 0.5 ? ` and taxes ${out.taxDelta > 0 ? 'rise' : 'fall'}` : ''}`,
    tone: react >= 0 ? 'good' : 'bad',
    about: [b.sponsorId],
  });
  budgetReport(s);
  if (byPlayer) {
    s.player.stats.recognition += 8;
    addHistory(me, s.date, `Delivered the ${d.year} Budget`);
  }
  if (!byPlayer) {
    const gov = inGovernment(s, me.party);
    const hi = budgetHighlights(out);
    const fy = `${d.year}–${String((d.year + 1) % 100).padStart(2, '0')}`;
    msg(s, {
      from: s.chiefOfStaffId,
      title: `Budget Night: The ${fy} Budget`,
      body: [`${fullName(sponsor)} has brought down the Budget.${hi.length ? '' : ' Few changes: largely a steady-as-she-goes Budget.'}`].join('\n\n'),
      kind: 'challenge',
      popup: true,
      eventId: 'budgetNight',
      data: {
        budget: {
          fy,
          sponsor: fullName(sponsor),
          balance: Math.round(bal * 10) / 10,
          balancePct: out.balancePct,
          gdp: JUR.state && JUR.id !== 'nz' ? 'GSP' : 'GDP',
          revenue: out.newRevenue,
          taxDelta: out.taxDelta,
          spending: out.newSpending,
          spendDelta: out.spendDelta,
          debtNow: s.national.economy.debt,
          debtNext: out.debtNext,
          lines: budgetCardLines(out),
          gov,
        },
      },
      choices: [{ id: 'ok', label: 'Acknowledge', hint: 'The full Budget is in the Budget screen (F6)' }],
    });
  }
  return b;
}

/** Budget week: the Treasurer drafts the Budget; a government player gets to shape it. */
export function budgetWeekly(s: GameState, rng: Rng) {
  if (s.phase !== 'term') return;
  const d = new Date(s.date + 'T00:00:00Z');
  const year = d.getUTCFullYear();
  const draft = s.budgetDraft;
  // a draft waiting on the player is delivered when it falls due
  if (draft && !draft.delivered && draft.year === year && s.date >= draft.due) {
    const me = player(s);
    deliverBudget(s, rng, draft, !!s.flags.budgetEdited && budgetDecider(s));
    void me;
    if (s.flags.budgetEdited) s.flags.budgetEdited = false;
    else
      msg(s, { from: s.chiefOfStaffId, title: 'The Budget went ahead without you', body: 'The Treasurer delivered the Budget as drafted while you were busy. You can follow it through Parliament from the Parliament tab.', kind: 'info' });
    return;
  }
  if (d.getUTCMonth() !== JUR.budgetMonth || d.getUTCDate() < JUR.budgetDays[0] || d.getUTCDate() > JUR.budgetDays[1]) return;
  if (draft && draft.year === year) return;
  const govParty = s.government.bloc === 'labor' ? 'ALP' : s.government.bloc === 'coalition' ? 'LIB' : s.government.party;
  const next = aiBudget(s, rng, govParty);
  const me = player(s);
  if (budgetDecider(s)) {
    s.budgetDraft = next;
    s.flags.budgetDue = true;
    s.flags.budgetEdited = false;
    msg(s, {
      from: s.chiefOfStaffId,
      title: 'Budget week',
      body: `The Treasury has prepared a draft Budget for ${year}–${String((year + 1) % 100).padStart(2, '0')}. As the minister responsible you can set tax rates, program spending and new policies before it is delivered on ${fmtDate(next.due, { day: 'numeric', month: 'long' })}. Open it from the Parliament tab.`,
      kind: 'action',
      popup: true,
    });
    return;
  }
  deliverBudget(s, rng, next, false);
}

/** Portfolio size now ($bn a year), from the latest statistics. */
export function portfolioSpend(s: GameState, id: string) {
  if (JUR.state) return stateFinances(s).spendLines.find((p) => p.id === id)?.value ?? spendBase(id);
  const rep = latestReport(s);
  const v = rep?.v ?? {};
  // the statistics are compiled once a year: laws that have taken effect since then count now
  return (v['spend.' + id] ?? PORTFOLIOS.find((p) => p.id === id)?.base ?? 0) - (lawDeltaSince(s, rep?.date)['spend:' + id] ?? 0);
}

/** How the laws' budget lines have moved since a date (the last statistics), by line. */
export function lawDeltaSince(s: GameState, date?: string): Record<string, number> {
  if (!date || date >= s.date) return {};
  const now = lawLines(s).lines;
  const then = lawLines(s, date).lines;
  const out: Record<string, number> = {};
  for (const k of new Set([...Object.keys(now), ...Object.keys(then)])) {
    const d = (now[k] ?? 0) - (then[k] ?? 0);
    if (Math.abs(d) > 1e-6) out[k] = d;
  }
  return out;
}

export { BUDGET_SPEND_AREA, CATEGORIES };

// ---------------------------------------------------------------- what earlier Budgets left in force
/** Budget laws in force, oldest first, with what each still does every year. */
export function budgetsInForce(s: GameState) {
  const LL = lawLines(s).byLaw;
  return laws(s)
    .filter((b) => b.budget)
    .sort((a, b) => (a.assentDate ?? '').localeCompare(b.assentDate ?? ''))
    .map((b) => {
      const lines = LL[b.id] ?? {};
      const tax = Object.entries(lines).filter(([k]) => k.startsWith('tax:')).reduce((a, [, v]) => a + v, 0);
      const spend = -Object.entries(lines).filter(([k]) => k.startsWith('spend:') && k !== 'spend:swf' && k !== 'spend:energy').reduce((a, [, v]) => a + v, 0);
      const fund = -((lines['spend:swf'] ?? 0) + (lines['spend:energy'] ?? 0));
      return { id: b.id, title: b.title, assent: b.assentDate!, start: b.startDate!, tax, spend, fund, net: tax - spend - fund, prov: b.provisions ?? {} };
    });
}

/**
 * The settings every Budget in force has set, added together: the standing change to each
 * portfolio and program (% on the original baseline), the wealth fund's yearly contribution and
 * settings, and the revenue measures. These carry on year after year until a Budget changes them.
 */
export function standingSettings(s: GameState): Record<string, number> {
  const out: Record<string, number> = {};
  const SETTINGS = new Set(['wealthFund.swf.mandate', 'wealthFund.swf.draw', 'wealthFund.swf.retailer']);
  for (const b of budgetsInForce(s)) {
    for (const [k, v] of Object.entries(b.prov)) {
      if (!/^(budgetSpend|budgetPrograms|wealthFund|revenueRaising)\./.test(k) || !v) continue;
      // settings (a mandate, a payout rate) are replaced by the latest Budget; flows and changes add up
      out[k] = SETTINGS.has(k) ? v : (out[k] ?? 0) + v;
    }
  }
  return out;
}

/** A saved Budget template: settings a government wants to apply again in a later year. */
export function saveBudgetTemplate(s: GameState, name: string, prov: Record<string, number>, picks: string[]) {
  const list = (s.budgetTemplates = s.budgetTemplates ?? []);
  const clean = Object.fromEntries(Object.entries(prov).filter(([, v]) => v !== 0));
  const existing = list.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());
  if (existing) {
    existing.prov = clean;
    existing.picks = [...picks];
    existing.saved = s.date;
    return existing;
  }
  const t = { id: 'bt' + s.idCounter++, name: name.trim().slice(0, 40) || `Template ${list.length + 1}`, saved: s.date, prov: clean, picks: [...picks] };
  list.push(t);
  return t;
}
