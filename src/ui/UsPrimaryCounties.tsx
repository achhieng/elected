// A statewide primary county by county: each county coloured for the candidate ahead there (in the
// campaign's colour), deeper for a bigger lead, with the same map modes as the general election.
import { useMemo, useState } from 'react';
import { COUNTIES_BY_STATE, countyWord } from '../data/usCounties';
import { GEO } from '../data/geo';
import { primaryCounties } from '../engine/usCounty';
import { revealed } from './UsPrimaryCards';
import { countyBox, mixHex, type CountyMode } from './UsCountyMap';
import type { NightItem } from './UsPrimaryNight';
import type { GameState } from '../engine/types';

// a candidate's wing: +1 runs best in the party's bluer counties, -1 in its redder ones
const WING: Record<string, number> = { dsa: 1.2, prog: 0.9, mod: -0.2, cons: -0.8, maga: -0.6 };
const wingOf = (party: string, f: string) => (party === 'LIB' ? (f === 'mod' ? 0.9 : f === 'cons' ? 0.3 : -0.6) : WING[f] ?? 0);

function useCounties(it: NightItem, reveal: number) {
  return useMemo(() => {
    const fin = it.res?.pct ?? {};
    const cands = it.r.cands.filter((c) => fin[c.id] !== undefined).map((c) => ({ id: c.id, pct: fin[c.id], wing: wingOf(it.r.party, c.faction) }));
    if (!cands.length) return [];
    return primaryCounties(it.st, it.key, cands, reveal);
  }, [it.key, Math.round(reveal * 200)]);
}

export function PrimaryCountyMap({ g, it, reveal, mode, dark }: { g: GameState; it: NightItem; reveal: number; mode: CountyMode; dark: boolean }) {
  const rows = useCounties(it, reveal);
  const [hover, setHover] = useState<{ fips: string; x: number; y: number } | null>(null);
  const cs = COUNTIES_BY_STATE[it.st] ?? [];
  const byF = Object.fromEntries(rows.map((x) => [x.c.fips, x]));
  const colOf = (id: string) => it.r.cands.find((c) => c.id === id)?.color ?? '#888888';
  const paper = dark ? '#2b3331' : '#ffffff';
  const none = dark ? '#3a4441' : '#e4e4e0';
  let b: [number, number, number, number] = [1e9, 1e9, -1e9, -1e9];
  for (const c of cs) {
    const [a, d, e, f] = countyBox(c);
    b = [Math.min(b[0], a), Math.min(b[1], d), Math.max(b[2], e), Math.max(b[3], f)];
  }
  const pad = Math.max(b[2] - b[0], b[3] - b[1]) * 0.04;
  const fill = (fips: string) => {
    const x = byF[fips];
    if (!x) return none;
    if (mode === 'counted') return x.counted <= 0 ? none : mixHex(dark ? '#33413c' : '#e6f0ee', dark ? '#7fe0c8' : '#0f6e66', x.counted);
    if (x.counted <= 0) return none;
    const col = colOf(x.winner);
    if (mode === 'margin') return mixHex(paper, col, 0.2 + Math.min(1, x.margin / 40) * 0.8);
    return mixHex(paper, col, x.margin < 5 ? 0.42 : x.margin < 15 ? 0.7 : 1);
  };
  const hx = hover ? byF[hover.fips] : undefined;
  return (
    <div className={`cty-map ${dark ? 'dark' : ''}`} onPointerLeave={() => setHover(null)}>
      {cs.length ? (
        <svg viewBox={`${b[0] - pad} ${b[1] - pad} ${b[2] - b[0] + pad * 2} ${b[3] - b[1] + pad * 2}`} preserveAspectRatio="xMidYMid meet">
          {cs.map((c) => (
            <path
              key={c.fips}
              d={c.d}
              fill={fill(c.fips)}
              stroke={dark ? '#151a19' : '#ffffff'}
              strokeWidth={0.6}
              vectorEffect="non-scaling-stroke"
              className="cty live"
              onPointerMove={(e) => {
                const r = (e.currentTarget.ownerSVGElement?.parentElement as HTMLElement).getBoundingClientRect();
                setHover({ fips: c.fips, x: e.clientX - r.left, y: e.clientY - r.top });
              }}
            />
          ))}
          {GEO.states?.[it.st] && <path d={GEO.states[it.st].d} fill="none" stroke={dark ? '#c8d2ce' : '#5b5b57'} strokeWidth={1.2} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
        </svg>
      ) : null}
      {hover && hx && (
        <div className="cty-tip" style={{ left: hover.x + 14, top: hover.y + 10 }}>
          <b>{hx.c.name}{countyWord(hx.c.st) === 'county' ? ' County' : countyWord(hx.c.st) === 'parish' ? ' Parish' : ''}</b>
          {hx.counted > 0 ? (
            Object.entries(hx.pct)
              .sort((a, b2) => b2[1] - a[1])
              .slice(0, 4)
              .map(([id, v]) => (
                <div key={id} className="cty-tip-row">
                  <i style={{ background: colOf(id) }} />
                  <span className="grow">{it.r.cands.find((c) => c.id === id)?.name}</span>
                  <b className="num">{v.toFixed(1)}%</b>
                </div>
              ))
          ) : (
            <div className="tiny tt-muted">No votes counted yet</div>
          )}
          {hx.counted > 0 && <div className="tiny tt-muted">{Math.round(hx.counted * 100)}% counted</div>}
        </div>
      )}
      {!g && null}
    </div>
  );
}

/** The biggest counties of a statewide primary. */
export function PrimaryCountyTable({ g, it, reveal }: { g: GameState; it: NightItem; reveal: number }) {
  const rows = useCounties(it, reveal);
  const [all, setAll] = useState(false);
  const f = revealed(it.r, it.res, reveal);
  const cands = it.r.cands.filter((c) => it.res?.pct[c.id] !== undefined).sort((a, b) => (f.pct[b.id] ?? 0) - (f.pct[a.id] ?? 0)).slice(0, 4);
  const list = [...rows].sort((a, b) => b.c.votes - a.c.votes);
  if (!rows.length) return null;
  return (
    <div className="cty-table">
      <table>
        <thead>
          <tr>
            <th>{countyWord(it.st) === 'county' ? 'County' : countyWord(it.st) === 'parish' ? 'Parish' : 'Borough'}</th>
            {cands.map((c) => (
              <th key={c.id} className="num" style={{ color: c.color }}>{c.name.split(' ').slice(-1)[0]}</th>
            ))}
            <th className="num">In</th>
          </tr>
        </thead>
        <tbody>
          {(all ? list : list.slice(0, 8)).map((x) => (
            <tr key={x.c.fips}>
              <td>{x.c.name}</td>
              {cands.map((c) => (
                <td key={c.id} className={`num ${x.counted > 0 && x.winner === c.id ? 'won' : ''}`} style={x.counted > 0 && x.winner === c.id ? { color: c.color } : undefined}>
                  {x.counted > 0 ? `${(x.pct[c.id] ?? 0).toFixed(1)}%` : '—'}
                </td>
              ))}
              <td className="num">{Math.round(x.counted * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      {list.length > 8 && <button className="tt-detail" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `All ${list.length} ›`}</button>}
      {!g && null}
    </div>
  );
}
