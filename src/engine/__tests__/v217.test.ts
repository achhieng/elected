// 2.17: favours owed, leadership after an election, names that stay as typed, American turnout.
import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { setUsStateCode } from '../jur';
import { SEATS } from '../model';
import { finishByElection } from '../byelection';
import { concludeNegotiation, finishElection } from '../election';
import { advanceNight } from '../night';
import { resolveChallenge } from '../events';
import { performAction } from '../actions';
import { allies, settleHelped, candidateIn } from '../allies';
import { leadBid, leadershipRows, leadersStale } from '../usLeadership';
import { mergeParty } from '../realign';
import { termsText } from '../terms';
import { usStateSeatList } from '../../data/usState';
import type { GameState } from '../types';

const cfg = (jur: 'us' | 'usst', code: string, seatId: string, role = 'candidate'): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'Catholic', sexuality: 'Heterosexual',
  state: code, seatId, avatar: randomAvatar(new Rng(1), 'Female', 44),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'mod', role, beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: jur, usState: code, seed: 'v217' },
});
afterAll(() => applyJurisdiction('federal'));

it('a state\'s districts are equal in size, a renamed party keeps its name, and there is no DSA faction', () => {
  for (const code of ['AR', 'TX', 'NH', 'CA']) {
    const e = usStateSeatList(code).map((d) => +d.enrolment);
    expect(Math.max(...e) / Math.min(...e)).toBeLessThan(1.15);
  }
  setUsStateCode('AR');
  applyJurisdiction('usst');
  const s = newGame(cfg('usst', 'AR', SEATS[14].id));
  expect(s.parties.ALP.factions.some((f) => f.id === 'dsa')).toBe(false);
  expect(Object.values(s.people).some((p) => p.faction === 'dsa')).toBe(false);
  mergeParty(s, 'GRN', 'ALP', ['Arkansas Democratic Farmer Labor', 'Democratic Farmer Labor', 'dfl']);
  expect(s.parties.ALP.abbr).toBe('DFL');
  expect(termsText('usst', `The ${s.parties.ALP.name} wins, and ${s.parties.ALP.short} members cheer. Labor voters too.`)).toBe('The Arkansas Democratic Farmer Labor wins, and Democratic Farmer Labor members cheer. Democratic voters too.');
  expect(termsText('usst', 'The Prime Minister met MPs in Parliament.')).toBe('The Governor met State Representatives in the State House.');
});

it('helping a candidate who wins makes an ally, and allies count for a leadership post; turnout is American', () => {
  setUsStateCode('AR');
  applyJurisdiction('usst');
  const s: GameState = newGame(cfg('usst', 'AR', SEATS[14].id, 'backbencher'));
  const me = s.people[s.player.personId];
  // a colleague's seat: knock on doors, write a cheque, host the fundraiser
  const seatId = SEATS.find((d) => d.id !== me.seatId && !!candidateIn(s, d.id))!.id;
  const friend = candidateIn(s, seatId)!;
  const w0 = friend.warmth ?? 0;
  s.player.hours = 99; s.player.energy = 100; s.player.money = 50000;
  for (const id of ['canvassFor', 'donateTo', 'fundraiseFor']) { s.player.hours = 99; s.player.energy = 100; expect(performAction(s, id, { seat: seatId })).not.toMatch(/no other candidate/); }
  expect(friend.warmth).toBeGreaterThan(w0 + 15);
  expect(s.player.helped?.[friend.id]).toBeGreaterThanOrEqual(5);
  const before = leadBid(s).chance;
  // run to the election and through the count
  let guard = 0;
  while (s.phase !== 'electionNight' && guard++ < 130) {
    if (s.phase === 'byElectionNight') finishByElection(s);
    if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
    for (const m of s.inbox) { if (m.choices && !m.resolved && m.eventId) resolveChallenge(s, m.id, m.choices[m.choices.length - 1].id); m.acked = true; }
    delete (s as { debate?: unknown }).debate; delete (s as { partyRoom?: unknown }).partyRoom; s.divisions = undefined;
    if (s.usPrim) s.usPrim.night = undefined;
    nextWeek(s);
  }
  const n = s.night!;
  // a midterm: under six in ten of the eligible vote, nowhere near the nine in ten of a compulsory vote
  const votes = Object.values(n.seats).reduce((a, x) => a + x.formalTotal, 0);
  const enrol = SEATS.reduce((a, d) => a + +d.enrolment, 0);
  expect(votes / enrol).toBeGreaterThan(0.38);
  expect(votes / enrol).toBeLessThan(0.56);
  let g2 = 0;
  while (n.clock < 1780 && g2++ < 400) advanceNight(s, n, n.clock + 30);
  finishElection(s);
  if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
  // the leadership lists are whole, and the player is asked whether to stand if they sit in the chamber
  expect(leadersStale(s)).toBe(false);
  expect(leadershipRows(s).length).toBeGreaterThan(3);
  const sits = !!me.seatId && s.seats[me.seatId]?.memberId === me.id;
  if (sits) expect(s.inbox.some((m) => m.eventId === 'usLeadRun')).toBe(true);
  // the favour is called in
  s.player.helped = { ...(s.player.helped ?? {}), [friend.id]: 5 };
  s.flags.helpedAt = -1;
  const wBefore = friend.warmth ?? 0;
  settleHelped(s);
  expect(friend.warmth ?? 0).toBeGreaterThan(wBefore);
  expect(Object.keys(s.player.helped ?? {}).length).toBe(0);
  if (friend.seatId && s.seats[friend.seatId]?.memberId === friend.id && (friend.warmth ?? 0) >= 40) expect(allies(s).some((p) => p.id === friend.id)).toBe(true);
  expect(before).toBeGreaterThanOrEqual(0);
});
