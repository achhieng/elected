/**
 * Random events for the jurisdiction as a whole: booms and downturns, resource finds, factory
 * closures, crime waves, strikes, protests and activist campaigns. They land while the player
 * or the player's party governs, and while anyone else does. The head of government decides how
 * to respond; otherwise the government responds on its own, and the player is told how.
 */
import { JUR } from './jur';
import { msg, news, player, pressure, inGovernment } from './helpers';
import { SEATS } from './model';
import { applyPayoff, payoffParts, type Payoff } from './decisions';
import { leadsGovernment } from './nationalFocus';
import { nationOf } from './nation';
import type { GameState } from './types';
import type { Rng } from './rng';

export type NEKind = 'boom' | 'bust' | 'resource' | 'crime' | 'strike' | 'protest' | 'environment' | 'activist' | 'disaster';
export interface NEOption {
  id: string;
  label: string;
  fx: Payoff;
  /** points of primary vote for the governing party */
  vote?: number;
  /** political capital the head of government spends on it */
  pc?: number;
  /** who would choose it: -1 left, 0 any, 1 right */
  lean?: -1 | 0 | 1;
  /** what the government did, for the news and the pop-out */
  did: string;
}
export interface NEDef {
  id: string;
  kind: NEKind;
  good: boolean;
  title: (p: string) => string;
  body: (p: string, s: GameState) => string;
  options: NEOption[];
  weight?: (s: GameState) => number;
}
export const KIND_LABEL: Record<NEKind, string> = { boom: 'Economic Boom', bust: 'Economic Downturn', resource: 'Resource Discovery', crime: 'Crime and Safety', strike: 'Industrial Action', protest: 'Protest', environment: 'Environment Campaign', activist: 'Activist Campaign', disaster: 'Natural Disaster' };
export const KIND_ICON: Record<NEKind, string> = { boom: 'up', bust: 'down', resource: 'pick', crime: 'police', strike: 'fist', protest: 'megaphone', environment: 'leaf', activist: 'people', disaster: 'globe' };

const econLevel = (s: GameState) => s.nation?.econLevel ?? 3;
export const NATION_EVENTS: NEDef[] = [
  // ---------------------------------------------------------------- good fortune
  {
    id: 'neLithium', kind: 'resource', good: true,
    title: (p) => `Major lithium deposit found near ${p}`,
    body: (p) => `Geologists have confirmed one of the richest lithium finds in a generation near ${p}. Miners want approvals fast; traditional owners and farmers want a say first.`,
    options: [
      { id: 'fast', label: 'Fast-track the mine', lean: 1, fx: { revenue: 1.5, momentum: 22, factions: { resources: 10, environment: -8 } }, vote: 0.2, did: 'fast-tracked approvals for the mine' },
      { id: 'share', label: 'Negotiate a royalties deal with traditional owners', lean: -1, pc: 15, fx: { revenue: 0.9, momentum: 12, factions: { iwi: 8, community: 4, resources: 3 } }, vote: 0.1, did: 'negotiated a royalties deal with traditional owners before approving the mine' },
      { id: 'lock', label: 'Protect the land: no mine', lean: -1, fx: { factions: { environment: 10, resources: -10 }, momentum: -5 }, vote: -0.1, did: 'refused a mining licence and protected the land' },
    ],
  },
  {
    id: 'neGas', kind: 'resource', good: true,
    title: (p) => `Offshore gas field discovered off ${p}`,
    body: () => 'A consortium reports a large gas field within reach of the coast. It could mean billions in royalties, and decades more emissions.',
    options: [
      { id: 'export', label: 'Approve it for export', lean: 1, fx: { revenue: 1.8, momentum: 18, factions: { resources: 10, environment: -12 }, issues: { climate: -4 } }, did: 'approved the gas field for export' },
      { id: 'domestic', label: 'Approve it with a domestic reservation', lean: 0, pc: 10, fx: { revenue: 0.9, momentum: 10, issues: { cost: 4 }, factions: { resources: 4, smallbiz: 4 } }, vote: 0.15, did: 'approved the field on condition some gas is kept for local users' },
      { id: 'no', label: 'Keep it in the ground', lean: -1, fx: { factions: { environment: 12, resources: -12, unions: -3 } }, did: 'refused to open the gas field' },
    ],
  },
  {
    id: 'neDataCentres', kind: 'boom', good: true,
    title: () => `Global tech giant shortlists ${JUR.name.replace(/^the /, '')} for a data-centre hub`,
    body: () => 'A trillion-dollar technology company is choosing where to build a regional hub of data centres. Rival governments are offering land, power and tax breaks.',
    options: [
      { id: 'subsidy', label: 'Match the best offer with incentives', lean: 1, pc: 10, fx: { spending: 0.6, days: 730, momentum: 28, factions: { tech: 10, business: 6 } }, vote: 0.15, did: 'won the data-centre hub with a package of incentives' },
      { id: 'grid', label: 'Offer renewable power, not tax breaks', lean: -1, fx: { momentum: 14, factions: { tech: 5, environment: 5 } }, did: 'pitched clean power to the company instead of tax breaks' },
      { id: 'pass', label: 'Let the market decide', lean: 0, fx: { momentum: 4 }, did: 'declined to bid for the hub' },
    ],
  },
  {
    id: 'neCommodity', kind: 'boom', good: true, weight: (s) => (econLevel(s) >= 2 ? 1 : 0.5),
    title: () => 'Commodity prices surge: a Budget windfall',
    body: () => 'Prices for the biggest exports have jumped on world markets. Treasury forecasts billions more in royalties and company tax than the Budget assumed.',
    options: [
      { id: 'bank', label: 'Bank it: pay down debt', lean: 1, fx: { revenue: 2.2, days: 365, factions: { banks: 8 } }, did: 'banked the windfall to pay down debt' },
      { id: 'relief', label: 'Hand it back as cost-of-living relief', lean: -1, fx: { revenue: 2.2, spending: 2, days: 365, approval: 0.8, issues: { cost: 6 } }, vote: 0.3, did: 'turned the windfall into cost-of-living relief' },
      { id: 'invest', label: 'Invest it in infrastructure', lean: 0, fx: { revenue: 2.2, spending: 1.5, days: 365, momentum: 18, factions: { unions: 5 } }, vote: 0.1, did: 'spent the windfall on new roads and rail' },
    ],
  },
  {
    id: 'neTourism', kind: 'boom', good: true,
    title: (p) => `Record tourist season in ${p}`,
    body: (p) => `Hotels in ${p} are full and flights are sold out. The industry wants help to keep the boom going.`,
    options: [
      { id: 'market', label: 'Fund a global marketing campaign', lean: 0, fx: { spending: 0.3, days: 365, momentum: 12, factions: { smallbiz: 6 } }, did: 'funded a global tourism campaign' },
      { id: 'levy', label: 'Introduce a small visitor levy', lean: -1, fx: { revenue: 0.4, factions: { smallbiz: -5 } }, did: 'introduced a visitor levy' },
      { id: 'nothing', label: 'Enjoy it and let the market work', lean: 1, fx: { momentum: 5 }, did: 'let the season run its course' },
    ],
  },
  {
    id: 'neTradeDeal', kind: 'boom', good: true,
    title: () => 'Asian trading partner offers a new export deal',
    body: () => 'A major regional economy is ready to cut tariffs on farm produce and education services, if the government signs quickly and drops its objections on investment rules.',
    options: [
      { id: 'sign', label: 'Sign it now', lean: 1, fx: { momentum: 20, revenue: 0.5, factions: { farmers: 8, universities: 5, unions: -4 } }, vote: 0.1, did: 'signed the export deal' },
      { id: 'protect', label: 'Hold out for labour and environment protections', lean: -1, pc: 10, fx: { momentum: 8, factions: { unions: 6, environment: 4 } }, did: 'held out for stronger protections, and got a smaller deal' },
    ],
  },
  // ---------------------------------------------------------------- bad fortune
  {
    id: 'nePlantClosure', kind: 'bust', good: false,
    title: (p) => `Manufacturer announces closure of ${p} plant`,
    body: (p) => `A major manufacturer will shut its plant in ${p} next year, with 1,800 jobs going and hundreds more at suppliers. The town is in shock and the unions want action.`,
    options: [
      { id: 'bailout', label: 'Offer a rescue package to keep it open', lean: -1, pc: 15, fx: { spending: 0.9, days: 1095, factions: { unions: 10, banks: -4 } }, vote: 0.2, did: 'put up a rescue package to keep the plant open' },
      { id: 'retrain', label: 'Fund retraining and new local industry', lean: 0, fx: { spending: 0.4, days: 730, momentum: -6, factions: { unions: 3, community: 4 } }, did: 'funded retraining and a new industry plan for the town' },
      { id: 'market', label: 'Accept it: the market has spoken', lean: 1, fx: { momentum: -14, approval: -0.6, factions: { unions: -10, business: 4 } }, vote: -0.3, did: 'declined to intervene in the closure' },
    ],
  },
  {
    id: 'neMarketSlump', kind: 'bust', good: false,
    title: () => 'Share market slumps as global growth stalls',
    body: () => 'The share market has fallen sharply on fears of a global slowdown. Businesses are shelving investment and economists warn of a downturn unless governments act.',
    options: [
      { id: 'stimulus', label: 'Announce an immediate stimulus', lean: -1, pc: 15, fx: { spending: 3, days: 365, momentum: 25 }, vote: 0.15, did: 'announced a stimulus to keep the economy moving' },
      { id: 'calm', label: 'Reassure the markets and hold the line', lean: 1, fx: { momentum: -22, factions: { banks: 6 } }, did: 'held its nerve and kept the Budget unchanged' },
      { id: 'targeted', label: 'Targeted help for small business', lean: 0, fx: { spending: 1, days: 365, momentum: 6, factions: { smallbiz: 8 } }, did: 'offered targeted help to small business' },
    ],
  },
  {
    id: 'neEnergyShock', kind: 'bust', good: false,
    title: () => 'Power prices jump 25 per cent',
    body: () => 'A cold snap and a broken-down power station have sent wholesale electricity prices soaring. Retailers say bills will rise sharply from next quarter.',
    options: [
      { id: 'rebate', label: 'Energy bill rebates for every household', lean: -1, fx: { spending: 1.6, days: 365, approval: 0.6, issues: { cost: 6 } }, vote: 0.2, did: 'gave every household an energy rebate' },
      { id: 'cap', label: 'Cap prices and lean on the retailers', lean: 0, pc: 15, fx: { issues: { cost: 4 }, momentum: -6, factions: { business: -6, community: 4 } }, vote: 0.1, did: 'capped power prices' },
      { id: 'supply', label: 'Fast-track new supply and wait it out', lean: 1, fx: { momentum: 4, approval: -0.5, issues: { cost: -4 } }, vote: -0.2, did: 'promised new supply and left bills to the market' },
    ],
  },
  {
    id: 'neHousingSlump', kind: 'bust', good: false,
    title: () => 'Builders collapse as the housing market stalls',
    body: () => 'Three big home builders have gone bust in a month, leaving thousands of half-built houses and families without homes or deposits.',
    options: [
      { id: 'rescue', label: 'Step in to finish the homes', lean: -1, fx: { spending: 0.8, days: 540, approval: 0.5, issues: { housing: 5 } }, vote: 0.2, did: 'stepped in to finish the stranded homes' },
      { id: 'regulate', label: 'Tougher rules for builders, no bailout', lean: 0, fx: { momentum: -8, issues: { housing: 2 }, factions: { business: -3 } }, did: 'tightened the rules on builders without a bailout' },
      { id: 'nothing', label: 'Leave it to the courts', lean: 1, fx: { momentum: -10, approval: -0.6, issues: { housing: -4 } }, vote: -0.25, did: 'left the families to the insolvency courts' },
    ],
  },
  {
    id: 'neDrought', kind: 'disaster', good: false,
    title: (p) => `Drought declared across ${p}`,
    body: (p) => `After two failed seasons, farmers across ${p} are selling stock and borrowing to survive. Country towns are feeling it too.`,
    options: [
      { id: 'aid', label: 'Drought assistance package', lean: 0, fx: { spending: 0.7, days: 365, factions: { farmers: 10 } }, vote: 0.15, did: 'announced drought assistance for farmers and towns' },
      { id: 'loans', label: 'Concessional loans only', lean: 1, fx: { spending: 0.2, days: 365, factions: { farmers: 3, banks: 3 } }, did: 'offered concessional loans to farmers' },
      { id: 'water', label: 'Long-term water security fund', lean: -1, pc: 10, fx: { spending: 0.5, days: 1095, momentum: 6, factions: { farmers: 5, environment: 4 } }, did: 'set up a long-term water security fund' },
    ],
  },
  {
    id: 'neFloods', kind: 'disaster', good: false,
    title: (p) => `Floods devastate ${p}`,
    body: (p) => `Record rain has flooded homes and businesses across ${p}. The clean-up will take months and insurers are counting the cost.`,
    options: [
      { id: 'full', label: 'Full recovery funding, whatever it takes', lean: 0, fx: { spending: 1.5, days: 365, approval: 0.8, factions: { community: 6 } }, vote: 0.25, did: 'committed full recovery funding to the flood zone' },
      { id: 'buyback', label: 'Buy back homes on the flood plain', lean: -1, pc: 10, fx: { spending: 0.8, days: 730, factions: { community: 3, environment: 4 } }, did: 'began buying back homes on the flood plain' },
      { id: 'basic', label: 'Standard disaster payments only', lean: 1, fx: { spending: 0.3, days: 180, approval: -0.6 }, vote: -0.2, did: 'offered only the standard disaster payments' },
    ],
  },
  {
    id: 'neCyber', kind: 'crime', good: false,
    title: () => 'Hackers steal millions of health records',
    body: () => 'A criminal gang has breached the public hospital system and is threatening to publish patient records unless a ransom is paid.',
    options: [
      { id: 'refuse', label: 'Refuse to pay and fund cyber defences', lean: 0, fx: { spending: 0.3, days: 730, factions: { security: 6 } }, did: 'refused the ransom and funded new cyber defences' },
      { id: 'inquiry', label: 'Order an independent inquiry', lean: -1, pc: 10, fx: { corruption: -2, approval: -0.2 }, did: 'ordered an independent inquiry into the breach' },
      { id: 'blame', label: 'Blame the contractor and move on', lean: 1, fx: { approval: -0.6, corruption: 1 }, vote: -0.15, did: 'blamed the IT contractor' },
    ],
  },
  // ---------------------------------------------------------------- society
  {
    id: 'neCrimeWave', kind: 'crime', good: false,
    title: (p) => `Spate of car thefts and break-ins in ${p}`,
    body: (p) => `Residents in ${p} report a wave of break-ins and stolen cars, many by teenagers. The tabloids have made it front-page news for a week.`,
    options: [
      { id: 'police', label: 'More police on the beat', lean: 1, fx: { spending: 0.4, issues: { crime: 6 }, factions: { security: 8 } }, vote: 0.2, did: 'put more police on the beat' },
      { id: 'bail', label: 'Tougher bail laws', lean: 1, pc: 10, fx: { approval: 0.4, issues: { crime: 5 }, factions: { community: -6, security: 6 } }, vote: 0.2, did: 'tightened the bail laws' },
      { id: 'diversion', label: 'Youth diversion and support programs', lean: -1, fx: { spending: 0.25, factions: { community: 8 }, issues: { crime: -2 } }, vote: -0.1, did: 'funded youth diversion programs' },
    ],
  },
  {
    id: 'neGangs', kind: 'crime', good: false,
    title: () => 'Gangland shootings rattle the city',
    body: () => 'A run of shootings tied to organised crime has left three dead. Police say a turf war over the drug trade is behind it.',
    options: [
      { id: 'taskforce', label: 'A special taskforce with new powers', lean: 1, pc: 10, fx: { spending: 0.3, issues: { crime: 6 }, factions: { security: 10, community: -3 } }, vote: 0.2, did: 'set up a taskforce with new powers to fight organised crime' },
      { id: 'money', label: 'Go after the money: unexplained-wealth laws', lean: 0, fx: { revenue: 0.2, corruption: -2, issues: { crime: 3 } }, vote: 0.1, did: 'brought in unexplained-wealth laws' },
    ],
  },
  {
    id: 'neNursesStrike', kind: 'strike', good: false,
    title: () => 'Nurses walk off the job over pay',
    body: () => 'Thousands of nurses and midwives have walked off the job, saying wages have fallen behind the cost of living. Hospitals are cancelling elective surgery.',
    options: [
      { id: 'pay', label: 'Give them the pay rise', lean: -1, fx: { spending: 0.7, factions: { unions: 10, banks: -3 }, issues: { health: 4 } }, vote: 0.15, did: 'agreed to the nurses’ pay rise' },
      { id: 'arbitrate', label: 'Send it to the industrial umpire', lean: 0, fx: { spending: 0.3, factions: { unions: 2 } }, did: 'sent the dispute to the industrial umpire' },
      { id: 'firm', label: 'Stand firm: the Budget cannot afford it', lean: 1, fx: { approval: -0.6, factions: { unions: -12, banks: 4 }, issues: { health: -4 } }, vote: -0.3, did: 'refused the nurses’ claim' },
    ],
  },
  {
    id: 'neTransportStrike', kind: 'strike', good: false,
    title: () => 'Rail workers strike, commuters stranded',
    body: () => 'Train drivers have stopped work in a dispute over rosters and safety. The network is crawling and commuters are furious.',
    options: [
      { id: 'deal', label: 'Cut a deal with the union', lean: -1, fx: { spending: 0.2, factions: { unions: 8 } }, did: 'settled the rail dispute with the union' },
      { id: 'court', label: 'Seek orders to stop the strike', lean: 1, pc: 10, fx: { factions: { unions: -10, business: 5 }, approval: 0.2 }, did: 'sought court orders to end the strike' },
    ],
  },
  {
    id: 'neClimateBlockade', kind: 'protest', good: false,
    title: () => 'Climate protesters block the city at peak hour',
    body: () => 'Hundreds of climate activists have glued themselves to roads and blocked a coal terminal. Commuters are furious; the activists say the government is not moving fast enough.',
    options: [
      { id: 'meet', label: 'Meet them and hear them out', lean: -1, fx: { factions: { environment: 8 }, approval: -0.2 }, did: 'met the protest leaders' },
      { id: 'laws', label: 'Tough new anti-protest laws', lean: 1, pc: 10, fx: { approval: 0.3, factions: { security: 6, environment: -10, community: -4 } }, vote: 0.1, did: 'introduced tough new penalties for disruptive protest' },
      { id: 'ignore', label: 'Let the police handle it', lean: 0, fx: {}, did: 'left it to the police' },
    ],
  },
  {
    id: 'neLogging', kind: 'environment', good: false,
    title: (p) => `Environment groups campaign to end logging near ${p}`,
    body: (p) => `A coalition of environment groups has launched a campaign to save old-growth forest near ${p}, with ads, sit-ins and a petition of 200,000 names. Timber towns fear for their jobs.`,
    options: [
      { id: 'end', label: 'End native logging, with a transition fund', lean: -1, pc: 15, fx: { spending: 0.3, days: 1095, revenue: -0.1, factions: { environment: 12, resources: -6, unions: -4 } }, vote: 0.1, did: 'ended native forest logging with a transition fund for timber workers' },
      { id: 'compromise', label: 'Protect some forest, log the rest', lean: 0, fx: { factions: { environment: 4, resources: -2 } }, did: 'protected part of the forest and kept logging elsewhere' },
      { id: 'keep', label: 'Back the timber towns', lean: 1, fx: { factions: { environment: -10, resources: 6, unions: 4 } }, did: 'backed the timber industry' },
    ],
  },
  {
    id: 'neRiverPollution', kind: 'environment', good: false,
    title: (p) => `Fish kill in the river at ${p}`,
    body: (p) => `Millions of dead fish have washed up along the river near ${p}. Scientists blame low flows and farm run-off; locals blame the government.`,
    options: [
      { id: 'buy', label: 'Buy back water for the environment', lean: -1, fx: { spending: 0.4, factions: { environment: 8, farmers: -8 } }, did: 'bought back water to restore river flows' },
      { id: 'science', label: 'Commission a scientific review', lean: 0, fx: { factions: { environment: 2 } }, did: 'commissioned a scientific review' },
    ],
  },
  {
    id: 'neHousingActivists', kind: 'activist', good: false,
    title: () => 'Housing activists occupy an empty government building',
    body: () => 'Activists have occupied a vacant government office block, demanding it be turned into public housing. Their videos have millions of views.',
    options: [
      { id: 'convert', label: 'Turn it into social housing', lean: -1, fx: { spending: 0.3, issues: { housing: 4 }, factions: { community: 8 } }, vote: 0.1, did: 'agreed to turn the building into social housing' },
      { id: 'evict', label: 'Evict them and sell the site', lean: 1, fx: { revenue: 0.1, approval: -0.2, factions: { community: -6, banks: 3 } }, did: 'had the occupiers evicted and put the site up for sale' },
      { id: 'talks', label: 'Open talks on a housing plan', lean: 0, pc: 5, fx: { issues: { housing: 2 } }, did: 'opened talks on a wider housing plan' },
    ],
  },
  {
    id: 'neCostRally', kind: 'protest', good: false,
    title: () => 'Thousands march on Parliament over the cost of living',
    body: () => 'A union-backed rally has filled the streets outside Parliament, with marchers demanding action on rents, groceries and power bills.',
    options: [
      { id: 'relief', label: 'Announce a relief package', lean: -1, fx: { spending: 1, days: 365, approval: 0.4, issues: { cost: 4 } }, vote: 0.2, did: 'announced cost-of-living relief' },
      { id: 'address', label: 'Address the crowd, promise a review', lean: 0, fx: { approval: 0.1 }, did: 'spoke to the crowd and promised a review' },
      { id: 'ignore', label: 'Stay out of it', lean: 1, fx: { approval: -0.4, factions: { unions: -6 } }, vote: -0.15, did: 'stayed out of the rally' },
    ],
  },
  {
    id: 'neAnimalRights', kind: 'activist', good: false,
    title: (p) => `Animal rights activists raid farms near ${p}`,
    body: (p) => `Activists have broken into piggeries near ${p} and streamed the footage live. Farmers want trespass laws; welfare groups want cage bans.`,
    options: [
      { id: 'trespass', label: 'Tough farm trespass laws', lean: 1, fx: { factions: { farmers: 8, community: -3 } }, did: 'brought in tough farm-trespass laws' },
      { id: 'welfare', label: 'Phase out sow stalls and cages', lean: -1, fx: { factions: { farmers: -8, community: 5, environment: 3 } }, did: 'announced a phase-out of sow stalls and cages' },
    ],
  },
];

const govLean = (s: GameState) => {
  const gov = s.parties[s.government.party];
  return !gov ? 0 : gov.econ < -1.5 ? -1 : gov.econ > 1.5 ? 1 : 0;
};
const background = (s: GameState) => (s.settings?.jurisdiction ?? 'federal') !== JUR.id;

/** A place name to set the event in. */
function placeFor(s: GameState, rng: Rng) {
  const real = SEATS.filter((d) => !d.list && d.region && !/Party List/.test(d.region));
  return real.length ? rng.pick(real).region : JUR.name;
}

/** Weekly: now and then something happens in the jurisdiction that the government must answer. */
export function nationEventsWeekly(s: GameState, rng: Rng) {
  if (background(s) || !s.government?.party || s.phase !== 'term') return;
  const since = s.flags.lastNationEvent ? (Date.parse(s.date) - Date.parse(String(s.flags.lastNationEvent))) / 864e5 : 999;
  if (since < 42) return;
  const freq = s.settings.events === 'low' ? 0.6 : s.settings.events === 'high' ? 1.6 : 1;
  if (!rng.chance(0.06 * freq)) return;
  const recent = (s.flags.nationEventsSeen as string | undefined)?.split(',') ?? [];
  const lvl = econLevel(s);
  const pool = NATION_EVENTS.filter((e) => !recent.includes(e.id));
  // a good economy brings more good news, a weak one more bad
  const pick = rng.weighted(pool, (e) => (e.weight?.(s) ?? 1) * (e.kind === 'boom' ? 0.6 + lvl * 0.15 : e.kind === 'bust' ? 1.4 - lvl * 0.15 : 1));
  if (!pick) return;
  fireNationEvent(s, rng, pick);
}

export function fireNationEvent(s: GameState, rng: Rng, e: NEDef) {
  s.flags.lastNationEvent = s.date;
  s.flags.nationEventsSeen = [e.id, ...((s.flags.nationEventsSeen as string | undefined)?.split(',') ?? [])].slice(0, 12).join(',');
  const place = placeFor(s, rng);
  const title = e.title(place);
  const body = e.body(place, s);
  const fx = Object.fromEntries(e.options.map((o) => [o.id, o.fx]));
  const base = { neId: e.id, neKind: e.kind, place, neFx: fx, neVote: Object.fromEntries(e.options.map((o) => [o.id, o.vote ?? 0])), nePc: Object.fromEntries(e.options.map((o) => [o.id, o.pc ?? 0])) };
  if (leadsGovernment(s)) {
    msg(s, {
      from: s.chiefOfStaffId,
      title,
      body: `${body}\n\nAs ${JUR.leader}, the response is yours to decide.`,
      kind: 'challenge',
      eventId: 'nationEvent',
      choices: e.options.map((o) => ({ id: o.id, label: o.label, hint: [o.pc ? `${o.pc} PC` : '', ...payoffParts(o.fx).map((x) => x.text), o.vote ? `Government vote ${o.vote > 0 ? '+' : '−'}${Math.abs(o.vote)}` : ''].filter(Boolean).join(' · ') })),
      data: base,
    });
    return;
  }
  // the government responds on its own
  const lean = govLean(s);
  const o = [...e.options].sort((a, b) => score(b, lean, rng) - score(a, lean, rng))[0];
  apply(s, e, o, place);
  const gov = s.parties[s.government.party];
  const ours = inGovernment(s, player(s).party);
  msg(s, {
    from: s.chiefOfStaffId,
    title,
    body: `${body}\n\nThe ${gov?.name ?? s.government.party} government ${o.did}.${ours ? ' It is your government: its fortunes are your party’s.' : ''}`,
    kind: 'info',
    popup: true,
    data: { ...base, neChoice: o.id, neLabel: o.label },
  });
}
const score = (o: NEOption, lean: number, rng: Rng) => (o.lean === undefined || o.lean === 0 ? 1 : o.lean === lean ? 2.5 : -0.5) + (o.vote ?? 0) * 3 + rng.next() * 1.4;

function apply(s: GameState, e: NEDef, o: NEOption, place: string) {
  applyPayoff(s, o.fx, e.title(place));
  if (o.vote) {
    const bloc = s.government.bloc === 'labor' ? 'ALP' : s.government.bloc === 'coalition' ? 'COAL' : s.government.party;
    pressure(s, bloc as 'ALP', o.vote, KIND_LABEL[e.kind]);
  }
  const good = e.good || (o.vote ?? 0) > 0;
  news(s, { outlet: 'The National Ledger', headline: `${e.title(place)}: government ${o.did}`, tone: good ? 'good' : 'bad' });
  nationOf(s);
}

/** The head of government's answer to an event. */
export function resolveNationEvent(s: GameState, choice: string, data: Record<string, unknown>) {
  const e = NATION_EVENTS.find((x) => x.id === data.neId);
  const o = e?.options.find((x) => x.id === choice);
  if (!e || !o) return '';
  if (o.pc) s.player.pc = Math.max(0, s.player.pc - o.pc);
  apply(s, e, o, String(data.place ?? JUR.name));
  return `Your government ${o.did}.`;
}
