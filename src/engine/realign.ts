// The changing party system: parties contesting every seat, minor parties merging after
// repeated failure, and parties shifting position after each election.
import { MINOR_PARTIES, blocOf, isCoalition, type PollBloc } from '../data/parties';
import { SEATS, SEAT_BY_ID, lastFederal } from './model';
import { ensureCandidate } from './election';
import { JUR } from './jur';
import { seatAffinity } from './newParty';
import { clamp, log, msg, news, playerParty } from './helpers';
import { addHistory, fullName } from './people';
import type { GameState, SeatData } from './types';
import type { Rng } from './rng';

const MAJORS = ['ALP', 'LIB', 'LNP', 'NAT', 'CLP'];

/**
 * Seats a party may stand in: its states (unless it has gone national), and for the
 * Coalition the Coalition Agreement: the Nationals may run in rural and provincial seats
 * without a sitting Liberal member; the Liberals do not run against sitting Nationals; the
 * LNP and CLP stay in Queensland and the Northern Territory.
 */
import { protectNames } from './terms';
export function eligibleSeats(s: GameState, party: string): SeatData[] {
  const p = s.parties[party];
  const states = p?.states && !p.national ? p.states : undefined;
  return SEATS.filter((d) => {
    if (states && !states.includes(d.state)) return false;
    const holder = s.seats[d.id]?.holder;
    const sitting = holder && !s.seats[d.id].vacant;
    if (party === 'NAT') {
      if (d.state === 'QLD' || d.state === 'NT') return false;
      if (d.cls !== 'rural' && d.cls !== 'provincial') return false;
      if (sitting && ['LIB', 'LNP', 'CLP'].includes(holder)) return false;
    }
    if (party === 'LIB') {
      if (d.state === 'QLD' || d.state === 'NT') return false;
      if (sitting && holder === 'NAT') return false;
    }
    return true;
  });
}

/** A first-time candidate's starting vote: the party's average where it already stands, discounted. */
const baseCache = new Map<string, number>();
export function newContestVote(s: GameState, party: string, data: SeatData) {
  const last = lastFederal(s);
  const key = `${last?.id ?? '2025'}|${party}|${data.state}`;
  const hit = baseCache.get(key);
  if (hit !== undefined) return hit;
  const vals: number[] = [];
  const valsState: number[] = [];
  for (const d of SEATS) {
    const r = last?.seats[d.id];
    const pct = r ? r.candidates.find((c) => c.party === party)?.pct : (d.primaries as Record<string, number>)[party];
    if (pct && pct > 0) {
      vals.push(pct);
      if (d.state === data.state) valsState.push(pct);
    }
  }
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const v = valsState.length >= 3 ? avg(valsState) * 0.8 : vals.length ? avg(vals) * 0.6 : 0.5;
  baseCache.set(key, v);
  return v;
}

/** Cost of a candidate's deposit and local campaign, paid from party funds. */
export const CANDIDATE_COST = 3000;

/**
 * The leader puts up candidates in chosen seats. Head office can only afford so many and
 * can only find so many willing members; the most promising seats are filled first.
 */
/** A party with nobody in parliament runs volunteers who pay their own deposits: head office covers the paperwork and a leaflet. */
export const PAPER_COST = 500;
export function candidateCost(s: GameState, party: string) {
  const key = party === 'LNP' ? 'LIB' : party;
  const inParliament = SEATS.some((d) => !s.seats[d.id].vacant && (s.seats[d.id].holder === party || s.seats[d.id].holder === key)) || Object.values(s.senate ?? {}).some((st) => (st[party] ?? 0) > 0);
  return inParliament ? CANDIDATE_COST : PAPER_COST;
}
/** What it costs head office to put the party on the ballot in this many seats (or, under list PR, constituencies). */
export function slateCost(s: GameState, party: string, units: number) {
  return units * candidateCost(s, party);
}

export function runCandidatesIn(s: GameState, rng: Rng, seatIds: string[], where = '', maxUnits = Infinity): string {
  const party = playerParty(s);
  const p = s.parties[party];
  if (!p) return 'You need a party.';
  const allowed = new Set(eligibleSeats(s, party).map((d) => d.id));
  const seats = seatIds.filter((id) => allowed.has(id) && !s.seats[id].candidates[party]).map((id) => SEAT_BY_ID[id]);
  if (!seats.length) return `${p.short} already has a candidate in every seat you chose.`;
  // list PR: the party files one list for a constituency (a name for each of its places), so the
  // deposit, the paperwork and the search for candidates are counted by constituency
  const unitOf = (d: SeatData) => (JUR.listPR && d.electorate ? d.electorate : d.id);
  const groups = new Map<string, SeatData[]>();
  for (const d of seats) groups.set(unitOf(d), [...(groups.get(unitOf(d)) ?? []), d]);
  const unit = JUR.listPR ? 'constituency' : 'seat';
  const units = JUR.listPR ? 'constituencies' : 'seats';
  const org = s.partyOrg?.[party];
  const members = org?.members ?? 1000;
  // head office pays first; a leader can put in their own money when the party's runs out
  const own = Math.max(0, s.player.money ?? 0);
  const each = candidateCost(s, party);
  const affordable = org ? Math.floor((Math.max(0, org.funds) + own) / each) : groups.size;
  const allUnits = new Set(eligibleSeats(s, party).map(unitOf));
  const filled = new Set([...allUnits].filter((u) => !groups.has(u) && eligibleSeats(s, party).some((d) => unitOf(d) === u && s.seats[d.id].candidates[party])));
  // willing candidates: a party with branches across the country (it has fought the councils everywhere)
  // finds them everywhere; otherwise the membership sets the limit
  const reach = p.branches || members >= 100 ? 1 : clamp(0.5 + members / 200, 0.5, 1);
  const recruitable = Math.max(3, Math.round(allUnits.size * reach) - filled.size);
  const n = Math.min(groups.size, affordable, Math.max(1, recruitable), maxUnits);
  if (n <= 0) return `Head office cannot afford candidate deposits and campaigns ($${each.toLocaleString('en-AU')} a ${unit}). Raise party funds first.`;
  const score = (d: SeatData) => (p.ownPoll ? seatAffinity(s, party, d) : newContestVote(s, party, d));
  const pick = [...groups.entries()].sort((a, b) => score(b[1][0]) - score(a[1][0]) || rng.next() - 0.5).slice(0, n);
  let names = 0;
  for (const [, ds] of pick)
    for (const d of ds) {
      const id = ensureCandidate(s, rng, d.id, party);
      names++;
      addHistory(s.people[id], s.date, `Preselected as ${p.name} candidate for ${d.electorate && JUR.listPR ? d.electorate : d.name}`);
    }
  const cost = n * each;
  let fromOwn = 0;
  if (org) {
    const fromOrg = Math.min(Math.max(0, org.funds), cost);
    org.funds -= fromOrg;
    fromOwn = cost - fromOrg;
    if (fromOwn > 0) s.player.money -= fromOwn;
  }
  p.contestAll = eligibleSeats(s, party).every((d) => s.seats[d.id].candidates[party]);
  const first = pick[0][1][0];
  const place = where || (n === 1 ? (JUR.listPR && first.electorate ? first.electorate : first.name) : `${n} ${units}`);
  news(s, { outlet: 'The National Ledger', headline: JUR.listPR ? `${p.short} to stand ${n === 1 ? 'a list' : `lists in ${n} more constituencies`}${n === 1 ? ` in ${place}` : ''}` : `${p.short} to field ${n === 1 ? 'a candidate' : `${n} new candidates`} in ${place}`, tone: 'neutral', about: [s.player.personId] });
  log(s, { kind: 'world', text: `${p.name} preselected ${names} candidate${names === 1 ? '' : 's'} (${place})` });
  const short = groups.size - n;
  const why = n === maxUnits ? '' : n === affordable ? 'the money ran out' : 'there were not enough willing members';
  return `Head office ${JUR.listPR ? `filed ${n === 1 ? 'a list' : `lists in ${n} constituencies`} (${names} candidates)` : `preselected ${n} new candidate${n === 1 ? '' : 's'}`}${short > 0 && why ? ` (${short} of the ${units} you chose still ${short === 1 ? 'has' : 'have'} no ${JUR.listPR ? 'list' : 'candidate'}: ${why})` : ''}. Cost: $${cost.toLocaleString('en-AU')}${fromOwn > 0 ? `, $${fromOwn.toLocaleString('en-AU')} of it your own money` : ' from party funds'}.`;
}

/** The leader puts up candidates everywhere the party is allowed to stand (or nationally). */
export function contestAllSeats(s: GameState, rng: Rng, national: boolean): string {
  const party = playerParty(s);
  const p = s.parties[party];
  if (!p) return 'You need a party.';
  if (national) p.national = true;
  const seats = eligibleSeats(s, party).filter((d) => !s.seats[d.id].candidates[party]);
  if (!seats.length) {
    p.contestAll = true;
    return `${p.short} already has a candidate in every seat it can contest.`;
  }
  const where = national ? 'across the country' : p.states ? `across ${p.states.join(' and ')}` : 'nationally';
  return runCandidatesIn(s, rng, seats.map((d) => d.id), where);
}

/** Party seats in the House and Senate after the latest election. */
function seatsHeld(s: GameState, party: string) {
  let n = 0;
  for (const d of SEATS) if (s.seats[d.id].holder === party && !s.seats[d.id].vacant) n++;
  for (const st of Object.values(s.senate)) n += st[party] ?? 0;
  return n;
}

const dist = (s: GameState, a: string, b: string) => Math.abs(s.parties[a].econ - s.parties[b].econ) + Math.abs(s.parties[a].social - s.parties[b].social);

/** A new name for a merged party, on its ideological lines. */
const NAMES: { test: (econ: number, social: number, rural: boolean) => boolean; names: [string, string][] }[] = [
  { test: (_e, _s, rural) => rural, names: [['Regional Australia Party', 'Regional Australia'], ['Country Alliance', 'Country Alliance']] },
  { test: (_e, so) => so > 6, names: [['Australian Family Alliance', 'Family Alliance'], ['Christian Democratic Alliance', 'Christian Democrats']] },
  { test: (e, so) => e > 6 && so < 3, names: [['Freedom Alliance', 'Freedom Alliance'], ['Australian Liberty Party', 'Liberty']] },
  { test: (_e, so) => so > 3, names: [['Australia First Alliance', 'Australia First'], ['National Patriots Party', 'National Patriots'], ['Australian Sovereignty Party', 'Sovereignty']] },
  { test: (e) => e < -5, names: [['Socialist Alliance', 'Socialist Alliance'], ['Australian Left Alliance', 'Left Alliance']] },
  { test: (_e, so) => so < -4, names: [['Progressive Alliance', 'Progressives'], ['Green Left Alliance', 'Green Left']] },
  { test: () => true, names: [['Australian Democrats', 'Democrats'], ['Common Ground Alliance', 'Common Ground']] },
];
export function suggestMergedName(s: GameState, a: string, b: string, pick = 0): [string, string] {
  const pa = s.parties[a];
  const pb = s.parties[b];
  const econ = ((pa?.econ ?? 0) + (pb?.econ ?? 0)) / 2;
  const social = ((pa?.social ?? 0) + (pb?.social ?? 0)) / 2;
  const rural = [a, b].some((x) => ['SFF', 'KAP', 'NAT'].includes(x) || (s.parties[x]?.issues.transport ?? 0) > 0.6);
  const taken = new Set(Object.values(s.parties).map((p) => p.name));
  const list = NAMES.find((n) => n.test(econ, social, rural))!.names.filter(([n]) => !taken.has(n));
  return list.length ? list[pick % list.length] : [`${pb?.short ?? b} and ${pa?.short ?? a} Alliance`, `${pb?.short ?? b} Alliance`];
}

/** Fold one party into another: members, candidates and its vote. */
export function mergeParty(s: GameState, from: string, into: string, rename?: [string, string, string?]) {
  const a = s.parties[from];
  const b = s.parties[into];
  if (!a || !b) return;
  const oldName = b.name;
  // the merged party's platform meets in the middle, weighted towards the bigger partner
  b.econ = clamp(b.econ * 0.8 + a.econ * 0.2, -10, 10);
  b.social = clamp(b.social * 0.8 + a.social * 0.2, -10, 10);
  if (rename && rename[0].trim()) {
    b.name = rename[0].trim();
    b.short = (rename[1] || rename[0]).trim();
    const ab = (rename[2] ?? '').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3);
    if (ab.length >= 2) b.abbr = ab;
    // the name is the player's own: "Farmer Labor" stays Farmer Labor in America
    b.renamed = true;
    protectNames([b.name, b.short]);
  }
  a.defunct = true;
  a.mergedInto = into;
  // people change party
  for (const p of Object.values(s.people)) if (p.party === from) {
    p.party = into;
    if (p.kind === 'politician' || p.kind === 'candidate') addHistory(p, s.date, `Joined ${b.name} when ${a.name} merged into it`);
  }
  // the party's vote at the last election follows it (for the swing model)
  const last = lastFederal(s);
  let total = 0;
  for (const d of SEATS) {
    const seat = s.seats[d.id];
    delete seat.candidates[from];
    if (last?.seats[d.id]) {
      const cands = last.seats[d.id].candidates;
      const mine = cands.find((c) => c.party === from);
      if (mine) {
        total += mine.pct;
        const tgt = cands.find((c) => c.party === into);
        if (tgt) tgt.pct += mine.pct * 0.75;
        else cands.push({ ...mine, party: into, pct: mine.pct * 0.75 });
        mine.pct *= 0.25;
      }
    }
  }
  const share = (total / SEATS.length) * 0.75;
  const fb = blocOf(from, s.parties);
  const tb = blocOf(into, s.parties);
  if (fb !== tb && share > 0) {
    s.national.primary[fb] = Math.max(0.3, s.national.primary[fb] - share);
    s.national.primary[tb] += share;
    if (last) {
      const lp = last.primary as Record<PollBloc, number>;
      lp[fb] = Math.max(0.3, lp[fb] - share);
      lp[tb] += share;
    }
  }
  for (const st of Object.values(s.senate)) if (st[from]) {
    st[into] = (st[into] ?? 0) + st[from];
    delete st[from];
  }
  news(s, { outlet: 'The National Ledger', headline: b.name !== oldName ? `${a.name} and ${oldName} merge to form the ${b.name}` : `${a.name} merges into ${b.name}`, tone: 'neutral' });
  log(s, { kind: 'world', text: `${a.name} merged into ${b.name} after three elections without a seat` });
}

/** After each federal election: count failures, merge, and let parties reposition. */
export function realignAfterElection(s: GameState, rng: Rng) {
  const notes: string[] = [];
  const records = s.elections.filter((e) => e.kind === 'federal');
  const now = records[records.length - 1];
  const before = records[records.length - 2];
  for (const [id, p] of Object.entries(s.parties)) {
    if (p.defunct || id === 'IND' || id === 'OTH') continue;
    // repositioning: parties that lost ground move towards the centre; minor parties drift
    const seatsNow = now?.partySeats[id] ?? 0;
    const seatsBefore = before?.partySeats[id] ?? seatsNow;
    if (seatsBefore - seatsNow >= 3) {
      p.econ = clamp(p.econ * 0.92 + rng.normal(0, 0.2), -10, 10);
      p.social = clamp(p.social * 0.92 + rng.normal(0, 0.2), -10, 10);
      notes.push(`${p.short} moves towards the centre after losing ${seatsBefore - seatsNow} seats`);
    } else if (!MAJORS.includes(id)) {
      p.econ = clamp(p.econ + rng.normal(0, 0.3), -10, 10);
      p.social = clamp(p.social + rng.normal(0, 0.3), -10, 10);
    }
    // three elections without a seat anywhere: merge into the closest party that has seats
    if (MINOR_PARTIES.includes(id) || (!MAJORS.includes(id) && !['GRN', 'ONP'].includes(id))) {
      if (seatsHeld(s, id) > 0) p.seatless = 0;
      else p.seatless = (p.seatless ?? 0) + 1;
      const isPlayers = playerParty(s) === id;
      if ((p.seatless ?? 0) >= 3 && !isPlayers) {
        const targets = Object.keys(s.parties).filter((t) => t !== id && !s.parties[t].defunct && !['IND', 'OTH'].includes(t) && seatsHeld(s, t) > 0);
        const best = targets.map((t) => ({ t, d: dist(s, id, t) + (MAJORS.includes(t) || isCoalition(t) ? 3 : 0) })).sort((a, b) => a.d - b.d)[0];
        if (best && best.d <= 9) {
          const before = s.parties[best.t].name;
          // a merger between minor parties often comes with a new name
          const rename = !MAJORS.includes(best.t) && !['GRN', 'ONP'].includes(best.t) && rng.chance(0.5) ? suggestMergedName(s, id, best.t, rng.int(0, 2)) : undefined;
          mergeParty(s, id, best.t, rename);
          notes.push(rename ? `${p.name} and ${before} merge as the ${s.parties[best.t].name}` : `${p.name} merges into ${s.parties[best.t].name}`);
        } else {
          p.defunct = true;
          for (const d of SEATS) delete s.seats[d.id].candidates[id];
          for (const person of Object.values(s.people)) if (person.party === id && !person.isPlayer) person.party = 'IND';
          notes.push(`${p.name} deregisters`);
        }
      } else if ((p.seatless ?? 0) >= 3 && isPlayers) {
        msg(s, { from: s.chiefOfStaffId, title: 'Your party has gone three elections without a seat', body: `Other minor parties in this position have merged. Yours survives because you lead it, but donors and members are drifting away.`, kind: 'info' });
        const org = s.partyOrg?.[id];
        if (org) org.members = Math.round(org.members * 0.85);
      }
    }
  }
  baseCache.clear();
  if (notes.length) msg(s, { from: s.chiefOfStaffId, title: 'The political landscape is shifting', body: notes.map((n) => `• ${n}`).join('\n'), kind: 'info' });
  void SEAT_BY_ID;
  void fullName;
}

/** The player's party absorbs another party, optionally under a new name. */
export function playerMerge(s: GameState, rng: Rng, partner: string | undefined, name?: string, short?: string, abbr?: string): string {
  const own = playerParty(s);
  const me = s.parties[own];
  const them = partner ? s.parties[partner] : undefined;
  if (!me || !them || them.defunct || partner === own) return 'Choose a party to merge with.';
  if (MAJORS.includes(partner!) || partner === 'IND' || partner === 'OTH') return 'The major parties will not merge.';
  const d = dist(s, own, partner!);
  const ourSeats = seatsHeld(s, own);
  const theirSeats = seatsHeld(s, partner!);
  const chance = clamp(0.8 - d * 0.05 - (theirSeats > ourSeats ? 0.25 : 0) + (s.player.skills.persuasion ?? 5) * 0.02, 0.05, 0.95);
  if (!rng.chance(chance)) {
    news(s, { outlet: 'The National Ledger', headline: `${them.name} rejects merger with ${me.name}`, tone: 'bad' });
    return `${them.name} voted down the merger${d > 8 ? ': the two parties are too far apart' : theirSeats > ourSeats ? ': they see themselves as the senior partner' : ''}.`;
  }
  const oldName = me.name;
  mergeParty(s, partner!, own, name?.trim() ? [name, short || name, abbr] : undefined);
  const org = s.partyOrg?.[own];
  const theirOrg = s.partyOrg?.[partner!];
  if (org && theirOrg) {
    org.members += theirOrg.members;
    org.funds += theirOrg.funds;
  }
  s.player.stats.recognition += 6;
  // which party this is: a state's own branch, or the national party
  const branch = JUR.id === 'usst' || JUR.id === 'caprov' || (JUR.state && !JUR.nation) ? ` This is the ${JUR.name} branch: the party keeps its name everywhere else.` : JUR.id === 'us' || JUR.id === 'ca' || JUR.id === 'federal' ? ` This is the ${JUR.id === 'us' ? 'national' : 'federal'} party: its ${JUR.id === 'ca' ? 'provincial' : 'state'} branches keep their own names.` : '';
  return me.name !== oldName ? `\u2060Merger agreed. The ${oldName} and the ${them.name} are now the ${me.name}${me.abbr ? ` (${me.abbr})` : ''}.${branch}` : `Merger agreed. The ${them.name} has joined the ${me.name}.`;
}
