import { describe, it, expect, afterAll } from 'vitest';
import { newGame, type CreatorConfig } from '../setup';
import { nextWeek } from '../tick';
import { SKILLS } from '../../data/creator';
import { randomAvatar } from '../people';
import { Rng } from '../rng';
import { applyJurisdiction } from '../jurisdiction';
import { switchParliament, ensureOthers, otherDates } from '../switch';
import { SEATS } from '../model';
import { JUR } from '../jur';
import { nswText } from '../terms';

const cfg = (): CreatorConfig => ({
  first: 'Sam', last: 'Mover', gender: 'Female', age: 40, heritage: 'Anglo-Australian', religion: 'No religion', sexuality: 'Heterosexual',
  state: 'NSW', seatId: 'wyong', avatar: randomAvatar(new Rng(1), 'Female', 40),
  backgrounds: ['battler'], skills: Object.fromEntries(SKILLS.map((s) => [s.id, 5])) as CreatorConfig['skills'],
  party: 'ALP', faction: 'left', role: 'leader', beliefs: [{ id: 'medicare', strength: 6 }],
  values: { pragmatism: 5, ambition: 5, boldness: 5, spin: 5 },
  settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'term', jurisdiction: 'nsw', seed: 'mv' },
});

describe('moving between parliaments', () => {
  afterAll(() => applyJurisdiction('federal'));

  it('a NSW Premier quits for a federal seat, and later comes home to a parliament that moved on', () => {
    applyJurisdiction('nsw');
    const s = newGame(cfg());
    expect(s.people[s.government.pmId].isPlayer).toBe(true);
    expect(s.parties.ALP.name).toBe('New South Wales Labor');
    for (let i = 0; i < 6; i++) nextWeek(s);
    const fed = switchParliament(s, 'federal', 'parramatta', 'ALP');
    expect(JUR.id).toBe('federal');
    expect(SEATS.length).toBe(150);
    expect(fed.date).toBe(s.date);
    expect(fed.parties.ALP.name).toBe('Australian Labor Party');
    const me = fed.people[fed.player.personId];
    expect(me.seatId).toBe('parramatta');
    expect(fed.seats.parramatta.candidates.ALP).toBe(me.id);
    expect(me.history.some((h) => h.jur === 'nsw' && /New South Wales Labor/.test(h.text))).toBe(true);
    expect(fed.others?.nsw?.settings.jurisdiction).toBe('nsw');
    expect(fed.others?.vic?.settings.jurisdiction).toBe('vic');
    expect(fed.electionDate).toBe('2028-05-20');
    for (let i = 0; i < 20; i++) nextWeek(fed);
    const back = switchParliament(fed, 'nsw', 'gosford', 'ALP');
    expect(JUR.id).toBe('nsw');
    expect(back.date).toBe(fed.date);
    expect(back.others?.federal?.settings.jurisdiction).toBe('federal');
    expect(back.others?.federal?.date).toBe(back.date);
    // the Premier's job went to someone else while we were away
    expect(back.people[back.government.pmId].isPlayer).toBeFalsy();
    const me2 = back.people[back.player.personId];
    expect(me2.seatId).toBe('gosford');
    expect(back.seats.wyong.memberId).not.toBe(me2.id);
    expect(nswText('Leader of the New South Wales Labor')).toBe('Leader of New South Wales Labor');
  });

  it('both parliaments run on one calendar, week by week', () => {
    applyJurisdiction('nsw');
    const s = newGame({ ...cfg(), role: 'candidate', seatId: 'parramatta' });
    const fed = ensureOthers(s).federal!;
    expect(JUR.id).toBe('nsw');
    expect(fed.settings.jurisdiction).toBe('federal');
    expect(Object.keys(fed.seats).length).toBe(150);
    for (let i = 0; i < 8; i++) nextWeek(s);
    expect(JUR.id).toBe('nsw');
    expect(SEATS.length).toBe(93);
    expect(s.others!.federal!.date).toBe(s.date);
    expect(s.others!.vic!.date).toBe(s.date);
    expect(s.news.some((n) => /Federal: /.test(n.headline))).toBe(true);
    const dates = otherDates(s);
    expect(dates.some((d) => d.date === '2028-05-20')).toBe(true);
  });
});
