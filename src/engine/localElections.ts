// The Nordic local elections, run beside the national game. On polling day each party's local vote
// moves from its last local result with its national polling since then (and the player's own local
// campaign), the councils' seats follow the vote, the municipal map changes hands where a party's
// tide is strongest, and the big councils' leaders change with their councils.
import { JUR } from './jur';
import { blocOf, type PollBloc } from '../data/parties';
import { LOCAL_LAST, LOCAL_GEO, localAfter, type LocalResult, type LocalTier, type LocalOffice } from '../data/nordicLocal';
import { NORDIC_VOTE, type NordicId } from '../data/nordic';
import { msg, news, log, player, pressure, withRng } from './helpers';
import { ensureCandidate } from './election';
import { eligibleSeats } from './realign';
import { regimeTier } from './regime';
import { fullName } from './people';
import type { GameState } from './types';

export interface LocalState {
  history: LocalResult[];
  next: string;
  /** the player's campaign for the local elections, by party (vote points) */
  push: Record<string, number>;
  /** parties with no councillors that are standing this time: everywhere, or in their home region only */
  entrants?: Record<string, 'all' | 'home'>;
  /** the local elections (by date) the parties have already been asked about */
  asked?: string;
  /** what the player's party decided for the coming local elections */
  plan?: 'all' | 'home' | 'none';
}

/** What it costs a party to put up council lists across the country, and in one region. */
export const LOCAL_COST = { all: 15000, home: 3000 };

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

export function localOf(s: GameState): LocalState | undefined {
  const id = JUR.nordic as NordicId | undefined;
  if (!id) return undefined;
  const g = s;
  g.local ??= { history: [{ ...LOCAL_LAST[id], munis: LOCAL_GEO[id]?.munis.map((m) => m.w) }], next: localAfter(id, s.date), push: {} };
  return g.local;
}

/** A party's national vote now (its polling bloc) and at the last general election. */
function nationalShift(s: GameState, id: NordicId, p: string) {
  const b = blocOf(p, s.parties);
  const now = (s.national.primary as Record<string, number>)[b] ?? 0;
  const base = NORDIC_VOTE[id][b] ?? now;
  return { now, base };
}

/** Project a tier from the last one: each party moves with its national polling, then the seats follow. */
function projectTier(s: GameState, id: NordicId, last: LocalTier, push: Record<string, number>, salt: string, entrants: Record<string, 'all' | 'home'> = {}): LocalTier {
  const raw: Record<string, number> = {};
  for (const [p, r] of Object.entries(last.parties)) {
    if (p === 'OTH') {
      raw[p] = r.pct;
      continue;
    }
    const { now, base } = nationalShift(s, id, p);
    // local politics follows the national mood at about three-quarters strength, with some local noise
    const swing = (now - base) * 0.75 + (hash(`${salt}|${p}`) - 0.5) * 1.6 + (push[p] ?? 0);
    raw[p] = Math.max(0.2, r.pct + swing);
  }
  // parties new to the councils: their national polling, discounted (no councillors, no local names),
  // and far less where they stand in one region only
  for (const [p, scope] of Object.entries(entrants)) {
    if (raw[p] !== undefined || !s.parties[p] || s.parties[p].defunct) continue;
    const { now } = nationalShift(s, id, p);
    raw[p] = Math.max(0.15, (now * 0.8 + (hash(`${salt}|${p}`) - 0.5) * 0.6) * (scope === 'all' ? 1 : 0.22) + (push[p] ?? 0) * (scope === 'all' ? 1 : 0.3));
  }
  const tot = Object.values(raw).reduce((a, b) => a + b, 0) || 1;
  const parties: LocalTier['parties'] = {};
  // the seats follow the vote, keeping each party's own seats-per-vote (rural parties win more councils)
  const eff: Record<string, number> = {};
  for (const [p, r] of Object.entries(last.parties)) eff[p] = r.pct > 0 ? r.seats / r.pct : 0;
  for (const p of Object.keys(entrants)) if (eff[p] === undefined) eff[p] = (last.seats / 100) * 0.7;
  const wantSeats: Record<string, number> = {};
  for (const p of Object.keys(raw)) wantSeats[p] = ((raw[p] / tot) * 100) * (eff[p] || last.seats / 100);
  const wt = Object.values(wantSeats).reduce((a, b) => a + b, 0) || 1;
  let given = 0;
  const keys = Object.keys(raw);
  keys.forEach((p, i) => {
    const n = i === keys.length - 1 ? last.seats - given : Math.round((wantSeats[p] / wt) * last.seats);
    given += n;
    parties[p] = { pct: Math.round((raw[p] / tot) * 10000) / 100, seats: Math.max(0, n) };
  });
  return { name: last.name, parties, seats: last.seats };
}

/** Hold the local elections: the councils, the municipal map and the big offices. */
export function holdLocalElections(s: GameState) {
  const id = JUR.nordic as NordicId | undefined;
  const L = localOf(s);
  if (!id || !L) return;
  const last = L.history[L.history.length - 1];
  // a decision still waiting on polling day: a new party stands where its members are
  decideForParties(s, true);
  const entrants = L.entrants ?? {};
  const municipal = regimeTier(s, projectTier(s, id, last.municipal, L.push, `${s.date}|m`, entrants));
  const regional = regimeTier(s, projectTier(s, id, last.regional, L.push, `${s.date}|r`, entrants));
  // the municipal map: a municipality changes hands where its winner fell back and a rival surged
  const gain = (p: string) => (municipal.parties[p]?.pct ?? 0) / Math.max(0.5, last.municipal.parties[p]?.pct ?? 0.5);
  const contenders = Object.keys(municipal.parties).filter((p) => p !== 'OTH').sort((a, b) => gain(b) - gain(a));
  const munis = last.munis?.map((w, i) => {
    const best = contenders.find((c) => c !== w) ?? w;
    const edge = gain(best) - gain(w);
    return edge > 0 && hash(`${s.date}|muni|${i}`) < Math.min(0.6, edge * 1.4) ? best : w;
  });
  // the big councils: the leader changes with the largest party's fortunes there
  const offices: LocalOffice[] = last.offices.map((o, i) => {
    const best = contenders[0];
    const edge = gain(best) - gain(o.party);
    if (best !== o.party && edge > 0.08 && hash(`${s.date}|off|${i}`) < Math.min(0.7, edge * 2)) return { ...o, party: best, name: 'a new leader' };
    return { ...o };
  });
  const res: LocalResult = { date: s.date, label: `${s.date.slice(0, 4)} local elections`, municipal, regional, offices, munis };
  L.history.push(res);
  L.next = localAfter(id, s.date);
  L.push = {};
  // a party that fought every council and won seats now has branches across the country: at the
  // general election it stands everywhere
  const built: string[] = [];
  for (const [p, scope] of Object.entries(entrants)) {
    const r = municipal.parties[p];
    const party = s.parties[p];
    if (!r || !party || scope !== 'all' || r.seats < 1) continue;
    party.branches = true;
    party.contestAll = true;
    party.national = true;
    built.push(p);
    // its branches put up their own candidates: a full slate at once, at no cost to head office
    withRng(s, (rng) => {
      for (const d of eligibleSeats(s, p)) if (!s.seats[d.id].candidates[p]) ensureCandidate(s, rng, d.id, p);
    });
    const org = s.partyOrg?.[p];
    if (org) org.members += Math.round(r.seats * 2 + r.pct * 120);
    // councillors are a standing presence: the party is taken more seriously in the national polls
    const key = blocOf(p, s.parties);
    if (r.pct >= 1 && key !== 'OTH' && key !== 'IND') pressure(s, key as PollBloc, Math.min(1.5, r.pct * 0.18), 'Councillors elected across the country');
  }
  const myPlan = L.plan;
  L.entrants = {};
  L.plan = undefined;
  // the news, and what it means for the player's party
  const top = Object.entries(municipal.parties).filter(([p]) => p !== 'OTH').sort((a, b) => b[1].pct - a[1].pct);
  const name = (p: string) => s.parties[p]?.short ?? p;
  const delta = (p: string) => (municipal.parties[p]?.pct ?? 0) - (last.municipal.parties[p]?.pct ?? 0);
  const line = top.slice(0, 5).map(([p, r]) => `${name(p)} ${r.pct.toFixed(1)}% (${delta(p) >= 0 ? '+' : '−'}${Math.abs(delta(p)).toFixed(1)})`).join(', ');
  news(s, { outlet: id === 'kh' ? 'Mekong Wire' : 'Nordic Broadcasting Service', headline: `Local elections: ${name(top[0][0])} the largest party in the councils, ${top[0][1].pct.toFixed(1)}%`, tone: 'neutral' });
  log(s, { kind: 'election', text: `Local elections: ${line}` });
  const me = player(s);
  const mine = delta(me.party);
  const pp = municipal.parties[me.party];
  if (pp) {
    s.player.pc += mine > 1 ? 3 : mine > 0 ? 1 : 0;
    s.player.stats.localPopularity = Math.max(0, Math.min(100, s.player.stats.localPopularity + (L.history.length > 1 ? Math.max(-3, Math.min(4, mine)) : 0)));
  }
  msg(s, {
    from: s.chiefOfStaffId,
    title: `The local elections: ${s.parties[me.party]?.short ?? me.party} ${pp ? `${pp.pct.toFixed(1)}%` : 'not standing'}`,
    body: `The councils have been elected. ${line}.\n\n${pp ? `Your party won ${pp.pct.toFixed(1)}% (${last.municipal.parties[me.party] ? `${mine >= 0 ? 'up' : 'down'} ${Math.abs(mine).toFixed(1)} on last time` : 'its first local elections'}) and ${pp.seats.toLocaleString()} municipal councillors.` : myPlan === 'none' ? 'Your party did not stand.' : ''}${built.includes(me.party) ? ` With councillors elected across the country, ${s.parties[me.party].name} now has branches everywhere: it will ${JUR.listPR ? 'file a list in every constituency' : 'stand in every seat'} at the general election, and its membership has grown.` : pp && myPlan === 'home' ? ' Standing in one region kept the cost down, but the party still has no organisation in the rest of the country.' : ''} ${fullName(me)}, the national campaign starts from here.`,
    kind: 'info',
    popup: true,
  });
}

/** Each week: hold the local elections when they fall due. */
export function localWeekly(s: GameState) {
  const L = localOf(s);
  if (!L) return;
  if (s.date >= L.next) {
    holdLocalElections(s);
    return;
  }
  // three months out: every party decides whether, and how widely, to stand
  const days = Math.round((Date.parse(L.next) - Date.parse(s.date)) / 86400000);
  if (days <= 92 && L.asked !== L.next) {
    L.asked = L.next;
    decideForParties(s, false);
  }
}

/** Does this party already have councillors (it stood last time)? */
export function inCouncils(s: GameState, party: string) {
  const L = localOf(s);
  const last = L?.history[L.history.length - 1];
  return !!last?.municipal.parties[party];
}

/** Pay for a local campaign: head office first, then the leader's own money. Returns false if it cannot be met. */
function payLocal(s: GameState, party: string, cost: number) {
  const org = s.partyOrg?.[party];
  const have = Math.max(0, org?.funds ?? 0) + Math.max(0, s.player.money ?? 0);
  if (have < cost) return false;
  const fromOrg = Math.min(Math.max(0, org?.funds ?? 0), cost);
  if (org) org.funds -= fromOrg;
  s.player.money -= cost - fromOrg;
  return true;
}

/** Carry out the player's party's decision for the coming local elections. */
export function setLocalPlan(s: GameState, choice: 'all' | 'home' | 'none'): string {
  const L = localOf(s);
  const me = player(s);
  const party = me.party;
  const p = s.parties[party];
  if (!L || !p) return '';
  const est = inCouncils(s, party);
  L.entrants ??= {};
  let plan = choice;
  if (plan === 'all' && !payLocal(s, party, LOCAL_COST.all)) plan = 'home';
  if (plan === 'home' && !est && !payLocal(s, party, LOCAL_COST.home)) plan = 'none';
  L.plan = plan;
  if (est) {
    // a party already in the councils: a full campaign lifts its vote, holding back costs it
    L.push[party] = (L.push[party] ?? 0) + (plan === 'all' ? 0.6 : plan === 'none' ? -0.8 : 0);
    return plan === 'all' ? `${p.short} will fight every council at full strength (about +0.6 points). Cost: $${LOCAL_COST.all.toLocaleString('en-AU')}.` : plan === 'none' ? `${p.short} will spend nothing on the local campaign: expect to lose councillors.` : `${choice === 'all' ? 'The money is not there for a full campaign. ' : ''}${p.short} will run its usual local campaign.`;
  }
  if (plan === 'none') {
    delete L.entrants[party];
    return `${choice !== 'none' ? 'The party cannot afford council lists. ' : ''}${p.short} will not stand in the local elections.`;
  }
  L.entrants[party] = plan;
  return plan === 'all'
    ? `${p.short} will put up lists for every council. Cost: $${LOCAL_COST.all.toLocaleString('en-AU')}. Win councillors and the party will have branches, and candidates, across the country for the general election.`
    : `${choice === 'all' ? `A nationwide campaign costs $${LOCAL_COST.all.toLocaleString('en-AU')}, more than the party and you have. ` : ''}${p.short} will stand in your home region only. Cost: $${LOCAL_COST.home.toLocaleString('en-AU')}.`;
}

/** Three months out (or, with `final`, on polling day): the parties without councillors decide; the player is asked. */
function decideForParties(s: GameState, final: boolean) {
  const id = JUR.nordic as NordicId | undefined;
  const L = localOf(s);
  if (!id || !L) return;
  const last = L.history[L.history.length - 1];
  const me = player(s);
  L.entrants ??= {};
  for (const p of Object.values(s.parties)) {
    if (p.defunct || p.id === 'IND' || p.id === 'OTH' || last.municipal.parties[p.id] || L.entrants[p.id]) continue;
    if (p.id === me.party) continue;
    const { now } = nationalShift(s, id, p.id);
    if (now >= 1.5) L.entrants[p.id] = 'all';
    else if (now >= 0.5) L.entrants[p.id] = 'home';
  }
  const mine = s.parties[me.party];
  if (!mine || me.party === 'IND') return;
  const est = !!last.municipal.parties[me.party];
  if (final) {
    // nobody decided: an established party campaigns as usual, a new one stands where its members are
    if (L.plan === undefined && !est) {
      const { now } = nationalShift(s, id, me.party);
      if (now >= 0.5 && payLocal(s, me.party, LOCAL_COST.home)) {
        L.entrants[me.party] = 'home';
        L.plan = 'home';
      }
    }
    return;
  }
  const leads = s.leaders[me.party === 'LNP' ? 'LIB' : me.party] === me.id;
  const noLeader = !s.people[s.leaders[me.party] ?? ''];
  const W = id === 'kh' ? 'commune elections' : 'local elections';
  const org = s.partyOrg?.[me.party];
  const funds = `Head office has $${Math.max(0, Math.round(org?.funds ?? 0)).toLocaleString('en-AU')} and you can put in $${Math.max(0, Math.round(s.player.money)).toLocaleString('en-AU')} of your own.`;
  if (leads || (noLeader && mine.custom)) {
    msg(s, {
      from: s.chiefOfStaffId,
      title: est ? `Three months to the ${W}: how hard do we fight?` : `Three months to the ${W}: do we stand?`,
      kind: 'challenge', eventId: 'localContest', popup: true,
      body: est
        ? `The ${W} are on ${fmtLong(L.next)}. ${mine.name} has councillors to defend. A full campaign in every council costs $${LOCAL_COST.all.toLocaleString('en-AU')}. ${funds}`
        : `The ${W} are on ${fmtLong(L.next)}. ${mine.name} has no councillors yet. Standing for every council costs $${LOCAL_COST.all.toLocaleString('en-AU')}; your home region alone costs $${LOCAL_COST.home.toLocaleString('en-AU')}. ${funds}\n\nCouncillors across the country give the party branches everywhere: it can then stand in every constituency at the general election without having to find and pay for each list, its membership grows, and the national polls take it more seriously.`,
      choices: est
        ? [
            { id: 'all', label: 'A full campaign in every council', hint: `$${LOCAL_COST.all.toLocaleString('en-AU')}: about +0.6 points` },
            { id: 'home', label: 'The usual campaign', hint: 'No extra cost' },
            { id: 'none', label: 'Hold the money back', hint: 'About −0.8 points: councillors lost' },
          ]
        : [
            { id: 'all', label: 'Stand for every council', hint: `$${LOCAL_COST.all.toLocaleString('en-AU')}: nationwide support, and branches for the general election` },
            { id: 'home', label: 'Stand in your home region only', hint: `$${LOCAL_COST.home.toLocaleString('en-AU')}: a foothold, about a fifth of the vote` },
            { id: 'none', label: 'Sit these elections out', hint: 'No cost, no councillors' },
          ],
    });
  } else if (!est) {
    // someone else leads: the party decides for itself, and the player is told
    const { now } = nationalShift(s, id, me.party);
    const plan: 'all' | 'home' | undefined = now >= 1.5 ? 'all' : now >= 0.5 ? 'home' : undefined;
    if (plan) L.entrants[me.party] = plan;
    L.plan = plan ?? 'none';
    msg(s, { from: s.chiefOfStaffId, title: `The ${W}: ${mine.short} ${plan === 'all' ? 'will stand everywhere' : plan === 'home' ? 'will stand in a few councils' : 'will not stand'}`, kind: 'info', body: `The ${W} are on ${fmtLong(L.next)}. The party's leadership has decided ${plan === 'all' ? 'to put up lists for every council' : plan === 'home' ? 'to stand only where it has members' : 'not to stand'}. As leader, the decision would be yours.` });
  }
}
const fmtLong = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export const LOCAL_RESOLVERS: Record<string, (s: GameState, rng: unknown, choice: string) => string> = {
  localContest: (s, _rng, choice) => setLocalPlan(s, choice === 'all' || choice === 'home' ? choice : 'none'),
};

/** The player's local campaign: days in the councils' streets and squares. */
export function localCampaign(s: GameState, strength: number) {
  const L = localOf(s);
  if (!L) return 0;
  const p = player(s).party;
  const add = Math.min(1.5 - (L.push[p] ?? 0), strength);
  L.push[p] = (L.push[p] ?? 0) + Math.max(0, add);
  return Math.max(0, add);
}
/** Days until the next local elections (or undefined outside the Nordic games). */
export function daysToLocal(s: GameState) {
  const L = localOf(s);
  if (!L) return undefined;
  return Math.round((Date.parse(L.next) - Date.parse(s.date)) / 86400000);
}
