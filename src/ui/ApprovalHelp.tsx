/**
 * How the numbers move, in the game's own terms: the live drivers behind a leader's approval, and a
 * short guide to raising the player's standing and holding (or taking) a leadership.
 */
import { useState } from 'react';
import { approvalDrivers } from '../engine/approval';
import type { GameState } from '../engine/types';

const sign = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`;

/** What is pushing one leader's approval up or down this week, and where it is heading. */
export function ApprovalWhy({ g, who }: { g: GameState; who: 'pm' | 'opp' }) {
  const [open, setOpen] = useState(false);
  const { target, drivers } = approvalDrivers(g, who);
  const now = who === 'pm' ? g.national.pmApproval : g.national.oppApproval;
  const dir = target - now;
  return (
    <div className="appr-why">
      <button className="link tiny" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? 'Hide' : 'What moves this?'} <span className="muted">· heading {Math.abs(dir) < 1 ? 'nowhere much' : dir > 0 ? `up, toward ${Math.round(target)}%` : `down, toward ${Math.round(target)}%`}</span>
      </button>
      {open && (
        <div className="appr-drivers">
          {drivers
            .filter((d) => Math.abs(d.value) >= 0.1)
            .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
            .map((d) => (
              <div key={d.label} className="appr-row" title={d.tip}>
                <span>{d.label}</span>
                <b className={d.value >= 0 ? 'good' : 'bad'}>{sign(d.value)}</b>
                {d.tip && <small>{d.tip}</small>}
              </div>
            ))}
          <p className="tiny muted">Approval moves about an eighth of the way to where these point each week, so a change shows over a month or two. Events land at once and fade over a few months. Polls add a point or two of sampling noise either way.</p>
        </div>
      )}
    </div>
  );
}

const GUIDE: [string, string][] = [
  ['Electorate popularity', 'Local work: Doorstep Canvassing, Community Barbecue, Mobile Office And Casework, Headline A Community Event, leaflets and local ads. It fades if you neglect the electorate.'],
  ['State and national popularity', 'How the wider public sees you: Press Conference, Sit-Down Interview, Front A Sunday Program, Table A Question in Question Time and Policy Announcements. It reaches only as far as your recognition, and scandals cut it at once.'],
  ['Recognition', 'Being seen: media, Question Time, a portfolio and campaigning nationally. A frontbench job or the leadership lifts it a lot.'],
  ['Integrity', 'Falls with scandals, big-donor lunches and the dark arts; recovers slowly with a clean record.'],
  ['Party loyalty', 'Voting with the party, Publicly Back The Leader and Campaign For A Colleague raise it; leaks, crossing the floor and white-anting cost it.'],
  ['As leader: your approval', 'Your popularity feeds straight into your approval rating, alongside the party vote, the government’s record, the economy, a new leader’s honeymoon and recent events. Open the Polling Centre and choose “What moves this?” under Leader Approval to see each driver this week.'],
  ['Holding the leadership', 'Leadership stability falls with bad polls, leaks and factional anger. Address The Party Room, Broker A Factional Peace Deal, Hold A Party Room Retreat and Bring A Rival Into The Tent steady it; a good quarter of polling does most.'],
  ['Taking the leadership', 'Count The Numbers first. Work The Phones: Caucus, Call In Faction Numbers and Seek An Endorsement build support; a challenge with fewer than half the caucus usually fails and costs you.'],
];

/** The player's own standing: what each number means and how to move it. */
export function StandingHelp() {
  const [open, setOpen] = useState(false);
  return (
    <div className="appr-why">
      <button className="link tiny" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Hide' : 'How to raise these'}</button>
      {open && (
        <div className="appr-guide">
          {GUIDE.map(([h, t]) => (
            <div key={h}>
              <b className="tiny">{h}</b>
              <p className="tiny">{t}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
