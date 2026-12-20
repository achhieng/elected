// 2.10: blocs that move. The largest party of a side leads it; the largest party outside the
// government is the official opposition; a party leader can join a bloc, leave for the crossbench or
// found a new one; and a crossbench party that outgrows a side takes it over.
import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar, fullName } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import type { JurId } from '../jur';
import { SEATS, SEAT_BY_ID } from '../model';
import { isLeader, govLeadParty, oppLeadParty, govPoll, oppPoll, govLeadIds, inGovernment } from '../helpers';
import { resolveChallenge } from '../events';
import { performAction } from '../actions';
import { blocTable, joinBloc, formBloc, blocMoveBlock, refreshOpposition, setBloc } from '../blocs';
import { blocOfParty, sideName, sideLead, seatsNow, mmpBlocs } from '../mmp';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';
import { concludeFormation } from '../formation';
import type { GameState } from '../types';

const mk = (jur: JurId, party: string, role: string, seed = 'v210') => {
  applyJurisdiction(jur);
  const seatId = SEATS[3].id;
  return newGame({
    first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'None', sexuality: 'Heterosexual',
    state: SEAT_BY_ID[seatId].state, seatId, avatar: randomAvatar(new Rng(1), 'Female', 44), backgrounds: ['battler'],
    skills: Object.fromEntries(SKILLS.map((x) => [x.id, 6])) as CreatorConfig['skills'], party,
    newParty: { name: 'Khmer Democrats', short: 'Khmer Democrats', color: '#e84393', econ: -1, social: -2 },
    faction: '', role, beliefs: [{ id: 'medicare', strength: 6 }], values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: jur, seed } as CreatorConfig['settings'],
  } as CreatorConfig);
};
const step = (s: GameState, pick: Record<string, string> = {}) => {
  if (s.phase === 'electionNight') {
    const n = s.night!;
    let g = 0;
    while (!n.done && g++ < 300) advanceNight(s, n, n.clock + 30);
    finishElection(s);
  }
  if ((s.phase as string) === 'negotiation') {
    if (s.formation?.active) concludeFormation(s);
    else concludeNegotiation(s);
  }
  if ((s.phase as string) === 'results') {
    s.phase = 'term';
    s.night = undefined;
  }
  for (const m of s.inbox) {
    if (m.choices && !m.resolved && m.eventId) resolveChallenge(s, m.id, pick[m.eventId] ?? m.choices[m.choices.length - 1].id);
    m.acked = true;
  }
  delete (s as { debate?: unknown }).debate;
  delete (s as { partyRoom?: unknown }).partyRoom;
  s.divisions = undefined;
  s.flags.voted = s.electionDate;
  nextWeek(s);
};
const elections = (s: GameState) => s.elections.filter((e) => !e.real).length;
const line = (s: GameState) => {
  const T = blocTable(s);
  const nm = (p?: string) => (p ? s.parties[p]?.short ?? p : '-');
  return `${s.date} ${T.left.name} [${nm(T.left.lead)} leads] ${T.left.seats} · ${T.right.name} [${nm(T.right.lead)} leads] ${T.right.seats} · crossbench ${T.cross.map((p) => `${nm(p)} ${T.held[p] ?? 0}`).join(', ') || '-'} | PM ${fullName(s.people[s.government.pmId])} (${nm(s.people[s.government.pmId]?.party)}) · Opposition ${fullName(s.people[s.government.oppLeaderId])} (${nm(s.people[s.government.oppLeaderId]?.party)})`;
};
afterAll(() => applyJurisdiction('federal'));

it('as each parliament stands, the usual parties lead: nothing changes until someone outgrows them', () => {
  for (const jur of ['no', 'se', 'dk', 'fi', 'kh', 'nz'] as JurId[]) {
    const s = mk(jur, 'ALP', 'candidate');
    const held = seatsNow(s);
    expect(sideLead(held, 'left')).toBe('ALP');
    expect(sideLead(held, 'right')).toBe('LIB');
    const usualGov = s.government.bloc === 'labor' ? 'ALP' : 'LIB';
    expect(govLeadParty(s)).toBe(usualGov);
    expect(oppLeadParty(s)).toBe(usualGov === 'ALP' ? 'LIB' : 'ALP');
    expect(govPoll(s)).toBe(usualGov === 'ALP' ? 'ALP' : 'COAL');
    expect(oppPoll(s)).toBe(usualGov === 'ALP' ? 'COAL' : 'ALP');
    const opp = s.government.oppLeaderId;
    for (let i = 0; i < 6; i++) step(s);
    expect(s.government.oppParty).toBeUndefined();
    if (jur !== 'kh') expect(s.government.oppLeaderId === opp || s.people[s.government.oppLeaderId]?.party === oppLeadParty(s)).toBe(true);
  }
  // and outside bloc politics the helpers are the old rule exactly
  const f = mk('federal', 'ALP', 'candidate');
  expect(govLeadIds(f)).toEqual(f.government.bloc === 'labor' ? ['ALP'] : ['LIB', 'LNP', 'NAT', 'CLP']);
  expect(inGovernment(f, 'ALP')).toBe(f.government.bloc === 'labor');
}, 240000);

it('kh: a new party outgrows the opposition, leads it, and then governs', () => {
  const s = mk('kh', 'NEW', 'leader');
  // a new party in a one-party state starts in the opposition bloc
  expect(blocOfParty('NEW')).toBe('left');
  expect(sideName('left')).toBe('Democratic Opposition');
  expect(blocMoveBlock(s)).toBeNull();
  // it can leave for the crossbench; a second move has to wait
  expect(joinBloc(s, 'none')).toMatch(/crossbench/);
  expect(blocOfParty('NEW')).toBe('none');
  expect(blocMoveBlock(s)).toMatch(/weeks ago/);
  performAction(s, 'contestAll', {});
  const boost = (v: number) => {
    const pr = s.national.primary as Record<string, number>;
    const d = v - pr.NEW;
    pr.NEW = v;
    pr.COAL = Math.max(5, pr.COAL - d);
  };
  // out-polling Candlelight (which has no seats either) makes it the official opposition before any election
  for (let i = 0; i < 4; i++) {
    boost(30);
    step(s, { localContest: 'all', slatePlan: 'all' });
  }
  expect(s.government.oppParty).toBe('NEW');
  expect(s.people[s.government.oppLeaderId].isPlayer).toBe(true);
  expect(s.people[s.player.personId].office).toBe('Leader of the Opposition');
  let g = 0;
  while (elections(s) === 0 && g++ < 200) {
    boost(38);
    step(s, { localContest: 'all', slatePlan: 'all' });
  }
  console.log('2028', line(s));
  // from the crossbench, with more seats than the whole opposition bloc, it took that side over
  const T = blocTable(s);
  expect(blocOfParty('NEW')).toBe('left');
  expect(T.left.lead).toBe('NEW');
  expect(s.people[s.government.oppLeaderId].isPlayer).toBe(true);
  expect(oppLeadParty(s)).toBe('NEW');
  expect(oppPoll(s)).toBe('NEW');
  // Candlelight, with no seats, leads nothing
  expect(s.people[s.government.oppLeaderId].party).not.toBe('ALP');
  // found a bloc under a new name: it replaces the opposition side, and the small parties follow
  for (let i = 0; i < 14; i++) {
    boost(50);
    step(s);
  }
  s.player.pc = Math.max(s.player.pc, 20);
  const out = formBloc(s, new Rng(5), 'Khmer Democratic Alliance');
  console.log(out);
  expect(sideName('left')).toBe('Khmer Democratic Alliance');
  expect(s.blocNames?.left).toBe('Khmer Democratic Alliance');
  expect(blocTable(s).left.lead).toBe('NEW');
  g = 0;
  while (elections(s) === 1 && g++ < 300) {
    boost(56);
    step(s, { slatePlan: 'all', localContest: 'all' });
  }
  console.log('2033', line(s));
  // its bloc won: the largest party's leader is Prime Minister, whatever the party
  expect(s.government.bloc).toBe('labor');
  expect(s.government.party).toBe('NEW');
  expect(s.people[s.government.pmId].isPlayer).toBe(true);
  expect(govLeadParty(s)).toBe('NEW');
  expect(govPoll(s)).toBe('NEW');
  expect(govLeadIds(s)).toEqual(['NEW']);
  expect(inGovernment(s, 'NEW')).toBe(true);
  expect(inGovernment(s, 'ALP')).toBe(false);
  expect(s.people[s.government.oppLeaderId].party).toBe('LIB');
  // and it governs: a year and a half of Budgets, bills and Question Time without a fault
  for (let i = 0; i < 80; i++) step(s);
  expect(s.people[s.government.pmId].party).toBe('NEW');
  expect(isLeader(s)).toBe(true);
}, 600000);

it('dk: when Liberal Alliance outgrows Venstre it leads the Blue Bloc', () => {
  const s = mk('dk', 'ALP', 'candidate', 'v210-dk');
  expect(blocTable(s).right.lead).toBe('LIB');
  const pr = s.national.primary as Record<string, number>;
  let g = 0;
  while (elections(s) === 0 && g++ < 260) {
    pr.LA = 19;
    pr.COAL = 5;
    step(s);
  }
  console.log('dk', line(s));
  const T = blocTable(s);
  expect((T.held.LA ?? 0) > (T.held.LIB ?? 0)).toBe(true);
  expect(T.right.lead).toBe('LA');
  // its leader heads the bloc: Prime Minister if the Blue Bloc governs, Leader of the Opposition if not
  if (s.government.bloc === 'coalition') {
    expect(s.government.party).toBe('LA');
    expect(s.people[s.government.pmId].party).toBe('LA');
  } else {
    expect(oppLeadParty(s)).toBe('LA');
    expect(s.people[s.government.oppLeaderId].party).toBe('LA');
  }
  // the game runs on under the new lead, through another year
  for (let i = 0; i < 52; i++) step(s);
  expect(blocTable(s).right.lead).toBe('LA');
}, 600000);

it('se: a party leader moves between the blocs and the crossbench', () => {
  const s = mk('se', 'CEN', 'leader', 'v210-se');
  const B0 = mmpBlocs();
  const was = blocOfParty('CEN');
  expect(B0.left.includes('CEN') || B0.right.includes('CEN') || was === 'none').toBe(true);
  // a party in Cabinet cannot walk out mid-term; Centre is outside it
  if ([s.government.party, ...(s.government.partners ?? [])].includes('CEN')) expect(blocMoveBlock(s)).toMatch(/Cabinet/);
  else {
    const to = was === 'none' ? 'left' : 'none';
    joinBloc(s, to);
    expect(blocOfParty('CEN')).toBe(to);
    // support given from the floor ends when the party leaves the government's side
    const mine = new Set(SEATS.filter((d) => s.seats[d.id].holder === 'CEN').map((d) => s.seats[d.id].memberId));
    if (to !== (s.government.bloc === 'labor' ? 'left' : 'right')) expect((s.government.confidence ?? []).some((id) => mine.has(id))).toBe(false);
  }
  // only a leader decides
  const t = mk('se', 'CEN', 'candidate', 'v210-se2');
  expect(blocMoveBlock(t)).toMatch(/leader/);
  // the engine's own moves keep the tables in step
  setBloc(t, 'CEN', 'right');
  expect(mmpBlocs().right).toContain('CEN');
  refreshOpposition(t);
  expect(t.government.oppParty).toBeUndefined();
  for (let i = 0; i < 10; i++) step(t);
}, 240000);
