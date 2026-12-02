// Polling day in a Hare-Clark electorate (Tasmania's House of Assembly, the ACT's Legislative
// Assembly): one paper for the whole electorate. Each party's candidates stand in a column under the
// party name, independents and lone candidates in the Ungrouped column, and the names in each column
// are rotated (Robson rotation). Number at least as many boxes as there are members to elect.
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { LogoMark } from '../ui/Logo';
import { partyColor } from '../ui/common';
import { SEAT_BY_ID, SEATS } from '../engine/model';
import { htvOrder } from '../engine/preferential';
import { JUR } from '../engine/jur';
import { fmtDate } from '../engine/setup';
import { addHistory } from '../engine/people';
import { BallotBox } from './MainMenu';
import type { Person } from '../engine/types';

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

interface Col {
  key: string;
  party?: string;
  label: string;
  cands: { person: Person; party: string }[];
}

export function HcBallotScreen() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const me = g.people[g.player.personId];
  const home = me.seatId && SEAT_BY_ID[me.seatId]?.electorate ? me.seatId : SEATS.find((d) => d.electorate)!.id;
  const electorate = SEAT_BY_ID[home].electorate!;
  const places = SEATS.filter((d) => d.electorate === electorate);
  const k = places.length;
  const date = g.night?.date ?? g.electionDate;
  // every party's candidates across the electorate's places, grouped into columns
  const cols = useMemo(() => {
    const byParty: Record<string, Person[]> = {};
    for (const d of places)
      for (const [party, id] of Object.entries(g.seats[d.id].candidates)) {
        const p = g.people[id];
        if (p && !(byParty[party] ?? []).includes(p)) (byParty[party] = byParty[party] ?? []).push(p);
      }
    const grouped: Col[] = [];
    const ungrouped: Col['cands'] = [];
    for (const [party, people] of Object.entries(byParty)) {
      // Robson rotation: the order of names differs from paper to paper
      const order = [...people].sort((a, b) => hash(date + me.id + a.id) - hash(date + me.id + b.id));
      if (party === 'IND' || people.length < 2) ungrouped.push(...order.map((person) => ({ person, party })));
      else grouped.push({ key: party, party, label: g.parties[party]?.name ?? party, cands: order.map((person) => ({ person, party })) });
    }
    // the column draw
    grouped.sort((a, b) => hash(date + electorate + a.key) - hash(date + electorate + b.key));
    if (ungrouped.length) grouped.push({ key: 'UNGROUPED', label: 'Ungrouped', cands: ungrouped });
    return grouped;
  }, [electorate, date]);
  const all = cols.flatMap((c) => c.cands);
  const n = all.length;
  const need = Math.min(n, k);
  const [nums, setNums] = useState<Record<string, number>>({});
  const [cast, setCast] = useState(false);
  const used = new Set(Object.values(nums));
  const count = Object.keys(nums).length;
  const complete = count >= need && Array.from({ length: count }, (_, i) => i + 1).every((x) => used.has(x));
  const click = (id: string) => {
    if (cast) return;
    if (nums[id]) {
      const { [id]: _, ...rest } = nums;
      setNums(rest);
      return;
    }
    for (let i = 1; i <= n; i++)
      if (!used.has(i)) {
        setNums({ ...nums, [id]: i });
        return;
      }
  };
  const typed = (id: string, key: string) => {
    const v = parseInt(key, 10);
    if (cast || !v || v > n) return;
    const rest = Object.fromEntries(Object.entries(nums).filter(([x, y]) => x !== id && y !== v));
    setNums({ ...rest, [id]: v });
  };
  // clicking a party's name numbers its candidates down the column, after any boxes already numbered
  // (clicking it again clears that column)
  const voteColumn = (c: Col) => {
    if (cast) return;
    const ids = c.cands.map((x) => x.person.id);
    if (ids.every((id) => nums[id])) {
      const rest = Object.fromEntries(Object.entries(nums).filter(([id]) => !ids.includes(id)));
      // close up the gaps left behind
      const order = Object.entries(rest).sort((a, b) => a[1] - b[1]);
      setNums(Object.fromEntries(order.map(([id], i) => [id, i + 1])));
      return;
    }
    let next = Math.max(0, ...Object.values(nums)) + 1;
    const out = { ...nums };
    for (const id of ids) if (!out[id] && next <= n) out[id] = next++;
    setNums(out);
  };
  // a how-to-vote: your party's column top to bottom, then the parties closest to it
  const quick = () => {
    if (cast) return;
    const mine = cols.find((c) => c.party === me.party);
    const others = cols.filter((c) => c !== mine && c.party);
    const ranked = htvOrder(me.party, others.map((c) => c.party!), (p) => g.parties[p], g.deals);
    const order = [...(mine?.cands ?? []), ...ranked.flatMap((p) => others.find((c) => c.party === p)?.cands ?? [])];
    const out: Record<string, number> = {};
    order.slice(0, Math.max(need, (mine?.cands.length ?? 0) + 2)).forEach((c, i) => (out[c.person.id] = i + 1));
    setNums(out);
  };
  const castVote = () => {
    setCast(true);
    const first = all.find((c) => nums[c.person.id] === 1);
    setTimeout(() => {
      act((s) => {
        s.flags.voted = date;
        s.flags.myFirstPref = first?.party ?? '';
        addHistory(s.people[s.player.personId], date, `Voted in ${electorate}`);
      });
    }, 2100);
  };
  const house = JUR.id === 'tas' ? 'House of Assembly' : 'Legislative Assembly for the Australian Capital Territory';
  const word = JUR.id === 'tas' ? 'Division' : 'Electorate';
  const words = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  return (
    <div className="ballot-screen">
      <div className="ballot-intro">
        <LogoMark size={64} />
        <div>
          <div className="tiny muted">{fmtDate(date)} · Polling day</div>
          <h1>Cast Your Vote</h1>
          <p className="small">
            You are enrolled in {electorate}, which elects {k} members by Hare-Clark. Number at least {need} boxes from 1 in the order of your choice; you can go on numbering. Each party's candidates are in its own column, and the order of the names is rotated from paper to paper. Click a party's name to number its candidates down the column.
          </p>
        </div>
      </div>
      <div className="ballot-booth nzb-booth">
        <div className={`ballot-wrap ${cast ? 'cast' : ''}`}>
          <div className="hcb-paper nzb-paper" aria-label={`Ballot paper for the ${word} of ${electorate}`}>
            <div className="hcb-top">
              <span>Ballot Paper</span>
              <span>Election of {k} Members</span>
              <span>{house}</span>
            </div>
            <h2 className="hcb-title">
              {'\u2060'}{word} of <b>{electorate.toUpperCase()}</b>
            </h2>
            <div className="hcb-instr">
              Number {words[need - 1] ?? need} boxes from 1 to {need} in the order of your choice
              <small>You may then show as many further preferences as you wish by writing numbers from {need + 1} onwards in other boxes</small>
            </div>
            <div className="hcb-cols" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }}>
              {cols.map((c, ci) => (
                <div key={c.key} className="hcb-col">
                  <div className="hcb-head">
                    <span className="hcb-letter">{c.party ? String.fromCharCode(65 + ci) : '\u00a0'}</span>
                    <button
                      className="hcb-party"
                      style={c.party ? { borderBottomColor: partyColor(g, c.party) } : undefined}
                      onClick={() => voteColumn(c)}
                      disabled={cast}
                      title={`Number ${c.party ? `the ${c.label} candidates` : 'the ungrouped candidates'} in the order shown`}
                    >
                      {c.label.toUpperCase()}
                    </button>
                  </div>
                  {c.cands.map((x) => {
                    const v = nums[x.person.id];
                    return (
                      <div key={x.person.id} className="hcb-cand">
                        <button
                          className={`hcb-box ${v ? 'filled' : ''}`}
                          onClick={() => click(x.person.id)}
                          onKeyDown={(e) => {
                            if (/^[0-9]$/.test(e.key)) typed(x.person.id, e.key);
                            if (e.key === 'Backspace' || e.key === 'Delete') click(x.person.id);
                          }}
                          aria-label={`Preference for ${x.person.first} ${x.person.last}${v ? `: ${v}` : ''}`}
                        >
                          {v ? <span>{v}</span> : null}
                        </button>
                        <span className="hcb-name">
                          <b>{x.person.last.toUpperCase()}</b>
                          <span>
                            {x.person.first}
                            {x.person.isPlayer && <em className="nzb-you">You</em>}
                          </span>
                          {!c.party && <small>{x.party === 'IND' ? 'INDEPENDENT' : g.parties[x.party]?.short.toUpperCase()}</small>}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="hcb-foot">YOUR VOTE WILL NOT COUNT UNLESS YOU NUMBER AT LEAST {need} BOXES</div>
          </div>
          <div className="ballot-box nzb-boxwrap" aria-hidden="true">
            <BallotBox kind="hc" cast={cast} className="nzb-box" />
          </div>
        </div>
      </div>
      <div className="ballot-actions">
        <span className={`small ${complete ? '' : 'muted'}`}>{complete ? `${count} boxes numbered: your vote is formal.` : `${count} of at least ${need} boxes numbered`}</span>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" onClick={quick} disabled={cast} title="Number your party's column, then its allies'">
            Quick Vote
          </button>
          <button className="btn" onClick={() => setNums({})} disabled={cast || !count}>
            Start Again
          </button>
          <button className="btn primary lg" disabled={!complete || cast} onClick={castVote}>
            {cast ? 'Your Vote Is in the Box' : 'Place In The Ballot Box'}
          </button>
        </div>
      </div>
    </div>
  );
}
