// The caucus (the party room): every member of the parliamentary party meets after each quarterly
// report, and in between whenever the party has legislation to sign off.
//
// The agenda: the leader's report (a player leader chooses how to address the room), legislation the
// party wants to take into Parliament (every bill needs the room's approval first, and once approved
// the whole party is bound to vote for it), motions moved by members, and the player's own item: a
// policy motion, a local issue, or a word for or against the leadership. Votes are counted member by
// member from faction, ideology and loyalty, moved by the speeches made in the room.
import { partyRoomOf } from './party';
import { ideologyOf } from './ideology';
import { addDays, fmtDate } from './setup';
import { fullName, newId, addHistory } from './people';
import { clamp, isMP, log, msg, news, partyName, player, practise, skill, inGovernment, withRng } from './helpers';
import { coolPlot, destabEvent } from './destab';
import { JUR } from './jur';
import { SEAT_BY_ID, lastFederal } from './model';
import { blocOf, ISSUES } from '../data/parties';
import type { Bill, GameState, Person } from './types';
import type { Rng } from './rng';

export type MotionType = 'policy' | 'leaks' | 'review' | 'reform';
export type SpeechChoice = 'rally' | 'straight' | 'leakers' | 'listen';
export type MyItem = 'policy' | 'local' | 'concerns' | 'backLeader' | 'unity' | 'pass';
export interface CaucusItem {
  id: string;
  kind: 'report' | 'bill' | 'motion' | 'mine';
  title: string;
  text: string;
  movedBy?: string;
  billId?: string;
  motion?: { type: MotionType; issue?: string; dir?: number };
  /** where the leadership stands */
  leaderStance?: 'for' | 'against' | 'neutral';
  /** the speeches made in the room, for (+) or against (−) */
  swing: number;
  /** one speech on each side from the floor */
  speakers?: { for?: string; against?: string };
  spoke?: 'for' | 'against';
  playerVote?: 'yes' | 'no';
  result?: { yes: string[]; no: string[]; passed: boolean };
  outcome?: string;
  done?: boolean;
}
export interface Caucus {
  id: string;
  date: string;
  party: string;
  name: string;
  kind: 'quarterly' | 'special';
  /** everyone in the room, front row first */
  room: string[];
  items: CaucusItem[];
  step: number;
  summary: string[];
  done?: boolean;
}

const keyOf = (party: string) => (party === 'LNP' ? 'LIB' : party);
const norm = (x: number) => 1 / (1 + Math.exp(-1.7 * x));
/** Labor, the Greens and every New Zealand party meet as a caucus; the Coalition parties as a party room. */
export function caucusName(party: string) {
  if (JUR.mmp) return 'Caucus';
  return ['LIB', 'LNP', 'NAT', 'CLP'].includes(party) ? 'Party Room' : 'Caucus';
}
const weeksSince = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / (7 * 864e5);

/** The player's party room, if they sit in one big enough to meet. */
export function myRoom(s: GameState) {
  const me = player(s);
  if (!me || !isMP(s, me) || !me.party || me.party === 'IND' || s.phase !== 'term' || s.flags.spectator) return undefined;
  const key = keyOf(me.party);
  const room = partyRoomOf(s, key);
  return room.length >= 4 ? { key, room } : undefined;
}

/** A bill the player's party must take through its caucus before it goes any further. */
export function needsCaucus(s: GameState, b: Bill) {
  if (b.budget || !b.area) return false;
  const r = myRoom(s);
  return !!r && keyOf(b.party) === r.key;
}

// ---------------------------------------------------------------- the left–right lean of a member
const leftness = (p: { econ: number; social: number }) => -(p.econ * 0.65 + p.social * 0.35) / 10;
function memberLean(s: GameState, p: Person) {
  const i = ideologyOf(p.beliefs);
  const fac = s.parties[p.party]?.factions.find((f) => f.id === p.faction);
  return fac ? (leftness(i) + leftness(fac)) / 2 : leftness(i);
}

const POLICY: Record<string, [string, string]> = {
  economy: ['That caucus calls for a jobs guarantee and a national industry plan', 'That the party commits to returning the Budget to surplus before any new spending'],
  health: ['That the party commits to bringing dental care into Medicare', 'That the party backs a bigger role for private health insurance'],
  education: ['That caucus calls for free TAFE and a fee-free first year of university', 'That the party commits to school choice and funding for independent schools'],
  climate: ['That the party commits to a higher 2035 emissions target', 'That the party backs new gas projects to bring power prices down'],
  housing: ['That caucus calls for a public housing build and limits on rent increases', 'That the party commits to abolishing stamp duty for first home buyers'],
  immigration: ['That the party commits to a faster path to permanent residency', 'That caucus calls for lower permanent migration numbers'],
  crime: ['That the party backs justice reinvestment over new prisons', 'That caucus calls for tougher bail laws and mandatory sentencing'],
  defence: ['That the party commits to a review of the AUKUS submarine deal', 'That the party commits to defence spending of 3% of GDP'],
  transport: ['That the party commits to a high-speed rail authority', 'That caucus calls for a road-building package for the outer suburbs'],
  welfare: ['That caucus calls for a permanent rise in unemployment benefits', 'That the party commits to tougher mutual obligation requirements'],
};
/** New Zealand's versions. */
const POLICY_NZ: Record<string, [string, string]> = {
  economy: ['That caucus calls for a regional jobs fund and a national industry strategy', 'That the party commits to getting the books back to surplus before any new spending'],
  health: ['That the party commits to free dental care for under-30s', 'That the party backs more private delivery to clear surgery waitlists'],
  education: ['That caucus calls for fees-free tertiary study and free school lunches', 'That the party commits to charter schools and more choice for parents'],
  climate: ['That the party commits to a stronger 2035 emissions target and an end to oil and gas exploration', 'That the party backs lifting the ban on offshore oil and gas exploration'],
  housing: ['That caucus calls for a state housing build and limits on rent increases', 'That the party commits to freeing up land and cutting consenting red tape'],
  immigration: ['That the party commits to a faster path to residency for skilled migrants', 'That caucus calls for lower net migration numbers'],
  crime: ['That the party backs rehabilitation and youth programmes over new prisons', 'That caucus calls for tougher sentencing and an end to gang patches in public'],
  defence: ['That the party commits to New Zealand’s nuclear-free independent foreign policy', 'That the party commits to defence spending of 2% of GDP'],
  transport: ['That the party commits to light rail for Auckland and regional rail', 'That caucus calls for a new roads of national significance programme'],
  welfare: ['That caucus calls for benefits to rise with wages', 'That the party commits to tougher work obligations for jobseekers'],
};
/** The states have no say on defence or migration: a state caucus argues about other things. */
const STATE_ISSUES = ['economy', 'health', 'education', 'climate', 'housing', 'crime', 'transport', 'welfare'];
const POLICY_STATE: Record<string, [string, string]> = {
  economy: ['That caucus calls for a state jobs plan and local manufacturing contracts', 'That the party commits to a state Budget surplus before any new spending'],
  health: ['That the party commits to more nurses and an end to hospital ramping', 'That the party backs private operators to clear elective surgery waitlists'],
  education: ['That caucus calls for free TAFE and more teachers in public schools', 'That the party commits to more funding for independent schools'],
  climate: ['That the party commits to a 2035 state emissions target and more renewables', 'That the party backs new gas supply to keep power prices down'],
  housing: ['That caucus calls for a public housing build and limits on rent increases', 'That the party commits to abolishing stamp duty for first home buyers'],
  crime: ['That the party backs justice reinvestment over new prisons', 'That caucus calls for tougher bail laws and more police'],
  transport: ['That the party commits to a new rail line for the outer suburbs', 'That caucus calls for a road-building package for the outer suburbs'],
  welfare: ['That caucus calls for more funding for homelessness services', 'That the party commits to cutting payroll tax for small business'],
};
/** The issues a caucus in this parliament argues about. */
export function motionIssues() {
  return JUR.mmp ? Object.keys(POLICY_NZ) : JUR.state ? STATE_ISSUES : Object.keys(POLICY);
}
export function policyMotionText(issue: string, dir: number) {
  const bank = JUR.mmp ? POLICY_NZ : JUR.state ? POLICY_STATE : POLICY;
  const t = bank[issue] ?? POLICY[issue] ?? [`That the party adopts a stronger position on ${issue}`, `That the party takes a tougher line on ${issue}`];
  return dir > 0 ? t[0] : t[1];
}

// ---------------------------------------------------------------- building the agenda
function seating(s: GameState, key: string) {
  const room = partyRoomOf(s, key);
  const leader = s.leaders[key];
  const rank = (p: Person) => (p.id === leader ? -10 : p.portfolio ? 0 : p.senate ? 2 : 1);
  return room.sort((a, b) => rank(a) - rank(b) || (a.faction ?? '').localeCompare(b.faction ?? '') || a.last.localeCompare(b.last)).map((p) => p.id);
}
function pickMember(s: GameState, rng: Rng, ids: string[], pred: (p: Person) => boolean) {
  const pool = ids.map((id) => s.people[id]).filter((p): p is Person => !!p && !p.isPlayer && pred(p));
  return pool.length ? rng.pick(pool) : undefined;
}

/** Call a meeting of the player's caucus. */
export function callCaucus(s: GameState, rng: Rng, kind: 'quarterly' | 'special') {
  const r = myRoom(s);
  if (!r || s.caucus) return;
  // the player has switched caucus meetings off: the leadership takes the room's business through
  if (s.player.muteRequests?.caucus) {
    for (const b of s.bills) if (b.caucus?.status === 'pending' && keyOf(b.party) === r.key) b.caucus = { status: 'approved', date: s.date, party: r.key };
    s.flags.lastCaucus = s.date;
    return;
  }
  const { key } = r;
  const room = seating(s, key);
  const leader = s.people[s.leaders[key]];
  const me = player(s);
  const plot = s.plots?.[key];
  const items: CaucusItem[] = [];
  if (kind === 'quarterly' && leader)
    items.push({ id: newId(s, 'ci'), kind: 'report', title: "The Leader's Report", text: leader.isPlayer ? 'The room is waiting to hear from you. How will you address it?' : `${fullName(leader)} reports on the quarter${plot && plot.stage ? ', with the leadership talk hanging over the room' : ''}.`, swing: 0 });
  // legislation waiting on the room
  for (const b of s.bills.filter((x) => x.caucus?.status === 'pending' && keyOf(x.party) === key).slice(0, 4)) {
    const sp = s.people[b.sponsorId];
    items.push({
      id: newId(s, 'ci'),
      kind: 'bill',
      title: b.title,
      text: `${sp ? `${fullName(sp)} seeks` : 'The leadership seeks'} the ${caucusName(key).toLowerCase()}'s approval to take the ${b.title} into Parliament. ${b.purpose}`,
      billId: b.id,
      movedBy: sp?.id,
      leaderStance: b.government || sp?.id === leader?.id ? 'for' : 'neutral',
      swing: 0,
      speakers: { for: pickMember(s, rng, room, (p) => p.id !== sp?.id)?.id, against: pickMember(s, rng, room, (p) => !!b.rebels?.some((x) => x.faction === p.faction))?.id ?? pickMember(s, rng, room, () => true)?.id },
    });
  }
  // motions from the floor
  if (kind === 'quarterly' || rng.chance(0.4)) {
    const pool: CaucusItem[] = [];
    if (plot && plot.stage >= 1) {
      const mover = pickMember(s, rng, room, (p) => p.faction === leader?.faction && !p.portfolio);
      if (mover) pool.push(motion(s, 'leaks', mover, 'That this caucus condemns the leaking of its confidential discussions to the media', 'for'));
    }
    const lastE = [...s.elections].reverse().find((e) => e.kind === 'federal');
    const bloc = blocOf(key, s.parties) as string;
    const drop = lastE ? ((lastE.primary as Record<string, number>)[bloc] ?? 0) - ((s.national.primary as Record<string, number>)[bloc] ?? 0) : 0;
    if ((plot?.heat ?? 0) > 20 || drop > 2) {
      const mover = pickMember(s, rng, room, (p) => p.faction !== leader?.faction && p.ambition >= 5);
      if (mover) pool.push(motion(s, 'review', mover, "That caucus calls for a review of the party's direction and campaign strategy", 'against'));
    }
    const issue = rng.pick(motionIssues());
    const mover = pickMember(s, rng, room, (p) => !p.portfolio);
    if (mover) {
      const dir = memberLean(s, mover) >= leftness(s.parties[key]) ? 1 : -1;
      pool.push(motion(s, 'policy', mover, policyMotionText(issue, dir), rng.chance(0.55) ? 'against' : 'neutral', issue, dir));
    }
    if (rng.chance(0.25)) {
      const m2 = pickMember(s, rng, room, (p) => !p.portfolio);
      if (m2) pool.push(motion(s, 'reform', m2, 'That preselections be decided by a ballot of local party members', 'neutral'));
    }
    for (const m of pool.slice(0, kind === 'quarterly' ? 3 : 1)) {
      m.speakers = { for: m.movedBy, against: pickMember(s, rng, room, (p) => p.id !== m.movedBy && (m.leaderStance === 'against' ? p.faction === leader?.faction : true))?.id };
      items.push(m);
    }
  }
  if (!items.length) return;
  for (const it of items) if (it.kind === 'motion') it.text = roomWords(it.text, key);
  items.push({ id: newId(s, 'ci'), kind: 'mine', title: 'General Business', text: me.id === leader?.id ? 'Anything else from the chair before the room breaks?' : 'The chair asks if any member has anything to raise.', swing: 0 });
  s.caucus = { id: newId(s, 'cau'), date: s.date, party: key, name: caucusName(key), kind, room, items, step: 0, summary: [] };
  s.flags.lastCaucus = s.date;
}
/** "That caucus…" in a caucus; "That the party room…" in a Coalition party room. */
function roomWords(text: string, key: string) {
  const n = caucusName(key).toLowerCase();
  return n === 'caucus' ? text : text.replace(/^That caucus /, `That the ${n} `).replace(/\bthis caucus\b/g, `this ${n}`);
}
function motion(s: GameState, type: MotionType, mover: Person, text: string, leaderStance: CaucusItem['leaderStance'], issue?: string, dir?: number): CaucusItem {
  return { id: newId(s, 'ci'), kind: 'motion', title: type === 'policy' ? 'Policy Motion' : type === 'leaks' ? 'Motion on Leaks' : type === 'review' ? 'Motion on Strategy' : 'Party Reform Motion', text, movedBy: mover.id, motion: { type, issue, dir }, leaderStance, swing: 0 };
}

// ---------------------------------------------------------------- counting a vote
/** How likely each member is to vote for an item (0..1), before the player's own vote. */
export function itemSupport(s: GameState, c: Caucus, it: CaucusItem, p: Person) {
  const key = c.party;
  const leader = s.people[s.leaders[key]];
  const plot = s.plots?.[key];
  const warmL = leader?.isPlayer ? p.warmth / 100 : 0.2;
  const loyal = p.faction && leader?.faction && p.faction === leader.faction ? 0.3 : p.faction === 'unaligned' ? 0.1 : -0.1;
  const stance = it.leaderStance === 'for' ? 0.45 + warmL * 0.4 + loyal : it.leaderStance === 'against' ? -(0.45 + warmL * 0.4 + loyal) : 0;
  let x = it.swing + stance + (p.portfolio && it.leaderStance ? (it.leaderStance === 'for' ? 0.6 : -0.6) : 0);
  if (it.kind === 'bill') {
    const b = s.bills.find((y) => y.id === it.billId);
    const fac = s.parties[p.party]?.factions.find((f) => f.id === p.faction);
    const lean = b?.effect?.lean;
    const fit = lean ? 1 - Math.min(1, Math.hypot((fac?.econ ?? s.parties[p.party]?.econ ?? 0) / 10 - lean.econ, (fac?.social ?? s.parties[p.party]?.social ?? 0) / 10 - lean.social) / 1.4) : 0.6;
    x += 0.7 + (fit - 0.5) * 2.4;
    if (b?.rebels?.some((r) => r.party === p.party && r.faction === p.faction)) x -= 1.1;
    if (b?.playerBill && !b.government) x -= 0.5;
  } else if (it.motion?.type === 'policy') {
    x += (it.motion.dir ?? 1) * (memberLean(s, p) - leftness(s.parties[key])) * 4 - 0.15;
  } else if (it.motion?.type === 'leaks') {
    x += 1.4 - (plot?.plotters?.includes(p.id) ? 1.6 : 0);
  } else if (it.motion?.type === 'review') {
    x += -0.75 + Math.min(1, (plot?.heat ?? 0) / 110) + (p.faction !== leader?.faction ? 0.35 : -0.35) + (plot?.plotters?.includes(p.id) ? 1.2 : 0);
  } else if (it.motion?.type === 'reform') {
    x += p.portfolio ? -0.4 : 0.2;
  }
  if (it.movedBy === p.id) x += 3;
  return norm(x);
}

/** The likely count before the vote is put. */
export function forecast(s: GameState, c: Caucus, it: CaucusItem) {
  let yes = 0;
  for (const id of c.room) {
    const p = s.people[id];
    if (!p || p.isPlayer) continue;
    yes += itemSupport(s, c, it, p);
  }
  return { yes: Math.round(yes), of: c.room.length - (c.room.includes(player(s).id) ? 1 : 0) };
}

function seededUnit(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}

// ---------------------------------------------------------------- the player's moves
export const SPEECHES: { id: SpeechChoice; label: string; desc: string }[] = [
  { id: 'rally', label: 'Rally the Troops', desc: 'Talk up the plan and the wins. Lifts the room, but wears thin when the plotting is serious.' },
  { id: 'straight', label: 'Level With Them', desc: 'Own the bad polls and the mistakes. Disarms critics when things are going badly.' },
  { id: 'leakers', label: 'Warn the Leakers', desc: 'Tell the room the leaking stops today. Can end it, or become the next leak.' },
  { id: 'listen', label: 'Open the Floor', desc: 'Let colleagues vent and listen. Builds goodwill and shows you who is plotting.' },
];

/** The player, as leader, addresses the room. */
export function leaderSpeech(s: GameState, rng: Rng, choice: SpeechChoice): string {
  const c = s.caucus;
  const it = c?.items[c.step];
  if (!c || !it || it.kind !== 'report' || it.done) return '';
  const key = c.party;
  const plot = s.plots?.[key];
  const org = s.partyOrg?.[key];
  const stage = plot?.stage ?? 0;
  const orat = skill(s, 'oration');
  const pers = skill(s, 'persuasion');
  const mgmt = skill(s, 'management');
  const me = player(s);
  const unity = (n: number) => {
    if (org) org.stability = clamp((org.stability ?? 72) + n, 0, 100);
  };
  const warm = (n: number, pred: (p: Person) => boolean = () => true) => {
    for (const id of c.room) {
      const p = s.people[id];
      if (p && !p.isPlayer && pred(p)) p.warmth = clamp(p.warmth + n, -100, 100);
    }
  };
  const lastE = lastFederal(s);
  const bloc = blocOf(key, s.parties) as string;
  const down = lastE ? ((lastE.primary as Record<string, number>)[bloc] ?? 0) - ((s.national.primary as Record<string, number>)[bloc] ?? 0) > 1.5 : false;
  let out = '';
  if (choice === 'rally') {
    const gain = rng.range(3, 6) * (1 + orat * 0.05) * (stage >= 2 ? 0.5 : 1);
    unity(gain);
    coolPlot(s, key, stage >= 2 ? 2 : 5);
    warm(2);
    practise(s, 'oration');
    out = stage >= 2 ? `The front bench applauded; the back rows sat on their hands. The room has heard the pep talk before. Unity +${gain.toFixed(1)}.` : `A rousing report: the room stood when you finished. Unity +${gain.toFixed(1)}.`;
  } else if (choice === 'straight') {
    const cool = (down || stage >= 1 ? 10 : 4) * (1 + pers * 0.04);
    coolPlot(s, key, cool);
    unity(2);
    warm(3, (p) => p.faction !== me.faction);
    practise(s, 'persuasion');
    out = down ? `You named the problem before your critics could. Even the ${plot?.faction ? 'rival camp' : 'doubters'} nodded along. The plotting cools.` : 'A sober, honest report. The room respected it, though some wanted more fire.';
  } else if (choice === 'leakers') {
    const works = rng.chance(clamp(0.5 + mgmt * 0.04 - stage * 0.08, 0.15, 0.85));
    if (works) {
      coolPlot(s, key, 12);
      if (plot && plot.stage > 0 && plot.stage <= 2) plot.stage--;
      s.flags.leakFreeze = addDays(s.date, 28);
      unity(3);
      warm(-2, (p) => !p.portfolio);
      practise(s, 'management');
      out = 'Silence when you finished. The leaking has stopped, for now, though a few backbenchers felt lectured.';
    } else {
      if (plot) plot.heat = Math.min(120, plot.heat + 6);
      unity(-3);
      news(s, { outlet: 'The Daily Bulletin', headline: `Leaked: ${fullName(me)} threatens MPs in fiery ${caucusName(key).toLowerCase()} meeting`, tone: 'bad', about: [me.id] });
      out = 'Your warning was on the evening news within the hour. The leakers have made their point.';
    }
  } else {
    unity(5);
    coolPlot(s, key, 6);
    warm(4, (p) => !p.portfolio);
    if (plot) plot.exposed = true;
    if (rng.chance(0.3) && !c.items.some((x) => x.motion?.type === 'review')) {
      const mover = pickMember(s, rng, c.room, (p) => p.faction !== me.faction);
      if (mover) c.items.splice(c.step + 1, 0, { ...motion(s, 'review', mover, roomWords("That caucus calls for a review of the party's direction and campaign strategy", key), 'against'), speakers: { for: mover.id } });
    }
    out = `Two hours of colleagues getting things off their chests. You listened. The room feels heard, and you now know who is counting numbers against you.`;
  }
  it.outcome = out;
  it.done = true;
  c.summary.push(`Leader's report: ${SPEECHES.find((x) => x.id === choice)?.label}.`);
  return out;
}

/** A non-leader reacts to the leader's report. */
export function reactToReport(s: GameState, how: 'applaud' | 'silent') {
  const c = s.caucus;
  const it = c?.items[c.step];
  if (!c || !it || it.kind !== 'report') return '';
  const leader = s.people[s.leaders[c.party]];
  if (how === 'applaud') {
    if (leader) leader.warmth = clamp(leader.warmth + 4, -100, 100);
    s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty + 2, 0, 100);
  } else {
    if (leader) leader.warmth = clamp(leader.warmth - 4, -100, 100);
    s.player.factionInfluence = clamp((s.player.factionInfluence ?? 10) + 2, 0, 100);
  }
  it.done = true;
  it.outcome = how === 'applaud' ? 'You led the applause. The leader noticed.' : 'You sat on your hands. So did a few others, and the leader saw who.';
  return it.outcome;
}

/** The player speaks on the item before the vote. */
export function speakOn(s: GameState, side: 'for' | 'against') {
  const c = s.caucus;
  const it = c?.items[c.step];
  if (!c || !it || it.spoke || it.result) return '';
  if (s.player.energy < 3) return 'You are too tired to make a speech.';
  s.player.energy -= 3;
  const me = player(s);
  const leader = me.id === s.leaders[c.party];
  const power = 0.22 + (skill(s, 'oration') + skill(s, 'persuasion')) * 0.025 + (leader ? 0.25 : 0) + (me.portfolio ? 0.1 : 0);
  it.swing += side === 'for' ? power : -power;
  it.spoke = side;
  practise(s, 'oration');
  return `You spoke ${side}. ${power > 0.45 ? 'The room went quiet: it landed.' : 'A few heads nodded.'}`;
}

/** A player leader declares where the leadership stands on a motion. */
export function setStance(s: GameState, stance: 'for' | 'against' | 'neutral') {
  const c = s.caucus;
  const it = c?.items[c.step];
  if (!c || !it || it.result || player(s).id !== s.leaders[c.party]) return;
  it.leaderStance = stance;
}

/** Put the question: every member votes, and the result takes effect. */
export function putQuestion(s: GameState, rng: Rng, myVote?: 'yes' | 'no') {
  const c = s.caucus;
  const it = c?.items[c.step];
  if (!c || !it || it.result || (it.kind !== 'bill' && it.kind !== 'motion')) return '';
  it.playerVote = myVote;
  const yes: string[] = [];
  const no: string[] = [];
  for (const id of c.room) {
    const p = s.people[id];
    if (!p) continue;
    if (p.isPlayer) {
      if (myVote) (myVote === 'yes' ? yes : no).push(id);
      continue;
    }
    (seededUnit(`${it.id}|${id}|${s.date}`) < itemSupport(s, c, it, p) ? yes : no).push(id);
  }
  const passed = yes.length > no.length;
  it.result = { yes, no, passed };
  it.done = true;
  it.outcome = applyResult(s, rng, c, it);
  c.summary.push(`${it.title}: ${passed ? 'carried' : 'lost'} ${yes.length}–${no.length}.`);
  return it.outcome;
}

function applyResult(s: GameState, rng: Rng, c: Caucus, it: CaucusItem): string {
  const key = c.party;
  const r = it.result!;
  const leader = s.people[s.leaders[key]];
  const me = player(s);
  const org = s.partyOrg?.[key];
  const score = `${r.yes.length}–${r.no.length}`;
  // the leadership rolled in its own room is news, and fuel for the plotters
  const rolled = (it.leaderStance === 'for' && !r.passed) || (it.leaderStance === 'against' && r.passed);
  if (rolled) destabEvent(s, key, leader?.isPlayer ? 7 : 5, `being rolled in the ${caucusName(key).toLowerCase()}`);
  else if (it.leaderStance && it.leaderStance !== 'neutral') coolPlot(s, key, 2);
  if (it.kind === 'bill') {
    const b = s.bills.find((x) => x.id === it.billId);
    if (!b) return '';
    if (r.passed) {
      b.caucus = { status: 'approved', date: s.date, ayes: r.yes.length, noes: r.no.length, no: r.no, party: key };
      b.history.push({ date: s.date, text: `Approved by the ${partyName(s, key)} ${caucusName(key).toLowerCase()} ${score}: every member is bound to support it` });
      return `The ${b.title} is approved, ${score}. Every member of the party is now bound to vote for it in Parliament.`;
    }
    b.caucus = { status: 'rejected', date: s.date, ayes: r.yes.length, noes: r.no.length, party: key };
    b.stage = 'lapsed';
    b.history.push({ date: s.date, text: `Withdrawn after the ${caucusName(key).toLowerCase()} voted it down ${score}` });
    if (b.sponsorId === me.id || b.champion === me.id) s.player.pc = Math.max(0, s.player.pc - 2);
    news(s, { outlet: 'The National Ledger', headline: `${partyName(s, key)} ${caucusName(key).toLowerCase()} sinks the ${b.title}`, tone: 'bad', about: leader ? [leader.id] : [] });
    return `The room voted it down, ${score}. The ${b.title} is withdrawn.`;
  }
  const m = it.motion!;
  const mover = s.people[it.movedBy ?? ''];
  if (mover?.isPlayer) {
    if (r.passed) {
      s.player.pc += 2;
      s.player.stats.recognition += 3;
      s.player.factionInfluence = clamp((s.player.factionInfluence ?? 10) + 3, 0, 100);
      addHistory(me, s.date, `Carried a motion in the ${caucusName(key).toLowerCase()}: ${it.text}`);
    } else s.player.factionInfluence = clamp((s.player.factionInfluence ?? 10) - 1, 0, 100);
  }
  if (!r.passed) return `The motion was lost, ${score}.`;
  if (m.type === 'policy' && m.issue) {
    const pt = s.parties[key];
    if (pt) {
      // the party now campaigns on it harder
      const v = pt.issues[m.issue] ?? 0;
      pt.issues[m.issue] = clamp(v + (v >= 0 ? 0.1 : -0.1), -1, 1);
    }
    if (mover?.isPlayer) s.player.promises.push(`${it.text.replace(/^That /, '')} (carried in the ${caucusName(key).toLowerCase()})`);
    return `Carried, ${score}. ${rolled ? 'The leadership has been bound to a policy it did not want.' : 'It is now the party’s position.'}`;
  }
  if (m.type === 'leaks') {
    coolPlot(s, key, 6);
    if (org) org.stability = clamp((org.stability ?? 72) + 3, 0, 100);
    return `Carried, ${score}. The room has put the leakers on notice.`;
  }
  if (m.type === 'review') {
    destabEvent(s, key, 8, `the ${caucusName(key).toLowerCase()} demanding a review of its direction`);
    if (org) org.stability = clamp((org.stability ?? 72) - 3, 0, 100);
    if (leader) news(s, { outlet: 'The Daily Bulletin', headline: `${partyName(s, key)} MPs force a review of ${fullName(leader)}'s strategy`, tone: 'bad', about: [leader.id] });
    return `Carried, ${score}. A rebuke to the leadership in all but name.`;
  }
  if (org) org.stability = clamp((org.stability ?? 72) + (rng.chance(0.5) ? 1 : -1), 0, 100);
  return `Carried, ${score}. The party's organisation will take it up.`;
}

/** The player's own item in general business. */
export function raiseItem(s: GameState, rng: Rng, what: MyItem, issue?: string, dir?: number): string {
  const c = s.caucus;
  const it = c?.items[c.step];
  if (!c || !it || it.kind !== 'mine' || it.done) return '';
  const key = c.party;
  const me = player(s);
  const leader = s.people[s.leaders[key]];
  const iLead = leader?.id === me.id;
  it.done = true;
  if (what === 'pass') {
    it.outcome = 'Nothing further. The meeting closed.';
    return it.outcome;
  }
  if (what === 'policy' && issue) {
    const m = motion(s, 'policy', me, roomWords(policyMotionText(issue, dir ?? 1), key), iLead ? 'for' : rng.chance(0.5) ? 'against' : 'neutral', issue, dir ?? 1);
    m.speakers = { for: me.id, against: pickMember(s, rng, c.room, (p) => p.faction !== me.faction)?.id };
    c.items.splice(c.step + 1, 0, m);
    it.outcome = `You moved a motion: ${m.text}.`;
    return it.outcome;
  }
  if (what === 'unity') {
    // close the meeting on a call for unity: the leader's carries furthest
    const orat = skill(s, 'oration');
    const org = s.partyOrg?.[key];
    const gain = (iLead ? rng.range(3, 6) : rng.range(1, 2.5)) * (1 + orat * 0.05);
    if (org) org.stability = clamp((org.stability ?? 72) + gain, 0, 100);
    coolPlot(s, key, iLead ? 5 : 2);
    for (const id of c.room) {
      const p = s.people[id];
      if (p && !p.isPlayer) p.warmth = clamp(p.warmth + (iLead ? 2 : 1), -100, 100);
    }
    if (!iLead && leader) leader.warmth = clamp(leader.warmth + 5, -100, 100);
    s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty + (iLead ? 1 : 3), 0, 100);
    practise(s, 'oration');
    const rough = c.items.some((x) => x.result && Math.min(x.result.yes.length, x.result.no.length) >= c.room.length * 0.3);
    it.outcome = iLead
      ? `You closed the meeting: ${rough ? 'whatever was said in here today, we walk out of this room together' : 'one team, one plan, and the real opponents across the chamber'}. The room rose to its feet. Unity +${gain.toFixed(1)}.`
      : `You asked colleagues to take today's arguments no further than this room. A few nodded; the leader caught your eye. Unity +${gain.toFixed(1)}.`;
    c.summary.push(iLead ? 'Closed with a unity speech from the leader.' : 'Closed on a call for unity.');
    return it.outcome;
  }
  if (what === 'local') {
    const seat = me.seatId ? SEAT_BY_ID[me.seatId]?.name : undefined;
    s.player.stats.localPopularity = clamp(s.player.stats.localPopularity + 2, 0, 100);
    s.player.stats.recognition += 1;
    let extra = '';
    if (inGovernment(s, me.party) && rng.chance(0.35 + skill(s, 'persuasion') * 0.03)) {
      s.player.stats.localPopularity = clamp(s.player.stats.localPopularity + 3, 0, 100);
      extra = ' A minister promised to look at funding it, and your local paper ran the story.';
    }
    it.outcome = `You raised ${seat ? `a ${seat} issue` : 'a local issue'} that matters at home.${extra}`;
    return it.outcome;
  }
  if (what === 'concerns' && !iLead) {
    destabEvent(s, key, 6, 'backbench concern in the party room');
    s.player.factionInfluence = clamp((s.player.factionInfluence ?? 10) + 4, 0, 100);
    if (leader) leader.warmth = clamp(leader.warmth - 12, -100, 100);
    s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty - 4, 0, 100);
    if (rng.chance(0.4) && leader) news(s, { outlet: 'The Daily Bulletin', headline: `${fullName(me)} takes on ${fullName(leader)} in tense ${caucusName(key).toLowerCase()} meeting`, tone: 'bad', about: [me.id, leader.id] });
    it.outcome = 'You told the room the party is heading the wrong way. Some colleagues caught your eye afterwards; the leader did not.';
    return it.outcome;
  }
  if (what === 'backLeader' && !iLead) {
    coolPlot(s, key, 4);
    if (leader) leader.warmth = clamp(leader.warmth + 10, -100, 100);
    s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty + 4, 0, 100);
    it.outcome = 'You told the room it is time to stop talking about ourselves. The leader’s office will remember it.';
    return it.outcome;
  }
  it.outcome = 'Nothing further.';
  return it.outcome;
}

/** Move to the next item (AI-only items and the report are settled on the way). */
export function nextItem(s: GameState) {
  const c = s.caucus;
  if (!c) return;
  const it = c.items[c.step];
  if (it && !it.done) return;
  c.step++;
  if (c.step >= c.items.length) c.done = true;
}

/** The meeting ends: what leaked, and what it all added up to. */
export function closeCaucus(s: GameState, rng: Rng) {
  const c = s.caucus;
  if (!c) return;
  const key = c.party;
  const leader = s.people[s.leaders[key]];
  // anything not dealt with (a meeting the player walked out of, or one held without them)
  for (const it of c.items) {
    if (it.done) continue;
    if (it.kind === 'bill' || it.kind === 'motion') {
      c.step = c.items.indexOf(it);
      putQuestion(s, rng);
    } else if (it.kind === 'report' && leader && !leader.isPlayer) {
      coolPlot(s, key, 3);
      it.done = true;
    }
  }
  const contested = c.items.filter((x) => x.result && Math.min(x.result.yes.length, x.result.no.length) >= c.room.length * 0.3);
  const plot = s.plots?.[key];
  if (contested.length && (plot?.stage ?? 0) >= 1 && !((s.flags.leakFreeze as string) > s.date) && rng.chance(0.5)) {
    const x = contested[0];
    news(s, { outlet: rng.pick(['The Daily Bulletin', 'The National Ledger']), headline: `Leaked: ${partyName(s, key)} ${caucusName(key).toLowerCase()} split ${x.result!.yes.length}–${x.result!.no.length} over ${x.kind === 'bill' ? `the ${x.title}` : 'a backbench motion'}`, tone: 'bad', about: leader ? [leader.id] : [] });
    if (plot) plot.heat = Math.min(120, plot.heat + 3);
  }
  log(s, { kind: 'leadership', text: `The ${partyName(s, key)} ${caucusName(key).toLowerCase()} met on ${fmtDate(c.date)}: ${c.summary.join(' ') || 'routine business.'}` });
  s.flags.lastCaucus = s.date;
  s.caucus = undefined;
}

/** Weekly: legislation waiting on the room calls a special meeting; a meeting left open is settled. */
export function caucusWeekly(s: GameState, rng: Rng) {
  if (s.caucus && s.caucus.date < s.date) closeCaucus(s, rng);
  if (s.caucus || s.quarterly || !myRoom(s)) {
    // nobody to hold bills for any more: let them go
    if (!myRoom(s)) for (const b of s.bills) if (b.caucus?.status === 'pending') b.caucus = { status: 'approved', date: s.date, party: keyOf(b.party) };
    return;
  }
  const pending = s.bills.filter((b) => b.caucus?.status === 'pending');
  const last = (s.flags.lastCaucus as string) ?? '';
  if (pending.length && (!last || weeksSince(last, s.date) >= 4 || pending.some((b) => weeksSince(b.introduced, s.date) >= 5))) callCaucus(s, rng, 'special');
}

/** After the quarterly report: the full meeting. */
export function quarterlyCaucus(s: GameState) {
  withRng(s, (rng) => callCaucus(s, rng, 'quarterly'));
}

/** The meeting held without the pop-out: every choice the player would face is made for them from
 *  their faction, their values and how they stand with the leader, and a short note goes to the inbox. */
export function autoCaucus(s: GameState, rng: Rng) {
  const c = s.caucus;
  if (!c) return;
  const me = player(s);
  const key = c.party;
  const leader = s.people[s.leaders[key]];
  const iLead = leader?.id === me.id;
  const plot = s.plots?.[key];
  const votes: string[] = [];
  let guard = 0;
  while (c.step < c.items.length && guard++ < 60) {
    const it = c.items[c.step];
    if (!it.done) {
      if (it.kind === 'report') {
        if (iLead) leaderSpeech(s, rng, (plot?.heat ?? 0) > 70 ? 'leakers' : (plot?.stage ?? 0) >= 1 ? 'listen' : 'straight');
        else if (leader) {
          // the same faction, a warm leader, or a loyal record: applaud; otherwise sit on your hands
          const warm = (leader.faction === me.faction ? 30 : 0) + leader.warmth * 0.4 + s.player.stats.partyLoyalty * 0.5;
          reactToReport(s, warm >= 35 ? 'applaud' : 'silent');
        }
        it.done = true;
      } else if (it.kind === 'bill' || it.kind === 'motion') {
        if (iLead && !it.leaderStance) {
          const b = it.billId ? s.bills.find((x) => x.id === it.billId) : undefined;
          it.leaderStance = b ? 'for' : it.motion?.type === 'review' ? 'against' : it.motion?.type === 'leaks' ? 'for' : itemSupport(s, c, it, me) >= 0.5 ? 'for' : 'neutral';
        }
        const v = itemSupport(s, c, it, me) >= 0.5 ? 'yes' : 'no';
        putQuestion(s, rng, v);
        votes.push(`${it.title}: you voted ${v === 'yes' ? 'aye' : 'no'}, ${it.result?.passed ? 'carried' : 'lost'} ${it.result?.yes.length ?? 0}–${it.result?.no.length ?? 0}`);
      } else if (it.kind === 'mine') {
        raiseItem(s, rng, iLead ? 'unity' : leader && leader.faction !== me.faction && (plot?.stage ?? 0) >= 2 ? 'concerns' : 'pass');
      }
      it.done = true;
    }
    nextItem(s);
    if (c.done) break;
  }
  const name = caucusName(key).toLowerCase();
  closeCaucus(s, rng);
  msg(s, {
    from: `${partyName(s, key)} Whip`,
    title: `${name[0].toUpperCase()}${name.slice(1)} meeting: decided for you`,
    body: `You let the meeting run on your instincts.${votes.length ? ` ${votes.join('. ')}.` : ' Nothing came to a vote.'}`,
    kind: 'info',
  });
}

/** How strongly a caucus decision binds a member when the bill reaches the floor (multiplies the chance of a rebellion). */
export function caucusBind(b: Bill, p: Person) {
  if (b.caucus?.status !== 'approved' || keyOf(p.party) !== b.caucus.party) return 1;
  return b.caucus.no?.includes(p.id) ? 0.65 : 0.35;
}

export { ISSUES };
