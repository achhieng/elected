import { useStore } from '../store';
import { Icon } from './common';
import { fmtDate } from '../engine/setup';
import { isSittingWeek } from '../engine/actions';
import { daysUntilElection } from '../engine/tick';

export function BottomBar() {
  const g = useStore((s) => s.game)!;
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const open = useStore((s) => s.openModal);
  const days = Math.max(0, Math.round(daysUntilElection(g)));
  const status = g.phase === 'campaign' ? `Election campaign · ${days} days to polling day` : isSittingWeek(g.date) ? 'Parliament is sitting this week' : 'Parliament is not sitting';
  return (
    <footer className="bottombar">
      <div className="row bb-left">
        <button className="btn sm" onClick={() => open({ kind: 'concepts' })}>
          <Icon name="help" size={15} /> How to Play
        </button>
        <span className={`small ${g.phase === 'campaign' ? 'campaign-flag' : 'muted'}`}>{status}</span>
      </div>
      <div className="bb-date">
        <b>Week of {fmtDate(g.date)}</b>
      </div>
      <div className="row bb-right">
        <button className="btn sm bb-phone" onClick={() => open({ kind: 'phone' })} title="Your phone: Pollygram, Chirper, Pollypedia">
          <Icon name="smartphone" size={15} /> Phone
          {(() => {
            const n = (g.chirp?.posts ?? []).filter((c) => c.date === g.date && c.author !== g.player.personId).length + (g.gram?.posts ?? []).filter((p) => p.date === g.date && p.authorId !== g.player.personId).length;
            return n > 0 ? <span className="bb-dot" title={`${n} new posts this week`} /> : null;
          })()}
        </button>
        {(
          [
            ['map', 'map', 'Map'],
            ['parliament', 'parliament', 'Parliament'],
            ['network', 'network', 'Network'],
          ] as const
        ).map(([v, icon, label]) => (
          <button key={v} className={`btn sm ${view === v ? 'primary' : ''}`} onClick={() => setView(v)}>
            <Icon name={icon} size={15} /> {label}
          </button>
        ))}
        <button className="btn sm icon-btn" style={{ width: 32, height: 30 }} onClick={() => open({ kind: 'allScreens' })} title="All Screens" aria-label="All Screens">
          <Icon name="grid" size={15} />
        </button>
      </div>
    </footer>
  );
}
