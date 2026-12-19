import { type PollBloc } from '../data/parties';
import { POLLSTERS } from '../data/names';
import { nationalTpp, STATES } from './model';
import { pollKeys } from './newParty';
import { newId } from './people';
import type { GameState, Poll } from './types';
import type { Rng } from './rng';
import { JUR } from './jur';

export function publishPoll(state: GameState, rng: Rng, pollsterName?: string): Poll {
  const ps = pollsterName ? POLLSTERS.find((p) => p.name === pollsterName)! : rng.pick(POLLSTERS);
  const acc = state.settings.pollAccuracy === 'accurate' ? 0.6 : state.settings.pollAccuracy === 'wild' ? 1.7 : 1;
  const sample = Math.round(ps.sample * rng.range(0.85, 1.15));
  const primary = {} as Record<PollBloc, number>;
  let tot = 0;
  const keys = pollKeys(state) as PollBloc[];
  for (const b of keys) {
    const p = state.national.primary[b] ?? 0;
    const sd = Math.sqrt((p * (100 - p)) / sample) * acc;
    const house = (ps.house as Record<string, number>)[b] ?? 0;
    primary[b] = Math.max(0.5, p + house * acc + rng.normal(0, sd));
    tot += primary[b];
  }
  for (const b of keys) primary[b] = Math.round(((primary[b] / tot) * 100) * 2) / 2;
  const tpp = Math.round(nationalTpp(primary) * 2) / 2;
  const poll: Poll = {
    id: newId(state, 'poll'),
    week: state.week,
    date: state.date,
    pollster: ps.name,
    sample,
    primary,
    tpp,
    pmApproval: Math.round(state.national.pmApproval + rng.normal(0, 1.6 * acc)),
    oppApproval: Math.round(state.national.oppApproval + rng.normal(0, 1.6 * acc)),
    preferredPM: Math.round(twoWayPreferred(state) + rng.normal(0, 1.5 * acc)),
  };
  state.polls.unshift(poll);
  if (state.polls.length > 500) state.polls.length = 500;
  return poll;
}

/**
 * Mend a national vote that has gone non-numeric (an old save, or a party that vanished mid-sum):
 * a missing share falls back to the last poll's figure, then the whole vote is put back to 100.
 */
export function repairNational(state: GameState) {
  const n = state.national;
  const prim = n.primary as Record<string, number>;
  const last = (state.polls[0]?.primary ?? {}) as Record<string, number>;
  let broken = false;
  for (const k of Object.keys(prim)) {
    if (Number.isFinite(prim[k])) continue;
    broken = true;
    prim[k] = Number.isFinite(last[k]) ? last[k] : 1;
  }
  if (broken) {
    const t = Object.values(prim).reduce((a, b) => a + b, 0) || 1;
    for (const k of Object.keys(prim)) prim[k] = (prim[k] / t) * 100;
  }
  if (!Number.isFinite(n.pmApproval)) n.pmApproval = Number.isFinite(state.polls[0]?.pmApproval) ? state.polls[0].pmApproval : 42;
  if (!Number.isFinite(n.oppApproval)) n.oppApproval = Number.isFinite(state.polls[0]?.oppApproval) ? state.polls[0].oppApproval : 38;
  // polls already published with a broken figure are dropped from the record
  state.polls = state.polls.filter((p) => Object.values(p.primary).every((v) => Number.isFinite(v)) && Number.isFinite(p.pmApproval));
  if (state.trend) state.trend = state.trend.filter((t) => Object.values(t.primary).every((v) => Number.isFinite(v)) && Number.isFinite(t.tpp));
  return broken;
}

/**
 * New Zealand: there is no party vote for "Independent". Any share that has collected under that key
 * (issue moods, surges, an MP going independent) belongs with the minor parties.
 */
export function nzNoIndependentPartyVote(state: GameState) {
  if (!JUR.mmp) return;
  const prim = state.national.primary as Record<string, number>;
  // spread across every party in proportion (dumping it in Others each week made Others snowball)
  if (!Number.isFinite(prim.IND)) prim.IND = 0;
  const ind = prim.IND;
  if (ind > 0) {
    prim.IND = 0;
    const rest = Object.entries(prim).filter(([k]) => k !== 'IND').reduce((a, [, v]) => a + v, 0) || 1;
    for (const k of Object.keys(prim)) if (k !== 'IND') prim[k] += (prim[k] / rest) * ind;
  }
  if (state.national.pressure && (state.national.pressure as Record<string, number>).IND) (state.national.pressure as Record<string, number>).IND = 0;
}

/**
 * Old New Zealand saves: NZ Loyal was counted inside Others (so its seat card showed every minor
 * party's vote as its own), and Others had swollen with the independent vote. Loyal gets its own
 * share, Others goes back toward its normal size, and the difference returns to the parties.
 */
export function migrateNzMinor(state: GameState) {
  // v132: ACT and NZ First have two factions each
  if (state.settings?.jurisdiction === 'nz' && !state.flags?.nzFactions132) {
    (state.flags = state.flags ?? {}).nzFactions132 = true;
    const act = state.parties.ACTNZ;
    if (act && (act.factions?.length ?? 0) <= 1) act.factions = [{ id: 'unaligned', name: 'Classical Liberals', econ: 7, social: -1, share: 0.6, color: '#c79a00' }, { id: 'liberty', name: 'Libertarians', econ: 9, social: -4, share: 0.4, color: '#7a5c00' }];
    const nzf = state.parties.ONP;
    if (nzf && (nzf.factions?.length ?? 0) <= 1) nzf.factions = [{ id: 'unaligned', name: 'Conservatives', econ: 2, social: 6, share: 0.55, color: '#555555' }, { id: 'populist', name: 'Populists', econ: -1, social: 7, share: 0.45, color: '#1a1a1a' }];
  }
  if (state.settings?.jurisdiction !== 'nz' || state.flags?.nzMinor127) return;
  const prim = state.national.primary as Record<string, number>;
  const loyal = state.parties.NZL;
  if (loyal && !loyal.defunct) {
    loyal.ownPoll = true;
    if (!(prim.NZL > 0)) {
      const take = Math.min((prim.OTH ?? 0) * 0.35, 1.6);
      prim.NZL = take;
      prim.OTH = Math.max(0, (prim.OTH ?? 0) - take);
    }
  }
  if ((prim.OTH ?? 0) > 4.5) {
    const excess = prim.OTH - 3.2;
    prim.OTH = 3.2;
    const rest = Object.entries(prim).filter(([k]) => k !== 'OTH' && k !== 'IND').reduce((a, [, v]) => a + v, 0) || 1;
    for (const k of Object.keys(prim)) if (k !== 'OTH' && k !== 'IND') prim[k] += (prim[k] / rest) * excess;
  }
  prim.IND = 0;
  state.flags = state.flags ?? {};
  state.flags.nzMinor127 = true;
}

export function pollAverage(state: GameState, weeks = 5) {
  const recent = state.polls.filter((p) => p.week > state.week - weeks);
  const use = recent.length ? recent : state.polls.slice(0, 3);
  if (!use.length) return { primary: { ...state.national.primary }, tpp: nationalTpp(state.national.primary), n: 0 };
  const primary = {} as Record<PollBloc, number>;
  for (const b of pollKeys(state) as PollBloc[]) {
    // a party polled only since it was founded: average the polls that asked about it
    const asked = use.filter((p) => Number.isFinite(p.primary[b]));
    primary[b] = asked.length ? asked.reduce((a, p) => a + p.primary[b], 0) / asked.length : state.national.primary[b] ?? 0;
  }
  return { primary, tpp: use.reduce((a, p) => a + p.tpp, 0) / use.length, n: use.length };
}

export function recordTrend(state: GameState) {
  const avg = pollAverage(state, 4);
  state.trend.push({ week: state.week, date: state.date, primary: avg.primary, tpp: avg.tpp, pmApproval: state.national.pmApproval, oppApproval: state.national.oppApproval, pmId: state.government?.pmId, oppId: state.government?.oppLeaderId, others: otherLeaders(state, avg.primary as Record<string, number>) });
  if (state.trend.length > 400) state.trend.shift();
}

/** A private seat poll: the hidden model plus a big margin of error. */
export function seatPollResult(state: GameState, rng: Rng, prim: Record<string, number>, sample = 600) {
  const out: Record<string, number> = {};
  let t = 0;
  for (const [p, v] of Object.entries(prim)) {
    const sd = Math.sqrt((v * (100 - v)) / sample);
    out[p] = Math.max(0.5, v + rng.normal(0, sd));
    t += out[p];
  }
  for (const k of Object.keys(out)) out[k] = Math.round((out[k] / t) * 1000) / 10;
  return out;
}

export function stateSwingDrift(state: GameState, rng: Rng) {
  for (const st of STATES) {
    const s = state.national.state[st];
    for (const b of ['ALP', 'COAL'] as PollBloc[]) {
      const v = (s[b] ?? 0) * 0.97 + rng.normal(0, 0.12);
      s[b] = Math.max(-4, Math.min(4, v));
    }
    // keep ALP and Coalition state swings roughly opposite
    s.COAL = (s.COAL ?? 0) * 0.5 - (s.ALP ?? 0) * 0.5;
  }
}

/**
 * Better Prime Minister (or Premier): the head-to-head question pollsters ask alongside approval.
 * Built from each leader's approval, with the usual lead an incumbent enjoys.
 */
export function preferredLeader(pmApproval: number, oppApproval: number) {
  const diff = pmApproval - oppApproval;
  const undecided = Math.max(7, Math.min(24, 14 - Math.abs(diff) * 0.08));
  const pm = Math.max(18, Math.min(72, (100 - undecided) / 2 + 5 + diff * 0.45));
  return { pm: Math.round(pm * 10) / 10, opp: Math.round((100 - undecided - pm) * 10) / 10, undecided: Math.round(undecided * 10) / 10 };
}
/** This week's Better Prime Minister figures: the smoothed series the game keeps, or the formula for an old save. */
export function currentPreferred(w: GameState) {
  const p = w.national.ppm;
  if (!p || !Number.isFinite(p.pm)) return preferredLeader(w.national.pmApproval, w.national.oppApproval);
  return { pm: Math.round(p.pm * 10) / 10, opp: Math.round(p.opp * 10) / 10, undecided: Math.round(p.undecided * 10) / 10 };
}
/** The head to head as pollsters report it: the Prime Minister's share of those who chose. */
function twoWayPreferred(w: GameState) {
  const c = currentPreferred(w);
  return (c.pm / Math.max(1, c.pm + c.opp)) * 100;
}

/**
 * Preferred leader with every party leader polled: the head to head, plus the leader of any party
 * on more than 10% taking a share (mostly from the undecided).
 */
export function preferredAllLeaders(w: GameState): { undecided: number; rows: { id: string; party: string; share: number; role: 'pm' | 'opp' | 'minor' }[] } {
  const base = currentPreferred(w);
  const prim = w.national.primary as Record<string, number>;
  const minors: { id: string; party: string; share: number; role: 'minor' }[] = [];
  const nzOnly = w.settings?.jurisdiction === 'nz';
  const ca = w.settings?.jurisdiction === 'ca' || w.settings?.jurisdiction === 'caprov';
  const nz = nzOnly || ca;
  // New Zealand's polls name every party leader (ACT's, New Zealand First's, Te Pāti Māori's ...)
  const pairs: [string, string][] = nz ? Object.keys(prim).filter((b) => !['ALP', 'COAL', 'IND', 'OTH'].includes(b)).map((b) => [b, b]) : [['GRN', 'GRN'], ['ONP', 'ONP']];
  for (const [bloc, party] of pairs) {
    const v = prim[bloc] ?? 0;
    const id = w.leaders[party];
    const p = w.people[id ?? ''];
    if (v < (nzOnly ? 2.5 : ca ? 6 : 10) || !p || p.id === w.government.pmId || p.id === w.government.oppLeaderId) continue;
    const appr = Math.max(12, Math.min(62, 30 + (v - 10) * 1.1 + (p.quality - 5) * 2));
    minors.push({ id: p.id, party, share: nz ? Math.max(1, Math.min(12, v * 0.45 + (p.quality - 5) * 0.5)) : Math.max(2, appr * 0.16), role: 'minor' });
  }
  minors.sort((a, b) => b.share - a.share);
  const take = minors.reduce((a, m) => a + m.share, 0);
  const fromUnd = Math.max(0, Math.min(base.undecided - 4, take * 0.6));
  const rest = take - fromUnd;
  const pm = w.people[w.government.pmId];
  const op = w.people[w.government.oppLeaderId];
  return {
    undecided: base.undecided - fromUnd,
    rows: [
      ...(pm ? [{ id: pm.id, party: pm.party, share: base.pm - rest / 2, role: 'pm' as const }] : []),
      ...(op ? [{ id: op.id, party: op.party, share: base.opp - rest / 2, role: 'opp' as const }] : []),
      ...minors,
    ],
  };
}

/**
 * Approval of every other party leader the pollsters ask about. It follows the party's own vote
 * and the leader's standing, and moves slowly week to week (the same leader keeps their level).
 */
function otherLeaders(state: GameState, primary: Record<string, number>) {
  const out: Record<string, number> = {};
  const last = state.trend[state.trend.length - 1]?.others ?? {};
  const skip = new Set([state.government?.pmId, state.government?.oppLeaderId]);
  for (const [party, id] of Object.entries(state.leaders ?? {})) {
    const p = id ? state.people[id] : undefined;
    if (!p || skip.has(id) || !p.alive || p.retired) continue;
    const share = primary[party] ?? (party === 'NAT' ? 4.5 : party === 'LNP' || party === 'LIB' ? (primary.COAL ?? 30) * 0.7 : 2.5);
    // a stable personal lean from the name, so each leader has a level of their own
    let h = 0;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 997;
    const target = 30 + Math.min(14, share * 0.75) + ((p.quality ?? 5) - 5) * 1.3 + ((h % 11) - 5) * 0.6;
    const prev = last[id];
    out[id] = Math.round((prev === undefined ? target : prev * 0.85 + target * 0.15 + ((state.week * 7 + h) % 5 - 2) * 0.4) * 10) / 10;
  }
  return out;
}
