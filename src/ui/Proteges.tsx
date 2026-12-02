// The Protégé menu: everyone the player mentors, with their position, their next election and
// what the player can do for them. How many protégés the player can take on grows with their career.
import { nextNight, nominationsOpen, racePoll, queuedFor } from '../engine/primaries';
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { Modal, PersonLink, partyColor } from './common';
import { Avatar } from './Avatar';
import { protegeIds } from '../engine/helpers';
import { chooseProtege, recruitFromPool, refreshProtegePool, dismissProtege, protegeCandidates, protegeLimit, protegeLimitReasons, protegePosition, setHeir } from '../engine/career';
import { ACTIONS, performAction, protegeFree } from '../engine/actions';
import { canContest } from '../engine/preselection';
import { SEATS, SEAT_BY_ID, STATE_NAMES } from '../engine/model';
import { JUR, type JurId } from '../engine/jur';
import { withJur } from '../engine/switch';
import { nominateIn, protegeJurs, jurLabel, protegeAbroad } from '../engine/protegeJur';
import { withRng } from '../engine/helpers';
import { fullName } from '../engine/people';
import { fmtDate } from '../engine/setup';
import type { GameState, Person } from '../engine/types';

export function Proteges({ onClose }: { onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const openWiki = useStore((s) => s.openWiki);
  const [adding, setAdding] = useState(false);
  const ids = protegeIds(g);
  const limit = protegeLimit(g);
  const open = Math.max(0, limit - ids.length);
  const me = g.people[g.player.personId];
  const pool = protegeCandidates(g)
    .filter((p) => !ids.includes(p.id))
    .sort((a, b) => Number(protegePosition(g, a).has) - Number(protegePosition(g, b).has) || b.warmth + b.quality * 4 - (a.warmth + a.quality * 4))
    .slice(0, 30);
  const [src, setSrc] = useState<'young' | 'party'>('young');
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (!g.protegePool?.length) act((d) => void refreshProtegePool(d, false));
  }, []);
  const young = (g.protegePool ?? []).map((id) => g.people[id]).filter(Boolean);
  const start = pool.length ? (page * 3) % pool.length : 0;
  const partyThree = [...pool.slice(start), ...pool.slice(0, start)].slice(0, 3);
  return (
    <Modal title="Protégés" onClose={onClose} size="wide">
      <div className="pt-intro">
        <p className="small" style={{ margin: 0 }}>
          A protégé is a younger member of the party you mentor to advance their career. They join your faction, share your platform and run for preselection in whichever seat you sponsor them for. One of them is your heir and can carry on your career when you retire. If you dismiss a protégé who holds no seat or candidacy, they leave politics.
        </p>
        <div className="pt-limit">
          <span>
            Protégé limit <b className="num">{limit}</b>
          </span>
          <span>
            Open places <b className="num">{open}</b>
          </span>
          <span className="tiny muted">{protegeLimitReasons(g).join(' · ')}</span>
        </div>
      </div>
      {ids.length === 0 && <div className="notice small">You have no protégés yet. Take one on below.</div>}
      <div className="pt-list">
        {ids.map((id) => (
          <ProtegeCard key={id} g={g} p={g.people[id]} heir={g.protegeId === id} onWiki={() => openWiki(`person:${id}`)} run={(fn) => toast(act(fn) as string)} />
        ))}
      </div>
      <div className="pt-add">
        <div className="pt-add-head">
          <b>Take on a Protégé</b>
          <span className="tiny muted">{open ? `${open} open place${open === 1 ? '' : 's'}` : 'No open places: your limit grows as your career does'}</span>
          <span className="grow" />
          <div className="segctl" role="group" aria-label="Where from">
            <button className={src === 'young' ? 'on' : ''} onClick={() => setSrc('young')}>Young Members</button>
            <button className={src === 'party' ? 'on' : ''} onClick={() => setSrc('party')}>From the Party</button>
          </div>
        </div>
        <div className="pt-three">
          {(src === 'young' ? young : partyThree).map((p) => (
            <div key={p.id} className="pt-opt">
              <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={44} rounded="circle" />
              <div className="pt-opt-info">
                <PersonLink id={p.id} />
                <span className="tiny muted">
                  {new Date(g.date).getFullYear() - p.born} · {p.office ?? (p.seatId ? `Candidate for ${SEAT_BY_ID[p.seatId]?.name}` : p.occupation)}
                </span>
                <span className="pt-q" data-tip="Quality: how far they could go, out of 10">
                  <span className="pt-q-bar"><span style={{ width: `${p.quality * 10}%` }} /></span>
                  <b className="num tiny">{p.quality.toFixed(1)}</b>
                </span>
              </div>
              <button className="btn sm primary" disabled={!open || (src === 'young' && g.player.pc < 2)} onClick={() => toast(act((d) => (src === 'young' ? recruitFromPool(d, p.id) : chooseProtege(d, p.id))) as string)}>
                {src === 'young' ? 'Recruit · 2 PC' : 'Choose'}
              </button>
            </div>
          ))}
          {src === 'party' && !partyThree.length && <div className="small muted">No one under 40 in the {g.parties[me.party]?.short ?? 'party'} is available right now.</div>}
        </div>
        <div className="pt-again">
          {src === 'young' ? (
            <button className="btn sm" disabled={g.player.pc < 1} onClick={() => toast(act((d) => refreshProtegePool(d)) as string)} data-tip="Send these three home and meet three more (1 political capital)">
              Look Again · 1 PC
            </button>
          ) : (
            <button className="btn sm" disabled={pool.length <= 3} onClick={() => setPage((x) => x + 1)} data-tip="Show three more from the party">
              Show Others ({pool.length})
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** Type-to-search seat picker: name, state or region, who holds it and whether the party has a candidate. */
function SeatPicker({ g: g0, party, value, onChange, disabled, jur }: { g: GameState; party: string; value: string; onChange: (id: string) => void; disabled?: boolean; jur?: JurId }) {
  const away = !!jur && jur !== JUR.id;
  const g = away ? (g0.others?.[jur!] ?? g0) : g0;
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'held' | 'open'>('all');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const off = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, []);
  const t = q.trim().toLowerCase();
  const build = () => {
  const rows = SEATS.filter((d) => canContest(party, d))
    .map((d) => {
      const st = g.seats[d.id];
      const cand = st?.candidates[party];
      return { d, held: st?.holder === party, cand: cand ? g.people[cand] : undefined, region: STATE_NAMES[d.state] ?? d.state };
    })
    .filter((r) => !t || r.d.name.toLowerCase().includes(t) || r.region.toLowerCase().includes(t) || r.d.state.toLowerCase() === t)
    .filter((r) => (filter === 'held' ? r.held : filter === 'open' ? !r.cand : true))
    .sort((a, b) => Number(!a.d.name.toLowerCase().startsWith(t)) - Number(!b.d.name.toLowerCase().startsWith(t)) || Number(!!a.cand) - Number(!!b.cand) || Number(b.held) - Number(a.held) || a.d.name.localeCompare(b.d.name));
  return { rows, sel: value ? SEAT_BY_ID[value] : undefined, names: Object.fromEntries(rows.map((r) => [r.d.state, r.region])) };
  };
  const { rows, sel } = away ? withJur(g0, jur!, build) : build();
  return (
    <div className="pt-seat" ref={ref}>
      <div className={`pt-seat-box ${disabled ? 'off' : ''}`}>
        <span className="pt-seat-ico" aria-hidden>⌕</span>
        <input
          className="pt-seat-input"
          placeholder={sel ? `${sel.name} (${STATE_NAMES[sel.state] ?? sel.state})` : 'Search for a seat…'}
          value={q}
          disabled={disabled}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && rows[0]) {
              onChange(rows[0].d.id);
              setQ('');
              setOpen(false);
            }
            if (e.key === 'Escape') setOpen(false);
          }}
          aria-label="Search for a seat"
        />
        {sel && !q && <b className="pt-seat-chosen">{sel.name}</b>}
        {value && (
          <button className="pt-seat-clear" onClick={() => onChange('')} aria-label="Clear seat" disabled={disabled}>
            ×
          </button>
        )}
      </div>
      {open && !disabled && (
        <div className="pt-seat-menu">
          <div className="pt-seat-filters">
            {(['all', 'held', 'open'] as const).map((f) => (
              <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
                {f === 'all' ? 'All Seats' : f === 'held' ? 'Held by Party' : 'No Candidate Yet'}
              </button>
            ))}
            <span className="tiny muted">{rows.length} seats</span>
          </div>
          <div className="pt-seat-list">
            {rows.slice(0, 60).map(({ d, held, cand, region }) => (
              <button
                key={d.id}
                className={`pt-seat-row ${d.id === value ? 'on' : ''}`}
                onClick={() => {
                  onChange(d.id);
                  setQ('');
                  setOpen(false);
                }}
              >
                <span className="pt-seat-dot" style={{ background: partyColor(g, g.seats[d.id]?.holder) }} />
                <span className="pt-seat-name">
                  <b>{d.name}</b>
                  <span className="tiny muted">{region}</span>
                </span>
                <span className="pt-seat-tags">
                  <span className="pt-tag" style={{ borderColor: partyColor(g, g.seats[d.id]?.holder), color: partyColor(g, g.seats[d.id]?.holder) }}>
                    {g.parties[g.seats[d.id]?.holder]?.short ?? 'IND'}
                  </span>
                  {held && <span className="pt-tag good">Held</span>}
                  {cand ? <span className="pt-tag muted">Candidate: {fullName(cand)}</span> : <span className="pt-tag open">Open</span>}
                </span>
              </button>
            ))}
            {!rows.length && <div className="small muted" style={{ padding: 10 }}>No seats match “{q}”.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

function ProtegeCard({ g, p, heir, onWiki, run }: { g: GameState; p: Person; heir: boolean; onWiki: () => void; run: (fn: (d: GameState) => unknown) => void }) {
  const me = g.people[g.player.personId];
  const [seat, setSeat] = useState(me.seatId && g.seats[me.seatId]?.candidates[me.party] !== me.id ? me.seatId : '');
  const jurs = protegeJurs(g);
  const [jur, setJur] = useState<JurId>(JUR.id);
  const abroad = protegeAbroad(g, p.id);
  const [confirm, setConfirm] = useState(false);
  const pos = protegePosition(g, p);
  const race = (g.preselections ?? []).find((c) => c.contenders.some((x) => x.personId === p.id));
  const pool = g.primary && !g.primary.done ? g.primary.races.find((r) => r.cands.some((c) => c.id === p.id) && r.cands.length > 1) : undefined;
  const nx = nextNight(g);
  const queued = queuedFor(g, p.id);
  const next = queued
    ? `Confirmed nominee for ${SEAT_BY_ID[queued.seatId]?.name ?? queued.seatId}: in the field when nominations open${nx ? ` on ${fmtDate(nx.open, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}`
    : pool
    ? `In the field for ${pool.name}: ${pool.cands.length} nominees, about ${Math.round((racePoll(g, pool)[p.id] ?? 0) * 100)}% in the branch poll. Pre-selection night ${fmtDate(g.primary!.date, { day: 'numeric', month: 'short' })}`
    : race
    ? `Preselection ballot for ${SEAT_BY_ID[race.seatId].name} (${fmtDate(race.ballotDate, { day: 'numeric', month: 'short', year: 'numeric' })})`
    : pos.candidate || (p.seatId && g.seats[p.seatId]?.memberId === p.id)
      ? `${SEAT_BY_ID[p.seatId!].name} at the next ${JUR.election}`
      : nx && !nominationsOpen(g) ? `Not preselected yet. Nominations for the ${nx.year} pre-selections open in January ${nx.year}` : 'Not preselected yet';
  const busy = protegeFree(g, p);
  const mentor = ACTIONS.find((a) => a.id === 'mentor')!;
  const sponsor = ACTIONS.find((a) => a.id === 'protegePresel')!;
  const mc = mentor.cost(g, {});
  const sc = sponsor.cost(g, { seat });
  const age = new Date(g.date).getFullYear() - p.born;
  const status = queued ? { cls: 'race', text: 'Confirmed nominee' } : pool || race ? { cls: 'race', text: pool ? 'In the pre-selection pool' : 'In a preselection race' } : pos.candidate ? { cls: 'cand', text: 'Candidate' } : pos.has ? { cls: 'mp', text: 'Elected' } : { cls: 'none', text: 'No seat yet' };
  const q = Math.round(p.quality);
  return (
    <div className={`pt-card ${heir ? 'heir' : ''}`}>
      <div className="pt-portrait">
        <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={120} rounded={12} />
        {heir && <span className="pt-heir">★ Heir</span>}
      </div>
      <div className="pt-body">
        <div className="pt-head">
          <div>
            <h3>
              <button className="pt-name" onClick={onWiki}>
                {fullName(p)}
              </button>
            </h3>
            <div className="pt-sub">
              <span className={`pt-status ${status.cls}`}>{status.text}</span>
              <span>Age {age}</span>
              <span>Mentored {p.mentored ?? 0}×</span>
            </div>
          </div>
          <div className="pt-quality" title={`Quality ${q}/10`}>
            <span className="tiny muted">Quality</span>
            <span className="pt-bar">
              <i style={{ width: `${q * 10}%` }} />
            </span>
            <b className="num">{q}/10</b>
          </div>
        </div>
        <dl className="pt-facts">
          <dt>Position</dt>
          <dd>{pos.text}</dd>
          <dt>Next Election</dt>
          <dd>{next}</dd>
          {abroad && (
            <>
              <dt data-noloc>{jurLabel(abroad.jur as JurId)}</dt>
              <dd data-noloc>{abroad.label}</dd>
            </>
          )}
        </dl>
        <details className="pt-hist">
          <summary>History ({p.history.length || 1})</summary>
          <ul>
            {[...p.history].slice(-6).reverse().map((h, i) => (
              <li key={i}>
                <span className="num muted">{new Date(h.date).getFullYear()}</span> {h.text}
              </li>
            ))}
            {!p.history.length && <li>{p.occupation}</li>}
          </ul>
        </details>
        <div className="pt-sponsor">
          <div className="pt-label">Sponsor for Preselection</div>
          {busy ? (
            <div className="pt-busy">{busy}.</div>
          ) : (
            <div className="pt-sponsor-row">
              {jurs.length > 1 && (
                <span className="seg-mini pt-jur" data-noloc>
                  {jurs.map((j) => (
                    <button key={j} className={jur === j ? 'on' : ''} onClick={() => { setJur(j); setSeat(''); }} title={`Put them up for a seat in the ${jurLabel(j)} parliament`}>{jurLabel(j)}</button>
                  ))}
                </span>
              )}
              <SeatPicker g={g} party={p.party} value={seat} onChange={setSeat} jur={jur} />
              <button className="btn sm primary" disabled={!seat} title={`${sc.hours} hours, ${sc.pc ?? 0} capital`} onClick={() => run((d) => (jur === JUR.id ? performAction(d, 'protegePresel', { person: p.id, seat }) : withRng(d, (rng) => nominateIn(d, rng, jur, seat, p.id))))}>
                Sponsor{seat ? ` (${sc.hours}h${sc.pc ? `, ${sc.pc} PC` : ''})` : ''}
              </button>
            </div>
          )}
        </div>
        <div className="pt-actions">
          <button className="btn sm primary" onClick={() => run((d) => performAction(d, 'mentor', { person: p.id }))} title={`${mc.hours} hours, ${mc.energy} energy`}>
            Mentor ({mc.hours}h)
          </button>
          {!heir && (
            <button className="btn sm" onClick={() => run((d) => setHeir(d, p.id))}>
              ★ Make Heir
            </button>
          )}
          <button className="btn sm" onClick={onWiki}>
            Details
          </button>
          <span style={{ flex: 1 }} />
          {confirm ? (
            <>
              <button className="btn sm danger" onClick={() => run((d) => dismissProtege(d, p.id))}>
                {pos.has ? 'Confirm Dismissal' : 'Dismiss: They Leave Politics'}
              </button>
              <button className="btn sm" onClick={() => setConfirm(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button className="btn sm danger-ghost" onClick={() => setConfirm(true)}>
              Dismiss
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
