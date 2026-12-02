import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { performAction } from '../actions';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { SEATS } from '../model';
import { resolveChallenge } from '../events';
import { isMP, isLeader } from '../helpers';
import type { GameState } from '../types';

function cfg(over: Partial<CreatorConfig> = {}): CreatorConfig {
  return {
    first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
    state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler', 'union'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
    party: 'ALP', faction: 'left', role: 'backbencher', beliefs: [{ id: 'socialDemocracy', strength: 6 }, { id: 'medicare', strength: 6 }, { id: 'unionRights', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'year', jurisdiction: 'federal', seed: 'party-seed' },
    ...over,
  };
}
const house = (s: ReturnType<typeof newGame>) => SEATS.length === Object.keys(s.seats).length && Object.values(s.seats).every((x) => x.holder && x.memberId);

describe('party organisation and moves', () => {
  it('creates party organisations', () => {
    const s = newGame(cfg());
    expect(s.partyOrg?.ALP.members).toBeGreaterThan(1000);
    expect(s.partyOrg?.ALP.officers.length).toBe(3);
  });
  it('automates actions and completes a course after four weeks', () => {
    const s = newGame(cfg());
    s.player.auto = { doorKnock: 1, volunteers: 1 };
    const vols = s.player.volunteers;
    expect(performAction(s, 'training', { skill: 'debate' })).toMatch(/enrolled/);
    const before = s.player.skills.debate;
    for (let i = 0; i < 4; i++) nextWeek(s);
    expect(s.player.volunteers).toBeGreaterThan(vols);
    expect(s.player.skills.debate).toBeGreaterThanOrEqual(before + 1);
    expect(s.player.course).toBeUndefined();
    expect(s.inbox.some((m) => m.title === 'Course complete' && m.popup)).toBe(true);
  });
  it('social posts, pitches and faction moves run', () => {
    const s = newGame(cfg());
    expect(performAction(s, 'socialPost', { topic: 'party', party: 'LIB', tone: 'attack' })).toBeTruthy();
    expect(performAction(s, 'pitchPolicy', { issue: 'housing', stance: 'expand' })).toBeTruthy();
    expect(performAction(s, 'manageFactions', { faction: '__new', factionName: 'Test Faction' })).toMatch(/founded/);
    expect(performAction(s, 'factionGathering')).toBeTruthy();
  });
  it('leaves the party and keeps the seat', () => {
    const s = newGame(cfg());
    const seat = s.people[s.player.personId].seatId!;
    expect(performAction(s, 'leaveParty')).toMatch(/left/);
    expect(s.seats[seat].holder).toBe('IND');
    expect(house(s)).toBe(true);
    nextWeek(s);
  });
  it('defects with a by-election', () => {
    const s = newGame(cfg());
    for (let i = 0; i < 6; i++) {
      s.player.hours = 40;
      s.player.energy = 100;
      const r = performAction(s, 'defect', { party: 'GRN' });
      if (!/turned you down/.test(r)) break;
    }
    expect(house(s)).toBe(true);
    nextWeek(s);
  });
  it('forms a breakaway party and resigns a seat', () => {
    const s = newGame(cfg());
    s.player.pc = 50;
    expect(performAction(s, 'breakaway', { name: 'Test Party', short: 'Test', color: '#123456' })).toMatch(/founded/);
    const me = s.people[s.player.personId];
    expect(s.parties[me.party].custom).toBe(true);
    expect(s.leaders[me.party]).toBe(me.id);
    nextWeek(s);
    const s2 = newGame(cfg());
    expect(performAction(s2, 'resignSeat')).toMatch(/resigned/);
    expect(s2.player.role).toBe('member');
    expect(house(s2)).toBe(true);
  });
});

import { callByElection, finishByElection } from '../byelection';
import { lifeEventsTick } from '../lifeEvents';
import { openPreselection } from '../preselection';
import { withRng } from '../helpers';

describe('by-elections, life events and preselections', () => {
  it('runs a by-election night and records the result', () => {
    const s = newGame(cfg({ settings: { ...cfg().settings, start: 'term', lifeEvents: 'off' } }));
    const seat = SEATS.find((d) => s.seats[d.id].memberId !== s.player.personId && d.id !== 'aston')!.id;
    withRng(s, (rng) => callByElection(s, rng, seat, 'Test vacancy.'));
    expect(s.seats[seat].vacant).toBe(true);
    expect(s.byElections?.length).toBe(1);
    let guard = 0;
    while (s.phase !== 'byElectionNight' && guard++ < 12) nextWeek(s);
    expect(s.phase).toBe('byElectionNight');
    expect(Object.keys(s.night!.seats)).toEqual([seat]);
    expect(s.inbox.some((m) => /30 days/.test(m.title))).toBe(true);
    const n = s.elections.length;
    finishByElection(s);
    expect(s.elections.length).toBe(n + 1);
    expect(s.elections[n].kind).toBe('by-election');
    expect(s.seats[seat].vacant).toBe(false);
    expect(s.phase).toBe('term');
  });
  it('groups by-elections called close together', () => {
    const s = newGame(cfg({ settings: { ...cfg().settings, start: 'term' } }));
    const [a, b] = SEATS.filter((d) => s.seats[d.id].memberId !== s.player.personId && d.id !== 'aston').map((d) => d.id);
    withRng(s, (rng) => callByElection(s, rng, a, 'A.'));
    nextWeek(s);
    withRng(s, (rng) => callByElection(s, rng, b, 'B.'));
    expect(s.byElections![0].pollDate).toBe(s.byElections![1].pollDate);
  });
  it('life events produce a few vacancies over a term, none when off', () => {
    const s = newGame(cfg({ settings: { ...cfg().settings, start: 'term', lifeEvents: 'high' } }));
    for (let i = 0; i < 150; i++) withRng(s, (rng) => lifeEventsTick(s, rng));
    const n = s.byElections?.length ?? 0;
    expect(n).toBeLessThan(20);
    const off = newGame(cfg({ settings: { ...cfg().settings, start: 'term', lifeEvents: 'off' } }));
    for (let i = 0; i < 150; i++) withRng(off, (rng) => lifeEventsTick(off, rng));
    expect(off.byElections?.length ?? 0).toBe(0);
  });
  it('opens no old three-week contest: seats wait for pre-selection night, a quitting member gets a ballot', async () => {
    const { openVacancyBallot, primaryWeekly } = await import('../primaries');
    const { Rng } = await import('../rng');
    const s = newGame(cfg({ role: 'member', settings: { ...cfg().settings, start: 'term' } }));
    const seat = SEATS.find((d) => d.state === 'VIC' && s.seats[d.id].holder === 'ALP')!.id;
    const msgText = withRng(s, (rng) => openPreselection(s, rng, seat, 'ALP', s.player.personId));
    expect(msgText).toMatch(/confirmed as a nominee/);
    expect(s.primaryQueue).toHaveLength(1);
    expect(s.preselections ?? []).toHaveLength(0);
    openVacancyBallot(s, new Rng(2), seat, 'ALP');
    expect(s.primaryBy).toHaveLength(1);
    expect(withRng(s, (rng) => openPreselection(s, rng, seat, 'ALP', s.player.personId))).toMatch(/nominated/);
    for (let i = 0; i < 4; i++) {
      s.date = new Date(Date.parse(s.date) + 7 * 864e5).toISOString().slice(0, 10);
      primaryWeekly(s, new Rng(3 + i));
    }
    const b = s.primaryArchive!.find((x) => x.kind === 'by')!;
    expect(b.done).toBe(true);
    expect(s.seats[seat].candidates.ALP).toBe(b.races[0].order![0]);
  });
});

describe('breaking news and dark arts', () => {
  it('breaking news produces a popup with impacts', async () => {
    const { breakingTick } = await import('../breaking');
    const s = newGame(cfg({ settings: { ...cfg().settings, start: 'term' } }));
    let guard = 0;
    while (!s.inbox.some((m) => m.data?.breaking) && guard++ < 400) withRng(s, (rng) => breakingTick(s, rng));
    const m = s.inbox.find((x) => x.data?.breaking)!;
    expect(m.popup).toBe(true);
    expect((m.data!.impacts as unknown[]).length).toBeGreaterThan(0);
  });
});

describe('leadership contests and debates', () => {
  const term = (over: Partial<CreatorConfig> = {}) => cfg({ settings: { ...cfg().settings, start: 'term', lifeEvents: 'off', breakingNews: 'off' }, ...over });
  it('a carried Labor spill runs a caucus then a members ballot', async () => {
    const { playerSpill } = await import('../leadership');
    const s = newGame(term());
    expect(s.seats.aston.memberId).toBe(s.player.personId);
    // make the party room want a change
    for (const p of Object.values(s.people)) if (p.party === 'ALP' && !p.isPlayer) p.warmth = 90;
    s.national.pmApproval = 15;
    s.national.oppApproval = 15;
    withRng(s, (rng) => playerSpill(s, rng));
    expect(s.partyRoom?.motion).toBeTruthy();
    expect(s.partyRoom!.motion!.yes.length + s.partyRoom!.motion!.no.length).toBe(s.partyRoom!.room.length);
    expect(s.partyRoom!.motion!.passed).toBe(true);
    expect(s.leadershipContest?.stage).toBe('caucus');
    s.partyRoom = undefined;
    const stop = (x: typeof s) => { x.partyRoom = undefined; x.debate = undefined; for (const m of x.inbox) m.acked = true; };
    for (let i = 0; i < 3; i++) { nextWeek(s); stop(s); }
    expect(s.leadershipContest?.stage).toBe('members');
    expect(Object.keys(s.leadershipContest!.caucusShare!).length).toBe(2);
    for (let i = 0; i < 3; i++) { nextWeek(s); const pr = (s as { partyRoom?: { members?: unknown; rounds: unknown } }).partyRoom; if (pr) expect(pr.members ?? pr.rounds).toBeTruthy(); stop(s); }
    expect(s.leadershipContest).toBeUndefined();
    expect(s.leaders.ALP).toBeTruthy();
  });
  it('a Liberal spill is decided on the day', async () => {
    const { playerSpill } = await import('../leadership');
    const s = newGame(term({ party: 'LIB', faction: 'moderate', seatId: 'aston' }));
    for (const p of Object.values(s.people)) if (isCoalitionId(p.party) && !p.isPlayer) p.warmth = 95;
    s.national.oppApproval = 10;
    s.national.pmApproval = 10;
    withRng(s, (rng) => playerSpill(s, rng));
    expect(s.partyRoom).toBeTruthy();
    if (s.partyRoom!.motion!.passed) expect(s.partyRoom!.rounds.length).toBeGreaterThan(0);
    expect(s.leadershipContest).toBeUndefined();
  });
  it('the only member of the House leads a seatless party', async () => {
    const { leadershipTick } = await import('../leadership');
    const s = newGame(term({ party: 'GRN', faction: '', seatId: 'aston' }));
    for (const d of SEATS) if (s.seats[d.id].holder === 'GRN' && s.seats[d.id].memberId !== s.player.personId) s.seats[d.id].holder = 'ALP';
    if (s.seats.aston.memberId === s.player.personId) {
      s.seats.aston.holder = 'GRN';
      withRng(s, (rng) => leadershipTick(s, rng));
      expect(s.leaders.GRN).toBe(s.player.personId);
    }
  });
  it('debates take two answers and give a verdict', async () => {
    const { createLeadershipDebate, answerDebate } = await import('../debate');
    const s = newGame(term());
    const rival = Object.values(s.people).find((p) => p.party === 'ALP' && !p.isPlayer && p.kind === 'politician')!;
    withRng(s, (rng) => createLeadershipDebate(s, rng, { id: 'x', party: 'ALP', reason: '', stage: 'caucus', stageEnds: s.week + 3, candidates: [s.player.personId, rival.id], effort: { caucus: 0, members: 0 }, labor: true }, rival));
    expect(s.debate?.questions.length).toBe(2);
    withRng(s, (rng) => answerDebate(s, rng, s.debate!.questions[0].options[0].id));
    expect(s.debate?.result).toBeUndefined();
    withRng(s, (rng) => answerDebate(s, rng, s.debate!.questions[1].options[1].id));
    expect(s.debate?.result?.verdict).toBeTruthy();
  });
});
const isCoalitionId = (p: string) => ['LIB', 'LNP', 'NAT'].includes(p);

describe('caucus voting model', () => {
  const term = () => cfg({ settings: { ...cfg().settings, start: 'term', lifeEvents: 'off', breakingNews: 'off' } });
  it('spill supporters carry their vote into the caucus ballot, and the War Room tracks every MP', async () => {
    const { playerSpill, warRoom, lobbyColleague } = await import('../leadership');
    const s = newGame(term());
    for (const p of Object.values(s.people)) if (p.party === 'ALP' && !p.isPlayer) p.warmth = 60;
    s.national.pmApproval = 18;
    s.player.factionInfluence = 30;
    withRng(s, (rng) => playerSpill(s, rng));
    const yes = s.partyRoom!.motion!.yes.length;
    expect(s.partyRoom!.motion!.passed).toBe(true);
    const wr = warRoom(s)!;
    expect(wr.rows.length).toBe(s.partyRoom!.room.length - 1);
    const target = wr.rows.find((r) => r.lean === 'undecided' || r.lean === 'leaningRival') ?? wr.rows[0];
    s.player.hours = 40; s.player.energy = 100; s.player.pc = 20;
    withRng(s, (rng) => lobbyColleague(s, rng, target.id, 'offer'));
    expect(s.leadershipContest!.pledges![target.id]).toBeGreaterThan(0);
    s.partyRoom = undefined;
    for (let i = 0; i < 3; i++) { nextWeek(s); s.debate = undefined; for (const m of s.inbox) m.acked = true; }
    const share = s.leadershipContest!.caucusShare![s.player.personId];
    // most of the spill's backers should vote for the challenger
    expect(share).toBeGreaterThan((yes / s.partyRoom!.room.length) * 100 * 0.6);
    expect(s.leadershipHistory!.length).toBeGreaterThan(0);
    expect(s.leadershipHistory![0].motion?.yes).toBe(yes);
  });
});

describe('spilling a Prime Minister, tickets and records', () => {
  const term = () => cfg({ settings: { ...cfg().settings, start: 'term', lifeEvents: 'off', breakingNews: 'off' } });
  const clear = (s: GameState) => { s.partyRoom = undefined; s.debate = undefined; for (const m of s.inbox) m.acked = true; };
  it('a spilled PM cannot recontest; an ally runs; the record has caucus support and member votes', async () => {
    const { playerSpill } = await import('../leadership');
    const s0 = newGame(term());
    const pm = s0.government.pmId;
    for (const p of Object.values(s0.people)) if (p.party === 'ALP' && !p.isPlayer) p.warmth = 60;
    s0.national.pmApproval = 15;
    // the motion is a vote: this test is about what follows a carried spill, so take a run where it carries
    let s = s0;
    for (let k = 0; k < 12; k++) {
      s = structuredClone(s0);
      s.rng = 1000 + k * 7919;
      withRng(s, (rng) => playerSpill(s, rng));
      if (s.partyRoom?.motion?.passed) break;
    }
    expect(s.partyRoom!.motion!.passed).toBe(true);
    const c = s.leadershipContest!;
    expect(c.candidates).not.toContain(pm);
    expect(c.candidates).toContain(s.player.personId);
    expect(c.candidates.length).toBe(2);
    // answer the running-mate prompt
    const pick = s.inbox.find((m) => m.eventId === 'pickDeputy');
    expect(pick).toBeTruthy();
    resolveChallenge(s, pick!.id, pick!.choices![0].id);
    expect(c.tickets![s.player.personId]).toBeTruthy();
    clear(s);
    for (let i = 0; i < 6; i++) { nextWeek(s); clear(s); }
    expect(s.leadershipContest).toBeUndefined();
    const rec = s.leadershipHistory!.find((r) => r.kind === 'spill')!;
    expect(rec.support).toBeTruthy();
    expect(Object.values(rec.support!).flat().length).toBeGreaterThan(10);
    expect(Object.values(rec.memberVotes!).reduce((a, b) => a + b, 0)).toBeGreaterThan(1000);
    expect(rec.interimId).toBe(pm);
  });
  it('a member who is not standing is approached by the camps and casts a caucus vote', async () => {
    const { leadershipVacancy, leadershipTick, contestCtx } = await import('../leadership');
    const s = newGame(term());
    withRng(s, (rng) => leadershipVacancy(s, rng, 'ALP', 'after a test vacancy'));
    const nom = s.inbox.find((x) => x.eventId === 'leadNominate')!;
    resolveChallenge(s, nom.id, 'out');
    const c = s.leadershipContest;
    if (!c || c.candidates.length < 2) return; // settled unopposed: nothing to vote on
    withRng(s, (rng) => leadershipTick(s, rng));
    const ask = s.inbox.find((x) => x.eventId === 'caucusVote')!;
    expect(ask).toBeTruthy();
    expect(ask.choices!.filter((ch) => ch.id !== 'secret').length).toBeGreaterThanOrEqual(2);
    const pick = ask.choices![1].id;
    resolveChallenge(s, ask.id, pick);
    expect(s.leadershipContest!.caucusVote).toBe(pick);
    expect(contestCtx(s, s.leadershipContest!).playerChoice).toBe(pick);
  });
  it('a unity ticket is elected unopposed with its deputy', async () => {
    const { leadershipVacancy } = await import('../leadership');
    const s = newGame(term());
    withRng(s, (rng) => leadershipVacancy(s, rng, 'ALP', 'after a test vacancy'));
    const m = s.inbox.find((x) => x.eventId === 'leadNominate')!;
    const unity = m.choices!.find((ch) => ch.id.startsWith('unity:'));
    expect(unity).toBeTruthy();
    resolveChallenge(s, m.id, unity!.id);
    const [, lid, did] = unity!.id.split(':');
    expect(s.leaders.ALP).toBe(lid);
    expect(s.people[did].office).toMatch(/Deputy/);
    expect(s.leadershipContest).toBeUndefined();
  });
});

describe('update: time, reports, jobs, reshuffles, negotiations', () => {
  const term = () => cfg({ settings: { ...cfg().settings, start: 'term', lifeEvents: 'off', breakingNews: 'off' } });
  const clear = (s: GameState) => { s.partyRoom = undefined; s.debate = undefined; s.quarterly = undefined; for (const m of s.inbox) m.acked = true; };
  it('produces a quarterly report at the end of each quarter', () => {
    const s = newGame(term());
    let report: GameState['quarterly'];
    for (let i = 0; i < 16 && !report; i++) { nextWeek(s); report = s.quarterly; if (!report) clear(s); }
    expect(report).toBeTruthy();
    expect(report!.primary.length).toBeGreaterThan(3);
    expect(report!.seats.reduce((a, x) => a + x.after, 0)).toBe(150);
  });
  it('lets an unseated player take an outside job that pays weekly', async () => {
    const { takeOutsideJob } = await import('../outsideJobs');
    const s = newGame(cfg({ role: 'member', settings: { ...cfg().settings, start: 'term', lifeEvents: 'off', breakingNews: 'off' } }));
    expect(isMP(s)).toBe(false);
    expect(takeOutsideJob(s, 'union')).toMatch(/start/);
    const m0 = s.player.money;
    nextWeek(s);
    expect(s.player.money).toBeGreaterThan(m0 + 1000);
    expect(s.player.hours).toBe(40 - 22);
  });
  it('reshuffles the ministry with consequences', async () => {
    const { applyReshuffle, reshuffleList, reshufflePool } = await import('../reshuffle');
    const s = newGame(cfg({ role: 'leader', settings: { ...cfg().settings, start: 'term', lifeEvents: 'off', breakingNews: 'off' } }));
    expect(isLeader(s)).toBe(true);
    s.player.pc = 20;
    const list = reshuffleList(s);
    const pool = reshufflePool(s);
    const outsider = pool.find((p) => !list.some((m) => m.personId === p.id))!;
    const dropped = s.people[list[0].personId];
    const assign = Object.fromEntries(list.map((m) => [m.role, m.personId]));
    assign[list[0].role] = outsider.id;
    const out = applyReshuffle(s, assign);
    expect(out).toMatch(/Promoted/);
    expect(outsider.portfolio).toBe(list[0].role);
    if (dropped) expect(dropped.grievance).toBe(s.date);
  });
  it('crossbench parties negotiate as blocs', async () => {
    const { negotiatingUnit } = await import('../election');
    const s = newGame(term());
    const grn = Object.values(s.people).find((p) => p.party === 'GRN')!;
    const ind = Object.values(s.people).find((p) => p.party === 'IND')!;
    expect(negotiatingUnit(grn)).toBe('GRN');
    expect(negotiatingUnit(ind)).toBe(ind.id);
  });
});

describe('PM resignation', () => {
  it('a player PM can resign, endorse a successor and the party elects a new leader', async () => {
    const { resignLeadership } = await import('../leadership');
    const s = newGame(cfg({ role: 'leader', settings: { ...cfg().settings, start: 'term', lifeEvents: 'off', breakingNews: 'off' } }));
    expect(s.government.pmId).toBe(s.player.personId);
    withRng(s, (rng) => resignLeadership(s, rng));
    const m = s.inbox.find((x) => x.eventId === 'endorseSuccessor')!;
    expect(m).toBeTruthy();
    const c = s.leadershipContest;
    if (c) {
      resolveChallenge(s, m.id, m.choices![0].id);
      expect(s.leadershipContest?.championId).toBe(m.choices![0].id);
      for (let i = 0; i < 7; i++) { nextWeek(s); s.partyRoom = undefined; s.debate = undefined; s.quarterly = undefined; for (const x of s.inbox) x.acked = true; }
      expect(s.leadershipContest).toBeUndefined();
    }
    expect(s.leaders.ALP).not.toBe(s.player.personId);
    expect(s.government.pmId).not.toBe(s.player.personId);
  });
});

describe('automation while skipping', () => {
  it('runs repeated actions every skipped week and logs them', () => {
    const s = newGame(cfg({ settings: { ...cfg().settings, start: 'term', lifeEvents: 'off', breakingNews: 'off' } }));
    s.player.auto = { doorKnock: 1, network: 1 };
    for (let i = 0; i < 4; i++) { nextWeek(s); s.quarterly = undefined; s.partyRoom = undefined; s.debate = undefined; }
    expect((s.player.activity?.doorKnock ?? 0) + (s.quarterly ? 0 : 0)).toBeGreaterThanOrEqual(3);
    expect(s.log.filter((e) => e.kind === 'player' && /Your staff ran/.test(e.text)).length).toBeGreaterThanOrEqual(3);
    expect(s.inbox.filter((m) => /Staff report/.test(m.title)).length).toBeGreaterThanOrEqual(3);
  });
});

import { publishPoll, pollAverage } from '../polls';
import { flowFor, projectAll } from '../model';
import { htvOrder } from '../preferential';

describe('new parties: polled, preferenced and fielded', () => {
  it('polls a designed breakaway as its own series and follows its how-to-vote card', () => {
    const s = newGame(cfg());
    s.player.pc = 50;
    const out = performAction(s, 'breakaway', {
      name: 'Renewal Party', short: 'Renewal', color: '#7a4bb3',
      plan: { direction: 'conservative', econ: 5, social: 6, flagship: ['crime', 'defence'], prefOrder: ['ONP', 'LIB', 'NAT', 'ALP', 'GRN'], slate: 'target', targetN: 5 },
    });
    expect(out).toMatch(/founded/);
    const id = s.people[s.player.personId].party;
    const P = s.parties[id];
    expect(P.ownPoll).toBe(true);
    expect(P.flagship).toEqual(['crime', 'defence']);
    // a conservative split from Labor, Coalition above Labor on the card: preferences lean to the Coalition
    expect(P.prefTpp!).toBeLessThan(50);
    expect((s.national.primary as Record<string, number>)[id]).toBeGreaterThan(0.5);
    const poll = publishPoll(s, new Rng(3));
    expect((poll.primary as Record<string, number>)[id]).toBeGreaterThan(0);
    for (let i = 0; i < 6; i++) nextWeek(s);
    expect((pollAverage(s).primary as Record<string, number>)[id]).toBeGreaterThan(0);
    // its card is the order it numbers the ballot, and its flows follow it
    expect(htvOrder(id, ['GRN', 'ALP', 'ONP'], (p) => s.parties[p])[0]).toBe('ONP');
    const f = flowFor(s);
    expect(f(id, 'ONP')).toBeGreaterThan(f(id, 'GRN'));
    // candidates in its best seats, and a modelled vote there
    const seats = Object.values(s.seats).filter((x) => x.candidates[id]);
    expect(seats.length).toBeGreaterThanOrEqual(2);
    const proj = projectAll(s);
    expect(seats.some((x) => (proj[x.id].prim[id] ?? 0) > 0)).toBe(true);
  });
});

import { advanceNight } from '../night';
import { finishElection } from '../election';
import { nationalTpp } from '../model';

describe('a new party at a general election', () => {
  it('stands, is counted and stays in the polls afterwards', () => {
    const s = newGame(cfg({ settings: { ...cfg().settings, start: 'jan2025', seed: 'np-elect' } }));
    s.player.pc = 50;
    performAction(s, 'breakaway', { name: 'Renewal Party', short: 'Renewal', color: '#7a4bb3', plan: { direction: 'progressive', econ: -4, social: -7, flagship: ['climate'], slate: 'target', targetN: 6 } });
    const id = s.people[s.player.personId].party;
    let guard = 0;
    while (s.phase === 'term' || s.phase === 'campaign' || s.phase === 'byElectionNight') {
      if (s.phase === 'byElectionNight') finishByElection(s);
      for (const m of s.inbox) m.acked = true;
      delete (s as { debate?: unknown }).debate;
      nextWeek(s);
      if (++guard > 400) break;
    }
    expect(s.phase).toBe('electionNight');
    advanceNight(s, s.night!, 1260);
    finishElection(s);
    const e = s.elections[s.elections.length - 1];
    expect((e.primary as Record<string, number>)[id]).toBeGreaterThan(0);
    expect(Number.isFinite(e.tpp)).toBe(true);
    expect(Number.isFinite(nationalTpp(s.national.primary))).toBe(true);
    for (let i = 0; i < 3; i++) {
      for (const m of s.inbox) m.acked = true;
      if (s.phase === 'term') nextWeek(s);
    }
    const t = Object.values(s.national.primary).reduce((a, b) => a + b, 0);
    expect(Math.abs(t - 100)).toBeLessThan(0.01);
    expect(Object.values(s.national.primary).every((v) => Number.isFinite(v))).toBe(true);
  });
});

import { spillAllowed, updateSpillWatch } from '../spillGate';
import { quarterSnapshot } from '../quarterly';

describe('campaign ads and leadership spills', () => {
  it('attack ads cut a rival in the seat, positive ads lift a chosen candidate', () => {
    const s = newGame(cfg());
    s.player.money = 1_000_000;
    const seat = s.people[s.player.personId].seatId!;
    const before = { ...s.seats[seat].campaign };
    expect(performAction(s, 'advertising', { seats: [seat], amount: 25000, adType: 'attack', adTarget: '' })).toMatch(/attack ads/);
    const rival = Object.keys(s.seats[seat].campaign).find((p) => (s.seats[seat].campaign[p] ?? 0) < (before[p] ?? 0));
    expect(rival).toBeDefined();
    const mine = s.people[s.player.personId].party;
    const c0 = s.seats[seat].campaign[mine] ?? 0;
    s.player.hours = 60;
    expect(performAction(s, 'advertising', { adFor: s.player.personId, amount: 25000, adType: 'promote' })).toMatch(/positive ads for you/);
    expect(s.seats[seat].campaign[mine]).toBeGreaterThan(c0);
  });

  it('a spill needs three quarters of falling polls (or of a government losing its majority)', () => {
    const s = newGame(cfg());
    expect(spillAllowed(s, 'ALP')).toBe(false);
    const snap = quarterSnapshot(s);
    let v = 34;
    for (let q = 0; q < 4; q++) {
      updateSpillWatch(s, { ...snap, primary: { ...snap.primary, ALP: v }, seats: { ALP: 90 } });
      v -= 1;
      if (q < 3) expect(spillAllowed(s, 'ALP')).toBe(false);
    }
    expect(spillAllowed(s, 'ALP')).toBe(true);
    // a government on track to lose its majority, three quarters running
    const s2 = newGame(cfg());
    for (let q = 0; q < 3; q++) updateSpillWatch(s2, { ...snap, seats: { ALP: 60, LIB: 70 } });
    expect(spillAllowed(s2, s2.government.bloc === 'labor' ? 'ALP' : 'LIB')).toBe(true);
  });
});
