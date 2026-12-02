// New taxes cost votes. When a government brings in a bill (or a Budget) that raises taxes, voters
// react at once: the governing party drops in the polls and the leader's approval falls. It is
// much worse when the tax was never taken to the election, and much softer when it was promised.
import { billLines, latestReport } from './stats';
import { stateFinances } from './budget';
import { JUR } from './jur';
import { approvalHit, clamp, msg, news, player, pressure } from './helpers';
import { blocOf } from '../data/parties';
import type { Bill, GameState } from './types';

/** $bn a year of new tax revenue in a bill (tax cuts do not count). */
export function newTaxIn(b: Pick<Bill, 'area' | 'provisions' | 'effect'>): number {
  if (!b.area) return 0;
  const lines = billLines(b.area, b.provisions ?? {});
  return Object.entries(lines)
    .filter(([k, v]) => k.startsWith('tax:') && v > 0)
    .reduce((a, [, v]) => a + v, 0);
}

/** Whether the party promised this measure at the last election. */
function promised(s: GameState, b: Bill) {
  return (s.pledges ?? []).some((p) => (p.status === 'made' || p.status === 'legislated') && p.party === b.party && (p.policyId === b.area || (b.area ?? '').includes(p.policyId)));
}

/**
 * The public's reaction to a tax rise in a bill: points off the sponsoring side's primary vote
 * and off its leader's approval. Returns the points lost (0 when there is no rise).
 */
export function taxBacklash(s: GameState, b: Bill): number {
  const rise = newTaxIn(b);
  if (rise < 0.1) return 0;
  const gdp = JUR.state ? stateFinances(s).gsp : latestReport(s)?.v?.gdp ?? 2650;
  const share = (rise / Math.max(100, gdp)) * 100; // % of GDP / GSP
  let pts = clamp(0.3 + share * (JUR.state ? 6 : 4.5), 0.3, 2.6);
  const gov = !!b.government;
  const sincePoll = s.elections.length ? (new Date(s.date).getTime() - new Date(s.elections[s.elections.length - 1].date).getTime()) / 864e5 : 9999;
  const kept = promised(s, b);
  const broken = gov && !kept && sincePoll < 540;
  if (kept) pts *= 0.35;
  else if (broken) pts *= 1.4;
  if (!gov) pts *= 0.45; // an opposition or crossbench bill: noticed, but nobody expects it to pass
  const bloc = blocOf(b.party);
  const label = broken ? 'New taxes not taken to the election' : kept ? 'Promised tax changes' : 'New taxes';
  pressure(s, bloc, -pts, label);
  const govBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  if (gov || bloc === govBloc) approvalHit(s, 'pm', -pts * (broken ? 3.2 : 2.2));
  else approvalHit(s, 'opp', -pts * 1.4);
  if (pts >= 0.5) {
    const amt = rise >= 1 ? `$${rise.toFixed(1)}bn` : `$${Math.round(rise * 1000)}m`;
    news(s, {
      outlet: 'The Australian',
      headline: broken ? `Voters turn on "tax grab" never taken to the election: ${amt} a year in ${b.title}` : kept ? `Promised tax change goes in: ${b.title} raises ${amt} a year` : `${amt} tax hit in ${b.title} lands badly with voters`,
      tone: 'bad',
      about: [b.sponsorId],
    });
  }
  const me = player(s);
  if (pts >= 0.6 && (me.party === b.party || blocOf(me.party) === bloc))
    msg(s, {
      from: s.chiefOfStaffId,
      title: broken ? 'A tax we never promised' : 'The tax rise is hurting us',
      body: `Our internal polling has us down about ${pts.toFixed(1)} points since ${b.title} went in: ${broken ? 'voters say they were never told about it at the election, and the leader is wearing it.' : kept ? 'we did promise it, so the damage is limited.' : 'voters do not like new taxes.'}`,
      kind: 'info',
    });
  return pts;
}
