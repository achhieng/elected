import { it, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { registerSystems } from '../electoral';
import { termsText } from '../terms';
import { finishByElection } from '../byelection';
import { advanceNight } from '../night';
import { finishElection, concludeNegotiation } from '../election';

const AU = /\b(TAFE|Preselected|preselected|Legislative Council|ALP|LNP|Labor|UNSW|Macquarie University|Hobart|Darwin|Queensland|New South Wales|NSW|Tasmania|state premier|National Conference|Federal Council|Australian(?! National University))\b/;
it('a New Zealand game has no Australian party bodies, institutions or places in its text', () => {
  registerSystems(null);
  applyJurisdiction('nz');
  const found: Record<string, number> = {};
  for (const [party, seed] of [['ALP', 'a'], ['LIB', 'b'], ['GRN', 'c'], ['ACTNZ', 'd'], ['ONP', 'e'], ['TPM', 'f']] as const) {
    const cfg: CreatorConfig = {
      first: 'Test', last: 'Player', gender: 'Female', age: 40, heritage: 'New Zealander', religion: 'No religion', sexuality: 'Heterosexual',
      state: 'NI', seatId: 'nelson', avatar: randomAvatar(new Rng(1), 'Female', 40),
      backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
      party, faction: '', role: 'backbencher', beliefs: [{ id: 'medicare', strength: 6 }],
      values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
      settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'nz', seed: 'scan' + seed },
    };
    const s = newGame(cfg);
    for (let i = 0; i < 160; i++) {
      for (const m of s.inbox) { m.acked = true; }
      delete (s as { debate?: unknown }).debate;
      if (s.phase === 'byElectionNight') finishByElection(s);
      if (s.phase === 'electionNight') { advanceNight(s, s.night!, 1560); finishElection(s); if ((s.phase as string) === 'negotiation') concludeNegotiation(s); s.phase = 'term'; }
      if (s.conference) delete s.conference;
      nextWeek(s);
    }
    const texts: string[] = [];
    for (const n of s.news ?? []) texts.push(n.headline, (n as { body?: string }).body ?? '');
    for (const l of s.log ?? []) texts.push(l.text);
    for (const m of s.inbox) texts.push(m.title, m.body, ...(m.choices ?? []).map((c) => c.label + ' ' + (c.hint ?? '')));
    for (const p of Object.values(s.people)) texts.push(p.education ?? '', p.occupation ?? '', p.birthplace ?? '', p.office ?? '', ...(p.history ?? []).map((h) => h.text));
    for (const p of Object.values(s.parties)) texts.push(p.name, p.blurb, ...(p.factions ?? []).map((f) => f.name));
    for (const t of texts) {
      if (!t) continue;
      const out = termsText('nz', t);
      const m = out.match(AU);
      if (m) {
        const key = out.slice(Math.max(0, m.index! - 40), m.index! + 50);
        found[key] = (found[key] ?? 0) + 1;
      }
    }
  }
  expect(Object.keys(found)).toEqual([]);
}, 600000);
