import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { SEATS, MAJORITY, projectAll } from '../model';
import { applyJurisdiction } from '../jurisdiction';
import { JUR } from '../jur';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { finishByElection } from '../byelection';
import { registerSystems, scheduleReform, systemOf } from '../electoral';
import { POLICY_AREAS } from '../../data/policies';
import type { GameState } from '../types';

const cfg = (jurisdiction: 'federal' | 'nz', seatId: string, state: string, seed: string): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'left', role: 'candidate', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'campaign', jurisdiction, seed },
});

/** Run the campaign to polling day, count every vote and form a government. */
function election(s: GameState) {
  let guard = 0;
  while ((s.phase === 'term' || s.phase === 'campaign' || s.phase === 'byElectionNight') && guard++ < 120) {
    if (s.phase === 'byElectionNight') finishByElection(s);
    for (const m of s.inbox) m.acked = true;
    delete (s as { debate?: unknown }).debate;
    nextWeek(s);
  }
  expect(s.phase).toBe('electionNight');
  advanceNight(s, s.night!, 1560);
  finishElection(s);
  if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
  return s.elections[s.elections.length - 1];
}

describe('Changing the electoral system by law', () => {
  afterAll(() => {
    registerSystems(null);
    applyJurisdiction('federal');
  });

  it('offers the reform as a bill in every parliament, marking the system in use', () => {
    for (const j of ['federal', 'nz', 'tas'] as const) {
      registerSystems(null);
      applyJurisdiction(j);
      const area = POLICY_AREAS.find((a) => a.id === 'electoralSystem')!;
      expect(area, j).toBeDefined();
      const cur = area.provisions[0].current;
      expect(cur).toBe(j === 'nz' ? 2 : j === 'tas' ? 3 : 0);
      expect(area.provisions[0].options![cur!].label).toMatch(/current/);
    }
  });

  it('Australia adopts MMP: electorates first past the post, list seats from the party vote', () => {
    registerSystems(null);
    applyJurisdiction('federal');
    const s = newGame(cfg('federal', 'wentworth', 'NSW', 'mmp-au'));
    scheduleReform(s, 'mmp', 'Electoral Reform (Mixed-Member Proportional) Bill 2026');
    expect(s.electoralReform?.system).toBe('mmp');
    expect(JUR.mmp).toBeFalsy();
    const e = election(s);
    expect(systemOf()).toBe('mmp');
    expect(JUR.mmp).toBe(true);
    expect(e.mmp).toBeDefined();
    const house = Object.values(e.partySeats).reduce((a, b) => a + b, 0);
    expect(house).toBe(JUR.mmpSeats! + e.mmp!.overhang);
    expect(JUR.mmpSeats).toBe(250);
    expect(SEATS.length).toBe(house);
    expect(SEATS.filter((d) => d.list).length).toBe(house - 150);
    expect(MAJORITY).toBe(Math.floor(house / 2) + 1);
    for (const d of SEATS.filter((x) => x.list)) expect(s.people[s.seats[d.id].memberId]?.party, d.id).toBe(s.seats[d.id].holder);
    // proportional: the Greens get seats close to their share of the vote
    const grn = (e.partySeats.GRN ?? 0) / house;
    expect(Math.abs(grn * 100 - (e.primary.GRN ?? 0))).toBeLessThan(4);
    // eslint-disable-next-line no-console
    console.log('AU under MMP', JSON.stringify(e.partySeats), 'gov', s.government.bloc, s.government.partners);
    s.phase = 'term';
    for (const m of s.inbox) m.acked = true;
    nextWeek(s);
    expect(Object.keys(projectAll(s)).length).toBe(house);
  });

  it('New Zealand goes back to first past the post: 72 electorates, no list', () => {
    registerSystems(null);
    applyJurisdiction('nz');
    const s = newGame({ ...cfg('nz', 'nelson', 'NI', 'nz-fptp'), heritage: 'New Zealander' });
    scheduleReform(s, 'fptp');
    const e = election(s);
    expect(JUR.mmp).toBe(false);
    expect(JUR.fptp).toBe(true);
    expect(e.mmp).toBeUndefined();
    expect(SEATS.length).toBe(72);
    expect(Object.keys(s.seats).filter((id) => id.startsWith('list-')).length).toBe(0);
    expect(MAJORITY).toBe(37);
    expect(Object.values(e.partySeats).reduce((a, b) => a + b, 0)).toBe(72);
    // first past the post: every winner topped the count
    for (const r of Object.values(e.seats)) {
      const top = [...r.candidates].sort((a, b) => b.votes - a.votes)[0];
      expect(r.winner, r.seatId).toBe(top.party);
    }
  });

  it('Australia adopts multi-member electorates: seats grouped into districts of about five', () => {
    registerSystems(null);
    applyJurisdiction('federal');
    const s = newGame(cfg('federal', 'wentworth', 'NSW', 'stv-au'));
    scheduleReform(s, 'stv');
    const e = election(s);
    expect(JUR.hareClark).toBe(5);
    const districts = new Map<string, number>();
    for (const d of SEATS) districts.set(d.electorate!, (districts.get(d.electorate!) ?? 0) + 1);
    expect(districts.size).toBeGreaterThan(25);
    expect(districts.size).toBeLessThan(40);
    for (const [name, n] of districts) expect(n, name).toBeLessThanOrEqual(7);
    // districts stay within a state
    for (const name of districts.keys()) expect(new Set(SEATS.filter((d) => d.electorate === name).map((d) => d.state)).size, name).toBe(1);
    expect(Object.values(e.partySeats).reduce((a, b) => a + b, 0)).toBe(150);
    // eslint-disable-next-line no-console
    console.log('AU under STV', JSON.stringify(e.partySeats));
    // and the tables go back to single-member seats for a new game
    registerSystems(null);
    applyJurisdiction('federal');
    expect(JUR.hareClark).toBe(0);
    expect(SEATS.every((d) => !d.electorate)).toBe(true);
  });
});
