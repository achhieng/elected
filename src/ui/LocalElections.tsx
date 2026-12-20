// The Nordic local elections: the next polling day and the local campaign, the councils as elected
// (municipal and county or regional, every party's vote and councillors), the municipal map (Norway and
// Denmark) and who leads the biggest councils. Past local elections stay in the record.
import { useState } from 'react';
import { useStore } from '../store';
import { Modal, partyColor } from './common';
import { ActionCard } from './ActionCard';
import { RegimePanel, PresidentPanel } from './NationPanels';
import { ACTIONS } from '../engine/actions';
import { JUR } from '../engine/jur';
import { daysToLocal, inCouncils } from '../engine/localElections';
import { isLeader } from '../engine/helpers';
import { LOCAL_GEO, type LocalTier } from '../data/nordicLocal';
import { NORDIC_WORDS, type NordicId } from '../data/nordic';
import { fmtDate } from '../engine/setup';
import type { GameState } from '../engine/types';

const short = (g: GameState, p: string) => (p === 'OTH' ? 'Others and local lists' : g.parties[p]?.short ?? p);

function TierTable({ g, t, prev }: { g: GameState; t: LocalTier; prev?: LocalTier }) {
  const rows = Object.entries(t.parties).sort((a, b) => (a[0] === 'OTH' ? 1 : b[0] === 'OTH' ? -1 : b[1].pct - a[1].pct));
  const max = Math.max(...rows.map(([, r]) => r.pct), 1);
  return (
    <table className="le-table small">
      <thead>
        <tr>
          <th>Party</th>
          <th className="r">Vote</th>
          <th className="r">±</th>
          <th className="r">Councillors</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([p, r]) => {
          const d = prev?.parties[p] ? r.pct - prev.parties[p].pct : undefined;
          return (
            <tr key={p}>
              <td>
                <span className="le-bar" style={{ width: `${(r.pct / max) * 100}%`, background: `color-mix(in srgb, ${partyColor(g, p)} 30%, transparent)`, borderLeftColor: partyColor(g, p) }} />
                <span className="le-name">{short(g, p)}</span>
              </td>
              <td className="r num">{r.pct.toFixed(1)}%</td>
              <td className={`r num ${d === undefined ? 'muted' : d >= 0 ? 'up' : 'down'}`}>{d === undefined ? '—' : `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`}</td>
              <td className="r num">{r.seats.toLocaleString()}</td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={3} className="tiny muted">{t.name}</td>
          <td className="r num">{t.seats.toLocaleString()}</td>
        </tr>
      </tfoot>
    </table>
  );
}

export function LocalElections({ onClose }: { onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const id = JUR.nordic as NordicId | undefined;
  const [i, setI] = useState<number | null>(null);
  const showNight = useStore((s) => s.showLocalNight);
  const [hover, setHover] = useState<number | null>(null);
  const L = g.local;
  if (!id || !L) return null;
  const at = i ?? L.history.length - 1;
  const res = L.history[at];
  const prev = L.history[at - 1];
  const geo = LOCAL_GEO[id];
  const W = NORDIC_WORDS[id];
  const days = daysToLocal(g) ?? 0;
  const me = g.people[g.player.personId];
  const camp = ACTIONS.find((a) => a.id === 'localCampaign');
  const tally: Record<string, number> = {};
  for (const w of res.munis ?? []) tally[w] = (tally[w] ?? 0) + 1;
  return (
    <Modal title={JUR.oneParty ? 'The Opposition And The Regime' : JUR.electedPresident ? 'President And Local Elections' : 'Local Elections'} onClose={onClose} size="wide">
      <div className="le">
        <RegimePanel />
        <PresidentPanel />
        <div className="le-next">
          <div>
            <b>Next {W.local}: {fmtDate(L.next, { day: 'numeric', month: 'long', year: 'numeric' })}</b>
            <div className="small muted">
              {days > 0 ? `${days} days to go.` : 'Polling day.'} Every {W.municipal} and {W.county} is elected{id === 'se' ? ', on the same day as the Riksdag' : ''}. Local results move with the national mood, and a strong local campaign carries your party's councillors with it.
            </div>
          </div>
          <div className="le-plan small">
            <b>{g.parties[me.party]?.short ?? 'Your party'}:</b>{' '}
            {me.party === 'IND' || !g.parties[me.party]
              ? 'independents have no council lists.'
              : inCouncils(g, me.party)
                ? L.plan === 'all' ? 'defending its councillors with a full campaign in every council.' : L.plan === 'none' ? 'defending its councillors, with no money for the campaign.' : 'defending its councillors with its usual campaign.'
                : L.entrants?.[me.party] === 'all'
                  ? 'standing for every council for the first time. Councillors across the country give the party branches, and a full slate, for the general election.'
                  : L.entrants?.[me.party] === 'home'
                    ? 'standing in its home region only.'
                    : L.plan === 'none'
                      ? 'not standing this time.'
                      : days > 92
                        ? `no councillors yet. Three months before polling day ${isLeader(g) || !g.people[g.leaders[me.party] ?? ''] ? 'you decide' : 'the leader decides'} whether to stand, and how widely.`
                        : 'no decision yet: answer the chief of staff in your inbox.'}
          </div>
          {camp && <ActionCard g={g} a={camp} />}
        </div>
        <div className="le-tabs segctl sm">
          {L.history.map((h, k) => (
            <button key={h.date} className={k === at ? 'on' : ''} onClick={() => setI(k)}>
              {h.date.slice(0, 4)}
              {h.real ? '' : ' (game)'}
            </button>
          ))}
        </div>
        <h3 className="le-h">{res.label} · {fmtDate(res.date, { day: 'numeric', month: 'long', year: 'numeric' })}</h3>
        <div className="le-night">
          <button className="btn sm" onClick={() => showNight('tv', at)}>Election Night On Elected TV</button>
          <button className="btn sm" onClick={() => showNight('times', at)}>The Elected Times: Results And Analysis</button>
        </div>
        <div className="le-grid">
          <div>
            <h4>{res.municipal.name}</h4>
            <TierTable g={g} t={res.municipal} prev={prev?.municipal} />
            <h4>{res.regional.name}</h4>
            <TierTable g={g} t={res.regional} prev={prev?.regional} />
          </div>
          <div>
            {geo && res.munis ? (
              <>
                <h4>{id === 'dk' ? 'Mayors by party' : 'Largest party in each municipality'}</h4>
                <svg viewBox={`0 0 ${geo.width} ${geo.height}`} className="le-map" role="img" aria-label="Municipal map">
                  {geo.munis.map((m, k) => (
                    <path key={k} d={m.d} fill={partyColor(g, res.munis![k] ?? m.w)} stroke="#fff" strokeWidth={0.35} opacity={hover === null || hover === k ? 1 : 0.75} onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)}>
                      <title>{`${m.n || 'Municipality'}: ${short(g, res.munis![k] ?? m.w)}`}</title>
                    </path>
                  ))}
                </svg>
                <div className="le-legend tiny">
                  {Object.entries(tally)
                    .sort((a, b) => b[1] - a[1])
                    .map(([p, n]) => (
                      <span key={p}>
                        <i style={{ background: partyColor(g, p) }} /> {short(g, p)} {n}
                      </span>
                    ))}
                </div>
                <div className="tiny muted">{hover !== null ? `${geo.munis[hover].n || 'Municipality'}: ${short(g, res.munis[hover] ?? geo.munis[hover].w)}` : 'Hover a municipality.'}</div>
              </>
            ) : (
              <h4>Regional councils</h4>
            )}
            <h4>Who leads the councils</h4>
            <table className="le-table small">
              <tbody>
                {res.offices.map((o) => (
                  <tr key={o.area + o.office}>
                    <td>
                      <i className="le-dot" style={{ background: partyColor(g, o.party) }} /> {o.area}
                    </td>
                    <td className="muted">{o.office}</td>
                    <td>{o.name}</td>
                    <td className="muted">{short(g, o.party)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Modal>
  );
}
