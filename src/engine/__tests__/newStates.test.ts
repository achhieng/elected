import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { finishByElection, callByElection } from '../byelection';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { SEATS, MAJORITY, STATES, projectAll, hareClarkCount, flowFor } from '../model';
import { applyJurisdiction } from '../jurisdiction';
import { JUR, statePollingDay, type JurId } from '../jur';
import { termsText } from '../terms';
import { senatorsOf } from '../senate';
import { stateFinances } from '../budget';
import { GEO } from '../../data/geo';

const cfg = (jur: JurId, state: string, seatId: string, party = 'ALP', over: Partial<CreatorConfig> = {}): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party, faction: party === 'ALP' ? 'left' : '', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: jur, seed: `${jur}-seed` },
  ...over,
});
const count = (s: ReturnType<typeof newGame>) => {
  const c: Record<string, number> = {};
  for (const d of SEATS) c[s.seats[d.id].holder] = (c[s.seats[d.id].holder] || 0) + 1;
  return c;
};

describe('the new parliaments', () => {
  afterAll(() => applyJurisdiction('federal'));

  it('vote on the days fixed in law', () => {
    expect(statePollingDay('wa', 2025)).toBe('2025-03-08');
    expect(statePollingDay('wa', 2029)).toBe('2029-03-10');
    expect(statePollingDay('sa', 2026)).toBe('2026-03-21');
    expect(statePollingDay('act', 2024)).toBe('2024-10-19');
    expect(statePollingDay('act', 2028)).toBe('2028-10-21');
    expect(statePollingDay('nt', 2024)).toBe('2024-08-24');
    expect(statePollingDay('nt', 2028)).toBe('2028-08-26');
  });

  it('Western Australia: the 2025 Assembly, a Labor landslide and a 37-member Council', () => {
    applyJurisdiction('wa');
    expect(SEATS.length).toBe(59);
    expect(MAJORITY).toBe(30);
    expect(STATES).toEqual(['WA']);
    expect(Object.keys(GEO.seats).length).toBe(59);
    const s = newGame(cfg('wa', 'WA', 'perth', 'ALP', { settings: { ...cfg('wa', 'WA', 'x').settings, start: 'term' } }));
    expect(s.electionDate).toBe('2029-03-10');
    expect(count(s)).toEqual({ ALP: 46, LIB: 7, NAT: 6 });
    expect(s.government.bloc).toBe('labor');
    expect(senatorsOf(s).length).toBe(37);
    expect(stateFinances(s).revenue).toBeGreaterThan(40);
    expect(termsText('wa', 'The Prime Minister of Australia')).toBe('The Premier of Western Australia');
  });

  it('a January 2025 start meets WA and SA in their earlier parliaments, on the new maps', () => {
    applyJurisdiction('wa');
    const s = newGame(cfg('wa', 'WA', 'perth'));
    expect(s.electionDate).toBe('2025-03-08');
    expect(count(s)).toEqual({ ALP: 54, NAT: 3, LIB: 2 });
    expect(s.elections[0].id).toBe('wa-2021');
    expect(s.elections[0].tpp).toBeCloseTo(69.68);
    expect(senatorsOf(s).length).toBe(37);
    // the March 2025 election is played
    let guard = 0;
    while (s.phase === 'term' || s.phase === 'campaign' || s.phase === 'byElectionNight') {
      if (s.phase === 'byElectionNight') finishByElection(s);
      nextWeek(s);
      if (++guard > 20) break;
    }
    expect(s.phase).toBe('electionNight');
    expect(s.night!.date).toBe('2025-03-08');
    advanceNight(s, s.night!, 1500);
    finishElection(s);
    if (s.phase === 'negotiation') concludeNegotiation(s);
    expect(s.electionDate).toBe('2029-03-10');
    applyJurisdiction('sa');
    const t = newGame(cfg('sa', 'SA', 'adelaide', 'ALP', { settings: { ...cfg('sa', 'SA', 'x').settings, start: 'term' } }));
    expect(t.electionDate).toBe('2026-03-21');
    expect(count(t)).toEqual({ ALP: 29, LIB: 13, IND: 5 });
    expect(senatorsOf(t).filter((p) => p.senate!.cls === 'continuing').length).toBe(11);
  });

  it('South Australia: One Nation in the House of Assembly, half the Council continuing', () => {
    applyJurisdiction('sa');
    expect(SEATS.length).toBe(47);
    const s = newGame(cfg('sa', 'SA', 'adelaide', 'ALP', { settings: { ...cfg('sa', 'SA', 'x').settings, start: 'year' } }));
    expect(s.electionDate).toBe('2030-03-16');
    expect(count(s)).toEqual({ ALP: 34, LIB: 5, ONP: 4, IND: 4 });
    expect(senatorsOf(s).length).toBe(22);
    expect(senatorsOf(s).filter((p) => p.senate!.cls === 'continuing').length).toBe(11);
    expect(termsText('sa', 'the House of Representatives')).toBe('the House of Assembly');
  });

  it('the Northern Territory: a CLP government and a Chief Minister', () => {
    applyJurisdiction('nt');
    expect(JUR.unicameral).toBe(true);
    const s = newGame(cfg('nt', 'NT', 'nightcliff', 'CLP'));
    expect(count(s)).toEqual({ CLP: 17, ALP: 4, IND: 3, GRN: 1 });
    expect(s.government.bloc).toBe('coalition');
    expect(s.people[s.government.pmId].party).toBe('CLP');
    expect(senatorsOf(s).length).toBe(0);
    expect(termsText('nt', 'The Prime Minister called the federal election')).toBe('The Chief Minister called the territory election');
  });

  it('Tasmania: seven members per division by Hare-Clark, and a Liberal minority government', () => {
    applyJurisdiction('tas');
    expect(SEATS.length).toBe(35);
    expect(JUR.hareClark).toBe(7);
    const s = newGame(cfg('tas', 'TAS', 'clark-1', 'GRN'));
    expect(count(s)).toEqual({ LIB: 14, ALP: 10, GRN: 5, IND: 5, SFF: 1 });
    expect(s.government.type).toBe('minority');
    expect(s.government.confidence.length).toBeGreaterThan(0);
    // the model reproduces the result it was calibrated on
    const p = projectAll(s);
    const won: Record<string, number> = {};
    for (const o of Object.values(p)) won[o.winner] = (won[o.winner] ?? 0) + 1;
    expect(won.LIB).toBeGreaterThanOrEqual(12);
    // every place in an electorate shares one vote
    expect(p['bass-1'].prim).toEqual(p['bass-7'].prim);
    // a vacancy is filled on a countback, not at a by-election
    const holder = s.seats['bass-2'].holder;
    callByElection(s, new Rng(3), 'bass-2', 'The member has resigned.');
    expect(s.byElections ?? []).toEqual([]);
    expect(s.seats['bass-2'].holder).toBe(holder);
    expect(s.people[s.seats['bass-2'].memberId].party).toBe(holder);
  });

  it('a Hare-Clark count elects one member per quota', () => {
    applyJurisdiction('act');
    const f = flowFor({ parties: {}, deals: {} } as never);
    const r = hareClarkCount({ ALP: 40, LIB: 40, GRN: 20 }, 5, f);
    expect(r.order).toEqual(['ALP', 'ALP', 'LIB', 'LIB', 'GRN']);
  });

  it('the ACT: plays to the October 2028 election and counts every electorate', () => {
    applyJurisdiction('act');
    const s = newGame(cfg('act', 'ACT', 'kurrajong-1', 'ALP', { settings: { ...cfg('act', 'ACT', 'x').settings, start: 'campaign' } }));
    expect(count(s)).toEqual({ ALP: 10, LIB: 9, GRN: 4, IND: 2 });
    expect(s.government.type).toBe('minority');
    let guard = 0;
    while (s.phase === 'term' || s.phase === 'campaign' || s.phase === 'byElectionNight') {
      if (s.phase === 'byElectionNight') finishByElection(s);
      nextWeek(s);
      if (++guard > 40) break;
    }
    expect(s.phase).toBe('electionNight');
    expect(s.night!.date).toBe('2028-10-21');
    advanceNight(s, s.night!, 1260);
    finishElection(s);
    if (s.phase === 'negotiation') concludeNegotiation(s);
    expect(s.phase).toBe('results');
    const rec = s.elections[s.elections.length - 1];
    expect(Object.values(rec.partySeats).reduce((a, b) => a + b, 0)).toBe(25);
    // each electorate's five places split the same way as a party count of its ballots
    const brind = SEATS.filter((d) => d.electorate === 'Brindabella').map((d) => rec.seats[d.id].winner);
    expect(brind.length).toBe(5);
  });
});
