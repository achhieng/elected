// The campaign trail on the main map (America). The Campaign map mode opens the country or a state
// county by county; a dock beside it is the campaign: where the race stands, what the trail is worth,
// the stops that can be made in the county picked, the party's ticket in the state to endorse and
// share a stage with, and the diary of both sides' moves. The engine is engine/usTrail.ts.
import { useMemo, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { withRng } from '../engine/helpers';
import { fmtDate } from '../engine/setup';
import { JUR } from '../engine/jur';
import { SEAT_BY_ID } from '../engine/model';
import { US_STATE, US_STATE_NAMES, DC } from '../data/us';
import { COUNTIES_BY_STATE, STATE_D24, countyWord, type County } from '../data/usCounties';
import { myPRace, shares } from '../engine/usPrimary';
import { raceOutlook, stateHouseNow } from '../engine/usa';
import { countyShares } from '../engine/usCounty';
import {
  JOINT_ACTS, TRAIL_ACTS, clout, countyEdge, countyOf, countyShort, evOf, leanFor, rivalName, stateEdge, stateVotes, ticket, trailBlock, trailCost, trailDo, trailEndorse, trailEndorseAll,
  trailHome, trailJoint, trailRun, trailStates, trailView, type JointAct, type StateEdge, type TicketRow, type TrailAct, type TrailRun,
} from '../engine/usTrail';
import { UsCanvasMap, type HoverAt } from './UsBase';
import { countyName, cap } from './UsHover';
import { mixHex } from './UsCountyMap';
import { partyColor } from './common';
import { useSticky } from './useSticky';
import type { GameState } from '../engine/types';
import type { Rng } from '../engine/rng';

type Mode = 'outlook' | 'edge' | 'ground' | 'buzz' | 'foe' | 'lean' | 'votes';
const MODE_NAME: Record<Mode, string> = { outlook: 'Outlook', edge: 'Campaign', ground: 'Organisation', buzz: 'Enthusiasm', foe: 'Other Side', lean: '2024', votes: 'Votes' };
const MODE_TIP: Record<Mode, string> = {
  outlook: 'Where the race would finish today, with your campaign counted in.',
  edge: 'What your campaign is worth in each place, less what the other side has built there.',
  ground: 'Your organisation on the ground: canvasses and field offices. It stays once built.',
  buzz: 'Enthusiasm from rallies and stops. It fades week by week.',
  foe: 'Where the other side has been working.',
  lean: 'How each place voted for President in 2024.',
  votes: 'Where the votes are.',
};
type Tab = 'stops' | 'ticket' | 'diary';
const D = 'ALP';
const R = 'LIB';
const BLANK = '#d6d2ca';
const money = (n: number) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M` : Math.abs(n) >= 1e3 ? `$${Math.round(n / 1e3)}k` : `$${Math.round(n)}`);
const pts = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`;
const officeName = (r: TrailRun) => (r.office === 'president' ? 'President' : r.office === 'senate' ? 'U.S. Senate' : 'Governor');
const leanText = (d24: number) => (d24 >= 50 ? `D +${(d24 * 2 - 100).toFixed(1)}` : `R +${(100 - d24 * 2).toFixed(1)}`);
const d24Of = (st: string) => (st === 'DC' ? DC.dem24 : STATE_D24[st] ?? US_STATE[st]?.dem24 ?? 50);

function Meter({ v, col, label }: { v: number; col: string; label: string }) {
  return (
    <span className="ct-meter" data-tip={`${label}: ${Math.round(v)} of 100`}>
      <i style={{ width: `${Math.max(0, Math.min(100, v))}%`, background: col }} />
    </span>
  );
}

export function CampaignTrail() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const openWiki = useStore((s) => s.openWiki);
  const me = g.people[g.player.personId];
  const party = me.party;
  const major = party === D || party === R;
  const other = party === R ? D : R;
  const myCol = partyColor(g, major ? party : D);
  const foeCol = partyColor(g, other);
  const run = trailRun(g);
  const t = trailView(g);
  const states = useMemo(() => trailStates(g), [g.settings.jurisdiction]); // eslint-disable-line react-hooks/exhaustive-deps
  const national = states.length > 1;
  const [st, setSt] = useState<string | null>(() => (national && run?.st === 'US' ? null : trailHome(g)));
  const [fips, setFips] = useState<string | null>(null);
  const [tab, setTab] = useSticky<Tab>('trailTab', 'stops');
  const [modeRaw, setMode] = useSticky<Mode>('trailMode', 'edge');
  const [layer, setLayer] = useState<'counties' | 'districts'>('counties');
  const [hover, setHover] = useState<HoverAt | null>(null);
  const [guest, setGuest] = useState('');
  const general = run?.phase === 'general';
  const mode: Mode = modeRaw === 'outlook' && !general ? 'edge' : modeRaw;
  const sign = party === R ? -1 : 1;
  const go = (fn: (d: GameState, rng: Rng) => string) => {
    let out = '';
    act((d) => {
      out = withRng(d, (rng) => fn(d, rng));
    });
    if (out) toast(out);
  };

  // ------------------------------------------------------------ the numbers behind the map
  const primary = run?.phase === 'primary';
  const edges = useMemo(() => {
    const out: Record<string, StateEdge> = {};
    for (const code of st ? [st] : states) out[code] = stateEdge(g, code, primary);
    return out;
  }, [g.usTrail, st, states, primary, party]); // eslint-disable-line react-hooks/exhaustive-deps
  /** November as it stands: each state's Democratic share with the campaign counted in (general elections) */
  const houseNow = useMemo(() => {
    if (!run || !general) return null;
    return Object.fromEntries((run.st === 'US' ? states : [run.st]).map((code) => [code, code === 'DC' ? 50 : stateHouseNow(g, code)]));
  }, [g.date, run?.st, general]); // eslint-disable-line react-hooks/exhaustive-deps
  const outlook = useMemo(() => {
    if (!run || !general || !houseNow) return null;
    const list = run.st === 'US' ? states : [run.st];
    const dem: Record<string, number> = {};
    for (const code of list) dem[code] = Math.max(3, Math.min(97, raceOutlook(g, run.office, code, run.year, houseNow[code] ?? 50, run.special) + sign * stateEdge(g, code).edge));
    let ev: Record<string, number> | undefined;
    if (run.st === 'US') {
      ev = { [D]: 0, [R]: 0 };
      for (const code of list) ev[dem[code] >= 50 ? D : R] += evOf(code);
    }
    return { dem, ev };
  }, [houseNow, g.usTrail, run?.st, run?.office, general]); // eslint-disable-line react-hooks/exhaustive-deps
  const countyOutlook = useMemo(() => {
    if (!outlook || !st || outlook.dem[st] === undefined) return null;
    const sh = countyShares(st, outlook.dem[st], 'trail' + st);
    const loc = edges[st]?.local ?? {};
    return Object.fromEntries(Object.entries(sh).map(([f, v]) => [f, Math.max(1, Math.min(99, v + sign * (loc[f] ?? 0)))]));
  }, [outlook, st, edges]); // eslint-disable-line react-hooks/exhaustive-deps
  const pr = primary ? myPRace(g) : undefined;
  const prShares = useMemo(() => (pr ? shares(g, pr) : undefined), [pr, g.usTrail, g.date]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ colours
  const two = (dem: number) => mixHex(BLANK, partyColor(g, dem >= 50 ? D : R), 0.25 + Math.min(1, Math.abs(dem - 50) / 18) * 0.75);
  // (a place with nothing in it yet is the pale paper of the map, its borders showing)
  const NONE = BLANK;
  const seq = (v: number, col: string, top = 100) => (v <= 0.5 ? NONE : mixHex('#ece8e0', col, 0.15 + Math.min(1, v / top) * 0.85));
  const div = (e: number, top: number) => (Math.abs(e) < 0.04 ? NONE : mixHex('#ece8e0', e > 0 ? myCol : foeCol, 0.2 + Math.min(1, Math.abs(e) / top) * 0.8));
  const maxVotes = useMemo(() => Math.max(1, ...(st ? COUNTIES_BY_STATE[st] ?? [] : []).map((c) => c.votes)), [st]);
  const fillCounty = (f: string) => {
    const c = countyOf(f);
    if (!c) return undefined;
    switch (mode) {
      case 'outlook': return countyOutlook ? two(countyOutlook[f] ?? c.d24) : two(c.d24);
      case 'edge': return div(countyEdge(t, c, party, primary).edge, 3.5);
      case 'ground': return seq(t.ground[f] ?? 0, myCol);
      case 'buzz': return seq(t.buzz[f] ?? 0, '#c98a00');
      case 'foe': return seq(t.foe[f] ?? 0, foeCol);
      case 'lean': return two(c.d24);
      case 'votes': return seq(Math.sqrt(c.votes / maxVotes) * 100, '#2b2b2b');
    }
  };
  const stateAvg = (m: Record<string, number>, code: string) => (COUNTIES_BY_STATE[code] ?? []).reduce((a, c) => a + (m[c.fips] ?? 0) * c.votes, 0) / stateVotes(code);
  const fillState = (code: string) => {
    switch (mode) {
      case 'outlook': return two(outlook?.dem[code] ?? d24Of(code));
      case 'edge': return div(edges[code]?.edge ?? 0, 3);
      case 'ground': return seq(stateAvg(t.ground, code), myCol, 50);
      case 'buzz': return seq(Math.max(t.pep[code] ?? 0, stateAvg(t.buzz, code)), '#c98a00', 50);
      case 'foe': return seq(stateAvg(t.foe, code) + (t.foeAir[code] ?? 0) * 0.5, foeCol, 40);
      case 'lean': return two(d24Of(code));
      case 'votes': return seq(Math.sqrt(evOf(code) / 54) * 100, '#2b2b2b');
    }
  };
  const tk = useMemo(() => (st ? ticket(g, st) : []), [g, st]);
  const fillSeat = (id: string) => {
    const seat = g.seats[id];
    if (!seat) return undefined;
    const mine = tk.find((x) => x.seatId === id);
    return mixHex('#ece8e0', partyColor(g, seat.holder), mine?.endorsed ? 0.95 : mine ? 0.55 : 0.28);
  };
  const version = `${mode}|${st}|${layer}|${g.date}|${fips}|${t.stops}|${Object.keys(t.endorsed).length}|${t.spent}|${t.raised}|${t.log.length}|${t.log[0]?.text.length ?? 0}`;

  // ------------------------------------------------------------ the picked county
  const county = fips ? countyOf(fips) : undefined;
  const pick = (kind: 's' | 'c' | 'd', id: string) => {
    if (kind === 's') {
      if (id !== st && states.includes(id)) {
        setSt(id);
        setFips(null);
      }
    } else if (kind === 'c') {
      const c = countyOf(id);
      if (c && c.st !== st) setSt(c.st);
      setFips(id === fips ? null : id);
      setTab('stops');
    } else {
      setTab('ticket');
      setGuest(`seat:${id}`);
    }
  };
  const rows = useMemo(() => (st ? [...(COUNTIES_BY_STATE[st] ?? [])].sort((a, b) => b.votes - a.votes) : []), [st]);
  const hc = hover?.kind === 'c' ? countyOf(hover.id) : undefined;
  const hs = hover?.kind === 's' ? hover.id : undefined;
  const hd = hover?.kind === 'd' ? SEAT_BY_ID[hover.id] : undefined;
  const modes: Mode[] = [...(general ? (['outlook'] as Mode[]) : []), 'edge', 'ground', 'buzz', ...(general ? (['foe'] as Mode[]) : []), 'lean', 'votes'];
  const worthSt = run && run.st !== 'US' ? run.st : st;
  const myEdge = worthSt ? edges[worthSt] ?? stateEdge(g, worthSt, primary) : undefined;
  const left = run ? Math.round((new Date(run.day).getTime() - new Date(g.date).getTime()) / 864e5) : undefined;

  const overlay = hover && (hc || hs || hd) && (
    <div className="usc-hover ct-hover" style={{ left: hover.x > 420 ? undefined : hover.x + 16, right: hover.x > 420 ? `calc(100% - ${hover.x - 16}px)` : undefined, top: Math.max(6, hover.y - 70) }}>
      {hc ? <CountyCard g={g} c={hc} party={party} primary={primary} myCol={myCol} foeCol={foeCol} est={mode === 'outlook' ? countyOutlook?.[hc.fips] : undefined} /> : hs ? (
        <>
          <h4>{US_STATE_NAMES[hs] ?? hs}</h4>
          <small>{evOf(hs)} Electoral Votes · 2024: {leanText(d24Of(hs))}</small>
          {outlook?.dem[hs] !== undefined && <p className="ct-line"><span>Outlook today</span><b>{leanText(outlook.dem[hs])}</b></p>}
          <p className="ct-line"><span>Your campaign here</span><b>{pts(edges[hs]?.edge ?? 0)} pts</b></p>
          <p className="ct-line"><span>Party enthusiasm</span><b>{Math.round(t.pep[hs] ?? 0)} of 100</b></p>
          <em>Click to open the state</em>
        </>
      ) : hd ? (
        <>
          <h4>{hd.name}</h4>
          <small>Held by the {g.seats[hd.id]?.holder === R ? 'Republicans' : g.seats[hd.id]?.holder === D ? 'Democrats' : g.parties[g.seats[hd.id]?.holder ?? '']?.short ?? 'others'}</small>
          {(() => {
            const x = tk.find((r) => r.seatId === hd.id);
            return x ? <p className="ct-line"><span>{x.person.first} {x.person.last}{x.inc ? ' (INC)' : ''}</span><b>{x.endorsed ? 'Endorsed' : 'Not endorsed'}</b></p> : <p className="ct-line"><span>No candidate of your party to stand beside</span></p>;
          })()}
          <em>Click for the candidate</em>
        </>
      ) : null}
    </div>
  );

  return (
    <div className="ct usc-vars" data-noloc>
      <div className="ct-map">
        <UsCanvasMap
          dark={false}
          st={st}
          layer={st ? layer : 'states'}
          cities
          fillState={fillState}
          fillCounty={fillCounty}
          fillSeat={fillSeat}
          labelOn={(code) => mode === 'outlook' || mode === 'lean' || (fillState(code) ?? NONE) !== NONE}
          version={version}
          overlay={overlay}
          onHover={setHover}
          onPick={pick}
          extraDots={!st && national ? [{ id: 'DC', x: 1712, y: 505, fill: fillState('DC') ?? BLANK, label: 'DC' }] : undefined}
          marks={(w) => (
            <>
              {st && layer === 'counties' && Object.keys(t.offices).map((f) => {
                const c = countyOf(f);
                return c && c.st === st ? <rect key={f} x={c.c[0] - w / 260} y={c.c[1] - w / 260} width={w / 130} height={w / 130} className="ct-office" pointerEvents="none" /> : null;
              })}
              {county && county.st === st && layer === 'counties' && <path d={county.d} className="ct-picked" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
            </>
          )}
        />
        <div className="ct-modes" role="toolbar" aria-label="What the map shows">
          {modes.map((m) => (
            <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)} data-tip={MODE_TIP[m]}>{MODE_NAME[m]}</button>
          ))}
          {st && JUR.id === 'us' && (
            <span className="ct-layer">
              <button className={layer === 'counties' ? 'on' : ''} onClick={() => setLayer('counties')}>Counties</button>
              <button className={layer === 'districts' ? 'on' : ''} onClick={() => setLayer('districts')} data-tip="The House districts: click one for your party's candidate there.">Districts</button>
            </span>
          )}
        </div>
        <div className="ct-key">
          {st && layer === 'districts' ? <>House districts by the party that holds them · deepest where you have endorsed your party’s candidate</> : mode === 'edge' ? <><i style={{ background: myCol }} /> Your campaign ahead <i style={{ background: foeCol }} /> The other side ahead</> : mode === 'outlook' || mode === 'lean' ? <><i style={{ background: partyColor(g, D) }} /> Democrats <i style={{ background: partyColor(g, R) }} /> Republicans · deeper, the wider the margin</> : mode === 'ground' ? <><i style={{ background: myCol }} /> Your organisation · <b className="ct-office-key" /> a field office</> : mode === 'buzz' ? <><i style={{ background: '#c98a00' }} /> Enthusiasm (fades each week)</> : mode === 'foe' ? <><i style={{ background: foeCol }} /> The other side’s work</> : <><i style={{ background: '#2b2b2b' }} /> Votes cast in 2024</>}
        </div>
      </div>

      <aside className="ct-dock">
        <header className="ct-head">
          <span className="ct-kick">{run ? `${run.phase === 'primary' ? (party === R ? 'Republican Primary' : 'Democratic Primary') : 'General Election'} · ${officeName(run)}${run.st !== 'US' ? ` · ${US_STATE_NAMES[run.st]}` : ''}` : `On The Stump · ${party === R ? 'Republican' : party === D ? 'Democratic' : g.parties[party]?.short ?? ''} Party`}</span>
          <h3>{run ? (left !== undefined && left >= 0 ? `${left} Days To ${run.phase === 'primary' ? (run.office === 'president' ? 'The Next Contest' : 'Primary Day') : 'Election Day'}` : 'The Votes Are Being Counted') : 'Campaign For Your Party'}</h3>
          {run ? (
            <p className="ct-stand">
              {primary && pr && prShares ? (() => {
                const order = pr.cands.filter((c) => !c.out).sort((a, b) => (prShares[b.id] ?? 0) - (prShares[a.id] ?? 0));
                const mine = prShares[me.id] ?? 0;
                const top = order.find((c) => !c.player);
                return <>Our model: you on <b>{Math.round(mine * 100)}%</b>{top ? <>, {top.name} on <b>{Math.round((prShares[top.id] ?? 0) * 100)}%</b></> : ', unopposed'}. {fmtDate(run.day)}.</>;
              })() : outlook && run.st !== 'US' ? (() => {
                const m = sign > 0 ? outlook.dem[run.st] : 100 - outlook.dem[run.st];
                return <>Our model: you <b>{m.toFixed(1)}</b>, {rivalName(g, run)} <b>{(100 - m).toFixed(1)}</b> of the two-party vote.</>;
              })() : outlook?.ev ? <>Our model: <b>{outlook.ev[party] ?? 0}</b> electoral votes to {rivalName(g, run)}’s <b>{outlook.ev[other] ?? 0}</b>. 270 wins.</> : null}
            </p>
          ) : (
            <p className="ct-stand">You are not running statewide this cycle. Rallies and stops here build your party’s enthusiasm in the state; the Ticket tab is every candidate you can endorse and stand beside.</p>
          )}
          <div className="ct-stats">
            <span><b>{money(g.player.money)}</b><small>Cash</small></span>
            <span><b>{money(t.raised)}</b><small>Raised</small></span>
            <span><b>{g.player.volunteers.toLocaleString('en-US')}</b><small>Volunteers</small></span>
            <span><b>{g.player.hours}h</b><small>This Week</small></span>
            <span><b>{Math.round(g.player.energy)}</b><small>Energy</small></span>
          </div>
          {myEdge && worthSt && (
            <p className="ct-worth" data-tip="Points of the two-party vote. Field is your counties' organisation and enthusiasm added up by their size; air is your advertising; the other side is what the opposing campaign has built.">
              {run && run.st !== 'US' ? 'Your campaign' : `In ${US_STATE_NAMES[worthSt]}`}: <b className={myEdge.edge >= 0 ? 'up' : 'down'}>{pts(myEdge.edge)} pts</b>
              <small>Field {pts(myEdge.field)} · Air {pts(myEdge.air)}{general ? ` · Other Side ${pts(-myEdge.foe)}` : ''}</small>
            </p>
          )}
        </header>
        <nav className="ct-tabs">
          {([['stops', 'The Map'], ['ticket', 'The Ticket'], ['diary', 'Diary']] as [Tab, string][]).map(([k, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
          ))}
        </nav>
        <div className="ct-body">
          {national && st && (
            <button className="ct-crumb" onClick={() => { setSt(null); setFips(null); }}>← All States</button>
          )}
          {tab === 'stops' && !st && (
            <StateList g={g} states={states} edges={edges} outlook={outlook?.dem} onPick={(code) => setSt(code)} myCol={myCol} foeCol={foeCol} />
          )}
          {tab === 'stops' && st && !county && (
            <>
              <h4>{US_STATE_NAMES[st]}</h4>
              <p className="ct-sub">2024: {leanText(d24Of(st))} · Party enthusiasm {Math.round(t.pep[st] ?? 0)} of 100 · Your ads {Math.round(t.air[st] ?? 0)}{general ? ` · Theirs ${Math.round(t.foeAir[st] ?? 0)}` : ''}</p>
              {run && (run.st === 'US' || run.st === st) && rows[0] && (() => {
                const why = trailBlock(g, 'ads', rows[0].fips);
                const cost = trailCost(g, 'ads', rows[0].fips);
                return <button className="ct-act wide" disabled={!!why} data-tip={why ?? TRAIL_ACTS.find((a) => a.id === 'ads')!.desc} onClick={() => go((d, rng) => trailDo(d, rng, 'ads', rows[0].fips))}><b>Buy Ads Across {US_STATE_NAMES[st]}</b><em>{cost.hours}h · {money(cost.money)}</em></button>;
              })()}
              <p className="ct-hint">Pick a {countyWord(st)} on the map or in the list to make a stop there.</p>
              <table className="ct-table">
                <thead><tr><th>{cap(countyWord(st))}</th><th className="num" data-tip="Its share of the state's vote">Vote</th><th data-tip="How it voted in 2024">2024</th><th data-tip="Your organisation, your enthusiasm, and the other side">You / Them</th></tr></thead>
                <tbody>
                  {rows.slice(0, 40).map((c) => (
                    <tr key={c.fips} onClick={() => setFips(c.fips)} className={t.offices[c.fips] ? 'has-office' : ''}>
                      <td>{countyShort(c)}{t.offices[c.fips] ? <i className="ct-office-key" data-tip="Field office" /> : null}</td>
                      <td className="num">{((c.votes / stateVotes(st)) * 100).toFixed(1)}%</td>
                      <td className="num" style={{ color: partyColor(g, c.d24 >= 50 ? D : R) }}>{leanText(c.d24)}</td>
                      <td><Meter v={t.ground[c.fips] ?? 0} col={myCol} label="Organisation" /><Meter v={t.buzz[c.fips] ?? 0} col="#c98a00" label="Enthusiasm" /><Meter v={t.foe[c.fips] ?? 0} col={foeCol} label="The other side" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length > 40 && <p className="ct-hint">The 40 biggest of {rows.length}. Every one can be picked on the map.</p>}
            </>
          )}
          {tab === 'stops' && st && county && (
            <>
              <button className="ct-crumb" onClick={() => setFips(null)}>← {US_STATE_NAMES[st]}</button>
              <div className="ct-county">
                <CountyCard g={g} c={county} party={party} primary={primary} myCol={myCol} foeCol={foeCol} est={countyOutlook?.[county.fips]} full />
              </div>
              {tk.length > 0 && (
                <label className="ct-guest">
                  <span>Share the stage at a rally with</span>
                  <select value={tk.some((x) => x.key === guest) ? guest : ''} onChange={(e) => setGuest(e.target.value)}>
                    <option value="">No one: your own rally</option>
                    {tk.filter((x) => x.kind !== 'house').map((x) => <option key={x.key} value={x.key}>{x.person.first} {x.person.last} · {x.title}</option>)}
                    {tk.filter((x) => x.kind === 'house').map((x) => <option key={x.key} value={x.key}>{x.person.first} {x.person.last} · {x.title}</option>)}
                  </select>
                </label>
              )}
              <div className="ct-acts">
                {TRAIL_ACTS.filter((a) => a.id !== 'ads').map((a) => {
                  const why = trailBlock(g, a.id, county.fips);
                  const cost = trailCost(g, a.id, county.fips);
                  const withKey = a.id === 'rally' && tk.some((x) => x.key === guest) ? guest : undefined;
                  return (
                    <button key={a.id} className="ct-act" disabled={!!why} data-tip={why ? `${why}. ${a.desc}` : a.desc} onClick={() => go((d, rng) => trailDo(d, rng, a.id as TrailAct, county.fips, withKey))}>
                      <b>{a.name}</b>
                      <small>{a.desc}</small>
                      <em>{cost.hours}h · {cost.energy} energy{cost.money ? ` · ${money(cost.money)}` : a.id === 'fundraiser' ? ' · raises money' : ' · free'}</em>
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {tab === 'ticket' && (
            <Ticket g={g} st={st ?? trailHome(g)} rows={st ? tk : ticket(g, trailHome(g))} focus={guest} go={go} onPerson={(id) => openWiki(`person:${id}`)} />
          )}
          {tab === 'diary' && (
            <ul className="ct-log">
              {!t.log.length && <li className="ct-hint">Nothing yet. Every stop you make, and every move the other side makes, is written here.</li>}
              {t.log.map((l, i) => (
                <li key={i} className={l.rival ? 'rival' : ''} onClick={() => { if (l.fips && l.st && states.includes(l.st)) { setSt(l.st); setFips(l.fips); setTab('stops'); } }}>
                  <small className="num">{fmtDate(l.date, { day: 'numeric', month: 'short' })}</small> {l.text}
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}

function CountyCard({ g, c, party, primary, myCol, foeCol, est, full }: { g: GameState; c: County; party: string; primary: boolean; myCol: string; foeCol: string; est?: number; full?: boolean }) {
  const t = trailView(g);
  const e = countyEdge(t, c, party, primary);
  const share = (c.votes / stateVotes(c.st)) * 100;
  const lean = leanFor(party, c);
  const what = primary
    ? lean >= 55 ? 'Many of your party’s voters live here: it counts for more in the primary than its size.' : lean <= 38 ? 'Few of your party’s primary voters live here.' : 'A fair share of your party’s primary voters live here.'
    : lean >= 58 ? 'Your base: organisation here turns out your own voters.' : lean <= 40 ? 'Hostile ground: a stop cuts the margin, no more.' : 'Close: enthusiasm persuades here.';
  const body: ReactNode = (
    <>
      <h4>{countyName(c.name, c.st)}</h4>
      <small>{US_STATE_NAMES[c.st]} · {c.votes.toLocaleString('en-US')} Votes In 2024 ({share.toFixed(1)}% Of The State) · {leanText(c.d24)}</small>
      {est !== undefined && <p className="ct-line"><span>Outlook today</span><b>{leanText(est)}</b></p>}
      <p className="ct-line"><span>Organisation</span><Meter v={t.ground[c.fips] ?? 0} col={myCol} label="Organisation" /><b>{Math.round(t.ground[c.fips] ?? 0)}</b></p>
      <p className="ct-line"><span>Enthusiasm</span><Meter v={t.buzz[c.fips] ?? 0} col="#c98a00" label="Enthusiasm" /><b>{Math.round(t.buzz[c.fips] ?? 0)}</b></p>
      {!primary && <p className="ct-line"><span>The other side</span><Meter v={t.foe[c.fips] ?? 0} col={foeCol} label="The other side" /><b>{Math.round(t.foe[c.fips] ?? 0)}</b></p>}
      <p className="ct-line"><span>Worth here</span><b className={e.edge >= 0 ? 'up' : 'down'}>{pts(e.edge)} pts</b></p>
      {full ? <p className="ct-what">{what} {t.offices[c.fips] ? 'You have a field office here. ' : ''}{(t.visits[c.fips] ?? 0) > 0 ? `${t.visits[c.fips]} visit${t.visits[c.fips] === 1 ? '' : 's'} so far: each one is worth a little less than the last.` : 'You have not been here yet.'}</p> : <em>{(t.visits[c.fips] ?? 0) > 0 ? `${t.visits[c.fips]} visit${t.visits[c.fips] === 1 ? '' : 's'}` : 'Not visited'}{t.offices[c.fips] ? ' · Field office' : ''} · Click to pick</em>}
    </>
  );
  return body;
}

function StateList({ g, states, edges, outlook, onPick, myCol, foeCol }: { g: GameState; states: string[]; edges: Record<string, StateEdge>; outlook?: Record<string, number>; onPick: (st: string) => void; myCol: string; foeCol: string }) {
  const t = trailView(g);
  const run = trailRun(g);
  const list = useMemo(() => {
    const lean = (code: string) => outlook?.[code] ?? d24Of(code);
    // for the presidency: the closest and biggest first; otherwise in order of name
    return [...states].sort((a, b) => (run?.st === 'US' ? Math.abs(lean(a) - 50) / Math.sqrt(evOf(a) || 1) - Math.abs(lean(b) - 50) / Math.sqrt(evOf(b) || 1) : (US_STATE_NAMES[a] ?? a).localeCompare(US_STATE_NAMES[b] ?? b)));
  }, [states, outlook, run?.st]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <h4>{run?.st === 'US' ? 'The Battlegrounds First' : 'Pick A State'}</h4>
      <p className="ct-hint">Click a state on the map or in the list to open it county by county.</p>
      <table className="ct-table">
        <thead><tr><th>State</th><th className="num" data-tip="Electoral votes">EV</th><th>{outlook ? 'Outlook' : '2024'}</th><th className="num" data-tip="What your campaign is worth there, in points">Campaign</th><th data-tip="The party's enthusiasm">Enth.</th></tr></thead>
        <tbody>
          {list.map((code) => {
            const d = outlook?.[code] ?? d24Of(code);
            const e = edges[code]?.edge ?? 0;
            return (
              <tr key={code} onClick={() => onPick(code)}>
                <td>{US_STATE_NAMES[code] ?? code}</td>
                <td className="num">{evOf(code)}</td>
                <td className="num" style={{ color: partyColor(g, d >= 50 ? D : R) }}>{leanText(d)}</td>
                <td className="num" style={{ color: e > 0.04 ? myCol : e < -0.04 ? foeCol : undefined }}>{Math.abs(e) < 0.04 ? '–' : pts(e)}</td>
                <td><Meter v={t.pep[code] ?? 0} col="#c98a00" label="Enthusiasm" /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

function Ticket({ g, st, rows, focus, go, onPerson }: { g: GameState; st: string; rows: TicketRow[]; focus: string; go: (fn: (d: GameState, rng: Rng) => string) => void; onPerson: (id: string) => void }) {
  const open = rows.filter((x) => !x.endorsed).length;
  const k = clout(g, st);
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 14);
  const order = focus ? [...shown.filter((x) => x.key === focus), ...shown.filter((x) => x.key !== focus)] : shown;
  if (!rows.length) return <p className="ct-hint">{g.people[g.player.personId].party === D || g.people[g.player.personId].party === R ? `Your party has no other candidates on the ballot in ${US_STATE_NAMES[st] ?? st} yet. Nominees appear here as the primaries choose them.` : 'Only the two major parties run a ticket to stand beside.'}</p>;
  return (
    <>
      <h4>The Ticket In {US_STATE_NAMES[st] ?? st}</h4>
      <p className="ct-sub">{rows.length} candidate{rows.length === 1 ? '' : 's'} of your party · your name is worth {k >= 0.8 ? 'a great deal' : k >= 0.5 ? 'a fair amount' : k >= 0.3 ? 'something' : 'little yet'} here ({Math.round(k * 100)} of 120). A candidate you help remembers it, most of all if they win.</p>
      <button className="ct-act wide" disabled={!open || g.player.hours < 3} onClick={() => go((d) => trailEndorseAll(d, st))} data-tip="One statement and one photograph for every candidate. Each endorsement is worth a little less than made one by one.">
        <b>{open ? `Endorse The Whole Ticket (${open})` : 'The Whole Ticket Is Endorsed'}</b><em>3h</em>
      </button>
      <ul className="ct-ticket">
        {order.map((x) => (
          <li key={x.key} className={x.key === focus ? 'focus' : ''}>
            <div className="ct-who">
              <span className="ct-office-name">{x.kind === 'house' ? x.title : `${x.title}${x.kind === 'president' ? '' : ` · ${US_STATE_NAMES[st]}`}`}</span>
              <button className="ct-name" onClick={() => onPerson(x.person.id)}>{x.person.first} {x.person.last}</button>
              {x.inc && <i className="ct-chip">INC</i>}
              {x.endorsed && <i className="ct-chip on">Endorsed</i>}
              {x.joint > 0 && <i className="ct-chip">{x.joint} event{x.joint === 1 ? '' : 's'}</i>}
            </div>
            <div className="ct-btns">
              {!x.endorsed && <button disabled={g.player.hours < 1} onClick={() => go((d) => trailEndorse(d, st, x.key))} data-tip="1 hour. Your name behind theirs.">Endorse</button>}
              {JOINT_ACTS.map((a) => (
                <button key={a.id} disabled={g.player.hours < a.hours || g.player.energy < a.energy || g.player.money < a.money} onClick={() => go((d, rng) => trailJoint(d, rng, st, x.key, a.id as JointAct))} data-tip={`${a.name}: ${a.hours}h · ${a.energy} energy${a.money ? ` · ${money(a.money)}` : ''}`}>
                  {a.id === 'rally' ? 'Rally' : a.id === 'canvass' ? 'Canvass' : 'Fundraiser'}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {rows.length > 14 && !all && <button className="ct-crumb" onClick={() => setAll(true)}>Show All {rows.length}</button>}
    </>
  );
}

