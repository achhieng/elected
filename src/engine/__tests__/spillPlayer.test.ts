import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { aiChallengeInMyParty } from '../leadership';
import { ensurePartyOrg, partyRoomOf } from '../party';
import { resolveChallenge } from '../events';

const cfg = (): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state: 'NSW', seatId: 'bradfield', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'LIB', faction: 'moderate', role: 'leader', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'federal', seed: 'sp-seed' },
});

describe('spills against the player', () => {
  it('can succeed when the polls, the room and the plot are against the leader, and fail when they are not', () => {
    applyJurisdiction('federal');
    let rolled = 0;
    let safe = 0;
    for (let i = 0; i < 12; i++) {
      for (const bad of [true, false]) {
        const s = newGame({ ...cfg(), settings: { ...cfg().settings, seed: `sp-${i}` } });
        ensurePartyOrg(s, new Rng(i));
        const me = s.people[s.player.personId];
        if (s.leaders.LIB !== me.id) return; // the start did not make the player leader: nothing to test
        s.national.oppApproval = bad ? 24 : 55;
        s.partyOrg!.LIB.stability = bad ? 30 : 80;
        s.plots = { LIB: { stage: bad ? 3 : 0, heat: bad ? 105 : 5, since: '2000-01-01', quartersDown: bad ? 3 : 0, leaderId: me.id, reasons: [] } };
        const challenger = partyRoomOf(s, 'LIB').filter((p) => !p.isPlayer).sort((a, b) => b.quality - a.quality)[0];
        aiChallengeInMyParty(s, new Rng(100 + i), 'LIB', challenger);
        const ask = s.inbox.find((m) => m.eventId === 'withdrawSpill' && !m.resolved);
        if (ask) resolveChallenge(s, ask.id, 'fight');
        const lost = s.leaders.LIB !== me.id;
        if (bad && lost) rolled++;
        if (!bad && !lost) safe++;
      }
    }
    expect(rolled).toBeGreaterThan(0);
    expect(safe).toBeGreaterThan(6);
  });
});
