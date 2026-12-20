import { applySystemFlags } from './electoral';
// Switch the game between the federal Parliament and the Parliament of New South Wales. The
// engine's data (seats, map, parties, the upper house, policies, the Budget, ministries and laws)
// lives in module-level tables; this swaps their contents in place so every module sees the change.
import { JUR, setJur, type JurId } from './jur';
import { setSeatsFor } from './model';
import { setGeo } from '../data/geo';
import { DEFAULT_PARTIES, MINOR_PARTIES, PRIMARY_2025, SENATE_2025, setBaseTpp } from '../data/parties';
import { setPolicyJurisdiction } from '../data/policies';
import { DEPARTMENTS, STARTING_LAWS } from '../data/australia';
import { PORTFOLIOS as MINISTRY } from '../data/creator';
import { setBudgetJurisdiction } from './budget';
import { setStartDates } from './setup';
import { BASE_SALIENCE } from './dynamics';
import { pack, ALL_EXTRA_PARTIES, PACKS } from '../data/statePack';
import { isJur, isListNation } from './jur';
import { nameBeliefs } from '../data/creator';
import { NZ_PARTIES } from '../data/nz';
import { US_PARTIES } from '../data/us';
import { usStateSeatList, usStateGeo, usStateJur, usStatePack, US_LEGIS } from '../data/usState';
import { SEAT_LISTS } from '../data/allSeats';
import { setUsStateGeo } from '../data/geo';
import { JURISDICTIONS, FIRST_STATE_ELECTION, US_STATE_CODE } from './jur';
import { STATE_STARTS } from './setup';
import { CA_FED_FRINGE, CA_PROV_FRINGE, US_FRINGE } from '../data/fringe';
import { CA_FED_PARTIES, CA_LEGIS, CA_PROV_SEATS, CA_PROV_GEO, caProvJur, caProvPack, type CaProv } from '../data/canada';
import { CA_PROV_CODE, CA_NEXT, COAL_NAME, COAL_SHORT } from './jur';
import { setCaProvGeo } from '../data/geo';
import { NORDIC_PARTIES, type NordicId } from '../data/nordic';

/** The Canada Province scenario: set the tables to the province being played (once per province). */
let CA_CONFIGURED = '';
export function configureCaProv(code: string) {
  if (CA_CONFIGURED === code || !CA_LEGIS[code as CaProv]) return;
  CA_CONFIGURED = code;
  const c = code as CaProv;
  Object.assign(JURISDICTIONS.caprov, caProvJur(c));
  JURISDICTIONS.caprov.memberTitle = CA_LEGIS[c].member;
  // the main party of the right in this legislature (the PCs, the UCP, the Sask Party, the Quebec Liberals ...)
  const right = CA_LEGIS[c].parties.find((p) => p.id === 'LIB')!;
  COAL_NAME.caprov = right.short;
  COAL_SHORT.caprov = right.short.length <= 4 ? right.short.toUpperCase() : (right.abbr ?? right.short.slice(0, 3).toUpperCase());
  SEAT_LISTS.caprov = CA_PROV_SEATS[c];
  setCaProvGeo(CA_PROV_GEO[c]);
  PACKS.caprov = { ...caProvPack(c), extraParties: [] } as unknown as (typeof PACKS)['caprov'];
  const next = CA_LEGIS[c].next;
  CA_NEXT[c] = next;
  FIRST_STATE_ELECTION.caprov = +next.slice(0, 4);
  STATE_STARTS.caprov = { year: `${+next.slice(0, 4) - 1}-01-04`, campaign: addDaysIso(next, -60) };
}
const addDaysIso = (iso: string, d: number) => {
  const x = new Date(iso + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() + d);
  return x.toISOString().slice(0, 10);
};

/** The US State scenario: set the tables to the state being played (once per state). */
let CONFIGURED = '';
export function configureUsState(code: string) {
  if (CONFIGURED === code || !US_LEGIS[code]) return;
  CONFIGURED = code;
  Object.assign(JURISDICTIONS.usst, usStateJur(code));
  SEAT_LISTS.usst = usStateSeatList(code);
  setUsStateGeo(usStateGeo(code));
  PACKS.usst = { ...usStatePack(code), extraParties: [] } as unknown as (typeof PACKS)['usst'];
  const next = US_LEGIS[code].next;
  FIRST_STATE_ELECTION.usst = next;
  STATE_STARTS.usst = { year: `${next}-01-05`, campaign: `${next}-09-01` };
}

// the federal tables, captured the first time we switch (before anything has changed)
let FED: { primary: Record<string, number>; senate: Record<string, Record<string, number>>; departments: typeof DEPARTMENTS; laws: typeof STARTING_LAWS; ministry: string[]; salience: Record<string, number> } | undefined;
const swap = <T,>(arr: T[], items: T[]) => arr.splice(0, arr.length, ...items);
const replace = (obj: Record<string, unknown>, next: Record<string, unknown>) => {
  for (const k of Object.keys(obj)) delete obj[k];
  Object.assign(obj, next);
};
let FED_NAMES: Record<string, { name: string; blurb: string; short: string }> | undefined;
// Australia's party roster and minor parties, kept while a New Zealand game swaps in its own
let AU_PARTIES: typeof DEFAULT_PARTIES | undefined;
let AU_MINORS: string[] | undefined;
/** The parties of the country being played: Australia's, New Zealand's or the United States'. */
let ROSTER: string = 'au';
function setRoster(want: string) {
  AU_PARTIES ??= structuredClone(DEFAULT_PARTIES);
  AU_MINORS ??= [...MINOR_PARTIES];
  if (want === ROSTER) return;
  const keep = AU_PARTIES.filter((p) => p.id === 'IND' || p.id === 'OTH').map((p) => structuredClone(p));
  if (want === 'nz') {
    swap(DEFAULT_PARTIES, [...structuredClone(NZ_PARTIES), ...keep]);
    swap(MINOR_PARTIES, ['TOPNZ', 'NZL']);
  } else if (want === 'us') {
    swap(DEFAULT_PARTIES, [...structuredClone(US_PARTIES), ...structuredClone(US_FRINGE), ...keep]);
    swap(MINOR_PARTIES, ['GRN', 'LBT', ...US_FRINGE.map((p) => p.id)]);
  } else if (isListNation(want)) {
    // the Nordic countries: each its own parties
    const list = NORDIC_PARTIES[want as NordicId];
    swap(DEFAULT_PARTIES, [...structuredClone(list), ...keep]);
    swap(MINOR_PARTIES, list.filter((p) => p.id !== 'ALP' && p.id !== 'LIB').map((p) => p.id));
  } else if (want.startsWith('ca')) {
    // Canada: the federal parties, or the province's own
    const code = want.slice(3);
    const list = code ? CA_LEGIS[code as CaProv].parties : CA_FED_PARTIES;
    const fringe = code ? CA_PROV_FRINGE[code] ?? [] : CA_FED_FRINGE;
    swap(DEFAULT_PARTIES, [...structuredClone(list), ...structuredClone(fringe), ...keep]);
    swap(MINOR_PARTIES, [...list, ...fringe].filter((p) => p.id !== 'ALP' && p.id !== 'LIB').map((p) => p.id));
  } else {
    swap(DEFAULT_PARTIES, structuredClone(AU_PARTIES));
    swap(MINOR_PARTIES, [...AU_MINORS]);
  }
  ROSTER = want;
}

export function applyJurisdiction(id: JurId = 'federal') {
  if (!isJur(id)) id = 'federal';
  FED ??= { primary: { ...PRIMARY_2025 }, senate: structuredClone(SENATE_2025), departments: [...DEPARTMENTS], laws: [...STARTING_LAWS], ministry: [...MINISTRY], salience: { ...BASE_SALIENCE } };
  if (id === 'usst') configureUsState(US_STATE_CODE);
  if (id === 'caprov') configureCaProv(CA_PROV_CODE);
  setJur(id);
  nameBeliefs(id);
  setRoster(isListNation(id) ? id : id === 'nz' ? 'nz' : id === 'us' || id === 'usst' ? 'us' : id === 'ca' ? 'ca' : id === 'caprov' ? `ca-${CA_PROV_CODE}` : 'au');
  const st = JUR.state;
  const P = pack(id);
  // the state's colours (see src/nsw-theme.css; every state parliament shares them)
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('jur-nsw', st);
    for (const j of ['vic', 'qld', 'wa', 'sa', 'tas', 'act', 'nt', 'nz', 'us', 'ca', 'no', 'se', 'dk', 'fi', 'kh', 'nordic']) document.documentElement.classList.toggle(`jur-${j}`, id === j || (j === 'us' && id === 'usst') || (j === 'ca' && id === 'caprov') || (j === 'nordic' && isListNation(id)));
  }
  setSeatsFor(id);
  setGeo(id);
  setPolicyJurisdiction(id);
  setBudgetJurisdiction(id);
  setStartDates(id);
  replace(PRIMARY_2025, st ? P.primary : FED.primary);
  setBaseTpp(st ? P.tpp : 55.22);
  replace(SENATE_2025, structuredClone(st ? P.lc : FED.senate));
  swap(DEPARTMENTS, st ? P.departments : FED.departments);
  swap(STARTING_LAWS, st ? P.startingLaws : FED.laws);
  swap(MINISTRY, st ? P.ministry : FED.ministry);
  replace(BASE_SALIENCE, st ? P.salience : FED.salience);
  // the parties' state branches
  FED_NAMES ??= Object.fromEntries((AU_PARTIES ?? DEFAULT_PARTIES).map((p) => [p.id, { name: p.name, blurb: p.blurb, short: p.short }]));
  if (!JURISDICTIONS[id]?.nation && id !== 'usst' && id !== 'caprov') for (const p of DEFAULT_PARTIES) Object.assign(p, FED_NAMES[p.id] ?? {}, st && P.branch[p.id] ? P.branch[p.id] : {});
  // parties that stand only in one state (Sustainable Australia in NSW, Democratic Labour in Victoria)
  for (const x of JURISDICTIONS[id]?.nation || id === 'usst' || id === 'caprov' ? [] : ALL_EXTRA_PARTIES) {
    const want = st && P.extraParties.some((e) => e.id === x);
    const i = DEFAULT_PARTIES.findIndex((p) => p.id === x);
    if (want && i < 0) DEFAULT_PARTIES.push(structuredClone(P.extraParties.find((e) => e.id === x)!));
    if (!want && i >= 0) DEFAULT_PARTIES.splice(i, 1);
    const m = MINOR_PARTIES.indexOf(x);
    if (want && m < 0) MINOR_PARTIES.push(x);
    if (!want && m >= 0) MINOR_PARTIES.splice(m, 1);
  }
  // the electoral system the parliament now uses (a reform may have changed it)
  applySystemFlags(id);
  return JUR;
}

/** Parties that play a part in each parliament (for the character creator). */
export function partiesInPlay(id: JurId) {
  return id !== 'federal' ? PACKS[id]?.inPlay : undefined;
}
