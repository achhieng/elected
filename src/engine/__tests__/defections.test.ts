import { describe, it, expect } from 'vitest';
import { newGame, addDays, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { registerSystems } from '../electoral';
import { threatenToQuit, quitParty, courtIndependent, foundParty, floorCrossers, DEFECTION_RESOLVERS } from '../defections';
import { startSupplyCrisis, supplyWeekly, supplyAction, supplyMoves } from '../supply';
import { makeBill, whipCheck, applyWhipRoom } from '../legislation';
import { areaOf } from '../../data/policies';
import { SEATS } from '../model';
import type { GameState, Person } from '../types';

const cfg = (role: string, party = 'ALP', seed = 'df'): CreatorConfig =>
  ({
    first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party, faction: 'unaligned', role, beliefs: [{ id: 'socialDemocracy', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed },
  }) as unknown as CreatorConfig;

function fresh(role = 'frontbencher', seed = 'df1') {
  registerSystems(null);
  applyJurisdiction('federal');
  const s = newGame(cfg(role, 'ALP', seed));
  s.phase = 'term';
  return s;
}
const labMp = (s: GameState) => SEATS.map((d) => s.people[s.seats[d.id].memberId]).find((p): p is Person => !!p && !p.isPlayer && p.party === 'ALP' && !p.portfolio && !Object.values(s.leaders).includes(p.id))!;

describe('defections and floor-crossing', () => {
  it('a minister is asked to stop a colleague quitting, and letting them go moves them to the crossbench', () => {
    const s = fresh();
    const me = s.people[s.player.personId];
    me.portfolio = me.portfolio ?? 'Health';
    const p = labMp(s);
    threatenToQuit(s, new Rng(3), p, 'the leadership');
    const m = s.inbox.find((x) => x.eventId === 'defectionThreat');
    expect(m).toBeDefined();
    expect(m!.choices!.map((c) => c.id)).toEqual(['meet', 'concede', 'promote', 'release']);
    DEFECTION_RESOLVERS.defectionThreat(s, new Rng(4), 'release', m!.data!);
    expect(p.party).toBe('IND');
    expect(s.seats[p.seatId!].holder).toBe('IND');
  });

  it('a promotion almost always keeps them', () => {
    const s = fresh();
    s.people[s.player.personId].portfolio = 'Health';
    s.player.pc = 40;
    let kept = 0;
    for (let i = 0; i < 10; i++) {
      const t = fresh('frontbencher', 'df' + i);
      t.people[t.player.personId].portfolio = 'Health';
      t.player.pc = 40;
      const p = labMp(t);
      threatenToQuit(t, new Rng(i), p, 'the leadership');
      const m = t.inbox.find((x) => x.eventId === 'defectionThreat')!;
      DEFECTION_RESOLVERS.defectionThreat(t, new Rng(i + 50), 'promote', m.data!);
      if (p.party === 'ALP') kept++;
    }
    expect(kept).toBeGreaterThanOrEqual(8);
  });

  it('floor-crossers from the player’s party raise a decision for a frontbencher', () => {
    const s = fresh();
    s.people[s.player.personId].portfolio = 'Health';
    const p = labMp(s);
    const b = makeBill(s, areaOf('health')!, {}, s.people[s.government.pmId], { government: true });
    s.bills.push(b);
    floorCrossers(s, [{ billId: b.id, ids: [p.id] }]);
    const m = s.inbox.find((x) => x.eventId === 'floorCrossers');
    expect(m).toBeDefined();
    DEFECTION_RESOLVERS.floorCrossers(s, new Rng(1), 'expel', m!.data!);
    expect(p.party).toBe('IND');
  });

  it('an independent can be courted back, and one can found a party', () => {
    const s = fresh();
    s.people[s.player.personId].portfolio = 'Health';
    const p = labMp(s);
    quitParty(s, new Rng(2), p, 'a local issue');
    p.grievance = undefined;
    p.warmth = 90;
    let back = false;
    for (let i = 0; i < 25 && !back; i++) {
      s.player.pc = 50;
      const out = courtIndependent(s, new Rng(100 + i), p.id, 'deal');
      back = p.party === 'ALP';
    }
    expect(back).toBe(true);
    expect(s.seats[p.seatId!].holder).toBe('ALP');
    quitParty(s, new Rng(5), p, 'the leadership');
    foundParty(s, new Rng(6), p);
    expect(p.party.startsWith('IP')).toBe(true);
    expect(s.parties[p.party].name.length).toBeGreaterThan(3);
    expect(s.seats[p.seatId!].holder).toBe(p.party);
  });
});

describe('the whip’s count', () => {
  it('flags a government bill a minister answers for that will fall to a few of their own, and talks bring them back', () => {
    const s = fresh();
    s.people[s.player.personId].portfolio = 'Health';
    s.player.pc = 60;
    const b = makeBill(s, areaOf('health')!, {}, s.people[s.government.pmId], { government: true });
    b.stage = 'committee';
    s.bills.push(b);
    // make the House knife-edge: three government MPs set to rebel
    const rebels = SEATS.map((d) => s.people[s.seats[d.id].memberId]).filter((p) => p && !p.isPlayer && p.party === 'ALP').slice(0, 3);
    b.rebels = [];
    for (const p of rebels) p.faction = 'rebelx';
    b.rebels.push({ party: 'ALP', faction: 'rebelx', strength: 9, from: 'Test' });
    // flip enough seats to the opposition that it would fail by a couple
    let gov = SEATS.filter((d) => s.seats[d.id].holder === 'ALP').length;
    for (const d of SEATS) {
      if (gov <= 77) break;
      const p = s.people[s.seats[d.id].memberId];
      if (s.seats[d.id].holder === 'ALP' && !p.isPlayer && !rebels.includes(p)) {
        s.seats[d.id].holder = 'LIB';
        p.party = 'LIB';
        gov--;
      }
    }
    // everyone else on the crossbench left of a hard-right bill: they all vote No
    for (const d of SEATS) {
      const p = s.people[s.seats[d.id].memberId];
      if (p && s.seats[d.id].holder !== 'ALP') {
        s.seats[d.id].holder = 'GRN';
        p.party = 'GRN';
      }
    }
    b.effect = { ...b.effect!, lean: { econ: 0.3, social: 0.3 } };
    s.divisions = { date: s.date, billIds: [b.id] };
    const room = whipCheck(s, { [b.id]: 'A' });
    expect(room).not.toBeNull();
    if (!room) return;
    expect(room.cases[0].rebels.length).toBeGreaterThan(0);
    s.divisions.whipRoom = room;
    const moves = Object.fromEntries(room.cases[0].rebels.map((r) => [`${b.id}|${r.id}`, 'promote' as const]));
    applyWhipRoom(s, new Rng(9), moves);
    expect(b.loyal?.length ?? 0).toBeGreaterThan(0);
  });
});

describe('supply', () => {
  it('a Budget blocked in the Senate starts a standoff that ends one way or another', () => {
    const s = fresh('backbencher');
    const b = makeBill(s, areaOf('health')!, {}, s.people[s.government.pmId], { government: true });
    b.budget = true;
    s.bills.push(b);
    startSupplyCrisis(s, b, 'Senate');
    expect(s.supplyCrisis?.stage).toBe('standoff');
    expect(supplyMoves(s).length).toBeGreaterThan(0);
    const rng = new Rng(4);
    for (let w = 0; w < 8 && s.supplyCrisis!.stage !== 'over'; w++) {
      s.date = addDays(s.date, 7);
      supplyWeekly(s, rng);
    }
    expect(s.supplyCrisis!.stage).toBe('over');
    expect(s.supplyCrisis!.outcome).toBeTruthy();
    expect(s.supplyCrisis!.events.length).toBeGreaterThan(5);
  });

  it('a Prime Minister who loses the Budget in the House can go to the people', () => {
    const s = fresh('leader');
    const pmId = s.government.pmId;
    const me = s.people[s.player.personId];
    if (pmId !== me.id) return;
    const b = makeBill(s, areaOf('health')!, {}, me, { government: true });
    b.budget = true;
    s.bills.push(b);
    startSupplyCrisis(s, b, 'House');
    expect(supplyMoves(s).map((m) => m.id)).toContain('election');
    supplyAction(s, new Rng(1), 'election');
    expect(s.supplyCrisis!.stage).toBe('over');
    expect(s.phase).toBe('campaign');
  });
});

describe('party discipline follows ideology', () => {
  it('members are bound when the whip follows the party line, and freer when it cuts against it', async () => {
    const { partyBind } = await import('../legislation');
    const s = fresh();
    const b = makeBill(s, areaOf('health')!, {}, s.people[s.government.pmId], { government: true });
    const alp = s.parties.ALP;
    b.effect = { ...b.effect!, lean: { econ: alp.econ / 10, social: alp.social / 10 } };
    expect(partyBind(s, 'ALP', b, 'aye')).toBeLessThan(0.35);
    b.effect = { ...b.effect!, lean: { econ: 0.9, social: 0.9 } };
    expect(partyBind(s, 'ALP', b, 'aye')).toBeGreaterThan(1.3);
    expect(partyBind(s, 'ALP', b, 'free')).toBe(1);
  });
});
