import { protegeIds } from '../engine/helpers';
import { useStore } from '../store';
import { partyColor } from './common';
import { SEAT_BY_ID } from '../engine/model';
import { fullName } from '../engine/people';
import { fmtDate } from '../engine/setup';
import type { GameState, PreselResult } from '../engine/types';

/** A preselection ballot: first preferences, then each exclusion. */
export function PreselTable({ g, r, compact }: { g: GameState; r: PreselResult; compact?: boolean }) {
  const nav = useStore((s) => s.openWiki);
  const first = r.rounds[0];
  const last = r.rounds[r.rounds.length - 1];
  const ids = Object.keys(first).sort((a, b) => (last[b] ?? -1) - (last[a] ?? -1) || first[b] - first[a]);
  const color = partyColor(g, r.party);
  return (
    <div className="presel-block">
      {!compact && (
        <div className="result-title">
          {g.parties[r.party]?.short ?? r.party} preselection: <button className="wlink" onClick={() => nav(`seat:${r.seatId}`)}>{SEAT_BY_ID[r.seatId].name}</button>, {fmtDate(r.date)}
        </div>
      )}
      <table className="wtable presel-table">
        <thead>
          <tr>
            <th colSpan={2}>Candidate</th>
            <th>Faction</th>
            <th className="r">First Prefs</th>
            <th className="r">%</th>
            {r.rounds.length > 1 && <th className="r">Final</th>}
            {r.rounds.length > 1 && <th className="r">%</th>}
          </tr>
        </thead>
        <tbody>
          {ids.map((id) => {
            const p = g.people[id];
            const win = id === r.winnerId;
            return (
              <tr key={id} className={win ? 'win' : ''}>
                <td style={{ background: color, padding: 0, width: 6 }} />
                <td>
                  {p ? <button className="wlink" onClick={() => nav(`person:${id}`)}>{fullName(p)}</button> : '—'}
                  {p?.isPlayer && <span className="you-chip">You</span>}
                  {protegeIds(g).includes(id) && <span className="you-chip" style={{ background: 'var(--wattle)', color: '#1b1405' }}>Protégé</span>}
                  {win && <b className="tiny" style={{ marginLeft: 6 }}>✓ elected</b>}
                </td>
                <td className="presel-fac">
                  {(() => {
                    const f = p ? g.parties[r.party]?.factions.find((x) => x.id === p.faction) : undefined;
                    return f ? <button className="wlink" style={{ color: f.color ?? 'inherit' }} onClick={() => nav(`faction:${r.party}.${f.id}`)}>{f.name}</button> : <span className="muted">Unaligned</span>;
                  })()}
                </td>
                <td className="r num">{first[id]}</td>
                <td className="r num">{((first[id] / r.total) * 100).toFixed(1)}</td>
                {r.rounds.length > 1 && <td className="r num">{last[id] ?? <span className="muted">excluded</span>}</td>}
                {r.rounds.length > 1 && <td className="r num">{last[id] !== undefined ? ((last[id] / r.total) * 100).toFixed(1) : ''}</td>}
              </tr>
            );
          })}
          <tr className="sum">
            <td />
            <td colSpan={2}>Total branch votes</td>
            <td className="r num">{r.total}</td>
            <td className="r num">100.0</td>
            {r.rounds.length > 1 && <td colSpan={2} className="r tiny muted">{r.rounds.length - 1} exclusion{r.rounds.length > 2 ? 's' : ''}</td>}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
