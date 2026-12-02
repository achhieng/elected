import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { Glyph } from './Glyph';
import { bn, nationFigures } from './nationData';
import { ECON_LEVELS, levelFromEconomy } from '../engine/nation';
import type { GameState } from '../engine/types';

/** The quick statistics button on the top bar, and its compact overview. */
export function QuickStats({ g }: { g: GameState }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const openModal = useStore((s) => s.openModal);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, [open]);
  const e = g.national.economy;
  const f = nationFigures(g);
  const lvl = g.nation?.econLevel ?? levelFromEconomy(e.growth, e.unemployment);
  const rows: { icon: string; k: string; v: string; tip: string; bad?: boolean }[] = [
    { icon: 'econ', k: 'Economy', v: ECON_LEVELS[lvl].name, tip: 'Where the economic cycle stands.' },
    { icon: 'up', k: 'GDP Growth', v: `${e.growth.toFixed(1)}%`, tip: 'Real growth over the year.', bad: e.growth < 1 },
    { icon: 'career', k: 'Unemployment', v: `${e.unemployment.toFixed(1)}%`, tip: 'Share of the labour force looking for work.', bad: e.unemployment > 5.5 },
    { icon: 'coin', k: 'Inflation', v: `${e.inflation.toFixed(1)}%`, tip: 'Annual consumer price inflation.', bad: e.inflation > 3.5 },
    { icon: 'bank', k: 'Cash Rate', v: `${e.cashRate.toFixed(2)}%`, tip: 'The central bank’s policy rate.' },
    { icon: 'hands', k: 'Wages Growth', v: `${e.wages.toFixed(1)}%`, tip: 'Annual growth in pay.', bad: e.wages < e.inflation },
    { icon: 'balance', k: f.balance >= 0 ? 'Surplus' : 'Deficit', v: bn(f.balance, true), tip: 'Revenue less spending this year.', bad: f.balance < 0 },
    { icon: 'debt', k: 'Debt', v: `${f.debtPct.toFixed(0)}% of GDP`, tip: `${bn(f.debtBn)} owed.` },
    { icon: 'scale', k: 'Corruption', v: g.nation ? `${Math.round(g.nation.corruption)}/100` : '—', tip: 'Rises with scandals.' },
  ];
  return (
    <div className="qs" ref={ref}>
      <button className={`tb-stat ${open ? 'on' : ''}`} onClick={() => setOpen(!open)} data-tip-title="Quick Statistics" data-tip={open ? undefined : 'The key numbers at a glance. Click for the overview; F5 opens the full Elected Statistics.'} data-tip-key="F5" aria-label="Quick statistics" aria-expanded={open}>
        <span className="tb-stat-icon"><Glyph name="chart" size={14} /></span>
        <span className="tb-stat-value num">{e.growth.toFixed(1)}%</span>
      </button>
      {open && (
        <div className="qs-pop" role="dialog" aria-label="Quick statistics">
          <div className="qs-head">
            <Glyph name="chart" size={13} /> <b>At a Glance</b>
          </div>
          {rows.map((r) => (
            <div key={r.k} className="qs-row" data-tip={r.tip}>
              <Glyph name={r.icon} size={13} />
              <span className="grow">{r.k}</span>
              <b className={`num ${r.bad ? 'bad' : ''}`}>{r.v}</b>
            </div>
          ))}
          <button className="btn sm primary qs-more" onClick={() => { setOpen(false); openModal({ kind: 'stats' }); }}>
            Full Statistics <kbd>F5</kbd>
          </button>
        </div>
      )}
    </div>
  );
}
