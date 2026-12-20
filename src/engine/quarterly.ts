// Quarterly report: at the end of each quarter, a summary of the three months just gone.
import { popularityLevels } from './helpers';
import { projectAll } from './model';
import { pollAverage } from './polls';
import { otherWorlds } from './switch';
import { JUR, scenarioOf } from './jur';
import { newId } from './people';
import { updateSpillWatch } from './spillGate';
import type { GameState, QuarterReport, QuarterSnapshot } from './types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function seatCounts(s: GameState) {
  const proj = projectAll(s, pollAverage(s).primary);
  const out: Record<string, number> = {};
  for (const o of Object.values(proj)) out[o.winner] = (out[o.winner] ?? 0) + 1;
  return out;
}

export function quarterSnapshot(s: GameState): QuarterSnapshot {
  const avg = pollAverage(s);
  return {
    date: s.date,
    primary: { ...avg.primary },
    tpp: avg.tpp,
    seats: seatCounts(s),
    bills: Object.fromEntries(s.bills.map((b) => [b.id, b.stage])),
    pc: s.player.pc,
    popularity: Math.min(100, Math.max(0, s.player.stats.popularity)),
    levels: (({ electorate, state, national }) => ({ electorate, state, national }))(popularityLevels(s)),
    economy: { growth: s.national.economy.growth, inflation: s.national.economy.inflation, unemployment: s.national.economy.unemployment, budget: s.national.economy.budget },
    pmApproval: s.national.pmApproval,
    oppApproval: s.national.oppApproval,
    others: otherSnaps(s),
  };
}

/** The other parliaments' polls, read from the worlds running alongside. */
function otherSnaps(s: GameState): QuarterSnapshot['others'] {
  return otherWorlds(s)
    .filter(({ w }) => w.polls)
    .map(({ jur, w }) => {
      const avg = pollAverage(w);
      return { jur, primary: { ...avg.primary }, tpp: avg.tpp, pmApproval: w.national.pmApproval, oppApproval: w.national.oppApproval };
    });
}

/** Call after the week's date has moved on. Builds the report when a quarter has just ended. */
export function quarterTick(s: GameState, prevDate: string) {
  if (!s.quarterSnap) {
    s.quarterSnap = quarterSnapshot(s);
    return;
  }
  const a = new Date(prevDate + 'T00:00:00Z');
  const b = new Date(s.date + 'T00:00:00Z');
  if (a.getUTCMonth() === b.getUTCMonth() || b.getUTCMonth() % 3 !== 0) return;
  const snap = s.quarterSnap;
  const now = quarterSnapshot(s);
  updateSpillWatch(s, now);
  const from = snap.date;
  const to = s.date;
  const inPeriod = (d: string) => d >= from && d < to;
  const qStart = (b.getUTCMonth() + 9) % 12;
  const label = `${MONTHS[qStart]} – ${MONTHS[(qStart + 2) % 12]} ${a.getUTCFullYear()}`;
  const blocs = Object.keys(now.primary) as (keyof QuarterSnapshot['primary'])[];
  const parties = [...new Set([...Object.keys(snap.seats), ...Object.keys(now.seats)])];
  const bills = { introduced: [] as string[], passed: [] as string[], failed: [] as string[] };
  for (const bill of s.bills) {
    const before = snap.bills[bill.id];
    if (!before && inPeriod(bill.introduced)) bills.introduced.push(bill.id);
    if (bill.stage === 'assent' && before !== 'assent') bills.passed.push(bill.id);
    if ((bill.stage === 'defeated' || bill.stage === 'lapsed') && before !== bill.stage) bills.failed.push(bill.id);
  }
  const report: QuarterReport = {
    id: newId(s, 'qr'),
    label,
    from,
    to,
    primary: blocs.map((k) => ({ bloc: k, before: snap.primary[k] ?? 0, after: now.primary[k] ?? 0 })),
    tpp: { before: snap.tpp, after: now.tpp },
    seats: parties.map((p) => ({ party: p, before: snap.seats[p] ?? 0, after: now.seats[p] ?? 0 })).filter((x) => x.before || x.after).sort((x, y) => y.after - x.after),
    bills,
    elections: s.elections.filter((e) => inPeriod(e.date)).map((e) => e.id),
    scandals: s.log.filter((e) => e.kind === 'scandal' && inPeriod(e.date)).map((e) => e.text).slice(0, 12),
    leadership: s.log.filter((e) => e.kind === 'leadership' && inPeriod(e.date)).map((e) => e.text).slice(0, 8),
    player: {
      pc: [snap.pc, now.pc],
      popularity: [Math.min(100, snap.popularity), Math.min(100, now.popularity)],
      levels: now.levels ? { electorate: [snap.levels?.electorate ?? now.levels.electorate, now.levels.electorate], state: [snap.levels?.state ?? now.levels.state, now.levels.state], national: [snap.levels?.national ?? now.levels.national, now.levels.national] } : undefined,
    },
    economy: snap.economy && now.economy ? { growth: [snap.economy.growth, now.economy.growth], inflation: [snap.economy.inflation, now.economy.inflation], unemployment: [snap.economy.unemployment, now.economy.unemployment], budget: [snap.economy.budget, now.economy.budget] } : undefined,
    approval: { pm: [snap.pmApproval ?? now.pmApproval!, now.pmApproval!], opp: [snap.oppApproval ?? now.oppApproval!, now.oppApproval!], pmId: s.government.pmId, oppId: s.government.oppLeaderId },
    others: (now.others ?? []).map((a) => {
      const b = snap.others?.find((x) => x.jur === a.jur) ?? a;
      const w = s.others?.[a.jur];
      return {
        jur: a.jur,
        primary: (Object.keys(a.primary) as (keyof QuarterSnapshot['primary'])[]).map((k) => ({ bloc: k, before: b.primary[k] ?? 0, after: a.primary[k] ?? 0 })),
        tpp: { before: b.tpp, after: a.tpp },
        approval: { pm: [b.pmApproval, a.pmApproval] as [number, number], opp: [b.oppApproval, a.oppApproval] as [number, number], pmId: w?.government.pmId ?? '', oppId: w?.government.oppLeaderId ?? '' },
      };
    }),
    votes: s.bills
      .filter((b) => b.houseVotes && b.houseVoteDate && inPeriod(b.houseVoteDate))
      .map((b) => ({ id: b.id, title: b.title, date: b.houseVoteDate!, ayes: b.houseVotes!.ayes, noes: b.houseVotes!.noes, passed: b.houseVotes!.ayes > b.houseVotes!.noes, myVote: b.playerVote, gov: b.party === s.government.party })),
    govDefeats: s.bills.filter((b) => b.govDefeat && b.houseVoteDate && inPeriod(b.houseVoteDate)).length,
    activity: { ...(s.player.activity ?? {}) },
    bigStory: bigStory(s, inPeriod),
    comingUp: comingUp(s),
    drivers: {
      economy: s.pollDrivers?.economy ?? 0,
      laws: Object.entries(s.pollDrivers?.laws ?? {})
        .map(([title, value]) => ({ title, value }))
        .sort((x, y) => Math.abs(y.value) - Math.abs(x.value))
        .slice(0, 5),
      items: Object.entries(s.pollDrivers?.items ?? {}).map(([label, v]) => ({ label, v })),
    },
  };
  s.pollDrivers = { economy: 0, laws: {} };
  s.player.activity = {};
  s.quarterly = report;
  s.quarterSnap = now;
}

/** The quarter's headline: a leadership change, then scandals, then the PM's seat in danger, then the top news story. */
function bigStory(s: GameState, inPeriod: (d: string) => boolean): QuarterReport['bigStory'] {
  const lead = s.log.find((e) => e.kind === 'leadership' && inPeriod(e.date));
  if (lead) {
    const pid = lead.people?.find((id) => s.people[id]);
    return { title: lead.text, sub: 'Leadership', personId: pid, party: pid ? s.people[pid].party : undefined };
  }
  const by = s.elections.find((e) => e.kind === 'by-election' && inPeriod(e.date));
  const scandal = s.log.find((e) => e.kind === 'scandal' && inPeriod(e.date));
  const pm = s.people[s.government.pmId];
  const proj = pm?.seatId ? projectAll(s, pollAverage(s).primary)[pm.seatId] : undefined;
  if (pm && proj && proj.winner !== pm.party) return { title: `${pm.first} ${pm.last} projected to lose their seat`, sub: `Prime Minister • ${pm.seatId}`, personId: pm.id, party: pm.party };
  if (scandal) {
    const pid = scandal.people?.find((id) => s.people[id]);
    return { title: scandal.text, sub: 'Scandal', personId: pid, party: pid ? s.people[pid].party : undefined };
  }
  if (by) return { title: by.label, sub: 'By-election' };
  const n = s.news.find((x) => inPeriod(x.date) && x.tone !== 'neutral' && x.about?.some((id) => s.people[id]?.kind === 'politician')) ?? s.news.find((x) => inPeriod(x.date) && x.about?.some((id) => s.people[id])) ?? s.news.find((x) => inPeriod(x.date) && x.tone !== 'neutral') ?? s.news.find((x) => inPeriod(x.date));
  if (n) {
    const pid = n.about?.find((id) => s.people[id]);
    return { title: n.headline, sub: n.outlet, personId: pid, party: pid ? s.people[pid].party : undefined };
  }
  return undefined;
}

export function comingUp(s: GameState) {
  const out: { label: string; date: string }[] = [];
  out.push({ label: s.writsIssued ? 'Federal election' : 'Next federal election (due by)', date: s.electionDate });
  for (const b of (s.byElections ?? []).slice(0, 3)) out.push({ label: `By-election: ${b.seatId}`, date: b.pollDate });
  if (s.leadershipContest && s.leadershipContest.stage !== 'nominations') {
    const d = new Date(s.date + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + 7 * (s.leadershipContest.stageEnds - s.week));
    out.push({ label: `${s.parties[s.leadershipContest.party]?.short} leadership ${s.leadershipContest.stage === 'caucus' ? 'caucus ballot' : 'result'}`, date: d.toISOString().slice(0, 10) });
  }
  const may = new Date(s.date + 'T00:00:00Z');
  for (let m = 0; m < 12; m++) {
    const d = new Date(Date.UTC(may.getUTCFullYear() + Math.floor((may.getUTCMonth() + m) / 12), (may.getUTCMonth() + m) % 12, 12));
    if (d.getUTCMonth() === 4 && d > may) {
      out.push({ label: scenarioOf(JUR.id) === 'au' ? 'Federal Budget' : 'Budget', date: d.toISOString().slice(0, 10) });
      break;
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}
