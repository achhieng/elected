import { useEffect, useRef, useState } from 'react';
import { partyColor } from './common';
import { useStore } from '../store';
import { Emblem, Glyph } from './Glyph';
import { JUR } from '../engine/jur';
import { payoffText } from '../engine/decisions';
import { FocusWindow, ContWindow, ContPanel } from './FocusWindow';
import { BRANCH_ICON, BRANCH_NAME, TERM_ROW, TERM_HINT, NFOCUS, FOCUS_WORD, nfName, cancelNationalFocus, contFocus, startCont, stopCont, focusProgress, focusStateOf, leadsGovernment, nfocus, startNationalFocus, treeOf, type Branch, type TreeState } from '../engine/nationalFocus';
import type { GameState } from '../engine/types';

const CW = 104;
const CH = 92;
const NW = 96;
const PAD = 18;
/** how far below a node's top its connector leaves */
const NODE_H = 64;
const TERM_NAME = { 1: 'First Term', 2: 'Second Term', 3: 'Third Term' } as const;

/** The national focus tree, Hearts of Iron style, in black and white. */
export function NationalTree({ focusId }: { focusId?: string } = {}) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [sel, setSel] = useState<string | null>(focusId ?? null);
  const [csel, setCsel] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const t: TreeState = g.nation?.tree ?? { party: g.government.party, done: [] };
  const prog = focusProgress(g);
  const leads = leadsGovernment(g);
  // the governing party's colour fills the focus under way and every focus it has completed
  const pcol = partyColor(g, g.government.party);
  const st = (id: string) => focusStateOf(t, id);
  const maxX = Math.max(...NFOCUS.map((f) => f.x));
  const maxY = Math.max(...NFOCUS.map((f) => f.y));
  const W = (maxX + 1) * CW + PAD * 2;
  const H = (maxY + 1) * CH + PAD * 2 + 26;
  const cx = (x: number) => PAD + x * CW + CW / 2;
  const top = (y: number) => PAD + 26 + y * CH;
  const branches = (Object.keys(BRANCH_NAME) as Branch[]).map((b) => {
    const xs = NFOCUS.filter((f) => f.branch === b).map((f) => f.x);
    return { b, x0: Math.min(...xs), x1: Math.max(...xs) };
  });
  const run = (fn: (d: GameState) => string | null, ok: string) => {
    const why = act((d) => {
      treeOf(d);
      return fn(d);
    }) as string | null;
    toast(why ?? ok);
  };
  const [area, setArea] = useState<Branch | null>(null);
  // centre the view on a branch (and keep the current term in view)
  const jump = (b: Branch) => {
    const r = branches.find((x) => x.b === b)!;
    const el = box.current;
    setArea(b);
    if (el) el.scrollTo({ left: Math.max(0, (cx(r.x0) + cx(r.x1)) / 2 - el.clientWidth / 2), behavior: 'smooth' });
  };
  const jumpTerm = (n: 1 | 2 | 3) => {
    const el = box.current;
    if (el) el.scrollTo({ top: n === 1 ? 0 : top(TERM_ROW[n]) - 34, behavior: 'smooth' });
  };
  const term = t.term ?? 1;
  // open on the focus under way
  useEffect(() => {
    const a = prog ? nfocus(prog.id) : null;
    if (a && box.current) box.current.scrollLeft = Math.max(0, cx(a.x) - box.current.clientWidth / 2);
  }, []);
  return (
    <div className="nt">
      <div className="nt-bar">
        <span className="small">
          {leads ? <>You lead the government: choose its focus. <b>{g.player.pc}</b> PC</> : <>The {JUR.leader} chooses the {FOCUS_WORD().toLowerCase()} focus. You can study the tree; the government follows its own path.</>}
        </span>
        <span className="grow" />
        <span className="nt-termnow">{TERM_NAME[term as 1 | 2 | 3]} · {t.done.length} done</span>
      </div>
      <div className="nt-sel" role="toolbar" aria-label="Jump to a section of the tree">
        {branches.map((r) => (
          <button key={r.b} className={`nt-selb ${area === r.b ? 'on' : ''}`} onClick={() => jump(r.b)} data-tip-title={BRANCH_NAME[r.b]} data-tip={`${NFOCUS.filter((f) => f.branch === r.b).length} focuses · ${NFOCUS.filter((f) => f.branch === r.b && t.done.includes(f.id)).length} complete`}>
            <Glyph name={BRANCH_ICON[r.b]} size={15} />
            <span>{BRANCH_NAME[r.b].replace(/^The /, '').split(' and ')[0]}</span>
          </button>
        ))}
        <span className="nt-selsep" />
        {([1, 2, 3] as const).map((n) => (
          <button key={n} className={`nt-selb term ${term >= n ? '' : 'shut'}`} onClick={() => jumpTerm(n)} data-tip-title={TERM_NAME[n]} data-tip={n === 1 ? 'The first-term agenda' : term >= n ? 'Open' : TERM_HINT[n]}>
            <b>{['I', 'II', 'III'][n - 1]}</b>
          </button>
        ))}
      </div>
      <div className="nt-scroll" ref={box}>
        <div className="nt-canvas" style={{ width: W, height: H }}>
          <svg width={W} height={H} className="nt-lines" aria-hidden="true">
            {branches.map((r) => (
              <g key={r.b}>
                <rect x={cx(r.x0) - CW / 2 + 4} y={PAD - 6} width={(r.x1 - r.x0 + 1) * CW - 8} height={H - PAD} fill="none" stroke="#d6d6d6" strokeDasharray="4 4" />
              </g>
            ))}
            {NFOCUS.flatMap((c) => [
              ...(c.req ?? []).map((p) => ({ p, c, dashed: false })),
              ...(c.any ?? []).map((p) => ({ p, c, dashed: true })),
            ]).map(({ p, c, dashed }) => {
              const a = nfocus(p);
              if (!a) return null;
              const x1 = cx(a.x);
              const y1 = top(a.y) + NODE_H;
              const x2 = cx(c.x);
              const y2 = top(c.y) - 2;
              const my = (y1 + y2) / 2;
              const done = t.done.includes(p);
              return <path key={p + c.id} d={`M${x1},${y1} V${my} H${x2} V${y2}`} fill="none" stroke={done ? pcol : '#b5b5b5'} strokeWidth={done ? 2 : 1.4} strokeDasharray={dashed ? '4 3' : undefined} />;
            })}
            {NFOCUS.flatMap((a) => (a.excl ?? []).filter((b) => b > a.id).map((b) => ({ a, b: nfocus(b)! })))
              .filter(({ a, b }) => a.y === b.y && !NFOCUS.some((m) => m.y === a.y && m.x > Math.min(a.x, b.x) && m.x < Math.max(a.x, b.x)))
              .map(({ a, b }) => {
                const x1 = cx(Math.min(a.x, b.x)) + NW / 2;
                const x2 = cx(Math.max(a.x, b.x)) - NW / 2;
                const y = top(a.y) + 22;
                return (
                  <g key={a.id + b.id}>
                    <line x1={x1} y1={y} x2={x2} y2={y} stroke="#9b2335" strokeWidth={1.4} />
                    <text x={(x1 + x2) / 2} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={800} fill="#9b2335">!</text>
                  </g>
                );
              })}
            {([2, 3] as const).map((n) => (
              <line key={n} x1={0} x2={W} y1={top(TERM_ROW[n]) - 30} y2={top(TERM_ROW[n]) - 30} stroke={term >= n ? '#111' : '#bdbdbd'} strokeWidth={1.2} strokeDasharray={term >= n ? undefined : '6 4'} />
            ))}
          </svg>
          {branches.map((r) => (
            <div key={r.b} className={`nt-branch ${area === r.b ? 'on' : ''}`} style={{ left: cx(r.x0) - CW / 2 + 4, width: (r.x1 - r.x0 + 1) * CW - 8, top: PAD - 4 }}>
              <Glyph name={BRANCH_ICON[r.b]} size={11} /> {BRANCH_NAME[r.b]}
            </div>
          ))}
          {([2, 3] as const).map((n) => (
            <div key={n} className={`nt-term ${term >= n ? 'open' : ''}`} style={{ top: top(TERM_ROW[n]) - 40 }}>
              <b>{TERM_NAME[n]}</b> {term >= n ? 'Open' : TERM_HINT[n]}
            </div>
          ))}
          {NFOCUS.map((n) => {
            const s = st(n.id);
            const active = prog?.id === n.id;
            return (
              <button
                key={n.id}
                className={`nt-node ${s} ${sel === n.id ? 'sel' : ''}`}
                style={{ left: cx(n.x) - NW / 2, top: top(n.y), width: NW }}
                onClick={() => setSel(n.id)}
                data-tip-title={nfName(n)}
                data-tip={`${BRANCH_NAME[n.branch]}${n.major ? ' · Major Development' : ''}${n.term ? ` · ${TERM_NAME[n.term]}` : ''}\n${n.major ? '6 months' : '3 months'} · ${n.pc} PC\n${payoffText(n.fx)}${n.pcWeek ? ` · +${n.pcWeek} PC a week` : ''}.`}
              >
                <span className="nt-em" style={s === 'done' || active ? ({ ['--pc' as string]: pcol } as React.CSSProperties) : undefined}>
                  <Emblem name={n.icon} size={34} on={s === 'done' || active} />
                  <span className={`nt-cat ${n.major ? 'major' : ''}`} aria-hidden="true"><Glyph name={BRANCH_ICON[n.branch]} size={9} /></span>
                </span>
                <span className="nt-name" style={s === 'done' ? { background: pcol, borderColor: pcol, color: '#fff' } : active ? { borderColor: pcol } : undefined}>{nfName(n)}</span>
                {active && prog && (
                  <span className="nt-prog" style={{ borderColor: pcol }}>
                    <span style={{ width: `${prog.pct * 100}%`, background: pcol }} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <ContPanel g={g} t={t} onOpen={setCsel} />
      {sel && nfocus(sel) && (
        <FocusWindow
          g={g}
          t={t}
          id={sel}
          leads={leads}
          onClose={() => setSel(null)}
          onStart={() => { run((d) => startNationalFocus(d, sel), `Focus begun: ${nfName(nfocus(sel)!)}`); setSel(null); }}
          onCancel={() => run((d) => (cancelNationalFocus(d), null), 'Focus cancelled')}
        />
      )}
      {csel && contFocus(csel) && (
        <ContWindow
          g={g}
          t={t}
          c={contFocus(csel)!}
          leads={leads}
          onClose={() => setCsel(null)}
          onStart={() => { run((d) => startCont(d, csel), `Continuous focus: ${contFocus(csel)!.name(g)}`); setCsel(null); }}
          onStop={() => run((d) => (stopCont(d), null), 'Continuous focus stopped')}
        />
      )}
      {<p className="tiny muted nt-help">Click any focus to open its details: what it is, what it needs and what it does. One focus runs at a time; lines show what each needs, and a red ! marks choices that rule each other out. Ordinary focuses take three months; major developments six. Second- and third-term focuses open on re-election. A new governing party starts its ideology and later terms afresh.</p>}
    </div>
  );
}

export function NationalFocusLine({ g }: { g: GameState }) {
  const prog = focusProgress(g);
  const done = g.nation?.tree?.done.length ?? 0;
  const f = prog ? nfocus(prog.id) : null;
  return (
    <span className="np-row">
      {f ? <Emblem name={f.icon} size={26} on /> : <Emblem name="tree" size={26} on={false} />}
      <span className="grow" style={{ minWidth: 0 }}>
        <b className="small">{f ? nfName(f) : `No ${FOCUS_WORD()} Focus Under Way`}</b>
        <span className="tiny muted" style={{ display: 'block' }}>
          {f && prog ? `${prog.left} days left · ` : ''}
          {done} complete
        </span>
        {f && prog && <span className="ed-prog" style={{ borderColor: partyColor(g, g.government.party) }}><span style={{ width: `${prog.pct * 100}%`, background: partyColor(g, g.government.party) }} /></span>}
      </span>
      <Glyph name="tree" size={13} />
    </span>
  );
}
