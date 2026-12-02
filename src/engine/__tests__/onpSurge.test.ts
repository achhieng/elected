import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { finishByElection } from '../byelection';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { SEATS, modelPrimaries } from '../model';
import { applyJurisdiction } from '../jurisdiction';
import { realMood } from '../../data/federal2025';
import type { GameState } from '../types';

const cfg = (seed: string, jurisdiction: string, seatId: string, state: string): CreatorConfig =>
  ({
    first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
    state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])), party: 'GRN', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction, seed },
  }) as unknown as CreatorConfig;

function runTo(s: GameState, date: string) {
  let guard = 0;
  while (s.date < date && guard++ < 120) {
    if (s.phase === 'byElectionNight') finishByElection(s);
    if (s.phase === 'electionNight') {
      advanceNight(s, s.night!, 1440 * 3);
      finishElection(s);
      if (s.negotiation) concludeNegotiation(s);
    }
    if (s.phase === 'results' || s.phase === 'negotiation') {
      if (s.negotiation) concludeNegotiation(s);
      s.phase = 'term';
      s.night = undefined;
    }
    for (const m of s.inbox) {
      m.acked = true;
      if (m.choices && !m.resolved) m.resolved = m.choices[0].id;
    }
    delete s.divisions;
    delete s.debate;
    delete s.quarterly;
    delete s.annualReport;
    delete s.partyRoom;
    delete s.conference;
    if (s.supplyCrisis) s.supplyCrisis.open = false;
    nextWeek(s);
  }
}

describe('One Nation’s surge', () => {
  it('the real-world mood follows the polls: One Nation near 30% by mid-2026, the Coalition near 19%', () => {
    const m = realMood('federal', '2025-05-03', '2026-07-15')!;
    expect(m.ONP!).toBeGreaterThan(22);
    expect(m.COAL!).toBeLessThan(-10);
    expect(realMood('nz', '2023-10-14', '2026-07-15')).toBeNull();
    const v = realMood('vic', '2022-11-26', '2026-06-25')!;
    expect(v.ONP!).toBeGreaterThan(20);
  });

  it('a federal game reaches the surge in 2026, strongest in the regions', () => {
    applyJurisdiction('federal');
    const s = newGame(cfg('onp-fed', 'federal', 'grayndler', 'NSW'));
    runTo(s, '2026-03-01');
    // eslint-disable-next-line no-console
    console.log('federal 2026-03', JSON.stringify(Object.fromEntries(Object.entries(s.national.primary).map(([k, v]) => [k, Math.round(v * 10) / 10]))));
    expect(s.national.primary.ONP).toBeGreaterThan(15);
    const avg = (cls: string) => {
      const list = SEATS.filter((d) => d.cls === cls);
      return list.reduce((a, d) => a + (modelPrimaries(s, d.id).ONP ?? 0), 0) / list.length;
    };
    // eslint-disable-next-line no-console
    console.log('ONP by class', 'rural', avg('rural').toFixed(1), 'provincial', avg('provincial').toFixed(1), 'outer', avg('outer').toFixed(1), 'inner', avg('inner').toFixed(1));
    expect(avg('rural')).toBeGreaterThan(avg('inner') + 8);
  }, 120000);

  it('a Victorian game sees One Nation surge in Eastern Victoria and the outer south-east', () => {
    applyJurisdiction('vic');
    const s = newGame(cfg('onp-vic', 'vic', 'albert-park', 'VIC'));
    runTo(s, '2026-07-01');
    // eslint-disable-next-line no-console
    console.log('vic 2026-07', JSON.stringify(Object.fromEntries(Object.entries(s.national.primary).map(([k, v]) => [k, Math.round(v * 10) / 10]))));
    expect(s.national.primary.ONP).toBeGreaterThan(15);
    const seat = (id: string) => modelPrimaries(s, id).ONP ?? 0;
    // eslint-disable-next-line no-console
    console.log('ONP', 'cranbourne', seat('cranbourne').toFixed(1), 'bass', seat('bass').toFixed(1), 'frankston', seat('frankston').toFixed(1), 'albert-park', seat('albert-park').toFixed(1));
    expect(seat('cranbourne')).toBeGreaterThan(seat('albert-park') + 8);
  }, 120000);
});
