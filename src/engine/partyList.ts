// Party lists (MMP). Each party ranks its candidates before a general election: the leader first,
// the deputy and the front bench near the top, sitting list MPs next, then the candidates it most
// wants in Parliament. Electorate candidates can stand on the list too (dual candidates); some MPs in
// safe electorates are left off, expected to hold their seats. When the list seats are shared out,
// each party's go down its list in order, skipping anyone who has won an electorate.
//
// Until the campaign starts the ranking is provisional (it moves as people rise and fall); the
// parties lock their lists in when the election is called. The player can lobby for a higher place.
import { JUR } from './jur';
import { SEATS, SEAT_BY_ID, heldSeat } from './model';
import { mmpHouse, partyVoteOf } from './mmp';
const leaderKey = (party: string) => (party === 'LNP' ? 'LIB' : party);
import type { GameState, Person } from './types';

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

/** Parties that stand a list (every party contesting the party vote but independents). */
export const listParties = (s: GameState) => Object.values(s.parties).filter((p) => !p.defunct && p.id !== 'IND' && p.id !== 'OTH').map((p) => p.id);

/** How many places a party's list runs to: well past the seats it can expect. */
export function listLength(s: GameState, party: string) {
  const pv = partyVoteOf(s.national.primary as Record<string, number>)[party] ?? 2;
  return Math.max(12, Math.min(75, Math.round((pv / 100) * mmpHouse() * 1.6) + 6));
}

export interface ListEntry {
  id: string;
  /** the electorate the person is also contesting (a dual candidate), if any */
  seat?: string;
  /** why they sit where they do */
  note: string;
}

/** Why a person is on (or off) the list, and how strongly the party wants them in. */
function standing(s: GameState, party: string, p: Person): { score: number; note: string } | null {
  const key = leaderKey(party);
  const q = p.quality ?? 5;
  const noise = hash(p.id + party) * 40;
  const seatId = Object.keys(s.seats).find((id) => s.seats[id].candidates[party] === p.id && !id.startsWith('list-'));
  const sitting = !!p.seatId && s.seats[p.seatId]?.memberId === p.id;
  const listMp = sitting && p.seatId!.startsWith('list-');
  let score: number;
  let note: string;
  if (s.leaders[key] === p.id) {
    score = 10000;
    note = 'Party leader';
  } else if (s.deputies?.[key] === p.id) {
    score = 9000;
    note = 'Deputy leader';
  } else if (p.portfolio || /Minister|Spokesperson|Treasurer|Attorney/.test(p.office ?? '')) {
    score = 5000 + q * 60 + noise;
    note = s.government.ministry.some((m) => m.personId === p.id) ? 'Minister' : 'Front bench';
  } else if (listMp) {
    score = 3000 + q * 60 + noise;
    note = 'Sitting list MP';
  } else if (sitting) {
    // an electorate MP: the safer the seat, the less the party needs them on the list
    const m = heldSeat(s, p.seatId!).margin ?? 5;
    if (m > 12 && hash(p.id + 'safe') < 0.6) return null;
    score = 2500 + q * 60 - m * 25 + noise;
    note = m > 12 ? 'Electorate MP (safe seat)' : 'Electorate MP';
  } else if (seatId) {
    score = 1200 + q * 60 + noise;
    note = 'Electorate candidate';
  } else {
    score = 800 + q * 60 + noise;
    note = 'List-only candidate';
  }
  // the members' list ballot sets the order of the places below the front bench
  const ballot = s.listPrimary?.[party]?.indexOf(p.id) ?? -1;
  if (ballot >= 0 && score < 4900) {
    score = 4800 - ballot * 120;
    note = `Members' ballot: ranked ${ballot + 1}`;
  }
  if (p.isPlayer) {
    const boost = s.player.listBoost ?? 0;
    score += boost * 160 + (s.player.stats.recognition ?? 0) * 6 + (s.player.skills.networking ?? 0) * 30;
    if (s.flags.listOnly && score < 2000) note = 'List-only candidate';
  }
  return { score, note };
}

/** A party's list as it stands: locked in once the campaign starts, provisional before. */
export function partyList(s: GameState, party: string): ListEntry[] {
  const locked = s.partyLists?.[party];
  if (locked) return locked;
  return rankList(s, party);
}

function rankList(s: GameState, party: string): ListEntry[] {
  const seatOf = (pid: string) => Object.keys(s.seats).find((id) => s.seats[id].candidates[party] === pid && !id.startsWith('list-'));
  const pool = Object.values(s.people).filter(
    (p) =>
      p.party === party &&
      p.alive !== false &&
      !p.retired &&
      !p.retiringAtElection &&
      !p.senate &&
      (p.kind === 'politician' || p.kind === 'candidate' || p.isPlayer) &&
      // the player stands on the list when they are a candidate or an MP (or chose the list only)
      (!p.isPlayer || !!s.flags.listOnly || !!seatOf(p.id) || (!!p.seatId && s.seats[p.seatId]?.memberId === p.id)),
  );
  const ranked = pool
    .map((p) => ({ p, st: standing(s, party, p) }))
    .filter((x): x is { p: Person; st: { score: number; note: string } } => !!x.st && (x.st.score >= 1000 || !!seatOf(x.p.id) || x.p.isPlayer || x.st.note === 'List-only candidate'))
    .sort((a, b) => b.st.score - a.st.score);
  const top = ranked.slice(0, listLength(s, party));
  // the player is always somewhere on their own party's list, if only near the bottom
  const me = ranked.find((x) => x.p.isPlayer);
  if (me && !top.includes(me)) top[top.length - 1] = me;
  return top.map(({ p, st }) => ({ id: p.id, seat: seatOf(p.id), note: st.note }));
}

/** The parties lock in their lists when the election is called. */
export function lockLists(s: GameState) {
  if (!JUR.mmp) return;
  s.partyLists = {};
  for (const party of listParties(s)) s.partyLists[party] = rankList(s, party);
}

/** Lists are drawn up afresh for each election. */
export function clearLists(s: GameState) {
  if (s.partyLists) s.lastLists = s.partyLists;
  delete s.partyLists;
  s.player.listBoost = 0;
}

/** The player's place on their party's list (1-based), or undefined if they are not on it. */
export function myListPlace(s: GameState): { party: string; place: number; of: number } | undefined {
  const me = s.people[s.player.personId];
  if (!me || !JUR.mmp) return undefined;
  const list = partyList(s, me.party);
  const i = list.findIndex((e) => e.id === me.id);
  return i < 0 ? undefined : { party: me.party, place: i + 1, of: list.length };
}

/** About where a party's list stops electing people, from its party vote and the electorates it should win. */
export function listCutoff(s: GameState, party: string): number {
  const pv = partyVoteOf(s.national.primary as Record<string, number>)[party] ?? 0;
  if (pv < 5 && !SEATS.some((d) => !d.list && s.seats[d.id]?.holder === party)) return 0;
  const entitled = Math.round((pv / 100) * mmpHouse());
  const electorates = SEATS.filter((d) => !d.list && s.seats[d.id]?.holder === party).length;
  // the list seats a party gets, plus the electorate winners it skips on the way down
  const list = Math.max(0, entitled - electorates);
  const skipped = partyList(s, party)
    .slice(0, list + electorates)
    .filter((e) => e.seat && s.seats[e.seat]?.holder === party).length;
  return list + skipped;
}

export const seatLabel = (id?: string) => (id ? SEAT_BY_ID[id]?.name ?? id : '');
