// A statewide race county by county. Each county leans as it did for President in 2024 (its real
// result), moved by how much better or worse the race is running statewide than Harris and Trump
// did, with a little of the candidates' own pull, so the counties add back up to the state's count.
// Counties report through the night in a fixed order for each race, so a state's map fills in as
// its count does.
import { COUNTIES_BY_STATE, STATE_D24, type County } from '../data/usCounties';
import { raceCount, type UsRace } from './usa';
import type { ElectionNight } from './types';
import { SEAT_BY_ID } from './model';

export interface CountyResult {
  c: County;
  /** the winning side's party, and each side's share (%) when counted */
  dem2: number;
  pct: Record<string, number>;
  winner: string;
  margin: number;
  /** points better (+) or worse (-) for the Democrats than in 2024 */
  shift: number;
  /** share of the county's vote counted (0 to 1) */
  counted: number;
  votes: number;
}

const h01 = (t: string) => {
  let h = 2166136261;
  for (const ch of t) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 100000) / 100000;
};
const logit = (p: number) => Math.log(p / (100 - p));
const unlogit = (x: number) => 100 / (1 + Math.exp(-x));

/** The Democratic two-party share in every county for a state whose race runs at `dem2` statewide.
 *  The swing is applied on the logit scale (as in real elections: a deep-red county moves less in
 *  points than a tossup one), then nudged until the counties add up to the statewide figure. */
export function countyShares(st: string, dem2: number, key: string, spread = 2.2): Record<string, number> {
  const cs = COUNTIES_BY_STATE[st] ?? [];
  const tot = cs.reduce((a, c) => a + c.votes, 0) || 1;
  const noise = Object.fromEntries(cs.map((c) => [c.fips, (h01(key + c.fips) - 0.5) * 2 * spread * 0.04]));
  const base = Object.fromEntries(cs.map((c) => [c.fips, logit(Math.max(1, Math.min(99, c.d24)))]));
  let shift = logit(Math.max(1, Math.min(99, dem2))) - logit(Math.max(1, Math.min(99, STATE_D24[st] ?? 50)));
  const at = (k: number) => Object.fromEntries(cs.map((c) => [c.fips, unlogit(base[c.fips] + k + noise[c.fips])]));
  for (let i = 0; i < 8; i++) {
    const s = at(shift);
    const avg = cs.reduce((a, c) => a + s[c.fips] * c.votes, 0) / tot;
    shift += (logit(Math.max(1, Math.min(99, dem2))) - logit(Math.max(1, Math.min(99, avg))));
  }
  return at(shift);
}

/** How far each county has counted when the state as a whole is `counted` (0 to 1) through: the
 *  small rural counties first, the big cities last, each in its own order. */
export function countyCounted(st: string, counted: number, key: string): Record<string, number> {
  const cs = COUNTIES_BY_STATE[st] ?? [];
  const out: Record<string, number> = {};
  if (counted <= 0) {
    for (const c of cs) out[c.fips] = 0;
    return out;
  }
  if (counted >= 1) {
    for (const c of cs) out[c.fips] = 1;
    return out;
  }
  const big = Math.max(...cs.map((c) => c.votes), 1);
  for (const c of cs) {
    // each county starts reporting at its own moment and takes a while to finish
    const start = Math.min(0.85, h01('s' + key + c.fips) * 0.55 + Math.sqrt(c.votes / big) * 0.3);
    const len = 0.15 + h01('l' + key + c.fips) * 0.35;
    out[c.fips] = Math.max(0, Math.min(1, (counted - start) / len));
  }
  return out;
}

/** Every county of a race at this moment of the night. */
export function raceCounties(r: UsRace, night?: ElectionNight): CountyResult[] {
  const cs = COUNTIES_BY_STATE[r.st] ?? [];
  if (!cs.length) return [];
  // from the archive: the race as decided
  const decided = { pct: r.pct ?? { ALP: 50, LIB: 50, OTH: 0 }, counted: 1 };
  const now = night ? raceCount(night, r) : decided;
  const fin = night ? raceCount(night, r, true) : decided;
  const left = Object.keys(now.pct).find((p) => p !== 'LIB' && p !== 'OTH') ?? 'ALP';
  const two = (p: Record<string, number>) => ((p[left] ?? 0) / Math.max(1, (p[left] ?? 0) + (p.LIB ?? 0))) * 100;
  const sharesF = countyShares(r.st, two(fin.pct), r.id);
  const cnt = countyCounted(r.st, now.counted, r.id);
  const minor = fin.pct.OTH ?? 0;
  // the counties' votes add up to the race's own turnout (their 2024 totals give each county its share)
  let raceVotes = 0;
  for (const [id, ns] of Object.entries(night?.seats ?? {})) if (SEAT_BY_ID[id]?.state === r.st) raceVotes += ns.formalTotal;
  const had = cs.reduce((a, c) => a + c.votes, 0) || 1;
  const scale = raceVotes > 0 ? raceVotes / had : 1;
  return cs.map((c) => {
    const k = cnt[c.fips];
    // early returns from a county run a little away from where it ends up
    const wob = (h01('w' + r.id + c.fips) - 0.5) * 8 * (1 - k);
    const d = Math.max(1, Math.min(99, sharesF[c.fips] + (r.local?.[c.fips] ?? 0) + (k > 0 ? wob : 0)));
    const pct: Record<string, number> = { [left]: (d * (100 - minor)) / 100, LIB: ((100 - d) * (100 - minor)) / 100, OTH: minor };
    return { c, dem2: d, pct, winner: d >= 50 ? left : 'LIB', margin: Math.abs(pct[left] - pct.LIB), shift: d - c.d24, counted: k, votes: Math.round(c.votes * scale * k) };
  });
}

/** The counties in a statewide primary: each candidate strongest at home and where their wing is. */
export function primaryCounties(st: string, key: string, cands: { id: string; pct: number; wing?: number }[], counted: number) {
  const cs = COUNTIES_BY_STATE[st] ?? [];
  const cnt = countyCounted(st, counted, key);
  const avgLean = cs.reduce((a, c) => a + c.d24 * c.votes, 0) / (cs.reduce((a, c) => a + c.votes, 0) || 1);
  // each candidate has a home base: a cluster of counties where they run well ahead
  const homes = cands.map((x) => cs[Math.floor(h01('home' + key + x.id) * cs.length)]);
  const pull = cs.map((c) =>
    cands.map((x, i) => {
      const h = homes[i];
      const dist = h ? Math.hypot(h.c[0] - c.c[0], h.c[1] - c.c[1]) : 999;
      const home = Math.exp(-dist / 60) * 0.6;
      // the left of a party does better in its bluer counties, the right in its redder ones
      const lean = (x.wing ?? 0) * ((c.d24 - avgLean) / 25) * 0.35;
      const n = (h01(key + x.id + c.fips) - 0.5) * 0.35;
      return Math.exp(home + lean + n);
    }),
  );
  // scaled so the counties add back up to each candidate's statewide share
  const mult = cands.map((x) => Math.max(0.2, x.pct));
  const share = () => pull.map((row) => {
    const raw = row.map((v, i) => v * mult[i]);
    const t = raw.reduce((a, b) => a + b, 0) || 1;
    return raw.map((v) => (v / t) * 100);
  });
  const W = cs.reduce((a, c) => a + c.votes, 0) || 1;
  for (let it = 0; it < 6; it++) {
    const sh = share();
    cands.forEach((x, i) => {
      const got = sh.reduce((a, row, j) => a + row[i] * cs[j].votes, 0) / W;
      if (got > 0) mult[i] *= Math.max(0.2, x.pct) / got;
    });
  }
  const sh = share();
  return cs.map((c, j) => {
    const pct = Object.fromEntries(cands.map((x, i) => [x.id, sh[j][i]]));
    const order = [...cands].sort((a, b) => pct[b.id] - pct[a.id]);
    return { c, pct, winner: order[0]?.id ?? '', margin: order.length > 1 ? pct[order[0].id] - pct[order[1].id] : 100, counted: cnt[c.fips], votes: Math.round(c.votes * 0.3 * cnt[c.fips]) };
  });
}
