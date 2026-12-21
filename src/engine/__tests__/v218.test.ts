// 2.18: the campaign trail. A statewide run is fought county by county; the stops are worth points
// where they are made; the other side works the same map; and the ticket can be endorsed and joined.
import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { finishByElection } from '../byelection';
import { concludeNegotiation } from '../election';
import { resolveChallenge } from '../events';
import { modelPrimaries } from '../model';
import { enterRace, myPCand, myPRace, shares } from '../usPrimary';
import { raceOutlook, stateHouseNow, type UsRace } from '../usa';
import { raceCounties } from '../usCounty';
import { COUNTIES_BY_STATE } from '../../data/usCounties';
import { createNight } from '../night';
import { trailVerdict, applyTrail, clout, enthusiasm, nearby, primaryTrailBoost, stateEdge, ticket, trailBlock, trailCost, trailDo, trailEndorse, trailEndorseAll, trailJoint, trailOf, trailRun, trailView } from '../usTrail';
import { termsText } from '../terms';
import type { GameState } from '../types';

const cfg = (): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'Catholic', sexuality: 'Heterosexual',
  state: 'PA', seatId: 'pa-3', avatar: randomAvatar(new Rng(1), 'Female', 44),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'prog', role: 'backbencher', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'us', seed: 'v218' },
});
afterAll(() => applyJurisdiction('federal'));
const week = (s: GameState) => {
  if (s.phase === 'byElectionNight') finishByElection(s);
  if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
  for (const m of s.inbox) {
    if (m.choices && !m.resolved && m.eventId && m.eventId !== 'usUpNext' && m.eventId !== 'usOpening') resolveChallenge(s, m.id, m.choices[0].id);
    else if (m.choices && !m.resolved) m.resolved = 'x';
    m.acked = true;
  }
  delete (s as { debate?: unknown }).debate;
  delete (s as { partyRoom?: unknown }).partyRoom;
  s.divisions = undefined;
  if (s.usPrim?.night) s.usPrim.night = undefined;
  nextWeek(s);
};
const rich = (s: GameState) => { s.player.hours = 200; s.player.energy = 100; s.player.money = 5e6; };

it('a run for governor is fought county by county, in the primary and in November', () => {
  applyJurisdiction('us');
  const s = newGame(cfg());
  const me = s.people[s.player.personId];
  for (let i = 0; i < 60 && !(s.usPrim && s.date > '2025-12-10'); i++) week(s);
  expect(trailRun(s)).toBeUndefined();
  // before any run: a rally for the party is all the map offers, and it builds enthusiasm
  const philly = '42101';
  const allegheny = '42003';
  rich(s);
  expect(trailBlock(s, 'office', philly)).toMatch(/statewide/);
  expect(trailDo(s, new Rng(1), 'rally', philly)).toMatch(/rally/);
  expect(enthusiasm(s, 'PA')).toBeGreaterThan(3);
  expect(trailView(s).buzz[philly]).toBeGreaterThan(15);

  // into the primary for governor
  const race = s.usPrim!.races.find((r) => r.office === 'governor' && r.st === 'PA' && r.party === 'ALP')!;
  expect(race).toBeTruthy();
  enterRace(s, new Rng(3), race.id);
  const run = trailRun(s)!;
  expect(run).toMatchObject({ office: 'governor', st: 'PA', phase: 'primary', party: 'ALP' });
  const before = shares(s, myPRace(s)!)[me.id];
  const f0 = myPCand(s)!.field;
  rich(s);
  // a second rally in the same place is worth less than the first; a big county costs more than a small one
  const b1 = trailView(s).buzz[allegheny] ?? 0;
  trailDo(s, new Rng(2), 'rally', allegheny);
  const g1 = trailView(s).buzz[allegheny] - b1;
  trailDo(s, new Rng(2), 'rally', allegheny);
  const g2 = trailView(s).buzz[allegheny] - b1 - g1;
  expect(g2).toBeLessThan(g1);
  expect(trailView(s).buzz[nearby(allegheny, 1)[0]]).toBeGreaterThan(3);
  const small = COUNTIES_BY_STATE.PA.slice().sort((a, b) => a.votes - b.votes)[0].fips;
  expect(trailCost(s, 'rally', philly).money).toBeGreaterThan(trailCost(s, 'rally', small).money * 3);
  for (const act of ['canvass', 'office', 'townhall', 'stop', 'barnstorm', 'ads'] as const) {
    rich(s);
    expect(trailDo(s, new Rng(4), act, philly)).not.toMatch(/^(Not|You are too|Costs|Pick|For your|Your race)/);
  }
  expect(trailBlock(s, 'office', philly)).toMatch(/office here/);
  const m0 = s.player.money;
  expect(trailDo(s, new Rng(5), 'fundraiser', philly)).toMatch(/raised \$/);
  expect(s.player.money).toBeGreaterThan(m0 + 20000);
  expect(myPCand(s)!.field).toBeGreaterThan(f0);
  expect(stateEdge(s, 'PA', true).edge).toBeGreaterThan(0.3);
  expect(primaryTrailBoost(s, 'governor', 'PA')).toBeGreaterThan(0.05);
  expect(shares(s, myPRace(s)!)[me.id]).toBeGreaterThan(before);

  // the nominee: the other side works the map every week, and what it builds is taken off
  race.winner = me.id;
  s.usPrim!.nominees['governor-PA-ALP'] = me.id;
  expect(trailRun(s)).toMatchObject({ office: 'governor', st: 'PA', phase: 'general' });
  const t = trailOf(s);
  for (const k of Object.keys(t.buzz)) delete t.buzz[k];
  for (const k of Object.keys(t.ground)) delete t.ground[k];
  for (const k of Object.keys(t.air)) delete t.air[k];
  for (let i = 0; i < 8; i++) week(s);
  expect(Object.keys(trailView(s).foe).length).toBeGreaterThan(8);
  expect(trailView(s).log.some((l) => l.rival)).toBe(true);
  const idle = stateEdge(s, 'PA');
  expect(idle.edge).toBeLessThan(0);
  expect(idle.edge).toBeGreaterThan(-4.01);
  // eight weeks of work in the big counties turns it round
  const big = COUNTIES_BY_STATE.PA.slice().sort((a, b) => b.votes - a.votes).slice(0, 12).map((c) => c.fips);
  for (let w = 0; w < 8; w++) {
    for (let i = 0; i < 3; i++) {
      rich(s);
      const f = big[(w * 3 + i) % big.length];
      trailDo(s, new Rng(w * 9 + i), i === 0 ? 'rally' : i === 1 ? 'canvass' : 'townhall', f);
      if (!trailView(s).offices[f]) trailDo(s, new Rng(w), 'office', f);
    }
    rich(s);
    if (w % 3 === 0) trailDo(s, new Rng(w), 'ads', philly);
    week(s);
  }
  const worked = stateEdge(s, 'PA');
  expect(worked.edge).toBeGreaterThan(idle.edge + 1.2);
  expect(worked.edge).toBeLessThanOrEqual(7);

  // election night: the edge goes into the player's race, and the counties show where it was earned
  const r: UsRace = { id: 'gov-PA', st: 'PA', office: 'governor', cands: { ALP: me.id, LIB: 'x' }, offset: 0, minor: 2 };
  const other: UsRace = { id: 'gov-OH', st: 'OH', office: 'governor', cands: { ALP: 'a', LIB: 'b' }, offset: 0, minor: 2 };
  applyTrail(s, [r, other]);
  expect(r.offset).toBeCloseTo(worked.edge, 5);
  expect(r.trail).toBeCloseTo(worked.edge, 1);
  expect(other.offset).toBe(0);
  const tot = COUNTIES_BY_STATE.PA.reduce((a, c) => a + c.votes, 0);
  const mean = COUNTIES_BY_STATE.PA.reduce((a, c) => a + (r.local?.[c.fips] ?? 0) * c.votes, 0) / tot;
  expect(Math.abs(mean)).toBeLessThan(0.25);
  r.pct = { ALP: 50, LIB: 48, OTH: 2 };
  const flat = raceCounties({ ...r, local: undefined });
  const moved = raceCounties(r);
  const at = (rows: typeof flat, f: string) => rows.find((x) => x.c.fips === f)!.dem2;
  expect(at(moved, big[0])).toBeGreaterThan(at(flat, big[0]));
  // the real thing: the night's own race for governor carries the trail, and the verdict is written
  const night = createNight(s, new Rng(5)) as ReturnType<typeof createNight> & { us?: { races: UsRace[] } };
  const gov = night.us!.races.find((x) => x.office === 'governor' && x.st === 'PA')!;
  expect(gov.cands.ALP).toBe(me.id);
  expect(gov.trail).toBeCloseTo(worked.edge, 1);
  expect(Object.keys(gov.local ?? {}).length).toBeGreaterThan(20);
  expect(trailVerdict([{ ...gov, winner: 'ALP', pct: { ALP: 50.2, LIB: 47.8, OTH: 2 } }], me.id, 'ALP')).toMatch(/worth \+\d\.\d points/);
  // the outlook the screen shows is a sane share of the vote
  const out = raceOutlook(s, 'governor', 'PA', 2026, stateHouseNow(s, 'PA'));
  expect(out).toBeGreaterThan(35);
  expect(out).toBeLessThan(65);

  // nothing the trail writes reads as Australian
  const texts = [...trailView(s).log.map((l) => l.text), ...s.inbox.map((m) => m.title + ' | ' + m.body)].map((x) => termsText('us', x));
  expect(texts.filter((x) => /fortnight|\bMP\b|Labor\b|Coalition|pre-?selection|electorate\b/.test(x))).toEqual([]);
});

it('the ticket can be endorsed and joined on the stump, and enthusiasm lifts the party in the state', () => {
  applyJurisdiction('us');
  const s = newGame({ ...cfg(), settings: { ...cfg().settings, seed: 'v218b' } });
  const rows = ticket(s, 'PA');
  expect(rows.filter((x) => x.kind === 'house').length).toBeGreaterThan(8);
  expect(rows.some((x) => x.person.id === s.player.personId)).toBe(false);
  const x = rows.find((r) => r.kind === 'house' && !r.inc) ?? rows[0];
  const seat = s.seats[x.seatId!];
  const c0 = seat.campaign.ALP ?? 0;
  const w0 = x.person.warmth ?? 0;
  rich(s);
  expect(trailEndorse(s, 'PA', x.key)).toMatch(/endorsed/);
  expect(seat.campaign.ALP ?? 0).toBeGreaterThan(c0 + 0.2);
  expect(trailEndorse(s, 'PA', x.key)).toMatch(/have endorsed/);
  expect(x.person.warmth ?? 0).toBeGreaterThan(w0);
  expect(trailEndorseAll(s, 'PA')).toMatch(/whole .* ticket/);
  expect(ticket(s, 'PA').every((r) => r.endorsed)).toBe(true);
  expect(trailEndorseAll(s, 'PA')).toMatch(/have endorsed the whole ticket/);
  // joint events: each one with the same candidate is worth a little less
  const base = modelPrimaries(s, x.seatId!).ALP;
  const c1 = seat.campaign.ALP ?? 0;
  rich(s);
  expect(trailJoint(s, new Rng(1), 'PA', x.key, 'rally')).toMatch(/came out for you/);
  const d1 = (seat.campaign.ALP ?? 0) - c1;
  rich(s);
  trailJoint(s, new Rng(2), 'PA', x.key, 'canvass');
  trailJoint(s, new Rng(3), 'PA', x.key, 'fundraiser');
  expect(d1).toBeGreaterThan(0.2);
  expect(trailView(s).joint[x.key]).toBe(3);
  expect(enthusiasm(s, 'PA')).toBeGreaterThan(6);
  expect(modelPrimaries(s, x.seatId!).ALP).toBeGreaterThan(base);
  expect(s.player.helped?.[x.person.id]).toBeGreaterThanOrEqual(5);
  // enthusiasm reaches the party's other districts in the state, and no other state
  const otherSeat = rows.find((r) => r.kind === 'house' && r.key !== x.key)!.seatId!;
  const with_ = modelPrimaries(s, otherSeat).ALP;
  const pep = trailOf(s).pep.PA;
  trailOf(s).pep.PA = 0;
  expect(with_).toBeGreaterThan(modelPrimaries(s, otherSeat).ALP);
  trailOf(s).pep.PA = pep;
  expect(clout(s, 'PA')).toBeGreaterThan(clout(s, 'OH') - 0.001);
  // the trail lasts one cycle
  // (a special election in between does not end it; a general election does)
  s.elections.push({ ...s.elections[s.elections.length - 1], kind: 'by-election' });
  expect(trailView(s).pep.PA).toBeGreaterThan(0);
  s.elections.push({ ...s.elections[0], kind: 'federal' });
  expect(trailView(s).pep.PA).toBeUndefined();
});
