import { useEffect, useState } from 'react';
import { NationalTree } from './NationalTree';
import { FOCUS_WORD } from '../engine/nationalFocus';
import { useStore } from '../store';
import { Modal, partyColor } from './common';
import { Emblem, Glyph } from './Glyph';
import {
  FOCUSES, SCHOOLS, FOCUS_START_COST, FOCUS_UPGRADE_DAYS, LEVEL_NAME, LEVEL_SCALE, dropFocus, focusDaysToUpgrade, focusPrereq, focusSlots, focusUpgradeCost, focusUpkeepDaily, fxLine, nationOf, playerSchools, takeFocus, upgradeFocus, type FocusDef,
} from '../engine/nation';
import type { GameState } from '../engine/types';

const fxAt = (d: FocusDef, lvl: number) => d.effects.map((e) => fxLine({ ...e, amount: +(e.amount * LEVEL_SCALE[lvl - 1]).toFixed(2) })).join(' · ');

/** The political focus tree: one branch per school of thought, three focuses down each, three levels each. */
function PersonalTree() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const n = g.nation!;
  const reach = new Set(playerSchools(g).map((x) => x.id));
  const slots = focusSlots(g);
  const run = (fn: (d: GameState) => string | null, ok: string) => {
    const why = act((d) => fn(d)) as string | null;
    toast(why ?? ok);
  };
  return (
    <>
      <p className="ft-sum small">
        <b>{g.player.pc}</b> PC (+10/wk) · {n.focuses.length}/{slots} in force · {FOCUS_START_COST} PC to take · hold {FOCUS_UPGRADE_DAYS} days to level up
      </p>
      <div className="ft" style={{ ['--pc' as string]: partyColor(g, g.people[g.player.personId]?.party) } as React.CSSProperties}>
        {SCHOOLS.map((s) => {
          const ok = reach.has(s.id);
          const branch = FOCUSES.filter((f) => f.school === s.id);
          return (
            <div key={s.id} className={`ft-col ${ok ? '' : 'far'}`}>
              <div className="ft-head" data-tip={ok ? 'Within reach of your beliefs.' : 'Too far from your beliefs to take. Your beliefs open the schools closest to you.'}>
                {!ok && <Glyph name="lock" size={12} />}
                <b>{s.name}</b>
              </div>
              {branch.map((f, i) => {
                const held = n.focuses.find((x) => x.id === f.id);
                const best = n.focusBest?.[f.id] ?? 0;
                const pre = focusPrereq(f.id);
                const locked = !ok || (pre && (n.focusBest?.[pre.id] ?? 0) < 2);
                const lvl = held?.level ?? 1;
                const left = held ? focusDaysToUpgrade(g, held) : null;
                return (
                  <div key={f.id} className="ft-cell">
                    {i > 0 && <span className={`ft-link ${locked ? '' : 'on'}`} />}
                    <div
                      className={`ft-node ${held ? 'held' : ''} ${locked ? 'locked' : ''}`}
                      data-tip-title={f.name}
                      data-tip={`${f.desc} Level I: ${fxAt(f, 1)}. Level II: ${fxAt(f, 2)}. Level III: ${fxAt(f, 3)}. Upkeep ${focusUpkeepDaily(f, 1).toFixed(2)} to ${focusUpkeepDaily(f, 3).toFixed(2)} PC a day.${pre ? ` Needs ${pre.name} at Level II.` : ''}`}
                    >
                      <Emblem name={f.icon} size={38} on={!!held} />
                      <b className="ft-name">{f.name}</b>
                      <span className="ft-pips" aria-label={`Level ${held ? lvl : best}`}>
                        {[1, 2, 3].map((k) => (
                          <i key={k} className={(held ? lvl : best) >= k ? 'on' : ''}>{LEVEL_NAME[k - 1]}</i>
                        ))}
                      </span>
                      {held && (() => {
                        const tot = FOCUS_UPGRADE_DAYS;
                        const pct = left === null ? 1 : Math.min(1, Math.max(0, (tot - left) / tot));
                        return (
                          <span className="ft-prog" title={left === null ? 'Top level' : `${tot - (left ?? 0)} of ${tot} days to the next level`}>
                            <span style={{ width: `${pct * 100}%` }} />
                          </span>
                        );
                      })()}
                      <span className="ft-status tiny">
                        {held
                          ? left === null
                            ? 'Top level'
                            : left > 0
                              ? `Level Up in ${left} Days`
                              : `Ready: ${focusUpgradeCost(lvl)} PC`
                          : locked
                            ? pre && ok
                              ? `Needs ${pre.name} II`
                              : 'Out of Reach'
                            : `${FOCUS_START_COST} PC`}
                      </span>
                      {held ? (
                        <span className="row" style={{ gap: 3 }}>
                          {left === 0 && (
                            <button className="btn sm primary" disabled={g.player.pc < focusUpgradeCost(lvl)} onClick={() => run((d) => upgradeFocus(d, f.id), `${f.name} raised to Level ${LEVEL_NAME[lvl]}`)}>
                              Level Up
                            </button>
                          )}
                          <button className="btn sm" onClick={() => act((d) => dropFocus(d, f.id))}>Drop</button>
                        </span>
                      ) : (
                        !locked && (
                          <button className="btn sm primary" disabled={g.player.pc < FOCUS_START_COST || n.focuses.length >= slots} onClick={() => run((d) => takeFocus(d, f.id), `${f.name} is now in force`)}>
                            {best > 1 ? `Take at Level ${LEVEL_NAME[best - 1]}` : 'Take'}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      <p className="tiny muted" style={{ marginTop: 8 }}>
        Each branch runs top to bottom: a focus unlocks the one below it once it reaches Level II. Holding a focus for {FOCUS_UPGRADE_DAYS} days lets you raise it a level, which strengthens its effects by 60% and then 130%, and costs more political capital each day. Up to three focuses can be in force at once. Dropping a focus keeps its level and what it has unlocked: take it up again and it comes back at the level it reached.
      </p>
    </>
  );
}

/** The focus trees: the government's national focus, and the player's own political focus. */
export function FocusTree({ onClose, focus, tab: tab0 }: { onClose: () => void; focus?: string; tab?: 'national' | 'personal' }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const [tab, setTab] = useState<'national' | 'personal'>(tab0 ?? 'national');
  useEffect(() => {
    if (!g.nation) act((d) => void nationOf(d));
  }, []);
  if (!g.nation) return null;
  return (
    <Modal
      title={<h2 className="ft-title"><Glyph name="tree" size={20} /> Focus Tree</h2>}
      head={
        <div className="seg-mini ft-tabs">
          <button className={tab === 'national' ? 'on' : ''} onClick={() => setTab('national')} data-tip={`The government's ${FOCUS_WORD().toLowerCase()} focus tree: ideology, the economy, industry and domestic policy. Only the head of government chooses.`}>{FOCUS_WORD()} Focus</button>
          <button className={tab === 'personal' ? 'on' : ''} onClick={() => setTab('personal')} data-tip="Your own political focus: continuous bonuses you hold with political capital.">Political Focus</button>
        </div>
      }
      onClose={onClose}
      size="wide"
    >
      {tab === 'national' ? <NationalTree focusId={focus} /> : <PersonalTree />}
    </Modal>
  );
}
