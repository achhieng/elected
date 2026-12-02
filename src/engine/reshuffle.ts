// Cabinet reshuffles: the leader moves, promotes and demotes ministers.
import { partyRoomOf } from './party';
import { addHistory, fullName } from './people';
import { clamp, inGovernment, isLeader, log, msg, news, player, playerBloc, pressure, partyName } from './helpers';
import { heldSeat } from './model';
import type { GameState, Person } from './types';

export const RESHUFFLE_COST = { hours: 6, pc: 4 };

export function reshuffleList(s: GameState) {
  const me = player(s);
  return inGovernment(s, me.party) ? s.government.ministry : s.government.shadow;
}

/** Colleagues the leader can appoint (their own party, plus Coalition partners). */
export function reshufflePool(s: GameState): Person[] {
  const me = player(s);
  const parties = ['LIB', 'LNP', 'NAT', 'CLP'].includes(me.party) ? ['LIB', 'NAT', 'CLP'] : [me.party];
  const seen = new Set<string>();
  const out: Person[] = [];
  for (const p of parties) for (const x of partyRoomOf(s, p)) if (!seen.has(x.id) && !x.isPlayer) (seen.add(x.id), out.push(x));
  return out.sort((a, b) => b.quality - a.quality);
}

/** After an election the leader picks the team for nothing: no hours, no capital, no wait. */
export const freeReshuffle = (s: GameState) => s.flags.freeReshuffle !== undefined && s.week - Number(s.flags.freeReshuffle) <= 6;

export function reshuffleBlocked(s: GameState) {
  if (!isLeader(s)) return 'Only the leader can reshuffle the ministry';
  if (freeReshuffle(s)) return null;
  if (s.player.hours < RESHUFFLE_COST.hours || s.player.pc < RESHUFFLE_COST.pc) return `A reshuffle takes ${RESHUFFLE_COST.hours} hours and ${RESHUFFLE_COST.pc} political capital`;
  const last = s.flags.lastReshuffle ? Number(s.flags.lastReshuffle) : -99;
  if (s.week - last < 8) return `You reshuffled ${s.week - last} weeks ago. Wait at least eight weeks between reshuffles.`;
  return null;
}

/** How well each faction is represented in a ministry compared with the party room. */
export function factionBalance(s: GameState, assignment: Record<string, string>) {
  const me = player(s);
  const pool = reshufflePool(s);
  const factions = s.parties[me.party === 'LNP' ? 'LIB' : me.party]?.factions ?? [];
  const inCab = Object.values(assignment).map((id) => s.people[id]).filter(Boolean);
  const rows = factions.map((f) => {
    const room = pool.filter((p) => p.faction === f.id).length / Math.max(1, pool.length);
    const cab = inCab.filter((p) => p.faction === f.id).length / Math.max(1, inCab.length);
    return { id: f.id, name: f.name, room: room * 100, cabinet: cab * 100 };
  });
  const imbalance = rows.reduce((a, r) => a + Math.abs(r.room - r.cabinet), 0) / 2;
  return { rows, imbalance };
}

export function applyReshuffle(s: GameState, assignment: Record<string, string>): string {
  const why = reshuffleBlocked(s);
  if (why) return why;
  const list = reshuffleList(s);
  const govt = inGovernment(s, player(s).party);
  const before: Record<string, string> = Object.fromEntries(list.map((m) => [m.role, m.personId]));
  const beforeIds = new Set(Object.values(before).filter(Boolean));
  const afterIds = new Set(Object.values(assignment).filter(Boolean));
  const dup = Object.values(assignment).filter(Boolean).length !== afterIds.size;
  if (dup) return 'Each colleague can hold only one portfolio.';
  if (freeReshuffle(s)) delete s.flags.freeReshuffle;
  else {
    s.player.hours -= RESHUFFLE_COST.hours;
    s.player.pc -= RESHUFFLE_COST.pc;
  }
  s.flags.lastReshuffle = s.week;
  const quality = (ids: Iterable<string>) => {
    const arr = [...ids].map((id) => s.people[id]).filter(Boolean);
    return arr.reduce((a, p) => a + p.quality, 0) / Math.max(1, arr.length);
  };
  const qBefore = quality(beforeIds);
  const promoted: Person[] = [];
  const dropped: Person[] = [];
  const moved: Person[] = [];
  const title = (role: string) => (govt ? (role === 'Treasury' ? 'Treasurer' : `Minister for ${role}`) : role === 'Treasury' ? 'Shadow Treasurer' : `Shadow Minister for ${role}`);
  for (const m of list) {
    const id = assignment[m.role] ?? '';
    if (id === m.personId) continue;
    m.personId = id;
    const p = s.people[id];
    if (!p) continue;
    const wasIn = beforeIds.has(id);
    p.portfolio = m.role;
    if (!/Deputy|Leader|Prime/.test(p.office ?? '')) p.office = title(m.role);
    if (wasIn) {
      moved.push(p);
      p.warmth = clamp(p.warmth - 2, -100, 100);
      addHistory(p, s.date, `Moved to ${title(m.role)} in a reshuffle`);
    } else {
      promoted.push(p);
      p.warmth = clamp(p.warmth + 14, -100, 100);
      addHistory(p, s.date, `Promoted to ${title(m.role)}`);
    }
  }
  for (const id of beforeIds) {
    if (afterIds.has(id)) continue;
    const p = s.people[id];
    if (!p) continue;
    dropped.push(p);
    p.portfolio = undefined;
    if (!/Deputy|Leader|Prime/.test(p.office ?? '')) p.office = undefined;
    p.warmth = clamp(p.warmth - 22, -100, 100);
    p.grievance = s.date;
    addHistory(p, s.date, 'Dropped from the front bench in a reshuffle');
  }
  // factional balance moves party unity; the talent on the front bench moves the polls
  const { rows, imbalance } = factionBalance(s, assignment);
  const key = player(s).party === 'LNP' ? 'LIB' : player(s).party;
  const org = s.partyOrg?.[key];
  const unityDelta = clamp((12 - imbalance) * 0.4 - dropped.length * 0.8, -12, 6);
  if (org) org.stability = clamp((org.stability ?? 72) + unityDelta, 0, 100);
  for (const r of rows) {
    const under = r.room - r.cabinet;
    if (Math.abs(under) < 6) continue;
    for (const p of reshufflePool(s)) if (p.faction === r.id) p.warmth = clamp(p.warmth + (under > 0 ? -4 : 2), -100, 100);
  }
  const qAfter = quality(afterIds);
  pressure(s, playerBloc(s), (qAfter - qBefore) * 0.08, 'Reshuffles');
  const changes = promoted.length + dropped.length + moved.length;
  log(s, { kind: 'career', text: `${fullName(player(s))} reshuffled the ${govt ? 'ministry' : 'shadow ministry'}: ${promoted.length} promoted, ${dropped.length} dropped, ${moved.length} moved`, people: [player(s).id, ...promoted.map((p) => p.id), ...dropped.map((p) => p.id)] });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: changes ? `${partyName(s, player(s).party)} reshuffle: ${promoted.length ? `${promoted.map(fullName).slice(0, 2).join(', ')} promoted` : 'portfolios swapped'}${dropped.length ? `, ${dropped.map(fullName).slice(0, 2).join(', ')} dumped` : ''}` : 'Leader keeps the team unchanged', tone: 'neutral', about: [player(s).id] });
  const parts = [
    promoted.length ? `Promoted: ${promoted.map(fullName).join(', ')}.` : '',
    dropped.length ? `Dropped: ${dropped.map(fullName).join(', ')} (now aggrieved).` : '',
    moved.length ? `Moved: ${moved.map(fullName).join(', ')}.` : '',
    `Factional balance: ${imbalance < 10 ? 'well balanced' : imbalance < 20 ? 'a little lopsided' : 'badly lopsided'} (party unity ${unityDelta >= 0 ? '+' : ''}${unityDelta.toFixed(1)}).`,
    `Front-bench talent ${qAfter >= qBefore ? 'up' : 'down'} (${qBefore.toFixed(1)} → ${qAfter.toFixed(1)}).`,
  ];
  return parts.filter(Boolean).join(' ');
}

/** Why a colleague suits a portfolio, and how much: talent first, then experience in the job, the
 *  factions' fair share, seniority, loyalty, and a safe seat to spend time away from. */
export function suitability(s: GameState, p: Person, role: string, assignment: Record<string, string>) {
  const list = reshuffleList(s);
  const bal = factionBalance(s, assignment);
  const row = bal.rows.find((r) => r.id === p.faction);
  const under = row ? row.room - row.cabinet : 0;
  const held = list.find((m) => m.personId === p.id)?.role;
  const sameJob = held === role;
  const margin = p.seatId ? heldSeat(s, p.seatId).margin ?? 6 : 10;
  const exp = Math.min(10, (p.history ?? []).filter((h) => /Minister|Treasurer|Attorney|Shadow/.test(h.text)).length * 2);
  let score = p.quality * 10 + exp * 1.5 + (sameJob ? 8 : held ? 2 : 0) + Math.max(-6, Math.min(8, under * 0.5)) + Math.max(-8, Math.min(6, p.warmth / 8)) + (margin < 2 ? -4 : margin > 8 ? 2 : 0);
  if (role === 'Treasury' || role === 'Foreign Affairs' || role === 'Attorney-General') score += p.quality >= 7 ? 4 : -4;
  const why: string[] = [];
  if (p.quality >= 7) why.push('One of the strongest performers in the party room');
  if (sameJob) why.push('Already holds this portfolio');
  else if (exp >= 4) why.push('Front-bench experience');
  if (under >= 6) why.push(`The ${row?.name ?? 'faction'} is short of front-bench places`);
  if (p.warmth >= 25) why.push('Loyal to you');
  if (p.warmth <= -20) why.push('Hostile: a promotion could buy peace, or trouble');
  if (margin < 2) why.push('Holds a marginal seat');
  if (!why.length) why.push('A capable all-rounder');
  return { score, why };
}

/** The three colleagues the leader's office suggests for a portfolio. */
export function keyPicks(s: GameState, role: string, assignment: Record<string, string>, n = 3) {
  const taken = new Set(Object.entries(assignment).filter(([r, id]) => r !== role && id).map(([, id]) => id));
  return reshufflePool(s)
    .filter((p) => !taken.has(p.id))
    .map((p) => ({ p, ...suitability(s, p, role, assignment) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}

/** Fill every portfolio with the office's first suggestion, the big jobs first. */
export function autoFill(s: GameState, from: Record<string, string>) {
  const out: Record<string, string> = {};
  for (const m of reshuffleList(s)) out[m.role] = '';
  for (const m of reshuffleList(s)) {
    const pick = keyPicks(s, m.role, out, 1)[0];
    out[m.role] = pick?.p.id ?? from[m.role] ?? '';
  }
  return out;
}

/** After an election: a leader names their team; anyone else hears who got what. */
export function postElectionTeam(s: GameState, changedHands: boolean) {
  const me = player(s);
  const govt = inGovernment(s, me.party);
  const list = reshuffleList(s);
  const team = govt ? 'ministry' : 'shadow ministry';
  if (isLeader(s)) {
    s.flags.freeReshuffle = s.week;
    msg(s, {
      from: s.chiefOfStaffId,
      title: govt ? (changedHands ? 'Form Your Ministry' : 'Your New Ministry') : 'Form Your Shadow Ministry',
      body: `${govt ? (changedHands ? 'You have won government.' : 'The government is returned.') : 'The party goes into opposition.'} The party office has drafted a ${team} from the last one, but the choice is yours: every portfolio, with three suggestions for each. This first reshuffle costs nothing.`,
      kind: 'challenge',
      eventId: 'formTeam',
      choices: [
        { id: 'pick', label: `Choose the ${team}`, hint: 'Open the cabinet room: every portfolio, with three key picks for each' },
        { id: 'accept', label: 'Accept the party office’s list', hint: 'Keep the draft as it is' },
      ],
      data: { formTeam: true },
    });
    return;
  }
  // not the leader: the new team is announced
  const ids = list.map((m) => m.personId).filter(Boolean).slice(0, 8);
  const mine = list.find((m) => m.personId === me.id);
  msg(s, {
    from: s.chiefOfStaffId,
    title: govt ? 'The New Ministry' : 'The New Shadow Ministry',
    body: `${partyName(s, me.party)} leader has named the ${team}.${mine ? ` You are ${govt ? 'the Minister' : 'the Shadow Minister'} for ${mine.role}.` : ' You are not on the front bench this time.'}`,
    kind: 'info',
    popup: true,
    data: { mpCards: ids },
  });
}
