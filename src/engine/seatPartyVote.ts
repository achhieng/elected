// An electorate's party vote. New Zealand publishes the party vote for every electorate; the game
// starts from each electorate's 2023 party vote and moves it with the national party vote
// (proportionally, so no party's share goes below zero). A parliament that has adopted MMP by law
// starts from each seat's own first-preference vote instead.
import { SEAT_BY_ID } from './model';
import { JUR } from './jur';
import { NZ_PARTY_VOTE_2023 } from '../data/nz';
import type { GameState } from './types';

const key = (p: string) => (p === 'COAL' ? 'LIB' : p);
const norm = (o: Record<string, number>) => {
  const t = Object.values(o).reduce((a, b) => a + Math.max(0, b), 0) || 1;
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, (Math.max(0, v) / t) * 100]));
};

/**
 * How much a party's local effort in an electorate lifts its party vote there (points): the work
 * that builds the electorate vote (doorknocking, local campaigns, a strong or well-known candidate,
 * the player's own following) carries about half over to the party vote, because the same voters
 * hear the same pitch. Under MMP parties campaign for both votes at once.
 */
export const PARTY_VOTE_CARRY = 0.5;
export function localPartyBoost(state: Pick<GameState, 'seats' | 'people'>, seatId: string): Record<string, number> {
  const s = state.seats[seatId];
  if (!s) return {};
  const out: Record<string, number> = {};
  for (const [p, id] of Object.entries(s.candidates)) {
    const c = state.people[id];
    let v = (s.campaign[p] ?? 0) + Math.max(-3, Math.min(6, s.localSwing[p] ?? 0));
    if (c) v += ((c.quality ?? 5) - 5) * 0.22 + (c.isPlayer ? s.playerPop ?? 0 : 0);
    out[key(p)] = v * PARTY_VOTE_CARRY;
  }
  // relative to the effort every party puts in: only standing out moves the vote
  const vals = Object.values(out);
  const mean = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  for (const k of Object.keys(out)) {
    out[k] -= mean;
    if (Math.abs(out[k]) < 0.01) delete out[k];
  }
  return out;
}
/** The national party vote lifted by every electorate's local effort (as it will be counted). */
export function nationalLocalBoost(state: Pick<GameState, 'seats' | 'people'>): Record<string, number> {
  const ids = Object.keys(state.seats).filter((id) => !SEAT_BY_ID[id]?.list && !id.startsWith('list-'));
  const out: Record<string, number> = {};
  for (const id of ids) for (const [p, v] of Object.entries(localPartyBoost(state, id))) out[p] = (out[p] ?? 0) + v / ids.length;
  return out;
}

/** The party vote (%) in an electorate, given the national party vote (keyed by party, or 'COAL' for National). */
export function seatPartyVote(seatId: string, national: Record<string, number>, exact = false, state?: Pick<GameState, 'seats' | 'people'>): Record<string, number> {
  const d = SEAT_BY_ID[seatId];
  const nat: Record<string, number> = {};
  for (const [k, v] of Object.entries(national)) if (v > 0) nat[key(k)] = (nat[key(k)] ?? 0) + v;
  if (!d) return norm(nat);
  const nz = JUR.id === 'nz' && d.partyVote;
  const base: Record<string, number> = nz ? { ...d.partyVote! } : norm(d.primaries ?? {});
  const was: Record<string, number> = {};
  if (nz) for (const [k, v] of Object.entries(NZ_PARTY_VOTE_2023)) was[key(k)] = v;
  const out: Record<string, number> = {};
  for (const [p, v] of Object.entries(base)) {
    if (p === 'OTH') continue;
    const before = nz ? was[p] : undefined;
    const now = nat[p];
    out[p] = exact || !before || now === undefined ? v : v * (now / before);
  }
  // parties new since then take their national share
  for (const [p, v] of Object.entries(nat)) if (out[p] === undefined && p !== 'OTH') out[p] = v;
  // the local campaign: what lifts a party's electorate vote lifts its party vote here too
  if (state && !exact) for (const [p, v] of Object.entries(localPartyBoost(state, seatId))) out[p] = Math.max(0.1, (out[p] ?? 0) + v);
  return norm(out);
}
