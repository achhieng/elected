import { JUR } from '../engine/jur';
// Legislation hub: bills before Parliament, the bill builder, laws in force and the economy.
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Modal, PersonLink, partyColor } from './common';
import { TIMING, areaOf, describeProvision, type Provision } from '../data/policies';
import { active, agendaStatus, beliefsLean, dealUnits, estimateVotes, negotiateBillDeal, proposeAmendment, STAGES } from '../engine/legislation';
import { MoodCard } from './MoodCard';
import { crossbenchAsk } from '../engine/commitments';
import { CONCESSIONS } from '../engine/election';
import { inGovernment, isMP, withRng } from '../engine/helpers';
import { fmtDate } from '../engine/setup';
import { BillDetails } from './Divisions';
import { EconomyDash, LawImpact } from './EconomyDash';
import type { Bill, GameState } from '../engine/types';

type Tab = 'before' | 'agenda' | 'draft' | 'laws' | 'mood' | 'economy';
const bn = (v: number) => `${v >= 0 ? '+' : '−'}$${Math.abs(v).toFixed(1)}bn`;

export function Legislation({ onClose, area }: { onClose: () => void; area?: string }) {
  const g = useStore((s) => s.game)!;
  const openModal = useStore((s) => s.openModal);
  const [tab, setTab] = useState<Tab>(area ? 'draft' : 'before');
  return (
    <Modal title="Draft Legislation" onClose={onClose} size="wide" head={<><button className="btn sm primary" onClick={() => openModal({ kind: 'billWizard' })}>✍️ Draft A Bill</button> <button className="btn sm" onClick={() => openModal({ kind: 'stats' })}>Statistics</button></>}>
      <div className="lg-tabs">
        {([
          ['before', 'Bills Before Parliament'],
          ['agenda', 'Government Agenda'],
          ['draft', 'Draft A Bill'],
          ['laws', 'Laws In Force'],
          ['mood', 'Public Mood'],
          ['economy', 'The Economy'],
        ] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
        <button onClick={() => openModal({ kind: 'budget' })}>🏛️ The Budget</button>
        <button onClick={() => openModal({ kind: 'treasury' })}>💵 Treasury</button>
      </div>
      {tab === 'before' && <Before g={g} />}
      {tab === 'agenda' && <Agenda g={g} />}
      {tab === 'mood' && <MoodCard g={g} full />}
      {tab === 'draft' && <DraftLauncher area={area} />}
      {tab === 'laws' && <LawImpact g={g} />}
      {tab === 'economy' && <EconomyDash g={g} />}
    </Modal>
  );
}

const CAT_ICON: Record<string, string> = {
  Tax: '💵', 'Social Services': '🤝', Health: '🏥', Education: '🎓', Housing: '🏠', 'Employment and Workplace': '👷', 'Economy and Industry': '🏭', 'Environment and Energy': '🌏',
  Infrastructure: '🚆', 'Agriculture and Regions': '🌾', 'Communications and Arts': '📡', 'Justice and Policing': '⚖️', Immigration: '🛂', Defence: '🛡️', 'Indigenous Affairs': '🪃', 'Democracy and Integrity': '🗳️',
};

/** The government's program this term: one bill in each policy area. */
function Agenda({ g }: { g: GameState }) {
  const rows = agendaStatus(g);
  const done = rows.filter((r) => r.bill).length;
  const budget = g.bills.find((b) => b.budget);
  const stageLabel = (b: Bill) => (b.stage === 'assent' ? 'Law' : b.stage === 'defeated' ? 'Defeated' : b.stage === 'lapsed' ? 'Lapsed' : STAGES.find((x) => x.id === b.stage)?.label ?? b.stage);
  return (
    <div>
      <p className="small">
        The government brings one bill in each policy area per term. <b>{done} of {rows.length}</b> areas have a bill so far this term. The opposition answers with amendments rather than bills of its own.
      </p>
      {budget && (
        <div className="lg-agenda-budget">
          <b>🏛️ {budget.title}</b>
          <span className={`chip ${budget.stage === 'assent' ? 'pos' : budget.stage === 'defeated' ? 'neg' : ''}`}>{stageLabel(budget)}</span>
          <span className="tiny muted">{(budget.amendments ?? []).length} amendment{(budget.amendments ?? []).length === 1 ? '' : 's'} moved</span>
        </div>
      )}
      <div className="lg-agenda">
        {rows.map(({ cat, bill }) => (
          <div key={cat} className={`lg-ag ${bill ? (bill.stage === 'assent' ? 'law' : bill.stage === 'defeated' ? 'lost' : 'live') : 'todo'}`}>
            <div className="row between" style={{ gap: 6 }}>
              <b className="small">{CAT_ICON[cat] ?? '📘'} {cat}</b>
              <span className="chip">{bill ? stageLabel(bill) : 'To come'}</span>
            </div>
            {bill ? (
              <>
                <span className="small">{bill.title}</span>
                <span className="tiny muted">
                  <PersonLink id={bill.sponsorId} /> · {bill.effect?.goal}
                </span>
                {(bill.amendments ?? []).length > 0 && (
                  <span className="tiny">
                    Amendments: {(bill.amendments ?? []).map((a) => `${g.parties[a.party]?.short ?? a.party} ${a.status === 'passed' ? '✓' : a.status === 'defeated' ? '✕' : '…'}`).join(' · ')}
                  </span>
                )}
              </>
            ) : (
              <span className="tiny muted">No government bill yet this term.</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function StageTrack({ b }: { b: Bill }) {
  // a single-chamber parliament has no upper-house stage; a state's upper house goes by its own name
  const stages = STAGES.filter((st) => !(JUR.unicameral && st.id === 'senate')).map((st) => ({ ...st, label: st.id === 'senate' ? JUR.upperShort : st.id === 'house' && JUR.unicameral ? 'Third reading' : st.label }));
  const at = (id: string) => stages.findIndex((x) => x.id === id);
  const idx = b.stage === 'introduced' ? 0 : b.stage === 'debate' ? 1 : b.stage === 'committee' ? 2 : b.stage === 'assent' ? stages.length - 1 : b.stage === 'defeated' ? (b.house?.passed && !JUR.unicameral ? at('senate') : at('house')) : at('house');
  return (
    <div className="dvr-stages small-stages">
      {stages.map((st, k) => (
        <div key={st.id} className={`dvr-stage ${k < idx ? 'past' : k === idx ? 'now' : ''} ${k === idx && b.stage === 'defeated' ? 'fail' : ''}`}>
          <span />
          <small>{st.label}</small>
        </div>
      ))}
    </div>
  );
}

function WhipChips({ g, b }: { g: GameState; b: Bill }) {
  const shown = ['ALP', 'LIB', 'NAT', 'GRN', 'ONP'].filter((p) => g.parties[p]);
  return (
    <div className="dv-chips">
      {shown.map((p) => {
        const w = b.whips?.[p];
        return (
          <span key={p} className={w === 'aye' ? 'pos' : w === 'no' ? 'neg' : ''} style={{ borderLeft: `3px solid ${partyColor(g, p)}` }}>
            {g.parties[p].short} {w === 'aye' ? 'Aye' : w === 'no' ? 'No' : 'Free'}
          </span>
        );
      })}
    </div>
  );
}

function Before({ g }: { g: GameState }) {
  const live = g.bills.filter((b) => active(b) && b.area);
  const recent = g.bills.filter((b) => !active(b) && b.area && b.stage !== 'lapsed').slice(0, 8);
  return (
    <div className="lg-list">
      {!isMP(g) && <p className="small muted">You are not in the House, so you cannot vote or move amendments, but you can follow the legislation.</p>}
      {live.length === 0 && <p className="muted">No bills are before Parliament. Draft one, or wait for the government's next bill.</p>}
      {live.map((b) => <BillCard key={b.id} g={g} b={b} />)}
      {recent.length > 0 && (
        <>
          <h3 className="section-title" style={{ marginTop: 14 }}>Recent Results</h3>
          <table className="data small">
            <tbody>
              {recent.map((b) => (
                <tr key={b.id}>
                  <td><b>{b.title}</b></td>
                  <td>{b.stage === 'assent' ? <span className="chip pos">Royal Assent</span> : <span className="chip neg">Defeated</span>}</td>
                  <td className="r num">{JUR.unicameral ? '' : 'House '}{b.house?.ayes}–{b.house?.noes}{b.senate && !JUR.unicameral ? ` · ${JUR.upperShort} ${b.senate.ayes}–${b.senate.noes}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

function BillCard({ g, b }: { g: GameState; b: Bill }) {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [mode, setMode] = useState<'none' | 'amend' | 'deal' | 'details'>('none');
  const area = areaOf(b.area)!;
  const est = estimateVotes(g, b);
  const provs = [...area.provisions, ...TIMING];
  const [prov, setProv] = useState(provs[0].id);
  const pDef = provs.find((p) => p.id === prov)!;
  const [val, setVal] = useState<number>(b.provisions?.[prov] ?? pDef.default);
  const units = useMemo(() => dealUnits(g), [g]);
  const [unit, setUnit] = useState(units[0]?.id ?? '');
  const [conc, setConc] = useState(CONCESSIONS[0].id);
  const canAmend = isMP(g) && ['introduced', 'debate', 'committee'].includes(b.stage) && (!b.budget || inGovernment(g, g.people[g.player.personId].party));
  return (
    <div className="card lg-bill">
      <div className="row between wrap" style={{ gap: 8 }}>
        <div className="grow" style={{ minWidth: 220 }}>
          <b>{area.icon} {b.title}</b>
          <div className="tiny muted">
            <PersonLink id={b.sponsorId} /> · {b.budget ? 'The Budget' : b.government ? `Government bill${b.category ? ` · ${b.category}` : ''}` : `${g.parties[b.party]?.short} private member's bill`} · introduced {fmtDate(b.introduced, { day: 'numeric', month: 'short' })}
          </div>
        </div>
        <div className="lg-money">
          <b className="num" style={{ color: (b.costing?.total ?? 0) >= 0 ? 'var(--good)' : 'var(--bad)' }}>{bn(b.costing?.total ?? 0)}</b>
          <span className="tiny muted">over 4 years</span>
        </div>
      </div>
      <StageTrack b={b} />
      <WhipChips g={g} b={b} />
      <div className="tiny" style={{ marginTop: 4 }}>
        Whip count: {JUR.unicameral ? JUR.house : 'House'} <b>{est.house.ayes}–{est.house.noes}</b> ({est.house.ayes > est.house.noes ? 'would pass' : 'short of the numbers'}){JUR.unicameral ? null : <> · {JUR.upperShort} <b>{est.senate.ayes}–{est.senate.noes}</b></>}{isMP(g) ? ` · Your beliefs lean ${beliefsLean(g, b)}` : ''}
        {Object.keys(b.deals ?? {}).length > 0 && ` · Deals: ${Object.keys(b.deals!).map((u) => g.parties[u]?.short ?? g.people[u]?.last ?? u).join(', ')}`}
        {(b.amendments ?? []).some((a) => a.status === 'pending') && ` · ${(b.amendments ?? []).filter((a) => a.status === 'pending').length} amendment(s) pending`}
      </div>
      {(b.amendments ?? []).length > 0 && (
        <div className="lg-amds">
          {(b.amendments ?? []).map((a) => {
            const pr = provs.find((p) => p.id === a.provision);
            return (
              <span key={a.id} className={`lg-amd ${a.status}`} style={{ borderLeftColor: partyColor(g, a.party) }}>
                <b>{g.parties[a.party]?.short ?? a.party}</b> {pr ? `${pr.label.replace(/ \(now [^)]*\)/, '')}: ${describeProvision(pr, a.from)} → ${describeProvision(pr, a.to)}` : a.provision}
                <em>{a.status === 'pending' ? 'Pending' : a.status === 'passed' ? `Agreed ${a.ayes}–${a.noes}` : `Negatived ${a.ayes}–${a.noes}`}</em>
              </span>
            );
          })}
        </div>
      )}
      <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
        <button className="btn sm" onClick={() => setMode(mode === 'details' ? 'none' : 'details')}>Details</button>
        {canAmend && <button className="btn sm" onClick={() => setMode(mode === 'amend' ? 'none' : 'amend')}>Move An Amendment</button>}
        {isMP(g) && <button className="btn sm" onClick={() => setMode(mode === 'deal' ? 'none' : 'deal')}>Negotiate Votes</button>}
      </div>
      {mode === 'details' && <BillDetails b={b} />}
      {mode === 'amend' && (
        <div className="lg-panel">
          <div className="row wrap" style={{ gap: 6 }}>
            <select className="input" value={prov} onChange={(e) => { setProv(e.target.value); setVal(b.provisions?.[e.target.value] ?? provs.find((p) => p.id === e.target.value)!.default); }}>
              {provs.map((p) => <option key={p.id} value={p.id}>{p.label} (now {describeProvision(p, b.provisions?.[p.id] ?? p.default)})</option>)}
            </select>
            <ProvisionInput p={pDef} value={val} onChange={setVal} />
            <button className="btn sm primary" onClick={() => toast(act((d) => proposeAmendment(d, b.id, prov, val)) as string)}>Move Amendment (3h, 2 PC)</button>
          </div>
          <span className="tiny muted">Amendments are voted on before the bill in the end-of-month divisions. If agreed, the bill is re-costed.</span>
        </div>
      )}
      {mode === 'deal' && (
        <div className="lg-panel">
          {units.length === 0 ? (
            <span className="small muted">There is no crossbench to deal with.</span>
          ) : (
            <div className="row wrap" style={{ gap: 6 }}>
              <select className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
                {units.map((u) => <option key={u.id} value={u.id}>{u.label} ({u.where}){b.deals?.[u.id] ? ' · deal done' : ''}</option>)}
              </select>
              <select className="input" value={conc} onChange={(e) => setConc(e.target.value)}>
                <option value="legislation">Their priority legislation: {crossbenchAsk(g, unit)?.text.replace(/^Bring forward legislation: /, '') ?? '…'} (no PC; a promise)</option>
                {CONCESSIONS.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.pc} PC)</option>)}
              </select>
              <button className="btn sm primary" onClick={() => toast(act((d) => withRng(d, (rng) => negotiateBillDeal(d, rng, b.id, unit, conc))) as string)}>Offer</button>
            </div>
          )}
          <span className="tiny muted">Trade a concession for a crossbencher's or minor party's vote on this bill, in the House or the Senate.</span>
        </div>
      )}
    </div>
  );
}

function ProvisionInput({ p, value, onChange }: { p: Provision; value: number; onChange: (v: number) => void }) {
  if (p.options)
    return (
      <select className="input" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {p.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  return (
    <span className="lg-range">
      <input type="range" min={p.min} max={p.max} step={p.step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={p.label} />
      <b className="num">{describeProvision(p, value)}</b>
    </span>
  );
}

function DraftLauncher({ area }: { area?: string }) {
  const openModal = useStore((s) => s.openModal);
  return (
    <div className="lg-launch">
      <p>Write a bill in four steps: choose policies from more than 60 federal options (or a ready-made package), configure each measure, pay for it, and choose how to bring it forward.</p>
      <button className="btn primary lg" onClick={() => openModal({ kind: 'billWizard', area })}>
        ✍️ Open The Bill Builder
      </button>
    </div>
  );
}

