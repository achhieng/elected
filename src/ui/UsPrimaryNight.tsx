// Primary night in America, shown the way the general election night is: as Elected TV coverage
// (the map in the middle, the calls and the races on the panels, the lower third and the clock) or
// as the Elected Times live results page. Every primary decided tonight is on it: each party's
// district primaries for the House (or, in a state game, the legislature), the Senate and Governor
// primaries with their counties, and the presidential contests with the delegates.
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { UsPrimaryCanvas } from './UsPrimaryCanvas';
import { UsPrimaryBallot, primaryBallotContests } from '../screens/BallotUsPrimary';
import { useStore } from '../store';
import { US_STATE_NAMES } from '../data/us';
import { closeNight, playerState, type UsPRace, type UsPResult } from '../engine/usPrimary';
import { seasonsOf } from '../engine/primaries';
import { fmtDate } from '../engine/setup';
import { JUR, US_STATE_CODE } from '../engine/jur';
import { US_LEGIS } from '../data/usState';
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
import type { GameState, Person } from '../engine/types';
import type { Party } from '../data/parties';
import { ResultsTable } from './TimesParts';
import type { TSeat } from './timesData';
import { randomAvatar } from '../engine/people';
import { Rng } from '../engine/rng';

type Off = 'house' | 'senate' | 'governor' | 'president';
export type NightItem = { key: string; r: UsPRace; res?: UsPResult; office: Off; st: string; label: string; states?: string[]; dels?: Record<string, number>; winner?: string; runoffNight?: boolean };
const D = 'ALP';
const R = 'LIB';
const pShort = (p: string) => (p === D ? 'DEM' : 'REP');
const pName = (p: string) => (p === D ? 'Democratic' : 'Republican');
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
    out.push({ key: r.id, r, res, office: r.office as Off, st: r.st, runoffNight, label: `${r.office === 'house' && r.name.startsWith(US_STATE_NAMES[r.st] ?? '\u0000') ? '' : `${US_STATE_NAMES[r.st] ?? r.st} `}${r.office === 'senate' ? `Senate${r.special ? ' (Special)' : ''}` : r.office === 'governor' ? 'Governor' : r.name}${runoffNight ? ' Runoff' : ''}`, winner: runoffNight ? r.runoff!.winner : r.runoff && !r.runoff.result ? undefined : r.winner });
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
export function timing(it: NightItem) {
  const start = it.office === 'president' ? 0.02 + h01(it.key) * 0.1 : 0.02 + h01(it.key) * 0.38;
  const len = it.office === 'house' ? 0.3 + h01('l' + it.key) * 0.25 : 0.45;
  const v = it.res ? Object.values(it.res.pct).sort((a, b) => b - a) : [];
  const m = (v[0] ?? 0) - (v[1] ?? 0);
  const callK = !it.winner ? 2 : m > 25 ? 0.05 : m > 12 ? 0.3 : m > 6 ? 0.6 : m > 2.5 ? 0.85 : 1;
  return { start, len, callAt: callK > 1 ? 9 : Math.min(1.0, start + len * callK) };
}
export const revealOf = (it: NightItem, t: number) => {
  const { start, len } = timing(it);
  return t >= 1.02 ? 1 : Math.max(0, Math.min(1, (t - start) / len));
};
export const calledOf = (it: NightItem, t: number) => t >= 1.02 || t >= timing(it).callAt;
export const clockText = (t: number) => {
  const minutes = 1200 + Math.round(Math.min(1, t) * 240);
  return `${((Math.floor(minutes / 60) + 11) % 12) + 1}:${String(minutes % 60).padStart(2, '0')} ${Math.floor(minutes / 60) % 24 >= 12 ? 'p.m.' : 'a.m.'}`;
};
export const leaderOf = (it: NightItem, t: number) => {
  const f = revealed(it.r, it.res, revealOf(it, t));
  const top = Object.entries(f.pct).sort((a, b) => b[1] - a[1]);
  const c = it.r.cands.find((x) => x.id === top[0]?.[0]);
  return { f, c, pct: top[0]?.[1] ?? 0, lead: (top[0]?.[1] ?? 0) - (top[1]?.[1] ?? 0) };
};
const lastName = (s: string) => s.split(' ').slice(-1)[0];
/** A state's lower chamber, shortly: House, Assembly, House of Delegates, Legislature. */
export const lowerShort = () => (US_STATE_CODE === 'NE' ? 'Legislature' : (US_LEGIS[US_STATE_CODE]?.lower ?? 'House').replace(/^House of Representatives$/, 'House').replace(/^State /, ''));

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
  // the prompt: each primary night is offered first (watch on TV, read the results page, or skip it)
  const [answered, setAnswered] = useState<string | null>(null);
  // the player's own primary ballot comes first, when their party votes in their state tonight
  const ballotDate = useMemo(() => { const st = g ? playerState(g) : ''; return items.find((x) => x.st === st && x.office !== 'president' && x.r.date)?.r.date ?? g?.usPrim?.night?.date ?? ''; }, [items]); // eslint-disable-line react-hooks/exhaustive-deps
  /** the day the polls were open (the week's own date is the Monday after) */
  const primaryDay = useMemo(() => { const ds = items.map((x) => (x.runoffNight ? x.r.runoff?.date : x.r.date)).filter((d): d is string => !!d && d <= (g?.usPrim?.night?.date ?? '9999')).sort(); return ds[ds.length - 1] ?? g?.usPrim?.night?.date ?? ''; }, [items]); // eslint-disable-line react-hooks/exhaustive-deps
  const ballot = useMemo(() => (g?.usPrim?.night ? primaryBallotContests(g, items, ballotDate) : []), [items, ballotDate]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = t < 1.02;
  useEffect(() => {
    if (!g?.usPrim?.night || !live || !speed) return;
    const h = window.setTimeout(() => setT((v) => Math.min(1.02, v + 0.0021 * speed)), TICK_MS);
    return () => window.clearTimeout(h);
  }, [t, speed, live, g?.usPrim?.night]);
  if (!g || !g.usPrim?.night || !items.length || !me) return null;
  const night = g.usPrim.night;
  const nightKey = `${night.date}|${night.title}`;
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
  const offLabel = (o: Off) => (o === 'house' ? (JUR.id === 'usst' ? lowerShort() : 'House') : o === 'senate' ? 'Senate' : o === 'governor' ? 'Governor' : 'President');
  const contested = (x: NightItem) => x.r.cands.filter((c) => !c.out).length > 1;
  const calls = items
    .filter((x) => x.winner && contested(x) && calledOf(x, t))
    .map((x) => ({ x, at: timing(x).callAt }))
    .sort((a, b) => b.at - a.at);
  const common = { g, items, list, ordered, focus, t, live, pty, off, setSel, sel, mode, setMode, theme };
  if (g.flags.pvoted !== nightKey && ballot.some((c) => c.cands.length > 1) && !g.flags.spectator)
    return <UsPrimaryBallot g={g} contests={ballot} date={ballotDate} nightKey={nightKey} onDone={() => undefined} />;
  if (answered !== nightKey) {
    const mineIt = items.find((x) => x.r.cands.some((c) => c.player));
    const big2 = items.filter((x) => x.office !== 'house' && contested(x));
    const nHouse = items.filter((x) => x.office === 'house' && contested(x)).length;
    const pres = items.filter((x) => x.office === 'president');
    return (
      <div className="scrim popup-scrim">
        <div className="watch-card" role="dialog" aria-modal="true" aria-labelledby="upn-title" data-noloc>
          <div className="watch-head" style={{ background: '#0a4fa8' }}>
            <LogoMark size={40} />
            <div>
              <div className="watch-kicker">Primary Election Night · {fmtDate(primaryDay)}</div>
              <h2 id="upn-title">{night.title.replace(/^Primary night:\s*/i, '')}</h2>
            </div>
          </div>
          <div className="watch-body">
            {mineIt && <p><b>Your own primary is counted tonight: {mineIt.label}.</b></p>}
            {pres.length > 0 && <p>The presidential primaries: {[...new Set(pres.flatMap((x) => x.states ?? []))].map((c) => US_STATE_NAMES[c] ?? c).join(', ')} ({pres.map((x) => (x.r.party === D ? 'Democrats' : 'Republicans')).join(' and ')}).</p>}
            {big2.filter((x) => x.office !== 'president').length > 0 && <p>Contested tonight: {big2.filter((x) => x.office !== 'president').slice(0, 8).map((x) => `${x.label} (${x.r.party === D ? 'D' : 'R'})`).join(', ')}{big2.filter((x) => x.office !== 'president').length > 8 ? ' and more' : ''}.</p>}
            {nHouse > 0 && <p className="small muted">{nHouse} contested {JUR.id === 'usst' ? 'legislative' : 'House'} primar{nHouse === 1 ? 'y' : 'ies'} as well.</p>}
            <p className="small muted">Watch the count on Elected TV, read it on the Elected Times results page, or skip the night: the results are kept in the archive either way.</p>
          </div>
          <div className="watch-foot ln-foot">
            <button className="btn" onClick={done}>Skip</button>
            <button className="btn" onClick={() => { setView('web'); setT(0); setAnswered(nightKey); }}>Read The Elected Times</button>
            <button className="btn primary" onClick={() => { setView('tv'); setT(0); setAnswered(nightKey); }} autoFocus>Watch On Elected TV</button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="upn2-root">
      <NightMusic />
      {view === 'tv' ? (
        <UsPrimaryCanvas
          g={g}
          title={`Primary Election Night · ${night.title.replace(/^Primary night:?\s*/i, '').replace(/\s*primary night$/i, '')} · ${fmtDate(primaryDay)}`}
          items={items} list={list} ordered={ordered} focus={focus} t={t} live={live} pty={pty} off={off}
          offices={offices} parties={parties} setOffice={setOffice} setParty={setParty} setSel={setSel}
          theme={theme} setTheme={setTheme} speed={speed} setSpeed={setSpeed} setT={setT}
          onWeb={() => setView('web')} done={done} offLabel={offLabel}
        />
      ) : (
        <div className="tt-screen tt-overlay pn-screen upn2-web">
          <div className="tt-closebar pn-bar">
            <div className="pn-jtabs" role="tablist" aria-label="Office" data-noloc>
              <span className="pn-jt-grp">
                <b>{night.title.replace(/primary night/i, 'Primary Election Night')}</b>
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
                <span className="tt-sec" data-noloc>PRIMARY ELECTIONS</span>
                <h1 className="tt-logo">The Elected Times</h1>
                <span className="tt-date">{fmtDate(primaryDay, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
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

/** Where a district's primary stands: no colour stands for a wing, only for the result. */
type NomState = 'wait' | 'lead' | 'inc' | 'new' | 'beat';
export function nomState(x: NightItem, t: number): NomState {
  if (revealOf(x, t) <= 0 || !x.res) return x.r.cands.filter((c) => !c.out).length < 2 ? (x.r.cands[0]?.inc ? 'inc' : 'new') : 'wait';
  if (!calledOf(x, t) || !x.winner) return 'lead';
  const inc = x.r.cands.find((c) => c.inc);
  return inc ? (x.winner === inc.id ? 'inc' : 'beat') : 'new';
}
export const nomFill = (pc: string, st: NomState, paper = '#ffffff') => (st === 'inc' ? pc : st === 'new' ? mixHex(paper, pc, 0.62) : st === 'beat' ? mixHex(pc, '#000000', 0.45) : st === 'lead' ? mixHex(paper, pc, 0.3) : '#d4d4d0');
function NomKey({ pc }: { pc: string }) {
  const items: [NomState, string][] = [['inc', 'Sitting member renominated'], ['new', 'New nominee'], ['beat', 'Sitting member beaten'], ['lead', 'Counting']];
  return (
    <div className="cty-key">
      {items.map(([k, label]) => (
        <span key={k} className="cty-steps"><i style={{ background: nomFill(pc, k) }} /> {label}</span>
      ))}
    </div>
  );
}

/** Tonight's nominations for one party: sitting members renominated, new nominees, sitting members beaten. */
function NomTally({ g, list, t, party }: { g: GameState; list: NightItem[]; t: number; party: string }) {
  const n: Record<NomState, number> = { wait: 0, lead: 0, inc: 0, new: 0, beat: 0 };
  for (const x of list) n[nomState(x, t)]++;
  const pc = partyColor(g, party);
  const total = list.length || 1;
  const rows: [NomState, string][] = [['inc', 'Sitting members renominated'], ['new', 'New nominees'], ['beat', 'Sitting members beaten'], ['lead', 'Still counting']];
  return (
    <div className="upn2-wings">
      <div className="en-ph">Nominations tonight</div>
      <div className="upn2-big"><b className="num" style={{ color: pc }}>{n.inc + n.new + n.beat}</b><span>of {list.length} decided</span></div>
      <div className="upn2-wbar">
        {(['inc', 'new', 'beat', 'lead'] as NomState[]).map((k) => <i key={k} style={{ width: `${(n[k] / total) * 100}%`, background: nomFill(pc, k) }} />)}
      </div>
      {rows.map(([k, label]) => (
        <div key={k} className="upn2-wrow">
          <i style={{ background: nomFill(pc, k) }} />
          <span className="grow">{label}</span>
          <b className="num">{k === 'lead' ? n.lead + n.wait : n[k]}</b>
        </div>
      ))}
      <div className="tiny muted">{list.filter((x) => x.r.cands.filter((c) => !c.out).length > 1).length} contested, {list.filter((x) => x.r.cands.filter((c) => !c.out).length < 2).length} unopposed</div>
    </div>
  );
}

/** A primary's result as the Elected Times prints every result: the standard table, one row a candidate,
 *  each in their own shade of the party's colour. */
function PrimResults({ g, x, t, live, compact }: { g: GameState; x: NightItem; t: number; live: boolean; compact?: boolean }) {
  const k = revealOf(x, t);
  const f = revealed(x.r, x.res, k);
  const done = calledOf(x, t) && !!x.winner;
  const { g2, seat } = useMemo(() => {
    const parties: Record<string, Party> = { ...g.parties };
    const people: Record<string, Person> = { ...g.people };
    const any = x.r.cands.some((c) => c.inc);
    for (const c of x.r.cands) {
      parties[c.id] = { id: c.id, name: c.inc ? 'Incumbent' : any ? 'Challenger' : 'Candidate', short: c.inc ? 'Incumbent' : any ? 'Challenger' : 'Candidate', color: c.color, custom: true, abbr: lastName(c.name).slice(0, 3).toUpperCase(), bloc: 'other', factions: [] } as unknown as Party;
      if (!people[c.id]) {
        const known = c.player ? g.people[g.player.personId] : Object.values(g.people).find((p) => `${p.first} ${p.last}` === c.name);
        const [first, ...rest] = c.name.split(' ');
        people[c.id] = known ? { ...known, id: c.id } : ({ id: c.id, first, last: rest.join(' '), avatar: randomAvatar(new Rng(h01(c.id) * 1e9), 'Male', 50), party: x.r.party, history: [], alive: true } as unknown as Person);
      }
    }
    const cands = x.r.cands
      .filter((c) => !c.out || f.pct[c.id] !== undefined)
      .map((c) => ({ party: c.id, personId: c.id, votes: Math.round(f.votes[c.id] ?? 0), pct: k > 0 ? f.pct[c.id] ?? 0 : 0 }))
      .sort((a, b) => b.pct - a.pct);
    const inc = x.r.cands.find((c) => c.inc);
    const seat = { id: x.key, name: x.label, area: x.st, status: k <= 0 ? 'awaiting' : done ? 'called' : 'leading', pctIn: k * 100, winner: done ? x.winner : cands[0]?.party, prev: inc?.id ?? '', flip: false, cands, tcp: [], lead: cands.length > 1 ? (cands[0].pct - cands[1].pct) / 2 : 50, member: inc?.id, votesCounted: cands.reduce((a, c) => a + c.votes, 0), votesExpected: x.res?.turnout ?? 0, enrolment: 0 } as unknown as TSeat;
    return { g2: { ...g, parties, people } as GameState, seat };
  }, [x.key, Math.round(t * 250), done]); // eslint-disable-line react-hooks/exhaustive-deps
  return <ResultsTable g={g2} s={seat} live={live} all compact={compact} />;
}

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
          <PrimResults g={g} x={detail} t={t} live={live} />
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
      return nomFill(partyColor(g, pty), nomState(x, t));
    };
    const key = ordered.filter(contested);
    const shown = show === 'key' ? key.slice(0, 8) : key;
    const hx = hover ? bySeat.get(hover.id) : undefined;
    return (
      <>
        <h2 className="tt-h1">{JUR.id === 'usst' ? `${US_STATE_NAMES[US_STATE_CODE] ?? ''} ${lowerShort()}` : 'U.S. House'} {pName(pty)} Primary Election Results</h2>
        <p className="tt-dek">
          {pName(pty)} voters {live ? 'are choosing' : 'chose'} their nominees in {list.length} district{list.length === 1 ? '' : 's'} tonight: {list.filter(contested).length} contested, {list.filter((x) => !contested(x)).length} unopposed.
          {' '}
          {list.filter((x) => x.r.cands.some((c) => c.inc) && calledOf(x, t) && x.winner && !x.r.cands.find((c) => c.id === x.winner)?.inc).length > 0 &&
            `${list.filter((x) => x.r.cands.some((c) => c.inc) && calledOf(x, t) && x.winner && !x.r.cands.find((c) => c.id === x.winner)?.inc).length} incumbent${list.length > 1 ? 's' : ''} defeated.`}
        </p>
        <div className="pn-top">
          <div className="pn-map">
            <div className="tt-k">Each {pName(pty)} primary tonight</div>
            <div className="pn-geo">
              <GeoMap fill={fill} opacity={() => 1} selected={sel ?? undefined} onSelect={(id) => id && bySeat.get(id) && setSel(bySeat.get(id)!.key)} onHover={(id, e) => setHover(id && e && bySeat.get(id) ? { id, x: e.x, y: e.y } : null)} overlay={hx && hover ? <div className="cty-tip" style={{ left: hover.x + 14, top: hover.y + 10 }}><b>{hx.label}</b>{leaderOf(hx, t).c && <div className="tiny">{leaderOf(hx, t).c!.name} {leaderOf(hx, t).pct.toFixed(1)}%</div>}</div> : null} />
            </div>
            <NomKey pc={partyColor(g, pty)} />
          </div>
          <NomTally g={g} list={list} t={t} party={pty} />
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
              <PrimResults g={g} x={x} t={t} live={live} compact />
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
        <h2 className="tt-h1" data-noloc>{pName(pty)} Presidential Primary Election Results</h2>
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
      <h2 className="tt-h1" data-noloc>{pName(pty)} Primary Election Results: {off === 'senate' ? 'U.S. Senate' : 'Governor'}</h2>
      <div className="ust-mapbar">
        <CountyModes mode={mode} setMode={setMode} hide={['shift']} />
      </div>
      {ordered.filter(contested).length === 0 && <p className="tt-dek">No contested {pName(pty)} primaries for {off === 'senate' ? 'the Senate' : 'Governor'} tonight.</p>}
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
              <span className="tt-muted">{pName(x.r.party)} Primary{x.runoffNight ? ' Runoff' : ''}</span>
              <span style={{ flex: 1 }} />
              <span className="tt-muted">{Math.round(k * 100)}% in</span>
              {calledOf(x, t) && x.winner && <span className="upn2-callchip">CALLED</span>}
            </div>
            <div className="upn2-detail">
              <div>
                <PrimResults g={g} x={x} t={t} live={live} />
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
