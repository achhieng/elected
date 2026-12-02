import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { finishByElection } from '../byelection';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { REAL_2026 } from '../../data/real2026';
import { realBoothResult } from '../realBooths';
import type { GameState } from '../types';

const cfg = (seed: string, jurisdiction: string, seatId: string, state: string, start = 'campaign'): CreatorConfig =>
  ({
    first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
    state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])), party: 'GRN', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start, jurisdiction, seed },
  }) as unknown as CreatorConfig;

function runThroughElection(s: GameState, date: string) {
  let guard = 0;
  while (guard++ < 140) {
    if (s.phase === 'byElectionNight') finishByElection(s);
    if (s.phase === 'electionNight' && s.night && s.night.date >= date) {
      advanceNight(s, s.night, 1440 * 3);
      return s.night;
    }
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
  return undefined;
}

describe('the real 2026 state elections', () => {
  afterAll(() => applyJurisdiction('federal'));
  it('Victoria, 28 November 2026: a Coalition landslide, Labor reduced to a handful, the Greens and One Nation up', () => {
    applyJurisdiction('vic');
    const s = newGame(cfg('vic-real', 'vic', 'northcote', 'NMR'));
    const n = runThroughElection(s, REAL_2026.vic.date);
    expect(n).toBeTruthy();
    const c: Record<string, number> = {};
    let match = 0;
    for (const [id, x] of Object.entries(n!.seats)) {
      const w = x.calledFor ?? x.projection?.winner ?? '';
      c[w] = (c[w] ?? 0) + 1;
      if (REAL_2026.vic.winners[id] === w) match++;
    }
    // eslint-disable-next-line no-console
    console.log('VIC 2026', JSON.stringify(c), 'matching the real winner', match, 'primary', JSON.stringify(Object.fromEntries(Object.entries(s.national.primary).map(([k, v]) => [k, Math.round(v * 10) / 10]))));
    for (const id of ['brunswick', 'footscray', 'pascoe-vale', 'preston', 'broadmeadows', 'northcote']) {
      const x = n!.seats[id];
      // eslint-disable-next-line no-console
      console.log(id, x.calledFor ?? x.projection?.winner, JSON.stringify(Object.fromEntries(Object.entries(x.truth ?? {}).filter(([, v]) => (v as number) > 2).map(([k, v]) => [k, Math.round((v as number) * 10) / 10]))));
    }
    // booth by booth against the VEC's count: each venue's lead party and its share
    let nb = 0;
    let err = 0;
    let lead = 0;
    for (const [id, x] of Object.entries(n!.seats)) {
      for (const b of x.booths) {
        if (b.kind !== 'ordinary') continue;
        const r = realBoothResult('vic', id, b.name);
        if (!r) continue;
        const real = r[1];
        const top = Object.entries(real).sort((a, z) => z[1] - a[1])[0][0];
        const mine = Object.entries(b.cur).sort((a, z) => z[1] - a[1])[0]?.[0];
        nb++;
        if ((mine === 'LBT' ? 'LDP' : mine) === top) lead++;
        err += Math.abs((b.cur[top] ?? 0) - real[top]);
      }
    }
    // eslint-disable-next-line no-console
    console.log('VIC booths', nb, 'same leader', lead, 'mean error on the leader share', (err / Math.max(1, nb)).toFixed(2));
    expect(nb).toBeGreaterThan(1500);
    expect(lead / nb).toBeGreaterThan(0.8);
    expect((c.LIB ?? 0) + (c.NAT ?? 0)).toBeGreaterThan(55);
    expect(c.ALP ?? 0).toBeLessThan(12);
    expect(match).toBeGreaterThan(70);
  }, 240000);

  it('South Australia, 21 March 2026: Labor in a landslide, One Nation ahead of the Liberals', () => {
    applyJurisdiction('sa');
    const s = newGame(cfg('sa-real', 'sa', 'adelaide', 'SA', 'jan2025'));
    const n = runThroughElection(s, REAL_2026.sa.date);
    expect(n).toBeTruthy();
    const c: Record<string, number> = {};
    let match = 0;
    for (const [id, x] of Object.entries(n!.seats)) {
      const w = x.calledFor ?? x.projection?.winner ?? '';
      c[w] = (c[w] ?? 0) + 1;
      if (REAL_2026.sa.winners[id] === w) match++;
    }
    // eslint-disable-next-line no-console
    console.log('SA 2026', JSON.stringify(c), 'matching the real winner', match, 'primary', JSON.stringify(Object.fromEntries(Object.entries(s.national.primary).map(([k, v]) => [k, Math.round(v * 10) / 10]))));
    expect(c.ALP ?? 0).toBeGreaterThan(28);
    expect(match).toBeGreaterThan(38);
  }, 400000);
});
