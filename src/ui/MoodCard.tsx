// Public mood: government approval overall and by issue, and how voters feel about taxes and debt.
import { tint } from './theme';
import { MOOD_ISSUES, issueName } from '../engine/mood';
import { LineChart } from './common';
import type { GameState } from '../engine/types';

const tone = (v: number) => (v >= 50 ? 'var(--good)' : v >= 40 ? '#b98a12' : 'var(--bad)');

function Spark({ values }: { values: number[] }) {
  if (values.length < 3) return null;
  const lo = Math.min(...values) - 1;
  const hi = Math.max(...values) + 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(1)},${(22 - ((v - lo) / (hi - lo)) * 20).toFixed(1)}`).join(' ');
  return (
    <svg className="mood-spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Tile({ label, v, delta, spark }: { label: string; v: number; delta?: number; spark?: number[] }) {
  return (
    <div className="mood-tile" style={{ color: tone(v) }}>
      <b className="num">{Math.round(v)}<small>%</small></b>
      <span className="mood-tl">{label}</span>
      {delta !== undefined && Math.abs(delta) >= 0.5 ? (
        <em className={delta > 0 ? 'pos-t' : 'neg-t'}>
          {delta > 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(1)}
        </em>
      ) : (
        <em className="muted">steady</em>
      )}
      {spark && <Spark values={spark} />}
    </div>
  );
}

export function MoodCard({ g, full }: { g: GameState; full?: boolean }) {
  const m = g.mood;
  if (!m) return null;
  const hist = m.history.slice(-52);
  const prev = hist.length > 4 ? hist[hist.length - 5] : undefined;
  const issues = [...MOOD_ISSUES].sort((a, b) => (g.national.salience[b] ?? 0) - (g.national.salience[a] ?? 0));
  const govName = g.government.bloc === 'labor' ? 'Labor' : g.government.bloc === 'coalition' ? 'Coalition' : g.parties[g.government.party]?.short ?? 'Government';
  const list = full ? issues : issues.slice(0, 5);
  return (
    <div className="card mood-card">
      <div className="row between">
        <span className="section-title" style={{ margin: 0 }}>Public Mood</span>
        <span className="tiny muted">{govName} Government</span>
      </div>
      <div className="mood-tiles">
        <Tile label="Government Approval" v={m.approval} delta={prev ? m.approval - prev.approval : undefined} />
        <Tile label="Taxation Approval" v={m.tax} delta={prev ? m.tax - prev.tax : undefined} />
        <Tile label="Debt Approval" v={m.debt} delta={prev ? m.debt - prev.debt : undefined} />
      </div>
      {full && hist.length > 3 && (
        <LineChart
          height={130}
          yMin={10}
          yMax={90}
          series={[
            { name: 'Government Approval', color: tint('#1f5a46'), values: hist.map((h) => h.approval) },
            { name: 'Taxation Approval', color: '#d39b12', values: hist.map((h) => h.tax) },
            { name: 'Debt Approval', color: '#9b2335', values: hist.map((h) => h.debt) },
          ]}
        />
      )}
      <div className="mood-sub">
        <span>Approval By Issue</span>
        <span className="tiny muted">{full ? 'most important first' : 'top five issues'}</span>
      </div>
      <div className={`mood-issues ${full ? 'two' : ''}`}>
        {list.map((id) => {
          const v = m.issues[id] ?? 50;
          return (
            <div key={id} className="mood-line">
              <span className="mood-name">{issueName(id)}</span>
              <span className="mood-track">
                <i style={{ width: `${v}%`, background: tone(v) }} />
              </span>
              <b className="num" style={{ color: tone(v) }}>{Math.round(v)}</b>
            </div>
          );
        })}
      </div>
      {full && m.drivers && (
        <div className="tiny muted">
          This week: {m.drivers.map((x) => `${x.label.toLowerCase()} ${x.value >= 0 ? 'helping' : 'hurting'} the government`).join(' · ')}.
        </div>
      )}
    </div>
  );
}
