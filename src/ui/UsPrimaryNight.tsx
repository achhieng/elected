// Primary night in America, shown the way the general election night is: as Elected TV coverage
// (the map in the middle, the calls and the races on the panels, the lower third and the clock) or
// as the Elected Times live results page. Every primary decided tonight is on it: each party's
// district primaries for the House (or, in a state game, the legislature), the Senate and Governor
// primaries with their counties, and the presidential contests with the delegates.
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useStore } from '../store';
import { US_STATE_NAMES } from '../data/us';
import { closeNight, factionLabel, type UsPRace, type UsPResult } from '../engine/usPrimary';
import { seasonsOf } from '../engine/primaries';
import { fmtDate } from '../engine/setup';
import { JUR } from '../engine/jur';
import { CandCards, DistrictMap, PresPrimaryMap, revealed } from './UsPrimaryCards';
import { houseAsRace } from './UsPrimaryResults';
import { partyColor } from './common';
import { GeoMap } from './GeoMap';
import { LogoMark } from './Logo';
import { NightMusic } from './NightMusic';
import { useSticky } from './useSticky';
import { PrimaryCountyMap, PrimaryCountyTable } from './UsPrimaryCounties';
import { CountyModes, type CountyMode } from './UsCountyMap';
import { SPEEDS, TICK_MS } from '../screens/ElectionNight';
import type { GameState } from '../engine/types';

type Off = 'house' | 'senate' | 'governor' | 'president';
export type NightItem = { key: string; r: UsPRace; res?: UsPResult; office: Off; st: string; label: string; states?: string[]; dels?: Record<string, number>; winner?: string; runoffNight?: boolean };
const D = 'ALP';
const R = 'LIB';
const pShort = (p: string) => (p === D ? 'DEM' : 'REP');
const pName = (p: string) => (p === D ? 'Democratic' : 'Republican');
/** Each wing's colour, for the maps of who won the nominations. */
export const WING_COLOR: Record<string, Record<string, string>> = {
  [D]: { dsa: '#c2185b', prog: '#7b3fb5', mod: '#2f6fe0', cons: '#2b9187' },
  [R]: { maga: '#b3261e', cons: '#e0782f', mod: '#c9a227' },
};
const wingColor = (party: string, f: string) => WING_COLOR[party]?.[f] ?? '#8a8f98';

function h01(t: string) {
  let h = 2166136261;
  for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}
function mixHex(a: string, b: string, k: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (!a.startsWith('#') || !b.startsWith('#')) return b;
  const x = p(a);
  const y = p(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, k))).toString(16).padStart(2, '0')).join('')}`;
}

export function nightItems(g: GameState): NightItem[] {
  const n = g.usPrim?.night;
  if (!n) return [];
  const out: NightItem[] = [];
  for (const id of n.raceIds) {
    const r = g.usPrim!.races.find((x) => x.id === id);
    if (!r) continue;
    if (r.office === 'president') {
      // tonight's states only
      const states = (r.contests ?? []).filter((k) => k.date === n.date || (n.pres ?? []).includes(k.label)).flatMap((k) => k.states);
      const by = Object.fromEntries(Object.entries(r.result?.by ?? {}).filter(([st]) => states.includes(st)));
      const pct: Record<string, number> = {};
      for (const b of Object.values(by)) for (const [k, v] of Object.entries(b)) pct[k] = (pct[k] ?? 0) + v / Math.max(1, Object.keys(by).length);
      const votes = Object.fromEntries(Object.entries(pct).map(([k, v]) => [k, Math.round((v / 100) * (r.result?.turnout ?? 1e6) * (states.length / 50))]));
      const top = Object.entries(pct).sort((a, b) => b[1] - a[1])[0]?.[0];
      out.push({ key: r.id, r, res: { pct, votes, turnout: 0, by }, office: 'president', st: 'US', label: `President · ${pShort(r.party)}`, states, dels: r.delegates, winner: top });
      continue;
    }
    const runoffNight = !!(r.runoff?.result && r.runoff.date === n.date);
    const res = runoffNight ? r.runoff!.result : r.result;
    out.push({ key: r.id, r, res, office: r.office as Off, st: r.st, runoffNight, label: `${US_STATE_NAMES[r.st] ?? r.st} ${r.office === 'senate' ? `Senate${r.special ? ' (special)' : ''}` : r.office === 'governor' ? 'Governor' : r.name}${runoffNight ? ' runoff' : ''}`, winner: runoffNight ? r.runoff!.winner : r.runoff && !r.runoff.result ? undefined : r.winner });
  }
  const house = seasonsOf(g).flatMap((x) => x.races);
  for (const id of n.houseIds ?? []) {
    const pr = house.find((x) => x.id === id);
    if (!pr || out.some((x) => x.key === pr.id || (x.r.seatId === pr.seatId && x.r.party === pr.party && x.office === 'house'))) continue;
    const { r, res } = houseAsRace(g, pr);
    out.push({ key: pr.id, r, res, office: 'house', st: pr.state, label: pr.name, winner: pr.order?.[0] });
  }
  return out;
}

/** Each race's count through the night: the races start reporting at their own moment. */
function timing(it: NightItem) {
  const start = it.office === 'president' ? 0.02 + h01(it.key) * 0.1 : 0.02 + h01(it.key) * 0.38;
  const len = it.office === 'house' ? 0.3 + h01('l' + it.key) * 0.25 : 0.45;
  const v = it.res ? Object.values(it.res.pct).sort((a, b) => b - a) : [];
  const m = (v[0] ?? 0) - (v[1] ?? 0);
  const callK = !it.winner ? 2 : m > 25 ? 0.05 : m > 12 ? 0.3 : m > 6 ? 0.6 : m > 2.5 ? 0.85 : 1;
  return { start, len, callAt: callK > 1 ? 9 : Math.min(1.0, start + len * callK) };
}
const revealOf = (it: NightItem, t: number) => {
  const { start, len } = timing(it);
  return t >= 1.02 ? 1 : Math.max(0, Math.min(1, (t - start) / len));
};
const calledOf = (it: NightItem, t: number) => t >= 1.02 || t >= timing(it).callAt;
const clockText = (t: number) => {
  const minutes = 1200 + Math.round(Math.min(1, t) * 240);
  return `${((Math.floor(minutes / 60) + 11) % 12) + 1}:${String(minutes % 60).padStart(2, '0')} ${Math.floor(minutes / 60) % 24 >= 12 ? 'p.m.' : 'a.m.'}`;
};
const leaderOf = (it: NightItem, t: number) => {
  const f = revealed(it.r, it.res, revealOf(it, t));
  const top = Object.entries(f.pct).sort((a, b) => b[1] - a[1]);
  const c = it.r.cands.find((x) => x.id === top[0]?.[0]);
  return { f, c, pct: top[0]?.[1] ?? 0, lead: (top[0]?.[1] ?? 0) - (top[1]?.[1] ?? 0) };
};
const lastName = (s: string) => s.split(' ').slice(-1)[0];

export function UsPrimaryNight() {
  const g = useStore((s) => s.game);
  const act = useStore((s) => s.act);
  const items = useMemo(() => (g ? nightItems(g) : []), [g?.usPrim?.night]);
  const me = g ? g.people[g.player.personId] : undefined;
  const [view, setView] = useSticky<'tv' | 'web'>('usp.nightView', 'tv');
  const [theme, setTheme] = useSticky<'light' | 'dark'>('usp.theme', 'light');
  const offices = (['house', 'senate', 'governor', 'president'] as Off[]).filter((o) => items.some((x) => x.office === o));
  const mineOff = items.find((x) => x.r.cands.some((c) => c.player))?.office;
  const [office, setOffice] = useState<Off>(() => mineOff ?? (offices.includes('house') ? 'house' : offices[0] ?? 'house'));
  const [party, setParty] = useState<string>(() => (me?.party === R ? R : D));
  const [sel, setSel] = useState<string | null>(null);
  const [t, setT] = useState(0);
  const [speed, setSpeed] = useState(5);
  const [mode, setMode] = useSticky<CountyMode>('usp.countyMode', 'result');
  const [stF, setStF] = useState<string>('all');
  const live = t < 1.02;
  useEffect(() => {
    if (!g?.usPrim?.night || !live || !speed) return;
    const h = window.setTimeout(() => setT((v) => Math.min(1.02, v + 0.0021 * speed)), TICK_MS);
    return () => window.clearTimeout(h);
  }, [t, speed, live, g?.usPrim?.night]);
  if (!g || !g.usPrim?.night || !items.length || !me) return null;
  const night = g.usPrim.night;
  const off = offices.includes(office) ? office : offices[0];
  const ofOff = items.filter((x) => x.office === off);
  const parties = [D, R].filter((p) => ofOff.some((x) => x.r.party === p));
  const pty = parties.includes(party) ? party : parties[0] ?? D;
  const states = [...new Set(ofOff.filter((x) => x.r.party === pty).map((x) => x.st))].sort();
  const list = ofOff.filter((x) => x.r.party === pty && (stF === 'all' || x.st === stF || off === 'president'));
  // the race in focus: the one picked, else the player's own, else the closest
  const mine = (x: NightItem) => x.r.cands.some((c) => c.player);
  const multi = (x: NightItem) => x.r.cands.filter((c) => !c.out).length > 1;
  const ordered = [...list].sort((a, b) => Number(mine(b)) - Number(mine(a)) || Number(multi(b)) - Number(multi(a)) || Number(b.r.cands.some((c) => c.inc)) - Number(a.r.cands.some((c) => c.inc)) || leaderOf(a, t).lead - leaderOf(b, t).lead);
  const focus = items.find((x) => x.key === sel) ?? ordered[0];
  const done = () => act((d) => closeNight(d));
  const offLabel = (o: Off) => (o === 'house' ? (JUR.id === 'usst' ? 'Legislature' : 'House') : o === 'senate' ? 'Senate' : o === 'governor' ? 'Governor' : 'President');
  const contested = (x: NightItem) => x.r.cands.filter((c) => !c.out).length > 1;
  const calls = items
    .filter((x) => x.winner && contested(x) && calledOf(x, t))
    .map((x) => ({ x, at: timing(x).callAt }))
    .sort((a, b) => b.at - a.at);
  const common = { g, items, list, ordered, focus, t, live, pty, off, setSel, sel, mode, setMode, theme };
  return (
    <div className="upn2-root">
      <NightMusic />
      {view === 'tv' ? (
        <div className={`en ${theme} upn2`}>
          <header className="en-top">
            <div className="en-brand">
              <LogoMark size={46} />
              <div>
                <div className="en-name">Elected</div>
                <div className="en-sub">
                  {/^Primary night/i.test(night.title) ? night.title : `Primary night · ${night.title}`} · {fmtDate(night.date)}
                </div>
              </div>
            </div>
            <div className="en-controls">
              <div className="segctl" role="group" aria-label="Office" data-noloc>
                {offices.map((o) => (
                  <button key={o} className={off === o ? 'on' : ''} onClick={() => { setOffice(o); setSel(null); }}>
                    {offLabel(o)}
                  </button>
                ))}
              </div>
              <div className="segctl" role="group" aria-label="Party" data-noloc>
                {parties.map((p) => (
                  <button key={p} className={pty === p ? 'on' : ''} onClick={() => { setParty(p); setSel(null); }} style={pty === p ? { background: partyColor(g, p), color: '#fff' } : undefined}>
                    {p === D ? 'Democrats' : 'Republicans'}
                  </button>
                ))}
              </div>
              <div className="segctl" role="group" aria-label="Count speed">
                {SPEEDS.map((s) => (
                  <button key={s.v} className={live && speed === s.v ? 'on' : ''} onClick={() => { if (!live) setT(0); setSpeed(s.v); }}>
                    {s.v === 0 ? '❚❚' : s.label}
                  </button>
                ))}
              </div>
              <div className="segctl" role="group" aria-label="Colour theme">
                <button className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}>Light</button>
                <button className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')}>Dark</button>
              </div>
              <button className="btn" onClick={() => setView('web')}>Web Page Results</button>
              {live ? (
                <button className="btn primary" onClick={() => setT(1.02)}>Skip To The Result ›</button>
              ) : (
                <button className="btn primary" onClick={done}>Continue ›</button>
              )}
            </div>
          </header>
          <div className="en-stage">
            <TvStage {...common} />
            <aside className="en-panel en-left">
              <div className="en-ph">Race Calls</div>
              <div className="en-calls">
                {calls.length === 0 && <div className="tiny muted">No races called yet.</div>}
                {calls.slice(0, 40).map(({ x, at }) => {
                  const c = x.r.cands.find((y) => y.id === x.winner);
                  return (
                    <button key={x.key} className={`en-call ${c?.inc ? '' : x.r.cands.some((y) => y.inc) ? 'gain' : ''}`} onClick={() => { setOffice(x.office); setParty(x.r.party); setSel(x.key); }}>
                      <span className="sq" style={{ background: wingColor(x.r.party, c?.faction ?? '') }} />
                      <span className="grow">
                        {x.office === 'president' ? `${pShort(x.r.party)} President` : `${x.label} (${pShort(x.r.party)})`}: {c ? lastName(c.name) : '?'}
                        {x.r.cands.some((y) => y.inc) && !c?.inc && x.office !== 'president' ? ' defeats incumbent' : ' wins'}
                      </span>
                      <span className="tiny muted num">{clockText(at)}</span>
                    </button>
                  );
                })}
              </div>
              <div className="en-ph">{pName(pty)} {offLabel(off)} Primaries</div>
              <div className="en-keys">
                {ordered.slice(0, 60).map((x) => {
                  const L = leaderOf(x, t);
                  const k = revealOf(x, t);
                  return (
                    <button key={x.key} className={`en-key ${focus?.key === x.key ? 'mine' : ''}`} onClick={() => setSel(x.key)}>
                      <span className="grow">
                        {x.office === 'president' ? (night.pres ?? []).join(', ') : x.label}
                        {mine(x) ? ' (you)' : ''}
                      </span>
                      <span className="tiny num muted">{Math.round(k * 100)}%</span>
                      {!contested(x) ? (
                        <span className="en-chip off">Unopposed</span>
                      ) : k > 0 && L.c ? (
                        <span className="en-chip" style={{ background: L.c.color }}>
                          {lastName(L.c.name)} {L.pct.toFixed(0)}
                        </span>
                      ) : (
                        <span className="en-chip off">—</span>
                      )}
                      {calledOf(x, t) && x.winner && <span className="status s-won">✓</span>}
                    </button>
                  );
                })}
              </div>
            </aside>
            <aside className="en-panel en-right">
              {focus && <FocusPanel g={g} it={focus} t={t} dark={theme === 'dark'} />}
              {off === 'house' && <WingTally g={g} list={list} t={t} party={pty} />}
            </aside>
          </div>
          <footer className="en-lower">
            <div className="en-third upn2-third">
              {focus && <LowerThird g={g} it={focus} t={t} />}
              <div className="en-clock">
                <div className="en-clock-box">
                  <span className="en-clock-k">PRIMARIES</span>
                  <b className="num" data-noloc>{clockText(t)}</b>
                  <span className="en-clock-k">ET</span>
                </div>
              </div>
            </div>
            <div className="upn2-ticker">
              <span className="upn2-tk-h">PRIMARY RESULTS</span>
              <div className="upn2-tk-run" style={{ animationDuration: `${Math.max(40, items.length * 6)}s` }}>
                {items.filter(contested).slice(0, 60).map((x) => {
                  const f = revealed(x.r, x.res, revealOf(x, t));
                  const top = Object.entries(f.pct).sort((a, b) => b[1] - a[1]).slice(0, 2);
                  return (
                    <span key={x.key}>
                      <b>{x.office === 'president' ? `${pShort(x.r.party)} President` : `${x.label} ${pShort(x.r.party)}`}</b> {top.map(([k, v]) => `${lastName(x.r.cands.find((c) => c.id === k)?.name ?? 'Other')} ${v.toFixed(1)}`).join(' · ') || 'awaiting results'} {calledOf(x, t) && x.winner ? '✓' : f.counted > 0 ? `(${Math.round(f.counted * 100)}%)` : ''}
                    </span>
                  );
                })}
              </div>
            </div>
          </footer>
        </div>
      ) : (
        <div className="tt-screen tt-overlay pn-screen upn2-web">
          <div className="tt-closebar pn-bar">
            <div className="pn-jtabs" role="tablist" aria-label="Office" data-noloc>
              <span className="pn-jt-grp">
                <b>{night.title}</b>
                {offices.map((o) => (
                  <button key={o} role="tab" aria-selected={off === o} className={off === o ? 'on' : ''} onClick={() => { setOffice(o); setSel(null); }}>
                    {offLabel(o)} <small>{items.filter((x) => x.office === o && contested(x)).length}</small>
                  </button>
                ))}
              </span>
            </div>
            <span className="grow" />
            <button className="btn sm" onClick={() => setView('tv')}>TV Coverage</button>
            <button className="btn sm primary" onClick={done}>{live ? 'Leave The Coverage' : 'Continue'} ›</button>
          </div>
          <div className="tt">
            <header className="tt-mast">
              <div className="tt-mast-row">
                <span className="tt-sec">PRIMARIES</span>
                <h1 className="tt-logo">The Elected Times</h1>
                <span className="tt-date">{fmtDate(night.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
              </div>
              <nav className="tt-nav pn-nav">
                <span className="tt-k">Party</span>
                {parties.map((p) => (
                  <button key={p} className={`pn-pbtn ${p === pty ? 'on' : ''}`} style={{ ['--pc' as string]: partyColor(g, p) } as CSSProperties} onClick={() => { setParty(p); setSel(null); }}>
                    <i className="tt-sw" style={{ background: partyColor(g, p) }} />
                    {p === D ? 'Democrats' : 'Republicans'} <small>{ofOff.filter((x) => x.r.party === p && contested(x)).length}</small>
                  </button>
                ))}
                {off !== 'president' && states.length > 1 && (
                  <select className="upn2-st" value={stF} onChange={(e) => { setStF(e.target.value); setSel(null); }} aria-label="State">
                    <option value="all">All states</option>
                    {states.map((s) => <option key={s} value={s}>{US_STATE_NAMES[s] ?? s}</option>)}
                  </select>
                )}
                <span className="grow" />
                <div className="tt-ctrl">
                  <span className="tt-k">{live ? 'Results come in' : 'Replay the count'}</span>
                  <div className="tt-seg" role="group" aria-label="Count speed">
                    {SPEEDS.map((sp) => <button key={sp.v} className={live && speed === sp.v ? 'on' : ''} onClick={() => { if (!live) setT(0); setSpeed(sp.v); }}>{sp.v === 0 ? 'Pause' : sp.label}</button>)}
                  </div>
                  {live && <button className="tt-btn primary" onClick={() => setT(1.02)}>Skip to the result ›</button>}
                </div>
              </nav>
              <div className="tt-strip tt-ticker">
                <div className="tt-ticker-run" style={{ animationDuration: `${Math.max(60, items.length * 8)}s` }}>
                  {[0, 1].flatMap((rep) =>
                    items.filter(contested).slice(0, 40).map((x) => {
                      const L = leaderOf(x, t);
                      const k = revealOf(x, t);
                      return (
                        <button key={x.key + rep} onClick={() => { setOffice(x.office); setParty(x.r.party); setSel(x.key); }}>
                          <b>{x.office === 'president' ? 'President' : x.label}</b> <span style={{ color: partyColor(g, x.r.party) }}>{pShort(x.r.party)}</span>
                          <small>{k > 0 && L.c ? `${lastName(L.c.name)} ${L.pct.toFixed(1)}% · ${Math.round(k * 100)}% in${calledOf(x, t) && x.winner ? ' ✓' : ''}` : 'Awaiting results'}</small>
                        </button>
                      );
                    }),
                  )}
                </div>
              </div>
            </header>
            <main className="tt-main">
              {live ? (
                <div className="tt-live"><span className="tt-badge">LIVE</span> <span data-noloc>{clockText(t)} ET</span> · {calls.length} of {items.filter((x) => contested(x) && x.winner).length} contested races called</div>
              ) : (
                <div className="tt-live pn-final">✓ All races called</div>
              )}
              <WebBody {...common} contested={contested} />
            </main>
          </div>
        </div>
      )}
    </div>
  );
}

type Common = { g: GameState; items: NightItem[]; list: NightItem[]; ordered: NightItem[]; focus?: NightItem; t: number; live: boolean; pty: string; off: Off; setSel: (k: string | null) => void; sel: string | null; mode: CountyMode; setMode: (m: CountyMode) => void; theme: 'light' | 'dark' };

/** The middle of the TV coverage: the districts, a state's counties, or the presidential map. */
function TvStage({ g, list, focus, t, pty, off, setSel, mode, setMode, theme }: Common) {
  const dark = theme === 'dark';
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  if (off === 'house') {
    const bySeat = new Map(list.filter((x) => x.r.seatId).map((x) => [x.r.seatId!, x]));
    const fill = (id: string) => {
      const x = bySeat.get(id);
      if (!x) return dark ? '#2a3431' : '#e6ebe9';
      const k = revealOf(x, t);
      if (k <= 0 || !x.res) return dark ? '#4a5652' : '#c9d1cd';
      if (x.r.cands.length < 2) return mixHex(dark ? '#2a3431' : '#ffffff', wingColor(pty, x.r.cands[0]?.faction ?? ''), 0.45);
      const L = leaderOf(x, t);
      const col = wingColor(pty, L.c?.faction ?? '');
      return calledOf(x, t) ? col : mixHex(dark ? '#2a3431' : '#ffffff', col, 0.5);
    };
    const hx = hover ? bySeat.get(hover.id) : undefined;
    return (
      <>
        <GeoMap
          fill={fill}
          opacity={() => 1}
          theme={theme}
          selected={focus?.r.seatId}
          onSelect={(id) => id && bySeat.get(id) && setSel(bySeat.get(id)!.key)}
          onHover={(id, pos) => setHover(id && pos && bySeat.get(id) ? { id, ...pos } : null)}
          overlay={
            hx && hover ? (
              <div className="cty-tip" style={{ left: hover.x + 14, top: hover.y + 10 }}>
                <b>{hx.label}</b> <span className="tt-muted">{pName(pty)} primary</span>
                {Object.entries(leaderOf(hx, t).f.pct)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 4)
                  .map(([id, v]) => {
                    const c = hx.r.cands.find((y) => y.id === id);
                    return (
                      <div key={id} className="cty-tip-row">
                        <i style={{ background: wingColor(pty, c?.faction ?? '') }} />
                        <span className="grow">{c?.name}</span>
                        <b className="num">{v.toFixed(1)}%</b>
                      </div>
                    );
                  })}
                <div className="tiny tt-muted">{Math.round(revealOf(hx, t) * 100)}% counted</div>
              </div>
            ) : null
          }
        />
        <div className={`us-mapbar ${dark ? 'dark' : ''}`}>
          <WingKey party={pty} />
        </div>
      </>
    );
  }
  if (off === 'president' && focus) {
    const k = revealOf(focus, t);
    const f = revealed(focus.r, focus.res, k);
    return (
      <div className="us-map us-cmap">
        <PresPrimaryMap r={focus.r} res={k > 0 ? { ...focus.res!, by: Object.fromEntries(Object.entries(focus.res?.by ?? {}).filter(([st]) => f.areas.has(st))) } : undefined} onlyStates={focus.states} />
      </div>
    );
  }
  if (!focus) return null;
  return (
    <>
      <div className="us-map us-cmap">
        <PrimaryCountyMap g={g} it={focus} reveal={revealOf(focus, t)} mode={mode} dark={dark} />
      </div>
      <div className={`us-mapbar ${dark ? 'dark' : ''}`}>
        <b className="small">{focus.label} · {pName(focus.r.party)} primary</b>
        <CountyModes mode={mode} setMode={setMode} hide={['shift']} />
      </div>
    </>
  );
}

function WingKey({ party }: { party: string }) {
  return (
    <div className="cty-key">
      {Object.entries(WING_COLOR[party] ?? {}).map(([f, c]) => (
        <span key={f} className="cty-steps">
          <i style={{ background: c }} /> {factionLabel(party, f)}
        </span>
      ))}
      <span className="tt-muted">Pale: leading · grey: counting</span>
    </div>
  );
}

/** How many nominations each wing of the party has won (and leads) tonight. */
function WingTally({ g, list, t, party }: { g: GameState; list: NightItem[]; t: number; party: string }) {
  const won: Record<string, number> = {};
  const lead: Record<string, number> = {};
  for (const x of list) {
    if (revealOf(x, t) <= 0) continue;
    const f = leaderOf(x, t).c?.faction ?? '';
    if (calledOf(x, t)) won[f] = (won[f] ?? 0) + 1;
    else lead[f] = (lead[f] ?? 0) + 1;
  }
  const wings = Object.keys(WING_COLOR[party] ?? {});
  const n = list.length || 1;
  return (
    <div className="upn2-wings">
      <div className="en-ph">Nominations by wing</div>
      <div className="upn2-wbar">
        {wings.map((w) => <i key={w} style={{ width: `${((won[w] ?? 0) / n) * 100}%`, background: wingColor(party, w) }} />)}
        {wings.map((w) => <i key={w + 'l'} style={{ width: `${((lead[w] ?? 0) / n) * 100}%`, background: wingColor(party, w), opacity: 0.4 }} />)}
      </div>
      {wings.map((w) => (
        <div key={w} className="upn2-wrow">
          <i style={{ background: wingColor(party, w) }} />
          <span className="grow">{factionLabel(party, w)}</span>
          <b className="num">{won[w] ?? 0}</b>
          <span className="tiny muted num">{lead[w] ? `+${lead[w]} ahead` : ''}</span>
        </div>
      ))}
      <div className="tiny muted">{list.length} {g.parties[party]?.short ?? party} district primaries tonight</div>
    </div>
  );
}

function FocusPanel({ g, it, t, dark }: { g: GameState; it: NightItem; t: number; dark: boolean }) {
  const k = revealOf(it, t);
  const called = calledOf(it, t);
  return (
    <div className="upn2-focus">
      <div className="en-ph">{it.office === 'president' ? `${pName(it.r.party)} presidential primaries` : `${it.label} · ${pName(it.r.party)} primary`}</div>
      <div className="upn2-in">
        <b className="num">{Math.round(k * 100)}%</b> of the expected vote in
        {called && it.winner ? <span className="upn2-callchip">CALLED</span> : k > 0 ? <span className="upn2-callchip off">TOO EARLY</span> : null}
      </div>
      <CandCards g={g} r={it.r} res={it.res} reveal={k} called={called ? it.winner : undefined} dels={!(t < 1.02) || called ? it.dels : undefined} compact dark={dark} />
      {it.r.runoff && !it.r.runoff.result && k >= 1 && <p className="tiny muted">No one passed the threshold: the top two meet in a runoff on {fmtDate(it.r.runoff.date)}.</p>}
      {it.office === 'house' && <DistrictMap g={g} r={it.r} res={it.res} reveal={k} height={150} />}
    </div>
  );
}

/** The lower third: the race in focus, its leader and the count. */
function LowerThird({ g, it, t }: { g: GameState; it: NightItem; t: number }) {
  const L = leaderOf(it, t);
  const k = revealOf(it, t);
  const called = calledOf(it, t) && it.winner;
  const c = called ? it.r.cands.find((x) => x.id === it.winner) : L.c;
  const p = c ? g.people[c.id] : undefined;
  const col = c?.color ?? partyColor(g, it.r.party);
  return (
    <div className="upn2-lt">
      <div className="upn2-lt-seat">
        <span>{it.office === 'president' ? 'PRESIDENT' : (US_STATE_NAMES[it.st] ?? it.st).toUpperCase()}</span>
        <b>{it.office === 'president' ? `${pShort(it.r.party)} PRIMARIES` : `${it.office === 'house' ? it.r.name.toUpperCase() : it.office.toUpperCase()} · ${pShort(it.r.party)}`}</b>
        <small>{Math.round(k * 100)}% COUNTED</small>
      </div>
      <div className="upn2-lt-who" style={{ background: col }}>
        {k > 0 && c ? (
          <>
            <span className="upn2-lt-k">{called ? (it.office === 'president' ? 'WINS TONIGHT' : 'WINS THE NOMINATION') : 'LEADS'}</span>
            <span className="upn2-lt-n">
              {p?.first ?? ''} <b>{(p?.last ?? c.name).toUpperCase()}</b> <small>{factionLabel(it.r.party, c.faction)}</small>
            </span>
            <b className="upn2-lt-pct num">{(L.f.pct[c.id] ?? 0).toFixed(1)}%</b>
          </>
        ) : (
          <span className="upn2-lt-k">AWAITING THE FIRST RESULTS</span>
        )}
      </div>
    </div>
  );
}

/** The Elected Times results page for the office and party picked. */
function WebBody({ g, list, ordered, focus, t, live, pty, off, setSel, sel, mode, setMode, contested }: Common & { contested: (x: NightItem) => boolean }) {
  const [show, setShow] = useState<'key' | 'all'>('key');
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const detail = sel ? list.find((x) => x.key === sel) : undefined;
  if (detail && off === 'house') {
    const k = revealOf(detail, t);
    return (
      <>
        <button className="tt-back" onClick={() => setSel(null)}>‹ All {pName(pty)} primaries</button>
        <h2 className="tt-h1">{detail.label} {pName(pty)} Primary</h2>
        <p className="tt-dek">{detail.r.cands.some((c) => c.inc) ? `The sitting member, ${detail.r.cands.find((c) => c.inc)!.name}, faces ${detail.r.cands.length - 1} challenger${detail.r.cands.length > 2 ? 's' : ''}.` : `An open seat: ${detail.r.cands.length} candidates.`} {Math.round(k * 100)}% of the expected vote counted.</p>
        <div className="upn2-detail">
          <CandCards g={g} r={detail.r} res={detail.res} reveal={k} called={calledOf(detail, t) ? detail.winner : undefined} />
          <DistrictMap g={g} r={detail.r} res={detail.res} reveal={k} height={320} />
        </div>
      </>
    );
  }
  if (off === 'house') {
    const bySeat = new Map(list.filter((x) => x.r.seatId).map((x) => [x.r.seatId!, x]));
    const fill = (id: string) => {
      const x = bySeat.get(id);
      if (!x) return '#ececec';
      const k = revealOf(x, t);
      if (k <= 0 || !x.res) return '#d4d4d0';
      const col = wingColor(pty, leaderOf(x, t).c?.faction ?? '');
      return calledOf(x, t) ? col : mixHex('#ffffff', col, 0.5);
    };
    const key = ordered.filter(contested);
    const shown = show === 'key' ? key.slice(0, 8) : key;
    const hx = hover ? bySeat.get(hover.id) : undefined;
    return (
      <>
        <h2 className="tt-h1">{JUR.id === 'usst' ? 'Legislative' : 'House'} Primary Results: {pName(pty)}s</h2>
        <p className="tt-dek">
          {pName(pty)} voters {live ? 'are choosing' : 'chose'} their nominees in {list.length} district{list.length === 1 ? '' : 's'} tonight: {list.filter(contested).length} contested, {list.filter((x) => !contested(x)).length} unopposed.
          {' '}
          {list.filter((x) => x.r.cands.some((c) => c.inc) && calledOf(x, t) && x.winner && !x.r.cands.find((c) => c.id === x.winner)?.inc).length > 0 &&
            `${list.filter((x) => x.r.cands.some((c) => c.inc) && calledOf(x, t) && x.winner && !x.r.cands.find((c) => c.id === x.winner)?.inc).length} incumbent${list.length > 1 ? 's' : ''} defeated.`}
        </p>
        <div className="pn-top">
          <div className="pn-map">
            <div className="tt-k">Who leads each {pName(pty)} primary, by wing</div>
            <div className="pn-geo">
              <GeoMap fill={fill} opacity={() => 1} selected={sel ?? undefined} onSelect={(id) => id && bySeat.get(id) && setSel(bySeat.get(id)!.key)} onHover={(id, e) => setHover(id && e && bySeat.get(id) ? { id, x: e.x, y: e.y } : null)} overlay={hx && hover ? <div className="cty-tip" style={{ left: hover.x + 14, top: hover.y + 10 }}><b>{hx.label}</b>{leaderOf(hx, t).c && <div className="tiny">{leaderOf(hx, t).c!.name} {leaderOf(hx, t).pct.toFixed(1)}%</div>}</div> : null} />
            </div>
            <WingKey party={pty} />
          </div>
          <WingTally g={g} list={list} t={t} party={pty} />
        </div>
        <div className="pn-filter">
          <h3 className="pn-h">Key Primaries</h3>
          <span className="grow" />
          <div className="tt-seg">
            <button className={show === 'key' ? 'on' : ''} onClick={() => setShow('key')}>Key Races</button>
            <button className={show === 'all' ? 'on' : ''} onClick={() => setShow('all')}>All Contested ({key.length})</button>
          </div>
        </div>
        <div className="pn-grid">
          {shown.map((x) => (
            <div key={x.key} className="tt-seat">
              <h3>{x.label} {calledOf(x, t) && x.winner && <span className="upn2-callchip">CALLED</span>}</h3>
              <p className="tt-seat-dek">{x.r.cands.some((c) => c.inc) ? `Incumbent ${x.r.cands.find((c) => c.inc)!.name} faces ${x.r.cands.length - 1} challenger${x.r.cands.length > 2 ? 's' : ''}.` : `An open seat: ${x.r.cands.length} candidates.`} {Math.round(revealOf(x, t) * 100)}% in.</p>
              <CandCards g={g} r={x.r} res={x.res} reveal={revealOf(x, t)} called={calledOf(x, t) ? x.winner : undefined} compact />
              <button className="tt-detail" onClick={() => setSel(x.key)}>See detailed results ›</button>
            </div>
          ))}
        </div>
      </>
    );
  }
  if (off === 'president') {
    return (
      <>
        <h2 className="tt-h1">{pName(pty)} Presidential Primaries</h2>
        {list.map((x) => {
          const k = revealOf(x, t);
          const f = revealed(x.r, x.res, k);
          return (
            <div key={x.key} className="upn2-race">
              <p className="tt-dek">{(x.states ?? []).map((s) => US_STATE_NAMES[s] ?? s).join(', ')} vote tonight. {x.r.needed ? `${x.r.needed.toLocaleString('en-US')} delegates win the nomination.` : ''}</p>
              <div className="upn2-detail">
                <CandCards g={g} r={x.r} res={x.res} reveal={k} called={calledOf(x, t) ? x.winner : undefined} dels={calledOf(x, t) ? x.dels : undefined} />
                <PresPrimaryMap r={x.r} res={k > 0 ? { ...x.res!, by: Object.fromEntries(Object.entries(x.res?.by ?? {}).filter(([st]) => f.areas.has(st))) } : undefined} onlyStates={x.states} />
              </div>
            </div>
          );
        })}
      </>
    );
  }
  // the Senate and Governor primaries, each with its counties
  return (
    <>
      <h2 className="tt-h1">{off === 'senate' ? 'Senate' : 'Governor'} Primary Results: {pName(pty)}s</h2>
      <div className="ust-mapbar">
        <CountyModes mode={mode} setMode={setMode} hide={['shift']} />
      </div>
      {ordered.filter(contested).length === 0 && <p className="tt-dek">No contested {off === 'senate' ? 'Senate' : 'Governor'} primaries for the {pName(pty)}s tonight.</p>}
      {ordered.filter((x) => !contested(x)).length > 0 && (
        <p className="tt-dek upn2-unopp">
          <b>Unopposed:</b>{' '}
          {ordered
            .filter((x) => !contested(x))
            .map((x) => `${x.r.cands[0]?.name ?? '?'} (${x.label})`)
            .join(' · ')}
        </p>
      )}
      {ordered.filter(contested).map((x) => {
        const k = revealOf(x, t);
        return (
          <div key={x.key} className="upn2-race" id={`upr-${x.key}`}>
            <div className="ust-racepage-h">
              <h3>{x.label}</h3>
              <span className="tt-muted">{pName(x.r.party)} primary{x.runoffNight ? ' runoff' : ''}</span>
              <span style={{ flex: 1 }} />
              <span className="tt-muted">{Math.round(k * 100)}% in</span>
              {calledOf(x, t) && x.winner && <span className="upn2-callchip">CALLED</span>}
            </div>
            <div className="upn2-detail">
              <div>
                <CandCards g={g} r={x.r} res={x.res} reveal={k} called={calledOf(x, t) ? x.winner : undefined} />
                {x.r.runoff && !x.r.runoff.result && k >= 1 && <p className="tt-dek">No one passed the threshold: the top two meet in a runoff on {fmtDate(x.r.runoff.date)}.</p>}
                <PrimaryCountyTable g={g} it={x} reveal={k} />
              </div>
              <div style={{ height: 380 }}>
                <PrimaryCountyMap g={g} it={x} reveal={k} mode={mode} dark={false} />
              </div>
            </div>
          </div>
        );
      })}
      {focus && null}
    </>
  );
}
