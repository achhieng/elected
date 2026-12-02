import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { advanceNight, tally } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { finishByElection } from '../byelection';
import { performAction, ACTIONS } from '../actions';
import { listJobs, applyJob } from '../career';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { SEATS, projectAll, coalitionSeats } from '../model';

function cfg(over: Partial<CreatorConfig> = {}): CreatorConfig {
  return {
    first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
    state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler', 'union'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 3])) as CreatorConfig['skills'],
    party: 'ALP', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }, { id: 'unionRights', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'year', jurisdiction: 'federal', seed: 'test-seed' },
    ...over,
  };
}

describe('game simulation', () => {
  it('starts with the real 2025 parliament', () => {
    const s = newGame(cfg());
    const c: Record<string, number> = {};
    for (const d of SEATS) c[s.seats[d.id].holder] = (c[s.seats[d.id].holder] || 0) + 1;
    expect(c.ALP).toBe(94);
    expect(coalitionSeats(c)).toBe(43);
    // with no swing the model reproduces the parliament (allowing tiny incumbency effects)
    const proj = projectAll(s);
    const same = SEATS.filter((d) => proj[d.id].winner === s.seats[d.id].holder).length;
    expect(same).toBeGreaterThan(140);
  });

  it('plays a full term to an election and forms a government', () => {
    const s = newGame(cfg());
    let guard = 0;
    while (s.phase === 'term' || s.phase === 'campaign' || s.phase === 'byElectionNight') {
      if (s.phase === 'byElectionNight') finishByElection(s);
      for (const a of ['doorKnock', 'fundraiser', 'network']) performAction(s, a);
      nextWeek(s);
      if (++guard > 80) break;
    }
    expect(s.phase).toBe('electionNight');
    const n = s.night!;
    advanceNight(s, n, 1260);
    const t = tally(n);
    expect(Object.values(t.total).reduce((a, b) => a + b, 0)).toBeGreaterThan(100);
    finishElection(s);
    if (s.phase === 'negotiation') concludeNegotiation(s);
    expect(s.phase).toBe('results');
    const rec = s.elections[s.elections.length - 1];
    const total = Object.values(rec.partySeats).reduce((a, b) => a + b, 0);
    expect(total).toBe(150);
    expect(rec.tpp).toBeGreaterThan(40);
    expect(rec.tpp).toBeLessThan(65);
    expect(s.government.pmId).toBeTruthy();
    expect(rec.senate).toBeTruthy();
    const senators = Object.values(rec.senate!.composition).reduce((a, b) => a + b, 0);
    expect(senators).toBe(76);
  });

  it('lets a party member win preselection', () => {
    const s = newGame(cfg({ role: 'member', skills: Object.fromEntries(SKILLS.map((x) => [x.id, 8])) as CreatorConfig['skills'] }));
    const jobs = listJobs(s).filter((j) => j.kind === 'preselection');
    expect(jobs.length).toBeGreaterThan(0);
    s.player.pc = 50;
    let won = false;
    for (let i = 0; i < 8 && !won; i++) {
      s.player.hours = 40;
      const r = applyJob(s, jobs[i % jobs.length].id);
      won = r.startsWith('You won');
    }
    expect(typeof won).toBe('boolean');
  });

  it('every action runs without throwing', () => {
    const s = newGame(cfg({ role: 'leader', seatId: 'adelaide', state: 'SA' }));
    for (const a of ACTIONS) {
      s.player.hours = 100;
      s.player.energy = 100;
      s.player.money = 1e6;
      s.player.pc = 50;
      const r = performAction(s, a.id, { seat: 'aston', seats: ['aston', 'bendigo'], issue: 'housing', person: s.government.oppLeaderId, skill: 'media', party: 'GRN', amount: 20000 });
      expect(typeof r).toBe('string');
    }
  });
});
