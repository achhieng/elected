// The Elected Times: the pages behind the top bar beyond the front page. The forecast's pendulum and
// projected map, seat-by-seat voter trends, the seats changing hands, and the upper house count
// (the Senate, or a state's Legislative Council) laid out like the lower house.
import { blocOf } from '../data/parties';
import { hexLayout, apLayout, type HexLayout } from './hexCarto';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { JUR } from '../engine/jur';
import { GEO, GeoMap } from './GeoMap';
import { partyColor } from './common';
import { abbr } from './SeatCard';
import { Avatar } from './Avatar';
import { fullName } from '../engine/people';
import { SEAT_BY_ID, SEATS, STATE_NAMES } from '../engine/model';
import { useNightSenate, senateKey, senateColor, senateName, senateStatus } from '../screens/NightSenate';
import { vacancies, isTerritory } from '../engine/senate';
import { MarginBox, mixHex, holdFill, flipCss, Roll, Check, TimesPatterns } from './TimesParts';
import { seatChance, sides, type TSeat, type TimesData } from './timesData';
import type { GameState, SenateStateResult } from '../engine/types';

type Sides = ReturnType<typeof sides>;
const COAL_LABEL: Record<string, string> = {
  federal: 'Coalition',
  nsw: 'Coalition',
  vic: 'Coalition',
  qld: 'LNP',
  wa: 'Liberal–National',
  sa: 'Liberal',
  tas: 'Liberal',
  act: 'Liberal',
  nt: 'CLP',
};

// ---------------------------------------------------------------- the pendulum
/**
 * The Mackerras pendulum: each side's seats from its most marginal to its safest, margins in
 * two-party points above 50. A line marks where tonight's swing reaches; each seat shows how it is
 * going now.
 */
export function Pendulum(props: { g: GameState; d: TimesData; S: Sides; onPick: (id: string) => void }) {
  const { d } = props;
  // before the election (margins going in) or after it (the new margins), once results are in
  const canPost = d.seats.some((s) => s.winner && s.status !== 'awaiting');
  const [basis, setBasis] = useState<'pre' | 'post'>(() => (d.done && canPost ? 'post' : 'pre'));
  const post = basis === 'post' && canPost;
  const d2 = useMemo(
    () =>
      post
        ? {
            ...d,
            seats: d.seats.map((s) =>
              !s.winner || s.status === 'awaiting'
                ? s
                : {
                    ...s,
                    prevWinner: s.winner,
                    prev: s.winner,
                    prevMargin: s.lead,
                    prevTcp: s.tcp,
                    status: 'won' as const,
                    flip: false,
                  },
            ),
          }
        : d,
    [d, post],
  );
  return <PendulumBody {...props} d={d2} basis={post ? 'post' : 'pre'} setBasis={canPost ? setBasis : undefined} />;
}

function PendulumBody({ g, d, S: S0, onPick, basis, setBasis }: { g: GameState; d: TimesData; S: Sides; onPick: (id: string) => void; basis: 'pre' | 'post'; setBasis?: (b: 'pre' | 'post') => void }) {
  // a pendulum is always Labor against the Coalition, by the seats each held going in: whoever leads
  // tonight's count elsewhere, the two-party contest is the one it measures
  const coalParty = Object.keys(g.parties).find((p) => blocOf(p, g.parties) === 'COAL' && (p === 'LIB' || p === 'LNP' || p === 'CLP' || p === 'NAT')) ?? 'LIB';
  const S = {
    ...S0,
    a: {
      ...S0.a,
      name: JUR.mmp ? (g.parties.ALP?.short ?? 'Labour') : 'Labor',
      color: partyColor(g, 'ALP'),
      parties: Object.keys(g.parties).filter((p) => blocOf(p, g.parties) === 'ALP'),
    },
    b: {
      ...S0.b,
      name: JUR.mmp ? (g.parties.LIB?.short ?? 'National') : (COAL_LABEL[JUR.id] ?? 'Coalition'),
      color: partyColor(g, JUR.mmp ? 'LIB' : coalParty === 'NAT' ? 'LIB' : coalParty),
      parties: Object.keys(g.parties).filter((p) => blocOf(p, g.parties) === 'COAL'),
    },
  } as Sides;
  const inA = (p?: string) => !!p && S.a.parties.includes(p);
  const inB = (p?: string) => !!p && S.b.parties.includes(p);
  const m = (s: TSeat) => s.prevMargin ?? 0;
  const left = d.seats.filter((s) => inA(s.prevWinner ?? s.prev)).sort((a, b) => m(a) - m(b));
  const right = d.seats.filter((s) => inB(s.prevWinner ?? s.prev)).sort((a, b) => m(a) - m(b));
  const cross = d.seats.filter((s) => !inA(s.prevWinner ?? s.prev) && !inB(s.prevWinner ?? s.prev)).sort((a, b) => m(a) - m(b));
  // the two-party swing to Labor, from the seats counted so far, weighted by the votes in each
  const sw = (() => {
    let wsum = 0,
      ssum = 0;
    for (const x of d.seats) {
      if (x.status === 'awaiting' || x.tppSwing === undefined || !isFinite(x.tppSwing)) continue;
      const w = Math.max(1, x.votesCounted);
      wsum += w;
      ssum += x.tppSwing * w;
    }
    return wsum && d.counted > 1 ? ssum / wsum : 0;
  })();
  const [n, setN] = useState(20);
  const [view, setView] = useState<'shoe' | 'table' | 'list'>('shoe');
  const col = (list: TSeat[], side: 'a' | 'b') => {
    // the swing against this side: seats under the line fall on a uniform swing
    const against = side === 'a' ? -sw : sw;
    let drawn = false;
    return list.slice(0, n).map((s) => {
      const line = !drawn && against > 0 && m(s) > against;
      if (line) drawn = true;
      return (
        <div key={s.id}>
          {line && (
            <div className="tt-pd-line">
              Uniform swing of {against.toFixed(1)} points against {side === 'a' ? S.a.name : S.b.name}
            </div>
          )}
          <button className={`tt-pd-row ${s.flip ? 'flip' : ''}`} onClick={() => onPick(s.id)}>
            <span className="tt-pd-m">{m(s).toFixed(1)}</span>
            <u>{s.name}</u>
            <small>{s.area}</small>
            <MarginBox g={g} s={s} />
          </button>
        </div>
      );
    });
  };
  return (
    <section className="tt-pendulum">
      <div className="tt-sechead">
        <h3>The pendulum</h3>
        <div className="tt-pd-tools">
          <small className="tt-muted">
            {JUR.mmp ? 'Electorates only: the party vote decides the seats in Parliament. ' : ''}
            Margins {basis === 'post' ? 'after this election' : 'going in'}, in points above 50{JUR.mmp ? ' between the top two' : ''}.{' '}
            {basis === 'pre' && sw && !JUR.mmp ? `${d.done ? 'The swing' : "Tonight's swing so far"}: ${Math.abs(sw).toFixed(1)} points to ${sw > 0 ? S.a.name : S.b.name}.` : ''}
          </small>
          {setBasis && (
            <div className="tt-seg">
              <button className={basis === 'pre' ? 'on' : ''} onClick={() => setBasis('pre')}>
                Before
              </button>
              <button className={basis === 'post' ? 'on' : ''} onClick={() => setBasis('post')}>
                After
              </button>
            </div>
          )}
          <div className="tt-seg">
            <button className={view === 'shoe' ? 'on' : ''} onClick={() => setView('shoe')}>
              Horseshoe
            </button>
            <button className={view === 'table' ? 'on' : ''} onClick={() => setView('table')}>
              Table
            </button>
            <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>
              List
            </button>
          </div>
        </div>
      </div>
      {view === 'shoe' && <PendulumShoe g={g} d={d} S={S} left={left} right={[...right, ...cross].sort((x, y) => m(x) - m(y))} sw={basis === 'pre' ? sw : 0} onPick={onPick} />}
      {view === 'table' && <PendulumTable g={g} d={d} S={S} left={left} right={right} cross={cross} basis={basis} onPick={onPick} />}
      {view === 'list' && (
        <>
          <div className="tt-pd">
            <div>
              <b className="tt-pd-h" style={{ color: S.a.color }}>
                {S.a.name} seats ({left.length})
              </b>
              {col(left, 'a')}
            </div>
            <div>
              <b className="tt-pd-h" style={{ color: S.b.color }}>
                {S.b.name} seats ({right.length})
              </b>
              {col(right, 'b')}
            </div>
          </div>
          {cross.length > 0 && (
            <div className="tt-pd-cross">
              <b className="tt-pd-h">Crossbench seats ({cross.length})</b>
              <div>
                {cross.map((s) => (
                  <button key={s.id} className="tt-pd-row" onClick={() => onPick(s.id)}>
                    <span className="tt-pd-m">{m(s).toFixed(1)}</span>
                    <u>{s.name}</u>
                    <small>{g.parties[s.prev]?.short ?? s.prev}</small>
                    <MarginBox g={g} s={s} />
                  </button>
                ))}
              </div>
            </div>
          )}
          {Math.max(left.length, right.length) > n && (
            <button className="tt-more" onClick={() => setN(n + 30)}>
              Show safer seats
            </button>
          )}
        </>
      )}
    </section>
  );
}

/**
 * The pendulum as one even horseshoe, every seat on it: Labor's seats from the safest (top left) down
 * the left arm and round the curve to the most marginal, then everyone else's from the most marginal
 * round the rest of the curve and up the right arm to the safest. Each seat takes the same share of the
 * shoe, so it is always complete; the inner band carries the seat in the colour of the party holding
 * it, the outer band its margin, and a thin strip on the inside edge how it is going tonight.
 */
function PendulumShoe({ g, d, S, left, right, sw, onPick }: { g: GameState; d: TimesData; S: Sides; left: TSeat[]; right: TSeat[]; sw: number; onPick: (id: string) => void }) {
  const m = (s: TSeat) => s.prevMargin ?? 0;
  // the path: Labor safest -> marginal, then the others marginal -> safest
  const seats = [...[...left].sort((a, b) => m(b) - m(a)), ...right];
  const n = Math.max(1, seats.length);
  const step = n > 120 ? 11.4 : n > 70 ? 14 : 16.5;
  const Ltot = n * step;
  const bw = 140,
    mg = 48,
    strip = 7,
    frame = 18;
  // a third of the seats on the curve, and room inside the shoe for the key
  const Rc = Math.min(Math.max(bw / 2 + 80, (Ltot * 0.3) / Math.PI), (Ltot * 0.8) / Math.PI);
  const Ri = Rc - bw / 2;
  const Hs = (Ltot - Math.PI * Rc) / 2;
  const outerR = Ri + bw + mg + frame;
  const W = 2 * outerR + 2 * 230;
  const cx = W / 2;
  const top = 64;
  const cy = top + Hs;
  const H = cy + outerR + 70;
  // a point at arc length s along the shoe, `off` out from its inner edge
  const at = (sArc: number, off: number): [number, number] => {
    const r = Ri + off;
    if (sArc <= Hs) return [cx - r, top + sArc];
    if (sArc <= Hs + Math.PI * Rc) {
      const th = Math.PI - (sArc - Hs) / Rc;
      return [cx + r * Math.cos(th), cy + r * Math.sin(th)];
    }
    return [cx + r, cy - (sArc - Hs - Math.PI * Rc)];
  };
  const band = (s0: number, s1: number, o0: number, o1: number) => {
    const k = Math.max(3, Math.ceil((s1 - s0) / 3));
    const outer = Array.from({ length: k + 1 }, (_, i) => at(s0 + ((s1 - s0) * i) / k, o1));
    const inner = Array.from({ length: k + 1 }, (_, i) => at(s1 - ((s1 - s0) * i) / k, o0));
    return `M${[...outer, ...inner].map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join('L')}Z`;
  };
  // which way text runs at a point: along the radius on the curve, level on the arms
  const angleAt = (sArc: number) => {
    if (sArc <= Hs || sArc >= Hs + Math.PI * Rc) return null;
    return Math.PI - (sArc - Hs) / Rc;
  };
  const textAt = (sArc: number, off: number, anchorOuter: boolean) => {
    const [x, y] = at(sArc, off);
    const th = angleAt(sArc);
    if (th === null) {
      const leftArm = sArc <= Hs;
      return {
        x,
        y,
        rot: 0,
        anchor: (anchorOuter ? (leftArm ? 'start' : 'end') : 'middle') as 'start' | 'end' | 'middle',
      };
    }
    const deg = (th * 180) / Math.PI;
    const leftHalf = th >= Math.PI / 2;
    return {
      x,
      y,
      rot: leftHalf ? deg + 180 : deg,
      anchor: (anchorOuter ? (leftHalf ? 'start' : 'end') : 'middle') as 'start' | 'end' | 'middle',
    };
  };
  const ink = (hex: string) => {
    const h = hex.replace('#', '');
    if (h.length !== 6) return '#fff';
    const [r, gg, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return 0.299 * r + 0.587 * gg + 0.114 * b > 150 ? '#121212' : '#ffffff';
  };
  const holder = (s: TSeat) => s.prevWinner ?? s.prev;
  const sure = (s: TSeat) => s.status === 'won' || s.status === 'called';
  const nowCol = (s: TSeat) => (!s.winner || s.status === 'awaiting' ? '#d9d9d9' : partyColor(g, s.winner));
  const bandOf = (v: number) => (v < 5 ? 'Marginal' : v < 10 ? 'Fairly safe' : v < 15 ? 'Safe' : 'Very safe');
  const nA = left.length;
  // runs of the same band on each side, for the lines across the shoe and the labels beside it
  const runs: { side: 'a' | 'b'; label: string; i0: number; i1: number }[] = [];
  seats.forEach((s, i) => {
    const side = i < nA ? 'a' : 'b';
    const label = bandOf(m(s));
    const last = runs[runs.length - 1];
    if (last && last.side === side && last.label === label) last.i1 = i;
    else runs.push({ side, label, i0: i, i1: i });
  });
  const across = (i: number, extra = 0) => {
    const sArc = i * step;
    const [x1, y1] = at(sArc, -extra);
    const [x2, y2] = at(sArc, bw + mg + extra);
    return { x1, y1, x2, y2 };
  };
  // the seat that decides a majority, counted from Labor's safest
  const majIdx = JUR.mmp ? 0 : Math.min(n, d.majority);
  // where the uniform swing reaches: against Labor, its seats on margins under the swing fall; for
  // Labor, the others' seats under it
  const swingIdx =
    sw < 0
      ? (() => {
          let i = nA;
          while (i > 0 && m(seats[i - 1]) < -sw) i--;
          return i < nA ? i : -1;
        })()
      : sw > 0
        ? (() => {
            let i = nA;
            while (i < n && m(seats[i]) < sw) i++;
            return i > nA ? i : -1;
          })()
        : -1;
  const fsName = n > 120 ? 8.6 : n > 70 ? 9.6 : 11;
  const counts = (list: TSeat[]) => {
    const c: Record<string, number> = {};
    for (const s of list) c[holder(s)] = (c[holder(s)] ?? 0) + 1;
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  };
  return (
    <div className="tt-shoe">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Pendulum">
        <defs>
          <pattern id="ps-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="2" height="5" fill="rgba(255,255,255,.6)" />
          </pattern>
        </defs>
        {/* the shoe: a light frame, the grey band of margins */}
        <path d={band(0, Ltot, -frame, bw + mg + frame)} fill="#ececea" />
        <path d={band(0, Ltot, bw, bw + mg)} fill="#c9c9c6" />
        {seats.map((s, i) => {
          const s0 = i * step,
            s1 = (i + 1) * step;
          const hc = partyColor(g, holder(s));
          const gain = !!s.winner && sure(s) && s.winner !== holder(s);
          const t = textAt(s0 + step / 2, bw - 6, true);
          const mt = textAt(s0 + step / 2, bw + mg / 2, false);
          return (
            <g key={s.id} className="tt-ps-seat" onClick={() => onPick(s.id)}>
              <title>{`${s.name} · ${g.parties[holder(s)]?.short ?? holder(s)} ${m(s).toFixed(1)} going in${s.winner && s.status !== 'awaiting' ? ` · now ${g.parties[s.winner]?.short ?? s.winner} ${sure(s) ? (gain ? 'gain' : 'hold') : 'ahead'}` : ''}`}</title>
              <path d={band(s0, s1, 0, bw)} fill={hc} stroke={hc} strokeWidth={0.6} />
              {/* tonight: the leader's colour along the inside edge, solid once called, hatched for a gain */}
              <path d={band(s0, s1, 0, strip)} fill={nowCol(s)} opacity={sure(s) || !s.winner ? 1 : 0.55} />
              {gain && <path d={band(s0, s1, 0, strip)} fill="url(#ps-hatch)" />}
              <text
                x={t.x}
                y={t.y}
                transform={t.rot ? `rotate(${t.rot},${t.x},${t.y})` : undefined}
                textAnchor={t.anchor}
                dominantBaseline="central"
                className={`tt-ps-name ${gain ? 'gain' : ''}`}
                fill={ink(hc)}
                fontSize={fsName}
              >
                {s.name}
                {gain ? '*' : ''}
              </text>
              <text x={mt.x} y={mt.y} transform={mt.rot ? `rotate(${mt.rot},${mt.x},${mt.y})` : undefined} textAnchor="middle" dominantBaseline="central" className="tt-ps-m" fontSize={fsName * 0.92}>
                {m(s).toFixed(1)}
              </text>
            </g>
          );
        })}
        {/* the line between the sides */}
        {nA > 0 && nA < n && <line {...across(nA, 4)} className="tt-ps-side-line" />}
        {/* band boundaries, with each run's name and size beside the shoe */}
        {runs.map((r, k) => {
          const out: ReactNode[] = [];
          if (k > 0 && runs[k - 1].side === r.side) out.push(<line key={'l' + k} {...across(r.i0, 10)} className="tt-ps-band" />);
          const mid = ((r.i0 + r.i1 + 1) / 2) * step;
          const th = angleAt(mid);
          const [px, py] = at(mid, bw + mg + frame + 20);
          const anchor = th === null ? (mid <= Hs ? 'end' : 'start') : Math.cos(th) < 0 ? 'end' : 'start';
          const list = seats.slice(r.i0, r.i1 + 1);
          const parties = counts(list);
          out.push(
            <text key={'t' + k} x={px} y={py} textAnchor={anchor} className="tt-ps-run">
              <tspan x={px} dy="-4" className="tt-ps-runh">
                {r.label}
              </tspan>
              <tspan x={px} dy="13">
                {list.length} seat{list.length === 1 ? '' : 's'}
              </tspan>
              {parties.length > 1 && (
                <tspan x={px} dy="13">
                  {parties
                    .slice(0, 4)
                    .map(([p, c]) => `${c} ${abbr(g, p)}`)
                    .join(' · ')}
                  {parties.length > 4 ? ' …' : ''}
                </tspan>
              )}
            </text>,
          );
          return out;
        })}
        {/* the majority seat and the reach of the swing */}
        {majIdx > 0 &&
          majIdx < n &&
          (() => {
            const c = across(majIdx - 0.5, 18);
            return <line {...c} className="tt-ps-maj-line" />;
          })()}
        {swingIdx >= 0 && <line {...across(swingIdx, 14)} className="tt-ps-swing" />}
        {/* the key inside the shoe: the seats each side held going in */}
        <g>
          <text x={cx} y={top - 34} textAnchor="middle" className="tt-ps-maj">
            Seats held going in: {S.a.name} {nA} · {S.b.name} and others {n - nA}
          </text>
          {counts(seats)
            .slice(0, 8)
            .map(([p, c], i) => (
              <text key={p} x={cx} y={top + 30 + i * 18} textAnchor="middle" className="tt-ps-key">
                <tspan fill={partyColor(g, p)} fontWeight={800}>
                  {abbr(g, p)}
                </tspan>{' '}
                {c}
              </text>
            ))}
          <text x={cx} y={cy - 18} textAnchor="middle" className="tt-ps-sub">
            {JUR.mmp ? `${n} electorates` : `${d.majority} for a majority`}
          </text>
          {sw !== 0 && (
            <text x={cx} y={cy + 8} textAnchor="middle" className="tt-ps-sw">
              <tspan x={cx} dy="0">
                Swing
              </tspan>
              <tspan x={cx} dy="18" fill={sw > 0 ? S.a.color : S.b.color} className="tt-ps-swn">
                {Math.abs(sw).toFixed(1)}
              </tspan>
              <tspan x={cx} dy="14">
                to {sw > 0 ? S.a.name : S.b.name}
              </tspan>
            </text>
          )}
        </g>
        {majIdx > 0 &&
          majIdx < n &&
          (() => {
            const [x, y] = at((majIdx - 0.5) * step, bw + mg + frame + 26);
            return (
              <text x={x} y={y + 6} textAnchor="middle" className="tt-ps-majl">
                Seat {majIdx}: the majority
              </text>
            );
          })()}
      </svg>
      <div className="tt-shoe-key">
        <span>
          <i className="hold" /> Held going in (band colour)
        </span>
        <span>
          <i className="sure" /> Tonight: won or called (inside edge)
        </span>
        <span>
          <i className="lead" /> Ahead
        </span>
        <span>
          <i className="gain" /> Gain*
        </span>
        <span>
          <i className="maj" /> Majority seat
        </span>
        <span>
          <i className="swing" /> Uniform swing
        </span>
      </div>
    </div>
  );
}

/**
 * The pendulum as the election analysts print it: each side's seats from the most marginal, the margin
 * in the party's colour before the name, and a note where the seat's final two were not the usual pair.
 */
function PendulumTable({
  g,
  d,
  S,
  left,
  right,
  cross,
  basis,
  onPick,
}: {
  g: GameState;
  d: TimesData;
  S: Sides;
  left: TSeat[];
  right: TSeat[];
  cross: TSeat[];
  basis: 'pre' | 'post';
  onPick: (id: string) => void;
}) {
  const m = (s: TSeat) => s.prevMargin ?? 0;
  const holder = (s: TSeat) => s.prevWinner ?? s.prev;
  const vs = (s: TSeat) => {
    const two = s.prevTcp;
    if (!two || two.length < 2) return undefined;
    const other = two.find((t) => t.party !== holder(s))?.party;
    if (!other) return undefined;
    const mainOpp = S.a.parties.includes(holder(s)) ? S.b.parties : S.a.parties;
    return mainOpp.includes(other) ? undefined : other;
  };
  const Row = ({ s }: { s: TSeat }) => {
    const h = holder(s);
    const o = vs(s);
    return (
      <tr className="tt-click" onClick={() => onPick(s.id)}>
        <td className="r tt-pt-m" style={{ color: partyColor(g, h) }}>
          {abbr(g, h)} {m(s).toFixed(1)}
        </td>
        <td>
          <u>{s.name}</u>
          {o && (
            <span className="tt-pt-vs" style={{ color: partyColor(g, o) }}>
              {' '}
              (v {abbr(g, o)})
            </span>
          )}
          {basis === 'pre' && s.flip && (s.status === 'won' || s.status === 'called') && s.winner && (
            <span className="tt-pt-gain" style={{ background: partyColor(g, s.winner) }}>
              {abbr(g, s.winner)} gain
            </span>
          )}
        </td>
      </tr>
    );
  };
  const Block = ({ title, list, color }: { title: string; list: TSeat[]; color?: string }) => (
    <table className="tt-pt">
      <thead>
        <tr>
          <th colSpan={2} className="tt-pt-h" style={{ color }}>
            {title}
          </th>
        </tr>
        <tr>
          <th className="r">% Margin</th>
          <th>{JUR.mmp ? 'Electorate' : JUR.id === 'federal' ? 'Division' : 'District'}</th>
        </tr>
      </thead>
      <tbody>
        {list.map((s) => (
          <Row key={s.id} s={s} />
        ))}
      </tbody>
    </table>
  );
  // the largest side runs over two columns when it is much longer than the other
  const half = left.length > right.length + cross.length + 6 ? Math.ceil(left.length / 2) : left.length;
  const groups: Record<string, TSeat[]> = {};
  for (const s of cross) (groups[holder(s)] = groups[holder(s)] ?? []).push(s);
  const rightParties = [...new Set(right.map(holder))].map((p) => `${right.filter((s) => holder(s) === p).length}`).join('/');
  const nm = (p: string) => (p === 'IND' ? 'Independent' : (g.parties[p]?.short ?? p));
  return (
    <div className="tt-ptable">
      <div className="tt-pt-title">
        {basis === 'post' ? 'After the election' : 'Before the election'}: {d.title.replace(/ Results$/, '')} pendulum
      </div>
      <div className="tt-pt-cols">
        <Block title={`${S.a.name} (${left.length} seats)`} list={left.slice(0, half)} color={S.a.color} />
        {half < left.length && <Block title={`${S.a.name} (continued)`} list={left.slice(half)} color={S.a.color} />}
        <div>
          <Block title={`${S.b.name} (${right.length}${rightParties.includes('/') ? ` · ${rightParties}` : ''} seats)`} list={right} color={S.b.color} />
          {Object.entries(groups)
            .sort((a, b) => b[1].length - a[1].length)
            .map(([p, list]) => (
              <Block key={p} title={`${nm(p)} (${list.length} seat${list.length === 1 ? '' : 's'})`} list={list} color={partyColor(g, p)} />
            ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the projected map
/** Every seat in its leader's colour, deeper the surer the forecast is that the lead will hold. */
export function ProjectedMap({ g, d, onPick }: { g: GameState; d: TimesData; onPick: (id: string) => void }) {
  const byId = useMemo(() => Object.fromEntries(d.seats.map((s) => [s.id, s])), [d]);
  const [hover, setHover] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const fill = (id: string) => {
    const s = byId[id];
    if (!s?.winner || s.status === 'awaiting') return 'url(#pj-reporting)';
    const p = seatChance(s);
    return mixHex(partyColor(g, s.winner), '#ffffff', Math.max(0, Math.min(0.85, (1 - p) * 1.7)));
  };
  const h = hover ? byId[hover.id] : undefined;
  const parties = [...new Set(d.seats.map((s) => s.winner).filter(Boolean) as string[])].slice(0, 6);
  return (
    <section className="tt-projmap">
      <div className="tt-sechead">
        <h3>Projected map</h3>
        <small className="tt-muted">Each seat in its leader's colour, deeper where our forecast is surer the lead will hold.</small>
      </div>
      <div className="tt-projgrid">
        <div className="tt-map-geo">
          <GeoMap
            fill={fill}
            defs={<TimesPatterns g={g} parties={[]} prefix="pj" />}
            onSelect={onPick}
            onHover={(id, pos) => setHover(id && pos ? { id, ...pos } : null)}
            version={`proj${d.clock ?? ''}`}
            overlay={
              h && hover ? (
                <div className="tt-tip" style={{ left: hover.x + 14, top: hover.y + 10 }}>
                  <b>{h.name}</b>
                  <br />
                  {h.winner ? `${g.parties[h.winner]?.short ?? h.winner} ${Math.round(seatChance(h) * 100)}% to win` : 'Awaiting results'}
                </div>
              ) : null
            }
          />
        </div>
        <div className="tt-projkey">
          {parties.map((p) => (
            <div key={p}>
              <span>{g.parties[p]?.short ?? p}</span>
              <span className="tt-ramp">
                {[0.85, 0.6, 0.35, 0].map((t) => (
                  <i
                    key={t}
                    style={{
                      background: mixHex(partyColor(g, p), '#ffffff', t),
                    }}
                  />
                ))}
              </span>
            </div>
          ))}
          <small className="tt-muted">Tossup → Lean → Likely → Very likely</small>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- seat by seat: the make-up and the vote
type SortKey = 'name' | 'area' | 'age' | 'renters' | 'degree' | 'overseas' | 'shift' | 'lead';
export function SeatDemoTable({ g, d, S, onPick }: { g: GameState; d: TimesData; S: Sides; onPick: (id: string) => void }) {
  const [k, setK] = useState<SortKey>('shift');
  const [asc, setAsc] = useState(false);
  const rows = d.seats.map((s) => {
    const dm = SEAT_BY_ID[s.id]?.demo as
      | {
          medianAge?: number;
          renters?: number;
          degree?: number;
          bornOverseas?: number;
        }
      | undefined;
    return {
      s,
      age: dm?.medianAge,
      renters: dm?.renters,
      degree: dm?.degree,
      overseas: dm?.bornOverseas,
    };
  });
  const val = (r: (typeof rows)[number]): number | string => (k === 'name' ? r.s.name : k === 'area' ? r.s.area : k === 'shift' ? (r.s.shiftBy ?? -999) : k === 'lead' ? r.s.lead : (r[k] ?? -1));
  const sorted = [...rows].sort((x, y) => {
    const a = val(x),
      b = val(y);
    const c = typeof a === 'string' ? a.localeCompare(b as string) : (a as number) - (b as number);
    return asc ? c : -c;
  });
  const [n, setN] = useState(30);
  const th = (key: SortKey, label: string, r = true) => (
    <th className={`tt-sort ${r ? 'r' : ''} ${k === key ? 'on' : ''}`} onClick={() => (k === key ? setAsc(!asc) : (setK(key), setAsc(key === 'name' || key === 'area')))}>
      {label}
      {k === key ? (asc ? ' ▲' : ' ▼') : ''}
    </th>
  );
  return (
    <section className="tt-demotable">
      <div className="tt-sechead">
        <h3>Seat by seat</h3>
        <small className="tt-muted">Each seat's make-up (2021 Census) beside how it is voting. Sort by any column.</small>
      </div>
      <div className="tt-areatable">
        <table className="tt-vt compact">
          <thead>
            <tr>
              {th('name', 'Seat', false)}
              {th('area', JUR.id === 'federal' ? 'State' : JUR.id === 'ca' ? 'Province' : 'Region', false)}
              <th>Leader</th>
              {th('lead', 'Margin')}
              {th('shift', 'Shift')}
              {th('age', 'Median age')}
              {th('renters', 'Renters')}
              {th('degree', 'Degree')}
              {th('overseas', 'Born overseas')}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(0, n).map(({ s, age, renters, degree, overseas }) => (
              <tr key={s.id} className="tt-click" onClick={() => onPick(s.id)}>
                <td>
                  <u>{s.name}</u>
                </td>
                <td className="tt-muted">{s.area}</td>
                <td>
                  <MarginBox g={g} s={s} />
                </td>
                <td className="r num">{s.status === 'awaiting' ? '—' : s.lead.toFixed(1)}</td>
                <td
                  className="r num"
                  style={{
                    color: s.shiftTo ? partyColor(g, s.shiftTo) : undefined,
                    fontWeight: 600,
                  }}
                >
                  {s.shiftTo && s.shiftBy !== undefined ? `${abbr(g, s.shiftTo)} +${s.shiftBy.toFixed(1)}` : '—'}
                </td>
                <td className="r num">{age?.toFixed(0) ?? '—'}</td>
                <td className="r num">{renters !== undefined ? `${renters.toFixed(0)}%` : '—'}</td>
                <td className="r num">{degree !== undefined ? `${degree.toFixed(0)}%` : '—'}</td>
                <td className="r num">{overseas !== undefined ? `${overseas.toFixed(0)}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length > n && (
        <button className="tt-more" onClick={() => setN(n + 60)}>
          Show {Math.min(60, sorted.length - n)} more seats
        </button>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- the seats changing hands
export function FlipsTable({ g, d, onPick }: { g: GameState; d: TimesData; onPick: (id: string) => void }) {
  const flips = d.seats.filter((s) => s.flip && s.winner).sort((a, b) => (b.prevMargin ?? 0) - (a.prevMargin ?? 0));
  return (
    <section className="tt-flips">
      <div className="tt-sechead">
        <h3>Seats changing hands ({flips.length})</h3>
        <small className="tt-muted">Ordered by the margin they were held on: the biggest upsets first.</small>
      </div>
      {flips.length === 0 ? (
        <p className="tt-muted">No seat is changing hands on the count so far.</p>
      ) : (
        <table className="tt-vt compact">
          <thead>
            <tr>
              <th>Seat</th>
              <th>{JUR.id === 'federal' ? 'State' : JUR.id === 'ca' ? 'Province' : 'Region'}</th>
              <th>From</th>
              <th>To</th>
              <th className="r">Held by</th>
              <th className="r">Now</th>
              <th className="r">Counted</th>
            </tr>
          </thead>
          <tbody>
            {flips.map((s) => (
              <tr key={s.id} className="tt-click" onClick={() => onPick(s.id)}>
                <td>
                  <u>{s.name}</u>
                </td>
                <td className="tt-muted">{s.area}</td>
                <td>
                  <span className="tt-sw" style={{ background: holdFill(partyColor(g, s.prev)) }} />
                  {g.parties[s.prev]?.short ?? s.prev}
                </td>
                <td>
                  <span className="tt-sw" style={{ background: flipCss(partyColor(g, s.winner!), 2) }} />
                  <b>{g.parties[s.winner!]?.short ?? s.winner}</b>
                  {s.status === 'called' || s.status === 'won' ? ' ✓' : ''}
                </td>
                <td className="r num">{s.prevMargin !== undefined ? s.prevMargin.toFixed(1) : '—'}</td>
                <td className="r">
                  <MarginBox g={g} s={s} />
                </td>
                <td className="r num">{s.pctIn >= 95 ? '>95' : Math.round(s.pctIn)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- the upper house
export const hasUpper = () => !JUR.unicameral && JUR.upperTotal > 0 && !JUR.mmp;
export function CouncilLive({ g, d }: { g: GameState; d: TimesData }) {
  const view = useNightSenate(g);
  return <CouncilPage g={g} d={d} results={view.results} counted={view.counted} done={!!g.night?.done} />;
}
type LcStatus = 'won' | 'likely' | 'doubt';
/** How sure the count is of each place: a full quota early on is won, a seat on part of a quota or
 *  preferences is likely once enough is counted, the rest stay in doubt. A final count is all won. */
type Place = { party: string; personId?: string; seatNo: number; st: LcStatus; alt?: string[] };
/**
 * How sure the count is of each place, from the quotas. Seats a party fills with whole quotas are safe
 * once the quota is clear of the count's uncertainty; the last places go on remainders and preferences,
 * and are only as sure as the gap between the last party in and the best party out. The uncertainty
 * shrinks as more is counted: early on almost everything is likely or in doubt.
 */
function placeStatus(r: SenateStateResult, pct: number, done: boolean): Place[] {
  const status = senateStatus(pct, done);
  const list = [...(r.elected ?? [])].sort((a, b) => a.seatNo - b.seatNo);
  if (status === 'final') return list.map((e) => ({ ...e, st: 'won' }));
  if (status === 'none') return list.map((e) => ({ ...e, st: 'doubt', alt: [senateKey(e.party)] }));
  const f = Math.max(0.02, Math.min(1, pct / 100));
  const sigma = 0.04 + 0.32 * Math.sqrt((1 - f) / f);
  const q = new Map<string, number>();
  for (const x of r.groups ?? []) q.set(senateKey(x.party), (q.get(senateKey(x.party)) ?? 0) + x.quotas);
  const seatsOf: Record<string, number> = {};
  for (const e of list) seatsOf[senateKey(e.party)] = (seatsOf[senateKey(e.party)] ?? 0) + 1;
  // the strongest claim on a place among parties that miss out: what is left of their vote after the seats they win
  const outs = [...q.entries()]
    .map(([k, v]) => ({ k, left: v - (seatsOf[k] ?? 0) }))
    .filter((x) => x.left > 0.02)
    .sort((a, b) => b.left - a.left);
  const nth: Record<string, number> = {};
  return list.map((e) => {
    const k = senateKey(e.party);
    const n = (nth[k] = (nth[k] ?? 0) + 1);
    const quotas = q.get(k) ?? 0;
    let st: LcStatus;
    let alt: string[] | undefined;
    if (quotas >= n) {
      // a whole quota: how far clear of it the party is
      const m = (quotas - n + 1) / Math.max(1, Math.sqrt(n));
      st = m > 2.6 * sigma && f >= 0.3 ? 'won' : m > 0.9 * sigma ? 'likely' : 'doubt';
    } else {
      // a place on the remainder: the gap to the best party out
      const mine = quotas - (n - 1);
      const rivals = outs.filter((x) => x.k !== k);
      const gap = mine - (rivals[0]?.left ?? 0);
      const sd = sigma * 1.1 + 0.06;
      st = gap > 3 * sd && f >= 0.6 ? 'won' : gap > 1.1 * sd ? 'likely' : 'doubt';
      if (st === 'doubt')
        alt = [
          k,
          ...rivals
            .filter((x) => mine - x.left < 1.1 * sd)
            .slice(0, 2)
            .map((x) => x.k),
        ];
    }
    if (st === 'doubt' && !alt)
      alt = [
        k,
        ...outs
          .filter((x) => x.k !== k)
          .slice(0, 1)
          .map((x) => x.k),
      ];
    return { ...e, st, alt };
  });
}
/** The ballot draw: each group's column letter, the same every time for a state and an election. */
function groupLetters(keys: string[], seed: string) {
  const h = (t: string) => {
    let x = 2166136261;
    for (let i = 0; i < t.length; i++) x = Math.imul(x ^ t.charCodeAt(i), 16777619);
    return x >>> 0;
  };
  const order = [...keys].sort((a, b) => h(seed + a) - h(seed + b));
  return Object.fromEntries(order.map((k, i) => [k, i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(64 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`]));
}
const ampm = (clock: number) => {
  const m = ((clock % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(Math.floor(m % 60)).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
};
function LcSq({ c, st, big }: { c?: string; st: LcStatus | 'cont'; big?: boolean }) {
  return <i className={`lc-sq ${st} ${big ? 'big' : ''}`} style={c ? { ['--c' as string]: c } : undefined} />;
}

export function CouncilPage({ g, d, results, counted, done }: { g: GameState; d: TimesData; results: Record<string, SenateStateResult>; counted?: Record<string, number>; done: boolean }) {
  const states = Object.keys(results).filter((st) => results[st]);
  const [tab, setTab] = useState<string>('all');
  const single = states.length === 1;
  const cur = single ? states[0] : states.includes(tab) ? tab : 'all';
  // the change on the last upper-house count, party by party
  const prevRec = [...g.elections].reverse().find((e) => e.senate && e.date < d.date && e.kind !== 'by-election');
  const prevPct = (st: string, party: string) => {
    const gs = prevRec?.senate?.states?.[st]?.groups;
    if (!gs?.length) return undefined;
    const k = senateKey(party);
    const hit = gs.filter((x) => senateKey(x.party) === k);
    return hit.length ? hit.reduce((a, x) => a + x.pct, 0) : 0;
  };
  // the upper house is counted more slowly than the lower house: its papers are bigger and come second
  const pctOf = (st: string) => (done ? 100 : counted?.[st] !== undefined ? counted[st] * 0.78 : 100);
  const places: Record<string, ReturnType<typeof placeStatus>> = Object.fromEntries(states.map((st) => [st, placeStatus(results[st], pctOf(st), done)]));
  // the whole chamber: places won and likely this time, those in doubt, and members not up
  const tally: Record<string, { won: number; likely: number; cont: number }> = {};
  const T = (k: string) => (tally[k] = tally[k] ?? { won: 0, likely: 0, cont: 0 });
  let doubt = 0;
  for (const st of states) {
    for (const e of places[st]) {
      if (e.st === 'doubt') doubt++;
      else T(senateKey(e.party))[e.st]++;
    }
    if (!isTerritory(st))
      for (const id of results[st].continuingIds ?? []) {
        const p = g.people[id];
        if (p) T(senateKey(p.party || 'IND')).cont++;
      }
  }
  const total = JUR.upperTotal;
  const maj = Math.floor(total / 2) + 1;
  const up = states.reduce((a, st) => a + vacancies(st), 0);
  const order = Object.entries(tally)
    .filter(([, v]) => v.won + v.likely + v.cont > 0)
    .sort((a, b) => b[1].won + b[1].likely + b[1].cont - (a[1].won + a[1].likely + a[1].cont) || b[1].won - a[1].won);
  const colOf = (k: string) => senateColor(g, k === 'COAL' ? 'LIB' : k);
  const nameOf = (k: string) => (k === 'COAL' ? (COAL_LABEL[JUR.id] ?? 'Coalition') : senateName(g, k));
  const regionWord = JUR.upperRegions ? 'region' : 'state';
  const placeName = (st: string) => STATE_NAMES[st] ?? st;
  const allPct = states.length ? states.reduce((a, st) => a + pctOf(st) * vacancies(st), 0) / Math.max(1, up) : 100;
  const updated = d.live && g.night ? `Updated ${ampm(g.night.clock)}, ${new Date(d.date).getDate()} ${new Date(d.date).toLocaleString('en-AU', { month: 'short' })}` : 'Final count';
  const countStrip = (pct: number) => (
    <div className="lc-strip">
      <b>{done || pct >= 99.5 ? 'Count complete' : `${pct.toFixed(1)}% counted`}</b>
      <span>{done ? 'Final count' : updated}</span>
    </div>
  );
  const lede = single
    ? `${up === total ? `All ${total} members` : `${up} of the ${total} members`} will be elected ${JUR.state ? 'statewide' : ''}. ${maj} seats are a majority.`
    : JUR.upperRegions
      ? `${up} members will be elected: ${vacancies(states[0])} from each of ${states.length} regions. ${maj} seats are a majority.`
      : `${up} of the ${total} senators will be elected: 6 from each state and 2 from each territory. ${maj} seats are a majority.`;

  const tabs = !single && (
    <div className="lc-tabs">
      <button className={cur === 'all' ? 'on' : ''} onClick={() => setTab('all')}>
        {cur === 'all' ? '✓ ' : ''}
        {JUR.state ? 'State-wide' : 'Nationwide'}
      </button>
      {states.map((st) => (
        <button key={st} className={cur === st ? 'on' : ''} onClick={() => setTab(st)}>
          {cur === st ? '✓ ' : ''}
          {JUR.upperRegions ? placeName(st) : st}
        </button>
      ))}
    </div>
  );

  // ---- one region (or a Council elected statewide): who's in, and the count
  const regionView = (st: string) => {
    const r = results[st];
    const pl = places[st];
    const n = vacancies(st);
    const letters = groupLetters(
      (r.groups ?? []).map((x) => x.key),
      d.date + st,
    );
    const groups = [...(r.groups ?? [])].sort((a, b) => b.votes - a.votes);
    const max = Math.max(1, ...groups.map((x) => x.pct));
    const swingOf = (x: (typeof groups)[number]) => {
      const pp = prevPct(st, x.party);
      return x.swing ?? (pp !== undefined ? x.pct - pp : undefined);
    };
    const hasSwing = groups.some((x) => swingOf(x) !== undefined);
    const cand = new Map((r.groups ?? []).flatMap((x) => x.candidates).map((c) => [c.personId, c]));
    const seatsOf = (party: string) => pl.filter((e) => e.st !== 'doubt' && senateKey(e.party) === senateKey(party));
    const enrol = SEATS.filter((x) => !x.list && x.state === st).reduce((a, x) => a + x.enrolment, 0);
    const formal = r.formal ?? groups.reduce((a, x) => a + x.votes, 0);
    const recInf = (() => {
      const rec = [...g.elections].reverse().find((e) => e.date <= d.date && e.kind !== 'by-election');
      const xs = rec ? Object.values(rec.seats).filter((x) => SEAT_BY_ID[x.seatId]?.state === st && x.informal > 0) : [];
      return xs.length ? xs.reduce((a, x) => a + x.informal, 0) / xs.length : 5;
    })();
    const infRate = Math.max(2, recInf * 0.8) / 100;
    const informal = Math.round((formal * infRate) / (1 - infRate));
    return (
      <>
        <p className="lc-lede">{single ? lede : `${n} ${JUR.state ? 'members' : 'senators'} will be elected from ${JUR.upperRegions ? 'this region' : placeName(st)}.`}</p>
        {countStrip(pctOf(st))}
        {single && partyRows(true)}
        <h3 className="lc-h">Elected members</h3>
        <ol className={`lc-members ${n > 8 ? 'cols' : ''}`}>
          {Array.from({ length: n }, (_, i) => {
            const e = pl[i];
            if (!e || e.st === 'doubt')
              return (
                <li key={i}>
                  <span className="lc-n">{i + 1}</span>
                  <LcSq st="doubt" big />
                  <span className="lc-who">
                    {e?.alt?.length ? (
                      <>
                        <b className="lc-alt">
                          {e.alt.map((k, j) => (
                            <span key={k}>
                              {j > 0 ? (j === e.alt!.length - 1 ? ' or ' : ', ') : ''}
                              <span style={{ color: colOf(k) }}>{nameOf(k)}</span>
                            </span>
                          ))}
                        </b>
                        <small>
                          Ahead for now: {e.personId && g.people[e.personId] ? fullName(g.people[e.personId]) : nameOf(senateKey(e.party))} ({nameOf(senateKey(e.party))})
                        </small>
                      </>
                    ) : (
                      <small className="muted">Too early to say</small>
                    )}
                  </span>
                  <span className="lc-tag muted">In doubt</span>
                </li>
              );
            const p = e.personId ? g.people[e.personId] : undefined;
            const c = e.personId ? cand.get(e.personId) : undefined;
            const re = c?.status === 'reelected';
            return (
              <li key={i}>
                <span className="lc-n">{i + 1}</span>
                <LcSq c={senateColor(g, e.party)} st={e.st} big />
                <span className="lc-who">
                  <b style={{ color: senateColor(g, e.party) }}>{e.party === 'IND' ? 'Independent' : (g.parties[e.party]?.short ?? e.party)}</b>
                  <small>{p ? fullName(p) : `${abbr(g, e.party)} candidate`}</small>
                </span>
                <span className={`lc-tag ${e.st === 'likely' ? 'muted' : ''}`}>{e.st === 'likely' ? 'Likely' : re ? '✓ Re-elected' : '✓ Won'}</span>
              </li>
            );
          })}
        </ol>
        <h3 className="lc-h">{placeName(st)} count</h3>
        <div className="lc-tablewrap">
          <table className="lc-count">
            <thead>
              <tr>
                <th>Group</th>
                <th className="r">Votes</th>
                <th />
                <th className="r">Vote %</th>
                {hasSwing && <th className="r">Swing</th>}
                <th className="r">Quotas</th>
                <th className="r">Seats won</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((x) => {
                const ch = swingOf(x);
                const won = seatsOf(x.party);
                const col = senateColor(g, x.party);
                return (
                  <tr key={x.key} style={{ ['--c' as string]: col }}>
                    <td className="lc-grp">
                      <small>{letters[x.key]}</small> {x.name}
                    </td>
                    <td className="r num">
                      <Roll text={x.votes.toLocaleString()} />
                    </td>
                    <td className="lc-barc">
                      <i
                        style={{
                          width: `${(x.pct / max) * 100}%`,
                          background: col,
                        }}
                      />
                    </td>
                    <td className="r num">
                      <b>
                        <Roll text={x.pct.toFixed(1)} />
                      </b>
                      %
                    </td>
                    {hasSwing && <td className="r num">{ch === undefined ? '' : `${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(1)}`}</td>}
                    <td className="r num">{x.quotas.toFixed(2)}</td>
                    <td className="r num lc-won">
                      {won.length > 0 && <LcSq c={col} st={won.some((w) => w.st === 'won') ? 'won' : 'likely'} />}
                      <b>{won.length}</b>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="lc-foot">
          <span>
            <small>Formal votes</small>
            <b>{formal.toLocaleString()}</b>
          </span>
          <span>
            <small>Informal</small>
            <b>
              {informal.toLocaleString()} ({(infRate * 100).toFixed(1)}%)
            </b>
          </span>
          {enrol > 0 && (
            <span>
              <small>Enrolment</small>
              <b>{enrol.toLocaleString()}</b>
            </span>
          )}
          <span>
            <small>Quota</small>
            <b>{r.quota ? Math.round(r.quota).toLocaleString() : '—'}</b>
          </span>
        </div>
      </>
    );
  };

  // ---- the chamber, party by party
  function partyRows(inline = false) {
    return (
      <div className={`lc-parties ${inline ? 'inline' : ''}`}>
        <div className="lc-ph">
          <span>Party</span>
          <span>Seats</span>
        </div>
        {order.map(([k, v]) => {
          const c = colOf(k);
          const n = v.won + v.likely + v.cont;
          return (
            <div key={k} className="lc-prow">
              <div className="lc-pmain">
                <b style={{ color: c }}>{nameOf(k)}</b>
                <span className="lc-sqs">
                  {Array.from({ length: v.won }, (_, i) => (
                    <LcSq key={'w' + i} c={c} st="won" />
                  ))}
                  {Array.from({ length: v.likely }, (_, i) => (
                    <LcSq key={'l' + i} c={c} st="likely" />
                  ))}
                  {Array.from({ length: v.cont }, (_, i) => (
                    <LcSq key={'c' + i} c={c} st="cont" />
                  ))}
                </span>
                <small>{[v.won ? `${v.won} won` : '', v.likely ? `${v.likely} likely` : '', v.cont ? `${v.cont} continuing` : ''].filter(Boolean).join(', ') || 'None yet'}</small>
              </div>
              <span className="lc-badge" style={{ background: c }}>
                {n}
              </span>
            </div>
          );
        })}
        {doubt > 0 && (
          <div className="lc-prow">
            <div className="lc-pmain">
              <b className="muted">In doubt</b>
              <span className="lc-sqs">
                {Array.from({ length: doubt }, (_, i) => (
                  <LcSq key={i} st="doubt" />
                ))}
              </span>
            </div>
            <span className="lc-badge muted">{doubt}</span>
          </div>
        )}
        <div className="lc-legend">
          <span>
            <LcSq c="#777" st="won" /> Won
          </span>
          <span>
            <LcSq c="#777" st="likely" /> Likely
          </span>
          <span>
            <LcSq st="doubt" /> In doubt
          </span>
          {order.some(([, v]) => v.cont) && (
            <span>
              <LcSq c="#777" st="cont" /> Continuing
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <section className="tt-council lc">
      <h2 className="tt-h1">
        {JUR.upper} Results
        {cur !== 'all' && !single ? ` · ${placeName(cur)}` : ''}
      </h2>
      {tabs}
      {cur !== 'all' ? (
        regionView(cur)
      ) : (
        <>
          <p className="lc-lede">{lede}</p>
          {countStrip(allPct)}
          {partyRows()}
          <h3 className="lc-h">{JUR.upperRegions ? 'Region by region' : 'State by state'}</h3>
          <div className="lc-grid">
            {states.map((st) => {
              const pl = places[st];
              const by: Record<string, { won: number; likely: number }> = {};
              let dd = 0;
              for (const e of pl) {
                if (e.st === 'doubt') dd++;
                else
                  (by[senateKey(e.party)] = by[senateKey(e.party)] ?? {
                    won: 0,
                    likely: 0,
                  })[e.st]++;
              }
              dd += Math.max(0, vacancies(st) - pl.length);
              const rows = Object.entries(by).sort((a, b) => b[1].won + b[1].likely - (a[1].won + a[1].likely) || b[1].won - a[1].won);
              return (
                <div key={st} className="lc-card">
                  <button className="lc-cname" onClick={() => setTab(st)}>
                    {placeName(st)}
                  </button>
                  <small className="lc-cpct">{pctOf(st) >= 99.5 || done ? 'Count complete' : `${pctOf(st).toFixed(1)}% counted`}</small>
                  <span className="lc-sqs">
                    {Array.from({ length: vacancies(st) }, (_, i) => {
                      const e = pl[i];
                      return !e || e.st === 'doubt' ? <LcSq key={i} st="doubt" /> : <LcSq key={i} c={senateColor(g, e.party)} st={e.st} />;
                    })}
                  </span>
                  <ul>
                    {rows.map(([k, v]) => (
                      <li key={k} style={{ ['--c' as string]: colOf(k) }}>
                        <span>{nameOf(k)}</span>
                        <b>{v.won && v.likely ? `${v.won} + ${v.likely} likely` : v.won ? v.won : `${v.likely} likely`}</b>
                      </li>
                    ))}
                    {dd > 0 && (
                      <li className="muted" style={{ ['--c' as string]: '#bbb' }}>
                        <span>In doubt</span>
                        <b>{dd}</b>
                      </li>
                    )}
                  </ul>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- MMP: how the party vote fills the House
/** Each party's share of the party vote, the seats it is entitled to, how many come from electorates,
 *  and who on its list gets in: electorate winners are skipped, the next names fill the list seats. */
export function PartyLists({ g, d }: { g: GameState; d: TimesData }) {
  const nz = d.nz;
  if (!nz) return null;
  // the party vote is kept by bloc; give each party with seats its own share, and drop the bloc entry
  const pvOf = (p: string) =>
    nz.partyVote[p] ?? (Object.keys(nz.seats).filter((q) => blocOf(q, g.parties) === blocOf(p, g.parties)).length === 1 ? nz.partyVote[blocOf(p, g.parties)] : undefined) ?? 0;
  const covered = new Set<string>(Object.keys(nz.seats).map((q) => blocOf(q, g.parties)));
  const order = Object.keys({ ...nz.partyVote, ...nz.seats })
    .filter((p) => p !== 'OTH' && (nz.seats[p] !== undefined || !covered.has(p)))
    .sort((a, b) => (nz.seats[b] ?? 0) - (nz.seats[a] ?? 0) || pvOf(b) - pvOf(a));
  const projected = Object.keys(nz.seats).length > 0;
  // each qualified party's entitlement from the party vote (Sainte-Laguë over 120 seats); electorates
  // won beyond it are overhang
  const entitled = (() => {
    const q = Object.keys({ ...nz.partyVote, ...nz.seats }).filter((p) => p !== 'OTH' && p !== 'IND' && (pvOf(p) >= 5 || (nz.electorates[p] ?? 0) > 0));
    const out: Record<string, number> = Object.fromEntries(q.map((p) => [p, 0]));
    for (let k = 0; k < 120 && q.length; k++) {
      const best = q.reduce((a, b) => (pvOf(b) / (2 * out[b] + 1) > pvOf(a) / (2 * out[a] + 1) ? b : a));
      out[best]++;
    }
    return out;
  })();
  const house = Object.values(nz.seats).reduce((a, b) => a + b, 0);
  return (
    <section className="tt-lists">
      <div className="tt-sechead">
        <h3>How the party vote fills Parliament</h3>
        <small className="tt-muted">
          {projected
            ? `${house} seats${d.live && !d.done ? ', projected from the party vote so far' : ''}. A party needs 5% of the party vote or an electorate to qualify.`
            : 'Seats are projected once a fifth of the party vote is counted.'}
        </small>
      </div>
      <div className="tt-listgrid">
        {order.map((p) => {
          const col = partyColor(g, p);
          const pv = pvOf(p);
          const el = nz.electorates[p] ?? 0;
          const ls = nz.list[p] ?? 0;
          const tot = nz.seats[p] ?? el + ls;
          const qualified = pv >= 5 || el > 0;
          // the list in order: electorate winners are already in; the next names fill the list seats
          const won = new Set(
            d.seats
              .filter((s) => s.winner === p && s.status !== 'awaiting')
              .map((s) => s.cands.find((c) => c.party === p)?.personId)
              .filter(Boolean) as string[],
          );
          const list = g.partyLists?.[p] ?? [];
          let filled = 0;
          let next = 0;
          const rows: {
            rank: number;
            id: string;
            status: 'el' | 'list' | 'next';
          }[] = [];
          list.forEach((e, i) => {
            if (won.has(e.id)) rows.push({ rank: i + 1, id: e.id, status: 'el' });
            else if (filled < ls) {
              filled++;
              rows.push({ rank: i + 1, id: e.id, status: 'list' });
            } else if (next < 3) {
              next++;
              rows.push({ rank: i + 1, id: e.id, status: 'next' });
            }
          });
          return (
            <div key={p} className={`tt-listcard ${qualified ? '' : 'out'}`}>
              <div className="tt-lc-head" style={{ borderColor: col }}>
                <b style={{ color: col }}>{g.parties[p]?.short ?? p}</b>
                <span className="tt-lc-pv">
                  <Roll text={pv.toFixed(1)} />% <small>party vote</small>
                </span>
              </div>
              {qualified ? (
                <>
                  <div className="tt-lc-seats">
                    <span>
                      <b>
                        <Roll text={String(tot)} />
                      </b>{' '}
                      seats
                    </span>
                    <small>
                      {el} electorate{el === 1 ? '' : 's'} + {ls} list
                      {projected && entitled[p] !== undefined && el > entitled[p] ? ` · ${el - entitled[p]} overhang` : ''}
                    </small>
                  </div>
                  <div className="tt-lc-bar">
                    {Array.from({ length: tot }, (_, i) => {
                      // overhang: electorates won beyond the party-vote entitlement, marked with a dot
                      const over = projected && entitled[p] !== undefined && i >= entitled[p] && i < el;
                      return (
                        <i
                          key={i}
                          className={over ? 'over' : ''}
                          title={over ? 'Overhang seat: an electorate won beyond the party vote entitlement' : undefined}
                          style={{ background: i < el ? col : holdFill(col) }}
                        />
                      );
                    })}
                  </div>
                  {rows.length > 0 ? (
                    <ol className="tt-lc-list">
                      {rows.map((r) => {
                        const per = g.people[r.id];
                        const seat = r.status === 'el' ? d.seats.find((s) => s.cands.some((c) => c.personId === r.id)) : undefined;
                        return (
                          <li key={r.id} className={r.status}>
                            <span className="tt-lc-rank">{r.rank}</span>
                            <span className="tt-lc-name">
                              {per ? fullName(per) : r.id}
                              {r.id === g.player.personId ? ' (you)' : ''}
                            </span>
                            <small>{r.status === 'el' ? `Won ${seat?.name ?? 'an electorate'}` : r.status === 'list' ? 'In on the list' : 'Next in line'}</small>
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <small className="tt-muted">The party's list is not on file for this election.</small>
                  )}
                </>
              ) : (
                <small className="tt-muted">Below the 5% threshold and without an electorate: no seats.</small>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- the proportional map (cartogram)
type CartoLayout = {
  cell: number;
  pos: Record<string, [number, number]>;
  from: Record<string, [number, number]>;
  box: [number, number, number, number];
};
const CARTO_CACHE: Record<string, CartoLayout> = {};
/** Every seat as one equal square, placed as near its real position as the squares allow: the seats are
 *  pushed apart until they no longer overlap (cities spread out, the outback shrinks), then snapped to
 *  a grid. Worked out once per map. */
function cartoLayoutRelaxed(): CartoLayout {
  const key = `${JUR.id}:${GEO.width}:${Object.keys(GEO.seats).length}`;
  if (CARTO_CACHE[key]) return CARTO_CACHE[key];
  const ids = Object.keys(GEO.seats).filter((id) => GEO.seats[id]?.label?.main);
  const n = ids.length;
  const from: Record<string, [number, number]> = Object.fromEntries(ids.map((id) => [id, [...GEO.seats[id].label.main] as [number, number]]));
  const xs = ids.map((id) => from[id][0]);
  const ys = ids.map((id) => from[id][1]);
  const w = Math.max(...xs) - Math.min(...xs) || 1;
  const h = Math.max(...ys) - Math.min(...ys) || 1;
  const cell = Math.sqrt((w * h) / n) * 0.62;
  const P = ids.map((id) => [...from[id]] as [number, number]);
  // push apart: each pair closer than a cell repels; each seat is pulled gently back to where it is
  for (let it = 0; it < 260; it++) {
    const k = 0.5 * (1 - it / 300);
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        let dx = P[j][0] - P[i][0];
        let dy = P[j][1] - P[i][1];
        let d = Math.hypot(dx, dy);
        if (d >= cell) continue;
        if (d < 1e-3) {
          dx = Math.cos(i * 2.4);
          dy = Math.sin(i * 2.4);
          d = 1;
        }
        const push = ((cell - d) / d) * k * 0.5;
        P[i][0] -= dx * push;
        P[i][1] -= dy * push;
        P[j][0] += dx * push;
        P[j][1] += dy * push;
      }
    for (let i = 0; i < n; i++) {
      P[i][0] += (from[ids[i]][0] - P[i][0]) * 0.012;
      P[i][1] += (from[ids[i]][1] - P[i][1]) * 0.012;
    }
  }
  // snap to the grid: each seat to the nearest free square (crowded seats first, so cities stay compact)
  const taken = new Set<string>();
  const pos: Record<string, [number, number]> = {};
  const order = ids
    .map((id, i) => ({
      id,
      i,
      crowd: ids.reduce((a, _, j) => a + (Math.hypot(from[ids[j]][0] - from[id][0], from[ids[j]][1] - from[id][1]) < cell * 2 ? 1 : 0), 0),
    }))
    .sort((a, b) => b.crowd - a.crowd);
  for (const { id, i } of order) {
    const gx = Math.round(P[i][0] / cell);
    const gy = Math.round(P[i][1] / cell);
    let best: [number, number] | undefined;
    for (let r = 0; r < 40 && !best; r++) {
      let bd = Infinity;
      for (let x = gx - r; x <= gx + r; x++)
        for (let y = gy - r; y <= gy + r; y++) {
          if (Math.max(Math.abs(x - gx), Math.abs(y - gy)) !== r || taken.has(`${x},${y}`)) continue;
          const dd = Math.hypot(x * cell - P[i][0], y * cell - P[i][1]);
          if (dd < bd) {
            bd = dd;
            best = [x, y];
          }
        }
    }
    taken.add(`${best![0]},${best![1]}`);
    pos[id] = [best![0] * cell, best![1] * cell];
  }
  const px = Object.values(pos).map((p) => p[0]);
  const py = Object.values(pos).map((p) => p[1]);
  const box: [number, number, number, number] = [
    Math.min(...px) - cell * 1.5,
    Math.min(...py) - cell * 1.5,
    Math.max(...px) - Math.min(...px) + cell * 3,
    Math.max(...py) - Math.min(...py) + cell * 3,
  ];
  return (CARTO_CACHE[key] = { cell, pos, from, box });
}

// ---- the shaped cartogram: each state's (or the whole map's) outline filled with one square per seat
type Ring = { pts: number[]; box: [number, number, number, number] };
function pathRings(d: string): Ring[] | null {
  if (/[AaCcQqSsTtHhVv]/.test(d)) return null;
  const tok = d.match(/[MmLlZz]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const rings: number[][] = [];
  let cur: number[] = [];
  let cmd = 'M';
  let x = 0,
    y = 0;
  for (let i = 0; i < tok.length;) {
    const t = tok[i];
    if (/[A-Za-z]/.test(t)) {
      cmd = t;
      i++;
      if (cmd === 'z' || cmd === 'Z') {
        if (cur.length >= 6) rings.push(cur);
        cur = [];
      }
      continue;
    }
    const nx = parseFloat(tok[i]),
      ny = parseFloat(tok[i + 1]);
    i += 2;
    if (cmd === 'M' || cmd === 'm') {
      if (cur.length >= 6) rings.push(cur);
      x = cmd === 'm' ? x + nx : nx;
      y = cmd === 'm' ? y + ny : ny;
      cur = [x, y];
      cmd = cmd === 'm' ? 'l' : 'L';
    } else {
      x = cmd === 'l' ? x + nx : nx;
      y = cmd === 'l' ? y + ny : ny;
      cur.push(x, y);
    }
  }
  if (cur.length >= 6) rings.push(cur);
  return rings.map((r) => {
    // thin very long outlines: a few hundred points are plenty for a coarse grid
    const step = Math.max(1, Math.floor(r.length / 2 / 300));
    const pts: number[] = [];
    for (let k = 0; k < r.length; k += 2 * step) pts.push(r[k], r[k + 1]);
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (let k = 0; k < pts.length; k += 2) {
      x0 = Math.min(x0, pts[k]);
      x1 = Math.max(x1, pts[k]);
      y0 = Math.min(y0, pts[k + 1]);
      y1 = Math.max(y1, pts[k + 1]);
    }
    return { pts, box: [x0, y0, x1, y1] as [number, number, number, number] };
  });
}
function inRings(rings: Ring[], x: number, y: number) {
  let inside = false;
  for (const r of rings) {
    if (x < r.box[0] || x > r.box[2] || y < r.box[1] || y > r.box[3]) continue;
    const p = r.pts;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
    }
  }
  return inside;
}
/** the cheapest way to give each seat its own square (rows: seats, columns: squares; rows <= columns) */
function assign(cost: number[][]): number[] {
  const n = cost.length,
    m = cost[0]?.length ?? 0;
  const u = new Float64Array(n + 1),
    v = new Float64Array(m + 1);
  const p = new Int32Array(m + 1),
    way = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(m + 1).fill(Infinity);
    const used = new Uint8Array(m + 1);
    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity,
        j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const c = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (c < minv[j]) {
          minv[j] = c;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const out = new Array<number>(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j]) out[p[j] - 1] = j - 1;
  return out;
}
type Block = {
  ids: string[];
  cells: Record<string, [number, number]>;
  cx: number;
  cy: number;
  s: number;
};
/** One group of seats: its outline sampled finely once, then the coarsest grid that still has a
 *  square inside the outline for every seat, and each seat given the square nearest its real place. */
function shapeBlock(ids: string[], ringsOf: Record<string, Ring[]>, from: Record<string, [number, number]>): Block | null {
  const rings = ids.flatMap((id) => ringsOf[id]);
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const r of rings) {
    x0 = Math.min(x0, r.box[0]);
    y0 = Math.min(y0, r.box[1]);
    x1 = Math.max(x1, r.box[2]);
    y1 = Math.max(y1, r.box[3]);
  }
  const W = x1 - x0,
    H = y1 - y0;
  if (!(W > 0 && H > 0)) return null;
  const FN = 180;
  const fs = Math.max(W, H) / FN;
  const fw = Math.ceil(W / fs) + 1,
    fh = Math.ceil(H / fs) + 1;
  const mask = new Uint8Array(fw * fh);
  const seatRings = ids.map((id) => ringsOf[id]);
  for (let j = 0; j < fh; j++)
    for (let i = 0; i < fw; i++) {
      const x = x0 + i * fs,
        y = y0 + j * fs;
      if (seatRings.some((r) => inRings(r, x, y))) mask[j * fw + i] = 1;
    }
  const n = ids.length;
  const cellsAt = (s: number) => {
    const out: [number, number][] = [];
    const nx = Math.ceil(W / s) + 1,
      ny = Math.ceil(H / s) + 1;
    // centre the grid on the outline
    const ox = x0 + (W - (nx - 1) * s) / 2,
      oy = y0 + (H - (ny - 1) * s) / 2;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x = ox + i * s,
          y = oy + j * s;
        const fi = Math.round((x - x0) / fs),
          fj = Math.round((y - y0) / fs);
        if (fi >= 0 && fj >= 0 && fi < fw && fj < fh && mask[fj * fw + fi]) out.push([x, y]);
      }
    return out;
  };
  // the coarsest grid with room for every seat (scanned from coarse to fine: the count of squares
  // inside an outline does not rise smoothly as they shrink)
  let s = fs * 0.5;
  for (let k = 0; k <= 600; k++) {
    const t = Math.max(W, H) * Math.pow((fs * 0.5) / Math.max(W, H), k / 600);
    if (cellsAt(t).length >= n) {
      s = t;
      break;
    }
  }
  let cells = cellsAt(s);
  if (cells.length < n) return null;
  // spare squares come off the edge (the ones with fewest neighbours), never out of the middle
  const keyOf = (c: [number, number]) => `${Math.round(c[0] / s)},${Math.round(c[1] / s)}`;
  while (cells.length > n) {
    const have = new Set(cells.map(keyOf));
    const mx = cells.reduce((a, c) => a + c[0], 0) / cells.length,
      my = cells.reduce((a, c) => a + c[1], 0) / cells.length;
    let worst = 0,
      wScore = Infinity;
    cells.forEach((c, i) => {
      const [gx, gy] = keyOf(c).split(',').map(Number);
      const nb = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].filter(([dx, dy]) => have.has(`${gx + dx},${gy + dy}`)).length;
      const score = nb * 1e6 - Math.hypot(c[0] - mx, c[1] - my);
      if (score < wScore) {
        wScore = score;
        worst = i;
      }
    });
    cells = cells.filter((_, i) => i !== worst);
  }
  // one unbroken block: any square cut off from the main body moves to the nearest free place beside it
  {
    let grid = cells.map((c) => keyOf(c).split(',').map(Number) as [number, number]);
    for (let guard = 0; guard < n * 2; guard++) {
      const have = new Map(grid.map((c, i) => [`${c[0]},${c[1]}`, i]));
      const comp = new Array<number>(grid.length).fill(-1);
      let nc = 0;
      for (let i = 0; i < grid.length; i++) {
        if (comp[i] >= 0) continue;
        const st = [i];
        comp[i] = nc;
        while (st.length) {
          const q = grid[st.pop()!];
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const j = have.get(`${q[0] + dx},${q[1] + dy}`);
            if (j !== undefined && comp[j] < 0) {
              comp[j] = nc;
              st.push(j);
            }
          }
        }
        nc++;
      }
      if (nc <= 1) break;
      const size = new Array<number>(nc).fill(0);
      comp.forEach((c) => size[c]++);
      const main = size.indexOf(Math.max(...size));
      // the stray square nearest the main body goes first
      const body = grid.filter((_, i) => comp[i] === main);
      const free: [number, number][] = [];
      for (const b of body)
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ])
          if (!have.has(`${b[0] + dx},${b[1] + dy}`)) free.push([b[0] + dx, b[1] + dy]);
      let bi = -1,
        bf: [number, number] | undefined,
        bd = Infinity;
      grid.forEach((c, i) => {
        if (comp[i] === main) return;
        for (const f of free) {
          const d = Math.hypot(f[0] - c[0], f[1] - c[1]);
          if (d < bd) {
            bd = d;
            bi = i;
            bf = f;
          }
        }
      });
      if (bi < 0 || !bf) break;
      grid = grid.map((c, i) => (i === bi ? bf! : c));
    }
    cells = grid.map((c) => [c[0] * s, c[1] * s] as [number, number]);
  }
  const cost = ids.map((id) => cells.map((c) => (c[0] - from[id][0]) ** 2 + (c[1] - from[id][1]) ** 2));
  const pick = assign(cost);
  const out: Record<string, [number, number]> = {};
  ids.forEach((id, i) => (out[id] = cells[pick[i]]));
  const cx = ids.reduce((a, id) => a + from[id][0], 0) / n,
    cy = ids.reduce((a, id) => a + from[id][1], 0) / n;
  // in units of the block's own squares, from the block's centre
  const ox = cells[0][0],
    oy = cells[0][1];
  const cellsU: Record<string, [number, number]> = {};
  for (const id of ids) cellsU[id] = [Math.round((out[id][0] - ox) / s), Math.round((out[id][1] - oy) / s)];
  void cells;
  cells = [];
  return { ids, cells: cellsU, cx, cy, s };
}
function cartoGroup(id: string): string {
  const d = SEAT_BY_ID[id] as (typeof SEAT_BY_ID)[string] & { maori?: boolean };
  if (JUR.id === 'federal') return d?.state ?? '?';
  if (JUR.mmp) return d?.maori ? 'maori' : 'general';
  return 'all';
}
/** The proportional map: every seat one equal square. State parliaments fill the state's own outline
 *  as one unbroken shape; the federal map does each state on its own and keeps a gap between them. */
export function cartoLayout(): CartoLayout {
  const key = `${JUR.id}:${GEO.width}:${Object.keys(GEO.seats).length}`;
  if (CARTO_CACHE[key]) return CARTO_CACHE[key];
  const ids = Object.keys(GEO.seats).filter((id) => GEO.seats[id]?.label?.main);
  const from: Record<string, [number, number]> = Object.fromEntries(ids.map((id) => [id, [...GEO.seats[id].label.main] as [number, number]]));
  const ringsOf: Record<string, Ring[]> = {};
  let ok = !JUR.hareClark;
  for (const id of ids) {
    const r = ok ? pathRings(GEO.seats[id].main) : null;
    if (!r || !r.length) {
      ok = false;
      break;
    }
    ringsOf[id] = r;
  }
  const groups: Record<string, string[]> = {};
  for (const id of ids) (groups[cartoGroup(id)] = groups[cartoGroup(id)] ?? []).push(id);
  const blocks: Block[] = [];
  if (ok)
    for (const g of Object.values(groups)) {
      const b = shapeBlock(g, ringsOf, from);
      if (!b) {
        ok = false;
        break;
      }
      blocks.push(b);
    }
  if (!ok) return (CARTO_CACHE[key] = cartoLayoutRelaxed());
  // one square size for the whole map: the seat-weighted average of the blocks' own
  const N = ids.length;
  const C = Math.exp(blocks.reduce((a, b) => a + Math.log(b.s) * b.ids.length, 0) / N);
  // each block on the grid near its real place, centred on it
  const GX = ids.reduce((a, id) => a + from[id][0], 0) / N,
    GY = ids.reduce((a, id) => a + from[id][1], 0) / N;
  const anchor = blocks.map((b) => {
    const us = Object.values(b.cells);
    const mx = us.reduce((a, u) => a + u[0], 0) / us.length,
      my = us.reduce((a, u) => a + u[1], 0) / us.length;
    // drawn a little closer together than the real map, then pushed apart until they clear
    const k = blocks.length > 2 ? 0.72 : 1;
    return [Math.round((GX + (b.cx - GX) * k) / C - mx), Math.round((GY + (b.cy - GY) * k) / C - my)];
  });
  // keep at least one empty square between blocks: the biggest go down first where they belong,
  // then each smaller one at the nearest place that clears the others
  const taken = new Set<string>();
  const order = blocks.map((_, i) => i).sort((x, y) => blocks[y].ids.length - blocks[x].ids.length);
  for (const i of order) {
    const us = Object.values(blocks[i].cells);
    const clear = (ax: number, ay: number) =>
      us.every((u) => {
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (taken.has(`${u[0] + ax + dx},${u[1] + ay + dy}`)) return false;
        return true;
      });
    let best: [number, number] = [anchor[i][0], anchor[i][1]];
    if (!clear(best[0], best[1])) {
      let bd = Infinity;
      for (let r = 1; r < 60 && bd === Infinity; r++)
        for (let dx = -r; dx <= r; dx++)
          for (let dy = -r; dy <= r; dy++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const d = Math.hypot(dx, dy);
            if (d < bd && clear(anchor[i][0] + dx, anchor[i][1] + dy)) {
              bd = d;
              best = [anchor[i][0] + dx, anchor[i][1] + dy];
            }
          }
    }
    anchor[i] = best;
    for (const u of us) taken.add(`${u[0] + best[0]},${u[1] + best[1]}`);
  }
  const pos: Record<string, [number, number]> = {};
  blocks.forEach((b, i) => {
    for (const id of b.ids) pos[id] = [(b.cells[id][0] + anchor[i][0]) * C, (b.cells[id][1] + anchor[i][1]) * C];
  });
  const px = Object.values(pos).map((p) => p[0]);
  const py = Object.values(pos).map((p) => p[1]);
  const box: [number, number, number, number] = [Math.min(...px) - C * 1.5, Math.min(...py) - C * 1.5, Math.max(...px) - Math.min(...px) + C * 3, Math.max(...py) - Math.min(...py) + C * 3];
  return (CARTO_CACHE[key] = { cell: C, pos, from, box });
}

export function Cartogram({
  fill,
  defs,
  sel,
  onSelect,
  onHover,
  arrowOf,
  overlay,
  areaOf,
  replay,
}: {
  /** changes each time the map is shown again, to play the squares settling in once more */
  replay?: number;
  fill: (id: string) => string;
  defs?: ReactNode;
  sel?: string | null;
  onSelect?: (id: string) => void;
  onHover?: (id: string | null, pos?: { x: number; y: number }) => void;
  arrowOf?: (id: string) => { dir: 'l' | 'r' | 'u'; col: string; mag: number } | null;
  overlay?: ReactNode;
  areaOf?: (id: string) => string | undefined;
}) {
  const L = useMemo<HexLayout>(() => {
    const h = JUR.id === 'federal' || JUR.mmp ? (apLayout() ?? hexLayout(areaOf)) : hexLayout(areaOf);
    if (h) return h;
    // a map the hexagons cannot be fitted to: the older square layout, drawn as hexagons
    const o = cartoLayout();
    return {
      R: o.cell / Math.sqrt(3),
      W: o.cell,
      cell: o.cell,
      pos: o.pos,
      from: o.from,
      box: o.box,
      group: {},
      outer: '',
      inner: '',
      region: '',
      labels: [],
      seas: [],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const ref = useRef<HTMLDivElement>(null);
  // the states behind the federal squares: one painted picture, built once and never redrawn per frame
  const land = useMemo(() => {
    if (L.kind !== 'ap' || !L.ap) return null;
    const ap = L.ap;
    return (
      <g pointerEvents="none">
        {ap.land?.map((x) => (
          <path key={x.code} d={x.d} className="tt-ap-state" vectorEffect="non-scaling-stroke" />
        ))}
        {ap.inset && (
          <g>
            {ap.inset.code.length <= 4 && <rect x={ap.inset.x} y={ap.inset.y} width={ap.inset.w} height={ap.inset.h} className="tt-ap-inset" vectorEffect="non-scaling-stroke" />}
            <text
              x={ap.inset.x + ap.inset.w / 2}
              y={ap.inset.y + ap.s * 0.55}
              className="tt-ap-code"
              fontSize={ap.s * (ap.inset.code.length > 4 ? 0.62 : 0.55)}
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {ap.inset.code}
            </text>
          </g>
        )}
      </g>
    );
  }, [L]);
  // the squares grow out of the seats' real places, then settle into the map
  const [t, setT] = useState(0);
  useEffect(() => {
    setT(0);
    const start = performance.now();
    let raf = 0;
    const tick = () => {
      const k = Math.min(1, (performance.now() - start) / 900);
      setT(k);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const done = setTimeout(() => setT(1), 1300);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(done);
    };
  }, [replay]);
  const e = 1 - Math.pow(1 - t, 3);
  const ready = t >= 1;
  const c = L.W;
  const at = (ev: React.MouseEvent) => {
    const r = ref.current?.getBoundingClientRect();
    return r ? { x: ev.clientX - r.left, y: ev.clientY - r.top } : { x: 0, y: 0 };
  };
  return (
    <div className="tt-carto" ref={ref} onMouseLeave={() => onHover?.(null)}>
      <svg viewBox={L.box.join(' ')} preserveAspectRatio="xMidYMid meet">
        <defs>{defs}</defs>
        {L.kind === 'ap' && L.ap && land}
        {L.seas.map((x) => (
          <text key={x.text} x={x.x} y={x.y} className="tt-ct-sea" fontSize={c * 0.42} textAnchor="middle">
            {x.text}
          </text>
        ))}
        {Object.entries(L.pos).map(([id, p]) => {
          const f = L.from[id] ?? p;
          const cx = f[0] + (p[0] - f[0]) * e;
          const cy = f[1] + (p[1] - f[1]) * e;
          // every seat one square (the state maps keep the offset rows that let each square touch six others)
          const k = 0.3 + 0.7 * e;
          const h = c * (L.kind === 'ap' ? 0.44 : 0.46) * k;
          return (
            <path
              key={id}
              d={`M${cx - h},${cy - h}h${2 * h}v${2 * h}h${-2 * h}Z`}
              opacity={Math.min(1, 0.2 + e)}
              fill={fill(id)}
              stroke="#ffffff"
              strokeWidth={0.9}
              vectorEffect="non-scaling-stroke"
              className="tt-ct-sq"
              onMouseMove={(ev) => onHover?.(id, at(ev))}
              onClick={() => onSelect?.(id)}
            />
          );
        })}
        <g opacity={ready ? 1 : 0} pointerEvents="none">
          {L.region && <path d={L.region} className="tt-ct-region" vectorEffect="non-scaling-stroke" />}
          {L.inner && <path d={L.inner} className="tt-ct-inner" vectorEffect="non-scaling-stroke" />}
          {L.outer && <path d={L.outer} className="tt-ct-outer" vectorEffect="non-scaling-stroke" />}
          {sel && L.pos[sel] && (
            <rect x={L.pos[sel][0] - c * 0.44} y={L.pos[sel][1] - c * 0.44} width={c * 0.88} height={c * 0.88} fill="none" stroke="#121212" strokeWidth={2.4} vectorEffect="non-scaling-stroke" />
          )}
          {L.ap?.states.map((x) => (
            <text key={x.code} x={x.lx} y={x.ly} className="tt-ap-code" fontSize={L.ap!.s * 0.62} textAnchor="middle" dominantBaseline="middle">
              {x.code}
            </text>
          ))}
        </g>
        {arrowOf &&
          Object.entries(L.pos).map(([id, p]) => {
            const a = arrowOf(id);
            if (!a) return null;
            const len = Math.min(c * 1.4, c * (0.35 + a.mag * 0.09));
            const x2 = a.dir === 'u' ? p[0] : p[0] + (a.dir === 'l' ? -len : len) * 0.85;
            const y2 = p[1] - len * (a.dir === 'u' ? 0.95 : 0.5);
            const hx = a.dir === 'u' ? len * 0.14 : (a.dir === 'l' ? 1 : -1) * len * 0.2;
            const head = a.dir === 'u' ? `M${x2},${y2} l${-hx},${len * 0.2} M${x2},${y2} l${hx},${len * 0.2}` : `M${x2},${y2} l${hx},${len * 0.02} M${x2},${y2} l${hx * 0.7},${len * 0.18}`;
            return (
              <g key={`a${id}`} className="tt-ct-arw" stroke={a.col} fill="none" opacity={ready ? 1 : 0}>
                <line x1={p[0]} y1={p[1]} x2={x2} y2={y2} strokeWidth={1.8} vectorEffect="non-scaling-stroke" />
                <path d={head} strokeWidth={1.8} vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
        <g opacity={ready ? 1 : 0} pointerEvents="none">
          {L.labels.map((l) => (
            <text key={l.text} x={l.x} y={l.y} className="tt-ct-lab" fontSize={l.size} fontWeight={l.weight} textAnchor="middle" dominantBaseline="middle">
              {l.text}
            </text>
          ))}
        </g>
      </svg>
      {overlay}
    </div>
  );
}

// ---------------------------------------------------------------- the new parliament, seat by seat
/**
 * The House as a half circle of dots, the parties left to right as they stand (the largest party of
 * each side at either end), filled as seats are called; seats still in play pale, then grey.
 */
export function Hemicycle({ g, d }: { g: GameState; d: TimesData }) {
  const pos = (p: string) => {
    const x = g.parties[p];
    if (!x || p === 'IND' || x.bloc === 'independent' || x.bloc === 'centre') return 0;
    return (x.econ ?? 0) + (x.social ?? 0);
  };
  const total = Math.max(1, d.house);
  // seats: won first, then leading, by party; in MMP the allocation
  const won: Record<string, number> = {};
  const lead: Record<string, number> = {};
  if (JUR.mmp && d.nz) for (const [p, n] of Object.entries(d.nz.seats)) won[p] = n;
  else
    for (const s of d.seats) {
      if (!s.winner || s.status === 'awaiting') continue;
      const t = s.status === 'won' || s.status === 'called' ? won : lead;
      t[s.winner] = (t[s.winner] ?? 0) + 1;
    }
  const tot = (p: string) => (won[p] ?? 0) + (lead[p] ?? 0);
  const keys = [...new Set([...Object.keys(won), ...Object.keys(lead)])];
  const lb = keys.filter((p) => pos(p) < 0).sort((a, b) => tot(b) - tot(a))[0];
  const rb = keys.filter((p) => pos(p) > 0).sort((a, b) => tot(b) - tot(a))[0];
  const rank = (p: string) => (p === lb ? -1e3 : p === rb ? 1e3 : pos(p));
  const parties = keys.sort((a, b) => rank(a) - rank(b) || tot(b) - tot(a));
  const seq: { p?: string; sure: boolean }[] = [];
  for (const p of parties) for (let i = 0; i < (won[p] ?? 0) + (lead[p] ?? 0); i++) seq.push({ p, sure: i < (won[p] ?? 0) });
  // the undecided sit in the middle, between the two sides
  const leftN = seq.filter((x) => rank(x.p!) <= 0).length;
  const pending = Math.max(0, total - seq.length);
  const order = [...seq.slice(0, leftN), ...Array.from({ length: pending }, () => ({ p: undefined, sure: false })), ...seq.slice(leftN)].slice(0, total);
  // the arc: rows of dots, each row's dots spread evenly; seats filled column by column, left to right
  const rows = Math.max(4, Math.round(Math.sqrt(total / 3.2)));
  const R0 = 1,
    R1 = 2.15;
  const radii = Array.from({ length: rows }, (_, i) => R0 + ((R1 - R0) * i) / (rows - 1));
  const len = radii.reduce((a, r) => a + r, 0);
  const per = radii.map((r) => Math.round((r / len) * total));
  per[rows - 1] += total - per.reduce((a, b) => a + b, 0);
  const dots: { x: number; y: number; a: number }[] = [];
  radii.forEach((r, i) => {
    for (let j = 0; j < per[i]; j++) {
      const a = Math.PI - (Math.PI * (j + 0.5)) / per[i];
      dots.push({ x: r * Math.cos(a), y: -r * Math.sin(a), a });
    }
  });
  dots.sort((p, q) => q.a - p.a);
  const sz = ((Math.PI * R1) / per[rows - 1]) * 0.42;
  const nm = (p: string) => (p === 'IND' ? 'Independent' : (g.parties[p]?.short ?? p));
  return (
    <section className="tt-hemi">
      <div className="tt-sechead">
        <h3>The new {JUR.house}</h3>
        <small className="tt-muted">
          {total} seats · {d.majority} for a majority. Solid: won or called. Pale: leading.
        </small>
      </div>
      <svg viewBox={`${-R1 - 0.1} ${-R1 - 0.12} ${2 * R1 + 0.2} ${R1 + 0.3}`} width="100%" role="img" aria-label="Seats in the House">
        {dots.map((q, i) => {
          const o = order[i];
          return <circle key={i} cx={q.x} cy={q.y} r={sz} fill={o?.p ? partyColor(g, o.p) : '#e1e1e1'} opacity={o?.p && !o.sure ? 0.42 : 1} />;
        })}
        <line x1={0} x2={0} y1={-R1 - 0.1} y2={-R0 + 0.2} stroke="#121212" strokeWidth={0.008} strokeDasharray="0.03 0.02" />
        <text x={0} y={-0.25} textAnchor="middle" className="tt-hemi-n">
          {d.majority}
        </text>
        <text x={0} y={-0.08} textAnchor="middle" className="tt-hemi-l">
          for a majority
        </text>
      </svg>
      <div className="tt-hemi-key">
        {parties.map((p) => (
          <span key={p}>
            <i style={{ background: partyColor(g, p) }} />
            {nm(p)} <b>{(won[p] ?? 0) + (lead[p] ?? 0)}</b>
            {lead[p] ? <small> ({won[p] ?? 0} won)</small> : null}
          </span>
        ))}
      </div>
    </section>
  );
}
