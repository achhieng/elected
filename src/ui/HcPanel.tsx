// A multi-member electorate in the seat panel: the party vote in quotas, the seats each party is on
// track for, every party's ticket in the order its candidates would be elected, and the player's
// chances. No two-candidate count: Hare-Clark and STV elect by quota.
import { useStore } from '../store';
import { partyColor } from './common';
import { Avatar } from './Avatar';
import { fullName } from '../engine/people';
import type { GameState } from '../engine/types';
import type { HcOutlook } from '../engine/hcOutlook';

const name = (g: GameState, p: string) => (p === 'IND' ? 'Independent' : p === 'OTH' ? 'Others' : g.parties[p]?.short ?? p);

/** The party vote, one line a party: the row fills to its vote (ticks at each quota), then %, quotas and seats. */
export function HcQuotaBars({ g, o, prev }: { g: GameState; o: HcOutlook; prev?: Record<string, number> }) {
  const rows = Object.entries(o.prim).filter(([, v]) => v > 0.3).sort((a, b) => b[1] - a[1]).slice(0, 7);
  const maxQ = Math.max(2, ...rows.map(([, v]) => v / o.Q));
  return (
    <div className="hcq">
      <div className="hcq-head tiny muted">
        <span>Party</span>
        <span>Vote</span>
        <span>Quotas</span>
        <span>Seats</span>
      </div>
      {rows.map(([p, v]) => {
        const q = v / o.Q;
        const d = prev?.[p] !== undefined ? v - prev[p] : undefined;
        const c = partyColor(g, p);
        return (
          <div key={p} className="hcq-row" title={d !== undefined ? `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} since the last election` : undefined}>
            <span className="hcq-fill" style={{ width: `${(q / maxQ) * 100}%`, background: `color-mix(in srgb, ${c} 28%, transparent)`, borderLeftColor: c }} />
            {Array.from({ length: Math.floor(maxQ) }, (_, i) => (
              <em key={i} style={{ left: `${((i + 1) / maxQ) * 100}%` }} />
            ))}
            <span className="hcq-name">{name(g, p)}</span>
            <span className="num">
              {v.toFixed(1)}%
            </span>
            <span className="num">{q.toFixed(2)}</span>
            <b className="num">{o.seats[p] ?? 0}</b>
          </div>
        );
      })}
      <div className="tiny muted">Quota {o.Q.toFixed(1)}% · {o.k} members · ticks mark each quota</div>
    </div>
  );
}

/** Where the player stands: elected on a full quota, on the last seat, in the race, or outside. */
export function HcMyChance({ g, o }: { g: GameState; o: HcOutlook }) {
  if (!o.me) return null;
  const label = { safe: 'Projected elected', likely: 'Projected elected (last seat)', contest: 'In the race for the last seat', outside: 'Not projected to win' }[o.me.status];
  return (
    <div className={`hc-me ${o.me.status}`} style={{ borderLeftColor: partyColor(g, o.me.party) }}>
      <b>{label}</b>
      <span className="small">{o.me.text}</span>
    </div>
  );
}

/** Each party's ticket, ranked by personal vote, like the columns of the ballot paper. */
export function HcTickets({ g, o }: { g: GameState; o: HcOutlook }) {
  const openWiki = useStore((s) => s.openWiki);
  const parties = Object.keys(o.tickets).sort((a, b) => (o.prim[b] ?? 0) - (o.prim[a] ?? 0));
  return (
    <div className="hct">
      {parties.map((p) => (
        <div key={p} className="hct-col">
          <div className="hct-head" style={{ background: partyColor(g, p) }}>
            {p === 'IND' ? 'Independents' : name(g, p)} <span>{o.seats[p] ?? 0} projected</span>
          </div>
          {o.tickets[p].map((r, i) => {
            const person = g.people[r.personId];
            return (
              <button key={r.personId} className={`hct-row ${r.elected ? 'in' : ''} ${person.isPlayer ? 'me' : ''}`} onClick={() => openWiki(`person:${r.personId}`)}>
                <span className="num tiny muted">{i + 1}</span>
                <Avatar spec={person.avatar} party={partyColor(g, p)} size={26} rounded="circle" />
                <span className="grow">
                  {fullName(person)}
                  {person.isPlayer && <span className="you-chip">You</span>}
                  {r.sitting && <span className="tiny muted"> · MP</span>}
                </span>
                <b className="num small">{r.pct.toFixed(1)}%</b>
                <span className={`hct-tick ${r.elected ? 'on' : ''}`}>{r.elected ? '✓' : ''}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
