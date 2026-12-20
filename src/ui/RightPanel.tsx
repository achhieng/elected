import { factionTree } from '../engine/subfaction';
import { budgetDecider } from '../engine/budget';
import { ApprovalWhy, StandingHelp } from './ApprovalHelp';
import { Glyph } from './Glyph';
import { BlocPicker } from './BlocPicker';
import { blocOfParty } from '../engine/mmp';
import { syncPollParties } from '../engine/newParty';
import { popularityLevels } from '../engine/helpers';
import { CAMPAIGN_DAYS, JUR, JURISDICTIONS, electionScope } from '../engine/jur';
import { otherDates, otherWorlds, otherJurs } from '../engine/switch';
import { JUR_NAME, JUR_ORDER, JUR_SHORT, JUR_TINT, asJur, type Jur } from './jurs';
import { PledgeList } from './Pledges';
import { protegeIds, senatorTitle } from '../engine/helpers';
import type { GameState } from '../engine/types';
import { useState } from 'react';
import { isMobileNow } from './useMobile';
import { useStore, RIGHT_TABS } from '../store';
import { Bar, Icon, PartyDot, PersonLink, SeatLink, partyColor, pct } from './common';
import { ACTIONS, isSittingWeek, PLAYER_TAB_CATEGORIES, volunteerBoost, toggleTarget } from '../engine/actions';
import { active as billActive, estimateVotes, STAGES } from '../engine/legislation';
import { ActionSection, ActionCard } from './ActionCard';
import { partyPeople, monthlyIncome, factionMembers } from '../engine/party';
import { spillEstimate } from '../engine/career';
import { myContests, shares as preselShares } from '../engine/preselection';
import { partyFlagship } from '../data/creator';
import { SKILLS, BELIEFS } from '../data/creator';
import { SEATS, SEAT_BY_ID, heldSeat, lastFederal } from '../engine/model';
import { useProjection } from './MapArea';
import { hcOutlook } from '../engine/hcOutlook';
import { HcQuotaBars, HcMyChance, HcTickets } from './HcPanel';
import { myListPlace, listCutoff, partyList } from '../engine/partyList';
import { pollAverage } from '../engine/polls';
import { seatPartyVote } from '../engine/seatPartyVote';
import { money, isMP, inGovernment, isLeader, news } from '../engine/helpers';
import { fullName } from '../engine/people';
import { addDays, fmtDate } from '../engine/setup';
import { ISSUES, isCoalition, factionColour } from '../data/parties';
import { daysUntilElection } from '../engine/tick';
import { Avatar } from './Avatar';
import { MoodCard } from './MoodCard';
import { PLOT_STAGES, plotStatus, leadershipStability } from '../engine/destab';
import { countNumbers } from '../engine/numbers';
import { areaOf as areaOfPolicy } from '../data/policies';
import { commitmentBill } from '../engine/commitments';

const TABS = RIGHT_TABS;
const KEYS: Record<string, string> = { Player: 'F2', Calendar: 'F3', Party: 'Y', MP: 'Shift+F5', Seat: 'F4 on a seat' };
const INTRO: Record<string, string> = {
  Player: 'Your week: spend hours and energy on actions, political capital on bigger moves.',
  Calendar: 'What is coming: sitting weeks, Budget day, elections and your own commitments.',
  Party: 'Your party: its leader, factions, funds, stability and the room you have to move.',
  MP: 'Your parliamentary work: bills, votes, committees and your next career step.',
  Seat: 'The seat selected on the map: its member, the local polls and the people who live there.',
};
const LABEL: Record<string, string> = { Player: 'Actions', Calendar: 'Calendar', Party: 'Party', MP: 'Parliament', Seat: 'Seat' };

export function RightPanel() {
  const mobile = isMobileNow();
  const tab = useStore((s) => s.rightTab) ?? (mobile ? 'Player' : null);
  const setTab = useStore((s) => s.setRightTab);
  const selected = useStore((s) => s.selectedSeat);
  if (!tab) return null;
  return (
    <aside className="right panel drawer">
      <div className="tabs right-tabs">
        {TABS.map((t) => (
          <button key={t} className={`tab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)} title={KEYS[t]}>
            {LABEL[t]}
          </button>
        ))}
        {!mobile && (
          <button className="tab drawer-x" onClick={() => setTab(null)} aria-label="Close Panel" title="Close (Esc)">
            ×
          </button>
        )}
      </div>
      <p className="drawer-intro">{INTRO[tab]}</p>
      <div className="right-body">
        {tab === 'Player' && <PlayerTab />}
        {tab === 'Calendar' && <CalendarTab />}
        {tab === 'Party' && <PartyTab />}
        {tab === 'MP' && <ParliamentTab />}
        {tab === 'Seat' && <SeatTab seatId={selected} />}
      </div>
    </aside>
  );
}

function PlayerTab() {
  const g = useStore((s) => s.game)!;
  const open = useStore((s) => s.openModal);
  const [showAll, setShowAll] = useState(false);
  const me = g.people[g.player.personId];
  const color = partyColor(g, me.party);
  const role = me.office ?? (isMP(g) ? (me.seatId?.startsWith('list-') ? 'List MP' : 'Member of Parliament') : senatorTitle(me) ?? (g.player.role === 'candidate' ? (g.flags.listOnly ? `List candidate${myListPlace(g) ? ` (#${myListPlace(g)!.place})` : ''}` : `Candidate for ${SEAT_BY_ID[me.seatId!]?.name}`) : 'Party member'));
  const skills = SKILLS.map((s) => ({ ...s, v: g.player.skills[s.id] })).sort((a, b) => b.v - a.v);
  const st = g.player.stats;
  const lv = popularityLevels(g);
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="card row" style={{ gap: 12 }}>
        <Avatar spec={me.avatar} party={color} size={52} rounded="circle" />
        <div className="grow">
          <b>{fullName(me)}</b>
          <div className="small">{role}</div>
          <div className="tiny muted">
            {g.parties[me.party]?.name}
            {me.seatId && !g.flags.listOnly ? ` · ${me.seatId.startsWith('list-') ? 'List MP' : SEAT_BY_ID[me.seatId].name}` : ''}
          </div>
        </div>
      </div>
      <PledgeList g={g} />
      <div className="card pstrip">
        <div className="pstrip-cell" data-tip-title="Hours" data-tip="Hours left this week. Every action takes some; they refill each week.">
          <Glyph name="age" size={14} />
          <b className="num">{g.player.hours}h</b>
          <Bar value={g.player.hours} max={g.phase === 'campaign' ? 60 : 40} color="#111" />
        </div>
        <div className="pstrip-cell" data-tip-title="Energy" data-tip="Actions tire you out. Rest, stamina and the campaign's adrenaline bring it back.">
          <Glyph name="bolt" size={14} />
          <b className="num">{Math.round(g.player.energy)}%</b>
          <Bar value={g.player.energy} color="#111" />
        </div>
        <div className="pstrip-cell" data-tip-title="Political Capital" data-tip="+10 a week. Spent on focuses, decisions, projects and party-room moves.">
          <Glyph name="columns" size={14} />
          <b className="num">{g.player.pc}</b>
          <span className="tiny muted">PC</span>
        </div>
        <div className="pstrip-cell" data-tip-title="Volunteers" data-tip={`Volunteers multiply door knocking, canvassing, leaflets and local rallies: ×${volunteerBoost(g).toFixed(2)} right now.`}>
          <Glyph name="people" size={14} />
          <b className="num">{g.player.volunteers}</b>
          <span className="tiny muted">×{volunteerBoost(g).toFixed(2)}</span>
        </div>
      </div>
      <div className="card">
        <div className="row between">
          <span className="section-title" style={{ margin: 0 }}>Skills</span>
          <button className="link small" onClick={() => setShowAll(!showAll)}>{showAll ? 'Top Skills' : 'All'}</button>
        </div>
        {(showAll ? skills : skills.slice(0, 6)).map((s) => (
          <div key={s.id} className="mini-skill" title={s.affects}>
            <span className="small">{s.name}</span>
            <div className="seg">{Array.from({ length: 10 }, (_, i) => <span key={i} className={i < s.v ? 'on' : ''} />)}</div>
            <b className="num tiny">{s.v}</b>
          </div>
        ))}
      </div>
      <div className="card">
        <span className="section-title">Political Beliefs</span>
        {me.beliefs
          .slice()
          .sort((a, b) => b.strength - a.strength)
          .slice(0, 3)
          .map((b) => (
            <div key={b.id} className="mini-skill">
              <span className="small">{BELIEFS.find((x) => x.id === b.id)?.name}</span>
              <Bar value={b.strength} max={10} />
              <b className="num tiny">{b.strength}</b>
            </div>
          ))}
        {me.beliefs.length > 3 && <button className="link tiny" onClick={() => open({ kind: 'profile' })}>+{me.beliefs.length - 3} more beliefs</button>}
        <div className="tiny muted" style={{ marginTop: 4 }}>{g.player.ideologyLabel}</div>
      </div>
      <div className="card stats">
        <span className="section-title" title="Electorate: your local work (doorknocking, barbecues, mobile offices). State and national: how the wider public sees you (as a leader, your approval rating). The level you are known at least reaches only as far as your recognition.">Standing</span>
        {(
          [
            ['Popularity: Electorate', lv.electorate],
            [JUR.id === 'caprov' ? 'Popularity: Provincial' : JUR.id === 'usst' || (JUR.state && !JUR.nation) ? 'Popularity: State' : 'Popularity: National', JUR.state ? lv.state : lv.national],
            [JUR.id === 'ca' ? 'Popularity: Provincial' : JUR.id === 'us' ? 'Popularity: State' : JUR.nordic === 'kh' ? 'Popularity: Provincial' : JUR.nordic ? 'Popularity: Nordic' : JUR.id === 'nz' ? 'Popularity: Trans-Tasman' : JUR.state ? 'Popularity: National' : 'Popularity: State', JUR.state ? lv.national : lv.state],
            ['Recognition', st.recognition],
            ['Integrity', st.integrity],
            ['Party Loyalty', st.partyLoyalty],
            ['Experience', st.experience],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="mini-skill">
            <span className="small">{k.startsWith('Popularity: ') ? <>{k.slice(12)} <span className="tiny muted">pop.</span></> : k}</span>
            <Bar value={v} max={100} color={k === 'Integrity' && v < 40 ? 'var(--bad)' : undefined} />
            <b className="num tiny">{Math.round(v)}</b>
          </div>
        ))}
        {(g.government.pmId === me.id || g.government.oppLeaderId === me.id) && <ApprovalWhy g={g} who={g.government.pmId === me.id ? 'pm' : 'opp'} />}
        <StandingHelp />
      </div>
      {g.player.course && (
        <div className="card course">
          <span className="section-title">Professional Development</span>
          <div className="small">
            {SKILLS.find((x) => x.id === g.player.course!.skill)?.name} course · {g.player.course.weeksLeft} week{g.player.course.weeksLeft === 1 ? '' : 's'} to go
          </div>
          <Bar value={4 - g.player.course.weeksLeft} max={4} color="var(--wattle)" />
        </div>
      )}
      {Object.values(g.player.auto ?? {}).some((n) => n > 0) && (
        <div className="card">
          <span className="section-title">Automated Each Week</span>
          {Object.entries(g.player.auto ?? {})
            .filter(([, n]) => n > 0)
            .map(([id, n]) => (
              <div key={id} className="row between small kv">
                <span>{ACTIONS.find((a) => a.id === id)?.name}</span>
                <b className="num">×{n}</b>
              </div>
            ))}
          <div className="tiny muted">Runs at the start of each week, before your own hours.</div>
        </div>
      )}
      <div className="col" style={{ gap: 10 }}>
        <div className="section-title" style={{ margin: 0 }}>Player Actions</div>
        {PLAYER_TAB_CATEGORIES.map((c) => (
          <ActionSection key={c} g={g} title={c} cats={[c]} defaultOpen={c === 'Local Campaign' || c === 'Campaign' || c === 'Media'} />
        ))}
        <div className="tiny muted">Parliamentary actions, bills and lobbying are in the MP tab.</div>
      </div>
    </div>
  );
}

function CalendarTab() {
  const g = useStore((s) => s.game)!;
  const mine = (g.settings.jurisdiction ?? 'federal') as Jur;
  const [show, setShow] = useState<'all' | Jur>(() => {
    try {
      const v = localStorage.getItem('elected:calShow');
      return v === 'all' || JUR_ORDER.includes(v as Jur) ? (v as 'all' | Jur) : 'all';
    } catch {
      return 'all';
    }
  });
  const [allRaces, setAllRaces] = useState(false);
  const pick = (v: 'all' | Jur) => {
    setShow(v);
    try {
      localStorage.setItem('elected:calShow', v);
    } catch {
      /* private window */
    }
  };
  const items: { date: string; text: string; kind: string; jur: Jur }[] = [];
  const add = (date: string, text: string, kind: string) => items.push({ date, text, kind, jur: mine });
  for (let i = 0; i < 26; i++) {
    const d = addDays(g.date, i * 7);
    if (isSittingWeek(d) && !g.writsIssued) add(d, 'Parliament sits: Question Time each day', 'house');
    const dt = new Date(d + 'T00:00:00Z');
    if (JUR.state ? dt.getUTCMonth() === JUR.budgetMonth && dt.getUTCDate() >= JUR.budgetDays[0] && dt.getUTCDate() <= JUR.budgetDays[0] + 6 : dt.getUTCMonth() === 4 && dt.getUTCDate() >= 8 && dt.getUTCDate() <= 14) add(addDays(d, 1), JUR.state ? 'Budget day' : 'Budget night', 'budget');
    if (!JUR.state && [1, 4, 9].includes(dt.getUTCMonth()) && dt.getUTCDate() >= 22 && dt.getUTCDate() <= 28) add(d, 'Senate Estimates hearings', 'senate');
    if (dt.getUTCDate() <= 7) items.push({ date: addDays(d, 1), text: JUR.canada ? 'Bank of Canada: interest rate announcement' : JUR.presidential ? 'Federal Reserve: interest rate decision' : JUR.nation ? 'Reserve Bank of New Zealand: Official Cash Rate decision' : 'Reserve Bank interest rate decision', kind: 'rba', jur: JUR.nation || JUR.canada ? mine : 'federal' });
  }
  if (!g.writsIssued) add(addDays(g.electionDate, -CAMPAIGN_DAYS(JUR.id)), JUR.nsw ? 'Campaign begins (60 days out)' : JUR.state ? 'Writs issued' : 'Election expected to be called', 'election');
  add(g.electionDate, (JUR.state ? electionScope(JUR.id) : 'Federal election (House and half-Senate)').replace(/^./, (c) => c.toUpperCase()), 'election');
  for (const b of g.byElections ?? []) add(b.pollDate, `${SEAT_BY_ID[b.seatId].name} by-election`, 'election');
  for (const c of g.preselections ?? []) if (c.contenders.some((x) => x.personId === g.player.personId || protegeIds(g).includes(x.personId))) add(c.ballotDate, `${SEAT_BY_ID[c.seatId].name} preselection ballot`, 'personal');
  const me = g.people[g.player.personId];
  if (g.player.role === 'member') add(addDays(g.electionDate, -36), 'Last chance to win a preselection', 'personal');
  // the other parliaments' dates run on the same calendar
  // (New Zealand is a nation of its own: no Australian parliaments on its calendar)
  const nation = !!JUR.nation;
  if (!nation) for (const x of otherDates(g)) items.push({ ...x, text: x.text.replace(/^\u2060[^:]*: /, '') });
  items.sort((a, b) => a.date.localeCompare(b.date));
  const others = nation ? [] : otherWorlds(g);
  const races = [{ jur: mine, date: g.electionDate, called: !!g.writsIssued }, ...others.map(({ jur, w }) => ({ jur: jur as Jur, date: w.electionDate, called: !!w.writsIssued }))].sort((a, b) => a.date.localeCompare(b.date));
  const dayN = (d: string) => Math.round((new Date(d).getTime() - new Date(g.date).getTime()) / 864e5);
  const shown = items.filter((i) => i.date >= g.date && (nation ? i.jur === mine || i.kind === 'rba' : show === 'all' || i.jur === show)).slice(0, 40);
  // grouped by month
  const months: { key: string; label: string; list: typeof shown }[] = [];
  for (const i of shown) {
    const key = i.date.slice(0, 7);
    let m = months[months.length - 1];
    if (!m || m.key !== key) months.push((m = { key, label: fmtDate(i.date, { month: 'long', year: 'numeric' }), list: [] }));
    m.list.push(i);
  }
  const tag = (j: Jur) => (j === 'federal' ? 'FED' : JUR_SHORT[j]);
  // nine races: the next few (yours always among them), the rest a tap away
  const top = races.filter((r, i) => i < 4 || r.jur === mine || r.jur === show);
  const list = allRaces ? races : top;
  return (
    <div className="col cal" style={{ gap: 8 }} data-noloc>
      <div className="cal-races">
        {list.map((r) => {
          const n = dayN(r.date);
          return (
            <button key={r.jur} className={`cal-race ${show === r.jur ? 'on' : ''}`} onClick={() => pick(show === r.jur ? 'all' : r.jur)} title={`Show only ${JUR_NAME[r.jur]} dates`}>
              <span className="cal-tag" style={{ background: JUR_TINT[r.jur] }}>{tag(r.jur)}</span>
              <span className="grow">{r.jur === 'federal' ? 'Federal' : JUR_NAME[r.jur]}{r.jur === mine ? <i className="cal-you">yours</i> : null}</span>
              <span className="cal-when">{fmtDate(r.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              <b className="cal-days">{n > 0 ? (r.called ? 'Campaign' : `${n}d`) : 'Now'}</b>
            </button>
          );
        })}
        {races.length > top.length && (
          <button className="cal-more tiny" onClick={() => setAllRaces((v) => !v)}>
            {allRaces ? 'Fewer' : `${races.length - top.length} more elections`}
          </button>
        )}
      </div>
      {!nation && <div className="cal-filter">
        <span className="tiny muted">Show</span>
        <select className="input" value={show} onChange={(e) => pick(e.target.value as 'all' | Jur)} aria-label="Which parliament's dates">
          <option value="all">All parliaments</option>
          {[mine, ...JUR_ORDER.filter((j) => j !== mine)].map((j) => (
            <option key={j} value={j}>
              {JUR_NAME[j]}{j === mine ? ' (yours)' : ''}
            </option>
          ))}
        </select>
      </div>}
      {me.portfolio && <div className="tiny muted">Your portfolio: {me.portfolio}</div>}
      {months.map((m) => (
        <div key={m.key} className="cal-month">
          <div className="cal-mhead">{m.label}</div>
          {m.list.map((i, k) => (
            <div key={k} className={`cal-row cal-${i.kind}`}>
              <span className="cal-d">{new Date(i.date + 'T00:00:00Z').getUTCDate()}</span>
              {show === 'all' && <span className="cal-tag sm" style={{ background: JUR_TINT[i.jur] }}>{tag(i.jur)}</span>}
              <span className="cal-t">{i.text}</span>
            </div>
          ))}
        </div>
      ))}
      {shown.length === 0 && <div className="small muted">Nothing coming up.</div>}
    </div>
  );
}

function PartyTab() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const proj = useProjection(g);
  const openWiki = useStore((s) => s.openWiki);
  const me = g.people[g.player.personId];
  const party = g.parties[me.party];
  if (!party || me.party === 'IND')
    return (
      <div className="col" style={{ gap: 10 }}>
        <div className="party-banner" style={{ background: partyColor(g, 'IND') }}>Independent</div>
        <div className="card small">No party room, no factions, no whip. Your relationships are in Contacts, and your local vote is everything.</div>
        <ActionSection g={g} title="Join A Party" cats={['Defection']} />
        <ActionSection g={g} title="Resignation Options" ids={['resignSeat']} />
      </div>
    );
  const key = me.party === 'LNP' ? 'LIB' : me.party;
  const leaderId = g.leaders[me.party] ?? g.leaders[key];
  const deputyId = g.deputies[me.party] ?? g.deputies[key];
  const org = g.partyOrg?.[me.party];
  const officers: { role: string; id?: string }[] = [
    { role: 'Party Leader', id: leaderId },
    { role: 'Deputy Leader', id: deputyId },
    ...(org?.officers ?? []).map((o) => ({ role: o.role, id: o.personId })),
  ].filter((o, i, arr) => o.id && g.people[o.id] && arr.findIndex((x) => x.id === o.id) === i);
  const flags = partyFlagship(party);
  const govt = inGovernment(g, me.party);
  const list = govt ? g.government.ministry : g.government.shadow;
  const front = list.filter((m) => g.people[m.personId]?.party === me.party || (isCoalition(me.party) && isCoalition(g.people[m.personId]?.party ?? ''))).slice(0, 12);
  const houseSeats = Object.values(g.seats).filter((s) => s.holder === me.party).length;
  const senators = Object.values(g.senate).reduce((a, st) => a + (st[me.party] ?? 0), 0);
  const projSeats = Object.values(proj).filter((o) => o.winner === me.party).length;
  const people = partyPeople(g, me.party).length;
  const fac = party.factions.find((f) => f.id === me.faction);
  const facLeader = fac && org ? g.people[org.factionLeaders[fac.id] ?? ''] : undefined;
  const color = partyColor(g, me.party);
  return (
    <div className="col" style={{ gap: 10 }}>
      <button className="party-banner" style={{ background: color }} onClick={() => openWiki(`party:${party.id}`)}>
        {party.name}
      </button>
      <PreselRaces />
      {JUR.mmp && <ListCard g={g} />}
      {(myContests(g).length > 0 || protegeIds(g).length > 0 || !isMP(g) || !!me.senate) && <ActionSection g={g} title="Preselection" cats={['Preselection']} />}
      <div className="card">
        <span className="section-title">Flagship Beliefs</span>
        <div className="flag-tiles">
          {flags.map((id) => (
            <div key={id} className="flag-tile">
              <Icon name="flag" size={18} />
              <b>{BELIEFS.find((b) => b.id === id)?.name}</b>
            </div>
          ))}
        </div>
      </div>
      <div className="card officers">
        {officers.map((o) => {
          const p = g.people[o.id!];
          return (
            <div key={o.role} className="officer">
              <Avatar spec={p.avatar} party={color} size={44} rounded="circle" ring={color} />
              <div className="grow">
                <div className="tiny muted">{o.role}</div>
                <b className="small"><PersonLink id={p.id} /></b>
              </div>
            </div>
          );
        })}
      </div>
      <div className="card stat-grid">
        <div><b className="num" style={{ color }}>{houseSeats + senators}</b><span>Seats</span></div>
        <div><b className="num">{people.toLocaleString()}</b><span>People</span></div>
        <div><b className="num">{(org?.members ?? 0).toLocaleString()}</b><span>Members</span></div>
        <div><b className="num">${org?.fee ?? 0}</b><span>/month</span></div>
        <div><b className="num" style={{ color: 'var(--good)' }}>{money(monthlyIncome(g, me.party))}</b><span>Monthly Income</span></div>
        <div><b className="num">{money(org?.funds ?? 0)}</b><span>Funds</span></div>
        <div><b className="num" style={{ color: (org?.stability ?? 72) < 50 ? 'var(--bad)' : (org?.stability ?? 72) < 65 ? 'var(--warn, #c80)' : 'var(--good)' }}>{Math.round(org?.stability ?? 72)}</b><span>Party Unity</span></div>
        <div><b className="num">{me.party === 'IND' || g.leaders[me.party] === me.id || !isMP(g) ? '–' : `${Math.round(spillEstimate(g).chance * 100)}%`}</b><span>Your Spill Odds</span></div>
      </div>
      <div className="tiny muted" style={{ marginTop: -4 }}>
        {houseSeats} in the House{JUR.unicameral ? '' : `, ${senators} in the Senate`} · {projSeats} House seats projected · {govt ? 'In government' : 'In opposition or on the crossbench'}
      </div>
      <LeadershipWatch g={g} partyId={party.id} />
      <div className="card">
        <span className="section-title">Your Faction</span>
        {fac ? (
          <div className="faction-box">
            {fac.parent && (
              <div className="tiny muted">
                Sub-faction of the{' '}
                <button className="wlink" onClick={() => openWiki(`faction:${party.id}.${fac.parent}`)}>{party.factions.find((f) => f.id === fac.parent)?.name}</button>
              </div>
            )}
            <button className="wlink faction-link" onClick={() => openWiki(`faction:${party.id}.${fac.id}`)}>{fac.name}</button>
            <div className="small muted">
              Members: {factionMembers(g, me.party, fac.id).length} • Influence: {g.player.factionInfluence ?? 0} • {Math.round(fac.share * 100)}% of the party room
            </div>
            <div className="tiny muted">
              Convenor: {facLeader ? (facLeader.isPlayer ? 'you' : fullName(facLeader)) : 'vacant'}
              {(org?.factionConvenors?.[fac.id] ?? []).filter((x) => g.people[x]).map((x, i) => (
                <span key={x}>
                  {' '}· {i === 0 && fac.founder ? 'Deputy' : i === 1 && fac.founder ? 'Numbers' : 'Organiser'}: <PersonLink id={x} />
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="small muted">You are not in a faction.</div>
        )}
        <div className="asec-list" style={{ marginTop: 8 }}>
          {['factionGathering', 'recruitToFaction', 'foundFaction', 'factionSlate', 'factionPlaces', 'challengeFaction'].map((id) => (
            <ActionCard key={id} g={g} a={ACTIONS.find((a) => a.id === id)!} />
          ))}
        </div>
        {party.factions.length > 1 && (
          <div style={{ marginTop: 10 }}>
            {factionTree(g, party.id).flatMap(({ f, subs }) => [f, ...subs]).map((f) => (
              <div key={f.id} className="mini-skill" style={f.parent ? { paddingLeft: 14 } : undefined}>
                <span className="small">
                  {f.parent && <span className="muted">↳ </span>}
                  <button className="wlink" style={{ color: factionColour(party, f.id), fontWeight: 700 }} onClick={() => openWiki(`faction:${party.id}.${f.id}`)}>{f.name}</button>
                  {me.faction === f.id && <b className="tiny" style={{ color: 'var(--party)' }}> · yours</b>}
                </span>
                <Bar value={f.share * 100} color={factionColour(party, f.id)} />
                <span className="num tiny">{Math.round(f.share * 100)}%</span>
              </div>
            ))}
          </div>
        )}
      </div>
      {g.leadershipContest && <ContestCard g={g} />}
      {isLeader(g) && (
        <button className="btn" style={{ width: '100%' }} onClick={() => useStore.getState().openModal({ kind: 'reshuffle' })}>
          Reshuffle The {inGovernment(g, me.party) ? 'Ministry' : 'Shadow Ministry'}
        </button>
      )}
      {isLeader(g) && (
        <button className="btn" style={{ width: '100%' }} onClick={() => useStore.getState().openModal({ kind: 'candidates' })}>
          🗳️ Plan Where The Party Stands
        </button>
      )}
      {isLeader(g) && JUR.mmp && me.party !== 'IND' && (
        <div className="card">
          <span className="section-title">Our Bloc</span>
          <p className="tiny muted" style={{ margin: '2px 0 6px' }}>Which side the party counts with in the polls and in talks to form a government.</p>
          <BlocPicker
            value={blocOfParty(me.party)}
            onChange={(b) =>
              act((d) => {
                const p = d.parties[me.party];
                if (!p || blocOfParty(me.party) === b) return;
                p.mmpBloc = b;
                syncPollParties(d);
                news(d, { outlet: 'The National Ledger', headline: `${p.name} ${b === 'none' ? 'declares itself unaligned, open to talks with either side' : `moves to the ${b === 'left' ? 'Left' : 'Right'} bloc`}`, tone: 'neutral' });
              })
            }
          />
        </div>
      )}
      {isLeader(g) && <ActionSection g={g} title="Leading The Party: Unity" cats={['Leadership']} />}
      <ActionSection g={g} title="Party Actions" cats={['Party Actions']} />
      <ActionSection g={g} title="Defect To Another Party" cats={['Defection']} defaultOpen={false} />
      <ActionSection g={g} title="Resignation Options" cats={['Resignation']} defaultOpen={false} />
      <div className="card">
        <span className="section-title">{govt ? 'Ministry' : 'Shadow Ministry'}</span>
        {front.length === 0 && <div className="small muted">Your party has no frontbench in the House.</div>}
        {front.map((m) => (
          <div key={m.role} className="row between small kv">
            <span className="muted">{m.role}</span>
            <PersonLink id={m.personId} />
          </div>
        ))}
      </div>
    </div>
  );
}

function PreselRaces() {
  const g = useStore((s) => s.game)!;
  const openWiki = useStore((s) => s.openWiki);
  const races = myContests(g);
  if (!races.length) return null;
  return (
    <div className="card">
      <span className="section-title">Preselection Races</span>
      {races.map((c) => {
        const sh = preselShares(c);
        return (
          <div key={c.id} className="presel-race">
            <div className="row between small">
              <button className="wlink" onClick={() => openWiki(`seat:${c.seatId}`)}><b>{SEAT_BY_ID[c.seatId].name}</b></button>
              <span className="tiny muted">Ballot {fmtDate(c.ballotDate, { day: 'numeric', month: 'short' })}</span>
            </div>
            {[...c.contenders].sort((a, b) => b.support - a.support).map((x) => {
              const p = g.people[x.personId];
              const ours = x.personId === g.player.personId || protegeIds(g).includes(x.personId);
              return (
                <div key={x.personId} className="mini-skill">
                  <span className={`small ${ours ? '' : 'muted'}`} style={{ fontWeight: ours ? 700 : 400 }}>
                    {p ? fullName(p) : '—'}
                    {p?.isPlayer ? ' (you)' : protegeIds(g).includes(x.personId) ? ' (protégé)' : ''}
                  </span>
                  <Bar value={sh[x.personId] * 100} color={ours ? 'var(--party)' : '#9aa7a1'} />
                  <b className="num tiny">{Math.round(sh[x.personId] * 100)}%</b>
                </div>
              );
            })}
            <div className="tiny muted">Estimated branch support; the ballot has 150–570 voters.</div>
          </div>
        );
      })}
    </div>
  );
}

export function SeatTab({ seatId }: { seatId: string | null }) {
  const g = useStore((s) => s.game)!;
  const open = useStore((s) => s.openModal);
  const act = useStore((s) => s.act);
  const proj = useProjection(g);
  const me = g.people[g.player.personId];
  const id = seatId ?? me.seatId;
  if (!id) return <div className="empty small">Select a seat on the map.</div>;
  const d = SEAT_BY_ID[id];
  const s = g.seats[id];
  const last = lastFederal(g)!.seats[id];
  const o = proj[id];
  const w = { ...g.national.salience } as Record<string, number>;
  w.housing += d.demo.renters / 12;
  w.transport += d.cls === 'outer' ? 2 : d.cls === 'rural' ? 1 : 0;
  w.crime += d.cls === 'outer' || d.cls === 'provincial' ? 1 : 0;
  w.climate += d.demo.degree / 15 - 1;
  w.welfare += d.demo.income < 95 ? 1.5 : 0;
  const topIssues = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => ISSUES.find((i) => i.id === k)?.name);
  const mine = id === me.seatId;
  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="card">
        <div className="row between">
          <b style={{ fontSize: 16 }}><SeatLink id={id} /></b>
          <span className="small muted">{d.state}</span>
        </div>
        <div className="small">Member: <PersonLink id={s.memberId} /> <span className="muted">({g.parties[s.holder]?.short})</span></div>
        <div className="small">Margin: {(() => { const h = heldSeat(g, id); return h.margin !== undefined ? `${h.margin.toFixed(1)}% vs ${g.parties[h.vs ?? '']?.short ?? h.vs}${h.notional ? ' (notional, on new boundaries)' : ''}` : '—'; })()}</div>
        <div className="small muted">{d.region} · {d.enrolment.toLocaleString()} enrolled</div>
        {s.retiring && <div className="chip" style={{ marginTop: 6 }}>Sitting member retiring</div>}
        <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
          <button className={`btn sm ${(g.player.targets ?? []).includes(id) ? 'primary' : ''}`} onClick={() => act((d) => toggleTarget(d, id))} aria-pressed={(g.player.targets ?? []).includes(id)}>
            {(g.player.targets ?? []).includes(id) ? '★ Target Seat' : '☆ Mark As Target'}
          </button>
          <button className="btn sm" onClick={() => open({ kind: 'action', id: 'barnstorm', preset: { seats: [id] } })}>🚌 Campaign Here</button>
          <button className="btn sm" onClick={() => open({ kind: 'action', id: 'advertising', preset: { seats: [id] } })}>📺 Advertise</button>
        </div>
        {(g.player.targets ?? []).length > 0 && <div className="tiny muted" style={{ marginTop: 4 }}>{(g.player.targets ?? []).length} target seat{(g.player.targets ?? []).length === 1 ? '' : 's'}: add them all at once with ★ Targets in any campaign action.</div>}
      </div>
      {!!JUR.hareClark && d.electorate && <HcTicket g={g} seatId={id} proj={proj} />}
      {!!JUR.hareClark && d.electorate ? null : JUR.mmp || JUR.fptp ? (
        <FptpSeatPoll g={g} id={id} prim={o.prim} />
      ) : (
      <div className="card">
        <span className="section-title">{JUR.hareClark ? `${d.electorate} Polling (Projection)` : 'Local Polling (Projection)'}</span>
        {Object.entries(o.prim)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
          .map(([p, v]) => (
            <div key={p} className="mini-skill">
              <span className="small row" style={{ gap: 5 }}><PartyDot id={p} size={8} /> {g.parties[p]?.short ?? p}</span>
              <Bar value={v} max={60} color={partyColor(g, p)} />
              <b className="num tiny">{v.toFixed(0)}%</b>
            </div>
          ))}
        <div className="small" style={{ marginTop: 6 }}>
          {JUR.mmp || JUR.fptp ? 'Leading' : 'After preferences'}: <b style={{ color: partyColor(g, o.winner) }}>{g.parties[o.winner]?.short} {JUR.mmp || JUR.fptp ? '' : pct(o.tcp[0].pct)}</b> {JUR.mmp || JUR.fptp ? 'first past the post' : `vs ${g.parties[o.tcp[1].party]?.short}`}
        </div>
        <div className="tiny muted">Built from the poll average. Commission a seat poll for a fresh reading.</div>
      </div>
      )}
      <div className="card">
        <span className="section-title">Candidates at the Next Election</span>
        {Object.entries(s.candidates).map(([p, pid]) => (
          <div key={p} className="row small kv" style={{ gap: 6 }}>
            <PartyDot id={p} size={8} />
            <PersonLink id={pid} />
            <span className="muted tiny">{g.parties[p]?.short}</span>
          </div>
        ))}
      </div>
      <div className="card">
        <span className="section-title">Electorate Profile (Estimated)</span>
        <div className="row between small kv"><span>Median Age</span><b className="num">{d.demo.medianAge}</b></div>
        <div className="row between small kv"><span>Renting</span><b className="num">{d.demo.renters}%</b></div>
        <div className="row between small kv"><span>Born Overseas</span><b className="num">{d.demo.bornOverseas}%</b></div>
        <div className="row between small kv"><span>University Degree</span><b className="num">{d.demo.degree}%</b></div>
        <div className="small" style={{ marginTop: 6 }}>Top local issues: {topIssues.join(', ')}</div>
      </div>
      {mine && isMP(g) && (
        <div className="card">
          <span className="section-title">Your Electorate Office</span>
          <div className="small">4 staff · $1.2m office budget · {120 + (g.week % 40) * 3} open casework files</div>
          <button className="btn sm" style={{ marginTop: 6 }} onClick={() => open({ kind: 'action', id: 'mobileOffice' })}>
            <Icon name="pin" size={14} /> Run a Mobile Office
          </button>
        </div>
      )}
    </div>
  );
}

function ContestCard({ g }: { g: GameState }) {
  const c = g.leadershipContest!;
  const openModal = useStore((s) => s.openModal);
  const me = g.people[g.player.personId];
  const mine = c.candidates.includes(me.id) || (!!c.championId && c.candidates.includes(c.championId));
  const weeks = Math.max(0, c.stageEnds - g.week);
  const stage = c.stage === 'nominations' ? 'Nominations open' : c.stage === 'caucus' ? 'Caucus campaign' : "Members' ballot";
  return (
    <div className="card contest-card">
      <div className="row between">
        <b className="small">{g.parties[c.party]?.name} leadership contest</b>
        <span className="chip">{stage}</span>
      </div>
      <div className="tiny muted" style={{ margin: '4px 0 8px' }}>
        {c.stage === 'nominations' ? 'Waiting on nominations.' : `${weeks} week${weeks === 1 ? '' : 's'} until the ${c.stage === 'caucus' ? 'caucus ballot' : 'result'}.`} {c.labor ? 'Labor rules: top two from the caucus go to the members, counted 50/50.' : 'Decided by the party room.'}
      </div>
      {c.candidates.map((id) => {
        const p = g.people[id];
        return (
          <div key={id} className="row" style={{ gap: 8, padding: '4px 0' }}>
            <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={30} rounded="circle" />
            <span className="grow small">
              <PersonLink id={id} />
              {p.isPlayer ? ' (you)' : ''}
            </span>
            {c.caucusShare?.[id] !== undefined && <span className="tiny muted num">caucus {c.caucusShare[id].toFixed(0)}%</span>}
          </div>
        );
      })}
      {c.stage !== 'nominations' && (
        <button className="btn primary" style={{ width: '100%', marginTop: 8 }} onClick={() => openModal({ kind: 'warRoom' })}>
          Open The War Room
        </button>
      )}
      {mine && c.stage !== 'nominations' && (
        <>
          <div className="tiny muted" style={{ marginTop: 6 }}>Your campaign: colleagues {c.effort.caucus.toFixed(1)} · members {c.effort.members.toFixed(1)}</div>
          <ActionSection g={g} title="Campaign" cats={['Leadership Contest']} />
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ parliament
function nextDivisions(date: string) {
  const d = new Date(date + 'T00:00:00Z');
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
  return last.toISOString().slice(0, 10);
}

function ParliamentTab() {
  const g = useStore((s) => s.game)!;
  const open = useStore((s) => s.openModal);
  const me = g.people[g.player.personId];
  const live = g.bills.filter((b) => billActive(b) && b.area);
  const mine = live.filter((b) => b.playerBill || b.champion === me.id);
  const recent = g.bills.filter((b) => b.area && ['assent', 'defeated'].includes(b.stage)).slice(0, 4);
  const commitments = (g.player.commitments ?? []).filter((c) => c.status === 'open');
  const sitting = isSittingWeek(g.date) && g.phase === 'term';
  const budgetLive = !!g.budgetDraft && !g.budgetDraft.delivered && budgetDecider(g);
  const stageName = (st: string) => (st === 'committee' ? 'Committee' : st === 'debate' ? 'Debate' : st === 'introduced' ? 'Introduced' : (STAGES.find((x) => x.id === st)?.label ?? st));
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="card pt-status">
        <div className="row between">
          <b>{isMP(g) ? (me.seatId?.startsWith('list-') ? 'List MP' : `Member for ${SEAT_BY_ID[me.seatId!]?.name}`) : senatorTitle(me) && me.senate ? senatorTitle(me) : 'Not in Parliament'}</b>
          <span className={`chip ${sitting ? 'pos' : ''}`}>{sitting ? 'Sitting this week' : 'Not sitting'}</span>
        </div>
        <div className="tiny muted" style={{ marginTop: 4 }}>
          {g.phase === 'term' ? `Next divisions: ${fmtDate(nextDivisions(g.date), { day: 'numeric', month: 'long' })}` : 'Parliament is prorogued for the campaign'} · {live.length} bill{live.length === 1 ? '' : 's'} before Parliament
          {mine.length ? ` · ${mine.length} of yours` : ''}
        </div>
        {!isMP(g) && <div className="tiny" style={{ marginTop: 6 }}>You can still draft legislation: ask a minister or a crossbencher to sponsor it, or make it a policy promise.</div>}
      </div>
      <button className="pt-hero" onClick={() => open({ kind: 'billWizard' })}>
        <span className="pt-hero-ico">✍️</span>
        <span>
          <b>Draft A Bill</b>
          <small>Choose from 60+ costed federal policies or a ready-made package</small>
        </span>
      </button>
      <div className="pt-row">
        <button className="btn" onClick={() => open({ kind: 'laws' })}>📜 Bills And Laws</button>
        <button className={`btn ${budgetLive ? 'primary' : ''}`} onClick={() => open({ kind: 'budget' })}>🏛️ Budget{budgetLive ? ' (Drafting)' : ''}</button>
        <button className="btn" onClick={() => open({ kind: 'treasury' })}>💵 Treasury</button>
        <button className="btn" onClick={() => open({ kind: 'stats' })}>📊 Statistics</button>
      </div>
      <MoodCard g={g} />
      <div className="col" style={{ gap: 6 }}>
        <div className="section-title" style={{ margin: 0 }}>Before Parliament</div>
        {live.length === 0 && <div className="small muted">No bills are before Parliament.</div>}
        {live.slice(0, 6).map((b) => {
          const est = estimateVotes(g, b);
          const pass = est.house.ayes > est.house.noes && est.senate.ayes > est.senate.noes;
          return (
            <button key={b.id} className="pt-bill" onClick={() => open({ kind: 'laws' })} style={{ borderLeftColor: partyColor(g, b.party) }}>
              <span className="pt-bill-title">
                {areaOfIcon(b.area)} {b.title}
                {(b.playerBill || b.champion === me.id) && <span className="chip pos tiny-chip">Yours</span>}
              </span>
              <span className="tiny muted">
                {stageName(b.stage)}
                {b.track === 'fast' ? ' · fast-tracked' : b.track === 'inquiry' ? ' · inquiry' : ''} · House {est.house.ayes}–{est.house.noes}{JUR.unicameral ? '' : ` · Senate ${est.senate.ayes}–${est.senate.noes}`}
                <b className={pass ? 'pos-t' : 'neg-t'}> · {pass ? 'on track' : 'short'}</b>
              </span>
            </button>
          );
        })}
      </div>
      {commitments.length > 0 && (
        <div className="col" style={{ gap: 6 }}>
          <div className="section-title" style={{ margin: 0 }}>Your Commitments</div>
          {commitments.map((c) => {
            const pre = commitmentBill(g, c);
            const bill = c.billId ? g.bills.find((b) => b.id === c.billId) : undefined;
            const when = c.kind === 'introduce' ? `by ${fmtDate(c.due, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'at the next vote';
            const cta = pre ? (pre.tabled ? `Tabled as the ${pre.tabled.title} · View →` : 'Table This Bill →') : bill ? 'View The Bill →' : '';
            const go = () => {
              if (pre && !pre.tabled) open({ kind: 'billWizard', preset: { picks: pre.picks, title: pre.title, note: pre.note } });
              else open({ kind: 'laws' });
            };
            return (
              <button key={c.id} className={`pt-commit ${cta ? 'go' : ''}`} onClick={cta ? go : undefined} disabled={!cta}>
                <b className="small">{c.text}</b>
                <span className="tiny muted">
                  For {c.fromName} · {when}
                </span>
                {cta && <span className="pt-commit-cta">{cta}</span>}
              </button>
            );
          })}
        </div>
      )}
      <RequestToggles g={g} />
      {otherJurs(asJur(g.settings.jurisdiction)).map((target) => (
        <div key={target} className="card row between" data-noloc>
          <div>
            <b className="small">{target === 'federal' ? 'Federal Politics' : `${JUR_SHORT[target]} Politics`}</b>
            <div className="tiny muted">{target === 'federal' ? 'Resign and run for a seat in the House of Representatives.' : `Resign and run for a seat in the ${JUR_NAME[target]} Legislative Assembly.`}</div>
          </div>
          <button className="btn sm" onClick={() => open({ kind: 'careerMove', target })}>
            {`Move To ${JURISDICTIONS[target].street.replace(/ Street$/, ' St')}`}
          </button>
        </div>
      ))}
      <div className="col" style={{ gap: 10 }}>
        <div className="section-title" style={{ margin: 0 }}>Parliamentary Actions</div>
        <ActionSection g={g} title="In The House" cats={['Parliament']} />
      </div>
      {recent.length > 0 && (
        <div className="col" style={{ gap: 4 }}>
          <div className="section-title" style={{ margin: 0 }}>Recent Results</div>
          {recent.map((b) => (
            <div key={b.id} className="row between small">
              <span className="grow">{b.title}</span>
              <span className={`chip ${b.stage === 'assent' ? 'pos' : 'neg'}`}>{b.stage === 'assent' ? 'Law' : 'Defeated'}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
/** How safe the party leader is: leaks, white-anting, stalking horses and coups. */
function LeadershipWatch({ g, partyId }: { g: GameState; partyId: string }) {
  const openModal = useStore((s) => s.openModal);
  const key = partyId === 'LNP' ? 'LIB' : partyId;
  const st = plotStatus(g, key);
  const leader = g.people[g.leaders[key]];
  if (!leader) return null;
  const steps = PLOT_STAGES;
  const stab = leadershipStability(g, key);
  const unity = Math.round(g.partyOrg?.[key]?.stability ?? 72);
  return (
    <div className="card plot-card">
      <div className="row between">
        <span className="section-title" style={{ margin: 0 }}>Leadership Stability</span>
        <span className={`chip ${st.stage >= 3 ? 'neg' : st.stage === 0 ? 'pos' : ''}`}>{st.label}</span>
      </div>
      <div className="mini-skill" title="0 = finished, 100 = unassailable. Falls with plotting (heat), a divided party room and each stage of a plot; recovers with time, unity moves and wins.">
        <span className="small">Stability</span>
        <Bar value={stab} max={100} color={stab < 40 ? 'var(--bad)' : stab < 65 ? 'var(--wattle, #d9a514)' : undefined} />
        <b className="num tiny">{stab}</b>
      </div>
      <div className="mini-skill">
        <span className="small">Party Unity</span>
        <Bar value={unity} max={100} />
        <b className="num tiny">{unity}</b>
      </div>
      {st.plotter && st.stage >= 3 && <div className="tiny">Challenger: <b>{fullName(st.plotter)}</b>{(g.plots?.[key]?.plotters?.length ?? 0) > 1 ? ` with ${(g.plots?.[key]?.plotters ?? []).filter((id) => id !== st.plotter?.id).map((id) => fullName(g.people[id])).slice(0, 3).join(', ')}` : ''}{g.plots?.[key]?.secondStrike ? ' (second strike looming)' : ''}</div>}
      <div className="plot-steps" aria-label={`Stage ${st.stage} of 4`}>
        {steps.map((s, i) => (
          <span key={s} className={i <= st.stage ? (i >= 3 ? 'on hot' : 'on') : ''}>{s}</span>
        ))}
      </div>
      {leader.isPlayer && (
        <button className={`btn sm ${st.stage >= 1 ? 'primary' : ''}`} style={{ width: '100%', margin: '4px 0' }} onClick={() => openModal({ kind: 'numbers' })}>
          Count the Numbers{st.stage >= 1 ? ` · ${countNumbers(g, key).forL} of ${countNumbers(g, key).total} with you` : ''}
        </button>
      )}
      <div className="tiny muted">
        {st.stage === 0
          ? `${leader.isPlayer ? 'Your' : `${fullName(leader)}'s`} leadership is secure for now. By-election losses, defeats and falling polls change that quickly.`
          : `${st.faction ? `The ${st.faction}` : 'Disgruntled MPs'} ${st.stage === 1 ? 'are leaking' : st.stage === 2 ? 'are white-anting the leader' : st.stage === 3 ? 'ran a stalking horse' : 'are moving on the leadership'}${st.reasons[0] ? `, after ${st.reasons[0]}` : ''}.`}
      </div>
    </div>
  );
}

/** Switch off the asks that land in the inbox: donation offers, and commitments wanted by lobby groups and unions. */
function RequestToggles({ g }: { g: GameState }) {
  const act = useStore((s) => s.act);
  const mute = g.player.muteRequests ?? {};
  const rows: { key: 'donations' | 'commitments' | 'caucus'; label: string; desc: string }[] = [
    { key: 'caucus', label: 'Caucus Meetings', desc: 'The monthly and quarterly party-room meetings. Off: you skip them, and the leadership settles bills and motions without you.' },
    { key: 'commitments', label: 'Commitment Requests', desc: 'Lobby groups, unions and third parties asking you to commit to legislation or a position in return for money, volunteers or an endorsement.' },
    { key: 'donations', label: 'Donation Offers', desc: 'Donors and lobbyists offering money to your campaign, often with strings attached.' },
  ];
  const all = rows.every((r) => mute[r.key]);
  return (
    <div className="card req-card">
      <div className="row between">
        <span className="section-title" style={{ margin: 0 }}>Requests And Offers</span>
        <button className="btn sm" onClick={() => act((d) => { d.player.muteRequests = all ? {} : { donations: true, commitments: true, caucus: true }; })}>{all ? 'Allow All' : 'Block All'}</button>
      </div>
      {rows.map((r) => {
        const on = !mute[r.key];
        return (
          <div key={r.key} className="req-row">
            <div className="grow">
              <b className="small">{r.label}</b>
              <div className="tiny muted">{r.desc}</div>
            </div>
            <button
              className={`req-switch ${on ? 'on' : ''}`}
              role="switch"
              aria-checked={on}
              aria-label={`${r.label}: ${on ? 'allowed' : 'blocked'}`}
              onClick={() => act((d) => { d.player.muteRequests = { ...(d.player.muteRequests ?? {}), [r.key]: on }; })}
            >
              <i />
              <span>{on ? 'On' : 'Off'}</span>
            </button>
          </div>
        );
      })}
      <div className="tiny muted">Blocked requests stop arriving. Commitments you have already made still stand. Caucus pop-outs can also be set to decide for you from inside a meeting.</div>
    </div>
  );
}

function areaOfIcon(id?: string) {
  return areaOfPolicy(id)?.icon ?? '📘';
}

/** Hare-Clark: the electorate's members and the tickets, as the projection stands (like a Senate ticket). */
function HcTicket({ g, seatId, proj }: { g: GameState; seatId: string; proj: ReturnType<typeof useProjection> }) {
  const o = hcOutlook(g, seatId, proj);
  if (!o) return null;
  return (
    <div className="card">
      <span className="section-title">{o.electorate}: {o.k} Members (Hare-Clark)</span>
      <HcMyChance g={g} o={o} />
      <HcQuotaBars g={g} o={o} />
      <span className="section-title" style={{ marginTop: 8 }}>The Tickets</span>
      <HcTickets g={g} o={o} />
    </div>
  );
}

/**
 * First past the post (New Zealand's electorates): the candidates' projected electorate vote, who
 * leads and by how much; under MMP, the projected party vote in the electorate as well.
 */
function FptpSeatPoll({ g, id, prim }: { g: GameState; id: string; prim: Record<string, number> }) {
  const s = g.seats[id];
  const rows = Object.entries(prim).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const [lead, second] = rows;
  const avg = pollAverage(g);
  const pv = JUR.mmp ? Object.entries(seatPartyVote(id, avg.primary as Record<string, number>, false, g)).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).slice(0, 7) : [];
  const person = (party: string) => g.people[s.candidates[party] ?? ''];
  return (
    <div className="card fpp-poll">
      <span className="section-title">{JUR.mmp ? '\u2060Electorate Vote' : 'Local Polling'} (Projection)</span>
      {rows.map(([p, v]) => {
        const c = person(p);
        return (
          <div key={p} className="fpp-row">
            {c ? <Avatar spec={c.avatar} party={partyColor(g, p)} size={30} rounded="circle" /> : <span className="fpp-noav" style={{ background: partyColor(g, p) }} />}
            <span className="fpp-who">
              <b>{c ? fullName(c) : g.parties[p]?.short ?? p}</b>
              <small>{p === 'IND' ? 'Independent' : g.parties[p]?.short ?? p}{c && c.id === s.memberId ? ' · MP' : ''}</small>
            </span>
            <span className="fpp-bar">
              <i style={{ width: `${Math.min(100, (v / Math.max(1, lead[1])) * 100)}%`, background: partyColor(g, p) }} />
            </span>
            <b className="num fpp-pct">{v.toFixed(0)}%</b>
          </div>
        );
      })}
      {lead && second && (
        <div className="small fpp-lead" style={{ borderLeftColor: partyColor(g, lead[0]) }}>
          <b style={{ color: partyColor(g, lead[0]) }}>{person(lead[0]) ? fullName(person(lead[0])) : g.parties[lead[0]]?.short}</b> leads by {(lead[1] - second[1]).toFixed(1)} points: most votes wins the electorate.
        </div>
      )}
      {pv.length > 0 && (
        <>
          <span className="section-title" style={{ marginTop: 10 }}>{'\u2060Party Vote'} (Projection)</span>
          {pv.map(([p, v]) => (
            <div key={'pv' + p} className="mini-skill">
              <span className="small row" style={{ gap: 5 }}>
                <PartyDot id={p} size={8} /> {g.parties[p]?.short ?? p}
              </span>
              <Bar value={v} max={60} color={partyColor(g, p)} />
              <b className="num tiny">{v.toFixed(0)}%</b>
            </div>
          ))}
        </>
      )}
      <div className="tiny muted">Built from the poll average. Commission a seat poll for a fresh reading.</div>
    </div>
  );
}

/** MMP: the player's place on the party list, where the list is expected to stop, and lobbying for a higher place. */
function ListCard({ g }: { g: GameState }) {
  const openWiki = useStore((s) => s.openWiki);
  const me = g.people[g.player.personId];
  const mine = myListPlace(g);
  const cut = listCutoff(g, me.party);
  const list = partyList(g, me.party);
  return (
    <div className="card list-card">
      <div className="row between">
        <span className="section-title">Party List {g.partyLists ? '(Locked In)' : '(Provisional)'}</span>
        <button className="link small" onClick={() => openWiki(`partylist:${me.party}`)}>Full list</button>
      </div>
      {mine ? (
        <div className="list-place">
          <b className="num" style={{ color: partyColor(g, me.party) }}>#{mine.place}</b>
          <span className="small">
            of {mine.of} on the {g.parties[me.party]?.short} list
            <span className="tiny muted" style={{ display: 'block' }}>
              {!cut ? 'The party is polling under the 5% threshold: no list place elects anyone yet.' : mine.place <= cut ? `Projected to elect about ${cut}: you are inside the line.` : `Projected to elect about ${cut}: ${mine.place - cut} places to climb.`}
            </span>
          </span>
        </div>
      ) : (
        <div className="small muted">You are not on the list. {list.length ? 'Some MPs in safe electorates are left off, expected to hold their seats.' : ''}</div>
      )}
      <div className="list-top">
        {list.slice(0, 5).map((e, i) => (
          <div key={e.id} className="tiny row" style={{ gap: 6 }}>
            <span className="num muted" style={{ width: 18 }}>{i + 1}</span>
            <PersonLink id={e.id} />
            <span className="muted grow" style={{ textAlign: 'right' }}>{e.note}</span>
          </div>
        ))}
      </div>
      {!g.partyLists && mine && <ActionSection g={g} title="Campaign For Your Place" ids={['listLobby']} defaultOpen={false} />}
    </div>
  );
}
