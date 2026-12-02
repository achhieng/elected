import { describe, it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { registerSystems } from '../electoral';
import { SEATS, lastFederal } from '../model';
import { concludeNegotiation } from '../election';
import { startFormation, makeOffer, openParliament, playerSide, projection, catalogue } from '../formation';
import type { GameState } from '../types';

const cfg = (seed: string): CreatorConfig =>
  ({
    first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
    backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])), party: 'ALP', faction: 'unaligned', role: 'leader', beliefs: [{ id: 'socialDemocracy', strength: 6 }],
    values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed },
  }) as unknown as CreatorConfig;

/** Turn a game into a hung parliament: Labor down to `alp` seats, the rest of its losses to independents and Greens. */
function hung(alp = 70, seed = 'fm1') {
  registerSystems(null);
  applyJurisdiction('federal');
  const s = newGame(cfg(seed));
  let n = SEATS.filter((d) => s.seats[d.id].holder === 'ALP').length;
  let i = 0;
  for (const d of SEATS) {
    if (n <= alp) break;
    const x = s.seats[d.id];
    const p = s.people[x.memberId];
    if (x.holder !== 'ALP' || !p || p.isPlayer || Object.values(s.leaders).includes(p.id)) continue;
    const to = i++ % 3 === 0 ? 'GRN' : 'IND';
    x.holder = to;
    p.party = to;
    n--;
  }
  const rec = lastFederal(s)!;
  const seats: Record<string, number> = {};
  for (const d of SEATS) seats[s.seats[d.id].holder] = (seats[s.seats[d.id].holder] ?? 0) + 1;
  rec.partySeats = seats;
  return s;
}

describe('forming a government', () => {
  it('a hung parliament opens talks; offers win over the crossbench; the new House sits', () => {
    const s = hung();
    expect(playerSide(s)).toBe('left');
    startFormation(s, new Rng(2));
    const f = s.formation!;
    expect(f.active).toBe(true);
    expect(f.units.length).toBeGreaterThan(3);
    const before = projection(s).left;
    s.player.pc = 200;
    for (const u of f.units) {
      const best = catalogue().filter((x) => !x.only).sort((a, b) => (u.wants.includes(b.issue ?? '') ? 1 : 0) - (u.wants.includes(a.issue ?? '') ? 1 : 0)).slice(0, 3).map((x) => x.id);
      makeOffer(s, u.id, 'cs', best);
    }
    expect(projection(s).left).toBeGreaterThanOrEqual(before);
    s.phase = 'negotiation' as GameState['phase'];
    concludeNegotiation(s, new Rng(3));
    expect(s.phase).toBe('results');
    expect(s.formation!.active).toBe(false);
    expect(s.firstSitting).toBeDefined();
    expect(s.firstSitting!.speakerId).toBeTruthy();
    expect(s.government.bloc).toBe('labor');
    expect(s.firstSitting!.confidence.passed).toBe(true);
    expect(s.player.promises.some((p) => /deal with/.test(p))).toBe(true);
  });

  it('a government without the numbers loses the confidence vote, and the other side is sent for or Parliament is dissolved', () => {
    const s = hung(60, 'fm2');
    startFormation(s, new Rng(5));
    // every crossbencher backs the other side
    for (const u of s.formation!.units) { u.side = 'right'; u.kind = 'cs'; }
    s.formation!.active = false;
    s.government.bloc = 'labor';
    s.government.confidence = [];
    s.government.partners = [];
    openParliament(s, new Rng(6));
    const fs = s.firstSitting!;
    expect(fs.confidence.passed).toBe(false);
    expect(['commissioned', 'dissolved']).toContain(fs.outcome);
    if (fs.outcome === 'commissioned') {
      expect(s.government.bloc).toBe('coalition');
      expect(fs.second!.passed).toBe(true);
    } else expect(s.flags.snapElection).toBe(true);
  });
});
