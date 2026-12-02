// A career move between parliaments: resign and run for a seat in the other one.
import { useMemo, useState } from 'react';
import fedSeats from '../data/seats.json';
import { SEAT_LISTS, STATE_CODE } from '../data/allSeats';
import { JUR_SHORT, JUR_NAME } from './jurs';
import { useStore } from '../store';
import { Modal, PartyDot } from './common';
import { electionAfter, switchBlocked, switchConsequences } from '../engine/switch';
import { partiesInPlay } from '../engine/jurisdiction';
import { JURISDICTIONS, type JurId } from '../engine/jur';
import { fmtDate } from '../engine/setup';
import { STATE_NAMES, heldSeat } from '../engine/model';
import { isCoalition } from '../data/parties';
import type { SeatData } from '../engine/types';

const CLS: Record<string, string> = { inner: 'inner metro', outer: 'outer metro', provincial: 'provincial', rural: 'rural' };

export function CareerMove({ target, onClose }: { target: JurId; onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const move = useStore((s) => s.moveParliament);
  const toast = useStore((s) => s.toast);
  const me = g.people[g.player.personId];
  const seats = (target === 'federal' ? fedSeats : SEAT_LISTS[target]) as unknown as SeatData[];
  const from = g.settings.jurisdiction ?? 'federal';
  const myFed = from === 'federal' ? me.seatId : (SEAT_LISTS[from] as unknown as { id: string; fed?: string }[]).find((d) => d.id === me.seatId)?.fed;
  const homeState =
    target === 'vic' ? seats.find((d) => (d as unknown as { fed?: string }).fed === myFed)?.state ?? 'NMR'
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
  const [seatId, setSeatId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const blocked = switchBlocked(g);
  const info = JURISDICTIONS[target];
  const states = [...new Set(seats.map((d) => d.state))];
  const shown = seats
    .filter((d) => (target !== 'federal' && target !== 'vic' ? true : d.state === state) && d.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  const seat = seats.find((d) => d.id === seatId);
  const held = (d: SeatData) => d.holder === party || (isCoalition(d.holder) && isCoalition(party));
  const go = () => {
    if (!seatId) return;
    setBusy(true);
    setTimeout(() => {
      const r = move(target, seatId, party);
      if (r !== 'Moved') {
        toast(r);
        setBusy(false);
      }
    }, 60);
  };
  return (
    <Modal
      title={<h2 data-noloc>{target === 'federal' ? 'Move To Federal Politics' : `Move To ${JUR_SHORT[target]} Politics`}</h2>}
      onClose={onClose}
      size="wide"
      foot={
        <>
          <span className="small muted grow" data-noloc>{seat ? `${seat.name}: ${g.parties[party]?.short ?? 'Independent'} candidate at the ${target === 'federal' ? 'federal' : 'state'} election on ${fmtDate(g.others?.[target]?.electionDate ?? electionAfter(target, g.date))}` : 'Choose a seat to contest.'}</span>
          <button className="btn" onClick={onClose}>Stay Where I Am</button>
          <button className="btn primary" disabled={!seatId || !!blocked || busy} onClick={go}>
            {busy ? 'Moving…' : 'Resign And Run'}
          </button>
        </>
      }
    >
      <div className="cm" data-noloc>
        <p className="small">
          Run for the <b>{info.house}</b> in {info.street}. The next {target === 'federal' ? 'federal' : 'state'} election is on <b>{fmtDate(g.others?.[target]?.electionDate ?? electionAfter(target, g.date))}</b>. You start as a preselected candidate, and the parliament you leave carries on without you, week by week, on the same calendar.
        </p>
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
          {target === 'federal' && (
            <label className="field">
              State
              <select className="input" value={state} onChange={(e) => setState(e.target.value)}>
                {states.map((s) => (
                  <option key={s} value={s}>{STATE_NAMES[s] ?? s}</option>
                ))}
              </select>
            </label>
          )}
          <label className="field grow">
            Find a seat
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search seats" />
          </label>
        </div>
        <div className="seat-list cm-seats" role="listbox" aria-label="Seat to contest">
          {shown.map((d) => (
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
