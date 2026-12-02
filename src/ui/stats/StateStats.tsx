// The State level of the statistics site: the player's own state (the state they govern in, or
// the state of their electorate in a federal career), drawn from the national figures.
import { useMemo, useState } from 'react';
import { IconOf } from '../Glyph';
import type { StatSnapshot } from '../../engine/stats';
import { stateFinances } from '../../engine/budget';
import { pack } from '../../data/statePack';
import { JUR } from '../../engine/jur';
import { SEAT_BY_ID } from '../../engine/model';
import { GSP_SHARE, NAT_RENEW_2024, RENEW_2024, STATE_BUDGET, STATE_FULL, STATE_IDS, STATE_RULES, type StateId } from '../../data/stateStats';
import { Ctx, MetricExplorer, StatCard, titleCase, useStats, type StatsCtx } from './ui';
import { defineMeta, fmt, meta } from './meta';

const SECTIONS: { id: string; name: string; icon: string; text: string; keys: string[] }[] = [
  { id: 'economy', name: 'Economy and Jobs', icon: '📈', text: 'Output, jobs, wages and prices in the state.', keys: ['gsp', 'growth', 'gsp.pc', 'unemployment', 'jobs.partic', 'wages', 'inflation', 'inc.median'] },
  { id: 'budget', name: 'State Budget', icon: '💰', text: 'The state government’s own books: what it raises (state taxes, GST and Commonwealth grants), what it spends, and what it owes.', keys: ['bud.balance', 'bud.rev', 'bud.spend', 'debt.net'] },
  { id: 'housing', name: 'Housing', icon: '🏠', text: 'Home prices, rents, ownership and homelessness. Planning, stamp duty and public housing are state responsibilities.', keys: ['housePrice', 'housePriceGrowth', 'rent.median', 'home.own', 'homeless.total', 'housing.supply'] },
  { id: 'health', name: 'Hospitals and Health', icon: '🏥', text: 'Public hospitals and ambulances are run by the states, with Commonwealth funding.', keys: ['h.edOnTime', 'h.elective', 'h.life', 'h.sat'] },
  { id: 'education', name: 'Schools and TAFE', icon: '🎓', text: 'Government schools and TAFE are run by the states.', keys: ['ed.y12', 'ed.score', 'ed.tafeEnrol'] },
  { id: 'crime', name: 'Crime and Justice', icon: '⚖️', text: 'Police, courts and prisons are state services.', keys: ['cr.rate', 'cr.violent', 'cr.property', 'cr.fdv', 'cr.incarc', 'cr.safety'] },
  { id: 'transport', name: 'Transport, Energy and Environment', icon: '🚆', text: 'Roads, public transport, the power grid and the state’s emissions.', keys: ['inf.congestion', 'inf.pt', 'inf.power', 'env.emissions', 'env.renew'] },
  { id: 'population', name: 'Population', icon: '👥', text: 'How many people live in the state, how fast it is growing, and how old it is.', keys: ['pop', 'pop.growth', 'pop.seniors'] },
];
const HEADLINE = ['gsp', 'unemployment', 'bud.balance', 'housePrice', 'rent.median', 'h.edOnTime', 'ed.y12', 'cr.rate', 'inf.pt', 'pop'];

const r1 = (x: number) => Math.round(x * 10) / 10;

/** The state's figures for one year, from that year's national figures. */
const isNation = (st: string) => !STATE_IDS.includes(st as StateId);
const fullOf = (st: string) => STATE_FULL[st as StateId] ?? (st === 'NZ' ? 'New Zealand' : st);
function stateValues(v: Record<string, number>, st: StateId, budget: { rev: number; spend: number; debt: number }, gdpRef: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (isNation(st)) {
    // New Zealand: only its own books are meaningful; the Australian statistics do not apply
    if (v['own.gsp'] !== undefined) out['st.gsp'] = v['own.gsp'];
    if (budget.rev) {
      out['st.bud.rev'] = r1(budget.rev);
      out['st.bud.spend'] = r1(budget.spend);
      out['st.bud.balance'] = r1(budget.rev - budget.spend);
      out['st.debt.net'] = budget.debt;
    }
    return out;
  }
  for (const [k, rule] of Object.entries(STATE_RULES)) {
    const n = v[k];
    if (n === undefined) continue;
    out['st.' + k] = 'add' in rule ? n + rule.add[st] : 'mul' in rule ? n * rule.mul[st] : n * rule.share[st];
  }
  const pop = v['pop.state.' + st];
  if (pop !== undefined) out['st.pop'] = pop;
  if (v.gdp !== undefined) {
    out['st.gsp'] = v.gdp * GSP_SHARE[st];
    if (pop) out['st.gsp.pc'] = (out['st.gsp'] * 1e9) / (pop * 1e6);
    const scale = v.gdp / gdpRef;
    out['st.bud.rev'] = r1(budget.rev * scale);
    out['st.bud.spend'] = r1(budget.spend * scale);
    out['st.bud.balance'] = r1(out['st.bud.rev'] - out['st.bud.spend']);
    out['st.debt.net'] = budget.debt;
  }
  if (v['env.renew'] !== undefined) out['st.env.renew'] = Math.max(0, Math.min(100, RENEW_2024[st] + (v['env.renew'] - NAT_RENEW_2024) * (1 - RENEW_2024[st] / 100) * 1.4));
  return out;
}

/** Labels and explanations for the state figures. */
function defineStateMeta(st: StateId) {
  const name = fullOf(st);
  const note = ` These are the figures for ${name}, drawn from the national figures and the state’s standing against them.`;
  for (const k of Object.keys(STATE_RULES)) {
    const m = meta(k);
    defineMeta('st.' + k, { ...m, info: m.info.replace(/\bAustralia\b/g, name) + note });
  }
  defineMeta('st.pop', { label: 'Population', unit: 'm', info: `Estimated resident population of ${name}.` });
  defineMeta('st.gsp', { label: 'Gross state product', unit: 'bn', better: 'up', info: `The value of everything ${name} produces in a year: the state’s share of national GDP.` });
  defineMeta('st.gsp.pc', { label: 'Output per person', unit: 'aud', better: 'up', info: 'Gross state product divided by the population.' });
  defineMeta('st.env.renew', { label: 'Renewable electricity', unit: 'pct', better: 'up', info: `Share of the electricity generated in ${name} that comes from renewables. It moves with the national transition.` });
  defineMeta('st.bud.rev', { label: 'State revenue', unit: 'bn', info: 'What the state government raises: payroll tax, stamp duty, land tax, royalties, its share of the GST and Commonwealth grants.' });
  defineMeta('st.bud.spend', { label: 'State spending', unit: 'bn', info: 'What the state government spends on hospitals, schools, police, transport and its other services.' });
  defineMeta('st.bud.balance', { label: 'Budget balance', unit: 'bn', better: 'up', info: 'State revenue less spending in the general government sector. Negative is a deficit.' });
  if (JUR.state) for (const p of pack().portfolios) defineMeta('st.spend.' + p.id, { label: `Spending: ${p.name}`, unit: 'bn', info: `${p.info ?? `What the government spends on ${p.name.toLowerCase()}.`} Every Budget in force moves it, year after year.` });
  if (isNation(st)) {
    defineMeta('st.bud.rev', { label: 'Crown revenue', unit: 'bn', info: 'What the government raises: income tax, GST, company tax and other Crown revenue.' });
    defineMeta('st.bud.spend', { label: 'Crown spending', unit: 'bn', info: 'What the government spends across its portfolios, including finance costs.' });
    defineMeta('st.bud.balance', { label: 'Operating balance', unit: 'bn', better: 'up', info: 'Crown revenue less spending. Negative is a deficit. Every Budget in force moves it, year after year.' });
    defineMeta('st.gsp', { label: 'Gross domestic product', unit: 'bn', info: 'The size of the New Zealand economy.' });
  }
  defineMeta('st.debt.net', { label: 'Net debt', unit: 'pct', better: 'down', info: isNation(st) ? 'Net Crown debt as a share of the economy.' : 'State net debt as a share of gross state product.' });
}

/** The state a player's statistics default to: the state they govern, or their electorate's. */
export function homeState(g: StatsCtx['g']): StateId {
  if (JUR.state) return JUR.code as StateId;
  const me = g.people[g.player.personId];
  const st = me?.seatId ? SEAT_BY_ID[me.seatId]?.state : undefined;
  return STATE_IDS.includes(st as StateId) ? (st as StateId) : 'NSW';
}

export function StateStats({ st, setSt }: { st: StateId; setSt: (s: StateId) => void }) {
  const base = useStats();
  const [page, setPage] = useState('overview');
  const own = JUR.state && JUR.code === st;
  const ctx: StatsCtx = useMemo(() => {
    defineStateMeta(st);
    const latestGdp = base.hist[base.hist.length - 1]?.v.gdp ?? 1;
    // the budget of the state the player governs comes from the game's own books
    let budget = STATE_BUDGET[st] ?? { rev: 0, spend: 0, debt: 0 };
    if (own) {
      const f = stateFinances(base.g);
      budget = { rev: f.revenue, spend: f.spending, debt: f.debtPct };
    }
    const ref = own ? latestGdp : (base.hist.find((h) => h.year === 2025)?.v.gdp ?? latestGdp);
    // the player's own state: each year's books as they stood that year (from its statistics), so every Budget's mark shows
    const hist: StatSnapshot[] = base.hist.map((h) => {
      const yb = own && h.v['own.rev'] !== undefined ? { rev: h.v['own.rev'], spend: h.v['own.spend'], debt: h.v['own.debt'] } : budget;
      const out = stateValues(h.v, st, yb, own && h.v['own.rev'] !== undefined ? h.v.gdp : ref);
      if (own) for (const [k, x] of Object.entries(h.v)) if (k.startsWith('own.spend.') || k.startsWith('own.rev.')) out['st.' + k.slice(4)] = x;
      return { ...h, v: out, d: own && h.d ? { 'st.bud.balance': h.d['own.balance'] ?? [], ...Object.fromEntries(Object.entries(h.d).filter(([k]) => k.startsWith('own.spend.')).map(([k, x]) => ['st.' + k.slice(4), x])) } : undefined };
    });
    const byYear = new Map(hist.map((h) => [h.year, h]));
    const snap = byYear.get(base.year) ?? hist[hist.length - 1];
    return {
      ...base,
      hist,
      snap,
      then: byYear.get(base.compare),
      get: (key, y) => byYear.get(y ?? snap.year)?.v[key],
      series: (key) => hist.filter((h) => h.v[key] !== undefined).map((h) => ({ x: h.year, y: h.v[key], pre: !!h.pre })),
      // what moves a state figure is what moves the national one
      drivers: (key) => {
        const k = key.replace(/^st\./, '');
        if (own && (key === 'st.bud.balance' || key.startsWith('st.spend.'))) return snap.d?.[key];
        return k in STATE_RULES ? base.snap.d?.[k] : undefined;
      },
    };
  }, [base, st, own]);
  const sec0 = SECTIONS.find((s) => s.id === page);
  const sec = sec0 && isNation(st) && sec0.id === 'budget' ? { ...sec0, name: 'The Crown’s Books', text: 'What the government raises, what it spends portfolio by portfolio, and what it owes, as every Budget in force leaves them each year.' } : sec0;
  return (
    <Ctx.Provider value={ctx}>
      <div className="st-body">
        <nav className="st-nav" aria-label="State statistics categories">
          {!isNation(st) && <label className="st-sel st-state-sel">
            State
            <select value={st} onChange={(e) => setSt(e.target.value as StateId)}>
              {STATE_IDS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>}
          <button className={page === 'overview' ? 'on' : ''} onClick={() => setPage('overview')}>
            <span className="st-nav-ico">◎</span>Overview
          </button>
          {SECTIONS.filter((s) => !isNation(st) || s.id === 'budget').map((s) => (isNation(st) ? { ...s, name: 'The Crown’s Books' } : s)).map((s) => (
            <button key={s.id} className={page === s.id ? 'on' : ''} onClick={() => setPage(s.id)} aria-current={page === s.id ? 'page' : undefined}>
              <span className="st-nav-ico"><IconOf icon={s.icon} size={14} /></span>
              {titleCase(s.name)}
            </button>
          ))}
          <p className="st-nav-note">
            {isNation(st) ? 'The Crown’s books as the game keeps them: every Budget in force, year by year.' : <>{own ? `The ${st} budget figures are the game’s own state books. ` : 'Budget figures are scaled from the 2025–26 state budgets. '}Other figures are drawn from the national statistics.</>}
          </p>
        </nav>
        <main className="st-main">
          {page === 'overview' ? (
            <>
              <header className="st-page-head">
                <h1>{titleCase(fullOf(st).replace(/^the /, 'The '))}</h1>
                <p>
                  {own
                    ? isNation(st)
                      ? 'The country you govern: what the Crown raises, what it spends portfolio by portfolio, and what it owes. Every Budget in force shows up here, year after year.'
                      : `The state you govern. Hospitals, schools, police, transport and housing are run by the ${st === 'VIC' ? 'Victorian' : st} government, so these are the numbers voters will judge it on.`
                    : `The state your electorate is in. Gross state product ${fmt(ctx.get('st.gsp'), 'bn')}, ${fmt(ctx.get('st.pop'), 'm')} people.`}
                </p>
              </header>
              <div className="st-cards">
                {(isNation(st) ? ['bud.balance', 'bud.rev', 'bud.spend', 'debt.net', 'gsp'] : HEADLINE).map((k) => (
                  <StatCard key={k} k={'st.' + k} onClick={() => setPage(SECTIONS.find((s) => s.keys.includes(k))?.id ?? 'overview')} />
                ))}
              </div>
            </>
          ) : sec ? (
            <>
              <header className="st-page-head">
                <h1>{titleCase(sec.name)}</h1>
                <p>{sec.text}</p>
              </header>
              <MetricExplorer key={sec.id + st} keys={[...sec.keys, ...(own && sec.id === 'budget' ? pack().portfolios.map((p) => 'spend.' + p.id) : [])].map((k) => 'st.' + k)} />
            </>
          ) : null}
        </main>
      </div>
    </Ctx.Provider>
  );
}
