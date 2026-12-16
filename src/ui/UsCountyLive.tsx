// The Live Map of an American statewide race: the real counties on the street map, coloured as the
// count comes in, with the same four map modes as the county maps.
import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { boundaryFile, drawPlaces, pickTiles, places, streetLayers, THEMES, type FC, type MapTheme, type TileMode } from './StreetMap';
import { raceCounties, type CountyResult } from '../engine/usCounty';
import { countyFill, type CountyMode } from './UsCountyMap';
import { US_STATE_NAMES } from '../data/us';
import type { UsRace } from '../engine/usa';
import type { ElectionNight, GameState } from '../engine/types';
import { partyColor } from './common';

export function UsCountyLive({ g, races, night, st, mode, theme = 'light', height = 520 }: { g: GameState; races: UsRace[]; night?: ElectionNight; st?: string; mode: CountyMode; theme?: MapTheme; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const fcRef = useRef<FC | null>(null);
  const [ready, setReady] = useState(0);
  const [fail, setFail] = useState<string | null>(null);
  const [hover, setHover] = useState<{ i: number; x: number; y: number } | null>(null);
  const byState = useMemo(() => {
    const m = new Map<string, UsRace>();
    for (const r of races) if (!m.has(r.st) || !r.special) m.set(r.st, r);
    return m;
  }, [races]);
  const results = useMemo(() => {
    const out: Record<string, CountyResult> = {};
    for (const [s, r] of byState) {
      if (st && s !== st) continue;
      for (const x of raceCounties(r, night)) out[x.c.fips] = x;
    }
    return out;
  }, [byState, st, night?.clock]);

  useEffect(() => {
    let dead = false;
    let map: maplibregl.Map | null = null;
    (async () => {
      const [tiles, all] = await Promise.all([pickTiles(), boundaryFile('uscounties')]);
      if (dead) return;
      if (!all) {
        setFail('The county boundaries could not be loaded.');
        return;
      }
      const fc: FC = { type: 'FeatureCollection', features: all.features.map((f, i) => ({ ...f, id: i })) };
      fcRef.current = fc;
      const t = THEMES[theme];
      const { omt, base, labels, glyphs } = streetLayers(theme, tiles as TileMode);
      const style: maplibregl.StyleSpecification = {
        version: 8,
        sources: { ...(omt ? { omt } : {}), cty: { type: 'geojson', data: fc as any, tolerance: 0.3 } },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': (tiles as TileMode).kind === 'none' ? t.water : t.bg } },
          ...base,
          { id: 'cty-fill', type: 'fill', source: 'cty', paint: { 'fill-color': ['coalesce', ['feature-state', 'c'], t.bg], 'fill-opacity': ['coalesce', ['feature-state', 'o'], 0.8] } },
          { id: 'cty-line', type: 'line', source: 'cty', paint: { 'line-color': theme === 'light' ? '#ffffff' : '#1c1d20', 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.2, 7, 0.8, 11, 1.6] } },
          { id: 'cty-hover', type: 'line', source: 'cty', paint: { 'line-color': t.sel, 'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 2, 0] } },
          ...labels,
        ],
      };
      if (glyphs) style.glyphs = glyphs;
      try {
        map = new maplibregl.Map({ container: box.current!, style, attributionControl: false, dragRotate: false, pitchWithRotate: false, cooperativeGestures: true, maxZoom: 14, fadeDuration: 0, pixelRatio: Math.min(2, window.devicePixelRatio || 1) });
      } catch {
        setFail('This device could not start the map.');
        return;
      }
      mapRef.current = map;
      map.touchZoomRotate.disableRotation();
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
      map.on('error', (e) => console.warn('county map', e?.error?.message ?? e));
      map.on('load', () => !dead && setReady((r) => r + 1));
      // the state, or the lower 48
      const fit = () => {
        let b: [number, number, number, number] = [180, 90, -180, -90];
        for (const f of fc.features) {
          if (st ? f.properties.st !== st : f.properties.st === 'AK' || f.properties.st === 'HI') continue;
          const geom = f.geometry as { type: string; coordinates: any };
          const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
          for (const p of polys) for (const [x, y] of p[0]) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
        }
        // Alaska's Aleutians cross the date line
        if (st === 'AK') b = [-170, 51, -130, 71.5];
        if (b[0] < b[2]) map!.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 24, duration: 0 });
      };
      fit();
      let hov: number | null = null;
      map.on('mousemove', (e) => {
        const f = map!.queryRenderedFeatures(e.point, { layers: ['cty-fill'] })[0];
        if (hov !== null) map!.setFeatureState({ source: 'cty', id: hov }, { hover: false });
        hov = f ? Number(f.id) : null;
        if (hov !== null) map!.setFeatureState({ source: 'cty', id: hov }, { hover: true });
        setHover(hov !== null ? { i: hov, x: e.point.x, y: e.point.y } : null);
      });
      map.on('mouseout', () => setHover(null));
      const pl = (tiles as TileMode).kind !== 'online' ? await places() : null;
      const draw = () => pl && drawPlaces(map!, cv.current, pl, theme);
      map.on('move', draw);
      map.on('idle', draw);
    })();
    return () => {
      dead = true;
      map?.remove();
      mapRef.current = null;
    };
  }, [theme, st]);

  // colour the counties as the count moves
  useEffect(() => {
    const map = mapRef.current;
    const fc = fcRef.current;
    if (!map || !fc || !ready) return;
    const dark = theme !== 'light';
    fc.features.forEach((f, i) => {
      const x = results[String(f.properties.fips)];
      const inState = !st || f.properties.st === st;
      map.setFeatureState({ source: 'cty', id: i }, { c: countyFill(g, x, mode, dark), o: x ? 0.85 : inState ? 0.35 : 0.12 });
    });
  }, [ready, results, mode, theme]);

  const hf = hover !== null ? fcRef.current?.features[hover.i] : undefined;
  const hx = hf ? results[String(hf.properties.fips)] : undefined;
  const hr = hf ? byState.get(String(hf.properties.st)) : undefined;
  return (
    <div className="cty-live" style={{ height }}>
      <div ref={box} className="cty-live-map" />
      <canvas ref={cv} className="sm-labels" />
      {fail && <div className="cty-live-fail">{fail}</div>}
      {hf && (
        <div className="cty-tip" style={{ left: hover!.x + 14, top: hover!.y + 10 }}>
          <b>{String(hf.properties.name).replace(/, ..$/, '')}</b> <span className="tt-muted">{US_STATE_NAMES[String(hf.properties.st)]}</span>
          {hx && hr ? (
            Object.entries(hr.cands)
              .sort((a, b) => (hx.pct[b[0]] ?? 0) - (hx.pct[a[0]] ?? 0))
              .map(([p, id]) => (
                <div key={p} className="cty-tip-row">
                  <i style={{ background: partyColor(g, p) }} />
                  <span className="grow">{g.people[id]?.last ?? p}</span>
                  <b className="num">{hx.counted > 0 ? `${(hx.pct[p] ?? 0).toFixed(1)}%` : '—'}</b>
                </div>
              ))
          ) : (
            <div className="tiny tt-muted">No race here this year</div>
          )}
          {hx && <div className="tiny tt-muted">{Math.round(hx.counted * 100)}% counted</div>}
        </div>
      )}
    </div>
  );
}
