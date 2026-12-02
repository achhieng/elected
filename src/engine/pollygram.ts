// Pollygram: the politicians' photo-sharing network. Accounts belong to politicians in this parliament,
// to the leaders of the other parliaments (the Prime Minister and federal Opposition Leader, the
// Premiers ...), and to the parties themselves. The player's social media work turns into a post every
// third time, and canvassing sometimes ends up on the feed too. Posts can be liked; comments are
// read-only (the top few are shown).
import { ISSUES, isCoalition } from '../data/parties';
import { ATTACK, BILL_PASSED, BILL_SLAMMED, CANVASS, PARTY_POLICY_CAPTIONS, PLACES, POLICY, SELFIES, SHORTS, type PhotoTemplate, type Scene } from '../data/gramContent';
import { SEAT_LISTS } from '../data/allSeats';
import { fullName } from './people';
import { msg, player, clamp } from './helpers';
import { JUR, JURISDICTIONS, type JurId } from './jur';
import { termsText } from './terms';
import { chirpGram } from './chirp';
import type { GameState, Person } from './types';
import type { Rng } from './rng';

export type GramLayout = 'breaking' | 'policy' | 'attack' | 'candidate' | 'quote' | 'event' | 'photo' | 'selfie' | 'bill';

export interface GramComment {
  who: string;
  text: string;
  likes: number;
}

export interface GramPost {
  id: string;
  /** the account: a person in this parliament (their id), one in another ("@vic/p12"), or a party ("party:ALP") */
  authorId: string;
  date: string;
  layout: GramLayout;
  label?: string;
  kicker?: string;
  headline: string;
  accent?: string;
  sub?: string;
  caption: string;
  party: string;
  issue?: string;
  /** the subject of an attack post (an account key) */
  targetId?: string;
  /** a photo post: where it was taken, the text over it, and a colleague in a selfie */
  scene?: Scene;
  sticker?: string;
  withId?: string;
  /** a repost: the original post's id */
  repostOf?: string;
  likes: number;
  comments: GramComment[];
  commentCount: number;
}

export interface Gram {
  posts: GramPost[];
  followers: Record<string, number>;
  following: string[];
  liked: string[];
  pending: number;
  last?: { topic?: string; tone?: string; issue?: string; party?: string };
  seq: number;
}

/** An account, wherever its owner sits. */
export interface Acct {
  key: string;
  kind: 'person' | 'party';
  p?: Person;
  jur: JurId;
  party: string;
  name: string;
  handle: string;
  seat?: string;
  /** the office, in that parliament's own words (Premier, Chief Minister, Prime Minister) */
  office?: string;
  leader: boolean;
  verified: boolean;
}

const MAX_POSTS = 420;
const issueName = (id?: string) => ISSUES.find((i) => i.id === id)?.name ?? 'Cost of Living';
const home = (s: GameState) => (s.settings.jurisdiction ?? 'federal') as JurId;

export function gramOf(s: GameState): Gram {
  s.gram = s.gram ?? { posts: [], followers: {}, following: [], liked: [], pending: 0, seq: 0 };
  return s.gram;
}

const seatName = (jur: JurId, id?: string) => (id ? (SEAT_LISTS[jur] as unknown as { id: string; name: string }[]).find((d) => d.id === id)?.name : undefined);
const tag = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Resolve an account key. */
export function acct(s: GameState, key: string): Acct | undefined {
  if (key.startsWith('party:')) {
    const id = key.slice(6);
    const pt = s.parties[id];
    if (!pt) return undefined;
    return { key, kind: 'party', jur: home(s), party: id, name: pt.name, handle: `@${tag(pt.name)}`, leader: false, verified: true };
  }
  const m = /^@(\w+)\/(.+)$/.exec(key);
  const jur = (m ? m[1] : home(s)) as JurId;
  const w = m ? s.others?.[jur] : s;
  const p = w?.people[m ? m[2] : key];
  if (!w || !p) return undefined;
  const leader = Object.values(w.leaders).includes(p.id);
  const office = p.office ? termsText(jur, p.office) : undefined;
  return {
    key,
    kind: 'person',
    p,
    jur,
    party: p.party,
    name: fullName(p),
    handle: `@${tag(p.first + p.last)}${p.seatId || p.senate ? 'mp' : ''}`,
    seat: seatName(jur, p.seatId),
    office,
    leader,
    verified: !!p.seatId || !!p.senate || leader,
  };
}

/** The world an account lives in (for its party's name and so on). */
export function worldOf(s: GameState, a: Acct): GameState {
  return a.jur === home(s) ? s : (s.others?.[a.jur] as GameState) ?? s;
}

export function handleOf(s: GameState, key: string) {
  return acct(s, key)?.handle ?? '@unknown';
}

/** How many followers an account has: big for leaders and parties, modest for backbenchers. */
export function followersOf(s: GameState, key: string): number {
  const g = gramOf(s);
  if (g.followers[key] === undefined) {
    const a = acct(s, key);
    let h = 0;
    for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const r = (h % 1000) / 1000;
    const w = a ? worldOf(s, a) : s;
    const head = a?.p && w.government.pmId === a.p.id;
    const fed = a?.jur === 'federal';
    const base = a?.kind === 'party' ? 120000 : head ? (fed ? 420000 : 160000) : a?.leader ? (fed ? 150000 : 60000) : a?.p?.portfolio || a?.office ? 18000 : a?.p?.seatId || a?.p?.senate ? 3500 : a?.p?.isPlayer ? 600 : 1500;
    g.followers[key] = Math.round(base * (0.6 + r * 0.9) * (1 + (a?.p?.quality ?? 5) / 20));
  }
  return g.followers[key];
}

/** The account's bio, Instagram style, in its own parliament's words. */
export function bioOf(s: GameState, a: Acct): string[] {
  const w = worldOf(s, a);
  const party = w.parties[a.party];
  const lines: string[] = [];
  if (a.kind === 'party') {
    lines.push(party?.blurb ?? 'Official page.');
    lines.push(`Authorised by the ${party?.name ?? a.party}.`);
    return lines;
  }
  const p = a.p!;
  const head = w.government.pmId === p.id;
  const opp = w.government.oppLeaderId === p.id;
  const where = a.jur === 'federal' ? 'Australia' : JURISDICTIONS[a.jur].name;
  if (head) lines.push(`${JURISDICTIONS[a.jur].leader} of ${where}`);
  else if (opp) lines.push(a.jur === 'federal' ? 'Leader of the Opposition' : `Leader of the Opposition (${where})`);
  else if (a.office) lines.push(a.office);
  if (a.leader && party) lines.push(`Leader of ${/^the /i.test(party.name) ? '' : 'the '}${party.name}`);
  if (a.seat) lines.push(`${a.jur === 'federal' ? 'Federal Member' : 'Member'} for ${a.seat}`);
  else if (p.senate) lines.push(a.jur === 'federal' ? `Senator for ${p.senate.state}` : 'Member of the Legislative Council');
  else if (party) lines.push(`${party.short} candidate`);
  lines.push(authLine(s, a));
  return lines;
}

/** "Authorised by J. Wilson MP, Kew VIC." */
export function authLine(s: GameState, a: Acct | undefined) {
  if (!a) return '';
  const w = worldOf(s, a);
  if (a.kind === 'party') return `Authorised by the ${w.parties[a.party]?.name ?? a.party}.`;
  const p = a.p!;
  const mp = p.seatId || p.senate ? ' MP' : '';
  const st = a.jur === 'federal' ? (SEAT_LISTS.federal as unknown as { id: string; state: string }[]).find((d) => d.id === p.seatId)?.state : a.jur.toUpperCase();
  return `Authorised by ${p.first[0]}. ${p.last}${mp}${a.seat ? `, ${a.seat} ${st ?? ''}`.trimEnd() : ''}.`;
}

const COMMENTERS = ['sarahk_88', 'daveo.qld', 'mel_from_footscray', 'the_real_bazza', 'aussiemum_3', 'jonno_votes', 'linh.t', 'paddy_obrien', 'coffeeandpolicy', 'nina.writes', 'westie4life', 'brekkie_bloke', 'grace_h', 'tradie_tom', 'auntie_val', 'k_patel', 'marco.rossi', 'em_watson_', 'dr_chen', 'surfcoastsam', 'bec.in.bendigo', 'tassie_tim', 'perth_pete', 'darwin_dee'];

function comments(rng: Rng, tone: 'good' | 'mixed' | 'bad', party: string, other?: string): GramComment[] {
  const good = ['Finally someone saying it 👏', 'This is why you have my vote', 'Love this. More of it please', 'Sensible. Rare these days 🙌', 'Shared with the whole family group chat', 'Proud to have you as our local member', 'Great to meet you today!', 'Legend 🙌'];
  const mixed = ['Nice words. Now deliver it.', 'How is this going to be paid for?', 'Good start, but what about rents?', 'Will believe it when I see it 🤔', 'Better than the other lot I suppose', 'Fix the potholes on my street next pls'];
  const bad = ['Who wrote this, a focus group? 😂', 'Pure spin', `Typical ${party}`, 'Delete this', 'Ratio incoming', `${other ?? 'The other side'} did it better tbh`, 'Photo op much?'];
  const pool = tone === 'good' ? [...good, ...good, ...mixed] : tone === 'bad' ? [...bad, ...bad, ...mixed] : [...mixed, ...good, ...bad];
  return rng
    .shuffle(pool)
    .slice(0, 3)
    .map((text) => ({ who: rng.pick(COMMENTERS), text, likes: rng.int(3, 900) }))
    .sort((a, b) => b.likes - a.likes);
}

export type PostKind = 'auto' | 'canvass' | 'selfie' | 'short' | 'policy' | 'attack' | 'breaking' | 'candidate' | 'quote' | 'event' | 'billPassed' | 'billSlammed';

interface DesignIn {
  topic?: string;
  tone?: string;
  issue?: string;
  party?: string;
  kind?: PostKind;
  bill?: string;
}

/** Fill a template's placeholders. */
function fill(t: string, v: Record<string, string>) {
  return t.replace(/\{(\w+)\}/g, (_, k) => (k === 'OTHER' ? (v.other ?? '').toUpperCase() : v[k] ?? ''));
}

/** A colleague for a selfie: same party, same parliament. */
function colleagueOf(s: GameState, rng: Rng, a: Acct): string | undefined {
  const w = worldOf(s, a);
  const pool = Object.values(w.people).filter((p) => p.alive && !p.retired && p.party === a.party && p.id !== a.p?.id && (p.seatId || p.senate));
  if (!pool.length) return undefined;
  const p = rng.pick(pool);
  return a.jur === home(s) ? p.id : `@${a.jur}/${p.id}`;
}

/** Write the post: which layout, and the words on it. */
function design(s: GameState, rng: Rng, a: Acct, o: DesignIn): Omit<GramPost, 'id' | 'authorId' | 'date' | 'likes' | 'comments' | 'commentCount'> {
  const w = worldOf(s, a);
  const party = w.parties[a.party];
  const issue = o.issue ?? rng.pick(ISSUES).id;
  const iss = issueName(issue).toLowerCase();
  const otherId = o.party ?? (a.party === 'ALP' ? (a.jur === 'qld' ? 'LNP' : a.jur === 'nt' ? 'CLP' : 'LIB') : 'ALP');
  const other = w.parties[otherId];
  const otherLeader = w.leaders[otherId] ?? w.leaders[isCoalition(otherId) ? 'LIB' : 'ALP'];
  const place = rng.pick(PLACES);
  const v: Record<string, string> = { seat: a.seat ?? 'our community', issue: iss, party: party?.short ?? '', other: other?.short ?? 'the other side', place, bill: o.bill ?? 'the bill' };
  const photo = (t: PhotoTemplate, layout: 'photo' | 'selfie', withId?: string) => {
    const co = withId ? acct(s, withId)?.name ?? '' : '';
    const vv = { ...v, colleague: co };
    return { layout, scene: t.scene, sticker: t.sticker ? fill(t.sticker, vv) : undefined, headline: fill(t.sticker ?? t.caption, vv), caption: fill(t.caption, vv), party: a.party, issue, withId };
  };
  // party pages: policies, and bills passed or slammed
  if (a.kind === 'party') {
    if (o.kind === 'billPassed') {
      const [h, c] = rng.pick(BILL_PASSED);
      return { layout: 'bill', label: 'passed', headline: fill(h, v), sub: o.bill, caption: fill(c, v), party: a.party, issue };
    }
    if (o.kind === 'billSlammed') {
      const [h, c] = rng.pick(BILL_SLAMMED);
      return { layout: 'bill', label: 'slammed', headline: fill(h, v), sub: o.bill, caption: fill(c, v), party: a.party, issue };
    }
    if (rng.chance(0.3) && other) {
      const [h, sub] = rng.pick(ATTACK);
      return { layout: 'attack', headline: fill(h, v), sub: fill(sub, v), caption: `${other.short} has no plan for ${iss}. We do. #auspol`, party: a.party, issue, targetId: otherLeader ? (a.jur === home(s) ? otherLeader : `@${a.jur}/${otherLeader}`) : undefined };
    }
    const [h, acc] = rng.pick(POLICY[issue] ?? [['A better', 'plan.']]);
    return { layout: 'policy', label: party?.name ?? '', headline: h, accent: acc, sub: `Our plan for ${iss}`, caption: fill(rng.pick(PARTY_POLICY_CAPTIONS), v), party: a.party, issue };
  }
  // people: what kind of post
  let kind: PostKind = o.kind ?? 'auto';
  if (kind === 'auto') {
    if (o.tone === 'attack') kind = rng.chance(0.75) ? 'attack' : 'short';
    else if (o.tone === 'serious') kind = rng.chance(0.6) ? 'quote' : 'policy';
    else if (o.tone === 'humour') kind = rng.pick(['selfie', 'short', 'canvass', 'event']);
    else if (o.topic === 'policy') kind = rng.chance(0.6) ? 'policy' : 'breaking';
    else kind = rng.weighted(['canvass', 'short', 'selfie', 'policy', 'attack', 'breaking', 'candidate', 'quote', 'event'] as PostKind[], (k) => ({ canvass: 30, short: 15, selfie: 15, policy: 13, attack: 8, breaking: 6, candidate: 5, quote: 4, event: 4 } as Record<string, number>)[k] ?? 1);
  }
  switch (kind) {
    case 'canvass':
      return photo(rng.pick(CANVASS), 'photo');
    case 'short':
      return photo(rng.pick(SHORTS), 'photo');
    case 'selfie': {
      const co = colleagueOf(s, rng, a);
      return co ? photo(rng.pick(SELFIES), 'selfie', co) : photo(rng.pick(CANVASS), 'photo');
    }
    case 'attack': {
      if (!other) return photo(rng.pick(SHORTS), 'photo');
      const [h, sub] = rng.pick(ATTACK);
      return { layout: 'attack', headline: fill(h, v), sub: fill(sub, v), caption: `${other.short} had their chance on ${iss}. Australians deserve better. #auspol`, party: a.party, issue, targetId: otherLeader ? (a.jur === home(s) ? otherLeader : `@${a.jur}/${otherLeader}`) : undefined };
    }
    case 'quote':
      return { layout: 'quote', headline: rng.pick([`We will make ${iss} work for every family, not just the few.`, `${a.seat ?? 'Our community'} deserves a fair go on ${iss}.`, `I came into politics to fix ${iss}. That hasn’t changed.`]), caption: `A thread on ${iss}: what is broken and how we fix it. Link in bio.`, party: a.party, issue };
    case 'event':
      return { layout: 'event', kicker: rng.pick(['Community BBQ', 'Mobile office', 'Street stall', 'Town hall forum', 'Coffee with your MP']), headline: a.seat ? `See you in ${a.seat}` : 'Come and say g’day', sub: `${rng.pick(['Saturday', 'Sunday', 'Friday'])} ${rng.int(9, 11)}am · ${place}`, caption: `Come along and tell me what matters to you on ${iss}. Sausages on me 🌭`, party: a.party, issue };
    case 'policy': {
      const [h, acc] = rng.pick(POLICY[issue] ?? [['A better', 'plan.']]);
      return { layout: 'policy', label: `${a.name}’s`, headline: h, accent: acc, sub: `Our plan for ${iss}`, caption: `Our plan for ${iss} is costed, fair and ready to go. Read it at the link in bio.`, party: a.party, issue };
    }
    case 'breaking':
      return { layout: 'breaking', label: 'BREAKING', kicker: `Action on ${iss}`, headline: rng.pick([`More help for ${v.seat}`, `$${rng.int(5, 90)}m for ${v.seat}`, `New plan for ${iss}`]), caption: `Big news for ${v.seat} on ${iss} today. 📣`, party: a.party, issue };
    default:
      return { layout: 'candidate', headline: a.name, kicker: a.seat ? `${party?.short ?? ''} for ${a.seat}` : party?.name, sub: rng.pick(['Getting things done', 'Standing up for you', 'Local. Working for you.', 'Your voice, every day']), caption: `Proud to stand for ${v.seat}. Let's keep going. 💪`, party: a.party, issue };
  }
}

/** Put a post up for an account. */
export function makePost(s: GameState, rng: Rng, key: string, o: DesignIn = {}, likeBoost = 1): GramPost | undefined {
  const a = acct(s, key);
  if (!a) return undefined;
  const g = gramOf(s);
  const d = design(s, rng, a, o);
  const f = followersOf(s, key);
  const likes = Math.max(4, Math.round(f * rng.range(0.012, 0.06) * likeBoost * (d.layout === 'selfie' || d.layout === 'photo' ? 1.15 : 1)));
  const tone = likeBoost > 1.4 ? 'good' : likeBoost < 0.7 ? 'bad' : 'mixed';
  const other = d.targetId ? acct(s, d.targetId) : undefined;
  const post: GramPost = {
    ...d,
    id: `gp${++g.seq}`,
    authorId: key,
    date: s.date,
    likes,
    comments: comments(rng, tone, worldOf(s, a).parties[a.party]?.short ?? 'politicians', other ? worldOf(s, other).parties[other.party]?.short : undefined),
    commentCount: Math.round(likes * rng.range(0.02, 0.09)) + 3,
  };
  g.posts.unshift(post);
  if (g.posts.length > MAX_POSTS) g.posts.length = MAX_POSTS;
  g.followers[key] = f + Math.max(1, Math.round(likes * rng.range(0.05, 0.16)));
  return post;
}

function announce(s: GameState, post: GramPost, why: string) {
  const g = gramOf(s);
  msg(s, {
    from: s.chiefOfStaffId,
    title: 'Your Pollygram post is up',
    body: `${why} ${post.likes.toLocaleString()} likes so far, and you now have ${(g.followers[player(s).id] ?? 0).toLocaleString()} followers.`,
    kind: 'info',
    // a quiet notification, not a pop-up: the post goes up in the background
    popup: false,
    data: { gramPost: post.id, toast: `📸 Your team posted on Pollygram: ${post.likes.toLocaleString()} likes so far` },
  });
}

/**
 * After the player's social media action: a few new followers each time, and every third time a
 * designed post goes up, with likes that follow how well the action went.
 */
export function gramAfterSocial(s: GameState, rng: Rng, o: { topic?: string; tone?: string; issue?: string; party?: string }, roll: number) {
  const g = gramOf(s);
  const me = player(s);
  followersOf(s, me.id);
  g.followers[me.id] += Math.max(1, Math.round(rng.range(4, 25) * (1 + Math.max(0, roll) / 4)));
  g.last = o;
  g.pending = (g.pending ?? 0) + 1;
  if (g.pending < 3) return undefined;
  g.pending = 0;
  const post = makePost(s, rng, me.id, o, clamp(0.5 + roll / 6, 0.4, 2.6));
  if (post) announce(s, post, 'Your team turned this week’s social media work into a post.');
  return post;
}

/** Canvassing and campaigning: one time in ten, someone snaps a photo and it goes up. */
const CANVASS_ACTIONS = new Set(['doorKnock', 'bbq', 'mobileOffice', 'rally', 'barnstorm', 'communityFestival', 'localRally', 'leaflets', 'partyEvent', 'helpColleague', 'crossCampaign']);
export function gramAfterAction(s: GameState, rng: Rng, actionId: string) {
  if (!CANVASS_ACTIONS.has(actionId) || !rng.chance(0.1)) return;
  const kind: PostKind = actionId === 'helpColleague' ? 'selfie' : actionId === 'mobileOffice' || actionId === 'bbq' || actionId === 'communityFestival' ? 'canvass' : rng.pick(['canvass', 'canvass', 'selfie']);
  const post = makePost(s, rng, player(s).id, { kind }, rng.range(0.9, 1.5));
  if (post) {
    announce(s, post, 'A volunteer snapped a photo while you were out, and it went up on your page.');
    chirpGram(s, rng, post.id, post.caption);
  }
}

/** Each week other politicians post: this parliament's members, the other parliaments' leaders, and the parties. */
export function gramWeekly(s: GameState, rng: Rng) {
  const pool = Object.values(s.people).filter((p) => p.alive && !p.retired && !p.isPlayer && p.kind === 'politician' && (p.seatId || p.senate) && s.parties[p.party]);
  if (!pool.length) return;
  const leaders = Object.values(s.leaders).filter((id) => s.people[id]?.alive && !s.people[id]?.isPlayer);
  const n = s.phase === 'campaign' ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const a = rng.chance(0.35) && leaders.length ? rng.pick(leaders) : rng.pick(pool).id;
    makePost(s, rng, a, { tone: rng.pick(['positive', 'positive', 'positive', 'attack', 'serious', 'humour']) }, rng.range(0.6, 1.6));
  }
  // the other parliaments' heads of government and opposition leaders (the Prime Minister, the Premiers ...)
  for (const [j, w] of Object.entries(s.others ?? {}) as [JurId, GameState][]) {
    if (!w || j === home(s)) continue;
    const chance = j === 'federal' ? 0.55 : 0.12;
    for (const id of [w.government.pmId, w.government.oppLeaderId]) if (id && w.people[id] && rng.chance(chance)) makePost(s, rng, `@${j}/${id}`, {}, rng.range(0.7, 1.5));
  }
  // party pages: a policy now and then, and every bill that became law this week
  const majors = ['ALP', 'LIB', 'LNP', 'NAT', 'GRN', 'ONP', 'CLP'].filter((p) => s.parties[p] && !s.parties[p].defunct && Object.values(s.seats).some((x) => x.holder === p));
  for (const p of majors) if (rng.chance(0.12)) makePost(s, rng, `party:${p}`, {}, rng.range(0.8, 1.4));
  // members share their party's posts
  for (const post of gramOf(s).posts.slice(0, 30)) {
    if (!post.authorId.startsWith('party:') || post.repostOf || post.date !== s.date) continue;
    const members = pool.filter((p) => canRepost(s, p.id, post));
    for (const m of rng.shuffle(members).slice(0, rng.int(1, 3))) repost(s, m.id, post.id);
  }
  const weekAgo = new Date(new Date(s.date).getTime() - 7 * 864e5).toISOString().slice(0, 10);
  for (const b of s.bills) {
    if (!b.assentDate || b.assentDate <= weekAgo || b.assentDate > s.date || b.budget) continue;
    const own = isCoalition(b.party) ? (s.parties.LIB ? 'LIB' : b.party) : b.party;
    if (s.parties[own]) makePost(s, rng, `party:${own}`, { kind: 'billPassed', bill: b.title, issue: b.issue }, rng.range(0.9, 1.6));
    const opp = isCoalition(b.party) || b.party !== 'ALP' ? 'ALP' : s.parties.LIB ? 'LIB' : s.parties.LNP ? 'LNP' : undefined;
    if (opp && opp !== own && s.parties[opp] && rng.chance(0.6)) makePost(s, rng, `party:${opp}`, { kind: 'billSlammed', bill: b.title, issue: b.issue, party: own }, rng.range(0.6, 1.2));
  }
}

/** Share a party's post to an account's own page. */
export function repost(s: GameState, key: string, postId: string) {
  const g = gramOf(s);
  const orig = g.posts.find((x) => x.id === postId);
  if (!orig || orig.repostOf || g.posts.some((x) => x.repostOf === postId && x.authorId === key)) return undefined;
  const r: GramPost = { ...orig, id: `gp${++g.seq}`, authorId: key, date: s.date, repostOf: postId, likes: 0, comments: [], commentCount: 0 };
  g.posts.unshift(r);
  orig.likes += Math.round(followersOf(s, key) * 0.01) + 1;
  g.followers[key] = followersOf(s, key) + 1;
  return r;
}

/** Whether an account may repost a post: its own party's page. */
export function canRepost(s: GameState, key: string, post: GramPost) {
  const a = acct(s, key);
  if (!a || !post.authorId.startsWith('party:') || post.repostOf) return false;
  const pp = post.authorId.slice(6);
  return pp === a.party || (isCoalition(pp) && isCoalition(a.party));
}

export function toggleFollow(s: GameState, key: string) {
  const g = gramOf(s);
  if (g.following.includes(key)) g.following = g.following.filter((x) => x !== key);
  else {
    g.following.push(key);
    g.followers[key] = followersOf(s, key) + 1;
  }
}

export function toggleLike(s: GameState, postId: string) {
  const g = gramOf(s);
  const p = g.posts.find((x) => x.id === postId);
  if (!p) return;
  if (g.liked.includes(postId)) {
    g.liked = g.liked.filter((x) => x !== postId);
    p.likes = Math.max(0, p.likes - 1);
  } else {
    g.liked.push(postId);
    p.likes++;
  }
}

/** Every account that can be found by search: this parliament's members, the parties, and every parliament's leaders. */
export function searchableAccounts(s: GameState): string[] {
  const out: string[] = [];
  for (const p of Object.values(s.people)) if (p.alive && !p.retired && p.kind === 'politician' && (p.seatId || p.senate || Object.values(s.leaders).includes(p.id) || p.isPlayer)) out.push(p.id);
  for (const id of ['ALP', 'LIB', 'LNP', 'NAT', 'GRN', 'ONP', 'CLP', 'KAP', 'TOP', 'FF', 'SFF', 'JLN', 'LCA', 'AJP', 'SOC', 'LBT']) if (s.parties[id] && !s.parties[id].defunct) out.push(`party:${id}`);
  for (const [j, w] of Object.entries(s.others ?? {}) as [JurId, GameState][]) {
    if (!w || j === home(s)) continue;
    for (const id of new Set([w.government.pmId, w.government.oppLeaderId, ...Object.values(w.leaders)])) if (id && w.people[id]?.alive) out.push(`@${j}/${id}`);
  }
  return out;
}
void JUR;
