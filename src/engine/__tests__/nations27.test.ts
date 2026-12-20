// Finland (the Eduskunta, D'Hondt, a directly elected President) and Cambodia (a dominant-party state).
import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS, BELIEFS, backgroundsFor } from '../../data/creator';
import { randomAvatar, fullName } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { JUR, scenarioOf } from '../jur';
import { SEATS, seatOutcome, modelPrimaries } from '../model';
import type { GameState } from '../types';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { finishByElection } from '../byelection';
import { resolveChallenge } from '../events';
import { concludeFormation } from '../formation';
import { listPRCount } from '../listpr';
import { presidentWeekly } from '../president';
import { REGIME_MOVES, registrationOdds } from '../regime';
import { performAction } from '../actions';

const cfg = (jur: 'fi' | 'kh', seatId: string, party = 'ALP', start: CreatorConfig['settings']['start'] = 'jan2025', seed = 'n27'): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: jur === 'fi' ? 'Finnish' : 'Khmer', religion: 'None', sexuality: 'Heterosexual',
  state: jur.toUpperCase(), seatId, avatar: randomAvatar(new Rng(1), 'Female', 44),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party, faction: '', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start, jurisdiction: jur, seed } as CreatorConfig['settings'],
});
const count = (s: GameState) => {
  const c: Record<string, number> = {};
  for (const d of SEATS) c[s.seats[d.id].holder] = (c[s.seats[d.id].holder] ?? 0) + 1;
  return c;
};
const projected = (s: GameState) => {
  const c: Record<string, number> = {};
  for (const d of SEATS) {
    const w = seatOutcome(s, d.id, modelPrimaries(s, d.id)).winner;
    c[w] = (c[w] ?? 0) + 1;
  }
  return c;
};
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
afterAll(() => applyJurisdiction('federal'));

it('every nation is its own scenario', () => {
  expect((['federal', 'nz', 'us', 'ca', 'no', 'se', 'dk', 'fi', 'kh'] as const).map((j) => scenarioOf(j))).toEqual(['au', 'nz', 'us', 'ca', 'no', 'se', 'dk', 'fi', 'kh']);
});

it('fi: the Eduskunta as it stands, the real leaders, D’Hondt and the December 2026 polls', () => {
  applyJurisdiction('fi');
  expect(JUR.listPR?.dhondt).toBe(true);
  // D'Hondt: 100 / 60 / 30 for 5 seats → 3, 2, 0 (Sainte-Laguë would give 3, 1, 1)
  expect(listPRCount({ A: 100, B: 60, C: 30 }, 5).count).toEqual({ A: 3, B: 2 });
  const s = newGame(cfg('fi', SEATS.find((d) => d.electorate === 'Pirkanmaa')!.id));
  expect(SEATS.length).toBe(200);
  expect(count(s)).toEqual({ LIB: 48, PS: 46, ALP: 43, KESK: 22, GRN: 13, VAS: 11, SFP: 9, KD: 5, LIIK: 1, ALAND: 1, IND: 1 });
  expect(fullName(s.people[s.government.pmId])).toBe('Petteri Orpo');
  expect(s.government.partners).toEqual(['PS', 'SFP', 'KD']);
  expect(fullName(s.people[s.leaders.ALP])).toBe('Antti Lindtman');
  // the polls have moved since 2023: the Social Democrats lead and would be the largest party
  const p = projected(s);
  expect(p.ALP).toBeGreaterThan(p.LIB);
  expect(Object.values(p).reduce((a, b) => a + b, 0)).toBe(200);
  expect(s.electionDate).toBe('2027-04-18');
  expect(s.president?.name).toBe('Alexander Stubb');
  // beliefs and backgrounds read in Finnish terms
  expect(BELIEFS.find((b) => b.id === 'medicare')!.name).toBe('Public Healthcare Expansion');
  expect(BELIEFS.find((b) => b.id === 'negGearing')!.name).not.toMatch(/Gearing/);
  expect(backgroundsFor('fi').find((b) => b.id === 'fifo')!.text).not.toMatch(/Pilbara/);
});

it('fi: the April 2027 election is held and a government forms; the presidential election runs to a result', () => {
  applyJurisdiction('fi');
  const s = newGame(cfg('fi', SEATS.find((d) => d.electorate === 'Uusimaa')!.id, 'ALP', 'campaign', 'fi-el'));
  let g = 0;
  while (s.elections.filter((e) => !e.real).length === 0 && g++ < 30) step(s);
  for (let i = 0; i < 4; i++) step(s);
  const c = count(s);
  console.log('FI 2027', s.date, JSON.stringify(c), JSON.stringify(s.government.partners), s.government.type, fullName(s.people[s.government.pmId]));
  expect(Object.values(c).reduce((a, b) => a + b, 0)).toBe(200);
  expect(s.government.pmId).toBeTruthy();
  // the presidential election: nominations, a first round, and a runoff if nobody has a majority
  const P = s.president!;
  const rng = new Rng(7);
  const real = s.date;
  s.date = '2029-10-01';
  presidentWeekly(s, rng);
  expect(P.field!.length).toBeGreaterThan(4);
  s.date = '2030-01-27';
  presidentWeekly(s, rng);
  if (P.pending) {
    expect(P.pending.runoff).toBe('2030-02-10');
    s.date = '2030-02-10';
    presidentWeekly(s, rng);
  }
  expect(P.history.length).toBe(2);
  const el = P.history[1];
  console.log('FI president 2030', el.winner, el.candidates.slice().sort((a, b) => (b.r1 ?? 0) - (a.r1 ?? 0)).slice(0, 4).map((x) => `${x.name} ${x.r1}${x.r2 ? '/' + x.r2 : ''}`).join(', '));
  expect(el.winner).toBe(P.name);
  expect(Math.round(el.candidates.reduce((a, x) => a + (x.r1 ?? 0), 0))).toBe(100);
  expect(P.next).toBe('2036-01-27');
  s.date = real;
});

it('kh: a one-party state: the opposition is off the ballot until it wins the right to stand', () => {
  applyJurisdiction('kh');
  expect(JUR.oneParty).toBe(true);
  const s = newGame(cfg('kh', SEATS.find((d) => d.electorate === 'Phnom Penh')!.id));
  expect(SEATS.length).toBe(125);
  expect(count(s)).toEqual({ LIB: 120, FUN: 5 });
  expect(fullName(s.people[s.government.pmId])).toBe('Hun Manet');
  const R = s.regime!;
  expect(R.status).toBe('barred');
  // barred: the latent opposition vote wins nothing, and the count is the 2023 result
  expect(projected(s)).toEqual({ LIB: 120, FUN: 5 });
  expect(modelPrimaries(s, SEATS[0].id).ALP).toBe(0);
  // on the ballot, a fifth of the vote wins seats in the big provinces
  R.status = 'registered';
  const open = projected(s);
  expect(open.ALP).toBeGreaterThan(15);
  expect(open.LIB).toBeGreaterThan(80);
  // a borrowed ballot line carries most of the vote
  R.status = 'barred';
  R.vessel = 'KWP';
  const via = projected(s);
  expect(via.KWP).toBeGreaterThan(8);
  expect(via.KWP).toBeLessThan(open.ALP);
  R.vessel = undefined;
  // the player's moves are offered and do what they say
  const before = { net: R.network, docs: R.docs, intl: R.intl };
  for (const id of ['regOrganise', 'regFile', 'regLobby']) {
    s.player.hours = 40; s.player.energy = 100; s.player.money = 100000; s.player.pc = 20;
    expect(typeof performAction(s, id)).toBe('string');
  }
  expect(R.network).toBeGreaterThan(before.net);
  expect(R.docs).toBeGreaterThan(before.docs);
  expect(R.intl).toBeGreaterThan(before.intl);
  expect(registrationOdds(R)).toBeGreaterThan(0.02);
  expect(REGIME_MOVES.length).toBe(7);
  expect(BELIEFS.find((b) => b.id === 'bigAustralia')!.name).not.toMatch(/Australia|Cambodia"/);
});

it('kh: the 2027 commune elections without the opposition, and the 2028 general election with it', () => {
  applyJurisdiction('kh');
  const s = newGame(cfg('kh', SEATS.find((d) => d.electorate === 'Kandal')!.id, 'ALP', 'jan2025', 'kh-run'));
  let g = 0;
  while (s.date < '2027-06-14' && g++ < 30) step(s);
  const L = s.local!;
  expect(L.history.length).toBe(2);
  // (the regime may have changed the party's standing by now: read it as it stood)
  const communes = L.history[1].municipal.parties;
  console.log('KH communes 2027', s.regime!.status, JSON.stringify(Object.fromEntries(Object.entries(communes).map(([p, r]) => [p, `${r.pct}/${r.seats}`]))));
  expect(Object.values(communes).reduce((a, r) => a + r.seats, 0)).toBe(L.history[0].municipal.seats);
  if (s.regime!.status !== 'registered') expect(communes.ALP.seats).toBe(0);
  expect(L.next).toBe('2032-06-06');
  // register the party and run to the general election
  s.regime!.status = 'registered';
  s.regime!.pressure = 55;
  g = 0;
  while (s.elections.filter((e) => !e.real).length === 0 && g++ < 70) {
    if (s.regime!.status !== 'registered' && s.regime!.ruled !== s.electionDate) s.regime!.status = 'registered';
    step(s);
  }
  for (let i = 0; i < 3; i++) step(s);
  const c = count(s);
  console.log('KH 2028', s.date, s.regime!.status, JSON.stringify(c), s.government.type, fullName(s.people[s.government.pmId]), s.regime!.log.length);
  expect(Object.values(c).reduce((a, b) => a + b, 0)).toBe(125);
  expect(s.elections.filter((e) => !e.real).length).toBe(1);
  expect(s.government.pmId).toBeTruthy();
}, 120000);

it('kh: started in the campaign and still barred, the opposition wins nothing in 2028', () => {
  applyJurisdiction('kh');
  const s = newGame(cfg('kh', SEATS.find((d) => d.electorate === 'Takeo')!.id, 'ALP', 'campaign', 'kh-barred'));
  let g = 0;
  while (s.elections.filter((e) => !e.real).length === 0 && g++ < 12) step(s);
  for (let i = 0; i < 2; i++) step(s);
  const c = count(s);
  console.log('KH 2028 barred', s.date, s.regime!.status, s.regime!.ruled, JSON.stringify(c));
  expect(s.regime!.ruled).toBe('2028-07-23');
  expect(c.ALP ?? 0).toBe(0);
  expect(Object.values(c).reduce((a, b) => a + b, 0)).toBe(125);
  expect(c.LIB).toBeGreaterThan(100);
});
