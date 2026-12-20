// The Nordic local elections: Norway's municipal and county councils (every four years, two years
// after the Storting: 2023, next 13 September 2027), Sweden's municipal and regional councils (on the
// same day as the Riksdag: 2026, next 8 September 2030) and Denmark's municipal and regional councils
// (the third Tuesday in November every four years: 2025, next 20 November 2029).
//
// Sources: valgresultat.no (2023), Valmyndigheten (2026), Danmarks Statistik (2025), via Wikipedia;
// the municipal maps from Wikimedia Commons (2023 Norwegian local elections; Danish mayors 2025).
import type { NordicId } from './nordic';
import localGeo from './nordic/localGeo.json';

export interface LocalTier {
  /** the councils ("Municipal councils", "County councils") */
  name: string;
  /** each party's share of the vote and its councillors */
  parties: Record<string, { pct: number; seats: number }>;
  seats: number;
}
export interface LocalOffice {
  area: string;
  office: string;
  name: string;
  party: string;
}
export interface LocalResult {
  date: string;
  label: string;
  municipal: LocalTier;
  regional: LocalTier;
  /** who leads the biggest councils after the count */
  offices: LocalOffice[];
  /** the municipal map's winners, in the order of the map (Norway and Denmark) */
  munis?: string[];
  real?: boolean;
}

const T = (name: string, rows: [string, number, number][]): LocalTier => ({
  name,
  parties: Object.fromEntries(rows.map(([p, pct, seats]) => [p, { pct, seats }])),
  seats: rows.reduce((a, r) => a + r[2], 0),
});

export const LOCAL_LAST: Record<NordicId, LocalResult> = {
  // Finland: the municipal and county elections of 13 April 2025 (vote shares as reported; the seat counts are approximate)
  fi: {
    date: '2025-04-13', label: '2025 municipal and county elections', real: true,
    municipal: T('Municipal councils (kunnanvaltuusto)', [['ALP', 23.0, 1876], ['LIB', 21.9, 1551], ['KESK', 16.4, 2531], ['GRN', 10.5, 420], ['VAS', 9.3, 510], ['PS', 7.6, 660], ['SFP', 5.0, 460], ['KD', 3.7, 300], ['LIIK', 0.5, 20], ['OTH', 2.1, 258]]),
    regional: T('Wellbeing services county councils (aluevaltuusto)', [['ALP', 22.5, 320], ['LIB', 20.5, 280], ['KESK', 19.3, 300], ['VAS', 10.3, 140], ['PS', 7.8, 110], ['GRN', 7.0, 80], ['SFP', 5.3, 80], ['KD', 4.4, 55], ['LIIK', 0.6, 4], ['OTH', 2.3, 10]]),
    offices: [
      { area: 'Helsinki', office: 'Mayor', name: 'Daniel Sazonov', party: 'LIB' },
      { area: 'Tampere', office: 'Mayor', name: 'Ilmari Nurminen', party: 'ALP' },
      { area: 'Turku', office: 'Mayor', name: 'Piia Elo', party: 'ALP' },
    ],
  },
  // Cambodia: the commune elections of 5 June 2022, the last the Candlelight Party contested (National Election
  // Committee); the provincial councils are chosen by the commune councillors (26 May 2024; counts approximate)
  kh: {
    date: '2022-06-05', label: '2022 commune elections', real: true,
    municipal: T('Commune councils (khum-sangkat)', [['LIB', 74.32, 9376], ['ALP', 22.25, 2198], ['FUN', 1.27, 19], ['KNUP', 0.59, 13], ['GRN', 0.47, 6], ['OTH', 1.1, 10]]),
    regional: T('Provincial councils (chosen by the commune councillors, 2024)', [['LIB', 90.2, 504], ['KWP', 5.9, 33], ['NPP', 2.5, 14], ['FUN', 1.4, 8]]),
    offices: [
      { area: 'Communes', office: 'Commune chiefs', name: '1,648 of 1,652', party: 'LIB' },
      { area: 'Communes', office: 'Commune chiefs', name: '4 of 1,652', party: 'ALP' },
      { area: 'Phnom Penh', office: 'Governor (appointed)', name: 'Khuong Sreng', party: 'LIB' },
    ],
  },
  no: {
    date: '2023-09-11', label: '2023 local elections', real: true,
    municipal: T('Municipal councils (kommunestyre)', [['HOY', 25.88, 1717], ['ALP', 21.65, 2023], ['LIB', 11.39, 948], ['SP', 8.16, 1274], ['SV', 6.79, 484], ['VENS', 4.98, 280], ['GRN', 4.13, 157], ['KRF', 3.97, 359], ['RODT', 3.48, 192], ['OTH', 9.57, 357]]),
    regional: T('County councils (fylkesting)', [['HOY', 25.51, 163], ['ALP', 21.81, 153], ['LIB', 12.46, 87], ['SP', 8.63, 61], ['SV', 6.23, 43], ['KRF', 4.45, 29], ['VENS', 3.89, 25], ['GRN', 3.69, 24], ['RODT', 3.52, 25], ['OTH', 10.13, 54]]),
    offices: [
      { area: 'Oslo', office: 'Mayor', name: 'Eirik Lae Solberg', party: 'HOY' },
      { area: 'Bergen', office: 'Mayor', name: 'Christine B. Meyer', party: 'HOY' },
      { area: 'Trondheim', office: 'Mayor', name: 'Kent Ranum', party: 'HOY' },
      { area: 'Stavanger', office: 'Mayor', name: 'Sissel Knutsen Hegdal', party: 'HOY' },
      { area: 'Bærum', office: 'Mayor', name: 'Lisbeth Hammer Krog', party: 'HOY' },
      { area: 'Kristiansand', office: 'Mayor', name: 'Mathias Bernander', party: 'HOY' },
      { area: 'Drammen', office: 'Mayor', name: 'Kjell Arne Hermansen', party: 'HOY' },
      { area: 'Asker', office: 'Mayor', name: 'Lene Conradi', party: 'HOY' },
      { area: 'Lillestrøm', office: 'Mayor', name: 'Kjartan Berland', party: 'HOY' },
      { area: 'Fredrikstad', office: 'Mayor', name: 'Arne Sekkelsten', party: 'HOY' },
      { area: 'Innlandet', office: 'County mayor', name: 'Thomas Breen', party: 'ALP' },
      { area: 'Trøndelag', office: 'County mayor', name: 'Thomas Iver Hallem', party: 'SP' },
      { area: 'Vestland', office: 'County mayor', name: 'Jon Askeland', party: 'SP' },
      { area: 'Rogaland', office: 'County mayor', name: 'Ole Ueland', party: 'HOY' },
      { area: 'Nordland', office: 'County mayor', name: 'Eivind Holst', party: 'HOY' },
      { area: 'Akershus', office: 'County mayor', name: 'Thomas Sjøvold', party: 'HOY' },
    ],
  },
  se: {
    date: '2026-09-13', label: '2026 regional and municipal elections', real: true,
    municipal: T('Municipal councils (kommunfullmäktige)', [['ALP', 27.77, 3505], ['LIB', 22.06, 2782], ['SD', 13.39, 1950], ['VANS', 8.9, 844], ['CEN', 7.42, 1138], ['GRN', 5.63, 490], ['KD', 5.52, 790], ['LIBS', 4.0, 396], ['OTH', 5.32, 641]]),
    regional: T('Regional councils (regionfullmäktige)', [['ALP', 29.1, 530], ['LIB', 21.32, 359], ['SD', 13.81, 253], ['VANS', 9.63, 155], ['KD', 7.46, 138], ['CEN', 6.52, 118], ['GRN', 5.24, 72], ['LIBS', 3.31, 32], ['OTH', 3.61, 63]]),
    offices: [
      ['Stockholm', 'Aida Hadžialić', 'ALP'], ['Uppsala', 'Helena Proos', 'ALP'], ['Sörmland', 'Christoffer Öqvist', 'LIB'], ['Östergötland', 'Marie Morell', 'LIB'], ['Jönköping', 'Rachel De Basso', 'ALP'],
      ['Kronoberg', 'Mikael Johansson', 'LIB'], ['Kalmar', 'Angelica Katsanidou', 'ALP'], ['Gotland', 'Meit Fohlin', 'ALP'], ['Blekinge', 'Robert Lindén', 'SD'], ['Skåne', 'Carl Johan Sonesson', 'LIB'],
      ['Halland', 'Mikaela Waltersson', 'LIB'], ['Västra Götaland', 'Helén Eliasson', 'ALP'], ['Värmland', 'Åsa Johansson', 'ALP'], ['Örebro', 'Andreas Svahn', 'ALP'], ['Västmanland', 'Mikael Andersson Elfgren', 'LIB'],
      ['Dalarna', 'Elin Norén', 'ALP'], ['Gävleborg', 'Patrik Stenvard', 'LIB'], ['Västernorrland', 'Glenn Nordlund', 'ALP'], ['Jämtland Härjedalen', 'Bengt Bergqvist', 'ALP'], ['Västerbotten', 'Peter Olofsson', 'ALP'], ['Norrbotten', 'Anders Öberg', 'ALP'],
    ].map(([area, name, party]) => ({ area, office: 'Chair of the regional executive', name, party })),
  },
  dk: {
    date: '2025-11-18', label: '2025 local and regional elections', real: true,
    municipal: T('Municipal councils (kommunalbestyrelser)', [['ALP', 23.2, 599], ['LIB', 17.9, 521], ['KF', 12.7, 342], ['GRN', 11.1, 248], ['EL', 7.1, 111], ['DF', 5.9, 152], ['LA', 5.5, 125], ['RV', 5.4, 97], ['DD', 4.7, 123], ['MOD', 1.3, 6], ['ALT', 1.1, 7], ['OTH', 4.1, 12]]),
    regional: T('Regional councils (regionsråd)', [['ALP', 22.1, 36], ['LIB', 17.1, 28], ['KF', 10.8, 19], ['GRN', 10.8, 15], ['DF', 9.0, 11], ['EL', 7.3, 8], ['RV', 6.5, 8], ['LA', 5.9, 8], ['DD', 5.4, 7], ['MOD', 1.8, 1], ['ALT', 1.3, 0], ['OTH', 2.0, 0]]),
    offices: [
      { area: 'Copenhagen', office: 'Lord Mayor', name: 'Sisse Marie Welling', party: 'GRN' },
      { area: 'Region of Eastern Denmark', office: 'Regional chair', name: 'elected by the new council', party: 'ALP' },
    ],
  },
};
/** The next local elections. */
export const LOCAL_NEXT: Record<NordicId, string> = { no: '2027-09-13', se: '2030-09-08', dk: '2029-11-20', fi: '2029-04-08', kh: '2027-06-06' };
/** Years between local elections (Cambodia's communes vote every five years). */
const LOCAL_EVERY: Partial<Record<NordicId, number>> = { kh: 5 };
/** The local elections after a date, every four years. */
export function localAfter(id: NordicId, date: string) {
  let d = LOCAL_NEXT[id];
  while (d <= date) d = `${+d.slice(0, 4) + (LOCAL_EVERY[id] ?? 4)}${d.slice(4)}`;
  return d;
}
export interface MuniGeo {
  width: number;
  height: number;
  munis: { n: string; d: string; w: string; c: [number, number] }[];
}
export const LOCAL_GEO = localGeo as unknown as Partial<Record<NordicId, MuniGeo>>;
