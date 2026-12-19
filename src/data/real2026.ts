// The real 2026 state elections, seat by seat: who won (or led, where the count was still going) each
// Assembly seat. Victoria from the ABC's count on 30 November 2026 (73.6% counted; Coalition
// landslide, Labor's collapse to One Nation and the Greens); South Australia, 21 March 2026 (Labor
// re-elected in a landslide, the Liberals behind One Nation on first preferences). In the weeks
// before each polling day the game steers its seats toward these winners: see engine/realSteer.ts.
const won = (party: string, ids: string) => Object.fromEntries(ids.split(/\s+/).filter(Boolean).map((id) => [id, party]));

import usSeats from './usSeats.json';
import { CA_2025_WINNERS } from './caPre';

export const REAL_2026: Record<string, { date: string; primary: Record<string, number>; winners: Record<string, string> }> = {
  // Canada, 28 April 2025: the Liberals 169, the Conservatives 144, the Bloc 22, the NDP 7, the Greens 1
  // (each riding's winner from the Elections Canada count); for a game that began before the election
  ca: {
    date: '2025-04-28',
    primary: { ALP: 43.88, COAL: 41.42, NDP: 6.3, BQ: 6.31, GRN: 1.22, PPC: 0.67, IND: 0.11, OTH: 0.1 },
    winners: CA_2025_WINNERS,
  },
  // the United States midterms, 3 November 2026: Democrats about 56% of the House vote to 42%, and 260
  // districts to 175 (each district's winner from the results map)
  us: {
    date: '2026-11-03',
    primary: { ALP: 55.6, COAL: 42.4, GRN: 0.5, LBT: 0.6, IND: 0.5, OTH: 0.4 },
    winners: Object.fromEntries((usSeats as { id: string; win2026: string }[]).map((d) => [d.id, d.win2026])),
  },
  vic: {
    date: '2026-11-28',
    // statewide first preferences (about three-quarters counted)
    primary: { ALP: 18.3, COAL: 35.6, GRN: 15.0, ONP: 20.6, IND: 4.5, OTH: 6.0 },
    winners: {
      ...won(
        'LIB',
        'prahran sunbury ivanhoe thomastown kalkallo bayswater essendon evelyn eildon frankston kororoit macedon mill-park polwarth ripon box-hill brighton bundoora croydon eltham point-cook rowville wendouree bellarine benambra berwick caulfield hawthorn monbulk mordialloc mulgrave narre-warren-north narre-warren-south niddrie sydenham tarneit cranbourne kew south-west-coast warrandyte albert-park bass bulleen greenvale ringwood yan-yean carrum clarinda sandringham malvern oakleigh pakenham geelong ashwood eureka narracan werribee hastings nepean south-barwon bentleigh mornington glen-waverley',
      ),
      ...won('NAT', 'lowan murray-plains bendigo-west gippsland-south bendigo-east euroa mildura ovens-valley morwell gippsland-east shepparton'),
      ...won('GRN', 'williamstown footscray preston brunswick melbourne northcote richmond pascoe-vale'),
      ...won('ALP', 'laverton st-albans broadmeadows dandenong'),
      ...won('ONP', 'melton lara'),
    },
  },
  sa: {
    date: '2026-03-21',
    primary: { ALP: 37.47, COAL: 18.92, GRN: 10.37, ONP: 22.88, IND: 5.24, OTH: 5.12 },
    winners: {
      ...won(
        'ALP',
        'adelaide badcoe black cheltenham colton croydon davenport dunstan elder elizabeth florey gibson giles hartley hurtle-vale kaurna king lee light morialta morphett newland playford ramsay reynell taylor unley waite west-torrens enfield mawson port-adelaide wright torrens',
      ),
      ...won('LIB', 'chaffey heysen schubert bragg flinders'),
      ...won('ONP', 'ngadjuri hammond mackillop narungga'),
      ...won('IND', 'finniss kavel mount-gambier stuart'),
    },
  },
};

/**
 * Victoria 2026, first preferences in the seats where the count was reported in full (ABC, 30 Nov and
 * 1 Dec 2026, about 65 to 78% counted): the Victorian Socialists strongest in the inner north and
 * west, where their preferences carried the Greens past Labor. SOC is the Victorian Socialists; the
 * Socialist Alliance, the West Party and small parties are OTH.
 */
export const VIC_2026_PRIMARY: Record<string, Record<string, number>> = {
  brunswick: { GRN: 44.3, SOC: 18.4, ALP: 16.2, LIB: 12.6, ONP: 4.7, IND: 2.1, OTH: 1.7 },
  footscray: { GRN: 24.4, ALP: 22.2, LIB: 18.5, SOC: 14.5, ONP: 8.5, IND: 8.5, OTH: 3.4 },
  'pascoe-vale': { GRN: 29.0, ALP: 23.7, LIB: 18.6, ONP: 12.7, SOC: 11.6, OTH: 4.4 },
  preston: { ALP: 23.5, LIB: 20.0, GRN: 19.8, SOC: 14.3, ONP: 12.5, IND: 6.0, OTH: 3.9 },
  broadmeadows: { ALP: 26.8, LIB: 18.8, ONP: 17.6, GRN: 16.9, SOC: 7.4, IND: 3.9, OTH: 8.6 },
  northcote: { GRN: 36.5, ALP: 23.8, LIB: 16.0, SOC: 14.5, ONP: 6.1, IND: 0.8, OTH: 2.3 },
  melbourne: { GRN: 38.0, LIB: 21.9, ALP: 16.8, SOC: 12.1, ONP: 6.6, IND: 2.3, OTH: 2.3 },
  richmond: { GRN: 37.9, LIB: 22.7, ALP: 18.9, SOC: 10.4, ONP: 5.9, IND: 2.4, OTH: 1.8 },
  williamstown: { LIB: 21.8, ALP: 21.2, GRN: 16.8, ONP: 15.8, SOC: 7.0, IND: 7.7, OTH: 9.7 },
  kororoit: { LIB: 27.4, ALP: 27.4, ONP: 20.9, GRN: 9.9, SOC: 5.5, OTH: 8.9 },
  laverton: { ALP: 28.4, LIB: 26.5, GRN: 18.4, ONP: 14.4, SOC: 6.7, OTH: 5.6 },
  thomastown: { LIB: 27.5, ALP: 27.2, ONP: 20.5, SOC: 10.7, GRN: 10.1, OTH: 4.0 },
  essendon: { LIB: 30.2, ALP: 18.7, GRN: 15.9, IND: 15.5, ONP: 11.8, SOC: 7.9 },
  'st-albans': { ALP: 31.9, LIB: 25.7, ONP: 17.1, GRN: 10.9, SOC: 7.4, IND: 0.7, OTH: 6.3 },
  'albert-park': { LIB: 38.2, GRN: 22.5, ALP: 18.0, ONP: 9.6, IND: 7.7, SOC: 4.0 },
  prahran: { LIB: 38.5, GRN: 32.4, ALP: 12.5, ONP: 6.5, SOC: 5.0, OTH: 2.8 },
  niddrie: { LIB: 38.9, ALP: 22.7, ONP: 21.4, GRN: 9.0, SOC: 3.4, IND: 1.0, OTH: 3.6 },
  bundoora: { LIB: 32.7, ALP: 24.3, ONP: 17.9, GRN: 15.4, SOC: 3.7, IND: 2.8, OTH: 3.2 },
  ivanhoe: { LIB: 36.2, ALP: 21.9, GRN: 18.7, ONP: 10.1, IND: 6.4, SOC: 5.7, OTH: 1.0 },
  dandenong: { ALP: 35.6, LIB: 25.5, ONP: 16.7, GRN: 13.8, SOC: 3.0, IND: 1.6, OTH: 3.8 },
  melton: { ONP: 29.5, LIB: 27.3, ALP: 20.9, GRN: 11.0, SOC: 2.0, IND: 2.8, OTH: 6.5 },
};

/**
 * South Australia 2026, first preferences by district (ECSA's draft results of 9 April 2026, as tabled by
 * Antony Green). Others of 15% or more are the independents who won or ran close (Finniss, Kavel, Mount
 * Gambier, Stuart and the like).
 */
export const SA_2026_PRIMARY: Record<string, Record<string, number>> = {
  adelaide: { ALP: 42.6, ONP: 11.6, LIB: 21.3, GRN: 14.8, OTH: 9.7 },
  badcoe: { ALP: 49.0, ONP: 17.8, LIB: 13.8, GRN: 16.6, OTH: 2.8 },
  black: { ALP: 43.0, ONP: 18.7, LIB: 10.3, GRN: 12.2, IND: 15.8 },
  bragg: { ALP: 28.2, ONP: 9.1, LIB: 48.3, GRN: 13.3, OTH: 1.0 },
  chaffey: { ALP: 15.4, ONP: 33.9, LIB: 35.4, GRN: 4.6, OTH: 10.6 },
  cheltenham: { ALP: 47.8, ONP: 21.1, LIB: 9.2, GRN: 13.2, OTH: 8.7 },
  colton: { ALP: 44.2, ONP: 17.7, LIB: 24.3, GRN: 8.4, OTH: 5.3 },
  croydon: { ALP: 55.4, ONP: 12.7, LIB: 7.8, GRN: 11.6, OTH: 12.4 },
  davenport: { ALP: 48.6, ONP: 20.2, LIB: 14.8, GRN: 11.2, OTH: 5.2 },
  dunstan: { ALP: 37.9, ONP: 11.7, LIB: 28.3, GRN: 16.5, OTH: 5.7 },
  elder: { ALP: 50.2, ONP: 14.4, LIB: 18.1, GRN: 14.5, OTH: 2.9 },
  elizabeth: { ALP: 39.9, ONP: 33.3, LIB: 6.4, GRN: 10.4, OTH: 10.0 },
  enfield: { ALP: 45.9, ONP: 18.5, LIB: 14.9, GRN: 11.6, OTH: 9.2 },
  finniss: { ALP: 18.5, ONP: 22.9, LIB: 27.2, GRN: 6.3, IND: 25.2 },
  flinders: { ALP: 9.2, ONP: 28.2, LIB: 33.8, GRN: 3.6, IND: 25.3 },
  florey: { ALP: 47.3, ONP: 23.0, LIB: 9.4, GRN: 10.7, OTH: 9.7 },
  gibson: { ALP: 46.0, ONP: 14.7, LIB: 23.4, GRN: 12.5, OTH: 3.4 },
  giles: { ALP: 48.7, ONP: 33.2, LIB: 9.3, GRN: 5.4, OTH: 3.4 },
  hammond: { ALP: 27.0, ONP: 27.4, LIB: 22.3, GRN: 5.0, IND: 18.4 },
  hartley: { ALP: 36.8, ONP: 16.0, LIB: 29.7, GRN: 12.7, OTH: 4.9 },
  heysen: { ALP: 24.2, ONP: 16.2, LIB: 32.6, GRN: 21.9, OTH: 5.2 },
  'hurtle-vale': { ALP: 45.0, ONP: 26.8, LIB: 10.1, GRN: 9.6, OTH: 8.4 },
  kaurna: { ALP: 45.0, ONP: 26.9, LIB: 8.1, GRN: 11.8, OTH: 8.2 },
  kavel: { ALP: 23.5, ONP: 19.5, LIB: 19.9, GRN: 11.0, IND: 26.0 },
  king: { ALP: 42.6, ONP: 31.0, LIB: 12.1, GRN: 9.3, OTH: 4.9 },
  lee: { ALP: 43.7, ONP: 25.4, LIB: 16.0, GRN: 10.0, OTH: 4.9 },
  light: { ALP: 36.8, ONP: 34.5, LIB: 12.3, GRN: 9.1, OTH: 7.3 },
  mackillop: { ALP: 15.6, ONP: 35.3, LIB: 23.6, GRN: 3.6, IND: 22.0 },
  mawson: { ALP: 37.4, ONP: 26.1, LIB: 17.2, GRN: 12.8, OTH: 6.4 },
  morialta: { ALP: 40.6, ONP: 18.3, LIB: 25.2, GRN: 11.4, OTH: 4.5 },
  morphett: { ALP: 35.9, ONP: 15.2, LIB: 35.1, GRN: 10.3, OTH: 3.5 },
  'mount-gambier': { ALP: 15.0, ONP: 26.9, LIB: 12.5, GRN: 4.8, IND: 40.8 },
  narungga: { ALP: 15.6, ONP: 37.5, LIB: 22.5, GRN: 2.9, IND: 21.6 },
  newland: { ALP: 46.3, ONP: 24.8, LIB: 15.1, GRN: 8.9, OTH: 5.0 },
  ngadjuri: { ALP: 29.5, ONP: 34.9, LIB: 25.3, GRN: 4.7, OTH: 5.7 },
  playford: { ALP: 50.8, ONP: 24.2, LIB: 8.0, GRN: 9.0, OTH: 7.9 },
  'port-adelaide': { ALP: 39.3, ONP: 21.4, LIB: 7.3, GRN: 10.2, IND: 21.8 },
  ramsay: { ALP: 49.0, ONP: 28.0, LIB: 6.2, GRN: 8.1, OTH: 8.7 },
  reynell: { ALP: 44.1, ONP: 27.7, LIB: 8.2, GRN: 10.9, OTH: 9.1 },
  schubert: { ALP: 20.1, ONP: 22.8, LIB: 47.0, GRN: 7.0, OTH: 3.1 },
  stuart: { ALP: 8.9, ONP: 27.8, LIB: 17.1, GRN: 3.9, IND: 42.3 },
  taylor: { ALP: 39.7, ONP: 34.3, LIB: 8.1, GRN: 8.1, OTH: 9.8 },
  torrens: { ALP: 43.4, ONP: 20.7, LIB: 15.9, GRN: 14.4, OTH: 5.5 },
  unley: { ALP: 38.4, ONP: 9.4, LIB: 31.6, GRN: 13.7, OTH: 6.9 },
  waite: { ALP: 49.3, ONP: 11.9, LIB: 18.4, GRN: 16.2, OTH: 4.1 },
  'west-torrens': { ALP: 52.6, ONP: 18.0, LIB: 9.7, GRN: 17.2, OTH: 2.5 },
  wright: { ALP: 48.1, ONP: 28.5, LIB: 8.7, GRN: 8.6, OTH: 6.1 },
};
