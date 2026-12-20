// Tasmania and the ACT on election night: each multi-member electorate is counted like a Senate state,
// with the same panels and the same count screens (first preferences, the quota count, the members
// elected), built from the votes counted so far in that electorate.
import { useMemo } from 'react';
import { SEATS, flowFor, lastFederal, hareClarkPeople } from '../engine/model';
import { JUR } from '../engine/jur';
import { hcBallot, hcCount } from '../engine/hcBallot';
import { partyColor } from '../ui/common';
import { clock24 } from './ElectionNight';
import { SenateStateGraphic, senateAbbr, senateKey, senateStatus, type NightSenateView } from './NightSenate';
import type { GameState, SenateGroup, SenateStateResult } from '../engine/types';

export const hcElectorates = () => [...new Set(SEATS.map((d) => d.electorate).filter((x): x is string => !!x))];
const placesOf = (e: string) => SEATS.filter((d) => d.electorate === e);

/** Every electorate's count from the votes in so far. */
export function hcNightView(g: GameState): NightSenateView & { n: Record<string, number> } {
  const night = g.night!;
  const flow = flowFor(g);
  const results: Record<string, SenateStateResult> = {};
  const counted: Record<string, number> = {};
  const n: Record<string, number> = {};
  for (const e of hcElectorates()) {
    const places = placesOf(e);
    n[e] = places.length;
    const ns = night.seats[places[0].id];
    counted[e] = ns.formalTotal ? (ns.countedTotal / ns.formalTotal) * 100 : 0;
    if (!ns.countedTotal) {
      results[e] = { elected: [], quota: 0, log: [], groups: [], rounds: [] };
      continue;
    }
    const assign = Object.fromEntries(places.filter((d) => night.seats[d.id].projection).map((d) => [d.id, night.seats[d.id].projection!.winner]));
    const people = hareClarkPeople(g, e, assign);
    const winners = Object.fromEntries(places.map((d) => [d.id, { party: assign[d.id], personId: people[d.id] }]));
    const target: Record<string, number> = {};
    for (const w of Object.values(winners)) if (w.party) target[w.party] = (target[w.party] ?? 0) + 1;
    const ballot = hcBallot(g, e, ns.counted, winners, Math.max(1, Math.round(ns.countedTotal * places.length)), night.date);
    results[e] = hcCount(g, ballot, target, flow);
  }
  return { results, counted, n };
}

export function useHcNightView(g: GameState) {
  const night = g.night!;
  const key = Math.floor(night.clock / 6);
  return useMemo(() => hcNightView(g), [key, night.done]);
}

const STATUS_WORD: Record<string, string> = { none: 'Awaiting', early: 'Early count', likely: 'Likely', final: 'Declared' };

/** The left panel: electorates called so far, and every electorate with its seats filling. */
export function HcPanelLeft({ g, view, onOpen }: { g: GameState; view: ReturnType<typeof hcNightView>; onOpen: (seatId: string) => void }) {
  const me = g.people[g.player.personId];
  const done = !!g.night?.done;
  const names = hcElectorates();
  const line = (r: SenateStateResult) => {
    const c: Record<string, number> = {};
    for (const e of r.elected) c[senateKey(e.party)] = (c[senateKey(e.party)] ?? 0) + 1;
    return Object.entries(c)
      .sort((a, b) => b[1] - a[1])
      .map(([p, k]) => `${senateAbbr(g, p)} ${k}`)
      .join(' · ');
  };
  const calls = names.filter((e) => ['likely', 'final'].includes(senateStatus(view.counted[e], done)));
  const word = JUR.id === 'tas' ? 'Divisions' : JUR.nordic ? 'Constituencies' : 'Electorates';
  return (
    <div data-noloc>
      <div className="en-ph">{word} Called</div>
      <div className="en-calls">
        {calls.length === 0 && <div className="tiny muted">None called yet.</div>}
        {calls.map((e) => (
          <button key={e} className="en-call" onClick={() => onOpen(placesOf(e)[0].id)}>
            <span className="sq round" style={{ background: partyColor(g, view.results[e].groups?.[0]?.party ?? 'OTH') }} />
            <span className="grow">
              {e}: {line(view.results[e])}
              {senateStatus(view.counted[e], done) === 'likely' ? ' (likely)' : ''}
            </span>
            <span className="tiny muted num">{clock24(g.night!.clock)}</span>
          </button>
        ))}
      </div>
      <div className="en-ph">{JUR.nordic ? word : `${word} · ${view.n[names[0]]} Members Each`}</div>
      <div className="en-keys">
        {names.map((e) => {
          const r = view.results[e];
          const status = senateStatus(view.counted[e], done);
          const lead = r.groups?.[0];
          const mine = placesOf(e).some((d) => d.id === me.seatId);
          return (
            <button key={e} className={`en-key ${mine ? 'mine' : ''}`} onClick={() => onOpen(mine ? me.seatId! : placesOf(e)[0].id)}>
              <span className="grow">
                {e}
                {mine ? <i className="tiny"> (yours)</i> : null}
                <span className="ns-mini">
                  {Array.from({ length: view.n[e] }, (_, i) => {
                    const x = r.elected.find((y) => y.seatNo === i + 1);
                    return <i key={i} style={{ background: status !== 'none' && x ? partyColor(g, x.party) : 'transparent', opacity: status === 'final' ? 1 : 0.75 }} />;
                  })}
                </span>
              </span>
              <span className="tiny num muted">{view.counted[e].toFixed(0)}%</span>
              {status !== 'none' && lead ? (
                <span className="en-chip" style={{ background: partyColor(g, lead.party) }}>
                  {JUR.nordic ? `${g.parties[lead.party]?.abbr ?? lead.party} ${lead.pct.toFixed(0)}%` : `${senateAbbr(g, senateKey(lead.party))} ${lead.quotas.toFixed(2)}Q`}
                </span>
              ) : (
                <span className="en-chip off">—</span>
              )}
              <span className={`status s-${status === 'final' ? 'won' : status === 'likely' ? 'likely' : status === 'early' ? 'leading' : 'awaiting'}`}>{STATUS_WORD[status]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One electorate's count, on the Senate count screens. */
export function HcCountGraphic({ g, seatId, theme, onClose }: { g: GameState; seatId: string; theme: 'light' | 'dark'; onClose: () => void }) {
  const view = useHcNightView(g);
  const e = SEATS.find((d) => d.id === seatId)?.electorate ?? hcElectorates()[0];
  // last time's first preferences by party, for the swing
  const last = lastFederal(g);
  const first = last?.seats[placesOf(e)[0].id];
  const tot = first ? first.candidates.reduce((a, c) => a + c.votes, 0) : 0;
  const prev = first && tot ? (first.candidates.map((c) => ({ key: c.party, pct: (c.votes / tot) * 100 })) as unknown as SenateGroup[]) : undefined;
  return <SenateStateGraphic g={g} st={e} view={view} theme={theme} onClose={onClose} hc={{ name: e, n: view.n[e], kicker: JUR.id === 'tas' ? 'HOUSE OF ASSEMBLY' : JUR.nordic ? JUR.house.toUpperCase() : 'LEGISLATIVE ASSEMBLY', prev }} />;
}
