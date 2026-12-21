// The leaders of Congress. In the House: the Speaker, each party's floor leader (Majority Leader and
// Minority Leader: the House Democratic Leader or House Republican Leader), the whips, and the chairs
// of the House Democratic Caucus and the House Republican Conference. In the Senate: the Majority and
// Minority Leaders, the whips, the President pro tempore and the caucus chairs. Each new Congress the
// party conferences elect them; the player can run for a post.
import { SEATS } from './model';
import { addHistory, fullName } from './people';
import { player, news, clamp, skill, msg } from './helpers';
import { caucusGoodwill, allies } from './allies';
import type { GameState, Person } from './types';
import type { Rng } from './rng';

const D = 'ALP';
const R = 'LIB';
export type LeadPost = 'speaker' | 'hLeader' | 'hWhip' | 'hChair' | 'sLeader' | 'sWhip' | 'sChair' | 'ppt';
const pname = (party: string) => (party === D ? 'Democratic' : 'Republican');

/** The title of a post for a party, by whether it holds the majority of its chamber. */
export function leadTitle(post: LeadPost, party: string, majority: boolean) {
  switch (post) {
    case 'speaker':
      return 'Speaker of the House';
    case 'hLeader':
      return majority ? 'House Majority Leader' : 'House Minority Leader';
    case 'hWhip':
      return majority ? 'House Majority Whip' : 'House Minority Whip';
    case 'hChair':
      return party === D ? 'Chair of the House Democratic Caucus' : 'Chair of the House Republican Conference';
    case 'sLeader':
      return majority ? 'Senate Majority Leader' : 'Senate Minority Leader';
    case 'sWhip':
      return majority ? 'Senate Majority Whip' : 'Senate Minority Whip';
    case 'sChair':
      return party === D ? 'Chair of the Senate Democratic Caucus' : 'Chair of the Senate Republican Conference';
    case 'ppt':
      return 'President pro tempore of the Senate';
  }
}
const LEAD_RE = /^(Speaker of the House|House (Majority|Minority) (Leader|Whip)|Chair of the (House|Senate) (Democratic Caucus|Republican Conference)|Senate (Majority|Minority) (Leader|Whip)|President pro tempore of the Senate|Leader of the Opposition)$/;
export const isLeadTitle = (t?: string) => !!t && LEAD_RE.test(t);

function houseCount(s: GameState) {
  const n: Record<string, number> = {};
  for (const d of SEATS) {
    const h = s.seats[d.id]?.holder;
    if (h) n[h] = (n[h] ?? 0) + 1;
  }
  return n;
}
function senateMajority(s: GameState) {
  let d = 0;
  let r = 0;
  for (const p of Object.values(s.people)) {
    if (!p.senate || p.alive === false || p.retired) continue;
    if (p.party === R) r++;
    else d++;
  }
  // the Vice President breaks a tie
  if (d === r) return s.us?.presParty ?? R;
  return d > r ? D : R;
}
const sittingRep = (s: GameState, p?: Person) => !!p && !!p.seatId && s.seats[p.seatId]?.memberId === p.id && p.alive !== false && !p.retired;
const sittingSen = (p?: Person) => !!p && !!p.senate && p.alive !== false && !p.retired;

/** Every post in Congress, filled for the Congress now sitting. Called with each new Congress. */
export function assignLeadership(s: GameState) {
  if (!s.us) return;
  const L = (s.us.leaders = s.us.leaders ?? {});
  // the first Congress: the posts as the game set them up
  if (!Object.keys(L).length) {
    const KEYS: [RegExp, LeadPost][] = [[/^House Majority Leader$/, 'hLeader'], [/^House (Majority|Minority) Whip$/, 'hWhip'], [/^Senate (Majority|Minority) Leader$/, 'sLeader']];
    for (const p of Object.values(s.people)) for (const [re, post] of KEYS) if (re.test(p.office ?? '') && (p.party === D || p.party === R)) L[`${post}-${p.party}`] = p.id;
  }
  const hn = houseCount(s);
  const hMaj = (hn[D] ?? 0) >= (hn[R] ?? 0) ? D : R;
  const sMaj = senateMajority(s);
  const reps = (party: string) => SEATS.map((d) => s.people[s.seats[d.id]?.memberId ?? '']).filter((p): p is Person => sittingRep(s, p) && p.party === party);
  const sens = (party: string) => Object.values(s.people).filter((p) => sittingSen(p) && (p.party === party || (party === D && p.party === 'IND')));
  const score = (p: Person) => p.quality + (2026 - (p.firstElected ?? 2020)) * 0.08 + (p.skills.networking ?? 4) * 0.15;
  for (const party of [D, R]) {
    const top = reps(party).find((p) => /Speaker of the House|House (Majority|Minority) Leader|Leader of the Opposition/.test(p.office ?? ''));
    const hmaj = party === hMaj;
    // the top of the House party: the Speaker, or the Minority Leader (set by usNewCongress)
    if (top) L[`${hmaj ? 'speaker' : 'hLeader'}-${party}`] = top.id;
    if (hmaj) delete L[`hLeaderTop-${party}`];
    const posts: LeadPost[] = hmaj ? ['hLeader', 'hWhip', 'hChair'] : ['hWhip', 'hChair'];
    if (!hmaj) delete L[`speaker-${party}`];
    const taken = new Set<string>(top ? [top.id] : []);
    for (const post of posts) {
      const key = `${post}-${party}`;
      let p = s.people[L[key] ?? ''];
      if (!sittingRep(s, p) || p!.party !== party || taken.has(p!.id)) p = reps(party).filter((x) => !taken.has(x.id) && !x.isPlayer && !isLeadTitle(x.office)).sort((a, b) => score(b) - score(a))[0];
      if (!p) continue;
      L[key] = p.id;
      taken.add(p.id);
      const title = leadTitle(post, party, hmaj);
      if (p.office !== title) {
        p.office = title;
        addHistory(p, s.date, `Elected ${title}`);
      }
    }
    // the Senate
    const smaj = party === sMaj;
    const staken = new Set<string>();
    for (const post of ['sLeader', 'sWhip', 'sChair', ...(smaj ? (['ppt'] as LeadPost[]) : [])] as LeadPost[]) {
      const key = `${post}-${party}`;
      let p: Person | undefined = s.people[L[key] ?? ''];
      const pool = sens(party).filter((x) => x.party !== 'IND');
      if (!p && post === 'sLeader') p = pool.find((x) => /Senate (Majority|Minority) Leader/.test(x.office ?? ''));
      if (!sittingSen(p) || staken.has(p!.id) || (p!.party !== party)) {
        p = post === 'ppt' ? pool.filter((x) => !staken.has(x.id) && !x.isPlayer).sort((a, b) => (a.firstElected ?? 2020) - (b.firstElected ?? 2020))[0] : pool.filter((x) => !staken.has(x.id) && !x.isPlayer && !isLeadTitle(x.office)).sort((a, b) => score(b) - score(a))[0];
      }
      if (!p) continue;
      L[key] = p.id;
      staken.add(p.id);
      const title = leadTitle(post, party, smaj);
      if (p.office !== title) {
        p.office = title;
        addHistory(p, s.date, `Elected ${title}`);
      }
    }
    if (!smaj) delete L[`ppt-${party}`];
  }
  // anyone with a leadership title who no longer holds the post loses it
  const holders = new Set(Object.values(L));
  for (const p of Object.values(s.people)) if (isLeadTitle(p.office) && !holders.has(p.id) && !/Speaker of the House|House (Majority|Minority) Leader|Leader of the Opposition/.test(p.office ?? '')) p.office = undefined;
}

/** A post held by someone who no longer sits in that chamber for that party. */
export function leadersStale(s: GameState) {
  const L = s.us?.leaders ?? {};
  return Object.entries(L).some(([k, id]) => {
    const p = s.people[id];
    const [post, party] = k.split('-');
    if (!p || !p.alive || p.retired) return true;
    const ok = p.party === party || (party === D && p.party === 'IND');
    return !ok || (['ppt', 'sLeader', 'sWhip', 'sChair'].includes(post) ? !sittingSen(p) : !sittingRep(s, p));
  });
}

/** The posts, in order, for the Congress page. */
export function leadershipRows(s: GameState): { chamber: 'House' | 'Senate'; party: string; title: string; personId: string }[] {
  const L = s.us?.leaders ?? {};
  const hn = houseCount(s);
  const hMaj = (hn[D] ?? 0) >= (hn[R] ?? 0) ? D : R;
  const sMaj = senateMajority(s);
  const out: ReturnType<typeof leadershipRows> = [];
  for (const party of [hMaj, hMaj === D ? R : D])
    for (const post of ['speaker', 'hLeader', 'hWhip', 'hChair'] as LeadPost[]) {
      const id = L[`${post}-${party}`];
      if (id && s.people[id]) out.push({ chamber: 'House', party, title: post === 'hLeader' && party !== hMaj ? `House Minority Leader (House ${pname(party)} Leader)` : leadTitle(post, party, party === hMaj), personId: id });
    }
  for (const party of [sMaj, sMaj === D ? R : D])
    for (const post of ['ppt', 'sLeader', 'sWhip', 'sChair'] as LeadPost[]) {
      const id = L[`${post}-${party}`];
      if (id && s.people[id]) out.push({ chamber: 'Senate', party, title: leadTitle(post, party, party === sMaj), personId: id });
    }
  return out;
}

/** The post the player could seek now, and their chance. */
export function leadBid(s: GameState): { post?: LeadPost; title?: string; chance: number; why?: string } {
  if (!s.us) return { chance: 0, why: 'Not in this game' };
  const me = player(s);
  const inHouse = sittingRep(s, me);
  const inSenate = sittingSen(me);
  if (!inHouse && !inSenate) return { chance: 0, why: 'Only members of Congress elect their leaders' };
  if (me.party !== D && me.party !== R) return { chance: 0, why: 'Only the two parties’ conferences elect leaders' };
  if (s.flags[`usLead-${s.date.slice(0, 4)}`]) return { chance: 0, why: 'You have already run for a post this year' };
  const L = s.us.leaders ?? {};
  const mine = Object.entries(L).find(([, id]) => id === me.id)?.[0]?.split('-')[0] as LeadPost | undefined;
  const ladder: LeadPost[] = inHouse ? ['hChair', 'hWhip', 'hLeader'] : ['sChair', 'sWhip', 'sLeader'];
  const i = mine ? ladder.indexOf(mine) + 1 : 0;
  if (i >= ladder.length) return { chance: 0, why: 'You lead your party in your chamber' };
  const post = ladder[i];
  const hn = houseCount(s);
  const maj = inHouse ? ((hn[D] ?? 0) >= (hn[R] ?? 0) ? D : R) === me.party : senateMajority(s) === me.party;
  const st = s.player.stats;
  const yrs = +s.date.slice(0, 4) - (me.firstElected ?? +s.date.slice(0, 4));
  // colleagues who owe the player a favour vote for them: the room's goodwill, and each firm ally
  const z = -1.4 - i * 0.9 + (s.player.factionInfluence ?? 10) / 25 + st.partyLoyalty / 45 + (st.recognition - 30) / 40 + yrs * 0.12 + skill(s, 'networking') * 0.1 + caucusGoodwill(s) * 1.2 + Math.min(1.2, allies(s).length * 0.12);
  return { post, title: leadTitle(post, me.party, maj), chance: clamp(1 / (1 + Math.exp(-z)), 0.03, 0.9) };
}
/** A new Congress (or legislature) has been elected: the party's members choose their leaders, and the
 *  player is asked whether to stand. */
export function leadershipPrompt(s: GameState) {
  if (!s.us || s.flags.playerAway || s.flags.spectator) return;
  delete s.flags[`usLead-${s.date.slice(0, 4)}`];
  const b = leadBid(s);
  if (!b.post || !b.title) return;
  const me = player(s);
  const friends = allies(s).length;
  msg(s, {
    from: s.chiefOfStaffId,
    title: `Leadership elections: ${b.title}`,
    body: `\u2060The election is over and your party's members meet to choose their leaders for the new term. The post within your reach is ${b.title}.\n\nOur count gives you about ${Math.round(b.chance * 100)} in 100. ${friends ? `${friends} colleague${friends === 1 ? '' : 's'} you have helped ${friends === 1 ? 'is' : 'are'} with you.` : 'You have no firm allies in the room yet: canvassing, donating and raising money for colleagues who go on to win is how they are made.'} Lose, and the room remembers who ran against whom.`,
    kind: 'challenge',
    popup: true,
    choices: [
      { id: 'run', label: `Run For ${b.title}`, hint: `About ${Math.round(b.chance * 100)}% · ${me.party === D ? 'Democratic' : 'Republican'} members vote` },
      { id: 'pass', label: 'Not This Time', hint: 'You can still run later this year from Party actions' },
    ],
    eventId: 'usLeadRun',
    data: {},
  });
}
export function resolveLeadRun(s: GameState, rng: Rng, choice: string) {
  return choice === 'run' ? runForLeadership(s, rng) : 'You stay out of the leadership elections.';
}
export function runForLeadership(s: GameState, rng: Rng): string {
  const b = leadBid(s);
  if (!b.post) return b.why ?? 'Not now';
  s.flags[`usLead-${s.date.slice(0, 4)}`] = true;
  const me = player(s);
  if (!rng.chance(b.chance)) {
    s.player.stats.partyLoyalty -= 2;
    return `The conference voted, and you lost the race for ${b.title}. Your colleagues will remember who ran.`;
  }
  const L = (s.us!.leaders = s.us!.leaders ?? {});
  const key = `${b.post}-${me.party}`;
  const old = s.people[L[key] ?? ''];
  if (old && old.id !== me.id) {
    old.office = undefined;
    addHistory(old, s.date, `Lost the post of ${b.title} to ${fullName(me)}`);
  }
  for (const [k, id] of Object.entries(L)) if (id === me.id && k !== key) delete L[k];
  L[key] = me.id;
  me.office = b.title;
  // the top post is the party's leader in the chamber
  if (b.post === 'hLeader' && s.government.oppLeaderId && s.people[s.government.oppLeaderId]?.party === me.party) s.government.oppLeaderId = me.id;
  addHistory(me, s.date, `Elected ${b.title}`);
  s.player.stats.recognition += 8;
  s.player.pc += 20;
  news(s, { outlet: 'The National Ledger', headline: `${fullName(me)} elected ${b.title}`, tone: 'good', about: [me.id] });
  return `You are the ${b.title}.`;
}
