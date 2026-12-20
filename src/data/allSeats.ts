// The lower-house seats of every parliament in the game, by parliament.
import type { JurId } from '../engine/jur';
import type { SeatData } from '../engine/types';
import fed from './seats.json';
import nsw from './nswSeats.json';
import vic from './vicSeats.json';
import qld from './qldSeats.json';
import wa from './waSeats.json';
import sa from './saSeats.json';
import tas from './tasSeats.json';
import act from './actSeats.json';
import nt from './ntSeats.json';
import nz from './nzSeats.json';
import us from './usSeats.json';
import ca from './caSeats.json';
import { NORDIC_SEATS } from './nordic';

export const SEAT_LISTS: Record<JurId, SeatData[]> = {
  federal: fed as unknown as SeatData[],
  nsw: nsw as unknown as SeatData[],
  vic: vic as unknown as SeatData[],
  qld: qld as unknown as SeatData[],
  wa: wa as unknown as SeatData[],
  sa: sa as unknown as SeatData[],
  tas: tas as unknown as SeatData[],
  act: act as unknown as SeatData[],
  nt: nt as unknown as SeatData[],
  nz: maoriOnlyTpm(nz as unknown as SeatData[]),
  us: us as unknown as SeatData[],
  // filled in for the state being played (data/usState.ts)
  usst: [],
  ca: ca as unknown as SeatData[],
  // filled in for the province being played (data/canada.ts)
  caprov: [],
  no: NORDIC_SEATS.no,
  se: NORDIC_SEATS.se,
  dk: NORDIC_SEATS.dk,
  fi: NORDIC_SEATS.fi,
  kh: NORDIC_SEATS.kh,
};
/** The state code of each state parliament ('WA'), and the parliament of each state code. */
export const STATE_CODE: Record<Exclude<JurId, 'federal'>, string> = { nsw: 'NSW', vic: 'VIC', qld: 'QLD', wa: 'WA', sa: 'SA', tas: 'TAS', act: 'ACT', nt: 'NT', nz: 'NZ', us: 'US', usst: 'US-STATE', ca: 'CA', caprov: 'CA-PROV', no: 'NO', se: 'SE', dk: 'DK', fi: 'FI', kh: 'KH' };
export const JUR_OF_STATE: Record<string, Exclude<JurId, 'federal'>> = Object.fromEntries(Object.entries(STATE_CODE).map(([j, c]) => [c, j])) as Record<string, Exclude<JurId, 'federal'>>;
/** A sensible home seat in each parliament when nothing better is known (the capital's centre). */
export const DEFAULT_SEAT: Record<JurId, string> = { federal: 'parramatta', nsw: 'parramatta', vic: 'melbourne', qld: 'south-brisbane', wa: 'perth', sa: 'adelaide', tas: 'clark-1', act: 'kurrajong-1', nt: 'port-darwin', nz: 'wellington-central', us: 'ny-12', usst: 'pa-h1', ca: 'ottawa-centre', caprov: 'on-toronto-centre', no: 'oslo-1', se: 'stockholm-municipality-1', dk: 'copenhagen-1', fi: 'helsinki-1', kh: 'phnom-penh-1' };
/** The federal division for a capital-city default, per parliament. */
export const DEFAULT_FED: Record<JurId, string> = { federal: 'parramatta', nsw: 'parramatta', vic: 'melbourne', qld: 'brisbane', wa: 'perth', sa: 'adelaide', tas: 'clark', act: 'canberra', nt: 'solomon', nz: '', us: '', usst: '', ca: 'ottawa-centre', caprov: 'ottawa-centre', no: '', se: '', dk: '', fi: '', kh: '' };

/**
 * Te Pāti Māori stands electorate candidates only in the seven Māori electorates (voters anywhere can
 * still give it their party vote). Its electorate vote in the general electorates is shared among
 * the other candidates.
 */
function maoriOnlyTpm(list: SeatData[]): SeatData[] {
  for (const d of list) {
    if (d.maori || d.list || !d.primaries?.TPM) continue;
    const share = d.primaries.TPM;
    delete d.primaries.TPM;
    const rest = Object.values(d.primaries).reduce((a, b) => a + b, 0) || 1;
    for (const k of Object.keys(d.primaries)) d.primaries[k] = Math.round((d.primaries[k] * (1 + share / rest)) * 100) / 100;
    d.estimated = (d.estimated ?? []).filter((p) => p !== 'TPM');
  }
  return list;
}
