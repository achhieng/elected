// Commitments: lobby groups, unions and crossbenchers can ask for specific legislation in
// return for their support. The player can promise to introduce a policy, or to vote for or
// against a bill. Kept promises pay out; broken ones cost trust and relationships.
import { CATALOGUE } from '../data/catalogue';
import { addVolunteers } from './nation';
import { leaves, fxItems } from '../data/policies';
import { addDays, fmtDate } from './setup';
import { clamp, money, msg, news, player } from './helpers';
import { fullName, newId } from './people';
import type { Bill, Commitment, GameState, Person } from './types';
import type { Rng } from './rng';

type Item = [policy: string, measure: string, option: number];

/** What each lobby group wants legislated, and what it wants stopped. */
const LOBBY_WANTS: { match: RegExp; want: Item[]; oppose: Item[] }[] = [
  { match: /mineral|resource|mining|petroleum/i, want: [['netZero', 'coal', 2], ['tradePolicy', 'fta', 1], ['futureMade', 'critical', 1]], oppose: [['resourcesTax', 'gas', 1], ['resourcesTax', 'gas', 2], ['resourcesTax', 'mining', 1], ['netZero', 'carbon', 1], ['netZero', 'coal', 1]] },
  { match: /business|roundtable|chamber|industry/i, want: [['industrialRelations', 'bargaining', 2], ['smallBusiness', 'redTape', 1], ['industrialRelations', 'casuals', 1], ['taxReform', 'index', 1]], oppose: [['taxReform', 'wealth', 1], ['wagesPolicy', 'minwage', 1], ['industrialRelations', 'bargaining', 1], ['skillsTafe', 'levy', 1]] },
  { match: /farm|agri|rural/i, want: [['regions', 'water', 1], ['agriculture', 'visa', 1], ['agriculture', 'livesheep', 1], ['regions', 'drought', 1]], oppose: [['agriculture', 'livesheep', 2], ['environmentProtection', 'epa', 1], ['netZero', 'carbon', 1]] },
  { match: /clean energy|renewab/i, want: [['cleanEnergy', 'cis', 1], ['cleanEnergy', 'transmission', 1], ['cleanEnergy', 'batteries', 1]], oppose: [['cleanEnergy', 'cis', 2], ['netZero', 'target', 2], ['cleanEnergy', 'nuclear', 2]] },
  { match: /property|developer|housing/i, want: [['housingSupply', 'incentives', 1], ['homeOwnership', 'deposit', 1], ['housingSupply', 'prefab', 1]], oppose: [['renters', 'cap', 1], ['renters', 'cap', 2], ['homeOwnership', 'foreign', 1]] },
  { match: /pharma|pharmacy/i, want: [['medicines', 'listings', 1], ['medicareRenewal', 'gps', 2]], oppose: [['medicines', 'dispensing', 1]] },
  { match: /clubs|hotel|hospitality/i, want: [['smallBusiness', 'energy', 1], ['wagesPolicy', 'penalty', 1]], oppose: [['preventive', 'gambling', 1], ['wagesPolicy', 'minwage', 1]] },
  { match: /climate|environment|conservation/i, want: [['netZero', 'target', 1], ['netZero', 'coal', 1], ['environmentProtection', 'epa', 1], ['netZero', 'safeguard', 1]], oppose: [['netZero', 'target', 2], ['netZero', 'coal', 2], ['evs', 'nves', 1]] },
  { match: /union|workers|ACTU|nurses|teachers/i, want: [['wagesPolicy', 'minwage', 1], ['industrialRelations', 'gig', 1], ['skillsTafe', 'tafe', 1], ['hospitals', 'nurses', 1]], oppose: [['industrialRelations', 'abcc', 1], ['wagesPolicy', 'penalty', 1], ['wagesPolicy', 'minwage', 2]] },
];

export function itemText(it: Item) {
  const pol = CATALOGUE.find((c) => c.id === it[0]);
  const m = pol?.measures.find((x) => x.id === it[1]);
  const o = m?.options[it[2]];
  return pol && m && o ? `${pol.name}: ${o.label.charAt(0).toLowerCase()}${o.label.slice(1)}` : 'their policy';
}

export function billHas(b: Bill, it: Item) {
  return leaves(b.area, b.provisions ?? {}).some((l) => l.area.id === it[0] && (fxItems(l.area, l.prov) ?? []).some((x) => x.provision === it[1] && l.prov[it[1]] === it[2]));
}

/** The bill a group has asked the player to introduce, ready to load into the bill wizard. */
export function commitmentBill(s: GameState, c: Commitment) {
  if (c.kind !== 'introduce' || !c.policy || c.measure === undefined || c.option === undefined) return undefined;
  const pol = CATALOGUE.find((x) => x.id === c.policy);
  const m = pol?.measures.find((x) => x.id === c.measure);
  const o = m?.options[c.option];
  if (!pol || !m || !o) return undefined;
  const tabled = s.bills.find((b) => active(b) && b.playerBill && billHas(b, [c.policy!, c.measure!, c.option!]));
  return {
    picks: { [pol.id]: { [m.id]: c.option } },
    title: `${pol.name} Amendment (${o.label.replace(/[.,;:].*$/, '').slice(0, 48)}) Bill`,
    note: `Drafted for ${c.fromName}. Keep "${m.label}" set to "${o.label}" to honour your commitment.`,
    tabled,
  };
}

const active = (b: Bill) => ['introduced', 'debate', 'committee'].includes(b.stage);

/** What a lobby group or union will ask of the player. */
export function lobbyAsk(s: GameState, rng: Rng, org: Person): Omit<Commitment, 'id' | 'status' | 'made'> {
  const name = org.org ?? org.office ?? fullName(org);
  const wants = LOBBY_WANTS.find((w) => w.match.test(name)) ?? LOBBY_WANTS[org.kind === 'unionist' ? 8 : 1];
  const big = 15000 + rng.int(0, 6) * 5000;
  const reward = { money: big, volunteers: org.kind === 'unionist' ? 40 : 10 };
  // a bill already before Parliament comes first
  for (const b of s.bills.filter(active)) {
    const opp = wants.oppose.find((it) => billHas(b, it));
    if (opp) return { from: org.id, fromName: name, kind: 'oppose', billId: b.id, text: `Vote against the ${b.title}`, due: addDays(s.date, 70), reward };
    const sup = wants.want.find((it) => billHas(b, it));
    if (sup) return { from: org.id, fromName: name, kind: 'support', billId: b.id, text: `Vote for the ${b.title}`, due: addDays(s.date, 70), reward };
  }
  const it = rng.pick(wants.want);
  return { from: org.id, fromName: name, kind: 'introduce', policy: it[0], measure: it[1], option: it[2], text: `Bring forward legislation: ${itemText(it)}`, due: addDays(s.date, 182), reward: { money: Math.round(big * 1.5), volunteers: reward.volunteers * 2 } };
}

/** A crossbencher's price for their vote: one of their own policies. */
export function crossbenchAsk(s: GameState, unit: string): Omit<Commitment, 'id' | 'status' | 'made'> | null {
  const party = s.parties[unit];
  const person = party ? undefined : s.people[unit];
  const econ = party?.econ ?? 0;
  const social = party?.social ?? 0;
  let best: { it: Item; sc: number } | null = null;
  const seed = [...unit].reduce((a, c) => a + c.charCodeAt(0), 0);
  CATALOGUE.forEach((pol, pi) =>
    pol.measures.forEach((m) =>
      m.options.forEach((o, oi) => {
        if (oi === m.cur) return;
        const sc = -Math.abs((o.e ?? 0) - econ / 10) - Math.abs((o.s ?? 0) - social / 10) * 0.8 + (((seed * 31 + pi * 7 + oi) % 13) / 13) * 0.4 + (person && (o.grp?.reg ?? 0) > 0 ? 0.2 : 0);
        if (!best || sc > best.sc) best = { it: [pol.id, m.id, oi], sc };
      }),
    ),
  );
  if (!best) return null;
  const it = (best as { it: Item }).it;
  return { from: unit, fromName: party?.name ?? (person ? fullName(person) : unit), kind: 'introduce', policy: it[0], measure: it[1], option: it[2], text: `Bring forward legislation: ${itemText(it)}`, due: addDays(s.date, 182), reward: {} };
}

export function addCommitment(s: GameState, c: Omit<Commitment, 'id' | 'status' | 'made'>, upfront = 0.5) {
  const full: Commitment = { ...c, id: newId(s, 'cm'), status: 'open', made: s.date };
  (s.player.commitments = s.player.commitments ?? []).push(full);
  const now = { money: Math.round((c.reward.money ?? 0) * upfront), volunteers: Math.round((c.reward.volunteers ?? 0) * upfront) };
  s.player.money += now.money;
  addVolunteers(s, now.volunteers);
  if (now.money) s.player.scandalRisk += 1.5;
  s.player.promises.push(`${c.text} (for ${c.fromName})`);
  return full;
}

function keep(s: GameState, c: Commitment) {
  c.status = 'kept';
  const rest = { money: Math.round((c.reward.money ?? 0) * 0.5), volunteers: Math.round((c.reward.volunteers ?? 0) * 0.5) };
  s.player.money += rest.money;
  addVolunteers(s, rest.volunteers);
  const who = s.people[c.from];
  if (who) who.warmth = clamp(who.warmth + 15, -100, 100);
  s.player.stats.integrity = clamp(s.player.stats.integrity + 1, 0, 100);
  msg(s, { from: s.chiefOfStaffId, title: `Promise kept: ${c.fromName}`, body: `You delivered on "${c.text}". ${c.fromName} is pleased${rest.money ? ` and has sent the rest of its support: ${money(rest.money)}${rest.volunteers ? ` and ${rest.volunteers} volunteers` : ''}` : ''}.`, kind: 'info' });
}

function breakIt(s: GameState, c: Commitment, why: string) {
  c.status = 'broken';
  const who = s.people[c.from];
  if (who) who.warmth = clamp(who.warmth - 35, -100, 100);
  s.player.stats.integrity = clamp(s.player.stats.integrity - 4, 0, 100);
  if (s.parties[c.from]) s.player.stats.recognition = Math.max(0, s.player.stats.recognition - 1);
  msg(s, { from: s.chiefOfStaffId, title: `Promise broken: ${c.fromName}`, body: `${why} ${c.fromName} feels let down and will remember it.`, kind: 'info' });
  if ((c.reward.money ?? 0) > 20000 || s.parties[c.from]) news(s, { outlet: 'The National Ledger', headline: `${c.fromName} accuses ${fullName(player(s))} of breaking a promise`, tone: 'bad', about: [s.player.personId] });
}

/** A bill the player brought forward (any route) may fulfil promises to introduce legislation. */
export function checkIntroduced(s: GameState, b: Bill) {
  for (const c of s.player.commitments ?? []) {
    if (c.status !== 'open' || c.kind !== 'introduce' || !c.policy) continue;
    if (billHas(b, [c.policy, c.measure!, c.option!])) keep(s, c);
  }
}

/** The player's vote on a bill may keep or break promises. */
export function checkVote(s: GameState, b: Bill, vote: 'A' | 'N' | 'X' | undefined) {
  for (const c of s.player.commitments ?? []) {
    if (c.status !== 'open' || c.billId !== b.id || !vote) continue;
    if ((c.kind === 'support' && vote === 'A') || (c.kind === 'oppose' && vote === 'N')) keep(s, c);
    else breakIt(s, c, `You voted ${vote === 'A' ? 'for' : vote === 'N' ? 'against' : 'neither way on'} the ${b.title}.`);
  }
}

export function commitmentsWeekly(s: GameState) {
  for (const c of s.player.commitments ?? []) {
    if (c.status !== 'open') continue;
    if (c.billId) {
      const b = s.bills.find((x) => x.id === c.billId);
      if (b && !active(b) && !b.house) c.status = 'kept'; // the bill lapsed before a vote: no harm done
      continue;
    }
    if (c.due < s.date) breakIt(s, c, `You promised to "${c.text.toLowerCase()}" by ${fmtDate(c.due)} and did not.`);
  }
}
