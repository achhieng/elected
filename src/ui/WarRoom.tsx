// Leadership Campaign War Room: a whip count of every colleague, members' polling and endorsements.
import { useMemo, useState } from 'react';
import { actionSfx } from './sfx';
import { useStore } from '../store';
import { Avatar } from './Avatar';
import { Modal, partyColor } from './common';
import { fullName } from '../engine/people';
import { SEAT_BY_ID } from '../engine/model';
import { withRng } from '../engine/helpers';
import { warRoom, lobbyColleague, type Lean } from '../engine/leadership';
import { performAction } from '../engine/actions';

const LEAN: Record<Lean, { label: string; colour: string }> = {
  firm: { label: 'Firm for Us', colour: '#1b7f4b' },
  leaning: { label: 'Leaning Us', colour: '#6abf8a' },
  undecided: { label: 'Undecided', colour: '#b9a24a' },
  leaningRival: { label: 'Leaning Rival', colour: '#e39a8c' },
  firmRival: { label: 'Firm for Rival', colour: '#b3261e' },
};
const ORDER: Lean[] = ['firm', 'leaning', 'undecided', 'leaningRival', 'firmRival'];

export function WarRoom({ onClose }: { onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [filter, setFilter] = useState<'all' | Lean>('all');
  const c = g.leadershipContest;
  const data = useMemo(() => warRoom(g), [g]);
  if (!c || !data) {
    return (
      <Modal title="Leadership Campaign War Room" onClose={onClose}>
        <p>There is no leadership contest under way.</p>
      </Modal>
    );
  }
  const me = g.people[g.player.personId];
  const mine = c.candidates.includes(me.id) || (!!c.championId && c.candidates.includes(c.championId));
  const party = g.parties[c.party];
  const factionName = (id?: string) => party?.factions.find((f) => f.id === id)?.name ?? (id === 'unaligned' ? 'Unaligned' : '—');
  const total = data.rows.length + 1;
  const need = Math.floor(total / 2) + 1;
  const counts = Object.fromEntries(ORDER.map((l) => [l, data.rows.filter((r) => r.lean === l).length])) as Record<Lean, number>;
  const weeks = Math.max(0, c.stageEnds - g.week);
  const run = (id: string) => {
    const before = useStore.getState().game?.player.hours;
    const r = act((d) => performAction(d, id, {})) as string;
    if (useStore.getState().game?.player.hours !== before) actionSfx(id);
    if (r) toast(r);
  };
  const lobby = (id: string, how: 'call' | 'offer') => {
    const r = act((d) => withRng(d, (rng) => lobbyColleague(d, rng, id, how))) as string;
    if (r) toast(r);
  };
  const rows = data.rows.filter((r) => filter === 'all' || r.lean === filter);
  return (
    <Modal title="Leadership Campaign War Room" onClose={onClose} size="wide">
      <div className="wr">
        <div className="wr-top">
          <div className="wr-stage">
            <span className="chip">{c.stage === 'caucus' ? 'Caucus campaign' : "Members' ballot"}</span>
            <span className="small">{weeks} week{weeks === 1 ? '' : 's'} to the {c.stage === 'caucus' ? 'caucus ballot' : 'result'} · {total} votes in the party room, {need} for a majority</span>
          </div>
          <div className="wr-cands">
            {c.candidates.map((id) => {
              const p = g.people[id];
              const n = data.tally[id] ?? 0;
              return (
                <div key={id} className={`wr-cand ${id === me.id || id === c.championId ? 'me' : ''}`}>
                  <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={44} rounded="circle" />
                  <div className="grow">
                    <b className="small">{fullName(p)}{id === me.id ? ' (you)' : id === c.championId ? ' (your pick)' : ''}</b>
                    <div className="tiny muted">{factionName(p.faction)}</div>
                  </div>
                  <div className="wr-proj">
                    <b className="num">{n}</b>
                    <span className="tiny muted">projected</span>
                  </div>
                </div>
              );
            })}
          </div>
          {mine && (
            <div className="wr-bar" aria-label="Whip count">
              {ORDER.map((l) => (
                <span key={l} style={{ flex: counts[l] || 0.0001, background: LEAN[l].colour }} title={`${LEAN[l].label}: ${counts[l]}`} />
              ))}
              <i style={{ left: `${(need / total) * 100}%` }} />
            </div>
          )}
          {mine && (
            <div className="wr-legend">
              {ORDER.map((l) => (
                <button key={l} className={filter === l ? 'on' : ''} onClick={() => setFilter(filter === l ? 'all' : l)}>
                  <span className="dot" style={{ background: LEAN[l].colour }} /> {LEAN[l].label} <b>{counts[l]}</b>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="wr-grid">
          <section>
            <h3 className="section-title">Caucus Whip Count</h3>
            {c.stage !== 'caucus' && <p className="tiny muted">The caucus has voted. These were the final positions.</p>}
            <div className="wr-list">
              {rows.map((r) => {
                const p = g.people[r.id];
                const isCand = c.candidates.includes(r.id);
                return (
                  <div key={r.id} className="wr-row">
                    <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={34} rounded="circle" />
                    <div className="grow" style={{ minWidth: 0 }}>
                      <b className="small">{fullName(p)}</b>
                      <div className="tiny muted">
                        {p.seatId ? SEAT_BY_ID[p.seatId]?.name : ''} · {factionName(p.faction)}
                        {r.bound && !isCand ? ` · faction backing ${g.people[r.bound]?.last}` : ''}
                        {p.office ? ` · ${p.office}` : ''}
                      </div>
                    </div>
                    {mine ? (
                      <span className="wr-lean" style={{ background: LEAN[r.lean].colour }}>{isCand ? 'Candidate' : LEAN[r.lean].label}</span>
                    ) : (
                      <span className="tiny">{fullName(g.people[r.top])}</span>
                    )}
                    {mine && !isCand && c.stage === 'caucus' && (
                      <div className="row" style={{ gap: 4 }}>
                        <button className="btn sm" disabled={r.calledThisWeek} onClick={() => lobby(r.id, 'call')} title="1 hour, 3 energy">
                          {r.calledThisWeek ? 'Called' : 'Call'}
                        </button>
                        <button className="btn sm" onClick={() => lobby(r.id, 'offer')} title="2 hours, 4 energy, 3 political capital">
                          Offer Job
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
          <section>
            {c.labor && (
              <>
                <h3 className="section-title">Members' Ballot Polling</h3>
                {(c.memberPolls ?? []).length === 0 ? (
                  <p className="tiny muted">No members' polls yet. Commission one to see where the rank and file stand.</p>
                ) : (
                  <table className="wtable small" style={{ width: '100%' }}>
                    <thead>
                      <tr>
                        <th>Week of</th>
                        {Object.keys(c.memberPolls![c.memberPolls!.length - 1].shares).map((id) => (
                          <th key={id} className="r">{g.people[id]?.last}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[...(c.memberPolls ?? [])].reverse().map((pl, i) => (
                        <tr key={i}>
                          <td>{new Date(pl.date).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}</td>
                          {Object.entries(pl.shares).map(([id, v]) => (
                            <td key={id} className="r num">{v.toFixed(0)}%</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <p className="tiny muted">Margin of error about ±4. The members' ballot counts 50/50 with the caucus.</p>
              </>
            )}
            <h3 className="section-title">Endorsements</h3>
            {(c.endorsements ?? []).length === 0 ? (
              <p className="tiny muted">No one has declared yet.</p>
            ) : (
              <ul className="wr-endorse">
                {c.endorsements!.map((e) => {
                  const [org, id] = e.split(':');
                  return (
                    <li key={e}>
                      <b>{org}</b> <span className="muted">backs</span> {fullName(g.people[id])}
                    </li>
                  );
                })}
              </ul>
            )}
            {mine && (
              <>
                <h3 className="section-title">Campaign</h3>
                <div className="col" style={{ gap: 6 }}>
                  {c.labor && <button className="btn" onClick={() => run('memberPoll')}>Commission A Members' Poll ($12k)</button>}
                  <button className="btn" onClick={() => run('seekEndorsement')}>Seek An Endorsement</button>
                  {c.stage === 'caucus' && <button className="btn" onClick={() => run('lobbyCaucus')}>Work The Phones: Whole Caucus</button>}
                  {c.stage === 'members' && <button className="btn" onClick={() => run('memberCampaign')}>Campaign To Party Members</button>}
                </div>
                <p className="tiny muted" style={{ marginTop: 8 }}>
                  {g.player.hours} hours, {Math.round(g.player.energy)} energy and {g.player.pc} political capital left this week. Faction discipline binds most colleagues to their faction's pick, but strong personal ties can break ranks.
                </p>
              </>
            )}
          </section>
        </div>
      </div>
    </Modal>
  );
}
