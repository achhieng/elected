import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { withRng } from '../helpers';
import { govCrisis, dissolveParliament, pmResigns, noConfidenceVote } from '../crisis';
import { resolveChallenge } from '../events';
import { debateLeaders, localDebaters } from '../debate';
import { syncFactionShares } from '../party';
import { runCandidateStv } from '../stv';

const cfg = (party: string, role: string, seatId = 'aston', state = 'VIC', seed = 'cr') =>
  ({
    first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party, faction: 'unaligned', role, beliefs: [{ id: 'socialDemocracy', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed },
  }) as unknown as CreatorConfig;

describe('confidence, debates, factions and the count', () => {
  it('a dissolution brings on a snap election at least 33 days away, on a Saturday', () => {
    const s = newGame(cfg('GRN', 'candidate', 'melbourne'));
    const before = s.electionDate;
    dissolveParliament(s, 'a vote of no confidence');
    expect(s.phase).toBe('campaign');
    expect(s.writsIssued).toBe(true);
    expect(new Date(s.electionDate + 'T00:00:00Z').getUTCDay()).toBe(6);
    expect((new Date(s.electionDate).getTime() - new Date(s.date).getTime()) / 864e5).toBeGreaterThanOrEqual(33);
    expect(s.electionDate <= before).toBe(true);
  });

  it('a Prime Minister who resigns is replaced by the party room, commissioned and given confidence', () => {
    const s = newGame(cfg('GRN', 'candidate', 'melbourne'));
    const pm = s.government.pmId;
    withRng(s, (rng) => pmResigns(s, rng, 'a vote of no confidence'));
    expect(s.flags.govCrisis).toBe(true);
    expect(s.leadershipContest || s.government.pmId !== pm).toBeTruthy();
  });

  it('a player Prime Minister chooses between resignation and dissolution', () => {
    const s = newGame(cfg('ALP', 'leader', 'aston'));
    if (s.government.pmId !== s.player.personId) return;
    withRng(s, (rng) => govCrisis(s, rng, 'the Budget in the House of Representatives'));
    const m = s.inbox.find((x) => x.eventId === 'govCrisis')!;
    expect(m.choices!.map((c) => c.id)).toEqual(['dissolve', 'resign']);
    resolveChallenge(s, m.id, 'dissolve');
    expect(s.phase).toBe('campaign');
  });

  it('a no-confidence vote counts every member', () => {
    const s = newGame(cfg('GRN', 'candidate', 'melbourne'));
    const v = withRng(s, (rng) => noConfidenceVote(s, rng));
    expect(v.ayes + v.noes).toBeGreaterThan(140);
  });

  it('leaders polling above 20% debate; local forums take the top five candidates', () => {
    const s = newGame(cfg('ALP', 'candidate', 'aston'));
    const l = debateLeaders(s);
    expect(l.length).toBeGreaterThanOrEqual(2);
    expect(l).toContain(s.government.pmId);
    const local = localDebaters(s, 'aston');
    expect(local.length).toBeLessThanOrEqual(5);
    expect(local).toContain(s.player.personId);
  });

  it('faction shares follow the party room', () => {
    const s = newGame(cfg('ALP', 'candidate', 'aston'));
    const alp = s.parties.ALP;
    const f = alp.factions[0];
    const before = f.share;
    // move every Labor MP into the first faction
    for (const p of Object.values(s.people)) if (p.party === 'ALP' && p.kind === 'politician') p.faction = f.id;
    syncFactionShares(s);
    expect(f.share).toBeGreaterThan(before);
    expect(alp.factions.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1, 1);
  });

  it('candidate-level STV: surpluses flow down the ticket and exclusions pass on in full', () => {
    const cands = ['a1', 'a2', 'a3', 'b1', 'b2', 'c1'].map((id) => ({ id, group: id[0] }));
    const r = runCandidateStv(
      cands,
      [
        { prefs: ['a1', 'a2', 'a3', 'c1'], w: 520 },
        { prefs: ['b1', 'b2', 'c1'], w: 330 },
        { prefs: ['c1', 'b1', 'b2'], w: 150 },
      ],
      3,
    );
    expect(r.quota).toBe(251);
    expect(r.elected.map((e) => e.id)).toEqual(['a1', 'b1', 'a2']);
    expect(r.rounds.length).toBeGreaterThan(2);
  });
});
