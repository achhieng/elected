import { govLeadIds } from './helpers';
import { US_STATE, US_STATE_NAMES } from '../data/us';
import { usNight, callRaces } from './usa';
import { trailTurnout } from './usTrail';
import { nationalLocalBoost } from './seatPartyVote';
import { partyVoteOf } from './mmp';
import { CA_2025_SHARES } from '../data/caPre';
import { JUR, localZone, CA_CLOSE } from './jur';
import { plainView } from './plain';
// Election-night count simulation: booths report in time order (ordinary
// polling places, then pre-poll centres, then postals), the 2CP count follows
// the primaries, and seats are projected with booth-matched swings.
import type { ElectionNight, GameState, NightBooth, NightSeat } from './types';
import { Rng } from './rng';
import { calibrated, contestHolder, SEATS, SEAT_BY_ID, flowFor, modelPrimaries, prevPrimaries, seatOutcome, normalise, lastFederal } from './model';
import { blocOf, isCoalition } from '../data/parties';
import { runIrv } from './preferential';

export const CLOSE: Record<string, number> = { NSW: 1080, VIC: 1080, QLD: 1080, TAS: 1080, ACT: 1080, SA: 1110, NT: 1110, WA: 1200, NMR: 1080, NEMR: 1080, SMR: 1080, SEMR: 1080, WMR: 1080, EVR: 1080, NVR: 1080, WVR: 1080 };

const BOOTH_WORDS = ['Public School', 'Primary School', 'Community Hall', 'Uniting Church Hall', 'Scout Hall', 'High School', 'Bowling Club', 'Memorial Hall', 'Library', 'Sports Centre', 'RSL Hall', 'Town Hall', 'Kindergarten', 'Surf Club', 'Neighbourhood Centre'];
// Real localities inside each seat (GeoNames places matched to the electoral maps), so the booths carry
// the names an electoral commission would give them: the AEC names a polling place after its locality
// ("Balmain", "Balmain North"); the states and New Zealand name it after the venue.
import PLACES from '../data/pollingPlaces.json';
import { REAL_2026 } from '../data/real2026';
import { realBoothResult, realBooths, realLean, realSeatResult } from './realBooths';
// New Zealand: the Electoral Commission's own voting places (2026 list; a 2023 electorate takes its successor's)
import NZ_BOOTHS from '../data/nzBooths.json';
const AEC_SUFFIX = ['', ' North', ' South', ' East', ' West', ' Central', ' Heights', ' Park', ' Hill', ' Junction'];
const VENUES: Record<string, string[]> = {
  nsw: ['Public School', 'Community Hall', 'High School', 'Uniting Church Hall', 'Community Centre', 'Anglican Church Hall', 'Scout Hall', 'RSL Club'],
  vic: ['Primary School', 'Community Centre', 'Secondary College', 'Uniting Church Hall', 'Senior Citizens Centre', 'Kindergarten', 'Scout Hall'],
  qld: ['State School', 'Community Hall', 'State High School', 'Uniting Church Hall', 'Bowls Club', 'Memorial Hall'],
  wa: ['Primary School', 'Community Centre', 'Senior High School', 'Recreation Centre', 'Uniting Church Hall', 'Town Hall'],
  sa: ['Primary School', 'Community Centre', 'Uniting Church Hall', 'Institute', 'High School', 'Scout Hall'],
  tas: ['Primary School', 'Community Hall', 'Memorial Hall', 'District School', 'Uniting Church Hall', 'Town Hall'],
  nt: ['Primary School', 'Community Hall', 'School', 'Library', 'Recreation Centre'],
  act: ['Primary School', 'Community Hall', 'High School', 'Shops Community Room', 'Uniting Church Hall'],
  nz: ['School', 'Community Hall', 'Community Centre', 'Memorial Hall', 'Church Hall', 'Library', 'Bowling Club'],
};
/** What an early-voting centre is called where the count is happening. */
export function earlyName(place: string) {
  const j = JUR.id;
  if (j === 'federal') return `${place} Pre-Poll Voting Centre (PPVC)`;
  if (j === 'nz') return `${place} Advance Voting Place`;
  if (j === 'tas') return `${place} Pre-Poll Centre`;
  return `${place} Early Voting Centre (EVC)`;
}
function placesFor(id: string, electorate?: string): string[] {
  const tab = (PLACES as unknown as Record<string, Record<string, string[]>>)[JUR.id];
  return (tab?.[id] ?? (electorate ? tab?.[electorate] : undefined) ?? []).slice();
}
function boothName(places: string[], i: number, used: Set<string>): string | undefined {
  if (!places.length) return undefined;
  const venues = VENUES[JUR.id];
  for (let k = 0; k < 120; k++) {
    const n = i + k * places.length;
    const base = places[n % places.length];
    const round = Math.floor(n / places.length);
    let name: string;
    if (JUR.id === 'federal' || !venues) {
      // a locality already named for a direction ("Wantirna South") takes no second one
      const suffixes = AEC_SUFFIX.filter((x, j) => j === 0 || !new RegExp(`\\b(North|South|East|West|Central|Upper|Lower)\\b|${x.trim()}`).test(base));
      name = `${base}${suffixes[round % suffixes.length]}${round >= suffixes.length ? ` ${Math.floor(round / suffixes.length) + 1}` : ''}`;
    } else {
      // the states and New Zealand name the venue: every venue in the locality, then its parts
      const v = venues[(round + (n % 3)) % venues.length];
      const part = Math.floor(round / venues.length);
      const dir = part === 0 || /\b(North|South|East|West|Central)\b/.test(base) ? (part ? ` ${part + 1}` : '') : AEC_SUFFIX[part % AEC_SUFFIX.length];
      name = /\d$/.test(dir) ? `${base} ${v}${dir}` : `${base}${dir} ${v}`;
    }
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  return undefined;
}
const SUBURB_BITS = ['North', 'South', 'East', 'West', 'Upper', 'Lower', 'Central', 'Park', 'Hill', 'Creek', 'Vale', 'Heights', 'Beach', 'Junction', 'Gardens'];

function lean(rng: Rng, parties: string[], kind: NightBooth['kind'], sd: number) {
  const l: Record<string, number> = {};
  const swing = rng.normal(0, sd); // ALP-vs-Coalition lean at this booth
  for (const p of parties) {
    const b = blocOf(p);
    let v = 0;
    if (b === 'ALP') v = swing;
    else if (b === 'COAL') v = -swing;
    else if (b === 'GRN') v = rng.normal(0, sd * 0.45) + swing * 0.15;
    else v = rng.normal(0, sd * 0.25);
    if (kind === 'prepoll') v += b === 'COAL' ? 1.6 : b === 'GRN' ? -1.6 : b === 'ALP' ? 0.4 : 0;
    if (kind === 'postal') v += JUR.presidential ? (b === 'COAL' ? -5 : b === 'ALP' ? 5 : 0) : b === 'COAL' ? 6.5 : b === 'GRN' ? -3 : b === 'ALP' ? -3 : b === 'IND' ? -0.5 : 0;
    if (kind === 'ordinary' && JUR.presidential) v += b === 'COAL' ? 2.5 : b === 'ALP' ? -2.5 : 0;
    l[p] = v;
  }
  return l;
}

/** A real lean with a little spread: the early voting centres' are known only all together. */
function jitter(rng: Rng, l: Record<string, number>, sd: number) {
  const o: Record<string, number> = {};
  for (const [p, v] of Object.entries(l)) o[p] = v + rng.normal(0, sd);
  return o;
}

function applyLean(base: Record<string, number>, l: Record<string, number>) {
  const o: Record<string, number> = {};
  for (const p of Object.keys(base)) o[p] = Math.max(base[p] > 0 ? 0.05 : 0, base[p] + (base[p] > 0 ? l[p] ?? 0 : 0));
  return normalise(o);
}

/** The United States: the share of ballots cast by mail (the West votes almost all by mail). */
const US_ALL_MAIL = new Set(['CA', 'CO', 'HI', 'NV', 'OR', 'UT', 'VT', 'WA']);
const US_EARLY_FIRST = new Set(['FL', 'GA', 'NC', 'AZ', 'TX', 'OH', 'IN', 'KY', 'VA', 'SC', 'TN', 'IA', 'NV', 'CO', 'NM', 'OK', 'AR', 'LA', 'MS', 'AL', 'MT', 'KS', 'NE', 'ID', 'UT', 'WY', 'SD', 'ND', 'MO', 'WV', 'NH', 'DE', 'MD', 'CT', 'RI', 'MA', 'ME', 'MN', 'NJ', 'IL', 'HI', 'OR', 'WA', 'VT']);
const US_MAIL_LATE = new Set(['PA', 'WI', 'MI', 'NY', 'CA', 'AK', 'NV', 'AZ']);
/** The last batches on an American election night: about 5am Eastern (Alaska, Hawaii, California's mail). */
export const US_MAX_CLOCK = 1740;
function usMailShare(st: string) {
  return US_ALL_MAIL.has(st) ? 0.6 : ['AZ', 'MT', 'CA', 'NJ', 'NY', 'MD', 'FL', 'PA', 'MI', 'WI', 'IL', 'MA', 'DE', 'NM'].includes(st) ? 0.3 : 0.15;
}
const PRECINCT_WORDS = ['Ward', 'Precinct', 'Township', 'Borough', 'Precinct', 'Ward'];
function usPrecinct(seatId: string, i: number) {
  const st = SEAT_BY_ID[seatId]?.state ?? '';
  const n = i + 1;
  return `${US_STATE_NAMES[st] ?? st} ${PRECINCT_WORDS[(n * 7 + seatId.length) % PRECINCT_WORDS.length]} ${String(n * 3 + (seatId.charCodeAt(3) % 3)).padStart(2, '0')}`;
}

export function createNight(stateIn: GameState, rng: Rng, opts: { seats?: string[]; byElection?: boolean; date?: string } = {}): ElectionNight {
  const state = plainView(stateIn);
  const seats: Record<string, NightSeat> = {};
  const maxAt = JUR.presidential ? US_MAX_CLOCK : 1530;
  // correlated state-level polling error on election day
  const stateErr: Record<string, number> = {};
  for (const st of Object.keys(CLOSE)) stateErr[st] = rng.normal(0, 1.1);
  // turnout of the people entitled to vote: nine in ten where voting is compulsory; in America about 64 in 100
  // in a presidential year and 47 in a midterm (the seats' enrolment there is the voting-eligible population)
  const usYear = +(opts.date ?? state.electionDate).slice(0, 4);
  const turnout = JUR.presidential ? (usYear % 4 === 0 ? 0.645 : 0.47) + rng.normal(0, 0.012) : 0.895 + rng.normal(0, 0.008);
  // the real 2026 state elections, on their real day: the seats have been steered onto their real
  // result (engine/realSteer.ts), so the night adds only a little noise of its own
  const real26 = REAL_2026[JUR.id];
  const realDay = !!real26 && !opts.byElection && !state.flags.startVote && (opts.date ?? state.electionDate) === real26.date;
  const govBloc = govLeadIds(state);
  const hcLead: Record<string, string> = {};
  for (const data of (opts.seats ? SEATS.filter((d) => opts.seats!.includes(d.id)) : SEATS).filter((d) => !d.list)) {
    // a multi-member constituency is one ballot: its first place is modelled, and the others take a copy of it below
    if (JUR.hareClark && data.electorate) {
      if (hcLead[data.electorate]) continue;
      hcLead[data.electorate] = data.id;
    }
    const truth = modelPrimaries(state, data.id, { rng, noise: realDay ? 0.25 : (state.settings.pollAccuracy === 'wild' ? 1.4 : state.settings.pollAccuracy === 'accurate' ? 0.7 : 1) * (opts.byElection ? 1.4 : 1) });
    // Canada, 28 April 2025: every riding counts as it really did (the player's own race is theirs)
    if (realDay && JUR.id === 'ca' && CA_2025_SHARES[data.id] && !Object.values(state.seats[data.id]?.candidates ?? {}).includes(state.player.personId)) {
      const real = CA_2025_SHARES[data.id];
      for (const k of Object.keys(truth)) delete truth[k];
      for (const [k, v] of Object.entries(real)) truth[k] = Math.max(0.05, v);
      // the closest ridings were decided by a handful of votes (Terrebonne by one): keep the real winner ahead
      const [w1, w2] = Object.entries(truth).sort((x, y) => y[1] - x[1]);
      if (w1 && w2 && w1[1] - w2[1] < 0.4) truth[w1[0]] += 0.4 - (w1[1] - w2[1]);
    }
    // by-elections usually swing against the government, and turnout is lower
    if (opts.byElection) for (const p of Object.keys(truth)) if (govBloc.includes(p)) truth[p] = Math.max(1, truth[p] - rng.range(1, 5));
    // state error moves ALP vs Coalition
    const e = realDay ? 0 : stateErr[data.state] ?? (stateErr[data.state] = rng.normal(0, 1.1));
    const adj: Record<string, number> = { ...truth };
    const coal = Object.keys(adj).filter(isCoalition);
    if (adj.ALP) adj.ALP += e;
    for (const c of coal) adj[c] -= e / Math.max(1, coal.length);
    const t = normalise(adj);
    const prev = prevPrimaries(state, data.id);
    const parties = [...new Set([...Object.keys(t), ...Object.keys(prev)])];
    // (a special election in America draws about half a general election's vote; few American ballots are spoiled)
    const formal = JUR.presidential
      ? Math.round(data.enrolment * (turnout * (opts.byElection ? 0.5 : 1) * (1 + trailTurnout(state, data.state)) + rng.normal(0, 0.02)) * (1 - (0.008 + rng.range(0, 0.012))))
      : Math.round(data.enrolment * (turnout - (opts.byElection ? 0.1 : 0) + rng.normal(0, 0.01)) * (1 - (0.045 + rng.range(0, 0.03))));
    const booths: NightBooth[] = [];
    // how many booths report: 48 to 70 in a federal division, 12 to 25 in a state district, 4 to 12
    // in a Territory division, and more in a big Hare-Clark electorate (rural seats at the top end)
    const lean0 = data.cls === 'rural' ? 0.75 : data.cls === 'provincial' ? 0.55 : data.cls === 'outer' ? 0.4 : 0.25;
    const range: [number, number] = JUR.id === 'nt' ? [4, 12] : JUR.presidential ? [26, 52] : JUR.mmp ? [28, 46] : JUR.hareClark ? [30, 55] : JUR.state ? [12, 25] : [48, 70];
    const span = range[1] - range[0];
    const total = Math.round(range[0] + span * Math.min(1, Math.max(0, lean0 + rng.normal(0, 0.18))));
    const nPost = total <= 8 ? 2 : 4;
    let nPre = total <= 8 ? 1 : total <= 25 ? rng.int(1, 3) : rng.int(3, 6);
    // New Zealand counts every voting place on its list (the biggest Māori electorates capped at 80)
    const nzCount = JUR.id === 'nz' ? ((NZ_BOOTHS as Record<string, string[]>)[data.id]?.length ?? 0) : 0;
    // the seat's real polling places, where they are on file: every election-day booth (the biggest
    // ones first, capped at 90) and its pre-poll centres
    const real = !JUR.hareClark ? realBooths(JUR.id, data.id) : undefined;
    const realOrd = real ? real.o.slice(0, 90) : [];
    const nOrd = realOrd.length || (nzCount ? Math.min(80, nzCount) : Math.max(1, total - nPre - nPost));
    if (real?.e.length) nPre = Math.min(6, real.e.length);
    // the real count, booth by booth, where it is on file (Victoria 2026): each booth's lean from its
    // seat, the early and postal votes' too, and how the vote really split between them
    const rr = real ? realSeatResult(JUR.id, data.id) : undefined;
    const rk = rr && rr.k[0] + rr.k[1] + rr.k[2] > 0 ? rr.k.map((x) => x / (rr.k[0] + rr.k[1] + rr.k[2])) : undefined;
    // American states vote early and by mail: about a third of ballots on Election Day in the West
    const usMail = JUR.presidential ? usMailShare(data.state) : 0;
    const ordShare = rk ? rk[0] : JUR.presidential ? 0.97 - usMail - 0.3 + rng.normal(0, 0.03) : 0.44 + rng.normal(0, 0.03);
    const postShare = rk ? rk[2] : JUR.presidential ? usMail + rng.normal(0, 0.02) : 0.12 + rng.normal(0, 0.015);
    const preShare = 1 - ordShare - postShare;
    // a state counts on its own clock: polls close at 6pm local time
    // New Zealand's polls close at 7pm
    // Canada's federal polls close from east to west; outside Australia the small rural polls report first
    const abroad = JUR.canada || !!JUR.nordic;
    const clsLate = abroad ? { rural: 0, provincial: 14, outer: 34, inner: 48 }[data.cls] ?? 14 : 0;
    const close = (JUR.presidential ? US_STATE[data.state]?.close ?? 1200 : JUR.mmp ? 1140 : JUR.id === 'ca' ? CA_CLOSE[data.state] ?? 1230 : JUR.state ? 1080 : CLOSE[data.state]) + clsLate;
    // when the early vote and the mail are counted: before Election Day in Florida, Georgia, North
    // Carolina and Arizona; last of all in Pennsylvania and Wisconsin, and over days in California
    const usEarlyFirst = JUR.presidential && US_EARLY_FIRST.has(data.state);
    // (Canada's real 2025 count: the polling stations scatter only a little around the riding's real result)
    const sd = realDay && JUR.id === 'ca' ? 0.05 : { inner: 6, outer: 5, provincial: 6, rural: 7 }[data.cls];
    // ordinary booths with log-normal sizes (a real booth keeps roughly the size it is expected to be)
    const estMid = realOrd.length ? [...realOrd.map((b) => b[3]).filter((v) => v > 0)].sort((a, b) => a - b)[Math.floor(realOrd.filter((b) => b[3] > 0).length / 2)] || 800 : 0;
    const sizes = Array.from({ length: nOrd }, (_, i) => (realOrd[i] ? (realOrd[i][3] > 0 ? realOrd[i][3] : estMid * Math.exp(rng.normal(0, 0.5))) * (rr && realBoothResult(JUR.id, data.id, realOrd[i][0]) ? 1 : Math.exp(rng.normal(0, 0.15))) : Math.exp(rng.normal(0, 0.7))));
    const sTot = sizes.reduce((a, b) => a + b, 0);
    const sMid = [...sizes].sort((a, b) => a - b)[Math.floor(sizes.length / 2)] || 1;
    const places = placesFor(data.id, data.electorate);
    const used = new Set<string>();
    // the real voting places, in a random order (the biggest Māori electorates have hundreds)
    const realNz = JUR.id === 'nz' ? [...((NZ_BOOTHS as Record<string, string[]>)[data.id] ?? [])].sort(() => rng.next() - 0.5) : [];
    const remote = data.cls === 'rural' && (JUR.id === 'nt' || ['lingiari', 'durack', 'kennedy', 'leichhardt', 'grey', 'o-connor', 'maranoa', 'parkes'].includes(data.id));
    sizes.forEach((sz, i) => {
      const votes = Math.max(40, Math.round((formal * ordShare * sz) / sTot));
      const rb = rr && realOrd[i] ? realBoothResult(JUR.id, data.id, realOrd[i][0]) : undefined;
      const l = rb && rr ? realLean(parties, rb[1], rr.T) : lean(rng, parties, 'ordinary', sd);
      // the small polls are the country ones: they lean to the conservative and rural parties and report
      // first; the big city polls lean the other way and come late (the leans are centred afterwards, so
      // only the order of the count changes, not the result)
      const small = abroad ? Math.max(-1.4, Math.min(1.4, Math.log(sMid / sz) * 1.6)) : 0;
      if (abroad) for (const p of parties) l[p] = (l[p] ?? 0) + small * 5 * Math.max(-1, Math.min(1, (state.parties[p]?.social ?? 0) / 6)) * Math.min(1, (t[p] ?? 0) / 18);
      const at = abroad ? close + 12 + rng.range(0, 40) + (1 - (small + 1.4) / 2.8) * 105 : JUR.presidential ? close + (usEarlyFirst ? 45 : 25) + rng.range(0, 150) + Math.min(60, votes / 120) : close + 18 + rng.range(0, 110) + Math.min(60, votes / 80);
      booths.push({
        kind: 'ordinary',
        name: ((bit: string, word: string) => {
          if (realOrd[i]) return realOrd[i][0];
          if (JUR.presidential) return usPrecinct(data.id, i);
          if (remote && i >= nOrd - 2) return `Remote Mobile Team ${nOrd - i}`;
          if (realNz[i] && !used.has(realNz[i])) {
            used.add(realNz[i]);
            return realNz[i];
          }
          const real = boothName(places, i, used);
          if (real) return real;
          // no locality on file: the seat's name, a part of it, and a venue
          const dir = ['North', 'South', 'East', 'West', 'Central'].includes(bit) ? ` ${bit}` : '';
          const venue = VENUES[JUR.id]?.[i % VENUES[JUR.id].length] ?? word;
          let made = JUR.id === 'federal' ? `${data.name}${dir || (i ? ` ${i + 1}` : '')}` : `${data.name}${dir} ${venue}`;
          for (let k = 2; used.has(made); k++) made = `${made.replace(/ \d+$/, '')} ${k}`;
          used.add(made);
          return made;
        })(rng.pick(SUBURB_BITS), rng.pick(BOOTH_WORDS)),
        votes,
        lean: l,
        prev: {},
        cur: {},
        reportAt: Math.round(at),
        tcpAt: Math.round(at + rng.range(12, 50)),
        reported: false,
        tcpReported: false,
      });
    });
    // early voting centres differ in size: the big one in the main town, smaller ones further out
    const preSizes = Array.from({ length: nPre }, () => Math.exp(rng.normal(0, 0.35)));
    const preTot = preSizes.reduce((a, b) => a + b, 0);
    for (let i = 0; i < nPre; i++) {
      const votes = Math.round((formal * preShare * preSizes[i]) / preTot);
      const at = JUR.presidential ? (usEarlyFirst ? close + 3 + rng.range(0, 20) : close + 60 + rng.range(0, 160)) : close + 95 + rng.range(0, 190);
      const preName = JUR.presidential ? `Early Voting${nPre > 1 ? ` (Batch ${i + 1})` : ''}` : real?.e[i] ? real.e[i][0] : earlyName(JUR.id === 'nz' ? data.name : places.length ? places[i % places.length] : data.name) + ((places.length ? i >= places.length : i > 0) ? ` ${Math.floor(i / Math.max(1, places.length)) + 1}` : '');
      booths.push({ kind: 'prepoll', name: preName, votes, lean: rr ? jitter(rng, realLean(parties, rr.E, rr.T), 0.8) : lean(rng, parties, 'prepoll', sd * 0.4), prev: {}, cur: {}, reportAt: Math.round(at), tcpAt: Math.round(at + rng.range(20, 60)), reported: false, tcpReported: false });
    }
    const postalBatches = nPost === 2 ? [0.6, 0.4] : [0.4, 0.25, 0.2, 0.15];
    postalBatches.forEach((share, i) => {
      const votes = Math.round(formal * postShare * share);
      // every batch is in by about 1:30am so the night finishes with the whole count done
      const at = JUR.presidential ? (usEarlyFirst && i === 0 ? close + 5 + rng.range(0, 15) : Math.min(US_MAX_CLOCK - (3 - i) * 20, close + (US_MAIL_LATE.has(data.state) ? 200 : 60) + i * 70 + rng.range(0, 90))) : i === 0 ? close + 110 + rng.range(0, 140) : Math.min(1520 - (3 - i) * 15, close + 160 + i * 45 + rng.range(0, 90));
      booths.push({ kind: 'postal', name: `${JUR.mmp ? 'Special Votes' : JUR.presidential ? 'Mail Ballots' : 'Postal Votes'} (Batch ${i + 1})`, votes, lean: rr ? jitter(rng, realLean(parties, rr.P, rr.T), 0.6) : lean(rng, parties, 'postal', 1.2), prev: {}, cur: {}, reportAt: Math.round(at), tcpAt: Math.round(at + 25), reported: false, tcpReported: false });
    });
    // centre the leans so the full count lands on the modelled result
    const totalVotes = booths.reduce((a, b) => a + b.votes, 0);
    const meanLean: Record<string, number> = {};
    for (const p of parties) meanLean[p] = booths.reduce((a, b) => a + (b.lean[p] ?? 0) * b.votes, 0) / totalVotes;
    for (const b of booths) {
      for (const p of parties) b.lean[p] = (b.lean[p] ?? 0) - meanLean[p];
      b.prev = applyLean(prev, b.lean);
      b.cur = applyLean(t, b.lean);
    }
    // the AEC selects the expected final two from the previous result
    const lastTcp = lastFederal(state)?.seats[data.id]?.tcp;
    const pair: [string, string] = lastTcp && lastTcp.length === 2 ? [lastTcp[0].party, lastTcp[1].party] : [SEAT_BY_ID[data.id].tcp[0].party, SEAT_BY_ID[data.id].tcp[1].party];
    // if the selected party no longer runs, fall back to the top two primaries
    const fixedPair = pair.every((p) => (t[p] ?? 0) > 0) ? pair : (Object.keys(t).sort((a, b) => t[b] - t[a]).slice(0, 2) as [string, string]);
    seats[data.id] = {
      id: data.id,
      booths: booths
        .map((b) => ({ ...b, reportAt: Math.min(b.reportAt, maxAt), tcpAt: Math.min(Math.max(b.tcpAt, Math.min(b.reportAt, maxAt) + 5), maxAt + 25) }))
        .sort((a, b) => a.reportAt - b.reportAt),
      counted: {},
      countedTotal: 0,
      formalTotal: totalVotes,
      pair: fixedPair,
      tcpCounted: [0, 0],
      pairMismatch: false,
      projection: null,
      status: 'awaiting',
      truth: t,
    };
  }
  // Hare-Clark: every member's place in an electorate is counted from the same ballots
  if (JUR.hareClark) {
    const lead: Record<string, string> = {};
    for (const d of SEATS) {
      if (!d.electorate || (opts.seats && !opts.seats.includes(d.id))) continue;
      const first = lead[d.electorate];
      if (!first) {
        if (seats[d.id]) lead[d.electorate] = d.id;
      } else seats[d.id] = { ...structuredClone(seats[first]), id: d.id };
    }
  }
  // MMP: the party vote is a ballot of its own, counted nationally alongside the electorates
  let mmp: ElectionNight['mmp'];
  if (JUR.mmp && !opts.byElection) {
    const acc = state.settings.pollAccuracy === 'wild' ? 1.6 : state.settings.pollAccuracy === 'accurate' ? 0.6 : 1;
    const pv = partyVoteOf(state.national.primary as Record<string, number>);
    // the electorate campaigns lift the national party vote too (half of what they do for the electorate vote)
    for (const [p, v] of Object.entries(nationalLocalBoost(state))) if (pv[p] !== undefined) pv[p] = Math.max(0.1, pv[p] + v);
    const truth: Record<string, number> = {};
    const early: Record<string, number> = {};
    // independents stand only for electorates: there is no party vote for them, so it goes to the
    // parties in proportion (most independent voters back a party with their party vote)
    if (pv.IND) {
      const ind = pv.IND;
      delete pv.IND;
      const rest = Object.values(pv).reduce((a, b) => a + b, 0) || 1;
      for (const k of Object.keys(pv)) pv[k] += (ind * pv[k]) / rest;
    }
    for (const [p, v] of Object.entries(pv)) {
      truth[p] = Math.max(0.1, v + rng.normal(0, Math.sqrt(v) * 0.32 * acc));
      // advance votes, counted first, run a little to the right; specials, counted last, to the left
      early[p] = (['LIB', 'ACTNZ', 'ONP'].includes(p) ? 1 : ['GRN', 'TPM', 'ALP'].includes(p) ? -1 : 0) * rng.range(0.3, 1.2) * Math.sqrt(v) * 0.25;
    }
    const t = Object.values(truth).reduce((a, b) => a + b, 0);
    for (const k of Object.keys(truth)) truth[k] = (truth[k] / t) * 100;
    mmp = { truth, early };
  }
  const out: ElectionNight = { date: opts.date ?? state.electionDate, clock: JUR.mmp ? 1140 : 1080, speed: 2, seats, calls: [], done: false, postCountDay: 0, turnout: JUR.presidential ? turnout * (opts.byElection ? 0.5 : 1) : turnout - (opts.byElection ? 0.1 : 0), byElection: !!opts.byElection, ...(mmp ? { mmp } : {}) };
  if (JUR.presidential && !opts.byElection) usNight(state, rng, out);
  return out;
}

/** Advance the count to `clock` (minutes since midnight AEST on election day). */
export function advanceNight(stateIn: GameState, night: ElectionNight, clock: number) {
  // the count reads the game (candidates, last results) and writes only to the night
  const state = plainView(stateIn, ['night']);
  night.clock = clock;
  const flow = flowFor(state);
  let anyChange = false;
  // a multi-member constituency is one count: its first place is counted, and the other places (which
  // hold the same ballots) follow it, instead of every member's place being counted again
  const followers: Record<string, string[]> = {};
  const follows = new Set<string>();
  if (JUR.hareClark) {
    const lead: Record<string, string> = {};
    for (const id of Object.keys(night.seats)) {
      const e = SEAT_BY_ID[id]?.electorate;
      if (!e) continue;
      if (!lead[e]) lead[e] = id;
      else {
        (followers[lead[e]] ??= []).push(id);
        follows.add(id);
      }
    }
  }
  let allIn = true;
  for (const ns of Object.values(night.seats)) {
    if (follows.has(ns.id)) continue;
    let changed = false;
    const flipped: number[] = [];
    for (let i = 0; i < ns.booths.length; i++) {
      const b = ns.booths[i];
      // (a booth already wholly counted needs no second look)
      if (b.reported && b.tcpReported) continue;
      if (!b.reported && b.reportAt <= clock) {
        b.reported = true;
        changed = true;
        flipped.push(i);
        for (const [p, sh] of Object.entries(b.cur)) ns.counted[p] = (ns.counted[p] ?? 0) + (sh / 100) * b.votes;
        ns.countedTotal += b.votes;
      }
      if (b.reported && !b.tcpReported && b.tcpAt <= clock) {
        b.tcpReported = true;
        changed = true;
        if (!flipped.includes(i)) flipped.push(i);
        // indicative 2CP between the selected pair at this booth (list PR has no such count)
        if (!JUR.listPR) {
          const o = twoOf(state, ns.id, b.cur, ns.pair, flow);
          ns.tcpCounted[0] += (o / 100) * b.votes;
          ns.tcpCounted[1] += ((100 - o) / 100) * b.votes;
        }
      }
      if (!b.reported || !b.tcpReported) allIn = false;
    }
    if (changed) {
      anyChange = true;
      const shared = project(state, ns, flow);
      updateStatus(state, night, ns);
      for (const fid of followers[ns.id] ?? []) {
        const f = night.seats[fid];
        for (const i of flipped) {
          const fb = f.booths[i];
          if (!fb) continue;
          fb.reported = ns.booths[i].reported;
          fb.tcpReported = ns.booths[i].tcpReported;
        }
        f.counted = { ...ns.counted };
        f.countedTotal = ns.countedTotal;
        f.tcpCounted = [ns.tcpCounted[0], ns.tcpCounted[1]];
        project(state, f, flow, shared);
        updateStatus(state, night, f);
      }
    }
  }
  if (JUR.presidential && night.us && callRaces(night, clock).length) anyChange = true;
  if (allIn) night.done = true;
  return anyChange;
}

function twoOf(state: GameState, seatId: string, prim: Record<string, number>, pair: [string, string], flow: ReturnType<typeof flowFor>) {
  const cands = Object.entries(prim)
    .filter(([, v]) => v > 0)
    .map(([p, v]) => ({ id: p, party: p, votes: v }));
  if (!pair.every((p) => prim[p] > 0)) return 50;
  const r = runIrv(cands, flow, { keep: pair });
  let pct = r.final.find((x) => x.id === pair[0])?.pct ?? 50;
  const cal = state.seats[seatId].calib;
  if ((cal.pair[0] === pair[0] && cal.pair[1] === pair[1]) || (cal.pair[0] === pair[1] && cal.pair[1] === pair[0])) {
    pct = calibrated(seatId, prim, pair[0], pair[1], pct, cal.pair[0] === pair[0] ? cal.offset : -cal.offset);
  }
  return pct;
}

/** A seat's projection from its count so far. `shared`: the vote already worked out for another place of the
 *  same multi-member constituency (the same ballots), so only who fills this place is left to settle. */
function project(state: GameState, ns: NightSeat, flow: ReturnType<typeof flowFor>, shared?: { prim: Record<string, number>; coverage: number; n: number }) {
  let prim: Record<string, number>;
  let coverage: number;
  let n: number;
  if (shared) ({ prim, coverage, n } = shared);
  else {
    const counted = ns.booths.filter((b) => b.reported);
    if (counted.length === 0) return undefined;
    const votes = counted.reduce((a, b) => a + b.votes, 0);
    coverage = votes / ns.formalTotal;
    n = counted.length;
    const prevSeat = prevPrimaries(state, ns.id);
    const parties = new Set([...Object.keys(prevSeat), ...Object.keys(ns.counted)]);
    const proj: Record<string, number> = {};
    for (const p of parties) {
      const cur = counted.reduce((a, b) => a + (b.cur[p] ?? 0) * b.votes, 0) / votes;
      const prv = counted.reduce((a, b) => a + (b.prev[p] ?? 0) * b.votes, 0) / votes;
      proj[p] = (prevSeat[p] ?? 0) > 0 ? prevSeat[p] + (cur - prv) : cur;
    }
    // blend toward raw counted shares as the count completes
    const raw = normalise(ns.counted);
    const w = Math.min(1, Math.max(0, (coverage - 0.5) / 0.5));
    const blended: Record<string, number> = {};
    for (const p of parties) blended[p] = (1 - w) * (proj[p] ?? 0) + w * (raw[p] ?? 0);
    prim = normalise(blended);
  }
  const o = seatOutcome(state, ns.id, prim, flow);
  const nc = !(o.tcp.some((x) => x.party === 'ALP') && o.tcp.some((x) => isCoalition(x.party)));
  const sigma = (0.45 + 4.2 * Math.sqrt(Math.max(0, 1 - coverage)) / Math.sqrt(Math.max(1, n / 3))) * (nc ? 1.5 : 1);
  const prevTcp = lastFederal(state)?.seats[ns.id]?.tcp;
  // 2CP swing to the leading candidate (negative = swing against them), when the
  // same two parties contested the last 2CP count
  let swing = 0;
  let sameTcp = false;
  if (prevTcp) {
    const pw = prevTcp.find((x) => x.party === o.winner);
    if (pw && prevTcp.some((x) => x.party === o.tcp[1].party)) {
      swing = o.tcp[0].pct - pw.pct;
      sameTcp = true;
    }
  }
  ns.projection = { winner: o.winner, tcp: o.tcp, sigma, swing, sameTcp, tpp: o.tppAlp, rounds: o.rounds };
  ns.pairMismatch = !(o.tcp.some((x) => x.party === ns.pair[0]) && o.tcp.some((x) => x.party === ns.pair[1]));
  return { prim, coverage, n };
}

const PARTY_NAME = (state: GameState, p: string) => state.parties[p]?.short ?? p;

function updateStatus(state: GameState, night: ElectionNight, ns: NightSeat) {
  const pr = ns.projection;
  if (!pr) return;
  const complete = ns.booths.every((b) => b.reported);
  const margin = pr.tcp[0].pct - 50;
  const coverage = ns.countedTotal / ns.formalTotal;
  const before = ns.status;
  const holder = contestHolder(state, ns.id);
  // a three-cornered contest: who makes the final two turns on the order of exclusion, so it is
  // not called until the count is complete
  const prim = Object.values(ns.counted).sort((a, b) => b - a);
  const tot = prim.reduce((a, b) => a + b, 0) || 1;
  const p2 = (prim[1] ?? 0) / tot, p3 = (prim[2] ?? 0) / tot;
  const threeWay = !JUR.mmp && !JUR.fptp && !JUR.hareClark && p3 > 0.17 && p2 - p3 < 0.05;
  if (complete) ns.status = 'won';
  else if (threeWay) ns.status = margin < 0.9 && coverage > 0.65 ? 'tooClose' : 'leading';
  // no seat is called, or even projected, until more than a fifth of its vote is counted
  else if (margin > 3 * pr.sigma && coverage > 0.2) ns.status = 'called';
  else if (margin > 1.6 * pr.sigma && coverage > 0.2) ns.status = 'likely';
  else if (margin < 0.9 && coverage > 0.65) ns.status = 'tooClose';
  else ns.status = 'leading';
  const certain = ns.status === 'called' || ns.status === 'won';
  const name = SEAT_BY_ID[ns.id].name;
  const hc = JUR.hareClark ? SEAT_BY_ID[ns.id].electorate : undefined;
  if (certain && ns.calledFor !== pr.winner) {
    const gain = pr.winner !== holder;
    const text = hc
      ? ns.calledFor
        ? `${hc}: call reversed, ${PARTY_NAME(state, pr.winner)} takes the seat`
        : gain
          ? `${PARTY_NAME(state, pr.winner)} GAIN a seat in ${hc} from ${PARTY_NAME(state, holder)}`
          : `${PARTY_NAME(state, pr.winner)} retains a seat in ${hc}`
      : ns.calledFor
      ? `Call reversed: ${PARTY_NAME(state, pr.winner)} now wins ${name}`
      : gain
        ? `${PARTY_NAME(state, pr.winner)} GAIN ${name} from ${PARTY_NAME(state, holder)}`
        : `${PARTY_NAME(state, pr.winner)} retains ${name}`;
    ns.calledFor = pr.winner;
    night.calls.unshift({ minute: night.clock, text, seatId: ns.id, party: pr.winner, gain });
  } else if (!certain && before === 'called' && ns.calledFor) {
    night.calls.unshift({ minute: night.clock, text: `${hc ? `A seat in ${hc}` : name} returned to doubtful`, seatId: ns.id, party: pr.winner, gain: false });
    ns.calledFor = undefined;
  }
}

export interface Tally {
  won: Record<string, number>;
  likely: Record<string, number>;
  leading: Record<string, number>;
  total: Record<string, number>;
  undecided: number;
}

export function tally(night: ElectionNight): Tally {
  const t: Tally = { won: {}, likely: {}, leading: {}, total: {}, undecided: 0 };
  for (const s of Object.values(night.seats)) {
    if (!s.projection) {
      t.undecided++;
      continue;
    }
    const p = s.projection.winner;
    const bucket = s.status === 'called' || s.status === 'won' ? t.won : s.status === 'likely' ? t.likely : t.leading;
    bucket[p] = (bucket[p] || 0) + 1;
    t.total[p] = (t.total[p] || 0) + 1;
  }
  return t;
}

export function nightTpp(state: GameState, night: ElectionNight) {
  let alp = 0;
  let tot = 0;
  const flow = flowFor(state);
  for (const s of Object.values(night.seats)) {
    if (s.countedTotal === 0) continue;
    const prim = normalise(s.counted);
    const o = seatOutcome(state, s.id, prim, flow);
    alp += o.tppAlp * s.countedTotal;
    tot += s.countedTotal;
  }
  return tot ? alp / tot : null;
}

/** Raw primary votes counted so far, by bloc, and the total. */
export function nightPrimaryVotes(night: ElectionNight) {
  const t: Record<string, number> = {};
  let total = 0;
  for (const s of Object.values(night.seats))
    for (const [p, v] of Object.entries(s.counted)) {
      const b = blocOf(p);
      t[b] = (t[b] || 0) + v;
      total += v;
    }
  return { votes: t, total };
}

export function nightPrimary(night: ElectionNight) {
  const t: Record<string, number> = {};
  let tot = 0;
  for (const s of Object.values(night.seats))
    for (const [p, v] of Object.entries(s.counted)) {
      const b = blocOf(p);
      t[b] = (t[b] || 0) + v;
      tot += v;
    }
  for (const k of Object.keys(t)) t[k] = (t[k] / tot) * 100;
  return t;
}

export function countedPct(night: ElectionNight) {
  let c = 0;
  let t = 0;
  for (const s of Object.values(night.seats)) {
    c += s.countedTotal;
    t += s.formalTotal;
  }
  return t ? (c / t) * 100 : 0;
}

export function clockLabel(clock: number) {
  const day = Math.floor(clock / 1440);
  const m = clock % 1440;
  const h = Math.floor(m / 60);
  const mm = Math.floor(m % 60);
  const ampm = h >= 12 ? 'pm' : 'am';
  const hh = h % 12 === 0 ? 12 : h % 12;
  const t = `${hh}:${String(mm).padStart(2, '0')}${ampm}`;
  if (day === 0 || (day === 1 && m < 360)) return t + (JUR.presidential ? ' ET' : JUR.canada ? ` ${localZone(JUR.id, '2029-10-15')}` : ' AEST');
  return `Day ${day} after polling day · ${t}`;
}


/** MMP: the national party vote counted so far (the early count drifts left as specials come in). */
export function nightPartyVote(night: ElectionNight): { vote: Record<string, number>; counted: number } {
  const m = night.mmp;
  if (!m) return { vote: {}, counted: 0 };
  let c = 0;
  let t = 0;
  for (const s of Object.values(night.seats)) {
    c += s.countedTotal;
    t += s.formalTotal;
  }
  const frac = t ? c / t : 0;
  const vote: Record<string, number> = {};
  if (frac <= 0) return { vote, counted: 0 };
  for (const [p, v] of Object.entries(m.truth)) vote[p] = Math.max(0, v + m.early[p] * (1 - frac));
  const sum = Object.values(vote).reduce((a, b) => a + b, 0) || 1;
  for (const k of Object.keys(vote)) vote[k] = (vote[k] / sum) * 100;
  return { vote, counted: frac * 100 };
}

/**
 * Polling places for a finished count: the night's own booths are not kept once the count is done,
 * so they are drawn again, the same way every time (seeded by the seat and the date), from the seat's
 * result and last time's. The booths add up to the seat's own first preferences.
 */
export function recordBooths(seatId: string, date: string, now: Record<string, number>, was: Record<string, number>, formal: number): NightBooth[] {
  const data = SEAT_BY_ID[seatId];
  if (!data || !formal) return [];
  let h = 2166136261;
  for (const c of `${seatId}|${date}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rng = new Rng(h >>> 0);
  const t = normalise(now);
  const hasPrev = Object.keys(was).length > 0;
  const prev = hasPrev ? normalise(was) : t;
  const parties = [...new Set([...Object.keys(t), ...Object.keys(prev)])];
  const lean0 = data.cls === 'rural' ? 0.75 : data.cls === 'provincial' ? 0.55 : data.cls === 'outer' ? 0.4 : 0.25;
  const range: [number, number] = JUR.id === 'nt' ? [4, 12] : JUR.mmp ? [28, 46] : JUR.hareClark ? [30, 55] : JUR.state ? [12, 25] : [48, 70];
  const total = Math.round(range[0] + (range[1] - range[0]) * Math.min(1, Math.max(0, lean0 + rng.normal(0, 0.18))));
  const nPost = total <= 8 ? 2 : 4;
  const real = !JUR.hareClark ? realBooths(JUR.id, data.id) : undefined;
  const realOrd = real ? real.o.slice(0, 90) : [];
  const nPre = real?.e.length ? Math.min(6, real.e.length) : total <= 8 ? 1 : total <= 25 ? rng.int(1, 3) : rng.int(3, 6);
  const rr = real ? realSeatResult(JUR.id, data.id) : undefined;
  const nzList = JUR.id === 'nz' ? (NZ_BOOTHS as Record<string, string[]>)[data.id] ?? [] : [];
  const nOrd = realOrd.length || (nzList.length ? Math.min(80, nzList.length) : Math.max(1, total - nPre - nPost));
  const sd = { inner: 6, outer: 5, provincial: 6, rural: 7 }[data.cls];
  const estMid = realOrd.length ? [...realOrd.map((b) => b[3]).filter((v) => v > 0)].sort((a, b) => a - b)[Math.floor(realOrd.filter((b) => b[3] > 0).length / 2)] || 800 : 0;
  const sizes = Array.from({ length: nOrd }, (_, i) => (realOrd[i] ? (realOrd[i][3] > 0 ? realOrd[i][3] : estMid * Math.exp(rng.normal(0, 0.5))) * (rr && realBoothResult(JUR.id, data.id, realOrd[i][0]) ? 1 : Math.exp(rng.normal(0, 0.15))) : Math.exp(rng.normal(0, 0.7))));
  const sTot = sizes.reduce((a, b) => a + b, 0);
  const places = placesFor(data.id, data.electorate);
  const used = new Set<string>();
  const booths: NightBooth[] = [];
  const mk = (kind: NightBooth['kind'], name: string, votes: number, l: Record<string, number>): NightBooth => ({ kind, name, votes, lean: l, prev: {}, cur: {}, reportAt: 0, tcpAt: 0, reported: true, tcpReported: true });
  sizes.forEach((sz, i) => {
    const name = realOrd[i] ? realOrd[i][0] : nzList[i] && !used.has(nzList[i]) ? (used.add(nzList[i]), nzList[i]) : boothName(places, i, used) ?? `${data.name} ${i + 1}`;
    const rb = rr && realOrd[i] ? realBoothResult(JUR.id, data.id, realOrd[i][0]) : undefined;
    booths.push(mk('ordinary', name, Math.max(40, Math.round((formal * 0.44 * sz) / sTot)), rb && rr ? realLean(parties, rb[1], rr.T) : lean(rng, parties, 'ordinary', sd)));
  });
  const preSizes = Array.from({ length: nPre }, () => Math.exp(rng.normal(0, 0.35)));
  const preTot = preSizes.reduce((a, b) => a + b, 0);
  for (let i = 0; i < nPre; i++) booths.push(mk('prepoll', real?.e[i] ? real.e[i][0] : earlyName(places.length ? places[(i * 3 + 1) % places.length] : data.name) + (i >= Math.max(1, places.length) ? ` ${i + 1}` : ''), Math.round((formal * 0.44 * preSizes[i]) / preTot), rr ? jitter(rng, realLean(parties, rr.E, rr.T), 0.8) : lean(rng, parties, 'prepoll', sd * 0.4)));
  booths.push(mk('postal', JUR.mmp ? 'Special Votes' : 'Postal Votes', Math.round(formal * 0.12), rr ? realLean(parties, rr.P, rr.T) : lean(rng, parties, 'postal', 1.2)));
  const tv = booths.reduce((a, b) => a + b.votes, 0);
  for (const p of parties) {
    const m = booths.reduce((a, b) => a + (b.lean[p] ?? 0) * b.votes, 0) / tv;
    for (const b of booths) b.lean[p] = (b.lean[p] ?? 0) - m;
  }
  for (const b of booths) {
    // the first election on record has nothing to compare with
    b.prev = hasPrev ? applyLean(prev, b.lean) : {};
    b.cur = applyLean(t, b.lean);
  }
  return booths;
}
