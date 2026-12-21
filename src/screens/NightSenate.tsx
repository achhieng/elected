// Election night, Senate: each state's six new senators (two for the territories) as they are
// projected from the count, the continuing senators shaded beside them, and a state screen
// with every group's vote, quotas and candidates.
import { tint } from '../ui/theme';
import { COAL_SHORT, JUR } from '../engine/jur';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clock24 } from './ElectionNight';
import { STATE_SHAPES, STATE_VIEWBOX } from '../data/statesGeo';
import vicRegions from '../data/vicRegions.json';
import { GEO } from '../data/geo';

/** Victoria's Council regions: outlines on the state map and in the Melbourne inset. */
const VIC_RG = vicRegions as unknown as Record<string, { d: string; label: [number, number]; inset?: string; insetLabel?: [number, number] }>;
const METRO = ['NMR', 'NEMR', 'SMR', 'SEMR', 'WMR'];
const vicPos = (st: string): [number, number] => (METRO.includes(st) ? VIC_RG[st].insetLabel ?? VIC_RG[st].label : VIC_RG[st].label);
import { isCoalition } from '../data/parties';
import type { GameState, SenateGroup, SenateStateResult } from '../engine/types';
import { STATES, STATE_NAMES, SEAT_BY_ID, SEATS, lastFederal } from '../engine/model';
import { computeSenate, isTerritory, senatorsOf, vacancies } from '../engine/senate';
import { partyColor } from '../ui/common';
import { abbr } from '../ui/SeatCard';
import { Avatar } from '../ui/Avatar';
import { LogoMark } from '../ui/Logo';
import { fullName } from '../engine/people';

/** Where each state's block of squares sits on the map (map units), and where its leader line points. */
const STATE_POS: Record<string, [number, number]> = {
  WA: [215, 420],
  NT: [522, 250],
  SA: [560, 585],
  QLD: [830, 330],
  NSW: [850, 640],
  VIC: [690, 880],
  TAS: [960, 885],
  ACT: [1010, 735],
};
/** A Council elected statewide: where its block sits, the map window and the block's shape. */
const COUNCIL: Partial<Record<string, { pos: [number, number]; box: string; cols: number; S: number }>> = {
  nsw: { pos: [861, 650], box: '600 470 520 360', cols: 7, S: 22 },
  wa: { pos: [215, 420], box: '-20 90 470 650', cols: 8, S: 22 },
  sa: { pos: [560, 600], box: '380 430 360 380', cols: 6, S: 24 },
};
const POINT_TO: Partial<Record<string, [number, number]>> = { ACT: [905, 718], VIC: [800, 760], TAS: [835, 880] };

/** The Liberals, Nationals, LNP and CLP run as one Coalition in the Senate. */
export const senateKey = (party: string) => (isCoalition(party) ? 'COAL' : party);
export const senateColor = (g: GameState, party: string) => (isCoalition(party) ? partyColor(g, 'LIB') : partyColor(g, party));
export const senateName = (g: GameState, key: string) => (key === 'COAL' ? 'Coalition' : g.parties[key]?.short ?? key);
export const senateAbbr = (g: GameState, key: string) => (key === 'COAL' ? COAL_SHORT[JUR.id] : abbr(g, key));

export interface NightSenateView {
  results: Record<string, SenateStateResult>;
  counted: Record<string, number>;
}

/** The Senate count so far (recomputed as booths report). */
export function useNightSenate(g: GameState): NightSenateView {
  const night = g.night!;
  const key = Math.floor(night.clock / 6);
  return useMemo(() => {
    // one house (Queensland): no upper-house count
    const results = JUR.unicameral ? ({} as ReturnType<typeof computeSenate>) : computeSenate(g);
    const counted: Record<string, number> = {};
    for (const st of STATES) {
      const seats = SEATS.filter((d) => d.state === st).map((d) => night.seats[d.id]);
      const c = seats.reduce((a, s) => a + s.countedTotal, 0);
      const f = seats.reduce((a, s) => a + s.formalTotal, 0);
      counted[st] = f ? (c / f) * 100 : 0;
    }
    return { results, counted };
  }, [key, night.done]);
}

/** How sure the count is of a state's result. */
export const senateStatus = (pct: number, done: boolean) => (done || pct >= 99.5 ? 'final' : pct >= 55 ? 'likely' : pct >= 12 ? 'early' : 'none');

/** Map fill: each electorate takes its state's leading Senate party. */
export function senateFill(g: GameState, view: NightSenateView, theme: string) {
  return (seatId: string) => {
    const st = SEAT_BY_ID[seatId].state;
    const r = view.results[st];
    if (senateStatus(view.counted[st], !!g.night?.done) === 'none' || !r.groups?.length) return theme === 'dark' ? tint('#33433d') : tint('#d3dbd7');
    return partyColor(g, r.groups[0].party);
  };
}

/** Squares on the map: new senators (solid when elected) and the continuing ones (shaded). */
export function SenateMapSquares({ g, view, onOpen, theme }: { g: GameState; view: NightSenateView; onOpen: (st: string) => void; theme: string }) {
  // the Council's 42 members sit in a wide block like a federal state's, not a thin column
  const C = COUNCIL[JUR.id];
  const S0 = C ? C.S : 24;
  const G = 4;
  return (
    <g className="ns-squares">
      <defs>
        <pattern id="ns-hatch" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="rgba(255,255,255,0)" />
          <rect width="1.8" height="5" fill="rgba(255,255,255,0.4)" />
        </pattern>
      </defs>
      {STATES.map((st) => {
        const [cx, cy] = C ? C.pos : JUR.vic ? vicPos(st) : STATE_POS[st];
        // Victoria's regions: five squares each, larger on the country regions
        const S = JUR.vic ? (METRO.includes(st) ? 26 : 34) : S0;
        const r = view.results[st];
        const status = senateStatus(view.counted[st], !!g.night?.done);
        const n = vacancies(st);
        const cont = isTerritory(st) ? [] : (r.continuingIds ?? []).map((id) => g.people[id]).filter(Boolean);
        const cols = C ? C.cols : 3;
        const rowsNew = Math.ceil(n / cols);
        const w = cols * S + (cols - 1) * G;
        const x0 = cx - w / 2;
        const y0 = cy - ((rowsNew + (cont.length ? Math.ceil(cont.length / cols) : 0)) * (S + G)) / 2;
        // a short last row is centred under the full ones (Victoria's five: three over two)
        const cell = (i: number, row0: number, total = n) => {
          const row = Math.floor(i / cols);
          const inRow = Math.min(cols, total - row * cols);
          const off = ((cols - inRow) * (S + G)) / 2;
          return [x0 + off + (i % cols) * (S + G), y0 + (row0 + row) * (S + G)] as const;
        };
        return (
          <g key={st} style={{ cursor: 'pointer' }} onClick={() => onOpen(st)} role="button" aria-label={`${STATE_NAMES[st]} Senate result`}>
            {POINT_TO[st] && <line x1={cx} y1={cy} x2={POINT_TO[st]![0]} y2={POINT_TO[st]![1]} stroke={theme === 'dark' ? tint('#9fb3aa') : tint('#56645e')} strokeWidth={1.2} strokeDasharray="3 3" />}
            {!JUR.vic && <rect x={x0 - 7} y={y0 - 26} width={w + 14} height={(rowsNew + Math.ceil(cont.length / cols)) * (S + G) - G + 33} rx={6} fill={theme === 'dark' ? 'rgba(10,20,16,0.82)' : 'rgba(255,255,255,0.9)'} stroke={theme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'} />}
            {Array.from({ length: n }, (_, i) => {
              const e = r.elected.find((x) => x.seatNo === i + 1);
              const [x, y] = cell(i, 0);
              const show = status !== 'none' && e;
              const c = show ? senateColor(g, e!.party) : 'none';
              return (
                <circle
                  key={'n' + i}
                  cx={x + S / 2}
                  cy={y + S / 2}
                  r={S / 2}
                  fill={show ? c : theme === 'dark' ? 'rgba(10,20,16,0.6)' : 'rgba(255,255,255,0.75)'}
                  fillOpacity={status === 'final' ? 1 : status === 'likely' ? 0.8 : 0.45}
                  stroke={show ? (status === 'final' ? (theme === 'dark' ? '#0d1915' : '#1b2a24') : c) : theme === 'dark' ? tint('#6c7d76') : tint('#9aa7a1')}
                  strokeWidth={1.6}
                  strokeDasharray={show ? undefined : '6 5'}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
            {cont.map((p, i) => {
              const [x, y] = cell(i, rowsNew, cont.length);
              return (
                <g key={'c' + p.id} opacity={0.55}>
                  <circle cx={x + S / 2} cy={y + S / 2} r={S / 2} fill={senateColor(g, p.party)} />
                  <circle cx={x + S / 2} cy={y + S / 2} r={S / 2} fill="url(#ns-hatch)" />
                </g>
              );
            })}
            {!JUR.vic && (
              <text x={cx} y={y0 - 8} textAnchor="middle" fontSize={16} fontWeight={800} fill={theme === 'dark' ? tint('#eaf0ed') : tint('#17201c')}>
                {st}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** Seats won so far, continuing, and the projected Senate. */
export function senateTotals(g: GameState, view: NightSenateView) {
  const cont: Record<string, number> = {};
  const fresh: Record<string, number> = {};
  /** how the Coalition's senators divide between its parties */
  const split: Record<string, number> = {};
  const add = (o: Record<string, number>, party: string) => {
    const k = senateKey(party);
    o[k] = (o[k] ?? 0) + 1;
    if (k === 'COAL') split[party] = (split[party] ?? 0) + 1;
  };
  for (const st of STATES) {
    const r = view.results[st];
    for (const id of r.continuingIds ?? []) {
      const p = g.people[id];
      if (p) add(cont, p.party);
    }
    if (senateStatus(view.counted[st], !!g.night?.done) === 'none') continue;
    for (const e of r.elected) add(fresh, e.party);
  }
  const parties = [...new Set([...Object.keys(cont), ...Object.keys(fresh)])];
  const rows = parties
    .map((p) => ({ p, cont: cont[p] ?? 0, fresh: fresh[p] ?? 0, total: (cont[p] ?? 0) + (fresh[p] ?? 0), split: p === 'COAL' ? split : undefined }))
    .sort((a, b) => b.total - a.total);
  return rows;
}

/** States in the order the count settles, with a short summary of who is in. */
function stateLine(g: GameState, r: SenateStateResult) {
  const n: Record<string, number> = {};
  for (const e of r.elected) n[senateKey(e.party)] = (n[senateKey(e.party)] ?? 0) + 1;
  return Object.entries(n)
    .sort((a, b) => b[1] - a[1])
    .map(([p, k]) => `${senateAbbr(g, p)} ${k}`)
    .join(' · ');
}

const STATUS_WORD: Record<string, string> = { none: 'Awaiting', early: 'Early count', likely: 'Likely', final: 'Declared' };

/** Left and right panels, laid out like the House panels. */
export function SenatePanels({ g, view, onOpen }: { g: GameState; view: NightSenateView; onOpen: (st: string) => void }) {
  const rows = senateTotals(g, view);
  const coal = rows.find((r) => r.p === 'COAL')?.total ?? 0;
  const alp = rows.find((r) => r.p === 'ALP')?.total ?? 0;
  const gov = g.government.bloc === 'labor' ? alp : coal;
  const done = !!g.night?.done;
  const calls = STATES.filter((st) => ['likely', 'final'].includes(senateStatus(view.counted[st], done)));
  // national Senate vote by group, from every state's count
  const nat: Record<string, number> = {};
  let tot = 0;
  for (const st of STATES)
    for (const gr of view.results[st].groups ?? []) {
      const k = gr.key === 'COAL' ? 'COAL' : ['ALP', 'GRN', 'ONP'].includes(gr.key) ? gr.key : 'OTH';
      nat[k] = (nat[k] ?? 0) + gr.votes;
      tot += gr.votes;
    }
  const prevNat = lastFederal(g)?.senate;
  void prevNat;
  const upMaj = Math.floor(JUR.upperTotal / 2) + 1;
  return (
    <>
      <aside className="en-panel en-left">
        <div className="en-ph">{JUR.state && !JUR.vic ? 'Result' : JUR.vic ? 'Region Calls' : 'State Calls'}</div>
        <div className="en-calls">
          {calls.length === 0 && <div className="tiny muted">{JUR.state && !JUR.vic ? 'Not called yet.' : JUR.vic ? 'No regions called yet.' : 'No states called yet.'}</div>}
          {calls.map((st) => (
            <button key={st} className="en-call" onClick={() => onOpen(st)}>
              <span className="sq round" style={{ background: senateColor(g, view.results[st].groups?.[0]?.party ?? 'OTH') }} />
              <span className="grow">
                {STATE_NAMES[st]}: {stateLine(g, view.results[st])}
                {senateStatus(view.counted[st], done) === 'likely' ? ' (likely)' : ''}
              </span>
              <span className="tiny muted num">{clock24(g.night!.clock)}</span>
            </button>
          ))}
        </div>
        <div className="en-ph">{JUR.state && !JUR.vic ? 'Statewide Count' : JUR.vic ? 'Regions' : 'States and Territories'}</div>
        <div className="en-keys">
          {STATES.map((st) => {
            const r = view.results[st];
            const status = senateStatus(view.counted[st], done);
            const lead = r.groups?.[0];
            return (
              <button key={st} className="en-key" onClick={() => onOpen(st)}>
                <span className="grow">
                  {STATE_NAMES[st]}
                  <span className="ns-mini">
                    {Array.from({ length: vacancies(st) }, (_, i) => {
                      const e = r.elected.find((x) => x.seatNo === i + 1);
                      return <i key={i} style={{ background: status !== 'none' && e ? senateColor(g, e.party) : 'transparent', opacity: status === 'final' ? 1 : 0.75 }} />;
                    })}
                  </span>
                </span>
                <span className="tiny num muted">{view.counted[st].toFixed(0)}%</span>
                {status !== 'none' && lead ? (
                  <span className="en-chip" style={{ background: senateColor(g, lead.party) }}>
                    {senateAbbr(g, senateKey(lead.party))} {lead.quotas.toFixed(2)}Q
                  </span>
                ) : (
                  <span className="en-chip off">—</span>
                )}
                <span className={`status s-${status === 'final' ? 'won' : status === 'likely' ? 'likely' : status === 'early' ? 'leading' : 'awaiting'}`}>{STATUS_WORD[status]}</span>
              </button>
            );
          })}
        </div>
      </aside>
      <aside className="en-panel en-right">
        <div className="en-ph">Projected Senate</div>
        <div className="en-tpp">
          <div className="en-tpp-bar">
            {rows.map((r) => (
              <i key={r.p} style={{ width: `${(r.total / JUR.upperTotal) * 100}%`, background: senateColor(g, r.p === 'COAL' ? 'LIB' : r.p) }} title={`${senateName(g, r.p)} ${r.total}`} />
            ))}
            <span className="en-tpp-mid" />
          </div>
          <div className="row between small">
            <b>Government {gov}</b>
            <span className="muted tiny">{upMaj} of {JUR.upperTotal} to pass a bill</span>
            <b>{gov >= upMaj ? 'Majority' : `${upMaj - gov} short`}</b>
          </div>
        </div>
        <div className="en-ph">Seats (Continuing + Elected)</div>
        {rows.map((r) => (
          <div key={r.p} className="en-prim">
            <span className="sq round" style={{ background: senateColor(g, r.p === 'COAL' ? 'LIB' : r.p) }} />
            <span className="grow small">
              {senateName(g, r.p)}
              {r.split && (
                <span className="ns-split">
                  {Object.entries(r.split)
                    .sort((a, b) => b[1] - a[1])
                    .map(([p, n]) => `${g.parties[p]?.short ?? p} ${n}`)
                    .join(' · ')}
                </span>
              )}
            </span>
            <span className="num tiny muted en-votes">
              {r.cont} + {r.fresh}
            </span>
            <b className="num small">{r.total}</b>
          </div>
        ))}
        <div className="en-ph">{JUR.state ? 'Senate Vote (Statewide)' : 'Senate Vote (All States)'}</div>
        {(['ALP', 'COAL', 'GRN', 'ONP', 'OTH'] as const).map((k) => {
          const v = tot ? ((nat[k] ?? 0) / tot) * 100 : 0;
          return (
            <div key={k} className="en-prim">
              <span className="sq round" style={{ background: k === 'COAL' ? partyColor(g, 'LIB') : k === 'OTH' ? '#8a8f98' : partyColor(g, k) }} />
              <span className="grow small">{({ ALP: 'Labor', COAL: 'Coalition', GRN: 'Greens', ONP: 'One Nation', OTH: 'Others' } as Record<string, string>)[k]}</span>
              <span className="num tiny muted en-votes">{nat[k] ? Math.round(nat[k]).toLocaleString() : ''}</span>
              <b className="num small">{v ? v.toFixed(1) : '—'}</b>
            </div>
          );
        })}
        <div className="en-ph">{JUR.state && !JUR.vic ? 'Counted' : JUR.vic ? 'Counted by Region' : 'Counted by State'}</div>
        {STATES.map((st) => (
          <div key={st} className="swing-row">
            <span className="tiny" style={{ width: 34 }}>{st}</span>
            <div className="swing-track">
              <span className="swing-fill" style={{ left: 0, width: `${view.counted[st]}%`, background: senateColor(g, view.results[st].groups?.[0]?.party ?? 'OTH') }} />
            </div>
            <span className="num tiny" style={{ width: 38, textAlign: 'right' }}>{view.counted[st].toFixed(0)}%</span>
          </div>
        ))}
      </aside>
    </>
  );
}

/** The lower third for the Senate: projected seats, a rotating state result and the clock slot. */
export function SenateTally({ g, view }: { g: GameState; view: NightSenateView }) {
  const rows = senateTotals(g, view);
  const sum = (ps: string[]) => rows.filter((r) => ps.includes(r.p)).reduce((a, r) => a + r.total, 0);
  const alp = sum(['ALP']);
  const coal = sum(['COAL']);
  const grn = sum(['GRN']);
  const total = rows.reduce((a, r) => a + r.total, 0);
  const cells = [
    { k: 'ALP', n: alp, c: partyColor(g, 'ALP') },
    { k: COAL_SHORT[JUR.id], n: coal, c: partyColor(g, 'LIB') },
    { k: 'GRN', n: grn, c: partyColor(g, 'GRN') },
    { k: 'OTH', n: total - alp - coal - grn, c: '#7b8580' },
  ];
  return (
    <div className="en-tally" aria-label="Senate tally">
      <div className="en-tally-row">
        {cells.map((x) => (
          <div key={x.k} className="en-tally-cell" style={{ background: x.c }}>
            <span>{x.k}</span>
            <b className="num">{x.n}</b>
          </div>
        ))}
      </div>
      <div className="en-doubt">{JUR.upperTotal - total} In Doubt</div>
    </div>
  );
}

export function SenateFeature({ g, view, onOpen }: { g: GameState; view: NightSenateView; onOpen: (st: string) => void }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => x + 1), 6500);
    return () => clearInterval(t);
  }, []);
  const live = STATES.filter((st) => senateStatus(view.counted[st], !!g.night?.done) !== 'none');
  if (!live.length)
    return (
      <div className="en-feature">
        <div className="en-fl">
          <b>Senate</b>
          <span>Awaiting the Count</span>
        </div>
      </div>
    );
  const st = live[i % live.length];
  const r = view.results[st];
  return (
    <button key={st} className="en-feature seat" onClick={() => onOpen(st)}>
      <div className="en-fl">
        <span className="tiny">SENATE</span>
        <b>{STATE_NAMES[st]}</b>
        <div className="en-counted">
          <i style={{ width: `${view.counted[st]}%` }} />
        </div>
        <span className="num">{view.counted[st].toFixed(1)}% Counted</span>
      </div>
      {(r.groups ?? []).slice(0, 3).map((gr) => {
        const won = r.elected.filter((e) => gr.candidates.some((c) => c.personId === e.personId)).length;
        return (
          <div key={gr.key} className="en-fparty" style={{ background: senateColor(g, gr.party) }}>
            <span>{senateAbbr(g, senateKey(gr.party))}</span>
            <em className="num">{won} seat{won === 1 ? '' : 's'}</em>
            <b className="num">{gr.pct.toFixed(1)}%</b>
          </div>
        );
      })}
    </button>
  );
}

// ---------------------------------------------------------------- the map of states
export function SenateStatesMap({ g, view, theme, onOpen }: { g: GameState; view: NightSenateView; theme: 'light' | 'dark'; onOpen: (st: string) => void }) {
  const [hover, setHover] = useState<{ st: string; x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const dark = theme === 'dark';
  const done = !!g.night?.done;
  const fill = (st: string) => {
    const r = view.results[st];
    const status = senateStatus(view.counted[st], done);
    if (status === 'none' || !r.groups?.length) return dark ? tint('#33433d') : tint('#d3dbd7');
    const c = senateColor(g, r.groups[0].party);
    const t = status === 'final' ? 0.92 : status === 'likely' ? 0.7 : 0.45;
    const base = dark ? [23, 34, 30] : [238, 242, 240];
    const n = parseInt(c.replace('#', ''), 16);
    if (Number.isNaN(n)) return c;
    return `rgb(${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(base[i] + (v - base[i]) * t)).join(',')})`;
  };
  const move = (st: string, e: React.PointerEvent) => {
    const box = ref.current?.getBoundingClientRect();
    if (box) setHover({ st, x: e.clientX - box.left, y: e.clientY - box.top });
  };
  return (
    <div className="geomap ns-map" ref={ref} onPointerLeave={() => setHover(null)}>
      <svg viewBox={JUR.vic ? `0 0 ${GEO.width} ${GEO.height}` : COUNCIL[JUR.id] ? COUNCIL[JUR.id]!.box : STATE_VIEWBOX} preserveAspectRatio="xMidYMid meet" role="img" aria-label={JUR.vic ? 'Map of the Legislative Council regions' : 'Map of the states and territories: Senate results'}>
        {JUR.vic &&
          GEO.panels.map((p) => (
            <g key={p.id}>
              <rect x={p.rect[0]} y={p.rect[1]} width={p.rect[2]} height={p.rect[3]} rx={6} fill={dark ? tint('#1b2622') : tint('#dfe7e3')} stroke={dark ? tint('#3c4a45') : tint('#9aa7a1')} strokeWidth={1.2} />
              <rect x={p.frame[0]} y={p.frame[1]} width={p.frame[2]} height={p.frame[3]} fill="none" stroke={dark ? tint('#9fb3aa') : tint('#56645e')} strokeWidth={1.2} />
              <text x={p.rect[0] + 12} y={p.rect[1] + 34} fontSize={28} fontWeight={700} fill={dark ? tint('#cfdcd6') : tint('#2f3c36')}>
                {p.name}
              </text>
            </g>
          ))}
        {JUR.vic &&
          STATES.filter((st) => VIC_RG[st]?.inset).map((st) => (
            <path
              key={'i' + st}
              className={`ns-state ${hover?.st === st ? 'hot' : ''}`}
              d={VIC_RG[st].inset}
              fill={fill(st)}
              stroke={dark ? tint('#0d1915') : '#ffffff'}
              strokeWidth={2}
              strokeLinejoin="round"
              onClick={() => onOpen(st)}
              onPointerMove={(e) => move(st, e)}
              role="button"
              aria-label={`${STATE_NAMES[st]} Region result`}
            />
          ))}
        {STATES.map((st) => (
          <path
            key={st}
            className={`ns-state ${hover?.st === st ? 'hot' : ''}`}
            d={JUR.vic ? VIC_RG[st]?.d : STATE_SHAPES[st]}
            fill={fill(st)}
            stroke={dark ? tint('#0d1915') : '#ffffff'}
            strokeWidth={st === 'ACT' ? 1 : 1.6}
            strokeLinejoin="round"
            onClick={() => onOpen(st)}
            onPointerMove={(e) => move(st, e)}
            role="button"
            aria-label={`${STATE_NAMES[st]} Senate result`}
          />
        ))}
        <SenateMapSquares g={g} view={view} onOpen={onOpen} theme={theme} />
      </svg>
      {hover && <SenateHover g={g} st={hover.st} view={view} x={hover.x} y={hover.y} dark={dark} />}
    </div>
  );
}

/** Hover card for a state, in the style of the House seat card. */
function SenateHover({ g, st, view, x, y, dark }: { g: GameState; st: string; view: NightSenateView; x: number; y: number; dark: boolean }) {
  const r = view.results[st];
  const status = senateStatus(view.counted[st], !!g.night?.done);
  const groups = (r.groups ?? []).slice(0, 6);
  const max = Math.max(1, ...groups.map((x) => x.pct));
  return (
    <div className={`seatcard ${dark ? 'dark' : ''}`} style={{ left: Math.min(x + 18, 9999), top: Math.max(8, y - 20) }}>
      <div className="seatcard-title">
        {STATE_NAMES[st]} <span>Senate · {vacancies(st)} to elect</span>
      </div>
      {status === 'none' ? (
        <div className="seatcard-note">No votes counted yet.</div>
      ) : (
        <>
          {groups.map((gr) => {
            const won = r.elected.filter((e) => gr.candidates.some((c) => c.personId === e.personId)).length;
            return (
              <div key={gr.key} className="seatcard-row">
                <div className="seatcard-line">
                  <span className="sq round" style={{ background: senateColor(g, gr.party) }} />
                  <span className={`nm ${won ? 'b' : ''}`}>{gr.name}</span>
                  <span className="cand">{won ? `${won} elected` : ''}</span>
                  <span className="v num">{gr.quotas.toFixed(2)}Q</span>
                  <span className="pc num" style={{ color: senateColor(g, gr.party) }}>
                    {gr.pct.toFixed(1)}%
                  </span>
                </div>
                <div className="seatcard-bar">
                  <i style={{ width: `${(gr.pct / max) * 100}%`, background: senateColor(g, gr.party) }} />
                </div>
              </div>
            );
          })}
          <div className="seatcard-note">
            {view.counted[st].toFixed(1)}% counted · {STATUS_WORD[status]} · {stateLine(g, r)}
          </div>
        </>
      )}
    </div>
  );
}

const shade = (hex: string, amt: number) => {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return hex;
  const f = (v: number) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

/**
 * A state's Senate result, laid out like the House seat graphic: first preferences by group, the
 * quota count played round by round, and the senators elected.
 */
/** A candidate in a count: a character, or a name on a Hare-Clark ticket. */
export function who(g: GameState, r: SenateStateResult | undefined, id?: string): { id: string; first: string; last: string; party: string; avatar?: GameState['people'][string]['avatar']; isPlayer?: boolean } | undefined {
  if (!id) return undefined;
  const p = g.people[id];
  if (p) return p;
  const n = r?.names?.[id];
  return n ? { id, ...n } : undefined;
}

export function SenateStateGraphic({ g, st, view, theme, onClose, hc }: { g: GameState; st: string; view: NightSenateView; theme: 'light' | 'dark'; onClose: () => void; hc?: { name: string; n: number; kicker: string; prev?: SenateGroup[] } }) {
  const [page, setPage] = useState(0);
  const r = view.results[st];
  const status = senateStatus(view.counted[st], !!g.night?.done);
  const last = lastFederal(g);
  const prevGroups = hc ? hc.prev : last?.senate?.states[st]?.groups;
  const place = hc?.name ?? STATE_NAMES[st];
  const groups = (r.groups ?? []).map((gr) => ({ ...gr, swing: prevGroups ? gr.pct - (prevGroups.find((x) => x.key === gr.key)?.pct ?? 0) : undefined }));
  const maxPct = Math.max(1, ...groups.map((x) => x.pct));
  const n = hc?.n ?? vacancies(st);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setPage((x) => (x + 1) % 3);
      if (e.key === 'ArrowLeft') setPage((x) => (x + 2) % 3);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const tallyByKey: Record<string, number> = {};
  for (const e of r.elected) tallyByKey[senateKey(e.party)] = (tallyByKey[senateKey(e.party)] ?? 0) + 1;
  const lead = groups[0];
  const summary = Object.entries(tallyByKey).sort((a, b) => b[1] - a[1]);
  const final = status === 'final';
  return (
    <div className="sg-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sg nsg ${theme}`} role="dialog" aria-modal="true" aria-label={`${place} count`} data-noloc={hc ? '' : undefined}>
        <div className="sg-head">
          <div>
            <div className="sg-state">{hc ? hc.kicker : 'SENATE'} · {n} TO ELECT</div>
            <div className="sg-seat">{place.toUpperCase()}</div>
          </div>
          <div className="sg-counted">
            <b className="num">{view.counted[st].toFixed(1)}%</b> COUNTED
            <span className="num">{JUR.listPR && hc ? `${JUR.listPR.dhondt ? 'D’Hondt' : 'Sainte-Laguë'} · about ${Math.round(r.quota).toLocaleString()} votes a seat` : `Quota ${r.quota.toLocaleString()} votes`}</span>
          </div>
          <div className="sg-logo">
            <LogoMark size={44} />
            <div>
              <b>ELECTED</b>
              <span>Election Night {new Date(g.night!.date).getFullYear()}</span>
            </div>
          </div>
        </div>

        <div className="sg-body">
          {page === 0 && hc && status !== 'none' && <HcFirstPrefs g={g} r={r} groups={groups} final={final} />}
          {page === 0 && !(hc && status !== 'none') && (
            <div className="sg-prims nsg-prims">
              {status === 'none' && <div className="sg-empty">No votes have been counted in {place} yet.</div>}
              {status !== 'none' &&
                groups.slice(0, 8).map((gr) => {
                  const c = senateColor(g, gr.party);
                  const won = r.elected.filter((e) => gr.candidates.some((x) => x.personId === e.personId)).length;
                  const lead = hc ? who(g, r, gr.candidates[0]?.personId) : undefined;
                  return (
                    <div key={gr.key} className="sg-prim">
                      <span className="sg-fill" style={{ width: `calc((100% - 74px) * ${Math.min(1, gr.pct / maxPct).toFixed(4)})`, background: c }} />
                      <span className="sg-ab" style={{ background: shade(c, -25) }}>{senateAbbr(g, senateKey(gr.party))}</span>
                      <span className="sg-cand">
                        {gr.name}
                        {lead && <small className="nsg-lead"> · {lead.first} {lead.last}</small>}
                        <span className="nsg-won">
                          {Array.from({ length: won }, (_, i) => (
                            <i key={i} />
                          ))}
                        </span>
                      </span>
                      <span className="sg-votes num">
                        {Math.round(gr.votes).toLocaleString()}
                        {gr.swing !== undefined && <small> · {gr.swing >= 0 ? '+' : '−'}{Math.abs(gr.swing).toFixed(1)}</small>}
                      </span>
                      <b className="num">
                        {gr.pct.toFixed(1)}
                        <small>%</small>
                      </b>
                    </div>
                  );
                })}
            </div>
          )}
          {page === 1 && <SenateCount key={st} g={g} r={r} n={n} live={!final} />}
          {page === 2 && <SenatorsElected g={g} r={r} n={n} status={status} members={!!hc} />}
        </div>

        <div className="sg-foot">
          <div className="sg-banner" style={{ background: status === 'none' ? undefined : senateColor(g, lead?.party ?? 'OTH') }}>
            {status === 'none' ? (
              'AWAITING THE COUNT'
            ) : (
              <>
                <span className="sg-banner-k">{final ? 'ELECTED' : 'PROJECTED'}</span>
                {summary.map(([k, v]) => `${senateAbbr(g, k)} ${v}`).join(' · ')}
              </>
            )}
          </div>
          <div className="sg-caption">
            {status === 'none'
              ? `${n} ${hc ? 'members' : 'senators'} to elect from ${groups.length} ${hc ? 'parties' : 'groups'}`
              : `${r.elected.length} of ${n} seats ${final ? 'filled' : 'projected'} · ${groups.length} ${hc ? 'parties' : 'groups'}${JUR.listPR && hc ? '' : ` · ${Math.round(r.exhausted ?? 0).toLocaleString()} votes exhausted`}`}
          </div>
          <div className="sg-nav">
            {(JUR.listPR && hc ? ['Party And Personal Votes', 'Seat Share-Out', 'Members Elected'] : ['First Preferences', 'Quota Count', hc ? 'Members Elected' : 'Senators Elected']).map((t, i) => (
              <button key={t} className={page === i ? 'on' : ''} onClick={() => setPage(i)}>
                {t}
              </button>
            ))}
            <button className="sg-close" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The count, played round by round: each group's share of the vote against the quota, seats filling as candidates reach it. */
function SenateCount({ g, r, n, live }: { g: GameState; r: SenateStateResult; n: number; live: boolean }) {
  const rounds = r.rounds ?? [];
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const idx = Math.min(i, Math.max(0, rounds.length - 1));
  // counts where votes only pass down a party's own ticket move nothing on screen: play them quickly
  const quiet = (k: number) => k > 0 && !rounds[k - 1]?.elected && Object.keys(rounds[k].g).every((key) => Math.abs((rounds[k].g[key] ?? 0) - (rounds[k - 1].g[key] ?? 0)) < (r.formal || 1) * 0.0005);
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setI((x) => (x + 1 < rounds.length ? x + 1 : x)), idx === 0 ? 1400 : quiet(idx) ? 650 : 1900);
    return () => clearTimeout(t);
  }, [playing, idx, rounds.length]);
  useEffect(() => {
    if (idx >= rounds.length - 1) setPlaying(false);
  }, [idx, rounds.length]);
  if (!rounds.length) return <div className="sg-empty">The count has not started.</div>;
  const formal = r.formal || Object.values(rounds[0].g).reduce((a, b) => a + b, 0) || 1;
  const pct = (v: number) => (v / formal) * 100;
  const qPct = pct(r.quota);
  const groups = r.groups ?? [];
  const groupOf = new Map<string, (typeof groups)[number]>();
  for (const gr of groups) for (const c of gr.candidates) groupOf.set(c.personId, gr);
  const rd = rounds[idx];
  const prev = idx > 0 ? rounds[idx - 1] : undefined;
  const electedSoFar = rounds.slice(0, idx + 1).filter((x) => x.elected).map((x) => x.elected!);
  const filled = idx === rounds.length - 1 ? r.elected.map((e) => e.personId!).filter(Boolean) : electedSoFar;
  const excluded = new Set(rounds.slice(0, idx + 1).filter((x) => x.excluded).map((x) => x.excluded!));
  const maxPct = Math.max(qPct * 1.1, ...rounds.flatMap((x) => Object.values(x.g)).map(pct));
  const lines = Math.max(1, Math.floor(maxPct / qPct));
  const scale = Math.max(maxPct * 1.04, qPct * (lines + 0.25));
  const shown = [...groups].sort((a, b) => (rounds[0].g[b.key] ?? 0) - (rounds[0].g[a.key] ?? 0)).slice(0, 10);
  const person = (id?: string) => who(g, r, id);
  // what happened between the last round and this one
  const cause = prev?.excluded ? { id: prev.excluded, word: 'EXCLUDED' } : prev?.elected ? { id: prev.elected, word: 'SURPLUS' } : undefined;
  const moved = prev ? Object.keys(rd.g).reduce((a, k) => a + Math.max(0, pct((rd.g[k] ?? 0) - (prev.g[k] ?? 0))), 0) : 0;
  const causeP = person(cause?.id);
  return (
    <div className="nsc">
      <div className="nsc-top">
        <div className={`nsc-seats ${n > 8 ? 'many' : ''}`} aria-label={`${filled.length} of ${n} seats filled`}>
          {Array.from({ length: n }, (_, k) => {
            const id = filled[k];
            const p = person(id);
            return (
              <span key={k} className={`nsc-seat ${p ? 'on' : ''}`} style={{ background: p ? senateColor(g, p.party) : undefined }} title={p ? `${p.first} ${p.last}` : `Seat ${k + 1}`}>
                {p ? p.last : k + 1}
              </span>
            );
          })}
        </div>
        <div className="nsc-ctl">
          <button className="btn sm" onClick={() => { setPlaying(false); setI(0); }} aria-label="First Count">⏮</button>
          <button className="btn sm" onClick={() => { setPlaying(false); setI(Math.max(0, idx - 1)); }} aria-label="Previous Count">◀</button>
          <button className="btn sm primary" onClick={() => { if (idx >= rounds.length - 1) setI(0); setPlaying(!playing || idx >= rounds.length - 1); }}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
          <button className="btn sm" onClick={() => { setPlaying(false); setI(Math.min(rounds.length - 1, idx + 1)); }} aria-label="Next Count">▶</button>
          <button className="btn sm" onClick={() => { setPlaying(false); setI(rounds.length - 1); }} aria-label="Last Count">⏭</button>
          <span className="tiny num">{idx === 0 ? 'First preferences' : `Count ${idx + 1} of ${rounds.length}`}</span>
        </div>
      </div>
      <div className="nsc-note">
        {cause && causeP ? (
          <span key={idx} className="nsc-pill prace-pop" style={{ background: senateColor(g, causeP.party) }}>
            {causeP.last.toUpperCase()} ({senateAbbr(g, senateKey(causeP.party))}) {cause.word}
            {moved >= 0.05 && (
              <b className="num">
                {moved.toFixed(1)}
                <small>%</small>
              </b>
            )}
            <span>{moved >= 0.05 ? `${Math.round((moved / 100) * formal).toLocaleString()} votes distributed` : `votes pass to the next ${groupOf.get(cause.id) ? senateAbbr(g, senateKey(groupOf.get(cause.id)!.party)) : ''} candidate`}</span>
          </span>
        ) : (
          <span>{rd.note}</span>
        )}
        {live && <span className="tiny muted"> · projected from the votes counted so far</span>}
      </div>
      <div className={`nsc-rows ${n > 8 ? 'many' : ''}`}>
        {shown.map((gr) => {
          const v = pct(rd.g[gr.key] ?? 0);
          const gained = prev ? Math.max(0, v - pct(prev.g[gr.key] ?? 0)) : 0;
          const c = senateColor(g, gr.party);
          const won = gr.candidates.filter((cd) => filled.includes(cd.personId)).length;
          const out = !won && gr.candidates.every((cd) => excluded.has(cd.personId));
          const hot = rd.elected && groupOf.get(rd.elected)?.key === gr.key ? 'win' : rd.excluded && groupOf.get(rd.excluded)?.key === gr.key ? 'cut' : '';
          return (
            <div key={gr.key} className={`nsc-row ${out ? 'out' : ''} ${hot}`}>
              <span className="nsc-ab" style={{ background: c }}>{senateAbbr(g, senateKey(gr.party))}</span>
              <span className="nsc-track">
                {Array.from({ length: lines }, (_, k) => (
                  <s key={k} style={{ left: `${(((k + 1) * qPct) / scale) * 100}%` }} />
                ))}
                <i style={{ width: `${((v - gained) / scale) * 100}%`, background: c }} />
                <i className="nsc-gain" style={{ left: `${((v - gained) / scale) * 100}%`, width: `${(gained / scale) * 100}%`, background: c }} />
                <span className="nsc-dots">
                  {Array.from({ length: won }, (_, k) => (
                    <em key={k}>✓</em>
                  ))}
                </span>
                {gained > 0.05 && <span key={idx} className="nsc-delta prace-pop" style={{ left: `calc(${(v / scale) * 100}% + 6px)` }}>+{gained.toFixed(1)}</span>}
              </span>
              <b className="num">
                {v.toFixed(1)}
                <small>%</small>
              </b>
            </div>
          );
        })}
      </div>
      <div className="nsc-scale tiny muted">
        <span style={{ left: 0 }}>0%</span>
        {Array.from({ length: lines }, (_, k) => (
          <span key={k} style={{ left: `${(((k + 1) * qPct) / scale) * 100}%` }}>
            {k === 0 ? `Quota ${qPct.toFixed(1)}%` : `${k + 1} quotas`}
          </span>
        ))}
      </div>
      <div className="tiny muted nsc-foot">Exhausted: {pct(rd.exhausted).toFixed(2)}% · A candidate needs a quota, {qPct.toFixed(2)}% of the vote ({r.quota.toLocaleString()} votes), to be elected. Surpluses pass on at a reduced value; excluded candidates’ votes pass on in full.</div>
    </div>
  );
}

/** The senators elected, in the order they filled the seats, like the House candidates page. */
function SenatorsElected({ g, r, n, status, members }: { g: GameState; r: SenateStateResult; n: number; status: string; members?: boolean }) {
  const elected = [...r.elected].sort((a, b) => a.seatNo - b.seatNo);
  const continuing = (r.continuingIds ?? []).map((id) => g.people[id]).filter(Boolean);
  const all = (r.groups ?? []).flatMap((gr) => gr.candidates.map((c) => ({ ...c, group: gr })));
  if (status === 'none') return <div className="sg-empty">No votes have been counted yet.</div>;
  return (
    <div className="nse">
      <div className="nse-h">Elected {members ? 'members' : 'senators'} in order of election{status === 'final' ? '' : ', updated live'}</div>
      <div className="nse-grid" style={{ gridTemplateColumns: `repeat(${n > 2 ? 3 : 2}, 1fr)` }}>
        {Array.from({ length: n }, (_, k) => {
          const e = elected[k];
          const p = e ? who(g, r, e.personId) : undefined;
          const cd = all.find((x) => x.personId === e?.personId);
          const c = p ? senateColor(g, p.party) : '#7b8580';
          return (
            <div key={k} className="nse-card" style={{ background: `linear-gradient(90deg, ${c} 50%, ${shade(c, -35)})` }}>
              {p?.avatar && <Avatar spec={p.avatar} party={c} size={96} rounded={0} />}
              <div className="nse-names">
                <span className="nse-seat">{ordinalWord(k)}</span>
                <span className="first">{p?.first ?? ''}</span>
                <span className="last">{p?.last ?? '—'}</span>
                <span className="ab">
                  {p ? g.parties[p.party]?.short ?? p.party : ''}
                  {cd?.incumbent ? (members ? ' · Sitting member' : ' · Senator') : ''}
                  {p?.isPlayer ? ' · You' : ''}
                </span>
              </div>
              {p && (
                <span className={`nse-badge ${status === 'final' ? 'done' : ''}`} style={{ color: c }}>
                  {status === 'final' ? '✓ ' : ''}
                  {cd?.incumbent ? 'RE-ELECTED' : status === 'final' ? 'WON' : 'PROJECTED'}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {continuing.length > 0 && (
        <>
          <div className="nse-h">Continuing senators (elected in {last3(g)}; not up this time)</div>
          <div className="nse-cont">
            {continuing.map((p) => (
              <span key={p.id} className="nse-c" style={{ borderColor: senateColor(g, p.party) }}>
                <Avatar spec={p.avatar} party={senateColor(g, p.party)} size={34} rounded="circle" />
                <span>
                  <b className="small">{fullName(p)}</b>
                  <span className="tiny muted">{g.parties[p.party]?.short ?? p.party}</span>
                </span>
              </span>
            ))}
          </div>
        </>
      )}
      <div className="nse-h">Every candidate</div>
      <div className="nse-all">
        {all
          .sort((a, b) => (a.seatNo ?? 99) - (b.seatNo ?? 99) || b.group.votes - a.group.votes)
          .map((cd) => {
            const p = who(g, r, cd.personId);
            const won = cd.status === 'elected' || cd.status === 'reelected';
            return (
              <span key={cd.personId} className={`nse-row ${won ? 'won' : ''}`} style={{ borderLeftColor: senateColor(g, cd.party) }}>
                <b className="small nse-n">{p ? `${p.first} ${p.last}` : '—'}</b>
                <span className="tiny nse-s">{won ? `✓ ${ordinalWord((cd.seatNo ?? 1) - 1)}` : cd.round && !JUR.listPR ? `Out round ${cd.round}` : status === 'final' ? 'Not elected' : ''}</span>
                <span className="tiny muted nse-n">{cd.group.name}</span>
                <span className="tiny num nse-s">{JUR.listPR ? ((JUR.listPR.personal ?? 0) > 0 ? `${(cd.personal ?? 0).toLocaleString()} personal votes` : `No. ${cd.listNo ?? '–'} on the list`) : `${(cd.votes ?? 0).toLocaleString()} first prefs`}</span>
              </span>
            );
          })}
      </div>
    </div>
  );
}

/**
 * A multi-member electorate's first preferences: one bar per party, with its quotas, that opens out
 * into its candidates' personal votes (the player's party, and the parties winning seats, start open).
 */
function HcFirstPrefs({ g, r, groups, final }: { g: GameState; r: SenateStateResult; groups: (SenateGroup & { swing?: number })[]; final: boolean }) {
  const me = g.people[g.player.personId];
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(groups.map((gr) => [gr.key, gr.party === me?.party])));
  const formal = Math.max(1, r.formal ?? groups.reduce((a, x) => a + x.votes, 0));
  const maxPct = Math.max(1, ...groups.map((x) => x.pct));
  const allOpen = groups.every((gr) => open[gr.key]);
  return (
    <div className="hcp">
      <div className="hcp-head">
        <span>
          Party
          <button className="hcp-all" onClick={() => setOpen(Object.fromEntries(groups.map((gr) => [gr.key, !allOpen])))}>
            {allOpen ? 'Collapse all' : 'Show all candidates'}
          </button>
        </span>
        <span className="hcp-cols">
          <span>{JUR.listPR ? ((JUR.listPR.personal ?? 0) > 0 ? 'Votes · personal' : 'Votes') : 'Votes'}</span>
          <span>{JUR.listPR ? 'Seats · list no.' : 'Quotas'}</span>
          <span>Vote %</span>
        </span>
      </div>
      <div className="hcp-list">
        {groups.map((gr) => {
          const c = senateColor(g, gr.party);
          const won = gr.candidates.filter((x) => x.status === 'elected' || x.status === 'reelected').length;
          const isOpen = !!open[gr.key];
          const cands = [...gr.candidates].sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0));
          const share = JUR.listPR?.personal ?? 0;
          return (
            <div key={gr.key} className={`hcp-group ${isOpen ? 'open' : ''}`}>
              <button className="sg-prim hcp-party" aria-expanded={isOpen} onClick={() => setOpen({ ...open, [gr.key]: !isOpen })}>
                <span className="sg-fill" style={{ width: `calc((100% - 74px) * ${Math.min(1, gr.pct / maxPct).toFixed(4)})`, background: c }} />
                <span className="sg-ab" style={{ background: shade(c, -25) }}>{senateAbbr(g, senateKey(gr.party))}</span>
                <span className="sg-cand">
                  {gr.name}
                  <small className="hcp-sub">
                    {won} {final ? 'elected' : 'projected'}
                    {gr.swing !== undefined && ` · ${gr.swing >= 0 ? '+' : '−'}${Math.abs(gr.swing).toFixed(1)}% swing`}
                  </small>
                </span>
                <span className="hcp-cols num">
                  <span>{Math.round(gr.votes).toLocaleString()}</span>
                  <span>{JUR.listPR ? won : gr.quotas.toFixed(2)}</span>
                  <b>
                    {gr.pct.toFixed(1)}
                    <small>%</small>
                  </b>
                </span>
                <span className="hcp-chev" aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
              </button>
              {isOpen &&
                cands.map((cd) => {
                  const p = who(g, r, cd.personId);
                  // list PR: the candidate's personal votes (their share of the party's, where lists are closed)
                  const v = JUR.listPR ? (share > 0 ? cd.personal ?? 0 : 0) : cd.votes ?? 0;
                  const pct = ((JUR.listPR && share <= 0 ? 0 : v) / formal) * 100;
                  const elected = cd.status === 'elected' || cd.status === 'reelected';
                  const state = elected ? (final ? (cd.incumbent ? '✓ Re-elected' : '✓ Elected') : cd.incumbent ? 'Projected re-elected' : 'Projected') : final && cd.incumbent ? 'Defeated' : '';
                  return (
                    <div key={cd.personId} className={`hcp-cand ${elected ? 'won' : ''} ${p?.isPlayer ? 'me' : ''}`}>
                      <span className="hcp-cfill" style={{ width: `${(Math.min(1, pct / maxPct) * 100).toFixed(2)}%`, background: c }} />
                      <span className="hcp-cname">
                        <b>{p ? `${p.first} ${p.last}` : '—'}</b>
                        {cd.incumbent && <em className="hcp-mp">{JUR.presidential ? 'INC' : 'MP'}</em>}
                        {p?.isPlayer && <em className="hcp-you">You</em>}
                        {state && <small>{state}</small>}
                      </span>
                      <span className="hcp-cols num">
                        <span>{JUR.listPR && share <= 0 ? '–' : v.toLocaleString()}</span>
                        <span>{JUR.listPR ? `No. ${cd.listNo ?? '–'}` : (v / Math.max(1, r.quota)).toFixed(2)}</span>
                        <b>
                          {JUR.listPR && share <= 0 ? '–' : pct.toFixed(1)}
                          {!(JUR.listPR && share <= 0) && <small>%</small>}
                        </b>
                      </span>
                      <span className="hcp-chev" />
                    </div>
                  );
                })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const ORDINAL_WORDS = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH', 'TENTH', 'ELEVENTH', 'TWELFTH'];
/** The order of election in words up to twelfth, then in figures (a big constituency elects thirty or more). */
export function ordinalWord(k: number) {
  if (k >= 0 && k < ORDINAL_WORDS.length) return ORDINAL_WORDS[k];
  const n = k + 1;
  const t = n % 100;
  return `${n}${t >= 11 && t <= 13 ? 'TH' : n % 10 === 1 ? 'ST' : n % 10 === 2 ? 'ND' : n % 10 === 3 ? 'RD' : 'TH'}`;
}

function last3(g: GameState) {
  const fed = g.elections.filter((e) => e.kind === 'federal');
  return fed.length ? new Date(fed[fed.length - 1].date).getFullYear() : 'the last election';
}

export { senatorsOf };
