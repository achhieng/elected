// 2.13: the American nights on the blank canvas (the base layers and the counties' fit), primaries that
// are contests (endorsements no longer snowball), a prompt for every primary night, the December
// briefing on next year's races, and no Australian party standing outside Australia.
import { it, afterAll, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { type JurId } from '../jur';
import { SEATS, SEAT_BY_ID } from '../model';
import { finishByElection } from '../byelection';
import { purgeForeignParties } from '../usa';
import { upNext } from '../usPrimary';
import { DEFAULT_PARTIES } from '../../data/parties';

const mk = (jur: JurId, seed: string, st?: string) => {
  applyJurisdiction(jur);
  const seatId = (st ? SEATS.find((s) => s.state === st) : SEATS[3])!.id;
  return newGame({
    first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'None', sexuality: 'Heterosexual',
    state: SEAT_BY_ID[seatId].state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 44), backgrounds: ['battler'],
    skills: Object.fromEntries(SKILLS.map((x) => [x.id, 6])) as CreatorConfig['skills'], party: 'ALP',
    faction: '', role: 'backbencher', beliefs: [{ id: 'medicare', strength: 6 }], values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: jur, seed } as CreatorConfig['settings'],
  } as CreatorConfig);
};
afterAll(() => applyJurisdiction('federal'));

it('the base map: highways and towns in the game map’s space, and the counties checked against the real ones', () => {
  const b = JSON.parse(readFileSync(join(__dirname, '../../data/usBase.json'), 'utf8')) as { major: string; minor: string; cities: [string, string, number, number, number][]; fit: Record<string, { counties: number; max: number; mean: number }> };
  // every county agrees with its real outline to well under a pixel of the 1900-wide map
  expect(b.fit.L48.counties + b.fit.AK.counties + b.fit.HI.counties).toBe(3142);
  for (const r of Object.values(b.fit)) {
    expect(r.max).toBeLessThan(0.5);
    expect(r.mean).toBeLessThan(0.1);
  }
  expect(b.major.startsWith('M')).toBe(true);
  expect(b.minor.length).toBeGreaterThan(b.major.length);
  // towns in every state, on the map
  expect(new Set(b.cities.map((c) => c[1])).size).toBeGreaterThanOrEqual(50);
  for (const [, , x, y] of b.cities) {
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(1900);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(1180);
  }
  const atl = b.cities.find((c) => c[0] === 'Atlanta')!;
  const mia = b.cities.find((c) => c[0] === 'Miami')!;
  const sea = b.cities.find((c) => c[0] === 'Seattle')!;
  expect(mia[3]).toBeGreaterThan(atl[3]); // Miami is south of Atlanta
  expect(sea[2]).toBeLessThan(atl[2]); // Seattle is west of it
});

it('primaries are contests, every primary night is offered, and December brings the briefing', () => {
  const s = mk('us', 'v213-us', 'FL');
  const tops: number[] = [];
  const nights: string[] = [];
  let briefing = false;
  for (let i = 0; i < 130 && s.date < '2026-06-20'; i++) {
    if (s.phase === 'byElectionNight') { finishByElection(s); continue; }
    nextWeek(s);
    if (s.inbox.some((m) => m.eventId === 'usUpNext')) briefing = true;
    for (const r of s.usPrim?.races ?? []) {
      const seen = r as unknown as { seen?: boolean };
      if (r.result && !seen.seen && r.cands.filter((c) => !c.out).length > 2 && !r.cands.some((c) => c.inc)) {
        seen.seen = true;
        tops.push(Math.max(...Object.values(r.result.pct)));
      }
    }
    if (s.usPrim?.night) {
      nights.push(s.usPrim.night.date);
      s.usPrim.night = undefined;
    }
  }
  // the briefing arrives when the season opens, and says what is on the ballot
  expect(briefing).toBe(true);
  const u = upNext(s, 2026);
  expect(u.lines.join(' ')).toMatch(/435 House seats/);
  expect(u.here.length).toBeGreaterThan(0);
  // open primaries with three or more candidates are not walkovers any more
  expect(tops.length).toBeGreaterThan(5);
  const avg = tops.reduce((a, b) => a + b, 0) / tops.length;
  expect(avg).toBeLessThan(75);
  expect(tops.filter((t) => t > 95).length).toBeLessThan(tops.length * 0.2);
  // primary nights are offered across the spring, not only when the player's own state votes
  expect(new Set(nights).size).toBeGreaterThanOrEqual(4);
}, 400000);

it('no Australian party stands outside Australia', () => {
  for (const jur of ['us', 'ca', 'dk'] as JurId[]) {
    const s = mk(jur, `v213-${jur}`);
    const roster = DEFAULT_PARTIES.map((p) => p.id);
    // a party that slipped in years later: on the books, with candidates and a polling share
    const ids = Object.keys(s.seats).slice(0, 5);
    for (const p of ['AJP', 'SOC']) {
      s.parties[p] = { ...(s.parties.GRN ?? Object.values(s.parties)[0]), id: p, name: p === 'AJP' ? 'Animal Justice Party' : 'The Socialists', short: p, defunct: false, contestAll: true } as (typeof s.parties)[string];
      for (const id of ids) s.seats[id].candidates[p] = Object.keys(s.people)[0];
      (s.national.primary as Record<string, number>)[p] = 2;
    }
    const before = Object.values(s.national.primary as Record<string, number>).reduce((a, b) => a + (b || 0), 0);
    expect(purgeForeignParties(s, roster)).toBeGreaterThan(0);
    for (const p of ['AJP', 'SOC']) {
      expect(s.parties[p].defunct).toBe(true);
      for (const id of ids) expect(s.seats[id].candidates[p]).toBeUndefined();
      expect((s.national.primary as Record<string, number>)[p]).toBe(0);
    }
    // their share went back to the parties that are real there
    const after = Object.values(s.national.primary as Record<string, number>).reduce((a, b) => a + (b || 0), 0);
    expect(after).toBeCloseTo(before, 4);
    // a week on, they are still gone
    nextWeek(s);
    for (const id of ids) for (const p of ['AJP', 'SOC', 'ONP']) expect(s.seats[id].candidates[p]).toBeUndefined();
    // the country's own parties are untouched
    expect(Object.values(s.parties).filter((p) => roster.includes(p.id) && p.defunct).length).toBe(0);
  }
  // in Australia nothing is struck off
  const au = mk('federal', 'v213-au');
  nextWeek(au);
  expect(au.parties.ONP?.defunct).toBeFalsy();
}, 300000);
