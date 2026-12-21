import { govPoll } from '../engine/helpers';
import { NightBar } from '../ui/NightBar';
import { listSystemText } from '../engine/listpr';
import { memberColor, leadColor, partyRank, electorateId, sideOf, blocName } from '../ui/listMap';
import { blocPolitics } from '../engine/mmp';
import { useSticky } from '../ui/useSticky';
import { BallotBox } from './MainMenu';
import { seatPartyVote } from '../engine/seatPartyVote';
import { SYSTEM_INFO, systemOf } from '../engine/electoral';
import { allocate, mmpBlocs, listElectorates } from '../engine/mmp';
import { nightPartyVote } from '../engine/night';
import { NzNightPanel, NzListBoard, NZ_ABBR } from './NightNz';
import { ownPollParties } from '../engine/newParty';
import { isMobileNow } from '../ui/useMobile';
import { tint } from '../ui/theme';
import { COAL_NAME, COAL_SHORT, JUR, coalParty, localZone, nightOffset } from '../engine/jur';
import { HcCountGraphic, HcPanelLeft, useHcNightView } from './NightHc';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { GeoMap, GEO } from '../ui/GeoMap';
import { Icon, partyColor, shade } from '../ui/common';
import { PrefRace } from '../ui/PrefCount';
import { SenateFeature, SenatePanels, SenateStateGraphic, SenateStatesMap, SenateTally, useNightSenate } from './NightSenate';
import { Avatar } from '../ui/Avatar';
import { LogoMark } from '../ui/Logo';
import { SeatCard, ListSeatCard, abbr, type SeatCardRow } from '../ui/SeatCard';
import { advanceNight, tally, nightTpp, nightPrimary, nightPrimaryVotes, countedPct, CLOSE } from '../engine/night';
import { finishElection } from '../engine/election';
import { SEATS, SEAT_BY_ID, STATES, STATE_NAMES, MAJORITY, lastFederal, normalise, heldMargin, hareClarkPeople } from '../engine/model';
import { fullName } from '../engine/people';
import { nightTalk } from './nightTalk';
import { hcBallot } from '../engine/hcBallot';
import { isCoalition } from '../data/parties';
import { nationalTwoParty, contestHolder } from '../engine/model';
import { milestoneNotes } from '../ui/timesNotes';
import { liveData } from '../ui/timesData';
import { LiveButtons, LiveMap, type BoothColour, type Layer } from '../ui/LiveMap';
import { US_STATE } from '../data/us';
import { UsNightMap, UsRaceBoard, UsRaceCard, UsTally, usOffices, type UsOffice } from './UsNight';
import { UsCanvas } from './UsCanvas';

/** The seats counted on the night (an MMP list place is filled from the party vote, not counted). */
const NSEATS = () => SEATS.filter((d) => !d.list);
import type { GameState, NightSeat } from '../engine/types';

export const SPEEDS = [
  { v: 0, label: 'Pause' },
  { v: 0.1, label: '0.1×' },
  { v: 0.5, label: '0.5×' },
  { v: 1, label: '1×' },
  { v: 5, label: '5×' },
  { v: 20, label: '20×' },
];
export const TICK_MS = 250;
export const MIN_PER_TICK = 0.5; // at 1×: two counting minutes per second

export type Theme = 'light' | 'dark';
export function savedTheme(): Theme {
  try {
    return localStorage.getItem('elected:nightTheme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

const STATUS: Record<NightSeat['status'], string> = {
  awaiting: 'No results',
  leading: 'Leading',
  likely: 'Likely',
  called: 'Called',
  tooClose: 'Too close to call',
  won: 'Won',
};

/** The United States: the party that held the House going into the election. */
function lastFederalHouse(g: GameState) {
  const n: Record<string, number> = {};
  for (const d of SEATS) {
    const h = contestHolder(g, d.id);
    n[h] = (n[h] ?? 0) + 1;
  }
  return (n.ALP ?? 0) > (n.LIB ?? 0) ? 'ALP' : 'LIB';
}

export function clock24(clock: number) {
  // (the night's clock starts at 1080 wherever the polls close: read it in local time)
  const m = (((clock + nightOffset()) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = Math.floor(m % 60);
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

const blocOf = (p: string) => (p === 'ALP' ? 'ALP' : isCoalition(p) ? 'LNP' : p === 'GRN' ? 'GRN' : 'OTH');

export interface TickerItem {
  id: string;
  text: string;
  breaking: boolean;
}

/** Upsets, milestones, swings and commentary for the news ticker, derived from the night so far. */
function tickerItems(g: GameState): TickerItem[] {
  const n = g.night!;
  const last = lastFederal(g)!;
  const out: TickerItem[] = [];
  const govBloc = govPoll(g);
  const nm = (b: string) => ({ ALP: 'Labor', LNP: 'the Coalition', GRN: 'the Greens', OTH: 'the crossbench' } as Record<string, string>)[b] ?? b;
  // calls, with the banner commentary
  for (const c of n.calls.slice(0, 24)) {
    const prev = last.seats[c.seatId];
    const holder = g.seats[c.seatId];
    const member = g.people[holder.memberId];
    const margin = heldMargin(prev, contestHolder(g, c.seatId)) ?? 0;
    const d = SEAT_BY_ID[c.seatId];
    if (c.gain) {
      const loserRole = member?.office && !/Member/.test(member.office) ? member.office : undefined;
      const big = margin > 5 || !!loserRole;
      const text = loserRole
        ? `${loserRole} ${fullName(member)} set to lose ${d.name} to ${g.parties[c.party]?.short}`
        : big
          ? `UPSET: ${g.parties[c.party]?.short} snatches ${d.name} (${d.state}), overturning a ${margin.toFixed(1)}% margin`
          : `${g.parties[c.party]?.short} GAIN ${d.name} (${d.state}) from ${g.parties[contestHolder(g, c.seatId)]?.short ?? 'the incumbent'}: ${seatCommentary(g, c.seatId)}`;
      out.push({ id: c.seatId + c.minute, text, breaking: big });
    } else if (/reversed|doubtful/.test(c.text)) out.push({ id: c.seatId + c.minute, text: c.text, breaking: true });
    else out.push({ id: c.seatId + c.minute, text: `${d.name} (${d.state}): ${seatCommentary(g, c.seatId)}`, breaking: false });
  }
  // the state of the count
  const t = tally(n);
  const sum = (o: Record<string, number>, b: string) => Object.entries(o).filter(([p]) => blocOf(p) === b).reduce((a, [, v]) => a + v, 0);
  const counted = countedPct(n);
  if (counted > 0.5) {
    const blocs = (['ALP', 'LNP', 'GRN', 'OTH'] as const).map((b) => ({ b, won: sum(t.won, b), ahead: sum(t.won, b) + sum(t.likely, b) + sum(t.leading, b) }));
    const lead = [...blocs].sort((a, b) => b.ahead - a.ahead)[0];
    out.push({ id: 'count' + Math.floor(n.clock / 15), text: `${counted.toFixed(1)}% of the national vote counted · ${blocs.map((x) => `${x.b === 'LNP' ? COAL_SHORT[JUR.id] : x.b} ${x.won} won (${x.ahead} ahead)`).join(' · ')}`, breaking: false });
    if (lead.ahead >= MAJORITY) out.push({ id: 'maj' + lead.b, text: `${nm(lead.b)[0].toUpperCase()}${nm(lead.b).slice(1)} ahead in ${lead.ahead} seats: enough for a majority if the leads hold`, breaking: lead.won >= MAJORITY });
    else if (lead.ahead >= MAJORITY - 6) out.push({ id: 'near' + lead.b, text: `${nm(lead.b)[0].toUpperCase()}${nm(lead.b).slice(1)} within ${MAJORITY - lead.ahead} seats of a majority`, breaking: false });
    const changed = NSEATS().filter((d) => n.seats[d.id].projection && n.seats[d.id].status !== 'awaiting' && n.seats[d.id].projection!.winner !== contestHolder(g, d.id)).length;
    if (changed) out.push({ id: 'chg' + changed, text: `${changed} seat${changed === 1 ? '' : 's'} ${changed === 1 ? 'is' : 'are'} set to change hands`, breaking: false });
  }
  const nat = tppSwing(g);
  const twoNow = counted > 0.5 && !JUR.mmp && !JUR.noTpp ? nationalTwoParty(nightPrimary(n)) : undefined;
  const nmb = (k: string) => ({ ALP: 'Labor', COAL: 'the Coalition', ONP: 'One Nation', GRN: 'the Greens' } as Record<string, string>)[k] ?? g.parties[k]?.short ?? k;
  if (twoNow && !twoNow.classic) out.push({ id: '2cp' + twoNow.a + twoNow.b + Math.round(twoNow.pct), text: `A new national contest: ${nmb(twoNow.a)} ${twoNow.pct.toFixed(1)} v ${nmb(twoNow.b)} ${(100 - twoNow.pct).toFixed(1)} after preferences, with ${nmb([twoNow.a, twoNow.b].find((x) => x !== 'ALP' && x !== 'COAL') ?? twoNow.b)} in the final two`, breaking: true });
  else if (nat && nat.seats >= 5 && !JUR.presidential && !JUR.canada && !JUR.noTpp) out.push({ id: 'sw' + Math.round(nat.swing * 10), text: `Two-party swing of ${Math.abs(nat.swing).toFixed(1)}% to ${nat.swing >= 0 ? 'Labor' : 'the Coalition'} across ${nat.seats} seats with results${(nat.swing >= 0) === (govBloc === 'ALP') ? ': the government on track' : ': the government under pressure'}`, breaking: false });
  const prim = nightPrimary(n);
  for (const b of (JUR.presidential || JUR.canada || !g.parties.ONP ? ['GRN', 'IND'] : ['GRN', 'ONP', 'IND']) as ('GRN' | 'ONP' | 'IND')[]) {
    const v = prim[b];
    const pv = (last.primary as Record<string, number>)[b];
    if (v && pv !== undefined && Math.abs(v - pv) >= 1) out.push({ id: 'pr' + b + Math.round(v), text: `${JUR.nordic && b !== 'IND' ? g.parties[b]?.short ?? b : ({ GRN: 'Greens', ONP: 'One Nation', IND: 'Independents' } as Record<string, string>)[b]} ${JUR.noTpp ? 'vote share' : 'primary vote'} ${v > pv ? 'up' : 'down'} ${Math.abs(v - pv).toFixed(1)} to ${v.toFixed(1)}%`, breaking: false });
  }
  // the leaders' own seats, and the closest contests
  for (const [role, pid] of [['Prime Minister', g.government.pmId], ['Opposition Leader', g.government.oppLeaderId]] as const) {
    const p = g.people[pid];
    const sid = p?.seatId;
    const ns = sid ? n.seats[sid] : undefined;
    if (!p || !sid || !ns?.projection) continue;
    const mine = ns.projection.tcp.find((x) => x.party === p.party);
    if (!mine) continue;
    out.push({ id: 'ldr' + pid + Math.round(mine.pct), text: `${role} ${fullName(p)} ${mine.pct >= 55 ? 'comfortably ahead' : mine.pct >= 50 ? 'narrowly ahead' : 'TRAILING'} in ${SEAT_BY_ID[sid].name} on ${mine.pct.toFixed(1)}%`, breaking: mine.pct < 50 });
  }
  // the night's biggest movers, the player's own seat, and new faces on the crossbench
  const moved = NSEATS()
    .map((d) => ({ d, p: n.seats[d.id].projection, r: last.seats[d.id] }))
    .filter((x) => x.p && x.p.tpp !== undefined && x.r && n.seats[x.d.id].countedTotal > n.seats[x.d.id].formalTotal * 0.3)
    .map((x) => ({ ...x, sw: x.p!.tpp! - x.r!.tppAlp }))
    .sort((a, b) => Math.abs(b.sw) - Math.abs(a.sw))[0];
  if (moved && Math.abs(moved.sw) >= 4 && !JUR.mmp && !JUR.hareClark) out.push({ id: 'big' + moved.d.id + Math.round(moved.sw), text: `Biggest swing so far: ${Math.abs(moved.sw).toFixed(1)}% to ${moved.sw > 0 ? 'Labor' : 'the Coalition'} in ${moved.d.name} (${moved.d.state})`, breaking: false });
  const mine = g.people[g.player.personId];
  const ms = mine?.seatId ? n.seats[mine.seatId] : undefined;
  if (ms?.projection && g.seats[mine.seatId!]?.candidates?.[mine.party] === mine.id) {
    const lead = ms.projection.winner === mine.party;
    out.push({ id: 'me' + (lead ? 'y' : 'n') + Math.round(ms.countedTotal / Math.max(1, ms.formalTotal) * 10), text: `${SEAT_BY_ID[mine.seatId!].name}: ${fullName(mine)} ${lead ? 'ahead' : 'behind'} with ${Math.round((ms.countedTotal / Math.max(1, ms.formalTotal)) * 100)}% counted`, breaking: !lead });
  }
  const minorGains = NSEATS().filter((d) => {
    const p = n.seats[d.id].projection;
    return p && n.seats[d.id].status !== 'awaiting' && p.winner !== contestHolder(g, d.id) && !['ALP', 'LIB', 'NAT', 'LNP', 'CLP'].includes(p.winner);
  });
  if (minorGains.length) out.push({ id: 'mg' + minorGains.length, text: `The crossbench grows: ${minorGains.slice(0, 3).map((d) => `${g.parties[n.seats[d.id].projection!.winner]?.short ?? 'Independent'} ahead in ${d.name}`).join(' · ')}`, breaking: false });
  const close = NSEATS().filter((d) => n.seats[d.id].status === 'tooClose').slice(0, 3);
  for (const d of close) out.push({ id: 'tc' + d.id, text: `${d.name}: ${seatCommentary(g, d.id)}`, breaking: false });
  // the newsroom's milestone write-ups (10, 15, 20, 30, 50, 75 per cent and the end of the night)
  const ld = liveData(g);
  (ld ? milestoneNotes(g, ld) : [])
    .slice(0, 3)
    .reverse()
    .forEach((m, i) => out.unshift({ id: `ms${m.mark}-${i}`, text: `${m.mark === 100 ? 'COUNT COMPLETE' : `${m.mark}% COUNTED`}: ${m.text}`, breaking: m.mark === 20 || m.mark === 100 }));
  // Canada's polls close from east to west
  if (JUR.id === 'ca') {
    const stages: [number, string][] = [[1080, 'Polls have closed in Newfoundland and Labrador'], [1110, 'Polls have closed in the Maritimes: Nova Scotia, New Brunswick and Prince Edward Island'], [1230, 'Polls have closed from Québec to Alberta: the bulk of the country is now counting'], [1260, 'Polls have closed in British Columbia and Yukon: voting is over across Canada']];
    for (const [at, text] of stages) if (n.clock >= at && n.clock < at + 30) out.unshift({ id: 'close' + at, text, breaking: false });
    return out;
  }
  for (const st of JUR.state ? [STATES[0]] : (['WA', 'SA', 'NSW'] as const)) {
    if (n.clock >= (JUR.state ? 1080 : CLOSE[st]) && n.clock < (JUR.state ? 1080 : CLOSE[st]) + 40) out.unshift({ id: 'close' + st, text: JUR.state ? `Polls have closed across ${JUR.name}` : st === 'NSW' ? 'Polls have closed in the eastern states' : `Polls have now closed in ${STATE_NAMES[st]}`, breaking: false });
  }
  return out;
}

export function ElectionNightScreen() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const save = useStore((s) => s.save);
  const night = g.night!;
  const [speed, setSpeed] = useState(0);
  const [theme, setThemeState] = useState<Theme>(savedTheme);
  const setTheme = (t: Theme) => {
    setThemeState(t);
    try {
      localStorage.setItem('elected:nightTheme', t);
    } catch {
      /* storage unavailable */
    }
  };
  const [intro, setIntro] = useState(night.clock <= 1080 && night.calls.length === 0);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [panels, setPanels] = useState(() => !isMobileNow() && !(typeof window !== 'undefined' && window.matchMedia?.('(max-width: 1100px)').matches));
  const [chamber, setChamber] = useState<'house' | 'senate' | 'governor' | 'president'>(() => (JUR.id === 'us' && night.us?.races.some((r) => r.office === 'president') ? 'president' : 'house'));
  const [usCard, setUsCard] = useState<string | null>(null);
  const usOff = chamber !== 'house' && JUR.presidential ? (chamber as UsOffice) : null;
  const [openState, setOpenState] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  // the street-level live map, with a seat's results graphic hovering over it
  const [liveOn, setLiveOn] = useSticky<boolean>('nightLiveMap', false);
  const [liveLayer, setLiveLayer] = useSticky<Layer>('nightLiveLayer', 'booths');
  const [liveColour, setLiveColour] = useSticky<BoothColour>('nightLiveColour', 'primary');
  const canLive = !JUR.hareClark;
  const live = liveOn && canLive && chamber === 'house' && !intro;
  const liveD = useMemo(() => (live ? liveData(g) : null), [live, night.clock, night.calls.length]);
  // list PR: the map by party or by bloc (who leads each constituency as the count stands)
  const [blocMap, setBlocMap] = useSticky<boolean>('mainMapBloc', false);
  const mapSwitch = canLive ? (
    <div className="en-mapswitch" role="group" aria-label="Map">
      <button className={!liveOn ? 'on' : ''} onClick={() => setLiveOn(false)}>Seat Map</button>
      <button className={liveOn ? 'on' : ''} onClick={() => setLiveOn(true)}>Live Map</button>
    </div>
  ) : JUR.listPR ? (
    <div className="en-mapswitch" role="group" aria-label="Colour by" data-noloc>
      <button className={!blocMap ? 'on' : ''} onClick={() => setBlocMap(false)}>Party</button>
      <button className={blocMap ? 'on' : ''} onClick={() => setBlocMap(true)}>Bloc</button>
    </div>
  ) : null;
  const senate = useNightSenate(g);
  const me = g.people[g.player.personId];
  const last = lastFederal(g)!;
  const nightOver = night.done || night.clock >= (JUR.presidential ? 1770 : 1560);

  useEffect(() => {
    if (!speed || intro) return;
    const t = setInterval(() => {
      const st = useStore.getState().game!.night!;
      const cap = JUR.presidential ? 1780 : 1600;
      if (st.clock >= cap) return;
      act((d) => advanceNight(d, d.night!, Math.min(cap, d.night!.clock + speed * MIN_PER_TICK)));
    }, TICK_MS);
    return () => clearInterval(t);
  }, [speed, intro]);

  const t = tally(night);
  const tpp = nightTpp(g, night);
  const prim = nightPrimary(night);
  const primVotes = nightPrimaryVotes(night);
  const counted = countedPct(night);
  const sum = (o: Record<string, number>, b: string) => Object.entries(o).filter(([p]) => blocOf(p) === b).reduce((a, [, v]) => a + v, 0);
  // MMP: the House the party vote and the electorates add up to, as the count stands
  const nzPv = JUR.mmp ? nightPartyVote(night) : null;
  const nzProj = nzPv && nzPv.counted > 20 ? allocate(nzPv.vote, listElectorates(t.total)) : null;
  const tallyBox = JUR.mmp
    ? // every party in the projected House, each bloc together: Right, Left, then the rest
      [...mmpBlocs().right, ...mmpBlocs().left, ...Object.keys(nzProj?.total ?? {}).filter((p) => !mmpBlocs().right.includes(p) && !mmpBlocs().left.includes(p) && (nzProj?.total[p] ?? 0) > 0)].filter((p) => g.parties[p] || (nzProj?.total[p] ?? 0) > 0).map((b) => ({ b, won: nzProj?.total[b] ?? 0, all: nzProj?.total[b] ?? 0 }))
    : seatGroups(t);
  const inDoubt = JUR.mmp ? t.undecided : NSEATS().length - tallyBox.reduce((a, x) => a + x.won, 0);
  const nzMaj = nzProj ? Math.floor(nzProj.house / 2) + 1 : MAJORITY;
  const nzBlocs = nzProj ? { right: mmpBlocs().right.reduce((a, p) => a + (nzProj.total[p] ?? 0), 0), left: mmpBlocs().left.reduce((a, p) => a + (nzProj.total[p] ?? 0), 0) } : null;
  const winner = JUR.mmp
    ? nzBlocs && nzPv!.counted > 55 && (nzBlocs.right >= nzMaj || nzBlocs.left >= nzMaj)
      ? { b: nzBlocs.right >= nzMaj ? 'LNP' : 'ALP', won: Math.max(nzBlocs.right, nzBlocs.left) }
      : undefined
    : tallyBox.find((x) => x.won >= MAJORITY);

  const prevHolder = (id: string) => contestHolder(g, id);
  const flipped = (id: string) => {
    const s = night.seats[id];
    return !!s.projection && s.status !== 'awaiting' && s.projection.winner !== prevHolder(id);
  };
  const fill = (id: string) => {
    const s = night.seats[id];
    if (!s.projection) return theme === 'dark' ? tint('#33433d') : tint('#d3dbd7');
    // list PR: a member's circle is too small for a hatch, and the map can show blocs
    if (JUR.listPR) return memberColor(g, s.projection.winner, blocMap);
    if (flipped(id)) return `url(#${flipPatternId(s.projection.winner, prevHolder(id))})`;
    return partyColor(g, s.projection.winner);
  };
  // ---- swing maps: two-party preferred, two-candidate preferred and one party's primary vote
  const [mapMode0, setMapMode] = useSticky<MapMode>('nightMap', 'result');
  // a mode this parliament has no use for (a two-party swing in an American count) shows the result
  const mapMode: MapMode = modesFor().includes(mapMode0) ? mapMode0 : 'result';
  const [primParty, setPrimParty] = useState('ALP');
  const [arrows, setArrows] = useState(false);
  const [arrowTip, setArrowTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const swingOf = (id: string) => nightSwing(g, night, last, id, mapMode === 'result' || mapMode === 'partyvote' ? (JUR.mmp || JUR.hareClark || JUR.fptp ? 'primary' : 'tpp') : mapMode, primParty);
  const blank = theme === 'dark' ? '#2b3631' : '#e4e8e6';
  // New Zealand's party vote map: each electorate in the colour of the party that leads its party vote
  const natPv = JUR.mmp ? nightPartyVote(night) : null;
  const pvFill = (id: string) => {
    const s = night.seats[id];
    if (!natPv?.counted || !s.projection) return theme === 'dark' ? tint('#33433d') : tint('#d3dbd7');
    const pv = Object.entries(seatPartyVote(id, natPv.vote, false, g)).sort((a, b) => b[1] - a[1]);
    const [lead, second] = pv;
    return mix(blank, partyColor(g, lead[0]).startsWith('#') ? partyColor(g, lead[0]) : '#888888', Math.min(1, 0.35 + (lead[1] - (second?.[1] ?? 0)) / 30));
  };
  const modeFill = (id: string) => {
    if (mapMode === 'result') return fill(id);
    if (mapMode === 'partyvote') return pvFill(id);
    const sw = swingOf(id);
    if (!sw) return theme === 'dark' ? tint('#33433d') : tint('#d3dbd7');
    return mix(blank, sw.color, Math.min(1, Math.abs(sw.v) / SWING_CAP));
  };
  const modeOpacity = (id: string) => (mapMode === 'result' ? opacity(id) : night.seats[id].projection ? 1 : 0.6);
  const flipPairs = useMemo(() => {
    const set = new Map<string, [string, string]>();
    for (const d of NSEATS()) if (flipped(d.id)) set.set(night.seats[d.id].projection!.winner + '|' + prevHolder(d.id), [night.seats[d.id].projection!.winner, prevHolder(d.id)]);
    return [...set.values()];
  }, [night.clock, night.calls.length]);
  const nat = tppSwing(g);
  const projTpp = nat ? last.tpp + nat.swing : tpp;
  // a new two-party contest when a third party outpolls Labor or the Coalition
  const two = counted0(prim) ? nationalTwoParty(prim) : { a: 'ALP', b: 'COAL', pct: 50, classic: true };
  const twoPct = two.classic ? projTpp : two.pct;
  const opacity = (id: string) => {
    const s = night.seats[id];
    return !s.projection ? 1 : s.status === 'won' || s.status === 'called' ? 1 : s.status === 'likely' ? 0.72 : 0.4;
  };
  const stroke = (id: string) => (night.seats[id].status === 'tooClose' ? '#e2b23a' : undefined);
  // list PR: members in chamber order within their constituency, and each constituency in its leader's colour
  const rankOf = useMemo(() => (JUR.listPR ? partyRank() : undefined), [g.parties]);
  const nightRank = rankOf ? (id: string) => (night.seats[id].projection ? rankOf(night.seats[id].projection!.winner) : 999) : undefined;
  const firstOf = useMemo(() => {
    const m: Record<string, string> = {};
    if (JUR.listPR) for (const d of NSEATS()) if (d.electorate && !m[electorateId(d.id)]) m[electorateId(d.id)] = d.id;
    return m;
  }, []);
  const nightWash = JUR.listPR
    ? (eid: string) => {
        const c = night.seats[firstOf[eid]]?.counted ?? {};
        return Object.values(c).some((v) => v > 0) ? leadColor(g, c, blocMap) : theme === 'dark' ? '#33433d' : '#d3dbd7';
      }
    : undefined;
  const items = useMemo(() => tickerItems(g), [night.calls.length, Math.floor(night.clock / 5)]);
  const breaking = items.find((i) => i.breaking);

  const keySeats = useMemo(
    () =>
      NSEATS().filter((d) => {
        const r = last.seats[d.id];
        return r && (heldMargin(r, g.seats[d.id].holder) ?? 0) < 4.5;
      }).map((d) => d.id),
    [last],
  );

  const jumping = useRef(false);
  const finish = () => {
    act((d) => finishElection(d));
    save('autosave');
  };

  // the United States: the night on the blank canvas (screens/UsCanvas.tsx)
  if ((JUR.id === 'us' || JUR.id === 'usst') && night.us)
    return (
      <UsCanvas
        g={g}
        night={night}
        theme={theme}
        setTheme={setTheme}
        speed={intro ? 0 : speed}
        setSpeed={(v) => { if (v) setIntro(false); setSpeed(v); }}
        chamber={chamber}
        setChamber={setChamber}
        nightOver={nightOver}
        finish={finish}
        onSeat={setOpen}
        jump={(to) => {
          // run the count forward a quarter of an hour at a time, so the map fills in and the night's charts keep their shape
          setIntro(false);
          if (jumping.current) return;
          jumping.current = true;
          const step = () => {
            const n = useStore.getState().game?.night;
            if (!n || n.clock >= to || useStore.getState().game?.phase !== 'electionNight') return void (jumping.current = false);
            act((d) => advanceNight(d, d.night!, Math.min(to, d.night!.clock + 15)));
            requestAnimationFrame(step);
          };
          step();
        }}
        seatCard={open ? <SeatGraphic g={g} id={open} theme={theme} onClose={() => setOpen(null)} /> : null}
      />
    );

  return (
    <div className={`en ${theme}`}>
      <header className="en-top">
        <div className="en-brand">
          <LogoMark size={46} />
          <div>
            <div className="en-name">Elected</div>
            <div className="en-sub">Election night {new Date(night.date).getFullYear()} · {chamber === 'house' ? 'House of Representatives' : chamber === 'governor' ? 'Governors' : chamber === 'president' ? 'President' : 'Senate'}</div>
          </div>
        </div>
        <div className="en-controls">
          <div className="segctl" role="group" aria-label="Chamber">
            <button className={chamber === 'house' ? 'on' : ''} onClick={() => setChamber('house')} data-noloc>{JUR.state && !JUR.nation ? 'Assembly' : 'House'}</button>
            {JUR.presidential
              ? usOffices(night).map((o) => (
                  <button key={o} className={chamber === o ? 'on' : ''} onClick={() => setChamber(o)} data-noloc>
                    {o === 'senate' ? 'Senate' : o === 'governor' ? 'Governors' : 'President'}
                  </button>
                ))
              : !JUR.unicameral && <button className={chamber === 'senate' ? 'on' : ''} onClick={() => setChamber('senate')} data-noloc>{JUR.state ? 'Council' : 'Senate'}</button>}
          </div>
          <div className="segctl" role="group" aria-label="Count speed">
            {SPEEDS.map((s) => (
              <button key={s.v} className={speed === s.v ? 'on' : ''} onClick={() => setSpeed(s.v)} aria-label={s.label}>
                {s.v === 0 ? <Icon name="pause" size={13} /> : s.label}
              </button>
            ))}
          </div>
          <button className="btn" onClick={() => act((d) => advanceNight(d, d.night!, 1600))} disabled={night.clock >= 1600}>
            Skip To Midnight
          </button>
          <div className="segctl" role="group" aria-label="Colour theme">
            <button className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}>Light</button>
            <button className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')}>Dark</button>
          </div>
          <button className="btn" onClick={() => useStore.getState().setNightView('web')} title="The Elected Times: the night as a live results web page">Web Page Results</button>
          <button className="btn" onClick={() => setPanels(!panels)}>{panels ? 'Hide Panels' : 'Show Panels'}</button>
          <button className="btn primary" onClick={finish}>
            {nightOver ? 'Declare The Result' : 'Skip To The Result'} <Icon name="fwd" size={15} />
          </button>
        </div>
      </header>

      <div className={`en-stage ${live ? 'en-stage-live' : ''}`}>
        {live && liveD ? (
          <div className="en-live">
            <LiveMap
              g={g}
              d={liveD}
              seats={liveD.seats}
              sel={open}
              setSel={() => {}}
              mode="result"
              shiftKind="two"
              layer={liveLayer}
              colour={liveColour}
              rail={<div className="tt-map-tabs"><LiveButtons layer={liveLayer} setLayer={setLiveLayer} colour={liveColour} setColour={setLiveColour} /></div>}
              renderSeat={(id, close) => <SeatGraphic g={g} id={id} theme={theme} inline onClose={close} />}
            />
            <div className="en-live-rail tt-map-tabs">
              {mapSwitch}
              <LiveButtons layer={liveLayer} setLayer={setLiveLayer} colour={liveColour} setColour={setLiveColour} />
            </div>
          </div>
        ) : chamber === 'house' ? (
          <GeoMap
            key={intro ? 'pre' : 'live'}
            fill={modeFill}
            opacity={modeOpacity}
            stroke={stroke}
            theme={theme}
            defs={<FlipPatterns g={g} pairs={flipPairs} />}
            svgOverlay={arrows ? <SwingArrows g={g} dark={theme === 'dark'} swing={(id) => nightSwing(g, night, last, id, 'tpp', primParty)} onHover={(id, pos) => setArrowTip(id && pos ? { id, ...pos } : null)} /> : null}
            animateIn
            highlight={new Set(me.seatId ? [me.seatId] : [])}
            selected={open}
            onSelect={(id) => setOpen(id)}
            onHover={(id, pos) => setHover(id && pos ? { id, ...pos } : null)}
            rank={nightRank}
            wash={nightWash}
            overlay={arrowTip ? <ArrowTip g={g} id={arrowTip.id} x={arrowTip.x} y={arrowTip.y} dark={theme === 'dark'} /> : hover ? <NightHover g={g} id={hover.id} x={hover.x} y={hover.y} dark={theme === 'dark'} /> : null}
          />
        ) : usOff ? (
          <UsNightMap g={g} night={night} office={usOff} theme={theme} onOpen={setUsCard} />
        ) : (
          <SenateStatesMap g={g} view={senate} theme={theme} onOpen={setOpenState} />
        )}
        {usOff && panels && <UsRaceBoard g={g} night={night} office={usOff} onOpen={setUsCard} />}
        {usCard && <UsRaceCard g={g} night={night} id={usCard} onClose={() => setUsCard(null)} />}
        {chamber === 'house' && !live && <MapModes extra={intro ? null : mapSwitch} g={g} mode={mapMode} setMode={setMapMode} party={primParty} setParty={setPrimParty} arrows={arrows} setArrows={setArrows} blank={blank} />}
        {winner && chamber === 'house' && !live && (
          <div className="en-banner" style={{ background: winner.b === 'ALP' ? partyColor(g, 'ALP') : winner.b === 'LNP' ? partyColor(g, coalParty()) : '#20908a' }}>
            {JUR.presidential
              ? `${winner.b === 'ALP' ? 'Democrats' : 'Republicans'} ${(winner.b === 'ALP' ? 'ALP' : 'LIB') === lastFederalHouse(g) ? 'hold' : 'win'} the House`
              : JUR.mmp
              ? winner.b === 'LNP'
                ? 'The Right can form a government'
                : 'The Left can form a government'
              : winner.b === 'ALP'
                ? g.government.bloc === 'labor'
                  ? 'Labor retains government'
                  : 'Labor wins government'
                : winner.b === 'LNP'
                  ? g.government.bloc === 'coalition'
                    ? 'Coalition retains government'
                    : 'Coalition wins government'
                  : 'Crossbench majority'}
            <span>{JUR.mmp ? `Projected: ${winner.won} of ${nzProj?.house ?? 120} seats` : JUR.presidential ? `Projected: ${winner.won} of 435 seats` : `Projected majority: ${winner.won} seats`}</span>
          </div>
        )}
        {panels && chamber === 'senate' && !JUR.presidential && <SenatePanels g={g} view={senate} onOpen={setOpenState} />}
        {panels && chamber === 'house' && !live && (
          <>
            <aside className="en-panel en-left">
              <div className="en-ph">Seat Calls</div>
              <div className="en-calls">
                {night.calls.length === 0 && <div className="tiny muted">No seats called yet.</div>}
                {night.calls.slice(0, 40).map((c, i) => (
                  <button key={i} className={`en-call ${c.gain ? 'gain' : ''}`} onClick={() => setOpen(c.seatId)}>
                    <span className="sq" style={{ background: partyColor(g, c.party) }} />
                    <span className="grow">{c.text}</span>
                    <span className="tiny muted num">{clock24(c.minute)}</span>
                  </button>
                ))}
              </div>
              {JUR.hareClark ? <HcLeft g={g} onOpen={setOpen} /> : <>
              <div className="en-ph">Key Seats</div>
              <div className="en-keys">
                {[...(me.seatId && !keySeats.includes(me.seatId) ? [me.seatId] : []), ...keySeats].map((id) => {
                  const s = night.seats[id];
                  const p = s.projection;
                  return (
                    <button key={id} className={`en-key ${id === me.seatId ? 'mine' : ''}`} onClick={() => setOpen(id)}>
                      <span className="grow">{SEAT_BY_ID[id].name}{id === me.seatId ? ' (yours)' : ''}</span>
                      <span className="tiny num muted">{((s.countedTotal / s.formalTotal) * 100).toFixed(0)}%</span>
                      {p ? (
                        <span className="en-chip" style={{ background: partyColor(g, p.winner) }}>
                          {abbr(g, p.winner)} {(JUR.mmp || JUR.fptp || JUR.hareClark ? (s.counted[p.winner] ?? 0) / Math.max(1, s.countedTotal) * 100 : p.tcp[0].pct).toFixed(1)}
                        </span>
                      ) : (
                        <span className="en-chip off">—</span>
                      )}
                      <span className={`status s-${s.status}`}>{STATUS[s.status]}</span>
                    </button>
                  );
                })}
              </div>
              </>}
            </aside>
            {JUR.mmp ? (
              <aside className="en-panel en-right" data-noloc>
                <NzNightPanel g={g} pv={nzPv!} proj={nzProj} last={last} onList={() => setListOpen(true)} />
                {listOpen && nzProj && (
                  <NzListBoard
                    g={g}
                    proj={nzProj}
                    final={nightOver}
                    onClose={() => setListOpen(false)}
                    winnerOf={(id) => {
                      const ns = night.seats[id];
                      return ns?.projection ? { party: ns.projection.winner, settled: ns.status === 'called' || ns.status === 'won' } : undefined;
                    }}
                  />
                )}
              </aside>
            ) : (
            <aside className="en-panel en-right">
              {/* no two-party count in America or Canada: first past the post, every party on its own vote */}
              {!JUR.noTpp && (
                <>
              <div className="en-ph">{JUR.presidential ? 'House Popular Vote: Democrats v Republicans' : two.classic ? 'Two-Party Preferred' : `Two-Candidate Preferred: ${blocShortName(g, two.a)} v ${blocShortName(g, two.b)}`}</div>
              <div className="en-tpp">
                <div className="en-tpp-bar">
                  <i style={{ width: `${twoPct ?? 50}%`, background: blocColour(g, two.a) }} />
                  <i style={{ width: `${100 - (twoPct ?? 50)}%`, background: blocColour(g, two.b) }} />
                  <span className="en-tpp-mid" />
                </div>
                <div className="row between small">
                  <b>{blocAbbr(two.a)} {twoPct ? twoPct.toFixed(1) : '—'}%</b>
                  <span className="muted tiny">{JUR.presidential ? 'share of the two-party House vote' : two.classic ? `projected · last time ${last.tpp.toFixed(1)}` : 'a new contest: not Labor v Coalition'}</span>
                  <b>{blocAbbr(two.b)} {twoPct ? (100 - twoPct).toFixed(1) : '—'}%</b>
                </div>
                {twoPct && primVotes.total > 0 ? (
                  <div className="row between tiny muted num">
                    <span>{Math.round((twoPct / 100) * primVotes.total).toLocaleString()} votes</span>
                    <span>{Math.round(((100 - twoPct) / 100) * primVotes.total).toLocaleString()} votes</span>
                  </div>
                ) : null}
                {!JUR.presidential && !JUR.canada && <Swingometer g={g} swing={nat ? nat.swing : null} />}
              </div>
                </>
              )}
              <div className="en-ph">Primary Vote ({counted.toFixed(1)}% Counted)</div>
              {(JUR.presidential ? ['ALP', 'COAL', 'GRN', 'LBT', 'IND', 'OTH'] : JUR.canada ? (['ALP', 'COAL', ...ownPollParties(g), 'GRN', 'IND', 'OTH'] as string[]) : (['ALP', 'COAL', 'GRN', 'ONP', ...ownPollParties(g), 'IND', 'OTH'] as string[])).filter((b, i, a) => a.indexOf(b) === i && (b !== 'ONP' || !!g.parties.ONP) && (!JUR.presidential || b === 'ALP' || b === 'COAL' || prim[b] || primVotes.votes[b]) && (!JUR.nordic || ((prim[b] ?? 0) > 0 || (primVotes.votes[b] ?? 0) > 0))).map((b) => {
                const prev = (last.primary as Record<string, number>)[b] ?? 0;
                const v = prim[b];
                const col = b === 'COAL' ? partyColor(g, coalParty()) : b === 'OTH' ? '#8a8f98' : partyColor(g, b);
                return (
                  <div key={b} className="en-prim">
                    <span className="sq" style={{ background: col }} />
                    <span className="grow small">{nordicName(g, b) ?? ({ ALP: 'Labor', COAL: COAL_NAME[JUR.id], GRN: 'Greens', ONP: 'One Nation', IND: 'Independents', OTH: 'Others' } as Record<string, string>)[b] ?? g.parties[b]?.short ?? b}</span>
                    <span className="num tiny muted en-votes">{primVotes.votes[b] ? Math.round(primVotes.votes[b]).toLocaleString() : ''}</span>
                    <b className="num small">{v ? v.toFixed(1) : '—'}</b>
                    <span className={`num tiny ${v && v - prev >= 0 ? 'up' : 'down'}`}>{v ? `${v - prev >= 0 ? '+' : '−'}${Math.abs(v - prev).toFixed(1)}` : ''}</span>
                  </div>
                );
              })}
              {!JUR.noTpp && <div className="en-ph">{JUR.vic ? 'Two-Party Swing by Region' : 'Two-Party Swing by State'}</div>}
              {!JUR.noTpp && STATES.map((st) => {
                const sw = stateSwing(g, st);
                return (
                  <div key={st} className="swing-row">
                    <span className="tiny" style={{ width: 34 }}>{st}</span>
                    <div className="swing-track">
                      <span className="swing-mid" />
                      {sw !== null && <span className="swing-fill" style={{ left: sw >= 0 ? '50%' : `${50 + Math.max(-50, sw * 5)}%`, width: `${Math.min(50, Math.abs(sw) * 5)}%`, background: sw >= 0 ? partyColor(g, 'ALP') : partyColor(g, coalParty()) }} />}
                    </div>
                    <span className="num tiny" style={{ width: 38, textAlign: 'right' }}>{sw === null ? (night.clock < (JUR.presidential ? US_STATE[st]?.close ?? 1200 : JUR.state ? 1080 : CLOSE[st]) ? 'open' : '—') : `${sw >= 0 ? '+' : '−'}${Math.abs(sw).toFixed(1)}`}</span>
                  </div>
                );
              })}
            </aside>
            )}
          </>
        )}
      </div>

      <footer className="en-lower">
        <div className="en-third">
          {usOff ? (
            <UsTally g={g} night={night} office={usOff} />
          ) : chamber === 'senate' ? (
            <SenateTally g={g} view={senate} />
          ) : (
          <div className="en-tally" aria-label="Seat tally">
            <div className="en-tally-row">
              {tallyBox.map((x) => (
                <div key={x.b} className={`en-tally-cell ${tallyBox.length > 6 ? 'tight' : ''}`} title={x.b === 'OTH' ? 'Independents and others' : x.b === 'LNP' ? COAL_NAME[JUR.id] : g.parties[x.b]?.name ?? x.b} style={{ background: JUR.mmp ? partyColor(g, x.b) : x.b === 'LNP' ? partyColor(g, coalParty()) : x.b === 'OTH' ? '#7b8580' : partyColor(g, x.b), ...(JUR.mmp && x.b === 'ACTNZ' ? { color: '#1b1405' } : {}) }}>
                  <span>{JUR.mmp ? NZ_ABBR[x.b] ?? x.b : x.b === 'LNP' ? COAL_SHORT[JUR.id] : x.b === 'OTH' ? 'OTH' : tallyAbbr(g, x.b)}</span>
                  <b className="num">{x.won}</b>
                </div>
              ))}
            </div>
            <div className="en-doubt">
              <span className="en-tgt">Target <b className="num">{JUR.mmp ? nzMaj : MAJORITY}</b></span>
              <span>{JUR.mmp ? (nzProj ? `${nzProj.house} seats` : 'Awaiting the party vote') : `${inDoubt} in doubt`}</span>
            </div>
          </div>
          )}
          {chamber === 'senate' && !JUR.presidential ? <SenateFeature g={g} view={senate} onOpen={setOpenState} /> : <Feature g={g} keySeats={keySeats} counted={counted} onOpen={setOpen} />}
          <div className="en-clock">
            <div className="en-clock-box">
              <span className="en-clock-k">ELECTED</span>
              <b className="num">{clock24(night.clock)}</b>
              <span>{JUR.state ? localZone(JUR.id, g.night?.date ?? g.electionDate) : 'AEST'}</span>
            </div>
            <div className="en-votes-box">
              <LogoMark size={22} />
              <span><b>{JUR.mmp ? 'NZ' : JUR.presidential ? 'AMERICA' : (JUR.name.length > 10 ? JUR.code : JUR.name).toUpperCase()}</b> VOTES</span>
            </div>
          </div>
        </div>
        {(JUR.listPR || JUR.mmp) && chamber === 'house' && !intro && <NightBar g={g} />}
        <Ticker items={items} breaking={breaking} />
      </footer>

      {intro && (
        <div className="en-intro">
          <div className="en-intro-card">
            {JUR.id === 'nz' ? <BallotBox kind="nz" cast={false} className="en-intro-box" /> : <LogoMark size={120} />}
            <div className="en-intro-kicker">{new Date(night.date + 'T00:00:00Z').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</div>
            <h1>Election Night</h1>
            <p>{JUR.listPR ? `Polls have closed across ${JUR.name}. ${listSystemText()} The count is reported constituency by constituency; the bar below follows every party’s vote and seats, and the members coming and going.` : JUR.id !== 'nz' && (JUR.mmp || JUR.fptp || (JUR.hareClark && !['tas', 'act'].includes(JUR.id))) ? `The first count under ${SYSTEM_INFO[systemOf()].name.toLowerCase()}. ${SYSTEM_INFO[systemOf()].desc}` : JUR.mmp ? 'Polls close at 7pm across New Zealand. Advance votes are counted first and released from 7:30pm, then the election-day votes as each voting place finishes. Every voter has two votes: the electorate vote decides the 72 local contests first past the post, and the party vote decides how many seats each party gets in all, topped up from its list.' : JUR.hareClark ? `Polls close at 6pm across ${JUR.name}. Every ${JUR.id === 'tas' ? 'division' : 'electorate'} elects ${JUR.hareClark} members by Hare-Clark: a party wins a seat for each quota (a ${Math.round(100 / (JUR.hareClark + 1) * 10) / 10}% share), and the last places go to preferences.` : JUR.state && !JUR.nsw && !JUR.vic && !JUR.qld ? `Polls close at 6pm across ${JUR.name}. Booths report as they finish counting, and every vote is counted to the final two candidates.` : JUR.qld ? 'Polls close at 6pm across Queensland. Booths report as they finish counting, and every vote is counted to the final two candidates.' : JUR.vic ? 'Polls close at 6pm across Victoria. Booths report as they finish counting, and every vote is counted to the final two candidates.' : JUR.nsw ? 'Polls close at 6pm across New South Wales. Booths report as they finish counting; with optional preferential voting, many ballots exhaust before the final count.' : 'Polls close at 6pm in the eastern states, 6:30pm AEST in South Australia and the Northern Territory, and 8pm AEST in Western Australia. Booths report as they finish counting.'}</p>
            <button
              className="btn primary lg"
              onClick={() => {
                setIntro(false);
                setSpeed(1);
              }}
            >
              Start The Count <Icon name="fwd" />
            </button>
          </div>
        </div>
      )}
      {open && <SeatGraphic g={g} id={open} theme={theme} onClose={() => setOpen(null)} />}
      {openState && <SenateStateGraphic g={g} st={openState} view={senate} theme={theme} onClose={() => setOpenState(null)} />}
    </div>
  );
}

function stateSwing(g: GameState, st: string) {
  return tppSwing(g, st)?.swing ?? null;
}

// ---------------------------------------------------------------- hover card
export function nightRows(g: GameState, id: string): { primaries: SeatCardRow[]; tcp: SeatCardRow[] } {
  const ns = g.night!.seats[id];
  const cands = g.seats[id].candidates;
  const pct = normalise(ns.counted);
  const primaries = Object.entries(ns.counted)
    // a party with no candidate and no votes is not on the ballot
    .filter(([party, v]) => v > 0 || !!cands[party])
    .sort((a, b) => b[1] - a[1])
    .map(([party, v]) => ({ party, personId: cands[party], votes: Math.round(v), pct: pct[party] }));
  let tcp: SeatCardRow[] = [];
  // first past the post (New Zealand): the electorate vote alone decides it, no head-to-head
  // and Hare-Clark (Tasmania, the ACT) elects by quota: no two-candidate count either
  if (JUR.mmp || JUR.fptp || JUR.hareClark) return { primaries, tcp };
  const tot = ns.tcpCounted[0] + ns.tcpCounted[1];
  // the hover card shows the same two-candidate figure as the seat graphic: the projection
  if (ns.projection && tot > 0) {
    tcp = ns.projection.tcp.map((t) => ({ party: t.party, personId: cands[t.party], votes: Math.round((t.pct / 100) * ns.countedTotal), pct: t.pct }));
  } else if (tot > 0) {
    tcp = ns.pair
      .map((party, i) => ({ party, personId: cands[party], votes: Math.round(ns.tcpCounted[i]), pct: (ns.tcpCounted[i] / tot) * 100 }))
      .sort((a, b) => b.pct - a.pct);
  }
  return { primaries, tcp };
}

function NightHover({ g, id, x, y, dark }: { g: GameState; id: string; x: number; y: number; dark: boolean }) {
  const ns = g.night!.seats[id];
  const { primaries, tcp } = nightRows(g, id);
  const counted = ((ns.countedTotal / ns.formalTotal) * 100).toFixed(1);
  // a multi-member constituency: every party's vote, share and seats, and the blocs' totals
  const e = SEAT_BY_ID[id]?.electorate;
  if (e && (JUR.listPR || JUR.hareClark) && primaries.length) {
    const places = SEATS.filter((d) => d.electorate === e);
    const k = places.length;
    const seats: Record<string, number> = {};
    for (const pl of places) {
      const w = g.night!.seats[pl.id]?.projection?.winner;
      if (w) seats[w] = (seats[w] ?? 0) + 1;
    }
    const rows = primaries.filter((r) => r.votes > 0 || (seats[r.party] ?? 0) > 0).map((r) => ({ party: r.party, votes: r.votes * k, pct: r.pct, seats: seats[r.party] ?? 0 }));
    const blocs = blocPolitics()
      ? (['left', 'centre', 'right'] as const)
          .map((sd) => {
            const mine = rows.filter((r) => sideOf(r.party) === sd);
            return { name: blocName(sd), color: sd === 'centre' ? '#8b929b' : partyColor(g, [...mine].sort((a2, b2) => b2.seats - a2.seats || b2.votes - a2.votes)[0]?.party ?? 'OTH'), votes: mine.reduce((a2, r) => a2 + r.votes, 0), pct: mine.reduce((a2, r) => a2 + r.pct, 0), seats: mine.reduce((a2, r) => a2 + r.seats, 0) };
          })
          .filter((b) => b.votes > 0)
          .sort((a2, b2) => b2.pct - a2.pct)
      : [];
    const called = places.filter((pl) => ['called', 'won'].includes(g.night!.seats[pl.id]?.status)).length;
    return <ListSeatCard g={g} title={e} sub={`${k} ${k === 1 ? 'seat' : 'seats'}`} blocs={blocs} rows={rows} x={x} y={y} dark={dark} note={`${counted}% counted · ${called >= k ? 'all seats called' : called ? `${called} of ${k} seats called` : 'no seat called yet'}${JUR.listPR ? ' · seats as the count stands' : ''}`} />;
  }
  if (!primaries.length) {
    const d = SEAT_BY_ID[id];
    return (
      <div className={`seatcard ${dark ? 'dark' : ''}`} style={{ left: x + 18, top: Math.max(8, y - 20) }}>
        <div className="seatcard-title">
          {d.name} <span>{d.state}</span>
        </div>
        <div className="seatcard-note">No booths have reported yet. Held by {g.parties[contestHolder(g, id)]?.short}.</div>
      </div>
    );
  }
  return <SeatCard g={g} seatId={id} primaries={primaries} tcp={tcp} x={x} y={y} dark={dark} note={`${counted}% counted · ${STATUS[ns.status]}${ns.projection ? `: ${g.parties[ns.projection.winner]?.short}` : ''}`} />;
}

// ---------------------------------------------------------------- lower third
function Feature({ g, keySeats, counted, onOpen }: { g: GameState; keySeats: string[]; counted: number; onOpen: (id: string) => void }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => x + 1), 6500);
    return () => clearInterval(t);
  }, []);
  const night = g.night!;
  const me = g.people[g.player.personId];
  const talk = useMemo(() => nightTalk(g), [night.calls.length, Math.floor(night.clock / 10)]);
  // every third turn, the panel has its say
  if (talk.length && i % 3 === 2) {
    const l = talk[Math.floor(i / 3) % talk.length];
    const c = l.speaker.party ? partyColor(g, l.speaker.party) : '#5b6670';
    return (
      <div className="en-feature en-quote" key={l.id}>
        <span className="en-q-face" style={{ background: c }}>
          {l.speaker.avatar && <Avatar spec={l.speaker.avatar} party={c} size={58} rounded={0} />}
        </span>
        <span className="en-q-body">
          <q>{l.text}</q>
          <span className="en-q-who">
            <b>{l.speaker.name}</b> <small>{l.speaker.title}</small>
          </span>
        </span>
      </div>
    );
  }
  const j = i - Math.floor((i + 1) / 3);
  const withResults = [...(me.seatId ? [me.seatId] : []), ...keySeats].filter((id) => night.seats[id].projection);
  const slot = j % (withResults.length + 1);
  const prim = nightPrimary(night);
  const last = lastFederal(g)!;
  if ((slot === 0 || withResults.length === 0) && JUR.mmp) {
    // New Zealand: the party vote, party by party
    const pv = nightPartyVote(night);
    const order = ['LIB', 'ALP', 'GRN', 'ACTNZ', 'ONP', 'TPM'].filter((p) => g.parties[p]);
    const lead = order[Math.floor(j / (withResults.length + 1)) % order.length];
    const v = pv.vote[lead];
    const was = (last.primary as Record<string, number>)[lead === 'LIB' ? 'COAL' : lead];
    const sw = v && was !== undefined ? v - was : 0;
    return (
      <div className="en-feature">
        <div className="en-fl">
          <b>{'\u2060Party Vote'}</b>
          <div className="en-counted">
            <i style={{ width: `${Math.min(100, pv.counted)}%` }} />
          </div>
          <span className="num">{pv.counted.toFixed(1)}% Counted</span>
        </div>
        <div className="en-fparty" style={{ background: partyColor(g, lead) }}>
          <span>{g.parties[lead]?.short ?? lead}</span>
          <b className="num">{v ? `${v.toFixed(1)}%` : '—'}</b>
          <em className="num">{v ? `${sw >= 0 ? '+' : '−'}${Math.abs(sw).toFixed(1)}` : ''}</em>
        </div>
      </div>
    );
  }
  if (slot === 0 || withResults.length === 0) {
    const lead = (['ALP', 'COAL', 'GRN'] as const)[Math.floor(j / (withResults.length + 1)) % 3];
    const name = nordicName(g, lead) ?? { ALP: 'Labor', COAL: COAL_NAME[JUR.id], GRN: 'Greens' }[lead];
    const col = lead === 'COAL' ? partyColor(g, coalParty()) : partyColor(g, lead);
    const v = prim[lead];
    const sw = v ? v - (last.primary as Record<string, number>)[lead] : 0;
    return (
      <div className="en-feature">
        <div className="en-fl">
          <b>{JUR.mmp ? '\u2060Electorate Vote' : 'Primary Vote'}</b>
          <div className="en-counted">
            <i style={{ width: `${Math.min(100, counted)}%` }} />
          </div>
          <span className="num">{counted.toFixed(1)}% Counted</span>
        </div>
        <div className="en-fparty" style={{ background: col }}>
          <span>{name}</span>
          <b className="num">
            {v ? `${v.toFixed(1)}%` : '—'}
            {v ? <small className="en-fvotes">{Math.round(nightPrimaryVotes(night).votes[lead] ?? 0).toLocaleString()} votes</small> : null}
          </b>
          <em className="num">{v ? `${sw >= 0 ? '+' : '−'}${Math.abs(sw).toFixed(1)}` : ''}</em>
        </div>
      </div>
    );
  }
  const id = withResults[slot - 1];
  const ns = night.seats[id];
  const d = SEAT_BY_ID[id];
  const p = ns.projection!;
  const cands = g.seats[id].candidates;
  const holder = contestHolder(g, id);
  const called = ns.status === 'called' || ns.status === 'won';
  const hc = !!JUR.hareClark && !!d.electorate;
  const hcWho = hc
    ? hareClarkPeople(g, d.electorate!, Object.fromEntries(NSEATS().filter((x) => x.electorate === d.electorate && night.seats[x.id].projection).map((x) => [x.id, night.seats[x.id].projection!.winner])))[id]
    : undefined;
  const leadP = g.people[hcWho ?? cands[p.winner]];
  const pair = orientPair(g, p.tcp);
  const hcGain = hc && (() => {
    const pl = NSEATS().filter((x) => x.electorate === d.electorate);
    return pl.filter((x) => night.seats[x.id].projection?.winner === p.winner).length > pl.filter((x) => g.seats[x.id].holder === p.winner).length;
  })();
  const verb = hc ? (called ? (hcGain && p.winner !== holder ? 'GAIN' : 'ELECTED') : 'LEADING') : ns.status === 'tooClose' ? 'CLOSE' : p.winner !== holder ? (called ? 'GAIN' : 'AHEAD') : called ? 'RETAIN' : 'AHEAD';
  const pctCounted = (ns.countedTotal / ns.formalTotal) * 100;
  // a Hare-Clark place: the electorate's parties by quotas rather than a two-candidate count
  const hcBars = hc
    ? (() => {
        const prim = normalise(ns.counted);
        const k = NSEATS().filter((x) => x.electorate === d.electorate).length;
        return Object.entries(prim)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4)
          .map(([party, pct]) => ({ party, pct, q: pct / (100 / (k + 1)) }));
      })()
    : [];
  // and its leading candidates by quotas, the way the count is read on the night
  const hcLead = hc
    ? (() => {
        const places = NSEATS().filter((x) => x.electorate === d.electorate);
        const assign = Object.fromEntries(places.filter((x) => night.seats[x.id].projection).map((x) => [x.id, night.seats[x.id].projection!.winner]));
        const people = hareClarkPeople(g, d.electorate!, assign);
        const winners = Object.fromEntries(places.map((x) => [x.id, { party: assign[x.id], personId: people[x.id] }]));
        const b = hcBallot(g, d.electorate!, ns.counted, winners, Math.max(1, Math.round(ns.countedTotal * places.length)), night.date);
        return [...b.candidates].sort((a, c) => c.votes - a.votes).slice(0, 3);
      })()
    : [];
  const fptpBars = Object.entries(ns.counted)
    .map(([party, votes]) => ({ party, votes: Math.round(votes) }))
    .sort((a, b) => b.votes - a.votes)
    .slice(0, 5);
  if (!hc && !JUR.mmp) {
    // the broadcast seat strip: the seat on white, then the final two candidates side by side; once the
    // seat is called the whole strip turns to the winner's colour
    const memberId = g.seats[id].memberId;
    const region = (STATE_NAMES[d.state] ?? d.state).toUpperCase();
    const who = (party: string) => g.people[cands[party]];
    const win = partyColor(g, p.winner);
    const winP = who(p.winner);
    const winPct = p.tcp.find((t) => t.party === p.winner)?.pct ?? 0;
    const partyWord = (g.parties[p.winner]?.short ?? p.winner).toUpperCase();
    return (
      <button className={`en-feature seat en-abc ${called ? 'called' : ''}`} onClick={() => onOpen(id)} key={id + (called ? 'c' : '')}>
        <div className="en-abc-seat">
          <span>{region}</span>
          <b>{d.name.toUpperCase()}</b>
          <em className="num">{pctCounted.toFixed(1)}% COUNTED</em>
          <i className="en-abc-prog"><i style={{ width: `${Math.min(100, pctCounted)}%` }} /></i>
        </div>
        {called ? (
          <div className="en-abc-call" style={{ background: win }}>
            <span className="en-abc-tick" style={{ color: win }}>✓</span>
            {winP && <Avatar spec={winP.avatar} party={win} size={64} rounded={0} />}
            <span className="en-abc-cn">
              <small>{partyWord} {verb === 'GAIN' ? 'GAIN' : 'RETAIN'}</small>
              <span>
                {winP ? winP.first.toUpperCase() : ''} <b>{winP ? winP.last.toUpperCase() : partyWord}</b>
                {winP?.id === memberId && <em className="mp">{JUR.presidential ? 'INC' : 'MP'}</em>}
              </span>
            </span>
            <b className="en-abc-pct num">{winPct.toFixed(1)}<small>%</small></b>
          </div>
        ) : (
          <div className="en-abc-cands">
            {pair.map((t) => {
              const person = who(t.party);
              const c = partyColor(g, t.party);
              return (
                <div key={t.party} className={`en-abc-c ${t.party === p.winner ? 'lead' : ''}`} style={{ background: c }}>
                  {person && <Avatar spec={person.avatar} party={c} size={64} rounded={0} />}
                  <span className="en-abc-cn">
                    <small>{abbr(g, t.party)}</small>
                    <span>
                      {person ? person.first.toUpperCase() : ''} <b>{person ? person.last.toUpperCase() : (g.parties[t.party]?.short ?? t.party).toUpperCase()}</b>
                      {person?.id === memberId && <em className="mp">{JUR.presidential ? 'INC' : 'MP'}</em>}
                    </span>
                  </span>
                  <b className="en-abc-pct num">{t.pct.toFixed(1)}<small>%</small></b>
                </div>
              );
            })}
          </div>
        )}
        <div className="en-abc-line">
          {ns.status === 'tooClose' && <span className="en-abc-flag">TOO CLOSE TO CALL</span>}
          <span>{seatCommentary(g, id).replace(/^Too close to call: /, '')}</span>
        </div>
      </button>
    );
  }
  return (
    <button className="en-feature seat en-sb" onClick={() => onOpen(id)}>
      <div className="en-sb-count">
        <span className="num">{pctCounted.toFixed(1)}%<small> counted</small></span>
        <div className="en-counted">
          <i style={{ width: `${pctCounted}%` }} />
        </div>
      </div>
      <div className="en-sb-seat">
        <span>{d.state}</span>
        <b>{d.name.toUpperCase()}</b>
        {hc && <small className="tiny">place {d.slot ?? ''} of {NSEATS().filter((x) => x.electorate === d.electorate).length}</small>}
      </div>
      <div className="en-sb-who" style={{ background: partyColor(g, p.winner) }}>
        {leadP && <Avatar spec={leadP.avatar} party={partyColor(g, p.winner)} size={48} rounded={0} />}
        <span className="en-sb-ab">
          {abbr(g, p.winner)}
          {called && <i aria-label="called">✓</i>}
        </span>
      </div>
      <div className="en-sb-right">
        <div className="en-sb-top">
          <b className={`en-sb-verb ${verb.toLowerCase()}`}>{verb}</b>
          <div className="en-sb-bar">
            {JUR.mmp && !hc
              ? // first past the post: the leading candidates' votes, no head-to-head count
                fptpBars.map((t) => {
                  const w = (t.votes / Math.max(1, fptpBars.reduce((a, x) => a + x.votes, 0))) * 100;
                  // the full count where it fits; just the party where it does not; nothing in a sliver
                  return (
                    <span key={t.party} style={{ width: `${w}%`, background: partyColor(g, t.party) }} title={`${g.parties[t.party]?.short ?? t.party}: ${t.votes.toLocaleString()} votes`}>
                      {w >= 8 ? abbr(g, t.party) : ''} {w >= 30 ? <b className="num">{t.votes.toLocaleString()}</b> : null}
                    </span>
                  );
                })
              : hc && hcLead.length
              ? hcLead.map((c) => {
                  const p = c.personId ? g.people[c.personId] : undefined;
                  return (
                    <span key={c.personId ?? c.name} className="en-hcc" style={{ background: partyColor(g, c.party) }}>
                      {p && <Avatar spec={p.avatar} party={partyColor(g, c.party)} size={30} rounded={0} />}
                      <span className="en-hcc-n">
                        <span>{c.name.split(' ').slice(-1)[0].toUpperCase()}</span>
                        <b className="num">
                          {c.sitting && <em>{JUR.presidential ? 'INC' : 'MP'}</em>}
                          <small>{JUR.listPR ? 'Seats' : 'Quota'}</small> {c.quotas.toFixed(2)}
                        </b>
                      </span>
                    </span>
                  );
                })
              : hc
              ? hcBars.map((t) => (
                  <span key={t.party} style={{ width: `${(t.pct / hcBars.reduce((a, x) => a + x.pct, 0)) * 100}%`, background: partyColor(g, t.party) }}>
                    {abbr(g, t.party)} <b className="num">{t.q.toFixed(2)}q</b>
                  </span>
                ))
              : pair.map((t) => (
                  <span key={t.party} style={{ width: `${t.pct}%`, background: partyColor(g, t.party) }}>
                    {abbr(g, t.party)} <b className="num">{t.pct.toFixed(1)}%</b>
                  </span>
                ))}
          </div>
        </div>
        <div className="en-sb-line">{seatCommentary(g, id)}</div>
      </div>
    </button>
  );
}

const TICKER_SPEED = 52; // pixels a second: slow enough to read

/**
 * A news ticker that scrolls steadily and never restarts. New stories join the end of the line
 * as they come in; items that have scrolled off are dropped, and when everything has been shown
 * the latest stories go round again.
 */
export function Ticker({ items }: { items: TickerItem[]; breaking?: TickerItem }) {
  const welcome: TickerItem = { id: 'w', text: 'Welcome to election night coverage. Counting begins when polls close.', breaking: false };
  const src = useRef<TickerItem[]>([]);
  src.current = items.length ? items.slice(0, 30) : [welcome];
  const [queue, setQueue] = useState<{ key: number; item: TickerItem }[]>([]);
  const trackRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const offset = useRef(0);
  const dropW = useRef(0);
  const seen = useRef(new Set<string>());
  const cursor = useRef(0);
  const nextKey = useRef(0);
  const qLen = useRef(0);
  qLen.current = queue.length;

  const pull = (): TickerItem => {
    const list = src.current;
    // the newest story nobody has seen yet goes next; otherwise go round the latest stories
    const fresh = list.find((i) => !seen.current.has(i.id));
    if (fresh) {
      seen.current.add(fresh.id);
      return fresh;
    }
    const it = list[cursor.current % list.length];
    cursor.current++;
    return it;
  };

  useLayoutEffect(() => {
    // an item scrolled off and has now been removed: shift so nothing jumps
    if (dropW.current) {
      offset.current += dropW.current;
      dropW.current = 0;
      if (rowRef.current) rowRef.current.style.transform = `translateX(${offset.current}px)`;
    }
  }, [queue]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let adding = false;
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const row = rowRef.current;
      const track = trackRef.current;
      if (row && track) {
        offset.current -= TICKER_SPEED * dt;
        row.style.transform = `translateX(${offset.current}px)`;
        const first = row.firstElementChild as HTMLElement | null;
        if (first && !dropW.current && first.offsetWidth + offset.current < 0 && qLen.current > 1) {
          dropW.current = first.offsetWidth;
          setQueue((q) => q.slice(1));
        }
        // keep the line full: always at least a screen's width of stories waiting
        if (!adding && row.scrollWidth + offset.current < track.clientWidth * 1.6) {
          adding = true;
          setQueue((q) => [...q, { key: nextKey.current++, item: pull() }]);
          requestAnimationFrame(() => (adding = false));
        }
      }
      raf = requestAnimationFrame(step);
    };
    if (!qLen.current && trackRef.current) offset.current = trackRef.current.clientWidth;
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const hot = queue.slice(0, 3).some((q) => q.item.breaking);
  return (
    <div className={`en-ticker ${hot ? 'breaking' : ''}`}>
      <span className="en-tag">{hot ? 'Breaking' : 'Latest'}</span>
      <div className="en-track" ref={trackRef}>
        <div className="en-flow" ref={rowRef}>
          {queue.map((q) => (
            <span key={q.key} className={q.item.breaking ? 'hot' : ''}>
              {q.item.text}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- swing
/** TPP swing to Labor across seats (or one state) with results, from booth-matched projections. */
export function tppSwing(g: GameState, st?: string): { swing: number; seats: number } | null {
  const night = g.night!;
  const last = lastFederal(g)!;
  let w = 0;
  let sum = 0;
  let n = 0;
  for (const d of NSEATS()) {
    if (st && d.state !== st) continue;
    const ns = night.seats[d.id];
    const r = last.seats[d.id];
    if (!ns.projection || ns.projection.tpp === undefined || !r) continue;
    const weight = ns.formalTotal;
    sum += (ns.projection.tpp - r.tppAlp) * weight;
    w += weight;
    n++;
  }
  return w ? { swing: sum / w, seats: n } : null;
}

/** A swingometer: the needle points toward the party the two-party vote is swinging to. */
export function Swingometer({ g, swing, max = 8 }: { g: GameState; swing: number | null; max?: number }) {
  const alp = partyColor(g, 'ALP');
  const coal = partyColor(g, coalParty());
  const v = swing ?? 0;
  const ang = (-Math.max(-max, Math.min(max, v)) / max) * 80; // left = to Labor
  const rad = ((ang - 90) * Math.PI) / 180;
  const nx = 100 + 74 * Math.cos(rad);
  const ny = 96 + 74 * Math.sin(rad);
  const ticks = [-8, -6, -4, -2, 0, 2, 4, 6, 8];
  return (
    <div className="swingo">
      <svg viewBox="0 0 200 112" aria-label={swing === null ? 'No swing yet' : `${Math.abs(v).toFixed(1)} per cent swing to ${v >= 0 ? 'Labor' : 'the Coalition'}`}>
        <path d="M18 96 A82 82 0 0 1 100 14 L100 96 Z" fill={alp} opacity="0.16" />
        <path d="M100 14 A82 82 0 0 1 182 96 L100 96 Z" fill={coal} opacity="0.16" />
        <path d="M18 96 A82 82 0 0 1 182 96" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" />
        {ticks.map((t) => {
          const a = ((((-t / max) * 80) - 90) * Math.PI) / 180;
          return (
            <g key={t}>
              <line x1={100 + 76 * Math.cos(a)} y1={96 + 76 * Math.sin(a)} x2={100 + 84 * Math.cos(a)} y2={96 + 84 * Math.sin(a)} stroke="currentColor" strokeOpacity="0.5" strokeWidth={t === 0 ? 2 : 1} />
              {t % 4 === 0 && (
                <text x={100 + 95 * Math.cos(a)} y={96 + 95 * Math.sin(a) + 3} fontSize="8" textAnchor="middle" fill="currentColor" opacity="0.6">
                  {Math.abs(t)}
                </text>
              )}
            </g>
          );
        })}
        {swing !== null && (
          <>
            <line x1="100" y1="96" x2={nx} y2={ny} stroke={v >= 0 ? alp : coal} strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="100" cy="96" r="6" fill={v >= 0 ? alp : coal} />
          </>
        )}
        <text x="22" y="110" fontSize="9" fill={alp} fontWeight="700">◀ Labor</text>
        <text x="178" y="110" fontSize="9" fill={coal} fontWeight="700" textAnchor="end">{COAL_SHORT[JUR.id]} ▶</text>
      </svg>
      <div className="swingo-label" style={{ color: swing === null ? undefined : v >= 0 ? alp : coal }}>
        {swing === null ? 'Awaiting Results' : Math.abs(v) < 0.05 ? 'No swing' : `${Math.abs(v).toFixed(1)}% swing to ${v >= 0 ? 'Labor' : 'the Coalition'}`}
      </div>
    </div>
  );
}


/** Stripe patterns for seats changing hands: the winner's colour over the old holder's. */
export function flipPatternId(winner: string, prev: string) {
  return `flip-${winner}-${prev}`.replace(/[^A-Za-z0-9-]/g, '');
}
export function FlipPatterns({ g, pairs }: { g: GameState; pairs: [string, string][] }) {
  return (
    <>
      {pairs.map(([w, p]) => (
        <pattern key={w + p} id={flipPatternId(w, p)} patternUnits="userSpaceOnUse" width="16" height="16" patternTransform="rotate(45)">
          <rect width="16" height="16" fill={partyColor(g, w)} />
          <rect width="5" height="16" fill={partyColor(g, p)} />
        </pattern>
      ))}
    </>
  );
}

// ---------------------------------------------------------------- seat graphic
/** The electorate filled in, with its neighbours' borders around it. City seats use the
 *  detailed inset, unless the inset frame cuts the seat off, in which case the full map is used. */
export function SeatLocator({ id, color, neighbourFill, onHover, onPick, zoom = 1, overlay, fit, whole }: { id: string; /** show the whole view, letterboxed, rather than filling the box and cropping */ whole?: boolean; color: string; /** fill this share of a square view with the seat (0.95 = the seat is nearly all of it) */ fit?: number; neighbourFill?: (id: string) => string | undefined; onHover?: (id: string | null, pos?: { x: number; y: number }) => void; onPick?: (id: string) => void; zoom?: number; /** drawn over the map, in its own units: which drawing (main or an inset) and the view's width */ overlay?: (key: string, width: number) => ReactNode }) {
  const geo = GEO.seats[id];
  const options = [...Object.keys(geo.insets), 'main'];
  const [mode, setMode] = useState(0);
  const [vb, setVb] = useState<string | null>(null);
  const ref = useRef<SVGPathElement>(null);
  const key = options[mode];
  const pathOf = (s: (typeof GEO.seats)[string]) => (key === 'main' ? s.main : s.insets[key]);
  const others = Object.entries(GEO.seats).filter(([sid, s]) => sid !== id && (key === 'main' || s.insets[key]));
  useLayoutEffect(() => {
    setMode(0);
    setVb(null);
  }, [id]);
  useLayoutEffect(() => {
    const b = ref.current?.getBBox();
    if (!b) return;
    if (key !== 'main') {
      const panel = GEO.panels.find((x) => x.id === key);
      if (panel) {
        const [px, py, pw, ph] = panel.rect;
        const tol = Math.max(pw, ph) * 0.004 + 0.5;
        const touches = b.x <= px + tol || b.y <= py + tol || b.x + b.width >= px + pw - tol || b.y + b.height >= py + ph - tol;
        if (touches) {
          setMode((m) => m + 1);
          return;
        }
      }
    }
    const size = Math.max(b.width, b.height);
    const half = fit ? size / 2 / fit : (size / 2 + size * 0.7 + (key === 'main' ? 4 : 6)) * zoom;
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    let vw = half * (fit ? 2 : 2.2);
    let vh = half * 2;
    let vx = cx - vw / 2;
    let vy = cy - vh / 2;
    const panel = key === 'main' ? undefined : GEO.panels.find((x) => x.id === key);
    if (panel) {
      // the whole neighbourhood must sit inside the inset, or the frame would show:
      // otherwise fall back to the full map, which always has the surroundings
      // keep to the inset's own detailed drawing: slide (and if needed shrink) the view to fit
      // inside the inset frame rather than dropping back to the coarser full map
      const [px, py, pw, ph] = panel.rect;
      const k = Math.min(1, pw / vw, ph / vh);
      if (k < 1) {
        vw *= k;
        vh *= k;
        // too tight around the seat: use the full map after all
        if (vw < b.width * 1.25 || vh < b.height * 1.25) {
          setMode((m) => m + 1);
          return;
        }
      }
      vx = Math.min(Math.max(cx - vw / 2, px), px + pw - vw);
      vy = Math.min(Math.max(cy - vh / 2, py), py + ph - vh);
    }
    setVb(`${vx} ${vy} ${vw} ${vh}`);
  }, [id, key, fit]);
  return (
    <svg viewBox={vb ?? '0 0 100 100'} className="sg-locator" aria-hidden="true" preserveAspectRatio={whole ? 'xMidYMid meet' : 'xMidYMid slice'} style={{ visibility: vb ? 'visible' : 'hidden' }} onPointerLeave={() => onHover?.(null)}>
      <rect x="-5000" y="-5000" width="20000" height="20000" className="sg-water" />
      {others.map(([sid, s]) => {
        const f = neighbourFill?.(sid);
        return (
          <path
            key={sid}
            d={pathOf(s)}
            className={`sg-neigh ${onPick ? 'pick' : ''}`}
            vectorEffect="non-scaling-stroke"
            style={f ? { fill: f } : undefined}
            onPointerMove={onHover ? (e) => { const r = (e.currentTarget.ownerSVGElement?.parentElement ?? e.currentTarget.ownerSVGElement)!.getBoundingClientRect(); onHover(sid, { x: e.clientX - r.left, y: e.clientY - r.top }); } : undefined}
            onClick={onPick ? () => onPick(sid) : undefined}
          />
        );
      })}
      <path ref={ref} d={pathOf(geo)} fill={color} stroke="#ffffff" strokeWidth={2.5} vectorEffect="non-scaling-stroke" className="sg-target" />
      {vb && overlay?.(key, Number(vb.split(' ')[2]))}
    </svg>
  );
}

export function SeatGraphic(props: { g: GameState; id: string; theme: Theme; onClose: () => void; inline?: boolean }) {
  if (JUR.hareClark && SEAT_BY_ID[props.id]?.electorate) return <HcCountGraphic g={props.g} seatId={props.id} theme={props.theme} onClose={props.onClose} />;
  return <SingleSeatGraphic {...props} />;
}

/** The Hare-Clark left panel, counted like the Senate. */
function HcLeft({ g, onOpen }: { g: GameState; onOpen: (id: string) => void }) {
  const view = useHcNightView(g);
  return <HcPanelLeft g={g} view={view} onOpen={onOpen} />;
}

function SingleSeatGraphic({ g, id, theme, onClose, inline }: { g: GameState; id: string; theme: Theme; onClose: () => void; inline?: boolean }) {
  const [page, setPage] = useState(0);
  const [prefs, setPrefs] = useState(false);
  // New Zealand: the electorate (candidate) vote, the party vote cast in the electorate, the change and
  // the candidates; no head-to-head count (first past the post), and no party vote at a by-election
  const PAGES: { id: 'prim' | 'pv' | 'civ' | 'tcp' | 'cands'; label: string }[] = JUR.mmp
    ? [
        { id: 'prim', label: '\u2060Electorate Vote' },
        ...(g.night!.byElection ? [] : [{ id: 'pv' as const, label: '\u2060Party Vote' }]),
        { id: 'civ', label: 'Change In Vote' },
        { id: 'cands', label: 'Candidates' },
      ]
    : [
        { id: 'prim', label: 'Primary Vote' },
        { id: 'civ', label: 'Change In Vote' },
        { id: 'tcp', label: 'Two-Candidate Preferred' },
        { id: 'cands', label: 'Candidates' },
      ];
  const pageId = PAGES[page % PAGES.length].id;
  const ns = g.night!.seats[id];
  const d = SEAT_BY_ID[id];
  const cands = g.seats[id].candidates;
  const holder = contestHolder(g, id);
  const memberId = g.seats[id].memberId;
  const last = lastFederal(g)!.seats[id];
  const { primaries } = nightRows(g, id);
  const counted = (ns.countedTotal / ns.formalTotal) * 100;
  const booths = `${ns.booths.filter((b) => b.reported).length}/${ns.booths.length}`;
  const p = ns.projection;
  const called = ns.status === 'called' || ns.status === 'won';
  const prevMargin = heldMargin(last, holder) ?? 0;
  const order = primaries.length ? primaries : Object.keys(cands).map((party) => ({ party, personId: cands[party], votes: 0, pct: 0 }));
  const finalists = p ? p.tcp.map((t) => t.party) : order.slice(0, 2).map((r) => r.party);
  const third = order.find((r) => !finalists.includes(r.party));
  const showThree = !!third && order.length >= 3 && (ns.pairMismatch || (order[1] && order[1].pct - third.pct < 7));
  const heads = [...finalists, ...(showThree && third ? [third.party] : [])];
  const maxPct = Math.max(1, ...primaries.map((r) => r.pct));
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setPage((x) => (x + 1) % PAGES.length);
      if (e.key === 'ArrowLeft') setPage((x) => (x + PAGES.length - 1) % PAGES.length);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const gain = p && p.winner !== holder;
  const verb = called ? (gain ? 'Gain' : 'Retain') : 'Ahead';
  // which way the two-candidate vote moved
  let swingTo: string | null = null;
  let swingAmt = 0;
  let swingKind = '2CP';
  let swingDir: 'to' | 'from' = 'to';
  /** swing measured toward the left-hand party of the oriented pair, for the dial */
  let swingLeft: number | undefined;
  if (p) {
    const [Lp] = orientPair(g, p.tcp);
    const prevOf = (party: string) => last?.tcp.find((x) => x.party === party)?.pct;
    const common = last ? p.tcp.map((t) => t.party).filter((x) => prevOf(x) !== undefined) : [];
    if (p.sameTcp || common.length === 2) {
      const d = Lp.pct - prevOf(Lp.party)!;
      swingTo = d >= 0 ? Lp.party : p.tcp.find((t) => t.party !== Lp.party)!.party;
      swingAmt = Math.abs(d);
      swingLeft = d;
    } else if (common.length === 1) {
      // a new challenger made the final two: measure the swing to or from the party that was in both counts
      const c = common[0];
      const d = p.tcp.find((t) => t.party === c)!.pct - prevOf(c)!;
      swingTo = c;
      swingDir = d >= 0 ? 'to' : 'from';
      swingAmt = Math.abs(d);
      swingLeft = c === Lp.party ? d : -d;
    } else if (!JUR.noTpp && p.tpp !== undefined && last && p.tcp.some((t) => t.party === 'ALP') && p.tcp.some((t) => isCoalition(t.party))) {
      const sw = p.tpp - last.tppAlp;
      swingTo = sw >= 0 ? 'ALP' : (Object.keys(cands).find(isCoalition) ?? 'LIB');
      swingAmt = Math.abs(sw);
      swingKind = '2PP';
      swingLeft = Lp.party === 'ALP' ? sw : -sw;
    }
  }
  const winnerPerson = p ? g.people[cands[p.winner]] : undefined;
  const caption = p && called && winnerPerson
    ? gain
      ? `${fullName(winnerPerson)} wins ${d.name} from ${g.parties[holder]?.short ?? holder}`
      : `${fullName(winnerPerson)} holds ${d.name} for ${g.parties[p.winner]?.short ?? p.winner}`
    : p
      ? `${g.parties[p.winner]?.short ?? p.winner} ahead with ${counted.toFixed(0)}% counted`
      : '';

  return (
    <Wrap inline={inline} onClose={onClose}>
      <div className={`sg ${theme} ${inline ? 'inline' : ''}`} role={inline ? 'region' : 'dialog'} aria-modal={inline ? undefined : true} aria-label={`${d.name} result`}>
        <div className="sg-head">
          <div>
            <div className="sg-state">{STATE_NAMES[d.state].toUpperCase()}</div>
            <div className="sg-seat">{d.name.toUpperCase()}</div>
          </div>
          <div className="sg-counted">
            <b className="num">{counted.toFixed(1)}%</b> COUNTED
            <span className="num">({booths} booths)</span>
          </div>
          <div className="sg-logo">
            <LogoMark size={44} />
            <div>
              <b>ELECTED</b>
              <span>{(JUR.name ?? 'Australia').toUpperCase()} VOTES {new Date(g.night!.date).getFullYear()}</span>
            </div>
          </div>
        </div>

        <div className="sg-body">
          {pageId === 'prim' && (
            <div className="sg-prims">
              {primaries.length === 0 && <div className="sg-empty">No booths have reported in {d.name} yet.</div>}
              {primaries.slice(0, 8).map((r) => {
                const person = g.people[r.personId ?? ''];
                const c = partyColor(g, r.party);
                return (
                  <div key={r.party} className="sg-prim" style={{ backgroundColor: shade(c, -48) }}>
                    <span className="sg-fill" style={{ width: `calc((100% - 74px) * ${Math.min(1, r.pct / maxPct).toFixed(4)})`, background: c }} />
                    <span className="sg-ab" style={{ background: shade(c, -25) }}>{abbr(g, r.party)}</span>
                    <span className="sg-cand">
                      {person ? <>{person.first} <b className="sg-last">{person.last}</b></> : g.parties[r.party]?.short}
                      {person?.id === memberId && <em className="mp">{JUR.presidential ? 'INC' : 'MP'}</em>}
                    </span>
                    <span className="sg-votes num">{r.votes.toLocaleString()}</span>
                    <b className="num">
                      {r.pct.toFixed(1)}
                      <small>%</small>
                    </b>
                  </div>
                );
              })}
            </div>
          )}
          {pageId === 'pv' && <SeatPartyVote g={g} id={id} counted={counted} />}
          {pageId === 'civ' && <ChangeInVote g={g} id={id} />}
          {pageId === 'tcp' && p?.rounds && p.rounds.length > 1 && (
            <button className={`btn sm sg-toggle ${prefs ? 'primary' : ''}`} onClick={() => setPrefs((x) => !x)} aria-pressed={prefs}>
              {prefs ? '← 2CP Result' : 'Preference Count →'}
            </button>
          )}
          {pageId === 'tcp' && prefs && p?.rounds && (
            <div className="sg-pc">
              <PrefRace
                key={id}
                g={g}
                rounds={p.rounds}
                tcp={p.tcp}
                formal={ns.formalTotal}
                cands={cands}
                tone={theme === 'dark' ? 'dark' : 'light'}
                estimated={!ns.booths.every((b) => b.reported)}
              />
            </div>
          )}
          {pageId === 'tcp' && !prefs && (
            <div className="sg-tcp">
              {p ? (
                <>
                  <div className="sg-bars">
                    {orientPair(g, p.tcp).map((t) => {
                      const c = partyColor(g, t.party);
                      return (
                        <div key={t.party} className="sg-col">
                          <div className="sg-colbar" style={{ height: `${Math.min(100, t.pct * 1.45)}%`, background: shade(c, -40) }}>
                            <div className="sg-coltop" style={{ background: c }}>
                              <span>{abbr(g, t.party)}</span>
                              <b className="num">
                                {t.pct.toFixed(1)}
                                <small>%</small>
                              </b>
                              <span className="sg-colvotes num">{Math.round((t.pct / 100) * ns.countedTotal).toLocaleString()} votes</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="sg-gauge">
                    {swingTo ? (
                      <div className="sg-swing" style={{ background: partyColor(g, swingDir === 'to' ? swingTo : (p.tcp.find((t) => t.party !== swingTo)?.party ?? swingTo)) }}>
                        <b className="num">
                          {swingAmt.toFixed(1)}
                          <small>%</small>
                        </b>{' '}
                        SWING {swingDir === 'to' ? 'TO' : 'FROM'} {abbr(g, swingTo)}
                        {swingKind === '2PP' && <span className="tiny"> (2PP)</span>}
                      </div>
                    ) : (
                      <div className="sg-swing neutral">NEW 2CP CONTEST</div>
                    )}
                    <SwingGauge g={g} tcp={p.tcp} swing={swingLeft} />
                  </div>
                </>
              ) : (
                <div className="sg-empty">The two-candidate count has not started.</div>
              )}
            </div>
          )}
          {pageId === 'cands' && (
            <div className="sg-cands">
              <div className="sg-left">
                <SeatLocator id={id} color={partyColor(g, p?.winner ?? holder)} />
                <div className="sg-margin">
                  <span>Margin</span>
                  <b>
                    {abbr(g, holder)} {prevMargin.toFixed(Math.abs(prevMargin) < 0.5 ? 2 : 1)}%
                  </b>
                </div>
              </div>
              <div className="sg-heads" style={{ gridTemplateRows: `repeat(${heads.length}, 1fr)` }}>
                {heads.map((party) => {
                  const person = g.people[cands[party]];
                  const isWinner = called && p?.winner === party;
                  const isLoser = called && p?.winner !== party;
                  const c = partyColor(g, party);
                  return (
                    <div key={party} className="sg-head2" style={{ background: `linear-gradient(90deg, ${c} 55%, ${shade(c, -35)})` }}>
                      <div className="sg-names">
                        {person?.id === memberId && <em className="mp">{JUR.presidential ? 'INC' : 'MP'}</em>}
                        <span className="first">{person?.first ?? ''}</span>
                        <span className="last">{person?.last ?? g.parties[party]?.short}</span>
                        <span className="ab">{g.parties[party]?.name ?? abbr(g, party)}</span>
                      </div>
                      {(isWinner || isLoser) && <span className={`sg-mark ${isWinner ? 'yes' : 'no'}`} style={{ color: isWinner ? c : shade(c, -10) }}>{isWinner ? '✓' : '✕'}</span>}
                      {person && <Avatar spec={person.avatar} party={c} size={130} rounded={0} />}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="sg-foot">
          {p && (
            <div
              className={`sg-banner ${called ? 'solid' : 'soft'}`}
              style={{ background: ns.status === 'tooClose' ? undefined : called ? partyColor(g, p.winner) : `color-mix(in srgb, ${partyColor(g, p.winner)} 45%, #5d6863)` }}
            >
              {called && <span className="sg-tick" style={{ color: partyColor(g, p.winner) }}>✓</span>}
              {ns.status === 'tooClose' ? 'TOO CLOSE TO CALL' : called ? `${(g.parties[p.winner]?.short ?? abbr(g, p.winner)).toUpperCase()} ${verb.toUpperCase()}` : `${abbr(g, p.winner)} ${ns.status === 'likely' ? 'LIKELY' : 'AHEAD'}`}
              {called && <span className="sg-proj-k">ELECTED PROJECTION</span>}
            </div>
          )}
          {caption && <div className="sg-caption">{caption}</div>}
          <div className="sg-nav">
            {PAGES.map((t, i) => (
              <button key={t.id} className={page % PAGES.length === i ? 'on' : ''} onClick={() => setPage(i)}>
                {t.label}
              </button>
            ))}
            {!inline && (
              <button className="sg-close" onClick={onClose}>
                Close
              </button>
            )}
          </div>
        </div>
      </div>
    </Wrap>
  );
}

/** New Zealand: the party vote cast in one electorate, in the same bars as the electorate vote. */
function SeatPartyVote({ g, id, counted }: { g: GameState; id: string; counted: number }) {
  const night = g.night!;
  const nat = nightPartyVote(night);
  const ns = night.seats[id];
  if (!nat.counted || ns.countedTotal <= 0) return <div className="sg-empty">No party votes have been counted in {SEAT_BY_ID[id].name} yet.</div>;
  const pv = seatPartyVote(id, nat.vote, false, g);
  const last = lastFederal(g);
  // party votes cast here: about as many as electorate votes (a few more: some voters leave the electorate vote blank)
  const total = Math.round(ns.countedTotal * 1.01);
  const rows = Object.entries(pv)
    .filter(([p, v]) => v >= 0.4 && p !== 'IND')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  const maxPct = Math.max(1, ...rows.map(([, v]) => v));
  return (
    <div className="sg-prims">
      {rows.map(([party, v]) => {
        const c = partyColor(g, party);
        return (
          <div key={party} className="sg-prim">
            <span className="sg-fill" style={{ width: `calc((100% - 74px) * ${Math.min(1, v / maxPct).toFixed(4)})`, background: c }} />
            <span className="sg-ab" style={{ background: shade(c, -25) }}>{abbr(g, party)}</span>
            <span className="sg-cand">
              {g.parties[party]?.name ?? party}
            </span>
            <span className="sg-votes num">{Math.round((v / 100) * total).toLocaleString()}</span>
            <b className="num">
              {v.toFixed(1)}
              <small>%</small>
            </b>
          </div>
        );
      })}
      <div className="sg-pvnote tiny">Party vote in {SEAT_BY_ID[id].name} · {counted.toFixed(0)}% counted</div>
    </div>
  );
}

/** Change in each party's primary vote since the last election, ABC-style: gains rise from the line, losses fall below it. */
export function primaryChanges(g: GameState, id: string) {
  const ns = g.night!.seats[id];
  const last = lastFederal(g)!.seats[id];
  const now = normalise(ns.counted);
  const prev: Record<string, number> = {};
  for (const c of last?.candidates ?? []) prev[c.party] = (prev[c.party] ?? 0) + c.pct;
  const parties = new Set([...Object.keys(now), ...Object.keys(prev)]);
  const rows: { party: string; now: number; prev: number; change: number; isNew: boolean }[] = [];
  let othNow = 0;
  let othPrev = 0;
  for (const party of parties) {
    const a = now[party] ?? 0;
    const b = prev[party] ?? 0;
    // minor parties polling under 3% this time are counted together as Others
    if (party === 'OTH' || a < 3) {
      othNow += a;
      othPrev += b;
      continue;
    }
    rows.push({ party, now: a, prev: b, change: a - b, isNew: !prev[party] });
  }
  rows.sort((x, y) => (y.prev || y.now) - (x.prev || x.now));
  if (othNow > 0.05 || othPrev > 0.05) rows.push({ party: 'OTH', now: othNow, prev: othPrev, change: othNow - othPrev, isNew: false });
  return rows.slice(0, 7);
}

/** New Zealand: the change in one electorate's party vote since the last election. */
function partyVoteChanges(g: GameState, id: string) {
  const nat = nightPartyVote(g.night!);
  const last = lastFederal(g);
  const now = seatPartyVote(id, nat.vote, false, g);
  const prev = last ? seatPartyVote(id, last.primary as Record<string, number>, !!last.real) : {};
  const rows: { party: string; now: number; prev: number; change: number; isNew: boolean }[] = [];
  let othNow = 0;
  let othPrev = 0;
  for (const party of new Set([...Object.keys(now), ...Object.keys(prev)])) {
    const a = now[party] ?? 0;
    const b = prev[party] ?? 0;
    if (party === 'OTH' || party === 'IND' || a < 2) {
      othNow += a;
      othPrev += b;
      continue;
    }
    rows.push({ party, now: a, prev: b, change: a - b, isNew: !prev[party] });
  }
  rows.sort((x, y) => (y.prev || y.now) - (x.prev || x.now));
  if (othNow > 0.05 || othPrev > 0.05) rows.push({ party: 'OTH', now: othNow, prev: othPrev, change: othNow - othPrev, isNew: false });
  return rows.slice(0, 7);
}

/** A number that glides to its new value instead of jumping. */
function useTweened(target: number, ms = 900) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  const cur = useRef(target);
  useEffect(() => {
    from.current = cur.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      cur.current = from.current + (target - from.current) * e;
      setV(cur.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}

function CivColumn({ g, r, max }: { g: GameState; r: { party: string; change: number; isNew: boolean }; max: number }) {
  // bars grow from zero when the page opens, then flow to each new count
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const f = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(f);
  }, []);
  const change = useTweened(ready ? r.change : 0);
  const c = r.party === 'OTH' ? '#55595f' : partyColor(g, r.party);
  // bars use at most a third of the panel each way, so the label always fits above or below them
  const h = (Math.abs(change) / max) * 34;
  const up = change >= 0;
  return (
    <div className="civ-col">
      <div className={`civ-bar ${up ? 'up' : 'down'}`} style={{ height: `${h}%`, background: shade(c, -40) }}>
        <div className="civ-tag" style={{ background: c }}>
          <span>{r.party === 'OTH' ? 'OTH' : abbr(g, r.party)}</span>
          <b className="num">
            {change >= 0 ? '+' : '−'}
            {Math.abs(change).toFixed(1)}
          </b>
          {r.isNew && <em>NEW</em>}
        </div>
      </div>
    </div>
  );
}

function ChangeInVote({ g, id }: { g: GameState; id: string }) {
  const ns = g.night!.seats[id];
  // New Zealand: the change in the electorate vote, or in the party vote cast in the electorate
  const both = JUR.mmp && !g.night!.byElection;
  const [which, setWhich] = useState<'electorate' | 'party'>('electorate');
  const rows = ns.countedTotal ? (both && which === 'party' ? partyVoteChanges(g, id) : primaryChanges(g, id)) : [];
  const target = Math.max(5, ...rows.map((r) => Math.abs(r.change)));
  const max = useTweened(target, 1200);
  if (!ns.countedTotal) return <div className="sg-empty">No booths have reported yet.</div>;
  return (
    <div className="civ" role="img" aria-label={`Change in ${both && which === 'party' ? 'party' : 'primary'} vote: ${rows.map((r) => `${r.party} ${r.change >= 0 ? 'up' : 'down'} ${Math.abs(r.change).toFixed(1)}`).join(', ')}`}>
      {both && (
        <div className="civ-tabs" role="tablist">
          <button role="tab" aria-selected={which === 'electorate'} className={which === 'electorate' ? 'on' : ''} onClick={() => setWhich('electorate')}>
            Electorate Vote
          </button>
          <button role="tab" aria-selected={which === 'party'} className={which === 'party' ? 'on' : ''} onClick={() => setWhich('party')}>
            Party Vote
          </button>
        </div>
      )}
      <div className="civ-up" />
      <div className="civ-down" />
      <div className="civ-cols">
        {rows.map((r) => (
          <CivColumn key={r.party} g={g} r={r} max={max} />
        ))}
      </div>
    </div>
  );
}

const yearOf = (iso?: string) => (iso ? new Date(iso).getUTCFullYear() : undefined);

/** A line of commentary on a seat, as the broadcaster's seat banner would run it. */
export function seatCommentary(g: GameState, id: string): string {
  const night = g.night!;
  const ns = night.seats[id];
  const p = ns.projection;
  const d = SEAT_BY_ID[id];
  const last = lastFederal(g)!;
  const prev = last.seats[id];
  const cands = g.seats[id].candidates;
  const holder = contestHolder(g, id);
  const member = g.people[g.seats[id].memberId];
  const held = heldMargin(prev, holder);
  if (!p) return `Counting yet to begin in ${d.name}. ${g.parties[holder]?.short ?? holder} holds it on ${held !== undefined ? held.toFixed(1) : '—'}%${held !== undefined && held < 0 ? ' (notionally lost in the redistribution)' : ''}.`;
  // a multi-member electorate: the places are bookkeeping, so talk about people, not places
  if (JUR.hareClark && d.electorate) {
    const assign = Object.fromEntries(NSEATS().filter((x) => x.electorate === d.electorate && night.seats[x.id].projection).map((x) => [x.id, night.seats[x.id].projection!.winner]));
    const people = hareClarkPeople(g, d.electorate, assign);
    const elected = new Set(Object.values(people));
    const who = g.people[people[id] ?? ''];
    const called = ns.status === 'called' || ns.status === 'won';
    const wn = who ? fullName(who) : g.parties[p.winner]?.short ?? p.winner;
    const off = member?.office && !/Member/.test(member.office) ? `${member.office} ` : '';
    if (member && !elected.has(member.id) && !g.seats[id].retiring) return `${off}${fullName(member)} ${called ? 'loses' : 'at risk of losing'} a seat in ${d.electorate}${who ? `; ${wn} ${called ? 'is elected' : 'on track'} for ${g.parties[p.winner]?.short}` : ''}`;
    if (who && member && who.id === member.id) return `${off}${wn} ${called ? 're-elected' : 'on track to be re-elected'} in ${d.electorate}`;
    if (who && p.winner !== holder && !(Object.values(assign).filter((x) => x === p.winner).length <= NSEATS().filter((x) => x.electorate === d.electorate && g.seats[x.id].holder === p.winner).length))
      return `${g.parties[p.winner]?.short} ${called ? 'GAIN' : 'on track to gain'} a seat in ${d.electorate}: ${wn} ${called ? 'elected' : 'in line for it'}`;
    return `${wn} ${called ? 'elected' : 'on track to be elected'} for ${g.parties[p.winner]?.short} in ${d.electorate}`;
  }
  const winner = g.people[cands[p.winner]];
  const wName = winner ? fullName(winner) : g.parties[p.winner]?.short ?? p.winner;
  const margin = held ?? 0;
  const lead = p.tcp[0].pct - 50;
  const counted = (ns.countedTotal / ns.formalTotal) * 100;
  const lastYear = yearOf(last.date);
  const swingBy = (who: string) => {
    if (!p.sameTcp || !prev) return '';
    const w = p.tcp.find((t) => t.party === p.winner)!;
    const before = prev.tcp.find((t) => t.party === p.winner)?.pct;
    if (before === undefined) return '';
    const sw = w.pct - before;
    return `${Math.abs(sw).toFixed(1)}% swing ${sw >= 0 ? 'to' : 'against'} ${who}`;
  };
  const pron = winner?.gender === 'Female' ? 'her' : winner?.gender === 'Male' ? 'him' : 'them';
  // the person is the subject: "...despite a 2.1% swing against her"; the party is: "...on a 2.1% swing to Smith"
  const swingTxt = swingBy(pron);
  const swingNamed = swingBy(winner?.last ?? g.parties[p.winner]?.short ?? p.winner);
  const office = member?.office && !/Member/.test(member.office) ? member.office : undefined;
  if (ns.status === 'tooClose') {
    const gapVotes = Math.round(Math.abs(p.tcp[0].pct - p.tcp[1].pct) / 100 * ns.countedTotal);
    return `Too close to call: ${gapVotes.toLocaleString()} votes separate ${g.parties[p.tcp[0].party]?.short} and ${g.parties[p.tcp[1].party]?.short} with ${counted.toFixed(0)}% counted`;
  }
  const called = ns.status === 'called' || ns.status === 'won';
  if (p.winner !== holder) {
    if (office && member) return `${office} ${fullName(member)} ${called ? 'loses' : 'in danger of losing'} ${d.name} to ${wName}`;
    if (called) return `${wName} wins ${d.name} for ${g.parties[p.winner]?.short}${margin > 5 ? `, overturning a ${margin.toFixed(1)}% margin` : margin > 0 ? ` from ${g.parties[holder]?.short}` : ''}`;
    return `${g.parties[p.winner]?.short} ahead in ${d.name}${swingNamed ? ` on a ${swingNamed}` : ''}: ${g.parties[holder]?.short} seat under threat`;
  }
  // a new member for the party (the sitting member stood down, or did not recontest)
  const retiring = member && winner ? member.id !== winner.id : !!g.seats[id].retiring;
  if (retiring && winner) return `${wName} ${called ? 'succeeds' : 'on track to succeed'} ${member ? fullName(member) : 'the retiring member'} in ${d.name}`;
  if (office && winner) return `${office} ${wName} ${called ? 'holds' : 'ahead in'} ${d.name}${swingTxt ? `${swingTxt.includes('against') ? ' despite' : ' with'} a ${swingTxt}` : ''}`;
  if (margin < 3) return `${wName} ${called ? 'retains' : 'leads in'} seat won on slim margin in ${lastYear ?? 'the last election'}`;
  if (lead < margin - 3) return `${wName} ${called ? 'holds on' : 'ahead'} in ${d.name} but suffers a ${Math.max(0, margin - lead).toFixed(1)}% swing`;
  if (lead > margin + 2) return `${wName} ${called ? 'returned' : 'ahead'} in ${d.name} with an increased margin${swingTxt ? ` (${swingTxt})` : ''}`;
  return `${wName} ${called ? 'retains' : 'ahead in'} ${d.name} for ${g.parties[p.winner]?.short}${swingTxt ? ` with a ${swingTxt}` : ''}`;
}

function Wrap({ inline, onClose, children }: { inline?: boolean; onClose: () => void; children: React.ReactNode }) {
  if (inline) return <>{children}</>;
  return (
    <div className="sg-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      {children}
    </div>
  );
}

/** Left-of-centre party on the left, as on a pendulum. */
export function orientPair<T extends { party: string }>(g: GameState, pair: T[]): T[] {
  const lean = (p: string) => (p === 'ALP' ? -3 : p === 'GRN' ? -7 : isCoalition(p) ? 5 : g.parties[p]?.econ ?? 0);
  return [...pair].sort((a, b) => lean(a.party) - lean(b.party));
}

/**
 * Two-candidate semicircle. The left party fills from the left; the boundary sits at
 * its share. When the same pair met last time, the band between the old and the new
 * boundary is the swing, drawn in the colour of the party that gained it: a swing to
 * the right-hand party pushes its colour leftwards into the other's half, and vice versa.
 */
export function SwingGauge({ g, tcp, swing }: { g: GameState; tcp: { party: string; pct: number }[]; swing?: number }) {
  const [L, Rt] = orientPair(g, tcp);
  const lc = partyColor(g, L.party);
  const rc = partyColor(g, Rt.party);
  const prevL = swing === undefined ? undefined : L.pct - swing;
  const R0 = 92;
  const pt = (share: number, r: number) => {
    const a = Math.PI * (1 - share / 100);
    return [100 + r * Math.cos(a), 100 - r * Math.sin(a)] as const;
  };
  const wedge = (from: number, to: number, r = R0) => {
    // region of the semicircle between left-shares `from` and `to` (from < to)
    const [x1, y1] = pt(from, r);
    const [x2, y2] = pt(to, r);
    return `M100 100 L${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
  };
  // The dial measures swing, capped at 10 points each way: the centre is no change,
  // a full side is a swing of 10 points or more. A swing to the right-hand party
  // pushes its colour leftwards into the other half, and vice versa. With no
  // comparable result last time, the dial shows the margin from 50 instead.
  const CAP = 10;
  const v = prevL !== undefined ? L.pct - prevL : L.pct - 50;
  const pos = 50 + (Math.max(-CAP, Math.min(CAP, v)) / CAP) * 49.99;
  const [bx, by] = pt(pos, R0);
  const gainer = Math.abs(v) < 0.05 ? null : v > 0 ? L.party : Rt.party;
  const label = (p: string) => (p === 'IND' ? 'Independent' : g.parties[p]?.short ?? p);
  const ticks = [-10, -5, 0, 5, 10];
  return (
    <svg viewBox="-12 0 224 118" className="sg-semi" aria-label={gainer ? `${prevL !== undefined ? 'Swing' : 'Margin'} of ${Math.abs(v).toFixed(1)} points to ${label(gainer)}` : 'No swing'}>
      <defs>
        <pattern id="gauge-hatch2" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="rgba(255,255,255,0.28)" />
          <rect width="2.2" height="6" fill="rgba(0,0,0,0.18)" />
        </pattern>
      </defs>
      <path d={wedge(0.0001, 50)} fill={lc} opacity={0.35} />
      <path d={wedge(50, 99.9999)} fill={rc} opacity={0.35} />
      {gainer && (
        <>
          <path d={wedge(Math.min(50, pos), Math.max(50, pos))} fill={gainer === L.party ? lc : rc} />
          {prevL !== undefined && <path d={wedge(Math.min(50, pos), Math.max(50, pos))} fill="url(#gauge-hatch2)" />}
        </>
      )}
      <path d="M44 100 A56 56 0 0 1 156 100 Z" fill="rgba(0,0,0,0.12)" />
      {ticks.map((t) => {
        const sh = 50 + (t / CAP) * 49.99;
        const [x1, y1] = pt(sh, R0 + 1);
        const [x2, y2] = pt(sh, R0 + 5);
        const [tx, ty] = pt(sh, R0 + 6.5);
        return (
          <g key={t} opacity={0.7}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={1.2} />
            {t !== 0 && (
              <text x={tx} y={ty} fontSize="6" textAnchor={t < 0 ? 'end' : 'start'} fill="currentColor">
                {Math.abs(t)}{Math.abs(t) === CAP ? '+' : ''}
              </text>
            )}
          </g>
        );
      })}
      <line x1="100" y1="100" x2={bx} y2={by} stroke="#fff" strokeWidth={3} />
      <circle cx="100" cy="100" r="3.5" fill="#fff" />
      <text x="6" y="114" fontSize="9" fontWeight="700" fill={lc}>{label(L.party)} {L.pct.toFixed(1)}</text>
      <text x="194" y="114" fontSize="9" fontWeight="700" fill={rc} textAnchor="end">{Rt.pct.toFixed(1)} {label(Rt.party)}</text>
    </svg>
  );
}

function Gauge({ left, right, pct }: { left: string; right: string; pct: number }) {
  const a = Math.PI * (1 - pct / 100);
  const R = 92;
  const x = 100 + R * Math.cos(a);
  const y = 100 - R * Math.sin(a);
  const x2 = 100 + 58 * Math.cos(a);
  const y2 = 100 - 58 * Math.sin(a);
  return (
    <svg viewBox="0 0 200 106" className="sg-semi" aria-hidden="true">
      <defs>
        <pattern id="gauge-hatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="rgba(0,0,0,0.18)" />
          <rect width="2" height="6" fill="rgba(0,0,0,0.32)" />
        </pattern>
      </defs>
      <path d={`M8 100 A92 92 0 0 1 192 100 Z`} fill={right} />
      <path d={`M8 100 A92 92 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} L100 100 Z`} fill={left} />
      <path d="M42 100 A58 58 0 0 1 158 100 Z" fill="url(#gauge-hatch)" />
      <line x1={x2} y1={y2} x2={x} y2={y} stroke="#fff" strokeWidth={3} />
      <line x1="100" y1="2" x2="100" y2="14" stroke="currentColor" strokeWidth={2} opacity={0.6} />
    </svg>
  );
}

// ======================= swing maps and swing arrows =======================
type MapMode = 'result' | 'partyvote' | 'tpp' | 'tcp' | 'primary';
const SWING_CAP = 10;
/** blend two hex colours */
function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
const LOSS = '#6b5b8c';
/**
 * A seat's swing on election night, as a number of points and the colour it is drawn in:
 * - tpp: the Labor v Coalition two-party preferred swing (to Labor red, to the Coalition blue)
 * - tcp: the swing to whichever of the final two candidates gained, in that party's colour
 * - primary: one party's change in primary vote (gains in its colour, losses in purple)
 */
function nightSwing(g: GameState, night: NonNullable<GameState['night']>, last: ReturnType<typeof lastFederal>, id: string, mode: Exclude<MapMode, 'result' | 'partyvote'>, party: string): { v: number; color: string } | null {
  const s = night.seats[id];
  const r = last?.seats[id];
  if (!s?.projection || !r || s.countedTotal <= 0) return null;
  if (mode === 'tpp') {
    if (s.projection.tpp === undefined) return null;
    const v = s.projection.tpp - r.tppAlp;
    return { v, color: v >= 0 ? partyColor(g, 'ALP') : partyColor(g, coalParty()) };
  }
  if (mode === 'tcp') {
    if (!s.projection.sameTcp) return null;
    const v = s.projection.swing;
    const toward = v >= 0 ? s.projection.tcp[0].party : s.projection.tcp[1].party;
    return { v: Math.abs(v), color: toward === 'IND' ? '#1fa59a' : partyColor(g, toward) };
  }
  const share = (rec: Record<string, number>, total: number) => {
    let a = 0;
    for (const [p, n] of Object.entries(rec)) if (p === party || (party === 'COAL' && isCoalition(p))) a += n;
    return (a / Math.max(1, total)) * 100;
  };
  const now = share(s.counted, s.countedTotal);
  const before: Record<string, number> = {};
  for (const c of r.candidates) before[c.party] = (before[c.party] ?? 0) + c.pct;
  const was = share(before, 100);
  if (!now && !was) return null;
  const v = now - was;
  return { v, color: v >= 0 ? (party === 'COAL' ? partyColor(g, coalParty()) : party === 'IND' ? '#1fa59a' : partyColor(g, party)) : LOSS };
}

/** Arrows on the map: one per seat, leaning left for a swing to Labor and right for one to the Coalition. */
function SwingArrows({ g, swing, dark, onHover }: { g: GameState; swing: (id: string) => { v: number; color: string } | null; dark?: boolean; onHover?: (id: string | null, pos?: { x: number; y: number }) => void }) {
  const halo = dark ? 'rgba(10,18,15,0.85)' : 'rgba(255,255,255,0.85)';
  const unit = GEO.width / 260;
  const head = GEO.width / 140;
  const out: React.ReactNode[] = [];
  const at = (id: string, e: React.PointerEvent<SVGGElement>) => {
    const host = (e.currentTarget.ownerSVGElement?.parentElement ?? e.currentTarget.parentElement)?.getBoundingClientRect();
    onHover?.(id, host ? { x: e.clientX - host.left, y: e.clientY - host.top } : undefined);
  };
  for (const [id, geo] of Object.entries(GEO.seats)) {
    const sw = swing(id);
    if (!sw || Math.abs(sw.v) < 0.3) continue;
    // seats inside an inset are drawn there; the rest on the main map
    const spots = Object.entries(geo.label).filter(([k]) => k !== 'main');
    const where = spots.length ? spots.map(([, xy]) => xy) : geo.label.main ? [geo.label.main] : [];
    const len = Math.min(SWING_CAP, Math.abs(sw.v)) * unit + unit * 1.5;
    const dir = sw.v >= 0 ? -1 : 1; // to Labor: up and to the left
    const ang = (-55 * Math.PI) / 180;
    const dx = dir * Math.cos(ang) * len;
    const dy = Math.sin(ang) * len;
    for (const [x, y] of where) {
      const x2 = x + dx;
      const y2 = y + dy;
      const a = Math.atan2(dy, dx);
      const hx1 = x2 - head * Math.cos(a - 0.5);
      const hy1 = y2 - head * Math.sin(a - 0.5);
      const hx2 = x2 - head * Math.cos(a + 0.5);
      const hy2 = y2 - head * Math.sin(a + 0.5);
      out.push(
        <g key={id + x} className="en-arrow" onPointerEnter={(e) => at(id, e)} onPointerMove={(e) => at(id, e)} onPointerLeave={() => onHover?.(null)}>
          <line x1={x} y1={y} x2={x2} y2={y2} stroke="transparent" strokeWidth={14} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <line x1={x} y1={y} x2={x2} y2={y2} stroke={halo} strokeWidth={5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <line x1={x} y1={y} x2={x2} y2={y2} stroke={sw.color} strokeWidth={2.8} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path d={`M${x2},${y2} L${hx1},${hy1} L${hx2},${hy2}Z`} fill={sw.color} stroke={halo} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        </g>,
      );
    }
  }
  void g;
  return <g>{out}</g>;
}

/** Hovering an arrow: the seat's two-candidate swing, and its Labor v Coalition swing. */
function ArrowTip({ g, id, x, y, dark }: { g: GameState; id: string; x: number; y: number; dark: boolean }) {
  const ns = g.night!.seats[id];
  const pr = ns.projection;
  const last = lastFederal(g)!;
  const r = last.seats[id];
  const nm = (p: string) => (p === 'IND' ? 'Independent' : g.parties[p]?.short ?? p);
  const col = (p: string) => (p === 'IND' ? '#1fa59a' : partyColor(g, p));
  let tcp: { to: string; v: number; pair: string } | null = null;
  if (pr && pr.sameTcp) {
    const to = pr.swing >= 0 ? pr.tcp[0].party : pr.tcp[1].party;
    tcp = { to, v: Math.abs(pr.swing), pair: `${nm(pr.tcp[0].party)} v ${nm(pr.tcp[1].party)}` };
  }
  const tpp = pr?.tpp !== undefined && r ? pr.tpp - r.tppAlp : undefined;
  const coalName = COAL_NAME[JUR.id];
  return (
    <div className={`seatcard en-arrowtip ${dark ? 'dark' : ''}`} style={{ left: x + 16, top: Math.max(8, y - 24) }}>
      <div className="seatcard-title">
        {SEAT_BY_ID[id]?.name} <span>{SEAT_BY_ID[id]?.state}</span>
      </div>
      {tcp ? (
        <div className="en-tip-row">
          <span className="sq" style={{ background: col(tcp.to) }} />
          <b>{tcp.v.toFixed(1)}%</b> 2CP swing to {nm(tcp.to)}
          <small>{tcp.pair}</small>
        </div>
      ) : pr ? (
        <div className="en-tip-row">
          <small>New 2CP contest: {nm(pr.tcp[0].party)} v {nm(pr.tcp[1].party)}{r ? ` (was ${nm(r.tcp[0]?.party)} v ${nm(r.tcp[1]?.party)})` : ''}</small>
        </div>
      ) : null}
      {tpp !== undefined && (
        <div className="en-tip-row">
          <span className="sq" style={{ background: tpp >= 0 ? partyColor(g, 'ALP') : partyColor(g, coalParty()) }} />
          <b>{Math.abs(tpp).toFixed(1)}%</b> 2PP swing to {tpp >= 0 ? 'Labor' : coalName}
        </div>
      )}
      <div className="seatcard-note">{((ns.countedTotal / ns.formalTotal) * 100).toFixed(1)}% counted</div>
    </div>
  );
}

const MODE_LABEL: Record<MapMode, string> = { result: 'Result', partyvote: 'Party Vote', tpp: '2PP Swing', tcp: '2CP Swing', primary: 'Primary Swing' };
/** The map modes a parliament has: no party vote outside MMP, no two-party or two-candidate count under it. */
const modesFor = (): MapMode[] => (JUR.mmp ? ['result', 'partyvote', 'primary'] : JUR.hareClark || JUR.fptp || JUR.noTpp ? ['result', 'primary'] : ['result', 'tpp', 'tcp', 'primary']);
function MapModes({ g, mode, setMode, party, setParty, arrows, setArrows, blank, extra }: { extra?: ReactNode; g: GameState; mode: MapMode; setMode: (m: MapMode) => void; party: string; setParty: (p: string) => void; arrows: boolean; setArrows: (b: boolean) => void; blank: string }) {
  const [open, setOpen] = useState(false);
  const alp = partyColor(g, 'ALP');
  const coal = partyColor(g, coalParty());
  const pcol = (p: string) => (p === 'COAL' ? coal : p === 'IND' ? '#1fa59a' : partyColor(g, p));
  const parties = (JUR.mmp ? ['COAL', 'ALP', 'GRN', 'ACTNZ', 'ONP', 'TPM'] : ['ALP', 'COAL', 'GRN', 'ONP', 'IND']).filter((p) => p === 'COAL' || p === 'IND' || g.parties[p]);
  const pname = (p: string) => (p === 'COAL' ? COAL_NAME[JUR.id] : p === 'IND' ? 'IND' : g.parties[p]?.short ?? p);
  const coalName = COAL_NAME[JUR.id];
  const scale =
    mode === 'tpp'
      ? { bg: `linear-gradient(90deg, ${alp}, ${blank} 50%, ${coal})`, l: 'Labor', r: coalName }
      : mode === 'primary'
        ? { bg: `linear-gradient(90deg, ${LOSS}, ${blank} 50%, ${pcol(party)})`, l: `−${SWING_CAP}`, r: `+${SWING_CAP}` }
        : mode === 'tcp'
          ? { bg: `linear-gradient(90deg, ${blank}, #555f66)`, l: '0', r: `${SWING_CAP}+ pts` }
          : null;
  return (
    <div className={`en-modes ${open ? 'open' : ''}`} data-noloc>
      {extra}
      <div className="en-modes-bar">
        {JUR.mmp && (
          // New Zealand: the electorate map (who won each electorate) or the party vote in each
          <div className="en-modes-tabs" role="tablist" aria-label="Map">
            <button role="tab" aria-selected={mode !== 'partyvote'} className={mode !== 'partyvote' ? 'on' : ''} onClick={() => setMode('result')}>
              Electorate Vote
            </button>
            <button role="tab" aria-selected={mode === 'partyvote'} className={mode === 'partyvote' ? 'on' : ''} onClick={() => setMode('partyvote')}>
              Party Vote
            </button>
          </div>
        )}
        <button className="en-modes-toggle" onClick={() => setOpen(!open)} aria-expanded={open} title="Map colours">
          <span className="en-modes-ico" aria-hidden><svg width="12" height="12" viewBox="0 0 12 12"><rect x="0.5" y="0.5" width="5" height="5" rx="1" fill="currentColor" /><rect x="6.5" y="0.5" width="5" height="5" rx="1" fill="currentColor" opacity="0.5" /><rect x="0.5" y="6.5" width="5" height="5" rx="1" fill="currentColor" opacity="0.3" /><rect x="6.5" y="6.5" width="5" height="5" rx="1" fill="currentColor" opacity="0.7" /></svg></span>
          {MODE_LABEL[mode]}
          {mode === 'primary' && <i className="en-modes-dot" style={{ background: pcol(party) }} />}
          <span className="en-modes-caret" aria-hidden>{open ? '▴' : '▾'}</span>
        </button>
        <button className={`en-modes-arrows ${arrows ? 'on' : ''}`} onClick={() => setArrows(!arrows)} aria-pressed={arrows} title="Swing arrows (hover an arrow for the seat's swing)">
          ↗
        </button>
      </div>
      {open && (
        <div className="en-modes-body">
          <div className="en-modes-seg" role="group" aria-label="Map colours">
            {modesFor().map((m) => (
              <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
                {MODE_LABEL[m].replace(' Swing', '')}
              </button>
            ))}
          </div>
          {mode === 'primary' && (
            <div className="en-modes-parties" role="group" aria-label="Party">
              {parties.map((p) => (
                <button key={p} className={party === p ? 'on' : ''} onClick={() => setParty(p)} style={party === p ? { background: pcol(p), borderColor: pcol(p), color: '#fff' } : { borderColor: pcol(p) }}>
                  {pname(p)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {scale && (
        <div className="en-modes-scale">
          <small>{scale.l}</small>
          <i style={{ background: scale.bg }} />
          <small>{scale.r}</small>
        </div>
      )}
      {arrows && (
        <div className="en-modes-key">
          <span style={{ color: alp }}>↖ Labor</span>
          <span style={{ color: coal }}>{coalName} ↗</span>
        </div>
      )}
    </div>
  );
}

/** The seat tally's groups: Labor, the Coalition together, then every other party with a seat won or
 *  ahead, largest first, and the independents and the rest last. */
function seatGroups(t: { won: Record<string, number>; likely: Record<string, number>; leading: Record<string, number> }) {
  const group = (p: string) => (isCoalition(p) ? 'LNP' : p === 'IND' || p === 'OTH' ? 'OTH' : p);
  const won: Record<string, number> = {};
  const all: Record<string, number> = {};
  for (const [o, isWon] of [[t.won, true], [t.likely, false], [t.leading, false]] as const)
    for (const [p, n] of Object.entries(o)) {
      const k = group(p);
      all[k] = (all[k] ?? 0) + n;
      if (isWon) won[k] = (won[k] ?? 0) + n;
    }
  const keys = new Set(['ALP', 'LNP', ...Object.keys(all).filter((k) => k !== 'OTH' && all[k] > 0)]);
  let rows = [...keys].map((b) => ({ b, won: won[b] ?? 0, all: all[b] ?? 0 })).sort((a, b) => b.all - a.all || b.won - a.won);
  // room for seven parties: any more fold into the others
  let oth = { b: 'OTH', won: won.OTH ?? 0, all: all.OTH ?? 0 };
  if (rows.length > 7) {
    for (const r of rows.slice(7)) oth = { b: 'OTH', won: oth.won + r.won, all: oth.all + r.all };
    rows = rows.slice(0, 7);
  }
  return [...rows, oth];
}
/** A party's short label in the tally (its own abbreviation, never more than five letters). */
function tallyAbbr(g: GameState, p: string) {
  const own = g.parties[p]?.abbr;
  if (own) return own;
  const sh = g.parties[p]?.short ?? p;
  if (sh.length <= 5) return sh.toUpperCase() === sh ? sh : p.length <= 4 ? p : sh.slice(0, 5);
  return p.length <= 5 ? p : sh.split(/\s+/).map((w) => w[0]).join('').slice(0, 4).toUpperCase();
}

/** In a list-PR nation every series is a real party: its own short name, not an Australian bloc's. */
const nordicName = (g: GameState, k: string): string | undefined => (JUR.nordic && k !== 'IND' && k !== 'OTH' ? g.parties[k === 'COAL' ? 'LIB' : k]?.short : undefined);
const counted0 = (p: Record<string, number>) => Object.values(p).some((v) => v > 0);
/** A poll group's name, abbreviation and colour, for the two-party contest. */
export function blocShortName(g: GameState, k: string) {
  return nordicName(g, k) ?? ({ ALP: 'Labor', COAL: COAL_NAME[JUR.id], GRN: 'Greens', ONP: 'One Nation' } as Record<string, string>)[k] ?? g.parties[k]?.short ?? k;
}
export function blocAbbr(k: string) {
  return k === 'COAL' ? COAL_SHORT[JUR.id] : k;
}
export function blocColour(g: GameState, k: string) {
  return k === 'COAL' ? partyColor(g, coalParty()) : partyColor(g, k);
}
