import { US_STATE_CODE, CA_PROV_CODE } from '../engine/jur';
// The polling place map on a real street map: MapLibre drawing OpenStreetMap streets (OpenFreeMap's
// tiles, or the street tiles published beside the game when those can't be reached), the seat's real
// boundary from its electoral commission, and every polling place at the spot its street address
// geocodes to. Light and dark versions, in the results pages' own type and colours.
import { embedded } from './embedded';
import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

export type StreetBooth = {
  name: string;
  lon: number;
  lat: number;
  votes: number;
  early: boolean;
  reported: boolean;
  colour?: string;
};
export type FC = { type: 'FeatureCollection'; features: Feature[] };
export type Feature = { type: 'Feature'; id?: number; properties: Record<string, unknown>; geometry: { type: string; coordinates: any } };

// ---------------------------------------------------------------- tiles: online first, then the bundled set
const ONLINE = 'https://tiles.openfreemap.org/planet';
const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export type TileMode = { kind: 'online' } | { kind: 'bundle'; maxzoom: number } | { kind: 'none' };
let tileMode: Promise<TileMode> | null = null;
const BUN: { set: Record<string, 1>; cache: Map<string, Promise<Record<string, string>>> } = { set: {}, cache: new Map() };
function withTimeout<T>(p: Promise<T>, ms: number) {
  return Promise.race([p, new Promise<T>((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
}
function bundleKey(z: number, x: number, y: number) {
  if (z <= 7) return 'base';
  for (let l = 7; l <= 9 && l <= z; l++) {
    const k = `${l}/${x >> (z - l)}/${y >> (z - l)}`;
    if (BUN.set[k]) return k;
  }
  return null;
}
function loadBundle(key: string) {
  const hit = BUN.cache.get(key);
  if (hit) {
    BUN.cache.delete(key);
    BUN.cache.set(key, hit);
    return hit;
  }
  const p = fetch(`tiles/${key.replace(/\//g, '_')}.json`).then((r) => {
    if (!r.ok) throw new Error(`bundle ${r.status}`);
    return r.json() as Promise<Record<string, string>>;
  });
  BUN.cache.set(key, p);
  p.catch(() => BUN.cache.delete(key));
  if (BUN.cache.size > 14) BUN.cache.delete(BUN.cache.keys().next().value!);
  return p;
}
async function bundleTile(z: number, x: number, y: number): Promise<ArrayBuffer> {
  const key = bundleKey(z, x, y);
  if (!key) return new ArrayBuffer(0);
  const b = await loadBundle(key);
  const s = b[`${z}/${x}/${y}`];
  if (!s) return new ArrayBuffer(0);
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export function pickTiles(): Promise<TileMode> {
  if (tileMode) return tileMode;
  tileMode = (async () => {
    try {
      // two goes, with room for a phone on a slow connection
      for (let i = 0; i < 2; i++) {
        try {
          const r = await withTimeout(fetch(ONLINE), 9000);
          const j = await r.json();
          // a tile itself, too: a page can reach the index and still be refused the tiles
          const t = await withTimeout(fetch(String(j.tiles[0]).replace('{z}', '10').replace('{x}', '924').replace('{y}', '628')), 9000);
          if (t.ok) return { kind: 'online' } as TileMode;
        } catch {
          /* again, then the bundled tiles */
        }
      }
    } catch {
      /* fall through to the bundled tiles */
    }
    try {
      const m = await withTimeout(
        fetch('tiles/manifest.json').then((r) => (r.ok ? r.json() : Promise.reject())),
        6000,
      );
      for (const k of m.bundles as string[]) BUN.set[k] = 1;
      maplibregl.addProtocol('bundle', async (params) => {
        const mm = params.url.match(/(\d+)\/(\d+)\/(\d+)$/)!;
        return { data: await bundleTile(+mm[1], +mm[2], +mm[3]) };
      });
      return { kind: 'bundle', maxzoom: m.maxzoom ?? 12 } as TileMode;
    } catch {
      // no streets this time: ask again the next time a map opens
      setTimeout(() => (tileMode = null), 0);
      return { kind: 'none' } as TileMode;
    }
  })();
  return tileMode;
}

// ---------------------------------------------------------------- boundaries and place names, fetched once
const BOUNDS: Record<string, Promise<FC | null>> = {};
export function boundaryFile(jur: string) {
  // a US state game's districts are in one file per state
  const file = jur === 'federal' ? 'au' : jur === 'usst' ? `usst-${US_STATE_CODE}` : jur === 'caprov' ? `caprov-${CA_PROV_CODE}` : jur;
  if (!(file in BOUNDS))
    BOUNDS[file] = (async () => {
      // built into the page first; the artifact's file only if this copy has none
      const inPage = await embedded<FC>(file);
      if (inPage) return inPage;
      // a phone on a weak connection can drop the first try: three goes, and a miss is not kept
      for (let i = 0; i < 3; i++) {
        try {
          const r = await fetch(`data/${file}.json`, i ? { cache: 'reload' } : undefined);
          if (r.ok) return (await r.json()) as FC;
        } catch {
          /* try again */
        }
        await new Promise((ok) => setTimeout(ok, 600 * (i + 1)));
      }
      delete BOUNDS[file];
      return null;
    })();
  return BOUNDS[file];
}
let PLACES: Promise<[string, number, number, number][]> | null = null;
export const places = () =>
  (PLACES ??= embedded<[string, number, number, number][]>('places').then((p) => p ?? fetch('data/places.json').then((r) => (r.ok ? r.json() : [])).catch(() => [])));
export const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');

// ---------------------------------------------------------------- the look
export const THEMES = {
  light: {
    bg: '#f3f2ee', urban: '#ebe9e3', park: '#e1eadb', water: '#cfdfe8', building: '#e3e1dc', minor: '#ffffff', minorCase: '#e2e0da',
    major: '#ffffff', majorCase: '#d6d3cc', motorway: '#fdfdfb', motorCase: '#c9c6bf', rail: '#d3d0c9',
    label: '#4a4a47', halo: '#ffffff', road: '#8a8984', mask: '#ffffff', maskOp: 0.58, line: '#a9a8a2', sel: '#121212', off: '#a3a39d', evcFill: '#ffffff',
  },
  dark: {
    bg: '#1f2023', urban: '#26282c', park: '#1f2a23', water: '#2b4357', building: '#2c2f34', minor: '#3a3d43', minorCase: '#2a2c30',
    major: '#51555c', majorCase: '#33363b', motorway: '#686d75', motorCase: '#3b3e44', rail: '#3d4046',
    label: '#d9dbde', halo: '#141517', road: '#9a9ea5', mask: '#0b0b0c', maskOp: 0.55, line: '#6f737a', sel: '#f4f4f2', off: '#7c8087', evcFill: '#26282c',
  },
};
export type MapTheme = keyof typeof THEMES;

export function polysOf(g: Feature['geometry']): number[][][][] {
  return g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
}
export function ringArea(r: number[][]) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return Math.abs(a / 2);
}
export function bboxOf(rings: number[][][]): [number, number, number, number] {
  const b: [number, number, number, number] = [180, 90, -180, -90];
  for (const r of rings)
    for (const c of r) {
      b[0] = Math.min(b[0], c[0]);
      b[1] = Math.min(b[1], c[1]);
      b[2] = Math.max(b[2], c[0]);
      b[3] = Math.max(b[3], c[1]);
    }
  return b;
}
function maskOf(f: Feature | undefined): Feature {
  const holes = f ? polysOf(f.geometry).map((p) => p[0]) : [];
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]], ...holes] } };
}

/** The street map itself, under whatever is drawn on it: its source, its layers, and the labels to go on top. */
export function streetLayers(theme: MapTheme, tiles: TileMode) {
  const t = THEMES[theme];
  const online = tiles.kind === 'online';
  const w = (a: number, b: number): any => ['interpolate', ['exponential', 1.5], ['zoom'], 8, a, 13, a * 2.2, 18, b];
  const road = (id: string, classes: string[], color: string, a: number, b: number, minzoom: number): any => ({
    id,
    type: 'line',
    source: 'omt',
    'source-layer': 'transportation',
    minzoom,
    filter: ['match', ['get', 'class'], classes, true, false],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': w(a, b) },
  });
  const label = (size: any, sp = 0.06): any => ({
    'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
    'text-font': ['Noto Sans Regular'],
    'text-size': size,
    'text-transform': 'uppercase',
    'text-letter-spacing': sp,
    'text-max-width': 8,
  });
  const tp = { 'text-color': t.label, 'text-halo-color': t.halo, 'text-halo-width': 1.4 };
  const base: any[] = [
    { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['grass', 'wood'], true, false], paint: { 'fill-color': t.park } },
    { id: 'park2', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': t.park } },
    { id: 'urban', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: ['match', ['get', 'class'], ['residential', 'suburb', 'neighbourhood', 'quarter', 'commercial', 'retail', 'industrial', 'r', 'c', 'i'], true, false], paint: { 'fill-color': t.urban } },
    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': t.water } },
    { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': t.water, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.6, 16, 5] } },
    { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': t.building, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] } },
    road('minor-case', ['minor', 'service'], t.minorCase, 0.5, 16, 12),
    road('minor', ['minor', 'service', 'track'], t.minor, 0.25, 14, 11),
    { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 10, filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': t.rail, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 16, 2.2] } },
    road('major-case', ['primary', 'secondary', 'tertiary', 'trunk'], t.majorCase, 1, 25, 9),
    road('major', ['primary', 'secondary', 'tertiary', 'trunk'], t.major, 0.7, 22, 7),
    road('motorway-case', ['motorway'], t.motorCase, 1.6, 31, 7),
    road('motorway', ['motorway'], t.motorway, 1.1, 28, 5),
  ];
  const labels: any[] = online
    ? [
        { id: 'road-name', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 13.5, layout: { ...label(10, 0.03), 'symbol-placement': 'line', 'text-transform': 'none' }, paint: { 'text-color': t.road, 'text-halo-color': t.halo, 'text-halo-width': 1.2 } },
        { id: 'place-suburb', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 10.5, filter: ['match', ['get', 'class'], ['suburb', 'quarter', 'neighbourhood', 'village', 'hamlet'], true, false], layout: label(['interpolate', ['linear'], ['zoom'], 11, 9.5, 15, 12.5]), paint: tp },
        { id: 'place-town', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 5, maxzoom: 14, filter: ['match', ['get', 'class'], ['town', 'city'], true, false], layout: label(['interpolate', ['linear'], ['zoom'], 5, 10, 11, 13]), paint: tp },
      ]
    : [];
  let omt: any;
  if (tiles.kind === 'online') omt = { type: 'vector', url: ONLINE, attribution: '© OpenMapTiles © OpenStreetMap contributors' };
  else if (tiles.kind === 'bundle') omt = { type: 'vector', tiles: ['bundle://{z}/{x}/{y}'], minzoom: 0, maxzoom: tiles.maxzoom, attribution: '© OpenMapTiles © OpenStreetMap contributors' };
  return { omt, base: tiles.kind === 'none' ? [] : base, labels, glyphs: online ? GLYPHS : undefined };
}

function styleFor(theme: MapTheme, tiles: TileMode, all: FC, seat: Feature | undefined, booths: FC): maplibregl.StyleSpecification {
  const t = THEMES[theme];
  const { omt, base, labels, glyphs } = streetLayers(theme, tiles);
  const sources: Record<string, any> = {
    districts: { type: 'geojson', data: all, tolerance: 0.2 },
    mask: { type: 'geojson', data: maskOf(seat) },
    sel: { type: 'geojson', data: seat ?? { type: 'FeatureCollection', features: [] } },
    booths: { type: 'geojson', data: booths },
  };
  if (omt) sources.omt = omt;
  const st: maplibregl.StyleSpecification = {
    version: 8,
    sources,
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': tiles.kind === 'none' ? t.water : t.bg } },
      ...(tiles.kind === 'none' ? [{ id: 'land', type: 'fill', source: 'districts', paint: { 'fill-color': t.bg } } as any] : base),
      { id: 'mask', type: 'fill', source: 'mask', paint: { 'fill-color': t.mask, 'fill-opacity': t.maskOp } },
      { id: 'dist-line', type: 'line', source: 'districts', layout: { 'line-join': 'round' }, paint: { 'line-color': t.line, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 12, 1.4] } },
      { id: 'sel-case', type: 'line', source: 'sel', layout: { 'line-join': 'round' }, paint: { 'line-color': t.halo, 'line-width': 5, 'line-opacity': 0.8 } },
      { id: 'sel-line', type: 'line', source: 'sel', layout: { 'line-join': 'round' }, paint: { 'line-color': t.sel, 'line-width': 2.2 } },
      ...labels,
      {
        id: 'evc',
        type: 'circle',
        source: 'booths',
        filter: ['get', 'early'],
        paint: {
          'circle-radius': ['get', 'r'],
          'circle-color': t.evcFill,
          'circle-opacity': 0.9,
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': ['case', ['boolean', ['feature-state', 'hover'], false], 4, 2.6],
        },
      },
      {
        id: 'booth',
        type: 'circle',
        source: 'booths',
        filter: ['!', ['get', 'early']],
        paint: {
          'circle-radius': ['get', 'r'],
          'circle-color': ['get', 'fill'],
          'circle-opacity': ['case', ['get', 'reported'], 0.82, 0.55],
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': ['case', ['boolean', ['feature-state', 'hover'], false], 3, 1.4],
        },
      },
    ],
  };
  if (glyphs) st.glyphs = glyphs;
  return st;
}

export function mix(hex: string, to: string, k: number) {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(to.slice(1), 16);
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}
function boothFC(booths: StreetBooth[], theme: MapTheme): FC {
  const t = THEMES[theme];
  const max = Math.max(1, ...booths.map((b) => b.votes));
  // an election-day booth in the same building as an early centre: the early centre's ring is drawn
  // larger than the booth inside it, so the ring shows around the booth and can still be picked
  const spot = (b: StreetBooth) => `${b.lon.toFixed(4)},${b.lat.toFixed(4)}`;
  const dayR = new Map<string, number>();
  for (const b of booths) if (!b.early) dayR.set(spot(b), Math.max(dayR.get(spot(b)) ?? 0, 4 + 15 * Math.sqrt(b.votes / max)));
  return {
    type: 'FeatureCollection',
    features: booths.map((b, i) => {
      const c = b.reported && b.colour ? b.colour : t.off;
      const own = 4 + 15 * Math.sqrt(b.votes / max);
      const r = b.early && dayR.has(spot(b)) ? Math.max(own, dayR.get(spot(b))! * 1.45 + 4) : own;
      return {
        type: 'Feature',
        id: i,
        geometry: { type: 'Point', coordinates: [b.lon, b.lat] },
        properties: { i, early: b.early, reported: b.reported, color: c, fill: b.reported && b.colour ? mix(b.colour, theme === 'light' ? '#ffffff' : '#1f2023', 0.35) : theme === 'light' ? '#ffffff' : '#2a2c30', r: b.early ? Math.max(r + 4, 9) : r },
      };
    }),
  };
}

/** The map. `seatName` picks the seat's outline out of the parliament's boundary file. */
export function StreetMap({
  jur,
  seatName,
  booths,
  theme,
  height,
  onHover,
  onFail,
}: {
  jur: string;
  seatName: string;
  booths: StreetBooth[];
  theme: MapTheme;
  height: number;
  onHover: (h: { i: number; x: number; y: number } | null) => void;
  onFail?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const state = useRef<{ tiles?: TileMode; all?: FC; seat?: Feature; hover: number | null }>({ hover: null });
  const [ready, setReady] = useState(false);
  const hoverRef = useRef(onHover);
  hoverRef.current = onHover;

  // build the map once per seat and theme
  useEffect(() => {
    let dead = false;
    let map: maplibregl.Map | null = null;
    (async () => {
      const [tiles, all] = await Promise.all([pickTiles(), boundaryFile(jur)]);
      if (dead) return;
      const want = norm(seatName);
      const seat = all?.features.find((f) => norm(String(f.properties.name)) === want);
      if (!all || !seat) {
        onFail?.();
        return;
      }
      all.features.forEach((f, i) => (f.id = i));
      state.current = { tiles, all, seat, hover: null };

      map = new maplibregl.Map({
        container: box.current!,
        style: styleFor(theme, tiles, all, seat, boothFC(booths, theme)),
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        cooperativeGestures: true,
        maxZoom: 17.5,
        fadeDuration: 0,
      });
      mapRef.current = map;
      map.touchZoomRotate.disableRotation();
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
      map.addControl(new maplibregl.AttributionControl({ compact: false }), 'bottom-right');
      // the seat in the middle with a tenth of the view clear on every side
      const parts = polysOf(seat.geometry);
      const big = parts.reduce((a, p) => (ringArea(p[0]) > ringArea(a[0]) ? p : a), parts[0]);
      let b = bboxOf(parts.map((p) => p[0]));
      if (b[2] - b[0] > 40) b = bboxOf([big[0]]);
      const fit = () => {
        const W = box.current?.clientWidth ?? 600;
        const H = box.current?.clientHeight ?? height;
        map!.fitBounds(
          [
            [b[0], b[1]],
            [b[2], b[3]],
          ],
          { padding: { top: H * 0.1, bottom: H * 0.1, left: W * 0.1, right: W * 0.1 }, duration: 0, maxZoom: 15.5 },
        );
      };
      fit();
      // the box can still be settling into the page: keep the map its size, and the seat centred
      let fitted = false;
      const ro = new ResizeObserver(() => {
        if (dead || !map) return;
        map.resize();
        if (!fitted || !state.current.hover) fit();
        fitted = true;
      });
      ro.observe(box.current!);
      map.once('remove', () => ro.disconnect());
      map.on('load', () => !dead && setReady(true));
      const pick = (e: maplibregl.MapMouseEvent) => {
        const hits = map!.queryRenderedFeatures(
          [
            [e.point.x - 3, e.point.y - 3],
            [e.point.x + 3, e.point.y + 3],
          ],
          { layers: ['booth', 'evc'] },
        );
        // the election-day booth wins over the ring of an early centre in the same building; within the
        // ring but outside the booth, the early centre
        const f = hits.find((h) => h.layer.id === 'booth') ?? hits[0];
        const i = f ? Number(f.properties.i) : null;
        const prev = state.current.hover;
        if (prev !== null && prev !== i) map!.setFeatureState({ source: 'booths', id: prev }, { hover: false });
        if (i !== null) map!.setFeatureState({ source: 'booths', id: i }, { hover: true });
        state.current.hover = i;
        map!.getCanvas().style.cursor = i !== null ? 'pointer' : '';
        hoverRef.current(i === null ? null : { i, x: e.point.x, y: e.point.y });
      };
      map.on('mousemove', pick);
      map.on('click', pick);
      map.on('mouseout', () => hoverRef.current(null));
      if (tiles.kind !== 'online') {
        const pl = await places();
        const draw = () => drawPlaces(map!, canvas.current, pl, theme);
        map.on('move', draw);
        map.on('resize', draw);
        map.on('load', draw);
      }
    })();
    return () => {
      dead = true;
      map?.remove();
      mapRef.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jur, seatName, theme]);

  // the count moves on: recolour the circles without rebuilding the map
  useEffect(() => {
    const map = mapRef.current;
    const src = map?.getSource('booths') as maplibregl.GeoJSONSource | undefined;
    if (src) src.setData(boothFC(booths, theme) as any);
  }, [booths, theme, ready]);

  return (
    <div className={`sm-wrap sm-${theme}`} style={{ height }}>
      <div ref={box} className="sm-map" />
      <canvas ref={canvas} className="sm-labels" />
    </div>
  );
}

// place names for the built-in tiles, which have none of their own
export function drawPlaces(map: maplibregl.Map, cv: HTMLCanvasElement | null, pl: [string, number, number, number][], theme: MapTheme) {
  if (!cv) return;
  const W = cv.clientWidth;
  const H = cv.clientHeight;
  const d = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) {
    cv.width = Math.round(W * d);
    cv.height = Math.round(H * d);
  }
  const g = cv.getContext('2d')!;
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, W, H);
  const t = THEMES[theme];
  const z = map.getZoom();
  const b = map.getBounds();
  const tier = z >= 9.6 ? 3 : z >= 5.8 ? 2 : 1;
  const cand = pl.filter((p) => p[3] <= tier && p[1] >= b.getWest() && p[1] <= b.getEast() && p[2] >= b.getSouth() && p[2] <= b.getNorth()).sort((a, c) => a[3] - c[3]);
  const placed: [number, number, number, number][] = [];
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  for (const p of cand) {
    if (placed.length > 90) break;
    const pt = map.project([p[1], p[2]]);
    const size = p[3] === 1 ? 13 : p[3] === 2 ? 11.5 : 10;
    const txt = p[0].toUpperCase();
    g.font = `${p[3] === 1 ? 600 : 500} ${size}px "Libre Franklin", "Helvetica Neue", Arial, sans-serif`;
    const tw = g.measureText(txt).width / 2 + 5;
    const th = size / 2 + 4;
    if (placed.some((q) => Math.abs(q[0] - pt.x) < q[2] + tw && Math.abs(q[1] - pt.y) < q[3] + th)) continue;
    placed.push([pt.x, pt.y, tw, th]);
    g.strokeStyle = t.halo;
    g.lineWidth = 3;
    g.strokeText(txt, pt.x, pt.y);
    g.fillStyle = t.label;
    g.fillText(txt, pt.x, pt.y);
  }
}
