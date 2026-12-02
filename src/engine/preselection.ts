import { openVacancyBallot } from './primaries';
import { settleBallots } from './byelection';
import { JUR } from './jur';
import { nominate, nominationsOpen, nextNight, joinVacancy, queueNomination } from './primaries';
// Branch preselection ballots: nominations open, contenders campaign among branch
// members for three weeks, then the branches vote (150 to about 570 members),
// counted preferentially if nobody has a majority.
import { standAsIndependent, wouldRunAsIndependent } from './independents';
import { SEAT_BY_ID } from './model';
import { generatePerson, addHistory, fullName, newId } from './people';
import { msg, news, log, player, partyName, clamp, skill, isMP, protegeIds } from './helpers';
import { addDays, fmtDate, playerPersonalVote } from './setup';
import { preselectionChance, import_generate } from './career';
import type { GameState, PreselContest, PreselResult, SeatData } from './types';
import type { Rng } from './rng';

export function canContest(party: string, d: SeatData) {
  if (party === 'LNP') return d.state === 'QLD';
  if (party === 'CLP') return d.state === 'NT';
  if (['LIB', 'NAT'].includes(party)) return d.state !== 'QLD' && d.state !== 'NT';
  return true;
}

export function protegeChance(s: GameState, seatId: string, personId?: string) {
  const p = s.people[personId ?? s.protegeId ?? ''];
  if (!p) return 0;
  const seat = s.seats[seatId];
  const rival = s.people[seat.candidates[p.party] ?? ''];
  let score = p.quality * 0.06 + (p.mentored ?? 0) * 0.04 + (s.player.factionInfluence ?? 10) / 200 + Math.min(10, s.player.pc) * 0.02;
  if (rival) score -= rival.quality * 0.06;
  if (seat.holder === p.party && seat.memberId && !seat.retiring) score -= 0.8;
  return clamp(0.12 + score * 0.6, 0.03, 0.9);
}

/** Open (or join) a preselection contest for `nomineeId`. */
export function openPreselection(s: GameState, rng: Rng, seatId: string, party: string, nomineeId: string): string {
  const d = SEAT_BY_ID[seatId];
  const nominee = s.people[nomineeId];
  if (s.writsIssued) return 'Nominations have closed for this election.';
  // a by-election: the party's leader names the candidate outright; anyone else's nominee goes to
  // the branches' ballot for it
  if ((s.byElections ?? []).some((b) => b.seatId === seatId) && s.leaders[party === 'LNP' ? 'LIB' : party] === s.player.personId) {
    installCandidate(s, rng, seatId, party, nomineeId);
    settleBallots(s, seatId, party, nomineeId);
    addHistory(nominee, s.date, `Handpicked by the party leader to contest the ${d.name} by-election`);
    return `${fullName(nominee)} is the ${partyName(s, party)} candidate for the ${d.name} by-election.`;
  }
  if ((s.byElections ?? []).some((b) => b.seatId === seatId) && !(s.primary && !s.primary.done)) {
    // the branches choose the by-election candidate in a quick ballot of their own
    if (!(s.primaryBy ?? []).some((b) => b.races.some((r) => r.seatId === seatId && r.party === party))) openVacancyBallot(s, rng, seatId, party);
    const j = joinVacancy(s, rng, seatId, party, nomineeId);
    if (j) return j;
  }
  // an election year: everyone goes into the branch ballots on pre-selection night
  if (nominationsOpen(s)) return nominate(s, rng, seatId, nomineeId);
  if (s.primary && !s.primary.done) return `Nominations have closed: the branches vote on ${fmtDate(s.primary.date)}.`;
  // a seat whose member quit the party has its own ballot three weeks on
  const by = joinVacancy(s, rng, seatId, party, nomineeId);
  if (by) return by;
  // otherwise: confirmed now for the seat's ballot at the next pre-selections
  void nextNight;
  return queueNomination(s, seatId, nomineeId);
}

function aiSupport(rng: Rng, quality: number, factionShare: number) {
  return 25 + quality * 7 + factionShare * 30 + rng.range(0, 15);
}

/** Contests the player or their protégé are in. */
export function myContests(s: GameState) {
  const ids = [s.player.personId, ...protegeIds(s)];
  return (s.preselections ?? []).filter((c) => c.contenders.some((x) => ids.includes(x.personId)));
}

export function shares(c: PreselContest) {
  const t = c.contenders.reduce((a, x) => a + x.support, 0);
  return Object.fromEntries(c.contenders.map((x) => [x.personId, t ? x.support / t : 0]));
}

/** Campaign among branch members for yourself or your protégé. */
export function lobbyBranches(s: GameState, rng: Rng, contestId: string | undefined, faction: boolean): string {
  const c = (s.preselections ?? []).find((x) => x.id === contestId) ?? myContests(s)[0];
  if (!c) return 'You are not in a preselection race.';
  const ids = [s.player.personId, ...protegeIds(s)];
  const mine = c.contenders.find((x) => ids.includes(x.personId))!;
  const total = c.contenders.reduce((a, x) => a + x.support, 0);
  const forProtege = mine.personId !== s.player.personId;
  const gain = faction
    ? total * 0.045 * (1 + (s.player.factionInfluence ?? 10) / 25)
    : total * 0.07 * (1 + skill(s, 'networking') * 0.06 + skill(s, 'persuasion') * 0.04) * rng.range(0.7, 1.3);
  mine.support += gain * (forProtege ? 0.8 : 1);
  s.player.factionInfluence = clamp((s.player.factionInfluence ?? 10) + 1, 0, 100);
  const sh = shares(c)[mine.personId];
  const who = forProtege ? fullName(s.people[mine.personId]) : 'you';
  return faction
    ? `Your faction's numbers men worked the branches for ${who}. Estimated support now about ${Math.round(sh * 100)}%.`
    : `You rang ${rng.int(30, 80)} branch members in ${SEAT_BY_ID[c.seatId].name} on behalf of ${who}. Estimated support now about ${Math.round(sh * 100)}%.`;
}

/** Weekly: rivals campaign, and ballots fall due. */
export function preselTick(s: GameState, rng: Rng) {
  if (!s.preselections?.length) return;
  const ids = [s.player.personId, ...protegeIds(s)];
  for (const c of s.preselections) for (const x of c.contenders) if (!ids.includes(x.personId)) x.support *= 1 + rng.range(0, 0.05);
  const due = s.preselections.filter((c) => c.ballotDate <= s.date);
  for (const c of due) resolve(s, rng, c);
  s.preselections = s.preselections.filter((c) => c.ballotDate > s.date);
}

function resolve(s: GameState, rng: Rng, c: PreselContest) {
  const d = SEAT_BY_ID[c.seatId];
  const live = c.contenders.filter((x) => s.people[x.personId]?.alive);
  const total = rng.int(150, 567);
  const w = live.map((x) => x.support * Math.exp(rng.normal(0, 0.18)));
  const tw = w.reduce((a, b) => a + b, 0);
  const first: Record<string, number> = {};
  live.forEach((x, i) => (first[x.personId] = Math.floor((w[i] / tw) * total)));
  let short = total - Object.values(first).reduce((a, b) => a + b, 0);
  for (const x of [...live].sort((a, b) => b.support - a.support)) if (short-- > 0) first[x.personId]++;
  const rounds: Record<string, number>[] = [first];
  let cur = { ...first };
  while (Object.keys(cur).length > 2 && Math.max(...Object.values(cur)) * 2 <= total) {
    const loser = Object.entries(cur).sort((a, b) => a[1] - b[1])[0][0];
    const lf = s.people[loser]?.faction;
    const rest = Object.keys(cur).filter((k) => k !== loser);
    const wt = rest.map((k) => (live.find((x) => x.personId === k)!.support) * (s.people[k]?.faction === lf ? 2 : 1));
    const twt = wt.reduce((a, b) => a + b, 0);
    const next: Record<string, number> = {};
    let given = 0;
    rest.forEach((k, i) => {
      const add = Math.floor((cur[loser] * wt[i]) / twt);
      next[k] = cur[k] + add;
      given += add;
    });
    next[rest[0]] += cur[loser] - given;
    cur = next;
    rounds.push(cur);
  }
  const winnerId = Object.entries(cur).sort((a, b) => b[1] - a[1])[0][0];
  const res: PreselResult = { id: c.id, seatId: c.seatId, party: c.party, date: s.date, total, rounds, winnerId };
  s.preselResults = s.preselResults ?? [];
  s.preselResults.push(res);
  for (const x of live) {
    const p = s.people[x.personId];
    const v = first[x.personId];
    const fin = cur[x.personId];
    const pct = ((fin ?? v) / total) * 100;
    addHistory(p, s.date, `${x.personId === winnerId ? 'Won' : 'Lost'} the ${partyName(s, c.party)} preselection ballot for ${d.name}: ${v} of ${total} branch votes on first preferences${fin !== undefined && rounds.length > 1 ? `, ${fin} (${pct.toFixed(1)}%) after preferences` : ` (${((v / total) * 100).toFixed(1)}%)`}`);
  }
  installCandidate(s, rng, c.seatId, c.party, winnerId);
  const me = player(s);
  const mineIds = [me.id, ...protegeIds(s)];
  const involved = live.some((x) => mineIds.includes(x.personId));
  const w0 = s.people[winnerId];
  log(s, { kind: 'career', text: `${fullName(w0)} won ${partyName(s, c.party)} preselection for ${d.name} (${cur[winnerId]} of ${total} branch votes)`, people: [winnerId], seats: [c.seatId] });
  if (involved) {
    const won = mineIds.includes(winnerId);
    msg(s, {
      from: s.chiefOfStaffId,
      title: `${d.name} preselection: ${won ? (winnerId === me.id ? 'you won' : 'your protégé won') : 'lost'}`,
      body: `${fullName(w0)} won the ${partyName(s, c.party)} branch ballot for ${d.name} with ${cur[winnerId]} of ${total} votes${rounds.length > 1 ? ' after preferences' : ''}.`,
      kind: 'info',
      popup: true,
      data: { preselId: res.id },
    });
  } else news(s, { outlet: 'The National Ledger', headline: `${fullName(w0)} wins ${partyName(s, c.party)} preselection for ${d.name}`, tone: 'neutral', about: [winnerId] });
}

/** Make `personId` the party's candidate for a seat. */
export function installCandidate(s: GameState, rng: Rng, seatId: string, party: string, personId: string) {
  const seat = s.seats[seatId];
  const d = SEAT_BY_ID[seatId];
  const p = s.people[personId];
  // leave any previous candidacy elsewhere
  if (p.seatId && p.seatId !== seatId && s.seats[p.seatId]?.candidates[party] === p.id && !isMP(s, p)) {
    const old = p.seatId;
    delete s.seats[old].candidates[party];
    import_generate(s, rng, old, party);
  }
  const rival = s.people[seat.candidates[party] ?? ''];
  if (rival && rival.id !== p.id) {
    if (seat.memberId === rival.id) {
      rival.retiringAtElection = true;
      seat.retiring = true;
      addHistory(rival, s.date, `Lost preselection for ${d.name} to ${fullName(p)}`);
      // some dumped members run anyway, as independents; one pushed out for the player's protégé is
      // angrier still. Some walk out of the party room at once and sit on the crossbench.
      const forProtege = protegeIds(s).includes(p.id) || p.isPlayer;
      if (wouldRunAsIndependent(s, rng, rival, seatId, true) || (forProtege && rng.chance(0.25))) {
        if (standAsIndependent(s, rival, seatId, 'losing preselection') && rng.chance(forProtege ? 0.55 : 0.35)) {
          seat.holder = 'IND';
          addHistory(rival, s.date, 'Resigned from the party room to sit as an independent');
          news(s, { outlet: 'The National Ledger', headline: `${fullName(rival)} quits the ${partyName(s, party)} and moves to the crossbench`, tone: 'bad', about: [rival.id] });
          if (forProtege) msg(s, { from: s.chiefOfStaffId, title: `${fullName(rival)} has quit the party`, body: `Pushed out of ${d.name} for ${fullName(p)}, ${fullName(rival)} has resigned from the ${partyName(s, party)} and will sit as an independent until the election, and run against us there.`, kind: 'info', popup: true });
        }
      } else addHistory(rival, s.date, `Will leave Parliament at the election`);
    } else if (!rival.isPlayer) {
      addHistory(rival, s.date, `Lost preselection for ${d.name} to ${fullName(p)}`);
      if (wouldRunAsIndependent(s, rng, rival, seatId, false)) standAsIndependent(s, rival, seatId, 'losing preselection');
      else rival.retired = true;
    }
    if (rival.isPlayer) s.player.role = 'member';
  }
  seat.candidates[party] = p.id;
  if (!isMP(s, p)) p.seatId = seatId;
  if (p.kind !== 'politician') p.kind = 'candidate';
  addHistory(p, s.date, `Preselected as ${partyName(s, party)} candidate for ${d.name}`);
  if (p.isPlayer) {
    s.player.role = isMP(s) ? s.player.role : 'candidate';
    seat.playerPop = playerPersonalVote(s);
  }
}

/** A person of Māori descent (the parties' rule for their candidates in the Māori electorates). */
export function isMaori(p: { heritage?: string; heritage2?: string }) {
  return /Māori|Maori/.test(`${p.heritage ?? ''} ${(p as { heritage2?: string }).heritage2 ?? ''}`);
}
