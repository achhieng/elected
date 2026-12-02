import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { pledgeOptions, makePledges } from '../pledges';
import { finishByElection } from '../byelection';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { SEATS, prevPrimaries } from '../model';

const cfg = (jur: 'federal' | 'vic', seatId: string, state: string): CreatorConfig => ({
  first: 'Lee', last: 'Der', gender: 'Female', age: 50, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 50), backgrounds: [], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 6])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'left', role: 'leader', beliefs: [], values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'campaign', jurisdiction: jur, seed: 'pl' },
});

describe('campaign pledges', () => {
  afterAll(() => applyJurisdiction('federal'));
  it('a leader is asked for three pledges sixty days out, each a law and a number', () => {
    applyJurisdiction('vic');
    const s = newGame(cfg('vic', 'mulgrave', 'SEMR'));
    let guard = 0;
    while (!s.flags.pledgeDue && guard++ < 12) nextWeek(s);
    expect(s.flags.pledgeDue).toBe(s.electionDate);
    const opts = pledgeOptions(s, 'ALP');
    expect(opts.length).toBeGreaterThanOrEqual(6);
    for (const o of opts) {
      expect(o.metric).toBeTruthy();
      expect(o.target).not.toBe(o.baseline);
    }
    makePledges(s, opts.slice(0, 3));
    expect(s.pledges?.length).toBe(3);
    expect(s.flags.pledgesMade).toBe(s.electionDate);
    // after the election the pledges are either live (in government) or void
    while ((s.phase === 'term' || s.phase === 'campaign' || s.phase === 'byElectionNight') && guard++ < 40) {
      if (s.phase === 'byElectionNight') finishByElection(s);
      nextWeek(s);
    }
    advanceNight(s, s.night!, 1320);
    finishElection(s);
    if (s.phase === 'negotiation') concludeNegotiation(s);
    s.phase = 'term';
    s.night = undefined;
    nextWeek(s);
    for (const p of s.pledges!) expect(['made', 'legislated', 'void']).toContain(p.status);
    if (s.government.bloc === 'labor') expect(s.pledges!.every((p) => p.status !== 'void' && p.due === s.electionDate)).toBe(true);
  });

  it('Victoria 2026: One Nation and the Socialists stand everywhere; no seat has an "Others" party', () => {
    applyJurisdiction('vic');
    const s = newGame(cfg('vic', 'mulgrave', 'SEMR'));
    for (const d of SEATS) {
      expect(s.seats[d.id].candidates.ONP ?? (s.seats[d.id].holder === 'ONP' ? 'x' : undefined)).toBeTruthy();
      expect(s.seats[d.id].candidates.SOC).toBeTruthy();
      expect(Object.keys(prevPrimaries(s, d.id))).not.toContain('OTH');
      expect(Object.keys(s.seats[d.id].candidates)).not.toContain('OTH');
    }
  });
});
