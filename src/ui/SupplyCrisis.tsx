// The supply crisis screen: the countdown to the money running out, who the public blames, the
// blockers' resolve, what every player in the drama said this week, and the player's own moves.
import { useState } from 'react';
import { useStore } from '../store';
import { Avatar } from './Avatar';
import { partyColor } from './common';
import { fullName } from '../engine/people';
import { fmtDate } from '../engine/setup';
import { JUR } from '../engine/jur';
import { withRng } from '../engine/helpers';
import { supplyAction, supplyMoves, supplyRole } from '../engine/supply';
import type { GameState, SupplyEvent } from '../engine/types';

const ICON: Record<SupplyEvent['kind'], string> = { gov: '🏛️', opp: '📣', gg: '👑', cross: '⚖️', treasury: '💰', public: '📊', parliament: '🗳️', you: '⭐' };
const KIND: Record<SupplyEvent['kind'], string> = { gov: 'Government', opp: 'Opposition', gg: 'Government House', cross: 'Crossbench', treasury: 'Treasury', public: 'The Public', parliament: 'Parliament', you: 'You' };
const ROLE: Record<string, string> = { pm: 'You lead the government', opp: 'You lead the opposition', gov: 'You sit with the government', oppMp: 'You sit with the opposition', other: 'You are watching from outside' };

export function SupplyCrisisView() {
  const g = useStore((s) => s.game);
  const act = useStore((s) => s.act);
  const [result, setResult] = useState<string | null>(null);
  const c = g?.supplyCrisis;
  if (!g || !c || g.divisions || g.partyRoom || g.debate || g.annualReport || g.quarterly || g.night) return null;
  if (!c.open)
    return c.stage === 'over' ? null : (
      <button className="sc-chip" onClick={() => act((d) => void (d.supplyCrisis && (d.supplyCrisis.open = true)))}>
        <span className="sc-live">●</span> {c.chamber === 'upper' ? 'Supply Blocked' : 'Budget Defeated'} · {fmtDate(c.deadline, { day: 'numeric', month: 'short' })}
      </button>
    );
  const close = () => {
    setResult(null);
    act((d) => {
      if (d.supplyCrisis) d.supplyCrisis.open = false;
    });
  };
  const moves = supplyMoves(g);
  const role = supplyRole(g);
  const over = c.stage === 'over';
  const total = c.chamber === 'upper' ? 6 : 2;
  const elapsed = Math.min(total, Math.max(0, Math.floor((new Date(g.date).getTime() - new Date(c.start).getTime()) / (7 * 864e5))));
  const left = Math.max(0, total - elapsed);
  const pm = g.people[g.government.pmId];
  const opp = g.people[g.government.oppLeaderId];
  const latest = (k: SupplyEvent['kind']) => c.events.find((e) => e.kind === k);
  const blamePct = 50 + c.blame / 2;
  const byDate = c.events.reduce<Record<string, SupplyEvent[]>>((a, e) => ((a[e.date] = a[e.date] ?? []).push(e), a), {});
  const doMove = (id: string) => {
    const r = act((d) => withRng(d, (rng) => supplyAction(d, rng, id))) as string;
    setResult(r);
  };
  return (
    <div className="scrim popup-scrim">
      <div className="sc" role="dialog" aria-modal="true" aria-labelledby="sc-title">
        <header className={`sc-head ${over ? 'over' : ''}`}>
          <div className="sc-kicker">
            <span className="sc-live">{over ? 'Resolved' : '● Constitutional Crisis'}</span>
            <span>{fmtDate(g.date)}</span>
          </div>
          <h2 id="sc-title">{c.chamber === 'lower' ? 'The Government Has Lost Its Budget' : `Supply Blocked in the ${c.where}`}</h2>
          <p className="sc-sub">
            {c.title} · defeated in the {c.where} on {fmtDate(c.start)}
          </p>
        </header>

        <div className="sc-body">
          {over ? (
            <div className="sc-outcome">
              <span className="sc-oc-ico">{/dismiss/i.test(c.outcome ?? '') ? '👑' : /election|dissolv/i.test(c.outcome ?? '') ? '🗳️' : '✅'}</span>
              <div>
                <b>How it ended</b>
                <p>{c.outcome}</p>
              </div>
            </div>
          ) : (
            <div className="sc-clock">
              <div className="sc-clock-top">
                <b>{c.chamber === 'lower' ? `${left === 0 ? 'Decision due now' : `${left} week${left === 1 ? '' : 's'} to decide`}` : left === 0 ? 'The money has run out' : `Money runs out in ${left} week${left === 1 ? '' : 's'}`}</b>
                <span className="tiny muted">{c.chamber === 'lower' ? `By convention the ${JUR.leader ?? 'Prime Minister'} must act` : `Appropriations end ${fmtDate(c.deadline)}`}</span>
              </div>
              <div className="sc-segs" aria-hidden="true">
                {Array.from({ length: total }, (_, i) => (
                  <i key={i} className={i < elapsed ? 'gone' : i === elapsed ? 'now' : ''} />
                ))}
              </div>
            </div>
          )}

          {c.chamber === 'upper' && (
            <div className="sc-gauges">
              <div className="sc-gauge">
                <span className="sc-glabel">Who The Public Blames</span>
                <div className="sc-blame">
                  <i style={{ width: `${100 - blamePct}%`, background: partyColor(g, g.government.party) }} />
                  <i style={{ width: `${blamePct}%`, background: partyColor(g, g.government.bloc === 'labor' ? 'LIB' : 'ALP') }} />
                </div>
                <div className="sc-glegend tiny">
                  <span>Government {Math.round(100 - blamePct)}%</span>
                  <span>Opposition {Math.round(blamePct)}%</span>
                </div>
              </div>
              <div className="sc-gauge">
                <span className="sc-glabel">The Blockers' Resolve</span>
                <div className="sc-meter">
                  <i style={{ width: `${c.resolve}%` }} className={c.resolve > 60 ? 'hi' : c.resolve > 30 ? 'mid' : 'lo'} />
                </div>
                <div className="sc-glegend tiny">
                  <span>{c.resolve > 60 ? 'Holding firm' : c.resolve > 30 ? 'Wavering' : 'Ready to crack'}</span>
                  <span className="num">{Math.round(c.resolve)}/100</span>
                </div>
              </div>
              <div className="sc-gauge sc-you">
                <span className="sc-glabel">Your Position</span>
                <b>{ROLE[role]}</b>
                <span className="tiny muted">{role === 'pm' ? 'You decide whether to fight, deal or go to the people.' : role === 'opp' ? 'Your party decides whether supply stays blocked.' : 'You can still shape the outcome.'}</span>
              </div>
            </div>
          )}

          <div className="sc-cast">
            <Card g={g} name={pm ? fullName(pm) : JUR.leader} role={JUR.leader ?? 'Prime Minister'} party={g.government.party} personId={pm?.id} line={latest('gov')?.text} />
            <Card g={g} name={opp ? fullName(opp) : 'Leader of the Opposition'} role="Leader of the Opposition" party={opp?.party} personId={opp?.id} line={latest('opp')?.text} />
            <Card g={g} name={`The ${JUR.governor ?? 'Governor-General'}`} role="Government House" icon="👑" line={latest('gg')?.text} />
            <Card g={g} name="The Crossbench" role={c.chamber === 'upper' ? `In the ${c.where}` : 'Independents and minor parties'} icon="⚖️" line={latest('cross')?.text ?? 'Keeping their options open.'} />
          </div>

          <div className="sc-cols">
            <section className="sc-card">
              <h3 className="ar-sec-title">This Week</h3>
              <div className="sc-feed">
                {Object.entries(byDate).map(([date, list]) => (
                  <div key={date} className="sc-day">
                    <div className="sc-date tiny">{fmtDate(date)}</div>
                    {list.map((e, i) => (
                      <div key={i} className={`sc-ev ${e.tone} k-${e.kind}`}>
                        <span className="sc-ev-ico" aria-hidden="true">{ICON[e.kind]}</span>
                        <div>
                          <div className="tiny muted">{KIND[e.kind]} · <b>{e.who}</b></div>
                          <div className="small">{e.text}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </section>
            <section className="sc-card">
              <h3 className="ar-sec-title">Your Move</h3>
              {result && <div className="sc-result small">{result}</div>}
              {over ? (
                <p className="small muted">The crisis is over.</p>
              ) : moves.length === 0 ? (
                <p className="small muted">{c.acted === g.date ? 'You have made your move this week. Advance the week to see how it plays out.' : 'There is nothing you can do but watch.'}</p>
              ) : (
                <div className="sc-moves">
                  {moves.map((m) => {
                    const short = (m.pc ?? 0) > g.player.pc || (m.energy ?? 0) > g.player.energy;
                    return (
                      <button key={m.id} className="sc-move" disabled={short} onClick={() => doMove(m.id)}>
                        <b>{m.label}</b>
                        <span className="tiny">{m.desc}</span>
                        <span className="sc-costs">
                          {m.pc ? <em>{m.pc} PC</em> : null}
                          {m.energy ? <em>{m.energy} energy</em> : null}
                          {m.chance !== undefined ? <em className="ch">{m.chance}% chance</em> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="tiny muted" style={{ marginTop: 8 }}>
                You have {g.player.pc} political capital and {Math.round(g.player.energy)} energy. One move a week.
              </p>
            </section>
          </div>
        </div>
        <footer className="qr2-foot">
          <button className="btn primary lg qr2-continue" onClick={close}>
            {over ? 'Continue' : 'Back To Work'}
          </button>
        </footer>
      </div>
    </div>
  );
}

function Card({ g, name, role, party, personId, icon, line }: { g: GameState; name?: string; role: string; party?: string; personId?: string; icon?: string; line?: string }) {
  const p = personId ? g.people[personId] : undefined;
  return (
    <div className="sc-person" style={{ borderTopColor: party ? partyColor(g, party) : 'var(--muted)' }}>
      <div className="sc-p-top">
        {p ? <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={40} rounded="circle" /> : <span className="sc-p-ico">{icon}</span>}
        <div>
          <b className="small">{name}</b>
          <div className="tiny muted">{role}</div>
        </div>
      </div>
      {line && <p className="tiny sc-quote">{line}</p>}
    </div>
  );
}
