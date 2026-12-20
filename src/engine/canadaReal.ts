// Canada from January 2025, as it really went (a game that starts before the 28 April 2025 election):
//  - the House elected in 2021, with each riding's MP going into 2025 (data/caPre2025.json)
//  - Justin Trudeau's last weeks; Mark Carney wins the Liberal leadership on 9 March and is sworn in on
//    14 March; the writs go out on 23 March for 28 April
//  - the polls follow the real path: the Conservatives twenty points ahead in January, the Liberals
//    level by mid-March and ahead to the end; the ridings are steered onto their real results
//    (engine/realSteer.ts), and the real candidates stand in every riding
//  - after the election: Pierre Poilievre, beaten in Carleton, leads from outside the House until the
//    Battle River—Crowfoot by-election (18 August 2025); Jagmeet Singh, beaten in Burnaby Central,
//    gives way to Don Davies; then the floor-crossings, resignations and by-elections of 2025 and 2026
// Each event happens only if the game still matches: the member named still sits for the riding.
import { CA_PRE, CA_2025_SHARES, CA_2025_WINNERS, CA_PRE_HOLDERS, CA_LEADERS_JAN2025, CA_TRACK_2025 as TRACK } from '../data/caPre';
export { CA_PRE, CA_2025_SHARES, CA_2025_WINNERS, CA_PRE_HOLDERS, CA_LEADERS_JAN2025 };
import { JUR } from './jur';
import { SEAT_BY_ID, SEATS } from './model';
import { generatePerson, fullName, addHistory } from './people';
import { installLeader } from './leadership';
import { callByElection } from './byelection';
import { log, msg, news, partyName } from './helpers';
import { nameAs } from './setup';
import type { GameState, Person } from './types';
import type { Rng } from './rng';

const t = (d: string) => new Date(d + 'T00:00:00Z').getTime();
export function caTrack(s: GameState, date: string): Record<string, number> | null {
  if (JUR.id !== 'ca' || !s.flags.caReal || s.flags.startVote || s.electionDate !== '2025-04-28' || s.date >= '2025-04-28') return null;
  const x = t(date);
  for (let i = 1; i < TRACK.length; i++) {
    const [d1, a] = TRACK[i - 1];
    const [d2, b] = TRACK[i];
    if (x <= t(d2)) {
      const k = Math.max(0, Math.min(1, (x - t(d1)) / (t(d2) - t(d1))));
      return Object.fromEntries(Object.keys(b).map((p) => [p, a[p] + (b[p] - a[p]) * k]));
    }
  }
  return TRACK[TRACK.length - 1][1];
}

const byName = (s: GameState, name: string) => Object.values(s.people).find((p) => fullName(p) === name && p.alive !== false);
const sitting = (s: GameState, seat: string, name: string) => {
  const st = s.seats[seat];
  const p = st && !st.vacant ? s.people[st.memberId] : undefined;
  return p && !p.isPlayer && fullName(p) === name ? p : undefined;
};
/** A real person, found or made (a leader from outside the House, a by-election winner). */
function realPerson(s: GameState, rng: Rng, name: string, party: string, state: string, opts: { minAge?: number; maxAge?: number } = {}) {
  const have = byName(s, name);
  if (have) return have;
  const p = generatePerson(s, rng, { party, kind: 'candidate', state, year: +s.date.slice(0, 4), minAge: opts.minAge ?? 34, maxAge: opts.maxAge ?? 62, quality: rng.range(5, 8) });
  nameAs(p, name, rng);
  return p;
}

type Ev =
  | { date: string; kind: 'cross'; seat: string; who: string; to: string; why: string }
  | { date: string; kind: 'resign'; seat: string; who: string; why: string; poll?: string; winner?: string; winParty?: string }
  | { date: string; kind: 'leader'; party: string; who: string; how: string; seat?: string };
/** The 45th Parliament, seat by seat (the House of Commons' record of changes). */
const EVENTS: Ev[] = [
  { date: '2025-05-05', kind: 'leader', party: 'NDP', who: 'Don Davies', how: 'as interim leader after Jagmeet Singh lost Burnaby Central', seat: 'vancouver-kingsway' },
  { date: '2025-06-17', kind: 'resign', seat: 'battle-river-crowfoot', who: 'Damien Kurek', why: 'Resigned from Parliament so that the Conservative leader, Pierre Poilievre, could stand for the seat.', poll: '2025-08-18', winner: 'Pierre Poilievre', winParty: 'LIB' },
  { date: '2025-11-04', kind: 'cross', seat: 'acadie-annapolis', who: "Chris d'Entremont", to: 'ALP', why: 'crossed the floor to the Liberals' },
  { date: '2025-12-11', kind: 'cross', seat: 'markham-unionville', who: 'Michael Ma', to: 'ALP', why: 'crossed the floor to the Liberals' },
  { date: '2026-01-09', kind: 'resign', seat: 'university-rosedale', who: 'Chrystia Freeland', why: 'Resigned to become an economic adviser to the President of Ukraine.', poll: '2026-04-13', winner: 'Danielle Martin', winParty: 'ALP' },
  { date: '2026-02-02', kind: 'resign', seat: 'scarborough-southwest', who: 'Bill Blair', why: "Resigned on appointment as Canada's High Commissioner to the United Kingdom.", poll: '2026-04-13', winner: 'Doly Begum', winParty: 'ALP' },
  { date: '2026-02-13', kind: 'resign', seat: 'terrebonne', who: 'Tatiana Auguste', why: 'The 2025 result (a one-vote Liberal win) was annulled by the Supreme Court of Canada.', poll: '2026-04-13', winner: 'Tatiana Auguste', winParty: 'ALP' },
  { date: '2026-02-18', kind: 'cross', seat: 'edmonton-riverbend', who: 'Matt Jeneroux', to: 'ALP', why: 'crossed the floor to the Liberals' },
  { date: '2026-03-10', kind: 'cross', seat: 'nunavut', who: 'Lori Idlout', to: 'ALP', why: 'crossed the floor to the Liberals' },
  { date: '2026-03-29', kind: 'leader', party: 'NDP', who: 'Avi Lewis', how: 'in the New Democratic leadership election' },
  { date: '2026-04-08', kind: 'cross', seat: 'sarnia-lambton-bkejwanong', who: 'Marilyn Gladu', to: 'ALP', why: 'crossed the floor to the Liberals' },
  { date: '2026-04-27', kind: 'cross', seat: 'rosemont-la-petite-patrie', who: 'Alexandre Boulerice', to: 'IND', why: 'left the NDP caucus to run for Québec solidaire' },
  { date: '2026-05-28', kind: 'cross', seat: 'saint-hyacinthe-bagot-acton', who: 'Simon-Pierre Savard-Tremblay', to: 'IND', why: 'left the Bloc caucus to run for the Parti Québécois' },
  { date: '2026-06-19', kind: 'resign', seat: 'saint-hyacinthe-bagot-acton', who: 'Simon-Pierre Savard-Tremblay', why: 'Resigned to run in the Québec general election for the Parti Québécois.', poll: '2026-12-07', winner: 'Chantal Soucy', winParty: 'ALP' },
  { date: '2026-06-19', kind: 'resign', seat: 'north-vancouver-capilano', who: 'Jonathan Wilkinson', why: 'Resigned to become Canadian Ambassador to the European Union.', poll: '2026-08-31', winner: 'Braeden Caley', winParty: 'ALP' },
  { date: '2026-07-07', kind: 'resign', seat: 'chicoutimi-le-fjord', who: 'Richard Martel', why: 'Resigned on appointment to the Senate.', poll: '2026-08-31', winner: 'Daniel Gobeil', winParty: 'ALP' },
  { date: '2026-07-07', kind: 'resign', seat: 'beaches-east-york', who: 'Nathaniel Erskine-Smith', why: 'Resigned to run for Toronto City Council.', poll: '2026-08-31', winner: 'Tanveer Shahnawaz', winParty: 'ALP' },
  { date: '2026-08-15', kind: 'resign', seat: 'scarborough-north', who: 'Shaun Chen', why: 'Resigned on health grounds after a car accident.', poll: '2026-12-07', winner: 'James Li', winParty: 'ALP' },
  { date: '2026-08-25', kind: 'resign', seat: 'rosemont-la-petite-patrie', who: 'Alexandre Boulerice', why: 'Resigned to run in the Québec general election for Québec solidaire.', poll: '2026-12-07', winner: 'Pierre Céré', winParty: 'NDP' },
  { date: '2026-08-28', kind: 'resign', seat: 'laurier-sainte-marie', who: 'Steven Guilbeault', why: 'Resigned from Parliament.', poll: '2026-12-07', winner: 'Nimâ Machouf', winParty: 'NDP' },
  { date: '2026-08-31', kind: 'resign', seat: 'yorkton-melville', who: 'Cathay Wagantall', why: 'Resigned from Parliament.', poll: '2026-12-07', winner: 'Nelson Pohl', winParty: 'LIB' },
  { date: '2026-09-18', kind: 'resign', seat: 'brantford-brant-south', who: 'Larry Brock', why: "Resigned to join the Crown Attorney's office in Brantford.", poll: '2026-12-07', winner: "Joy O'Donnell", winParty: 'ALP' },
  { date: '2026-11-15', kind: 'leader', party: 'GRN', who: 'Mike Morrice', how: 'in the Green leadership election' },
  { date: '2026-11-30', kind: 'resign', seat: 'parry-sound-muskoka', who: 'Scott Aitchison', why: 'Resigned to chair the District Municipality of Muskoka.' },
];

/** Every week of a Canadian game that began before the 2025 election. */
export function caRealWeekly(s: GameState, rng: Rng) {
  if (JUR.id !== 'ca' || !s.flags.caReal) return;
  const d = s.date;
  const once = (k: string) => (s.flags[`ca.${k}`] ? false : (s.flags[`ca.${k}`] = true));
  // ---- Trudeau's last weeks, and Carney
  if (d >= '2025-01-06' && d < '2025-01-20' && once('trudeauGoes')) {
    news(s, { outlet: 'Dominion Broadcasting Service', headline: 'Trudeau to resign as Liberal leader once a successor is chosen; Parliament prorogued to 24 March', tone: 'bad' });
  }
  const gov = s.government;
  if (d >= '2025-03-09' && once('carney')) {
    const pm = s.people[gov.pmId];
    if (pm && fullName(pm) === 'Justin Trudeau' && !pm.isPlayer && s.leaders.ALP === pm.id) {
      const carney = realPerson(s, rng, 'Mark Carney', 'ALP', 'ON', { minAge: 59, maxAge: 59 });
      carney.quality = Math.max(carney.quality ?? 7, 8);
      installLeader(s, 'ALP', carney, 'with 85.9% of the vote in the Liberal leadership election');
      addHistory(carney, '2025-03-14', 'Sworn in as the 24th Prime Minister of Canada');
      // Trudeau stays on as the Member for Papineau until the election, and does not stand again
      const ps = Object.values(s.seats).find((x) => x.memberId === pm.id);
      if (ps) ps.retiring = true;
      news(s, { outlet: 'Dominion Broadcasting Service', headline: 'Mark Carney wins the Liberal leadership and will be sworn in as Prime Minister', tone: 'neutral', about: [carney.id] });
    }
  }
  // ---- the campaign: the real candidates in every riding (from the day the writs go out)
  if (d >= '2025-03-23' && d < '2025-04-28' && s.electionDate === '2025-04-28' && once('candidates')) realCandidates(s, rng);
  // ---- after the election
  if (d > '2025-04-28' && s.elections.some((e) => e.date === '2025-04-28') && once('after2025')) {
    // Pierre Poilievre leads the Conservatives from outside the House; Andrew Scheer leads them in it
    const pp = byName(s, 'Pierre Poilievre');
    if (pp && !pp.isPlayer && pp.party === 'LIB') {
      pp.retired = false;
      if (s.leaders.LIB !== pp.id) installLeader(s, 'LIB', pp, 'again: the caucus kept him as leader after he lost Carleton');
    }
    const scheer = sitting(s, 'regina-quappelle', 'Andrew Scheer');
    if (pp && !pp.seatId && scheer && s.government.oppLeaderId === pp.id) {
      addHistory(scheer, '2025-05-06', 'Chosen as the Conservatives’ leader in the House while Pierre Poilievre was without a seat');
    }
  }
  for (const [i, e] of EVENTS.entries()) {
    if (d < e.date || !once(`ev${i}`)) continue;
    if (e.kind === 'cross') {
      const p = sitting(s, e.seat, e.who);
      if (!p || p.party === e.to) continue;
      const old = p.party;
      const seat = s.seats[e.seat];
      p.formerParty = old;
      p.party = e.to;
      seat.holder = e.to;
      if (seat.candidates[old] === p.id) delete seat.candidates[old];
      seat.candidates[e.to] = p.id;
      for (const l of [s.government.ministry, s.government.shadow]) for (const sl of l) if (sl.personId === p.id) sl.personId = '';
      addHistory(p, e.date, `Left the ${partyName(s, old)}: ${e.why}`);
      news(s, { outlet: 'Dominion Broadcasting Service', headline: `${fullName(p)} ${e.why}`, tone: 'neutral', about: [p.id] });
      log(s, { kind: 'career', text: `${fullName(p)}, MP for ${SEAT_BY_ID[e.seat]?.name}, ${e.why}`, people: [p.id], seats: [e.seat] });
    } else if (e.kind === 'resign') {
      const p = sitting(s, e.seat, e.who);
      if (!p) continue;
      callByElection(s, rng, e.seat, e.why, e.poll ? { pollDate: e.poll } : {});
      // the real candidate for the party that won it, and the seat leaning their way
      if (e.winner && e.winParty && s.seats[e.seat].vacant) {
        const st = SEAT_BY_ID[e.seat]?.state ?? 'ON';
        const w = realPerson(s, rng, e.winner, e.winParty, st);
        if (w.party !== e.winParty && !w.seatId) w.party = e.winParty;
        const prev = s.people[s.seats[e.seat].candidates[e.winParty] ?? ''];
        if (prev && prev.id !== w.id && !prev.isPlayer) prev.retired = true;
        if (!prev?.isPlayer) {
          s.seats[e.seat].candidates[e.winParty] = w.id;
          w.seatId = e.seat;
          w.retired = false;
        }
        const ls = s.seats[e.seat].localSwing;
        ls[e.winParty] = Math.min(25, (ls[e.winParty] ?? 0) + 12);
      }
    } else if (e.kind === 'leader') {
      const cur = s.people[s.leaders[e.party]];
      if (!s.parties[e.party] || (cur && cur.isPlayer) || (cur && fullName(cur) === e.who)) continue;
      const p = (e.seat && sitting(s, e.seat, e.who)) || realPerson(s, rng, e.who, e.party, e.party === 'NDP' ? 'ON' : 'BC', { minAge: 45, maxAge: 66 });
      if (p.party !== e.party && !p.seatId) p.party = e.party;
      if (p.party !== e.party) continue;
      installLeader(s, e.party, p, e.how);
    }
  }
}

/** The writs are out: each riding's real 2025 candidates take the party's place on the ballot. */
function realCandidates(s: GameState, rng: Rng) {
  let n = 0;
  // everyone by name, once (not a search through every person for every candidate)
  const index = new Map<string, Person>();
  for (const p of Object.values(s.people)) if (p.alive !== false && !index.has(fullName(p))) index.set(fullName(p), p);
  for (const dd of SEATS) {
    const real = CA_PRE[dd.id];
    const seat = s.seats[dd.id];
    if (!real || !seat) continue;
    const member = s.people[seat.memberId];
    for (const [name, party] of real.c) {
      if (party === 'OTH' || party === 'IND' || !s.parties[party]) continue;
      const cur = s.people[seat.candidates[party] ?? ''];
      if (cur?.isPlayer) continue;
      if (cur && fullName(cur) === name) continue;
      // a sitting member standing again keeps their place; a sitting member who did not stand makes way
      const elsewhere = index.get(name);
      let p: Person;
      if (elsewhere && elsewhere.party === party && (!elsewhere.seatId || elsewhere.seatId === dd.id)) p = elsewhere;
      else if (cur && cur.id !== member?.id && !cur.seatId) {
        nameAs(cur, name, rng);
        p = cur;
      } else {
        p = generatePerson(s, rng, { party, kind: 'candidate', state: dd.state, year: 2025, minAge: 28, maxAge: 66 });
        nameAs(p, name, rng);
      }
      if (!index.has(name)) index.set(name, p);
      if (cur && cur.id !== p.id && cur.id === member?.id) seat.retiring = true;
      if (!p.seatId) p.seatId = dd.id;
      seat.candidates[party] = p.id;
      n++;
    }
  }
  msg(s, { from: 'Newsroom', title: 'The writs are out', body: `Parliament has been dissolved and the federal election called for 28 April 2025. Nominations have closed: ${n} candidates for the main parties in ${SEATS.length} ridings.`, kind: 'info' });
}
