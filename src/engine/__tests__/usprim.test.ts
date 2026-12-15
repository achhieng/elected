import { it, afterAll, expect } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { finishByElection } from '../byelection';
import { concludeNegotiation } from '../election';
import { openings, myPRace, enterRace, campaignAct } from '../usPrimary';
import { resolveChallenge } from '../events';
import { termsText } from '../terms';

const cfg = (): CreatorConfig => ({
  first: 'Test', last: 'Player', gender: 'Female', age: 44, heritage: 'Anglo-American', religion: 'Catholic', sexuality: 'Heterosexual',
  state: 'PA', seatId: 'pa-3', avatar: randomAvatar(new Rng(1), 'Female', 44),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'prog', role: 'backbencher', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'us', seed: 'us-seed' },
});
afterAll(() => applyJurisdiction('federal'));
it('runs the 2026 primaries', () => {
  applyJurisdiction('us');
  const s = newGame(cfg());
  let entered = false;
  let nights = 0;
  for (let i = 0; i < 100 && s.date < '2026-11-01'; i++) {
    if (s.phase === 'byElectionNight') finishByElection(s);
    if ((s.phase as string) === 'negotiation') concludeNegotiation(s);
    for (const m of s.inbox) {
      if (m.choices && !m.resolved && m.eventId) resolveChallenge(s, m.id, m.choices[0].id);
      m.acked = true;
    }
    delete (s as { debate?: unknown }).debate;
    delete (s as { partyRoom?: unknown }).partyRoom;
    s.divisions = undefined;
    if (s.usPrim?.night) { nights++; s.usPrim.night = undefined; }
    if (s.usPrim && !entered && s.date > '2025-12-10') {
      const sen = s.usPrim.races.find((r) => r.office === 'senate' && r.st === 'PA' && r.party === 'ALP');
      const anyR = sen ?? s.usPrim.races.find((r) => r.office === 'governor' && r.st === 'PA' && r.party === 'ALP');
      if (anyR) enterRace(s, new Rng(3), anyR.id);
      entered = true;
    }
    if (myPRace(s)) {
      s.player.hours = 60; s.player.energy = 100; s.player.money += 300000;
      for (const a of ['turnout', 'rally', 'fundraise', 'ads'] as const) campaignAct(s, new Rng(i), a);
    }
    nextWeek(s);
  }
  const texts = [...s.inbox.map((m) => m.title + ' | ' + m.body), ...s.news.map((n) => n.headline), ...s.log.map((l) => l.text)].map((x) => termsText('us', x));
  const bad = /Sydney|Melbourne|Brisbane|Perth|Adelaide|Canberra|AEST|Labor\b|Coalition|Premier|Liberal|Nationals|Greens Party|pre-?selection|One Nation|Westminster|fortnight|\bMP\b|Senate ticket|ALP|LNP|by-election|Commonwealth/;
  const hits = [...new Set(texts.filter((x) => bad.test(x)))];
  expect(hits).toEqual([]);
  const pr = s.usPrim!;
  const done = pr.races.filter((r) => r.winner);
  expect(done.length).toBeGreaterThan(40);
});
