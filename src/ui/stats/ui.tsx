import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Driver, StatSnapshot } from '../../engine/stats';
import type { GameState } from '../../engine/types';
import { fmt, fmtChange, goodness, meta, type Unit } from './meta';

// ---------------------------------------------------------------- context
export interface StatsCtx {
  g: GameState;
  hist: StatSnapshot[];
  year: number;
  compare: number;
  snap: StatSnapshot;
  then?: StatSnapshot;
  get: (key: string, year?: number) => number | undefined;
  series: (key: string) => { x: number; y: number; pre: boolean }[];
  drivers: (key: string) => Driver[] | undefined;
  go: (page: string, sub?: string) => void;
  openLaw: (id: string) => void;
  draft: (area: string) => void;
  startYear: number;
}
export const Ctx = createContext<StatsCtx>(null!);
export const useStats = () => useContext(Ctx);

export const COLORS = ['#1f5a46', '#c8962a', '#3b6fb6', '#9b2335', '#6d5bb0', '#2e9b8f', '#d4683a', '#6b7a73'];
const GOOD = '#1b7f4b';
const BAD = '#b3261e';
const NEUTRAL = '#7b8a83';

// ---------------------------------------------------------------- small pieces
export function InfoTip({ text, label }: { text: string; label?: string }) {
  if (!text) return null;
  return (
    <span className="st-info" tabIndex={0} role="button" aria-label={`About ${label ?? 'this statistic'}: ${text}`}>
      i<span className="st-info-pop" role="tooltip">{text}</span>
    </span>
  );
}

export function Change({ k, unit, now, then, plain }: { k: string; unit?: Unit; now?: number; then?: number; plain?: boolean }) {
  const u = unit ?? meta(k).unit;
  const c = fmtChange(now, then, u);
  if (!c.text) return null;
  const gd = goodness(k, c.dir);
  const cls = plain ? '' : gd > 0 ? 'good' : gd < 0 ? 'bad' : 'flat';
  return (
    <span className={`st-chg ${cls}`}>
      {c.dir > 0 ? '▲' : c.dir < 0 ? '▼' : '•'} {c.text}
    </span>
  );
}

export function Spark({ values, color = '#1f5a46', w = 96, h = 28, preCount = 0 }: { values: number[]; color?: string; w?: number; h?: number; preCount?: number }) {
  if (values.length < 2) return <svg width={w} height={h} aria-hidden="true" />;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const x = (i: number) => (i / (values.length - 1)) * (w - 4) + 2;
  const y = (v: number) => h - 3 - ((v - lo) / (hi - lo || 1)) * (h - 6);
  const pts = values.map((v, i) => `${x(i)},${y(v)}`);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="st-spark">
      {preCount > 0 && <polyline points={pts.slice(0, preCount + 1).join(' ')} fill="none" stroke={color} strokeWidth={1.5} opacity={0.35} />}
      <polyline points={pts.slice(Math.max(0, preCount)).join(' ')} fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={2.4} fill={color} />
    </svg>
  );
}

export const signed1 = (x: number) => (Math.abs(x) < 0.05 ? '0.0' : `${x > 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`);

export function StatCard({ k, label, onClick, active, contrib, unit, value, compact }: { k: string; label?: string; onClick?: () => void; active?: boolean; contrib?: number; unit?: Unit; value?: number; compact?: boolean }) {
  const { get, compare, series, year } = useStats();
  const m = meta(k);
  const u = unit ?? m.unit;
  const now = value ?? get(k);
  const then = get(k, compare);
  const ser = series(k).filter((p) => p.x <= year);
  const pre = ser.filter((p) => p.pre).length;
  const gd = goodness(k, Math.sign((now ?? 0) - (then ?? 0)));
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`st-card ${onClick ? 'click' : ''} ${active ? 'on' : ''} ${compact ? 'compact' : ''}`} onClick={onClick} aria-pressed={onClick ? !!active : undefined}>
      <div className="st-card-top">
        <span className="st-card-label">{label ?? m.label}</span>
        <InfoTip text={m.info} label={label ?? m.label} />
      </div>
      <div className="st-card-val">{fmt(now, u)}</div>
      <div className="st-card-foot">
        <span>
          <Change k={k} unit={u} now={now} then={then} />
          <span className="st-since">since {compare}</span>
        </span>
        <Spark values={ser.map((p) => p.y)} preCount={Math.max(0, pre - 1)} color={gd < 0 ? BAD : gd > 0 ? GOOD : '#1f5a46'} />
      </div>
      {contrib !== undefined && (
        <div className={`st-contrib ${contrib > 0.05 ? 'good' : contrib < -0.05 ? 'bad' : ''}`} title="Contribution to government approval">
          {signed1(contrib)} approval
        </div>
      )}
    </Tag>
  );
}

// ---------------------------------------------------------------- charts
function niceTicks(lo: number, hi: number, n = 4) {
  const span = hi - lo || Math.abs(hi) || 1;
  const raw = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const out: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

export interface Series {
  name: string;
  color?: string;
  pts: { x: number; y: number; pre?: boolean }[];
  dashed?: boolean;
}

export function TrendChart({ series, unit, band, height = 220, zero, label }: { series: Series[]; unit: Unit; band?: [number, number]; height?: number; zero?: boolean; label?: string }) {
  const { year, compare, startYear } = useStats();
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const xs = useMemo(() => [...new Set(series.flatMap((s) => s.pts.map((p) => p.x)))].sort((a, b) => a - b), [series]);
  const ys = series.flatMap((s) => s.pts.map((p) => p.y)).filter(Number.isFinite);
  if (band) ys.push(band[0], band[1]);
  if (zero) ys.push(0);
  if (!xs.length || !ys.length) return <p className="small muted">No data yet.</p>;
  let lo = Math.min(...ys);
  let hi = Math.max(...ys);
  const padY = (hi - lo || Math.abs(hi) || 1) * 0.08;
  lo -= padY;
  hi += padY;
  const ticks = niceTicks(lo, hi);
  lo = ticks[0];
  hi = ticks[ticks.length - 1];
  const W = 640;
  const H = height;
  const pad = { l: 58, r: 14, t: 12, b: 26 };
  const x = (v: number) => pad.l + (xs.length === 1 ? 0.5 : (xs.indexOf(v) / (xs.length - 1))) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * (H - pad.t - pad.b);
  const lastPre = xs.filter((v) => v < startYear).pop();
  const every = Math.ceil(xs.length / 9);
  const hx = hover !== null ? xs[hover] : null;
  const onMove = (ev: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const px = ((ev.clientX - r.left) / r.width) * W;
    let best = 0;
    xs.forEach((v, i) => Math.abs(x(v) - px) < Math.abs(x(xs[best]) - px) && (best = i));
    setHover(best);
  };
  const short = (v: number) => fmt(v, unit, { short: true });
  return (
    <div className="st-chart" ref={ref} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={label ?? series.map((s) => s.name).join(', ')}>
        {lastPre !== undefined && (
          <>
            <rect x={pad.l} y={pad.t} width={x(lastPre) - pad.l + (xs.length > 1 ? (x(xs[1]) - x(xs[0])) / 2 : 0)} height={H - pad.t - pad.b} fill="#eef2f0" />
            <text x={pad.l + 6} y={pad.t + 12} fontSize="10" fill="#6b7a73">
              Before the game
            </text>
          </>
        )}
        {band && <rect x={pad.l} width={W - pad.l - pad.r} y={y(band[1])} height={Math.max(0, y(band[0]) - y(band[1]))} fill="#e2b23a" opacity={0.18} />}
        {band && (
          <text x={W - pad.r - 4} y={y(band[1]) - 3} fontSize="10" fill="#8a6a10" textAnchor="end">
            Target band
          </text>
        )}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#9aa4a0' : '#e6ece9'} />
            <text x={pad.l - 6} y={y(t) + 4} fontSize="10.5" textAnchor="end" fill="#6b7a73">
              {short(t)}
            </text>
          </g>
        ))}
        {xs.map((v, i) =>
          i % every === 0 || i === xs.length - 1 ? (
            <text key={v} x={x(v)} y={H - 8} fontSize="10.5" textAnchor="middle" fill={v === year ? '#17201c' : '#6b7a73'} fontWeight={v === year ? 700 : 400}>
              {v}
            </text>
          ) : null,
        )}
        {xs.includes(compare) && compare !== year && <line x1={x(compare)} x2={x(compare)} y1={pad.t} y2={H - pad.b} stroke="#c8962a" strokeDasharray="3 3" />}
        {xs.includes(year) && <line x1={x(year)} x2={x(year)} y1={pad.t} y2={H - pad.b} stroke="#17201c" strokeDasharray="2 3" opacity={0.5} />}
        {series.map((s, si) => {
          const c = s.color ?? COLORS[si % COLORS.length];
          const pts = s.pts.filter((p) => Number.isFinite(p.y));
          return (
            <g key={s.name}>
              <polyline fill="none" stroke={c} strokeWidth={2.2} strokeLinejoin="round" strokeDasharray={s.dashed ? '5 4' : undefined} points={pts.map((p) => `${x(p.x)},${y(p.y)}`).join(' ')} />
              {pts.map((p) => (
                <circle key={p.x} cx={x(p.x)} cy={y(p.y)} r={p.x === year || p.x === hx ? 4 : 2.4} fill={p.pre ? '#fff' : c} stroke={c} strokeWidth={1.5} />
              ))}
            </g>
          );
        })}
        {hx !== null && <line x1={x(hx)} x2={x(hx)} y1={pad.t} y2={H - pad.b} stroke="#17201c" opacity={0.25} />}
      </svg>
      {hx !== null && (
        <div className="st-tip" style={{ left: `${(x(hx) / W) * 100}%` }}>
          <b>{hx}{hx < startYear ? ' (before the game)' : ''}</b>
          {series.map((s, si) => {
            const p = s.pts.find((q) => q.x === hx);
            return p ? (
              <div key={s.name} className="row between">
                <span>
                  <i style={{ background: s.color ?? COLORS[si % COLORS.length] }} />
                  {s.name}
                </span>
                <b>{fmt(p.y, unit)}</b>
              </div>
            ) : null;
          })}
        </div>
      )}
      {series.length > 1 && (
        <div className="st-legend">
          {series.map((s, si) => (
            <span key={s.name}>
              <i style={{ background: s.color ?? COLORS[si % COLORS.length] }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** A trend chart of one or more metrics, by key. */
export function KeyChart({ keys, names, band, unit, height, zero, colors }: { keys: string[]; names?: string[]; band?: [number, number]; unit?: Unit; height?: number; zero?: boolean; colors?: string[] }) {
  const { series } = useStats();
  return (
    <TrendChart
      unit={unit ?? meta(keys[0]).unit}
      band={band}
      height={height}
      zero={zero}
      series={keys.map((k, i) => ({ name: names?.[i] ?? meta(k).label, pts: series(k), color: colors?.[i] }))}
    />
  );
}

// ---------------------------------------------------------------- bars
export interface BarRow {
  label: string;
  value: number;
  sub?: string;
  color?: string;
  onClick?: () => void;
  text?: string;
  tag?: ReactNode;
}
export function Bars({ rows, unit, sort = true, max, signed }: { rows: BarRow[]; unit: Unit; sort?: boolean; max?: number; signed?: boolean }) {
  const list = sort ? [...rows].sort((a, b) => b.value - a.value) : rows;
  const hasNeg = signed || list.some((r) => r.value < 0);
  const m = max ?? Math.max(...list.map((r) => Math.abs(r.value)), 1e-9);
  return (
    <div className="st-bars">
      {list.map((r) => {
        const w = (Math.abs(r.value) / m) * (hasNeg ? 50 : 100);
        const Tag = r.onClick ? 'button' : 'div';
        return (
          <Tag key={r.label} className={`st-bar ${r.onClick ? 'click' : ''}`} onClick={r.onClick}>
            <span className="st-bar-label">
              {r.label}
              {r.sub && <small>{r.sub}</small>}
            </span>
            <span className={`st-bar-track ${hasNeg ? 'div' : ''}`}>
              <span
                style={{
                  width: `${w}%`,
                  left: hasNeg ? (r.value >= 0 ? '50%' : `${50 - w}%`) : 0,
                  background: r.color ?? (r.value < 0 && hasNeg ? BAD : '#1f5a46'),
                }}
              />
              {hasNeg && <i />}
            </span>
            <span className="st-bar-val">
              {r.text ?? fmt(r.value, unit)}
              {r.tag}
            </span>
          </Tag>
        );
      })}
    </div>
  );
}

export function Donut({ slices, unit, size = 150, center }: { slices: { label: string; value: number; color?: string }[]; unit: Unit; size?: number; center?: ReactNode }) {
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  const R = 60;
  const r = 38;
  let acc = 0;
  const arc = (a0: number, a1: number) => {
    const p = (a: number, rad: number) => [70 + rad * Math.sin(a), 70 - rad * Math.cos(a)];
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const [x0, y0] = p(a0, R);
    const [x1, y1] = p(a1, R);
    const [x2, y2] = p(a1, r);
    const [x3, y3] = p(a0, r);
    return `M${x0},${y0} A${R},${R} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${r},${r} 0 ${large} 0 ${x3},${y3} Z`;
  };
  return (
    <div className="st-donut">
      <div style={{ position: 'relative', width: size, height: size }}>
        <svg viewBox="0 0 140 140" width={size} height={size} role="img" aria-label={slices.map((s) => `${s.label} ${fmt(s.value, unit)}`).join(', ')}>
          {slices.map((s, i) => {
            const a0 = (acc / total) * Math.PI * 2;
            acc += s.value;
            const a1 = Math.min((acc / total) * Math.PI * 2, Math.PI * 2 - 1e-4);
            return <path key={s.label} d={arc(a0, a1)} fill={s.color ?? COLORS[i % COLORS.length]} stroke="#fff" strokeWidth={1.5} />;
          })}
        </svg>
        {center && <div className="st-donut-c">{center}</div>}
      </div>
      <div className="st-donut-legend">
        {slices.map((s, i) => (
          <div key={s.label}>
            <i style={{ background: s.color ?? COLORS[i % COLORS.length] }} />
            <span>{s.label}</span>
            <b>{fmt(s.value, unit)}</b>
            <small>{((s.value / total) * 100).toFixed(0)}%</small>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- drivers
/** Headings use Title Case: every word capitalised. */
export function titleCase(t: string) {
  return t
    .split(' ')
    .map((w) => w.split('-').map((p) => (p && /[a-z]/.test(p[0]) ? p[0].toUpperCase() + p.slice(1) : p)).join('-'))
    .join(' ');
}
export const lowerFirst = (t: string) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
export function Drivers({ k, title, unit, items: given, empty }: { k: string; title?: string; unit?: Unit; items?: Driver[]; empty?: string }) {
  const { drivers, openLaw, snap } = useStats();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const m = meta(k);
  const u = unit ?? m.unit;
  const items = (given ?? drivers(k) ?? []).filter((d) => Math.abs(d.value) > 1e-3).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const mx = Math.max(...items.map((d) => Math.abs(d.value)), 1e-9);
  const lowerBetter = m.better === 'down';
  const dfmt = (v: number) => {
    const a = Math.abs(v);
    const s = u === 'pct' ? `${a < 0.05 ? a.toFixed(2) : a.toFixed(1)} pts` : fmt(a, u, { short: true });
    return `${v >= 0 ? '+' : '−'}${s}`;
  };
  return (
    <div className="st-drivers">
      <div className="st-drivers-head">
        <b>{titleCase(title ?? `What is moving ${lowerFirst(m.label)}`)}</b>
        <span className="small muted">
          {m.better ? (lowerBetter ? 'Lower is better: red pushes it up, green pulls it down' : 'Green pushes it up, red pushes it down') : 'Bars show which way each factor pushes'}
        </span>
      </div>
      {snap.pre ? (
        <p className="small muted">Drivers are recorded for reports compiled during the game.</p>
      ) : !items.length ? (
        <p className="small muted">{empty ?? 'Nothing is moving this yet: it is at its starting level. Laws and the economy will show up here.'}</p>
      ) : (
        items.slice(0, 12).map((d, i) => {
          const gd = m.better ? (m.better === 'up' ? 1 : -1) * Math.sign(d.value) : 0;
          const color = gd > 0 ? GOOD : gd < 0 ? BAD : NEUTRAL;
          const w = (Math.abs(d.value) / mx) * 50;
          const id = d.label + i;
          return (
            <div key={id} className="st-drv">
              <div className="st-drv-main">
                <div className="st-drv-text">
                  {d.detail ? (
                    <button className="st-drv-expand" onClick={() => setOpen((o) => ({ ...o, [id]: !o[id] }))} aria-expanded={!!open[id]}>
                      {open[id] ? '▾' : '▸'} {d.label}
                    </button>
                  ) : (
                    <span>{d.label}</span>
                  )}
                  {d.sub && <small>{d.sub}</small>}
                  {d.law && (
                    <button className="st-link" onClick={() => openLaw(d.law!)}>
                      View Law →
                    </button>
                  )}
                </div>
                <div className="st-drv-bar">
                  <span style={{ width: `${w}%`, left: d.value >= 0 ? '50%' : `${50 - w}%`, background: color }} />
                  <i />
                </div>
                <b className="st-drv-val" style={{ color }}>
                  {dfmt(d.value)}
                </b>
              </div>
              {d.detail && open[id] && (
                <div className="st-drv-detail">
                  {d.detail.map((x) => (
                    <div key={x.label}>
                      <span>{x.label}</span>
                      <b>{x.value >= 0 ? '+' : '−'}${Math.abs(x.value).toLocaleString('en-AU')}</b>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

export function Panel({ title, info, children, right, className }: { title?: ReactNode; info?: string; children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <section className={`st-panel ${className ?? ''}`}>
      {(title || right) && (
        <div className="st-panel-head">
          <h3>
            {typeof title === 'string' ? titleCase(title) : title}
            {info && <InfoTip text={info} label={typeof title === 'string' ? title : undefined} />}
          </h3>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function SubTabs({ tabs, value, onChange }: { tabs: { id: string; name: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="st-subtabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={t.id === value} className={t.id === value ? 'on' : ''} onClick={() => onChange(t.id)}>
          {titleCase(t.name)}
        </button>
      ))}
    </div>
  );
}

/** Headline cards that pick which metric the chart and drivers below show. */
export function MetricExplorer({ keys, band, extraChart, cols }: { keys: string[]; band?: Record<string, [number, number]>; extraChart?: Record<string, string[]>; cols?: number }) {
  const [sel, setSel] = useState(keys[0]);
  const k = keys.includes(sel) ? sel : keys[0];
  return (
    <>
      <div className="st-cards" style={cols ? { gridTemplateColumns: `repeat(auto-fill, minmax(${cols}px, 1fr))` } : undefined}>
        {keys.map((key) => (
          <StatCard key={key} k={key} active={key === k} onClick={() => setSel(key)} />
        ))}
      </div>
      <div className="st-split">
        <Panel title={`${meta(k).label} since 2016`} info={meta(k).info}>
          <KeyChart keys={extraChart?.[k] ?? [k]} band={band?.[k]} zero={meta(k).unit === 'pct' && k !== 'approval'} />
        </Panel>
        <Panel>
          <Drivers k={k} />
        </Panel>
      </div>
    </>
  );
}
