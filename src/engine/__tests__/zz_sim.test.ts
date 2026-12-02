import { it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { withRng } from '../helpers';
import { resolveDivisions } from '../legislation';
import { finishByElection } from '../byelection';
it('AI legislation passes and fails at sensible rates', () => {
  const out: string[] = [];
  for (const seed of ['a', 'b', 'c']) {
    const s = newGame({
      first: 'T', last: 'P', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual', state: 'VIC', seatId: 'aston', avatar: randomAvatar(new Rng(1), 'Female', 40),
      backgrounds: ['battler', 'union'], skills: Object.fromEntries(SKILLS.map((k) => [k.id, 5])) as CreatorConfig['skills'], party: 'ALP', faction: 'left', role: 'candidate', beliefs: [{ id: 'socialDemocracy', strength: 6 }],
      values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 }, settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'federal', seed },
    } as CreatorConfig);
    for (let i = 0; i < 52; i++) {
      if (s.divisions && !s.divisions.results) withRng(s, (rng) => resolveDivisions(s, rng, {}));
      s.divisions = undefined; s.quarterly = undefined; s.annualReport = undefined; s.partyRoom = undefined; s.debate = undefined;
      if (s.phase === 'byElectionNight') finishByElection(s);
      nextWeek(s);
    }
    const law = s.bills.filter((b) => b.stage === 'assent');
    const def = s.bills.filter((b) => b.stage === 'defeated');
    out.push(...def.filter((b) => b.government).map((b) => `  DEF ${b.party} ${b.title} house ${b.house?.ayes}-${b.house?.noes} senate ${b.senate?.ayes ?? "-"}-${b.senate?.noes ?? "-"} whips ${JSON.stringify(b.whips)}`), ...law.filter((b) => !b.government).map((b) => `  PMB LAW ${b.party} ${b.title} house ${b.house?.ayes}-${b.house?.noes} whips ${JSON.stringify(b.whips)}`));
    out.push(`${seed}: ${law.length} law (${law.filter((b) => b.government).length} gov), ${def.length} defeated (${def.filter((b) => b.government).length} gov) | ${law.slice(0, 4).map((b) => b.title).join('; ')}`);
    expect(law.length).toBeGreaterThan(0);
  }
});
