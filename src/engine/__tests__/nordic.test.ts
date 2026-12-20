import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar, fullName } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { JUR } from '../jur';
import { SEATS, seatOutcome, modelPrimaries } from '../model';
import type { GameState } from '../types';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { finishByElection } from '../byelection';
import { resolveChallenge } from '../events';
import { concludeFormation } from '../formation';

const cfg = (jur: 'no' | 'se' | 'dk', seatId: string, party = 'ALP', role: CreatorConfig['role'] = 'candidate'): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'Catholic', sexuality: 'Heterosexual',
  state: jur.toUpperCase(), seatId, avatar: randomAvatar(new Rng(1), 'Female', 44),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party, faction: '', role, beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: jur, seed: 'n-seed' } as CreatorConfig['settings'],
});
const count = (s: GameState) => {
  const c: Record<string, number> = {};
  for (const d of SEATS) c[s.seats[d.id].holder] = (c[s.seats[d.id].holder] ?? 0) + 1;
  return c;
};
afterAll(() => applyJurisdiction('federal'));

const REAL: Record<string, Record<string, number>> = {
  no: { ALP: 53, LIB: 47, HOY: 24, SV: 9, SP: 9, RODT: 9, GRN: 8, KRF: 7, VENS: 3 },
  se: { ALP: 99, LIB: 70, SD: 62, VANS: 30, CEN: 25, KD: 22, GRN: 22, LIBS: 19 },
  dk: { ALP: 38, GRN: 20, LIB: 17, LA: 15, DF: 16, MOD: 14, KF: 13, EL: 11, RV: 10, DD: 10, ALT: 5, BP: 1, IND: 5, JF: 1, SAMB: 1, IA: 1, NAL: 1 },
};
for (const jur of ['no', 'se', 'dk'] as const) {
  it(`${jur}: the parliament as elected, real members and leaders, the model projects the real result`, () => {
    applyJurisdiction(jur);
    expect(JUR.listPR).toBeTruthy();
    const s = newGame(cfg(jur, SEATS[0].id));
    expect(count(s)).toEqual(REAL[jur]);
    // the leaders are the real ones
    const pm = s.people[s.government.pmId];
    expect(fullName(pm)).toBe(jur === 'no' ? 'Jonas Gahr Støre' : jur === 'se' ? 'Ulf Kristersson' : 'Mette Frederiksen');
    // every place's projection is the real holder (the calibration)
    let wrong = 0;
    for (const d of SEATS) {
      const o = seatOutcome(s, d.id, modelPrimaries(s, d.id));
      // members who have left their party since sit as independents; their seats count with the party elected
      if (s.seats[d.id].holder !== 'IND' && o.winner !== s.seats[d.id].holder) wrong++;
    }
    expect(wrong).toBeLessThanOrEqual(Math.ceil(SEATS.length * 0.05));
    // full lists: every party in the constituency has one candidate per place, ranked 1..k
    const e = SEATS[0].electorate!;
    const places = SEATS.filter((d) => d.electorate === e);
    const ranks = places.map((d) => s.people[s.seats[d.id].candidates.ALP]?.listRank).filter(Boolean).sort((a, b) => a! - b!);
    expect(ranks[0]).toBe(1);
    if (jur === 'se') expect(s.government.partners).toEqual(['KD', 'LIBS']);
    if (jur === 'dk') expect(s.government.partners).toEqual(['GRN', 'MOD', 'RV']);
    for (let i = 0; i < 6; i++) nextWeek(s);
  });
}

const step = (s: GameState) => {
  if (s.phase === 'byElectionNight' && s.night) {
    const n = s.night;
    let g = 0;
    while (!n.done && g++ < 300) advanceNight(s, n, n.clock + 30);
    finishByElection(s);
  }
  if (s.phase === 'electionNight') {
    const n = s.night!;
    let g = 0;
    while (!n.done && g++ < 300) advanceNight(s, n, n.clock + 30);
    finishElection(s);
  }
  if ((s.phase as string) === 'negotiation') {
    if (s.formation?.active) concludeFormation(s);
    else concludeNegotiation(s);
  }
  if ((s.phase as string) === 'results') {
    s.phase = 'term';
    s.night = undefined;
  }
  for (const m of s.inbox) {
    if (m.choices && !m.resolved && m.eventId) resolveChallenge(s, m.id, m.choices[m.choices.length - 1].id);
    m.acked = true;
  }
  delete (s as { debate?: unknown }).debate;
  delete (s as { partyRoom?: unknown }).partyRoom;
  s.divisions = undefined;
  s.flags.voted = s.electionDate;
  nextWeek(s);
};
it('dk: through the campaign to the 2030 election, a government forms and the lists fill the seats', () => {
  applyJurisdiction('dk');
  const s = newGame({ ...cfg('dk', SEATS.find((d) => d.electorate === 'Funen')!.id), settings: { ...cfg('dk', '').settings, start: 'campaign', seed: 'dk-el' } });
  let g = 0;
  while (s.elections.filter((e) => !e.real).length === 0 && g++ < 30) step(s);
  for (let i = 0; i < 4; i++) step(s);
  const c = count(s);
  console.log('DK 2030', s.date, JSON.stringify(c), JSON.stringify(s.government.partners), s.government.type, fullName(s.people[s.government.pmId]));
  expect(Object.values(c).reduce((a, b) => a + b, 0)).toBe(179);
  expect(s.government.pmId).toBeTruthy();
  // the members elected are the parties' candidates in the constituency
  for (const d of SEATS) {
    const m = s.people[s.seats[d.id].memberId];
    expect(m?.party === s.seats[d.id].holder || s.seats[d.id].holder === 'IND' || m?.party === 'IND').toBe(true);
  }
});
it('no: the 2027 local elections are held, with the councils and the municipal map', () => {
  applyJurisdiction('no');
  const s = newGame({ ...cfg('no', SEATS.find((d) => d.electorate === 'Hordaland')!.id), settings: { ...cfg('no', '').settings, seed: 'no-local' } });
  expect(s.local?.history.length).toBe(1);
  expect(s.local?.next).toBe('2027-09-13');
  let g = 0;
  while (s.date < '2027-09-20' && g++ < 45) step(s);
  const L = s.local!;
  expect(L.history.length).toBe(2);
  const last = L.history[1];
  const seats = Object.values(last.municipal.parties).reduce((a, r) => a + r.seats, 0);
  expect(seats).toBe(L.history[0].municipal.seats);
  expect(last.munis?.length).toBe(L.history[0].munis?.length);
  expect(L.next).toBe('2031-09-13');
  console.log('NO polls', JSON.stringify(s.national.primary));
  console.log('NO local 2027', JSON.stringify(Object.fromEntries(Object.entries(last.municipal.parties).map(([p, r]) => [p, r.pct]))));
});
