// The player's own faction or sub-faction: founding one (a breakaway faction, or a group inside the
// faction they sit in, named for them: the Chhiengists, the Andrew Chhieng Group), the followers who
// come with them (protégés always do), its officers, and what a faction convenor can do with it:
// run a slate through every pre-selection, and press the leader for front-bench places.
import { SEATS, SEAT_BY_ID } from './model';
import { generatePerson, fullName, addHistory } from './people';
import { msg, news, log, player, partyName, clamp, isMP, isLeader, inGovernment, protegeIds } from './helpers';
import { partyPeople, caucusOf } from './party';
import { ideologyOf } from './ideology';
import { nominate, nominationsOpen, raceFor, localFactions } from './primaries';
import type { Faction } from '../data/parties';
import type { GameState, Person } from './types';
import type { Rng } from './rng';

/** The faction a faction sits inside (itself, for a top-level one). */
export function factionRoot(s: GameState, party: string, id: string): string {
  const fs = s.parties[party]?.factions ?? [];
  let f = fs.find((x) => x.id === id);
  let guard = 0;
  while (f?.parent && guard++ < 4) f = fs.find((x) => x.id === f!.parent);
  return f?.id ?? id;
}
/** The factions of a party as a tree: each top-level faction with its sub-factions. */
export function factionTree(s: GameState, party: string): { f: Faction; subs: Faction[] }[] {
  const fs = s.parties[party]?.factions ?? [];
  return fs.filter((f) => !f.parent).map((f) => ({ f, subs: fs.filter((x) => x.parent === f.id) }));
}
/** The faction the player convenes, if any. */
export function myFaction(s: GameState): Faction | undefined {
  const me = player(s);
  const org = s.partyOrg?.[me.party];
  if (!org || org.factionLeaders[me.faction] !== me.id) return undefined;
  return s.parties[me.party]?.factions.find((f) => f.id === me.faction);
}
/** Names a faction founded by the player could take: after them, as factions usually are. */
export function factionNameIdeas(s: GameState): string[] {
  const me = player(s);
  const last = me.last || fullName(me).split(' ').pop() || 'New';
  const stem = /[aeiou]$/i.test(last) ? last.slice(0, -1) : last;
  return [`${stem}ists`, `The ${fullName(me)} Group`, `${last} Forum`, `${last} Network`];
}

const mix = (a: string, b: string, t: number) => {
  const h = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const [p, q] = [h(/^#[0-9a-f]{6}$/i.test(a) ? a : '#888888'), h(b)];
  return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('');
};

/** Recount each faction's share of the party room from who sits in it (the branches move more slowly). */
export function recountShares(s: GameState, party: string) {
  const fs = s.parties[party]?.factions ?? [];
  const room = caucusOf(s, party);
  if (!room.length || !fs.length) return;
  for (const f of fs) {
    const n = room.filter((p) => p.faction === f.id).length / room.length;
    f.share = Math.max(0.005, f.share * 0.5 + n * 0.5);
  }
  const tot = fs.reduce((a, f) => a + f.share, 0) || 1;
  for (const f of fs) f.share = f.share / tot;
}

/**
 * Found a faction. `sub`: a group inside the player's faction, which still counts with it in the
 * party room; otherwise a new faction of its own. Protégés come across; colleagues who rate the player
 * may, more of them the more influence the player has. The old faction's convenor takes it badly.
 */
export function foundFaction(s: GameState, rng: Rng, name: string, sub: boolean): string {
  const me = player(s);
  const party = s.parties[me.party];
  if (!party || me.party === 'IND') return 'Independents have no factions.';
  const parentF = party.factions.find((f) => f.id === me.faction);
  if (sub && !parentF) return 'Join a faction first: a sub-faction sits inside one.';
  const root = sub && parentF ? party.factions.find((f) => f.id === factionRoot(s, me.party, parentF.id)) ?? parentF : undefined;
  const inf = s.player.factionInfluence ?? 0;
  const need = sub ? 20 : 35;
  if (inf < need) return `You need ${need} faction influence to found ${sub ? 'a sub-faction' : 'a faction'} (you have ${inf}). Hold faction gatherings and win colleagues over first.`;
  const clean = name.trim().slice(0, 44) || factionNameIdeas(s)[0];
  if (party.factions.some((f) => f.name.toLowerCase() === clean.toLowerCase())) return `The ${clean} already exists.`;
  const ideo = ideologyOf(me.beliefs);
  const id = 'f' + s.idCounter++;
  const base = root ?? parentF;
  const f: Faction = {
    id,
    name: clean,
    econ: base ? base.econ * 0.6 + ideo.econ * 0.4 : ideo.econ,
    social: base ? base.social * 0.6 + ideo.social * 0.4 : ideo.social,
    share: 0.02,
    base: 0.02,
    color: mix(base?.color ?? '#7a6f9b', sub ? '#ffffff' : '#000000', sub ? 0.28 : 0.2),
    parent: sub ? root?.id : undefined,
    founder: me.id,
    founded: s.date,
  };
  party.factions.push(f);
  const old = me.faction;
  const org = (s.partyOrg = s.partyOrg ?? {})[me.party];
  const oldLeader = org ? s.people[org.factionLeaders[old] ?? ''] : undefined;
  me.faction = id;
  if (org) {
    if (org.factionLeaders[old] === me.id) delete org.factionLeaders[old];
    org.factionLeaders[id] = me.id;
    (org.factionConvenors = org.factionConvenors ?? {})[id] = [];
  }
  // who comes across: protégés always, colleagues who rate the player sometimes
  const came: Person[] = [];
  for (const pid of protegeIds(s)) {
    const p = s.people[pid];
    if (p && p.party === me.party && p.alive && !p.retired) {
      p.faction = id;
      came.push(p);
      addHistory(p, s.date, `Followed ${fullName(me)} into the ${clean}`);
    }
  }
  const pool = partyPeople(s, me.party).filter((p) => !p.isPlayer && !came.includes(p) && (sub ? p.faction === old : true) && !Object.values(org?.factionLeaders ?? {}).includes(p.id));
  const cap = Math.max(2, Math.round(pool.length * (sub ? 0.35 : 0.15)));
  const keen = pool
    .map((p) => {
      const pi = ideologyOf(p.beliefs ?? []);
      const near = 1 - Math.min(1, Math.hypot(pi.econ - f.econ, pi.social - f.social) / 8);
      const chance = clamp(-0.05 + Math.max(0, p.warmth) / 140 + inf / 260 + near * 0.15 + (sub ? 0.08 : 0) + (p.mentored ?? 0) * 0.04, 0, 0.7);
      return { p, chance };
    })
    .sort((a, b) => b.chance - a.chance);
  for (const { p, chance } of keen) {
    if (came.length >= cap + protegeIds(s).length) break;
    if (rng.chance(chance)) {
      p.faction = id;
      came.push(p);
      addHistory(p, s.date, `Joined the ${clean}, ${fullName(me)}'s new ${sub ? 'sub-faction' : 'faction'}`);
    }
  }
  // its officers: a deputy convenor and a numbers man or woman from among the followers
  const mps = came.filter((p) => isMP(s, p)).sort((a, b) => b.quality + b.ambition * 0.3 - (a.quality + a.ambition * 0.3));
  const deputy = mps[0] ?? came[0];
  const numbers = mps[1] ?? came.find((p) => p !== deputy);
  if (org && deputy) org.factionConvenors![id] = [deputy.id, ...(numbers ? [numbers.id] : [])];
  if (deputy) addHistory(deputy, s.date, `Deputy convenor of the ${clean}`);
  recountShares(s, me.party);
  // the old faction and its convenor
  if (oldLeader && oldLeader.id !== me.id) {
    oldLeader.warmth = clamp(oldLeader.warmth - (sub ? 10 : 25), -100, 100);
    oldLeader.grievance = s.date;
  }
  for (const p of partyPeople(s, me.party)) if (p.faction === old && !came.includes(p)) p.warmth = clamp(p.warmth - (sub ? 2 : 6), -100, 100);
  s.player.factionInfluence = clamp(inf + (sub ? 6 : 0) + came.length, 0, 100);
  const parentName = parentF?.name ?? 'the party';
  addHistory(me, s.date, sub ? `Founded the ${clean}, a sub-faction of ${root?.name ?? parentName}` : `Founded the ${clean}, a new faction of the ${party.name}`);
  log(s, { kind: 'career', text: `${fullName(me)} founded the ${clean}${sub ? ` inside ${root?.name ?? parentName}` : ''}, with ${came.length} followers`, people: [me.id, ...came.slice(0, 6).map((p) => p.id)] });
  news(s, { outlet: 'The National Ledger', headline: sub ? `${fullName(me)} launches the ${clean} inside ${root?.name ?? parentName}` : `${fullName(me)} breaks with ${parentName} to found the ${clean}`, tone: 'neutral', about: [me.id] });
  msg(s, {
    from: s.chiefOfStaffId,
    title: `The ${clean} is launched`,
    body: `${came.length ? `${came.length} came with you: ${came.slice(0, 8).map((p) => fullName(p)).join(', ')}${came.length > 8 ? ' and others' : ''}.` : 'Nobody came with you yet: it is small, but it is yours.'}${deputy ? ` ${fullName(deputy)} is your deputy convenor${numbers ? `, and ${fullName(numbers)} counts the numbers` : ''}.` : ''}\n\nAs convenor you can run a slate through the pre-selections (every seat with no member of yours on the ballot, and, if you dare, against sitting members of other factions), and press the leader for front-bench places. ${sub ? `The ${clean} still votes with ${root?.name ?? parentName} in the party room.` : `${oldLeader && oldLeader.id !== me.id ? `${fullName(oldLeader)} and ` : ''}${parentName} will not forget it.`}`,
    kind: 'info',
    popup: true,
  });
  return `You founded the ${clean}${sub ? ` inside ${root?.name ?? parentName}` : ''}, with ${came.length} follower${came.length === 1 ? '' : 's'}.`;
}

/** Who the faction can put up for pre-selection: its members who are not in Parliament and not already standing. */
function slatePool(s: GameState, party: string, faction: string) {
  const standing = new Set<string>();
  for (const r of s.primary?.races ?? []) for (const c of r.cands) standing.add(c.id);
  for (const st of Object.values(s.seats)) for (const id of Object.values(st.candidates ?? {})) standing.add(id);
  return partyPeople(s, party)
    .filter((p) => !p.isPlayer && p.faction === faction && !isMP(s, p) && !p.senate && !standing.has(p.id) && (p.kind === 'candidate' || p.kind === 'staffer' || p.kind === 'unionist'))
    .sort((a, b) => b.quality - a.quality);
}

/**
 * Run the faction's slate through the pre-selections: a nominee in every seat whose ballot has no
 * member of the faction, strongest where the faction is strong in the branches; with `challenge`,
 * against sitting members from other factions too. The convenor's influence sets how many seats it
 * can fight. With nominations closed, the slate is ready for when they open.
 */
export function runFactionSlate(s: GameState, rng: Rng, challenge: boolean): string {
  const me = player(s);
  const fac = myFaction(s);
  if (!fac) return 'Only a faction convenor can run a slate.';
  if (!nominationsOpen(s)) {
    s.flags.factionSlate = JSON.stringify({ challenge, faction: fac.id });
    return `The ${fac.name} has its slate ready: it goes in the day pre-selection nominations open${challenge ? ', with challenges to sitting members of other factions' : ''}.`;
  }
  const inf = s.player.factionInfluence ?? 0;
  const room = Math.round(3 + inf / 8 + fac.share * 40);
  const seats = SEATS.filter((d) => !d.list)
    .map((d) => {
      const st = s.seats[d.id];
      const held = st.holder === me.party;
      const mp = held ? s.people[st.memberId] : undefined;
      const r = raceFor(s, d.id, me.party);
      const ours = (r?.cands ?? []).some((c) => s.people[c.id]?.faction === fac.id) || mp?.faction === fac.id || mp?.isPlayer;
      const lf = localFactions(s, me.party, d);
      const strength = (lf[fac.id] ?? 0) + (fac.parent ? (lf[fac.parent] ?? 0) * 0.5 : 0);
      return { d, ours, mp, strength, held };
    })
    .filter((x) => !x.ours && (!x.mp || (challenge && x.mp.faction !== fac.id && !Object.values(s.leaders).includes(x.mp.id))))
    .sort((a, b) => b.strength - a.strength + (b.mp ? -0.05 : 0) - (a.mp ? -0.05 : 0))
    .slice(0, room);
  const pool = slatePool(s, me.party, fac.id);
  const put: string[] = [];
  const year = new Date(s.date).getFullYear();
  for (const x of seats) {
    let p = pool.shift();
    if (!p) {
      p = generatePerson(s, rng, { kind: 'candidate', party: me.party, faction: fac.id, year, minAge: 26, maxAge: 55, occupation: rng.pick(['Electorate officer', 'Union organiser', 'Policy adviser', 'Local councillor', 'Lawyer', 'Small business owner']), quality: rng.range(4, 7.5) });
      addHistory(p, s.date, `Recruited by the ${fac.name} to stand for pre-selection`);
    }
    const res = nominate(s, rng, x.d.id, p.id);
    if (/nominated|Confirmed/i.test(res)) put.push(`${fullName(p)} in ${x.d.name}${x.mp ? ` (against ${fullName(x.mp)})` : ''}`);
    if (x.mp) {
      x.mp.warmth = clamp(x.mp.warmth - 20, -100, 100);
      x.mp.grievance = s.date;
    }
  }
  if (challenge && put.length) {
    const org = s.partyOrg?.[me.party];
    if (org) org.stability = clamp((org.stability ?? 72) - Math.min(10, put.filter((t) => t.includes('against')).length * 1.5), 0, 100);
  }
  delete s.flags.factionSlate;
  if (!put.length) return `The ${fac.name} found no seat to fight: its members are already on every ballot it can win.`;
  news(s, { outlet: 'The National Ledger', headline: `${fac.name} runs a slate in ${put.length} pre-selection${put.length === 1 ? '' : 's'}${challenge ? ', taking on sitting members' : ''}`, tone: 'neutral', about: [me.id] });
  return `The ${fac.name} has nominees in ${put.length} seat${put.length === 1 ? '' : 's'}: ${put.slice(0, 10).join('; ')}${put.length > 10 ? `; and ${put.length - 10} more` : ''}. Campaign for them from Preselection.`;
}

/**
 * Press the leader for front-bench places: a member of the player's faction goes onto the
 * (shadow) ministry in place of someone from a faction that has more than its share. Easier with a
 * bigger faction, more influence and a leader who rates the player; a leader who refuses remembers.
 */
export function pressForPlaces(s: GameState, rng: Rng): string {
  const me = player(s);
  const fac = myFaction(s);
  if (!fac) return 'Only a faction convenor can bargain for places.';
  if (isLeader(s)) return 'You choose the front bench yourself.';
  const leader = s.people[s.leaders[me.party] ?? ''];
  const govt = inGovernment(s, me.party);
  const list = govt ? s.government.ministry : s.government.shadow;
  const room = caucusOf(s, me.party);
  const ours = room.filter((p) => p.faction === fac.id && !p.isPlayer && !p.portfolio).sort((a, b) => b.quality - a.quality);
  if (!ours.length) return `No member of the ${fac.name} in the party room is free for promotion.`;
  const onFront = (fid: string) => list.filter((m) => s.people[m.personId]?.party === me.party && s.people[m.personId]?.faction === fid).length;
  const fair = (fid: string) => (room.filter((p) => p.faction === fid).length / Math.max(1, room.length)) * list.length;
  const chance = clamp(0.2 + fac.share * 1.6 + (s.player.factionInfluence ?? 0) / 250 + (leader ? leader.warmth / 300 : 0) + (fair(fac.id) - onFront(fac.id)) * 0.08, 0.05, 0.85);
  if (!rng.chance(chance)) {
    if (leader) leader.warmth = clamp(leader.warmth - 6, -100, 100);
    return `${leader ? fullName(leader) : 'The leader'} heard you out and kept the front bench as it is. (${Math.round(chance * 100)}% chance.)`;
  }
  // the place comes from the faction most over its share
  const slots = list.filter((m) => {
    const p = s.people[m.personId];
    return p && p.party === me.party && !p.isPlayer && p.faction !== fac.id && p.id !== leader?.id && !/Treasur|Deputy/.test(p.office ?? '');
  });
  const over = slots.sort((a, b) => {
    const pa = s.people[a.personId];
    const pb = s.people[b.personId];
    return onFront(pb.faction) - fair(pb.faction) - (onFront(pa.faction) - fair(pa.faction)) || pa.quality - pb.quality;
  })[0];
  const pick = ours[0];
  let role: string;
  if (over) {
    const out = s.people[over.personId];
    out.portfolio = undefined;
    out.office = undefined;
    out.warmth = clamp(out.warmth - 25, -100, 100);
    out.grievance = s.date;
    addHistory(out, s.date, `Dropped from the front bench to make room for the ${fac.name}`);
    over.personId = pick.id;
    role = over.role;
  } else {
    const free = list.find((m) => !m.personId);
    if (!free) return 'There is no front-bench place to bargain for.';
    free.personId = pick.id;
    role = free.role;
  }
  pick.portfolio = role;
  pick.office = govt ? `Minister for ${role}` : `Shadow Minister for ${role}`;
  pick.warmth = clamp(pick.warmth + 15, -100, 100);
  addHistory(pick, s.date, `Promoted to ${pick.office}, a place won by the ${fac.name}`);
  s.player.factionInfluence = clamp((s.player.factionInfluence ?? 0) + 4, 0, 100);
  news(s, { outlet: 'The National Ledger', headline: `${fac.name} wins a front-bench place: ${fullName(pick)} to ${role}`, tone: 'neutral', about: [pick.id, me.id] });
  return `The leader agreed: ${fullName(pick)} becomes ${pick.office}.`;
}

/**
 * Each week: a player-led faction grows or shrinks with the player's standing, protégés join it,
 * it keeps its officers, and a slate waiting on nominations goes in when they open.
 */
export function factionWeekly(s: GameState, rng: Rng) {
  const me = player(s);
  const fac = myFaction(s);
  if (s.flags.factionSlate && nominationsOpen(s)) {
    const o = JSON.parse(String(s.flags.factionSlate)) as { challenge: boolean };
    const res = runFactionSlate(s, rng, !!o.challenge);
    msg(s, { from: s.chiefOfStaffId, title: 'Your faction slate is in', body: res, kind: 'info' });
  }
  if (!fac) return;
  for (const pid of protegeIds(s)) {
    const p = s.people[pid];
    if (p && p.party === me.party && p.faction !== fac.id && p.alive && !p.retired) {
      p.faction = fac.id;
      addHistory(p, s.date, `Joined the ${fac.name} with ${fullName(me)}`);
    }
  }
  if (s.week % 4 !== 0) return;
  // a month on: colleagues drift in or out with the convenor's standing
  const inf = s.player.factionInfluence ?? 0;
  const pull = (inf - 40) / 100 + (s.player.stats.popularity - 40) / 200 + (s.player.pc > 40 ? 0.05 : -0.03);
  const others = partyPeople(s, me.party).filter((p) => !p.isPlayer && p.faction !== fac.id && (fac.parent ? p.faction === fac.parent : true) && p.warmth > 30);
  const members = partyPeople(s, me.party).filter((p) => !p.isPlayer && p.faction === fac.id && !protegeIds(s).includes(p.id));
  if (pull > 0 && others.length && rng.chance(Math.min(0.6, pull))) {
    const p = rng.pick(others);
    p.faction = fac.id;
    addHistory(p, s.date, `Joined the ${fac.name}`);
    if (isMP(s, p)) msg(s, { from: s.chiefOfStaffId, title: `${fullName(p)} joins the ${fac.name}`, body: `${fullName(p)}${p.seatId ? `, member for ${SEAT_BY_ID[p.seatId]?.name ?? p.seatId},` : ''} has come across to your ${fac.parent ? 'sub-faction' : 'faction'}.`, kind: 'info' });
  } else if (pull < -0.1 && members.length && rng.chance(Math.min(0.5, -pull))) {
    const p = members.sort((a, b) => a.warmth - b.warmth)[0];
    p.faction = fac.parent ?? s.parties[me.party]?.factions.find((f) => f.id !== fac.id && !f.parent)?.id ?? p.faction;
    addHistory(p, s.date, `Left the ${fac.name}`);
  }
  recountShares(s, me.party);
  // the faction's numbers count for something: a little capital each month for a real bloc
  if (fac.share >= 0.08) s.player.pc += 1;
  void partyName;
}
