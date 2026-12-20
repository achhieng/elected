import { listSystemText } from '../engine/listpr';
import { allSeasons, facColor, facName } from './Primaries';
import { seasonsOf, resultLine, type PrimaryRace } from '../engine/primaries';
import { GEO } from '../data/geo';
import { WikiResultsMap } from './Times';
import { SeatLocator as NightLocator } from '../screens/ElectionNight';
import { partyList, listCutoff, listParties } from '../engine/partyList';
import { SYSTEM_INFO, systemOf } from '../engine/electoral';
import { seatPartyVote as seatPartyVoteOf } from '../engine/seatPartyVote';
import { PrefList } from './PrefList';
import { senatorTitle } from '../engine/helpers';
import { useMemo, useState, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { withJur } from '../engine/switch';
import { termsText } from '../engine/terms';
import { SEAT_LISTS } from '../data/allSeats';
import { JUR_NAME, JUR_ORDER, JUR_SHORT, JUR_TINT } from './jurs';
import type { JurId } from '../engine/jur';
import { useStore } from '../store';
import { Icon, partyColor, hemicyclePoints } from './common';
import { Avatar } from './Avatar';
import { PollypediaLogo } from './Logo';
import { PreselTable } from './PreselTable';
import { SEATS, SEAT_BY_ID, STATES, STATE_NAMES, lastFederal, coalitionSeats, seatOutcome, heldSeat } from '../engine/model';
import { BASE_TPP_SWING, COAL_NAME, JUR, PARLIAMENT_NO, coalParty, seatKind } from '../engine/jur';
import { tppByState } from './tppState';
import { HcElectionResults, HcResultsTable, recordBallot } from './HcTable';
import { partiesInPlay } from '../engine/jurisdiction';
import { fullName, ageOf, priorOccupation } from '../engine/people';
import { fmtDate } from '../engine/setup';
import { BELIEFS, FLAGSHIP, partyFlagship } from '../data/creator';
import { ideologyOf, ideologyLabel } from '../engine/ideology';
import { isCoalition, PARTY_ABBR, FACTION_COLOURS } from '../data/parties';
import { PartyResultsTable, ElectionInfobox, Hemicycle, CompositionTable, partyTotals } from './PartyTable';
import type { ElectionRecord, GameState, LeadershipRecord, Person, SeatResult } from '../engine/types';

// ---------------------------------------------------------------- link helpers
function useNav() {
  return useStore((s) => s.openWiki);
}

function L({ to, children }: { to: string; children: ReactNode }) {
  const nav = useNav();
  return (
    <button className="wlink" data-page={to} onClick={() => nav(to)}>
      {children}
    </button>
  );
}

/** First past the post (America, Canada): who won how many seats, largest first, and the popular vote. */
function WinnersSentence({ g, e }: { g: GameState; e: ElectionRecord }) {
  const order = Object.entries(e.partySeats as Record<string, number>).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const nm = (p: string) => g.parties[p]?.short ?? p;
  const pv = Object.entries(e.primary as Record<string, number>).filter(([k]) => k !== 'IND' && k !== 'OTH').sort((a, b) => b[1] - a[1]);
  return (
    <>
      {order.map(([p, n], i) => `${i === 0 ? '' : i === order.length - 1 ? ' and ' : ', '}the ${nm(p)} won ${n}`).join('').replace(/^the/, 'The')}
      {pv[0] ? ` seats. On the popular vote the ${pv[0][0] === 'COAL' ? nm('LIB') : nm(pv[0][0])} led with ${pv[0][1].toFixed(2)}%${pv[1] ? `, ahead of the ${pv[1][0] === 'COAL' ? nm('LIB') : nm(pv[1][0])} on ${pv[1][1].toFixed(2)}%` : ''}.` : ' seats.'}
    </>
  );
}

function PersonL({ g, id }: { g: GameState; id?: string }) {
  const p = id ? g.people[id] : undefined;
  if (!p) return <span>an unnamed candidate</span>;
  return <L to={`person:${p.id}`}>{fullName(p)}</L>;
}

function PartyL({ g, id, long }: { g: GameState; id: string; long?: boolean }) {
  const p = g.parties[id];
  if (!p) return <span>{id}</span>;
  return <L to={`party:${id}`}>{long ? p.name : p.short}</L>;
}

/** A member's faction, linked to its page and in its colour. */
function FactionL({ g, p }: { g: GameState; p?: { party: string; faction: string } }) {
  if (!p) return <>—</>;
  const f = g.parties[p.party]?.factions.find((x) => x.id === p.faction);
  if (!f) return <>{p.faction === 'unaligned' ? 'Unaligned' : '—'}</>;
  return (
    <span className="wfac-l" style={{ color: f.color ?? FACTION_COLOURS[f.name] }}>
      <L to={`faction:${p.party}.${f.id}`}>{f.name}</L>
    </span>
  );
}
/** Where a member sits: their electorate, or the upper house and the state or region they represent. */
function SeatOrUpper({ p }: { p?: Person }) {
  if (p?.seatId) return <SeatL id={p.seatId} />;
  if (p?.senate) return <>Senate, <StateL st={p.senate.state} /></>;
  return <>—</>;
}
/** A state (or, in Victoria, a Legislative Council region), in full and linked to its page. */
function StateL({ st }: { st?: string }) {
  if (!st) return null;
  return <L to={`list:state:${st}`}>{STATE_NAMES[st] ?? st}</L>;
}
/** A region (Greater Melbourne, Hunter & Central Coast ...), linked to its page. */
function RegionL({ r }: { r?: string }) {
  if (!r) return null;
  return <L to={`list:region:${r}`}>{r}</L>;
}
/** What the seat lists' "state" means here: a state federally, a Council region in Victoria. */
/** New Zealand's regions, Auckland first and the Māori electorates last. */
const NZ_REGION_ORDER = ['Northland', 'Auckland', 'Waikato', 'Bay of Plenty', 'Gisborne', "Hawke's Bay", 'Taranaki', 'Manawatū-Whanganui', 'Wellington', 'Nelson', 'Marlborough', 'West Coast', 'Canterbury', 'Otago', 'Southland', 'Māori Electorates'];
const nzRegions = () => {
  const have = [...new Set(SEATS.filter((d) => !d.list).map((d) => d.region))];
  return [...NZ_REGION_ORDER.filter((r) => have.includes(r)), ...have.filter((r) => !NZ_REGION_ORDER.includes(r)).sort()];
};
const stateWord = () => (JUR.vic ? 'Council Region' : JUR.id === 'act' || JUR.id === 'nt' ? 'Territory' : 'State');

function SeatL({ id }: { id: string }) {
  // a list place is not a seat of its own: it links to the party list it came from
  if (id.startsWith('list-')) return <L to="list:lists">List MP</L>;
  return <L to={`seat:${id}`}>{SEAT_BY_ID[id]?.name ?? id}</L>;
}

const ord = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

// ---------------------------------------------------------------- shell
export function Pollypedia({ page, onClose }: { page: string; onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const nav = useStore((s) => s.openWiki);
  const back = useStore((s) => s.wikiNav);
  const hist = useStore((s) => s.wikiHistory);
  const idx = useStore((s) => s.wikiIndex);
  const [q, setQ] = useState('');
  const results = useMemo(() => search(g, q), [g, q]);
  // a page in another parliament: "@vic/person:p12"
  const home = (g.settings.jurisdiction ?? 'federal') as JurId;
  const fm = /^@(\w+)\/(.*)$/.exec(page);
  const fj = fm && fm[1] !== home && g.others?.[fm[1] as JurId] ? (fm[1] as JurId) : undefined;
  const rest = fm ? fm[2] : page;
  const crumb = fj ? withJur(g, fj, () => title(g.others![fj]!, rest)) : title(g, rest);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wide wiki" role="dialog" aria-modal="true" aria-label="Pollypedia">
        <div className="wiki-head">
          <div className="wiki-logo">
            <PollypediaLogo size={58} />
          </div>
          <div className="wiki-brand">
            <div className="wiki-title">
              <span className="big">P</span>OLLYPEDI<span className="big">A</span>
            </div>
            <div className="wiki-tag">The Free Political Encyclopedia</div>
          </div>
        </div>
        <div className="wiki-nav">
          <button className="btn ghost sm" disabled={idx === 0} onClick={() => back(-1)} aria-label="Back">
            <Icon name="back" size={16} />
          </button>
          <button className="btn ghost sm" disabled={idx >= hist.length - 1} onClick={() => back(1)} aria-label="Forward">
            <Icon name="fwd" size={16} />
          </button>
          <button className="btn ghost sm" onClick={() => nav('main')} aria-label="Main Page">
            <Icon name="home" size={16} />
          </button>
          <span className="wiki-crumb small">
            {page === 'main' ? (
              'Main Page'
            ) : (
              <>
                <button className="wlink" data-page={'main'} onClick={() => nav('main')}>Main Page</button> › {fj && <span className="wiki-jtag" data-noloc style={{ background: JUR_TINT[fj] }}>{fj === 'federal' ? 'Federal' : JUR_SHORT[fj]}</span>} {crumb}
              </>
            )}
          </span>
          <div className="grow" />
          <div className="wiki-search">
            <Icon name="search" size={14} />
            <input placeholder="Search Pollypedia…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search Pollypedia" />
            {results.length > 0 && (
              <div className="wiki-results">
                {results.map((r) => (
                  <button key={r.page} onClick={() => { nav(r.page); setQ(''); }}>
                    <span>{r.label}</span>
                    <span className="tiny muted">{r.sub}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="wiki-body" key={page}>
          <Hatnote g={g} home={home} jur={fj ?? home} page={rest} />
          {fj ? <ForeignArticle g={g} jur={fj} page={rest} /> : <Article g={g} page={rest} />}
        </div>
        <div className="modal-foot">
          <button className="btn lg" style={{ width: '100%' }} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Another parliament's article. The article is drawn with that parliament's tables switched in, as a
 * finished page; its links stay live (each carries the page it opens) and lead on within that parliament.
 */
function ForeignArticle({ g, jur, page }: { g: GameState; jur: JurId; page: string }) {
  const nav = useStore((s) => s.openWiki);
  const w = g.others![jur]!;
  // drawn in that parliament's own words (Premier, Legislative Assembly ...)
  const html = useMemo(() => withJur(g, jur, () => termsText(jur, renderToStaticMarkup(<Article g={w} page={page} />))), [g, jur, page, w]);
  return (
    <div
      className="wiki-foreign"
      data-noloc
      onClick={(e) => {
        const el = (e.target as HTMLElement).closest('[data-page]') as HTMLElement | null;
        const to = el?.dataset.page;
        if (!to) return;
        e.preventDefault();
        nav(to.startsWith('@') ? to : `@${jur}/${to}`);
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/** "Not to be confused with": the same party (or office) in the other parliaments. */
function Hatnote({ g, home, jur, page }: { g: GameState; home: JurId; jur: JurId; page: string }) {
  const nav = useStore((s) => s.openWiki);
  const [kind, ...idParts] = page.split(':');
  const id = idParts.join(':');
  if (kind !== 'party' && kind !== 'faction') return null;
  const pid = kind === 'party' ? id : id.split('.')[0];
  const worlds: { j: JurId; w: GameState }[] = [{ j: home, w: g }, ...Object.entries(g.others ?? {}).map(([j, w]) => ({ j: j as JurId, w: w as GameState }))];
  const here = worlds.find((x) => x.j === jur)?.w;
  const others = worlds.filter((x) => x.j !== jur && x.w?.parties[pid] && !x.w.parties[pid].defunct).sort((a, b) => JUR_ORDER.indexOf(a.j) - JUR_ORDER.indexOf(b.j));
  if (!others.length) return null;
  const level = jur === 'federal' ? 'federal party' : `${JUR_NAME[jur]} branch`;
  const link = (j: JurId) => (j === home ? `${kind}:${id}` : `@${j}/${kind}:${id}`);
  return (
    <div className="wiki-hatnote" data-noloc>
      <i>
        This article is about the {here?.parties[pid]?.name ?? pid} ({level}). Not to be confused with{' '}
        {others.map((x, i) => (
          <span key={x.j}>
            {i ? (i === others.length - 1 ? ' or ' : ', ') : ''}
            <button className="wlink" onClick={() => nav(link(x.j))}>
              {x.w.parties[pid]?.name ?? pid} ({x.j === 'federal' ? 'federal' : JUR_SHORT[x.j]})
            </button>
          </span>
        ))}
        .
      </i>
      <div className="wiki-levels">
        {[{ j: jur }, ...others].sort((a, b) => JUR_ORDER.indexOf(a.j) - JUR_ORDER.indexOf(b.j)).map((x) => (
          <button key={x.j} className={`wiki-level ${x.j === jur ? 'on' : ''}`} style={x.j === jur ? { background: JUR_TINT[x.j], borderColor: JUR_TINT[x.j] } : undefined} onClick={() => x.j !== jur && nav(link(x.j))}>
            {x.j === 'federal' ? 'Federal' : JUR_SHORT[x.j]}
          </button>
        ))}
      </div>
    </div>
  );
}

function title(g: GameState, page: string) {
  const [kind, ...idParts] = page.split(':');
  const id = idParts.join(':');
  if (kind === 'person') return fullName(g.people[id]);
  if (kind === 'seat') return id.startsWith('list-') ? 'Party List' : SEAT_BY_ID[id]?.name;
  if (kind === 'partylist') return `${g.parties[id]?.short ?? id} Party List`;
  if (kind === 'party') return g.parties[id]?.name;
  if (kind === 'faction') return factionOf(g, id)?.f.name;
  if (kind === 'election') return g.elections.find((e) => e.id === id)?.label;
  if (kind === 'bill') return g.bills.find((b) => b.id === id)?.title;
  if (kind === 'list' && id.startsWith('state:')) return STATE_NAMES[id.slice(6)] ?? id.slice(6);
  if (kind === 'list' && id.startsWith('region:')) return id.slice(7);
  if (kind === 'list') return { people: 'Members of the House', seats: 'Electoral Divisions', elections: 'Elections', events: 'Timeline', parliament: 'Current Parliament', pm: 'Prime Minister of Australia', opposition: 'Leader of the Opposition', cabinet: 'Cabinet', shadow: 'Shadow Cabinet', leadership: 'Leadership Elections', lists: 'Party Lists' }[id] ?? id;
  if (kind === 'leadership') {
    const r = g.leadershipHistory?.find((x) => x.id === id);
    return r ? leadershipTitle(g, r) : 'Leadership Election';
  }
  return page;
}

const ELECTION_ADJ: Partial<Record<JurId, string>> = { federal: 'Australian', nsw: 'New South Wales', vic: 'Victorian', qld: 'Queensland', wa: 'Western Australian', sa: 'South Australian', tas: 'Tasmanian', act: 'ACT', nt: 'Northern Territory' };
/** Search every parliament: people (elected officials first), seats, parties, factions, elections, bills. */
function search(g: GameState, q: string) {
  const t = q.trim().toLowerCase();
  if (t.length < 2) return [];
  type Hit = { page: string; label: string; sub: string; rank: number };
  const out: Hit[] = [];
  const home = (g.settings.jurisdiction ?? 'federal') as JurId;
  const worlds: { j: JurId; w: GameState }[] = [{ j: home, w: g }, ...(Object.entries(g.others ?? {}) as [JurId, GameState][]).filter(([j, w]) => w && j !== home).map(([j, w]) => ({ j, w }))];
  // how well a name matches: whole name, then surname or first name, then anywhere in it
  const score = (name: string) => {
    const n = name.toLowerCase();
    if (n === t) return 0;
    if (n.split(/\s+/).some((w) => w.startsWith(t))) return 1;
    return n.includes(t) ? 2 : -1;
  };
  for (const { j, w } of worlds) {
    const own = j === home;
    const pre = own ? '' : `@${j}/`;
    const tag = own ? '' : `${j === 'federal' ? 'Federal' : JUR_SHORT[j]} · `;
    const list = SEAT_LISTS[j] as unknown as { id: string; name: string; state: string }[];
    const seatName = (id?: string) => (id ? list.find((d) => d.id === id)?.name ?? id : undefined);
    const loc = (x: string) => termsText(j, x);
    for (const p of Object.values(w.people)) {
      const sc = score(`${p.first} ${p.last}`);
      if (sc < 0) continue;
      const elected = p.alive && !p.retired && p.kind === 'politician' && (p.seatId || p.senate);
      const lead = Object.values(w.leaders).includes(p.id);
      const role = p.office ? loc(p.office) : p.seatId && p.kind === 'politician' ? loc(`Member for ${seatName(p.seatId)}`) : p.senate ? loc(senatorTitle(p) ?? '') : !p.alive ? 'Former politician' : priorOccupation(p);
      // rank: elected officials and leaders before candidates and everyone else; this parliament slightly first
      out.push({ page: `${pre}person:${p.id}`, label: fullName(p), sub: `${tag}${role}`, rank: sc * 10 + (lead ? 0 : elected ? 1 : p.kind === 'politician' ? 4 : 7) + (own ? 0 : 0.5) });
    }
    for (const d of list) {
      const sc = score(d.name);
      if (sc >= 0) out.push({ page: `${pre}seat:${d.id}`, label: d.name, sub: `${tag}${seatKind(j).one}, ${STATE_NAMES[d.state] ?? d.state}`, rank: sc * 10 + 2 + (own ? 0 : 0.5) });
    }
    for (const p of Object.values(w.parties)) {
      if (p.defunct || p.id === 'OTH') continue;
      const sc = Math.max(-1, Math.min(...[score(p.name), score(p.short)].map((x) => (x < 0 ? 99 : x))));
      if (sc >= 0 && sc < 99) out.push({ page: `${pre}party:${p.id}`, label: p.name, sub: `${tag}Political party`, rank: sc * 10 + 3 });
      for (const f of p.factions) if (f.name.toLowerCase().includes(t)) out.push({ page: `${pre}faction:${p.id}.${f.id}`, label: f.name, sub: `${tag}Faction of ${p.name}`, rank: 25 });
    }
    // elections: match every word against "2022 Victorian state election", "VIC", the date, …
    const adj = ELECTION_ADJ[j] ?? '';
    const words = t.split(/\s+/).filter(Boolean);
    for (const e of w.elections) {
      const full = e.kind === 'by-election' ? loc(e.label) : loc(e.label).replace(/(state|federal|territory) election/i, `${adj} $1 election`).replace(/\s+/g, ' ');
      const hay = `${full} ${JUR_SHORT[j] ?? ''} ${STATE_NAMES[j.toUpperCase()] ?? ''} ${e.date} election`.toLowerCase();
      if (words.every((x) => hay.includes(x))) out.push({ page: `${pre}election:${e.id}`, label: full.charAt(0).toUpperCase() + full.slice(1), sub: `${tag}${e.kind === 'by-election' ? 'By-election' : 'General election'}, ${fmtDate(e.date)}`, rank: 12 + (own ? 0 : 0.5) });
    }
    if (words.every((x) => `${adj} elections results ${JUR_SHORT[j] ?? ''}`.toLowerCase().includes(x)))
      out.push({ page: `${pre}list:elections`, label: `${adj} elections`.trim().replace(/^./, (c) => c.toUpperCase()), sub: `${tag}List of elections and results`, rank: 13 });
    for (const r of w.leadershipHistory ?? []) {
      const label = leadershipTitle(w, r);
      if (label.toLowerCase().includes(t)) out.push({ page: `${pre}leadership:${r.id}`, label, sub: `${tag}Leadership election`, rank: 22 });
    }
    for (const bl of w.bills) if (bl.title.toLowerCase().includes(t)) out.push({ page: `${pre}bill:${bl.id}`, label: bl.title, sub: `${tag}Legislation`, rank: 24 });
    for (const [page, label, sub] of [
      ['list:pm', loc('Prime Minister of Australia'), 'Office'],
      ['list:cabinet', loc('Cabinet of Australia'), 'The ministry'],
      ['list:opposition', loc('Leader of the Opposition'), 'Office'],
      ['list:shadow', 'Shadow Cabinet', 'The shadow ministry'],
      ['list:people', loc('Members of the House of Representatives'), 'List'],
      ['list:leadership', 'Leadership Elections and Spills', 'List'],
    ])
      if (label.toLowerCase().includes(t) || (t.length > 3 && sub.toLowerCase().includes(t))) out.push({ page: `${pre}${page}`, label, sub: `${tag}${sub}`, rank: 14 });
  }
  return out.sort((x, y) => x.rank - y.rank || x.label.localeCompare(y.label)).slice(0, 30);
}

function Article({ g, page }: { g: GameState; page: string }) {
  const [kind, ...idParts] = page.split(':');
  const id = idParts.join(':');
  if (kind === 'person' && g.people[id]) return <PersonArticle g={g} p={g.people[id]} />;
  if (kind === 'seat' && id.startsWith('list-')) return <PartyListArticle g={g} party={g.seats[id]?.holder ?? ''} />;
  if (kind === 'partylist' && g.parties[id]) return <PartyListArticle g={g} party={id} />;
  if (kind === 'list' && id === 'lists') return <ListsIndex g={g} />;
  if (kind === 'seat' && SEAT_BY_ID[id]) return <SeatArticle g={g} id={id} />;
  if (kind === 'party' && g.parties[id]) return <PartyArticle g={g} id={id} />;
  if (kind === 'faction' && factionOf(g, id)) return <FactionArticle g={g} id={id} />;
  if (kind === 'election') {
    const e = g.elections.find((x) => x.id === id);
    if (e) return <ElectionArticle g={g} e={e} />;
  }
  if (kind === 'bill') {
    const b = g.bills.find((x) => x.id === id);
    if (b) return <BillArticle g={g} id={id} />;
  }
  if (kind === 'list' && id === 'pm') return <OfficeArticle g={g} kind="pm" />;
  if (kind === 'list' && id === 'opposition') return <OfficeArticle g={g} kind="opp" />;
  if (kind === 'list' && id === 'cabinet') return <MinistryArticle g={g} shadow={false} />;
  if (kind === 'list' && id === 'shadow') return <MinistryArticle g={g} shadow />;
  if (kind === 'list' && id === 'leadership') return <LeadershipList g={g} />;
  if (kind === 'leadership') {
    const r = g.leadershipHistory?.find((x) => x.id === id);
    if (r) return <LeadershipArticle g={g} r={r} />;
  }
  if (kind === 'list') return <ListArticle g={g} id={id} />;
  if (page === 'main') return <MainPage g={g} />;
  return (
    <div className="wiki-article">
      <h1>Page Not Found</h1>
      <p>Pollypedia does not have an article with this name yet.</p>
    </div>
  );
}

// ---------------------------------------------------------------- main page
function MainPage({ g }: { g: GameState }) {
  const gov = g.government;
  const last = lastFederal(g)!;
  const notable: { id: string; role: string }[] = [
    { id: gov.pmId, role: 'Prime Minister' },
    { id: gov.oppLeaderId, role: 'Leader of the Opposition' },
    { id: gov.deputyId, role: 'Deputy Prime Minister' },
    ...gov.ministry.filter((m) => m.role === 'Treasury').map((m) => ({ id: m.personId, role: 'Treasurer' })),
    ...['GRN', 'NAT', 'ONP', 'KAP'].map((p) => ({ id: g.leaders[p], role: `Leader, ${g.parties[p]?.short}` })),
    { id: g.player.personId, role: g.people[g.player.personId].office ?? 'Politician' },
  ].filter((x) => x.id && g.people[x.id]);
  const seen = new Set<string>();
  const uniq = notable.filter((n) => (seen.has(n.id) ? false : (seen.add(n.id), true)));
  const counts: Record<string, number> = {};
  for (const s of Object.values(g.seats)) counts[s.holder] = (counts[s.holder] ?? 0) + 1;
  const featuredPool = Object.values(g.people).filter((p) => p.kind === 'politician' && p.history.length > 1);
  const featured = featuredPool[g.week % Math.max(1, featuredPool.length)];
  return (
    <div className="wiki-article">
      <div className="wiki-main-title">
        <h1 className="serif">Pollypedia</h1>
        <p className="muted">The free encyclopedia of Australian politics, as it happens in your game</p>
      </div>
      <div className="wiki-cols">
        <section>
          <h3 className="wsec">Notable People</h3>
          <div className="wiki-grid">
            {uniq.map((n) => (
              <div key={n.id + n.role}>
                <PersonL g={g} id={n.id} />
                <div className="tiny muted">{n.role} · {g.parties[g.people[n.id].party]?.short ?? 'Independent'}</div>
              </div>
            ))}
          </div>
          <h3 className="wsec">Political Parties</h3>
          <div className="wiki-grid">
            {Object.values(g.parties)
              .filter((p) => p.id !== 'OTH' && (!JUR.state || partiesInPlay(JUR.id)!.includes(p.id) || p.custom))
              .map((p) => (
                <div key={p.id} className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
                  <span className="dot" style={{ background: p.color, marginTop: 5 }} />
                  <div>
                    <PartyL g={g} id={p.id} long />
                    <div className="tiny muted">Est. {p.founded}{p.id === 'IND' ? '' : ` · ${counts[p.id] ?? 0} seats`}</div>
                  </div>
                </div>
              ))}
          </div>
        </section>
        <section>
          <h3 className="wsec">Current Parliament</h3>
          <p>
            The {ord((PARLIAMENT_NO[g.elections[0]?.id ?? ''] ?? PARLIAMENT_NO[JUR.id] ?? (g.elections[0]?.id === 'fed-2022' ? 47 : 48)) + g.elections.filter((e) => e.kind === 'federal').length - 1)} {JUR.territory ? 'Assembly' : 'Parliament'} has {JUR.mmp ? (
              <>
                a {[gov.party, ...(gov.partners ?? [])].map((p) => (g.parties[p]?.short ?? p).replace(/(als|ives|eens|rats|cans|ians)$/, (m) => m.slice(0, -1))).join('–')} {(gov.partners ?? []).length ? 'coalition' : gov.type === 'majority' && (counts[gov.party] ?? 0) * 2 <= SEATS.length ? 'caretaker' : gov.type} government led by <PersonL g={g} id={gov.pmId} />.{' '}
                {Object.entries(counts)
                  .filter(([, n]) => n > 0)
                  .sort((a, b) => b[1] - a[1])
                  .map(([p, n]) => `${g.parties[p]?.short ?? p} ${n}`)
                  .join(', ')}
                , of {SEATS.length} seats.
                {(gov.agreement ?? []).length > 0 && ` Under the coalition agreement ${gov.agreement!.map((x) => `${g.parties[x.party]?.short ?? x.party} holds ${x.ministers} ministr${x.ministers === 1 ? 'y' : 'ies'}${x.deputyPm ? ' and the Deputy Prime Ministership' : ''}`).join(', and ')}.`}
              </>
            ) : (
              <>
                a {gov.bloc === 'labor' ? 'Labor' : COAL_NAME[JUR.id]} {gov.type} government led by <PersonL g={g} id={gov.pmId} />. Labor holds {counts.ALP ?? 0} seats, the {COAL_NAME[JUR.id]} {coalitionSeats(counts)} and the crossbench {SEATS.length - (counts.ALP ?? 0) - coalitionSeats(counts)}.
              </>
            )} {g.speakerId && g.people[g.speakerId] ? <> The Speaker is <PersonL g={g} id={g.speakerId} />.</> : null} <L to="list:parliament">See the full parliament</L>.
          </p>
          <p className="small">
            <b>Electoral system:</b> {JUR.listPR ? listSystemText() : `${SYSTEM_INFO[systemOf()].name}. ${SYSTEM_INFO[systemOf()].desc}`}
            {g.electoralReform && (
              <>
                {' '}
                <b>
                  From the next election: {SYSTEM_INFO[g.electoralReform.system].name}
                </b>
                {g.electoralReform.bill ? ` (${g.electoralReform.bill})` : ''}.
              </>
            )}
          </p>
          <h3 className="wsec">Elections</h3>
          <ul className="wlist">
            {g.elections
              .slice()
              .reverse()
              .slice(0, 8)
              .map((e) => (
                <li key={e.id}>
                  <L to={`election:${e.id}`}>{e.label}</L> <span className="muted tiny">{fmtDate(e.date)}</span>
                </li>
              ))}
            <li>
              Next {JUR.nation || JUR.state ? JUR.election : 'federal election'}: {fmtDate(g.electionDate)}
            </li>
          </ul>
          <h3 className="wsec">Government and Opposition</h3>
          <ul className="wlist">
            <li><L to="list:pm">Prime Minister of Australia</L> · <L to="list:cabinet">Cabinet</L></li>
            <li><L to="list:opposition">Leader of the Opposition</L> · <L to="list:shadow">Shadow Cabinet</L></li>
            <li><L to="list:leadership">{JUR.canada || JUR.noTpp ? 'Leadership elections' : 'Leadership elections and spills'}</L>{g.leadershipHistory?.length ? ` (${g.leadershipHistory.length})` : ''}</li>
          </ul>
          <h3 className="wsec">In the News</h3>
          <ul className="wlist">
            {g.log.slice(0, 6).map((e) => (
              <li key={e.id}>
                <span className="muted tiny">{fmtDate(e.date, { day: 'numeric', month: 'short' })}</span> {linkify(g, e.text, e.people, e.seats)}
              </li>
            ))}
            {g.log.length === 0 && <li className="muted">Nothing yet. The story starts with you.</li>}
          </ul>
          {featured && (
            <>
              <h3 className="wsec">Featured Article</h3>
              <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
                <Avatar spec={featured.avatar} party={partyColor(g, featured.party)} size={64} rounded={8} />
                <p className="small">
                  <PersonL g={g} id={featured.id} /> is {featured.office ? `the ${featured.office}` : `a member of the ${g.parties[featured.party]?.name ?? 'crossbench'}`}. {featured.history.slice(-1)[0]?.text}.
                </p>
              </div>
            </>
          )}
          <h3 className="wsec">Indexes</h3>
          <div className="row wrap" style={{ gap: 12 }}>
            <L to="list:seats">All {SEATS.length} {JUR.state ? 'districts' : 'divisions'}</L>
            <L to="list:people">Members of the House</L>
            <L to="list:elections">Elections</L>
            <L to="list:events">Timeline</L>
          </div>
          <p className="tiny muted" style={{ marginTop: 14 }}>
            Results for the {last.real && last.date < '2025-05-03' ? '2022 election (on the 2025 boundaries) come from the Australian Electoral Commission' : last.real ? '2025 election come from the Australian Electoral Commission' : 'baseline election come from the AEC'}; people are fictional characters generated for this game.
          </p>
        </section>
      </div>
    </div>
  );
}

function linkify(g: GameState, text: string, people?: string[], seats?: string[]): ReactNode {
  // replace known names in text with links
  const tokens: { s: string; to: string }[] = [];
  for (const id of people ?? []) if (g.people[id]) tokens.push({ s: fullName(g.people[id]), to: `person:${id}` });
  for (const id of seats ?? []) tokens.push({ s: SEAT_BY_ID[id]?.name ?? id, to: `seat:${id}` });
  if (!tokens.length) return text;
  const parts: ReactNode[] = [];
  let rest = text;
  let k = 0;
  while (rest.length) {
    let best: { i: number; t: { s: string; to: string } } | null = null;
    for (const t of tokens) {
      const i = rest.indexOf(t.s);
      if (i >= 0 && (!best || i < best.i)) best = { i, t };
    }
    if (!best) {
      parts.push(rest);
      break;
    }
    parts.push(rest.slice(0, best.i));
    parts.push(
      <L key={k++} to={best.t.to}>
        {best.t.s}
      </L>,
    );
    rest = rest.slice(best.i + best.t.s.length);
  }
  return <>{parts}</>;
}

// ---------------------------------------------------------------- person
function Infobox({ title, color, children, image }: { title: ReactNode; color: string; children: ReactNode; image?: ReactNode }) {
  return (
    <aside className="infobox" style={{ borderTopColor: color }}>
      <div className="infobox-title" style={{ background: `${color}22`, color }}>
        {title}
      </div>
      {image && <div className="infobox-img">{image}</div>}
      <table>
        <tbody>{children}</tbody>
      </table>
    </aside>
  );
}

/** Headings and labels in title case: "Council Region", "Date Formed", "Leader of the Opposition". */
export function titleCase(k: string) {
  const small = new Set(['of', 'the', 'for', 'and', 'in', 'to', 'a', 'an', 'vs', 'on', 'at', 'by']);
  return k
    .split(' ')
    .map((w, i) => (i > 0 && small.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  if (v === undefined || v === null || v === '') return null;
  return (
    <tr>
      <th>{titleCase(k)}</th>
      <td>{v}</td>
    </tr>
  );
}

function PersonArticle({ g, p }: { g: GameState; p: Person }) {
  const color = partyColor(g, p.party);
  const party = g.parties[p.party];
  const seat = p.seatId ? SEAT_BY_ID[p.seatId] : undefined;
  const isMember = p.seatId && g.seats[p.seatId]?.memberId === p.id;
  const age = ageOf(p, g.date);
  const leaderEntries = Object.entries(g.leaderHistory).flatMap(([pid, list]) => list.map((e, i) => ({ party: pid, i, ...e }))).filter((e) => e.personId === p.id);
  const ideo = ideologyOf(p.beliefs);
  const elections = g.elections.flatMap((e) => Object.values(e.seats).filter((r) => (!r.seatId.startsWith('list-') && r.candidates.some((c) => c.personId === p.id)) || (r.seatId.startsWith('list-') && r.winnerId === p.id)).map((r) => ({ e, r })));
  const listMember = !!isMember && !!p.seatId?.startsWith('list-');
  const fpp = JUR.mmp || JUR.fptp;
  // the leadership spills and contests this person stood in, moved, or lost
  const contests = (g.leadershipHistory ?? []).filter((r) => r.candidates.includes(p.id) || r.previousId === p.id || r.movedBy === p.id || r.winnerId === p.id);
  const beliefNames = p.beliefs.slice().sort((a, b) => b.strength - a.strength).map((b) => BELIEFS.find((x) => x.id === b.id)?.name.toLowerCase()).filter(Boolean) as string[];
  const role =
    p.kind === 'journalist' ? `a journalist and ${p.office?.toLowerCase()}` :
    p.kind === 'unionist' || p.kind === 'lobbyist' ? `the ${p.office}` :
    p.kind === 'donor' ? `a ${p.occupation.toLowerCase()} and political donor` :
    p.kind === 'staffer' ? `a political staffer, ${p.office}` :
    listMember ? `a list Member of Parliament` : isMember ? `the Member of Parliament for ${seat?.name}` :
    p.kind === 'candidate' && seat ? `the ${party?.short ?? 'independent'} candidate for ${seat.name}` :
    p.retired ? 'a former politician' : p.office ? `the ${p.office}` : 'a politician';
  return (
    <div className="wiki-article">
      <h1 className="serif">{fullName(p)}</h1>
      <div className="wiki-flow">
        <Infobox
          title={fullName(p)}
          color={color}
          image={<Avatar spec={p.avatar} party={color} size={120} rounded={10} />}
        >
          <Row k="Born" v={`${p.bornDay} ${p.born} (age ${age})`} />
          <Row k="Birthplace" v={p.birthplace} />
          <Row k="Gender" v={p.gender} />
          <Row k="Languages" v={p.languages.join(', ')} />
          <Row k="Party" v={p.party ? <PartyL g={g} id={p.party} long /> : 'None'} />
          <Row k="Faction" v={party?.factions.find((f) => f.id === p.faction) ? <L to={`faction:${party!.id}.${p.faction}`}>{party!.factions.find((f) => f.id === p.faction)!.name}</L> : undefined} />
          <Row k="Occupation" v={p.kind === 'politician' ? `Politician (formerly ${priorOccupation(p).toLowerCase()})` : priorOccupation(p)} />
          <Row k="Office" v={p.office ?? (listMember ? 'List MP' : isMember ? `Member for ${seat?.name}` : senatorTitle(p))} />
          <Row k="Electorate" v={listMember ? <L to={`partylist:${p.party}`}>List MP ({g.parties[p.party]?.short} list)</L> : seat ? <SeatL id={seat.id} /> : undefined} />
          {JUR.id !== 'nz' && <Row k={stateWord()} v={seat ? <StateL st={seat.state} /> : p.senate ? <StateL st={p.senate.state} /> : undefined} />}
          <Row k="Region" v={seat?.region && seat.region !== STATE_NAMES[seat.state] ? <RegionL r={seat.region} /> : undefined} />
          <Row k="Education" v={p.education} />
          {leaderEntries.map((e) => (
            <tr key={e.party + e.i}>
              <td colSpan={2} className="succession" style={{ background: `${color}18`, color }}>
                {ord(e.i + 1)} Leader of the {g.parties[e.party]?.name} in this game
              </td>
            </tr>
          ))}
        </Infobox>
        <p>
          <b>{fullName(p)}</b> (born {p.born}) is {role}
          {p.party && p.party !== 'IND' && p.kind !== 'journalist' && p.kind !== 'donor' && p.kind !== 'lobbyist' && p.kind !== 'unionist' ? (
            <>
              , representing the <PartyL g={g} id={p.party} long />
            </>
          ) : null}
          .{' '}
          {leaderEntries.some((e) => !e.to) && (
            <>
              {fullName(p)} has been leader of the <PartyL g={g} id={leaderEntries.find((e) => !e.to)!.party} long /> since {fmtDate(leaderEntries.find((e) => !e.to)!.from)}.
            </>
          )}
          {p.isPlayer && <> They are the central figure of this game.</>}
        </p>
        <h2 className="wh2">Background and Education</h2>
        <p>
          {fullName(p)} was born in {p.birthplace} in {p.born}
          {p.heritage && p.heritage !== 'Other' ? ` to a ${p.heritage.replace('Australian', 'Australian')} family` : ''}. {p.education && p.education !== 'Left school after Year 12' ? `They studied for a ${p.education}.` : p.education ? 'They left school after Year 12.' : ''} {p.kind === 'politician' || p.kind === 'candidate' || p.isPlayer ? 'Before entering politics they worked as' : 'They work as'} {/^[aeiou]/i.test(priorOccupation(p)) ? 'an' : 'a'} {priorOccupation(p).toLowerCase()}.
          {p.religion && p.religion !== 'Prefer not to say' ? ` Religion: ${p.religion}.` : ''}
        </p>
        <h2 className="wh2">Career</h2>
        {p.history.length === 0 ? (
          <p className="muted">No recorded career events yet.</p>
        ) : (
          <ul className="wlist">
            {p.history.map((h, i) => (
              <li key={i} data-noloc={h.fixed || (h.jur && h.jur !== JUR.id) ? '' : undefined}>
                <span className="muted tiny">{fmtDate(h.date, { month: 'short', year: 'numeric' })}</span> {h.text}
              </li>
            ))}
          </ul>
        )}
        {(() => {
          const mine = allSeasons(g).filter((x) => x.season.done).flatMap((x) => x.season.races.filter((r) => r.cands.some((c) => c.id === p.id)).map((r) => ({ x, r })));
          if (!mine.length) return null;
          return (
            <>
              <h2 className="wh2">Pre-Selection</h2>
              {mine.map(({ x, r }) => (
                <div key={r.id} className="wpres">
                  <p><b>{x.season.year}{x.season.kind === 'by' ? ' (off-cycle)' : ''}:</b> {resultLine(x.w, r, x.w.people)}</p>
                  {r.cands.length > r.places && <PreselBox w={x.w} r={r} year={x.season.year} />}
                </div>
              ))}
            </>
          );
        })()}
        {(g.preselResults ?? []).some((r) => r.rounds[0][p.id] !== undefined) && (
          <>
            <h2 className="wh2">Preselection Contests</h2>
            {(g.preselResults ?? [])
              .filter((r) => r.rounds[0][p.id] !== undefined)
              .map((r) => (
                <PreselTable key={r.id} g={g} r={r} />
              ))}
          </>
        )}
        {p.beliefs.length > 0 && (
          <>
            <h2 className="wh2">Political Views</h2>
            <p>
              {fullName(p)} is broadly associated with {ideologyLabel(ideo, p.party).toLowerCase().replace(/^labor/, 'Labor').replace(/liberal/, 'Liberal')} positions. Their views draw most strongly on {beliefNames.slice(0, 2).join(' and ')}
              {beliefNames.length > 2 ? `, with further commitments to ${beliefNames.slice(2, 5).join(', ')}` : ''}. {party && party.id !== 'IND' ? (Math.hypot(ideo.econ - party.econ, ideo.social - party.social) < 4 ? `These views sit comfortably within the ${party.short} mainstream.` : `These views put them at odds with parts of the ${party.short} party.`) : ''}
            </p>
          </>
        )}
        {p.controversies.length > 0 && (
          <>
            <h2 className="wh2">Controversies</h2>
            <ul className="wlist">
              {p.controversies.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </>
        )}
        {contests.length > 0 && (
          <>
            <h2 className="wh2">Leadership Contests</h2>
            <table className="wtable">
              <thead>
                <tr><th>Date</th><th>Contest</th><th>Role</th><th>Outcome</th></tr>
              </thead>
              <tbody>
                {contests.map((r) => {
                  const won = r.winnerId === p.id;
                  const role = r.previousId === p.id && r.candidates.includes(p.id) ? 'Incumbent, challenged' : r.previousId === p.id ? 'Incumbent' : r.movedBy === p.id ? 'Moved the spill' : r.candidates.includes(p.id) ? 'Candidate' : '—';
                  const winner = r.winnerId ? g.people[r.winnerId] : undefined;
                  return (
                    <tr key={r.id}>
                      <td className="small">{fmtDate(r.date)}</td>
                      <td><L to={`leadership:${r.id}`}>{leadershipTitle(g, r)}</L></td>
                      <td className="small">{role}</td>
                      <td className="small">{won ? <b>Won the leadership</b> : r.motion && !r.motion.passed ? `Spill motion defeated (${r.motion.yes}–${r.motion.no})` : winner ? <>Won by <PersonL g={g} id={winner.id} /></> : r.outcome ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
        {elections.length > 0 && (
          <>
            <h2 className="wh2">Electoral History</h2>
            <table className="wtable">
              <thead>
                <tr><th>Election</th><th>{fpp ? 'Electorate' : 'Seat'}</th><th>Party</th><th className="r" data-noloc>{fpp ? 'Electorate vote' : 'Primary'}</th>{!fpp && <th className="r">2CP</th>}<th>Result</th></tr>
              </thead>
              <tbody>
                {elections.map(({ e, r }) => {
                  const c = r.candidates.find((x) => x.personId === p.id);
                  if (!c) {
                    // elected from a party list
                    return (
                      <tr key={e.id + r.seatId}>
                        <td><L to={`election:${e.id}`}>{e.label}</L></td>
                        <td><L to={`partylist:${r.winner}`}>Party list</L></td>
                        <td>{g.parties[r.winner]?.short}</td>
                        <td className="r num">—</td>
                        {!fpp && <td className="r num">—</td>}
                        <td>Elected from the list</td>
                      </tr>
                    );
                  }
                  const t = r.tcp.find((x) => x.personId === p.id || x.party === c.party);
                  const listedToo = Object.values(e.seats).some((x) => x.seatId.startsWith('list-') && x.winnerId === p.id);
                  return (
                    <tr key={e.id + r.seatId}>
                      <td><L to={`election:${e.id}`}>{e.label}</L></td>
                      <td><SeatL id={r.seatId} /></td>
                      <td>{g.parties[c.party]?.short}</td>
                      <td className="r num">{c.pct.toFixed(1)}%</td>
                      {!fpp && <td className="r num">{t ? `${t.pct.toFixed(1)}%` : '—'}</td>}
                      <td>{r.winner === c.party && r.winnerId === p.id ? 'Elected' : listedToo ? 'Lost the electorate (elected from the list)' : 'Defeated'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {elections
              .filter(({ r }) => !r.seatId.startsWith('list-'))
              .slice()
              .reverse()
              .map(({ e, r }) => {
                const idx = g.elections.indexOf(e);
                const prev = g.elections.slice(0, idx).reverse().find((x) => x.seats[r.seatId]);
                return <ResultTable key={'rt' + e.id + r.seatId} g={g} e={e} r={r} prev={prev?.seats[r.seatId]} prevE={prev && prev.kind !== 'by-election' ? prev : undefined} />;
              })}
          </>
        )}
      </div>
    </div>
  );
}

/** A pre-selection ballot set out as Wikipedia sets out an election: faction, candidate, votes, share, then
 *  the count after preferences and who was chosen. */
function PreselBox({ w, r, year }: { w: GameState; r: PrimaryRace; year: number }) {
  const first = r.rounds?.[0] ?? {};
  const last = r.rounds?.[r.rounds.length - 1] ?? {};
  const multi = (r.rounds?.length ?? 0) > 1;
  const tot = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
  const t1 = tot(first) || 1;
  const tl = tot(last) || 1;
  const won = (r.order ?? []).slice(0, r.places);
  const rows = [...r.cands].sort((a, b) => (first[b.id] ?? 0) - (first[a.id] ?? 0));
  const who = (id: string, name: string) => (w.people[id] ? <PersonL g={w} id={id} /> : <>{name}</>);
  const P = w.parties[r.party];
  const where = r.kind === 'seat' ? SEAT_BY_ID[r.seatId ?? '']?.name ?? r.name : r.name;
  const line = (key: string, c: (typeof rows)[number], v: number, total: number) => (
    <tr key={key}>
      <td style={{ background: facColor(w, r.party, c.faction), padding: 0, width: 8 }} />
      <td>{facName(w, r.party, c.faction)}</td>
      <td>
        {who(c.id, c.name)}
        {c.inc ? <span className="muted tiny"> (sitting)</span> : null}
        {won.includes(c.id) ? <b> ✓</b> : null}
      </td>
      <td className="r num">{v.toLocaleString()}</td>
      <td className="r num">{((v / total) * 100).toFixed(2)}</td>
    </tr>
  );
  const winner = r.cands.find((c) => c.id === won[0]);
  return (
    <div className="result-block">
      <div className="result-title">
        {year} {P?.short ?? r.party} pre-selection: {where}
      </div>
      <table className="wtable seat-result">
        <thead>
          <tr>
            <th colSpan={2}>Faction</th>
            <th>Candidate</th>
            <th className="r">Votes</th>
            <th className="r">%</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => line(c.id, c, first[c.id] ?? 0, t1))}
          <tr className="sum">
            <td colSpan={3} className="r">Total votes</td>
            <td className="r num">{t1.toLocaleString()}</td>
            <td className="r num" />
          </tr>
          {r.turnout && r.members ? (
            <tr className="sum">
              <td colSpan={3} className="r">Turnout ({r.members.toLocaleString()} members)</td>
              <td className="r num">{r.turnout.toLocaleString()}</td>
              <td className="r num">{((r.turnout / r.members) * 100).toFixed(2)}</td>
            </tr>
          ) : null}
          {multi && r.places === 1 && (
            <>
              <tr className="sub-head">
                <td colSpan={5}>After preferences ({(r.rounds?.length ?? 1) - 1} exclusion{(r.rounds?.length ?? 1) > 2 ? 's' : ''})</td>
              </tr>
              {rows
                .filter((c) => last[c.id] !== undefined)
                .sort((a, b) => (last[b.id] ?? 0) - (last[a.id] ?? 0))
                .map((c) => line('f' + c.id, c, last[c.id] ?? 0, tl))}
            </>
          )}
          {winner && (
            <tr className="outcome">
              <td style={{ background: facColor(w, r.party, winner.faction), padding: 0 }} />
              <td colSpan={4}>
                <b>{who(winner.id, winner.name)}</b> selected
                {r.places > 1 ? `, with ${won.slice(1).map((id) => r.cands.find((c) => c.id === id)?.name).filter(Boolean).join(', ')}` : ''}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------- seat
function outcomeLine(g: GameState, r: SeatResult) {
  const w = g.parties[r.winner]?.short ?? r.winner;
  if (r.winner === r.prevHolder) return `${w} hold`;
  return `${w} gain from ${g.parties[r.prevHolder]?.short ?? r.prevHolder}`;
}

/**
 * An electorate's party vote at an election: its 2023 party vote, moved by how far each party's
 * national party vote has moved since (proportionally, so no share goes below zero).
 */
function seatPartyVote(e: ElectionRecord, seatId: string): Record<string, number> {
  return seatPartyVoteOf(seatId, e.primary as Record<string, number>, !!e.real);
}

/** A New Zealand electorate's result, as Wikipedia sets it out: the candidate vote and the party vote side by side. */
function NzSeatResult({ g, e, r, prev, prevE }: { g: GameState; e: ElectionRecord; r: SeatResult; prev?: SeatResult; prevE?: ElectionRecord }) {
  // a by-election has no party vote
  const byElection = e.kind === 'by-election';
  const pv = byElection ? {} : seatPartyVote(e, r.seatId);
  const pvPrev = prevE ? seatPartyVote(prevE, r.seatId) : undefined;
  const informal = Math.round((r.formal * r.informal) / (100 - r.informal));
  const pvFormal = Math.round(r.formal * 1.012);
  const pvInformal = Math.round(informal * 0.28);
  const prevPct = (party: string) => prev?.candidates.find((c) => c.party === party)?.pct;
  const sw = (v?: number) => (v === undefined ? '' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`);
  const cands = [...r.candidates].sort((a, b) => b.votes - a.votes);
  const rest = Object.entries(pv)
    .filter(([p, v]) => v > 0.005 && !cands.some((c) => c.party === p) && p !== 'IND' && p !== 'OTH')
    .sort((a, b) => b[1] - a[1]);
  const [w, second] = cands;
  const majority = w && second ? w.votes - second.votes : 0;
  const gain = r.winner !== r.prevHolder;
  const pvCells = (p: string) =>
    byElection ? null : p === 'IND' ? (
      <td colSpan={3} className="nz-nopv" />
    ) : (
      <>
        <td className="r num">{Math.round(((pv[p] ?? 0) / 100) * pvFormal).toLocaleString()}</td>
        <td className="r num">{(pv[p] ?? 0).toFixed(2)}</td>
        <td className="r num">{pvPrev ? sw((pv[p] ?? 0) - (pvPrev[p] ?? 0)) : ''}</td>
      </>
    );
  return (
    <div className="result-block">
      <div className="result-title">
        <L to={`election:${e.id}`}>{e.label}</L>: {SEAT_BY_ID[r.seatId].name}
      </div>
      <table className="wtable seat-result nz-seat">
        <thead>
          <tr>
            <th colSpan={2}>Party</th>
            <th>Candidate</th>
            <th className="r">Votes</th>
            <th className="r">%</th>
            <th className="r">±%</th>
            {!byElection && (
              <>
                <th className="r" data-noloc>Party votes</th>
                <th className="r">%</th>
                <th className="r">±%</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {cands.map((c) => (
            <tr key={c.party + c.personId} className={c.personId === r.winnerId ? 'won' : ''}>
              <td style={{ background: partyColor(g, c.party), padding: 0, width: 8 }} />
              <td>{c.party === 'IND' ? 'Independent' : <PartyL g={g} id={c.party} />}</td>
              <td>
                {c.personId === r.winnerId && r.winner === r.prevHolder && <span className="nz-tick">✓ </span>}
                {c.personId ? <PersonL g={g} id={c.personId} /> : <span className="muted">—</span>}
              </td>
              <td className="r num">{c.votes.toLocaleString()}</td>
              <td className="r num">{c.pct.toFixed(2)}</td>
              <td className="r num">{prev ? sw(c.pct - (prevPct(c.party) ?? 0)) : ''}</td>
              {pvCells(c.party)}
            </tr>
          ))}
          {rest.map(([p]) => (
            <tr key={'pv' + p}>
              <td style={{ background: partyColor(g, p), padding: 0, width: 8 }} />
              <td>{g.parties[p] ? <PartyL g={g} id={p} /> : p}</td>
              <td colSpan={4} className="nz-nopv" />
              {pvCells(p)}
            </tr>
          ))}
          <tr className="sum">
            <td colSpan={3}>Informal votes</td>
            <td className="r num">{informal.toLocaleString()}</td>
            <td colSpan={2} />
            {!byElection && (
              <>
                <td className="r num">{pvInformal.toLocaleString()}</td>
                <td colSpan={2} />
              </>
            )}
          </tr>
          <tr className="sum">
            <td colSpan={3}>
              <b>Total valid votes</b>
            </td>
            <td className="r num">
              <b>{r.formal.toLocaleString()}</b>
            </td>
            <td colSpan={2} />
            {!byElection && (
              <>
                <td className="r num">
                  <b>{pvFormal.toLocaleString()}</b>
                </td>
                <td colSpan={2} />
              </>
            )}
          </tr>
          <tr className="outcome">
            <td style={{ background: partyColor(g, r.winner), padding: 0 }} />
            <td colSpan={2}>
              {gain ? (
                <b className="gain-line">
                  <PartyL g={g} id={r.winner} /> gain from <PartyL g={g} id={r.prevHolder} />
                </b>
              ) : (
                <>
                  <b>
                    <PartyL g={g} id={r.winner} />
                  </b>{' '}
                  hold
                </>
              )}
            </td>
            <td className="r">
              <b>Majority</b>
            </td>
            <td className="r num">{majority.toLocaleString()}</td>
            <td className="r num">{w ? ((majority / r.formal) * 100).toFixed(2) : ''}</td>
            {!byElection && <td colSpan={3} />}
          </tr>
        </tbody>
      </table>
      <p className="tiny muted">{byElection ? 'By-elections have no party vote.' : e.real ? 'Official Electoral Commission results.' : 'The party vote in each electorate is estimated from its 2023 party vote and the national result.'}</p>
    </div>
  );
}

function ResultTable({ g, e, r, prev, prevE }: { g: GameState; e: ElectionRecord; r: SeatResult; prev?: SeatResult; prevE?: ElectionRecord }) {
  if (JUR.mmp && !r.seatId.startsWith('list-')) return <NzSeatResult g={g} e={e} r={r} prev={prev} prevE={prevE} />;
  const prevPct = (party: string) => prev?.candidates.find((c) => c.party === party)?.pct;
  const est = new Set(r.estimated ?? []);
  const sw = (v?: number) => (v === undefined ? '' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`);
  // a party entering the count gains everything it got; one that ran before is compared like for like
  const primSwing = (party: string, pct: number) => (prev ? pct - (prevPct(party) ?? 0) : undefined);
  const tcpSwing = (party: string, pct: number) => {
    if (!prev) return undefined;
    const before = prev.tcp.find((t) => t.party === party)?.pct;
    return pct - (before ?? 0);
  };
  const informalVotes = Math.round((r.formal * r.informal) / (100 - r.informal));
  const total = r.formal + informalVotes;
  const coal = r.candidates.filter((c) => isCoalition(c.party)).sort((x, y) => y.pct - x.pct)[0]?.party ?? (r.tcp.find((t) => isCoalition(t.party))?.party ?? 'LIB');
  const alpCand = r.candidates.find((c) => c.party === 'ALP');
  const coalCand = r.candidates.find((c) => c.party === coal);
  const tpp = [
    { party: 'ALP', personId: alpCand?.personId, pct: r.tppAlp, swing: prev ? r.tppAlp - prev.tppAlp : undefined },
    { party: coal, personId: coalCand?.personId, pct: 100 - r.tppAlp, swing: prev ? prev.tppAlp - r.tppAlp : undefined },
  ];
  const gain = r.winner !== r.prevHolder;
  // older results (and the 2025 baseline) carry no count: rebuild it from the primaries
  const rounds = r.rounds?.length ? r.rounds : seatOutcome(g, r.seatId, Object.fromEntries(r.candidates.map((c) => [c.party, c.pct]))).rounds;
  // a Labor v Coalition contest is itself the 2PP; otherwise show the notional 2PP first
  const classic = r.tcp.some((t) => t.party === 'ALP') && r.tcp.some((t) => isCoalition(t.party));
  const row = (key: string, party: string, personId: string | undefined, votes: number, pct: number, swing?: number) => (
    <tr key={key}>
      <td style={{ background: partyColor(g, party), padding: 0, width: 8 }} />
      <td><PartyL g={g} id={party} /></td>
      <td>{personId ? <PersonL g={g} id={personId} /> : <span className="muted">{party === 'OTH' ? 'Other candidates' : '—'}</span>}</td>
      <td className="r num">{votes.toLocaleString()}</td>
      <td className="r num">{pct.toFixed(2)}{est.has(party) ? '*' : ''}</td>
      <td className="r num">{sw(swing)}</td>
    </tr>
  );
  return (
    <div className="result-block">
      <div className="result-title">
        <L to={`election:${e.id}`}>{e.label}</L>: {SEAT_BY_ID[r.seatId].name}
      </div>
      <table className="wtable seat-result">
        <thead>
          <tr><th colSpan={2}>Party</th><th>Candidate</th><th className="r">Votes</th><th className="r">%</th><th className="r">±%</th></tr>
        </thead>
        <tbody>
          {r.candidates.map((c) => row(c.party, c.party, c.personId, c.votes, c.pct, primSwing(c.party, c.pct)))}
          <tr className="sum"><td colSpan={3} className="r">Total formal votes</td><td className="r num">{r.formal.toLocaleString()}</td><td className="r num">{(100 - r.informal).toFixed(2)}</td><td className="r num">{prev ? sw(prev.informal - r.informal) : ''}</td></tr>
          <tr className="sum"><td colSpan={3} className="r">Informal votes</td><td className="r num">{informalVotes.toLocaleString()}</td><td className="r num">{r.informal.toFixed(2)}</td><td className="r num">{prev ? sw(r.informal - prev.informal) : ''}</td></tr>
          <tr className="sum"><td colSpan={3} className="r">Turnout</td><td className="r num">{total.toLocaleString()}</td><td className="r num">{r.turnout.toFixed(2)}</td><td className="r num">{prev ? sw(r.turnout - prev.turnout) : ''}</td></tr>
          {!classic && !JUR.noTpp && !JUR.fptp && (
            <>
              <tr className="sub-head"><td colSpan={6}>Notional two-party-preferred count</td></tr>
              {tpp.map((t) => row('p' + t.party, t.party, t.personId, Math.round((t.pct / 100) * r.formal), t.pct, t.swing))}
            </>
          )}
          {!JUR.noTpp && !JUR.fptp && <tr className="sub-head"><td colSpan={6}>{classic ? 'Two-party-preferred result' : 'Two-candidate-preferred result'}</td></tr>}
          {!JUR.noTpp && !JUR.fptp && r.tcp.map((t) => row('t' + t.party, t.party, t.personId, t.votes, t.pct, tcpSwing(t.party, t.pct)))}
          <tr className="outcome">
            <td style={{ background: partyColor(g, r.winner), padding: 0 }} />
            <td colSpan={5}>
              {gain ? (
                <b className="gain-line">
                  <PartyL g={g} id={r.winner} /> gain from <PartyL g={g} id={r.prevHolder} />
                </b>
              ) : (
                <>
                  <b><PartyL g={g} id={r.winner} /></b> hold
                </>
              )}
            </td>
          </tr>
        </tbody>
      </table>
      {rounds.length > 1 && (
        <details className="prefs">
          <summary className="small">Distribution of preferences ({rounds.length - 1} exclusion{rounds.length === 2 ? '' : 's'})</summary>
          <div style={{ marginTop: 10 }}>
            <PrefList g={g} rounds={rounds} tcp={r.tcp} formal={r.formal} />
          </div>
        </details>
      )}
      {est.size > 0 && <p className="tiny muted">* Estimated split of the AEC's "other" primary vote; Labor, Coalition and two-party-preferred figures are official.</p>}
    </div>
  );
}

function SeatArticle({ g, id }: { g: GameState; id: string }) {
  if (JUR.id === 'nz') return <NzSeatArticle g={g} id={id} />;
  const d = SEAT_BY_ID[id];
  const s = g.seats[id];
  const member = g.people[s.memberId];
  const color = partyColor(g, s.holder);
  const records = g.elections.filter((e) => e.seats[id]);
  const last = lastFederal(g)!.seats[id];
  const held = heldSeat(g, id);
  const members: { e: ElectionRecord; r: SeatResult }[] = records.map((e) => ({ e, r: e.seats[id] }));
  const cls = d.cls === 'inner' ? 'inner metropolitan' : d.cls === 'outer' ? 'outer metropolitan' : d.cls;
  return (
    <div className="wiki-article">
      <h1 className="serif">{d.name}</h1>
      <div className="wiki-flow">
        <Infobox title={`${seatKind().one} of ${d.name}`} color={color} image={<WikiSeatMap g={g} id={id} />}>
          <Row k={stateWord()} v={<StateL st={d.state} />} />
          <Row k="Region" v={<RegionL r={d.region} />} />
          <Row k="Member" v={<PersonL g={g} id={s.memberId} />} />
          <Row k="Party" v={<PartyL g={g} id={s.holder} long />} />
          <Row k="Enrolment" v={d.enrolment.toLocaleString()} />
          <Row k="Turnout" v={last ? `${last.turnout.toFixed(1)}%` : undefined} />
          <Row k="Margin" v={held.margin !== undefined ? `${held.margin.toFixed(Math.abs(held.margin) < 0.5 ? 2 : 1)}% vs ${g.parties[held.vs ?? '']?.short ?? held.vs}${held.notional ? ' (notional)' : ''}` : undefined} />
          <Row k="Classification" v={cls[0].toUpperCase() + cls.slice(1)} />
        </Infobox>
        <p>
          <b>{d.name}</b> is an Australian electoral division in {STATE_NAMES[d.state]}, represented in the House of Representatives. The current member is <PersonL g={g} id={s.memberId} />{s.holder === 'IND' ? ', an independent' : <>{' '}of the <PartyL g={g} id={s.holder} long /></>}.
          {held.notional ? ' The redistribution made it notionally a seat of the ' + (g.parties[last?.winner ?? '']?.name ?? last?.winner) + '.' : ''}{held.margin !== undefined && held.margin < 3 ? ' It is one of the most marginal seats in the country.' : held.margin !== undefined && held.margin > 15 ? ' It is considered a safe seat.' : ''}
          {s.retiring ? ' The sitting member has announced they will retire at the next election.' : ''}
        </p>
        <h2 className="wh2">Demographics</h2>
        <p>
          The division has {d.enrolment.toLocaleString()} enrolled voters and is classified by the AEC as {cls}. In this game it has an estimated median age of {d.demo.medianAge}; about {d.demo.renters}% of households rent and {d.demo.bornOverseas}% of residents were born overseas.
        </p>
        <h2 className="wh2">Members</h2>
        <table className="wtable" style={{ maxWidth: 520 }}>
          <thead><tr><th>Election</th><th>Member</th><th>Party</th></tr></thead>
          <tbody>
            {members.map(({ e, r }) => (
              <tr key={e.id}>
                <td>{new Date(e.date).getFullYear()}{e.kind === 'by-election' ? ' (by-election)' : ''}</td>
                <td>{r.winnerId ? <PersonL g={g} id={r.winnerId} /> : <span className="muted">{e.real ? 'Notional result on the new boundaries' : '—'}</span>}</td>
                <td><span className="dot" style={{ background: partyColor(g, r.winner), marginRight: 6 }} /><PartyL g={g} id={r.winner} /></td>
              </tr>
            ))}
            {member && records[records.length - 1]?.seats[id]?.winnerId !== member.id && (
              <tr><td>Current</td><td><PersonL g={g} id={member.id} /></td><td><PartyL g={g} id={s.holder} /></td></tr>
            )}
          </tbody>
        </table>
        <h2 className="wh2">Electoral History</h2>
        {records
          .slice()
          .reverse()
          .map((e) => {
            const idx = g.elections.indexOf(e);
            const prev = g.elections.slice(0, idx).reverse().find((x) => x.seats[id]);
            const el = SEAT_BY_ID[id]?.electorate;
            if (JUR.hareClark && el && e.kind !== 'by-election') {
              const b = recordBallot(g, e, el);
              const pb = prev ? recordBallot(g, prev, el) : undefined;
              if (b) return <HcResultsTable key={e.id} g={g} ballot={b} prev={pb} title={`${e.label}: ${el}`} />;
            }
            return <ResultTable key={e.id} g={g} e={e} r={e.seats[id]} prev={prev?.seats[id]} prevE={prev && prev.kind !== 'by-election' ? prev : undefined} />;
          })}
        {(() => {
          const races = seasonsOf(g).filter((x) => x.done).flatMap((x) => x.races.filter((r) => r.seatId === id).map((r) => ({ x, r })));
          if (!races.length) return null;
          return (
            <>
              <h2 className="wh2">Pre-Selection Ballots</h2>
              {races.map(({ x, r }) => (
                <div key={r.id} className="wpres">
                  <p><b>{x.year} · {g.parties[r.party]?.short ?? r.party}:</b> {resultLine(g, r)}</p>
                  {r.cands.length > r.places && <PreselBox w={g} r={r} year={x.year} />}
                </div>
              ))}
            </>
          );
        })()}
        {(g.preselResults ?? []).some((r) => r.seatId === id) && (
          <>
            <h2 className="wh2">Preselection Ballots</h2>
            {(g.preselResults ?? []).filter((r) => r.seatId === id).map((r) => (
              <PreselTable key={r.id} g={g} r={r} />
            ))}
          </>
        )}
        <h2 className="wh2">Candidates at the Next Election</h2>
        <ul className="wlist">
          {Object.entries(s.candidates).map(([p, pid]) => (
            <li key={p}>
              <PersonL g={g} id={pid} /> (<PartyL g={g} id={p} />){pid === s.memberId ? ', sitting member' : ''}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- factions
function factionOf(g: GameState, key: string) {
  const [pid, fid] = key.split('.');
  const party = g.parties[pid];
  const f = party?.factions.find((x) => x.id === fid);
  return party && f ? { party, f } : undefined;
}

const NEWSPAPERS: Record<string, string> = { left: 'The Left Review', right: 'Centre Line', unaligned: 'Common Ground', moderate: 'The Moderate', conservative: 'Quadrant Weekly', centreRight: 'Forum', nationals: 'The Country Voice' };

function FactionArticle({ g, id }: { g: GameState; id: string }) {
  const { party, f } = factionOf(g, id)!;
  const color = partyColor(g, party.id);
  const shade = f.econ < party.econ - 1 ? 'darker' : f.econ > party.econ + 1 ? 'lighter' : 'party';
  const fColor = f.color ?? FACTION_COLOURS[f.name] ?? (shade === 'darker' ? mix(color, '#000000', 0.25) : shade === 'lighter' ? mix(color, '#ffffff', 0.3) : color);
  const org = g.partyOrg?.[party.id];
  const convenors = (org?.factionConvenors?.[f.id] ?? []).filter((x) => g.people[x]);
  const parlConvenor = org?.factionLeaders[f.id];
  const sameRoom = (p: string) => (party.id === 'LIB' || party.id === 'LNP' ? ['LIB', 'LNP'].includes(p) : p === party.id);
  const caucus = SEATS.map((d) => ({ d, m: g.people[g.seats[d.id].memberId] })).filter((x) => x.m && sameRoom(g.seats[x.d.id].holder));
  const mine = caucus.filter((x) => x.m.faction === f.id);
  const people = Object.values(g.people).filter((p) => p.party === party.id && p.faction === f.id && p.alive && !p.retired);
  const abbr = f.name.split(/\s+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join('');
  const own = partyFlagship(party);
  const ideo = FLAGSHIP.map((b) => ({ b, d: Math.hypot(b.econ * 8 - f.econ, b.social * 8 - f.social) - (own.includes(b.id) ? 3 : 0) })).sort((a, b) => a.d - b.d).slice(0, 2).map((x) => x.b.name);
  const tally: Record<string, number> = {};
  for (const p of people) for (const b of p.beliefs) if (!FLAGSHIP.some((x) => x.id === b.id)) tally[b.id] = (tally[b.id] ?? 0) + b.strength;
  const policies = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => BELIEFS.find((b) => b.id === k)?.name).filter(Boolean) as string[];
  const states = STATES.map((st) => ({ st, all: caucus.filter((x) => x.d.state === st).length, ours: mine.filter((x) => x.d.state === st).length })).filter((x) => x.all > 0);
  const BarRow = ({ k, n, of }: { k: ReactNode; n: number; of: number }) => (
    <tr>
      <th>{k}</th>
      <td>
        <div className="small">{n} / {of}</div>
        <div className="fac-bar"><i style={{ width: `${of ? (n / of) * 100 : 0}%`, background: fColor }} /></div>
      </td>
    </tr>
  );
  return (
    <div className="wiki-article">
      <h1 className="serif">{f.name}</h1>
      <div className="wiki-flow">
        <aside className="infobox fac-box" style={{ borderTopColor: fColor }}>
          <div className="fac-title" style={{ borderColor: fColor }}>{f.name}</div>
          <table>
            <tbody>
              <Row k="Abbreviation" v={abbr || f.name.slice(0, 3).toUpperCase()} />
              {f.parent && <Row k="Part of" v={<L to={`faction:${party.id}.${f.parent}`}>{party.factions.find((x) => x.id === f.parent)?.name}</L>} />}
              {party.factions.some((x) => x.parent === f.id) && <Row k="Sub-factions" v={<>{party.factions.filter((x) => x.parent === f.id).map((x) => <div key={x.id}><L to={`faction:${party.id}.${x.id}`}>{x.name}</L></div>)}</>} />}
              {f.founder && g.people[f.founder] && <Row k="Founded" v={<>{f.founded ? `${new Date(f.founded).getFullYear()}, by ` : 'By '}<PersonL g={g} id={f.founder} /></>} />}
              <Row k="National Convenors" v={convenors.length ? <>{convenors.map((c, i) => <div key={c}><PersonL g={g} id={c} />{i === convenors.length - 1 ? '' : ''}</div>)}</> : undefined} />
              <Row k="Parliamentary Convenor" v={parlConvenor && g.people[parlConvenor] ? <PersonL g={g} id={parlConvenor} /> : 'Vacant'} />
              <Row k="Newspaper" v={<i>{NEWSPAPERS[f.id] ?? `${f.name} Bulletin`}</i>} />
              <Row k="Ideology" v={<>{ideo.map((x) => <div key={x}>{x}</div>)}{policies.length > 0 && <><div className="tiny muted" style={{ marginTop: 4 }}>Policy focus:</div>{policies.map((x) => <div key={x} className="small">{x}</div>)}</>}</>} />
              <Row k="National affiliation" v={<PartyL g={g} id={party.id} long />} />
              <Row k="Colours" v={<span className="row" style={{ gap: 6 }}><span style={{ width: 16, height: 16, background: fColor, display: 'inline-block', border: '1px solid #0002' }} /> {f.color ?? FACTION_COLOURS[f.name] ? colorName(fColor) : shade === 'darker' ? `Dark ${colorName(color)}` : shade === 'lighter' ? `Light ${colorName(color)}` : colorName(color)}</span>} />
              <BarRow k="Seats in the House of Representatives" n={mine.length} of={SEATS.length} />
              <BarRow k="Federal Parliamentary Caucus" n={mine.length} of={caucus.length} />
              {states.map((x) => (
                <BarRow key={x.st} k={`${STATE_NAMES[x.st]} Members`} n={x.ours} of={x.all} />
              ))}
              <Row k="Members" v={`${people.length.toLocaleString()} politicians, candidates and officials`} />
            </tbody>
          </table>
        </aside>
        <p>
          The <b>{f.name}</b> is a faction of the <PartyL g={g} id={party.id} long />. It holds {mine.length} of the party's {caucus.length} seats in the House of Representatives
          {caucus.length ? ` (${Math.round((mine.length / caucus.length) * 100)}%)` : ''} and is estimated to command about {Math.round(f.share * 100)}% of the party room and branches.
          {' '}Its politics are broadly {ideo.join(' and ').toLowerCase()}{policies.length ? `, with members most often championing ${policies.slice(0, 2).join(' and ').toLowerCase()}` : ''}.
        </p>
        {parlConvenor && g.people[parlConvenor] && (
          <p>
            The faction's parliamentary convenor is <PersonL g={g} id={parlConvenor} />{convenors.length ? <>; its organisational wing is run by {convenors.map((c, i) => <span key={c}>{i > 0 ? ' and ' : ''}<PersonL g={g} id={c} /></span>)}</> : ''}.
          </p>
        )}
        <h2 className="wh2">Members of Parliament</h2>
        {mine.length === 0 ? (
          <p className="muted">The faction has no members in the House.</p>
        ) : (
          <table className="wtable" style={{ maxWidth: 620 }}>
            <thead><tr><th>Member</th><th>Seat</th><th>State</th><th>Position</th></tr></thead>
            <tbody>
              {mine.map(({ d, m }) => (
                <tr key={d.id}>
                  <td><PersonL g={g} id={m.id} /></td>
                  <td><SeatL id={d.id} /></td>
                  <td><StateL st={d.state} /></td>
                  <td className="small">{m.office ?? (m.id === parlConvenor ? 'Parliamentary convenor' : 'Backbencher')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <h2 className="wh2">Other Factions of the {party.short}</h2>
        <ul className="wlist">
          {party.factions.filter((x) => x.id !== f.id).map((x) => (
            <li key={x.id}><L to={`faction:${party.id}.${x.id}`}>{x.name}</L></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const m = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, '0')}`;
}
const NAMED: Record<string, string> = {
  '#ff0066': 'Pink', '#c00000': 'Dark Red', '#3a3a3a': 'Grey', '#0f9ed5': 'Sky Blue', '#0070c0': 'Ocean Blue', '#002060': 'Dark Blue',
  '#315d49': 'Dark Green', '#4d9373': 'Sage Green', '#4e5cb6': 'Periwinkle', '#8aba6f': 'Light Green', '#196b24': 'Forest Green', '#00b050': 'Green',
};
function colorName(hex: string) {
  if (NAMED[hex.toLowerCase()]) return NAMED[hex.toLowerCase()];
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
  if (r > 180 && gg < 90 && b < 90) return 'Red';
  if (b > 150 && r < 80) return 'Blue';
  if (gg > 120 && r < 80 && b < 120) return 'Green';
  if (r > 200 && gg > 120 && b < 80) return 'Orange';
  if (gg > 150 && b > 150 && r < 80) return 'Teal';
  return 'Party colour';
}

// ---------------------------------------------------------------- party
function PartyArticle({ g, id }: { g: GameState; id: string }) {
  const p = g.parties[id];
  const leaders = g.leaderHistory[id === 'LNP' ? 'LIB' : id] ?? [];
  const counts: Record<string, number> = {};
  for (const s of Object.values(g.seats)) counts[s.holder] = (counts[s.holder] ?? 0) + 1;
  const feds = g.elections.filter((e) => e.kind === 'federal');
  const bloc = id === 'ALP' ? 'ALP' : isCoalition(id) ? 'COAL' : id === 'GRN' ? 'GRN' : id === 'ONP' ? 'ONP' : id === 'IND' ? 'IND' : 'OTH';
  const senate = Object.values(g.senate).reduce((a, s) => a + (s[id] ?? 0), 0);
  return (
    <div className="wiki-article">
      <h1 className="serif">{p.name}</h1>
      <div className="wiki-flow">
        <Infobox title={p.name} color={p.color}>
          <Row k="Short name" v={p.short} />
          <Row k="Abbreviation" v={PARTY_ABBR[p.id] ?? p.short} />
          <Row k="Founded" v={p.founded} />
          <Row k="Leader" v={g.leaders[id] ? <PersonL g={g} id={g.leaders[id]} /> : undefined} />
          <Row k="Ideology" v={`${p.econ < -2 ? 'Left' : p.econ > 2 ? 'Right' : 'Centre'}-of-centre economics, ${p.social < -2 ? 'progressive' : p.social > 2 ? 'conservative' : 'moderate'} social policy`} />
          <Row k="House seats" v={`${counts[id] ?? 0} / ${SEATS.length}`} />
          {!JUR.unicameral && <Row k={`${JUR.upperShort ?? 'Senate'} seats`} v={`${senate} / ${JUR.upperTotal}`} />}
          <Row k="Colour" v={<span className="row" style={{ gap: 6 }}><span className="dot" style={{ background: p.color }} /> {p.color}</span>} />
        </Infobox>
        <p>
          The <b>{p.name}</b> {p.id === 'IND' ? 'is how Pollypedia groups candidates who run without a party.' : `is an Australian political party founded in ${p.founded}.`} {p.blurb}{p.defunct ? (p.mergedInto ? ` It has since merged into the ${g.parties[p.mergedInto]?.name ?? p.mergedInto}.` : ' It has since been deregistered.') : ''}
          {p.states ? ` It contests seats only in ${p.states.join(', ')}.` : ''}
        </p>
        {p.factions.length > 1 && (
          <>
            <h2 className="wh2">Factions</h2>
            <ul className="wlist">
              {p.factions.map((f) => (
                <li key={f.id} className="wfac" style={{ color: f.color ?? FACTION_COLOURS[f.name] }}>
                  <b><span className="sq" style={{ background: f.color ?? p.color }} /> <L to={`faction:${p.id}.${f.id}`}>{f.name}</L></b>: about {Math.round(f.share * 100)}% of the party room
                </li>
              ))}
            </ul>
          </>
        )}
        {leaders.length > 0 && (
          <>
            <h2 className="wh2">Leaders</h2>
            <table className="wtable" style={{ maxWidth: 560 }}>
              <thead><tr><th>#</th><th>Leader</th><th>From</th><th>To</th></tr></thead>
              <tbody>
                {leaders.map((l, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td><PersonL g={g} id={l.personId} /></td>
                    <td>{fmtDate(l.from, { month: 'short', year: 'numeric' })}</td>
                    <td>{l.to ? fmtDate(l.to, { month: 'short', year: 'numeric' }) : 'Incumbent'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        {(g.leadershipHistory ?? []).some((r) => r.party === (id === 'LNP' ? 'LIB' : id)) && (
          <>
            <h2 className="wh2">Leadership Elections</h2>
            <ul className="wlist">
              {(g.leadershipHistory ?? [])
                .filter((r) => r.party === (id === 'LNP' ? 'LIB' : id))
                .map((r) => (
                  <li key={r.id}>
                    <L to={`leadership:${r.id}`}>{leadershipTitle(g, r)}</L>
                    {r.winnerId ? <span className="muted"> · {fullName(g.people[r.winnerId])}</span> : <span className="muted"> · under way</span>}
                  </li>
                ))}
            </ul>
          </>
        )}
        <h2 className="wh2">Election Results</h2>
        <table className="wtable" style={{ maxWidth: 560 }}>
          <thead><tr><th>Election</th><th className="r">{JUR.mmp ? 'Party votes' : 'Votes'}</th><th className="r" data-noloc>{JUR.mmp ? 'Party vote' : 'Primary Vote'}</th>{JUR.mmp && <th className="r">Electorates</th>}{JUR.mmp && <th className="r">List</th>}{bloc === 'COAL' && !JUR.mmp && <th className="r">Coalition</th>}<th className="r">Seats</th></tr></thead>
          <tbody>
            {feds.map((e) => {
              // share of every formal vote cast in the country, not of the seats the party contested
              const t = partyTotals(e);
              const v = t.votes[id] ?? 0;
              return (
                <tr key={e.id}>
                  <td><L to={`election:${e.id}`}>{e.label}</L></td>
                  <td className="r num">{v ? Math.round(v).toLocaleString() : '—'}</td>
                  <td className="r num">{v ? `${((v / t.total) * 100).toFixed(2)}%` : '—'}</td>
                  {JUR.mmp && <td className="r num">{e.mmp?.electorates[id] ?? Object.entries(e.seats).filter(([sid, r]) => !sid.startsWith('list-') && r.winner === id).length}</td>}
                  {JUR.mmp && <td className="r num">{e.mmp?.list[id] ?? Object.entries(e.seats).filter(([sid, r]) => sid.startsWith('list-') && r.winner === id).length}</td>}
                  {bloc === 'COAL' && !JUR.mmp && <td className="r num">{e.primary.COAL !== undefined ? `${e.primary.COAL.toFixed(2)}%` : '—'}</td>}
                  <td className="r num">{e.partySeats[id] ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {JUR.mmp && (
          <p>
            <b>Party list:</b> <L to={`partylist:${id}`}>the {g.parties[id]?.short} list for the next election</L>, ranked and numbered.
          </p>
        )}
        <h2 className="wh2">Current Members of the House</h2>
        <div className="wiki-grid">
          {SEATS.filter((d) => g.seats[d.id].holder === id).map((d) => (
            <div key={d.id} className="small">
              <PersonL g={g} id={g.seats[d.id].memberId} /> <span className="muted">(<SeatL id={d.id} />)</span>
            </div>
          ))}
        </div>
        {!JUR.unicameral && (() => {
          const upper = Object.values(g.people)
            .filter((x) => x.senate && x.alive && !x.retired && (x.party === id || (id === 'LIB' && x.party === 'LNP')))
            .sort((a, b) => a.senate!.state.localeCompare(b.senate!.state) || a.last.localeCompare(b.last));
          if (!upper.length) return null;
          return (
            <>
              <h2 className="wh2">Current Members of the Senate</h2>
              <div className="wiki-grid">
                {upper.map((x) => (
                  <div key={x.id} className="small">
                    <PersonL g={g} id={x.id} /> <span className="muted">(<StateL st={x.senate!.state} />{x.senate!.cls === 'next' ? ', term ends next election' : ''})</span>
                  </div>
                ))}
              </div>
            </>
          );
        })()}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- election
function ElectionArticle({ g, e }: { g: GameState; e: ElectionRecord }) {
  const nav = useStore((s) => s.openWiki);
  const idx = g.elections.indexOf(e);
  const prev = g.elections.slice(0, idx).reverse().find((x) => x.kind === 'federal');
  if (e.kind === 'by-election') {
    const [id, r] = Object.entries(e.seats)[0];
    return (
      <div className="wiki-article">
        <h1 className="serif">{e.label}</h1>
        <p>
          A by-election for the {seatKind().one} of <SeatL id={id} /> was held on {fmtDate(e.date)}. <PersonL g={g} id={r.winnerId} /> won the seat for the <PartyL g={g} id={r.winner} long /> ({outcomeLine(g, r).toLowerCase()}).
        </p>
        <ResultTable g={g} e={e} r={r} />
      </div>
    );
  }
  const changed = Object.values(e.seats).filter((r) => r.winner !== r.prevHolder);
  // a state with one 'state' in the seat list is broken down by its regions instead (Brisbane North, the Gold Coast ...)
  const byRegion = JUR.state && STATES.length === 1;
  const regionOf = (d: (typeof SEATS)[number]) => d.region ?? d.state;
  const groups = byRegion ? [...new Set(SEATS.map(regionOf))] : STATES;
  const tpp = tppByState(g, e, prev, groups, byRegion ? regionOf : undefined);
  const sideName = (k: string) => (k === 'COAL' ? COAL_NAME[JUR.id] : k === 'ALP' ? 'Labor' : g.parties[k]?.short ?? k);
  const sideColor = (k: string) => partyColor(g, k === 'COAL' ? coalParty(JUR.id) : k);
  const alp = e.partySeats.ALP ?? 0;
  const coal = coalitionSeats(e.partySeats);
  const govName = e.government === 'ALP' ? 'Labor' : e.government ? COAL_NAME[JUR.id] : undefined;
  const prevGov = prev?.government ?? (e.real ? 'ALP' : undefined);
  const tppSwing = prev ? e.tpp - prev.tpp : e.real ? (JUR.state ? BASE_TPP_SWING[e.id] ?? BASE_TPP_SWING[JUR.id] : e.id === 'fed-2022' ? undefined : 3.09) : undefined;
  return (
    <div className="wiki-article">
      <h1 className="serif">{e.label}</h1>
      <div className="wiki-flow">
        <ElectionInfobox g={g} e={e} prev={prev} />
        <p>
          {JUR.mmp ? (
            <MmpIntro g={g} e={e} prev={prev} />
          ) : (
          <>
          The <b>{e.label}</b> was held on {fmtDate(e.date)} to elect all {SEATS.length} members of the House of Representatives{e.senate || e.real ? ` and ${JUR.upperVacancies} of the ${JUR.upperTotal} senators` : ''}.
          {' '}{JUR.noTpp ? <WinnersSentence g={g} e={e} /> : <>Labor won {alp} seats and the Liberal–National Coalition {coal}, with {SEATS.length - alp - coal} going to the crossbench. Labor's two-party-preferred vote was {e.tpp.toFixed(2)}%{tppSwing !== undefined ? `, a swing of ${Math.abs(tppSwing).toFixed(2)} points ${tppSwing >= 0 ? 'to' : 'against'} Labor` : ''}.</>}
          {e.real ? (e.id === 'wa-2021' || e.id === 'sa-2022' ? ` District results are notional: the ${e.id === 'wa-2021' ? '2025' : '2026'} result swung back to the ${e.id === 'wa-2021' ? '2021' : '2022'} statewide vote on the new boundaries, each district held by the party that held its area at the start of 2025 (after the by-elections and defections of the term). Statewide figures are as the voters returned them. The people in this world are fictional characters.` : e.id === 'fed-2022' ? ' Results are the 2022 result recalculated on the boundaries used in 2025 (the AEC notional result, from the swings it published for 2025): Labor 52.1% of the two-party vote. The people in this world are fictional characters.' : ' Vote and seat figures for this election are the official AEC results; the people in this world are fictional characters.') : ''}
          </>
          )}
        </p>
        <h2 className="wh2">Results</h2>
        <h3 className="wh3">House of Representatives</h3>
        <Hemicycle g={g} counts={e.partySeats} width={340} />
        <PartyResultsTable g={g} e={e} prev={prev} />
        <h3 className="wh3">Results by {seatKind().one}</h3>
        <WikiResultsMap g={g} e={e} />
        {!JUR.mmp && !JUR.noTpp && (
        <>
        <h2 className="wh2">Two-Party-Preferred by {JUR.state ? 'Region' : 'State and Territory'}</h2>
        {!(tpp.pair[0] === 'ALP' && tpp.pair[1] === 'COAL') && (
          <p className="small">{sideName(tpp.pair[1])} finished ahead of {tpp.pair.includes('COAL') ? 'Labor' : COAL_NAME[JUR.id]} on seats and votes, so the two-party count is {sideName(tpp.pair[0])} against {sideName(tpp.pair[1])}.</p>
        )}
        <table className="wtable tpp-table" style={{ maxWidth: 520 }}>
          <thead>
            <tr>
              <th>{JUR.state ? 'Region' : 'State'}</th>
              {tpp.pair.map((k) => (
                <th key={k} className="r" style={{ borderTop: `4px solid ${sideColor(k)}` }}>
                  <button className="wlink" data-page={`party:${k === 'COAL' ? coalParty(JUR.id) : k}`} onClick={() => nav(`party:${k === 'COAL' ? coalParty(JUR.id) : k}`)}>{sideName(k)}</button>
                </th>
              ))}
              <th className="r">Swing</th>
            </tr>
          </thead>
          <tbody>
            {[...tpp.rows, tpp.total].map((r) => {
              const lead = r.a >= 50 ? 0 : 1;
              return (
                <tr key={r.key} className={r.key === 'total' ? 'total' : ''}>
                  <td>{r.key === 'total' ? (JUR.state && !JUR.nation ? (JUR.id === 'act' || JUR.id === 'nt' ? 'Territory-wide' : 'Statewide') : JUR.id === 'caprov' ? 'Province-wide' : 'National') : byRegion ? r.key : STATE_NAMES[r.key] ?? r.key}</td>
                  {[r.a, 100 - r.a].map((v, i) => (
                    <td key={i} className="r num">{i === lead ? <b>{v.toFixed(1)}%</b> : `${v.toFixed(1)}%`}</td>
                  ))}
                  <td className="r num">
                    {r.swing === undefined ? '—' : (
                      <span className={r.swing > 0 ? 'up' : r.swing < 0 ? 'down' : ''} style={{ color: r.swing > 0 ? sideColor(tpp.pair[0]) : r.swing < 0 ? sideColor(tpp.pair[1]) : undefined }}>
                        {r.swing === 0 ? '0.0' : Math.abs(r.swing).toFixed(1)}
                        <span className="tiny muted"> {r.swing > 0 ? `to ${sideName(tpp.pair[0])}` : r.swing < 0 ? `to ${sideName(tpp.pair[1])}` : ''}</span>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </>
        )}
        {!!JUR.hareClark && <HcElectionResults g={g} e={e} prev={prev} />}
        {changed.length > 0 && (
          <>
            <h2 className="wh2">Seats Changing Hands</h2>
            <ul className="wlist cols2">
              {changed.map((r) => (
                <li key={r.seatId}>
                  <SeatL id={r.seatId} />: {r.winner !== r.prevHolder ? <b>{outcomeLine(g, r)}</b> : outcomeLine(g, r)}
                </li>
              ))}
            </ul>
          </>
        )}
        {e.senate && (
          <>
            <h2 className="wh2">Senate</h2>
            <p className="small">Half-Senate election: six senators for each state and two for each territory, counted by single transferable vote with a Droop quota.</p>
            <table className="wtable">
              <thead><tr><th>State</th><th>Elected (in Order)</th><th className="r">Quota</th></tr></thead>
              <tbody>
                {STATES.map((st) => (
                  <tr key={st}>
                    <td>{st}</td>
                    <td>
                      {e.senate!.states[st].elected.map((x, i) => (
                        <span key={i}>
                          {i ? ', ' : ''}
                          {x.personId && g.people[x.personId] ? <PersonL g={g} id={x.personId} /> : null}
                          {x.personId && g.people[x.personId] ? ` (${g.parties[x.party]?.short ?? x.party})` : g.parties[x.party]?.short ?? x.party}
                        </span>
                      ))}
                    </td>
                    <td className="r num">{e.senate!.states[st].quota.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="small">
              New Senate: {Object.entries(e.senate.composition).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${g.parties[p]?.short ?? p} ${n}`).join(' · ')}.
            </p>
            <p className="tiny muted">Continuing senators for the first in-game election are estimated as half of each state's 2025–28 delegation.</p>
          </>
        )}
      </div>
    </div>
  );
}

/** The opening of a New Zealand election article: seats by party, the party vote and who formed the government. */
function MmpIntro({ g, e, prev }: { g: GameState; e: ElectionRecord; prev?: ElectionRecord }) {
  const n = Object.values(e.partySeats).reduce((a, b) => a + b, 0);
  const order = Object.entries(e.partySeats).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const pv = (p: string) => (e.primary as Record<string, number>)[p === 'LIB' ? 'COAL' : p];
  const over = e.mmp?.overhang ?? Math.max(0, n - 120);
  const under = Object.entries(e.primary as Record<string, number>).filter(([p, v]) => v >= 1 && v < 5 && p !== 'OTH' && p !== 'IND' && !(e.partySeats[p === 'COAL' ? 'LIB' : p] ?? 0));
  const gov = e.government ? (e.government === 'ALP' ? 'Labour' : g.parties[e.government]?.short ?? 'National') : undefined;
  return (
    <>
      The <b>{e.label}</b> was held on {fmtDate(e.date)} to elect the {n} members of the House of Representatives: {SEATS.filter((d) => !d.list).length} from electorates, won first past the post, and the rest from party lists, so that each party's share of the House matches its share of the party vote.
      {' '}
      {order.map(([p, v], i) => (
        <span key={p}>
          {i === 0 ? '' : i === order.length - 1 ? ' and ' : ', '}
          <PartyL g={g} id={p} /> won {v}
          {pv(p) !== undefined ? ` (${pv(p).toFixed(2)}%)` : ''}
        </span>
      ))}
      .{over ? ` An overhang of ${over} seat${over === 1 ? '' : 's'} took the House to ${n}.` : ''}
      {under.length ? ` ${under.map(([p, v]) => `${g.parties[p === 'COAL' ? 'LIB' : p]?.short ?? p} (${v.toFixed(2)}%)`).join(' and ')} fell short of the 5% threshold and won no electorate, so ${under.length === 1 ? 'it' : 'they'} won no seats.` : ''}
      {gov ? ` ${gov} formed ${e.partners?.length ? `a ${e.govType === 'minority' ? 'minority ' : ''}coalition government with ${e.partners.map((p) => (p === 'ONP' && JUR.id === 'nz' ? 'New Zealand First' : g.parties[p]?.short ?? p)).join(' and ')}` : `the government${e.govType === 'minority' ? ' as a minority' : ''}`}.` : ''}
      {e.real ? ' Vote and seat figures are the Electoral Commission\'s official results; the people in this world are fictional characters.' : ''}
      {prev ? '' : ''}
    </>
  );
}

function BillArticle({ g, id }: { g: GameState; id: string }) {
  const b = g.bills.find((x) => x.id === id)!;
  return (
    <div className="wiki-article">
      <h1 className="serif">{b.title}</h1>
      <p>
        The <b>{b.title}</b> is {b.playerBill ? "a bill" : 'legislation'} introduced on {fmtDate(b.introduced)} by <PersonL g={g} id={b.sponsorId} />. {b.purpose}
      </p>
      <h2 className="wh2">Passage</h2>
      <ul className="wlist">
        {b.history.map((h, i) => (
          <li key={i}><span className="muted tiny">{fmtDate(h.date)}</span> {h.text}</li>
        ))}
      </ul>
    </div>
  );
}

function ListArticle({ g, id }: { g: GameState; id: string }) {
  if (id.startsWith('state:') || id.startsWith('region:')) {
    const isState = id.startsWith('state:');
    const key = id.slice(isState ? 6 : 7);
    const seats = SEATS.filter((d) => (isState ? d.state === key : d.region === key));
    const name = isState ? STATE_NAMES[key] ?? key : key;
    const upper = isState ? Object.values(g.people).filter((x) => x.senate && x.alive && !x.retired && x.senate.state === key) : [];
    const counts: Record<string, number> = {};
    for (const d of seats) counts[g.seats[d.id].holder] = (counts[g.seats[d.id].holder] ?? 0) + 1;
    const regions = isState ? [...new Set(seats.map((d) => d.region).filter(Boolean))] : [];
    const states = !isState ? [...new Set(seats.map((d) => d.state))] : [];
    return (
      <div className="wiki-article">
        <h1 className="serif">{name}</h1>
        <p>
          <b>{name}</b> {JUR.canada ? (isState ? (JUR.id === 'caprov' ? 'is the province' : 'is a province or territory of Canada') : `is a region of ${JUR.name}`) : JUR.presidential ? (isState ? 'is a state of the United States' : 'is a region') : JUR.nation ? (isState ? 'is one of New Zealand’s electorate groupings' : 'is a region of New Zealand') : isState ? (JUR.vic ? 'is one of the eight Legislative Council regions of Victoria' : `is ${JUR.state ? 'the state' : 'a state or territory of Australia'}`) : 'is a region'} with {seats.length} {JUR.canada ? 'ridings' : JUR.nation ? 'electorates' : `electoral ${JUR.state ? 'districts' : 'divisions'}`}
          {states.length ? <> in <StateL st={states[0]} /></> : null}.{' '}
          {Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([p, n], i) => <span key={p}>{i ? ', ' : 'Held: '}<PartyL g={g} id={p} /> {n}</span>)}.
        </p>
        {regions.length > 1 && <p className="small">Regions: {regions.map((r, i) => <span key={r}>{i ? ' · ' : ''}<RegionL r={r} /></span>)}</p>}
        <table className="wtable">
          <thead><tr><th>{seatKind().one}</th><th>Member</th><th>Party</th><th className="r">Margin</th></tr></thead>
          <tbody>
            {seats.map((d) => {
              const h = heldSeat(g, d.id);
              return (
                <tr key={d.id}>
                  <td><SeatL id={d.id} /></td>
                  <td><PersonL g={g} id={g.seats[d.id].memberId} /></td>
                  <td><span className="sq" style={{ background: partyColor(g, g.seats[d.id].holder) }} /> <PartyL g={g} id={g.seats[d.id].holder} /></td>
                  <td className="r num">{h.margin !== undefined ? `${h.margin.toFixed(1)}%` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {upper.length > 0 && (
          <>
            <h2 className="wh2">Members of the Senate for {name}</h2>
            <table className="wtable">
              <thead><tr><th>Member</th><th>Party</th><th>Term</th></tr></thead>
              <tbody>
                {upper.map((x) => (
                  <tr key={x.id}>
                    <td><PersonL g={g} id={x.id} /></td>
                    <td><span className="sq" style={{ background: partyColor(g, x.party) }} /> <PartyL g={g} id={x.party} /></td>
                    <td className="small">{x.senate!.cls === 'next' ? 'Ends at the next election' : 'Continuing'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    );
  }
  if (id === 'seats' && JUR.id === 'nz')
    return (
      <div className="wiki-article">
        <h1 className="serif">Electorates</h1>
        <p>New Zealand has {SEATS.filter((d) => !d.list).length} electorates: {SEATS.filter((d) => !d.list && !d.maori).length} general electorates and {SEATS.filter((d) => d.maori).length} Māori electorates, each electing one MP first past the post. The rest of the House are list MPs (<L to="list:lists">see the party lists</L>).</p>
        {nzRegions().map((r) => (
          <div key={r}>
            <h2 className="wh2"><RegionL r={r} /></h2>
            <div className="wiki-grid">
              {SEATS.filter((d) => !d.list && d.region === r).sort((a, b) => a.name.localeCompare(b.name)).map((d) => (
                <div key={d.id} className="small row" style={{ gap: 6 }}>
                  <span className="dot" style={{ background: partyColor(g, g.seats[d.id].holder), width: 8, height: 8 }} /> <SeatL id={d.id} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  if (id === 'seats')
    return (
      <div className="wiki-article">
        <h1 className="serif">Electoral Divisions</h1>
        {STATES.map((st) => (
          <div key={st}>
            <h2 className="wh2">{STATE_NAMES[st]}</h2>
            <div className="wiki-grid">
              {SEATS.filter((d) => d.state === st).map((d) => (
                <div key={d.id} className="small row" style={{ gap: 6 }}>
                  <span className="dot" style={{ background: partyColor(g, g.seats[d.id].holder), width: 8, height: 8 }} /> <SeatL id={d.id} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  if (id === 'people')
    return (
      <div className="wiki-article">
        <h1 className="serif">Members of the House of Representatives</h1>
        <table className="wtable">
          <thead><tr><th>Member</th><th>Seat</th><th>Party</th><th>Office</th></tr></thead>
          <tbody>
            {SEATS.map((d) => (
              <tr key={d.id}>
                <td><PersonL g={g} id={g.seats[d.id].memberId} /></td>
                <td><SeatL id={d.id} /></td>
                <td>{g.parties[g.seats[d.id].holder]?.short}</td>
                <td className="small">{g.people[g.seats[d.id].memberId]?.office ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!JUR.unicameral && (
          <>
            <h2 className="wh2">Members of the Senate</h2>
            <table className="wtable">
              <thead><tr><th>Member</th><th>{stateWord()}</th><th>Party</th><th>Office</th></tr></thead>
              <tbody>
                {Object.values(g.people)
                  .filter((x) => x.senate && x.alive && !x.retired)
                  .sort((a, b) => a.senate!.state.localeCompare(b.senate!.state) || a.last.localeCompare(b.last))
                  .map((x) => (
                    <tr key={x.id}>
                      <td><PersonL g={g} id={x.id} /></td>
                      <td><StateL st={x.senate!.state} /></td>
                      <td>{g.parties[x.party]?.short ?? x.party}</td>
                      <td className="small">{x.office ?? ''}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    );
  if (id === 'elections')
    return (
      <div className="wiki-article">
        <h1 className="serif">Elections</h1>
        <ul className="wlist">
          {g.elections.map((e) => (
            <li key={e.id}><L to={`election:${e.id}`}>{e.label}</L> ({fmtDate(e.date)})</li>
          ))}
        </ul>
      </div>
    );
  if (id === 'parliament') {
    const gov = g.government;
    const senate: Record<string, number> = {};
    for (const s of Object.values(g.senate)) for (const [p, n] of Object.entries(s)) senate[p] = (senate[p] ?? 0) + n;
    const counts: Record<string, number> = {};
    for (const s of Object.values(g.seats)) counts[s.holder] = (counts[s.holder] ?? 0) + 1;
    return (
      <div className="wiki-article">
        <h1 className="serif">Current Parliament</h1>
        <p>{gov.bloc === 'labor' ? 'Labor' : 'Coalition'} {gov.type} government since {fmtDate(gov.since)}. Prime Minister: <PersonL g={g} id={gov.pmId} />. Leader of the Opposition: <PersonL g={g} id={gov.oppLeaderId} />.</p>
        {gov.confidence.length > 0 && <p>Confidence and supply: {gov.confidence.map((c, i) => <span key={c}>{i > 0 && ', '}<PersonL g={g} id={c} /></span>)}.</p>}
        <Hemicycle g={g} counts={counts} width={320} />
        <CompositionTable g={g} house={counts} senate={senate} />
        <h2 className="wh2">Ministry</h2>
        <table className="wtable">
          <tbody>
            <tr><td><b>Prime Minister</b></td><td><b><PersonL g={g} id={gov.pmId} /></b></td></tr>
            {g.people[gov.deputyId] && <tr><td><b>Deputy Prime Minister</b></td><td><PersonL g={g} id={gov.deputyId} /></td></tr>}
            {gov.ministry.filter((m) => m.personId !== gov.pmId && m.personId !== gov.deputyId).map((m) => <tr key={m.role}><td>{roleTitle(m.role, false)}</td><td><PersonL g={g} id={m.personId} /></td></tr>)}
          </tbody>
        </table>
        <p className="small"><L to="list:cabinet">Full cabinet with parties, factions and seats</L></p>
        <h2 className="wh2">Shadow Ministry</h2>
        <table className="wtable">
          <tbody>
            <tr><td><b>Leader of the Opposition</b></td><td><b><PersonL g={g} id={gov.oppLeaderId} /></b></td></tr>
            {(() => {
              const d = Object.values(g.people).find((x) => x.office === 'Deputy Leader of the Opposition');
              return d ? <tr><td><b>Deputy Leader of the Opposition</b></td><td><PersonL g={g} id={d.id} /></td></tr> : null;
            })()}
            {gov.shadow.filter((m) => m.personId !== gov.oppLeaderId).map((m) => <tr key={m.role}><td>{roleTitle(m.role, true)}</td><td><PersonL g={g} id={m.personId} /></td></tr>)}
          </tbody>
        </table>
        <p className="small"><L to="list:shadow">Full shadow cabinet with parties, factions and seats</L></p>
      </div>
    );
  }
  if (id === 'events')
    return (
      <div className="wiki-article">
        <h1 className="serif">Timeline</h1>
        <ul className="wlist">
          {g.log.map((e) => (
            <li key={e.id}><span className="muted tiny">{fmtDate(e.date)}</span> {linkify(g, e.text, e.people, e.seats)}</li>
          ))}
        </ul>
      </div>
    );
  return null;
}

// ---------------------------------------------------------------- offices, ministries and leadership elections
function yearsBetween(a: string, b?: string) {
  const d = (new Date(b ?? Date.now()).getTime() - new Date(a).getTime()) / (365.25 * 864e5);
  const y = Math.floor(d);
  const days = Math.round((d - y) * 365.25);
  return `${y ? `${y} year${y === 1 ? '' : 's'}, ` : ''}${days} day${days === 1 ? '' : 's'}`;
}

function OfficeArticle({ g, kind }: { g: GameState; kind: 'pm' | 'opp' }) {
  const list = (kind === 'pm' ? g.officeHistory?.pm : g.officeHistory?.opp) ?? [];
  const curId = kind === 'pm' ? g.government.pmId : g.government.oppLeaderId;
  const cur = g.people[curId];
  const name = kind === 'pm' ? 'Prime Minister of Australia' : 'Leader of the Opposition';
  const color = cur ? partyColor(g, cur.party) : '#666';
  const since = list[list.length - 1]?.from;
  return (
    <div className="wiki-article">
      <h1 className="serif">{name}</h1>
      <div className="wiki-flow">
        <Infobox title={name} color={color} image={cur && <Avatar spec={cur.avatar} party={color} size={150} rounded={6} />}>
          <Row k="Incumbent" v={<PersonL g={g} id={curId} />} />
          <Row k="Since" v={since ? fmtDate(since) : undefined} />
          <Row k="Party" v={cur ? <PartyL g={g} id={cur.party} long /> : undefined} />
          <Row k={kind === 'pm' ? 'Government' : 'Shadow ministry'} v={<L to={kind === 'pm' ? 'list:cabinet' : 'list:shadow'}>{kind === 'pm' ? 'Cabinet' : 'Shadow Cabinet'}</L>} />
          <Row k="Appointed by" v={kind === 'pm' ? 'Governor-General' : 'The largest non-government party'} />
        </Infobox>
        <p>
          The <b>{name.toLowerCase().replace('australia', 'Australia')}</b> {kind === 'pm' ? 'is the head of the Australian Government, commissioned by the Governor-General as the leader of the party or coalition with the confidence of the House of Representatives.' : 'leads the largest party not in government and heads the Shadow Cabinet, the alternative government.'} The current {kind === 'pm' ? 'Prime Minister' : 'Leader of the Opposition'} is <PersonL g={g} id={curId} />.
        </p>
        <h2 className="wh2">List</h2>
        <table className="wtable">
          <thead>
            <tr>
              <th>No.</th>
              <th>Portrait</th>
              <th>Name</th>
              <th>Party</th>
              <th>Term Start</th>
              <th>Term End</th>
              <th>Time in Office</th>
              {kind === 'pm' && <th className="r">Elections Won</th>}
            </tr>
          </thead>
          <tbody>
            {list.map((e, i) => {
              const p = g.people[e.personId];
              const c = partyColor(g, e.party);
              const won = g.elections.filter((x) => x.kind === 'federal' && x.pmId === e.personId && new Date(x.date) >= new Date(e.from) && (!e.to || new Date(x.date) <= new Date(e.to))).length;
              return (
                <tr key={i}>
                  <td style={{ borderLeft: `5px solid ${c}` }}>{i + 1}</td>
                  <td>{p && <Avatar spec={p.avatar} party={c} size={40} rounded="circle" />}</td>
                  <td><b><PersonL g={g} id={e.personId} /></b>{p?.seatId ? <div className="tiny muted">MP for <SeatL id={p.seatId} /></div> : null}</td>
                  <td><PartyL g={g} id={e.party} /></td>
                  <td>{fmtDate(e.from)}</td>
                  <td>{e.to ? fmtDate(e.to) : 'Incumbent'}</td>
                  <td className="small">{yearsBetween(e.from, e.to ?? g.date)}</td>
                  {kind === 'pm' && <td className="r num">{won}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="tiny muted">The list starts with the office holder when this game began.</p>
      </div>
    </div>
  );
}

function roleTitle(role: string, shadow: boolean) {
  const base = role === 'Treasury' ? 'Treasurer' : role === 'Attorney-General' ? 'Attorney-General' : `Minister for ${role}`;
  return shadow ? `Shadow ${base}` : base;
}

function MinistryArticle({ g, shadow }: { g: GameState; shadow: boolean }) {
  const gov = g.government;
  const leaderId = shadow ? gov.oppLeaderId : gov.pmId;
  const leader = g.people[leaderId];
  const list = shadow ? gov.shadow : gov.ministry;
  const color = leader ? partyColor(g, leader.party) : '#666';
  const name = shadow ? `Shadow Cabinet of ${fullName(leader)}` : `${leader?.last ?? ''} Ministry`;
  const deputy = shadow ? Object.values(g.people).find((p) => p.office === 'Deputy Leader of the Opposition') : g.people[gov.deputyId];
  const formed = (shadow ? g.officeHistory?.opp : g.officeHistory?.pm)?.slice(-1)[0]?.from;
  const factionName = (p: { party: string; faction: string }) => <FactionL g={g} p={p} />;
  const filled = list.filter((m) => g.people[m.personId]);
  const byParty: Record<string, number> = {};
  for (const m of filled) byParty[g.people[m.personId].party] = (byParty[g.people[m.personId].party] ?? 0) + 1;
  return (
    <div className="wiki-article">
      <h1 className="serif">{name}</h1>
      <div className="wiki-flow">
        <Infobox title={name} color={color} image={leader && <Avatar spec={leader.avatar} party={color} size={150} rounded={6} />}>
          <Row k={shadow ? 'Leader of the Opposition' : 'Prime Minister'} v={<PersonL g={g} id={leaderId} />} />
          <Row k={shadow ? 'Deputy' : 'Deputy Prime Minister'} v={deputy ? <PersonL g={g} id={deputy.id} /> : undefined} />
          <Row k="Date formed" v={formed ? fmtDate(formed) : undefined} />
          <Row k={shadow ? 'Opposition' : 'Government'} v={shadow ? (gov.bloc === 'labor' ? 'Liberal–National Coalition' : 'Labor') : `${gov.bloc === 'labor' ? 'Labor' : 'Coalition'} ${gov.type}`} />
          <Row k="Members" v={`${filled.length + (leader && !filled.some((m) => m.personId === leader.id) ? 1 : 0)}`} />
          <Row k="Parties" v={Object.entries({ ...byParty, ...(leader && !filled.some((m) => m.personId === leader.id) ? { [leader.party]: (byParty[leader.party] ?? 0) + 1 } : {}) }).map(([p, n]) => `${g.parties[p]?.short ?? p} (${n})`).join(', ')} />
          <Row k={shadow ? 'Government' : 'Opposition'} v={<L to={shadow ? 'list:cabinet' : 'list:shadow'}>{shadow ? 'Cabinet' : 'Shadow Cabinet'}</L>} />
        </Infobox>
        <p>
          {shadow ? (
            <>The <b>Shadow Cabinet</b> is the senior team of the Opposition, led by <PersonL g={g} id={leaderId} />. Each shadow minister follows a government portfolio and leads the Opposition's attack and policy in that area.</>
          ) : (
            <>The <b>{name}</b> is the current ministry of the Government of Australia, led by Prime Minister <PersonL g={g} id={leaderId} />. It is a {gov.bloc === 'labor' ? 'Labor' : 'Coalition'} {gov.type} government.</>
          )}
        </p>
        <h2 className="wh2">{shadow ? 'Shadow ministers' : 'Cabinet'}</h2>
        <table className="wtable">
          <thead>
            <tr>
              <th>Portfolio</th>
              <th>{shadow ? 'Shadow minister' : 'Minister'}</th>
              <th>Party</th>
              <th>Faction</th>
              <th>Seat</th>
            </tr>
          </thead>
          <tbody>
            {leader && (
              <tr>
                <td style={{ borderLeft: `5px solid ${color}` }}><b>{shadow ? 'Leader of the Opposition' : 'Prime Minister'}</b></td>
                <td><b><PersonL g={g} id={leader.id} /></b></td>
                <td><PartyL g={g} id={leader.party} /></td>
                <td>{factionName(leader)}</td>
                <td><SeatOrUpper p={leader} /></td>
              </tr>
            )}
            {deputy && !list.some((m) => m.personId === deputy.id) && (
              <tr>
                <td style={{ borderLeft: `5px solid ${partyColor(g, deputy.party)}` }}><b>{shadow ? 'Deputy Leader of the Opposition' : 'Deputy Prime Minister'}</b></td>
                <td><PersonL g={g} id={deputy.id} /></td>
                <td><PartyL g={g} id={deputy.party} /></td>
                <td>{factionName(deputy)}</td>
                <td><SeatOrUpper p={deputy} /></td>
              </tr>
            )}
            {list.filter((m) => m.personId !== leaderId).map((m) => {
              const p = g.people[m.personId];
              return (
                <tr key={m.role}>
                  <td style={{ borderLeft: `5px solid ${p ? partyColor(g, p.party) : 'var(--line)'}` }}>{roleTitle(m.role, shadow)}</td>
                  <td>{p ? <PersonL g={g} id={p.id} /> : <span className="muted">Vacant</span>}{p?.isPlayer ? ' (you)' : ''}</td>
                  <td>{p ? <PartyL g={g} id={p.party} /> : ''}</td>
                  <td>{p ? factionName(p) : ''}</td>
                  <td><SeatOrUpper p={p} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function leadershipTitle(g: GameState, r: LeadershipRecord) {
  const year = new Date(r.date).getFullYear();
  const party = g.parties[r.party]?.name ?? r.party;
  const sameYear = (g.leadershipHistory ?? []).filter((x) => x.party === r.party && new Date(x.date).getFullYear() === year);
  const n = sameYear.length > 1 ? ` (${['first', 'second', 'third', 'fourth', 'fifth'][sameYear.indexOf(r)] ?? sameYear.indexOf(r) + 1})` : '';
  return `${year} ${party} leadership ${r.kind === 'spill' ? 'spill' : 'election'}${n}`;
}

function LeadershipList({ g }: { g: GameState }) {
  const all = [...(g.leadershipHistory ?? [])].reverse();
  return (
    <div className="wiki-article">
      <h1 className="serif">Leadership Elections and Spills</h1>
      <p>Leadership spills, ballots and elections in Australian federal parties since this game began.</p>
      {all.length === 0 ? (
        <p className="muted">None yet.</p>
      ) : (
        <table className="wtable">
          <thead><tr><th>Date</th><th>Party</th><th>Contest</th><th>Outcome</th></tr></thead>
          <tbody>
            {all.map((r) => (
              <tr key={r.id}>
                <td>{fmtDate(r.date, { month: 'short', year: 'numeric' })}</td>
                <td style={{ borderLeft: `5px solid ${partyColor(g, r.party)}` }}><PartyL g={g} id={r.party} /></td>
                <td><L to={`leadership:${r.id}`}>{leadershipTitle(g, r)}</L></td>
                <td>{r.winnerId ? <>{r.winnerId === r.previousId ? 'Retained by ' : 'Won by '}<PersonL g={g} id={r.winnerId} /></> : <i>Under way</i>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function LeadershipArticle({ g, r }: { g: GameState; r: LeadershipRecord }) {
  const color = partyColor(g, r.party);
  const title = leadershipTitle(g, r);
  const winner = r.winnerId ? g.people[r.winnerId] : undefined;
  const prev = r.previousId ? g.people[r.previousId] : undefined;
  const stages = [...new Set((r.rounds ?? []).map((x) => x.stage))];
  const same = (g.leadershipHistory ?? []).filter((x) => x.party === r.party);
  const idx = same.indexOf(r);
  const before = same[idx - 1];
  const after = same[idx + 1];
  const factionName = (p?: Person) => <FactionL g={g} p={p} />;
  // final contenders, in result order
  const finalRound = (r.rounds ?? []).filter((x) => x.stage === (stages.includes('Caucus') ? 'Caucus' : stages[stages.length - 1])).slice(-1)[0];
  const order: string[] = r.members ? r.members.map((m) => m.id) : finalRound ? finalRound.tallies.map((t) => t.id) : r.winnerId ? [r.winnerId, ...r.candidates.filter((x) => x !== r.winnerId)] : r.candidates;
  const cols = order.slice(0, 3);
  const caucusTot = finalRound ? finalRound.tallies.reduce((a, t) => a + t.votes, 0) || 1 : 1;
  const caucusOf = (id: string) => finalRound?.tallies.find((t) => t.id === id)?.votes;
  const memTot = r.memberVotes ? Object.values(r.memberVotes).reduce((a, b) => a + b, 0) : 0;
  const pctOf = (id: string) => (r.members ? r.members.find((m) => m.id === id)?.total : caucusOf(id) !== undefined ? ((caucusOf(id)! / caucusTot) * 100) : undefined);
  const best = (vals: (number | undefined)[]) => Math.max(...vals.map((v) => v ?? -1));
  const pcts = cols.map(pctOf);
  const cau = cols.map(caucusOf);
  const mem = cols.map((id) => r.memberVotes?.[id]);
  const B = ({ on, children }: { on: boolean; children: ReactNode }) => (on ? <b>{children}</b> : <>{children}</>);
  const support = r.support ? cols.filter((id) => r.support![id]) : [];
  const maxRows = Math.max(0, ...support.map((id) => r.support![id].length));
  return (
    <div className="wiki-article">
      <h1 className="serif">{title}</h1>
      <div className="wiki-flow">
        <aside className="infobox lbox" style={{ borderTopColor: color, width: cols.length > 2 ? `${Math.min(560, 120 + cols.length * 110)}px` : undefined }}>
          <div className="lbox-title">{title}</div>
          <div className="lbox-flag" style={{ background: color }}>{g.parties[r.party]?.short}</div>
          <div className="lbox-nav">
            <span>{before ? <L to={`leadership:${before.id}`}>← {new Date(before.date).getFullYear()}</L> : ''}</span>
            <b>{r.ended && r.ended !== r.date ? `${fmtDate(r.date, { day: 'numeric', month: 'short' })} – ${fmtDate(r.ended)}` : fmtDate(r.date)}</b>
            <span>{after ? <L to={`leadership:${after.id}`}>{new Date(after.date).getFullYear()} →</L> : ''}</span>
          </div>
          {cols.length > 0 && (
            <table className="lbox-cands" style={{ ['--n' as string]: cols.length }}>
              <tbody>
                <tr>
                  {cols.map((id) => {
                    const p = g.people[id];
                    return (
                      <td key={id} className="lbox-pic">
                        {p && <Avatar spec={p.avatar} party={color} size={cols.length > 3 ? 72 : 88} rounded={2} />}
                        <span className="lbox-bar" style={{ background: color }} />
                      </td>
                    );
                  })}
                </tr>
                <tr className="lbox-names">
                  {cols.map((id) => (
                    <td key={id}>
                      <B on={id === r.winnerId}>
                        <PersonL g={g} id={id} />
                      </B>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          )}
          <div className="lbox-foot">
            <div>
              <b>Leader before election</b>
              <div>{prev ? <PersonL g={g} id={prev.id} /> : '—'}</div>
              {r.interimId && r.interimId !== r.previousId && <div><PersonL g={g} id={r.interimId} /> (interim)</div>}
            </div>
            <div style={{ textAlign: 'right' }}>
              <b>Elected leader</b>
              <div>{winner ? <PersonL g={g} id={winner.id} /> : 'To be decided'}</div>
              {r.deputyId && <div className="tiny">Deputy: <PersonL g={g} id={r.deputyId} /></div>}
            </div>
          </div>
        </aside>
        <p>
          The <b>{title}</b> {r.kind === 'spill' ? 'was a challenge to the leadership of' : 'was held to choose the leader of'} the <PartyL g={g} id={r.party} long />{r.kind === 'vacancy' ? `, ${r.reason}` : ''}. {r.kind === 'spill' && r.movedBy ? <><PersonL g={g} id={r.movedBy} /> moved a motion to declare the leadership vacant{prev ? <>, challenging <PersonL g={g} id={prev.id} /></> : ''}. </> : ''}
          {winner ? (r.unopposed ? <><PersonL g={g} id={winner.id} /> was elected unopposed{r.deputyId ? <>, with <PersonL g={g} id={r.deputyId} /> as deputy</> : ''}.</> : winner.id === r.previousId ? <><PersonL g={g} id={winner.id} /> retained the leadership.</> : <><PersonL g={g} id={winner.id} /> was elected leader{r.members ? ' after a ballot of the caucus and party members' : ''}.</>) : 'The contest is under way.'}
        </p>
        <h2 className="wh2">Background</h2>
        <p>
          {r.reason.charAt(0).toUpperCase() + r.reason.slice(1)}.
          {r.interimId && r.interimId === r.previousId && r.kind === 'spill' && r.members ? <> As the party's rules require, <PersonL g={g} id={r.interimId} /> remained acting leader during the ballot.</> : null}
          {r.interimId && r.interimId !== r.previousId ? <> <PersonL g={g} id={r.interimId} /> served as interim leader.</> : null}
        </p>
        {r.candidates.length > 0 && (
          <>
            <h2 className="wh2">Candidates</h2>
            <div className="wiki-grid">
              {r.candidates.map((id) => {
                const p = g.people[id];
                return (
                  <div key={id} className="row" style={{ gap: 8 }}>
                    {p && <Avatar spec={p.avatar} party={color} size={40} rounded="circle" />}
                    <div>
                      <PersonL g={g} id={id} />
                      <div className="tiny muted">{p?.senate ? senatorTitle(p) : p?.seatId ? `Member for ${SEAT_BY_ID[p.seatId]?.name}` : ''} · {factionName(p)}</div>
                      {r.tickets?.[id] && <div className="tiny muted">Running mate: <PersonL g={g} id={r.tickets[id]} /></div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
        {support.length > 0 && maxRows > 0 && (
          <>
            <h2 className="wh2">Caucus Support</h2>
            <p className="small">How each member of the {r.members ? 'caucus' : 'party room'} voted in the final ballot.</p>
            <div className="csup">
              {support.map((id) => (
                <table key={id} className="wtable csup-t">
                  <thead>
                    <tr><th colSpan={2}>{fullName(g.people[id])} ({r.support![id].length})</th></tr>
                    <tr><th>MP</th><th>Faction</th></tr>
                  </thead>
                  <tbody>
                    {[...r.support![id]].sort((a, b) => (g.people[a]?.last ?? '').localeCompare(g.people[b]?.last ?? '')).map((mp) => (
                      <tr key={mp}>
                        <td><PersonL g={g} id={mp} /></td>
                        <td>{factionName(g.people[mp])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </div>
          </>
        )}
        <h2 className="wh2">Results</h2>
        {r.motion && (
          <>
            <h3 className="wh3">Spill Motion</h3>
            <table className="wtable" style={{ maxWidth: 420 }}>
              <thead><tr><th>Motion</th><th className="r">Votes</th><th className="r">%</th></tr></thead>
              <tbody>
                {[['Yes', r.motion.yes, r.motion.passed], ['No', r.motion.no, !r.motion.passed]].map(([k, v, won]) => (
                  <tr key={k as string}>
                    <td>{won ? <b>{k as string}</b> : (k as string)}</td>
                    <td className="r num">{won ? <b>{v as number}</b> : (v as number)}</td>
                    <td className="r num">{(((v as number) / (r.motion!.yes + r.motion!.no)) * 100).toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="small">{r.motion.passed ? 'The motion carried and the leadership was declared vacant.' : 'The motion was defeated.'}</p>
          </>
        )}
        {stages.map((st) => (
          <div key={st}>
            <h3 className="wh3">{st === 'Caucus' ? 'Caucus ballot' : 'Party-room ballot'}</h3>
            {(r.rounds ?? [])
              .filter((x) => x.stage === st)
              .map((round, i) => {
                const tot = round.tallies.reduce((a, t) => a + t.votes, 0) || 1;
                return (
                  <table key={i} className="wtable" style={{ maxWidth: 520 }}>
                    <thead><tr><th colSpan={3}>{round.label}</th></tr><tr><th>Candidate</th><th className="r">Votes</th><th className="r">%</th></tr></thead>
                    <tbody>
                      {round.tallies.map((t, k) => (
                        <tr key={t.id}>
                          <td style={{ borderLeft: `5px solid ${color}` }}>{k === 0 ? <b><PersonL g={g} id={t.id} /></b> : <PersonL g={g} id={t.id} />}{round.eliminated === t.id ? <span className="tiny muted"> (eliminated)</span> : ''}</td>
                          <td className="r num">{k === 0 ? <b>{t.votes}</b> : t.votes}</td>
                          <td className="r num">{((t.votes / tot) * 100).toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })}
          </div>
        ))}
        {r.memberVotes && (
          <>
            <h3 className="wh3">Membership Vote</h3>
            <table className="wtable" style={{ maxWidth: 520 }}>
              <thead><tr><th>Candidate</th><th className="r">Votes</th><th className="r">%</th></tr></thead>
              <tbody>
                {Object.entries(r.memberVotes).sort((a, b) => b[1] - a[1]).map(([id, v], k) => (
                  <tr key={id}>
                    <td style={{ borderLeft: `5px solid ${color}` }}>{k === 0 ? <b><PersonL g={g} id={id} /></b> : <PersonL g={g} id={id} />}</td>
                    <td className="r num">{k === 0 ? <b>{v.toLocaleString()}</b> : v.toLocaleString()}</td>
                    <td className="r num">{((v / (memTot || 1)) * 100).toFixed(1)}</td>
                  </tr>
                ))}
                <tr><td><i>Total votes cast</i></td><td className="r num">{memTot.toLocaleString()}</td><td /></tr>
              </tbody>
            </table>
          </>
        )}
        {r.members && (
          <>
            <h3 className="wh3">Final Result (Caucus and Members, 50/50)</h3>
            <table className="wtable" style={{ maxWidth: 560 }}>
              <thead><tr><th>Candidate</th><th className="r">Caucus (50%)</th><th className="r">Members (50%)</th><th className="r">Total</th></tr></thead>
              <tbody>
                {r.members.map((m, k) => (
                  <tr key={m.id}>
                    <td style={{ borderLeft: `5px solid ${color}` }}>{k === 0 ? <b><PersonL g={g} id={m.id} /></b> : <PersonL g={g} id={m.id} />}</td>
                    <td className="r num">{m.caucus.toFixed(1)}%</td>
                    <td className="r num">{m.members.toFixed(1)}%</td>
                    <td className="r num">{k === 0 ? <b>{m.total.toFixed(1)}%</b> : `${m.total.toFixed(1)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        {r.outcome && (
          <>
            <h2 className="wh2">Aftermath</h2>
            <p>{r.outcome}.{winner && winner.office && winner.id !== r.previousId ? <> <PersonL g={g} id={winner.id} /> became {winner.office === 'Prime Minister' ? <L to="list:pm">Prime Minister</L> : winner.office === 'Leader of the Opposition' ? <L to="list:opposition">Leader of the Opposition</L> : winner.office}.</> : null}{r.deputyId ? <> <PersonL g={g} id={r.deputyId} /> became deputy leader.</> : null}</p>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- party lists (MMP)
/** Every party's list, with how many places it is expected to elect. */
function ListsIndex({ g }: { g: GameState }) {
  const parties = listParties(g).filter((p) => partyList(g, p).length > 0).sort((a, b) => (listCutoff(g, b) - listCutoff(g, a)));
  const listMps = SEATS.filter((d) => d.list).map((d) => g.seats[d.id]).filter(Boolean);
  return (
    <div className="wiki-article">
      <h1 className="serif">Party Lists</h1>
      <p>
        Under mixed-member proportional representation each party ranks a list of candidates. After the electorates are decided, the list seats top each party up to its share of the party vote: the party goes down its list in order, skipping anyone who won an electorate.
        {g.partyLists ? ' The lists for this election have been announced.' : ' The rankings below are provisional: the parties lock their lists in when the election is called.'}
      </p>
      <table className="wtable" style={{ maxWidth: 620 }}>
        <thead>
          <tr><th>Party</th><th className="r">List MPs now</th><th className="r">Candidates on list</th><th className="r">Projected to elect</th></tr>
        </thead>
        <tbody>
          {parties.map((p) => (
            <tr key={p}>
              <td><span className="dot" style={{ background: partyColor(g, p), display: 'inline-block', marginRight: 6 }} /><L to={`partylist:${p}`}>{g.parties[p]?.name}</L></td>
              <td className="r num">{listMps.filter((x) => x.holder === p).length}</td>
              <td className="r num">{partyList(g, p).length}</td>
              <td className="r num">{listCutoff(g, p) ? `about ${listCutoff(g, p)}` : 'none (under 5%)'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One party's list, numbered, with who is projected to come in. */
function PartyListArticle({ g, party }: { g: GameState; party: string }) {
  const p = g.parties[party];
  if (!p) return <div className="wiki-article"><h1>Party List</h1><p>No such party.</p></div>;
  const list = partyList(g, party);
  const cut = listCutoff(g, party);
  const year = new Date(g.electionDate).getFullYear();
  const sitting = SEATS.filter((d) => d.list && g.seats[d.id]?.holder === party).map((d) => g.seats[d.id].memberId);
  return (
    <div className="wiki-article">
      <h1 className="serif">{p.short} Party List</h1>
      <p>
        The <PartyL g={g} id={party} long /> list for the {year} general election{g.partyLists ? '' : ' (provisional: the party locks its list in when the election is called)'}. {list.length} candidates are ranked.
        {cut ? ` On current polling the list would elect about the first ${cut} places, once those who win electorates are passed over.` : ' On current polling the party is under the 5% threshold and wins no electorate, so its list would elect no one.'}
        {sitting.length ? ` It has ${sitting.length} list MP${sitting.length === 1 ? '' : 's'} in the current Parliament.` : ''}
      </p>
      <table className="wtable plist">
        <thead>
          <tr><th className="r">#</th><th>Candidate</th><th>Electorate</th><th>Standing</th><th>Outlook</th></tr>
        </thead>
        <tbody>
          {list.map((e, i) => {
            const person = g.people[e.id];
            const holdsSeat = e.seat && g.seats[e.seat]?.memberId === e.id;
            const inside = i < cut;
            return (
              <tr key={e.id} className={`${inside ? 'in' : ''} ${person?.isPlayer ? 'me' : ''}`}>
                <td className="r num">{i + 1}</td>
                <td>{person ? <PersonL g={g} id={e.id} /> : '—'}{person?.isPlayer ? ' (you)' : ''}</td>
                <td>{e.seat ? <SeatL id={e.seat} /> : <span className="muted">List only</span>}</td>
                <td className="small">{e.note}</td>
                <td className="small">{holdsSeat ? 'Expected to hold the electorate' : inside ? 'Projected to be elected' : i < cut + 3 ? 'On the margin' : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="tiny muted">Leaders, deputies and the front bench sit at the top. Some MPs in safe electorates are left off the list, expected to hold their seats.</p>
    </div>
  );
}

// ---------------------------------------------------------------- New Zealand electorates
/** A New Zealand electorate, as Wikipedia sets it out: the electorate box, its member, the members over time and the results. */
function NzSeatArticle({ g, id }: { g: GameState; id: string }) {
  const d = SEAT_BY_ID[id];
  const s = g.seats[id];
  const member = g.people[s.memberId];
  const color = partyColor(g, s.holder);
  const records = g.elections.filter((e) => e.seats[id]);
  const last = lastFederal(g);
  const character = d.cls === 'inner' ? 'Urban' : d.cls === 'outer' ? 'Urban and suburban' : d.cls === 'provincial' ? 'Provincial' : 'Rural';
  const pv = last ? seatPartyVoteOf(id, last.primary as Record<string, number>, !!last.real) : {};
  const pvRows = Object.entries(pv).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]);
  // members over time, consecutive terms of the same member merged
  const runs: { from: string[]; winnerId?: string; party: string }[] = [];
  for (const e of records) {
    const r = e.seats[id];
    const label = `${new Date(e.date).getFullYear()} ${e.kind === 'by-election' ? 'by-election' : 'election'}`;
    const prevRun = runs[runs.length - 1];
    if (prevRun && prevRun.winnerId === r.winnerId && prevRun.party === r.winner) prevRun.from.push(label + '|' + e.id);
    else runs.push({ from: [label + '|' + e.id], winnerId: r.winnerId, party: r.winner });
  }
  const sinceEntry = member?.history.find((h) => /Elected|Won|Entered/.test(h.text) && h.text.includes(d.name));
  const prevMember = [...runs].reverse().find((r) => r.winnerId && r.winnerId !== s.memberId);
  const parties = [...new Set(runs.map((r) => r.party))];
  return (
    <div className="wiki-article">
      <h1 className="serif">{d.name}</h1>
      <div className="wiki-flow">
        <div className="nzs-boxes">
          <aside className="infobox nzs-box" style={{ borderTopColor: '#2a4b8d' }}>
            <div className="nzs-title">{d.name}</div>
            <div className="nzs-sub">
              Single-member {d.maori ? 'Māori' : 'general'} electorate for the <L to="list:parliament">New Zealand House of Representatives</L>
            </div>
            <div className="nzs-map">
              <WikiSeatMap g={g} id={id} />
            </div>
            <table className="wp-kv">
              <tbody>
                <tr><th>Region</th><td><RegionL r={d.region} /></td></tr>
                <tr><th>Character</th><td>{character}</td></tr>
                <tr><th>Term</th><td>3 years</td></tr>
                <tr><th>Enrolment</th><td>{d.enrolment.toLocaleString()}</td></tr>
              </tbody>
            </table>
          </aside>
          <aside className="infobox nzs-box" style={{ borderTopColor: color }}>
            <div className="nzs-title">Member for {d.name}</div>
            {member ? (
              <>
                <div className="nzs-photo">
                  <Avatar spec={member.avatar} party={color} size={130} rounded={4} />
                </div>
                <div className="nzs-name">
                  <PersonL g={g} id={member.id} />
                  {sinceEntry && <div className="tiny">since {fmtDate(sinceEntry.date)}</div>}
                </div>
              </>
            ) : (
              <div className="nzs-name muted">Vacant</div>
            )}
            <table className="wp-kv">
              <tbody>
                <tr><th>Party</th><td><PartyL g={g} id={s.holder} /></td></tr>
                {prevMember?.winnerId && <tr><th>Previous MP</th><td><PersonL g={g} id={prevMember.winnerId} /> ({g.parties[prevMember.party]?.short ?? prevMember.party})</td></tr>}
              </tbody>
            </table>
            {pvRows.length > 0 && (
              <>
                <div className="nzs-pvlabel">Party vote distribution</div>
                <div className="nzs-pv" title={pvRows.map(([p, v]) => `${g.parties[p]?.short ?? p} ${v.toFixed(1)}%`).join(' · ')}>
                  {pvRows.map(([p, v]) => (
                    <i key={p} style={{ width: `${v}%`, background: partyColor(g, p) }} />
                  ))}
                </div>
              </>
            )}
          </aside>
        </div>
        <p>
          <b>{d.name}</b> is a {d.maori ? 'Māori' : 'general'} electorate in the <RegionL r={d.region} /> region, returning one Member of Parliament to the New Zealand House of Representatives first past the post. The current MP is <PersonL g={g} id={s.memberId} />
          {s.holder === 'IND' ? ', an independent' : <>{' '}of the <PartyL g={g} id={s.holder} long /></>}.
          {s.retiring ? ' The sitting member will not stand again at the next election.' : ''}
        </p>
        <h2 className="wh2">Demographics</h2>
        <p>
          The electorate has {d.enrolment.toLocaleString()} enrolled voters. In this game it has an estimated median age of {d.demo.medianAge}; about {d.demo.renters}% of households rent and {d.demo.bornOverseas}% of residents were born overseas.
        </p>
        <h2 className="wh2">Members of Parliament</h2>
        <div className="nzs-key">
          {parties.map((p) => (
            <span key={p} className="tiny">
              <i style={{ background: partyColor(g, p) }} /> <PartyL g={g} id={p} />
            </span>
          ))}
        </div>
        <table className="wtable nzs-members" style={{ maxWidth: 440 }}>
          <thead>
            <tr><th>Election</th><th colSpan={2}>Winner</th></tr>
          </thead>
          <tbody>
            {runs.flatMap((r, ri) =>
              r.from.map((f, k) => {
                const [label, eid] = f.split('|');
                return (
                  <tr key={ri + '-' + k}>
                    <td><L to={`election:${eid}`}>{label}</L></td>
                    {k === 0 && <td rowSpan={r.from.length} className="nzs-band" style={{ background: partyColor(g, r.party) }} />}
                    {k === 0 && <td rowSpan={r.from.length}>{r.winnerId ? <PersonL g={g} id={r.winnerId} /> : <span className="muted">—</span>}</td>}
                  </tr>
                );
              }),
            )}
          </tbody>
        </table>
        <h2 className="wh2">Election Results</h2>
        {records
          .slice()
          .reverse()
          .map((e) => {
            const idx = g.elections.indexOf(e);
            const prev = g.elections.slice(0, idx).reverse().find((x) => x.seats[id]);
            return <ResultTable key={e.id} g={g} e={e} r={e.seats[id]} prev={prev?.seats[id]} prevE={prev && prev.kind !== 'by-election' ? prev : undefined} />;
          })}
        <h2 className="wh2">Candidates at the Next Election</h2>
        <ul className="wlist">
          {Object.entries(s.candidates).map(([p, pid]) => {
            const place = JUR.mmp ? partyList(g, p).findIndex((e) => e.id === pid) : -1;
            return (
              <li key={p}>
                <PersonL g={g} id={pid} /> (<PartyL g={g} id={p} />){pid === s.memberId ? ', sitting member' : ''}
                {place >= 0 ? <span className="muted">, also #{place + 1} on the <L to={`partylist:${p}`}>party list</L></span> : ''}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** The electorate filled in its holder's colour, centred, with its neighbours shaded pastel by who holds them —
 *  hover a neighbour for its name and member, click to open its page. */
function WikiSeatMap({ g, id }: { g: GameState; id: string }) {
  const nav = useNav();
  const [hov, setHov] = useState<string | null>(null);
  const holder = g.seats[id]?.holder;
  const hs = hov ? g.seats[hov] : undefined;
  return (
    <>
    <div className="wiki-seatmap detailed">
      <NightLocator
        id={id}
        color={partyColor(g, holder)}
        fit={0.92}
        neighbourFill={() => '#d6d6d4'}
        onHover={(n) => setHov(n)}
        onPick={(n) => nav(`seat:${n}`)}
      />
    </div>
      <div className="wiki-seatmap-cap">
        {hov && hs ? (
          <>
            <b>{SEAT_BY_ID[hov]?.name ?? hov}</b> · {g.parties[hs.holder ?? '']?.short ?? 'Vacant'}
          </>
        ) : (
          <>Held by {g.parties[holder ?? '']?.short ?? 'no one'}. Click a neighbouring seat to open it.</>
        )}
      </div>
    </>
  );
}
