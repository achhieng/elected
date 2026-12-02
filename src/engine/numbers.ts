// Counting the numbers: a player leader under pressure sees where each colleague stands in a spill
// and works the room one member at a time (a call, a promotion, a promise for their electorate, a
// threat to their preselection). Every move feeds the same lean the party room votes on, and a plot
// without the numbers stalls before it reaches a challenge.
import { spillLean, giveFrontbenchSpot } from './leadership';
import { partyRoomOf } from './party';
import { addDays } from './setup';
import { SEAT_BY_ID } from './model';
import { addHistory, fullName } from './people';
import { clamp, isMP, news, player, practise, skill } from './helpers';
import type { GameState, Person } from './types';
import type { Rng } from './rng';

export type Lean = 'solid' | 'loyal' | 'soft' | 'wavering' | 'plotting';
export const LEAN_LABEL: Record<Lean, string> = { solid: 'Rock solid', loyal: 'Leaning loyal', soft: 'Soft', wavering: 'Wavering', plotting: 'With the plotters' };
export type NumbersMove = 'call' | 'promote' | 'pork' | 'threaten';
export const MOVES: { id: NumbersMove; label: string; hint: string; pc: number; hours: number; energy: number }[] = [
  { id: 'call', label: 'Ring', hint: 'A personal call: small, cheap and repeatable once a month', pc: 0, hours: 1, energy: 3 },
  { id: 'pork', label: 'Local Project', hint: 'Funding for a local project: squares them away for three months', pc: 2, hours: 1, energy: 2 },
  { id: 'promote', label: 'Promote', hint: 'A frontbench job: buys a plotter outright, but someone loses theirs', pc: 4, hours: 2, energy: 4 },
  { id: 'threaten', label: 'Threaten', hint: 'Fear works, until it leaks', pc: 1, hours: 1, energy: 4 },
];

const norm = (x: number) => 1 / (1 + Math.exp(-1.7 * x));
const keyOf = (party: string) => (party === 'LNP' ? 'LIB' : party);

/** The likely challenger: the plotters' candidate, or the most ambitious rival outside the leader's faction. */
export function likelyChallenger(s: GameState, key: string): Person | undefined {
  const plot = s.plots?.[key];
  const leader = s.people[s.leaders[key]];
  const c = plot?.plotterId ? s.people[plot.plotterId] : undefined;
  if (c && isMP(s, c) && c.id !== leader?.id) return c;
  return partyRoomOf(s, key)
    .filter((p) => p.id !== leader?.id && !p.isPlayer && isMP(s, p))
    .sort((a, b) => b.ambition + b.quality + (b.faction !== leader?.faction ? 2 : 0) - (a.ambition + a.quality + (a.faction !== leader?.faction ? 2 : 0)))[0];
}

export interface NumbersRow {
  id: string;
  prob: number;
  lean: Lean;
  inPlot: boolean;
  cowed: boolean;
  squared: boolean;
  calledRecently: boolean;
}
/** Where the party room stands if a spill were held today. */
export function countNumbers(s: GameState, party: string) {
  const key = keyOf(party);
  const leader = s.people[s.leaders[key]];
  const challenger = likelyChallenger(s, key);
  const plot = s.plots?.[key];
  const room = partyRoomOf(s, key);
  const rows: NumbersRow[] = [];
  if (!leader || !challenger) return { leader, challenger, rows, forC: 0, forL: room.length, total: room.length, need: Math.floor(room.length / 2) + 1 };
  for (const p of room) {
    if (p.id === leader.id || p.id === challenger.id) continue;
    const prob = norm(spillLean(s, key, p, challenger));
    const lean: Lean = prob < 0.12 ? 'solid' : prob < 0.35 ? 'loyal' : prob < 0.6 ? 'soft' : prob < 0.82 ? 'wavering' : 'plotting';
    rows.push({
      id: p.id,
      prob,
      lean,
      inPlot: !!plot?.plotters?.includes(p.id),
      cowed: (plot?.cowed?.[p.id] ?? '') > s.date,
      squared: (plot?.squared?.[p.id] ?? '') > s.date,
      calledRecently: (plot?.called?.[p.id] ?? '') > addDays(s.date, -28),
    });
  }
  rows.sort((a, b) => b.prob - a.prob);
  const forC = 1 + rows.reduce((a, r) => a + r.prob, 0);
  return { leader, challenger, rows, forC: Math.round(forC), forL: room.length - Math.round(forC), total: room.length, need: Math.floor(room.length / 2) + 1 };
}

/** The share of the room a challenger could count on today (for the plot's own decision to strike). */
export function challengerShare(s: GameState, key: string) {
  const n = countNumbers(s, key);
  return n.total ? n.forC / n.total : 0;
}

/** Work one colleague. */
export function numbersMove(s: GameState, rng: Rng, party: string, id: string, move: NumbersMove): string {
  const key = keyOf(party);
  const me = player(s);
  const t = s.people[id];
  const m = MOVES.find((x) => x.id === move)!;
  if (s.leaders[key] !== me.id) return 'Only the leader works the numbers like this.';
  if (!t) return 'Nobody to talk to.';
  if (s.player.pc < m.pc) return `You need ${m.pc} political capital.`;
  if (s.player.hours < m.hours) return 'Not enough hours left this week.';
  if (s.player.energy < m.energy) return 'You are too tired.';
  s.plots = s.plots ?? {};
  const plot = s.plots[key];
  if (!plot) return 'There is nothing to count yet.';
  plot.called = plot.called ?? {};
  plot.squared = plot.squared ?? {};
  plot.cowed = plot.cowed ?? {};
  if (move === 'call' && (plot.called[id] ?? '') > addDays(s.date, -28)) return `You rang ${fullName(t)} recently. Another call now would look desperate.`;
  s.player.pc -= m.pc;
  s.player.hours -= m.hours;
  s.player.energy -= m.energy;
  const drop = (id2: string) => {
    if (plot.plotters?.includes(id2)) {
      plot.plotters = plot.plotters.filter((x) => x !== id2);
      plot.heat = Math.max(0, plot.heat - 5);
      return true;
    }
    return false;
  };
  const pers = skill(s, 'persuasion');
  if (move === 'call') {
    plot.called[id] = s.date;
    const gain = rng.range(4, 9) * (1 + pers * 0.05) * (t.grievance ? 0.6 : 1);
    t.warmth = clamp(t.warmth + gain, -100, 100);
    practise(s, 'persuasion');
    if (rng.chance(0.12 + pers * 0.02)) plot.squared[id] = addDays(s.date, 42);
    return `${fullName(t)} took the call. Warmth +${gain.toFixed(0)}${(plot.squared[id] ?? '') > s.date ? ', and they promised you their vote' : ''}.`;
  }
  if (move === 'pork') {
    t.warmth = clamp(t.warmth + rng.range(8, 14), -100, 100);
    plot.squared[id] = addDays(s.date, 91);
    s.player.promises.push(`A local project in ${t.seatId ? SEAT_BY_ID[t.seatId]?.name ?? 'their electorate' : 'their state'} for ${fullName(t)}`);
    const out = drop(id);
    return `${fullName(t)} will have a project to announce at home, and you will have their vote${out ? '. They have quietly left the plotting camp' : ''}.`;
  }
  if (move === 'promote') {
    const office = giveFrontbenchSpot(s, t);
    if (!office) {
      s.player.pc += m.pc;
      return 'There is no frontbench job to give.';
    }
    t.warmth = clamp(t.warmth + 25, -100, 100);
    t.grievance = undefined;
    plot.squared[id] = addDays(s.date, 182);
    drop(id);
    addHistory(t, s.date, `Promoted by ${fullName(me)} to shore up the leadership`);
    news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(me)} promotes ${fullName(t)} as leadership tensions simmer`, tone: 'neutral', about: [t.id, me.id] });
    return `${fullName(t)} is now ${office}. One less plotter, and one more minister with something to lose.`;
  }
  // a threat: works on the nervous, backfires on the proud (and the press hears about it)
  const mgmt = skill(s, 'management');
  const works = rng.chance(clamp(0.45 + mgmt * 0.04 - t.ambition * 0.03 + (t.seatId ? 0.1 : 0), 0.15, 0.85));
  t.warmth = clamp(t.warmth - rng.range(6, 12), -100, 100);
  if (works) {
    plot.cowed[id] = addDays(s.date, 84);
    drop(id);
    practise(s, 'management');
    return `${fullName(t)} got the message. They will vote with you, but they will not forget it.`;
  }
  plot.heat = Math.min(120, plot.heat + 8);
  t.grievance = s.date;
  news(s, { outlet: 'The Daily Bulletin', headline: `${fullName(t)} says ${fullName(me)}'s office threatened their preselection`, tone: 'bad', about: [t.id, me.id] });
  return `${fullName(t)} went straight to the press gallery. The plotters have a new grievance to point to.`;
}
