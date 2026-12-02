// The layout follows the device. Phones (either way up) and tablets held upright get the one-panel
// layout with a tab bar (a side rail when a phone lies on its side); tablets on their side and
// computers get the full desktop layout, with bigger touch targets on a touch screen. The player can
// override the choice from the menu.
import { useEffect, useState } from 'react';

// phones, phones on their side, and tablets held upright
const Q = '(max-width: 760px), (max-width: 1100px) and (orientation: portrait), (max-height: 520px) and (pointer: coarse), (max-height: 520px) and (max-width: 1000px)';
const LAND = '(orientation: landscape)';
const TOUCH = '(pointer: coarse)';
export type LayoutPick = 'auto' | 'phone' | 'desktop';
const KEY = 'elected.layout';
const listeners = new Set<() => void>();
export function layoutPick(): LayoutPick {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'phone' || v === 'desktop' ? v : 'auto';
  } catch {
    return 'auto';
  }
}
export function setLayoutPick(v: LayoutPick) {
  try {
    if (v === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, v);
  } catch {
    /* storage unavailable: the choice lasts this visit */
  }
  memo = v;
  listeners.forEach((f) => f());
}
let memo: LayoutPick | null = null;
const pick = () => (memo ??= layoutPick());
const mm = (q: string) => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(q).matches;

export function isMobileNow() {
  const p = pick();
  return p === 'phone' ? true : p === 'desktop' ? false : mm(Q);
}
/** What the device looks like right now, for the menu. */
export function deviceKind() {
  const touch = mm(TOUCH);
  const w = typeof window !== 'undefined' ? Math.min(window.innerWidth, window.innerHeight) : 900;
  return touch ? (w < 600 ? 'phone' : 'tablet') : 'computer';
}
export function useMobile() {
  const [m, setM] = useState(isMobileNow);
  const [land, setLand] = useState(() => mm(LAND));
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia(Q);
    const lq = window.matchMedia(LAND);
    const on = () => {
      setM(isMobileNow());
      setLand(lq.matches);
    };
    mq.addEventListener?.('change', on);
    lq.addEventListener?.('change', on);
    window.addEventListener('resize', on);
    listeners.add(on);
    on();
    return () => {
      mq.removeEventListener?.('change', on);
      lq.removeEventListener?.('change', on);
      window.removeEventListener('resize', on);
      listeners.delete(on);
    };
  }, []);
  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle('is-mobile', m);
    el.classList.toggle('is-land', m && land);
    el.classList.toggle('is-touch', mm(TOUCH));
  }, [m, land]);
  return m;
}
