// Favours owed. When the player knocks on doors for another candidate, writes them a cheque or hosts
// their fundraiser, the candidate remembers it, and remembers it most if they win. Their goodwill (a
// person's warmth towards the player) is what colleagues weigh when the player runs for a leadership
// post, asks for an endorsement or stands in a primary.
import { SEAT_BY_ID } from './model';
import { fullName } from './people';
import { clamp, msg, player } from './helpers';
import type { GameState, Person } from './types';

/** The candidate of the player's party in a seat, if it is someone else. */
export function candidateIn(s: GameState, seatId?: string): Person | undefined {
  const me = player(s);
  const seat = seatId ? s.seats[seatId] : undefined;
  if (!seat) return undefined;
  const id = seat.candidates[me.party] ?? (s.people[seat.memberId]?.party === me.party ? seat.memberId : undefined);
  const p = id ? s.people[id] : undefined;
  return p && p.id !== me.id && p.alive && !p.retired ? p : undefined;
}
/** Record a favour: goodwill now, and a debt that is called in if they win. */
export function help(s: GameState, p: Person, warmth: number, points: number) {
  p.warmth = clamp((p.warmth ?? 0) + warmth, -100, 100);
  const h = (s.player.helped = s.player.helped ?? {});
  h[p.id] = (h[p.id] ?? 0) + points;
}
/** How many sitting members and candidates of the player's own party think well of them (warmth 40 or more). */
export function allies(s: GameState, state?: string): Person[] {
  const me = player(s);
  return Object.values(s.people).filter((p) => p.id !== me.id && p.party === me.party && p.alive && !p.retired && (p.warmth ?? 0) >= 40 && (!!p.senate || (!!p.seatId && s.seats[p.seatId]?.memberId === p.id)) && (!state || p.senate?.state === state || SEAT_BY_ID[p.seatId ?? '']?.state === state));
}
/** The room's feeling towards the player among their party's sitting members: -1 (hostile) to +1. */
export function caucusGoodwill(s: GameState): number {
  const me = player(s);
  const room = Object.values(s.people).filter((p) => p.id !== me.id && p.party === me.party && p.alive && !p.retired && (!!p.senate || (!!p.seatId && s.seats[p.seatId]?.memberId === p.id)));
  if (!room.length) return 0;
  return clamp(room.reduce((a, p) => a + (p.warmth ?? 0), 0) / room.length / 50, -1, 1);
}
/** After an election or a primary: the candidates the player helped who won are in their debt. */
export function settleHelped(s: GameState) {
  const h = s.player.helped;
  // general elections only: a special election in between settles nothing
  const n = s.elections.reduce((a, e) => a + (e.kind === 'by-election' ? 0 : 1), 0);
  if (s.flags.helpedAt === n) return;
  s.flags.helpedAt = n;
  if (!h || !Object.keys(h).length || !n) return;
  const won: Person[] = [];
  const lost: Person[] = [];
  for (const [id, pts] of Object.entries(h)) {
    const p = s.people[id];
    if (!p || !p.alive) continue;
    const sits = !!p.senate || (!!p.seatId && s.seats[p.seatId]?.memberId === p.id);
    if (sits) {
      p.warmth = clamp((p.warmth ?? 0) + 10 + Math.min(18, pts * 4), -100, 100);
      won.push(p);
    } else {
      p.warmth = clamp((p.warmth ?? 0) + 3, -100, 100);
      lost.push(p);
    }
  }
  s.player.helped = {};
  if (!won.length && !lost.length) return;
  s.player.pc += won.length * 2;
  msg(s, {
    from: s.chiefOfStaffId,
    title: won.length ? `${won.length} candidate${won.length === 1 ? '' : 's'} you helped won` : 'The candidates you helped lost',
    body: `${won.length ? `${won.slice(0, 8).map((p) => `${fullName(p)}${p.seatId ? ` (${SEAT_BY_ID[p.seatId]?.name ?? ''})` : ''}`).join(', ')}${won.length > 8 ? ' and others' : ''} won, and they know who knocked on doors and raised money for them. They are likelier to back you for a leadership post, to stand with you in a primary and to speak up for you when it counts. +${won.length * 2} political capital.` : ''}${lost.length ? `${won.length ? '\n\n' : ''}${lost.slice(0, 6).map((p) => fullName(p)).join(', ')} lost, and will remember the help all the same.` : ''}`,
    kind: 'info',
    popup: won.length > 0,
  });
}
