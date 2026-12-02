import { myFaction } from './subfaction';
import { isCoalition } from '../data/parties';
import { PORTFOLIOS } from '../data/creator';
import { SEATS, SEAT_BY_ID, modelPrimaries, seatOutcome } from './model';
import { fullName, addHistory } from './people';
import { ideologyOf, alignment } from './ideology';
import { msg, news, log, player, playerParty, partyName, withRng, clamp, isMP, isLeader, inGovernment, skill, protegeIds } from './helpers';
import { playerPersonalVote, fmtDate } from './setup';
import { nominationsOpen, nextNight } from './primaries';
import type { GameState, Person } from './types';
import type { Rng } from './rng';
import { playerSpill, resignLeadership } from './leadership';
import { OUTSIDE_JOBS } from '../data/outsideJobs';
import { takeOutsideJob, quitOutsideJob, outsidePreselBonus } from './outsideJobs';
const isPMNow = (s: GameState) => s.government.pmId === s.player.personId;

export interface Job {
  id: string;
  kind: 'preselection' | 'portfolio' | 'committee' | 'spill' | 'retire' | 'standAside' | 'deputy' | 'outside' | 'resignLeader';
  title: string;
  desc: string;
  requirements: string[];
  chance: number; // 0..1 estimate shown to the player
  cost: { hours: number; pc: number };
  blocked?: string;
  seatId?: string;
  portfolio?: string;
}

function caucus(s: GameState, party: string): Person[] {
  const ps = party === 'LIB' || party === 'LNP' ? ['LIB', 'LNP'] : [party];
  return SEATS.map((d) => s.seats[d.id]).filter((x) => ps.includes(x.holder)).map((x) => s.people[x.memberId]).filter(Boolean);
}

function factionMatch(s: GameState, p: Person) {
  const me = player(s);
  if (!me.faction || !p.faction) return 0;
  if (p.faction === me.faction) return 0.6;
  if (p.faction === 'unaligned' || me.faction === 'unaligned') return 0.1;
  return -0.25;
}

export function preselectionChance(s: GameState, seatId: string) {
  const me = player(s);
  const seat = s.seats[seatId];
  const rival = s.people[seat.candidates[me.party] ?? ''];
  const party = s.parties[me.party];
  const align = alignment(ideologyOf(me.beliefs), party, me.faction) / 100;
  let score = outsidePreselBonus(s) * 2.5 + skill(s, 'networking') * 0.08 + skill(s, 'persuasion') * 0.05 + s.player.stats.partyLoyalty / 120 + align * 0.5 + s.player.stats.localPopularity / 150 + Math.min(10, s.player.pc) * 0.03;
  if (rival) score -= rival.quality * 0.07 + (rival.warmth < 0 ? 0.05 : 0);
  if (seat.holder === me.party && seat.memberId && !seat.retiring) score -= 0.9; // challenging a sitting member
  if (SEAT_BY_ID[seatId].state !== SEAT_BY_ID[me.seatId ?? seatId].state) score -= 0.15;
  return clamp(0.15 + score * 0.6, 0.03, 0.95);
}

export function listJobs(s: GameState): Job[] {
  const me = player(s);
  const jobs: Job[] = [];
  const party = me.party;
  const mp = isMP(s);
  const myCandidacy = me.seatId && s.seats[me.seatId].candidates[party] === me.id;
  if (s.phase !== 'term' && s.phase !== 'campaign') return [];
  // preselection
  if (!mp && party !== 'IND') {
    const seats = SEATS.filter((d) => {
      const st = s.seats[d.id];
      if (party === 'LNP' ? d.state !== 'QLD' : party === 'CLP' ? d.state !== 'NT' : ['LIB', 'NAT'].includes(party) && d.state === 'QLD') return false;
      return st.candidates[party] !== me.id && (st.holder !== party || st.retiring);
    })
      .map((d) => ({ d, o: seatOutcome(s, d.id, modelPrimaries(s, d.id)) }))
      .sort((a, b) => {
        const ma = a.o.tcp.find((x) => x.party === party)?.pct ?? 0;
        const mb = b.o.tcp.find((x) => x.party === party)?.pct ?? 0;
        return mb - ma;
      })
      .slice(0, 14);
    for (const { d, o } of seats) {
      const proj = o.tcp.find((x) => x.party === party);
      jobs.push({
        id: `presel-${d.id}`,
        kind: 'preselection',
        title: `Preselection: ${d.name} (${d.state})`,
        desc: `${s.seats[d.id].retiring && s.seats[d.id].holder === party ? 'An open seat: the sitting member is retiring. ' : ''}Projected for ${partyName(s, party)}: ${proj ? proj.pct.toFixed(1) + '% 2CP' : 'not in the final two'}.`,
        requirements: ['Party member', 'Branch votes (Networking, Loyalty, faction)'],
        chance: preselectionChance(s, d.id),
        cost: { hours: 10, pc: 3 },
        seatId: d.id,
        blocked: s.writsIssued ? 'Nominations have closed for this election' : s.primary && !s.primary.done && !nominationsOpen(s) ? 'Nominations have closed: the branches are voting' : undefined,
      });
    }
  }
  if (party === 'IND' && !mp && !myCandidacy) {
    jobs.push({ id: 'indNominate', kind: 'preselection', title: `Nominate as an independent for ${SEAT_BY_ID[me.seatId!].name}`, desc: 'Independents simply nominate.', requirements: [], chance: 1, cost: { hours: 4, pc: 0 }, seatId: me.seatId });
  }
  // portfolios
  if (mp && !isLeader(s) && ['ALP', 'LIB', 'LNP', 'NAT'].includes(party)) {
    const govt = inGovernment(s, party);
    const list = govt ? s.government.ministry : s.government.shadow;
    const leader = s.people[s.leaders[party === 'LNP' ? 'LIB' : party]];
    const warmth = leader?.warmth ?? 0;
    // a faction behind you: its convenor (you) bargains with the numbers
    const mine = myFaction(s);
    const backing = mine ? mine.share * 0.5 + (s.player.factionInfluence ?? 0) / 500 : (s.player.factionInfluence ?? 0) / 1000;
    for (const port of PORTFOLIOS) {
      const slot = list.find((m) => m.role === port);
      const holder = slot ? s.people[slot.personId] : undefined;
      if (holder?.isPlayer) continue;
      const base = 0.1 + backing + s.player.stats.partyLoyalty / 220 + s.player.stats.experience / 300 + warmth / 300 + skill(s, 'networking') * 0.02 + (holder ? -holder.quality * 0.03 : 0.2);
      const relevant = { Treasury: 'economics', Finance: 'economics', Health: 'empathy', 'Attorney-General': 'debate', Education: 'intelligence', Defence: 'management' }[port] as keyof GameState['player']['skills'] | undefined;
      jobs.push({
        id: `port-${port}`,
        kind: 'portfolio',
        title: `${govt ? 'Minister' : 'Shadow Minister'} for ${port}`,
        desc: holder ? `Currently held by ${fullName(holder)}. The leader would have to move them.` : 'Vacant.',
        requirements: ['Sitting member', 'Loyalty and experience', relevant ? `${relevant} helps` : 'Leader goodwill', mine ? `The ${mine.name} behind you` : 'A faction behind you helps'].filter(Boolean),
        chance: clamp(base + (relevant ? skill(s, relevant) * 0.02 : 0), 0.02, 0.9),
        cost: { hours: 4, pc: 4 },
        portfolio: port,
        blocked: me.portfolio ? 'Resign your current portfolio first (or wait for a reshuffle)' : undefined,
      });
    }
  }
  if (mp && !me.portfolio && !isLeader(s)) {
    jobs.push({ id: 'committee', kind: 'committee', title: 'Chair a parliamentary committee', desc: 'Lead an inquiry. Steady recognition and experience each week.', requirements: ['Sitting member', 'Government party'], chance: inGovernment(s, party) ? 0.75 : 0.15, cost: { hours: 3, pc: 2 }, blocked: s.flags.committee ? 'You already chair a committee' : undefined });
  }
  // leadership spill
  if (mp && !isLeader(s) && caucus(s, party).length >= 3) {
    const est = spillEstimate(s);
    jobs.push({
      id: 'spill',
      kind: 'spill',
      title: `Challenge for the ${partyName(s, party)} leadership`,
      desc: `Call a spill against ${fullName(s.people[s.leaders[party === 'LNP' ? 'LIB' : party]])}. Your numbers: about ${est.votes} of ${est.caucus} (need ${est.need}).`,
      requirements: ['Sitting member', `${s.flags.spillInvited ? 'Colleagues have urged you to run' : 'Ideally an invitation from colleagues'}`, '10 political capital', party === 'ALP' ? 'Labor rules: if the motion carries, a 3-week caucus campaign then a 3-week members ballot' : 'Spill motion and ballot on the day'],
      chance: est.chance,
      cost: { hours: 6, pc: 10 },
      blocked: s.leadershipContest ? 'A leadership contest is already under way' : undefined,
    });
  }
  if (myCandidacy && !mp) {
    jobs.push({ id: 'standAside', kind: 'standAside', title: `Stand aside as candidate for ${SEAT_BY_ID[me.seatId!].name}`, desc: 'Withdraw your candidacy so you can seek preselection elsewhere.', requirements: [], chance: 1, cost: { hours: 1, pc: 0 } });
  }
  if (me.portfolio && !isLeader(s)) {
    jobs.push({ id: 'resignPort', kind: 'standAside', title: `Resign as ${me.office}`, desc: 'Return to the back bench.', requirements: [], chance: 1, cost: { hours: 1, pc: 0 } });
  }
  // jobs outside politics while out of Parliament
  if (!mp) {
    const cur = s.player.outsideJob;
    if (cur) {
      const j = OUTSIDE_JOBS.find((x) => x.id === cur.id);
      jobs.push({ id: 'quitJob', kind: 'outside', title: `Quit your job: ${j?.title ?? 'outside job'}`, desc: `You have worked here since ${cur.since}. Quitting frees ${j?.hours ?? 0} hours a week.`, requirements: [], chance: 1, cost: { hours: 0, pc: 0 } });
    }
    for (const j of OUTSIDE_JOBS) {
      if (cur?.id === j.id) continue;
      const fx = [`$${j.income.toLocaleString()}/wk`, `${j.hours}h/wk`, j.pc ? `+${j.pc} PC/wk` : '', j.recognition ? 'recognition' : '', j.localPopularity ? 'local standing' : '', j.volunteers ? 'volunteers' : '', j.integrity ? 'integrity risk' : '', j.presel > 0.05 && (!j.preselParties || j.preselParties.includes(party)) ? 'strong for preselection' : ''].filter(Boolean).join(' · ');
      jobs.push({ id: `outside-${j.id}`, kind: 'outside', title: j.title, desc: `${j.desc} ${fx}.`, requirements: j.needs ? [`${j.needs.min}+ ${j.needs.skill}`] : [], chance: 1, cost: { hours: 0, pc: 0 }, blocked: j.needs && skill(s, j.needs.skill) < j.needs.min ? `Needs ${j.needs.min} ${j.needs.skill}` : cur ? 'Quit your current job first' : undefined });
    }
  }
  // the leader can stand down and back a successor
  if (isLeader(s) && !s.leadershipContest && caucus(s, party).length > 1) {
    jobs.push({ id: 'resignLeader', kind: 'resignLeader', title: inGovernment(s, party) && isPMNow(s) ? 'Resign as Prime Minister' : 'Resign the leadership', desc: 'Stand down, endorse a successor and help them through the leadership ballot. You stay on as acting leader until it is decided.', requirements: [], chance: 1, cost: { hours: 2, pc: 0 } });
  }
  jobs.push({ id: 'retire', kind: 'retire', title: 'Retire from politics', desc: s.protegeId ? `End your career. You can continue as your protégé, ${fullName(s.people[s.protegeId])}.` : 'End your career and see your legacy.', requirements: [], chance: 1, cost: { hours: 0, pc: 0 } });
  return jobs;
}

export function spillEstimate(s: GameState) {
  const me = player(s);
  const party = me.party;
  const leaderId = s.leaders[party === 'LNP' ? 'LIB' : party];
  const members = caucus(s, party).filter((p) => !p.isPlayer && p.id !== leaderId);
  const leaderApproval = inGovernment(s, party) ? s.national.pmApproval : party === 'ALP' || isCoalition(party) ? s.national.oppApproval : 45;
  let votes = 1;
  let expect = 0;
  for (const p of members) {
    const pr = spillProb(s, p, leaderApproval);
    expect += pr;
    if (pr > 0.5) votes++;
  }
  const total = members.length + 2;
  const need = Math.floor(total / 2) + 1;
  const mean = expect + 1;
  const sd = Math.sqrt(Math.max(1, members.length * 0.2));
  const z = (mean - need + 0.5) / sd;
  const chance = clamp(1 / (1 + Math.exp(-1.7 * z)), 0.01, 0.97);
  return { votes, caucus: total, need, chance };
}

export function spillProb(s: GameState, p: Person, leaderApproval: number) {
  const x = -0.9 + p.warmth / 60 + factionMatch(s, p) + (s.player.stats.popularity - leaderApproval) / 40 + skill(s, 'persuasion') * 0.05 + skill(s, 'darkArts') * 0.04 + (s.flags.spillInvited ? 0.35 : 0) + Math.min(20, s.player.pc) * 0.015 + ((s.player.factionInfluence ?? 10) - 15) * 0.006 + Number(s.flags.spillMomentum ?? 0) + (72 - (s.partyOrg?.[player(s).party]?.stability ?? 72)) / 120;
  return 1 / (1 + Math.exp(-2 * x));
}

export function applyJob(s: GameState, jobId: string): string {
  const job = listJobs(s).find((j) => j.id === jobId);
  if (!job) return 'That option is no longer available.';
  if (job.blocked) return job.blocked;
  if (s.player.hours < job.cost.hours) return 'Not enough hours left this week.';
  if (s.player.pc < job.cost.pc) return 'Not enough political capital.';
  s.player.hours -= job.cost.hours;
  s.player.pc -= job.cost.pc;
  return withRng(s, (rng) => runJob(s, rng, job));
}

function runJob(s: GameState, rng: Rng, job: Job): string {
  const me = player(s);
  const party = me.party;
  switch (job.kind) {
    case 'preselection':
      return openPreselection(s, rng, job.seatId!, party, me.id);
    case 'portfolio': {
      const port = job.portfolio!;
      if (!rng.chance(job.chance)) {
        s.player.stats.partyLoyalty -= 1;
        return `The leader thanked you for your interest in ${port} and gave it to someone else.`;
      }
      const govt = inGovernment(s, party);
      const list = govt ? s.government.ministry : s.government.shadow;
      let slot = list.find((m) => m.role === port);
      if (!slot) {
        slot = { role: port, personId: '' };
        list.push(slot);
      }
      const prev = s.people[slot.personId];
      if (prev) {
        prev.office = undefined;
        prev.portfolio = undefined;
        prev.warmth -= 25;
        prev.grievance = s.date;
        addHistory(prev, s.date, `Dropped from the front bench`);
      }
      slot.personId = me.id;
      me.portfolio = port;
      me.office = govt ? (port === 'Treasury' ? 'Treasurer' : `Minister for ${port}`) : port === 'Treasury' ? 'Shadow Treasurer' : `Shadow Minister for ${port}`;
      s.player.role = 'frontbencher';
      s.player.stats.recognition += 10;
      addHistory(me, s.date, `Appointed ${me.office}`);
      log(s, { kind: 'career', text: `${fullName(me)} appointed ${me.office}`, people: [me.id] });
      news(s, { outlet: 'The National Ledger', headline: `${fullName(me)} promoted to ${me.office}`, tone: 'good', about: [me.id] });
      return `Congratulations, ${me.office}.`;
    }
    case 'committee': {
      if (!rng.chance(job.chance)) return 'The committee chair went to a colleague.';
      s.flags.committee = true;
      addHistory(me, s.date, 'Appointed chair of a House standing committee');
      return 'You now chair a House standing committee. +1 Recognition and Experience each week.';
    }
    case 'spill':
      return runSpill(s, rng);
    case 'standAside': {
      if (job.id === 'resignPort') {
        for (const l of [s.government.ministry, s.government.shadow]) {
          const slot = l.find((m) => m.personId === me.id);
          if (slot) slot.personId = '';
        }
        addHistory(me, s.date, `Resigned as ${me.office}`);
        me.office = undefined;
        me.portfolio = undefined;
        s.player.role = 'backbencher';
        return 'You returned to the back bench.';
      }
      const seatId = me.seatId!;
      delete s.seats[seatId].candidates[party];
      import_generate(s, rng, seatId, party);
      s.player.role = 'member';
      return `You stood aside in ${SEAT_BY_ID[seatId].name}.`;
    }
    case 'retire':
      return retire(s);
    case 'outside':
      return job.id === 'quitJob' ? quitOutsideJob(s) : takeOutsideJob(s, job.id.replace('outside-', ''));
    case 'resignLeader':
      return resignLeadership(s, rng);
    default:
      if (job.id === 'indNominate') {
        s.seats[job.seatId!].candidates.IND = me.id;
        s.player.role = 'candidate';
        return 'You have nominated as an independent candidate.';
      }
      return '';
  }
}

import { generatePerson } from './people';
import { openPreselection } from './preselection';
export function import_generate(s: GameState, rng: Rng, seatId: string, party: string) {
  const c = generatePerson(s, rng, { party, kind: 'candidate', state: SEAT_BY_ID[seatId].state, year: new Date(s.date).getFullYear(), minAge: 28, maxAge: 60 });
  c.seatId = seatId;
  s.seats[seatId].candidates[party] = c.id;
  addHistory(c, s.date, `Preselected as ${partyName(s, party)} candidate for ${SEAT_BY_ID[seatId].name}`);
}

export function runSpill(s: GameState, rng: Rng): string {
  return playerSpill(s, rng);
}

export function retire(s: GameState): string {
  const me = player(s);
  me.retired = true;
  addHistory(me, s.date, 'Retired from politics');
  s.player.retiredAt = s.date;
  s.player.legacy = legacy(s);
  s.phase = 'retired';
  log(s, { kind: 'career', text: `${fullName(me)} retired from politics`, people: [me.id] });
  return 'You have retired.';
}

export function legacy(s: GameState) {
  const me = player(s);
  const out: string[] = [];
  const terms = me.history.filter((h) => /Elected|Re-elected|Won the/.test(h.text)).length;
  out.push(`${terms} election win${terms === 1 ? '' : 's'}`);
  const offices = [...new Set(me.history.filter((h) => /Appointed|leader|Prime Minister/.test(h.text)).map((h) => h.text))];
  out.push(...offices.slice(0, 6));
  const bills = s.bills.filter((b) => b.sponsorId === me.id && b.stage === 'assent').length;
  if (bills) out.push(`${bills} bill${bills > 1 ? 's' : ''} passed into law`);
  if (me.controversies.length) out.push(`${me.controversies.length} controversies`);
  out.push(`Final popularity ${Math.round(s.player.stats.popularity)}, integrity ${Math.round(s.player.stats.integrity)}`);
  return out;
}

/** Continue the game as the protégé after retiring. */
export function continueAsProtege(s: GameState) {
  const pid = s.protegeId ?? protegeIds(s)[0];
  if (!pid) return;
  const old = player(s);
  const p = s.people[pid];
  old.isPlayer = false;
  p.isPlayer = true;
  s.player.personId = p.id;
  s.player.skills = Object.fromEntries(Object.entries({ ...s.player.skills }).map(([k]) => [k, Math.max(1, Math.round((p.skills as Record<string, number>)[k] ?? 3))])) as GameState['player']['skills'];
  s.player.stats = { popularity: 20, localPopularity: 25, ruralPopularity: 10, recognition: 15, integrity: 60, discipline: 45, partyLoyalty: 55, experience: 5 };
  s.player.role = isMP(s) ? 'backbencher' : 'member';
  // the protégé inherits the old seat's candidacy
  if (old.seatId && s.seats[old.seatId].candidates[old.party] === old.id && p.party === old.party) {
    s.seats[old.seatId].candidates[old.party] = p.id;
    if (p.seatId && p.seatId !== old.seatId && s.seats[p.seatId].candidates[p.party] === p.id) delete s.seats[p.seatId].candidates[p.party];
    p.seatId = old.seatId;
    if (s.seats[old.seatId].memberId === old.id) s.seats[old.seatId].retiring = true;
  }
  s.proteges = protegeIds(s).filter((id) => id !== p.id);
  s.protegeId = s.proteges[0];
  s.phase = s.writsIssued ? 'campaign' : 'term';
  msg(s, { from: s.chiefOfStaffId, title: `You are now ${fullName(p)}`, body: `The torch has passed. ${fullName(old)} has retired and you carry on their work.`, kind: 'info' });
}

export { protegeIds };

/** The player's rank for mentoring: a leader can carry fifty protégés, a minister twenty-five,
 *  a faction leader or caucus convenor ten, a Member of Parliament five. */
function protegeRank(s: GameState): { n: number; why: string } {
  const me = player(s);
  if (isLeader(s)) return { n: 50, why: '50 as party leader' };
  const minister = (!!me.portfolio && inGovernment(s, me.party)) || s.player.role === 'minister';
  if (minister) return { n: 25, why: '25 as a minister' };
  const org = s.partyOrg?.[me.party];
  const facLead = !!org && (Object.values(org.factionLeaders ?? {}).includes(me.id) || Object.values(org.factionConvenors ?? {}).some((l) => l.includes(me.id)));
  if (facLead) return { n: 10, why: '10 as a faction leader and caucus convenor' };
  if (isMP(s)) return { n: 5, why: '5 as a Member of Parliament' };
  return { n: 2, why: '2 as a party member' };
}

/** How many protégés the player can take on: more as their career grows. */
export function protegeLimit(s: GameState) {
  const r = protegeRank(s);
  // a party member's experience earns a little more room before Parliament
  return r.n === 2 ? Math.min(4, 2 + Math.floor((s.player.stats.experience ?? 0) / 40)) : r.n;
}

/** Why the player's experience allows this many protégés, for the menu. */
export function protegeLimitReasons(s: GameState) {
  const r = protegeRank(s);
  const out = [r.why];
  const e = r.n === 2 ? Math.min(2, Math.floor((s.player.stats.experience ?? 0) / 40)) : 0;
  if (e) out.push(`+${e} for experience`);
  out.push('Up to 5 as an MP, 10 as a faction leader or convenor, 25 as a minister, 50 as leader');
  return out;
}

export function chooseProtege(s: GameState, personId: string) {
  const list = protegeIds(s);
  if (list.includes(personId)) return 'They are already your protégé.';
  if (list.length >= protegeLimit(s)) return `You can mentor ${protegeLimit(s)} protégé${protegeLimit(s) === 1 ? '' : 's'} at your level. Dismiss one first, or gain experience.`;
  s.proteges = [...list, personId];
  if (!s.protegeId || !list.includes(s.protegeId)) s.protegeId = personId;
  const p = s.people[personId];
  const me = player(s);
  p.warmth = clamp(Math.max(p.warmth, 50) + 15, -100, 100);
  addHistory(p, s.date, `Became a protégé of ${fullName(me)}`);
  const fac = s.parties[me.party]?.factions.find((f) => f.id === me.faction);
  let extra = '';
  if (fac && p.party === me.party && p.faction !== fac.id) {
    p.faction = fac.id;
    addHistory(p, s.date, `Joined the ${fac.name}`);
    extra = ` They have joined the ${fac.name}.`;
  }
  return `${fullName(p)} is now your protégé.${extra} Mentor them and sponsor them for preselection from the Protégé menu.`;
}

/** Recruit a young party member with no position yet and take them on as a protégé. */
/** Three young members to choose a protégé from. Looking again costs 1 political capital and sends the others home. */
export function refreshProtegePool(s: GameState, paid = true) {
  if (paid) {
    if (s.player.pc < 1) return 'You need 1 political capital to look again.';
    s.player.pc -= 1;
  }
  for (const id of s.protegePool ?? []) {
    const p = s.people[id];
    if (p && !protegeIds(s).includes(id)) p.retired = true;
  }
  const me = player(s);
  s.protegePool = withRng(s, (rng) =>
    [0, 1, 2].map(() => {
      const p = generatePerson(s, rng, { kind: 'candidate', party: me.party, year: new Date(s.date).getFullYear(), minAge: 22, maxAge: 32, quality: rng.range(3.5, 8) });
      p.faction = me.faction;
      return p.id;
    }),
  );
  return paid ? 'Three new young members are keen to meet you.' : '';
}
/** Recruit one of the young members on offer (2 political capital). */
export function recruitFromPool(s: GameState, personId: string) {
  const ids = protegeIds(s);
  if (ids.length >= protegeLimit(s)) return `You can mentor ${protegeLimit(s)} protégé${protegeLimit(s) === 1 ? '' : 's'} at your level.`;
  if (s.player.pc < 2) return 'You need 2 political capital to recruit a protégé.';
  if (!(s.protegePool ?? []).includes(personId)) return '';
  s.player.pc -= 2;
  s.protegePool = (s.protegePool ?? []).filter((x) => x !== personId);
  return chooseProtege(s, personId);
}

export function recruitProtege(s: GameState) {
  const ids = protegeIds(s);
  if (ids.length >= protegeLimit(s)) return `You can mentor ${protegeLimit(s)} protégé${protegeLimit(s) === 1 ? '' : 's'} at your level. Dismiss one first, or gain experience.`;
  if (s.player.pc < 2) return 'You need 2 political capital to recruit a protégé.';
  const me = player(s);
  const p = withRng(s, (rng) => generatePerson(s, rng, { kind: 'candidate', party: me.party, year: new Date(s.date).getFullYear(), minAge: 22, maxAge: 32, quality: rng.range(4, 7.5) }));
  p.faction = me.faction;
  s.player.pc -= 2;
  return chooseProtege(s, p.id);
}

/** The protégé who will carry on your career when you retire. */
export function setHeir(s: GameState, personId: string) {
  if (!protegeIds(s).includes(personId)) return '';
  s.protegeId = personId;
  return `${fullName(s.people[personId])} will carry on your work when you retire.`;
}

/** What a protégé holds now: a seat, a candidacy, or nothing. */
export function protegePosition(s: GameState, p: Person) {
  if (p.seatId && s.seats[p.seatId]?.memberId === p.id) return { has: true, text: `Member for ${SEAT_BY_ID[p.seatId].name}` };
  if (p.office && p.kind === 'politician') return { has: true, text: p.office };
  if (p.seatId && s.seats[p.seatId]?.candidates[p.party] === p.id) return { has: true, text: `Candidate for ${SEAT_BY_ID[p.seatId].name}`, candidate: true };
  return { has: false, text: 'None' };
}

/** Let a protégé go. One with no seat or candidacy leaves politics altogether. */
export function dismissProtege(s: GameState, personId: string) {
  const p = s.people[personId];
  if (!p) return '';
  s.proteges = protegeIds(s).filter((id) => id !== personId);
  if (s.protegeId === personId) s.protegeId = s.proteges[0];
  p.warmth = clamp(p.warmth - 25, -100, 100);
  const pos = protegePosition(s, p);
  addHistory(p, s.date, `Ceased to be a protégé of ${fullName(player(s))}`);
  if (!pos.has) {
    p.retired = true;
    addHistory(p, s.date, 'Left politics');
    return `${fullName(p)} is no longer your protégé. With no seat or candidacy, they have left politics.`;
  }
  return `${fullName(p)} is no longer your protégé. They keep their position (${pos.text}).`;
}

export function protegeCandidates(s: GameState) {
  const me = player(s);
  return Object.values(s.people).filter((p) => p.party === me.party && !p.isPlayer && p.alive && !p.retired && (p.kind === 'candidate' || p.kind === 'staffer' || p.kind === 'politician') && new Date(s.date).getFullYear() - p.born < 40);
}
