// The cabinet room: the leader names the front bench one portfolio at a time. Each portfolio has
// three key picks from the leader's office (talent, experience, the factions' fair share), and the
// whole party room is there to choose from, with each MP's seat, margin, faction and talent. The
// factions' balance, the team's talent and the mood of the party room move as you go.
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Modal, partyColor } from './common';
import { Avatar } from './Avatar';
import { Glyph } from './Glyph';
import { fullName } from '../engine/people';
import { SEAT_BY_ID, heldSeat } from '../engine/model';
import { applyReshuffle, autoFill, factionBalance, freeReshuffle, keyPicks, reshuffleBlocked, reshuffleList, reshufflePool, suitability, RESHUFFLE_COST } from '../engine/reshuffle';
import { inGovernment } from '../engine/helpers';
import { facColor, factionAbbr } from './Primaries';
import type { GameState, Person } from '../engine/types';

const SENIOR = ['Treasury', 'Foreign Affairs', 'Attorney-General', 'Defence', 'Finance', 'Home Affairs', 'Health', 'Education'];

export function Reshuffle({ onClose }: { onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const list = useMemo(() => [...reshuffleList(g)].sort((a, b) => rank(a.role) - rank(b.role)), [g]);
  const pool = useMemo(() => reshufflePool(g), [g]);
  const first = useMemo(() => Object.fromEntries(list.map((m) => [m.role, m.personId])), [list]);
  const [assign, setAssign] = useState<Record<string, string>>(first);
  const [role, setRole] = useState<string>(list[0]?.role ?? '');
  const [q, setQ] = useState('');
  const [fac, setFac] = useState<string>('all');
  const me = g.people[g.player.personId];
  const party = me.party === 'LNP' ? 'LIB' : me.party;
  const pc = partyColor(g, me.party);
  const govt = inGovernment(g, me.party);
  const bal = factionBalance(g, assign);
  const blocked = reshuffleBlocked(g);
  const free = freeReshuffle(g);
  const used = new Set(Object.values(assign).filter(Boolean));
  const changed = list.filter((m) => (assign[m.role] ?? '') !== m.personId).length;
  const title = (r: string) => (govt ? (r === 'Treasury' ? 'Treasurer' : r === 'Attorney-General' ? 'Attorney-General' : `Minister for ${r}`) : r === 'Treasury' ? 'Shadow Treasurer' : r === 'Attorney-General' ? 'Shadow Attorney-General' : `Shadow Minister for ${r}`);
  const talent = (ids: string[]) => ids.map((id) => g.people[id]).filter(Boolean).reduce((a, p, _i, arr) => a + p.quality / arr.length, 0);
  const tBefore = talent(Object.values(first).filter(Boolean));
  const tAfter = talent([...used]);
  const picks = keyPicks(g, role, assign);
  const set = (r: string, id: string) => {
    const next = { ...assign };
    // a colleague moved from another portfolio leaves it vacant
    for (const [k, v] of Object.entries(next)) if (v === id && k !== r) next[k] = '';
    next[r] = id;
    setAssign(next);
    // on to the next portfolio still to fill
    const i = list.findIndex((m) => m.role === r);
    const nxt = list.slice(i + 1).find((m) => !next[m.role]) ?? list[i + 1];
    if (nxt) setRole(nxt.role);
  };
  const rows = pool
    .filter((p) => (fac === 'all' ? true : (p.faction ?? '') === fac))
    .filter((p) => !q.trim() || `${fullName(p)} ${SEAT_BY_ID[p.seatId ?? '']?.name ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
    .map((p) => ({ p, s: suitability(g, p, role, assign).score }))
    .sort((a, b) => b.s - a.s);
  const unity = Math.max(-12, Math.min(6, (12 - bal.imbalance) * 0.4 - list.filter((m) => m.personId && !used.has(m.personId)).length * 0.8));
  return (
    <Modal
      title={govt ? 'The Cabinet Room' : 'The Shadow Cabinet Room'}
      onClose={onClose}
      size="wide"
      foot={
        <>
          <span className="small muted grow">{blocked ?? (free ? `${changed} change${changed === 1 ? '' : 's'} · the post-election reshuffle is free` : `${changed} change${changed === 1 ? '' : 's'} · costs ${RESHUFFLE_COST.hours} hours and ${RESHUFFLE_COST.pc} political capital`)}</span>
          <button className="btn" onClick={() => setAssign(first)}>Reset</button>
          <button className="btn" onClick={() => setAssign(autoFill(g, assign))} data-tip="Fill every portfolio with the office's first pick">Fill With Key Picks</button>
          <button
            className="btn primary"
            disabled={!!blocked || !changed}
            onClick={() => {
              const r = act((d) => applyReshuffle(d, assign)) as string;
              toast(r);
              onClose();
            }}
          >
            Announce The {govt ? 'Ministry' : 'Shadow Ministry'}
          </button>
        </>
      }
    >
      <div className="cr" style={{ ['--pc' as string]: pc } as React.CSSProperties}>
        <div className="cr-stats">
          <div className="cr-stat"><span>Changes</span><b>{changed}</b></div>
          <div className="cr-stat"><span>Front-bench talent</span><b>{tAfter.toFixed(1)}</b><small className={tAfter >= tBefore ? 'up' : 'down'}>{tAfter >= tBefore ? '▲' : '▼'} {Math.abs(tAfter - tBefore).toFixed(1)}</small></div>
          <div className="cr-stat"><span>Party unity</span><b className={unity >= 0 ? 'up' : 'down'}>{unity >= 0 ? '+' : '−'}{Math.abs(unity).toFixed(1)}</b><small>{bal.imbalance < 10 ? 'balanced' : bal.imbalance < 20 ? 'a little lopsided' : 'lopsided'}</small></div>
          <div className="cr-fac">
            <span className="cr-k">Faction balance <small>front bench ▮ against party room ▯</small></span>
            {bal.rows.filter((r) => r.room > 0 || r.cabinet > 0).map((r) => (
              <div key={r.id} className="cr-facrow">
                <span className="cr-fn"><i style={{ background: facColor(g, party, r.id) }} />{factionAbbr(g, party, r.id)}</span>
                <span className="cr-fbar">
                  <i className="room" style={{ width: `${r.room}%` }} />
                  <i className="cab" style={{ width: `${r.cabinet}%`, background: facColor(g, party, r.id) }} />
                </span>
                <span className="cr-fv">{r.cabinet.toFixed(0)}<small>/{r.room.toFixed(0)}%</small></span>
              </div>
            ))}
          </div>
        </div>
        <div className="cr-main">
          <ol className="cr-ports" aria-label="Portfolios">
            {list.map((m) => {
              const p = g.people[assign[m.role] ?? ''];
              const st = !assign[m.role] ? 'vacant' : assign[m.role] === m.personId ? 'same' : list.some((x) => x.personId === assign[m.role]) ? 'moved' : 'new';
              return (
                <li key={m.role}>
                  <button className={`cr-port ${role === m.role ? 'on' : ''} ${st}`} onClick={() => setRole(m.role)}>
                    <span className="cr-role">{title(m.role)}{SENIOR.includes(m.role) && <em>Senior</em>}</span>
                    {p ? <MpLine g={g} p={p} party={party} /> : <span className="cr-vac">Vacant: choose someone</span>}
                    <span className={`cr-st ${st}`}>{st === 'same' ? 'Kept' : st === 'moved' ? 'Moved' : st === 'new' ? 'New' : 'Vacant'}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <section className="cr-pick" aria-label={`Choose the ${title(role)}`}>
            <h3>{title(role)}</h3>
            <p className="tiny muted">{g.people[first[role]] ? `Held by ${fullName(g.people[first[role]])}.` : 'Vacant.'} The leader’s office suggests three; the choice is yours.</p>
            <div className="cr-keys">
              {picks.map(({ p, why }, i) => (
                <button key={p.id} className={`cr-key ${assign[role] === p.id ? 'on' : ''}`} onClick={() => set(role, p.id)}>
                  <span className="cr-kn">{i + 1}</span>
                  <Avatar spec={p.avatar} party={facColor(g, party, p.faction ?? '')} size={44} rounded="circle" />
                  <b>{fullName(p)}</b>
                  <MpMeta g={g} p={p} party={party} />
                  <Talent q={p.quality} />
                  <small className="cr-why">{why.slice(0, 2).join(' · ')}</small>
                  <span className="cr-go">{assign[role] === p.id ? <><Glyph name="check" size={12} /> Appointed</> : 'Appoint'}</span>
                </button>
              ))}
            </div>
            <div className="cr-filter">
              <input className="input" placeholder="Search MPs or seats" value={q} onChange={(e) => setQ(e.target.value)} />
              <span className="seg-mini">
                <button className={fac === 'all' ? 'on' : ''} onClick={() => setFac('all')}>All</button>
                {bal.rows.filter((r) => r.room > 0).map((r) => <button key={r.id} className={fac === r.id ? 'on' : ''} onClick={() => setFac(r.id)}>{factionAbbr(g, party, r.id)}</button>)}
              </span>
              <button className="btn sm" onClick={() => set(role, '')}>Leave Vacant</button>
            </div>
            <table className="cr-table">
              <thead><tr><th>MP</th><th>Seat</th><th className="r">Margin</th><th>Faction</th><th>Talent</th><th>Now</th><th /></tr></thead>
              <tbody>
                {rows.map(({ p }) => {
                  const where = Object.entries(assign).find(([, id]) => id === p.id)?.[0];
                  const hs = p.seatId ? heldSeat(g, p.seatId) : undefined;
                  return (
                    <tr key={p.id} className={assign[role] === p.id ? 'on' : ''}>
                      <td><span className="cr-who"><Avatar spec={p.avatar} party={facColor(g, party, p.faction ?? '')} size={24} rounded="circle" />{fullName(p)}{p.warmth <= -20 && <em className="cr-hostile">hostile</em>}</span></td>
                      <td className="tiny">{p.senate ? `Senator (${p.senate.state})` : SEAT_BY_ID[p.seatId ?? '']?.name ?? '—'}</td>
                      <td className="r tiny num">{hs?.margin !== undefined ? `${hs.margin.toFixed(1)}%` : '—'}</td>
                      <td><span className="cr-fchip" style={{ background: facColor(g, party, p.faction ?? '') }}>{factionAbbr(g, party, p.faction ?? '')}</span></td>
                      <td><Talent q={p.quality} /></td>
                      <td className="tiny muted">{where ? (where === role ? 'This job' : where) : 'Backbench'}</td>
                      <td><button className="btn sm" disabled={assign[role] === p.id} onClick={() => set(role, p.id)}>{used.has(p.id) && where !== role ? 'Move here' : 'Appoint'}</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </div>
      </div>
    </Modal>
  );
}

const rank = (r: string) => {
  const i = SENIOR.indexOf(r);
  return i < 0 ? 50 : i;
};

function MpLine({ g, p, party }: { g: GameState; p: Person; party: string }) {
  return (
    <span className="cr-mp">
      <Avatar spec={p.avatar} party={facColor(g, party, p.faction ?? '')} size={28} rounded="circle" />
      <span className="cr-mpt">
        <b>{fullName(p)}</b>
        <MpMeta g={g} p={p} party={party} />
      </span>
    </span>
  );
}
function MpMeta({ g, p, party }: { g: GameState; p: Person; party: string }) {
  const hs = p.seatId ? heldSeat(g, p.seatId) : undefined;
  return (
    <small className="cr-meta">
      {p.senate ? `Senator for ${p.senate.state}` : SEAT_BY_ID[p.seatId ?? '']?.name ?? ''}
      {hs?.margin !== undefined ? ` · ${hs.margin < 0 ? '' : '+'}${hs.margin.toFixed(1)}%` : ''}
      {' · '}
      <span className="cr-fchip" style={{ background: facColor(g, party, p.faction ?? '') }}>{factionAbbr(g, party, p.faction ?? '')}</span>
    </small>
  );
}
function Talent({ q }: { q: number }) {
  const n = Math.round(q);
  return (
    <span className="cr-talent" aria-label={`Talent ${q} out of 10`}>
      {Array.from({ length: 10 }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}
      <b>{q}</b>
    </span>
  );
}
