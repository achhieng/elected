// Where will the party stand? A leader picks seats one by one, by state, or everywhere.
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Modal, PartyDot } from './common';
import { SEATS, SEAT_BY_ID, STATE_NAMES, STATES } from '../engine/model';
import { JUR } from '../engine/jur';
import { candidateCost, eligibleSeats, newContestVote, runCandidatesIn } from '../engine/realign';
import { withRng } from '../engine/helpers';
import { money } from '../engine/helpers';
import { donateToParty } from '../engine/party';

export function CandidatePlanner({ onClose }: { onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const me = g.people[g.player.personId];
  const party = me.party;
  const p = g.parties[party];
  const org = g.partyOrg?.[party];
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const eligible = useMemo(() => eligibleSeats(g, party), [g, party]);
  const standing = eligible.filter((d) => g.seats[d.id].candidates[party]);
  const openAll = eligible.filter((d) => !g.seats[d.id].candidates[party]);
  // list PR: one line for each constituency (its first open place stands for the whole list)
  const key = (d: { id: string; electorate?: string }) => (JUR.listPR ? d.electorate ?? d.id : d.id);
  const open = JUR.listPR ? openAll.filter((d, i, a) => a.findIndex((x) => key(x) === key(d)) === i) : openAll;
  // list PR: one list for a constituency, whatever the number of names on it
  const CANDIDATE_COST = candidateCost(g, party);
  const unitOf = (id: string) => (JUR.listPR ? SEAT_BY_ID[id]?.electorate ?? id : id);
  const affordable = org ? Math.floor((Math.max(0, org.funds) + Math.max(0, g.player.money)) / CANDIDATE_COST) : open.length;
  const toggle = (ids: string[], on?: boolean) =>
    setPick((cur) => {
      const n = new Set(cur);
      const turnOn = on ?? ids.some((id) => !n.has(id));
      for (const id of ids) turnOn ? n.add(id) : n.delete(id);
      return n;
    });
  const shown = open.filter((d) => `${d.name} ${d.state}`.toLowerCase().includes(q.trim().toLowerCase()));
  const byState = STATES.map((st) => ({ st, seats: shown.filter((d) => d.state === st).sort((a, b) => newContestVote(g, party, b) - newContestVote(g, party, a)) })).filter((x) => x.seats.length);
  const n = new Set([...pick].map(unitOf)).size;
  const run = () => {
    const ids = JUR.listPR ? openAll.filter((d) => [...pick].some((id) => unitOf(id) === key(d))).map((d) => d.id) : [...pick];
    const out = act((d) => withRng(d, (rng) => runCandidatesIn(d, rng, ids))) as string;
    toast(out);
    setPick(new Set());
  };
  return (
    <Modal
      title={`Candidates For The Election: ${p?.short ?? party}`}
      onClose={onClose}
      size="wide"
      foot={
        <>
          <span className="small muted" style={{ marginRight: 'auto' }}>
            {n} {JUR.listPR ? (n === 1 ? 'constituency' : 'constituencies') : `seat${n === 1 ? '' : 's'}`} chosen · {money(n * CANDIDATE_COST)}
            {n > affordable ? ` · the party and you can afford ${affordable}` : ''}
          </span>
          <button className="btn" onClick={onClose}>
            Done
          </button>
          <button className="btn primary" disabled={!n} onClick={run}>
            {JUR.listPR ? `File Lists In ${n} ${n === 1 ? 'Constituency' : 'Constituencies'}` : `Run Candidates In ${n} Seat${n === 1 ? '' : 's'}`}
          </button>
        </>
      }
    >
      <p className="small" style={{ marginTop: 0 }}>
        {JUR.listPR ? (
          <>
            {p?.short ?? party} has a list in <b>{new Set(standing.map(key)).size}</b> of the <b>{new Set(eligible.map(key)).size}</b> constituencies. A list costs {money(CANDIDATE_COST)} for a whole constituency; head office has {org ? money(org.funds) : 'limited funds'} and your own money covers the rest (enough for {affordable}). A party is on the ballot paper only where it has a list.
          </>
        ) : (
          <>
            {p?.short ?? party} has candidates in <b>{standing.length}</b> of the <b>{eligible.length}</b> seats it can contest
            {party === 'LIB' || party === 'NAT' ? ' under the Coalition Agreement' : ''}. Each new candidate costs {money(CANDIDATE_COST)}{CANDIDATE_COST < 3000 ? ' (with nobody in parliament, candidates are volunteers who pay their own deposits)' : ' of party funds for the deposit and a local campaign'}; head office has {org ? money(org.funds) : 'limited funds'} and your own money covers the rest (enough for {affordable}). Seats are listed by how well the party is likely to poll.
          </>
        )}
      </p>
      {org && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
          <span className="tiny muted">Top up from your own money ({money(g.player.money)}):</span>
          {[15000, 30000, 60000].map((v) => (
            <button key={v} className="btn sm" disabled={g.player.money < v} onClick={() => toast(act((d) => donateToParty(d, v, 'candidates')) as string)}>
              +{money(v)} ({Math.floor(v / CANDIDATE_COST)} {JUR.listPR ? 'lists' : 'seats'})
            </button>
          ))}
        </div>
      )}
      {open.length === 0 ? (
        <div className="notice small">The party already stands in every seat it can contest.</div>
      ) : (
        <>
          <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
            <button className="btn sm primary" onClick={() => toggle(open.map((d) => d.id), true)}>
              Select All ({open.length})
            </button>
            <button className="btn sm" onClick={() => setPick(new Set())}>
              Clear
            </button>
            {STATES.map((st) => {
              const ids = open.filter((d) => d.state === st).map((d) => d.id);
              if (!ids.length) return null;
              const all = ids.every((id) => pick.has(id));
              return (
                <button key={st} className={`btn sm ${all ? 'primary' : ''}`} onClick={() => toggle(ids, !all)} aria-pressed={all}>
                  {st} ({ids.length})
                </button>
              );
            })}
            <input className="input" style={{ maxWidth: 220, marginLeft: 'auto' }} placeholder="Search seats…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search seats" />
          </div>
          <div className="cp-grid">
            {byState.map(({ st, seats }) => (
              <section key={st} className="cp-state">
                <label className="cp-state-head">
                  <input type="checkbox" checked={seats.every((d) => pick.has(d.id))} onChange={(e) => toggle(seats.map((d) => d.id), e.target.checked)} />
                  <b>{STATE_NAMES[st]}</b>
                  <span className="tiny muted">{seats.length} open</span>
                </label>
                {seats.map((d) => (
                  <label key={d.id} className="cp-seat">
                    <input type="checkbox" checked={pick.has(d.id)} onChange={() => toggle([d.id])} />
                    <PartyDot id={g.seats[d.id].holder} size={8} />
                    <span className="grow">{d.name}</span>
                    <span className="tiny muted num">~{newContestVote(g, party, d).toFixed(1)}%</span>
                  </label>
                ))}
              </section>
            ))}
          </div>
        </>
      )}
      {standing.length > 0 && <p className="tiny muted">Already standing: {standing.length} seat{standing.length === 1 ? '' : 's'} across {[...new Set(standing.map((d) => d.state))].join(', ')}.</p>}
      {void SEATS}
    </Modal>
  );
}
