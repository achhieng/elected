import type { JurId } from './jur';
import type { Party, PollBloc } from '../data/parties';

export type Cls = 'inner' | 'outer' | 'provincial' | 'rural';

export interface SeatData {
  id: string;
  name: string;
  state: string;
  cls: Cls;
  region: string;
  /** a broader grouping of regions (state seats: Greater Sydney, Regional Queensland ...) */
  area?: string;
  enrolment: number;
  holder: string;
  primaries: Record<string, number>;
  tcp: { party: string; pct: number }[];
  tppAlp: number;
  nonClassic: boolean;
  estimated: string[];
  demo: { medianAge: number; renters: number; bornOverseas: number; degree: number; income: number; mining: number; agriculture: number };
  /** Hare-Clark (Tasmania, the ACT): the multi-member electorate this member's place belongs to, the
   *  place's number in it, the electorate's size, and the parties elected there last time */
  electorate?: string;
  slot?: number;
  members?: number;
  elected?: string[];
  /** the federal division covering most of a state seat */
  fed?: string;
  /** MMP (New Zealand): a list place, filled from a party's list rather than by an electorate */
  list?: boolean;
  /** MMP: a Māori electorate */
  maori?: boolean;
  /** MMP: the party vote cast in the electorate at the base election (%) */
  partyVote?: Record<string, number>;
}

export interface AvatarSpec {
  skin: number;
  head: number;
  ears: number;
  eyes: number;
  brows: number;
  nose: number;
  mouth: number;
  hair: number;
  hairColor: number;
  facialHair: number;
  glasses: number;
  clothing: number;
  accessory: number;
  bg: number;
  /** added later: older saves have neither */
  eyeColor?: number;
  hat?: number;
  /** lines that come with age (0 none … 3 deeply lined) */
  wrinkles?: number;
  /** how grey the hair has gone (0 none … 4 white) */
  grey?: number;
}

export interface BeliefPick {
  id: string;
  strength: number;
}

export type SkillId =
  | 'persuasion' | 'oration' | 'debate' | 'charisma' | 'intelligence' | 'networking' | 'economics'
  | 'empathy' | 'history' | 'darkArts' | 'management' | 'fundraising' | 'media' | 'stamina';

export interface Stats {
  popularity: number;
  localPopularity: number;
  ruralPopularity: number;
  recognition: number;
  integrity: number;
  discipline: number;
  partyLoyalty: number;
  experience: number;
}

export interface CareerEntry {
  date: string;
  text: string;
  /** the parliament this happened in, for entries carried over from another parliament */
  jur?: JurId;
  /** written to read correctly in any parliament: never reworded */
  fixed?: boolean;
}

export type PersonKind = 'politician' | 'candidate' | 'aspirant' | 'journalist' | 'staffer' | 'unionist' | 'donor' | 'lobbyist';

export interface Person {
  id: string;
  /** list PR (Norway, Sweden, Denmark): the candidate's position on their party's list in their constituency */
  listRank?: number;
  /** list PR: how hard the candidate has worked the nomination meetings this cycle (raises their list position) */
  nomPush?: number;
  /** list PR: the votes this candidate won in the party's last nomination ballot */
  nomVotes?: number;
  first: string;
  last: string;
  gender: 'Female' | 'Male' | 'Non-binary';
  born: number; // year
  bornDay: string; // e.g. '14 March'
  birthplace: string;
  heritage: string;
  religion: string;
  party: string; // '' for non-party
  faction: string;
  kind: PersonKind;
  seatId?: string; // electorate held or contested
  /** a sitting senator: the state, and whether their term ends at the next election */
  senate?: { state: string; cls: 'next' | 'continuing'; since?: string; usClass?: 1 | 2 | 3; special?: number };
  /** standing for the Senate at the next election (on a party ticket in this state) */
  senateRun?: string;
  office?: string; // e.g. 'Prime Minister', 'Minister for Health'
  portfolio?: string;
  occupation: string;
  education: string;
  skills: Partial<Record<SkillId, number>>;
  beliefs: BeliefPick[];
  avatar: AvatarSpec;
  history: CareerEntry[];
  controversies: string[];
  languages: string[];
  warmth: number; // relationship with the player -100..100
  ambition: number; // 0..10
  alive: boolean;
  retired: boolean;
  retiringAtElection?: boolean;
  /** an independent who used to belong to a party: their personal vote comes from it */
  formerParty?: string;
  outlet?: string; // journalists
  org?: string; // unions, donors, lobbyists
  firstElected?: number;
  isPlayer?: boolean;
  quality: number; // campaigner quality 0..10
  mentored?: number;
  /** date of a demotion, sacking or lost whip: such members may quit */
  grievance?: string;
}

/** A poll the player paid for: a seat poll or a members' ballot poll. */
export interface CommissionedPoll {
  id: string;
  date: string;
  /** which parliament the seat belongs to */
  jur: JurId;
  kind: 'seat' | 'members';
  seatId?: string;
  label: string;
  state?: string;
  /** party (or person, for a members' poll) → per cent */
  result: Record<string, number>;
  /** display names for the keys of result */
  names: Record<string, string>;
  colors: Record<string, string>;
  /** primary votes at the last election, for comparison */
  last?: Record<string, number>;
  /** two-candidate preferred, after distributing preferences from the polled primaries */
  tcp?: { party: string; pct: number }[];
  /** the two-candidate count at the last election (same order as tcp where the pair matches) */
  lastTcp?: { party: string; pct: number }[];
  moe: number;
  sample: number;
}

export interface PlayerState {
  /** candidates the player has worked for this cycle (doors, money, fundraisers): repaid in goodwill when they win */
  helped?: Record<string, number>;
  /** MMP: how hard the player has lobbied the party for a higher list place this term */
  listBoost?: number;
  personId: string;
  /** polls the player commissioned, newest first */
  commissioned?: CommissionedPoll[];
  money: number;
  energy: number;
  hours: number;
  pc: number; // political capital
  stats: Stats;
  skills: Record<SkillId, number>;
  values: { pragmatism: number; ambition: number; boldness: number; spin: number }; // 0..10 (left = principle/loyalty/caution/candour)
  backgrounds: string[];
  traits: string[];
  role: string; // starting role id / current career role
  scandalRisk: number;
  volunteers: number;
  /** the United States: the state the player lives in (moving to run elsewhere changes it) */
  homeState?: string;
  /** money in and out by action: this week so far, and last week */
  ledger?: { now: Record<string, number>; last?: Record<string, number> };
  /** what moved each resource this week and last, by source */
  flows?: { now: import('./flows').Flows; last?: import('./flows').Flows };
  /** where the player went this week and last (seat ids, in order), for the map's travel line */
  trail?: { date: string; seatId: string; label: string }[];
  promises: string[];
  /** promises of legislation made to lobby groups, unions and crossbenchers */
  commitments?: Commitment[];
  /** actions taken this quarter (manual and automated), for the quarterly report */
  activity?: Record<string, number>;
  outsideJob?: { id: string; since: string };
  skillXp: Partial<Record<SkillId, number>>;
  ideologyLabel: string;
  econ: number;
  social: number;
  env: number;
  centralism: number;
  retiredAt?: string;
  legacy?: string[];
  /** automated actions: action id -> times per week */
  auto?: Record<string, number>;
  /** the settings (e.g. issue) to use for each automated action */
  autoParams?: Record<string, { issue?: string; seats?: string[]; amount?: number; adType?: 'promote' | 'attack' | 'contrast'; adFor?: string; adTarget?: string }>;
  /** professional development course in progress */
  course?: { skill: SkillId; weeksLeft: number; started: string };
  factionInfluence?: number;
  /** seats the player has marked as campaign targets */
  targets?: string[];
  /** requests the player has switched off: donation offers, and commitment asks from lobby groups and unions */
  muteRequests?: { donations?: boolean; commitments?: boolean; /** skip caucus meetings: the leadership settles the room's business without you */ caucus?: boolean };
}

export interface ByElection {
  seatId: string;
  cause: string;
  announced: string;
  pollDate: string;
  reminded?: boolean;
}

export interface PreselContest {
  id: string;
  seatId: string;
  party: string;
  opened: string;
  ballotDate: string;
  contenders: { personId: string; support: number }[];
}

export interface PreselResult {
  id: string;
  seatId: string;
  party: string;
  date: string;
  total: number;
  rounds: Record<string, number>[]; // personId -> votes, first preferences then each exclusion
  winnerId: string;
}

export interface Surge {
  bloc: PollBloc;
  dir: 1 | -1;
  strength: number; // pressure per week
  weeks: number; // weeks left
  length: number;
  reason: string;
  started: string;
}

export interface PartyOrg {
  members: number;
  fee: number; // membership fee per month
  funds: number;
  officers: { role: string; personId: string }[];
  factionLeaders: Record<string, string>;
  /** organisational (non-parliamentary) convenors of each faction */
  factionConvenors?: Record<string, string[]>;
  /** party unity 0..100: leaks and destabilisation lower it, and voters punish disunity */
  stability?: number;
}

export interface Poll {
  id: string;
  week: number;
  date: string;
  pollster: string;
  sample: number;
  primary: Record<PollBloc, number>;
  tpp: number; // ALP
  pmApproval: number;
  oppApproval: number;
  preferredPM: number; // PM share vs opposition leader
}

export interface TrendPoint {
  week: number;
  /** who held each role that week */
  pmId?: string;
  oppId?: string;
  date: string;
  primary: Record<PollBloc, number>;
  tpp: number;
  pmApproval: number;
  oppApproval?: number;
  /** the other party leaders' approval (personId → per cent): Greens, One Nation, Nationals and the rest */
  others?: Record<string, number>;
}

export type MsgKind = 'info' | 'action' | 'challenge';

export interface Choice {
  id: string;
  label: string;
  hint?: string;
}

export interface Message {
  id: string;
  week: number;
  date: string;
  from: string; // personId or label
  title: string;
  body: string;
  kind: MsgKind;
  read: boolean;
  choices?: Choice[];
  resolved?: string; // chosen id
  eventId?: string; // for challenge resolution
  data?: Record<string, unknown>;
  popup?: boolean; // major event: shown as a pop-up the player must acknowledge
  acked?: boolean;
}

export interface NewsItem {
  id: string;
  week: number;
  date: string;
  outlet: string;
  headline: string;
  body?: string;
  tone: 'good' | 'bad' | 'neutral';
  about?: string[]; // ids of people/seats/parties for linking
}

export interface LogEvent {
  id: string;
  week: number;
  date: string;
  text: string;
  kind: 'election' | 'scandal' | 'leadership' | 'career' | 'bill' | 'campaign' | 'world' | 'player';
  people?: string[];
  seats?: string[];
}

/** Members who have said they will vote against a bill (an objection the government ignored). */
export interface BillRebels {
  party: string;
  faction?: string;
  /** 1 (grumbling) to 3 (open revolt) */
  strength: number;
  /** a coalition partner rather than a faction of the governing party */
  partner?: boolean;
  from: string;
}
export interface Bill {
  id: string;
  /** catalogue measures (`policy.measure`) a later law changed or repealed: this law no longer sets them */
  superseded?: { key: string; by: string; date: string }[];
  /** objections the government ignored: these members may vote against it */
  rebels?: BillRebels[];
  /** members the whip talked round before the vote: they vote with the party */
  loyal?: string[];
  title: string;
  sponsorId: string;
  party: string;
  issue: string;
  stage: 'introduced' | 'debate' | 'secondReading' | 'committee' | 'house' | 'senate' | 'assent' | 'defeated' | 'lapsed';
  introduced: string;
  houseVotes?: { ayes: number; noes: number };
  senateVotes?: { ayes: number; noes: number };
  purpose: string;
  cost: number;
  history: CareerEntry[];
  playerBill?: boolean;
  /** how the player voted in the House, if they were a member */
  playerVote?: 'Aye' | 'No';
  houseVoteDate?: string;
  /** government legislation that lost a vote */
  govDefeat?: boolean;
  // ---- the costed legislation system
  area?: string;
  provisions?: Record<string, number>;
  costing?: { years: number[]; total: number; balancePct: number; debtBn: number };
  effect?: import('../data/policies').PolicyEffect;
  government?: boolean;
  whips?: Record<string, 'aye' | 'no' | 'free'>;
  deals?: Record<string, boolean>;
  amendments?: Amendment[];
  house?: DivisionResult;
  senate?: DivisionResult;
  assentDate?: string;
  startDate?: string;
  /** how the real cost turns out against the costing */
  actualFactor?: number;
  /** standard: debate and committee; fast: straight to a vote; inquiry: six weeks of hearings */
  track?: 'standard' | 'fast' | 'inquiry';
  /** the player, when someone else sponsors a bill the player drafted */
  champion?: string;
  /** support built in debate and lobbying (added to how parties and members weigh it) */
  momentum?: number;
  /** the annual Budget (appropriation and budget measures) */
  budget?: boolean;
  /** the policy category a government agenda bill covers */
  category?: string;
  /** the sponsoring party's caucus: legislation needs its approval before it goes further, and binds the party */
  caucus?: { status: 'pending' | 'approved' | 'rejected'; date?: string; ayes?: number; noes?: number; no?: string[]; party?: string };
}

export interface Commitment {
  id: string;
  /** person id (lobbyist, unionist, crossbencher) or party id */
  from: string;
  fromName: string;
  kind: 'introduce' | 'support' | 'oppose';
  policy?: string;
  measure?: string;
  option?: number;
  billId?: string;
  text: string;
  due: string;
  made: string;
  reward: { money?: number; volunteers?: number };
  status: 'open' | 'kept' | 'broken';
}

export interface Amendment {
  id: string;
  by: string;
  party: string;
  provision: string;
  from: number;
  to: number;
  status: 'pending' | 'passed' | 'defeated';
  ayes?: number;
  noes?: number;
}

export interface DivisionResult {
  ayes: number;
  noes: number;
  abstain: number;
  /** House only: seatId -> A / N / X */
  seats?: Record<string, 'A' | 'N' | 'X'>;
  byParty: Record<string, { a: number; n: number; x: number }>;
  passed: boolean;
  date: string;
}

export interface DivisionDay {
  date: string;
  billIds: string[];
  /** results once the votes are cast */
  results?: { billId: string; myVote?: 'A' | 'N' | 'X'; amendments: { id: string; passed: boolean; ayes: number; noes: number; myVote?: 'A' | 'N' | 'X' }[] }[];
  /** the whip's count says a bill the player is responsible for will fall to a handful of their own: last-minute talks */
  whipRoom?: WhipRoom;
  /** what came of those talks */
  whipNotes?: string[];
}
export interface SupplyEvent {
  date: string;
  kind: 'gov' | 'opp' | 'gg' | 'cross' | 'treasury' | 'public' | 'parliament' | 'you';
  who: string;
  text: string;
  tone: 'good' | 'bad' | 'neutral';
}
export interface SupplyCrisis {
  id: string;
  billId: string;
  title: string;
  /** lost in the lower house (confidence) or blocked in the upper house (a standoff) */
  chamber: 'lower' | 'upper';
  where: string;
  start: string;
  /** when the money runs out */
  deadline: string;
  stage: 'confidence' | 'standoff' | 'over';
  /** the blockers' resolve, 0..100 */
  resolve: number;
  /** who the public blames: + the opposition, − the government */
  blame: number;
  events: SupplyEvent[];
  /** the date the player last made a move */
  acted?: string;
  outcome?: string;
  /** show the crisis screen */
  open: boolean;
}
export interface WhipRebel {
  id: string;
  why: string;
  kind: 'faction' | 'marginal' | 'conscience' | 'campaign';
  /** political capital a concession costs */
  pc: number;
}
export interface WhipCase {
  billId: string;
  ayes: number;
  noes: number;
  /** how many of them must come back for it to pass */
  need: number;
  rebels: WhipRebel[];
}
export interface WhipRoom {
  votes: Record<string, 'A' | 'N' | 'X'>;
  cases: WhipCase[];
}

export interface AnnualReport {
  id: string;
  kind: 'budget' | 'review';
  title: string;
  economy: { key: string; label: string; start: number; end: number; unit: string; reasons: { label: string; value: number }[] }[];
  laws: { id: string; title: string; goal: string; projected: number; actual: number; effects: { label: string; value: number }[]; verdict: string }[];
  budget: { revenue: number; spending: number; balance: number; balancePct: number; debtPct: number; measures: { title: string; amount: number }[] };
  /** Budget night: how the groups reacted, the swing in the polls, and the jobs it creates or costs */
  reaction?: BudgetReaction;
  /** jobs from laws in force (thousands) */
  jobs?: { direct: number; indirect: number; gross?: JobsGross; byLaw: { title: string; direct: number; indirect: number; gross?: JobsGross }[] };
}

export interface SeatState {
  id: string;
  holder: string;
  memberId: string;
  /** candidates per party for the next election */
  candidates: Record<string, string>; // party -> personId
  campaign: Record<string, number>; // party -> accumulated campaign effort (vote points)
  localSwing: Record<string, number>; // party -> persistent seat-level adjustment
  firstTermHolder: boolean;
  retiring: boolean;
  calib: { pair: [string, string]; offset: number; boost?: Record<string, number>; hc?: Record<string, number> }; // calibration of the model to the 2025 2CP; boost = local preference flows (how-to-vote deals) toward a party
  tppCalib: number;
  playerPop: number; // the player's personal vote in this seat (if contesting)
  visits: number;
  vacant?: boolean;
}

export interface SeatResult {
  seatId: string;
  winner: string; // party
  winnerId?: string;
  candidates: { party: string; personId?: string; pct: number; votes: number }[];
  tcp: { party: string; personId?: string; pct: number; votes: number }[];
  tppAlp: number;
  enrolment: number;
  turnout: number;
  informal: number;
  formal: number;
  swing?: number; // 2CP swing to winner vs previous (if same pair)
  prevHolder: string;
  estimated?: string[];
  rounds?: { counts: Record<string, number>; excluded?: string }[];
}

export interface ElectionRecord {
  id: string;
  label: string;
  date: string;
  kind: 'federal' | 'by-election';
  real: boolean; // true for the AEC 2025 baseline
  seats: Record<string, SeatResult>;
  partySeats: Record<string, number>;
  primary: Record<string, number>; // by bloc
  tpp: number;
  government?: string;
  govType?: 'majority' | 'minority';
  /** MMP: the governing party's coalition partners */
  partners?: string[];
  pmId?: string;
  leaders?: Record<string, string>; // party leaders at the time of the election
  /** the Premier or Prime Minister who led the government into the election */
  pmBefore?: string;
  senate?: SenateResult;
  /** by-elections: why the seat fell vacant */
  causes?: Record<string, string>;
  turnout: number;
  /** MMP (New Zealand): the seats each party won, electorate and list, and the overhang */
  mmp?: { electorates: Record<string, number>; list: Record<string, number>; overhang: number; qualified: string[] };
  /** the United States: the statewide races decided at this election */
  us?: import('./usa').UsYear;
}

export interface SenateCandidate {
  personId: string;
  party: string;
  status: 'elected' | 'reelected' | 'defeated' | 'notElected' | 'pending';
  incumbent?: boolean;
  /** first-preference votes (above the line for the top of the ticket, plus below the line) */
  votes?: number;
  /** the order elected (1 = first seat filled) */
  seatNo?: number;
  /** the count round in which they were elected or excluded */
  round?: number;
  /** list PR: the place on the party's list, and the personal votes (none on a closed list) */
  listNo?: number;
  personal?: number;
}
export interface SenateGroup {
  key: string;
  party: string;
  name: string;
  votes: number;
  pct: number;
  quotas: number;
  swing?: number;
  candidates: SenateCandidate[];
}
export interface SenateStateResult {
  elected: { party: string; seatNo: number; personId?: string }[];
  quota: number;
  log: string[];
  formal?: number;
  groups?: SenateGroup[];
  /** senators not up for election (states only) */
  continuingIds?: string[];
  /** the count, round by round: each group's total (elected candidates hold a quota each) */
  rounds?: { g: Record<string, number>; note: string; elected?: string; excluded?: string; exhausted: number }[];
  exhausted?: number;
  /** candidates who are not characters in the game (lower places on a Hare-Clark ticket) */
  names?: Record<string, { first: string; last: string; party: string }>;
}
export interface SenateResult {
  states: Record<string, SenateStateResult>;
  composition: Record<string, number>;
  continuing: Record<string, Record<string, number>>;
}

export interface Ministry {
  role: string;
  personId: string;
}

export interface Government {
  /** the lead party: Labor or the Liberals (or whoever sits in their place abroad), or, under bloc politics, the largest party of the governing side */
  party: string;
  /** bloc politics: the party of the official opposition (the largest outside the government), when it is not the usual one */
  oppParty?: string;
  bloc: 'labor' | 'coalition' | 'other';
  type: 'majority' | 'minority';
  pmId: string;
  deputyId: string;
  oppLeaderId: string;
  oppDeputyId: string;
  ministry: Ministry[];
  shadow: Ministry[];
  confidence: string[]; // crossbench personIds with confidence & supply deals
  /** MMP: the lead party's coalition partners (each with seats in the House) */
  partners?: string[];
  /** the coalition agreement: each partner's ministers, and who is Deputy Prime Minister */
  agreement?: { party: string; ministers: number; deputyPm?: boolean; portfolios: string[] }[];
  since: string;
}

export interface Settings {
  difficulty: 'easy' | 'normal' | 'hard';
  events: 'low' | 'normal' | 'high';
  scandals: 'low' | 'normal' | 'high';
  pollAccuracy: 'accurate' | 'normal' | 'wild';
  aiAggression: 'passive' | 'normal' | 'ruthless';
  ironman: boolean;
  start: 'jan2025' | 'term' | 'year' | 'campaign';
  /** which parliament the game is set in */
  jurisdiction: JurId;
  /** the United States: the state whose legislature is played (or runs beside Congress) */
  usState?: string;
  /** Canada: the province whose legislature is played (or runs beside the House of Commons) */
  caProv?: string;
  seed: string;
  /** MP deaths, resignations, retirements and lost whips during the term */
  lifeEvents?: 'off' | 'low' | 'normal' | 'high';
  /** small everyday moments (sausage sizzles, talkback, the footy final) */
  flavour?: 'off' | 'low' | 'normal' | 'high';
  breakingNews?: 'off' | 'low' | 'normal' | 'high';
  /** share of last election's unsuccessful candidates who run again */
  recontest?: number;
}

export interface NightBooth {
  kind: 'ordinary' | 'prepoll' | 'postal';
  name: string;
  votes: number;
  lean: Record<string, number>;
  prev: Record<string, number>; // previous-election shares at this booth
  cur: Record<string, number>; // this-election shares (hidden until reported)
  reportAt: number; // minutes after 00:00 AEST election day; postals may be later days (>1440)
  tcpAt: number;
  reported: boolean;
  tcpReported: boolean;
}

export interface NightSeat {
  id: string;
  booths: NightBooth[];
  counted: Record<string, number>; // primary votes counted
  countedTotal: number;
  formalTotal: number;
  pair: [string, string]; // AEC-selected 2CP pair (expected final two)
  tcpCounted: [number, number];
  pairMismatch: boolean;
  projection: { winner: string; tcp: { party: string; pct: number }[]; sigma: number; swing: number; sameTcp?: boolean; tpp?: number; rounds?: { counts: Record<string, number>; excluded?: string }[] } | null;
  status: 'awaiting' | 'leading' | 'likely' | 'called' | 'tooClose' | 'won';
  calledFor?: string;
  truth: Record<string, number>; // final primary shares (hidden)
}

export interface NightCall {
  minute: number;
  text: string;
  seatId: string;
  party: string;
  gain: boolean;
}

export interface ElectionNight {
  date: string;
  clock: number; // minutes since midnight AEST on election day (1080 = 6pm)
  speed: number; // 0 paused
  seats: Record<string, NightSeat>;
  calls: NightCall[];
  done: boolean;
  postCountDay: number;
  byElection?: boolean;
  /** by-elections: why each seat fell vacant */
  causes?: Record<string, string>;
  senate?: SenateResult;
  turnout: number;
  /** MMP (New Zealand): the party vote as it will finish, and how the early count differs from it */
  mmp?: { truth: Record<string, number>; early: Record<string, number> };
  /** the United States: the statewide races (Senate, governors, the Electoral College) */
  us?: import('./usa').UsYear;
}

export interface Negotiation {
  active: boolean;
  seats: Record<string, number>;
  crossbench: { personId: string; leaning: 'labor' | 'coalition' | 'undecided'; support?: 'labor' | 'coalition' | 'none'; unit?: string }[];
  /** concessions offered, keyed by negotiating unit (a party bloc, or an independent's id) */
  offers: Record<string, string[]>;
  /** the player's own position, if they are on the crossbench */
  playerChoice?: { side: 'labor' | 'coalition' | 'none'; demand?: string };
}

export interface GameState {
  /** the Nordic local elections: their results and the next date */
  local?: import('./localElections').LocalState;
  /** bloc politics: the name of a bloc founded in the game, by side */
  blocNames?: { left?: string; right?: string };
  /** the local elections have just been counted: the night is offered to be watched (history index) */
  localNight?: { date: string; at: number };
  /** list PR: the last nomination ballot in the player's own party and constituency */
  listBallot?: import('./listpr').ListBallot;
  /** a dominant-party state (Cambodia): the opposition's standing with the regime */
  regime?: import('./regime').Regime;
  /** a directly elected head of state (Finland) */
  president?: import('./president').PresidentState;
  /** the United States: the President, the governors and the statewide races */
  us?: import('./usa').UsData;
  /** the United States: the statewide and presidential primaries, and the player's primary campaign */
  usPrim?: import('./usPrimary').UsPrimState;
  /** the United States: the campaign trail, county by county (engine/usTrail.ts) */
  usTrail?: import('./usTrail').UsTrail;
  /** earlier primary seasons (results only) */
  usPrimArchive?: import('./usPrimary').UsPrimState[];
  /** Pollygram: posts, followers, who the player follows and what they have liked */
  gram?: import('./pollygram').Gram;
  /** Chirper: pundits, pollsters, journalists and politicians */
  chirp?: import('./chirp').ChirpState;
  /** parliaments the player has left, frozen (compressed) until they return */
  worlds?: Partial<Record<JurId, string>>;
  /** the other parliaments, running alongside this one week by week (the player is only a party member there) */
  others?: Partial<Record<JurId, GameState>>;
  /** campaign pledges made by the player as a party leader */
  pledges?: import('./pledges').Pledge[];
  /** another parliament's election or by-election night, waiting for the player to watch or skip */
  watch?: { jur: JurId; kind: 'general' | 'by'; date: string; seats?: string[] }[];
  /** older saves: a single background parliament (moved into others on load) */
  other?: GameState;
  version: number;
  seed: number;
  rng: number;
  date: string; // ISO date (Monday of the current week)
  week: number;
  startDate: string;
  phase: 'term' | 'campaign' | 'electionNight' | 'byElectionNight' | 'results' | 'negotiation' | 'retired';
  electionDate: string;
  writsIssued: boolean;
  settings: Settings;
  parties: Record<string, Party>;
  seats: Record<string, SeatState>;
  people: Record<string, Person>;
  player: PlayerState;
  national: {
    primary: Record<PollBloc, number>;
    pressure: Record<PollBloc, number>; // short-term momentum from events/actions
    state: Record<string, Partial<Record<PollBloc, number>>>; // state-level swings vs national
    pmApproval: number;
    oppApproval: number;
    salience: Record<string, number>;
    economy: {
      unemployment: number; inflation: number; cashRate: number; growth: number; wages: number; budget: number; debt?: number; debtYearAgo?: number;
      /** a sovereign wealth fund, once one is legislated ($bn): its investments, its public energy assets, the earnings paid into the Budget a year, and its history */
      swf?: { balance: number; energy: number; draw: number; returnPct: number; hist: { date: string; balance: number; energy: number }[] };
      /** cash reserves built from surpluses once the debt is paid off ($bn), earning the cash rate */
      reserves?: number;
      /** where a surplus goes once there is no debt left to pay down */
      surplusTo?: 'reserves' | 'fund';
      /** the share of the wealth fund's earnings paid into the Budget (%), when set from the Treasury screen */
      fundDraw?: number;
      /** people in work at the start (thousands): receipts from income and payroll tax move with the gap */
      emp0?: number;
      /** the books month by month, for the Treasury charts ($bn, and debt as % of GDP) */
      books?: { date: string; rev: number; spend: number; debt: number; reserves: number; fund: number; gdp: number; unemp: number }[];
    };
    ownPartyBoost: number; // player's party gets this extra national swing (from leader actions)
    /** temporary momentum: a party rising or falling for a few weeks */
    surges?: Surge[];
    /** lasting effects on the two leaders' approval from decisions and events (decay over a few months) */
    apprShock?: { pm: number; opp: number };
    /** who the two leaders were last week, and since when (a new leader's honeymoon runs from here) */
    apprIds?: { pm: string; opp: string; pmFrom: string; oppFrom: string };
    /** the Better Prime Minister question, smoothed: it moves more slowly than approval */
    ppm?: { pm: number; opp: number; undecided: number };
  };
  polls: Poll[];
  trend: TrendPoint[];
  inbox: Message[];
  news: NewsItem[];
  log: LogEvent[];
  elections: ElectionRecord[];
  government: Government;
  /** the Speaker of the House, elected at the start of each Parliament */
  speakerId?: string;
  /** MMP: the parties' lists, locked in when the election is called (ordered: place 1 first) */
  partyLists?: Record<string, { id: string; seat?: string; note: string }[]>;
  /** the lists the last election was fought on: a list MP who leaves is replaced by the next on theirs */
  lastLists?: Record<string, { id: string; seat?: string; note: string }[]>;
  /** the electoral system this parliament now uses, when the law has changed it from the one it started with */
  electoralSystem?: 'irv' | 'fptp' | 'mmp' | 'stv';
  /** an electoral system passed into law, taking effect at the next general election */
  electoralReform?: { system: 'irv' | 'fptp' | 'mmp' | 'stv'; passed: string; bill?: string };
  bills: Bill[];
  night?: ElectionNight;
  negotiation?: Negotiation;
  /** talks to form a government in a hung parliament */
  formation?: import('./formation').Formation;
  /** the first sitting of the new Parliament: Speaker, then confidence */
  firstSitting?: import('./formation').FirstSitting;
  senate: Record<string, Record<string, number>>; // current composition per state
  chiefOfStaffId: string;
  /** the protégé who carries on when the player retires (one of `proteges`) */
  protegeId?: string;
  /** every protégé the player mentors */
  proteges?: string[];
  /** protégés put up in another parliament (federal, or the home state) */
  protegeElsewhere?: Record<string, { jur: string; seatId: string; name: string; since: string }>;
  /** three young members on offer to recruit as a protégé */
  protegePool?: string[];
  /** Senate tickets for the next election: state -> group (party, or COAL for the joint Coalition ticket) -> candidates in order */
  senateTickets?: Record<string, Record<string, string[]>>;
  leaders: Record<string, string>; // party -> leader personId
  deputies: Record<string, string>;
  leaderHistory: Record<string, { personId: string; from: string; to?: string }[]>;
  deals: Record<string, Record<string, number>>; // preference deals
  partyOrg?: Record<string, PartyOrg>;
  idCounter: number;
  flags: Record<string, boolean | number | string>;
  /** the jurisdiction's political screen: political focuses, internal factions, the economic cycle */
  nation?: NationState;
  lastResult?: { personal?: string; summary?: string };
  leadershipContest?: LeadershipContest;
  quarterSnap?: QuarterSnapshot;
  /** the last polls brief's figures, to show the week's (or quarter's) movement */
  lastBrief?: { date: string; prim: Record<string, number>; counts: Record<string, number>; elect?: Record<string, number>; tpp?: number };
  /** quarters of bad polls per party leader key (see spillGate) */
  spillWatch?: Record<string, { down: number; losing: number; last?: number }>;
  /** leadership plots by party: leaks, white-anting, stalking horses and coups */
  plots?: Record<string, import('./destab').Plot>;
  /** public mood: government approval by issue, tax and debt happiness */
  mood?: Mood;
  /** the Budget being prepared this May (waiting on the player when they are in government) */
  budgetDraft?: BudgetDraft;
  /** campaigns against the government: union rallies and strikes, business and welfare lobbying */
  unrest?: Unrest[];
  /** rallies, strikes and campaigns as they broke (for the poll charts) */
  unrestLog?: { date: string; kind: 'rally' | 'strike' | 'campaign'; label: string }[];
  /** how the country reacted to the last Budget */
  budgetReaction?: BudgetReaction;
  divisions?: DivisionDay;
  /** Hare-Clark casual vacancies filled by a recount of the departing member's ballot papers */
  countbacks?: { id: string; seatId: string; electorate: string; date: string; departedId?: string; party: string; quota: number; places: number; contenders: string[]; rounds: { counts: Record<string, number>; excluded?: string; exhausted: number }[]; winnerId: string; pct: number }[];
  /** Budget settings the player has saved to apply again in later years */
  budgetTemplates?: { id: string; name: string; saved: string; prov: Record<string, number>; picks: string[] }[];
  /** the Budget has been defeated: confidence, supply and the Governor-General */
  supplyCrisis?: SupplyCrisis;
  annualReport?: AnnualReport;
  yearSnap?: { date: string; economy: Record<string, number> };
  /** what moved the polls this quarter (pressure units) */
  /** what moved the polls this quarter: points of primary vote by cause and bloc */
  /** how each voter type feels about the government (0–100), month-by-month history, recent reasons, and
   *  the groups the player has courted in each seat (the date, for the cool-down) */
  voters?: { mood: Record<string, number>; hist: { date: string; mood: Record<string, number> }[]; log: { date: string; title: string; fx: Record<string, number> }[]; courted?: Record<string, Record<string, string>>; warmth?: Record<string, Record<string, number>> };
  pollDrivers?: { economy: number; laws: Record<string, number>; items?: Record<string, Partial<Record<PollBloc, number>>> };
  /** the same causes, since the last polls brief */
  briefDrivers?: Record<string, Partial<Record<PollBloc, number>>>;
  quarterly?: QuarterReport;
  /** a party conference the player has been invited to */
  conference?: import('./conferences').Conference;
  /** the Statistics report: yearly snapshots since 2016 */
  stats?: import('./stats').StatsState;
  leadershipHistory?: LeadershipRecord[];
  officeHistory?: { pm: { personId: string; party: string; from: string; to?: string }[]; opp: { personId: string; party: string; from: string; to?: string }[] };
  partyRoom?: PartyRoomVote;
  /** a meeting of the player's caucus (party room) */
  caucus?: import('./caucus').Caucus;
  debate?: Debate;
  byElections?: ByElection[];
  preselections?: PreselContest[];
  preselResults?: PreselResult[];
  /** this election year's pre-selections (nominations open in January, the night in late February) */
  primary?: import('./primaries').PrimarySeason;
  /** off-cycle pre-selections: a seat whose member quit the party */
  primaryBy?: import('./primaries').PrimarySeason[];
  /** past pre-selection nights and off-cycle ballots */
  primaryArchive?: import('./primaries').PrimarySeason[];
  /** a pre-selection night waiting for the player to watch or skip */
  primaryWatch?: string;
  /** nominees confirmed for the next pre-selections before nominations open */
  primaryQueue?: { personId: string; seatId: string; party: string; since: string }[];
  /** New Zealand: the members' ranking of each party's list (top places below the leaders) */
  listPrimary?: Record<string, string[]>;
}

// ---------------------------------------------------------------- leadership
export interface LeadershipContest {
  id: string;
  /** leadership key: LIB for the Liberals (and LNP members), otherwise the party id */
  party: string;
  reason: string;
  stage: 'nominations' | 'caucus' | 'members';
  /** week number the current stage ends */
  stageEnds: number;
  candidates: string[];
  /** Labor: share of the caucus vote (0..100) between the final two */
  caucusShare?: Record<string, number>;
  /** player's campaigning in the current contest */
  effort: { caucus: number; members: number };
  debated?: Record<string, boolean>;
  actingId?: string;
  labor: boolean;
  msgId?: string;
  /** the player's own membership vote, for non-MP Labor members */
  myVote?: string;
  /** spill-motion supporters carry their vote into the ballot */
  motionYes?: string[];
  challengerId?: string;
  /** War Room: individual commitments won from colleagues, as a utility bonus */
  pledges?: Record<string, number>;
  /** MPs the player has called this week */
  called?: Record<string, number>;
  memberPolls?: { week: number; date: string; shares: Record<string, number>; moe: number }[];
  endorsements?: string[];
  recordId?: string;
  /** leader candidate -> running mate (deputy) */
  tickets?: Record<string, string>;
  /** a sitting Prime Minister removed by the spill motion, who cannot recontest */
  spilledPmId?: string;
  /** a candidate the player has endorsed and campaigns for (when not running themselves) */
  championId?: string;
  /** the player's own caucus vote, when they are not a candidate */
  caucusVote?: string;
  /** a leader who has resigned and is asked about their future at the end */
  departingId?: string;
  /** withdrawal offers already made, by candidate */
  withdrawOffered?: Record<string, boolean>;
}

export interface LeadershipRecord {
  id: string;
  party: string;
  date: string;
  kind: 'spill' | 'vacancy';
  reason: string;
  movedBy?: string;
  previousId?: string;
  candidates: string[];
  motion?: { yes: number; no: number; passed: boolean };
  rounds?: { stage: string; label: string; tallies: { id: string; votes: number }[]; eliminated?: string }[];
  members?: { id: string; caucus: number; members: number; total: number }[];
  winnerId?: string;
  unopposed?: boolean;
  outcome?: string;
  ended?: string;
  interimId?: string;
  /** final caucus ballot: who each MP voted for */
  support?: Record<string, string[]>;
  memberVotes?: Record<string, number>;
  tickets?: Record<string, string>;
  deputyId?: string;
}

export interface PartyRoomVote {
  id: string;
  title: string;
  party: string;
  subtitle?: string;
  /** voters in the room (members of the House in this caucus) */
  room: string[];
  motion?: { label: string; yes: string[]; no: string[]; passed: boolean; need: number };
  rounds: { label: string; tallies: { id: string; voters: string[] }[]; eliminated?: string }[];
  members?: { label: string; rows: { id: string; caucus: number; members: number; total: number }[] };
  outcome: string;
}

export interface DebateOption {
  id: string;
  label: string;
  style: 'attack' | 'policy' | 'personal' | 'deflect';
}
export interface Debate {
  id: string;
  kind: 'leaders' | 'local' | 'leadership';
  title: string;
  setting: string;
  opponentId?: string;
  /** everyone else on stage (multi-candidate debates) */
  participants?: string[];
  seatId?: string;
  questions: { q: string; asker: string; best: DebateOption['style']; options: DebateOption[] }[];
  answers: string[];
  result?: { net: number; verdict: string; lines: string[]; effect: string; ranking?: { id: string; score: number }[] };
}

export interface QuarterSnapshot {
  date: string;
  primary: Record<PollBloc, number>;
  tpp: number;
  seats: Record<string, number>;
  bills: Record<string, string>;
  pc: number;
  popularity: number;
  /** electorate, state and national standing */
  levels?: { electorate: number; state: number; national: number };
  economy?: { growth: number; inflation: number; unemployment: number; budget: number };
  pmApproval?: number;
  oppApproval?: number;
  /** the other parliaments' polls at the same moment */
  others?: { jur: JurId; primary: Record<PollBloc, number>; tpp: number; pmApproval: number; oppApproval: number }[];
}
/** One parliament's polls over a quarter, for the side of the report the player is not in. */
export interface QuarterOther {
  jur: JurId;
  primary: { bloc: PollBloc; before: number; after: number }[];
  tpp: { before: number; after: number };
  approval: { pm: [number, number]; opp: [number, number]; pmId: string; oppId: string };
}
export interface QuarterReport {
  id: string;
  label: string;
  from: string;
  to: string;
  primary: { bloc: PollBloc; before: number; after: number }[];
  tpp: { before: number; after: number };
  seats: { party: string; before: number; after: number }[];
  bills: { introduced: string[]; passed: string[]; failed: string[] };
  elections: string[];
  scandals: string[];
  leadership: string[];
  player: { pc: [number, number]; popularity: [number, number]; levels?: { electorate: [number, number]; state: [number, number]; national: [number, number] } };
  economy?: { growth: [number, number]; inflation: [number, number]; unemployment: [number, number]; budget: [number, number] };
  approval?: { pm: [number, number]; opp: [number, number]; pmId: string; oppId: string };
  /** the other parliaments' polls and leaders over the same quarter */
  others?: QuarterOther[];
  bigStory?: { title: string; sub: string; personId?: string; party?: string };
  votes?: { id: string; title: string; date: string; ayes: number; noes: number; passed: boolean; myVote?: string; gov: boolean }[];
  govDefeats?: number;
  activity?: Record<string, number>;
  comingUp?: { label: string; date: string }[];
  drivers?: { economy: number; laws: { title: string; value: number }[]; items?: { label: string; v: Partial<Record<PollBloc, number>> }[] };
}

export interface Mood {
  /** overall approval of how the government is running the country (0–100) */
  approval: number;
  /** happiness with the tax burden (0–100; 50 is neutral) */
  tax: number;
  /** comfort with the budget and public debt (0–100; 50 is neutral) */
  debt: number;
  /** approval of the government's handling of each issue (0–100) */
  issues: Record<string, number>;
  /** weekly history for charts */
  history: { date: string; approval: number; tax: number; debt: number }[];
  /** what moved the polls this week (pressure units on the government) */
  drivers?: { label: string; value: number }[];
}

export interface BudgetDraft {
  /** how the government answered each objection before delivering it */
  review?: Record<string, 'compromise' | 'override' | 'ignore'>;
  year: number;
  /** provisions keyed component.provision, as in a package bill */
  prov: Record<string, number>;
  /** catalogue policies included as budget measures */
  picks: string[];
  /** when the Budget must be delivered (the AI Treasurer delivers it otherwise) */
  due: string;
  delivered?: string;
}

export interface Reaction {
  group: string;
  label: string;
  /** −10 (furious) to +10 (delighted) */
  score: number;
  text: string;
}
export interface BudgetReaction {
  date: string;
  title: string;
  reactions: Reaction[];
  /** budget-night swing to the government (poll points) */
  poll: number;
  jobs: { direct: number; indirect: number; gross?: JobsGross };
  /** where the swing went, poll points by bloc */
  spread?: Record<string, number>;
}
/** Jobs created and lost (thousands): public sector (paid for directly) and private sector. */
export interface JobsGross {
  pubUp: number;
  pubDown: number;
  privUp: number;
  privDown: number;
}
export interface Unrest {
  id: string;
  group: string;
  label: string;
  /** what they are campaigning against */
  cause: string;
  /** 0 to 100 */
  intensity: number;
  stage: 'organising' | 'rallies' | 'strike' | 'campaign' | 'settled';
  since: string;
  billId?: string;
  /** provisions behind it (for restoring funding) */
  keys?: Record<string, number>;
  events: number;
  lastEvent?: string;
  struck?: boolean;
}

export interface NationState {
  /** the player's political focuses in force (up to three) */
  focuses: { id: string; since: string; level?: number; levelSince?: string; told?: number }[];
  /** the highest level each focus has reached (it unlocks the next focus down its branch at level 2) */
  focusBest?: Record<string, number>;
  /** national projects underway or finished */
  projects?: { id: string; started: string; done: string; seatId?: string; finished?: boolean }[];
  /** lasting changes to the books from projects and decisions ($bn a year), some for a limited time */
  mods?: { id: string; label: string; revenue?: number; spending?: number; until?: string }[];
  /** the national focus tree: what the government has done, and what is under way */
  tree?: { party: string; done: string[]; inherited?: string[]; active?: { id: string; since: string; done: string }; from?: string; term?: number; cont?: { id: string; since: string } };
  /** when each decision can next be taken */
  cooldowns?: Record<string, string>;
  /** 0 Depression · 1 Recession · 2 Stagnation · 3 Stable Growth · 4 Fast Growth · 5 Economic Boom */
  econLevel: number;
  /** pressure toward the next level up (+100) or down (−100) */
  econDrift: number;
  /** the three internal factions that matter now, and how they see the government (0–100) */
  factions: { id: string; opinion: number }[];
  /** 0–100 */
  corruption: number;
  lastFactionAsk?: string;
  /** layout version of this record (2: Australia's factions are bankers, small business, resources) */
  v?: number;
}
