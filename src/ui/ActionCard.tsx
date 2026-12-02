import { useState } from 'react';
import { useStore } from '../store';
import { ACTIONS, AUTOMATABLE, actionName, canAfford, type ActionDef, type ActionParams } from '../engine/actions';
import { money } from '../engine/helpers';
import type { GameState } from '../engine/types';
import { Glyph } from './Glyph';

const CAT_ICON: Record<string, string> = {
  Campaign: 'megaphone', 'Local Campaign': 'house', Electorate: 'pin', 'Dark Arts': 'key', Defection: 'swing', 'Leadership Contest': 'star', Leadership: 'flag', Media: 'paper', Money: 'coin', Networking: 'link', Parliament: 'parliament', 'Party Actions': 'party', Personal: 'bolt', Preselection: 'vote', Resignation: 'back', 'Your Faction': 'people',
};

/** One uniform action button, in the top bar's style: a symbol, the name and a line, then the costs. */
export function ActionCard({ g, a, title, desc, preset }: { g: GameState; a: ActionDef; title?: string; desc?: string; preset?: ActionParams }) {
  const open = useStore((s) => s.openModal);
  const cost = a.cost(g, preset);
  const why = a.unavailable(g) ?? canAfford(g, cost);
  const auto = g.player.auto?.[a.id] ?? 0;
  const rows: { k: string; icon: string; v: string }[] = [];
  if (cost.hours) rows.push({ k: 'Hours', icon: 'age', v: `${cost.hours}h` });
  if (cost.energy) rows.push({ k: 'Energy', icon: 'bolt', v: `−${cost.energy}` });
  if (cost.money) rows.push({ k: 'Money', icon: 'coin', v: `−${money(cost.money).replace('$', '')}` });
  if (cost.pc) rows.push({ k: 'Political capital', icon: 'columns', v: `−${cost.pc}` });
  const name = title ?? actionName(a, g);
  return (
    <button
      className={`acard2 ${why ? 'off' : ''}`}
      onClick={() => open({ kind: 'action', id: a.id, preset })}
      data-tip-title={name}
      data-tip={`${desc ?? a.desc}${why ? ` ${why}.` : ''} Costs: ${rows.map((r) => `${r.k.toLowerCase()} ${r.v}`).join(', ') || 'nothing'}.`}
    >
      <span className="acard2-ico"><Glyph name={CAT_ICON[a.category] ?? 'bolt'} size={14} /></span>
      <span className="acard2-main">
        <span className="acard2-name">
          {name}
          {auto > 0 && <span className="auto-chip">Auto ×{auto}</span>}
        </span>
        <span className="acard2-desc">{why ?? desc ?? a.desc}</span>
      </span>
      <span className="acard2-cost">
        {rows.slice(0, 4).map((r) => (
          <span key={r.k} className={`acard2-c ${r.k === 'Hours' ? 'h' : ''}`}>
            <Glyph name={r.icon} size={10} stroke={2.2} />
            <b className="num">{r.v}</b>
          </span>
        ))}
      </span>
    </button>
  );
}

export function ActionSection({ g, title, ids, cats, defaultOpen = true }: { g: GameState; title: string; ids?: string[]; cats?: string[]; defaultOpen?: boolean }) {
  const [openSec, setOpen] = useState(defaultOpen);
  const list = (ids ? ids.map((id) => ACTIONS.find((a) => a.id === id)!).filter(Boolean) : ACTIONS.filter((a) => cats?.includes(a.category))).filter((a) => !a.hidden?.(g));
  if (!list.length) return null;
  return (
    <section className="asec">
      <button className="asec-head" onClick={() => setOpen(!openSec)} aria-expanded={openSec}>
        <span>{title}</span>
        <svg viewBox="0 0 16 16" width="14" height="14" style={{ transform: openSec ? 'rotate(180deg)' : 'none' }} aria-hidden="true">
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
      {openSec && (
        <div className="asec-list">
          {list.map((a) => (
            <ActionCard key={a.id} g={g} a={a} />
          ))}
        </div>
      )}
    </section>
  );
}

export const isAutomatable = (id: string) => AUTOMATABLE.includes(id);
