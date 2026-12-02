// Protégés can run in either parliament the player follows: federal, or the player's home state.
// Pre-selection there follows the same rules as at home: a ballot of the branch members on
// pre-selection night, or a confirmed nomination until nominations open.
import { withJur } from './switch';
import { nominate, followedJurs, liveSeasons, racePoll, type PrimaryEffort } from './primaries';
import { JUR, JURISDICTIONS, type JurId } from './jur';
import { SEAT_BY_ID } from './model';
import { addHistory, fullName } from './people';
import { protegeIds, player, skill, isMP } from './helpers';
import type { GameState } from './types';
import type { Rng } from './rng';

/** The parliaments a protégé can be put up in: this one and the ones the player follows. */
export const protegeJurs = (s: GameState): JurId[] => [JUR.id, ...followedJurs(s).filter((j) => j !== JUR.id && !!s.others?.[j])];
export const jurLabel = (j: JurId) => (j === 'federal' ? 'Federal' : JURISDICTIONS[j]?.short ?? j);

/** Nominate a protégé for a seat in another parliament. */
export function nominateIn(s: GameState, rng: Rng, j: JurId, seatId: string, personId: string): string {
  if (j === JUR.id) return nominate(s, rng, seatId, personId);
  const w = s.others?.[j];
  const p = s.people[personId];
  if (!w || !p) return 'That parliament is not running in this game.';
  if (!protegeIds(s).includes(personId)) return 'Only your protégés can be put up there.';
  const out = withJur(s, j, () => {
    // the protégé joins that parliament's party as a candidate, with no seat yet
    if (!w.people[personId]) w.people[personId] = { ...JSON.parse(JSON.stringify(p)), seatId: undefined, senate: undefined, portfolio: undefined, office: undefined, kind: 'candidate', isPlayer: false };
    const name = SEAT_BY_ID[seatId]?.name ?? seatId;
    const r = nominate(w, rng, seatId, personId);
    return { r, name };
  });
  if (!/does not run|Choose|has no ballot|closed|Māori/.test(out.r)) {
    (s.protegeElsewhere = s.protegeElsewhere ?? {})[personId] = { jur: j, seatId, name: out.name, since: s.date };
    addHistory(p, s.date, `\u2060Nominated for ${jurLabel(j)} pre-selection in ${out.name}`);
  }
  // written for the other parliament: the marker keeps a state game's wording off it
  return '\u2060' + out.r.replace(fullName(p), `${fullName(p)} (${jurLabel(j)})`);
}

/** Where a protégé stands in another parliament, if anywhere. */
export function protegeAbroad(s: GameState, personId: string) {
  const at = s.protegeElsewhere?.[personId];
  if (!at) return undefined;
  const w = s.others?.[at.jur as JurId];
  const seat = w?.seats?.[at.seatId];
  const won = seat?.memberId === personId ? 'Member' : seat && Object.values(seat.candidates ?? {}).includes(personId) ? 'Candidate' : w?.primary && !w.primary.done && w.primary.races.some((r) => r.cands.some((c) => c.id === personId)) ? 'In the pre-selection field' : (w?.primaryQueue ?? []).some((x) => x.personId === personId) ? 'Confirmed nominee' : 'Nominated';
  return { ...at, status: won, label: `${won} for ${at.name} (${jurLabel(at.jur as JurId)})` };
}

const EFFORT_COST = { canvass: { hours: 8, energy: 18, pc: 0 }, endorse: { hours: 4, energy: 8, pc: 2 }, faction: { hours: 3, energy: 5, pc: 4 } } as const;
export const effortCost = (how: PrimaryEffort) => EFFORT_COST[how];

/** Campaign in another parliament's pre-selection ballot: the same canvassing, endorsements and
 *  faction numbers as at home, paid for from the player's own week. */
export function campaignIn(s: GameState, rng: Rng, j: JurId, raceId: string, candId: string, how: PrimaryEffort): string {
  if (j === JUR.id) return '';
  const w = s.others?.[j];
  if (!w) return 'That parliament is not running in this game.';
  const cost = EFFORT_COST[how];
  if (s.player.hours < cost.hours) return `Needs ${cost.hours} hours this week.`;
  if (s.player.energy < cost.energy) return 'You are too tired: rest first.';
  if (s.player.pc < cost.pc) return `Needs ${cost.pc} political capital.`;
  const pr = liveSeasons(w).find((x) => x.races.some((r) => r.id === raceId));
  const r = pr?.races.find((x) => x.id === raceId);
  if (!pr || !r || pr.done) return 'There is no pre-selection ballot under way there.';
  const c = r.cands.find((x) => x.id === candId);
  if (!c) return 'Choose a candidate to campaign for.';
  const me = player(s);
  if (r.party !== me.party && !(me.party === 'LNP' && r.party === 'LIB')) return 'You can only campaign in your own party’s ballots.';
  if (pr.backing?.[r.id] && pr.backing[r.id] !== c.id) return `You are already campaigning for ${r.cands.find((x) => x.id === pr.backing![r.id])?.name ?? 'someone else'} in ${r.name}.`;
  s.player.hours -= cost.hours;
  s.player.energy -= cost.energy;
  s.player.pc -= cost.pc;
  const total = r.cands.reduce((a, x) => a + x.sup, 0);
  const pro = protegeIds(s).includes(c.id);
  const weight = pro ? 0.85 : 0.7;
  let gain: number;
  let line: string;
  if (how === 'canvass') {
    gain = total * 0.06 * (1 + skill(s, 'charisma') * 0.05 + skill(s, 'networking') * 0.04) * (1 + Math.min(2, Math.sqrt(Math.max(0, s.player.volunteers)) / 12) * 0.4) * rng.range(0.8, 1.2);
    line = `You and your volunteers canvassed ${rng.int(40, 120)} branch members in ${r.name} for ${c.name}.`;
  } else if (how === 'endorse') {
    gain = total * Math.min(0.13, 0.03 + Math.max(0, s.player.stats.recognition) / 900 + (isMP(s) ? 0.02 : 0) + (me.office ? 0.03 : 0));
    line = `You publicly endorsed ${c.name} in ${r.name}.`;
  } else {
    const same = !!c.faction && c.faction === me.faction;
    gain = total * 0.045 * (1 + (s.player.factionInfluence ?? 10) / 25) * (same ? 1 : 0.4);
    line = same ? `Your faction's numbers men worked the ${r.name} branches for ${c.name}.` : `You asked your faction to help ${c.name}, from another faction: a few came across.`;
  }
  c.sup += gain * weight;
  (pr.backing = pr.backing ?? {})[r.id] = c.id;
  const sh = withJur(s, j, () => racePoll(w, r)[c.id] ?? 0);
  return `\u2060${line} Branch polling (${jurLabel(j)}): ${c.name} about ${Math.round(sh * 100)}% of first preferences.`;
}
