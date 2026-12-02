// Campaign pledges. Sixty days out from polling day, a party leader launches the campaign with
// three promises. Each one is a specific change to the law (a measure in the policy catalogue)
// with a number the public can check (a statistic and a target for it by the next election).
// Win, and the promise is on the books: pass the law and move the number to keep it.
import { CATALOGUE } from '../data/catalogue';
import { leaves } from '../data/policies';
import { meta } from '../ui/stats/meta';
import { JUR } from './jur';
import { clamp, inGovernment, isLeader, log, msg, news, partyOfLeaderRole, player, pressure } from './helpers';
import { blocOf } from '../data/parties';
import { fmtDate } from './setup';
import type { GameState } from './types';

export interface Pledge {
  id: string;
  /** polling day of the election it was made for */
  election: string;
  party: string;
  jur: string;
  policyId: string;
  policyName: string;
  icon: string;
  issue: string;
  measureId: string;
  measureLabel: string;
  option: number;
  /** the promise, in a line */
  text: string;
  /** cost (−) or saving (+), $bn a year */
  cost: number;
  metric: string;
  metricLabel: string;
  unit: string;
  dir: 'up' | 'down';
  baseline: number;
  target: number;
  status: 'made' | 'legislated' | 'kept' | 'broken' | 'void';
  legislatedOn?: string;
  /** the election by which it is judged (the one after it was made) */
  due?: string;
  final?: number;
}

/** The latest published value of a statistic. */
export function statNow(s: GameState, key: string): number | undefined {
  const h = s.stats?.history ?? [];
  for (let i = h.length - 1; i >= 0; i--) {
    const v = h[i].v[key];
    if (v !== undefined && Number.isFinite(v)) return v;
  }
  return undefined;
}

/** Promises a leader could make: one change of law each, with a statistic it should move. */
export function pledgeOptions(s: GameState, party: string, n = 9): Pledge[] {
  const p = s.parties[party];
  const lean = p ? clamp(p.econ / 10, -1, 1) : 0;
  const social = p ? clamp(p.social / 10, -1, 1) : 0;
  const cands: { pl: Pledge; w: number }[] = [];
  for (const c of CATALOGUE) {
    if (c.cat === 'Tax') continue;
    for (const m of c.measures) {
      m.options.forEach((o, oi) => {
        if (oi === m.cur || !o.x) return;
        // the statistic it moves the right way, and by how much
        const hit = Object.entries(o.x)
          .map(([key, dv]) => ({ key, dv, mt: meta(key) }))
          .find(({ key, dv, mt }) => mt.better && mt.label !== key && statNow(s, key) !== undefined && (mt.better === 'up' ? dv > 0 : dv < 0));
        if (!hit) return;
        const base = statNow(s, hit.key)!;
        // a party proposes what it believes in: economic and social fit, plus the issue it owns
        const fit = 1 - Math.abs((o.e ?? 0) - lean) * 0.8 - Math.abs((o.s ?? 0) - social) * 0.6;
        const own = (p?.issues[c.issue] ?? 0) + (s.national.salience[c.issue] ?? 4) / 10;
        const w = fit + own + (o.pro?.length ?? 0) * 0.04 - (o.con?.length ?? 0) * 0.03 + Math.min(0.4, Math.abs(o.a ?? 0) * 0.05);
        cands.push({
          w,
          pl: {
            id: `${c.id}.${m.id}.${oi}`,
            election: s.electionDate,
            party,
            jur: JUR.id,
            policyId: c.id,
            policyName: c.name,
            icon: c.icon,
            issue: c.issue,
            measureId: m.id,
            measureLabel: m.label,
            option: oi,
            text: o.label,
            cost: o.a ?? 0,
            metric: hit.key,
            metricLabel: hit.mt.label,
            unit: hit.mt.unit,
            dir: hit.mt.better!,
            baseline: base,
            target: base + hit.dv,
            status: 'made',
          },
        });
      });
    }
  }
  // the best few, no more than one per policy and two per issue
  cands.sort((a, b) => b.w - a.w);
  const out: Pledge[] = [];
  const perIssue: Record<string, number> = {};
  for (const { pl } of cands) {
    if (out.some((x) => x.policyId === pl.policyId)) continue;
    if ((perIssue[pl.issue] ?? 0) >= 2) continue;
    perIssue[pl.issue] = (perIssue[pl.issue] ?? 0) + 1;
    out.push(pl);
    if (out.length >= n) break;
  }
  return out;
}

/** The leader launches the campaign with three pledges. */
export function makePledges(s: GameState, picks: Pledge[]) {
  const me = player(s);
  const party = partyOfLeaderRole(s) ?? me.party;
  s.pledges = (s.pledges ?? []).filter((x) => x.election !== s.electionDate || x.party !== party);
  for (const pl of picks.slice(0, 3)) {
    s.pledges.push({ ...pl, election: s.electionDate, party, status: 'made' });
    // a clear promise on an issue voters care about lifts the party a little and raises the issue
    pressure(s, blocOf(party, s.parties), 0.35, 'Campaign pledges');
    s.national.salience[pl.issue] = Math.min(10, (s.national.salience[pl.issue] ?? 4) + 0.4);
  }
  s.flags.pledgesMade = s.electionDate;
  const list = picks.slice(0, 3).map((x) => x.text.replace(/\.$/, '')).join('; ');
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${me.first} ${me.last} launches the campaign with three pledges: ${list}`, tone: 'good', about: [me.id] });
  log(s, { kind: 'player', text: `Launched the campaign with three pledges: ${list}`, people: [me.id] });
  s.player.promises.push(...picks.slice(0, 3).map((x) => `Campaign pledge: ${x.text}`));
}

/** Is the promised change in force (passed in any bill, on its own or in a package)? */
export function pledgeLegislated(s: GameState, pl: Pledge) {
  return s.bills.find(
    (b) => b.stage === 'assent' && b.provisions && b.introduced >= pl.election && leaves(b.area, b.provisions).some((l) => l.area.id === pl.policyId && l.prov[pl.measureId] === pl.option),
  );
}

/** How far the statistic has moved toward the target (1 = all the way). */
export function pledgeProgress(s: GameState, pl: Pledge) {
  const now = pl.final ?? statNow(s, pl.metric) ?? pl.baseline;
  const span = pl.target - pl.baseline;
  if (!span) return 1;
  return clamp((now - pl.baseline) / span, -1, 1.5);
}

/** Each week: notice laws that deliver a pledge, and judge pledges at the next election. */
export function pledgesWeekly(s: GameState) {
  if (s.flags.playerAway) return;
  const me = player(s);
  // the campaign is sixty days out: a leader names three pledges
  const days = (new Date(s.electionDate).getTime() - new Date(s.date).getTime()) / 864e5;
  if (isLeader(s) && days <= 60 && days > 0 && s.flags.pledgesMade !== s.electionDate && s.flags.pledgeDue !== s.electionDate) s.flags.pledgeDue = s.electionDate;
  for (const pl of s.pledges ?? []) {
    if (pl.status === 'kept' || pl.status === 'broken' || pl.status === 'void') continue;
    if (s.date <= pl.election) continue;
    // the party lost: the pledge goes with it
    if (!inGovernment(s, pl.party) && !pl.due) {
      pl.status = 'void';
      continue;
    }
    pl.due = pl.due ?? s.electionDate;
    if (pl.status === 'made') {
      const b = pledgeLegislated(s, pl);
      if (b) {
        pl.status = 'legislated';
        pl.legislatedOn = b.assentDate ?? s.date;
        news(s, { outlet: 'The National Ledger', headline: `Election promise delivered: ${pl.text.replace(/\.$/, '')} is now law`, tone: 'good' });
        if (pl.party === me.party) {
          me.history.push({ date: s.date, text: `Delivered the campaign pledge: ${pl.text}` });
          s.player.stats.popularity += 1.5;
          s.player.stats.integrity += 2;
        }
      }
    }
    // judged when the next campaign begins
    if (s.writsIssued && s.electionDate === pl.due) {
      pl.final = statNow(s, pl.metric) ?? pl.baseline;
      const moved = pledgeProgress(s, pl);
      const kept = pl.status === 'legislated' && moved >= 0.5;
      pl.status = kept ? 'kept' : 'broken';
      const who = pl.party === me.party;
      if (who) {
        s.player.stats.integrity += kept ? 4 : -6;
        s.player.stats.popularity += kept ? 2 : -3;
      }
      pressure(s, blocOf(pl.party, s.parties), kept ? 0.4 : -0.6, 'Campaign pledges');
      news(s, {
        outlet: 'The National Ledger',
        headline: kept ? `Promise kept: ${pl.text.replace(/\.$/, '')}` : `Broken promise: ${pl.text.replace(/\.$/, '')}`,
        tone: kept ? 'good' : 'bad',
      });
      if (who)
        msg(s, {
          from: s.chiefOfStaffId,
          title: kept ? 'A campaign pledge kept' : 'A campaign pledge broken',
          body: `At the ${fmtDate(pl.election)} election you promised: ${pl.text}. ${pl.status === 'kept' || pl.legislatedOn ? 'The law passed' : 'The law never passed'}, and ${pl.metricLabel.toLowerCase()} went from ${pl.baseline.toFixed(1)} to ${pl.final.toFixed(1)} (target ${pl.target.toFixed(1)}). ${kept ? 'Voters notice.' : 'Your opponents will remind voters of it every day of this campaign.'}`,
          kind: 'info',
          popup: true,
        });
    }
  }
}
