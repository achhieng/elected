// Two-party-preferred by state for an election record. Normally Labor against the Coalition, but if
// another party has finished ahead of one of them (more seats, then more votes), the count is
// re-run between the two leading sides instead (Labor v One Nation, say).
import { SEATS, flowFor, irvMode, mainCoalitionParty } from '../engine/model';
import { runIrv, type Cand } from '../engine/preferential';
import { isCoalition } from '../data/parties';
import { partyTotals } from './PartyTable';
import type { ElectionRecord, GameState } from '../engine/types';

/** A side in the two-party count: 'ALP', 'COAL' (the Coalition parties together) or another party. */
export const sideOf = (p: string) => (isCoalition(p) ? 'COAL' : p);

/** The two leading sides of an election: by seats won, then by first-preference votes. */
export function leadingPair(e: ElectionRecord): [string, string] {
  const seats: Record<string, number> = {};
  for (const [p, n] of Object.entries(e.partySeats)) seats[sideOf(p)] = (seats[sideOf(p)] ?? 0) + n;
  const votes: Record<string, number> = {};
  for (const [p, n] of Object.entries(partyTotals(e).votes)) votes[sideOf(p)] = (votes[sideOf(p)] ?? 0) + n;
  const sides = [...new Set([...Object.keys(seats), ...Object.keys(votes)])].filter((x) => x !== 'IND' && x !== 'OTH');
  sides.sort((a, b) => (seats[b] ?? 0) - (seats[a] ?? 0) || (votes[b] ?? 0) - (votes[a] ?? 0));
  const top = sides.slice(0, 2);
  // the classic pairing stays unless a third side has clearly displaced one of them
  if (top.includes('ALP') && top.includes('COAL')) return ['ALP', 'COAL'];
  if (top.length < 2) return ['ALP', 'COAL'];
  // keep Labor (or the Coalition) on the left when it is one of the two
  return top.includes('ALP') ? ['ALP', top.find((x) => x !== 'ALP')!] : top.includes('COAL') ? [top.find((x) => x !== 'COAL')!, 'COAL'] : (top as [string, string]);
}

/** Side A's share of the two-party vote in one seat. */
function seatShare(_g: GameState, e: ElectionRecord, id: string, pair: [string, string], flow: ReturnType<typeof flowFor>): number | undefined {
  const r = e.seats[id];
  if (!r) return undefined;
  if (pair[0] === 'ALP' && pair[1] === 'COAL') return r.tppAlp;
  const prim: Record<string, number> = {};
  for (const c of r.candidates) prim[c.party] = (prim[c.party] ?? 0) + c.votes;
  const rep = (side: string) => (side === 'COAL' ? mainCoalitionParty(prim) ?? 'LIB' : side);
  const keep: [string, string] = [rep(pair[0]), rep(pair[1])];
  const cands: Cand[] = Object.entries(prim)
    .filter(([, v]) => v > 0)
    .map(([p, v]) => ({ id: p, party: p, votes: v }));
  if (!cands.length) return undefined;
  try {
    const out = runIrv(cands, flow, { keep, ...irvMode() });
    return out.final.find((x) => x.id === keep[0])?.pct;
  } catch {
    return undefined;
  }
}

export interface TppRow {
  key: string;
  a: number;
  swing?: number;
}

/** The two-party vote by state (and nationally) for a pair of sides, with the swing from the previous election. */
export function tppByState(g: GameState, e: ElectionRecord, prev?: ElectionRecord, states: string[] = [], groupOf?: (d: (typeof SEATS)[number]) => string): { pair: [string, string]; rows: TppRow[]; total: TppRow } {
  const pair = leadingPair(e);
  const flow = flowFor(g);
  const agg = (rec: ElectionRecord, ids: string[]) => {
    let w = 0;
    let t = 0;
    for (const id of ids) {
      const r = rec.seats[id];
      const v = seatShare(g, rec, id, pair, flow);
      if (!r || v === undefined) continue;
      w += r.formal;
      t += v * r.formal;
    }
    return w ? t / w : undefined;
  };
  const row = (key: string, ids: string[]): TppRow => {
    const a = agg(e, ids) ?? 50;
    const p = prev ? agg(prev, ids) : undefined;
    return { key, a, swing: p !== undefined ? a - p : undefined };
  };
  const rows = states.map((st) => row(st, SEATS.filter((d) => (groupOf ? groupOf(d) : d.state) === st).map((d) => d.id)));
  const total = row('total', SEATS.map((d) => d.id));
  // the classic count uses the recorded national figure
  if (pair[0] === 'ALP' && pair[1] === 'COAL') {
    total.a = e.tpp;
    total.swing = prev ? e.tpp - prev.tpp : undefined;
  }
  return { pair, rows, total };
}
