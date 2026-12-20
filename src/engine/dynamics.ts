// Poll dynamics: issue salience shocks, issue ownership, and multi-week surges.
import { BLOCS, ISSUES, type PollBloc } from '../data/parties';
import { news, log, clamp, pressure } from './helpers';
import { JUR } from './jur';
import { ownPollParties } from './newParty';
import type { GameState, Surge } from './types';
import type { Rng } from './rng';

export const BASE_SALIENCE: Record<string, number> = { economy: 8, housing: 8, health: 6, welfare: 6, climate: 5, immigration: 5, crime: 4, transport: 3, defence: 3, education: 3 };

/** Which blocs gain when an issue is front of mind (per salience point above normal). */
const OWNERS: Record<string, Partial<Record<PollBloc, number>>> = {
  housing: { GRN: 0.6, IND: 0.2, OTH: 0.2 },
  climate: { GRN: 1, IND: 0.5, COAL: -0.4 },
  immigration: { ONP: 1, COAL: 0.4, GRN: -0.2 },
  health: { ALP: 0.6, GRN: 0.2 },
  economy: { COAL: 0.5, ONP: 0.2, OTH: 0.2 }, // plus a penalty for the government (below)
  defence: { COAL: 0.5, ONP: 0.2 },
  education: { ALP: 0.4, GRN: 0.3 },
  crime: { COAL: 0.6, ONP: 0.6, OTH: 0.2, GRN: -0.2 },
  transport: { ALP: 0.2, IND: 0.3, COAL: 0.2 },
  welfare: { ALP: 0.4, GRN: 0.4, ONP: 0.2 },
};

const SHOCKS: { issue: string; headline: string; size: [number, number]; econ?: (s: GameState) => void }[] = [
  { issue: 'economy', headline: 'Petrol tops $2.30 a litre as grocery bills climb', size: [1, 2] },
  { issue: 'economy', headline: 'Reserve Bank lifts the cash rate, mortgage holders hit', size: [1.2, 2.2], econ: (s) => (s.national.economy.cashRate += 0.25) },
  { issue: 'housing', headline: 'Rents hit record highs in every capital city', size: [1.2, 2.2] },
  { issue: 'housing', headline: 'Home ownership for under-35s falls to a new low', size: [0.8, 1.6] },
  { issue: 'climate', headline: 'Catastrophic bushfire danger declared across the south-east', size: [1.5, 3] },
  { issue: 'climate', headline: 'Record floods inundate towns along the east coast', size: [1.5, 2.8] },
  { issue: 'immigration', headline: 'Net overseas migration hits a record high', size: [1.2, 2.4] },
  { issue: 'health', headline: 'Emergency department waits blow out as bulk billing falls', size: [1, 2] },
  { issue: 'defence', headline: 'Regional tensions rise after naval stand-off', size: [1.2, 2.5] },
  { issue: 'crime', headline: 'Spate of violent home invasions dominates the news', size: [1.4, 2.6] },
  { issue: 'welfare', headline: 'Food bank demand doubles as payments fall behind rents', size: [1, 2] },
  { issue: 'transport', headline: 'Commuter chaos as rail network breaks down for a week', size: [1, 2] },
  { issue: 'economy', headline: 'Major manufacturer announces thousands of job cuts', size: [1, 2], econ: (s) => (s.national.economy.unemployment += 0.15) },
  { issue: 'climate', headline: 'Drought declared across the Murray–Darling Basin', size: [1, 2] },
  { issue: 'education', headline: 'TAFE waiting lists and HECS debts spark student protests', size: [0.8, 1.6] },
];

const BLOC_NAME: Record<PollBloc, string> = { ALP: 'Labor', COAL: 'the Coalition', GRN: 'the Greens', ONP: 'One Nation', IND: 'independents', OTH: 'minor parties' };
/** A polling bloc's name in the news: abroad, the party that fills it (never an Australian party's name). */
function blocLabel(s: GameState, b: PollBloc) {
  if (!JUR.noTpp) return BLOC_NAME[b];
  if (b === 'IND') return 'independents';
  if (b === 'OTH') return 'minor parties';
  return s.parties[b === 'COAL' ? 'LIB' : b]?.short ?? BLOC_NAME[b];
}
const SURGE_WEIGHT: Record<PollBloc, number> = { ALP: 1, COAL: 1, GRN: 2, ONP: 2.5, IND: 1.5, OTH: 1.5 };

const issueName = (id: string) => ISSUES.find((i) => i.id === id)?.name.toLowerCase() ?? id;

export function pollDynamics(s: GameState, rng: Rng) {
  const sal = s.national.salience;
  const govBloc: PollBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  const oppBloc: PollBloc = govBloc === 'ALP' ? 'COAL' : 'ALP';
  // 1. salience shocks: something happens and an issue jumps up the agenda
  const shockChance = s.phase === 'campaign' ? 0.16 : 0.1;
  if (rng.chance(shockChance)) {
    const sh = rng.pick(SHOCKS);
    const size = rng.range(sh.size[0], sh.size[1]);
    sal[sh.issue] = clamp((sal[sh.issue] ?? 4) + size, 0, 10);
    sh.econ?.(s);
    news(s, { outlet: rng.pick(['Commonwealth Broadcasting Service', 'The National Ledger', 'The Daily Bulletin']), headline: sh.headline, tone: 'neutral' });
    log(s, { kind: 'world', text: `${sh.headline} (${issueName(sh.issue)} rises up the agenda)` });
  }
  // 2. issue ownership: salient issues help the parties voters trust on them
  for (const [issue, owners] of Object.entries(OWNERS)) {
    const over = (sal[issue] ?? 0) - (BASE_SALIENCE[issue] ?? 4);
    if (Math.abs(over) < 0.2) continue;
    const lab = cap(issueName(issue));
    for (const [b, w] of Object.entries(owners)) pressure(s, b as PollBloc, over * (w ?? 0) * 0.012, lab);
    if (issue === 'economy' || issue === 'housing' || issue === 'welfare' || issue === 'crime') {
      pressure(s, govBloc, -over * 0.014, lab);
      pressure(s, oppBloc, over * 0.006, lab);
    }
  }
  // 3. surges: a party catches a wave (or a slump) for several weeks
  const surges = (s.national.surges = s.national.surges ?? []);
  for (const sg of surges) {
    const t = sg.weeks / sg.length;
    const shape = Math.sin(Math.PI * (1 - t * 0.85)); // build up, peak, fade
    pressure(s, sg.bloc, sg.dir * sg.strength * Math.max(0.25, shape), sg.dir > 0 ? `${cap(blocLabel(s, sg.bloc))} momentum` : `${cap(blocLabel(s, sg.bloc))} slump`);
    sg.weeks -= 1;
    if (sg.weeks === 0) news(s, { outlet: 'The National Ledger', headline: sg.dir > 0 ? `${cap(blocLabel(s, sg.bloc))}${/s$/.test(blocLabel(s, sg.bloc)) ? '’' : '’s'} surge levels off` : `${cap(blocLabel(s, sg.bloc))} steady after weeks of losses`, tone: 'neutral' });
  }
  s.national.surges = surges.filter((x) => x.weeks > 0);
  if (s.national.surges.length < 2 && rng.chance(s.phase === 'campaign' ? 0.09 : 0.06)) {
    // abroad every polled party can catch a wave (and no party that does not exist there can)
    const pool = (JUR.noTpp ? [...BLOCS.filter((b) => b === 'ALP' || b === 'COAL' || b === 'IND' || !!s.parties[b]), ...ownPollParties(s)] : [...BLOCS]) as PollBloc[];
    const bloc = rng.weighted(pool, (b) => (SURGE_WEIGHT[b] ?? (((s.national.primary as Record<string, number>)[b] ?? 0) > 1.5 ? 1.6 : 0.3)) * (s.national.surges!.some((x) => x.bloc === b) ? 0 : 1));
    const minor = bloc !== 'ALP' && bloc !== 'COAL';
    const dir: 1 | -1 = minor ? (rng.chance(0.75) ? 1 : -1) : rng.chance(0.5) ? 1 : -1;
    // the reason is the bloc's most salient issue
    const owned = Object.entries(OWNERS)
      .filter(([, o]) => (o[bloc] ?? 0) > 0)
      .sort((a, b) => (sal[b[0]] ?? 0) - (sal[a[0]] ?? 0));
    const mine = Object.entries(s.parties[bloc]?.issues ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0];
    const issue = owned[0]?.[0] ?? mine ?? 'economy';
    const reason = dir > 0 ? `${issueName(issue)} dominates the news` : rng.pick(['internal brawling', 'a poorly received policy launch', 'a leadership wobble', 'voter fatigue']);
    const length = rng.int(5, 14);
    const sg: Surge = { bloc, dir, strength: rng.range(0.18, 0.5) * (minor ? 0.8 : 1), weeks: length, length, reason, started: s.date };
    s.national.surges.push(sg);
    news(s, {
      outlet: rng.pick(['The National Ledger', 'The Daily Bulletin', 'Commonwealth Broadcasting Service']),
      headline: dir > 0 ? `${cap(blocLabel(s, bloc))} on the rise as ${reason}` : (JUR.noTpp ? `Support for ${blocLabel(s, bloc)} slides amid ${reason}` : `${cap(blocLabel(s, bloc))} slide in the polls amid ${reason}`),
      tone: 'neutral',
    });
    log(s, { kind: 'world', text: `${cap(blocLabel(s, bloc))} ${dir > 0 ? 'began to rise' : 'began to fall'} in the polls (${reason})` });
  }
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

export function surgeLabel(sg: Surge, s?: GameState) {
  return `${cap(s ? blocLabel(s, sg.bloc) : BLOC_NAME[sg.bloc] ?? sg.bloc)} ${sg.dir > 0 ? "rising" : "falling"}: ${sg.reason}`;
}

/** Bring older saves up to date with the current issue list. */
export function migrateIssues(s: GameState) {
  for (const i of ISSUES) if (typeof s.national.salience[i.id] !== 'number') s.national.salience[i.id] = BASE_SALIENCE[i.id] ?? 4;
  for (const k of Object.keys(s.national.salience)) if (!ISSUES.some((i) => i.id === k)) delete s.national.salience[k];
  for (const p of Object.values(s.parties)) for (const i of ISSUES) if (typeof p.issues[i.id] !== 'number') p.issues[i.id] = 0.3;
}
