// Election night in the United States beyond the House: the Senate races, the governors and the
// Electoral College, each on a map of the states, with the race board and the race cards the
// networks show. The statewide vote comes in with each state's House count (engine/usa.ts).
import { useState } from 'react';
import { UsCountyMap, CountyModes, CountyKey, CountyTable, type CountyMode } from '../ui/UsCountyMap';
import { UsCountyLive } from '../ui/UsCountyLive';
import { useSticky } from '../ui/useSticky';
import { GEO } from '../data/geo';
import { US_STATE, US_STATE_NAMES, DC } from '../data/us';
import { raceCount, electoralVotes, type UsRace } from '../engine/usa';
import { senateClassIn } from '../data/us';
import { Avatar } from '../ui/Avatar';
import { partyColor } from '../ui/common';
import { clock24 } from './ElectionNight';
import type { ElectionNight, GameState } from '../engine/types';

export type UsOffice = 'senate' | 'governor' | 'president';
const D = 'ALP';
const R = 'LIB';
const left = (r: UsRace) => (r.cands.IND && !r.cands[D] ? 'IND' : D);
const OFFICE_NAME: Record<UsOffice, string> = { senate: 'Senate', governor: 'Governors', president: 'President' };
const evOf = (st: string) => (st === 'DC' ? DC.ev : US_STATE[st]?.ev ?? 0);

function mix(a: string, b: string, k: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (!a.startsWith('#') || !b.startsWith('#')) return b;
  const x = p(a);
  const y = p(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}

/** The races of one office tonight, keyed by state (a state with a special and a regular Senate
 *  race shows the regular one on the map). */
export function racesOf(night: ElectionNight, office: UsOffice) {
  return (night.us?.races ?? []).filter((r) => r.office === office);
}

/** Senate seats each side holds tonight: those not up, plus the races called. */
export function senateTonight(g: GameState, night: ElectionNight) {
  const races = racesOf(night, 'senate');
  const up = new Set(races.flatMap((r) => Object.values(r.cands)));
  const notUp: Record<string, number> = {};
  const cls = senateClassIn(+night.date.slice(0, 4));
  for (const p of Object.values(g.people)) {
    if (!p.senate || p.alive === false || p.retired) continue;
    const inRace = races.some((r) => r.st === p.senate!.state && (r.special ? p.senate!.special === +night.date.slice(0, 4) : p.senate!.usClass === cls && p.senate!.special !== +night.date.slice(0, 4)));
    if (inRace || up.has(p.id)) continue;
    const k = p.party === 'IND' ? D : p.party;
    notUp[k] = (notUp[k] ?? 0) + 1;
  }
  const won: Record<string, number> = {};
  const lead: Record<string, number> = {};
  for (const r of races) {
    const c = raceCount(night, r);
    const k = (w: string) => (w === 'IND' ? D : w);
    if (r.calledAt && r.winner) won[k(r.winner)] = (won[k(r.winner)] ?? 0) + 1;
    else if (c.counted > 0) lead[k(c.winner)] = (lead[k(c.winner)] ?? 0) + 1;
  }
  return { notUp, won, lead, up: races.length };
}

export function governorsTonight(g: GameState, night: ElectionNight) {
  const races = racesOf(night, 'governor');
  const notUp: Record<string, number> = {};
  for (const [st, gv] of Object.entries(g.us?.governors ?? {})) if (!races.some((r) => r.st === st)) notUp[gv.party] = (notUp[gv.party] ?? 0) + 1;
  const won: Record<string, number> = {};
  const lead: Record<string, number> = {};
  for (const r of races) {
    const c = raceCount(night, r);
    if (r.calledAt && r.winner) won[r.winner] = (won[r.winner] ?? 0) + 1;
    else if (c.counted > 0) lead[c.winner] = (lead[c.winner] ?? 0) + 1;
  }
  return { notUp, won, lead, up: races.length };
}

export type UsMapView = 'states' | 'counties' | 'live';
/** The night's map of one office, three ways: the states, every county, or the Live Map of the
 *  counties on the streets, with the county map modes. */
export function UsNightMap({ g, night, office, theme, onOpen }: { g: GameState; night: ElectionNight; office: UsOffice; theme: 'light' | 'dark'; onOpen: (id: string) => void }) {
  const [view, setView] = useSticky<UsMapView>('us.mapView', 'states');
  const [mode, setMode] = useSticky<CountyMode>('us.countyMode', 'result');
  const races = racesOf(night, office);
  const dark = theme === 'dark';
  return (
    <>
      {view === 'states' ? (
        <UsStateMap g={g} night={night} office={office} theme={theme} onOpen={onOpen} />
      ) : view === 'counties' ? (
        <div className="us-map us-cmap">
          <UsCountyMap g={g} races={races} night={night} mode={mode} dark={dark} onState={(st) => { const r = races.find((x) => x.st === st); if (r) onOpen(r.id); }} />
        </div>
      ) : (
        <div className="us-map us-lmap">
          <UsCountyLive g={g} races={races} night={night} mode={mode} theme={dark ? 'dark' : 'light'} height={9999} />
        </div>
      )}
      <div className={`us-mapbar ${dark ? 'dark' : ''}`}>
        <div className="cty-modes" role="group" aria-label="Map">
          {(['states', 'counties', 'live'] as const).map((v) => (
            <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
              {v === 'states' ? 'States' : v === 'counties' ? 'Counties' : 'Live Map'}
            </button>
          ))}
        </div>
        {view !== 'states' && <CountyModes mode={mode} setMode={setMode} />}
        {view !== 'states' && <CountyKey g={g} mode={mode} dark={dark} />}
      </div>
    </>
  );
}

/** The map of the states for one office. */
export function UsStateMap({ g, night, office, theme, onOpen }: { g: GameState; night: ElectionNight; office: UsOffice; theme: 'light' | 'dark'; onOpen: (id: string) => void }) {
  const races = racesOf(night, office);
  const byState = new Map<string, UsRace>();
  for (const r of races) if (!byState.has(r.st) || !r.special) byState.set(r.st, r);
  const dark = theme === 'dark';
  const none = dark ? '#2d3834' : '#e3e7e5';
  const notUp = dark ? '#3c4743' : '#cdd3d0';
  const [hover, setHover] = useState<string | null>(null);
  const states = GEO.states ?? {};
  const fill = (st: string) => {
    const r = byState.get(st);
    if (!r) return office === 'senate' || office === 'governor' ? notUp : none;
    const c = raceCount(night, r);
    const closed = night.clock >= (st === 'DC' ? DC.close : US_STATE[st]?.close ?? 1200);
    if (!closed) return none;
    const col = partyColor(g, (r.calledAt ? r.winner : c.winner) === 'IND' ? 'IND' : r.calledAt ? r.winner : c.winner);
    if (r.calledAt) return col;
    if (c.counted <= 0) return mix(none, '#f2b632', 0.35);
    return mix(none, col, 0.38);
  };
  const hr = hover ? byState.get(hover) : undefined;
  return (
    <div className="us-map">
      <svg viewBox={`0 0 ${GEO.width} ${GEO.height}`} preserveAspectRatio="xMidYMid meet" className="us-map-svg">
        {Object.entries(states).map(([st, v]) => (
          <path
            key={st}
            d={v.d}
            fill={fill(st)}
            stroke={dark ? '#0d1512' : '#ffffff'}
            strokeWidth={1.4}
            vectorEffect="non-scaling-stroke"
            className={byState.has(st) ? 'us-st live' : 'us-st'}
            onPointerEnter={() => setHover(st)}
            onPointerLeave={() => setHover(null)}
            onClick={() => {
              const r = byState.get(st);
              if (r) onOpen(r.id);
            }}
          />
        ))}
        {Object.entries(states).map(([st, v]) => {
          const r = byState.get(st);
          const small = ['RI', 'DE', 'CT', 'NJ', 'MD', 'MA', 'NH', 'VT', 'HI'].includes(st);
          if (!r && office === 'president') return null;
          return (
            <text key={st + 't'} x={v.label[0]} y={v.label[1]} textAnchor="middle" dominantBaseline="middle" className={`us-st-lab ${small ? 'small' : ''}`} fill={r ? '#fff' : dark ? '#8d9a95' : '#7d8783'}>
              {st}
              {office === 'president' && <tspan x={v.label[0]} dy="1.1em">{evOf(st)}</tspan>}
            </text>
          );
        })}
        {office === 'president' && (
          // the District of Columbia, as a dot off the coast
          <g className="us-st live" onClick={() => byState.get('DC') && onOpen(byState.get('DC')!.id)}>
            <circle cx={1712} cy={505} r={14} fill={fill('DC')} stroke="#fff" strokeWidth={2} />
            <text x={1740} y={509} className="us-st-lab small" fill={dark ? '#cfd8d4' : '#333'}>
              DC 3
            </text>
          </g>
        )}
      </svg>
      {hr && (
        <div className="us-hover">
          <RaceMini g={g} night={night} r={hr} />
        </div>
      )}
    </div>
  );
}

function RaceMini({ g, night, r }: { g: GameState; night: ElectionNight; r: UsRace }) {
  const c = raceCount(night, r);
  return (
    <div className="us-mini">
      <div className="us-mini-h">
        <b>{US_STATE_NAMES[r.st] ?? r.st}</b> · {r.office === 'senate' ? `Senate${r.special ? ' (special)' : ''}` : r.office === 'governor' ? 'Governor' : `President · ${evOf(r.st)} electoral votes`}
      </div>
      {Object.entries(r.cands).map(([p, id]) => {
        const person = g.people[id];
        return (
          <div key={p} className="us-mini-row">
            <span className="sq" style={{ background: partyColor(g, p) }} />
            <span className="grow">{person ? `${person.first} ${person.last}` : p}</span>
            <b className="num">{c.counted > 0 ? `${(c.pct[p] ?? 0).toFixed(1)}%` : '—'}</b>
            {r.calledAt && r.winner === p && <span className="us-tick">✓</span>}
          </div>
        );
      })}
      <div className="tiny muted">{c.counted > 0 ? `${Math.round(c.counted * 100)}% of the expected vote counted` : 'No votes counted yet'}</div>
    </div>
  );
}

/** A race's full card: the network graphic with the candidates, their votes and the call. */
export function UsRaceCard({ g, night, id, onClose }: { g: GameState; night: ElectionNight; id: string; onClose: () => void }) {
  const r = (night.us?.races ?? []).find((x) => x.id === id);
  const [mode, setMode] = useSticky<CountyMode>('us.countyMode', 'result');
  const [cview, setCview] = useState<'map' | 'live' | 'table'>('map');
  if (!r) return null;
  const c = raceCount(night, r);
  const votes = Math.round((r.st === 'DC' ? 320000 : Object.entries(night.seats).filter(([sid]) => sid.startsWith(r.st.toLowerCase() + '-')).reduce((a, [, ns]) => a + ns.countedTotal, 0)) * (r.st === 'DC' ? c.counted : 1));
  const order = Object.keys(r.cands).sort((a, b) => (c.pct[b] ?? 0) - (c.pct[a] ?? 0));
  const inc = r.incParty;
  return (
    <div className="us-card-scrim" onClick={onClose}>
      <div className={`us-card ${r.st !== 'DC' ? 'wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <button className="us-card-x" onClick={onClose} aria-label="Close">
          ✕
        </button>
        <div className="us-card-h">
          <div>
            <span>{r.office === 'president' ? `PRESIDENT · ${evOf(r.st)} ELECTORAL VOTES` : r.office === 'senate' ? `U.S. SENATE${r.special ? ' · SPECIAL ELECTION' : ''}` : 'GOVERNOR'}</span>
            <b>{(US_STATE_NAMES[r.st] ?? r.st).toUpperCase()}</b>
          </div>
          <div className="us-card-cnt">
            <b className="num">{Math.round(c.counted * 100)}%</b>
            <span>EXPECTED VOTE IN</span>
          </div>
        </div>
        <i className="us-card-prog">
          <i style={{ width: `${Math.round(c.counted * 100)}%` }} />
        </i>
        <div className="us-card-body">
        <div className="us-card-rows">
        {order.map((p) => {
          const person = g.people[r.cands[p]];
          const col = partyColor(g, p);
          const won = r.calledAt && r.winner === p;
          return (
            <div key={p} className={`us-card-row ${won ? 'won' : ''}`} style={{ ['--pc' as string]: col }}>
              {person && <Avatar spec={person.avatar} party={col} size={58} rounded={0} />}
              <div className="us-card-name">
                <span>
                  {person?.first} <b>{person?.last}</b>
                  {inc && person && (r.office === 'president' ? person.office === 'Prime Minister' : person.senate || /Governor/.test(person.office ?? '')) && <em>INC</em>}
                </span>
                <small>{g.parties[p]?.name ?? p}</small>
              </div>
              <div className="us-card-pct">
                <b className="num">{c.counted > 0 ? (c.pct[p] ?? 0).toFixed(1) : '0.0'}%</b>
                <small className="num">{c.counted > 0 ? Math.round(((c.pct[p] ?? 0) / 100) * votes).toLocaleString('en-US') : '0'}</small>
              </div>
              {won && <span className="us-card-tick">✓</span>}
            </div>
          );
        })}
        </div>
        {r.st !== 'DC' && (
          <div className="us-card-cty">
            <div className="us-card-cbar">
              <div className="cty-modes" role="group" aria-label="County view">
                {(['map', 'live', 'table'] as const).map((v) => (
                  <button key={v} className={cview === v ? 'on' : ''} onClick={() => setCview(v)}>
                    {v === 'map' ? 'County Map' : v === 'live' ? 'Live Map' : 'Counties'}
                  </button>
                ))}
              </div>
              {cview !== 'table' && <CountyModes mode={mode} setMode={setMode} />}
            </div>
            {cview === 'map' ? (
              <UsCountyMap g={g} races={[r]} night={night} st={r.st} mode={mode} height={300} />
            ) : cview === 'live' ? (
              <UsCountyLive g={g} races={[r]} night={night} st={r.st} mode={mode} height={300} />
            ) : (
              <CountyTable g={g} r={r} night={night} limit={8} />
            )}
            {cview !== 'table' && <CountyKey g={g} mode={mode} dark={false} left={Object.keys(r.cands).find((p) => p !== 'LIB')} />}
          </div>
        )}
        </div>
        <div className="us-card-foot">
          {r.calledAt && r.winner ? (
            <span>
              <b style={{ color: partyColor(g, r.winner) }}>■</b> Projected winner at {clock24(r.calledAt)} ET{inc && r.winner !== (inc === 'IND' ? 'IND' : inc) && !(inc === 'IND' && r.winner === D) ? ' · FLIP' : ''}
            </span>
          ) : night.clock < (r.st === 'DC' ? DC.close : US_STATE[r.st]?.close ?? 1200) ? (
            <span>Polls close at {clock24(r.st === 'DC' ? DC.close : US_STATE[r.st]?.close ?? 1200)} ET</span>
          ) : (
            <span>{c.margin < 2 ? 'Too close to call' : 'Too early to call'}</span>
          )}
        </div>
      </div>
    </div>
  );
}

/** The race board beside the map: calls as they come, then the closest races still out. */
export function UsRaceBoard({ g, night, office, onOpen }: { g: GameState; night: ElectionNight; office: UsOffice; onOpen: (id: string) => void }) {
  const races = racesOf(night, office);
  const called = races.filter((r) => r.calledAt).sort((a, b) => b.calledAt! - a.calledAt!);
  const open = races
    .filter((r) => !r.calledAt)
    .map((r) => ({ r, c: raceCount(night, r) }))
    .sort((a, b) => (a.c.counted > 0 ? a.c.margin : 99) - (b.c.counted > 0 ? b.c.margin : 99));
  return (
    <>
      <aside className="en-panel en-left">
        <div className="en-ph">{OFFICE_NAME[office]} Calls</div>
        <div className="en-calls">
          {called.length === 0 && <div className="tiny muted">No {office === 'president' ? 'states' : 'races'} called yet.</div>}
          {called.map((r) => {
            const flip = r.incParty && r.winner !== r.incParty && !(r.incParty === 'IND' && r.winner === D) && office !== 'president';
            return (
              <button key={r.id} className={`en-call ${flip ? 'gain' : ''}`} onClick={() => onOpen(r.id)}>
                <span className="sq" style={{ background: partyColor(g, r.winner!) }} />
                <span className="grow">
                  {US_STATE_NAMES[r.st] ?? r.st}
                  {r.special ? ' (special)' : ''}: {g.parties[r.winner!]?.short ?? r.winner} {office === 'president' ? `win ${evOf(r.st)} electoral votes` : flip ? 'gain' : 'hold'}
                </span>
                <span className="tiny muted num">{clock24(r.calledAt!)}</span>
              </button>
            );
          })}
        </div>
      </aside>
      <aside className="en-panel en-right">
        <div className="en-ph">Races To Watch</div>
        <div className="en-calls">
          {open.slice(0, 24).map(({ r, c }) => (
            <button key={r.id} className="en-call" onClick={() => onOpen(r.id)}>
              <span className="sq" style={{ background: c.counted > 0 ? partyColor(g, c.winner) : '#9aa39f' }} />
              <span className="grow">
                {US_STATE_NAMES[r.st] ?? r.st}
                {office === 'president' ? ` (${evOf(r.st)})` : r.special ? ' (special)' : ''}
              </span>
              <span className="tiny num">{c.counted > 0 ? `${g.parties[c.winner]?.abbr ?? c.winner} +${c.margin.toFixed(1)} · ${Math.round(c.counted * 100)}%` : `Closes ${clock24(r.st === 'DC' ? DC.close : US_STATE[r.st]?.close ?? 1200)}`}</span>
            </button>
          ))}
        </div>
      </aside>
    </>
  );
}

/** The lower-third tally for an office: Senate control, governors, or the race to 270. */
export function UsTally({ g, night, office }: { g: GameState; night: ElectionNight; office: UsOffice }) {
  if (office === 'president') {
    const { won, lead } = electoralVotes(night);
    const d = won[D] ?? 0;
    const r = won[R] ?? 0;
    return (
      <div className="us-ev" aria-label="Electoral votes">
        <div className="us-ev-nums">
          <span style={{ background: partyColor(g, D) }}>
            <small>DEM</small>
            <b className="num">{d}</b>
          </span>
          <span className="us-ev-270">
            <b>270</b>
            <small>TO WIN</small>
          </span>
          <span style={{ background: partyColor(g, R) }}>
            <small>REP</small>
            <b className="num">{r}</b>
          </span>
        </div>
        <div className="us-ev-bar">
          <i style={{ width: `${(d / 538) * 100}%`, background: partyColor(g, D) }} />
          <i style={{ width: `${((lead[D] ?? 0) / 538) * 100}%`, background: partyColor(g, D), opacity: 0.4 }} />
          <i className="grow" />
          <i style={{ width: `${((lead[R] ?? 0) / 538) * 100}%`, background: partyColor(g, R), opacity: 0.4 }} />
          <i style={{ width: `${(r / 538) * 100}%`, background: partyColor(g, R) }} />
          <em />
        </div>
      </div>
    );
  }
  const t = office === 'senate' ? senateTonight(g, night) : governorsTonight(g, night);
  const tot = (p: string) => (t.notUp[p] ?? 0) + (t.won[p] ?? 0);
  return (
    <div className="en-tally" aria-label={`${OFFICE_NAME[office]} tally`}>
      <div className="en-tally-row">
        {[D, R].map((p) => (
          <div key={p} className="en-tally-cell" style={{ background: partyColor(g, p) }}>
            <span>{p === D ? 'DEM' : 'REP'}</span>
            <b className="num">{tot(p)}</b>
          </div>
        ))}
        <div className="en-tally-cell" style={{ background: '#7b8580' }}>
          <span>OUT</span>
          <b className="num">{t.up - (t.won[D] ?? 0) - (t.won[R] ?? 0)}</b>
        </div>
      </div>
      <div className="en-doubt">
        <span className="en-tgt">
          {office === 'senate' ? (
            <>
              Control <b className="num">51</b>
            </>
          ) : (
            <>
              <b className="num">{t.up}</b> up
            </>
          )}
        </span>
        <span>{office === 'senate' ? 'incl. independents' : 'governors'}</span>
      </div>
    </div>
  );
}

/** The office tabs for an American night. */
export function usOffices(night: ElectionNight): UsOffice[] {
  const out: UsOffice[] = [];
  if (racesOf(night, 'president').length) out.push('president');
  if (racesOf(night, 'senate').length) out.push('senate');
  if (racesOf(night, 'governor').length) out.push('governor');
  return out;
}

