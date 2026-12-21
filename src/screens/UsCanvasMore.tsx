// Below the map on the American election night (screens/UsCanvas.tsx): the two sides set side by side,
// the races to watch, the night as it unfolded (the tally by the hour and the vote), the road to the
// winning post with the seat that decides it, and how different kinds of places moved.
import { type ReactNode } from 'react';
import { Gauge, clock12, stateBox } from '../ui/UsBase';
import { geoFor } from '../data/geo';

/** One race or seat tonight, in the terms every panel needs. Margins are in points, + for the left side. */
export interface MoreItem {
  id: string;
  name: string;
  /** GA, OH-01, HD 85 */
  code: string;
  /** electoral votes, or 1 for a seat */
  w: number;
  /** the margin as counted (undefined until votes are in) and last time */
  m?: number;
  was: number;
  counted: number;
  called: boolean;
  /** 'L' the left side, 'R' the right, 'O' someone else */
  lead?: 'L' | 'R' | 'O';
  flip: boolean;
  lPct?: number;
  rPct?: number;
  lName: string;
  rName: string;
  /** a state's code, for its outline on the card */
  st?: string;
  demo?: { degree: number; bornOverseas: number };
  pick?: () => void;
}
export interface SideCol {
  kick: ReactNode;
  name: ReactNode;
  big: ReactNode;
  n2?: ReactNode;
  sub: string;
  col: string;
  avatar?: ReactNode;
  won?: boolean;
  /** how far up the wall the bar goes, 0 to 1 */
  fill: number;
}
const fmtM = (m: number, l = 'D', r = 'R') => `${m >= 0 ? l : r}+${Math.abs(m).toFixed(1)}`;

/** The two sides as two pillars, the needle between them. */
export function SideBySide({ left, right, p, lCol, rCol, dark, headline, sub, post, share }: { left: SideCol; right: SideCol; p: number; lCol: string; rCol: string; dark: boolean; headline: ReactNode; sub: string; post: string; share: [number, number] }) {
  const col = (s: SideCol, k: string) => (
    <div className={`usm-pillar ${k}`} style={{ ['--c' as string]: s.col }}>
      <div className="usm-ptxt">
        <small className="usc-kick">{s.kick}</small>
        <h3>{s.name}{s.won && <span className="usc-tick">✓</span>}</h3>
        <div className="usc-nums">{s.big}{s.n2}</div>
        <small className="usc-votes num">{s.sub}</small>
      </div>
      <div className="usm-wall" style={{ height: `${Math.round(120 + s.fill * 330)}px` }}>{s.avatar}</div>
    </div>
  );
  return (
    <section className="usm-sbs" id="usm-sbs">
      <div className="usm-sbs-row">
        {col(left, 'l')}
        <div className="usm-mid">
          <Gauge p={p} left={lCol} right={rCol} dark={dark} size={210} />
          <h2>{headline}</h2>
          <i className="usc-inbar" />
          <small className="num">{sub}</small>
        </div>
        {col(right, 'r')}
      </div>
      <div className="usm-line">
        <span>{post}</span>
        <i style={{ width: `${share[0]}%`, background: lCol }} />
        <i style={{ flex: 1 }} />
        <i style={{ width: `${share[1]}%`, background: rCol }} />
        <em />
      </div>
    </section>
  );
}

function Shape({ st, fill }: { st: string; fill: string }) {
  const d = geoFor('us').states?.[st]?.d;
  if (!d) return null;
  const b = stateBox(st, 0.04);
  return <svg viewBox={b.map((x) => x.toFixed(1)).join(' ')} className="usm-shape" aria-hidden="true"><path d={d} fill={fill} /></svg>;
}

/** The flips first, then the closest. */
export function Watch({ items, title, lede, lCol, rCol, oCol, max = 8, ordered, flipWord = 'Flipped', heldWord = 'Held' }: { items: MoreItem[]; title: ReactNode; lede: string; lCol: string; rCol: string; oCol: string; max?: number; ordered?: boolean; flipWord?: string; heldWord?: string }) {
  const live = items.filter((x) => x.m !== undefined || x.called);
  const flips = live.filter((x) => x.flip).sort((a, b) => Math.abs(a.m ?? 99) - Math.abs(b.m ?? 99));
  const close = live.filter((x) => !x.flip).sort((a, b) => Math.abs(a.m ?? a.was) - Math.abs(b.m ?? b.was));
  const early = items.filter((x) => x.m === undefined && !x.called).sort((a, b) => Math.abs(a.was) - Math.abs(b.was));
  const list = (ordered ? items : [...flips, ...close, ...early]).slice(0, max);
  const col = (k?: 'L' | 'R' | 'O') => (k === 'R' ? rCol : k === 'O' ? oCol : lCol);
  return (
    <section className="usm-sec">
      <h2 className="usm-h">{title}</h2>
      <p className="usm-lede">{lede}</p>
      <div className="usm-cards">
        {list.map((x) => {
          const on = x.m !== undefined;
          const who = x.lead === 'R' ? x.rName : x.lName;
          const c = col(x.lead);
          return (
            <button key={x.id} className="usm-card" onClick={x.pick} disabled={!x.pick}>
              <div className="usm-card-h">
                <div><b>{x.name}</b><small style={{ color: x.flip ? c : undefined }}>{x.flip ? flipWord : x.called ? heldWord : on ? `${Math.round(x.counted * 100)}% In` : 'Polls Open'}</small></div>
                {x.st && <Shape st={x.st} fill={on || x.called ? c : 'currentColor'} />}
              </div>
              <b className="usm-card-m num" style={{ color: on ? c : undefined }}>{on ? `+${Math.abs(x.m!).toFixed(1)}` : fmtM(x.was)}</b>
              <span className="usm-card-w">{on ? <><b>{who}</b> {x.called ? 'wins' : 'ahead'}</> : 'last time'}</span>
              <i className="usm-card-bar"><i style={{ width: `${on ? x.lPct ?? 50 : 0}%`, background: lCol }} /><i style={{ width: `${on ? x.rPct ?? 50 : 0}%`, background: rCol }} /></i>
              <span className="usm-card-f num"><span><b>{x.lName}</b> {on && x.lPct !== undefined ? `${x.lPct.toFixed(1)}%` : '–'}</span><span>{on && x.rPct !== undefined ? `${x.rPct.toFixed(1)}%` : '–'} {x.rName}</span></span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** A small chart of two lines through the night. Steps for a tally, a plain line for a share. */
function NightChart({ rows, lCol, rCol, yMin, yMax, yTicks, ref0, refLabel, step, t0, t1, fmt, lName, rName }: {
  rows: { t: number; l: number; r: number }[];
  lCol: string;
  rCol: string;
  yMin: number;
  yMax: number;
  yTicks: number[];
  ref0?: number;
  refLabel?: string;
  step?: boolean;
  t0: number;
  t1: number;
  fmt: (v: number) => string;
  lName: string;
  rName: string;
}) {
  const W = 580, H = 250, L = 44, Rr = 128, T = 14, B = 26;
  const x = (t: number) => L + ((Math.max(t0, Math.min(t1, t)) - t0) / Math.max(1, t1 - t0)) * (W - L - Rr);
  const y = (v: number) => T + (1 - (Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * (H - T - B);
  const path = (k: 'l' | 'r') => rows.map((p, i) => (i === 0 ? `M${x(p.t).toFixed(1)},${y(p[k]).toFixed(1)}` : step ? `H${x(p.t).toFixed(1)}V${y(p[k]).toFixed(1)}` : `L${x(p.t).toFixed(1)},${y(p[k]).toFixed(1)}`)).join('');
  const last = rows[rows.length - 1];
  const hours: number[] = [];
  for (let t = Math.ceil(t0 / 180) * 180; t <= t1; t += 180) hours.push(t);
  // the two labels at the right, kept apart
  let ly = last ? y(last.l) : 0;
  let ry = last ? y(last.r) : 0;
  if (last && Math.abs(ly - ry) < 15) { const mid = (ly + ry) / 2; const up = last.l >= last.r; ly = mid + (up ? -8 : 8); ry = mid + (up ? 8 : -8); }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="usm-chart" role="img">
      {yTicks.map((v) => (
        <g key={v}><line x1={L} x2={W - Rr} y1={y(v)} y2={y(v)} className="usm-grid" /><text x={L - 8} y={y(v)} textAnchor="end" dominantBaseline="middle" className="usm-ax">{fmt(v)}</text></g>
      ))}
      {ref0 !== undefined && <><line x1={L} x2={W - Rr} y1={y(ref0)} y2={y(ref0)} className="usm-ref" />{refLabel && <text x={L + 6} y={y(ref0) - 6} className="usm-reflab">{refLabel}</text>}</>}
      {hours.map((t) => <text key={t} x={x(t)} y={H - 6} textAnchor="middle" className="usm-ax">{clock12(t).replace(':00', '')}</text>)}
      {rows.length > 1 && (
        <>
          <path d={path('r')} fill="none" stroke={rCol} strokeWidth={2.4} strokeLinejoin="round" />
          <path d={path('l')} fill="none" stroke={lCol} strokeWidth={2.4} strokeLinejoin="round" />
          <circle cx={x(last.t)} cy={y(last.l)} r={3.4} fill={lCol} />
          <circle cx={x(last.t)} cy={y(last.r)} r={3.4} fill={rCol} />
          <text x={W - Rr + 10} y={ly} dominantBaseline="middle" className="usm-end" fill={lCol}>{lName} {fmt(last.l)}</text>
          <text x={W - Rr + 10} y={ry} dominantBaseline="middle" className="usm-end" fill={rCol}>{rName} {fmt(last.r)}</text>
        </>
      )}
      {rows.length <= 1 && <text x={(L + W - Rr) / 2} y={H / 2} textAnchor="middle" className="usm-ax">Nothing to chart yet: run the count.</text>}
    </svg>
  );
}

export interface NightSeries { t: number; l: number; r: number }
export function ThroughNight({ tally, vote, post, postWord = 'to win', unit, clock, lCol, rCol, lName, rName, tallyTitle, voteTitle }: { tally?: NightSeries[]; vote: NightSeries[]; post?: number; postWord?: string; unit: string; clock: number; lCol: string; rCol: string; lName: string; rName: string; tallyTitle?: ReactNode; voteTitle: ReactNode }) {
  const t0 = 1080;
  const t1 = Math.max(t0 + 180, Math.ceil(clock / 60) * 60);
  const tl = tally && tally.length ? [...tally, { ...tally[tally.length - 1], t: clock }] : tally;
  const maxT = tl ? Math.max(post ? post * 1.25 : 0, ...tl.map((p) => Math.max(p.l, p.r))) : 0;
  const stepT = maxT > 300 ? 100 : maxT > 120 ? 50 : maxT > 40 ? 20 : maxT > 16 ? 10 : 5;
  const ticksT: number[] = [];
  for (let v = 0; v <= maxT + 0.01; v += stepT) ticksT.push(v);
  const vals = vote.flatMap((p) => [p.l, p.r]);
  const lo = Math.max(0, Math.floor((Math.min(45, ...vals) - 2) / 5) * 5);
  const hi = Math.min(100, Math.ceil((Math.max(55, ...vals) + 2) / 5) * 5);
  const ticksV: number[] = [];
  for (let v = lo; v <= hi; v += 5) ticksV.push(v);
  return (
    <section className="usm-sec usm-two">
      {tl && (
        <div className="usm-box">
          <small>{unit} through the night</small>
          <h3>{tallyTitle}</h3>
          <NightChart rows={tl} lCol={lCol} rCol={rCol} yMin={0} yMax={ticksT[ticksT.length - 1] || 1} yTicks={ticksT} ref0={post} refLabel={post ? `${post} ${postWord}` : undefined} step t0={t0} t1={t1} fmt={(v) => `${Math.round(v)}`} lName={lName} rName={rName} />
        </div>
      )}
      <div className="usm-box">
        <small>The vote through the night</small>
        <h3>{voteTitle}</h3>
        <NightChart rows={vote} lCol={lCol} rCol={rCol} yMin={lo} yMax={hi} yTicks={ticksV} ref0={50} t0={t0} t1={t1} fmt={(v) => `${v.toFixed(v % 1 ? 1 : 0)}%`} lName={lName} rName={rName} />
      </div>
    </section>
  );
}

/** Every race in order of margin, the left's safest at the left: the one that carries a side past the post is marked. */
export function RoadTo({ items, post, have, lCol, rCol, oCol, blank, lSide, unit, lastLabel }: { items: MoreItem[]; post: number; have: [number, number]; lCol: string; rCol: string; oCol: string; blank: string; lSide: string; unit: string; lastLabel: string }) {
  const val = (x: MoreItem) => (x.m !== undefined ? x.m : x.called ? (x.lead === 'R' ? -30 : 30) : x.was);
  const sorted = [...items].sort((a, b) => val(b) - val(a));
  const total = sorted.reduce((a, x) => a + x.w, 0) + have[0] + have[1];
  let cum = have[0];
  const rows = sorted.map((x) => {
    cum += x.w;
    return { x, cum };
  });
  const tipI = rows.findIndex((r) => r.cum >= post);
  const tip = tipI >= 0 ? rows[tipI] : undefined;
  const k = 100 / Math.max(1, total);
  const near = tipI >= 0 ? rows.slice(Math.max(0, tipI - 3), tipI + 4) : rows.slice(0, 7);
  const called = items.filter((x) => x.called).length;
  const maxH = 72;
  const bar = (x: MoreItem) => {
    const v = val(x);
    const c = x.lead === 'O' ? oCol : v >= 0 ? lCol : rCol;
    const on = x.m !== undefined || x.called;
    return { h: 3 + (Math.min(40, Math.abs(v)) / 40) * (maxH - 3), c: on ? c : blank, o: x.called ? 1 : on ? 0.55 : 1 };
  };
  return (
    <section className="usm-sec">
      <div className="usm-box wide">
        <div className="usm-box-h"><h3>The road to {post}</h3><small>{called} of {items.length} called · in order of margin</small></div>
        <div className="usm-road" style={{ height: maxH }}>
          {have[0] > 0 && <i className="usm-held" style={{ width: `${have[0] * k}%`, background: lCol, height: maxH }} title="Not up tonight" />}
          {rows.map(({ x }) => {
            const b = bar(x);
            return <i key={x.id} style={{ width: `${x.w * k}%`, height: b.h, background: x.flip ? `repeating-linear-gradient(-45deg, ${b.c} 0 3px, color-mix(in srgb, ${b.c} 40%, #fff) 3px 5px)` : b.c, opacity: b.o }} title={`${x.name}: ${x.m !== undefined ? fmtM(x.m) : `${lastLabel} ${fmtM(x.was)}`}`} />;
          })}
          {have[1] > 0 && <i className="usm-held" style={{ width: `${have[1] * k}%`, background: rCol, height: maxH }} title="Not up tonight" />}
          <em style={{ left: `${post * k}%` }}><b>{post}</b></em>
        </div>
        <div className="usm-road-f"><span>Biggest {lSide === 'D' ? 'Democratic' : lSide} margins</span><span>Biggest Republican margins</span></div>
        <div className="usm-rows">
          {near.map(({ x, cum: n }) => (
            <button key={x.id} className={x === tip?.x ? 'tip' : ''} onClick={x.pick} disabled={!x.pick}>
              <small className="num">{n}</small>
              <b>{x.code}</b>
              <span>{x.lead === 'R' ? x.rName : x.lead ? x.lName : x.name}{x.lead ? ` (${x.lead === 'R' ? 'R' : x.lead === 'O' ? 'I' : 'D'})` : ''}{x.flip ? ' · flip' : ''}</span>
              <b className="num" style={{ color: x.m === undefined ? undefined : x.m >= 0 ? lCol : rCol }}>{x.m !== undefined ? fmtM(x.m) : x.called ? 'called' : 'no votes yet'}</b>
              <small className="num">{lastLabel} {fmtM(x.was)}</small>
            </button>
          ))}
        </div>
        <p className="usm-note">
          {tip ? <><b>{tip.x.code}</b>{tip.x.m !== undefined ? `, ${fmtM(tip.x.m)},` : ''} is the {post === Math.round(post) ? ordinal(post) : post} {unit} on the left's road: every one won by more is its cushion. </> : null}
          Sorted by the margin as counted, or last time's where no votes are in (grey). Hatched: it changes hands.
        </p>
      </div>
    </section>
  );
}
const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

const median = (a: number[]) => {
  if (!a.length) return undefined;
  const s = [...a].sort((x, y) => x - y);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
/** How places of different kinds voted and moved: banded by the share born abroad and the share with a degree. */
export function DemoShifts({ items, lCol, rCol, noun, lastLabel, note }: { items: MoreItem[]; lCol: string; rCol: string; noun: string; lastLabel: string; note: string }) {
  const withDemo = items.filter((x) => x.demo);
  if (withDemo.length < 8) return null;
  const table = (label: string, key: 'bornOverseas' | 'degree', bands: [string, number, number][]) => {
    const rows = bands.map(([name, lo, hi]) => {
      const list = withDemo.filter((x) => x.demo![key] >= lo && x.demo![key] < hi);
      const l = list.filter((x) => x.lead === 'L' && (x.called || x.m !== undefined)).length;
      const r = list.filter((x) => x.lead === 'R' && (x.called || x.m !== undefined)).length;
      const sw = median(list.filter((x) => x.m !== undefined).map((x) => x.m! - x.was));
      return { name, n: list.length, l, r, sw };
    }).filter((x) => x.n > 0);
    const maxSw = Math.max(6, ...rows.map((x) => Math.abs(x.sw ?? 0)));
    return (
      <div className="usm-demo">
        <div className="usm-demo-h"><span>{label}</span><span>{noun[0].toUpperCase() + noun.slice(1)} won or led</span><span>Swing from {lastLabel}</span></div>
        {rows.map((x) => (
          <div key={x.name} className="usm-demo-r">
            <div><b>{x.name}</b><small>{x.n} {noun}</small></div>
            <div>
              <u><i style={{ width: `${(x.l / Math.max(1, x.n)) * 100}%`, background: lCol }} /><i style={{ width: `${(x.r / Math.max(1, x.n)) * 100}%`, background: rCol }} /></u>
              <span className="num"><b style={{ color: lCol }}>{x.l}</b><b style={{ color: rCol }}>{x.r}</b></span>
            </div>
            <div>
              <u className="sw">{x.sw !== undefined && <i style={{ width: `${(Math.abs(x.sw) / maxSw) * 50}%`, left: x.sw >= 0 ? '50%' : undefined, right: x.sw < 0 ? '50%' : undefined, background: x.sw >= 0 ? lCol : rCol }} />}<em /></u>
              <span className="num"><b style={{ color: x.sw === undefined ? undefined : x.sw >= 0 ? lCol : rCol }}>{x.sw === undefined ? '–' : fmtM(x.sw)}</b></span>
            </div>
          </div>
        ))}
      </div>
    );
  };
  return (
    <section className="usm-sec">
      <div className="usm-box wide">
        <div className="usm-box-h"><h3>Demographic shifts</h3><small>{noun} with votes counted</small></div>
        <div className="usm-demo-two">
          {table('Born abroad', 'bornOverseas', [['Under 5%', 0, 5], ['5–10%', 5, 10], ['10–20%', 10, 20], ['20% and over', 20, 101]])}
          {table('College degree', 'degree', [['Under 25%', 0, 25], ['25–35%', 25, 35], ['35–45%', 35, 45], ['45% and over', 45, 101]])}
        </div>
        <p className="usm-note">{note} Swing: the median change in the margin from {lastLabel}.</p>
      </div>
    </section>
  );
}
