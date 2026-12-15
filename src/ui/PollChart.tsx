import { COAL_NAME, JURISDICTIONS, coalParty, type JurId } from '../engine/jur';
const JUR_IS_US = (g: GameState) => g.settings.jurisdiction === 'us' || g.settings.jurisdiction === 'usst';
// Poll tracker: every published poll as a dot, a smoothed trend line through them with a
// shaded uncertainty band, and the last election's result marked on the axis.
import { useMemo, useState } from 'react';
import { seriesName } from '../engine/newParty';
import type { GameState } from '../engine/types';
import { partyColor } from './common';
import { fmtDate } from '../engine/setup';
import { ownPollParties } from '../engine/newParty';
import { nationalTwoParty, twoPartyShare } from '../engine/model';

type Mode = 'primary' | 'tpp' | 'tcp';
interface Pt {
  t: number;
  sample: number;
  v: Record<string, number>;
}
const DAY = 86400000;

/** A moment worth marking on a poll chart: an election, a Budget, a strike. */
export interface ChartEvent {
  t: number;
  label: string;
  kind: 'election' | 'budget' | 'strike';
}
/** Elections, Budgets and strikes in a parliament's history, for the poll charts. */
export function chartEvents(w: GameState): ChartEvent[] {
  const out: ChartEvent[] = [];
  const T = (d: string) => new Date(d + 'T00:00:00Z').getTime();
  for (const e of w.elections) if (e.kind === 'federal') out.push({ t: T(e.date), label: 'Election', kind: 'election' });
  const budgets = w.bills.filter((b) => b.budget);
  if (budgets.length) for (const b of budgets) out.push({ t: T(b.introduced), label: `Budget ’${b.introduced.slice(2, 4)}`, kind: 'budget' });
  else {
    // a parliament running in the background: its Budget comes in its usual month each year
    const j = JURISDICTIONS[(w.settings.jurisdiction ?? 'federal') as JurId];
    if (j)
      for (let y = 2025; y <= new Date(w.date).getUTCFullYear(); y++) {
        const d = `${y}-${String(j.budgetMonth + 1).padStart(2, '0')}-${String(j.budgetDays[0]).padStart(2, '0')}`;
        if (d <= w.date) out.push({ t: T(d), label: `Budget ’${String(y).slice(2)}`, kind: 'budget' });
      }
  }
  for (const u of w.unrestLog ?? []) if (u.kind === 'strike') out.push({ t: T(u.date), label: 'Strike', kind: 'strike' });
  return out.sort((a, b) => a.t - b.t);
}

/** Dashed lines for each event in view, labelled where there is room. */
function EventMarks({ events, X, x0, x1, top, bottom }: { events: ChartEvent[]; X: (t: number) => number; x0: number; x1: number; top: number; bottom: number }) {
  let lastX = -1e9;
  return (
    <g pointerEvents="none">
      {events
        .filter((e) => e.t >= x0 && e.t <= x1)
        .map((e, i) => {
          const x = X(e.t);
          const room = x - lastX > 46;
          if (room) lastX = x;
          return (
            <g key={i}>
              <line x1={x} x2={x} y1={top} y2={bottom} className={`pc-ev ${e.kind}`} />
              {room && (
                <text x={x + 4} y={top + 10} className={`pc-ax pc-evl ${e.kind}`}>
                  {e.label}
                </text>
              )}
            </g>
          );
        })}
    </g>
  );
}
const W = 760;
const H = 340;
const PAD = { l: 44, r: 128, t: 14, b: 30 };

export function PollChart({ g, mode }: { g: GameState; mode: Mode }) {
  const [hover, setHover] = useState<number | null>(null);
  const events = useMemo(() => chartEvents(g), [g.elections, g.bills.length, g.date]);
  const series = useMemo(() => {
    const coal = partyColor(g, coalParty((g.settings.jurisdiction ?? 'federal') as JurId));
    return mode === 'primary'
      ? [
          { key: 'COAL', name: COAL_NAME[(g.settings.jurisdiction ?? 'federal') as JurId], color: coal },
          { key: 'ALP', name: seriesName(g, 'ALP'), color: partyColor(g, 'ALP') },
          ...(g.parties.ONP || !JUR_IS_US(g) ? [{ key: 'ONP', name: seriesName(g, 'ONP'), color: partyColor(g, 'ONP') }] : []),
          { key: 'GRN', name: seriesName(g, 'GRN'), color: partyColor(g, 'GRN') },
          // new parties, polled in their own right from the week they were founded
          ...ownPollParties(g).map((k) => ({ key: k, name: g.parties[k]?.short ?? k, color: partyColor(g, k) })),
          { key: 'OTH', name: 'Others', color: '#9aa0a8' },
        ]
      : mode === 'tcp'
        ? // the two parties the polls now put in the final two (whoever has passed Labor or the Coalition)
          (() => {
            const two = nationalTwoParty(g.national.primary as Record<string, number>);
            const nm = (k: string) => (k === 'COAL' ? COAL_NAME[(g.settings.jurisdiction ?? 'federal') as JurId] : seriesName(g, k));
            const col = (k: string) => (k === 'COAL' ? coal : partyColor(g, k));
            return [
              { key: two.a, name: nm(two.a), color: col(two.a) },
              { key: two.b, name: nm(two.b), color: col(two.b) },
            ];
          })()
      : g.settings.jurisdiction === 'nz'
        ? [
            { key: 'ALP', name: '\u2060Left', color: partyColor(g, 'ALP') },
            { key: 'COAL', name: '\u2060Right', color: coal },
          ]
        : [
            { key: 'ALP', name: seriesName(g, 'ALP'), color: partyColor(g, 'ALP') },
            { key: 'COAL', name: COAL_NAME[(g.settings.jurisdiction ?? 'federal') as JurId], color: coal },
          ];
  }, [g, mode]);

  const model = useMemo(() => {
    const own = ownPollParties(g);
    const toPt = (date: string, sample: number, prim: Record<string, number>, tpp: number): Pt => ({
      t: new Date(date + 'T00:00:00Z').getTime(),
      sample,
      v:
        mode === 'primary'
          ? { ALP: prim.ALP ?? 0, COAL: prim.COAL ?? 0, GRN: prim.GRN ?? 0, ONP: prim.ONP ?? 0, OTH: (prim.OTH ?? 0) + (prim.IND ?? 0) + (JUR_IS_US(g) ? prim.ONP ?? 0 : 0), ...Object.fromEntries(own.filter((k) => prim[k] !== undefined).map((k) => [k, prim[k]])) }
          : mode === 'tcp'
            ? (() => {
                const [a, b] = [series[0].key, series[1].key];
                const v = twoPartyShare(prim, a, b);
                return { [a]: v, [b]: 100 - v };
              })()
            : { ALP: tpp, COAL: 100 - tpp },
    });
    const polls = [...g.polls].reverse().map((p) => toPt(p.date, p.sample, p.primary, p.tpp));
    const elections = g.elections.filter((e) => e.kind === 'federal');
    const lastEl = elections[elections.length - 1];
    const anchors = elections.map((e) => toPt(e.date, 6000, e.primary, e.tpp));
    const now = new Date(g.date + 'T00:00:00Z').getTime();
    const start = Math.min(lastEl ? new Date(lastEl.date + 'T00:00:00Z').getTime() : now, polls[0]?.t ?? now) - 14 * DAY;
    const x0 = Math.max(start, now - 3 * 365 * DAY);
    const x1 = now + 10 * DAY;
    const all = [...anchors.filter((a) => a.t >= x0 - 30 * DAY), ...polls.filter((p) => p.t >= x0)];
    // kernel smoother, one estimate a week
    const tau = 30 * DAY;
    const grid: { t: number; v: Record<string, number>; band: Record<string, number> }[] = [];
    const firstT = Math.max(x0, Math.min(...all.map((p) => p.t)));
    const ts: number[] = [];
    for (let t = firstT; t < now; t += 7 * DAY) ts.push(t);
    ts.push(now);
    for (const t of ts) {
      const ws = all.map((p) => Math.exp(-0.5 * ((t - p.t) / tau) ** 2) * Math.sqrt(p.sample / 1000));
      const sw = ws.reduce((a, b) => a + b, 0);
      if (sw < 0.05) continue;
      const sw2 = ws.reduce((a, b) => a + b * b, 0);
      const neff = (sw * sw) / sw2;
      const v: Record<string, number> = {};
      const band: Record<string, number> = {};
      for (const s of series) {
        // a series polled only since some date (a new party): smooth over the polls that asked about it
        const has = all.map((p) => p.v[s.key] !== undefined);
        const swS = ws.reduce((a, w, i) => a + (has[i] ? w : 0), 0);
        if (swS < 0.05 || (!has.some((h, i) => h && all[i].t <= t + 7 * DAY))) continue;
        const m = all.reduce((a, p, i) => a + (has[i] ? ws[i] * p.v[s.key] : 0), 0) / swS;
        const res = all.reduce((a, p, i) => a + (has[i] ? ws[i] * (p.v[s.key] - m) ** 2 : 0), 0) / swS;
        const nS = (all.reduce((a, p, i) => a + ws[i] * p.sample, 0) / sw) * neff;
        v[s.key] = m;
        band[s.key] = Math.max(0.7, 1.96 * Math.sqrt(res / Math.max(1, neff) + (m * (100 - m)) / Math.max(400, nS)) + 0.4);
      }
      grid.push({ t, v, band });
    }
    return { polls: polls.filter((p) => p.t >= x0), lastEl: lastEl && toPt(lastEl.date, 0, lastEl.primary, lastEl.tpp), lastLabel: lastEl?.label, x0, x1, grid };
  }, [g.polls, g.elections, g.date, mode, series]);

  const [y0, y1] = mode === 'primary' ? [0, 50] : [30, 70];
  const X = (t: number) => PAD.l + ((t - model.x0) / (model.x1 - model.x0)) * (W - PAD.l - PAD.r);
  const Y = (v: number) => PAD.t + (1 - (Math.max(y0, Math.min(y1, v)) - y0) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const yTicks = mode === 'primary' ? [0, 10, 20, 30, 40, 50] : [30, 40, 50, 60, 70];
  // month gridlines and year labels
  const months: { t: number; year: boolean }[] = [];
  const d = new Date(model.x0);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  while (d.getTime() < model.x1) {
    months.push({ t: d.getTime(), year: d.getUTCMonth() === 0 });
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  const showYears = months.some((m) => m.year);
  const longRange = model.x1 - model.x0 > 2.2 * 365 * DAY;
  const grid = model.grid;
  const path = (k: string) =>
    grid
      .filter((p) => p.v[k] !== undefined)
      .map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)},${Y(p.v[k]).toFixed(1)}`)
      .join(' ');
  const band = (k: string) => {
    const gk = grid.filter((p) => p.v[k] !== undefined);
    return gk.length
      ? `M${gk.map((p) => `${X(p.t).toFixed(1)},${Y(p.v[k] + p.band[k]).toFixed(1)}`).join(' L')} L${[...gk]
          .reverse()
          .map((p) => `${X(p.t).toFixed(1)},${Y(p.v[k] - p.band[k]).toFixed(1)}`)
          .join(' L')}Z`
      : '';
  };
  const last = grid[grid.length - 1];
  // end labels, nudged apart
  const ends = last
    ? series
        .filter((s) => last.v[s.key] !== undefined)
        .map((s) => ({ ...s, v: last.v[s.key], y: Y(last.v[s.key]) }))
        .sort((a, b) => a.y - b.y)
    : [];
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
  const hv = hover !== null ? grid[hover] : undefined;
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    if (!grid.length) return;
    let best = 0;
    for (let i = 1; i < grid.length; i++) if (Math.abs(X(grid[i].t) - x) < Math.abs(X(grid[best].t) - x)) best = i;
    setHover(best);
  };
  const elX = model.lastEl ? X(Math.max(model.x0, model.lastEl.t)) : undefined;
  return (
    <div className="pchart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={mode === 'primary' ? 'Primary vote polling trend' : 'Two-party-preferred polling trend'} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        {months.map((m) => (
          <line key={m.t} x1={X(m.t)} x2={X(m.t)} y1={PAD.t} y2={H - PAD.b} className={m.year ? 'pc-gy' : 'pc-gm'} />
        ))}
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={Y(v)} y2={Y(v)} className={mode !== 'primary' && v === 50 ? 'pc-g50' : 'pc-gh'} />
            <text x={PAD.l - 8} y={Y(v) + 4} textAnchor="end" className="pc-ax">
              {v}%
            </text>
          </g>
        ))}
        {months
          .filter((m) => m.year || (!longRange && new Date(m.t).getUTCMonth() % 3 === 0) || (!showYears && new Date(m.t).getUTCMonth() % 2 === 0))
          .map((m) => (
            <text key={m.t} x={X(m.t)} y={H - 10} textAnchor="middle" className={m.year ? 'pc-ax pc-yr' : 'pc-ax'}>
              {m.year ? new Date(m.t).getUTCFullYear() : new Date(m.t).toLocaleString('en-AU', { month: 'short', timeZone: 'UTC' })}
            </text>
          ))}
        <EventMarks events={events} X={X} x0={model.x0} x1={model.x1} top={PAD.t} bottom={H - PAD.b} />
        {series.map((s) => (
          <path key={s.key + 'b'} d={band(s.key)} fill={s.color} opacity={0.17} />
        ))}
        {model.polls.map((p, i) =>
          series.filter((s) => p.v[s.key] !== undefined).map((s) => <circle key={i + s.key} cx={X(p.t)} cy={Y(p.v[s.key])} r={Math.max(2.2, Math.min(5.5, Math.sqrt(p.sample) / 9))} fill={s.color} opacity={0.42} />),
        )}
        {series.map((s) => (
          <path key={s.key} d={path(s.key)} fill="none" stroke={s.color} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {model.lastEl &&
          series.filter((s) => model.lastEl!.v[s.key] !== undefined).map((s) => {
            const y = Y(model.lastEl!.v[s.key]);
            const x = Math.max(PAD.l, elX ?? PAD.l);
            return <path key={s.key + 't'} d={`M${x - 1},${y - 5} L${x + 7},${y} L${x - 1},${y + 5}Z`} fill={s.color} />;
          })}
        {ends.map((e) => (
          <g key={e.key + 'e'}>
            <circle cx={X(last!.t)} cy={Y(e.v)} r={3.5} fill={e.color} />
            <text x={W - PAD.r + 8} y={e.y + 4} className="pc-end" fill={e.color}>
              {e.name} {e.v.toFixed(1)}
            </text>
          </g>
        ))}
        {hv && (
          <g pointerEvents="none">
            <line x1={X(hv.t)} x2={X(hv.t)} y1={PAD.t} y2={H - PAD.b} className="pc-hover" />
            {series.filter((s) => hv.v[s.key] !== undefined).map((s) => (
              <circle key={s.key + 'h'} cx={X(hv.t)} cy={Y(hv.v[s.key])} r={4.5} fill="#fff" stroke={s.color} strokeWidth={2.5} />
            ))}
          </g>
        )}
      </svg>
      {hv && (
        <div className="pchart-tip" style={X(hv.t) / W > 0.6 ? { right: `${100 - (X(hv.t) / W) * 100}%`, transform: 'translateX(-10px)' } : { left: `${(X(hv.t) / W) * 100}%` }}>
          <b>{fmtDate(new Date(hv.t).toISOString().slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' })}</b>
          {series
            .filter((s) => hv.v[s.key] !== undefined)
            .sort((a, b) => hv.v[b.key] - hv.v[a.key])
            .map((s) => (
              <span key={s.key}>
                <i style={{ background: s.color }} />
                {s.name} <b>{hv.v[s.key].toFixed(1)}%</b> <small>±{hv.band[s.key].toFixed(1)}</small>
              </span>
            ))}
        </div>
      )}
      <div className="pchart-foot tiny muted">
        Each dot is a published poll, sized by sample. Lines are a weighted rolling average with a 95% band. Dashed lines mark elections, Budgets and strikes.
        {model.lastEl ? ` Triangles mark the ${model.lastLabel ?? 'last election'} result.` : ''}
      </div>
    </div>
  );
}

/**
 * A tracker for weekly series such as leader approval and the head-to-head, drawn the same way as
 * the poll tracker: each week's reading as a dot, a smoothed line through them, the latest value
 * labelled at the end, and the numbers for any week on hover.
 */
export function TrackChart({ series, dates, marker, label, unit = '%', events = [], polls, endText, foot }: {
  series: { key: string; name: string; color: string; values: (number | null)[] }[];
  dates: string[];
  marker?: number;
  label: string;
  unit?: string;
  events?: ChartEvent[];
  /** published polls to draw as dots (sized by sample) in place of the weekly readings */
  polls?: { date: string; sample: number; v: Record<string, number | undefined> }[];
  /** the end label for a series, when it should read differently from "name value" */
  endText?: Record<string, string>;
  foot?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const n = dates.length;
  const ts = useMemo(() => dates.map((d) => new Date(d + 'T00:00:00Z').getTime()), [dates]);
  // a weighted rolling average (Gaussian, about five weeks wide) with a 95% band, as on the poll
  // tracker. A null is a week the person was not in the role: their line stops there.
  const fit = useMemo(
    () =>
      series.map((s) => {
        const m: (number | null)[] = [];
        const b: number[] = [];
        for (let i = 0; i < n; i++) {
          if (s.values[i] === null || s.values[i] === undefined) {
            m.push(null);
            b.push(0);
            continue;
          }
          let sw = 0;
          let sw2 = 0;
          let a = 0;
          for (let j = Math.max(0, i - 8); j <= Math.min(n - 1, i + 8); j++) {
            const v = s.values[j];
            if (v === null || v === undefined) continue;
            const w = Math.exp(-0.5 * ((i - j) / 2.2) ** 2);
            sw += w;
            sw2 += w * w;
            a += w * v;
          }
          const mean = a / sw;
          let res = 0;
          for (let j = Math.max(0, i - 8); j <= Math.min(n - 1, i + 8); j++) {
            const v = s.values[j];
            if (v === null || v === undefined) continue;
            res += Math.exp(-0.5 * ((i - j) / 2.2) ** 2) * (v - mean) ** 2;
          }
          const neff = (sw * sw) / sw2;
          const mm = Math.max(5, Math.min(95, mean));
          m.push(mean);
          b.push(Math.max(1.2, 1.96 * Math.sqrt(res / sw / Math.max(1, neff) + (mm * (100 - mm)) / (1000 * Math.max(1, neff))) + 0.5));
        }
        return { m, b };
      }),
    [series, n],
  );
  if (n < 2) return <p className="small muted">Tracking starts next week.</p>;
  const all: number[] = [];
  for (const [si, s] of series.entries())
    for (let i = 0; i < n; i++) {
      const v = s.values[i];
      const mm = fit[si].m[i];
      if (v !== null && v !== undefined) all.push(v);
      if (mm !== null) all.push(mm + fit[si].b[i], mm - fit[si].b[i]);
    }
  if (marker !== undefined) all.push(marker);
  for (const p of polls ?? []) for (const s of series) if (p.v[s.key] !== undefined) all.push(p.v[s.key]!);
  const lo = Math.max(0, Math.floor((Math.min(...all) - 3) / 5) * 5);
  const hi = Math.min(100, Math.ceil((Math.max(...all) + 3) / 5) * 5);
  const step = hi - lo > 40 ? 10 : 5;
  const yTicks: number[] = [];
  for (let v = lo; v <= hi; v += step) yTicks.push(v);
  const x0 = ts[0];
  const x1 = ts[n - 1] + 7 * DAY;
  const X = (t: number) => PAD.l + ((t - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const Y = (v: number) => PAD.t + (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const months: { t: number; year: boolean }[] = [];
  const d = new Date(x0);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  while (d.getTime() < x1) {
    months.push({ t: d.getTime(), year: d.getUTCMonth() === 0 });
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  const longRange = x1 - x0 > 2.2 * 365 * DAY;
  // runs of consecutive weeks with a value
  const runs = (si: number) => {
    const out: number[][] = [];
    let cur: number[] = [];
    for (let i = 0; i < n; i++) {
      if (fit[si].m[i] === null) {
        if (cur.length) out.push(cur);
        cur = [];
      } else cur.push(i);
    }
    if (cur.length) out.push(cur);
    return out;
  };
  // end labels: where each line finishes (its last week in the role)
  const ends = series
    .map((s, si) => {
      let li = -1;
      for (let i = n - 1; i >= 0; i--) if (fit[si].m[i] !== null) {
        li = i;
        break;
      }
      return li < 0 ? null : { ...s, i: li, v: fit[si].m[li]!, y: Y(fit[si].m[li]!), current: li === n - 1 };
    })
    .filter((e): e is NonNullable<typeof e> => !!e)
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(X(ts[i]) - x) < Math.abs(X(ts[best]) - x)) best = i;
    setHover(best);
  };
  return (
    <div className="pchart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        {months.map((m) => (
          <line key={m.t} x1={X(m.t)} x2={X(m.t)} y1={PAD.t} y2={H - PAD.b} className={m.year ? 'pc-gy' : 'pc-gm'} />
        ))}
        <EventMarks events={events} X={X} x0={x0} x1={x1} top={PAD.t} bottom={H - PAD.b} />
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={Y(v)} y2={Y(v)} className={v === marker ? 'pc-g50' : 'pc-gh'} />
            <text x={PAD.l - 8} y={Y(v) + 4} textAnchor="end" className="pc-ax">
              {v}
              {unit}
            </text>
          </g>
        ))}
        {months
          .filter((m) => m.year || (!longRange && new Date(m.t).getUTCMonth() % 3 === 0))
          .map((m) => (
            <text key={m.t} x={X(m.t)} y={H - 10} textAnchor="middle" className={m.year ? 'pc-ax pc-yr' : 'pc-ax'}>
              {m.year ? new Date(m.t).getUTCFullYear() : new Date(m.t).toLocaleString('en-AU', { month: 'short', timeZone: 'UTC' })}
            </text>
          ))}
        {series.map((s, si) =>
          runs(si).map((run) =>
            run.length > 1 ? (
              <path
                key={s.key + 'b' + run[0]}
                d={`M${run.map((i) => `${X(ts[i]).toFixed(1)},${Y(fit[si].m[i]! + fit[si].b[i]).toFixed(1)}`).join(' L')} L${[...run]
                  .reverse()
                  .map((i) => `${X(ts[i]).toFixed(1)},${Y(fit[si].m[i]! - fit[si].b[i]).toFixed(1)}`)
                  .join(' L')}Z`}
                fill={s.color}
                opacity={0.17}
              />
            ) : null,
          ),
        )}
        {polls
          ? polls.map((p, pi) =>
              series.map((s) => {
                const v = p.v[s.key];
                const t = new Date(p.date + 'T00:00:00Z').getTime();
                return v === undefined || t < x0 || t > x1 ? null : <circle key={s.key + 'p' + pi} cx={X(t)} cy={Y(v)} r={Math.max(2.2, Math.min(5.5, Math.sqrt(p.sample) / 9))} fill={s.color} opacity={0.42} />;
              }),
            )
          : series.map((s) => s.values.map((v, i) => (v === null || v === undefined ? null : <circle key={s.key + i} cx={X(ts[i])} cy={Y(v)} r={3.2} fill={s.color} opacity={0.42} />)))}
        {series.map((s, si) =>
          runs(si).map((run) => (
            <path key={s.key + run[0]} d={run.map((i, k) => `${k ? 'L' : 'M'}${X(ts[i]).toFixed(1)},${Y(fit[si].m[i]!).toFixed(1)}`).join(' ')} fill="none" stroke={s.color} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
          )),
        )}
        {ends.map((e) => (
          <g key={e.key + 'e'}>
            <circle cx={X(ts[e.i])} cy={Y(e.v)} r={3.5} fill={e.color} />
            {e.current ? (
              <text x={W - PAD.r + 8} y={e.y + 4} className="pc-end" fill={e.color}>
                {endText?.[e.key] ?? `${e.name} ${e.v.toFixed(1)}`}
              </text>
            ) : (
              <text x={X(ts[e.i]) + 5} y={Y(e.v) - 6} className="pc-end" fill={e.color} opacity={0.75}>
                {e.name}
              </text>
            )}
          </g>
        ))}
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={X(ts[hover])} x2={X(ts[hover])} y1={PAD.t} y2={H - PAD.b} className="pc-hover" />
            {series.map((s, si) => (fit[si].m[hover] === null ? null : <circle key={s.key + 'h'} cx={X(ts[hover])} cy={Y(fit[si].m[hover]!)} r={4.5} fill="#fff" stroke={s.color} strokeWidth={2.5} />))}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className="pchart-tip" style={X(ts[hover]) / W > 0.6 ? { right: `${100 - (X(ts[hover]) / W) * 100}%`, transform: 'translateX(-10px)' } : { left: `${(X(ts[hover]) / W) * 100}%` }}>
          <b>{fmtDate(dates[hover], { day: 'numeric', month: 'short', year: 'numeric' })}</b>
          {series
            .map((s, si) => ({ s, si, v: s.values[hover] }))
            .filter((x): x is { s: (typeof series)[number]; si: number; v: number } => x.v !== null && x.v !== undefined)
            .sort((a, b) => b.v - a.v)
            .map(({ s, si, v }) => (
              <span key={s.key}>
                <i style={{ background: s.color }} />
                {s.name} <b>{v.toFixed(0)}{unit}</b> <small>avg {fit[si].m[hover]!.toFixed(1)} ±{fit[si].b[hover].toFixed(1)}</small>
              </span>
            ))}
        </div>
      )}
      <div className="pchart-foot tiny muted">{foot ?? <>Each dot is a week's reading. Lines are a weighted rolling average with a 95% band; a line starts and stops with the person's time in the job.{marker !== undefined ? ` The dashed line marks ${marker}${unit}.` : ''}</>}</div>
    </div>
  );
}
