// The Elected Times in an American year: the statewide races on their own pages (the Senate, the
// governors and, every four years, the presidency), live on election night or from the archive.
import { useState } from 'react';
import { GEO } from '../data/geo';
import { US_STATE, US_STATE_NAMES, DC } from '../data/us';
import { raceCount, type UsRace, type UsYear } from '../engine/usa';
import { senateTonight, governorsTonight, type UsOffice } from '../screens/UsNight';
import { UsCountyMap, CountyModes, CountyKey, CountyTable, type CountyMode } from './UsCountyMap';
import { UsCountyLive } from './UsCountyLive';
import { useSticky } from './useSticky';
import { Avatar } from './Avatar';
import { partyColor } from './common';
import { clock24 } from '../screens/ElectionNight';
import type { ElectionNight, GameState } from '../engine/types';

const D = 'ALP';
const R = 'LIB';
const evOf = (st: string) => (st === 'DC' ? DC.ev : US_STATE[st]?.ev ?? 0);
const closeOf = (st: string) => (st === 'DC' ? DC.close : US_STATE[st]?.close ?? 1200);
export const US_OFFICE_TITLE: Record<UsOffice, string> = { senate: 'Senate', governor: 'Governors', president: 'President' };

/** A race's figures: live from the night's count, or as decided (the archive). */
function figures(night: ElectionNight | undefined, r: UsRace) {
  if (night) {
    const c = raceCount(night, r);
    const closed = night.clock >= closeOf(r.st);
    return { pct: c.pct, counted: c.counted, leader: c.winner, called: !!r.calledAt, winner: r.calledAt ? r.winner : undefined, closed };
  }
  const pct = r.pct ?? {};
  return { pct, counted: 1, leader: r.winner ?? D, called: true, winner: r.winner, closed: true };
}

function mix(a: string, b: string, k: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (!a.startsWith('#') || !b.startsWith('#')) return b;
  const x = p(a);
  const y = p(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}

/** The web page for one office. */
export function UsWebRaces({ g, office, night, year }: { g: GameState; office: UsOffice; night?: ElectionNight; year: UsYear }) {
  const races = year.races.filter((r) => r.office === office);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'called' | 'close' | 'flips'>('all');
  const [view, setView] = useSticky<'states' | 'counties' | 'live'>('ust.mapView', 'states');
  const [mode, setMode] = useSticky<CountyMode>('us.countyMode', 'result');
  const byState = new Map<string, UsRace>();
  for (const r of races) if (!byState.has(r.st) || !r.special) byState.set(r.st, r);
  const fill = (st: string) => {
    const r = byState.get(st);
    if (!r) return office === 'president' ? '#eeeeee' : '#d9d9d9';
    const f = figures(night, r);
    if (!f.closed) return '#f1f1f1';
    const who = f.winner ?? f.leader;
    const col = partyColor(g, who === 'IND' ? 'IND' : who);
    if (f.winner) return col;
    if (f.counted <= 0) return '#f7e7b7';
    return mix('#ffffff', col, 0.4);
  };
  // the headline numbers
  let tally: { label: string; d: number; r: number; dl?: number; rl?: number; need: number; total: number };
  if (office === 'president') {
    let d = 0;
    let r = 0;
    let dl = 0;
    let rl = 0;
    for (const x of races) {
      const f = figures(night, x);
      if (f.winner === D) d += evOf(x.st);
      else if (f.winner === R) r += evOf(x.st);
      else if (f.counted > 0) (f.leader === D ? (dl += evOf(x.st)) : (rl += evOf(x.st)));
    }
    tally = { label: 'electoral votes', d, r, dl, rl, need: 270, total: 538 };
  } else if (night) {
    const t = office === 'senate' ? senateTonight(g, night) : governorsTonight(g, night);
    tally = { label: office === 'senate' ? 'seats' : 'governors', d: (t.notUp[D] ?? 0) + (t.won[D] ?? 0), r: (t.notUp[R] ?? 0) + (t.won[R] ?? 0), dl: t.lead[D] ?? 0, rl: t.lead[R] ?? 0, need: office === 'senate' ? 51 : 26, total: office === 'senate' ? 100 : 50 };
  } else {
    const won: Record<string, number> = {};
    for (const x of races) if (x.winner) won[x.winner === 'IND' ? D : x.winner] = (won[x.winner === 'IND' ? D : x.winner] ?? 0) + 1;
    tally = { label: 'races won', d: won[D] ?? 0, r: won[R] ?? 0, need: Math.floor(races.length / 2) + 1, total: races.length };
  }
  const called = races.filter((r) => figures(night, r).winner).length;
  const flipOf = (r: UsRace) => {
    const f = figures(night, r);
    if (!f.winner || !r.incParty || office === 'president') return false;
    return f.winner !== r.incParty && !(r.incParty === 'IND' && f.winner === D);
  };
  const list = races
    .filter((r) => {
      const f = figures(night, r);
      if (filter === 'called') return !!f.winner;
      if (filter === 'flips') return flipOf(r);
      if (filter === 'close') {
        const v = Object.values(f.pct).sort((a, b) => b - a);
        return f.counted > 0 && (v[0] ?? 0) - (v[1] ?? 0) < 6;
      }
      return true;
    })
    .sort((a, b) => (US_STATE_NAMES[a.st] ?? a.st).localeCompare(US_STATE_NAMES[b.st] ?? b.st));
  const sideW = (n: number) => `${(n / tally.total) * 100}%`;
  return (
    <section className="ust">
      <h2 className="tt-h1">{office === 'president' ? `Presidential Election Results ${year.year}` : office === 'senate' ? `Senate Election Results ${year.year}` : `Governor Election Results ${year.year}`}</h2>
      <p className="ust-dek">
        {office === 'president'
          ? `The Electoral College: 538 electors, 270 to win. ${called} of ${races.length} contests called.`
          : office === 'senate'
            ? `${races.length} Senate seats on the ballot${races.some((r) => r.special) ? ', including special elections' : ''}. 51 seats control the chamber (the Vice President breaks a 50–50 tie). ${called} called.`
            : `${races.length} governorships on the ballot. ${called} called.`}
      </p>
      <div className="ust-tally">
        <div className="ust-tally-nums">
          <span style={{ color: partyColor(g, D) }}>
            <b className="num">{tally.d}</b> Democrats
          </span>
          <span className="ust-need">
            <b className="num">{tally.need}</b> {office === 'president' ? 'to win' : office === 'senate' ? 'for control' : 'for a majority'}
          </span>
          <span style={{ color: partyColor(g, R) }}>
            Republicans <b className="num">{tally.r}</b>
          </span>
        </div>
        <div className="ust-bar">
          <i style={{ width: sideW(tally.d), background: partyColor(g, D) }} />
          <i style={{ width: sideW(tally.dl ?? 0), background: partyColor(g, D), opacity: 0.35 }} />
          <i className="grow" />
          <i style={{ width: sideW(tally.rl ?? 0), background: partyColor(g, R), opacity: 0.35 }} />
          <i style={{ width: sideW(tally.r), background: partyColor(g, R) }} />
          <em style={{ left: `${(tally.need / tally.total) * 100}%` }} />
        </div>
        <small className="tt-muted">
          {office === 'senate' ? 'Includes the senators not up this year. Independents who caucus with the Democrats count with them.' : office === 'governor' ? 'Includes the governors not up this year.' : 'Pale: leading, not yet called.'}
        </small>
      </div>
      <div className="ust-mapbar">
        <div className="cty-modes" role="group" aria-label="Map">
          {(['states', 'counties', 'live'] as const).map((v) => (
            <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
              {v === 'states' ? 'States' : v === 'counties' ? 'Counties' : 'Live Map'}
            </button>
          ))}
        </div>
        {view !== 'states' && <CountyModes mode={mode} setMode={setMode} />}
        {view !== 'states' && <CountyKey g={g} mode={mode} dark={false} />}
      </div>
      {view === 'counties' && (
        <div className="ust-cmap">
          <UsCountyMap g={g} races={races} night={night} mode={mode} onState={(st) => byState.get(st) && setOpen(byState.get(st)!.id)} />
        </div>
      )}
      {view === 'live' && <UsCountyLive g={g} races={races} night={night} mode={mode} height={480} />}
      {view === 'states' && <div className="ust-map">
        <svg viewBox={`0 0 ${GEO.width} ${GEO.height}`} preserveAspectRatio="xMidYMid meet">
          {Object.entries(GEO.states ?? {}).map(([st, v]) => (
            <path key={st} d={v.d} fill={fill(st)} stroke="#fff" strokeWidth={1.2} vectorEffect="non-scaling-stroke" className={byState.has(st) ? 'ust-st live' : 'ust-st'} onClick={() => byState.get(st) && setOpen(byState.get(st)!.id)} />
          ))}
          {Object.entries(GEO.states ?? {}).map(([st, v]) => (
            <text key={st + 't'} x={v.label[0]} y={v.label[1]} textAnchor="middle" dominantBaseline="middle" className="ust-lab" fill={byState.has(st) && figures(night, byState.get(st)!).closed ? '#fff' : '#777'}>
              {st}
              {office === 'president' && <tspan x={v.label[0]} dy="1.1em">{evOf(st)}</tspan>}
            </text>
          ))}
        </svg>
        <div className="ust-key">
          <span><i style={{ background: partyColor(g, D) }} /> Democrat</span>
          <span><i style={{ background: partyColor(g, R) }} /> Republican</span>
          <span><i style={{ background: mix('#ffffff', partyColor(g, D), 0.4) }} /> Leading</span>
          {office !== 'president' && <span><i style={{ background: '#d9d9d9' }} /> No race</span>}
        </div>
      </div>}
      {open && races.find((x) => x.id === open) && <UsRacePage g={g} r={races.find((x) => x.id === open)!} night={night} onClose={() => setOpen(null)} />}
      <div className="ust-filters" role="group">
        {(['all', 'called', 'close', 'flips'] as const).map((f) => (
          <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All races' : f === 'called' ? 'Called' : f === 'close' ? 'Close races' : office === 'president' ? 'Flipped states' : 'Flips'}
          </button>
        ))}
      </div>
      <div className="ust-grid">
        {list.map((r) => {
          const f = figures(night, r);
          const order = Object.keys(r.cands).sort((a, b) => (f.pct[b] ?? 0) - (f.pct[a] ?? 0));
          const flip = flipOf(r);
          return (
            <button key={r.id} className="ust-race" onClick={() => { setOpen(r.id); document.querySelector('.ust-racepage')?.scrollIntoView({ block: 'nearest' }); }}>
              <div className="ust-race-h">
                <b>{US_STATE_NAMES[r.st] ?? r.st}</b>
                <span>{office === 'president' ? `${evOf(r.st)} electoral votes` : r.special ? 'Special election' : office === 'senate' ? `Class ${r.cls}` : 'Governor'}</span>
                {flip && <em className="ust-flip" style={{ background: partyColor(g, f.winner!) }}>FLIP</em>}
              </div>
              {order.map((p) => {
                const person = g.people[r.cands[p]];
                const col = partyColor(g, p);
                const won = f.winner === p;
                return (
                  <div key={p} className={`ust-cand ${won ? 'won' : ''}`}>
                    <span className="ust-av">{person && <Avatar spec={person.avatar} party={col} size={30} rounded="circle" />}</span>
                    <span className="ust-nm">
                      {person ? `${person.first} ${person.last}` : g.parties[p]?.short ?? p}
                      <small style={{ color: col }}>{g.parties[p]?.short ?? p}{r.incParty === p && person && (r.office === 'president' ? person.office === 'Prime Minister' : !!person.senate || /Governor/.test(person.office ?? '')) ? ' · Incumbent' : ''}</small>
                    </span>
                    <b className="num">{f.closed && f.counted > 0 ? `${(f.pct[p] ?? 0).toFixed(1)}%` : '—'}</b>
                    {won ? <span className="ust-tick" style={{ background: col }}>✓</span> : <span className="ust-tick none" />}
                    <i className="ust-cbar" style={{ width: `${f.closed && f.counted > 0 ? f.pct[p] ?? 0 : 0}%`, background: col }} />
                  </div>
                );
              })}
              <div className="ust-race-f tt-muted">
                {!f.closed ? `Polls close ${clock24(closeOf(r.st))} ET` : f.winner ? (night && r.calledAt ? `Called ${clock24(r.calledAt)} ET · ${Math.round(f.counted * 100)}% in` : 'Final') : f.counted > 0 ? `${Math.round(f.counted * 100)}% in · too ${Object.values(f.pct).sort((a, b) => b - a).reduce((a, v, i) => (i === 0 ? v : i === 1 ? a - v : a), 0) < 2 ? 'close' : 'early'} to call` : 'Awaiting results'}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** One race's page: the candidates, then the counties on a map, on the Live Map, or in a table. */
function UsRacePage({ g, r, night, onClose }: { g: GameState; r: UsRace; night?: ElectionNight; onClose: () => void }) {
  const f = figures(night, r);
  const [mode, setMode] = useSticky<CountyMode>('us.countyMode', 'result');
  const [cv, setCv] = useState<'map' | 'live' | 'table'>('map');
  const order = Object.keys(r.cands).sort((a, b) => (f.pct[b] ?? 0) - (f.pct[a] ?? 0));
  return (
    <div className="ust-racepage">
      <div className="ust-racepage-h">
        <h3>{US_STATE_NAMES[r.st] ?? r.st}</h3>
        <span className="tt-muted">{r.office === 'president' ? `President · ${evOf(r.st)} electoral votes` : r.office === 'senate' ? `U.S. Senate${r.special ? ' · Special Election' : ''}` : 'Governor'}</span>
        <span className="grow" style={{ flex: 1 }} />
        <span className="tt-muted">{f.counted >= 1 ? 'All votes counted' : `${Math.round(f.counted * 100)}% of the expected vote in`}</span>
        <button className="tt-btn" onClick={onClose}>Close ✕</button>
      </div>
      <div className="ust-racepage-grid">
        <div>
          {order.map((p) => {
            const person = g.people[r.cands[p]];
            const col = partyColor(g, p);
            const won = f.winner === p;
            return (
              <div key={p} className={`ust-cand big ${won ? 'won' : ''}`}>
                <span className="ust-av">{person && <Avatar spec={person.avatar} party={col} size={44} rounded="circle" />}</span>
                <span className="ust-nm">
                  {person ? `${person.first} ${person.last}` : g.parties[p]?.short ?? p}
                  <small style={{ color: col }}>{g.parties[p]?.name ?? p}</small>
                </span>
                <b className="num">{f.closed && f.counted > 0 ? `${(f.pct[p] ?? 0).toFixed(1)}%` : '—'}</b>
                {won ? <span className="ust-tick" style={{ background: col }}>✓</span> : <span className="ust-tick none" />}
                <i className="ust-cbar" style={{ width: `${f.closed && f.counted > 0 ? f.pct[p] ?? 0 : 0}%`, background: col }} />
              </div>
            );
          })}
          {r.st !== 'DC' && <CountyTable g={g} r={r} night={night} limit={10} />}
        </div>
        {r.st !== 'DC' && (
          <div>
            <div className="ust-mapbar">
              <div className="cty-modes" role="group" aria-label="County view">
                {(['map', 'live'] as const).map((v) => (
                  <button key={v} className={cv === v ? 'on' : ''} onClick={() => setCv(v)}>
                    {v === 'map' ? 'County Map' : 'Live Map'}
                  </button>
                ))}
              </div>
              <CountyModes mode={mode} setMode={setMode} />
            </div>
            {cv === 'map' ? (
              <div style={{ height: 380 }}>
                <UsCountyMap g={g} races={[r]} night={night} st={r.st} mode={mode} />
              </div>
            ) : (
              <UsCountyLive g={g} races={[r]} night={night} st={r.st} mode={mode} height={380} />
            )}
            <CountyKey g={g} mode={mode} dark={false} left={Object.keys(r.cands).find((p) => p !== 'LIB')} />
          </div>
        )}
      </div>
    </div>
  );
}
