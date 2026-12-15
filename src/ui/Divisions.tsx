import { JUR } from '../engine/jur';
// End-of-month divisions: the player casts their votes, then watches each result come in.
import { isLeader, isPM } from '../engine/helpers';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { sfx, autoPrefs } from './sfx';
import { AutoRing } from './AutoRing';
import { hemicyclePoints, partyColor } from './common';
import { fullName } from '../engine/people';
import { SEATS } from '../engine/model';
import { withRng } from '../engine/helpers';
import { areaOf, describeProvision, TIMING } from '../data/policies';
import { beliefsLean, resolveDivisions, STAGES, whipCheck, applyWhipRoom, WHIP_MOVES, whipMoveChance, whipMoveCost, type WhipMove } from '../engine/legislation';
import { Avatar } from './Avatar';
import { heldSeat } from '../engine/model';
import { fmtDate } from '../engine/setup';
import type { Bill, GameState } from '../engine/types';

type V = 'A' | 'N' | 'X';
const VLABEL_AU: Record<V, string> = { A: 'Aye', N: 'No', X: 'Abstain' };
const VLABEL_US: Record<V, string> = { A: 'Yea', N: 'Nay', X: 'Present' };
const VLABEL = new Proxy(VLABEL_AU, { get: (_t, k: string) => (JUR.presidential ? VLABEL_US : VLABEL_AU)[k as V] }) as Record<V, string>;

export function DivisionsOverlay() {
  const g = useStore((s) => s.game);
  if (!g || !g.divisions || g.partyRoom || g.debate) return null;
  if (g.divisions.whipRoom) return <WhipRoomView g={g} />;
  return g.divisions.results ? <Results g={g} /> : <Casting g={g} />;
}

function whipChip(g: GameState, b: Bill) {
  const me = g.people[g.player.personId];
  const w = b.whips?.[me.party];
  return me.party === 'IND' ? 'No whip' : w === 'aye' ? 'Whip Aye' : w === 'no' ? 'Whip No' : 'Free vote';
}
function whipDefault(g: GameState, b: Bill): V {
  const w = b.whips?.[g.people[g.player.personId].party];
  return w === 'no' ? 'N' : w === 'aye' ? 'A' : beliefsLean(g, b) === 'Aye' ? 'A' : 'N';
}
function sponsorChip(g: GameState, b: Bill) {
  const me = g.people[g.player.personId];
  if (b.sponsorId === me.id) return 'Your bill';
  if (b.government) return 'Government bill';
  if (b.party === me.party) return "Your party's bill";
  return `${g.parties[b.party]?.short ?? b.party} private member's bill`;
}

function VoteButtons({ value, onChange }: { value: V; onChange: (v: V) => void }) {
  return (
    <div className="dv-btns" role="radiogroup">
      {(['A', 'N', 'X'] as V[]).map((v) => (
        <button key={v} role="radio" aria-checked={value === v} className={`dv-btn ${v} ${value === v ? 'on' : ''}`} onClick={() => onChange(v)}>
          <span className="dv-icon">{v === 'A' ? '👍' : v === 'N' ? '👎' : '—'}</span>
          <b>{VLABEL[v]}</b>
          <span className="tiny">{v === 'A' ? 'In Favour' : v === 'N' ? 'Against' : 'No Vote'}</span>
        </button>
      ))}
    </div>
  );
}

function Casting({ g }: { g: GameState }) {
  const act = useStore((s) => s.act);
  const bills = g.divisions!.billIds.map((id) => g.bills.find((b) => b.id === id)).filter((b): b is Bill => !!b);
  const [votes, setVotes] = useState<Record<string, V>>(() => {
    const out: Record<string, V> = {};
    for (const b of bills) {
      out[b.id] = whipDefault(g, b);
      for (const a of (b.amendments ?? []).filter((x) => x.status === 'pending')) out[a.id] = a.party === g.people[g.player.personId].party ? 'A' : b.government && b.party === g.people[g.player.personId].party ? 'N' : 'A';
    }
    return out;
  });
  const [open, setOpen] = useState<string | null>(null);
  const n = Object.keys(votes).length;
  const cast = () =>
    act((d) => {
      // the whip's count first: a bill you answer for about to fall to a handful of your own
      const room = whipCheck(d, votes);
      if (room && d.divisions) {
        d.divisions.whipRoom = room;
        return;
      }
      withRng(d, (rng) => resolveDivisions(d, rng, votes));
    });
  // the division bell rings when the House is called to vote
  useEffect(() => {
    sfx('division');
  }, []);
  return (
    <div className="scrim popup-scrim">
      <div className={`dv ${autoPrefs().on ? "with-ring" : ""}`} role="dialog" aria-modal="true" aria-labelledby="dv-title">
        <AutoRing id={`dv-${bills.map((b) => b.id).join('-')}`} onDone={cast} label="Voting with the party" />
        <header className="dv-band">
          <span className="dv-eyebrow">House of Representatives · {fmtDate(g.date)}</span>
          <h2 id="dv-title">Today's Divisions</h2>
          <span className="dv-sub">{bills.length} bill{bills.length === 1 ? '' : 's'} to vote on. {isLeader(g) ? 'You lead the party: however you vote, the party votes with you' + (isPM(g) ? ', and so does the coalition on government business' : '') + '.' : "Your whip's position is selected; change it to cross the floor."}</span>
        </header>
        <div className="dv-list">
          {bills.map((b) => {
            const area = areaOf(b.area);
            return (
              <div key={b.id} className="dv-bill" style={{ borderLeftColor: partyColor(g, b.party) }}>
                <div className="dv-row">
                  <span className="dv-ico">{area?.icon ?? '📘'}</span>
                  <div className="grow">
                    <b>{b.title}</b>
                    <div className="tiny muted">House of Representatives · {fullName(g.people[b.sponsorId])} ({g.parties[b.party]?.short})</div>
                    <div className="dv-chips">
                      <span className="spons">{sponsorChip(g, b)}</span>
                      {b.track === 'fast' && <span>Fast-tracked</span>}
                      {b.track === 'inquiry' && <span>After Inquiry</span>}
                      {(g.player.commitments ?? []).some((c) => c.status === 'open' && c.billId === b.id) && <span className="warn">You promised to vote {(g.player.commitments ?? []).find((c) => c.billId === b.id)!.kind === 'support' ? 'Aye' : 'No'}</span>}
                      <span className={whipChip(g, b).includes('Aye') ? 'pos' : whipChip(g, b).includes('No') ? 'neg' : ''}>{whipChip(g, b)}</span>
                      {(b.rebels ?? []).map((r) => (
                        <span key={r.from} className="warn">⚠️ {r.from} may vote against</span>
                      ))}
                      <span>Beliefs lean {beliefsLean(g, b)}</span>
                      {b.costing && <span>{b.costing.total >= 0 ? `Raises $${b.costing.total}bn` : `Costs $${-b.costing.total}bn`} over 4 yrs</span>}
                    </div>
                    <button className="dv-more" onClick={() => setOpen(open === b.id ? null : b.id)}>{open === b.id ? '▾' : '▸'} Details</button>
                    {open === b.id && <BillDetails b={b} />}
                  </div>
                  <VoteButtons value={votes[b.id]} onChange={(v) => setVotes({ ...votes, [b.id]: v })} />
                </div>
                {(b.amendments ?? [])
                  .filter((a) => a.status === 'pending')
                  .map((a) => {
                    const p = [...(area?.provisions ?? []), ...TIMING].find((x) => x.id === a.provision);
                    return (
                      <div key={a.id} className="dv-amend">
                        <div className="grow">
                          <span className="tiny muted">Amendment moved by {fullName(g.people[a.by])} ({g.parties[a.party]?.short})</span>
                          <div className="small">
                            <b>{p?.label}</b>: {p ? describeProvision(p, a.from) : a.from} → <b>{p ? describeProvision(p, a.to) : a.to}</b>
                          </div>
                        </div>
                        <VoteButtons value={votes[a.id]} onChange={(v) => setVotes({ ...votes, [a.id]: v })} />
                      </div>
                    );
                  })}
              </div>
            );
          })}
        </div>
        <footer className="dv-foot">
          <button className="btn primary lg" style={{ width: '100%' }} onClick={cast} autoFocus>
            Cast {n} Vote{n === 1 ? '' : 's'}
          </button>
        </footer>
      </div>
    </div>
  );
}

export function BillDetails({ b }: { b: Bill }) {
  const area = areaOf(b.area);
  if (!area || !b.provisions) return null;
  return (
    <div className="dv-details">
      <div className="small">{b.purpose}</div>
      <ul className="tiny">
        {[...area.provisions, ...TIMING].map((p) => (
          <li key={p.id}>
            {p.label}: <b>{describeProvision(p, b.provisions![p.id] ?? p.default)}</b>
          </li>
        ))}
      </ul>
      {b.costing && (
        <div className="tiny">
          Forward estimates: {b.costing.years.map((y, i) => `Y${i + 1} ${y >= 0 ? '+' : '−'}$${Math.abs(y).toFixed(1)}bn`).join(' · ')} · budget {b.costing.balancePct >= 0 ? '+' : ''}{b.costing.balancePct}% of GDP at full effect
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- results
function Results({ g }: { g: GameState }) {
  const act = useStore((s) => s.act);
  const res = g.divisions!.results!;
  const [i, setI] = useState(0);
  const [list, setList] = useState(false);
  const close = () => act((d) => (d.divisions = undefined));
  // the chamber applauds a bill that passes
  useEffect(() => {
    const bb = res[i] && g.bills.find((x) => x.id === res[i].billId);
    if (bb?.house?.passed) sfx('passed');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);
  if (!res.length) {
    return (
      <div className="scrim popup-scrim">
        <div className="dv dvr">
          <p className="pad">No divisions were held.</p>
          <footer className="dv-foot"><button className="btn primary lg" onClick={close}>Continue</button></footer>
        </div>
      </div>
    );
  }
  const r = res[i];
  const b = g.bills.find((x) => x.id === r.billId)!;
  const notes = g.divisions!.whipNotes ?? [];
  return (
    <div className="scrim popup-scrim">
      <div className={`dv dvr ${autoPrefs().on ? "with-ring" : ""}`} role="dialog" aria-modal="true">
        {!list && <AutoRing id={`dvr-${i}`} onDone={() => (i < res.length - 1 ? setI(i + 1) : close())} label={i < res.length - 1 ? 'Next division' : 'Continuing'} />}
        {list ? (
          <div className="dv-list">
            <h2 className="dv-head" style={{ padding: 0 }}>All Divisions</h2>
            {res.map((x, k) => {
              const bb = g.bills.find((y) => y.id === x.billId)!;
              return (
                <button key={x.billId} className="dvr-li" onClick={() => { setI(k); setList(false); }}>
                  <b className="grow">{bb.title}</b>
                  <span className={`dvr-stamp sm ${bb.house?.passed ? 'pass' : 'fail'}`}>{bb.stage === 'assent' ? 'Law' : bb.house?.passed ? 'Senate defeat' : 'Defeated'}</span>
                  <span className="num small">{bb.house?.ayes}–{bb.house?.noes}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <>
          {notes.length > 0 && i === 0 && (
            <div className="wr-notes">
              <b className="tiny">Before the vote, the whips' talks</b>
              {notes.map((n, k) => <div key={k} className="tiny">{n}</div>)}
            </div>
          )}
          <BillResult key={b.id} g={g} b={b} r={r} idx={i} total={res.length} onPrev={i > 0 ? () => setI(i - 1) : undefined} onNext={i < res.length - 1 ? () => setI(i + 1) : undefined} />
          </>
        )}
        <footer className="dv-foot dvr-foot">
          <button className="btn lg" onClick={() => setList(!list)}>{list ? 'Back' : 'All Divisions'}</button>
          <button className="btn primary lg" onClick={() => (i < res.length - 1 && !list ? setI(i + 1) : close())}>
            {i < res.length - 1 && !list ? 'Next Division' : 'Continue'}
          </button>
        </footer>
      </div>
    </div>
  );
}

function BillResult({ g, b, r, idx, total, onPrev, onNext }: { g: GameState; b: Bill; r: NonNullable<NonNullable<GameState['divisions']>['results']>[number]; idx: number; total: number; onPrev?: () => void; onNext?: () => void }) {
  const [tab, setTab] = useState<'votes' | 'party'>('votes');
  const h = b.house!;
  const order = useMemo(() => {
    // seats ordered for the chamber: ayes on the left, abstentions in the middle, noes on the right
    const rank = { A: 0, X: 1, N: 2 } as const;
    return SEATS.map((d) => d.id)
      .filter((id) => h.seats?.[id])
      .sort((a, c) => rank[h.seats![a]] - rank[h.seats![c]]);
  }, [b.id]);
  const pts = useMemo(() => hemicyclePoints(order.length, 7, 200, 190, 70, 17).sort((a, c) => c.a - a.a), [order.length]);
  // real-time voting: members' votes come in over a couple of seconds
  const reveal = useMemo(() => order.map((_, k) => k).sort((a, c) => ((a * 7919) % 151) - ((c * 7919) % 151)), [order]);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    setShown(0);
    const t = setInterval(() => setShown((x) => (x >= order.length ? x : Math.min(order.length, x + 6))), 45);
    return () => clearInterval(t);
  }, [b.id]);
  const visible = new Set(reveal.slice(0, shown));
  const live = { A: 0, N: 0, X: 0 };
  for (const k of visible) live[h.seats![order[k]]]++;
  const done = shown >= order.length;
  const mySeat = g.people[g.player.personId].seatId;
  const stages = STAGES.filter((st) => !(JUR.unicameral && st.id === 'senate')).map((st) => ({ ...st, label: st.id === 'senate' ? JUR.upperShort : st.id === 'house' && JUR.unicameral ? 'Third reading' : st.label }));
  const stageIdx = b.stage === 'assent' ? stages.length - 1 : b.stage === 'defeated' && b.house?.passed && !JUR.unicameral ? stages.length - 2 : stages.findIndex((x) => x.id === 'house');
  const law = b.stage === 'assent';
  return (
    <div className="dvr-body">
      {onPrev && <button className="dvr-arrow left" onClick={onPrev} aria-label="Previous division">‹</button>}
      {onNext && <button className="dvr-arrow right" onClick={onNext} aria-label="Next division">›</button>}
      <div className="dvr-top">
        <div className="grow">
          <span className="dv-eyebrow dark">Division {idx + 1} of {total}</span>
          <h2>{b.title}</h2>
          <div className="small muted">
            House of Representatives · {fmtDate(h.date, { day: 'numeric', month: 'short', year: 'numeric' })}
            {r.myVote && (
              <>
                {' '}
                · Your vote <b className={r.myVote === 'A' ? 'pos-t' : r.myVote === 'N' ? 'neg-t' : ''}>{VLABEL[r.myVote]}</b>
              </>
            )}
          </div>
        </div>
        <span className={`dvr-result ${done ? (h.passed ? 'pass' : 'fail') : 'wait'}`}>{done ? (h.passed ? (law ? '✓ Passed: now law' : (JUR.unicameral ? '✓ Passed' : '✓ Passed the House')) : '✕ Defeated') : 'Voting…'}</span>
      </div>
      <div className="dvr-stages">
        {stages.map((st, k) => (
          <div key={st.id} className={`dvr-stage ${k < stageIdx ? 'past' : k === stageIdx ? 'now' : ''} ${k === stageIdx && b.stage === 'defeated' ? 'fail' : ''}`}>
            <span />
            <small>{st.label}</small>
          </div>
        ))}
      </div>
      <div className="dvr-tabs">
        <button className={tab === 'votes' ? 'on' : ''} onClick={() => setTab('votes')}>Vote Results</button>
        <button className={tab === 'party' ? 'on' : ''} onClick={() => setTab('party')}>Party Totals</button>
      </div>
      {tab === 'votes' ? (
        <>
          <div className="dvr-nums">
            <div><b className="num pos-t">{live.A}</b><span>Ayes</span></div>
            <div><b className="num neg-t">{live.N}</b><span>Noes</span></div>
            {h.abstain > 0 && <div><b className="num muted">{live.X}</b><span>Abstain</span></div>}
          </div>
          <div className="dvr-bar">
            <span className="a" style={{ width: `${(live.A / order.length) * 100}%` }} />
            <span className="x" style={{ width: `${(live.X / order.length) * 100}%` }} />
            <span className="n" style={{ width: `${(live.N / order.length) * 100}%`, marginLeft: 'auto' }} />
            <i />
          </div>
          <div className="dvr-legend tiny">
            <span><i className="a" /> Aye (ayes sit left)</span>
            <span><i className="n" /> No (noes sit right)</span>
            <span><i className="me" /> Your seat</span>
          </div>
          <svg viewBox="0 0 400 200" className="dvr-chamber" aria-label={`${h.ayes} ayes, ${h.noes} noes`}>
            {pts.map((p, k) => {
              const id = order[k];
              const v = visible.has(k) ? h.seats![id] : undefined;
              const party = g.seats[id]?.holder;
              return (
                <g key={k}>
                  <circle cx={p.x} cy={p.y} r={5.6} fill={v ? partyColor(g, party) : '#e4e8e6'} opacity={v === 'X' ? 0.35 : 1} />
                  {v && v !== 'X' && <circle cx={p.x} cy={p.y} r={2} fill={v === 'A' ? '#fff' : '#17201c'} />}
                  {id === mySeat && <circle cx={p.x} cy={p.y} r={7.6} fill="none" stroke="#e2b23a" strokeWidth={2.2} />}
                </g>
              );
            })}
          </svg>
        </>
      ) : (
        <table className="data small" style={{ margin: '8px 0' }}>
          <thead><tr><th>Party</th><th className="r">Ayes</th><th className="r">Noes</th><th className="r">Abstain</th><th>Whip</th></tr></thead>
          <tbody>
            {Object.entries(h.byParty).sort((a, c) => c[1].a + c[1].n + c[1].x - (a[1].a + a[1].n + a[1].x)).map(([p, x]) => (
              <tr key={p}>
                <td><span className="dot" style={{ background: partyColor(g, p), width: 8, height: 8 }} /> {g.parties[p]?.short ?? p}</td>
                <td className="r num">{x.a}</td>
                <td className="r num">{x.n}</td>
                <td className="r num">{x.x}</td>
                <td className="tiny">{p === 'IND' ? 'Conscience' : b.whips?.[p] === 'aye' ? 'Aye' : b.whips?.[p] === 'no' ? 'No' : 'Free'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {done && (
        <div className="dvr-after">
          {r.amendments.length > 0 && (
            <div className="dvr-amends">
              <div className="tiny muted">Amendment votes</div>
              {r.amendments.map((a) => (
                <div key={a.id} className="small">
                  {a.passed ? '✅' : '❌'} Amendment {a.passed ? 'agreed to' : 'negatived'} · Ayes {a.ayes}, Noes {a.noes}{a.myVote ? ` · you voted ${VLABEL[a.myVote]}` : ''}
                </div>
              ))}
            </div>
          )}
          {h.passed && b.senate && (
            <div className="small">
              <b>Senate:</b> Ayes {b.senate.ayes}, Noes {b.senate.noes}. {b.senate.passed ? 'Passed.' : 'Defeated in the Senate.'}
            </div>
          )}
          {law && <div className="dvr-assent">🏛️ The Governor-General has given Royal Assent. The law takes effect from {fmtDate(b.startDate!)}.</div>}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the whip's count
/** A bill the player answers for is about to fall to a handful of their own: one last round of talks. */
function WhipRoomView({ g }: { g: GameState }) {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const room = g.divisions!.whipRoom!;
  const [moves, setMoves] = useState<Record<string, WhipMove>>(() => Object.fromEntries(room.cases.flatMap((c) => c.rebels.map((r) => [`${c.billId}|${r.id}`, 'none' as WhipMove]))));
  const spend = room.cases.reduce((a, c) => a + c.rebels.reduce((x, r) => x + whipMoveCost(r, moves[`${c.billId}|${r.id}`] ?? 'none'), 0), 0);
  const over = spend > g.player.pc;
  const proceed = () => {
    const notes = act((d) => withRng(d, (rng) => applyWhipRoom(d, rng, moves))) as string[];
    if (notes?.length) toast(`${notes.length} meeting${notes.length === 1 ? '' : 's'} held before the vote`);
  };
  return (
    <div className="scrim popup-scrim">
      <div className="dv wr" role="dialog" aria-modal="true" aria-labelledby="wr-title">
        <header className="dv-band wr-band">
          <span className="dv-eyebrow">The Whip's Count · {fmtDate(g.date)}</span>
          <h2 id="wr-title">{room.cases.length === 1 ? `The ${g.bills.find((b) => b.id === room.cases[0].billId)?.title} is set to fail` : `${room.cases.length} bills are set to fail`}</h2>
          <span className="dv-sub">A handful of your own side will vote against the party. You have minutes before the bells ring: talk them round, buy them off, or let them vote.</span>
        </header>
        <div className="dv-list">
          {room.cases.map((c) => {
            const b = g.bills.find((x) => x.id === c.billId)!;
            const back = c.rebels.filter((r) => (moves[`${c.billId}|${r.id}`] ?? 'none') !== 'none').length;
            const exp = c.rebels.reduce((a, r) => a + whipMoveChance(g, r, moves[`${c.billId}|${r.id}`] ?? 'none'), 0);
            const tot = c.ayes + c.noes;
            return (
              <section key={c.billId} className="wr-case">
                <div className="wr-case-head">
                  <div>
                    <b>{b.title}</b>
                    <div className="tiny muted">Whip's count: Ayes {c.ayes}, Noes {c.noes}. You need {c.need} of {c.rebels.length} back.</div>
                  </div>
                  <span className={`chip ${exp >= c.need ? 'pos' : 'neg'}`}>{exp >= c.need ? 'Likely to pass' : back ? 'Still short' : 'Will fail'}</span>
                </div>
                <div className="wr-tally" aria-hidden="true">
                  <i className="a" style={{ width: `${(c.ayes / tot) * 100}%` }} />
                  <i className="r" style={{ width: `${(c.rebels.length / tot) * 100}%` }} />
                  <i className="n" style={{ width: `${((c.noes - c.rebels.length) / tot) * 100}%` }} />
                  <em style={{ left: '50%' }} />
                </div>
                <div className="wr-legend tiny"><span className="a">Ayes {c.ayes}</span><span className="r">Your rebels {c.rebels.length}</span><span className="n">Other noes {c.noes - c.rebels.length}</span></div>
                <div className="wr-rebels">
                  {c.rebels.map((r) => {
                    const p = g.people[r.id];
                    const key = `${c.billId}|${r.id}`;
                    const m = moves[key] ?? 'none';
                    const fac = g.parties[p.party]?.factions.find((f) => f.id === p.faction);
                    const margin = p.seatId ? heldSeat(g, p.seatId).margin : undefined;
                    return (
                      <div key={r.id} className="wr-rebel" style={{ borderLeftColor: partyColor(g, p.party) }}>
                        <div className="wr-who">
                          <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={44} rounded="circle" />
                          <div>
                            <b className="small">{fullName(p)}</b>
                            <div className="tiny muted">
                              {p.seatId ? SEATS.find((d) => d.id === p.seatId)?.name : ''}{margin !== undefined ? ` · ${margin.toFixed(1)}%` : ''}{fac ? ` · ${fac.name}` : ''} · {p.warmth >= 0 ? '+' : '−'}{Math.abs(Math.round(p.warmth))} with you
                            </div>
                            <div className="tiny wr-why">“{r.why}”</div>
                          </div>
                        </div>
                        <div className="wr-moves" role="radiogroup">
                          {WHIP_MOVES.map((mv) => {
                            const cost = whipMoveCost(r, mv.id);
                            const ch = Math.round(whipMoveChance(g, r, mv.id) * 100);
                            return (
                              <button key={mv.id} role="radio" aria-checked={m === mv.id} className={`wr-move ${m === mv.id ? 'on' : ''}`} title={mv.desc} onClick={() => setMoves({ ...moves, [key]: mv.id })}>
                                <b>{mv.label}</b>
                                <span className="tiny">{mv.id === 'none' ? 'They vote No' : `${cost ? `${cost} PC · ` : ''}${ch}%`}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
        <footer className="dv-foot wr-foot">
          <span className={`small ${over ? 'neg-t' : ''}`}>Political capital: <b className="num">{spend}</b> of {g.player.pc}{over ? ' — not enough for every offer' : ''}</span>
          <button className="btn primary lg" disabled={over} onClick={proceed} autoFocus>
            Proceed To The Vote
          </button>
        </footer>
      </div>
    </div>
  );
}
