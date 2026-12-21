// Default parties. Plain-text names and representative colours only (no logos).
export type Bloc = 'labor' | 'coalition' | 'greens' | 'right' | 'centre' | 'independent' | 'other';

export interface Faction {
  id: string;
  name: string;
  econ: number; // -10 left .. +10 right
  social: number; // -10 progressive .. +10 conservative
  share: number; // share of caucus / branches (0..1)
  /** strength in the branches and membership, independent of who sits in Parliament (0..1) */
  base?: number;
  /** the colour the faction is shown in */
  color?: string;
  /** a sub-faction: the faction it sits inside (it counts with it in the party room) */
  parent?: string;
  /** who founded it, and when (a faction the player started) */
  founder?: string;
  founded?: string;
}

export interface Party {
  /** a fixed abbreviation (a faction shown as a party: ALP-L) */
  abbr?: string;
  /** renamed in play (a merger): the new name is the player's own words and is never re-worded for another country */
  renamed?: boolean;
  id: string;
  name: string;
  short: string;
  color: string;
  bloc: Bloc;
  founded: number;
  econ: number;
  social: number;
  factions: Faction[];
  states?: string[]; // limited to these states (e.g. LNP = QLD)
  custom?: boolean;
  /** stands a candidate in every seat it can */
  contestAll?: boolean;
  /** the party has fought local elections across the country: it has branches, and candidates, everywhere */
  branches?: boolean;
  /** a minor party not polled nationally: its usual vote (%) where it stands, and the share of seats it contests */
  fringe?: { share: number; cover: number };
  /** a state-based party that has decided to run nationally */
  national?: boolean;
  /** elections in a row without a House or Senate seat */
  seatless?: number;
  /** merged into another party, or deregistered */
  defunct?: boolean;
  mergedInto?: string;
  blurb: string;
  issues: Record<string, number>; // stance -1..1 on issues
  // ---- a party founded in the game (a breakaway or the player's own)
  /** polled as its own series rather than inside "Others" */
  ownPoll?: boolean;
  /** its national vote when founded: the baseline for its seat swings until it has fought an election */
  pollBase?: number;
  /** the level its vote settles towards between elections */
  pollTarget?: number;
  /** the party it split from */
  origin?: string;
  /** its political direction (see DIRECTIONS in engine/newParty) */
  direction?: string;
  /** the issues it campaigns on above all */
  flagship?: string[];
  slogan?: string;
  /** its how-to-vote card: the other parties in the order it preferences them */
  prefOrder?: string[];
  /** the share of its voters' preferences that reach Labor rather than the Coalition */
  prefTpp?: number;
  /** MMP: which bloc the party counts with in the polls and government formation (unaligned counts with neither) */
  mmpBloc?: 'left' | 'right' | 'none';
}

/** Parties polled as their own series (synced from the game by syncPollParties). */
export const OWN_POLL = new Set<string>();
/** Their voters' preference split, % to Labor, for the national two-party-preferred. */
export const OWN_TPP: Record<string, number> = {};

export const ISSUES = [
  { id: 'economy', name: 'Economy and Jobs' },
  { id: 'health', name: 'Healthcare' },
  { id: 'education', name: 'Education' },
  { id: 'climate', name: 'Environment' },
  { id: 'housing', name: 'Housing' },
  { id: 'immigration', name: 'Immigration' },
  { id: 'crime', name: 'Crime and Justice' },
  { id: 'defence', name: 'Defence' },
  { id: 'transport', name: 'Transport' },
  { id: 'welfare', name: 'Welfare' },
] as const;

const f = (id: string, name: string, econ: number, social: number, share: number, color?: string): Faction => ({ id, name, econ, social, share, ...(color ? { color } : {}) });

export const DEFAULT_PARTIES: Party[] = [
  {
    id: 'ALP', name: 'Australian Labor Party', short: 'Labor', color: '#de2a3a', bloc: 'labor', founded: 1891, econ: -3, social: -3,
    blurb: 'Centre-Left party with roots in the trade union movement.',
    factions: [f('unaligned', 'Unaligned Labor', -3, -3, 0.05, '#3a3a3a'), f('left', 'Labor Left', -5.5, -5, 0.5, '#ff0066'), f('right', 'Labor Right', -1.5, -1, 0.45, '#c00000')],
    issues: { economy: 0.3, health: 0.9, education: 0.7, climate: 0.6, housing: 0.6, immigration: 0.1, crime: 0.3, defence: 0.3, transport: 0.25, welfare: 0.6 },
  },
  {
    id: 'LIB', name: 'Liberal Party of Australia', short: 'Liberal', color: '#1c56c4', bloc: 'coalition', founded: 1944, econ: 4, social: 2.5,
    blurb: 'Centre-Right party; the senior partner in the Coalition.',
    factions: [f('unaligned', 'Unaligned Liberal', 4, 2, 0.05, '#3a3a3a'), f('moderates', 'Moderates', 3, -1, 0.33, '#0f9ed5'), f('centreRight', 'Centre-Right', 4.5, 3, 0.29, '#0070c0'), f('conservatives', 'Conservatives', 5, 6, 0.33, '#002060')],
    issues: { economy: 0.8, health: 0.2, education: 0.2, climate: -0.3, housing: 0.3, immigration: -0.4, crime: 0.8, defence: 0.8, transport: 0.35, welfare: 0.4 },
  },
  {
    id: 'LNP', name: 'Liberal National Party', short: 'Liberal National', color: '#2a6fdb', bloc: 'coalition', founded: 2008, econ: 4.5, social: 4, states: ['QLD'],
    blurb: 'Merged Liberal and National party that contests seats in Queensland.',
    factions: [f('liberal', 'Liberals', 4, 2.5, 0.5, '#4e5cb6'), f('national', 'Nationals', 4.5, 5.5, 0.5, '#4d9373')],
    issues: { economy: 0.8, health: 0.2, education: 0.2, climate: -0.5, housing: 0.3, immigration: -0.5, crime: 0.8, defence: 0.8, transport: 0.55, welfare: 0.4 },
  },
  {
    id: 'NAT', name: 'The Nationals', short: 'Nationals', color: '#0b7a4b', bloc: 'coalition', founded: 1920, econ: 3, social: 5,
    blurb: 'Party of regional and rural Australia; junior partner in the Coalition.',
    factions: [f('unaligned', 'Unaligned National', 3, 5, 0.05, '#3a3a3a'), f('populists', 'Populists', 1.5, 6.5, 0.5, '#315d49'), f('mainstream', 'Mainstream', 3.5, 4, 0.45, '#4d9373')],
    issues: { economy: 0.6, health: 0.3, education: 0.2, climate: -0.7, housing: 0.1, immigration: -0.3, crime: 0.7, defence: 0.6, transport: 0.7, welfare: 0.4 },
  },
  {
    id: 'CLP', name: 'Country Liberal Party', short: 'CLP', color: '#e07b1a', bloc: 'coalition', founded: 1974, econ: 4, social: 3.5, states: ['NT'],
    blurb: 'Centre-Right party of the Northern Territory, aligned with the Coalition.',
    factions: [f('unaligned', 'Unaligned', 4, 3.5, 0.1, '#3a3a3a'), f('liberals', 'Liberals', 3.5, 2, 0.4, '#4e5cb6'), f('conservatives', 'Conservatives', 4.5, 5.5, 0.5, '#002060')],
    issues: { economy: 0.8, health: 0.2, education: 0.2, climate: -0.4, housing: 0.2, immigration: -0.3, crime: 0.8, defence: 0.7, transport: 0.6, welfare: 0.4 },
  },
  {
    id: 'GRN', name: 'Australian Greens', short: 'Greens', color: '#10a14a', bloc: 'greens', founded: 1992, econ: -7, social: -7,
    blurb: 'Progressive party focused on climate, housing and social justice.',
    factions: [f('realists', 'Realists', -5.5, -6, 0.3, '#8aba6f'), f('fundamentalists', 'Fundamentalists', -8.5, -8, 0.45, '#196b24'), f('environmentalists', 'Environmentalists', -6.5, -7.5, 0.25, '#00b050')],
    issues: { economy: -0.2, health: 0.8, education: 0.8, climate: 1, housing: 1, immigration: 0.5, crime: -0.3, defence: -0.5, transport: 0.15, welfare: 0.6 },
  },
  {
    id: 'ONP', name: "Pauline Hanson's One Nation", short: 'One Nation', color: '#f36c21', bloc: 'right', founded: 1997, econ: 3, social: 8,
    blurb: 'Right-wing populist party.',
    // the mainstream keeps the old 'unaligned' id, so members in existing saves stay in it
    factions: [f('unaligned', 'Nationalist Loyalists', 2.5, 7.5, 0.5, '#f36c21'), f('conservatives', 'National Conservatives', 4, 7, 0.4, '#b8470c'), f('populists', 'National Populists', 2, 9.5, 0.1, '#5e2306')],
    issues: { economy: 0.3, health: 0.2, education: 0, climate: -1, housing: 0.4, immigration: -1, crime: 1, defence: 0.6, transport: 0.55, welfare: 0.7 },
  },
  {
    id: 'KAP', name: "Katter's Australian Party", short: 'KAP', color: '#8b1e1e', bloc: 'right', founded: 2011, econ: -1, social: 6, states: ['QLD'],
    blurb: 'Agrarian populist party from North Queensland.',
    factions: [f('unaligned', 'Unaligned', -1, 6, 1)],
    issues: { economy: 0.2, health: 0.4, education: 0.2, climate: -0.6, housing: 0.2, immigration: -0.5, crime: 0.9, defence: 0.4, transport: 0.7, welfare: 0.7 },
  },
  {
    id: 'CA', name: 'Centre Alliance', short: 'Centre Alliance', color: '#f2a900', bloc: 'centre', founded: 2013, econ: 0, social: -1, states: ['SA'],
    blurb: 'Centrist party from South Australia.',
    factions: [f('unaligned', 'Unaligned', 0, -1, 1)],
    issues: { economy: 0.4, health: 0.6, education: 0.5, climate: 0.4, housing: 0.4, immigration: 0, crime: 0.3, defence: 0.3, transport: 0.4, welfare: 0.6 },
  },
  {
    id: 'IND', name: 'Independent', short: 'Independent', color: '#20b2aa', bloc: 'independent', founded: 1901, econ: 0, social: -2,
    blurb: 'Candidates not endorsed by any party, including community-backed independents.',
    factions: [],
    issues: { economy: 0.4, health: 0.5, education: 0.5, climate: 0.8, housing: 0.5, immigration: 0, crime: 0.2, defence: 0.2, transport: 0.35, welfare: 0.5 },
  },
  {
    id: 'OTH', name: 'Other parties', short: 'Others', color: '#8a8f98', bloc: 'other', founded: 1901, econ: 1, social: 2,
    blurb: 'Minor parties and other candidates not listed separately.',
    factions: [],
    issues: { economy: 0.2, health: 0.3, education: 0.2, climate: -0.2, housing: 0.2, immigration: -0.3, crime: 0.5, defence: 0.2, transport: 0.35, welfare: 0.5 },
  },
  // ---- minor parties that ran candidates in 2025 ----
  {
    id: 'JLN', name: 'Jacqui Lambie Network', short: 'Lambie Network', color: '#c8a400', bloc: 'centre', founded: 2015, econ: -1, social: 3, states: ['TAS'],
    blurb: 'A Tasmanian party built around Senator Jacqui Lambie: veterans, cost of living and plain speaking.',
    factions: [f('unaligned', 'Unaligned', -1, 3, 1)],
    issues: { economy: 0.4, health: 0.6, education: 0.4, climate: 0, housing: 0.6, immigration: -0.2, crime: 0.4, defence: 0.6, transport: 0.3, welfare: 0.6 },
  },
  {
    id: 'TOP', name: 'Trumpet of Patriots', short: 'Trumpet of Patriots', color: '#d8a900', bloc: 'right', founded: 2023, econ: 3, social: 7,
    blurb: 'Right-wing populist party backed by Clive Palmer; ran in every House seat in 2025.',
    factions: [],
    issues: { economy: 0.6, health: 0.1, education: 0, climate: -0.9, housing: 0.4, immigration: -0.9, crime: 0.8, defence: 0.4, transport: 0.3, welfare: 0.5 },
  },
  {
    id: 'FF', name: 'Family First', short: 'Family First', color: '#1d5fa8', bloc: 'right', founded: 2021, econ: 2, social: 8,
    blurb: 'Christian conservative party focused on families, faith and freedom.',
    factions: [],
    issues: { economy: 0.4, health: 0.3, education: 0.4, climate: -0.5, housing: 0.4, immigration: -0.4, crime: 0.8, defence: 0.4, transport: 0.2, welfare: 0.5 },
  },
  {
    id: 'LCA', name: 'Legalise Cannabis Australia', short: 'Legalise Cannabis', color: '#5fa832', bloc: 'other', founded: 1993, econ: -1, social: -6,
    blurb: 'Single-issue party campaigning to legalise cannabis for adult use.',
    factions: [],
    issues: { economy: 0.2, health: 0.5, education: 0.2, climate: 0.3, housing: 0.3, immigration: 0, crime: -0.8, defence: 0, transport: 0.1, welfare: 0.4 },
  },
  {
    id: 'LBT', name: 'Libertarian Party', short: 'Libertarian', color: '#e48e10', bloc: 'right', founded: 2001, econ: 9, social: -2,
    blurb: 'Small-government party for lower taxes and personal freedom.',
    factions: [],
    issues: { economy: 0.9, health: -0.5, education: -0.4, climate: -0.7, housing: 0.5, immigration: 0, crime: -0.2, defence: 0.2, transport: 0, welfare: -0.8 },
  },
  {
    id: 'PF', name: 'Gerard Rennick People First', short: 'People First', color: '#33337a', bloc: 'right', founded: 2024, econ: 2, social: 5,
    blurb: 'Queensland-based populist party founded by a former Liberal National senator.',
    factions: [],
    issues: { economy: 0.6, health: 0.2, education: 0.1, climate: -0.7, housing: 0.5, immigration: -0.5, crime: 0.6, defence: 0.4, transport: 0.4, welfare: 0.4 },
  },
  {
    id: 'AJP', name: 'Animal Justice Party', short: 'Animal Justice', color: '#7b5aa6', bloc: 'other', founded: 2009, econ: -4, social: -6,
    blurb: 'Party advocating animal welfare and environmental protection.',
    factions: [],
    issues: { economy: -0.2, health: 0.4, education: 0.3, climate: 0.9, housing: 0.3, immigration: 0.1, crime: -0.2, defence: -0.5, transport: 0.3, welfare: 0.5 },
  },
  {
    id: 'ACP', name: 'Australian Christians', short: 'Christians', color: '#4b5fa0', bloc: 'right', founded: 2011, econ: 3, social: 9,
    blurb: 'Christian conservative party, strongest in Western Australia.',
    factions: [],
    issues: { economy: 0.4, health: 0.3, education: 0.4, climate: -0.4, housing: 0.3, immigration: -0.3, crime: 0.8, defence: 0.4, transport: 0.2, welfare: 0.4 },
  },
  {
    id: 'SFF', name: 'Shooters, Fishers and Farmers', short: 'Shooters, Fishers, Farmers', color: '#8a6d3b', bloc: 'right', founded: 1992, econ: 2, social: 6,
    blurb: 'Rural party for shooters, fishers, farmers and regional communities.',
    factions: [],
    issues: { economy: 0.5, health: 0.3, education: 0.2, climate: -0.6, housing: 0.2, immigration: -0.3, crime: 0.4, defence: 0.4, transport: 0.7, welfare: 0.3 },
  },
  {
    id: 'SOC', name: 'The Socialists', short: 'Socialists', color: '#1a1a1a', bloc: 'other', founded: 2018, econ: -9, social: -7, contestAll: true,
    blurb: 'Socialist party standing a candidate in every federal division.',
    factions: [],
    issues: { economy: -0.6, health: 1, education: 1, climate: 0.9, housing: 1, immigration: 0.7, crime: -0.6, defence: -0.8, transport: 0.7, welfare: 1 },
  },
  {
    id: 'CIT', name: 'Citizens Party', short: 'Citizens', color: '#5f6b6b', bloc: 'other', founded: 1988, econ: -1, social: 4,
    blurb: 'Fringe economic-nationalist party calling for a national bank.',
    factions: [],
    issues: { economy: 0.5, health: 0.2, education: 0.2, climate: -0.5, housing: 0.3, immigration: -0.4, crime: 0.3, defence: 0.3, transport: 0.5, welfare: 0.3 },
  },
];

export const COALITION = ['LIB', 'LNP', 'NAT', 'CLP'];
export const MINOR_PARTIES = ['TOP', 'FF', 'LCA', 'LBT', 'PF', 'AJP', 'ACP', 'SFF', 'SOC', 'CIT'];
export const isCoalition = (p: string) => COALITION.includes(p);

/** National polling blocs used for the vote model. */
export const BLOCS = ['ALP', 'COAL', 'GRN', 'ONP', 'IND', 'OTH'] as const;
export type PollBloc = (typeof BLOCS)[number];

/** 2025 national House primary vote by bloc (AEC). */
export const PRIMARY_2025: Record<PollBloc, number> = {
  ALP: 34.56,
  COAL: 31.82,
  GRN: 12.2,
  ONP: 6.4,
  IND: 7.27,
  OTH: 7.75,
};
export let TPP_2025 = 55.22;
export function setBaseTpp(v: number) {
  TPP_2025 = v;
}

/** Senate composition at the start of the 2025–2028 term (Wikipedia, per state). */
export const SENATE_2025: Record<string, Record<string, number>> = {
  NSW: { ALP: 4, LIB: 4, NAT: 1, GRN: 2, ONP: 1 },
  VIC: { ALP: 5, LIB: 3, NAT: 1, GRN: 1, TOP: 1, IND: 1 },
  QLD: { ALP: 4, LIB: 2, NAT: 2, GRN: 2, ONP: 2 },
  WA: { ALP: 5, LIB: 4, GRN: 1, ONP: 1, IND: 1 },
  SA: { ALP: 5, LIB: 5, GRN: 2 },
  TAS: { ALP: 4, LIB: 4, GRN: 2, JLN: 1, IND: 1 },
  ACT: { ALP: 1, IND: 1 },
  NT: { ALP: 1, CLP: 1 },
};

export function blocOf(party: string, parties?: Record<string, Party>): PollBloc {
  if (party === 'ALP') return 'ALP';
  // a new party polled in its own right is its own "bloc"
  if (OWN_POLL.has(party) || parties?.[party]?.ownPoll) return party as PollBloc;
  if (isCoalition(party)) return 'COAL';
  if (party === 'GRN') return 'GRN';
  if (party === 'ONP') return 'ONP';
  if (party === 'IND') return 'IND';
  const p = parties?.[party];
  if (p?.bloc === 'labor') return 'ALP';
  if (p?.bloc === 'coalition') return 'COAL';
  if (p?.bloc === 'greens') return 'GRN';
  if (p?.bloc === 'independent') return 'IND';
  return 'OTH';
}

/** Standard abbreviations, as used on ballot papers and results graphics. */
export const PARTY_ABBR: Record<string, string> = { ALP: 'ALP', LIB: 'LIB', LNP: 'LNP', NAT: 'NAT', CLP: 'CLP', GRN: 'GRN', ONP: 'ONP', IND: 'IND', KAP: 'KAP', CA: 'CA', OTH: 'OTH', TOP: 'TOP', FF: 'FFP', LCA: 'LCA', LBT: 'LBT', PF: 'PF', AJP: 'AJP', ACP: 'ACP', SFF: 'SFF', SOC: 'SOC', CIT: 'CEC', SAP: 'SAP', JLN: 'JLN', DLP: 'DLP' };

/** A faction's display colour (its own, or a shade of the party's). */
export function factionColour(party: Pick<Party, 'color' | 'factions'> | undefined, factionId?: string): string {
  const f = party?.factions?.find((x) => x.id === factionId);
  return f?.color ?? (f ? FACTION_COLOURS[f.name] : undefined) ?? party?.color ?? '#3a3a3a';
}

/** Faction colours by name (also used for games saved before factions carried a colour). */
export const FACTION_COLOURS: Record<string, string> = {
  'Labor Left': '#ff0066', 'Labor Right': '#c00000', 'Unaligned Labor': '#3a3a3a',
  Moderates: '#0f9ed5', 'Centre-Right': '#0070c0', Conservatives: '#002060', 'Unaligned Liberal': '#3a3a3a',
  Populists: '#315d49', Mainstream: '#4d9373', 'Unaligned National': '#3a3a3a',
  Liberals: '#4e5cb6', Nationals: '#4d9373',
  Realists: '#8aba6f', Fundamentalists: '#196b24', Environmentalists: '#00b050',
};
