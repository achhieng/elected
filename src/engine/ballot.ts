// What reaches the ballot box in a dominant-party state (see engine/regime.ts). Kept apart from the
// regime's weekly life so the vote model can use it without an import cycle.
import { JUR } from './jur';
import type { GameState } from './types';

/** Whether a party is on the ballot paper. */
export function onBallot(s: Pick<GameState, 'regime'>, party: string) {
  const R = (s as GameState).regime;
  return !R || R.party !== party || R.status === 'registered';
}

/**
 * What reaches the ballot box: the latent vote, with a struck-off party's voters redistributed and the
 * opposition's vote suppressed by pressure.
 */
export function ballotVote(s: Pick<GameState, 'regime'>, prim: Record<string, number>): Record<string, number> {
  const R = (s as GameState).regime;
  if (!JUR.oneParty || !R) return prim;
  const out = { ...prim };
  const ruling = 'LIB';
  const v = out[R.party] ?? 0;
  if (R.status !== 'registered' && v > 0) {
    out[R.party] = 0;
    const others = Object.keys(out).filter((p) => p !== R.party && p !== ruling && p !== R.vessel && (out[p] ?? 0) > 0);
    const give = (p: string, x: number) => (out[p] = (out[p] ?? 0) + x);
    if (R.vessel) {
      // most of the party's voters find its candidates on the borrowed line
      give(R.vessel, v * 0.68);
      give(ruling, v * 0.16);
      for (const p of others) give(p, (v * 0.16) / Math.max(1, others.length));
    } else {
      give(ruling, v * 0.36);
      give('FUN', v * 0.36);
      const rest = others.filter((p) => p !== 'FUN');
      for (const p of rest) give(p, (v * 0.28) / Math.max(1, rest.length));
    }
  } else if (v > 0) {
    // on the ballot, under pressure: fear and inducements cost it votes (relative to the 2022 climate)
    const f = Math.max(-0.2, Math.min(0.25, (R.pressure - 70) / 150 - (R.network - 42) / 400));
    out[R.party] = v * (1 - f);
    out[ruling] = (out[ruling] ?? 0) + v * f;
  }
  return out;
}

