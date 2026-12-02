import { gunzipSync, strFromU8 } from 'fflate';
import GEODATA from 'virtual:geodata';

// The maps' data built into the game's script (see embedGeodata in vite.config.ts): gzipped JSON in
// base64, by file name. Decoded once, on first use.
const CACHE: Record<string, unknown> = {};
export let embeddedError = '';
export function embedded<T>(name: string): Promise<T | null> {
  if (name in CACHE) return Promise.resolve(CACHE[name] as T | null);
  const b64 = (GEODATA as Record<string, string>)[name];
  if (!b64) return Promise.resolve(null);
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const v = JSON.parse(strFromU8(gunzipSync(bytes))) as T;
    CACHE[name] = v;
    return Promise.resolve(v);
  } catch (e) {
    embeddedError = String((e as Error)?.message ?? e);
    return Promise.resolve(null);
  }
}
