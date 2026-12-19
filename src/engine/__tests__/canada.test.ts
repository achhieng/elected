import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar, fullName } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { JUR, setCaProvCode } from '../jur';
import { SEATS } from '../model';
import { GEO } from '../../data/geo';
import { finishByElection } from '../byelection';
import { concludeNegotiation } from '../election';
import { resolveChallenge } from '../events';
import { termsText } from '../terms';
import { CA_PROVS, CA_LEGIS } from '../../data/canada';
import type { GameState } from '../types';

const cfg = (jur: 'ca' | 'caprov', code: string, seatId: string): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'Catholic', sexuality: 'Heterosexual',
  state: code, seatId, avatar: randomAvatar(new Rng(1), 'Female', 44),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: '', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: jur === 'ca' ? 'term' : 'jan2025', jurisdiction: jur, caProv: code, seed: 'ca-seed' },
});
const count = (s: GameState) => {
  const c: Record<string, number> = {};
  for (const d of SEATS) c[s.seats[d.id].holder] = (c[s.seats[d.id].holder] ?? 0) + 1;
  return c;
};
const weeks = (s: GameState, n: number) => {
  for (let i = 0; i < n; i++) {
    if (s.phase === 'byElectionNight') finishByElection(s);
    if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
    for (const m of s.inbox) { if (m.choices && !m.resolved && m.eventId) resolveChallenge(s, m.id, m.choices[m.choices.length - 1].id); m.acked = true; }
    delete (s as { debate?: unknown }).debate; delete (s as { partyRoom?: unknown }).partyRoom; s.divisions = undefined;
    nextWeek(s);
  }
};
afterAll(() => applyJurisdiction('federal'));

it('sets up the House of Commons with its real members and leaders', () => {
  setCaProvCode('ON');
  applyJurisdiction('ca');
  expect(SEATS.length).toBe(343);
  expect(Object.keys(GEO.seats).length).toBe(343);
  const s = newGame(cfg('ca', 'ON', 'ottawa-centre'));
  const c = count(s);
  expect(c.ALP).toBeGreaterThanOrEqual(170);
  expect(c.BQ).toBe(21);
  expect(s.parties.ONP).toBeUndefined();
  expect(s.parties.NAT).toBeUndefined();
  expect(fullName(s.people[s.government.pmId])).toBe('Mark Carney');
  expect(fullName(s.people[s.government.oppLeaderId])).toBe('Pierre Poilievre');
  expect(fullName(s.people[s.leaders.BQ])).toBe('Yves-François Blanchet');
  const crowfoot = s.people[s.seats['battle-river-crowfoot'].memberId];
  expect(fullName(crowfoot)).toBe('Pierre Poilievre');
  weeks(s, 20);
  expect(s.national.primary.ONP ?? 0).toBeLessThan(0.01);
  expect(Object.keys(s.national.primary)).toEqual(expect.arrayContaining(['BQ', 'NDP']));
  console.log('fed after 20 weeks', JSON.stringify(s.national.primary), s.date, s.electionDate);
});

it('speaks Canadian', () => {
  setCaProvCode('ON');
  applyJurisdiction('ca');
  expect(termsText('ca', 'The Shadow Treasurer attacked Labor and the Coalition in Question Time')).toBe('The Finance Critic attacked Liberals and the Conservatives in Question Period');
  expect(termsText('ca', 'Liberal Party of Canada')).toBe('Liberal Party of Canada');
  expect(termsText('ca', 'One Nation')).not.toMatch(/One Nation/);
  applyJurisdiction('caprov');
  expect(termsText('caprov', 'The Prime Minister met state MPs')).toBe('The Premier met MPPs');
  expect(termsText('caprov', 'Labor and the Coalition')).toBe('NDP and the PCs');
});

for (const code of CA_PROVS) {
  it(`plays ${code}`, () => {
    setCaProvCode(code);
    applyJurisdiction('caprov');
    expect(JUR.name).toBe(CA_LEGIS[code].name);
    expect(SEATS.every((d) => d.state === code)).toBe(true);
    const s = newGame(cfg('caprov', code, SEATS[2].id));
    const gov = CA_LEGIS[code].government === 'labor' ? 'ALP' : 'LIB';
    const want = CA_LEGIS[code].leaders[gov];
    expect(fullName(s.people[s.government.pmId])).toBe(want);
    expect(s.parties.ONP).toBeUndefined();
    weeks(s, 8);
    expect(s.national.primary.ONP ?? 0).toBeLessThan(0.01);
    console.log(code, JSON.stringify(count(s)), s.electionDate);
  });
}

it('fights a provincial election in PEI to the end', async () => {
  const { advanceNight } = await import('../night');
  const { finishElection } = await import('../election');
  setCaProvCode('PE');
  applyJurisdiction('caprov');
  const c = cfg('caprov', 'PE', SEATS[5].id);
  c.settings.start = 'campaign';
  const s = newGame(c);
  let guard = 0;
  while (s.phase !== 'electionNight' && guard++ < 40) weeks(s, 1);
  expect(s.phase).toBe('electionNight');
  const n = s.night!;
  let g2 = 0;
  while (!n.done && g2++ < 200) advanceNight(s, n, n.clock + 30);
  finishElection(s);
  const tally = count(s);
  expect(Object.values(tally).reduce((a, b) => a + b, 0)).toBe(27);
  expect(Object.keys(tally).every((p) => ['LIB', 'ALP', 'GRN', 'NDP', 'IND'].includes(p))).toBe(true);
  console.log('PEI result', JSON.stringify(tally), s.phase);
});

it('runs the province beside the House of Commons', async () => {
  const { ensureOthers, otherWorlds } = await import('../switch');
  setCaProvCode('QC');
  applyJurisdiction('ca');
  const s = newGame(cfg('ca', 'QC', 'beloeil-chambly'));
  ensureOthers(s);
  const others = otherWorlds(s);
  expect(others.map((o) => o.jur)).toEqual(['caprov']);
  const q = others[0].w;
  expect(Object.keys(q.seats).length).toBe(127);
  expect(q.parties.PCQ).toBeTruthy();
  expect(q.parties.BQ).toBeUndefined();
  weeks(s, 2);
});
