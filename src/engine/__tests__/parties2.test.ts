import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { withRng } from '../helpers';
import { SEATS, flowFor } from '../model';
import { eligibleSeats, mergeParty, suggestMergedName } from '../realign';
import { ACTIONS } from '../actions';
import { conferenceWeekly, runConference } from '../conferences';

const cfg = (party: string, seatId: string, state: string): CreatorConfig => ({
  first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])) as CreatorConfig['skills'], party, faction: 'unaligned', role: 'backbencher', beliefs: [{ id: 'socialDemocracy', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed: 'p2' },
} as CreatorConfig);

const order = (s: ReturnType<typeof newGame>, from: string, to: string[]) => {
  const f = flowFor(s);
  return [...to].sort((a, b) => f(from, b) - f(from, a));
};

describe('preferences, the Coalition Agreement, mergers and conferences', () => {
  it('right-wing minor parties preference each other, then One Nation and the Coalition, before Labor and the Greens', () => {
    const s = newGame(cfg('ALP', 'aston', 'VIC'));
    for (const from of ['TOP', 'FF', 'ACP', 'PF']) {
      const o = order(s, from, ['ALP', 'GRN', 'LIB', 'ONP', 'FF', 'TOP', 'ACP', 'PF'].filter((x) => x !== from));
      expect(o.indexOf('LIB'), from).toBeLessThan(o.indexOf('ALP'));
      expect(o.indexOf('ALP'), from).toBeLessThan(o.indexOf('GRN'));
      expect(o.indexOf('ONP'), from).toBeLessThan(o.indexOf('LIB'));
      expect(Math.min(...['FF', 'TOP', 'ACP', 'PF'].filter((x) => x !== from).map((x) => o.indexOf(x))), from).toBe(0);
    }
    for (const from of ['SOC', 'AJP', 'LCA']) {
      const o = order(s, from, ['ALP', 'GRN', 'LIB', 'ONP', 'SOC', 'AJP', 'LCA'].filter((x) => x !== from));
      expect(o.indexOf('GRN'), from).toBeLessThan(o.indexOf('ALP'));
      expect(o.indexOf('ALP'), from).toBeLessThan(o.indexOf('LIB'));
      expect(o.indexOf('LIB'), from).toBeLessThan(o.indexOf('ONP'));
    }
    const g = order(s, 'GRN', ['ALP', 'SOC', 'LIB', 'ONP']);
    expect(g[0]).toBe('SOC');
    expect(g[1]).toBe('ALP');
  });
  it('the Nationals run only in rural and provincial seats without a sitting Liberal; Coalition parties cannot go national', () => {
    const s = newGame(cfg('NAT', SEATS.find((d) => d.state === 'NSW' && d.cls === 'rural')!.id, 'NSW'));
    const seats = eligibleSeats(s, 'NAT');
    expect(seats.length).toBeGreaterThan(5);
    for (const d of seats) {
      expect(['rural', 'provincial']).toContain(d.cls);
      expect(['QLD', 'NT']).not.toContain(d.state);
      expect(['LIB', 'LNP', 'CLP']).not.toContain(s.seats[d.id].holder);
    }
    s.leaders.NAT = s.player.personId;
    const gn = ACTIONS.find((a) => a.id === 'goNational')!;
    expect(gn.unavailable(s)).toMatch(/Coalition/);
    s.player.personId && (s.people[s.player.personId].party = 'LNP');
    s.leaders.LIB = s.player.personId;
    expect(eligibleSeats(s, 'LNP').every((d) => d.state === 'QLD')).toBe(true);
  });
  it('a merger can relaunch the party under a new name', () => {
    const s = newGame(cfg('ALP', 'aston', 'VIC'));
    const [n, sh] = suggestMergedName(s, 'FF', 'ACP');
    expect(n.length).toBeGreaterThan(5);
    mergeParty(s, 'FF', 'ACP', [n, sh]);
    expect(s.parties.ACP.name).toBe(n);
    expect(s.parties.FF.mergedInto).toBe('ACP');
  });
  it('holds the ALP National Conference in 2026 and lets the player attend', () => {
    const s = newGame(cfg('ALP', 'aston', 'VIC'));
    s.date = '2026-08-03';
    withRng(s, (rng) => conferenceWeekly(s, rng));
    expect(s.conference?.name).toBe('ALP National Conference');
    const before = s.player.stats.recognition;
    withRng(s, (rng) => runConference(s, rng, ['speech', 'media'], 'housing'));
    expect(s.conference!.results!.length).toBe(2);
    expect(s.player.stats.recognition).toBeGreaterThan(before - 1);
    s.conference = undefined;
    s.date = '2027-08-02';
    withRng(s, (rng) => conferenceWeekly(s, rng));
    expect(s.conference).toBeUndefined();
  });
});
