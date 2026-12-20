// Polling day abroad, on each nation's own ballot paper.
//
//   Denmark   one long paper, "Folketingsvalget": every party under its letter with its candidates
//             beneath; one cross, by a party's name or by one candidate's.
//   Sweden    no single paper: each party has its own yellow ballot paper (valsedel) in the rack. The
//             voter takes one, may tick one candidate on it, and puts it in the envelope.
//   Norway    the same: a party's paper (stemmeseddel) from the booth, its candidates numbered in the
//             order the party nominated them.
//   Finland   a blank paper with one circle: the voter writes the number of a candidate, read from
//             the board of candidate lists in the booth.
//   Cambodia  one sheet with every registered party's name and emblem and a box to tick; a party
//             the election committee has not registered is not on it.
//   Canada    black paper, a white strip for each candidate in alphabetical order, a circle to mark.
import { useMemo, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { LogoMark } from '../ui/Logo';
import { partyColor } from '../ui/common';
import { inkOn } from '../ui/listMap';
import { SEAT_BY_ID, SEATS } from '../engine/model';
import { JUR } from '../engine/jur';
import { fmtDate } from '../engine/setup';
import { addHistory } from '../engine/people';
import { onBallot } from '../engine/ballot';
import { NATIVE_NAME, type NordicId } from '../data/nordic';
import { DEFAULT_SEAT } from '../data/allSeats';
import { BallotBox } from './MainMenu';
import type { GameState, Person } from '../engine/types';

const native = (g: GameState, p: string) => (JUR.nordic ? NATIVE_NAME[JUR.nordic as NordicId]?.[p] : undefined) ?? g.parties[p]?.name ?? p;
const Cross = () => (
  <svg viewBox="0 0 24 24" className="nb-x" aria-hidden="true">
    <path d="M5 5 L19 19 M19 5 L5 19" />
  </svg>
);
const Tick = () => (
  <svg viewBox="0 0 24 24" className="nb-x" aria-hidden="true">
    <path d="M4 13 L10 19 L21 5" />
  </svg>
);

function Shell({ date, intro, cast, children, status, quick, ready, onCast, castLabel }: { date: string; intro: ReactNode; cast: boolean; children: ReactNode; status: ReactNode; quick: () => void; ready: boolean; onCast: () => void; castLabel: string }) {
  return (
    <div className="ballot-screen">
      <div className="ballot-intro">
        <LogoMark size={64} />
        <div>
          <div className="tiny muted">{fmtDate(date)} · Polling day</div>
          <h1>Cast Your Vote</h1>
          <p className="small">{intro}</p>
        </div>
      </div>
      <div className="ballot-booth nzb-booth">
        <div className={`ballot-wrap ${cast ? 'cast' : ''}`} data-noloc>
          {children}
          <div className="ballot-box nzb-boxwrap" aria-hidden="true">
            <BallotBox kind="hc" cast={cast} className="nzb-box" />
          </div>
        </div>
      </div>
      <div className="ballot-actions">
        <span className={`small ${ready ? '' : 'muted'}`}>{status}</span>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" onClick={quick} disabled={cast} title="Your own party">
            Quick Vote
          </button>
          <button className="btn primary lg" disabled={!ready || cast} onClick={onCast}>
            {cast ? 'Your Vote Is in the Box' : castLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** List PR: Denmark, Sweden, Norway, Finland, Cambodia. */
export function NationBallotScreen() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const me = g.people[g.player.personId];
  const home = me.seatId && SEAT_BY_ID[me.seatId]?.electorate ? me.seatId : SEATS.find((d) => d.electorate)!.id;
  const electorate = SEAT_BY_ID[home].electorate!;
  const places = SEATS.filter((d) => d.electorate === electorate);
  const date = g.night?.date ?? g.electionDate;
  const year = date.slice(0, 4);
  const N = JUR.nordic!;
  const lists = useMemo(() => {
    const by: Record<string, Person[]> = {};
    for (const d of places)
      for (const [party, id] of Object.entries(g.seats[d.id].candidates)) {
        const p = g.people[id];
        if (p && !(by[party] ?? []).includes(p)) (by[party] = by[party] ?? []).push(p);
      }
    return Object.entries(by)
      // Cambodia: only the parties the election committee registered are on the paper
      .filter(([party]) => N !== 'kh' || onBallot(g, party))
      .map(([party, people]) => ({ party, people: people.sort((a, b) => (a.listRank ?? 99) - (b.listRank ?? 99)) }))
      .sort((a, b) => (g.parties[a.party]?.abbr ?? a.party).localeCompare(g.parties[b.party]?.abbr ?? b.party, N === 'dk' ? 'da' : N === 'se' ? 'sv' : N === 'no' ? 'nb' : 'en'));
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
  const pick = (p: string, c: string | null = null) => {
    if (cast) return;
    setParty(p);
    setCand(c);
  };
  // Finland: every candidate has a number, from 2, list by list
  const numbers = useMemo(() => {
    const m: Record<string, number> = {};
    let n = 2;
    for (const l of lists) for (const p of l.people) m[p.id] = n++;
    return m;
  }, [lists]);
  const mine = lists.some((l) => l.party === me.party) ? me.party : lists[0]?.party;
  const myCand = lists.find((l) => l.party === mine)?.people.find((p) => p.id === me.id) ?? lists.find((l) => l.party === mine)?.people[0];
  const quick = () => (N === 'fi' ? pick(mine, myCand?.id ?? null) : N === 'dk' || N === 'se' ? pick(mine, lists.find((l) => l.party === mine)?.people.some((p) => p.id === me.id) ? me.id : null) : pick(mine));
  const ready = N === 'fi' ? !!cand : !!party;
  const who = cand ? g.people[cand] : undefined;
  const status = party
    ? `${g.parties[party]?.short ?? party}${who ? (N === 'fi' ? `: number ${numbers[who.id]}, ${who.first} ${who.last}` : `, with a personal vote for ${who.first} ${who.last}`) : ''}`
    : N === 'fi' ? 'Choose a candidate from the board' : N === 'se' || N === 'no' ? 'Take a party’s ballot paper from the rack' : 'Choose a party';
  const intro =
    N === 'dk' ? `You are enrolled in ${electorate}, which elects ${places.length} members of the Folketing. Put one cross on the paper: by a party’s name, or by one of its candidates (a personal vote, which also counts for the party).`
    : N === 'se' ? `You are enrolled in ${electorate}, which elects ${places.length} members of the Riksdag. There is no single ballot paper: take the paper of the party you want from the rack. You may tick one candidate on it as a personal vote. The paper goes in an envelope, and the envelope in the box.`
    : N === 'no' ? `You are enrolled in ${electorate}, which elects ${places.length} representatives to the Storting. Take the ballot paper of the party you want from the booth, fold it and have it stamped. Its candidates are listed in the order the party nominated them.`
    : N === 'fi' ? `You are enrolled in ${electorate}, which elects ${places.length} members of the Eduskunta. The ballot paper is blank but for a circle: write in it the number of one candidate from the board. Your vote counts for the candidate and for their party’s list.`
    : `You are enrolled in ${electorate}, which elects ${places.length} member${places.length === 1 ? '' : 's'} of the National Assembly. Tick the box of one party. Its list is fixed: candidates are elected in the order the party set. Your finger is dipped in indelible ink when you have voted.`;

  let paper: ReactNode;
  if (N === 'dk') {
    paper = (
      <div className="nb-paper nb-dk nb-fly" aria-label={`Ballot paper for ${electorate}`}>
        <h2>Folketingsvalget {year}</h2>
        <div className="nb-dk-how">
          <span className="nb-dk-eg"><Cross /></span>
          <p>
            <b>Sæt X i rubrikken til venstre for et partinavn eller et kandidatnavn.</b>
            <small>Sæt kun et X på stemmesedlen. · {electorate}</small>
          </p>
        </div>
        <div className="nb-dk-parties">
          {lists.map((l) => (
            <section key={l.party} className={party === l.party ? 'on' : ''}>
              <button className="nb-dk-party" onClick={() => pick(l.party)} disabled={cast}>
                <i className="nb-box">{party === l.party && !cand ? <Cross /> : null}</i>
                <b>{g.parties[l.party]?.abbr ?? l.party}.</b> {native(g, l.party)}
              </button>
              <div className="nb-dk-cands">
                {l.people.map((p) => (
                  <button key={p.id} onClick={() => pick(l.party, cand === p.id ? null : p.id)} disabled={cast}>
                    <i className="nb-box sm">{cand === p.id ? <Cross /> : null}</i>
                    <span>{p.first} {p.last}{p.isPlayer && <em className="nzb-you">You</em>}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    );
  } else if (N === 'se' || N === 'no') {
    const chosen = lists.find((l) => l.party === party);
    paper = (
      <div className={`nb-rackwrap nb-${N}`}>
        <div className="nb-rack" role="listbox" aria-label="Ballot papers in the rack">
          <div className="nb-rack-h">{N === 'se' ? 'Valsedlar · the rack of ballot papers' : 'Stemmesedler · the papers in the booth'}</div>
          {lists.map((l) => (
            <button key={l.party} role="option" aria-selected={party === l.party} className={`nb-slip ${party === l.party ? 'on' : ''}`} onClick={() => pick(l.party)} disabled={cast}>
              <small>{N === 'se' ? 'VAL TILL RIKSDAGEN' : `STORTINGSVALGET ${year}`}</small>
              <span>
                <i style={{ background: partyColor(g, l.party), color: inkOn(partyColor(g, l.party)) }}>{g.parties[l.party]?.abbr ?? l.party}</i>
                {native(g, l.party)}
              </span>
            </button>
          ))}
        </div>
        {chosen ? (
          <div className="nb-paper nb-slip-big nb-fly" aria-label={`The ${g.parties[chosen.party]?.name} ballot paper`}>
            <small className="nb-kicker">{N === 'se' ? 'VAL TILL RIKSDAGEN' : `Valgliste ved stortingsvalget i ${electorate} · ${fmtDate(date, { day: 'numeric', month: 'long', year: 'numeric' })}`}</small>
            <h2>
              <i style={{ background: partyColor(g, chosen.party), color: inkOn(partyColor(g, chosen.party)) }}>{g.parties[chosen.party]?.abbr ?? chosen.party}</i>
              {native(g, chosen.party)}
            </h2>
            <p className="nb-how">
              {N === 'se'
                ? 'Du kan personrösta genom att sätta ett kryss framför den kandidat du helst vill se vald. You may tick one candidate; no more than one.'
                : 'Kandidatene står i den rekkefølgen partiet har nominert dem. The candidates stand in the order the party nominated them.'}
            </p>
            <ol className={`nb-list ${chosen.people.length > 12 ? 'two' : ''}`}>
              {chosen.people.map((p, i) =>
                N === 'se' ? (
                  <li key={p.id}>
                    <button onClick={() => pick(chosen.party, cand === p.id ? null : p.id)} disabled={cast}>
                      <i className="nb-box sm">{cand === p.id ? <Cross /> : null}</i>
                      <span>{p.first} {p.last}{p.isPlayer && <em className="nzb-you">You</em>}</span>
                    </button>
                  </li>
                ) : (
                  <li key={p.id}>
                    <span className="nb-no-row">
                      <b className="num">{i + 1}.</b>
                      <i className="nb-box sm" />
                      <span>{p.first} {p.last}{p.isPlayer && <em className="nzb-you">You</em>}</span>
                    </span>
                  </li>
                ),
              )}
            </ol>
            <small className="nb-foot">{electorate} · {N === 'se' ? 'Valmyndigheten' : 'Brett stemmeseddelen med trykket inn'}</small>
          </div>
        ) : (
          <div className="nb-paper nb-slip-big empty">
            <p>{N === 'se' ? 'Take a ballot paper from the rack.' : 'Take a party’s ballot paper.'}</p>
          </div>
        )}
      </div>
    );
  } else if (N === 'fi') {
    paper = (
      <div className="nb-rackwrap nb-fi">
        <div className="nb-board" aria-label="The board of candidate lists">
          <div className="nb-rack-h">Ehdokaslistojen yhdistelmä · Sammanställning av kandidatlistorna · {electorate}</div>
          <div className="nb-board-cols">
            {lists.map((l) => (
              <section key={l.party}>
                <h4 style={{ borderColor: partyColor(g, l.party) }}>{native(g, l.party)}</h4>
                {l.people.map((p) => (
                  <button key={p.id} className={cand === p.id ? 'on' : ''} onClick={() => pick(l.party, p.id)} disabled={cast}>
                    <b className="num">{numbers[p.id]}</b>
                    <span>{p.last}, {p.first}{p.isPlayer && <em className="nzb-you">You</em>}</span>
                  </button>
                ))}
              </section>
            ))}
          </div>
        </div>
        <div className="nb-paper nb-fi-paper nb-fly" aria-label="The ballot paper">
          <small className="nb-kicker">EDUSKUNTAVAALIT {year} · RIKSDAGSVALET {year}</small>
          <div className="nb-fi-circle">
            <small>Ehdokkaan numero<br />Kandidatens nummer</small>
            <b>{cand ? numbers[cand] : ''}</b>
          </div>
          <small className="nb-foot">Write the candidate’s number in the circle. Nothing else may be written on the paper.</small>
        </div>
      </div>
    );
  } else {
    paper = (
      <div className="nb-paper nb-kh nb-fly" aria-label={`Ballot paper for ${electorate}`}>
        <div className="nb-kh-head">
          <small>Kingdom of Cambodia · National Election Committee</small>
          <b>Ballot Paper · Election of Members of the National Assembly · {year}</b>
          <span>
            {electorate} · Tick one box only, like this <i className="nb-box sm"><Tick /></i>
          </span>
        </div>
        <div className="nb-kh-grid">
          {lists.map((l, i) => {
            const c = partyColor(g, l.party);
            return (
              <button key={l.party} className={party === l.party ? 'on' : ''} onClick={() => pick(l.party)} disabled={cast}>
                <span className="nb-kh-n num">{i + 1}</span>
                <span className="nb-kh-name">
                  <b>{g.parties[l.party]?.name ?? l.party}</b>
                </span>
                <span className="nb-kh-logo" style={{ background: c, color: inkOn(c) }}>{g.parties[l.party]?.abbr ?? l.party}</span>
                <i className="nb-box">{party === l.party ? <Tick /> : null}</i>
              </button>
            );
          })}
        </div>
        {g.regime && g.regime.status !== 'registered' && !lists.some((l) => l.party === g.regime!.party) && (
          <small className="nb-foot">{g.parties[g.regime.party]?.name} is not on the ballot paper: the National Election Committee did not register it.</small>
        )}
      </div>
    );
  }
  return (
    <Shell date={date} intro={intro} cast={cast} status={status} quick={quick} ready={ready} onCast={castVote} castLabel={N === 'se' ? 'Seal The Envelope And Vote' : 'Place In The Ballot Box'}>
      {paper}
    </Shell>
  );
}

/** Canada: one black paper for the riding, a white strip for each candidate, alphabetical by surname. */
export function CaBallotScreen() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const me = g.people[g.player.personId];
  const seatId = me.seatId && g.seats[me.seatId] && !SEAT_BY_ID[me.seatId]?.list ? me.seatId : g.seats[DEFAULT_SEAT[JUR.id]] ? DEFAULT_SEAT[JUR.id] : SEATS[0].id;
  const d = SEAT_BY_ID[seatId];
  const date = g.night?.date ?? g.electionDate;
  const cands = useMemo(
    () =>
      Object.entries(g.seats[seatId].candidates)
        .map(([party, id]) => ({ party, person: g.people[id] }))
        .filter((c) => c.person)
        .sort((a, b) => a.person.last.localeCompare(b.person.last) || a.person.first.localeCompare(b.person.first)),
    [seatId, date],
  );
  const [pickId, setPick] = useState<string | null>(null);
  const [cast, setCast] = useState(false);
  const chosen = cands.find((c) => c.person.id === pickId);
  const castVote = () => {
    setCast(true);
    setTimeout(() => {
      act((s) => {
        s.flags.voted = date;
        s.flags.myFirstPref = chosen?.party ?? '';
        addHistory(s.people[s.player.personId], date, `Voted in the riding of ${d.name}`);
      });
    }, 1900);
  };
  const quick = () => setPick((cands.find((c) => c.person.id === me.id) ?? cands.find((c) => c.party === me.party) ?? cands[0])?.person.id ?? null);
  return (
    <Shell
      date={date}
      cast={cast}
      intro={`You are on the list of electors for ${d.name}. Mark the circle beside the name of one candidate. The candidate with the most votes in the riding is elected.`}
      status={chosen ? `${chosen.person.first} ${chosen.person.last} (${g.parties[chosen.party]?.short ?? chosen.party})` : 'Mark one circle'}
      quick={quick}
      ready={!!chosen}
      onCast={castVote}
      castLabel="Place In The Ballot Box"
    >
      <div className="nb-paper nb-ca nb-fly" aria-label={`Ballot paper for ${d.name}`}>
        {cands.map((c) => (
          <button key={c.person.id} className={pickId === c.person.id ? 'on' : ''} onClick={() => !cast && setPick(pickId === c.person.id ? null : c.person.id)} disabled={cast}>
            <span className="nb-ca-strip">
              <b>{c.person.last}, {c.person.first}{c.person.isPlayer && <em className="nzb-you">You</em>}</b>
              <small>{c.party === 'IND' ? 'Independent · Indépendant(e)' : g.parties[c.party]?.name ?? c.party}</small>
            </span>
            <span className="nb-ca-circle">{pickId === c.person.id ? <Cross /> : null}</span>
          </button>
        ))}
        <small className="nb-ca-foot">{d.name} · {JUR.commission}</small>
      </div>
    </Shell>
  );
}
