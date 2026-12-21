// 2.15: a career that moves between a state house and Congress in one game, and the December briefing
// that offers it.
import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { JUR, setUsStateCode } from '../jur';
import { SEATS } from '../model';
import { switchParliament, ensureOthers, moveStatus, senateOpenings, moveCheck } from '../switch';
import { finishByElection } from '../byelection';
import { concludeNegotiation } from '../election';
import { resolveChallenge } from '../events';
import { upNext } from '../usPrimary';
import type { GameState } from '../types';

const cfg = (jur: 'us' | 'usst', code: string, seatId: string): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'Catholic', sexuality: 'Heterosexual',
  state: code, seatId, avatar: randomAvatar(new Rng(1), 'Female', 44),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'mod', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: jur, usState: code, seed: 'mv-seed' },
});
const week = (s: GameState) => {
  if (s.phase === 'byElectionNight') finishByElection(s);
  if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
  for (const m of s.inbox) { if (m.choices && !m.resolved && m.eventId) resolveChallenge(s, m.id, m.choices[m.choices.length - 1].id); m.acked = true; }
  delete (s as { debate?: unknown }).debate; delete (s as { partyRoom?: unknown }).partyRoom; s.divisions = undefined;
  if (s.usPrim) s.usPrim.night = undefined;
  nextWeek(s);
};
const run = (s: GameState, until: string, others = false) => {
  let guard = 0;
  while (s.date < until && guard++ < 200 && s.phase !== 'electionNight') {
    week(s);
    if (others) ensureOthers(s);
  }
};
afterAll(() => applyJurisdiction('federal'));

it('a state legislator runs for Congress: the briefing offers it, a primary is entered, the Senate is open', () => {
  setUsStateCode('GA');
  applyJurisdiction('usst');
  const s = newGame(cfg('usst', 'GA', SEATS[30].id));
  run(s, '2025-11-01');
  ensureOthers(s);
  run(s, '2026-01-12', true);
  // the first of December: what is up next year, in the state's own words, with Congress on offer
  const brief = s.inbox.find((m) => m.eventId === 'usUpNext');
  expect(brief).toBeTruthy();
  expect(brief!.body).toMatch(/Georgia: all 180 seats of the House of Representatives/);
  expect(brief!.body).not.toMatch(/all 435 House seats/);
  expect(brief!.choices!.some((c) => c.id === 'move:us')).toBe(true);
  expect(upNext(s, 2026).options.some((o) => o.id === 'move:us')).toBe(true);
  const fed = s.others!.us!;
  expect(fed.primary && !fed.primary.done).toBeTruthy();
  // a seat with a sitting Democrat: the move is a primary, not a gift of the nomination
  const held = Object.keys(fed.seats).find((id) => id.startsWith('ga-') && fed.seats[id].holder === 'ALP')!;
  expect(moveStatus(s, 'us', held, 'ALP').how).toBe('primary');
  expect(moveCheck(s, 'us', held, 'ALP')).toBeNull();
  const w = switchParliament(structuredClone(s), 'us', held, 'ALP');
  expect(JUR.id).toBe('us');
  const me = w.player.personId;
  expect(w.seats[held].candidates.ALP).not.toBe(me);
  const race = w.primary!.races.find((r) => r.kind === 'seat' && r.seatId === held && r.party === 'ALP')!;
  expect(race.cands.some((c) => c.id === me)).toBe(true);
  expect(race.cands.length).toBeGreaterThan(1);
  expect(w.people[me].history.some((h) => /seek the Democrats nomination/.test(h.text))).toBe(true);
  expect(w.people[me].history.some((h) => /United States state politics/.test(h.text))).toBe(false);
  expect(w.inbox.some((m) => /Welcome to/.test(m.title) && /primary/.test(m.body) && !/state election/.test(m.body))).toBe(true);
  // the state house carries on without them, and the campaign becomes a primary campaign
  expect(w.others!.usst).toBeTruthy();
  run(w, '2026-02-01');
  expect(w.usPrim?.camp?.raceId).toBe(`p-house-${held}-ALP`);
  // the Senate: Georgia has a seat up in 2026
  applyJurisdiction('usst');
  expect(senateOpenings(s, 'GA', 'ALP')).toBeTruthy();
  const w2 = switchParliament(structuredClone(s), 'us', 'ga-9', 'ALP', { office: 'senate' });
  expect(w2.usPrim?.camp?.raceId).toMatch(/^p-sen-GA-ALP/);
  expect(Object.values(w2.seats).some((x) => Object.values(x.candidates).includes(w2.player.personId))).toBe(false);
});

it('a member of Congress comes home: a sitting member of their own party means a primary challenge', () => {
  setUsStateCode('GA');
  applyJurisdiction('us');
  const s = newGame(cfg('us', 'GA', 'ga-5'));
  run(s, '2025-03-01');
  ensureOthers(s);
  const st = s.others!.usst!;
  const seat = Object.keys(st.seats).find((id) => st.seats[id].holder === 'ALP')!;
  expect(moveStatus(s, 'usst', seat, 'ALP').how).toBe('queued');
  const open = Object.keys(st.seats).find((id) => st.seats[id].holder === 'LIB')!;
  expect(moveStatus(s, 'usst', open, 'ALP').how).toBe('nominee');
  const w = switchParliament(s, 'usst', seat, 'ALP');
  expect(JUR.id).toBe('usst');
  const me = w.player.personId;
  expect(w.seats[seat].candidates.ALP).not.toBe(me);
  expect(w.people[w.seats[seat].memberId].retiringAtElection).toBeFalsy();
  run(w, '2026-01-15');
  const r = w.primary?.races.find((x) => x.seatId === seat && x.party === 'ALP');
  expect(r?.cands.some((c) => c.id === me)).toBe(true);
  // and the briefing in the state's own game offers the way back
  expect(w.inbox.find((m) => m.eventId === 'usUpNext')?.choices?.some((c) => c.id === 'move:us')).toBe(true);
});
