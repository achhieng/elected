/**
 * Events and Decisions: national projects that take months and money, political decisions with a
 * cooldown, decisions any member can take in their own electorate, and the requests internal
 * factions bring to the government. Their lasting effects on the books live in nation.mods.
 */
import { JUR } from './jur';
import { clamp, msg, news, player, pressure, playerBloc, isMP, inGovernment } from './helpers';
import { addDays } from './setup';
import { nationOf, governmentDecider, factionDef, daysBetween, addVolunteers, effectText } from './nation';
import type { GameState } from './types';
import type { Rng } from './rng';

/** The head of government, or (when a portfolio is given) the minister who holds it. */
export function canDirect(s: GameState, who?: RegExp) {
  const me = player(s);
  if (s.government.pmId === me.id) return true;
  if (!who || !me.portfolio || !inGovernment(s, me.party)) return false;
  return who.test(me.portfolio);
}

/** Scale for money: the federal figures are the base; a state or New Zealand is smaller. */
export const bnScale = () => (JUR.mmp ? 0.15 : JUR.state ? 0.25 : 1);
const bnText = (v: number) => `$${v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2)}bn`;

export interface Payoff {
  /** $bn a year, before scaling */
  revenue?: number;
  spending?: number;
  /** how long the revenue or spending change lasts, in days (none: for good) */
  days?: number;
  growth?: number;
  momentum?: number;
  approval?: number;
  corruption?: number;
  issues?: Record<string, number>;
  factions?: Record<string, number>;
  local?: number;
  volunteers?: number;
  recognition?: number;
  money?: number;
}

export interface ProjectDef {
  id: string;
  name: string;
  cat: 'Construction' | 'Resources and Industry';
  icon: string;
  desc: string;
  days: number;
  /** $bn, before scaling, spread over the build */
  cost: number;
  pc: number;
  done: Payoff;
  /** the minister whose portfolio matches can commission it too */
  who?: RegExp;
}
export const PROJECTS: ProjectDef[] = [
  { id: 'rail', name: 'High-Speed Rail Corridor', cat: 'Construction', icon: 'road', desc: 'Fast rail between the major cities.', days: 720, cost: 14, pc: 150, done: { growth: 0.15, momentum: 40, revenue: 1.2, approval: 0.6 }, who: /infra|transport/i },
  { id: 'broadband', name: 'National Broadband Upgrade', cat: 'Construction', icon: 'chip', desc: 'Fibre to every town.', days: 360, cost: 5, pc: 80, done: { growth: 0.1, revenue: 0.8, factions: { tech: 10 } }, who: /infra|communic/i },
  { id: 'hospitals', name: 'Hospital Building Program', cat: 'Construction', icon: 'hospital', desc: 'New wards and emergency departments.', days: 300, cost: 4, pc: 60, done: { approval: 1, issues: { health: 6 }, factions: { community: 6 } }, who: /health/i },
  { id: 'housing', name: 'Social and Affordable Housing', cat: 'Construction', icon: 'house', desc: 'Thousands of new public and affordable homes.', days: 420, cost: 6, pc: 70, done: { approval: 0.8, issues: { housing: 8 }, factions: { community: 8, unions: 4 } }, who: /housing/i },
  { id: 'ports', name: 'Ports and Freight Upgrade', cat: 'Construction', icon: 'anchor', desc: 'Faster freight through the ports.', days: 240, cost: 3, pc: 50, done: { revenue: 0.5, momentum: 20, factions: { business: 5, smallbiz: 4 } }, who: /infra|trade/i },
  { id: 'minerals', name: 'Critical Minerals Processing', cat: 'Resources and Industry', icon: 'pick', desc: 'Refine lithium and rare earths at home.', days: 540, cost: 4, pc: 90, done: { revenue: 2, momentum: 35, factions: { resources: 12, environment: -8, unions: 5 } }, who: /industry|resource/i },
  { id: 'renewables', name: 'Renewable Energy Zones', cat: 'Resources and Industry', icon: 'sun', desc: 'Wind, solar and transmission for the grid.', days: 480, cost: 7, pc: 90, done: { revenue: 0.8, momentum: 25, issues: { climate: 8 }, factions: { environment: 12, resources: -6 } }, who: /climate|energy|environment/i },
  { id: 'gas', name: 'Gas Field Development', cat: 'Resources and Industry', icon: 'bolt', desc: 'Open a new gas field for export and the domestic market.', days: 300, cost: 1, pc: 60, done: { revenue: 1.8, factions: { resources: 10, environment: -12 }, issues: { climate: -5 } }, who: /resource|energy|industry/i },
  { id: 'manufacturing', name: 'Advanced Manufacturing Fund', cat: 'Resources and Industry', icon: 'tower', desc: 'Co-invest in local factories.', days: 360, cost: 3, pc: 70, done: { growth: 0.1, revenue: 0.6, factions: { unions: 8, business: 4 } }, who: /industry/i },
  { id: 'agExports', name: 'Agricultural Export Deal', cat: 'Resources and Industry', icon: 'wheat', desc: 'Open new markets for farm exports.', days: 180, cost: 0.5, pc: 40, done: { revenue: 0.4, factions: { farmers: 10 } }, who: /agri|trade/i },
];

export interface DecisionDef {
  id: string;
  name: string;
  cat: 'Political Actions' | 'Economic Policy' | 'Your Electorate';
  icon: string;
  desc: string;
  pc: number;
  money?: number;
  /** days before it can be taken again */
  cooldown: number;
  gov: boolean;
  fx: Payoff;
  /** the ministers (besides the leader) who can take it */
  who?: RegExp;
}
export const DECISIONS: DecisionDef[] = [
  { id: 'royalCommission', name: 'Royal Commission into Integrity', cat: 'Political Actions', icon: 'gavel', desc: 'An inquiry with teeth into misconduct in public life.', pc: 80, cooldown: 720, gov: true, fx: { corruption: -8, approval: 0.5, spending: 0.1, days: 540 }, who: /attorney|justice/i },
  { id: 'adCampaign', name: 'National Advertising Campaign', cat: 'Political Actions', icon: 'megaphone', desc: 'Sell the government’s record on every screen.', pc: 30, cooldown: 120, gov: true, fx: { approval: 0.6, spending: 0.3, days: 90 }, who: /^$/ },
  { id: 'summit', name: 'Investment Summit', cat: 'Political Actions', icon: 'tower', desc: 'Bring global investors to the table.', pc: 40, cooldown: 270, gov: true, fx: { momentum: 20, factions: { business: 8, banks: 6 } }, who: /industry|trade|treasur/i },
  { id: 'taxCrackdown', name: 'Tax Compliance Crackdown', cat: 'Economic Policy', icon: 'coin', desc: 'More auditors and tougher penalties for avoidance.', pc: 50, cooldown: 365, gov: true, fx: { revenue: 1.5, days: 365, factions: { business: -5, banks: -5 } }, who: /treasur|financ/i },
  { id: 'relief', name: 'Cost-of-Living Relief Package', cat: 'Economic Policy', icon: 'family', desc: 'Energy rebates and help with bills for a year.', pc: 40, cooldown: 365, gov: true, fx: { spending: 3, days: 365, approval: 1.2, issues: { cost: 6 }, factions: { community: 6 } }, who: /social|treasur/i },
  { id: 'efficiency', name: 'Public Service Efficiency Review', cat: 'Economic Policy', icon: 'scissors', desc: 'Find savings across every department, for good.', pc: 60, cooldown: 540, gov: true, fx: { spending: -2, factions: { publicService: -12, unions: -6, banks: 4 } }, who: /financ|treasur/i },
  { id: 'stimulus', name: 'Economic Stimulus', cat: 'Economic Policy', icon: 'econ', desc: 'Borrow to push the economy up the cycle.', pc: 60, cooldown: 365, gov: true, fx: { spending: 20, days: 365, momentum: 55, growth: 0.25 }, who: /treasur/i },
  { id: 'localGrants', name: 'Community Grants Round', cat: 'Your Electorate', icon: 'hands', desc: 'Small grants for local clubs and charities.', pc: 15, money: 2000, cooldown: 90, gov: false, fx: { local: 1.2 } },
  { id: 'memberDrive', name: 'Branch Membership Drive', cat: 'Your Electorate', icon: 'people', desc: 'Sign up new members and helpers.', pc: 25, money: 1000, cooldown: 120, gov: false, fx: { volunteers: 8 } },
  { id: 'mediaTour', name: 'Regional Media Tour', cat: 'Your Electorate', icon: 'paper', desc: 'Local radio, papers and TV across the regions.', pc: 20, cooldown: 90, gov: false, fx: { recognition: 1.5 } },
  { id: 'localProject', name: 'Lobby for a Local Project', cat: 'Your Electorate', icon: 'road', desc: 'A road, a pool or a clinic for your electorate. Takes about four months.', pc: 30, money: 5000, cooldown: 240, gov: false, fx: { local: 3 } },
];

/** Give a payoff to the government (and the player, for personal parts). */
export function applyPayoff(s: GameState, p: Payoff, label: string) {
  const n = nationOf(s);
  const k = bnScale();
  if (p.revenue || p.spending) (n.mods = n.mods ?? []).push({ id: `${label}-${s.date}`, label, revenue: (p.revenue ?? 0) * k, spending: (p.spending ?? 0) * k, until: p.days ? addDays(s.date, p.days) : undefined });
  if (p.growth) s.national.economy.growth += p.growth;
  if (p.momentum) n.econDrift = clamp(n.econDrift + p.momentum, -100, 100);
  if (p.approval) {
    const sh = (s.national.apprShock = s.national.apprShock ?? { pm: 0, opp: 0 });
    sh.pm += p.approval;
  }
  if (p.corruption) n.corruption = clamp(n.corruption + p.corruption, 0, 100);
  if (p.issues && s.mood) for (const [i, v] of Object.entries(p.issues)) s.mood.issues[i] = clamp((s.mood.issues[i] ?? 50) + v, 0, 100);
  if (p.factions) for (const [id, v] of Object.entries(p.factions)) {
    const f = n.factions.find((x) => x.id === id);
    if (f) f.opinion = clamp(f.opinion + v, 0, 100);
  }
  const st = s.player.stats;
  if (p.local) st.localPopularity += p.local;
  if (p.recognition) st.recognition += p.recognition;
  if (p.volunteers) addVolunteers(s, p.volunteers, true);
  if (p.money) s.player.money += p.money;
}

/** What a payoff does, line by line, each marked good (true) or bad (false) for the government. */
export function payoffParts(p: Payoff): { text: string; good: boolean }[] {
  const k = bnScale();
  const out: { text: string; good: boolean }[] = [];
  const dur = p.days ? ` for ${p.days} days` : '';
  if (p.revenue) out.push({ text: `Revenue ${p.revenue > 0 ? '+' : '−'}${bnText(Math.abs(p.revenue * k))} a year${dur}`, good: p.revenue > 0 });
  if (p.spending) out.push({ text: `Spending ${p.spending > 0 ? '+' : '−'}${bnText(Math.abs(p.spending * k))} a year${dur}`, good: p.spending < 0 });
  if (p.growth) out.push({ text: `GDP growth ${p.growth > 0 ? '+' : '−'}${Math.abs(p.growth)} points`, good: p.growth > 0 });
  if (p.momentum) out.push({ text: `Economic momentum ${p.momentum > 0 ? '+' : '−'}${Math.abs(p.momentum)}`, good: p.momentum > 0 });
  if (p.approval) out.push({ text: `Leader approval ${p.approval > 0 ? '+' : '−'}${Math.abs(p.approval)}`, good: p.approval > 0 });
  if (p.corruption) out.push({ text: `Corruption ${p.corruption > 0 ? '+' : '−'}${Math.abs(p.corruption)}`, good: p.corruption < 0 });
  if (p.local) out.push({ text: `Local popularity +${p.local}`, good: true });
  if (p.volunteers) out.push({ text: `+${p.volunteers} volunteers`, good: true });
  if (p.recognition) out.push({ text: `Recognition +${p.recognition}`, good: true });
  if (p.money) out.push({ text: `Money ${p.money > 0 ? '+' : '−'}$${Math.abs(p.money).toLocaleString()}`, good: p.money > 0 });
  if (p.factions) for (const [id, v] of Object.entries(p.factions)) out.push({ text: `${factionDef(id)?.name ?? id} opinion ${v > 0 ? '+' : '−'}${Math.abs(v)}`, good: v > 0 });
  if (p.issues) for (const [id, v] of Object.entries(p.issues)) out.push({ text: `Public mood on ${ISSUE_NAME[id] ?? id} ${v > 0 ? '+' : '−'}${Math.abs(v)}`, good: v > 0 });
  return out;
}
const ISSUE_NAME: Record<string, string> = { cost: 'the cost of living', health: 'health', climate: 'climate', housing: 'housing', wages: 'wages', crime: 'crime', immigration: 'immigration', education: 'education', welfare: 'welfare', economy: 'the economy' };
/** What a payoff does, in short. */
export function payoffText(p: Payoff) {
  return payoffParts(p).map((x) => x.text).join(' · ');
}

/** The books: the extra revenue and spending from projects and decisions in force ($bn a year). */
export function nationAdj(s: GameState) {
  const mods = s.nation?.mods ?? [];
  let revenue = 0;
  let spending = 0;
  for (const m of mods) {
    if (m.until && m.until < s.date) continue;
    revenue += m.revenue ?? 0;
    spending += m.spending ?? 0;
  }
  // projects under construction cost money every year they are being built
  for (const p of s.nation?.projects ?? []) {
    if (p.finished) continue;
    const d = PROJECTS.find((x) => x.id === p.id);
    if (d) spending += (d.cost * bnScale()) / Math.max(0.5, d.days / 365);
  }
  return { revenue, spending };
}

// ---------------------------------------------------------------- the player's choices
export function projectWhy(s: GameState, id: string): string | null {
  const d = PROJECTS.find((x) => x.id === id);
  if (!d) return 'Unknown project';
  if (!canDirect(s, d.who)) return `Only the ${JUR.leader} or the minister responsible can commission it`;
  const n = nationOf(s);
  if ((n.projects ?? []).some((p) => p.id === id && !p.finished)) return 'Already underway';
  if ((n.projects ?? []).some((p) => p.id === id && p.finished)) return 'Already built';
  if ((n.projects ?? []).filter((p) => !p.finished).length >= 3) return 'Three projects are already underway';
  if (s.player.pc < d.pc) return `Needs ${d.pc} political capital`;
  return null;
}
export function startProject(s: GameState, id: string): string | null {
  const why = projectWhy(s, id);
  if (why) return why;
  const d = PROJECTS.find((x) => x.id === id)!;
  const n = nationOf(s);
  s.player.pc -= d.pc;
  (n.projects = n.projects ?? []).push({ id, started: s.date, done: addDays(s.date, d.days) });
  news(s, { outlet: 'The National Ledger', headline: `Work begins on the ${d.name}`, tone: 'good' });
  pressure(s, playerBloc(s), 0.05, d.name);
  return null;
}

export function decisionWhy(s: GameState, id: string): string | null {
  const d = DECISIONS.find((x) => x.id === id);
  if (!d) return 'Unknown decision';
  if (d.gov && !canDirect(s, d.who)) return `Only the ${JUR.leader} or the minister responsible can`;
  if (!d.gov && !isMP(s) && d.id !== 'memberDrive') return 'Needs a seat in Parliament';
  const cd = nationOf(s).cooldowns?.[id];
  if (cd && cd > s.date) return `Available again in ${daysBetween(s.date, cd)} days`;
  if (id === 'stimulus' && nationOf(s).econLevel >= 5) return 'The economy is already booming';
  if (s.player.pc < d.pc) return `Needs ${d.pc} political capital`;
  if ((d.money ?? 0) > s.player.money) return `Needs $${(d.money ?? 0).toLocaleString()}`;
  return null;
}
export function takeDecision(s: GameState, id: string): string | null {
  const why = decisionWhy(s, id);
  if (why) return why;
  const d = DECISIONS.find((x) => x.id === id)!;
  const n = nationOf(s);
  s.player.pc -= d.pc;
  s.player.money -= d.money ?? 0;
  (n.cooldowns = n.cooldowns ?? {})[id] = addDays(s.date, d.cooldown);
  if (id === 'localProject') {
    // a local project takes about four months to open
    (n.projects = n.projects ?? []).push({ id: 'local', started: s.date, done: addDays(s.date, 120), seatId: player(s).seatId });
    return null;
  }
  applyPayoff(s, d.fx, d.name);
  if (d.gov) news(s, { outlet: 'The National Ledger', headline: `Government announces: ${d.name}`, tone: 'neutral' });
  return null;
}

// ---------------------------------------------------------------- faction requests
interface RequestChoice {
  id: string;
  label: string;
  /** opinion change for the faction asking */
  op: number;
  pc?: number;
  fx?: Payoff;
}
interface RequestDef {
  faction: string;
  title: string;
  body: string;
  choices: RequestChoice[];
}
const REQUESTS: RequestDef[] = [
  { faction: 'smallbiz', title: 'Business Owners Request a Tax Cut', body: 'Representatives of small and medium businesses say costs are crushing them and want temporary tax relief.', choices: [
    { id: 'a', label: 'Agree to cut some taxes', op: 14, fx: { revenue: -1.2, days: 365, approval: 0.3 } },
    { id: 'b', label: 'The Budget can’t take it', op: -10 },
    { id: 'c', label: 'Raise company tax on big firms to pay for it', op: 8, pc: 15, fx: { factions: { business: -10, banks: -6 } } },
  ] },
  { faction: 'smallbiz', title: 'Small Business Wants Less Red Tape', body: 'Small firms want licensing and reporting rules cut back.', choices: [
    { id: 'a', label: 'Launch a red-tape cut', op: 12, pc: 15, fx: { momentum: 8, factions: { unions: -4 } } },
    { id: 'b', label: 'The rules are there for a reason', op: -8 },
  ] },
  { faction: 'banks', title: 'The Bankers Want Looser Lending Rules', body: 'International banks want capital requirements eased so they can lend more.', choices: [
    { id: 'a', label: 'Ease the rules', op: 14, fx: { momentum: 15, factions: { community: -6 } } },
    { id: 'b', label: 'Hold the line on stability', op: -10, fx: { corruption: -1 } },
    { id: 'c', label: 'Ease them, but impose a bank levy', op: 2, pc: 15, fx: { revenue: 1, factions: { business: -3 } } },
  ] },
  { faction: 'banks', title: 'Bankers Warn on the Debt', body: 'The international bankers want a credible plan to bring the debt down.', choices: [
    { id: 'a', label: 'Commit to spending restraint', op: 12, fx: { spending: -1, factions: { publicService: -6, community: -5 } } },
    { id: 'b', label: 'Growth comes first', op: -8 },
  ] },
  { faction: 'resources', title: 'Miners Seek Approval for a New Project', body: 'A resources company wants fast-tracked approval for a large new mine.', choices: [
    { id: 'a', label: 'Fast-track the approval', op: 14, fx: { revenue: 0.8, issues: { climate: -4 }, factions: { environment: -10 } } },
    { id: 'b', label: 'It goes through the usual process', op: -8 },
    { id: 'c', label: 'Approve it with a higher royalty', op: 4, pc: 15, fx: { revenue: 1.4 } },
  ] },
  { faction: 'resources', title: 'The Resources Industry Opposes a Royalty Rise', body: 'Rumours of a royalty increase have the industry threatening an advertising campaign.', choices: [
    { id: 'a', label: 'Rule out any increase', op: 12, fx: { factions: { community: -4 } } },
    { id: 'b', label: 'Raise royalties anyway', op: -14, fx: { revenue: 1.5, approval: -0.4 } },
  ] },
  { faction: 'business', title: 'Big Business Wants a Company Tax Cut', body: 'The big end of town says a lower company tax rate would bring investment.', choices: [
    { id: 'a', label: 'Cut the rate', op: 14, fx: { revenue: -2, momentum: 12 } },
    { id: 'b', label: 'Not while there is a deficit', op: -10 },
  ] },
  { faction: 'unions', title: 'The Unions Want a Pay Rise Backed', body: 'The trade unions want the government to back a big increase to minimum wages.', choices: [
    { id: 'a', label: 'Back the pay rise', op: 14, fx: { issues: { wages: 6 }, factions: { smallbiz: -10, business: -6 } } },
    { id: 'b', label: 'Stay out of it', op: -10 },
    { id: 'c', label: 'Back a modest rise', op: 6, pc: 10, fx: { factions: { smallbiz: -3 } } },
  ] },
  { faction: 'iwi', title: 'Iwi Leaders Seek a Treaty Settlement', body: 'Iwi want the government to settle a long-standing claim.', choices: [
    { id: 'a', label: 'Settle the claim', op: 16, fx: { spending: 0.3, days: 365, factions: { farmers: -4 } } },
    { id: 'b', label: 'Not this term', op: -12 },
  ] },
  { faction: 'environment', title: 'Climate Groups Want a Faster Target', body: 'Environment groups want a tougher emissions target.', choices: [
    { id: 'a', label: 'Bring the target forward', op: 14, fx: { issues: { climate: 6 }, factions: { resources: -10, farmers: -5 } } },
    { id: 'b', label: 'The current target stands', op: -10 },
  ] },
  { faction: 'business', title: 'Big Business Wants Industrial Relations Reform', body: 'The Business Council wants legislation to loosen enterprise bargaining rules and make it easier to hire and fire.', choices: [
    { id: 'a', label: 'Introduce the bill', op: 14, pc: 20, fx: { momentum: 10, factions: { unions: -16, community: -4 } } },
    { id: 'b', label: 'Hold a review first', op: 3, pc: 5, fx: { factions: { unions: -3 } } },
    { id: 'c', label: 'Rule it out', op: -12, fx: { factions: { unions: 6 } } },
  ] },
  { faction: 'unions', title: 'Unions Demand Same Job, Same Pay Laws', body: 'The trade unions want legislation stopping labour-hire firms undercutting directly employed workers.', choices: [
    { id: 'a', label: 'Legislate same job, same pay', op: 16, pc: 20, fx: { issues: { wages: 5 }, factions: { business: -12, resources: -8, smallbiz: -4 } } },
    { id: 'b', label: 'Apply it to big employers only', op: 7, pc: 10, fx: { factions: { business: -5 } } },
    { id: 'c', label: 'Leave it to the umpire', op: -12, fx: { factions: { business: 4 } } },
  ] },
  { faction: 'iwi', title: 'Iwi Seek Co-Governance of Fresh Water', body: 'Iwi leaders want a shared say over the management of rivers and lakes, written into law.', choices: [
    { id: 'a', label: 'Legislate co-governance', op: 16, pc: 25, fx: { approval: -0.4, factions: { farmers: -12, business: -4 } } },
    { id: 'b', label: 'Advisory boards only', op: 4, pc: 8, fx: { factions: { farmers: -3 } } },
    { id: 'c', label: 'Decline', op: -14, fx: { factions: { farmers: 5 } } },
  ] },
  { faction: 'environment', title: 'Environment Groups Want a Ban on New Coal Mines', body: 'Climate campaigners want a law stopping any new coal mine from being approved.', choices: [
    { id: 'a', label: 'Legislate the ban', op: 18, pc: 25, fx: { revenue: -0.8, issues: { climate: 8 }, factions: { resources: -18, unions: -6 } } },
    { id: 'b', label: 'Assess each mine on climate grounds', op: 6, pc: 10, fx: { factions: { resources: -6 } } },
    { id: 'c', label: 'No ban', op: -12, fx: { factions: { resources: 5 } } },
  ] },
  { faction: 'farmers', title: 'Farmers Want Diesel Fuel Rebates Kept', body: 'Farm groups want a guarantee the fuel tax credit for farm machinery will never be cut.', choices: [
    { id: 'a', label: 'Guarantee the rebate in law', op: 14, fx: { revenue: -0.4, factions: { environment: -8 } } },
    { id: 'b', label: 'Keep it for this term', op: 5 },
    { id: 'c', label: 'Phase it down', op: -14, fx: { revenue: 0.6, factions: { environment: 6 } } },
  ] },
  { faction: 'farmers', title: 'Farmers Demand Drought Relief', body: 'After a dry season, farm groups want emergency grants and concessional loans.', choices: [
    { id: 'a', label: 'A full drought package', op: 14, fx: { spending: 1, days: 365, approval: 0.3 } },
    { id: 'b', label: 'Concessional loans only', op: 5, fx: { spending: 0.2, days: 365 } },
    { id: 'c', label: 'Existing support is enough', op: -12 },
  ] },
  { faction: 'faith', title: 'Faith Groups Want a Religious Discrimination Act', body: 'Churches want laws protecting religious schools and charities to hire staff who share their faith.', choices: [
    { id: 'a', label: 'Introduce the bill', op: 16, pc: 20, fx: { factions: { universities: -8, community: -6 }, approval: -0.2 } },
    { id: 'b', label: 'A narrower bill', op: 6, pc: 10, fx: { factions: { community: -2 } } },
    { id: 'c', label: 'Not now', op: -12, fx: { factions: { universities: 3 } } },
  ] },
  { faction: 'faith', title: 'Churches Seek Funding for Religious Schools', body: 'Faith groups want a bigger share of school funding for independent religious schools.', choices: [
    { id: 'a', label: 'Lift the funding', op: 14, fx: { spending: 0.6, factions: { unions: -6, universities: -3 } } },
    { id: 'b', label: 'Needs-based funding stays', op: -10, fx: { factions: { unions: 3 } } },
  ] },
  { faction: 'media', title: 'Media Owners Want Ownership Rules Relaxed', body: 'The big media companies want limits on owning newspapers, TV and radio in one market scrapped.', choices: [
    { id: 'a', label: 'Scrap the limits', op: 16, pc: 15, fx: { approval: 0.3, corruption: 2, factions: { tech: -4, community: -4 } } },
    { id: 'b', label: 'Loosen them a little', op: 6, pc: 8 },
    { id: 'c', label: 'Keep media diverse', op: -14, fx: { approval: -0.2 } },
  ] },
  { faction: 'media', title: 'News Outlets Want the Tech Giants to Pay', body: 'Publishers want a law making digital platforms pay for the news they carry.', choices: [
    { id: 'a', label: 'Legislate a bargaining code', op: 14, pc: 15, fx: { factions: { tech: -14 } } },
    { id: 'b', label: 'Let them negotiate', op: -8, fx: { factions: { tech: 4 } } },
  ] },
  { faction: 'publicService', title: 'The Public Service Wants an End to Contractors', body: 'Department heads want to bring work done by consultants back in-house, with permanent jobs.', choices: [
    { id: 'a', label: 'Bring the work in-house', op: 14, fx: { spending: 0.5, corruption: -1, factions: { unions: 6, business: -6 } } },
    { id: 'b', label: 'Cap consultant spending', op: 6, fx: { spending: -0.2 } },
    { id: 'c', label: 'Contractors stay', op: -12, fx: { factions: { business: 3 } } },
  ] },
  { faction: 'publicService', title: 'Public Servants Want a Pay Rise', body: 'The public sector unions and agency heads want wages to keep up with inflation.', choices: [
    { id: 'a', label: 'Match inflation', op: 14, fx: { spending: 1.2, factions: { unions: 6, banks: -4 } } },
    { id: 'b', label: 'A lower rise', op: 2, fx: { spending: 0.5 } },
    { id: 'c', label: 'A wage freeze', op: -16, fx: { factions: { unions: -8, banks: 4 } } },
  ] },
  { faction: 'universities', title: 'Universities Want Research Funding Restored', body: 'The sector wants research grants lifted and indexed to inflation.', choices: [
    { id: 'a', label: 'Lift and index the grants', op: 14, fx: { spending: 0.8, growth: 0.03, factions: { tech: 4 } } },
    { id: 'b', label: 'A one-off boost', op: 5, fx: { spending: 0.4, days: 365 } },
    { id: 'c', label: 'No new money', op: -12 },
  ] },
  { faction: 'universities', title: 'Universities Oppose a Cap on Foreign Students', body: 'Universities want the government to drop its plan to cap international student numbers.', choices: [
    { id: 'a', label: 'Drop the cap', op: 14, fx: { revenue: 0.4, issues: { housing: -3 } } },
    { id: 'b', label: 'A softer cap', op: 4, fx: { issues: { housing: 1 } } },
    { id: 'c', label: 'Keep the cap', op: -14, fx: { issues: { housing: 3 }, approval: 0.2 } },
  ] },
  { faction: 'security', title: 'Defence Chiefs Want Spending Lifted', body: 'The defence and security establishment wants defence spending raised to 2.5 per cent of GDP.', choices: [
    { id: 'a', label: 'Commit to 2.5 per cent', op: 16, fx: { spending: 4, approval: 0.2, factions: { community: -6 } } },
    { id: 'b', label: 'A gradual rise', op: 6, fx: { spending: 1.5 } },
    { id: 'c', label: 'Current plans stand', op: -12 },
  ] },
  { faction: 'security', title: 'Security Agencies Want New Surveillance Powers', body: 'The agencies want laws letting them access encrypted messages with a warrant.', choices: [
    { id: 'a', label: 'Pass the powers', op: 16, pc: 15, fx: { factions: { tech: -10, universities: -4 } } },
    { id: 'b', label: 'With strict oversight', op: 6, pc: 10, fx: { factions: { tech: -3 } } },
    { id: 'c', label: 'Refuse', op: -12, fx: { factions: { tech: 5 } } },
  ] },
  { faction: 'community', title: 'Charities Want Welfare Payments Raised', body: 'The community sector wants the unemployment payment lifted above the poverty line.', choices: [
    { id: 'a', label: 'Raise the rate', op: 16, fx: { spending: 2.5, approval: 0.3, factions: { banks: -6, smallbiz: -3 } } },
    { id: 'b', label: 'A modest rise', op: 6, fx: { spending: 0.8 } },
    { id: 'c', label: 'Not affordable', op: -12, fx: { factions: { banks: 3 } } },
  ] },
  { faction: 'community', title: 'The Community Sector Wants Gambling Ads Banned', body: 'Charities and health groups want a total ban on gambling advertising.', choices: [
    { id: 'a', label: 'Ban the ads', op: 14, pc: 15, fx: { approval: 0.3, factions: { media: -12 } } },
    { id: 'b', label: 'Restrict them in sport', op: 5, pc: 8, fx: { factions: { media: -4 } } },
    { id: 'c', label: 'Leave it', op: -10, fx: { factions: { media: 3 } } },
  ] },
  { faction: 'tech', title: 'Tech Firms Want R&D Tax Concessions', body: 'Startups want the research and development tax incentive made more generous.', choices: [
    { id: 'a', label: 'Expand the concession', op: 14, fx: { revenue: -0.6, growth: 0.04, factions: { universities: 3 } } },
    { id: 'b', label: 'For small firms only', op: 5, fx: { revenue: -0.2, factions: { smallbiz: 3 } } },
    { id: 'c', label: 'No change', op: -10 },
  ] },
  { faction: 'tech', title: 'Tech Companies Oppose a Social Media Age Limit', body: 'The platforms want the government to drop a ban on social media for under-16s.', choices: [
    { id: 'a', label: 'Drop the ban', op: 14, fx: { approval: -0.3, factions: { faith: -5, community: -4 } } },
    { id: 'b', label: 'Delay it for a review', op: 4 },
    { id: 'c', label: 'Press ahead', op: -14, fx: { approval: 0.3, factions: { faith: 4, media: 4 } } },
  ] },
];

export function factionRequest(s: GameState, rng: Rng) {
  const n = nationOf(s);
  const f = rng.pick(n.factions);
  const d = factionDef(f.id);
  if (!d) return;
  n.lastFactionAsk = s.date;
  const pool = REQUESTS.filter((r) => r.faction === f.id);
  const req: RequestDef = pool.length
    ? rng.pick(pool)
    : { faction: f.id, title: `${d.name} Want a Policy Change`, body: `${d.name} want a new policy on ${d.issue === 'cost' ? 'the cost of living' : d.issue}.`, choices: [
        { id: 'a', label: 'Give them what they want', op: 14, pc: 20 },
        { id: 'b', label: 'Meet them halfway', op: 6, pc: 8 },
        { id: 'c', label: 'Say no', op: -10 },
      ] };
  const idx = REQUESTS.indexOf(req);
  if (!governmentDecider(s)) {
    // the government decides; the player hears about it
    const c = rng.pick(req.choices);
    resolveRequest(s, f.id, idx, c.id, false);
    news(s, { outlet: 'The National Ledger', headline: `${req.title}: the government’s answer is “${c.label.toLowerCase()}”`, tone: 'neutral' });
    return;
  }
  msg(s, {
    from: s.chiefOfStaffId,
    title: req.title,
    body: `${req.body}\n\n${d.name} are ${f.opinion >= 60 ? 'content' : f.opinion < 40 ? 'hostile' : 'wavering'} (opinion ${Math.round(f.opinion)}). Content, they ${effectText(d.effect, true)}; hostile, they ${effectText(d.effect, false)}. Every choice has a price: check who else it moves.`,
    kind: 'challenge',
    popup: true,
    eventId: 'factionAsk',
    data: { faction: f.id, req: idx },
    choices: req.choices.map((c) => ({ id: c.id, label: c.label, hint: [`${d.name} ${c.op > 0 ? '+' : ''}${c.op}`, c.pc ? `${c.pc} PC` : '', c.fx ? payoffText(c.fx) : ''].filter(Boolean).join(' · ') })),
  });
}

export function resolveRequest(s: GameState, factionId: string, reqIdx: number, choice: string, byPlayer = true) {
  const n = nationOf(s);
  const f = n.factions.find((x) => x.id === factionId);
  const req = REQUESTS[reqIdx];
  const generic: RequestChoice[] = [
    { id: 'a', label: '', op: 14, pc: 20 },
    { id: 'b', label: '', op: 6, pc: 8 },
    { id: 'c', label: '', op: -10 },
  ];
  // older messages used yes/half/no
  const id = choice === 'yes' ? 'a' : choice === 'half' ? 'b' : choice === 'no' ? 'c' : choice;
  const c = (req && req.faction === factionId ? req.choices : generic).find((x) => x.id === id);
  if (!c) return '';
  if (byPlayer && c.pc && s.player.pc < c.pc) {
    if (f) f.opinion = clamp(f.opinion - 6, 0, 100);
    return 'You did not have the political capital, and they noticed.';
  }
  if (byPlayer && c.pc) s.player.pc -= c.pc;
  if (f) f.opinion = clamp(f.opinion + c.op, 0, 100);
  if (c.fx) applyPayoff(s, c.fx, req?.title ?? 'Faction request');
  return c.op > 0 ? `${factionDef(factionId)?.name} are pleased.` : `${factionDef(factionId)?.name} are not happy.`;
}

/** Weekly: finish projects, expire temporary changes, and now and then a faction asks for something. */
export function decisionsWeekly(s: GameState, rng: Rng) {
  const n = nationOf(s);
  for (const p of n.projects ?? []) {
    if (p.finished || p.done > s.date) continue;
    p.finished = true;
    if (p.id === 'local') {
      s.player.stats.localPopularity += 3;
      msg(s, { from: s.chiefOfStaffId, title: 'Your Local Project Has Opened', body: 'The project you lobbied for has opened in your electorate. Local popularity +3.', kind: 'info' });
      continue;
    }
    const d = PROJECTS.find((x) => x.id === p.id);
    if (!d) continue;
    applyPayoff(s, d.done, d.name);
    news(s, { outlet: 'The National Ledger', headline: `The ${d.name} is complete`, tone: 'good' });
    if (governmentDecider(s)) msg(s, { from: s.chiefOfStaffId, title: `${d.name} Complete`, body: `${d.name} is finished. ${payoffText(d.done)}.`, kind: 'info' });
  }
  n.mods = (n.mods ?? []).filter((m) => !m.until || m.until >= s.date);
  const last = n.lastFactionAsk;
  if ((!last || daysBetween(last, s.date) >= 49) && rng.chance(0.14)) factionRequest(s, rng);
}

/** A won election: the new government's members get a burst of political capital. */
export const ELECTION_PC = 250;
export function electionWinBonus(s: GameState) {
  s.player.pc += ELECTION_PC;
  msg(s, {
    from: s.chiefOfStaffId,
    title: 'Victory: A Mandate to Govern',
    body: `Your side has formed government. The win brings ${ELECTION_PC} political capital to spend on focuses, projects and decisions. Open Events and Decisions (W) to put it to work.`,
    kind: 'challenge',
    popup: true,
    eventId: 'mandate',
    choices: [{ id: 'ok', label: 'Claim the mandate', hint: `+${ELECTION_PC} political capital (already added)` }],
  });
}
