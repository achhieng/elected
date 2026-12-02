// Independents who used to wear a party label: MPs who quit or were expelled, and members and
// candidates who lost preselection and run anyway. They carry a personal vote out of their old
// party's base, sized by their standing (quality, profile and, for the player, local popularity).
// A weak one may not recontest at all, and endorses someone else instead.
import type { GameState, Person } from './types';
import type { Rng } from './rng';
import { SEAT_BY_ID, prevPrimaries } from './model';
import { addHistory, fullName } from './people';
import { clamp, log, msg, news, partyName, player } from './helpers';

/** The share of their old party's vote an ex-party independent keeps (0.06–0.5). */
export function personalShare(s: GameState, p: Person, seatId: string): number {
  const sitting = s.seats[seatId]?.memberId === p.id;
  let share = 0.12 + (p.quality - 4) * 0.04 + (sitting ? 0.1 : 0);
  if (p.isPlayer) share += (s.player.stats.localPopularity - 35) / 260 + (s.player.stats.popularity - 35) / 600;
  else share += (p.ambition - 5) * 0.006;
  return clamp(share, 0.06, 0.5);
}

/**
 * After the seat model has run: move the personal vote of an ex-party independent from their old
 * party to them. Works on primary shares (any scale); returns the same object.
 */
export function applyPersonalVote(s: GameState, seatId: string, out: Record<string, number>) {
  const id = s.seats[seatId]?.candidates.IND;
  const p = id ? s.people[id] : undefined;
  if (!p?.formerParty) return out;
  const prev = prevPrimaries(s, seatId);
  const base = prev[p.formerParty] ?? out[p.formerParty] ?? 0;
  const pv = base * personalShare(s, p, seatId);
  out.IND = (out.IND ?? 0) * 0.6 + pv + 1.5;
  if (out[p.formerParty] !== undefined) out[p.formerParty] = Math.max(0.15, out[p.formerParty] - pv * 0.75);
  return out;
}

/** A strong enough figure runs as an independent; a weak one retires and endorses someone. */
export function wouldRunAsIndependent(s: GameState, rng: Rng, p: Person, seatId: string, sitting: boolean) {
  if (p.isPlayer) return false;
  const share = personalShare(s, p, seatId);
  const chance = clamp((sitting ? 0.2 : 0.02) + (share - 0.12) * 1.6 + (p.ambition - 5) * 0.03, 0.02, 0.9);
  return rng.chance(chance);
}

/** Someone the party dropped (or who quit it) stands as an independent. */
export function standAsIndependent(s: GameState, p: Person, seatId: string, why: string) {
  const seat = s.seats[seatId];
  const old = p.party;
  const prevInd = s.people[seat.candidates.IND ?? ''];
  // a stronger independent already in the field stays; this one stands aside
  if (prevInd && prevInd.id !== p.id && prevInd.quality >= p.quality) return false;
  p.formerParty = old !== 'IND' ? old : p.formerParty;
  p.party = 'IND';
  p.faction = '';
  p.retired = false;
  p.retiringAtElection = false;
  if (s.seats[seatId].memberId === p.id) seat.retiring = false;
  p.kind = s.seats[seatId].memberId === p.id ? 'politician' : 'candidate';
  p.seatId = seatId;
  seat.candidates.IND = p.id;
  const d = SEAT_BY_ID[seatId];
  addHistory(p, s.date, `Quit the ${partyName(s, old)} and nominated as an independent for ${d.name} (${why})`);
  log(s, { kind: 'career', text: `${fullName(p)} will run as an independent in ${d.name} after ${why}`, people: [p.id], seats: [seatId] });
  news(s, { outlet: 'The National Ledger', headline: `${fullName(p)} to run as an independent in ${d.name} after ${why}`, tone: 'neutral', about: [p.id] });
  const me = player(s);
  if (me.seatId === seatId && !p.isPlayer) msg(s, { from: s.chiefOfStaffId, title: `${fullName(p)} is running in ${d.name}`, body: `${fullName(p)} has quit the ${partyName(s, old)} and will stand as an independent in your seat after ${why}. They will take part of the ${partyName(s, old)} vote with them.`, kind: 'info', popup: true });
  return true;
}

/** An ex-party independent who will not recontest backs someone else. */
export function retireAndEndorse(s: GameState, rng: Rng, p: Person, seatId: string) {
  const seat = s.seats[seatId];
  const d = SEAT_BY_ID[seatId];
  if (seat.candidates.IND === p.id) delete seat.candidates.IND;
  if (seat.memberId === p.id) {
    p.retiringAtElection = true;
    seat.retiring = true;
  }
  // back the closest fit: their old party if it has made peace, otherwise the strongest other candidate
  const options = Object.entries(seat.candidates).filter(([party, id]) => s.people[id] && party !== 'IND');
  const pick = options.find(([party]) => party === p.formerParty && rng.chance(0.3)) ?? rng.pick(options.filter(([party]) => party !== p.formerParty).length ? options.filter(([party]) => party !== p.formerParty) : options);
  if (pick) {
    const [party, id] = pick;
    seat.campaign[party] = (seat.campaign[party] ?? 0) + 0.6 + p.quality * 0.08;
    addHistory(p, s.date, `Retired from ${d.name} and endorsed ${fullName(s.people[id])} (${partyName(s, party)})`);
    news(s, { outlet: 'The National Ledger', headline: `${fullName(p)} won't recontest ${d.name}, endorses ${fullName(s.people[id])}`, tone: 'neutral', about: [p.id, id] });
  } else {
    addHistory(p, s.date, `Announced they will not recontest ${d.name}`);
    news(s, { outlet: 'The National Ledger', headline: `${fullName(p)} won't recontest ${d.name}`, tone: 'neutral', about: [p.id] });
  }
}

/**
 * When the campaign starts: each ex-party independent MP looks at their chances. Too weak (a low
 * standing and little personal vote) and they bow out, endorsing someone else.
 */
export function independentsDecide(s: GameState, rng: Rng) {
  for (const [seatId, seat] of Object.entries(s.seats)) {
    const p = s.people[seat.candidates.IND ?? ''];
    if (!p || p.isPlayer || !p.formerParty || seat.memberId !== p.id) continue;
    const share = personalShare(s, p, seatId);
    if (share < 0.16 && p.quality < 5 && rng.chance(0.75)) retireAndEndorse(s, rng, p, seatId);
  }
}
