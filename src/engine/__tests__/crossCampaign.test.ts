import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek as tickWeek } from '../tick';
import { finishByElection } from '../byelection';
// a by-election can land in the run: finish it and carry on
const nextWeek = (s: GameState) => {
  if (s.phase === 'byElectionNight') finishByElection(s);
  tickWeek(s);
};
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { ensureOthers } from '../switch';
import { crossCampaignChoices, playerCrossCampaign, overlapSeats, crossCampaignLabel } from '../crossCampaign';
import type { GameState } from '../types';

const cfg = (): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state: 'QLD', seatId: 'cooper', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'year', jurisdiction: 'qld', seed: 'xc-seed' },
});

describe('campaigning across parliaments', () => {
  afterAll(() => applyJurisdiction('federal'));

  it('overlaps only federal and state seats in the same state', () => {
    expect(overlapSeats('qld', 'federal').every((r) => r.state === 'QLD')).toBe(true);
    expect(overlapSeats('qld', 'federal').length).toBe(30);
    expect(overlapSeats('nsw', 'vic').length).toBe(0);
    expect(overlapSeats('federal', 'qld', 'NSW').length).toBe(0);
    expect(overlapSeats('federal', 'qld', 'QLD').length).toBe(93);
  });

  it('Queensland politicians campaign in the 2028 federal election, and so can the player', () => {
    applyJurisdiction('qld');
    const s = newGame(cfg()) as GameState;
    ensureOthers(s);
    const fed = () => s.others!.federal!;
    let guard = 0;
    while (!(fed().phase === 'campaign' && fed().writsIssued) && guard++ < 40) nextWeek(s);
    expect(fed().writsIssued).toBe(true);
    nextWeek(s);
    nextWeek(s);
    // Queensland leaders went out for their federal colleagues
    expect(Object.keys(fed().flags).some((k) => k.startsWith('xc-qld-'))).toBe(true);
    expect(crossCampaignChoices(s).map((c) => c.jur)).toEqual(['federal']);
    expect(crossCampaignLabel(s)).toBe('\u2060Campaign For Federal Election');
    const before = JSON.stringify(Object.values(fed().seats).map((x) => x.campaign.ALP ?? 0));
    const text = playerCrossCampaign(s, new Rng(3));
    expect(text).toMatch(/federal election/);
    expect(JSON.stringify(Object.values(fed().seats).map((x) => x.campaign.ALP ?? 0))).not.toBe(before);
  });
});
