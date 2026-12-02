import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { SEATS, MAJORITY, projectAll, nationalTpp } from '../model';
import { applyJurisdiction } from '../jurisdiction';
import { JUR } from '../jur';
import { allocate, sainteLague, partyVoteOf } from '../mmp';
import { GEO } from '../../data/geo';
import { advanceNight, nightPartyVote } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { finishByElection } from '../byelection';

const cfg = (seatId = 'wellington-central', party = 'ALP', over: Partial<CreatorConfig> = {}): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'New Zealander', religion: 'No religion', sexuality: 'Heterosexual',
  state: 'NI', seatId, avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party, faction: party === 'ALP' ? 'left' : '', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'nz', seed: 'nz-seed' },
  ...over,
});
const tally = (o: Record<string, { winner: string }>) => {
  const c: Record<string, number> = {};
  for (const x of Object.values(o)) c[x.winner] = (c[x.winner] ?? 0) + 1;
  return c;
};

describe('New Zealand (MMP)', () => {
  afterAll(() => applyJurisdiction('federal'));

  it('Sainte-Laguë reproduces the 2023 seat share-out, with Te Pāti Māori’s overhang', () => {
    const pv = { LIB: 38.06, ALP: 26.91, GRN: 11.6, ACTNZ: 8.64, ONP: 6.08, TPM: 3.08, TOPNZ: 2.22, NZL: 1.2 };
    const won = { LIB: 44, ALP: 17, GRN: 3, ACTNZ: 2, TPM: 6 };
    const a = allocate(pv, won);
    expect(a.qualified.sort()).toEqual(['ACTNZ', 'ALP', 'GRN', 'LIB', 'ONP', 'TPM']);
    expect(a.total).toMatchObject({ LIB: 48, ALP: 34, GRN: 15, ACTNZ: 11, ONP: 8, TPM: 6 });
    expect(a.overhang).toBe(2);
    expect(a.house).toBe(122);
    expect(sainteLague({ A: 53, B: 24, C: 23 }, 7)).toEqual({ A: 3, B: 2, C: 2 });
  });

  it('starts from the 54th Parliament: 123 members, a National-led government, the full map', () => {
    applyJurisdiction('nz');
    const s = newGame(cfg());
    expect(JUR.mmp).toBe(true);
    expect(SEATS.length).toBe(123);
    expect(MAJORITY).toBe(62);
    const c: Record<string, number> = {};
    for (const d of SEATS) c[s.seats[d.id].holder] = (c[s.seats[d.id].holder] ?? 0) + 1;
    expect(c).toMatchObject({ LIB: 49, ALP: 34, GRN: 15, ACTNZ: 11, ONP: 8, TPM: 6 });
    expect(s.government.bloc).toBe('coalition');
    expect(s.people[s.government.pmId].party).toBe('LIB');
    expect(Object.keys(s.parties)).toContain('TPM');
    expect(Object.keys(s.parties)).not.toContain('NAT');
    // every electorate is on the map, with insets for the cities and the Māori electorates
    for (const d of SEATS.filter((x) => !x.list)) expect(GEO.seats[d.id], d.id).toBeDefined();
    expect(GEO.panels.map((p) => p.id)).toEqual(expect.arrayContaining(['auckland', 'wellington', 'christchurch', 'maori']));
    // the electorates fall as they did, first past the post
    const proj = projectAll(s);
    const ele = Object.fromEntries(Object.entries(proj).filter(([id]) => !id.startsWith('list-')));
    expect(Object.keys(ele).length).toBe(72);
    expect(proj.epsom.winner).toBe('ACTNZ');
    expect(proj.waiariki.winner).toBe('TPM');
    expect(proj['wellington-central'].winner).toBe('GRN');
    // the House the party vote gives
    const t = tally(proj);
    expect(Object.values(t).reduce((a, b) => a + b, 0)).toBe(123);
    expect(t.LIB).toBeGreaterThan(t.ALP);
    expect(nationalTpp(s.national.primary)).toBeGreaterThan(40);
    expect(nationalTpp(s.national.primary)).toBeLessThan(50);
    expect(partyVoteOf(s.national.primary).ACTNZ).toBeGreaterThan(6);
  });

  it('runs week to week with the party vote polled', () => {
    applyJurisdiction('nz');
    const s = newGame(cfg('rongotai', 'GRN', { faction: '' }));
    for (let i = 0; i < 6; i++) {
      for (const m of s.inbox) m.acked = true;
      nextWeek(s);
    }
    expect(s.polls.length).toBeGreaterThan(0);
    expect((s.polls[0].primary as Record<string, number>).ACTNZ).toBeGreaterThan(0);
    expect((s.polls[0].primary as Record<string, number>).TPM).toBeGreaterThan(0);
    expect(s.others ?? {}).toEqual({});
    expect(s.electionDate).toBe('2026-11-07');
  });

  it('holds a general election: electorates first past the post, lists from the party vote', () => {
    applyJurisdiction('nz');
    const s = newGame(cfg('nelson', 'ALP', { settings: { ...cfg().settings, start: 'campaign', seed: 'nz-elect' } }));
    let guard = 0;
    while ((s.phase === 'term' || s.phase === 'campaign' || s.phase === 'byElectionNight') && guard++ < 80) {
      if (s.phase === 'byElectionNight') finishByElection(s);
      for (const m of s.inbox) m.acked = true;
      delete (s as { debate?: unknown }).debate;
      nextWeek(s);
    }
    expect(s.phase).toBe('electionNight');
    expect(s.night!.mmp).toBeDefined();
    expect(Object.keys(s.night!.seats).length).toBe(72);
    advanceNight(s, s.night!, 1440);
    const pv = nightPartyVote(s.night!);
    expect(pv.counted).toBeGreaterThan(90);
    advanceNight(s, s.night!, 1560);
    finishElection(s);
    if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
    const e = s.elections[s.elections.length - 1];
    // eslint-disable-next-line no-console
    console.log('NZ result', JSON.stringify(e.partySeats), 'overhang', e.mmp?.overhang, 'party vote', JSON.stringify(Object.fromEntries(Object.entries(e.primary).map(([k, v]) => [k, Math.round(v * 10) / 10]))), 'gov', s.government.bloc, s.government.type);
    expect(e.mmp).toBeDefined();
    const house = Object.values(e.partySeats).reduce((a, b) => a + b, 0);
    expect(house).toBeGreaterThanOrEqual(120);
    expect(house).toBe(120 + e.mmp!.overhang);
    expect(SEATS.length).toBe(house);
    expect(MAJORITY).toBe(Math.floor(house / 2) + 1);
    // every list place has a member of the party it belongs to
    for (const d of SEATS.filter((x) => x.list)) {
      const st = s.seats[d.id];
      expect(s.people[st.memberId]?.party, d.id).toBe(st.holder);
    }
    expect(Number.isFinite(e.tpp)).toBe(true);
    expect(s.electionDate > e.date).toBe(true);
    // the next week runs on the new House
    for (const m of s.inbox) m.acked = true;
    s.phase = 'term';
    nextWeek(s);
    expect(Object.values(s.national.primary).every((v) => Number.isFinite(v))).toBe(true);
  });
});
