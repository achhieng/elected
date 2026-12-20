// The local election night. When the councils have been counted the player is asked how to follow
// it: on Elected TV (the count coming in, councils declared and changing hands, the panel on what it
// means), in the Elected Times (the full result, gains and losses, the analysis), or not at all.
// Both can be opened again later from the Local Elections screen, for any result in the record.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { partyColor } from './common';
import { Avatar } from './Avatar';
import { LogoMark } from './Logo';
import { abbr } from './SeatCard';
import { inkOn } from './listMap';
import { JUR } from '../engine/jur';
import { fmtDate } from '../engine/setup';
import { localAnalysis, type LocalAnalysis, type LocalRow } from '../engine/localElections';
import { LOCAL_GEO } from '../data/nordicLocal';
import { NORDIC_WORDS, type NordicId } from '../data/nordic';
import { pundit, spokesperson, type Speaker } from '../screens/nightTalk';
import { Ticker, type TickerItem } from '../screens/ElectionNight';
import type { GameState } from '../engine/types';

const nm = (g: GameState, p: string) => (p === 'OTH' ? 'Others' : g.parties[p]?.short ?? p);
const ab = (g: GameState, p: string) => (p === 'OTH' ? 'OTH' : abbr(g, p));
const sg = (x: number, d = 1) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(d)}`;
const sgn = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x).toLocaleString()}`;
const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
};

/** A tier of councils with a part of the vote counted: early figures lean, and settle as the count goes on. */
export function localCountAt(rows: LocalRow[], f: number, seed: string): LocalRow[] {
  if (f >= 1) return rows;
  const k = Math.pow(1 - f, 1.4);
  const raw = rows.map((r) => Math.max(0.05, r.pct + ((hash(seed + r.party) % 2001) / 1000 - 1) * Math.min(3.5, 0.6 + r.pct * 0.14) * k));
  const sum = raw.reduce((a, b) => a + b, 0) || 1;
  const tot = rows.reduce((a, r) => a + r.pct, 0);
  const done = Math.pow(f, 1.1);
  return rows
    .map((r, i) => {
      const pct = (raw[i] / sum) * tot;
      const was = r.dPct === undefined ? undefined : r.pct - r.dPct;
      return { ...r, pct, dPct: was === undefined ? undefined : pct - was, seats: Math.round(r.seats * done), dSeats: r.dSeats === undefined ? undefined : Math.round(r.dSeats * done) };
    })
    .sort((a, b) => (a.party === 'OTH' ? 1 : b.party === 'OTH' ? -1 : b.pct - a.pct));
}
/** When each council on the map declares, as a share of the count. */
const declareAt = (seed: string, k: number) => 0.06 + 0.9 * ((hash(`${seed}|m${k}`) % 1000) / 1000);

// ---------------------------------------------------------------- the prompt
export function LocalNightPrompt() {
  const g = useStore((s) => s.game);
  const view = useStore((s) => s.localView);
  const show = useStore((s) => s.showLocalNight);
  const id = JUR.nordic as NordicId | undefined;
  if (!g || !g.localNight || view || !id || !g.local?.history[g.localNight.at]) return null;
  if (g.partyRoom || g.debate || g.divisions || g.night) return null;
  const res = g.local.history[g.localNight.at];
  const W = NORDIC_WORDS[id];
  return (
    <div className="scrim popup-scrim">
      <div className="watch-card" role="dialog" aria-modal="true" aria-labelledby="ln-title" data-noloc>
        <div className="watch-head" style={{ background: '#0a4fa8' }}>
          <LogoMark size={40} />
          <div>
            <div className="watch-kicker">{JUR.name} · {fmtDate(res.date)}</div>
            <h2 id="ln-title">Local Election Night</h2>
          </div>
        </div>
        <div className="watch-body">
          <p>
            Polls have closed in the {W.local}. Every {W.municipal} and {W.county} is being counted tonight: {res.municipal.seats.toLocaleString()} councillors in all.
          </p>
          <p className="small muted">
            Watch the count on Elected TV, with the councils as they declare and the panel on what it means; read the full result and the analysis in the Elected Times; or skip it and find the result in your inbox.
          </p>
        </div>
        <div className="watch-foot ln-foot">
          <button className="btn" onClick={() => show(null)}>Skip</button>
          <button className="btn" onClick={() => show('times')}>Read The Elected Times</button>
          <button className="btn primary" onClick={() => show('tv')} autoFocus>Watch On Elected TV</button>
        </div>
      </div>
    </div>
  );
}

export function LocalNightView() {
  const g = useStore((s) => s.game);
  const view = useStore((s) => s.localView);
  const show = useStore((s) => s.showLocalNight);
  const A = useMemo(() => (g && view ? localAnalysis(g, view.at) : undefined), [g?.local?.history.length, view?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!g || !view || !A) return null;
  return view.mode === 'tv'
    ? <LocalTv g={g} A={A} at={view.at} onTimes={() => show('times', view.at)} onClose={() => show(null)} />
    : <LocalTimes g={g} A={A} at={view.at} onTv={() => show('tv', view.at)} onClose={() => show(null)} />;
}

// ---------------------------------------------------------------- shared graphics
/** The municipal map, coloured by the largest party; councils not yet declared stay grey. */
function MuniMap({ g, at, f, seed, mode, flips, onHover }: { g: GameState; at: number; f: number; seed: string; mode: 'winner' | 'flips'; flips: Set<number>; onHover?: (k: number | null) => void }) {
  const id = JUR.nordic as NordicId;
  const geo = LOCAL_GEO[id];
  const res = g.local?.history[at];
  if (!geo || !res?.munis) return null;
  return (
    <svg viewBox={`0 0 ${geo.width} ${geo.height}`} className="ln-map" role="img" aria-label="The councils, by largest party">
      {geo.munis.map((m, k) => {
        const on = f >= 1 || declareAt(seed, k) <= f;
        const col = partyColor(g, res.munis![k] ?? m.w);
        const flip = flips.has(k);
        const fill = !on ? '#dfe4e8' : mode === 'flips' && !flip ? `color-mix(in srgb, ${col} 22%, #fff)` : col;
        return <path key={k} d={m.d} fill={fill} stroke="#fff" strokeWidth={0.35} onMouseEnter={() => onHover?.(k)} onMouseLeave={() => onHover?.(null)} />;
      })}
      {geo.munis.map((m, k) => (flips.has(k) && (f >= 1 || declareAt(seed, k) <= f) ? <path key={`f${k}`} d={m.d} fill="none" stroke="#121212" strokeWidth={mode === 'flips' ? 1.1 : 0.8} pointerEvents="none" /> : null))}
    </svg>
  );
}

/** The share of the vote as tall bars, with the change on last time under each. */
function ShareBars({ g, rows }: { g: GameState; rows: LocalRow[] }) {
  const max = Math.max(...rows.map((r) => r.pct), 10);
  return (
    <div className="ln-bars">
      {rows.map((r) => {
        const col = partyColor(g, r.party);
        return (
          <div key={r.party} className="ln-bar" title={nm(g, r.party)}>
            <b className="num">{r.pct.toFixed(1)}</b>
            <span className="ln-bar-col"><i style={{ height: `${(r.pct / max) * 100}%`, background: col }} /></span>
            <em style={{ background: col, color: inkOn(col) }}>{ab(g, r.party)}</em>
            <small className={`num ${r.dPct === undefined ? '' : r.dPct >= 0 ? 'up' : 'down'}`}>{r.dPct === undefined ? 'new' : `${r.dPct >= 0 ? '▲' : '▼'} ${Math.abs(r.dPct).toFixed(1)}`}</small>
          </div>
        );
      })}
    </div>
  );
}

/** Councillors won and lost: a bar each way from the middle. */
function GainLoss({ g, rows }: { g: GameState; rows: LocalRow[] }) {
  const list = rows.filter((r) => r.party !== 'OTH');
  const max = Math.max(...list.map((r) => Math.abs(r.dSeats ?? 0)), 1);
  return (
    <div className="ln-gl">
      <div className="ln-gl-h"><span>Losses</span><span>Councillors</span><span>Gains</span></div>
      {[...list].sort((a, b) => (b.dSeats ?? 0) - (a.dSeats ?? 0)).map((r) => {
        const d = r.dSeats;
        const col = partyColor(g, r.party);
        return (
          <div key={r.party} className="ln-gl-row">
            <span className="ln-gl-l">{d !== undefined && d < 0 && <i style={{ width: `${(Math.abs(d) / max) * 100}%`, background: col }} />}{d !== undefined && d < 0 && <b className="num down">{sgn(d)}</b>}</span>
            <span className="ln-gl-n"><em style={{ background: col, color: inkOn(col) }}>{ab(g, r.party)}</em>{nm(g, r.party)}<small className="num">{r.seats.toLocaleString()}</small></span>
            <span className="ln-gl-r">{d === undefined ? <b className="num">new: {r.seats.toLocaleString()}</b> : d >= 0 ? <><i style={{ width: `${(d / max) * 100}%`, background: col }} /><b className="num up">{sgn(d)}</b></> : null}</span>
          </div>
        );
      })}
    </div>
  );
}

const titled = (sp: Speaker | undefined, side: string): Speaker | undefined => (sp ? { ...sp, title: `${sp.title}, ${side}` } : undefined);
function useSpeakers(g: GameState): Record<LocalAnalysis['quotes'][number]['who'], Speaker> {
  return useMemo(
    () => ({
      analyst: pundit(g, 'analyst', 'Election Analyst'),
      editor: pundit(g, 'editor', 'Political Editor'),
      local: pundit(g, 'localgov', 'Local Government Reporter'),
      gov: titled(spokesperson(g, 'gov'), 'for the government') ?? pundit(g, 'govspeak', 'Government Spokesperson', g.government.party),
      opp: titled(spokesperson(g, 'opp'), 'for the opposition') ?? pundit(g, 'oppspeak', 'Opposition Spokesperson'),
    }),
    [g.settings.seed, g.government.pmId, g.government.oppLeaderId], // eslint-disable-line react-hooks/exhaustive-deps
  );
}

// ---------------------------------------------------------------- Elected TV
type Stage = 'map' | 'share' | 'seats' | 'regional';
const SPEEDS = [0, 1, 5, 20];

function LocalTv({ g, A, at, onTimes, onClose }: { g: GameState; A: LocalAnalysis; at: number; onTimes: () => void; onClose: () => void }) {
  const id = JUR.nordic as NordicId;
  const geo = LOCAL_GEO[id];
  const res = g.local!.history[at];
  const hasMap = !!(geo && res.munis);
  const seed = `${g.settings.seed}|${A.date}`;
  const [f, setF] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [stage, setStage] = useState<Stage>(hasMap ? 'map' : 'share');
  const [hover, setHover] = useState<number | null>(null);
  const sp = useRef(speed);
  sp.current = speed;
  useEffect(() => {
    const t = setInterval(() => setF((x) => (x >= 1 || !sp.current ? x : Math.min(1, x + 0.0011 * sp.current))), 100);
    return () => clearInterval(t);
  }, []);
  const speakers = useSpeakers(g);
  const flipSet = useMemo(() => new Set(A.flips.map((x) => x.i)), [A]);
  const flipBy = useMemo(() => Object.fromEntries(A.flips.map((x) => [x.i, x])), [A]);
  const started = f > 0.015;
  const muni = useMemo(() => localCountAt(A.municipal, f, seed), [A, f, seed]);
  const regional = useMemo(() => localCountAt(A.regional, f, `${seed}|r`), [A, f, seed]);
  const mins = Math.round(f * 300);
  const clock = `${String((20 + Math.floor(mins / 60)) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

  // the councils as they declare: the map's councils, then the big councils and who leads them
  const calls = useMemo(() => {
    const out: { at: number; key: string; party: string; text: string; flip?: boolean; quiet?: boolean }[] = [];
    if (hasMap)
      geo!.munis.forEach((m, k) => {
        const w = res.munis![k] ?? m.w;
        const fl = flipBy[k];
        const what = id === 'dk' ? 'mayoralty' : 'council';
        out.push({ at: declareAt(seed, k), key: `m${k}`, party: w, flip: !!fl, quiet: !m.n && !fl, text: m.n ? (fl ? `${m.n}: ${nm(g, w)} gain from ${nm(g, fl.from)}` : `${m.n}: ${nm(g, w)} largest party`) : fl ? `${nm(g, w)} take a ${what} from ${nm(g, fl.from)}` : `${nm(g, w)} hold a ${what}` });
      });
    A.offices.forEach((o, k) => out.push({ at: 0.5 + (0.45 * (k + 1)) / (A.offices.length + 1), key: `o${k}`, party: o.party, flip: !!o.was, text: o.was ? `${o.area}: the ${o.office.toLowerCase()} goes from ${nm(g, o.was)} to ${nm(g, o.party)} (${o.name})` : /^[a-z]/.test(o.name) ? `${o.area}: ${o.office.toLowerCase()} ${o.name} (${nm(g, o.party)})` : `${o.area}: ${o.name} (${nm(g, o.party)}), ${o.office.toLowerCase()}` }));
    return out.sort((a, b) => a.at - b.at);
  }, [A, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const made = calls.filter((c) => c.at <= f || f >= 1);
  const declared = hasMap ? geo!.munis.filter((_, k) => f >= 1 || declareAt(seed, k) <= f).length : 0;
  const flipsNow = A.flips.filter((x) => f >= 1 || declareAt(seed, x.i) <= f);
  const quotes = A.quotes.filter((_, i) => f >= Math.min(0.92, 0.12 + i * (0.8 / Math.max(1, A.quotes.length))));
  const quote = quotes[quotes.length - 1];
  const who = quote ? speakers[quote.who] : undefined;
  const ticker: TickerItem[] = useMemo(() => {
    const items: TickerItem[] = [];
    if (f >= 1) items.push({ id: 'final', text: A.headline, breaking: true });
    for (const c of [...made].reverse().filter((c) => c.flip).slice(0, 12)) items.push({ id: c.key, text: c.text, breaking: true });
    for (const q of [...quotes].reverse()) items.push({ id: `q${A.quotes.indexOf(q)}`, text: q.text, breaking: false });
    if (!items.length) items.push({ id: 'open', text: `Polls have closed in the ${NORDIC_WORDS[id].local}. Counting is under way in every council`, breaking: false });
    return items;
  }, [made.length, quotes.length, f >= 1]); // eslint-disable-line react-hooks/exhaustive-deps

  const lead = muni.filter((r) => r.party !== 'OTH')[0];
  const tiles = muni.filter((r) => r.party !== 'OTH').slice(0, 9);
  const hov = hover !== null && geo ? geo.munis[hover] : undefined;
  const hovOn = hover !== null && (f >= 1 || declareAt(seed, hover) <= f);
  const STAGES: [Stage, string][] = [...(hasMap ? [['map', 'Councils'] as [Stage, string]] : []), ['share', 'Vote Share'], ['seats', 'Gains And Losses'], ['regional', id === 'kh' ? 'Provinces' : 'Regions']];
  return (
    <div className="ln en light" data-noloc>
      <header className="ln-top">
        <div className="ln-brand">
          <LogoMark size={44} />
          <div>
            <b>Elected</b>
            <small>Local election night {A.date.slice(0, 4)} · {JUR.name}</small>
          </div>
        </div>
        <div className="ln-ctl">
          <span className="ln-seg">
            {SPEEDS.map((s) => (
              <button key={s} className={speed === s ? 'on' : ''} onClick={() => setSpeed(s)} aria-label={s ? `${s}× speed` : 'Pause'}>{s ? `${s}×` : '❙❙'}</button>
            ))}
          </span>
          <button className="ln-btn" onClick={() => setF(1)}>Skip To The Result</button>
          <button className="ln-btn" onClick={onTimes}>Web Page Results</button>
          <button className="ln-btn gold" onClick={onClose}>Close ›</button>
        </div>
      </header>
      <div className="ln-mid">
        <aside className="ln-panel">
          <h4>{hasMap ? `Councils Declared (${declared} of ${geo!.munis.length})` : 'Declarations'}</h4>
          {hasMap && (
            <div className="ln-changed">
              <b className="num">{flipsNow.length}</b>
              <span>changed hands so far</span>
            </div>
          )}
          <div className="ln-calls">
            {[...made].reverse().filter((c) => !c.quiet).slice(0, 60).map((c) => (
              <div key={c.key} className={`ln-call ${c.flip ? 'flip' : ''}`}>
                <i style={{ background: partyColor(g, c.party) }} />
                <span>{c.text}</span>
                {c.flip && <em>GAIN</em>}
              </div>
            ))}
            {!made.some((c) => !c.quiet) && <small className="ln-wait">{started ? 'No council has declared yet.' : 'Polls have just closed.'}</small>}
          </div>
        </aside>
        <main className="ln-stage">
          <div className="ln-tabs">
            {STAGES.map(([s, l]) => (
              <button key={s} className={stage === s ? 'on' : ''} onClick={() => setStage(s)}>{l}</button>
            ))}
          </div>
          <div className="ln-kicker">
            {stage === 'regional' ? A.tierNames.regional : stage === 'map' ? (id === 'dk' ? 'Largest party in each municipality' : 'Largest party in each municipality') : A.tierNames.municipal}
            <b>{f >= 1 ? 'Final' : `${(f * 100).toFixed(0)}% counted`}</b>
          </div>
          {!started ? (
            <div className="ln-await">Awaiting the first results</div>
          ) : stage === 'map' && hasMap ? (
            <div className="ln-mapwrap">
              <MuniMap g={g} at={at} f={f} seed={seed} mode="winner" flips={flipSet} onHover={setHover} />
              {hov && (
                <div className="ln-tip">
                  <b>{hov.n || 'Municipality'}</b>
                  {hovOn ? (
                    <>
                      <span><i style={{ background: partyColor(g, res.munis![hover!] ?? hov.w) }} />{nm(g, res.munis![hover!] ?? hov.w)} largest party</span>
                      {flipBy[hover!] && <small>Gain from {nm(g, flipBy[hover!].from)}</small>}
                    </>
                  ) : (
                    <small>Not yet declared</small>
                  )}
                </div>
              )}
              <div className="ln-maplegend">
                {Object.entries(made.filter((c) => c.key[0] === 'm').reduce<Record<string, number>>((a, c) => ((a[c.party] = (a[c.party] ?? 0) + 1), a), {}))
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 8)
                  .map(([p, n]) => (
                    <span key={p}><i style={{ background: partyColor(g, p) }} />{nm(g, p)} <b className="num">{n}</b></span>
                  ))}
                <span><i className="ln-outline" />Changed hands</span>
              </div>
            </div>
          ) : stage === 'seats' ? (
            <GainLoss g={g} rows={muni} />
          ) : (
            <ShareBars g={g} rows={stage === 'regional' ? regional : muni} />
          )}
        </main>
        <aside className="ln-panel ln-right">
          <h4>Vote Share ({f >= 1 ? 'Final' : `${(f * 100).toFixed(0)}% Counted`})</h4>
          <div className="ln-votes">
            {(started ? muni : A.municipal.map((r) => ({ ...r, pct: 0, dPct: undefined, seats: 0 }))).map((r) => (
              <div key={r.party} className="ln-vrow">
                <i style={{ background: partyColor(g, r.party) }} />
                <span>{nm(g, r.party)}</span>
                <small className="num">{started ? r.seats.toLocaleString() : ''}</small>
                <b className="num">{started ? r.pct.toFixed(1) : '–'}</b>
                <em className={`num ${r.dPct === undefined ? '' : r.dPct >= 0 ? 'up' : 'down'}`}>{r.dPct === undefined ? '' : sg(r.dPct)}</em>
              </div>
            ))}
          </div>
          {f >= 1 && (
            <div className="ln-means">
              <h4>What It Means</h4>
              {A.points.slice(0, 4).map((p) => (
                <p key={p.h}><b>{p.h}.</b> {p.text}</p>
              ))}
              <button className="ln-btn" onClick={onTimes}>The full analysis in the Elected Times ›</button>
            </div>
          )}
        </aside>
      </div>
      <div className="ln-lower">
        <div className="ln-tiles">
          <div className="ln-tiles-row">
          {tiles.map((r) => {
            const col = partyColor(g, r.party);
            return (
              <div key={r.party} className="ln-tile" style={{ background: col, color: inkOn(col) }}>
                <small>{ab(g, r.party)}</small>
                <b className="num">{started ? r.seats.toLocaleString() : 0}</b>
                {started && r.dSeats !== undefined && r.dSeats !== 0 && <em className="num">{sgn(r.dSeats)}</em>}
              </div>
            );
          })}
          </div>
          <div className="ln-tile-foot"><b>Councillors</b><span className="num">{A.seats.municipal.toLocaleString()} to be elected</span></div>
        </div>
        <div className="ln-third">
          {who && quote ? (
            <>
              <div className="ln-face">{who.avatar ? <Avatar spec={who.avatar} party={who.party ? partyColor(g, who.party) : '#33475b'} size={62} rounded="circle" /> : null}</div>
              <div className="ln-quote">
                <q>{quote.text}</q>
                <div><b>{who.name}</b><small>{who.title}</small></div>
              </div>
            </>
          ) : (
            <div className="ln-quote"><q>{lead && started ? `The early count has ${nm(g, lead.party)} ahead on ${lead.pct.toFixed(1)}%.` : 'Polls have closed. The first councils are expected to declare shortly.'}</q></div>
          )}
        </div>
        <div className="ln-clock">
          <small>ELECTED</small>
          <b className="num">{clock}</b>
          <span>{JUR.name.toUpperCase()} VOTES</span>
        </div>
      </div>
      <div className="ln-strip">
        <div className="ln-strip-l"><b className="num">{(f * 100).toFixed(0)}%</b><small>COUNTED</small></div>
        <div className="ln-strip-bar">
          {started && muni.map((r) => {
            const col = partyColor(g, r.party);
            return (
              <span key={r.party} style={{ width: `${r.pct}%`, background: col, color: inkOn(col) }} title={`${nm(g, r.party)} ${r.pct.toFixed(1)}%`}>
                {r.pct >= 4 ? `${ab(g, r.party)} ${r.pct.toFixed(1)}` : ''}
              </span>
            );
          })}
        </div>
      </div>
      <Ticker items={ticker} />
    </div>
  );
}

// ---------------------------------------------------------------- the Elected Times
function TierResults({ g, rows, total, name }: { g: GameState; rows: LocalRow[]; total: number; name: string }) {
  const max = Math.max(...rows.map((r) => r.pct), 1);
  return (
    <div className="tt-seat-box ln-tier">
      <div className="tt-seat-in">
        <span>{name}</span>
        <span><b>FINAL RESULTS</b> <small>ETT</small></span>
      </div>
      <table className="tt-res">
        <thead>
          <tr>
            <th>Party</th>
            <th className="r">Pct.</th>
            <th className="r">Change</th>
            <th />
            <th className="r">Councillors</th>
            <th className="r">Change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const col = partyColor(g, r.party);
            return (
              <tr key={r.party}>
                <td>
                  <span className="tt-cand">
                    <i className="tt-cbar" style={{ background: col }} />
                    <em className="ln-letter" style={{ background: col, color: inkOn(col) }}>{ab(g, r.party)}</em>
                    <span>{r.party === 'OTH' ? 'Others and local lists' : g.parties[r.party]?.name ?? r.party}</span>
                  </span>
                </td>
                <td className="r num"><b>{r.pct.toFixed(1)}{i === 0 ? '%' : ''}</b></td>
                <td className={`r num ${r.dPct === undefined ? 'ln-new' : r.dPct >= 0 ? 'ln-up' : 'ln-down'}`}>{r.dPct === undefined ? 'new' : sg(r.dPct)}</td>
                <td className="tt-pbar"><i style={{ width: `${(r.pct / max) * 100}%`, background: col }} /></td>
                <td className="r num">{r.seats.toLocaleString()}</td>
                <td className={`r num ${r.dSeats === undefined ? 'ln-new' : r.dSeats >= 0 ? 'ln-up' : 'ln-down'}`}>{r.dSeats === undefined ? 'new' : sgn(r.dSeats)}</td>
              </tr>
            );
          })}
          <tr className="tt-tot">
            <td colSpan={4}>Total</td>
            <td className="r num">{total.toLocaleString()}</td>
            <td />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function LocalTimes({ g, A, at, onTv, onClose }: { g: GameState; A: LocalAnalysis; at: number; onTv: () => void; onClose: () => void }) {
  const id = JUR.nordic as NordicId;
  const geo = LOCAL_GEO[id];
  const res = g.local!.history[at];
  const hasMap = !!(geo && res.munis);
  const [mode, setMode] = useState<'winner' | 'flips'>('winner');
  const [hover, setHover] = useState<number | null>(null);
  const speakers = useSpeakers(g);
  const flipSet = useMemo(() => new Set(A.flips.map((x) => x.i)), [A]);
  const flipBy = useMemo(() => Object.fromEntries(A.flips.map((x) => [x.i, x])), [A]);
  const tally: Record<string, { n: number; g: number; l: number }> = {};
  (res.munis ?? []).forEach((w) => ((tally[w] ??= { n: 0, g: 0, l: 0 }).n += 1));
  for (const x of A.flips) {
    (tally[x.to] ??= { n: 0, g: 0, l: 0 }).g += 1;
    (tally[x.from] ??= { n: 0, g: 0, l: 0 }).l += 1;
  }
  const hov = hover !== null && geo ? geo.munis[hover] : undefined;
  const go = (anchor: string) => document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <div className="ln-web" data-noloc>
      <div className="tt">
        <header className="tt-mast">
          <div className="tt-mast-row">
            <span className="tt-sec">LOCAL ELECTIONS</span>
            <h1 className="tt-logo">The Elected Times</h1>
            <span className="tt-date">{fmtDate(A.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
          </div>
          <nav className="tt-nav">
            <button className="on" onClick={() => go('ln-results')}>Results</button>
            <button onClick={() => go('ln-gains')}>Gains And Losses</button>
            <button onClick={() => go('ln-analysis')}>Analysis</button>
            <button onClick={() => go('ln-councils')}>Councils</button>
            <span className="grow" />
            <button className="ln-navbtn" onClick={onTv}>Watch On Elected TV</button>
            <button className="ln-navbtn dark" onClick={onClose}>Close ✕</button>
          </nav>
        </header>
        <main className="tt-main">
          <div className="tt-live ln-final"><b>FINAL RESULT</b><span>{A.label.replace(/^\d{4} /, '').replace(/^./, (c) => c.toUpperCase())} · {A.seats.municipal.toLocaleString()} councillors elected</span></div>
          <h2 className="tt-h1">{A.headline}</h2>
          <p className="tt-dek">{A.dek}</p>

          <section id="ln-results" className={`ln-res ${hasMap ? '' : 'nomap'}`}>
            {hasMap && (
              <div className="ln-webmap">
                <div className="tt-map-tabs ln-rail">
                  <button className={mode === 'winner' ? 'on' : ''} onClick={() => setMode('winner')}>
                    <MuniMap g={g} at={at} f={1} seed="" mode="winner" flips={new Set()} />
                    <span>By Winner</span>
                  </button>
                  <button className={mode === 'flips' ? 'on' : ''} onClick={() => setMode('flips')}>
                    <MuniMap g={g} at={at} f={1} seed="" mode="flips" flips={flipSet} />
                    <span>Changed Hands</span>
                  </button>
                </div>
                <div className="ln-webmap-main">
                  <div className="ln-maplegend web">
                    {Object.entries(tally).filter(([, t]) => t.n > 0 || t.l > 0).sort((a, b) => b[1].n - a[1].n).map(([p, t]) => (
                      <span key={p}><i style={{ background: partyColor(g, p) }} />{nm(g, p)} <b className="num">{t.n}</b>{(t.g > 0 || t.l > 0) && <small className="num"> ({t.g - t.l >= 0 ? '+' : '−'}{Math.abs(t.g - t.l)})</small>}</span>
                    ))}
                  </div>
                  <div className="ln-mapwrap">
                    <MuniMap g={g} at={at} f={1} seed="" mode={mode} flips={flipSet} onHover={setHover} />
                    {hov && (
                      <div className="ln-tip">
                        <b>{hov.n || 'Municipality'}</b>
                        <span><i style={{ background: partyColor(g, res.munis![hover!] ?? hov.w) }} />{nm(g, res.munis![hover!] ?? hov.w)} largest party</span>
                        {flipBy[hover!] ? <small>Gain from {nm(g, flipBy[hover!].from)}</small> : A.prevYear ? <small>No change on {A.prevYear}</small> : null}
                      </div>
                    )}
                  </div>
                  <small className="ln-note">{id === 'dk' ? 'The mayor’s party in each municipality.' : 'The largest party in each municipality.'} {A.prevYear ? `Outlined: changed hands since ${A.prevYear} (${A.flips.length} of ${A.mapped}).` : ''}</small>
                </div>
              </div>
            )}
            <div className="ln-tiers">
              <TierResults g={g} rows={A.municipal} total={A.seats.municipal} name={A.tierNames.municipal} />
              <TierResults g={g} rows={A.regional} total={A.seats.regional} name={A.tierNames.regional} />
            </div>
          </section>

          <section id="ln-gains" className="ln-sec">
            <h3 className="ln-h3">Gains and losses{A.prevYear ? `, on ${A.prevYear}` : ''}</h3>
            {A.prevYear ? (
              <div className="ln-two">
                <div>
                  <h4 className="ln-h4">Share of the vote: the swing</h4>
                  <div className="ln-swing">
                    {[...A.municipal].filter((r) => r.party !== 'OTH' && r.dPct !== undefined).sort((a, b) => (b.dPct ?? 0) - (a.dPct ?? 0)).map((r) => {
                      const d = r.dPct ?? 0;
                      const max = Math.max(...A.municipal.map((x) => Math.abs(x.dPct ?? 0)), 1);
                      const col = partyColor(g, r.party);
                      return (
                        <div key={r.party} className="ln-swing-row">
                          <span>{nm(g, r.party)}</span>
                          <u>
                            <i style={{ width: `${(Math.abs(d) / max) * 50}%`, background: col, [d >= 0 ? 'left' : 'right']: '50%' }} />
                          </u>
                          <b className={`num ${d >= 0 ? 'ln-up' : 'ln-down'}`}>{sg(d)}</b>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <h4 className="ln-h4">Councillors won and lost</h4>
                  <GainLoss g={g} rows={A.municipal} />
                </div>
              </div>
            ) : (
              <p className="ln-p">The first local elections in the record: there is nothing to measure the change against.</p>
            )}
          </section>

          <section id="ln-analysis" className="ln-sec ln-analysis">
            <h3 className="ln-h3">Analysis: what it means</h3>
            <div className="ln-two wide">
              <article>
                {A.points.map((p) => (
                  <div key={p.h} className="ln-point">
                    <h4>{p.h}</h4>
                    <p>{p.text}</p>
                  </div>
                ))}
              </article>
              <aside className="ln-quotes">
                {A.quotes.filter((q, i, all) => all.findIndex((x) => x.who === q.who) === i || q.who === 'editor').slice(0, 6).map((q, i) => {
                  const s = speakers[q.who];
                  return (
                    <figure key={i}>
                      {s.avatar && <Avatar spec={s.avatar} party={s.party ? partyColor(g, s.party) : '#33475b'} size={44} rounded="circle" />}
                      <blockquote>“{q.text}”</blockquote>
                      <figcaption><b>{s.name}</b>, {s.title}</figcaption>
                    </figure>
                  );
                })}
              </aside>
            </div>
          </section>

          <section id="ln-councils" className="ln-sec">
            <h3 className="ln-h3">The councils</h3>
            <div className="ln-two">
              <div>
                <h4 className="ln-h4">Who leads the biggest councils</h4>
                <table className="tt-res">
                  <tbody>
                    {A.offices.map((o) => (
                      <tr key={o.area + o.office}>
                        <td><span className="tt-cand"><i className="tt-cbar" style={{ background: partyColor(g, o.party) }} /><span><b>{o.area}</b></span></span></td>
                        <td className="tt-pty">{o.office}</td>
                        <td>{o.name}</td>
                        <td className="tt-pty">{nm(g, o.party)}</td>
                        <td className="r">{o.was ? <em className="ln-gain">GAIN from {nm(g, o.was)}</em> : A.prevYear ? <small className="ln-hold">Hold</small> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h4 className="ln-h4">Councils that changed hands{A.mapped ? ` (${A.flips.length} of ${A.mapped})` : ''}</h4>
                {A.flips.length && A.flips.every((x) => /^Council \d+$/.test(x.name)) ? (
                  <div className="ln-flips">
                    {Object.entries(A.flips.reduce<Record<string, number>>((a, x) => ((a[`${x.from}|${x.to}`] = (a[`${x.from}|${x.to}`] ?? 0) + 1), a), {})).sort((a, b) => b[1] - a[1]).map(([k, n]) => {
                      const [from, to] = k.split('|');
                      return (
                        <div key={k}>
                          <span><i style={{ background: partyColor(g, to) }} />{nm(g, to)} from <i style={{ background: partyColor(g, from) }} />{nm(g, from)}</span>
                          <b className="num">{n}</b>
                        </div>
                      );
                    })}
                  </div>
                ) : A.flips.length ? (
                  <div className="ln-flips">
                    {A.flips.slice(0, 36).map((x) => (
                      <div key={x.i}>
                        <span>{x.name}</span>
                        <i style={{ background: partyColor(g, x.from) }} />{ab(g, x.from)} <b>›</b> <i style={{ background: partyColor(g, x.to) }} />{ab(g, x.to)}
                      </div>
                    ))}
                    {A.flips.length > 36 && <small>and {A.flips.length - 36} more</small>}
                  </div>
                ) : (
                  <p className="ln-p">{A.mapped ? 'No council on the map changed hands.' : A.prevYear ? 'There is no council-by-council map for this country: the changes are in the tables above.' : 'Nothing to compare with yet.'}</p>
                )}
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
