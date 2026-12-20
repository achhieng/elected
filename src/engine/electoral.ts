// Electoral systems. Every parliament starts with the system it really uses (preferential voting in
// Australia's single-member seats, Hare-Clark in Tasmania and the ACT, MMP in New Zealand) and can
// legislate for another: preferential (instant runoff), first past the post, mixed-member
// proportional, or multi-member electorates counted by single transferable vote. A new system takes
// effect at the next general election.
//
// The engine reads the system from the jurisdiction flags (JUR.mmp, JUR.fptp, JUR.hareClark), so a
// change of system sets those flags, and for multi-member electorates groups the single-member
// seats into districts of about five, each a "place" in its district as Tasmania's are.
import { JUR, JURISDICTIONS, type JurId } from './jur';
import { SEATS, syncListPlaces } from './model';
import { GEO } from '../data/geo';
import { SYSTEM_VALUES, setElectoralCurrent } from '../data/policies';
import { addHistory } from './people';
import { log, msg, news } from './helpers';
import type { GameState, SeatData } from './types';

export type ElectoralSystem = (typeof SYSTEM_VALUES)[number];

export const SYSTEM_INFO: Record<ElectoralSystem, { name: string; short: string; desc: string }> = {
  irv: { name: 'Preferential voting', short: 'Preferential', desc: 'One member per seat. Voters number the candidates; the lowest is excluded and their votes passed on until someone has a majority.' },
  fptp: { name: 'First past the post', short: 'First past the post', desc: 'One member per seat. Voters mark one candidate; whoever has the most votes wins, majority or not.' },
  mmp: { name: 'Mixed-member proportional', short: 'MMP', desc: 'Two votes: one for a local electorate member, won first past the post, and a party vote. List seats top each party up to its share of the party vote (5% or one electorate to qualify).' },
  stv: { name: 'Multi-member electorates (single transferable vote)', short: 'Multi-member STV', desc: 'Each electorate elects several members. A candidate needs a quota; surpluses and the votes of excluded candidates pass on by preference.' },
};

/** The system a parliament uses before any reform. */
export const defaultSystem = (j: JurId): ElectoralSystem => (JURISDICTIONS[j]?.mmp ? 'mmp' : JURISDICTIONS[j]?.hareClark ? 'stv' : JURISDICTIONS[j]?.fptp ? 'fptp' : 'irv');

/** Systems chosen by law, by parliament (filled from the saved games). */
const chosen: Partial<Record<JurId, ElectoralSystem>> = {};

/** Read the systems a game (and the parliaments running behind it) have legislated for. */
export function registerSystems(g?: Pick<GameState, 'settings' | 'electoralSystem' | 'others'> | null) {
  for (const k of Object.keys(chosen)) delete chosen[k as JurId];
  if (!g) return;
  const main = (g.settings?.jurisdiction ?? 'federal') as JurId;
  if (g.electoralSystem) chosen[main] = g.electoralSystem;
  for (const [j, w] of Object.entries(g.others ?? {})) if (w?.electoralSystem) chosen[j as JurId] = w.electoralSystem;
}

/** The system a parliament uses now. */
export const systemOf = (j: JurId = JUR.id): ElectoralSystem => chosen[j] ?? defaultSystem(j);

// ---------------------------------------------------------------- seat data
type Orig = Pick<SeatData, 'electorate' | 'slot' | 'members' | 'elected'>;
const orig = new WeakMap<SeatData, Orig>();
const remember = (d: SeatData) => {
  if (!orig.has(d)) orig.set(d, { electorate: d.electorate, slot: d.slot, members: d.members, elected: d.elected });
};
function restore(d: SeatData) {
  const o = orig.get(d);
  if (!o) return;
  d.electorate = o.electorate;
  d.slot = o.slot;
  d.members = o.members;
  d.elected = o.elected;
}

/**
 * Multi-member electorates for a parliament of single-member seats: within each state (or region),
 * the seats are gathered into districts of about `k` neighbours, each named after the seat at its
 * centre. Every old seat becomes one place in its district.
 */
export function groupDistricts(k = 5) {
  const seats = SEATS.filter((d) => !d.list);
  const at = (d: SeatData): [number, number] => {
    const l = GEO.seats[d.id]?.label;
    return l?.main ?? Object.values(l ?? {})[0] ?? [0, 0];
  };
  const centre = (ds: SeatData[]): [number, number] => {
    const pts = ds.map(at);
    return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  };
  const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const groupOf = (d: SeatData) => (JUR.state ? d.region ?? d.state : d.state);
  const groups = new Map<string, SeatData[]>();
  for (const d of seats) groups.set(groupOf(d), [...(groups.get(groupOf(d)) ?? []), d]);
  const used = new Set<string>();
  for (const [, ds] of groups) {
    let left = [...ds];
    let m = Math.max(1, Math.round(ds.length / k));
    while (left.length) {
      const size = Math.ceil(left.length / m);
      // start from the seat furthest from the middle of what is left, and take its nearest neighbours
      const c = centre(left);
      const anchor = [...left].sort((a, b) => dist(at(b), c) - dist(at(a), c))[0];
      const district = [...left].sort((a, b) => dist(at(a), at(anchor)) - dist(at(b), at(anchor))).slice(0, size);
      left = left.filter((d) => !district.includes(d));
      m--;
      const mid = centre(district);
      let name = [...district].sort((a, b) => dist(at(a), mid) - dist(at(b), mid))[0].name;
      if (used.has(name)) name = `${name} (${groupOf(district[0])})`;
      used.add(name);
      district
        .sort((a, b) => a.name.localeCompare(b.name))
        .forEach((d, i) => {
          d.electorate = name;
          d.slot = i + 1;
          d.members = district.length;
          d.elected = undefined;
        });
    }
  }
}

/**
 * Set the module tables to a parliament's electoral system. Called whenever a parliament's tables are
 * switched in (after its seats and policies), and when a reform takes effect.
 */
export function applySystemFlags(j: JurId = JUR.id) {
  const base = JURISDICTIONS[j];
  if (!base) return;
  const sys = systemOf(j);
  for (const d of SEATS) {
    remember(d);
    restore(d);
  }
  JUR.mmp = sys === 'mmp';
  JUR.fptp = sys === 'fptp';
  JUR.hareClark = sys === 'stv' ? base.hareClark || 5 : 0;
  // the Nordic lists count by list PR while the multi-member constituencies stand
  JUR.listPR = sys === 'stv' ? base.listPR : undefined;
  const electorates = SEATS.filter((d) => !d.list).length;
  JUR.mmpSeats = sys === 'mmp' ? (base.mmp ? 120 : Math.round(electorates / 0.6)) : undefined;
  if (sys === 'stv' && !base.hareClark) groupDistricts(5);
  setElectoralCurrent(SYSTEM_VALUES.indexOf(sys));
}

// ---------------------------------------------------------------- reform
/** A reform bill has become law: the new system is used from the next general election. */
export function scheduleReform(s: GameState, system: ElectoralSystem, bill?: string) {
  const now = s.electoralSystem ?? systemOf();
  if (system === now) {
    delete s.electoralReform;
    return;
  }
  s.electoralReform = { system, passed: s.date, bill };
  const info = SYSTEM_INFO[system];
  log(s, { kind: 'bill', text: `${JUR.name} will elect its ${JUR.house} by ${info.name.toLowerCase()} from the next election` });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Electoral reform passes: ${info.short} from the next election`, tone: 'neutral' });
  msg(s, { from: s.chiefOfStaffId, title: `A new electoral system: ${info.name}`, body: `${bill ?? 'The reform'} is law. From the next general election: ${info.desc}`, kind: 'info' });
}

/** At the start of a general election: a reform passed this term takes effect. */
export function adoptReform(s: GameState) {
  const r = s.electoralReform;
  if (!r) return;
  delete s.electoralReform;
  const was = systemOf();
  s.electoralSystem = r.system;
  chosen[JUR.id] = r.system;
  // leaving MMP: the list seats go with the old Parliament
  if (was === 'mmp' && r.system !== 'mmp') {
    for (const id of Object.keys(s.seats)) {
      if (!id.startsWith('list-')) continue;
      const m = s.people[s.seats[id].memberId];
      if (m) {
        addHistory(m, s.date, 'List seat abolished by electoral reform');
        if (m.seatId === id) m.seatId = undefined;
      }
      delete s.seats[id];
    }
  }
  applySystemFlags(JUR.id);
  syncListPlaces(s);
  log(s, { kind: 'election', text: `The first election under ${SYSTEM_INFO[r.system].name.toLowerCase()}` });
}
