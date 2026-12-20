// 2.11: list PR. The members' nomination ballot ranks the list, and personal votes fall away down it.
import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { JUR, type JurId } from '../jur';
import { SEATS, SEAT_BY_ID, modelPrimaries, seatOutcome } from '../model';
import { hcBallot } from '../hcBallot';
import { nominationBallot, rankLists } from '../listpr';
import { resolveChallenge } from '../events';
import { performAction } from '../actions';
import type { GameState } from '../types';

const mk = (jur: JurId, party = 'ALP', role = 'candidate', seed = 'v211') => {
  applyJurisdiction(jur);
  const big = [...new Set(SEATS.map((d) => d.electorate!))].sort((a, b) => SEATS.filter((d) => d.electorate === b).length - SEATS.filter((d) => d.electorate === a).length)[0];
  const seatId = SEATS.filter((d) => d.electorate === big)[2].id;
  return newGame({
    first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'None', sexuality: 'Heterosexual',
    state: SEAT_BY_ID[seatId].state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 44), backgrounds: ['battler'],
    skills: Object.fromEntries(SKILLS.map((x) => [x.id, 6])) as CreatorConfig['skills'], party, faction: '', role,
    beliefs: [{ id: 'medicare', strength: 6 }], values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: jur, seed } as CreatorConfig['settings'],
  } as CreatorConfig);
};
const ballotFor = (s: GameState, e: string) => {
  const places = SEATS.filter((d) => d.electorate === e);
  const prim = modelPrimaries(s, places[0].id);
  const winners: Record<string, { party?: string; personId?: string }> = {};
  for (const pl of places) {
    const o = seatOutcome(s, pl.id, prim);
    winners[pl.id] = { party: o.winner, personId: s.seats[pl.id].candidates[o.winner] };
  }
  return hcBallot(s, e, prim, winners, 300000, 'v211');
};
afterAll(() => applyJurisdiction('federal'));

it('personal votes fall away down the list, and add up to the party’s vote', () => {
  for (const jur of ['dk', 'se', 'fi', 'no', 'kh'] as JurId[]) {
    const s = mk(jur);
    const e = SEAT_BY_ID[s.people[s.player.personId].seatId!].electorate!;
    const b = ballotFor(s, e);
    const share = JUR.listPR!.personal ?? 0;
    expect(share).toBe({ dk: 0.52, se: 0.26, fi: 1, no: 0, kh: 0 }[jur as 'dk']);
    const byParty: Record<string, typeof b.candidates> = {};
    for (const c of b.candidates) (byParty[c.party] ??= []).push(c);
    const big = Object.values(byParty).filter((cs) => cs.length >= 6).sort((x, y) => y.reduce((a, c) => a + c.votes, 0) - x.reduce((a, c) => a + c.votes, 0))[0];
    const v = big.map((c) => c.votes);
    const tot = v.reduce((a, x) => a + x, 0);
    const top = Math.max(...v) / tot;
    console.log(jur, e, big[0].party, `${big.length} candidates · top ${(top * 100).toFixed(0)}% ·`, v.slice(0, 8).join(', '), '… personal', big.slice(0, 3).map((c) => c.personal).join(', '));
    // the head of the list takes a good share but not nearly all of it
    expect(top).toBeGreaterThan(0.12);
    expect(top).toBeLessThan(0.62);
    // the first three hold less than nine-tenths between them, and the tail still has votes
    const sorted = [...v].sort((x, y) => y - x);
    expect((sorted[0] + sorted[1] + sorted[2]) / tot).toBeLessThan(0.9);
    expect(sorted[Math.min(5, sorted.length - 1)]).toBeGreaterThan(0);
    // broadly in order down the list: the top third outpolls the bottom third
    const third = Math.max(1, Math.floor(v.length / 3));
    expect(v.slice(0, third).reduce((a, x) => a + x, 0)).toBeGreaterThan(v.slice(-third).reduce((a, x) => a + x, 0) * 1.5);
    // everyone has a list number; personal votes are the country's share of the candidate's vote
    for (const c of big) {
      expect(c.listNo).toBeGreaterThan(0);
      expect(c.personal).toBe(Math.round(c.votes * share));
    }
    // nobody who missed out polls above an elected candidate of the same party
    const won = big.filter((c) => c.elected);
    const lost = big.filter((c) => !c.elected);
    if (won.length && lost.length) expect(Math.max(...lost.map((c) => c.votes))).toBeLessThanOrEqual(Math.min(...won.map((c) => c.votes)));
  }
}, 240000);

it('the nomination ballot: every candidate stands, and the tally is the list', () => {
  const s = mk('se', 'ALP', 'candidate', 'v211-se');
  const me = s.people[s.player.personId];
  const e = SEAT_BY_ID[me.seatId!].electorate!;
  const ids = SEATS.filter((d) => d.electorate === e).map((d) => d.id);
  const cands = [...new Set(ids.map((id) => s.seats[id].candidates.ALP).filter(Boolean))];
  expect(cands).toContain(me.id);
  const B = nominationBallot(s, e, 'ALP', cands, ids);
  // every candidate is on it, the votes add up, and they are in order
  expect(B.rows.length).toBe(cands.length);
  expect(B.rows.reduce((a, r) => a + r.votes, 0)).toBe(B.voters);
  for (let i = 1; i < B.rows.length; i++) expect(B.rows[i - 1].votes).toBeGreaterThanOrEqual(B.rows[i].votes);
  expect(B.rows[0].votes).toBeGreaterThan(B.rows[B.rows.length - 1].votes);
  // ranking the lists uses it: first in the ballot is number one, and so on down
  rankLists(s, e);
  B.rows.forEach((r, i) => expect(s.people[r.personId].listRank).toBe(i + 1));
  expect(s.people[B.rows[0].personId].nomVotes).toBe(B.rows[0].votes);
  expect(s.listBallot?.electorate).toBe(e);
  expect(s.listBallot?.rows.some((r) => r.personId === me.id)).toBe(true);
  // working the members before the ballot wins votes and places
  const before = { rank: me.listRank!, votes: me.nomVotes! };
  for (let i = 0; i < 6; i++) {
    s.player.hours = 60;
    s.player.energy = 100;
    s.player.pc = 30;
    performAction(s, 'nomLobby', {});
  }
  expect(me.nomVotes!).toBeGreaterThan(before.votes);
  expect(me.listRank!).toBeLessThanOrEqual(before.rank);
  // eight months before the election the members vote, and the player is told the tally
  let g = 0;
  while (s.flags.nominated !== s.electionDate && g++ < 260) {
    for (const m of s.inbox) {
      if (m.choices && !m.resolved && m.eventId) resolveChallenge(s, m.id, m.choices[m.choices.length - 1].id);
      m.acked = true;
    }
    delete (s as { debate?: unknown }).debate;
    delete (s as { partyRoom?: unknown }).partyRoom;
    s.divisions = undefined;
    nextWeek(s);
  }
  const note = s.inbox.find((m) => /nomination ballot/i.test(m.title));
  expect(note).toBeTruthy();
  expect(note!.body).toMatch(/Every candidate stood for every place/);
  expect(note!.body).toMatch(/\(you\): [\d,]+ votes/);
  expect(note!.body).toMatch(/^1\. .+: [\d,]+ votes$/m);
}, 240000);
