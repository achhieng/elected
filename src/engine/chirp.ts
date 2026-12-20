// Chirper: short posts from the people who talk about politics for a living. Pollsters drop their
// numbers, journalists break stories, pundits argue about what it all means and put questions to the
// leaders, and politicians (the player included) have their say. Posts can be liked and re-chirped.
import { ownPollParties, pollKeys } from './newParty';
import { POLLSTERS } from '../data/names';
import { ISSUES } from '../data/parties';
import { COAL_SHORT, JUR, type JurId } from './jur';
import { fullName } from './people';
import { player, skill, clamp } from './helpers';
import type { GameState, Poll } from './types';
import type { Rng } from './rng';

export interface Chirp {
  id: string;
  author: string;
  date: string;
  text: string;
  kind: 'poll' | 'news' | 'take' | 'question' | 'politician' | 'player';
  likes: number;
  rechirps: number;
  replies: number;
  poll?: { pollster: string; sample: number; alp: number; coal: number; grn: number; onp: number; tpp: number; dTpp?: number; rows?: [string, number, string][] };
  /** a Pollygram post shared to Chirper */
  gramId?: string;
  /** a re-chirp: the original chirp */
  rechirpOf?: string;
  /** a reply in a conversation: the chirp it answers */
  replyTo?: string;
}

export interface ChirpState {
  posts: Chirp[];
  followers: Record<string, number>;
  following: string[];
  liked: string[];
  seq: number;
  /** how many times the player has chirped this week */
  week?: { date: string; n: number };
}

export interface ChirpAcct {
  key: string;
  name: string;
  handle: string;
  bio: string;
  kind: 'pundit' | 'pollster' | 'journalist' | 'politician';
  color: string;
  personId?: string;
  verified: boolean;
}

export const PUNDITS: { id: string; name: string; handle: string; bio: string; color: string }[] = [
  { id: 'swingometer', name: 'Swingometer AU', handle: 'swingometerAU', bio: 'Pendulums, preferences and too much coffee. Not affiliated with any party.', color: '#7b4fd6' },
  { id: 'marginal', name: 'The Marginal Seat', handle: 'themarginalseat', bio: 'Seat-by-seat analysis. If it’s within 2%, we’re watching it.', color: '#1f8a8a' },
  { id: 'insider', name: 'Canberra Insider', handle: 'cbrinsider', bio: 'Corridor whispers from the building. Usually right.', color: '#334155' },
  { id: 'tpp', name: 'Two-Party Preferred', handle: 'twopartypref', bio: 'Poll aggregation and plain-English explainers.', color: '#c2410c' },
  { id: 'bush', name: 'Bush Telegraph', handle: 'bushtelegraph', bio: 'Politics from beyond the capital cities.', color: '#65803a' },
  { id: 'wonk', name: 'Policy Wonk Oz', handle: 'policywonkoz', bio: 'Costings, budgets and the fine print nobody reads.', color: '#0e7490' },
  { id: 'elexdata', name: 'Election Data AU', handle: 'elexdataAU', bio: 'Numbers first. Hot takes second.', color: '#b45309' },
];

const home = (s: GameState) => (s.settings.jurisdiction ?? 'federal') as JurId;

export function chirpOf(s: GameState): ChirpState {
  s.chirp = s.chirp ?? { posts: [], followers: {}, following: [], liked: [], seq: 0 };
  return s.chirp;
}

const handleFrom = (t: string) => t.replace(/[^A-Za-z0-9]/g, '');

export function chirpAcct(s: GameState, key: string): ChirpAcct | undefined {
  if (key.startsWith('pundit:')) {
    const p = PUNDITS.find((x) => x.id === key.slice(7));
    return p ? { key, name: p.name, handle: `@${p.handle}`, bio: p.bio, kind: 'pundit', color: p.color, verified: true } : undefined;
  }
  if (key.startsWith('pollster:')) {
    const name = key.slice(9);
    return { key, name, handle: `@${handleFrom(name)}`, bio: `Official account of ${name}. Fieldwork, methodology and the latest numbers.`, kind: 'pollster', color: '#0f766e', verified: true };
  }
  const p = s.people[key];
  if (!p) return undefined;
  if (p.kind === 'journalist') return { key, name: fullName(p), handle: `@${handleFrom(p.first[0] + p.last)}`, bio: `${p.outlet ? `${p.outlet} ` : ''}political reporter. Tips: DMs open.`, kind: 'journalist', color: '#475569', personId: p.id, verified: true };
  return { key, name: fullName(p), handle: `@${handleFrom(p.first + p.last)}${p.seatId || p.senate ? 'MP' : ''}`, bio: p.office ? `${p.office}. ${s.parties[p.party]?.short ?? ''}` : `${s.parties[p.party]?.short ?? ''}${p.seatId ? ' MP' : ''}`, kind: 'politician', color: '#1d4ed8', personId: p.id, verified: !!(p.seatId || p.senate) };
}

export function chirpFollowers(s: GameState, key: string): number {
  const c = chirpOf(s);
  if (c.followers[key] === undefined) {
    let h = 0;
    for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const r = (h % 1000) / 1000;
    const a = chirpAcct(s, key);
    const p = a?.personId ? s.people[a.personId] : undefined;
    const lead = p && Object.values(s.leaders).includes(p.id);
    const base = a?.kind === 'pundit' ? 60000 : a?.kind === 'pollster' ? 45000 : a?.kind === 'journalist' ? 35000 : lead ? 120000 : p?.isPlayer ? 300 : p?.office ? 15000 : 2500;
    c.followers[key] = Math.round(base * (0.5 + r));
  }
  return c.followers[key];
}

function add(s: GameState, rng: Rng, author: string, text: string, kind: Chirp['kind'], extra: Partial<Chirp> = {}, boost = 1): Chirp {
  const c = chirpOf(s);
  const f = chirpFollowers(s, author);
  const likes = Math.max(1, Math.round(f * rng.range(0.004, 0.03) * boost));
  const post: Chirp = { id: `ch${++c.seq}`, author, date: s.date, text, kind, likes, rechirps: Math.round(likes * rng.range(0.08, 0.3)), replies: Math.round(likes * rng.range(0.03, 0.15)), ...extra };
  c.posts.unshift(post);
  if (c.posts.length > 500) c.posts.length = 500;
  c.followers[author] = f + Math.max(0, Math.round(likes * rng.range(0.02, 0.08)));
  return post;
}

const r1 = (x: number) => Math.round(x);

/** Each week: new polls, the week's stories, pundits' takes and questions, and a few politicians. */
export function chirpWeekly(s: GameState, rng: Rng) {
  const weekAgo = new Date(new Date(s.date).getTime() - 7 * 864e5).toISOString().slice(0, 10);
  const cs = COAL_SHORT[JUR.id];
  const fresh: Poll[] = (s.polls ?? []).filter((p) => p.date > weekAgo && p.date <= s.date);
  const all = s.polls ?? [];
  for (const p of fresh.slice(-3)) {
    const prev = [...all].reverse().find((x) => x.pollster === p.pollster && x.date < p.date);
    const d = prev ? p.tpp - prev.tpp : undefined;
    // abroad the poll is read party by party under each party's own letters, with no two-party figure
    const rows: [string, number, string][] | undefined = JUR.noTpp
      ? pollKeys(s)
          .filter((k) => k !== 'IND' && k !== 'OTH')
          .map((k): [string, number, string] => {
            const slot = k === 'COAL' ? 'LIB' : k;
            const pt = s.parties[slot];
            const sh = pt?.short ?? k;
            return [pt?.abbr ?? (sh.length <= 4 ? sh : sh.slice(0, 3).toUpperCase()), (p.primary as Record<string, number>)[k] ?? 0, slot];
          })
          .filter((r) => s.parties[r[2]] && r[1] >= 0.5)
          .sort((a, b) => b[1] - a[1])
      : undefined;
    const text0 = `📊 NEW POLL: ${p.pollster} (n=${p.sample.toLocaleString()})\nALP ${r1(p.primary.ALP)} · ${cs} ${r1(p.primary.COAL)} · GRN ${r1(p.primary.GRN)} · ONP ${r1(p.primary.ONP)}${ownPollParties(s).filter((k) => (p.primary as Record<string, number>)[k] !== undefined).map((k) => ` · ${s.parties[k].short.toUpperCase()} ${r1((p.primary as Record<string, number>)[k])}`).join('')}\n2PP: ALP ${r1(p.tpp)}${d !== undefined && Math.round(d) !== 0 ? ` (${d > 0 ? '+' : '−'}${Math.abs(Math.round(d))})` : ''} – ${cs} ${100 - r1(p.tpp)}`;
    const text = rows ? `📊 NEW POLL: ${p.pollster} (n=${p.sample.toLocaleString()})\n${rows.slice(0, 10).map((r) => `${r[0]} ${r1(r[1])}`).join(' · ')}` : text0;
    add(s, rng, `pollster:${p.pollster}`, text, 'poll', { poll: { pollster: p.pollster, sample: p.sample, alp: p.primary.ALP, coal: p.primary.COAL, grn: p.primary.GRN, onp: p.primary.ONP, tpp: p.tpp, dTpp: d, rows: rows?.slice(0, 8) } }, 1.2);
  }
  // pundits read the numbers
  const latest = all.slice(-4);
  if (latest.length) {
    const avg = latest.reduce((a, p) => a + p.tpp, 0) / latest.length;
    const gov = s.government.bloc === 'labor' ? 'Labor' : COAL_SHORT[JUR.id];
    const govTpp = s.government.bloc === 'labor' ? avg : 100 - avg;
    const pm = s.people[s.government.pmId];
    const opp = s.people[s.government.oppLeaderId];
    const takes = [
      `Poll average this week: ALP ${avg.toFixed(1)}–${(100 - avg).toFixed(1)} on the two-party vote. ${govTpp >= 52 ? `${gov} comfortably ahead.` : govTpp >= 50 ? `${gov} narrowly ahead. Plenty of seats in play.` : `${gov} behind. That's a change-of-government number if it holds.`}`,
      `Thread 🧵 Why the ${gov} primary matters more than the 2PP right now. 1/`,
      `${govTpp < 50 ? 'Fourth' : 'Another'} poll with ${govTpp >= 50 ? gov : 'the opposition'} in front. At some point a trend is a trend.`,
      `Preference flows are doing a LOT of work for ${avg >= 50 ? 'Labor' : cs} in these numbers. Watch the minor-party vote.`,
      `Hot take: the polls are underestimating the independents again. Seats-wise, that's where the next election is decided.`,
      pm ? `Is ${fullName(pm)} in trouble? Approval ${s.national.pmApproval.toFixed(0)}%. ${s.national.pmApproval < 40 ? 'That is dangerous territory for a leader.' : 'Not yet.'}` : 'Leadership watch: quiet week.',
      opp ? `Question for ${fullName(opp)}: what exactly is the alternative plan on ${rng.pick(ISSUES).name.toLowerCase()}? Still waiting.` : 'Quiet week in the opposition.',
      pm ? `Question for ${fullName(pm)}: when will ${rng.pick(ISSUES).name.toLowerCase()} actually improve for ordinary families?` : 'Questions remain.',
      `Seat to watch this week: one swing of ${rng.int(2, 6)}% and the pendulum tips about ${rng.int(6, 18)} seats.`,
      `The budget numbers don't add up and everyone in the building knows it. Costings please.`,
    ];
    const n = s.phase === 'campaign' ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const text = rng.pick(takes);
      add(s, rng, `pundit:${rng.pick(PUNDITS).id}`, text, /\?/.test(text) ? 'question' : 'take');
    }
  }
  // journalists break the week's stories
  const reporters = Object.values(s.people).filter((p) => p.kind === 'journalist' && p.alive && !p.retired);
  const news = (s.news ?? []).filter((n) => n.date > weekAgo && !/^(Social media|Chirper)/.test(n.outlet) && !n.headline.startsWith('⁠')).slice(0, 3);
  for (const n of news) {
    const j = reporters.find((r) => r.outlet === n.outlet) ?? (reporters.length ? rng.pick(reporters) : undefined);
    if (!j) break;
    add(s, rng, j.id, `${rng.pick(['NEW:', 'EXCLUSIVE:', 'BREAKING:', ''])} ${n.headline}${rng.chance(0.5) ? ' More to come.' : ''}`.trim(), 'news');
  }
  // the conversation: reporters put questions to the leaders, pundits answer the reporters
  const pmP = s.people[s.government.pmId];
  const oppP = s.people[s.government.oppLeaderId];
  if (reporters.length && (pmP || oppP)) {
    const j = rng.pick(reporters);
    const who = rng.chance(0.6) && pmP ? pmP : oppP ?? pmP!;
    const iss = rng.pick(ISSUES).name.toLowerCase();
    const q = add(
      s,
      rng,
      j.id,
      rng.pick([
        `Asked ${fullName(who)} at today's press conference whether ${iss} will get better this year. Answer: "We're getting on with the job." Make of that what you will.`,
        `Three times today ${fullName(who)} was asked about ${iss}. Three non-answers.`,
        `${fullName(who)} on ${iss} this morning: "I'm not going to engage in hypotheticals." It's not hypothetical for the people living it.`,
        `Doorstop with ${fullName(who)}: confident on ${iss}, less so on the polls. Asked about the leadership: "100% focused on the job."`,
      ]),
      'question',
      {},
      1.1,
    );
    // a pundit and another reporter join in
    const reply1 = rng.pick([
      `Exactly this. The ${iss} numbers are the ones that move votes, and nobody in the building wants to own them.`,
      `To be fair, nobody has a clean answer on ${iss}. But "getting on with the job" isn't one either.`,
      `This is the story of the term in one exchange.`,
      `Watch the marginals. That non-answer will be in an attack ad by Friday.`,
    ]);
    add(s, rng, `pundit:${rng.pick(PUNDITS).id}`, reply1, 'take', { replyTo: q.id });
    const j2 = reporters.find((r) => r.id !== j.id);
    if (j2 && rng.chance(0.6)) add(s, rng, j2.id, rng.pick([`Same answer we got at our briefing. The line is clearly coming from the leader's office.`, `Sources tell me the ${iss} announcement has been pushed back again.`, `Worth noting: the backbench is far less relaxed about ${iss} than the frontbench.`]), 'news', { replyTo: q.id });
  }
  // politicians have their say
  const mps = Object.values(s.people).filter((p) => p.alive && !p.retired && !p.isPlayer && p.kind === 'politician' && (p.seatId || p.senate));
  for (let i = 0; i < (s.phase === 'campaign' ? 3 : 2) && mps.length; i++) {
    const p = rng.chance(0.4) ? s.people[rng.pick(Object.values(s.leaders))] ?? rng.pick(mps) : rng.pick(mps);
    if (!p || p.isPlayer) continue;
    const iss = rng.pick(ISSUES).name.toLowerCase();
    add(s, rng, p.id, rng.pick([`Proud of the work we're doing on ${iss}. More to come.`, `The other side has no plan on ${iss}. None.`, `Great to be out in ${p.seatId ? 'my electorate' : 'the community'} today talking ${iss}.`, `Every family I meet raises ${iss}. We hear you.`, `Big week in Parliament. Here's what it means for ${iss} 👇`]), 'politician');
  }
}

/** The player's social media post goes up on Chirper too. */
export function chirpFromSocial(s: GameState, rng: Rng, text: string, roll: number) {
  return add(s, rng, player(s).id, text, 'player', {}, clamp(0.5 + roll / 5, 0.3, 3));
}

/** A Pollygram post shared to Chirper. */
export function chirpGram(s: GameState, rng: Rng, gramId: string, caption: string) {
  return add(s, rng, player(s).id, `New on Pollygram 📸 ${caption}`, 'player', { gramId }, 1.1);
}

/** Lines the player can chirp at any time (three a week). */
export function chirpLines(s: GameState): string[] {
  const party = s.parties[player(s).party]?.short ?? 'we';
  const iss = ISSUES.map((i) => i.name.toLowerCase());
  const k = new Date(s.date).getTime() / 864e5;
  const pick = (n: number) => iss[Math.floor(k + n) % iss.length];
  return [
    `Spent the week listening to locals on ${pick(1)}. The message is clear and I'm taking it to Parliament.`,
    `${party} has a plan for ${pick(2)}. The other side has slogans.`,
    `Grateful to every volunteer who gave up their weekend. You are the heart of this campaign ❤️`,
    `Question nobody in government will answer: when will ${pick(3)} get better for working families?`,
    `Good policy beats good politics. Every time.`,
    `If you've got a problem with a government agency, my office is here to help. Just call.`,
  ];
}

/** The player chirps one of the prepared lines (a few followers, likes by media skill). */
export function playerChirp(s: GameState, rng: Rng, text: string): string {
  const c = chirpOf(s);
  if (!c.week || c.week.date !== s.date) c.week = { date: s.date, n: 0 };
  if (c.week.n >= 3) return 'You have chirped three times this week. Your staff suggest giving it a rest.';
  c.week.n++;
  const roll = skill(s, 'media') * 0.5 + rng.normal(0, 1.5);
  const p = add(s, rng, player(s).id, text, 'player', {}, clamp(0.6 + roll / 6, 0.3, 2.5));
  s.player.stats.recognition += roll > 5 ? 1 : 0;
  return `Chirped. ${p.likes.toLocaleString()} likes so far.`;
}

export function toggleChirpLike(s: GameState, id: string) {
  const c = chirpOf(s);
  const p = c.posts.find((x) => x.id === id);
  if (!p) return;
  if (c.liked.includes(id)) {
    c.liked = c.liked.filter((x) => x !== id);
    p.likes = Math.max(0, p.likes - 1);
  } else {
    c.liked.push(id);
    p.likes++;
  }
}

export function rechirp(s: GameState, id: string) {
  const c = chirpOf(s);
  const p = c.posts.find((x) => x.id === id);
  const me = player(s).id;
  if (!p || p.rechirpOf || c.posts.some((x) => x.rechirpOf === id && x.author === me)) return;
  p.rechirps++;
  c.posts.unshift({ ...p, id: `ch${++c.seq}`, author: me, date: s.date, rechirpOf: id, likes: 0, rechirps: 0, replies: 0 });
}

export function toggleChirpFollow(s: GameState, key: string) {
  const c = chirpOf(s);
  if (c.following.includes(key)) c.following = c.following.filter((x) => x !== key);
  else {
    c.following.push(key);
    c.followers[key] = chirpFollowers(s, key) + 1;
  }
}

/** Every account on Chirper. */
export function chirpAccounts(s: GameState): string[] {
  const out = [...PUNDITS.map((p) => `pundit:${p.id}`), ...POLLSTERS.map((p) => `pollster:${p.name}`)];
  for (const p of Object.values(s.people)) if (p.alive && !p.retired && (p.kind === 'journalist' || (p.kind === 'politician' && (p.seatId || p.senate || p.isPlayer)))) out.push(p.id);
  return out;
}
void home;
