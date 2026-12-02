import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { treeOf, nationalFocusWeekly, startCont, CONT_UNLOCK, CONT, NFOCUS } from '../nationalFocus';
import { NATION_EVENTS, fireNationEvent } from '../nationEvents';
import { resolveChallenge } from '../events';
import { protegeLimit } from '../career';
import { player } from '../helpers';

const cfg = (role: string) => ({ first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'unaligned', role, beliefs: [{ id: 'socialDemocracy', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed: 'nation' } } as unknown as CreatorConfig);

describe('the focus tree', () => {
  it('pops out a completion notice whoever governs, and opens continuous focuses after ten', () => {
    const s = newGame(cfg('backbencher'));
    const t = treeOf(s);
    t.done = NFOCUS.slice(0, CONT_UNLOCK - 1).map((f) => f.id);
    const next = NFOCUS.find((f) => !t.done.includes(f.id) && !f.req && !f.any && !f.excl)!;
    t.active = { id: next.id, since: '2020-01-01', done: s.date };
    nationalFocusWeekly(s, new Rng(2));
    const m = s.inbox.find((x) => x.data?.focusDone);
    expect(m?.popup).toBe(true);
    expect(treeOf(s).done.length).toBe(CONT_UNLOCK);
    // the AI government picks a continuous focus for itself
    nationalFocusWeekly(s, new Rng(3));
    expect(treeOf(s).cont).toBeTruthy();
    // the player cannot choose when not leading
    expect(startCont(s, CONT[0].id)).toMatch(/Only the/);
  });
});

describe('jurisdiction events', () => {
  it('the head of government decides; otherwise the government responds and the player is told', () => {
    const s = newGame(cfg('backbencher'));
    const e = NATION_EVENTS.find((x) => x.id === 'neNursesStrike')!;
    fireNationEvent(s, new Rng(1), e);
    const m = s.inbox[0];
    expect(m.popup).toBe(true);
    expect(m.data?.neChoice).toBeTruthy();
    // now the player leads
    const s2 = newGame(cfg('leader'));
    s2.government.pmId = s2.player.personId;
    s2.player.pc = 100;
    fireNationEvent(s2, new Rng(1), NATION_EVENTS.find((x) => x.id === 'neLithium')!);
    const c = s2.inbox[0];
    expect(c.kind).toBe('challenge');
    expect(resolveChallenge(s2, c.id, 'share')).toMatch(/royalties/);
    expect(s2.player.pc).toBeLessThan(100);
  });
});

describe('protégés', () => {
  it('grow with rank: five as an MP, fifty as leader', () => {
    const s = newGame(cfg('backbencher'));
    expect(protegeLimit(s)).toBe(5);
    const l = newGame(cfg('leader'));
    expect(protegeLimit(l)).toBe(50);
    expect(player(l)).toBeTruthy();
  });
});

describe('political focuses', () => {
  it('three at once, and a dropped focus comes back at its level', async () => {
    const { nationOf, takeFocus, dropFocus, playerSchools, FOCUSES, focusSlots } = await import('../nation');
    const s = newGame(cfg('backbencher'));
    const n = nationOf(s);
    s.player.pc = 500;
    expect(focusSlots(s)).toBe(3);
    const reach = new Set(playerSchools(s).map((x) => x.id));
    const tops = FOCUSES.filter((f) => reach.has(f.school)).filter((f, i, a) => a.findIndex((x) => x.school === f.school) === i);
    const f = tops[0];
    expect(takeFocus(s, f.id)).toBeNull();
    n.focuses[0].level = 3;
    n.focusBest = { ...(n.focusBest ?? {}), [f.id]: 3 };
    dropFocus(s, f.id);
    expect(takeFocus(s, f.id)).toBeNull();
    expect(n.focuses.find((x) => x.id === f.id)?.level).toBe(3);
  });
});

describe('a new government', () => {
  it('starts in its first term, even with its predecessor’s work standing', async () => {
    const { NFOCUS, treeOf } = await import('../nationalFocus');
    const s = newGame(cfg('backbencher'));
    const t = treeOf(s);
    // the old government finished a dozen economy, industry and domestic focuses
    t.done = NFOCUS.filter((f) => !f.term && f.branch !== 'ideology').slice(0, 14).map((f) => f.id);
    expect(treeOf(s).term).toBe(2);
    s.government.party = s.government.party === 'ALP' ? 'LIB' : 'ALP';
    const n = treeOf(s);
    expect(n.done.length).toBe(14);
    expect(n.term).toBe(1);
  });
  it('has twenty-four focuses in each later term', async () => {
    const { NFOCUS } = await import('../nationalFocus');
    expect(NFOCUS.filter((f) => f.term === 2).length).toBeGreaterThanOrEqual(24);
    expect(NFOCUS.filter((f) => f.term === 3).length).toBeGreaterThanOrEqual(24);
  });
});

describe('the cabinet room', () => {
  it('a leader is asked to name the team after an election, free; three key picks a portfolio', async () => {
    const { postElectionTeam, keyPicks, reshuffleList, reshuffleBlocked, applyReshuffle, autoFill } = await import('../reshuffle');
    const s = newGame(cfg('leader'));
    s.player.hours = 0;
    s.player.pc = 0;
    postElectionTeam(s, true);
    const m = s.inbox[0];
    expect(m.eventId).toBe('formTeam');
    expect(reshuffleBlocked(s)).toBeNull();
    const list = reshuffleList(s);
    const cur = Object.fromEntries(list.map((x) => [x.role, x.personId]));
    const picks = keyPicks(s, list[0].role, cur);
    expect(picks.length).toBe(3);
    expect(new Set(picks.map((x) => x.p.id)).size).toBe(3);
    const filled = autoFill(s, cur);
    expect(new Set(Object.values(filled).filter(Boolean)).size).toBe(Object.values(filled).filter(Boolean).length);
    expect(applyReshuffle(s, filled)).toMatch(/Factional balance/);
    expect(s.player.pc).toBe(0);
  });
  it('anyone else is told who is on the new front bench', async () => {
    const { postElectionTeam } = await import('../reshuffle');
    const s = newGame(cfg('backbencher'));
    postElectionTeam(s, false);
    expect((s.inbox[0].data?.mpCards as string[]).length).toBeGreaterThan(3);
  });
});
