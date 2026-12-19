import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar, fullName } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { setCaProvCode } from '../jur';
import { SEATS } from '../model';
import { finishByElection } from '../byelection';
import { concludeNegotiation, finishElection } from '../election';
import { advanceNight } from '../night';
import { resolveChallenge } from '../events';
import type { GameState } from '../types';
import { CA_2025_WINNERS } from '../../data/caPre';

const count = (s: GameState) => {
  const c: Record<string, number> = {};
  for (const d of SEATS) c[s.seats[d.id].holder] = (c[s.seats[d.id].holder] ?? 0) + 1;
  return c;
};
const step = (s: GameState) => {
  if (s.phase === 'byElectionNight') {
    const n = s.night!;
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
  if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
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

it('plays Canada from January 2025 through the snap election to Poilievre’s by-election', () => {
  setCaProvCode('ON');
  applyJurisdiction('ca');
  const cfg: CreatorConfig = {
    first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'Catholic', sexuality: 'Heterosexual',
    state: 'MB', seatId: 'winnipeg-centre', avatar: randomAvatar(new Rng(1), 'Female', 44),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((x) => [x.id, 5])) as CreatorConfig['skills'],
    party: 'GRN', faction: '', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }], values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'ca', caProv: 'ON', seed: 'ca25x4' },
  };
  const s = newGame(cfg);
  expect(s.date).toBe('2025-01-06');
  expect(s.electionDate).toBe('2025-04-28');
  const c0 = count(s);
  console.log('January 2025', JSON.stringify(c0), JSON.stringify(s.national.primary));
  expect(c0.ALP).toBeGreaterThan(150);
  expect(c0.NDP).toBeGreaterThan(20);
  expect(fullName(s.people[s.government.pmId])).toBe('Justin Trudeau');
  expect(fullName(s.people[s.government.oppLeaderId])).toBe('Pierre Poilievre');
  expect(fullName(s.people[s.seats.carleton.memberId])).toBe('Pierre Poilievre');
  let g = 0;
  while (s.date < '2025-03-16' && g++ < 20) step(s);
  console.log('March', s.date, fullName(s.people[s.government.pmId]), JSON.stringify(s.national.primary));
  expect(fullName(s.people[s.government.pmId])).toBe('Mark Carney');
  while (s.phase !== 'electionNight' && g++ < 40) step(s);
  expect(s.date >= '2025-04-26').toBe(true);
  // the real candidates are on the ballot
  expect(fullName(s.people[s.seats.nepean.candidates.ALP!])).toBe('Mark Carney');
  expect(fullName(s.people[s.seats.carleton.candidates.ALP!])).toBe('Bruce Fanjoy');
  step(s);
  const c1 = count(s);
  const mism = SEATS.filter((d) => s.elections.at(-1)!.seats[d.id]?.winner !== CA_2025_WINNERS[d.id]);
  expect(mism.length).toBeLessThanOrEqual(1);
  console.log('MISMATCH', JSON.stringify(SEATS.filter((d) => s.elections.at(-1)!.seats[d.id]?.winner !== CA_2025_WINNERS[d.id]).map((d) => [d.id, s.elections.at(-1)!.seats[d.id]?.winner, CA_2025_WINNERS[d.id]])));
  console.log('after 28 April 2025', JSON.stringify(c1), fullName(s.people[s.government.pmId]));
  expect(c1.ALP).toBeGreaterThan(150);
  expect(c1.LIB).toBeGreaterThan(125);
  expect(Math.abs(c1.ALP - 169) + Math.abs(c1.LIB - 144)).toBeLessThan(4);
  expect(fullName(s.people[s.government.pmId])).toBe('Mark Carney');
  while (s.date < '2025-09-01' && g++ < 80) step(s);
  const pp = Object.values(s.people).find((p) => fullName(p) === 'Pierre Poilievre')!;
  console.log('September', s.date, pp.seatId, s.seats['battle-river-crowfoot'].holder, fullName(s.people[s.seats['battle-river-crowfoot'].memberId]), JSON.stringify(count(s)));
  expect(s.leaders.LIB).toBe(pp.id);
  expect(fullName(s.people[s.seats['battle-river-crowfoot'].memberId])).toBe('Pierre Poilievre');
  // and on to December 2026: the floor-crossings and by-elections
  while (s.date < '2026-12-14' && g++ < 200) step(s);
  console.log('December 2026', JSON.stringify(count(s)), fullName(s.people[s.leaders.NDP]), fullName(s.people[s.seats['acadie-annapolis'].memberId]), s.seats['acadie-annapolis'].holder);
});
