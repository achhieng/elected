// Names, colours and offices for each parliament, as the interface shows them.
import { JUR_IDS, isJur, JUR_TAG, NEWS_TAG, type JurId } from '../engine/jur';
import { US_STATE_NAMES } from '../data/us';

export type Jur = JurId;
export const JUR_ORDER: Jur[] = [...JUR_IDS];
export const JUR_NAME: Record<Jur, string> = {
  federal: 'Federal', nsw: 'New South Wales', vic: 'Victoria', qld: 'Queensland', wa: 'Western Australia', sa: 'South Australia', tas: 'Tasmania', act: 'ACT', nt: 'Northern Territory', nz: 'New Zealand', us: 'United States', usst: 'US State', ca: 'Canada', caprov: 'Province', no: 'Norway', se: 'Sweden', dk: 'Denmark', fi: 'Finland', kh: 'Cambodia',
};
/** Short labels for buttons and tags. */
export const JUR_SHORT: Record<Jur, string> = { federal: 'FED', nsw: 'NSW', vic: 'VIC', qld: 'QLD', wa: 'WA', sa: 'SA', tas: 'TAS', act: 'ACT', nt: 'NT', nz: 'NZ', us: 'US', usst: 'STATE', ca: 'CAN', caprov: 'PROV', no: 'NOR', se: 'SWE', dk: 'DEN', fi: 'FIN', kh: 'CAM' };
/** Tag colours, inline so the state theme never recolours them: federal green, New South Wales
 *  blue, Victorian navy, Queensland maroon, Western Australian gold, South Australian red,
 *  Tasmanian green, ACT blue-teal and Territory ochre. */
export const JUR_TINT: Record<Jur, string> = {
  federal: '#1f6b4a', nsw: '#1f5fb4', vic: '#2f3f75', qld: '#6b2737', wa: '#a77a12', sa: '#b02a35', tas: '#3f7a2a', act: '#1d7290', nt: '#b4531f', nz: '#111111', us: '#1c2f5e', usst: '#7a2e2e', ca: '#c8102e', caprov: '#7d1f2b', no: '#ba0c2f', se: '#006aa7', dk: '#c60c30', fi: '#003580', kh: '#032ea1',
};
export const LEADERS: Record<Jur, [string, string]> = {
  federal: ['Prime Minister', 'Opposition Leader'], nsw: ['Premier', 'Opposition Leader'], vic: ['Premier', 'Opposition Leader'], qld: ['Premier', 'Opposition Leader'],
  wa: ['Premier', 'Opposition Leader'], sa: ['Premier', 'Opposition Leader'], tas: ['Premier', 'Opposition Leader'], act: ['Chief Minister', 'Opposition Leader'], nt: ['Chief Minister', 'Opposition Leader'], nz: ['Prime Minister', 'Leader of the Opposition'], us: ['President', 'House Minority Leader'], usst: ['Governor', 'Minority Leader'], ca: ['Prime Minister', 'Leader of the Opposition'], caprov: ['Premier', 'Leader of the Opposition'], no: ['Prime Minister', 'Leader of the Opposition'], se: ['Prime Minister', 'Leader of the Opposition'], dk: ['Prime Minister', 'Leader of the Opposition'], fi: ['Prime Minister', 'Leader of the Opposition'], kh: ['Prime Minister', 'Opposition Leader'],
};
export const LOWER: Record<Jur, string> = {
  federal: 'House of Representatives', nsw: 'Legislative Assembly', vic: 'Legislative Assembly', qld: 'Legislative Assembly', wa: 'Legislative Assembly', sa: 'House of Assembly',
  tas: 'House of Assembly', act: 'Legislative Assembly', nt: 'Legislative Assembly', nz: 'House of Representatives', us: 'House of Representatives', usst: 'House of Representatives', ca: 'House of Commons', caprov: 'Legislative Assembly', no: 'Storting', se: 'Riksdag', dk: 'Folketing', fi: 'Eduskunta', kh: 'National Assembly',
};
export const asJur = (x: unknown): Jur => (isJur(x) ? x : 'federal');

/** A state game is named for its state everywhere a parliament is named: "Arkansas" and "AR", not "US State". */
export function nameUsState(code: string) {
  const name = US_STATE_NAMES[code] ?? code;
  JUR_NAME.usst = name;
  JUR_SHORT.usst = code;
  JUR_TAG.usst = name;
  NEWS_TAG.usst = name.toUpperCase();
}
