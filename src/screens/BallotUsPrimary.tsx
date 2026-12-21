// Primary day in the United States: the player's own party's primary ballot in their own state, an
// optical-scan paper like November's. Every office with a primary that day is on it, top of the ticket
// down: President (the presidential preference primary), United States Senator, Governor,
// Representative in Congress and the state legislature. Only the candidates of the player's party
// appear: that is what a primary is.
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { SEAT_BY_ID } from '../engine/model';
import { addHistory } from '../engine/people';
import { fmtDate } from '../engine/setup';
import { seasonsOf, candAvatar } from '../engine/primaries';
import { playerState, candShade } from '../engine/usPrimary';
import { JUR, US_STATE_CODE } from '../engine/jur';
import { usStateSeatList, US_LEGIS } from '../data/usState';
import { Avatar } from '../ui/Avatar';
import { US_STATE_NAMES } from '../data/us';
import type { NightItem } from '../ui/UsPrimaryNight';
import type { GameState, Person } from '../engine/types';

const D = 'ALP';
const partyName = (g: GameState, p: string) => (p === D ? 'Democratic' : p === 'LIB' ? 'Republican' : g.parties[p]?.short ?? p);
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface PrimaryContest {
  id: string;
  title: string;
  sub: string;
  group: 'FEDERAL OFFICES' | 'STATE OFFICES';
  cands: { id: string; name: string; inc?: boolean; you?: boolean; avatar?: Person['avatar']; color: string }[];
  /** where the player's vote is added to the count */
  record?: { kind: 'us' | 'house'; raceId: string; runoff?: boolean };
}
const congressional = (seatId: string, name?: string) => (/At-Large/.test(name ?? '') ? 'At-Large' : `${ordinal(+seatId.split('-')[1] || 1)} Congressional District`);
const stateSeatTitle = (lower: string) => (lower === 'Legislature' ? 'State Senator (Legislature)' : /Assembly/.test(lower) ? 'Member of the Assembly' : /Delegates/.test(lower) ? 'Member, House of Delegates' : 'State Representative');

/** The contests on the player's primary ballot tonight (empty when their party has no primary in their state). */
export function primaryBallotContests(g: GameState, items: NightItem[], date: string): PrimaryContest[] {
  const me = g.people[g.player.personId];
  const party = me?.party;
  if (!me || !party || party === 'IND') return [];
  const st = playerState(g);
  const pc = g.parties[party]?.color;
  const face = (name: string, id: string) => (id === me.id ? me : g.people[id] ?? Object.values(g.people).find((p) => `${p.first} ${p.last}` === name));
  const fromItem = (x: NightItem, id: string, title: string, sub: string, group: PrimaryContest['group']): PrimaryContest => ({
    id, title, sub, group,
    cands: x.r.cands.filter((c) => !c.out).map((c) => ({ id: c.id, name: c.name, inc: !!c.inc, you: !!c.player || c.id === me.id, avatar: face(c.name, c.id)?.avatar, color: c.color })),
    record: x.office === 'president' ? undefined : { kind: x.office === 'house' ? 'house' : 'us', raceId: x.key, runoff: x.runoffNight },
  });
  const out: PrimaryContest[] = [];
  const stateGame = JUR.id === 'usst';
  const lower = stateGame ? JUR.house : US_STATE_CODE === 'NE' ? 'Legislature' : US_LEGIS[US_STATE_CODE]?.lower ?? 'House of Representatives';
  const mine = items.filter((x) => x.r.party === party);
  const pres = mine.find((x) => x.office === 'president' && (x.states ?? []).includes(st));
  if (pres) out.push(fromItem(pres, 'president', 'President of the United States', 'Presidential Preference Primary · Vote for one', 'FEDERAL OFFICES'));
  for (const x of mine.filter((y) => y.office === 'senate' && y.st === st)) out.push(fromItem(x, x.key, 'United States Senator', `${x.r.special ? 'Unexpired term · ' : ''}${x.runoffNight ? 'Primary runoff · ' : ''}Vote for one`, 'FEDERAL OFFICES'));
  const house = mine.find((x) => x.office === 'house' && x.r.seatId === me.seatId);
  if (house && !stateGame) out.push(fromItem(house, house.key, 'Representative in Congress', `${congressional(me.seatId ?? '', SEAT_BY_ID[me.seatId ?? '']?.name)} · Vote for one`, 'FEDERAL OFFICES'));
  // the other level of politics votes the same day: its contests come from the world running beside this one
  const other = g.others?.[stateGame ? 'us' : 'usst'] as GameState | undefined;
  const year = +date.slice(0, 4);
  const fromRace = (w: GameState, r: { id: string; party: string; cands: { id: string; name: string; inc?: 1; g?: Person['gender']; born?: number; her?: string; faction?: string; sup?: number }[] }, id: string, title: string, sub: string, group: PrimaryContest['group']): PrimaryContest => ({
    id, title, sub, group,
    cands: r.cands.map((c, i) => ({ id: c.id, name: c.name, inc: !!c.inc, avatar: candAvatar(w.people, c as Parameters<typeof candAvatar>[1], year), color: candShade(party, i, pc) })),
  });
  if (stateGame && other) {
    const fedSeat = (SEAT_BY_ID[me.seatId ?? ''] as unknown as { fed?: string } | undefined)?.fed;
    for (const r of other.usPrim?.races ?? []) {
      if (r.party !== party || r.st !== st || r.office !== 'senate' || r.date !== date) continue;
      out.unshift({ id: `o-${r.id}`, title: 'United States Senator', sub: `${r.special ? 'Unexpired term · ' : ''}Vote for one`, group: 'FEDERAL OFFICES', cands: r.cands.filter((c) => !c.out).map((c, i) => ({ id: c.id, name: c.name, inc: !!c.inc, avatar: other.people[c.id]?.avatar, color: candShade(party, i, pc) })) });
    }
    const hr = fedSeat ? seasonsOf(other).flatMap((x) => x.races).find((r) => r.kind === 'seat' && r.seatId === fedSeat && r.party === party && r.date === date) : undefined;
    if (hr) out.push(fromRace(other, hr, `o-${hr.id}`, 'Representative in Congress', `${congressional(fedSeat!, hr.name)} · Vote for one`, 'FEDERAL OFFICES'));
  }
  for (const x of mine.filter((y) => y.office === 'governor' && y.st === st)) out.push(fromItem(x, x.key, 'Governor', `${x.runoffNight ? 'Primary runoff · ' : ''}Vote for one`, 'STATE OFFICES'));
  if (house && stateGame) out.push(fromItem(house, house.key, stateSeatTitle(lower), `${(SEAT_BY_ID[me.seatId ?? '']?.name ?? '').replace(`${US_STATE_NAMES[st] ?? st} `, '')} · Vote for one`, 'STATE OFFICES'));
  if (!stateGame && other && st === US_STATE_CODE) {
    const mineSeat = usStateSeatList(US_STATE_CODE).find((d) => (d as unknown as { fed?: string }).fed === me.seatId);
    const sr = mineSeat ? seasonsOf(other).flatMap((x) => x.races).find((r) => r.kind === 'seat' && r.seatId === mineSeat.id && r.party === party && r.date === date) : undefined;
    if (sr && mineSeat) out.push(fromRace(other, sr, `o-${sr.id}`, stateSeatTitle(lower), `${mineSeat.name.replace(`${US_STATE_NAMES[st] ?? st} `, '')} · Vote for one`, 'STATE OFFICES'));
  }
  return out.filter((c) => c.cands.length > 0);
}

export function UsPrimaryBallot({ g, contests, date, nightKey, onDone }: { g: GameState; contests: PrimaryContest[]; date: string; nightKey: string; onDone: () => void }) {
  const act = useStore((s) => s.act);
  const me = g.people[g.player.personId];
  const st = playerState(g);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [cast, setCast] = useState(false);
  const own = contests.filter((c) => c.cands.some((x) => x.you));
  const done = contests.every((c) => marks[c.id]);
  const groups = useMemo(() => (['FEDERAL OFFICES', 'STATE OFFICES'] as const).map((k) => ({ k, list: contests.filter((c) => c.group === k) })).filter((x) => x.list.length), [contests]);
  const finish = (voted: boolean) => {
    act((s) => {
      s.flags.pvoted = nightKey;
      if (!voted) return;
      // the player's vote goes into the count, one more for each candidate they marked
      for (const c of contests) {
        const id = marks[c.id];
        if (!id || !c.record) continue;
        const r = s.usPrim?.races.find((x) => x.id === c.record!.raceId);
        if (r) {
          const res = c.record.runoff ? r.runoff?.result : r.result;
          if (res?.votes && res.votes[id] !== undefined) res.votes[id] += 1;
        } else {
          const pr = seasonsOf(s).flatMap((x) => x.races).find((x) => x.id === c.record!.raceId);
          const first = pr?.rounds?.[0];
          if (first && first[id] !== undefined) first[id] += 1;
        }
      }
      addHistory(s.people[s.player.personId], date, `Voted in the ${US_STATE_NAMES[st] ?? st} ${partyName(s, me.party)} primary`);
    });
    onDone();
  };
  const castVote = () => {
    setCast(true);
    setTimeout(() => finish(true), 1500);
  };
  const quick = () => {
    const out: Record<string, string> = {};
    for (const c of contests) out[c.id] = (c.cands.find((x) => x.you) ?? c.cands.find((x) => x.inc) ?? c.cands[0]).id;
    setMarks(out);
  };
  const where = JUR.id === 'usst' ? SEAT_BY_ID[me.seatId ?? '']?.name ?? US_STATE_NAMES[st] : SEAT_BY_ID[me.seatId ?? '']?.name ?? US_STATE_NAMES[st];
  return (
    <div className="usb-screen" data-noloc>
      <div className="usb-wrap">
        <div className="usb-intro">
          <div className="small muted">{fmtDate(date)} · Primary Election Day</div>
          <h1>Cast Your Primary Ballot</h1>
          <p>
            You vote at your precinct in {where}, in the {partyName(g, me.party)} primary. Fill in the oval next to one candidate in each contest: the winners are the party's nominees in November.
            {own.length ? <b> Your own name is on this ballot: {own.map((c) => c.title).join(' and ')}.</b> : null}
          </p>
        </div>
        <div className={`usb-paper ${cast ? 'cast' : ''}`}>
          <div className="usb-timing" aria-hidden>
            {Array.from({ length: 34 }, (_, i) => <i key={i} />)}
          </div>
          <header className="usb-head">
            <div className="usb-official">OFFICIAL BALLOT</div>
            <h2>{partyName(g, me.party)} Party Primary Election</h2>
            <div className="usb-place">{(US_STATE_NAMES[st] ?? st).toUpperCase()} · {fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase()}</div>
            <div className="usb-instr">
              <b>INSTRUCTIONS TO VOTER:</b> To vote, completely fill in the oval <span className="usb-oval demo filled" aria-hidden /> next to your choice. Use a black or blue pen. If you make a mistake, ask a poll worker for a new ballot. Do not cross out or erase. This is the ballot of the {partyName(g, me.party)} Party: only its candidates appear on it. To vote for a person whose name is not printed on the ballot, fill in the oval and write the name on the line provided.
            </div>
          </header>
          <div className="usb-cols">
            {groups.map(({ k, list }) => (
              <div key={k}>
                <div className="usb-colhead">{k}</div>
                {list.map((c) => (
                  <section key={c.id} className="usb-contest">
                    <div className="usb-title">
                      <b>{c.title.toUpperCase()}</b>
                      <span>{c.sub}</span>
                    </div>
                    {c.cands.map((x) => {
                      const on = marks[c.id] === x.id;
                      return (
                        <button key={x.id} className={`usb-row usb-prow ${on ? 'on' : ''} ${x.you ? 'you' : ''}`} disabled={cast} onClick={() => setMarks({ ...marks, [c.id]: on ? '' : x.id })} aria-pressed={on}>
                          <span className={`usb-oval ${on ? 'filled' : ''}`} aria-hidden />
                          <span className="usb-name">
                            <b>{x.name.toUpperCase()}</b>
                            {x.inc && <small>Incumbent</small>}
                          </span>
                          <span />
                          {x.you ? <span className="usb-you">You</span> : <span />}
                          <span className="usb-face">{x.avatar && <Avatar spec={x.avatar} party={x.color} size={30} />}</span>
                        </button>
                      );
                    })}
                    <div className="usb-row write">
                      <span className="usb-oval" aria-hidden />
                      <span className="usb-name">
                        <i>Write-in</i>
                        <span className="usb-line" />
                      </span>
                    </div>
                  </section>
                ))}
              </div>
            ))}
          </div>
          <footer className="usb-foot">
            <span>Vote both sides of ballot if applicable · {partyName(g, me.party).toUpperCase().slice(0, 3)} ballot style {(hash((me.seatId ?? '') + date) % 900) + 100}</span>
            <span>{cast ? 'BALLOT COUNTED · THANK YOU FOR VOTING' : ''}</span>
          </footer>
        </div>
        <div className="usb-bar">
          <span className="small muted">{Object.values(marks).filter(Boolean).length} of {contests.length} contests marked</span>
          <button className="btn" onClick={() => finish(false)} disabled={cast}>Do Not Vote</button>
          <button className="btn" onClick={quick} disabled={cast}>Quick Vote</button>
          <button className="btn primary" disabled={!done || cast} onClick={castVote}>{cast ? 'Scanning…' : 'Feed Into The Scanner'}</button>
        </div>
        {cast && <div className="usb-sticker">I VOTED</div>}
      </div>
    </div>
  );
}
