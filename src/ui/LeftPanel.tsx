import { isMobileNow } from './useMobile';
import { protegeIds, senatorTitle } from '../engine/helpers';
import { protegeLimit } from '../engine/career';
import { PARTY_ABBR } from '../data/parties';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SeatDetail } from './SeatDetail';
import { useStore, LEFT_TABS } from '../store';
import { senateOutlook, coalitionParty } from '../engine/senate';
import { HcQuotaBars } from './HcPanel';
import { Icon, PartyDot, partyColor, Bar, pct } from './common';
import { SEATS, SEAT_BY_ID, STATES, STATE_NAMES } from '../engine/model';
import { JUR } from '../engine/jur';
import { pollAverage } from '../engine/polls';
import { ISSUES, BLOCS, isCoalition } from '../data/parties';
import { fullName } from '../engine/people';
import { seatCountsNow } from '../engine/election';
import { money } from '../engine/helpers';
import { surgeLabel, BASE_SALIENCE } from '../engine/dynamics';

const TABS = LEFT_TABS;
const KEYS: Record<string, string> = { Seats: 'F4', Parties: 'Shift+F1', People: 'Shift+F2', Laws: 'Shift+F3', Projects: 'Shift+F4' };

export function LeftPanel() {
  const mobile = isMobileNow();
  const tab = useStore((s) => s.leftTab) ?? (mobile ? 'Seats' : null);
  const setTab = useStore((s) => s.setLeftTab);
  const [q, setQ] = useState('');
  const g = useStore((s) => s.game)!;
  const openWiki = useStore((s) => s.openWiki);
  const select = useStore((s) => s.selectSeat);

  const results = useMemo(() => {
    if (q.trim().length < 2) return null;
    const t = q.toLowerCase();
    const seats = SEATS.filter((s) => s.name.toLowerCase().includes(t)).slice(0, 8).map((s) => ({ key: `seat:${s.id}`, label: s.name, sub: `Electorate, ${s.state}`, color: partyColor(g, g.seats[s.id].holder) }));
    const people = Object.values(g.people)
      .filter((p) => `${p.first} ${p.last}`.toLowerCase().includes(t))
      .slice(0, 10)
      .map((p) => ({ key: `person:${p.id}`, label: fullName(p), sub: p.office ?? senatorTitle(p) ?? (p.seatId && p.kind === 'politician' ? `Member for ${SEAT_BY_ID[p.seatId]?.name}` : p.occupation), color: partyColor(g, p.party) }));
    const parties = Object.values(g.parties)
      .filter((p) => p.id !== 'OTH' && (p.name.toLowerCase().includes(t) || p.short.toLowerCase().includes(t)))
      .map((p) => ({ key: `party:${p.id}`, label: p.name, sub: 'Party', color: p.color }));
    return [...seats, ...parties, ...people];
  }, [q, g]);

  if (!tab) return null;

  return (
    <aside className="left panel drawer">
      <div className="left-search">
        <Icon name="search" size={16} />
        <input placeholder="Search people, seats, parties" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        {!mobile && (
          <button className="btn ghost sm" onClick={() => setTab(null)} aria-label="Close Panel" title="Close (Esc)">
            <Icon name="close" size={14} />
          </button>
        )}
      </div>
      {results ? (
        <div className="left-body">
          {results.length === 0 && <div className="empty small">No matches</div>}
          {results.map((r) => (
            <button key={r.key} className="list-item" onClick={() => {
              if (r.key.startsWith('seat:')) select(r.key.slice(5));
              openWiki(r.key);
            }}>
              <span className="dot" style={{ background: r.color }} />
              <span className="grow">
                <span className="li-title">{r.label}</span>
                <span className="li-sub">{r.sub}</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <>
          <div className="left-tabs">
            {TABS.map((t) => (
              <button key={t} className={`ltab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)} title={KEYS[t]}>
                {t}
              </button>
            ))}
          </div>
          <div className="left-body">
            {tab === 'Parties' && <PartiesTab />}
            {tab === 'People' && (
              <>
                <ContactsTab />
                <h4 className="drawer-sub">Organisations</h4>
                <OrgsTab />
              </>
            )}
            {tab === 'Laws' && <LawsTab />}
            {tab === 'Seats' && <SeatsTab />}
            {tab === 'Projects' && <ProjectsTab />}
          </div>
        </>
      )}
    </aside>
  );
}

function PartiesTab() {
  const g = useStore((s) => s.game)!;
  const openWiki = useStore((s) => s.openWiki);
  const counts = seatCountsNow(g);
  const avg = pollAverage(g);
  const rows = Object.values(g.parties).filter((p) => p.id !== 'OTH' && !p.defunct);
  const item = (p: (typeof rows)[number], seats: number, sub = false) => {
    const bloc = p.id === 'ALP' ? 'ALP' : p.id === 'GRN' ? 'GRN' : p.id === 'ONP' ? 'ONP' : p.id === 'IND' ? 'IND' : null;
    return (
      <button key={p.id} className={`list-item ${sub ? 'li-sub-item' : ''}`} onClick={() => openWiki(`party:${p.id}`)}>
        <span className="dot" style={{ background: p.color }} />
        <span className="grow">
          <span className="li-title">
            {p.name} <span className="abbr-chip" style={{ borderColor: p.color, color: p.color }}>{PARTY_ABBR[p.id] ?? p.id}</span>
          </span>
          <span className="li-sub">{g.leaders[p.id] ? `Leader: ${fullName(g.people[g.leaders[p.id]])}` : p.short}</span>
        </span>
        <span className="li-num num">{seats}</span>
        <span className="tiny muted num" style={{ width: 52, textAlign: 'right' }}>{bloc ? pct(avg.primary[bloc as keyof typeof avg.primary]) : ''}</span>
      </button>
    );
  };
  const coal = rows.filter((p) => isCoalition(p.id)).map((p) => ({ p, seats: counts[p.id] ?? 0 })).sort((a, b) => b.seats - a.seats);
  const coalSeats = coal.reduce((a, x) => a + x.seats, 0);
  const others = rows.filter((p) => !isCoalition(p.id)).map((p) => ({ p, seats: counts[p.id] ?? 0 }));
  type Entry = { seats: number; node: ReturnType<typeof item> };
  const entries: Entry[] = others.map(({ p, seats }) => ({ seats, node: item(p, seats) }));
  if (coal.length)
    entries.push({
      seats: coalSeats,
      node: (
        <div key="COAL" className="li-group">
          <button className="list-item li-group-head" onClick={() => openWiki('party:LIB')}>
            <span className="dot" style={{ background: partyColor(g, 'LIB') }} />
            <span className="grow">
              <span className="li-title">Liberal–National Coalition</span>
              <span className="li-sub">{coal.map((x) => PARTY_ABBR[x.p.id] ?? x.p.id).join(' · ')}</span>
            </span>
            <span className="li-num num">{coalSeats}</span>
            <span className="tiny muted num" style={{ width: 52, textAlign: 'right' }}>{pct(avg.primary.COAL)}</span>
          </button>
          {coal.map(({ p, seats }) => item(p, seats, true))}
        </div>
      ),
    });
  return (
    <div>
      {entries.sort((a, b) => b.seats - a.seats).map((e) => e.node)}
      <p className="tiny muted pad">Seats held in the House. Percentages are the recent poll average; the Coalition parties are grouped and polled as one.</p>
    </div>
  );
}

function ContactsTab() {
  const g = useStore((s) => s.game)!;
  const open = useStore((s) => s.openModal);
  const openWiki = useStore((s) => s.openWiki);
  const [kind, setKind] = useState<'colleagues' | 'press' | 'all'>('colleagues');
  const me = g.people[g.player.personId];
  const list = Object.values(g.people)
    .filter((p) => !p.isPlayer && p.alive && !p.retired)
    .filter((p) => (kind === 'colleagues' ? p.party === me.party && (p.kind === 'politician' || p.office) : kind === 'press' ? p.kind === 'journalist' : p.kind === 'politician' && !!p.office))
    .sort((a, b) => b.warmth - a.warmth)
    .slice(0, 60);
  return (
    <div>
      <div className="row pad" style={{ gap: 4 }}>
        {(['colleagues', 'press', 'all'] as const).map((k) => (
          <button key={k} className={`btn sm ${kind === k ? 'primary' : ''}`} onClick={() => setKind(k)}>
            {k === 'colleagues' ? 'Colleagues' : k === 'press' ? 'Journalists' : 'Office-holders'}
          </button>
        ))}
      </div>
      {list.map((p) => (
        <button key={p.id} className="list-item" onClick={() => openWiki(`person:${p.id}`)}>
          <PartyDot id={p.party} />
          <span className="grow">
            <span className="li-title">{fullName(p)}</span>
            <span className="li-sub">{p.office ?? senatorTitle(p) ?? (p.seatId ? `Member for ${SEAT_BY_ID[p.seatId].name}` : p.occupation)}</span>
          </span>
          <span className={`warmth ${p.warmth > 20 ? 'pos' : p.warmth < -20 ? 'neg' : ''}`} title="Relationship with you">{p.warmth > 0 ? '+' : ''}{Math.round(p.warmth)}</span>
        </button>
      ))}
      <div className="pad">
        <button className="btn sm" onClick={() => open({ kind: 'contacts' })}>
          Open Contacts and Protégé
        </button>
      </div>
    </div>
  );
}

function OrgsTab() {
  const g = useStore((s) => s.game)!;
  const openWiki = useStore((s) => s.openWiki);
  const groups = [
    { t: 'Unions', k: 'unionist' },
    { t: 'Lobby groups and peak bodies', k: 'lobbyist' },
    { t: 'Donors', k: 'donor' },
    { t: 'Media outlets', k: 'journalist' },
  ];
  return (
    <div>
      {groups.map((gr) => (
        <div key={gr.k}>
          <div className="left-sub">{gr.t}</div>
          {Object.values(g.people)
            .filter((p) => p.kind === gr.k)
            .map((p) => (
              <button key={p.id} className="list-item" onClick={() => openWiki(`person:${p.id}`)}>
                <span className="grow">
                  <span className="li-title">{p.org ?? p.outlet ?? fullName(p)}</span>
                  <span className="li-sub">{fullName(p)}{p.org || p.outlet ? `, ${p.office?.split(',')[0]}` : ''}</span>
                </span>
                <span className={`warmth ${p.warmth > 20 ? 'pos' : p.warmth < -20 ? 'neg' : ''}`}>{p.warmth > 0 ? '+' : ''}{Math.round(p.warmth)}</span>
              </button>
            ))}
        </div>
      ))}
    </div>
  );
}

export function EconomyTab() {
  const g = useStore((s) => s.game)!;
  const e = g.national.economy;
  const rows = [
    ['Unemployment', `${e.unemployment.toFixed(1)}%`],
    ['Inflation (annual)', `${e.inflation.toFixed(1)}%`],
    ['Cash rate', `${e.cashRate.toFixed(2)}%`],
    ['GDP growth', `${e.growth.toFixed(1)}%`],
    ['Wages growth', `${e.wages.toFixed(1)}%`],
    ['Budget balance', `${e.budget.toFixed(1)}% of GDP`],
  ];
  return (
    <div className="pad">
      {rows.map(([k, v]) => (
        <div key={k} className="row between kv">
          <span>{k}</span>
          <b className="num">{v}</b>
        </div>
      ))}
      <p className="tiny muted" style={{ marginTop: 8 }}>
        Starting figures are approximate mid-2025 values; the game moves them from there.
      </p>
    </div>
  );
}

export function NationTab() {
  const g = useStore((s) => s.game)!;
  const n = g.national;
  const pm = g.people[g.government.pmId];
  const op = g.people[g.government.oppLeaderId];
  return (
    <div className="pad">
      <div className="left-sub" style={{ padding: 0 }}>Leaders' approval</div>
      <div className="kv row between"><span>{fullName(pm)} (PM)</span><b className="num">{Math.round(n.pmApproval)}%</b></div>
      <Bar value={n.pmApproval} color={partyColor(g, pm?.party)} />
      <div className="kv row between" style={{ marginTop: 6 }}><span>{fullName(op)} (Opposition)</span><b className="num">{Math.round(n.oppApproval)}%</b></div>
      <Bar value={n.oppApproval} color={partyColor(g, op?.party)} />
      <div className="left-sub" style={{ padding: '14px 0 4px' }}>Momentum</div>
      {(n.surges ?? []).length === 0 && <div className="tiny muted">No party is surging right now.</div>}
      {(n.surges ?? []).map((sg, i) => (
        <div key={i} className={`surge ${sg.dir > 0 ? 'up' : 'down'}`}>
          <b>{sg.dir > 0 ? '▲' : '▼'}</b> {surgeLabel(sg)}
          <span className="tiny muted"> · {sg.weeks} wk{sg.weeks === 1 ? '' : 's'} left</span>
        </div>
      ))}
      <div className="left-sub" style={{ padding: '14px 0 4px' }}>What voters care about</div>
      {ISSUES.slice()
        .sort((a, b) => n.salience[b.id] - n.salience[a.id])
        .map((i) => (
          <div key={i.id} className="kv">
            <div className="row between small">
              <span>{i.name}</span>
              <span className="num muted">
                {n.salience[i.id] - (BASE_SALIENCE[i.id] ?? 4) > 0.8 ? <b style={{ color: 'var(--bad)' }}>▲ </b> : null}
                {n.salience[i.id].toFixed(1)}
              </span>
            </div>
            <Bar value={n.salience[i.id]} max={10} color="var(--chamber-2)" />
          </div>
        ))}
    </div>
  );
}

function LawsTab() {
  const g = useStore((s) => s.game)!;
  const open = useStore((s) => s.openModal);
  const live = g.bills.filter((b) => !['assent', 'defeated', 'lapsed'].includes(b.stage)).slice(0, 12);
  const done = g.bills.filter((b) => ['assent', 'defeated'].includes(b.stage)).slice(0, 8);
  const stage: Record<string, string> = { introduced: 'Introduced', debate: 'Second reading debate', division: 'Awaiting division', secondReading: 'Second reading', committee: 'Committee', house: 'House vote', senate: 'In the Senate', assent: 'Law', defeated: 'Defeated', lapsed: 'Lapsed' };
  return (
    <div>
      <div className="left-sub">Before Parliament</div>
      {live.length === 0 && <div className="empty small">No bills before Parliament.</div>}
      {live.map((b) => (
        <button key={b.id} className="list-item" onClick={() => open({ kind: 'laws' })}>
          <PartyDot id={b.party} />
          <span className="grow">
            <span className="li-title">{b.title}</span>
            <span className="li-sub">{stage[b.stage]}{b.playerBill ? ' · your bill' : ''}</span>
          </span>
        </button>
      ))}
      <div className="left-sub">Recently decided</div>
      {done.map((b) => (
        <button key={b.id} className="list-item" onClick={() => open({ kind: 'laws' })}>
          <span className={`chip ${b.stage === 'assent' ? 'pos' : 'neg'}`}>{stage[b.stage]}</span>
          <span className="grow li-title" style={{ fontWeight: 500 }}>{b.title}</span>
        </button>
      ))}
    </div>
  );
}

function SeatsTab() {
  const g = useStore((s) => s.game)!;
  const select = useStore((s) => s.selectSeat);
  const selected = useStore((s) => s.selectedSeat);
  const [chamber, setChamber] = useState<'house' | 'senate'>('house');
  const openWiki = useStore((s) => s.openWiki);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [openState, setOpenState] = useState<string | null>(null);
  // opened by clicking an electorate: show that seat straight away
  const [detail, setDetail] = useState<string | null>(() => selected);
  useEffect(() => {
    if (selected) setDetail(selected);
  }, [selected]);
  // top-level groups: the states (federal), or the broad areas of a state (Greater Sydney, Regional Queensland ...)
  const tops = useMemo(() => (SEATS.some((x) => x.area) ? [...new Set(SEATS.map((x) => x.area ?? x.state))] : STATES), []);
  const topOf = (x: (typeof SEATS)[number]) => (SEATS.some((y) => y.area) ? x.area ?? x.state : x.state);
  const regions = useMemo(() => {
    const out: { key: string; label: string; seats: string[]; state: string }[] = [];
    for (const st of tops) {
      const byRegion: Record<string, string[]> = {};
      for (const s of SEATS.filter((x) => topOf(x) === st)) (byRegion[s.region] = byRegion[s.region] ?? []).push(s.id);
      for (const [r, ids] of Object.entries(byRegion)) out.push({ key: `${st}-${r}`, label: r, seats: ids.sort((a, b) => SEAT_BY_ID[a].name.localeCompare(SEAT_BY_ID[b].name)), state: st });
    }
    return out;
  }, [tops]);
  if (detail && chamber === 'house') return <SeatDetail id={detail} onBack={() => setDetail(null)} />;
  if (chamber === 'senate' && !JUR.unicameral) {
    return (
      <div>
        <div className="row pad">
          <button className="btn sm" onClick={() => setChamber('house')} data-noloc>{JUR.state && !JUR.nation ? 'Assembly' : 'House'}</button>
          <button className="btn sm primary" data-noloc>{JUR.state ? 'Council' : 'Senate'}</button>
        </div>
        {STATES.map((st) => {
          const sens = Object.values(g.people).filter((p) => p.senate?.state === st && p.alive && !p.retired).sort((x, y) => (x.senate!.cls === y.senate!.cls ? x.party.localeCompare(y.party) : x.senate!.cls === 'next' ? -1 : 1));
          const isOpen = openState === `sen-${st}`;
          return (
            <div key={st}>
              <button className="list-item" onClick={() => setOpenState(isOpen ? null : `sen-${st}`)} aria-expanded={isOpen}>
                <span className="grow">
                  <span className="li-title">{STATE_NAMES[st] ?? st}</span>
                  <span className="row wrap" style={{ gap: 3, marginTop: 4 }}>
                    {Object.entries(g.senate[st] ?? {})
                      .sort((a, b) => b[1] - a[1])
                      .map(([p, n]) => (
                        <span key={p} className="chip" style={{ borderColor: partyColor(g, p) }}>
                          <span className="dot" style={{ background: partyColor(g, p), width: 8, height: 8 }} />
                          {g.parties[p]?.short ?? p} {n}
                        </span>
                      ))}
                  </span>
                </span>
                <span className="tiny muted">{isOpen ? '▾' : '▸'}</span>
              </button>
              {isOpen && <SenateRace st={st} />}
              {isOpen && (
                <div className="sen-list">
                  {sens.map((p) => (
                    <button key={p.id} className="list-item seat-item" onClick={() => openWiki(`person:${p.id}`)}>
                      <PartyDot id={p.party} />
                      <span className="grow">
                        {fullName(p)}
                        {p.isPlayer ? ' (you)' : ''}
                      </span>
                      <span className={`tiny ${p.senate!.cls === 'next' ? 'sen-up' : 'muted'}`}>{p.senate!.cls === 'next' ? 'Up next election' : 'Continuing'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <p className="tiny muted pad">{JUR.vic ? 'Forty members, five for each of eight regions, all elected at every state election for four-year terms.' : JUR.nsw ? 'Forty-two members elected statewide for eight-year terms. Half (21) face the voters at each state election.' : JUR.id === 'wa' ? 'Thirty-seven members elected statewide (one electorate since 2025), all at every state election for four-year terms.' : JUR.id === 'sa' ? 'Twenty-two members elected statewide for eight-year terms. Half (11) face the voters at each state election.' : "Twelve senators for each state and two for each territory. Half of each state's senators face the voters at each election."}</p>
      </div>
    );
  }
  const t = q.toLowerCase();
  const seatRow = (id: string) => (
    <button key={id} className={`list-item seat-item ${selected === id ? 'on' : ''}`} onClick={() => { select(id); setDetail(id); }}>
      <PartyDot id={g.seats[id].vacant ? 'IND' : g.seats[id].holder} />
      <span className="grow">{SEAT_BY_ID[id].name}{g.seats[id].vacant ? ' (vacant)' : ''}</span>
      <span className="tiny muted">{g.seats[id].vacant ? '' : fullName(g.people[g.seats[id].memberId])}</span>
    </button>
  );
  return (
    <div>
      <div className="row pad">
        <button className="btn sm primary" data-noloc>{JUR.state && !JUR.nation ? 'Assembly' : 'House'}</button>
        {!JUR.unicameral && <button className="btn sm" onClick={() => setChamber('senate')} data-noloc>{JUR.state ? 'Council' : 'Senate'}</button>}
        <input className="input" style={{ padding: '4px 8px' }} placeholder="Find a seat" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {t ? (
        regions.flatMap((r) => r.seats.filter((id) => SEAT_BY_ID[id].name.toLowerCase().includes(t))).map((id) => seatRow(id))
      ) : (
        tops.map((st) => {
          const regs = regions.filter((r) => r.state === st);
          const ids = regs.flatMap((r) => r.seats);
          const tally: Record<string, number> = {};
          for (const id of ids) tally[g.seats[id].holder] = (tally[g.seats[id].holder] ?? 0) + 1;
          const stOpen = openState === st;
          return (
            <div key={st} className={`state-group ${stOpen ? 'open' : ''}`}>
              <button className="list-item state-head" onClick={() => { setOpenState(stOpen ? null : st); setOpen(null); }} aria-expanded={stOpen}>
                <svg viewBox="0 0 16 16" width="12" height="12" style={{ transform: stOpen ? 'rotate(90deg)' : 'none', transition: 'transform .15s', flex: 'none' }} aria-hidden="true">
                  <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                <span className="grow">
                  <span className="li-title">{STATE_NAMES[st] ?? st}</span>
                  <span className="state-bar" aria-hidden="true">
                    {Object.entries(tally)
                      .sort((x, y) => y[1] - x[1])
                      .map(([p, n]) => (
                        <span key={p} style={{ flex: n, background: partyColor(g, p) }} title={`${g.parties[p]?.short ?? p} ${n}`} />
                      ))}
                  </span>
                </span>
                <span className="li-num num">{ids.length}</span>
              </button>
              {stOpen &&
                regs.map((r) => {
                  const isOpen = open === r.key;
                  return (
                    <div key={r.key}>
                      <button className="list-item region sub" onClick={() => setOpen(isOpen ? null : r.key)} aria-expanded={isOpen}>
                        <span className="grow li-title">{r.label}</span>
                        <span className="row" style={{ gap: 2 }}>
                          {r.seats.slice(0, 12).map((id) => (
                            <span key={id} className="mini-hex" style={{ background: partyColor(g, g.seats[id].holder) }} />
                          ))}
                        </span>
                        <span className="li-num num">{r.seats.length}</span>
                      </button>
                      {isOpen && r.seats.map((id) => seatRow(id))}
                    </div>
                  );
                })}
            </div>
          );
        })
      )}
    </div>
  );
}

function ProjectsTab() {
  const g = useStore((s) => s.game)!;
  const open = useStore((s) => s.openModal);
  const me = g.people[g.player.personId];
  const bills = g.bills.filter((b) => b.playerBill);
  return (
    <div className="pad col" style={{ gap: 10 }}>
      <div className="card">
        <b className="small">Campaign Team</b>
        <div className="kv row between small"><span>Volunteers</span><b className="num">{g.player.volunteers}</b></div>
        <div className="kv row between small"><span>Campaign Funds</span><b className="num">{money(g.player.money)}</b></div>
      </div>
      {g.flags.committee && <div className="card small">You chair a House standing committee (+1 recognition and experience each week).</div>}
      <div className="card">
        <b className="small">Protégés ({protegeIds(g).length}/{protegeLimit(g)})</b>
        <p className="small" style={{ margin: '4px 0' }}>{protegeIds(g).length ? protegeIds(g).map((id) => `${fullName(g.people[id])}${id === g.protegeId ? ' (heir)' : ''}`).join(', ') : 'None yet.'}</p>
        <button className="btn sm" onClick={() => open({ kind: 'proteges' })}>{protegeIds(g).length ? 'Protégé Menu' : 'Choose a Protégé'}</button>
      </div>
      <div className="card">
        <b className="small">Your Bills</b>
        {bills.length === 0 ? <p className="small muted" style={{ margin: '4px 0' }}>None yet. Members can introduce bills from the Parliament actions.</p> : bills.map((b) => <div key={b.id} className="small">{b.title} <span className="muted">({b.stage})</span></div>)}
      </div>
      <div className="card">
        <b className="small">Promises Made</b>
        {g.player.promises.length === 0 ? <p className="small muted" style={{ margin: '4px 0' }}>None. Policy announcements and deals add promises here.</p> : g.player.promises.slice(-8).map((p, i) => <div key={i} className="small">• {p}</div>)}
      </div>
      {me.seatId && <p className="tiny muted">Your personal vote in {SEAT_BY_ID[me.seatId].name}: {g.seats[me.seatId].playerPop >= 0 ? '+' : ''}{g.seats[me.seatId].playerPop.toFixed(1)} points.</p>}
    </div>
  );
}

/** A state's upper-house race by quotas, and the player's place on their ticket. No two-candidate count: it is proportional. */
function SenateRace({ st }: { st: string }) {
  const g = useStore((s) => s.game)!;
  const o = senateOutlook(g, st);
  const shown = (k: string) => (k === 'COAL' ? coalitionParty(st) : k);
  const prim = Object.fromEntries(Object.entries(o.byGroup).map(([k, v]) => [shown(k), v]));
  const seats = Object.fromEntries(Object.entries(o.seats).map(([k, v]) => [shown(k), v]));
  const me = g.people[g.player.personId];
  const label = o.status === 'safe' ? 'Projected elected' : o.status === 'likely' ? 'Projected elected (last place)' : o.status === 'contest' ? 'In the race for the last place' : o.status === 'outside' ? 'Not projected to win' : '';
  return (
    <div className="pad" style={{ paddingTop: 4 }}>
      <div className="tiny muted" style={{ marginBottom: 4 }}>{o.vac} places at the next election, on current polling:</div>
      <HcQuotaBars g={g} o={{ electorate: STATE_NAMES[st] ?? st, k: o.vac, Q: o.Q, prim, seats, tickets: {} }} />
      {o.rank > 0 && (
        <div className={`hc-me ${o.status}`} style={{ borderLeftColor: partyColor(g, me.party) }}>
          <b>{label}</b>
          <span className="small">You are number {o.rank} on the {g.parties[me.party]?.short} ticket, which has {o.q.toFixed(2)} quotas and is on track for {o.seats[o.key] ?? 0} place{(o.seats[o.key] ?? 0) === 1 ? '' : 's'}. Most voters vote above the line, so ticket order decides who is elected.</span>
        </div>
      )}
    </div>
  );
}
