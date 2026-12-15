// When a party will turn on its leader. A spill (a stalking horse, a coup or a challenge in the
// party room) only comes after three quarterly reports in a row with the party's polling down,
// or three in a row with the polls saying a government would lose its majority. Once a spill
// has happened, the count starts again: no leader faces a challenge every few weeks.
import { blocOf, isCoalition } from '../data/parties';
import { MAJORITY } from './model';
import type { GameState, QuarterSnapshot } from './types';

export interface SpillWatch {
  /** quarterly reports in a row with the party's primary vote down */
  down: number;
  /** quarterly reports in a row with the polls showing a government losing its majority */
  losing: number;
  /** the primary vote at the last quarterly report */
  last?: number;
}

export const SPILL_QUARTERS = 3;

const watchOf = (s: GameState, key: string): SpillWatch => ((s.spillWatch = s.spillWatch ?? {})[key] = s.spillWatch[key] ?? { down: 0, losing: 0 });

/** Is this party (a leader key: ALP, LIB, NAT, GRN …) in government? */
function governs(s: GameState, key: string) {
  return s.government.bloc === 'labor' ? key === 'ALP' : isCoalition(key) || key === 'LIB';
}

/** At each quarterly report: count the quarters of falling polls and of a government on track to lose. */
export function updateSpillWatch(s: GameState, now: QuarterSnapshot) {
  const govSeats = Object.entries(now.seats)
    .filter(([p]) => (s.government.bloc === 'labor' ? p === 'ALP' : isCoalition(p)))
    .reduce((a, [, n]) => a + n, 0);
  for (const key of Object.keys(s.leaders)) {
    if (!s.parties[key] || s.parties[key].defunct) continue;
    const w = watchOf(s, key);
    const b = key === 'LIB' || key === 'LNP' || key === 'NAT' ? 'COAL' : blocOf(key, s.parties);
    const v = (now.primary as Record<string, number>)[b];
    if (v === undefined) continue;
    w.down = w.last !== undefined && v < w.last - 0.2 ? w.down + 1 : 0;
    w.last = v;
    w.losing = governs(s, key) && govSeats < MAJORITY ? w.losing + 1 : 0;
  }
}

/** May anyone in this party move against the leader now? */
export function spillAllowed(s: GameState, key: string) {
  // a sitting President cannot be spilled by the party: the party leads in Congress, he leads it
  if (s.us && s.leaders[key === 'LNP' ? 'LIB' : key] === s.us.presidentId) return false;
  const w = s.spillWatch?.[key === 'LNP' ? 'LIB' : key];
  return !!w && (w.down >= SPILL_QUARTERS || w.losing >= SPILL_QUARTERS);
}

/** A spill has happened: the count starts again. */
export function spillUsed(s: GameState, key: string) {
  const w = watchOf(s, key === 'LNP' ? 'LIB' : key);
  w.down = 0;
  w.losing = 0;
}

/** For the Party tab: how close the party is to a leadership spill. */
export function spillPressure(s: GameState, key: string) {
  const w = s.spillWatch?.[key === 'LNP' ? 'LIB' : key];
  return { down: w?.down ?? 0, losing: w?.losing ?? 0, allowed: spillAllowed(s, key), governs: governs(s, key) };
}
