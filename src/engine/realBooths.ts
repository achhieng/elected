// The real polling places, by venue: the AEC's (federal, and New South Wales by where they stand) and
// each state commission's own list (VEC 2026, ECSA 2026, ECQ 2024, WAEC 2025, NTEC 2024). Each carries
// where it stands and, for every map panel the seat is drawn in, its spot on the game's map, already fitted
// inside the seat's outline. Built by scripts/geo/booths2026.py.
import GV from '../data/geoView.json';

type Spot = Record<string, [number, number]>;
type Venue = [name: string, lon: number, lat: number, est: number, at: Spot, address?: string];
export type RealBooths = { o: Venue[]; e: Venue[] };
type GeoView = { booths: Record<string, Record<string, RealBooths>>; source: string };
export const GEO_VIEW = GV as unknown as GeoView;

export function realBooths(jur: string, seatId: string): RealBooths | undefined {
  const r = GEO_VIEW.booths[jur]?.[seatId];
  return r && r.o.length >= 2 ? r : undefined;
}
/** A booth's name for an early voting centre, as each commission words it. */
export function earlyLabel(jur: string, place: string) {
  if (jur === 'federal') return `${place} Pre-Poll Voting Centre (PPVC)`;
  if (jur === 'nz') return `${place} Advance Voting Place`;
  if (jur === 'tas') return `${place} Pre-Poll Centre`;
  return `${place} Early Voting Centre (EVC)`;
}
function venue(jur: string, seatId: string, name: string, kind: 'ordinary' | 'prepoll' | 'postal') {
  const r = GEO_VIEW.booths[jur]?.[seatId];
  if (!r || kind === 'postal') return undefined;
  return (kind === 'prepoll' ? r.e : r.o).find((x) => x[0] === name);
}
/** Where a booth on the night stands (longitude, latitude), by its name. */
export function realCoord(jur: string, seatId: string, name: string, kind: 'ordinary' | 'prepoll' | 'postal'): [number, number] | undefined {
  const v = venue(jur, seatId, name, kind);
  return v ? [v[1], v[2]] : undefined;
}
/** Its spot on one panel of the game's map, inside the seat. */
export function realSpot(jur: string, seatId: string, name: string, kind: 'ordinary' | 'prepoll' | 'postal', panel: string): [number, number] | undefined {
  return venue(jur, seatId, name, kind)?.[4]?.[panel];
}
/** Whether the seat's venues are on file (so a venue with no spot on a panel is off that panel). */
export function hasSpots(jur: string, seatId: string) {
  const r = realBooths(jur, seatId);
  return !!r && r.o.some((v) => v[4] && Object.keys(v[4]).length);
}
/** Its street address, as the commission lists it. */
export function realAddress(jur: string, seatId: string, name: string, kind: 'ordinary' | 'prepoll' | 'postal'): string | undefined {
  return venue(jur, seatId, name, kind)?.[5] || undefined;
}

// ---------------------------------------------------------------- the real result at each booth
// Victoria 2026 (VEC, by voting centre): a venue's real first preferences and its seat's, so a booth on
// the night leans from the seat's count exactly as it really did. Built by scripts/geo/realresults.py.
type Shares = Record<string, number>;
type SeatReal = { T: Shares; E: Shares; P: Shares; k: [number, number, number] };
export function realSeatResult(jur: string, seatId: string): SeatReal | undefined {
  return (GEO_VIEW.booths[jur]?.[seatId] as unknown as { r?: SeatReal } | undefined)?.r;
}
/** A venue's real formal vote and first preferences (% of formal), where on file. */
export function realBoothResult(jur: string, seatId: string, name: string): [number, Shares] | undefined {
  const v = venue(jur, seatId, name, 'ordinary') as unknown as unknown[] | undefined;
  return v && Array.isArray(v[6]) ? (v[6] as [number, Shares]) : undefined;
}
// the game's codes for the commission's: a party the game folds into another, or not on the ballot
const CODE: Record<string, string> = { LBT: 'LDP', LDP: 'LDP' };
const KNOWN = new Set(['ALP', 'LIB', 'NAT', 'GRN', 'ONP', 'SOC', 'FF', 'LDP', 'AJP', 'IND']);
/**
 * How far a booth (or a vote type) leant from its seat, party by party, in percentage points: the real
 * booth's share less the real seat's. A game party with no real counterpart takes an equal part of the
 * real 'others'. The night applies it to the seat's own count, so a seat that comes in on its real
 * result reports each booth's real result.
 */
export function realLean(parties: string[], booth: Shares, seat: Shares): Record<string, number> {
  const l: Record<string, number> = {};
  const other = parties.filter((p) => !KNOWN.has(CODE[p] ?? p));
  for (const p of parties) {
    const c = CODE[p] ?? p;
    if (KNOWN.has(c)) l[p] = (booth[c] ?? 0) - (seat[c] ?? 0);
    else l[p] = other.length ? ((booth.OTH ?? 0) - (seat.OTH ?? 0)) / other.length : 0;
  }
  return l;
}
