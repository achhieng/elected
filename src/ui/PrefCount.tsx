// The distribution of preferences, round by round, drawn like the election-night graphics:
// party-coloured bars with an abbreviation tile, a striped segment for the votes each
// candidate picked up that round, and a banner for each exclusion.
import { useEffect, useState } from 'react';
import { prefSteps } from '../engine/preferential';
import type { GameState } from '../engine/types';
import { partyColor } from './common';
import { abbr } from './SeatCard';
import { fullName } from '../engine/people';

const signed = (v: number) => (Math.abs(v) < 0.05 ? '+<0.1' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`);

function shade(hex: string, amt: number) {
  if (!hex.startsWith('#')) return hex;
  const n = parseInt(hex.slice(1), 16);
  const c = (x: number) => Math.max(0, Math.min(255, Math.round(x + amt)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

export function partyLabel(g: GameState, p: string) {
  if (p === 'OTH') return 'Others';
  if (p === 'IND') return 'Independent';
  return g.parties[p]?.short ?? p;
}

export function PrefCount({
  g,
  rounds,
  tcp,
  formal,
  tone = 'light',
  caption,
  estimated,
  cands,
}: {
  g: GameState;
  rounds: { counts: Record<string, number>; excluded?: string }[];
  tcp?: { party: string; pct: number }[];
  /** formal votes, to show vote numbers alongside percentages */
  formal?: number;
  tone?: 'light' | 'dark';
  caption?: string;
  /** preferences are projected rather than counted */
  estimated?: boolean;
  /** party -> candidate person id, to name the candidates */
  cands?: Record<string, string>;
}) {
  const steps = prefSteps(rounds, tcp);
  if (!steps.length) return null;
  const max = Math.max(55, ...steps.flatMap((s) => s.rows.map((r) => r.pct)));
  const votes = (pct: number) => (formal ? Math.round((pct / 100) * formal).toLocaleString() : '');
  const finalStep = steps[steps.length - 1];
  const winner = finalStep.rows[0]?.party;
  const name = (p: string) => {
    const person = cands?.[p] ? g.people[cands[p]] : undefined;
    return person ? fullName(person) : partyLabel(g, p);
  };
  return (
    <div className={`pcx ${tone}`}>
      {caption && <div className="pcx-caption">{caption}</div>}
      {steps.map((st, i) => (
        <section key={i} className="pcx-round" aria-label={i === 0 ? 'First preferences' : `Count ${i + 1}`}>
          <header className="pcx-band">
            <span className="pcx-count">{i === 0 ? 'FIRST PREFERENCES' : st.final ? `COUNT ${i + 1} · FINAL` : `COUNT ${i + 1}`}</span>
            {st.excluded && (
              <span className="pcx-excl" style={{ background: partyColor(g, st.excluded) }}>
                {abbr(g, st.excluded)} EXCLUDED
                <b className="num">
                  {st.moved.toFixed(1)}
                  <small>%</small>
                </b>
                {formal ? <span className="pcx-v">{votes(st.moved)} votes</span> : null}
              </span>
            )}
          </header>
          <div className="pcx-rows">
            {st.rows.map((r, k) => {
              const c = partyColor(g, r.party);
              const gained = i > 0 && r.delta > 0.005 ? r.delta : 0;
              const wins = st.final && r.party === winner;
              return (
                <div key={r.party} className={`pcx-row ${r.out ? 'out' : ''} ${wins ? 'win' : ''}`} style={{ background: shade(c, -48), animationDelay: `${k * 0.04}s` }}>
                  <span className="pcx-fill" style={{ width: `${((r.pct - gained) / max) * 100}%`, background: c }} />
                  {gained > 0 && <span className="pcx-gain" style={{ left: `${((r.pct - gained) / max) * 100}%`, width: `${(gained / max) * 100}%`, backgroundColor: shade(c, 40) }} />}
                  <span className="pcx-ab" style={{ background: shade(c, -25) }}>
                    {abbr(g, r.party)}
                  </span>
                  <span className="pcx-name">{name(r.party)}</span>
                  {r.out && <span className="pcx-out">OUT NEXT</span>}
                  {wins && <span className="pcx-win" style={{ color: c }}>✓ ELECTED{estimated ? ' (PROJ.)' : ''}</span>}
                  {gained > 0 && (
                    <span className="pcx-delta" title={formal ? `${votes(gained)} votes` : undefined}>
                      {signed(gained)}
                    </span>
                  )}
                  <b className="num pcx-pct">
                    {r.pct.toFixed(1)}
                    <small>%</small>
                  </b>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {formal ? (
        <div className="pcx-final">
          {finalStep.rows.map((r) => (
            <div key={r.party} className="pcx-fin" style={{ background: partyColor(g, r.party) }}>
              <span>{abbr(g, r.party)}</span>
              <b className="num">{votes(r.pct)}</b>
              <small>{r.pct.toFixed(1)}% 2CP{estimated ? ' (est.)' : ''}</small>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Election-night version: one bar chart that plays the count. Each count, the lowest
 * candidate's bar drops out and the others grow by the preferences they receive (striped),
 * until two candidates remain.
 */
export function PrefRace({
  g,
  rounds,
  tcp,
  formal,
  tone = 'light',
  estimated,
  cands,
}: {
  g: GameState;
  rounds: { counts: Record<string, number>; excluded?: string }[];
  tcp?: { party: string; pct: number }[];
  formal?: number;
  tone?: 'light' | 'dark';
  estimated?: boolean;
  cands?: Record<string, string>;
}) {
  const steps = prefSteps(rounds, tcp);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  /** once the count has played through, follow the live final count as booths report */
  const [atEnd, setAtEnd] = useState(false);
  const last = steps.length - 1;
  useEffect(() => {
    if (!playing || i >= last) return;
    const t = setTimeout(() => setI((x) => Math.min(last, x + 1)), i === 0 ? 1400 : 1800);
    return () => clearTimeout(t);
  }, [playing, i, last]);
  useEffect(() => {
    if (playing && i >= last) {
      setPlaying(false);
      setAtEnd(true);
    }
  }, [playing, i, last]);
  if (!steps.length) return null;
  const idx = atEnd ? last : Math.min(i, last);
  const st = steps[idx];
  const max = Math.max(55, ...steps.flatMap((x) => x.rows.map((r) => r.pct)));
  const votes = (pct: number) => (formal ? Math.round((pct / 100) * formal).toLocaleString() : '');
  const name = (p: string) => {
    const person = cands?.[p] ? g.people[cands[p]] : undefined;
    return person ? fullName(person) : partyLabel(g, p);
  };
  const all = steps[0].rows.map((r) => r.party);
  const alive = st.rows.map((r) => r.party);
  const ROW = 40;
  const winner = steps[last].rows[0]?.party;
  const final = idx === last;
  return (
    <div className={`pcx prace ${tone}`}>
      <header className="pcx-band">
        <span className="pcx-count">{idx === 0 ? 'FIRST PREFERENCES' : final ? `COUNT ${idx + 1} · FINAL` : `COUNT ${idx + 1} OF ${last + 1}`}</span>
        {estimated && final && <span className="prace-live">● LIVE</span>}
        {st.excluded && (
          <span key={idx} className="pcx-excl prace-pop" style={{ background: partyColor(g, st.excluded) }}>
            {abbr(g, st.excluded)} EXCLUDED
            <b className="num">
              {st.moved.toFixed(1)}
              <small>%</small>
            </b>
            {formal ? <span className="pcx-v">{votes(st.moved)} votes distributed</span> : null}
          </span>
        )}
        <span className="prace-ctl">
          <button className="btn sm" onClick={() => { setI(0); setAtEnd(false); setPlaying(true); }} aria-label="Replay the Count" title="Replay">↺</button>
          <button className="btn sm" onClick={() => { setAtEnd(false); setI(Math.max(0, idx - 1)); setPlaying(false); }} disabled={idx === 0} aria-label="Previous Count">‹</button>
          <button className="btn sm" onClick={() => (final ? (setI(0), setAtEnd(false), setPlaying(true)) : (setI(idx), setPlaying((x) => !x)))} aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? '❚❚' : '▶'}
          </button>
          <button className="btn sm" onClick={() => { const n = Math.min(last, idx + 1); setI(n); setPlaying(false); if (n === last) setAtEnd(true); }} disabled={final} aria-label="Next Count">›</button>
        </span>
      </header>
      <div className="prace-steps" aria-hidden="true">
        {steps.map((_, k) => (
          <i key={k} className={k <= idx ? 'on' : ''} onClick={() => { setI(k); setPlaying(false); setAtEnd(k === last); }} />
        ))}
      </div>
      <div className="prace-bars" style={{ height: alive.length * ROW }} aria-live="polite">
        {all.map((p) => {
          const r = st.rows.find((x) => x.party === p);
          const rank = alive.indexOf(p);
          const c = partyColor(g, p);
          const out = !r;
          const pct = r?.pct ?? 0;
          const gained = r && idx > 0 && r.delta > 0.005 ? r.delta : 0;
          const wins = final && p === winner;
          return (
            <div
              key={p}
              className={`pcx-row prace-row ${out ? 'gone' : ''} ${r?.out ? 'out' : ''} ${wins ? 'win' : ''}`}
              style={{ top: (out ? Math.max(0, alive.length - 1) : rank) * ROW, background: shade(c, -48) }}
              aria-hidden={out}
            >
              <span className="pcx-fill" style={{ width: `${((pct - gained) / max) * 100}%`, background: c }} />
              <span className="pcx-gain" style={{ left: `${((pct - gained) / max) * 100}%`, width: `${(gained / max) * 100}%`, backgroundColor: shade(c, 40) }} />
              <span className="pcx-ab" style={{ background: shade(c, -25) }}>
                {abbr(g, p)}
              </span>
              <span className="pcx-name">{name(p)}</span>
              {r?.out && <span className="pcx-out">OUT NEXT</span>}
              {wins && <span className="pcx-win" style={{ color: c }}>✓ ELECTED{estimated ? ' (PROJ.)' : ''}</span>}
              {gained > 0 && <span key={idx} className="pcx-delta prace-pop">{signed(gained)}</span>}
              <b className="num pcx-pct">
                {pct.toFixed(1)}
                <small>%</small>
              </b>
            </div>
          );
        })}
      </div>
      {final && formal ? (
        <div className="pcx-final prace-pop">
          {st.rows.map((r) => (
            <div key={r.party} className="pcx-fin" style={{ background: partyColor(g, r.party) }}>
              <span>{abbr(g, r.party)}</span>
              <b className="num">{votes(r.pct)}</b>
              <small>{r.pct.toFixed(1)}% 2CP{estimated ? ' (est.)' : ''}</small>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
