import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { nationOf, nationWeekly, takeFocus, playerSchools, FOCUSES, addVolunteers, ECON_LEVELS } from '../nation';
import { performAction } from '../actions';

const cfg = (role: string) => ({ first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'unaligned', role, beliefs: [{ id: 'socialDemocracy', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed: 'nation' } } as unknown as CreatorConfig);

describe('the political screen', () => {
  it('pays 10 political capital a week, trickles volunteers in, and keeps the economy on its ladder', () => {
    const s = newGame(cfg('backbencher'));
    const rng = new Rng(7);
    s.player.pc = 0;
    s.player.volunteers = 0;
    for (let i = 0; i < 52; i++) nationWeekly(s, rng);
    expect(s.player.pc).toBeGreaterThanOrEqual(400);
    expect(s.player.volunteers).toBeLessThanOrEqual(150);
    expect(s.player.volunteers).toBeGreaterThan(20);
    const n = nationOf(s);
    expect(n.econLevel).toBeGreaterThanOrEqual(0);
    expect(n.econLevel).toBeLessThan(ECON_LEVELS.length);
    expect(n.factions).toHaveLength(3);
  });
  it('focuses cost capital, pay out, and lapse when it runs out', () => {
    const s = newGame(cfg('backbencher'));
    const school = playerSchools(s)[0];
    const f = FOCUSES.find((x) => x.school === school.id)!;
    s.player.pc = 10;
    expect(takeFocus(s, f.id)).toMatch(/political capital/);
    s.player.pc = 30;
    expect(takeFocus(s, f.id)).toBeNull();
    expect(s.player.pc).toBe(5);
    expect(nationOf(s).focuses).toHaveLength(1);
    const other = FOCUSES.find((x) => x.school === school.id && x.id !== f.id)!;
    s.player.pc = 100;
    nationOf(s).focusBest = { [f.id]: 2 };
    // three slots: a second focus fits, and a fourth does not
    expect(takeFocus(s, other.id)).toBeNull();
    nationOf(s).focuses.push({ id: 'x1', since: s.date }, { id: 'x2', since: s.date });
    nationOf(s).focusBest = { [f.id]: 2, [other.id]: 2 };
    const third = FOCUSES.find((x) => x.school === school.id && x.id !== f.id && x.id !== other.id)!;
    expect(takeFocus(s, third.id)).toMatch(/drop one/);
  });
  it('volunteers are capped below the leadership, and recruiting is slow', () => {
    const s = newGame(cfg('backbencher'));
    s.player.volunteers = 149;
    addVolunteers(s, 40, true);
    expect(s.player.volunteers).toBe(150);
    s.player.volunteers = 10;
    s.player.hours = 60;
    s.player.energy = 100;
    performAction(s, 'volunteers');
    expect(s.player.volunteers).toBeLessThanOrEqual(14);
  });
  it('records where the player went', () => {
    const s = newGame(cfg('backbencher'));
    s.player.hours = 60;
    s.player.energy = 100;
    s.player.money = 1e6;
    performAction(s, 'doorKnock');
    expect(s.player.trail?.length).toBe(1);
    expect(s.player.trail?.[0].seatId).toBe('aston');
  });
});

import { startProject, takeDecision, decisionsWeekly, nationAdj, PROJECTS } from '../decisions';
import { upgradeFocus, focusDaysToUpgrade, focusPrereq } from '../nation';
import { addDays } from '../setup';

describe('projects, decisions and focus levels', () => {
  it('a national project costs money while built and pays out when finished', () => {
    const s = newGame(cfg('backbencher'));
    s.government.pmId = s.player.personId;
    s.player.pc = 500;
    expect(startProject(s, 'ports')).toBeNull();
    expect(nationAdj(s).spending).toBeGreaterThan(0);
    const d = PROJECTS.find((p) => p.id === 'ports')!;
    s.date = addDays(s.date, d.days + 1);
    decisionsWeekly(s, new Rng(2));
    expect(nationOf(s).projects![0].finished).toBe(true);
    expect(nationAdj(s).revenue).toBeGreaterThan(0);
  });
  it('decisions have cooldowns, and backbenchers cannot take government ones', () => {
    const s = newGame(cfg('backbencher'));
    s.player.pc = 500;
    s.player.money = 1e6;
    expect(takeDecision(s, 'relief')).toMatch(/Only the/);
    expect(takeDecision(s, 'mediaTour')).toBeNull();
    expect(takeDecision(s, 'mediaTour')).toMatch(/Available again/);
  });
  it('a focus levels up after sixty days, and unlocks the next in its branch at Level II', () => {
    const s = newGame(cfg('backbencher'));
    s.player.pc = 1000;
    const school = playerSchools(s)[0];
    const [a, b] = FOCUSES.filter((x) => x.school === school.id);
    expect(focusPrereq(b.id)?.id).toBe(a.id);
    expect(takeFocus(s, a.id)).toBeNull();
    const f = nationOf(s).focuses[0];
    expect(focusDaysToUpgrade(s, f)).toBe(60);
    expect(upgradeFocus(s, a.id)).toMatch(/Ready in/);
    s.date = addDays(s.date, 61);
    expect(upgradeFocus(s, a.id)).toBeNull();
    expect(nationOf(s).focuses[0].level).toBe(2);
    nationOf(s).focuses = [];
    expect(takeFocus(s, b.id)).toBeNull();
  });
});

import { nationalFocusWeekly, startNationalFocus, treeOf, focusState, nfocus, NFOCUS } from '../nationalFocus';

describe('the national focus tree', () => {
  it('the AI government works through its own tree when the player does not lead', () => {
    const s = newGame(cfg('backbencher'));
    const rng = new Rng(4);
    for (let i = 0; i < 60; i++) {
      s.date = addDays(s.date, 7);
      nationalFocusWeekly(s, rng);
    }
    expect(treeOf(s).done.length).toBeGreaterThan(2);
  });
  it('only the head of government chooses; exclusive paths rule each other out', () => {
    const s = newGame(cfg('backbencher'));
    s.player.pc = 1000;
    expect(startNationalFocus(s, 'mandate')).toMatch(/Only the/);
    s.government.pmId = s.player.personId;
    expect(startNationalFocus(s, 'progressive')).toMatch(/above/);
    expect(startNationalFocus(s, 'mandate')).toBeNull();
    s.date = addDays(s.date, 92);
    nationalFocusWeekly(s, new Rng(1));
    expect(treeOf(s).done).toContain('mandate');
    expect(startNationalFocus(s, 'progressive')).toBeNull();
    expect(focusState(s, 'conservative')).toBe('excluded');
  });
});

describe('later terms', () => {
  it('open after enough of the first term, or on re-election; focuses take three or six months', () => {
    const s = newGame(cfg('backbencher'));
    expect(nfocus('mandate')!.days).toBe(91);
    expect(nfocus('energySuper')!.days).toBe(182);
    const t = treeOf(s);
    expect(focusState(s, 'secondTerm')).toBe('locked');
    t.done = NFOCUS.filter((f) => !f.term).slice(0, 10).map((f) => f.id);
    expect(focusState(s, 'secondTerm')).toBe('available');
    expect(focusState(s, 'thirdTerm')).toBe('locked');
    expect(NFOCUS.filter((f) => f.term === 2).length).toBe(25);
    expect(NFOCUS.filter((f) => f.term === 3).length).toBe(24);
  });
});

describe('a change of government', () => {
  it('resets the ideology branch but keeps the economic, industry and domestic work', () => {
    const s = newGame(cfg('backbencher'));
    const t = treeOf(s);
    t.done = ['mandate', 'progressive', 'econStatement', 'domestic'];
    s.government.party = s.government.party === 'ALP' ? 'LIB' : 'ALP';
    expect(treeOf(s).done.sort()).toEqual(['domestic', 'econStatement']);
  });
});
