// Hare-Clark results by candidate, in the style of Wikipedia's "Results by electorate" tables:
// each party's ticket with first preferences, share, change, and the order the winners were elected.
import { Fragment } from 'react';
import { useStore } from '../store';
import { partyColor } from './common';
import { hcBallot, type HcBallot } from '../engine/hcBallot';
import { SEATS } from '../engine/model';
import { JUR } from '../engine/jur';
import type { ElectionRecord, GameState } from '../engine/types';

/** The candidate ballot for an electorate at a past election. */
export function recordBallot(g: GameState, e: ElectionRecord, electorate: string): HcBallot | undefined {
  const places = SEATS.filter((d) => d.electorate === electorate);
  const first = e.seats[places[0]?.id];
  if (!first) return undefined;
  const prim: Record<string, number> = {};
  for (const c of first.candidates) prim[c.party] = (prim[c.party] ?? 0) + c.votes;
  const winners = Object.fromEntries(places.map((d) => [d.id, { party: e.seats[d.id]?.winner, personId: e.seats[d.id]?.winnerId }]));
  // each place carries the electorate's whole vote: the electorate's formal vote is one place's times the members
  return hcBallot(g, electorate, prim, winners, first.formal * places.length, e.id);
}

export function HcResultsTable({ g, ballot, prev, title, live }: { g: GameState; ballot: HcBallot; prev?: HcBallot; title?: string; live?: boolean }) {
  const nav = useStore((s) => s.openWiki);
  const parties = [...new Set(ballot.candidates.map((c) => c.party))];
  const partyPct = (b: HcBallot | undefined, p: string) => b?.candidates.filter((c) => c.party === p).reduce((a, c) => a + c.pct, 0);
  const prevOf = (name: string, party: string) => prev?.candidates.find((c) => c.name === name && c.party === party)?.pct;
  return (
    <table className="wtable hc-wtable">
      {title && <caption>{title}</caption>}
      <thead>
        <tr>
          <th colSpan={2}>Party</th>
          <th>Candidate</th>
          <th className="r">Votes</th>
          <th className="r">%</th>
          <th className="r">{live ? 'Quotas' : '±%'}</th>
        </tr>
      </thead>
      <tbody>
        <tr className="hc-quota">
          <td colSpan={3} className="r"><b>Quota</b></td>
          <td className="r num">{ballot.quota.toLocaleString()}</td>
          <td colSpan={2} className="tiny muted">{ballot.k} to elect</td>
        </tr>
        {parties.map((p) => {
          // the elected in the order they were elected, then the rest of the ticket by votes
          const rows = ballot.candidates.filter((c) => c.party === p).sort((a, b) => (a.elected ?? 99) - (b.elected ?? 99) || b.votes - a.votes);
          const pp = partyPct(ballot, p) ?? 0;
          const before = partyPct(prev, p);
          return (
            <Fragment key={p}>
              {rows.map((c, i) => {
                const was = prevOf(c.name, p);
                const delta = was !== undefined ? c.pct - was : prev ? c.pct : undefined;
                return (
                  <tr key={p + i} className={c.elected ? 'hc-el' : ''}>
                    <td className="swatch" style={{ background: partyColor(g, p) }} />
                    <td>{i === 0 ? g.parties[p] ? <button className="wlink" data-page={`party:${p}`} onClick={() => nav(`party:${p}`)}>{p === 'IND' ? 'Independent' : g.parties[p].short}</button> : p : <span className="muted tiny">{p === 'IND' ? 'Independent' : g.parties[p]?.short ?? p}</span>}</td>
                    <td>
                      {c.personId && g.people[c.personId] ? <button className="wlink" data-page={`person:${c.personId}`} onClick={() => nav(`person:${c.personId}`)}>{c.name}</button> : c.name}
                      {c.elected ? <b> (elected {c.elected})</b> : null}
                    </td>
                    <td className="r num">{c.votes.toLocaleString()}</td>
                    <td className="r num">{c.pct.toFixed(1)}</td>
                    <td className="r num">
                      {live ? (
                        <span className="hc-q">
                          <i style={{ width: `${Math.min(100, c.quotas * 100)}%`, background: partyColor(g, p) }} />
                          <em>{c.quotas.toFixed(2)}</em>
                        </span>
                      ) : delta === undefined ? '' : `${delta >= 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)}`}
                    </td>
                  </tr>
                );
              })}
              <tr className="hc-sub">
                <td className="swatch" style={{ background: partyColor(g, p) }} />
                <td colSpan={2} className="tiny muted">{p === 'IND' ? 'Independents' : g.parties[p]?.short ?? p} total · {(pp / (100 / (ballot.k + 1))).toFixed(2)} quotas{before !== undefined ? ` · ${pp - before >= 0 ? '+' : '−'}${Math.abs(pp - before).toFixed(1)}` : ''}</td>
                <td className="r num tiny">{rows.reduce((a, c) => a + c.votes, 0).toLocaleString()}</td>
                <td className="r num tiny">{pp.toFixed(1)}</td>
                <td />
              </tr>
            </Fragment>
          );
        })}
        <tr className="total">
          <td colSpan={3}>Formal votes</td>
          <td className="r num">{ballot.formal.toLocaleString()}</td>
          <td colSpan={2} />
        </tr>
      </tbody>
    </table>
  );
}

/** Every electorate's table for an election, as the "Results by electorate" section. */
export function HcElectionResults({ g, e, prev }: { g: GameState; e: ElectionRecord; prev?: ElectionRecord }) {
  const names = [...new Set(SEATS.map((d) => d.electorate).filter((x): x is string => !!x))];
  return (
    <div data-noloc>
      <h2 className="wh2">Results by {JUR.id === 'tas' ? 'Division' : 'Electorate'}</h2>
      <p className="small">First-preference votes by candidate. A candidate is elected on reaching the quota; surpluses and the votes of excluded candidates are then distributed by the voters' further preferences until every place is filled.</p>
      {names.map((n) => {
        const b = recordBallot(g, e, n);
        if (!b) return null;
        const pb = prev ? recordBallot(g, prev, n) : undefined;
        return (
          <div key={n} className="hc-wsec">
            <h3 className="wh3">{n}</h3>
            <HcResultsTable g={g} ballot={b} prev={pb} title={`${e.label}: ${n}`} />
          </div>
        );
      })}
    </div>
  );
}
