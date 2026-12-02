// Polling day in New Zealand: one ballot paper, two votes. The party vote (on the left) decides the
// share of seats each party gets in Parliament; the electorate vote (on the right) decides the MP
// for the voter's electorate. A tick in a circle for each.
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { LogoMark } from '../ui/Logo';
import { BallotBox } from './MainMenu';
import { partyColor } from '../ui/common';
import { SEAT_BY_ID } from '../engine/model';
import { fmtDate } from '../engine/setup';
import { addHistory } from '../engine/people';
import { NZ_ABBR } from './NightNz';

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

export function NzBallotScreen() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const me = g.people[g.player.personId];
  const home = me.seatId && !me.seatId.startsWith('list-') ? me.seatId : Object.keys(g.seats).find((id) => !id.startsWith('list-'))!;
  const d = SEAT_BY_ID[home];
  const date = g.night?.date ?? g.electionDate;
  // the party list: every registered party contesting the party vote, in the Electoral Commission's draw
  const parties = useMemo(
    () =>
      Object.values(g.parties)
        .filter((p) => !p.defunct && p.id !== 'IND' && p.id !== 'OTH')
        .sort((a, b) => a.name.replace(/^(The|New Zealand) /, '').localeCompare(b.name.replace(/^(The|New Zealand) /, ''))),
    [g.parties],
  );
  // the electorate's candidates, alphabetically by surname as on the real paper
  const cands = useMemo(
    () =>
      Object.entries(g.seats[home].candidates)
        .map(([party, id]) => ({ party, person: g.people[id] }))
        .filter((c) => c.person)
        .sort((a, b) => a.person.last.localeCompare(b.person.last) || hash(date + a.person.id) - hash(date + b.person.id)),
    [home, date],
  );
  // as on the real paper: candidates in surname order, each opposite their party; then the parties
  // standing no candidate here, in alphabetical order
  const rows = useMemo(() => {
    const out: { party?: (typeof parties)[number]; cand?: (typeof cands)[number] }[] = [];
    const used = new Set<string>();
    for (const c of cands) {
      const p = parties.find((x) => x.id === c.party && !used.has(x.id));
      if (p) used.add(p.id);
      out.push({ party: p, cand: c });
    }
    for (const p of parties) if (!used.has(p.id)) out.push({ party: p });
    return out;
  }, [parties, cands]);
  const [partyVote, setPartyVote] = useState<string | null>(null);
  const [candVote, setCandVote] = useState<string | null>(null);
  const [cast, setCast] = useState(false);
  const castVote = () => {
    setCast(true);
    const pick = cands.find((c) => c.person.id === candVote);
    setTimeout(() => {
      act((s) => {
        s.flags.voted = date;
        s.flags.myFirstPref = pick?.party ?? '';
        s.flags.myPartyVote = partyVote ?? '';
        addHistory(s.people[s.player.personId], date, `Voted in ${d.name}${partyVote ? ` (party vote: ${s.parties[partyVote]?.short ?? partyVote})` : ''}`);
      });
    }, 2100);
  };
  const quick = () => {
    if (cast) return;
    const mine = me.party in g.parties && me.party !== 'IND' ? me.party : parties[0]?.id;
    setPartyVote(mine ?? null);
    setCandVote(cands.find((c) => c.party === me.party)?.person.id ?? cands[0]?.person.id ?? null);
  };
  const Tick = ({ on }: { on: boolean }) => (
    <span className={`nzb-circle ${on ? 'on' : ''}`} aria-hidden>
      {on && (
        <svg viewBox="0 0 24 24">
          <path d="M4 13l5 5L20 6" />
        </svg>
      )}
    </span>
  );

  return (
    <div className="ballot-screen">
      <div className="ballot-intro">
        <LogoMark size={64} />
        <div>
          <div className="tiny muted">{fmtDate(date)} · Polling day</div>
          <h1>Cast Your Vote</h1>
          <p className="small">
            You are enrolled in {d.name}{d.maori ? ', a Māori electorate' : ''}. You have two votes: tick one party for your party vote, and one candidate for your electorate vote. You can split them.
          </p>
        </div>
      </div>
      <div className="ballot-booth nzb-booth">
        <div className={`ballot-wrap ${cast ? 'cast' : ''}`}>
          <div className="nzb-paper" aria-label={`Ballot paper for the ${d.name} electorate`}>
            <div className="nzb-top">
              <span>
                Electorate
                <b>{d.name}</b>
              </span>
              <h2>You Have 2 Votes</h2>
              <span className="r">
                General Election
                <b>{fmtDate(date)}</b>
              </span>
            </div>
            <div className="nzb-heads">
              <div className="nzb-colhead party">
                <b>Party Vote</b>
                <span>
                  <i>Explanation</i>
                  This vote decides the share of seats which each of the parties listed below will have in Parliament. Vote by putting a tick in the circle immediately after the party you choose.
                </span>
              </div>
              <div className="nzb-mark" aria-hidden>
                Official Mark
              </div>
              <div className="nzb-colhead electorate">
                <b>Electorate Vote</b>
                <span>
                  <i>Explanation</i>
                  This vote decides the candidate who will be elected Member of Parliament for the {d.name.toUpperCase()} ELECTORATE. Vote by putting a tick in the circle immediately before the candidate you choose.
                </span>
              </div>
            </div>
            <div className="nzb-grid">
              <div className="nzb-only l">Vote for only one party</div>
              <div className="nzb-arrow" aria-hidden>
                <span>✔</span>
                <span>✔</span>
              </div>
              <div className="nzb-only r">Vote for only one candidate</div>
              {rows.map((r, i) => (
                <div className="nzb-line" key={(r.party?.id ?? '') + (r.cand?.person.id ?? '') + i}>
                  {r.party ? (
                    <button className={`nzb-cell l ${partyVote === r.party.id ? 'on' : ''}`} onClick={() => !cast && setPartyVote(partyVote === r.party!.id ? null : r.party!.id)} aria-pressed={partyVote === r.party.id} aria-label={`Party vote: ${r.party.name}`}>
                      <span className="nzb-logo" style={{ background: partyColor(g, r.party.id) }}>
                        {NZ_ABBR[r.party.id] ?? r.party.short.slice(0, 3).toUpperCase()}
                      </span>
                      <span className="nzb-name">{r.party.name.toUpperCase()}</span>
                      <Tick on={partyVote === r.party.id} />
                    </button>
                  ) : (
                    <span className="nzb-cell l blank" />
                  )}
                  <span className="nzb-strip" aria-hidden />
                  {r.cand ? (
                    <button className={`nzb-cell r ${candVote === r.cand.person.id ? 'on' : ''}`} onClick={() => !cast && setCandVote(candVote === r.cand!.person.id ? null : r.cand!.person.id)} aria-pressed={candVote === r.cand.person.id} aria-label={`Electorate vote: ${r.cand.person.first} ${r.cand.person.last}`}>
                      <Tick on={candVote === r.cand.person.id} />
                      <span className="nzb-name">
                        <span>
                          <b>{r.cand.person.last.toUpperCase()}</b>, {r.cand.person.first}
                          {r.cand.person.isPlayer && <span className="nzb-you">You</span>}
                        </span>
                        <small>{r.cand.party === 'IND' ? 'Independent' : g.parties[r.cand.party]?.name ?? r.cand.party}</small>
                      </span>
                      {r.cand.party !== 'IND' && g.parties[r.cand.party] && (
                        <span className="nzb-logo sm" style={{ background: partyColor(g, r.cand.party) }}>
                          {NZ_ABBR[r.cand.party] ?? r.cand.party.slice(0, 3)}
                        </span>
                      )}
                    </button>
                  ) : (
                    <span className="nzb-cell r blank" />
                  )}
                </div>
              ))}
            </div>
            <div className="nzb-final">
              <b>Final Directions</b>
              <ol>
                <li>If you spoil this ballot paper, return it to the officer who issued it and apply for a new ballot paper.</li>
                <li>After voting, fold this ballot paper so that its contents cannot be seen and place it in the ballot box.</li>
                <li>You must not take this ballot paper out of the polling place.</li>
              </ol>
            </div>
          </div>
          <div className="ballot-box nzb-boxwrap" aria-hidden="true">
            <BallotBox kind="nz" cast={cast} className="nzb-box" />
          </div>
        </div>
      </div>
      <div className="ballot-actions">
        <span className={`small ${partyVote || candVote ? '' : 'muted'}`}>
          {partyVote && candVote ? (g.people[candVote]?.party !== partyVote ? 'A split vote: perfectly formal under MMP.' : 'Both votes ticked.') : partyVote || candVote ? 'One vote ticked: you can leave the other blank, but it will not count.' : 'Tick a party and a candidate.'}
        </span>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" onClick={quick} disabled={cast}>
            Quick Vote
          </button>
          <button
            className="btn"
            onClick={() => {
              setPartyVote(null);
              setCandVote(null);
            }}
            disabled={cast || (!partyVote && !candVote)}
          >
            Start Again
          </button>
          <button className="btn primary lg" disabled={(!partyVote && !candVote) || cast} onClick={castVote}>
            {cast ? 'Your Vote Is in the Box' : 'Place In The Ballot Box'}
          </button>
        </div>
      </div>
    </div>
  );
}
