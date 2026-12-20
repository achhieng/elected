// Blocs under proportional representation: the two sides a parliament divides into, and the parties
// of neither (the crossbench). Membership is the game's to change. A party's leader can join a side,
// leave it for the crossbench, or found a new bloc under a name of their own; other parties drift
// between them after each election; and the largest party of a side leads it, whoever that is.
import { JUR } from './jur';
import { SEATS } from './model';
import { blocOf } from '../data/parties';
import { blocPolitics, blocOfParty, mmpBlocs, seatsNow, sideLead, sideName, syncMmpBlocs } from './mmp';
import { ideologyDistance } from './ideology';
import { clamp, isLeader, log, msg, news, player, oppLeadParty } from './helpers';
import type { GameState } from './types';
import type { Rng } from './rng';

export type Side = 'left' | 'right';
export type Bloc = Side | 'none';

const live = (s: GameState, p: string) => !!s.parties[p] && !s.parties[p].defunct && p !== 'IND' && p !== 'OTH';
const vote = (s: GameState, p: string) => (s.national.primary as Record<string, number>)[blocOf(p, s.parties)] ?? 0;
const sync = (s: GameState) => syncMmpBlocs(s.parties, s.blocNames);
/** The side the government sits on, and the one facing it. */
export const govSideOf = (s: GameState): Side => (s.government.bloc === 'labor' ? 'left' : 'right');
export const oppSideOf = (s: GameState): Side => (s.government.bloc === 'labor' ? 'right' : 'left');
/** The parties in Cabinet: the lead party and its coalition partners. */
const cabinet = (s: GameState) => [s.government.party, ...(s.government.partners ?? [])];

/** Put a party on a side (or on the crossbench). */
export function setBloc(s: GameState, party: string, bloc: Bloc) {
  const p = s.parties[party];
  if (!p) return;
  p.mmpBloc = bloc;
  sync(s);
  // a party that leaves the government's side no longer gives it confidence from the floor
  if (bloc !== govSideOf(s) && s.government.confidence?.length) {
    const mine = new Set(SEATS.filter((d) => s.seats[d.id].holder === party).map((d) => s.seats[d.id].memberId));
    s.government.confidence = s.government.confidence.filter((id) => !mine.has(id));
  }
}

/** Every side as it stands: its name, its parties (largest first), its seats and vote, and who leads it. */
export function blocTable(s: GameState) {
  const B = mmpBlocs();
  const held = seatsNow(s);
  const row = (side: Side) => {
    const parties = (side === 'left' ? B.left : B.right).filter((p) => live(s, p));
    const votes: Record<string, number> = {};
    for (const p of parties) votes[p] = vote(s, p);
    const lead = parties.length ? sideLead(held, side, votes) : undefined;
    return {
      side, name: sideName(side), lead,
      parties: [...parties].sort((a, b) => Number(b === lead) - Number(a === lead) || (held[b] ?? 0) - (held[a] ?? 0) || vote(s, b) - vote(s, a)),
      seats: parties.reduce((a, p) => a + (held[p] ?? 0), 0),
      vote: parties.reduce((a, p) => a + vote(s, p), 0),
    };
  };
  const left = row('left');
  const right = row('right');
  const cross = Object.keys(s.parties).filter((p) => live(s, p) && !left.parties.includes(p) && !right.parties.includes(p) && ((held[p] ?? 0) > 0 || vote(s, p) >= 0.5)).sort((a, b) => (held[b] ?? 0) - (held[a] ?? 0) || vote(s, b) - vote(s, a));
  return { left, right, cross, held };
}

const GAP = 12;
/** Why the player cannot move their party between blocs now (or null if they can). */
export function blocMoveBlock(s: GameState): string | null {
  if (!blocPolitics()) return 'There are no blocs in this parliament';
  const me = player(s);
  const p = s.parties[me.party];
  if (!p || me.party === 'IND') return 'Independents sit in no bloc';
  const leaderless = !s.people[s.leaders[me.party === 'LNP' ? 'LIB' : me.party] ?? ''];
  if (!isLeader(s) && !(leaderless && p.custom)) return 'Only the party leader decides which bloc the party sits in';
  if (cabinet(s).includes(me.party)) return 'Your party sits in the Cabinet: it can change sides after the next election';
  if (s.phase !== 'term' && s.phase !== 'campaign') return 'Not while a government is being formed';
  const last = Number(s.flags.blocMoveWeek ?? -999);
  if (s.week - last < GAP) return `Your party changed its position ${s.week - last} weeks ago: wait ${GAP - (s.week - last)} more`;
  return null;
}

/** The player's party joins a side, or leaves for the crossbench. */
export function joinBloc(s: GameState, bloc: Bloc): string {
  const block = blocMoveBlock(s);
  if (block) return block;
  const me = player(s);
  const p = s.parties[me.party];
  const was = blocOfParty(me.party);
  if (was === bloc) return bloc === 'none' ? `${p.short} already sits on the crossbench.` : `${p.short} is already in the ${sideName(bloc)}.`;
  setBloc(s, me.party, bloc);
  s.flags.blocMoveWeek = s.week;
  refreshOpposition(s);
  const T = blocTable(s);
  const leads = bloc !== 'none' && T[bloc].lead === me.party;
  const text = bloc === 'none' ? `${p.name} leaves the ${sideName(was as Side)} for the crossbench, open to talks with either side` : `${p.name} joins the ${sideName(bloc)}${leads ? ' as its largest party' : ''}`;
  news(s, { outlet: 'The National Ledger', headline: text, tone: 'neutral', about: [me.id] });
  log(s, { kind: 'world', text });
  return bloc === 'none'
    ? `${p.short} now sits on the crossbench. After an election without a majority, both sides will have to come to you.`
    : leads
      ? `${p.short} is in the ${sideName(bloc)} and, as its largest party, leads it: if the bloc wins, its leader forms the government.`
      : `${p.short} is in the ${sideName(bloc)}, which ${s.parties[T[bloc].lead ?? '']?.short ?? 'its largest party'} leads. The largest party of a bloc leads it.`;
}

/** Would this party follow the player's party into a new bloc? */
function follows(s: GameState, rng: Rng, other: string, mine: string, sameSide: boolean, rivalLead?: string): boolean {
  const o = s.parties[other];
  const m = s.parties[mine];
  const held = seatsNow(s);
  const bigger = (held[other] ?? 0) > (held[mine] ?? 0) || ((held[other] ?? 0) === (held[mine] ?? 0) && vote(s, other) > vote(s, mine));
  const near = 1 - clamp(ideologyDistance(o, m) / 12, 0, 1);
  // a party much nearer the other side's lead stays away
  const rival = rivalLead && s.parties[rivalLead] ? 1 - clamp(ideologyDistance(o, s.parties[rivalLead]) / 12, 0, 1) : 0;
  let pr = (sameSide ? 0.45 : 0.15) + near * 0.5 - rival * 0.35 + (bigger ? -0.35 : 0.15);
  // a one-party state's satellites do not walk away from the ruling party
  if (JUR.oneParty && blocOfParty(other) === govSideOf(s)) pr = 0;
  return rng.chance(clamp(pr, 0, 0.95));
}

/** The player founds a new bloc under a name of their own, on the side that faces the government. */
export function formBloc(s: GameState, rng: Rng, nameIn: string): string {
  const block = blocMoveBlock(s);
  if (block) return block;
  const name = nameIn.trim().replace(/\s+/g, ' ').slice(0, 40);
  if (name.length < 3) return 'Give the bloc a name.';
  const cost = 6;
  if (s.player.pc < cost) return `Founding a bloc costs ${cost} political capital; you have ${Math.floor(s.player.pc)}.`;
  const me = player(s);
  const p = s.parties[me.party];
  const side = oppSideOf(s);
  const B = mmpBlocs();
  const old = (side === 'left' ? B.left : B.right).filter((x) => live(s, x) && x !== me.party);
  const oldName = sideName(side);
  const rivalLead = leadOfGov(s);
  s.player.pc -= cost;
  setBloc(s, me.party, side);
  const joined: string[] = [];
  const refused: string[] = [];
  for (const x of old) {
    if (follows(s, rng, x, me.party, true, rivalLead)) joined.push(x);
    else {
      refused.push(x);
      setBloc(s, x, 'none');
    }
  }
  // parties of neither side may come across too
  for (const x of Object.keys(s.parties)) {
    if (!live(s, x) || x === me.party || old.includes(x) || blocOfParty(x) !== 'none' || cabinet(s).includes(x)) continue;
    if ((seatsNow(s)[x] ?? 0) === 0 && vote(s, x) < 1) continue;
    if (follows(s, rng, x, me.party, false, rivalLead)) {
      joined.push(x);
      setBloc(s, x, side);
    }
  }
  s.blocNames = { ...(s.blocNames ?? {}), [side]: name };
  sync(s);
  s.flags.blocMoveWeek = s.week;
  const nm = (x: string) => s.parties[x]?.short ?? x;
  const T = blocTable(s);
  const leads = T[side].lead === me.party;
  news(s, { outlet: 'The National Ledger', headline: `${p.name} founds the ${name}${joined.length ? ` with ${joined.slice(0, 3).map(nm).join(', ')}` : ''}`, tone: 'neutral', about: [me.id] });
  log(s, { kind: 'world', text: `${p.name} founded the ${name} in place of the ${oldName}${joined.length ? `: ${joined.map(nm).join(', ')} joined` : ''}${refused.length ? `; ${refused.map(nm).join(', ')} stayed out` : ''}` });
  return `The ${name} takes the place of the ${oldName}. ${joined.length ? `${joined.map(nm).join(', ')} ${joined.length === 1 ? 'has' : 'have'} joined you.` : 'No other party has joined yet.'}${refused.length ? ` ${refused.map(nm).join(', ')} would not, and ${refused.length === 1 ? 'sits' : 'sit'} on the crossbench.` : ''} ${leads ? `${p.short} is its largest party and leads it.` : `${nm(T[side].lead ?? '')} is its largest party and leads it; outgrow them to lead.`} (${cost} PC)`;
}
const leadOfGov = (s: GameState) => s.government.party;

/**
 * Election night's result is in. A party outside both blocs that has won more seats than the whole of
 * the weaker side takes that side over: it is the alternative government now (or the main opposition),
 * and the side's old parties sit with it.
 */
export function crossbenchTakeover(s: GameState, seats: Record<string, number>) {
  if (!blocPolitics()) return;
  const B = mmpBlocs();
  const sum = (ps: string[]) => ps.reduce((a, p) => a + (seats[p] ?? 0), 0);
  const l = sum(B.left);
  const r = sum(B.right);
  const weaker: Side = l === r ? oppSideOf(s) : l < r ? 'left' : 'right';
  const cross = Object.keys(seats).filter((p) => live(s, p) && !B.left.includes(p) && !B.right.includes(p)).sort((a, b) => (seats[b] ?? 0) - (seats[a] ?? 0));
  const x = cross[0];
  if (!x || (seats[x] ?? 0) <= Math.min(l, r) || (seats[x] ?? 0) < 2) return;
  const was = sideName(weaker);
  const oldLead = sideLead(seats, weaker);
  setBloc(s, x, weaker);
  // parties with little in common with the newcomer leave rather than sit under it
  const px = s.parties[x];
  if (s.parties[oldLead] && ideologyDistance(px, s.parties[oldLead]) > 9) {
    for (const o of weaker === 'left' ? B.left : B.right) if (o !== x && live(s, o) && ideologyDistance(px, s.parties[o]) > 9) setBloc(s, o, 'none');
    s.blocNames = { ...(s.blocNames ?? {}), [weaker]: `${px.short} Bloc` };
    sync(s);
  }
  const text = `${px.name}, with ${seats[x]} seats, takes over the ${was} as its largest party`;
  news(s, { outlet: 'The National Ledger', headline: text, tone: 'neutral' });
  log(s, { kind: 'election', text });
  if (player(s).party === x) msg(s, { from: s.chiefOfStaffId, title: `${px.short} now leads the ${sideName(weaker)}`, kind: 'info', popup: true, body: `With ${seats[x]} seats, ${px.name} is larger than every party of the ${was} put together. It now leads that side of the House: its leader is the alternative Prime Minister. You can leave for the crossbench, or found a bloc under your own name, from the Party tab.` });
}

/** After an election the smaller parties think again about where they sit. */
export function blocDrift(s: GameState, rng: Rng) {
  if (!blocPolitics()) return;
  const me = player(s);
  const held = seatsNow(s);
  const T = blocTable(s);
  const leadL = s.parties[T.left.lead ?? ''];
  const leadR = s.parties[T.right.lead ?? ''];
  if (!leadL || !leadR) return;
  const moves: string[] = [];
  for (const p of Object.values(s.parties)) {
    if (!live(s, p.id) || cabinet(s).includes(p.id) || p.id === T.left.lead || p.id === T.right.lead) continue;
    if (p.id === me.party && (isLeader(s) || p.custom)) continue;
    if ((held[p.id] ?? 0) === 0 && vote(s, p.id) < 1.5) continue;
    if (JUR.oneParty && blocOfParty(p.id) === govSideOf(s)) continue;
    const dl = ideologyDistance(p, leadL);
    const dr = ideologyDistance(p, leadR);
    const now = blocOfParty(p.id);
    const nearer: Side = dl <= dr ? 'left' : 'right';
    const gap = Math.abs(dl - dr);
    if (now === 'none' && gap > 3 && rng.chance(0.3)) {
      setBloc(s, p.id, nearer);
      moves.push(`${p.short} joins the ${sideName(nearer)}`);
    } else if (now !== 'none' && now !== nearer && gap > 4 && rng.chance(0.25)) {
      setBloc(s, p.id, 'none');
      moves.push(`${p.short} leaves the ${sideName(now)} for the crossbench`);
    }
    if (moves.length >= 2) break;
  }
  if (moves.length) {
    news(s, { outlet: 'The National Ledger', headline: `The blocs shift: ${moves.join('; ')}`, tone: 'neutral' });
    log(s, { kind: 'world', text: `After the election: ${moves.join('; ')}` });
  }
}

/** A new party's natural side: the opposition in a one-party state, otherwise by where it stands. */
export function naturalBloc(s: GameState, party: string): Bloc {
  const p = s.parties[party];
  if (!p) return 'none';
  if (JUR.oneParty) return oppSideOf(s);
  const T = blocTable(s);
  const L = s.parties[T.left.lead ?? ''];
  const R = s.parties[T.right.lead ?? ''];
  if (!L || !R) return p.econ < -1 ? 'left' : p.econ > 1 ? 'right' : 'none';
  const dl = ideologyDistance(p, L);
  const dr = ideologyDistance(p, R);
  return Math.abs(dl - dr) < 2 ? 'none' : dl < dr ? 'left' : 'right';
}

/**
 * The official opposition is the largest party outside the government. Checked each week: when another
 * party has more seats than the one that holds the title (or, where neither has a seat, is clearly ahead
 * of it in the polls), its leader becomes Leader of the Opposition.
 */
export function refreshOpposition(s: GameState) {
  if (!blocPolitics() || s.phase === 'electionNight' || s.formation?.active) return;
  const g = s.government;
  const held = seatsNow(s);
  const support = new Set((g.confidence ?? []).map((id) => s.people[id]?.party).filter(Boolean));
  // the government's own bloc is not the opposition, in Cabinet or out of it
  const inGov = (p: string) => p === g.party || (g.partners ?? []).includes(p) || support.has(p) || blocOfParty(p) === govSideOf(s) || (g.bloc === 'coalition' && g.party === 'LIB' && ['LNP', 'NAT', 'CLP'].includes(p));
  const cur = oppLeadParty(s);
  const cands = Object.keys(s.parties).filter((p) => live(s, p) && !inGov(p) && s.people[s.leaders[p] ?? '']);
  if (!cands.length) return;
  const best = cands.sort((a, b) => (held[b] ?? 0) - (held[a] ?? 0) || vote(s, b) - vote(s, a))[0];
  if (best === cur) return;
  const curSeats = inGov(cur) ? -1 : held[cur] ?? 0;
  const ahead = (held[best] ?? 0) > curSeats || (curSeats === 0 && (held[best] ?? 0) === 0 && vote(s, best) >= vote(s, cur) + 3);
  if (!ahead) return;
  const usual = g.bloc === 'labor' ? 'LIB' : 'ALP';
  const was = s.people[g.oppLeaderId];
  const now = s.people[s.leaders[best]];
  if (!now) return;
  if (best === usual) delete g.oppParty;
  else g.oppParty = best;
  g.oppLeaderId = now.id;
  if (was && was.id !== now.id && was.office === 'Leader of the Opposition') was.office = s.leaders[was.party] === was.id ? `Leader of the ${s.parties[was.party]?.name ?? 'party'}` : undefined;
  now.office = 'Leader of the Opposition';
  if (now.isPlayer) s.player.role = 'leader';
  const pn = s.parties[best];
  const why = (held[best] ?? 0) > 0 ? `the largest party outside the government, with ${held[best]} seats` : 'the largest party outside the government in the polls';
  news(s, { outlet: 'The National Ledger', headline: `${pn.short} is now the official opposition: ${now.first} ${now.last} becomes Leader of the Opposition`, tone: 'neutral', about: [now.id] });
  log(s, { kind: 'leadership', text: `${now.first} ${now.last} (${pn.short}) became Leader of the Opposition: ${why}`, people: [now.id] });
  if (now.isPlayer) msg(s, { from: s.chiefOfStaffId, title: 'You are Leader of the Opposition', kind: 'info', popup: true, body: `${pn.name} is ${why}. That makes it the official opposition, and you its leader: the alternative Prime Minister.` });
}
