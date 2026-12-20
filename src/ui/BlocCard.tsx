// The player's party and the blocs (every proportional parliament): which side it sits on, who leads
// each side, and, for a party leader, the moves: join a bloc, leave for the crossbench, or found a
// new bloc under a name of their own.
import { useState } from 'react';
import { useStore } from '../store';
import type { GameState } from '../engine/types';
import { blocOfParty, sideName } from '../engine/mmp';
import { blocMoveBlock, blocTable, formBloc, joinBloc, oppSideOf, type Bloc } from '../engine/blocs';
import { withRng } from '../engine/helpers';
import { partyColor } from './common';

export function BlocCard({ g }: { g: GameState }) {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [name, setName] = useState('');
  const me = g.people[g.player.personId];
  const p = g.parties[me.party];
  if (!p || me.party === 'IND') return null;
  const T = blocTable(g);
  const now = blocOfParty(me.party);
  const block = blocMoveBlock(g);
  const short = (id?: string) => (id ? g.parties[id]?.short ?? id : '');
  const move = (b: Bloc) => toast(act((d) => joinBloc(d, b)) as string);
  const found = () => {
    toast(act((d) => withRng(d, (rng) => formBloc(d, rng, name))) as string);
    setName('');
  };
  const opp = oppSideOf(g);
  const sideBtn = (sd: 'left' | 'right') => (
    <button key={sd} type="button" className={`bc-opt ${now === sd ? 'on' : ''}`} disabled={!!block || now === sd} onClick={() => move(sd)} title={block ?? ''}>
      <b><i style={{ background: partyColor(g, T[sd].lead ?? 'OTH') }} />{sideName(sd)}</b>
      <span className="tiny">{T[sd].seats} seats · {T[sd].vote.toFixed(1)}%</span>
      <span className="tiny">{T[sd].lead ? `${short(T[sd].lead)} leads` : 'No parties'}</span>
      <span className="tiny bc-do">{now === sd ? (T[sd].lead === me.party ? 'You lead it' : 'Your bloc') : 'Join'}</span>
    </button>
  );
  return (
    <div className="card bloc-card">
      <span className="section-title">Our Bloc</span>
      <p className="tiny muted" style={{ margin: '2px 0 6px' }}>
        {now === 'none'
          ? `${p.short} sits on the crossbench, with neither side.`
          : T[now].lead === me.party
            ? `${p.short} leads the ${sideName(now)} as its largest party: if the bloc can command the House, its leader forms the government.`
            : `${p.short} sits in the ${sideName(now)}, led by ${short(T[now].lead)}. The largest party of a bloc leads it.`}
      </p>
      <div className="bc-row">
        {sideBtn('left')}
        <button type="button" className={`bc-opt ${now === 'none' ? 'on' : ''}`} disabled={!!block || now === 'none'} onClick={() => move('none')} title={block ?? ''}>
          <b><i style={{ background: '#8b929b' }} />Crossbench</b>
          <span className="tiny">{T.cross.reduce((a, x) => a + (T.held[x] ?? 0), 0)} seats</span>
          <span className="tiny">{T.cross.length ? T.cross.slice(0, 3).map(short).join(', ') : 'Nobody yet'}</span>
          <span className="tiny bc-do">{now === 'none' ? 'You are here' : 'Leave for it'}</span>
        </button>
        {sideBtn('right')}
      </div>
      <div className="bc-found">
        <b className="small">Found a new bloc</b>
        <p className="tiny muted" style={{ margin: '2px 0 4px' }}>
          Your bloc takes the place of the {sideName(opp)}, the side that faces the government. Each of its parties decides whether to follow you (smaller and like-minded parties usually do); those that will not go to the crossbench. 6 political capital.
        </p>
        <div className="row" style={{ gap: 6 }}>
          <input style={{ flex: 1, minWidth: 0, padding: "6px 8px", border: "1px solid var(--line)", borderRadius: 4, font: "inherit" }} maxLength={40} placeholder="Name of the bloc" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name of the new bloc" />
          <button type="button" className="btn primary" disabled={!!block || name.trim().length < 3} onClick={found} title={block ?? ''}>
            Found It
          </button>
        </div>
      </div>
      {block && <div className="tiny warn-text" style={{ marginTop: 6 }}>{block}.</div>}
    </div>
  );
}
