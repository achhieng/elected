import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { finishByElection } from '../byelection';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { SEATS, MAJORITY, STATES } from '../model';
import { applyJurisdiction } from '../jurisdiction';
import { qldPollingDay, JUR } from '../jur';
import { qldText } from '../terms';
import { ensureOthers } from '../switch';
import { senatorsOf } from '../senate';
import { CATALOGUE } from '../../data/catalogue';
import { stateFinances } from '../budget';

const cfg = (over: Partial<CreatorConfig> = {}): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state: 'QLD', seatId: 'cooper', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'qld', seed: 'qld-seed' },
  ...over,
});

describe('Queensland', () => {
  afterAll(() => applyJurisdiction('federal'));

  it('polling day is the last Saturday in October', () => {
    expect(qldPollingDay(2024)).toBe('2024-10-26');
    expect(qldPollingDay(2028)).toBe('2028-10-28');
  });

  it('starts in January 2025 with the 2024 Assembly, an LNP government and one house', () => {
    applyJurisdiction('qld');
    expect(JUR.unicameral).toBe(true);
    expect(SEATS.length).toBe(93);
    expect(MAJORITY).toBe(47);
    expect(STATES).toEqual(['QLD']);
    const s = newGame(cfg());
    expect(s.electionDate).toBe('2028-10-28');
    const c: Record<string, number> = {};
    for (const d of SEATS) c[s.seats[d.id].holder] = (c[s.seats[d.id].holder] || 0) + 1;
    expect(c).toEqual({ LNP: 52, ALP: 36, KAP: 3, GRN: 1, IND: 1 });
    expect(s.government.bloc).toBe('coalition');
    expect(s.people[s.government.pmId].party).toBe('LNP');
    expect(s.people[s.government.oppLeaderId].party).toBe('ALP');
    expect(senatorsOf(s).length).toBe(0);
    expect(s.parties.LNP.name).toBe('Liberal National Party');
    expect(CATALOGUE.some((p) => /Cross River Rail/.test(JSON.stringify(p)))).toBe(true);
    expect(stateFinances(s).revenue).toBeGreaterThan(80);
    expect(qldText('The Prime Minister of Australia')).toBe('The Premier of Queensland');
  });

  it('runs alongside the federal, NSW and Victorian parliaments', () => {
    applyJurisdiction('federal');
    const s = newGame({ ...cfg({ state: 'NSW', seatId: 'grayndler' }), settings: { ...cfg().settings, jurisdiction: 'federal' } });
    const o = ensureOthers(s);
    expect(Object.keys(o).sort()).toEqual(['act', 'nsw', 'nt', 'qld', 'sa', 'tas', 'vic', 'wa']);
    expect(o.qld!.government.bloc).toBe('coalition');
  });

  it('plays to the October 2028 election with no upper-house count', () => {
    applyJurisdiction('qld');
    const s = newGame(cfg({ settings: { ...cfg().settings, start: 'campaign' } }));
    let guard = 0;
    while (s.phase === 'term' || s.phase === 'campaign' || s.phase === 'byElectionNight') {
      if (s.phase === 'byElectionNight') finishByElection(s);
      nextWeek(s);
      if (++guard > 40) break;
    }
    expect(s.phase).toBe('electionNight');
    advanceNight(s, s.night!, 1260);
    finishElection(s);
    if (s.phase === 'negotiation') concludeNegotiation(s);
    expect(s.phase).toBe('results');
    const rec = s.elections[s.elections.length - 1];
    expect(Object.values(rec.partySeats).reduce((a, b) => a + b, 0)).toBe(93);
    expect(rec.senate).toBeUndefined();
  });
});
