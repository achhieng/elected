import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { SEATS, MAJORITY, STATES } from '../model';
import { applyJurisdiction } from '../jurisdiction';
import { JUR } from '../jur';
import { GEO } from '../../data/geo';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { finishByElection } from '../byelection';
import { senateCount, raceCount } from '../usa';
import { usPrimaryDay, usElectionDay, senateClassIn, US_STATES } from '../../data/us';
import { termsText } from '../terms';
import type { GameState } from '../types';

const cfg = (seatId = 'pa-7', party = 'ALP', over: Partial<CreatorConfig> = {}): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'Catholic', sexuality: 'Heterosexual',
  state: 'PA', seatId, avatar: randomAvatar(new Rng(1), 'Female', 44),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party, faction: party === 'ALP' ? 'mod' : 'cons', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'us', seed: 'us-seed' },
  ...over,
});
const houseCount = (s: GameState) => {
  const c: Record<string, number> = {};
  for (const d of SEATS) c[s.seats[d.id].holder] = (c[s.seats[d.id].holder] ?? 0) + 1;
  return c;
};
function runTo(s: GameState, phase: string, max = 200) {
  let guard = 0;
  while (s.phase !== phase && guard++ < max) {
    if (s.phase === 'byElectionNight') finishByElection(s);
    if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
    if ((s.phase as string) === 'results') s.phase = 'term';
    for (const m of s.inbox) m.acked = true;
    delete (s as { debate?: unknown }).debate;
    nextWeek(s);
  }
}

describe('the United States', () => {
  afterAll(() => applyJurisdiction('federal'));

  it('has the calendar right', () => {
    expect(usElectionDay(2026)).toBe('2026-11-03');
    expect(usElectionDay(2028)).toBe('2028-11-07');
    expect(usPrimaryDay('TX', 2026)).toBe('2026-03-03');
    expect(usPrimaryDay('CA', 2026)).toBe('2026-06-02');
    expect(senateClassIn(2026)).toBe(2);
    expect(senateClassIn(2028)).toBe(3);
    expect(senateClassIn(2030)).toBe(1);
    expect(US_STATES.reduce((a, s) => a + s.ev, 0) + 3).toBe(538);
  });

  it('starts in January 2025: 220 Republicans, 215 Democrats, a 53–47 Senate and a Republican President', () => {
    applyJurisdiction('us');
    const s = newGame(cfg());
    expect(JUR.presidential).toBe(true);
    expect(SEATS.length).toBe(435);
    expect(MAJORITY).toBe(218);
    expect(STATES.length).toBe(50);
    expect(houseCount(s)).toMatchObject({ LIB: 220, ALP: 215 });
    const sc = senateCount(s);
    expect(sc).toMatchObject({ LIB: 53, ALP: 45, IND: 2 });
    expect(Object.keys(s.us!.governors).length).toBe(50);
    expect(Object.values(s.us!.governors).filter((g) => g.party === 'LIB').length).toBe(27);
    const pres = s.people[s.government.pmId];
    expect(pres.party).toBe('LIB');
    expect(pres.seatId).toBeUndefined();
    expect(s.government.party).toBe('LIB');
    // the Cabinet sits outside Congress
    for (const m of s.government.ministry) if (!s.people[m.personId].isPlayer) expect(s.people[m.personId].seatId, m.role).toBeUndefined();
    for (const d of SEATS) expect(GEO.seats[d.id], d.id).toBeDefined();
    expect(Object.keys(GEO.states ?? {}).length).toBe(50);
    expect(s.parties.ALP.factions.map((f) => f.name)).toEqual(['Progressive Democrats', 'Democratic Socialists of America', 'Moderate Democrats', 'Conservative Democrats']);
    expect(s.parties.LIB.factions.map((f) => f.name)).toEqual(['National Populist Republicans', 'Conservative Republicans', 'Moderate Republicans']);
    expect(s.electionDate).toBe('2026-11-03');
  });

  it('holds the real 2025 special elections and each state’s primary on its own day', () => {
    applyJurisdiction('us');
    const s = newGame(cfg('ny-12', 'ALP', { settings: { ...cfg().settings, seed: 'us-spec' } }));
    let guard = 0;
    while (s.date < '2025-04-10' && guard++ < 30) {
      if (s.phase === 'byElectionNight') finishByElection(s);
      for (const m of s.inbox) m.acked = true;
      nextWeek(s);
    }
    const by = s.elections.filter((e) => e.kind === 'by-election').flatMap((e) => Object.keys(e.seats));
    expect(by).toEqual(expect.arrayContaining(['fl-1', 'fl-6']));
    guard = 0;
    while (s.date < '2026-03-12' && guard++ < 80) {
      if (s.phase === 'byElectionNight') finishByElection(s);
      for (const m of s.inbox) m.acked = true;
      delete (s as { debate?: unknown }).debate;
      nextWeek(s);
    }
    const pr = s.primary!;
    expect(pr).toBeDefined();
    const tx = pr.races.filter((r) => r.state === 'TX');
    const ca = pr.races.filter((r) => r.state === 'CA');
    expect(tx.length).toBeGreaterThan(30);
    expect(tx.every((r) => r.counted)).toBe(true);
    expect(ca.some((r) => r.counted)).toBe(false);
  }, 300000);

  it('speaks American', () => {
    expect(termsText('us', 'Leader of the Opposition')).toBe('House Minority Leader');
    expect(termsText('us', 'Labor holds Bass')).toBe('Democrats hold Bass');
    expect(termsText('us', 'Minister for Labor')).toBe('Secretary of Labor');
    expect(termsText('us', 'by-election')).toBe('special election');
  });

  it('holds the 2026 midterms: the House, a third of the Senate and 36 governors', () => {
    applyJurisdiction('us');
    const s = newGame(cfg('pa-7', 'ALP', { settings: { ...cfg().settings, seed: 'us-mid' } }));
    runTo(s, 'electionNight', 120);
    expect(s.phase).toBe('electionNight');
    expect(s.night!.date).toBe('2026-11-03');
    const races = s.night!.us!.races;
    expect(races.filter((r) => r.office === 'governor').length).toBe(36);
    expect(races.filter((r) => r.office === 'senate').length).toBe(35);
    advanceNight(s, s.night!, 1300);
    advanceNight(s, s.night!, 1780);
    for (const r of races) expect(raceCount(s.night!, r).counted).toBeGreaterThan(0.99);
    finishElection(s);
    if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
    const e = s.elections[s.elections.length - 1];
    const hc = houseCount(s);
    // eslint-disable-next-line no-console
    console.log('US 2026', JSON.stringify(hc), 'Senate', JSON.stringify(senateCount(s)), 'gov', JSON.stringify(Object.values(s.us!.governors).reduce((a: Record<string, number>, g) => ({ ...a, [g.party]: (a[g.party] ?? 0) + 1 }), {})));
    expect((hc.ALP ?? 0) + (hc.LIB ?? 0) + (hc.IND ?? 0) + (hc.GRN ?? 0) + (hc.LBT ?? 0)).toBe(435);
    expect(e.us).toBeDefined();
    // the real midterm: a Democratic House and Senate
    expect(hc.ALP).toBeGreaterThan(230);
    const sc = senateCount(s);
    expect((sc.ALP ?? 0) + (sc.IND ?? 0) + (sc.LIB ?? 0)).toBe(100);
    expect((sc.ALP ?? 0) + (sc.IND ?? 0)).toBeGreaterThanOrEqual(52);
    // the President's party still runs the executive
    expect(s.government.party).toBe('LIB');
    expect(s.people[s.government.pmId].office).toBe('Prime Minister');
    expect(s.people[s.speakerId!].party).toBe('ALP');
    // and on to 2028: a presidential election
    s.phase = 'term';
    // eslint-disable-next-line no-console
    console.log('next election', s.electionDate, s.flags.snapElection);
    runTo(s, 'electionNight', 160);
    // eslint-disable-next-line no-console
    console.log('night', s.night?.date, s.night?.byElection, s.electionDate, JSON.stringify(s.log.slice(-6).map((l) => l.text)));
    expect(s.night!.date).toBe('2028-11-07');
    const pres = s.night!.us!.races.filter((r) => r.office === 'president');
    expect(pres.length).toBe(51);
    advanceNight(s, s.night!, 1780);
    finishElection(s);
    if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
    const e2 = s.elections[s.elections.length - 1];
    // eslint-disable-next-line no-console
    console.log('US 2028', JSON.stringify(e2.us?.ev), 'president', e2.us?.presWinner, JSON.stringify(houseCount(s)), JSON.stringify(senateCount(s)));
    expect((e2.us!.ev!.ALP ?? 0) + (e2.us!.ev!.LIB ?? 0)).toBe(538);
    expect(s.government.party).toBe(e2.us!.presWinner);
    expect(s.people[s.government.pmId].party).toBe(e2.us!.presWinner);
    expect(s.people[s.government.pmId].seatId).toBeUndefined();
  }, 300000);
});
