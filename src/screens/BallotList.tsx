// Polling day under list PR (Norway, Sweden, Denmark). Norway: take your party's ballot paper (its list
// in the constituency) and put it in the box. Sweden: the same, and you may tick one candidate on it
// as a personal vote. Denmark: one paper with every party's list; one cross, by a party or by one of
// its candidates (a personal vote).
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { LogoMark } from '../ui/Logo';
import { partyColor } from '../ui/common';
import { SEAT_BY_ID, SEATS } from '../engine/model';
import { JUR } from '../engine/jur';
import { fmtDate } from '../engine/setup';
import { addHistory } from '../engine/people';
import { BallotBox } from './MainMenu';
import type { Person } from '../engine/types';

export function ListBallotScreen() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const me = g.people[g.player.personId];
  const home = me.seatId && SEAT_BY_ID[me.seatId]?.electorate ? me.seatId : SEATS.find((d) => d.electorate)!.id;
  const electorate = SEAT_BY_ID[home].electorate!;
  const places = SEATS.filter((d) => d.electorate === electorate);
  const date = g.night?.date ?? g.electionDate;
  const L = JUR.listPR!;
  const personal = JUR.nordic !== 'no' && JUR.nordic !== 'kh';
  const lists = useMemo(() => {
    const by: Record<string, Person[]> = {};
    for (const d of places)
      for (const [party, id] of Object.entries(g.seats[d.id].candidates)) {
        const p = g.people[id];
        if (p && !(by[party] ?? []).includes(p)) (by[party] = by[party] ?? []).push(p);
      }
    return Object.entries(by)
      .map(([party, people]) => ({ party, people: people.sort((a, b) => (a.listRank ?? 99) - (b.listRank ?? 99)) }))
      .sort((a, b) => (g.parties[a.party]?.abbr ?? a.party).localeCompare(g.parties[b.party]?.abbr ?? b.party));
  }, [electorate, date]);
  const [party, setParty] = useState<string | null>(null);
  const [cand, setCand] = useState<string | null>(null);
  const [cast, setCast] = useState(false);
  const castVote = () => {
    setCast(true);
    setTimeout(() => {
      act((s) => {
        s.flags.voted = date;
        s.flags.myFirstPref = party ?? '';
        addHistory(s.people[s.player.personId], date, `Voted in ${electorate}${cand ? ` (a personal vote for ${s.people[cand] ? `${s.people[cand].first} ${s.people[cand].last}` : 'a candidate'})` : ''}`);
      });
    }, 2100);
  };
  const how = JUR.nordic === 'fi'
    ? 'Write the number of one candidate in the circle. Your vote counts for that candidate and for their party’s list; the candidates with the most personal votes take the party’s seats.'
    : JUR.nordic === 'kh'
    ? 'Tick the box of one party. The party’s list is fixed: its candidates are elected in the order the party set. Your finger is inked when you have voted.'
    : JUR.nordic === 'no'
    ? 'Take the ballot paper of the party you want and put it in the box. Its list of candidates is printed on it in the order the party nominated them.'
    : JUR.nordic === 'se'
      ? 'Take the ballot paper of the party you want. You may give one of its candidates a personal vote by ticking the box next to their name.'
      : 'Put one cross on the paper: next to a party, or next to one of its candidates (a personal vote, which also counts for the party).';
  return (
    <div className="ballot-screen">
      <div className="ballot-intro">
        <LogoMark size={64} />
        <div>
          <div className="tiny muted">{fmtDate(date)} · Polling day</div>
          <h1>Cast Your Vote</h1>
          <p className="small">
            You are enrolled in {electorate}, which elects {places.length} members to the {JUR.house} by list PR. {how}
          </p>
        </div>
      </div>
      <div className="ballot-booth nzb-booth">
        <div className={`ballot-wrap ${cast ? 'cast' : ''}`}>
          <div className="hcb-paper nzb-paper lb-paper" aria-label={`Ballot papers for ${electorate}`}>
            <div className="hcb-top">
              <span>{JUR.nordic === 'fi' ? 'Äänestyslippu · Röstsedel' : JUR.nordic === 'kh' ? 'Ballot paper · សន្លឹកឆ្នោត' : JUR.nordic === 'dk' ? 'Stemmeseddel' : JUR.nordic === 'se' ? 'Valsedel' : 'Stemmeseddel'}</span>
              <span>{JUR.house} · {electorate}</span>
              <span>{L.open ? 'One cross' : 'One ballot paper'}</span>
            </div>
            <div className="hcb-cols" style={{ gridTemplateColumns: `repeat(${Math.min(lists.length, 6)}, minmax(0, 1fr))` }}>
              {lists.map((l) => (
                <div key={l.party} className={`hcb-col lb-col ${party === l.party ? 'on' : ''}`}>
                  <div className="hcb-head">
                    <button className={`hcb-box ${party === l.party && !cand ? 'filled' : ''}`} disabled={cast} onClick={() => { setParty(l.party); setCand(null); }} aria-label={`Vote for ${g.parties[l.party]?.name ?? l.party}`}>
                      {party === l.party && !cand ? <span>✕</span> : null}
                    </button>
                    <button className="hcb-party" style={{ borderBottomColor: partyColor(g, l.party) }} disabled={cast} onClick={() => { setParty(l.party); setCand(null); }}>
                      {(g.parties[l.party]?.name ?? l.party).toUpperCase()}
                    </button>
                  </div>
                  {l.people.map((p, i) => (
                    <div key={p.id} className="hcb-cand">
                      {personal ? (
                        <button className={`hcb-box ${cand === p.id ? 'filled' : ''}`} disabled={cast} onClick={() => { setParty(l.party); setCand(cand === p.id ? null : p.id); }} aria-label={`Personal vote for ${p.first} ${p.last}`}>
                          {cand === p.id ? <span>✕</span> : null}
                        </button>
                      ) : (
                        <span className="num tiny muted lb-n">{i + 1}</span>
                      )}
                      <span className="hcb-name">
                        <b>{p.last.toUpperCase()}</b>
                        <span>
                          {p.first}
                          {p.isPlayer && <em className="nzb-you">You</em>}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="ballot-box nzb-boxwrap" aria-hidden="true">
            <BallotBox kind="hc" cast={cast} className="nzb-box" />
          </div>
        </div>
      </div>
      <div className="ballot-actions">
        <span className={`small ${party ? '' : 'muted'}`}>{party ? `${g.parties[party]?.short ?? party}${cand ? `, with a personal vote for ${g.people[cand]?.first} ${g.people[cand]?.last}` : ''}` : 'Choose a party'}</span>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" onClick={() => { setParty(me.party); setCand(personal ? me.id : null); }} disabled={cast} title="Your own party's paper">
            Quick Vote
          </button>
          <button className="btn primary lg" disabled={!party || cast} onClick={castVote}>
            {cast ? 'Your Vote Is in the Box' : 'Place In The Ballot Box'}
          </button>
        </div>
      </div>
    </div>
  );
}
