import { sittingDue } from '../engine/formation';
import { GramPoster } from './GramPoster';
import { PartyText } from './PartyText';
import { JUR_SHORT, JUR_TINT, type Jur } from './jurs';
import { useStore } from '../store';
import { Avatar } from './Avatar';
import { Glyph, IconOf } from './Glyph';
import { partyColor, leftRightOrder } from './common';
import type { PollBrief } from '../engine/brief';
import { othersSplit } from '../engine/minorSplit';
import { resolveChallenge } from '../engine/events';
import { PreselTable } from './PreselTable';
import { fullName } from '../engine/people';
import { fmtDate } from '../engine/setup';
import type { GameState, Message } from '../engine/types';
import type { Impact } from '../engine/breaking';
import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { SEAT_BY_ID, heldSeat } from '../engine/model';
import { JUR } from '../engine/jur';
import { sfx, autoPrefs } from './sfx';
import { AutoRing } from './AutoRing';
import { FocusDoneCard, FxArrows, PolFocusCard } from './FocusWindow';
import { upgradeFocus } from '../engine/nation';
import { KIND_LABEL, KIND_ICON, NATION_EVENTS } from '../engine/nationEvents';
import type { Payoff } from '../engine/decisions';

/** The oldest decision or major event still waiting for the player. */
export function pendingPopup(g: GameState | null): Message | undefined {
  if (!g || (g.phase !== 'term' && g.phase !== 'campaign') || sittingDue(g) || g.partyRoom || g.debate || g.quarterly || g.divisions || g.annualReport || g.conference || g.supplyCrisis?.open) return undefined;
  for (let i = g.inbox.length - 1; i >= 0; i--) {
    const m = g.inbox[i];
    if (m.kind === 'challenge' && m.choices && !m.resolved) return m;
    if (m.popup && !m.acked && !(m.choices && m.resolved)) return m;
  }
  return undefined;
}

type PrimaryNotice = { year: number; night: string; elections: { jur: string; date: string; night: string }[]; seat?: { name: string; rivals: number }; sitting: boolean; risk: number; proteges: { id: string; name: string; in?: string }[]; candidate: boolean };
const JUR_LABEL2: Record<string, string> = { federal: 'Federal', nsw: 'NSW', vic: 'Victoria', qld: 'Queensland', wa: 'WA', sa: 'SA', tas: 'Tasmania', act: 'ACT', nt: 'NT', nz: 'New Zealand' };

/** Nominations open: the elections due, the key dates, your seat and your protégés, at a glance. */
function PrimaryNoticeCard({ n }: { n: PrimaryNotice }) {
  const close = new Date(Date.parse(n.night) - 7 * 864e5).toISOString().slice(0, 10);
  const seat = n.seat ? (n.seat.rivals ? { t: `${n.seat.name}: ${n.seat.rivals} challenger${n.seat.rivals > 1 ? 's' : ''}`, c: 'bad' } : { t: `${n.seat.name}: unopposed`, c: 'good' }) : n.sitting ? (n.risk > 0.25 ? { t: 'Challenge likely', c: 'bad' } : { t: 'Seat looks safe', c: 'good' }) : { t: 'Not yet a candidate', c: 'warn' };
  return (
    <div className="pnc" data-noloc>
      <div className="pnc-elections">
        {n.elections.map((e) => (
          <span key={e.jur} className="pnc-el" style={{ background: JUR_TINT[e.jur as Jur] ?? '#333' }}>
            <b>{JUR_LABEL2[e.jur] ?? e.jur}</b>
            <small>Election {fmtDate(e.date, { day: 'numeric', month: 'short', year: 'numeric' })}</small>
          </span>
        ))}
      </div>
      <div className="pnc-dates">
        <span><Glyph name="calendar" size={14} /> <small>Nominations close</small> <b>{fmtDate(close, { day: 'numeric', month: 'short' })}</b></span>
        <span className="pnc-arrow">→</span>
        <span><Glyph name="vote" size={14} /> <small>Pre-selection night</small> <b>{fmtDate(n.night, { weekday: 'short', day: 'numeric', month: 'short' })}</b></span>
      </div>
      <div className="pnc-row">
        <span className="pnc-k">You</span>
        <span className={`pnc-chip ${seat.c}`}>{seat.t}</span>
      </div>
      <div className="pnc-row">
        <span className="pnc-k">Protégés</span>
        {n.proteges.length ? n.proteges.map((p) => <span key={p.id} className={`pnc-chip ${p.in ? 'good' : 'warn'}`}>{p.name}{p.in ? ` · ${p.in}` : ' · no seat'}</span>) : <span className="pnc-chip off">None yet</span>}
      </div>
    </div>
  );
}

/** The last call before nominations close: open seats, protégés still without a seat. */
function FinalCallCard({ f }: { f: { open: string[]; out: string[]; running: boolean; night: string } }) {
  return (
    <div className="pnc" data-noloc>
      <div className="pnc-row">
        <span className="pnc-k">You</span>
        <span className={`pnc-chip ${f.running ? 'good' : 'warn'}`}>{f.running ? 'Nominated' : 'Not nominated'}</span>
      </div>
      <div className="pnc-row">
        <span className="pnc-k">Open Seats</span>
        {f.open.length ? f.open.slice(0, 10).map((x) => <span key={x} className="pnc-chip open">{x}</span>) : <span className="pnc-chip off">None held by your party</span>}
      </div>
      {f.out.length > 0 && (
        <div className="pnc-row">
          <span className="pnc-k">No Seat Yet</span>
          {f.out.map((x) => <span key={x} className="pnc-chip bad">{x}</span>)}
        </div>
      )}
    </div>
  );
}

export type BudgetCardData = { fy: string; sponsor: string; balance: number; balancePct: number; gdp: string; revenue: number; taxDelta: number; spending: number; spendDelta: number; debtNow?: number; debtNext: number; lines: { label: string; icon: string; amt: number; tax: boolean }[]; gov: boolean };

/** Budget Night at a glance: the bottom line, revenue and spending, debt, and the biggest changes. */
function BudgetCard({ b }: { g: GameState; b: BudgetCardData }) {
  const sgn = (v: number) => (v >= 0 ? '+' : '−');
  const bn = (v: number, dp = 1) => `$${Math.abs(v).toFixed(dp)}bn`;
  const tone = (good: boolean) => (good ? 'good' : 'bad');
  return (
    <div className="bnc" data-noloc>
      <div className="bnc-hero">
        <span className={`bnc-big ${b.balance >= 0 ? 'good' : 'bad'}`}>
          <Glyph name={b.balance >= 0 ? 'up' : 'down'} size={18} />
          {bn(b.balance)} <small>{b.balance >= 0 ? 'surplus' : 'deficit'}</small>
        </span>
        <span className="bnc-sub">{sgn(b.balancePct)}{Math.abs(b.balancePct).toFixed(1)}% of {b.gdp} · {b.fy}</span>
      </div>
      <div className="bnc-grid">
        <div className="bnc-cell"><Glyph name="coin" size={15} /><span>Revenue</span><b className="num">${b.revenue.toFixed(0)}bn</b><em className={tone(b.taxDelta >= 0)}>{b.taxDelta >= 0 ? '▲' : '▼'} {bn(b.taxDelta)}</em></div>
        <div className="bnc-cell"><Glyph name="bank" size={15} /><span>Spending</span><b className="num">${b.spending.toFixed(0)}bn</b><em className={tone(b.spendDelta <= 0)}>{b.spendDelta >= 0 ? '▲' : '▼'} {bn(b.spendDelta)}</em></div>
        <div className="bnc-cell"><Glyph name="debt" size={15} /><span>Debt Next Year</span><b className="num">{b.debtNext.toFixed(1)}%</b>{b.debtNow !== undefined ? <em className={tone(b.debtNext <= b.debtNow)}>{b.debtNext <= b.debtNow ? '▼' : '▲'} {Math.abs(b.debtNext - b.debtNow).toFixed(1)} pts</em> : <em />}</div>
      </div>
      {b.lines.length > 0 && (
        <div className="bnc-lines">
          <div className="bnc-k">Key Changes</div>
          {b.lines.map((l, i) => {
            const good = l.tax ? l.amt < 0 : l.amt > 0;
            return (
              <div key={i} className="bnc-line">
                <span className="bnc-ico"><IconOf icon={l.icon} size={13} /></span>
                <span className="grow">{l.label}</span>
                <span className="tiny muted">{l.tax ? (l.amt >= 0 ? 'tax rise' : 'tax relief') : l.amt >= 0 ? 'more spending' : 'cut'}</span>
                <b className={`num ${good ? 'good' : 'bad'}`}>{l.amt >= 0 ? '▲' : '▼'} {bn(l.amt)}</b>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DecisionPopup() {
  const g = useStore((s) => s.game);
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const openModal = useStore((s) => s.openModal);
  const m = pendingPopup(g);
  const [peek, setPeek] = useState(false);
  const [peekAt, setPeekAt] = useState<DOMRect | null>(null);
  const mid = m?.id;
  const isDecision = !!m && m.kind === 'challenge' && !!m.choices;
  // a new popup starts with its effects panel closed (an open one from the last popup used to sit over
  // the new popup's buttons and swallow the click)
  useEffect(() => {
    setPeek(false);
    setPeekAt(null);
  }, [mid]);
  // each pop-out announces itself, softly, with a sound that says what kind it is
  useEffect(() => {
    if (!m) return;
    const pf = m.data?.polFocus as { done?: boolean } | undefined;
    sfx(m.data?.focusDone ? 'fanfare' : pf ? (pf.done ? 'achieve' : 'bell') : isDecision ? 'prompt' : 'notify');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mid]);
  // Enter acknowledges anything that is not a decision
  useEffect(() => {
    if (!mid || isDecision) return;
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      e.preventDefault();
      setPeek(false);
      act((d) => {
        const x = d.inbox.find((y) => y.id === mid);
        if (x) {
          x.acked = true;
          x.read = true;
        }
      });
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [mid, isDecision, act]);
  if (!g || !m) return null;
  const fd = m.data?.focusDone as { id: string; party: string; jur: string; n: number } | undefined;
  if (fd) {
    const ok = () =>
      act((d) => {
        const x = d.inbox.find((y) => y.id === m.id);
        if (x) {
          x.acked = true;
          x.read = true;
        }
      });
    return <FocusDoneCard g={g} d={fd} onOk={ok} onDetails={() => { ok(); openModal({ kind: 'focusTree', focus: fd.id }); }} />;
  }
  const pf = m.data?.polFocus as { id: string; level: number; ready?: boolean; done?: boolean } | undefined;
  if (pf) {
    const ok = () =>
      act((d) => {
        const x = d.inbox.find((y) => y.id === m.id);
        if (x) x.acked = x.read = true;
      });
    return (
      <PolFocusCard
        g={g}
        d={pf}
        onOk={ok}
        onDetails={() => { ok(); openModal({ kind: 'focusTree', tab: 'personal' }); }}
        onLevel={() => act((d) => { const r = upgradeFocus(d, pf.id); const x = d.inbox.find((y) => y.id === m.id); if (x) x.acked = x.read = true; return r; })}
      />
    );
  }
  const ne = m.data?.neId ? { kind: m.data.neKind as keyof typeof KIND_LABEL, fx: m.data.neFx as Record<string, Payoff>, vote: m.data.neVote as Record<string, number>, pc: m.data.nePc as Record<string, number>, choice: m.data.neChoice as string | undefined, label: m.data.neLabel as string | undefined } : undefined;
  const neParts = (id: string) => [
    ...(ne?.pc?.[id] ? [{ text: `Political capital −${ne.pc[id]}`, good: false }] : []),
    ...(ne?.vote?.[id] ? [{ text: `Governing party primary vote ${ne.vote[id] > 0 ? '+' : '−'}${Math.abs(ne.vote[id])} points`, good: ne.vote[id] > 0 }] : []),
  ];
  const breaking = !!m.data?.breaking;
  const called = m.data?.called as { jur: string; snap?: boolean; date?: string; text: string } | undefined;
  const impacts = (m.data?.impacts as Impact[] | undefined) ?? [];
  const fallout = ((m.data?.impactCard as { rows?: { label: string; value: number; unit: string; party?: string }[] } | undefined)?.rows ?? []);
  const tagJur = (m.data?.jur as string | undefined) ?? ((m.data?.leadership || breaking) && /leader|spill|stalking|challenge|coup/i.test(m.title + ' ' + m.body) ? (g.settings.jurisdiction ?? 'federal') : undefined);
  const sender = g.people[m.from];
  const decision = m.kind === 'challenge' && !!m.choices;
  const waiting = g.inbox.filter((x) => (x.kind === 'challenge' && x.choices && !x.resolved) || (x.popup && !x.acked && !(x.choices && x.resolved))).length;
  const ack = () => {
    setPeek(false);
    return act((d) => {
      const x = d.inbox.find((y) => y.id === m.id);
      if (x) {
        x.acked = true;
        x.read = true;
      }
    });
  };
  return (
    <div className="scrim popup-scrim">
      <div className={`popup ${autoPrefs().on ? "with-ring" : ""} ${m.data?.brief ? "has-brief" : ""} ${decision ? "decision" : "event"} ${breaking ? "breaking" : ""} ${called ? `called called-${called.jur}` : ''}`} role="alertdialog" aria-modal="true" aria-labelledby="popup-title">
        <AutoRing
          id={m.id}
          hold={decision && !autoChoice(g, m)}
          label={decision ? 'Choosing with the party' : 'Acknowledging'}
          onDone={() => {
            if (!decision) return void ack();
            const c = autoChoice(g, m)!;
            const r = act((d) => {
              const out = resolveChallenge(d, m.id, c);
              const x = d.inbox.find((y) => y.id === m.id);
              if (x) x.read = true;
              return out;
            }) as string;
            if (r) toast(r);
          }}
        />
        {called && (
          <div className="called-banner" data-noloc>
            <div className="called-kicker">
              <span>{called.jur === 'federal' ? 'Federal' : JUR_SHORT[called.jur as Jur]} · {called.snap ? 'Snap election' : 'Election called'}</span>
              <span>{fmtDate(m.date)}{waiting > 1 ? ` · ${waiting - 1} more waiting` : ''}</span>
            </div>
            <div className="called-text">{called.text}</div>
          </div>
        )}
        <div className="popup-kicker">
          <span className="row" style={{ gap: 8, alignItems: 'center' }}>
            {ne && <span className={`ne-tag ne-${ne.kind}`}><Glyph name={KIND_ICON[ne.kind]} size={12} /> {KIND_LABEL[ne.kind]}</span>}
            {decision ? 'Decision Required' : ne ? 'Government Responds' : m.data?.brief ? 'Polls Brief' : breaking ? '● Breaking News' : called ? 'Election Called' : 'Major Event'}
            {tagJur && !called && (
              <span className="jur-tag" data-noloc style={{ background: JUR_TINT[tagJur as Jur] ?? 'var(--accent)' }}>
                {tagJur === 'federal' ? 'Federal' : JUR_SHORT[tagJur as Jur]}
              </span>
            )}
          </span>
          <span className="tiny">{fmtDate(m.date)}{waiting > 1 ? ` · ${waiting - 1} more waiting` : ''}</span>
        </div>
        <div className="popup-body">
          <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
            {sender && <Avatar spec={sender.avatar} party={partyColor(g, sender.party)} size={56} rounded="circle" />}
            <div className="grow">
              <h2 id="popup-title">{called?.date ? `Polling Day: ${fmtDate(called.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}` : <PartyText g={g} text={m.title} />}</h2>
              {!m.data?.brief && <div className="tiny muted">{sender ? `${fullName(sender)}${sender.office ? `, ${sender.office}` : ''}` : m.from}</div>}
            </div>
          </div>
          {m.body.split('\n').map((para, k) => (
            <p key={k}><PartyText g={g} text={para} /></p>
          ))}
          {ne && ne.choice && !decision && (
            <div className="ne-resp">
              <div className="ne-resp-h">The response: <b>{ne.label}</b></div>
              <FxArrows p={ne.fx[ne.choice]} parts={neParts(ne.choice)} compact />
            </div>
          )}
          {Array.isArray(m.data?.mpCards) && <MpCards g={g} ids={m.data!.mpCards as string[]} />}
          {!!m.data?.brief && <BriefView g={g} b={m.data.brief as PollBrief} />}
          {Array.isArray(m.data?.byResults) && (m.data!.byResults as string[]).map((id) => <ByResultCard key={id} g={g} id={id} />)}
          {typeof m.data?.countback === 'string' && <CountbackCard g={g} id={m.data!.countback as string} />}
          {decision && impacts.length > 0 && (
            <div className="impact-inline">
              <div className="tiny muted">Poll impact</div>
              {impacts.map((x, k) => (
                <div key={k} className="impact-row">
                  <span className="impact-dot" style={{ background: x.party ? partyColor(g, x.party) : 'var(--muted)' }} />
                  <span className="grow">{x.label}</span>
                  <b className="num" style={{ color: x.value < 0 ? 'var(--bad)' : 'var(--good)' }}>{x.value > 0 ? '+' : x.value < 0 ? '−' : ''}{Math.abs(x.value).toFixed(1)}</b>
                </div>
              ))}
            </div>
          )}
          {(() => {
            const r = m.data?.otherResult as { seats: { party: string; name: string; color: string; n: number }[]; total: number } | undefined;
            if (!r) return null;
            return (
              <div className="or-seats" data-noloc>
                <div className="or-bar">
                  {r.seats.map((x) => (
                    <i key={x.party} style={{ width: `${(x.n / r.total) * 100}%`, background: x.color }} title={`${x.name} ${x.n}`} />
                  ))}
                  <span className="or-maj" style={{ left: '50%' }} />
                </div>
                <div className="or-keys">
                  {r.seats.map((x) => (
                    <span key={x.party} className="small">
                      <i style={{ background: x.color }} /> {x.name} <b className="num">{x.n}</b>
                    </span>
                  ))}
                </div>
              </div>
            );
          })()}
          {typeof m.data?.gramPost === 'string' && (() => {
            const post = g.gram?.posts.find((x) => x.id === m.data!.gramPost);
            return post ? (
              <div className="pg-pop">
                <GramPoster g={g} post={post} size={220} />
                <button className="btn sm" onClick={() => { ack(); openModal({ kind: 'gram', post: post.id }); }}>Open in Pollygram</button>
              </div>
            ) : null;
          })()}
          {!!m.data?.budget && <BudgetCard g={g} b={m.data.budget as BudgetCardData} />}
          {typeof m.data?.primarySeason === 'string' && m.eventId !== 'primaryBallot' && (
            <button className="btn sm" onClick={() => { ack(); openModal({ kind: 'primaries', season: m.data!.primarySeason as string, view: 'web' }); }}>See The Results</button>
          )}
          {!!m.data?.primaryNotice && <PrimaryNoticeCard n={m.data.primaryNotice as PrimaryNotice} />}
          {!!m.data?.primaryFinal && <FinalCallCard f={m.data.primaryFinal as { open: string[]; out: string[]; running: boolean; night: string }} />}
          {(!!m.data?.primaryNotice || !!m.data?.primaryFinal) && (
            <div className="pnc-acts">
              <button className="btn sm" onClick={() => { ack(); openModal({ kind: 'proteges' }); }}><Glyph name="people" size={13} /> Protégés</button>
              <button className="btn sm" onClick={() => { ack(); openModal(null); useStore.getState().setPreselMap(true); }}><Glyph name="vote" size={13} /> Pre-Selections Map</button>
            </div>
          )}
          {!!m.data?.primaryOpen && <button className="btn sm" onClick={() => { ack(); openModal(null); useStore.getState().setPreselMap(true); }}>Open The Pre-Selections Map</button>}
          {typeof m.data?.preselId === 'string' && g.preselResults?.find((r) => r.id === m.data!.preselId) && <PreselTable g={g} r={g.preselResults.find((r) => r.id === m.data!.preselId)!} />}
        </div>
        <div className="popup-actions">
          {decision ? (
            m.choices!.map((c) => (
              <button
                key={c.id}
                className="btn answer"
                onClick={() => {
                  const r = act((d) => {
                    const out = resolveChallenge(d, m.id, c.id);
                    const x = d.inbox.find((y) => y.id === m.id);
                    if (x) x.read = true;
                    return out;
                  }) as string;
                  if (r) toast(r);
                  if (m.eventId === 'primaryBallot' && c.id === 'vote') openModal({ kind: 'primaryBallot' });
                  if (m.eventId === 'formTeam' && c.id === 'pick') openModal({ kind: 'reshuffle' });
                  if (m.eventId === 'usUpNext' && c.id.startsWith('move:')) openModal({ kind: 'careerMove', target: c.id.slice(5) as 'us' | 'usst' });
                }}
              >
                <span className="grow" style={{ textAlign: 'left' }}>
                  {c.label}
                  {autoPrefs().on && autoChoice(g, m) === c.id && <span className="auto-tag" title="Chosen automatically when the ring runs out">Auto</span>}
                  {ne ? <FxArrows p={ne.fx[c.id]} parts={neParts(c.id)} compact /> : c.hint && <span className="tiny muted" style={{ display: 'block', fontWeight: 400 }}>{c.hint}</span>}
                </span>
              </button>
            ))
          ) : breaking || impacts.length > 0 || fallout.length > 0 ? (
            <div className="breaking-actions">
              {peek && (impacts.length > 0 || fallout.length > 0) && <FxPanel g={g} fallout={fallout} impacts={impacts} anchor={peekAt} />}
              <button className="btn lg" onClick={ack}>Close</button>
              <button
                className="btn primary lg"
                autoFocus={false}
                onClick={ack}
                onMouseEnter={(e) => {
                  setPeekAt(e.currentTarget.getBoundingClientRect());
                  setPeek(true);
                }}
                onMouseLeave={() => setPeek(false)}
                onFocus={(e) => {
                  setPeekAt(e.currentTarget.getBoundingClientRect());
                  setPeek(true);
                }}
                onBlur={() => setPeek(false)}
              >
                Acknowledge <kbd className="kbd-enter">↵</kbd>
              </button>
              {(impacts.length > 0 || fallout.length > 0) && <div className="fx-hint">Hover Acknowledge to see what it does</div>}
            </div>          ) : (
            <button className="btn primary lg" onClick={ack} autoFocus>
              Acknowledge <kbd className="kbd-enter">↵</kbd>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** A silver fern: a curving frond of leaflets, largest at the base. */
export function SilverFern({ className }: { className?: string }) {
  const leaves: { x: number; y: number; a: number; len: number }[] = [];
  const N = 15;
  // the stem curves from the bottom left up and over to the right
  const at = (t: number) => ({ x: 14 + 70 * t + 18 * Math.sin(t * Math.PI * 0.9), y: 112 - 104 * t + 10 * t * t });
  for (let i = 0; i < N; i++) {
    const t = 0.06 + (i / N) * 0.9;
    const p = at(t);
    const q = at(t + 0.01);
    const dir = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
    const len = 26 * (1 - t * 0.78);
    leaves.push({ x: p.x, y: p.y, a: dir - 58, len }, { x: p.x, y: p.y, a: dir + 58, len });
  }
  const stem = Array.from({ length: 21 }, (_, i) => at(i / 20)).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden>
      <defs>
        <linearGradient id="fern-silver" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#9aa3a8" />
          <stop offset="0.5" stopColor="#f2f4f5" />
          <stop offset="1" stopColor="#c3c9cc" />
        </linearGradient>
      </defs>
      {leaves.map((l, i) => (
        <ellipse key={i} cx={l.x} cy={l.y} rx={l.len / 2} ry={Math.max(1.4, l.len / 7)} fill="url(#fern-silver)" transform={`rotate(${l.a} ${l.x} ${l.y}) translate(${l.len / 2} 0)`} />
      ))}
      <path d={stem} fill="none" stroke="url(#fern-silver)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/** The members a decision is about: party, seat and margin, faction, and how they feel about you. */
/** The polls brief, in the Elected Times' election-page style: the House if the election were held
 *  today, the vote (both votes in New Zealand), and the seats in play. */
function BriefView({ g, b }: { g: GameState; b: PollBrief }) {
  const [all, setAll] = useState(false);
  const nm = (k: string) => (k === 'OTH' ? 'Others' : k === 'IND' ? 'Independents' : k === 'COAL' ? (JUR.mmp || JUR.noTpp ? g.parties.LIB?.short ?? 'National' : 'Coalition') : g.parties[k]?.short ?? k);
  const pc = (k: string) => (k === 'OTH' ? '#a3a3a3' : partyColor(g, k === 'COAL' ? 'LIB' : k));
  const order = leftRightOrder(g, b.seats.map((x) => x.p), Object.fromEntries(b.seats.map((x) => [x.p, x.n])));
  const strip = [...b.seats].filter((x) => x.n > 0).sort((x, y) => order.indexOf(x.p) - order.indexOf(y.p));
  const shown = all ? b.risk : b.risk.slice(0, 8);
  const Ch = ({ d, dp = 1 }: { d?: number; dp?: number }) =>
    d === undefined || Math.abs(d) < (dp ? 0.05 : 0.5) ? <em className="b2-ch flat">{d === undefined ? '' : '–'}</em> : <em className={`b2-ch ${d > 0 ? 'up' : 'down'}`}>{d > 0 ? '▲' : '▼'}{Math.abs(d).toFixed(dp)}</em>;
  const [othOpen, setOthOpen] = useState(false);
  const [tip, setTip] = useState<string | null>(null);
  // a plain function, not a component: a component defined in here would remount on every render
  const rowsOf = (rows: { k: string; v: number; d?: number }[], why?: boolean) => {
    const max = Math.max(10, ...rows.map((x) => x.v));
    return (
      <div className="b2-rows">
        {rows.map((x) => {
          const drv = why ? b.drivers?.[x.k] ?? [] : [];
          const oth = x.k === 'OTH' ? othersSplit(g, x.v) : [];
          return (
            <div key={x.k}>
              <div
                className={`b2-row ${drv.length ? 'has-tip' : ''} ${oth.length ? 'b2-click' : ''}`}
                onClick={() => oth.length && setOthOpen(!othOpen)}
                onMouseEnter={() => drv.length && setTip(x.k)}
                onMouseLeave={() => setTip((t) => (t === x.k ? null : t))}
              >
                <span className="b2-n">{nm(x.k)}{oth.length > 0 && <small> {othOpen ? '▾' : '▸'}</small>}</span>
                <span className="b2-bar"><i style={{ width: `${(x.v / max) * 100}%`, background: pc(x.k) }} /></span>
                <b className="num">{x.v.toFixed(1)}</b>
                <Ch d={x.d} />
                {drv.length > 0 && tip === x.k && (
                  <div className="b2-tip" role="tooltip">
                    <b>What moved {nm(x.k)}</b>
                    {drv.map((d) => (
                      <div key={d.label}>
                        <span>{d.label.replace(/^./, (m) => m.toUpperCase())}</span>
                        <em className={d.v >= 0 ? 'up' : 'down'}>{d.v >= 0 ? '+' : '−'}{Math.abs(d.v).toFixed(2)}</em>
                      </div>
                    ))}
                    {x.d !== undefined && (
                      <div className="b2-net">
                        <span>Net change since the last brief</span>
                        <em className={x.d >= 0 ? 'up' : 'down'}>{x.d >= 0 ? '+' : '−'}{Math.abs(x.d).toFixed(1)}</em>
                      </div>
                    )}
                    <small>Pushes on the vote before it settles: they need not add up to the change.</small>
                  </div>
                )}
              </div>
              {othOpen && oth.map((o) => (
                <div key={o.name} className="b2-row b2-sub">
                  <span className="b2-n">{o.name}</span>
                  <span />
                  <span className="num">{o.pct < 0.1 ? '<0.1' : o.pct.toFixed(1)}</span>
                  <span />
                </div>
              ))}
            </div>
          );
        })}
      </div>
    );
  };
  const cos = g.people[g.chiefOfStaffId];
  return (
    <div className="brief2" data-noloc>
      <section>
        <div className="b2-h">
          If the election were held today <span>· {b.majority} for a majority</span>
        </div>
        <div className="b2-strip">
          {strip.map((x) => (
            <i key={x.p} style={{ flex: `${x.n} 1 0`, background: pc(x.p) }} title={`${nm(x.p)} ${x.n}`}>
              {x.n / Math.max(1, b.house) > 0.06 ? x.n : ''}
            </i>
          ))}
          <em style={{ left: `${(b.majority / Math.max(1, b.house)) * 100}%` }} />
        </div>
        <div className="b2-legend">
          {strip.map((x) => (
            <span key={x.p}>
              <i style={{ background: pc(x.p) }} />
              {nm(x.p)} <b className="num">{x.n}</b>
              {x.d !== 0 && <em className={x.d > 0 ? 'up' : 'down'}>{x.d > 0 ? '+' : '−'}{Math.abs(x.d)}</em>}
            </span>
          ))}
        </div>
      </section>
      <div className="b2-cols">
        <section>
          <div className="b2-h">{JUR.mmp ? 'Party vote' : JUR.noTpp ? 'Vote share' : 'Primary vote'} <span>· poll average · hover for what moved it</span></div>
          {rowsOf(b.prim, true)}
        </section>
        <section>
          {b.elect ? (
            <>
              <div className="b2-h">Electorate vote <span>· projected, all 72 electorates</span></div>
              {rowsOf(b.elect)}
            </>
          ) : b.blocs ? (
            <>
              <div className="b2-h">By bloc <span>· poll average and the seats it would win · {b.majority} for a majority</span></div>
              {b.blocs.map((x) => (
                <div key={x.name} className="b2-bloc">
                  <div className="b2-bloc-top">
                    <b>{x.name}</b>
                    <span className="num"><b>{x.n}</b> seats · {x.v.toFixed(1)}%</span>
                  </div>
                  <div className="b2-blocbar" title={x.parties.map((p) => `${nm(p)} ${b.seats.find((y) => y.p === p)?.n ?? 0}`).join(' · ')}>
                    {x.parties.map((p) => {
                      const n = b.seats.find((y) => y.p === p)?.n ?? 0;
                      return n ? <i key={p} style={{ width: `${(n / b.house) * 100}%`, background: pc(p) }} /> : null;
                    })}
                    <em style={{ left: `${(b.majority / b.house) * 100}%` }} />
                  </div>
                </div>
              ))}
            </>
          ) : b.tpp ? (
            <>
              <div className="b2-h">Two-party preferred <span>· poll average</span></div>
              <div className="b2-tpp">
                <span style={{ color: pc('ALP') }}><b className="num">{b.tpp.v.toFixed(1)}</b> {nm('ALP')}</span>
                <span style={{ color: pc('LIB') }}>{nm('COAL')} <b className="num">{(100 - b.tpp.v).toFixed(1)}</b></span>
              </div>
              <div className="b2-tppbar"><i style={{ width: `${b.tpp.v}%`, background: pc('ALP') }} /><i style={{ width: `${100 - b.tpp.v}%`, background: pc('LIB') }} /><em /></div>
              {b.tpp.d !== undefined && Math.abs(b.tpp.d) >= 0.05 && <div className="b2-note">{Math.abs(b.tpp.d).toFixed(1)} points to {b.tpp.d > 0 ? nm('ALP') : nm('COAL')} since the last brief</div>}
            </>
          ) : null}
        </section>
      </div>
      {!!b.advice?.length && (
        <section className="b2-cos">
          <div className="b2-h">From your chief of staff{cos ? <span> · {fullName(cos)}</span> : null}</div>
          <div className="b2-cosrow">
            {cos && <Avatar spec={cos.avatar} party={partyColor(g, cos.party)} size={40} rounded="circle" />}
            <ul>
              {b.advice.map((a, i) => <li key={i}>{a}</li>)}
            </ul>
          </div>
        </section>
      )}
      <section>
        <div className="b2-h">Seats in play <span>· {b.risk.filter((r) => r.flip).length} would change hands</span></div>
        <table className="b2-risk">
          <thead>
            <tr>
              <th>{b.byList ? 'Constituency' : 'Seat'}</th>
              <th>{b.byList ? 'Seat lost by' : 'Held by'}</th>
              <th>Projected</th>
              {!b.byList && <th className="r">Lead</th>}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className={r.mine ? 'mine' : ''}>
                <td>
                  <b>{r.name}</b>
                  {r.mine && <small> {b.byList ? 'your party' : 'your seat'}</small>}
                </td>
                <td><i style={{ background: pc(r.holder) }} />{nm(r.holder)}</td>
                <td>{r.flip ? <b className="b2-gain" style={{ background: pc(r.leader) }}>{nm(r.leader)} gain</b> : <span className="b2-hold"><i style={{ background: pc(r.leader) }} />{nm(r.leader)} holds</span>}</td>
                {!b.byList && <td className="r num">{r.lead.toFixed(1)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {b.risk.length > 8 && <button className="b2-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `+ All ${b.risk.length} seats in play`}</button>}
        <div className="b2-note">{b.byList ? 'Each constituency’s seats are shared among the party lists: a line is one seat passing from one list to another. Changes are since the last brief.' : `Lead: points between the first two ${JUR.mmp || JUR.fptp ? 'candidates' : 'candidates after preferences'}. Changes are since the last brief.`}</div>
      </section>
    </div>
  );
}

function MpCards({ g, ids }: { g: GameState; ids: string[] }) {
  return (
    <div className="mp-cards" data-noloc>
      {ids.slice(0, 6).map((id) => {
        const p = g.people[id];
        if (!p) return null;
        const party = p.party === 'IND' ? p.formerParty ?? 'IND' : p.party;
        const fac = g.parties[party]?.factions.find((f) => f.id === p.faction);
        const seat = p.seatId ? SEAT_BY_ID[p.seatId] : undefined;
        const margin = p.seatId ? heldSeat(g, p.seatId).margin : undefined;
        return (
          <div key={id} className="mp-card" style={{ borderLeftColor: partyColor(g, p.party) }}>
            <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={40} rounded="circle" />
            <div>
              <b className="small">{fullName(p)}</b>
              <div className="mp-meta">
                <span className="chip">{p.party === 'IND' ? `Independent${p.formerParty ? ` (ex-${g.parties[p.formerParty]?.short ?? p.formerParty})` : ''}` : g.parties[p.party]?.short ?? p.party}</span>
                {seat && <span className="chip">{seat.name}{margin !== undefined ? ` · ${margin.toFixed(1)}%` : ''}</span>}
                {fac && <span className="chip">{fac.name}</span>}
                {p.grievance && <span className="chip neg">Aggrieved</span>}
              </div>
            </div>
            <span className="mp-warm" style={{ color: p.warmth >= 0 ? 'var(--good)' : 'var(--bad)' }}>
              {p.warmth >= 0 ? '+' : '−'}{Math.abs(Math.round(p.warmth))}
              <span className="tiny muted" style={{ display: 'block', fontWeight: 400 }}>with you</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** A by-election in full: every candidate's primary vote and swing, the two-candidate count, the two-party preferred (or, in New Zealand, first past the post). */
function ByResultCard({ g, id }: { g: GameState; id: string }) {
  const rec = g.elections.find((e) => e.id === id);
  if (!rec) return null;
  const [seatId, r] = Object.entries(rec.seats)[0];
  const d = SEAT_BY_ID[seatId];
  const prev = [...g.elections].reverse().find((e) => e.kind !== 'by-election' && e.date < rec.date && e.seats[seatId])?.seats[seatId];
  const prevPct = (party: string) => prev?.candidates.find((c) => c.party === party || (party === 'LNP' && c.party === 'LIB'))?.pct;
  const name = (p: string) => (p === 'IND' ? 'Independent' : g.parties[p]?.short ?? p);
  const fptp = JUR.mmp || JUR.fptp;
  const gain = r.prevHolder && r.winner !== r.prevHolder;
  const w = r.candidates[0];
  const second = r.candidates[1];
  const tppSwing = prev?.tppAlp !== undefined ? r.tppAlp - prev.tppAlp : undefined;
  return (
    <div className="byr" data-noloc>
      <div className="byr-head" style={{ borderLeftColor: partyColor(g, r.winner) }}>
        <div>
          <b>{d?.name ?? seatId} By-Election</b>
          <div className="tiny muted">Turnout {r.turnout.toFixed(1)}% · {r.formal.toLocaleString()} formal votes{fptp ? ' · first past the post' : ' · full preferential'}</div>
        </div>
        <span className="byr-badge" style={{ background: partyColor(g, r.winner) }}>{name(r.winner)} {gain ? 'GAIN' : 'RETAIN'}</span>
      </div>
      <table className="byr-table">
        <thead>
          <tr><th>Candidate</th><th>Party</th><th className="r">Votes</th><th className="r">%</th><th className="r">Swing</th></tr>
        </thead>
        <tbody>
          {r.candidates.map((c) => {
            const p = c.personId ? g.people[c.personId] : undefined;
            const was = prevPct(c.party);
            const sw = was !== undefined ? c.pct - was : undefined;
            return (
              <tr key={c.party} className={c.party === r.winner ? 'win' : ''}>
                <td><span className="byr-sq" style={{ background: partyColor(g, c.party) }} />{p ? fullName(p) : '—'}{p?.isPlayer ? ' (you)' : ''}{c.party === r.winner ? ' ✓' : ''}</td>
                <td>{name(c.party)}</td>
                <td className="r num">{c.votes.toLocaleString()}</td>
                <td className="r num">{c.pct.toFixed(1)}</td>
                <td className={`r num ${sw === undefined ? 'muted' : sw >= 0 ? 'pos-t' : 'neg-t'}`}>{sw === undefined ? 'new' : `${sw >= 0 ? '+' : '−'}${Math.abs(sw).toFixed(1)}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {fptp ? (
        <div className="byr-foot small">
          <span>Majority</span>
          <b className="num">{w && second ? `${(w.votes - second.votes).toLocaleString()} votes (${(w.pct - second.pct).toFixed(1)}%) over ${name(second.party)}` : '—'}</b>
        </div>
      ) : (
        <>
          <div className="byr-tcp">
            <span className="tiny muted">Two-candidate preferred</span>
            <div className="byr-bar">
              {r.tcp.map((t) => (
                <i key={t.party} style={{ width: `${t.pct}%`, background: partyColor(g, t.party) }}>
                  {name(t.party)} {t.pct.toFixed(1)}
                </i>
              ))}
            </div>
            {r.swing !== undefined && <span className="tiny">{Math.abs(r.swing).toFixed(1)}% swing {r.swing >= 0 ? 'to' : 'against'} {name(r.winner)}</span>}
          </div>
          {!JUR.noTpp && <div className="byr-foot small">
            <span>Two-party preferred</span>
            <b className="num">
              Labor {r.tppAlp.toFixed(1)} · {g.parties.LNP && d?.state === 'QLD' ? 'LNP' : 'Coalition'} {(100 - r.tppAlp).toFixed(1)}
              {tppSwing !== undefined && <span className={tppSwing >= 0 ? 'pos-t' : 'neg-t'}> ({Math.abs(tppSwing).toFixed(1)}% to {tppSwing >= 0 ? 'Labor' : 'the Coalition'})</span>}
            </b>
          </div>}
        </>
      )}
    </div>
  );
}

/** A Hare-Clark countback: the departing member's ballot papers recounted, count by count. */
function CountbackCard({ g, id }: { g: GameState; id: string }) {
  const c = g.countbacks?.find((x) => x.id === id);
  if (!c) return null;
  const last = c.rounds[c.rounds.length - 1].counts;
  const order = [...c.contenders].sort((a, b) => (last[b] ?? -1) - (last[a] ?? -1) || (c.rounds[0].counts[b] ?? 0) - (c.rounds[0].counts[a] ?? 0));
  const shown = c.rounds.length > 5 ? [0, ...c.rounds.slice(1, -1).map((_, i) => i + 1).slice(-3), c.rounds.length - 1] : c.rounds.map((_, i) => i);
  const departed = c.departedId ? g.people[c.departedId] : undefined;
  return (
    <div className="byr cb" data-noloc>
      <div className="byr-head" style={{ borderLeftColor: partyColor(g, c.party) }}>
        <div>
          <b>{c.electorate} Countback</b>
          <div className="tiny muted">
            Recount of the {c.quota.toLocaleString()} ballot papers that elected {departed ? fullName(departed) : 'the departing member'} ({g.parties[c.party]?.short ?? c.party}). Each paper goes to its highest preference among the {c.contenders.length} candidates contesting; the lowest is excluded and their papers passed on until someone has an absolute majority.
          </div>
        </div>
      </div>
      <div className="cb-scroll">
        <table className="byr-table cb-table">
          <thead>
            <tr>
              <th>Candidate</th>
              {shown.map((i) => <th key={i} className="r">{i === 0 ? 'Count 1' : `Count ${i + 1}`}</th>)}
            </tr>
          </thead>
          <tbody>
            {order.map((pid) => {
              const p = g.people[pid];
              const out = c.rounds.findIndex((r) => r.excluded === pid);
              return (
                <tr key={pid} className={pid === c.winnerId ? 'win' : ''}>
                  <td><span className="byr-sq" style={{ background: partyColor(g, p?.party) }} />{p ? fullName(p) : pid}{p?.isPlayer ? ' (you)' : ''} <span className="tiny muted">{g.parties[p?.party ?? '']?.short ?? 'Ind'}</span>{pid === c.winnerId ? ' ✓' : ''}</td>
                  {shown.map((i) => {
                    const v = c.rounds[i].counts[pid];
                    return <td key={i} className="r num">{v === undefined ? (out >= 0 && i >= out ? <span className="muted">out</span> : '') : v.toLocaleString()}</td>;
                  })}
                </tr>
              );
            })}
            <tr className="sum">
              <td>Exhausted</td>
              {shown.map((i) => <td key={i} className="r num">{c.rounds[i].exhausted.toLocaleString()}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="byr-foot small">
        <span>Elected</span>
        <b>{fullName(g.people[c.winnerId])} with {c.pct.toFixed(1)}% of the papers in the final count</b>
      </div>
    </div>
  );
}

/**
 * What a story does, at a glance: the poll moves first (nationally, statewide, in a region, in a seat),
 * then standing and unity; each a party-coloured mark, a short label and a signed figure.
 */
/** "Labour party unity" -> "Labour Party Unity"; "National nationally" -> "National Nationwide"; "in" stays small */
function fxLabel(t: string) {
  const SMALL = new Set(['in', 'of', 'and', 'the', 'to', 'at', 'on', 'across']);
  return t
    .replace(/\bnationally\b/g, 'nationwide')
    .replace(/\((nationwide|statewide)\)/gi, '$1')
    .split(' ')
    .map((w, i) => (i > 0 && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.replace(/^[a-zāēīōū]/, (c) => c.toUpperCase())))
    .join(' ');
}

/** the electorates first, then a state or region, then the whole country */
const wideRank = (l: string) => (/\b(nationally|nationwide|statewide)\b/i.test(l) ? 2 : /\bacross\b/i.test(l) ? 1 : 0);

function FxPanel({ g, fallout, impacts, anchor }: { g: GameState; fallout: { label: string; value: number; unit: string; party?: string }[]; impacts: Impact[]; anchor?: DOMRect | null }) {
  // fixed to the screen beside the button, above it if there is room and below if not, never clipped by the card
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const above = !anchor || anchor.top > Math.min(360, vh - anchor.bottom);
  const pos: CSSProperties | undefined = anchor
    ? {
        position: 'fixed',
        right: Math.max(8, vw - anchor.right),
        ...(above ? { top: 'auto', bottom: vh - anchor.top + 8, maxHeight: anchor.top - 16 } : { bottom: 'auto', top: anchor.bottom + 8, maxHeight: vh - anchor.bottom - 16 }),
        overflowY: 'auto',
        zIndex: 1000,
        // a tooltip: it never takes the mouse, so the buttons under it can always be clicked
        pointerEvents: 'none',
      }
    : undefined;
  const rows = [
    ...impacts.map((x) => ({ label: x.label, value: x.value, unit: 'pts', party: x.party, kind: (/unity|approval|standing/i.test(x.label) ? 'standing' : 'poll') as 'poll' | 'standing' })),
    ...fallout.map((x) => ({ ...x, kind: (x.unit === 'pts' ? 'poll' : 'standing') as 'poll' | 'standing' })),
  ];
  const groups: [string, typeof rows][] = [
    ['Polls', rows.filter((r) => r.kind === 'poll').sort((a, b) => wideRank(a.label) - wideRank(b.label) || Math.abs(b.value) - Math.abs(a.value))],
    ['Standing', rows.filter((r) => r.kind === 'standing').sort((a, b) => Math.abs(b.value) - Math.abs(a.value))],
  ];
  const panel = (
    <div className="fx-panel" role="tooltip" style={pos}>
      {groups.filter(([, list]) => list.length).map(([title, list]) => (
        <div key={title} className="fx-group">
          <div className="fx-title">{title}</div>
          {list.map((x, k) => {
            const col = x.party ? partyColor(g, x.party) : '#8a8a8a';
            const flat = Math.abs(x.value) < 0.05;
            return (
              <div key={k} className="fx-row">
                <i style={{ background: col }} />
                <span>{fxLabel(x.label)}</span>
                <b className={flat ? 'flat' : x.value > 0 ? 'up' : 'down'}>{flat ? '–' : `${x.value > 0 ? '▲' : '▼'} ${Math.abs(x.value).toFixed(x.kind === 'poll' ? 1 : 0)}`}</b>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
  // in a portal, so no card or overlay can clip it
  return anchor && typeof document !== 'undefined' ? createPortal(panel, document.body) : panel;
}

/** The choice a pop-out takes by itself when nobody picks: the party line, or the cautious option.
 *  Career-changing choices are never made for the player. */
const NEVER_AUTO = ['dissolve', 'resign', 'accept', 'holdout', 'supply', 'self', 'run', 'member', 'branch', 'vote', 'cross', 'defect', 'quit', 'retire', 'challenge', 'spill'];
const PARTY_LINE = /\b(loyal|back the leader|with the party|party line|toe the line|follow the whip|pledge loyalty|stay loyal|vote with)\b/i;
const CAUTIOUS = /\b(acknowledge|ok|stay out|not now|not this term|hold the line|keep|existing|usual process|review|decline|stands|stays|leave it|let them|sit this one out|no comment|later|ignore|wait)\b/i;
function autoChoice(g: GameState, m: Message): string | undefined {
  const cs = m.choices ?? [];
  if (!cs.length) return undefined;
  if (cs.some((c) => NEVER_AUTO.includes(c.id))) return undefined;
  if (m.eventId === 'primaryBallot' || m.eventId === 'byPick' || m.eventId === 'localContest' || m.eventId === 'slatePlan' || m.eventId === 'usUpNext') return undefined;
  const pl = cs.find((c) => PARTY_LINE.test(c.label));
  if (pl) return pl.id;
  // a jurisdiction event: what the player's own party would do
  if (m.data?.neId) {
    const p = g.parties[g.people[g.player.personId]?.party];
    const lean = !p ? 0 : p.econ < -1.5 ? -1 : p.econ > 1.5 ? 1 : 0;
    const e = NATION_EVENTS.find((x) => x.id === m.data!.neId);
    const pick = e?.options.find((o) => o.lean === lean && !o.pc) ?? e?.options.find((o) => !o.pc && (o.lean ?? 0) === 0) ?? e?.options.find((o) => !o.pc);
    if (pick) return pick.id;
  }
  const safe = cs.find((c) => CAUTIOUS.test(c.label));
  return (safe ?? cs[0]).id;
}
