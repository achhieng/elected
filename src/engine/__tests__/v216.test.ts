// 2.16: primaries in a party's own colours and America's own words.
import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { setUsStateCode } from '../jur';
import { finishByElection } from '../byelection';
import { concludeNegotiation } from '../election';
import { resolveChallenge } from '../events';
import { PARTY_SHADES, candShade, shadePrimaries } from '../usPrimary';
import { termsText } from '../terms';
import type { GameState } from '../types';

const cfg = (code: string, seatId: string): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'Catholic', sexuality: 'Heterosexual',
  state: code, seatId, avatar: randomAvatar(new Rng(1), 'Female', 44),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'mod', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'us', usState: code, seed: 'shade-seed' },
});
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
afterAll(() => applyJurisdiction('federal'));

it('a primary candidate is a shade of the party: blues for Democrats, reds for Republicans', () => {
  for (const c of PARTY_SHADES.ALP) { const [r, , b] = rgb(c); expect(b).toBeGreaterThan(r); }
  for (const c of PARTY_SHADES.LIB) { const [r, g, b] = rgb(c); expect(r).toBeGreaterThan(b); expect(r).toBeGreaterThan(g); }
  // no two candidates of the first eight share a shade, and another party steps from its own colour
  expect(new Set(PARTY_SHADES.ALP.slice(0, 8)).size).toBe(8);
  expect(new Set(PARTY_SHADES.LIB.slice(0, 8)).size).toBe(8);
  expect(candShade('GRN', 0, '#10a030')).toBe('#10a030');
  expect(candShade('GRN', 1, '#10a030')).not.toBe('#10a030');
});

it('the season is recoloured, older saves included, and no Australian ballot paper is sent', () => {
  setUsStateCode('GA');
  applyJurisdiction('us');
  const s: GameState = newGame(cfg('GA', 'ga-5'));
  let guard = 0;
  while (s.date < '2026-03-01' && guard++ < 80) {
    if (s.phase === 'byElectionNight') finishByElection(s);
    if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
    for (const m of s.inbox) { if (m.choices && !m.resolved && m.eventId) resolveChallenge(s, m.id, m.choices[m.choices.length - 1].id); m.acked = true; }
    delete (s as { debate?: unknown }).debate; delete (s as { partyRoom?: unknown }).partyRoom; s.divisions = undefined;
    if (s.usPrim) s.usPrim.night = undefined;
    nextWeek(s);
  }
  const races = s.usPrim?.races ?? [];
  expect(races.length).toBeGreaterThan(20);
  for (const r of races) r.cands.forEach((c, i) => expect(c.color).toBe(candShade(r.party, i)));
  // a save from before: the old campaign colours are brought into line
  races[0].cands[0].color = '#8b5a3c';
  shadePrimaries(s);
  expect(races[0].cands[0].color).toBe(PARTY_SHADES[races[0].party][0]);
  // the Australian branch ballot (number the boxes) is never sent in America: the vote is on primary day
  expect(s.inbox.some((m) => m.eventId === 'primaryBallot')).toBe(false);
});

it('pre-selections are primary elections in America, whatever the capitals', () => {
  for (const j of ['us', 'usst']) {
    expect(termsText(j, 'Pre-Selections 2026: Nominations Open')).toMatch(/^Primary Elections 2026/);
    expect(termsText(j, 'PRE-SELECTIONS')).toBe('PRIMARY ELECTIONS');
    expect(termsText(j, 'Pre-Selection Night')).toBe('Primary Day');
    expect(termsText(j, 'the pre-selection in Georgia’s 5th')).toMatch(/the primary in/);
    expect(termsText(j, '1,200 branch members')).toBe('1,200 party voters');
    expect(termsText(j, 'Open The Pre-Selections Map')).not.toMatch(/Pre-?Selection/i);
  }
});
