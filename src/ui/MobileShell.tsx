// The phone layout: a compact header with the week and the skip controls, one panel at a time,
// and a bottom tab bar. Everything that lives in the desktop toolbars is one tap away in "More".
import { JUR } from '../engine/jur';
import { JUR_ORDER, JUR_SHORT, JUR_TINT } from './jurs';
import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { Avatar } from './Avatar';
import { Icon, partyColor } from './common';
import { LogoMark, PollypediaLogo } from './Logo';
import { money } from '../engine/helpers';
import { fmtDate } from '../engine/setup';
import { skipTime } from '../screens/GameScreen';
import { daysUntilElection } from '../engine/tick';
import { isSittingWeek } from '../engine/actions';
import { SEAT_BY_ID } from '../engine/model';
import type { JurId } from '../engine/jur';

export function MobileTop() {
  const g = useStore((s) => s.game)!;
  const open = useStore((s) => s.openModal);
  const mapJur = useStore((s) => s.mapJur);
  const setMapJur = useStore((s) => s.setMapJur);
  const me = g.people[g.player.personId];
  const color = partyColor(g, me.party);
  const energy = Math.max(0, Math.min(100, g.player.energy));
  const days = Math.max(0, Math.round(daysUntilElection(g)));
  const C = 2 * Math.PI * 17;
  return (
    <header className="m-top">
      <div className="m-top-row">
        <LogoMark size={28} />
        <select className="m-jur" aria-label="Parliament" value={mapJur ?? g.settings.jurisdiction ?? 'federal'} onChange={(e) => setMapJur(e.target.value === (g.settings.jurisdiction ?? 'federal') ? null : (e.target.value as JurId))} data-noloc style={{ background: JUR_TINT[(mapJur ?? g.settings.jurisdiction ?? 'federal') as JurId], color: '#fff' }}>
          {(JUR.nation ? [JUR.id] : JUR_ORDER).map((j) => (
            <option key={j} value={j} style={{ background: '#fff', color: '#17201c' }}>
              {j === 'federal' ? 'Federal' : JUR_SHORT[j]}
            </option>
          ))}
        </select>
        <span className="m-pill" title="Campaign funds">{money(g.player.money)}</span>
        <span className="m-pill pc" title="Political capital">⚡{g.player.pc}</span>
        <span className="grow" />
        <button className="m-me" onClick={() => open({ kind: 'profile' })} aria-label="Your profile">
          <svg width="42" height="42" viewBox="0 0 42 42">
            <circle cx="21" cy="21" r="17" fill="none" stroke="#e3e9e6" strokeWidth="4" />
            <circle cx="21" cy="21" r="17" fill="none" stroke="#2e9a63" strokeWidth="4" strokeDasharray={`${(energy / 100) * C} ${C}`} transform="rotate(-90 21 21)" strokeLinecap="round" />
          </svg>
          <span className="m-me-face"><Avatar spec={me.avatar} party={color} size={30} rounded="circle" /></span>
        </button>
      </div>
      <div className="m-top-row m-time">
        <div className="m-when">
          <b>{fmtDate(g.date, { day: 'numeric', month: 'short', year: 'numeric' })}</b>
          <span className={g.phase === 'campaign' ? 'campaign-flag' : ''}>
            {g.phase === 'campaign' ? `Campaign · ${days}d to go` : isSittingWeek(g.date) ? 'Parliament sitting' : 'Not sitting'} · {Math.round(g.player.hours)}h · {Math.round(energy)}% energy
          </span>
        </div>
        <div className="m-skip" role="group" aria-label="Skip ahead">
          <button onClick={() => skipTime('week')} aria-label="Next week"><b>›</b><small>Week</small></button>
          <button onClick={() => skipTime('month')} aria-label="Skip a month"><b>››</b><small>Month</small></button>
          <button onClick={() => skipTime('quarter')} aria-label="Skip three months"><b>›››</b><small>3 mo</small></button>
        </div>
      </div>
    </header>
  );
}

export function MobileNav() {
  const g = useStore((s) => s.game)!;
  const tab = useStore((s) => s.mobileTab);
  const setTab = useStore((s) => s.setMobileTab);
  const open = useStore((s) => s.openModal);
  const [more, setMore] = useState(false);
  const unread = g.inbox.filter((m) => !m.read).length;
  const pending = g.inbox.filter((m) => m.kind === 'challenge' && !m.resolved).length;
  const items: { id: string; icon: string; label: string; on?: boolean; badge?: number | string; go: () => void }[] = [
    { id: 'map', icon: 'map', label: 'Map', on: tab === 'map', go: () => setTab('map') },
    { id: 'seats', icon: 'search', label: 'Browse', on: tab === 'seats', go: () => setTab('seats') },
    { id: 'you', icon: 'user', label: 'You', on: tab === 'you', go: () => setTab('you') },
    { id: 'inbox', icon: 'inbox', label: 'Inbox', badge: pending ? '!' : unread || undefined, go: () => open({ kind: 'inbox' }) },
    { id: 'more', icon: 'grid', label: 'More', on: more, go: () => setMore(true) },
  ];
  return (
    <>
      <nav className="m-nav" aria-label="Sections">
        {items.map((i) => (
          <button key={i.id} className={i.on ? 'on' : ''} onClick={i.go}>
            <span className="m-nav-ico">
              <Icon name={i.icon} size={22} />
              {i.badge !== undefined && <span className="m-badge">{typeof i.badge === 'number' && i.badge > 99 ? '99+' : i.badge}</span>}
            </span>
            <span className="m-nav-label">{i.label}</span>
          </button>
        ))}
      </nav>
      {more && <MoreSheet onClose={() => setMore(false)} />}
    </>
  );
}

function MoreSheet({ onClose }: { onClose: () => void }) {
  const open = useStore((s) => s.openModal);
  const openWiki = useStore((s) => s.openWiki);
  const setView = useStore((s) => s.setView);
  const setTab = useStore((s) => s.setMobileTab);
  const go = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const tiles: [string, string | null, () => void][] = [
    ['Jobs & Career', 'briefcase', () => open({ kind: 'jobs' })],
    ['Polls', 'chart', () => open({ kind: 'polls' })],
    ['Statistics', 'stats', () => open({ kind: 'stats' })],
    ['Budget & Money', 'wallet', () => open({ kind: 'money' })],
    ['Phone', 'smartphone', () => open({ kind: 'phone' })],
    ['Briefings', 'doc', () => open({ kind: 'briefings' })],
    ['Pollypedia', null, () => openWiki('main')],
    ['Integrity', 'shield', () => open({ kind: 'integrity' })],
    ['Parliament', 'parliament', () => { setView('parliament'); setTab('map'); }],
    ['Network', 'network', () => { setView('network'); setTab('map'); }],
    ['All Screens', 'grid', () => open({ kind: 'allScreens' })],
    ['How to Play', 'help', () => open({ kind: 'concepts' })],
    ['Menu & Saves', 'menu', () => open({ kind: 'menu' })],
  ];
  const quick: [string, string, string, string][] = [
    ['rally', 'megaphone', 'Rally', '#e2b23a'],
    ['doorKnock', 'pin', 'Doorknock', '#2e7a61'],
    ['network', 'phone', 'Network', '#3b6fb6'],
    ['pressConference', 'news', 'Press', '#9b2335'],
  ];
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="m-sheet-scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="m-sheet" role="dialog" aria-label="More">
        <div className="m-sheet-grab" />
        <div className="m-sheet-sub">Quick actions</div>
        <div className="m-quick">
          {quick.map(([id, icon, label, bg]) => (
            <button key={id} onClick={go(() => open({ kind: 'action', id }))}>
              <span style={{ background: bg }}><Icon name={icon} size={20} /></span>
              {label}
            </button>
          ))}
        </div>
        <div className="m-sheet-sub">Screens</div>
        <div className="m-tiles">
          {tiles.map(([label, icon, fn]) => (
            <button key={label} onClick={go(fn)}>
              {icon ? <Icon name={icon} size={22} /> : <PollypediaLogo size={22} />}
              <span>{label}</span>
            </button>
          ))}
        </div>
        <button className="btn m-sheet-close" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

/** On the map tab: the seat you tapped, with a button through to its page. */
export function MobileSeatChip() {
  const g = useStore((s) => s.game)!;
  const sel = useStore((s) => s.selectedSeat);
  const setTab = useStore((s) => s.setMobileTab);
  const view = useStore((s) => s.view);
  const mapJur = useStore((s) => s.mapJur);
  if (!sel || view !== 'map' || mapJur || !SEAT_BY_ID[sel] || !g.seats[sel]) return null;
  const seat = g.seats[sel];
  const mp = g.people[seat.memberId];
  return (
    <button className="m-seatchip" onClick={() => setTab('seats')}>
      <i style={{ background: partyColor(g, seat.holder) }} />
      <span className="grow">
        <b>{SEAT_BY_ID[sel].name}</b>
        <small>{g.parties[seat.holder]?.short ?? seat.holder}{mp ? ` · ${mp.first} ${mp.last}` : ''}</small>
      </span>
      <span className="m-seatchip-go">Seat ›</span>
    </button>
  );
}
