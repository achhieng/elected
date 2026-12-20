// The data behind each state parliament, gathered so the engine can switch between them: New
// South Wales (Macquarie Street) and Victoria (Spring Street).
import { nordicPack } from './nordic';
import * as N from './nsw';
import * as V from './vic';
import * as Q from './qld';
import { WA_PACK, SA_PACK, TAS_PACK, ACT_PACK, NT_PACK, WA_PRE, SA_PRE, type StatePre } from './smallStates';
import { JUR, type JurId, type StateJur } from '../engine/jur';
import type { Party } from './parties';
import { NZ_PACK } from './nz';
import { US_PACK } from './us';
import { CA_PACK, caProvPack } from './canada';

export interface StatePack {
  primary: Record<string, number>;
  tpp: number;
  lc: Record<string, Record<string, number>>;
  /** members of the upper house whose terms continue past the next election (NSW only) */
  lcContinuing?: Record<string, Record<string, number>>;
  /** parties that stand only in this state */
  extraParties: Party[];
  branch: Record<string, { name: string; blurb: string; short?: string }>;
  /** the side in government at the start (Labor unless said) */
  government?: 'labor' | 'coalition';
  /** a minority government at the start (Tasmania, the ACT) */
  govType?: 'majority' | 'minority';
  /** the name of the regional policy category and Budget tab ("Regional Queensland") */
  regionalName?: string;
  /** when the leaders in office at the start took over */
  leaderSince?: string;
  /** the parliament before the base election, for a game that starts earlier */
  pre?: StatePre;
  salience: Record<string, number>;
  ministry: string[];
  departments: typeof N.NSW_DEPARTMENTS;
  portfolios: typeof N.NSW_PORTFOLIOS;
  revenue: typeof N.NSW_REVENUE;
  gsp: number;
  debtPct: number;
  spendFx: typeof N.NSW_SPEND_FX;
  cuts: typeof N.NSW_CUTS;
  fundingTax: typeof N.NSW_FUNDING_TAX;
  taxAreas: typeof N.NSW_TAX_AREAS;
  taxIds: string[];
  categories: string[];
  catalogue: typeof N.NSW_CATALOGUE;
  templates: typeof N.NSW_TEMPLATES;
  agendaTitle: Record<string, string>;
  startingLaws: typeof N.NSW_STARTING_LAWS;
  /** Assembly seats held by someone else at the start than at the base election */
  holders?: Record<string, string>;
  /** parties that play a part in this parliament (for the character creator and Pollypedia) */
  inPlay: string[];
  economy: { unemployment: number; inflation: number; cashRate: number; growth: number; wages: number; budget: number };
  turnout: number;
  /** Canada: the leaders in office, by party (the member's name as the member list has it) */
  leaders?: Record<string, string>;
}

const NSW_BRANCH: Record<string, { name: string; blurb: string; short?: string }> = {
  ALP: { name: 'New South Wales Labor', blurb: 'The New South Wales branch of the Australian Labor Party: Centre-Left, with deep roots in the union movement.' },
  LIB: { name: 'New South Wales Liberal Party', blurb: 'The NSW Division of the Liberal Party of Australia; the senior partner in the Coalition.' },
  NAT: { name: 'New South Wales Nationals', blurb: 'The party of regional and rural New South Wales; the junior partner in the Coalition.' },
  GRN: { name: 'Greens NSW', blurb: 'The Greens in New South Wales: environmental and progressive, strongest in the inner city and on the North Coast.' },
  ONP: { name: 'One Nation New South Wales', blurb: "The NSW branch of Pauline Hanson's One Nation, with its members in the Legislative Council." },
  SOC: { name: 'NSW Socialists', short: 'Socialists', blurb: 'The socialist party in New South Wales: public ownership, renters and workers first.' },
};

export const PACKS: Record<StateJur, StatePack> = {
  nsw: {
    primary: N.NSW_PRIMARY_2023, tpp: N.NSW_TPP_2023, lc: N.NSW_LC, lcContinuing: N.NSW_LC_CONTINUING, extraParties: [N.NSW_SAP], branch: NSW_BRANCH,
    salience: N.NSW_SALIENCE, ministry: N.NSW_MINISTRY, departments: N.NSW_DEPARTMENTS, portfolios: N.NSW_PORTFOLIOS, revenue: N.NSW_REVENUE, gsp: N.NSW_GSP, debtPct: N.NSW_DEBT_PCT,
    spendFx: N.NSW_SPEND_FX, cuts: N.NSW_CUTS, fundingTax: N.NSW_FUNDING_TAX, taxAreas: N.NSW_TAX_AREAS, taxIds: N.NSW_TAX_IDS, categories: N.NSW_CATEGORIES, catalogue: N.NSW_CATALOGUE,
    templates: N.NSW_TEMPLATES, agendaTitle: N.NSW_AGENDA_TITLE, startingLaws: N.NSW_STARTING_LAWS,
    inPlay: ['ALP', 'LIB', 'NAT', 'GRN', 'ONP', 'IND', 'SFF', 'LCA', 'LBT', 'AJP', 'SAP', 'SOC'],
    economy: { unemployment: 4.1, inflation: 2.9, cashRate: 3.85, growth: 1.6, wages: 3.3, budget: -0.43 },
    turnout: 89.6,
  },
  vic: {
    primary: V.VIC_PRIMARY_2022, tpp: V.VIC_TPP_2022, lc: V.VIC_LC, extraParties: [V.VIC_DLP], branch: V.VIC_BRANCH,
    salience: V.VIC_SALIENCE, ministry: V.VIC_MINISTRY, departments: V.VIC_DEPARTMENTS, portfolios: V.VIC_PORTFOLIOS, revenue: V.VIC_REVENUE, gsp: V.VIC_GSP, debtPct: V.VIC_DEBT_PCT,
    spendFx: V.VIC_SPEND_FX, cuts: V.VIC_CUTS, fundingTax: V.VIC_FUNDING_TAX, taxAreas: V.VIC_TAX_AREAS, taxIds: V.VIC_TAX_IDS, categories: V.VIC_CATEGORIES, catalogue: V.VIC_CATALOGUE,
    templates: V.VIC_TEMPLATES, agendaTitle: V.VIC_AGENDA_TITLE, startingLaws: V.VIC_STARTING_LAWS, holders: V.VIC_HOLDERS_2025,
    inPlay: ['ALP', 'LIB', 'NAT', 'GRN', 'ONP', 'IND', 'SFF', 'LCA', 'LBT', 'AJP', 'DLP', 'SOC', 'FF'],
    economy: { unemployment: 4.4, inflation: 2.6, cashRate: 4.35, growth: 1.4, wages: 3.4, budget: -0.4 },
    turnout: 86.3,
  },
  qld: {
    primary: Q.QLD_PRIMARY_2024, tpp: Q.QLD_TPP_2024, lc: {}, extraParties: [], branch: Q.QLD_BRANCH, government: 'coalition',
    salience: Q.QLD_SALIENCE, ministry: Q.QLD_MINISTRY, departments: Q.QLD_DEPARTMENTS, portfolios: Q.QLD_PORTFOLIOS, revenue: Q.QLD_REVENUE, gsp: Q.QLD_GSP, debtPct: Q.QLD_DEBT_PCT,
    spendFx: Q.QLD_SPEND_FX, cuts: Q.QLD_CUTS, fundingTax: Q.QLD_FUNDING_TAX, taxAreas: Q.QLD_TAX_AREAS, taxIds: Q.QLD_TAX_IDS, categories: Q.QLD_CATEGORIES, catalogue: Q.QLD_CATALOGUE,
    templates: Q.QLD_TEMPLATES, agendaTitle: Q.QLD_AGENDA_TITLE, startingLaws: Q.QLD_STARTING_LAWS, holders: Q.QLD_HOLDERS_2025,
    inPlay: ['ALP', 'LNP', 'GRN', 'ONP', 'KAP', 'IND', 'FF', 'LCA', 'LBT', 'AJP'],
    economy: { unemployment: 4.0, inflation: 2.6, cashRate: 4.35, growth: 1.8, wages: 3.4, budget: -1.5 },
    turnout: 87.7,
  },
  wa: { ...WA_PACK, extraParties: [], pre: WA_PRE } as StatePack,
  sa: { ...SA_PACK, extraParties: [], pre: SA_PRE } as StatePack,
  tas: { ...TAS_PACK, extraParties: [] } as StatePack,
  act: { ...ACT_PACK, extraParties: [] } as StatePack,
  nt: { ...NT_PACK, extraParties: [] } as StatePack,
  nz: { ...NZ_PACK, extraParties: [] } as unknown as StatePack,
  us: { ...US_PACK, extraParties: [] } as unknown as StatePack,
  // replaced with the state being played (data/usState.ts)
  usst: { ...US_PACK, extraParties: [] } as unknown as StatePack,
  ca: { ...CA_PACK, extraParties: [] } as unknown as StatePack,
  // replaced with the province being played (engine/jurisdiction.ts)
  caprov: { ...caProvPack('ON'), extraParties: [] } as unknown as StatePack,
  no: nordicPack('no') as unknown as StatePack,
  se: nordicPack('se') as unknown as StatePack,
  dk: nordicPack('dk') as unknown as StatePack,
  fi: nordicPack('fi') as unknown as StatePack,
  kh: nordicPack('kh') as unknown as StatePack,
};

/** The current state's data (New South Wales outside a state game, so lookups never fail). */
export const pack = (id: JurId = JUR.id): StatePack => (id !== 'federal' && PACKS[id]) || PACKS.nsw;
/** Every party that stands only in one state. */
export const ALL_EXTRA_PARTIES = Object.values(PACKS).flatMap((p) => p.extraParties.map((x) => x.id));
