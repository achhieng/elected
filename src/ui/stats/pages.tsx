import { JUR } from '../../engine/jur';
import { useMemo, useState } from 'react';
import { IconOf } from '../Glyph';
import { BIZ_FACTORS, CONCESSIONS, CPI_CATS, DEMOCRACY, DEPARTMENTS, INCOME_GROUPS, LAW_PORTFOLIOS, PAYMENTS, PORTFOLIOS, SETTING, TAXES } from '../../data/australia';
import { allLaws, BLOCS, type LawEntry } from '../../engine/stats';
import { areaOf, describeProvision } from '../../data/policies';
import { partyColor } from '../common';
import { defineMeta, fmt, meta } from './meta';
import { Bars, Change, Donut, Drivers, InfoTip, KeyChart, MetricExplorer, Panel, signed1, StatCard, SubTabs, titleCase, TrendChart, useStats } from './ui';

// ---------------------------------------------------------------- dynamic metric labels
for (const t of TAXES) defineMeta('tax.rev.' + t.id, { label: `${t.name}`, unit: 'bn', info: t.info });
for (const p of PORTFOLIOS) defineMeta('spend.' + p.id, { label: p.name, unit: 'bn', info: p.info });
for (const c of CONCESSIONS) defineMeta('conc.' + c.id, { label: c.name, unit: 'bn', info: c.info });
for (const d of DEPARTMENTS) defineMeta('dept.' + d.id, { label: d.name, unit: 'score', better: 'up', info: `Performance of the Department of ${d.name}, scored out of 100 from the minister’s competence, funding from new laws and how well it delivers.` });
for (const f of BIZ_FACTORS) defineMeta('biz.f.' + f.id, { label: f.name, unit: 'num', better: 'up', info: f.info });
for (const c of CPI_CATS) {
  defineMeta('cpi.p.' + c.id, { label: c.name, unit: 'pct', better: 'down', info: c.info });
  defineMeta('cpi.c.' + c.id, { label: c.name, unit: 'pct', info: `${c.info} Contribution to headline inflation, in percentage points.` });
}
for (const g of INCOME_GROUPS) {
  defineMeta('inc.pre.' + g.id, { label: `${g.name}: before tax`, unit: 'aud', better: 'up', info: 'Average pre-tax income.' });
  defineMeta('inc.post.' + g.id, { label: `${g.name}: after tax`, unit: 'aud', better: 'up', info: 'Average income after income tax and the Medicare levy, plus Centrelink payments, Family Tax Benefit, Rent Assistance and the value of Medicare.' });
  defineMeta('tax.eff.' + g.id, { label: g.name, unit: 'pct', info: 'All taxes paid minus cash payments received, as a share of pre-tax income.' });
}
defineMeta('inc.post', { label: 'After-Tax Income', unit: 'aud', better: 'up', info: 'Average income after tax, plus payments.' });
for (const [g, n] of [['b50', 'Bottom 50%'], ['m40', 'Middle 40%'], ['p90', '90–99%'], ['p99', 'Top 1%'], ['p999', 'Top 0.1%']]) defineMeta('wealth.share.' + g, { label: n, unit: 'pct', info: `Share of household wealth held by the ${n.toLowerCase()} of households.` });
for (const b of BLOCS) {
  defineMeta('dem.sat.' + b.id, { label: b.name, unit: 'pct', better: 'up', info: `Satisfaction with democracy among ${b.name} voters.` });
  defineMeta('dem.trustParl.' + b.id, { label: b.name, unit: 'pct', better: 'up', info: `Trust in federal parliament among ${b.name} voters.` });
  defineMeta('def.appr.' + b.id, { label: b.name, unit: 'pct', info: `Share of ${b.name} voters who approve of defence policy.` });
}
for (const [id, n] of [['young', '18–34'], ['middle', '35–54'], ['older', '55 and over']]) {
  defineMeta('dem.sat.' + id, { label: n, unit: 'pct', better: 'up', info: `Satisfaction with democracy among people aged ${n}.` });
  defineMeta('dem.trustParl.' + id, { label: n, unit: 'pct', better: 'up', info: `Trust in federal parliament among people aged ${n}.` });
}
const PAY_NAME: Record<string, string> = { js: 'JobSeeker', pen: 'Age Pension', dsp: 'Disability Support Pension', ftb: 'Family Tax Benefit', cra: 'Rent Assistance', ccs: 'Child Care Subsidy' };
for (const [id, n] of Object.entries(PAY_NAME)) defineMeta('pov.fx.' + id, { label: n, unit: 'pct', better: 'up', info: `Percentage points of poverty removed by ${n}.` });
for (let i = 1; i <= 4; i++) defineMeta('bud.fe.' + i, { label: `Year ${i}`, unit: 'pct', better: 'up', info: 'Projected budget balance as a share of GDP.' });

// ---------------------------------------------------------------- shared helpers
function useSet() {
  const { get } = useStats();
  return (key: string) => get('set.' + key) ?? SETTING[key]?.value ?? 0;
}
function settingText(key: string, v: number, cpi = 1) {
  const d = SETTING[key];
  if (!d) return String(v);
  if (d.options) return d.options[Math.round(v)] ?? String(v);
  const indexed = ['w.js', 'w.pen', 'w.dsp', 'w.ftb', 'w.cra', 'ex.tob', 'ex.alc', 'ex.fuel'].includes(key) ? v * cpi : v;
  switch (d.unit) {
    case '$': return `$${(indexed >= 100 ? Math.round(indexed) : indexed).toLocaleString('en-AU', { maximumFractionDigits: 2 })}`;
    case '%': return `${Number(v.toFixed(2))}%`;
    case '$bn': return `$${v.toFixed(1)}bn a year`;
    case '$k': return `$${Math.round(v)}k`;
    case 'k': return `${Math.round(v)}k`;
    case 'c/L': return `${indexed.toFixed(1)}c a litre`;
    case '$/t': return v ? `$${Math.round(v)} a tonne` : 'None';
    case '% of GDP': return `${v.toFixed(1)}% of GDP`;
    default: return `${Number(v.toFixed(2))} ${d.unit}`.trim();
  }
}
function PageHead({ title, text }: { title: string; text: string }) {
  return (
    <header className="st-page-head">
      <h1>{titleCase(title)}</h1>
      <p>{text}</p>
    </header>
  );
}
function BuilderButton({ area, label }: { area?: string; label?: string }) {
  const { draft } = useStats();
  if (!area) return null;
  return (
    <button className="btn sm" onClick={() => draft(area)}>
      {label ?? 'Change This in the Bill Builder'} →
    </button>
  );
}

/** pages a statistic lives on */
export function pageOf(key: string): [string, string?] {
  if (/^(growth|gdp|inflation|cpi|cashRate|bond10|mortgage|debt\.(net|pp)|inc\.|wages|wealth|housePrice|superReturn|biz\.|ext\.)/.test(key)) return ['economy'];
  if (/^tax\./.test(key)) return ['taxes'];
  if (/^(bud\.|spend\.|debt\.|states\.)/.test(key)) return ['budget'];
  if (/^(unemployment|jobs\.|ue\.|lf\.)/.test(key)) return ['employment'];
  if (/^(pop)/.test(key)) return ['population'];
  if (/^(pov\.|rcp\.|prog\.)/.test(key)) return ['poverty'];
  if (/^(home|rent|homeless|housing)/.test(key)) return ['housing'];
  if (/^ed\./.test(key)) return ['education'];
  if (/^h\./.test(key)) return ['health'];
  if (/^cr\./.test(key)) return ['crime'];
  if (/^inf\./.test(key)) return ['infrastructure'];
  if (/^env\./.test(key)) return ['environment'];
  if (/^mig\./.test(key)) return ['immigration'];
  if (/^def\./.test(key)) return ['defence'];
  if (/^dept\./.test(key)) return ['departments'];
  return ['democracy'];
}

// ---------------------------------------------------------------- overview
export const CATEGORIES: { id: string; name: string; key: string; appr?: string; icon: string; text: string }[] = [
  { id: 'economy', name: 'Economy', key: 'growth', appr: 'economy', icon: '📈', text: 'Growth, prices, interest rates, incomes, wealth and the business environment.' },
  { id: 'employment', name: 'Employment', key: 'unemployment', appr: 'employment', icon: '👷', text: 'Jobs, unemployment, participation and wages.' },
  { id: 'taxes', name: 'Taxes', key: 'tax.total', appr: 'taxes', icon: '🧾', text: 'Every federal tax: what it raises, its rate and who pays it.' },
  { id: 'budget', name: 'Budget and debt', key: 'bud.balancePct', appr: 'budget', icon: '🏛️', text: 'Revenue, spending, the deficit and Commonwealth debt.' },
  { id: 'poverty', name: 'Poverty and welfare', key: 'pov.rate', appr: 'poverty', icon: '🤝', text: 'Poverty and the payments that reduce it.' },
  { id: 'housing', name: 'Housing', key: 'rent.afford', appr: 'housing', icon: '🏠', text: 'Homelessness, home ownership, rents and new supply.' },
  { id: 'education', name: 'Education', key: 'ed.score', appr: 'education', icon: '🎓', text: 'Schools, TAFE and universities.' },
  { id: 'health', name: 'Health', key: 'h.bulk', appr: 'health', icon: '🏥', text: 'Medicare, hospitals, the PBS, the NDIS and aged care.' },
  { id: 'crime', name: 'Crime', key: 'cr.rate', appr: 'crime', icon: '⚖️', text: 'Crime by type, imprisonment and community safety.' },
  { id: 'infrastructure', name: 'Infrastructure', key: 'inf.score', appr: 'infrastructure', icon: '🚆', text: 'Roads, transport, broadband, energy and water.' },
  { id: 'environment', name: 'Environment', key: 'env.emissions', appr: 'environment', icon: '🌏', text: 'Emissions, renewables and pollution.' },
  { id: 'immigration', name: 'Immigration', key: 'mig.nom', appr: 'immigration', icon: '🛂', text: 'Migration, visas and the humanitarian program.' },
  { id: 'defence', name: 'Defence', key: 'def.pct', appr: 'defence', icon: '🛡️', text: 'Defence spending, the ADF and AUKUS.' },
  { id: 'democracy', name: 'Democracy and system', key: 'dem.trustParl', appr: 'democracy', icon: '🗳️', text: 'Democratic settings, trust, elections and wellbeing.' },
  { id: 'population', name: 'Population', key: 'pop', icon: '👪', text: 'How many we are, how fast we’re growing and where we live.' },
];

export function Overview() {
  const { get, compare, series, go, year } = useStats();
  const a = get('approval');
  const ser = series('approval').filter((p) => p.x <= year);
  return (
    <>
      <PageHead title="Overview" text="The government’s record across every area, from the latest yearly report. Click a category to see its full statistics." />
      <div className="st-hero">
        <div className="st-hero-main">
          <span className="st-eyebrow">
            Government approval <InfoTip text={meta('approval').info} label="Government Approval" />
          </span>
          <div className="st-hero-val">{fmt(a, 'pct')}</div>
          <div>
            <Change k="approval" now={a} then={get('approval', compare)} /> <span className="st-since">since {compare}</span>
          </div>
          <TrendChart unit="pct" height={150} series={[{ name: 'Government approval', pts: ser }]} />
        </div>
        <div className="st-hero-side">
          <Drivers k="approval" title="What Each Area Adds to Approval" unit="pct" />
        </div>
      </div>
      <div className="st-catgrid">
        {CATEGORIES.map((c) => {
          const m = meta(c.key);
          const vals = series(c.key).filter((p) => p.x <= year);
          const contrib = c.appr ? get('appr.' + c.appr) : undefined;
          return (
            <button key={c.id} className="st-cat" onClick={() => go(c.id)}>
              <div className="st-cat-top">
                <span className="st-cat-ico"><IconOf icon={c.icon} size={14} /></span>
                <b>{titleCase(c.name)}</b>
                {contrib !== undefined && <span className={`st-contrib ${contrib > 0.05 ? 'good' : contrib < -0.05 ? 'bad' : ''}`} title="Contribution to government approval">{signed1(contrib)}</span>}
              </div>
              <span className="st-cat-label">{m.label}</span>
              <div className="st-cat-val">{fmt(get(c.key), m.unit)}</div>
              <div className="row between">
                <Change k={c.key} now={get(c.key)} then={get(c.key, compare)} />
                <SparkInline values={vals.map((p) => p.y)} pre={vals.filter((p) => p.pre).length} />
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
}
function SparkInline({ values, pre }: { values: number[]; pre: number }) {
  if (values.length < 2) return null;
  const w = 90;
  const h = 26;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * (w - 4) + 2},${h - 3 - ((v - lo) / (hi - lo || 1)) * (h - 6)}`);
  return (
    <svg width={w} height={h} aria-hidden="true">
      <polyline points={pts.slice(0, pre).join(' ')} fill="none" stroke="#9aa4a0" strokeWidth={1.4} />
      <polyline points={pts.slice(Math.max(0, pre - 1)).join(' ')} fill="none" stroke="#1f5a46" strokeWidth={1.8} />
    </svg>
  );
}

// ---------------------------------------------------------------- economy
const ECON_TABS = [
  { id: 'overview', name: 'Overview' },
  { id: 'gdp', name: 'GDP and Growth' },
  { id: 'prices', name: 'Prices and Inflation' },
  { id: 'rates', name: 'Interest Rates and Debt' },
  { id: 'incomes', name: 'Incomes' },
  { id: 'wealth', name: 'Wealth' },
  { id: 'jobs', name: 'Jobs' },
  { id: 'business', name: 'Business Environment' },
];
export function Economy({ sub, setSub }: { sub: string; setSub: (s: string) => void }) {
  return (
    <>
      <PageHead title="Economy" text="The Australian economy: every number here comes from the simulation, and laws in force flow through at each yearly update." />
      <SubTabs tabs={ECON_TABS} value={sub || 'overview'} onChange={setSub} />
      {(!sub || sub === 'overview') && <EconOverview setSub={setSub} />}
      {sub === 'gdp' && <EconGdp />}
      {sub === 'prices' && <EconPrices />}
      {sub === 'rates' && <EconRates />}
      {sub === 'incomes' && <EconIncomes />}
      {sub === 'wealth' && <EconWealth />}
      {sub === 'jobs' && <EconJobs />}
      {sub === 'business' && <EconBusiness />}
    </>
  );
}
function EconOverview({ setSub }: { setSub: (s: string) => void }) {
  const cards: [string, string][] = [['growth', 'gdp'], ['gdp.pc', 'gdp'], ['inc.median', 'incomes'], ['inflation', 'prices'], ['unemployment', 'jobs'], ['cashRate', 'rates'], ['bond10', 'rates'], ['debt.net', 'rates'], ['biz.score', 'business']];
  return (
    <>
      <div className="st-cards">
        {cards.map(([k, t]) => (
          <StatCard key={k} k={k} onClick={() => setSub(t)} />
        ))}
      </div>
      <div className="st-split">
        <Panel title="Growth, Inflation and Unemployment Since 2016" info="The three numbers that matter most to voters. The shaded band is the Reserve Bank’s 2–3% inflation target.">
          <KeyChart keys={['growth', 'inflation', 'unemployment']} band={[2, 3]} zero />
        </Panel>
        <Panel>
          <Drivers k="growth" />
        </Panel>
      </div>
      <Panel title="World Conditions" info="Things the government can’t control directly but that move the economy and the budget.">
        <div className="st-cards small">
          {['ext.ironOre', 'ext.coal', 'ext.lng', 'ext.aud'].map((k) => (
            <StatCard key={k} k={k} compact />
          ))}
        </div>
      </Panel>
    </>
  );
}
function EconGdp() {
  const { get, compare } = useStats();
  const [sel, setSel] = useState('gdp.cons');
  const parts: [string, string][] = [['cons', 'Household Consumption'], ['inv', 'Investment'], ['gov', 'Government Spending'], ['exp', 'Exports'], ['imp', 'Imports (Subtracted)']];
  return (
    <>
      <div className="st-cards">
        {['growth', 'gdp', 'gdp.pc'].map((k) => (
          <StatCard key={k} k={k} />
        ))}
      </div>
      <Panel title="GDP by Expenditure" info="GDP = consumption + investment + government spending + exports − imports. Click a row to see what is driving it.">
        <table className="st-table click">
          <thead>
            <tr>
              <th>Component</th>
              <th className="num">Amount</th>
              <th className="num">Change since {compare}</th>
              <th className="num">Share of GDP</th>
            </tr>
          </thead>
          <tbody>
            {parts.map(([id, name]) => (
              <tr key={id} className={sel === 'gdp.' + id ? 'on' : ''} onClick={() => setSel('gdp.' + id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSel('gdp.' + id)}>
                <td>
                  {name} <InfoTip text={meta('gdp.' + id).info} label={name} />
                </td>
                <td className="num">{fmt(get('gdp.' + id), 'bn')}</td>
                <td className="num">
                  <Change k={'gdp.' + id} now={get('gdp.' + id)} then={get('gdp.' + id, compare)} />
                </td>
                <td className="num">{fmt(get(`gdp.${id}Share`), 'pct')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      <div className="st-split">
        <Panel>
          <Drivers k={sel} title={`What is driving ${meta(sel).label.toLowerCase()}`} />
        </Panel>
        <Panel title="GDP and GDP per Person">
          <KeyChart keys={['gdp']} />
          <KeyChart keys={['gdp.pc']} height={160} />
        </Panel>
      </div>
    </>
  );
}
function EconPrices() {
  const { get } = useStats();
  const rows = CPI_CATS.map((c) => ({ label: c.name, value: get('cpi.c.' + c.id) ?? 0, text: `${(get('cpi.c.' + c.id) ?? 0).toFixed(2)} pts`, sub: `prices ${fmt(get('cpi.p.' + c.id), 'pct')}`, color: (get('cpi.p.' + c.id) ?? 0) > 4 ? '#b3261e' : (get('cpi.p.' + c.id) ?? 0) < 1 ? '#3b6fb6' : '#1f5a46' }));
  return (
    <>
      <div className="st-cards">
        <StatCard k="inflation" />
        <StatCard k="cpi.trimmed" />
        <div className="st-card">
          <div className="st-card-top">
            <span className="st-card-label">RBA Target Band</span>
            <InfoTip text="The Reserve Bank aims to keep inflation between 2 and 3% on average, at the midpoint over time." />
          </div>
          <div className="st-card-val">2–3%</div>
          <div className="st-card-foot">
            <span className={`st-chg ${(get('inflation') ?? 0) > 3 ? 'bad' : (get('inflation') ?? 0) < 2 ? 'flat' : 'good'}`}>{(get('inflation') ?? 0) > 3 ? 'Above target' : (get('inflation') ?? 0) < 2 ? 'Below target' : 'Within target'}</span>
          </div>
        </div>
      </div>
      <div className="st-split">
        <Panel title="Inflation Against the Target Band">
          <KeyChart keys={['inflation', 'cpi.trimmed']} band={[2, 3]} zero />
        </Panel>
        <Panel>
          <Drivers k="inflation" />
        </Panel>
      </div>
      <Panel title="Contribution to Inflation by Category" info="Each category’s weight in the CPI basket times its price change. Bars are percentage points of headline inflation; the small figure is that category’s own price rise.">
        <Bars rows={rows} unit="pct" />
      </Panel>
    </>
  );
}
function EconRates() {
  return (
    <>
      <div className="st-cards">
        {['cashRate', 'bond10', 'mortgage', 'debt.gross', 'debt.net', 'debt.pp', 'debt.interest'].map((k) => (
          <StatCard key={k} k={k} />
        ))}
      </div>
      <p className="st-note">The cash rate is set by the Reserve Bank board in response to inflation and unemployment, not by the government. Bond yields rise with debt and deficits.</p>
      <div className="st-split">
        <Panel title="Cash Rate and 10-Year Bond Yield">
          <KeyChart keys={['cashRate', 'bond10']} zero />
        </Panel>
        <Panel>
          <Drivers k="bond10" />
        </Panel>
      </div>
      <div className="st-split">
        <Panel title="Debt to GDP">
          <KeyChart keys={['debt.gross', 'debt.net']} zero />
        </Panel>
        <Panel>
          <Drivers k="debt.gross" title="What Is Moving Gross Debt" />
        </Panel>
      </div>
    </>
  );
}
function EconIncomes() {
  const { get, compare } = useStats();
  const S = useSet();
  const [grp, setGrp] = useState('d5');
  const max = Math.max(...INCOME_GROUPS.slice(0, 10).map((g) => Math.max(get('inc.pre.' + g.id) ?? 0, get('inc.post.' + g.id) ?? 0)));
  const brackets = [
    [`$0 – $${S('it.free').toLocaleString('en-AU')}`, 'Nil', 0],
    [`$${(S('it.free') + 1).toLocaleString('en-AU')} – $45,000`, `${S('it.r1')}%`, get('tax.bracket.0')],
    [`$45,001 – $${S('it.t3').toLocaleString('en-AU')}`, `${S('it.r2')}%`, get('tax.bracket.1')],
    [`$${(S('it.t3') + 1).toLocaleString('en-AU')} – $${S('it.t4').toLocaleString('en-AU')}`, `${S('it.r3')}%`, get('tax.bracket.2')],
    [`Over $${S('it.t4').toLocaleString('en-AU')}`, `${S('it.r4')}%`, get('tax.bracket.3')],
  ] as const;
  return (
    <>
      <div className="st-cards">
        {['inc.median', 'inc.awe', 'wages', 'wages.real'].map((k) => (
          <StatCard key={k} k={k} />
        ))}
      </div>
      <div className="st-split">
        <Panel title="Before and After Tax, by Income Group" info="After-tax income takes off income tax and the Medicare levy, and adds Centrelink payments, Family Tax Benefit, Rent Assistance and the value of Medicare. Click a group to chart its history. The top 1% and 0.1% are in the table below.">
          <div className="st-pairs">
            {INCOME_GROUPS.slice(0, 10).map((g) => {
              const pre = get('inc.pre.' + g.id) ?? 0;
              const post = get('inc.post.' + g.id) ?? 0;
              return (
                <button key={g.id} className={`st-pair ${grp === g.id ? 'on' : ''}`} onClick={() => setGrp(g.id)}>
                  <span className="st-pair-label">{g.name}</span>
                  <span className="st-pair-bars">
                    <span className="pre" style={{ width: `${(pre / max) * 100}%` }} />
                    <span className="post" style={{ width: `${(post / max) * 100}%` }} />
                  </span>
                  <span className="st-pair-val">
                    {fmt(pre, 'aud')} → <b>{fmt(post, 'aud')}</b>
                    <small className={post >= pre ? 'pos-t' : 'neg-t'}>
                      {post >= pre ? '+' : '−'}
                      {fmt(Math.abs(post - pre), 'aud')}
                    </small>
                  </span>
                </button>
              );
            })}
            <div className="st-legend">
              <span>
                <i style={{ background: '#c9d6d0' }} />
                Before tax
              </span>
              <span>
                <i style={{ background: '#1f5a46' }} />
                After tax and payments
              </span>
            </div>
          </div>
        </Panel>
        <Panel title={`History: ${INCOME_GROUPS.find((g) => g.id === grp)?.name}`} right={
          <select className="input sm st-select" value={grp} onChange={(e) => setGrp(e.target.value)} aria-label="Income group">
            {INCOME_GROUPS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        }>
          <KeyChart keys={['inc.pre.' + grp, 'inc.post.' + grp]} names={['Before Tax', 'After tax and payments']} />
        </Panel>
      </div>
      <div className="st-split">
        <Panel>
          <Drivers k="inc.post" title="What Is Moving After-Tax Incomes" />
        </Panel>
        <Panel title="Income Tax Rates and Brackets" right={<BuilderButton area="incomeTax" />}>
          <table className="st-table">
            <thead>
              <tr>
                <th>Taxable Income</th>
                <th className="num">Rate</th>
                <th className="num">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {brackets.map(([band, rate, rev]) => (
                <tr key={band}>
                  <td>{band}</td>
                  <td className="num">{rate}</td>
                  <td className="num">{rev ? fmt(rev as number, 'bn') : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted">Plus the {S('ml')}% Medicare levy. Low income tax offset up to ${Math.round(S('it.lito'))}. Award wage: {fmt(get('jobs.minwage'), 'hr')} (change since {compare}: <Change k="jobs.minwage" now={get('jobs.minwage')} then={get('jobs.minwage', compare)} plain />).</p>
          <table className="st-table">
            <thead>
              <tr>
                <th>Group</th>
                <th className="num">Before Tax</th>
                <th className="num">After Tax</th>
              </tr>
            </thead>
            <tbody>
              {INCOME_GROUPS.slice(10).map((g) => (
                <tr key={g.id}>
                  <td>{g.name}</td>
                  <td className="num">{fmt(get('inc.pre.' + g.id), 'aud')}</td>
                  <td className="num">{fmt(get('inc.post.' + g.id), 'aud')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </>
  );
}
function EconWealth() {
  const { get, compare } = useStats();
  const [k, setK] = useState('wealth.top10');
  const groups: [string, string, number][] = [['b50', 'Bottom 50%', 5.4], ['m40', 'Middle 40%', 4.32], ['p90', '90–99%', 0.972], ['p99', 'Top 1%', 0.0972], ['p999', 'Top 0.1%', 0.0108]];
  const total = get('wealth.total') ?? 0;
  return (
    <>
      <div className="st-cards">
        {['wealth.total', 'wealth.median', 'wealth.top10', 'wealth.top1', 'housePrice', 'superReturn'].map((key) => (
          <StatCard key={key} k={key} onClick={['wealth.total', 'wealth.top10', 'wealth.top1', 'housePrice'].includes(key) ? () => setK(key === 'wealth.top1' ? 'wealth.top10' : key === 'housePrice' ? 'housePriceGrowth' : key) : undefined} active={k === key} />
        ))}
      </div>
      <div className="st-split">
        <Panel title="Who Owns the Wealth" info="Share of all household wealth held by each group of households.">
          <Donut unit="pct" slices={groups.map(([g, n]) => ({ label: n, value: get('wealth.share.' + g) ?? 0 }))} center={<b>{fmt(total, 'tn')}</b>} />
        </Panel>
        <Panel title="Wealth Concentration over Time">
          <KeyChart keys={['wealth.top10', 'wealth.top1']} />
        </Panel>
      </div>
      <Panel title="Wealth by Group">
        <table className="st-table">
          <thead>
            <tr>
              <th>Group</th>
              <th className="num">Total Wealth</th>
              <th className="num">Per Household</th>
              <th className="num">Share</th>
              <th className="num">Change in share since {compare}</th>
            </tr>
          </thead>
          <tbody>
            {groups.map(([g, n, hh]) => {
              const sh = get('wealth.share.' + g) ?? 0;
              return (
                <tr key={g}>
                  <td>{n}</td>
                  <td className="num">{fmt((sh / 100) * total, 'tn')}</td>
                  <td className="num">{fmt(((sh / 100) * total * 1e6) / hh / 1000, 'audk')}</td>
                  <td className="num">{fmt(sh, 'pct')}</td>
                  <td className="num">
                    <Change k={'wealth.share.' + g} now={sh} then={get('wealth.share.' + g, compare)} plain />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>
      <div className="st-split">
        <Panel title="What Households Own">
          <Bars unit="tn" rows={[['wealth.housing', 'Housing'], ['wealth.super', 'Superannuation'], ['wealth.other', 'Shares, deposits and other']].map(([key, n]) => ({ label: n, value: get(key) ?? 0 }))} />
        </Panel>
        <Panel>
          <Drivers k={k} />
        </Panel>
      </div>
    </>
  );
}
function EconJobs() {
  const { get } = useStats();
  const lfUn = get('lf.unemployed') ?? 0;
  const lfUnder = get('lf.under') ?? 0;
  const emp = (get('jobs.employed') ?? 0) * 1000;
  return (
    <>
      <MetricExplorer keys={['unemployment', 'jobs.under', 'jobs.partic', 'jobs.employed', 'jobs.added', 'jobs.lawDirect', 'jobs.lawIndirect', 'jobs.skilled']} />
      <div className="st-split">
        <Panel title="The Labour Force" info="Everyone aged 15 and over, by work status.">
          <Donut
            unit="k"
            slices={[
              { label: 'Employed, Enough Hours', value: emp - lfUnder },
              { label: 'Underemployed', value: lfUnder, color: '#c8962a' },
              { label: 'Unemployed', value: lfUn, color: '#b3261e' },
              { label: 'Not in the Labour Force', value: (get('lf.nilf') ?? 0) * 1000, color: '#9aa4a0' },
            ]}
          />
        </Panel>
        <Panel title="Causes of Unemployment" info="Unemployment split by cause, in percentage points of the labour force.">
          <Bars unit="pct" sort={false} rows={['ue.frictional', 'ue.structural', 'ue.seasonal', 'ue.cyclical'].map((k) => ({ label: meta(k).label, value: get(k) ?? 0, sub: meta(k).info }))} />
          <h4 className="st-h4">Skilled And Unskilled Workers</h4>
          <Bars unit="pct" sort={false} rows={[{ label: 'Skilled (Degree, Diploma or Trade)', value: get('jobs.skilled') ?? 0 }, { label: 'Without Post-School Qualifications', value: 100 - (get('jobs.skilled') ?? 0), color: '#9aa4a0' }]} max={100} />
        </Panel>
      </div>
    </>
  );
}
function EconBusiness() {
  const { get } = useStats();
  return (
    <>
      <div className="st-cards">
        <StatCard k="biz.score" />
      </div>
      <div className="st-split">
        <Panel title="What Makes Up the Score" info="Each factor scores points up to a maximum. The faint bar is the maximum possible.">
          <div className="st-bars">
            {BIZ_FACTORS.map((f) => {
              const v = get('biz.f.' + f.id) ?? 0;
              return (
                <div key={f.id} className="st-bar">
                  <span className="st-bar-label">
                    {f.name} <InfoTip text={f.info} label={f.name} />
                  </span>
                  <span className="st-bar-track">
                    <span style={{ width: `${(f.max / 12) * 100}%`, background: '#e3eee9' }} />
                    <span style={{ width: `${(v / 12) * 100}%`, background: v / f.max < 0.4 ? '#b3261e' : v / f.max > 0.7 ? '#1b7f4b' : '#1f5a46' }} />
                  </span>
                  <span className="st-bar-val">
                    {v.toFixed(1)} / {f.max}
                  </span>
                </div>
              );
            })}
          </div>
        </Panel>
        <Panel>
          <Drivers k="biz.score" />
          <KeyChart keys={['biz.score']} height={160} />
        </Panel>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- taxes
function rateText(id: string, S: (k: string) => number, cpi: number) {
  switch (id) {
    case 'income': return `${S('it.r1')}% · ${S('it.r2')}% · ${S('it.r3')}% · ${S('it.r4')}%`;
    case 'company': return `${S('co.large')}% (${S('co.small')}% small business)`;
    case 'gst': return `${S('gst')}%${S('gst.base') ? ', fresh food taxed' : ''}`;
    case 'medicare': return `${S('ml')}%`;
    case 'cgt': return `${S('cgt')}% discount`;
    case 'super': return `${S('sup.tax')}%${S('div296') ? ' + 30% over $3m' : ''}`;
    case 'fuel': return settingText('ex.fuel', S('ex.fuel'), cpi);
    case 'tobacco': return `${settingText('ex.tob', S('ex.tob'), cpi)} a stick`;
    case 'alcohol': return `${settingText('ex.alc', S('ex.alc'), cpi)}/L · WET ${S('wet')}%`;
    case 'fbt': return `${S('fbt')}%`;
    case 'prrt': return `${S('prrt')}%`;
    case 'lct': return `${S('lct')}%`;
    case 'customs': return `${S('tariff')}%`;
    case 'mls': return `${S('mls')}%`;
    case 'carbon': return S('env.carbon') ? `$${S('env.carbon')} a tonne` : 'Not in force';
    default: return '';
  }
}
export function Taxes({ sub, setSub }: { sub: string; setSub: (s: string) => void }) {
  const tabs = [{ id: 'overview', name: 'Overview' }, ...TAXES.filter((t) => t.base > 0).map((t) => ({ id: t.id, name: t.name })), { id: 'concessions', name: 'Concessions' }];
  return (
    <>
      <PageHead title="Taxes" text="Every federal tax: how much it raises, its rate, who pays it and how it is changing. Any rate or threshold can be changed through legislation. State taxes (payroll tax, stamp duty, land tax) will appear with the State level." />
      <SubTabs tabs={tabs} value={sub || 'overview'} onChange={setSub} />
      {(!sub || sub === 'overview') && <TaxOverview setSub={setSub} />}
      {sub === 'concessions' && <Concessions />}
      {TAXES.some((t) => t.id === sub) && <TaxDetail id={sub} />}
    </>
  );
}
function TaxOverview({ setSub }: { setSub: (s: string) => void }) {
  const { get, compare } = useStats();
  const largest = [...TAXES].sort((a, b) => (get('tax.rev.' + b.id) ?? 0) - (get('tax.rev.' + a.id) ?? 0))[0];
  const total = get('tax.total') ?? 1;
  return (
    <>
      <div className="st-cards">
        <StatCard k="tax.total" />
        <StatCard k="tax.gdp" />
        <div className="st-card">
          <div className="st-card-top">
            <span className="st-card-label">Change Since {compare}</span>
          </div>
          <div className="st-card-val">{fmt((get('tax.total') ?? 0) - (get('tax.total', compare) ?? 0), 'bn')}</div>
          <div className="st-card-foot">
            <Change k="tax.total" now={get('tax.total')} then={get('tax.total', compare)} plain />
          </div>
        </div>
        <button className="st-card click" onClick={() => setSub(largest.id)}>
          <div className="st-card-top">
            <span className="st-card-label">Largest Source</span>
          </div>
          <div className="st-card-val sm">{largest.name}</div>
          <div className="st-card-foot">
            <span className="st-chg flat">{fmt(((get('tax.rev.' + largest.id) ?? 0) / total) * 100, 'pct')} of all tax</span>
          </div>
        </button>
      </div>
      <div className="st-split">
        <Panel title="Revenue by Source" info="Click a tax for its rate, who pays it and what is driving it.">
          <Bars unit="bn" rows={TAXES.filter((t) => (get('tax.rev.' + t.id) ?? 0) > 0).map((t) => ({ label: t.name, value: get('tax.rev.' + t.id) ?? 0, sub: `${fmt(((get('tax.rev.' + t.id) ?? 0) / total) * 100, 'pct')} of total`, onClick: () => setSub(t.id) }))} />
        </Panel>
        <Panel title="Total Tax Revenue Since 2016">
          <KeyChart keys={['tax.total']} />
          <KeyChart keys={['tax.gdp']} height={140} />
        </Panel>
      </div>
      <div className="st-split">
        <Panel title="Share of All Tax Paid, by Income Group" info="Every federal tax, assigned to the households that bear it. Company tax is shown as borne by Australian shareholders and workers.">
          <Bars unit="pct" sort={false} rows={INCOME_GROUPS.map((g) => ({ label: g.name, value: get('tax.paidShare.' + g.id) ?? 0, sub: `${(g.pop * 100).toFixed(g.pop < 0.01 ? 1 : 0)}% of adults` }))} />
        </Panel>
        <Panel title="Effective Tax Rate, by Income Group" info="All taxes paid minus cash payments received, as a share of pre-tax income. Groups that receive more in payments than they pay in tax have a negative rate.">
          <table className="st-table">
            <thead>
              <tr>
                <th>Group</th>
                <th className="num">Average Income</th>
                <th className="num">Average Tax Paid</th>
                <th className="num">Net Rate</th>
              </tr>
            </thead>
            <tbody>
              {INCOME_GROUPS.map((g) => {
                const r = get('tax.eff.' + g.id) ?? 0;
                return (
                  <tr key={g.id}>
                    <td>{g.name}</td>
                    <td className="num">{fmt(get('inc.pre.' + g.id), 'aud')}</td>
                    <td className="num">{fmt(get('tax.avg.' + g.id), 'aud')}</td>
                    <td className={`num ${r < 0 ? 'pos-t' : ''}`}>{fmt(r, 'pct')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      </div>
    </>
  );
}
function TaxDetail({ id }: { id: string }) {
  const { get, compare, g, openLaw } = useStats();
  const S = useSet();
  const [table, setTable] = useState(false);
  const t = TAXES.find((x) => x.id === id)!;
  const cpi = (get('cpi.idx') ?? 100) / 100;
  const key = 'tax.rev.' + id;
  const related = allLaws(g).filter((l) => l.area === t.area || (t.id === 'carbon' && l.area === 'environment'));
  const total = get('tax.total') ?? 1;
  return (
    <>
      <div className="st-tax-head">
        <div>
          <h2>{titleCase(t.name)}</h2>
          <p>{t.who}</p>
        </div>
        <BuilderButton area={t.area} label="Change This Tax in the Bill Builder" />
      </div>
      <div className="st-cards">
        <StatCard k={key} label="Revenue" />
        <div className="st-card">
          <div className="st-card-top">
            <span className="st-card-label">Current Rate</span>
          </div>
          <div className="st-card-val sm">{rateText(id, S, cpi)}</div>
          <div className="st-card-foot">
            <span className="st-since">{rateText(id, (k2) => get('set.' + k2, compare) ?? SETTING[k2]?.value ?? 0, cpi) === rateText(id, S, cpi) ? `unchanged since ${compare}` : `was ${rateText(id, (k2) => get('set.' + k2, compare) ?? SETTING[k2]?.value ?? 0, cpi)} in ${compare}`}</span>
          </div>
        </div>
        <div className="st-card">
          <div className="st-card-top">
            <span className="st-card-label">Share of All Tax</span>
          </div>
          <div className="st-card-val">{fmt(((get(key) ?? 0) / total) * 100, 'pct')}</div>
        </div>
      </div>
      <div className="st-split">
        <Panel title="Revenue Since 2016">
          <KeyChart keys={[key]} />
        </Panel>
        <Panel>
          <Drivers k={key} title="What Moved Revenue This Year" unit="bn" />
        </Panel>
      </div>
      <div className="st-split">
        <Panel title="Who Pays It" info="Share of this tax collected from each income group." right={<button className="btn sm ghost" onClick={() => setTable(!table)}>{table ? 'Show Chart' : 'Show Table'}</button>}>
          {table ? (
            <table className="st-table">
              <thead>
                <tr>
                  <th>Group</th>
                  <th className="num">Share</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {INCOME_GROUPS.map((gr) => (
                  <tr key={gr.id}>
                    <td>{gr.name}</td>
                    <td className="num">{fmt(get(`tax.by.${id}.${gr.id}`), 'pct')}</td>
                    <td className="num">{fmt(((get(`tax.by.${id}.${gr.id}`) ?? 0) / 100) * (get(key) ?? 0), 'bn')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Bars unit="pct" sort={false} rows={INCOME_GROUPS.map((gr) => ({ label: gr.name, value: get(`tax.by.${id}.${gr.id}`) ?? 0 }))} />
          )}
        </Panel>
        <Panel title="Laws That Set or Changed It">
          {related.length ? (
            <div className="st-lawlist">
              {related.map((l) => (
                <button key={l.id} className="st-lawrow" onClick={() => openLaw(l.id)}>
                  <span>
                    <b>{l.name}</b>
                    <small>{l.year ? `${l.year} · ` : ''}{l.by}</small>
                  </span>
                  <StatusChip s={l.status} />
                </button>
              ))}
            </div>
          ) : (
            <p className="small muted">No laws on record yet.</p>
          )}
          <TaxExtras id={id} />
        </Panel>
      </div>
    </>
  );
}
function TaxExtras({ id }: { id: string }) {
  const { get } = useStats();
  const S = useSet();
  const cpi = (get('cpi.idx') ?? 100) / 100;
  const rows: [string, string][] = [];
  if (id === 'income') {
    rows.push(['Tax-free threshold', settingText('it.free', S('it.free'))], ['Revenue from the 16% Bracket', fmt(get('tax.bracket.0'), 'bn')], ['Revenue from the 30% Bracket', fmt(get('tax.bracket.1'), 'bn')], ['Revenue from the 37% Bracket', fmt(get('tax.bracket.2'), 'bn')], ['Revenue from the Top Bracket', fmt(get('tax.bracket.3'), 'bn')]);
  }
  if (id === 'company') rows.push(['Large Companies (About 75% of Revenue)', fmt((get('tax.rev.company') ?? 0) * 0.75, 'bn')], ['Small and Medium Businesses', fmt((get('tax.rev.company') ?? 0) * 0.25, 'bn')], ['Business environment: company tax score', `${(get('biz.f.companyTax') ?? 0).toFixed(1)} / 12`], ['Investment Share of GDP', fmt(get('gdp.invShare'), 'pct')]);
  if (id === 'gst') rows.push(['Exempt', S('gst.base') ? 'Nothing: fresh food, health and education are taxed' : 'Fresh food, health, education, exports'], ['Passed to the States', '100%'], ['Bottom 10% pay as a share of income', fmt((((get('tax.by.gst.d1') ?? 0) / 100) * (get('tax.rev.gst') ?? 0) * 1e9) / (22.4e6 * 0.1) / (get('inc.pre.d1') ?? 1) * 100, 'pct')], ['Top 10% pay as a share of income', fmt((((get('tax.by.gst.p90') ?? 0) / 100) * (get('tax.rev.gst') ?? 0) * 1e9) / (22.4e6 * 0.09) / (get('inc.pre.p90') ?? 1) * 100, 'pct')]);
  if (id === 'cgt') rows.push(['Main Residence Exemption (Cost)', fmt(get('conc.home'), 'bn')], ['Negative Gearing', settingText('ng', S('ng'))], ['Negative Gearing (Cost)', fmt(get('conc.ng'), 'bn')], ['House Price Growth', fmt(get('housePriceGrowth'), 'pct')]);
  if (id === 'super') rows.push(['Superannuation Guarantee', `${S('sg')}%`], ['Super Concessions (Cost)', fmt(get('conc.super'), 'bn')], ['Super Fund Returns', fmt(get('superReturn'), 'pct')]);
  if (id === 'fuel') rows.push(['Excise in a Litre of Petrol', settingText('ex.fuel', S('ex.fuel'), cpi)], ['Petrol Price Change This Year', fmt(get('cpi.p.petrol'), 'pct')], ['Heavy vehicle and farm fuel tax credits (paid back)', fmt((get('tax.rev.fuel') ?? 0) * 0.36, 'bn')], ['Net Fuel Excise', fmt((get('tax.rev.fuel') ?? 0) * 0.64, 'bn')]);
  if (id === 'tobacco') rows.push(['Daily Smokers', fmt(get('h.smoking'), 'pct')], ['Estimated Illicit Share of the Market', fmt(Math.min(60, 25 + ((S('ex.tob') / 1.45 - 1) * 40)), 'pct')]);
  if (id === 'alcohol') rows.push(['Wine equalisation tax', `${S('wet')}% of the wholesale price`], ['Spirits excise', `${settingText('ex.alc', S('ex.alc'), cpi)} a litre of alcohol`]);
  if (id === 'mls') rows.push(['Private Hospital Cover', fmt(get('h.private'), 'pct')], ['Surcharge rate', `${S('mls')}% on average`]);
  if (id === 'prrt') rows.push(['Commodity Price Index', fmt(get('ext.commodity'), 'idx')], ['LNG price', fmt(get('ext.lng'), 'mmbtu')]);
  if (id === 'customs') rows.push(['Imports', fmt(get('gdp.imp'), 'bn')], ['Clothing Price Change This Year', fmt(get('cpi.p.clothing'), 'pct')]);
  if (id === 'fbt' || id === 'lct') rows.push(['Revenue History', 'See chart']);
  if (!rows.length) return null;
  return (
    <table className="st-table" style={{ marginTop: 10 }}>
      <tbody>
        {rows.map(([a, b]) => (
          <tr key={a}>
            <td>{a}</td>
            <td className="num">{b}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function Concessions() {
  const { get } = useStats();
  const S = useSet();
  const [sel, setSel] = useState(CONCESSIONS[0].id);
  const c = CONCESSIONS.find((x) => x.id === sel)!;
  const AREA: Record<string, string> = { lito: 'incomeTax', ng: 'housing', frank: 'investment', super: 'investment', cgtd: 'investment' };
  return (
    <>
      <div className="st-split">
        <Panel title="What Each Concession Costs" info="Revenue forgone each year. Click a concession to see who benefits.">
          <Bars unit="bn" rows={CONCESSIONS.map((x) => ({ label: x.name, value: get('conc.' + x.id) ?? 0, sub: x.setting ? settingText(x.setting, S(x.setting)) : undefined, onClick: () => setSel(x.id) }))} />
        </Panel>
        <Panel title={`Who benefits: ${c.name}`} info={c.info} right={AREA[c.id] && <BuilderButton area={AREA[c.id]} label="Change It" />}>
          <Bars unit="pct" sort={false} rows={INCOME_GROUPS.map((g, i) => ({ label: g.name, value: c.shares[i] * 100 }))} />
        </Panel>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- simple category pages
function Explorer({ title, text, keys, band, children }: { title: string; text: string; keys: string[]; band?: Record<string, [number, number]>; children?: React.ReactNode }) {
  return (
    <>
      <PageHead title={title} text={text} />
      <MetricExplorer keys={keys} band={band} />
      {children}
    </>
  );
}

export function Population() {
  const { get } = useStats();
  return (
    <Explorer title="Population" text="How many Australians there are, how fast the population is growing and where people live." keys={['pop', 'pop.growth', 'mig.nom', 'pop.natural', 'pop.seniors']}>
      <div className="st-split">
        <Panel title="Age Groups">
          <Donut unit="pct" slices={[{ label: 'Young People (0–24)', value: get('pop.youth') ?? 0 }, { label: 'Working Age (25–64)', value: get('pop.working') ?? 0 }, { label: 'Seniors (65+)', value: get('pop.seniors') ?? 0 }]} />
        </Panel>
        <Panel title="Population by State and Territory">
          <Bars unit="m" rows={['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'].map((id) => ({ label: meta('pop.state.' + id).label, value: get('pop.state.' + id) ?? 0 }))} />
        </Panel>
      </div>
    </Explorer>
  );
}
export function Employment() {
  const { get } = useStats();
  return (
    <Explorer title="Employment" text="Jobs, unemployment, participation, wages and the minimum wage." keys={['unemployment', 'jobs.under', 'jobs.partic', 'wages', 'jobs.minwage', 'jobs.added', 'jobs.lawDirect', 'jobs.lawIndirect']}>
      <div className="st-split">
        <Panel title="Causes of Unemployment">
          <Bars unit="pct" sort={false} rows={['ue.frictional', 'ue.structural', 'ue.seasonal', 'ue.cyclical'].map((k) => ({ label: meta(k).label, value: get(k) ?? 0, sub: meta(k).info }))} />
        </Panel>
        <Panel title="Wages and Prices">
          <KeyChart keys={['wages', 'inflation']} zero />
        </Panel>
      </div>
    </Explorer>
  );
}
export function Budget() {
  const { get, go, snap } = useStats();
  const [sel, setSel] = useState('bud.balance');
  return (
    <>
      <PageHead title="Budget and Debt" text="Revenue, spending, the surplus or deficit and Commonwealth debt. Every bill’s cost lands here." />
      <div className="st-cards">
        {['bud.balance', 'bud.balancePct', 'bud.rev', 'bud.spend', 'debt.gross', 'debt.net', 'debt.interest', 'bud.rating'].map((k) => (
          <StatCard key={k} k={k} onClick={['bud.balance', 'debt.gross'].includes(k) ? () => setSel(k) : undefined} active={sel === k} />
        ))}
      </div>
      <div className="st-split">
        <Panel title="Budget Balance and Debt (% of GDP)">
          <KeyChart keys={['bud.balancePct']} zero />
          <KeyChart keys={['debt.gross', 'debt.net']} height={160} zero />
        </Panel>
        <Panel>
          <Drivers k={sel} />
        </Panel>
      </div>
      <div className="st-split">
        <Panel title="Spending by Portfolio" info="Click a portfolio to see the laws adding to it.">
          <Bars unit="bn" rows={PORTFOLIOS.map((p) => ({ label: p.name, value: get('spend.' + p.id) ?? 0, onClick: () => setSel('spend.' + p.id) }))} />
        </Panel>
        <div>
          <Panel title="Forward Estimates" info="Projected budget balance over the next four years, including laws already passed that are still phasing in.">
            <Bars unit="pct" sort={false} signed rows={[1, 2, 3, 4].map((i) => ({ label: `${snap.year + i - 1}–${String((snap.year + i) % 100).padStart(2, '0')}`, value: get('bud.fe.' + i) ?? 0, color: (get('bud.fe.' + i) ?? 0) >= 0 ? '#1b7f4b' : '#b3261e' }))} />
          </Panel>
          <Panel title="Revenue">
            <Bars unit="bn" rows={[...TAXES.slice(0, 5).map((t) => ({ label: t.name, value: get('tax.rev.' + t.id) ?? 0, onClick: () => go('taxes', t.id) })), { label: 'Other Taxes', value: TAXES.slice(5).reduce((a, t) => a + (get('tax.rev.' + t.id) ?? 0), 0), onClick: () => go('taxes') }, { label: 'Non-Tax Revenue', value: get('bud.nonTax') ?? 0 }]} />
          </Panel>
          <Panel title="Payments to the States" info={meta('states.payments').info}>
            <div className="row between">
              <span>GST and grants</span>
              <b>{fmt(get('states.payments'), 'bn')}</b>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
export function Poverty() {
  const { get } = useStats();
  const S = useSet();
  const cpi = (get('cpi.idx') ?? 100) / 100;
  const rows: [string, string, string, string][] = [
    ['JobSeeker', 'w.js', 'rcp.js', 'prog.js'],
    ['Age Pension', 'w.pen', 'rcp.pen', 'prog.pen'],
    ['Disability Support Pension', 'w.dsp', 'rcp.dsp', 'prog.dsp'],
    ['Family Tax Benefit', 'w.ftb', 'rcp.ftb', 'prog.ftb'],
    ['Rent Assistance', 'w.cra', 'rcp.cra', 'prog.cra'],
  ];
  return (
    <Explorer title="Poverty and Welfare" text="How many Australians live in poverty, and how much the payments system reduces it." keys={['pov.rate', 'pov.child', 'pov.retiree', 'pov.effect']}>
      <div className="st-split">
        <Panel title="Poverty Removed by Each Payment" info="Percentage points of poverty each payment removes. Without any payments the poverty rate would be the ‘before payments’ figure.">
          <Bars unit="pct" rows={Object.keys(PAY_NAME).map((id) => ({ label: PAY_NAME[id], value: get('pov.fx.' + id) ?? 0 }))} />
          <p className="small muted">Poverty before payments: {fmt(get('pov.before'), 'pct')} · after: {fmt(get('pov.rate'), 'pct')}</p>
        </Panel>
        <Panel title="Payment Rates" right={<BuilderButton area="welfare" />}>
          <table className="st-table">
            <thead>
              <tr>
                <th>Payment</th>
                <th className="num">Rate</th>
                <th className="num">Recipients</th>
                <th className="num">Cost</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([n, set, rcp, prog]) => (
                <tr key={n}>
                  <td>{n}</td>
                  <td className="num">{settingText(set, S(set), cpi)}/fn</td>
                  <td className="num">{rcp === 'rcp.pen' ? fmt(get(rcp), 'm') : fmt(get(rcp), 'k')}</td>
                  <td className="num">{fmt(get(prog), 'bn')}</td>
                </tr>
              ))}
              <tr>
                <td>Pension age</td>
                <td className="num">{S('w.penAge')}</td>
                <td />
                <td />
              </tr>
            </tbody>
          </table>
        </Panel>
      </div>
    </Explorer>
  );
}
export function Housing() {
  const { get } = useStats();
  return (
    <Explorer title="Housing and Homelessness" text="Home ownership, rents, new supply and homelessness." keys={['homeless.total', 'home.own', 'rent.afford', 'housing.supply', 'rent.median', 'housePrice']}>
      <div className="st-split">
        <Panel title="Homelessness">
          <Donut unit="k" slices={[{ label: 'Sheltered (Supported, Couch Surfing, Crowded)', value: get('homeless.sheltered') ?? 0 }, { label: 'Sleeping Rough', value: get('homeless.unsheltered') ?? 0, color: '#b3261e' }]} />
        </Panel>
        <Panel title="New Homes Against the National Target" right={<BuilderButton area="housing" />}>
          <Bars unit="k" sort={false} max={260} rows={[{ label: 'Completed This Year', value: get('housing.supply') ?? 0 }, { label: 'National Target (a Year)', value: 240, color: '#c8962a' }]} />
        </Panel>
      </div>
    </Explorer>
  );
}
export function Education() {
  const { get } = useStats();
  return (
    <Explorer title="Education" text="Schools, TAFE and universities." keys={['ed.y12', 'ed.score', 'ed.uni', 'ed.tafeEnrol', 'ed.hecs', 'ed.uniIntl']}>
      <Panel title="School Students by Year Level" right={<BuilderButton area="education" />}>
        <Bars unit="k" sort={false} rows={[['ed.s.k2', 'Foundation to Year 2'], ['ed.s.36', 'Years 3 to 6'], ['ed.s.710', 'Years 7 to 10'], ['ed.s.1112', 'Years 11 and 12']].map(([k, n]) => ({ label: n, value: get(k) ?? 0 }))} />
      </Panel>
    </Explorer>
  );
}
export function Health() {
  return <Explorer title="Health" text="Medicare, hospitals, the PBS, mental health, the NDIS and aged care." keys={['h.bulk', 'h.life', 'h.sat', 'h.edOnTime', 'h.elective', 'h.gpDelay', 'h.private', 'h.pbsListed', 'h.pbsCost', 'h.mental', 'h.aged', 'h.ndisPart', 'h.ndisCost', 'h.dental', 'h.smoking', 'h.coverage']} />;
}
export function Crime() {
  const { get } = useStats();
  return (
    <Explorer title="Crime" text="Recorded crime by type, imprisonment and how safe people feel." keys={['cr.rate', 'cr.violent', 'cr.safety', 'cr.incarc', 'cr.indig', 'cr.reoffend']}>
      <Panel title="Crime by Type (per 100,000 People)" right={<BuilderButton area="justice" />}>
        <Bars unit="rate" rows={['violent', 'property', 'drug', 'fdv', 'cyber', 'fraud', 'organised'].map((id) => ({ label: meta('cr.' + id).label, value: get('cr.' + id) ?? 0 }))} />
      </Panel>
    </Explorer>
  );
}
export function Infrastructure() {
  const { get } = useStats();
  return (
    <Explorer title="Infrastructure" text="Roads, public transport, freight, broadband, energy and water." keys={['inf.score', 'inf.congestion', 'inf.spend', 'inf.power', 'inf.nbnSpeed', 'inf.grid']}>
      <Panel title="Infrastructure Scores" right={<BuilderButton area="infrastructure" />}>
        <Bars unit="score" max={100} rows={['inf.roads', 'inf.pt', 'inf.freight', 'inf.ports', 'inf.grid', 'inf.water'].map((k) => ({ label: meta(k).label, value: get(k) ?? 0 }))} />
        <p className="small muted">NBN coverage {fmt(get('inf.nbnCov'), 'pct')} · city–regional gap {get('inf.regionGap')} points</p>
      </Panel>
    </Explorer>
  );
}
export function Environment() {
  const S = useSet();
  return (
    <Explorer title="Environment" text="Emissions, renewable energy and pollution." keys={['env.emissions', 'env.renew', 'env.pollution']}>
      <Panel title="Climate Settings" right={<BuilderButton area="environment" />}>
        <table className="st-table">
          <tbody>
            {['env.target', 'env.carbon', 'env.subsidy'].map((k) => (
              <tr key={k}>
                <td>{SETTING[k].label}</td>
                <td className="num">{settingText(k, S(k))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </Explorer>
  );
}
export function Immigration() {
  const { get } = useStats();
  return (
    <Explorer title="Immigration" text="Net overseas migration, the visa program and the humanitarian intake." keys={['mig.nom', 'mig.popShare', 'mig.perm', 'mig.skillsFilled', 'mig.boats', 'mig.citizen']}>
      <div className="st-split">
        <Panel title="Visa Intake by Stream" right={<BuilderButton area="immigration" />}>
          <Bars unit="k" rows={['mig.skilled', 'mig.family', 'mig.student', 'mig.tempSkilled', 'mig.whm', 'mig.hum'].map((k) => ({ label: meta(k).label, value: get(k) ?? 0 }))} />
        </Panel>
        <Panel title="Borders and Settlement">
          <table className="st-table">
            <tbody>
              {['mig.boats', 'mig.offshore', 'mig.citizen', 'mig.regional'].map((k) => (
                <tr key={k}>
                  <td>
                    {meta(k).label} <InfoTip text={meta(k).info} />
                  </td>
                  <td className="num">{fmt(get(k), meta(k).unit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </Explorer>
  );
}
export function Defence() {
  const { get, g } = useStats();
  return (
    <Explorer title="Defence" text="Defence spending, the ADF, readiness and AUKUS." keys={['def.pct', 'def.personnel', 'def.ready', 'def.aukus', 'def.industry']}>
      <div className="st-split">
        <Panel title="Spending by Branch" right={<BuilderButton area="defence" />}>
          <Donut unit="bn" slices={['def.army', 'def.navy', 'def.air', 'def.cyber'].map((k) => ({ label: meta(k).label, value: get(k) ?? 0 }))} />
        </Panel>
        <Panel title="Approval of Defence Policy, by Party Voted for">
          <Bars unit="pct" max={100} rows={BLOCS.map((b) => ({ label: b.name, value: get('def.appr.' + b.id) ?? 0, color: b.id === 'OTH' ? '#7b8a83' : partyColor(g, b.id === 'COAL' ? 'LIB' : b.id) }))} />
        </Panel>
      </div>
    </Explorer>
  );
}
export function Departments() {
  const { get, g } = useStats();
  const [sel, setSel] = useState(DEPARTMENTS[0].id);
  const minister = (role: string) => {
    const p = role === 'Prime Minister' ? g.people[g.government.pmId] : g.people[g.government.ministry.find((m) => m.role === role)?.personId ?? ''];
    return p ? `${p.first} ${p.last}` : 'Vacant';
  };
  return (
    <>
      <PageHead title="Departments" text="How well each federal department is performing, scored out of 100. Click a department to see why." />
      <div className="st-split">
        <Panel title="Department Performance">
          <Bars unit="score" max={100} rows={DEPARTMENTS.map((d) => ({ label: d.name, sub: `Minister: ${minister(d.role)}`, value: get('dept.' + d.id) ?? 0, onClick: () => setSel(d.id), color: (get('dept.' + d.id) ?? 0) < 55 ? '#b3261e' : (get('dept.' + d.id) ?? 0) > 70 ? '#1b7f4b' : '#1f5a46' }))} />
        </Panel>
        <Panel>
          <Drivers k={'dept.' + sel} />
          <KeyChart keys={['dept.' + sel]} height={150} />
        </Panel>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- laws
export function StatusChip({ s }: { s: LawEntry['status'] }) {
  const t = { inForce: 'In force', notInForce: 'Not in force', repealed: 'Repealed', before: 'Before parliament' }[s];
  return <span className={`st-status ${s}`}>{t}</span>;
}
export function Laws() {
  const { g, openLaw } = useStats();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | LawEntry['status']>('all');
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const list = useMemo(() => allLaws(g), [g]);
  const filtered = list.filter((l) => (status === 'all' || l.status === status) && (!q || (l.name + ' ' + l.what).toLowerCase().includes(q.toLowerCase())));
  const counts = (s: LawEntry['status']) => list.filter((l) => l.status === s).length;
  return (
    <>
      <PageHead title="Laws" text="Every federal law in the game, grouped by portfolio. Click a law to see what it does, its settings, cost, effects and how each party voted." />
      <div className="st-lawbar">
        <input className="input" placeholder="Search laws" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search laws" />
        <div className="st-filters" role="group" aria-label="Filter by status">
          {(['all', 'inForce', 'notInForce', 'repealed', 'before'] as const).map((s) => (
            <button key={s} className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>
              {s === 'all' ? `All (${list.length})` : `${{ inForce: 'In Force', notInForce: 'Not in Force', repealed: 'Repealed', before: 'Before Parliament' }[s]} (${counts(s)})`}
            </button>
          ))}
        </div>
      </div>
      {LAW_PORTFOLIOS.map((p) => {
        const items = filtered.filter((l) => l.portfolio === p);
        if (!items.length) return null;
        return (
          <section key={p} className="st-panel st-lawgroup">
            <button className="st-lawgroup-head" onClick={() => setClosed((c) => ({ ...c, [p]: !c[p] }))} aria-expanded={!closed[p]}>
              <span>{closed[p] ? '▸' : '▾'}</span>
              <h3>{titleCase(p)}</h3>
              <small>{items.length}</small>
            </button>
            {!closed[p] && (
              <div className="st-lawlist">
                {items.map((l) => (
                  <button key={l.id} className="st-lawrow" onClick={() => openLaw(l.id)}>
                    <span>
                      <b>{l.name}</b>
                      <small>
                        {l.year ? `${l.year} · ` : ''}
                        {l.by ? `${l.by} · ` : ''}
                        {l.cost ? `${l.cost > 0 ? 'raises' : 'costs'} ${fmt(Math.abs(l.cost), 'bn')} a year` : 'no direct cost'}
                      </small>
                    </span>
                    <StatusChip s={l.status} />
                  </button>
                ))}
              </div>
            )}
          </section>
        );
      })}
      {!filtered.length && <p className="muted">No laws match.</p>}
    </>
  );
}

export function LawDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { g, get, go, draft, series } = useStats();
  const law = allLaws(g).find((l) => l.id === id);
  if (!law) return null;
  const b = law.game;
  const supKeys = ['sup.' + law.id, ...BLOCS.map((x) => `sup.${law.id}.${x.id}`)];
  const hasSup = series('sup.' + law.id).length > 0;
  const supHistory = series('sup.' + law.id).length > 1;
  const cpi = (get('cpi.idx') ?? 100) / 100;
  for (const k of supKeys) if (!meta(k).info) defineMeta(k, { label: k === 'sup.' + law.id ? 'All voters' : BLOCS.find((x) => k.endsWith('.' + x.id))!.name, unit: 'pct', info: 'Public support for this law.' });
  return (
    <div className="st-modal" role="dialog" aria-modal="true" aria-label={law.name} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="st-modal-box">
        <header>
          <div>
            <span className="st-eyebrow">{law.portfolio}</span>
            <h2>{law.name}</h2>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <StatusChip s={law.status} />
              {law.year && <span className="small muted">{law.status === 'before' ? 'Introduced' : 'Passed'} {law.year}</span>}
              {law.by && <span className="small muted">· introduced by {law.by}{b ? ` (${g.people[b.sponsorId] ? `${g.people[b.sponsorId].first} ${g.people[b.sponsorId].last}` : ''})` : ''}</span>}
            </div>
          </div>
          <button className="btn ghost icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="st-modal-body">
          <p className="st-lede">{law.what}</p>
          <div className="st-split">
            <div>
              <h4 className="st-h4">Settings</h4>
              {law.settings.length ? (
                <table className="st-table">
                  <tbody>
                    {law.settings.map((k) => (
                      <tr key={k}>
                        <td>{SETTING[k]?.label ?? k}</td>
                        <td className="num">{settingText(k, get('set.' + k) ?? SETTING[k]?.value ?? 0, cpi)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="small muted">No adjustable settings.</p>
              )}
              {b?.provisions && areaOf(b.area) && (
                <p className="small muted">
                  What it changed:{' '}
                  {areaOf(b.area)!
                    .provisions.filter((p) => b.provisions![p.id] !== undefined)
                    .map((p) => `${p.label}: ${describeProvision(p, b.provisions![p.id])}`)
                    .join(' · ')}
                  . {b.startDate ? `Takes effect ${b.startDate.slice(8, 10)}/${b.startDate.slice(5, 7)}/${b.startDate.slice(0, 4)}` : 'Takes effect on Royal Assent'}
                  {b.provisions.phase && b.provisions.phase > 1 ? `, phased in over ${b.provisions.phase} years` : ''}.
                </p>
              )}
              <h4 className="st-h4">Annual Cost</h4>
              <p>
                <b className={law.cost >= 0 ? 'pos-t' : 'neg-t'}>
                  {law.cost >= 0 ? 'Raises ' : 'Costs '}
                  {fmt(Math.abs(law.cost), 'bn')}
                </b>{' '}
                a year{b?.costing ? ` · ${fmt(Math.abs(b.costing.total), 'bn')} over the forward estimates` : ''}
              </p>
              <h4 className="st-h4">Effects On Statistics</h4>
              <div className="st-effects">
                {law.effects.map((k) => {
                  const m = meta(k);
                  const val = get(k);
                  return (
                    <button key={k} onClick={() => { onClose(); go(...pageOf(k)); }} className="st-effect">
                      <span>{m.label}</span>
                      <b>{val !== undefined ? fmt(val, m.unit) : '→'}</b>
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <h4 className="st-h4">How Each Party Voted</h4>
              {b?.house?.byParty ? (
                <table className="st-table">
                  <thead>
                    <tr>
                      <th>Party</th>
                      <th className="num">Ayes</th>
                      <th className="num">Noes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(b.house.byParty).map(([p, r]) => (
                      <tr key={p}>
                        <td>{g.parties[p]?.short ?? p}</td>
                        <td className="num">{r.a}</td>
                        <td className="num">{r.n}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : b && !b.house ? (
                <p className="small muted">Not yet voted on. {b.whips ? `Whips: ${Object.entries(b.whips).map(([p, w]) => `${g.parties[p]?.short ?? p} ${w}`).join(', ')}.` : ''}</p>
              ) : (
                <p className="small muted">Passed before the game began; division records start with this parliament.</p>
              )}
              {b?.senate && <p className="small">Senate: ayes {b.senate.ayes}, noes {b.senate.noes}.</p>}
              <h4 className="st-h4">Public Support</h4>
              {hasSup ? (
                <>
                  <Bars unit="pct" max={100} sort={false} rows={BLOCS.map((x) => ({ label: x.name, value: get(`sup.${law.id}.${x.id}`) ?? 0, color: x.id === 'OTH' ? '#7b8a83' : partyColor(g, x.id === 'COAL' ? 'LIB' : x.id) }))} />
                  {supHistory ? <KeyChart keys={supKeys} names={['All voters', ...BLOCS.map((x) => x.name)]} colors={['#17201c', ...BLOCS.map((x) => (x.id === 'OTH' ? '#7b8a83' : partyColor(g, x.id === 'COAL' ? 'LIB' : x.id)))]} height={180} /> : <p className="small muted">Support over time builds up with each yearly report.</p>}
                </>
              ) : (
                <p className="small muted">Support is measured from the next yearly report.</p>
              )}
            </div>
          </div>
        </div>
        <footer>
          {law.area && (
            <button className="btn primary" onClick={() => draft(law.area!)}>
              {law.status === 'inForce' ? 'Amend or Repeal It in the Bill Builder' : 'Draft a Bill on This'} →
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- democracy and system
const DEM_TABS = [
  { id: 'score', name: 'Democracy score' },
  { id: 'trust', name: 'Satisfaction and trust' },
  { id: 'elections', name: 'Elections' },
  { id: 'wellbeing', name: 'Wellbeing' },
];
const PAST_ELECTIONS = [
  { year: 2016, ALP: 34.7, COAL: 42.0, GRN: 10.2, tpp: 49.6, turnout: 91.0, informal: 5.1 },
  { year: 2019, ALP: 33.3, COAL: 41.4, GRN: 10.4, tpp: 48.5, turnout: 91.9, informal: 5.5 },
  { year: 2022, ALP: 32.6, COAL: 35.7, GRN: 12.2, tpp: 52.1, turnout: 89.8, informal: 5.2 },
];
export function Democracy({ sub, setSub }: { sub: string; setSub: (s: string) => void }) {
  return (
    <>
      <PageHead title="Democracy and System" text="The rules of Australian democracy, how much people trust it, election statistics and wider wellbeing." />
      <SubTabs tabs={DEM_TABS} value={sub || 'score'} onChange={setSub} />
      {(!sub || sub === 'score') && <DemScore />}
      {sub === 'trust' && <DemTrust />}
      {sub === 'elections' && <DemElections />}
      {sub === 'wellbeing' && <DemWellbeing />}
    </>
  );
}
function DemScore() {
  const { get, g } = useStats();
  const S = useSet();
  const P = new Proxy({} as Record<string, number>, { get: (_, k: string) => S(k) });
  void g;
  return (
    <>
      <div className="st-cards">
        <StatCard k="dem.score" />
      </div>
      <div className="st-split">
        <Panel title="Democratic Settings" right={<BuilderButton area="integrity" label="Change Through a Bill" />}>
          <table className="st-table">
            <thead>
              <tr>
                <th>Setting</th>
                <th>In Australia</th>
                <th className="num">Points</th>
              </tr>
            </thead>
            <tbody>
              {DEMOCRACY.map((d) => {
                const p = get('dem.p.' + d.id) ?? d.points(P);
                return (
                  <tr key={d.id}>
                    <td>
                      {d.name} <InfoTip text={d.info} label={d.name} />
                    </td>
                    <td>{d.state(P)}</td>
                    <td className="num">
                      <span className="st-pts">
                        <span style={{ width: `${(p / d.max) * 100}%` }} />
                      </span>
                      {p}/{d.max}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
        <Panel>
          <Drivers k="dem.score" empty="All settings are at their starting values. Pass integrity or electoral bills to move the score." />
          <KeyChart keys={['dem.score']} height={150} />
        </Panel>
      </div>
    </>
  );
}
function DemTrust() {
  const { get, g } = useStats();
  return (
    <>
      <MetricExplorer keys={['dem.sat', 'dem.trustParl', 'dem.trustPol', 'dem.corrupt']} />
      <div className="st-split">
        <Panel title="By Age Group">
          <table className="st-table">
            <thead>
              <tr>
                <th>Age</th>
                <th className="num">Satisfied with Democracy</th>
                <th className="num">Trust Parliament</th>
              </tr>
            </thead>
            <tbody>
              {['young', 'middle', 'older'].map((a) => (
                <tr key={a}>
                  <td>{meta('dem.sat.' + a).label}</td>
                  <td className="num">{fmt(get('dem.sat.' + a), 'pct')}</td>
                  <td className="num">{fmt(get('dem.trustParl.' + a), 'pct')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel title="By Party Voted for" info="Supporters of the government are usually more satisfied; supporters of minor and protest parties less so.">
          <Bars unit="pct" max={100} sort={false} rows={BLOCS.map((b) => ({ label: b.name, value: get('dem.sat.' + b.id) ?? 0, sub: `trust parliament ${fmt(get('dem.trustParl.' + b.id), 'pct')}`, color: b.id === 'OTH' ? '#7b8a83' : partyColor(g, b.id === 'COAL' ? 'LIB' : b.id) }))} />
        </Panel>
      </div>
    </>
  );
}
function DemElections() {
  const { g } = useStats();
  const fed = g.elections.filter((e) => e.kind === 'federal');
  const rows = [
    ...PAST_ELECTIONS.filter((p) => !fed.some((e) => new Date(e.date).getUTCFullYear() === p.year)),
    ...fed.map((e) => {
      const pr = e.primary as Record<string, number>;
      const minor = 100 - (pr.ALP ?? 0) - (pr.COAL ?? 0);
      return { year: new Date(e.date).getUTCFullYear(), ALP: pr.ALP ?? 0, COAL: pr.COAL ?? 0, GRN: pr.GRN ?? 0, tpp: e.tpp, turnout: e.turnout, informal: Math.round((5 + (minor - 30) * 0.03) * 10) / 10 };
    }),
  ].sort((a, b) => a.year - b.year);
  const pts = (f: (r: (typeof rows)[number]) => number) => rows.map((r) => ({ x: r.year, y: f(r), pre: false }));
  return (
    <>
      <div className="st-cards">
        {['el.enrol', 'el.turnout', 'el.informal', 'el.tpp', 'el.minor'].map((k) => (
          <StatCard key={k} k={k} />
        ))}
      </div>
      <div className="st-split">
        <Panel title={JUR.noTpp ? 'Primary Vote, by Election' : 'Primary Vote and Two-Party Preferred, by Election'}>
          <TrendChart unit="pct" series={[...(JUR.noTpp ? [] : [{ name: 'Labor 2PP', pts: pts((r) => r.tpp), color: partyColor(g, 'ALP'), dashed: true }]), { name: 'Labor primary', pts: pts((r) => r.ALP), color: partyColor(g, 'ALP') }, { name: 'Coalition primary', pts: pts((r) => r.COAL), color: partyColor(g, 'LIB') }, { name: 'Minor parties and independents', pts: pts((r) => 100 - r.ALP - r.COAL), color: '#7b8a83' }]} />
        </Panel>
        <Panel title="Election Statistics">
          <table className="st-table">
            <thead>
              <tr>
                <th>Election</th>
                <th className="num">Turnout</th>
                <th className="num">Informal</th>
                {!JUR.noTpp && <th className="num">Labor 2PP</th>}
                <th className="num">Minor Share</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.year}>
                  <td>{r.year}</td>
                  <td className="num">{fmt(r.turnout, 'pct')}</td>
                  <td className="num">{fmt(r.informal, 'pct')}</td>
                  {!JUR.noTpp && <td className="num">{fmt(r.tpp, 'pct')}</td>}
                  <td className="num">{fmt(100 - r.ALP - r.COAL, 'pct')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </>
  );
}
function DemWellbeing() {
  const { go } = useStats();
  return (
    <>
      <h3 className="st-h3">Closing The Gap And Social Cohesion</h3>
      <MetricExplorer keys={['ctg.life', 'ctg.y12', 'ctg.employ', 'ctg.childMort', 'cohesion']} />
      <h3 className="st-h3">Environment And Housing</h3>
      <div className="st-cards">
        {[['env.emissions', 'environment'], ['env.renew', 'environment'], ['env.pollution', 'environment'], ['home.own', 'housing'], ['rent.afford', 'housing'], ['homeless.total', 'housing']].map(([k, p]) => (
          <StatCard key={k} k={k} onClick={() => go(p)} />
        ))}
      </div>
    </>
  );
}

