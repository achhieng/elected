// The live map: the whole election on the real street map. Every seat's real boundary, shaded as the
// results pages shade it (pale for a lead, pastel for a hold, dark and striped for a gain, hatched grey
// while counting), key seats, the shift since last time, and every polling place in the election as it
// reports, coloured by its primary, two-candidate or two-party result, or by its swing.
import { Component, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { JUR } from '../engine/jur';
import { recordBooths } from '../engine/night';
import { realAddress, realCoord } from '../engine/realBooths';
import { blocOf } from '../data/parties';
import { sideOf } from './listMap';
import type { GameState, NightBooth } from '../engine/types';
import { partyColor } from './common';
import { flipBase, flipStripe, holdFill, leadFill, mixHex, SeatTip } from './TimesParts';
import { type TSeat, type TimesData } from './timesData';
import { useSticky } from './useSticky';
import { bboxOf, boundaryFile, drawPlaces, norm, pickTiles, places, polysOf, ringArea, streetLayers, THEMES, type FC, type MapTheme, type TileMode } from './StreetMap';

export type LiveMode = 'result' | 'key' | 'shift';
export type Layer = 'seats' | 'booths';
export type BoothColour = 'primary' | 'tcp' | 'tpp' | 'swing';
const COAL = ['LIB', 'LNP', 'NAT', 'CLP'];

// ---------------------------------------------------------------- the booths of one seat, and their figures
const sumOf = (m: Record<string, number>) => Object.values(m).reduce((a, x) => a + x, 0);
const shares = (list?: { party: string; pct: number }[]) => Object.fromEntries((list ?? []).map((c) => [c.party, c.pct]));
const MAORI_AREA = /M[aā]ori/i;
function seatBooths(g: GameState, d: TimesData, s: TSeat): NightBooth[] {
  if (d.live) return (g.night?.seats[s.id]?.booths ?? []).filter((b) => b.kind !== 'postal');
  if (JUR.hareClark) return [];
  return recordBooths(s.id, d.date, shares(s.cands), shares(s.prevCands), s.votesCounted || Math.round(s.enrolment * 0.85)).filter((b) => b.kind !== 'postal');
}
/** The share of other preferences flowing to the first of the seat's final two. */
function flowShare(pair: [string, string], cands?: { party: string; pct: number }[], tcp?: { party: string; pct: number }[]) {
  if (!cands || !tcp) return undefined;
  const t = tcp.find((x) => x.party === pair[0]);
  if (!t || !tcp.some((x) => x.party === pair[1])) return undefined;
  const pa = cands.find((c) => c.party === pair[0])?.pct ?? 0;
  const pb = cands.find((c) => c.party === pair[1])?.pct ?? 0;
  const rest = 100 - pa - pb;
  return rest < 0.1 ? 0.5 : Math.max(0, Math.min(1, (t.pct - pa) / rest));
}
function tcpAt(pair: [string, string], cur: Record<string, number>, f: number) {
  const t = sumOf(cur);
  if (!t) return undefined;
  const a = ((cur[pair[0]] ?? 0) / t) * 100;
  const b = ((cur[pair[1]] ?? 0) / t) * 100;
  return Math.max(1, Math.min(99, a + f * Math.max(0, 100 - a - b)));
}

type BoothFig = { colour: string; strength: number; label: string; rows: [string, string, number][] };
function boothFigure(g: GameState, s: TSeat, b: NightBooth, how: BoothColour): BoothFig | null {
  if (!b.reported) return null;
  const t = sumOf(b.cur) || 1;
  const rows = Object.entries(b.cur)
    .map(([p, v]) => [p, partyColor(g, p), (v / t) * 100] as [string, string, number])
    .sort((x, y) => y[2] - x[2]);
  const pair = s.tcp.length >= 2 && !JUR.mmp && !JUR.hareClark && !JUR.fptp ? ([s.tcp[0].party, s.tcp[1].party] as [string, string]) : undefined;
  if (how === 'primary' || (how === 'tcp' && !pair)) {
    const [p, c, v] = rows[0] ?? ['', '#999', 0];
    return { colour: c, strength: Math.min(1, Math.max(0.15, (v - (rows[1]?.[2] ?? 0)) / 30)), label: `${g.parties[p]?.short ?? p} ${v.toFixed(1)}%`, rows };
  }
  if (how === 'tcp' && pair) {
    const v = tcpAt(pair, b.cur, flowShare(pair, s.cands, s.tcp) ?? 0.5)!;
    const w = v >= 50 ? pair[0] : pair[1];
    return { colour: partyColor(g, w), strength: Math.min(1, Math.max(0.15, Math.abs(v - 50) / 20)), label: `${g.parties[w]?.short ?? w} ${Math.max(v, 100 - v).toFixed(1)}% after preferences`, rows };
  }
  if (how === 'tpp') {
    if (s.tpp === undefined) return null;
    const alp = ((b.cur.ALP ?? 0) / t) * 100;
    const cl = (COAL.reduce((a, k) => a + (b.cur[k] ?? 0), 0) / t) * 100;
    const alpS = s.cands.find((c) => c.party === 'ALP')?.pct ?? 0;
    const coalS = s.cands.filter((c) => COAL.includes(c.party)).reduce((a, c) => a + c.pct, 0);
    const v = Math.max(1, Math.min(99, s.tpp + (alp - cl - (alpS - coalS)) / 2));
    const right = s.cands.find((c) => COAL.includes(c.party))?.party ?? 'LIB';
    const w = v >= 50 ? 'ALP' : right;
    return { colour: partyColor(g, w), strength: Math.min(1, Math.max(0.15, Math.abs(v - 50) / 20)), label: `${g.parties[w]?.short ?? w} ${Math.max(v, 100 - v).toFixed(1)}% two-party`, rows };
  }
  // the swing view: the booth is still coloured by who won it (after preferences where there is a final
  // two), and its arrow shows which way it swung, which can be towards the party that lost it
  const won = boothFigure(g, s, b, pair ? 'tcp' : 'primary');
  if (!won) return null;
  const sw = boothSwing(s, b);
  return { ...won, label: sw ? `${won.label} · ${sw.by.toFixed(1)}-point swing to ${g.parties[sw.to]?.short ?? sw.to}` : won.label };
}

/** A booth's swing since last time: the final two after preferences where both were there before, else
 *  the leading party's first preferences. */
function boothSwing(s: TSeat, b: NightBooth): { to: string; by: number; tcp: boolean } | null {
  if (!b.reported || !sumOf(b.prev) || !sumOf(b.cur)) return null;
  // the same two parties, and the same direction, as the seat's own swing: the booth's swing is the
  // seat's swing plus how far this booth moved differently from the seat as a whole (measured the same
  // way at both, with this year's preference flows), so a booth never shows a swing to a party that the
  // seat as a whole swung against unless the booth itself really went the other way
  const A = s.tcp[0]?.party ?? s.cands[0]?.party;
  const B = s.tcp[1]?.party ?? s.cands[1]?.party;
  if (!A || !B) return null;
  const pct = (o: Record<string, number>, k: string) => ((o[k] ?? 0) / (sumOf(o) || 1)) * 100;
  const asMap = (l?: { party: string; pct: number }[]) => {
    const o: Record<string, number> = {};
    for (const c of l ?? []) o[c.party] = (o[c.party] ?? 0) + c.pct;
    return o;
  };
  const seatNow = asMap(s.cands);
  const seatWas = asMap(s.prevCands);
  const twoParty = s.tcp.length >= 2 && !JUR.mmp && !JUR.hareClark && !JUR.fptp && !!s.prevTcp?.some((x) => x.party === A) && !!s.prevTcp?.some((x) => x.party === B);
  const f = twoParty ? (flowShare([A, B], s.cands, s.tcp) ?? 0.5) : 0;
  // one measure, applied alike to the booth and the seat: A's two-candidate share, or A's lead over B
  const measure = (o: Record<string, number>) => (twoParty ? tcpAt([A, B], o, f)! : (pct(o, A) - pct(o, B)) / 2);
  const boothMove = measure(b.cur) - measure(b.prev);
  const seatMove = Object.keys(seatWas).length ? measure(seatNow) - measure(seatWas) : boothMove;
  const seatSwing = s.shiftTo === A ? (s.shiftBy ?? 0) : s.shiftTo === B ? -(s.shiftBy ?? 0) : seatMove;
  const sw = seatSwing + (boothMove - seatMove);
  return { to: sw >= 0 ? A : B, by: Math.abs(sw), tcp: twoParty };
}

/** A booth as a seat, for the results card: its own count, its final two, its swing. */
function boothTipSeat(s: TSeat, b: NightBooth, address?: string): TSeat {
  const t = sumOf(b.cur) || 1;
  const cands = Object.entries(b.cur)
    .sort((x, y) => y[1] - x[1])
    .map(([party, x]) => ({ ...(s.cands.find((c) => c.party === party) ?? {}), party, pct: (x / t) * 100, votes: Math.round((x / t) * b.votes) }));
  const pair = s.tcp.length >= 2 && !JUR.mmp && !JUR.hareClark && !JUR.fptp ? ([s.tcp[0].party, s.tcp[1].party] as [string, string]) : undefined;
  const bt = pair && b.reported ? tcpAt(pair, b.cur, flowShare(pair, s.cands, s.tcp) ?? 0.5) : undefined;
  const tcp =
    pair && bt !== undefined
      ? [
          { party: pair[0], pct: bt, votes: Math.round((bt / 100) * b.votes) },
          { party: pair[1], pct: 100 - bt, votes: Math.round(((100 - bt) / 100) * b.votes) },
        ].sort((x, y) => y.pct - x.pct)
      : [];
  const sw = boothSwing(s, b);
  return {
    ...s,
    id: `${s.id}-booth`,
    name: b.name,
    area: [address, `${b.kind === 'prepoll' ? 'Early voting centre' : 'Polling place'} · ${s.name}`].filter(Boolean).join(' · '),
    status: b.reported ? 'won' : 'awaiting',
    pctIn: b.reported ? 100 : 0,
    winner: b.reported ? (tcp[0]?.party ?? cands[0]?.party) : undefined,
    flip: false,
    cands: b.reported ? (cands as TSeat['cands']) : [],
    tcp: b.reported ? (tcp as TSeat['tcp']) : [],
    lead: tcp.length >= 2 ? tcp[0].pct - 50 : cands.length >= 2 ? (cands[0].pct - cands[1].pct) / 2 : 0,
    votesCounted: b.reported ? b.votes : 0,
    votesExpected: b.votes,
    shiftTo: sw?.to,
    shiftBy: sw?.by,
    shift: undefined,
  };
}

// ---------------------------------------------------------------- the seats' colours
function stripes(base: string, stripe: string) {
  const n = 12;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d')!;
  x.fillStyle = base;
  x.fillRect(0, 0, n, n);
  x.strokeStyle = stripe;
  x.lineWidth = 3.2;
  for (const o of [-n, 0, n]) {
    x.beginPath();
    x.moveTo(o, n);
    x.lineTo(o + n, 0);
    x.stroke();
  }
  return x.getImageData(0, 0, n, n);
}
function seatPaint(g: GameState, s: TSeat | undefined, mode: LiveMode, inArea: boolean, shiftKind: 'two' | 'seat', theme: MapTheme): { c: string; pat: string } {
  const off = theme === 'light' ? '#e9e8e4' : '#34363b';
  if (!s || !inArea) return { c: off, pat: '' };
  if (mode === 'shift') {
    const own = shiftKind === 'seat' || s.tppSwing === undefined;
    const by = own ? s.shiftBy : Math.abs(s.tppSwing!);
    const to = own ? s.shiftTo : s.tppSwing! >= 0 ? 'ALP' : (s.cands.find((c) => COAL.includes(c.party))?.party ?? 'LIB');
    if (s.status === 'awaiting' || by === undefined || !to) return { c: off, pat: 'rep' };
    return { c: mixHex(partyColor(g, to), theme === 'light' ? '#ffffff' : '#2a2c30', 0.85 - Math.min(0.7, by / 14)), pat: '' };
  }
  if (mode === 'key' && (s.prevMargin ?? 99) > 6) return { c: off, pat: '' };
  if ((!s.winner || s.status === 'awaiting') && s.votesCounted > 0 && s.cands[0]) return { c: mixHex(partyColor(g, s.cands[0].party), '#ffffff', 0.72), pat: '' };
  if (!s.winner || s.status === 'awaiting') return { c: off, pat: 'rep' };
  const called = s.status === 'won' || s.status === 'called' || s.status === 'likely';
  const c = partyColor(g, s.winner);
  if (s.flip) return { c: called ? flipBase(c) : leadFill(c), pat: `${called ? 'flip' : 'flipl'}-${s.winner}` };
  return { c: called ? holdFill(c) : leadFill(c), pat: '' };
}

/** The seats the map opens on: Denmark's map starts on Denmark, not stretched out to Greenland and the Faroes. */
const homeIds = (list: TSeat[]) => {
  const ids = list.map((s) => s.id);
  const home = JUR.id === 'dk' ? ids.filter((id) => !/^(greenland|faroe)/.test(id)) : ids;
  return home.length ? home : ids;
};

const centre = (geom: any): [number, number] => {
  const parts = polysOf(geom);
  const big = parts.reduce((a, p) => (ringArea(p[0]) > ringArea(a[0]) ? p : a), parts[0]);
  const r = big[0];
  const b = bboxOf([r]);
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
};

/** The live map, with a fallback in place if anything in it throws (so the page around it carries on). */
export function LiveMap(p: ComponentProps<typeof LiveMapInner>) {
  return (
    <LiveGuard>
      <LiveMapInner {...p} />
    </LiveGuard>
  );
}
class LiveGuard extends Component<{ children: ReactNode }, { err: boolean; n: number }> {
  state = { err: false, n: 0 };
  static getDerivedStateFromError() {
    return { err: true };
  }
  componentDidCatch(e: unknown) {
    console.warn('live map', e);
  }
  render() {
    if (!this.state.err) return <div key={this.state.n} style={{ display: 'contents' }}>{this.props.children}</div>;
    return (
      <div className="lm-wrap sm-wrap sm-light">
        <div className="lm-fail">
          <p>The live map stopped working.</p>
          <button className="lm-fs" onClick={() => this.setState((s) => ({ err: false, n: s.n + 1 }))}>Try Again</button>
        </div>
      </div>
    );
  }
}

function LiveMapInner({
  g,
  d,
  seats,
  sel,
  setSel,
  mode,
  shiftKind,
  layer: layer0,
  colour,
  rail,
  renderSeat,
  onFail,
  jumps,
  insetFullOnly,
}: {
  g: GameState;
  d: TimesData;
  seats: TSeat[];
  sel: string | null;
  setSel: (id: string) => void;
  mode: LiveMode;
  shiftKind: 'two' | 'seat';
  layer: Layer;
  colour: BoothColour;
  /** the map's buttons, shown over the map in full screen */
  rail?: ReactNode;
  /** a seat's full results, opened over the map */
  renderSeat?: (id: string, close: () => void, open: (id: string) => void) => ReactNode;
  onFail?: () => void;
  /** the page shows a clicked seat's results beside the map: open them over the map only in full screen */
  insetFullOnly?: boolean;
  /** places the map can fly to (the drawn map's insets: the capital and the big cities) */
  jumps?: { label: string; ids: string[] }[];
}) {
  // the United States: districts only (no polling-place results)
  const layer: Layer = JUR.presidential || JUR.canada ? 'seats' : layer0;
  const [theme, setTheme] = useSticky<MapTheme>('times.liveTheme', 'light');
  const [inset, setInset] = useState<string | null>(null);
  const insetRef = useRef<(id: string) => void>(() => {});
  const [full, setFull] = useState(false);
  insetRef.current = (id: string) => renderSeat && (!insetFullOnly || full) && setInset(id);
  const [hover, setHover] = useState<{ kind: 'seat' | 'booth'; id: string; i?: number; x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(0);
  // a map that could not be drawn says so in place (and can be tried again) rather than closing
  const [fail, setFail] = useState<string | null>(null);
  const [build, setBuild] = useState(0);
  const fcRef = useRef<{ fc: FC; idOf: (string | undefined)[]; byId: Record<string, number> } | null>(null);
  const patSig = useRef('');
  const seatsRef = useRef(seats);
  const plRef = useRef<[string, number, number, number][] | null>(null);
  const arrowsRef = useRef<{ at: [number, number]; dir: 'l' | 'r' | 'u'; col: string; mag: number; k?: number }[]>([]);
  const byId = useMemo(() => Object.fromEntries(d.seats.map((s) => [s.id, s])), [d]);
  // New Zealand's Māori electorates lie over the general ones, so the map shows one roll at a time
  const [roll0, setRoll] = useSticky<'g' | 'm'>('times.liveRoll', 'g');
  const rollOf = (s: TSeat | undefined) => (JUR.mmp && s && MAORI_AREA.test(s.area) ? 'm' : 'g');
  // an area with only one roll's seats in it (the Māori electorates tab) shows that roll
  const roll = JUR.mmp && seats.length && !seats.some((s) => rollOf(s) === roll0) ? (roll0 === 'g' ? 'm' : 'g') : roll0;
  const rolled = useMemo(() => (JUR.mmp ? seats.filter((s) => rollOf(s) === roll) : seats), [seats, roll]);
  const inArea = useMemo(() => new Set(rolled.map((s) => s.id)), [rolled]);
  seatsRef.current = rolled;
  const canTpp = !JUR.mmp && !JUR.hareClark && !JUR.noTpp;
  const canTcp = !JUR.mmp && !JUR.hareClark && !JUR.fptp;

  // every polling place in the election with a spot on the map
  const booths = useMemo(() => {
    if (layer !== 'booths') return [] as { s: TSeat; b: NightBooth; lon: number; lat: number }[];
    const out: { s: TSeat; b: NightBooth; lon: number; lat: number }[] = [];
    for (const s of d.seats) {
      if (!inArea.has(s.id)) continue;
      if (mode === 'key' && (s.prevMargin ?? 99) > 6) continue;
      for (const b of seatBooths(g, d, s)) {
        const c = realCoord(JUR.id, s.id, b.name, b.kind);
        if (c) out.push({ s, b, lon: c[0], lat: c[1] });
      }
    }
    return out;
  }, [layer, d, g, inArea, mode]);

  // build the map (again when the look changes)
  useEffect(() => {
    let dead = false;
    let map: maplibregl.Map | null = null;
    (async () => {
      setFail(null);
      const [tiles, all] = await Promise.all([pickTiles(), boundaryFile(JUR.id)]);
      if (dead) return;
      if (!all) {
        setFail('The map\u2019s boundaries could not be loaded.');
        onFail?.();
        return;
      }
      // the boundary file's seats, matched to the game's by name
      const want = Object.fromEntries(d.seats.map((s) => [norm(s.name), s.id]));
      const idOf = all.features.map((f) => want[norm(String(f.properties.name))]);
      const fc: FC = { type: 'FeatureCollection', features: all.features.map((f, i) => ({ ...f, id: i, properties: { ...f.properties, sid: idOf[i] ?? '', pat: '', roll: rollOf(idOf[i] ? d.seats.find((x) => x.id === idOf[i]) : undefined) } })) };
      const ids: Record<string, number> = {};
      idOf.forEach((s, i) => s && (ids[s] = i));
      if (!Object.keys(ids).length) {
        setFail('The map\u2019s boundaries could not be matched to the seats.');
        onFail?.();
        return;
      }
      fcRef.current = { fc, idOf, byId: ids };
      patSig.current = '';
      const t = THEMES[theme];
      const { omt, base, labels, glyphs } = streetLayers(theme, tiles as TileMode);
      const op = theme === 'light' ? 0.8 : 0.72;
      const style: maplibregl.StyleSpecification = {
        version: 8,
        sources: {
          ...(omt ? { omt } : {}),
          seats: { type: 'geojson', data: fc as any, tolerance: 0.25 },
          sel: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
          booths: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
        },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': (tiles as TileMode).kind === 'none' ? t.water : t.bg } },
          ...base,
          { id: 'seat-fill', type: 'fill', source: 'seats', paint: { 'fill-color': ['coalesce', ['feature-state', 'c'], t.bg], 'fill-opacity': ['coalesce', ['feature-state', 'o'], op] } },
          { id: 'seat-hatch', type: 'fill', source: 'seats', filter: ['!=', ['get', 'pat'], ''], paint: { 'fill-pattern': ['get', 'pat'], 'fill-opacity': ['coalesce', ['feature-state', 'o'], op] } },
          { id: 'seat-line', type: 'line', source: 'seats', layout: { 'line-join': 'round' }, paint: { 'line-color': theme === 'light' ? '#ffffff' : '#1c1d20', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.4, 9, 1, 13, 2] } },
          { id: 'seat-hover', type: 'line', source: 'seats', paint: { 'line-color': t.sel, 'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 1.6, 0], 'line-opacity': 0.7 } },
          { id: 'sel-case', type: 'line', source: 'sel', layout: { 'line-join': 'round' }, paint: { 'line-color': t.halo, 'line-width': 5, 'line-opacity': 0.8 } },
          { id: 'sel-line', type: 'line', source: 'sel', layout: { 'line-join': 'round' }, paint: { 'line-color': t.sel, 'line-width': 2.4 } },
          ...labels,
          {
            id: 'booth',
            type: 'circle',
            source: 'booths',
            // bigger circles first, smaller on top
            layout: { 'circle-sort-key': ['-', 0, ['get', 'r']] },
            paint: {
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, ['*', 0.35, ['get', 'r']], 7, ['*', 0.8, ['get', 'r']], 11, ['*', 1.6, ['get', 'r']], 15, ['*', 3, ['get', 'r']]],
              'circle-color': ['get', 'fill'],
              'circle-opacity': ['case', ['get', 'reported'], 0.88, 0.25],
              'circle-stroke-color': ['get', 'stroke'],
              'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 4, ['case', ['boolean', ['feature-state', 'hover'], false], 2.4, 0.3], 10, ['case', ['boolean', ['feature-state', 'hover'], false], 2.4, 0.9]],
            },
          },
        ],
      };
      if (glyphs) style.glyphs = glyphs;
      try {
        // a phone's screen at full resolution is three times the pixels: two is sharp enough and keeps
        // the map within what iOS lets one page's WebGL use
        map = new maplibregl.Map({ container: box.current!, style, attributionControl: false, dragRotate: false, pitchWithRotate: false, cooperativeGestures: !full, maxZoom: 16.5, fadeDuration: 0, pixelRatio: Math.min(2, window.devicePixelRatio || 1), maxCanvasSize: [4096, 4096] });
      } catch {
        setFail('This device could not start the map.');
        return;
      }
      // iOS drops a page's WebGL when memory runs short (another tab, full screen): build it again
      map.getCanvas().addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        if (!dead) setTimeout(() => !dead && setBuild((b) => b + 1), 250);
      });
      map.on('error', (e) => console.warn('live map', e?.error?.message ?? e));
      mapRef.current = map;
      map.touchZoomRotate.disableRotation();
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
      map.addControl(new maplibregl.AttributionControl({ compact: false }), 'bottom-right');
      map.on('styleimagemissing', () => {});
      map.on('load', () => {
        if (dead) return;
        // the hatching: grey while counting; each party's dark stripes for a gain, paler for a gain still being counted
        map!.addImage('rep', stripes(theme === 'light' ? '#efefec' : '#35373c', theme === 'light' ? '#cfcfca' : '#4a4d53'));
        for (const p of Object.keys(g.parties)) {
          const c = partyColor(g, p);
          map!.addImage(`flip-${p}`, stripes(flipBase(c), flipStripe(c)));
          map!.addImage(`flipl-${p}`, stripes(leadFill(c), mixHex(c, '#ffffff', 0.35)));
        }
        setReady((r) => r + 1);
      });
      fitTo(map, fc, ids, homeIds(seatsRef.current));
      let lastW = 0;
      let lastH = 0;
      const ro = new ResizeObserver(() => {
        if (!map || !box.current) return;
        map.resize();
        // a new size (the page settling, full screen): the area back in the middle
        const W = box.current.clientWidth;
        const H = box.current.clientHeight;
        if (Math.abs(W - lastW) > 40 || Math.abs(H - lastH) > 40) {
          lastW = W;
          lastH = H;
          fitTo(map, fc, ids, homeIds(seatsRef.current));
        }
      });
      ro.observe(box.current!);
      map.once('remove', () => ro.disconnect());
      let hov: { src: string; id: number } | null = null;
      const pick = (e: maplibregl.MapMouseEvent, click: boolean) => {
        const hits = map!.queryRenderedFeatures([[e.point.x - 3, e.point.y - 3], [e.point.x + 3, e.point.y + 3]], { layers: ['booth', 'seat-fill'] });
        // of booths stacked at one spot, the one drawn on top (the smallest): the election-day booth
        const bh = hits.filter((h) => h.layer.id === 'booth').sort((a, z) => Number(a.properties.r) - Number(z.properties.r))[0];
        const sh = hits.find((h) => h.layer.id === 'seat-fill');
        const f = bh ?? sh;
        if (hov) map!.setFeatureState({ source: hov.src, id: hov.id }, { hover: false });
        hov = f ? { src: f.layer.id === 'booth' ? 'booths' : 'seats', id: Number(f.id) } : null;
        if (hov) map!.setFeatureState({ source: hov.src, id: hov.id }, { hover: true });
        map!.getCanvas().style.cursor = f ? 'pointer' : '';
        const sid = String((bh ?? sh)?.properties.sid ?? '');
        if (click && sid) {
          setSel(sid);
          insetRef.current(sid);
        }
        if (!f || !sid) setHover(null);
        else setHover({ kind: bh ? 'booth' : 'seat', id: sid, i: bh ? Number(bh.id) : undefined, x: e.point.x, y: e.point.y });
      };
      map.on('mousemove', (e) => pick(e, false));
      map.on('click', (e) => pick(e, true));
      map.on('mouseout', () => setHover(null));
      plRef.current = (tiles as TileMode).kind !== 'online' ? await places() : null;
      const draw = () => drawOverlay(map!, canvas.current, plRef.current, theme, arrowsRef.current);
      map.on('move', draw);
      map.on('resize', draw);
      map.on('idle', draw);
    })();
    return () => {
      dead = true;
      map?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, JUR.id, build]);

  // the seats' colours, every time the count moves
  useEffect(() => {
    const map = mapRef.current;
    const F = fcRef.current;
    if (!map || !F || !ready) return;
    const pats: string[] = [];
    F.idOf.forEach((sid, i) => {
      const s = sid ? byId[sid] : undefined;
      const p = seatPaint(g, s, mode, !!sid && inArea.has(sid), shiftKind, theme);
      const dim = layer === 'booths' ? 0.32 : undefined;
      map.setFeatureState({ source: 'seats', id: i }, { c: p.c, o: dim });
      pats.push(p.pat);
    });
    const sig = pats.join('|');
    if (sig !== patSig.current) {
      patSig.current = sig;
      F.fc.features.forEach((f, i) => (f.properties.pat = pats[i]));
      (map.getSource('seats') as maplibregl.GeoJSONSource).setData(F.fc as any);
    }
    const sf = sel !== null && F.byId[sel] !== undefined ? F.fc.features[F.byId[sel]] : undefined;
    (map.getSource('sel') as maplibregl.GeoJSONSource).setData((sf ?? { type: 'FeatureCollection', features: [] }) as any);
  }, [d, mode, inArea, shiftKind, theme, layer, sel, ready, byId, g]);

  // the polling places
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const t = THEMES[theme];
    const max = Math.max(1, ...booths.map((x) => x.b.votes));
    const how: BoothColour = colour === 'tcp' && !canTcp ? 'primary' : colour === 'tpp' && !canTpp ? 'primary' : colour;
    // an early voting centre and an election-day booth in the same building: the early centre (usually the
    // bigger count) is drawn larger and underneath, the election-day booth smaller and on top, so both
    // can be seen and picked
    const rOf = booths.map((x) => 2 + 7 * Math.sqrt(x.b.votes / max));
    const spot = (x: (typeof booths)[number]) => `${x.lon.toFixed(4)},${x.lat.toFixed(4)}`;
    const dayAt = new Map<string, number>();
    booths.forEach((x, i) => x.b.kind === 'ordinary' && dayAt.set(spot(x), Math.max(dayAt.get(spot(x)) ?? 0, rOf[i])));
    booths.forEach((x, i) => {
      const d = dayAt.get(spot(x));
      if (x.b.kind === 'prepoll' && d !== undefined) rOf[i] = Math.max(rOf[i], d * 1.55 + 2.5);
    });
    const fc = {
      type: 'FeatureCollection',
      features: booths.map((x, i) => {
        const f = boothFigure(g, x.s, x.b, how);
        const bg = theme === 'light' ? '#ffffff' : '#26282c';
        return {
          type: 'Feature',
          id: i,
          geometry: { type: 'Point', coordinates: [x.lon, x.lat] },
          properties: {
            sid: x.s.id,
            r: rOf[i],
            reported: !!f,
            fill: f ? mixHex(f.colour, bg, 0.75 - 0.7 * f.strength) : bg,
            stroke: f ? f.colour : t.off,
          },
        };
      }),
    };
    (map.getSource('booths') as maplibregl.GeoJSONSource).setData(fc as any);
  }, [booths, colour, theme, ready, g, canTcp, canTpp]);

  // the shift's arrows, drawn over the map from each seat's middle
  useEffect(() => {
    const F = fcRef.current;
    const out: typeof arrowsRef.current = [];
    const lean = (to: string) => (JUR.listPR ? (sideOf(to) === 'left' ? 'l' : sideOf(to) === 'right' ? 'r' : 'u') : to === 'IND' ? 'u' : blocOf(to, g.parties) === 'ALP' || blocOf(to, g.parties) === 'GRN' ? 'l' : 'r') as 'l' | 'r' | 'u';
    if (layer === 'booths' && colour === 'swing') {
      // every reported booth's swing, from where it stands
      for (const x of booths) {
        const sw = boothSwing(x.s, x.b);
        if (sw && sw.by >= 0.3) out.push({ at: [x.lon, x.lat], dir: lean(sw.to), col: partyColor(g, sw.to), mag: sw.by, k: 0.55 });
      }
    } else if (F && mode === 'shift') {
      F.idOf.forEach((sid, i) => {
        const s = sid ? byId[sid] : undefined;
        if (!s || !inArea.has(s.id) || s.status === 'awaiting') return;
        const own = shiftKind === 'seat' || s.tppSwing === undefined;
        const mag = own ? s.shiftBy : Math.abs(s.tppSwing!);
        const to = own ? s.shiftTo : s.tppSwing! >= 0 ? 'ALP' : (s.cands.find((c) => COAL.includes(c.party))?.party ?? 'LIB');
        if (mag === undefined || !to || mag < 0.15) return;
        out.push({ at: centre(F.fc.features[i].geometry), dir: lean(to), col: partyColor(g, to), mag });
      });
    }
    arrowsRef.current = out;
    const map = mapRef.current;
    if (map) drawOverlay(map, canvas.current, plRef.current, theme, out);
  }, [mode, d, shiftKind, inArea, ready, byId, g, theme, layer, colour, booths]);

  // one roll's electorates at a time (New Zealand)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !JUR.mmp) return;
    const only: maplibregl.FilterSpecification = ['==', ['get', 'roll'], roll];
    for (const id of ['seat-fill', 'seat-line', 'seat-hover']) map.getLayer(id) && map.setFilter(id, only);
    map.getLayer('seat-hatch') && map.setFilter('seat-hatch', ['all', ['!=', ['get', 'pat'], ''], only]);
  }, [roll, ready, theme]);

  // refit when the area changes
  const areaKey = rolled.map((s) => s.id).join(',');
  useEffect(() => {
    const map = mapRef.current;
    const F = fcRef.current;
    if (map && F) fitTo(map, F.fc, F.byId, rolled.map((s) => s.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaKey, full]);
  useEffect(() => {
    if (!full) return;
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setInset(null);
      setFull(false);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [full]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    (map as any).cooperativeGestures?.[full ? 'disable' : 'enable']?.();
    // once the page has laid the map out at its new size
    const t = setTimeout(() => {
      map.resize();
      const F = fcRef.current;
      if (F) fitTo(map, F.fc, F.byId, homeIds(seatsRef.current));
    }, 120);
    return () => clearTimeout(t);
  }, [full]);

  const hs = hover ? byId[hover.id] : undefined;
  // the card stays inside the map
  const tx = hover ? Math.max(4, Math.min(hover.x, (box.current?.clientWidth ?? 800) - 340)) : 0;
  const hb = hover?.kind === 'booth' && hover.i !== undefined ? booths[hover.i] : undefined;
  const howNow: BoothColour = colour === 'tcp' && !canTcp ? 'primary' : colour === 'tpp' && !canTpp ? 'primary' : colour;
  return (
    <div className={`lm-wrap sm-wrap sm-${theme}${full ? ' lm-full' : ''}`}>
      <div ref={box} className="sm-map" />
      {fail && (
        <div className="lm-fail">
          <p>{fail}</p>
          <button className="lm-fs" onClick={() => setBuild((b) => b + 1)}>Try Again</button>
        </div>
      )}
      <canvas ref={canvas} className="sm-labels" />
      {full && rail && <div className="lm-rail">{rail}</div>}
      <div className="lm-bar lm-right">
        {JUR.mmp && (
          <div className="tt-seg">
            <button className={roll === 'g' ? 'on' : ''} onClick={() => setRoll('g')}>General Electorates</button>
            <button className={roll === 'm' ? 'on' : ''} onClick={() => setRoll('m')}>Māori Electorates</button>
          </div>
        )}
        <div className="tt-seg">
          <button className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}>Light</button>
          <button className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')}>Dark</button>
        </div>
        <button
          className="lm-fs"
          onClick={() => {
            // leaving full screen closes a seat's results left open over the map
            if (full) setInset(null);
            setFull(!full);
          }} aria-label={full ? 'Exit Full Screen' : 'Full Screen'}>
          {full ? '✕ Exit Full Screen' : '⤢ Full Screen'}
        </button>
      </div>
      {!!jumps?.length && (
        <div className="lm-jumps">
          <button onClick={() => { const F = fcRef.current; if (mapRef.current && F) fitTo(mapRef.current, F.fc, F.byId, homeIds(seatsRef.current)); }}>Whole Country</button>
          {jumps.map((j) => (
            <button key={j.label} onClick={() => { const F = fcRef.current; if (mapRef.current && F) fitTo(mapRef.current, F.fc, F.byId, j.ids); }}>{j.label}</button>
          ))}
        </div>
      )}
      {layer === 'booths' && (
        <div className="lm-count">
          {booths.filter((x) => x.b.reported).length.toLocaleString()} of {booths.length.toLocaleString()} {JUR.mmp ? 'voting places' : 'polling places'} reported
        </div>
      )}
      {hover?.kind === 'seat' && hs && <SeatTip g={g} s={hs} x={tx} y={hover.y} shift={mode === 'shift' ? shiftKind : undefined} />}
      {hover?.kind === 'booth' && hb && <SeatTip g={g} s={boothTipSeat(hb.s, hb.b, realAddress(JUR.id, hb.s.id, hb.b.name, hb.b.kind))} x={tx} y={hover.y} shift={hb.b.reported && sumOf(hb.b.prev) ? 'seat' : undefined} sub={[realAddress(JUR.id, hb.s.id, hb.b.name, hb.b.kind), `${hb.b.kind === 'prepoll' ? (JUR.mmp ? 'Advance Voting Place' : 'Early Voting Centre') : JUR.mmp ? 'Voting Place' : 'Polling Place'} · ${hb.s.name}`].filter(Boolean).join(' · ')} />}
      {inset && renderSeat && byId[inset] && (
        <div className="lm-inset" role="dialog" aria-label={`${byId[inset].name} results`}>
          <button className="lm-x" onClick={() => setInset(null)} aria-label="Close">
            ✕
          </button>
          <div className="lm-inset-body" key={inset}>
            {renderSeat(inset, () => setInset(null), (id) => {
              setSel(id);
              setInset(id);
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function fitTo(map: maplibregl.Map, fc: FC, ids: Record<string, number>, want: string[]) {
  const rings: number[][][] = [];
  for (const sid of want) {
    const i = ids[sid];
    if (i === undefined) continue;
    const parts = polysOf(fc.features[i].geometry);
    // a seat's far-flung islands don't stretch the view
    const big = parts.reduce((a, p) => (ringArea(p[0]) > ringArea(a[0]) ? p : a), parts[0]);
    rings.push(big[0]);
  }
  if (!rings.length) return;
  const b = bboxOf(rings);
  // the map's own idea of its size first: after full screen or a layout change it can lag the box
  map.resize();
  const el = map.getContainer();
  const W = el.clientWidth || 600;
  const H = el.clientHeight || 400;
  map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: { top: H * 0.1, bottom: H * 0.1, left: W * 0.1, right: W * 0.1 }, duration: 0, maxZoom: 13 });
}

function drawOverlay(
  map: maplibregl.Map,
  cv: HTMLCanvasElement | null,
  pl: [string, number, number, number][] | null,
  theme: MapTheme,
  arrows: { at: [number, number]; dir: 'l' | 'r' | 'u'; col: string; mag: number; k?: number }[],
) {
  if (!cv) return;
  if (pl) drawPlaces(map, cv, pl, theme);
  else {
    const g0 = cv.getContext('2d')!;
    const d = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(cv.clientWidth * d)) cv.width = Math.round(cv.clientWidth * d);
    if (cv.height !== Math.round(cv.clientHeight * d)) cv.height = Math.round(cv.clientHeight * d);
    g0.setTransform(d, 0, 0, d, 0, 0);
    g0.clearRect(0, 0, cv.clientWidth, cv.clientHeight);
  }
  if (!arrows.length) return;
  const g = cv.getContext('2d')!;
  const z = map.getZoom();
  const k = Math.max(0.6, Math.min(2.2, (z - 3) / 3));
  g.lineCap = 'round';
  for (const a of arrows) {
    const p = map.project(a.at);
    if (p.x < -40 || p.y < -40 || p.x > cv.clientWidth + 40 || p.y > cv.clientHeight + 40) continue;
    const len = Math.min(34, 6 + a.mag * 2.2) * k * (a.k ?? 1);
    const x2 = a.dir === 'u' ? p.x : p.x + (a.dir === 'l' ? -len : len) * 0.85;
    const y2 = p.y - len * (a.dir === 'u' ? 0.95 : 0.5);
    g.strokeStyle = a.col;
    g.lineWidth = a.k ? 1.4 : 2;
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.lineTo(x2, y2);
    const hx = a.dir === 'u' ? len * 0.14 : (a.dir === 'l' ? 1 : -1) * len * 0.22;
    if (a.dir === 'u') {
      g.moveTo(x2, y2);
      g.lineTo(x2 - hx, y2 + len * 0.18);
      g.moveTo(x2, y2);
      g.lineTo(x2 + hx, y2 + len * 0.18);
    } else {
      g.moveTo(x2, y2);
      g.lineTo(x2 + hx, y2 + len * 0.02);
      g.moveTo(x2, y2);
      g.lineTo(x2 + hx * 0.7, y2 + len * 0.2);
    }
    g.stroke();
  }
}

/** The live map's own buttons, in the map's column beside the result buttons: the seats, or every
 *  polling place, and how the polling places are coloured. */
export function LiveButtons({ layer, setLayer, colour, setColour }: { layer: Layer; setLayer: (l: Layer) => void; colour: BoothColour; setColour: (c: BoothColour) => void }) {
  if (JUR.hareClark || JUR.presidential || JUR.canada) return null;
  const canTpp = !JUR.mmp && !JUR.noTpp;
  const canTcp = !JUR.mmp && !JUR.fptp;
  const how: BoothColour = colour === 'tcp' && !canTcp ? 'primary' : colour === 'tpp' && !canTpp ? 'primary' : colour;
  return (
    <>
      <button className={layer === 'seats' ? 'on' : ''} onClick={() => setLayer('seats')}>
        <span className="tt-thumb lm-thumb-seats" />
        Seats
      </button>
      <button className={layer === 'booths' ? 'on' : ''} onClick={() => setLayer('booths')}>
        <span className="tt-thumb lm-thumb-booths" />
        Booth Results
      </button>
      {layer === 'booths' && (
        <div className="tt-seg lm-colours" role="group" aria-label="Colour Polling Places By">
          <button className={how === 'primary' ? 'on' : ''} onClick={() => setColour('primary')}>Primary</button>
          {canTcp && <button className={how === 'tcp' ? 'on' : ''} onClick={() => setColour('tcp')}>2CP</button>}
          {canTpp && <button className={how === 'tpp' ? 'on' : ''} onClick={() => setColour('tpp')}>2PP</button>}
          <button className={how === 'swing' ? 'on' : ''} onClick={() => setColour('swing')}>Booth Swing</button>
        </div>
      )}
    </>
  );
}
