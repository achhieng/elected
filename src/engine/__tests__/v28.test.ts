// 2.8: counts that come in the way they do in each country, conferences held at home, each nation's
// own organisations and party letters, and a faster projection for the multi-member nations.
import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { JUR, nightOffset, CA_CLOSE, type JurId } from '../jur';
import { SEATS, SEAT_BY_ID, projectAll } from '../model';
import type { GameState, ElectionNight } from '../types';
import { advanceNight } from '../night';
import { resolveChallenge } from '../events';
import { conferenceFor, conferenceCities } from '../conferences';
import { stakeholderName } from '../budgetPolitics';
import { termsText } from '../terms';
import { comingUp } from '../quarterly';
import { chirpWeekly } from '../chirp';

type Nation = 'ca' | 'no' | 'se' | 'dk' | 'fi' | 'kh';
const cfg = (jur: Nation, seatId: string, party = 'ALP', seed = 'v28'): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'None', sexuality: 'Heterosexual',
  state: SEAT_BY_ID[seatId].state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 44),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party, faction: '', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'campaign', jurisdiction: jur, seed } as CreatorConfig['settings'],
});
/** Play the campaign through to the moment polls close. */
const toNight = (jur: Nation, seed = 'v28'): { s: GameState; n: ElectionNight } => {
  applyJurisdiction(jur as JurId);
  const s = newGame(cfg(jur, SEATS[0].id, 'ALP', seed));
  let g = 0;
  while (s.phase !== 'electionNight' && g++ < 40) {
    for (const m of s.inbox) {
      if (m.choices && !m.resolved && m.eventId) resolveChallenge(s, m.id, m.choices[m.choices.length - 1].id);
      m.acked = true;
    }
    delete (s as { debate?: unknown }).debate;
    delete (s as { partyRoom?: unknown }).partyRoom;
    s.divisions = undefined;
    s.flags.voted = s.electionDate;
    nextWeek(s);
  }
  expect(s.phase).toBe('electionNight');
  return { s, n: s.night! };
};
afterAll(() => applyJurisdiction('federal'));

it('ca: polls close from east to west, and the Atlantic reports before anyone else', () => {
  const { s, n } = toNight('ca');
  // the clock on screen is Eastern time: Newfoundland at 7pm, the Maritimes at 7:30, Québec to Alberta at 9:30, B.C. at 10
  expect(nightOffset('ca')).toBe(60);
  expect([CA_CLOSE.NL, CA_CLOSE.NS, CA_CLOSE.QC, CA_CLOSE.BC].map((c) => c + 60)).toEqual([19 * 60, 19 * 60 + 30, 21 * 60 + 30, 22 * 60]);
  const countedIn = (st: string) => SEATS.filter((d) => d.state === st).reduce((a, d) => a + n.seats[d.id].countedTotal, 0);
  advanceNight(s, n, 1105);
  expect(countedIn('NL')).toBeGreaterThan(0);
  expect(countedIn('NS') + countedIn('QC') + countedIn('ON') + countedIn('BC')).toBe(0);
  advanceNight(s, n, 1225);
  for (const st of ['NL', 'PE', 'NS', 'NB']) expect(countedIn(st)).toBeGreaterThan(0);
  for (const st of ['QC', 'ON', 'MB', 'SK', 'AB', 'BC']) expect(countedIn(st)).toBe(0);
  advanceNight(s, n, 1258);
  expect(countedIn('QC')).toBeGreaterThan(0);
  expect(countedIn('ON')).toBeGreaterThan(0);
  expect(countedIn('BC')).toBe(0);
  advanceNight(s, n, 1330);
  expect(countedIn('BC')).toBeGreaterThan(0);
});

/** Early in the count: how far a party runs ahead of its final share in the polls counted so far, the
 *  average size of the polls in and still out, and how much of the country and of the cities is counted. */
const earlyLean = (n: ElectionNight, party: string) => {
  let lead = 0;
  let w = 0;
  let small = 0;
  let smallN = 0;
  let big = 0;
  let bigN = 0;
  const by: Record<string, [number, number]> = {};
  for (const ns of Object.values(n.seats)) {
    const c = SEAT_BY_ID[ns.id].cls === 'rural' || SEAT_BY_ID[ns.id].cls === 'provincial' ? 'country' : 'city';
    by[c] = by[c] ?? [0, 0];
    by[c][0] += ns.countedTotal;
    by[c][1] += ns.formalTotal;
    let rep = 0;
    let repV = 0;
    let all = 0;
    let allV = 0;
    for (const b of ns.booths) {
      if (b.kind !== 'ordinary') continue;
      all += (b.lean[party] ?? 0) * b.votes;
      allV += b.votes;
      if (b.reported) {
        rep += (b.lean[party] ?? 0) * b.votes;
        repV += b.votes;
        small += b.votes;
        smallN++;
      } else {
        big += b.votes;
        bigN++;
      }
    }
    if (repV) {
      lead += (rep / repV - all / allV) * repV;
      w += repV;
    }
  }
  return { lead: lead / Math.max(1, w), small: small / Math.max(1, smallN), big: big / Math.max(1, bigN), country: by.country ? by.country[0] / by.country[1] : 0, city: by.city ? by.city[0] / by.city[1] : 0 };
};

it('the small rural polls report first everywhere, so the early count leans to the right', () => {
  const right: Record<Nation, string> = { ca: 'LIB', se: 'ONP', dk: 'ONP', no: 'ONP', fi: 'PS', kh: 'LIB' };
  for (const jur of ['ca', 'se', 'dk', 'no', 'fi', 'kh'] as Nation[]) {
    const { s, n } = toNight(jur, 'v28-' + jur);
    const party = s.parties[right[jur]] ? right[jur] : Object.values(s.parties).filter((p) => !p.defunct).sort((a, b) => b.social - a.social)[0].id;
    // a tenth of the vote counted
    let g = 0;
    while (g++ < 80 && Object.values(n.seats).reduce((a, x) => a + x.countedTotal, 0) < Object.values(n.seats).reduce((a, x) => a + x.formalTotal, 0) * 0.1) advanceNight(s, n, n.clock + 5);
    const e = earlyLean(n, party);
    console.log(jur, s.parties[party].short, 'ahead of its final share by', e.lead.toFixed(2), '· polls in average', Math.round(e.small), 'votes, polls out', Math.round(e.big), '· country', (e.country * 100).toFixed(0) + '%', 'city', (e.city * 100).toFixed(0) + '%');
    expect(e.small).toBeLessThan(e.big);
    expect(e.lead).toBeGreaterThan(0.4);
    if (e.city && e.country) expect(e.country).toBeGreaterThan(e.city);
  }
}, 240000);

it('party meetings are held at home under their own names', () => {
  const AU = ['Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Adelaide', 'Canberra', 'Hobart', 'Darwin'];
  const expectCity: Record<Nation, string> = { ca: 'Ottawa', no: 'Oslo', se: 'Stockholm', dk: 'Aarhus', fi: 'Helsinki', kh: 'Phnom Penh' };
  for (const jur of ['ca', 'no', 'se', 'dk', 'fi', 'kh'] as Nation[]) {
    applyJurisdiction(jur as JurId);
    const s = newGame(cfg(jur, SEATS[0].id));
    const cities = conferenceCities();
    expect(cities.some((c) => AU.includes(c))).toBe(false);
    expect(cities).toContain(expectCity[jur]);
    const name = conferenceFor(s, 'ALP').name;
    expect(name).not.toMatch(/State Conference|National Conference$/);
    expect(name.replace('\u2060', '')).not.toMatch(/^The /);
    // the bodies that react to a Budget are the country's own
    expect(stakeholderName('unions')).not.toMatch(/ACTU|the unions/);
    expect(stakeholderName('welfare')).not.toMatch(/Council of Social Service|ACOSS/);
    expect(comingUp(s).some((u) => /Federal/.test(u.label))).toBe(false);
  }
  applyJurisdiction('dk');
  expect(stakeholderName('farmers')).toBe('Landbrug & Fødevarer');
});

it('a sentence that starts with a localised name still starts with a capital', () => {
  for (const jur of ['ca', 'us', 'se', 'dk', 'no', 'fi', 'kh']) {
    const t = termsText(jur, 'One Nation’s surge levels off');
    expect(t[0]).toBe(t[0].toUpperCase());
    expect(t).not.toMatch(/^the /);
  }
});

it('dk: a poll is reported under the parties’ own letters, with no two-party figure', () => {
  applyJurisdiction('dk');
  const s = newGame(cfg('dk', SEATS[0].id));
  for (let i = 0; i < 6; i++) nextWeek(s);
  chirpWeekly(s, new Rng(28));
  const polls = (s.chirp?.posts ?? []).filter((p) => p.poll);
  expect(polls.length).toBeGreaterThan(0);
  for (const p of polls) {
    expect(p.text).not.toMatch(/ALP|ONP|GRN|2PP/);
    expect(p.poll!.rows!.length).toBeGreaterThan(5);
    expect(p.poll!.rows![0][0]).toBe('A');
  }
});

it('kh: a minor party can put its candidate up in any province', () => {
  applyJurisdiction('kh');
  for (const [prov, party] of [['Ratanakiri', 'KNUP'], ['Kep', 'NPP'], ['Phnom Penh', 'KWP']] as const) {
    const seat = SEATS.find((d) => d.electorate === prov)!;
    const s = newGame(cfg('kh', seat.id, party, 'kh-' + prov));
    const me = s.people[s.player.personId];
    expect(me.party).toBe(party);
    expect(SEATS.some((d) => d.electorate === prov && s.seats[d.id].candidates?.[party] === me.id)).toBe(true);
  }
});

it('se: the whole chamber is projected once per constituency, quickly', () => {
  applyJurisdiction('se');
  const s = newGame(cfg('se', SEATS[0].id));
  const t0 = performance.now();
  for (let i = 0; i < 5; i++) projectAll(s);
  const ms = (performance.now() - t0) / 5;
  console.log('se projectAll', ms.toFixed(1), 'ms');
  expect(ms).toBeLessThan(400);
});
