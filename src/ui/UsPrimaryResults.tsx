// Every primary of an American election year: the presidential delegate race, the Senate and
// governor primaries state by state, and the House primaries the party branches ran.
import { useMemo, useState } from 'react';
import { US_STATES, US_STATE_NAMES } from '../data/us';
import { SEAT_BY_ID } from '../engine/model';
import { fmtDate } from '../engine/setup';
import { dsaEndorsed, factionLabel, candShade, type UsPrimState, type UsPRace, type UsPResult } from '../engine/usPrimary';
import { seasonsOf, type PrimaryRace } from '../engine/primaries';
import { CandCards, DistrictMap, PresPrimaryMap } from './UsPrimaryCards';
import { partyColor } from './common';
import type { GameState } from '../engine/types';

const yearOf = (d: string) => +d.slice(0, 4);
/** The primary season of an election year, current or archived. */
export function usPrimaryYear(g: GameState, date: string): UsPrimState | undefined {
  const y = yearOf(date);
  if (g.usPrim?.year === y) return g.usPrim;
  return (g.usPrimArchive ?? []).find((x) => x.year === y);
}
const homeState = (g: GameState) => {
  const me = g.people[g.player.personId];
  return g.player.homeState ?? me.senate?.state ?? SEAT_BY_ID[me.seatId ?? '']?.state ?? 'PA';
};

/** A branch-run House ballot, as a primary race for the cards. */
export function houseAsRace(g: GameState, pr: PrimaryRace): { r: UsPRace; res?: UsPResult } {
  const first = pr.rounds?.[0] ?? {};
  const tot = Object.values(first).reduce((a, b) => a + b, 0) || 1;
  const r: UsPRace = {
    id: pr.id,
    office: 'house',
    st: pr.state,
    seatId: pr.seatId,
    party: pr.party,
    name: pr.name,
    date: pr.date ?? '',
    polls: [],
    cands: pr.cands.map((c, i) => ({ id: c.id, name: c.name, party: pr.party, faction: c.faction, color: candShade(pr.party, i, g.parties[pr.party]?.color), q: 5, money: 0, ads: 0, field: 0, momentum: 0, endorse: dsaEndorsed(g).includes(c.id) ? ['dsa'] : [], x: 0, ...(c.inc ? { inc: 1 as const } : {}), ...(c.id === g.player.personId ? { player: 1 as const } : {}) })),
  };
  const res: UsPResult | undefined = pr.rounds?.length ? { votes: first, pct: Object.fromEntries(Object.entries(first).map(([k, v]) => [k, (v / tot) * 100])), turnout: pr.turnout ?? tot, by: { [pr.seatId ?? 'x']: Object.fromEntries(Object.entries(first).map(([k, v]) => [k, (v / tot) * 100])) } } : undefined;
  return { r, res };
}

export function UsPrimaryResults({ g, date, initialState }: { g: GameState; date: string; initialState?: string }) {
  const season = usPrimaryYear(g, date);
  const [st, setSt] = useState<string>(initialState ?? homeState(g));
  const [party, setParty] = useState<'ALP' | 'LIB'>(() => (g.people[g.player.personId].party === 'LIB' ? 'LIB' : 'ALP'));
  const house = useMemo(() => seasonsOf(g).filter((x) => x.kind === 'general' && x.year === yearOf(date)).flatMap((x) => x.races).filter((r) => r.kind === 'seat'), [g.primary, g.primaryArchive, date]);
  if (!season) return <p className="tt-muted">No primaries were held for this election in the game.</p>;
  const pres = season.races.filter((r) => r.office === 'president');
  const statewide = season.races.filter((r) => (r.office === 'senate' || r.office === 'governor') && r.st === st).sort((a, b) => (a.office === b.office ? a.party.localeCompare(b.party) : a.office === 'senate' ? -1 : 1));
  const houseHere = house.filter((r) => r.state === st && r.party === party && r.cands.length > 1);
  return (
    <section className="upr">
      <h2 className="tt-h1">{season.year} Primary Results</h2>
      <p className="upr-dek">Each party chooses its nominees in primaries from March to September. Most are closed to the other party’s voters, and most voters stay home: the campaigns that turn out their own voters win them.</p>
      {pres.map((r) => (
        <PresBlock key={r.id} g={g} r={r} />
      ))}
      <div className="upr-pick">
        <label>
          State{' '}
          <select value={st} onChange={(e) => setSt(e.target.value)}>
            {US_STATES.map((x) => (
              <option key={x.code} value={x.code}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <div className="upr-seg" role="group">
          {(['ALP', 'LIB'] as const).map((p) => (
            <button key={p} className={party === p ? 'on' : ''} style={party === p ? { background: partyColor(g, p), color: '#fff' } : undefined} onClick={() => setParty(p)}>
              {p === 'ALP' ? 'Democratic' : 'Republican'}
            </button>
          ))}
        </div>
      </div>
      {statewide.length === 0 && <p className="tt-muted">No Senate seat or governorship in {US_STATE_NAMES[st]} was up in {season.year}.</p>}
      <div className="upr-grid">
        {statewide.map((r) => (
          <RaceBlock key={r.id} g={g} r={r} />
        ))}
      </div>
      <h3 className="upr-h3">
        House primaries in {US_STATE_NAMES[st]} <small>({party === 'ALP' ? 'Democratic' : 'Republican'}, contested)</small>
      </h3>
      {houseHere.length === 0 && <p className="tt-muted">None contested{house.length ? '' : ' yet'}.</p>}
      <div className="upr-house">
        {houseHere.map((pr) => {
          const { r, res } = houseAsRace(g, pr);
          return (
            <div key={pr.id} className="upr-hrace">
              <div className="upr-hhead">
                <b>{pr.name}</b>
                <small>{pr.date ? fmtDate(pr.date) : ''}{pr.runoff ? ' · decided in a runoff' : ''}</small>
              </div>
              <CandCards g={g} r={r} res={res} called={pr.order?.[0]} compact />
            </div>
          );
        })}
      </div>
    </section>
  );
}

function status(r: UsPRace) {
  if (r.runoff?.result) return `Runoff ${fmtDate(r.runoff.date)}`;
  if (r.runoff) return `Runoff on ${fmtDate(r.runoff.date)}`;
  if (r.result) return fmtDate(r.date);
  return `Primary on ${fmtDate(r.date)}`;
}

export function RaceBlock({ g, r }: { g: GameState; r: UsPRace }) {
  const res = r.runoff?.result ?? r.result;
  const live = r.cands.filter((c) => !c.out || r.result);
  return (
    <div className="upr-race">
      <div className="upr-rhead" style={{ borderColor: partyColor(g, r.party) }}>
        <span>
          <b>{r.office === 'senate' ? `U.S. Senate${r.special ? ' (special)' : ''}` : 'Governor'}</b> · {r.party === 'ALP' ? 'Democratic' : 'Republican'} primary
        </span>
        <small>{status(r)}{live.length === 1 ? ' · unopposed' : ''}</small>
      </div>
      <div className="upr-rbody">
        <CandCards g={g} r={r} res={res ?? undefined} called={r.winner} compact={!res} />
        {res && live.length > 1 && <DistrictMap g={g} r={r} res={res} height={170} />}
      </div>
      {r.runoff?.result && r.result && (
        <small className="tt-muted">First round: {Object.entries(r.result.pct).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${r.cands.find((c) => c.id === k)?.name.split(' ').slice(-1)[0]} ${v.toFixed(1)}%`).join(' · ')}</small>
      )}
      {!res && live.length > 1 && <small className="tt-muted">{live.map((c) => `${c.name} (${factionLabel(r.party, c.faction)})`).join(' · ')}</small>}
    </div>
  );
}

export function PresBlock({ g, r }: { g: GameState; r: UsPRace }) {
  const done = (r.contests ?? []).filter((k) => k.done);
  const next = (r.contests ?? []).find((k) => !k.done);
  const lead = Object.entries(r.delegates ?? {}).sort((a, b) => b[1] - a[1])[0];
  const leader = r.cands.find((c) => c.id === lead?.[0]);
  return (
    <div className="upr-pres">
      <div className="upr-rhead" style={{ borderColor: partyColor(g, r.party) }}>
        <span>
          <b>{r.party === 'ALP' ? 'Democratic' : 'Republican'} presidential primaries</b>
        </span>
        <small>
          {r.clinched ? `${r.cands.find((c) => c.id === r.clinched)?.name} is the presumptive nominee` : leader ? `${leader.name} leads the delegate count ${lead[1]}` : 'No contests yet'} · {(r.needed ?? 0).toLocaleString()} to clinch · {done.length} of {(r.contests ?? []).length} contest days{next ? ` · next: ${next.label}, ${fmtDate(next.date)}` : ''}
        </small>
      </div>
      <div className="upr-pbody">
        <CandCards g={g} r={r} res={r.result} called={r.clinched} dels={r.delegates} />
        <div>
          <PresPrimaryMap r={r} res={r.result} />
          <div className="upr-cal">
            {(r.contests ?? []).map((k) => {
              const by = r.result?.by ?? {};
              const wins: Record<string, number> = {};
              for (const st of k.states) {
                const b = by[st];
                if (!b) continue;
                const w = Object.entries(b).sort((a, z) => z[1] - a[1])[0]?.[0];
                if (w) wins[w] = (wins[w] ?? 0) + 1;
              }
              return (
                <div key={k.date} className={`upr-cal-row ${k.done ? 'done' : ''}`}>
                  <span className="num">{fmtDate(k.date, { day: 'numeric', month: 'short' })}</span>
                  <span className="grow">{k.label}</span>
                  <span>
                    {Object.entries(wins).map(([id, n]) => {
                      const c = r.cands.find((x) => x.id === id);
                      return (
                        <i key={id} className="upr-chip" style={{ background: c?.color }}>
                          {c?.name.split(' ').slice(-1)[0]}{k.states.length > 1 ? ` ${n}` : ''}
                        </i>
                      );
                    })}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
