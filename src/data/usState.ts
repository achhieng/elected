// The US State scenario: one American state's legislature and governor. The districts are the real
// ones (the Census Bureau's 2022 lower-chamber lines), built by scripts/geo/us/st/build_real.py with
// each chamber's real size and the parties' real strength in January 2025, and with the crowded
// cities enlarged in insets; this module turns
// them into the game's seats and map for whichever state is being played, and fills in that
// state's parliament: the names of its chambers, its election dates and its budget.
import raw from './usStateSeats.json';
import geoRaw from './usStateGeo.json';
import insetRaw from './usStateInsets.json';
import usSeats from './usSeats.json';
import { JURISDICTIONS, FIRST_STATE_ELECTION, type Jurisdiction } from '../engine/jur';
import { US_STATE, US_STATE_NAMES, US_PACK } from './us';
import { USST_CATALOGUE, USST_CATEGORIES, USST_TEMPLATES, USST_AGENDA_TITLE } from './usStateCatalogue';
import { L } from './smallStates';
import type { SeatData } from '../engine/types';
import type { GeoData } from './geo';
import type { StartingLaw } from './australia';

export interface LegisRow {
  lower: string;
  upper: string;
  word: string;
  n: number;
  /** the senate: total, Democrats, Republicans, others */
  up: [number, number, number, number];
  /** the lower house's term (years) and its next election year */
  term: number;
  next: number;
  /** each seat: lean (points, + Democratic), holder (D/R/I), its congressional district, enrolment, and its
   *  district's real name ("House District 12", "7th Bristol District", "Legislative District 3, Seat 2") */
  rows: [number, 'D' | 'R' | 'I', string, number, string?][];
}
export const US_LEGIS = raw as unknown as Record<string, LegisRow>;
const GEO_RAW = geoRaw as unknown as Record<string, { w: number; h: number; outline: string; seats: [string, [number, number]][] }>;
/** the crowded cities, enlarged: each panel's place, and each seat's shape and label inside it (by seat number, from 0) */
const INSET_RAW = insetRaw as unknown as Record<string, { panels: { id: string; name: string; frame: [number, number, number, number]; rect: [number, number, number, number]; seats: number[] }[]; seats: Record<string, Record<string, [string, [number, number]]>> }>;
const FED = Object.fromEntries((usSeats as unknown as SeatData[]).map((d) => [d.id, d]));
const HOLDER = { D: 'ALP', R: 'LIB', I: 'IND' } as const;
export const usStateCodes = () => Object.keys(US_LEGIS).sort((a, b) => (US_STATE_NAMES[a] ?? a).localeCompare(US_STATE_NAMES[b] ?? b));

/** The seats of a state's lower house (Nebraska: its one-house Legislature). */
export function usStateSeatList(code: string): SeatData[] {
  const L0 = US_LEGIS[code];
  if (!L0) return [];
  const name = US_STATE_NAMES[code] ?? code;
  // a state's districts are drawn to equal population: each has the state's eligible voters shared out by seats,
  // give or take the few per cent the law allows (the estimate from county overlap ran from a tenth to four times that)
  const totalEnrol = L0.rows.reduce((a, r) => a + (+r[3] || 0), 0);
  const even = totalEnrol / Math.max(1, L0.rows.length);
  const vary = (i: number) => { let h = 2166136261; for (const ch of `${code}${i}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return 0.95 + (((h >>> 0) % 1000) / 1000) * 0.1; };
  return L0.rows.map(([lean, h, fed, enrol0, label], i) => {
    const enrol = even > 0 ? Math.round(even * vary(i)) : enrol0;
    const lab = label ?? `${L0.word} ${i + 1}`;
    const f = FED[fed];
    const dem = Math.max(6, Math.min(94, 50 + lean * 0.95));
    const holder = HOLDER[h];
    const prim: Record<string, number> =
      holder === 'IND'
        ? { IND: 44, ALP: Math.round(dem * 0.5 * 100) / 100, LIB: Math.round((100 - dem) * 0.5 * 100) / 100, OTH: 6 }
        : { ALP: Math.round(dem * 0.975 * 100) / 100, LIB: Math.round((100 - dem) * 0.975 * 100) / 100, GRN: 0.7, LBT: 1.1, OTH: 0.7 };
    const two = holder === 'IND' ? [{ party: 'IND', pct: 54 }, { party: dem >= 50 ? 'ALP' : 'LIB', pct: 46 }] : dem >= 50 ? [{ party: 'ALP', pct: Math.round(dem * 100) / 100 }, { party: 'LIB', pct: Math.round((100 - dem) * 100) / 100 }] : [{ party: 'LIB', pct: Math.round((100 - dem) * 100) / 100 }, { party: 'ALP', pct: Math.round(dem * 100) / 100 }];
    return {
      id: `${code.toLowerCase()}-h${i + 1}`,
      name: `${name} ${lab}`,
      code: `${code} ${lab.replace(/ ?(State )?(House|Assembly|Delegate|Legislative)? ?District ?/, ' ').replace(/\s+/g, ' ').trim()}`,
      state: code,
      cls: f?.cls ?? 'provincial',
      region: f?.name ?? name,
      area: f?.name ?? name,
      enrolment: enrol,
      holder,
      primaries: prim,
      tcp: two,
      tppAlp: Math.round(dem * 100) / 100,
      nonClassic: holder === 'IND',
      estimated: Object.keys(prim),
      demo: f?.demo ?? { medianAge: 39, renters: 33, bornOverseas: 14, degree: 33, income: 100, mining: 1, agriculture: 2 },
      pvi: lean,
      fed,
    } as unknown as SeatData;
  });
}

/** A state's map for the game: its districts, its outline, and its insets. */
export function usStateGeo(code: string): GeoData {
  const g = GEO_RAW[code];
  const seats: GeoData['seats'] = {};
  const ins = INSET_RAW[code];
  const sid = (i: number) => `${code.toLowerCase()}-h${i + 1}`;
  (g?.seats ?? []).forEach(([d, lab], i) => {
    const mine = ins?.seats[String(i)] ?? {};
    seats[sid(i)] = { main: d, insets: Object.fromEntries(Object.entries(mine).map(([p, v]) => [p, v[0]])), label: { main: lab, ...Object.fromEntries(Object.entries(mine).map(([p, v]) => [p, v[1]])) } };
  });
  const panels = (ins?.panels ?? []).map((p) => ({ id: p.id, name: p.name, frame: p.frame, rect: p.rect, seats: p.seats.map(sid) }));
  return { width: g?.w ?? 1000, height: g?.h ?? 700, panels, seats, source: 'District lines: U.S. Census Bureau, state legislative districts (lower chamber), 2022', states: { [code]: { d: g?.outline ?? '', label: [(g?.w ?? 1000) / 2, (g?.h ?? 700) / 2] } } };
}

/** The parliament of a state: its chambers, its sizes and its calendar. */
export function usStateJur(code: string): Partial<Jurisdiction> {
  const L0 = US_LEGIS[code];
  const st = US_STATE[code];
  const name = US_STATE_NAMES[code] ?? code;
  const uni = !L0 || L0.up[0] === 0;
  const base = L0 ? L0.next - L0.term : 2024;
  const baseDay = (y: number) => {
    const d = new Date(Date.UTC(y, 10, 1));
    while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  };
  const share = SEATS_IN(code) / 435;
  return {
    code,
    short: name,
    name,
    street: 'the State Capitol',
    commission: `${name} Board of Elections`,
    commissionShort: 'the Board of Elections',
    house: code === 'NE' ? 'Legislature' : L0?.lower ?? 'House of Representatives',
    upper: uni ? 'Senate' : L0.upper,
    upperShort: 'Senate',
    upperTotal: uni ? 0 : L0.up[0],
    // senators serve four years in most states, so about half are up each election
    upperVacancies: uni ? 0 : Math.round(L0.up[0] / 2),
    unicameral: uni,
    leader: 'Governor',
    election: 'state election',
    baseYear: base,
    baseElection: baseDay(base),
    baseLabel: `${base} state election`,
    govSince: `${(st?.govNext ?? 2026) - (st?.govTerm ?? 4)}-01-0${code === 'VA' || code === 'NJ' ? 9 : 6}`,
    termYears: L0?.term ?? 2,
    gdp: Math.round(29000 * share),
    budgetBase: -0.3,
  };
}
const SEATS_IN = (code: string) => (usSeats as unknown as SeatData[]).filter((d) => d.state === code).length;

/** A state's budget, departments and policy book. */
export function usStatePack(code: string) {
  const L0 = US_LEGIS[code];
  const st = US_STATE[code];
  const f = SEATS_IN(code) / 435;
  const B = (x: number) => Math.round(x * f * 10) / 10;
  const d = st?.dem24 ?? 50;
  const name = US_STATE_NAMES[code] ?? code;
  const laws: StartingLaw[] = [
    L('stConstitution', `Constitution of ${name}`, 'Democracy and Integrity', 1870, 'The people', 'Sets up the legislature, the executive and the courts; amended by voters at the ballot box.', 0, ['dem.trustParl'], 70, 0, 0),
    L('stSchoolCode', 'Public School Code', 'Education and Skills', 1949, 'Bipartisan', 'Free public schools in every district, paid for by local property taxes and state aid.', B(-800), ['ed.score', 'ed.y12'], 80, -0.2, 0),
    L('stMedicaidLaw', 'Medical Assistance Act', 'Health', 1966, 'Bipartisan', 'The state’s Medicaid program, paid for with federal matching funds.', B(-900), ['h.sat'], 72, -0.3, 0),
    L('stTaxCode', 'Tax Reform Code', 'Tax', 1971, 'Bipartisan', 'The state income, sales and corporate taxes.', B(1100), ['biz.score'], 45, 0, 0),
    L('stVehicle', 'Vehicle and Highway Code', 'Transport and Roads', 1976, 'Bipartisan', 'The gas tax, vehicle fees and the state highway system.', B(-250), ['inf.score'], 70, 0, 0),
    L('stCrimes', 'Crimes Code', 'Police and Justice', 1972, 'Bipartisan', 'Defines crimes and sentences; the state prison system.', B(-200), ['cr.rate'], 70, 0, 0.1),
    L('stElectionCode', 'Election Code', 'Democracy and Integrity', 1937, 'Bipartisan', 'Registration, primaries, polling places and mail ballots.', -0.1, ['el.turnout'], 60, 0, 0),
  ];
  return {
    ...US_PACK,
    primary: { ALP: d * 0.975, COAL: (100 - d) * 0.975, GRN: 0.8, ONP: 0, IND: 0.3, OTH: 0.6, LBT: 1.1 },
    tpp: d,
    lc: { [code]: { ALP: L0?.up[1] ?? 0, LIB: L0?.up[2] ?? 0, ...(L0?.up[3] ? { IND: L0.up[3] } : {}) } },
    categories: USST_CATEGORIES,
    catalogue: USST_CATALOGUE,
    templates: USST_TEMPLATES,
    agendaTitle: USST_AGENDA_TITLE,
    startingLaws: laws,
    ministry: ['Treasury', 'Attorney-General', 'Health', 'Education', 'Transport', 'Environment', 'Housing', 'Agriculture', 'Labor', 'Commerce', 'Budget'],
    departments: [
      { id: 'stRevenue', name: 'Department of Revenue', role: 'Treasury', areas: [], cats: ['Tax'], base: 66 },
      { id: 'stHealth', name: 'Department of Health and Human Services', role: 'Health', areas: [], cats: ['Health', 'Families and Communities'], base: 52 },
      { id: 'stEd', name: 'Department of Education', role: 'Education', areas: [], cats: ['Education and Skills'], base: 55 },
      { id: 'stDot', name: 'Department of Transportation', role: 'Transport', areas: [], cats: ['Transport and Roads'], base: 58 },
      { id: 'stAg', name: 'Office of the Attorney General', role: 'Attorney-General', areas: [], cats: ['Police and Justice', 'Guns and Social Issues'], base: 56 },
      { id: 'stEnv', name: 'Department of Environmental Protection', role: 'Environment', areas: [], cats: ['Energy and Environment'], base: 55 },
      { id: 'stHousing', name: 'Housing Finance Agency', role: 'Housing', areas: [], cats: ['Housing and Planning'], base: 50 },
      { id: 'stAgri', name: 'Department of Agriculture', role: 'Agriculture', areas: [], cats: ['Rural America'], base: 60 },
      { id: 'stLabor', name: 'Department of Labor and Industry', role: 'Labor', areas: [], cats: ['Workplace and Public Sector'], base: 57 },
      { id: 'stGov', name: 'Office of the Governor', role: 'Prime Minister', areas: [], cats: ['Democracy and Integrity'], base: 62 },
    ],
    portfolios: [
      { id: 'health', name: 'Medicaid and health', base: B(1150), info: 'Medicaid (with federal matching funds), public health and state hospitals.' },
      { id: 'education', name: 'Schools and universities', base: B(1050), info: 'State aid to school districts, the state universities and community colleges.' },
      { id: 'social', name: 'Human services', base: B(250), info: 'Child welfare, food assistance administration, disability services and aging.' },
      { id: 'justice', name: 'Corrections and public safety', base: B(230), info: 'State prisons, the state police and the courts.' },
      { id: 'transport', name: 'Transportation', base: B(280), info: 'Highways, bridges and transit grants.' },
      { id: 'housing', name: 'Housing', base: B(40), info: 'The housing finance agency and homelessness programs.' },
      { id: 'environment', name: 'Environment and parks', base: B(50), info: 'Environmental protection, state parks and forests.' },
      { id: 'regional', name: 'Agriculture and rural development', base: B(30), info: 'Farm programs, rural broadband and water.' },
      { id: 'interest', name: 'Debt service', base: B(70), info: 'Interest on state bonds.' },
      { id: 'other', name: 'Pensions and the rest of government', base: B(250), info: 'Public employee pensions, the legislature and state agencies.' },
    ],
    revenue: [
      { id: 'income', name: 'Personal income tax', base: B(900), info: 'The state income tax (none in nine states).' },
      { id: 'payroll', name: 'Sales and use tax', base: B(850), info: 'The state sales tax.' },
      { id: 'company', name: 'Corporate taxes', base: B(150), info: 'Corporate income and franchise taxes.' },
      { id: 'customs', name: 'Federal funds', base: B(1250), info: 'Federal Medicaid matching funds, highway money and grants.' },
      { id: 'excise', name: 'Excise taxes', base: B(120), info: 'Taxes on fuel, tobacco, alcohol and cannabis.' },
      { id: 'gambling', name: 'Lottery and gaming', base: B(60), info: 'The state lottery and casino taxes.' },
      { id: 'motor', name: 'Vehicle fees', base: B(60), info: 'Registration and license fees.' },
      { id: 'otherRev', name: 'Other revenue', base: B(150), info: 'Fees, fines, investment income and other receipts.' },
    ],
    gsp: Math.round(29000 * f),
    debtPct: 12,
    economy: { ...US_PACK.economy, budget: -0.4 },
  };
}
