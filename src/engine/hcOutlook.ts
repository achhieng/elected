// How a multi-member electorate (Hare-Clark, or STV after a reform) is shaping up: each party's
// vote in quotas, the seats it is projected to win, its ticket ranked by personal vote, and where
// the player stands on their own party's ticket.
import { JUR } from './jur';
import { listRankOf } from './listpr';
import { SEATS, SEAT_BY_ID, personalScore } from './model';
import type { GameState } from './types';

type Proj = Record<string, { winner: string; prim: Record<string, number> }>;

export interface HcTicketRow {
  personId: string;
  seatId: string;
  /** projected to be elected */
  elected: boolean;
  sitting: boolean;
  /** projected personal vote: the candidate's share of the electorate's vote (%) */
  pct: number;
}
export interface HcOutlook {
  electorate: string;
  k: number;
  /** a quota, as a share of the vote (%) */
  Q: number;
  prim: Record<string, number>;
  seats: Record<string, number>;
  tickets: Record<string, HcTicketRow[]>;
  me?: { party: string; rank: number; of: number; status: 'safe' | 'likely' | 'contest' | 'outside'; text: string };
}

export function hcOutlook(g: GameState, seatId: string, proj: Proj): HcOutlook | undefined {
  const d = SEAT_BY_ID[seatId];
  if (!d?.electorate) return undefined;
  const places = SEATS.filter((x) => x.electorate === d.electorate);
  const k = places.length;
  // list PR has no quota: a seat's worth of the vote is about a k-th of it
  const Q = JUR.listPR ? 100 / k : 100 / (k + 1);
  const prim = proj[places[0].id]?.prim ?? {};
  const seats: Record<string, number> = {};
  for (const x of places) if (proj[x.id]) seats[proj[x.id].winner] = (seats[proj[x.id].winner] ?? 0) + 1;
  const tickets: Record<string, HcTicketRow[]> = {};
  const parties = new Set(places.flatMap((x) => Object.keys(g.seats[x.id]?.candidates ?? {})));
  for (const party of parties) {
    const seen = new Set<string>();
    const rows: HcTicketRow[] = [];
    // list PR: the list order (Denmark's open lists: the personal votes, the list order behind them)
    const order = (id: string) => (JUR.listPR ? (JUR.listPR.open ? personalScore(g, id, party) - listRankOf(g, id, party) * 0.35 : -listRankOf(g, id, party) * 10) : personalScore(g, id, party));
    for (const x of [...places].sort((a, b) => order(b.id) - order(a.id))) {
      const pid = g.seats[x.id].candidates[party];
      if (!pid || seen.has(pid) || !g.people[pid]) continue;
      seen.add(pid);
      rows.push({ personId: pid, seatId: x.id, elected: proj[x.id]?.winner === party && g.seats[x.id].candidates[party] === pid, sitting: g.seats[x.id].memberId === pid, pct: personalScore(g, x.id, party) });
    }
    // the party's vote splits between its candidates by personal pull (sitting members and leaders draw the most)
    const w = rows.map((r) => Math.exp(r.pct * 0.32));
    const tw = w.reduce((a, b) => a + b, 0) || 1;
    rows.forEach((r, i) => (r.pct = ((prim[party] ?? 0) * w[i]) / tw));
    // the elected run in order down the ticket: the party's projected seats go to its strongest candidates
    rows.forEach((r, i) => (r.elected = i < (seats[party] ?? 0)));
    tickets[party] = rows;
  }
  const out: HcOutlook = { electorate: d.electorate, k, Q, prim, seats, tickets };
  const me = g.people[g.player.personId];
  const mine = tickets[me.party];
  const rank = mine ? mine.findIndex((r) => r.personId === me.id) + 1 : 0;
  if (rank > 0) {
    const n = seats[me.party] ?? 0;
    const q = (prim[me.party] ?? 0) / Q;
    const party = g.parties[me.party]?.short ?? me.party;
    let status: NonNullable<HcOutlook['me']>['status'];
    let text: string;
    if (rank <= Math.floor(q)) {
      status = 'safe';
      text = `You are ${ord(rank)} on the ${party} ticket by personal vote, and ${party} has ${q.toFixed(2)} quotas: a full quota covers you. Projected elected.`;
    } else if (rank <= n) {
      status = 'likely';
      text = `${party} is projected to win ${n} seat${n === 1 ? '' : 's'} and you are ${ord(rank)} on its ticket, so the last of those seats is yours on current polling, won on preferences. A small swing could take it away.`;
    } else if (rank === n + 1 && q - n > 0.45) {
      status = 'contest';
      text = `${party} has ${q.toFixed(2)} quotas, ${(q - n).toFixed(2)} short of another seat: you are ${ord(rank)} on its ticket, next in line. Lift the party vote across ${d.electorate}, or out-poll a running mate.`;
    } else {
      status = 'outside';
      const gap = (n + 1 - q) * Q;
      text = `You are ${ord(rank)} on the ${party} ticket, which is projected to elect ${n}. To win you need to out-poll ${rank - n} running mate${rank - n === 1 ? '' : 's'} on personal vote${gap < 8 ? `, and the party needs about ${gap.toFixed(1)} points more for another seat` : ''}. Campaign hard and locally: personal votes move you up the ticket.`;
    }
    out.me = { party: me.party, rank, of: mine.length, status, text };
  }
  return out;
}

const ord = (n: number) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
