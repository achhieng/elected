// The election night panel: the analyst, two former party strategists, a political editor and the
// parties' spokespeople, each reacting to the count as it stands (the vote statewide or nationally,
// the swing, seats changing hands, the quotas in a multi-member electorate, the player's own race).
import { govPoll, oppPoll } from '../engine/helpers';
import { HERITAGE_NAMES } from '../data/heritageNames';
import { blocOf } from '../data/parties';
import { COAL_NAME, JUR } from '../engine/jur';
import { MAJORITY, SEATS, SEAT_BY_ID, lastFederal, normalise } from '../engine/model';
import { countedPct, nightPartyVote, nightPrimary, tally } from '../engine/night';
import { fullName, randomAvatar } from '../engine/people';
import { Rng } from '../engine/rng';
import type { AvatarSpec, GameState } from '../engine/types';

export interface Speaker {
  name: string;
  title: string;
  /** the speaker's party colour, if they speak for (or used to work for) a party */
  party?: string;
  avatar?: AvatarSpec;
  personId?: string;
}
export interface TalkLine {
  id: string;
  speaker: Speaker;
  text: string;
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** A commentator invented for this game: the same name and face all night. */
export function pundit(g: GameState, role: string, title: string, party?: string): Speaker {
  const h = hash(`${g.settings.seed}|${role}`);
  // the list-PR nations' commentators carry the country's own names
  const pool = (JUR.nordic ? HERITAGE_NAMES[{ no: 'Norwegian', se: 'Swedish', dk: 'Danish', fi: 'Finnish', kh: 'Khmer' }[JUR.nordic as string] ?? ''] : undefined) ?? HERITAGE_NAMES['Anglo-Australian'];
  const fem = h % 2 === 0;
  const first = (fem ? pool.f : pool.m)[(h >>> 3) % (fem ? pool.f : pool.m).length];
  const last = pool.last[(h >>> 11) % pool.last.length];
  return { name: `${first} ${last}`, title, party, avatar: randomAvatar(new Rng(h), fem ? 'Female' : 'Male', 38 + (h % 25)) };
}

/** A party's spokesperson for the night: a senior frontbencher (never the leader or the player). */
export function spokesperson(g: GameState, side: 'gov' | 'opp' | string): Speaker | undefined {
  const me = g.player.personId;
  const busy = new Set([g.government.pmId, g.government.oppLeaderId, me]);
  if (side === 'gov' || side === 'opp') {
    const list = side === 'gov' ? g.government.ministry : g.government.shadow;
    const slot = [...list].sort((a, b) => Number(/Treasurer/.test(b.role)) - Number(/Treasurer/.test(a.role))).find((m) => m.personId && !busy.has(m.personId) && g.people[m.personId]?.alive !== false);
    const p = slot ? g.people[slot.personId] : undefined;
    return p ? { name: fullName(p), title: slot!.role, party: p.party, avatar: p.avatar, personId: p.id } : undefined;
  }
  const leader = g.people[g.leaders[side]];
  const p = leader && leader.id !== me ? leader : Object.values(g.people).find((x) => x.party === side && x.kind === 'politician' && x.alive !== false && !x.isPlayer && x.seatId);
  if (!p) return undefined;
  const short = g.parties[side]?.short ?? side;
  return { name: fullName(p), title: p.id === leader?.id ? `${short} Leader` : `${short} MP`, party: p.party, avatar: p.avatar, personId: p.id };
}

const signed = (x: number) => `${x >= 0 ? 'up' : 'down'} ${Math.abs(x).toFixed(1)}`;

/** Everything the panel has to say about the count right now. */
export function nightTalk(g: GameState): TalkLine[] {
  const n = g.night!;
  const last = lastFederal(g);
  const counted = countedPct(n);
  if (!last || counted < 0.3) return [];
  const where = JUR.id === 'caprov' ? 'province-wide' : JUR.state && !JUR.nation ? 'statewide' : 'nationally';
  const govBloc = govPoll(g);
  const oppBloc = oppPoll(g);
  const coalParty = Object.keys(g.parties).find((p) => blocOf(p) === 'COAL' && g.parties[p] && !g.parties[p].defunct) ?? 'LIB';
  const name = (b: string) => (b === 'COAL' ? COAL_NAME[JUR.id] : b === 'ALP' ? 'Labor' : g.parties[b]?.short ?? b);
  const colour = (b: string) => (b === 'COAL' ? coalParty : b);
  // the vote so far, and how it has moved
  const vote: Record<string, number> = JUR.mmp ? Object.fromEntries(Object.entries(nightPartyVote(n).vote).map(([p, v]) => [blocOf(p) === 'COAL' ? 'COAL' : p, v])) : nightPrimary(n);
  const prev = last.primary as Record<string, number>;
  const move = (b: string) => (vote[b] !== undefined && prev[b] !== undefined ? vote[b] - prev[b] : 0);
  // seats: who is ahead, and what is changing hands
  const t = tally(n);
  const ahead: Record<string, number> = {};
  for (const [p, v] of Object.entries(t.total)) {
    const b = blocOf(p) === 'COAL' ? 'COAL' : blocOf(p) === 'ALP' ? 'ALP' : p;
    ahead[b] = (ahead[b] ?? 0) + v;
  }
  const leadBloc = Object.keys(ahead).sort((a, b) => ahead[b] - ahead[a])[0] ?? govBloc;
  // seats changing hands (in a multi-member electorate, a party's net gains: places are only bookkeeping)
  let changing = SEATS.filter((d) => !d.list && n.seats[d.id]?.projection && n.seats[d.id].projection!.winner !== g.seats[d.id].holder);
  if (JUR.hareClark) {
    const net: Record<string, Record<string, number>> = {};
    for (const d of SEATS) {
      const pr = n.seats[d.id]?.projection;
      if (!d.electorate || !pr) continue;
      const e = (net[d.electorate] = net[d.electorate] ?? {});
      e[pr.winner] = (e[pr.winner] ?? 0) + 1;
      e[g.seats[d.id].holder] = (e[g.seats[d.id].holder] ?? 0) - 1;
    }
    const gainsIn = Object.entries(net).flatMap(([e, m]) => Object.values(m).filter((v) => v > 0).flatMap((v) => Array.from({ length: v }, () => SEATS.find((d) => d.electorate === e)!)));
    changing = gainsIn;
  }
  const gains = n.calls.filter((c) => c.gain).slice(0, 6);
  const govDoingWell = (ahead[govBloc] ?? 0) >= (ahead[oppBloc] ?? 0);
  const maj = MAJORITY;
  const analyst = pundit(g, 'analyst', 'Election Analyst');
  const editor = pundit(g, 'editor', 'Political Editor');
  const labStrat = pundit(g, 'labstrat', 'Former Labor Strategist', 'ALP');
  const libStrat = pundit(g, 'libstrat', `Former ${g.parties[coalParty]?.short ?? 'Liberal'} Strategist`, coalParty);
  const gov = spokesperson(g, 'gov');
  const opp = spokesperson(g, 'opp');
  const grn = g.parties.GRN ? spokesperson(g, 'GRN') : undefined;
  const out: TalkLine[] = [];
  const say = (id: string, speaker: Speaker | undefined, text: string) => speaker && out.push({ id, speaker, text });
  const c10 = Math.floor(counted / 10);

  // the analyst: the numbers
  const big = Object.keys(vote).filter((b) => ['ALP', 'COAL', 'GRN'].includes(b));
  const mover = [...big].sort((a, b) => Math.abs(move(b)) - Math.abs(move(a)))[0];
  if (mover && Math.abs(move(mover)) >= 0.5)
    say(`an-vote-${c10}`, analyst, `With ${counted.toFixed(0)}% counted, ${name(mover)}${/s$/.test(name(mover)) ? '’' : '’s'} primary vote is ${signed(move(mover))} points ${where}, on ${vote[mover].toFixed(1)}%. That is the number driving tonight.`);
  if (!JUR.hareClark && !JUR.mmp) {
    const lead = ahead[leadBloc] ?? 0;
    say(`an-seats-${lead}`, analyst, lead >= maj ? `${name(leadBloc)} is ahead in ${lead} seats. You need ${maj} to govern in your own right, so on these figures they have a majority.` : `${name(leadBloc)} is ahead in ${lead} seats, ${maj - lead} short of the ${maj} needed for a majority. A hung parliament is very much in play.`);
  }
  if (changing.length)
    say(`an-chg-${changing.length}`, analyst, `I have ${changing.length} seat${changing.length === 1 ? '' : 's'} changing hands at the moment${gains[0] ? `, and the one that jumps out is ${SEAT_BY_ID[gains[0].seatId]?.name}` : ''}. ${changing.length > 8 ? 'That is a big night of change.' : 'Most of the map is holding.'}`);
  // multi-member electorates: who is short of a quota
  if (JUR.hareClark) {
    const seen = new Set<string>();
    for (const d of SEATS) {
      if (!d.electorate || seen.has(d.electorate)) continue;
      seen.add(d.electorate);
      const ns = n.seats[d.id];
      if (!ns?.countedTotal) continue;
      const k = d.members ?? JUR.hareClark;
      const Q = 100 / (k + 1);
      const prim = normalise(ns.counted);
      const top = Object.entries(prim).sort((a, b) => b[1] - a[1]);
      const [p1, v1] = top[0];
      const q = v1 / Q;
      const frac = q - Math.floor(q);
      if (JUR.listPR) {
        // list PR has no quota: a party's seats are its share of the constituency's, near enough
        const share = (v1 / 100) * k;
        say(`hc-${d.electorate}-${Math.round(share * 4)}`, analyst, `In ${d.electorate}, ${g.parties[p1]?.short ?? p1} is on ${v1.toFixed(1)}% of the vote: about ${Math.max(1, Math.round(share))} of the ${k} seats${top[1] ? `, with ${g.parties[top[1][0]]?.short ?? top[1][0]} next on ${top[1][1].toFixed(1)}%` : ''}.`);
        if (seen.size >= 3) break;
        continue;
      }
      say(`hc-${d.electorate}-${Math.round(q * 10)}`, analyst, `In ${d.electorate}, ${g.parties[p1]?.short ?? p1} has ${q.toFixed(2)} quotas. ${frac > 0.75 ? `That's ${Math.ceil(q)} seats if it holds.` : frac > 0.45 ? `${Math.floor(q)} seats are safe and the ${ord(Math.ceil(q))} comes down to preferences.` : `That's ${Math.max(1, Math.floor(q))} seat${Math.floor(q) > 1 ? 's' : ''}; the leftovers go to the count.`}`);
      if (seen.size >= 3) break;
    }
  }
  // the strategists: what it means
  const alpMv = move('ALP');
  const coalMv = move('COAL');
  say(`ls-${Math.round(alpMv)}`, labStrat, alpMv >= 1 ? `Labor ran a disciplined campaign and you can see it in the primary. The swing is real.` : alpMv <= -1 ? `There's no sugar-coating a primary vote ${signed(alpMv)}. The party will need a hard look at how it talked to its own base.` : `Labor's vote is holding about where it was. In the marginals, that's enough to make it a long night for the other side.`);
  say(`cs-${Math.round(coalMv)}`, libStrat, coalMv >= 1 ? `This is the ${name('COAL')} vote coming home. The campaign stuck to cost of living, and it's paying off in the outer suburbs.` : coalMv <= -1 ? `The ${name('COAL')} has to win back the people who used to vote for it, and tonight it hasn't.` : `Flat primary for the ${name('COAL')}. It comes down to the seats where the candidates did the work.`);
  // the political editor: the big picture
  if (gains.length >= 1) {
    const gn = gains[0];
    const loser = g.people[g.seats[gn.seatId]?.memberId];
    say(`ed-${gn.seatId}`, editor, `${SEAT_BY_ID[gn.seatId]?.name} falling to ${g.parties[gn.party]?.short ?? gn.party} is the story so far.${loser && loser.office && !/Member/.test(loser.office) ? ` Losing ${fullName(loser)}, the ${loser.office}, will hurt.` : ''}`);
  }
  if (counted > 40) say(`ed-out-${govDoingWell}`, editor, govDoingWell ? `The mood in the government's room has lifted. They thought it would be closer than this.` : `The government's room is very quiet. Ministers are already talking about what went wrong.`);
  // the parties' spokespeople spin it
  const govV = move(govBloc);
  say(`gov-${govDoingWell}-${Math.round(govV)}`, gov, govDoingWell ? `${govV >= 0 ? 'Our vote is up and people have backed our plan.' : "We've taken a few hits, but people have backed our plan."} I feel good about where we are.` : counted < 50 ? `It's early. There are a lot of pre-poll and postal votes still to come, and I'm not calling anything yet.` : `It's a disappointing night and there's no point pretending otherwise. We'll listen to what people have told us.`);
  const oppV = move(oppBloc);
  say(`opp-${govDoingWell}-${Math.round(oppV)}`, opp, !govDoingWell ? `People have voted for change tonight. ${oppV > 0 ? 'Our primary is up across the board.' : 'We have won the seats that matter.'} We'll repay that trust.` : counted < 50 ? `We put a clear alternative to people, and I'm proud of it. Let's see where the count lands.` : `It's not the result we wanted. We'll regroup, and we'll be back.`);
  // a gaining party's spokesperson on the seat it has won
  const myGain = gains.find((gn) => blocOf(gn.party) === govBloc || blocOf(gn.party) === oppBloc);
  if (myGain) {
    const sp = blocOf(myGain.party) === govBloc ? gov : opp;
    const from = g.parties[g.seats[myGain.seatId]?.holder]?.short;
    say(`gain-${myGain.seatId}`, sp, `We feel pretty good about ${SEAT_BY_ID[myGain.seatId]?.name}${from ? `, winning that off ${from === 'Greens' ? 'the Greens' : from}` : ''}. Our candidate worked for it.`);
  }
  const gv = move('GRN');
  if (grn && Math.abs(gv) >= 0.4) say(`grn-${Math.round(gv * 2)}`, grn, gv > 0 ? `Our vote is ${signed(gv)} points. People want action on climate and housing, and they've told the major parties so.` : `It's a tough night, but our people will keep fighting for climate and housing in this Parliament.`);
  // the player's own race
  const me = g.people[g.player.personId];
  const seat = me?.seatId && n.seats[me.seatId] ? me.seatId : Object.keys(g.seats).find((id) => g.seats[id].candidates[me?.party ?? ''] === me?.id && n.seats[id]);
  if (me && seat && n.seats[seat].projection) {
    const d = SEAT_BY_ID[seat];
    const won = n.seats[seat].projection!.winner === me.party && g.seats[seat].candidates[me.party] === me.id;
    say(`me-${seat}-${won}`, analyst, d.electorate ? `Keep an eye on ${fullName(me)} in ${d.electorate}. ${won ? 'The personal vote is strong enough to put them in.' : 'They need more of the party ticket to come their way.'}` : `${fullName(me)} in ${d.name}: ${won ? 'ahead, and I think they hold on.' : 'behind at this stage. There are votes still to come.'}`);
  }
  return out.map((l) => ({ ...l, speaker: { ...l.speaker, party: l.speaker.party ? colour(l.speaker.party) : undefined } }));
}

const ord = (k: number) => k + (['th', 'st', 'nd', 'rd'][(k % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][k % 100] || 'th');
