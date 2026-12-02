// Single transferable vote at group (above-the-line) level, used for the Senate.
// Droop quota, surplus transfer by transfer value (the Senate's weighted inclusive
// Gregory method collapses to this when every ballot is an above-the-line group
// ballot), exclusions of the lowest group, and exhaustion of a share of ballots at
// each transfer because voters only need to number 6 boxes.

export interface StvGroup {
  id: string;
  party: string;
  votes: number;
  candidates: number; // how many candidates the group runs
}

export interface StvResult {
  quota: number;
  elected: { id: string; party: string; round: number; seatNo: number }[];
  log: string[];
  exhausted: number;
}

export function droopQuota(formal: number, seats: number) {
  return Math.floor(formal / (seats + 1)) + 1;
}

export function runStv(
  groups: StvGroup[],
  seats: number,
  flow: (from: string, to: string) => number,
  exhaustRate = 0.12,
): StvResult {
  const formal = groups.reduce((a, g) => a + g.votes, 0);
  const quota = droopQuota(formal, seats);
  const tally = new Map<string, { g: StvGroup; votes: number; electedCount: number; excluded: boolean }>();
  for (const g of groups) tally.set(g.id, { g, votes: g.votes, electedCount: 0, excluded: false });
  const elected: StvResult['elected'] = [];
  const log: string[] = [`Quota: ${quota.toLocaleString()} of ${formal.toLocaleString()} formal votes for ${seats} vacancies`];
  let exhausted = 0;
  let round = 0;

  const continuing = () => [...tally.values()].filter((t) => !t.excluded && t.electedCount < t.g.candidates);
  const transfer = (fromParty: string, amount: number, exclude: string) => {
    const targets = continuing().filter((t) => t.g.id !== exclude);
    if (targets.length === 0) {
      exhausted += amount;
      return;
    }
    const ex = amount * exhaustRate;
    exhausted += ex;
    const pool = amount - ex;
    const w = targets.map((t) => Math.max(0.0001, flow(fromParty, t.g.party)));
    const tw = w.reduce((a, b) => a + b, 0);
    targets.forEach((t, i) => (t.votes += (pool * w[i]) / tw));
  };

  let guard = 0;
  while (elected.length < seats && guard++ < 500) {
    round++;
    const cont = continuing();
    if (cont.length === 0) break;
    // remaining vacancies filled by remaining candidates
    const remainingCands = cont.reduce((a, t) => a + (t.g.candidates - t.electedCount), 0);
    if (remainingCands <= seats - elected.length) {
      for (const t of cont.sort((a, b) => b.votes - a.votes)) {
        while (t.electedCount < t.g.candidates && elected.length < seats) {
          t.electedCount++;
          elected.push({ id: t.g.id, party: t.g.party, round, seatNo: elected.length + 1 });
          log.push(`Round ${round}: ${t.g.id} elected to fill remaining vacancy`);
        }
      }
      break;
    }
    const top = cont.reduce((a, b) => (b.votes > a.votes ? b : a));
    if (top.votes >= quota) {
      top.electedCount++;
      elected.push({ id: top.g.id, party: top.g.party, round, seatNo: elected.length + 1 });
      const surplus = top.votes - quota;
      top.votes = surplus;
      log.push(`Round ${round}: ${top.g.id} reaches quota (seat ${elected.length}); surplus ${Math.round(surplus).toLocaleString()}`);
      // surplus stays with the group for its next candidate if it still has one
      if (top.electedCount >= top.g.candidates && surplus > 0) {
        top.votes = 0;
        transfer(top.g.party, surplus, top.g.id);
      }
      continue;
    }
    // last vacancy with two continuing: highest wins (no quota needed)
    if (seats - elected.length === 1 && cont.length === 2) {
      top.electedCount++;
      elected.push({ id: top.g.id, party: top.g.party, round, seatNo: elected.length + 1 });
      log.push(`Round ${round}: ${top.g.id} elected with the highest remaining total`);
      break;
    }
    const low = cont.reduce((a, b) => (b.votes < a.votes ? b : a));
    low.excluded = true;
    const amount = low.votes;
    low.votes = 0;
    log.push(`Round ${round}: ${low.g.id} excluded, ${Math.round(amount).toLocaleString()} votes distributed`);
    transfer(low.g.party, amount, low.g.id);
  }
  return { quota, elected, log, exhausted };
}

// ================================================================ candidate-level STV
// The real Senate count: every ballot paper is a list of candidates in preference order.
// Above-the-line ballots number groups (each group's candidates in ticket order); below-the-
// line ballots number candidates directly. Elected candidates' surpluses move on at a reduced
// transfer value (weighted inclusive Gregory); excluded candidates' papers move on at the value
// they arrived with; papers with no continuing candidate left exhaust.

export interface StvCand {
  id: string;
  group: string;
}
export interface StvBallot {
  prefs: string[];
  /** number of ballot papers this parcel stands for */
  w: number;
}
export interface StvRound {
  /** votes held by each candidate at the start of the round (rounded) */
  c: Record<string, number>;
  note: string;
  elected?: string;
  excluded?: string;
  exhausted: number;
}
export interface CandStvResult {
  quota: number;
  formal: number;
  elected: { id: string; round: number; seatNo: number }[];
  excluded: string[];
  rounds: StvRound[];
  exhausted: number;
}

export function runCandidateStv(cands: StvCand[], ballots: StvBallot[], seats: number, name: (id: string) => string = (x) => x): CandStvResult {
  const formal = ballots.reduce((a, b) => a + b.w, 0);
  const quota = droopQuota(formal, seats);
  const status = new Map<string, 'c' | 'e' | 'x'>(cands.map((c) => [c.id, 'c']));
  const parcels = ballots.map((b) => ({ prefs: b.prefs.filter((id) => status.has(id)), w: b.w, at: 0 }));
  let exhausted = 0;
  const advance = (p: (typeof parcels)[number]) => {
    while (p.at < p.prefs.length && status.get(p.prefs[p.at]) !== 'c') p.at++;
    if (p.at >= p.prefs.length) {
      exhausted += p.w;
      p.w = 0;
    }
  };
  for (const p of parcels) advance(p);
  const elected: CandStvResult['elected'] = [];
  const excluded: string[] = [];
  const rounds: StvRound[] = [];
  const tally = () => {
    const t = new Map<string, number>();
    for (const c of cands) if (status.get(c.id) === 'c') t.set(c.id, 0);
    for (const p of parcels) if (p.w > 0 && p.at < p.prefs.length) {
      const id = p.prefs[p.at];
      if (t.has(id)) t.set(id, t.get(id)! + p.w);
    }
    return t;
  };
  const snap = (t: Map<string, number>, note: string, extra: Partial<StvRound> = {}) => {
    const c: Record<string, number> = {};
    for (const [id, v] of t) c[id] = Math.round(v);
    for (const e of elected) c[e.id] = quota;
    rounds.push({ c, note, exhausted: Math.round(exhausted), ...extra });
  };
  let round = 0;
  let guard = 0;
  while (elected.length < seats && guard++ < 400) {
    round++;
    const t = tally();
    const cont = [...t.keys()];
    if (!cont.length) break;
    // as many continuing candidates as vacancies left: they are all elected
    if (cont.length <= seats - elected.length) {
      const order = cont.sort((a, b) => t.get(b)! - t.get(a)!);
      snap(t, `Round ${round}: the remaining ${order.length === 1 ? 'candidate fills the last vacancy' : `${order.length} candidates fill the remaining vacancies`}`);
      for (const id of order) {
        status.set(id, 'e');
        elected.push({ id, round, seatNo: elected.length + 1 });
      }
      break;
    }
    const top = cont.reduce((a, b) => (t.get(b)! > t.get(a)! ? b : a));
    const topV = t.get(top)!;
    if (topV >= quota) {
      snap(t, `Round ${round}: ${name(top)} reaches the quota and is elected`, { elected: top });
      status.set(top, 'e');
      elected.push({ id: top, round, seatNo: elected.length + 1 });
      // the surplus moves on at a transfer value; the quota stays with the elected candidate
      const tv = Math.max(0, (topV - quota) / topV);
      for (const p of parcels) {
        if (p.w > 0 && p.prefs[p.at] === top) {
          p.w *= tv;
          if (p.w < 1e-6) {
            p.w = 0;
            continue;
          }
          p.at++;
          advance(p);
        }
      }
      continue;
    }
    // the last vacancy between two continuing candidates goes to the one ahead
    if (seats - elected.length === 1 && cont.length === 2) {
      snap(t, `Round ${round}: ${name(top)} is elected to the last vacancy with the higher total`, { elected: top });
      status.set(top, 'e');
      elected.push({ id: top, round, seatNo: elected.length + 1 });
      break;
    }
    const low = cont.reduce((a, b) => (t.get(b)! < t.get(a)! ? b : a));
    snap(t, `Round ${round}: ${name(low)} is excluded and their ${Math.round(t.get(low)!).toLocaleString()} votes distributed`, { excluded: low });
    status.set(low, 'x');
    excluded.push(low);
    for (const p of parcels) {
      if (p.w > 0 && p.prefs[p.at] === low) {
        p.at++;
        advance(p);
      }
    }
  }
  return { quota, formal, elected, excluded, rounds, exhausted };
}
