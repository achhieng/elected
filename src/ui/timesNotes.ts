// The newsroom's milestone notes: at 10, 15, 20, 30, 50, 75 per cent counted and at the end of the
// night, a reporter writes up what the count now shows — the national picture, where the swing is
// running, the races to watch, and how groups of voters have moved. Written once at each mark and
// kept, so the feed reads as the night unfolded (the web page's live updates and the TV ticker).
import { JUR } from '../engine/jur';
import { twoPartyShare } from '../engine/model';
import { fullName } from '../engine/people';
import { voterTrends, type TrendSection } from '../engine/voterTrends';
import { sides, type TSeat, type TimesData } from './timesData';
import type { GameState } from '../engine/types';

export const MARKS = [10, 15, 20, 30, 50, 75, 100];
export interface Note {
  /** the clock minute it was written */
  t?: number;
  /** which reporter */
  who: number;
  text: string;
  mark: number;
}
const STORE: Record<string, { done: number; notes: Note[] }> = {};

const bloc = (g: GameState, k: string) =>
  JUR.mmp
    ? ({ ALP: 'Labour', COAL: 'National', GRN: 'the Greens', ONP: 'NZ First', ACTNZ: 'ACT', TPM: 'Te Pāti Māori', IND: 'independents' } as Record<string, string>)[k] ?? g.parties[k]?.short ?? k
    : ({ ALP: 'Labor', COAL: 'the Coalition', GRN: 'the Greens', ONP: 'One Nation', IND: 'independents' } as Record<string, string>)[k] ?? g.parties[k]?.short ?? k;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** a group's label mid-sentence: "renters", but "Māori electorates" and "18–34" kept */
const low = (s: string) => (/^(Māori|Pasifika|Asian|European|Australian|NZ)/.test(s) || /^\d/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const pn = (g: GameState, p?: string) => (!p ? '' : p === 'IND' ? 'an independent' : g.parties[p]?.short ?? p);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** The notes written so far tonight, newest first (adds any mark the count has just passed). */
export function milestoneNotes(g: GameState, d: TimesData): Note[] {
  if (!d.live) return [];
  const key = `${JUR.id}:${d.date}:${d.by ? d.seats.map((s) => s.id).join(',') : 'general'}`;
  const st = (STORE[key] = STORE[key] ?? { done: 0, notes: [] });
  // the highest mark reached; a jump past several (skipping ahead) writes only the latest
  const reached = MARKS.filter((m) => (m === 100 ? d.done : d.counted >= m)).pop();
  if (reached !== undefined && reached > st.done) {
    st.done = reached;
    st.notes.unshift(...write(g, d, reached).map((text, i) => ({ t: d.clock, who: (MARKS.indexOf(reached) + i) % 5, text, mark: reached })));
  }
  return st.notes;
}

function areaShifts(d: TimesData) {
  const by: Record<string, { w: number; s: number }> = {};
  for (const s of d.seats) {
    if (s.shift === undefined || s.status === 'awaiting' || !s.votesCounted) continue;
    const a = (by[s.area] = by[s.area] ?? { w: 0, s: 0 });
    a.w += s.votesCounted;
    a.s += s.shift * s.votesCounted;
  }
  return Object.entries(by).filter(([, v]) => v.w > 0).map(([area, v]) => ({ area, shift: v.s / v.w })).sort((a, b) => Math.abs(b.shift) - Math.abs(a.shift));
}

function trendMoves(g: GameState, d: TimesData) {
  const nz = !!JUR.mmp;
  const basis = nz && d.nz ? d.nz.partyVote : d.primary;
  if (!Object.keys(basis).length) return [];
  const sv = (data: TSeat[]) => data.filter((s) => s.votesCounted > 0).map((s) => ({ id: s.id, pct: Object.fromEntries(s.cands.map((c) => [c.party, c.pct])), votes: s.votesCounted }));
  const now = voterTrends(g, basis, sv(d.seats), nz);
  const pr = [...g.elections].reverse().find((e) => e.kind === 'federal' && e.date < d.date);
  if (!pr) return [];
  const prev: TrendSection[] = voterTrends(g, pr.primary as Record<string, number>, Object.values(pr.seats).map((r) => ({ id: r.seatId, pct: Object.fromEntries(r.candidates.map((c) => [c.party, c.pct])), votes: r.formal })), nz);
  const [a, b] = [d.two.a, d.two.b];
  const out: { label: string; ch: number; now: number }[] = [];
  for (const sec of now)
    for (const row of sec.rows) {
      const was = prev.find((x) => x.title === sec.title)?.rows.find((r) => r.key === row.key);
      if (!was) continue;
      const n = twoPartyShare(row.primary, a, b);
      out.push({ label: row.label, ch: n - twoPartyShare(was.primary, a, b), now: n });
    }
  return out.sort((x, y) => Math.abs(y.ch) - Math.abs(x.ch));
}

function write(g: GameState, d: TimesData, m: number): string[] {
  const S = sides(g, d);
  const out: string[] = [];
  const pct = Math.round(d.counted);
  const counted = d.seats.filter((s) => s.status !== 'awaiting');
  const called = d.seats.filter((s) => s.status === 'called' || s.status === 'won');
  const flips = counted.filter((s) => s.flip);
  const close = counted.filter((s) => s.status !== 'won' && s.status !== 'called').sort((a, b) => a.lead - b.lead);
  const lead = S.a.ahead >= S.b.ahead ? S.a : S.b;
  const other = lead === S.a ? S.b : S.a;
  const twoA = bloc(g, d.two.a);
  const twoB = bloc(g, d.two.b);
  const sw = d.twoPrev !== undefined ? d.two.pct - d.twoPrev : undefined;
  const pvTop = Object.entries(d.primary as Record<string, number>).filter(([k, v]) => k !== 'OTH' && k !== 'IND' && v > 0).sort((a, b) => b[1] - a[1]);
  const twoLine = JUR.noTpp
    ? pvTop.length >= 2
      ? `on the popular vote ${pn(g, pvTop[0][0] === 'COAL' ? 'LIB' : pvTop[0][0])} lead with ${pvTop[0][1].toFixed(1)}% to ${pn(g, pvTop[1][0] === 'COAL' ? 'LIB' : pvTop[1][0])}'s ${pvTop[1][1].toFixed(1)}%`
      : 'the popular vote is still being totalled'
    : JUR.mmp
    ? `the Left bloc has ${d.two.pct.toFixed(1)}% of the party vote to the Right's ${(100 - d.two.pct).toFixed(1)}%`
    : `${d.two.classic ? 'the two-party count' : `the two-candidate count, ${twoA} against ${twoB},`} stands at ${d.two.pct.toFixed(1)}–${(100 - d.two.pct).toFixed(1)}${sw !== undefined && Math.abs(sw) >= 0.3 ? `, a ${Math.abs(sw).toFixed(1)}-point swing to ${sw > 0 ? twoA : twoB}` : ''}`;

  // by-elections: one seat (or a handful)
  if (d.by) {
    for (const s of d.seats) {
      if (!s.winner || s.status === 'awaiting') continue;
      const w = pn(g, s.winner);
      const sec = s.tcp[1] ?? s.cands[1];
      if (m === 100) out.push(`The count in ${s.name} is done for the night: ${w} ${s.flip ? `takes the seat from ${pn(g, s.prev)}` : 'holds the seat'}${finalMargin(g, s)}.`);
      else out.push(`With ${Math.round(s.pctIn)}% counted in ${s.name}, ${w} leads ${sec ? pn(g, sec.party) : 'the field'} ${JUR.mmp || JUR.fptp ? `by ${fptpGap(s)}` : `on a margin of ${s.lead.toFixed(1)}%`}${s.shift !== undefined && Math.abs(s.shift) >= 1 ? `, a ${Math.abs(s.shift).toFixed(1)}-point shift ${s.shift > 0 ? (JUR.mmp ? 'to Labour' : 'to Labor') : JUR.mmp ? 'to National' : 'to the Coalition'} on last time` : ''}.${m < 20 ? ' It is too early to call: no seat is called before a fifth of its vote is in.' : s.status === 'called' ? ` We can now call ${s.name} for ${w}.` : ''}`);
    }
    return out;
  }

  if (m === 10) {
    out.push(`With ${pct}% of the vote counted, the first picture is forming: ${twoLine}.${lead.ahead ? ` ${lead.name} is ahead in ${lead.ahead} seats to ${other.name}'s ${other.ahead}.` : ''} No seat can be called${JUR.mmp ? ', and no seats projected from the party vote,' : ''} until a fifth of the vote is in.`);
    const early = [...counted].filter((s) => s.shift !== undefined).sort((a, b) => Math.abs(b.shift!) - Math.abs(a.shift!)).slice(0, 2);
    if (early.length) out.push(`Early movers: ${list(early.map((s) => `${s.name} (${Math.abs(s.shift!).toFixed(1)} points ${s.shift! > 0 ? 'more ' + (JUR.mmp ? 'Labour' : 'Labor') : 'more ' + (JUR.mmp ? 'National' : 'Coalition')})`))}. Early booths are small and rural-heavy, so expect this to move.`);
  }
  if (m === 15) {
    const ar = areaShifts(d);
    const word = JUR.id === 'federal' ? 'state' : 'region';
    if (ar.length >= 2) {
      const top = ar[0];
      const calm = [...ar].sort((a, b) => Math.abs(a.shift) - Math.abs(b.shift))[0];
      out.push(`${pct}% counted. The ${JUR.noTpp ? 'vote' : 'swing'} is running hardest in ${top.area}, ${Math.abs(top.shift).toFixed(1)} points ${top.shift > 0 ? `towards ${JUR.mmp ? 'Labour' : 'Labor'}` : `towards ${JUR.mmp ? 'National' : 'the Coalition'}`}; ${calm.area} has barely moved (${calm.shift >= 0 ? '+' : '−'}${Math.abs(calm.shift).toFixed(1)}). The ${word}-by-${word} table on the Seat Gains page has the detail.`);
    }
    if (flips.length) out.push(`${flips.length} seat${flips.length === 1 ? ' is' : 's are'} showing a change of hands on early figures: ${list(flips.slice(0, 4).map((s) => `${s.name} (${pn(g, s.winner)} ahead of ${pn(g, s.prev)})`))}.`);
  }
  if (m === 20) {
    out.push(`A fifth of the vote is in, and the Decision Desk can now start calling seats. ${called.length ? `${called.length} called so far, the first of them ${list(called.slice(0, 3).map((s) => s.name))}.` : 'None is clear enough to call yet.'} ${twoLine.charAt(0).toUpperCase() + twoLine.slice(1)}.`);
    const marg = counted.filter((s) => (s.prevMargin ?? 99) < 4).sort((a, b) => (a.prevMargin ?? 0) - (b.prevMargin ?? 0)).slice(0, 3);
    if (marg.length) out.push(`In the most marginal seats going in: ${list(marg.map((s) => `${s.name}, ${pn(g, s.winner)} ${s.flip ? 'ahead (a gain from ' + pn(g, s.prev) + ')' : 'holding on'} ${JUR.mmp || JUR.fptp ? `by ${fptpGap(s)}` : `on a margin of ${s.lead.toFixed(1)}%`}`))}.`);
  }
  if (m === 30) {
    const mv = trendMoves(g, d).filter((x) => Math.abs(x.ch) >= 1.5).slice(0, 3);
    if (mv.length) out.push(`${pct}% counted. Our Voter Trends estimates show where the movement is coming from: ${list(mv.map((x) => `${low(x.label)} ${x.ch > 0 ? 'up' : 'down'} ${Math.abs(x.ch).toFixed(1)} points for ${JUR.mmp ? 'the Left' : twoA} (${x.now.toFixed(0)}%)`))}.`);
    const me = g.people[g.player.personId];
    const mine = me?.seatId ? d.seats.find((s) => s.id === me.seatId && s.cands.some((c) => c.personId === me.id)) : undefined;
    if (mine && mine.status !== 'awaiting') out.push(`In ${mine.name}, ${fullName(me)} is ${mine.winner === me.party ? `ahead ${JUR.mmp || JUR.fptp ? `by ${fptpGap(mine)}` : `on a margin of ${mine.lead.toFixed(1)}%`}` : `behind ${pn(g, mine.winner)} ${JUR.mmp || JUR.fptp ? `by ${fptpGap(mine)}` : `on a margin of ${mine.lead.toFixed(1)}%`}`} with ${Math.round(mine.pctIn)}% counted.`);
  }
  if (m === 50) {
    const cross = counted.filter((s) => !S.a.parties.includes(s.winner!) && !S.b.parties.includes(s.winner!));
    out.push(`Half the vote is counted. ${JUR.mmp ? 'The ' : ''}${lead.name}${JUR.mmp ? ' bloc' : ''} leads in ${lead.ahead} seats and has won ${lead.won}; ${other.name} leads in ${other.ahead}. ${lead.ahead >= d.majority ? `That is a majority (${d.majority}) if the leads hold.` : `Neither side yet has the ${d.majority} needed for a majority.`}${cross.length ? ` The crossbench is ahead in ${cross.length}.` : ''}`);
    for (const id of [g.government.pmId, g.government.oppLeaderId]) {
      const p = g.people[id];
      const s = p?.seatId ? d.seats.find((x) => x.id === p.seatId) : undefined;
      if (p && s && s.status !== 'awaiting') out.push(`${fullName(p)} is ${s.winner === p.party ? (s.lead > 5 ? 'safe' : 'ahead') : 'in trouble'} in ${s.name}: ${s.winner === p.party ? `leading with a margin of ${s.lead.toFixed(1)}%` : `trailing ${pn(g, s.winner)} with a margin of ${s.lead.toFixed(1)}%`}.`);
    }
  }
  if (m === 75) {
    out.push(`Three-quarters counted. ${close.length ? `The closest races left: ${list(close.slice(0, 4).map((s) => `${s.name} (${pn(g, s.winner)} ${JUR.mmp || JUR.fptp ? `by ${fptpGap(s)}` : `on a margin of ${s.lead.toFixed(1)}%`})`))}. ${JUR.mmp ? 'Special votes, counted over the next fortnight, usually lean to the Left.' : 'Postal and early votes still to come usually favour the Coalition.'}` : 'There are few genuinely close seats left.'}`);
    const minors = (['GRN', 'ONP', 'IND'] as const).filter((k) => k === 'IND' || g.parties[k]).map((k) => ({ k, now: d.primary[k], was: d.primaryPrev[k] })).filter((x) => x.now !== undefined && x.was !== undefined && Math.abs(x.now - x.was!) >= 1);
    if (minors.length) out.push(`Beyond the majors: ${list(minors.map((x) => `${bloc(g, x.k)} ${x.now! > x.was! ? 'up' : 'down'} ${Math.abs(x.now! - x.was!).toFixed(1)} to ${x.now!.toFixed(1)}%`))}.`);
    const mv = trendMoves(g, d).slice(0, 2);
    if (mv.length) out.push(`The demographic story holds: ${list(mv.map((x) => `${low(x.label)} ${x.ch > 0 ? 'moving towards' : 'moving away from'} ${JUR.mmp ? 'the Left' : twoA} by ${Math.abs(x.ch).toFixed(1)} points`))}.`);
  }
  if (m === 100) {
    const sws = counted.filter((s) => s.shift !== undefined).sort((a, b) => Math.abs(b.shift!) - Math.abs(a.shift!));
    out.push(`The count is done for the night. ${lead.ahead >= d.majority ? (JUR.mmp ? `The ${lead.name} bloc has the numbers to govern, with ${lead.ahead} seats.` : `${lead.name} will govern in its own right with ${lead.ahead} seats.`) : `No side has a majority: ${lead.name} ${lead.ahead}, ${other.name} ${other.ahead}. The negotiations start tomorrow.`} ${flips.length} ${JUR.mmp ? 'electorate' : 'seat'}${flips.length === 1 ? '' : 's'} changed hands, and ${twoLine}.`);
    if (sws[0]) out.push(`Seat of the night: ${sws[0].name}, where the vote moved ${Math.abs(sws[0].shift!).toFixed(1)} points ${sws[0].shift! > 0 ? `towards ${JUR.noTpp ? pn(g, sws[0].winner) : JUR.mmp ? 'Labour' : 'Labor'}` : `towards ${JUR.noTpp ? pn(g, sws[0].winner) : JUR.mmp ? 'National' : 'the Coalition'}`}${sws[0].flip ? ` and ${pn(g, sws[0].winner)} took it from ${pn(g, sws[0].prev)}` : ''}.`);
  }
  return out;
}

/** First past the post (New Zealand's electorates): the winner's lead in votes; elsewhere the count after preferences. */
function fptpGap(s: TSeat) {
  const [a, b] = [...s.cands].sort((x, y) => y.votes - x.votes);
  if (!a) return 'a margin yet to settle';
  const gap = a.votes - (b?.votes ?? 0);
  return gap > 0 ? `${gap.toLocaleString('en-NZ')} vote${gap === 1 ? '' : 's'}` : `${(a.pct - (b?.pct ?? 0)).toFixed(1)} points`;
}
function finalMargin(g: GameState, s: TSeat) {
  if (JUR.mmp || JUR.fptp) {
    const [a, b] = [...s.cands].sort((x, y) => y.votes - x.votes);
    if (!a) return '';
    return `, ${a.pct.toFixed(1)}% of the electorate vote${b ? ` to ${pn(g, b.party)}'s ${b.pct.toFixed(1)}%` : ''}, a majority of ${fptpGap(s)}`;
  }
  return s.tcp.length >= 2 ? `, ${s.tcp[0].pct.toFixed(1)}–${s.tcp[1].pct.toFixed(1)} after preferences` : '';
}
