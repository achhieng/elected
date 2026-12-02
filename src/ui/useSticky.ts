// A bit of view state that survives leaving and coming back (and reloading): the map mode you were
// looking at on election night, say.
import { useEffect, useState } from 'react';

const mem: Record<string, unknown> = {};
export function useSticky<T>(key: string, init: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    if (key in mem) return mem[key] as T;
    try {
      const s = localStorage.getItem(`elected.view.${key}`);
      if (s !== null) return JSON.parse(s) as T;
    } catch {
      /* storage unavailable */
    }
    return init;
  });
  useEffect(() => {
    mem[key] = v;
    try {
      localStorage.setItem(`elected.view.${key}`, JSON.stringify(v));
    } catch {
      /* storage unavailable: it lasts this visit */
    }
  }, [key, v]);
  return [v, setV];
}
