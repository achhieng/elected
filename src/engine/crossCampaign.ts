// Campaigning across parliaments. When one parliament goes to the polls, politicians from the
// others in the same state join the campaign for their own side: a popular Premier draws crowds
// for federal Labor in their state, an unpopular Prime Minister is kept off the state trail, and
// local MPs and candidates doorknock for their colleagues. The player can do the same.
import type { GameState, Person } from './types';
import type { JurId } from './jur';
import { JURISDICTIONS } from './jur';
import { isCoalition, blocOf } from '../data/parties';
import { heldMargin } from './model';
import { msg, news, notePoll, player } from './helpers';
import { fullName } from './people';
import type { Rng } from './rng';
import { SEAT_LISTS, STATE_CODE, JUR_OF_STATE } from '../data/allSeats';
import { JUR_ADJ, electionPhrase } from './jur';

type SeatRow = { id: string; name: string; state: string; fed?: string };
const ROWS = SEAT_LISTS as unknown as Record<JurId, SeatRow[]>;
const STATE_OF = STATE_CODE;
const TAG = JUR_ADJ;
const jurOf = (w: GameState) => (w.settings.jurisdiction ?? 'federal') as JurId;
const seatRow = (j: JurId, id?: string) => (id ? ROWS[j].find((r) => r.id === id) : undefined);

/** Every parliament in the game: the one the player sits in first. */
function worlds(s: GameState): { jur: JurId; w: GameState }[] {
  const out = [{ jur: jurOf(s), w: s }];
  for (const [j, w] of Object.entries(s.others ?? {})) if (w && j !== jurOf(s)) out.push({ jur: j as JurId, w: w as GameState });
  return out;
}

/** In an election campaign right now (the writs are out). */
export const campaigning = (w: GameState) => w.phase === 'campaign' && !!w.writsIssued;

/**
 * Where a politician from parliament `from` can campaign in parliament `to`'s election: the seats
 * of their own state. Federal and state politicians overlap only in their own state; two state
 * parliaments never do.
 */
export function overlapSeats(from: JurId, to: JurId, homeState?: string): SeatRow[] {
  if (from === to) return [];
  if (from !== 'federal' && to !== 'federal') return [];
  if (to === 'federal') return ROWS.federal.filter((r) => r.state === STATE_OF[from as Exclude<JurId, 'federal'>]);
  const st = STATE_OF[to as Exclude<JurId, 'federal'>];
  if (homeState && homeState !== st) return [];
  return ROWS[to];
}

/** The party a politician campaigns for in the other parliament (the LNP in Queensland, a Coalition partner elsewhere). */
function sameSide(w: GameState, party: string, seatId?: string): string | undefined {
  if (w.parties[party] && !isCoalition(party)) return party;
  if (!isCoalition(party)) return undefined;
  const seat = seatId ? w.seats[seatId] : undefined;
  if (seat) {
    const c = Object.keys(seat.candidates).find((p) => isCoalition(p));
    if (c) return c;
    if (isCoalition(seat.holder)) return seat.holder;
  }
  return w.parties[party] ? party : w.parties.LIB ? 'LIB' : w.parties.LNP ? 'LNP' : undefined;
}

/** The closest seats in a list, by the margin at the last election. */
function marginals(w: GameState, rows: SeatRow[], n: number) {
  const rec = [...w.elections].reverse().find((e) => e.kind === 'federal');
  return rows
    .filter((r) => w.seats[r.id])
    .map((r) => ({ r, m: rec?.seats[r.id] ? Math.abs(heldMargin(rec.seats[r.id], w.seats[r.id].holder) ?? 10) : 10 }))
    .sort((a, b) => a.m - b.m)
    .slice(0, n)
    .map((x) => x.r);
}

function addEffort(w: GameState, seatId: string, party: string, amt: number) {
  const seat = w.seats[seatId];
  if (!seat) return 0;
  const p = sameSide(w, party, seatId);
  if (!p) return 0;
  seat.campaign[p] = (seat.campaign[p] ?? 0) + amt;
  return amt;
}

/** The leaders of the two big parties in a parliament, with their approval. */
function leadersOf(w: GameState): { person: Person; party: string; approval: number; office: string }[] {
  const out: { person: Person; party: string; approval: number; office: string }[] = [];
  const j = jurOf(w);
  const head = j === 'federal' ? 'Prime Minister' : JURISDICTIONS[j].leader;
  const pm = w.people[w.government.pmId];
  const op = w.people[w.government.oppLeaderId];
  if (pm) out.push({ person: pm, party: pm.party, approval: w.national.pmApproval ?? 45, office: head });
  if (op) out.push({ person: op, party: op.party, approval: w.national.oppApproval ?? 40, office: j === 'federal' ? 'Opposition Leader' : 'state Opposition Leader' });
  return out;
}

/**
 * Each week, for every parliament in an election campaign: the politicians of the other parliaments
 * in the same state campaign for their side. Called once a week from the player's parliament.
 */
export function crossCampaignWeek(s: GameState, rng: Rng) {
  const all = worlds(s);
  for (const { jur: to, w: target } of all) {
    if (!campaigning(target)) continue;
    for (const { jur: from, w: src } of all) {
      if (from === to) continue;
      if (from !== 'federal' && to !== 'federal') continue;
      // the state concerned: a state parliament's own state, or (for a state election) that state
      const st = to === 'federal' ? STATE_OF[from as Exclude<JurId, 'federal'>] : STATE_OF[to as Exclude<JurId, 'federal'>];
      const rows = overlapSeats(from, to, st);
      if (!rows.length) continue;
      const targets = marginals(target, rows, 8);
      // the two leaders
      for (const L of leadersOf(src)) {
        if (L.person.isPlayer) continue; // the player decides for themselves
        if (!sameSide(target, L.party)) continue;
        const pull = (L.approval - 42) / 40; // a popular leader helps; an unpopular one is a drag
        const key = `xc-${from}-${L.person.id}-${target.electionDate}`;
        if (pull < -0.1) {
          // kept off the trail, and their party pays a little for it anyway
          for (const r of targets.slice(0, 4)) addEffort(target, r.id, L.party, -0.015 * rng.range(0.6, 1.2));
          if (!target.flags[key]) {
            target.flags[key] = true;
            news(target, { outlet: 'The Australian', headline: `${TAG[from]} ${L.office} ${fullName(L.person)} kept away from the ${to === 'federal' ? 'federal' : `${TAG[to]}`} campaign`, tone: 'bad' });
          }
          continue;
        }
        const amt = Math.min(0.12, 0.05 * pull + 0.02) * rng.range(0.7, 1.3);
        for (const r of targets) addEffort(target, r.id, L.party, amt);
        const bloc = blocOf(sameSide(target, L.party)!);
        if (bloc) notePoll(target, `${TAG[from]} ${L.office === 'Prime Minister' || L.office === 'Premier' || L.office === 'Chief Minister' ? 'government' : 'opposition'} on the campaign trail`, bloc, amt * 0.15 * (to === 'federal' ? 1 : 2));
        if (!target.flags[key]) {
          target.flags[key] = true;
          const where = rng.pick(targets)?.name;
          news(target, { outlet: rng.pick(['ABC News', 'The Guardian', 'Sky News', 'Nine News']), headline: `${TAG[from]} ${L.office} ${fullName(L.person)} hits the ${to === 'federal' ? 'federal' : TAG[to]} campaign trail${where ? ` in ${where}` : ''}`, tone: 'neutral' });
        }
      }
      // local MPs and candidates doorknock in the overlapping seats
      // ... and so do the other parliament's candidates, in the seat they are standing for
      const locals: { p: Person; seatId: string }[] = [];
      const rowIds = new Set(rows.map((r) => r.id));
      const feds = new Set(rows.map((r) => r.fed).filter(Boolean));
      for (const [sid, seat] of Object.entries(src.seats)) {
        const row = seatRow(from, sid);
        if (!row || (to === 'federal' ? !rowIds.has(row.fed ?? '') : !feds.has(sid))) continue;
        const ids = new Set([seat.memberId, ...Object.values(seat.candidates)]);
        for (const pid of ids) {
          const p = src.people[pid];
          if (p && p.alive && !p.retired && !p.isPlayer && (p.party === 'ALP' || isCoalition(p.party) || p.party === 'GRN')) locals.push({ p, seatId: sid });
        }
      }
      for (const { p, seatId } of rng.shuffle(locals).slice(0, 16)) {
        const row = seatRow(from, seatId);
        if (!row) continue;
        // their own patch in the other parliament: the federal division over a state seat, or the state seats under a federal one
        const patch = to === 'federal' ? rows.filter((r) => r.id === row.fed) : rows.filter((r) => r.fed === row.id).slice(0, 3);
        for (const r of patch) addEffort(target, r.id, p.party, 0.01 * rng.range(0.5, 1.5));
      }
    }
  }
}

/** The election the player could campaign in for their party right now, if any. */
export function crossCampaignChoices(s: GameState): { jur: JurId; w: GameState; seats: SeatRow[] }[] {
  const me = player(s);
  const from = jurOf(s);
  const home = seatRow(from, me.seatId);
  const out: { jur: JurId; w: GameState; seats: SeatRow[] }[] = [];
  for (const { jur, w } of worlds(s)) {
    if (jur === from || !campaigning(w)) continue;
    const rows = overlapSeats(from, jur, home?.state ?? (from !== 'federal' ? STATE_OF[from as Exclude<JurId, 'federal'>] : undefined));
    if (rows.length && sameSide(w, me.party)) out.push({ jur, w, seats: rows });
  }
  return out;
}

/** The player joins another parliament's campaign for their side. Returns the report line. */
export function playerCrossCampaign(s: GameState, rng: Rng): string {
  const choice = crossCampaignChoices(s)[0];
  if (!choice) return 'There is no other election in your state to campaign in.';
  const me = player(s);
  const from = jurOf(s);
  const home = seatRow(from, me.seatId);
  const { jur, w } = choice;
  const leader = s.government.pmId === me.id || s.government.oppLeaderId === me.id;
  const minister = !!me.office;
  const star = (leader ? (s.government.pmId === me.id ? 2.4 : 1.8) : minister ? 1.5 : 1) * (0.7 + s.player.stats.popularity / 100) * (0.8 + s.player.stats.recognition / 150);
  // your own patch first, then the closest contests in your state
  const patch = home ? (jur === 'federal' ? choice.seats.filter((r) => r.id === home.fed) : choice.seats.filter((r) => r.fed === home.id)) : [];
  const targets = [...patch, ...marginals(w, choice.seats, 4).filter((r) => !patch.includes(r))].slice(0, leader ? 6 : 4);
  const parts = targets.map((r, i) => {
    const amt = (i < patch.length ? 0.16 : 0.09) * star * rng.range(0.85, 1.15);
    addEffort(w, r.id, me.party, amt);
    return `${r.name} +${amt.toFixed(2)}`;
  });
  const side = sameSide(w, me.party) ?? me.party;
  if (leader) {
    const bloc = blocOf(side);
    if (bloc) {
      const pts = 0.06 * star * (jur === 'federal' ? 0.5 : 1);
      w.national.pressure[bloc] = (w.national.pressure[bloc] ?? 0) + pts;
      notePoll(w, `${TAG[from]} ${s.government.pmId === me.id ? 'government' : 'opposition'} on the campaign trail`, bloc, pts * 0.9);
    }
  }
  news(w, { outlet: rng.pick(['ABC News', 'Nine News', 'The Guardian']), headline: `${fullName(me)} joins the ${jur === 'federal' ? 'federal' : TAG[jur]} campaign for ${w.parties[side]?.short ?? side}`, tone: 'neutral', about: [] });
  // it is good for your standing in the party, and your profile
  s.player.stats.recognition += leader ? 1 : 2;
  s.player.stats.partyLoyalty = Math.min(100, s.player.stats.partyLoyalty + 2);
  s.player.pc += 1;
  void msg;
  return `You campaigned for ${w.parties[side]?.name ?? side} in the ${electionPhrase(jur)} (polling day ${w.electionDate}): ${parts.join(', ')}. The party noticed (+1 political capital).`;
}

/**
 * The name of the side the player would campaign for: "Campaign For Queensland Labor" in a state
 * election, "Campaign For Australian Labor" in a federal one. With no campaign on, it names the
 * parliament next door.
 */
export function crossCampaignLabel(s: GameState): string {
  const me = player(s);
  const from = jurOf(s);
  const live = crossCampaignChoices(s)[0];
  let jur: JurId | undefined = live?.jur;
  let w: GameState | undefined = live?.w;
  if (!w) {
    const home = seatRow(from, me.seatId);
    const st = home?.state;
    const want: JurId | undefined = from !== 'federal' ? 'federal' : st ? JUR_OF_STATE[st] : undefined;
    const found = want ? worlds(s).find((x) => x.jur === want) : undefined;
    jur = found?.jur;
    w = found?.w;
  }
  if (!w || !jur) return 'Campaign For Your Side Next Door';
  // marked so the state localiser leaves "Federal Election" as it is in a state game
  return `\u2060Campaign For ${electionTitle(jur)}`;
}

/** An election's name in title case: "Federal Election", "Victorian State Election", "ACT Election". */
export function electionTitle(j: JurId) {
  if (j === 'federal') return 'Federal Election';
  if (JURISDICTIONS[j].territory) return `${j === 'nt' ? 'Northern Territory' : JUR_ADJ[j]} Election`;
  return `${JUR_ADJ[j]} State Election`;
}
