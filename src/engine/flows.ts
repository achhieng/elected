// Where the player's resources came from and went: political capital, money, volunteers, integrity,
// recognition and energy, attributed to what moved them (an action, the week's allowance, focuses,
// events) for this week and last. The top bar's tooltips list them, green for what added and red for
// what took away.
import type { GameState } from './types';

export type FlowKey = 'pc' | 'money' | 'volunteers' | 'integrity' | 'recognition' | 'energy' | 'popularity';
type Snap = Record<FlowKey, number>;
export type Flows = Partial<Record<FlowKey, Record<string, number>>>;

function snap(s: GameState): Snap {
  const st = s.player.stats;
  return { pc: s.player.pc, money: s.player.money, volunteers: s.player.volunteers, integrity: st.integrity, recognition: st.recognition, energy: s.player.energy, popularity: st.localPopularity };
}

function add(s: GameState, label: string, a: Snap, b: Snap) {
  const f = ((s.player.flows ??= { now: {} }).now ??= {});
  for (const k of Object.keys(a) as FlowKey[]) {
    const d = b[k] - a[k];
    if (Math.abs(d) < 1e-6) continue;
    const m = (f[k] ??= {});
    m[label] = (m[label] ?? 0) + d;
  }
}

/** Run something and file whatever it did to the player's resources under a label. */
export function tracked<T>(s: GameState, label: string, fn: () => T): T {
  const a = snap(s);
  const out = fn();
  add(s, label, a, snap(s));
  return out;
}

/** A running checkpoint through the week: each call files the change since the last one. */
export function checkpoints(s: GameState) {
  let a = snap(s);
  return (label: string) => {
    const b = snap(s);
    add(s, label, a, b);
    a = b;
  };
}

/** A new week: this week's flows become last week's. */
export function rollFlows(s: GameState) {
  s.player.flows = { now: {}, last: s.player.flows?.now };
}
