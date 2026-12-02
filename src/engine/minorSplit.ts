/**
 * Inside "Others": the parties too small to be polled in their own right, each with an estimated
 * share. New Zealand's from how they polled in 2023; elsewhere, the game's minor parties weighted by
 * how many seats they contest. Parties polled on their own (or winning seats) are never in here.
 */
import { JUR } from './jur';
import { blocOf } from '../data/parties';
import type { GameState } from './types';

// New Zealand's parties outside Parliament, weighted roughly as they polled in 2023
export const NZ_MINOR: [string, number][] = [['Legalise Cannabis', 0.45], ['NewZeal', 0.33], ['Freedoms NZ', 0.33], ['DemocracyNZ', 0.24], ['Animal Justice', 0.15], ['New Conservatives', 0.13], ['Leighton Baker Party', 0.12], ["Women's Rights", 0.07], ['New Nation', 0.03]];

export function othersSplit(g: GameState, othPct: number): { name: string; pct: number; party?: string }[] {
  if (othPct <= 0) return [];
  if (JUR.mmp) {
    const w = NZ_MINOR.reduce((a, [, x]) => a + x, 0);
    return NZ_MINOR.map(([name, x]) => ({ name, pct: (othPct * x) / w }));
  }
  const counts: Record<string, number> = {};
  for (const seat of Object.values(g.seats)) for (const p of Object.keys(seat.candidates)) if (p !== 'IND' && p !== 'OTH' && blocOf(p, g.parties) === 'OTH' && !g.parties[p]?.defunct) counts[p] = (counts[p] ?? 0) + 1;
  const tot = Object.values(counts).reduce((a, b) => a + b, 0);
  if (!tot) return [{ name: 'Other parties', pct: othPct }];
  const named = Object.entries(counts).map(([p, n]) => ({ name: g.parties[p]?.short ?? p, pct: ((othPct * 0.8) * n) / tot, party: p }));
  return [...named, { name: 'Other parties and candidates', pct: othPct * 0.2 }].sort((a, b) => b.pct - a.pct);
}
