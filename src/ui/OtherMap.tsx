import { LevelSwitch } from './LevelSwitch';
import { useSticky } from './useSticky';
import { COAL_NAME, JURISDICTIONS, coalParty } from '../engine/jur';
import { Glyph } from './Glyph';
// A look at the other parliament, which runs alongside the player's own: its map, government and
// next election. Viewing only: the player is not a member there (moving is on the MP tab).
import { useMemo, useState } from 'react';
import fedSeats from '../data/seats.json';
import { SEAT_LISTS } from '../data/allSeats';
import { geoFor } from '../data/geo';
import { GeoMap } from './GeoMap';
import { Avatar } from './Avatar';
import { partyColor } from './common';
import { fullName } from '../engine/people';
import { fmtDate } from '../engine/setup';
import { lastFederal, heldMargin } from '../engine/model';
import { otherProjection } from '../engine/switch';
import type { JurId } from '../engine/jur';
import { termsText } from '../engine/terms';
import { JUR_SHORT, JUR_NAME } from './jurs';
import { useStore } from '../store';
import { followedJurs } from '../engine/primaries';
import { PreselStrip, preselFill, PreselTip, PreselSeatCard } from './Primaries';
import type { GameState, SeatData } from '../engine/types';

const COAL = ['LIB', 'LNP', 'NAT', 'CLP'];
type OMode = 'presel' | 'party' | 'margin' | 'projected' | 'swing' | 'renters' | 'age' | 'overseas';
const OM_ICON: Record<string, string> = { presel: 'vote', party: 'flag', margin: 'margin', projected: 'chart', swing: 'swing', renters: 'house', age: 'age', overseas: 'globe' };
const OMODES: { id: OMode; name: string }[] = [
  { id: 'party', name: 'Holding' },
  { id: 'margin', name: 'Margin' },
  { id: 'projected', name: 'Projected' },
  { id: 'swing', name: 'Swing' },
  { id: 'renters', name: 'Renters' },
  { id: 'age', name: 'Median Age' },
  { id: 'overseas', name: 'Born Overseas' },
];
type OProj = { winner: string; tppAlp: number; tcp: { party: string; pct: number }[]; prim: Record<string, number> };
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
function scale(t: number, a: string, b: string) {
  const k = Math.max(0, Math.min(1, t));
  const [x, y] = [hex(a), hex(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(',')})`;
}

/** A seat in the other parliament: who holds it, the last result, the projection and the area. */
function OtherSeat({ o, d, proj, onClose, t, jur }: { o: GameState; d: SeatData; proj?: OProj; onClose: () => void; t: (x: string) => string; jur: string }) {
  const openWiki = useStore((x) => x.openWiki);
  const s = o.seats[d.id];
  const m = o.people[s?.memberId];
  const last = lastFederal(o)?.seats[d.id];
  const margin = last ? heldMargin(last, s.holder) : undefined;
  return (
    <aside className="om-seat" role="dialog" aria-label={`${d.name} details`}>
      <div className="row between">
        <b style={{ fontSize: 16 }}>{d.name}</b>
        <button className="btn ghost icon-btn" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <div className="tiny muted">{d.region}{d.area && d.area !== d.region ? ` · ${d.area}` : ''} · {d.enrolment.toLocaleString()} enrolled</div>
      <div className="row" style={{ gap: 8, margin: '8px 0' }}>
        {m && <Avatar spec={m.avatar} party={partyColor(o, s.holder)} size={44} rounded="circle" />}
        <div>
          <div className="small"><b>{m ? fullName(m) : 'Vacant'}</b></div>
          <div className="tiny" style={{ color: partyColor(o, s.holder) }}>{o.parties[s.holder]?.name ?? 'Independent'}</div>
          {m?.office && <div className="tiny muted">{t(m.office)}</div>}
        </div>
      </div>
      {margin !== undefined && <div className="small">Margin {margin.toFixed(1)}%</div>}
      {last && (
        <>
          <div className="section-title" style={{ marginTop: 8 }}>Last Election</div>
          {last.candidates.slice(0, 6).map((c) => (
            <div key={c.party} className="om-row tiny">
              <i style={{ background: partyColor(o, c.party) }} />
              <span className="grow">{o.parties[c.party]?.short ?? c.party}</span>
              <b className="num">{c.pct.toFixed(1)}%</b>
            </div>
          ))}
          <div className="tiny muted">Two-candidate: {last.tcp.map((x) => `${o.parties[x.party]?.short ?? x.party} ${x.pct.toFixed(1)}%`).join(' v ')}</div>
        </>
      )}
      {proj && (
        <>
          <div className="section-title" style={{ marginTop: 8 }}>Poll Projection</div>
          {Object.entries(proj.prim)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([p, v]) => (
              <div key={p} className="om-row tiny">
                <i style={{ background: partyColor(o, p) }} />
                <span className="grow">{o.parties[p]?.short ?? p}</span>
                <b className="num">{v.toFixed(1)}%</b>
              </div>
            ))}
          <div className="tiny">
            Projected: <b style={{ color: partyColor(o, proj.winner) }}>{o.parties[proj.winner]?.short ?? proj.winner}</b> {proj.tcp[0].pct.toFixed(1)}%{proj.winner !== s.holder ? ' (gain)' : ''}
          </div>
        </>
      )}
      <div className="section-title" style={{ marginTop: 8 }}>The Area</div>
      <div className="om-demo tiny">
        <span>Median age <b>{d.demo.medianAge.toFixed(0)}</b></span>
        <span>Renting <b>{d.demo.renters.toFixed(0)}%</b></span>
        <span>Born overseas <b>{d.demo.bornOverseas.toFixed(0)}%</b></span>
        <span>Degree <b>{d.demo.degree.toFixed(0)}%</b></span>
        <span>Income <b>{d.demo.income.toFixed(0)}</b> (100 = average)</span>
      </div>
      <div className="om-actions">
        <button className="btn sm" onClick={() => openWiki(`@${jur}/seat:${d.id}`)}>Seat Statistics</button>
        {m && <button className="btn sm" onClick={() => openWiki(`@${jur}/person:${m.id}`)}>Member on Pollypedia</button>}
      </div>
    </aside>
  );
}

export function OtherMap({ o }: { o: GameState }) {
  const jur = o.settings.jurisdiction ?? 'federal';
  const state = jur !== 'federal';
  const setMapJur = useStore((s) => s.setMapJur);
  const geo = geoFor(jur);
  const data = useMemo(() => Object.fromEntries(((jur === 'federal' ? fedSeats : SEAT_LISTS[jur]) as unknown as SeatData[]).map((d) => [d.id, d])), [jur]);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [mode, setMode] = useSticky<OMode>('otherMap', 'party');
  const [sel, setSel] = useState<string | null>(null);
  const main = useStore((s) => s.game);
  // the pre-selections here are the player's too when this parliament covers their home
  const follows = !!main && followedJurs(main).includes(jur as JurId);
  const modes = follows ? [...OMODES.slice(0, 4), { id: 'presel' as OMode, name: jur === 'us' || jur === 'usst' ? 'Primaries' : 'Pre-Selections' }, ...OMODES.slice(4)] : OMODES;
  const [pParty, setPParty] = useState<string>(() => main?.people[main.player.personId]?.party || 'ALP');
  const [pFac, setPFac] = useState<string | null>(null);
  // the other parliament's seats projected from its own polls (worked out only when a mode needs it)
  const proj = useMemo(() => (main && (mode === 'projected' || mode === 'swing' || sel) ? otherProjection(main, jur as JurId) : {}), [main, jur, o.date, mode, sel]);
  const t = (x: string) => termsText(jur, x);
  const counts: Record<string, number> = {};
  for (const s of Object.values(o.seats)) counts[s.holder] = (counts[s.holder] ?? 0) + 1;
  const coal = COAL.reduce((a, p) => a + (counts[p] ?? 0), 0);
  const total = Object.keys(o.seats).length;
  const othersN = total - (counts.ALP ?? 0) - coal;
  const leader = o.people[o.government.pmId];
  const opp = o.people[o.government.oppLeaderId];
  const last = lastFederal(o);
  const days = Math.round((new Date(o.electionDate).getTime() - new Date(o.date).getTime()) / 864e5);
  const hs = hover ? o.seats[hover.id] : undefined;
  const hm = hs ? o.people[hs.memberId] : undefined;
  const hl = hover ? last?.seats[hover.id] : undefined;
  return (
    <main className="map-area other-map" data-noloc>
      <div className="om-bar">
        <div className="om-card">
          <div className="om-card-top">
            <Glyph name="parliament" size={14} />
            <b>{jur === 'us' ? 'U.S. House Of Representatives' : jur === 'usst' ? `${JUR_SHORT[jur]} State House` : state ? `${JUR_SHORT[jur]} Parliament` : 'Federal Parliament'}</b>
            <span className="grow" />
            <button className="om-back" onClick={() => setMapJur(null)} data-tip={jur === 'us' || jur === 'usst' ? 'Back to the chamber you sit in' : 'Back to the parliament you sit in'}>
              <Glyph name="back" size={12} /> {jur === 'us' || jur === 'usst' ? 'Your Chamber' : 'Your Parliament'}
            </button>
          </div>
          <div className="om-card-body">
            <span className="tiny">
              {jur === 'us' || jur === 'usst' ? (
                <><b>{(counts.ALP ?? 0) > coal ? 'Democratic' : 'Republican'}</b> majority · {jur === 'us' ? 'President' : 'Governor'} <b>{leader ? fullName(leader) : '—'}</b></>
              ) : (
                <><b>{o.government.bloc === 'labor' ? 'Labor' : COAL_NAME[jur]}</b> {o.government.type} government · {state ? JURISDICTIONS[jur].leader : 'Prime Minister'} <b>{leader ? fullName(leader) : '—'}</b> · Opposition <b>{opp ? fullName(opp) : '—'}</b></>
              )}
            </span>
            <div className="om-seatbar" data-tip={`Labor ${counts.ALP ?? 0} · ${COAL_NAME[jur]} ${coal} · Others ${othersN} · ${Math.floor(total / 2) + 1} for a majority`}>
              <span style={{ width: `${((counts.ALP ?? 0) / total) * 100}%`, background: partyColor(o, 'ALP') }} />
              <span style={{ width: `${(othersN / total) * 100}%`, background: '#b5b5b5' }} />
              <span style={{ width: `${(coal / total) * 100}%`, background: partyColor(o, coalParty(jur)) }} />
              <i style={{ left: '50%' }} />
            </div>
            <span className="tiny om-nums">
              <b>{counts.ALP ?? 0}</b> {jur === 'us' || jur === 'usst' ? 'Democrats' : 'Labor'} · <b>{othersN}</b> Others · <b>{coal}</b> {jur === 'us' || jur === 'usst' ? 'Republicans' : COAL_NAME[jur]}
              <span className="grow" />
              <Glyph name="vote" size={11} /> {fmtDate(o.electionDate, { day: 'numeric', month: 'short', year: 'numeric' })} · {days > 0 ? `${days} days` : 'this week'}
            </span>
          </div>
        </div>
        <LevelSwitch />
        <div className="mm-bar" role="toolbar" aria-label="Map mode">
          {modes.map((m) => (
            <button key={m.id} className={`mm-btn ${mode === m.id ? 'on' : ''}`} onClick={() => setMode(m.id)} aria-pressed={mode === m.id} aria-label={m.name} data-tip={m.name}>
              <Glyph name={OM_ICON[m.id]} size={15} />
            </button>
          ))}
          <span className="mm-name">{modes.find((m) => m.id === mode)?.name}</span>
        </div>
        {mode === 'presel' && <PreselStrip party={pParty} setParty={setPParty} fac={pFac} setFac={setPFac} w={o} />}
      </div>
      <div className="map-canvas">
        <GeoMap
          geo={geo}
          fill={(id) => {
            const d = data[id];
            const pr = (proj as Record<string, { winner: string; tppAlp: number; tcp: { pct: number }[] }>)[id];
            switch (mode) {
              case 'presel':
                return preselFill(o, pParty, id, pFac).fill;
              case 'projected':
                return partyColor(o, pr?.winner ?? o.seats[id]?.holder);
              case 'swing': {
                const sw = (pr?.tppAlp ?? 50) - (last?.seats[id]?.tppAlp ?? pr?.tppAlp ?? 50);
                return sw >= 0 ? scale(sw / 8, '#f4f4f4', '#de2a3a') : scale(-sw / 8, '#f4f4f4', '#1c56c4');
              }
              case 'renters':
                return scale(((d?.demo.renters ?? 25) - 15) / 35, '#f6f1df', '#8a5a00');
              case 'age':
                return scale(((d?.demo.medianAge ?? 38) - 32) / 18, '#e9f1fb', '#22427a');
              case 'overseas':
                return scale(((d?.demo.bornOverseas ?? 20) - 5) / 45, '#f1ecf7', '#5b2a86');
              default:
                return partyColor(o, o.seats[id]?.holder);
            }
          }}
          opacity={(id) => {
            if (mode === 'presel') return preselFill(o, pParty, id, pFac).opacity;
            if (mode === 'margin') return 0.28 + Math.min(1, Math.max(0, heldMargin(last?.seats[id], o.seats[id]?.holder) ?? 5) / 15) * 0.72;
            const pr = (proj as Record<string, { tcp: { pct: number }[] }>)[id];
            if (mode === 'projected' && pr) return 0.3 + Math.min(1, (pr.tcp[0].pct - 50) / 12) * 0.7;
            return 1;
          }}
          selected={sel ?? undefined}
          onHover={(id, e) => setHover(id && e ? { id, x: e.x, y: e.y } : null)}
          onSelect={(id) => setSel(id === sel ? null : id)}
          overlay={
            hover && hs ? (
              <div className="seat-tip" style={{ left: hover.x + 16, top: Math.max(8, hover.y - 16) }} role="status">
                <div className="seat-tip-bar" style={{ background: partyColor(o, hs.holder) }} />
                <div className="row between">
                  <b>{data[hover.id]?.name ?? hover.id}</b>
                  <span className="tiny muted">{data[hover.id]?.state}</span>
                </div>
                <div className="row" style={{ gap: 8, marginTop: 6 }}>
                  {hm && <Avatar spec={hm.avatar} party={partyColor(o, hs.holder)} size={38} rounded="circle" />}
                  <div className="grow">
                    <div className="small"><b>{hm ? fullName(hm) : 'Vacant'}</b></div>
                    <div className="tiny" style={{ color: partyColor(o, hs.holder) }}>{o.parties[hs.holder]?.name ?? 'Independent'}</div>
                    {hm?.office && <div className="tiny muted">{t(hm.office)}</div>}
                  </div>
                </div>
                {mode === 'presel' && <PreselTip g={o} id={hover.id} party={pParty} />}
                {hl && (() => { const m = heldMargin(hl, hs.holder) ?? 0; const vs = (hl.tcp.find((x) => x.party !== hs.holder) ?? hl.tcp[1]).party; return <div className="tiny muted" style={{ marginTop: 6 }}>Margin {m.toFixed(1)}% vs {o.parties[vs]?.short ?? vs}</div>; })()}
              </div>
            ) : null
          }
        />
      </div>
      <div className="legend">
        {['ALP', 'LIB', ...(state ? [] : ['LNP']), 'NAT', 'GRN', 'IND', ...(state ? [] : ['KAP', 'CA'])].filter((p) => o.parties[p]).map((p) => (
          <span key={p} className="row tiny" style={{ gap: 4 }}>
            <i className="dot" style={{ background: partyColor(o, p), width: 9, height: 9, display: 'inline-block', borderRadius: 9 }} /> {o.parties[p]?.short ?? 'Independent'}
          </span>
        ))}
      </div>
      {sel && data[sel] && mode === 'presel' && (
        <aside className="om-seat om-presel" role="dialog" aria-label={`${data[sel].name} pre-selection`}>
          <div className="row between">
            <b style={{ fontSize: 16 }}>{data[sel].name}</b>
            <button className="btn ghost icon-btn" onClick={() => setSel(null)} aria-label="Close">✕</button>
          </div>
          <div className="tiny muted">{data[sel].region} · {state ? `${JUR_NAME[jur]} Legislative Assembly` : 'House of Representatives'}</div>
          <PreselSeatCard id={sel} jur={jur as JurId} />
        </aside>
      )}
      {sel && data[sel] && mode !== 'presel' && <OtherSeat o={o} d={data[sel]} proj={(proj as Record<string, OProj>)[sel]} onClose={() => setSel(null)} t={t} jur={jur} />}
      <div className="region-line small muted">
        {mode === 'presel'
          ? <>Pre-selections in the {state ? `${JUR_NAME[jur]} Legislative Assembly` : 'House of Representatives'}: click a seat to nominate your protégés and campaign for candidates in your party’s ballots, as at home. Hours, energy and political capital come from your own week.</>
          : <>You are viewing the {state ? `${JUR_NAME[jur]} Legislative Assembly` : 'House of Representatives'}. It runs on the same calendar as your own parliament. You are not a member here: to run for a seat, use the career move on your MP tab.</>}
      </div>
    </main>
  );
}
