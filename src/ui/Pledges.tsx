// The campaign launch (a leader picks three pledges) and the pledge tracker.
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Modal } from './common';
import { pledgeOptions, makePledges, pledgeProgress, statNow, type Pledge } from '../engine/pledges';
import { partyOfLeaderRole } from '../engine/helpers';
import { fmtDate } from '../engine/setup';
import { fmt, type Unit } from './stats/meta';
import type { GameState } from '../engine/types';

const money = (a: number) => (Math.abs(a) < 0.05 ? 'Cost neutral' : `${a < 0 ? 'Costs' : 'Saves'} $${Math.abs(a).toFixed(1)}bn a year`);
const v = (x: number, unit: string) => fmt(x, unit as Unit);

/** Sixty days out: the leader launches the campaign with three pledges. */
export function PledgeLaunch({ onClose }: { onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const party = partyOfLeaderRole(g) ?? g.people[g.player.personId].party;
  const options = useMemo(() => pledgeOptions(g, party), [g.electionDate, party]);
  const [picked, setPicked] = useState<string[]>([]);
  const days = Math.round((new Date(g.electionDate).getTime() - new Date(g.date).getTime()) / 864e5);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 3 ? p : [...p, id]));
  const launch = () => {
    const picks = options.filter((o) => picked.includes(o.id));
    act((d) => {
      makePledges(d, picks);
      delete d.flags.pledgeDue;
    });
    toast('The campaign is launched: your three pledges are in every newspaper.');
    onClose();
  };
  return (
    <Modal
      title="Campaign Launch: Your Three Pledges"
      onClose={onClose}
      size="wide"
      foot={
        <>
          <span className="small muted grow">
            {picked.length}/3 chosen. Each pledge is a law to pass and a number to move by the following election. Keep them and voters reward you; break them and your opponents will not let anyone forget.
          </span>
          <button className="btn" onClick={onClose}>
            Decide Later
          </button>
          <button className="btn primary" disabled={picked.length !== 3} onClick={launch}>
            Launch The Campaign
          </button>
        </>
      }
    >
      <p className="small" style={{ marginTop: 0 }}>
        {days} days to polling day on <b>{fmtDate(g.electionDate)}</b>. As leader of the {g.parties[party]?.name}, choose the three promises your campaign will be built around.
      </p>
      <div className="pledge-grid">
        {options.map((o) => {
          const on = picked.includes(o.id);
          return (
            <button key={o.id} className={`pledge-card ${on ? 'on' : ''}`} onClick={() => toggle(o.id)} aria-pressed={on}>
              <div className="pledge-top">
                <span className="pledge-icon">{o.icon}</span>
                <span className="tiny muted">{o.policyName}</span>
                {on && <span className="pledge-n">{picked.indexOf(o.id) + 1}</span>}
              </div>
              <b className="pledge-text">{o.text}</b>
              <div className="pledge-row">
                <span className="tiny muted">Legislation</span>
                <span className="small">{o.measureLabel}</span>
              </div>
              <div className="pledge-row">
                <span className="tiny muted">Measured by</span>
                <span className="small">
                  {o.metricLabel}: {v(o.baseline, o.unit)} → <b>{v(o.target, o.unit)}</b>
                </span>
              </div>
              <span className="tiny muted">{money(o.cost)}</span>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

const STATUS: Record<Pledge['status'], { label: string; cls: string }> = {
  made: { label: 'Promised', cls: 'made' },
  legislated: { label: 'Law Passed', cls: 'legislated' },
  kept: { label: 'Kept', cls: 'kept' },
  broken: { label: 'Broken', cls: 'broken' },
  void: { label: 'Not Elected', cls: 'void' },
};

/** The player's pledges and how each is going. */
export function PledgeList({ g }: { g: GameState }) {
  const open = useStore((s) => s.openModal);
  const list = (g.pledges ?? []).filter((p) => p.jur === (g.settings.jurisdiction ?? 'federal')).slice(-6).reverse();
  const due = !!g.flags.pledgeDue && g.flags.pledgesMade !== g.electionDate;
  if (!list.length && !due) return null;
  return (
    <div className="card pledges">
      <div className="row between">
        <b className="small">Campaign Pledges</b>
        {due && (
          <button className="btn sm primary" onClick={() => open({ kind: 'pledges' })}>
            Choose Your Pledges
          </button>
        )}
      </div>
      {list.map((p) => {
        const prog = pledgeProgress(g, p);
        const now = p.final ?? statNow(g, p.metric) ?? p.baseline;
        const live = p.status === 'made' || p.status === 'legislated';
        return (
          <div key={p.id + p.election} className="pledge-line">
            <div className="row between" style={{ gap: 8 }}>
              <span className="small">
                {p.icon} {p.text}
              </span>
              <span className={`pledge-status ${STATUS[p.status].cls}`}>{STATUS[p.status].label}</span>
            </div>
            <div className="tiny muted">
              {p.metricLabel}: {v(p.baseline, p.unit)} → {v(now, p.unit)} (target {v(p.target, p.unit)}){p.due ? ` · judged ${fmtDate(p.due, { month: 'short', year: 'numeric' })}` : ` · election ${fmtDate(p.election, { month: 'short', year: 'numeric' })}`}
            </div>
            <div className="pledge-bar">
              <i style={{ width: `${Math.max(0, Math.min(100, prog * 100))}%` }} />
            </div>
            {live && p.status === 'made' && p.due && (
              <button className="btn sm" onClick={() => open({ kind: 'billWizard', preset: { picks: { [p.policyId]: { [p.measureId]: p.option } }, title: undefined, note: `Delivers your campaign pledge: ${p.text}` } })}>
                Legislate It
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
