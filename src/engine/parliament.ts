// Parliamentary work: speaking in debate, lobbying other members, meeting lobby groups,
// committee work and petitions.
import { clamp, isMP, msg, player, practise, skill } from './helpers';
import { fullName, addHistory } from './people';
import { fmtDate } from './setup';
import { SEAT_BY_ID } from './model';
import { lobbyAsk } from './commitments';
import { active, computeWhips, utility } from './legislation';
import { ideologyOf } from './ideology';
import { money } from './helpers';
import type { GameState } from './types';
import type { Rng } from './rng';

export function speakInDebate(s: GameState, rng: Rng, billId: string | undefined, side: 'for' | 'against' = 'for') {
  const b = s.bills.find((x) => x.id === billId);
  if (!b || !active(b) || !['introduced', 'debate', 'committee'].includes(b.stage)) return 'Choose a bill that is still being debated.';
  const roll = skill(s, 'debate') * 0.6 + skill(s, 'oration') * 0.4 + rng.normal(0, 2);
  practise(s, 'debate', 1.2);
  practise(s, 'oration', 0.6);
  const dir = side === 'for' ? 1 : -1;
  if (roll > 5) {
    b.momentum = clamp((b.momentum ?? 0) + dir * (0.02 + (roll - 5) * 0.006), -0.15, 0.15);
    s.player.stats.recognition += 2;
    s.player.stats.experience += 1;
    computeWhips(s, b);
    b.history.push({ date: s.date, text: `${fullName(player(s))} spoke ${side === 'for' ? 'in support' : 'against'} (a strong speech)` });
    return `A strong speech ${side === 'for' ? 'for' : 'against'} the ${b.title}. Wavering members took note${side === 'for' ? ' and support is firming' : ' and support is softening'}.`;
  }
  if (roll < 2) {
    s.player.stats.popularity -= 0.5;
    return `Your speech on the ${b.title} fell flat. Interjections drowned you out.`;
  }
  b.momentum = clamp((b.momentum ?? 0) + dir * 0.008, -0.15, 0.15);
  s.player.stats.recognition += 1;
  return `A solid contribution to the debate on the ${b.title}.`;
}

export function lobbyMember(s: GameState, rng: Rng, personId: string | undefined, billId: string | undefined, side: 'for' | 'against' = 'for') {
  const p = personId ? s.people[personId] : undefined;
  const b = s.bills.find((x) => x.id === billId);
  if (!p || !isMP(s, p)) return 'Choose a member of the House.';
  if (!b || !active(b)) return 'Choose a bill before Parliament.';
  const i = ideologyOf(p.beliefs);
  const f = b.effect ? clamp(0.5 + utility(i.econ, i.social, b.effect.lean), 0, 1) : 0.5;
  const agrees = side === 'for' ? f : 1 - f;
  const chance = clamp(0.15 + agrees * 0.45 + p.warmth / 250 + skill(s, 'persuasion') * 0.04 + skill(s, 'networking') * 0.02, 0.05, 0.92);
  practise(s, 'persuasion', 1);
  practise(s, 'networking', 0.5);
  if (!rng.chance(chance)) {
    p.warmth = clamp(p.warmth - 2, -100, 100);
    return `${fullName(p)} was not persuaded on the ${b.title}.`;
  }
  p.warmth = clamp(p.warmth + 3, -100, 100);
  const crossbench = !['ALP', 'LIB', 'LNP', 'NAT', 'CLP'].includes(p.party);
  if (crossbench && side === 'for') {
    (b.deals = b.deals ?? {})[p.party === 'IND' ? p.id : p.party] = true;
    computeWhips(s, b);
    b.history.push({ date: s.date, text: `${fullName(p)} agreed to support it` });
    return `${fullName(p)} will vote for the ${b.title}.`;
  }
  b.momentum = clamp((b.momentum ?? 0) + (side === 'for' ? 0.012 : -0.012), -0.15, 0.15);
  computeWhips(s, b);
  return `${fullName(p)} agreed to ${side === 'for' ? 'talk up' : 'raise concerns about'} the ${b.title} in the party room.`;
}

/** A lobby group makes its pitch: the player decides in the popup. */
export function meetLobbyist(s: GameState, rng: Rng, personId: string | undefined) {
  const p = personId ? s.people[personId] : undefined;
  if (!p || (p.kind !== 'lobbyist' && p.kind !== 'unionist')) return 'Choose a lobby group or union.';
  p.warmth = clamp(p.warmth + 4, -100, 100);
  practise(s, 'networking', 0.6);
  const ask = lobbyAsk(s, rng, p);
  msg(s, {
    from: s.chiefOfStaffId,
    title: `${ask.fromName} wants legislation`,
    body: `${fullName(p)} of the ${ask.fromName} will back you with ${money(ask.reward.money ?? 0)}${ask.reward.volunteers ? ` and ${ask.reward.volunteers} volunteers` : ''} if you commit to this: ${ask.text.charAt(0).toLowerCase()}${ask.text.slice(1)} (by ${fmtDate(ask.due)}). Half now, half when you deliver.`,
    kind: 'challenge',
    choices: [
      { id: 'accept', label: 'Make the commitment', hint: 'Money and volunteers now; you must deliver' },
      { id: 'counter', label: 'Ask for more support', hint: 'Persuasion: they may raise the offer, or walk away' },
      { id: 'decline', label: 'Decline' },
    ],
    eventId: 'lobbyAsk',
    data: { ask },
    popup: true,
  });
  return `You met ${fullName(p)} of the ${ask.fromName}. They have made an offer: see the decision.`;
}

export function committeeWork(s: GameState, rng: Rng) {
  practise(s, 'intelligence', 1);
  practise(s, 'economics', 0.5);
  s.player.stats.experience += 3;
  s.player.stats.recognition += 1;
  const topics = ['the cost of groceries', 'housing approvals', 'gas prices', 'aged care quality', 'the NDIS', 'scams', 'defence procurement', 'youth mental health'];
  const t = rng.pick(topics);
  if (rng.chance(0.3 + skill(s, 'intelligence') * 0.04)) {
    s.player.stats.recognition += 2;
    s.player.pc += 1;
    return `Your questioning at the committee inquiry into ${t} made the evening news. +1 political capital.`;
  }
  return `Long hours at the committee inquiry into ${t}. Good experience, little glory.`;
}

export function tablePetition(s: GameState, rng: Rng) {
  const me = player(s);
  const seat = me.seatId ? SEAT_BY_ID[me.seatId] : undefined;
  const sigs = rng.int(800, 6000);
  s.player.stats.localPopularity += 1.5;
  s.player.stats.recognition += 0.5;
  addHistory(me, s.date, `Tabled a petition of ${sigs.toLocaleString('en-AU')} signatures`);
  return `You tabled a petition of ${sigs.toLocaleString('en-AU')} signatures from ${seat?.name ?? 'your electorate'}. Locals noticed.`;
}
