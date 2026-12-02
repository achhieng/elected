// Download the offline street map: OpenFreeMap's vector tiles (OpenStreetMap data, © OpenMapTiles
// © OpenStreetMap contributors) for Australia and New Zealand, packed into public/tiles/ as bundles
// the game reads when the live map can't be reached (offline, or a network that blocks it).
//
//   npm run tiles                # zoom 0-7 everywhere, 8-10 around every town with a polling place,
//                                # 11-12 within a few km of every polling place
//   npm run tiles -- --max 10    # smaller: stop at zoom 10
//
// Needs Node 18+ and an internet connection; it takes a while (tens of thousands of tiles) and makes
// a few hundred MB. Re-running skips bundles already written. Without it the game still uses the
// live OpenFreeMap street map whenever it is online.
import { gzipSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'tiles');
const MAX = Number(process.argv[process.argv.indexOf('--max') + 1]) || 12;
const DRY = process.argv.includes('--dry');

const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};
const want = new Set();
const add = (z, x, y) => want.add(`${z}/${x}/${y}`);
function box(z, w, s, e, n) {
  for (let x = lon2x(w, z); x <= lon2x(e, z); x++) for (let y = lat2y(n, z); y <= lat2y(s, z); y++) add(z, x, y);
}
// zoom 0-7: all of Australia and New Zealand
for (let z = 0; z <= Math.min(7, MAX); z++) {
  box(z, 112, -44.5, 154.5, -9);
  box(z, 165.5, -47.8, 179, -34);
}
// every polling place the game knows (src/data/geoView.json)
const gv = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'geoView.json'), 'utf8'));
const pts = [];
for (const jur of Object.values(gv.booths)) for (const seat of Object.values(jur)) for (const k of ['o', 'e']) for (const b of seat[k] ?? []) if (typeof b[1] === 'number') pts.push([b[1], b[2]]);
const km = (d, lat) => [d / (111.3 * Math.cos((lat * Math.PI) / 180)), d / 111.3];
for (const [lon, lat] of pts) {
  for (const [z, r] of [[8, 40], [9, 25], [10, 12], [11, 5], [12, 3]]) {
    if (z > MAX) continue;
    const [dx, dy] = km(r, lat);
    box(z, lon - dx, lat - dy, lon + dx, lat + dy);
  }
}
console.log(pts.length, 'polling places;', want.size, 'tiles to fetch up to zoom', MAX);

// bundles: zoom 0-7 in one; deeper tiles grouped under their zoom-7 tile, split into zoom-8 or zoom-9
// groups where a group would be too large (the game looks for 7, then 8, then 9)
const groups = new Map();
const LIMIT = 700;
const under = (k, l) => {
  const [z, x, y] = k.split('/').map(Number);
  return `${l}/${x >> (z - l)}/${y >> (z - l)}`;
};
const deep = [...want].filter((k) => +k.split('/')[0] > 7);
function place(keys, l) {
  const by = new Map();
  for (const k of keys) {
    const g = under(k, l);
    (by.get(g) ?? by.set(g, []).get(g)).push(k);
  }
  for (const [g, ks] of by) {
    if (ks.length > LIMIT && l < 9) place(ks, l + 1);
    else groups.set(g, ks);
  }
}
place(deep, 7);
groups.set('base', [...want].filter((k) => +k.split('/')[0] <= 7));
console.log(groups.size, 'bundles');
if (DRY) process.exit(0);
mkdirSync(OUT, { recursive: true });

const tj = await (await fetch('https://tiles.openfreemap.org/planet')).json();
const TPL = tj.tiles[0];
async function tile(k, tries = 4) {
  const [z, x, y] = k.split('/');
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(TPL.replace('{z}', z).replace('{x}', x).replace('{y}', y));
      if (r.status === 204 || r.status === 404) return null;
      if (!r.ok) throw new Error(String(r.status));
      const b = Buffer.from(await r.arrayBuffer());
      return b.length ? gzipSync(b, { level: 9 }).toString('base64') : null;
    } catch {
      await new Promise((ok) => setTimeout(ok, 800 * (i + 1)));
    }
  }
  return null;
}
let done = 0;
const names = [];
for (const [g, ks] of groups) {
  const file = join(OUT, `${g.replace(/\//g, '_')}.json`);
  names.push(g);
  if (existsSync(file)) { done += ks.length; continue; }
  const out = {};
  for (let i = 0; i < ks.length; i += 24) {
    const part = ks.slice(i, i + 24);
    const got = await Promise.all(part.map((k) => tile(k)));
    part.forEach((k, j) => got[j] && (out[k] = got[j]));
  }
  writeFileSync(file, JSON.stringify(out));
  done += ks.length;
  process.stdout.write(`\r${done} / ${want.size} tiles`);
}
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ maxzoom: MAX, bundles: names }));
console.log('\nwritten to public/tiles/');
