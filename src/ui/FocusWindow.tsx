// The focus window, Hearts of Iron style: the focus's emblem and name, its time and the button to
// begin it, what it requires (ticked or crossed), the story of what it is, and its effects line by
// line with arrows up and down and what each one moves in the game.
import { useEffect } from 'react';
import { Emblem, Glyph } from './Glyph';
import { partyColor } from './common';
import { AutoRing } from './AutoRing';
import { autoPrefs } from './sfx';
import { focusDef, focusDaysToUpgrade, focusUpgradeCost, FOCUS_UPGRADE_DAYS, LEVEL_NAME, LEVEL_SCALE } from '../engine/nation';

const POL_LABEL: Record<string, string> = { pc: 'Political capital', money: 'Campaign funds', volunteers: 'Volunteers', popularity: 'National popularity', local: 'Local popularity', integrity: 'Integrity', recognition: 'Recognition', loyalty: 'Party loyalty', approval: 'Leader approval', economy: 'Economic momentum', corruption: 'Corruption' };
/** A political focus effect as a line with a sign: gains up, costs down. */
function polFx(kind: string, amount: number) {
  const v = kind === 'money' ? `$${Math.abs(Math.round(amount)).toLocaleString()}` : `${+Math.abs(amount).toFixed(2)}`;
  const good = kind === 'corruption' ? amount < 0 : amount > 0;
  return { text: `${POL_LABEL[kind] ?? kind} ${amount >= 0 ? '+' : '−'}${v} a week`, good };
}
import { payoffParts, type Payoff } from '../engine/decisions';
import { daysBetween } from '../engine/nation';
import { JUR } from '../engine/jur';
import { BRANCH_ICON, BRANCH_NAME, CONT, CONT_UNLOCK, FOCUS_WORD, TERM_HINT, contFocus, contParts, focusStateOf, nfName, nfText, nfocus, type ContFocus, type NFocus, type TreeState } from '../engine/nationalFocus';
import type { GameState } from '../engine/types';

/** What a line of effect moves in the game. */
function mechanic(label: string) {
  const l = label.toLowerCase();
  if (l.startsWith('revenue') || l.startsWith('budget revenue')) return 'Budget receipts: the bottom line, the deficit and the debt';
  if (l.startsWith('spending') || l.startsWith('budget spending')) return 'Budget outlays: more spending deepens the deficit';
  if (l.startsWith('gdp')) return 'Economic growth: jobs, wages and the government’s standing';
  if (l.startsWith('economic momentum')) return 'Pushes the economy toward a boom (+) or a downturn (−)';
  if (l.startsWith('leader approval')) return 'The head of government’s approval in the polls';
  if (l.startsWith('governing party primary')) return 'The governing party’s primary vote in every seat';
  if (l.startsWith('corruption')) return 'Integrity of government: scandals and trust';
  if (l.startsWith('political capital')) return 'What the leader spends to start focuses, decisions and bills';
  if (l.startsWith('party campaign funds')) return 'Head office funds: candidates, advertising and the campaign';
  if (l.includes('volunteers')) return 'Doorknockers and booth workers at the next election';
  if (l.startsWith('public mood')) return 'Voters who care about this issue weigh it at the ballot box';
  if (l.includes('opinion')) return 'Interest group: donations, endorsements and public campaigns';
  if (l.startsWith('local popularity')) return 'Your vote in your own seat';
  return '';
}

/** Effects with arrows: ▲ in green for gains, ▼ in red for costs, and what each one moves. */
export function FxArrows({ parts, p, compact }: { parts?: { text: string; good: boolean }[]; p?: Payoff; compact?: boolean }) {
  const all = [...(p ? payoffParts(p) : []), ...(parts ?? [])];
  if (!all.length) return <div className="fw-none">No direct effect.</div>;
  return (
    <ul className={`fw-fx ${compact ? 'compact' : ''}`}>
      {all.map((x) => {
        const m = x.text.match(/^(.*?)\s*([+−-]\$?[\d.]+.*)$/);
        const label = m ? m[1] : x.text;
        const value = m ? m[2] : '';
        const up = /^[+]/.test(value) || (!value && x.good);
        const note = mechanic(x.text);
        return (
          <li key={x.text} className={x.good ? 'good' : 'bad'}>
            <span className="fw-arrow" aria-hidden="true">{up ? '▲' : '▼'}</span>
            <span className="fw-line">
              <span className="fw-lab">{label || x.text}</span>
              {value && <b className="fw-val">{value}</b>}
              {!compact && note && <small className="fw-note">{note}</small>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

type Req = { ok: boolean; text: string; head?: boolean };

/** The detail window for a focus in the tree. */
export function FocusWindow({ g, t, id, leads, onClose, onStart, onCancel }: { g: GameState; t: TreeState; id: string; leads: boolean; onClose: () => void; onStart: () => void; onCancel: () => void }) {
  const f = nfocus(id)!;
  const st = focusStateOf(t, id);
  const a = t.active?.id === id ? t.active : undefined;
  const busy = !!t.active && !a;
  useEsc(onClose);
  const reqs: Req[] = [];
  if (f.req?.length) {
    reqs.push({ ok: f.req.every((r) => t.done.includes(r)), text: `Requires ${f.req.map((r) => nfName(nfocus(r)!)).join(' and ')}`, head: true });
    if (f.req.length > 1) for (const r of f.req) reqs.push({ ok: t.done.includes(r), text: nfName(nfocus(r)!) });
  }
  if (f.any?.length) {
    reqs.push({ ok: f.any.some((r) => t.done.includes(r)), text: 'Requires one of the following:', head: true });
    for (const r of f.any) reqs.push({ ok: t.done.includes(r), text: nfName(nfocus(r)!) });
  }
  if (f.term) reqs.push({ ok: (t.term ?? 1) >= f.term, text: (t.term ?? 1) >= f.term ? `${f.term === 2 ? 'Second' : 'Third'}-term focus: open` : TERM_HINT[f.term] });
  if (f.excl?.length) reqs.push({ ok: st !== 'excluded', text: `Mutually exclusive with ${f.excl.map((r) => nfName(nfocus(r)!)).join(', ')}` });
  reqs.push({ ok: leads, text: leads ? `You lead the government (${JUR.leader})` : `Chosen by the ${JUR.leader}: the government follows its own path` });
  if (st !== 'done' && !a) reqs.push({ ok: g.player.pc >= f.pc || !leads, text: `Costs ${f.pc} political capital${leads ? ` (you have ${g.player.pc})` : ''}` });
  if (busy) reqs.push({ ok: false, text: `Another focus is under way: ${nfName(nfocus(t.active!.id)!)}` });
  const total = a ? Math.max(1, daysBetween(a.since, a.done)) : f.days;
  const gone = a ? Math.min(total, Math.max(0, daysBetween(a.since, g.date))) : 0;
  const canStart = leads && st === 'available' && !busy && g.player.pc >= f.pc;
  const extra = f.pcWeek ? [{ text: `Political capital +${f.pcWeek} a week while in government`, good: true }] : [];
  return (
    <div className="fw-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="fw" role="dialog" aria-label={nfName(f)} style={{ ['--pc' as string]: partyColor(g, g.government.party) } as React.CSSProperties}>
        <div className="fw-head">
          <h3>{nfName(f)}</h3>
          <button className="fw-x" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="fw-top">
          <div className="fw-em">
            <Emblem name={f.icon} size={78} on={st === 'done' || !!a} />
            <span className="fw-branch"><Glyph name={BRANCH_ICON[f.branch]} size={11} /> {BRANCH_NAME[f.branch]}{f.major ? ' · Major' : ''}</span>
          </div>
          <div className="fw-side">
            <div className="fw-ctl">
              {a ? (
                <>
                  <span className="fw-days">Progress&nbsp;<b>{gone}</b>/{total} days</span>
                  {leads ? <button className="btn" onClick={onCancel}>Cancel</button> : <span className="fw-state">Under way</span>}
                </>
              ) : (
                <>
                  <span className="fw-days"><b>{f.days}</b> days</span>
                  {st === 'done' ? <span className="fw-state done">Complete</span> : <button className="btn primary" data-sfx="stamp" disabled={!canStart} onClick={onStart}>Begin Focus</button>}
                </>
              )}
            </div>
            {a && <div className="fw-bar"><i style={{ width: `${(gone / total) * 100}%` }} /></div>}
            <div className="fw-reqs">
              {a && <p className="fw-note2">If the government changes hands, a new party keeps only economic, industry and domestic work.</p>}
              {reqs.map((r, i) => (
                <div key={i} className={`fw-req ${r.ok ? 'ok' : 'no'} ${r.head ? 'head' : 'sub'}`}>
                  <span>{r.ok ? '✔' : '✘'}</span> {r.text}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="fw-desc">{nfText(f).desc}</div>
        <div className="fw-effhead"><span>Effect</span></div>
        <div className="fw-eff">
          <FxArrows p={f.fx} parts={extra} />
          <p className="fw-meta">{f.major ? 'A major development: six months' : 'An ordinary focus: three months'} · {FOCUS_WORD()} focus of {JUR.name.replace(/^the /, '')}</p>
        </div>
      </div>
    </div>
  );
}

/** The detail window for a continuous focus. */
export function ContWindow({ g, t, c, leads, onClose, onStart, onStop }: { g: GameState; t: TreeState; c: ContFocus; leads: boolean; onClose: () => void; onStart: () => void; onStop: () => void }) {
  useEsc(onClose);
  const on = t.cont?.id === c.id;
  const open = t.done.length >= CONT_UNLOCK;
  const weeks = on ? Math.max(0, Math.floor(daysBetween(t.cont!.since, g.date) / 7)) : 0;
  return (
    <div className="fw-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="fw" role="dialog" aria-label={c.name(g)} style={{ ['--pc' as string]: partyColor(g, g.government.party) } as React.CSSProperties}>
        <div className="fw-head">
          <h3>{c.name(g)}</h3>
          <button className="fw-x" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="fw-top">
          <div className="fw-em">
            <Emblem name={c.icon} size={78} on={on} />
            <span className="fw-branch">Continuous Focus</span>
          </div>
          <div className="fw-side">
            <div className="fw-ctl">
              <span className="fw-days">{on ? <>Active <b>{weeks}</b> weeks</> : 'Until changed'}</span>
              {on ? (leads ? <button className="btn" onClick={onStop}>Stop</button> : <span className="fw-state done">Active</span>) : <button className="btn primary" data-sfx="stamp" disabled={!leads || !open} onClick={onStart}>Begin Focus</button>}
            </div>
            <div className="fw-reqs">
              <div className={`fw-req ${open ? 'ok' : 'no'} head`}><span>{open ? '✔' : '✘'}</span> {open ? `${t.done.length} focuses complete` : `Complete ${CONT_UNLOCK - t.done.length} more focuses`}</div>
              <div className={`fw-req ${leads ? 'ok' : 'no'} head`}><span>{leads ? '✔' : '✘'}</span> {leads ? `You lead the government (${JUR.leader})` : `Chosen by the ${JUR.leader}`}</div>
              <p className="fw-note2">Remains active until you change focus again. Only one runs at a time.</p>
            </div>
          </div>
        </div>
        <div className="fw-desc">{c.desc(g)}</div>
        <div className="fw-effhead"><span>Effect</span></div>
        <div className="fw-eff">
          <FxArrows parts={contParts(c)} />
        </div>
      </div>
    </div>
  );
}

/** The row of continuous focuses at the foot of the tree, opened by ten focuses done. */
export function ContPanel({ g, t, onOpen }: { g: GameState; t: TreeState; onOpen: (id: string) => void }) {
  const open = t.done.length >= CONT_UNLOCK;
  const left = Math.max(0, CONT_UNLOCK - t.done.length);
  const cur = contFocus(t.cont?.id);
  return (
    <div className={`cfo ${open ? 'open' : ''}`} style={{ ['--pc' as string]: partyColor(g, g.government.party) } as React.CSSProperties}>
      <div className="cfo-head">
        <div>
          <h4>Continuous Focuses</h4>
          <small>{cur ? <>Active: <b>{cur.name(g)}</b>. </> : ''}Remains active until you change focus again</small>
        </div>
        <div className="cfo-lock">
          {open ? <b className="cfo-ok">Unlocked</b> : <b>Unlock {left} more focus{left === 1 ? '' : 'es'}</b>}
          <span className="cfo-pips">
            {Array.from({ length: CONT_UNLOCK }, (_, i) => <i key={i} className={i < t.done.length ? 'on' : ''} />)}
          </span>
        </div>
      </div>
      <div className="cfo-grid">
        {CONT.map((c) => (
          <button key={c.id} className={`cfo-item ${t.cont?.id === c.id ? 'on' : ''} ${open ? '' : 'shut'}`} onClick={() => onOpen(c.id)} data-tip-title={c.name(g)} data-tip={contParts(c).map((x) => x.text).join('\n')}>
            <Emblem name={c.icon} size={46} on={t.cont?.id === c.id} />
            <span className="cfo-name">{c.name(g)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The pop-out when a focus is completed in the jurisdiction. */
export function FocusDoneCard({ g, d, onDetails, onOk }: { g: GameState; d: { id: string; party: string; jur: string; n: number }; onDetails: () => void; onOk: () => void }) {
  const f: NFocus | undefined = nfocus(d.id);
  if (!f) return null;
  const gov = g.parties[d.party];
  return (
    <div className="scrim popup-scrim">
      <div className={`fdone ${autoPrefs().on ? "with-ring" : ""}`} role="alertdialog" aria-label={`${FOCUS_WORD()} focus completed`}>
        <AutoRing id={`fd-${d.id}`} onDone={onOk} label="Closing" />
        <div className="fdone-head">{FOCUS_WORD()} Focus Completed</div>
        <div className="fdone-body">
          <span className="fdone-em" style={{ ['--pc' as string]: gov?.color ?? '#888' } as React.CSSProperties}>
            <Emblem name={f.icon} size={84} on />
          </span>
          <b className="fdone-name">{nfName(f)}</b>
          <small className="fdone-sub">{gov?.name ?? d.party} government · {JUR.name.replace(/^the /, '')} · {d.n} focus{d.n === 1 ? '' : 'es'} complete</small>
          <div className="fdone-fx"><FxArrows p={f.fx} compact parts={f.pcWeek ? [{ text: `Political capital +${f.pcWeek} a week while in government`, good: true }] : []} /></div>
        </div>
        <div className="fdone-acts">
          <button className="btn" onClick={onDetails}>Details</button>
          <button className="btn primary" onClick={onOk} autoFocus>Ok</button>
        </div>
      </div>
    </div>
  );
}

function useEsc(fn: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), fn());
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [fn]);
}

/** The pop-out for a political focus: ready to rise a level, or complete at Level III. */
export function PolFocusCard({ g, d, onLevel, onDetails, onOk }: { g: GameState; d: { id: string; level: number; ready?: boolean; done?: boolean }; onLevel: () => void; onDetails: () => void; onOk: () => void }) {
  const f = focusDef(d.id);
  if (!f) return null;
  const held = g.nation?.focuses.find((x) => x.id === d.id);
  const lvl = held?.level ?? d.level;
  const cost = focusUpgradeCost(lvl);
  const can = !!held && lvl < 3 && focusDaysToUpgrade(g, held) === 0;
  const next = d.done ? 3 : Math.min(3, lvl + 1);
  const pc = partyColor(g, g.people[g.player.personId]?.party);
  return (
    <div className="scrim popup-scrim">
      <div className={`fdone ${autoPrefs().on ? "with-ring" : ""}`} role="alertdialog" aria-label="Political focus" style={{ ['--pc' as string]: pc } as React.CSSProperties}>
        <AutoRing id={`pf-${d.id}-${d.level}`} onDone={onOk} label="Closing" />
        <div className="fdone-head">{d.done ? 'Political Focus Complete' : 'Political Focus Ready'}</div>
        <div className="fdone-body">
          <span className="fdone-em"><Emblem name={f.icon} size={72} on /></span>
          <b className="fdone-name">{f.name}</b>
          <span className="pf-pips" aria-label={`Level ${LEVEL_NAME[next - 1]}`}>
            {LEVEL_NAME.map((x, i) => <i key={x} className={i < (d.done ? 3 : lvl) ? 'on' : i < next ? 'next' : ''}>{x}</i>)}
          </span>
          <small className="fdone-sub">{d.done ? 'Full strength: Level III. Dropping it keeps the level.' : `Held ${FOCUS_UPGRADE_DAYS} days at Level ${LEVEL_NAME[lvl - 1]}. Level ${LEVEL_NAME[next - 1]} strengthens its effects to ×${LEVEL_SCALE[next - 1]}.`}</small>
          <div className="fdone-fx">
            <FxArrows compact parts={f.effects.map((e) => polFx(e.kind, e.amount * (LEVEL_SCALE[next - 1] ?? 1)))} />
          </div>
        </div>
        <div className="fdone-acts">
          <button className="btn" onClick={onDetails}>Details</button>
          {d.done || !can ? <button className="btn primary" onClick={onOk} autoFocus>Ok</button> : (
            <span className="row" style={{ gap: 8 }}>
              <button className="btn" onClick={onOk}>Later</button>
              <button className="btn primary" disabled={g.player.pc < cost} data-sfx="achieve" onClick={onLevel} autoFocus>Level Up · {cost} PC</button>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
