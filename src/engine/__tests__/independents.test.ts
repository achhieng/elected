import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { loseWhip } from '../lifeEvents';
import { modelPrimaries } from '../model';
import { installLeader } from '../leadership';
import { ensurePartyOrg } from '../party';
import { keepInBounds, popularityLevels } from '../helpers';
import { performAction } from '../actions';
import { callByElection, startByElectionNight } from '../byelection';

const cfg = (): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state: 'NSW', seatId: 'grayndler', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'federal', seed: 'ind-seed' },
});

describe('independents, convenors and popularity', () => {
  it('an MP who loses the whip keeps a personal vote out of their old party, bigger for a stronger figure', () => {
    applyJurisdiction('federal');
    const s = newGame(cfg());
    const seatId = Object.keys(s.seats).find((id) => s.seats[id].holder === 'LIB' && s.people[s.seats[id].memberId] && !s.people[s.seats[id].memberId].isPlayer)!;
    const before = modelPrimaries(s, seatId);
    const p = s.people[s.seats[seatId].memberId];
    p.quality = 8;
    loseWhip(s, new Rng(2), p, 'a row with the leader');
    s.seats[seatId].candidates.IND = p.id;
    const strong = modelPrimaries(s, seatId);
    expect(p.formerParty).toBe('LIB');
    expect(strong.IND).toBeGreaterThan(8);
    expect(strong.LIB ?? 0).toBeLessThan(before.LIB);
    p.quality = 2;
    const weak = modelPrimaries(s, seatId);
    expect(weak.IND).toBeLessThan(strong.IND);
  });

  it('a new leader stops being a faction convenor; someone else takes it on', () => {
    applyJurisdiction('federal');
    const s = newGame(cfg());
    new Rng(4);
    ensurePartyOrg(s, new Rng(4));
    const org = s.partyOrg!.ALP;
    const [facId, conv] = Object.entries(org.factionLeaders)[0];
    installLeader(s, 'ALP', s.people[conv], 'in a test');
    expect(org.factionLeaders[facId]).not.toBe(conv);
    expect(Object.values(org.factionLeaders)).not.toContain(conv);
  });

  it('popularity never goes above 100, and there are three levels', () => {
    applyJurisdiction('federal');
    const s = newGame(cfg());
    s.player.stats.popularity = 99;
    s.player.stats.localPopularity = 99;
    for (let i = 0; i < 4; i++) performAction(s, 'bbq');
    keepInBounds(s);
    const lv = popularityLevels(s);
    expect(s.player.stats.localPopularity).toBeLessThanOrEqual(100);
    for (const v of [lv.electorate, lv.state, lv.national]) expect(v).toBeLessThanOrEqual(100);
  });

  it('a by-election night knows why the seat fell vacant, and it is on the member\'s record', () => {
    applyJurisdiction('federal');
    const s = newGame(cfg());
    s.date = '2025-08-04';
    s.electionDate = '2028-05-20';
    s.writsIssued = false;
    const seatId = Object.keys(s.seats).find((id) => s.seats[id].holder === 'ALP' && s.people[s.seats[id].memberId] && !s.people[s.seats[id].memberId].isPlayer)!;
    const m = s.people[s.seats[seatId].memberId];
    callByElection(s, new Rng(5), seatId, `${m.first} ${m.last} has resigned to take a job in the private sector.`);
    startByElectionNight(s, [seatId]);
    expect(s.night!.causes![seatId]).toMatch(/resigned/);
    expect(m.history.some((h) => /resigned to take a job/.test(h.text))).toBe(true);
  });
});
