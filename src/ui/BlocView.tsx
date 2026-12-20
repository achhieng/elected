// The blocs and the government, as they stand: for the Nordic parliaments (red and blue blocs, with the
// centre parties between) and New Zealand under MMP. Two views: the blocs (seats in the House and the
// vote in the polls, each bloc against the majority line) and the coalition (the cabinet's parties, the
// parties that support it from outside, and the opposition). Both follow the game week by week.
import { useState } from 'react';
import type { GameState } from '../engine/types';
import { JUR } from '../engine/jur';
import { SEATS, MAJORITY } from '../engine/model';
import { mmpBlocs, nordicCentre, sideName, leadOfSide } from '../engine/mmp';
import { blocOf } from '../data/parties';
import { partyColor } from './common';

const short = (g: GameState, p: string) => (p === 'IND' ? 'Independents' : g.parties[p]?.short ?? p);

export function BlocView({ g }: { g: GameState }) {
  const [view, setView] = useState<'blocs' | 'coalition'>('blocs');
  const seats: Record<string, number> = {};
  for (const d of SEATS) {
    const st = g.seats[d.id];
    if (!st || st.vacant) continue;
    seats[st.holder] = (seats[st.holder] ?? 0) + 1;
  }
  const B = mmpBlocs();
  const centre = JUR.nordic ? nordicCentre() : [];
  const house = SEATS.length;
  const maj = MAJORITY;
  const leads = { left: leadOfSide(g, 'left'), right: leadOfSide(g, 'right') };
  const vote = (p: string) => {
    const b = blocOf(p, g.parties);
    return (g.national.primary as Record<string, number>)[b === 'COAL' ? 'COAL' : b] ?? 0;
  };
  const sides = [
    { id: 'left', name: sideName('left'), parties: B.left.filter((p) => g.parties[p] && !g.parties[p].defunct) },
    { id: 'right', name: sideName('right'), parties: B.right.filter((p) => g.parties[p] && !g.parties[p].defunct) },
  ];
  // the crossbench: every party of neither side, with seats or a vote worth showing
  const cross = [...new Set([...centre, ...Object.keys(g.parties), ...Object.keys(seats)])].filter((p) => p !== 'OTH' && (g.parties[p] ? !g.parties[p].defunct : p === 'IND') && !sides.some((s) => s.parties.includes(p)) && ((seats[p] ?? 0) > 0 || (p !== 'IND' && vote(p) > 0.4)));
  if (cross.length) sides.splice(1, 0, { id: 'centre', name: 'Crossbench', parties: cross });
  for (const sd of sides) sd.parties.sort((a, b) => Number(b === leads[sd.id as 'left' | 'right']) - Number(a === leads[sd.id as 'left' | 'right']) || (seats[b] ?? 0) - (seats[a] ?? 0) || vote(b) - vote(a));
  const mine = g.people[g.player.personId]?.party;
  const gov = g.government;
  const cabinet = [gov.party, ...(gov.partners ?? [])];
  const support = [...new Set((gov.confidence ?? []).map((id) => g.people[id]?.party).filter((p): p is string => !!p && !cabinet.includes(p)))];
  const opposition = Object.keys(seats).filter((p) => !cabinet.includes(p) && !support.includes(p));
  const sum = (ps: string[]) => ps.reduce((a, p) => a + (seats[p] ?? 0), 0);
  const vsum = (ps: string[]) => ps.reduce((a, p) => a + vote(p), 0);
  const bar = (groups: { id: string; label: string; parties: string[]; tag?: string }[], mode: 'seats' | 'vote') => {
    const total = mode === 'seats' ? house : groups.reduce((a, gr) => a + vsum(gr.parties), 0) || 100;
    return (
      <div className="bv-bar" role="img" aria-label={mode === 'seats' ? 'Seats by bloc' : 'Vote by bloc'}>
        {groups.flatMap((gr) =>
          gr.parties
            .filter((p) => (mode === 'seats' ? seats[p] ?? 0 : vote(p)) > 0)
            .map((p) => {
              const v = mode === 'seats' ? seats[p] ?? 0 : vote(p);
              return (
                <i key={gr.id + p} style={{ width: `${(v / total) * 100}%`, background: partyColor(g, p) }} title={`${short(g, p)}: ${mode === 'seats' ? `${v} seats` : `${v.toFixed(1)}%`}`}>
                  {v / total > 0.045 && <span>{mode === 'seats' ? v : v.toFixed(0)}</span>}
                </i>
              );
            }),
        )}
        {mode === 'seats' && <b className="bv-maj" style={{ left: `${(maj / house) * 100}%` }} title={`${maj} for a majority`} />}
      </div>
    );
  };
  return (
    <section className="bloc-view">
      <div className="bv-head">
        <b>{view === 'blocs' ? 'The Blocs' : 'The Government'}</b>
        <div className="segctl sm">
          <button className={view === 'blocs' ? 'on' : ''} onClick={() => setView('blocs')}>Blocs</button>
          <button className={view === 'coalition' ? 'on' : ''} onClick={() => setView('coalition')} data-noloc>Government</button>
        </div>
      </div>
      {view === 'blocs' ? (
        <>
          <div className="bv-label tiny muted">Seats in the {JUR.house} · {maj} for a majority</div>
          {bar(sides.map((s) => ({ id: s.id, label: s.name, parties: s.parties })), 'seats')}
          <div className="bv-label tiny muted">Vote in the polls</div>
          {bar(sides.map((s) => ({ id: s.id, label: s.name, parties: s.parties })), 'vote')}
          <div className="bv-cols">
            {sides.map((s) => (
              <div key={s.id} className="bv-col">
                <div className="bv-colhead">
                  <b>{s.name}</b>
                  <span className="num">{sum(s.parties)} seats · {vsum(s.parties).toFixed(1)}%</span>
                </div>
                {s.parties.filter((p) => (seats[p] ?? 0) > 0 || vote(p) > 0.4).map((p) => (
                  <div key={p} className="bv-row small">
                    <i style={{ background: partyColor(g, p) }} />
                    <span className="grow">{p === mine ? <b>{short(g, p)}</b> : short(g, p)}{p === leads[s.id as 'left' | 'right'] ? <em className="bv-lead"> leads</em> : null}{cabinet.includes(p) ? ' ★' : support.includes(p) ? ' ◦' : ''}</span>
                    <span className="num">{seats[p] ?? 0}</span>
                    <span className="num muted">{vote(p).toFixed(1)}%</span>
                  </div>
                ))}
                <div className={`bv-verdict tiny ${sum(s.parties) >= maj ? 'ok' : ''}`}>{s.id === 'centre' ? 'Of Neither Side: Each Decides In Talks' : sum(s.parties) >= maj ? 'A Majority On Its Own' : `${maj - sum(s.parties)} Short Of A Majority`}</div>
              </div>
            ))}
          </div>
          <div className="tiny muted">★ in cabinet · ◦ supports the government from outside. The largest party of a bloc leads it, and its leader is the bloc’s candidate for Prime Minister. A party leader can join a bloc, leave for the crossbench or found a new one from the Party tab; other parties move after elections.</div>
        </>
      ) : (
        <>
          <div className="bv-label tiny muted">{gov.type === 'majority' ? 'Majority' : 'Minority'} government · {sum(cabinet)} cabinet seats, {sum(support)} more in support · {maj} for a majority</div>
          {bar([
            { id: 'cab', label: 'Cabinet', parties: cabinet },
            { id: 'sup', label: 'Support', parties: support },
            { id: 'opp', label: 'Opposition', parties: opposition },
          ], 'seats')}
          <div className="bv-cols">
            {[
              { id: 'cab', name: 'In cabinet', parties: cabinet },
              { id: 'sup', name: 'Confidence and budgets', parties: support },
              { id: 'opp', name: 'Opposition', parties: opposition.sort((a, b) => (seats[b] ?? 0) - (seats[a] ?? 0)) },
            ].map((c) => (
              <div key={c.id} className="bv-col">
                <div className="bv-colhead">
                  <b>{c.name}</b>
                  <span className="num">{sum(c.parties)}</span>
                </div>
                {c.parties.filter((p) => (seats[p] ?? 0) > 0).map((p) => (
                  <div key={p} className="bv-row small">
                    <i style={{ background: partyColor(g, p) }} />
                    <span className="grow">{short(g, p)}{p === gov.party ? ' (leads)' : ''}</span>
                    <span className="num">{seats[p] ?? 0}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className={`bv-verdict small ${sum(cabinet) + sum(support) >= maj ? 'ok' : ''}`}>
            {sum(cabinet) + sum(support) >= maj ? `With its support parties the government commands ${sum(cabinet) + sum(support)} of ${house} seats.` : `Even with its support parties the government has ${sum(cabinet) + sum(support)} of ${house}: it survives because no majority votes it out, and wins each vote case by case.`}
          </div>
        </>
      )}
    </section>
  );
}
