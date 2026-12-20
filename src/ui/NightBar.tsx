// The election-night results bar, in the manner of Swedish television: every party in a row from left to
// right, each in a box of its own colour with its letter, its share of the vote and whether that is up or
// down; under it the seats (the "mandates") as one proportional bar with the majority line; and a feed of
// the members elected and the members losing their seats as the constituencies are called.
import { useEffect, useMemo, useState } from 'react';
import type { GameState } from '../engine/types';
import { JUR } from '../engine/jur';
import { SEATS, hareClarkPeople } from '../engine/model';
import { nightPrimary, tally, countedPct } from '../engine/night';
import { seatOrder, mmpBlocs, sideLead } from '../engine/mmp';
import { blocOf } from '../data/parties';
import { partyColor } from './common';
import { fullName } from '../engine/people';
import { blocName, blocColor, inkOn } from './listMap';

const mark = (g: GameState, p: string) => (p === 'OTH' ? (JUR.nordic === 'se' ? 'ÖVR' : 'OTH') : p === 'IND' ? 'IND' : g.parties[p]?.abbr ?? p).slice(0, 5);

/** The members coming and going: called places against the members who held them. */
export function membersInOut(g: GameState) {
  const night = g.night!;
  const called = (id: string) => ['won', 'called'].includes(night.seats[id]?.status ?? '');
  const inn: { name: string; party: string; where: string }[] = [];
  const out: { name: string; party: string; where: string }[] = [];
  const sitting = new Set(SEATS.map((d) => g.seats[d.id].memberId).filter(Boolean));
  if (JUR.hareClark) {
    const byE: Record<string, string[]> = {};
    for (const d of SEATS) if (d.electorate) (byE[d.electorate] ??= []).push(d.id);
    for (const [e, ids] of Object.entries(byE)) {
      // a constituency's members are known once most of its vote is in and every place has a leader
      const st = night.seats[ids[0]];
      if (!ids.every((id) => night.seats[id]?.projection && night.seats[id].status !== 'awaiting') || st.countedTotal < st.formalTotal * 0.6) continue;
      const assign = Object.fromEntries(ids.map((id) => [id, night.seats[id].projection!.winner]));
      const people = new Set(Object.values(hareClarkPeople(g, e, assign)));
      for (const pid of people) if (!sitting.has(pid) && g.people[pid]) inn.push({ name: fullName(g.people[pid]), party: g.people[pid].party, where: e });
      for (const id of ids) {
        const m = g.seats[id].memberId;
        if (m && !people.has(m) && g.people[m]) out.push({ name: fullName(g.people[m]), party: g.people[m].party, where: e });
      }
    }
  } else {
    for (const d of SEATS) {
      if (d.list || !called(d.id)) continue;
      const w = night.seats[d.id].projection!.winner;
      const s = g.seats[d.id];
      const m = s.memberId ? g.people[s.memberId] : undefined;
      const win = g.people[s.candidates[w]];
      if (win && win.id !== s.memberId) inn.push({ name: fullName(win), party: w, where: d.name });
      if (m && win?.id !== m.id && Object.values(s.candidates).includes(m.id)) out.push({ name: fullName(m), party: m.party, where: d.name });
    }
  }
  return { inn, out };
}

export function NightBar({ g }: { g: GameState }) {
  const night = g.night!;
  const prim = nightPrimary(night) as Record<string, number>;
  const t = tally(night);
  const counted = countedPct(night);
  const last = g.elections.filter((e) => e.kind === 'federal').slice(-1)[0];
  const order = useMemo(() => {
    const o = seatOrder();
    const ps = Object.values(g.parties).filter((p) => !p.defunct && p.id !== 'IND').map((p) => p.id);
    return ps.sort((a, b) => (o.indexOf(a) < 0 ? 99 : o.indexOf(a)) - (o.indexOf(b) < 0 ? 99 : o.indexOf(b)));
  }, [g.parties]);
  const seatsOf = (p: string) => (t.won[p] ?? 0) + (t.likely[p] ?? 0) + (t.leading[p] ?? 0);
  const shown = order.filter((p) => (p === 'OTH' && (prim.OTH ?? 0) >= 0.5) || (prim[blocOf(p)] ?? 0) >= 0.5 || seatsOf(p) > 0 || (last?.partySeats[p] ?? 0) > 0);
  const total = SEATS.length;
  const maj = Math.floor(total / 2) + 1;
  const withSeats = shown.filter((p) => seatsOf(p) > 0);
  const B = mmpBlocs();
  const blocSeats = { left: B.left.reduce((a, p) => a + seatsOf(p), 0), right: B.right.reduce((a, p) => a + seatsOf(p), 0) };
  // the largest party of each side tonight leads it; everyone else with seats is the crossbench
  const tonight: Record<string, number> = {};
  for (const p of withSeats) tonight[p] = seatsOf(p);
  const lead = { left: sideLead(tonight, 'left', prim), right: sideLead(tonight, 'right', prim) };
  const crossSeats = withSeats.filter((p) => !B.left.includes(p) && !B.right.includes(p)).reduce((a, p) => a + seatsOf(p), 0);
  const { inn, out } = useMemo(() => membersInOut(g), [night.calls.length, Math.floor(night.clock / 10)]);
  // the feed turns over a few names at a time
  const [at, setAt] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setAt((x) => x + 1), 3800);
    return () => clearInterval(id);
  }, []);
  const slice = <T,>(list: T[], n: number) => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[(at * n + i) % list.length]));
  return (
    <div className="svt" data-noloc>
      <div className="svt-row svt-parties">
        <span className="svt-tag">
          <b>{counted.toFixed(0)}%</b>
          <small>counted</small>
        </span>
        {shown.map((p) => {
          const v = prim[blocOf(p)] ?? 0;
          const was = last?.primary[blocOf(p)] ?? 0;
          const d = v - was;
          const c = partyColor(g, p);
          return (
            <span key={p} className="svt-p" title={g.parties[p]?.name ?? p}>
              <i className="svt-box" style={{ background: c, color: inkOn(c) }}>{mark(g, p)}</i>
              <b className="num">{counted > 0 ? v.toFixed(1) : '–'}</b>
              {counted > 0 && <em className={d > 0.05 ? 'up' : d < -0.05 ? 'down' : ''}>{d > 0.05 ? '▲' : d < -0.05 ? '▼' : '•'}<span className="num">{Math.abs(d).toFixed(1)}</span></em>}
            </span>
          );
        })}
      </div>
      <div className="svt-row svt-seats">
        <span className="svt-tag">
          <b>{JUR.nordic === 'se' ? 'MANDAT' : 'SEATS'}</b>
          <small>{maj} to govern</small>
        </span>
        <div className="svt-bar">
          {withSeats.map((p) => {
            const c = partyColor(g, p);
            return (
              <span key={p} className="svt-seg" style={{ flexGrow: seatsOf(p), background: c, color: inkOn(c) }} title={`${g.parties[p]?.name ?? p}: ${seatsOf(p)}`}>
                <small>{mark(g, p)}</small>
                <b className="num">{seatsOf(p)}</b>
              </span>
            );
          })}
          {t.undecided > 0 && <span className="svt-seg svt-und" style={{ flexGrow: t.undecided }}><b className="num">{t.undecided}</b></span>}
          <i className="svt-maj" />
        </div>
        <span className="svt-blocs">
          <span title={`Largest party: ${g.parties[lead.left]?.name ?? ''}`}><i style={{ background: partyColor(g, lead.left) }} />{blocName('left')} <b className="num">{blocSeats.left}</b></span>
          <span title={`Largest party: ${g.parties[lead.right]?.name ?? ''}`}><i style={{ background: partyColor(g, lead.right) }} />{blocName('right')} <b className="num">{blocSeats.right}</b></span>
          {crossSeats > 0 && <span><i style={{ background: '#8b929b' }} />Crossbench <b className="num">{crossSeats}</b></span>}
        </span>
      </div>
      <div className="svt-row svt-mps">
        <span className="svt-tag in"><b>ELECTED</b><small>{inn.length} new</small></span>
        <span className="svt-names">
          {inn.length ? slice(inn, 3).map((m, i) => (
            <span key={m.name + i} className="svt-mp"><i style={{ background: partyColor(g, m.party), color: inkOn(partyColor(g, m.party)) }}>{mark(g, m.party)}</i>{m.name} <small>{m.where}</small></span>
          )) : <small className="svt-wait">Waiting for the first constituencies</small>}
        </span>
        <span className="svt-tag out"><b>OUT</b><small>{out.length} lose</small></span>
        <span className="svt-names">
          {slice(out, 3).map((m, i) => (
            <span key={m.name + i} className="svt-mp"><i style={{ background: partyColor(g, m.party), color: inkOn(partyColor(g, m.party)) }}>{mark(g, m.party)}</i>{m.name} <small>{m.where}</small></span>
          ))}
        </span>
      </div>
    </div>
  );
}
