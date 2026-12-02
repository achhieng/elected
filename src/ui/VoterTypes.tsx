// Voter types, seat by seat and nationally: who lives in an electorate, how each group feels about the
// government, how much each likes the player's party, and a button to court them.
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Glyph } from './Glyph';
import { partyColor } from './common';
import { useSticky } from './useSticky';
import type { TipRows } from './TipLayer';
import { COURT_COOLDOWN, COURT_ENERGY, VOTER_TYPES, avgShares, courtVoters, ensureVoters, moodDrivers, partySupport, seatVoters } from '../engine/voterTypes';
import { player } from '../engine/helpers';
import type { GameState } from '../engine/types';

const daysSince = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 864e5;

type SortKey = 'size' | 'happy';
/** The groups in one seat, in the style of an Elected results table: share and support boxed, a bar
 *  in the party's colour, the month's change as a chip, and a button to court them. Sorted by size or
 *  by how happy they are with the player's party, either way round. */
export function SeatVoterTypes({ g, seatId }: { g: GameState; seatId: string }) {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [all, setAll] = useState(false);
  const [sort, setSort] = useSticky<SortKey>('voters.sort', 'size');
  const [desc, setDesc] = useSticky<boolean>('voters.desc', true);
  const me = player(g);
  const col = partyColor(g, me.party);
  const rows0 = useMemo(() => seatVoters(g, seatId), [g.date, g.voters?.courted?.[seatId], seatId, g.voters?.log?.length]);
  if (!rows0.length) return null;
  const rows = [...rows0].sort((a, b) => (desc ? 1 : -1) * (sort === 'size' ? b.share - a.share : b.support - a.support));
  const shown = all ? rows : rows.slice(0, 8);
  const pick = (k: SortKey) => {
    if (sort === k) setDesc(!desc);
    else {
      setSort(k);
      setDesc(true);
    }
  };
  const label = (k: SortKey) => (k === 'size' ? (sort === k && !desc ? 'Smallest' : 'Largest') : sort === k && !desc ? 'Least happy' : 'Happiest');
  const happiest = [...rows0].sort((a, b) => b.support - a.support)[0];
  const coldest = [...rows0].sort((a, b) => a.support - b.support)[0];
  return (
    <div className="sd-card vg">
      <div className="sd-title">Voter Groups</div>
      <div className="vg-top">
        <div className="vg-sum">
          <span className="pos">▲ {happiest.t.name} {Math.round(happiest.support)}</span>
          <span className="neg">▼ {coldest.t.name} {Math.round(coldest.support)}</span>
        </div>
        <div className="segctl vg-sort" role="group" aria-label="Sort voter groups">
          {(['size', 'happy'] as SortKey[]).map((k) => (
            <button key={k} className={sort === k ? 'on' : ''} onClick={() => pick(k)} aria-pressed={sort === k} title={sort === k ? 'Click again to reverse' : undefined}>
              {label(k)} {sort === k ? (desc ? '↓' : '↑') : ''}
            </button>
          ))}
        </div>
      </div>
      <div className="vg-head">
        <span>Group</span>
        <span>Share</span>
        <span>{g.parties[me.party]?.short ?? me.party} support</span>
        <span />
      </div>
      <ul className="vg-list">
        {shown.map((r) => {
          const cool = r.courted && daysSince(r.courted, g.date) < COURT_COOLDOWN;
          const chg = Math.round(r.trend * 10) / 10;
          const why = moodDrivers(g, r.t.id).slice(0, 6);
          const tip: TipRows = {
            fmt: 'n1',
            sections: [
              { h: `Mood towards the government: ${Math.round(r.mood)}`, rows: why.map((x) => [x.label, x.value] as [string, number]) },
              ...(r.local ? [{ h: 'Here, from courting', rows: [['Local goodwill', r.local] as [string, number]] }] : []),
            ],
          };
          return (
            <li key={r.t.id} className="vg-row" style={{ ['--c' as string]: col }} data-tip-title={`${r.t.name}: ${r.share.toFixed(0)}% of voters here`} data-tip={`${Math.abs(r.vsAvg) >= 3 ? (r.vsAvg > 0 ? 'More of them here than in most seats. ' : 'Fewer of them here than in most seats. ') : ''}How they feel is set by the government's laws, taxes, programs and Budget; courting adds goodwill in this seat only.`} data-tip-rows={JSON.stringify(tip)}>
              <span className="vg-ico"><Glyph name={r.t.glyph} size={12} /></span>
              <span className="vg-name">{r.t.name}</span>
              <span className={`vg-share ${Math.abs(r.vsAvg) >= 3 ? (r.vsAvg > 0 ? 'hi' : 'lo') : ''}`}>{r.share.toFixed(0)}%</span>
              <span className="vg-sup">
                <i style={{ width: `${r.support}%` }} />
                <b>{Math.round(r.support)}</b>
                {r.local >= 0.5 && <em className="vg-loc">+{Math.round(r.local)}</em>}
                {Math.abs(chg) >= 0.1 && <small className={chg > 0 ? 'up' : 'down'}>{chg > 0 ? '▲' : '▼'}</small>}
              </span>
              <button
                className={`vg-court ${cool ? 'done' : ''}`}
                disabled={!!cool || g.player.energy < COURT_ENERGY}
                aria-label={cool ? `Courted ${r.t.name}` : `Court ${r.t.name}`}
                data-tip-title={cool ? 'Courted' : `Court ${r.t.name}`}
                data-tip={cool ? `You courted them here ${Math.round(daysSince(r.courted!, g.date))} days ago. Try again in ${Math.max(1, Math.round(COURT_COOLDOWN - daysSince(r.courted!, g.date)))} days.` : `A local event for them (${COURT_ENERGY} energy): a lift for your party in this seat and goodwill with the group here. It does not change how they feel about the government.`}
                onClick={() => {
                  const out = act((d) => courtVoters(d, seatId, r.t.id));
                  if (typeof out === 'string') toast(out);
                }}
                data-sfx="stamp"
              >
                {cool ? '✓' : '+'}
              </button>
            </li>
          );
        })}
      </ul>
      {rows.length > 8 && (
        <button className="st-link tiny" onClick={() => setAll(!all)}>
          {all ? 'Show eight' : `Show all ${rows.length} groups`}
        </button>
      )}
      <div className="vg-foot">Support for your party out of 100; hover a group for what is moving it. Policies, taxes and the Budget set the mood everywhere; <b>+</b> courts a group in this seat only.</div>
    </div>
  );
}

/** The country's voter types over time, like a polling chart, with the latest reasons. */
export function VoterTypesPanel({ g }: { g: GameState }) {
  const v = ensureVoters(g);
  const me = player(g);
  const avg = avgShares();
  const [hot, setHot] = useState<string | null>(null);
  // with one reading so far, draw it flat across so there is something to see
  const hist0 = v.hist.length ? v.hist : [{ date: g.date, mood: v.mood }];
  const hist = hist0.length === 1 ? [hist0[0], { date: g.date, mood: v.mood }] : hist0;
  const W = 640;
  const H = 300;
  const x = (i: number) => 20 + (hist.length < 2 ? 0 : (i / (hist.length - 1)) * (W - 40));
  const y = (m: number) => H - 14 - ((m - 10) / 80) * (H - 28);
  const rows = [...VOTER_TYPES].sort((a, b) => (v.mood[b.id] ?? 50) - (v.mood[a.id] ?? 50));
  const col = partyColor(g, me.party);
  return (
    <div className="vtp">
      <div className="vtp-grid">
        <svg viewBox={`0 0 ${W} ${H}`} className="ty-chart" role="img" aria-label="How each voter type feels about the government">
          {Array.from({ length: 9 }, (_, i) => <line key={i} x1={20} x2={W - 20} y1={y(10 + i * 10)} y2={y(10 + i * 10)} className="ty-grid" />)}
          <line x1={20} x2={W - 20} y1={y(50)} y2={y(50)} stroke="#999" strokeDasharray="3 3" />
          {VOTER_TYPES.map((t) => {
            const d = hist.map((h, i) => `${i ? 'L' : 'M'} ${x(i).toFixed(1)} ${y(h.mood[t.id] ?? 50).toFixed(1)}`).join(' ');
            const on = hot === t.id;
            const last = hist[hist.length - 1].mood[t.id] ?? 50;
            return (
              <g key={t.id} onMouseEnter={() => setHot(t.id)} onMouseLeave={() => setHot(null)}>
                <path d={d} fill="none" stroke={on ? col : '#1a1a1a'} strokeOpacity={hot ? (on ? 1 : 0.12) : 0.35} strokeWidth={on ? 2.6 : 1.3} />
                <circle cx={x(hist.length - 1)} cy={y(last)} r={on ? 4.5 : 3} fill="#fff" stroke={on ? col : '#1a1a1a'} strokeOpacity={hot && !on ? 0.2 : 0.8} strokeWidth={1.5} />
              </g>
            );
          })}
          <text x={22} y={y(50) - 4} className="ty-ax">50: neutral on the government</text>
        </svg>
        <ul className="vtp-list">
          <li className="vtp-h tiny muted"><span /><span>Group</span><span>Avg share</span><span>Mood</span><span>{g.parties[me.party]?.short ?? me.party}</span></li>
          {rows.map((t) => {
            const m = v.mood[t.id] ?? 50;
            const past = hist.length > 3 ? hist[hist.length - 4].mood[t.id] : m;
            return (
              <li key={t.id} className={`vtp-row ${hot === t.id ? 'hot' : ''}`} onMouseEnter={() => setHot(t.id)} onMouseLeave={() => setHot(null)}>
                <span className="ty-ico"><Glyph name={t.glyph} size={13} /></span>
                <span className="vt-name">{t.name}</span>
                <span className="num">{avg[t.id].toFixed(1)}%</span>
                <span className="vtp-mood">
                  <i style={{ width: `${m}%` }} />
                  <b>{Math.round(m)}</b>
                  {Math.abs(m - past) >= 0.3 && <small className={m > past ? 'up' : 'down'}>{m > past ? '▲' : '▼'}</small>}
                </span>
                <span className="num">{Math.round(partySupport(g, t.id, me.party))}%</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="section-title" style={{ marginTop: 12 }}>What Moved Them</div>
      {v.log.length ? (
        <ul className="vtp-log">
          {v.log.slice(0, 8).map((l, i) => (
            <li key={i}>
              <b>{l.title}</b> <span className="tiny muted">{l.date}</span>
              <span className="vtp-fx">
                {Object.entries(l.fx)
                  .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
                  .slice(0, 6)
                  .map(([id, d]) => (
                    <span key={id} className={d > 0 ? 'pos' : 'neg'}>
                      {d > 0 ? '▲' : '▼'} {VOTER_TYPES.find((t) => t.id === id)?.name}
                    </span>
                  ))}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="tiny muted">No laws have passed yet this term. When one does, the groups it helps or hurts show here.</p>
      )}
      <p className="tiny muted">Mood is how each group feels about the government (50 is neutral). It follows the laws passed, prices, jobs and wages, and settles towards how well the governing party's views fit the group.</p>
    </div>
  );
}
