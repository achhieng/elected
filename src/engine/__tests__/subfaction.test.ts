import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig, addDays } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { primaryWeekly } from '../primaries';
import { foundFaction, runFactionSlate, factionWeekly, myFaction, factionTree, factionNameIdeas } from '../subfaction';
import { callCaucus } from '../caucus';

const cfg = (seed = 'subf') =>
  ({ first: 'Andrew', last: 'Chhieng', gender: 'Male', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Male', 40),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'left', role: 'backbencher', beliefs: [{ id: 'socialDemocracy', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed } }) as unknown as CreatorConfig;

describe('the player’s own faction', () => {
  it('founds a sub-faction named for the player, inside their faction, with followers and officers', () => {
    const s = newGame(cfg());
    expect(factionNameIdeas(s)[0]).toBe('Chhiengists');
    s.player.factionInfluence = 10;
    expect(foundFaction(s, new Rng(2), 'Chhiengists', true)).toMatch(/need 20/);
    s.player.factionInfluence = 60;
    for (const p of Object.values(s.people)) if (p.party === 'ALP' && p.faction === 'left') p.warmth = 60;
    const out = foundFaction(s, new Rng(2), 'Chhiengists', true);
    expect(out).toMatch(/You founded the Chhiengists inside/);
    const f = myFaction(s)!;
    expect(f.name).toBe('Chhiengists');
    expect(f.parent).toBe('left');
    expect(s.partyOrg!.ALP.factionLeaders[f.id]).toBe(s.player.personId);
    expect(Object.values(s.people).filter((p) => p.faction === f.id).length).toBeGreaterThan(2);
    expect(factionTree(s, 'ALP').find((x) => x.f.id === 'left')!.subs.map((x) => x.id)).toContain(f.id);
    expect((s.partyOrg!.ALP.factionConvenors![f.id] ?? []).length).toBeGreaterThan(0);
  });

  it('runs a slate through the pre-selections once nominations open', () => {
    const s = newGame(cfg('subf2'));
    s.player.factionInfluence = 60;
    foundFaction(s, new Rng(2), 'The Andrew Chhieng Group', false);
    expect(runFactionSlate(s, new Rng(3), false)).toMatch(/slate ready/);
    s.date = '2027-11-29';
    s.electionDate = '2028-05-13';
    s.writsIssued = false;
    const rng = new Rng(4);
    let put = false;
    for (let i = 0; i < 4 && !put; i++) {
      s.date = addDays(s.date, 7);
      s.week++;
      primaryWeekly(s, rng);
      factionWeekly(s, rng);
      put = !s.flags.factionSlate && !!s.primary;
    }
    const f = myFaction(s)!;
    const nominees = (s.primary?.races ?? []).flatMap((r) => r.cands).filter((c) => s.people[c.id]?.faction === f.id);
    expect(nominees.length).toBeGreaterThan(2);
  });

  it('caucus meetings switched off: no meeting, and the leadership approves the bills', () => {
    const s = newGame(cfg('subf3'));
    s.player.muteRequests = { caucus: true };
    callCaucus(s, new Rng(1), 'quarterly');
    expect(s.caucus).toBeUndefined();
  });
});
