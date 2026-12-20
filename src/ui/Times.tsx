import { ListResults } from './TimesList';
import { useSticky } from './useSticky';
// The Elected Times: the election as a newspaper's live results page. It follows the count on
// election night (the same night the TV coverage shows) and keeps every result afterwards in its
// archive. Seat map with insets, the shift since last time, voter trends, seat gains by state, every
// seat grouped by how it was rated going in, a live forecast, and the newsroom's updates.
import { allSeasons } from './Primaries';
import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { JUR, COAL_SHORT, localZone, seatKind, placeName, type JurId } from '../engine/jur';
import { withJur } from '../engine/switch';
import { seatPartyVote } from '../engine/seatPartyVote';
import { apLayout, hexLayout } from './hexCarto';
import { HcCard, HcElectorates, HcElectoratePage } from './TimesHc';
import { renderToStaticMarkup } from 'react-dom/server';
import { GEO, GeoMap } from './GeoMap';
import { Avatar } from './Avatar';
import { partyColor, shade, Icon } from './common';
import { abbr } from './SeatCard';
import { fullName } from '../engine/people';
import { fmtDate } from '../engine/setup';
import { SEAT_BY_ID, twoPartyShare } from '../engine/model';
import { blocOf } from '../data/parties';
import { voterTrends, type TrendSection } from '../engine/voterTrends';
import { liveData, majorityChance, recordData, seatChance, sides, type TSeat, type TimesData } from './timesData';
import { AreaTable, ChanceDial, Check, candDesc, raceSetup, Roll, TcpTable, countRows, PrefFlow, roleOf, winLine, FocusMap, MarginBox, MarginDial, ResultsTable, SeatTip, SeatTrends, TcpBar, TimesPatterns, TrendsGrid, NzBlocBar, nzBlocSplit, nzMidKeys, blocAbbr, blocColor, blocName, clockText, flipCss, holdFill, leadFill, margin, mixHex, pct1, seatFill } from './TimesParts';
import { advanceNight, recordBooths } from '../engine/night';
import { BoothMap, SeatAbout, SeatTracker } from './TimesSeatList';
import { UsWebRaces, US_OFFICE_TITLE } from './UsTimes';
import { UsPrimaryResults, usPrimaryYear } from './UsPrimaryResults';
import { LiveButtons, LiveMap, type BoothColour, type Layer } from './LiveMap';
import { milestoneNotes } from './timesNotes';
import { Hemicycle, Cartogram, CouncilLive, CouncilPage, PartyLists, FlipsTable, Pendulum, ProjectedMap, SeatDemoTable, hasUpper } from './TimesPages';
import { finishElection } from '../engine/election';
import { finishByElection } from '../engine/byelection';
import { SPEEDS, TICK_MS, MIN_PER_TICK, SeatLocator } from '../screens/ElectionNight';
import type { ElectionRecord, GameState, NightBooth } from '../engine/types';

// ---------------------------------------------------------------- history (for the live charts)
const HISTORY: Record<string, { t: number; a: number; b: number; m: number; c: number }[]> = {};
function useHistory(g: GameState, d: TimesData, ca: number, cb: number) {
  const key = `${JUR.id}:${d.date}`;
  const h = (HISTORY[key] = HISTORY[key] ?? []);
  if (d.live && d.clock !== undefined && (!h.length || h[h.length - 1].t < d.clock)) h.push({ t: d.clock, a: ca, b: cb, m: d.two.pct, c: d.counted });
  return h;
}

// ---------------------------------------------------------------- the page
export function TimesPage({ g, d, controls, area, setArea }: { g: GameState; d: TimesData; controls?: ReactNode; area: string; setArea: (a: string) => void }) {
  const S = sides(g, d);
  const seats = area === 'all' ? d.seats : d.seats.filter((s) => s.area === area);
  const areas = useMemo(() => [...new Set(d.seats.map((s) => s.area))].filter(Boolean).sort(), [d.seats.length]);
  const me = g.people[g.player.personId];
  const [sel, setSel] = useState<string | null>(() => (me.seatId && d.seats.some((s) => s.id === me.seatId) ? me.seatId : d.seats[0]?.id ?? null));
  const chance = useMemo(() => majorityChance(d, S.a.parties, S.b.parties), [d.clock, d.seats.length, d.counted]);
  const hist = useHistory(g, d, chance.a, chance.b);
  const zone = localZone(JUR.id, d.date);
  const winnerSide = !d.by && S.a.won >= d.majority ? S.a : !d.by && S.b.won >= d.majority ? S.b : null;
  const dek = deck(g, d, S, winnerSide);
  type View = 'results' | 'map' | 'forecast' | 'trends' | 'gains' | 'vote' | 'seats' | 'council' | 'lists' | 'uspresident' | 'ussenate' | 'usgovernor' | 'usprimaries';
  const rec = d.live ? undefined : g.elections.find((e) => e.date === d.date && e.kind === 'federal');
  const upper = hasUpper() && !d.by && !JUR.presidential && (d.live ? !!g.night : !!rec?.senate);
  // America: the statewide races, each office on its own page
  const usYear = JUR.presidential && !d.by ? (d.live ? g.night?.us : rec?.us) : undefined;
  const usViews = (['president', 'senate', 'governor'] as const).filter((o) => usYear?.races.some((r) => r.office === o));
  const nav: [View, string][] = [
    ['results', 'Results'],
    ['map', 'Map'],
    ...(d.live && !d.by ? ([['forecast', 'Forecast']] as [View, string][]) : []),
    // a by-election is its own contest: no combined vote or trends across the seats
    ...(d.by ? [] : ([['trends', 'Voter Trends']] as [View, string][])),
    ...(d.by ? [] : ([['gains', 'Seat Gains']] as [View, string][])),
    ...(d.by ? [] : ([['vote', JUR.mmp ? 'Party Vote' : JUR.state ? (JUR.territory ? 'Territory Vote' : 'State Vote') : 'National Vote']] as [View, string][])),
    ...(JUR.mmp && !d.by ? ([['lists', 'Party Lists']] as [View, string][]) : []),
    ['seats', JUR.hareClark ? 'All Electorates' : 'All Seats'],
    ...(upper ? ([['council', JUR.upper]] as [View, string][]) : []),
    ...usViews.map((o) => [`us${o}` as View, US_OFFICE_TITLE[o]] as [View, string]),
    ...(JUR.presidential && !d.by && usPrimaryYear(g, d.date) ? ([['usprimaries', 'Primaries']] as [View, string][]) : []),
  ];
  const [view, setView] = useState<View>('results');
  const top = () => requestAnimationFrame(() => document.querySelector('.tt-screen')?.scrollTo({ top: 0 }));
  // a seat's full results page
  const [page, setPage] = useState<string | null>(null);
  const go = (v: View) => {
    setPage(null);
    setView(v);
    top();
  };
  const openSeat = (id: string) => {
    setPage(id);
    setSel(id);
    top();
  };
  // Hare-Clark: an electorate is opened through its first place
  const openEl = (el: string) => {
    const first = d.seats.find((x) => x.id.replace(/-\d+$/, '') === el || (SEAT_BY_ID[x.id] as { electorate?: string } | undefined)?.electorate === el);
    if (first) openSeat(first.id);
  };
  const liveLine = (
    <div className="tt-live">
      {d.live && !d.done ? <span className="tt-badge">LIVE</span> : <span className="tt-badge final">FINAL</span>}
      <span>{d.live ? `Last updated ${clockText(d.clock ?? 1080)} ${zone}` : `Results as declared · ${fmtDate(d.date)}`}</span>
      <span className="tt-in">{Math.round(d.counted)}% of the vote counted</span>
    </div>
  );
  const pageHead = (t: string, sub?: string) => (
    <>
      {liveLine}
      <h2 className="tt-h1">{d.title.replace(/ Results$/, '')}: {t}</h2>
      {sub && <p className="tt-dek">{sub}</p>}
    </>
  );
  const mapSec = (
    <section className="tt-mapsec" id="tt-map">
      {d.by ? (
        <ByMap g={g} d={d} sel={sel} setSel={setSel} />
      ) : (
        <MapBlock g={g} d={d} seats={seats} sel={sel} setSel={setSel} area={area} onOpenEl={openEl} />
      )}
      <div className="tt-side" style={JUR.listPR && !d.by ? { display: 'none' } : undefined}>
        {sel && d.seats.find((s) => s.id === sel) && (JUR.hareClark
          ? <div className="tt-seatbox"><HcCard g={g} d={d} el={(SEAT_BY_ID[sel] as { electorate?: string } | undefined)?.electorate ?? sel.replace(/-\d+$/, '')} onOpen={openEl} sel={sel} /></div>
          : <SeatBox g={g} d={d} s={d.seats.find((s) => s.id === sel)!} onDetail={() => openSeat(sel)} />)}
      </div>
    </section>
  );
  return (
    <div className="tt">
      <header className="tt-mast">
        <div className="tt-mast-row">
          <span className="tt-sec">ELECTIONS</span>
          <h1 className="tt-logo">The Elected Times</h1>
          <span className="tt-date">{fmtDate(d.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
        </div>
        <nav className="tt-nav">
          <span className="tt-year">{String(new Date(d.date).getFullYear()).split('').map((c, i) => <i key={i} style={{ background: i % 2 ? S.b.color : S.a.color }}>{c}</i>)}</span>
          {nav.map(([v, l]) => (
            <button key={v} className={!page && view === v ? 'on' : ''} onClick={() => go(v)}>{l}</button>
          ))}
          {areas.length > 1 && (
            <select value={area} onChange={(e) => setArea(e.target.value)} aria-label="Show results for">
              <option value="all">{JUR.id === 'federal' ? 'Nationwide' : JUR.mmp ? 'Nationwide' : 'Statewide'}</option>
              {areas.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          )}
          <span className="grow" />
          {controls}
        </nav>
        <KeyStrip g={g} seats={seats} onPick={openSeat} />
      </header>

      {page ? (
        <main className="tt-main" key={`seat-${page}`}>
          {JUR.hareClark
            ? <HcElectoratePage g={g} d={d} el={(SEAT_BY_ID[page] as { electorate?: string } | undefined)?.electorate ?? page.replace(/-\d+$/, '')} onBack={() => setPage(null)} onOpen={openEl} />
            : <SeatPage g={g} d={d} id={page} onBack={() => setPage(null)} onSeat={openSeat} />}
        </main>
      ) : view !== 'results' ? (
        <main className="tt-main" key={view}>
          {view === 'map' && (
            <>
              {liveLine}
              {mapSec}
              {(!d.by || d.seats.length > 1) && !JUR.hareClark && <SeatTracker g={g} d={d} seats={seats} onPick={openSeat} />}
              {!d.by && <FlipsTable g={g} d={d} onPick={openSeat} />}
            </>
          )}
          {view === 'forecast' && (
            <>
              {pageHead('Live Forecast')}
              <Forecast g={g} d={d} S={S} chance={chance} hist={hist} zone={zone} />
              <ProjectedMap g={g} d={d} onPick={openSeat} />
              <Pendulum g={g} d={d} S={S} onPick={openSeat} />
            </>
          )}
          {view === 'trends' && (
            <>
              {pageHead('Voter Trends', 'How groups of voters moved: nationwide, state by state and seat by seat.')}
              <section className="tt-trendspage"><Trends g={g} d={d} S={S} /></section>
              <SeatDemoTable g={g} d={d} S={S} onPick={openSeat} />
            </>
          )}
          {view === 'gains' && (
            <>
              {pageHead('Seat Gains')}
              <Gains g={g} d={d} S={S} setArea={(a) => { setArea(a); go('results'); }} />
              <FlipsTable g={g} d={d} onPick={openSeat} />
            </>
          )}
          {view === 'vote' && (
            <>
              {pageHead(JUR.mmp ? 'Party Vote' : JUR.state ? (JUR.territory ? 'Territory Vote' : 'State Vote') : 'National Vote')}
              <NationalVote g={g} d={d} />
              {!d.by && <Gains g={g} d={d} S={S} setArea={setArea} initial="table" />}
            </>
          )}
          {view === 'lists' && (
            <>
              {pageHead('Party Lists', 'The party vote decides how many seats each party gets; electorate winners take theirs first, and the lists fill the rest.')}
              <PartyLists g={g} d={d} />
            </>
          )}
          {view === 'seats' && (
            <>
              {pageHead(JUR.hareClark ? 'All Electorates' : 'All Seats')}
              <AllSeats g={g} d={d} seats={seats} S={S} onPick={openSeat} />
            </>
          )}
          {usYear && (view === 'uspresident' || view === 'ussenate' || view === 'usgovernor') && (
            <>
              {liveLine}
              <UsWebRaces g={g} office={view.slice(2) as 'president' | 'senate' | 'governor'} night={d.live ? g.night : undefined} year={usYear} />
            </>
          )}
          {view === 'usprimaries' && (
            <>
              <UsPrimaryResults g={g} date={d.date} />
            </>
          )}
          {view === 'council' && (
            <>
              {liveLine}
              {d.live ? <CouncilLive g={g} d={d} /> : rec?.senate ? <CouncilPage g={g} d={d} results={rec.senate.states} done /> : null}
            </>
          )}
          <Carousel g={g} d={d} S={S} zone={zone} />
          <footer className="tt-foot">
            <span>The Elected Times · Results from the {JUR.commission}{d.live ? ', updated as booths report' : ''}.</span>
          </footer>
        </main>
      ) : (
      <main className="tt-main" key="home">
        {liveLine}
        <h2 className="tt-h1" id="tt-results">{d.title}{area !== 'all' ? `: ${area}` : ''}</h2>
        <p className="tt-dek">{dek}</p>

        {!d.by ? <BigCount g={g} d={d} S={S} winner={winnerSide} /> : <ByCount g={g} d={d} onPick={openSeat} />}

        {mapSec}

        {(!d.by || d.seats.length > 1) && !JUR.hareClark && <SeatTracker g={g} d={d} seats={seats} onPick={openSeat} />}

        {!d.by && !JUR.hareClark && <Hemicycle g={g} d={d} />}

        {d.live && !d.by && <Forecast g={g} d={d} S={S} chance={chance} hist={hist} zone={zone} />}

        <section className={d.by ? 'tt-two by' : 'tt-two'} id="tt-trends">
          {!d.by && <Trends g={g} d={d} S={S} />}
          <div className="tt-rightcol">
            <Updates g={g} d={d} onPick={openSeat} zone={zone} />
            {!d.by && <LeaderResults g={g} d={d} onPick={openSeat} />}
          </div>
        </section>

        {!d.by && <Gains g={g} d={d} S={S} setArea={setArea} />}
        {!d.by && <NationalVote g={g} d={d} />}
        <AllSeats g={g} d={d} seats={seats} S={S} onPick={openSeat} />
        <Carousel g={g} d={d} S={S} zone={zone} />
        <footer className="tt-foot">
          <span>The Elected Times · Results from the {JUR.commission}{d.live ? ', updated as booths report' : ''}. Voter Trends are estimates modelled from the seats' results, the electorates' make-up and pre-election surveys.</span>
        </footer>
      </main>
      )}
    </div>
  );
}

function deck(g: GameState, d: TimesData, S: ReturnType<typeof sides>, winner: ReturnType<typeof sides>['a'] | null) {
  if (d.by) {
    const s = d.seats[0];
    if (!s?.winner || s.status === 'awaiting') return `Polls have closed in ${d.seats.map((x) => x.name).join(' and ')}. Results will appear here as each booth reports.`;
    const nm = g.parties[s.winner]?.short ?? s.winner;
    return `${nm} ${s.status === 'won' || s.status === 'called' ? (s.flip ? 'has won' : 'has held') : s.flip ? 'is ahead in' : 'is on track to hold'} ${s.name}${s.flip ? `, taking it from ${g.parties[s.prev]?.short ?? s.prev}` : ''}${JUR.mmp || JUR.fptp ? (s.cands.length ? `, ${pct1([...s.cands].sort((x, y) => y.votes - x.votes)[0].pct)} of the electorate vote` : '') : s.tcp.length ? `, ${pct1(s.tcp[0].pct)} to ${pct1(s.tcp[1]?.pct ?? 0)} after preferences` : ''}.`;
  }
  if (d.counted < 0.5 && JUR.mmp) {
    const base = Math.floor((JUR.mmpSeats ?? 120) / 2) + 1;
    return `Polls have closed. Counting is underway in all ${d.seats.filter((x) => !SEAT_BY_ID[x.id]?.list).length} electorates and the party vote. ${base} seats are needed to govern${d.majority > base ? `, or ${d.majority} with the overhang now projected` : ''}.`;
  }
  if (d.counted < 0.5) return `Polls have closed. Counting is underway in all ${d.seats.length} ${JUR.hareClark ? 'places' : 'seats'}; ${d.majority} are needed to govern in a majority.`;
  const lead = S.a.ahead >= S.b.ahead ? S.a : S.b;
  const other = lead === S.a ? S.b : S.a;
  const the = (n: string) => (JUR.mmp && /^(Left|Right)$/.test(n) ? `the ${n}` : n);
  const cap = (t: string) => t.replace(/^./, (m) => m.toUpperCase());
  if (winner) return `${cap(the(winner.name))} ${d.live && !d.done ? 'has secured' : 'won'} a majority, with ${winner.won} seats${d.live ? ' called so far' : ''}. ${cap(the(other.name))} ${d.live ? 'trails on' : 'finished with'} ${other.ahead}.`;
  if (lead.ahead >= d.majority) return `${lead.name} is ahead in ${lead.ahead} seats with ${Math.round(d.counted)}% of the vote counted: enough for a majority if its leads hold.`;
  if (JUR.presidential) return `Neither party is yet on track for the ${d.majority} seats needed to control the House. ${lead.name} lead in ${lead.ahead}, ${other.name} in ${other.ahead}.`;
  return `Neither side is on track for the ${d.majority} seats needed for a majority. ${lead.name} leads in ${lead.ahead}, ${other.name} in ${other.ahead}, and the crossbench could decide who governs.`;
}

// ---------------------------------------------------------------- the strip of key seats
function KeyStrip({ g, seats, onPick }: { g: GameState; seats: TSeat[]; onPick: (id: string) => void }) {
  // a ticker of the key seats: the marginals first, then the latest gains; it runs right to left and
  // pauses under the pointer
  const marg = [...seats].filter((s) => s.prevMargin !== undefined).sort((a, b) => (a.prevMargin ?? 99) - (b.prevMargin ?? 99)).slice(0, 18);
  const gains = seats.filter((s) => s.flip && s.status !== 'awaiting' && !marg.includes(s)).slice(0, 10);
  const list = [...new Map([...marg, ...gains].map((s) => [s.id, s])).values()];
  const item = (s: TSeat, k: string) => (
    <button key={k} onClick={() => onPick(s.id)}>
      <b>{s.name}</b> <span style={{ color: s.winner ? partyColor(g, s.winner) : undefined }}>{s.winner && s.status !== 'awaiting' ? margin(g, s.winner, s.lead) : 'Awaiting'}</span>
      {(s.status === 'won' || s.status === 'called') && s.winner && <Check color={partyColor(g, s.winner)} />}
      <small>{s.flip && s.status !== 'awaiting' && s.winner ? `${abbr(g, s.winner)} gain · ` : ''}{s.pctIn >= 95 ? '>95' : Math.round(s.pctIn)}% in</small>
    </button>
  );
  // only run (and repeat the list for a seamless loop) when the seats don't all fit: a by-election's
  // one or two seats sit still, shown once
  const box = useRef<HTMLDivElement>(null);
  const run = useRef<HTMLDivElement>(null);
  const [loop, setLoop] = useState(false);
  const ids = list.map((s) => s.id).join(',');
  useLayoutEffect(() => {
    const b = box.current;
    const r = run.current;
    if (!b || !r) return;
    const one = r.scrollWidth / (loop ? 2 : 1);
    const want = one > b.clientWidth + 4;
    if (want !== loop) setLoop(want);
  });
  return (
    <div className="tt-strip tt-ticker" ref={box}>
      <div ref={run} className={`tt-ticker-run ${loop ? '' : 'still'}`} style={loop ? { animationDuration: `${Math.max(70, list.length * 9)}s` } : undefined} data-ids={ids}>
        {list.map((s) => item(s, s.id))}
        {loop && list.map((s) => item(s, s.id + '-2'))}
      </div>
    </div>
  );
}
// ---------------------------------------------------------------- the big count
export function BigCount(props: { g: GameState; d: TimesData; S: ReturnType<typeof sides>; winner: ReturnType<typeof sides>['a'] | null }) {
  const [view, setView] = useState<'bloc' | 'party'>('bloc');
  const { g, d, S } = props;
  const counts = Object.entries(JUR.mmp ? d.nz?.seats ?? {} : d.ahead).filter(([, n]) => n > 0);
  // a party view is worth offering when a side is more than one party
  const multi = counts.filter(([p]) => S.a.parties.includes(p)).length > 1 || counts.filter(([p]) => S.b.parties.includes(p)).length > 1;
  const toggle = multi ? (
    <div className="tt-seg tt-countview">
      <button className={view === 'bloc' ? 'on' : ''} onClick={() => setView('bloc')}>Blocs</button>
      <button className={view === 'party' ? 'on' : ''} onClick={() => setView('party')}>Party</button>
    </div>
  ) : null;
  return (
    <>
      {toggle}
      {view === 'party' && multi ? <PartyCount {...props} /> : <BlocCount {...props} />}
    </>
  );
}

/** Every party on its own: the largest party of each side at either end, the rest between them, left to right. */
function PartyCount({ g, d, S }: { g: GameState; d: TimesData; S: ReturnType<typeof sides>; winner: ReturnType<typeof sides>['a'] | null }) {
  const total = d.house || 1;
  const pos = (p: string) => {
    const x = g.parties[p];
    if (!x || p === 'IND' || x.bloc === 'independent' || x.bloc === 'centre') return 0;
    return (x.econ ?? 0) + (x.social ?? 0);
  };
  const won = JUR.mmp ? d.nz?.seats ?? {} : d.ahead;
  const raw = Object.entries(won).filter(([, n]) => n > 0);
  const leftBig = [...raw].filter(([p]) => S.a.parties.includes(p)).sort((a, b) => b[1] - a[1])[0];
  const rightBig = [...raw].filter(([p]) => S.b.parties.includes(p)).sort((a, b) => b[1] - a[1])[0];
  // the largest party of each side at its end, the rest between them from left to right
  const rank = (p: string) => (p === leftBig?.[0] ? -1e3 : p === rightBig?.[0] ? 1e3 : pos(p));
  const all = raw.sort((a, b) => rank(a[0]) - rank(b[0]) || b[1] - a[1]);
  const mid = all.filter(([p]) => p !== leftBig?.[0] && p !== rightBig?.[0]);
  const shown = all.reduce((a, [, n]) => a + n, 0);
  const w = (n: number) => `${(n / total) * 100}%`;
  const nm = (p: string) => (p === 'IND' ? 'Independent' : g.parties[p]?.short ?? p);
  return (
    <div className="tt-count">
      <div className="tt-count-head">
        <div style={{ color: leftBig ? partyColor(g, leftBig[0]) : undefined }}>
          <b className="tt-big">{leftBig?.[1] ?? 0}</b>
          <span className="tt-side-name">{leftBig ? nm(leftBig[0]) : S.a.name}</span>
        </div>
        <div className="tt-count-mid">
          <div className="tt-cross">
            {mid.map(([p, n]) => <span key={p} style={{ color: partyColor(g, p) }}><b>{n}</b> {nm(p)}</span>)}
          </div>
        </div>
        <div style={{ color: rightBig ? partyColor(g, rightBig[0]) : undefined, textAlign: 'right' }}>
          <b className="tt-big">{rightBig?.[1] ?? 0}</b>
          <span className="tt-side-name">{rightBig ? nm(rightBig[0]) : S.b.name}</span>
        </div>
      </div>
      <div className="tt-bar">
        {all.map(([p, n]) => <i key={p} style={{ width: w(n), background: partyColor(g, p) }} title={`${nm(p)} ${n}`} />)}
        <i style={{ width: w(Math.max(0, total - shown)), background: '#e2e2e2' }} />
        <em style={{ left: w(d.majority) }}><span>{d.majority}<br />FOR MAJORITY</span></em>
      </div>
      <div className="tt-count-foot">
        <span>Parties left to right as they stand</span>
        {total - shown > 0 && <span>{total - shown} {JUR.mmp ? 'still to be allocated' : 'awaiting results'}</span>}
        <span>{d.majority} for a majority</span>
      </div>
    </div>
  );
}

function BlocCount({ g, d, S, winner }: { g: GameState; d: TimesData; S: ReturnType<typeof sides>; winner: ReturnType<typeof sides>['a'] | null }) {
  const total = d.house || 1;
  // the crossbench between the two sides, left to right as the parties stand, independents and the
  // centre in the middle
  const pos = (p: string) => {
    const x = g.parties[p];
    if (!x || p === 'IND' || x.bloc === 'independent' || x.bloc === 'centre') return 0;
    return (x.econ ?? 0) + (x.social ?? 0);
  };
  const aLeft = pos(S.a.parties[0] ?? 'ALP') <= pos(S.b.parties[0] ?? 'LIB');
  const others = Object.entries(JUR.mmp ? d.nz?.seats ?? {} : d.ahead)
    .filter(([p, n]) => n > 0 && !S.a.parties.includes(p) && !S.b.parties.includes(p))
    .sort((a, b) => (aLeft ? pos(a[0]) - pos(b[0]) : pos(b[0]) - pos(a[0])) || b[1] - a[1]);
  const oth = others.reduce((a, [, n]) => a + n, 0);
  const undecided = Math.max(0, total - S.a.ahead - S.b.ahead - oth);
  const w = (n: number) => `${(n / total) * 100}%`;
  return (
    <div className="tt-count">
      <div className="tt-count-head">
        <div style={{ color: S.a.color }}>
          <b className="tt-big">{S.a.ahead}</b>
          <span className="tt-side-name">{S.a.name} {winner === S.a && <Check color={S.a.color} />}</span>
        </div>
        <div className="tt-count-mid">
          {others.length > 0 && (
            <div className="tt-cross">
              {others.map(([p, n]) => (
                <span key={p} style={{ color: partyColor(g, p) }}><b>{n}</b> {g.parties[p]?.short ?? p}</span>
              ))}
            </div>
          )}
        </div>
        <div style={{ color: S.b.color, textAlign: 'right' }}>
          <b className="tt-big">{S.b.ahead}</b>
          <span className="tt-side-name">{winner === S.b && <Check color={S.b.color} />} {S.b.name}</span>
        </div>
      </div>
      <div className="tt-bar">
        <i style={{ width: w(S.a.won), background: S.a.color }} />
        <i style={{ width: w(S.a.ahead - S.a.won), background: S.a.color, opacity: 0.45 }} />
        {others.map(([p, n]) => <i key={p} style={{ width: w(n), background: partyColor(g, p), opacity: 0.85 }} />)}
        <i style={{ width: w(undecided), background: '#e2e2e2' }} />
        <i style={{ width: w(S.b.ahead - S.b.won), background: S.b.color, opacity: 0.45 }} />
        <i style={{ width: w(S.b.won), background: S.b.color }} />
        <em style={{ left: w(d.majority) }}><span>{d.majority}<br />FOR MAJORITY</span></em>
      </div>
      <div className="tt-count-foot">
        <span>{S.a.won} won · {S.a.ahead - S.a.won} leading</span>
        {undecided > 0 && <span>{undecided} {JUR.mmp ? 'still to be allocated' : 'awaiting results'}</span>}
        <span>{S.b.ahead - S.b.won} leading · {S.b.won} won</span>
      </div>
    </div>
  );
}

function ByCount({ g, d, onPick }: { g: GameState; d: TimesData; onPick: (id: string) => void }) {
  return (
    <div className="tt-bycount">
      {d.seats.map((s) => (
        <button key={s.id} className="tt-bycard" onClick={() => onPick(s.id)} style={{ ['--pc' as string]: s.winner ? partyColor(g, s.winner) : '#bbb' }}>
          <b>{s.name}</b>
          <span className="tt-big" style={{ color: s.winner ? partyColor(g, s.winner) : undefined }}>{s.winner && s.status !== 'awaiting' ? margin(g, s.winner, s.lead) : '—'}</span>
          <small>{s.winner ? `${g.parties[s.winner]?.short ?? s.winner} ${s.flip ? 'gain' : 'hold'}` : 'Awaiting results'} · {Math.round(s.pctIn)}% in</small>
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- the map
type MapMode = 'result' | 'key' | 'shift';
function MapBlock({ g, d, seats, sel, setSel, area, onOpenEl }: { g: GameState; d: TimesData; seats: TSeat[]; sel: string | null; setSel: (id: string) => void; area: string; onOpenEl?: (el: string) => void }) {
  const [mode, setMode] = useSticky<MapMode>('webNightMap', 'result');
  // geographic map, or every seat the same size (proportional)
  const [carto, setCarto] = useState(() => !!JUR.hareClark);
  const [cartoSeen, setCartoSeen] = useState(() => !!JUR.hareClark);
  const [replay, setReplay] = useState(0);
  // the street map of the whole election
  const [live, setLive] = useSticky<boolean>('webNightLive', false);
  const liveOk = true;
  const [layer, setLayer] = useSticky<Layer>('times.liveLayer', 'seats');
  const [bColour, setBColour] = useSticky<BoothColour>('times.liveBooth', 'primary');
  // work the proportional map out while the reader looks at the geographic one, so the switch is instant
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        if (JUR.id === 'federal' || JUR.mmp) apLayout();
        else hexLayout();
      } catch {
        /* drawn when asked for instead */
      }
    }, 600);
    return () => clearTimeout(t);
  }, []);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const byId = useMemo(() => Object.fromEntries(d.seats.map((s) => [s.id, s])), [d]);
  const inArea = new Set(seats.map((s) => s.id));
  const parties = [...new Set(d.seats.map((s) => s.winner).filter(Boolean) as string[])];
  const fill = (id: string) => {
    const s = byId[id];
    if (!s || !inArea.has(id)) return '#f1f1ef';
    if (mode === 'shift') return s.status === 'awaiting' ? 'url(#tt-reporting)' : '#e9e9e6';
    if (mode === 'key' && (s.prevMargin ?? 99) > 6) return '#ecece9';
    return seatFill(g, s);
  };
  // the shift runs between the night's two sides: Labor and the Coalition, or whoever has replaced one
  const S = sides(g, d);
  const classic = JUR.mmp || S.b.parties.some((p) => ['LIB', 'NAT', 'LNP', 'CLP'].includes(p));
  const sum = (list: { party: string; pct: number }[] | undefined, ps: string[]) => (list ?? []).filter((c) => ps.includes(c.party)).reduce((a, c) => a + c.pct, 0);
  const shiftOf = (s: TSeat) => (classic ? s.shift : s.prevCands && s.status !== 'awaiting' ? (sum(s.cands, S.a.parties) - sum(s.cands, S.b.parties) - (sum(s.prevCands, S.a.parties) - sum(s.prevCands, S.b.parties))) / 2 : undefined);
  const leftCol = classic ? partyColor(g, 'ALP') : S.a.color;
  const rightCol = classic ? blocColor(g, 'COAL') : S.b.color;
  // each seat's own contest (default): the arrow points to the party it moved towards, in that party's
  // colour, left for the left (Labor, Greens), right for the right (Coalition, One Nation), up for the rest
  const [shiftKind, setShiftKindRaw] = useState<'seat' | 'two'>('two');
  const setShiftKind = (k: 'seat' | 'two') => setShiftKindRaw(JUR.mmp || JUR.fptp ? 'two' : k);
  const lean = (p: string) => {
    if (p === 'IND') return 'u';
    const b = blocOf(p, g.parties);
    if (b === 'ALP' || b === 'GRN') return 'l';
    if (b === 'COAL' || b === 'ONP' || ['KAP', 'CLP', 'TOP', 'UAP', 'FF', 'LBT', 'SFF', 'ACTNZ', 'NZF'].includes(p)) return 'r';
    const econ = (g.parties[p] as { econ?: number } | undefined)?.econ;
    return econ === undefined ? 'u' : econ > 0 ? 'r' : 'l';
  };
  const arrows =
    mode === 'shift' ? (
      <g className="tt-arrows">
        {/* the urban insets get the same arrows, clipped to their frames */}
        <defs>
          {GEO.panels.map((pn) => (
            <clipPath key={pn.id} id={`tt-arw-clip-${pn.id}`}>
              <rect x={pn.rect[0]} y={pn.rect[1]} width={pn.rect[2]} height={pn.rect[3]} />
            </clipPath>
          ))}
        </defs>
        {d.seats.flatMap((s) => {
          const labels = GEO.seats[s.id]?.label ?? {};
          const own = shiftKind === 'seat';
          const sh = own ? (s.shiftBy !== undefined && s.shiftTo ? s.shiftBy : undefined) : shiftOf(s);
          if (!inArea.has(s.id) || sh === undefined || Math.abs(sh) < 0.15) return [];
          const dir = own ? lean(s.shiftTo!) : sh > 0 ? 'l' : 'r';
          const left = dir === 'l';
          const col = own ? partyColor(g, s.shiftTo!) : left ? leftCol : rightCol;
          const base = Math.min(GEO.width / 24, (GEO.width / 900) * (5 + Math.abs(sh) * 2.6));
          return Object.entries(labels).map(([key, pos]) => {
            const inset = key !== 'main';
            if (inset && !GEO.panels.some((pn) => pn.id === key)) return null;
            const len = base * (inset ? 0.8 : 1);
            const x2 = dir === 'u' ? pos[0] : pos[0] + (left ? -len : len) * 0.85;
            const y2 = pos[1] - len * (dir === 'u' ? 0.95 : 0.5);
            const hx = dir === 'u' ? len * 0.14 : (left ? 1 : -1) * len * 0.18;
            const head = dir === 'u' ? `M${x2},${y2} l${-hx},${len * 0.18} M${x2},${y2} l${hx},${len * 0.18}` : `M${x2},${y2} l${hx},${len * 0.02} M${x2},${y2} l${hx * 0.7},${len * 0.16}`;
            return (
              <g key={`${s.id}-${key}`} opacity={hover && hover.id !== s.id ? 0.55 : 1} clipPath={inset ? `url(#tt-arw-clip-${key})` : undefined}>
                <line x1={pos[0]} y1={pos[1]} x2={x2} y2={y2} stroke={col} strokeWidth={hover?.id === s.id ? 3 : 1.8} vectorEffect="non-scaling-stroke" />
                <path d={head} stroke={col} strokeWidth={1.8} fill="none" vectorEffect="non-scaling-stroke" />
              </g>
            );
          });
        })}
      </g>
    ) : null;
  const h = hover ? byId[hover.id] : undefined;
  const right = JUR.mmp ? 'National' : 'Coalition';
  const tabsEl = (
      <div className="tt-map-tabs">
        {([['result', 'By Winner'], ['key', 'Key Seats'], ['shift', d.prevYear ? `Shift From ${d.prevYear}` : 'Shift']] as [MapMode, string][]).map(([m, l]) => (
          <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
            <MapThumb g={g} d={d} mode={m} />
            {l}
          </button>
        ))}
        {live && liveOk && <LiveButtons layer={layer} setLayer={setLayer} colour={bColour} setColour={setBColour} />}
        <div className="tt-legend">
          {mode === 'shift' ? (
            <>
              <b>SHIFT IN MARGIN{JUR.noTpp ? '' : ` (${shiftKind === 'seat' ? '2CP' : JUR.mmp ? 'BLOC' : '2PP'})`}</b>
              {/* New Zealand's electorates are first past the post: there is no two-candidate count to show */}
              {!JUR.mmp && !JUR.fptp && !JUR.noTpp && (
                <div className="tt-seg tt-shiftkind">
                  <button className={shiftKind === 'two' ? 'on' : ''} onClick={() => setShiftKind('two')}>2PP</button>
                  <button className={shiftKind === 'seat' ? 'on' : ''} onClick={() => setShiftKind('seat')}>2CP</button>
                </div>
              )}
              <span><i className="arw l" style={{ background: leftCol }} /> More {classic ? (JUR.mmp ? 'Labour' : 'Labor') : S.a.name}</span>
              <span><i className="arw r" style={{ background: rightCol }} /> More {classic ? right : S.b.name}</span>
              <small>{shiftKind === 'seat' ? `Each seat's final two compared with ${d.prevYear ?? 'last time'}. Arrows take the colour of the party gaining.` : `${JUR.mmp || JUR.hareClark || JUR.fptp ? `The ${JUR.mmp ? 'Labour' : 'Labor'}–${right} margin` : 'The two-party vote'} compared with ${d.prevYear ?? 'last time'}, in seats that have counted.`} Hover an arrow for the seat.</small>
            </>
          ) : (
            <>
              <span className="tt-lg-h"><i /> Hold <i className="f" /> Gain</span>
              {parties.slice(0, 7).map((p) => (
                <span key={p}>
                  <i style={{ background: holdFill(partyColor(g, p)) }} />
                  <i style={{ background: flipCss(partyColor(g, p), 3) }} /> {g.parties[p]?.short ?? p}
                </span>
              ))}
              <small>Pale: leading, not yet called. Hatched grey: counting.</small>
            </>
          )}
        </div>
      </div>
  );
  // list PR: the constituency map with its blocs, the chamber and the leaders
  if (JUR.listPR && !d.by) return <ListResults g={g} d={d} onOpenEl={onOpenEl} />;
  return (
    <div className="tt-map">
      {tabsEl}
      <div className="tt-map-geo">
        <div className="tt-seg tt-cartotoggle">
          <button className={!carto && !live ? 'on' : ''} onClick={() => { setCarto(false); setLive(false); }}>Geographic</button>
          <button className={carto && !live ? 'on' : ''} onClick={() => { setCarto(true); setLive(false); setCartoSeen(true); setReplay((r) => r + 1); }}>{JUR.hareClark ? 'Electorates' : 'Proportional'}</button>
          {!JUR.hareClark && liveOk && <button className={live ? 'on' : ''} onClick={() => { setLive(true); setCarto(false); }}>Live Map</button>}
        </div>
        {live && liveOk && (
          <LiveMap g={g} d={d} seats={seats} sel={sel} setSel={setSel} mode={mode} shiftKind={shiftKind} layer={layer} colour={bColour} rail={tabsEl}
            renderSeat={JUR.hareClark ? undefined : (id, close, open) => <SeatPage g={g} d={d} id={id} onBack={close} onSeat={open} />}
            />
        )}
        {/* the hatching both maps use, defined once where it is always drawn: a pattern inside a hidden
            map would leave the other map's seats that use it blank */}
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs><TimesPatterns g={g} parties={parties} /></defs></svg>
        {/* both maps stay built once drawn: switching only shows one and hides the other */}
        {cartoSeen && !!JUR.hareClark && (
          <div style={{ display: carto ? 'block' : 'none' }} className="tt-thc-map">
            <HcElectorates g={g} d={d} onOpen={(el) => onOpenEl?.(el)} sel={sel} />
          </div>
        )}
        {cartoSeen && !JUR.hareClark && (
          <div style={{ display: carto ? 'contents' : 'none' }}>
          <Cartogram
            key={`ct-${mode}`}
            replay={replay}
            fill={fill}
            sel={sel}
            onSelect={setSel}
            onHover={(id, pos) => setHover(id && pos ? { id, ...pos } : null)}
            areaOf={(id) => (inArea.has(id) ? byId[id]?.area : undefined)}
            arrowOf={
              mode === 'shift'
                ? (id) => {
                    const s = byId[id];
                    if (!s || !inArea.has(id)) return null;
                    const own = shiftKind === 'seat';
                    const sh = own ? (s.shiftBy !== undefined && s.shiftTo ? s.shiftBy : undefined) : shiftOf(s);
                    if (sh === undefined || Math.abs(sh) < 0.15) return null;
                    const dir = (own ? lean(s.shiftTo!) : sh > 0 ? 'l' : 'r') as 'l' | 'r' | 'u';
                    return { dir, col: own ? partyColor(g, s.shiftTo!) : dir === 'l' ? leftCol : rightCol, mag: Math.abs(sh) };
                  }
                : undefined
            }
            overlay={carto && h && hover ? <SeatTip g={g} s={h} x={hover.x} y={hover.y} shift={mode === 'shift' ? shiftKind : undefined} /> : null}
          />
          </div>
        )}
        <div style={{ display: carto || (live && liveOk) ? 'none' : 'contents' }}>
        <GeoMap
          fill={fill}
          selected={sel}
          onSelect={setSel}
          onHover={(id, pos) => setHover(id && pos ? { id, ...pos } : null)}
          svgOverlay={arrows}
          overlay={!carto && h && hover ? <SeatTip g={g} s={h} x={hover.x} y={hover.y} shift={mode === 'shift' ? shiftKind : undefined} /> : null}
          version={`${mode}${area}${d.clock ?? ''}`}
        />
        </div>
      </div>
    </div>
  );
}

/** The map-mode buttons' pictures: the real map, drawn small. By winner: every seat held (pastel) or
 *  gained (dark); key seats: only the marginals coloured; shift: a blank map with arrows across it. */
const MapThumb = memo(
  function MapThumb({ g, d, mode }: { g: GameState; d: TimesData; mode: MapMode }) {
    const byId = Object.fromEntries(d.seats.map((s) => [s.id, s]));
    const parties = [...new Set(d.seats.map((s) => s.winner).filter(Boolean) as string[])];
    const arrows = mode === 'shift' ? d.seats.filter((s) => GEO.seats[s.id]?.label?.main).filter((_, i) => i % Math.max(1, Math.floor(d.seats.length / 9)) === 0).slice(0, 9) : [];
    const W = GEO.width;
    return (
      <svg className={`tt-thumb ${mode}`} viewBox={`0 0 ${GEO.width} ${GEO.height}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <defs><TimesPatterns g={g} parties={parties} prefix="th" /></defs>
        {Object.entries(GEO.seats).map(([id, geo]) => {
          const s = byId[id];
          const f = mode === 'shift' ? '#e4e4e1' : mode === 'key' ? (s && (s.prevMargin ?? 99) <= 6 ? seatFill(g, s, 'th') : '#e9e9e6') : seatFill(g, s, 'th');
          return <path key={id} d={geo.main} fill={f} stroke={mode === 'shift' ? '#e4e4e1' : '#fff'} strokeWidth={W / 900} />;
        })}
        {arrows.map((s, i) => {
          const [x, y] = GEO.seats[s.id].label.main;
          const left = (s.shift ?? (i % 2 ? 1 : -1)) > 0;
          const L = W / 9;
          const col = left ? partyColor(g, 'ALP') : blocColor(g, 'COAL');
          const x2 = x + (left ? -L : L);
          const y2 = y - L * 0.55;
          return (
            <g key={s.id} stroke={col} strokeWidth={W / 140} strokeLinecap="round" fill="none">
              <line x1={x} y1={y} x2={x2} y2={y2} />
              <path d={`M${x2},${y2} l${(left ? 1 : -1) * L * 0.32},${L * 0.04} M${x2},${y2} l${(left ? 1 : -1) * L * 0.2},${L * 0.28}`} />
            </g>
          );
        })}
      </svg>
    );
  },
  (a, b) => a.mode === b.mode && (a.mode === 'shift' || (a.d.seats.filter((s) => s.winner).length === b.d.seats.filter((s) => s.winner).length && Math.floor((a.d.clock ?? 0) / 20) === Math.floor((b.d.clock ?? 0) / 20) && a.d.date === b.d.date)),
);

// ---------------------------------------------------------------- one seat, beside the map
/** A by-election's map: each seat on the game's map, or the seats and their polling places on the street map. */
function ByMap({ g, d, sel, setSel }: { g: GameState; d: TimesData; sel: string | null; setSel: (id: string) => void }) {
  const [live, setLive] = useSticky<boolean>('webByLive', false);
  const liveOk = true;
  const [mode, setMode] = useState<'result' | 'shift'>('result');
  const [layer, setLayer] = useSticky<Layer>('times.byLayer', 'booths');
  const [bColour, setBColour] = useSticky<BoothColour>('times.liveBooth', 'primary');
  const canLive = !JUR.hareClark && liveOk;
  const rail = (
    <div className="tt-map-tabs">
      {([['result', 'By Winner'], ['shift', d.prevYear ? `Shift From ${d.prevYear}` : 'Shift']] as ['result' | 'shift', string][]).map(([m, l]) => (
        <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
          <span className={`tt-thumb ${m}`} />
          {l}
        </button>
      ))}
      <LiveButtons layer={layer} setLayer={setLayer} colour={bColour} setColour={setBColour} />
    </div>
  );
  return (
    <div className="tt-bywrap">
      {canLive && (
        <div className="tt-seg tt-bytoggle">
          <button className={!live ? 'on' : ''} onClick={() => setLive(false)}>Seat Map</button>
          <button className={live ? 'on' : ''} onClick={() => setLive(true)}>Live Map</button>
        </div>
      )}
      {live && canLive ? (
        <div className="tt-map tt-bylive">
          {rail}
          <div className="tt-map-geo">
            <LiveMap g={g} d={d} seats={d.seats} sel={sel} setSel={setSel} mode={mode} shiftKind="seat" layer={layer} colour={bColour} rail={rail}
              renderSeat={(id, close, open) => <SeatPage g={g} d={d} id={id} onBack={close} onSeat={open} />}
              />
          </div>
        </div>
      ) : (
        <div className="tt-bymap">
          {d.seats.map((s) => (
            <figure key={s.id}>
              <FocusMap g={g} d={d} id={s.id} />
              <figcaption>{s.name}, {s.area}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}

function SeatBox({ g, d, s, onDetail }: { g: GameState; d: TimesData; s: TSeat; onDetail: () => void }) {
  return (
    <div className="tt-seat">
      <h3>{s.name} <small>{s.area}</small></h3>
      <p className="tt-seat-dek">{seatDek(g, s)}</p>
      <ResultsTable g={g} s={s} live={d.live} all={false} compact />
      <TcpTable g={g} s={s} />
      <button className="tt-detail" onClick={onDetail}>See Detailed Results ›</button>
    </div>
  );
}
function seatDek(g: GameState, s: TSeat) {
  const held = s.prev ? `Held by ${g.parties[s.prev]?.short ?? s.prev}${s.prevMargin !== undefined ? ` on a ${s.prevMargin.toFixed(1)}% margin` : ''}.` : '';
  if (!s.winner || s.status === 'awaiting') return `${held} No votes counted yet.`;
  const w = g.parties[s.winner]?.short ?? s.winner;
  const called = s.status === 'called' || s.status === 'won';
  const sw = s.tppSwing !== undefined ? `, a ${Math.abs(s.tppSwing).toFixed(1)}% two-party swing to ${s.tppSwing >= 0 ? 'Labor' : 'the Coalition'}` : '';
  return `${held} ${called ? (s.flip ? `${w} gain` : `${w} retain`) : `${w} ${s.flip ? 'ahead, on track to gain it' : 'ahead'}`}${sw}.`;
}

// ---------------------------------------------------------------- one seat, the full page
function SeatPage({ g, d, id, onBack, onSeat }: { g: GameState; d: TimesData; id: string; onBack: () => void; onSeat: (id: string) => void }) {
  const s = d.seats.find((x) => x.id === id);
  const [mapMode, setMapMode] = useSticky<'result' | 'lead' | 'booths'>('webNightLead', 'result');
  const seenBooths = useRef<Set<string> | null>(null);
  const freshKey = useRef(0);
  const [voteKind, setVoteKind] = useState<'electorate' | 'party'>('electorate');
  const [boothPct, setBoothPct] = useState(false);
  // the polling-place tables: the five biggest first, every column sortable
  const [bAll, setBAll] = useState(false);
  const [bSort, setBSort] = useState<{ k: string; asc: boolean }>({ k: 'votes', asc: false });
  const sortTh = (k: string, label: ReactNode, cls = 'r', style?: React.CSSProperties) => (
    <th className={`${cls} tt-sort ${bSort.k === k ? 'on' : ''}`} style={style} onClick={() => setBSort(bSort.k === k ? { k, asc: !bSort.asc } : { k, asc: k === 'name' })}>
      {bSort.k === k ? (bSort.asc ? '▲ ' : '▼ ') : ''}{label}
    </th>
  );
  const sortBy = <T,>(list: T[], val: (x: T) => number | string) =>
    [...list].sort((x, y) => {
      const a = val(x), b = val(y);
      const c = typeof a === 'string' ? a.localeCompare(b as string) : (a as number) - (b as number);
      return bSort.asc ? c : -c;
    });
  const showAll = (n: number, cols: number) =>
    n > 5 ? (
      <tr className="tt-showall"><td colSpan={cols}><button onClick={() => setBAll(!bAll)}>{bAll ? '− Show fewer' : `+ Show all ${n}`}</button></td></tr>
    ) : null;
  if (!s) return null;
  const S = sides(g, d);
  const called = s.status === 'called' || s.status === 'won';
  const w = s.winner ? s.cands.find((c) => c.party === s.winner) : undefined;
  const wp = w?.personId ? g.people[w.personId] : undefined;
  const wName = g.parties[s.winner ?? '']?.short ?? s.winner;
  const two = s.tcp.length >= 2 ? [s.tcp[0], s.tcp[1]] : s.cands.length >= 2 ? [s.cands[0], s.cands[1]] : undefined;
  const p = seatChance(s);
  const lCol = two ? partyColor(g, two[0].party) : '#888';
  const rCol = two ? partyColor(g, two[1].party) : '#888';
  const sd = Math.max(0.25, s.sigma ?? 3);
  // postal batches show as one "Postal Votes" line, like the commission's own results
  const merge = (list: NightBooth[]) => {
    const post = list.filter((b) => b.kind === 'postal');
    if (post.length <= 1) return list;
    const votes = post.reduce((a, b) => a + b.votes, 0);
    const avg = (key: 'cur' | 'prev') => {
      const out: Record<string, number> = {};
      for (const b of post) for (const [k, v] of Object.entries(b[key])) out[k] = (out[k] ?? 0) + (v * b.votes) / Math.max(1, votes);
      return out;
    };
    return [...list.filter((b) => b.kind !== 'postal'), { ...post[0], name: JUR.mmp ? 'Special Votes' : 'Postal Votes', votes, cur: avg('cur'), prev: avg('prev'), reportAt: Math.max(...post.map((b) => b.reportAt)) }];
  };
  // a finished count: its polling places drawn again from the seat's result (the night's are not kept)
  const shares = (list?: { party: string; pct: number }[]) => Object.fromEntries((list ?? []).map((c) => [c.party, c.pct]));
  const recBooths = !d.live && !JUR.hareClark ? recordBooths(id, d.date, shares(s.cands), shares(s.prevCands), s.votesCounted || Math.round(s.enrolment * 0.85)) : [];
  const booths = d.live ? merge((g.night?.seats[id]?.booths ?? []).filter((b) => b.reported)).sort((a, b) => b.votes - a.votes) : merge(recBooths).sort((a, b) => b.votes - a.votes);
  const allBooths = d.live ? merge(g.night?.seats[id]?.booths ?? []) : merge(recBooths);
  const sideMap = mapMode === 'booths' && !JUR.hareClark ? 'booths' : 'result';
  const allRaw = d.live ? g.night?.seats[id]?.booths ?? [] : recBooths;
  // booths that have just reported flash yellow in the table
  const freshBooths = new Set<string>();
  if (seenBooths.current === null) seenBooths.current = new Set(booths.map((b) => b.name));
  else for (const b of booths) if (!seenBooths.current.has(b.name)) {
    freshBooths.add(b.name);
    seenBooths.current.add(b.name);
  }
  if (freshBooths.size) freshKey.current++;
  const [a2, b2] = [d.two.a, d.two.b];
  // booth two-candidate counts: the seat's flow of other preferences, applied to each booth's first preferences
  const pref = s.tcp.length >= 2 && !JUR.mmp && !JUR.hareClark && !JUR.fptp;
  const boothPair = pref ? ([s.tcp[0].party, s.tcp[1].party] as [string, string]) : undefined;
  // the share of other preferences flowing to the first of the pair: this year's from this year's
  // count, last time's from last time's, so the booths add up to the seat's own two-candidate swing
  const flowShare = (cands: { party: string; pct: number }[] | undefined, tcp: { party: string; pct: number }[] | undefined) => {
    if (!boothPair || !cands || !tcp) return undefined;
    const t = tcp.find((x) => x.party === boothPair[0]);
    if (!t || !tcp.some((x) => x.party === boothPair[1])) return undefined;
    const pa = cands.find((c) => c.party === boothPair[0])?.pct ?? 0;
    const pb = cands.find((c) => c.party === boothPair[1])?.pct ?? 0;
    const rest = 100 - pa - pb;
    return rest < 0.1 ? 0.5 : Math.max(0, Math.min(1, (t.pct - pa) / rest));
  };
  const fNow = flowShare(s.cands, s.tcp);
  const fPrev = flowShare(s.prevCands, s.prevTcp) ?? fNow;
  const boothTcp = (cur: Record<string, number>, when: 'now' | 'prev' = 'now') => {
    if (!boothPair) return undefined;
    const sum = Object.values(cur).reduce((x, v) => x + v, 0);
    if (!sum) return undefined;
    const pc = (k: string) => ((cur[k] ?? 0) / sum) * 100;
    const f = (when === 'prev' ? fPrev : fNow) ?? 0.5;
    const ba = pc(boothPair[0]);
    const bb = pc(boothPair[1]);
    return Math.max(1, Math.min(99, ba + f * Math.max(0, 100 - ba - bb) + (when === 'prev' ? prevAdj : 0)));
  };
  // one system: the polling places in so far add up to the seat's own two-candidate swing. Their
  // last-time figures are levelled so the reported total moves by exactly the seat's swing.
  let prevAdj = 0;
  {
    const seatPrev = boothPair ? s.prevTcp?.find((x) => x.party === boothPair[0])?.pct : undefined;
    const same = boothPair && s.prevTcp?.some((x) => x.party === boothPair[1]);
    const rep = booths.filter((b) => Object.keys(b.prev).length);
    const tv = rep.reduce((a, b) => a + b.votes, 0);
    if (seatPrev !== undefined && same && tv > 0) {
      const now = rep.reduce((a, b) => a + (boothTcp(b.cur) ?? 50) * b.votes, 0) / tv;
      const was = rep.reduce((a, b) => a + (boothTcp(b.prev, 'prev') ?? 50) * b.votes, 0) / tv;
      prevAdj = now - (s.tcp[0].party === boothPair![0] ? s.tcp[0].pct : 100 - s.tcp[0].pct) + seatPrev - was;
    }
  }
  return (
    <div className="tt-seatpage">
      <button className="tt-back" onClick={onBack}>‹ See All {d.title.replace(/ Results$/, '')} Results</button>
      <h2 className="tt-h1">{JUR.presidential ? `${s.electorate ?? s.name} ${d.by ? 'Special Election ' : ''}Results` : `${seatKind().one} of ${s.electorate ?? s.name} ${d.by ? 'By-Election ' : ''}Results`}</h2>
      <div className="tt-sp-meta">
        <span>{s.area}</span>
        <span>Held by {g.parties[s.prev]?.short ?? s.prev}{s.prevMargin !== undefined ? ` · ${s.prevMargin.toFixed(1)}% margin last time` : ''}</span>
        <span>{s.enrolment.toLocaleString()} enrolled</span>
      </div>
      {(() => {
        const cause = d.by ? (d.live ? g.night?.causes?.[id] : g.elections.find((e) => e.date === d.date && e.kind === 'by-election' && e.seats[id])?.causes?.[id]) : undefined;
        const race = raceSetup(g, s, d.prevYear, d.by ? { cause } : undefined);
        return race.length ? (
          <div className="tt-race">
            <b className="tt-k">The race</b>
            {race.map((t, i) => <p key={i}>{t}</p>)}
          </div>
        ) : null;
      })()}
      <div className="tt-sp-grid">
        <div className="tt-sp-main">
          {called && s.winner && (
            <div className="tt-winner" style={{ background: partyColor(g, s.winner) }}>
              <div>
                <span className="tt-k">WINNER <Check color={partyColor(g, s.winner)} bg="#fff" /></span>
                <h3>{(() => { const l = winLine(g, s, w?.personId, s.winner!); return `${l.who} ${l.rest}.`; })()}</h3>
                <small>Seat called by The Elected Times Decision Desk.</small>
              </div>
              {wp && <Avatar spec={wp.avatar} party={partyColor(g, s.winner)} size={64} rounded="circle" bare />}
            </div>
          )}
          {JUR.mmp && d.nz && (
            <div className="tt-seg tt-votekind">
              <button className={voteKind === 'electorate' ? 'on' : ''} onClick={() => setVoteKind('electorate')}>Electorate Vote</button>
              <button className={voteKind === 'party' ? 'on' : ''} onClick={() => setVoteKind('party')}>Party Vote</button>
            </div>
          )}
          {JUR.mmp && d.nz && voteKind === 'party' ? (() => {
            // the electorate's party vote: the national party vote, as this electorate leans
            const pv = seatPartyVote(s.id, d.nz!.partyVote, false, g);
            const rows = Object.entries(pv).filter(([, v]) => v > 0.05).sort((a, b) => b[1] - a[1]);
            const max = Math.max(1, ...rows.map(([, v]) => v));
            const tot = Math.max(1, s.votesCounted);
            return (
              <table className="tt-vt compact tt-pvseat">
                <thead><tr><th>Party</th><th className="r">Votes</th><th className="r">Pct.</th><th /></tr></thead>
                <tbody>
                  {rows.map(([k, v]) => (
                    <tr key={k}>
                      <td><span className="tt-sw" style={{ background: partyColor(g, k) }} />{g.parties[k]?.short ?? k}</td>
                      <td className="r num">{Math.round((v / 100) * tot).toLocaleString()}</td>
                      <td className="r num"><b>{v.toFixed(1)}%</b></td>
                      <td className="tt-pbar"><i style={{ width: `${(v / max) * 100}%`, background: partyColor(g, k) }} /></td>
                    </tr>
                  ))}
                  <tr className="tot"><td colSpan={4} className="tt-muted">The party vote in {s.name}; it decides the party's seats nationally, not who wins the electorate.</td></tr>
                </tbody>
              </table>
            );
          })() : <ResultsTable g={g} s={s} live={d.live} />}
          {!(JUR.mmp && voteKind === 'party') && <TcpTable g={g} s={s} />}
          <PrefFlow g={g} s={s} live={d.live} key={`pf-${s.id}`} />
          {d.live && !called && two && s.status !== 'awaiting' && (
            <div className="tt-sp-fc">
              <div className="tt-fc-intro">
                <h3>Live forecast</h3>
                <p>Our current best estimate is that the race {p > 0.9 ? 'is very likely to go to' : p > 0.7 ? 'leans toward' : 'is a tossup, edging toward'} <b style={{ color: lCol }}>{g.parties[two[0].party]?.short ?? two[0].party}</b>.</p>
              </div>
              <ChanceDial p={p} tick={s.votesCounted} live={d.live && !called} spread={Math.min(0.12, 0.5 * (1 - s.pctIn / 100) * (1 - Math.abs(p - 0.5) * 1.6))} left={lCol} right={rCol} caption={<b style={{ color: lCol }}>{abbr(g, two[0].party)} {Math.round(p * 100)}% to win</b>} />
              <MarginDial tick={s.votesCounted} live={d.live && !called} m={s.lead} lo={s.lead - sd} hi={s.lead + sd} left={lCol} right={rCol} max={Math.max(10, Math.ceil((Math.abs(s.lead) + sd) / 5) * 5)} caption={<><b style={{ color: lCol }}>{abbr(g, two[0].party)} +{s.lead.toFixed(1)}</b><br /><small>{abbr(g, two[0].party)} +{Math.max(0, s.lead - sd).toFixed(1)} to +{(s.lead + sd).toFixed(1)}</small></>} />
            </div>
          )}
          {s.prevCands && s.prevCands.length > 0 && (
            <section className="tt-sp-sec">
              <h4>Change since {d.prevYear ?? 'last time'}{JUR.mmp && d.nz ? `: ${voteKind === 'party' ? 'Party Vote' : 'Electorate Vote'}` : ''}</h4>
              <table className="tt-vt compact">
                <thead><tr><th>Party</th><th className="r">{d.prevYear ?? 'Last'}</th><th className="r">Now</th><th className="r">Change</th><th /></tr></thead>
                <tbody>
                  {(() => {
                    // the electorate vote, or (New Zealand) the party vote in this electorate
                    if (JUR.mmp && d.nz && voteKind === 'party') {
                      const nowPv = seatPartyVote(s.id, d.nz.partyVote, false, g);
                      const wasPv = ((SEAT_BY_ID[s.id] as { partyVote?: Record<string, number> } | undefined)?.partyVote ?? {}) as Record<string, number>;
                      const keys = [...new Set([...Object.keys(nowPv), ...Object.keys(wasPv)])].filter((k) => k !== 'OTH' && ((nowPv[k] ?? 0) > 0.05 || (wasPv[k] ?? 0) > 0.05)).sort((x, y) => (nowPv[y] ?? 0) - (nowPv[x] ?? 0));
                      return keys.map((k) => ({ pp: k, now: nowPv[k] ?? 0, was: wasPv[k] ?? 0 }));
                    }
                    return [...new Set([...s.cands.map((c) => c.party), ...s.prevCands!.map((c) => c.party)])].map((pp) => ({ pp, now: s.cands.find((c) => c.party === pp)?.pct ?? 0, was: s.prevCands!.find((c) => c.party === pp)?.pct ?? 0 }));
                  })().map(({ pp, now, was }) => {
                    const ch = now - was;
                    return (
                      <tr key={pp}>
                        <td><span className="tt-sw" style={{ background: partyColor(g, pp) }} />{g.parties[pp]?.short ?? pp}</td>
                        <td className="r num">{was ? was.toFixed(1) : '—'}</td>
                        <td className="r num"><b>{now ? now.toFixed(1) : '—'}</b></td>
                        <td className="r num" style={{ color: partyColor(g, pp), fontWeight: 600 }}>{ch >= 0 ? '+' : '−'}{Math.abs(ch).toFixed(1)}</td>
                        <td className="tt-chbar"><i style={{ width: `${Math.min(50, Math.abs(ch) * 2.5)}%`, marginLeft: ch >= 0 ? '50%' : `${50 - Math.min(50, Math.abs(ch) * 2.5)}%`, background: partyColor(g, pp) }} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {pref && s.prevTcp && s.prevTcp.length >= 2 && (
                <table className="tt-vt compact tt-tcpchange">
                  <thead><tr><th>After preferences (2CP)</th><th className="r">{d.prevYear ?? 'Last'}</th><th className="r">Now</th><th className="r">Swing</th><th /></tr></thead>
                  <tbody>
                    {s.tcp.slice(0, 2).map((t) => {
                      const was = s.prevTcp!.find((x) => x.party === t.party)?.pct;
                      const ch = was !== undefined ? t.pct - was : undefined;
                      return (
                        <tr key={t.party}>
                          <td><span className="tt-sw" style={{ background: partyColor(g, t.party) }} />{g.parties[t.party]?.short ?? t.party}</td>
                          <td className="r num">{was !== undefined ? was.toFixed(1) : '—'}</td>
                          <td className="r num"><b>{t.pct.toFixed(1)}</b></td>
                          <td className="r num" style={{ color: partyColor(g, t.party), fontWeight: 600 }}>{ch === undefined ? 'new' : `${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(1)}`}</td>
                          <td className="tt-chbar">{ch !== undefined && <i style={{ width: `${Math.min(50, Math.abs(ch) * 2.5)}%`, marginLeft: ch >= 0 ? '50%' : `${50 - Math.min(50, Math.abs(ch) * 2.5)}%`, background: partyColor(g, t.party) }} />}</td>
                        </tr>
                      );
                    })}
                    {!(s.prevTcp.some((x) => x.party === s.tcp[0].party) && s.prevTcp.some((x) => x.party === s.tcp[1].party)) && (
                      <tr><td colSpan={5} className="tt-muted">A new final two: last time it was {s.prevTcp.slice(0, 2).map((x) => `${g.parties[x.party]?.short ?? x.party} ${x.pct.toFixed(1)}`).join(' v ')}.</td></tr>
                    )}
                  </tbody>
                </table>
              )}
            </section>
          )}
          {allRaw.length > 0 && <BoothMap g={g} s={s} booths={allRaw} pair={boothPair} tcpOf={(b) => boothTcp(b.cur)} prevTcpOf={(b) => boothTcp(b.prev, 'prev')} prevYear={d.prevYear} />}
          <SeatAbout g={g} d={d} s={s} onSeat={onSeat} />
          {allBooths.length > 0 && (() => {
            // each booth's two-candidate count now and at the last election, and the shift between them
            const rows = booths.map((b) => {
              const bt = boothTcp(b.cur);
              const bp = Object.keys(b.prev).length ? boothTcp(b.prev, 'prev') : undefined;
              const top = Object.entries(b.cur).sort((x, y) => y[1] - x[1]);
              const lead = bt !== undefined ? Math.abs(bt - 50) : top[0] && top[1] ? ((top[0][1] - top[1][1]) * (top[0][1] > 1.5 ? 1 : 100)) / 2 : 0;
              const lp = bt !== undefined && boothPair ? (bt >= 50 ? boothPair[0] : boothPair[1]) : top[0]?.[0];
              return { b, bt, shift: bt !== undefined && bp !== undefined ? bt - bp : undefined, lead, lp };
            });
            const withShift = rows.filter((r) => r.shift !== undefined);
            const wsum = withShift.reduce((a, r) => a + r.b.votes, 0);
            const avg = wsum ? withShift.reduce((a, r) => a + r.shift! * r.b.votes, 0) / wsum : undefined;
            const toward = (sh: number) => (boothPair ? (sh >= 0 ? boothPair[0] : boothPair[1]) : undefined);
            const pname = (k?: string) => (!k ? '' : k === 'IND' ? 'independent' : g.parties[k]?.short ?? k);
            return (
              <section className="tt-sp-sec">
                <h4>How votes compare with {d.prevYear ?? 'last time'}</h4>
                {avg !== undefined && Math.abs(avg) >= 0.1 && (
                  <p className="tt-sub">
                    The {JUR.mmp ? 'voting places' : 'polling places'} that have reported voted{' '}
                    <b style={{ color: partyColor(g, toward(avg)!) }}>{Math.abs(avg).toFixed(1)} points more {pname(toward(avg))}</b> than they did in {d.prevYear ?? 'the last election'}.
                  </p>
                )}
                {!boothPair && (() => {
                  // first past the post: each voting place's top three, then everyone else, with the change on last time
                  const top3 = s.cands.slice(0, 3).map((c) => c.party);
                  const share = (m: Record<string, number>, k: string) => {
                    const sum = Object.values(m).reduce((x, v) => x + v, 0) || 1;
                    return (m[k] ?? 0) / sum;
                  };
                  const oth = (m: Record<string, number>) => 1 - top3.reduce((a, k) => a + share(m, k), 0);
                  const cell = (b: NightBooth, k: string | null) => {
                    const now = k ? share(b.cur, k) : oth(b.cur);
                    const had = Object.keys(b.prev).length ? (k ? share(b.prev, k) : oth(b.prev)) : undefined;
                    const ch = had !== undefined ? (now - had) * 100 : undefined;
                    const col = k ? partyColor(g, k) : '#6b6b6b';
                    // the booth's winner in its party's colour
                    const best = k !== null && top3.every((x) => share(b.cur, x) <= now) && now >= oth(b.cur);
                    return (
                      <td className="r num tt-bcell">
                        <b className={best ? 'win' : ''} style={best ? { color: col } : undefined}>{boothPct ? `${(now * 100).toFixed(1)}%` : Math.round(now * b.votes).toLocaleString()}</b>
                        <small style={{ color: col }}>{ch === undefined ? '–' : `${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(1)}%`}</small>
                      </td>
                    );
                  };
                  return (
                    <>
                    <div className="tt-seg tt-boothmode">
                      <button className={!boothPct ? 'on' : ''} onClick={() => setBoothPct(false)}>Votes</button>
                      <button className={boothPct ? 'on' : ''} onClick={() => setBoothPct(true)}>Percentages</button>
                    </div>
                    <table className="tt-vt compact tt-booths tt-booths3">
                      <thead>
                        <tr>
                          {sortTh('name', JUR.mmp ? 'Voting place' : 'Polling place', '')}
                          {top3.map((k) => <Fragment key={k}>{sortTh(k, abbr(g, k), 'r', { color: partyColor(g, k) })}</Fragment>)}
                          {sortTh('oth', 'OTH')}
                          {sortTh('votes', 'Votes')}
                        </tr>
                      </thead>
                      <tbody>
                        {(() => {
                          const val = (r: (typeof rows)[number]) => (bSort.k === 'name' ? r.b.name : bSort.k === 'votes' ? r.b.votes : bSort.k === 'oth' ? oth(r.b.cur) : share(r.b.cur, bSort.k));
                          const sorted = sortBy(rows, val);
                          return sorted.slice(0, bAll ? sorted.length : 5);
                        })().map(({ b }) => (
                          <tr key={freshBooths.has(b.name) ? `${b.name}-${freshKey.current}` : b.name} className={freshBooths.has(b.name) ? 'fresh' : ''}>
                            <td>{b.name}{freshBooths.has(b.name) && <span className="tt-newchip">NEW</span>}<small className="tt-muted tt-bsub">Change since {d.prevYear ?? 'last time'}</small></td>
                            {top3.map((k) => <Fragment key={k}>{cell(b, k)}</Fragment>)}
                            {cell(b, null)}
                            <td className="r num">{b.votes.toLocaleString()}</td>
                          </tr>
                        ))}
                        {showAll(rows.length, top3.length + 3)}
                      </tbody>
                    </table>
                    </>
                  );
                })()}
                {boothPair && <table className="tt-vt compact tt-booths">
                  <thead>
                    <tr>
                      {sortTh('name', JUR.id === 'federal' ? 'Polling place' : 'Voting centre', '')}
                      {sortTh('lead', 'Margin (2CP)', '')}
                      {sortTh('a', abbr(g, boothPair[0]), 'r', { color: partyColor(g, boothPair[0]) })}
                      {sortTh('b', abbr(g, boothPair[1]), 'r', { color: partyColor(g, boothPair[1]) })}
                      {sortTh('shift', 'Swing')}
                      {sortTh('votes', 'Votes')}
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const val = (r: (typeof rows)[number]) => (bSort.k === 'name' ? r.b.name : bSort.k === 'a' ? r.bt ?? -1 : bSort.k === 'b' ? 100 - (r.bt ?? 101) : bSort.k === 'shift' ? r.shift ?? -99 : bSort.k === 'lead' ? (r.bt !== undefined ? r.bt - 50 : 0) : r.b.votes);
                      const sorted = sortBy(rows, val);
                      return sorted.slice(0, bAll ? sorted.length : 5);
                    })().map(({ b, bt, shift, lead, lp }, i) => {
                      const tw = shift !== undefined ? toward(shift) : undefined;
                      const left = tw ? ['ALP', 'GRN'].includes(blocOf(tw, g.parties)) : false;
                      return (
                        <tr key={freshBooths.has(b.name) ? `${b.name}-${freshKey.current}` : b.name} className={freshBooths.has(b.name) ? 'fresh' : ''}>
                          <td>{b.name}{freshBooths.has(b.name) && <span className="tt-newchip">NEW</span>}</td>
                          <td style={{ color: lp ? partyColor(g, lp) : undefined, fontWeight: 600 }}>{lp ? margin(g, lp, lead) : '—'}</td>
                          {boothPair && <td className="r num" style={bt !== undefined && bt >= 50 ? { color: partyColor(g, boothPair[0]), fontWeight: 700 } : undefined}>{bt !== undefined ? bt.toFixed(1) : '—'}</td>}
                          {boothPair && <td className="r num" style={bt !== undefined && bt < 50 ? { color: partyColor(g, boothPair[1]), fontWeight: 700 } : undefined}>{bt !== undefined ? (100 - bt).toFixed(1) : '—'}</td>}
                          {boothPair && (
                            <td className="r num tt-bshift" style={{ color: tw ? partyColor(g, tw) : undefined }}>
                              {shift === undefined ? <span className="tt-muted">new</span> : `+${Math.abs(shift).toFixed(1)}`}
                            </td>
                          )}
                          <td className="r num">{b.votes.toLocaleString()}</td>
                        </tr>
                      );
                    })}
                    {showAll(rows.length, 6)}
                    {boothPair && rows.length > 0 && (() => {
                      // the total of the polling places in so far
                      const wv = rows.filter((r) => r.bt !== undefined);
                      const tv = wv.reduce((a, r) => a + r.b.votes, 0);
                      const tb = tv ? wv.reduce((a, r) => a + r.bt! * r.b.votes, 0) / tv : undefined;
                      if (tb === undefined) return null;
                      const lp = tb >= 50 ? boothPair[0] : boothPair[1];
                      const tw = avg !== undefined ? toward(avg) : undefined;
                      return (
                        <tr className="tot">
                          <td>Total reported ({rows.length})</td>
                          <td style={{ color: partyColor(g, lp) }}>{margin(g, lp, Math.abs(tb - 50))}</td>
                          <td className="r num" style={tb >= 50 ? { color: partyColor(g, boothPair[0]) } : undefined}><Roll text={tb.toFixed(1)} /></td>
                          <td className="r num" style={tb < 50 ? { color: partyColor(g, boothPair[1]) } : undefined}><Roll text={(100 - tb).toFixed(1)} /></td>
                          <td className="r num tt-bshift" style={{ color: tw ? partyColor(g, tw) : undefined }}>
                            {avg !== undefined ? `+${Math.abs(avg).toFixed(1)} ${tw ? abbr(g, tw) : ''}` : '—'}
                          </td>
                          <td className="r num"><Roll text={tv.toLocaleString()} /></td>
                        </tr>
                      );
                    })()}
                    {allBooths.length > booths.length && (
                      <tr><td colSpan={boothPair ? 6 : 3} className="tt-muted">{allBooths.length - booths.length} of {allBooths.length} still to report · about {allBooths.filter((b) => !b.reported).reduce((x, b) => x + b.votes, 0).toLocaleString()} votes</td></tr>
                    )}
                  </tbody>
                </table>}
              </section>
            );
          })()}
          <section className="tt-sp-sec">
            <h4>Results by Age, Gender, Education, Housing and Voter Group{JUR.mmp && d.nz ? `: ${voteKind === 'party' ? 'Party Vote' : 'Electorate Vote'}` : ''}</h4>
            <p className="tt-sub">Elected Times Voter Trends estimates for {s.name}, from the seat's result and its make-up.</p>
            <SeatTrends g={g} s={s} held={d.nz?.seats} pv={JUR.mmp && d.nz && voteKind === 'party' ? seatPartyVote(s.id, d.nz.partyVote, false, g) : undefined} a={a2} b={b2} aCol={blocColor(g, a2)} bCol={blocColor(g, b2)} aAbbr={blocAbbr(a2)} bAbbr={blocAbbr(b2)} />
          </section>
        </div>
        <aside className="tt-sp-side">
          <div className="tt-sidenotes">
            <b className="tt-k">On The Count In {s.name}</b>
            <dl className="tt-countdl">
              {countRows(g, s, d).map((r) => (
                <Fragment key={r.k}>
                  <dt>{r.k}</dt>
                  <dd>
                    {r.v}
                    {r.sub && <small>{r.sub}</small>}
                  </dd>
                </Fragment>
              ))}
            </dl>
          </div>
          {allRaw.length > 0 && !JUR.hareClark && (
            <div className="tt-seg tt-sp-toggle">
              <button className={sideMap !== 'booths' ? 'on' : ''} onClick={() => setMapMode('result')}>Vote Share</button>
              <button className={sideMap === 'booths' ? 'on' : ''} onClick={() => setMapMode('booths')}>Polling Booths</button>
            </div>
          )}
          {sideMap === 'booths' ? (
            <BoothMap compact g={g} s={s} booths={allRaw} pair={boothPair} tcpOf={(b) => boothTcp(b.cur)} prevTcpOf={(b) => boothTcp(b.prev, 'prev')} prevYear={d.prevYear} />
          ) : (
            <>
              <FocusMap g={g} d={d} id={id} onPick={onSeat} mode="result" />
              <div className="tt-sp-mapkey">
                {[...new Set([s.winner, ...s.cands.slice(0, 3).map((c) => c.party)].filter(Boolean) as string[])].map((pp) => (
                  <span key={pp}><i style={{ background: mixHex(partyColor(g, pp), '#ffffff', 0.6) }} />{g.parties[pp]?.short ?? pp}</span>
                ))}
                <small>Neighbouring seats shaded by their leader. Click one to see it.</small>
              </div>
            </>
          )}
          <SeatNeighbours g={g} d={d} id={id} onSeat={onSeat} S={S} />
          {d.live && allRaw.some((b) => b.reported) && (
            <div className="tt-seatfeed">
              <h4>Follow live updates</h4>
              {merge(allRaw.filter((b) => b.reported))
                .sort((a, b) => b.reportAt - a.reportAt)
                .slice(0, 8)
                .map((b, i) => {
                  const bt = boothTcp(b.cur);
                  const bp = Object.keys(b.prev).length ? boothTcp(b.prev, 'prev') : undefined;
                  const sh = bt !== undefined && bp !== undefined ? bt - bp : undefined;
                  const lead = bt !== undefined && boothPair ? (bt >= 50 ? boothPair[0] : boothPair[1]) : undefined;
                  const tw = sh !== undefined && boothPair ? (sh >= 0 ? boothPair[0] : boothPair[1]) : undefined;
                  const pn = (k?: string) => (!k ? '' : k === 'IND' ? 'the independent' : g.parties[k]?.short ?? k);
                  return (
                    <div key={i} className="tt-seatpost">
                      <small className="tt-red">{clockText(b.reportAt % 1440)} {localZone(JUR.id, d.date)}</small>
                      <p>
                        <b>{b.name}</b> reports {b.votes.toLocaleString()} votes{lead && bt !== undefined && !JUR.mmp && !JUR.fptp ? `: ${pn(lead)} ${Math.max(bt, 100 - bt).toFixed(1)}% after preferences` : ''}
                        {sh !== undefined && Math.abs(sh) >= 0.3 ? <>, a <span style={{ color: tw ? partyColor(g, tw) : undefined, fontWeight: 700 }}>{Math.abs(sh).toFixed(1)}-point swing to {pn(tw)}</span> on {d.prevYear ?? 'last time'}</> : sh !== undefined ? ', little changed on last time' : ''}.
                      </p>
                    </div>
                  );
                })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
function SeatNeighbours({ g, d, id, onSeat }: { g: GameState; d: TimesData; id: string; onSeat: (id: string) => void; S: ReturnType<typeof sides> }) {
  const s = d.seats.find((x) => x.id === id)!;
  const near = d.seats.filter((x) => x.id !== id && x.area === s.area).sort((x, y) => (x.prevMargin ?? 99) - (y.prevMargin ?? 99)).slice(0, 8);
  if (!near.length) return null;
  return (
    <div className="tt-near">
      <b className="tt-gh">Other key seats in {s.area}</b>
      {near.map((x) => (
        <button key={x.id} onClick={() => onSeat(x.id)}>
          <u>{x.name}</u>
          <MarginBox g={g} s={x} />
          <small>{x.pctIn >= 95 ? '>95' : Math.round(x.pctIn)}%</small>
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- the live forecast
function LineChart({ series, h = 120, min = 0, max = 1, fmt, marks }: { series: { color: string; pts: [number, number][]; dashed?: boolean; label?: string }[]; h?: number; min?: number; max?: number; fmt?: (v: number) => string; marks?: number[] }) {
  const xs = series.flatMap((s) => s.pts.map((p) => p[0]));
  const x0 = Math.min(1080, ...xs);
  const x1 = Math.max(x0 + 60, ...xs);
  const W = 520;
  const X = (t: number) => 30 + ((t - x0) / (x1 - x0)) * (W - 40);
  const Y = (v: number) => 8 + (1 - (Math.max(min, Math.min(max, v)) - min) / (max - min)) * (h - 26);
  return (
    <svg className="tt-chart" viewBox={`0 0 ${W} ${h}`}>
      {(marks ?? [min, (min + max) / 2, max]).map((m) => (
        <g key={m}>
          <line x1={30} x2={W - 10} y1={Y(m)} y2={Y(m)} stroke="#e4e4e4" />
          <text x={2} y={Y(m) + 3} className="tt-gtick">{fmt ? fmt(m) : m}</text>
        </g>
      ))}
      {Array.from({ length: Math.floor((x1 - x0) / 60) + 1 }, (_, i) => x0 + i * 60).map((t) => (
        <text key={t} x={X(t)} y={h - 4} className="tt-gtick" textAnchor="middle">{clockText(t).replace(':00', '').replace(/ ?[ap]\.m\./, (m) => m.trim().toUpperCase().replace(/\./g, ''))}</text>
      ))}
      {series.map((s, i) => (
        <polyline key={i} fill="none" stroke={s.color} strokeWidth={2.2} strokeDasharray={s.dashed ? '3 3' : undefined} points={s.pts.map(([t, v]) => `${X(t)},${Y(v)}`).join(' ')} />
      ))}
    </svg>
  );
}
function Forecast({ g, d, S, chance, hist, zone }: { g: GameState; d: TimesData; S: ReturnType<typeof sides>; chance: ReturnType<typeof majorityChance>; hist: { t: number; a: number; b: number; m: number; c: number }[]; zone: string }) {
  const v = chance.b - chance.a;
  const fav = JUR.mmp
    ? chance.a > 0.5 ? `The ${S.a.name} bloc favoured to govern` : chance.b > 0.5 ? `The ${S.b.name} bloc favoured to govern` : 'Neither bloc is on course for a majority'
    : chance.a > 0.5 ? `${S.a.name} favoured for a majority` : chance.b > 0.5 ? `${S.b.name} favoured for a majority` : 'A hung parliament is the likeliest result';
  const m = d.two.pct - 50;
  const aName = JUR.mmp ? 'Left' : blocName(g, d.two.a);
  const bName = JUR.mmp ? 'Right' : blocName(g, d.two.b);
  const sd = Math.max(0.2, 3 * (1 - d.counted / 100));
  return (
    <section className="tt-forecast" id="tt-forecast">
      <div className="tt-fc-intro">
        <h3>Live forecast</h3>
        <p>Our model estimates who will win in real time from the pre-election margins, the votes counted and the votes we think remain. Our current best estimate: <b style={{ color: chance.a > 0.5 ? S.a.color : chance.b > 0.5 ? S.b.color : '#333' }}>{fav.replace(/^\w/, (c) => c.toLowerCase())}</b>.</p>
      </div>
      <ChanceDial
        title={JUR.mmp ? 'Chance of forming a government' : 'Chance of a majority'}
        p={0.5 + (chance.a - chance.b) / 2}
        live={d.live && !d.done}
        tick={Math.round(d.counted * 10)}
        spread={Math.min(0.1, 0.35 * (1 - d.counted / 100))}
        left={S.a.color}
        right={S.b.color}
        caption={<><b style={{ color: chance.a > 0.5 ? S.a.color : chance.b > 0.5 ? S.b.color : '#555' }}>{fav}</b><br /><small>{S.a.short} {Math.round(chance.a * 100)}% · {JUR.mmp ? 'no majority' : 'hung'} {Math.round(chance.hung * 100)}% · {S.b.short} {Math.round(chance.b * 100)}%</small></>}
      />
      <MarginDial
        title={JUR.mmp ? 'Estimated bloc margin' : JUR.noTpp ? 'Estimated lead' : d.two.classic ? 'Estimated two-party margin' : 'Estimated two-candidate margin'}
        m={m * 2}
        lo={m * 2 - sd * 2}
        hi={m * 2 + sd * 2}
        live={d.live && !d.done}
        tick={Math.round(d.counted * 10)}
        max={Math.max(10, Math.ceil((Math.abs(m * 2) + sd * 2) / 5) * 5)}
        left={blocColor(g, d.two.a)}
        right={blocColor(g, d.two.b)}
        caption={<><b style={{ color: m >= 0 ? blocColor(g, d.two.a) : blocColor(g, d.two.b) }}>{m >= 0 ? aName : bName} +{Math.abs(m * 2).toFixed(1)}</b><br /><small>{m >= 0 ? aName : bName} +{Math.max(0, Math.abs(m * 2) - sd * 2).toFixed(1)} to +{(Math.abs(m * 2) + sd * 2).toFixed(1)}</small></>}
      />
      {hist.length > 1 && (
        <div className="tt-fc-charts">
          <div><b className="tt-gh">Chance of a majority over time</b><LineChart max={1} fmt={(x) => `${Math.round(x * 100)}%`} series={[{ color: S.a.color, pts: hist.map((h) => [h.t, h.a]) }, { color: S.b.color, pts: hist.map((h) => [h.t, h.b]) }]} /></div>
          <div><b className="tt-gh">Estimated margin over time</b><LineChart min={35} max={65} marks={[40, 50, 60]} fmt={(x) => `${x}`} series={[{ color: blocColor(g, d.two.a), pts: hist.map((h) => [h.t, h.m]) }, { color: blocColor(g, d.two.b), pts: hist.map((h) => [h.t, 100 - h.m]), dashed: true }]} /></div>
          <div><b className="tt-gh">Votes counted over time ({zone})</b><LineChart max={100} fmt={(x) => `${x}%`} series={[{ color: '#666', pts: hist.map((h) => [h.t, h.c]) }]} /></div>
        </div>
      )}
      <Remaining g={g} d={d} />
    </section>
  );
}
/** Where votes remain: bubbles for the leader's lead in counted votes, and for the votes still out. */
function Remaining({ g, d }: { g: GameState; d: TimesData }) {
  const bub = (kind: 'lead' | 'left') => (
    <g>
      {d.seats.map((s) => {
        const pos = GEO.seats[s.id]?.label?.main;
        if (!pos) return null;
        const v = kind === 'lead' ? Math.abs(((s.lead * 2) / 100) * s.votesCounted) : Math.max(0, s.votesExpected - s.votesCounted);
        if (v < 200) return null;
        const r = Math.min(GEO.width / 28, (Math.sqrt(v) * GEO.width) / 9000);
        const col = kind === 'lead' ? (s.winner ? partyColor(g, s.winner) : '#999') : '#888';
        return <circle key={s.id} cx={pos[0]} cy={pos[1]} r={r} fill={col} fillOpacity={kind === 'lead' ? 0.3 : 0.12} stroke={col} strokeWidth={1} vectorEffect="non-scaling-stroke" />;
      })}
    </g>
  );
  return (
    <div className="tt-remain">
      <div className="tt-fc-intro">
        <b>Where votes remain</b>
        <p>Circles on the left show how far each seat's leader is ahead in the votes counted; on the right, the votes still to come.</p>
      </div>
      <div><b className="tt-gh">Votes reported</b><GeoMap fill={() => '#f4f4f2'} interactive={false} showInsets={false} svgOverlay={bub('lead')} version={d.clock} /></div>
      <div><b className="tt-gh">Remaining votes</b><GeoMap fill={() => '#f4f4f2'} interactive={false} showInsets={false} svgOverlay={bub('left')} version={d.clock} /></div>
    </div>
  );
}

// ---------------------------------------------------------------- voter trends
function Trends({ g, d, S }: { g: GameState; d: TimesData; S: ReturnType<typeof sides> }) {
  const nz = !!JUR.mmp;
  const basis = nz && d.nz ? d.nz.partyVote : d.primary;
  const seatVotes = (data: TimesData) => data.seats.filter((s) => s.votesCounted > 0).map((s) => ({ id: s.id, pct: Object.fromEntries(s.cands.map((c) => [c.party, c.pct])), votes: s.votesCounted }));
  const now = useMemo(() => (Object.keys(basis).length ? voterTrends(g, basis, seatVotes(d), nz) : []), [d.counted, d.seats.length]);
  // last time: the same estimate from the previous election's results
  const prev = useMemo<TrendSection[]>(() => {
    const pr = [...g.elections].reverse().find((e) => e.kind === 'federal' && e.date < d.date);
    if (!pr) return [];
    const sv = Object.values(pr.seats).map((r) => ({ id: r.seatId, pct: Object.fromEntries(r.candidates.map((c) => [c.party, c.pct])), votes: r.formal }));
    return voterTrends(g, pr.primary as Record<string, number>, sv, nz);
  }, [d.date]);
  const [a, b] = [d.two.a, d.two.b];
  // the groups' two-party split, lined up with the count's own two-party figure
  const off = Object.keys(basis).length ? d.two.pct - twoPartyShare(basis, a, b) : 0;
  const share = (p: Record<string, number>) => Math.max(1, Math.min(99, twoPartyShare(p, a, b) + off));
  const aCol = blocColor(g, a);
  const bCol = blocColor(g, b);
  const aN = nz ? 'Left' : blocName(g, a);
  const bN = nz ? 'Right' : blocName(g, b);
  const ab = (k: string, n: string) => (nz ? (k === a ? 'L' : 'R') : blocAbbr(k));
  const [view, setView] = useState<'all' | 'areas'>('all');
  // the census groups (age, gender, education, housing) or the game's voter groups, banner by banner
  const [part, setPart] = useSticky<'demo' | 'groups'>('trends.part', 'demo');
  const isGroup = (sec: TrendSection) => sec.title.startsWith('Voter groups');
  const shown = now.filter((sec) => !sec.title || (part === 'groups') === isGroup(sec));
  const prevOf = (sec: TrendSection) => prev.find((x) => x.title === sec.title);
  const [mode, setMode] = useState<'two' | 'parties'>(JUR.noTpp ? 'parties' : 'two');
  // the parties left to right as they stand
  const lr = (k: string) => {
    const p = g.parties[k === 'COAL' ? 'LIB' : k];
    if (!p || k === 'IND' || k === 'OTH' || p.bloc === 'independent' || p.bloc === 'centre') return k === 'OTH' ? 0.1 : 0;
    return (p.econ ?? 0) + (p.social ?? 0);
  };
  const kcol = (k: string) => (k === 'OTH' ? '#9a9a9a' : blocColor(g, k));
  const kname = (k: string) => (k === 'OTH' ? 'Others' : k === 'IND' ? 'Ind.' : nz ? g.parties[k === 'COAL' ? 'LIB' : k]?.short ?? k : blocAbbr(k));
  if (!now.length) return <div className="tt-trends"><h3>Results by age, gender, education and housing</h3><p className="tt-muted">Voter Trends appear once votes are counted.</p></div>;
  return (
    <div className="tt-trends">
      <div className="tt-sechead">
        <h3>{part === 'groups' ? 'Results by voter group' : 'Results by age, gender, education and housing'}</h3>
        {!JUR.mmp && (
          <div className="tt-seg">
            <button className={part === 'demo' ? 'on' : ''} onClick={() => setPart('demo')}>Demographics</button>
            <button className={part === 'groups' ? 'on' : ''} onClick={() => setPart('groups')}>Voter Groups</button>
          </div>
        )}
        {!d.by && (
          <div className="tt-seg">
            <button className={view === 'all' ? 'on' : ''} onClick={() => setView('all')}>{JUR.id === 'federal' || JUR.mmp ? 'Nationwide' : 'Statewide'}</button>
            <button className={view === 'areas' ? 'on' : ''} onClick={() => setView('areas')}>By {JUR.id === 'federal' ? 'state' : 'region'}</button>
          </div>
        )}
        {view === 'all' && (
          <div className="tt-seg">
            {!JUR.noTpp && <button className={mode === 'two' ? 'on' : ''} onClick={() => setMode('two')} title={nz ? 'Left, Right and the parties with neither' : 'The two-party-preferred vote'}>{nz ? 'Blocs' : d.two.classic ? '2PP' : '2CP'}</button>}
            <button className={mode === 'parties' ? 'on' : ''} onClick={() => setMode('parties')}>Party</button>
          </div>
        )}
      </div>
      <p className="tt-sub">See the preliminary <u>Elected Times Voter Trends</u> estimates for the {new Date(d.date).getFullYear()} {nz ? 'party vote' : JUR.noTpp ? 'popular vote' : d.two.classic ? 'two-party-preferred vote' : `${aN}–${bN} contest`}{view === 'areas' ? `, ${JUR.id === 'federal' ? 'state' : 'region'} by ${JUR.id === 'federal' ? 'state' : 'region'}` : ''}.</p>
      {view === 'all' && mode === 'parties' ? (() => {
        const keys = [...new Set(shown.flatMap((sec) => sec.rows.flatMap((r) => Object.keys(r.primary))))].filter((k) => now[0].rows[0].primary[k] > 0.3).sort((x, y) => lr(x) - lr(y));
        return (
          <table className="tt-tr tt-trp">
            <thead><tr><th>{JUR.short === 'Federal' ? 'Australia' : JUR.name}</th><th colSpan={2}>{keys.map((k) => <span key={k} className="tt-trp-k"><i style={{ background: kcol(k) }} />{kname(k)}</span>)}</th></tr></thead>
            {shown.map((sec, si) => (
              <tbody key={si}>
                {sec.title && <tr className="tt-trh"><td colSpan={3}>{sec.title.replace(/^Voter groups: /, '')}</td></tr>}
                {sec.rows.map((r) => {
                  const tot = keys.reduce((x, k) => x + (r.primary[k] ?? 0), 0) || 1;
                  return (
                    <tr key={r.key}>
                      <td>{r.label}{sec.title && <small>{Math.round(r.weight * 100)}%</small>}</td>
                      <td colSpan={2}>
                        <div className="tt-trbar multi">
                          {keys.map((k) => {
                            const v = ((r.primary[k] ?? 0) / tot) * 100;
                            return <i key={k} style={{ flex: `${Math.max(0.0001, v)} 1 0`, background: kcol(k) }} title={`${kname(k)} ${v.toFixed(0)}%`}>{v >= 8 ? `${Math.round(v)}` : ''}</i>;
                          })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        );
      })() : view === 'all' && nz ? (() => {
        // New Zealand: the Left and Right, and every party that sits with neither between them
        const mids = nzMidKeys(g, now.flatMap((sec) => sec.rows.map((r) => r.primary)), d.nz?.seats);
        const lcol = partyColor(g, 'ALP');
        const rcol = partyColor(g, 'LIB');
        const gap = (p: Record<string, number>) => {
          const x = nzBlocSplit(g, p);
          return x.L - x.R;
        };
        return (
          <table className="tt-tr tt-trnz">
            <thead>
              <tr>
                <th>{JUR.name}</th>
                <th>Margin</th>
                <th colSpan={2}>
                  <span className="tt-trnz-h">
                    <b style={{ color: lcol }}>Left</b>
                    <span>
                      {mids.map((k) => <span key={k} className="tt-trp-k"><i style={{ background: partyColor(g, k) }} />{g.parties[k]?.short ?? k}</span>)}
                      <span className="tt-trp-k"><i style={{ background: '#a3a3a3' }} />Others</span>
                    </span>
                    <b style={{ color: rcol }}>Right</b>
                  </span>
                </th>
                <th>Shift From {d.prevYear ?? 'Last Time'}</th>
              </tr>
            </thead>
            {shown.map((sec, si) => (
              <tbody key={si}>
                {sec.title && <tr className="tt-trh"><td colSpan={5}>{sec.title.replace(/^Voter groups: /, '')}</td></tr>}
                {sec.rows.map((r) => {
                  const mg = gap(r.primary);
                  const was = prevOf(sec)?.rows.find((x) => x.key === r.key);
                  const shift = was ? mg - gap(was.primary) : undefined;
                  return (
                    <tr key={r.key}>
                      <td>{r.label}{sec.title && <small>{Math.round(r.weight * 100)}%{(si === 1 && r.key === 'men') || (si === 1 && isGroup(sec) && sec.rows[0] === r) ? ' of voters' : ''}</small>}</td>
                      <td className="tt-mg" style={{ color: Math.abs(mg) < 0.5 ? '#555' : mg >= 0 ? lcol : rcol }}>{Math.abs(mg) < 0.5 ? 'Even' : `${mg >= 0 ? 'L' : 'R'}+${Math.abs(mg).toFixed(0)}`}</td>
                      <td colSpan={2}><NzBlocBar g={g} prim={r.primary} mids={mids} /></td>
                      <td className="tt-shift">
                        {shift !== undefined && Math.abs(shift) >= 0.5 && (
                          <span style={{ color: shift >= 0 ? lcol : rcol }}>
                            {shift >= 0 ? 'L' : 'R'}+{Math.abs(shift).toFixed(0)} <i className={`tt-arrow ${shift >= 0 ? 'l' : 'r'}`} style={{ width: Math.min(56, 8 + Math.abs(shift) * 5), background: shift >= 0 ? lcol : rcol }} />
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        );
      })() : view === 'areas' ? <TrendsGrid g={g} d={d} a={a} b={b} aCol={aCol} bCol={bCol} aAbbr={ab(a, aN)} bAbbr={ab(b, bN)} part={part} /> : (
      <table className="tt-tr">
        <thead>
          <tr><th>{JUR.short === 'Federal' ? 'Australia' : JUR.name}</th><th>Margin</th><th style={{ color: aCol }}>{aN}</th><th style={{ color: bCol, textAlign: 'right' }}>{bN}</th><th>Shift From {d.prevYear ?? 'Last Time'}</th></tr>
        </thead>
        {shown.map((sec, si) => (
          <tbody key={si}>
            {sec.title && <tr className="tt-trh"><td colSpan={5}>{sec.title.replace(/^Voter groups: /, '')}</td></tr>}
            {sec.rows.map((r) => {
              const v = share(r.primary);
              const was = prevOf(sec)?.rows.find((x) => x.key === r.key);
              const wv = was ? share(was.primary) : undefined;
              const mg = v - 50;
              const shift = wv !== undefined ? v - wv : undefined;
              return (
                <tr key={r.key}>
                  <td>{r.label}{sec.title && <small>{Math.round(r.weight * 100)}%{(si === 1 && r.key === 'men') || (si === 1 && isGroup(sec) && sec.rows[0] === r) ? ' of voters' : ''}</small>}</td>
                  <td className="tt-mg" style={{ color: Math.abs(mg) < 0.5 ? '#555' : mg >= 0 ? aCol : bCol }}>{Math.abs(mg) < 0.5 ? 'Even' : `${mg >= 0 ? ab(a, aN) : ab(b, bN)}+${Math.abs(mg).toFixed(0)}`}</td>
                  <td colSpan={2}>
                    <div className="tt-trbar">
                      <i style={{ width: `${v}%`, background: aCol }}>{Math.round(v)}%</i>
                      <i style={{ width: `${100 - v}%`, background: bCol }}>{Math.round(100 - v)}%</i>
                      <em />
                    </div>
                  </td>
                  <td className="tt-shift">
                    {shift !== undefined && Math.abs(shift) >= 0.5 && (
                      <span style={{ color: shift >= 0 ? aCol : bCol }}>
                        {shift >= 0 ? ab(a, aN) : ab(b, bN)}+{Math.abs(shift).toFixed(0)} <i className={`tt-arrow ${shift >= 0 ? 'l' : 'r'}`} style={{ width: Math.min(56, 8 + Math.abs(shift) * 5), background: shift >= 0 ? aCol : bCol }} />
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
      )}
      <p className="tt-note">Estimates, from pre-election surveys of each group adjusted to the seats' results and their make-up. {nz ? 'Margins are the Left bloc against the Right bloc in the party vote; parties that sit with neither are shown between them.' : d.two.classic ? 'Margins are after preferences.' : `Margins are after preferences, ${aN} against ${bN}.`} Last updated {d.live ? `with ${Math.round(d.counted)}% counted` : fmtDate(d.date)}.</p>
    </div>
  );
}

// ---------------------------------------------------------------- the latest updates
function Updates({ g, d, onPick, zone }: { g: GameState; d: TimesData; onPick: (id: string) => void; zone: string }) {
  const [n, setN] = useState(8);
  const items = useMemo(() => {
    const byId = Object.fromEntries(d.seats.map((s) => [s.id, s]));
    const list = d.live ? [...d.calls].reverse().map((c) => ({ s: byId[c.seatId], minute: c.minute })) : d.seats.filter((s) => s.flip).concat(d.seats.filter((s) => !s.flip && (s.prevMargin ?? 99) < 5)).map((s) => ({ s, minute: undefined as number | undefined }));
    return list.filter((x) => x.s?.winner);
  }, [d.calls.length, d.seats.length, d.live]);
  return (
    <aside className="tt-updates" id="tt-updates">
      <h3>Latest {JUR.hareClark ? 'electorate' : 'seat'} updates</h3>
      {items.length === 0 && <p className="tt-muted">No seats have been called yet.</p>}
      {items.slice(0, n).map(({ s, minute }, i) => {
        const c = s.cands.find((x) => x.party === s.winner);
        const per = c?.personId ? g.people[c.personId] : undefined;
        const party = g.parties[s.winner!]?.name ?? s.winner;
        const short = g.parties[s.winner!]?.short ?? s.winner ?? '';
        // the two-party swing, as it reads for the winner (Labor or the Coalition only)
        const swingTo = s.tppSwing === undefined ? undefined : s.winner === 'ALP' ? s.tppSwing : ['LIB', 'NAT', 'LNP', 'CLP'].includes(s.winner!) ? -s.tppSwing : undefined;
        const prevParty = g.parties[s.prev]?.short ?? s.prev;
        return (
          <button key={s.id + i} className="tt-upd" onClick={() => onPick(s.id)}>
            <div>
              <u>{s.name}</u> ›
              <p>
                <Check color={partyColor(g, s.winner!)} />{' '}
                {(() => {
                  const role = per ? roleOf(g, per.id) : undefined;
                  const lost = s.member && per && s.member !== per.id && s.cands.some((c) => c.personId === s.member) ? roleOf(g, s.member) : undefined;
                  return (
                    <>
                      {role && `${role} `}<b style={{ color: partyColor(g, s.winner!) }}>{per ? fullName(per) : party}</b>
                      {per && !role ? `, ${candDesc(g, s, per.id, s.winner!)}, ` : ' '}
                      {s.flip ? `wins ${s.name}, taking the seat from ${prevParty}` : per && per.id === s.member ? `wins re-election in ${s.name}` : `holds ${s.name} for ${short}`}
                      {lost && `, defeating ${lost} ${fullName(g.people[s.member!])}`}
                    </>
                  );
                })()}
                {swingTo !== undefined && Math.abs(swingTo) >= 1 ? (swingTo > 0 ? ` on a ${swingTo.toFixed(1)}% swing to ${short}.` : ` despite a ${Math.abs(swingTo).toFixed(1)}% swing against ${short}.`) : '.'}
              </p>
              <small>{minute !== undefined ? `${clockText(minute)} ${zone}` : fmtDate(d.date)} · The Elected Times</small>
            </div>
            {per && <Avatar spec={per.avatar} party={partyColor(g, s.winner)} size={44} rounded="circle" />}
          </button>
        );
      })}
      {items.length > n && <button className="tt-more" onClick={() => setN(n + 10)}>Show more</button>}
    </aside>
  );
}

// ---------------------------------------------------------------- seat gains by state
function Gains({ g, d, S, setArea, initial = 'gains' }: { g: GameState; d: TimesData; S: ReturnType<typeof sides>; setArea: (a: string) => void; initial?: 'gains' | 'table' }) {
  const [all, setAll] = useState(false);
  const [tab, setTab] = useState<'gains' | 'table'>(initial);
  const inA = (p?: string) => !!p && S.a.parties.includes(p);
  const inB = (p?: string) => !!p && S.b.parties.includes(p);
  const rows: Record<string, { a: number; b: number; o: number; undecided: number }> = {};
  for (const s of d.seats) {
    const r = (rows[s.area] = rows[s.area] ?? { a: 0, b: 0, o: 0, undecided: 0 });
    if (!s.winner || s.status === 'awaiting' || s.status === 'leading' || s.status === 'tooClose') {
      r.undecided++;
      continue;
    }
    if (!s.flip) continue;
    if (inA(s.winner)) r.a++;
    else if (inB(s.winner)) r.b++;
    else r.o++;
    if (inA(s.prev)) r.a--;
    else if (inB(s.prev)) r.b--;
    else r.o--;
  }
  const net = Object.entries(rows).map(([k, r]) => ({ k, ...r, net: Math.max(Math.abs(r.a), Math.abs(r.b)) }));
  const gainA = net.reduce((a, r) => a + r.a, 0);
  const gainB = net.reduce((a, r) => a + r.b, 0);
  const lead = gainA >= gainB ? S.a : S.b;
  const total = Math.max(gainA, gainB);
  const sorted = net.filter((r) => r.a || r.b || r.o || r.undecided).sort((x, y) => Math.abs(y.net) - Math.abs(x.net) || y.undecided - x.undecided);
  const shown = all ? sorted : sorted.slice(0, 9);
  const cell = (r: (typeof net)[number]) => {
    if (!r.a && !r.b && !r.o) return <span className="tt-muted">{r.undecided ? '—' : 'No change'}</span>;
    const parts: ReactNode[] = [];
    // each bloc's own net change: a seat taken from the other side counts once, not twice
    if (r.a > 0) parts.push(<b key="a" style={{ color: S.a.color }}>+{r.a} {S.a.short}. </b>);
    if (r.b > 0) parts.push(<b key="b" style={{ color: S.b.color }}>+{r.b} {S.b.short}. </b>);
    if (r.o) parts.push(<span key="o" className="tt-muted"> {r.o > 0 ? '+' : '−'}{Math.abs(r.o)} crossbench</span>);
    if (!parts.length) parts.push(<span key="z">Even</span>);
    return parts;
  };
  return (
    <section className="tt-gains" id="tt-gains">
      <div className="tt-sechead">
        <h3>{tab === 'gains' ? `Tracking seat gains by ${JUR.id === 'federal' ? 'state' : 'region'}` : `Results by ${JUR.id === 'federal' ? 'state' : 'region'}`}</h3>
        <div className="tt-seg">
          <button className={tab === 'gains' ? 'on' : ''} onClick={() => setTab('gains')}>Seat Gains</button>
          <button className={tab === 'table' ? 'on' : ''} onClick={() => setTab('table')}>Swing and Vote</button>
        </div>
      </div>
      {tab === 'table' ? (
        <>
          <p className="tt-sub">Every {JUR.id === 'federal' ? 'state and territory' : 'region'}: the vote, the swing and the seats. Click a column to sort; click a row to see only that {JUR.id === 'federal' ? 'state' : 'region'}.</p>
          <AreaTable g={g} d={d} a={S.a} b={S.b} onArea={setArea} />
        </>
      ) : (
      <>
      <p className="tt-sub">So far, <b style={{ color: lead.color }}>{lead.name}</b> {total ? <>has gained <b style={{ color: lead.color }}>{total} seat{total === 1 ? '' : 's'}</b> net</> : 'has not gained any seats'} in the {JUR.house}.</p>
      <table className="tt-gt">
        <thead><tr><th>{JUR.id === 'federal' ? 'State' : JUR.id === 'ca' ? 'Province' : 'Region'}</th><th>Net seats gained</th><th>Seats</th></tr></thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.k}>
              <td><u>{r.k}</u>{r.undecided > 0 && <small>{r.undecided} undecided</small>}</td>
              <td>{cell(r)}</td>
              <td className="tt-muted num">{d.seats.filter((s) => s.area === r.k).length}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {sorted.length > 9 && <button className="tt-more" onClick={() => setAll(!all)}>{all ? '− Show fewer' : '+ Show all'}</button>}
      </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- the national vote
import { NZ_MINOR } from '../engine/minorSplit';

export function NationalVote({ g, d }: { g: GameState; d: TimesData }) {
  const nz = JUR.mmp && d.nz;
  const src = nz ? d.nz!.partyVote : d.primary;
  const [othOpen, setOthOpen] = useState(false);
  // a party with no seat anywhere goes in with the Others (New Zealand); elsewhere every bloc keeps its row
  const seatOf = (k: string) => (nz ? d.nz!.seats[k === 'COAL' ? 'LIB' : k] ?? 0 : 1);
  const all = Object.keys(src).filter((k) => src[k] > 0.05 && !(nz && k === 'IND'));
  const keys = all.filter((k) => k !== 'OTH' && (!nz || seatOf(k) > 0)).sort((a, b) => (a === 'IND' ? 1 : 0) - (b === 'IND' ? 1 : 0) || src[b] - src[a]);
  const lumped = nz ? all.filter((k) => k !== 'OTH' && seatOf(k) <= 0).sort((a, b) => src[b] - src[a]) : [];
  const othPct = (src.OTH ?? 0) + lumped.reduce((x, k) => x + src[k], 0);
  const max = Math.max(1, ...keys.map((k) => src[k]), othPct);
  // votes: every party's share of the same total, so the two columns always agree
  const cast = Object.values(d.votes).reduce((x, y) => x + y, 0);
  const votesOf = (pct: number) => (nz ? Math.round((pct / 100) * cast) : undefined);
  const prevOf = (k: string) => {
    const alt = k === 'LIB' ? 'COAL' : k === 'COAL' ? 'LIB' : k;
    return d.primaryPrev[k] ?? d.primaryPrev[alt];
  };
  const named = [...lumped.map((k) => [blocName(g, k), src[k], k] as [string, number, string])];
  const namedNames = new Set(named.map((x) => x[0]));
  const minorW = NZ_MINOR.filter(([n]) => !namedNames.has(n));
  const wsum = minorW.reduce((x, [, w]) => x + w, 0) || 1;
  const othRows: [string, number, string | undefined][] = [...named, ...minorW.map(([n, w]) => [n, ((src.OTH ?? 0) * w) / wsum, undefined] as [string, number, undefined])].sort((a, b) => b[1] - a[1]);
  const othPrev = (src.OTH !== undefined ? prevOf('OTH') ?? 0 : 0) + lumped.reduce((x, k) => x + (prevOf(k) ?? 0), 0);
  const seatN = (k: string) => (nz ? d.nz!.seats[k === 'COAL' ? 'LIB' : k === 'ONP' ? (g.parties.NZF ? 'NZF' : 'ONP') : k] : Object.entries(d.ahead).filter(([p]) => blocOf(p, g.parties) === k).reduce((a, [, n]) => a + n, 0));
  const totalSeats = nz ? Object.values(d.nz!.seats).reduce((x, y) => x + y, 0) : Object.values(d.ahead).reduce((x, y) => x + y, 0);
  return (
    <section className="tt-vote" id="tt-vote">
      <h3>{nz ? 'Party Vote' : `${JUR.state ? (JUR.territory ? 'Territory-wide' : 'Statewide') : 'Nationwide'} Vote`}</h3>
      <p className="tt-sub">{nz ? 'The party vote decides how many seats each party gets in all; the electorate vote fills the 72 local seats first past the post.' : JUR.listPR ? `Each constituency shares its seats between the parties in proportion to their votes (${JUR.listPR.first === 1 ? 'Sainte-Laguë' : `modified Sainte-Laguë, first divisor ${JUR.listPR.first}`}), with ${JUR.listPR.levelling} levelling seats for parties over ${JUR.listPR.threshold}% nationally.` : JUR.hareClark ? 'Each electorate elects several members by quota under Hare-Clark; preferences decide the last places.' : JUR.fptp ? 'First past the post: the candidate with the most votes wins each seat.' : `Every vote is counted to the final two candidates in each seat. ${JUR.optionalPreferential ? 'With optional preferences, some ballots exhaust.' : ''}`}</p>
      <div className="tt-vgrid">
        <table className="tt-vt">
          <thead><tr><th>Party</th><th className="r">Votes</th><th className="r">Pct.</th><th /><th className="r">Change</th>{(nz || !d.by) && <th className="r">Seats</th>}</tr></thead>
          <tbody>
            {keys.map((k) => {
              const prevK = prevOf(k);
              const ch = prevK !== undefined ? src[k] - prevK : undefined;
              const votesK = nz ? votesOf(src[k]) : d.votes[k] ?? d.votes[k === 'LIB' ? 'COAL' : k === 'COAL' ? 'LIB' : k];
              return (
                <tr key={k}>
                  <td><span className="tt-sw" style={{ background: blocColor(g, k) }} />{blocName(g, k)}</td>
                  <td className="r num">{votesK ? Math.round(votesK).toLocaleString() : ''}</td>
                  <td className="r num"><b>{src[k].toFixed(1)}%</b></td>
                  <td className="tt-pbar"><i style={{ width: `${(src[k] / max) * 100}%`, background: blocColor(g, k) }} /></td>
                  <td className="r num" style={{ color: blocColor(g, k), fontWeight: 600 }}>{ch === undefined ? 'new' : `${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(1)}`}</td>
                  {(nz || !d.by) && <td className="r num">{seatN(k) ?? 0}</td>}
                </tr>
              );
            })}
            {othPct > 0.05 && (
              <tr className={nz ? 'tt-click' : ''} onClick={() => nz && setOthOpen(!othOpen)}>
                <td><span className="tt-sw" style={{ background: '#a3a3a3' }} />Others{nz && <small className="tt-muted"> {othOpen ? '▾' : '▸'} {othRows.length} parties</small>}</td>
                <td className="r num">{nz ? votesOf(othPct)!.toLocaleString() : d.votes.OTH ? Math.round(d.votes.OTH).toLocaleString() : ''}</td>
                <td className="r num"><b>{othPct.toFixed(1)}%</b></td>
                <td className="tt-pbar"><i style={{ width: `${(othPct / max) * 100}%`, background: '#a3a3a3' }} /></td>
                <td className="r num" style={{ color: '#6b6b6b', fontWeight: 600 }}>{`${othPct - othPrev >= 0 ? '+' : '−'}${Math.abs(othPct - othPrev).toFixed(1)}`}</td>
                {(nz || !d.by) && <td className="r num">0</td>}
              </tr>
            )}
            {nz && othOpen && othRows.map(([n, pct, k]) => (
              <tr key={n} className="tt-subrow">
                <td><span className="tt-sw" style={{ background: k ? blocColor(g, k) : '#cfcfcf' }} />{n}</td>
                <td className="r num">{votesOf(pct)!.toLocaleString()}</td>
                <td className="r num">{pct < 0.1 ? '<0.1' : pct.toFixed(1)}%</td>
                <td />
                <td className="r num tt-muted">{k && prevOf(k) !== undefined ? `${src[k] - prevOf(k)! >= 0 ? '+' : '−'}${Math.abs(src[k] - prevOf(k)!).toFixed(1)}` : ''}</td>
                <td className="r num">0</td>
              </tr>
            ))}
            {nz && (d.nz!.seats.IND ?? 0) > 0 && (
              <tr>
                <td><span className="tt-sw" style={{ background: blocColor(g, 'IND') }} />Independents <small className="tt-muted">electorate seats only</small></td>
                <td className="r num tt-muted">—</td>
                <td className="r num tt-muted">—</td>
                <td />
                <td />
                <td className="r num">{d.nz!.seats.IND}</td>
              </tr>
            )}
            {nz && (
              <tr className="tt-total">
                <td>Total</td>
                <td className="r num">{Math.round(cast).toLocaleString()}</td>
                <td className="r num">100%</td>
                <td />
                <td />
                <td className="r num"><b>{totalSeats}</b></td>
              </tr>
            )}
          </tbody>
        </table>
        <div className="tt-2pp">
          {nz ? (() => {
            // the Left, the Right, and everyone with neither (unaligned parties and the minor parties)
            const x = nzBlocSplit(g, d.nz!.partyVote);
            const mid = 100 - x.L - x.R;
            const p0 = nzBlocSplit(g, d.primaryPrev as Record<string, number>);
            const has = Object.keys(d.primaryPrev).length > 0;
            const dl = has ? x.L - p0.L : undefined;
            const dr = has ? x.R - p0.R : undefined;
            const lc = blocColor(g, 'ALP');
            const rc = partyColor(g, 'LIB');
            const sg = (v?: number) => (v === undefined ? '' : ` ${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`);
            return (
              <>
                <b className="tt-gh">Bloc vote</b>
                <div className="tt-2pp-l">
                  <span style={{ color: lc }}><b>{x.L.toFixed(1)}</b> Left<small>{sg(dl)}</small></span>
                  <span style={{ color: '#777' }}>Other <b>{mid.toFixed(1)}</b></span>
                  <span style={{ color: rc }}><small>{sg(dr)}</small> Right <b>{x.R.toFixed(1)}</b></span>
                </div>
                <div className="tt-2pp-bar"><i style={{ width: `${x.L}%`, background: lc }} /><i style={{ width: `${mid}%`, background: '#b5b5b5' }} /><i style={{ width: `${x.R}%`, background: rc }} /></div>
                <small>Other: parties that sit with neither bloc, and the minor parties. {dl !== undefined && `The Left ${dl >= 0 ? 'gained' : 'lost'} ${Math.abs(dl).toFixed(1)} and the Right ${dr! >= 0 ? 'gained' : 'lost'} ${Math.abs(dr!).toFixed(1)} since ${d.prevYear}.`}</small>
              </>
            );
          })() : JUR.noTpp && !JUR.presidential ? (() => {
            // first past the post: every party on its own vote, no two-party count
            const pv = (Object.entries(d.primary) as [string, number][]).filter(([k, v]) => k !== 'OTH' && v > 0).sort((x, y) => y[1] - x[1]).slice(0, 5);
            const rest = Math.max(0, 100 - pv.reduce((a, [, v]) => a + v, 0));
            return (
              <>
                <b className="tt-gh">Popular vote</b>
                <div className="tt-2pp-bar">{pv.map(([k, v]) => <i key={k} style={{ width: `${v}%`, background: blocColor(g, k) }} />)}<i style={{ width: `${rest}%`, background: '#b5b5b5' }} /></div>
                <div className="tt-pv-l">{pv.map(([k, v]) => <span key={k} style={{ color: blocColor(g, k) }}>{blocName(g, k)} <b>{v.toFixed(1)}</b></span>)}</div>
                <small>{JUR.listPR ? 'Seats are shared within each constituency in proportion to the vote.' : `Seats are won ${JUR.canada ? 'riding by riding' : 'district by district'}: the most votes wins, majority or not.`}</small>
              </>
            );
          })() : (
            <>
          <b className="tt-gh">{JUR.presidential ? 'Democrats v Republicans' : d.two.classic ? 'Two-party preferred' : `Two-candidate preferred: ${blocName(g, d.two.a)} v ${blocName(g, d.two.b)}`}</b>
          <div className="tt-2pp-l">
            <span style={{ color: blocColor(g, d.two.a) }}><b>{d.two.pct.toFixed(1)}</b> {blocName(g, d.two.a)}</span>
            <span style={{ color: blocColor(g, d.two.b) }}>{blocName(g, d.two.b)} <b>{(100 - d.two.pct).toFixed(1)}</b></span>
          </div>
          <div className="tt-2pp-bar"><i style={{ width: `${d.two.pct}%`, background: blocColor(g, d.two.a) }} /><i style={{ width: `${100 - d.two.pct}%`, background: blocColor(g, d.two.b) }} /><em /></div>
          {JUR.presidential && <small>{blocName(g, d.two.pct >= 50 ? d.two.a : d.two.b)} ahead by {Math.abs(d.two.pct * 2 - 100).toFixed(1)} points in the House popular vote</small>}
          {d.twoPrev !== undefined && !JUR.presidential && <small>{Math.abs(d.two.pct - d.twoPrev).toFixed(1)}% swing to {d.two.pct >= d.twoPrev ? blocName(g, d.two.a) : blocName(g, d.two.b)} since {d.prevYear}</small>}
            </>
          )}
          {nz && d.nz && (
            <div className="tt-nzsplit">
              <b className="tt-gh">Electorate and list seats</b>
              {Object.entries(d.nz.seats).sort((a, b) => b[1] - a[1]).map(([p, n]) => (
                <div key={p} className="tt-nzrow">
                  <span><span className="tt-sw" style={{ background: partyColor(g, p) }} />{g.parties[p]?.short ?? p}</span>
                  <span className="num">{d.nz!.electorates[p] ?? 0} + {d.nz!.list[p] ?? 0} = <b>{n}</b></span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** A portfolio short enough for a table cell: "Shadow Infrastructure & Transport" → "Sh. Infra. & Transport". */
function shortOffice(o: string) {
  return o
    .replace(/^Shadow Minister for /, 'Sh. ')
    .replace(/^Minister for /, '')
    .replace(/^Shadow /, 'Sh. ')
    .replace(/Deputy Prime Minister/, 'Deputy PM')
    .replace(/Prime Minister/, 'PM')
    .replace(/Leader of the Opposition/, 'Opp. Leader')
    .replace(/Deputy Leader of the Opposition/, 'Deputy Opp. Leader')
    .replace(/Leader of (.+?)'s? .*Party|Leader of (the )?/, 'Leader, ')
    .replace(/Attorney-General/, 'Att.-Gen.')
    .replace(/ and /g, ' & ')
    .replace(/Infrastructure/g, 'Infra.')
    .replace(/Employment/g, 'Empl.')
    .replace(/Workplace Relations/g, 'IR')
    .replace(/Communications/g, 'Comms')
    .replace(/Indigenous Australians/g, 'Indigenous')
    .replace(/Government/g, 'Govt')
    .replace(/Environment/g, 'Env.')
    .replace(/Development/g, 'Dev.');
}

// ---------------------------------------------------------------- the party leaders in their own seats
function LeaderResults({ g, d, onPick }: { g: GameState; d: TimesData; onPick: (id: string) => void }) {
  const ids = [g.government.pmId, g.government.oppLeaderId, ...Object.values(g.leaders ?? {})].filter((x, i, a) => !!x && a.indexOf(x) === i) as string[];
  const cards = ids
    .map((id) => ({ p: g.people[id], s: d.seats.find((x) => x.cands.some((c) => c.personId === id) || x.member === id) }))
    .filter((x) => x.p && x.s && x.s.cands.some((c) => c.personId === x.p.id));
  if (!cards.length) return null;
  return (
    <section className="tt-leaders">
      <h4>Results for party leaders in their {JUR.hareClark || JUR.mmp ? 'electorates' : 'seats'}</h4>
      <div className="tt-leadgrid">
        {cards.map(({ p, s }) => {
          const party = s!.cands.find((c) => c.personId === p.id)!.party;
          const col = partyColor(g, party);
          const ns = d.live ? g.night?.seats[s!.id] : undefined;
          const called = s!.status === 'called' || s!.status === 'won';
          const ahead = s!.winner === party;
          const verb = s!.status === 'awaiting' ? 'awaiting results' : called ? (ahead ? 'wins' : 'loses') : ahead ? 'leads' : 'trails';
          const wc = s!.winner ? partyColor(g, s!.winner) : '#888';
          return (
            <button key={p.id} className="tt-leadcard" onClick={() => onPick(s!.id)}>
              <span className="tt-lc-top">
                <Avatar spec={p.avatar} party={col} size={42} rounded="circle" />
                <span><b>{fullName(p)}</b><small>{g.parties[party]?.short ?? party}{p.id === g.government.pmId ? ` · ${JUR.state ? 'Premier' : 'Prime Minister'}` : p.id === g.government.oppLeaderId ? ' · Opposition Leader' : ''}</small></span>
              </span>
              <small className="tt-muted">Result in {s!.name}, {s!.area}</small>
              <span className="tt-lc-res" style={{ color: ahead ? col : wc }}>
                {s!.status === 'awaiting' ? 'Awaiting results' : `${p.last} ${verb}${ahead ? ` on a ${s!.lead.toFixed(1)}% margin` : ` to ${abbr(g, s!.winner!)} (+${s!.lead.toFixed(1)})`}`}
                {called && ahead && <Check color={col} />}
              </span>
              <small className="tt-muted">{ns ? `${ns.booths.filter((b) => b.reported).length} out of ${ns.booths.length} ${JUR.mmp ? 'voting places' : 'booths'} reporting` : `${s!.pctIn >= 95 ? '>95' : Math.round(s!.pctIn)}% of votes in`}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- every seat, by its rating going in
function AllSeats({ g, d, seats, S, onPick }: { g: GameState; d: TimesData; seats: TSeat[]; S: ReturnType<typeof sides>; onPick: (id: string) => void }) {
  const [mode, setMode] = useState<'rating' | 'area' | 'front'>('rating');
  const sideOf = (p: string) => (S.a.parties.includes(p) ? 'a' : S.b.parties.includes(p) ? 'b' : 'o');
  // the frontbench: the seats of the leaders, the ministry and the shadow ministry
  const mem = (s: TSeat) => (s.member ? g.people[s.member] : undefined);
  const leaderIds = new Set([g.government.pmId, g.government.oppLeaderId, ...Object.values(g.leaders ?? {})].filter(Boolean) as string[]);
  const isLeader = (s: TSeat) => !!s.member && leaderIds.has(s.member);
  const office = (s: TSeat) => mem(s)?.office ?? '';
  const front: { key: string; title: string; pred: (s: TSeat) => boolean }[] = [
    { key: 'lead', title: 'Party leaders', pred: (s) => isLeader(s) },
    { key: 'min', title: JUR.state ? 'Ministers' : 'Ministry', pred: (s) => !isLeader(s) && /Minister|Treasurer|Attorney|Premier|Leader of the House|Chief/.test(office(s)) && !/Shadow|Opposition/.test(office(s)) },
    { key: 'shadow', title: 'Shadow ministry', pred: (s) => !isLeader(s) && /Shadow|Opposition/.test(office(s)) },
  ];
  const cols: { key: string; title: string; pred: (s: TSeat) => boolean }[] =
    mode === 'rating'
      ? [
          { key: 'sa', title: `${S.a.name} expected to win easily`, pred: (s) => sideOf(s.prev) === 'a' && (s.prevMargin ?? 0) >= 10 },
          { key: 'la', title: `${S.a.name} expected to win narrowly`, pred: (s) => sideOf(s.prev) === 'a' && (s.prevMargin ?? 0) >= 6 && (s.prevMargin ?? 0) < 10 },
          { key: 'c', title: 'Most competitive seats', pred: (s) => (s.prevMargin ?? 0) < 6 || sideOf(s.prev) === 'o' },
          { key: 'lb', title: `${S.b.name} expected to win narrowly`, pred: (s) => sideOf(s.prev) === 'b' && (s.prevMargin ?? 0) >= 6 && (s.prevMargin ?? 0) < 10 },
          { key: 'sb', title: `${S.b.name} expected to win easily`, pred: (s) => sideOf(s.prev) === 'b' && (s.prevMargin ?? 0) >= 10 },
        ]
      : mode === 'front'
        ? front
        : [...new Set(seats.map((s) => s.area))].sort().map((a) => ({ key: a, title: a, pred: (s: TSeat) => s.area === a }));
  // Hare-Clark: each multi-member electorate is one row, its members' parties side by side
  if (JUR.hareClark) {
    const groups: Record<string, TSeat[]> = {};
    for (const s of seats) (groups[s.electorate ?? s.name] = groups[s.electorate ?? s.name] ?? []).push(s);
    return (
      <section className="tt-all" id="tt-seats">
        <h3>All electorates</h3>
        <p className="tt-sub">Each electorate elects {JUR.hareClark} members by Hare-Clark. Shown: the party of each member, as the count stands.</p>
        <div className="tt-hcgrid">
          {Object.entries(groups).map(([e, list]) => (
            <div key={e} className="tt-hc">
              <b>{e}</b>
              <div>{list.map((s) => <button key={s.id} onClick={() => onPick(s.id)} title={s.name} className="tt-hcseat" style={{ background: s.winner ? (s.flip ? flipCss(partyColor(g, s.winner)) : holdFill(partyColor(g, s.winner))) : '#ddd', color: s.winner && !s.flip ? shade(partyColor(g, s.winner), -50) : '#fff', opacity: s.status === 'leading' ? 0.6 : 1 }}>{s.winner ? abbr(g, s.winner) : '?'}</button>)}</div>
            </div>
          ))}
        </div>
      </section>
    );
  }
  return (
    <section className="tt-all" id="tt-seats">
      <h3>All {JUR.house} races</h3>
      <p className="tt-sub">{mode === 'front' ? 'The seats held by the party leaders, the ministry and the shadow ministry going into the election, and how they are going.' : `The latest result in every seat, grouped by ${mode === 'rating' ? 'how safe it was going into the election (the margin it was held on)' : JUR.id === 'federal' ? 'state' : 'region'}.`}</p>
      <div className="tt-all-bar">
        <select value={mode} onChange={(e) => setMode(e.target.value as 'rating' | 'area' | 'front')} aria-label="Group seats by">
          <option value="rating">Group seats by: Pre-election margin</option>
          <option value="area">Group seats by: {JUR.id === 'federal' ? 'State' : JUR.id === 'ca' ? 'Province' : 'Region'}</option>
          <option value="front">Group seats by: Frontbench</option>
        </select>
        <span className="tt-legend">
          {/* every party that holds or gains a seat, not just the two majors */}
          {[...new Set(d.seats.filter((x) => x.winner && x.status !== 'awaiting').map((x) => x.winner!))]
            .sort((x, y) => d.seats.filter((q) => q.winner === y).length - d.seats.filter((q) => q.winner === x).length)
            .map((p) => {
              const c = partyColor(g, p);
              const gains = d.seats.some((q) => q.winner === p && q.flip);
              return (
                <span key={p}><i style={{ background: holdFill(c) }} />{gains && <i style={{ background: flipCss(c, 3) }} />} {abbr(g, p)} Hold{gains ? ' · Gain' : ''}</span>
              );
            })}
        </span>
      </div>
      <div className="tt-cols" style={{ gridTemplateColumns: `repeat(${Math.min(5, cols.length)}, minmax(0, 1fr))` }}>
        {cols.map((c) => {
          const list = seats.filter(c.pred).sort((a, b) => a.name.localeCompare(b.name));
          if (!list.length) return null;
          return (
            <div key={c.key} className="tt-col">
              <b className="tt-colh">{c.title}</b>
              <table>
                <thead><tr><th>Seat</th><th>Margin</th><th className="r">% In</th></tr></thead>
                <tbody>
                  {list.map((s) => {
                    const called = s.status === 'called' || s.status === 'won';
                    const col = s.winner ? partyColor(g, s.winner) : '#999';
                    return (
                      <tr key={s.id} onClick={() => onPick(s.id)}>
                        <td><u>{s.name}</u>{mode === 'front' && mem(s) && <small className="tt-frontname" title={office(s)}>{mem(s)!.last}{office(s) ? ` · ${shortOffice(office(s))}` : ''}</small>}</td>
                        <td>
                          <MarginBox g={g} s={s} />
                        </td>
                        <td className="r tt-muted">{s.pctIn >= 95 ? '>95%' : `${Math.round(s.pctIn)}%`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- the newsroom's live updates
const REPORTERS = [
  { name: 'Amelia Hartigan', beat: 'Chief political correspondent' },
  { name: 'Tom Okafor', beat: 'Elections analyst' },
  { name: 'Priya Raman', beat: 'National reporter' },
  { name: 'Hamish Callaghan', beat: 'State political editor' },
  { name: 'Mere Tūhoe', beat: 'Wellington bureau chief' },
];
function Carousel({ g, d, S, zone }: { g: GameState; d: TimesData; S: ReturnType<typeof sides>; zone: string }) {
  const posts = useMemo(() => {
    const out: { who: (typeof REPORTERS)[number]; text: string; t?: number }[] = [];
    const R = (i: number) => REPORTERS[(i + (JUR.mmp ? 4 : 0)) % REPORTERS.length];
    const nm = (p?: string) => (p ? g.parties[p]?.short ?? p : '');
    const counted = d.seats.filter((s) => s.status !== 'awaiting');
    const flips = counted.filter((s) => s.flip);
    const swings = counted.filter((s) => s.shift !== undefined).sort((a, b) => Math.abs(b.shift!) - Math.abs(a.shift!));
    const close = counted.filter((s) => s.status !== 'won' && s.status !== 'called').sort((a, b) => a.lead - b.lead);
    const crossGains = flips.filter((s) => !S.a.parties.includes(s.winner!) && !S.b.parties.includes(s.winner!));
    const pv = Object.entries(d.primary).sort((a, b) => b[1] - a[1]);
    const t = d.clock;
    if (d.counted > 0.5) out.push({ who: R(0), t, text: `With ${Math.round(d.counted)}% of the vote counted, ${S.a.name} is ahead in ${S.a.ahead} seats and ${S.b.name} in ${S.b.ahead}. ${d.majority} are needed for a majority${d.by ? '' : ` in the ${JUR.house}`}.` });
    if (flips.length) out.push({ who: R(1), t, text: `${flips.length} seat${flips.length === 1 ? ' has' : 's have'} changed hands so far, including ${flips.slice(0, 3).map((s) => `${s.name} (${nm(s.winner)} from ${nm(s.prev)})`).join(', ')}.` });
    if (swings[0] && Math.abs(swings[0].shift!) > 2) out.push({ who: R(2), t, text: `The biggest swing so far is in ${swings[0].name}: ${Math.abs(swings[0].shift!).toFixed(1)} points more ${swings[0].shift! > 0 ? (JUR.mmp ? 'Labour' : 'Labor') : JUR.mmp ? 'National' : 'Coalition'} than last time.${swings[1] ? ` ${swings[1].name} is not far behind, at ${Math.abs(swings[1].shift!).toFixed(1)} points.` : ''}` });
    if (close[0] && close[0].lead < 1.5 && d.live) out.push({ who: R(3), t, text: `A razor-thin margin separates the candidates in ${close[0].name}: ${nm(close[0].winner)} leads on a margin of ${close[0].lead.toFixed(1)}% with ${Math.round(close[0].pctIn)}% counted. ${close[0].pctIn < 80 ? 'Postal and early votes still to come could decide it.' : 'It may not be known until the postal votes are in.'}` });
    if (pv.length) out.push({ who: R(4), t, text: `On the ${JUR.mmp ? 'party vote' : 'primary vote'}, ${blocName(g, pv[0][0])} leads on ${pv[0][1].toFixed(1)}%${pv[1] ? `, ahead of ${blocName(g, pv[1][0])} on ${pv[1][1].toFixed(1)}%` : ''}.${!d.two.classic ? ` The national count is now ${blocName(g, d.two.a)} against ${blocName(g, d.two.b)}: the old two-party contest has broken.` : ''}` });
    for (const k of (['GRN', 'ONP', 'IND'] as const).filter((k) => k === 'IND' || g.parties[k])) {
      const now = d.primary[k];
      const was = d.primaryPrev[k];
      if (now !== undefined && was !== undefined && Math.abs(now - was) >= 1.5) out.push({ who: R(k === 'GRN' ? 1 : 2), t, text: `${blocName(g, k)} ${now > was ? 'are having a strong night' : 'are going backwards'}: ${now.toFixed(1)}% of the vote, ${now > was ? 'up' : 'down'} ${Math.abs(now - was).toFixed(1)} points on ${d.prevYear ?? 'last time'}.` });
    }
    if (crossGains.length) out.push({ who: R(3), t, text: `The crossbench is growing: ${crossGains.slice(0, 3).map((s) => `${nm(s.winner)} in ${s.name}`).join(', ')}. ${crossGains.length >= 3 ? 'If the majors fall short, these members could decide who governs.' : ''}` });
    const ldr = [g.government.pmId, g.government.oppLeaderId].map((id) => g.people[id]).filter((p) => p?.seatId && d.seats.some((s) => s.id === p.seatId));
    for (const p of ldr) {
      const s = d.seats.find((x) => x.id === p!.seatId)!;
      if (s.status === 'awaiting') continue;
      const ahead = s.winner === p!.party;
      out.push({ who: R(0), t, text: `${fullName(p!)} is ${ahead ? (s.lead > 5 ? 'comfortably ahead' : 'ahead') : 'behind'} in their own seat of ${s.name}${ahead ? '' : `, trailing ${nm(s.winner)} on a margin of ${s.lead.toFixed(1)}%`}.` });
    }
    const me = g.people[g.player.personId];
    const mine = me?.seatId ? d.seats.find((s) => s.id === me.seatId) : undefined;
    if (mine && mine.status !== 'awaiting' && mine.cands.some((c) => c.personId === me.id)) out.push({ who: R(2), t, text: `In ${mine.name}, ${fullName(me)} is ${mine.winner === me.party ? 'ahead' : 'behind'}: ${mine.cands.find((c) => c.personId === me.id)!.pct.toFixed(1)}% of the first preferences with ${Math.round(mine.pctIn)}% counted.` });
    // the newsroom's write-ups at each milestone of the count, newest first, ahead of the running posts
    out.unshift(...milestoneNotes(g, d).map((n) => ({ who: R(n.who), t: n.t, text: n.text })));
    if (d.done) out.push({ who: R(1), t, text: `The count is all but over for the night. ${S.a.ahead >= d.majority ? `${S.a.name} will govern in its own right.` : S.b.ahead >= d.majority ? `${S.b.name} will govern in its own right.` : 'No side has a majority: the negotiations start tomorrow.'}` });
    return out;
  }, [Math.floor((d.clock ?? 0) / 10), d.seats.length]);
  const [i, setI] = useState(0);
  const [all, setAll] = useState(false);
  if (!posts.length) return null;
  const p = posts[Math.min(i, posts.length - 1)];
  return (
    <section className="tt-carousel">
      <h3>Follow live updates</h3>
      <div className="tt-post">
        <span className="tt-rep">{p.who.name.split(' ').map((w) => w[0]).join('')}</span>
        <div>
          <small className="tt-red">{p.t !== undefined && d.live ? `${clockText(p.t)} ${zone}` : fmtDate(d.date)}</small>
          <b>{p.who.name}</b> <small className="tt-muted">{p.who.beat}</small>
          <p>{p.text}</p>
        </div>
      </div>
      <div className="tt-dots">
        {posts.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}
        <span className="grow" />
        <button onClick={() => setI((i - 1 + posts.length) % posts.length)} aria-label="Previous"><Icon name="back" size={14} /></button>
        <button onClick={() => setI((i + 1) % posts.length)} aria-label="Next"><Icon name="fwd" size={14} /></button>
      </div>
      <button className="tt-more" onClick={() => setAll(!all)}>{all ? '− Hide the full feed' : `+ All ${posts.length} updates`}</button>
      {all &&
        posts.map((q, k) => (
          <div key={k} className="tt-post feed">
            <span className="tt-rep">{q.who.name.split(' ').map((w) => w[0]).join('')}</span>
            <div>
              <b>{q.who.name}</b> <small className="tt-muted">{q.who.beat}</small>
              <p>{q.text}</p>
              <small className="tt-muted">{q.t !== undefined && d.live ? `${clockText(q.t)} ${zone}` : fmtDate(d.date)}</small>
            </div>
          </div>
        ))}
    </section>
  );
}

// ---------------------------------------------------------------- election night: the web coverage
export function TimesNight({ controls }: { controls: (area: string) => ReactNode }) {
  const g = useStore((s) => s.game)!;
  const d = liveData(g);
  const [area, setArea] = useState('all');
  if (!d) return null;
  return (
    <div className="tt-screen">
      <TimesPage g={g} d={d} controls={controls(area)} area={area} setArea={setArea} />
    </div>
  );
}

// ---------------------------------------------------------------- the archive
export function TimesArchive({ onClose, recId }: { onClose: () => void; recId?: string }) {
  const g = useStore((s) => s.game)!;
  const [open, setOpen] = useState<string | undefined>(recId);
  const [area, setArea] = useState('all');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 });
  }, [open]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && (open && !recId ? setOpen(undefined) : onClose());
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  // every election this game has seen: this parliament's own, and those of the parliaments running
  // alongside it (the federal parliament from a state game, the states from a federal one)
  const main = (g.settings.jurisdiction ?? 'federal') as JurId;
  type Entry = { jur: JurId; e: ElectionRecord; key: string };
  const entries: Entry[] = [
    ...g.elections.map((e) => ({ jur: main, e, key: e.id })),
    ...(Object.entries(g.others ?? {}) as [JurId, GameState | undefined][]).flatMap(([j, o]) => (o?.elections ?? []).map((e) => ({ jur: j, e, key: `${j}:${e.id}` }))),
  ].sort((x, y) => (y.e.date < x.e.date ? -1 : y.e.date > x.e.date ? 1 : 0));
  const folderOf = (x: Entry) => (x.e.kind === 'by-election' ? 'by' : x.jur === 'federal' ? 'federal' : x.jur === 'nz' ? 'nz' : 'state');
  const FOLDERS: [string, string][] = [['federal', 'Federal Elections'], ['state', JUR.territory && main !== 'federal' && !entries.some((x) => folderOf(x) === 'state' && x.jur !== main) ? 'Territory Elections' : JUR.nation ? 'General Elections' : 'State Elections'], ['nz', 'General Elections'], ['by', 'By-Elections']];
  const pres = allSeasons(g).filter((x) => x.season.done);
  const shown = [...FOLDERS.filter(([k]) => entries.some((x) => folderOf(x) === k) || k === folderOf({ jur: main, e: { kind: 'federal' } as ElectionRecord, key: '' }) || k === 'by'), ['presel', 'Pre-Selections'] as [string, string]];
  const openModal = useStore((st) => st.openModal);
  const setArchiveOther = useStore((st) => st.setArchiveOther);
  // another parliament's result opened by link (a news story, say): open it live too
  useEffect(() => {
    const x = entries.find((y) => y.key === open);
    if (x && x.jur !== main) {
      setArchiveOther({ jur: x.jur, key: x.key });
      setOpen(undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const openEntry = entries.find((x) => x.key === open);
  const rec = openEntry?.jur === main ? openEntry.e : undefined;
  const [folder, setFolder] = useState<string>(() => (openEntry ? folderOf(openEntry) : folderOf({ jur: main, e: { kind: 'federal' } as ElectionRecord, key: '' })));
  return (
    <div className="tt-screen tt-overlay" ref={ref}>
      <div className="tt-closebar">
        {openEntry && !recId && <button className="btn sm" onClick={() => setOpen(undefined)}><Icon name="back" size={14} /> All Results</button>}
        <span className="grow" />
        <button className="btn sm" onClick={onClose}>Close <Icon name="close" size={14} /></button>
      </div>
      {rec ? (
        <TimesPage g={g} d={recordData(g, rec)} area={area} setArea={setArea} />
      ) : openEntry ? (
        <OtherRecord g={g} jur={openEntry.jur} rec={openEntry.e} />
      ) : (
        <div className="tt">
          <header className="tt-mast">
            <div className="tt-mast-row">
              <span className="tt-sec">ELECTIONS</span>
              <h1 className="tt-logo">The Elected Times</h1>
              <span className="tt-date">{fmtDate(g.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
            </div>
          </header>
          <main className="tt-main">
            <h2 className="tt-h1">Election Results Archive</h2>
            <p className="tt-dek">Every general election and by-election in this game, each kept as its own results page as it was declared.</p>
            <div className="tt-folders" data-noloc="">
              {shown.map(([k, label]) => (
                <button key={k} className={folder === k ? 'on' : ''} onClick={() => setFolder(k)}>
                  <Icon name="folder" size={16} /> {label} <small>{k === 'presel' ? pres.length : entries.filter((x) => folderOf(x) === k).length}</small>
                </button>
              ))}
            </div>
            {folder === 'presel' && (pres.length ? (
              ['federal', 'state', 'by'].map((k) => {
                const items = pres.filter((x) => (x.season.kind === 'by' ? 'by' : x.jur === 'federal' || x.jur === 'nz' ? 'federal' : 'state') === k);
                if (!items.length) return null;
                return (
                  <section key={k} className="tt-arch-year">
                    <h3>{k === 'federal' ? (main === 'nz' ? 'General Election Pre-Selections' : 'Federal Pre-Selections') : k === 'state' ? 'State Pre-Selections' : 'Off-Cycle Ballots'}</h3>
                    <div className="tt-arch">
                      {items.map((x) => {
                        const c = x.season.races.filter((r) => r.cands.length > r.places);
                        const beaten = c.filter((r) => r.kind === 'seat' && r.cands.some((y) => y.inc) && !r.cands.find((y) => y.id === r.order?.[0])?.inc).length;
                        return (
                          <button key={x.season.id} className="tt-arch-card pn-arch" onClick={() => openModal({ kind: 'primaries', season: x.season.id, view: 'web' })}>
                            <span className="tt-k">{x.jur === 'federal' ? 'Federal' : x.jur === 'nz' ? 'New Zealand' : x.jur.toUpperCase()} · {fmtDate(x.season.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                            <b>{x.season.kind === 'by' ? `${x.season.races[0]?.name} Pre-Selection` : `${x.season.year} Pre-Selections`}</b>
                            <span className="small">{x.season.kind === 'by' ? x.season.races[0]?.cands.find((y) => y.id === x.season.races[0]?.order?.[0])?.name : `${c.length} contested ballots · ${beaten} MP${beaten === 1 ? '' : 's'} defeated`}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })
            ) : <p className="tt-muted">No pre-selection ballots have been counted yet. Every election year, the parties choose their candidates on the last Saturday of February.</p>)}
            {folder !== 'presel' && (() => {
              const items = entries.filter((x) => folderOf(x) === folder);
              const label = FOLDERS.find(([k]) => k === folder)?.[1] ?? 'elections';
              if (!items.length) return <p className="tt-muted">No {label.replace(/^By-Elections$/, 'by-elections').toLowerCase()} have been held yet.</p>;
              // grouped by year, newest first
              const years = [...new Set(items.map((x) => x.e.date.slice(0, 4)))];
              return years.map((y) => (
                <section key={y} className="tt-arch-year">
                  <h3>{y}</h3>
                  <div className="tt-arch">
                    {items.filter((x) => x.e.date.startsWith(y)).map((x) =>
                      x.jur === main ? (
                        <ArchiveCard key={x.key} g={g} e={x.e} onOpen={() => setOpen(x.key)} />
                      ) : (
                        <ArchiveCard key={x.key} g={g.others![x.jur]!} e={x.e} jur={x.jur} seatName={x.e.kind === 'by-election' ? withJur(g, x.jur, () => SEAT_BY_ID[Object.values(x.e.seats)[0]?.seatId ?? '']?.name) : undefined} onOpen={() => setArchiveOther({ jur: x.jur, key: x.key })} />
                      ),
                    )}
                  </div>
                </section>
              ));
            })()}
          </main>
        </div>
      )}
    </div>
  );
}
/** Another parliament's results page, drawn with that parliament's maps and seats. It is a snapshot
 *  of the page as declared: its tabs and seat links are not live here. */
function OtherRecord({ g, jur, rec }: { g: GameState; jur: JurId; rec: ElectionRecord }) {
  const html = useMemo(() => {
    const o = g.others?.[jur];
    if (!o) return '';
    try {
      return withJur(g, jur, () => renderToStaticMarkup(<TimesPage g={o} d={recordData(o, rec)} area="all" setArea={() => {}} />));
    } catch {
      return '';
    }
  }, [g, jur, rec]);
  if (!html) return <p className="tt-muted" style={{ padding: 24 }}>This result could not be opened.</p>;
  return <div className="tt-static" data-noloc="" dangerouslySetInnerHTML={{ __html: html }} />;
}
function ArchiveCard({ g, e, onOpen, jur, seatName }: { g: GameState; e: ElectionRecord; onOpen: () => void; jur?: JurId; seatName?: string }) {
  const by = e.kind === 'by-election';
  const top = Object.entries(e.partySeats).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const r = by ? Object.values(e.seats)[0] : undefined;
  const gov = e.government ? g.parties[e.government]?.short ?? e.government : undefined;
  return (
    <button className="tt-acard" onClick={onOpen} {...(jur ? { 'data-noloc': '' } : {})}>
      <span className="tt-k">{jur ? `${placeName(jur)} · ` : ''}{by ? 'By-election' : e.real ? 'General election (actual result)' : 'General election'} · {fmtDate(e.date)}</span>
      <b>{e.label}</b>
      {by && r ? (
        <span>
          <span className="tt-sw" style={{ background: partyColor(g, r.winner) }} />
          {seatName ?? SEAT_BY_ID[r.seatId]?.name}: {g.parties[r.winner]?.short ?? r.winner} {r.winner === r.prevHolder ? 'hold' : `gain from ${g.parties[r.prevHolder]?.short ?? r.prevHolder}`}
        </span>
      ) : (
        <>
          <span className="tt-aseats">
            {top.map(([p, n]) => (
              <span key={p} style={{ color: partyColor(g, p) }}><b>{n}</b> {g.parties[p]?.short ?? p}</span>
            ))}
          </span>
          {gov && <small>{gov} {e.govType === 'minority' ? 'minority' : 'majority'} government</small>}
        </>
      )}
      <span className="tt-read">Read the full results ›</span>
    </button>
  );
}

/** Election night as a web page: the same count as the TV coverage, at the speed the reader picks. */
export function WebNight() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const save = useStore((s) => s.save);
  const setNightView = useStore((s) => s.setNightView);
  const [speed, setSpeed] = useState(1);
  const by = !!g.night?.byElection;
  useEffect(() => {
    if (!speed) return;
    const t = setInterval(() => {
      const n = useStore.getState().game?.night;
      if (!n || n.clock >= 1600) return;
      act((d) => advanceNight(d, d.night!, Math.min(1600, d.night!.clock + speed * MIN_PER_TICK)));
    }, TICK_MS);
    return () => clearInterval(t);
  }, [speed]);
  const night = g.night;
  if (!night) return null;
  const over = night.done || night.clock >= 1560;
  const finish = () => {
    act((d) => (by ? finishByElection(d) : finishElection(d)));
    save('autosave');
  };
  return (
    <TimesNight
      controls={() => (
        <div className="tt-ctrl">
          <span className="tt-k">Results come in</span>
          <div className="tt-seg" role="group" aria-label="Count speed">
            {SPEEDS.map((s) => (
              <button key={s.v} className={speed === s.v ? 'on' : ''} onClick={() => setSpeed(s.v)}>{s.v === 0 ? <Icon name="pause" size={12} /> : s.label}</button>
            ))}
          </div>
          {!by && <button className="tt-btn" disabled={night.clock >= 1600} onClick={() => act((d) => advanceNight(d, d.night!, 1600))}>Skip to midnight</button>}
          <button className="tt-btn" onClick={() => setNightView('tv')}><Icon name="parliament" size={13} /> TV Coverage</button>
          <button className="tt-btn primary" onClick={finish}>{over ? 'Declare the result' : 'Skip to the result'} ›</button>
        </div>
      )}
    />
  );
}

/** An election's results map for Pollypedia: every seat in its winner's colour (gains striped),
 *  with the city insets, a result on hover and the seat's article on a click. */
export function WikiResultsMap({ g, e }: { g: GameState; e: ElectionRecord }) {
  const openWiki = useStore((s) => s.openWiki);
  const openModal = useStore((s) => s.openModal);
  const d = useMemo(() => recordData(g, e), [e.id]);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const byId = useMemo(() => Object.fromEntries(d.seats.map((s) => [s.id, s])), [d]);
  const winners = [...new Set(d.seats.map((s) => s.winner).filter(Boolean) as string[])];
  const h = hover ? byId[hover.id] : undefined;
  return (
    <figure className="wiki-resmap">
      <div className="wiki-resmap-geo">
        <GeoMap
          fill={(id) => seatFill(g, byId[id], 'wr')}
          onSelect={(id) => openWiki(`seat:${id}`)}
          onHover={(id, pos) => setHover(id && pos ? { id, ...pos } : null)}
          defs={<TimesPatterns g={g} parties={winners} prefix="wr" />}
          overlay={h && hover ? <SeatTip g={g} s={h} x={hover.x} y={hover.y} /> : null}
        />
      </div>
      <figcaption>
        <div className="wiki-resmap-key">
          {winners.map((p) => (
            <span key={p}><i style={{ background: holdFill(partyColor(g, p)) }} /><i style={{ background: flipCss(partyColor(g, p), 3) }} />{g.parties[p]?.short ?? p} {d.seats.filter((s) => s.winner === p).length}</span>
          ))}
        </div>
        Results by {JUR.hareClark ? 'member' : 'seat'}: winning party in each {JUR.hareClark ? 'place' : 'seat'}; pale seats were held, dark striped seats changed hands. Hover for the result, click for the {JUR.hareClark ? 'electorate' : 'seat'}'s article.{' '}
        <button className="wlink" onClick={() => openModal({ kind: 'times', recId: e.id })}>Full results in The Elected Times</button>
      </figcaption>
    </figure>
  );
}
