// The economy at a glance, and what each law in force is actually doing: its money this year, the
// jobs it has created or cost (direct and indirect), its effect on growth, unemployment and
// inflation, and the outcomes it moves (waiting times, poverty, school results, emissions…).
import { useMemo } from 'react';
import { jobsOf } from '../data/policies';
import { budgetFigures, lawEffects, laws, realised } from '../engine/economy';
import { jobsForecast, labourForce, lawJobs, revenueBreakdown, spendingBreakdown } from '../engine/fiscal';
import { lawSocial } from '../engine/stats';
import { spendPortfolios } from '../data/policies';
import { JUR } from '../engine/jur';
import { fmtDate } from '../engine/setup';
import { meta } from './stats/meta';
import { Donut, SERIES, foldSlices } from './BudgetDetail';
import { ReactionList } from './AnnualReport';
import type { GameState } from '../engine/types';

const bn = (v: number) => `${v >= 0 ? '+' : '−'}$${Math.abs(v).toFixed(1)}bn`;
const sg = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;
const jobs = (k: number) => {
  const n = Math.round(k * 1000);
  if (Math.abs(n) < 50) return '0';
  return `${n > 0 ? '+' : '−'}${Math.abs(n) >= 10000 ? `${(Math.abs(n) / 1000).toFixed(1)}k` : Math.abs(n).toLocaleString()}`;
};

export function EconomyDash({ g }: { g: GameState }) {
  const e = g.national.economy;
  const y = g.yearSnap?.economy;
  const f = budgetFigures(g);
  const L = lawEffects(g);
  const J = useMemo(() => lawJobs(g), [g.date, g.bills.length]);
  const fc = useMemo(() => jobsForecast(g), [g.date, g.bills.length]);
  const spend = useMemo(() => spendingBreakdown(g), [g.date, g.bills.length]);
  const rev = useMemo(() => revenueBreakdown(g).sort((a, b) => b.value - a.value), [g.date, g.bills.length]);
  const lf = labourForce();
  const employed = lf * (1 - e.unemployment / 100);
  const rows: [string, number, string, boolean][] = [
    ['GDP Growth', e.growth, 'growth', true],
    ['Unemployment', e.unemployment, 'unemployment', false],
    ['Inflation', e.inflation, 'inflation', false],
    ['Wages Growth', e.wages, 'wages', true],
    ['Cash Rate', e.cashRate, 'cashRate', false],
    [`Budget Balance (% ${JUR.state && JUR.id !== 'nz' ? 'GSP' : 'GDP'})`, e.budget, 'budget', true],
    [`Net Debt (% ${JUR.state && JUR.id !== 'nz' ? 'GSP' : 'GDP'})`, e.debt ?? 34, 'debt', false],
  ];
  const order = [...spendPortfolios().map((p) => p.id), 'fund'];
  const total = spend.reduce((a, s) => a + s.value, 0);
  const mand = spend.reduce((a, s) => a + s.mandatory, 0);
  const max = Math.max(1, ...fc.map((r) => Math.max(0, r.direct) + Math.max(0, r.indirect)));
  const fund = e.swf;
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="lg-econ">
        {rows.map(([k, v, key, upGood]) => {
          const d = y ? v - y[key] : 0;
          return (
            <div key={k} className="qtile">
              <b className="num">{v.toFixed(key === 'cashRate' ? 2 : 1)}%</b>
              <span>{k}</span>
              {y && Math.abs(d) >= 0.01 && <span className={`qd ${(d > 0) === upGood ? 'good' : 'bad'}`}>{d > 0 ? '▲' : '▼'} {Math.abs(d).toFixed(2)} this year</span>}
            </div>
          );
        })}
      </div>
      <section className="bud-sec">
        <h4>Jobs</h4>
        <div className="bd-jobs">
          <div>
            <span className="tiny muted">People in work</span>
            <b className="num">{(employed / 1000).toFixed(2)}m</b>
            <span className="tiny muted">of a labour force of {(lf / 1000).toFixed(2)} million</span>
          </div>
          <div>
            <span className="tiny muted">Jobs created directly by laws in force</span>
            <b className={`num ${J.direct >= 0 ? 'pos-t' : 'neg-t'}`}>{jobs(J.direct)}</b>
            <span className="tiny muted">paid for by government programs</span>
          </div>
          <div>
            <span className="tiny muted">Jobs supported indirectly</span>
            <b className={`num ${J.indirect >= 0 ? 'pos-t' : 'neg-t'}`}>{jobs(J.indirect)}</b>
            <span className="tiny muted">through spending in the economy (net of taxes and cuts)</span>
          </div>
        </div>
        {fc.every((r) => Math.abs(r.total) < 0.05) ? <p className="tiny muted">No laws in force are creating or costing jobs yet. Pass a Budget or a bill and the forecast fills in, year by year, as it phases in.</p> : <div className="bd-fc" aria-label="Jobs from laws in force, forecast by year">
          {fc.map((r) => (
            <div key={r.year} className="bd-fc-col" title={`${r.year}: ${jobs(r.direct)} direct, ${jobs(r.indirect)} indirect; about ${(r.employed / 1000).toFixed(2)}m in work`}>
              <span className="bd-fc-bar">
                <i className="d" style={{ height: `${(Math.max(0, r.direct) / max) * 100}%` }} />
                <i className="i" style={{ height: `${(Math.max(0, r.indirect) / max) * 100}%` }} />
              </span>
              <small className="num">{jobs(r.total)}</small>
              <small>{r.year}</small>
            </div>
          ))}
        </div>}
        <div className="bd-key tiny">
          <span><i style={{ background: SERIES[0] }} /> Direct</span>
          <span><i style={{ background: SERIES[1] }} /> Indirect</span>
          <span className="muted">Jobs forecast from the laws in force as they phase in. Employment in {fc[4]?.year}: about {((fc[4]?.employed ?? employed) / 1000).toFixed(2)} million.</span>
        </div>
      </section>
      <section className="bud-sec">
        <h4>The Books</h4>
        <div className="bd-donuts">
          <Donut title="Spending by portfolio" slices={foldSlices(order.map((id) => spend.find((s) => s.id === id)!).filter(Boolean).map((s) => ({ id: s.id, name: s.name, value: s.value })))} center={{ value: `$${Math.round(total)}bn`, label: 'a year' }} />
          <Donut title="Revenue by source" slices={foldSlices(rev)} center={{ value: `$${Math.round(rev.reduce((a, r) => a + r.value, 0))}bn`, label: 'a year' }} />
          <Donut
            title="Mandatory and discretionary spending"
            slices={[
              { id: 'm', label: 'Mandatory (set by law)', value: mand, color: SERIES[0] },
              { id: 'd', label: 'Discretionary (voted each year)', value: total - mand, color: SERIES[1] },
            ]}
            center={{ value: `${Math.round((mand / (total || 1)) * 100)}%`, label: 'mandatory' }}
          />
        </div>
        <p className="small">
          Revenue ${f.revenue}bn, spending ${f.spending}bn, {f.balance >= 0 ? 'surplus' : 'deficit'} ${Math.abs(f.balance)}bn ({f.balancePct}% of {JUR.state && JUR.id !== 'nz' ? 'GSP' : 'GDP'}), net debt {f.debtPct}%. Laws in force add <b>{sg(L.growth)}</b> to growth, <b>{sg(L.unemployment)}</b> to unemployment, <b>{sg(L.inflation)}</b> to inflation and <b>{bn(L.budgetBn)}</b> a year to the Budget.
        </p>
      </section>
      {(g.unrest ?? []).some((u) => u.stage !== 'settled') && (
        <section className="bud-sec">
          <h4>✊ Campaigns Against The Government</h4>
          {(g.unrest ?? [])
            .filter((u) => u.stage !== 'settled')
            .map((u) => (
              <div key={u.id} className="un-row">
                <span className="small grow">
                  <b>{u.label}</b> against {u.cause}
                  <span className="tiny muted"> · {u.stage === 'strike' ? 'on strike' : u.stage === 'rallies' ? 'holding rallies' : u.stage === 'campaign' ? 'advertising' : 'organising'} since {fmtDate(u.since, { day: 'numeric', month: 'short' })}</span>
                </span>
                <span className="un-bar" title={`Intensity ${Math.round(u.intensity)}/100`}>
                  <i style={{ width: `${u.intensity}%` }} />
                </span>
              </div>
            ))}
          <p className="tiny muted">Campaigns drag on the government in the polls every week and give the opposition a stage. Rallies and strikes break as news: meet the organisers, restore funding, spend capital to shut them down, or stand firm.</p>
        </section>
      )}
      {g.budgetReaction && (
        <section className="bud-sec">
          <h4>How The Last Budget Landed</h4>
          <div className="bud-kv"><span>{g.budgetReaction.title}</span><b className={`num ${g.budgetReaction.poll >= 0 ? 'pos-t' : 'neg-t'}`}>{g.budgetReaction.poll >= 0 ? '+' : '−'}{Math.abs(g.budgetReaction.poll).toFixed(1)} pts on the night</b></div>
          <ReactionList reactions={g.budgetReaction.reactions} />
        </section>
      )}
      {fund && (
        <section className="bud-sec">
          <h4>🪙 Sovereign Wealth Fund</h4>
          <div className="bd-tiles">
            <div className="bd-tile"><span className="tiny muted">Invested</span><b className="num">${fund.balance.toFixed(1)}bn</b></div>
            <div className="bd-tile"><span className="tiny muted">Public energy assets</span><b className="num">${fund.energy.toFixed(1)}bn</b></div>
            <div className="bd-tile"><span className="tiny muted">Recent return</span><b className="num">{fund.returnPct.toFixed(1)}%</b></div>
            <div className="bd-tile"><span className="tiny muted">Paid into the Budget</span><b className="num">${fund.draw.toFixed(1)}bn/yr</b></div>
          </div>
          {fund.hist.length > 1 && <FundHistory hist={fund.hist} />}
        </section>
      )}
    </div>
  );
}

function FundHistory({ hist }: { hist: { date: string; balance: number; energy: number }[] }) {
  const W = 600;
  const H = 120;
  const vals = hist.map((h) => h.balance + h.energy);
  const max = Math.max(1, ...vals);
  const pts = vals.map((v, i) => `${(i / Math.max(1, vals.length - 1)) * W},${H - (v / max) * (H - 10)}`).join(' ');
  return (
    <svg className="bd-hist" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Fund value, from $${vals[0].toFixed(0)}bn to $${vals[vals.length - 1].toFixed(0)}bn`}>
      <polyline points={pts} fill="none" stroke={SERIES[0]} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <title>{`${fmtDate(hist[0].date, { month: 'short', year: 'numeric' })}: $${vals[0].toFixed(1)}bn → ${fmtDate(hist[hist.length - 1].date, { month: 'short', year: 'numeric' })}: $${vals[vals.length - 1].toFixed(1)}bn`}</title>
    </svg>
  );
}

/** Laws in force, with what each one is doing so far. */
export function LawImpact({ g }: { g: GameState }) {
  const list = laws(g);
  const L = lawEffects(g);
  const social = useMemo(() => lawSocial(g), [g.date, g.bills.length]);
  if (!list.length) return <p className="muted">No costed laws are in force yet.</p>;
  const outcomes = (id: string) =>
    Object.entries(social)
      .map(([key, rows]) => ({ key, v: rows.find((r) => r.law === id)?.value ?? 0 }))
      .filter((x) => Math.abs(x.v) > 1e-3)
      .sort((a, b) => Math.abs(b.v) - Math.abs(a.v))
      .slice(0, 3);
  return (
    <div className="bd-table-wrap">
      <table className="data small bd-table lg-impact">
        <thead>
          <tr>
            <th>Law</th>
            <th className="r">In Effect</th>
            <th className="r">Budget (yr)</th>
            <th className="r">Direct Jobs</th>
            <th className="r">Indirect Jobs</th>
            <th className="r">Growth</th>
            <th className="r">Unemp.</th>
            <th className="r">Inflation</th>
            <th>Outcomes So Far</th>
          </tr>
        </thead>
        <tbody>
          {list.map((b) => {
            const x = L.by[b.id];
            const f = realised(b, g.date, 0.5);
            const j = b.provisions ? jobsOf(b.area, b.provisions) : { direct: 0, indirect: 0, total: 0 };
            const out = outcomes(b.id);
            return (
              <tr key={b.id}>
                <td className="lg-law">
                  <b>{b.title}</b>
                  <div className="tiny muted">{b.effect?.goal} · from {fmtDate(b.startDate!, { month: 'short', year: 'numeric' })}</div>
                </td>
                <td className="r num">{Math.round(realised(b, g.date, 0) * 100)}%</td>
                <td className={`r num ${(x?.budgetBn ?? 0) >= 0 ? 'pos-t' : 'neg-t'}`}>{bn(x?.budgetBn ?? 0)}</td>
                <td className="r num" title={`${jobs(j.direct)} once fully in effect`}>{jobs(j.direct * f)}</td>
                <td className="r num" title={`${jobs(j.indirect)} once fully in effect`}>{jobs(j.indirect * f)}</td>
                <td className="r num">{Math.abs(x?.growth ?? 0) >= 0.005 ? sg(x!.growth) : '—'}</td>
                <td className="r num">{Math.abs(x?.unemployment ?? 0) >= 0.005 ? sg(x!.unemployment) : '—'}</td>
                <td className="r num">{Math.abs(x?.inflation ?? 0) >= 0.005 ? sg(x!.inflation) : '—'}</td>
                <td className="tiny">
                  {out.length
                    ? out.map((o) => {
                        const m = meta(o.key);
                        const good = m.better === 'up' ? o.v > 0 : m.better === 'down' ? o.v < 0 : undefined;
                        return (
                          <span key={o.key} className={`chip ${good === undefined ? '' : good ? 'pos' : 'neg'}`}>
                            {m.label} {sg(o.v, Math.abs(o.v) >= 10 ? 0 : 2)}
                          </span>
                        );
                      })
                    : f > 0 ? '—' : 'Not yet felt'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="tiny muted">Jobs are counted as each law phases in: direct jobs are paid for by its programs, indirect jobs supported (or lost) as the money moves through the economy. Hover a jobs figure for the total once fully in effect.</p>
    </div>
  );
}
