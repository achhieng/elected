// Primary night on the blank canvas: the same screen as a general election night, with every
// candidate in the colour of their own campaign (the colour their card, their counties and the
// Elected Times results page use). The states voting for President, a state's counties for a
// Senate or Governor primary, the districts for House primaries.
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useSticky } from './useSticky';
import { Avatar } from './Avatar';
import { LogoMark } from './Logo';
import { partyColor } from './common';
import { mixHex } from './UsCountyMap';
import { revealed } from './UsPrimaryCards';
import { UsCanvasMap, UsStateHouseMap, Gauge, Hatches, type HoverAt, type Layer } from './UsBase';
import { SideBySide, Watch, type MoreItem, type SideCol } from '../screens/UsCanvasMore';
import { countyName } from './UsHover';
import { geoFor } from '../data/geo';
import { JUR, US_STATE_CODE } from '../engine/jur';
import { timing, revealOf, calledOf, leaderOf, clockText, nomState, type NightItem } from './UsPrimaryNight';
import { primaryCounties } from '../engine/usCounty';
import { delegatesIn, delegatesTotal, type UsPCand } from '../engine/usPrimary';
import { COUNTIES_BY_STATE, countyWord } from '../data/usCounties';
import { SEAT_BY_ID } from '../engine/model';
import { US_STATE_NAMES } from '../data/us';
import type { GameState } from '../engine/types';

type Off = 'house' | 'senate' | 'governor' | 'president';
const D = 'ALP';
const WING: Record<string, number> = { dsa: 1.2, prog: 0.9, mod: -0.2, cons: -0.8, maga: -0.6 };
const wingOf = (party: string, f: string) => (party === 'LIB' ? (f === 'mod' ? 0.9 : f === 'cons' ? 0.3 : -0.6) : WING[f] ?? 0);
const last = (n: string) => n.split(' ').slice(-1)[0];
/** "Florida Florida's 18th" is "Florida's 18th", "Arkansas Arkansas House District 70" is "Arkansas House District 70" */
const tidy = (l: string) => l.replace(/^([A-Z][A-Za-z .]+?) \1(?=['’]s|\s)/, '$1');
const first = (n: string) => n.split(' ').slice(0, -1).join(' ');
const big = (n: number) => Math.round(n).toLocaleString('en-US');
const phi = (z: number) => {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
};
/** "ga-12" as GA-12, should a district ever have no name to show */
const idLabel = (id: string) => id.replace(/^([a-z]{2})-h?(\d+)$/, (_, a: string, b: string) => `${a.toUpperCase()}-${b.padStart(2, '0')}`);

export function UsPrimaryCanvas({
  g, title, items, list, ordered, focus, t, live, pty, off, offices, parties, setOffice, setParty, setSel, theme, setTheme, speed, setSpeed, setT, onWeb, done, offLabel,
}: {
  g: GameState;
  title: string;
  items: NightItem[];
  list: NightItem[];
  ordered: NightItem[];
  focus?: NightItem;
  t: number;
  live: boolean;
  pty: string;
  off: Off;
  offices: Off[];
  parties: string[];
  setOffice: (o: Off) => void;
  setParty: (p: string) => void;
  setSel: (k: string | null) => void;
  theme: 'light' | 'dark';
  setTheme: (t: 'light' | 'dark') => void;
  speed: number;
  setSpeed: (v: number) => void;
  setT: (v: number) => void;
  onWeb: () => void;
  done: () => void;
  offLabel: (o: Off) => string;
}) {
  const dark = theme === 'dark';
  const [hoverFull, setHoverFull] = useSticky<boolean>('usc.hoverFull', true);
  const [cities, setCities] = useSticky<boolean>('usc.cities', true);
  const [open, setOpen] = useState<string | null>(null); // a state opened on the map
  const [hover, setHover] = useState<HoverAt | null>(null);
  const [lastSpeed, setLastSpeed] = useState(5);
  const [more, setMore] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  // a state's own primaries: its lower house on the state's map, the Governor's on its counties
  const stateMode = JUR.id === 'usst';
  const tick = Math.round(t * 250);
  const pres = off === 'president';
  // the state on screen: a state opened by hand, else (off the presidential map) the race in focus
  const st = pres ? open : open ?? (focus && off !== 'house' ? focus.st : null);
  const cur = pres ? focus : off === 'house' ? focus : list.find((x) => x.st === st) ?? focus;
  const k = cur ? revealOf(cur, t) : 0;
  const shown = useMemo(() => (cur ? revealed(cur.r, cur.res, k) : undefined), [cur?.key, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const colOf = (it: NightItem | undefined, id?: string) => it?.r.cands.find((c) => c.id === id)?.color ?? '#8a8f98';
  const blankTint = dark ? '#3a403e' : '#e9e6e0';
  const shade = (c: string, leadPts: number, called: boolean) => (called ? c : mixHex(blankTint, c, 0.3 + Math.min(1, leadPts / 20) * 0.4));

  // ---------------------------------------------------------------- what the map shows
  const byState = useMemo(() => new Map(list.filter((x) => x.office !== 'house').map((x) => [x.st, x])), [list]);
  const bySeat = useMemo(() => new Map(list.filter((x) => x.r.seatId).map((x) => [x.r.seatId!, x])), [list]);
  const presState = (code: string) => {
    if (!cur || !shown || !(cur.states ?? []).includes(code) || !shown.areas.has(code)) return undefined;
    const row = Object.entries(cur.res?.by[code] ?? {}).sort((a, b) => b[1] - a[1]);
    return row.length ? { id: row[0][0], pct: row[0][1], lead: row[0][1] - (row[1]?.[1] ?? 0), rows: row } : undefined;
  };
  // the counties of the open state: a statewide primary's own, or a presidential contest's
  const counties = useMemo(() => {
    if (!st || off === 'house') return [];
    if (pres) {
      const row = cur?.res?.by[st];
      if (!row || !shown?.areas.has(st)) return [];
      return primaryCounties(st, cur!.key + st, cur!.r.cands.filter((c) => row[c.id] !== undefined).map((c) => ({ id: c.id, pct: row[c.id], wing: wingOf(cur!.r.party, c.faction) })), t >= 1.02 ? 1 : Math.min(1, k * 1.25));
    }
    const it = list.find((x) => x.st === st);
    const fin = it?.res?.pct ?? {};
    const cands = it ? it.r.cands.filter((c) => fin[c.id] !== undefined).map((c) => ({ id: c.id, pct: fin[c.id], wing: wingOf(it.r.party, c.faction) })) : [];
    return it && cands.length ? primaryCounties(st, it.key, cands, revealOf(it, t)) : [];
  }, [st, off, tick, cur?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const byFips = useMemo(() => Object.fromEntries(counties.map((x) => [x.c.fips, x])), [counties]);
  const stateIt = st && !pres ? list.find((x) => x.st === st) : cur;

  const fillState = (code: string) => {
    if (pres) {
      const x = presState(code);
      if (!x) return (cur?.states ?? []).includes(code) ? (dark ? '#444b48' : '#e2dfd8') : undefined;
      return shade(colOf(cur, x.id), x.lead, t >= 1.02 || k >= 0.9);
    }
    const it = byState.get(code);
    if (!it) return undefined;
    if (revealOf(it, t) <= 0 || !it.res) return dark ? '#444b48' : '#e2dfd8';
    const L = leaderOf(it, t);
    return shade(L.c?.color ?? '#8a8f98', L.lead, calledOf(it, t));
  };
  const fillCounty = (fips: string) => {
    const x = byFips[fips];
    if (!x || x.counted <= 0) return undefined;
    const c = colOf(stateIt, x.winner);
    return mixHex(dark ? '#2b3331' : '#ffffff', c, x.margin < 5 ? 0.42 : x.margin < 15 ? 0.7 : 1);
  };
  const fillSeat = (id: string) => {
    const it = bySeat.get(id);
    if (!it) return undefined;
    // a district is the party's colour, by how its primary came out: no candidate's shade means the same thing in two districts
    const col = partyColor(g, pty);
    const stt = nomState(it, t);
    if (stt === 'wait') return dark ? '#444b48' : '#e2dfd8';
    if (stt === 'beat') return `url(#usc-h-${pty === D ? 'D' : 'R'})`;
    if (stt === 'lead') return shade(col, leaderOf(it, t).lead, false);
    return stt === 'inc' ? col : mixHex(blankTint, col, 0.6);
  };
  const hatch = <Hatches colors={{ D: partyColor(g, D), R: partyColor(g, 'LIB') }} />;
  const layer: Layer = off === 'house' ? 'districts' : st ? 'counties' : 'states';

  // ---------------------------------------------------------------- the left column: the candidates
  const rows: { c: UsPCand; pct?: number; votes?: number; dels?: number }[] = cur
    ? cur.r.cands
        .filter((c) => !c.out || shown?.pct[c.id] !== undefined)
        .map((c) => ({ c, pct: k > 0 ? shown?.pct[c.id] : undefined, votes: k > 0 ? shown?.votes[c.id] : undefined, dels: pres ? cur.dels?.[c.id] ?? 0 : undefined }))
        .sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || (b.dels ?? 0) - (a.dels ?? 0))
    : [];
  const called = !!cur && calledOf(cur, t) && !!cur.winner;
  const lead = rows[0];
  const need = pres ? cur?.r.needed ?? Math.floor(delegatesTotal(pty) / 2) + 1 : 0;
  const runoff = !!cur && !pres && called && !!cur.r.runoff && !cur.runoffNight;
  const head = !cur ? 'No contest in view' : k <= 0 ? 'Polls are closing' : called ? (runoff ? 'Heading for a runoff' : <><b style={{ color: lead?.c.color }}>{last(lead?.c.name ?? '')}</b> wins</>) : <><b style={{ color: lead?.c.color }}>{last(lead?.c.name ?? '')}</b> ahead by {((lead?.pct ?? 0) - (rows[1]?.pct ?? 0)).toFixed(1)}</>;
  const contests = list.filter((x) => x.r.cands.filter((c) => !c.out).length > 1);
  const nCalled = contests.filter((x) => calledOf(x, t) && x.winner).length;

  // ---------------------------------------------------------------- hover
  const card = (() => {
    if (!hover) return null;
    let name = '';
    let subt = '';
    let it: NightItem | undefined;
    let lines: [string, number][] = [];
    let foot = '';
    if (hover.kind === 's') {
      name = US_STATE_NAMES[hover.id] ?? hover.id;
      if (pres) {
        it = cur;
        const x = presState(hover.id);
        subt = `${pty === D ? 'Democratic' : 'Republican'} Primary · ${delegatesIn(pty, hover.id)} Delegates`;
        lines = x?.rows ?? [];
        foot = x ? 'Click for the counties' : (cur?.states ?? []).includes(hover.id) ? 'No results yet' : 'Not voting tonight';
      } else {
        it = byState.get(hover.id);
        if (!it) return null;
        subt = it.label;
        lines = Object.entries(leaderOf(it, t).f.pct).sort((a, b) => b[1] - a[1]);
        foot = `${Math.round(revealOf(it, t) * 100)}% counted · click for the counties`;
      }
    } else if (hover.kind === 'c') {
      const x = byFips[hover.id];
      const c = (COUNTIES_BY_STATE[st ?? ''] ?? []).find((y) => y.fips === hover.id);
      if (!c) return null;
      it = stateIt;
      name = countyName(c.name, c.st);
      subt = `${US_STATE_NAMES[c.st]} · ${pty === D ? 'Democratic' : 'Republican'} Primary`;
      lines = x && x.counted > 0 ? Object.entries(x.pct).sort((a, b) => b[1] - a[1]) : [];
      foot = x && x.counted > 0 ? `${Math.round(x.counted * 100)}% in · ${x.votes.toLocaleString('en-US')} votes` : 'No votes yet';
    } else {
      it = bySeat.get(hover.id);
      name = SEAT_BY_ID[hover.id]?.name ?? it?.label ?? idLabel(hover.id);
      if (!it) { subt = 'No Primary Here Tonight'; }
      else {
        subt = `${pty === D ? 'Democratic' : 'Republican'} Primary`;
        lines = Object.entries(leaderOf(it, t).f.pct).sort((a, b) => b[1] - a[1]);
        foot = it.r.cands.length < 2 ? 'Unopposed' : `${Math.round(revealOf(it, t) * 100)}% counted${calledOf(it, t) && it.winner ? ' · called' : ''}`;
      }
    }
    const right = hover.x > 520;
    const cands = it?.r.cands ?? [];
    return (
      <div className={`usc-hover ${hoverFull ? 'full' : 'compact'}`} style={{ left: right ? undefined : hover.x + 18, right: right ? `calc(100% - ${hover.x - 18}px)` : undefined, top: Math.max(8, hover.y - 90) }}>
        <div className="usc-hh"><div><h4>{name}</h4><small>{subt}</small></div></div>
        <div className="usc-cbars">
          {lines.slice(0, hoverFull ? 6 : 3).map(([id, v]) => {
            const c = cands.find((y) => y.id === id);
            const per = c ? Object.values(g.people).find((p) => `${p.first} ${p.last}` === c.name) : undefined;
            return (
              <div key={id} className={hoverFull ? 'face' : ''}>
                <span>{hoverFull && per && <Avatar spec={per.avatar} party={c!.color} size={22} rounded="circle" />}{last(c?.name ?? id)}</span>
                <u><i style={{ width: `${v}%`, background: c?.color ?? '#888' }} /></u>
                <b className="num">{v.toFixed(1)}</b>
              </div>
            );
          })}
        </div>
        {foot && <p className="usc-note">{foot}</p>}
      </div>
    );
  })();

  // ---------------------------------------------------------------- the bar along the bottom
  const bar = (() => {
    if (pres && cur) {
      const tot = delegatesTotal(pty);
      return { label: `${need.toLocaleString('en-US')} to clinch · ${tot.toLocaleString('en-US')} delegates`, scale: 100 / tot, segs: rows.filter((r) => (r.dels ?? 0) > 0).map((r) => ({ w: r.dels!, c: r.c.color })) };
    }
    const votes = rows.reduce((a, r) => a + (r.votes ?? 0), 0);
    return { label: k > 0 ? `Half of ${big(votes)} votes` : 'Half of the vote', scale: 1, segs: rows.filter((r) => (r.pct ?? 0) > 0).map((r) => ({ w: r.pct!, c: r.c.color })) };
  })();
  const gap = (lead?.pct ?? 0) - (rows[1]?.pct ?? 0);
  const gaugeP = !cur || k <= 0 || !lead ? 0.5 : called && !runoff ? 0.99 : rows.length < 2 ? 0.99 : phi(gap / Math.max(1.5, 16 * (1 - k)));
  const playing = live && speed > 0;
  const person = (c: UsPCand) => (c.player ? g.people[g.player.personId] : Object.values(g.people).find((p) => `${p.first} ${p.last}` === c.name));
  const pc = partyColor(g, pty);
  const side = (r: (typeof rows)[number], top1: boolean): SideCol => {
    const p = person(r.c);
    return {
      kick: <b>{r.c.inc ? 'Incumbent' : pty === D ? 'Democratic Primary' : 'Republican Primary'}</b>,
      name: <>{first(r.c.name)} <b>{last(r.c.name)}</b></>,
      big: pres ? <b className="usc-big num">{r.dels ?? 0}<small>DELEGATES</small></b> : <b className="usc-big num">{(r.pct ?? 0).toFixed(1)}<i>%</i></b>,
      n2: pres ? <span className="usc-n2"><b className="num">{(r.pct ?? 0).toFixed(1)}<i>%</i></b></span> : undefined,
      sub: r.votes === undefined ? 'No votes yet' : `${Math.round(r.votes).toLocaleString('en-US')} votes`,
      col: r.c.color,
      avatar: p ? <Avatar spec={p.avatar} party={r.c.color} size={210} rounded={0} bare /> : <span className="usc-glyph">{last(r.c.name)[0]}</span>,
      won: top1 && called && !runoff,
      fill: pres ? (r.dels ?? 0) / Math.max(1, need) : (r.pct ?? 0) / 100,
    };
  };
  const watch: MoreItem[] = contests.map((x) => {
    const f = leaderOf(x, t);
    const order = Object.entries(f.f.pct).sort((a, b) => b[1] - a[1]);
    const on = revealOf(x, t) > 0 && order.length > 0;
    const c1 = x.r.cands.find((c) => c.id === order[0]?.[0]);
    const c2 = x.r.cands.find((c) => c.id === order[1]?.[0]);
    const done2 = calledOf(x, t) && !!x.winner;
    const inc = x.r.cands.find((c) => c.inc);
    return { id: x.key, name: tidy(x.label), code: x.st, w: 1, m: on ? f.lead : undefined, was: 0, counted: revealOf(x, t), called: done2, lead: on ? 'L' : undefined, flip: done2 && !!inc && x.winner !== inc.id, lPct: on ? order[0][1] : undefined, rPct: on ? order[1]?.[1] ?? 0 : undefined, lName: last(c1?.name ?? '–'), rName: last(c2?.name ?? '–'), st: x.office !== 'house' && x.st !== 'US' ? x.st : undefined, pick: () => { setSel(x.key); setOpen(x.office === 'house' ? null : x.st); root.current?.scrollTo({ top: 0, behavior: 'smooth' }); } };
  });
  const top = rows.slice(0, more ? 12 : 5);
  const rest = more ? [] : rows.slice(5);
  let extra: ReactNode = null;
  if (rest.length) extra = (
    <div className="usp-rest">
      {rest.map((r) => (
        <span key={r.c.id}><i style={{ background: r.c.color }} />{last(r.c.name)} <b className="num">{pres ? r.dels ?? 0 : r.pct === undefined ? '–' : `${r.pct.toFixed(1)}%`}</b></span>
      ))}
    </div>
  );
  return (
    <div className={`usc usp ${theme}`} data-noloc ref={root}>
     <div className="usc-screen">
      <header className="usc-top">
        <div className="usc-brand">
          <LogoMark size={34} />
          <div><b>Elected</b><small>{title}</small></div>
        </div>
        <nav className="usc-tabs" aria-label="Office">
          {offices.map((o) => (
            <button key={o} className={off === o ? 'on' : ''} onClick={() => { setOffice(o); setSel(null); setOpen(null); setHover(null); }}>{offLabel(o)}</button>
          ))}
        </nav>
        <div className="usc-opts">
          <span className="usc-pill">
            {parties.map((p) => (
              <button key={p} className={pty === p ? 'on' : ''} style={pty === p ? { color: partyColor(g, p) } : undefined} onClick={() => { setParty(p); setSel(null); setOpen(null); }}>{p === D ? 'Democratic' : 'Republican'}</button>
            ))}
          </span>
          <label>Hover<span className="usc-pill"><button className={hoverFull ? 'on' : ''} onClick={() => setHoverFull(true)}>Full</button><button className={!hoverFull ? 'on' : ''} onClick={() => setHoverFull(false)}>Compact</button></span></label>
          <label>Cities<span className="usc-pill"><button className={cities ? 'on' : ''} onClick={() => setCities(true)}>On</button><button className={!cities ? 'on' : ''} onClick={() => setCities(false)}>Off</button></span></label>
          <span className="usc-pill"><button className={!dark ? 'on' : ''} onClick={() => setTheme('light')}>Light</button><button className={dark ? 'on' : ''} onClick={() => setTheme('dark')}>Dark</button></span>
          <button className="usc-btn" onClick={onWeb}>Web Page Results</button>
          {live ? <button className="usc-btn primary" onClick={() => setT(1.02)}>Skip To The Result ›</button> : <button className="usc-btn primary" onClick={done}>Continue ›</button>}
        </div>
      </header>

      <div className="usc-body">
        <aside className="usc-left">
          <div className="usc-head usp-head">
            <Gauge p={gaugeP} left={lead?.c.color ?? pc} right={rows[1]?.c.color ?? (dark ? '#59605d' : '#b9b4aa')} dark={dark} size={150} />
            <div className="usc-headline">
              <small className="usc-kick"><b style={{ color: pc }}>{pty === D ? 'Democratic' : 'Republican'} Primary</b>{cur?.runoffNight ? ' · Runoff' : ''}</small>
              <h2 className="usp-race">{cur ? (pres ? `President: ${(cur.states ?? []).length} contest${(cur.states ?? []).length === 1 ? '' : 's'} tonight` : tidy(cur.label)) : offLabel(off)}</h2>
              <h2>{head}</h2>
              <i className="usc-inbar"><i style={{ width: `${k * 100}%` }} /></i>
              <small className="num">{Math.round(k * 100)}% in{pres ? ` · ${need.toLocaleString('en-US')} delegates to clinch` : ''}</small>
            </div>
          </div>
          {top.map((r, i) => {
            const p = person(r.c);
            const won = called && !runoff && cur?.winner === r.c.id;
            return (
              <div className="usc-side usp-side" key={r.c.id} style={{ ['--c' as string]: r.c.color }}>
                <div className="usc-art">{p ? <Avatar spec={p.avatar} party={r.c.color} size={i < 2 ? 112 : 92} rounded={0} bare /> : <span className="usc-glyph">{last(r.c.name)[0]}</span>}</div>
                <div className="usc-txt">
                  <h3>{first(r.c.name)} <b>{last(r.c.name)}</b>{r.c.player ? <small className="usp-you">you</small> : null}{won && <span className="usc-tick">✓</span>}</h3>
                  <div className="usc-nums">
                    {pres ? (
                      <>
                        <b className="usc-big num">{r.dels ?? 0}<small>DELEGATES</small></b>
                        <span className="usc-n2"><b className="num">{r.pct === undefined ? '–' : r.pct.toFixed(1)}{r.pct !== undefined && <i>%</i>}</b><small>tonight</small></span>
                      </>
                    ) : (
                      <b className="usc-big num">{r.pct === undefined ? '0.0' : r.pct.toFixed(1)}<i>%</i></b>
                    )}
                  </div>
                  <small className="usc-votes num">{r.votes === undefined ? 'no votes yet' : `${Math.round(r.votes).toLocaleString('en-US')} votes`}{r.c.inc ? ' · incumbent' : ''}</small>
                </div>
                <div className="usc-sbar"><i style={{ width: `${pres ? Math.min(100, ((r.dels ?? 0) / Math.max(1, need)) * 100) : Math.min(100, (r.pct ?? 0) * 1.6)}%` }} /></div>
              </div>
            );
          })}
          {extra}
          {rows.length > 5 && <button className="usc-more" onClick={() => setMore(!more)}>{more ? 'Fewer ↑' : 'Full line-up ↓'}</button>}
          <button className="usc-more" onClick={() => root.current?.querySelector('#usm-sbs')?.scrollIntoView({ behavior: 'smooth' })}>Side by side ↓</button>
          {off !== 'president' && ordered.length > 1 && (
            <div className="usp-races">
              <small className="usc-kick">Tonight's {offLabel(off)} primaries</small>
              {ordered.slice(0, 40).map((x) => {
                const L = leaderOf(x, t);
                const on = revealOf(x, t) > 0;
                return (
                  <button key={x.key} className={cur?.key === x.key ? 'on' : ''} onClick={() => { setSel(x.key); setOpen(off === 'house' ? null : x.st); }}>
                    <i style={{ background: on && L.c ? L.c.color : 'transparent', borderColor: on && L.c ? L.c.color : undefined }} />
                    <span>{tidy(x.label)}</span>
                    <small className="num">{x.r.cands.filter((c) => !c.out).length < 2 ? 'unopposed' : on && L.c ? `${last(L.c.name)} ${calledOf(x, t) && x.winner ? '✓' : `+${L.lead.toFixed(0)}`}` : '–'}</small>
                  </button>
                );
              })}
            </div>
          )}
        </aside>
        <main className="usc-main">
          {(st || (off === 'house' && (open || stateMode))) && (
            <div className="usc-crumb">
              {!stateMode && <button onClick={() => { setOpen(null); if (!pres && off !== 'house') setSel(null); setHover(null); }} disabled={!pres && off !== 'house' && list.length < 2}>‹ National map</button>}
              <h2><b>{US_STATE_NAMES[stateMode ? US_STATE_CODE : (st ?? open)!]}</b> {offLabel(off)}</h2>
              <small>{pty === D ? 'Democratic' : 'Republican'} Primary{pres && st ? ` · ${delegatesIn(pty, st)} Delegates` : ''}</small>
            </div>
          )}
          {stateMode && off === 'house' ? (
            <UsStateHouseMap
              dark={dark}
              geo={geoFor('usst')}
              fillSeat={fillSeat}
              version={`${off}|${pty}|${tick}|${cur?.key ?? ''}`}
              mark={cur?.r.seatId}
              defs={hatch}
              onHover={setHover}
              onPick={(_, id) => { setHover(null); const it = bySeat.get(id); if (it) setSel(it.key); }}
              overlay={card}
            />
          ) : (
          <UsCanvasMap
            dark={dark}
            st={off === 'house' ? open : st}
            layer={layer}
            cities={cities}
            fillState={fillState}
            fillCounty={fillCounty}
            fillSeat={fillSeat}
            labelOn={(code) => (pres ? !!presState(code) : !!byState.get(code) && revealOf(byState.get(code)!, t) > 0)}
            defs={hatch}
            version={`${off}|${pty}|${tick}|${cur?.key ?? ''}`}
            onHover={setHover}
            onPick={(kind, id) => {
              setHover(null);
              if (kind === 's') {
                if (pres) return (cur?.states ?? []).includes(id) && presState(id) ? setOpen(id) : undefined;
                const it = byState.get(id);
                if (it) { setSel(it.key); setOpen(id); }
              } else if (kind === 'd') {
                const it = bySeat.get(id);
                if (it) setSel(it.key);
                if (!open && SEAT_BY_ID[id]) setOpen(SEAT_BY_ID[id].state);
              }
            }}
            overlay={card}
          />
          )}
        </main>
      </div>

      <div className="usc-tally">
        <span className="usc-post">{bar.label}</span>
        <div className="usc-track">
          {bar.segs.map((s, i) => <i key={i} style={{ width: `${s.w * bar.scale}%`, background: s.c }} />)}
          <em />
        </div>
      </div>

      <footer className="usc-foot">
        <div className="usc-latest">{(() => { const c = items.filter((x) => x.winner && x.r.cands.filter((y) => !y.out).length > 1 && calledOf(x, t)).sort((a, b) => timing(b).callAt - timing(a).callAt)[0]; const w = c?.r.cands.find((y) => y.id === c.winner); return c && w ? <><i style={{ background: w.color }} /><span>{c.label}: {w.name} wins the {c.r.party === D ? 'Democratic' : 'Republican'} primary</span></> : <span>Polls close at 8:00 p.m.</span>; })()}</div>
        <div className="usc-play">
          <button className="usc-go" onClick={() => { if (!live) { setT(0); setSpeed(lastSpeed || 5); } else if (playing) { setLastSpeed(speed); setSpeed(0); } else setSpeed(lastSpeed || 5); }} aria-label={playing ? 'Pause the count' : live ? 'Run the count' : 'Play the night again'}>{playing ? '❙❙' : live ? '▶' : '↺'}</button>
          <div className="usc-clock"><b className="num">{clockText(t)}</b><small>ET</small></div>
          <div className="usc-called">
            <span><b className="num">{nCalled}/{contests.length} called</b> {!live ? 'final' : playing ? 'counting' : 'paused'}</span>
            <i><i style={{ width: `${Math.min(100, t * 100)}%` }} /></i>
          </div>
          <span className="usc-speeds">
            {[1, 5, 20].map((v) => (
              <button key={v} className={live && speed === v ? 'on' : ''} onClick={() => { if (!live) setT(0); setSpeed(v); setLastSpeed(v); }}>{v}×</button>
            ))}
          </span>
          <button className="usc-ico" title="Run the count to the end" onClick={() => setT(1.02)} disabled={!live}>Skip To The End</button>
        </div>
        <div className="usc-views" />
      </footer>
      <p className="usc-legend">
        {layer === 'counties'
          ? `Each ${countyWord(st ?? '')} in the colour of the candidate ahead there, deeper the wider the lead. Every candidate keeps one colour all night, here and on the results page.`
          : layer === 'districts'
            ? `Districts in the party's colour: solid, the sitting member renominated; lighter, a new nominee; hatched, the sitting member beaten; pale, still counting. Click one to follow it.`
            : `Each state in the colour of the candidate ahead: a light tint while it counts, solid once it is called. Click a state for its counties.`}
      </p>
     </div>
      {cur && (
        <div className="usm">
          <button className="usm-up" onClick={() => root.current?.scrollTo({ top: 0, behavior: 'smooth' })}>↑ Map</button>
          {rows.length > 1 && <SideBySide left={side(rows[0], true)} right={side(rows[1], false)} p={gaugeP} lCol={rows[0].c.color} rCol={rows[1].c.color} dark={dark} headline={head} sub={`${Math.round(k * 100)}% in${rows.length > 2 ? ` · ${rows.length - 2} more in the field` : ''}`} post={bar.label} share={pres ? [((rows[0].dels ?? 0) / Math.max(1, delegatesTotal(pty))) * 100, ((rows[1].dels ?? 0) / Math.max(1, delegatesTotal(pty))) * 100] : [rows[0].pct ?? 0, rows[1].pct ?? 0]} />}
          {!pres && watch.length > 1 && <Watch items={watch} title={<>Primaries to <b>watch</b></>} lede="Sitting members beaten first, then the closest as counted." lCol={pc} rCol={mixHex(dark ? '#1b1f1e' : '#ffffff', pc, 0.45)} oCol={pc} flipWord="Incumbent Beaten" heldWord="Called" />}
        </div>
      )}
    </div>
  );
}
