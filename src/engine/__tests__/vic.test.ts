import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { advanceNight, tally } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { finishByElection } from '../byelection';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { SEATS, MAJORITY, STATES } from '../model';
import { applyJurisdiction } from '../jurisdiction';
import { senatorsOf, vacancies } from '../senate';
import { vicPollingDay } from '../jur';
import { vicText } from '../terms';
import { ensureOthers, switchParliament, skipWatch } from '../switch';
import { BUDGET_TABS, stateFinances } from '../budget';
import { CATALOGUE } from '../../data/catalogue';

const cfg = (over: Partial<CreatorConfig> = {}): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state: 'NMR', seatId: 'northcote', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'vic', seed: 'vic-seed' },
  ...over,
});

describe('Victoria', () => {
  afterAll(() => applyJurisdiction('federal'));

  it('polling day is the last Saturday in November', () => {
    expect(vicPollingDay(2022)).toBe('2022-11-26');
    expect(vicPollingDay(2026)).toBe('2026-11-28');
    expect(vicPollingDay(2030)).toBe('2030-11-30');
  });

  it('starts in January 2025 with the 2022 Assembly, a 40-member Council in eight regions, and two by-elections', () => {
    applyJurisdiction('vic');
    expect(SEATS.length).toBe(88);
    expect(MAJORITY).toBe(45);
    expect(STATES.length).toBe(8);
    const s = newGame(cfg());
    expect(s.date).toBe('2025-01-06');
    expect(s.electionDate).toBe('2026-11-28');
    const c: Record<string, number> = {};
    for (const d of SEATS) c[s.seats[d.id].holder] = (c[s.seats[d.id].holder] || 0) + 1;
    expect(c).toEqual({ ALP: 55, LIB: 19, NAT: 9, GRN: 4, IND: 1 });
    expect(senatorsOf(s).length).toBe(40);
    for (const st of STATES) expect(vacancies(st)).toBe(5);
    expect(senatorsOf(s).every((p) => p.senate!.cls === 'next')).toBe(true);
    expect(s.byElections?.map((b) => b.seatId).sort()).toEqual(['prahran', 'werribee']);
    expect(s.parties.ALP.name).toBe('Victorian Labor');
    expect(s.parties.DLP).toBeTruthy();
    expect(BUDGET_TABS.some((t) => t.name === 'Regional Victoria')).toBe(true);
    expect(stateFinances(s).revenue).toBeGreaterThan(90);
    expect(CATALOGUE.some((p) => /Suburban Rail Loop/.test(JSON.stringify(p)))).toBe(true);
    expect(vicText('The Prime Minister of Australia')).toBe('The Premier of Victoria');
  });

  it('plays to the November 2026 election: the Assembly and the whole Council', () => {
    applyJurisdiction('vic');
    const s = newGame(cfg({ settings: { ...cfg().settings, start: 'campaign' } }));
    let guard = 0;
    while (s.phase === 'term' || s.phase === 'campaign' || s.phase === 'byElectionNight') {
      if (s.phase === 'byElectionNight') finishByElection(s);
      nextWeek(s);
      if (++guard > 40) break;
    }
    expect(s.phase).toBe('electionNight');
    expect(s.night!.date ?? s.electionDate).toBe('2026-11-28');
    advanceNight(s, s.night!, 1260);
    const t = tally(s.night!);
    expect(Object.values(t.total).reduce((a, b) => a + b, 0)).toBeGreaterThan(75);
    finishElection(s);
    if (s.phase === 'negotiation') concludeNegotiation(s);
    expect(s.phase).toBe('results');
    const rec = s.elections[s.elections.length - 1];
    expect(Object.values(rec.partySeats).reduce((a, b) => a + b, 0)).toBe(88);
    expect(Object.values(rec.senate!.composition).reduce((a, b) => a + b, 0)).toBe(40);
    expect(s.electionDate).toBe('2030-11-30');
  });

  it('federal, NSW and Victorian parliaments all run on one calendar, and a player can move between them', () => {
    applyJurisdiction('vic');
    const s = newGame(cfg({ role: 'member' }));
    const others = ensureOthers(s);
    expect(Object.keys(others).sort()).toEqual(['act', 'federal', 'nsw', 'nt', 'qld', 'sa', 'tas', 'wa']);
    // the federal world starts before the 2025 election
    expect(others.federal!.electionDate).toBe('2025-05-03');
    for (let i = 0; i < 4; i++) nextWeek(s);
    expect(s.others!.federal!.date).toBe(s.date);
    expect(s.others!.nsw!.date).toBe(s.date);
    const fed = switchParliament(s, 'federal', 'cooper', 'ALP');
    expect(fed.settings.jurisdiction).toBe('federal');
    expect(Object.keys(fed.others!).sort()).toEqual(['act', 'nsw', 'nt', 'qld', 'sa', 'tas', 'vic', 'wa']);
    expect(fed.seats.cooper.candidates.ALP).toBe(fed.player.personId);
  });
});

describe('watching other parliaments', () => {
  afterAll(() => applyJurisdiction('federal'));
  it('a Victorian game stops for the federal election night, and skipping it counts the votes', () => {
    applyJurisdiction('vic');
    const s = newGame(cfg({ role: 'member' }));
    ensureOthers(s);
    let guard = 0;
    // other parliaments' by-elections may come first: skip them
    while (!s.watch?.some((w) => w.jur === 'federal') && guard++ < 30) {
      for (const w of s.watch ?? []) skipWatch(s, w.jur);
      if (s.phase === 'byElectionNight') finishByElection(s);
      nextWeek(s);
    }
    for (const w of (s.watch ?? []).filter((x) => x.jur !== 'federal')) skipWatch(s, w.jur);
    expect(s.watch?.[0]).toMatchObject({ jur: 'federal', kind: 'general', date: '2025-05-03' });
    expect(s.others!.federal!.phase).toBe('electionNight');
    skipWatch(s, 'federal');
    expect(s.watch?.length).toBe(0);
    expect(s.others!.federal!.phase).toBe('term');
    expect(s.others!.federal!.elections.some((e) => e.date === '2025-05-03')).toBe(true);
    expect(s.inbox.some((m) => /Federal Election Result/.test(m.title))).toBe(true);
  });
});

describe('the federal game in January 2025', () => {
  afterAll(() => applyJurisdiction('federal'));
  it('starts with the 2022 parliament and the 2025 election ahead', () => {
    applyJurisdiction('federal');
    const s = newGame(cfg({ state: 'NSW', seatId: 'parramatta', settings: { ...cfg().settings, jurisdiction: 'federal' } }));
    expect(s.electionDate).toBe('2025-05-03');
    expect(s.seats.dickson.holder).toBe('LNP');
    expect(s.seats.melbourne.holder).toBe('GRN');
    expect(s.elections[0].label).toBe('2022 federal election');
    expect(senatorsOf(s).length).toBe(76);
    expect(senatorsOf(s).filter((p) => p.senate!.cls === 'next').length).toBe(40);
    let guard = 0;
    while ((s.phase === 'term' || s.phase === 'campaign' || s.phase === 'byElectionNight') && guard++ < 30) {
      if (s.phase === 'byElectionNight') finishByElection(s);
      nextWeek(s);
    }
    expect(s.phase).toBe('electionNight');
    expect(s.night!.date ?? s.electionDate).toBe('2025-05-03');
  });
});
