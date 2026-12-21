import { PreselSeatCard } from './Primaries';
import { SeatVoterTypes } from './VoterTypes';
import { seatPartyVote } from '../engine/seatPartyVote';
// Seat profile in the left panel: member, last result, history, candidates,
// campaigning, projected primary / 2CP / 2PP, and demographics.
import { JUR } from '../engine/jur';
import { hcOutlook } from '../engine/hcOutlook';
import { HcQuotaBars, HcMyChance, HcTickets, ListNote } from './HcPanel';
import { pollAverage } from '../engine/polls';
import type { ElectionRecord } from '../engine/types';
import { useState } from 'react';
import { PrefList } from './PrefList';
import { useStore } from '../store';
import { partyColor } from './common';
import { Avatar } from './Avatar';
import { ActionCard } from './ActionCard';
import { abbr } from './SeatCard';
import { useProjection } from './MapArea';
import { ACTIONS } from '../engine/actions';
import { SEATS, SEAT_BY_ID, STATE_NAMES, heldMargin } from '../engine/model';
import { fullName } from '../engine/people';
import { fmtDate } from '../engine/setup';
import type { GameState } from '../engine/types';

const CLS: Record<string, string> = { inner: 'Inner metropolitan', outer: 'Outer metropolitan', provincial: 'Provincial', rural: 'Rural' };

function Delta({ v, d = 1 }: { v?: number; d?: number }) {
  if (v === undefined || Math.abs(v) < 0.05) return <span className="sd-delta flat">–</span>;
  return (
    <span className={`sd-delta ${v > 0 ? 'up' : 'down'}`}>
      {v > 0 ? '▲' : '▼'} {Math.abs(v).toFixed(d)}
    </span>
  );
}

export function SeatDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const g = useStore((s) => s.game)!;
  const openWiki = useStore((s) => s.openWiki);
  const selectSeat = useStore((s) => s.selectSeat);
  const proj = useProjection(g);
  const [prefs, setPrefs] = useState(false);
  const d = SEAT_BY_ID[id];
  const seat = g.seats[id];
  const me = g.people[g.player.personId];
  const member = g.people[seat.memberId];
  const o = proj[id];
  const records = g.elections.filter((e) => e.seats[id]);
  const last = records[records.length - 1]?.seats[id];
  const lastRec = records[records.length - 1];
  const name = (party: string, pid?: string) => (pid && g.people[pid] ? fullName(g.people[pid]) : party === 'OTH' ? 'Others' : g.parties[party]?.short ?? party);
  const prevPrim = Object.fromEntries((last?.candidates ?? []).map((c) => [c.party, c.pct]));
  const prim = Object.entries(o.prim)
    .filter(([, v]) => v > 0.05)
    .sort((a, b) => b[1] - a[1]);
  const lastTcpPct = (party: string) => last?.tcp.find((t) => t.party === party)?.pct;
  const hold = o.winner === seat.holder;
  const majorityVotes = last ? Math.round(last.tcp[0].votes - last.tcp[1].votes) : 0;
  // history series: each election in this seat, then today's projection
  const top = prim.slice(0, 5).map(([p]) => p);
  const labels = [...records.map((r) => (r.kind === 'by-election' ? `${new Date(r.date).getFullYear()} ${JUR.presidential ? 'special' : 'by'}` : String(new Date(r.date).getFullYear()))), 'Now'];
  const series = top.map((p) => ({
    name: abbr(g, p),
    color: partyColor(g, p),
    values: [...records.map((r) => r.seats[id].candidates.find((c) => c.party === p)?.pct ?? 0), o.prim[p] ?? 0],
  }));
  // a multi-member electorate (Hare-Clark, STV): quotas and tickets, not a two-candidate count
  const hc = !!JUR.hareClark && !!d.electorate ? hcOutlook(g, id, proj) : undefined;
  const fpp = !hc && (JUR.mmp || JUR.fptp);
  const ground = ACTIONS.find((a) => a.id === 'barnstorm')!;
  const ads = ACTIONS.find((a) => a.id === 'advertising')!;
  const poll = ACTIONS.find((a) => a.id === 'seatPoll')!;
  const tppNow = o.tppAlp;
  const tppPrev = last?.tppAlp;
  return (
    <div className="sd">
      <div className="sd-crumbs tiny">
        <span>Australia</span> › <span>{STATE_NAMES[d.state]}</span> › <span>{d.region}</span> › <b>{d.name}</b>
      </div>
      <div className="sd-card sd-head">
        <button className="btn sm" onClick={onBack} aria-label="Back to the seat list">
          ‹ Back
        </button>
        <div className="grow">
          <div className="sd-name">{d.name}</div>
          <div className="tiny muted">
            {JUR.listPR ? `${SEATS.filter((x) => x.electorate === d.electorate).length} members · ${JUR.house}` : `${d.region} · ${STATE_NAMES[d.state]} · House of Representatives`}
          </div>
        </div>
        <button className="btn sm" onClick={() => openWiki(`seat:${id}`)}>
          Statistics ›
        </button>
      </div>

      <PreselSeatCard id={id} />
      {d.electorate && SEATS.filter((x) => x.electorate === d.electorate).length > 1 ? (
        // a multi-member electorate: every member it elected, each linked to their Pollypedia page
        <div className="sd-card">
          <div className="sd-title">Current Members · {d.electorate} ({SEATS.filter((x) => x.electorate === d.electorate).length})</div>
          <div className="sd-mps">
            {SEATS.filter((x) => x.electorate === d.electorate)
              .map((x) => ({ x, st: g.seats[x.id] }))
              .sort((a, b) => {
                const n = (p: string) => SEATS.filter((y) => y.electorate === d.electorate && g.seats[y.id].holder === p).length;
                return n(b.st.holder) - n(a.st.holder) || a.st.holder.localeCompare(b.st.holder) || (a.st.vacant ? 1 : 0) - (b.st.vacant ? 1 : 0);
              })
              .map(({ x, st }) => {
                const m = g.people[st.memberId];
                const c = partyColor(g, st.holder);
                if (st.vacant || !m)
                  return (
                    <div key={x.id} className="sd-mprow vacant small">
                      <span className="grow"><b>Vacant</b> <span className="tiny muted">(last held by {g.parties[st.holder]?.short ?? st.holder})</span></span>
                    </div>
                  );
                return (
                  <button key={x.id} className={`sd-mprow ${x.id === id ? 'on' : ''}`} onClick={() => (JUR.listPR && x.id !== id ? selectSeat(x.id) : openWiki(`person:${m.id}`))} title={JUR.listPR ? (x.id === id ? 'Open their profile' : 'Select this member') : undefined}>
                    <Avatar spec={m.avatar} party={c} size={36} rounded="circle" ring={c} />
                    <span className="grow">
                      <b>{fullName(m)}</b>
                      {m.isPlayer && <span className="you-chip">You</span>}
                      <span className="tiny muted" style={{ display: 'block' }}>
                        {g.parties[st.holder]?.name ?? st.holder}
                        {JUR.listPR && m.listRank ? ` · #${Math.round(m.listRank)} on the list` : ''}
                        {m.office ? ` · ${m.office}` : ''}
                        {st.retiring ? ' · retiring' : ''}
                      </span>
                    </span>
                  </button>
                );
              })}
          </div>
        </div>
      ) : (
      <div className="sd-card">
        <div className="sd-title">Current Member</div>
        {seat.vacant ? (
          <div className="sd-vacant small">
            <b>Vacant</b>
            {(() => {
              const b = (g.byElections ?? []).find((x) => x.seatId === id);
              return b ? ` · by-election on ${fmtDate(b.pollDate)}` : ' · to be filled at the general election';
            })()}
            {member && <div className="tiny muted">Previously held by {fullName(member)} ({g.parties[seat.holder]?.short})</div>}
          </div>
        ) : member ? (
          <button className="sd-mp" onClick={() => openWiki(`person:${member.id}`)}>
            <Avatar spec={member.avatar} party={partyColor(g, seat.holder)} size={44} rounded="circle" ring={partyColor(g, seat.holder)} />
            <span className="grow">
              <b>{fullName(member)}</b>
              {member.isPlayer && <span className="you-chip">You</span>}
              <span className="tiny muted" style={{ display: 'block' }}>
                MP • {g.parties[seat.holder]?.name ?? seat.holder}
              </span>
            </span>
          </button>
        ) : (
          <div className="small muted">Vacant</div>
        )}
      </div>
      )}

      {last && (
        <div className="sd-card">
          <div className="sd-title">Last Election {lastRec ? `(${lastRec.kind === 'by-election' ? 'by-election ' : ''}${new Date(lastRec.date).getFullYear()})` : ''}</div>
          {hc ? (
            <>
              <div className="tiny muted" style={{ marginBottom: 6 }}>Turnout: {last.turnout.toFixed(1)}% · {d.electorate}, {hc.k} members</div>
              <div className="sd-sub">{JUR.listPR ? "Party vote (seats' worth)" : 'Party vote (quotas)'}</div>
              <HcQuotaBars g={g} o={{ ...hc, prim: Object.fromEntries(last.candidates.map((c) => [c.party, c.pct])), seats: lastSeats(lastRec, d.electorate!) }} />
              <div className="sd-sub">Elected</div>
              {Object.values(lastRec.seats)
                .filter((r) => SEAT_BY_ID[r.seatId]?.electorate === d.electorate && r.winnerId)
                .map((r) => (
                  <div key={r.seatId} className="sd-row" style={{ cursor: 'pointer' }} onClick={() => r.winnerId && openWiki(`person:${r.winnerId}`)}>
                    <span className="dot" style={{ background: partyColor(g, r.winner) }} />
                    <b className="grow sd-cand sd-link">{name(r.winner, r.winnerId)}</b>
                    <span className="tiny muted">{g.parties[r.winner]?.short ?? r.winner}</span>
                  </div>
                ))}
            </>
          ) : (
          <>
          <div className="tiny muted" style={{ marginBottom: 6 }}>
            Turnout: {last.turnout.toFixed(1)}% · Margin: {(heldMargin(last, seat.holder) ?? last.tcp[0].pct - 50).toFixed(1)}% ({majorityVotes.toLocaleString()} votes)
          </div>
          <div className="sd-sub">{JUR.mmp ? '\u2060Electorate vote' : 'Primary vote'}</div>
          {last.candidates.map((c) => (
            <div key={c.party} className="sd-row">
              <span className="dot" style={{ background: partyColor(g, c.party) }} />
              <b className="grow sd-cand">
                {name(c.party, c.personId)}
                {!!c.personId && c.personId === seat.memberId && <span className="sd-mp" data-noloc>{JUR.presidential ? 'INC' : 'MP'}</span>}
              </b>
              <span className="tiny muted num sd-votes">{c.votes?.toLocaleString()}</span>
              <span className="num small sd-pct">{c.pct.toFixed(1)}%</span>
            </div>
          ))}
          {JUR.mmp && lastRec && lastRec.kind !== 'by-election' && (
            <>
              <div className="sd-sub">{'\u2060Party vote'}</div>
              {Object.entries(seatPartyVote(id, lastRec.primary as Record<string, number>, !!lastRec.real))
                .filter(([, v]) => v >= 1)
                .sort((a, b) => b[1] - a[1])
                .map(([party, v]) => (
                  <div key={'pv' + party} className="sd-row">
                    <span className="dot" style={{ background: partyColor(g, party) }} />
                    <b className="grow sd-cand">{g.parties[party]?.short ?? party}</b>
                    <span className="tiny muted num sd-votes">{Math.round((v / 100) * last.formal).toLocaleString()}</span>
                    <span className="num small sd-pct">{v.toFixed(1)}%</span>
                  </div>
                ))}
            </>
          )}
          {!fpp && <div className="sd-sub">Two-candidate preferred</div>}
          {!fpp && last.tcp.map((c) => (
            <div key={c.party} className="sd-row">
              <span className="dot" style={{ background: partyColor(g, c.party) }} />
              <b className="grow sd-cand">{name(c.party, c.personId)}</b>
              <span className="tiny muted num sd-votes">{c.votes?.toLocaleString()}</span>
              <span className="num small sd-pct">{c.pct.toFixed(1)}%</span>
            </div>
          ))}
          {!fpp && last.tcp.length >= 2 && (
            <div className="sd-tcp-bar">
              <i style={{ width: `${last.tcp[0].pct}%`, background: partyColor(g, last.tcp[0].party) }} />
              <i style={{ width: `${last.tcp[1].pct}%`, background: partyColor(g, last.tcp[1].party) }} />
            </div>
          )}
          </>
          )}
        </div>
      )}

      <div className="sd-card">
        <div className="sd-title">Vote Share History</div>
        <ShareChart series={series} labels={labels} />
        <div className="sd-legend2">
          {series.map((s) => (
            <span key={s.name}>
              <i style={{ background: s.color }} />
              <span className="nm">{s.name}</span>
              <b className="num">{s.values[s.values.length - 1].toFixed(1)}%</b>
            </span>
          ))}
        </div>
        <div className="tiny muted">"Now" is today's projection from the poll average.</div>
      </div>

      {hc ? (
        <div className="sd-card">
          <div className="sd-title">{hc.electorate}: {JUR.listPR ? 'The Party Lists' : 'The Tickets'}</div>
          {JUR.listPR && <ListNote g={g} />}
          <HcMyChance g={g} o={hc} />
          <HcTickets g={g} o={hc} />
        </div>
      ) : (
      <div className="sd-card">
        <div className="row between">
          <div className="sd-title">Declared Candidates</div>
          <span className="tiny muted">Poll</span>
        </div>
        {Object.entries(seat.candidates)
          .sort((a, b) => (o.prim[b[0]] ?? 0) - (o.prim[a[0]] ?? 0))
          .map(([party, pid]) => {
            const p = g.people[pid];
            if (!p) return null;
            return (
              <button key={party} className="sd-candrow" onClick={() => openWiki(`person:${p.id}`)}>
                <Avatar spec={p.avatar} party={partyColor(g, party)} size={36} rounded="circle" ring={partyColor(g, party)} />
                <span className="grow">
                  <b>{fullName(p)}</b>
                  {p.isPlayer && <span className="you-chip">You</span>}
                  <span className="tiny muted" style={{ display: 'block' }}>
                    {g.parties[party]?.short ?? party} · {seat.memberId === p.id ? 'Incumbent' : 'Selected'}
                  </span>
                </span>
                <b className="num">{Math.round(o.prim[party] ?? 0)}%</b>
              </button>
            );
          })}
      </div>
      )}

      <div className="sd-card">
        <div className="sd-title">Campaign Here</div>
        <div className="asec-list">
          <ActionCard g={g} a={ground} title={`Campaign In ${d.name}`} desc="Visit this electorate and campaign on the ground." preset={{ seats: [id] }} />
          <ActionCard g={g} a={ads} title={`Advertise In ${d.name}`} desc="Run local TV, radio and digital ads here." preset={{ seats: [id], amount: 10000 }} />
          <ActionCard g={g} a={poll} title={`Poll ${d.name}`} desc="Commission a 600-person seat poll." preset={{ seat: id }} />
        </div>
      </div>

      {hc ? (
        <div className="sd-card">
          <div className="sd-title">Opinion Polling: {hc.electorate}</div>
          <div className="sd-predict" style={{ background: partyColor(g, Object.entries(hc.seats).sort((a, b) => b[1] - a[1] || (hc.prim[b[0]] ?? 0) - (hc.prim[a[0]] ?? 0))[0]?.[0] ?? o.winner) }}>
            Projected {Object.entries(hc.seats).sort((a, b) => b[1] - a[1] || (hc.prim[b[0]] ?? 0) - (hc.prim[a[0]] ?? 0)).map(([p, n]) => `${abbr(g, p)} ${n}`).join(' · ')}
          </div>
          <div className="sd-sub">Party vote (projected)</div>
          <HcQuotaBars g={g} o={hc} prev={Object.fromEntries((last?.candidates ?? []).map((c) => [c.party, c.pct]))} />
        </div>
      ) : (
      <div className="sd-card">
        <div className="sd-title">Opinion Polling</div>
        <div className="sd-predict" style={{ background: partyColor(g, o.winner) }}>
          Predicted {abbr(g, o.winner)} {hold ? 'Hold' : 'Gain'}
          {!hold && <span> from {abbr(g, seat.holder)}</span>}
        </div>
        <div className="sd-sub">Primary vote (projected)</div>
        {prim.slice(0, 7).map(([p, v]) => (
          <div key={p} className="sd-row">
            <span className="dot" style={{ background: partyColor(g, p) }} />
            <b className="grow sd-cand">{p === 'OTH' ? 'Others' : p === 'IND' ? 'Independent' : g.parties[p]?.short ?? p}</b>
            <Delta v={prevPrim[p] !== undefined ? v - prevPrim[p] : undefined} />
            <span className="num small sd-pct">{v.toFixed(1)}%</span>
          </div>
        ))}
        {fpp && (
          <>
            <div className="small" style={{ margin: '6px 0' }}>
              {abbr(g, o.winner)} leads by {((prim[0]?.[1] ?? 0) - (prim[1]?.[1] ?? 0)).toFixed(1)} points: most votes wins the electorate.
            </div>
            {JUR.mmp && (
              <>
                <div className="sd-sub">{'\u2060Party vote (projected)'}</div>
                {Object.entries(seatPartyVote(id, pollAverage(g).primary as Record<string, number>, false, g))
                  .filter(([, v]) => v >= 1)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 7)
                  .map(([p, v]) => (
                    <div key={'pv' + p} className="sd-row">
                      <span className="dot" style={{ background: partyColor(g, p) }} />
                      <b className="grow sd-cand">{g.parties[p]?.short ?? p}</b>
                      <span className="num small sd-pct">{v.toFixed(1)}%</span>
                    </div>
                  ))}
              </>
            )}
          </>
        )}
        {!fpp && <>
        <div className="sd-sub">After preferences (2CP)</div>
        {o.tcp.map((t) => {
          const prevT = lastTcpPct(t.party);
          return (
            <div key={t.party} className="sd-row">
              <span className="dot" style={{ background: partyColor(g, t.party) }} />
              <b className="grow sd-cand">{name(t.party, seat.candidates[t.party])}</b>
              <Delta v={prevT !== undefined ? t.pct - prevT : undefined} />
              <span className="num small sd-pct">{t.pct.toFixed(1)}%</span>
            </div>
          );
        })}
        <div className="sd-tcp-bar">
          <i style={{ width: `${o.tcp[0].pct}%`, background: partyColor(g, o.tcp[0].party) }} />
          <i style={{ width: `${o.tcp[1].pct}%`, background: partyColor(g, o.tcp[1].party) }} />
        </div>
        {o.rounds.length > 1 && (
          <button className="btn sm" style={{ marginTop: 8, width: '100%' }} onClick={() => setPrefs((x) => !x)} aria-expanded={prefs}>
            {prefs ? 'Hide Preference Count' : `Show Preference Count (${o.rounds.length - 1} exclusion${o.rounds.length === 2 ? '' : 's'})`}
          </button>
        )}
        {prefs && (
          <div className="sd-pc">
            <PrefList g={g} rounds={o.rounds} tcp={o.tcp} formal={Math.round(d.enrolment * 0.9)} estimated caption="Projected from current polling: each round the lowest candidate is excluded and their votes flow on using real 2025 preference flows." />
          </div>
        )}
        <div className="sd-sub">Two-party preferred (Labor v Coalition)</div>
        <div className="sd-row">
          <span className="dot" style={{ background: partyColor(g, 'ALP') }} />
          <b className="grow sd-cand">Labor</b>
          <Delta v={tppPrev !== undefined ? tppNow - tppPrev : undefined} />
          <span className="num small sd-pct">{tppNow.toFixed(1)}%</span>
        </div>
        <div className="sd-row">
          <span className="dot" style={{ background: partyColor(g, 'LIB') }} />
          <b className="grow sd-cand">Coalition</b>
          <Delta v={tppPrev !== undefined ? tppPrev - tppNow : undefined} />
          <span className="num small sd-pct">{(100 - tppNow).toFixed(1)}%</span>
        </div>
        </>}
        <div className="tiny muted" style={{ marginTop: 4 }}>Changes are against the last election in this seat.</div>
      </div>
      )}

      {!d.list && d.demo && <SeatVoterTypes g={g} seatId={d.id} />}

      <div className="sd-card">
        <div className="sd-title">Demographics</div>
        <Kv k="Enrolled voters" v={d.enrolment.toLocaleString()} />
        <Kv k="Classification" v={CLS[d.cls]} />
        <Kv k="Median age" v={String(d.demo.medianAge)} />
        <Kv k="Renting" v={`${d.demo.renters}%`} />
        <Kv k="Born overseas" v={`${d.demo.bornOverseas}%`} />
        <Kv k="University degree" v={`${d.demo.degree}%`} />
        <Kv k="Income (national = 100)" v={String(d.demo.income)} />
        <Kv k="Mining jobs" v={`${d.demo.mining}%`} />
        <Kv k="Agriculture jobs" v={`${d.demo.agriculture}%`} />
        {seat.retiring && <Kv k="Sitting member" v="Retiring" />}
        <div className="tiny muted" style={{ marginTop: 4 }}>Demographics are illustrative estimates derived from the AEC seat classification, not Census data.</div>
      </div>
    </div>
  );
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <div className="row between small kv">
      <span>{k}</span>
      <b className="num">{v}</b>
    </div>
  );
}

export type { GameState };

/** Vote share by election: straight lines between dots, one per party. */
function ShareChart({ series, labels }: { series: { name: string; color: string; values: number[] }[]; labels: string[] }) {
  const W = 260;
  const H = 160;
  const pad = { l: 44, r: 14, t: 10, b: 26 };
  const n = Math.max(2, labels.length);
  const top = Math.max(10, Math.ceil(Math.max(...series.flatMap((s) => s.values)) / 10) * 10);
  const x = (i: number) => (labels.length === 1 ? (pad.l + W - pad.r) / 2 : pad.l + (i / (n - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / top) * (H - pad.t - pad.b);
  const ticks = Array.from({ length: top / 10 + 1 }, (_, i) => i * 10).filter((v, _, a) => a.length <= 6 || v % 20 === 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Vote share at each election" className="sd-share">
      {ticks.map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="sd-share-grid" />
          <text x={pad.l - 6} y={y(v) + 3} textAnchor="end" className="sd-share-ax">
            {v.toFixed(1)}%
          </text>
        </g>
      ))}
      {labels.map((l, i) => (
        <g key={i}>
          <line x1={x(i)} x2={x(i)} y1={pad.t} y2={H - pad.b} className="sd-share-grid v" />
          <text x={x(i)} y={H - 8} textAnchor="middle" className="sd-share-ax">
            {l}
          </text>
        </g>
      ))}
      {series.map((s) => (
        <g key={s.name}>
          <polyline points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" />
          {s.values.map((v, i) => (
            <circle key={i} cx={x(i)} cy={y(v)} r={4} fill={i === s.values.length - 1 && labels[i] === 'Now' ? '#fff' : s.color} stroke={s.color} strokeWidth={1.6}>
              <title>{`${s.name}, ${labels[i]}: ${v.toFixed(1)}%`}</title>
            </circle>
          ))}
        </g>
      ))}
    </svg>
  );
}

/** The seats each party won in a multi-member electorate at an election. */
function lastSeats(e: ElectionRecord, electorate: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of Object.values(e.seats)) if (SEAT_BY_ID[r.seatId]?.electorate === electorate) out[r.winner] = (out[r.winner] ?? 0) + 1;
  return out;
}
