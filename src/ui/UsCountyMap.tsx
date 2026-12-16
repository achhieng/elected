// The county maps of the American statewide races: every one of the 3,142 real counties, coloured
// as the networks colour them, with the four ways to read the map (who won, by how much, how far it
// moved from 2024, and how much is counted), for one state or the whole country.
import { useMemo, useState, type ReactNode } from 'react';
import { COUNTIES, COUNTIES_BY_STATE, countyWord, type County } from '../data/usCounties';
import { GEO } from '../data/geo';
import { US_STATE_NAMES } from '../data/us';
import { raceCounties, type CountyResult } from '../engine/usCounty';
import type { UsRace } from '../engine/usa';
import type { ElectionNight, GameState } from '../engine/types';
import { partyColor } from './common';

export type CountyMode = 'result' | 'margin' | 'shift' | 'counted';
export const COUNTY_MODES: { id: CountyMode; label: string }[] = [
  { id: 'result', label: 'Result' },
  { id: 'margin', label: 'Margin' },
  { id: 'shift', label: 'Shift from 2024' },
  { id: 'counted', label: 'Votes counted' },
];

export function mixHex(a: string, b: string, k: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (!a.startsWith('#') || !b.startsWith('#') || a.length < 7 || b.length < 7) return b;
  const x = p(a);
  const y = p(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, k))).toString(16).padStart(2, '0')).join('')}`;
}

/** Each county's box on the map, worked out once from its outline. */
const BOX: Record<string, [number, number, number, number]> = {};
export function countyBox(c: County) {
  if (BOX[c.fips]) return BOX[c.fips];
  const n = (c.d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i + 1 < n.length; i += 2) {
    x0 = Math.min(x0, n[i]);
    x1 = Math.max(x1, n[i]);
    y0 = Math.min(y0, n[i + 1]);
    y1 = Math.max(y1, n[i + 1]);
  }
  return (BOX[c.fips] = [x0, y0, x1, y1]);
}
function stateBox(st: string): [number, number, number, number] {
  const cs = COUNTIES_BY_STATE[st] ?? [];
  let b: [number, number, number, number] = [1e9, 1e9, -1e9, -1e9];
  for (const c of cs) {
    const [a, d, e, f] = countyBox(c);
    b = [Math.min(b[0], a), Math.min(b[1], d), Math.max(b[2], e), Math.max(b[3], f)];
  }
  return b;
}

/** The colour of a county in each mode. */
export function countyFill(g: GameState, x: CountyResult | undefined, mode: CountyMode, dark: boolean) {
  const none = dark ? '#2b3331' : '#e9e9e6';
  if (!x) return dark ? '#262b2a' : '#f3f3f1';
  if (mode === 'counted') return x.counted <= 0 ? none : mixHex(dark ? '#33413c' : '#e6f0ee', dark ? '#7fe0c8' : '#0f6e66', x.counted);
  if (x.counted <= 0) return none;
  const D = partyColor(g, Object.keys(x.pct).find((p) => p !== 'LIB' && p !== 'OTH') ?? 'ALP');
  const R = partyColor(g, 'LIB');
  const paper = dark ? '#2b3331' : '#ffffff';
  if (mode === 'shift') {
    const k = Math.min(1, Math.abs(x.shift) / 12);
    return mixHex(dark ? '#3a403e' : '#f4f4f2', x.shift >= 0 ? D : R, 0.12 + k * 0.88);
  }
  const col = partyColor(g, x.winner);
  if (mode === 'margin') return mixHex(paper, col, 0.15 + Math.min(1, x.margin / 50) * 0.85);
  // the networks' three shades: under 5 points, under 15, and more
  const k = x.margin < 5 ? 0.38 : x.margin < 15 ? 0.68 : 1;
  return mixHex(paper, col, x.counted < 1 ? k * 0.8 : k);
}

export function CountyModes({ mode, setMode, extra, hide }: { mode: CountyMode; setMode: (m: CountyMode) => void; extra?: ReactNode; hide?: CountyMode[] }) {
  return (
    <div className="cty-modes" role="group" aria-label="Map mode">
      {COUNTY_MODES.filter((m) => !hide?.includes(m.id)).map((m) => (
        <button key={m.id} className={mode === m.id || (mode === 'shift' && hide?.includes('shift') && m.id === 'result') ? 'on' : ''} onClick={() => setMode(m.id)}>
          {m.label}
        </button>
      ))}
      {extra}
    </div>
  );
}

export function CountyKey({ g, mode, dark, left = 'ALP' }: { g: GameState; mode: CountyMode; dark: boolean; left?: string }) {
  const D = partyColor(g, left);
  const R = partyColor(g, 'LIB');
  const paper = dark ? '#2b3331' : '#ffffff';
  if (mode === 'counted')
    return (
      <div className="cty-key">
        <span>0%</span>
        <i className="cty-ramp" style={{ background: `linear-gradient(90deg, ${dark ? '#33413c' : '#e6f0ee'}, ${dark ? '#7fe0c8' : '#0f6e66'})` }} />
        <span>100% counted</span>
      </div>
    );
  if (mode === 'shift')
    return (
      <div className="cty-key">
        <span>Toward Rep.</span>
        <i className="cty-ramp" style={{ background: `linear-gradient(90deg, ${R}, ${dark ? '#3a403e' : '#f4f4f2'}, ${D})` }} />
        <span>Toward Dem. (vs 2024)</span>
      </div>
    );
  if (mode === 'margin')
    return (
      <div className="cty-key">
        <span>Rep. +50</span>
        <i className="cty-ramp" style={{ background: `linear-gradient(90deg, ${R}, ${paper}, ${D})` }} />
        <span>Dem. +50</span>
      </div>
    );
  return (
    <div className="cty-key">
      {[D, R].map((c, i) => (
        <span key={i} className="cty-steps">
          {[0.38, 0.68, 1].map((k) => <i key={k} style={{ background: mixHex(paper, c, k) }} />)}
          {i === 0 ? 'Democrat' : 'Republican'}
        </span>
      ))}
      <span className="tt-muted">&lt;5 · 5–15 · 15+ pts</span>
    </div>
  );
}

/** The counties of the races on one map: one state, or the whole country. */
export function UsCountyMap({
  g,
  races,
  night,
  st,
  mode,
  dark = false,
  onState,
  height,
}: {
  g: GameState;
  races: UsRace[];
  night?: ElectionNight;
  /** one state, close up; otherwise the country */
  st?: string;
  mode: CountyMode;
  dark?: boolean;
  onState?: (st: string) => void;
  height?: number;
}) {
  const [hover, setHover] = useState<{ fips: string; x: number; y: number } | null>(null);
  // the race shown in each state (a regular Senate race before a special one)
  const byState = useMemo(() => {
    const m = new Map<string, UsRace>();
    for (const r of races) if (!m.has(r.st) || !r.special) m.set(r.st, r);
    return m;
  }, [races]);
  const results = useMemo(() => {
    const out: Record<string, CountyResult> = {};
    for (const [s, r] of byState) {
      if (st && s !== st) continue;
      for (const x of raceCounties(r, night)) out[x.c.fips] = x;
    }
    return out;
    // the night moves on a minute at a time
  }, [byState, st, night?.clock, mode]);
  const list = st ? COUNTIES_BY_STATE[st] ?? [] : COUNTIES;
  const box = st ? stateBox(st) : [0, 0, GEO.width, GEO.height];
  const pad = st ? Math.max(box[2] - box[0], box[3] - box[1]) * 0.04 : 0;
  const vb = `${box[0] - pad} ${box[1] - pad} ${box[2] - box[0] + pad * 2} ${box[3] - box[1] + pad * 2}`;
  const hx = hover ? results[hover.fips] : undefined;
  const hc = hover ? COUNTIES.find((c) => c.fips === hover.fips) : undefined;
  const hr = hc ? byState.get(hc.st) : undefined;
  const line = dark ? '#151a19' : '#ffffff';
  return (
    <div className={`cty-map ${dark ? 'dark' : ''}`} style={height ? { height } : undefined} onPointerLeave={() => setHover(null)}>
      <svg viewBox={vb} preserveAspectRatio="xMidYMid meet">
        {list.map((c) => (
          <path
            key={c.fips}
            d={c.d}
            fill={countyFill(g, results[c.fips], mode, dark)}
            stroke={line}
            strokeWidth={st ? 0.6 : 0.25}
            vectorEffect="non-scaling-stroke"
            className={results[c.fips] ? 'cty live' : 'cty'}
            onPointerMove={(e) => {
              const b = (e.currentTarget.ownerSVGElement?.parentElement as HTMLElement).getBoundingClientRect();
              setHover({ fips: c.fips, x: e.clientX - b.left, y: e.clientY - b.top });
            }}
            onClick={() => onState?.(c.st)}
          />
        ))}
        {/* the state lines over the counties */}
        {!st &&
          Object.entries(GEO.states ?? {}).map(([s, v]) => (
            <path key={s} d={v.d} fill="none" stroke={dark ? '#0b0f0e' : '#ffffff'} strokeWidth={1.3} vectorEffect="non-scaling-stroke" pointerEvents="none" />
          ))}
        {st && GEO.states?.[st] && <path d={GEO.states[st].d} fill="none" stroke={dark ? '#c8d2ce' : '#5b5b57'} strokeWidth={1.2} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
      </svg>
      {hover && hc && (
        <div className="cty-tip" style={{ left: hover.x + 14, top: hover.y + 10 }}>
          <b>
            {hc.name} {countyWord(hc.st) === 'county' ? 'County' : countyWord(hc.st) === 'parish' ? 'Parish' : ''}
          </b>
          <span className="tt-muted"> {US_STATE_NAMES[hc.st] ?? hc.st}</span>
          {hx && hr ? (
            <>
              {Object.entries(hr.cands)
                .sort((a, b) => (hx.pct[b[0]] ?? 0) - (hx.pct[a[0]] ?? 0))
                .map(([p, id]) => {
                  const person = g.people[id];
                  return (
                    <div key={p} className="cty-tip-row">
                      <i style={{ background: partyColor(g, p) }} />
                      <span className="grow">{person ? person.last : p}</span>
                      <b className="num">{hx.counted > 0 ? `${(hx.pct[p] ?? 0).toFixed(1)}%` : '—'}</b>
                    </div>
                  );
                })}
              <div className="tiny tt-muted">
                {hx.counted > 0 ? `${Math.round(hx.counted * 100)}% counted · ${hx.shift >= 0 ? 'D' : 'R'}+${Math.abs(hx.shift).toFixed(1)} shift from 2024` : 'No votes counted yet'}
              </div>
            </>
          ) : (
            <div className="tiny tt-muted">No race here this year</div>
          )}
          <div className="tiny tt-muted">2024: {hc.d24 >= 50 ? `Harris +${(hc.d24 * 2 - 100).toFixed(1)}` : `Trump +${(100 - hc.d24 * 2).toFixed(1)}`}</div>
        </div>
      )}
    </div>
  );
}

/** A county's table: the biggest counties of a state and how each is voting. */
export function CountyTable({ g, r, night, limit = 12 }: { g: GameState; r: UsRace; night?: ElectionNight; limit?: number }) {
  const rows = useMemo(() => raceCounties(r, night).sort((a, b) => b.c.votes - a.c.votes), [r.id, night?.clock]);
  const parties = Object.keys(r.cands);
  const [all, setAll] = useState(false);
  return (
    <div className="cty-table">
      <table>
        <thead>
          <tr>
            <th>{countyWord(r.st) === 'county' ? 'County' : countyWord(r.st) === 'parish' ? 'Parish' : 'Borough'}</th>
            {parties.map((p) => (
              <th key={p} className="num" style={{ color: partyColor(g, p) }}>
                {g.people[r.cands[p]]?.last ?? p}
              </th>
            ))}
            <th className="num">In</th>
            <th className="num">vs 2024</th>
          </tr>
        </thead>
        <tbody>
          {(all ? rows : rows.slice(0, limit)).map((x) => (
            <tr key={x.c.fips}>
              <td>{x.c.name}</td>
              {parties.map((p) => (
                <td key={p} className={`num ${x.counted > 0 && x.winner === p ? 'won' : ''}`} style={x.counted > 0 && x.winner === p ? { color: partyColor(g, p) } : undefined}>
                  {x.counted > 0 ? `${(x.pct[p] ?? 0).toFixed(1)}%` : '—'}
                </td>
              ))}
              <td className="num">{Math.round(x.counted * 100)}%</td>
              <td className="num" style={{ color: x.counted > 0 ? partyColor(g, x.shift >= 0 ? parties.find((p) => p !== 'LIB') ?? 'ALP' : 'LIB') : undefined }}>
                {x.counted > 0 ? `${x.shift >= 0 ? 'D' : 'R'}+${Math.abs(x.shift).toFixed(1)}` : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > limit && (
        <button className="tt-detail" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `All ${rows.length} ${countyWord(r.st) === 'county' ? 'counties' : countyWord(r.st) === 'parish' ? 'parishes' : 'boroughs'} ›`}
        </button>
      )}
    </div>
  );
}
