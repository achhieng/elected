// The hover cards' shared parts on the American election maps (the night's canvas and the web results
// page): two candidates side by side or as bars, tonight against last time on one line, and a county's card.
import { type ReactNode } from 'react';
import { US_STATE_NAMES } from '../data/us';
import { COUNTIES_BY_STATE, countyWord } from '../data/usCounties';
import type { CountyResult } from '../engine/usCounty';
import type { UsRace } from '../engine/usa';
import type { GameState } from '../engine/types';

const D = 'ALP';
const R = 'LIB';
export const sideName = (p: string) => (p === R ? 'Republicans' : p === 'IND' ? 'Independent' : 'Democrats');
export const big = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : `${Math.round(n)}`);

/** Tonight against last time, on one line: the dot is tonight, the tick is last time. */
export function ShiftLine({ now, was, col, since, nowLabel, wasLabel }: { now: number; was: number; col: (p: string) => string; since: string; nowLabel: string; wasLabel: string }) {
  const x = (m: number) => 50 - Math.max(-30, Math.min(30, m)) * (50 / 30);
  const sw = now - was;
  return (
    <div className="usc-shift">
      <div className="usc-shift-h"><span>Since <b>{since}</b></span><small>{Math.abs(sw) < 0.05 ? 'no swing' : `swing ${Math.abs(sw / 2).toFixed(1)} to the ${sw > 0 ? 'Democrats' : 'Republicans'}`}</small></div>
      <u>
        <i style={{ left: `${Math.min(x(now), x(was))}%`, width: `${Math.abs(x(now) - x(was))}%`, background: col(sw > 0 ? D : R) }} />
        <em style={{ left: `${x(was)}%` }} />
        <b style={{ left: `${x(now)}%`, borderColor: col(now >= 0 ? D : R) }} />
      </u>
      <div className="usc-shift-f"><span>Tonight <b>{nowLabel}</b></span><span>{since} <b>{wasLabel}</b></span></div>
    </div>
  );
}
export const lead = (m: number, d = 'D', r = 'R') => `${m >= 0 ? d : r} +${Math.abs(m).toFixed(1)}`;

export function Duel({ rows }: { rows: { name: string; pct?: number; votes?: number; col: string; won?: boolean; avatar?: ReactNode }[] }) {
  return (
    <div className="usc-duel">
      {rows.map((r, i) => (
        <div key={i} className={i ? 'r' : 'l'}>
          {r.avatar}
          <div>
            <span>{r.name}{r.won ? ' ✓' : ''}</span>
            <b className="num" style={{ color: r.col }}>{r.pct === undefined ? '–' : r.pct.toFixed(1)}<i>%</i></b>
            <small className="num">{r.votes === undefined ? '' : Math.round(r.votes).toLocaleString()}</small>
          </div>
        </div>
      ))}
    </div>
  );
}
export function Bars({ rows }: { rows: { name: string; pct?: number; col: string; won?: boolean }[] }) {
  return (
    <div className="usc-cbars">
      {rows.map((r) => (
        <div key={r.name}>
          <span>{r.name}{r.won ? ' ✓' : ''}</span>
          <u><i style={{ width: `${r.pct ?? 0}%`, background: r.col }} /></u>
          <b className="num">{r.pct === undefined ? '–' : r.pct.toFixed(1)}</b>
        </div>
      ))}
    </div>
  );
}

export function CountyHover({ g, x, r, full, col }: { g: GameState; x: CountyResult; r?: UsRace; full: boolean; col: (p?: string) => string }) {
  const left = Object.keys(x.pct).find((p) => p !== R && p !== 'OTH') ?? D;
  const last = (id?: string, fb = '') => g.people[id ?? '']?.last ?? fb;
  const on = x.counted > 0;
  const rows = [
    { name: last(r?.cands[left], sideName(left)), pct: on ? x.pct[left] : undefined, col: col(left), won: x.counted >= 0.995 && x.winner === left },
    { name: last(r?.cands[R], 'Republican'), pct: on ? x.pct[R] : undefined, col: col(R), won: x.counted >= 0.995 && x.winner === R },
  ];
  const m = (x.pct[left] ?? 0) - (x.pct[R] ?? 0);
  return (
    <>
      <div className="usc-hh">
        <div><h4>{x.c.name.replace(/,\s*[A-Z]{2}$/, '')}</h4><small>{US_STATE_NAMES[x.c.st]} · {countyWord(x.c.st)}{COUNTIES_BY_STATE[x.c.st] ? ` · ${big(x.c.votes)} voters in 2024` : ''}</small></div>
        <b style={{ color: on ? col(x.winner) : undefined }}>{on ? `${Math.round(x.counted * 100)}% in` : 'No votes yet'}</b>
      </div>
      <Bars rows={rows} />
      {full && on && <ShiftLine now={m} was={(x.c.d24 - 50) * 2} col={col} since="2024" nowLabel={lead(m)} wasLabel={lead((x.c.d24 - 50) * 2, 'Harris', 'Trump')} />}
      {full && <p className="usc-note">{on ? `${x.votes.toLocaleString()} votes counted` : 'Awaiting the first returns'} · 2020: {lead((x.c.d20 - 50) * 2, 'Biden', 'Trump')}</p>}
    </>
  );
}

