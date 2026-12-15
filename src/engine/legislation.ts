import { checkSpeaker } from './speaker';
import { votersReactToLaw } from './voterTypes';
import { aiReview, applyReview, objectionsTo, reactToBill } from './budgetPolitics';
import { SYSTEM_VALUES } from '../data/policies';
import { scheduleReform, systemOf } from './electoral';
import { destabEvent } from './destab';
import { needsCaucus, caucusBind } from './caucus';
import { taxBacklash } from './taxBacklash';
// Legislation: costed bills, party whips, amendments, crossbench deals, monthly
// divisions in the House, the Senate, and Royal Assent.
//
// A bill is introduced, debated for a week, goes to committee for two weeks and is
// voted on in the divisions at the end of the month. The House votes once; if it
// passes, the Senate votes; if that passes, the Governor-General gives Royal Assent
// and the bill becomes law, feeding its effects into the economy.
import { POLICY_AREAS, GROUPS, CATEGORIES, IN_FORCE, PENDING, REPEAL, areaOf, aiProvisions, changedMeasures, costBill, leaves, packageId, setInForce, type PolicyArea } from '../data/policies';
import { CATALOGUE } from '../data/catalogue';
import { DEPARTMENTS } from '../data/australia';
import { addCommitment, checkIntroduced, checkVote, commitmentsWeekly, crossbenchAsk } from './commitments';
import { CONCESSIONS } from './election';
import { SEATS, SEAT_BY_ID, heldSeat, lastFederal } from './model';
import { ideologyOf } from './ideology';
import { addHistory, fullName, newId } from './people';
import { blocOf, isCoalition } from '../data/parties';
import { clamp, inGovernment, inParliament, isLeader, isMP, isPM, isSenator, log, msg, news, partyName, player, practise, pressure, skill } from './helpers';
import type { Amendment, Bill, DivisionResult, GameState, Person, WhipCase, WhipRebel, WhipRoom } from './types';
import { Rng } from './rng';
import { floorCrossers } from './defections';
import { startSupplyCrisis } from './supply';
import { JUR } from './jur';
import { pack } from '../data/statePack';

export const STAGES = [
  { id: 'introduced', label: 'Introduced' },
  { id: 'debate', label: 'Debate' },
  { id: 'committee', label: 'Committee' },
  { id: 'house', label: 'House vote' },
  { id: 'senate', label: 'Senate' },
  { id: 'assent', label: 'Royal Assent' },
] as const;

export const active = (b: Bill) => !['assent', 'defeated', 'lapsed'].includes(b.stage);
const weeksBetween = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / (7 * 864e5);

// ---------------------------------------------------------------- positions
/** How well a set of views (econ/social on −10..10) fits a bill's lean. 1 = perfect fit. */
export function fit(econ: number, social: number, lean: { econ: number; social: number }) {
  return 1 - (Math.abs(econ / 10 - lean.econ) * 0.75 + Math.abs(social / 10 - lean.social) * 0.25);
}

function popularity(b: Bill) {
  const g = b.effect?.groups ?? {};
  return GROUPS.reduce((a, x) => a + (g[x.id] ?? 0) * x.weight, 0);
}

/**
 * How much a bill moves policy towards someone's views (econ/social on −10..10). Positive means
 * the bill moves things their way from the status quo, negative means away.
 */
export function utility(econ: number, social: number, lean: { econ: number; social: number }) {
  const E = econ / 10;
  const S = social / 10;
  return Math.abs(E) - Math.abs(E - lean.econ) + 0.5 * (Math.abs(S) - Math.abs(S - lean.social));
}

/** Opposition and minor parties weigh a bill on what it does, its popularity and who is sponsoring it. */
function partyScore(s: GameState, party: string, b: Bill) {
  const p = s.parties[party];
  if (!p || !b.effect) return 0.5;
  let sc = 0.5 + utility(p.econ, p.social, b.effect.lean) + popularity(b) * 0.03;
  const govBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  const myBloc = blocOf(party, s.parties);
  const billBloc = blocOf(b.party, s.parties);
  const oppMajor = (party === 'ALP' && govBloc === 'COAL') || (isCoalition(party) && govBloc === 'ALP');
  if (b.government && oppMajor) sc -= 0.12;
  // parties rarely hand a win to a rival
  if (myBloc !== billBloc) sc -= 0.04;
  if (myBloc === govBloc && !b.government && billBloc !== govBloc) sc -= 0.08;
  if (p.econ > 2 && (b.effect.annual ?? 0) < -8) sc -= 0.1; // fiscal hawks
  if (b.track === 'inquiry') sc += 0.04; // consultation wins friends
  sc += b.momentum ?? 0;
  // electoral reform: every party votes its seat count
  const sys = reformOf(b);
  if (sys !== undefined) sc += systemInterest(s, party, sys);
  return sc;
}

/**
 * How much a change of electoral system suits a party: proportional systems give small parties
 * seats in line with their vote and cost the big two their bonus; first past the post does the
 * reverse. Preferential voting sits between (it helps parties whose voters' preferences flow home).
 */
/** The electoral system a bill legislates for, if it is (or includes) an electoral reform. */
function reformOf(b: Bill): number | undefined {
  if (!b.area?.includes('electoralSystem') || !b.provisions) return undefined;
  return b.provisions.system ?? b.provisions['electoralSystem.system'];
}

function systemInterest(s: GameState, party: string, to: number) {
  const now = SYSTEM_VALUES.indexOf(systemOf());
  if (to === now) return -0.3;
  const total = SEATS.length || 1;
  const held = SEATS.filter((d) => s.seats[d.id]?.holder === party || (party === 'LIB' && ['LNP', 'NAT', 'CLP'].includes(s.seats[d.id]?.holder))).length;
  const big = held / total > 0.25 || party === 'ALP' || isCoalition(party);
  const prop = (v: number) => (v === 2 || v === 3 ? 1 : v === 1 ? -1 : 0);
  const shift = prop(to) - prop(now);
  return big ? -shift * 0.35 : shift * 0.45;
}

/** The whip's position for a party on a bill. */
export function whipFor(s: GameState, party: string, b: Bill): 'aye' | 'no' | 'free' {
  if (b.deals?.[party]) return 'aye';
  // a coalition partner whose objection was ignored may not come along
  const pr = (b.rebels ?? []).find((r) => r.partner && r.party === party);
  if (pr) return b.budget ? (pr.strength >= 3 ? 'free' : 'aye') : pr.strength >= 3 ? 'no' : pr.strength >= 2 ? 'free' : 'aye';
  // a coalition votes as a bloc: its partners back the government's bills
  const govParties = [...(s.government.bloc === 'labor' ? ['ALP'] : ['LIB', 'LNP', 'NAT', 'CLP']), ...(s.government.partners ?? [])];
  if (b.government && govParties.includes(party)) return 'aye';
  // and the partners' own bills are the government's business too
  if (govParties.includes(party) && govParties.includes(b.party) && !b.playerBill) return 'aye';
  // the major parties rarely block supply: they fight the Budget with amendments instead. A hostile
  // opposition facing a deeply unpopular government in a bicameral parliament sometimes tries it.
  if (b.budget && (party === 'ALP' || isCoalition(party))) {
    const opposition = !govParties.includes(party);
    const me = player(s);
    const playerLeads = isLeader(s) && (me.party === party || (isCoalition(me.party) && isCoalition(party)));
    if (opposition && !playerLeads && !JUR.unicameral && !JUR.mmp && s.national.pmApproval < 33 && voteRoll(b.id + '|block') < 0.3) return 'no';
    return 'aye';
  }
  if (party === b.party || (isCoalition(party) && isCoalition(b.party))) {
    if (!b.playerBill || b.government) return 'aye';
    // a private member's bill from one of our own: the whip decides
    const me = player(s);
    const sc = partyScore(s, party, b) + s.player.stats.partyLoyalty / 250 + (s.player.factionInfluence ?? 10) / 250 - 0.12 + (me.warmth ?? 0) * 0;
    return sc > 0.62 ? 'aye' : sc > 0.48 ? 'free' : 'no';
  }
  if (party === 'IND') return 'free';
  const sc = partyScore(s, party, b);
  return sc > 0.58 ? 'aye' : sc < 0.42 ? 'no' : sc > 0.5 ? 'aye' : 'no';
}

export function computeWhips(s: GameState, b: Bill) {
  const parties = new Set<string>(Object.keys(s.parties));
  b.whips = Object.fromEntries([...parties].map((p) => [p, whipFor(s, p, b)]));
}

/** An individual member's own view (free votes, independents). */
function personalAye(s: GameState, p: Person, b: Bill) {
  if (!b.effect) return true;
  const i = ideologyOf(p.beliefs);
  const party = s.parties[p.party];
  const econ = party && p.party !== 'IND' ? (i.econ + party.econ) / 2 : i.econ;
  const social = party && p.party !== 'IND' ? (i.social + party.social) / 2 : i.social;
  return 0.5 + utility(econ, social, b.effect.lean) + popularity(b) * 0.03 + (b.momentum ?? 0) + (b.deals?.[p.id] ? 1 : 0) > 0.52;
}

/** What the player's own beliefs say about a bill. */
export function beliefsLean(s: GameState, b: Bill): 'Aye' | 'No' {
  const me = player(s);
  const i = ideologyOf(me.beliefs);
  return b.effect && utility(i.econ, i.social, b.effect.lean) > 0 ? 'Aye' : 'No';
}

// ---------------------------------------------------------------- creating bills
/** An American bill is an Act "of" its year; elsewhere the year follows the bill's name. */
function usTitle(base: string, year: number) {
  if (!JUR.presidential) return `${base} ${year}`;
  const stem = base.replace(/\s+(Legislation )?(Amendment )?Bill$/, '').replace(/\s+Act$/, '');
  return `${stem} Act of ${year}`;
}
export function makeBill(s: GameState, area: PolicyArea, provisions: Record<string, number>, sponsor: Person, opts: { title?: string; government: boolean; playerBill?: boolean }): Bill {
  const c = costBill(area, provisions);
  const b: Bill = {
    id: newId(s, 'bill'),
    title: usTitle(opts.title?.trim() || area.title(provisions), new Date(s.date).getFullYear()),
    sponsorId: sponsor.id,
    party: sponsor.party,
    issue: area.issue,
    stage: 'introduced',
    introduced: s.date,
    purpose: c.effect.goal,
    cost: Math.round(-c.total * 1000),
    history: [{ date: s.date, text: `Introduced by ${fullName(sponsor)} and read a first time` }],
    playerBill: opts.playerBill,
    area: area.id,
    provisions: { ...provisions },
    costing: { years: c.years, total: c.total, balancePct: c.balancePct, debtBn: c.debtBn },
    effect: c.effect,
    government: opts.government,
    deals: {},
    amendments: [],
  };
  computeWhips(s, b);
  s.bills.unshift(b);
  // new taxes: an immediate hit in the polls for the side that brings them in
  if (opts.government || opts.playerBill) taxBacklash(s, b);
  return b;
}

export function recost(s: GameState, b: Bill) {
  const area = areaOf(b.area);
  if (!area || !b.provisions) return;
  const c = costBill(area, b.provisions);
  b.costing = { years: c.years, total: c.total, balancePct: c.balancePct, debtBn: c.debtBn };
  b.effect = c.effect;
  b.purpose = c.effect.goal;
  b.cost = Math.round(-c.total * 1000);
  computeWhips(s, b);
}

/** Political capital a bill costs to bring forward: more measures, more work. */
export function billCapital(areaId: string, provisions: Record<string, number>) {
  const n = leaves(areaId, provisions).reduce((a, l) => a + changedMeasures(l.area, l.prov).length, 0);
  return Math.min(12, 2 + n);
}

export type BillRoute = 'own' | 'minister' | 'crossbench' | 'promise';
export type BillTrack = 'standard' | 'fast' | 'inquiry';

/** Which ministry role looks after a policy area. */
function ministerFor(s: GameState, area: PolicyArea) {
  const lead = leaves(area.id, {})[0]?.area ?? area;
  const dept = DEPARTMENTS.find((d) => d.areas.includes(lead.id) || d.cats.includes(lead.category ?? ''));
  const role = dept?.role ?? 'Treasury';
  const m = s.government.ministry.find((x) => x.role === role && x.personId && !s.people[x.personId]?.isPlayer) ?? s.government.ministry.find((x) => x.personId && !s.people[x.personId]?.isPlayer);
  return m ? s.people[m.personId] : undefined;
}

/** Routes the player can use for a bill right now, with why a route is closed. */
export function billRoutes(s: GameState): { id: BillRoute; name: string; desc: string; why: string | null }[] {
  const me = player(s);
  const mp = isMP(s);
  const gov = inGovernment(s, me.party);
  const minister = gov && (!!me.portfolio || isLeader(s));
  const term = s.phase === 'term';
  return [
    { id: 'own', name: minister ? 'Introduce it as government legislation' : "Introduce it as a private member's bill", desc: minister ? 'Government business: your side votes Aye.' : 'Your party whip decides how colleagues vote.', why: !mp && !inParliament(s) ? 'Only members of Parliament can introduce bills' : !term ? 'Parliament is not sitting during the campaign' : null },
    { id: 'minister', name: 'Ask the minister to adopt it', desc: 'If the minister agrees it becomes government legislation, with you as its champion.', why: !gov ? 'Your party is not in government' : minister ? 'You are already a minister' : !term ? 'Parliament is not sitting' : me.party === 'IND' ? 'Independents have no minister to ask' : null },
    { id: 'crossbench', name: 'Ask a crossbencher to sponsor it', desc: 'An independent or minor party member introduces it; they will vote for it.', why: !term ? 'Parliament is not sitting' : null },
    { id: 'promise', name: 'Make it a policy promise', desc: 'Announce it as your commitment. Wins votes with the people it helps.', why: null },
  ];
}

/** The player brings forward a bill drafted in the bill builder. */
export function introducePlayerBill(s: GameState, areaId: string, provisions: Record<string, number>, title?: string, opts: { route?: BillRoute; track?: BillTrack; rng?: Rng; review?: Record<string, 'compromise' | 'override' | 'ignore'> } = {}): string {
  const me = player(s);
  const area = areaOf(areaId);
  const route = opts.route ?? 'own';
  const track = opts.track ?? 'standard';
  if (!area) return 'Choose at least one policy.';
  const routeInfo = billRoutes(s).find((r) => r.id === route)!;
  if (routeInfo.why) return routeInfo.why + '.';
  const pcCost = route === 'promise' ? 2 : billCapital(areaId, provisions) + (route === 'minister' ? 2 : 0);
  const hours = route === 'promise' ? 3 : 8;
  if (s.player.hours < hours || s.player.energy < 10 || s.player.pc < pcCost) return `This takes ${hours} hours, 10 energy and ${pcCost} political capital.`;
  if (route === 'own' && s.bills.filter((b) => b.playerBill && active(b)).length >= 3) return 'You already have three bills before the House.';
  const rnd = () => (opts.rng ? opts.rng.next() : Math.random());
  s.player.hours -= hours;
  s.player.energy -= 10;
  s.player.pc -= pcCost;
  practise(s, 'intelligence');
  practise(s, 'economics');
  const government = inGovernment(s, me.party) && (!!me.portfolio || isLeader(s));
  const fastOk = track !== 'fast' || government || route === 'minister';
  const useTrack: BillTrack = fastOk ? track : 'standard';

  if (route === 'promise') {
    const preview = costBill(area, provisions);
    const pop = GROUPS.reduce((a, x) => a + (preview.effect.groups[x.id] ?? 0) * x.weight, 0);
    s.player.promises.push(`${title?.trim() || area.title(provisions)}: ${preview.effect.goal.toLowerCase()}`);
    s.player.stats.recognition += 2;
    pressure(s, blocOf(me.party, s.parties), clamp(pop * 0.03, -0.15, 0.15), 'Your bills');
    news(s, { outlet: 'The National Ledger', headline: `${fullName(me)} promises ${(title?.trim() || area.title(provisions)).replace(/ Bill$/, '').toLowerCase()}`, tone: pop >= 0 ? 'good' : 'neutral', about: [me.id] });
    addHistory(me, s.date, `Promised the ${title?.trim() || area.title(provisions)}`);
    return `Promise announced. ${pop >= 0 ? 'It went down well with the people it helps.' : 'It is divisive.'} You will be expected to deliver it.`;
  }

  if (route === 'minister') {
    const minister = ministerFor(s, area);
    if (!minister) return 'There is no minister to take it on.';
    const preview = costBill(area, provisions);
    const fitParty = s.parties[me.party] ? 0.5 + utility(s.parties[me.party].econ, s.parties[me.party].social, preview.effect.lean) : 0.5;
    const chance = clamp(0.15 + fitParty * 0.35 + skill(s, 'persuasion') * 0.03 + s.player.stats.partyLoyalty / 300 + (s.player.factionInfluence ?? 10) / 300 + minister.warmth / 400 - Math.max(0, -preview.effect.annual - 5) * 0.02, 0.05, 0.9);
    practise(s, 'persuasion');
    if (rnd() > chance) {
      minister.warmth = clamp(minister.warmth - 3, -100, 100);
      return `${fullName(minister)} thanked you for the proposal but will not take it to Cabinet${-preview.effect.annual > 5 ? ': it is too expensive' : ''}. Try trimming it, finding savings or winning the party room first.`;
    }
    const b = makeBill(s, area, provisions, minister, { title, government: true });
    b.champion = me.id;
    b.track = useTrack;
    if (opts.review) applyReview(s, b, objectionsTo(s, areaId, provisions), opts.review);
    computeWhips(s, b);
    s.player.stats.recognition += 4;
    s.player.factionInfluence = (s.player.factionInfluence ?? 10) + 2;
    addHistory(me, s.date, `Persuaded ${fullName(minister)} to adopt the ${b.title}`);
    log(s, { kind: 'bill', text: `${fullName(minister)} introduced the ${b.title}, championed by ${fullName(me)}`, people: [minister.id, me.id] });
    news(s, { outlet: 'The National Ledger', headline: `Government adopts ${fullName(me)}'s ${b.title.replace(/ \d{4}$/, '')}`, tone: 'good', about: [me.id, minister.id] });
    checkIntroduced(s, b);
    return `${fullName(minister)} has adopted it. The ${b.title} is now government legislation.`;
  }

  if (route === 'crossbench') {
    const preview = costBill(area, provisions);
    const cands = houseMembers(s)
      .map(({ seat }) => s.people[seat.memberId])
      .filter((p) => p && !p.isPlayer && !['ALP', 'LIB', 'LNP', 'NAT', 'CLP'].includes(p.party))
      .map((p) => {
        const i = ideologyOf(p.beliefs);
        return { p, f: 0.5 + utility(i.econ, i.social, preview.effect.lean) + p.warmth / 300 };
      })
      .sort((a, b) => b.f - a.f);
    const pick = cands[0];
    if (!pick || rnd() > clamp(pick.f + skill(s, 'persuasion') * 0.03 - 0.2, 0.05, 0.9)) {
      return pick ? `${fullName(pick.p)} will not put their name to it. Find a policy closer to their views, or build the relationship first.` : 'There is no crossbench in the House to approach.';
    }
    const b = makeBill(s, area, provisions, pick.p, { title, government: false });
    b.champion = me.id;
    b.track = useTrack === 'fast' ? 'standard' : useTrack;
    (b.deals = b.deals ?? {})[pick.p.party === 'IND' ? pick.p.id : pick.p.party] = true;
    computeWhips(s, b);
    pick.p.warmth = clamp(pick.p.warmth + 6, -100, 100);
    addHistory(me, s.date, `Worked with ${fullName(pick.p)} on the ${b.title}`);
    log(s, { kind: 'bill', text: `${fullName(pick.p)} introduced the ${b.title}`, people: [pick.p.id] });
    checkIntroduced(s, b);
    return `${fullName(pick.p)} has introduced the ${b.title} as a private member's bill.`;
  }

  const b = makeBill(s, area, provisions, me, { title, government, playerBill: true });
  b.track = useTrack;
  if (government && opts.review) applyReview(s, b, objectionsTo(s, areaId, provisions), opts.review);
  computeWhips(s, b);
  addHistory(me, s.date, `Introduced the ${b.title}`);
  log(s, { kind: 'bill', text: `${fullName(me)} introduced the ${b.title}`, people: [me.id] });
  checkIntroduced(s, b);
  const whip = b.whips?.[me.party];
  msg(s, {
    from: s.chiefOfStaffId,
    title: `The whip on your ${government ? 'government' : "private member's"} bill`,
    body: government
      ? `The ${b.title} is government business: the government parties will vote Aye. ${useTrack === 'fast' ? 'It is being fast-tracked straight to a vote.' : 'It goes to the divisions after debate and committee.'}`
      : `The ${partyName(s, me.party)} whip has set the party's position on your bill: ${whip === 'aye' ? 'colleagues will vote Aye' : whip === 'free' ? 'a free vote' : 'the party will vote No'}. ${whip !== 'aye' ? 'You will need support from other parties, or to amend the bill.' : ''}`,
    kind: 'info',
  });
  return `${b.title} introduced. ${useTrack === 'fast' ? 'It is fast-tracked to the next divisions.' : useTrack === 'inquiry' ? 'A committee inquiry will hear from experts first; the vote is in about six weeks.' : 'It will be debated, go to committee and be voted on at the end of the month.'}`;
}

// ---------------------------------------------------------------- amendments and deals
export function proposeAmendment(s: GameState, billId: string, provision: string, to: number): string {
  const b = s.bills.find((x) => x.id === billId);
  const me = player(s);
  if (!b || !active(b) || !b.provisions) return 'That bill cannot be amended.';
  if (!isMP(s)) return 'Only members can move amendments.';
  if (b.budget && !inGovernment(s, me.party)) return 'The Budget is the government\'s: the opposition and crossbench vote on it but cannot rewrite it.';
  if (!['introduced', 'debate', 'committee'].includes(b.stage)) return 'Too late to amend this bill.';
  if (s.player.hours < 3 || s.player.pc < 2) return 'An amendment takes 3 hours and 2 political capital.';
  if (b.provisions[provision] === to) return 'That is what the bill already says.';
  s.player.hours -= 3;
  s.player.pc -= 2;
  const a: Amendment = { id: newId(s, 'amd'), by: me.id, party: me.party, provision, from: b.provisions[provision], to, status: 'pending' };
  (b.amendments = b.amendments ?? []).push(a);
  b.history.push({ date: s.date, text: `${fullName(me)} moved an amendment` });
  return 'Your amendment has been circulated. It will be voted on before the bill in the end-of-month divisions.';
}

/** Trade a concession with a crossbench member, minor party or Senate bloc for their vote. */
export function negotiateBillDeal(s: GameState, rng: Rng, billId: string, unit: string, concessionId: string): string {
  const b = s.bills.find((x) => x.id === billId);
  if (b && concessionId === 'legislation') {
    if (!active(b)) return 'Nothing to negotiate.';
    if (b.deals?.[unit]) return 'You already have a deal with them on this bill.';
    const ask = crossbenchAsk(s, unit);
    if (!ask) return 'They have nothing to ask for.';
    const rep = s.parties[unit] ? Object.values(s.people).find((p) => p.party === unit && p.kind === 'politician') : s.people[unit];
    const sc = (s.parties[unit] ? partyScore(s, unit, b) : rep ? Number(personalAye(s, rep, b)) * 0.6 : 0.4) + 0.3 + skill(s, 'persuasion') * 0.02;
    practise(s, 'persuasion');
    if (!rng.chance(clamp(sc, 0.05, 0.95))) return `${ask.fromName} heard you out but will not trade their vote on the ${b.title}, even for their own legislation.`;
    addCommitment(s, ask, 0);
    (b.deals = b.deals ?? {})[unit] = true;
    computeWhips(s, b);
    b.history.push({ date: s.date, text: `Deal struck with ${ask.fromName}` });
    return `Deal done: ${ask.fromName} will vote for the ${b.title}. In return you have promised to ${ask.text.charAt(0).toLowerCase()}${ask.text.slice(1)} within six months.`;
  }
  const c = CONCESSIONS.find((x) => x.id === concessionId);
  if (!b || !c || !active(b)) return 'Nothing to negotiate.';
  if (s.player.pc < c.pc) return 'Not enough political capital.';
  if (b.deals?.[unit]) return 'You already have a deal with them on this bill.';
  s.player.pc -= c.pc;
  const rep = s.parties[unit] ? Object.values(s.people).find((p) => p.party === unit && p.kind === 'politician') : s.people[unit];
  const appeal = rep ? c.appeal(rep) : 1;
  const sc = (s.parties[unit] ? partyScore(s, unit, b) : rep ? Number(personalAye(s, rep, b)) * 0.6 : 0.4) + appeal * 0.12 + skill(s, 'persuasion') * 0.02;
  practise(s, 'persuasion');
  const name = s.parties[unit]?.name ?? fullName(s.people[unit]);
  if (!rng.chance(clamp(sc, 0.05, 0.95))) return `${name} took the concession under advisement but will not commit to the ${b.title}.`;
  (b.deals = b.deals ?? {})[unit] = true;
  s.player.promises.push(`${c.name} (for votes on the ${b.title})`);
  computeWhips(s, b);
  b.history.push({ date: s.date, text: `Deal struck with ${name}` });
  return `Deal done: ${name} will vote for the ${b.title} in exchange for ${c.name.toLowerCase()}.`;
}

// ---------------------------------------------------------------- the weekly process
export function legislationWeekly(s: GameState, rng: Rng, prevDate: string) {
  checkSpeaker(s);
  // campaigns prorogue Parliament: unfinished bills lapse
  if (s.phase === 'campaign') {
    for (const b of s.bills) if (active(b)) {
      b.stage = 'lapsed';
      b.history.push({ date: s.date, text: 'Lapsed when Parliament was prorogued for the election' });
    }
    return;
  }
  if (s.phase !== 'term') return;
  commitmentsWeekly(s);
  for (const b of s.bills) {
    if (!active(b) || !b.area) continue;
    // the party's caucus signs off its legislation before it goes any further
    if (b.stage === 'introduced' && !b.caucus && needsCaucus(s, b)) {
      b.caucus = { status: 'pending' };
      b.history.push({ date: s.date, text: 'Awaiting the approval of the party room' });
    }
    if (b.caucus?.status === 'pending') continue;
    const w = weeksBetween(b.introduced, s.date);
    if (b.track === 'fast' && b.stage !== 'committee') {
      b.stage = 'committee';
      b.history.push({ date: s.date, text: 'Fast-tracked: debate guillotined and sent to a vote' });
      if (b.government && !b.budget) aiAmendment(s, rng, b, { opposition: true });
    } else if (b.stage === 'introduced' && w >= 1) {
      b.stage = 'debate';
      b.history.push({ date: s.date, text: 'Second reading debate' });
    } else if (b.stage === 'debate' && w >= 2) {
      b.stage = 'committee';
      b.history.push({ date: s.date, text: b.track === 'inquiry' ? 'Referred to a committee inquiry' : 'Referred to committee' });
      aiAmendment(s, rng, b);
      if (b.government) aiAmendment(s, rng, b, { opposition: true });
      if (b.track === 'inquiry') aiAmendment(s, rng, b);
    }
  }
  const monthEnded = new Date(prevDate).getUTCMonth() !== new Date(s.date).getUTCMonth();
  if (!monthEnded) return;
  aiBills(s, rng);
  const due = s.bills.filter((b) => b.area && b.stage === 'committee' && (b.track !== 'inquiry' || weeksBetween(b.introduced, s.date) >= 6));
  if (!due.length) return;
  for (const b of due) computeWhips(s, b);
  s.divisions = { date: s.date, billIds: due.map((b) => b.id) };
  if (!inParliament(s)) resolveDivisions(s, rng, {});
}

function aiBills(s: GameState, rng: Rng) {
  const me = player(s);
  const pmIsPlayer = s.government.pmId === me.id;
  const govParty = s.government.bloc === 'labor' ? 'ALP' : 'LIB';
  // the government works through its agenda: one bill in each policy area per term
  if (s.parties[govParty] && rng.chance(pmIsPlayer ? 0.3 : 0.55)) governmentAgendaBill(s, rng, govParty);
  // oppositions and minor parties mostly amend; private members' bills are rare
  const tries: [string, number][] = [
    [s.government.bloc === 'labor' ? 'LIB' : 'ALP', 0.06],
    ['GRN', 0.1],
    ['ONP', 0.04],
  ];
  for (const [party, chance] of tries) {
    if (!s.parties[party] || !rng.chance(chance)) continue;
    const p = s.parties[party];
    // changing the electoral system is left to the player: no private member's bill rewrites it at random
    const eligible = POLICY_AREAS.filter((a) => a.id !== 'electoralSystem');
    const pool = eligible.filter((a) => (a.kind === 'catalogue' ? rng.chance(0.75) : rng.chance(0.35)));
    const areas = [...(pool.length ? pool : eligible)].sort((a, b) => (p.issues[b.issue] ?? 0) + rng.next() * 1.2 - ((p.issues[a.issue] ?? 0) + rng.next() * 1.2));
    const area = areas[0];
    const mps = SEATS.map((d) => s.seats[d.id]).filter((x) => (party === 'LIB' ? ['LIB', 'LNP'] : [party]).includes(x.holder) && !x.vacant).map((x) => s.people[x.memberId]).filter((x) => x && !x.isPlayer);
    const sponsor = mps[rng.int(0, Math.max(0, mps.length - 1))];
    if (!sponsor) continue;
    const b = makeBill(s, area, aiProvisions(area, p.econ, () => rng.normal(0, 1), p.social), sponsor, { government: false });
    b.track = rng.chance(0.15) ? 'inquiry' : 'standard';
    log(s, { kind: 'bill', text: `${fullName(sponsor)} introduced the ${b.title}`, people: [sponsor.id] });
  }
}

const termStart = (s: GameState) => lastFederal(s)?.date ?? s.startDate;
const AGENDA_TITLE: Record<string, string> = {
  Tax: 'Treasury Laws Amendment',
  'Social Services': 'Social Services Legislation Amendment',
  Health: 'Health Legislation Amendment',
  Education: 'Education Legislation Amendment',
  Housing: 'Housing Legislation Amendment',
  'Employment and Workplace': 'Fair Work Legislation Amendment',
  'Economy and Industry': 'Industry and Competition Legislation Amendment',
  'Environment and Energy': 'Climate Change and Energy Legislation Amendment',
  Infrastructure: 'Infrastructure and Transport Legislation Amendment',
  'Agriculture and Regions': 'Agriculture and Regional Development Legislation Amendment',
  'Communications and Arts': 'Communications Legislation Amendment',
  'Justice and Policing': 'Crimes and Policing Legislation Amendment',
  Immigration: 'Migration Amendment',
  Defence: 'Defence Legislation Amendment',
  'Indigenous Affairs': 'Indigenous Affairs Legislation Amendment',
  'Democracy and Integrity': 'Electoral and Integrity Legislation Amendment',
};

/** The government's legislative agenda this term: one bill per policy area. */
export function agendaStatus(s: GameState) {
  const since = termStart(s);
  return CATEGORIES.map((cat) => {
    const bill = s.bills.find((b) => b.government && !b.budget && b.introduced >= since && (b.category ?? areaOf(b.area)?.category) === cat);
    return { cat, bill };
  });
}

function governmentAgendaBill(s: GameState, rng: Rng, party: string) {
  const p = s.parties[party];
  const open = agendaStatus(s).filter((x) => !x.bill).map((x) => x.cat);
  if (!open.length) return;
  const issuesOf = (cat: string) => [...new Set(CATALOGUE.filter((c) => c.cat === cat).map((c) => c.issue))];
  const ranked = open
    .map((cat) => {
      const iss = issuesOf(cat);
      const stance = iss.length ? iss.reduce((a, i) => a + (p.issues[i] ?? 0) + (s.national.salience[i] ?? 4) / 10, 0) / iss.length : 0;
      return { cat, w: stance + rng.next() * 0.8 };
    })
    .sort((a, b) => b.w - a.w);
  for (const { cat } of ranked) {
    const pool = POLICY_AREAS.filter((a) => a.kind === 'catalogue' && a.category === cat);
    const wants = pool
      .map((a) => ({ a, want: aiProvisions(a, p.econ, () => rng.normal(0, 1), p.social) }))
      .filter((x) => changedMeasures(x.a, x.want).length > 0)
      .sort(() => rng.next() - 0.5)
      .slice(0, rng.chance(0.5) ? 3 : 2);
    if (!wants.length) continue;
    const id = packageId(wants.map((x) => x.a.id));
    const area = areaOf(id);
    if (!area) continue;
    const prov: Record<string, number> = { start: 0, phase: wants[0].want.phase ?? 1 };
    if (wants.length === 1) Object.assign(prov, wants[0].want);
    else for (const { a, want } of wants) for (const pr of a.provisions) prov[`${a.id}.${pr.id}`] = want[pr.id];
    const sponsor = ministerFor(s, wants[0].a) ?? s.people[s.government.pmId];
    if (!sponsor) return;
    const b = makeBill(s, area, prov, sponsor, { title: `${(JUR.state ? pack().agendaTitle : AGENDA_TITLE)[cat] ?? `${cat} Legislation Amendment`} Bill`, government: true });
    b.category = cat;
    b.track = rng.chance(0.12) ? 'fast' : rng.chance(0.15) ? 'inquiry' : 'standard';
    aiReview(s, rng, b);
    log(s, { kind: 'bill', text: `${fullName(sponsor)} introduced the ${b.title}`, people: [sponsor.id] });
    news(s, { outlet: 'The National Ledger', headline: `Government introduces ${b.title.replace(/ \d{4}$/, '')}: ${b.effect?.goal.toLowerCase() ?? 'its plan'}`, tone: 'neutral', about: [sponsor.id] });
    return;
  }
}

/**
 * Another party moves an amendment to a bill: the change it wants most. The opposition does
 * this to most government bills (and always to the Budget) rather than writing its own.
 */
export function aiAmendment(s: GameState, rng: Rng, b: Bill, opts: { opposition?: boolean; force?: boolean } = {}) {
  const area = areaOf(b.area);
  if (!area || !b.provisions) return;
  const oppParty = s.government.bloc === 'labor' ? 'LIB' : 'ALP';
  const parties = Object.keys(s.parties).filter((p) => p !== b.party && !['IND', 'OTH'].includes(p) && !s.parties[p].defunct && !(isCoalition(p) && isCoalition(b.party)));
  if (!parties.length) return;
  if (!opts.force && !rng.chance(b.government ? 0.75 : 0.35)) return;
  const party = (opts.opposition || (b.government && rng.chance(0.65))) && parties.includes(oppParty) ? oppParty : rng.pick(parties);
  const pp = s.parties[party];
  const want = aiProvisions(area, pp.econ, () => 0, pp.social);
  const t = clamp((pp.econ + 10) / 20, 0, 1);
  for (const pr of area.provisions) if (pr.perUnit && !pr.options) want[pr.id] = Math.round((pr.left + (pr.right - pr.left) * t) / pr.step) * pr.step;
  const pending = new Set((b.amendments ?? []).filter((a) => a.status === 'pending').map((a) => a.provision));
  const gaps = area.provisions
    .filter((pr) => !pending.has(pr.id) && want[pr.id] !== undefined)
    .map((pr) => ({ pr, gap: Math.abs(want[pr.id] - (b.provisions![pr.id] ?? pr.default)) }))
    .filter((x) => x.gap >= x.pr.step - 1e-9)
    .sort((a, c) => c.gap / Math.max(1, c.pr.max - c.pr.min) - a.gap / Math.max(1, a.pr.max - a.pr.min));
  const pick = gaps[Math.min(gaps.length - 1, rng.int(0, Math.min(2, gaps.length - 1)))];
  if (!pick) return;
  const prov = pick.pr;
  const mover = Object.values(s.people).find((p) => (p.party === party || (party === 'LIB' && p.party === 'LNP')) && p.kind === 'politician' && isMP(s, p) && !p.isPlayer);
  if (!mover) return;
  (b.amendments = b.amendments ?? []).push({ id: newId(s, 'amd'), by: mover.id, party, provision: prov.id, from: b.provisions[prov.id], to: want[prov.id], status: 'pending' });
  b.history.push({ date: s.date, text: `${partyName(s, party)} moved an amendment on ${prov.label.toLowerCase()}` });
}

// ---------------------------------------------------------------- divisions
export function houseMembers(s: GameState) {
  // the Speaker presides and does not vote (a casting vote only, not modelled)
  return SEATS.map((d) => ({ seatId: d.id, seat: s.seats[d.id] })).filter((x) => !x.seat.vacant && s.people[x.seat.memberId] && x.seat.memberId !== s.speakerId);
}

/** A stable roll for one member on one vote, so the whip's count before a division matches the division. */
export function voteRoll(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * How tightly the party's core beliefs hold its members to the whip on this bill. When the whip
 * follows the party's ideology and its flagship causes, almost nobody crosses (0.05 to 0.3 of the
 * usual risk); when the whip asks members to vote against what the party stands for, more do (up
 * to 1.8 times). Free (conscience) votes are not affected: members vote their own beliefs.
 */
export function partyBind(s: GameState, party: string, b: Bill, whip: 'aye' | 'no' | 'free') {
  const pt = s.parties[party];
  if (!pt || whip === 'free' || !b.effect) return 1;
  const pf = fit(pt.econ, pt.social, b.effect.lean);
  const stance = pt.issues?.[b.issue] ?? 0;
  const flagship = (pt.flagship ?? []).includes(b.issue) || Math.abs(stance) >= 0.6;
  // the whip's line agrees with the party's outlook
  const aligned = whip === 'aye' ? pf > 0.68 : pf < 0.38;
  const against = whip === 'aye' ? pf < 0.38 : pf > 0.68;
  if (aligned) return flagship ? 0.05 : 0.3;
  if (against) return flagship ? 1.8 : 1.4;
  return 1;
}

/** Why a member would vote against the whip on this bill, and how likely they are to. */
function rebellion(s: GameState, p: Person, b: Bill, whip: 'aye' | 'no' | 'free') {
  const fac = s.parties[p.party]?.factions.find((f) => f.id === p.faction);
  const facFit = fac && b.effect ? fit(fac.econ, fac.social, b.effect.lean) : 0.6;
  // crossing the floor is rare: it takes a bill that matters and a real grievance
  let rebel = 0.0008;
  let kind: 'faction' | 'marginal' | 'conscience' | 'campaign' = 'conscience';
  let why = 'A matter of conscience: they cannot bring themselves to vote for it';
  if (whip === 'aye' && facFit < 0.25) {
    rebel += 0.018;
    kind = 'faction';
    why = `Their faction${fac ? `, ${fac.name},` : ''} thinks the bill goes against everything it stands for`;
  }
  if (whip === 'no' && facFit > 0.88) rebel += 0.012;
  // an objection the government ignored: that faction (or the marginal-seat backbench) may revolt
  for (const r of b.rebels ?? []) {
    if (r.partner || r.party !== p.party) continue;
    const marginal = !!p.seatId && (heldSeat(s, p.seatId).margin ?? 10) < 4;
    if (r.faction ? p.faction === r.faction : marginal) {
      rebel += r.strength * 0.1;
      kind = r.faction ? 'faction' : 'marginal';
      why = r.faction ? `${r.from} raised objections in the party room, and they were not met` : `Holds a marginal seat and was ignored when the backbench raised concerns`;
    }
  }
  // a campaign against the bill makes members in marginal seats nervous
  if (whip === 'aye' && b.government && p.seatId && (heldSeat(s, p.seatId).margin ?? 10) < 3 && (s.unrest ?? []).some((u) => u.billId === b.id && u.stage !== 'settled' && u.intensity > 50)) {
    rebel += 0.025;
    kind = 'campaign';
    why = 'A campaign against the bill is running hot in their marginal seat';
  }
  return { rebel: rebel * partyBind(s, p.party, b, whip) * caucusBind(b, p), kind, why };
}

function memberVote(s: GameState, _rng: Rng, p: Person, b: Bill, whip: 'aye' | 'no' | 'free', salt = ''): 'A' | 'N' | 'X' {
  const key = `${b.id}|${salt}|${p.id}|${s.date}`;
  if (p.party === 'IND' || whip === 'free') return personalAye(s, p, b) ? 'A' : voteRoll(key + 'x') < 0.08 ? 'X' : 'N';
  // factional pressure: members whose faction dislikes the bill sometimes cross the floor
  const { rebel } = rebellion(s, p, b, whip);
  if (b.loyal?.includes(p.id)) return whip === 'aye' ? 'A' : 'N';
  if (voteRoll(key + 'a') < 0.008) return 'X';
  if (voteRoll(key + 'r') < rebel) return whip === 'aye' ? 'N' : 'A';
  return whip === 'aye' ? 'A' : 'N';
}

function amendedCopy(b: Bill, a: Amendment): Bill {
  const area = areaOf(b.area)!;
  const prov = { ...(b.provisions ?? {}), [a.provision]: a.to };
  const c = costBill(area, prov);
  return { ...b, provisions: prov, effect: c.effect };
}

function voteHouse(s: GameState, rng: Rng, b: Bill, whipOf: (party: string) => 'aye' | 'no' | 'free', myVote?: 'A' | 'N' | 'X', salt = ''): DivisionResult {
  const seats: Record<string, 'A' | 'N' | 'X'> = {};
  const byParty: DivisionResult['byParty'] = {};
  for (const { seatId, seat } of houseMembers(s)) {
    const p = s.people[seat.memberId];
    const v = p.isPlayer ? myVote ?? (whipOf(p.party) === 'no' ? 'N' : 'A') : memberVote(s, rng, p, b, whipOf(p.party), salt);
    seats[seatId] = v;
    const k = seat.holder;
    byParty[k] = byParty[k] ?? { a: 0, n: 0, x: 0 };
    if (v === 'A') byParty[k].a++;
    else if (v === 'N') byParty[k].n++;
    else byParty[k].x++;
  }
  const vals = Object.values(seats);
  const ayes = vals.filter((v) => v === 'A').length;
  const noes = vals.filter((v) => v === 'N').length;
  return { ayes, noes, abstain: vals.length - ayes - noes, seats, byParty, passed: ayes > noes, date: s.date };
}

function voteSenate(s: GameState, rng: Rng, b: Bill, myVote?: 'A' | 'N' | 'X'): DivisionResult {
  const byParty: DivisionResult['byParty'] = {};
  const me = player(s);
  const mine = myVote && isSenator(s) ? me : undefined;
  if (mine) {
    byParty[mine.party] = { a: myVote === 'A' ? 1 : 0, n: myVote === 'N' ? 1 : 0, x: myVote === 'X' ? 1 : 0 };
  }
  for (const [stName, st] of Object.entries(s.senate))
    for (const [party, n0] of Object.entries(st)) {
      byParty[party] = byParty[party] ?? { a: 0, n: 0, x: 0 };
      // the player casts their own vote; their colleagues vote as their party decides
      const n = mine && mine.party === party && mine.senate?.state === stName ? n0 - 1 : n0;
      for (let i = 0; i < n; i++) {
        const w = party === 'IND' || party === 'OTH' ? (rng.chance(clamp(popularity(b) * 0.05 + 0.45 + (b.deals?.[party] ? 0.5 : 0), 0.05, 0.95)) ? 'aye' : 'no') : b.whips?.[party] ?? whipFor(s, party, b);
        const v = w === 'free' ? (rng.chance(0.5) ? 'A' : 'N') : rng.chance(0.01) ? 'X' : w === 'aye' ? 'A' : 'N';
        if (v === 'A') byParty[party].a++;
        else if (v === 'N') byParty[party].n++;
        else byParty[party].x++;
      }
    }
  const ayes = Object.values(byParty).reduce((a, x) => a + x.a, 0);
  const noes = Object.values(byParty).reduce((a, x) => a + x.n, 0);
  const abstain = Object.values(byParty).reduce((a, x) => a + x.x, 0);
  return { ayes, noes, abstain, byParty, passed: ayes > noes, date: s.date };
}

/** Vote on everything due this month. `votes` holds the player's choices by bill or amendment id. */
export function resolveDivisions(s: GameState, rng: Rng, votes: Record<string, 'A' | 'N' | 'X'>) {
  const day = s.divisions;
  if (!day) return;
  const me = player(s);
  const results: NonNullable<typeof day.results> = [];
  const crossings: { billId: string; ids: string[] }[] = [];
  for (const id of day.billIds) {
    const b = s.bills.find((x) => x.id === id);
    if (!b || b.stage !== 'committee') continue;
    const amRes: NonNullable<typeof day.results>[number]['amendments'] = [];
    for (const a of (b.amendments ?? []).filter((x) => x.status === 'pending')) {
      const alt = amendedCopy(b, a);
      const mine = votes[a.id];
      const whipOf = (party: string): 'aye' | 'no' | 'free' => {
        // a party leader's vote is the party's vote
        if (mine && isLeader(s) && (party === me.party || (isCoalition(party) && isCoalition(me.party)))) return mine === 'A' ? 'aye' : mine === 'N' ? 'no' : 'free';
        if (party === a.party || (isCoalition(party) && isCoalition(a.party))) return 'aye';
        if (b.government && (party === b.party || (isCoalition(party) && isCoalition(b.party))) && !b.deals?.[party]) return 'no';
        const pp = s.parties[party];
        if (!pp || party === 'IND') return 'free';
        return utility(pp.econ, pp.social, alt.effect!.lean) > utility(pp.econ, pp.social, b.effect!.lean) + 0.02 ? 'aye' : 'no';
      };
      const r = voteHouse(s, rng, alt, whipOf, isMP(s) ? votes[a.id] : undefined, a.id);
      a.ayes = r.ayes;
      a.noes = r.noes;
      a.status = r.passed ? 'passed' : 'defeated';
      if (r.passed) {
        b.provisions = alt.provisions;
        recost(s, b);
      }
      b.history.push({ date: s.date, text: `Amendment ${r.passed ? 'agreed to' : 'negatived'} (${r.ayes}–${r.noes})` });
      amRes.push({ id: a.id, passed: r.passed, ayes: r.ayes, noes: r.noes, myVote: isMP(s) ? r.seats?.[me.seatId ?? ''] : undefined });
    }
    computeWhips(s, b);
    leaderSetsWhip(s, b, votes[b.id]);
    const house = voteHouse(s, rng, b, (party) => b.whips?.[party] ?? whipFor(s, party, b), isMP(s) ? votes[b.id] : undefined);
    b.house = house;
    const crossed = crossersOf(s, b, house);
    if (crossed.length) crossings.push({ billId: b.id, ids: crossed });
    b.houseVotes = { ayes: house.ayes, noes: house.noes };
    b.houseVoteDate = s.date;
    const myVote = isMP(s) && me.seatId ? house.seats?.[me.seatId] : isSenator(s) ? votes[b.id] : undefined;
    if (myVote) b.playerVote = myVote === 'A' ? 'Aye' : 'No';
    if (myVote) floorConsequences(s, b, myVote);
    if (myVote) checkVote(s, b, myVote);
    b.history.push({ date: s.date, text: `House of Representatives: ayes ${house.ayes}, noes ${house.noes}` });
    if (!house.passed) {
      b.stage = 'defeated';
      if (b.government) b.govDefeat = true;
      finish(s, b, false, 'House');
    } else {
      b.stage = 'senate';
      if (JUR.unicameral) {
        // one house: straight to the Governor for assent
        b.stage = 'assent';
        assent(s, rng, b);
      } else {
        const senate = voteSenate(s, rng, b, isSenator(s) ? votes[b.id] : undefined);
        b.senate = senate;
        b.senateVotes = { ayes: senate.ayes, noes: senate.noes };
        b.history.push({ date: s.date, text: `Senate: ayes ${senate.ayes}, noes ${senate.noes}` });
        if (senate.passed) {
          b.stage = 'assent';
          assent(s, rng, b);
        } else {
          b.stage = 'defeated';
          finish(s, b, false, 'Senate');
        }
      }
    }
    results.push({ billId: b.id, myVote, amendments: amRes });
  }
  day.results = results;
  day.whipRoom = undefined;
  if (crossings.length) floorCrossers(s, crossings);
  if (!inParliament(s) || !results.length) s.divisions = undefined;
}

/** Members who voted against their party's whip. */
function crossersOf(s: GameState, b: Bill, r: DivisionResult) {
  const out: string[] = [];
  for (const [seatId, v] of Object.entries(r.seats ?? {})) {
    const p = s.people[s.seats[seatId]?.memberId ?? ''];
    if (!p || p.isPlayer || p.party === 'IND') continue;
    const w = b.whips?.[p.party];
    if ((w === 'aye' && v === 'N') || (w === 'no' && v === 'A')) out.push(p.id);
  }
  return out;
}

/** The whips the player's side will use on this bill, as the division will run it. */
function sideWhips(s: GameState, b: Bill, mine?: 'A' | 'N' | 'X') {
  computeWhips(s, b);
  const me = player(s);
  const w = { ...(b.whips ?? {}) };
  if (mine && isLeader(s)) {
    const v: 'aye' | 'no' | 'free' = mine === 'A' ? 'aye' : mine === 'N' ? 'no' : 'free';
    const govParties = isPM(s) && b.government ? [...(s.government.bloc === 'labor' ? ['ALP'] : ['LIB', 'LNP', 'NAT', 'CLP']), ...(s.government.partners ?? [])] : [];
    for (const p of Object.keys(s.parties)) if (p === me.party || (isCoalition(p) && isCoalition(me.party)) || govParties.includes(p)) w[p] = v;
  }
  return w;
}

/** The player's own side on a bill: their party, its coalition partners, and the government's partners on its business. */
function onMySide(s: GameState, b: Bill, party: string) {
  const me = player(s);
  if (party === me.party || (isCoalition(party) && isCoalition(me.party))) return true;
  const govParties = [...(s.government.bloc === 'labor' ? ['ALP'] : ['LIB', 'LNP', 'NAT', 'CLP']), ...(s.government.partners ?? [])];
  return b.government && inGovernment(s, me.party) && govParties.includes(party);
}

/** Is the player answerable for this bill passing: its sponsor or champion, the leader, or a minister on government business? */
function playerOwns(s: GameState, b: Bill) {
  const me = player(s);
  if (b.sponsorId === me.id || b.champion === me.id) return true;
  if (isLeader(s) && (b.party === me.party || (b.government && inGovernment(s, me.party)))) return true;
  return b.government && inGovernment(s, me.party) && (!!me.portfolio || isPM(s));
}

/**
 * The whip's count before the divisions: any bill the player answers for that is about to fall
 * because one to six of their own will vote against it. The player gets a last chance to bring them back.
 */
export function whipCheck(s: GameState, votes: Record<string, 'A' | 'N' | 'X'>): WhipRoom | null {
  const day = s.divisions;
  if (!day || !isMP(s)) return null;
  const me = player(s);
  if (me.party === 'IND') return null;
  const cases: WhipCase[] = [];
  for (const id of day.billIds) {
    const b = s.bills.find((x) => x.id === id);
    if (!b || b.stage !== 'committee' || !playerOwns(s, b)) continue;
    const whips = sideWhips(s, b, votes[b.id]);
    if (whips[me.party] !== 'aye') continue;
    let ayes = 0;
    let noes = 0;
    const rebels: WhipRebel[] = [];
    for (const { seat } of houseMembers(s)) {
      const p = s.people[seat.memberId];
      const w = whips[p.party] ?? whipFor(s, p.party, b);
      const v = p.isPlayer ? votes[b.id] ?? 'A' : memberVote(s, new Rng(1), p, b, w);
      if (v === 'A') ayes++;
      else if (v === 'N') noes++;
      if (!p.isPlayer && v === 'N' && w === 'aye' && onMySide(s, b, p.party)) {
        const r = rebellion(s, p, b, w);
        const marginal = p.seatId ? heldSeat(s, p.seatId).margin ?? 10 : 10;
        rebels.push({ id: p.id, why: r.why, kind: r.kind, pc: Math.round(clamp(3 + (r.kind === 'faction' ? 2 : 0) + (marginal < 3 ? 1 : 0) + (p.grievance ? 2 : 0) - p.warmth / 40, 2, 9)) });
      }
    }
    if (ayes > noes || !rebels.length || rebels.length > 6) continue;
    const need = Math.floor((noes - ayes) / 2) + 1;
    if (need > rebels.length) continue;
    cases.push({ billId: b.id, ayes, noes, need, rebels });
  }
  return cases.length ? { votes, cases } : null;
}

export type WhipMove = 'meet' | 'concede' | 'promote' | 'threaten' | 'none';
export const WHIP_MOVES: { id: WhipMove; label: string; desc: string }[] = [
  { id: 'meet', label: 'Sit Down With Them', desc: 'A quiet talk in your office. Free, but they may not budge.' },
  { id: 'concede', label: 'Offer A Concession', desc: 'Something for their seat or their faction. Costs political capital; usually works.' },
  { id: 'promote', label: 'Promise A Promotion', desc: 'A committee chair or a frontbench spot down the track. Costs more; almost always works.' },
  { id: 'threaten', label: 'Threaten Their Preselection', desc: 'Cheap, often works, and they will remember it.' },
  { id: 'none', label: 'Let Them Vote', desc: 'Leave them be and take your chances.' },
];
export function whipMoveCost(r: WhipRebel, m: WhipMove) {
  return m === 'concede' ? r.pc : m === 'promote' ? r.pc + 4 : m === 'threaten' ? 2 : 0;
}
export function whipMoveChance(s: GameState, r: WhipRebel, m: WhipMove) {
  const p = s.people[r.id];
  const warm = (p?.warmth ?? 0) / 200;
  const pers = skill(s, 'persuasion') * 0.035;
  const hard = r.kind === 'faction' ? 0.1 : r.kind === 'conscience' ? 0.15 : 0;
  if (m === 'meet') return clamp(0.32 + warm + pers - hard + (p?.grievance ? -0.15 : 0), 0.08, 0.85);
  if (m === 'concede') return clamp(0.82 + warm / 2 + pers / 2 - hard / 2, 0.5, 0.97);
  if (m === 'promote') return clamp(0.93 + warm / 4, 0.75, 0.99);
  if (m === 'threaten') return clamp(0.55 + (s.player.stats.partyLoyalty - 50) / 250 - hard - (p?.grievance ? 0.15 : 0), 0.2, 0.8);
  return 0;
}

/** Make the moves, then hold the divisions. Returns what happened in each meeting. */
export function applyWhipRoom(s: GameState, rng: Rng, moves: Record<string, WhipMove>) {
  const day = s.divisions;
  const room = day?.whipRoom;
  if (!day || !room) return [];
  const notes: string[] = [];
  const me = player(s);
  for (const c of room.cases) {
    const b = s.bills.find((x) => x.id === c.billId);
    if (!b) continue;
    for (const r of c.rebels) {
      const m = moves[`${c.billId}|${r.id}`] ?? 'none';
      const p = s.people[r.id];
      if (!p || m === 'none') continue;
      const cost = whipMoveCost(r, m);
      if (s.player.pc < cost) {
        notes.push(`${fullName(p)}: not enough political capital to make that offer.`);
        continue;
      }
      s.player.pc -= cost;
      const ok = rng.chance(whipMoveChance(s, r, m));
      if (m === 'threaten') {
        p.warmth = clamp(p.warmth - 20, -100, 100);
        p.grievance = s.date;
        const org = s.partyOrg?.[me.party];
        if (org) org.stability = clamp((org.stability ?? 70) - 1.5, 0, 100);
      } else if (ok) p.warmth = clamp(p.warmth + (m === 'promote' ? 15 : m === 'concede' ? 8 : 4), -100, 100);
      if (m === 'concede' && ok && p.seatId) s.seats[p.seatId].localSwing[p.party] = (s.seats[p.seatId].localSwing[p.party] ?? 0) + 0.4;
      if (m === 'promote' && ok) addHistory(p, s.date, `Promised a promotion by ${fullName(me)} for backing the ${b.title}`);
      if (ok) {
        b.loyal = [...(b.loyal ?? []), p.id];
        b.history.push({ date: s.date, text: `${fullName(p)} was talked round before the vote` });
      }
      practise(s, 'persuasion');
      const how = m === 'meet' ? 'a sit-down' : m === 'concede' ? `a concession (${cost} PC)` : m === 'promote' ? `the promise of a promotion (${cost} PC)` : `a threat to their preselection (${cost} PC)`;
      notes.push(ok ? `${fullName(p)} is back on board after ${how}.` : `${fullName(p)} would not budge despite ${how}.`);
    }
  }
  day.whipNotes = notes;
  const votes = room.votes;
  day.whipRoom = undefined;
  resolveDivisions(s, rng, votes);
  return notes;
}

/**
 * A party leader decides how the party votes: the whip follows them. When the leader of the
 * government votes down its own bill, the coalition goes with them, and the party is in turmoil.
 */
function leaderSetsWhip(s: GameState, b: Bill, v?: 'A' | 'N' | 'X') {
  if (!v || !isLeader(s) || !(isMP(s) || isSenator(s))) return;
  const me = player(s);
  const w: 'aye' | 'no' | 'free' = v === 'A' ? 'aye' : v === 'N' ? 'no' : 'free';
  const ours = Object.keys(s.parties).filter((p) => p === me.party || (isCoalition(p) && isCoalition(me.party)));
  const leadsGov = isPM(s) && b.government;
  const govParties = leadsGov ? [...(s.government.bloc === 'labor' ? ['ALP'] : ['LIB', 'LNP', 'NAT', 'CLP']), ...(s.government.partners ?? [])] : [];
  const before = b.whips?.[me.party];
  b.whips = b.whips ?? {};
  for (const p of new Set([...ours, ...govParties])) b.whips[p] = w;
  if (before && before !== w) {
    b.history.push({ date: s.date, text: `${fullName(me)} directed the ${partyName(s, me.party)} to vote ${w === 'aye' ? 'Aye' : w === 'no' ? 'No' : 'freely'}` });
    if (leadsGov && w === 'no') {
      news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Chaos as ${fullName(me)} votes down the government’s own ${b.title.replace(/ \d{4}$/, '')}`, tone: 'bad', about: [me.id] });
      const org = s.partyOrg?.[me.party];
      if (org) org.stability = clamp((org.stability ?? 72) - (b.budget ? 20 : 6), 0, 100);
      s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty - (b.budget ? 15 : 5), 0, 100);
    } else news(s, { outlet: 'The National Ledger', headline: `${fullName(me)} swings the ${partyName(s, me.party)} ${w === 'aye' ? 'behind' : w === 'no' ? 'against' : 'to a free vote on'} the ${b.title.replace(/ \d{4}$/, '')}`, tone: 'neutral', about: [me.id] });
  }
}

/** Crossing the floor has consequences. */
function floorConsequences(s: GameState, b: Bill, v: 'A' | 'N' | 'X') {
  const me = player(s);
  const whip = b.whips?.[me.party];
  if (!whip || whip === 'free' || me.party === 'IND') return;
  const want = whip === 'aye' ? 'A' : 'N';
  if (v === want) {
    s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty + 0.5, 0, 100);
    return;
  }
  if (v === 'X') {
    s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty - 2, 0, 100);
    return;
  }
  s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty - 8, 0, 100);
  s.player.stats.integrity = clamp(s.player.stats.integrity + (beliefsLean(s, b) === (v === 'A' ? 'Aye' : 'No') ? 2 : 0), 0, 100);
  s.player.stats.recognition += 4;
  const leader = s.people[s.leaders[me.party === 'LNP' ? 'LIB' : me.party]];
  if (leader && !leader.isPlayer) leader.warmth = clamp(leader.warmth - 10, -100, 100);
  addHistory(me, s.date, `Crossed the floor on the ${b.title}`);
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(me)} crosses the floor on ${b.title.replace(/ \d{4}$/, '')}`, tone: 'neutral', about: [me.id] });
  if (me.portfolio && !isLeader(s)) {
    for (const l of [s.government.ministry, s.government.shadow]) for (const m of l) if (m.personId === me.id) m.personId = '';
    me.portfolio = undefined;
    me.office = undefined;
    s.player.role = 'backbencher';
    msg(s, { from: s.chiefOfStaffId, title: 'You have been sacked from the front bench', body: `Ministers who cross the floor lose their jobs. You are back on the back bench after voting against the party on the ${b.title}.`, kind: 'info', popup: true });
  }
}

/** A defeated Budget that finally passes (a deal, a back-down, or a won confidence vote): it becomes law. */
export function enactBudgetBill(s: GameState, rng: Rng, b: Bill, how: string) {
  b.history.push({ date: s.date, text: how });
  b.stage = 'assent';
  b.govDefeat = false;
  assent(s, rng, b);
}

function startOf(date: string, years: number) {
  const d = new Date(date + 'T00:00:00Z');
  const y = d.getUTCMonth() >= 6 ? d.getUTCFullYear() + 1 : d.getUTCFullYear();
  return `${y + years}-07-01`;
}

function assent(s: GameState, rng: Rng, b: Bill) {
  b.assentDate = s.date;
  b.startDate = startOf(s.date, b.provisions?.start ?? 0);
  b.actualFactor = Math.round((0.8 + rng.next() * 0.5) * 100) / 100;
  b.history.push({ date: s.date, text: JUR.unicameral ? 'Passed the Legislative Assembly. The Governor gave Royal Assent.' : 'Passed both houses. The Governor-General gave Royal Assent.' });
  finish(s, b, true);
  const sys = reformOf(b);
  if (sys !== undefined) scheduleReform(s, SYSTEM_VALUES[sys] ?? 'irv', b.title);
  // unions, business and others react to cuts, job losses and new taxes
  if (b.government && !b.budget) reactToBill(s, rng, b, { voters: false });
  // voters react to what the law does for them
  const pop = popularity(b);
  const bloc = blocOf(b.party, s.parties);
  const amt = clamp(pop * 0.07, -0.4, 0.4);
  pressure(s, bloc, amt, b.title.replace(/ \d{4}$/, ''));
  const govBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  if (b.government && bloc !== govBloc) pressure(s, govBloc, amt * 0.5, b.title.replace(/ \d{4}$/, ''));
  s.pollDrivers = s.pollDrivers ?? { economy: 0, laws: {} };
  s.pollDrivers.laws[b.title] = (s.pollDrivers.laws[b.title] ?? 0) + amt;
  // voter types react, and seats full of the groups the law helps (or hurts) swing with them
  votersReactToLaw(s, b);
  syncInForce(s);
}

function finish(s: GameState, b: Bill, passed: boolean, where?: string) {
  // a government that cannot pass its Budget has lost supply: a crisis follows
  if (!passed && b.government) destabEvent(s, s.government.bloc === 'labor' ? 'ALP' : 'LIB', b.budget ? 30 : 7, b.budget ? 'losing the Budget' : `losing the vote on the ${b.title}`);
  if (b.budget && !passed) startSupplyCrisis(s, b, where ?? 'House');
  log(s, { kind: 'bill', text: `${b.title} ${passed ? 'received Royal Assent' : `was defeated in the ${where}`}`, people: [b.sponsorId] });
  const sponsor = s.people[b.sponsorId];
  if (sponsor) addHistory(sponsor, s.date, `${b.title} ${passed ? 'became law' : 'was defeated'}`);
  if (passed) s.national.salience[b.issue] = clamp((s.national.salience[b.issue] ?? 4) - 0.4, 0, 10);
  if (b.playerBill || b.champion === s.player.personId) {
    if (passed) {
      s.player.pc += 6;
      s.player.stats.experience += 6;
      s.player.stats.recognition += 6;
      news(s, { outlet: 'The National Ledger', headline: `${fullName(b.champion ? s.people[b.champion] : sponsor)}'s ${b.title.replace(/ \d{4}$/, '')} becomes law`, tone: 'good', about: [b.sponsorId] });
    } else {
      s.player.pc = Math.max(0, s.player.pc - 2);
    }
  }
}

export function seatLabel(id: string) {
  return SEAT_BY_ID[id]?.name ?? id;
}

/** The whip count for a bill as things stand (no rebels, independents on their own views). */
export function estimateVotes(s: GameState, b: Bill) {
  let ayes = 0;
  let noes = 0;
  for (const { seat } of houseMembers(s)) {
    const p = s.people[seat.memberId];
    const w = p.party === 'IND' ? 'free' : b.whips?.[p.party] ?? whipFor(s, p.party, b);
    const aye = w === 'free' ? personalAye(s, p, b) : w === 'aye';
    if (aye) ayes++;
    else noes++;
  }
  let sa = 0;
  let sn = 0;
  for (const st of Object.values(s.senate))
    for (const [party, n] of Object.entries(st)) {
      const w = party === 'IND' || party === 'OTH' ? (b.deals?.[party] ? 'aye' : 'free') : b.whips?.[party] ?? whipFor(s, party, b);
      if (w === 'aye') sa += n;
      else if (w === 'free') {
        sa += n / 2;
        sn += n / 2;
      } else sn += n;
    }
  return { house: { ayes, noes }, senate: { ayes: Math.round(sa), noes: Math.round(sn) } };
}

/** A throwaway bill for the builder's live preview (not added to the game). */
export function previewBill(s: GameState, areaId: string, provisions: Record<string, number>): Bill | null {
  const area = areaOf(areaId);
  if (!area) return null;
  const me = player(s);
  const c = costBill(area, provisions);
  const b: Bill = {
    id: 'preview', title: area.title(provisions), sponsorId: me.id, party: me.party, issue: area.issue, stage: 'introduced', introduced: s.date, purpose: c.effect.goal, cost: 0, history: [],
    playerBill: true, area: area.id, provisions, costing: { years: c.years, total: c.total, balancePct: c.balancePct, debtBn: c.debtBn }, effect: c.effect,
    government: inGovernment(s, me.party) && (!!me.portfolio || isLeader(s)), deals: {}, amendments: [],
  };
  computeWhips(s, b);
  return b;
}

/** Crossbench units the player can deal with on a bill: House independents and minor parties, and Senate parties. */
export function dealUnits(s: GameState) {
  const units: { id: string; label: string; where: string }[] = [];
  const seen = new Set<string>();
  for (const { seat } of houseMembers(s)) {
    const p = s.people[seat.memberId];
    if (['ALP', 'LIB', 'LNP', 'NAT', 'CLP'].includes(p.party)) continue;
    const id = p.party === 'IND' ? p.id : p.party;
    if (seen.has(id)) continue;
    seen.add(id);
    units.push({ id, label: p.party === 'IND' ? `${fullName(p)} (independent)` : s.parties[p.party]?.name ?? p.party, where: 'House' });
  }
  const senateParties = new Set<string>();
  if (!JUR.unicameral) for (const st of Object.values(s.senate)) for (const [party, n] of Object.entries(st)) if (n > 0 && !['ALP', 'LIB', 'LNP', 'NAT', 'CLP'].includes(party)) senateParties.add(party);
  for (const p of senateParties) if (!seen.has(p)) units.push({ id: p, label: `${s.parties[p]?.name ?? p} senators`, where: 'Senate' });
  return units;
}

// ---------------------------------------------------------------- laws in force
/** Bring the register of laws in force up to date. A catalogue measure is set by one law at a time:
 *  when a newer law changes (or repeals) it, the older law stops setting it, so effects never stack
 *  and a reform costs the difference. Bills before Parliament mark their policies as pending. */
export function syncInForce(s: GameState) {
  const order = s.bills
    .filter((b) => b.stage === 'assent' && b.provisions && b.area)
    .sort((a, b) => (a.startDate ?? a.introduced).localeCompare(b.startDate ?? b.introduced) || a.id.localeCompare(b.id));
  const holder: Record<string, Bill> = {};
  const inForce: typeof IN_FORCE = {};
  for (const b of order) {
    let touched = false;
    for (const leaf of leaves(b.area, b.provisions!)) {
      if (leaf.area.kind !== 'catalogue') continue;
      for (const p of leaf.area.provisions) {
        if (!p.choices) continue;
        const v = leaf.prov[p.id];
        if (v === undefined || v === p.current) continue;
        const key = `${leaf.area.id}.${p.id}`;
        if (b.superseded?.some((x) => x.key === key)) continue;
        const prev = holder[key];
        if (prev && prev.id !== b.id) {
          revertMeasure(prev, leaf.area.id, p.id, p.current ?? 0);
          (prev.superseded ??= []).push({ key, by: b.id, date: b.startDate ?? s.date });
          touched = true;
        }
        if (v === REPEAL) {
          delete holder[key];
          delete inForce[key];
          // a repeal does its work once: it leaves nothing of its own in force
          continue;
        }
        holder[key] = b;
        inForce[key] = { opt: v, bill: b.id, title: b.title };
      }
    }
    void touched;
  }
  const pending: typeof PENDING = {};
  for (const b of s.bills) {
    if (!active(b) || !b.area || !b.provisions) continue;
    for (const leaf of leaves(b.area, b.provisions)) if (leaf.area.kind === 'catalogue') pending[leaf.area.id] = { bill: b.id, title: b.title };
  }
  setInForce(inForce, pending);
}

/** A law stops setting one measure: its provision goes back to the old law and its costing is redone. */
function revertMeasure(b: Bill, areaId: string, pid: string, cur: number) {
  if (!b.provisions || !b.area) return;
  const area = areaOf(b.area);
  if (!area) return;
  const key = area.kind === 'package' ? `${areaId}.${pid}` : pid;
  if (b.provisions[key] === undefined || b.provisions[key] === cur) return;
  b.provisions[key] = cur;
  const fx = area.model(b.provisions);
  if (b.effect) b.effect = { ...fx, lean: b.effect.lean, goal: b.effect.goal };
}
