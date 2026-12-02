import { PartyText } from './PartyText';
import { useStore } from '../store';
import { LogoMark } from './Logo';
import { fmtDate } from '../engine/setup';
import { blocking } from '../screens/GameScreen';

export function SkipScreen() {
  const g = useStore((s) => s.game);
  const skip = useStore((s) => s.skip);
  const setSkip = useStore((s) => s.setSkip);
  if (!g || !skip) return null;
  const total = Math.max(1, (new Date(skip.target).getTime() - new Date(skip.from).getTime()) / 864e5);
  const done = Math.min(total, (new Date(g.date).getTime() - new Date(skip.from).getTime()) / 864e5);
  const pct = Math.round((done / total) * 100);
  const news = g.news.filter((n) => n.date >= skip.from).slice(0, 9);
  const staff = g.log.filter((e) => e.kind === 'player' && e.date >= skip.from).length;
  const waiting = !!blocking(g);
  return (
    <div className="skip-screen" role="status" aria-live="polite">
      <div className="skip-panel">
        <div className="skip-brand">
          <LogoMark size={64} />
          <div>
            <div className="skip-kicker">{skip.kind === 'quarter' ? 'Skipping three months' : 'Skipping one month'}</div>
            <h2>Week of {fmtDate(g.date)}</h2>
          </div>
        </div>
        <div className="skip-bar" aria-label={`${pct}% complete`}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <div className="skip-meta">
          <span>{fmtDate(skip.from, { day: 'numeric', month: 'short' })}</span>
          <b>{waiting ? 'Paused: your attention is needed' : `${pct}%`}</b>
          <span>{fmtDate(skip.target, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </div>
        <div className="skip-feed">
          <div className="skip-feed-head"><span>Meanwhile</span><span>{news.length} {news.length === 1 ? 'Event' : 'Events'}</span></div>
          {news.length === 0 ? (
            <p>Parliament grinds on. Your staff are working through the week.</p>
          ) : (
            <div className="skip-lines">
              {news.map((n) => {
                const m = /^([A-Z][A-Za-z ]{1,24}):\s+(.*)$/.exec(n.headline);
                const kicker = m ? m[1] : '';
                const head = m ? m[2] : n.headline;
                return (
                  <div key={n.id} className={`skip-line ${n.tone}`}>
                    <span className="skip-line-date">{fmtDate(n.date, { day: 'numeric', month: 'short' })}</span>
                    <span className="skip-line-mark" aria-hidden="true" />
                    <span className="skip-line-text">
                      {kicker && <b className="skip-line-kick">{kicker}</b>}
                      <PartyText g={g} text={head} />
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {staff > 0 && <p className="skip-staff">Your staff ran your repeated actions in {staff} week{staff === 1 ? '' : 's'} (see the staff reports in your inbox).</p>}
        </div>
        <button className="btn skip-stop" onClick={() => setSkip(null)}>Stop Here</button>
      </div>
    </div>
  );
}
