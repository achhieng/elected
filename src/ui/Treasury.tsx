// The Treasury: where the money comes from and where it goes, line by line, with a pie of each, and the
// books over time. Also the surplus once the debt is gone: cash reserves or the sovereign wealth fund.
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { partyColor } from './common';
import { SERIES as PALETTE } from './BudgetDetail';
import { Glyph } from './Glyph';
import { useSticky } from './useSticky';
import { treasury, setTreasury, type TLine } from '../engine/treasury';
import { GOV_NAME, JUR } from '../engine/jur';
import { player } from '../engine/helpers';
import type { GameState } from '../engine/types';

type Tab = 'income' | 'spend' | 'charts' | 'surplus';
const money = (bn: number) => {
  const a = Math.abs(bn);
  return `${bn < 0 ? '−' : ''}$${a >= 1 ? `${a.toFixed(2)} Bn` : `${(a * 1000).toFixed(a * 1000 >= 100 ? 0 : 1)} Mn`}`;
};
const SRC_LABEL: Record<TLine['src'], string> = { tax: 'Tax', jobs: 'Jobs', focus: 'Focus', decision: 'Decision', project: 'Project', fund: 'Fund', reserves: 'Reserves', program: 'Program', interest: 'Interest', law: 'Law' };

export function Treasury({ onClose }: { onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const [tab, setTab] = useSticky<Tab>('treasury.tab', 'income');
  const t = useMemo(() => treasury(g), [g.date, g.week, g.national.economy.reserves, g.national.economy.surplusTo, g.national.economy.fundDraw, g.nation?.mods?.length]);
  const accent = partyColor(g, player(g).party);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bw ty-bw" role="dialog" aria-modal="true" aria-label="Treasury">
        <header className="bw-head">
          <div className="bw-title">
            <span className="bw-mark" aria-hidden="true">$</span>
            <div>
              <span className="st-eyebrow" data-noloc>{GOV_NAME[JUR.id]}</span>
              <h2>Treasury</h2>
            </div>
            <span className="grow" />
            <nav className="ty-tabs" role="tablist" aria-label="Treasury">
              {([
                ['income', 'Income', 'up'],
                ['spend', 'Expenditure', 'down'],
                ['charts', 'Charts', 'chart'],
                ['surplus', 'Reserves And Fund', 'bank'],
              ] as [Tab, string, string][]).map(([k, l, ic]) => (
                <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)} data-sfx="tab">
                  <Glyph name={ic} size={13} /> {l}
                </button>
              ))}
            </nav>
            <button className="btn ghost icon-btn" onClick={onClose} aria-label="Close">✕</button>
          </div>
        </header>
        <div className="ty" style={{ ['--acc' as string]: accent }}>
          <Header t={t} />
          {tab === 'income' && <Split lines={t.income} total={t.revenue} kind="income" t={t} />}
          {tab === 'spend' && <Split lines={t.spend} total={t.spending} kind="spend" t={t} />}
          {tab === 'charts' && <Charts g={g} />}
          {tab === 'surplus' && <Surplus g={g} t={t} />}
        </div>
      </div>
    </div>
  );
}

function Header({ t }: { t: ReturnType<typeof treasury> }) {
  return (
    <div className="ty-head">
      <div><span>Credit rating</span><b>{t.credit}</b></div>
      <div><span>Interest rate</span><b>{t.interestRate.toFixed(2)}%</b></div>
      <div><span>Debt / {JUR.state ? 'GSP' : 'GDP'}</span><b>{t.debtPct.toFixed(1)}%</b></div>
      <div><span>Income</span><b>{money(t.revenue)}</b><small>a year</small></div>
      <div><span>Expenditure</span><b>{money(t.spending)}</b><small>a year</small></div>
      <div className={t.balance >= 0 ? 'pos' : 'neg'}><span>{t.balance >= 0 ? 'Surplus' : 'Deficit'}</span><b>{money(Math.abs(t.balance))}</b><small>a year</small></div>
      <div><span>Debt</span><b>{money(t.debtBn)}</b></div>
      {(t.reserves > 0.05 || t.fund > 0.05) && <div><span>Reserves + fund</span><b>{money(t.reserves + t.fund)}</b></div>}
    </div>
  );
}

// the Budget page's colours, then lighter tints of them for the smaller lines
const tint = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const m = (c: number) => Math.round(c + (255 - c) * k);
  return `rgb(${m(n >> 16)}, ${m((n >> 8) & 255)}, ${m(n & 255)})`;
};
const GREYS = [...PALETTE, ...PALETTE.map((c) => tint(c, 0.35)), ...PALETTE.map((c) => tint(c, 0.6)), ...PALETTE.map((c) => tint(c, 0.75))];

/** Lines down both sides, a pie in the middle (the Democracy-style finance view, in black and white). */
function Split({ lines, total, kind, t }: { lines: TLine[]; total: number; kind: 'income' | 'spend'; t: ReturnType<typeof treasury> }) {
  const [hot, setHot] = useState<string | null>(null);
  const half = Math.ceil(Math.min(lines.length, 34) / 2);
  const left = lines.slice(0, half);
  const right = lines.slice(half, 34);
  const rest = lines.slice(34);
  const max = lines[0]?.value ?? 1;
  const row = (x: TLine, i: number) => (
    <li key={x.id} className={`ty-row ${hot === x.id ? 'hot' : ''} src-${x.src}`} onMouseEnter={() => setHot(x.id)} onMouseLeave={() => setHot(null)} title={x.note ? `${x.name}: ${x.note}` : x.name}>
      <span className="ty-ico" style={{ borderColor: GREYS[i % GREYS.length] }}><Glyph name={x.glyph} size={13} /></span>
      <span className="ty-bar" style={{ width: `${Math.max(2, (x.value / max) * 100)}%`, background: GREYS[i % GREYS.length] }} />
      <span className="ty-name"><span>{x.name}</span>{x.src !== 'tax' && x.src !== 'program' && <em>{SRC_LABEL[x.src]}</em>}</span>
      <span className="ty-val">{money(x.value)} <small>({((x.value / total) * 100).toFixed(1)}%)</small></span>
    </li>
  );
  const jobs = t.emp;
  return (
    <>
      {kind === 'income' && (
        <div className="ty-note">
          <Glyph name="people" size={16} />
          <span>
            <b>{(jobs.employed / 1000).toFixed(2)}m people in work</b>, {Math.abs(jobs.delta) < 0.5 ? 'about the same as at the start' : `${jobs.delta > 0 ? 'up' : 'down'} ${Math.round(Math.abs(jobs.delta)).toLocaleString()},000 since the start`}. {JUR.state ? 'Payroll tax rises and falls' : 'Income tax and the Medicare levy rise and fall'} with every job: the lines marked <em>Jobs</em> follow employment week by week.
          </span>
        </div>
      )}
      <div className="ty-split">
        <ul className="ty-col">{left.map((x, i) => row(x, i))}</ul>
        <Pie lines={lines} total={total} hot={hot} setHot={setHot} label={kind === 'income' ? 'Income' : 'Expenditure'} />
        <ul className="ty-col">
          {right.map((x, i) => row(x, i + half))}
          {rest.length > 0 && (
            <li className="ty-row other">
              <span className="ty-ico"><Glyph name="coin" size={15} /></span>
              <span className="ty-name">Other ({rest.length})</span>
              <span className="ty-val">{money(rest.reduce((a, x) => a + x.value, 0))}</span>
            </li>
          )}
        </ul>
      </div>
      <div className="ty-foot">
        {kind === 'income' ? (
          <>
            <span>From focuses, decisions and events: <b>{money(lines.filter((x) => x.src === 'focus' || x.src === 'decision').reduce((a, x) => a + x.value, 0))}</b></span>
            <span>From the wealth fund and reserves: <b>{money(lines.filter((x) => x.src === 'fund' || x.src === 'reserves').reduce((a, x) => a + x.value, 0))}</b></span>
          </>
        ) : (
          <>
            <span>Focuses, decisions and projects: <b>{money(lines.filter((x) => x.src === 'focus' || x.src === 'decision' || x.src === 'project').reduce((a, x) => a + x.value, 0))}</b></span>
            <span>Interest on the debt: <b>{money(lines.filter((x) => x.src === 'interest').reduce((a, x) => a + x.value, 0))}</b></span>
          </>
        )}
      </div>
    </>
  );
}

function Pie({ lines, total, hot, setHot, label }: { lines: TLine[]; total: number; hot: string | null; setHot: (id: string | null) => void; label: string }) {
  const R = 120;
  let a0 = -Math.PI / 2;
  const arcs = lines.map((x, i) => {
    const a1 = a0 + (x.value / Math.max(1e-9, total)) * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (a: number, r = R) => `${(130 + Math.cos(a) * r).toFixed(2)} ${(130 + Math.sin(a) * r).toFixed(2)}`;
    const d = lines.length === 1 ? `M ${p(0)} A ${R} ${R} 0 1 1 ${p(Math.PI)} A ${R} ${R} 0 1 1 ${p(0)} Z` : `M 130 130 L ${p(a0)} A ${R} ${R} 0 ${large} 1 ${p(a1)} Z`;
    const mid = (a0 + a1) / 2;
    a0 = a1;
    return { x, d, i, mid };
  });
  return (
    <svg className="ty-pie" viewBox="0 0 260 260" role="img" aria-label={`${label} by source`}>
      {arcs.map(({ x, d, i, mid }) => (
        <path
          key={x.id}
          d={d}
          fill={GREYS[i % GREYS.length]}
          opacity={hot && hot !== x.id ? 0.35 : 1}
          stroke="#fff"
          strokeWidth={1}
          transform={hot === x.id ? `translate(${Math.cos(mid) * 6} ${Math.sin(mid) * 6})` : undefined}
          onMouseEnter={() => setHot(x.id)}
          onMouseLeave={() => setHot(null)}
        >
          <title>{`${x.name}: ${money(x.value)}`}</title>
        </path>
      ))}
    </svg>
  );
}

const SERIES: { key: 'debt' | 'reserves' | 'fund' | 'rev' | 'spend' | 'gdp' | 'unemp'; label: string; dash?: string; tone: string; scale: string }[] = [
  { key: 'debt', label: 'Debt (% of GDP)', tone: 'var(--acc)', scale: 'debt' },
  { key: 'rev', label: 'Income', tone: '#111', scale: 'books' },
  { key: 'spend', label: 'Expenditure', dash: '6 3', tone: '#111', scale: 'books' },
  { key: 'reserves', label: 'Reserves', dash: '2 3', tone: '#555', scale: 'savings' },
  { key: 'fund', label: 'Wealth fund', dash: '8 3 2 3', tone: '#555', scale: 'savings' },
  { key: 'gdp', label: '(Relative) GDP', dash: '1 3', tone: '#888', scale: 'gdp' },
  { key: 'unemp', label: 'Unemployment', dash: '5 2', tone: '#888', scale: 'unemp' },
];

function Charts({ g }: { g: GameState }) {
  const rows = g.national.economy.books ?? [];
  const [off, setOff] = useState<Record<string, boolean>>({ gdp: true, unemp: true });
  if (rows.length < 2)
    return <p className="muted small" style={{ padding: 16 }}>The Treasury starts its charts at the end of the first month. Come back in a few weeks.</p>;
  const W = 760;
  const H = 300;
  const x = (i: number) => 30 + (i / (rows.length - 1)) * (W - 60);
  // series that share a scale: income and spending (the gap is the deficit), reserves and the fund
  const ranges: Record<string, [number, number]> = {};
  for (const s of SERIES) {
    const vals = rows.map((r) => r[s.key]);
    const r = ranges[s.scale] ?? [Infinity, -Infinity];
    ranges[s.scale] = [Math.min(r[0], ...vals), Math.max(r[1], ...vals)];
  }
  const series = SERIES.filter((s) => !off[s.key]).map((s) => {
    const [lo0, hi0] = ranges[s.scale];
    const pad = (hi0 - lo0) * 0.08 || Math.max(1, Math.abs(hi0) * 0.1);
    const lo = lo0 - pad;
    const span = hi0 + pad - lo;
    const y = (v: number) => H - 20 - ((v - lo) / span) * (H - 40);
    const pts = rows.map((r, i) => [x(i), y(r[s.key])] as const);
    return { ...s, pts, d: pts.map(([a, b], i) => `${i ? 'L' : 'M'} ${a.toFixed(1)} ${b.toFixed(1)}`).join(' ') };
  });
  const every = Math.max(1, Math.round(rows.length / 24));
  return (
    <div className="ty-charts">
      <svg viewBox={`0 0 ${W} ${H}`} className="ty-chart" role="img" aria-label="The books over time">
        {Array.from({ length: 13 }, (_, i) => <line key={'v' + i} x1={30 + (i * (W - 60)) / 12} x2={30 + (i * (W - 60)) / 12} y1={10} y2={H - 20} className="ty-grid" />)}
        {Array.from({ length: 9 }, (_, i) => <line key={'h' + i} x1={30} x2={W - 30} y1={10 + (i * (H - 30)) / 8} y2={10 + (i * (H - 30)) / 8} className="ty-grid" />)}
        {series.map((s) => (
          <g key={s.key}>
            <path d={s.d} fill="none" stroke={s.tone} strokeOpacity={s.key === 'debt' ? 1 : 0.8} strokeWidth={s.key === 'debt' ? 2.4 : 1.6} strokeDasharray={s.dash} />
            {s.pts.map(([a, b], i) => (i % every === 0 || i === s.pts.length - 1 ? <circle key={i} cx={a} cy={b} r={i === s.pts.length - 1 ? 4 : 2.4} fill="#fff" stroke={s.tone} strokeWidth={1.5} /> : null))}
          </g>
        ))}
        <text x={30} y={H - 4} className="ty-ax">{rows[0].date.slice(0, 7)}</text>
        <text x={W - 30} y={H - 4} textAnchor="end" className="ty-ax">{rows[rows.length - 1].date.slice(0, 7)}</text>
      </svg>
      <ul className="ty-legend">
        {SERIES.map((s) => {
          const last = rows[rows.length - 1][s.key];
          return (
            <li key={s.key}>
              <button className={off[s.key] ? 'off' : ''} onClick={() => setOff((o) => ({ ...o, [s.key]: !o[s.key] }))} aria-pressed={!off[s.key]}>
                <svg width="26" height="8" aria-hidden="true"><line x1="0" x2="26" y1="4" y2="4" stroke={s.tone} strokeWidth="2" strokeDasharray={s.dash} /></svg>
                {s.label}
                <small>{s.key === 'debt' || s.key === 'unemp' ? `${last.toFixed(1)}%` : `$${last.toLocaleString(undefined, { maximumFractionDigits: 1 })}bn`}</small>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="tiny muted">Income and expenditure share a scale, so the gap between them is the deficit (or surplus); reserves and the fund share another; the rest have their own. Click a name to show or hide it. Debt above about {JUR.state ? 'its comfort level' : '45% of GDP'} makes lenders nervous and pushes the interest rate up.</p>
    </div>
  );
}

function Surplus({ g, t }: { g: GameState; t: ReturnType<typeof treasury> }) {
  const act = useStore((s) => s.act);
  const me = player(g);
  const decider = g.government.pmId === me.id || me.portfolio === 'Treasury' || me.portfolio === 'Finance';
  const e = g.national.economy;
  const debtFree = (e.debt ?? 34) <= 0.05;
  const draw = e.fundDraw ?? Math.round((t.fundDraw / Math.max(0.0001, (t.fund * 0.06))) * 100);
  return (
    <div className="ty-surplus">
      <div className="ty-cards">
        <div className="ty-card">
          <span className="ty-ico big"><Glyph name="bank" size={26} /></span>
          <span className="cr-k">Cash reserves</span>
          <b>{money(t.reserves)}</b>
          <small>Earning {e.cashRate.toFixed(2)}%: {money((t.reserves * e.cashRate) / 100)} a year to the Budget</small>
        </div>
        <div className="ty-card">
          <span className="ty-ico big"><Glyph name="up" size={26} /></span>
          <span className="cr-k">Sovereign wealth fund</span>
          <b>{money(t.fund)}</b>
          <small>{t.fund > 0.05 ? `Returning about ${t.fundReturn.toFixed(1)}% a year · ${money(t.fundDraw)} a year paid into the Budget` : 'Not yet set up'}</small>
          {t.fundEnergy > 0.05 && <small>Plus {money(t.fundEnergy)} of public energy assets</small>}
        </div>
        <div className="ty-card">
          <span className="ty-ico big"><Glyph name="debt" size={26} /></span>
          <span className="cr-k">Debt</span>
          <b>{debtFree ? 'Paid off' : money(t.debtBn)}</b>
          <small>{debtFree ? 'Every surplus now goes where you send it' : t.balance > 0 ? `Falling: about ${(t.debtBn / t.balance).toFixed(0)} years to clear at this surplus` : 'Rising while the Budget is in deficit'}</small>
        </div>
      </div>
      <div className="section-title" style={{ marginTop: 14 }}>Once The Debt Is Paid Off, Surpluses Go To</div>
      <div className="segctl" role="group" aria-label="Where a surplus goes">
        <button className={(e.surplusTo ?? 'reserves') === 'reserves' ? 'on' : ''} disabled={!decider} onClick={() => act((d) => setTreasury(d, { surplusTo: 'reserves' }))}>Cash reserves</button>
        <button className={e.surplusTo === 'fund' ? 'on' : ''} disabled={!decider} onClick={() => act((d) => setTreasury(d, { surplusTo: 'fund' }))}>Sovereign wealth fund</button>
      </div>
      <p className="tiny muted">Reserves are safe and earn the cash rate; a deficit spends them before any new borrowing. The fund earns more (about 6% a year, with ups and downs) and pays a share of its earnings into the Budget.</p>
      <div className="section-title" style={{ marginTop: 12 }}>Fund Earnings Paid Into The Budget</div>
      <div className="row" style={{ gap: 10, alignItems: 'center' }}>
        <input type="range" min={0} max={100} step={5} value={Math.max(0, Math.min(100, draw || 0))} disabled={!decider || t.fund <= 0.05} aria-label="Share of fund earnings paid into the Budget" onChange={(ev) => act((d) => setTreasury(d, { fundDraw: Number(ev.target.value) }))} style={{ flex: 1 }} />
        <b style={{ width: 44, textAlign: 'right' }}>{Math.round(draw || 0)}%</b>
      </div>
      <p className="tiny muted">The rest is reinvested, so the fund grows faster and pays more later.</p>
      <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
        <button className="btn sm" disabled={!decider || t.reserves <= 0.05} onClick={() => act((d) => setTreasury(d, { transfer: 'toFund' }))}>Move reserves into the fund</button>
        <button className="btn sm" disabled={!decider || t.fund <= 0.05} onClick={() => act((d) => setTreasury(d, { transfer: 'toReserves' }))}>Sell down the fund into reserves (2% cost)</button>
      </div>
      {!decider && <p className="tiny muted" style={{ marginTop: 8 }}>Only the {JUR.leader ?? 'head of government'} or the Treasurer decides these.</p>}
    </div>
  );
}
