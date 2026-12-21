import { localOf } from './localElections';
import { rankLists } from './listpr';
import { allocateCoalition } from './coalition';
import { electSpeaker } from './speaker';
import { DIRECTIONS, ensurePartyPlatform, startPolling } from './newParty';
import type { JurId } from './jur';
import { syncFactionShares } from './party';
import { trackOffices } from './leadership';
import { ensurePartyOrg } from './party';
import { DEFAULT_PARTIES, PRIMARY_2025, SENATE_2025, TPP_2025, COALITION, MINOR_PARTIES, isCoalition, type Party } from '../data/parties';
import { backgroundsFor, PORTFOLIOS } from '../data/creator';
import { OUTLETS, UNIONS, LOBBIES } from '../data/names';
import { Rng, seedFrom } from './rng';
import { runIrv } from './preferential';
import { SEATS, SEAT_BY_ID, STATES, calibrate, seatStateDefaults, seatOutcome, flowFor, STATE_NAMES, heldMargin, normalise } from './model';
import { generatePerson, addHistory, newId, fullName, randomAvatar } from './people';
import { ensureSenators, syncSenate } from './senate';
import { ideologyOf, ideologyLabel } from './ideology';
import type { AvatarSpec, BeliefPick, ElectionRecord, GameState, Person, Settings, SkillId, Stats } from './types';
import { ISSUES } from '../data/parties';
import { regimeOf } from './regime';
import { presidentOf } from './president';
import { JUR, statePollingDay, FIRST_STATE_ELECTION, isListNation } from './jur';
import { pack } from '../data/statePack';
import { PRE_2025_HOLDERS, SENATE_JAN_2025, SENATE_CONTINUING_2022, BASE_2022, ECONOMY_JAN_2025, PRIMARY_2022, TPP_2022, ELECTED_2022_AS, track2025 } from '../data/federal2025';
import FED_2022 from '../data/fed2022.json';
import { callByElection } from './byelection';
import { usSetup, usstSetup } from './usa';

export interface CreatorConfig {
  first: string;
  last: string;
  gender: Person['gender'];
  age: number;
  heritage: string;
  religion: string;
  sexuality: string;
  state: string;
  seatId: string;
  avatar: AvatarSpec;
  backgrounds: string[];
  skills: Record<SkillId, number>;
  party: string; // party id, 'IND', or 'NEW'
  newParty?: { name: string; short: string; abbr?: string; color: string; econ: number; social: number; mmpBloc?: 'left' | 'right' | 'none' };
  faction: string;
  role: string;
  portfolio?: string;
  beliefs: BeliefPick[];
  values: { pragmatism: number; ambition: number; boldness: number; spin: number };
  settings: Settings;
  partyEdits?: Record<string, Partial<Pick<Party, 'name' | 'short' | 'color' | 'econ' | 'social'>>>;
  startVote?: { ALP: number; COAL: number; GRN: number; ONP: number };
  seatSwings?: Record<string, number>;
  /** MMP: stand on the party list only (a candidate), or start as one of the party's sitting list MPs */
  listOnly?: boolean;
  /** start on this date instead of the usual start (a career move from another parliament) */
  startDate?: string;
}

/** Every game in the shared world can start in January 2025, with the federal election ahead. */
import { CA_PRE, CA_LEADERS_JAN2025, CA_TRACK_2025 } from '../data/caPre';
import { standsIn } from '../data/fringe';
export const WORLD_START = '2025-01-06';
/** Polling day for the 2025 federal election. */
export const FED_2025 = '2025-05-03';
export const START_DATES: Record<Settings['start'], string> = {
  jan2025: WORLD_START,
  term: '2025-07-07',
  year: '2028-01-03',
  campaign: '2028-04-10',
};
export let FIRST_ELECTION = '2028-05-20';
/** Start dates for each state parliament: an election-year start and a campaign start. */
/** Give a generated person a real name (Canada's members): the given name decides the gender. */
const FEMALE_FIRST = new Set('Abby Adriana Alana Alexandra Aliya Alison Amanda Amy Andrea Angela Anita Ann Anna Anne Annie Arielle Barbara Becky Bonnie Brenda Brianne Bridget Camille Carla Carmen Caroline Catherine Chantal Chloe Christine Chrystia Cindy Claire Claudia Colleen Corey-Ann Dana Danielle Darlene Dawn Deborah Debbie Diane Donna Doris Elisabeth Elizabeth Ellen Ellis Emily Emma Erin Eve Fiona France Francine Gabrielle Geneviève Ginette Hannah Heather Helena Iqra Isabelle Jacqueline Jagrup Jane Janet Jenna Jennifer Jessica Jill Jo-Ann Joanne Jodie Joëlle Josée Joy Julie Karen Karina Kate Kathleen Kathy Katie Kelly Kendra Kerry Kim Kirsty Kristina Laila Laura Lauren Laurie Leah Lena Lianne Linda Lindsay Lisa Lori Louise Lucie Lydia Lyne Mandy Marie Marie-Claude Marie-France Marilyn Marit Martine Mary Maryam Megan Melanie Mélanie Melissa Michelle Mona Monique Nancy Natalie Nathalie Natilien Nicole Niki Pam Pamela Patricia Patty Paula Rachel Rachael Rebecca Rechie Ruba Ruby Sandra Sara Sarah Shannon Sharon Sherry Shelby Sonia Sophie Stephanie Stéphanie Susan Suzanne Sylvie Tamara Tanya Teresa Tracy Valérie Vanessa Véronique Victoria Wendy Yasmin Zoe'.split(' '));
export function nameAs(p: Person, name: string, rng: Rng) {
  const parts = name.trim().split(/\s+/);
  const particles = new Set(['de', 'du', 'des', 'van', 'von', 'la', 'le', 'St.', 'Mac']);
  let cut = parts.length - 1;
  while (cut > 1 && particles.has(parts[cut - 1])) cut--;
  p.first = parts.slice(0, Math.max(1, cut)).join(' ');
  p.last = parts.slice(Math.max(1, cut)).join(' ') || p.last;
  const given = p.first.split(/[\s-]/)[0];
  const g = FEMALE_FIRST.has(given) || FEMALE_FIRST.has(p.first) ? 'Female' : 'Male';
  if (g !== p.gender) {
    p.gender = g;
    p.avatar = randomAvatar(rng, g, 2026 - p.born, p.heritage);
  }
}
export const STATE_STARTS: Partial<Record<JurId, { year: string; campaign: string }>> = {
  nsw: { year: '2026-07-06', campaign: '2027-01-25' },
  vic: { year: '2026-01-05', campaign: '2026-10-12' },
  qld: { year: '2028-01-03', campaign: '2028-09-04' },
  wa: { year: '2028-07-03', campaign: '2029-01-22' },
  sa: { year: '2029-07-02', campaign: '2030-02-04' },
  tas: { year: '2029-01-01', campaign: '2029-06-11' },
  act: { year: '2028-01-03', campaign: '2028-09-04' },
  nt: { year: '2028-01-03', campaign: '2028-07-10' },
  nz: { year: '2026-01-05', campaign: '2026-09-21' },
  us: { year: '2026-01-05', campaign: '2026-09-01' },
  ca: { year: '2029-01-01', campaign: '2029-08-20' },
  no: { year: '2029-01-01', campaign: '2029-07-30' },
  se: { year: '2030-01-07', campaign: '2030-07-27' },
  dk: { year: '2029-07-02', campaign: '2030-02-19' },
  // Finland votes on 18 April 2027, three months after the game opens; Cambodia on 23 July 2028
  fi: { year: '2027-01-04', campaign: '2027-03-08' },
  kh: { year: '2028-01-03', campaign: '2028-07-01' },
};
/** Start dates and polling day for each parliament: NSW votes on 27 March 2027, Victoria on 28 November 2026. */
export function setStartDates(id: JurId) {
  const st = STATE_STARTS[id];
  // Canada starts now: the parliaments as they stand in December 2026
  // Canada: the House of Commons from January 2025 (Trudeau's last weeks) or now; the provinces from now
  if (id === 'ca') Object.assign(START_DATES, { jan2025: WORLD_START, term: '2027-01-04', ...st });
  else if (id === 'caprov') Object.assign(START_DATES, { jan2025: '2027-01-04', term: '2027-01-04', ...st });
  // the Nordic parliaments: as they stand in December 2026
  else if (isListNation(id)) Object.assign(START_DATES, { jan2025: '2027-01-04', term: '2027-01-04', ...st });
  else if (st) Object.assign(START_DATES, { jan2025: WORLD_START, term: '2025-07-07', ...st });
  else Object.assign(START_DATES, { jan2025: WORLD_START, term: '2025-07-07', year: '2028-01-03', campaign: '2028-04-10' });
  FIRST_ELECTION = id === 'federal' ? '2028-05-20' : statePollingDay(id, FIRST_STATE_ELECTION[id] ?? 2027);
}

/** The first general election far enough after a date to be the next one. */
export function nextElectionAfter(date: string, lead = 42) {
  const soon = addDays(date, lead);
  if (JUR.fixedTerm) {
    let y = FIRST_STATE_ELECTION[JUR.id] ?? 2027;
    while (statePollingDay(JUR.id, y) <= soon) y += JUR.termYears;
    return statePollingDay(JUR.id, y);
  }
  // the federal election of 3 May 2025 is still ahead in a January 2025 start
  let d = date < FED_2025 ? FED_2025 : FIRST_ELECTION;
  while (d <= soon) {
    const x = new Date(d + 'T00:00:00Z');
    x.setUTCFullYear(x.getUTCFullYear() + 3);
    while (x.getUTCDay() !== 6) x.setUTCDate(x.getUTCDate() - 1);
    d = x.toISOString().slice(0, 10);
  }
  return d;
}

export function addDays(iso: string, days: number) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) {
  return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-AU', { ...opts, timeZone: 'UTC' });
}

/** The 2022 federal result on the 2025 boundaries (AEC notional, from the 2025 swings). */
type Notional = { primaries: Record<string, number>; tcp: { party: string; pct: number }[]; tppAlp: number; winner: string };
const NOTIONAL_2022 = FED_2022 as Record<string, Notional>;

/** The state parliament before its base election applies to a game starting on this date. */
export function statePreFor(startDate: string) {
  const pre = JUR.state ? pack().pre : undefined;
  return pre && startDate < pre.electionDate ? pre : undefined;
}
/** A state's earlier result on today's districts: the base result swung back to the earlier statewide vote. */
function stateNotional(state: Pick<GameState, 'parties' | 'deals'>, pre: NonNullable<ReturnType<typeof statePreFor>>): Record<string, Notional> {
  const flow = flowFor(state);
  const tot = SEATS.reduce((a, d) => a + d.enrolment, 0);
  const after: Record<string, number> = {};
  for (const d of SEATS) for (const [p, v] of Object.entries(d.primaries)) after[p] = (after[p] ?? 0) + (v * d.enrolment) / tot;
  const tppNow = SEATS.reduce((a, d) => a + d.tppAlp * d.enrolment, 0) / tot;
  const out: Record<string, Notional> = {};
  for (const d of SEATS) {
    const raw: Record<string, number> = {};
    for (const [p, v] of Object.entries(d.primaries)) {
      const then = pre.statewide[p];
      raw[p] = then === undefined ? v : p === 'ALP' || p === 'LIB' ? Math.max(1, v + then - (after[p] ?? 0)) : Math.max(0.3, (v * then) / Math.max(0.3, after[p] ?? 1));
    }
    const prim = normalise(raw);
    const winner = pre.holders[d.id] ?? 'ALP';
    const coal = Object.keys(prim).filter(isCoalition).sort((a, b) => prim[b] - prim[a])[0];
    const rival = winner === 'ALP' ? coal ?? Object.keys(prim).filter((p) => p !== 'ALP').sort((a, b) => prim[b] - prim[a])[0] : 'ALP';
    if (!prim[winner]) prim[winner] = 25;
    let w = 55;
    try {
      const r = runIrv(Object.entries(prim).map(([p, v]) => ({ id: p, party: p, votes: v })), flow, { keep: [winner, rival] });
      w = r.final.find((x) => x.id === winner)?.pct ?? 55;
    } catch {
      /* keep the default */
    }
    if (w <= 50) w = 50.8 + Math.min(4, Math.abs(w - 50) * 0.2);
    // Labor's two-party vote, counted the same way as the two-candidate result (so the two agree)
    let tpp = d.tppAlp + pre.tpp - tppNow;
    if (coal && prim.ALP) {
      try {
        const t = runIrv(Object.entries(prim).map(([p, v]) => ({ id: p, party: p, votes: v })), flow, { keep: ['ALP', coal] });
        tpp = t.final.find((x) => x.id === 'ALP')?.pct ?? tpp;
      } catch {
        /* keep the estimate */
      }
    }
    if (rival === 'ALP' || winner === 'ALP') {
      if ((winner === 'ALP' && rival === coal) || (rival === 'ALP' && winner === coal)) tpp = winner === 'ALP' ? w : 100 - w;
    }
    out[d.id] = { primaries: normalise(prim), tcp: [{ party: winner, pct: w }, { party: rival, pct: 100 - w }], tppAlp: tpp, winner };
  }
  // the statewide two-party vote is the published one: move the seats' estimates together to it
  const now = SEATS.reduce((a, d) => a + out[d.id].tppAlp * d.enrolment, 0) / tot;
  for (const d of SEATS) {
    const o = out[d.id];
    o.tppAlp = Math.max(12, Math.min(88, o.tppAlp + pre.tpp - now));
    // where the final two were Labor and the Liberals, the two counts are the same count
    const [a, b] = o.tcp;
    if ([a.party, b.party].includes('ALP') && [a.party, b.party].some(isCoalition)) {
      const mine = a.party === 'ALP' ? o.tppAlp : 100 - o.tppAlp;
      if (mine > 50) o.tcp = [{ party: a.party, pct: mine }, { party: b.party, pct: 100 - mine }];
    }
  }
  return out;
}

function baseline2025(state: GameState, pre2025 = false, statePre?: ReturnType<typeof statePreFor>): ElectionRecord {
  const stateNotionals = statePre ? stateNotional(state, statePre) : undefined;
  const flow = flowFor(state);
  const seats: ElectionRecord['seats'] = {};
  const partySeats: Record<string, number> = {};
  for (const d of SEATS) {
    const s = state.seats[d.id];
    // Canada: voting is voluntary (68.7% in the 2025 federal election); rejected ballots are under 1%
    const turnout = JUR.canada ? Math.max(0.3, Math.min(0.85, (pack().turnout + ((d.demo.medianAge - 41) * 0.6 + (d.demo.income - 100) * 0.08)) / 100)) : 0.9;
    const formal = Math.round(d.enrolment * turnout * (JUR.canada ? 0.993 : 0.95));
    // before the 2025 election the record is the 2022 result on the new boundaries
    const n = pre2025 ? NOTIONAL_2022[d.id] : stateNotionals?.[d.id];
    const prim = n?.primaries ?? d.primaries;
    const tcp = n?.tcp ?? d.tcp;
    const o = seatOutcome(state, d.id, prim, flow);
    const holder = n ? n.winner : JUR.state ? d.holder : s.holder;
    // the sitting member, if they won it for the party that won it (not a new seat or a defector)
    const sitting = state.people[s.memberId];
    const memberWon = !n || (sitting && (sitting.party === holder || (!statePre && ELECTED_2022_AS[d.id] === holder)));
    seats[d.id] = {
      seatId: d.id,
      winner: holder,
      winnerId: memberWon ? s.memberId : undefined,
      candidates: Object.entries(prim)
        .sort((a, b) => b[1] - a[1])
        .map(([party, pct]) => ({ party, pct, votes: Math.round((pct / 100) * formal), personId: party === holder ? (memberWon ? s.memberId : undefined) : n ? undefined : state.people[s.candidates[party]]?.isPlayer ? undefined : s.candidates[party] })),
      tcp: tcp.map((t) => ({ party: t.party, pct: t.pct, votes: Math.round((t.pct / 100) * formal), personId: t.party === holder ? (memberWon ? s.memberId : undefined) : n ? undefined : state.people[s.candidates[t.party]]?.isPlayer ? undefined : s.candidates[t.party] })),
      tppAlp: n?.tppAlp ?? d.tppAlp,
      enrolment: d.enrolment,
      turnout: turnout * 100,
      informal: JUR.canada ? 0.7 : 5,
      formal,
      prevHolder: holder,
      estimated: d.estimated,
      rounds: o.rounds,
    };
    partySeats[holder] = (partySeats[holder] || 0) + 1;
    for (const c of seats[d.id].candidates) {
      const p = c.personId ? state.people[c.personId] : undefined;
      if (p && p.id !== s.memberId && !p.isPlayer) p.history.unshift({ date: JUR.baseElection, text: `Unsuccessful ${state.parties[c.party]?.short ?? c.party} candidate for ${d.name} at the ${JUR.baseLabel} (${c.pct.toFixed(1)}%)` });
    }
  }
  return {
    id: `${JUR.state ? JUR.id : 'fed'}-${JUR.baseYear}`,
    label: JUR.baseLabel,
    date: JUR.baseElection,
    kind: 'federal',
    real: true,
    seats,
    partySeats,
    primary: pre2025 ? { ...PRIMARY_2022 } : statePre ? { ...statePre.primary } : { ...PRIMARY_2025 },
    tpp: pre2025 ? TPP_2022 : statePre ? statePre.tpp : TPP_2025,
    government: JUR.state && pack().government === 'coalition' ? 'LIB' : 'ALP',
    govType: JUR.state && pack().govType === 'minority' ? 'minority' : 'majority',
    ...(JUR.id === 'nz' ? { partners: ['ACTNZ', 'ONP'] } : {}),
    leaders: { ...state.leaders },
    pmId: state.government.pmId,
    turnout: statePre ? statePre.turnout : JUR.state ? pack().turnout : 90.7,
  };
}

/** Who holds a seat when a game begins on a date, and on what margin (for the character creator). */
export function seatAtStart(id: string, startDate: string): { holder: string; margin: number } {
  const d = SEAT_BY_ID[id];
  if (!JUR.state && startDate < FED_2025) {
    const holder = PRE_2025_HOLDERS[id] ?? d.holder;
    const n = NOTIONAL_2022[id];
    return { holder, margin: n ? 50 + (heldMargin(n, holder) ?? 0) : d.tcp[0].pct };
  }
  const pre = statePreFor(startDate);
  if (pre) {
    const n = stateNotional({ parties: Object.fromEntries(DEFAULT_PARTIES.map((p) => [p.id, p])), deals: {} } as unknown as GameState, pre)[id];
    return { holder: n.winner, margin: n.tcp[0].pct };
  }
  const holder = (JUR.state ? pack().holders?.[id] : undefined) ?? d.holder;
  const mine = d.tcp.find((t) => t.party === holder);
  return { holder, margin: mine ? mine.pct : d.tcp[0].pct };
}

/** A new game. A federal game that starts before 3 May 2025 begins in the parliament elected in 2022. */
export function newGame(cfgIn: CreatorConfig): GameState {
  let cfg = cfgIn;
  // a sitting list MP takes one of the party's list places (the generated list MP there makes way)
  const sittingRole = ['backbencher', 'frontbencher', 'leader'].includes(cfg.role);
  // a multi-member constituency: a sitting member takes one of the places their party holds there
  const el = SEAT_BY_ID[cfg.seatId]?.electorate;
  if (sittingRole && el && SEAT_BY_ID[cfg.seatId].holder !== cfg.party) {
    const place = SEATS.find((d) => d.electorate === el && d.holder === cfg.party);
    if (place) cfg = { ...cfg, seatId: place.id };
  }
  if (cfg.listOnly && sittingRole && JUR.mmp) {
    const place = SEATS.find((d) => d.list && d.holder === cfg.party);
    if (place) cfg = { ...cfg, seatId: place.id };
  }
  const startDate = cfg.startDate ?? START_DATES[cfg.settings.start];
  // a state game before its base election begins in the parliament elected four years earlier
  const pre = statePreFor(startDate);
  if (pre) {
    const saved = { baseYear: JUR.baseYear, baseElection: JUR.baseElection, baseLabel: JUR.baseLabel, govSince: JUR.govSince, upperSince: JUR.upperSince };
    Object.assign(JUR, pre.base);
    try {
      return buildGame(cfg, false, pre);
    } finally {
      Object.assign(JUR, saved);
    }
  }
  if (JUR.state || startDate >= FED_2025) return buildGame(cfg);
  const saved = { baseYear: JUR.baseYear, baseElection: JUR.baseElection, baseLabel: JUR.baseLabel, govSince: JUR.govSince, upperSince: JUR.upperSince };
  Object.assign(JUR, BASE_2022);
  try {
    return buildGame(cfg, true);
  } finally {
    Object.assign(JUR, saved);
  }
}

function buildGame(cfg: CreatorConfig, pre2025 = false, statePre?: ReturnType<typeof statePreFor>): GameState {
  const seedNum = seedFrom(cfg.settings.seed || `${cfg.first}${cfg.last}${Date.now()}`);
  const rng = new Rng(seedNum);
  const startDate = cfg.startDate ?? START_DATES[cfg.settings.start];
  const year = new Date(startDate).getFullYear();
  const parties: Record<string, Party> = Object.fromEntries(DEFAULT_PARTIES.map((p) => [p.id, structuredClone(p)]));
  for (const [id, e] of Object.entries(cfg.partyEdits ?? {})) if (parties[id]) Object.assign(parties[id], e);
  let playerParty = cfg.party;
  if (cfg.party === 'NEW' && cfg.newParty) {
    playerParty = 'NEW';
    parties.NEW = {
      id: 'NEW', name: cfg.newParty.name, short: cfg.newParty.short, color: cfg.newParty.color, bloc: 'other', founded: year, econ: cfg.newParty.econ, social: cfg.newParty.social,
      factions: [{ id: 'unaligned', name: 'Founders', econ: cfg.newParty.econ, social: cfg.newParty.social, share: 1 }], custom: true,
      ...((cfg.newParty.abbr ?? '').replace(/[^A-Za-z]/g, '').length >= 2 ? { abbr: (cfg.newParty.abbr ?? '').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3) } : {}),
      blurb: `A new party founded in ${year}.`, issues: Object.fromEntries(ISSUES.map((i) => [i.id, 0.3])),
      // bloc politics: the side the founder chose; in a one-party state a new party is in the opposition
      ...(JUR.mmp || JUR.nordic ? { mmpBloc: cfg.newParty.mmpBloc ?? (JUR.oneParty ? 'left' : cfg.newParty.econ < -1 ? 'left' : cfg.newParty.econ > 1 ? 'right' : 'none') } : {}),
    };
  }
  const state: GameState = {
    version: 1,
    seed: seedNum,
    rng: seedNum,
    date: startDate,
    week: 1,
    startDate,
    phase: 'term',
    electionDate: nextElectionAfter(startDate, 0),
    writsIssued: false,
    settings: cfg.settings,
    parties,
    seats: Object.fromEntries(SEATS.map((s) => [s.id, seatStateDefaults(s)])),
    people: {},
    player: null as unknown as GameState['player'],
    national: {
      primary: { ...PRIMARY_2025 },
      pressure: { ALP: 0, COAL: 0, GRN: 0, ONP: 0, IND: 0, OTH: 0 },
      state: {},
      pmApproval: 52,
      oppApproval: 34,
      salience: JUR.state ? { ...pack().salience } : { economy: 9, housing: 8, health: 6, welfare: 6, climate: 5, immigration: 5, crime: 4, transport: 3, defence: 3, education: 3 },
      economy: {
        ...(JUR.state ? { ...pack().economy, debt: pack().debtPct } : { unemployment: 4.2, inflation: 2.9, cashRate: 3.85, growth: 1.6, wages: 3.3, budget: -1.0 }),
        // early 2025: rates still at their peak
        ...(!JUR.state && startDate < '2025-05-01' ? ECONOMY_JAN_2025 : {}),
      },
      ownPartyBoost: 0,
    },
    polls: [],
    trend: [],
    inbox: [],
    news: [],
    log: [],
    elections: [],
    government: null as unknown as GameState['government'],
    bills: [],
    senate: structuredClone(pre2025 ? SENATE_JAN_2025 : statePre ? statePre.lc : SENATE_2025),
    chiefOfStaffId: '',
    leaders: {},
    deputies: {},
    leaderHistory: {},
    deals: {},
    idCounter: 0,
    flags: cfg.listOnly && JUR.mmp && cfg.role === 'candidate' ? { listOnly: true } : {},
  };
  if (JUR.vic) for (const p of ['ONP', 'SOC']) if (parties[p]) parties[p].contestAll = true;
  for (const st of new Set(['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT', ...STATES])) state.national.state[st] = {};
  if (JUR.state && pack().lcContinuing) state.flags.senateContinuing = JSON.stringify(pack().lcContinuing);
  if (pre2025) state.flags.senateContinuing = JSON.stringify(SENATE_CONTINUING_2022);
  if (statePre) {
    if (statePre.lcContinuing) state.flags.senateContinuing = JSON.stringify(statePre.lcContinuing);
    else delete state.flags.senateContinuing;
    // the Assembly as it stood: every district held by its notional earlier winner. Voting intention
    // is where the polls stood that summer (close to the coming result), well off the landslide
    for (const d of SEATS) state.seats[d.id].holder = statePre.holders[d.id] ?? 'ALP';
    state.electionDate = statePre.electionDate;
    state.flags.statePre = JUR.baseLabel;
    // Canada before 28 April 2025: the year runs as it really did (engine/canadaReal.ts)
    if (JUR.id === 'ca') {
      state.flags.caReal = true;
      // the polls in January 2025: the Conservatives twenty points ahead
      Object.assign(state.national.primary, CA_TRACK_2025[0][1]);
    }
  }
  // seats that changed hands after the base election (or, before the 2025 election, the holders going in)
  if (!statePre) for (const [id, h] of Object.entries((pre2025 ? PRE_2025_HOLDERS : JUR.state ? pack().holders : undefined) ?? {})) if (state.seats[id]) state.seats[id].holder = h;
  // before the 2025 election: the polls as they stood that summer, drawn toward the real result
  if (pre2025 && !cfg.startVote) {
    state.flags.track2025 = true;
    const v = track2025(startDate);
    const tot = Object.values(v).reduce((a, b) => a + b, 0);
    for (const k of Object.keys(v) as (keyof typeof v)[]) state.national.primary[k] = (v[k] / tot) * 100;
  }
  if (cfg.startVote) {
    const v = cfg.startVote;
    const rest = Math.max(5, 100 - v.ALP - v.COAL - v.GRN - v.ONP);
    const p = state.national.primary;
    p.ALP = v.ALP;
    p.COAL = v.COAL;
    p.GRN = v.GRN;
    p.ONP = v.ONP;
    p.IND = (rest * 7.27) / 15.02;
    p.OTH = (rest * 7.75) / 15.02;
    const t = Object.values(p).reduce((a, b) => a + b, 0);
    for (const k of Object.keys(p) as (keyof typeof p)[]) p[k] = (p[k] / t) * 100;
    state.flags.startVote = JSON.stringify(p);
  }
  for (const [id, v] of Object.entries(cfg.seatSwings ?? {})) {
    const seat = state.seats[id];
    if (seat && v) seat.localSwing[seat.holder] = v;
  }

  // ---- AI members for every seat --------------------------------------------
  for (const d of SEATS) {
    const s = state.seats[d.id];
    const age = [32, 70] as const;
    const m = generatePerson(state, rng, { party: s.holder, state: d.state, minAge: age[0], maxAge: age[1], year, quality: rng.range(4, 8) });
    m.seatId = d.id;
    const by = JUR.baseYear;
    m.firstElected = Math.max(1990, by - rng.int(0, 5) * JUR.termYears);
    if (rng.chance(0.18)) m.firstElected = by;
    const byElection = (d as { byElection?: string }).byElection;
    if (byElection) m.firstElected = +byElection.slice(0, 4);
    // Canada: the real member for the riding (as the House or the legislature lists them)
    const real = statePre && JUR.id === 'ca' ? CA_PRE[d.id]?.m ?? undefined : (d as { member?: string }).member;
    if ((JUR.canada || JUR.nordic) && real) nameAs(m, real, rng);
    // list PR: the member's place on their party's list in the constituency
    if (JUR.listPR) m.listRank = (d as { listRank?: number }).listRank ?? 1;
    s.memberId = m.id;
    s.firstTermHolder = m.firstElected >= by;
    if (d.list) addHistory(m, JUR.baseElection, `Elected as a ${parties[s.holder]?.name ?? s.holder} list MP at the ${JUR.baseLabel}`);
    else if (byElection) addHistory(m, byElection, `Elected Member for ${d.name} at a by-election`);
    else if (m.firstElected < by) addHistory(m, `${m.firstElected}-${JUR.baseElection.slice(5, 7)}-01`, `Elected Member for ${d.name}`);
    else addHistory(m, JUR.baseElection, `Elected Member for ${d.name} at the ${JUR.baseLabel}`);
  }

  // ---- party leaders ---------------------------------------------------------
  const mpsOf = (party: string | string[]) => {
    const ps = Array.isArray(party) ? party : [party];
    return SEATS.filter((d) => ps.includes(state.seats[d.id].holder)).map((d) => state.people[state.seats[d.id].memberId]);
  };
  const best = (list: Person[]) => list.slice().sort((a, b) => b.quality + (b.skills.charisma ?? 0) * 0.3 - (a.quality + (a.skills.charisma ?? 0) * 0.3))[0];
  const setLeader = (party: string, p: Person, office: string) => {
    state.leaders[party] = p.id;
    p.office = office;
    const from = JUR.nsw ? '2023-04-21' : JUR.vic ? '2023-09-27' : JUR.qld ? '2024-10-28' : JUR.state ? pack().leaderSince ?? JUR.govSince : pre2025 ? '2022-05-30' : '2025-05-31';
    state.leaderHistory[party] = [{ personId: p.id, from }];
    addHistory(p, from, `Became leader of the ${parties[party]?.name ?? party}`);
  };
  const ensureSenatorLeader = (party: string, office: string, st: string) => {
    const p = generatePerson(state, rng, { party, state: st, year, minAge: 38, maxAge: 66, quality: rng.range(5, 8) });
    p.office = office;
    addHistory(p, JUR.upperSince[1], JUR.state ? 'Elected to the Legislative Council' : `Senator for ${st}`);
    return p;
  };
  // Canada: the real leaders, by name (a leader without a seat leads from outside the House)
  const caLead = JUR.canada || JUR.nordic ? (statePre && JUR.id === 'ca' ? CA_LEADERS_JAN2025 : pack().leaders ?? {}) : undefined;
  const caLeader = (party: string, fallback: () => Person) => {
    const name = caLead?.[party];
    if (!name) return fallback();
    const found = Object.values(state.people).find((p) => p.seatId && p.party === party && fullName(p) === name);
    if (found) return found;
    const anyone = Object.values(state.people).find((p) => p.seatId && fullName(p) === name);
    if (anyone) return anyone;
    const p = generatePerson(state, rng, { party, state: JUR.code, year, minAge: 40, maxAge: 66, quality: rng.range(6, 8) });
    nameAs(p, name, rng);
    return p;
  };
  const alpMps = mpsOf('ALP');
  const coalMps = mpsOf(['LIB', 'LNP', 'CLP']);
  // a state that starts with a Coalition government (Queensland: the LNP since October 2024)
  const coalGov = JUR.state && pack().government === 'coalition';
  const nordicPartners: string[] = JUR.nordic ? ((pack() as unknown as { partners?: string[] }).partners ?? []) : [];
  const govMps = coalGov ? (JUR.mmp ? [...coalMps, ...mpsOf(['ACTNZ', 'ONP'])] : [...coalMps, ...mpsOf(nordicPartners)]) : [...alpMps, ...mpsOf(nordicPartners)];
  const oppMps = coalGov ? alpMps : coalMps;
  const safe = alpMps.filter((p) => SEAT_BY_ID[p.seatId!].tppAlp > 58);
  // the Prime Minister leads the largest governing party (a coalition partner's MPs serve under them)
  const pm = caLeader(coalGov ? 'LIB' : 'ALP', () => best(coalGov ? coalMps : safe.length ? safe : alpMps));
  pm.quality = Math.max(pm.quality, 7);
  setLeader(coalGov ? 'LIB' : 'ALP', pm, 'Prime Minister');
  const opp = caLeader(coalGov ? 'ALP' : 'LIB', () => best(oppMps));
  opp.quality = Math.max(opp.quality, 6);
  setLeader(coalGov ? 'ALP' : 'LIB', opp, 'Leader of the Opposition');
  if (coalGov && pm.party !== 'LIB') state.leaders[pm.party] = pm.id;
  if (!coalGov && opp.party !== 'LIB') state.leaders[opp.party] = opp.id;
  const natMps = mpsOf('NAT');
  if (natMps.length) setLeader('NAT', best(natMps), 'Leader of The Nationals');
  if (JUR.canada || JUR.nordic) {
    // the other parties' leaders: their member who leads, or the leader outside the House
    for (const party of pack().inPlay) {
      if (party === 'ALP' || party === 'LIB' || party === 'IND' || !state.parties[party]) continue;
      const mps = mpsOf(party);
      if (!caLead?.[party] && !mps.length) continue;
      const p = caLeader(party, () => best(mps));
      setLeader(party, p, `Leader of the ${state.parties[party]?.name ?? party}`);
    }
  } else if (JUR.state) {
    // the Greens' parliamentary leader sits in the Assembly; One Nation leads from the Council
    // (Queensland has no Council: its One Nation leader is the party's state leader, outside Parliament)
    const home = JUR.vic ? 'NVR' : JUR.code;
    const outsider = (party: string, office: string) => {
      if (!JUR.unicameral) return ensureSenatorLeader(party, office, home);
      const p = generatePerson(state, rng, { party, state: home, year, minAge: 38, maxAge: 66, quality: rng.range(5, 8) });
      p.office = office;
      return p;
    };
    if (JUR.mmp) {
      // New Zealand: every party in the House leads from its own MPs; the Greens and Te Pāti Māori
      // have co-leaders (the game names the senior one); parties outside Parliament lead from outside
      const OFFICE: Record<string, string> = { GRN: 'Green Party Co-leader', ONP: 'Leader of New Zealand First', ACTNZ: 'Leader of ACT', TPM: 'Te Pāti Māori Co-leader', TOPNZ: 'Leader of The Opportunity Party', NZL: 'Leader of NZ Loyal' };
      for (const [party, office] of Object.entries(OFFICE)) {
        const mps = mpsOf(party);
        setLeader(party, mps.length ? best(mps) : outsider(party, office), office);
      }
    }
    const grnMps = mpsOf('GRN');
    const grnLeader = JUR.mmp ? state.people[state.leaders.GRN] : grnMps.length ? best(grnMps) : outsider('GRN', 'Greens MLC');
    if (!JUR.mmp) {
      setLeader('GRN', grnLeader, JUR.vic ? 'Leader of the Victorian Greens' : JUR.qld ? 'Leader of the Queensland Greens' : JUR.nsw ? 'Leader of The Greens NSW' : `Leader of the ${pack().branch.GRN?.name ?? 'Greens'}`);
      const onpLeader = outsider('ONP', JUR.unicameral ? `One Nation ${JUR.short} state leader` : `One Nation ${JUR.short} leader in the Legislative Council`);
      setLeader('ONP', onpLeader, 'Party leader');
    }
    if (JUR.qld) {
      // Robbie Katter leads Katter's Australian Party from Traeger
      const kap = state.people[state.seats.traeger?.memberId ?? ''];
      if (kap) {
        state.leaders.KAP = kap.id;
        kap.office = "Leader of Katter's Australian Party";
      }
    }
  } else {
    const grnLeader = ensureSenatorLeader('GRN', 'Leader of the Australian Greens', 'VIC');
    setLeader('GRN', grnLeader, 'Leader of the Australian Greens');
    const onpLeader = ensureSenatorLeader('ONP', "Leader of Pauline Hanson's One Nation", 'QLD');
    setLeader('ONP', onpLeader, 'Party leader');
    const lnpLeader = best(mpsOf('LNP'));
    state.leaders.LNP = opp.party === 'LNP' ? opp.id : lnpLeader.id;
    const kapMember = state.people[state.seats.kennedy.memberId];
    state.leaders.KAP = kapMember.id;
    kapMember.office = "Leader of Katter's Australian Party";
    state.leaders.CA = state.people[state.seats.mayo.memberId].id;
    state.leaders.CLP = ensureSenatorLeader('CLP', 'CLP Senator for the NT', 'NT').id;
  }
  // deputies
  const deputy = (party: string | string[], exclude: string) => best(mpsOf(party).filter((p) => p.id !== exclude));
  const partyDeputy = deputy(coalGov ? ['LIB', 'LNP', 'CLP'] : 'ALP', pm.id);
  // New Zealand's coalition: the Deputy Prime Minister is the leader of a partner party (ACT's, from 2025)
  const partnerLeader = JUR.mmp ? state.people[state.leaders[coalGov ? 'ACTNZ' : 'GRN']] : nordicPartners.length ? state.people[state.leaders[nordicPartners[0]]] : undefined;
  const dpm = partnerLeader ?? partyDeputy;
  dpm.office = 'Deputy Prime Minister';
  if (partnerLeader) partyDeputy.office = `Deputy Leader of the ${state.parties[pm.party]?.short ?? 'Government'} Party`;
  state.deputies[coalGov ? 'LIB' : 'ALP'] = partyDeputy.id;
  // an opposition with no members (Cambodia's, struck off the last ballot) has its deputy outside the House
  const dop = deputy(coalGov ? 'ALP' : ['LIB', 'LNP', 'CLP'], opp.id) ?? generatePerson(state, rng, { party: coalGov ? 'ALP' : 'LIB', state: JUR.code, year, minAge: 40, maxAge: 66, quality: rng.range(5, 7) });
  dop.office = 'Deputy Leader of the Opposition';
  state.deputies[coalGov ? 'ALP' : 'LIB'] = dop.id;

  // ---- ministry and shadow ministry ------------------------------------------
  const assign = (pool: Person[], prefix: string) => {
    const used = new Set<string>();
    const list: { role: string; personId: string }[] = [];
    for (const port of PORTFOLIOS) {
      const cands = pool.filter((p) => !used.has(p.id) && !p.office).sort((a, b) => b.quality - a.quality + rng.normal(0, 1.2));
      const pick = port === 'Treasury' && dpm.party === pool[0]?.party && !used.has(dpm.id) && prefix === 'Minister' ? dpm : cands[0];
      if (!pick) continue;
      used.add(pick.id);
      pick.portfolio = port;
      pick.office = pick.office ?? (prefix === 'Minister' ? (port === 'Treasury' ? 'Treasurer' : port === 'Attorney-General' ? 'Attorney-General' : `Minister for ${port}`) : port === 'Treasury' ? 'Shadow Treasurer' : `Shadow Minister for ${port}`);
      addHistory(pick, JUR.govSince, `Appointed ${pick.office}`);
      list.push({ role: port, personId: pick.id });
    }
    return list;
  };
  const ministry = assign(govMps.filter((p) => p.id !== pm.id), 'Minister');
  const shadow = assign((coalGov ? alpMps : [...mpsOf(['LIB', 'LNP', 'NAT', 'CLP'])]).filter((p) => p.id !== opp.id), 'Shadow');
  // a minority government at the start (Tasmania's Liberals, the ACT's Labor–Greens arrangement):
  // the crossbenchers who give it confidence and supply
  const govSeats = SEATS.filter((d) => (coalGov ? isCoalition(state.seats[d.id].holder) : state.seats[d.id].holder === 'ALP')).length;
  // MMP: the governing bloc is a coalition (National, ACT and New Zealand First since 2023)
  const partners = (JUR.mmp ? (coalGov ? ['ACTNZ', 'ONP'] : ['GRN']) : nordicPartners).filter((p) => SEATS.some((d) => state.seats[d.id].holder === p));
  const blocSeats = govSeats + SEATS.filter((d) => partners.includes(state.seats[d.id].holder)).length;
  const minority = JUR.mmp || JUR.nordic ? blocSeats < Math.floor(SEATS.length / 2) + 1 : JUR.state && (pack().govType === 'minority' || govSeats < Math.floor(SEATS.length / 2) + 1);
  const confidence: string[] = [];
  if (minority && JUR.nordic) {
    // the support parties' MPs give the minority government confidence and budgets
    const sup = (pack() as unknown as { support?: string[] }).support ?? [];
    confidence.push(...mpsOf(sup).map((p) => p.id));
  } else if (minority && !JUR.mmp) {
    // Labor governs with the Greens' support; a Liberal minority with enough of the crossbench
    const need = Math.floor(SEATS.length / 2) + 1 - govSeats;
    const pool = coalGov ? mpsOf(['IND', 'SFF', 'JLN']) : mpsOf('GRN');
    confidence.push(...pool.slice(0, coalGov ? need : pool.length).map((p) => p.id));
  }

  state.government = {
    party: coalGov ? 'LIB' : 'ALP',
    bloc: coalGov ? 'coalition' : 'labor',
    type: minority ? 'minority' : 'majority',
    pmId: pm.id,
    deputyId: dpm.id,
    oppLeaderId: opp.id,
    oppDeputyId: dop.id,
    ministry,
    shadow,
    confidence,
    since: JUR.govSince,
    ...(partners.length ? { partners } : {}),
  };

  // ---- the Speaker: a senior government backbencher in the chair
  electSpeaker(state, 'when the Parliament first met');

  // New Zealand's coalition: the partners hold ministries in proportion to their seats
  if (JUR.mmp || (JUR.nordic && partners.length)) allocateCoalition(state);

  // ---- candidates for the next election ---------------------------------------
  for (const d of SEATS) {
    const s = state.seats[d.id];
    const holder = s.holder;
    if (d.list) {
      s.candidates = {};
      continue;
    }
    s.candidates[holder] = s.memberId;
    const want: string[] = [];
    // the new parliaments start from who actually stood in each seat (the Greens and even Labor
    // left some Territory and Tasmanian contests alone)
    const ranOnly = JUR.state && !JUR.nsw && !JUR.vic && !JUR.qld;
    if (holder !== 'ALP' && (!ranOnly || (d.primaries.ALP ?? 0) > 0)) want.push('ALP');
    const coal = Object.keys(d.primaries).filter(isCoalition);
    for (const c of coal) if (c !== holder && d.primaries[c] > 3) want.push(c);
    if (!coal.length && !isCoalition(holder) && !ranOnly) want.push(d.state === 'QLD' ? 'LNP' : d.state === 'NT' ? 'CLP' : 'LIB');
    if (holder !== 'GRN' && (!ranOnly || (d.primaries.GRN ?? 0) > 0)) want.push('GRN');
    if ((d.primaries.ONP ?? 0) > 0.5 && holder !== 'ONP') want.push('ONP');
    // New Zealand: the electorate results lump scattered independents together; only a real showing is a candidate
    if ((d.primaries.IND ?? 0) > (JUR.mmp ? 6 : 0) && holder !== 'IND') want.push('IND');
    for (const p of Object.keys(d.primaries)) if (!want.includes(p) && p !== holder && p !== 'OTH' && !s.candidates[p] && !(p === 'IND' && JUR.mmp)) want.push(p);
    // the minor parties that stand in some seats (Canada's and America's fringe)
    for (const [p, party] of Object.entries(parties)) if (standsIn(party, d.id) && !want.includes(p) && p !== holder) want.push(p);
    // Victoria 2026: One Nation and the Socialists stand in every district
    if (JUR.vic) for (const p of ['ONP', 'SOC']) if (parties[p] && !want.includes(p) && p !== holder) want.push(p);
    // list PR: every party standing in the constituency puts a full list, one candidate per place
    if (JUR.listPR) want.splice(0, want.length, ...Object.keys(d.primaries).filter((p) => p !== 'OTH' && p !== holder && parties[p] && (!parties[p].states || parties[p].states!.includes(d.state))));
    for (const p of want) {
      const minor = MINOR_PARTIES.includes(p);
      const q = p === 'IND' ? ((d.primaries.IND ?? 0) > 8 ? rng.range(5, 8) : rng.range(3, 6)) : minor ? rng.range(2, 5) : rng.range(3, 7);
      const c = generatePerson(state, rng, { party: p === 'IND' ? 'IND' : p, kind: 'candidate', state: d.state, year, minAge: 26, maxAge: 66, quality: q });
      c.seatId = d.id;
      addHistory(c, addDays(startDate, -rng.int(10, 300)), `Preselected as ${parties[p]?.short ?? p} candidate for ${d.name}`);
      s.candidates[p] = c.id;
    }
    // 2025 runners-up keep a name in the record
  }
  // retirements announced for the next election
  for (const d of SEATS) {
    const m = state.people[state.seats[d.id].memberId];
    // party leaders lead their parties into the election (a retiring leader would have handed over already)
    if (Object.values(state.leaders).includes(m.id)) continue;
    if (+FIRST_ELECTION.slice(0, 4) - m.born > 66 && rng.chance(0.45)) {
      m.retiringAtElection = true;
      state.seats[d.id].retiring = true;
    }
  }

  // ---- other characters --------------------------------------------------------
  for (const o of OUTLETS) {
    const j = generatePerson(state, rng, { kind: 'journalist', year, minAge: 28, maxAge: 64, occupation: 'Journalist' });
    j.outlet = o.name;
    j.office = `Political editor, ${o.name}`;
  }
  for (const u of UNIONS) {
    const p = generatePerson(state, rng, { kind: 'unionist', year, minAge: 35, maxAge: 64, occupation: 'Union official' });
    p.org = u;
    p.office = `National Secretary, ${u}`;
  }
  for (const l of LOBBIES) {
    const p = generatePerson(state, rng, { kind: 'lobbyist', year, minAge: 35, maxAge: 66, occupation: 'Chief executive' });
    p.org = l;
    p.office = `Chief Executive, ${l}`;
  }
  for (let i = 0; i < 5; i++) {
    const p = generatePerson(state, rng, { kind: 'donor', year, minAge: 45, maxAge: 78, occupation: rng.pick(['Property developer', 'Mining investor', 'Tech founder', 'Retail magnate', 'Philanthropist']) });
    p.office = p.occupation;
  }

  // a dominant-party state: who is on the ballot paper shapes the count the calibration reproduces
  if (JUR.oneParty) regimeOf(state);
  calibrate(state);
  // where the polls stand as the game opens, when the last election is years back (Finland, December 2026)
  const nowPolls = (pack() as unknown as { now?: Record<string, number> }).now;
  if (JUR.nordic && nowPolls && !statePre) Object.assign(state.national.primary, nowPolls);

  // ---- the player -----------------------------------------------------------------
  const ideo = ideologyOf(cfg.beliefs);
  const pp: Person = {
    id: newId(state),
    first: cfg.first,
    last: cfg.last,
    gender: cfg.gender,
    born: year - cfg.age,
    bornDay: '1 January',
    birthplace: `${SEAT_BY_ID[cfg.seatId]?.region ?? cfg.state}, ${cfg.state}`,
    heritage: cfg.heritage,
    religion: cfg.religion,
    party: playerParty,
    faction: cfg.faction,
    kind: 'politician',
    seatId: cfg.seatId,
    occupation: 'Politician',
    education: '',
    skills: { ...cfg.skills },
    beliefs: cfg.beliefs,
    avatar: cfg.avatar,
    history: [],
    controversies: [],
    languages: ['English (native)'],
    warmth: 100,
    ambition: cfg.values.ambition,
    alive: true,
    retired: false,
    isPlayer: true,
    quality: 6,
  };
  state.people[pp.id] = pp;
  const stats: Stats = { popularity: 20, localPopularity: 20, ruralPopularity: 10, recognition: 8, integrity: 60, discipline: 40, partyLoyalty: 50, experience: 0 };
  let money = 20000;
  const traits: string[] = [];
  const bgTitles: string[] = [];
  for (const id of cfg.backgrounds) {
    const b = backgroundsFor(JUR.id).find((x) => x.id === id);
    if (!b) continue;
    bgTitles.push(b.title);
    for (const [k, v] of Object.entries(b.stats ?? {})) stats[k as keyof Stats] += v as number;
    if (b.partyBonus && b.partyBonus.parties.includes(playerParty)) for (const [k, v] of Object.entries(b.partyBonus.stats)) stats[k as keyof Stats] += v as number;
    money += b.money ?? 0;
    pp.languages.push(...(b.languages ?? []));
    traits.push(...(b.traits ?? []), ...(b.flags ?? []));
  }
  pp.occupation = bgTitles[0] ?? 'Community advocate';
  pp.education = cfg.backgrounds.includes('sandstone') ? (JUR.id === 'nz' ? 'Bachelor of Laws, University of Auckland' : 'Bachelor of Laws, University of Sydney') : cfg.backgrounds.includes('gp') ? (JUR.id === 'nz' ? 'Bachelor of Medicine and Bachelor of Surgery, University of Otago' : 'Bachelor of Medicine, University of Queensland') : '';
  state.player = {
    personId: pp.id,
    money,
    energy: 100,
    hours: 40,
    pc: 10,
    stats,
    skills: { ...cfg.skills },
    values: cfg.values,
    backgrounds: cfg.backgrounds,
    traits,
    role: cfg.role,
    scandalRisk: 5 + cfg.skills.darkArts * 1.5 + (cfg.values.spin - 5),
    volunteers: 20 + (traits.includes('volunteerArmy') ? 60 : 0),
    promises: [],
    skillXp: {},
    ideologyLabel: ideologyLabel(ideo, playerParty),
    econ: ideo.econ,
    social: ideo.social,
    env: ideo.env,
    centralism: ideo.central,
  };
  pp.quality = Math.round((cfg.skills.charisma + cfg.skills.oration + cfg.skills.debate + cfg.skills.networking) / 4 + 2);

  // list PR: a new candidate takes a place on their party's list that no sitting member of theirs holds
  // a leader whose party holds no seat here (a party outside parliament, or one just founded) leads it
  // as a candidate: nobody's seat is taken over
  const heldHere = JUR.listPR && SEAT_BY_ID[cfg.seatId]?.electorate ? SEATS.some((d) => d.electorate === SEAT_BY_ID[cfg.seatId].electorate && state.seats[d.id].holder === playerParty) : state.seats[cfg.seatId].holder === playerParty;
  const outsideLeader = cfg.role === 'leader' && !heldHere && !(cfg.listOnly && JUR.mmp);
  if (JUR.listPR && (cfg.role === 'candidate' || outsideLeader)) {
    const e = SEAT_BY_ID[cfg.seatId]?.electorate;
    const free = SEATS.filter((d) => d.electorate === e && state.seats[d.id].holder !== playerParty);
    if (state.seats[cfg.seatId].holder === playerParty && free.length) {
      cfg = { ...cfg, seatId: free[free.length - 1].id };
      pp.seatId = cfg.seatId;
    }
  }
  // apply the starting role
  const seat = state.seats[cfg.seatId];
  const seatName = SEAT_BY_ID[cfg.seatId].name;
  const holderPerson = state.people[seat.memberId];
  const replaceMember = () => {
    // the generated member is replaced by the player
    holderPerson.alive = true;
    holderPerson.retired = true;
    holderPerson.seatId = undefined;
    const office = holderPerson.office;
    const port = holderPerson.portfolio;
    holderPerson.office = undefined;
    holderPerson.portfolio = undefined;
    delete state.people[holderPerson.id];
    seat.memberId = pp.id;
    seat.candidates[playerParty] = pp.id;
    seat.retiring = false;
    // inherit any role the generated member held
    for (const list of [state.government.ministry, state.government.shadow]) for (const m of list) if (m.personId === holderPerson.id) m.personId = pp.id;
    for (const k of Object.keys(state.leaders)) if (state.leaders[k] === holderPerson.id) state.leaders[k] = pp.id;
    for (const k of Object.keys(state.deputies)) if (state.deputies[k] === holderPerson.id) state.deputies[k] = pp.id;
    if (state.government.pmId === holderPerson.id) state.government.pmId = pp.id;
    if (state.government.oppLeaderId === holderPerson.id) state.government.oppLeaderId = pp.id;
    if (state.government.deputyId === holderPerson.id) state.government.deputyId = pp.id;
    if (state.government.oppDeputyId === holderPerson.id) state.government.oppDeputyId = pp.id;
    for (const h of Object.values(state.leaderHistory)) for (const e of h) if (e.personId === holderPerson.id) e.personId = pp.id;
    // the player does not inherit the Speaker's chair: the House elects another
    if (state.speakerId === holderPerson.id) state.speakerId = undefined;
    pp.office = office === 'Speaker of the House' ? undefined : office;
    pp.portfolio = port;
    pp.firstElected = holderPerson.firstElected;
    addHistory(pp, pp.firstElected && pp.firstElected < JUR.baseYear ? `${pp.firstElected}-${JUR.baseElection.slice(5)}` : JUR.baseElection, cfg.seatId.startsWith('list-') ? `Elected as a ${parties[playerParty]?.short ?? ''} list MP` : `Elected Member for ${seatName}`);
    stats.experience += 15;
    state.elections; // baseline built below uses memberId
  };
  if (cfg.role === 'member' || cfg.role === 'senator') {
    addHistory(pp, startDate, `Joined the ${parties[playerParty]?.name ?? 'party'}`);
  } else if (cfg.role === 'candidate' && cfg.listOnly && JUR.mmp) {
    // a list-only candidate: no electorate of their own, a place on the party list instead
    addHistory(pp, startDate, `Selected as a ${parties[playerParty]?.short ?? ''} list candidate`);
  } else if (cfg.role === 'candidate' || outsideLeader) {
    const existing = seat.candidates[playerParty];
    if (existing && existing !== seat.memberId) delete state.people[existing];
    if (seat.holder === playerParty && seat.memberId !== pp.id) {
      holderPerson.retiringAtElection = true;
      seat.retiring = true;
    }
    seat.candidates[playerParty] = pp.id;
    addHistory(pp, startDate, `Preselected as ${parties[playerParty]?.short ?? 'the'} candidate for ${seatName}`);
  } else {
    replaceMember();
    if (cfg.role === 'frontbencher') {
      const port = cfg.portfolio ?? 'Housing';
      const govt = state.government.bloc === 'labor' ? playerParty === 'ALP' : isCoalition(playerParty);
      const list = govt ? state.government.ministry : state.government.shadow;
      const slot = list.find((m) => m.role === port);
      const office = govt ? (port === 'Treasury' ? 'Treasurer' : `Minister for ${port}`) : isCoalition(playerParty) || playerParty === 'ALP' ? (port === 'Treasury' ? 'Shadow Treasurer' : `Shadow Minister for ${port}`) : `${parties[playerParty]?.short} spokesperson for ${port}`;
      if (slot && (govt || isCoalition(playerParty) || playerParty === 'ALP')) {
        const prev = state.people[slot.personId];
        if (prev && prev.id !== pp.id) {
          prev.office = undefined;
          prev.portfolio = undefined;
        }
        slot.personId = pp.id;
      }
      if (!pp.office || !['Prime Minister', 'Leader of the Opposition'].includes(pp.office)) {
        pp.office = office;
        pp.portfolio = port;
      }
      addHistory(pp, startDate, `Appointed ${office}`);
      stats.experience += 10;
    }
  }
  {
    if (cfg.role === 'leader') {
      const leaderKey = playerParty === 'LNP' ? 'LIB' : playerParty;
      const prev = state.leaders[leaderKey];
      if (prev && prev !== pp.id) {
        const pl = state.people[prev];
        if (pl) {
          pl.office = undefined;
          addHistory(pl, startDate, `Replaced as party leader by ${fullName(pp)}`);
        }
      }
      state.leaders[leaderKey] = pp.id;
      if (playerParty === 'LNP') state.leaders.LNP = pp.id;
      state.leaderHistory[leaderKey] = [...(state.leaderHistory[leaderKey] ?? []).map((e) => ({ ...e, to: e.to ?? startDate })), { personId: pp.id, from: startDate }];
      const govLead = state.government.bloc === 'labor' ? playerParty === 'ALP' : playerParty === 'LIB' || playerParty === 'LNP';
      if (govLead) {
        state.government.pmId = pp.id;
        pp.office = 'Prime Minister';
        addHistory(pp, startDate, 'Sworn in as Prime Minister');
      } else if (playerParty === 'ALP' || playerParty === 'LIB' || playerParty === 'LNP') {
        state.government.oppLeaderId = pp.id;
        pp.office = 'Leader of the Opposition';
      } else if (JUR.mmp && state.government.partners?.includes(playerParty) && playerParty === state.government.partners[0]) {
        // New Zealand: the senior coalition partner's leader is Deputy Prime Minister
        const was = state.people[state.government.deputyId];
        if (was && was.id !== pp.id && was.office === 'Deputy Prime Minister') was.office = undefined;
        state.government.deputyId = pp.id;
        pp.office = 'Deputy Prime Minister';
      } else pp.office = `Leader of ${parties[playerParty]?.name}`;
      pp.portfolio = undefined;
      addHistory(pp, startDate, `Became leader of the ${parties[playerParty]?.name}`);
      stats.experience += 25;
      stats.recognition += 40;
      state.player.pc += 10;
    }
  }
  if (playerParty === 'NEW') {
    seat.candidates.NEW = pp.id;
    addHistory(pp, startDate, `Founded ${parties.NEW.name}`);
  }
  stats.recognition = Math.max(0, stats.recognition);
  seat.playerPop = playerPersonalVote(state);

  // ---- 2025 baseline record and opening polls ------------------------------------
  state.elections.push(baseline2025(state, pre2025, statePre));

  // Chief of staff
  const cos = generatePerson(state, rng, { kind: 'staffer', party: playerParty === 'NEW' || playerParty === 'IND' ? '' : playerParty, year, minAge: 29, maxAge: 55, occupation: 'Chief of Staff', quality: rng.range(6, 9) });
  cos.office = `Chief of Staff to ${fullName(pp)}`;
  cos.warmth = 60;
  state.chiefOfStaffId = cos.id;
  ensurePartyOrg(state, rng);
  if (JUR.id === 'usst') usstSetup(state, rng);
  else if (JUR.presidential) usSetup(state, rng);
  ensureSenators(state, rng);
  if (cfg.role === 'senator') {
    // the player takes the place of one of their party's senators for their home state
    const set = playerParty === 'LNP' ? ['LIB', 'NAT', 'LNP'] : playerParty === 'CLP' ? ['CLP'] : [playerParty];
    const pool = Object.values(state.people).filter((p) => p.senate && p.senate.state === cfg.state && set.includes(p.party));
    const take = pool.find((p) => p.senate!.cls === 'continuing') ?? pool[0];
    if (take) {
      pp.senate = { ...take.senate! };
      pp.firstElected = take.firstElected;
      delete state.people[take.id];
      addHistory(pp, pp.senate.since ?? JUR.upperSince[0], JUR.state ? 'Elected to the Legislative Council' : `Elected as a Senator for ${STATE_NAMES[cfg.state] ?? cfg.state}`);
      state.player.stats.experience += 15;
      state.player.role = 'backbencher';
      syncSenate(state);
    }
  }
  // Victoria, January 2025: Prahran and Werribee are vacant, with by-elections on 8 February
  if (JUR.vic && startDate < '2025-02-01') {
    const causes: Record<string, string> = {
      prahran: 'The Greens member for Prahran resigned in November 2024.',
      werribee: 'The Labor member for Werribee, the former Treasurer, resigned from Parliament in January 2025.',
    };
    for (const [id, cause] of Object.entries(causes)) {
      if (state.seats[id] && state.people[state.player.personId].seatId !== id) callByElection(state, rng, id, cause, { pollDate: '2025-02-08' });
    }
  }
  // the player's own new party is polled from day one, with a how-to-vote card of its own
  if (state.parties.NEW) {
    const np = state.parties.NEW;
    np.direction = DIRECTIONS.reduce((b, d) => (Math.abs(d.econ - np.econ) + Math.abs(d.social - np.social) < Math.abs(b.econ - np.econ) + Math.abs(b.social - np.social) ? d : b)).id;
    ensurePartyPlatform(state, 'NEW');
    startPolling(state, 'NEW', 1.2, { OTH: 0.6, IND: 0.3, ALP: 0.15, COAL: 0.15 });
  }
  state.rng = rng.s;
  trackOffices(state);
  syncFactionShares(state);
  if (!state.speakerId) electSpeaker(state, 'when the Parliament first met');
  // list PR: the lists as the parties nominated them (the sitting members in their real order, the new
  // candidates behind them; the player behind their party's sitting members)
  if (JUR.listPR) {
    const me = state.people[state.player.personId];
    if (me && cfg.role === 'candidate') {
      const e = SEAT_BY_ID[me.seatId ?? '']?.electorate;
      me.listRank = SEATS.filter((d) => d.electorate === e && state.seats[d.id].holder === playerParty).length + 0.5;
    }
    rankLists(state, undefined, true);
  }
  // the Nordic local councils, as last elected
  if (JUR.nordic) localOf(state);
  if (JUR.electedPresident) presidentOf(state);
  return state;
}

/** Personal vote (in primary points) the player brings to their electorate. */
export function playerPersonalVote(state: GameState) {
  const st = state.player.stats;
  const sk = state.player.skills;
  const seat = SEAT_BY_ID[state.people[state.player.personId].seatId ?? ''];
  let v = (st.localPopularity - 20) * 0.08 + (st.popularity - 20) * 0.03 + (sk.charisma - 4) * 0.25 + (st.recognition - 10) * 0.015;
  if (seat && seat.cls === 'rural') v += (st.ruralPopularity - 10) * 0.05;
  if (seat && state.player.traits.includes('mining') && seat.demo.mining > 4) v += 1.5;
  if (seat && state.player.traits.includes('multicultural') && seat.demo.bornOverseas > 30) v += 1;
  return Math.max(-4, Math.min(12, v));
}

export const COALITION_PARTIES = COALITION;
