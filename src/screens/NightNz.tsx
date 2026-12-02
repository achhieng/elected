// Election night in New Zealand: the party vote as it is counted, against the 5% threshold, and
// the House it makes: each party's electorates, the list seats that top it up to its share, any
// overhang, and the two blocs against the line for a majority.
import type { GameState, ElectionRecord } from '../engine/types';
import type { MmpResult } from '../engine/mmp';
import { MMP_THRESHOLD, mmpBlocs, barOrder } from '../engine/mmp';
import { partyColor, leftRightOrder } from '../ui/common';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '../ui/Avatar';
import { fullName } from '../engine/people';
import { partyList } from '../engine/partyList';
import { SEAT_BY_ID } from '../engine/model';

/** Short labels for New Zealand's parties on tallies and charts. */
export const NZ_ABBR: Record<string, string> = { LIB: 'NAT', ALP: 'LAB', GRN: 'GRN', ACTNZ: 'ACT', ONP: 'NZF', TPM: 'TPM', TOPNZ: 'TOP', NZL: 'LOY', IND: 'IND', OTH: 'OTH' };
const ORDER = ['LIB', 'ALP', 'GRN', 'ACTNZ', 'ONP', 'TPM', 'TOPNZ', 'NZL', 'OTH', 'IND'];
const lastKey = (p: string) => (p === 'LIB' ? 'COAL' : p);

export function NzNightPanel({ g, pv, proj, last, onList }: { g: GameState; pv: { vote: Record<string, number>; counted: number }; proj: MmpResult | null; last: ElectionRecord; onList?: () => void }) {
  const name = (p: string) => (p === 'OTH' ? 'Others' : p === 'IND' ? 'Independents' : g.parties[p]?.short ?? p);
  // every party on the ballot, new ones included
  const ALL = [...new Set([...ORDER, ...Object.keys(pv.vote), ...Object.keys(proj?.total ?? {})])].filter((p) => p !== 'COAL');
  const rows = ALL.filter((p) => (pv.vote[p] ?? 0) > 0.05 || (last.primary as Record<string, number>)[lastKey(p)] > 0.3).sort((a, b) => (pv.vote[b] ?? 0) - (pv.vote[a] ?? 0));
  const house = proj?.house ?? 120;
  const maj = Math.floor(house / 2) + 1;
  const seatsOf = (p: string) => proj?.total[p] ?? 0;
  // the bar seats each bloc together (right on the left, left on the right); the table runs largest first
  const BAR = leftRightOrder(g, Object.keys(proj?.total ?? {}), proj?.total ?? {});
  const inBar = BAR.filter((p) => seatsOf(p) > 0);
  const inHouse = ALL.filter((p) => seatsOf(p) > 0).sort((a, b) => seatsOf(b) - seatsOf(a));
  const right = mmpBlocs().right.reduce((a, p) => a + seatsOf(p), 0);
  const left = mmpBlocs().left.reduce((a, p) => a + seatsOf(p), 0);
  const unaligned = inHouse.filter((p) => !mmpBlocs().left.includes(p) && !mmpBlocs().right.includes(p)).reduce((a, p) => a + seatsOf(p), 0);
  const maxV = Math.max(40, ...Object.values(pv.vote));
  return (
    <div className="nzn">
      <div className="en-ph">Party Vote ({pv.counted.toFixed(1)}% Counted)</div>
      <div className="nzn-votes">
        {rows.map((p) => {
          const v = pv.vote[p];
          const prev = (last.primary as Record<string, number>)[lastKey(p)];
          const d = v !== undefined && prev !== undefined ? v - prev : undefined;
          const qualifies = (v ?? 0) >= MMP_THRESHOLD || (proj?.electorates[p] ?? 0) > 0;
          return (
            <div key={p} className={`nzn-row ${qualifies || p === 'OTH' || p === 'IND' ? '' : 'out'}`}>
              <span className="sq" style={{ background: partyColor(g, p === 'OTH' ? undefined : p) }} />
              <span className="nzn-name">{name(p)}</span>
              <span className="nzn-bar">
                <i style={{ width: `${((v ?? 0) / maxV) * 100}%`, background: partyColor(g, p === 'OTH' ? undefined : p) }} />
                <em style={{ left: `${(MMP_THRESHOLD / maxV) * 100}%` }} title="5% threshold" />
              </span>
              <b className="num">{v ? v.toFixed(1) : '—'}</b>
              <span className={`num tiny ${d === undefined ? '' : d >= 0 ? 'up' : 'down'}`}>{d === undefined ? '' : `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`}</span>
            </div>
          );
        })}
        <div className="tiny muted">The dashed line marks the 5% threshold. A party under it shares in the list seats only if it wins an electorate.</div>
      </div>

      <div className="en-ph nzn-ph">
        Projected Parliament
        {proj && onList && (
          <button className="nzn-listbtn" onClick={onList}>
            List MPs ▸
          </button>
        )}
      </div>
      {proj ? (
        <>
          <div className="nzn-house" title={`${house} seats; ${maj} needed to govern`}>
            {inBar.map((p) => (
              <i key={p} style={{ flex: seatsOf(p), background: partyColor(g, p) }} title={`${name(p)} ${seatsOf(p)}`} />
            ))}
            <span className="nzn-maj" style={{ left: `${(maj / house) * 100}%` }} />
          </div>
          <div className="nzn-blocs">
            <span style={{ color: partyColor(g, 'LIB') }}>
              Right <b className="num">{right}</b>
            </span>
            <span className="tiny muted">{unaligned > 0 ? <>Unaligned <b className="num">{unaligned}</b> · </> : null}{maj} to govern</span>
            <span style={{ color: partyColor(g, 'ALP') }}>
              <b className="num">{left}</b> Left
            </span>
          </div>
          <table className="nzn-table">
            <thead>
              <tr>
                <th />
                <th className="r">Electorates</th>
                <th className="r">List</th>
                <th className="r">Seats</th>
              </tr>
            </thead>
            <tbody>
              {inHouse.map((p) => (
                <tr key={p}>
                  <td>
                    <span className="sq" style={{ background: partyColor(g, p) }} /> {name(p)}
                  </td>
                  <td className="r num">{proj.electorates[p] ?? 0}</td>
                  <td className="r num">{proj.list[p] ?? 0}</td>
                  <td className="r num">
                    <b>{seatsOf(p)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="tiny muted">
            {house} seats{proj.overhang ? `, with an overhang of ${proj.overhang}: ${Object.keys(proj.electorates)
              .filter((p) => (proj.electorates[p] ?? 0) > (proj.entitled[p] ?? 0) && proj.qualified.includes(p))
              .map(name)
              .join(' and ')} won more electorates than its party vote entitles it to` : ''}. Electorates are as they stand in the count; the list seats top each party up to its share of the party vote.
          </div>
        </>
      ) : (
        <div className="tiny muted">The first party votes are due from about 7:30pm.</div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the list MPs
type ListStatus = 'electorate' | 'list' | 'lostList' | 'lost' | 'out';
const STATUS_LABEL: Record<ListStatus, string> = { electorate: 'Won electorate', list: 'Elected from the list', lostList: 'Lost electorate, elected from the list', lost: 'Lost electorate', out: 'Not elected' };

/** Who each party's list sends to Parliament as the count stands: electorate winners skipped, the next names elected, the rest out. */
export function nzListOutcome(g: GameState, proj: MmpResult, winnerOf: (seatId: string) => { party: string; settled: boolean } | undefined) {
  const won = new Map<string, { seat: string; settled: boolean }>();
  for (const [seatId, seat] of Object.entries(g.seats)) {
    if (SEAT_BY_ID[seatId]?.list) continue;
    const w = winnerOf(seatId);
    const pid = w ? seat.candidates[w.party] : undefined;
    if (w && pid) won.set(pid, { seat: seatId, settled: w.settled });
  }
  const out: Record<string, { rank: number; id: string; note: string; seat?: string; status: ListStatus; settled: boolean }[]> = {};
  for (const party of Object.keys(proj.total)) {
    const list = g.partyLists?.[party] ?? partyList(g, party);
    let left = proj.list[party] ?? 0;
    out[party] = list.map((e, i) => {
      const w = won.get(e.id);
      let status: ListStatus;
      if (w) status = 'electorate';
      else if (left > 0) {
        left--;
        status = e.seat ? 'lostList' : 'list';
      } else status = e.seat ? 'lost' : 'out';
      return { rank: i + 1, id: e.id, note: e.note, seat: w?.seat ?? e.seat, status, settled: w?.settled ?? true };
    });
  }
  return out;
}

export function NzListBoard({ g, proj, winnerOf, final, onClose }: { g: GameState; proj: MmpResult; winnerOf: (seatId: string) => { party: string; settled: boolean } | undefined; final: boolean; onClose: () => void }) {
  const parties = ORDER.filter((p) => (proj.total[p] ?? 0) > 0 || (g.partyLists?.[p]?.length ?? 0) > 0).filter((p) => p !== 'IND' && p !== 'OTH').sort((a, b) => (proj.total[b] ?? 0) - (proj.total[a] ?? 0));
  const [party, setParty] = useState<string>(parties[0] ?? 'ALP');
  const [show, setShow] = useState<'all' | 'in' | 'out'>('all');
  const [hideElect, setHideElect] = useState(false);
  const [byParty, setByParty] = useState(false);
  const outcome = nzListOutcome(g, proj, winnerOf);
  const name = (p: string) => g.parties[p]?.name ?? p;
  const rowsFor = (p: string) =>
    (outcome[p] ?? []).filter((r) => {
      if (hideElect && r.status === 'electorate') return false;
      const elected = r.status === 'electorate' || r.status === 'list' || r.status === 'lostList';
      return show === 'all' || (show === 'in' ? elected : !elected);
    });
  const shown = byParty ? parties : [party];
  const verb = final ? '' : ' (projected)';
  return createPortal(
    <div className="nzl-scrim" role="dialog" aria-modal="true" aria-labelledby="nzl-title" data-noloc onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="nzl">
        <header className="nzl-head">
          <div>
            <div className="nzl-kicker">Election Night · Party Lists</div>
            <h2 id="nzl-title">Who The Lists Send To Parliament{verb}</h2>
          </div>
          <button className="nzl-x" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="nzl-tabs">
          {parties.map((p) => (
            <button key={p} className={!byParty && party === p ? 'on' : ''} style={{ ['--pc' as string]: partyColor(g, p) }} onClick={() => { setParty(p); setByParty(false); }}>
              <span className="sq" style={{ background: partyColor(g, p) }} /> {NZ_ABBR[p] ?? g.parties[p]?.short ?? p}
              <b className="num">{proj.list[p] ?? 0}</b>
            </button>
          ))}
          <button className={byParty ? 'on' : ''} onClick={() => setByParty(true)}>All Parties</button>
        </div>
        <div className="nzl-filters">
          <div className="seg-control">
            {(['all', 'in', 'out'] as const).map((v) => (
              <button key={v} className={show === v ? 'on' : ''} onClick={() => setShow(v)}>
                {v === 'all' ? 'Everyone On The List' : v === 'in' ? 'Elected' : 'Not Elected'}
              </button>
            ))}
          </div>
          <label className="nzl-check">
            <input type="checkbox" checked={hideElect} onChange={(e) => setHideElect(e.target.checked)} /> List candidates only (hide electorate winners)
          </label>
        </div>
        <div className="nzl-body">
          {shown.map((p) => {
            const rows = rowsFor(p);
            const all = outcome[p] ?? [];
            const lastIn = all.reduce((a, r, i) => (r.status === 'list' || r.status === 'lostList' ? i : a), -1);
            return (
              <section key={p} className="nzl-party">
                <div className="nzl-phead" style={{ borderLeftColor: partyColor(g, p) }}>
                  <b>{name(p)}</b>
                  <span className="tiny muted">
                    {proj.electorates[p] ?? 0} electorate{(proj.electorates[p] ?? 0) === 1 ? '' : 's'} · {proj.list[p] ?? 0} from the list · {proj.total[p] ?? 0} seats{(proj.list[p] ?? 0) > 0 ? ` · list cut-off at #${lastIn + 1}` : ''}
                  </span>
                </div>
                {rows.length === 0 ? (
                  <p className="tiny muted" style={{ padding: '6px 10px' }}>Nobody to show with these filters.</p>
                ) : (
                  <div className="nzl-rows">
                    {rows.map((r, k) => {
                      const person = g.people[r.id];
                      const cut = !hideElect && show === 'all' && r.rank - 1 === lastIn && k < rows.length - 1;
                      return (
                        <div key={r.id}>
                          <div className={`nzl-row s-${r.status} ${person?.isPlayer ? 'me' : ''}`}>
                            <span className="nzl-rank num">{r.rank}</span>
                            {person && <Avatar spec={person.avatar} party={partyColor(g, p)} size={30} rounded="circle" />}
                            <div className="nzl-who">
                              <b className="small">{person ? fullName(person) : r.id}{person?.isPlayer ? ' (you)' : ''}</b>
                              <span className="tiny muted">{r.note}{r.seat ? ` · ${SEAT_BY_ID[r.seat]?.name ?? r.seat}` : ' · List only'}</span>
                            </div>
                            <span className={`nzl-st s-${r.status}`} style={r.status === 'list' || r.status === 'lostList' ? { background: partyColor(g, p) } : undefined}>
                              {STATUS_LABEL[r.status]}{!r.settled ? ' (leading)' : ''}
                            </span>
                          </div>
                          {cut && <div className="nzl-cut"><span>List cut-off{final ? '' : ' as the count stands'}</span></div>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
        <footer className="nzl-foot tiny muted">Electorate winners take their seats first; the list fills the rest of each party's share of the party vote, in list order.{final ? '' : ' Places change as the count goes on.'}</footer>
      </div>
    </div>,
    document.body,
  );
}
