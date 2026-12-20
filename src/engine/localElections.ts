// The Nordic local elections, run beside the national game. On polling day each party's local vote
// moves from its last local result with its national polling since then (and the player's own local
// campaign), the councils' seats follow the vote, the municipal map changes hands where a party's
// tide is strongest, and the big councils' leaders change with their councils.
import { HERITAGE_NAMES } from '../data/heritageNames';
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
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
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
  // the municipal map: a council changes hands where its largest party fell back and a party big enough to
  // lead a council gained on it; a few change for local reasons of their own (a split, a popular mayor)
  const nowPct = (p: string) => municipal.parties[p]?.pct ?? 0;
  const move = (p: string) => nowPct(p) - (last.municipal.parties[p]?.pct ?? 0);
  const big = Object.keys(municipal.parties).filter((p) => p !== 'OTH' && nowPct(p) >= 5);
  const pickBy = (list: string[], w: (p: string) => number, key: string) => {
    const tot = list.reduce((a, p) => a + Math.max(0, w(p)), 0);
    if (tot <= 0) return undefined;
    let x = hash(key) * tot;
    for (const p of list) {
      x -= Math.max(0, w(p));
      if (x <= 0) return p;
    }
    return list[list.length - 1];
  };
  const munis = last.munis?.map((w, i) => {
    const rivals = big.filter((c) => c !== w);
    const c = pickBy(rivals, (p) => Math.max(0, move(p) - move(w)) * nowPct(p), `${s.date}|rival|${i}`);
    if (c && hash(`${s.date}|muni|${i}`) < Math.min(0.5, 0.045 * (move(c) - move(w)) * Math.min(1.2, nowPct(c) / 12))) return c;
    const other = pickBy(rivals.filter((p) => nowPct(p) >= 8), nowPct, `${s.date}|local|${i}`);
    return other && hash(`${s.date}|churn|${i}`) < 0.04 ? other : w;
  });
  // the big councils: the leader changes with the parties' fortunes there
  const pool = HERITAGE_NAMES[{ no: 'Norwegian', se: 'Swedish', dk: 'Danish', fi: 'Finnish', kh: 'Khmer' }[id]] ?? HERITAGE_NAMES['Anglo-Australian'];
  const newName = (key: string) => {
    const h = Math.floor(hash(key) * 1e9);
    const first = (h % 2 ? pool.f : pool.m)[(h >>> 2) % (h % 2 ? pool.f : pool.m).length];
    return `${first} ${pool.last[(h >>> 9) % pool.last.length]}`;
  };
  const offices: LocalOffice[] = last.offices.map((o, i) => {
    const best = pickBy(big.filter((c) => c !== o.party && nowPct(c) >= 8), (p) => Math.max(0, move(p) - move(o.party)) * nowPct(p), `${s.date}|offrival|${i}`);
    const edge = best ? move(best) - move(o.party) : 0;
    if (best && edge > 1.2 && hash(`${s.date}|off|${i}`) < Math.min(0.7, edge * 0.09)) return { ...o, party: best, name: newName(`${s.date}|offname|${i}`) };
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
  // the count is offered as an election night of its own (Elected TV or the Elected Times)
  if (!s.flags.playerAway && !s.flags.spectator) s.localNight = { date: res.date, at: L.history.length - 1 };
  msg(s, {
    from: s.chiefOfStaffId,
    title: `The local elections: ${s.parties[me.party]?.short ?? me.party} ${pp ? `${pp.pct.toFixed(1)}%` : 'not standing'}`,
    body: `The councils have been elected. ${line}.\n\n${pp ? `Your party won ${pp.pct.toFixed(1)}% (${last.municipal.parties[me.party] ? `${mine >= 0 ? 'up' : 'down'} ${Math.abs(mine).toFixed(1)} on last time` : 'its first local elections'}) and ${pp.seats.toLocaleString()} municipal councillors.` : myPlan === 'none' ? 'Your party did not stand.' : ''}${built.includes(me.party) ? ` With councillors elected across the country, ${s.parties[me.party].name} now has branches everywhere: it will ${JUR.listPR ? 'file a list in every constituency' : 'stand in every seat'} at the general election, and its membership has grown.` : pp && myPlan === 'home' ? ' Standing in one region kept the cost down, but the party still has no organisation in the rest of the country.' : ''} ${fullName(me)}, the national campaign starts from here.`,
    kind: 'info',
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

// ---------------------------------------------------------------- the local election night: what happened, and what it means
export interface LocalRow {
  party: string;
  pct: number;
  seats: number;
  /** change on the last local elections (undefined for a party standing for the first time) */
  dPct?: number;
  dSeats?: number;
}
export interface LocalAnalysis {
  label: string;
  date: string;
  prevYear?: string;
  municipal: LocalRow[];
  regional: LocalRow[];
  tierNames: { municipal: string; regional: string };
  seats: { municipal: number; regional: number };
  /** councils that changed hands on the municipal map, where there is one */
  flips: { i: number; name: string; from: string; to: string }[];
  mapped: number;
  offices: (LocalOffice & { was?: string })[];
  headline: string;
  dek: string;
  /** the analysis: what the result means */
  points: { h: string; text: string }[];
  /** what the panel says, by who says it */
  quotes: { who: 'analyst' | 'editor' | 'gov' | 'opp' | 'local'; text: string }[];
  govParties: string[];
  govSwing: number;
}
const rowsOf = (t: LocalTier, prev?: LocalTier): LocalRow[] =>
  Object.entries(t.parties)
    .map(([party, r]) => ({ party, pct: r.pct, seats: r.seats, dPct: prev?.parties[party] ? r.pct - prev.parties[party].pct : undefined, dSeats: prev?.parties[party] ? r.seats - prev.parties[party].seats : undefined }))
    .sort((a, b) => (a.party === 'OTH' ? 1 : b.party === 'OTH' ? -1 : b.pct - a.pct));

/** A local election result read against the one before it, with the commentary. */
export function localAnalysis(s: GameState, at?: number): LocalAnalysis | undefined {
  const id = JUR.nordic as NordicId | undefined;
  const L = localOf(s);
  if (!id || !L) return undefined;
  const i = at ?? L.history.length - 1;
  const res = L.history[i];
  const prev = L.history[i - 1];
  if (!res) return undefined;
  const nm = (p: string) => (p === 'OTH' ? 'others' : s.parties[p]?.short ?? p);
  const full = (p: string) => (p === 'OTH' ? 'the smaller lists' : s.parties[p]?.name ?? p);
  const municipal = rowsOf(res.municipal, prev?.municipal);
  const regional = rowsOf(res.regional, prev?.regional);
  const real = municipal.filter((r) => r.party !== 'OTH');
  const top = real[0];
  const second = real[1];
  const moved = real.filter((r) => r.dPct !== undefined);
  const gainer = [...moved].sort((a, b) => (b.dPct ?? 0) - (a.dPct ?? 0))[0];
  const loser = [...moved].sort((a, b) => (a.dPct ?? 0) - (b.dPct ?? 0))[0];
  const entrants = real.filter((r) => r.dPct === undefined && prev);
  const geo = LOCAL_GEO[id];
  const flips = (res.munis ?? []).flatMap((w, k) => (prev?.munis && prev.munis[k] && prev.munis[k] !== w ? [{ i: k, name: geo?.munis[k]?.n || `Council ${k + 1}`, from: prev.munis[k], to: w }] : []));
  const offices = res.offices.map((o, k) => ({ ...o, was: prev?.offices[k] && prev.offices[k].party !== o.party ? prev.offices[k].party : undefined }));
  const govParties = [s.government.party, ...(s.government.partners ?? [])].filter((p) => res.municipal.parties[p]);
  const govSwing = govParties.reduce((a, p) => a + (municipal.find((r) => r.party === p)?.dPct ?? 0), 0);
  const oppParty = s.government.oppParty ?? (s.government.bloc === 'labor' ? 'LIB' : 'ALP');
  const opp = municipal.find((r) => r.party === oppParty);
  const W = id === 'kh' ? 'commune elections' : 'local elections';
  const me = player(s);
  const mine = municipal.find((r) => r.party === me.party);
  const months = Math.max(0, Math.round((Date.parse(s.electionDate) - Date.parse(res.date)) / (86400000 * 30.4)));
  const pts = (x: number) => `${Math.abs(x).toFixed(1)} point${Math.abs(x).toFixed(1) === '1.0' ? '' : 's'}`;
  const sgn = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`;

  const headline = `${full(top.party)} ${top.dPct !== undefined && top.dPct < -1.5 ? 'still largest in the councils despite losses' : 'largest party in the councils'}${gainer && gainer.party !== top.party && (gainer.dPct ?? 0) >= 1 ? `; gains for ${nm(gainer.party)}` : loser && (loser.dPct ?? 0) <= -1 && loser.party !== top.party ? `; losses for ${nm(loser.party)}` : ''}`;
  const dek = `${nm(top.party)} ${top.pct.toFixed(1)}%${second ? `, ${nm(second.party)} ${second.pct.toFixed(1)}%` : ''}.${gainer && (gainer.dPct ?? 0) >= 0.5 ? ` Biggest gain: ${nm(gainer.party)}, up ${pts(gainer.dPct ?? 0)}.` : ''}${loser && (loser.dPct ?? 0) <= -0.5 ? ` Biggest loss: ${nm(loser.party)}, down ${pts(loser.dPct ?? 0)}.` : ''}${flips.length ? ` ${flips.length} council${flips.length === 1 ? '' : 's'} changed hands.` : ''}`;

  const points: LocalAnalysis['points'] = [];
  // the government
  if (govParties.length && prev) {
    const names = govParties.map(nm).join(', ');
    points.push({
      h: 'The government',
      text: govSwing <= -2
        ? `A bad night for the government. ${govParties.length > 1 ? `Its parties (${names}) lost ${pts(govSwing)} between them` : `${names} lost ${pts(govSwing)}`} on the last ${W}: voters used the councils to send a message. ${months >= 6 ? `With ${months} months to the general election there is time to recover, but` : 'With the general election close,'} its members will read these numbers closely.`
        : govSwing >= 1.5
          ? `The government comes out stronger. ${govParties.length > 1 ? `Its parties (${names}) gained ${pts(govSwing)} between them` : `${names} gained ${pts(govSwing)}`}: unusual for a party in office, and a sign its national standing is holding.`
          : `A steady night for the government. ${govParties.length > 1 ? `Its parties (${names}) moved ${sgn(govSwing)} between them` : `${names} moved ${sgn(govSwing)}`}: no reward, and no revolt either.`,
    });
  }
  // the opposition
  if (opp && prev) {
    points.push({
      h: 'The opposition',
      text: (opp.dPct ?? 0) >= 1.5
        ? `${full(oppParty)} gained ${pts(opp.dPct ?? 0)} and ${Math.max(0, opp.dSeats ?? 0).toLocaleString()} councillors. That is the kind of local result an opposition needs before it can talk about government.`
        : (opp.dPct ?? 0) <= -1.5
          ? `${full(oppParty)} went backwards, down ${pts(opp.dPct ?? 0)}. An opposition that cannot gain in council elections has a problem its leader will be asked about tomorrow.`
          : `${full(oppParty)} stood still (${sgn(opp.dPct ?? 0)}). The government’s troubles, such as they are, went to other parties.`,
    });
  }
  // the winners and the losers
  if (gainer && (gainer.dPct ?? 0) >= 0.8)
    points.push({ h: 'Gains', text: `The night’s winner: ${full(gainer.party)}, on ${gainer.pct.toFixed(1)}%, up ${pts(gainer.dPct ?? 0)}, with ${gainer.seats.toLocaleString()} councillors (${(gainer.dSeats ?? 0) >= 0 ? '+' : '−'}${Math.abs(gainer.dSeats ?? 0).toLocaleString()}).${moved.filter((r) => (r.dPct ?? 0) >= 0.8 && r.party !== gainer.party).length ? ` Also up: ${moved.filter((r) => (r.dPct ?? 0) >= 0.8 && r.party !== gainer.party).map((r) => `${nm(r.party)} ${sgn(r.dPct ?? 0)}`).join(', ')}.` : ''}` });
  if (loser && (loser.dPct ?? 0) <= -0.8)
    points.push({ h: 'Losses', text: `The worst of the night went to ${full(loser.party)}: ${loser.pct.toFixed(1)}%, down ${pts(loser.dPct ?? 0)}, and ${Math.abs(Math.min(0, loser.dSeats ?? 0)).toLocaleString()} councillors gone.${moved.filter((r) => (r.dPct ?? 0) <= -0.8 && r.party !== loser.party).length ? ` Also down: ${moved.filter((r) => (r.dPct ?? 0) <= -0.8 && r.party !== loser.party).map((r) => `${nm(r.party)} ${sgn(r.dPct ?? 0)}`).join(', ')}.` : ''}` });
  if (entrants.length)
    points.push({ h: 'New in the councils', text: `${entrants.map((r) => `${full(r.party)} (${r.pct.toFixed(1)}%, ${r.seats.toLocaleString()} councillors)`).join('; ')} stood for the first time. Councillors are an organisation: members, offices and candidates for the general election.` });
  if (flips.length) {
    const byTo: Record<string, number> = {};
    for (const f of flips) byTo[f.to] = (byTo[f.to] ?? 0) + 1;
    points.push({ h: 'Councils changing hands', text: `${flips.length} of ${res.munis?.length ?? 0} councils have a new largest party: ${Object.entries(byTo).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${nm(p)} takes ${n}`).join(', ')}.${offices.some((o) => o.was) ? ` In the big cities: ${offices.filter((o) => o.was).map((o) => `${o.area} goes from ${nm(o.was!)} to ${nm(o.party)}`).join('; ')}.` : ''}` });
  }
  // against the national polls
  const gaps = real
    .map((r) => ({ p: r.party, local: r.pct, poll: nationalShift(s, id, r.party).now }))
    .filter((x) => x.poll > 0)
    .sort((a, b) => Math.abs(b.local - b.poll) - Math.abs(a.local - a.poll));
  if (gaps[0] && Math.abs(gaps[0].local - gaps[0].poll) >= 2)
    points.push({ h: 'Local and national', text: `Council votes are not a general election: local lists, local names and a lower turnout. ${nm(gaps[0].p)} polled ${gaps[0].local.toFixed(1)}% in the councils against ${gaps[0].poll.toFixed(1)}% in the national polls${gaps[1] && Math.abs(gaps[1].local - gaps[1].poll) >= 2 ? `; ${nm(gaps[1].p)} ${gaps[1].local.toFixed(1)}% against ${gaps[1].poll.toFixed(1)}%` : ''}. The direction of the swing is the part that carries over.` });
  if (id === 'kh') points.push({ h: 'The ruling party', text: `The commune councils choose the Senate and the provincial councils, and the chiefs run the paperwork every voter needs. ${(res.municipal.parties.LIB?.seats ?? 0).toLocaleString()} of the ${res.municipal.seats.toLocaleString()} councillors belong to ${nm('LIB')}: whatever the vote share, that network is what the opposition is up against in the general election.` });
  if (mine)
    points.push({ h: `What it means for ${nm(me.party)}`, text: mine.dPct === undefined ? `Your party's first council elections: ${mine.pct.toFixed(1)}% and ${mine.seats.toLocaleString()} councillors. ${mine.seats > 0 ? 'Every councillor is a local name and a branch for the general election.' : 'No councillors this time: the vote is there to build on.'}` : mine.dPct >= 1 ? `Up ${pts(mine.dPct)} to ${mine.pct.toFixed(1)}%, with ${mine.seats.toLocaleString()} councillors. Expect a lift in the party room and a little more hearing in the national press.` : mine.dPct <= -1 ? `Down ${pts(mine.dPct)} to ${mine.pct.toFixed(1)}%. Councillors who lost their seats will want to know why; so will the party room.` : `Steady on ${mine.pct.toFixed(1)}% (${sgn(mine.dPct)}), with ${mine.seats.toLocaleString()} councillors.` });

  const quotes: LocalAnalysis['quotes'] = [
    { who: 'analyst', text: `The largest party in the councils: ${nm(top.party)} on ${top.pct.toFixed(1)}%${top.dPct !== undefined ? `, ${top.dPct >= 0 ? 'up' : 'down'} ${pts(top.dPct)} on last time` : ''}.` },
    ...(gainer && (gainer.dPct ?? 0) >= 0.8 ? [{ who: 'analyst' as const, text: `The swing of the night is to ${nm(gainer.party)}: ${sgn(gainer.dPct ?? 0)} points and ${Math.abs(gainer.dSeats ?? 0).toLocaleString()} more councillors.` }] : []),
    ...(prev && govParties.length ? [{ who: 'editor' as const, text: govSwing <= -2 ? `Governments lose council seats mid-term, but ${pts(govSwing)} is more than the usual protest. This will be raised in the party room.` : govSwing >= 1.5 ? `A government gaining in local elections is rare. The opposition has questions to answer tonight, not the Prime Minister.` : `Nothing here changes the national picture. Both sides will claim it, and neither will be quite wrong.` }] : []),
    ...(prev && govParties.length ? [{ who: 'gov' as const, text: govSwing <= -2 ? `These were local contests fought on local issues. We hear the message, and we will keep doing the job we were elected to do.` : `People have looked at what we are doing and backed their local candidates. We take nothing for granted.` }] : []),
    ...(opp && prev ? [{ who: 'opp' as const, text: (opp.dPct ?? 0) >= 1 ? `Town by town, people have voted for change. The government should listen: this is what the country thinks of it.` : `We held our ground in a difficult election, and we have councillors in every part of the country to build on.` }] : []),
    ...(flips.length ? [{ who: 'local' as const, text: `${flips.length} council${flips.length === 1 ? ' has' : 's have'} changed hands tonight${flips[0] && !/^Council \d+$/.test(flips[0].name) ? `, ${flips.slice(0, 3).map((f) => `${f.name} to ${nm(f.to)}`).join(', ')} among them` : ''}. New mayors, new budgets, new coalitions in the town halls.` }] : []),
    ...(loser && (loser.dPct ?? 0) <= -1.5 ? [{ who: 'editor' as const, text: `${nm(loser.party)}: down ${pts(loser.dPct ?? 0)}. Losing councillors means losing the people who knock on doors at the general election.` }] : []),
    { who: 'analyst', text: `${months >= 2 ? `${months} months to the general election` : 'The general election is only weeks away'}. Local results exaggerate protest and reward local names, but the direction of travel is real.` },
  ];
  return { label: res.label, date: res.date, prevYear: prev?.date.slice(0, 4), municipal, regional, tierNames: { municipal: res.municipal.name, regional: res.regional.name }, seats: { municipal: res.municipal.seats, regional: res.regional.seats }, flips, mapped: res.munis?.length ?? 0, offices, headline, dek, points, quotes, govParties, govSwing };
}
