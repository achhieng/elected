// A little ring in a pop-out's corner that counts down and then carries on by itself: acknowledges,
// votes with the party, or takes the sensible default, so not every pop-out needs a click. Tap it
// to hold the pop-out open; the menu sets the time or turns it off.
import { useEffect, useRef, useState } from 'react';
import { autoPrefs, sfx, type Sfx } from './sfx';

export function AutoRing({ id, onDone, label = 'Continuing', hold }: { id: string; onDone: () => void; label?: string; hold?: boolean }) {
  const secs = autoPrefs().secs;
  const on = autoPrefs().on && !hold;
  const [left, setLeft] = useState(secs);
  const [paused, setPaused] = useState(false);
  // the count holds while the pointer rests on one of the pop-out's choices, so reading one is never cut short
  const [hover, setHover] = useState(false);
  const fired = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;
  // time left when last paused, and when the current run started
  const remain = useRef(secs);
  const t0 = useRef(0);
  useEffect(() => {
    setLeft(secs);
    setPaused(false);
    remain.current = secs;
    fired.current = false;
  }, [id, secs]);
  useEffect(() => {
    if (!on) return;
    const over = (e: Event) => {
      const t = e.target as HTMLElement | null;
      const b = t?.closest?.('button, .btn, [role="button"], .choice, .dp-choice') as HTMLElement | null;
      setHover(!!b && !b.classList.contains('auto-ring') && !!b.closest(POPOUTS));
    };
    const leave = () => setHover(false);
    document.addEventListener('mouseover', over, true);
    document.addEventListener('mouseleave', leave);
    return () => {
      document.removeEventListener('mouseover', over, true);
      document.removeEventListener('mouseleave', leave);
    };
  }, [on]);
  const held = paused || hover;
  // the ring drains with a CSS animation (cheap); a timer once a second for the number, one at the end
  useEffect(() => {
    if (!on || held) return;
    t0.current = performance.now();
    const end = window.setTimeout(() => {
      if (fired.current) return;
      fired.current = true;
      setLeft(0);
      done.current();
    }, remain.current * 1000);
    const iv = window.setInterval(() => setLeft(Math.max(0, remain.current - (performance.now() - t0.current) / 1000)), 250);
    return () => {
      window.clearTimeout(end);
      window.clearInterval(iv);
      remain.current = Math.max(0, remain.current - (performance.now() - t0.current) / 1000);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, held, id]);
  if (!on) return null;
  const r = 13;
  const C = 2 * Math.PI * r;
  return (
    <button
      type="button"
      className={`auto-ring ${held ? 'paused' : ''}`}
      data-sfx="tick"
      onClick={(e) => {
        e.stopPropagation();
        setPaused(!paused);
      }}
      aria-label={paused ? `Held open. Tap to resume ${label.toLowerCase()} in ${Math.ceil(left)} seconds` : `${label} in ${Math.ceil(left)} seconds. Tap to hold`}
      title={paused ? 'Held open: tap to carry on' : `${label} automatically: tap to hold`}
    >
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
        <circle cx="17" cy="17" r={r} className="ar-track" />
        <circle
          key={id}
          cx="17"
          cy="17"
          r={r}
          className="ar-fill"
          strokeDasharray={C}
          transform="rotate(-90 17 17)"
          style={{ ['--C' as string]: `${C}`, animationDuration: `${secs}s`, animationPlayState: held ? 'paused' : 'running' } as React.CSSProperties}
        />
      </svg>
      <b>{held ? '❚❚' : Math.ceil(left)}</b>
    </button>
  );
}

/** A short sound when a screen opens. */
export function OpenCue({ kind }: { kind: Sfx }) {
  useEffect(() => sfx(kind), [kind]);
  return null;
}

/** Enter answers whatever pop-out is on top: acknowledges, continues, votes, or takes the choice
 *  marked Auto. Typing in a box is left alone, and a focused button presses itself. */
const POPOUTS = '.popup, .fdone, .dv, .cc, .pr, .cf, .fw, .m-sheet';
export function installEnterKey() {
  if (typeof document === 'undefined' || (window as unknown as { __enter?: boolean }).__enter) return;
  (window as unknown as { __enter?: boolean }).__enter = true;
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const all = [...document.querySelectorAll<HTMLElement>(POPOUTS)].filter((x) => x.offsetParent !== null || getComputedStyle(x).position === 'fixed');
      const top = all[all.length - 1];
      if (!top) return;
      // a button already focused inside the pop-out presses itself
      if (t && t.tagName === 'BUTTON' && top.contains(t)) return;
      const auto = top.querySelector('.auto-tag')?.closest('button') as HTMLButtonElement | null;
      const prim = [...top.querySelectorAll<HTMLButtonElement>('.btn.primary, .fw-btn')].filter((b) => !b.disabled && b.offsetParent !== null);
      const btn = auto ?? prim[prim.length - 1];
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      btn.click();
    },
    { capture: true },
  );
}
