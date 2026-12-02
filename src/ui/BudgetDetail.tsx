// The Budget in depth: an overview with where the money goes and comes from (as rings), every
// program inside a department with its own slider, new ways to raise revenue, and a sovereign
// wealth fund with publicly owned energy. Jobs are counted throughout: paid for directly by the
// program, and supported indirectly as the money moves through the economy.
import { useMemo, useState } from 'react';
import { BUDGET_PROGRAMS_AREA, REVENUE_AREA_DEF, WEALTH_FUND_AREA, budgetPrograms, describeProvision, fxItems, jobsOf, resourceRevenueBase, spendPortfolios, type Provision } from '../data/policies';
import { FUND_MANDATES, fundProjection, jobsForecast, labourForce, programSpendAll, revenueBreakdown, spendingBreakdown } from '../engine/fiscal';
import { portfolioSpend, standingSettings, budgetsInForce } from '../engine/budget';
import { fmtDate } from '../engine/setup';
import { JUR } from '../engine/jur';
import type { GameState } from '../engine/types';

const bnAbs = (v: number, d = 1) => `$${Math.abs(v).toFixed(d)}bn`;
const bn = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}$${Math.abs(v).toFixed(d)}bn`;
const jobs = (k: number) => {
  const n = Math.round(k * 1000);
  if (Math.abs(n) < 50) return '0';
  return `${n > 0 ? '+' : '−'}${Math.abs(n) >= 10000 ? `${(Math.abs(n) / 1000).toFixed(0)}k` : Math.abs(n).toLocaleString()}`;
};

/** Fixed categorical order (never cycled); an eighth slice and beyond fold into "Other". */
export const SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6'];
const OTHER = '#8a948f';

export interface Slice {
  id: string;
  label: string;
  value: number;
  color: string;
}
/** Keep up to seven slices in their fixed order and fold the rest into "Other". */
export function foldSlices(rows: { id: string; name: string; value: number }[], keep = 7): Slice[] {
  const head = rows.slice(0, keep).map((r, i) => ({ id: r.id, label: r.name, value: r.value, color: SERIES[i] }));
  const rest = rows.slice(keep);
  const other = rest.reduce((a, r) => a + r.value, 0);
  if (other > 0) head.push({ id: 'other-fold', label: `Other (${rest.length})`, value: other, color: OTHER });
  return head.filter((s) => s.value > 0);
}

/** A ring chart: each slice's share of the whole, with a legend that names and values every slice. */
export function Donut({ title, slices, unit = 'bn', center }: { title: string; slices: Slice[]; unit?: 'bn' | 'pct'; center?: { value: string; label: string } }) {
  const [hover, setHover] = useState<string | null>(null);
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  const R = 70;
  const r = 46;
  let a0 = -Math.PI / 2;
  const arcs = slices.map((s) => {
    const frac = s.value / total;
    const a1 = a0 + frac * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (ang: number, rad: number) => `${80 + rad * Math.cos(ang)} ${80 + rad * Math.sin(ang)}`;
    const d = frac >= 0.9999 ? `M ${p(0, R)} A ${R} ${R} 0 1 1 ${p(Math.PI, R)} A ${R} ${R} 0 1 1 ${p(0, R)} M ${p(0, r)} A ${r} ${r} 0 1 0 ${p(Math.PI, r)} A ${r} ${r} 0 1 0 ${p(0, r)} Z` : `M ${p(a0, R)} A ${R} ${R} 0 ${large} 1 ${p(a1, R)} L ${p(a1, r)} A ${r} ${r} 0 ${large} 0 ${p(a0, r)} Z`;
    a0 = a1;
    return { ...s, d, frac };
  });
  const hv = arcs.find((x) => x.id === hover);
  const fmt = (v: number) => (unit === 'bn' ? bnAbs(v) : `${v.toFixed(1)}%`);
  return (
    <figure className="bd-donut">
      <figcaption>{title}</figcaption>
      <div className="bd-donut-row">
        <svg viewBox="0 0 160 160" role="img" aria-label={`${title}: ${arcs.map((x) => `${x.label} ${(x.frac * 100).toFixed(0)}%`).join(', ')}`}>
          {arcs.map((x) => (
            <path key={x.id} d={x.d} fill={x.color} className={hover && hover !== x.id ? 'dim' : ''} onMouseEnter={() => setHover(x.id)} onMouseLeave={() => setHover(null)}>
              <title>{`${x.label}: ${fmt(x.value)} (${(x.frac * 100).toFixed(1)}%)`}</title>
            </path>
          ))}
          <text x="80" y="76" textAnchor="middle" className="bd-donut-v">{hv ? `${(hv.frac * 100).toFixed(0)}%` : center?.value ?? ''}</text>
          <text x="80" y="94" textAnchor="middle" className="bd-donut-l">{hv ? (hv.label.length > 16 ? hv.label.slice(0, 15) + '…' : hv.label) : center?.label ?? ''}</text>
        </svg>
        <ul className="bd-legend">
          {arcs.map((x) => (
            <li key={x.id} className={hover === x.id ? 'on' : ''} onMouseEnter={() => setHover(x.id)} onMouseLeave={() => setHover(null)}>
              <i style={{ background: x.color }} />
              <span className="grow">{x.label}</span>
              <b className="num">{fmt(x.value)}</b>
              <small className="num">{(x.frac * 100).toFixed(0)}%</small>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

type Outlook = {
  prov: Record<string, number>;
  lines: Record<string, number>;
  areaId: string;
  newRevenue: number;
  newSpending: number;
  balance: number;
  balancePct: number;
  debtNext: number;
  debtPct: number;
  costing: { years: number[]; effect: { growth: number; unemployment: number; inflation: number } };
};

/** The Budget at a glance. */
/** Every Budget still in force, and what it keeps doing each year without being legislated again. */
export function CarriedForward({ g }: { g: GameState }) {
  const list = useMemo(() => budgetsInForce(g), [g.date, g.bills.length]);
  if (!list.length) return null;
  const tot = list.reduce((a, b) => ({ tax: a.tax + b.tax, spend: a.spend + b.spend, fund: a.fund + b.fund }), { tax: 0, spend: 0, fund: 0 });
  return (
    <section className="bud-sec">
      <h4>Carried Forward From Earlier Budgets</h4>
      <p className="tiny muted">These are law. Their spending, cuts, taxes and fund contributions continue every year, rising with prices, and they are already in the figures above. This Budget only sets what changes from here.</p>
      <div className="bd-cf">
        <div className="bd-cf-row head tiny muted"><span>Budget</span><span className="r">Revenue</span><span className="r">Spending</span><span className="r">Into the fund</span><span className="r">Net / year</span></div>
        {list.map((b) => (
          <div key={b.id} className="bd-cf-row small">
            <span><b>{b.title}</b><span className="tiny muted"> · in force since {fmtDate(b.start, { month: 'short', year: 'numeric' })}</span></span>
            <span className="r num">{bn(b.tax)}</span>
            <span className="r num">{bn(b.spend)}</span>
            <span className="r num">{b.fund ? bnAbs(b.fund) : '–'}</span>
            <b className={`r num ${b.net >= 0 ? 'pos-t' : 'neg-t'}`}>{bn(b.net)}</b>
          </div>
        ))}
        {list.length > 1 && (
          <div className="bd-cf-row small tot">
            <span>All Budgets in force</span>
            <span className="r num">{bn(tot.tax)}</span>
            <span className="r num">{bn(tot.spend)}</span>
            <span className="r num">{tot.fund ? bnAbs(tot.fund) : '–'}</span>
            <b className="r num">{bn(tot.tax - tot.spend - tot.fund)}</b>
          </div>
        )}
      </div>
    </section>
  );
}

export function BudgetOverview({ g, out }: { g: GameState; out: Outlook }) {
  const spend = useMemo(() => spendingBreakdown(g, out.prov, out.lines), [out]);
  const revenue = useMemo(() => {
    const rows = revenueBreakdown(g).sort((a, b) => b.value - a.value);
    // the draft's tax changes land on their lines (new taxes become lines of their own)
    for (const [k, v] of Object.entries(out.lines)) {
      if (!k.startsWith('tax:') || Math.abs(v) < 0.01) continue;
      const id = k.slice(4);
      const row = rows.find((r) => r.id === id);
      if (row) row.value = Math.max(0, row.value + v);
      else rows.push({ id, name: NEW_TAX_NAME[id] ?? 'New taxes', value: Math.max(0, v) });
    }
    return rows.sort((a, b) => b.value - a.value);
  }, [out]);
  const j = useMemo(() => jobsOf(out.areaId, out.prov), [out]);
  const total = spend.reduce((a, s) => a + s.value, 0);
  const mand = spend.reduce((a, s) => a + s.mandatory, 0);
  const progNow = useMemo(() => programSpendAll(g), [g.date]);
  const progs = budgetPrograms();
  const deptRows = spend.map((s) => {
    const now = s.id === 'fund' ? (s.value - (-((out.lines['spend:swf'] ?? 0) + (out.lines['spend:energy'] ?? 0)))) : portfolioSpend(g, s.id);
    const list = progs.filter((p) => p.dept === s.id);
    let dj = 0;
    let ij = 0;
    for (const p of list) {
      const pct = (out.prov['budgetPrograms.' + p.key] ?? 0) + (out.prov['budgetSpend.sp.' + p.dept] ?? 0);
      const amt = ((progNow[p.key] ?? 0) * pct) / 100;
      dj += amt * p.dj;
      ij += amt * p.ij;
    }
    return { ...s, now, change: s.value - now, dj, ij };
  });
  // spending slices in the portfolios' fixed order (largest first in the federal Budget)
  const order = [...spendPortfolios().map((p) => p.id), 'fund'];
  const spendSlices = foldSlices(order.map((id) => spend.find((x) => x.id === id)!).filter(Boolean).map((x) => ({ id: x.id, name: x.name, value: x.value })));
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="bd-tiles">
        <Tile label="Revenue" value={bnAbs(out.newRevenue)} />
        <Tile label="Spending" value={bnAbs(out.newSpending)} />
        <Tile label={out.balance >= 0 ? 'Surplus' : 'Deficit'} value={bnAbs(out.balance)} sub={`${out.balancePct >= 0 ? '+' : '−'}${Math.abs(out.balancePct).toFixed(1)}% of ${JUR.state && JUR.id !== 'nz' ? 'GSP' : 'GDP'}`} tone={out.balance >= 0 ? 'good' : 'bad'} />
        <Tile label="Debt Next Year" value={`${out.debtNext.toFixed(1)}%`} sub={`${out.debtNext <= out.debtPct ? '▼' : '▲'} from ${out.debtPct.toFixed(1)}%`} tone={out.debtNext <= out.debtPct ? 'good' : 'bad'} />
        <Tile label="Jobs From This Budget" value={jobs(j.total)} sub={`${jobs(j.direct)} direct · ${jobs(j.indirect)} indirect`} tone={j.total >= 0 ? 'good' : 'bad'} />
      </div>
      <section className="bud-sec">
        <h4>Where The Money Goes</h4>
        <div className="bd-donuts">
          <Donut title="Spending by portfolio" slices={spendSlices} center={{ value: bnAbs(total, 0), label: 'a year' }} />
          <Donut
            title="Mandatory and discretionary"
            slices={[
              { id: 'm', label: 'Mandatory (set by law)', value: mand, color: SERIES[0] },
              { id: 'd', label: 'Discretionary (voted each year)', value: total - mand, color: SERIES[1] },
            ]}
            center={{ value: `${((mand / (total || 1)) * 100).toFixed(0)}%`, label: 'mandatory' }}
          />
        </div>
        <p className="tiny muted">Mandatory spending (pensions and payments, health entitlements and medicines, school and hospital funding, interest on the debt) keeps flowing under existing law; changing it means changing those laws, which the Budget bill does. Discretionary spending is appropriated year by year.</p>
      </section>
      <section className="bud-sec">
        <h4>Where The Money Comes From</h4>
        <div className="bd-donuts one">
          <Donut title="Revenue by source" slices={foldSlices(revenue)} center={{ value: bnAbs(revenue.reduce((a, r) => a + r.value, 0), 0), label: 'a year' }} />
        </div>
      </section>
      <section className="bud-sec">
        <h4>Portfolios</h4>
        <div className="bd-table-wrap">
          <table className="data small bd-table">
            <thead>
              <tr>
                <th>Portfolio</th>
                <th className="r">Now</th>
                <th className="r">This Budget</th>
                <th className="r">Change</th>
                <th className="r">Mandatory</th>
                <th className="r">Direct Jobs</th>
                <th className="r">Indirect Jobs</th>
              </tr>
            </thead>
            <tbody>
              {deptRows.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td className="r num">{bnAbs(r.now)}</td>
                  <td className="r num">{bnAbs(r.value)}</td>
                  <td className={`r num ${r.change > 0.05 ? 'neg-t' : r.change < -0.05 ? 'pos-t' : ''}`}>{Math.abs(r.change) >= 0.05 ? bn(r.change) : '—'}</td>
                  <td className="r num">{r.value ? `${Math.round((r.mandatory / r.value) * 100)}%` : '—'}</td>
                  <td className="r num">{jobs(r.dj)}</td>
                  <td className="r num">{jobs(r.ij)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <JobsCard g={g} j={j} />
    </div>
  );
}

const NEW_TAX_NAME: Record<string, string> = {
  gaslevy: 'Offshore gas export levy', windfall: 'Windfall profits tax', wealth: 'Wealth tax', estate: 'Inheritance tax', land: 'Land value tax', ftt: 'Financial transactions tax', digital: 'Digital services tax', sugar: 'Sugary drinks levy', assetSales: 'Asset sale proceeds', cgt: 'Capital gains tax',
};

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className={`bd-tile ${tone ?? ''}`}>
      <span className="tiny muted">{label}</span>
      <b className="num">{value}</b>
      {sub && <span className="tiny">{sub}</span>}
    </div>
  );
}

/** Jobs this Budget creates or costs, against the labour force and the forecast from laws already in force. */
function JobsCard({ g, j }: { g: GameState; j: { total: number; direct: number; indirect: number } }) {
  const fc = useMemo(() => jobsForecast(g), [g.date]);
  const lf = labourForce();
  const uDelta = -(j.total / lf) * 100;
  const max = Math.max(1, ...fc.map((r) => Math.abs(r.total)), Math.abs(j.total));
  return (
    <section className="bud-sec">
      <h4>Jobs</h4>
      <div className="bd-jobs">
        <div>
          <span className="tiny muted">Paid for directly</span>
          <b className="num">{jobs(j.direct)}</b>
          <span className="tiny muted">public servants, teachers, nurses, care workers, ADF members and crews on public projects</span>
        </div>
        <div>
          <span className="tiny muted">Supported indirectly</span>
          <b className="num">{jobs(j.indirect)}</b>
          <span className="tiny muted">suppliers, and the shops and services where wages and payments are spent (or lost to higher taxes)</span>
        </div>
        <div>
          <span className="tiny muted">Unemployment</span>
          <b className="num">{uDelta >= 0 ? '+' : '−'}{Math.abs(uDelta).toFixed(2)} pts</b>
          <span className="tiny muted">once fully in effect, out of a labour force of {(lf / 1000).toFixed(1)} million</span>
        </div>
      </div>
      {fc.every((r) => Math.abs(r.total) < 0.05) ? <p className="tiny muted">No laws in force are creating or costing jobs yet: the forecast fills in as Budgets and bills pass.</p> : <div className="bd-fc" aria-label="Jobs from laws in force, by year">
        {fc.map((r) => (
          <div key={r.year} className="bd-fc-col" title={`${r.year}: ${jobs(r.direct)} direct, ${jobs(r.indirect)} indirect from laws in force`}>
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
        <span className="muted">Jobs from the laws already in force, as they phase in (before this Budget).</span>
      </div>
    </section>
  );
}

/** One slider row: a label, the slider, the dollars it moves and the jobs that come with it. */
function LeverRow({ p, value, onChange, editable, money, jobsK, extra }: { p: Provision; value: number; onChange: (v: number) => void; editable: boolean; money: number; jobsK?: { direct: number; total: number }; extra?: React.ReactNode }) {
  return (
    <div className="bud-row bd-lever">
      <div className="bud-rl">
        <b className="small">{p.label}</b>
        {p.help && <span className="tiny muted">{p.help}</span>}
        {extra}
      </div>
      <div className="bud-rc">
        {p.options ? (
          <div className="bud-tf">
            {p.options.map((o) => (
              <button key={o.value} className={value === o.value ? 'on' : ''} disabled={!editable} onClick={() => onChange(o.value)}>
                {o.label}
              </button>
            ))}
          </div>
        ) : (
          <span className="bud-slider">
            <input type="range" min={p.min} max={p.max} step={p.step} value={value} disabled={!editable} onChange={(e) => onChange(Number(e.target.value))} aria-label={p.label} />
            <input className="bd-num num" type="number" min={p.min} max={p.max} step={p.step} value={value} disabled={!editable} onChange={(e) => onChange(Math.max(p.min, Math.min(p.max, Number(e.target.value) || 0)))} aria-label={`${p.label} value`} />
          </span>
        )}
      </div>
      <div className="bud-rv">
        {!p.options && <span className="tiny muted">{describeProvision(p, value)}</span>}
        {Math.abs(money) >= 0.005 && <span className={`num tiny ${money >= 0 ? 'pos-t' : 'neg-t'}`}>{bn(money, Math.abs(money) < 1 ? 2 : 1)}/yr</span>}
        {jobsK && Math.abs(jobsK.total) >= 0.05 && <span className="num tiny">{jobs(jobsK.total)} jobs{Math.abs(jobsK.direct) >= 0.05 ? ` (${jobs(jobsK.direct)} direct)` : ''}</span>}
      </div>
    </div>
  );
}

const leverFx = (area: typeof BUDGET_PROGRAMS_AREA, p: Provision, v: number) => {
  const it = fxItems(area, { [p.id]: v }) ?? [];
  return it.reduce((a, x) => ({ money: a.money + (x.fx.a ?? 0) * x.mult, total: a.total + (x.fx.j ?? 0) * x.mult, direct: a.direct + (x.fx.jd ?? 0) * x.mult }), { money: 0, total: 0, direct: 0 });
};

/** Every program in a department, with its own slider. */
export function ProgramPanel({ g, dept, prov, setProv, editable }: { g: GameState; dept: string; prov: Record<string, number>; setProv: (k: string, v: number) => void; editable: boolean }) {
  const progNow = useMemo(() => programSpendAll(g), [g.date]);
  const standing = useMemo(() => standingSettings(g), [g.date, g.bills.length]);
  const list = budgetPrograms().filter((p) => p.dept === dept);
  const across = prov['budgetSpend.sp.' + dept] ?? 0;
  const provs = BUDGET_PROGRAMS_AREA.provisions;
  const rows = list.map((p) => {
    const pr = provs.find((x) => x.id === p.key);
    const v = prov['budgetPrograms.' + p.key] ?? 0;
    const now = progNow[p.key] ?? p.base;
    const next = now * (1 + (v + across) / 100);
    return { p, pr, v, now, next };
  });
  const tot = rows.reduce((a, r) => ({ now: a.now + r.now, next: a.next + r.next, mand: a.mand + (r.p.mandatory ? r.next : 0) }), { now: 0, next: 0, mand: 0 });
  const [showAll, setShowAll] = useState(true);
  return (
    <section className="bud-sec">
      <div className="row between">
        <h4>Programs</h4>
        <button className="btn sm ghost" onClick={() => setShowAll(!showAll)}>{showAll ? 'Hide sliders' : 'Show sliders'}</button>
      </div>
      <p className="tiny muted">
        Set each program on its own, from abolishing it (−100%) to tripling it (+300%){across ? `, on top of the ${across > 0 ? '+' : ''}${across}% across the portfolio` : ''}. Mandatory programs are entitlements in law: cutting them means changing who qualifies or what they get.
      </p>
      <div className="bd-prog-sum">
        <span>Now <b className="num">{bnAbs(tot.now)}</b></span>
        <span>This Budget <b className="num">{bnAbs(tot.next)}</b></span>
        <span>Mandatory <b className="num">{tot.next ? Math.round((tot.mand / tot.next) * 100) : 0}%</b></span>
      </div>
      {rows.map(({ p, pr, v, now, next }) =>
        !pr ? (
          <div key={p.key} className="bud-row bd-lever">
            <div className="bud-rl">
              <b className="small">{p.name} <span className="bd-badge m">Mandatory</span></b>
              <span className="tiny muted">{p.info ?? 'Fixed by the debt and interest rates.'}</span>
            </div>
            <div className="bud-rc tiny muted">Not set in the Budget</div>
            <div className="bud-rv"><span className="num tiny">{bnAbs(now)}</span></div>
          </div>
        ) : showAll ? (
          <LeverRow
            key={p.key}
            p={{ ...pr, help: `${bnAbs(now, now < 10 ? 2 : 1)} now → ${bnAbs(next, next < 10 ? 2 : 1)}${p.info ? ` · ${p.info}` : ''}` }}
            value={v}
            onChange={(x) => setProv('budgetPrograms.' + p.key, x)}
            editable={editable}
            money={leverFx(BUDGET_PROGRAMS_AREA, pr, v).money}
            jobsK={leverFx(BUDGET_PROGRAMS_AREA, pr, v)}
            extra={
              <span className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                <span className={`bd-badge ${p.mandatory ? 'm' : 'd'}`}>{p.mandatory ? 'Mandatory' : 'Discretionary'}</span>
                {standing['budgetPrograms.' + p.key] ? <span className="bd-badge c" title="Set by earlier Budgets; stays in force every year">In force {standing['budgetPrograms.' + p.key] > 0 ? '+' : ''}{standing['budgetPrograms.' + p.key]}%</span> : null}
              </span>
            }
          />
        ) : (
          <div key={p.key} className="bd-prog-line small">
            <span className="grow">{p.name} <span className={`bd-badge ${p.mandatory ? 'm' : 'd'}`}>{p.mandatory ? 'M' : 'D'}</span></span>
            <span className="num">{bnAbs(next, next < 10 ? 2 : 1)}</span>
            {v ? <span className={`num tiny ${v < 0 ? 'pos-t' : 'neg-t'}`}>{v > 0 ? '+' : ''}{v}%</span> : null}
          </div>
        ),
      )}
    </section>
  );
}

/** New taxes, levies and other ways to raise money. */
export function RevenuePanel({ prov, setProv, editable }: { prov: Record<string, number>; setProv: (k: string, v: number) => void; editable: boolean }) {
  const area = REVENUE_AREA_DEF;
  return (
    <section className="bud-sec">
      <h4>{area.icon} New Ways To Raise Revenue</h4>
      <p className="tiny muted">Taxes the country does not have yet (or barely uses), and other ways to fund the Budget. Each is costed after avoidance and its effect on growth and jobs.</p>
      {area.provisions.map((p) => {
        const v = prov['revenueRaising.' + p.id] ?? 0;
        const fx = leverFx(area, p, v);
        return <LeverRow key={p.id} p={p} value={v} onChange={(x) => setProv('revenueRaising.' + p.id, x)} editable={editable} money={fx.money} jobsK={fx} />;
      })}
    </section>
  );
}

/** A sovereign wealth fund, and the public energy assets it owns. */
export function FundPanel({ g, prov, setProv, editable }: { g: GameState; prov: Record<string, number>; setProv: (k: string, v: number) => void; editable: boolean }) {
  const area = WEALTH_FUND_AREA;
  const get = (id: string) => prov['wealthFund.' + id] ?? 0;
  const inflow = get('swf.annual') + (resourceRevenueBase() * get('swf.resource')) / 100;
  const energy = get('swf.wind') + get('swf.solar') + get('swf.grid');
  const proj = useMemo(() => fundProjection(g, { inflow, energy, draw: get('swf.draw') || undefined, mandate: get('swf.mandate') || undefined }), [g.date, inflow, energy, prov['wealthFund.swf.draw'], prov['wealthFund.swf.mandate']]);
  const f = g.national.economy.swf;
  const standing = useMemo(() => standingSettings(g), [g.date, g.bills.length]);
  const max = Math.max(1, ...proj.rows.map((r) => r.balance + r.energy));
  const groups: [string, string[]][] = [
    ['Paying in', ['swf.resource', 'swf.annual']],
    ['Public energy', ['swf.wind', 'swf.solar', 'swf.grid', 'swf.retailer']],
    ['Investing and spending', ['swf.mandate', 'swf.draw']],
  ];
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="bd-tiles">
        <Tile label="Fund Today" value={bnAbs(f?.balance ?? 0)} sub={f ? `${f.returnPct >= 0 ? '+' : '−'}${Math.abs(f.returnPct).toFixed(1)}% a year lately` : 'Not yet created'} />
        <Tile label="Energy Assets" value={bnAbs(f?.energy ?? 0)} sub="publicly owned wind, solar and grid" />
        <Tile label="Paid Into The Budget" value={bnAbs(f?.draw ?? 0)} sub="a year, from earnings" />
        <Tile label="In Ten Years" value={bnAbs((proj.rows[9]?.balance ?? 0) + (proj.rows[9]?.energy ?? 0), 0)} sub={`at these settings (${proj.mandate.name.toLowerCase()})`} tone="good" />
      </div>
      <div className="bd-carry small">
        <span className="bd-carry-tag">Continuous</span>
        {Object.keys(standing).some((k) => k.startsWith('wealthFund.')) ? (
          <span>
            The fund runs on its own: what earlier Budgets legislated is paid in every year and invested, with no need to legislate it again.
            {standing['wealthFund.swf.annual'] ? ` Standing contribution: ${bnAbs(standing['wealthFund.swf.annual'])} a year.` : ''}
            {standing['wealthFund.swf.resource'] ? ` ${standing['wealthFund.swf.resource']}% of resource revenue.` : ''} The levers below add to (or take from) what is already in force.
          </span>
        ) : (
          <span>Anything you set here is legislated once and then carries on every year: contributions are paid in, returns are reinvested, and the payout reaches each later Budget automatically.</span>
        )}
      </div>
      <section className="bud-sec">
        <h4>The Fund Over The Next Decade</h4>
        <div className="bd-proj" aria-label="Projected fund value by year">
          {proj.rows.map((r) => (
            <div key={r.year} className="bd-fc-col" title={`${r.year}: fund ${bnAbs(r.balance)}, energy assets ${bnAbs(r.energy)}, ${bnAbs(r.draw)} paid to the Budget`}>
              <span className="bd-fc-bar stack">
                <i className="d" style={{ height: `${(r.balance / max) * 100}%` }} />
                <i className="i" style={{ height: `${(r.energy / max) * 100}%` }} />
              </span>
              <small className="num">{bnAbs(r.balance + r.energy, 0)}</small>
              <small>{r.year}</small>
            </div>
          ))}
        </div>
        <div className="bd-key tiny">
          <span><i style={{ background: SERIES[0] }} /> Invested funds</span>
          <span><i style={{ background: SERIES[1] }} /> Public energy assets</span>
          <span className="muted">Expected returns: {FUND_MANDATES.map((m) => `${m.name.toLowerCase()} ${(m.ret * 100).toFixed(1)}%`).join(' · ')}</span>
        </div>
      </section>
      {groups.map(([title, ids]) => (
        <section key={title} className="bud-sec">
          <h4>{title}</h4>
          {ids.map((id) => {
            const p = area.provisions.find((x) => x.id === id);
            if (!p) return null;
            const v = get(id);
            const fx = leverFx(area, p, v);
            const inForce = standing['wealthFund.' + id];
            return <LeverRow key={id} p={p} value={v} onChange={(x) => setProv('wealthFund.' + id, x)} editable={editable} money={fx.money} jobsK={fx} extra={inForce ? <span className="bd-badge c" title="Legislated by earlier Budgets; continues every year">In force: {describeProvision(p, inForce)}</span> : undefined} />;
          })}
        </section>
      ))}
    </div>
  );
}
