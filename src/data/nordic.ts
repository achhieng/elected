// The Nordic parliaments: Norway's Storting (169 members, 19 constituencies, elected September 2025),
// Sweden's Riksdag (349 members, 29 constituencies, elected September 2026) and Denmark's Folketing
// (179 members: 175 from ten storkredse, two each from Greenland and the Faroe Islands, elected March
// 2026). Each is elected by party-list proportional representation in multi-member constituencies,
// with levelling seats (see engine/listpr.ts), and each governs by coalitions and blocs.
//
// Ids reuse the game's two main slots: ALP is the main party of the centre-left (Labour, the Social
// Democrats) and LIB the main party of the right (the Progress Party, the Moderates, Venstre). The other
// parties are polled in their own right.
//
// Sources: valgresultat.no and the Storting (2025); Valmyndigheten and the Riksdag (2026); Danmarks
// Statistik and the Folketing (2026); the members' lists on Wikipedia (December 2026); Statistics
// Norway, Statistics Sweden and Statistics Denmark; the three governments' 2026 budgets.
import type { Party, Faction } from './parties';
import type { StartingLaw } from './australia';
import type { SeatData } from '../engine/types';
import type { GeoData } from './geo';
import { build, common, L, type Spec } from './smallStates';
import noSeats from './nordic/noSeats.json';
import seSeats from './nordic/seSeats.json';
import dkSeats from './nordic/dkSeats.json';
import noGeo from './nordic/noGeo.json';
import seGeo from './nordic/seGeo.json';
import dkGeo from './nordic/dkGeo.json';
import fiSeats from './nordic/fiSeats.json';
import khSeats from './nordic/khSeats.json';
import fiGeo from './nordic/fiGeo.json';
import khGeo from './nordic/khGeo.json';

/** The list-PR nations (the three Scandinavian kingdoms, Finland, and Cambodia, which shares their electoral machinery). */
export type NordicId = 'no' | 'se' | 'dk' | 'fi' | 'kh';
export const NORDIC_IDS: NordicId[] = ['no', 'se', 'dk', 'fi', 'kh'];
export const NORDIC_SEATS: Record<NordicId, SeatData[]> = { no: noSeats as unknown as SeatData[], se: seSeats as unknown as SeatData[], dk: dkSeats as unknown as SeatData[], fi: fiSeats as unknown as SeatData[], kh: khSeats as unknown as SeatData[] };
export const NORDIC_GEO: Record<NordicId, GeoData> = { no: noGeo as unknown as GeoData, se: seGeo as unknown as GeoData, dk: dkGeo as unknown as GeoData, fi: fiGeo as unknown as GeoData, kh: khGeo as unknown as GeoData };

const f = (id: string, name: string, econ: number, social: number, share: number, color?: string): Faction => ({ id, name, econ, social, share, ...(color ? { color } : {}) });
const LEFT = { economy: 0.5, health: 0.9, education: 0.8, climate: 0.6, housing: 0.8, immigration: 0.2, crime: 0.3, defence: 0.4, transport: 0.6, welfare: 0.9 };
const RIGHT = { economy: 0.9, health: 0.5, education: 0.5, climate: -0.2, housing: 0.5, immigration: 0.7, crime: 0.9, defence: 0.8, transport: 0.5, welfare: -0.4 };
const POP = { economy: 0.6, health: 0.6, education: 0.3, climate: -0.8, housing: 0.4, immigration: 1, crime: 1, defence: 0.6, transport: 0.6, welfare: 0.3 };
const CENTRE = { economy: 0.8, health: 0.7, education: 0.7, climate: 0.5, housing: 0.6, immigration: 0.4, crime: 0.6, defence: 0.7, transport: 0.6, welfare: 0.4 };
const GREEN = { economy: 0, health: 0.6, education: 0.7, climate: 1, housing: 0.7, immigration: 0.4, crime: -0.2, defence: 0.2, transport: 0.9, welfare: 0.7 };
const FARM = { economy: 0.6, health: 0.8, education: 0.5, climate: -0.2, housing: 0.5, immigration: 0.4, crime: 0.5, defence: 0.6, transport: 0.9, welfare: 0.5 };
const CHRIST = { economy: 0.5, health: 0.9, education: 0.7, climate: 0.3, housing: 0.5, immigration: 0.3, crime: 0.6, defence: 0.6, transport: 0.3, welfare: 0.6 };
const SOCIALIST = { economy: 0.2, health: 1, education: 0.8, climate: 0.7, housing: 1, immigration: 0.1, crime: 0, defence: -0.2, transport: 0.6, welfare: 1 };
const LIBERAL = { economy: 1, health: 0.4, education: 0.9, climate: 0.6, housing: 0.6, immigration: 0.2, crime: 0.3, defence: 0.7, transport: 0.4, welfare: -0.3 };

type P = Omit<Party, 'factions' | 'issues'> & { factions?: Faction[]; issues?: Record<string, number> };
const party = (x: P, issues: Record<string, number>, factions?: Faction[]): Party => ({
  ...x,
  issues: x.issues ?? issues,
  factions: factions ?? [f('main', `${x.short} mainstream`, x.econ, x.social, 0.6), f('wing', `${x.short} activists`, x.econ + (x.econ < 0 ? -1.5 : 1.5), x.social + (x.social < 0 ? -1.5 : 1.5), 0.4)],
});

// ================================================================ Norway
const NO_PARTIES: Party[] = [
  party({ id: 'ALP', abbr: 'Ap', name: 'Labour Party', short: 'Labour', color: '#e4202f', bloc: 'labor', founded: 1887, econ: -2.5, social: -2.5,
    blurb: 'Arbeiderpartiet: the party of Gerhardsen, Brundtland and Stoltenberg, governing alone under Jonas Gahr Støre since the Centre Party left in February 2025, and re-elected in September 2025 with Jens Stoltenberg back as finance minister.' }, LEFT,
    [f('soc', 'Social Democrats', -3, -2.5, 0.55, '#b3141f'), f('lo', 'Trade Unionists (LO)', -4, -1, 0.25, '#ff6670'), f('mod', 'Moderniser Wing', -0.5, -3, 0.2, '#7d0c14')]),
  party({ id: 'LIB', abbr: 'FrP', name: 'Progress Party', short: 'Progress', color: '#024f7f', bloc: 'coalition', founded: 1973, econ: 5.5, social: 5.5,
    blurb: 'Fremskrittspartiet: lower taxes and fuel duties, much less immigration and a tougher line on crime. Under Sylvi Listhaug it more than doubled its seats in 2025 and became the largest party of the right, and the Official Opposition.' }, POP,
    [f('pop', 'Populist Wing', 4.5, 7, 0.55, '#013a5e'), f('lib', 'Liberal Wing', 7, 3, 0.45, '#3c86b8')]),
  party({ id: 'HOY', abbr: 'H', name: 'Conservative Party', short: 'Høyre', color: '#1e5aa8', bloc: 'right', founded: 1884, econ: 4.5, social: 1.5, ownPoll: true,
    blurb: 'Høyre: the party of Erna Solberg, prime minister 2013–21. After its worst result in decades in 2025 it chose Ine Eriksen Søreide as leader in 2026.' }, RIGHT),
  party({ id: 'SV', abbr: 'SV', name: 'Socialist Left Party', short: 'SV', color: '#b4004b', bloc: 'labor', founded: 1975, econ: -6.5, social: -5.5, ownPoll: true,
    blurb: 'Sosialistisk Venstreparti, led by Kirsti Bergstø: welfare, equality and climate, and the budget partner Labour needs.' }, SOCIALIST),
  party({ id: 'SP', abbr: 'Sp', name: 'Centre Party', short: 'Centre', color: '#2e8b3a', bloc: 'centre', founded: 1920, econ: -0.5, social: 3, ownPoll: true,
    blurb: 'Senterpartiet: the party of the farms, the districts and Norway outside the EU. Trygve Slagsvold Vedum took it out of government in January 2025 over EU energy rules; it lost nineteen seats that September.' }, FARM),
  party({ id: 'RODT', abbr: 'R', name: 'Red Party', short: 'Red', color: '#8b0000', bloc: 'labor', founded: 2007, econ: -8.5, social: -5, ownPoll: true,
    blurb: 'Rødt, led by Marie Sneve Martinussen: the party of the radical left, against privatisation and for taxing the rich.' }, SOCIALIST),
  party({ id: 'GRN', abbr: 'MDG', name: 'Green Party', short: 'Greens', color: '#5fa832', bloc: 'greens', founded: 1988, econ: -3, social: -6,
    blurb: 'Miljøpartiet De Grønne, led by Arild Hermstad: an end to new oil exploration, and its best result yet in 2025 with eight seats.' }, GREEN),
  party({ id: 'KRF', abbr: 'KrF', name: 'Christian Democratic Party', short: 'KrF', color: '#ffbf00', bloc: 'right', founded: 1933, econ: 0.5, social: 6, ownPoll: true,
    blurb: 'Kristelig Folkeparti, led by Ida Lindtveit Røse: Christian values, families and foreign aid, strongest in the south and west.' }, CHRIST),
  party({ id: 'VENS', abbr: 'V', name: 'Liberal Party', short: 'Venstre', color: '#00807a', bloc: 'centre', founded: 1884, econ: 2, social: -4, ownPoll: true,
    blurb: 'Venstre, Norway’s oldest party, led by Guri Melby: liberal, green and urban; three seats in 2025.' }, LIBERAL),
];
// ================================================================ Sweden
const SE_PARTIES: Party[] = [
  party({ id: 'ALP', abbr: 'S', name: 'Social Democratic Party', short: 'Social Democrats', color: '#e8112d', bloc: 'labor', founded: 1889, econ: -2.5, social: -2.5,
    blurb: 'Socialdemokraterna: the party of Branting, Erlander and Palme, the largest party in every election since 1917. Magdalena Andersson led the opposition to a narrow majority in September 2026, but could not form a government.' }, LEFT,
    [f('soc', 'Social Democrats', -3, -2.5, 0.55, '#b30d22'), f('lo', 'LO Trade Unionists', -4, -1, 0.25, '#ff6678'), f('mod', 'Modernisers', -0.5, -3, 0.2, '#7d0918')]),
  party({ id: 'LIB', abbr: 'M', name: 'Moderate Party', short: 'Moderates', color: '#1b49dd', bloc: 'coalition', founded: 1904, econ: 5, social: 2,
    blurb: 'Moderaterna: lower taxes on work, law and order, and NATO. Ulf Kristersson has been prime minister since 2022, re-elected by the Riksdag on 30 November 2026 at the head of a minority government.' }, RIGHT,
    [f('lib', 'Liberal Conservatives', 5.5, 1, 0.6, '#12318f'), f('cons', 'National Conservatives', 4.5, 4.5, 0.4, '#6c8fff')]),
  party({ id: 'SD', abbr: 'SD', name: 'Sweden Democrats', short: 'Sweden Democrats', color: '#dddd00', bloc: 'right', founded: 1988, econ: 3, social: 8, ownPoll: true,
    blurb: 'Sverigedemokraterna, led by Jimmie Åkesson: much less immigration, tougher sentences. It supported the Kristersson government from outside under the Tidö Agreement and does again.' }, POP),
  party({ id: 'VANS', abbr: 'V', name: 'Left Party', short: 'Left', color: '#af0000', bloc: 'labor', founded: 1917, econ: -8, social: -5.5, ownPoll: true,
    blurb: 'Vänsterpartiet, led by Nooshi Dadgostar: renters, welfare without profit-making, and equality. Thirty seats in 2026, its best in a generation.' }, SOCIALIST),
  party({ id: 'CEN', abbr: 'C', name: 'Centre Party', short: 'Centre', color: '#009933', bloc: 'centre', founded: 1913, econ: 3, social: -3, ownPoll: true,
    blurb: 'Centerpartiet, led by Elisabeth Thand Ringqvist: liberal, rural and green. It campaigned with Andersson’s bloc in 2026, then let Kristersson’s government through.' }, { ...LIBERAL, transport: 0.8, climate: 0.7 }),
  party({ id: 'KD', abbr: 'KD', name: 'Christian Democrats', short: 'Christian Democrats', color: '#000077', bloc: 'right', founded: 1964, econ: 3.5, social: 5, ownPoll: true,
    blurb: 'Kristdemokraterna, led by Ebba Busch, Deputy Prime Minister: families, healthcare and the countryside.' }, CHRIST),
  party({ id: 'GRN', abbr: 'MP', name: 'Green Party', short: 'Greens', color: '#83cf39', bloc: 'greens', founded: 1981, econ: -3, social: -6,
    blurb: 'Miljöpartiet de gröna, with spokespersons Amanda Lind and Daniel Helldén: climate, nature and an open Sweden; 22 seats in 2026.' }, GREEN),
  party({ id: 'LIBS', abbr: 'L', name: 'Liberals', short: 'Liberals', color: '#3399ff', bloc: 'centre', founded: 1934, econ: 3, social: -3.5, ownPoll: true,
    blurb: 'Liberalerna, led by Simona Mohamsson: schools, integration and Europe; a partner in Kristersson’s government since 2022.' }, LIBERAL),
];
// ================================================================ Denmark
const DK_PARTIES: Party[] = [
  party({ id: 'ALP', abbr: 'A', name: 'Social Democrats', short: 'Social Democrats', color: '#c8102e', bloc: 'labor', founded: 1871, econ: -2, social: 0,
    blurb: 'Socialdemokratiet: Mette Frederiksen’s party, in government since 2019. It fell to 21.9% in March 2026, its lowest since 1903, but Frederiksen formed her third government in June.' }, { ...LEFT, immigration: 0.6 },
    [f('soc', 'Social Democrats', -2, 0, 0.6, '#9c0c23'), f('left', 'Left Social Democrats', -4, -3, 0.25, '#ff5c74'), f('right', 'Right-wing Social Democrats', 0, 2, 0.15, '#6b0818')]),
  party({ id: 'LIB', abbr: 'V', name: 'Venstre', short: 'Venstre', color: '#1c4f9c', bloc: 'coalition', founded: 1870, econ: 5, social: 2,
    blurb: 'Venstre, Danmarks Liberale Parti: the farmers’ liberals, the party of Anders Fogh Rasmussen. Troels Lund Poulsen leads the blue opposition.' }, RIGHT),
  party({ id: 'GRN', abbr: 'F', name: 'Green Left', short: 'SF', color: '#e07ea8', bloc: 'greens', founded: 1959, econ: -4.5, social: -4.5,
    blurb: 'Socialistisk Folkeparti, led by Pia Olsen Dyhr: second largest party since March 2026, and in government with the Social Democrats.' }, { ...GREEN, welfare: 0.9 }),
  party({ id: 'LA', abbr: 'I', name: 'Liberal Alliance', short: 'Liberal Alliance', color: '#21c5e5', bloc: 'right', founded: 2007, econ: 8, social: -1, ownPoll: true,
    blurb: 'Liberal Alliance, led by Alex Vanopslagh: lower taxes, smaller government and freedom of choice.' }, LIBERAL),
  party({ id: 'DF', abbr: 'O', name: 'Danish People’s Party', short: 'DF', color: '#eac73e', bloc: 'right', founded: 1995, econ: 0, social: 8, ownPoll: true,
    blurb: 'Dansk Folkeparti, led by Morten Messerschmidt: Denmark first, less immigration and the welfare state for the Danes. Back to sixteen seats in 2026.' }, POP),
  party({ id: 'MOD', abbr: 'M', name: 'Moderates', short: 'Moderates', color: '#842990', bloc: 'centre', founded: 2022, econ: 2, social: 0, ownPoll: true,
    blurb: 'Moderaterne, Lars Løkke Rasmussen’s centrist party, in government across the blocs since 2022 and the kingmaker of 2026.' }, CENTRE),
  party({ id: 'KF', abbr: 'C', name: 'Conservative People’s Party', short: 'Conservatives', color: '#00583c', bloc: 'right', founded: 1915, econ: 5, social: 3, ownPoll: true,
    blurb: 'Det Konservative Folkeparti, led by Mona Juul: law and order, defence and lower taxes.' }, RIGHT),
  party({ id: 'EL', abbr: 'Ø', name: 'Red–Green Alliance', short: 'Enhedslisten', color: '#d0004d', bloc: 'labor', founded: 1989, econ: -8.5, social: -6, ownPoll: true,
    blurb: 'Enhedslisten, with Pelle Dragsted as political spokesperson: socialist, green and outside government, supporting it from the left.' }, SOCIALIST),
  party({ id: 'RV', abbr: 'B', name: 'Danish Social Liberal Party', short: 'Radikale', color: '#733280', bloc: 'centre', founded: 1905, econ: 1, social: -5, ownPoll: true,
    blurb: 'Radikale Venstre, led by Martin Lidegaard: social-liberal, pro-European and green; back in government in 2026.' }, LIBERAL),
  party({ id: 'DD', abbr: 'Æ', name: 'Denmark Democrats', short: 'Denmark Democrats', color: '#7a1898', bloc: 'right', founded: 2022, econ: 2, social: 7, ownPoll: true,
    blurb: 'Danmarksdemokraterne, Inger Støjberg’s party of the countryside and a tough line on immigration.' }, { ...POP, transport: 0.9 }),
  party({ id: 'ALT', abbr: 'Å', name: 'The Alternative', short: 'Alternativet', color: '#2b8738', bloc: 'greens', founded: 2013, econ: -4, social: -6, ownPoll: true,
    blurb: 'Alternativet, led by Franciska Rosenkilde: green transition first; it supports the government from outside.' }, GREEN),
  party({ id: 'BP', abbr: 'H', name: 'Citizens’ Party', short: 'Borgernes Parti', color: '#0b3d91', bloc: 'right', founded: 2024, econ: 4, social: 7, ownPoll: true,
    blurb: 'Borgernes Parti, founded by Lars Boje Mathiesen: four seats in 2026, three of whom have since left it.' }, POP),
  party({ id: 'JF', abbr: 'JF', name: 'Social Democratic Party (Faroe Islands)', short: 'Javnaðarflokkurin', color: '#e30613', bloc: 'other', founded: 1925, econ: -2, social: -1, ownPoll: true, states: ['FO'],
    blurb: 'Javnaðarflokkurin, the Faroese social democrats; Sjúrður Skaale sits in the Folketing and supports Frederiksen.' }, LEFT),
  party({ id: 'SAMB', abbr: 'SP', name: 'Union Party (Faroe Islands)', short: 'Sambandsflokkurin', color: '#0072bc', bloc: 'other', founded: 1906, econ: 3, social: 2, ownPoll: true, states: ['FO'],
    blurb: 'Sambandsflokkurin: the Faroese unionists, for keeping the islands in the Danish Realm.' }, RIGHT),
  party({ id: 'IA', abbr: 'IA', name: 'Inuit Ataqatigiit', short: 'Inuit Ataqatigiit', color: '#c4161c', bloc: 'other', founded: 1976, econ: -3, social: -2, ownPoll: true, states: ['GL'],
    blurb: 'Inuit Ataqatigiit, Greenland’s democratic socialists; Naaja Nathanielsen sits in the Folketing.' }, LEFT),
  party({ id: 'NAL', abbr: 'N', name: 'Naleraq', short: 'Naleraq', color: '#ffa500', bloc: 'other', founded: 2014, econ: 1, social: 1, ownPoll: true, states: ['GL'],
    blurb: 'Naleraq: Greenland’s party of fast independence; Qarsoq Høegh-Dam sits in the Folketing.' }, CENTRE),
];
// ================================================================ Finland
const FI_PARTIES: Party[] = [
  party({ id: 'ALP', abbr: 'SDP', name: 'Social Democratic Party', short: 'SDP', color: '#e11931', bloc: 'labor', founded: 1899, econ: -2.5, social: -2,
    blurb: 'Suomen Sosialidemokraattinen Puolue: the party of Tanner, Koivisto, Lipponen and Sanna Marin. Antti Lindtman has led it since 2023 and has led the polls through most of the Orpo government’s spending cuts.' }, LEFT,
    [f('soc', 'Social Democrats', -3, -2, 0.55, '#b3121f'), f('sak', 'Trade Unionists (SAK)', -4, 0, 0.3, '#ff6670'), f('mod', 'Moderniser Wing', -0.5, -3, 0.15, '#7d0c14')]),
  party({ id: 'LIB', abbr: 'KOK', name: 'National Coalition Party', short: 'National Coalition', color: '#006288', bloc: 'coalition', founded: 1918, econ: 5.5, social: 1,
    blurb: 'Kansallinen Kokoomus: the liberal-conservative party of business, NATO and balanced books. Petteri Orpo won the 2023 election and governs with the Finns Party, the Swedish People’s Party and the Christian Democrats.' }, RIGHT,
    [f('lib', 'Liberal Wing', 5.5, -1.5, 0.5, '#00435e'), f('cons', 'Conservative Wing', 5.5, 3.5, 0.5, '#4d9bbd')]),
  party({ id: 'PS', abbr: 'PS', name: 'Finns Party', short: 'Finns', color: '#f2c100', bloc: 'right', founded: 1995, econ: 2.5, social: 8, ownPoll: true,
    blurb: 'Perussuomalaiset, led by Riikka Purra, the finance minister: much less immigration, cheaper fuel and scepticism of the EU. Second in 2023 with 46 seats; in government it has had to carry the cuts.' }, POP),
  party({ id: 'KESK', abbr: 'KESK', name: 'Centre Party', short: 'Centre', color: '#349a2b', bloc: 'centre', founded: 1906, econ: 1, social: 3, ownPoll: true,
    blurb: 'Suomen Keskusta: the old agrarian party of Kekkonen, strongest in the north and east. Antti Kaikkonen has led it in opposition since 2024.' }, FARM),
  party({ id: 'GRN', abbr: 'VIHR', name: 'Green League', short: 'Greens', color: '#61bf1a', bloc: 'greens', founded: 1987, econ: -2, social: -6,
    blurb: 'Vihreä liitto, led by Sofia Virta: climate, nature and education; strongest in Helsinki and the university cities.' }, GREEN),
  party({ id: 'VAS', abbr: 'VAS', name: 'Left Alliance', short: 'Left Alliance', color: '#f00a64', bloc: 'labor', founded: 1990, econ: -7, social: -5.5, ownPoll: true,
    blurb: 'Vasemmistoliitto: Li Andersson’s record personal vote in the 2024 European election lifted it; Minja Koskela has led it since.' }, SOCIALIST),
  party({ id: 'SFP', abbr: 'SFP', name: 'Swedish People’s Party', short: 'SFP', color: '#d9a441', bloc: 'centre', founded: 1906, econ: 3, social: -3, ownPoll: true,
    blurb: 'Svenska folkpartiet (RKP), led by Anders Adlercreutz: the party of Swedish-speaking Finland, in almost every government since 1979.' }, LIBERAL),
  party({ id: 'KD', abbr: 'KD', name: 'Christian Democrats', short: 'Christian Democrats', color: '#2b67c9', bloc: 'right', founded: 1958, econ: 1.5, social: 6.5, ownPoll: true,
    blurb: 'Kristillisdemokraatit, led by Sari Essayah, the agriculture minister: families, values and the countryside.' }, CHRIST),
  party({ id: 'LIIK', abbr: 'LIIK', name: 'Movement Now', short: 'Movement Now', color: '#ae2375', bloc: 'centre', founded: 2018, econ: 5, social: -1, ownPoll: true,
    blurb: 'Liike Nyt: the businessman Harry “Hjallis” Harkimo’s market-liberal movement, one seat in Uusimaa.' }, LIBERAL),
  party({ id: 'ALAND', abbr: 'ÅL', name: 'For Åland', short: 'For Åland', color: '#c8102e', bloc: 'other', founded: 1948, econ: 2, social: -1, ownPoll: true, states: ['AX'],
    blurb: 'För Åland: the joint list of the autonomous Åland Islands, whose one member (Mats Löfström) sits with the Swedish parliamentary group.' }, CENTRE),
];
// ================================================================ Cambodia
const AUTH = { economy: 0.9, health: 0.5, education: 0.5, climate: 0, housing: 0.4, immigration: 0.3, crime: 0.9, defence: 1, transport: 0.9, welfare: 0.4 };
const KH_PARTIES: Party[] = [
  party({ id: 'LIB', abbr: 'CPP', name: 'Cambodian People’s Party', short: 'CPP', color: '#1e4d9b', bloc: 'coalition', founded: 1951, econ: 2, social: 7,
    blurb: 'Kanakpak Pracheachon Kâmpuchéa: in power since 1979. Hun Sen handed the premiership to his son Hun Manet in August 2023 and remains party president and President of the Senate. It holds 120 of the 125 seats, the courts, the army and the election committee.' }, AUTH,
    [f('hun', 'Hun family network', 2, 7.5, 0.6, '#12336b'), f('tech', 'Technocrats', 3.5, 4, 0.25, '#5b86c9'), f('old', 'Old guard', 0.5, 8, 0.15, '#0b2247')]),
  party({ id: 'ALP', abbr: 'CLP', name: 'Candlelight Party', short: 'Candlelight', color: '#f08a24', bloc: 'labor', founded: 1995, econ: -1.5, social: -4,
    blurb: 'Kanakpak Phleung Tien: Sam Rainsy’s old party, revived after the courts dissolved the CNRP in 2017. It took 22% at the 2022 commune elections, then was struck off the 2023 ballot over a missing registration document. Its leaders face lawsuits, arrests and inducements to defect.' }, { ...LEFT, crime: 0.2, economy: 0.7 },
    [f('ref', 'Reformists', -1.5, -4, 0.5, '#c46a10'), f('rain', 'Sam Rainsy loyalists', -2, -5, 0.3, '#ffb866'), f('prag', 'Pragmatists', 0, -2, 0.2, '#8a4a0b')]),
  party({ id: 'FUN', abbr: 'FUN', name: 'FUNCINPEC', short: 'FUNCINPEC', color: '#f6d50e', bloc: 'right', founded: 1981, econ: 1, social: 4, ownPoll: true,
    blurb: 'The royalist party of Norodom Sihanouk and Ranariddh, winner of the 1993 election. Under Prince Norodom Chakravuth it took five seats in 2023 with the main opposition off the ballot, and votes with the government.' }, CENTRE),
  party({ id: 'NPP', abbr: 'NPP', name: 'Nation Power Party', short: 'Nation Power', color: '#2a9d8f', bloc: 'labor', founded: 2023, econ: -1, social: -3, ownPoll: true,
    blurb: 'Founded in 2023 by former Candlelight figures. Its president, Sun Chanthy, was arrested in 2024 on incitement charges.' }, LEFT),
  party({ id: 'KWP', abbr: 'KWP', name: 'Khmer Will Party', short: 'Khmer Will', color: '#8e44ad', bloc: 'labor', founded: 2018, econ: -0.5, social: -3, ownPoll: true,
    blurb: 'Led by Kong Monika: a small registered opposition party that lent Candlelight its ballot line for the 2024 Senate election.' }, LEFT),
  party({ id: 'KNUP', abbr: 'KNUP', name: 'Khmer National United Party', short: 'KNUP', color: '#7a5c2e', bloc: 'right', founded: 2016, econ: 1, social: 3, ownPoll: true,
    blurb: 'Nhek Bun Chhay’s breakaway from FUNCINPEC; third in 2023 with 1.7% and no seats.' }, CENTRE),
  party({ id: 'GRN', abbr: 'GDP', name: 'Grassroots Democratic Party', short: 'Grassroots Democrats', color: '#4caf50', bloc: 'greens', founded: 2015, econ: -1, social: -4,
    blurb: 'Founded by civil-society figures around the murdered analyst Kem Ley: local democracy, clean government and the environment.' }, GREEN),
];
export const NORDIC_PARTIES: Record<NordicId, Party[]> = { no: NO_PARTIES, se: SE_PARTIES, dk: DK_PARTIES, fi: FI_PARTIES, kh: KH_PARTIES };

// ================================================================ the blocs and the governments
export interface NordicGov {
  /** the side in office: 'labor' when the ALP slot leads it */
  government: 'labor' | 'coalition';
  govType: 'majority' | 'minority';
  /** the lead party's partners in cabinet, and the parties that give it confidence and budgets */
  partners: string[];
  support: string[];
  govSince: string;
  leaderSince: string;
  cabinet: string;
  /** the two blocs, each led by its first party, and the parties of neither */
  left: string[];
  right: string[];
  leftName: string;
  rightName: string;
}
export const NORDIC_GOV: Record<NordicId, NordicGov> = {
  no: { government: 'labor', govType: 'minority', partners: [], support: ['SV', 'SP', 'RODT', 'GRN'], govSince: '2025-02-04', leaderSince: '2014-06-14', cabinet: 'Støre’s Cabinet', left: ['ALP', 'SV', 'SP', 'RODT', 'GRN'], right: ['LIB', 'HOY', 'KRF', 'VENS'], leftName: 'Red–Green', rightName: 'Non-Socialist' },
  se: { government: 'coalition', govType: 'minority', partners: ['KD', 'LIBS'], support: ['SD', 'CEN'], govSince: '2026-11-30', leaderSince: '2017-10-01', cabinet: 'Kristersson Cabinet', left: ['ALP', 'VANS', 'GRN', 'CEN'], right: ['LIB', 'SD', 'KD', 'LIBS'], leftName: 'Andersson’s Bloc', rightName: 'Tidö Bloc' },
  fi: { government: 'coalition', govType: 'majority', partners: ['PS', 'SFP', 'KD'], support: [], govSince: '2023-06-20', leaderSince: '2016-06-11', cabinet: 'Orpo Cabinet', left: ['ALP', 'VAS', 'GRN'], right: ['LIB', 'PS', 'SFP', 'KD'], leftName: 'Red–Green Opposition', rightName: 'Orpo Coalition' },
  kh: { government: 'coalition', govType: 'majority', partners: [], support: ['FUN'], govSince: '2023-08-22', leaderSince: '2023-08-22', cabinet: 'Hun Manet Cabinet', left: ['ALP', 'NPP', 'KWP', 'GRN'], right: ['LIB', 'FUN', 'KNUP'], leftName: 'Democratic Opposition', rightName: 'CPP And Allies' },
  dk: { government: 'labor', govType: 'minority', partners: ['GRN', 'MOD', 'RV'], support: ['EL', 'ALT', 'JF', 'IA'], govSince: '2026-06-03', leaderSince: '2015-06-28', cabinet: 'Frederiksen III', left: ['ALP', 'GRN', 'EL', 'RV', 'ALT', 'JF', 'IA'], right: ['LIB', 'LA', 'DF', 'KF', 'DD', 'BP', 'SAMB'], leftName: 'Red Bloc', rightName: 'Blue Bloc' },
};
/** The leaders in office (December 2026), by party: the name as the member lists have it. */
export const NORDIC_LEADERS: Record<NordicId, Record<string, string>> = {
  no: { ALP: 'Jonas Gahr Støre', LIB: 'Sylvi Listhaug', HOY: 'Ine Marie Eriksen Søreide', SV: 'Kirsti Bergstø', SP: 'Trygve Slagsvold Vedum', RODT: 'Marie Sneve Martinussen', GRN: 'Arild Hermstad', KRF: 'Ida Lindtveit Røse', VENS: 'Guri Melby' },
  se: { ALP: 'Magdalena Andersson', LIB: 'Ulf Kristersson', SD: 'Jimmie Åkesson', VANS: 'Nooshi Dadgostar', CEN: 'Elisabeth Thand Ringqvist', KD: 'Ebba Busch', GRN: 'Amanda Lind', LIBS: 'Simona Mohamsson' },
  dk: { ALP: 'Mette Frederiksen', LIB: 'Troels Lund Poulsen', GRN: 'Pia Olsen Dyhr', LA: 'Alex Vanopslagh', DF: 'Morten Messerschmidt', MOD: 'Lars Løkke Rasmussen', KF: 'Mona Juul', EL: 'Pelle Dragsted', RV: 'Martin Lidegaard', DD: 'Inger Støjberg', ALT: 'Franciska Rosenkilde', BP: 'Lars Boje Mathiesen' },
  fi: { ALP: 'Antti Lindtman', LIB: 'Petteri Orpo', PS: 'Riikka Purra', KESK: 'Antti Kaikkonen', GRN: 'Sofia Virta', VAS: 'Minja Koskela', SFP: 'Anders Adlercreutz', KD: 'Sari Essayah', LIIK: 'Hjallis Harkimo', ALAND: 'Mats Löfström' },
  kh: { LIB: 'Hun Manet', ALP: 'Teav Vannol', FUN: 'Norodom Chakravuth', NPP: 'Sun Chanthy', KWP: 'Kong Monika', KNUP: 'Nhek Bun Chhay', GRN: 'Yeng Virak' },
};
/** The national vote at the last election, by polling bloc (COAL is the LIB slot). */
export const NORDIC_VOTE: Record<NordicId, Record<string, number>> = {
  no: { ALP: 28.02, COAL: 23.85, HOY: 14.65, SV: 5.63, SP: 5.59, RODT: 5.32, GRN: 4.74, KRF: 4.2, VENS: 3.69, OTH: 4.31, IND: 0, ONP: 0 },
  se: { ALP: 28.02, COAL: 19.85, SD: 17.48, VANS: 8.4, CEN: 7.03, KD: 6.17, GRN: 6.12, LIBS: 5.34, OTH: 1.59, IND: 0, ONP: 0 },
  dk: { ALP: 21.84, GRN: 11.58, COAL: 10.14, LA: 9.37, DF: 9.1, MOD: 7.7, KF: 7.59, EL: 6.34, RV: 5.81, DD: 5.75, ALT: 2.57, BP: 2.13, JF: 0.36, SAMB: 0.2, IA: 0.17, NAL: 0.14, OTH: 0.07, IND: 0, ONP: 0 },
  fi: { COAL: 20.82, PS: 20.06, ALP: 19.95, KESK: 11.29, VAS: 7.06, GRN: 7.04, SFP: 4.31, KD: 4.22, LIIK: 2.42, ALAND: 0.37, OTH: 2.46, IND: 0, ONP: 0 },
  // Cambodia: the vote as it stood with every party free to stand (the 2022 commune elections, the last the
  // Candlelight Party contested); at the 2023 general election, with Candlelight struck off, the CPP took 82.3%
  kh: { COAL: 73.6, ALP: 20.5, NPP: 2.0, FUN: 1.3, KWP: 0.8, KNUP: 0.6, GRN: 0.5, OTH: 0.7, IND: 0, ONP: 0 },
};
export const NORDIC_TURNOUT: Record<NordicId, number> = { no: 80.1, se: 84.9, dk: 84.0, fi: 72.0, kh: 84.6 };
/** The next general election (Norway's is fixed; Sweden's is the second Sunday in September every
 *  four years; Denmark's is due within four years, and the game expects it in the last months). */
export const NORDIC_NEXT: Record<NordicId, string> = { no: '2029-09-10', se: '2030-09-08', dk: '2030-03-12', fi: '2027-04-18', kh: '2028-07-23' };
/** What a party's local list (and the party list overall) is called, and the nomination meeting. */
export const NORDIC_WORDS: Record<NordicId, { list: string; nomination: string; constituency: string; constituencies: string; member: string; members: string; local: string; county: string; municipal: string }> = {
  no: { list: 'list', nomination: 'nomination meeting (nominasjonsmøte)', constituency: 'Constituency', constituencies: 'Constituencies', member: 'Representative', members: 'representatives', local: 'local elections', county: 'county council (fylkesting)', municipal: 'municipal council (kommunestyre)' },
  se: { list: 'ballot paper', nomination: 'nomination process (provval)', constituency: 'Constituency', constituencies: 'Constituencies', member: 'Member of the Riksdag', members: 'members', local: 'regional and municipal elections', county: 'regional council (regionfullmäktige)', municipal: 'municipal council (kommunfullmäktige)' },
  dk: { list: 'list', nomination: 'nomination (opstilling)', constituency: 'Multi-member Constituency', constituencies: 'Multi-member Constituencies', member: 'Member of the Folketing', members: 'members', local: 'local and regional elections', county: 'regional council (regionsråd)', municipal: 'municipal council (kommunalbestyrelse)' },
  fi: { list: 'list', nomination: 'nomination (membership vote)', constituency: 'Electoral District', constituencies: 'Electoral Districts', member: 'Member of Parliament', members: 'members', local: 'municipal and county elections', county: 'wellbeing services county council (aluevaltuusto)', municipal: 'municipal council (kunnanvaltuusto)' },
  kh: { list: 'list', nomination: 'candidate list (set by the party’s standing committee)', constituency: 'Province', constituencies: 'Provinces', member: 'Member of the National Assembly', members: 'members', local: 'commune elections', county: 'provincial council', municipal: 'commune council (krom preuksa khum-sangkat)' },
};

// ================================================================ policy books (the NSW book, in Nordic words)
const NORDIC_WORDS_BOOK = (city: string, place: string, abbr: string, cur: string): [RegExp, string][] => [
  [/Build the Western Harbour Tunnel and M6 stage 2 sooner/g, `Build ${city}'s next road and tunnel projects sooner`],
  [/Commit to Metro extensions to Macarthur and Tallawong–St Marys/g, `Commit to metro and light rail extensions in ${city}`],
  [/Western Sydney Airport line/g, 'airport rail link'],
  [/Sydney Metro/g, `${city}'s metro`],
  [/Metro West/g, `${city} light rail`],
  [/Homes NSW/g, 'public housing'],
  [/TAFE NSW/g, 'the vocational colleges'],
  [/Service NSW/g, 'the citizen service centres'],
  [/NSW Health/g, 'the health trusts'],
  [/NSW Police/g, 'the police'],
  [/Transport for NSW/g, 'the transport agency'],
  [/Eraring/g, 'the last fossil-fuel plants'],
  [/Great Koala National Park/g, 'new national parks'],
  [/Net Zero Future Act/g, 'climate law'],
  [/Labor Left/g, 'the party’s left'],
  [/Moderate Liberals/g, 'liberal conservatives'],
  [/\bNationals\b/g, 'the farm lobby'],
  [/Regional Australians/g, 'people in the districts'],
  [/One Nation/g, 'the populist right'],
  [/\bNRMA\b/g, 'the motoring club'],
  [/Fee-free TAFE in priority courses with the Commonwealth/g, 'Free vocational courses in priority trades'],
  [/Rebuild TAFE: 70% of skills funding to TAFE/g, 'Rebuild the colleges: 70% of skills funding to public colleges'],
  [/TAFE And Skills/g, 'Colleges And Skills'],
  [/TAFE funding/g, 'College funding'],
  [/\bTAFE\b/g, 'vocational college'],
  [/Being negotiated with the Commonwealth/g, 'Being negotiated with the municipalities'],
  [/with the Commonwealth/g, 'with the municipalities'],
  [/the Commonwealth/g, 'the municipalities'],
  [/outside the NDIS/g, 'outside disability support'],
  [/\bNDIS\b/g, 'disability support'],
  [/among the best paid in Australia/g, `among the best paid in ${place}`],
  [/Aboriginal and Torres Strait Islander/g, abbr === 'DK' ? 'Greenlandic' : 'Sámi'],
  [/Aboriginal/g, abbr === 'DK' ? 'Greenlandic' : 'Sámi'],
  [/Closing the Gap/g, abbr === 'DK' ? 'the Greenland partnership' : 'the Truth and Reconciliation Commission'],
  [/stamp duty/g, 'property transfer tax'],
  [/pokies/g, 'gaming machines'],
  [/\$(\d)/g, `${cur}$1`],
  ...common(city, place, abbr),
];
function bookFor(id: NordicId) {
  const [city, place, abbr, cur, regional] = id === 'fi' ? ['Helsinki', 'Finland', 'FI', '€', 'Rural Finland'] : id === 'kh' ? ['Phnom Penh', 'Cambodia', 'KH', '$', 'The Provinces'] : id === 'no' ? ['Oslo', 'Norway', 'NO', 'NOK ', 'The Districts'] : id === 'se' ? ['Stockholm', 'Sweden', 'SE', 'SEK ', 'Rural Sweden'] : ['Copenhagen', 'Denmark', 'DK', 'DKK ', 'Rural Denmark'];
  const spec: Spec = {
    key: abbr, regional, words: NORDIC_WORDS_BOOK(city, place, abbr, cur), now: {},
    taxHelp: { 'gamblingTax.rate': 'Gaming tax', 'motorTax.rego': 'Vehicle registration tax' },
    taxScale: { payrollTax: 0.5, transferDuty: 0.3, landTax: 0.2, gamblingTax: 0.3, royalties: id === 'no' ? 1 : 0.1, motorTax: 0.6 },
    payroll: id === 'se' ? 6 : 3, land: 1, pokies: 0.2,
  };
  const X = build(spec);
  return { ...X, categories: X.categories, catalogue: X.catalogue };
}
const MINISTRY: Record<NordicId, string[]> = {
  no: ['Finance', 'Foreign Affairs', 'Defence', 'Justice and Public Security', 'Health and Care Services', 'Education', 'Labour and Social Inclusion', 'Local Government and Regional Development', 'Trade, Industry and Fisheries', 'Climate and Environment', 'Energy', 'Agriculture and Food', 'Transport', 'Children and Families', 'Culture and Equality', 'Research and Higher Education', 'Digitalisation and Public Governance', 'International Development'],
  se: ['Finance', 'Foreign Affairs', 'Defence', 'Justice', 'Health and Social Affairs', 'Education', 'Employment', 'Rural Affairs', 'Enterprise and Industry', 'Climate and the Environment', 'Energy', 'Infrastructure and Housing', 'Migration', 'Civil Defence', 'Gender Equality', 'Culture', 'Public Administration', 'Schools'],
  fi: ['Finance', 'Foreign Affairs', 'Defence', 'Justice', 'Social Affairs and Health', 'Education', 'Employment', 'Economic Affairs', 'Interior', 'Climate and the Environment', 'Agriculture and Forestry', 'Transport and Communications', 'Local and Regional Government', 'Social Security', 'European Affairs and Ownership Steering', 'Science and Culture', 'Foreign Trade and Development', 'Youth, Sport and Physical Activity'],
  kh: ['Economy and Finance', 'Foreign Affairs and International Cooperation', 'National Defence', 'Interior', 'Justice', 'Health', 'Education, Youth and Sport', 'Labour and Vocational Training', 'Commerce', 'Agriculture, Forestry and Fisheries', 'Public Works and Transport', 'Land Management, Urban Planning and Construction', 'Environment', 'Rural Development', 'Mines and Energy', 'Tourism', 'Information', 'Women’s Affairs'],
  dk: ['Finance', 'Foreign Affairs', 'Defence', 'Justice', 'Health', 'Children and Education', 'Employment', 'Economic Affairs', 'Industry, Business and Financial Affairs', 'Climate, Energy and Utilities', 'Green Tripartite', 'Food, Agriculture and Fisheries', 'Transport', 'Social Affairs and Housing', 'Immigration and Integration', 'Higher Education and Science', 'Culture', 'Interior'],
};
const ECON: Record<NordicId, { unemployment: number; inflation: number; cashRate: number; growth: number; wages: number; budget: number; gdp: number; debt: number }> = {
  no: { unemployment: 4.6, inflation: 3.0, cashRate: 4.0, growth: 1.2, wages: 4.4, budget: 9.5, gdp: 5300, debt: 12 },
  se: { unemployment: 8.5, inflation: 1.0, cashRate: 1.75, growth: 2.4, wages: 3.4, budget: -1.2, gdp: 6700, debt: 34 },
  dk: { unemployment: 2.9, inflation: 2.0, cashRate: 1.6, growth: 2.0, wages: 3.6, budget: 1.5, gdp: 2900, debt: 29 },
  fi: { unemployment: 10.2, inflation: 1.4, cashRate: 2.0, growth: 1.0, wages: 3.0, budget: -3.9, gdp: 280, debt: 86 },
  kh: { unemployment: 2.5, inflation: 2.5, cashRate: 5.0, growth: 5.0, wages: 5.5, budget: -3.1, gdp: 50, debt: 26 },
};
const CUR: Record<NordicId, string> = { no: 'NOK', se: 'SEK', dk: 'DKK', fi: 'EUR', kh: 'USD' };
/** Each country's budget lines (bn in its currency). */
function lines(id: NordicId) {
  const k = ECON[id].gdp / 100;
  const c = CUR[id];
  return {
    portfolios: [
      { id: 'health', name: 'Health', base: +(8.5 * k).toFixed(0), info: `Hospitals, GPs and care (${c} bn).` },
      { id: 'education', name: 'Education', base: +(5.2 * k).toFixed(0), info: 'Schools, upper secondary, universities and student finance.' },
      { id: 'social', name: 'Pensions and social security', base: +(14 * k).toFixed(0), info: 'Old-age pensions, sickness and disability benefits, unemployment benefits and family benefits.' },
      { id: 'justice', name: 'Police and justice', base: +(1.2 * k).toFixed(0), info: 'Police, courts and prisons.' },
      { id: 'transport', name: 'Transport', base: +(1.6 * k).toFixed(0), info: 'Roads, rail and ferries.' },
      { id: 'housing', name: 'Housing', base: +(0.5 * k).toFixed(0), info: 'Housing allowances and social housing.' },
      { id: 'environment', name: 'Climate and environment', base: +(0.6 * k).toFixed(0), info: 'Climate programs, nature and the green transition.' },
      { id: 'regional', name: 'Agriculture and regions', base: +(0.6 * k).toFixed(0), info: 'Farm support and regional development.' },
      { id: 'interest', name: 'Interest', base: +(0.4 * k).toFixed(0), info: 'Interest on the state debt.' },
      { id: 'other', name: 'Defence, aid and the rest', base: +(7.5 * k).toFixed(0), info: 'Defence (rising to 3.5% of GDP under NATO’s new target), foreign aid and the rest of government.' },
    ],
    revenue: [
      { id: 'income', name: 'Income tax', base: +(12 * k).toFixed(0), info: 'State and municipal income tax.' },
      { id: 'gst', name: 'VAT', base: +(9 * k).toFixed(0), info: `Value-added tax at ${id === 'fi' ? '25.5%' : id === 'kh' ? '10%' : '25%'}.` },
      { id: 'company', name: 'Corporate tax', base: +(3 * k).toFixed(0), info: `Corporate income tax (${id === 'no' ? '22%' : id === 'se' ? '20.6%' : id === 'fi' || id === 'kh' ? '20%' : '22%'}).` },
      { id: 'payroll', name: 'Social security contributions', base: +(8 * k).toFixed(0), info: 'Employers’ and employees’ contributions.' },
      { id: 'resources', name: id === 'no' ? 'Petroleum revenue' : 'Excise duties', base: +((id === 'no' ? 9 : 2) * k).toFixed(0), info: id === 'no' ? 'Petroleum tax and the state’s direct financial interest; spent through the fiscal rule from the oil fund.' : 'Duties on fuel, energy, alcohol and tobacco.' },
      { id: 'otherRev', name: 'Other revenue', base: +(4 * k).toFixed(0), info: 'Fees, dividends and interest.' },
    ],
  };
}

const LAWS: Record<NordicId, StartingLaw[]> = {
  no: [
    L('noFolketrygd', 'National Insurance Act (folketrygdloven)', 'Families and Communities', 1966, 'Labour', 'Pensions, sickness and disability benefits and family allowances for everyone resident.', -700, ['ret.inc'], 88, -0.1, 0),
    L('noFiscalRule', 'The fiscal rule (handlingsregelen)', 'Tax', 2001, 'Labour', 'Spend no more than 3% of the oil fund each year.', 0, ['biz.score'], 72, 0.1, 0),
    L('noHealth', 'Specialist Health Services Act', 'Health', 1999, 'Labour', 'Four regional health trusts run the hospitals.', -260, ['h.edOnTime', 'h.elective'], 80, -0.1, 0),
    L('noClimate', 'Climate Change Act', 'Energy and Environment', 2017, 'All parties', 'Cut emissions 70–75% by 2035, and become a low-emission society by 2050.', -5, ['env.emit'], 60, -0.2, -0.2),
    L('noElection', 'Election Act (valgloven)', 'Democracy and Integrity', 2023, 'All parties', '169 representatives from 19 constituencies by modified Sainte-Laguë, 19 levelling seats, a 4% threshold.', -0.3, ['el.turnout', 'el.informal'], 74, 0, 0),
  ],
  se: [
    L('seSocialInsurance', 'Social Insurance Code', 'Families and Communities', 2010, 'Alliance', 'Pensions, parental insurance, sickness benefit and child allowance.', -900, ['ret.inc'], 86, 0, 0),
    L('seHealth', 'Health and Medical Services Act', 'Health', 2017, 'Social Democrats', 'The 21 regions run healthcare, with a care guarantee.', -450, ['h.edOnTime', 'h.elective'], 78, -0.1, 0),
    L('seClimate', 'Climate Act', 'Energy and Environment', 2017, 'All parties', 'Net zero by 2045, with the government reporting every year.', -10, ['env.emit'], 60, -0.2, -0.1),
    L('seTido', 'The Tidö Agreement', 'Police and Justice', 2022, 'Moderate', 'Tougher sentences, stricter migration rules and more police; renewed after 2026.', -8, ['cr.violent'], 55, 0.3, 0.6),
    L('seElection', 'Elections Act (vallagen)', 'Democracy and Integrity', 2005, 'All parties', '349 members, 310 fixed constituency seats and 39 adjustment seats, by modified Sainte-Laguë (1.2); a 4% threshold, or 12% in a constituency.', -0.5, ['el.turnout', 'el.informal'], 74, 0, 0),
  ],
  fi: [
    L('fiSote', 'Wellbeing Services Counties Act (sote reform)', 'Health', 2021, 'Social Democrats', '21 wellbeing services counties run health, social care and rescue services, funded by the state.', -26, ['h.edOnTime', 'h.elective'], 62, -0.1, 0),
    L('fiPension', 'Earnings-related Pensions Act', 'Families and Communities', 2005, 'All parties', 'Earnings-related pensions run by the labour-market partners, with the retirement age tied to life expectancy.', -34, ['ret.inc'], 80, 0, 0),
    L('fiDebtBrake', 'The debt brake agreement', 'Tax', 2025, 'All parties', 'Almost every party agreed to bring the deficit towards balance over the next two parliaments.', 0, ['biz.score'], 66, 0.2, 0),
    L('fiLabour', 'Labour market reforms', 'Workplace and Public Sector', 2024, 'National Coalition', 'Limits on political strikes, the first sick day unpaid, easier dismissal and staggered unemployment benefit.', 1, ['emp.rate'], 44, 0.4, 0.2),
    L('fiBorder', 'Border Security Act', 'Police and Justice', 2024, 'National Coalition', 'Lets the government stop taking asylum applications at the eastern border when migration is used as a weapon.', -0.1, ['cr.violent'], 68, 0.1, 0.5),
    L('fiElection', 'Election Act (vaalilaki)', 'Democracy and Integrity', 1998, 'All parties', '200 members from 13 electoral districts by open-list D’Hondt; no threshold and no levelling seats; the President is elected directly in two rounds.', -0.05, ['el.turnout', 'el.informal'], 76, 0, 0),
  ],
  kh: [
    L('khParties', 'Law on Political Parties (2017 amendments)', 'Democracy and Integrity', 2017, 'CPP', 'Lets the Supreme Court dissolve a party and ban its leaders from politics for five years; used to dissolve the CNRP in November 2017.', 0, ['el.turnout', 'el.informal'], 38, 0, 0.8),
    L('khElection', 'Law on the Election of Members of the National Assembly', 'Democracy and Integrity', 2023, 'CPP', '125 members from 25 provinces by closed-list D’Hondt. Since 2023 anyone who does not vote, or urges a boycott, is barred from standing.', -0.05, ['el.turnout'], 45, 0, 0.5),
    L('khLand', 'Land Law', 'Housing', 2001, 'CPP', 'Land titling and economic land concessions; evictions and land disputes remain the commonest grievance.', -0.1, ['hs.afford'], 40, 0.2, 0.2),
    L('khMinWage', 'Law on Minimum Wage', 'Workplace and Public Sector', 2018, 'CPP', 'A yearly minimum wage for garment, footwear and travel-goods workers, set by a tripartite council.', -0.1, ['emp.rate'], 70, -0.2, 0),
    L('khNSSF', 'Social Security Schemes Law', 'Families and Communities', 2019, 'CPP', 'The National Social Security Fund: work injury, health care and, since 2022, pensions for private-sector workers.', -0.4, ['ret.inc'], 68, -0.1, 0),
    L('khLeseMajeste', 'Lèse-majesté and incitement provisions', 'Police and Justice', 2018, 'CPP', 'Insulting the King, and “incitement to commit a felony”, the charge most often used against critics.', 0, ['cr.violent'], 35, 0, 0.9),
  ],
  dk: [
    L('dkPension', 'Social Pensions Act (folkepension)', 'Families and Communities', 1956, 'Social Democrats', 'The state pension, with the pension age rising to 70 by 2040.', -160, ['ret.inc'], 82, 0, 0),
    L('dkHealth', 'Health Act', 'Health', 2005, 'Venstre', 'Free healthcare run by the regions; the 2027 health reform replaces them with four health regions.', -140, ['h.edOnTime', 'h.elective'], 78, 0, 0),
    L('dkClimate', 'Climate Act', 'Energy and Environment', 2020, 'Social Democrats', 'Cut emissions 70% by 2030 and reach net zero by 2045; the green tripartite deal taxes farm emissions from 2030.', -8, ['env.emit'], 62, -0.2, -0.1),
    L('dkFlex', 'The flexicurity model', 'Workplace and Public Sector', 1999, 'All parties', 'Easy hiring and firing, generous unemployment benefits and active labour market policy.', -40, ['emp.rate'], 74, 0, 0),
    L('dkElection', 'Folketing Elections Act', 'Democracy and Integrity', 1987, 'All parties', '175 members from Denmark proper (135 constituency seats, 40 compensatory seats), two each from Greenland and the Faroe Islands; a 2% threshold.', -0.3, ['el.turnout', 'el.informal'], 76, 0, 0),
  ],
};

/** A Nordic country's whole pack (the game's StatePack fields). */
export function nordicPack(id: NordicId) {
  const G = NORDIC_GOV[id];
  const E = ECON[id];
  const book = bookFor(id);
  const v = NORDIC_VOTE[id];
  return {
    ...book,
    ...lines(id),
    primary: v, tpp: Math.round(((v.ALP ?? 0) / Math.max(1, (v.ALP ?? 0) + (v.COAL ?? 0))) * 10000) / 100, lc: {}, government: G.government, govType: G.govType, regionalName: book.categories.find((c) => /Rural|Districts/.test(c)) ?? 'The Districts',
    leaderSince: G.leaderSince, branch: {}, extraParties: [],
    salience: id === 'fi' ? { economy: 10, housing: 3, health: 9, welfare: 7, climate: 4, immigration: 6, crime: 4, transport: 3, defence: 9, education: 6 } : id === 'kh' ? { economy: 9, housing: 7, health: 6, welfare: 4, climate: 3, immigration: 2, crime: 7, transport: 6, defence: 7, education: 6 } : id === 'no' ? { economy: 9, housing: 6, health: 8, welfare: 6, climate: 5, immigration: 4, crime: 4, transport: 5, defence: 6, education: 5 } : id === 'se' ? { economy: 8, housing: 5, health: 7, welfare: 5, climate: 5, immigration: 8, crime: 9, transport: 3, defence: 6, education: 6 } : { economy: 8, housing: 5, health: 7, welfare: 6, climate: 6, immigration: 6, crime: 4, transport: 3, defence: 8, education: 5 },
    ministry: MINISTRY[id],
    departments: [
      { id: 'nFin', name: 'Ministry of Finance', role: 'Treasury', areas: [], cats: ['Tax'], base: 72 },
      { id: 'nPm', name: 'Office of the Prime Minister', role: 'Prime Minister', areas: [], cats: ['Democracy and Integrity'], base: 66 },
      { id: 'nHealth', name: id === 'se' ? 'Ministry of Health and Social Affairs' : 'Ministry of Health', role: 'Health', areas: [], cats: ['Health'], base: 55 },
      { id: 'nEd', name: id === 'dk' ? 'Ministry of Children and Education' : 'Ministry of Education', role: 'Education & Early Learning', areas: [], cats: ['Education and Skills'], base: 60 },
      { id: 'nTrans', name: 'Ministry of Transport', role: 'Transport', areas: [], cats: ['Transport and Roads'], base: 57 },
      { id: 'nJus', name: 'Ministry of Justice', role: 'Attorney-General', areas: [], cats: ['Police and Justice'], base: 60 },
      { id: 'nEnv', name: 'Ministry of Climate and Environment', role: 'Environment', areas: [], cats: ['Energy and Environment'], base: 58 },
    ],
    gsp: E.gdp, debtPct: E.debt, holders: {} as Record<string, string>,
    startingLaws: LAWS[id],
    inPlay: [...NORDIC_PARTIES[id].map((p) => p.id), 'IND'],
    economy: { unemployment: E.unemployment, inflation: E.inflation, cashRate: E.cashRate, growth: E.growth, wages: E.wages, budget: E.budget },
    turnout: NORDIC_TURNOUT[id],
    leaders: NORDIC_LEADERS[id],
    partners: G.partners,
    support: G.support,
    // Finland: the polls of December 2026 (Verian for Helsingin Sanomat, 16 November – 12 December), four months before the election
    ...(id === 'fi' ? { now: { COAL: 15.5, PS: 15.8, ALP: 22.6, KESK: 14.1, VAS: 12.1, GRN: 8.7, SFP: 4.0, KD: 2.6, LIIK: 2.6, ALAND: 0.37, OTH: 1.63, IND: 0, ONP: 0 } } : {}),
  };
}
/** Each party's name as its own ballot paper prints it. */
export const NATIVE_NAME: Record<NordicId, Record<string, string>> = {
  no: { ALP: 'Arbeiderpartiet', LIB: 'Fremskrittspartiet', HOY: 'Høyre', SV: 'Sosialistisk Venstreparti', SP: 'Senterpartiet', RODT: 'Rødt', GRN: 'Miljøpartiet De Grønne', KRF: 'Kristelig Folkeparti', VENS: 'Venstre' },
  se: { ALP: 'Arbetarepartiet-Socialdemokraterna', LIB: 'Moderaterna', SD: 'Sverigedemokraterna', VANS: 'Vänsterpartiet', CEN: 'Centerpartiet', KD: 'Kristdemokraterna', GRN: 'Miljöpartiet de gröna', LIBS: 'Liberalerna' },
  dk: { ALP: 'Socialdemokratiet', LIB: 'Venstre, Danmarks Liberale Parti', GRN: 'SF – Socialistisk Folkeparti', LA: 'Liberal Alliance', DF: 'Dansk Folkeparti', MOD: 'Moderaterne', KF: 'Det Konservative Folkeparti', EL: 'Enhedslisten – De Rød-Grønne', RV: 'Radikale Venstre', DD: 'Danmarksdemokraterne – Inger Støjberg', ALT: 'Alternativet', BP: 'Borgernes Parti', JF: 'Javnaðarflokkurin', SAMB: 'Sambandsflokkurin', IA: 'Inuit Ataqatigiit', NAL: 'Naleraq' },
  fi: { ALP: 'Suomen Sosialidemokraattinen Puolue', LIB: 'Kansallinen Kokoomus', PS: 'Perussuomalaiset', KESK: 'Suomen Keskusta', GRN: 'Vihreä liitto', VAS: 'Vasemmistoliitto', SFP: 'Svenska folkpartiet i Finland', KD: 'Suomen Kristillisdemokraatit', LIIK: 'Liike Nyt', ALAND: 'För Åland' },
  kh: { LIB: 'គណបក្សប្រជាជនកម្ពុជា', ALP: 'គណបក្សភ្លើងទៀន', FUN: 'គណបក្សហ៊្វុនស៊ិនប៉ិច', NPP: 'គណបក្សកម្លាំងជាតិ', KWP: 'គណបក្សឆន្ទៈខ្មែរ', KNUP: 'គណបក្សខ្មែររួបរួមជាតិ', GRN: 'គណបក្សប្រជាធិបតេយ្យមូលដ្ឋាន' },
};
export const NORDIC_SOURCES = 'Finnish Ministry of Justice (vaalit.fi) and the Eduskunta; Cambodia’s National Election Committee; '+'Valgdirektoratet (valgresultat.no) and the Storting; Valmyndigheten and the Riksdag; Danmarks Statistik and the Folketing; Wikipedia (members, results and governments, December 2026); constituency maps from Wikimedia Commons.';
