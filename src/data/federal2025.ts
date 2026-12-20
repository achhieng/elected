// The federal Parliament in January 2025, before the election of 3 May 2025. The game keeps the
// 2025 results as its baseline vote figures; what changes is who holds each seat going in (the
// notional holders on the new boundaries, per the AEC redistribution) and the Senate before
// 1 July 2025.

/**
 * Seats whose sitting member in January 2025 belonged to a different party from the 2025 winner.
 * The holder is the sitting member's party (Labor 78 seats), not the notional 2022 winner on the
 * new boundaries: Jerome Laxale (Labor) sat for Bennelong though the redistribution made it
 * notionally Liberal, and Keith Wolahan (Liberal) for Menzies though it became notionally Labor.
 */
export const PRE_2025_HOLDERS: Record<string, string> = {
  // the Coalition's seats Labor won in 2025
  banks: 'LIB', hughes: 'LIB', deakin: 'LIB', menzies: 'LIB', sturt: 'LIB', bass: 'LIB', braddon: 'LIB',
  bonner: 'LNP', dickson: 'LNP', forde: 'LNP', leichhardt: 'LNP', petrie: 'LNP',
  // Paul Fletcher's Bradfield, won by Nicolette Boele
  bradfield: 'LIB',
  // the Greens' seats Labor won
  melbourne: 'GRN', brisbane: 'GRN', griffith: 'GRN',
  // Zoe Daniel's Goldstein; Russell Broadbent (Monash) and Ian Goodenough (Moore), who left the Liberals
  goldstein: 'IND', monash: 'IND', moore: 'IND',
};
/** Members elected in 2022 for a party they have since left: the party they won the seat for. */
export const ELECTED_2022_AS: Record<string, string> = { calare: 'NAT', monash: 'LIB', moore: 'LIB' };

/** The 2022 national House vote by bloc (AEC). */
export const PRIMARY_2022 = { ALP: 32.58, COAL: 35.7, GRN: 12.25, ONP: 4.96, IND: 5.29, OTH: 9.22 };
export const TPP_2022 = 52.13;

/**
 * The national vote through the first months of 2025, from the published polling average to the
 * result on 3 May. Labor trailed on primaries over summer, drew level in March and pulled away
 * through the campaign. Before the 2025 election the game's national vote is drawn toward this
 * track; what the player does pushes it off.
 */
export const TRACK_2025: { date: string; v: { ALP: number; COAL: number; GRN: number; ONP: number; IND: number; OTH: number } }[] = [
  { date: '2025-01-01', v: { ALP: 30.5, COAL: 38.5, GRN: 12.5, ONP: 7.0, IND: 5.5, OTH: 6.0 } },
  { date: '2025-02-15', v: { ALP: 31.0, COAL: 38.0, GRN: 12.5, ONP: 7.0, IND: 5.6, OTH: 5.9 } },
  { date: '2025-03-15', v: { ALP: 32.0, COAL: 36.5, GRN: 12.4, ONP: 7.0, IND: 6.0, OTH: 6.1 } },
  { date: '2025-04-05', v: { ALP: 33.0, COAL: 34.5, GRN: 12.3, ONP: 6.8, IND: 6.6, OTH: 6.8 } },
  { date: '2025-04-26', v: { ALP: 34.0, COAL: 32.8, GRN: 12.2, ONP: 6.6, IND: 7.0, OTH: 7.4 } },
  { date: '2025-05-03', v: { ALP: 34.56, COAL: 31.82, GRN: 12.2, ONP: 6.4, IND: 7.27, OTH: 7.75 } },
];
/** The point on the track for a date (flat after polling day). */
export function track2025(date: string) {
  const t = TRACK_2025;
  if (date <= t[0].date) return { ...t[0].v };
  for (let i = 1; i < t.length; i++) {
    if (date <= t[i].date) {
      const a = new Date(t[i - 1].date).getTime();
      const b = new Date(t[i].date).getTime();
      const f = (new Date(date).getTime() - a) / (b - a);
      const out = { ...t[i].v };
      for (const k of Object.keys(out) as (keyof typeof out)[]) out[k] = t[i - 1].v[k] + (t[i].v[k] - t[i - 1].v[k]) * f;
      return out;
    }
  }
  return { ...t[t.length - 1].v };
}

/** The Senate in January 2025 (senators elected in 2019 and 2022, as they then stood). */
export const SENATE_JAN_2025: Record<string, Record<string, number>> = {
  NSW: { ALP: 4, LIB: 4, NAT: 2, GRN: 2 },
  VIC: { ALP: 4, LIB: 3, NAT: 1, GRN: 1, IND: 2, TOP: 1 },
  QLD: { ALP: 3, LIB: 3, NAT: 1, GRN: 2, ONP: 2, IND: 1 },
  WA: { ALP: 4, LIB: 5, GRN: 2, IND: 1 },
  SA: { ALP: 4, LIB: 5, GRN: 2, CA: 1 },
  TAS: { ALP: 4, LIB: 4, GRN: 2, JLN: 1, IND: 1 },
  ACT: { ALP: 1, IND: 1 },
  NT: { ALP: 1, CLP: 1 },
};
/** The class elected in 2022, whose terms run to 2028 (the rest face the voters on 3 May 2025). */
export const SENATE_CONTINUING_2022: Record<string, Record<string, number>> = {
  NSW: { ALP: 2, LIB: 2, NAT: 1, GRN: 1 },
  VIC: { ALP: 2, LIB: 2, IND: 1, TOP: 1 },
  QLD: { ALP: 2, LIB: 1, NAT: 1, GRN: 1, ONP: 1 },
  WA: { ALP: 2, LIB: 2, GRN: 1, IND: 1 },
  SA: { ALP: 2, LIB: 3, GRN: 1 },
  TAS: { ALP: 2, LIB: 2, GRN: 1, IND: 1 },
};

/** The parliament the game starts in when it begins before the 2025 election. */
export const BASE_2022 = {
  baseYear: 2022,
  baseElection: '2022-05-21',
  baseLabel: '2022 federal election',
  govSince: '2022-06-01',
  upperSince: ['2022-07-01', '2019-07-01'] as [string, string],
};

/** The economy in January 2025: inflation back in the band, the cash rate still at its peak. */
export const ECONOMY_JAN_2025 = { unemployment: 4.0, inflation: 2.4, cashRate: 4.35, growth: 1.3, wages: 3.5 };

// ---------------------------------------------------------------- after the 2025 election: One Nation's surge
type Mood = { ALP: number; COAL: number; GRN: number; ONP: number; IND: number; OTH: number };
const mk = (ALP: number, COAL: number, GRN: number, ONP: number, other: number): Mood => ({ ALP, COAL, GRN, ONP, IND: other * 0.45, OTH: other * 0.55 });
/**
 * The national polls after the 2025 election (Newspoll where published; Resolve in December 2025).
 * Labor's honeymoon, the Coalition's collapse after the Liberal–National split, and One Nation's
 * surge from about 6% to 30% by mid-2026.
 */
export const REAL_FED_TRACK: { date: string; v: Mood }[] = [
  { date: '2025-05-03', v: { ALP: 34.56, COAL: 31.82, GRN: 12.2, ONP: 6.4, IND: 7.27, OTH: 7.75 } },
  { date: '2025-06-15', v: mk(37.5, 31, 12, 6, 13.5) },
  { date: '2025-07-15', v: mk(36, 29, 12, 8, 15) },
  { date: '2025-08-15', v: mk(36, 30, 12, 9, 13) },
  { date: '2025-09-15', v: mk(36, 27, 13, 10, 14) },
  { date: '2025-10-15', v: mk(36, 24, 11, 15, 14) },
  { date: '2025-11-15', v: mk(36, 24, 13, 15, 12) },
  { date: '2025-12-15', v: mk(33, 25, 12, 17, 13) },
  { date: '2026-01-15', v: mk(32, 21, 12, 22, 13) },
  { date: '2026-02-15', v: mk(32, 20, 11, 27, 10) },
  { date: '2026-03-15', v: mk(31, 21, 12, 26, 10) },
  { date: '2026-04-15', v: mk(31, 21, 13, 24, 11) },
  { date: '2026-05-15', v: mk(31, 20, 12, 27, 10) },
  { date: '2026-06-15', v: mk(33, 17, 13, 29, 8) },
  { date: '2026-07-15', v: mk(30, 19, 12, 30, 9) },
  { date: '2026-08-15', v: mk(29, 19, 13, 30, 9) },
];
/** Victorian state polls (RedBridge, Resolve), from the 2022 result. One Nation stood few Assembly candidates in 2022. */
export const REAL_VIC_TRACK: { date: string; v: Mood }[] = [
  { date: '2022-11-26', v: { ALP: 36.66, COAL: 34.42, GRN: 11.5, ONP: 1.96, IND: 5.44, OTH: 10.02 } },
  { date: '2025-01-15', v: mk(31, 38, 13, 3, 15) },
  { date: '2025-06-15', v: mk(31, 37, 13, 5, 14) },
  { date: '2025-10-15', v: mk(30, 35, 13, 9, 13) },
  { date: '2025-12-15', v: mk(29, 32, 13, 14, 12) },
  { date: '2026-02-15', v: mk(25, 28, 13, 24, 10) },
  { date: '2026-04-15', v: mk(27, 29, 13, 21, 10) },
  { date: '2026-06-25', v: mk(26, 26, 13, 27, 8) },
  { date: '2026-10-25', v: mk(25, 26, 12, 28, 9) },
  // the result, 28 November 2026 (ABC and VEC count, about three-quarters counted): the Coalition's
  // landslide, One Nation second on first preferences, Labor fourth behind the Greens in many seats
  { date: '2026-11-27', v: { ALP: 18.3, COAL: 35.6, GRN: 15.0, ONP: 20.6, IND: 4.5, OTH: 6.0 } },
];
function at(track: { date: string; v: Mood }[], date: string): Mood {
  if (date <= track[0].date) return { ...track[0].v };
  for (let i = 1; i < track.length; i++)
    if (date <= track[i].date) {
      const a = new Date(track[i - 1].date).getTime();
      const b = new Date(track[i].date).getTime();
      const f = (new Date(date).getTime() - a) / (b - a);
      const out = { ...track[i].v };
      for (const k of Object.keys(out) as (keyof Mood)[]) out[k] = track[i - 1].v[k] + (track[i].v[k] - track[i - 1].v[k]) * f;
      return out;
    }
  return { ...track[track.length - 1].v };
}
/** How far a state's One Nation surge runs relative to the national one. */
const STATE_SURGE: Record<string, number> = { nsw: 0.85, qld: 1.05, wa: 0.85, sa: 0.85, tas: 0.55, act: 0.3, nt: 0.75 };
/**
 * The real-world mood since a parliament's last election: how far each bloc has moved in the polls
 * from then to now. Added to the game's own target, so what the player does still pushes it about.
 * New Zealand has no One Nation and is left alone.
 */
export function realMood(jur: string, baseDate: string, date: string): Partial<Mood> | null {
  // One Nation's surge is Australian: New Zealand and Canada have their own polls
  if (!['federal', 'nsw', 'vic', 'qld', 'wa', 'sa', 'tas', 'act', 'nt'].includes(jur)) return null;
  if (jur === 'federal' || jur === 'vic') {
    const t = jur === 'vic' ? REAL_VIC_TRACK : REAL_FED_TRACK;
    const from = baseDate < t[0].date ? t[0].date : baseDate;
    const a = at(t, from);
    const b = at(t, date);
    const out: Partial<Mood> = {};
    for (const k of Object.keys(b) as (keyof Mood)[]) out[k] = b[k] - a[k];
    return out;
  }
  const f = STATE_SURGE[jur] ?? 0.7;
  const from = baseDate < '2025-05-03' ? '2025-05-03' : baseDate;
  const d = (at(REAL_FED_TRACK, date).ONP - at(REAL_FED_TRACK, from).ONP) * f;
  if (Math.abs(d) < 0.01) return null;
  // the surge comes mostly out of the Coalition, then Labor's outer-suburban and regional base
  return { ONP: d, COAL: -d * 0.55, ALP: -d * 0.3, OTH: -d * 0.1, IND: -d * 0.05 };
}
