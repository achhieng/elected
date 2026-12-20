// The Nordic local elections, run beside the national game. On polling day each party's local vote
// moves from its last local result with its national polling since then (and the player's own local
// campaign), the councils' seats follow the vote, the municipal map changes hands where a party's
// tide is strongest, and the big councils' leaders change with their councils.
import { JUR } from './jur';
import { blocOf } from '../data/parties';
import { LOCAL_LAST, LOCAL_GEO, localAfter, type LocalResult, type LocalTier, type LocalOffice } from '../data/nordicLocal';
import { NORDIC_VOTE, type NordicId } from '../data/nordic';
import { msg, news, log, player } from './helpers';
import { regimeTier } from './regime';
import { fullName } from './people';
import type { GameState } from './types';

export interface LocalState {
  history: LocalResult[];
  next: string;
  /** the player's campaign for the local elections, by party (vote points) */
  push: Record<string, number>;
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

export function localOf(s: GameState): LocalState | undefined {
  const id = JUR.nordic as NordicId | undefined;
  if (!id) return undefined;
  const g = s;
  g.local ??= { history: [{ ...LOCAL_LAST[id], munis: LOCAL_GEO[id]?.munis.map((m) => m.w) }], next: localAfter(id, s.date), push: {} };
  return g.local;
}

/** A party's national vote now (its polling bloc) and at the last general election. */
function nationalShift(s: GameState, id: NordicId, p: string) {
  const b = blocOf(p, s.parties);
  const now = (s.national.primary as Record<string, number>)[b] ?? 0;
  const base = NORDIC_VOTE[id][b] ?? now;
  return { now, base };
}

/** Project a tier from the last one: each party moves with its national polling, then the seats follow. */
function projectTier(s: GameState, id: NordicId, last: LocalTier, push: Record<string, number>, salt: string): LocalTier {
  const raw: Record<string, number> = {};
  for (const [p, r] of Object.entries(last.parties)) {
    if (p === 'OTH') {
      raw[p] = r.pct;
      continue;
    }
    const { now, base } = nationalShift(s, id, p);
    // local politics follows the national mood at about three-quarters strength, with some local noise
    const swing = (now - base) * 0.75 + (hash(`${salt}|${p}`) - 0.5) * 1.6 + (push[p] ?? 0);
    raw[p] = Math.max(0.2, r.pct + swing);
  }
  const tot = Object.values(raw).reduce((a, b) => a + b, 0) || 1;
  const parties: LocalTier['parties'] = {};
  // the seats follow the vote, keeping each party's own seats-per-vote (rural parties win more councils)
  const eff: Record<string, number> = {};
  for (const [p, r] of Object.entries(last.parties)) eff[p] = r.pct > 0 ? r.seats / r.pct : 0;
  const wantSeats: Record<string, number> = {};
  for (const p of Object.keys(raw)) wantSeats[p] = ((raw[p] / tot) * 100) * (eff[p] || last.seats / 100);
  const wt = Object.values(wantSeats).reduce((a, b) => a + b, 0) || 1;
  let given = 0;
  const keys = Object.keys(raw);
  keys.forEach((p, i) => {
    const n = i === keys.length - 1 ? last.seats - given : Math.round((wantSeats[p] / wt) * last.seats);
    given += n;
    parties[p] = { pct: Math.round((raw[p] / tot) * 10000) / 100, seats: Math.max(0, n) };
  });
  return { name: last.name, parties, seats: last.seats };
}

/** Hold the local elections: the councils, the municipal map and the big offices. */
export function holdLocalElections(s: GameState) {
  const id = JUR.nordic as NordicId | undefined;
  const L = localOf(s);
  if (!id || !L) return;
  const last = L.history[L.history.length - 1];
  const municipal = regimeTier(s, projectTier(s, id, last.municipal, L.push, `${s.date}|m`));
  const regional = regimeTier(s, projectTier(s, id, last.regional, L.push, `${s.date}|r`));
  // the municipal map: a municipality changes hands where its winner fell back and a rival surged
  const gain = (p: string) => (municipal.parties[p]?.pct ?? 0) / Math.max(0.5, last.municipal.parties[p]?.pct ?? 0.5);
  const contenders = Object.keys(municipal.parties).filter((p) => p !== 'OTH').sort((a, b) => gain(b) - gain(a));
  const munis = last.munis?.map((w, i) => {
    const best = contenders.find((c) => c !== w) ?? w;
    const edge = gain(best) - gain(w);
    return edge > 0 && hash(`${s.date}|muni|${i}`) < Math.min(0.6, edge * 1.4) ? best : w;
  });
  // the big councils: the leader changes with the largest party's fortunes there
  const offices: LocalOffice[] = last.offices.map((o, i) => {
    const best = contenders[0];
    const edge = gain(best) - gain(o.party);
    if (best !== o.party && edge > 0.08 && hash(`${s.date}|off|${i}`) < Math.min(0.7, edge * 2)) return { ...o, party: best, name: 'a new leader' };
    return { ...o };
  });
  const res: LocalResult = { date: s.date, label: `${s.date.slice(0, 4)} local elections`, municipal, regional, offices, munis };
  L.history.push(res);
  L.next = localAfter(id, s.date);
  L.push = {};
  // the news, and what it means for the player's party
  const top = Object.entries(municipal.parties).filter(([p]) => p !== 'OTH').sort((a, b) => b[1].pct - a[1].pct);
  const name = (p: string) => s.parties[p]?.short ?? p;
  const delta = (p: string) => (municipal.parties[p]?.pct ?? 0) - (last.municipal.parties[p]?.pct ?? 0);
  const line = top.slice(0, 5).map(([p, r]) => `${name(p)} ${r.pct.toFixed(1)}% (${delta(p) >= 0 ? '+' : '−'}${Math.abs(delta(p)).toFixed(1)})`).join(', ');
  news(s, { outlet: id === 'kh' ? 'Mekong Wire' : 'Nordic Broadcasting Service', headline: `Local elections: ${name(top[0][0])} the largest party in the councils, ${top[0][1].pct.toFixed(1)}%`, tone: 'neutral' });
  log(s, { kind: 'election', text: `Local elections: ${line}` });
  const me = player(s);
  const mine = delta(me.party);
  const pp = municipal.parties[me.party];
  if (pp) {
    s.player.pc += mine > 1 ? 3 : mine > 0 ? 1 : 0;
    s.player.stats.localPopularity = Math.max(0, Math.min(100, s.player.stats.localPopularity + (L.history.length > 1 ? Math.max(-3, Math.min(4, mine)) : 0)));
  }
  msg(s, {
    from: s.chiefOfStaffId,
    title: `The local elections: ${s.parties[me.party]?.short ?? me.party} ${pp ? `${pp.pct.toFixed(1)}%` : 'not standing'}`,
    body: `The councils have been elected. ${line}.\n\n${pp ? `Your party won ${pp.pct.toFixed(1)}% (${mine >= 0 ? 'up' : 'down'} ${Math.abs(mine).toFixed(1)} on last time) and ${pp.seats.toLocaleString()} municipal councillors.` : ''} ${fullName(me)}, the national campaign starts from here.`,
    kind: 'info',
    popup: true,
  });
}

/** Each week: hold the local elections when they fall due. */
export function localWeekly(s: GameState) {
  const L = localOf(s);
  if (!L) return;
  if (s.date >= L.next) holdLocalElections(s);
}

/** The player's local campaign: days in the councils' streets and squares. */
export function localCampaign(s: GameState, strength: number) {
  const L = localOf(s);
  if (!L) return 0;
  const p = player(s).party;
  const add = Math.min(1.5 - (L.push[p] ?? 0), strength);
  L.push[p] = (L.push[p] ?? 0) + Math.max(0, add);
  return Math.max(0, add);
}
/** Days until the next local elections (or undefined outside the Nordic games). */
export function daysToLocal(s: GameState) {
  const L = localOf(s);
  if (!L) return undefined;
  return Math.round((Date.parse(L.next) - Date.parse(s.date)) / 86400000);
}
