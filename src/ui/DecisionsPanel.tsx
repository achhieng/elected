import { useState } from 'react';
import { useStore } from '../store';
import { Emblem, Glyph } from './Glyph';
import { PartyText } from './PartyText';
import { Fx } from './Fx';
import { resolveChallenge } from '../engine/events';
import { fmtDate } from '../engine/setup';
import { DECISIONS, PROJECTS, bnScale, decisionWhy, payoffText, projectWhy, startProject, takeDecision, nationAdj } from '../engine/decisions';
import { daysBetween, nationOf } from '../engine/nation';
import { bn } from './nationData';
import type { GameState } from '../engine/types';

/** Collapsible group, Hearts of Iron style. */
function Group({ title, icon, children, count, open: start = true }: { title: string; icon: string; children: React.ReactNode; count?: number | string; open?: boolean }) {
  const [open, setOpen] = useState(start);
  return (
    <section className={`ed-grp ${open ? 'open' : ''}`}>
      <button className="ed-grp-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Glyph name={icon} size={14} />
        <b>{title}</b>
        {count !== undefined && <span className="ed-count">{count}</span>}
        <span className="grow" />
        <span className="ed-chev">{open ? '▴' : '▾'}</span>
      </button>
      {open && <div className="ed-grp-body">{children}</div>}
    </section>
  );
}

/** Events and Decisions (W): docked down the left of the map, beside play. */
export function DecisionsPanel() {
  const g = useStore((s) => s.game)!;
  const on = useStore((s) => s.decOpen);
  const setOn = useStore((s) => s.setDecOpen);
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const open = useStore((s) => s.openModal);
  const [log, setLog] = useState<'events' | 'news'>('events');
  if (!on) return null;
  const pending = g.inbox.filter((m) => m.kind === 'challenge' && !m.resolved && m.choices?.length);
  const n = g.nation;
  const projects = n?.projects ?? [];
  const live = projects.filter((p) => !p.finished);
  const adj = nationAdj(g);
  const run = (fn: (d: GameState) => string | null, ok: string) => {
    const why = act((d) => {
      nationOf(d);
      return fn(d);
    }) as string | null;
    toast(why ?? ok);
  };
  const decisionRow = (id: string) => {
    const d = DECISIONS.find((x) => x.id === id)!;
    const why = decisionWhy(g, id);
    const cd = n?.cooldowns?.[id];
    return (
      <div key={id} className={`ed-row ${why ? 'off' : ''}`} data-tip-title={d.name} data-tip={`${d.desc} ${payoffText(d.fx)}.${why ? ` ${why}.` : ''}`}>
        <Emblem name={d.icon} size={24} on={!why} />
        <span className="grow">
          <b>{d.name}</b>
          {why && cd && cd > g.date ? <span className="tiny muted">Again in {daysBetween(g.date, cd)} days</span> : <Fx p={d.fx} inline />}
        </span>
        <span className="ed-cost" data-tip={`${d.pc} political capital${d.money ? ` and $${d.money.toLocaleString()}` : ''}`}>
          <Glyph name="columns" size={11} /> {d.pc}
        </span>
        <button className="ed-go" disabled={!!why} onClick={() => run((dd) => takeDecision(dd, id), `${d.name}: done`)} aria-label={`Take ${d.name}`}>
          <Glyph name="check" size={13} />
        </button>
      </div>
    );
  };
  const k = bnScale();
  return (
    <aside className="np ed-panel" aria-label="Events and Decisions">
      <header className="np-bar">
        <Glyph name="decision" size={15} />
        <b>Events and Decisions</b>
        <span className="grow" />
        <kbd>W</kbd>
        <button className="np-x" onClick={() => setOn(false)} aria-label="Close" data-tip="Close the panel" data-tip-key="W / Esc">×</button>
      </header>
      <div className="np-body">
        <Group title="Events" icon="inbox" count={pending.length || '—'}>
          {pending.length === 0 && <p className="np-note muted">Nothing waiting on you. New events pop up as they happen.</p>}
          {pending.map((m) => (
            <div key={m.id} className="ed-event">
              <div className="row between">
                <b className="small">{m.title}</b>
                <span className="tiny muted">{fmtDate(m.date, { day: 'numeric', month: 'short' })}</span>
              </div>
              <p className="tiny" style={{ margin: '3px 0 5px' }}><PartyText g={g} text={m.body.split('\n')[0]} /></p>
              {m.choices!.map((c) => (
                <button key={c.id} className="ed-choice" data-tip={c.hint} onClick={() => { const r = act((d) => resolveChallenge(d, m.id, c.id)) as string; if (r) toast(r); }}>
                  {c.label}
                </button>
              ))}
            </div>
          ))}
        </Group>
        <Group title="National Projects" icon="road" count={`${live.length}/3`}>
          <p className="np-note muted">Big builds take months and are paid for every year they are under way. They pay out when finished. Only the leader of the government, or the minister responsible, can commission them: in opposition or on the backbench they are out of reach.</p>
          {live.map((p) => {
            const d = PROJECTS.find((x) => x.id === p.id);
            const total = Math.max(1, daysBetween(p.started, p.done));
            const done = Math.min(total, daysBetween(p.started, g.date));
            return (
              <div key={p.id + p.started} className="ed-row" data-tip-title={d?.name ?? 'Local project'} data-tip={d ? `${d.desc} On completion: ${payoffText(d.done)}.` : 'Your local project: local popularity +3 when it opens.'}>
                <Emblem name={d?.icon ?? 'road'} size={24} on />
                <span className="grow">
                  <b>{d?.name ?? 'Local Project'}</b>
                  <span className="ed-prog"><span style={{ width: `${(done / total) * 100}%` }} /></span>
                  <span className="tiny muted">{daysBetween(g.date, p.done)} days left · opens {fmtDate(p.done, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                </span>
              </div>
            );
          })}
          {(['Construction', 'Resources and Industry'] as const).map((cat) => (
            <div key={cat}>
              <span className="ns-cap" style={{ marginTop: 6 }}>{cat}</span>
              {PROJECTS.filter((p) => p.cat === cat).map((p) => {
                const why = projectWhy(g, p.id);
                const built = projects.some((x) => x.id === p.id && x.finished);
                const going = projects.some((x) => x.id === p.id && !x.finished);
                if (going) return null;
                return (
                  <div key={p.id} className={`ed-row ${why ? 'off' : ''}`} data-tip-title={p.name} data-tip={`${p.desc} ${p.days} days · $${(p.cost * k).toFixed(1)}bn over the build. When finished: ${payoffText(p.done)}.${why ? ` ${why}.` : ''}`}>
                    <Emblem name={p.icon} size={24} on={built} />
                    <span className="grow">
                      <b>{p.name}</b>
                      <span className="tiny muted">{built ? 'Built' : `${p.days} days · $${(p.cost * k).toFixed(1)}bn to build`}</span>
                      {!built && <Fx p={p.done} inline />}
                    </span>
                    {!built && (
                      <>
                        <span className="ed-cost"><Glyph name="columns" size={11} /> {p.pc}</span>
                        <button className="ed-go" disabled={!!why} onClick={() => run((d) => startProject(d, p.id), `Work begins on the ${p.name}`)} aria-label={`Start ${p.name}`}>
                          <Glyph name="check" size={13} />
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </Group>
        <Group title="Economic Policy" icon="coin">
          {DECISIONS.filter((d) => d.cat === 'Economic Policy').map((d) => decisionRow(d.id))}
          {(adj.revenue !== 0 || adj.spending !== 0) && (
            <p className="np-note" data-tip="The lasting effect on the Budget of projects and decisions in force.">
              In force: revenue {bn(adj.revenue, true)}/yr · spending {bn(adj.spending, true)}/yr
            </p>
          )}
        </Group>
        <Group title="Political Actions" icon="megaphone">
          {DECISIONS.filter((d) => d.cat === 'Political Actions').map((d) => decisionRow(d.id))}
        </Group>
        <Group title="Your Electorate" icon="house">
          {DECISIONS.filter((d) => d.cat === 'Your Electorate').map((d) => decisionRow(d.id))}
        </Group>
        <Group title="Political Focus" icon="tree" open={false}>
          <button className="btn sm" style={{ width: '100%' }} onClick={() => open({ kind: 'focusTree' })}>
            Open the Focus Tree
          </button>
        </Group>
        <Group title="What Has Happened" icon="archive" open={false}>
          <div className="seg-mini">
            <button className={log === 'events' ? 'on' : ''} onClick={() => setLog('events')}>Events</button>
            <button className={log === 'news' ? 'on' : ''} onClick={() => setLog('news')}>Headlines</button>
          </div>
          {(log === 'events' ? g.log.slice(0, 60).map((e) => ({ id: e.id, date: e.date, text: e.text })) : g.news.slice(0, 60).map((x) => ({ id: x.id, date: x.date, text: x.headline }))).map((e) => (
            <div key={e.id} className="ed-log-row">
              <span className="tiny muted">{fmtDate(e.date, { day: 'numeric', month: 'short' })}</span>
              <span className="tiny"><PartyText g={g} text={e.text} /></span>
            </div>
          ))}
        </Group>
      </div>
    </aside>
  );
}
