// A list-PR election's constituencies, each read as one seat: what the Elected Times' map modes (key
// seats, the shift between the blocs) and its street map work from.
import { leadOfSide } from '../engine/mmp';
import { sideOf, electorateId, type BlocSide } from './listMap';
import type { TSeat, TStatus } from './timesData';
import type { GameState } from '../engine/types';

const decided = (s: TSeat) => s.status !== 'awaiting' && !!s.winner;
const sideSum = (list: { party: string; pct: number }[] | undefined, sd: BlocSide) => (list ?? []).filter((c) => sideOf(c.party) === sd).reduce((a, c) => a + c.pct, 0);
export const topSide = (list: { party: string; pct: number }[]): BlocSide => {
  const l = sideSum(list, 'left');
  const r = sideSum(list, 'right');
  const c = sideSum(list, 'centre');
  return l >= r && l >= c ? 'left' : r >= c ? 'right' : 'centre';
};

/** Each constituency as one seat, for the map modes and the street map: its parties stand as the candidates,
 *  the largest party (or the lead party of the leading bloc) as the winner, and the shift is the move
 *  between the blocs since last time (+ towards the left bloc). */
export function constituencySeats(g: GameState, els: { id: string; name: string; places: TSeat[] }[], bloc: boolean): TSeat[] {
  return els.filter((e) => e.places[0]).map((e) => {
    const first = e.places[0];
    const k = e.places.length;
    const cands = first.cands.map((c) => ({ party: c.party, pct: c.pct, votes: c.votes * k })).sort((a, b) => b.pct - a.pct);
    const prevC = first.prevCands?.length ? first.prevCands.map((c) => ({ party: c.party, pct: c.pct, votes: (c.votes ?? 0) * k })).sort((a, b) => b.pct - a.pct) : undefined;
    const leadOf = (list: { party: string; pct: number }[] | undefined) => {
      if (!list?.length) return undefined;
      if (!bloc) return list[0].party;
      const sd = topSide(list);
      return (sd === 'centre' ? undefined : leadOfSide(g, sd)) ?? list.find((x) => sideOf(x.party) === sd)?.party;
    };
    const any = e.places.some(decided);
    const status: TStatus = !cands.length || (first.status === 'awaiting' && !any) ? 'awaiting' : e.places.every((x) => x.status === 'won') ? 'won' : e.places.every(decided) ? 'called' : 'leading';
    const winner = status === 'awaiting' ? undefined : leadOf(cands);
    const prev = leadOf(prevC) ?? first.prev;
    const now = sideSum(cands, 'left') - sideSum(cands, 'right');
    const was = prevC ? sideSum(prevC, 'left') - sideSum(prevC, 'right') : undefined;
    const shift = was === undefined || status === 'awaiting' ? undefined : (now - was) / 2;
    const toSide: BlocSide = (shift ?? 0) >= 0 ? 'left' : 'right';
    return {
      id: electorateId(first.id), name: e.name, area: first.area, electorate: e.name, status, pctIn: first.pctIn, winner, prev,
      flip: !!winner && !!prev && (bloc ? sideOf(winner) !== sideOf(prev) : winner !== prev),
      cands, tcp: [], lead: cands.length > 1 ? cands[0].pct - cands[1].pct : 0,
      prevMargin: was === undefined ? undefined : Math.abs(was), prevWinner: prev, prevCands: prevC,
      shift, shiftTo: shift === undefined ? undefined : leadOfSide(g, toSide) ?? cands.find((c) => sideOf(c.party) === toSide)?.party, shiftBy: shift === undefined ? undefined : Math.abs(shift),
      votesCounted: (first.votesCounted ?? 0) * k, votesExpected: (first.votesExpected ?? 0) * k, enrolment: e.places.reduce((a, x) => a + (x.enrolment ?? 0), 0),
    } as TSeat;
  });
}

