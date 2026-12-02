// The distribution of preferences as a compact round-by-round list (seat panel):
// who was excluded, how many votes moved, and where they went.
import { prefSteps } from '../engine/preferential';
import type { GameState } from '../engine/types';
import { partyColor } from './common';
import { partyLabel } from './PrefCount';

const pctFmt = (v: number) => `${v.toFixed(1)}%`;
const signed = (v: number) => (Math.abs(v) < 0.05 ? '+<0.1%' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`);

export function PrefList({
  g,
  rounds,
  tcp,
  formal,
  caption,
  estimated,
}: {
  g: GameState;
  rounds: { counts: Record<string, number>; excluded?: string }[];
  tcp?: { party: string; pct: number }[];
  formal?: number;
  caption?: string;
  estimated?: boolean;
}) {
  const steps = prefSteps(rounds, tcp);
  if (!steps.length) return null;
  const max = Math.max(55, ...steps.flatMap((s) => s.rows.map((r) => r.pct)));
  const votes = (pct: number) => (formal ? Math.round((pct / 100) * formal).toLocaleString() : '');
  const finalStep = steps[steps.length - 1];
  const winner = finalStep.rows[0]?.party;
  return (
    <div className="pc light">
      {caption && <div className="pc-caption">{caption}</div>}
      {steps.map((st, i) => (
        <section key={i} className="pc-round" aria-label={i === 0 ? 'First preferences' : `Round ${i + 1}`}>
          <header className="pc-head">
            <span>{i === 0 ? 'Round 1 · First preferences' : `Round ${i + 1} · After ${partyLabel(g, st.excluded ?? '')} excluded`}</span>
            {st.final && i > 0 && <em className="pc-final">Final</em>}
          </header>
          {st.excluded && (
            <div className="pc-elim" style={{ borderColor: partyColor(g, st.excluded) }}>
              <b style={{ color: partyColor(g, st.excluded) }}>{partyLabel(g, st.excluded)}</b> excluded: {pctFmt(st.moved)}
              {formal ? ` (${votes(st.moved)} votes)` : ''} distributed as preferences
            </div>
          )}
          {st.rows.map((r) => {
            const c = partyColor(g, r.party);
            const wins = st.final && r.party === winner;
            return (
              <div key={r.party} className={`pc-row ${r.out ? 'out' : ''}`}>
                <div className="pc-line">
                  <span className="pc-dot" style={{ background: c }} />
                  <span className="pc-name">{partyLabel(g, r.party)}</span>
                  {i > 0 && r.delta > 0.005 && (
                    <span className="pc-delta" style={{ color: c }} title={formal ? `${votes(r.delta)} votes` : undefined}>
                      {signed(r.delta)}
                    </span>
                  )}
                  {r.out && <span className="pc-tag">Out next →</span>}
                  {wins && <span className="pc-win">✓ Wins</span>}
                  <b className="pc-pct" style={{ color: r.out ? undefined : c }}>
                    {pctFmt(r.pct)}
                  </b>
                </div>
                <div className="pc-track" style={{ background: `color-mix(in srgb, ${c} 16%, transparent)` }}>
                  {i > 0 && r.delta > 0.005 && <i className="pc-gain" style={{ left: `${((r.pct - r.delta) / max) * 100}%`, width: `${(r.delta / max) * 100}%`, background: c }} />}
                  <i className="pc-fill" style={{ width: `${((r.pct - (i > 0 ? Math.max(0, r.delta) : 0)) / max) * 100}%`, background: c }} />
                </div>
              </div>
            );
          })}
        </section>
      ))}
      <section className="pc-round pc-summary">
        <header className="pc-head">
          <span>Final two-candidate-preferred{estimated ? ' (projected)' : ''}</span>
        </header>
        {finalStep.rows.map((r) => (
          <div key={r.party} className="pc-sum">
            <span className="pc-dot" style={{ background: partyColor(g, r.party) }} />
            <span className="pc-name">{partyLabel(g, r.party)}</span>
            {r.party === winner && <span className="pc-win">✓ Wins</span>}
            {formal ? <span className="pc-votes">{votes(r.pct)}</span> : null}
            <b className="pc-pct">{pctFmt(r.pct)}</b>
          </div>
        ))}
      </section>
    </div>
  );
}
