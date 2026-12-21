import { LevelSwitch } from './LevelSwitch';
import { CampaignTrail } from './CampaignTrail';
import { memberColor, leadColor, partyRank, electorateId, blocColor, blocName } from './listMap';
import { BlocView } from './BlocView';
import { blocPolitics } from '../engine/mmp';
import { leadershipRows } from '../engine/usLeadership';
import { sfx } from './sfx';
import { useSticky } from './useSticky';
import { seatPartyVote } from '../engine/seatPartyVote';
import { ideologyOf } from '../engine/ideology';
import { factionColour } from '../data/parties';
import { govSide, mmpBlocs, seatOrder } from '../engine/mmp';
import { VicCouncilMap } from './VicCouncilMap';
import { tint } from './theme';
import { OtherMap } from './OtherMap';
import { protegeIds } from '../engine/helpers';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { Network } from './Network';
import { GeoMap, GEO } from './GeoMap';
import { Glyph } from './Glyph';
import { addDays, fmtDate } from '../engine/setup';
import { partyColor, PartyDot, pct, signed, personName, hemicyclePoints } from './common';
import { SEATS, SEAT_BY_ID, MAJORITY, projectAll, lastFederal, heldMargin, heldSeat } from '../engine/model';
import { COAL_NAME, COAL_SHORT, JUR } from '../engine/jur';
import { Chamber } from './Chamber';
import { WestminsterDiagram as CommonsPlan } from './ChamberRooms';
import { CA_PROV_CODE } from '../engine/jur';
import { pollAverage } from '../engine/polls';
import { blocOf, type PollBloc } from '../data/parties';
import type { GameState } from '../engine/types';
import { Avatar } from './Avatar';
import { fullName } from '../engine/people';
import { preselFill, PreselStrip, PreselTip } from './Primaries';

const MODE_ICON: Record<string, string> = { presel: 'vote', party: 'flag', margin: 'margin', projected: 'chart', partyvote: 'vote', swing: 'swing', campaign: 'megaphone', yourParty: 'target', renters: 'house', age: 'age', overseas: 'globe' };
const PRESEL_TIP_US = 'Primary elections: each party’s primary in each district, in the party’s colour. Solid: the sitting member ahead or renominated; lighter: an open seat; dark: the sitting member behind or beaten. Pale: unopposed.';
const MODE_TIP: Record<string, string> = {
  party: 'Who holds each seat now.',
  margin: 'How safe each seat is: the paler, the more marginal.',
  projected: 'Who would win each seat on today’s polls.',
  partyvote: 'The projected party vote in each electorate.',
  swing: 'The projected two-party swing in each seat.',
  campaign: 'Where the campaigning has been heaviest.',
  yourParty: 'Your party’s projected vote in each seat.',
  presel: 'Pre-selections: each party’s ballot in each seat, coloured by the faction of the candidate leading (or chosen). Pale: unopposed.',
  renters: 'The share of households that rent.',
  age: 'The median age of each seat.',
  overseas: 'The share of residents born overseas.',
  degree: 'The share of adults with a university degree.',
  income: 'Household income, where 100 is the national average.',
  mining: 'The share of jobs in mining.',
  agriculture: 'The share of jobs on farms and in agriculture.',
};

const TRAIL_TIP = 'The campaign, county by county: rallies, stops, canvasses, field offices, fundraisers and ads for your own run, and the party’s ticket to endorse and stand beside.';
export type MapMode = 'presel' | 'party' | 'margin' | 'projected' | 'partyvote' | 'swing' | 'campaign' | 'yourParty' | 'renters' | 'age' | 'overseas' | 'degree' | 'income' | 'mining' | 'agriculture';
const MODES: { id: MapMode; name: string }[] = [
  { id: 'party', name: 'Holding' },
  { id: 'margin', name: 'Margin' },
  { id: 'projected', name: 'Projected' },
  { id: 'swing', name: 'Swing' },
  { id: 'campaign', name: 'Campaign' },
  { id: 'yourParty', name: 'Your Vote' },
  { id: 'presel', name: 'Pre-Selections' },
  { id: 'renters', name: 'Demographics' },
];
/** MMP: the electorate vote and the party vote, each projected from the polls; no two-party swing. */
const MMP_MODES: { id: MapMode; name: string }[] = [
  { id: 'party', name: 'Holding' },
  { id: 'margin', name: 'Margin' },
  { id: 'projected', name: 'Electorate Vote' },
  { id: 'partyvote', name: 'Party Vote' },
  { id: 'campaign', name: 'Campaign' },
  { id: 'yourParty', name: 'Your Vote' },
  { id: 'presel', name: 'Pre-Selections' },
  { id: 'renters', name: 'Demographics' },
];
/** The seat statistics, each its own demographic map. */
const DEMO_MODES: { id: MapMode; name: string }[] = [
  { id: 'renters', name: 'Renters' },
  { id: 'age', name: 'Median Age' },
  { id: 'overseas', name: 'Born Overseas' },
  { id: 'degree', name: 'University Degree' },
  { id: 'income', name: 'Income' },
  { id: 'mining', name: 'Mining Jobs' },
  { id: 'agriculture', name: 'Farm Jobs' },
];
const isDemo = (m: MapMode) => DEMO_MODES.some((d) => d.id === m);

export function useProjection(g: GameState) {
  return useMemo(() => {
    const avg = pollAverage(g);
    return projectAll(g, avg.primary as Record<PollBloc, number>);
  }, [g.week, g.date, g.polls.length, g.seats, g.elections.length]);
}

function scale(t: number, a: string, b: string) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const m = (s: number) => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * Math.max(0, Math.min(1, t)));
  return `rgb(${m(16)},${m(8)},${m(0)})`;
}

export function MapArea() {
  const g = useStore((s) => s.game)!;
  const view = useStore((s) => s.view);
  const selected = useStore((s) => s.selectedSeat);
  const select = useStore((s) => s.selectSeat);
  const mapPick = useStore((s) => s.mapPick);
  const togglePick = useStore((s) => s.toggleMapPick);
  const finishPick = useStore((s) => s.finishMapPick);
  const [mode, setMode] = useSticky<MapMode>('mainMap', 'party');
  const [lastDemo, setLastDemo] = useSticky<MapMode>('mainMapDemo', 'renters');
  const [preselParty, setPreselParty] = useState<string>(() => g.people[g.player.personId]?.party || 'ALP');
  const [preselFac, setPreselFac] = useState<string | null>(null);
  const preselMap = useStore((s) => s.preselMap);
  const setPreselMap = useStore((s) => s.setPreselMap);
  useEffect(() => {
    if (!preselMap) return;
    setMode('presel');
    setPreselMap(false);
  }, [preselMap]);
  const trailMap = useStore((s) => s.trailMap);
  const setTrailMap = useStore((s) => s.setTrailMap);
  useEffect(() => {
    if (!trailMap) return;
    setMode('campaign');
    setTrailMap(false);
  }, [trailMap]);
  // number keys pick a map mode, HOI4 style
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || useStore.getState().modal) return;
      const i = Number(e.key) - 1;
      const list = JUR.mmp ? MMP_MODES : MODES;
      if (i >= 0 && i < list.length && /^[1-9]$/.test(e.key)) setMode(list[i].id);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  // list PR: the map by party or by bloc (who leads each constituency, and each member's side)
  const [blocMap, setBlocMap] = useSticky<boolean>('mainMapBloc', false);
  const [hover, setHover] = useState<string | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const proj = useProjection(g);
  const me = g.people[g.player.personId];
  const last = lastFederal(g)!;
  const avgPv = useMemo(() => pollAverage(g).primary as Record<string, number>, [g.week, g.polls.length]);

  const fill = (id: string) => {
    const s = g.seats[id];
    const d = SEAT_BY_ID[id];
    switch (mode) {
      case 'presel':
        return preselFill(g, preselParty, id, preselFac).fill;
      case 'party':
        return JUR.listPR ? memberColor(g, s.holder, blocMap) : partyColor(g, s.holder);
      case 'margin':
      case 'projected':
        return JUR.listPR ? memberColor(g, mode === 'margin' ? s.holder : proj[id].winner, blocMap) : partyColor(g, mode === 'margin' ? s.holder : proj[id].winner);
      case 'partyvote': {
        const [lead] = Object.entries(seatPartyVote(id, avgPv, false, g)).sort((a, b) => b[1] - a[1]);
        return partyColor(g, lead?.[0] ?? s.holder);
      }
      case 'swing': {
        const sw = proj[id].tppAlp - (last.seats[id]?.tppAlp ?? proj[id].tppAlp);
        return sw >= 0 ? scale(sw / 8, '#f4f4f4', '#de2a3a') : scale(-sw / 8, '#f4f4f4', '#1c56c4');
      }
      case 'campaign': {
        const effort = (s.campaign[me.party] ?? 0) + s.visits * 0.05;
        return scale(effort / 2.5, tint('#eef2f0'), tint('#1f5a46'));
      }
      case 'yourParty': {
        const v = proj[id].prim[me.party] ?? 0;
        return scale(v / 50, '#f3f3f3', partyColor(g, me.party));
      }
      case 'renters':
        return scale((d.demo.renters - 15) / 35, '#f6f1df', '#8a5a00');
      case 'age':
        return scale((d.demo.medianAge - 32) / 18, '#e9f1fb', '#22427a');
      case 'overseas':
        return scale((d.demo.bornOverseas - 5) / 45, '#f1ecf7', '#5b2a86');
      case 'degree':
        return scale((d.demo.degree - 10) / 45, '#eef6f1', '#1d6b45');
      case 'income':
        return scale((d.demo.income - 70) / 70, '#fbefe9', '#8a2c0c');
      case 'mining':
        return scale(d.demo.mining / 15, '#f3efe8', '#4d3b1f');
      case 'agriculture':
        return scale(d.demo.agriculture / 20, '#f3f6e6', '#55701a');
    }
  };
  const opacity = (id: string) => {
    if (mode === 'presel') return preselFill(g, preselParty, id, preselFac).opacity;
    if (mode === 'margin') {
      const m = Math.max(0, heldMargin(last.seats[id], g.seats[id].holder) ?? 5);
      return 0.28 + Math.min(1, m / 15) * 0.72;
    }
    if (mode === 'projected') return 0.3 + Math.min(1, (proj[id].tcp[0].pct - 50) / 12) * 0.7;
    if (mode === 'partyvote') {
      const [a, b] = Object.values(seatPartyVote(id, avgPv, false, g)).sort((x, y) => y - x);
      return 0.3 + Math.min(1, ((a ?? 0) - (b ?? 0)) / 25) * 0.7;
    }
    return 1;
  };
  // list PR: a constituency is washed in the colour of whoever leads it (the last result, or the projection)
  const rankOf = useMemo(() => (JUR.listPR ? partyRank() : undefined), [g.parties]);
  const firstOf = useMemo(() => {
    const m: Record<string, string> = {};
    if (JUR.listPR) for (const d of SEATS) if (d.electorate && !m[electorateId(d.id)]) m[electorateId(d.id)] = d.id;
    return m;
  }, [g.settings.jurisdiction]);
  const wash = JUR.listPR && (mode === 'party' || mode === 'margin' || mode === 'projected')
    ? (eid: string) => {
        const id = firstOf[eid];
        if (!id) return undefined;
        const prim = mode === 'projected' ? proj[id]?.prim : Object.fromEntries((last.seats[id]?.candidates ?? []).map((c) => [c.party, c.pct]));
        return leadColor(g, prim && Object.keys(prim).length ? prim : SEAT_BY_ID[id].primaries, blocMap);
      }
    : undefined;
  const rank = rankOf ? (id: string) => rankOf(mode === 'projected' ? proj[id]?.winner ?? g.seats[id].holder : g.seats[id].holder) : undefined;
  const targets = g.player.targets;
  const myCampaignSeats = useMemo(() => new Set([me.seatId, ...(targets ?? [])].filter(Boolean) as string[]), [me.seatId, targets]);

  const mapJur = useStore((s) => s.mapJur);
  const showTrail = useStore((s) => s.showTrail);
  const setShowTrail = useStore((s) => s.setShowTrail);
  if (view === 'map' && mapJur && mapJur !== (g.settings.jurisdiction ?? 'federal') && g.others?.[mapJur]) return <OtherMap o={g.others[mapJur]!} />;
  if (view === 'parliament') return <Parliament />;
  if (view === 'network') return <Network />;

  const hv = hover ? SEAT_BY_ID[hover] : null;
  return (
    <main className={`map-area ${mode === 'presel' ? 'presel-mode' : ''} ${JUR.presidential && mode === 'campaign' && !mapPick ? 'trail-mode' : ''}`}>
      <div className="map-tools">
        <LevelSwitch />
        <div className="mm-bar" role="toolbar" aria-label="Map mode">
          {(JUR.mmp ? MMP_MODES : JUR.noTpp ? MODES.filter((x) => x.id !== 'swing') : MODES).map((m, i) => {
            const on = m.id === 'renters' ? isDemo(mode) : mode === m.id;
            return (
              <button key={m.id} className={`mm-btn ${on ? 'on' : ''}`} onClick={() => setMode(m.id === 'renters' ? (isDemo(mode) ? mode : lastDemo) : m.id)} aria-pressed={on} aria-label={m.name} data-tip-title={m.id === 'presel' && JUR.presidential ? 'Primary Elections' : m.id === 'campaign' && JUR.presidential ? 'The Campaign Trail' : m.name} data-tip={m.id === 'renters' ? 'The people of each seat: renters, age, birthplace, degrees, income and jobs.' : m.id === 'presel' && JUR.presidential ? PRESEL_TIP_US : m.id === 'campaign' && JUR.presidential ? TRAIL_TIP : MODE_TIP[m.id]} data-tip-key={m.id === 'presel' ? `${i + 1} · P` : i < 9 ? String(i + 1) : undefined}>
                <Glyph name={m.id === 'renters' ? 'people' : MODE_ICON[m.id]} size={15} />
              </button>
            );
          })}
          <span className="mm-name">{isDemo(mode) ? 'Demographics' : (JUR.mmp ? MMP_MODES : MODES).find((m) => m.id === mode)?.name}</span>
          <span className="mm-sep" />
          <button className={`mm-btn ${showTrail ? 'on' : ''}`} onClick={() => setShowTrail(!showTrail)} aria-pressed={showTrail} aria-label="Travel line" data-tip-title="Travel Line" data-tip="Where you went this week, numbered in order from home, with last week faded." data-tip-key="L">
            <Glyph name="pin" size={15} />
          </button>
        </div>
        {JUR.listPR && (mode === 'party' || mode === 'margin' || mode === 'projected') && (
          <div className="mm-sub lm-sub" role="toolbar" aria-label="Seats shown" data-noloc>
            <span className="segctl sm">
              <button className={mode !== 'projected' ? 'on' : ''} onClick={() => setMode('party')} data-tip="The members as they sit now, and who led each constituency at the last election.">Current</button>
              <button className={mode === 'projected' ? 'on' : ''} onClick={() => setMode('projected')} data-tip="The members the polls would elect today, and who would lead each constituency.">Projected</button>
            </span>
            <span className="segctl sm">
              <button className={!blocMap ? 'on' : ''} onClick={() => setBlocMap(false)} data-tip="Each member in their party’s colour; each constituency in the colour of the largest party.">Party</button>
              <button className={blocMap ? 'on' : ''} onClick={() => setBlocMap(true)} data-tip="Each member in their bloc’s colour; each constituency in the colour of the larger bloc.">Bloc</button>
            </span>
            <span className="lm-key">
              {blocMap
                ? (['left', 'centre', 'right'] as const).map((sd) => (
                    <span key={sd}><i style={{ background: blocColor(g, sd) }} />{blocName(sd)}</span>
                  ))
                : null}
            </span>
          </div>
        )}
        {mode === 'presel' && <PreselStrip party={preselParty} setParty={setPreselParty} fac={preselFac} setFac={setPreselFac} />}
        {isDemo(mode) && (
          <div className="mm-sub" role="toolbar" aria-label="Demographic">
            {DEMO_MODES.map((d) => (
              <button key={d.id} className={mode === d.id ? 'on' : ''} onClick={() => { setMode(d.id); setLastDemo(d.id); }} data-tip={MODE_TIP[d.id]}>
                {d.name}
              </button>
            ))}
          </div>
        )}
      </div>
      {JUR.presidential && mode === 'campaign' && !mapPick ? <CampaignTrail /> : null}
      <div className="map-canvas" style={JUR.presidential && mode === 'campaign' && !mapPick ? { display: 'none' } : undefined}>
        <GeoMap
          fill={fill}
          opacity={opacity}
          selected={selected}
          highlight={mapPick ? new Set(mapPick.params.seats ?? []) : myCampaignSeats}
          onSelect={(id) => (mapPick && id ? togglePick(id) : select(id))}
          onHover={(id, e) => {
            setHover(id);
            setPos(e ?? null);
          }}
          overlay={hv && pos ? <SeatTooltip id={hv.id} proj={proj[hv.id]} x={pos.x} y={pos.y} presel={mode === 'presel' ? preselParty : undefined} /> : null}
          svgOverlay={showTrail ? (z: number) => <TravelLine g={g} zoom={z} /> : null}
          rank={rank}
          wash={wash}
        />
      </div>
      {mapPick && (
        <div className="map-pick" role="status">
          <b>Choose electorates on the map</b>
          <span>
            {(mapPick.params.seats ?? []).length}/{mapPick.max} chosen
            {(mapPick.params.seats ?? []).length ? `: ${(mapPick.params.seats ?? []).map((id) => SEAT_BY_ID[id].name).join(', ')}` : ' · click seats to add or remove them'}
          </span>
          <button className="btn sm" onClick={() => finishPick(false)}>
            Cancel
          </button>
          <button className="btn sm primary" onClick={() => finishPick(true)}>
            Done
          </button>
        </div>
      )}
      {JUR.presidential && mode === 'campaign' && !mapPick ? null : <Legend mode={mode} />}
    </main>
  );
}

function SeatTooltip({ id, x, y, presel }: { id: string; proj: ReturnType<typeof projectAll>[string]; x: number; y: number; presel?: string }) {
  const g = useStore((s) => s.game)!;
  const d = SEAT_BY_ID[id];
  const s = g.seats[id];
  const m = g.people[s.memberId];
  const last = lastFederal(g)!.seats[id];
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.offsetParent as HTMLElement | null;
    if (!el || !host) return;
    let left = x + 16;
    if (left + el.offsetWidth > host.clientWidth - 8) left = x - 16 - el.offsetWidth;
    left = Math.max(8, left);
    const top = Math.max(8, Math.min(y - 16, host.clientHeight - el.offsetHeight - 8));
    setPos({ left, top });
  }, [x, y, id]);
  const color = partyColor(g, s.holder);
  return (
    <div ref={ref} className="seat-tip" style={pos ?? { left: x + 16, top: y - 16, visibility: 'hidden' }} role="status">
      <div className="seat-tip-bar" style={{ background: color }} />
      <div className="row between">
        <b>{d.name}</b>
        <span className="tiny muted">{d.state}</span>
      </div>
      <div className="row" style={{ gap: 8, marginTop: 6 }}>
        {m && <Avatar spec={m.avatar} party={color} size={38} rounded="circle" />}
        <div className="grow">
          <div className="small"><b>{fullName(m)}</b></div>
          <div className="tiny" style={{ color }}>{g.parties[s.holder]?.name}</div>
        </div>
      </div>
      <div className="tiny muted" style={{ marginTop: 6 }}>
        {(() => { const h = heldSeat(g, id); return h.margin !== undefined ? `Margin ${h.margin.toFixed(1)}% vs ${g.parties[h.vs ?? '']?.short ?? h.vs}${h.notional ? ' (notional)' : ''}` : ''; })()} · {d.cls === 'inner' ? 'Inner metro' : d.cls === 'outer' ? 'Outer metro' : d.cls === 'provincial' ? 'Provincial' : 'Rural'}
        {s.retiring ? ' · Member retiring' : ''}
      </div>
      {presel && <PreselTip g={g} id={id} party={presel} />}
    </div>
  );
}

function RegionLine({ seatId, proj }: { seatId: string | null; proj: ReturnType<typeof projectAll> }) {
  const g = useStore((s) => s.game)!;
  if (!seatId) return <div className="region-line small muted">Hover or select a seat to see polling for its region.</div>;
  const region = SEAT_BY_ID[seatId].region;
  const seats = SEATS.filter((s) => s.region === region);
  const tot: Record<string, number> = {};
  let enrol = 0;
  for (const s of seats) {
    enrol += s.enrolment;
    for (const [p, v] of Object.entries(proj[s.id].prim)) {
      const b = blocOf(p, g.parties);
      tot[b] = (tot[b] ?? 0) + v * s.enrolment;
    }
  }
  const names: Record<string, string> = { ALP: 'ALP', COAL: COAL_SHORT[JUR.id], GRN: 'GRN', ONP: 'ONP', IND: 'IND', OTH: 'Others' };
  if (JUR.mmp) Object.assign(names, { COAL: 'NAT', ALP: 'LAB', ONP: 'NZF', ACTNZ: 'ACT', TPM: 'TPM', TOPNZ: 'TOP', OTH: 'Others' });
  // abroad: each party's own letters
  if (JUR.noTpp && !JUR.presidential) for (const k of Object.keys(tot)) if (k !== 'OTH' && k !== 'IND') names[k] = g.parties[k === 'COAL' ? 'LIB' : k]?.abbr ?? names[k] ?? k;
  for (const k of Object.keys(tot)) if (!names[k]) names[k] = g.parties[k]?.short ?? k;
  const parts = Object.entries(tot)
    .map(([b, v]) => [b, v / enrol] as const)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  return (
    <div className="region-line small">
      <b>{region}:</b>{' '}
      {parts.map(([b, v], i) => (
        <span key={b}>
          {i > 0 && ' · '}
          {names[b]} <span className="num">{Math.round(v)}%</span>
        </span>
      ))}
      <span className="muted"> ({seats.length} seats, projected primary vote)</span>
    </div>
  );
}

function Legend({ mode }: { mode: MapMode }) {
  const g = useStore((s) => s.game)!;
  if (mode === 'presel') return null;
  if (mode === 'party' || mode === 'margin' || mode === 'projected' || mode === 'partyvote') {
    // a state's legend lists the parties that hold or contest its seats
    const here = new Set<string>();
    if (JUR.state) for (const d of SEATS) for (const p of [g.seats[d.id]?.holder, ...Object.keys(d.primaries).filter((x) => (d.primaries[x] ?? 0) >= 8)]) if (p) here.add(p);
    const ids = (JUR.canada ? ['ALP', 'LIB', ...Object.keys(g.parties).filter((p) => !['ALP', 'LIB', 'IND', 'OTH'].includes(p)), 'IND'].filter((p) => here.has(p)) : JUR.mmp ? ['LIB', 'ALP', 'GRN', 'ACTNZ', 'ONP', 'TPM', 'TOPNZ', 'IND'].filter((p) => here.has(p)) : JUR.state ? ['ALP', 'LIB', 'LNP', 'CLP', 'NAT', 'GRN', 'IND', 'ONP', 'KAP', 'SFF', 'JLN', 'FF'].filter((p) => here.has(p)) : ['ALP', 'LIB', 'LNP', 'NAT', 'GRN', 'IND', 'KAP', 'CA', 'CLP', 'ONP']).filter((p) => g.parties[p]);
    return (
      <div className="legend">
        {ids.map((p) => (
          <span key={p} className="row tiny" style={{ gap: 4 }}>
            <PartyDot id={p} size={9} /> {g.parties[p].short}
          </span>
        ))}
        {mode !== 'party' && <span className="tiny muted">Paler = more marginal</span>}
      </div>
    );
  }
  const text: Record<string, string> = {
    swing: 'Red: swing to Labor · Blue: swing to the Coalition (2PP vs last election)',
    campaign: 'Darker green: more campaign effort by your party',
    yourParty: "Darker: higher projected primary vote for your party",
    renters: 'Darker: more households renting (estimated)',
    age: 'Darker: older median age (estimated)',
    overseas: 'Darker: more residents born overseas (estimated)',
  };
  return <div className="legend tiny muted">{text[mode]}</div>;
}

// ---------------------------------------------------------------- parliament view
export function Parliament() {
  // into the chamber: the Speaker's gavel
  useEffect(() => {
    sfx('gavel');
  }, []);
  const g = useStore((s) => s.game)!;
  const openWiki = useStore((s) => s.openWiki);
  const [hover, setHover] = useState<string | null>(null);
  // where a party sits on the left–right line, for the chamber's seating
  const parties = g.parties;
  const leanOfParty = useMemo(() => (p: string) => (parties[p] ? parties[p].econ + 0.5 * parties[p].social : 0), [parties]);
  const [councilView, setCouncilView] = useState<'map' | 'seats'>('map');
  const [colourBy, setColourBy] = useState<'party' | 'faction' | 'ideology'>('party');
  // hovering an entry in the key lights up those members and fades the rest
  const [keyHover, setKeyHover] = useState<string | null>(null);
  // colour a member by party, by their party faction, or by where their beliefs sit left to right
  const ideoCache = new Map<string, number>();
  const econOf = (pid?: string) => {
    if (!pid || !g.people[pid]) return 0;
    if (!ideoCache.has(pid)) ideoCache.set(pid, ideologyOf(g.people[pid].beliefs).econ);
    return ideoCache.get(pid)!;
  };
  const IDEO = ['#8e1b1b', '#c0392b', '#e08a7a', '#bdbdbd', '#86a8d6', '#2f5fa8', '#152f66'];
  const ideoCol = (e: number) => IDEO[Math.max(0, Math.min(6, Math.round((e + 10) / (20 / 6))))];
  const colourOf = (party: string, pid?: string) =>
    colourBy === 'faction' && pid ? factionColour(g.parties[party], g.people[pid]?.faction) : colourBy === 'ideology' && pid ? ideoCol(econOf(pid)) : partyColor(g, party);
  const subKey = (pid?: string) => (colourBy === 'faction' ? (pid ? g.people[pid]?.faction ?? '' : '') : colourBy === 'ideology' ? econOf(pid).toFixed(2).padStart(7, '0') : '');
  const [chamber, setChamber] = useState<'house' | 'senate'>(() => (g.people[g.player.personId]?.senate ? 'senate' : 'house'));
  const gov = g.government;
  const [look, setLook] = useState<'chamber' | 'diagram'>(() => {
    try {
      return (localStorage.getItem('elected.chamberLook') as 'chamber' | 'diagram') || 'chamber';
    } catch {
      return 'chamber';
    }
  });
  const setLookSaved = (v: 'chamber' | 'diagram') => {
    setLook(v);
    try {
      localStorage.setItem('elected.chamberLook', v);
    } catch {
      /* storage unavailable */
    }
  };
  // MMP: the coalition partners sit with the governing party, the other bloc opposite
  const govParties = blocPolitics() ? govSide(gov) : gov.bloc === 'labor' ? ['ALP'] : gov.bloc === 'coalition' ? ['LIB', 'NAT', 'LNP', 'CLP'] : [gov.party ?? 'ALP'];
  const oppParties = JUR.mmp ? (gov.bloc === 'labor' ? mmpBlocs().right : mmpBlocs().left).filter((p) => !govParties.includes(p)) : gov.bloc === 'labor' ? ['LIB', 'NAT', 'LNP', 'CLP'] : ['ALP'];
  const sideOf = (party: string): 'gov' | 'opp' | 'cross' => (govParties.includes(party) ? 'gov' : oppParties.includes(party) ? 'opp' : 'cross');
  const govName = blocPolitics() ? govParties.map((p) => g.parties[p]?.short ?? p).join('–') : gov.bloc === 'labor' ? 'Labor' : COAL_NAME[JUR.id];
  const captionFor = (govSeats: number, total: number) => {
    const maj = govSeats - (total - govSeats);
    return JUR.mmp ? `${govName} ${govParties.length > 1 ? 'Coalition' : 'Government'}: ${govSeats} of ${total} seats${maj > 0 ? `, a majority of ${maj}` : `, ${Math.floor(total / 2) + 1 - govSeats} short of a majority`}` : maj > 0 ? `${govName} majority of ${maj}` : `${govName} ${gov.type === 'minority' ? 'minority government' : 'government'}, ${Math.floor(total / 2) + 1 - govSeats} short of a majority`;
  };
  const lookToggle = (
    <>
      <div className="pt-grp">
        <span className="pt-lab">View</span>
        <div className="segctl" role="group" aria-label="View">
          {JUR.vic && chamber === 'senate' && <button className={councilView === 'map' ? 'on' : ''} onClick={() => setCouncilView('map')}>Regions</button>}
          <button className={look === 'chamber' && !(JUR.vic && chamber === 'senate' && councilView === 'map') ? 'on' : ''} onClick={() => { setLookSaved('chamber'); setCouncilView('seats'); }}>Chamber</button>
          <button className={look === 'diagram' && !(JUR.vic && chamber === 'senate' && councilView === 'map') ? 'on' : ''} onClick={() => { setLookSaved('diagram'); setCouncilView('seats'); }}>Diagram</button>
        </div>
      </div>
      <div className="pt-grp">
        <span className="pt-lab">Colour By</span>
      <div className="segctl" role="group" aria-label="Colour by">
        {(['party', 'faction', 'ideology'] as const).map((k) => (
          <button key={k} className={colourBy === k ? 'on' : ''} onClick={() => setColourBy(k)} data-tip={k === 'party' ? 'Colour and group members by party.' : k === 'faction' ? 'Colour members by their faction within their party, grouped together.' : 'Colour members from left (red) to right (blue) by their own beliefs, and sort them that way.'}>
            {k === 'party' ? 'Party' : k === 'faction' ? 'Faction' : 'Ideology'}
          </button>
        ))}
      </div>
      </div>
    </>
  );
  const binOf = (pid?: string) => Math.max(0, Math.min(6, Math.round((econOf(pid) + 10) / (20 / 6))));
  const keyOf = (party: string, pid?: string) =>
    colourBy === 'faction' ? `f:${party}:${g.parties[party]?.factions?.find((f) => f.id === g.people[pid ?? '']?.faction)?.name ?? 'Unaligned'}` : colourBy === 'ideology' ? `i:${binOf(pid)}` : `p:${party}`;
  const dimmed = (party: string, pid?: string) => !!keyHover && keyOf(party, pid) !== keyHover && `p:${party}` !== keyHover;
  const hoverProps = (k: string) => ({ onMouseEnter: () => setKeyHover(k), onMouseLeave: () => setKeyHover(null), className: `parl-key-i ${keyHover === k ? 'on' : ''}` });
  /** the key for the colouring in use: factions within each party, or the left-right scale */
  const modeKey = (list: { party: string; pid?: string }[]) => {
    if (colourBy === 'faction') {
      const m = new Map<string, { name: string; col: string; n: number; party: string; pkey: string }>();
      for (const x of list) {
        if (!x.pid || !g.people[x.pid]) continue;
        const fid = g.people[x.pid].faction;
        const name = g.parties[x.party]?.factions?.find((f) => f.id === fid)?.name ?? 'Unaligned';
        const k = x.party + ':' + name;
        const e = m.get(k) ?? { name, col: factionColour(g.parties[x.party], fid), n: 0, party: g.parties[x.party]?.short ?? x.party, pkey: x.party };
        e.n++;
        m.set(k, e);
      }
      return (
        <div className="parl-key">
          <b className="parl-key-h">Factions</b>
          {[...m.values()].sort((a, b) => b.n - a.n).map((e) => (
            <span key={e.party + e.name} {...hoverProps(`f:${e.pkey}:${e.name}`)}>
              <i style={{ background: e.col }} /> {e.name} <span className="muted">{e.party}</span> <b className="num">{e.n}</b>
            </span>
          ))}
        </div>
      );
    }
    if (colourBy === 'ideology') {
      const bins = IDEO.map(() => 0);
      for (const x of list) if (x.pid) bins[Math.max(0, Math.min(6, Math.round((econOf(x.pid) + 10) / (20 / 6))))]++;
      const names = ['Far Left', 'Left', 'Centre-Left', 'Centre', 'Centre-Right', 'Right', 'Far Right'];
      return (
        <div className="parl-key">
          <b className="parl-key-h">Ideology</b>
          {IDEO.map((c, i) => (
            <span key={c} {...hoverProps(`i:${i}`)}>
              <i style={{ background: c }} /> {names[i]} <b className="num">{bins[i]}</b>
            </span>
          ))}
        </div>
      );
    }
    return null;
  };
  const ideoLegend = colourBy === 'ideology' && (
    <div className="legend">
      <span className="tiny">Left</span>
      {IDEO.map((c) => <span key={c} style={{ width: 14, height: 9, background: c, display: 'inline-block' }} />)}
      <span className="tiny">Right</span>
    </div>
  );
  const order = ['GRN', 'SOC', 'AJP', 'LCA', 'ALP', 'IND', 'CA', 'KAP', 'OTH', 'ONP', 'TOP', 'FF', 'LBT', 'PF', 'ACP', 'SFF', 'CIT', 'NEW', 'NAT', 'LNP', 'LIB', 'CLP'];
  const rank = (p: string) => (JUR.mmp ? (seatOrder().includes(p) ? seatOrder().indexOf(p) : 5.5) : order.includes(p) ? order.indexOf(p) : 9.5);
  const toggle = (
    <div className="pt-grp">
      <span className="pt-lab">Chamber</span>
    <div className="segctl" role="group" aria-label="Chamber">
      <button className={chamber === 'house' ? 'on' : ''} onClick={() => setChamber('house')} data-noloc>{JUR.state && !JUR.nation ? 'Assembly' : 'House'}</button>
      {!JUR.unicameral && <button className={chamber === 'senate' ? 'on' : ''} onClick={() => setChamber('senate')} data-noloc>{JUR.upperShort}</button>}
    </div>
    </div>
  );
  if (chamber === 'senate' && !JUR.unicameral) {
    const senators = Object.values(g.people)
      .filter((p) => p.senate && p.alive && !p.retired)
      .sort((a, b) => rank(a.party) - rank(b.party) || subKey(a.id).localeCompare(subKey(b.id)) || a.senate!.state.localeCompare(b.senate!.state));
    const pts = hemicyclePoints(senators.length, JUR.state ? 4 : 5, 320, 320, 150, 34);
    const counts: Record<string, number> = {};
    for (const p of senators) counts[p.party] = (counts[p.party] ?? 0) + 1;
    const hp = hover ? g.people[hover] : null;
    const govSenate = senators.filter((p) => (gov.bloc === 'labor' ? p.party === 'ALP' : ['LIB', 'LNP', 'NAT', 'CLP'].includes(p.party))).length;
    return (
      <main className="map-area parliament-view">
        <div className="map-tools">
          {toggle}
          {lookToggle}
          <span className="pt-cap">Government senators {govSenate} of {senators.length} · {Math.floor(JUR.upperTotal / 2) + 1} votes to pass a bill</span>
        </div>
        {JUR.vic && councilView === 'map' ? <VicCouncilMap g={g} /> : look === 'chamber' ? (
          <Chamber
            upper
            room={JUR.presidential || JUR.id === 'usst' ? { kind: 'usSenate', theme: 'usSenate' } : undefined}
            leanOf={leanOfParty}
            hover={hover}
            onHover={setHover}
            onClick={(id) => openWiki(`person:${id}`)}
            caption={captionFor(govSenate, senators.length).replace('majority of', 'Senate majority of').replace(/short of a majority$/, 'short of a majority in the upper house')}
            members={senators.map((p) => ({ id: p.id, dim: dimmed(p.party, p.id), party: p.party, color: colourOf(p.party, p.id), side: sideOf(p.party), player: p.isPlayer, label: `${personName(p)} (${g.parties[p.party]?.short ?? p.party}, ${p.senate!.state})` }))}
          />
        ) : (
        <svg viewBox="0 0 640 360" className="hemicycle" role="img" aria-label="Senate seating">
          {senators.map((p, i) => (
            <circle
              key={p.id}
              cx={pts[i]?.x}
              cy={pts[i]?.y}
              r={11}
              fill={colourOf(p.party, p.id)}
              fillOpacity={dimmed(p.party, p.id) ? 0.12 : 1}
              stroke={p.isPlayer ? '#e5b62b' : hover === p.id ? '#17201c' : '#fff'}
              strokeWidth={p.isPlayer ? 4 : hover === p.id ? 2.5 : 1.2}
              opacity={p.senate!.cls === 'next' ? 1 : 0.92}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHover(p.id)}
              onClick={() => openWiki(`person:${p.id}`)}
            />
          ))}
          <line x1="320" y1="40" x2="320" y2="335" stroke="#17201c" strokeDasharray="4 4" opacity="0.3" />
          <text x="320" y="352" textAnchor="middle" fontSize="12" fill="#6b7a73">
            Majority: {Math.floor(JUR.upperTotal / 2) + 1} of {JUR.upperTotal}
          </text>
        </svg>
        )}
        {modeKey(senators.map((p) => ({ party: p.party, pid: p.id })))}
        <div className="legend">
          {Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .map(([p, n]) => (
              <span key={p} {...hoverProps(`p:${p}`)}>
                <PartyDot id={p} size={9} /> {g.parties[p]?.short ?? p} <b className="num">{n}</b>
              </span>
            ))}
        </div>
        <div className="region-line small">
          {hp ? `${personName(hp)}${hp.isPlayer ? ' (you)' : ''}, Senator for ${hp.senate!.state} (${g.parties[hp.party]?.short ?? hp.party}) · ${hp.senate!.cls === 'next' ? 'term ends at the next election' : 'continuing to the election after next'}. Click to open their page.` : 'Hover a senator to see who they are.'}
        </div>
      </main>
    );
  }
  // the Speaker sits in the chair, not on the benches
  const speaker = g.speakerId ? g.people[g.speakerId] : undefined;
  const speakerSeat = speaker?.seatId && g.seats[speaker.seatId]?.memberId === speaker.id ? speaker.seatId : undefined;
  const frontIds = new Set([...gov.ministry, ...gov.shadow].map((m) => m.personId).concat([gov.pmId, gov.oppLeaderId, gov.deputyId, gov.oppDeputyId]));
  const isFront = (x: { memberId: string }) => frontIds.has(x.memberId);
  const seats = SEATS.map((d) => g.seats[d.id]).filter((x) => x.id !== speakerSeat).sort((a, b) => rank(a.holder) - rank(b.holder) || subKey(a.memberId).localeCompare(subKey(b.memberId)));
  const rawPts = hemicyclePoints(seats.length, JUR.state ? 6 : 8, 320, 320, 120, 24);
  // within each party's block of the diagram, the front bench takes the inner rows
  const pts = (() => {
    const out = [...rawPts];
    let i = 0;
    while (i < seats.length) {
      let j = i;
      while (j < seats.length && seats[j].holder === seats[i].holder) j++;
      const block = rawPts.slice(i, j).sort((a, b) => Math.hypot(a.x - 320, a.y - 320) - Math.hypot(b.x - 320, b.y - 320) || b.a - a.a);
      const order = seats.slice(i, j).map((x, k) => ({ x, k })).sort((a, b) => Number(isFront(b.x)) - Number(isFront(a.x)) || a.k - b.k);
      order.forEach(({ k }, n) => (out[i + k] = block[n]));
      i = j;
    }
    return out;
  })();
  // the American and Canadian houses are drawn as their own rooms; Australia and New Zealand keep the horseshoe
  const chamberRoom = JUR.nordic ? (() => { const k = ({ no: 'storting', se: 'riksdag', dk: 'folketing', fi: 'eduskunta', kh: 'rodthsaphea' } as const)[JUR.nordic!]; return { kind: k, theme: k }; })() : JUR.presidential || JUR.id === 'usst' ? ({ kind: 'usHouse', theme: 'usHouse' } as const) : JUR.id === 'ca' ? ({ kind: 'commons', theme: 'commons' } as const) : JUR.id === 'caprov' ? ({ kind: 'commons', theme: CA_PROV_CODE === 'QC' ? 'qc' : 'prov' } as const) : undefined;
  const markOf = (memberId: string) => (memberId === gov.pmId ? 'PM' : memberId === gov.oppLeaderId ? 'L' : undefined);
  const counts: Record<string, number> = {};
  for (const s of seats) counts[s.holder] = (counts[s.holder] ?? 0) + 1;
  if (speakerSeat) counts[g.seats[speakerSeat].holder] = (counts[g.seats[speakerSeat].holder] ?? 0) + 1;
  const hs = hover ? g.seats[hover] : null;
  return (
    <main className="map-area parliament-view">
      <div className="map-tools">
        {toggle}
        {lookToggle}
        <span className="pt-cap">{JUR.presidential ? `House of Representatives · ${Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] === 'ALP' ? 'Democratic' : 'Republican'} majority` : blocPolitics() ? `${govName} ${gov.type === 'majority' ? 'Majority' : 'Minority'}${govParties.length > 1 ? ' Coalition' : ''} Government` : `${gov.bloc === 'labor' ? 'Labor' : COAL_NAME[JUR.id]} ${gov.type} government`} · {MAJORITY} {blocPolitics() ? 'Seats For A Majority' : 'seats for a majority'}</span>
      </div>
      {look === 'chamber' ? (
        <Chamber
          room={chamberRoom}
          leanOf={leanOfParty}
          hover={hover}
          onHover={setHover}
          onClick={(id) => {
            const st = g.seats[id];
            openWiki(st.vacant ? `seat:${id}` : `person:${st.memberId}`);
          }}
          caption={captionFor(seats.filter((x) => govParties.includes(x.holder)).length + (speakerSeat && govParties.includes(g.seats[speakerSeat].holder) ? 1 : 0), SEATS.length)}
          members={seats.map((x) => ({ id: x.id, dim: dimmed(x.holder, x.memberId), party: x.holder, color: x.vacant ? partyColor(g, x.holder) : colourOf(x.holder, x.memberId), side: sideOf(x.holder), vacant: x.vacant, player: g.people[x.memberId]?.isPlayer, front: isFront(x), mark: x.vacant ? undefined : markOf(x.memberId), label: x.vacant ? `${SEAT_BY_ID[x.id].name} (vacant)` : `${personName(g.people[x.memberId])}, ${x.id.startsWith('list-') ? 'List MP' : SEAT_BY_ID[x.id].name} (${g.parties[x.holder]?.short ?? x.holder})` }))}
          speaker={speaker && speakerSeat ? { id: speakerSeat, color: partyColor(g, g.seats[speakerSeat].holder), label: `${personName(speaker)}, Speaker of the House (${g.parties[speaker.party]?.short ?? speaker.party})` } : undefined}
        />
      ) : JUR.canada ? (
        <CommonsPlan
          hover={hover}
          onHover={setHover}
          onClick={(id) => {
            const st = g.seats[id];
            openWiki(st.vacant ? `seat:${id}` : `person:${st.memberId}`);
          }}
          leaderLabel={JUR.id === 'ca' ? 'PM' : 'P'}
          caption={`${speaker && speakerSeat ? 'The Speaker in the chair · ' : ''}${MAJORITY} seats for a majority`}
          members={seats.map((x) => ({ id: x.id, dim: dimmed(x.holder, x.memberId), party: x.holder, color: x.vacant ? partyColor(g, x.holder) : colourOf(x.holder, x.memberId), side: sideOf(x.holder), vacant: x.vacant, player: g.people[x.memberId]?.isPlayer, front: isFront(x), mark: x.vacant ? undefined : markOf(x.memberId), label: x.vacant ? `${SEAT_BY_ID[x.id].name} (vacant)` : `${personName(g.people[x.memberId])}, ${SEAT_BY_ID[x.id].name} (${g.parties[x.holder]?.short ?? x.holder})` }))}
        />
      ) : (
      <svg viewBox="0 0 640 360" className="hemicycle" role="img" aria-label="House of Representatives seating">
        {seats.map((s, i) => (
          <circle key={s.id} cx={pts[i].x} cy={pts[i].y} r={JUR.state ? (s.vacant ? 9 : 10.5) : s.vacant ? 7 : 8.5} fill={s.vacant ? '#ffffff' : colourOf(s.holder, s.memberId)} fillOpacity={dimmed(s.holder, s.memberId) ? 0.12 : 1} stroke={hover === s.id ? '#17201c' : s.vacant ? partyColor(g, s.holder) : g.people[s.memberId]?.isPlayer ? '#e5b62b' : '#fff'} strokeWidth={hover === s.id ? 2 : s.vacant ? 2.2 : g.people[s.memberId]?.isPlayer ? 3 : 1} strokeDasharray={s.vacant ? '3 2' : undefined} style={{ cursor: 'pointer' }} onMouseEnter={() => setHover(s.id)} onClick={() => openWiki(s.vacant ? `seat:${s.id}` : `person:${s.memberId}`)} />
        ))}
        <line x1="320" y1="70" x2="320" y2="300" stroke="#17201c" strokeDasharray="4 4" opacity="0.3" />
        {speaker && speakerSeat && (
          // the Speaker's chair, at the open end of the chamber
          <g style={{ cursor: 'pointer' }} onMouseEnter={() => setHover(speakerSeat)} onClick={() => openWiki(`person:${speaker.id}`)}>
            <rect x={306} y={300} width={28} height={22} rx={5} fill="#e7ece9" stroke="#9aa6a0" />
            <circle cx={320} cy={311} r={JUR.state ? 10.5 : 8.5} fill={partyColor(g, g.seats[speakerSeat].holder)} stroke={hover === speakerSeat ? '#17201c' : '#fff'} strokeWidth={hover === speakerSeat ? 2 : 1} />
          </g>
        )}
        <text x="320" y="352" textAnchor="middle" fontSize="12" fill="#6b7a73">
          {speaker && speakerSeat ? 'Speaker in the chair · ' : ''}Majority line: {MAJORITY}
        </text>
      </svg>
      )}
      {modeKey(seats.map((x) => ({ party: x.holder, pid: x.memberId })))}
      <div className="legend">
        {Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .map(([p, n]) => (
            <span key={p} {...hoverProps(`p:${p}`)}>
              <PartyDot id={p} size={9} /> {g.parties[p]?.short ?? p} <b className="num">{n}</b>
            </span>
          ))}
        {seats.some((s) => s.vacant) && (
          <span className="row tiny" style={{ gap: 4 }}>
            <span style={{ width: 9, height: 9, borderRadius: '50%', border: '1.5px dashed #6b7a73', display: 'inline-block' }} /> Vacant <b className="num">{seats.filter((s) => s.vacant).length}</b>
          </span>
        )}
      </div>
      {JUR.presidential && <UsLeaders g={g} />}
      {blocPolitics() && <BlocView g={g} />}
      <div className="region-line small">{hs ? (hs.vacant ? `${SEAT_BY_ID[hs.id].name} is vacant (last held by ${g.parties[hs.holder]?.short}). Click to open the seat.` : `${personName(g.people[hs.memberId])}, Member for ${SEAT_BY_ID[hs.id].name} (${g.parties[hs.holder]?.short}). Click to open their page.`) : 'Hover a seat to see its member.'}</div>
    </main>
  );
}

export { pct, signed };

/** The leaders of Congress, both chambers. */
function UsLeaders({ g }: { g: GameState }) {
  const rows = leadershipRows(g);
  // a leader's name opens their page: record, votes, and what the player can do with them
  const openPerson = (id: string) => useStore.getState().openWiki(`person:${id}`);
  if (!rows.length) return null;
  return (
    <div className="usl">
      {(['House', 'Senate'] as const).filter((ch) => rows.some((r) => r.chamber === ch)).map((ch) => (
        <div key={ch} className="usl-col">
          <b className="usl-h">{ch === 'House' ? 'House leadership' : 'Senate leadership'}</b>
          {rows.filter((r) => r.chamber === ch).map((r) => {
            const p = g.people[r.personId];
            return (
              <div key={r.title + r.personId} className="usl-row">
                <PartyDot id={r.party} size={8} />
                <span className="usl-t">{r.title}</span>
                {p ? <button className="usl-name" onClick={() => openPerson(p.id)} title="Open their profile">{p.first} {p.last}{p.isPlayer ? ' (you)' : ''}</button> : <b>—</b>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/**
 * The Westminster seating diagram New Zealand's Parliament is drawn with: the government benches
 * on one side of the aisle, the opposition on the other, the crossbench at the far end and the
 * Speaker's chair at the head. Each party keeps its own block of columns; its ministers (or
 * spokespeople) take the front row of that block, its other MPs sit behind them.
 */
function WestminsterDiagram({ seats, order, color, hover, onHover, onOpen, speaker }: {
  seats: { id: string; party: string; side: 'gov' | 'opp' | 'cross'; front: boolean; vacant: boolean; player: boolean }[];
  order: (side: 'gov' | 'opp') => string[];
  color: (party: string) => string;
  hover: string | null;
  onHover: (id: string | null) => void;
  onOpen: (id: string) => void;
  speaker?: { id: string; color: string };
}) {
  const ROWS = 4;
  const AISLE = 180;
  const X0 = 82;
  const DX = 23;
  const DY = 25;
  const placed: { id: string; party: string; x: number; y: number; vacant: boolean; player: boolean }[] = [];
  const bench = (side: 'gov' | 'opp') => {
    let col = 0;
    const sign = side === 'gov' ? -1 : 1;
    const mine = seats.filter((x) => x.side === side);
    const parties = [...order(side), ...new Set(mine.map((x) => x.party))].filter((p, i, a) => a.indexOf(p) === i);
    for (const p of parties) {
      const ms = mine.filter((x) => x.party === p);
      if (!ms.length) continue;
      const cols = Math.ceil(ms.length / ROWS);
      // the block's seats, front row first, nearest the Speaker first
      const slots: { x: number; y: number }[] = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < cols; c++) slots.push({ x: X0 + (col + c) * DX, y: AISLE + sign * (34 + r * DY) });
      const people = [...ms.filter((x) => x.front), ...ms.filter((x) => !x.front)];
      people.forEach((m, i) => placed.push({ ...m, ...slots[i] }));
      col += cols;
    }
    return col;
  };
  const gc = bench('gov');
  const oc = bench('opp');
  // the crossbench: a curve closing the far end of the chamber
  const cross = seats.filter((x) => x.side === 'cross');
  const endX = X0 + Math.max(gc, oc) * DX + 14;
  cross.forEach((m, i) => {
    const t = cross.length === 1 ? 0.5 : i / (cross.length - 1);
    const a = -Math.PI / 2 + t * Math.PI;
    placed.push({ ...m, x: endX + 26 * Math.cos(a) * (1 + (i % 2) * 0.9), y: AISLE + 120 * Math.sin(a) });
  });
  const W = Math.max(640, endX + 70);
  return (
    <svg viewBox={`0 0 ${W} 360`} className="hemicycle westminster" role="img" aria-label="House of Representatives seating">
      {placed.map((s) => (
        <circle
          key={s.id}
          cx={s.x}
          cy={s.y}
          r={s.vacant ? 8 : 9.5}
          fill={s.vacant ? '#fff' : color(s.party)}
          stroke={hover === s.id ? '#17201c' : s.vacant ? color(s.party) : s.player ? '#e5b62b' : '#fff'}
          strokeWidth={hover === s.id ? 2 : s.player ? 3 : 1}
          strokeDasharray={s.vacant ? '3 2' : undefined}
          style={{ cursor: 'pointer' }}
          onMouseEnter={() => onHover(s.id)}
          onClick={() => onOpen(s.id)}
        />
      ))}
      {speaker && (
        <g style={{ cursor: 'pointer' }} onMouseEnter={() => onHover(speaker.id)} onClick={() => onOpen(speaker.id)}>
          <circle cx={36} cy={AISLE} r={12} fill="#fff" stroke={speaker.color} strokeWidth={4} />
          <text x={36} y={AISLE + 28} textAnchor="middle" fontSize="10" fill="#6b7a73" fontWeight={700} letterSpacing="0.06em">
            SPEAKER
          </text>
        </g>
      )}
      <text x={X0} y={AISLE - 34 - ROWS * DY - 4} fontSize="11" fill="#6b7a73" fontWeight={700}>GOVERNMENT</text>
      <text x={X0} y={AISLE + 34 + ROWS * DY + 12} fontSize="11" fill="#6b7a73" fontWeight={700}>OPPOSITION</text>
    </svg>
  );
}

/** Where the player travelled: this week's stops joined by flight arcs, last week's faded. */
export function TravelLine({ g, zoom = 1 }: { g: GameState; zoom?: number }) {
  const trail = g.player.trail ?? [];
  if (!trail.length) return null;
  const home = g.people[g.player.personId]?.seatId;
  // a city seat is drawn in its inset, where it can be seen, rather than as a speck on the main map
  const pt = (id: string) => {
    const l = GEO.seats[id]?.label as Record<string, [number, number]> | undefined;
    if (!l) return undefined;
    const inset = Object.keys(l).find((k) => k !== 'main');
    return (inset ? l[inset] : l.main) as [number, number];
  };
  // marks keep roughly the same size on screen as the map zooms
  const r = GEO.width / 190 / Math.max(1, zoom);
  const weeks = [trail.filter((x) => x.date < g.date && x.date >= addDays(g.date, -7)), trail.filter((x) => x.date === g.date)];
  return (
    <g className="travel-line" style={{ pointerEvents: 'none' }}>
      <defs>
        <marker id="tl-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#111" />
        </marker>
      </defs>
      {weeks.map((list, wi) => {
        // every week starts from home
        const stops = [home, ...list.map((x) => x.seatId)].filter((x, i, a) => x && pt(x) && (i === 0 || x !== a[i - 1])) as string[];
        if (stops.length < 2 && wi === 0) return null;
        const faded = wi === 0;
        return (
          <g key={wi} opacity={faded ? 0.28 : 1}>
            {stops.slice(1).map((id, i) => {
              const [x1, y1] = pt(stops[i])!;
              const [x2, y2] = pt(id)!;
              const dx = x2 - x1;
              const dy = y2 - y1;
              const len = Math.hypot(dx, dy) || 1;
              const bend = Math.min(len * 0.25, GEO.width / 12);
              const cx = (x1 + x2) / 2 - (dy / len) * bend;
              const cy = (y1 + y2) / 2 + (dx / len) * bend;
              return <path key={i} d={`M${x1},${y1} Q${cx},${cy} ${x2},${y2}`} fill="none" stroke="#111" strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" markerEnd="url(#tl-arrow)" />;
            })}
            {stops.map((id, i) => {
              const [x, y] = pt(id)!;
              const label = list.filter((s) => s.seatId === id).map((s) => s.label).join(' · ');
              return (
                <g key={id + i}>
                  <circle cx={x} cy={y} r={i === 0 ? r * 0.8 : r} fill={i === 0 ? '#111' : '#fff'} stroke="#111" strokeWidth={1.6} vectorEffect="non-scaling-stroke">
                    <title>{`${SEAT_BY_ID[id]?.name ?? id}${i === 0 ? ' (home)' : ''}${label ? `: ${label}` : ''}${faded ? ` · week of ${fmtDate(addDays(g.date, -7))}` : ''}`}</title>
                  </circle>
                  {i > 0 && (
                    <text x={x} y={y + r * 0.38} textAnchor="middle" fontSize={r * 1.1} fontWeight={800} fill="#111">
                      {i}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}
