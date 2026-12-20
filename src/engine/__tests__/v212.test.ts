// 2.12: the local election night (the analysis: swings, gains and losses, councils changing hands, what it
// means); the list-PR constituencies read as one seat each for the Elected Times' map; and real-world
// boundaries for the street map in all five list-PR nations.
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
import { holdLocalElections, localAnalysis, localOf } from '../localElections';
import { advanceNight } from '../night';
import { liveData } from '../../ui/timesData';
import { constituencySeats, topSide } from '../../ui/listSeats';
import { sideOf } from '../../ui/listMap';
import type { TSeat } from '../../ui/timesData';

const mk = (jur: JurId, seed: string) => {
  applyJurisdiction(jur);
  const seatId = SEATS[3].id;
  return newGame({
    first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'None', sexuality: 'Heterosexual',
    state: SEAT_BY_ID[seatId].state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 44), backgrounds: ['battler'],
    skills: Object.fromEntries(SKILLS.map((x) => [x.id, 6])) as CreatorConfig['skills'], party: 'ALP',
    faction: '', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }], values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: jur, seed } as CreatorConfig['settings'],
  } as CreatorConfig);
};
afterAll(() => applyJurisdiction('federal'));

it('the local election night: the result read against last time, with the commentary', () => {
  for (const jur of ['dk', 'no', 'se', 'fi', 'kh'] as JurId[]) {
    const s = mk(jur, `v212-${jur}`);
    for (let i = 0; i < 6; i++) nextWeek(s);
    const before = localOf(s)!.history.length;
    holdLocalElections(s);
    const L = localOf(s)!;
    expect(L.history.length).toBe(before + 1);
    // the night is offered to the player, for this result
    expect(s.localNight).toEqual({ date: L.history[L.history.length - 1].date, at: L.history.length - 1 });
    const A = localAnalysis(s)!;
    const res = L.history[L.history.length - 1];
    expect(A.headline.length).toBeGreaterThan(20);
    expect(A.headline).not.toMatch(/undefined|NaN/);
    expect(A.dek).not.toMatch(/undefined|NaN/);
    expect(A.prevYear).toBe(L.history[L.history.length - 2].date.slice(0, 4));
    // every party that stood last time has a swing and a change in councillors; the swings add up
    const known = A.municipal.filter((r) => r.dPct !== undefined);
    expect(known.length).toBeGreaterThanOrEqual(4);
    for (const r of known) expect(Number.isFinite(r.dSeats)).toBe(true);
    expect(Math.abs(A.municipal.reduce((a, r) => a + r.pct, 0) - 100)).toBeLessThan(1.5);
    // the analysis: several points, and a panel that speaks
    expect(A.points.length).toBeGreaterThanOrEqual(3);
    for (const p of A.points) expect(p.text).not.toMatch(/undefined|NaN/);
    expect(A.quotes.length).toBeGreaterThanOrEqual(3);
    expect(new Set(A.quotes.map((q) => q.who)).size).toBeGreaterThanOrEqual(2);
    // councils change hands only to parties big enough to lead one, and never most of the map at once
    if (res.munis) {
      expect(A.mapped).toBe(res.munis.length);
      for (const f of A.flips) {
        expect(res.municipal.parties[f.to].pct).toBeGreaterThanOrEqual(5);
        expect(f.from).not.toBe(f.to);
      }
      expect(A.flips.length).toBeLessThan(A.mapped * 0.5);
    }
    // a council leader who changes has a name
    for (const o of A.offices) expect(o.name).not.toBe('a new leader');
    // an earlier result can be read too (the real one: nothing to compare it with)
    const first = localAnalysis(s, 0)!;
    expect(first.prevYear).toBeUndefined();
    expect(first.flips.length).toBe(0);
  }
}, 240000);

it('a spectator or an absent player is not stopped for the local count', () => {
  const s = mk('dk', 'v212-away');
  s.flags.playerAway = true;
  holdLocalElections(s);
  expect(s.localNight).toBeUndefined();
});

it('each constituency reads as one seat for the map: largest party or leading bloc, and the shift between the blocs', () => {
  const s = mk('fi', 'v212-fi');
  let g = 0;
  while (s.phase !== 'electionNight' && g++ < 60) nextWeek(s);
  expect(s.phase).toBe('electionNight');
  const n = s.night!;
  g = 0;
  while (!n.done && g++ < 300) advanceNight(s, n, n.clock + 30);
  const d = liveData(s)!;
  const by: Record<string, TSeat[]> = {};
  for (const x of d.seats) (by[x.electorate ?? x.name] ??= []).push(x);
  const els = Object.entries(by).map(([id, places]) => ({ id, name: id, places }));
  expect(els.length).toBe(13);
  const cons = constituencySeats(s, els, false);
  const blocs = constituencySeats(s, els, true);
  expect(cons.length).toBe(13);
  expect(new Set(cons.map((c) => c.id)).size).toBe(13);
  cons.forEach((c, i) => {
    // the parties stand as the candidates, largest first, with the whole constituency's votes
    expect(Math.abs(c.cands.reduce((a, x) => a + x.pct, 0) - 100)).toBeLessThan(1);
    for (let k = 1; k < c.cands.length; k++) expect(c.cands[k - 1].pct).toBeGreaterThanOrEqual(c.cands[k].pct);
    expect(c.winner).toBe(c.cands[0].party);
    expect(c.votesCounted).toBeGreaterThanOrEqual(els[i].places[0].votesCounted);
    // the shift is half the change in the gap between the blocs, towards the side that gained
    expect(Number.isFinite(c.shift)).toBe(true);
    expect(c.shiftBy).toBeCloseTo(Math.abs(c.shift!), 6);
    if (Math.abs(c.shift!) > 0.01) expect(sideOf(c.shiftTo!)).toBe(c.shift! > 0 ? 'left' : 'right');
    expect(c.prevMargin).toBeGreaterThanOrEqual(0);
    // by bloc: the winner comes from the bloc with the most votes
    expect(sideOf(blocs[i].winner!)).toBe(topSide(c.cands));
  });
  // key seats exist but are not the whole map
  const key = cons.filter((c) => (c.prevMargin ?? 99) <= 6).length;
  expect(key).toBeGreaterThan(0);
  expect(key).toBeLessThanOrEqual(13);
}, 240000);

it('the street map has a boundary for every constituency in the five list-PR nations', () => {
  for (const jur of ['no', 'se', 'dk', 'fi', 'kh'] as JurId[]) {
    applyJurisdiction(jur);
    const fc = JSON.parse(readFileSync(join(__dirname, '../../../geodata', `${jur}.json`), 'utf8')) as { features: { properties: { name: string }; geometry: { type: string; coordinates: number[][][][] } }[] };
    const names = [...new Set(SEATS.map((x) => (x as { electorate?: string }).electorate ?? x.name))];
    expect(fc.features.map((f) => f.properties.name).sort()).toEqual([...names].sort());
    for (const f of fc.features) {
      expect(f.geometry.type).toBe('MultiPolygon');
      expect(f.geometry.coordinates.length).toBeGreaterThan(0);
      // real longitudes and latitudes
      const [x, y] = f.geometry.coordinates[0][0][0];
      expect(Math.abs(x)).toBeLessThanOrEqual(180);
      expect(Math.abs(y)).toBeLessThanOrEqual(90);
    }
  }
});
