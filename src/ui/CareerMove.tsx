// A career move between parliaments: resign and run for a seat in the other one.
import { useMemo, useState } from 'react';
import fedSeats from '../data/seats.json';
import { SEAT_LISTS, STATE_CODE } from '../data/allSeats';
import { JUR_SHORT, JUR_NAME } from './jurs';
import { useStore } from '../store';
import { Modal, PartyDot } from './common';
import { electionAfter, switchBlocked, switchConsequences, moveStatus, senateOpenings } from '../engine/switch';
import { usStateSeatList, US_LEGIS } from '../data/usState';
import { US_STATE_NAMES } from '../data/us';
import { US_STATE_CODE } from '../engine/jur';
import { partiesInPlay } from '../engine/jurisdiction';
import { JURISDICTIONS, type JurId } from '../engine/jur';
import { fmtDate } from '../engine/setup';
import { STATE_NAMES, heldSeat } from '../engine/model';
import { isCoalition } from '../data/parties';
import type { SeatData } from '../engine/types';

const CLS: Record<string, string> = { inner: 'inner metro', outer: 'outer metro', provincial: 'provincial', rural: 'rural' };
const CLS_US: Record<string, string> = { inner: 'urban', outer: 'suburban', provincial: 'small city', rural: 'rural' };
const lean = (d: number) => { const m = (d - 50) * 2; const a = Math.abs(m); return a < 3 ? 'Toss-up' : `${a < 8 ? 'Lean' : a < 15 ? 'Likely' : 'Safe'} ${m > 0 ? 'D' : 'R'}`; };

export function CareerMove({ target, onClose }: { target: JurId; onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const move = useStore((s) => s.moveParliament);
  const toast = useStore((s) => s.toast);
  const me = g.people[g.player.personId];
  const us = target === 'us' || target === 'usst';
  const seats = (target === 'federal' ? fedSeats : target === 'usst' ? usStateSeatList(US_STATE_CODE) : SEAT_LISTS[target]) as unknown as SeatData[];
  const from = g.settings.jurisdiction ?? 'federal';
  const myFed = from === 'federal' || from === 'us' ? me.seatId : (SEAT_LISTS[from] as unknown as { id: string; fed?: string }[]).find((d) => d.id === me.seatId)?.fed;
  const world = g.others?.[target];
  const [office, setOffice] = useState<'house' | 'senate'>('house');
  const stateName = US_STATE_NAMES[US_STATE_CODE] ?? US_STATE_CODE;
  const lowerName = US_STATE_CODE === 'NE' ? 'Legislature' : US_LEGIS[US_STATE_CODE]?.lower ?? 'House of Representatives';
  const homeState =
    target === 'vic' ? seats.find((d) => (d as unknown as { fed?: string }).fed === myFed)?.state ?? 'NMR'
    : target === 'us' ? seats.find((d) => d.id === myFed)?.state ?? US_STATE_CODE
    : target === 'usst' ? US_STATE_CODE
    : target !== 'federal' ? STATE_CODE[target]
    : from !== 'federal' ? STATE_CODE[from] : seats.find((d) => d.id === me.seatId)?.state ?? 'NSW';
  const [state, setState] = useState(homeState);
  const [q, setQ] = useState('');
  const allowed = useMemo(() => {
    const list = partiesInPlay(target);
    return Object.values(g.parties).filter((p) => !p.defunct && p.id !== 'OTH' && (p.custom || !list || list.includes(p.id)));
  }, [g.parties, target]);
  const coalHere = target === 'qld' ? 'LNP' : target === 'nt' ? 'CLP' : 'LIB';
  const defParty = allowed.some((p) => p.id === me.party) ? me.party : isCoalition(me.party) && allowed.some((p) => p.id === coalHere) ? coalHere : 'IND';
  const [party, setParty] = useState(defParty);
  const [seatId, setSeatId] = useState<string | null>(target === 'us' && myFed && seats.some((d) => d.id === myFed) ? myFed : null);
  const [busy, setBusy] = useState(false);
  const blocked = switchBlocked(g);
  const info = JURISDICTIONS[target];
  const states = [...new Set(seats.map((d) => d.state))];
  const shown = seats
    .filter((d) => (target !== 'federal' && target !== 'vic' && target !== 'us' ? true : d.state === state) && d.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (us ? Number((b as unknown as { fed?: string }).fed === myFed) - Number((a as unknown as { fed?: string }).fed === myFed) || a.name.localeCompare(b.name, undefined, { numeric: true }) : a.name.localeCompare(b.name)));
  const senate = target === 'us' ? senateOpenings(g, state, party) : undefined;
  const status = seatId && us ? moveStatus(g, target, seatId, party) : undefined;
  const when = fmtDate(world?.electionDate ?? electionAfter(target, g.date));
  const homeFed = target === 'us' ? seats.find((d) => d.state === state && d.id === myFed)?.id ?? seats.find((d) => d.state === state)?.id : undefined;
  const seat = seats.find((d) => d.id === seatId);
  const held = (d: SeatData) => d.holder === party || (isCoalition(d.holder) && isCoalition(party));
  const runSenate = us && office === 'senate' && !!senate;
  const go = () => {
    const sid = runSenate ? homeFed : seatId;
    if (!sid) return;
    setBusy(true);
    setTimeout(() => {
      const r = move(target, sid, party, runSenate ? { office: 'senate' } : undefined);
      if (r !== 'Moved') {
        toast(r);
        setBusy(false);
      }
    }, 60);
  };
  return (
    <Modal
      title={<h2 data-noloc>{target === 'federal' ? 'Move To Federal Politics' : target === 'us' ? 'Run For Congress' : target === 'usst' ? `Run For The ${stateName} ${lowerName}` : `Move To ${JUR_SHORT[target]} Politics`}</h2>}
      onClose={onClose}
      size="wide"
      foot={
        <>
          <span className="small muted grow" data-noloc>
            {us
              ? runSenate ? `${senate!.name}: the ${g.parties[party]?.short ?? ''} primary is on ${fmtDate(senate!.date)}${senate!.inc ? `; ${senate!.inc} is running again` : '; an open seat'}.`
                : seat ? `${seat.name}: ${status?.how === 'closed' ? status.text : status?.how === 'primary' || status?.how === 'queued' ? `${status.text} The general election is on ${when}.` : `${g.parties[party]?.short ?? 'Independent'} candidate at the general election on ${when}.`}` : 'Choose a district to run in.'
              : seat ? `${seat.name}: ${g.parties[party]?.short ?? 'Independent'} candidate at the ${target === 'federal' ? 'federal' : 'state'} election on ${when}` : 'Choose a seat to contest.'}
          </span>
          <button className="btn" onClick={onClose}>Stay Where I Am</button>
          <button className="btn primary" disabled={(runSenate ? !homeFed : !seatId) || !!blocked || busy || (!runSenate && status?.how === 'closed')} onClick={go}>
            {busy ? 'Moving…' : us ? (runSenate ? 'Resign And Run For The Senate' : status?.how === 'primary' || status?.how === 'queued' ? 'Resign And Enter The Primary' : 'Resign And Run') : 'Resign And Run'}
          </button>
        </>
      }
    >
      <div className="cm" data-noloc>
        {us ? (
          <p className="small">
            {target === 'us' ? <>Run for the <b>U.S. House</b>{senate ? <> or the <b>U.S. Senate</b></> : ''} from {US_STATE_NAMES[state] ?? state}.</> : <>Run for the <b>{stateName} {lowerName}</b>.</>} The general election is on <b>{when}</b>. Where your party already has a member or a primary under way you go on the primary ballot; otherwise you are its candidate. The {target === 'us' ? 'state house' : 'Congress'} you leave carries on without you, week by week, on the same calendar, and you can come back.
          </p>
        ) : (
          <p className="small">
            Run for the <b>{info.house}</b> in {info.street}. The next {target === 'federal' ? 'federal' : 'state'} election is on <b>{when}</b>. You start as a preselected candidate, and the parliament you leave carries on without you, week by week, on the same calendar.
          </p>
        )}
        <ul className="small cm-list">
          {switchConsequences(g).map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        {blocked && <div className="callout warn small">{blocked}</div>}
        <div className="row wrap" style={{ gap: 8, margin: '10px 0' }}>
          <label className="field">
            Party
            <select className="input" value={party} onChange={(e) => setParty(e.target.value)}>
              {allowed.map((p) => (
                <option key={p.id} value={p.id}>{p.id === 'IND' ? 'Independent' : p.short}</option>
              ))}
            </select>
          </label>
          {target === 'us' && (
            <label className="field">
              Office
              <select className="input" value={runSenate ? 'senate' : 'house'} onChange={(e) => setOffice(e.target.value as 'house' | 'senate')}>
                <option value="house">U.S. House</option>
                <option value="senate" disabled={!senate}>{senate ? 'U.S. Senate' : 'U.S. Senate (no open primary now)'}</option>
              </select>
            </label>
          )}
          {(target === 'federal' || target === 'us') && (
            <label className="field">
              State
              <select className="input" value={state} onChange={(e) => setState(e.target.value)}>
                {states.map((s) => (
                  <option key={s} value={s}>{STATE_NAMES[s] ?? s}</option>
                ))}
              </select>
            </label>
          )}
          {!runSenate && (
            <label className="field grow">
              {us ? 'Find a district' : 'Find a seat'}
              <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={us ? 'Search districts' : 'Search seats'} />
            </label>
          )}
        </div>
        {runSenate && (
          <div className="callout small">
            <b>{senate!.name}.</b> The {g.parties[party]?.short} primary is on {fmtDate(senate!.date)}, with {senate!.field} in the field{senate!.inc ? `, including the sitting senator, ${senate!.inc}` : ''}. Filing closes three weeks before. You resign your seat in the {lowerName} now and campaign statewide from Campaign HQ.
          </div>
        )}
        {us && !runSenate && (
          <div className="seat-list cm-seats" role="listbox" aria-label="District to run in">
            {shown.map((d) => {
              const ws = world?.seats[d.id];
              const holder = ws?.holder ?? d.holder;
              const mp = world?.people[ws?.memberId ?? ''];
              const ms = moveStatus(g, target, d.id, party);
              const mine = (d as unknown as { fed?: string }).fed === myFed || d.id === myFed;
              return (
                <button key={d.id} role="option" aria-selected={seatId === d.id} className={`seat-opt ${seatId === d.id ? 'on' : ''}`} onClick={() => setSeatId(d.id)}>
                  <PartyDot id={holder} size={10} />
                  <span className="grow">{d.name}{mine ? <i className="tiny muted"> · {target === 'us' ? 'where you live' : 'in your congressional district'}</i> : null}</span>
                  <span className="tiny muted">
                    {mp ? `${mp.first} ${mp.last} (${holder === 'ALP' ? 'D' : holder === 'LIB' ? 'R' : 'I'})` : g.parties[holder]?.short ?? holder} · {lean(+((d as unknown as { tppAlp?: number }).tppAlp ?? 50) || 50)} · {CLS_US[d.cls] ?? d.cls}
                    {ms.how === 'closed' ? ' · nominee chosen' : ms.how === 'primary' ? ' · primary under way' : ms.how === 'queued' ? ' · primary challenge' : ''}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <div className="seat-list cm-seats" role="listbox" aria-label="Seat to contest" hidden={us}>
          {!us && shown.map((d) => (
            <button key={d.id} role="option" aria-selected={seatId === d.id} className={`seat-opt ${seatId === d.id ? 'on' : ''}`} onClick={() => setSeatId(d.id)}>
              <PartyDot id={g.seats[d.id]?.holder ?? d.holder} size={10} />
              <span className="grow">{d.name}</span>
              <span className="tiny muted">
                {(() => { const h = heldSeat(g, d.id); return `${g.parties[h.holder]?.short ?? h.holder} ${(50 + (h.margin ?? 0)).toFixed(1)}%`; })()} · {CLS[d.cls] ?? d.cls}
                {held(d) ? ' · your party holds it' : ''}
              </span>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
