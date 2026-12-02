/**
 * The jurisdiction's political screen, behind the flag in the top bar: political focuses, the
 * economic cycle, internal factions, corruption and the passive flow of political capital and
 * volunteers. Every effect is small and weekly; the point is choices that add up over a term.
 */
import { JUR } from './jur';
import { clamp, isLeader, inGovernment, msg, news, player, partyName, playerBloc, pressure } from './helpers';
import type { GameState, NationState } from './types';
import type { Rng } from './rng';

// ---------------------------------------------------------------- the economic cycle
export const ECON_LEVELS = [
  { name: 'Depression', growth: -3, tip: 'Output collapsing, unemployment soaring. Every government is blamed.' },
  { name: 'Recession', growth: -0.8, tip: 'Two quarters of shrinking output. Jobs are being lost.' },
  { name: 'Stagnation', growth: 0.8, tip: 'Barely growing. Living standards stall.' },
  { name: 'Stable Growth', growth: 2.3, tip: 'Steady, unremarkable growth: the normal state of things.' },
  { name: 'Fast Growth', growth: 3.4, tip: 'Strong growth, rising wages, falling unemployment.' },
  { name: 'Economic Boom', growth: 4.6, tip: 'Everything is up. Watch inflation.' },
] as const;

export function levelFromEconomy(growth: number, unemployment: number) {
  const g = growth - Math.max(0, unemployment - 5) * 0.5;
  return g < -1.8 ? 0 : g < 0 ? 1 : g < 1.3 ? 2 : g < 2.9 ? 3 : g < 4 ? 4 : 5;
}

// ---------------------------------------------------------------- internal factions
export type FxKind = 'pc' | 'money' | 'volunteers' | 'popularity' | 'local' | 'integrity' | 'recognition' | 'loyalty' | 'approval' | 'economy' | 'corruption';
export interface Effect {
  kind: FxKind;
  amount: number;
}
export interface FactionDef {
  id: string;
  name: string;
  icon: string;
  econ: number;
  social: number;
  issue: string;
  /** what the government gets while the faction is content (opinion 60+), and loses when it is hostile (under 40) */
  effect: Effect;
  nz?: boolean;
  au?: boolean;
}
export const FACTIONS: FactionDef[] = [
  { id: 'business', name: 'Big Business', icon: 'tower', econ: 6, social: 1, issue: 'economy', effect: { kind: 'economy', amount: 0.6 } },
  { id: 'smallbiz', name: 'Small and Medium Businesses', icon: 'shop', econ: 4, social: 1, issue: 'cost', effect: { kind: 'local', amount: 0.12 } },
  { id: 'unions', name: 'Trade Unions', icon: 'fist', econ: -6, social: -1, issue: 'wages', effect: { kind: 'volunteers', amount: 1 } },
  { id: 'farmers', name: 'Farmers', icon: 'wheat', econ: 2, social: 4, issue: 'regional', effect: { kind: 'loyalty', amount: 0.15 } },
  { id: 'resources', name: 'Resources Industry', icon: 'pick', econ: 5, social: 3, issue: 'energy', effect: { kind: 'money', amount: 1800 }, au: true },
  { id: 'banks', name: 'International Bankers', icon: 'bank', econ: 6, social: 0, issue: 'economy', effect: { kind: 'economy', amount: 0.4 } },
  { id: 'faith', name: 'Churches and Faith Groups', icon: 'cross', econ: 1, social: 6, issue: 'education', effect: { kind: 'integrity', amount: 0.12 } },
  { id: 'environment', name: 'Environment Movement', icon: 'leaf', econ: -3, social: -6, issue: 'climate', effect: { kind: 'volunteers', amount: 1 } },
  { id: 'media', name: 'Media Barons', icon: 'paper', econ: 4, social: 3, issue: 'economy', effect: { kind: 'approval', amount: 0.06 } },
  { id: 'publicService', name: 'Public Service', icon: 'columns', econ: -2, social: -1, issue: 'health', effect: { kind: 'pc', amount: 2 } },
  { id: 'universities', name: 'Universities and Science', icon: 'cap', econ: -1, social: -4, issue: 'education', effect: { kind: 'recognition', amount: 0.15 } },
  { id: 'security', name: 'Defence and Security', icon: 'shield', econ: 2, social: 4, issue: 'defence', effect: { kind: 'approval', amount: 0.05 } },
  { id: 'community', name: 'Community Sector', icon: 'hands', econ: -5, social: -3, issue: 'welfare', effect: { kind: 'popularity', amount: 0.08 } },
  { id: 'tech', name: 'Tech and Startups', icon: 'chip', econ: 3, social: -4, issue: 'economy', effect: { kind: 'economy', amount: 0.3 } },
  { id: 'iwi', name: 'Iwi and Māori Organisations', icon: 'koru', econ: -2, social: -2, issue: 'welfare', effect: { kind: 'corruption', amount: -0.05 }, nz: true },
];
export const factionDef = (id: string) => FACTIONS.find((f) => f.id === id);
export const factionPool = () => FACTIONS.filter((f) => (JUR.mmp ? !f.au : !f.nz));
const DEFAULT_FACTIONS = () => (JUR.mmp ? ['business', 'unions', 'iwi'] : ['banks', 'smallbiz', 'resources']);

// ---------------------------------------------------------------- political focuses
export interface FocusDef {
  id: string;
  school: string;
  name: string;
  icon: string;
  desc: string;
  effects: Effect[];
  /** political capital a week to keep it */
  upkeep: number;
}
export const SCHOOLS: { id: string; name: string; econ: number; social: number; env?: number }[] = [
  { id: 'socialist', name: 'Democratic Socialist', econ: -7, social: -5 },
  { id: 'socdem', name: 'Social Democrat', econ: -3, social: -2 },
  { id: 'green', name: 'Environmentalist', econ: -4, social: -6, env: -5 },
  { id: 'centrist', name: 'Liberal Centrist', econ: 1, social: -1 },
  { id: 'libertarian', name: 'Libertarian', econ: 7, social: -3 },
  { id: 'conservative', name: 'Conservative', econ: 4, social: 4 },
  { id: 'populist', name: 'Populist', econ: 0, social: 7 },
  { id: 'agrarian', name: 'Regional and Agrarian', econ: 2, social: 3 },
];
const F = (school: string, id: string, name: string, icon: string, desc: string, upkeep: number, ...effects: Effect[]): FocusDef => ({ id, school, name, icon, desc, upkeep, effects });
export const FOCUSES: FocusDef[] = [
  F('socialist', 'workersFirst', 'Workers First', 'fist', 'Stand with organised labour: the unions send people.', 3, { kind: 'volunteers', amount: 1 }, { kind: 'loyalty', amount: 0.05 }),
  F('socialist', 'publicOwnership', 'Public Ownership', 'columns', 'A clear program for public services: the party machine rallies to it.', 3, { kind: 'pc', amount: 6 }),
  F('socialist', 'grassroots', 'Grassroots Organising', 'hands', 'Branch meetings, street stalls and phone banks every week.', 4, { kind: 'local', amount: 0.25 }, { kind: 'volunteers', amount: 1 }),
  F('socdem', 'fairGo', 'A Fair Go', 'scale', 'Fairness as the frame for every policy.', 3, { kind: 'popularity', amount: 0.12 }),
  F('socdem', 'unionLink', 'Union Movement Ties', 'link', 'Affiliated unions fund the campaign.', 3, { kind: 'money', amount: 1500 }, { kind: 'loyalty', amount: 0.05 }),
  F('socdem', 'serviceDelivery', 'Service Delivery', 'check', 'Promise less, deliver it, and say so.', 4, { kind: 'approval', amount: 0.05 }, { kind: 'integrity', amount: 0.05 }),
  F('green', 'climateAction', 'Climate Action Now', 'leaf', 'Make the climate the test of every decision.', 3, { kind: 'popularity', amount: 0.1 }, { kind: 'volunteers', amount: 1 }),
  F('green', 'communityPower', 'Community Power', 'sun', 'Local campaigns that people own.', 3, { kind: 'local', amount: 0.18 }, { kind: 'volunteers', amount: 1 }),
  F('green', 'cleanPolitics', 'Clean Politics', 'shield', 'No big donors, full disclosure, integrity first.', 2, { kind: 'integrity', amount: 0.2 }, { kind: 'corruption', amount: -0.06 }),
  F('centrist', 'evidence', 'Evidence-Based Policy', 'cap', 'Experts, costings and a quiet, competent pitch.', 2, { kind: 'pc', amount: 5 }),
  F('centrist', 'broadChurch', 'Broad Church', 'columns', 'Room for every wing of the party.', 3, { kind: 'loyalty', amount: 0.2 }),
  F('centrist', 'safeHands', 'Safe Pair of Hands', 'check', 'No surprises, no scandals, no drama.', 3, { kind: 'recognition', amount: 0.2 }, { kind: 'integrity', amount: 0.1 }),
  F('libertarian', 'smallGov', 'Smaller Government', 'scissors', 'Cut red tape and the donors come calling.', 3, { kind: 'money', amount: 2500 }),
  F('libertarian', 'freeEnterprise', 'Free Enterprise', 'tower', 'Get out of the way of business.', 4, { kind: 'economy', amount: 0.8 }),
  F('libertarian', 'liberty', 'Personal Liberty', 'key', 'Your life, your choices: a pitch that cuts through.', 2, { kind: 'recognition', amount: 0.15 }, { kind: 'popularity', amount: 0.05 }),
  F('conservative', 'lawOrder', 'Law and Order', 'shield', 'Safe streets and strong borders.', 3, { kind: 'popularity', amount: 0.1 }, { kind: 'approval', amount: 0.03 }),
  F('conservative', 'family', 'Family Values', 'house', 'Family, community and tradition.', 3, { kind: 'local', amount: 0.15 }, { kind: 'integrity', amount: 0.05 }),
  F('conservative', 'soundMoney', 'Sound Money', 'bank', 'Balance the books: the markets and the donors approve.', 4, { kind: 'economy', amount: 0.6 }, { kind: 'money', amount: 1000 }),
  F('populist', 'peopleVsElites', 'The People Versus the Elites', 'megaphone', 'Say what others will not.', 3, { kind: 'popularity', amount: 0.18 }, { kind: 'integrity', amount: -0.05 }),
  F('populist', 'rallyBase', 'Rally the Base', 'flag', 'Big crowds and loud meetings.', 3, { kind: 'volunteers', amount: 1 }, { kind: 'recognition', amount: 0.1 }),
  F('populist', 'mediaBlitz', 'Media Blitz', 'paper', 'On every program, every morning.', 4, { kind: 'recognition', amount: 0.3 }),
  F('agrarian', 'bushFirst', 'The Bush First', 'wheat', 'Regional voters before the cities.', 3, { kind: 'local', amount: 0.2 }, { kind: 'loyalty', amount: 0.05 }),
  F('agrarian', 'buildRegions', 'Build the Regions', 'road', 'Roads, water and rail for regional towns.', 3, { kind: 'economy', amount: 0.4 }, { kind: 'money', amount: 1000 }),
  F('agrarian', 'mateship', 'Mateship', 'hands', 'Look after your own: loyal volunteers and a loyal room.', 2, { kind: 'volunteers', amount: 1 }, { kind: 'loyalty', amount: 0.1 }),
];
export const focusDef = (id: string) => FOCUSES.find((f) => f.id === id);
export const FOCUS_START_COST = 25;
/** Three political focuses can be in force at once. */
export const focusSlots = (_s: GameState) => 3;

/** The schools of thought the player's beliefs reach: the nearest always, and any close enough to overlap. */
export function playerSchools(s: GameState) {
  const p = s.player;
  const d = SCHOOLS.map((x) => ({ x, d: Math.hypot(x.econ - p.econ, x.social - p.social) - (x.env !== undefined && p.env < -3 ? 2.5 : 0) })).sort((a, b) => a.d - b.d);
  return d.filter((y, i) => i === 0 || y.d <= 5.5).map((y) => y.x);
}

// ---------------------------------------------------------------- religion (latest census)
export function religion() {
  return JUR.mmp
    ? { top: 'Pluralism (No Religion)', rows: [['Pluralism (No Religion)', 51.6], ['Christian', 32.3], ['Hindu', 2.9], ['Māori religions', 1.3], ['Islam', 1.5], ['Buddhism', 1.1], ['Other or not stated', 9.3]] as [string, number][], source: '2023 New Zealand Census' }
    : { top: 'Christian', rows: [['Christian', 43.9], ['Pluralism (No Religion)', 38.9], ['Islam', 3.2], ['Hinduism', 2.7], ['Buddhism', 2.4], ['Other or not stated', 8.9]] as [string, number][], source: '2021 Australian Census' };
}

// ---------------------------------------------------------------- state
export function nationOf(s: GameState): NationState {
  if (!s.nation) {
    const e = s.national.economy;
    s.nation = { focuses: [], econLevel: levelFromEconomy(e.growth, e.unemployment), econDrift: 0, factions: DEFAULT_FACTIONS().map((id) => ({ id, opinion: 50 })), corruption: JUR.mmp ? 13 : JUR.state ? 27 : 23 };
    for (const f of s.nation.factions) f.opinion = clamp(factionTarget(s, f.id), 20, 80);
    s.nation.v = 2;
  }
  // games started on v128 had Australia's first three factions; Australia now starts with these three
  if (!s.nation.v) {
    s.nation.v = 2;
    if (!JUR.mmp && s.nation.factions.map((f) => f.id).join() === (JUR.state ? 'business,unions,publicService' : 'business,unions,resources'))
      s.nation.factions = DEFAULT_FACTIONS().map((id) => ({ id, opinion: clamp(factionTarget(s, id), 20, 80) }));
  }
  return s.nation;
}

/** Where a faction's opinion of the government is heading: shared outlook, and how its issue is handled. */
export function factionTarget(s: GameState, id: string) {
  const f = factionDef(id);
  const gov = s.parties[s.government.party];
  if (!f || !gov) return 50;
  const dist = Math.hypot((gov.econ ?? 0) - f.econ, (gov.social ?? 0) - f.social);
  const outlook = 18 - dist * 2.4;
  const handled = ((s.mood?.issues?.[f.issue] ?? 50) - 50) * 0.35;
  return clamp(50 + outlook + handled, 8, 92);
}

/** The player gets the personal side of faction effects while governing. */
const governing = (s: GameState) => inGovernment(s, player(s).party);

export function addVolunteers(s: GameState, n: number, raw = false) {
  const cap = isLeader(s) ? 1000 : 150;
  const add = raw ? n : Math.round(n * 0.25);
  s.player.volunteers = Math.max(0, Math.min(cap, s.player.volunteers + add));
  return add;
}

function apply(s: GameState, rng: Rng, e: Effect, scale: number, why: string, personal: boolean) {
  const st = s.player.stats;
  const a = e.amount * scale;
  switch (e.kind) {
    case 'pc':
      if (personal) s.player.pc += Math.round(a);
      break;
    case 'money':
      if (personal) s.player.money += Math.round(a);
      break;
    case 'volunteers':
      if (personal && a > 0) addVolunteers(s, rng.int(0, Math.round(a)), true);
      else if (personal && a < 0) addVolunteers(s, -rng.int(0, 1), true);
      break;
    case 'popularity':
      if (personal) st.popularity += a;
      break;
    case 'local':
      if (personal) st.localPopularity += a;
      break;
    case 'integrity':
      if (personal) st.integrity += a;
      break;
    case 'recognition':
      if (personal) st.recognition += a;
      break;
    case 'loyalty':
      if (personal) st.partyLoyalty += a;
      break;
    case 'approval': {
      const sh = (s.national.apprShock = s.national.apprShock ?? { pm: 0, opp: 0 });
      sh.pm += a;
      break;
    }
    case 'economy':
      nationOf(s).econDrift += a;
      break;
    case 'corruption':
      nationOf(s).corruption = clamp(nationOf(s).corruption + a, 0, 100);
      break;
  }
  void why;
}

/** One week: political capital, volunteers, focuses, factions, the economic cycle, corruption. */
export function nationWeekly(s: GameState, rng: Rng) {
  const n = nationOf(s);
  const me = player(s);
  // political capital comes in every week
  s.player.pc = Math.min(9999, s.player.pc + 10);
  // volunteers trickle in: none to three a week (more come only through focuses, factions and hard work)
  addVolunteers(s, rng.int(0, 3), true);
  // focuses: upkeep first (charged by the day), and a focus the player cannot pay for lapses
  for (const f of [...n.focuses]) {
    const d = focusDef(f.id);
    if (!d) continue;
    const lvl = f.level ?? 1;
    const cost = Math.max(1, Math.round(focusUpkeepDaily(d, lvl) * 7));
    if (s.player.pc < cost) {
      n.focuses = n.focuses.filter((x) => x.id !== f.id);
      msg(s, { from: s.chiefOfStaffId, title: `${d.name} Has Lapsed`, body: `You ran out of political capital to keep up ${d.name}. Take it up again from the focus tree when you can afford it.`, kind: 'info' });
      continue;
    }
    s.player.pc -= cost;
    for (const e of d.effects) apply(s, rng, e, LEVEL_SCALE[lvl - 1] ?? 1, d.name, true);
  }
  n.focuses = n.focuses.slice(0, focusSlots(s));
  // a focus held long enough to rise a level: a pop-out says so, once per level
  for (const f of n.focuses) {
    const d = focusDef(f.id);
    const lvl = f.level ?? 1;
    if (!d || focusDaysToUpgrade(s, f) !== 0 || f.told === lvl) continue;
    f.told = lvl;
    msg(s, {
      from: s.chiefOfStaffId,
      title: `Political Focus Ready: ${d.name}`,
      body: `You have held ${d.name} at Level ${LEVEL_NAME[lvl - 1]} for ${FOCUS_UPGRADE_DAYS} days. Raise it to Level ${LEVEL_NAME[lvl]} for ${focusUpgradeCost(lvl)} political capital to strengthen its effects.`,
      kind: 'info',
      popup: true,
      data: { polFocus: { id: f.id, level: lvl, ready: true } },
    });
  }
  // factions: opinion drifts toward where it is heading; content or hostile factions help or hurt
  for (const f of n.factions) {
    const t = factionTarget(s, f.id);
    f.opinion = clamp(f.opinion + (t - f.opinion) * 0.05 + rng.normal(0, 0.8), 0, 100);
    const d = factionDef(f.id);
    if (!d) continue;
    const scale = f.opinion >= 60 ? (f.opinion - 50) / 30 : f.opinion < 40 ? -(50 - f.opinion) / 30 : 0;
    if (scale) apply(s, rng, d.effect, scale, d.name, governing(s));
  }
  // the economic cycle: pulled toward where growth and jobs say it is, with shocks and stimulus
  const e = s.national.economy;
  const target = levelFromEconomy(e.growth, e.unemployment);
  n.econDrift += (target - n.econLevel) * 6 + rng.normal(0, 3);
  if (rng.chance(0.006)) {
    const up = rng.chance(0.5);
    n.econDrift += up ? 45 : -45;
    news(s, { outlet: 'The National Ledger', headline: up ? 'Commodity prices surge: a windfall for the economy' : 'Global markets tumble: economists warn of a slowdown', tone: up ? 'good' : 'bad' });
  }
  if (n.econDrift >= 100 && n.econLevel < 5) {
    n.econLevel++;
    n.econDrift = 0;
    news(s, { outlet: 'The National Ledger', headline: `The economy moves up: ${ECON_LEVELS[n.econLevel].name}`, tone: 'good' });
  } else if (n.econDrift <= -100 && n.econLevel > 0) {
    n.econLevel--;
    n.econDrift = 0;
    news(s, { outlet: 'The National Ledger', headline: `The economy slips: ${ECON_LEVELS[n.econLevel].name}`, tone: 'bad' });
  }
  n.econDrift = clamp(n.econDrift, -100, 100);
  // the level feeds back into growth, gently
  e.growth += (ECON_LEVELS[n.econLevel].growth - e.growth) * 0.02;
  // corruption: slowly toward its base, up with scandals
  const recentScandals = s.log.filter((l) => l.kind === 'scandal' && l.date > isoWeeksAgo(s.date, 26)).length;
  const base = (JUR.mmp ? 13 : JUR.state ? 27 : 23) + recentScandals * 1.5;
  n.corruption = clamp(n.corruption + (base - n.corruption) * 0.02, 0, 100);
  void me;
}

const isoWeeksAgo = (date: string, w: number) => new Date(new Date(date + 'T00:00:00Z').getTime() - w * 7 * 864e5).toISOString().slice(0, 10);

/** Who answers for the government: the head of government, or the Treasurer. */
export function governmentDecider(s: GameState) {
  const me = player(s);
  return s.government.pmId === me.id || me.portfolio === 'Treasury' || me.portfolio === 'Finance';
}

export function effectText(e: Effect, good: boolean) {
  const sign = good ? 1 : -1;
  const v = e.amount * sign;
  const t: Record<FxKind, string> = {
    pc: `${v > 0 ? 'add' : 'cost'} about ${Math.abs(Math.round(e.amount))} political capital a week`,
    money: `${v > 0 ? 'bring in' : 'cost'} about $${Math.abs(Math.round(e.amount)).toLocaleString()} a week`,
    volunteers: v > 0 ? 'send extra volunteers' : 'keep volunteers away',
    popularity: v > 0 ? 'lift your popularity' : 'drag your popularity down',
    local: v > 0 ? 'help you locally' : 'work against you locally',
    integrity: v > 0 ? 'vouch for your integrity' : 'question your integrity',
    recognition: v > 0 ? 'raise your profile' : 'freeze you out',
    loyalty: v > 0 ? 'steady the party room' : 'unsettle the party room',
    approval: v > 0 ? 'lift the government’s approval' : 'campaign against the government',
    economy: v > 0 ? 'push the economy up the cycle' : 'drag the economy down the cycle',
    corruption: v > 0 ? 'add to corruption' : 'help keep government clean',
  };
  return t[e.kind];
}

export function fxLine(e: Effect) {
  const unit: Record<FxKind, string> = { pc: ' PC/wk', money: '/wk', volunteers: ' volunteers/wk (0–n)', popularity: ' popularity/wk', local: ' local popularity/wk', integrity: ' integrity/wk', recognition: ' recognition/wk', loyalty: ' party loyalty/wk', approval: ' leader approval/wk', economy: ' economic momentum/wk', corruption: ' corruption/wk' };
  const v = e.kind === 'money' ? `$${e.amount.toLocaleString()}` : `${e.amount > 0 ? '+' : ''}${e.amount}`;
  return `${e.kind === 'money' ? '+' : ''}${v}${unit[e.kind]}`;
}

// ---------------------------------------------------------------- the player's decisions
export function takeFocus(s: GameState, id: string): string | null {
  const n = nationOf(s);
  const d = focusDef(id);
  if (!d) return 'Unknown focus';
  if (n.focuses.some((f) => f.id === id)) return 'Already in force';
  if (!playerSchools(s).some((x) => x.id === d.school)) return 'Too far from your beliefs';
  const pre = focusPrereq(id);
  if (pre && (n.focusBest?.[pre.id] ?? 0) < 2) return `Unlocks once ${pre.name} reaches Level II`;
  if (n.focuses.length >= focusSlots(s)) return `All ${focusSlots(s)} focus slots are full: drop one first`;
  if (s.player.pc < FOCUS_START_COST) return `Needs ${FOCUS_START_COST} political capital`;
  s.player.pc -= FOCUS_START_COST;
  // a focus taken up again comes back at the level it reached before: nothing to relearn
  const lvl = Math.max(1, Math.min(3, n.focusBest?.[id] ?? 1));
  n.focuses.push({ id, since: s.date, level: lvl, levelSince: s.date });
  (n.focusBest = n.focusBest ?? {})[id] = Math.max(n.focusBest[id] ?? 0, lvl);
  return null;
}

// ---- focus levels: hold a focus for two months to raise it a level
export const FOCUS_UPGRADE_DAYS = 60;
export const LEVEL_SCALE = [1, 1.6, 2.3];
export const LEVEL_NAME = ['I', 'II', 'III'];
export const focusUpkeepDaily = (d: FocusDef, level: number) => (d.upkeep / 7) * (1 + 0.5 * (level - 1));
export const focusUpgradeCost = (level: number) => 40 * level;
/** the focus above this one in its branch, which must reach Level II first */
export function focusPrereq(id: string) {
  const d = focusDef(id);
  if (!d) return undefined;
  const branch = FOCUSES.filter((f) => f.school === d.school);
  const i = branch.findIndex((f) => f.id === id);
  return i > 0 ? branch[i - 1] : undefined;
}
export const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime()) / 864e5);
/** days until a held focus can go up a level (0: now), or null at the top level */
export function focusDaysToUpgrade(s: GameState, f: { level?: number; levelSince?: string; since: string }) {
  if ((f.level ?? 1) >= 3) return null;
  return Math.max(0, FOCUS_UPGRADE_DAYS - daysBetween(f.levelSince ?? f.since, s.date));
}
export function upgradeFocus(s: GameState, id: string): string | null {
  const n = nationOf(s);
  const f = n.focuses.find((x) => x.id === id);
  if (!f) return 'Not in force';
  const left = focusDaysToUpgrade(s, f);
  if (left === null) return 'Already at the top level';
  if (left > 0) return `Ready in ${left} days`;
  const cost = focusUpgradeCost(f.level ?? 1);
  if (s.player.pc < cost) return `Needs ${cost} political capital`;
  s.player.pc -= cost;
  f.level = (f.level ?? 1) + 1;
  f.levelSince = s.date;
  (n.focusBest = n.focusBest ?? {})[id] = Math.max(n.focusBest[id] ?? 0, f.level);
  // the ready notice is answered
  for (const m of s.inbox) if ((m.data?.polFocus as { id?: string } | undefined)?.id === id && !m.acked) m.acked = m.read = true;
  if (f.level >= 3) {
    const d = focusDef(id)!;
    msg(s, { from: s.chiefOfStaffId, title: `Political Focus Complete: ${d.name}`, body: `${d.name} has reached Level III, its full strength. Drop it any time: it keeps its level for when you take it up again.`, kind: 'info', popup: true, data: { polFocus: { id, level: 3, done: true } } });
  }
  return null;
}
export function dropFocus(s: GameState, id: string) {
  const n = nationOf(s);
  n.focuses = n.focuses.filter((f) => f.id !== id);
}

export const REPLACE_FACTION_COST = 2000;
/** only a party leader (or the head of government) can reshape whose voice counts, and it is very expensive */
export function canReplaceFaction(s: GameState) {
  return isLeader(s) || s.government.pmId === player(s).id;
}
export function replaceFaction(s: GameState, oldId: string, newId: string): string | null {
  const n = nationOf(s);
  if (!canReplaceFaction(s)) return 'Only a party leader can reshape whose voice counts';
  if (s.player.pc < REPLACE_FACTION_COST) return `Needs ${REPLACE_FACTION_COST} political capital`;
  if (n.factions.some((f) => f.id === newId)) return 'Already one of the three';
  const i = n.factions.findIndex((f) => f.id === oldId);
  if (i < 0) return 'Not found';
  s.player.pc -= REPLACE_FACTION_COST;
  n.factions[i] = { id: newId, opinion: clamp(factionTarget(s, newId), 20, 80) };
  news(s, { outlet: 'The National Ledger', headline: `${factionDef(newId)?.name} gain the government's ear; ${factionDef(oldId)?.name} lose it`, tone: 'neutral' });
  return null;
}

/** A stimulus package: borrow to push the economy up the cycle. */
export const STIMULUS = { pc: 60, bn: (s: GameState) => (JUR.state ? 2 : JUR.mmp ? 3 : 20) };
export function stimulus(s: GameState): string | null {
  if (!governmentDecider(s)) return 'Only the head of government or the Treasurer can announce a stimulus';
  if (s.player.pc < STIMULUS.pc) return `Needs ${STIMULUS.pc} political capital`;
  if (nationOf(s).econLevel >= 5) return 'The economy is already booming';
  s.player.pc -= STIMULUS.pc;
  const e = s.national.economy;
  const bn = STIMULUS.bn(s);
  e.budget -= bn;
  nationOf(s).econDrift += 55;
  e.growth += 0.25;
  news(s, { outlet: 'The National Ledger', headline: `$${bn} billion stimulus to kick-start the economy`, tone: 'neutral' });
  pressure(s, playerBloc(s), 0.1, 'Economic stimulus');
  return null;
}

/** For the political screen: the party's name for the governing side. */
export const governingName = (s: GameState) => partyName(s, s.government.party);
