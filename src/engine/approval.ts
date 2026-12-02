/**
 * Leader approval and Better Prime Minister: a small, explainable model.
 *
 * Approval moves toward a target built from named drivers (the party's standing, the government's
 * record, the economy, the leader's quality, a new leader's honeymoon, time in the job, recent
 * events, and the player's own popularity when they lead), a little each week, with modest noise.
 * Events land at once and fade over a few months. Better Prime Minister follows the gap between the
 * two leaders, with the incumbent's usual lead and a new opposition leader's unfamiliarity, and moves
 * more slowly still. The same drivers are shown to the player, so the numbers can be read and worked.
 */
import { lastNationalPrimary } from './model';
import { clamp } from './helpers';
import type { GameState } from './types';
import type { Rng } from './rng';
import type { PollBloc } from '../data/parties';

export interface Driver {
  label: string;
  value: number;
  /** what the player can do about it */
  tip?: string;
}

const weeksSince = (s: GameState, d?: string) => (d ? Math.max(0, (new Date(s.date).getTime() - new Date(d).getTime()) / (7 * 864e5)) : 999);

function blocs(s: GameState) {
  const gov: PollBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  return { gov, opp: (gov === 'ALP' ? 'COAL' : 'ALP') as PollBloc };
}

/** The drivers of one leader's approval this week, and the level they point to. */
export function approvalDrivers(s: GameState, who: 'pm' | 'opp'): { target: number; drivers: Driver[] } {
  const id = who === 'pm' ? s.government.pmId : s.government.oppLeaderId;
  const p = s.people[id];
  const { gov, opp } = blocs(s);
  const base = lastNationalPrimary(s);
  const bloc = who === 'pm' ? gov : opp;
  const standing = ((s.national.primary[bloc] ?? 0) - (base[bloc] ?? s.national.primary[bloc] ?? 0)) * 0.9;
  const record = ((s.mood?.approval ?? 50) - 50) * (who === 'pm' ? 0.25 : -0.08);
  const e = s.national.economy;
  const econ = who === 'pm' ? clamp((e.growth - 2) * 0.9 - (e.unemployment - 4.3) * 1.1 - (e.inflation - 2.6) * 0.9 + (e.wages - 3.2) * 0.6, -6, 4) : 0;
  const quality = ((p?.quality ?? 6) - 6) * 1.5;
  const from = who === 'pm' ? s.national.apprIds?.pmFrom : s.national.apprIds?.oppFrom;
  const wk = weeksSince(s, from);
  const honey = who === 'pm' ? 8 * Math.exp(-wk / 18) : 5 * Math.exp(-wk / 14);
  // the longer a leader has the job, the more voters hold against them
  const wear = who === 'pm' ? -Math.min(7, (wk / 52) * 1.4) : -Math.min(3, (wk / 52) * 0.7);
  const shock = (s.national.apprShock ?? { pm: 0, opp: 0 })[who];
  const campaign = s.phase === 'campaign' && who === 'opp' ? 2.5 : 0;
  const mine = id === s.player.personId ? (s.player.stats.popularity - 30) * 0.22 : 0;
  const drivers: Driver[] = [
    { label: `Party vote since the election`, value: standing, tip: 'Win back voters: campaign, announce policy that suits the moment, keep the party united.' },
    ...(who === 'pm' ? [{ label: 'The government’s record', value: record, tip: 'Passed bills, kept pledges and a well-received budget lift it.' }, { label: 'The economy and cost of living', value: econ, tip: 'Growth and wages help; unemployment and inflation hurt the Prime Minister most.' }] : [{ label: 'Against the government’s record', value: record }]),
    { label: 'Leader’s own standing', value: quality, tip: 'Media, debates and a clean record build it over time.' },
    ...(honey > 0.3 ? [{ label: 'New leader’s honeymoon', value: honey, tip: 'It fades over a few months: use it.' }] : []),
    ...(wear < -0.3 ? [{ label: 'Time in the job', value: wear }] : []),
    ...(Math.abs(shock) > 0.3 ? [{ label: 'Recent decisions and events', value: shock, tip: 'Scandals, splits and bad budgets bite at once and fade over a few months.' }] : []),
    ...(campaign ? [{ label: 'Campaign attention', value: campaign }] : []),
    ...(Math.abs(mine) > 0.3 ? [{ label: 'Your popularity', value: mine, tip: 'Raise it with media, events and local work.' }] : []),
  ];
  const target = clamp((who === 'pm' ? 44 : 37) + drivers.reduce((a, d) => a + d.value, 0), 18, 76);
  return { target, drivers };
}

/** Better Prime Minister (or Premier): the level it is heading to this week. */
export function ppmTarget(s: GameState) {
  const pmA = s.national.pmApproval;
  const opA = s.national.oppApproval;
  const oppWeeks = weeksSince(s, s.national.apprIds?.oppFrom);
  // a new opposition leader is not yet known: more voters say "don't know", fewer pick them
  const unknown = 7 * Math.exp(-oppWeeks / 22);
  const undecided = clamp(13 + unknown - (s.phase === 'campaign' ? 3 : 0) - Math.abs(pmA - opA) * 0.08, 7, 26);
  const pm = clamp((100 - undecided) / 2 + 5 + (pmA - opA) * 0.45 + unknown * 0.4, 18, 72);
  return { pm, opp: 100 - undecided - pm, undecided };
}

/** One week of movement. */
export function stepApproval(s: GameState, rng: Rng) {
  const n = s.national;
  const ids = n.apprIds;
  const pmNew = !ids || ids.pm !== s.government.pmId;
  const opNew = !ids || ids.opp !== s.government.oppLeaderId;
  n.apprIds = {
    pm: s.government.pmId,
    opp: s.government.oppLeaderId,
    pmFrom: pmNew ? (ids ? s.date : s.government.since ?? s.date) : ids!.pmFrom,
    oppFrom: opNew ? (ids ? s.date : s.government.since ?? s.date) : ids!.oppFrom,
  };
  const sh = (n.apprShock = n.apprShock ?? { pm: 0, opp: 0 });
  for (const who of ['pm', 'opp'] as const) {
    const key = who === 'pm' ? 'pmApproval' : 'oppApproval';
    const { target } = approvalDrivers(s, who);
    const fresh = who === 'pm' ? pmNew : opNew;
    // a new leader starts most of the way to their own level rather than inheriting the old one
    if (fresh && ids) n[key] = n[key] * 0.3 + target * 0.7;
    else n[key] = n[key] + 0.12 * (target - n[key]) + rng.normal(0, 0.7);
    n[key] = clamp(n[key], 8, 85);
  }
  sh.pm = clamp(sh.pm * 0.94, -20, 20);
  sh.opp = clamp(sh.opp * 0.94, -20, 20);
  const t = ppmTarget(s);
  const cur = n.ppm ?? t;
  const k = pmNew || opNew ? 0.6 : 0.18;
  const pm = cur.pm + k * (t.pm - cur.pm) + rng.normal(0, 0.5);
  const und = cur.undecided + k * (t.undecided - cur.undecided);
  n.ppm = { pm: clamp(pm, 15, 75), undecided: clamp(und, 6, 28), opp: 0 };
  n.ppm.opp = 100 - n.ppm.pm - n.ppm.undecided;
}
