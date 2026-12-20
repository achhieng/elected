// Mixed-member proportional representation (New Zealand). The party vote decides how many of the
// 120 seats each party is entitled to, by the Sainte-Laguë method, among the parties that clear
// the threshold: 5% of the party vote, or one electorate won. Electorate seats count first; the
// rest of a party's entitlement comes from its list. A party that wins more electorates than it is
// entitled to keeps them all, and the House grows by the difference (an overhang). Electorates won
// by independents, or by parties that do not qualify, come off the 120 before the share-out.
import { NORDIC_GOV, NORDIC_PARTIES } from '../data/nordic';
import { isCoalition, blocOf } from '../data/parties';
import type { GameState } from './types';
import { JUR } from './jur';

export const MMP_SEATS = 120;
export const MMP_THRESHOLD = 5;

/** The party vote by party, read from the national vote (blocs, and parties polled in their own right). */
export function partyVoteOf(prim: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(prim)) {
    if (!v) continue;
    const p = k === 'COAL' ? 'LIB' : k;
    out[p] = (out[p] ?? 0) + v;
  }
  const t = Object.values(out).reduce((a, b) => a + b, 0) || 1;
  for (const k of Object.keys(out)) out[k] = (out[k] / t) * 100;
  return out;
}

/** The Sainte-Laguë share-out: each seat goes to the highest votes / (2s + 1). */
export function sainteLague(votes: Record<string, number>, seats: number): Record<string, number> {
  const got: Record<string, number> = Object.fromEntries(Object.keys(votes).map((k) => [k, 0]));
  for (let i = 0; i < seats; i++) {
    let best = '';
    let q = -1;
    for (const [p, v] of Object.entries(votes)) {
      const x = v / (2 * got[p] + 1);
      if (x > q + 1e-12) {
        q = x;
        best = p;
      }
    }
    if (!best) break;
    got[best]++;
  }
  return got;
}

export interface MmpResult {
  /** parties that share in the list seats */
  qualified: string[];
  /** each party's entitlement under Sainte-Laguë */
  entitled: Record<string, number>;
  /** electorates won, by party */
  electorates: Record<string, number>;
  /** list seats, by party */
  list: Record<string, number>;
  /** seats in all, by party */
  total: Record<string, number>;
  overhang: number;
  /** the size of the House */
  house: number;
}

const outsideParty = (p: string) => p === 'IND' || p === 'OTH';

/** Share out the House from the party vote and the electorates won. */
export function allocate(partyVote: Record<string, number>, electorates: Record<string, number>, seats = mmpHouse()): MmpResult {
  const qualified = Object.keys({ ...partyVote, ...electorates }).filter((p) => !outsideParty(p) && ((partyVote[p] ?? 0) >= MMP_THRESHOLD || (electorates[p] ?? 0) >= 1));
  const outside = Object.entries(electorates)
    .filter(([p]) => !qualified.includes(p))
    .reduce((a, [, n]) => a + n, 0);
  const entitled = sainteLague(Object.fromEntries(qualified.map((p) => [p, partyVote[p] ?? 0])), seats - outside);
  const list: Record<string, number> = {};
  const total: Record<string, number> = {};
  let overhang = 0;
  for (const p of qualified) {
    const e = electorates[p] ?? 0;
    list[p] = Math.max(0, entitled[p] - e);
    total[p] = e + list[p];
    overhang += Math.max(0, e - entitled[p]);
  }
  for (const [p, n] of Object.entries(electorates)) if (!qualified.includes(p)) total[p] = (total[p] ?? 0) + n;
  return { qualified, entitled, electorates, list, total, overhang, house: seats + overhang };
}

/**
 * List seats for a fixed number of list places (for projections between elections, when the House
 * has the size the last election gave it): the share-out is run on a House just big enough, and
 * trimmed by the weakest claims if it overshoots.
 */
export function fillPlaces(partyVote: Record<string, number>, electorates: Record<string, number>, places: number): Record<string, number> {
  let a = allocate(partyVote, electorates);
  for (let t = MMP_SEATS + 1; t < MMP_SEATS + 30 && sum(a.list) < places; t++) a = allocate(partyVote, electorates, t);
  const list = { ...a.list };
  // trim: the party whose last list seat was the weakest claim gives it up first
  while (sum(list) > places) {
    const p = Object.keys(list)
      .filter((k) => list[k] > 0)
      .sort((x, y) => (partyVote[x] ?? 0) / (2 * a.entitled[x] - 1) - (partyVote[y] ?? 0) / (2 * a.entitled[y] - 1))[0];
    if (!p) break;
    list[p]--;
    a.entitled[p]--;
  }
  // still short (a party running out of claims): the biggest party takes the rest
  const big = Object.keys(partyVote).filter((p) => !outsideParty(p)).sort((x, y) => (partyVote[y] ?? 0) - (partyVote[x] ?? 0))[0];
  if (big) while (sum(list) < places) list[big] = (list[big] ?? 0) + 1;
  return list;
}

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

/** Which party fills each list place, in order: the biggest list delegations first. */
export function placeOrder(list: Record<string, number>): string[] {
  return Object.entries(list)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .flatMap(([p, n]) => Array(n).fill(p) as string[]);
}

/** The two blocs New Zealand's polls report: the left and the right. */
export const NZ_LEFT = ['ALP', 'GRN', 'TPM'];
export const NZ_RIGHT = ['LIB', 'ACTNZ', 'ONP'];

/**
 * The two blocs under MMP. New Zealand's are its polls' left and right; a parliament
 * that adopts MMP by law (Australia's, or a state's) splits Labor and the Greens from the Coalition.
 */
export function mmpBlocs(): { left: string[]; right: string[] } {
  const base = JUR.id === 'nz' ? { left: NZ_LEFT, right: NZ_RIGHT } : JUR.nordic ? { left: NORDIC_GOV[JUR.nordic].left, right: NORDIC_GOV[JUR.nordic].right } : { left: ['ALP', 'GRN'], right: ['LIB', 'LNP', 'NAT', 'CLP'] };
  const ids = Object.keys(BLOC_OF);
  if (!ids.length) return base;
  // parties that have chosen (or changed) their bloc
  const left = [...base.left.filter((p) => !BLOC_OF[p] || BLOC_OF[p] === 'left'), ...ids.filter((p) => BLOC_OF[p] === 'left' && !base.left.includes(p))];
  const right = [...base.right.filter((p) => !BLOC_OF[p] || BLOC_OF[p] === 'right'), ...ids.filter((p) => BLOC_OF[p] === 'right' && !base.right.includes(p))];
  return { left, right };
}
/** Each party's chosen bloc, kept in step with the game (parties with none set keep their usual side). */
const BLOC_OF: Record<string, 'left' | 'right' | 'none'> = {};
/** A bloc founded (and named) in the game, in place of the side's usual name. */
const BLOC_NAMES: { left?: string; right?: string } = {};
export function syncMmpBlocs(parties: Record<string, { id: string; mmpBloc?: 'left' | 'right' | 'none'; defunct?: boolean }>, names?: { left?: string; right?: string }) {
  for (const k of Object.keys(BLOC_OF)) delete BLOC_OF[k];
  for (const p of Object.values(parties)) if (p.mmpBloc && !p.defunct) BLOC_OF[p.id] = p.mmpBloc;
  BLOC_NAMES.left = names?.left;
  BLOC_NAMES.right = names?.right;
}
/** What a side is called: the name its founders gave it in the game, or the country's usual one. */
export function sideName(side: 'left' | 'right'): string {
  const own = BLOC_NAMES[side];
  if (own) return own;
  if (JUR.nordic) return side === 'left' ? NORDIC_GOV[JUR.nordic].leftName : NORDIC_GOV[JUR.nordic].rightName;
  return side === 'left' ? 'Left' : 'Right';
}
/**
 * The party that leads a side: the largest of its parties in the House (by the vote where none has a
 * seat). The side's usual lead party wins a tie.
 */
export function sideLead(seats: Record<string, number>, side: 'left' | 'right', vote: Record<string, number> = {}): string {
  const B = mmpBlocs();
  const list = side === 'left' ? B.left : B.right;
  const usual = side === 'left' ? 'ALP' : 'LIB';
  if (!list.length) return usual;
  const anySeats = list.some((p) => (seats[p] ?? 0) > 0);
  const size = (p: string) => (anySeats ? seats[p] ?? 0 : vote[p] ?? 0);
  return [...list].sort((a, b) => size(b) - size(a) || Number(b === usual) - Number(a === usual) || list.indexOf(a) - list.indexOf(b))[0];
}
/** The seats each party holds in the House now. */
export function seatsNow(s: Pick<GameState, 'seats'>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const x of Object.values(s.seats)) if (x.holder && !x.vacant) out[x.holder] = (out[x.holder] ?? 0) + 1;
  return out;
}
/** Who leads a side as the game stands (seats in the House, then the polls). */
export function leadOfSide(s: Pick<GameState, 'seats' | 'national' | 'parties'>, side: 'left' | 'right'): string {
  const vote: Record<string, number> = {};
  for (const p of Object.keys(s.parties)) vote[p] = (s.national.primary as Record<string, number>)[blocOf(p, s.parties)] ?? 0;
  return sideLead(seatsNow(s), side, vote);
}
/** A party's bloc under MMP: left, right, or unaligned. */
export function blocOfParty(p: string): 'left' | 'right' | 'none' {
  const B = mmpBlocs();
  return B.left.includes(p) ? 'left' : B.right.includes(p) ? 'right' : 'none';
}
/** Left-to-right order for a seat bar: the right, everyone else, then the left. */
export function barOrder(parties: string[]): string[] {
  const B = mmpBlocs();
  const rest = parties.filter((p) => !B.left.includes(p) && !B.right.includes(p));
  return [...B.right, ...rest, ...[...B.left].reverse()];
}
/** Seating order (left to right) for chamber diagrams: the left, everyone else, the right. */
export function seatOrder(): string[] {
  const B = mmpBlocs();
  if (JUR.id === 'nz') return NZ_SEAT_ORDER;
  if (JUR.nordic) return [...B.left.slice().reverse(), 'IND', 'OTH', ...nordicCentre(), ...B.right];
  return [...[...B.left].reverse(), 'IND', 'OTH', 'ONP', ...[...B.right].reverse()];
}
/**
 * Electorates won, as the list share-out sees them. Outside New Zealand the Coalition stands one
 * list (its party vote is one), so its parties' electorates count together, under the Liberals.
 */
export function listElectorates(won: Record<string, number>): Record<string, number> {
  if (JUR.id === 'nz') return { ...won };
  const out: Record<string, number> = {};
  for (const [p, n] of Object.entries(won)) {
    const k = isCoalition(p) ? 'LIB' : p;
    out[k] = (out[k] ?? 0) + n;
  }
  return out;
}
/** The size of the House before any overhang: 120 in New Zealand, otherwise 60% electorates and 40% list. */
export const mmpHouse = () => JUR.mmpSeats ?? MMP_SEATS;

/** The parties of the governing side under MMP: the lead party and its coalition partners. */
export function govSide(gov: { bloc: string; party: string; partners?: string[] }): string[] {
  return [gov.party, ...(gov.partners ?? [])];
}
/** The order parties sit in the chamber and on seat diagrams under MMP, left to right: each bloc together. */
export const NZ_SEAT_ORDER = ['GRN', 'TPM', 'ALP', 'TOPNZ', 'NZL', 'IND', 'OTH', 'ONP', 'ACTNZ', 'LIB'];

/**
 * Who governs after an MMP election: the larger bloc forms a coalition of its parties that won seats.
 * A bloc short of a majority governs as a minority with the support of the parties outside it.
 */
export function mmpGovernment(seats: Record<string, number>, house: number): { bloc: 'labor' | 'coalition'; partners: string[]; type: 'majority' | 'minority' } {
  const sum = (ps: string[]) => ps.reduce((a, p) => a + (seats[p] ?? 0), 0);
  const B = mmpBlocs();
  const right = sum(B.right);
  const left = sum(B.left);
  const bloc = right >= left ? 'coalition' : 'labor';
  const side = bloc === 'coalition' ? B.right : B.left;
  const lead = sideLead(seats, bloc === 'coalition' ? 'right' : 'left');
  const partners = side.filter((p) => p !== lead && (seats[p] ?? 0) > 0);
  return { bloc, partners, type: sum(side) >= Math.floor(house / 2) + 1 ? 'majority' : 'minority' };
}
/** The left's share of the two blocs' party vote (New Zealand's stand-in for the two-party-preferred). */
export function blocShare(prim: Record<string, number>): number {
  const pv = partyVoteOf(prim);
  const B = mmpBlocs();
  const l = B.left.reduce((a, p) => a + (pv[p] ?? 0), 0);
  const r = B.right.reduce((a, p) => a + (pv[p] ?? 0) + (isCoalition(p) && p !== 'LIB' ? 0 : 0), 0);
  return l + r > 0 ? (l / (l + r)) * 100 : 50;
}

/** The seats each party holds, electorate and list (for summaries and the Pollypedia). */
export function seatSplit(s: Pick<GameState, 'seats'>, isList: (id: string) => boolean): Record<string, { elect: number; list: number }> {
  const out: Record<string, { elect: number; list: number }> = {};
  for (const [id, seat] of Object.entries(s.seats)) {
    if (!seat.holder || seat.vacant) continue;
    const r = (out[seat.holder] = out[seat.holder] ?? { elect: 0, list: 0 });
    if (isList(id)) r.list++;
    else r.elect++;
  }
  return out;
}

/** The Nordic parties outside both blocs (the Moderates in Denmark, Greenland's Naleraq). */
export function nordicCentre(): string[] {
  if (!JUR.nordic) return [];
  const B = mmpBlocs();
  return NORDIC_PARTIES[JUR.nordic].map((p) => p.id).filter((p) => !B.left.includes(p) && !B.right.includes(p));
}
/** Coalition-and-bloc politics: New Zealand under MMP, and the Nordic parliaments. */
export const blocPolitics = () => !!JUR.mmp || !!JUR.nordic;

/**
 * The Nordic way of governing: the larger bloc's main party leads, usually in a minority. It takes into
 * cabinet the partners it already had (if they are still in the bloc and the House), or else the next
 * largest parties of its bloc until the cabinet holds about two-fifths of the House (at most three
 * partners); the rest of its bloc supports it from outside.
 */
export function nordicCabinet(seats: Record<string, number>, side: 'left' | 'right', current?: { bloc: string; partners?: string[] }): { partners: string[]; support: string[] } {
  const B = mmpBlocs();
  // the side's largest party leads; the rest follow in the side's usual order
  const lead = sideLead(seats, side);
  const bloc = [lead, ...(side === 'left' ? B.left : B.right).filter((p) => p !== lead && (seats[p] ?? 0) > 0)];
  const house = Object.values(seats).reduce((a, b) => a + b, 0);
  const same = current && (current.bloc === 'labor') === (side === 'left');
  let partners = same ? (current!.partners ?? []).filter((p) => (seats[p] ?? 0) > 0) : [];
  if (!same || !partners.length) {
    partners = [];
    let n = seats[lead] ?? 0;
    for (const p of bloc.slice(1).sort((a, b) => (seats[b] ?? 0) - (seats[a] ?? 0))) {
      if (n >= house * 0.4 || partners.length >= 3) break;
      partners.push(p);
      n += seats[p] ?? 0;
    }
  }
  return { partners, support: bloc.slice(1).filter((p) => !partners.includes(p)) };
}
