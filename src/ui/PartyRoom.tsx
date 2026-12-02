import { PartyText } from './PartyText';
// The party room: a replay of a spill motion and leadership ballots, vote by vote.
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { OpenCue } from './AutoRing';
import { Avatar } from './Avatar';
import { partyColor } from './common';
import { fullName } from '../engine/people';
import type { GameState, PartyRoomVote } from '../engine/types';

const CAND_COLOURS = ['#e2b23a', '#3b82d6', '#d0463c', '#16a085', '#8e5bd0'];

type Step = { kind: 'motion' } | { kind: 'round'; i: number } | { kind: 'members' };

function steps(r: PartyRoomVote): Step[] {
  const out: Step[] = [];
  if (r.motion) out.push({ kind: 'motion' });
  r.rounds.forEach((_, i) => out.push({ kind: 'round', i }));
  if (r.members) out.push({ kind: 'members' });
  return out;
}

export function PartyRoom() {
  const g = useStore((s) => s.game);
  const act = useStore((s) => s.act);
  const r = g?.partyRoom;
  const [step, setStep] = useState(0);
  const [shown, setShown] = useState(0);
  const list = useMemo(() => (r ? steps(r) : []), [r?.id]);
  // reveal order: shuffled once per room
  const order = useMemo(() => (r ? [...r.room].sort((a, b) => hashStr(r.id + a) - hashStr(r.id + b)) : []), [r?.id]);
  const openModal = useStore((s) => s.openModal);
  useEffect(() => {
    setStep(0);
    setShown(0);
    if (r) openModal(null);
  }, [r?.id]);
  const cur = list[step];
  const total = cur?.kind === 'members' ? 1 : order.length;
  useEffect(() => {
    if (!r || !cur || shown >= total) return;
    const t = setTimeout(() => setShown((x) => Math.min(total, x + 1)), cur.kind === 'members' ? 600 : Math.max(35, 1800 / Math.max(1, order.length)));
    return () => clearTimeout(t);
  }, [r?.id, step, shown, total]);
  if (!g || !r) return null;
  const done = shown >= total;
  const last = step >= list.length - 1;
  const revealed = new Set(order.slice(0, shown));
  const color = partyColor(g, r.party);
  const candColour = (id: string) => {
    const ids = r.rounds[0]?.tallies.map((t) => t.id) ?? r.members?.rows.map((x) => x.id) ?? [];
    return CAND_COLOURS[Math.max(0, ids.indexOf(id)) % CAND_COLOURS.length];
  };
  // who each voter is backing at this step
  const voteOf = (id: string): { label: string; colour: string } | null => {
    if (!cur || !revealed.has(id)) return null;
    if (cur.kind === 'motion') return r.motion!.yes.includes(id) ? { label: 'Yes', colour: '#1b9a59' } : { label: 'No', colour: '#c0392b' };
    if (cur.kind === 'round') {
      const t = r.rounds[cur.i].tallies.find((x) => x.voters.includes(id));
      return t ? { label: g.people[t.id]?.last ?? '', colour: candColour(t.id) } : null;
    }
    return null;
  };
  const close = () => act((d) => (d.partyRoom = undefined));
  const next = () => {
    if (!done) setShown(total);
    else if (!last) {
      setStep(step + 1);
      setShown(0);
    } else close();
  };
  return (
    <div className="scrim pr-scrim">
      <div className="pr" role="dialog" aria-modal="true" aria-labelledby="pr-title" style={{ ['--pr' as string]: color }}>
        <OpenCue kind="gavel" />
        <header className="pr-head">
          <div>
            <div className="pr-kicker">{r.subtitle ?? 'Party Room'}</div>
            <h2 id="pr-title">{r.title}</h2>
          </div>
          <div className="pr-steps">
            {list.map((x, i) => (
              <span key={i} className={i === step ? 'on' : i < step ? 'past' : ''}>
                {x.kind === 'motion' ? 'Spill Motion' : x.kind === 'round' ? r.rounds[x.i].label : 'Members Ballot'}
              </span>
            ))}
          </div>
        </header>
        {cur?.kind !== 'members' && (
          <div className="pr-room" aria-label="Members of the party room">
            {order.map((id) => {
              const p = g.people[id];
              const v = voteOf(id);
              if (!p) return null;
              return (
                <span key={id} className={`pr-seat ${v ? 'in' : ''}`} title={`${fullName(p)}${v ? `: ${v.label}` : ''}`} style={v ? { boxShadow: `0 0 0 3px ${v.colour}` } : undefined}>
                  <Avatar spec={p.avatar} party={color} size={34} rounded="circle" />
                  {p.isPlayer && <em>You</em>}
                </span>
              );
            })}
          </div>
        )}
        <div className="pr-body">
          {cur?.kind === 'motion' && <Motion g={g} r={r} revealed={revealed} />}
          {cur?.kind === 'round' && <Round g={g} r={r} i={cur.i} revealed={revealed} colour={candColour} />}
          {cur?.kind === 'members' && <Members g={g} r={r} colour={candColour} />}
        </div>
        <footer className="pr-foot">
          <p className="small">{last && done ? <b><PartyText g={g} text={r.outcome} /></b> : cur?.kind === 'motion' ? r.motion!.label : 'Votes are being counted…'}</p>
          <div className="row" style={{ gap: 8 }}>
            {!(last && done) && (
              <button className="btn" onClick={() => { setStep(list.length - 1); setShown(list[list.length - 1]?.kind === 'members' ? 1 : order.length); }}>
                Skip To Result
              </button>
            )}
            <button className="btn primary lg" onClick={next} autoFocus>
              {!done ? 'Reveal All' : last ? 'Continue' : 'Next Ballot'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function Pile({ g, ids, colour }: { g: GameState; ids: string[]; colour: string }) {
  return (
    <div className="pr-pile">
      {ids.map((id) => {
        const p = g.people[id];
        return p ? (
          <span key={id} title={fullName(p)} style={{ boxShadow: `0 0 0 2px ${colour}` }}>
            <Avatar spec={p.avatar} party={colour} size={22} rounded="circle" />
          </span>
        ) : null;
      })}
    </div>
  );
}

function Motion({ g, r, revealed }: { g: GameState; r: PartyRoomVote; revealed: Set<string> }) {
  const m = r.motion!;
  const yes = m.yes.filter((x) => revealed.has(x));
  const no = m.no.filter((x) => revealed.has(x));
  const all = revealed.size === r.room.length;
  return (
    <div className="pr-cols two">
      {[
        { k: 'Yes', ids: yes, c: '#1b9a59', win: all && m.passed },
        { k: 'No', ids: no, c: '#c0392b', win: all && !m.passed },
      ].map((col) => (
        <div key={col.k} className={`pr-col ${col.win ? 'win' : ''}`} style={{ ['--c' as string]: col.c }}>
          <div className="pr-col-head">
            <span>{col.k}</span>
            <b className="num">{col.ids.length}</b>
          </div>
          <div className="pr-bar">
            <span style={{ width: `${(col.ids.length / r.room.length) * 100}%` }} />
            <i style={{ left: `${(m.need / r.room.length) * 100}%` }} title={`${m.need} needed`} />
          </div>
          <Pile g={g} ids={col.ids} colour={col.c} />
        </div>
      ))}
      <div className="tiny muted pr-need">{m.need} of {r.room.length} votes needed to carry</div>
    </div>
  );
}

function Round({ g, r, i, revealed, colour }: { g: GameState; r: PartyRoomVote; i: number; revealed: Set<string>; colour: (id: string) => string }) {
  const round = r.rounds[i];
  const all = revealed.size === r.room.length;
  const maxV = Math.max(1, ...round.tallies.map((t) => t.voters.length));
  return (
    <div className={`pr-cols n${Math.min(4, round.tallies.length)}`}>
      {round.tallies.map((t, k) => {
        const p = g.people[t.id];
        const ids = t.voters.filter((x) => revealed.has(x));
        const c = colour(t.id);
        return (
          <div key={t.id} className={`pr-col cand ${all && k === 0 ? 'win' : ''} ${all && round.eliminated === t.id ? 'out' : ''}`} style={{ ['--c' as string]: c }}>
            <div className="pr-cand">
              {p && <Avatar spec={p.avatar} party={c} size={64} rounded="circle" ring={c} />}
              <div>
                <b>{fullName(p)}</b>
                <span className="tiny muted">{p?.office ?? (p?.isPlayer ? 'You' : 'Member of Parliament')}</span>
              </div>
              <b className="num pr-count">{ids.length}</b>
            </div>
            <div className="pr-bar">
              <span style={{ width: `${(ids.length / maxV) * 100}%` }} />
            </div>
            <Pile g={g} ids={ids} colour={c} />
            {all && round.eliminated === t.id && <div className="tiny pr-elim">Eliminated</div>}
          </div>
        );
      })}
    </div>
  );
}

function Members({ g, r, colour }: { g: GameState; r: PartyRoomVote; colour: (id: string) => string }) {
  const m = r.members!;
  return (
    <div className="pr-members">
      {m.rows.map((row, k) => {
        const p = g.people[row.id];
        const c = colour(row.id);
        return (
          <div key={row.id} className={`pr-mrow ${k === 0 ? 'win' : ''}`} style={{ ['--c' as string]: c }}>
            <div className="pr-cand">
              {p && <Avatar spec={p.avatar} party={c} size={56} rounded="circle" ring={c} />}
              <b>{fullName(p)}</b>
              <b className="num pr-count">{row.total.toFixed(1)}%</b>
            </div>
            {[
              ['Caucus (50%)', row.caucus],
              ['Members (50%)', row.members],
            ].map(([k2, v]) => (
              <div key={k2 as string} className="pr-mline">
                <span className="tiny">{k2}</span>
                <div className="pr-bar">
                  <span style={{ width: `${v}%` }} />
                </div>
                <span className="num small">{(v as number).toFixed(1)}%</span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
