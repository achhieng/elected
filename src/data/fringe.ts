// Minor parties that stand in some seats and take a small share of the vote there, but are not polled
// nationally (their votes count among "Others" in the polls): Canada's Marxist–Leninists, Communists,
// Christian Heritage, Rhinos and Libertarians, the provincial fringe, and America's Constitution Party,
// Party for Socialism and Liberation and Forward. Which seats each stands in is fixed (a share of seats,
// chosen by name), and its vote there is a little either side of its typical showing.
import type { Party } from './parties';

const fr = (id: string, name: string, short: string, color: string, econ: number, social: number, share: number, cover: number, founded: number, blurb: string): Party => ({
  id, name, short, abbr: id, color, bloc: 'other', founded, econ, social, blurb,
  factions: [{ id: 'main', name: `${short} members`, econ, social, share: 1 }],
  issues: { economy: 0.5, health: 0.3, education: 0.3, climate: 0, housing: 0.3, immigration: 0.2, crime: 0.2, defence: 0, transport: 0.1, welfare: 0.2 },
  fringe: { share, cover },
});

export const CA_FED_FRINGE: Party[] = [
  fr('MLPC', 'Marxist–Leninist Party of Canada', 'Marxist–Leninists', '#8b0000', -10, -4, 0.15, 0.2, 1970, 'The Marxist–Leninist Party, standing candidates in dozens of ridings at every election since 1972.'),
  fr('COMM', 'Communist Party of Canada', 'Communists', '#c8102e', -10, -6, 0.25, 0.08, 1921, 'Canada’s oldest socialist party, founded in Guelph in 1921.'),
  fr('CHP', 'Christian Heritage Party of Canada', 'Christian Heritage', '#6b2c91', 4, 9, 0.6, 0.07, 1987, 'A social-conservative party standing on Christian principles.'),
  fr('RHINO', 'Parti Rhinocéros Party', 'Rhinoceros', '#666666', 0, 0, 0.45, 0.07, 2006, 'The satirical party that promises to keep none of its promises.'),
  fr('LPCAN', 'Libertarian Party of Canada', 'Libertarians', '#d4a017', 9, -4, 0.5, 0.05, 1973, 'Smaller government and personal liberty.'),
  fr('APP', 'Animal Protection Party of Canada', 'Animal Protection', '#2e8b57', -3, -5, 0.35, 0.05, 2005, 'A party for animal welfare and the environment.'),
];
export const CA_PROV_FRINGE: Record<string, Party[]> = {
  ON: [
    fr('NBP', 'New Blue Party of Ontario', 'New Blue', '#1c2e6b', 7, 8, 2.0, 0.85, 2020, 'A populist-conservative party founded by former PC MPP Jim Karahalios.'),
    fr('ONTP', 'Ontario Party', 'Ontario Party', '#3b7dd8', 6, 9, 1.0, 0.45, 2018, 'A social-conservative and populist party.'),
  ],
  QC: [
    fr('PVQ', 'Parti vert du Québec', 'Verts', '#3d9b35', -4, -6, 1.2, 0.6, 2001, 'Québec’s Greens.'),
    fr('CQ', 'Climat Québec', 'Climat Québec', '#1aa36b', -4, -4, 0.8, 0.3, 2021, 'A sovereigntist party for climate action.'),
  ],
  BC: [fr('LBC', 'BC Libertarian Party', 'Libertarians', '#d4a017', 9, -4, 0.7, 0.2, 1986, 'British Columbia’s Libertarians.'), fr('CHPBC', 'Christian Heritage Party of BC', 'Christian Heritage', '#6b2c91', 4, 9, 0.8, 0.1, 1985, 'A social-conservative party.')],
  AB: [fr('WLC', 'Wildrose Loyalty Coalition', 'Wildrose Loyalty', '#2a6b3c', 7, 6, 1.5, 0.3, 2020, 'An Alberta-autonomy party.'), fr('RPA', 'Republican Party of Alberta', 'Republicans', '#7a1c1c', 8, 7, 2.0, 0.15, 2023, 'An Alberta-separatist party.')],
  SK: [fr('BUFF', 'Buffalo Party of Saskatchewan', 'Buffalo', '#6b4c2a', 7, 6, 2.0, 0.3, 2020, 'A Western-autonomy party.'), fr('PCSK', 'Progressive Conservative Party of Saskatchewan', 'PCs', '#1a4782', 4, 2, 1.0, 0.3, 1905, 'The old provincial PCs, overtaken by the Saskatchewan Party.')],
  MB: [fr('KEY', 'Keystone Party of Manitoba', 'Keystone', '#5b3a8c', 7, 7, 1.0, 0.2, 2019, 'A rural populist party.')],
  NB: [fr('KISS', 'KISS NB', 'KISS', '#888888', 5, 3, 0.6, 0.15, 2020, 'A small provincial party.')],
  NS: [fr('ATL', 'Atlantica Party', 'Atlantica', '#2f5f8a', 7, 3, 0.8, 0.15, 2016, 'A small-government Atlantic regionalist party.')],
  PE: [fr('ISL', 'Island Party of Prince Edward Island', 'Island Party', '#7a7a2a', 3, 3, 1.0, 0.2, 2015, 'A small Island party.')],
  NL: [],
};
export const US_FRINGE: Party[] = [
  fr('CST', 'Constitution Party', 'Constitution', '#7a3b12', 7, 9, 0.9, 0.12, 1992, 'A paleoconservative party, on the ballot in a dozen states.'),
  fr('PSL', 'Party for Socialism and Liberation', 'Socialism and Liberation', '#c8102e', -10, -7, 0.6, 0.05, 2004, 'A revolutionary socialist party.'),
  fr('FWD', 'Forward Party', 'Forward', '#6a4fbf', 0, -1, 1.5, 0.03, 2022, 'A centrist reform party for open primaries and ranked-choice voting.'),
];

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};
/** Does this minor party stand in this seat? */
export const standsIn = (p: Party | undefined, seatId: string) => !!p?.fringe && !p.defunct && hash(`${seatId}|${p.id}`) < p.fringe.cover;
/** Its vote there: a little either side of its usual showing. */
export const fringeVote = (p: Party, seatId: string) => p.fringe!.share * (0.5 + hash(`${p.id}|${seatId}|v`));
