import { treasury } from '../engine/treasury';
import type { FlowKey } from '../engine/flows';
import type { TipRows } from './TipLayer';
import { useState } from 'react';
import { JUR, JURISDICTIONS } from '../engine/jur';
import { JUR_NAME, JUR_ORDER } from './jurs';
import type { JurId } from '../engine/jur';
import { LogoMark } from './Logo';
import { useStore, LEFT_TABS, RIGHT_TABS, type LeftTab, type RightTab } from '../store';
import { Avatar } from './Avatar';
import { partyColor } from './common';
import { money } from '../engine/helpers';
import { skipTime } from '../screens/GameScreen';
import { daysUntilElection } from '../engine/tick';
import { isSittingWeek, projectedWeek } from '../engine/actions';
import { fmtDate } from '../engine/setup';
import { AusFlag } from './PartyTable';
import { Glyph } from './Glyph';
import { bn, nationFigures } from './nationData';
import { levelFromEconomy, ECON_LEVELS } from '../engine/nation';
import { abbr } from './SeatCard';
import type { GameState } from '../engine/types';
import { Dropdown } from './Dropdown';
import { QuickStats } from './QuickStats';

/** The second row: every screen the player needs, each on a key (HOI4 style). */
export const TOP_TABS = [
  { id: 'inbox', label: 'Inbox', icon: 'inbox', key: 'Q', tip: 'Messages from your office, colleagues and the press. Decisions wait here until you answer them.' },
  { id: 'decisions', label: 'Events and Decisions', icon: 'decision', key: 'W', tip: 'Everything waiting on you, the decisions you can take, and what has happened lately.' },
  { id: 'jobs', label: 'Jobs and Career', icon: 'career', key: 'E', tip: 'Outside jobs, preselection, and your next career move.' },
  { id: 'uscamp', label: 'Campaign HQ', icon: 'vote', key: 'O', tip: 'Your primary campaign: the polls, money, endorsements and turnout operation, and the openings in your state.' },
  { id: 'local', label: 'Local Elections', icon: 'vote', key: 'O', tip: 'The municipal and county (regional) councils: the next local elections, your local campaign and the results.' },
  { id: 'polls', label: 'Polls', icon: 'chart', key: 'R', tip: 'The Polling Centre: voting intention, leaders, trends and seat projections.' },
  { id: 'parliament', label: 'Parliament', icon: 'parliament', key: 'T', tip: 'Swap the map for the chamber, and back again.' },
  { id: 'party', label: 'Party', icon: 'party', key: 'Y', tip: 'Your party: its leader, factions, funds and stability.' },
  { id: 'wiki', label: 'Pollypedia', icon: 'book', key: 'U', tip: 'The encyclopedia of every person, party, seat and election in the game.' },
  { id: 'times', label: 'Election Results Archive', icon: 'archive', key: 'I', tip: 'The Elected Times: every election result, past and present.' },
] as const;

export const LEFT_INFO: Record<LeftTab, { icon: string; key: string; tip: string }> = {
  Seats: { icon: 'vote', key: 'F4', tip: 'Every seat, by region, with its margin and member. Click one to see it on the map.' },
  Parties: { icon: 'party', key: 'Shift+F1', tip: 'Every party: seats held, poll share and leader.' },
  People: { icon: 'people', key: 'Shift+F2', tip: 'Your contacts, the press gallery and the organisations that matter.' },
  Laws: { icon: 'gavel', key: 'Shift+F3', tip: 'Bills before Parliament and the laws in force.' },
  Projects: { icon: 'road', key: 'Shift+F4', tip: 'Infrastructure and programs underway in each seat.' },
};
export const RIGHT_INFO: Record<RightTab, { icon: string; key: string; label: string; tip: string }> = {
  Player: { icon: 'bolt', key: 'F2', label: 'Actions', tip: 'Your week: hours, energy and every action you can take. Start here.' },
  Calendar: { icon: 'archive', key: 'F3', label: 'Calendar', tip: 'Sitting weeks, Budget day and every election coming up.' },
  Party: { icon: 'star', key: 'Y', label: 'Party', tip: 'Your party: its leader, factions, funds and stability.' },
  MP: { icon: 'parliament', key: 'Shift+F5', label: 'Parliament', tip: 'Your work in Parliament: bills, votes and committees.' },
  Seat: { icon: 'flag', key: '', label: 'Seat', tip: 'The seat selected on the map: candidates, history and the local polls.' },
};

export function openTopTab(id: string) {
  const st = useStore.getState();
  switch (id) {
    case 'inbox':
      return st.openModal({ kind: 'inbox' });
    case 'decisions':
      return st.decOpen ? st.setDecOpen(false) : st.openModal({ kind: 'decisions' });
    case 'jobs':
      return st.openModal({ kind: 'jobs' });
    case 'uscamp':
      return st.openModal({ kind: 'usCampaign' });
    case 'local':
      return st.openModal({ kind: 'local' });
    case 'polls':
      return st.openModal({ kind: 'polls' });
    case 'parliament':
      st.openModal(null);
      return st.setView(st.view === 'parliament' ? 'map' : 'parliament');
    case 'party':
      st.openModal(null);
      return st.setRightTab(st.rightTab === 'Party' ? null : 'Party');
    case 'wiki':
      return st.openWiki('main');
    case 'times':
      return st.openModal({ kind: 'times' });
    case 'menu':
      return st.openModal({ kind: 'menu' });
  }
}

/** A party's emblem: its abbreviation on a disc of the party colour. */
export function PartyEmblem({ id, size = 30, tip = true }: { id: string; size?: number; tip?: boolean }) {
  const g = useStore((s) => s.game)!;
  const ab = abbr(g, id);
  return (
    <span className="party-emblem" style={{ width: size, height: size, fontSize: size * (ab.length > 3 ? 0.27 : ab.length > 2 ? 0.33 : 0.4), background: partyColor(g, id) }} data-tip={tip ? g.parties[id]?.name ?? id : undefined}>
      {ab}
    </span>
  );
}

function Stat({ icon, label, value, tone, onClick, tip, keyHint, rows }: { icon: React.ReactNode; label: string; value: React.ReactNode; tone?: 'good' | 'bad'; onClick?: () => void; tip: string; keyHint?: string; rows?: TipRows }) {
  return (
    <button className={`tb-stat ${tone ?? ''}`} onClick={onClick} data-tip-title={`${label}: ${typeof value === 'string' ? value : ''}`} data-tip={tip} data-tip-key={keyHint} data-tip-rows={rows ? JSON.stringify(rows) : undefined} aria-label={label}>
      <span className="tb-stat-icon">{icon}</span>
      <span className="tb-stat-value num">{value}</span>
    </button>
  );
}

/** The money tooltip: what came in and went out last week and this week, and what the staff will spend next week. */
function moneyTip(g: GameState) {
  const L = g.player.ledger;
  const fmt = (v: number) => `${v < 0 ? '−' : '+'}${money(Math.abs(v))}`;
  const lines = (r: Record<string, number> | undefined, title: string) => {
    if (!r || !Object.keys(r).length) return [`${title}: nothing yet`];
    const inn = Object.entries(r).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const out = Object.entries(r).filter(([, v]) => v < 0).sort((a, b) => a[1] - b[1]);
    const tin = inn.reduce((a, [, v]) => a + v, 0);
    const tout = out.reduce((a, [, v]) => a + v, 0);
    return [
      `${title}: ${fmt(tin + tout)}`,
      `  Fundraised ${fmt(tin)}${inn.length ? ` (${inn.slice(0, 3).map(([k, v]) => `${k} ${fmt(v)}`).join(', ')})` : ''}`,
      `  Spent ${fmt(tout)}${out.length ? ` (${out.slice(0, 3).map(([k, v]) => `${k} ${fmt(v)}`).join(', ')})` : ''}`,
    ];
  };
  const p = projectedWeek(g);
  return [
    'Your campaign funds: fundraisers bring money in; advertising, events and polling spend it.',
    '',
    ...lines(L?.last, 'Last week'),
    ...lines(L?.now, 'This week so far'),
    '',
    `Next week, your staff's repeated actions: spend ${money(p.cost)}${p.income ? `, raise about ${money(p.income)}` : ''}`,
  ].join('\n');
}

/** This week's and last week's sources for a resource, biggest first. */
function flowRows(g: GameState, k: FlowKey, fmt: TipRows['fmt'], scale = 1): TipRows {
  const sec = (h: string, m?: Record<string, number>) => {
    const rows = Object.entries(m ?? {})
      .map(([l, v]) => [l, v * scale] as [string, number])
      .filter(([, v]) => Math.abs(v) >= (fmt === 'money' ? 1 : 0.05))
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
      .slice(0, 7);
    return { h, rows, total: rows.reduce((a, [, v]) => a + v, 0) };
  };
  return { fmt, sections: [sec('This week', g.player.flows?.now?.[k]), sec('Last week', g.player.flows?.last?.[k])] };
}

/** The books, line by line: what brings money in (green) and what takes it out (red). */
function bookRows(g: GameState, kind: 'rev' | 'spend' | 'net' | 'debt'): TipRows | undefined {
  let t: ReturnType<typeof treasury>;
  try {
    t = treasury(g);
  } catch {
    return undefined;
  }
  const top = (list: typeof t.income, sign: number, n: number) => list.slice(0, n).map((x) => [x.name, x.value * sign] as [string, number]);
  if (kind === 'rev') {
    const changes: [string, number][] = [];
    const jobs = t.income.find((x) => x.src === 'jobs');
    if (jobs && Math.abs(t.emp.delta) >= 0.5) changes.push([`Jobs ${t.emp.delta >= 0 ? 'gained' : 'lost'} since the start (${Math.round(Math.abs(t.emp.delta))}k)`, jobs.value * (1 - 1 / t.emp.ratio)]);
    for (const x of t.income.filter((y) => ['focus', 'decision', 'fund', 'reserves'].includes(y.src))) changes.push([x.name, x.value]);
    return { fmt: 'bn', sections: [{ h: 'Biggest sources', rows: top(t.income, 1, 6), total: t.revenue }, ...(changes.length ? [{ h: 'Moving it', rows: changes.slice(0, 6) }] : [])] };
  }
  if (kind === 'spend') {
    const extra = t.spend.filter((y) => ['focus', 'decision', 'project'].includes(y.src)).map((x) => [x.name, -x.value] as [string, number]);
    const savings = t.income.filter((y) => y.glyph === 'scissors').map((x) => [x.name, x.value] as [string, number]);
    return { fmt: 'bn', sections: [{ h: 'Biggest programs', rows: top(t.spend, -1, 6), total: -t.spending }, ...(extra.length + savings.length ? [{ h: 'Focuses, decisions and projects', rows: [...extra, ...savings].slice(0, 6) }] : [])] };
  }
  if (kind === 'net') return { fmt: 'bn', sections: [{ h: 'Revenue', rows: top(t.income, 1, 4), total: t.revenue }, { h: 'Expenditure', rows: top(t.spend, -1, 4), total: -t.spending }, { h: t.balance >= 0 ? 'Surplus' : 'Deficit', rows: [], total: t.balance }] };
  const interest = t.spend.find((x) => x.src === 'interest');
  return {
    fmt: 'bn',
    sections: [
      {
        h: 'This year',
        rows: [
          [t.balance >= 0 ? 'Surplus paying it down' : 'Deficit adding to it', -t.balance],
          ...(interest ? ([['Interest paid on it', -interest.value]] as [string, number][]) : []),
          ...(t.reserves > 0.05 ? ([['Cash reserves held', t.reserves]] as [string, number][]) : []),
          ...(t.fund > 0.05 ? ([['Wealth fund', t.fund]] as [string, number][]) : []),
        ],
      },
    ],
  };
}

export function integrityScore(v: number) {
  return Math.round(Math.max(-100, Math.min(100, (v - 50) * 2)));
}

export function TopBar() {
  const g = useStore((s) => s.game)!;
  const open = useStore((s) => s.openModal);
  const mapJur = useStore((s) => s.mapJur);
  const setMapJur = useStore((s) => s.setMapJur);
  const view = useStore((s) => s.view);
  const leftTab = useStore((s) => s.leftTab);
  const rightTab = useStore((s) => s.rightTab);
  const nationTab = useStore((s) => s.nationTab);
  const decOpen = useStore((s) => s.decOpen);
  const setLeft = useStore((s) => s.setLeftTab);
  const setRight = useStore((s) => s.setRightTab);
  const setNation = useStore((s) => s.setNationTab);
  const setSpeed = useStore((s) => s.setSpeed);
  const save = useStore((s) => s.save);
  const setScreen = useStore((s) => s.setScreen);
  const [quit, setQuit] = useState(false);
  const me = g.people[g.player.personId];
  const color = partyColor(g, me.party);
  const unread = g.inbox.filter((m) => !m.read).length;
  const pending = g.inbox.filter((m) => m.kind === 'challenge' && !m.resolved).length;
  const energy = Math.max(0, Math.min(100, g.player.energy));
  const C = 2 * Math.PI * 12;
  const days = Math.max(0, Math.round(daysUntilElection(g)));
  const f = nationFigures(g);
  const econLevel = g.nation?.econLevel ?? levelFromEconomy(g.national.economy.growth, g.national.economy.unemployment);
  const integ = integrityScore(g.player.stats.integrity);
  const status = g.phase === 'campaign' ? `Campaign · ${days} days to go` : `${isSittingWeek(g.date) ? 'Sitting' : 'Not Sitting'} · Election in ${days} days`;
  const home = (g.settings.jurisdiction ?? 'federal') as JurId;
  const leader = me.id === g.leaders[me.party];

  return (
    <header className="topbar hoi">
      <div className="tb-row1">
        <button className={`tb-flag ${nationTab ? 'on' : ''}`} onClick={() => setNation(nationTab ? null : 'overview')} data-tip-title="Political Screen" data-tip="Your jurisdiction at a glance: the government, its ministers, political focus, internal factions, the economy and spending. Stays open beside the map." data-tip-key="F1" aria-label="Political screen">
          <span className="tb-flag-art"><AusFlag width={34} /></span>
        </button>
        <button className="tb-face" onClick={() => open({ kind: 'profile' })} data-tip-title="Your Profile" data-tip={`Energy ${Math.round(energy)}%: actions use it up, and it refills each week. Political capital ${g.player.pc}: you gain 10 a week, and focuses, decisions and leadership moves spend it. Below: where your political capital came from and went.`} data-tip-rows={JSON.stringify(flowRows(g, 'pc', 'n'))} aria-label="Your profile">
          <svg width="30" height="30" viewBox="0 0 30 30" className="ring">
            <circle cx="15" cy="15" r="12" fill="none" stroke="#e4e4e4" strokeWidth="3" />
            <circle cx="15" cy="15" r="12" fill="none" stroke="#111" strokeWidth="3" strokeDasharray={`${(energy / 100) * C} ${C}`} transform="rotate(-90 15 15)" />
          </svg>
          <span className="tb-face-img"><Avatar spec={me.avatar} party={color} size={22} rounded="circle" /></span>
          <span className="tb-face-stats">
            <span><Glyph name="bolt" size={10} /> {Math.round(energy)}%</span>
            <span><Glyph name="columns" size={10} /> {g.player.pc}</span>
          </span>
        </button>
        <div className="tb-stats">
          <Stat icon={<PartyEmblem id={me.party} size={17} tip={false} />} label="Party Support" value={`${f.support.toFixed(1)}%`} onClick={() => open({ kind: 'polls' })} tip={`${g.parties[me.party]?.name ?? 'Your party'} in the poll average. Click for the Polling Centre.`} keyHint="R" />
          <Stat icon={<Glyph name="scale" size={14} />} label="Stability" value={`${f.stability}%`} tone={f.stability < 45 ? 'bad' : undefined} onClick={() => setRight('Party')} tip="How secure the party leadership is. Low stability invites leaks, plots and challenges." keyHint="Y" />
          <Stat icon={<Glyph name="shield" size={14} />} label="Integrity" value={`${integ > 0 ? '+' : integ < 0 ? '−' : ''}${Math.abs(integ)}`} tone={integ < -20 ? 'bad' : undefined} onClick={() => open({ kind: 'integrity' })} tip="From −100 to +100. Scandals, spin and dark arts push it down; candour and clean campaigning lift it. Low integrity makes scandals stick." keyHint="Shift+F7" rows={flowRows(g, 'integrity', 'n1', 2)} />
          <Stat icon={<Glyph name="coin" size={14} />} label="Money" value={money(g.player.money)} onClick={() => open({ kind: 'money' })} tip="Your campaign funds: fundraisers bring money in; advertising, events and polling spend it." rows={flowRows(g, 'money', 'money')} />
          <Stat icon={<Glyph name="people" size={14} />} label="Volunteers" value={g.player.volunteers.toLocaleString()} tip={`Volunteers multiply canvassing and local campaigning. 0 to 3 join each week. Cap: ${leader ? '1,000 as party leader' : '150, rising to 1,000 if you lead the party'}.`} rows={flowRows(g, 'volunteers', 'n')} />
        </div>
        <div className="grow" />
        <div className="tb-stats tb-fiscal">
          <Stat icon={<Glyph name="debt" size={14} />} label="Debt" value={bn(f.debtBn)} onClick={() => setNation('budget')} tip={`Government debt: ${f.debtPct.toFixed(0)}% of ${JUR.state ? 'GSP' : 'GDP'}. Deficits add to it; interest on it eats into every Budget.`} rows={bookRows(g, 'debt')} />
          <Stat icon={<Glyph name="up" size={14} />} label="Revenue" value={bn(f.revenue)} onClick={() => setNation('budget')} tip="What the government collects in a year, mostly in tax. Shift+F6 opens the Treasury." rows={bookRows(g, 'rev')} />
          <Stat icon={<Glyph name="down" size={14} />} label="Expenditure" value={bn(f.spending)} onClick={() => setNation('budget')} tip="What the government spends in a year." rows={bookRows(g, 'spend')} />
          <Stat icon={<Glyph name="balance" size={14} />} label={f.balance >= 0 ? 'Surplus' : 'Deficit'} value={bn(f.balance, true)} tone={f.balance < 0 ? 'bad' : 'good'} onClick={() => setNation('overview')} tip={`Revenue less spending this year. The economy: ${ECON_LEVELS[econLevel]?.name}.`} rows={bookRows(g, 'net')} />
        </div>
        <div className="tb-stats tb-fiscal"><QuickStats g={g} /></div>
        <div className="tb-time">
          <div className="tb-date" data-tip-title={fmtDate(g.date)} data-tip={status}>
            <b>{fmtDate(g.date, { day: 'numeric', month: 'short', year: 'numeric' })}</b>
            <span className={g.phase === 'campaign' ? 'campaign-flag' : ''}>{status}</span>
          </div>
          <div className="speed skip-group" role="group" aria-label="Skip ahead">
            {([
              ['week', '›', g.writsIssued && days < 7 ? 'Skip to polling day' : 'Skip ahead one week', 'Space'],
              ['month', '››', 'Skip ahead one month, pausing for decisions', 'Shift+Space'],
              ['quarter', '›››', 'Skip ahead three months, pausing for decisions', ''],
            ] as const).map(([k, label, t, key]) => (
              <button key={k} onClick={() => skipTime(k)} data-tip={t} data-tip-key={key || undefined} aria-label={t}>
                <span className="chev">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <nav className="tb-row2" aria-label="Screens">
        <div className="tb-logo-wrap">
          <button className="tb-logo" data-tip="Back to the title screen (saves first)" onClick={() => setQuit(!quit)} aria-expanded={quit} aria-label="Elected">
            <LogoMark size={16} />
          </button>
          {quit && (
            <div className="tb-quit" role="dialog" aria-label="Return to the title screen">
              <b className="small">Return to the title screen?</b>
              <span className="tiny muted">Your game is saved to the autosave slot first, and you can carry on from Load Game.</span>
              <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                <button className="btn sm" onClick={() => setQuit(false)}>Keep Playing</button>
                <button className="btn sm primary" onClick={() => { setQuit(false); setSpeed(0); save('autosave'); setScreen('menu'); }}>Save and Quit</button>
              </div>
            </div>
          )}
        </div>
        {!JURISDICTIONS[home]?.nation && (
          <span data-noloc style={{ display: 'contents' }}><Dropdown label="Parliament" value={(mapJur ?? home) as JurId} onChange={(v) => setMapJur(v === home ? null : v)} options={JUR_ORDER.map((j) => ({ id: j, label: JUR_NAME[j], note: j === home ? 'Yours' : undefined }))} tip="View any parliament's map. All nine run on the same calendar." width={150} /></span>
        )}
        <div className="tb-group">
          {LEFT_TABS.map((t) => (
            <button key={t} className={`tb-ico ${leftTab === t ? 'on' : ''}`} onClick={() => setLeft(leftTab === t ? null : t)} data-tip-title={t} data-tip={LEFT_INFO[t].tip} data-tip-key={LEFT_INFO[t].key} aria-label={t}>
              <Glyph name={LEFT_INFO[t].icon} size={14} />
            </button>
          ))}
        </div>
        {TOP_TABS.filter((t) => (t.id !== 'uscamp' || JUR.presidential) && (t.id !== 'local' || !!JUR.nordic)).map((t) => {
          const on = (t.id === 'parliament' && view === 'parliament') || (t.id === 'party' && rightTab === 'Party') || (t.id === 'decisions' && decOpen);
          return (
            <button key={t.id} className={`tb-tab ${on ? 'on' : ''}`} onClick={() => openTopTab(t.id)} data-tip-title={t.label} data-tip={t.tip} data-tip-key={t.key}>
              <Glyph name={t.icon} size={12} />
              <span className="tb-tab-label">{t.id === 'local' && JUR.oneParty ? 'Regime And Communes' : t.id === 'local' && JUR.electedPresident ? 'President And Councils' : t.label}</span>
              {t.id === 'inbox' && unread > 0 && <span className="tb-badge">{unread > 99 ? '99+' : unread}</span>}
              {t.id === 'decisions' && pending > 0 && <span className="tb-badge alert">{pending}</span>}
            </button>
          );
        })}
        <div className="grow" />
        <div className="tb-group">
          {RIGHT_TABS.filter((t) => t !== 'Party').map((t) => (
            <button key={t} className={`tb-ico ${rightTab === t ? 'on' : ''}`} onClick={() => setRight(rightTab === t ? null : t)} data-tip-title={RIGHT_INFO[t].label} data-tip={RIGHT_INFO[t].tip} data-tip-key={RIGHT_INFO[t].key || undefined} aria-label={RIGHT_INFO[t].label}>
              <Glyph name={RIGHT_INFO[t].icon} size={14} />
              {t === 'Player' && <span className="tb-tab-label">Actions</span>}
            </button>
          ))}
          <button className="tb-ico" onClick={() => open({ kind: 'phone' })} data-tip-title="Phone" data-tip="Pollygram and Chirper: what voters and the press are saying about you." data-tip-key="F7" aria-label="Phone">
            <Glyph name="phone" size={14} />
          </button>
        </div>
        <button className="tb-ico" onClick={() => open({ kind: 'allScreens' })} data-tip-title="All Screens" data-tip="Every screen in the game, and every keyboard shortcut." data-tip-key="?" aria-label="All Screens">
          <Glyph name="help" size={14} />
        </button>
        <button className="tb-ico" onClick={() => open({ kind: 'menu' })} data-tip-title="Menu" data-tip="Save, load, settings and How to Play." data-tip-key="Esc" aria-label="Menu">
          <Glyph name="menu" size={14} />
        </button>
      </nav>
    </header>
  );
}
