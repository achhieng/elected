import { JUR } from '../engine/jur';
// Election Day in the United States: the player marks an optical-scan ballot, filling one oval in
// each contest, from the top of the ticket down: President and Vice President (every four years),
// United States Senator (when a seat is up in the state), Representative in Congress, and Governor.
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { SEAT_BY_ID } from '../engine/model';
import { addHistory } from '../engine/people';
import { fmtDate } from '../engine/setup';
import { Avatar } from '../ui/Avatar';
import { partyColor } from '../ui/common';
import { US_STATE_NAMES } from '../data/us';
import type { GameState, Person } from '../engine/types';
import type { UsRace } from '../engine/usa';

const PARTY_WORD: Record<string, string> = { ALP: 'Democratic', LIB: 'Republican', GRN: 'Green', LBT: 'Libertarian', IND: 'Independent', OTH: 'Independent' };
const partyWord = (g: GameState, p: string) => PARTY_WORD[p] ?? g.parties[p]?.short ?? p;
function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;

interface Contest {
  id: string;
  title: string;
  sub?: string;
  cands: { party: string; person?: Person; running?: Person }[];
}

export function UsBallotScreen() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const me = g.people[g.player.personId];
  const seatId = me.seatId ?? Object.keys(g.seats)[0];
  const d = SEAT_BY_ID[seatId];
  const st = d?.state ?? 'NY';
  const date = g.night?.date ?? g.electionDate;
  const races = (g.night?.us?.races ?? []) as UsRace[];
  const contests = useMemo<Contest[]>(() => {
    const out: Contest[] = [];
    const order = (xs: Contest['cands']) => xs.sort((a, b) => hash(date + st + a.party) - hash(date + st + b.party));
    const pres = races.find((r) => r.office === 'president' && r.st === st);
    if (pres) {
      const nom = g.us?.nominees ?? {};
      out.push({
        id: pres.id, title: 'President and Vice President', sub: 'Vote for one pair',
        cands: order(Object.entries(pres.cands).map(([party, id]) => ({ party, person: g.people[id], running: g.people[nom[party]?.vpId ?? ''] }))),
      });
    }
    for (const r of races.filter((x) => x.office === 'senate' && x.st === st))
      out.push({ id: r.id, title: 'United States Senator', sub: r.special ? 'Unexpired term ending January 3, ' + (2 + Number(date.slice(0, 4)) + 2) + ' · Vote for one' : 'Vote for one', cands: order(Object.entries(r.cands).map(([party, id]) => ({ party, person: g.people[id] }))) });
    const num = d ? +d.id.split('-')[1] : 1;
    const atLarge = /At-Large/.test(d?.name ?? '');
    const stateGame = JUR.id === 'usst';
    const lower = JUR.house;
    out.push({
      id: 'house',
      title: stateGame ? (lower === 'Legislature' ? 'State Senator (Legislature)' : /Assembly/.test(lower) ? 'Member of the Assembly' : /Delegates/.test(lower) ? 'Member, House of Delegates' : 'State Representative') : 'Representative in Congress',
      sub: stateGame ? `${(d?.name ?? '').replace(`${US_STATE_NAMES[st] ?? st} `, '')} · Vote for one` : `${atLarge ? 'At-Large' : `${ordinal(num)} Congressional District`} · Vote for one`,
      cands: order(Object.entries(g.seats[seatId]?.candidates ?? {}).map(([party, id]) => ({ party, person: g.people[id] })).filter((c) => c.person)),
    });
    for (const r of races.filter((x) => x.office === 'governor' && x.st === st))
      out.push({ id: r.id, title: 'Governor', sub: 'Vote for one', cands: order(Object.entries(r.cands).map(([party, id]) => ({ party, person: g.people[id] }))) });
    return out;
  }, [seatId, date]);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [cast, setCast] = useState(false);
  const mine = contests.filter((c) => c.cands.some((x) => x.person?.id === me.id || x.running?.id === me.id));
  const done = contests.every((c) => marks[c.id]);
  const castVote = () => {
    setCast(true);
    setTimeout(() => {
      act((s) => {
        s.flags.voted = date;
        s.flags.myFirstPref = (marks.house ?? '').split(':')[0];
        addHistory(s.people[s.player.personId], date, `Voted in ${US_STATE_NAMES[st] ?? st} (${d?.name ?? ''})`);
      });
    }, 1500);
  };
  const quick = () => {
    const out: Record<string, string> = {};
    for (const c of contests) {
      const own = c.cands.find((x) => x.person?.id === me.id || x.running?.id === me.id);
      const pick = own ?? c.cands.find((x) => x.party === me.party) ?? c.cands[0];
      if (pick) out[c.id] = `${pick.party}:${pick.person?.id ?? ''}`;
    }
    setMarks(out);
  };
  const county = d?.name ?? '';
  return (
    <div className="usb-wrap">
      <div className="usb-intro">
        <div className="small muted">{fmtDate(date)} · Election Day</div>
        <h1>Cast Your Ballot</h1>
        <p>
          You vote at your precinct in {county}. Fill in the oval next to one candidate in each contest.
          {mine.length ? <b> Your own name is on this ballot: {mine.map((c) => c.title).join(' and ')}.</b> : null}
        </p>
      </div>
      <div className={`usb-paper ${cast ? 'cast' : ''}`}>
        <div className="usb-timing" aria-hidden>
          {Array.from({ length: 34 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <header className="usb-head">
          <div className="usb-official">OFFICIAL BALLOT</div>
          <h2>General Election</h2>
          <div className="usb-place">{(US_STATE_NAMES[st] ?? st).toUpperCase()} · {fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase()}</div>
          <div className="usb-instr">
            <b>INSTRUCTIONS TO VOTER:</b> To vote, completely fill in the oval <span className="usb-oval demo filled" aria-hidden /> next to your choice. Use a black or blue pen. If you make a mistake, ask a poll worker for a new ballot. Do not cross out or erase. To vote for a person whose name is not printed on the ballot, fill in the oval and write the name on the line provided.
          </div>
        </header>
        <div className="usb-cols">
          <div className="usb-colhead">{JUR.id === 'usst' ? 'STATE OFFICES' : `FEDERAL${contests.some((c) => c.title === 'Governor') ? ' AND STATE' : ''} OFFICES`}</div>
          {contests.map((c) => (
            <section key={c.id} className="usb-contest">
              <div className="usb-title">
                <b>{c.title.toUpperCase()}</b>
                {c.sub && <span>{c.sub}</span>}
              </div>
              {c.cands.map((x) => {
                const key = `${x.party}:${x.person?.id ?? ''}`;
                const on = marks[c.id] === key;
                const you = x.person?.id === me.id || x.running?.id === me.id;
                return (
                  <button key={key} className={`usb-row ${on ? 'on' : ''} ${you ? 'you' : ''}`} disabled={cast} onClick={() => setMarks({ ...marks, [c.id]: on ? '' : key })} aria-pressed={on}>
                    <span className={`usb-oval ${on ? 'filled' : ''}`} aria-hidden />
                    <span className="usb-name">
                      <b>{x.person ? `${x.person.first} ${x.person.last}`.toUpperCase() : '—'}</b>
                      {x.running && <small>and {`${x.running.first} ${x.running.last}`}</small>}
                    </span>
                    <span className="usb-party" style={{ borderColor: partyColor(g, x.party) }}>
                      {partyWord(g, x.party)}
                    </span>
                    {you && <span className="usb-you">You</span>}
                    {x.person && (
                      <span className="usb-face">
                        <Avatar spec={x.person.avatar} party={partyColor(g, x.party)} size={30} />
                      </span>
                    )}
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
        <footer className="usb-foot">
          <span>Vote both sides of ballot if applicable · Ballot style {(hash(seatId) % 900) + 100}</span>
          <span>{cast ? 'BALLOT COUNTED · THANK YOU FOR VOTING' : ''}</span>
        </footer>
      </div>
      <div className="usb-bar">
        <span className="small muted">
          {Object.values(marks).filter(Boolean).length} of {contests.length} contests marked
        </span>
        <button className="btn" onClick={quick} disabled={cast}>
          Quick Vote
        </button>
        <button className="btn primary" disabled={!done || cast} onClick={castVote}>
          {cast ? 'Scanning…' : 'Feed Into The Scanner'}
        </button>
      </div>
      {cast && <div className="usb-sticker">I VOTED</div>}
    </div>
  );
}
