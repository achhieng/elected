import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { JUR, setUsStateCode } from '../jur';
import { SEATS, MAJORITY } from '../model';
import { GEO } from '../../data/geo';
import { finishByElection } from '../byelection';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { resolveChallenge } from '../events';
import type { GameState } from '../types';

const cfg = (code: string, seatId: string): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'Catholic', sexuality: 'Heterosexual',
  state: code, seatId, avatar: randomAvatar(new Rng(1), 'Female', 44),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'mod', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'usst', usState: code, seed: 'st-seed' },
});
const count = (s: GameState) => {
  const c: Record<string, number> = {};
  for (const d of SEATS) c[s.seats[d.id].holder] = (c[s.seats[d.id].holder] ?? 0) + 1;
  return c;
};
afterAll(() => applyJurisdiction('federal'));
for (const code of ['PA', 'VA', 'NE']) {
  it(`plays ${code}`, () => {
    setUsStateCode(code);
    applyJurisdiction('usst');
    expect(JUR.name).toBeTruthy();
    const s = newGame(cfg(code, SEATS[3].id));
    let guard = 0;
    while (s.phase !== 'electionNight' && guard++ < 160) {
      if (s.phase === 'byElectionNight') finishByElection(s);
      if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
      for (const m of s.inbox) { if (m.choices && !m.resolved && m.eventId) resolveChallenge(s, m.id, m.choices[m.choices.length - 1].id); m.acked = true; }
      delete (s as { debate?: unknown }).debate; delete (s as { partyRoom?: unknown }).partyRoom; s.divisions = undefined;
      if (s.usPrim) s.usPrim.night = undefined;
      nextWeek(s);
    }
    expect(s.phase).toBe('electionNight');
    const n = s.night!;
    expect((n as { us?: { races: { office: string }[] } }).us?.races.every((r) => r.office === 'governor')).toBe(true);
    let g2 = 0;
    while (n.clock < 1780 && g2++ < 400) advanceNight(s, n, n.clock + 30);
    finishElection(s);
    expect(Object.values(count(s)).reduce((a, b) => a + b, 0)).toBe(SEATS.length);
    expect(s.people[s.government.pmId]?.office).toBe('Prime Minister');
  });
}
