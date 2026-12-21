// 2.14: the state legislatures' lower houses on their real district lines (U.S. Census Bureau, 2022),
// with the crowded cities enlarged in insets, and a boundary on the Live Map for every seat.
import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { US_LEGIS, usStateCodes, usStateSeatList, usStateGeo } from '../../data/usState';

it('every state: the real number of seats, the real party split, and a real name for every seat', () => {
  const codes = usStateCodes();
  expect(codes.length).toBe(50);
  let total = 0;
  for (const code of codes) {
    const L = US_LEGIS[code];
    const seats = usStateSeatList(code);
    expect(seats.length).toBe(L.n);
    total += seats.length;
    // names are the districts' own, and no two seats share one
    expect(new Set(seats.map((s) => s.name)).size).toBe(seats.length);
    expect(new Set(seats.map((s) => s.id)).size).toBe(seats.length);
    for (const s of seats) {
      expect(s.name).toMatch(/District/);
      expect(s.name).not.toMatch(/undefined|District District|House District Legislative| 0\d/);
      expect(Number(s.enrolment)).toBeGreaterThan(0);
    }
    // a seat leans to the party that holds it
    for (const [lean, h] of L.rows) {
      if (h === 'D') expect(lean).toBeGreaterThan(0);
      if (h === 'R') expect(lean).toBeLessThan(0);
    }
  }
  expect(total).toBeGreaterThan(5400);
  // the chambers that elect more than one member a district have a seat for each member
  expect(usStateSeatList('NJ').filter((s) => /Legislative District 12, Seat/.test(s.name)).length).toBe(2);
  expect(usStateSeatList('AZ').every((s) => /Seat [12]$/.test(s.name))).toBe(true);
  expect(usStateSeatList('NH').length).toBe(400);
  // and the ones that do not, do not
  expect(usStateSeatList('TX').map((s) => s.name)).toContain('Texas House District 150');
  expect(usStateSeatList('CA').map((s) => s.name)).toContain('California Assembly District 80');
  expect(usStateSeatList('MA').map((s) => s.name)).toContain('Massachusetts 1st Barnstable District');
  expect(usStateSeatList('NE').length).toBe(49);
});

it('every seat is on the map; the crowded cities have insets; the Live Map has a boundary for every seat', () => {
  let withInsets = 0;
  for (const code of usStateCodes()) {
    const seats = usStateSeatList(code);
    const geo = usStateGeo(code);
    expect(Object.keys(geo.seats).length).toBe(seats.length);
    for (const s of seats) {
      const g = geo.seats[s.id];
      expect(g.main.startsWith('M')).toBe(true);
      expect(g.label.main[0]).toBeGreaterThanOrEqual(0);
      expect(g.label.main[0]).toBeLessThanOrEqual(1001);
    }
    if (geo.panels.length) withInsets++;
    expect(geo.panels.length).toBeLessThanOrEqual(4);
    for (const p of geo.panels) {
      expect(p.name.length).toBeGreaterThan(2);
      expect(p.seats.length).toBeGreaterThanOrEqual(5);
      // the panel sits beside or below the state, clear of it, and inside the canvas
      expect(p.rect[0] + p.rect[2]).toBeLessThanOrEqual(geo.width + 1);
      expect(p.rect[1] + p.rect[3]).toBeLessThanOrEqual(geo.height + 1);
      // it enlarges what it frames
      expect(p.rect[2] / p.frame[2]).toBeGreaterThan(1);
      for (const id of p.seats) {
        expect(geo.seats[id].insets[p.id].startsWith('M')).toBe(true);
        const [x, y] = geo.seats[id].label[p.id];
        expect(x).toBeGreaterThanOrEqual(p.rect[0] - 1);
        expect(x).toBeLessThanOrEqual(p.rect[0] + p.rect[2] + 1);
        expect(y).toBeGreaterThanOrEqual(p.rect[1] - 1);
        expect(y).toBeLessThanOrEqual(p.rect[1] + p.rect[3] + 1);
      }
    }
    const fc = JSON.parse(readFileSync(join(__dirname, '../../../geodata', `usst-${code}.json`), 'utf8')) as { features: { properties: { name: string }; geometry: { type: string } }[] };
    expect(fc.features.map((f) => f.properties.name).sort()).toEqual(seats.map((s) => s.name).sort());
  }
  expect(withInsets).toBeGreaterThanOrEqual(35);
  // the big ones are where they should be
  const names = (c: string) => usStateGeo(c).panels.map((p) => p.name);
  expect(names('TX')).toEqual(expect.arrayContaining(['Dallas', 'Houston']));
  expect(names('NY')).toContain('New York');
  expect(names('IL')).toContain('Chicago');
  expect(names('GA')).toContain('Atlanta');
});
