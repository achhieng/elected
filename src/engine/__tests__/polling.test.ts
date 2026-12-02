import { finishByElection } from '../byelection';
import { advanceNight } from '../night';
import { describe, it, expect, afterAll } from 'vitest';
import { newGame, START_DATES, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { ensureOthers } from '../switch';
import { preferredLeader } from '../polls';
import { ACTIONS } from '../actions';
import { quarterTick } from '../quarterly';

const cfg = (jur: 'federal' | 'nsw', start: 'term' | 'year' | 'campaign'): CreatorConfig => ({
  first: 'Pat', last: 'Poll', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state: 'NSW', seatId: 'parramatta', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start, jurisdiction: jur, seed: 'pl' },
});

describe('polling', () => {
  afterAll(() => applyJurisdiction('federal'));

  it('preferred leader favours the more approved leader, with an incumbent edge', () => {
    const even = preferredLeader(45, 45);
    expect(even.pm).toBeGreaterThan(even.opp);
    expect(even.pm + even.opp + even.undecided).toBeCloseTo(100, 0);
    const behind = preferredLeader(35, 50);
    expect(behind.opp).toBeGreaterThan(behind.pm);
  });

  it('a campaign start keeps the election only weeks away', () => {
    applyJurisdiction('federal');
    const s = newGame(cfg('federal', 'campaign'));
    expect(s.date).toBe(START_DATES.campaign);
    expect(s.electionDate).toBe('2028-05-20');
  });

  it('quarterly reports carry the other parliament, and seat polls are kept', () => {
    applyJurisdiction('nsw');
    const s = newGame(cfg('nsw', 'term'));
    ensureOthers(s);
    ACTIONS.find((a) => a.id === 'seatPoll')!.run(s, new Rng(3), { seat: 'parramatta' });
    expect(s.player.commissioned?.[0]).toMatchObject({ jur: 'nsw', kind: 'seat', seatId: 'parramatta' });
    let guard = 0;
    while (!s.quarterly && guard++ < 16) {
      const prev = s.date;
      // a by-election can fall in the quarter: count it and carry on
      if (s.phase === 'byElectionNight') {
        advanceNight(s, s.night!, 9000);
        finishByElection(s);
        s.phase = 'term';
      }
      nextWeek(s);
      if (!s.quarterly) quarterTick(s, prev);
    }
    expect(s.quarterly?.others?.find((o) => o.jur === 'federal')?.approval.pmId).toBe(s.others!.federal!.government.pmId);
    expect(s.quarterly?.others?.some((o) => o.jur === 'vic')).toBe(true);
    expect(s.trend[s.trend.length - 1].oppApproval).toBeDefined();
  });
});
