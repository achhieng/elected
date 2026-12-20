// Party-list proportional representation (Norway's Storting, Sweden's Riksdag, Denmark's Folketing).
//
// Each constituency elects several members. The game keeps each member's "place" as a seat (as it does
// for Hare-Clark), so every place has one candidate per party: a party's candidates across a
// constituency's places, in list order, are its list there.
//
// The count shares a constituency's seats (its fixed seats and the levelling seats it carries) between the
// parties by modified Sainte-Laguë: each party's vote is divided by 1.4 (Norway), 1.2 (Sweden) or 1
// (Denmark) for its first seat, then 3, 5, 7 ...; the biggest quotients take the seats. A party below the
// national threshold (4% in Norway and Sweden, 2% in Denmark) takes no levelling seat; in Sweden a party
// below 4% nationally can still win a constituency seat with 12% there. Who fills a party's seats is its
// list order (the nomination meetings set it, by popularity), except in Denmark, where the personal votes
// reorder the list.
import { JUR } from './jur';
import type { GameState } from './types';
import { msg } from './helpers';

export interface ListCount {
  order: string[];
  count: Record<string, number>;
  /** the vote one seat cost (the last quotient that won a seat) */
  Q: number;
  /** the strongest party left out, and how close it came (its best quotient as a share of the last winning one) */
  next?: string;
  nextQuotas: number;
  rounds: { counts: Record<string, number>; excluded?: string }[];
  /** the quotient table: party → its quotients in order */
  quotients: Record<string, number[]>;
}

/** Which parties qualify for seats: national threshold, or (Sweden) a local share above the local threshold. */
export function listEligible(prim: Record<string, number>, national?: Record<string, number>) {
  const L = JUR.listPR;
  const tot = Object.values(prim).reduce((a, b) => a + Math.max(0, b), 0) || 1;
  const ok = new Set<string>();
  for (const [p, v] of Object.entries(prim)) {
    if (p === 'OTH' || v <= 0) continue;
    const local = (v / tot) * 100;
    const nat = national?.[p];
    if (!L) ok.add(p);
    // Norway and Denmark: the threshold only governs the levelling seats; a party strong enough to take a
    // constituency seat on its own vote keeps it (in the game: a third of a seat's worth of the vote)
    else if (nat === undefined || nat >= L.threshold) ok.add(p);
    // Sweden: a party below the national threshold needs 12% in the constituency; in Norway and Denmark
    // the threshold only bars a party from the levelling seats, so its own constituency seats stand
    else if (L.local !== undefined ? local >= L.local : true) ok.add(p);
    else if (p === 'IND') ok.add(p);
  }
  return ok;
}

/** Share k seats between the parties by (modified) Sainte-Laguë. */
export function listPRCount(prim: Record<string, number>, k: number, national?: Record<string, number>): ListCount {
  const first = JUR.listPR?.first ?? 1;
  const ok = listEligible(prim, national);
  const quot: { party: string; q: number; n: number }[] = [];
  const quotients: Record<string, number[]> = {};
  for (const [p, v] of Object.entries(prim)) {
    if (!ok.has(p) || v <= 0) continue;
    quotients[p] = [];
    for (let n = 0; n < k + 1; n++) {
      // D'Hondt (Finland, Cambodia) divides by 1, 2, 3 …; Sainte-Laguë by 1 (or 1.4, 1.2), 3, 5 …
      const q = v / (JUR.listPR?.dhondt ? n + 1 : n === 0 ? first : 2 * n + 1);
      quotients[p].push(q);
      quot.push({ party: p, q, n });
    }
  }
  quot.sort((a, b) => b.q - a.q || a.party.localeCompare(b.party));
  const won = quot.slice(0, k);
  const count: Record<string, number> = {};
  for (const w of won) count[w.party] = (count[w.party] ?? 0) + 1;
  const last = won[won.length - 1]?.q ?? 1;
  const nextQ = quot[k];
  const order = Object.keys(count)
    .sort((a, b) => count[b] - count[a] || (prim[b] ?? 0) - (prim[a] ?? 0))
    .flatMap((p) => Array(count[p]).fill(p) as string[]);
  return {
    order,
    count,
    Q: last,
    next: nextQ?.party,
    nextQuotas: nextQ ? nextQ.q / last : 0,
    rounds: [{ counts: { ...prim } }],
    quotients,
  };
}

/** A candidate's standing for list order: the nomination's popularity (closed lists) or personal votes (open lists). */
export function listRankOf(state: Pick<GameState, 'seats'>, seatId: string, party: string): number {
  const id = state.seats[seatId]?.candidates[party];
  const p = id ? (state as Partial<GameState>).people?.[id] : undefined;
  return p?.listRank ?? 99;
}

/** The popularity a nomination meeting weighs: experience, profile, the leader's place at the top. */
export function nominationScore(state: GameState, personId: string, electorateSeatIds: string[]) {
  const p = state.people[personId];
  if (!p) return -99;
  let x = p.quality ?? 4;
  // a sitting member of the constituency
  const own = p.seatId ? state.seats[p.seatId] : undefined;
  if (own && own.memberId === p.id && electorateSeatIds.includes(p.seatId!)) x += 3;
  if (Object.values(state.leaders ?? {}).includes(p.id)) x += 8;
  if (state.government?.ministry?.some((m) => m.personId === p.id)) x += 2;
  if (p.isPlayer) x += (state.player.stats?.localPopularity ?? 20) / 25 + (state.player.stats?.recognition ?? 10) / 40;
  x += p.nomPush ?? 0;
  // a little of each candidate's own standing, so no two rank alike
  let h = 2166136261;
  for (let i = 0; i < p.id.length; i++) h = Math.imul(h ^ p.id.charCodeAt(i), 16777619);
  return x + ((h >>> 0) % 1000) / 1000 - 0.5;
}

/** One party's nomination ballot in one constituency: every candidate stands, the members vote, and the tally is the list. */
export interface ListBallot {
  date: string;
  electorate: string;
  party: string;
  /** members who voted */
  voters: number;
  /** every candidate, in the order they finished */
  rows: { personId: string; votes: number }[];
}

/**
 * The nomination ballot. Every candidate the party has in the constituency stands for every place at
 * once; each member has one vote; the candidate with the most votes is number one on the list, the
 * next number two, and so on down. Popularity, standing and experience decide the votes.
 */
export function nominationBallot(state: GameState, electorate: string, party: string, cands: string[], ids: string[]): ListBallot {
  const total = Object.keys(state.seats).length || 1;
  const members = state.partyOrg?.[party]?.members ?? 1500;
  // the branch's share of the membership, and the two in three who turn out to vote
  let h = 2166136261;
  for (const ch of `${electorate}|${party}|${state.electionDate}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const voters = Math.max(20 + cands.length, Math.round(members * (ids.length / total) * (0.55 + (((h >>> 0) % 100) / 100) * 0.25)));
  const sc = cands.map((id) => nominationScore(state, id, ids));
  const top = Math.max(...sc, 0);
  const w = sc.map((x) => Math.exp((x - top) * 0.42));
  const tw = w.reduce((a, b) => a + b, 0) || 1;
  const rows = cands
    .map((personId, i) => ({ personId, votes: Math.round((voters * w[i]) / tw), sc: sc[i] }))
    .sort((a, b) => b.votes - a.votes || b.sc - a.sc)
    .map(({ personId, votes }) => ({ personId, votes }));
  return { date: state.date, electorate, party, voters: rows.reduce((a, r) => a + r.votes, 0), rows };
}

/** The nomination meetings: each party ranks its candidates in each constituency by its members' ballot. */
export function rankLists(state: GameState, electorate?: string, keepReal = false) {
  const places = Object.keys(state.seats);
  const byE: Record<string, string[]> = {};
  for (const id of places) {
    const e = (state.seats[id] as { electorate?: string }).electorate ?? seatElectorate(id);
    if (!e || (electorate && e !== electorate)) continue;
    (byE[e] ??= []).push(id);
  }
  const changes: { person: string; party: string; electorate: string; from?: number; to: number }[] = [];
  for (const [e, ids] of Object.entries(byE)) {
    const parties = new Set(ids.flatMap((id) => Object.keys(state.seats[id].candidates)));
    for (const party of parties) {
      const cands = [...new Set(ids.map((id) => state.seats[id].candidates[party]).filter(Boolean))] as string[];
      const ballot = keepReal ? undefined : nominationBallot(state, e, party, cands, ids);
      const sorted = ballot ? ballot.rows.map((r) => r.personId) : cands.sort((a, b) => (state.people[a]?.listRank ?? 99) - (state.people[b]?.listRank ?? 99));
      if (ballot) {
        for (const r of ballot.rows) if (state.people[r.personId]) state.people[r.personId].nomVotes = r.votes;
        // the player's own ballot is kept, to be read in full
        const me = state.people[state.player?.personId ?? ''];
        if (me && me.party === party && ballot.rows.some((r) => r.personId === me.id)) state.listBallot = ballot;
      }
      sorted.forEach((pid, i) => {
        const p = state.people[pid];
        if (!p) return;
        if (p.listRank !== i + 1) changes.push({ person: pid, party, electorate: e, from: p.listRank, to: i + 1 });
        p.listRank = i + 1;
      });
    }
  }
  return changes;
}

// filled by model.ts (avoids an import cycle)
let seatElectorate: (id: string) => string | undefined = () => undefined;
export function setElectorateLookup(f: (id: string) => string | undefined) {
  seatElectorate = f;
}

/** The electoral system in words, for help text and Pollypedia. */
export function listSystemText() {
  const L = JUR.listPR;
  if (!L) return '';
  const div = L.dhondt ? 'the D’Hondt method (each party’s vote divided by 1, 2, 3, 4 …)' : L.first === 1 ? 'Sainte-Laguë (1, 3, 5, 7 …)' : `modified Sainte-Laguë (${L.first}, 3, 5, 7 …)`;
  const lev = L.levelling ? `${L.levelling} levelling seats keep the result proportional nationally for parties above ${L.threshold}%${L.local ? ` (or ${L.local}% in a constituency)` : ''}.` : `there are no levelling seats and no national threshold, so a small party needs a full seat’s worth of the vote in one ${JUR.oneParty ? 'province' : 'district'}.`;
  return `${L.system}. Seats are shared within each constituency by ${div}; ${lev} ${L.open ? 'Voters can give a personal vote to one candidate, and the personal votes decide who fills a party’s seats.' : 'The parties’ nomination meetings rank their candidates, and the list order decides who fills a party’s seats.'}`;
}

/**
 * The nomination meetings: about eight months before a general election each party ranks its lists in
 * every constituency (a fresh ranking, by popularity). The player hears where they finished.
 */
export function nominationSeason(s: GameState) {
  if (!JUR.listPR || s.phase !== 'term') return;
  const due = addDaysIso(s.electionDate, -240);
  if (s.date < due || s.flags.nominated === s.electionDate) return;
  s.flags.nominated = s.electionDate;
  const me = s.people[s.player.personId];
  const before = me?.listRank;
  const e = seatElectorate(me?.seatId ?? '');
  rankLists(s);
  for (const p of Object.values(s.people)) p.nomPush = 0;
  if (!me || !me.listRank || !e) return;
  const after = Math.round(me.listRank);
  const won = Object.keys(s.seats).filter((id) => seatElectorate(id) === e && s.seats[id].holder === me.party).length;
  const B = s.listBallot?.electorate === e && s.listBallot.party === me.party ? s.listBallot : undefined;
  const mine = B?.rows.find((r) => r.personId === me.id);
  const nm = (id: string) => `${s.people[id]?.first ?? ''} ${s.people[id]?.last ?? ''}`.trim();
  const table = B
    ? B.rows
        .map((r, i) => ({ r, i }))
        .filter(({ r, i }) => i < 8 || r.personId === me.id)
        .map(({ r, i }) => `${i + 1}. ${nm(r.personId)}${r.personId === me.id ? ' (you)' : ''}: ${r.votes.toLocaleString()} votes`)
        .join('\n')
    : '';
  msg(s, {
    from: s.chiefOfStaffId, title: `The nomination ballot: you are #${after} on the list in ${e}`,
    body: `The ${s.parties[me.party]?.name ?? me.party} members in ${e} have voted on the list for the election${before ? ` (you were #${Math.round(before)})` : ''}. Every candidate stood for every place: the one with the most votes is number one, the next number two, and so on down.${B ? ` ${B.voters.toLocaleString()} members voted${mine ? `; you won ${mine.votes.toLocaleString()}` : ''}.\n\n${table}\n\n` : ' '}${after <= won ? `The party holds ${won} seats here: at #${after} you would be ${JUR.listPR.open ? 'well placed' : 're-elected'} on today's numbers.` : `The party holds ${won} seat${won === 1 ? '' : 's'} here: from #${after} you need ${JUR.listPR.open ? 'a strong personal vote, or the party needs more seats' : `the party to win ${after - won} more, or a higher place next time`}.`}${JUR.listPR.open ? ' On polling day the personal votes decide who fills the party’s seats, and a high place on the list brings personal votes with it.' : ' The list order decides who fills the party’s seats.'}`,
    kind: 'info', popup: true,
  });
}
const addDaysIso = (iso: string, d: number) => {
  const x = new Date(iso + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() + d);
  return x.toISOString().slice(0, 10);
};
