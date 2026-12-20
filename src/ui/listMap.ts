// Multi-member (list PR) maps: how a constituency and its members are coloured. A constituency takes
// the colour of whoever leads it, by party or by bloc; its members' circles sit in a block ordered
// left to right like the chamber.
import { mmpBlocs, seatOrder } from '../engine/mmp';
import { NORDIC_GOV, type NordicId } from '../data/nordic';
import { JUR } from '../engine/jur';
import { partyColor } from './common';
import type { GameState } from '../engine/types';

export type BlocSide = 'left' | 'right' | 'centre';
export const sideOf = (party: string): BlocSide => {
  const B = mmpBlocs();
  return B.left.includes(party) ? 'left' : B.right.includes(party) ? 'right' : 'centre';
};
/** A bloc's colour: its leading party's, or grey for the parties of neither. */
export function blocColor(g: GameState, side: BlocSide) {
  const B = mmpBlocs();
  return side === 'centre' ? '#8b929b' : partyColor(g, (side === 'left' ? B.left : B.right)[0] ?? 'OTH');
}
export function blocName(side: BlocSide) {
  const N = JUR.nordic ? NORDIC_GOV[JUR.nordic as NordicId] : undefined;
  return side === 'left' ? N?.leftName ?? 'Left' : side === 'right' ? N?.rightName ?? 'Right' : 'Others';
}
/** A vote by party, summed by bloc. */
export function byBloc(prim: Record<string, number>): Record<BlocSide, number> {
  const out: Record<BlocSide, number> = { left: 0, right: 0, centre: 0 };
  for (const [p, v] of Object.entries(prim)) if (p !== 'OTH' || v > 0) out[sideOf(p)] += v;
  return out;
}
/** Who leads a vote: the largest party, or the larger bloc. */
export function leadColor(g: GameState, prim: Record<string, number>, bloc: boolean) {
  if (bloc) {
    const b = byBloc(prim);
    const side = (Object.keys(b) as BlocSide[]).filter((s) => s !== 'centre' || (b.centre > b.left && b.centre > b.right)).sort((x, y) => b[y] - b[x])[0];
    return blocColor(g, side);
  }
  const top = Object.entries(prim).filter(([p]) => p !== 'OTH').sort((a, b) => b[1] - a[1])[0];
  return partyColor(g, top?.[0] ?? 'OTH');
}
/** A member's colour: their party's, or their bloc's. */
export const memberColor = (g: GameState, party: string, bloc: boolean) => (bloc ? blocColor(g, sideOf(party)) : partyColor(g, party));
/** Left-to-right order of the parties (for the rows of a seat block). */
export function partyRank() {
  const order = seatOrder();
  return (party: string) => {
    const i = order.indexOf(party);
    return i < 0 ? order.indexOf('OTH') + 0.5 : i;
  };
}
/** A constituency's id on the map, from its name. */
export const electorateId = (seatId: string) => seatId.replace(/-\d+$/, '');

/** Black or white text, whichever reads on a party's colour. */
export const inkOn = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#fff';
  const n = parseInt(m[1], 16);
  const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.62 ? '#111' : '#fff';
};
