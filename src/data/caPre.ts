// Canada going into 2025: each riding's holder and MP going in, and its real 2025 candidates and vote
// (data/caPre2025.json, built by scripts/geo/ca/build_pre.py).
import pre from './caPre2025.json';

export type PreSeat = { h: string; m: string | null; r: number; c: [string, string, number][] };
export const CA_PRE = pre as unknown as Record<string, PreSeat>;

/** The House going into 2025 (the parties as they stood at dissolution). */
export const CA_PRE_HOLDERS: Record<string, string> = Object.fromEntries(Object.entries(CA_PRE).map(([k, v]) => [k, v.h]));
/** Each riding's real 2025 vote, as shares (for steering the night). */
export const CA_2025_SHARES: Record<string, Record<string, number>> = Object.fromEntries(
  Object.entries(CA_PRE).map(([k, v]) => {
    const tot = v.c.reduce((a, c) => a + c[2], 0) || 1;
    const o: Record<string, number> = {};
    for (const [, p, n] of v.c) o[p] = (o[p] ?? 0) + (n / tot) * 100;
    return [k, o];
  }),
);
export const CA_2025_WINNERS: Record<string, string> = Object.fromEntries(Object.entries(CA_PRE).map(([k, v]) => [k, v.c[0]?.[1] ?? v.h]));

/** The leaders in January 2025. */
export const CA_LEADERS_JAN2025: Record<string, string> = { ALP: 'Justin Trudeau', LIB: 'Pierre Poilievre', BQ: 'Yves-François Blanchet', NDP: 'Jagmeet Singh', GRN: 'Elizabeth May', PPC: 'Maxime Bernier' };


/** The national polls on the way to 28 April 2025 (poll averages; the result on the day). */
export const CA_TRACK_2025: [string, Record<string, number>][] = [
  ['2025-01-06', { ALP: 20.5, COAL: 44.5, NDP: 18.5, BQ: 8.3, GRN: 3.6, PPC: 3.0, IND: 0.4, OTH: 1.2, ONP: 0 }],
  ['2025-02-01', { ALP: 25.0, COAL: 42.0, NDP: 16.5, BQ: 8.0, GRN: 3.4, PPC: 3.0, IND: 0.4, OTH: 1.2, ONP: 0 }],
  ['2025-03-01', { ALP: 32.0, COAL: 39.0, NDP: 13.0, BQ: 7.5, GRN: 3.0, PPC: 2.6, IND: 0.3, OTH: 1.1, ONP: 0 }],
  ['2025-03-23', { ALP: 38.5, COAL: 37.5, NDP: 10.0, BQ: 7.0, GRN: 2.6, PPC: 2.0, IND: 0.3, OTH: 1.0, ONP: 0 }],
  ['2025-04-14', { ALP: 43.0, COAL: 39.0, NDP: 8.0, BQ: 6.5, GRN: 1.8, PPC: 1.2, IND: 0.2, OTH: 0.6, ONP: 0 }],
  ['2025-04-28', { ALP: 43.88, COAL: 41.42, NDP: 6.3, BQ: 6.31, GRN: 1.22, PPC: 0.67, IND: 0.11, OTH: 0.1, ONP: 0 }],
];
