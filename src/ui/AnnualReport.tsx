// Budget Night (May) and the Annual Economic Update and Legislation Report (January): the economy,
// the reasons it moved, how every law is performing against its costing, and the jobs laws have
// created and cost in the public and private sectors.
import { useState } from 'react';
import { useStore } from '../store';
import type { AnnualReport, GameState, JobsGross } from '../engine/types';
import { partyColor } from './common';

const fmt = (v: number, unit: string) => (unit === 'm' ? `${v.toFixed(2)}m` : unit === 'k' ? `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v * 1000)).toLocaleString()}` : `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`);
const jobsK = (k: number) => `${k >= 0 ? '+' : '−'}${Math.abs(Math.round(k * 1000)).toLocaleString()}`;
const jobsN = (k: number) => Math.abs(Math.round(k * 1000)).toLocaleString();
const signed = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;
const bn = (v: number) => `${v >= 0 ? '+' : '−'}$${Math.abs(v).toFixed(1)}bn`;
// for these, a fall is good news
const LOWER_BETTER = new Set(['unemployment', 'inflation', 'debt']);
// the cash rate is neither good nor bad in itself
const NEUTRAL = new Set(['cashRate']);
const GROUPS: { title: string; keys: string[] }[] = [
  { title: 'Growth and Jobs', keys: ['growth', 'unemployment', 'employed', 'lawJobs'] },
  { title: 'Prices and Wages', keys: ['inflation', 'wages', 'cashRate'] },
  { title: 'Public Finances', keys: ['budget', 'debt'] },
];
type Row = AnnualReport['economy'][number];

function moveOf(e: Row) {
  const d = e.end - e.start;
  const tiny = e.unit === 'k' || e.unit === 'm' ? Math.abs(d) < 0.0005 : Math.abs(d) < 0.05;
  if (tiny) return { d, dir: 'steady' as const };
  if (NEUTRAL.has(e.key)) return { d, dir: 'neutral' as const };
  const good = LOWER_BETTER.has(e.key) ? d < 0 : d > 0;
  return { d, dir: good ? ('better' as const) : ('worse' as const) };
}

function deltaText(e: Row, d: number) {
  if (e.unit === 'k') return `${d > 0 ? '+' : '−'}${jobsN(d)}`;
  if (e.unit === 'm') return `${d > 0 ? '+' : '−'}${Math.abs(Math.round(d * 1e6)).toLocaleString()}`;
  return `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(2)} pts`;
}

export function AnnualReportView() {
  const g = useStore((s) => s.game);
  const act = useStore((s) => s.act);
  const r = g?.annualReport;
  const [tab, setTab] = useState<'economy' | 'laws' | 'budget' | null>(null);
  if (!g || !r || g.partyRoom || g.debate || g.divisions || g.quarterly) return null;
  const close = () => act((d) => (d.annualReport = undefined));
  const tabs = r.kind === 'budget' ? (['budget', 'economy'] as const) : (['economy', 'laws', 'budget'] as const);
  const cur = tab && (tabs as readonly string[]).includes(tab) ? tab : tabs[0];
  const moves = r.economy.map(moveOf);
  const better = moves.filter((m) => m.dir === 'better').length;
  const worse = moves.filter((m) => m.dir === 'worse').length;
  return (
    <div className="scrim popup-scrim">
      <div className="qr2 ar" role="dialog" aria-modal="true" aria-labelledby="ar-title">
        <header className="qr2-head ar-head">
          <div>
            <div className="qr2-kicker">{r.kind === 'budget' ? 'Budget Night' : 'Annual Economic Update and Legislation Report'}</div>
            <h2 id="ar-title">{r.title}</h2>
          </div>
          <div className="ar-head-pills">
            {r.kind === 'budget' && r.reaction && (
              <span className={`ar-pill ${r.reaction.poll >= 0 ? 'up' : 'down'}`}>
                {r.reaction.poll >= 0 ? '▲' : '▼'} {Math.abs(r.reaction.poll).toFixed(1)} pts on the night
              </span>
            )}
            <span className={`ar-pill ${r.budget.balance >= 0 ? 'up' : 'down'}`}>
              {r.budget.balance >= 0 ? 'Surplus' : 'Deficit'} {r.budget.balance >= 0 ? '' : '−'}${Math.abs(r.budget.balance)}bn
            </span>
            {r.kind === 'review' && (
              <span className="ar-pill">
                {better} better · {worse} worse
              </span>
            )}
          </div>
        </header>
        <div className="ar-tabs">
          {tabs.map((t) => (
            <button key={t} className={cur === t ? 'on' : ''} onClick={() => setTab(t)}>
              {t === 'economy' ? 'The Economy' : t === 'laws' ? 'Legislation Report' : 'The Budget'}
            </button>
          ))}
        </div>
        <div className="ar-body">
          {cur === 'economy' && <EconomyTab r={r} />}
          {cur === 'laws' && <LawsTab r={r} />}
          {cur === 'budget' && <BudgetTab r={r} />}
        </div>
        <footer className="qr2-foot">
          <button className="btn primary lg qr2-continue" onClick={close} autoFocus>
            Continue
          </button>
        </footer>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the economy
function EconomyTab({ r }: { r: AnnualReport }) {
  const byKey = new Map(r.economy.map((e) => [e.key, e]));
  const moves = r.economy.map(moveOf);
  const better = moves.filter((m) => m.dir === 'better').length;
  const worse = moves.filter((m) => m.dir === 'worse').length;
  const steady = moves.length - better - worse;
  const known = new Set(GROUPS.flatMap((x) => x.keys));
  const groups = [...GROUPS, { title: 'Other', keys: r.economy.map((e) => e.key).filter((k) => !known.has(k)) }].filter((x) => x.keys.some((k) => byKey.has(k)));
  return (
    <div className="ar-stack">
      <div className="ar-summary">
        <div className="ar-sum-bar" aria-hidden="true">
          <i className="up" style={{ flex: better }} />
          <i className="flat" style={{ flex: steady }} />
          <i className="down" style={{ flex: worse }} />
        </div>
        <p className="small">
          {r.kind === 'budget' ? 'Since the start of the year, ' : 'Over the year, '}
          <b>{better}</b> of {moves.length} indicators improved, <b>{worse}</b> got worse and <b>{steady}</b> held steady. Each card shows where it ended, where it started, and what moved it.
        </p>
      </div>
      {groups.map((grp) => (
        <section key={grp.title} className="ar-sec">
          <h3 className="ar-sec-title">{grp.title}</h3>
          <div className="ar-econ">
            {grp.keys.map((k) => byKey.get(k)).filter((e): e is Row => !!e).map((e) => <EconCard key={e.key} e={e} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

function EconCard({ e }: { e: Row }) {
  const { d, dir } = moveOf(e);
  const maxR = Math.max(0.0001, ...e.reasons.map((x) => Math.abs(x.value)));
  const word = dir === 'better' ? 'Better' : dir === 'worse' ? 'Worse' : dir === 'neutral' ? (d > 0 ? 'Up' : 'Down') : 'Steady';
  return (
    <div className={`ar-ind ${dir}`}>
      <div className="ar-ind-top">
        <span className="ar-ind-label">{e.label}</span>
        <span className={`ar-move ${dir}`}>{word}</span>
      </div>
      <div className="ar-ind-val">
        <b className="num">{fmt(e.end, e.unit)}</b>
        {dir !== 'steady' && <span className={`ar-delta ${dir}`}>{d > 0 ? '▲' : '▼'} {deltaText(e, d)}</span>}
      </div>
      <span className="tiny muted">from {fmt(e.start, e.unit)}</span>
      {e.reasons.length > 0 && (
        <ul className="ar-reasons">
          {e.reasons.map((x) => {
            const good = LOWER_BETTER.has(e.key) ? x.value < 0 : x.value > 0;
            return (
              <li key={x.label}>
                <span className="ar-why">{x.label}</span>
                <span className="ar-mini" aria-hidden="true">
                  <i className={NEUTRAL.has(e.key) ? 'flat' : good ? 'up' : 'down'} style={{ width: `${Math.max(4, (Math.abs(x.value) / maxR) * 100)}%` }} />
                </span>
                <b className="num">{e.unit === 'k' ? jobsK(x.value) : e.unit === 'm' ? jobsK(x.value * 1000) : signed(x.value)}</b>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- jobs
/** Created and lost, public and private, with a net line. */
function JobsPanel({ gross, direct, indirect, note }: { gross?: JobsGross; direct: number; indirect: number; note: string }) {
  const G: JobsGross = gross ?? { pubUp: Math.max(0, direct), pubDown: Math.min(0, direct), privUp: Math.max(0, indirect), privDown: Math.min(0, indirect) };
  const max = Math.max(0.001, G.pubUp, -G.pubDown, G.privUp, -G.privDown);
  const row = (label: string, up: number, down: number) => (
    <div className="ar-jrow">
      <span className="ar-jlabel">{label}</span>
      <div className="ar-jbars">
        <span className="ar-jbar down" title={`${jobsN(down)} jobs lost`}>
          <i style={{ width: `${(-down / max) * 100}%` }} />
        </span>
        <span className="ar-jbar up" title={`${jobsN(up)} jobs created`}>
          <i style={{ width: `${(up / max) * 100}%` }} />
        </span>
      </div>
      <span className={`ar-jnum num ${-down >= 0.0005 ? 'neg-t' : 'muted'}`}>{-down >= 0.0005 ? `−${jobsN(down)}` : '0'}</span>
      <span className={`ar-jnum num ${up >= 0.0005 ? 'pos-t' : 'muted'}`}>{up >= 0.0005 ? `+${jobsN(up)}` : '0'}</span>
      <b className={`ar-jnum num ${Math.abs(up + down) < 0.0005 ? 'muted' : up + down >= 0 ? 'pos-t' : 'neg-t'}`}>{Math.abs(up + down) < 0.0005 ? '0' : jobsK(up + down)}</b>
    </div>
  );
  const net = G.pubUp + G.pubDown + G.privUp + G.privDown;
  return (
    <div className="ar-jobs">
      <div className="ar-jrow head">
        <span />
        <div className="ar-jbars tiny muted">
          <span style={{ textAlign: 'right' }}>Lost</span>
          <span>Created</span>
        </div>
        <span className="tiny muted r">Lost</span>
        <span className="tiny muted r">Created</span>
        <span className="tiny muted r">Net</span>
      </div>
      {row('Public sector', G.pubUp, G.pubDown)}
      {row('Private sector', G.privUp, G.privDown)}
      <div className="ar-jnet">
        <span>Net change in jobs</span>
        <b className={`num ${Math.abs(net) < 0.0005 ? 'muted' : net >= 0 ? 'pos-t' : 'neg-t'}`}>{Math.abs(net) < 0.0005 ? 'No change yet' : jobsK(net)}</b>
      </div>
      <p className="tiny muted">{note}</p>
    </div>
  );
}

// ---------------------------------------------------------------- the legislation report
function LawsTab({ r }: { r: AnnualReport }) {
  const [filter, setFilter] = useState<'all' | 'off' | 'jobs'>('all');
  const j = r.jobs;
  const jobsBy = new Map((j?.byLaw ?? []).map((x) => [x.title, x]));
  const off = r.laws.filter((l) => l.verdict !== 'On track' && !/^Starts/.test(l.verdict));
  const shown = filter === 'off' ? off : filter === 'jobs' ? r.laws.filter((l) => jobsBy.has(l.title)) : r.laws;
  const onTrack = r.laws.filter((l) => l.verdict === 'On track').length;
  const pending = r.laws.filter((l) => /^Starts/.test(l.verdict)).length;
  const maxCost = Math.max(0.1, ...r.laws.flatMap((l) => [Math.abs(l.projected), Math.abs(l.actual)]));
  return (
    <div className="ar-stack">
      <div className="ar-cols">
        <section className="ar-card">
          <h3 className="ar-sec-title">Jobs From Laws in Force</h3>
          {j ? <JobsPanel gross={j.gross} direct={j.direct} indirect={j.indirect} note="Public sector jobs are paid for directly by government programs (nurses, teachers, public servants, defence). Private sector jobs are supported by the spending, tax changes and projects that laws set in motion. Laws phase in, so these grow as they bed down." /> : <p className="tiny muted">No laws are moving jobs yet.</p>}
        </section>
        <section className="ar-card">
          <h3 className="ar-sec-title">Scorecard</h3>
          <div className="ar-score">
            <div><b className="num">{r.laws.length}</b><span>Costed laws in force</span></div>
            <div><b className="num pos-t">{onTrack}</b><span>On track</span></div>
            <div><b className="num neg-t">{off.length}</b><span>Off track</span></div>
            <div><b className="num">{pending}</b><span>Not started</span></div>
          </div>
          <div className="ar-kv"><span>Forecast budget impact this year</span><b className="num">{bn(r.laws.reduce((a, l) => a + l.projected, 0))}</b></div>
          <div className="ar-kv"><span>Actual budget impact this year</span><b className="num">{bn(r.laws.reduce((a, l) => a + l.actual, 0))}</b></div>
        </section>
      </div>
      {j && j.byLaw.length > 0 && (
        <section className="ar-card">
          <h3 className="ar-sec-title">Jobs by Law</h3>
          <div className="ar-tablewrap">
            <table className="data small ar-table">
              <thead>
                <tr>
                  <th>Law</th>
                  <th className="r">Public Created</th>
                  <th className="r">Public Lost</th>
                  <th className="r">Private Created</th>
                  <th className="r">Private Lost</th>
                  <th className="r">Net</th>
                </tr>
              </thead>
              <tbody>
                {j.byLaw.map((x) => {
                  const G = x.gross ?? { pubUp: Math.max(0, x.direct), pubDown: Math.min(0, x.direct), privUp: Math.max(0, x.indirect), privDown: Math.min(0, x.indirect) };
                  const net = x.direct + x.indirect;
                  const z = (v: number, sign: string, cls: string) => (Math.abs(v) < 0.0005 ? <span className="muted">–</span> : <span className={cls}>{sign}{jobsN(v)}</span>);
                  return (
                    <tr key={x.title}>
                      <td><b>{x.title}</b></td>
                      <td className="r num">{z(G.pubUp, '+', 'pos-t')}</td>
                      <td className="r num">{z(G.pubDown, '−', 'neg-t')}</td>
                      <td className="r num">{z(G.privUp, '+', 'pos-t')}</td>
                      <td className="r num">{z(G.privDown, '−', 'neg-t')}</td>
                      <td className={`r num ${net >= 0 ? 'pos-t' : 'neg-t'}`}><b>{jobsK(net)}</b></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="ar-card">
        <div className="ar-card-head">
          <h3 className="ar-sec-title">How Each Law Is Performing</h3>
          <div className="seg-control">
            <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>All ({r.laws.length})</button>
            <button className={filter === 'off' ? 'on' : ''} onClick={() => setFilter('off')}>Off track ({off.length})</button>
            <button className={filter === 'jobs' ? 'on' : ''} onClick={() => setFilter('jobs')}>Moving jobs</button>
          </div>
        </div>
        {r.laws.length === 0 ? (
          <p className="muted small">No costed laws are in force yet. Pass bills to move the economy.</p>
        ) : shown.length === 0 ? (
          <p className="muted small">Nothing to show here.</p>
        ) : (
          <div className="ar-lawlist">
            {shown.map((l) => {
              const jb = jobsBy.get(l.title);
              const ok = l.verdict === 'On track';
              const pend = /^Starts/.test(l.verdict);
              return (
                <div key={l.id} className={`ar-law ${ok ? 'ok' : pend ? 'pend' : 'bad'}`}>
                  <div className="ar-law-head">
                    <b>{l.title}</b>
                    <span className={`chip ${ok ? 'pos' : pend ? '' : 'neg'}`}>{l.verdict}</span>
                  </div>
                  <p className="tiny muted ar-law-goal">{l.goal}</p>
                  <div className="ar-law-grid">
                    <div className="ar-cost">
                      <div className="ar-cost-row">
                        <span className="tiny muted">Costing</span>
                        <span className="ar-cbar"><i className={l.projected >= 0 ? 'up' : 'down'} style={{ width: `${(Math.abs(l.projected) / maxCost) * 100}%` }} /></span>
                        <b className="num small">{bn(l.projected)}</b>
                      </div>
                      <div className="ar-cost-row">
                        <span className="tiny muted">Actual</span>
                        <span className="ar-cbar"><i className={l.actual >= 0 ? 'up' : 'down'} style={{ width: `${(Math.abs(l.actual) / maxCost) * 100}%`, opacity: 0.75 }} /></span>
                        <b className="num small" style={{ color: l.actual < l.projected - 0.05 ? 'var(--bad)' : undefined }}>{bn(l.actual)}</b>
                      </div>
                    </div>
                    <div className="ar-law-fx">
                      {l.effects.length ? l.effects.map((x) => <span key={x.label} className="chip">{x.label} {signed(x.value)}</span>) : <span className="tiny muted">Effects not yet felt</span>}
                      {jb && Math.abs(jb.direct + jb.indirect) >= 0.0005 && <span className={`chip ${jb.direct + jb.indirect >= 0 ? 'pos' : 'neg'}`}>Jobs {jobsK(jb.direct + jb.indirect)}</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- the budget
function BudgetTab({ r }: { r: AnnualReport }) {
  const g = useStore((s) => s.game)!;
  const b = r.budget;
  const measures = [...b.measures].sort((x, y) => Math.abs(y.amount) - Math.abs(x.amount));
  const top = measures.slice(0, 10);
  const maxM = Math.max(0.1, ...top.map((m) => Math.abs(m.amount)));
  const rx = r.reaction;
  const swingW = rx ? Math.min(50, Math.abs(rx.poll) * 25) : 0;
  return (
    <div className="ar-stack">
      <div className="bn-hero">
        <div className={`bn-balance ${b.balance >= 0 ? 'up' : 'down'}`}>
          <span className="bn-label">{b.balance >= 0 ? 'Surplus' : 'Deficit'}</span>
          <b className="num">{b.balance >= 0 ? '' : '−'}${Math.abs(b.balance)}bn</b>
          <span className="tiny">{b.balancePct}% of GDP</span>
        </div>
        <div className="bn-stat"><span className="bn-label">Revenue</span><b className="num">${b.revenue}bn</b></div>
        <div className="bn-stat"><span className="bn-label">Spending</span><b className="num">${b.spending}bn</b></div>
        <div className="bn-stat"><span className="bn-label">Net Debt</span><b className="num">{b.debtPct}%</b><span className="tiny muted">of GDP</span></div>
      </div>
      {rx && (
        <div className="ar-cols">
          <section className="ar-card">
            <div className="ar-card-head">
              <h3 className="ar-sec-title">The Reaction</h3>
              <span className={`ar-pill solid ${rx.poll >= 0 ? 'up' : 'down'}`}>{rx.poll >= 0 ? '+' : '−'}{Math.abs(rx.poll).toFixed(1)} pts</span>
            </div>
            <div className="bn-swing" aria-hidden="true">
              <span className="tiny muted">Against the government</span>
              <span className="bn-swing-bar">
                <i className={rx.poll >= 0 ? 'up' : 'down'} style={{ width: `${swingW}%`, [rx.poll >= 0 ? 'left' : 'right']: '50%' } as React.CSSProperties} />
              </span>
              <span className="tiny muted">For the government</span>
            </div>
            {rx.spread && Object.keys(rx.spread).length > 1 && <SpreadRows g={g} spread={rx.spread} />}
            <ReactionList reactions={rx.reactions} />
          </section>
          <section className="ar-card">
            <h3 className="ar-sec-title">Jobs in This Budget</h3>
            <JobsPanel gross={rx.jobs.gross} direct={rx.jobs.direct} indirect={rx.jobs.indirect} note="When fully in place. Public sector jobs are funded directly by the Budget's programs; private sector jobs follow from its tax and spending changes." />
          </section>
        </div>
      )}
      <section className="ar-card">
        <div className="ar-card-head">
          <h3 className="ar-sec-title">Measures in the Budget</h3>
          {measures.length > 0 && <span className="tiny muted">Impact on the bottom line this year</span>}
        </div>
        {measures.length === 0 ? (
          <p className="tiny muted">{r.kind === 'budget' ? 'The measures in this Budget count once Parliament passes it. Laws already in force are not changing the bottom line this year.' : 'No new legislated measures affect the budget this year.'}</p>
        ) : (
          <div className="bn-measures">
            {top.map((m) => (
              <div key={m.title} className="bn-m">
                <span className="bn-m-name">{m.title}</span>
                <span className="bn-m-bar">
                  <i className={m.amount >= 0 ? 'up' : 'down'} style={{ width: `${(Math.abs(m.amount) / maxM) * 50}%`, [m.amount >= 0 ? 'left' : 'right']: '50%' } as React.CSSProperties} />
                </span>
                <b className={`num ${m.amount >= 0 ? 'pos-t' : 'neg-t'}`}>{bn(m.amount)}</b>
              </div>
            ))}
            {measures.length > top.length && <p className="tiny muted">And {measures.length - top.length} smaller measures, together {bn(measures.slice(10).reduce((a, m) => a + m.amount, 0))}.</p>}
          </div>
        )}
      </section>
    </div>
  );
}

/** Who loved it and who hated it, angriest first. */
export function ReactionList({ reactions }: { reactions: { group: string; label: string; score: number; text: string }[] }) {
  if (!reactions.length) return <p className="tiny muted">No strong reactions either way.</p>;
  const sorted = [...reactions].sort((a, b) => a.score - b.score);
  return (
    <ul className="ar-reacts">
      {sorted.map((x) => (
        <li key={x.group}>
          <div className="ar-r-top">
            <b className="small ar-r-name">{x.label}</b>
            <span className="ar-r-bar" aria-hidden="true">
              <i className={x.score < 0 ? 'neg' : 'pos'} style={{ width: `${Math.min(50, Math.abs(x.score) * 5)}%`, [x.score < 0 ? 'right' : 'left']: '50%' } as React.CSSProperties} />
            </span>
            <span className={`chip ${x.score < 0 ? 'neg' : 'pos'}`}>{x.score <= -6 ? 'Furious' : x.score <= -3.5 ? 'Angry' : x.score < 0 ? 'Unhappy' : x.score >= 5 ? 'Delighted' : 'Pleased'}</span>
          </div>
          <span className="tiny muted ar-r-text">{x.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Where the Budget-night swing went, party by party. */
function SpreadRows({ g, spread }: { g: GameState; spread: Record<string, number> }) {
  const party: Record<string, string> = { ALP: 'ALP', COAL: g.parties.LIB ? 'LIB' : 'LNP', GRN: 'GRN', ONP: 'ONP', IND: 'IND', OTH: 'OTH' };
  // a bloc with no party behind it in this country (One Nation abroad) is counted with the others
  const merged: Record<string, number> = {};
  for (const [k, v] of Object.entries(spread)) {
    const key = k === 'IND' || k === 'OTH' || g.parties[party[k] ?? k] ? k : 'OTH';
    merged[key] = (merged[key] ?? 0) + v;
  }
  const rows = Object.entries(merged).filter(([, v]) => Math.abs(v) >= 0.02).sort((a, b) => b[1] - a[1]);
  const max = Math.max(0.1, ...rows.map(([, v]) => Math.abs(v)));
  return (
    <div className="ar-spread">
      <span className="tiny muted">Where the votes went</span>
      {rows.map(([k, v]) => (
        <div key={k} className="ar-sp-row small">
          <span>{k === 'IND' ? 'Independents' : k === 'OTH' ? 'Others' : g.parties[party[k] ?? k]?.short ?? k}</span>
          <span className="ar-sp-bar"><i className={v >= 0 ? 'up' : 'down'} style={{ width: `${(Math.abs(v) / max) * 50}%`, [v >= 0 ? 'left' : 'right']: '50%', background: k === 'OTH' || k === 'IND' ? undefined : partyColor(g, party[k] ?? k) } as React.CSSProperties} /></span>
          <b className={`num ${v >= 0 ? 'pos-t' : 'neg-t'}`}>{v >= 0 ? '+' : '−'}{Math.abs(v).toFixed(2)}</b>
        </div>
      ))}
    </div>
  );
}
