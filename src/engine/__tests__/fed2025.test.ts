import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { advanceNight } from '../night';
import { finishElection } from '../election';
import { finishByElection } from '../byelection';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { SEATS, coalitionSeats } from '../model';
import { applyJurisdiction } from '../jurisdiction';
import seatsJson from '../../data/seats.json';

const cfg = (seed: string): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state: 'NSW', seatId: 'grayndler', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'GRN', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'federal', seed },
});

const count = (m: Record<string, string>) => {
  const c: Record<string, number> = {};
  for (const v of Object.values(m)) c[v] = (c[v] || 0) + 1;
  return c;
};

describe('The 2025 federal election', () => {
  it('starts from the 2022 parliament and the 2022 result on the new boundaries', () => {
    applyJurisdiction('federal');
    const s = newGame(cfg('fed-2022'));
    const holders = count(Object.fromEntries(SEATS.map((d) => [d.id, s.seats[d.id].holder])));
    expect(holders.ALP).toBe(78);
    const base = s.elections[0];
    expect(base.label).toMatch(/2022/);
    expect(base.tpp).toBeCloseTo(52.13, 1);
    expect(base.primary.ALP).toBeCloseTo(32.58, 1);
    // Bennelong: notionally Liberal on the new boundaries, held by Labor's member
    expect(base.seats.bennelong.winner).toBe('LIB');
    expect(s.seats.bennelong.holder).toBe('ALP');
    expect(base.seats.brisbane.winner).toBe('GRN');
    // the opening polls are the summer of 2025: the Coalition ahead on primaries
    expect(s.national.primary.COAL).toBeGreaterThan(s.national.primary.ALP);
  });

  it('left alone, the game reproduces the 2025 landslide seat by seat', () => {
    applyJurisdiction('federal');
    const real = Object.fromEntries((seatsJson as { id: string; holder: string }[]).map((d) => [d.id, d.holder]));
    const tally: number[] = [];
    for (const seed of ['fed-a', 'fed-b']) {
      const s = newGame(cfg(seed));
      let guard = 0;
      while (s.phase === 'term' || s.phase === 'campaign' || s.phase === 'byElectionNight') {
        if (s.phase === 'byElectionNight') finishByElection(s);
        for (const m of s.inbox) m.acked = true;
        nextWeek(s);
        if (++guard > 30) break;
      }
      expect(s.phase).toBe('electionNight');
      advanceNight(s, s.night!, 1260);
      finishElection(s);
      const e = s.elections[s.elections.length - 1];
      const won = count(Object.fromEntries(Object.entries(e.seats).map(([id, r]) => [id, r.winner])));
      const same = Object.entries(e.seats).filter(([id, r]) => r.winner === real[id]).length;
      tally.push(same);
      // eslint-disable-next-line no-console
      console.log(seed, 'TPP', e.tpp.toFixed(1), 'ALP', won.ALP, 'Coalition', coalitionSeats(won), 'same as 2025:', same, JSON.stringify(won));
      expect(e.tpp).toBeGreaterThan(53);
      expect(won.ALP).toBeGreaterThan(86);
      expect(s.flags.track2025).toBeUndefined();
    }
    expect(Math.min(...tally)).toBeGreaterThan(130);
  }, 120000);
});
