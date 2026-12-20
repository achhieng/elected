// Inside a game action the state is an immer draft, and every read of a draft goes through a proxy. Code
// that reads a great deal and writes nothing (a whole-House projection, the count on election night) is
// several times faster reading the plain objects underneath.
import { current, isDraft } from 'immer';

/**
 * A read-only view of a state that may be a draft: each top-level field is read once, as the plain value
 * it holds now (immer hands back the untouched original at no cost when the field has not been changed
 * in this action). Fields named in `skip` stay drafts (the ones the caller is writing to).
 */
export function plainView<T extends object>(state: T, skip: string[] = []): T {
  if (!isDraft(state)) return state;
  const cache = new Map<string | symbol, unknown>();
  return new Proxy(state, {
    get(t, k) {
      if (cache.has(k)) return cache.get(k);
      const v = (t as Record<string | symbol, unknown>)[k];
      const out = typeof k === 'string' && !skip.includes(k) && isDraft(v) ? current(v) : v;
      cache.set(k, out);
      return out;
    },
  }) as T;
}
