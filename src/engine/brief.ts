/**
 * The polls brief: during a campaign every week (and every three months between elections), the
 * latest numbers, the House if the election were held today, and the seats that would change hands
 * or are on a knife-edge, the player's own first. A snapshot, so it reads the same when reopened.
 */
import { pollAverage } from './polls';
import { seatProjectionSummary } from './tick';
import { SEATS, SEAT_BY_ID, MAJORITY } from './model';
import { JUR } from './jur';
import { msg, player, partyName, playerBloc, isLeader } from './helpers';
import { issueName } from './mood';
import { mmpBlocs, sideName } from './mmp';
import { blocOf } from '../data/parties';
import type { GameState } from './types';

export interface PollBrief {
  kind: 'weekly' | 'quarterly';
  prim: { k: string; v: number; d?: number }[];
  /** New Zealand: the electorate vote, all electorates together, as the model has it now */
  elect?: { k: string; v: number; d?: number }[];
  /** elsewhere: the two-party-preferred vote */
  tpp?: { v: number; d?: number };
  /** list-PR nations: the blocs, by their share of the polls and the seats they would win */
  blocs?: { name: string; v: number; n: number; parties: string[] }[];
  /** list-PR nations: the changes are counted by constituency, with no margin between two candidates */
  byList?: boolean;
  /** list-PR nations: the player's own constituency, and their party's seats there */
  mineList?: { name: string; n: number; held: number; of: number };
  date: string;
  seats: { p: string; n: number; d: number }[];
  house: number;
  majority: number;
  risk: { id: string; name: string; holder: string; leader: string; lead: number; mine?: boolean; flip: boolean }[];
  /** what moved each party since the last brief, largest first */
  drivers?: Record<string, { label: string; v: number }[]>;
  /** the chief of staff's read of it */
  advice?: string[];
  attack?: string[];
  defend?: string[];
}

const cause = (l: string) =>
  /campaign trend$/i.test(l) ? 'the campaign' : /^long-run trend$/i.test(l) ? 'the long-run trend' : /^the leaders?$/i.test(l) ? 'the leaders' : /noise/i.test(l) ? 'settling back and polling noise' : l.replace(/ in the news$/i, '').replace(/^./, (m) => m.toLowerCase());

export function makePollBrief(s: GameState, kind: 'weekly' | 'quarterly') {
  const avg = pollAverage(s);
  const { proj, counts } = seatProjectionSummary(s);
  const last = s.lastBrief;
  const prim = Object.entries(avg.primary as Record<string, number>)
    .filter(([k, v]) => v >= 0.8 && !(JUR.mmp && k === 'IND'))
    .sort((a, b) => (a[0] === 'OTH' ? 1 : b[0] === 'OTH' ? -1 : b[1] - a[1]))
    .map(([k, v]) => ({ k, v, d: last ? v - (last.prim[k] ?? v) : undefined }));
  // New Zealand's other vote: every electorate's projected candidate vote, added up
  let elect: PollBrief['elect'];
  if (JUR.mmp) {
    const tot: Record<string, number> = {};
    let n = 0;
    for (const o of Object.values(proj)) {
      n++;
      for (const [k, v] of Object.entries(o.prim)) tot[k === 'LIB' ? 'COAL' : k] = (tot[k === 'LIB' ? 'COAL' : k] ?? 0) + v;
    }
    elect = Object.entries(tot)
      .map(([k, v]) => ({ k, v: v / Math.max(1, n) }))
      .filter((x) => x.v >= 0.8)
      .sort((a, b) => (a.k === 'OTH' ? 1 : b.k === 'OTH' ? -1 : b.v - a.v))
      .map((x) => ({ ...x, d: last?.elect ? x.v - (last.elect[x.k] ?? x.v) : undefined }));
  }
  // no two-party figure where there are no two parties: New Zealand, Canada and the list-PR nations
  const tpp = JUR.mmp || JUR.noTpp ? undefined : { v: avg.tpp, d: last?.tpp !== undefined ? avg.tpp - last.tpp : undefined };
  // the House now, to compare with
  const now: Record<string, number> = {};
  for (const x of Object.values(s.seats)) now[x.holder] = (now[x.holder] ?? 0) + 1;
  const base = last?.counts ?? now;
  const seats = [...new Set([...Object.keys(counts), ...Object.keys(base)])]
    .map((p) => ({ p, n: counts[p] ?? 0, d: (counts[p] ?? 0) - (base[p] ?? 0) }))
    .filter((x) => x.n > 0 || x.d !== 0)
    .sort((a, b) => b.n - a.n);
  const house = Object.values(counts).reduce((a, b) => a + b, 0);
  const majority = JUR.mmp ? Math.floor(house / 2) + 1 : MAJORITY;
  const me = player(s);
  const risk: PollBrief['risk'] = [];
  // list PR: a constituency's seats are shared out among the lists, so the changes are counted party
  // by party in each constituency (a seat lost by one list against a seat gained by another)
  let mineList: { name: string; n: number; held: number; of: number } | undefined;
  if (JUR.nordic) {
    const myE = SEAT_BY_ID[me.seatId ?? '']?.electorate ?? SEATS.find((d) => s.seats[d.id]?.candidates?.[me.party] === me.id)?.electorate;
    for (const e of [...new Set(SEATS.map((d) => d.electorate).filter((x): x is string => !!x))]) {
      const places = SEATS.filter((d) => d.electorate === e);
      const held: Record<string, number> = {};
      const won: Record<string, number> = {};
      for (const d of places) {
        const h = s.seats[d.id]?.holder;
        const w = proj[d.id]?.winner;
        if (h) held[h] = (held[h] ?? 0) + 1;
        if (w) won[w] = (won[w] ?? 0) + 1;
      }
      const gains = Object.keys(won).flatMap((p2) => Array.from({ length: Math.max(0, won[p2] - (held[p2] ?? 0)) }, () => p2));
      const losses = Object.keys(held).flatMap((p2) => Array.from({ length: Math.max(0, held[p2] - (won[p2] ?? 0)) }, () => p2));
      gains.forEach((gp, i) => risk.push({ id: `${places[0].id}:${i}`, name: e, holder: losses[i] ?? 'IND', leader: gp, lead: 0, mine: e === myE && (gp === me.party || losses[i] === me.party), flip: true }));
      if (e === myE) mineList = { name: e, n: won[me.party] ?? 0, held: held[me.party] ?? 0, of: places.length };
    }
  }
  for (const d of JUR.nordic ? [] : SEATS) {
    if (d.list) continue;
    const o = proj[d.id];
    const seat = s.seats[d.id];
    if (!o || !seat) continue;
    const [a, b] = o.tcp;
    const lead = a && b ? (JUR.mmp || JUR.fptp ? a.pct - b.pct : (a.pct - 50) * 2) : 99;
    const flip = o.winner !== seat.holder;
    const mine = me.seatId === d.id || seat.candidates[me.party] === me.id;
    if (flip || lead < 4 || mine) risk.push({ id: d.id, name: SEAT_BY_ID[d.id]?.name ?? d.id, holder: seat.holder, leader: o.winner, lead: Math.max(0, lead), mine, flip });
  }
  // seats the player's party could take (second, within six points) and must hold (its own, under five)
  const attack: string[] = [];
  const defend: string[] = [];
  for (const d of JUR.nordic ? [] : SEATS) {
    if (d.list) continue;
    const o = proj[d.id];
    const seat = s.seats[d.id];
    if (!o || !seat) continue;
    const [a, b2] = o.tcp;
    const lead = a && b2 ? (JUR.mmp || JUR.fptp ? a.pct - b2.pct : (a.pct - 50) * 2) : 99;
    if (o.winner !== me.party && b2?.party === me.party && lead < 6) attack.push(d.name);
    if (o.winner === me.party && lead < 5) defend.push(d.name);
  }
  risk.sort((x, y) => Number(!!y.mine) - Number(!!x.mine) || Number(y.flip) - Number(x.flip) || x.lead - y.lead);
  // what moved the vote since the last brief
  const drivers: Record<string, { label: string; v: number }[]> = {};
  for (const [label, row] of Object.entries(s.briefDrivers ?? {})) for (const [k, v] of Object.entries(row)) if (v !== undefined && Math.abs(v) >= 0.05) (drivers[k] = drivers[k] ?? []).push({ label: cause(label), v });
  for (const k of Object.keys(drivers)) drivers[k] = drivers[k].sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 5);
  s.briefDrivers = {};
  // the blocs: their share of the polls and the seats they would win
  let blocs: PollBrief['blocs'];
  if (JUR.nordic) {
    const B = mmpBlocs();
    const vote = (p2: string) => (avg.primary as Record<string, number>)[blocOf(p2, s.parties)] ?? 0;
    blocs = [
      { name: sideName('left'), parties: B.left },
      { name: 'Crossbench', parties: Object.keys(s.parties).filter((p2) => p2 !== 'IND' && p2 !== 'OTH' && !B.left.includes(p2) && !B.right.includes(p2)) },
      { name: sideName('right'), parties: B.right },
    ]
      .map((x) => ({ name: x.name, parties: x.parties.filter((p2) => s.parties[p2] && !s.parties[p2].defunct) }))
      .filter((x) => x.parties.length)
      .map((x) => ({ ...x, v: x.parties.reduce((a2, p2) => a2 + vote(p2), 0), n: x.parties.reduce((a2, p2) => a2 + (counts[p2] ?? 0), 0) }));
  }
  const brief: PollBrief = { kind, date: s.date, prim, elect, tpp, blocs, byList: !!JUR.nordic || undefined, seats, house, majority, risk: risk.slice(0, JUR.nordic ? 24 : 14), drivers, attack: attack.slice(0, 6), defend: defend.slice(0, 6) };
  if (mineList) brief.mineList = mineList;
  brief.advice = advise(s, brief);
  s.lastBrief = { date: s.date, prim: { ...(avg.primary as Record<string, number>) }, counts: { ...counts }, elect: elect ? Object.fromEntries(elect.map((x) => [x.k, x.v])) : undefined, tpp: avg.tpp };
  const flips = risk.filter((r) => r.flip).length;
  const mineR = risk.find((r) => r.mine);
  const gains = flips ? `${flips} seat${flips === 1 ? '' : 's'} would change hands` : 'no seat would change hands';
  const mineLine = mineList ? ` In ${mineList.name}, ${partyName(s, me.party)} is on course for ${mineList.n} of the ${mineList.of} seats${mineList.n !== mineList.held ? ` (it holds ${mineList.held})` : ''}.` : mineR ? ` In ${SEAT_BY_ID[mineR.id]?.name ?? 'your seat'}, ${mineR.leader === me.party ? `you lead by ${mineR.lead.toFixed(1)} points` : `${partyName(s, mineR.leader)} leads by ${mineR.lead.toFixed(1)} points`}.` : '';
  msg(s, {
    from: 'Polls Brief',
    title: 'State of Play',
    body: `${kind === 'weekly' ? 'This week' : 'This quarter'}: if the election were held today, ${gains}.${mineLine}`,
    kind: 'info',
    read: false,
    popup: true,
    data: { brief, outlet: 'Polls Brief' },
  });
}

/** The chief of staff's advice: the player's seat, the party's trend, any surge, and (as leader) the plan. */
function advise(s: GameState, b: PollBrief): string[] {
  const me = player(s);
  const out: string[] = [];
  const nm = (k: string) => (k === 'OTH' ? 'the minor parties' : k === 'COAL' ? partyName(s, JUR.mmp ? 'LIB' : 'LIB') : partyName(s, k));
  const topIssue = Object.entries(s.national.salience ?? {}).sort((a, c) => c[1] - a[1])[0]?.[0] ?? 'economy';
  const issue = issueName(topIssue).toLowerCase();
  const local = JUR.mmp ? 'Doorstep Canvassing, an Electorate Vote Push' : 'Doorstep Canvassing, a Community Barbecue';
  // the seat (under list PR: the party's seats in the player's constituency)
  const mine = b.byList ? undefined : b.risk.find((r) => r.mine);
  if (b.mineList) {
    const m = b.mineList;
    const party = partyName(s, me.party);
    if (m.n < m.held) out.push(`${party} is set to lose ${m.held - m.n === 1 ? 'a seat' : `${m.held - m.n} seats`} in ${m.name} (${m.n} of ${m.of}, down from ${m.held}). Every vote in the constituency counts for the list: put your hours into Doorstep Canvassing and the local press there.`);
    else if (m.n > m.held) out.push(`${party} is on course to gain in ${m.name}: ${m.n} of the ${m.of} seats, up from ${m.held}. Keep the list in front of voters there; the last seat in a constituency is often decided by a few hundred votes.`);
    else if (m.n === 0) out.push(`${party} is not yet on course for a seat in ${m.name} (${m.of} to share out). A seat there needs the party vote to rise: local campaigning helps, but the national polls decide it.`);
    else out.push(`${party} is holding its ${m.n} of ${m.of} seats in ${m.name}. Where you stand on the list decides whether you are among them: your standing in the party matters as much as the vote.`);
  }
  if (mine) {
    if (mine.leader !== me.party && mine.lead > 15) out.push(`${mine.name} is out of reach this time (${partyName(s, mine.leader)} ahead by ${mine.lead.toFixed(1)}). Keep a local profile, but your hours count for more ${b.attack?.length ? `in winnable seats: ${b.attack.slice(0, 3).join(', ')}` : JUR.mmp ? 'chasing the party vote and a good list place' : 'building your profile in the media'}.`);
    else if (mine.leader !== me.party) out.push(`You are behind in ${mine.name} by ${mine.lead.toFixed(1)} points: it is winnable. Put your hours into the seat: ${local} and Recruit Volunteers, and get your face in the local paper.`);
    else if (mine.lead < 5) out.push(`${mine.name} is close: ${mine.lead.toFixed(1)} points. Keep working it every week (${local}); a bad week nationally could tip it.`);
    else if (mine.lead > 12 && b.defend?.length) out.push(`${mine.name} looks safe (${mine.lead.toFixed(1)} points). Spend spare hours on colleagues' marginals: ${b.defend.slice(0, 3).join(', ')} (Campaign ${JUR.mmp ? 'In Electorates' : 'On The Ground'}).`);
  }
  // the party's trend, and why
  const bloc = playerBloc(s);
  const own = b.prim.find((x) => x.k === bloc);
  const why = (k: string, dir: number) => b.drivers?.[k]?.find((d) => Math.sign(d.v) === dir && !/noise/.test(d.label))?.label;
  if (own?.d !== undefined && own.d <= -0.8) out.push(`${nm(bloc)} is down ${Math.abs(own.d).toFixed(1)} since the last brief, mostly ${why(bloc, -1) ?? 'drift'}. Answer it on the issue voters care most about now, ${issue}: a Policy Announcement, or Campaign Nationally on it.`);
  else if (own?.d !== undefined && own.d >= 0.8) out.push(`${nm(bloc)} is up ${own.d.toFixed(1)}, mostly ${why(bloc, 1) ?? 'momentum'}. Bank it: stay on ${issue} and avoid unforced errors.`);
  // a surge elsewhere
  const surge = b.prim.filter((x) => x.k !== bloc && (x.d ?? 0) >= 1).sort((x, y) => (y.d ?? 0) - (x.d ?? 0))[0];
  if (surge) {
    const fav = s.parties[surge.k === 'COAL' ? 'LIB' : surge.k]?.issues;
    const theirs = fav ? Object.entries(fav).sort((a, c) => c[1] - a[1])[0]?.[0] : undefined;
    out.push(
      surge.k === 'OTH'
        ? `The minor parties are up ${surge.d!.toFixed(1)}: voters are drifting from the big parties${why('OTH', 1) ? ` (${why('OTH', 1)})` : ''}. Win them back on ${issue}${JUR.mmp ? ' and ask for the party vote directly' : ''}.`
        : `${nm(surge.k)} is surging (+${surge.d!.toFixed(1)}, mostly ${why(surge.k, 1) ?? 'momentum'}).${theirs ? ` Their pitch is ${issueName(theirs).toLowerCase()}: meet it head on, or own a better issue.` : ''}`,
    );
  }
  // the leader's plan
  if (isLeader(s)) {
    const pv = (s.national.primary as Record<string, number>)[bloc] ?? 0;
    if (JUR.mmp && pv > 3 && pv < 7) out.push(`You are near the 5% threshold (${pv.toFixed(1)}%). The party vote is everything: Campaign For The Party Vote, and if you can, win one electorate to be safe${b.attack?.length ? ` (best chance: ${b.attack[0]})` : ''}.`);
    else {
      const parts = [b.attack?.length ? `take ${b.attack.slice(0, 4).join(', ')}` : '', b.defend?.length ? `hold ${b.defend.slice(0, 4).join(', ')}` : ''].filter(Boolean);
      out.push(`${JUR.mmp ? 'Run the national campaign for the party vote (Campaign For The Party Vote, advertising) and' : 'Run the air war nationally (Advertising Campaign, Campaign Nationally) and'} put your feet on the ground where seats are won${parts.length ? `: ${parts.join('; ')}` : ''}.`);
    }
  } else if (b.attack?.length && !mine) out.push(`Seats your party could take: ${b.attack.slice(0, 4).join(', ')}.`);
  return out.slice(0, 4);
}
