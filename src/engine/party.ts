// Party organisation: office bearers, membership, money and factions, plus the
// party-level moves a player can make (factions, defection, breakaway, resignation).
import { JUR } from './jur';
import { SEATS, SEAT_BY_ID } from './model';
import { generatePerson, fullName, addHistory } from './people';
import { msg, news, log, player, partyName, clamp, isMP, isLeader, inGovernment, money, pressure } from './helpers';
import { callByElection } from './byelection';
import { import_generate } from './career';
import { ideologyOf } from './ideology';
import { DIRECTIONS, ISSUE_NAME, defaultIssues, directionOf, launchEstimate, likelyFollowers, naturalTpp, seatAffinity, startPolling, suggestedOrder, type NewPartyPlan } from './newParty';
import { eligibleSeats, runCandidatesIn } from './realign';
import { isCoalition, blocOf } from '../data/parties';
import type { GameState, PartyOrg, Person } from './types';
import type { Rng } from './rng';

const MEMBERS: Record<string, number> = { ALP: 55000, LIB: 45000, LNP: 30000, NAT: 22000, CLP: 1500, GRN: 15000, ONP: 9000, KAP: 3000, CA: 1200, OTH: 2500 };
const FUNDS: Record<string, number> = { ALP: 14.4e6, LIB: 12.5e6, LNP: 5.5e6, NAT: 3.8e6, CLP: 0.4e6, GRN: 3.1e6, ONP: 2.6e6, KAP: 0.5e6, CA: 0.3e6, OTH: 0.6e6 };
const FEE: Record<string, number> = { ALP: 5, LIB: 8, LNP: 8, NAT: 6, CLP: 5, GRN: 4, ONP: 6, KAP: 5, CA: 4, OTH: 4 };

export const OFFICER_ROLES = ['Party Leader', 'Deputy Leader', 'Party President', 'Chief Whip', 'National Secretary'] as const;

/** Members of the party room (House members) for a party; LNP sits with the Liberals. */
export function caucusOf(s: GameState, party: string): Person[] {
  const set = party === 'LIB' || party === 'LNP' ? ['LIB', 'LNP'] : [party];
  return SEATS.map((d) => s.seats[d.id])
    .filter((x) => set.includes(x.holder))
    .filter((x) => !x.vacant)
    .map((x) => s.people[x.memberId])
    .filter((p) => p && p.alive && !p.retired);
}

/** Senators who sit in a party's room (LNP senators sit with the Liberals). */
export function senatorsIn(s: GameState, party: string): Person[] {
  // one house, no senators (and no need to look through every candidate on every list)
  if (JUR.unicameral) return [];
  const set = party === 'LIB' || party === 'LNP' ? ['LIB', 'LNP'] : [party];
  return Object.values(s.people).filter((p) => p.senate && p.alive && !p.retired && set.includes(p.party));
}

/**
 * Faction strength follows the party room: each faction's share is mostly the share of MPs and
 * senators who belong to it, plus its standing in the branches. Re-run whenever someone is elected,
 * joins or leaves a faction, defects or retires.
 */
export function syncFactionShares(s: GameState) {
  for (const party of Object.values(s.parties)) {
    if (!party.factions?.length || party.id === 'IND') continue;
    if (party.id === 'LNP') {
      // the LNP's two wings: members for city and suburban seats sit with the Liberals, members for
      // regional and rural seats with the Nationals; the wings' strength is simply who was elected
      const ids = party.factions.map((f) => f.id);
      if (!ids.includes('liberal') || !ids.includes('national')) continue;
      const lnp = Object.values(s.people).filter((p) => p.party === 'LNP' && p.alive && !p.retired);
      for (const p of lnp) {
        const d = p.seatId ? SEAT_BY_ID[p.seatId] : undefined;
        if (d) p.faction = d.cls === 'rural' || d.cls === 'provincial' ? 'national' : 'liberal';
        else if (p.faction !== 'liberal' && p.faction !== 'national') p.faction = p.id.charCodeAt(p.id.length - 1) % 2 ? 'national' : 'liberal';
      }
      const sitting = lnp.filter((p) => p.seatId || p.senate);
      const lib = sitting.filter((p) => p.faction === 'liberal').length;
      const share = sitting.length ? lib / sitting.length : 0.5;
      for (const f of party.factions) f.share = Math.round((f.id === 'liberal' ? share : 1 - share) * 1000) / 1000;
      continue;
    }
    const room = partyRoomOf(s, party.id);
    for (const f of party.factions) if (f.base === undefined) f.base = f.share;
    const baseSum = party.factions.reduce((a, f) => a + (f.base ?? 0), 0) || 1;
    const n = room.length;
    const w = n >= 3 ? 0.75 : n > 0 ? 0.4 : 0;
    const raw = party.factions.map((f) => {
      const inRoom = n ? room.filter((p) => p.faction === f.id).length / n : 0;
      return w * inRoom + (1 - w) * ((f.base ?? 0) / baseSum);
    });
    const sum = raw.reduce((a, x) => a + x, 0) || 1;
    party.factions.forEach((f, i) => (f.share = Math.round((raw[i] / sum) * 1000) / 1000));
  }
}

/** The whole party room or caucus: members of the House and senators. Leadership ballots are held here. */
export function partyRoomOf(s: GameState, party: string): Person[] {
  return [...caucusOf(s, party), ...senatorsIn(s, party)];
}

/** Make sure every party has an organisation (also upgrades older saves). */
export function ensurePartyOrg(s: GameState, rng: Rng) {
  s.partyOrg = s.partyOrg ?? {};
  const year = new Date(s.date).getFullYear();
  for (const p of Object.values(s.parties)) {
    if (p.id === 'IND') continue;
    if (s.partyOrg[p.id]) continue;
    const org: PartyOrg = {
      members: MEMBERS[p.id] ?? 150,
      fee: FEE[p.id] ?? 5,
      funds: FUNDS[p.id] ?? 25000,
      officers: [],
      factionLeaders: {},
    };
    const cauc = caucusOf(s, p.id).filter((m) => !m.isPlayer);
    const president = generatePerson(s, rng, { kind: 'staffer', party: p.id, year, minAge: 45, maxAge: 72, occupation: 'Party President', quality: rng.range(5, 8) });
    president.office = `National President of the ${p.name}`;
    const secretary = generatePerson(s, rng, { kind: 'staffer', party: p.id, year, minAge: 32, maxAge: 58, occupation: 'Party official', quality: rng.range(5, 9) });
    secretary.office = `${isCoalition(p.id) ? 'Federal Director' : 'National Secretary'} of the ${p.name}`;
    const leaderId = s.leaders[p.id] ?? s.leaders[p.id === 'LNP' ? 'LIB' : p.id];
    const whip = cauc.filter((m) => m.id !== leaderId && !m.portfolio).sort((a, b) => b.quality - a.quality)[0];
    if (whip && !whip.office) whip.office = 'Chief Whip';
    org.officers = [
      { role: 'Party President', personId: president.id },
      { role: 'Chief Whip', personId: whip?.id ?? '' },
      { role: isCoalition(p.id) ? 'Federal Director' : 'National Secretary', personId: secretary.id },
    ];
    for (const f of p.factions) {
      const lead = cauc.filter((m) => m.faction === f.id).sort((a, b) => b.quality + b.ambition - (a.quality + a.ambition))[0];
      if (lead) org.factionLeaders[f.id] = lead.id;
    }
    s.partyOrg[p.id] = org;
  }
  // factions' organisational convenors (party officials and union figures)
  for (const p of Object.values(s.parties)) {
    const org = s.partyOrg[p.id];
    if (!org || !p.factions.length) continue;
    org.factionConvenors = org.factionConvenors ?? {};
    for (const f of p.factions) {
      if (org.factionConvenors[f.id]?.length) continue;
      const n = p.factions.length > 2 && rng.chance(0.6) ? 2 : 1;
      const ids: string[] = [];
      for (let i = 0; i < n; i++) {
        const c = generatePerson(s, rng, { kind: i === 0 && p.id === 'ALP' && f.id !== 'unaligned' ? 'unionist' : 'staffer', party: p.id, faction: f.id, year, minAge: 34, maxAge: 66, occupation: i === 0 && p.id === 'ALP' ? 'Union official' : 'Party official', quality: rng.range(5, 8) });
        c.office = `National Convenor of the ${f.name}`;
        ids.push(c.id);
      }
      org.factionConvenors[f.id] = ids;
      if (!org.factionLeaders[f.id]) {
        const lead = caucusOf(s, p.id).filter((m) => !m.isPlayer && m.faction === f.id).sort((a, b) => b.quality - a.quality)[0];
        if (lead) org.factionLeaders[f.id] = lead.id;
      }
    }
  }
  if (s.player.factionInfluence === undefined) {
    const role = s.player.role;
    s.player.factionInfluence = role === 'leader' ? 60 : role === 'frontbencher' ? 30 : role === 'backbencher' ? 18 : 8;
  }
}

export function partyPeople(s: GameState, party: string) {
  return Object.values(s.people).filter((p) => p.party === party && p.alive && !p.retired && (p.kind === 'politician' || p.kind === 'candidate' || p.kind === 'staffer'));
}

export function monthlyIncome(s: GameState, party: string) {
  const o = s.partyOrg?.[party];
  if (!o) return 0;
  const seats = SEATS.filter((d) => s.seats[d.id].holder === party).length;
  return o.members * o.fee + o.funds * 0.012 + seats * 6000;
}

export function partyWeekly(s: GameState, rng: Rng) {
  if (!s.partyOrg) return;
  for (const [id, o] of Object.entries(s.partyOrg)) {
    const income = monthlyIncome(s, id) / 4.33;
    const spend = s.phase === 'campaign' ? o.funds * 0.06 : income * rng.range(0.7, 1.0);
    o.funds = Math.max(0, o.funds + income - spend);
    o.members = Math.max(50, Math.round(o.members * (1 + rng.normal(0, 0.002))));
    // unity slowly recovers; a divided party bleeds votes
    o.stability = clamp((o.stability ?? 72) + (72 - (o.stability ?? 72)) * 0.06 + rng.normal(0, 0.6), 0, 100);
    if ((o.stability ?? 72) < 60) {
      const b = blocOf(id, s.parties);
      pressure(s, b, ((o.stability ?? 72) - 60) * 0.004, 'Party disunity');
    }
  }
  s.flags.spillMomentum = Math.max(0, Number(s.flags.spillMomentum ?? 0) * 0.92);
  // faction leaders earn political capital
  const me = player(s);
  // a party leader who still runs a faction (older saves) hands it on
  if (isLeader(s) && Object.values(s.partyOrg[me.party]?.factionLeaders ?? {}).includes(me.id)) replaceConvenor(s, rng, me.party, me);
  if (me.faction && s.partyOrg[me.party]?.factionLeaders[me.faction] === me.id && s.week % 2 === 0) s.player.pc += 1;
}

export function factionMembers(s: GameState, party: string, faction: string) {
  return partyPeople(s, party).filter((p) => p.faction === faction);
}

// ---------------------------------------------------------------- party-room moves
export function factionGathering(s: GameState, rng: Rng) {
  const me = player(s);
  const fac = s.parties[me.party]?.factions.find((f) => f.id === me.faction);
  if (!fac) return 'You are not in a faction. Join one under Manage Factions.';
  const gain = rng.int(4, 8) + Math.round(s.player.skills.networking * 0.6 + s.player.skills.persuasion * 0.3);
  s.player.factionInfluence = clamp((s.player.factionInfluence ?? 10) + gain, 0, 100);
  for (const p of factionMembers(s, me.party, fac.id).slice(0, 30)) p.warmth = clamp(p.warmth + rng.int(1, 4), -100, 100);
  return `${rng.int(25, 140)} ${fac.name} members came to your gathering. Faction influence +${gain} (now ${s.player.factionInfluence}).`;
}

export function challengeFactionLeader(s: GameState, rng: Rng) {
  const me = player(s);
  const org = s.partyOrg?.[me.party];
  const fac = s.parties[me.party]?.factions.find((f) => f.id === me.faction);
  if (!org || !fac) return 'You are not in a faction.';
  const leader = s.people[org.factionLeaders[fac.id] ?? ''];
  const inf = s.player.factionInfluence ?? 10;
  const chance = clamp(0.15 + (inf - 40) / 80 - (leader ? (leader.quality - 5) * 0.04 : -0.3) + s.player.skills.persuasion * 0.02, 0.03, 0.95);
  if (rng.chance(chance)) {
    org.factionLeaders[fac.id] = me.id;
    s.player.factionInfluence = clamp(inf + 20, 0, 100);
    s.player.pc += 5;
    if (leader) {
      leader.warmth = clamp(leader.warmth - 35, -100, 100);
      addHistory(leader, s.date, `Lost the convenorship of the ${fac.name} to ${fullName(me)}`);
    }
    addHistory(me, s.date, `Became convenor of the ${fac.name}`);
    log(s, { kind: 'career', text: `${fullName(me)} took over the ${fac.name} of the ${partyName(s, me.party)}`, people: [me.id] });
    msg(s, { from: s.chiefOfStaffId, title: `You lead the ${fac.name}`, body: `The faction backed you over ${leader ? fullName(leader) : 'the old guard'}. As convenor you earn political capital every fortnight and your faction's votes count in any spill.`, kind: 'info', popup: true });
    return `You won the faction vote and now lead the ${fac.name}.`;
  }
  s.player.factionInfluence = clamp(inf - 15, 0, 100);
  if (leader) leader.warmth = clamp(leader.warmth - 40, -100, 100);
  return `The faction stuck with ${leader ? fullName(leader) : 'its convenor'}. Your influence fell to ${s.player.factionInfluence}.`;
}

export function joinFaction(s: GameState, factionId: string) {
  const me = player(s);
  const party = s.parties[me.party];
  const f = party?.factions.find((x) => x.id === factionId);
  if (!f) return 'No such faction.';
  if (me.faction === factionId) return `You are already in the ${f.name}.`;
  const old = party.factions.find((x) => x.id === me.faction);
  if (old) for (const p of factionMembers(s, me.party, old.id)) p.warmth = clamp(p.warmth - 12, -100, 100);
  if (s.partyOrg?.[me.party]?.factionLeaders[me.faction] === me.id) delete s.partyOrg[me.party].factionLeaders[me.faction];
  me.faction = factionId;
  s.player.factionInfluence = 6;
  addHistory(me, s.date, `Joined the ${f.name}${old ? ` after leaving the ${old.name}` : ''}`);
  return `You joined the ${f.name}.${old ? ` Your old ${old.name} colleagues are not impressed.` : ''}`;
}

export function createFaction(s: GameState, name: string) {
  const me = player(s);
  const party = s.parties[me.party];
  if (!party || me.party === 'IND') return 'Independents have no factions.';
  const clean = name.trim().slice(0, 40) || 'New Faction';
  const id = 'f' + s.idCounter++;
  const ideo = ideologyOf(me.beliefs);
  party.factions.push({ id, name: clean, econ: ideo.econ, social: ideo.social, share: 0.03 });
  me.faction = id;
  s.partyOrg = s.partyOrg ?? {};
  if (s.partyOrg[me.party]) s.partyOrg[me.party].factionLeaders[id] = me.id;
  s.player.factionInfluence = 30;
  addHistory(me, s.date, `Founded the ${clean} faction of the ${party.name}`);
  log(s, { kind: 'career', text: `${fullName(me)} founded a new faction, the ${clean}`, people: [me.id] });
  return `You founded the ${clean}. It is small, but it is yours.`;
}

// ---------------------------------------------------------------- leaving
export function dropFrontbench(s: GameState, me: Person) {
  for (const l of [s.government.ministry, s.government.shadow]) {
    const slot = l.find((m) => m.personId === me.id);
    if (slot) slot.personId = '';
  }
  me.portfolio = undefined;
  me.office = undefined;
  if (s.partyOrg?.[me.party]?.factionLeaders[me.faction] === me.id) delete s.partyOrg[me.party].factionLeaders[me.faction];
}

/** The player switches party label in their seat; the incumbent's personal vote follows them. */
function moveSeat(s: GameState, rng: Rng, me: Person, to: string) {
  const from = me.party;
  const seatId = me.seatId;
  me.party = to;
  // going independent: the personal vote is drawn from the old party's base instead of a flat bonus
  if (to === 'IND' && from !== 'IND') me.formerParty = from;
  else if (to !== 'IND') me.formerParty = undefined;
  me.faction = s.parties[to]?.factions[0]?.id ?? '';
  if (!seatId) return;
  const seat = s.seats[seatId];
  if (seat.candidates[from] === me.id) {
    delete seat.candidates[from];
    if (from !== 'IND') import_generate(s, rng, seatId, from);
  }
  const existing = s.people[seat.candidates[to] ?? ''];
  if (existing && !existing.isPlayer) {
    existing.retired = true;
    addHistory(existing, s.date, `Stood aside in ${SEAT_BY_ID[seatId].name} for ${fullName(me)}`);
  }
  seat.candidates[to] = me.id;
  if (to !== 'IND') seat.localSwing[to] = (seat.localSwing[to] ?? 0) + (isMP(s, me) ? 5 : 2);
  if (seat.memberId === me.id) seat.holder = to;
}

export function defect(s: GameState, rng: Rng, to: string) {
  const me = player(s);
  const target = s.parties[to];
  if (!target || to === me.party) return 'Choose another party.';
  if (isLeader(s)) return 'Resign the leadership before you change parties.';
  const ideo = ideologyOf(me.beliefs);
  const dist = Math.hypot(ideo.econ - target.econ, ideo.social - target.social);
  const accept = clamp(0.95 - dist * 0.07 + s.player.stats.recognition / 300, 0.05, 0.95);
  if (!rng.chance(accept)) return `${target.name} turned you down. Your views are too far from theirs.`;
  const from = me.party;
  const wasMP = isMP(s, me);
  dropFrontbench(s, me);
  for (const p of Object.values(s.people)) if (p.party === from && !p.isPlayer) p.warmth = clamp(p.warmth - 30, -100, 100);
  moveSeat(s, rng, me, to);
  s.player.factionInfluence = 5;
  s.player.stats.partyLoyalty = 10;
  s.player.stats.recognition += 8;
  addHistory(me, s.date, `Defected from the ${partyName(s, from)} to the ${target.name}`);
  log(s, { kind: 'career', text: `${fullName(me)} defected from ${partyName(s, from)} to ${partyName(s, to)}`, people: [me.id] });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(me)} quits ${partyName(s, from)} to join ${target.short}`, tone: 'neutral', about: [me.id] });
  if (wasMP && me.seatId) {
    const seatId = me.seatId;
    s.seats[seatId].candidates[to] = me.id;
    callByElection(s, rng, seatId, `${fullName(me)} has resigned the seat of ${SEAT_BY_ID[seatId].name} after defecting from the ${partyName(s, from)} to ${target.short}, and will recontest it.`, { keepCandidate: true });
    s.player.role = s.seats[seatId].vacant ? 'candidate' : 'backbencher';
    return `You joined ${target.short} and resigned your seat to recontest it at a by-election.`;
  }
  if (s.player.role === 'frontbencher') s.player.role = 'backbencher';
  msg(s, { from: s.chiefOfStaffId, title: `Welcome to ${target.short}`, body: `You are now a member of the ${target.name}.${me.seatId && s.seats[me.seatId].candidates[to] === me.id ? ` You will contest ${SEAT_BY_ID[me.seatId].name} for them.` : ''}`, kind: 'info', popup: true });
  return `You joined the ${target.name}.`;
}

export function leaveParty(s: GameState, rng: Rng) {
  const me = player(s);
  if (me.party === 'IND') return 'You are already an independent.';
  if (isLeader(s)) return 'Resign the leadership before you leave the party.';
  const from = me.party;
  dropFrontbench(s, me);
  for (const p of Object.values(s.people)) if (p.party === from && !p.isPlayer) p.warmth = clamp(p.warmth - 20, -100, 100);
  moveSeat(s, rng, me, 'IND');
  me.faction = '';
  if (isMP(s, me)) s.player.role = 'backbencher';
  else if (me.seatId && s.seats[me.seatId].candidates.IND === me.id) s.player.role = 'candidate';
  addHistory(me, s.date, `Resigned from the ${partyName(s, from)} to sit as an independent`);
  log(s, { kind: 'career', text: `${fullName(me)} quit the ${partyName(s, from)} to become an independent`, people: [me.id] });
  news(s, { outlet: 'The National Ledger', headline: `${fullName(me)} quits ${partyName(s, from)}, will sit as an independent`, tone: 'neutral', about: [me.id] });
  msg(s, { from: s.chiefOfStaffId, title: 'You are an independent', body: `You have left the ${partyName(s, from)}. No whip, no party money, no faction. Your local vote is now everything.`, kind: 'info', popup: true });
  return `You left the ${partyName(s, from)}.`;
}

export function resignSeat(s: GameState, rng: Rng) {
  const me = player(s);
  if (!isMP(s, me) || !me.seatId) return 'You do not hold a seat.';
  if (isLeader(s) && inGovernment(s, me.party)) return 'A sitting Prime Minister cannot simply resign their seat. Resign the leadership first.';
  const seatId = me.seatId;
  const name = SEAT_BY_ID[seatId].name;
  dropFrontbench(s, me);
  if (s.seats[seatId].candidates[me.party] === me.id) delete s.seats[seatId].candidates[me.party];
  callByElection(s, rng, seatId, `${fullName(me)} has resigned as Member for ${name}.`);
  me.retired = false;
  s.player.role = 'member';
  addHistory(me, s.date, `Resigned as Member for ${name}`);
  return `You resigned your seat. A by-election will be held in ${name}.`;
}

export function formBreakaway(s: GameState, rng: Rng, name: string, short: string, color: string, planIn?: Partial<NewPartyPlan>) {
  const me = player(s);
  if (me.party === 'IND') return 'You need a party to break away from.';
  if (isLeader(s)) return 'You lead the party already.';
  const from = me.party;
  const id = 'BRK' + s.idCounter++;
  const ideo = ideologyOf(me.beliefs);
  const dir = directionOf(planIn?.direction) ?? DIRECTIONS.reduce((best, d) => (Math.abs(d.econ - ideo.econ) + Math.abs(d.social - ideo.social) < Math.abs(best.econ - ideo.econ) + Math.abs(best.social - ideo.social) ? d : best));
  const plan: NewPartyPlan = {
    name,
    short,
    color,
    direction: dir.id,
    econ: planIn?.econ ?? ideo.econ,
    social: planIn?.social ?? ideo.social,
    flagship: planIn?.flagship ?? Object.entries(dir.issues).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([k]) => k),
    issues: planIn?.issues ?? defaultIssues(dir),
    prefOrder: planIn?.prefOrder ?? [],
    slogan: planIn?.slogan,
    slate: planIn?.slate ?? 'followers',
    mmpBloc: planIn?.mmpBloc,
    targetN: planIn?.targetN,
  };
  const year = new Date(s.date).getFullYear();
  const pName = plan.name.trim().slice(0, 48) || 'New Party';
  s.parties[id] = {
    id,
    name: pName,
    short: plan.short.trim().slice(0, 18) || 'New',
    ...((planIn?.abbr ?? '').replace(/[^A-Za-z]/g, '').length >= 2 ? { abbr: (planIn?.abbr ?? '').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3) } : {}),
    color: plan.color,
    bloc: 'other',
    founded: year,
    econ: plan.econ,
    social: plan.social,
    factions: [{ id: 'founders', name: 'Founders', econ: plan.econ, social: plan.social, share: 1 }],
    custom: true,
    blurb: `A ${dir.name.toLowerCase()} breakaway from the ${partyName(s, from)}, founded by ${fullName(me)} in ${year}${plan.flagship.length ? `, campaigning on ${plan.flagship.map((i) => ISSUE_NAME(i).toLowerCase()).join(' and ')}` : ''}.`,
    issues: { ...(s.parties[from]?.issues ?? {}), ...plan.issues },
    origin: from,
    direction: dir.id,
    flagship: plan.flagship,
    slogan: plan.slogan?.trim() || undefined,
  };
  const party = s.parties[id];
  if (JUR.mmp || JUR.nordic) party.mmpBloc = plan.mmpBloc ?? (plan.econ < -1 ? 'left' : plan.econ > 1 ? 'right' : 'none');
  party.prefOrder = plan.prefOrder.length ? plan.prefOrder.filter((p) => p !== id) : suggestedOrder(s, party, id);
  party.prefTpp = naturalTpp(s, plan.econ, plan.social, from, party.prefOrder);
  s.partyOrg = s.partyOrg ?? {};
  s.partyOrg[id] = { members: rng.int(200, 900) + Math.round(s.player.stats.recognition * 8), fee: 4, funds: 20000, officers: [], factionLeaders: { founders: me.id } };
  dropFrontbench(s, me);
  // colleagues who like you and share the new party's outlook may follow
  const followers = likelyFollowers(s, plan)
    .filter((x) => rng.chance(x.chance))
    .slice(0, 8)
    .map((x) => x.p);
  for (const p of followers) {
    p.party = id;
    p.faction = 'founders';
    p.office = undefined;
    p.portfolio = undefined;
    if (p.seatId) {
      const seat = s.seats[p.seatId];
      if (seat.memberId === p.id) seat.holder = id;
      if (seat.candidates[from] === p.id) {
        delete seat.candidates[from];
        import_generate(s, rng, p.seatId, from);
      }
      seat.candidates[id] = p.id;
      seat.localSwing[id] = (seat.localSwing[id] ?? 0) + 4;
    }
    if (p.senate) for (const st of Object.values(s.senate)) if (st[from] && p.senate.state && st === s.senate[p.senate.state]) {
      st[from] -= 1;
      st[id] = (st[id] ?? 0) + 1;
    }
    addHistory(p, s.date, `Joined ${fullName(me)} in the new ${pName}`);
  }
  for (const p of Object.values(s.people)) if (p.party === from && !p.isPlayer) p.warmth = clamp(p.warmth - 25, -100, 100);
  moveSeat(s, rng, me, id);
  me.faction = 'founders';
  s.leaders[id] = me.id;
  s.leaderHistory[id] = [{ personId: me.id, from: s.date }];
  me.office = `Leader of the ${pName}`;
  s.player.role = 'leader';
  s.player.factionInfluence = 80;
  s.player.stats.recognition += 15;
  // the pollsters add the party to their questionnaires at once
  const est = launchEstimate(s, plan, from, followers.length);
  startPolling(s, id, est.vote, est.take);
  // the first candidates
  let slateNote = '';
  if (plan.slate !== 'followers') {
    const pool = eligibleSeats(s, id)
      .filter((d) => !s.seats[d.id].candidates[id])
      .sort((x, y) => seatAffinity(s, id, y) - seatAffinity(s, id, x));
    const n = plan.slate === 'max' ? pool.length : Math.max(0, plan.targetN ?? 10);
    if (n > 0) slateNote = ' ' + runCandidatesIn(s, rng, pool.slice(0, n).map((d) => d.id), n >= pool.length ? 'nationally' : `${Math.min(n, pool.length)} target seats`);
  }
  addHistory(me, s.date, `Founded the ${pName}, splitting from the ${partyName(s, from)}`);
  log(s, { kind: 'career', text: `${fullName(me)} split from ${partyName(s, from)} to found the ${pName}${followers.length ? ` with ${followers.length} colleague${followers.length > 1 ? 's' : ''}` : ''}`, people: [me.id, ...followers.map((f) => f.id)] });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Split: ${fullName(me)} launches the ${pName}${party.slogan ? `: "${party.slogan}"` : ''}`, tone: 'neutral', about: [me.id] });
  news(s, { outlet: 'The National Ledger', headline: `First poll: ${party.short} on ${est.vote.toFixed(1)}% as voters size up the new party`, tone: 'neutral', about: [me.id] });
  const top = party.prefOrder.slice(0, 3).map((p) => s.parties[p]?.short ?? p);
  const lean = party.prefTpp >= 55 ? `Labor (about ${Math.round(party.prefTpp)}% of preferences)` : party.prefTpp <= 45 ? `the Coalition (about ${Math.round(100 - party.prefTpp)}% of preferences)` : 'both majors almost evenly';
  msg(s, {
    from: s.chiefOfStaffId,
    title: `The ${pName} is born`,
    body: JUR.mmp
      ? `You walked out of ${partyName(s, from)}${followers.length ? ` and ${followers.map(fullName).join(', ')} came with you` : ' alone'}. The first polls have the ${party.short} on about ${est.vote.toFixed(1)}% of the party vote: ${est.vote >= 5 ? 'over the 5% threshold, for now' : `${(5 - est.vote).toFixed(1)} points under the 5% threshold, so an electorate win is your way in`}. You will sit ${party.mmpBloc === 'left' ? 'with the Left' : party.mmpBloc === 'right' ? 'with the Right' : 'unaligned, free to deal with either side'} when it comes to forming a government. You have ${money(s.partyOrg[id].funds)} in the bank.${slateNote}`
      : `You walked out of the ${partyName(s, from)}${followers.length ? ` and ${followers.map(fullName).join(', ')} came with you` : ' alone'}. The first polls have the ${party.short} on about ${est.vote.toFixed(1)}%. Your how-to-vote card puts ${top.join(', then ')} first; on current numbers your voters' preferences will favour ${lean}. You have ${money(s.partyOrg[id].funds)} in the bank.${slateNote}`,
    kind: 'info',
    popup: true,
  });
  return `You founded the ${pName}.`;
}

export function recruitPolitician(s: GameState, rng: Rng) {
  const me = player(s);
  const party = me.party;
  // the weakest candidate in a seat the party could win
  const seats = SEATS.filter((d) => {
    const c = s.people[s.seats[d.id].candidates[party] ?? ''];
    return c && !c.isPlayer && s.seats[d.id].memberId !== c.id;
  })
    .map((d) => ({ d, c: s.people[s.seats[d.id].candidates[party]] }))
    .sort((a, b) => a.c.quality - b.c.quality);
  const pick = seats[0];
  if (!pick) return 'Every seat already has a sitting member or a strong candidate.';
  const r = generatePerson(s, rng, { party, faction: me.faction, kind: 'candidate', state: pick.d.state, year: new Date(s.date).getFullYear(), minAge: 27, maxAge: 52, quality: rng.range(6, 9) });
  r.seatId = pick.d.id;
  r.warmth = 55;
  pick.c.retired = true;
  addHistory(pick.c, s.date, `Replaced as candidate for ${pick.d.name}`);
  s.seats[pick.d.id].candidates[party] = r.id;
  addHistory(r, s.date, `Recruited by ${fullName(me)} to run for ${pick.d.name}`);
  s.player.factionInfluence = clamp((s.player.factionInfluence ?? 10) + 3, 0, 100);
  return `You talked ${fullName(r)} (${r.occupation.toLowerCase()}) into running for ${pick.d.name}. They owe you one.`;
}

/**
 * A party leader cannot also be a faction's parliamentary convenor. When a convenor becomes
 * leader, the faction picks a successor: the obvious choice if there is one, otherwise a
 * contested ballot of the faction's MPs (the player stands if they are in it).
 */
export function replaceConvenor(s: GameState, rng: Rng, party: string, leader: Person) {
  const org = s.partyOrg?.[party] ?? s.partyOrg?.[party === 'LNP' ? 'LIB' : party];
  if (!org) return;
  for (const [facId, id] of Object.entries(org.factionLeaders)) {
    if (id !== leader.id) continue;
    const fac = s.parties[party]?.factions.find((f) => f.id === facId) ?? s.parties[leader.party]?.factions.find((f) => f.id === facId);
    const name = fac?.name ?? 'faction';
    const pool = factionMembers(s, leader.party, facId).filter((p) => p.id !== leader.id && p.alive && !p.retired && isMP(s, p));
    delete org.factionLeaders[facId];
    if (!pool.length) continue;
    const me = player(s);
    const score = (p: Person) => (p.isPlayer ? 3 + (s.player.factionInfluence ?? 10) / 10 + s.player.skills.networking * 0.3 : p.quality + p.ambition * 0.4) + rng.range(0, 2);
    const ranked = pool.map((p) => ({ p, v: score(p) })).sort((a, b) => b.v - a.v);
    const [a, b] = ranked;
    let winner = a.p;
    let how = 'unopposed';
    if (b && b.v > a.v - 1.5) {
      // a contest: the faction's MPs vote
      const total = pool.length + 1;
      const share = Math.max(0.15, Math.min(0.85, 0.5 + (a.v - b.v) / 12 + rng.normal(0, 0.08)));
      const va = Math.round(total * share);
      winner = rng.chance(share) ? a.p : b.p;
      const loser = winner === a.p ? b.p : a.p;
      const wv = winner === a.p ? va : total - va;
      how = `in a contested ballot of the ${name}, ${Math.max(wv, total - wv)} votes to ${Math.min(wv, total - wv)} over ${fullName(loser)}`;
      addHistory(loser, s.date, `Lost the ballot for convenor of the ${name} to ${fullName(winner)}`);
    }
    org.factionLeaders[facId] = winner.id;
    addHistory(winner, s.date, `Became parliamentary convenor of the ${name} ${how}`);
    addHistory(leader, s.date, `Stood down as convenor of the ${name} on becoming party leader`);
    log(s, { kind: 'career', text: `${fullName(winner)} became convenor of the ${name} of the ${partyName(s, party)} ${how}`, people: [winner.id, leader.id] });
    if (me.party === leader.party || me.party === party)
      msg(s, {
        from: s.chiefOfStaffId,
        title: winner.isPlayer ? `You are now convenor of the ${name}` : `New ${name} convenor: ${fullName(winner)}`,
        body: `${leader.isPlayer ? 'As party leader you can no longer run a faction' : `${fullName(leader)} has given up the convenorship on becoming leader`}. ${winner.isPlayer ? 'The faction chose you' : `${fullName(winner)} takes over`} ${how}.`,
        kind: 'info',
        popup: winner.isPlayer || leader.isPlayer,
      });
  }
}

/**
 * Put the player's own money into the party: head office's funds pay for candidates, campaigns
 * and advertising. Big gifts buy goodwill in head office and the party room (and are disclosed).
 */
export function donateToParty(s: GameState, amount: number, why: 'party' | 'candidates' = 'party'): string {
  const me = player(s);
  const org = s.partyOrg?.[me.party];
  if (!org || me.party === 'IND') return 'Independents have no party to give to.';
  const amt = Math.max(0, Math.min(Math.round(amount), s.player.money));
  if (amt < 1000) return 'You do not have that much to give.';
  s.player.money -= amt;
  org.funds += amt;
  const big = amt >= 50000;
  s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty + Math.min(8, amt / 20000), 0, 100);
  s.player.pc += Math.floor(amt / 40000);
  addHistory(me, s.date, `Gave ${money(amt)} of their own money to the ${partyName(s, me.party)}${why === 'candidates' ? ' for its candidates' : ''}`);
  if (big) news(s, { outlet: 'The National Ledger', headline: `${fullName(me)} gives ${money(amt)} of their own money to the ${partyName(s, me.party)}`, tone: 'neutral', about: [me.id] });
  return `You gave ${money(amt)} to the ${partyName(s, me.party)}${why === 'candidates' ? ' to fund candidates' : ''}. Head office now has ${money(org.funds)}${why === 'candidates' ? `, enough for about ${Math.floor(org.funds / 3000)} candidate campaigns` : ''}.${big ? ' The donation will be on the public register.' : ''}`;
}
