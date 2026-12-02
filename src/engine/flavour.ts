// Small moments of political life: the sausage sizzle, the footy final, the talkback call. Each is a
// choice with a modest, sensible effect on how the player is seen locally, in the party and beyond.
import { msg, news, player, isMP, skill, clamp } from './helpers';
import { fullName } from './people';
import { SEAT_BY_ID } from './model';
import { OUTLETS } from '../data/names';
import { isCoalition } from '../data/parties';
import type { GameState } from './types';
import type { Rng } from './rng';

export interface FlavourDef {
  id: string;
  scandal?: boolean;
  weight: (s: GameState) => number;
  fire: (s: GameState, rng: Rng) => void;
}

const freq = (s: GameState) => ({ off: 0, low: 0.45, normal: 1, high: 2 })[s.settings.flavour ?? 'normal'] * (s.settings.events === 'low' ? 0.8 : s.settings.events === 'high' ? 1.2 : 1);
const seatName = (s: GameState) => SEAT_BY_ID[player(s).seatId ?? '']?.name ?? 'your area';
const ask = (s: GameState, id: string, title: string, body: string, choices: { id: string; label: string; hint?: string }[], data: Record<string, unknown> = {}) =>
  msg(s, { from: s.chiefOfStaffId, title, body, kind: 'challenge', choices, eventId: id, data });
const tired = (s: GameState, n: number) => (s.player.energy = Math.max(0, s.player.energy - n));
const colleague = (s: GameState, rng: Rng) => {
  const me = player(s);
  const pool = Object.values(s.people).filter((p) => p.alive && !p.retired && !p.isPlayer && p.kind === 'politician' && p.party === me.party && (p.seatId || p.senate));
  return pool.length ? rng.pick(pool) : undefined;
};
const opponent = (s: GameState, rng: Rng) => {
  const me = player(s);
  const mine = isCoalition(me.party) ? 'COAL' : me.party;
  const pool = Object.values(s.people).filter((p) => p.alive && !p.retired && !p.isPlayer && p.kind === 'politician' && p.seatId && (isCoalition(p.party) ? 'COAL' : p.party) !== mine && ['ALP', 'LIB', 'LNP', 'NAT', 'GRN', 'CLP'].includes(p.party));
  return pool.length ? rng.pick(pool) : undefined;
};

export const FLAVOUR_EVENTS: FlavourDef[] = [
  {
    id: 'fvSizzle',
    weight: (s) => 0.018 * freq(s),
    fire: (s) =>
      ask(s, 'fvSizzle', 'The sausage sizzle', `The local hardware store's charity sausage sizzle in ${seatName(s)} has a camera crew waiting. The question everyone asks: where do the onions go?`, [
        { id: 'top', label: 'Onions on top, like a normal person', hint: 'Safe and relatable' },
        { id: 'under', label: 'Onions under the sausage, for safety', hint: 'Sensible; a little dull' },
        { id: 'fork', label: 'Ask for a fork and a plate', hint: 'Could become a meme' },
      ]),
  },
  {
    id: 'fvFooty',
    weight: (s) => 0.014 * freq(s),
    fire: (s) =>
      ask(s, 'fvFooty', 'Grand final day', `The local club from ${seatName(s)} has made the grand final for the first time in eleven years. The whole town will be there.`, [
        { id: 'go', label: 'Wear the scarf and stand with the crowd', hint: '−10 energy; local goodwill' },
        { id: 'post', label: 'Post a photo in the colours' },
        { id: 'work', label: 'Stay in the office: there is policy to read' },
      ]),
  },
  {
    id: 'fvTalkback',
    weight: (s) => 0.015 * freq(s),
    fire: (s, rng) => {
      const outlet = rng.pick(OUTLETS).name;
      ask(s, 'fvTalkback', 'Talkback wants you on', `The morning host on ${outlet} radio wants you on air tomorrow, live, with callers. It could be a chance to cut through, or a long ten minutes.`, [
        { id: 'go', label: 'Go on live and take the calls', hint: 'Charisma decides how it goes' },
        { id: 'prerecord', label: 'Offer a short pre-recorded chat' },
        { id: 'decline', label: 'Decline politely' },
      ], { outlet });
    },
  },
  {
    id: 'fvLetter',
    weight: (s) => (isMP(s) ? 0.016 * freq(s) : 0.006),
    fire: (s) =>
      ask(s, 'fvLetter', 'A handwritten letter', 'An 84-year-old pensioner has written by hand: her payments were cut in an administrative mix-up and nobody at the agency will call her back.', [
        { id: 'fix', label: 'Ring the agency yourself and sort it out', hint: '−6 energy; a story she will tell everyone' },
        { id: 'office', label: 'Ask your electorate office to handle it' },
        { id: 'form', label: 'Send the standard reply' },
      ]),
  },
  {
    id: 'fvBirthday',
    weight: (s) => 0.012 * freq(s),
    fire: (s, rng) => {
      const c = colleague(s, rng);
      if (!c) return;
      ask(s, 'fvBirthday', `${fullName(c)} turns 50`, `${fullName(c)} is having a party for their 50th on Saturday night. Half the party room will be there, and so will the gossip.`, [
        { id: 'go', label: 'Go, bring a good bottle and stay late', hint: '−6 energy; a friend made' },
        { id: 'card', label: 'Send a card and a call' },
        { id: 'skip', label: 'Skip it' },
      ], { personId: c.id });
    },
  },
  {
    id: 'fvOpEd',
    weight: (s) => (isMP(s) ? 0.01 * freq(s) : 0),
    fire: (s, rng) => {
      const o = opponent(s, rng);
      if (!o) return;
      ask(s, 'fvOpEd', 'A bipartisan op-ed', `${fullName(o)} (${s.parties[o.party]?.short ?? o.party}) suggests you co-write an opinion piece on mental health services in the regions. Your whip will not love it.`, [
        { id: 'write', label: 'Write it together', hint: 'Integrity up; loyalty down a little' },
        { id: 'own', label: 'Write your own piece on the subject instead' },
        { id: 'no', label: 'Decline' },
      ], { personId: o.id });
    },
  },
  {
    id: 'fvFunRun',
    weight: (s) => 0.011 * freq(s),
    fire: (s) =>
      ask(s, 'fvFunRun', 'The charity fun run', 'The children\'s hospital fun run is on Sunday. Organisers would love a local MP at the start line, in running gear.', [
        { id: 'run', label: 'Run the whole thing', hint: '−15 energy' },
        { id: 'start', label: 'Fire the starting gun and cheer' },
        { id: 'donate', label: 'Donate $500 and send apologies', hint: '−$500' },
      ]),
  },
  {
    id: 'fvKaraoke',
    weight: (s) => {
      const m = new Date(s.date + 'T00:00:00Z').getUTCMonth();
      return isMP(s) && m === 11 && !s.flags[`karaoke${s.date.slice(0, 4)}`] ? 0.3 * Math.min(1, freq(s)) : 0;
    },
    fire: (s) => {
      s.flags[`karaoke${s.date.slice(0, 4)}`] = true;
      ask(s, 'fvKaraoke', 'The Christmas party', 'The end-of-year party in the building has a karaoke machine, and your colleagues are chanting your name.', [
        { id: 'sing', label: 'Belt out a power ballad', hint: 'Charisma decides' },
        { id: 'duet', label: 'Drag a rival from the other side into a duet' },
        { id: 'leave', label: 'Slip out early' },
      ]);
    },
  },
  {
    id: 'fvSandwich',
    weight: (s) => 0.008 * freq(s),
    fire: (s) =>
      ask(s, 'fvSandwich', 'A sandwich in your honour', `A café in ${seatName(s)} has named a sandwich after you. It has beetroot, pineapple and a fried egg. The local paper wants a photo of you eating it.`, [
        { id: 'eat', label: 'Eat it on camera and love it' },
        { id: 'tweak', label: 'Suggest a better recipe, good-naturedly' },
        { id: 'pass', label: 'Thank them, but no photo' },
      ]),
  },
  {
    id: 'fvMentor',
    weight: (s) => 0.009 * freq(s),
    fire: (s) =>
      ask(s, 'fvMentor', 'A young member asks for help', 'A 22-year-old branch member wants you to mentor them through their first council campaign. They are keen, a little chaotic, and very online.', [
        { id: 'yes', label: 'Take them under your wing', hint: '−5 energy; networking and party goodwill' },
        { id: 'coffee', label: 'One coffee and some advice' },
        { id: 'no', label: 'Too busy right now' },
      ]),
  },
];

export const FLAVOUR_RESOLVERS: Record<string, (s: GameState, rng: Rng, choice: string, data: Record<string, unknown>) => string> = {
  fvSizzle: (s, rng, c) => {
    const st = s.player.stats;
    if (c === 'top') {
      st.localPopularity += 2;
      st.popularity += 1;
      return 'Onions on top. Nobody noticed anything, which is the point.';
    }
    if (c === 'under') {
      st.localPopularity += 1;
      return 'Onions under. A columnist called it "the most sensible thing said this week".';
    }
    st.recognition += 5;
    if (rng.chance(0.55)) {
      st.popularity -= 2;
      news(s, { outlet: rng.pick(OUTLETS).name, headline: `${fullName(player(s))} eats a sausage sizzle with a knife and fork`, tone: 'bad', about: [s.player.personId] });
      return 'The knife-and-fork photo is everywhere. You are a meme now.';
    }
    st.popularity += 1;
    return 'You laughed it off and the clip went round for the right reasons.';
  },
  fvFooty: (s, _rng, c) => {
    const st = s.player.stats;
    if (c === 'go') {
      tired(s, 10);
      st.localPopularity += 4;
      return 'You were in the crowd, scarf on, when the siren went. Half the town has a photo with you.';
    }
    if (c === 'post') {
      st.localPopularity += 1;
      return 'Your post got a few hundred likes, and a few comments asking why you were not there.';
    }
    st.localPopularity -= 2;
    return 'You missed it. The club president noticed.';
  },
  fvTalkback: (s, rng, c, d) => {
    const st = s.player.stats;
    if (c === 'go') {
      const good = rng.chance(0.35 + skill(s, 'charisma') * 0.05);
      st.recognition += 4;
      if (good) {
        st.popularity += 3;
        return `You were sharp and warm on ${d.outlet}. A caller said you were "the first one who actually answered the question".`;
      }
      st.popularity -= 2;
      return 'A caller asked a question you could not answer, and the host let the silence run.';
    }
    if (c === 'prerecord') {
      st.recognition += 1;
      return 'A tidy, forgettable interview. Safe.';
    }
    return 'You passed. The host mentioned on air that you had declined.';
  },
  fvLetter: (s, _rng, c) => {
    const st = s.player.stats;
    if (c === 'fix') {
      tired(s, 6);
      st.localPopularity += 3;
      st.integrity += 1;
      return 'It took an hour on hold, but her payments are restored. She has told her whole street.';
    }
    if (c === 'office') {
      st.localPopularity += 1;
      return 'Your office sorted it within the week.';
    }
    st.localPopularity -= 1;
    return 'She wrote back, unimpressed by the form letter.';
  },
  fvBirthday: (s, _rng, c, d) => {
    const p = s.people[d.personId as string];
    if (c === 'go') {
      tired(s, 6);
      if (p) p.warmth = clamp(p.warmth + 12, -100, 100);
      s.player.stats.partyLoyalty += 2;
      return `You stayed until the speeches were over. ${p ? fullName(p) : 'They'} won't forget it.`;
    }
    if (c === 'card') {
      if (p) p.warmth = clamp(p.warmth + 4, -100, 100);
      return 'A card and a call. Appreciated.';
    }
    if (p) p.warmth = clamp(p.warmth - 4, -100, 100);
    return 'You gave it a miss. Someone noted who was not there.';
  },
  fvOpEd: (s, _rng, c, d) => {
    const st = s.player.stats;
    const p = s.people[d.personId as string];
    if (c === 'write') {
      st.integrity += 3;
      st.partyLoyalty -= 3;
      st.recognition += 2;
      if (p) p.warmth = clamp(p.warmth + 15, -100, 100);
      return 'The joint piece ran in the weekend papers. Readers liked it; your whip did not.';
    }
    if (c === 'own') {
      st.recognition += 1;
      return 'Your own piece ran online. Fine, if unremarkable.';
    }
    return 'You declined. The idea quietly died.';
  },
  fvFunRun: (s, rng, c) => {
    const st = s.player.stats;
    if (c === 'run') {
      tired(s, 15);
      st.popularity += 1;
      st.localPopularity += 2;
      if (rng.chance(0.15)) {
        st.recognition += 4;
        return 'You finished, red-faced, and the photo of you collapsing over the line went national.';
      }
      return 'You finished in a respectable time and raised money for the hospital.';
    }
    if (c === 'start') {
      st.localPopularity += 1;
      return 'You fired the gun and cheered the runners home.';
    }
    s.player.money = Math.max(0, s.player.money - 500);
    return 'Your donation was thanked in the program.';
  },
  fvKaraoke: (s, rng, c) => {
    const st = s.player.stats;
    if (c === 'sing') {
      if (rng.chance(0.3 + skill(s, 'charisma') * 0.05)) {
        st.partyLoyalty += 3;
        st.recognition += 2;
        return 'You brought the house down. It is all anyone talks about in the corridors.';
      }
      st.recognition += 3;
      return 'You missed the key change by a mile. The video is in every staffer group chat.';
    }
    if (c === 'duet') {
      st.integrity += 1;
      st.recognition += 2;
      return 'A cross-party duet. Even the press gallery smiled.';
    }
    return 'You left before the microphones came out. Wise, perhaps.';
  },
  fvSandwich: (s, _rng, c) => {
    const st = s.player.stats;
    if (c === 'eat') {
      st.localPopularity += 2;
      st.recognition += 1;
      return 'You ate the whole thing. The café has sold out of it every day since.';
    }
    if (c === 'tweak') {
      st.localPopularity += 1;
      return 'Your version, with less pineapple, is now on the menu as "the amended bill".';
    }
    return 'You thanked them warmly. No photo, no story.';
  },
  fvMentor: (s, _rng, c) => {
    const st = s.player.stats;
    if (c === 'yes') {
      tired(s, 5);
      s.player.skillXp.networking = (s.player.skillXp.networking ?? 0) + 2;
      st.partyLoyalty += 2;
      return 'You have a protégé of sorts. The branch has noticed.';
    }
    if (c === 'coffee') {
      s.player.skillXp.networking = (s.player.skillXp.networking ?? 0) + 1;
      return 'One long coffee, and a lot of good advice.';
    }
    return 'You were too busy. They found someone else.';
  },
};
