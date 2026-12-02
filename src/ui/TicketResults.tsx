// An upper-house ticket ballot in the Elected Times' results style: every elected place highlighted
// in its faction's colour, votes, shares and bars as the lower-house tables have them, and the count
// by quota stepped through like the preference distribution: who reaches the quota, whose surplus
// flows on, who is excluded, until every place is filled.
import { useEffect, useMemo, useState } from 'react';
import type { GameState } from '../engine/types';
import type { PrimaryRace } from '../engine/primaries';
import { candAvatar } from '../engine/primaries';
import { Avatar } from './Avatar';
import { Check, Roll } from './TimesParts';
import { facColor, factionAbbr } from './Primaries';

const facName = (w: GameState, party: string, id: string) => w.parties[party]?.factions.find((f) => f.id === id)?.name ?? 'Unaligned';
const ord = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

/** What happened at each count: a candidate reaching the quota (elected), or the lowest excluded. */
function stepsOf(r: PrimaryRace) {
  const rounds = r.rounds ?? [];
  const quota = r.quota ?? Infinity;
  const elected: string[] = [];
  const out: { elected?: string; excluded?: string; place?: number }[] = [{}];
  for (let k = 1; k < rounds.length; k++) {
    const prev = rounds[k - 1];
    const cur = rounds[k];
    const gone = Object.keys(prev).find((id) => !(id in cur));
    if (gone) out.push({ excluded: gone });
    else {
      const e = Object.keys(prev).filter((id) => !elected.includes(id) && prev[id] >= quota).sort((a, b) => prev[b] - prev[a])[0];
      if (e) {
        elected.push(e);
        out.push({ elected: e, place: elected.length });
      } else out.push({});
    }
  }
  return out;
}

export function TicketBallot({ w, r, date, reveal = 1 }: { w: GameState; r: PrimaryRace; date: string; reveal?: number }) {
  const [open, setOpen] = useState(false);
  const year = Number(date.slice(0, 4));
  const pc = w.parties[r.party]?.color ?? '#666';
  const full = reveal >= 1;
  const fp = r.rounds?.[0] ?? {};
  const votes: Record<string, number> = Object.fromEntries(r.cands.map((c) => [c.id, Math.round((fp[c.id] ?? 0) * Math.min(1, reveal) * (1 + (((c.id.charCodeAt(c.id.length - 1) % 7) - 3) / 30) * (1 - Math.min(1, reveal))))]));
  const total = Object.values(votes).reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...Object.values(votes));
  const placeOf = (id: string) => (full ? (r.order ?? []).slice(0, r.places).indexOf(id) : -1);
  const rows = [...r.cands].sort((a, b) => {
    const pa = placeOf(a.id), pb = placeOf(b.id);
    if (pa >= 0 || pb >= 0) return (pa < 0 ? 99 : pa) - (pb < 0 ? 99 : pb);
    return (votes[b.id] ?? 0) - (votes[a.id] ?? 0);
  });
  const unopp = r.cands.length <= r.places;
  return (
    <div className="tt-seat pn-ticket" style={{ ['--pc' as string]: pc } as React.CSSProperties}>
      <h3>{r.name} <small>{w.parties[r.party]?.short ?? r.party} · {r.places} place{r.places > 1 ? 's' : ''}{r.quota ? ` · quota ${r.quota.toLocaleString()}` : ''}</small></h3>
      <div className="tt-seat-box">
        <div className="tt-seat-in">
          <span>{full ? 'Final results' : reveal > 0 ? 'Latest results from just now' : 'Awaiting results'}</span>
          <span><b>{unopp ? 'UNOPPOSED' : `${reveal >= 0.95 ? '>95' : Math.round(reveal * 100)}% OF VOTES IN`}</b> <i className="tt-inbar"><i style={{ width: `${Math.min(100, reveal * 100)}%` }} /></i></span>
        </div>
        {full && r.order && r.cands.length > 0 && (
          <div className="pn-tkline">
            <span className="tt-muted">Ticket</span>
            {(r.order ?? []).slice(0, r.places).map((id, i) => {
              const c = r.cands.find((x) => x.id === id);
              if (!c) return null;
              const fc = facColor(w, r.party, c.faction);
              return <b key={id} className={id === r.open ? 'open' : ''} style={{ background: fc }} title={`${i + 1}. ${c.name}`}>{i + 1}<small>{factionAbbr(w, r.party, c.faction)}</small></b>;
            })}
            {r.fshare && <span className="pn-tkshare">{Object.entries(r.fshare).filter(([, v]) => v >= 0.1).sort((a, b) => b[1] - a[1]).map(([f, v]) => `${factionAbbr(w, r.party, f)} ${Math.round(v * 100)}%`).join(' · ')} of members</span>}
          </div>
        )}
        <table className="tt-res compact">
          <thead>
            <tr><th>Candidate</th><th>Faction</th><th className="r">Votes</th><th className="r">Pct.</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((c, i) => {
              const fc = facColor(w, r.party, c.faction);
              const pl = placeOf(c.id);
              const win = pl >= 0 || (unopp && i < r.places);
              const per = w.people[c.id];
              const pct = total ? ((votes[c.id] ?? 0) / total) * 100 : 0;
              return (
                <tr key={c.id}>
                  <td className={win ? 'tt-wincell' : ''} style={win ? { background: fc } : undefined}>
                    <span className="tt-cand">
                      <i className="tt-cbar" style={{ background: fc }} />
                      <Avatar spec={per?.avatar ?? candAvatar(w.people, c, year)} party={fc} size={28} rounded="circle" bare={win} />
                      {win && <em className="pn-place">{pl >= 0 ? pl + 1 : i + 1}</em>}
                      <span>{c.name}{c.inc ? '*' : ''}</span>
                      {win && <Check color={fc} bg="#fff" />}
                      {win && c.id === r.open && <em className="pn-open" title="The last place, not part of any faction deal, won on the count">Open place</em>}
                    </span>
                  </td>
                  <td className="tt-pty">{factionAbbr(w, r.party, c.faction)} <small className="tt-muted">{facName(w, r.party, c.faction)}</small></td>
                  <td className="r num"><Roll text={(votes[c.id] ?? 0).toLocaleString()} /></td>
                  <td className="r num tt-pctcell"><b><span className="tt-num"><Roll text={pct.toFixed(1)} />{i === 0 && <span className="tt-pcts">%</span>}</span></b></td>
                  <td className="tt-pbar"><i style={{ width: `${((votes[c.id] ?? 0) / max) * 100}%`, background: fc }} /></td>
                </tr>
              );
            })}
            <tr className="tt-tot">
              <td colSpan={2}>Total reported</td>
              <td className="r num">{total.toLocaleString()}</td>
              <td colSpan={2} className="tt-muted">of {r.members.toLocaleString()} members</td>
            </tr>
          </tbody>
        </table>
        <div className="tt-incumb">*Sitting member</div>
      </div>
      {full && !unopp && (r.rounds?.length ?? 0) > 1 && (
        <>
          <button className="tt-detail" onClick={() => setOpen(!open)}>{open ? 'Hide the count ‹' : `See the distribution of preferences for all ${r.places} places ›`}</button>
          {open && <QuotaFlow w={w} r={r} />}
        </>
      )}
    </div>
  );
}

/** The count by quota, one step at a time: the same controls and table as the preference distribution. */
function QuotaFlow({ w, r }: { w: GameState; r: PrimaryRace }) {
  const rounds = r.rounds ?? [];
  const steps = useMemo(() => stepsOf(r), [r.id]);
  const last = rounds.length - 1;
  const [k, setK] = useState(0);
  const [play, setPlay] = useState(false);
  useEffect(() => {
    if (!play) return;
    if (k >= last) {
      setPlay(false);
      return;
    }
    const h = window.setTimeout(() => setK((x) => Math.min(last, x + 1)), 1100);
    return () => window.clearTimeout(h);
  }, [play, k, last]);
  const quota = r.quota ?? 1;
  const total0 = Object.values(rounds[0] ?? {}).reduce((a, b) => a + b, 0) || 1;
  // who is elected, excluded, or still in the count at this step
  const electedAt: Record<string, number> = {};
  const placeOf: Record<string, number> = {};
  const outAt: Record<string, number> = {};
  steps.forEach((st, i) => {
    if (st.elected) {
      electedAt[st.elected] = i;
      placeOf[st.elected] = st.place!;
    }
    if (st.excluded) outAt[st.excluded] = i;
  });
  // the last counts elect whoever is left once only enough remain for the places
  // the badge is the ticket place the factions' deal gives them
  (r.order ?? []).slice(0, r.places).forEach((id, i) => {
    if (electedAt[id] === undefined) electedAt[id] = last;
    placeOf[id] = i + 1;
  });
  const now = rounds[k] ?? {};
  const name = (id: string) => r.cands.find((c) => c.id === id)?.name ?? id;
  const ids = r.cands.map((c) => c.id);
  const isIn = (id: string) => electedAt[id] !== undefined && electedAt[id] <= k;
  const isOut = (id: string) => outAt[id] !== undefined && outAt[id] <= k;
  const live = ids.filter((id) => !isOut(id)).sort((a, b) => Number(isIn(b)) - Number(isIn(a)) || (isIn(a) && isIn(b) ? placeOf[a] - placeOf[b] : (now[b] ?? 0) - (now[a] ?? 0)));
  const gone = ids.filter(isOut).sort((a, b) => outAt[b] - outAt[a]);
  const st = steps[k] ?? {};
  const next = steps[k + 1];
  const prev = rounds[k - 1] ?? {};
  const exhausted = Math.max(0, total0 - Object.values(now).reduce((a, b) => a + b, 0));
  const nextLabel = !next ? 'Count complete' : next.elected ? `Count ${k + 1}: ${name(next.elected)} reaches the quota ›` : next.excluded ? `Count ${k + 1}: exclude ${name(next.excluded)} ›` : `Count ${k + 1} ›`;
  return (
    <section className="tt-sp-sec tt-prefs pn-qflow">
      <div className="tt-sechead">
        <h4>Distribution of Preferences</h4>
        <small className="tt-muted">Quota {quota.toLocaleString()} · {r.places} places · as counted</small>
      </div>
      <b className="tt-pf-sub">{k === 0 ? 'First preferences' : `Count ${k}`} <small className="tt-muted">· {k + 1} of {rounds.length}</small></b>
      <div className="tt-pf-ctl">
        <button onClick={() => setK(Math.max(0, k - 1))} disabled={k === 0}>‹ Back</button>
        <button className="go" onClick={() => setK(Math.min(last, k + 1))} disabled={k >= last}>{nextLabel}</button>
        <button onClick={() => { if (k >= last) setK(0); setPlay(!play); }}>{play ? 'Pause' : 'Play the count'}</button>
        <button onClick={() => setK(last)} disabled={k >= last}>Skip to the end</button>
        <button onClick={() => { setK(0); setPlay(false); }} disabled={k === 0}>Reset</button>
      </div>
      {st.elected && (
        <p className="tt-sub"><b>{name(st.elected)}</b> reaches the quota, the {ord(st.place!)} elected{placeOf[st.elected] ? `, and goes to No. ${placeOf[st.elected]} on the ticket` : ''}{st.elected === r.open ? ', winning the place up for grabs' : ''}. Their surplus of {Math.max(0, Math.round((prev[st.elected] ?? 0) - quota)).toLocaleString()} votes flows on, mostly within their faction.</p>
      )}
      {st.excluded && (
        <p className="tt-sub"><b>{name(st.excluded)}</b> has the fewest votes and is excluded; their {Math.round(prev[st.excluded] ?? 0).toLocaleString()} votes are distributed to the remaining candidates by preference.</p>
      )}
      <table className="tt-res compact">
        <thead><tr><th>Candidate</th><th>Faction</th><th className="r">Votes</th><th className="r">Quotas</th><th /></tr></thead>
        <tbody>
          {live.map((id) => {
            const c = r.cands.find((x) => x.id === id)!;
            const fc = facColor(w, r.party, c.faction);
            const win = isIn(id);
            const v = now[id] ?? 0;
            const gain = k > 0 ? v - (prev[id] ?? 0) : 0;
            return (
              <tr key={id} className={win ? 'tt-winrow' : ''} style={win ? { background: fc } : undefined}>
                <td>
                  <span className="tt-cand">
                    <i className="tt-cbar" style={{ background: fc }} />
                    <Avatar spec={candAvatar(w.people, c, 2000)} party={fc} size={26} rounded="circle" bare={win} />
                    {win && <em className="pn-place">{placeOf[id]}</em>}
                    <span>{c.name}</span>
                    {win && <Check color={fc} bg="#fff" />}
                  </span>
                </td>
                <td className="tt-pty">{factionAbbr(w, r.party, c.faction)}</td>
                <td className="r num">
                  {gain >= 1 && !win && <span key={`d${k}`} className="tt-delta" style={{ background: fc }}>+{Math.round(gain).toLocaleString()}</span>}
                  <span className="tt-fcell">{gain >= 1 && !win && <i key={`f${k}`} className="tt-flashbg" />}<Roll text={Math.round(v).toLocaleString()} /></span>
                </td>
                <td className="r num"><b>{(v / quota).toFixed(2)}</b></td>
                <td className="tt-pbar pn-qbar"><i style={{ width: `${Math.min(100, (v / quota) * 100)}%`, background: win ? '#fff' : fc, transition: 'width .6s' }} /><em /></td>
              </tr>
            );
          })}
          {gone.map((id) => {
            const c = r.cands.find((x) => x.id === id)!;
            return (
              <tr key={id} className="tt-pf-out">
                <td><span className="tt-cand"><i className="tt-cbar" style={{ background: facColor(w, r.party, c.faction) }} /><span className="tt-noav" /><span>{c.name}</span></span></td>
                <td className="tt-pty">{factionAbbr(w, r.party, c.faction)}</td>
                <td className="r tt-muted" colSpan={3}>Excluded · Count {outAt[id]}</td>
              </tr>
            );
          })}
          {exhausted >= 1 && <tr className="tt-pf-out"><td colSpan={2}>Exhausted (no further preference)</td><td className="r num">{Math.round(exhausted).toLocaleString()}</td><td colSpan={2} /></tr>}
        </tbody>
      </table>
      <div className="tt-incumb">The bar runs to one quota: a full bar is a place won.</div>
    </section>
  );
}
