// Realism for the 2026 state elections: in the twelve weeks before Victoria's (28 November) and South
// Australia's (21 March) polling days, each seat is eased toward the party that really won it. The
// statewide vote already follows the real polls to the real result (data/federal2025.ts, the state
// packs); this lines the seats up with it, so the night looks like the real one: the Coalition's
// landslide in Victoria, Labor's collapse to One Nation and the Greens; Labor's landslide in South
// Australia with One Nation ahead of the Liberals. Every seat is eased toward its real result, the
// player's own included: holding it against the tide is the player's job. A game whose election has
// moved off the real date is left alone.
import { REAL_2026, SA_2026_PRIMARY, VIC_2026_PRIMARY } from '../data/real2026';
import { realSeatResult } from './realBooths';
import { JUR } from './jur';
import { CA_2025_SHARES } from '../data/caPre';
import { projectAll, SEATS, modelPrimaries } from './model';
import type { GameState } from './types';

const WINDOW_DAYS = 84;
const CAP = 14;

export function steerToReal(s: GameState) {
  const real = REAL_2026[JUR.id];
  if (!real || s.flags.startVote || s.electionDate !== real.date || s.date >= real.date) return;
  // Canada: only a game that began in the House elected in 2021
  if (JUR.id === 'ca' && !s.flags.caReal) return;
  const days = (new Date(real.date).getTime() - new Date(s.date).getTime()) / 864e5;
  if (days > WINDOW_DAYS) return;
  // the statewide vote closes on the real result over the last five weeks (it is already heading there)
  if (days <= 35) {
    const pull = days < 14 ? 0.6 : 0.35;
    const p = s.national.primary as Record<string, number>;
    for (const [b, v] of Object.entries(real.primary)) if (p[b] !== undefined) p[b] += (v - p[b]) * pull;
  }
  const proj = projectAll(s);
  // nearer the day, firmer
  const k = days < 21 ? 1.4 : days < 49 ? 1 : 0.6;
  // seats whose real first preferences are on file: each party eased toward its real vote there
  // (the Victorian Socialists' vote in the inner north and west, which carried the Greens past Labor)
  // Victoria: the VEC's count in every seat (first preferences by party), else the ABC's; South
  // Australia: ECSA's first preferences by district
  const firsts: Record<string, Record<string, number>> = JUR.id === 'vic' ? { ...VIC_2026_PRIMARY, ...vecFirsts() } : JUR.id === 'sa' ? SA_2026_PRIMARY : JUR.id === 'ca' ? CA_2025_SHARES : {};
  for (const [id, want] of Object.entries(firsts)) {
    const seat = s.seats[id];
    if (!seat || seat.vacant) continue;
    // (the projection just made already holds this seat's modelled vote)
    const cur = proj[id]?.prim ?? modelPrimaries(s, id);
    for (const [p, v] of Object.entries(want)) {
      if (cur[p] === undefined) continue;
      seat.localSwing[p] = Math.max(-25, Math.min(25, (seat.localSwing[p] ?? 0) + (v - cur[p]) * (days < 14 ? 0.9 : 0.5 * k)));
    }
  }
  for (const d of SEATS) {
    const want = real.winners[d.id];
    const o = proj[d.id];
    const seat = s.seats[d.id];
    // a seat with its real first preferences on file is steered by them, and the preferences decide it
    if (!want || !o || !seat || seat.vacant || (firsts[d.id] && days > 14)) continue;
    const ls = seat.localSwing;
    const bump = (p: string, v: number) => (ls[p] = Math.max(-CAP, Math.min(CAP, (ls[p] ?? 0) + v)));
    if (o.winner !== want) {
      // Canada's 2025 night lands riding by riding (first past the post: a close seat needs a firmer push)
      const firm = JUR.id === 'ca' && days < 15 ? 2.2 : 1;
      bump(want, 0.9 * k * firm);
      bump(o.winner, -0.6 * k * firm);
    } else {
      // won, but only just: a little more room so the night's noise does not undo it
      const margin = (o.tcp[0]?.pct ?? 50) - 50;
      if (margin < 2) bump(want, 0.35 * k);
    }
  }
}

/** Each Victorian seat's real first preferences from the VEC's count, in the game's party codes. */
function vecFirsts() {
  const out: Record<string, Record<string, number>> = {};
  for (const d of SEATS) {
    const r = realSeatResult('vic', d.id);
    if (!r) continue;
    const o: Record<string, number> = {};
    for (const [c, v] of Object.entries(r.T)) {
      const k = c === 'LDP' ? 'LBT' : c;
      o[k] = (o[k] ?? 0) + v;
    }
    out[d.id] = o;
  }
  return out;
}
