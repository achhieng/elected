import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig, addDays } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar, generatePerson } from '../people';
import { Rng } from '../rng';
import { SEAT_BY_ID } from '../model';
import { primaryWeekly, nightFor, countRace, racePoll, campaignFor, nominate, playerBallotRaces, castBallot, resultLine, type PrimaryRace } from '../primaries';

const cfg = (role: string, seed = 'prim') => ({ first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'left', role, beliefs: [{ id: 'socialDemocracy', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed } } as unknown as CreatorConfig);

/** A game moved on to December before an election year. */
function electionYear(role = 'backbencher') {
  const s = newGame(cfg(role));
  s.date = '2027-11-29';
  s.electionDate = '2028-05-13';
  s.writsIssued = false;
  return s;
}
const run = (s: ReturnType<typeof newGame>, weeks: number, rng = new Rng(3)) => {
  for (let i = 0; i < weeks; i++) {
    s.date = addDays(s.date, 7);
    s.week++;
    primaryWeekly(s, rng);
  }
};

describe('pre-selection night', () => {
  it('falls on the last Saturday of January', () => {
    expect(nightFor(2028, '2028-05-13')).toBe('2028-01-29');
    expect(new Date(nightFor(2027, '2027-11-01') + 'T00:00:00Z').getUTCDay()).toBe(6);
  });

  it('opens nominations in December with a notice, a final call after Christmas, and counts on the night', () => {
    const s = electionYear();
    run(s, 1);
    expect(s.primary).toBeTruthy();
    expect(s.inbox.some((m) => /Nominations Open/.test(m.title) && m.data?.primaryNotice)).toBe(true);
    run(s, 3);
    expect(s.inbox.some((m) => /Final Call/.test(m.title))).toBe(true);
    const pr = s.primary!;
    expect(pr.date).toBe('2028-01-29');
    // every party with branches, never independents
    expect(pr.races.some((r) => r.party === 'IND')).toBe(false);
    for (const p of ['ALP', 'LIB', 'GRN']) expect(pr.races.some((r) => r.party === p)).toBe(true);
    // some contested, many unopposed; senate ticket ballots too
    const seat = pr.races.filter((r) => r.kind === 'seat');
    const contested = seat.filter((r) => r.cands.length > 1);
    expect(contested.length).toBeGreaterThan(40);
    expect(seat.length - contested.length).toBeGreaterThan(200);
    expect(pr.races.some((r) => r.kind === 'upper')).toBe(true);
    // branch members across the parties: about a tenth of an electorate on average
    const bySeat: Record<string, number> = {};
    for (const r of seat) bySeat[r.seatId!] = (bySeat[r.seatId!] ?? 0) + r.members;
    const ratios = Object.entries(bySeat).map(([id, n]) => n / SEAT_BY_ID[id].enrolment);
    const avg = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    expect(avg).toBeGreaterThan(0.06);
    expect(avg).toBeLessThan(0.14);
    // the ballot papers arrive the week before
    run(s, 4);
    expect(s.inbox.some((m) => m.eventId === 'primaryBallot')).toBe(true);
    run(s, 1);
    expect(s.primary).toBeUndefined();
    const done = s.primaryArchive![s.primaryArchive!.length - 1];
    expect(done.done).toBe(true);
    for (const r of done.races.filter((x: PrimaryRace) => x.kind === 'seat')) {
      const w = r.order![0];
      expect(s.seats[r.seatId!].candidates[r.party]).toBe(w);
    }
    expect(s.primaryWatch).toBe(done.id);
  });

  it('counts preferentially, with votes flowing within factions', () => {
    const s = electionYear();
    const r: PrimaryRace = {
      id: 'x', kind: 'seat', seatId: 'aston', name: 'Aston', state: 'VIC', party: 'ALP', places: 1, members: 3000,
      cands: [
        { id: 'a', name: 'A', faction: 'left', g: 'Female', born: 1980, her: 'Anglo-Australian', sup: 50 },
        { id: 'b', name: 'B', faction: 'right', g: 'Male', born: 1980, her: 'Anglo-Australian', sup: 46 },
        { id: 'c', name: 'C', faction: 'left', g: 'Male', born: 1980, her: 'Anglo-Australian', sup: 30 },
      ],
    };
    countRace(s, new Rng(4), r);
    expect(r.rounds!.length).toBeGreaterThan(1);
    const last = r.rounds![r.rounds!.length - 1];
    const first = r.rounds![0];
    // C's (Left) votes mostly go to A (Left)
    expect(last.a - first.a).toBeGreaterThan(last.b - first.b);
    expect(r.order![0]).toBe('a');
    expect(resultLine(s, r)).toMatch(/A has defeated B and C to be the Labor candidate for Aston/);
    // every ballot is accounted for
    const sum = Object.values(last).reduce((x: number, y: number) => x + y, 0) + r.exhausted![r.exhausted!.length - 1];
    expect(sum).toBe(r.turnout);
  });

  it('fills a Senate ticket by quota from a field of up to fifteen, in order of election', () => {
    const s = electionYear();
    run(s, 1);
    const ups = s.primary!.races.filter((r) => r.kind === 'upper');
    expect(ups.length).toBeGreaterThan(8);
    expect(Math.max(...ups.map((r) => r.cands.length))).toBeLessThanOrEqual(15);
    expect(Math.max(...ups.map((r) => r.places))).toBeLessThanOrEqual(6);
    const big = ups.find((r) => r.cands.length > r.places + 2)!;
    expect(big).toBeTruthy();
    countRace(s, new Rng(8), big);
    expect(big.quota).toBe(Math.floor(big.turnout! / (big.places + 1)) + 1);
    expect(new Set(big.order!.slice(0, big.places)).size).toBe(big.places);
  });

  it('lets the player nominate a protégé, campaign for them and cast a ranked ballot', () => {
    const s = electionYear('member');
    run(s, 2);
    const pr = s.primary!;
    const pro = Object.values(s.people).find((p) => p.party === 'ALP' && p.kind === 'candidate' && !p.seatId)!;
    s.proteges = [pro.id];
    const out = nominate(s, new Rng(2), 'aston', pro.id);
    expect(out).toMatch(/nominated in Aston/);
    const race = pr.races.find((r) => r.seatId === 'aston' && r.party === 'ALP')!;
    const before = racePoll(s, race, true)[pro.id];
    expect(campaignFor(s, new Rng(5), race.id, pro.id, 'canvass')).toMatch(/Branch polling/);
    expect(racePoll(s, race, true)[pro.id]).toBeGreaterThan(before);
    const mine = playerBallotRaces(s);
    if (mine.length) {
      castBallot(s, mine[0].id, mine[0].cands.map((c) => c.id));
      expect(pr.ballots![mine[0].id]).toHaveLength(mine[0].cands.length);
    }
  });
});

describe('New Zealand', () => {
  it('holds electorate ballots and a members’ list ballot that orders the list', async () => {
    const { applyJurisdiction } = await import('../jurisdiction');
    const { registerSystems } = await import('../electoral');
    const { partyList } = await import('../partyList');
    registerSystems(null);
    applyJurisdiction('nz');
    try {
      const c = cfg('backbencher', 'nzp') as unknown as Record<string, unknown>;
      const s = newGame({ ...c, heritage: 'New Zealander', state: 'NI', seatId: 'nelson', party: 'ALP', faction: '', settings: { ...(c.settings as object), jurisdiction: 'nz' } } as unknown as CreatorConfig);
      s.date = '2025-11-24';
      s.electionDate = '2026-11-07';
      run(s, 12);
      const done = s.primaryArchive![s.primaryArchive!.length - 1];
      expect(done.races.some((r: PrimaryRace) => r.kind === 'list')).toBe(true);
      expect(done.races.some((r: PrimaryRace) => r.kind === 'upper')).toBe(false);
      const lr = done.races.find((r: PrimaryRace) => r.kind === 'list' && r.party === 'ALP')!;
      // the members' ranking sets the order of the backbench places it covers
      const ranked = partyList(s, 'ALP').filter((e) => /Members' ballot/.test(e.note)).map((e) => e.id);
      expect(ranked.length).toBeGreaterThan(0);
      const want = lr.order!.slice(0, lr.places).filter((id) => ranked.includes(id));
      expect(ranked).toEqual(want);
    } finally {
      applyJurisdiction('federal');
    }
  });
});

describe('confirmed nominees', () => {
  it('a protégé put up for a seat long before nominations joins the field the day they open', () => {
    const s = newGame(cfg('member', 'queue'));
    s.date = '2026-03-02';
    s.electionDate = '2028-05-13';
    const pro = generatePerson(s, new Rng(5), { party: 'ALP', kind: 'candidate', state: 'VIC', year: 2026 });
    s.proteges = [pro.id];
    expect(nominate(s, new Rng(1), 'aston', pro.id)).toMatch(/confirmed as a nominee for Aston/);
    expect(s.primaryQueue).toHaveLength(1);
    s.date = '2027-11-29';
    run(s, 1);
    const r = s.primary!.races.find((x) => x.seatId === 'aston' && x.party === 'ALP')!;
    expect(r.cands.some((c) => c.id === pro.id)).toBe(true);
    expect(s.primaryQueue).toHaveLength(0);
  });
});
