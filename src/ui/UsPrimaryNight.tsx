// Primary night in America: the polls close, the counties and districts report, and the networks
// call the races. Shown as television coverage or as a results web page, for every race in the
// player's state that night (and the presidential contests).
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { US_STATE, US_STATE_NAMES } from '../data/us';
import { closeNight, type UsPRace, type UsPResult } from '../engine/usPrimary';
import { seasonsOf } from '../engine/primaries';
import { fmtDate } from '../engine/setup';
import { CandCards, DistrictMap, PresPrimaryMap, revealed } from './UsPrimaryCards';
import { houseAsRace } from './UsPrimaryResults';
import { partyColor } from './common';
import type { GameState } from '../engine/types';

type Item = { key: string; r: UsPRace; res?: UsPResult; label: string; states?: string[]; dels?: Record<string, number>; winner?: string };

function itemsOf(g: GameState): Item[] {
  const n = g.usPrim?.night;
  if (!n) return [];
  const out: Item[] = [];
  for (const id of n.raceIds) {
    const r = g.usPrim!.races.find((x) => x.id === id);
    if (!r) continue;
    if (r.office === 'president') {
      // tonight's states only
      const states = (r.contests ?? []).filter((k) => k.date === n.date || (n.pres ?? []).includes(k.label)).flatMap((k) => k.states);
      const by = Object.fromEntries(Object.entries(r.result?.by ?? {}).filter(([st]) => states.includes(st)));
      const pct: Record<string, number> = {};
      for (const b of Object.values(by)) for (const [k, v] of Object.entries(b)) pct[k] = (pct[k] ?? 0) + v / Math.max(1, Object.keys(by).length);
      const votes = Object.fromEntries(Object.entries(pct).map(([k, v]) => [k, Math.round((v / 100) * (r.result?.turnout ?? 1e6) * (states.length / 50))]));
      const top = Object.entries(pct).sort((a, b) => b[1] - a[1])[0]?.[0];
      out.push({ key: r.id, r, res: { pct, votes, turnout: 0, by }, label: `President · ${r.party === 'ALP' ? 'DEM' : 'REP'}`, states, dels: r.delegates, winner: top });
      continue;
    }
    const runoffNight = r.runoff?.result && r.runoff.date === n.date;
    const res = runoffNight ? r.runoff!.result : r.result;
    out.push({ key: r.id, r, res, label: `${r.office === 'senate' ? 'Senate' : r.office === 'governor' ? 'Governor' : r.name}${runoffNight ? ' runoff' : ''} · ${r.party === 'ALP' ? 'DEM' : 'REP'}`, winner: runoffNight ? r.runoff!.winner : r.runoff && !r.runoff.result ? undefined : r.winner });
  }
  const house = seasonsOf(g).flatMap((x) => x.races);
  for (const id of n.houseIds ?? []) {
    const pr = house.find((x) => x.id === id);
    if (!pr || out.some((x) => x.r.seatId === pr.seatId && x.r.party === pr.party)) continue;
    const { r, res } = houseAsRace(g, pr);
    out.push({ key: pr.id, r, res, label: `${pr.name} · ${pr.party === 'ALP' ? 'DEM' : 'REP'}`, winner: pr.order?.[0] });
  }
  // the player's own race first
  return out.sort((a, b) => Number(!!b.r.cands.some((c) => c.player)) - Number(!!a.r.cands.some((c) => c.player)));
}

/** When the decision desk calls a race: at once for a landslide, late for a close one. */
function callAt(it: Item) {
  if (!it.res || !it.winner) return 2;
  const v = Object.values(it.res.pct).sort((a, b) => b - a);
  const m = (v[0] ?? 0) - (v[1] ?? 0);
  return m > 25 ? 0.05 : m > 12 ? 0.3 : m > 6 ? 0.6 : m > 2.5 ? 0.85 : 1;
}

export function UsPrimaryNight() {
  const g = useStore((s) => s.game);
  const act = useStore((s) => s.act);
  const items = useMemo(() => (g ? itemsOf(g) : []), [g?.usPrim?.night]);
  const [view, setView] = useState<'tv' | 'web'>('tv');
  const [sel, setSel] = useState(0);
  const [t, setT] = useState(0);
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    if (!g?.usPrim?.night || speed === 0 || t >= 1) return;
    const id = setTimeout(() => setT((x) => Math.min(1, x + 0.012 * speed)), 250);
    return () => clearTimeout(id);
  }, [t, speed, g?.usPrim?.night]);
  if (!g || !g.usPrim?.night || !items.length) return null;
  const night = g.usPrim.night;
  const it = items[Math.min(sel, items.length - 1)];
  const close = US_STATE[night.st ?? '']?.close ?? 1200;
  const minutes = close + Math.round(t * 200);
  const clock = `${((Math.floor(minutes / 60) + 11) % 12) + 1}:${String(minutes % 60).padStart(2, '0')} ${Math.floor(minutes / 60) % 24 >= 12 ? 'PM' : 'AM'}`;
  const shown = (x: Item) => revealed(x.r, x.res, t);
  const isCalled = (x: Item) => t >= callAt(x);
  const cur = shown(it);
  const done = () => act((d) => closeNight(d));
  const pctIn = Math.round(cur.counted * 100);
  return (
    <div className="upn-scrim">
      <div className={`upn ${view}`}>
        <header className="upn-head">
          <div>
            <span className="upn-kick">{night.pres ? 'PRESIDENTIAL PRIMARIES' : 'PRIMARY NIGHT'}</span>
            <h2>{night.title}</h2>
            <small>{fmtDate(night.date)}</small>
          </div>
          <div className="upn-ctl">
            <div className="upn-seg">
              <button className={view === 'tv' ? 'on' : ''} onClick={() => setView('tv')}>TV Coverage</button>
              <button className={view === 'web' ? 'on' : ''} onClick={() => setView('web')}>Web Results</button>
            </div>
            <div className="upn-seg">
              {[0, 1, 3, 8].map((v) => (
                <button key={v} className={speed === v ? 'on' : ''} onClick={() => setSpeed(v)}>{v === 0 ? '❚❚' : `${v}×`}</button>
              ))}
              <button onClick={() => setT(1)}>Skip to results</button>
            </div>
            <div className="upn-clock" data-noloc>
              <b>{clock}</b>
              <small>ET</small>
            </div>
          </div>
        </header>
        <nav className="upn-tabs">
          {items.map((x, i) => {
            const s0 = shown(x);
            const lead = Object.entries(s0.pct).sort((a, b) => b[1] - a[1])[0];
            const c = x.r.cands.find((y) => y.id === lead?.[0]);
            return (
              <button key={x.key} className={i === sel ? 'on' : ''} onClick={() => setSel(i)} style={{ borderTopColor: partyColor(g, x.r.party) }}>
                <b>{x.label}</b>
                <small>
                  {s0.counted > 0 && c ? `${(c.name ?? '').split(' ').slice(-1)[0]} ${lead[1].toFixed(0)}%` : 'Awaiting results'}
                  {isCalled(x) ? ' ✓' : ''}
                </small>
              </button>
            );
          })}
        </nav>
        <div className="upn-body">
          <section className="upn-left">
            <div className="upn-title">
              <h3>
                {it.r.office === 'president' ? `${it.r.party === 'ALP' ? 'Democratic' : 'Republican'} presidential primaries` : `${US_STATE_NAMES[it.r.st] ?? it.r.st} ${it.r.office === 'house' ? it.r.name.replace(/^.*?'s /, '') + ' District' : it.r.office === 'senate' ? 'Senate' : 'Governor'}`}
                <span> {it.r.party === 'ALP' ? 'Democratic' : 'Republican'} primary</span>
              </h3>
              <div className="upn-ring" style={{ ['--p' as string]: `${pctIn}%` }}>
                <b>{pctIn}%</b>
                <small>in</small>
              </div>
            </div>
            <p className="upn-dek">
              {isCalled(it) && it.winner
                ? `${it.r.cands.find((c) => c.id === it.winner)?.name} wins${it.r.office === 'president' ? ' tonight' : ' the nomination'}. ${it.r.runoff && !it.r.runoff.result ? 'No one passed the threshold: a runoff follows.' : ''}`
                : cur.counted > 0
                  ? 'Too early to call.'
                  : 'The polls have closed. Waiting for the first results.'}
              {it.r.runoff && !it.r.runoff.result && cur.counted >= 1 ? ` The top two go to a runoff on ${fmtDate(it.r.runoff.date)}.` : ''}
            </p>
            <CandCards g={g} r={it.r} res={it.res} reveal={t} called={isCalled(it) ? it.winner : undefined} dels={t >= 1 ? it.dels : undefined} dark={view === 'tv'} />
          </section>
          <section className="upn-map">
            {it.r.office === 'president' ? <PresPrimaryMap r={it.r} res={t > 0 ? { ...it.res!, by: Object.fromEntries(Object.entries(it.res?.by ?? {}).filter(([st]) => shown(it).areas.has(st))) } : undefined} onlyStates={it.states} /> : <DistrictMap g={g} r={it.r} res={it.res} reveal={t} height={view === 'tv' ? 360 : 320} />}
            <div className="upn-key">
              {it.r.cands.filter((c) => it.res?.pct[c.id] !== undefined).slice(0, 6).map((c) => (
                <span key={c.id}>
                  <i style={{ background: c.color }} /> {c.name.split(' ').slice(-1)[0]}
                </span>
              ))}
              <span className="muted">Deeper colour: a bigger lead · grey: not yet reporting</span>
            </div>
          </section>
        </div>
        {view === 'tv' && (
          <div className="upn-ticker">
            <span className="upn-tk-h">PRIMARY RESULTS</span>
            <div className="upn-tk-run">
              {items.map((x) => {
                const s0 = shown(x);
                const top = Object.entries(s0.pct).sort((a, b) => b[1] - a[1]).slice(0, 2);
                return (
                  <span key={x.key}>
                    <b>{x.label}</b> {top.map(([k, v]) => `${(x.r.cands.find((c) => c.id === k)?.name ?? 'Other').split(' ').slice(-1)[0]} ${v.toFixed(1)}`).join(' · ') || 'no results'} {isCalled(x) ? '✓' : `(${Math.round(s0.counted * 100)}%)`}
                  </span>
                );
              })}
            </div>
          </div>
        )}
        <footer className="upn-foot">
          <span className="small muted">{t < 1 ? 'Results are coming in.' : 'All results are in.'}</span>
          <button className="btn primary" onClick={done}>
            {t < 1 ? 'Leave The Coverage' : 'Continue'}
          </button>
        </footer>
      </div>
    </div>
  );
}
