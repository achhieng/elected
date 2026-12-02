import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { SEATS } from '../model';
import { applyJurisdiction } from '../jurisdiction';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { finishByElection } from '../byelection';
import { partyList, myListPlace } from '../partyList';
import { houseMembers } from '../legislation';

const cfg = (over: Partial<CreatorConfig> = {}): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'New Zealander', religion: 'No religion', sexuality: 'Heterosexual',
  state: 'NI', seatId: 'nelson', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'campaign', jurisdiction: 'nz', seed: 'lists' },
  ...over,
});

describe('Party lists, the Speaker and coalitions (New Zealand)', () => {
  afterAll(() => applyJurisdiction('federal'));

  it('starts with a Speaker, a coalition agreement, ranked lists and Te Pāti Māori only in the Māori electorates', () => {
    applyJurisdiction('nz');
    const s = newGame(cfg({ settings: { ...cfg().settings, start: 'jan2025' } }));
    const sp = s.people[s.speakerId!];
    expect(sp?.office).toBe('Speaker of the House');
    expect(sp.party).toBe('LIB');
    expect(houseMembers(s).some((x) => x.seat.memberId === sp.id)).toBe(false);
    expect(s.government.agreement?.map((a) => a.party)).toEqual(['ACTNZ', 'ONP']);
    for (const a of s.government.agreement!) expect(a.ministers).toBeGreaterThan(0);
    const lab = partyList(s, 'ALP');
    expect(lab[0].id).toBe(s.leaders.ALP);
    expect(lab.length).toBeGreaterThan(20);
    for (const d of SEATS.filter((x) => !x.list && !x.maori)) expect(s.seats[d.id].candidates.TPM, d.id).toBeUndefined();
  });

  it('a list-only candidate is ranked, lobbies, and comes in on the list', () => {
    applyJurisdiction('nz');
    const s = newGame(cfg({ listOnly: true, seed: undefined } as Partial<CreatorConfig>));
    const me = s.people[s.player.personId];
    expect(s.seats.nelson.candidates.ALP).not.toBe(me.id);
    const before = myListPlace(s);
    expect(before).toBeDefined();
    // a lot of lobbying lifts the player near the top
    s.player.listBoost = 40;
    const after = myListPlace(s)!;
    expect(after.place).toBeLessThan(before!.place);
    let guard = 0;
    while ((s.phase === 'term' || s.phase === 'campaign' || s.phase === 'byElectionNight') && guard++ < 80) {
      if (s.phase === 'byElectionNight') finishByElection(s);
      for (const m of s.inbox) m.acked = true;
      delete (s as { debate?: unknown }).debate;
      nextWeek(s);
    }
    expect(s.partyLists).toBeDefined();
    advanceNight(s, s.night!, 1560);
    finishElection(s);
    if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
    expect(s.lastResult?.personal).toMatch(/list MP/);
    expect(me.seatId?.startsWith('list-')).toBe(true);
    expect(s.partyLists).toBeUndefined();
    const sp = s.people[s.speakerId!];
    expect(sp?.office).toBe('Speaker of the House');
  });
});
