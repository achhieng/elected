// Victoria's Legislative Council as a map: the eight regions shaded by the party with the most
// members, and five circles in each for the members it elected (three over two). Metropolitan
// regions are drawn in the Melbourne inset.
import vicRegions from '../data/vicRegions.json';
import { GEO } from '../data/geo';
import { STATES, STATE_NAMES } from '../engine/model';
import { partyColor } from './common';
import { fullName } from '../engine/people';
import { useStore } from '../store';
import type { GameState } from '../engine/types';
import { useState } from 'react';

const VIC_RG = vicRegions as unknown as Record<string, { d: string; label: [number, number]; inset?: string; insetLabel?: [number, number] }>;
const METRO = ['NMR', 'NEMR', 'SMR', 'SEMR', 'WMR'];

function lighten(hex: string, t: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return hex;
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * t));
  return `rgb(${c.join(',')})`;
}

export function VicCouncilMap({ g }: { g: GameState }) {
  const openWiki = useStore((s) => s.openWiki);
  const [hover, setHover] = useState<string | null>(null);
  const regions = STATES.filter((st) => VIC_RG[st]);
  const members = (st: string) => Object.values(g.people).filter((p) => p.senate?.state === st && p.alive && !p.retired);
  const lead = (st: string) => {
    const c: Record<string, number> = {};
    for (const p of members(st)) c[p.party] = (c[p.party] ?? 0) + 1;
    const top = Object.entries(c).sort((a, b) => b[1] - a[1]);
    return { party: top[0]?.[0], n: top[0]?.[1] ?? 0, tie: top.length > 1 && top[0][1] === top[1][1] };
  };
  const fill = (st: string) => {
    const l = lead(st);
    if (!l.party) return '#d3dbd7';
    // the bigger the plurality, the deeper the colour
    return lighten(partyColor(g, l.party), l.tie ? 0.62 : l.n >= 3 ? 0.08 : 0.35);
  };
  const S = (st: string) => (METRO.includes(st) ? 26 : 38);
  const dots = (st: string) => {
    const list = members(st).sort((a, b) => a.party.localeCompare(b.party));
    const [cx, cy] = METRO.includes(st) ? VIC_RG[st].insetLabel ?? VIC_RG[st].label : VIC_RG[st].label;
    const s = S(st);
    const gap = 5;
    return list.map((p, i) => {
      const row = i < 3 ? 0 : 1;
      const inRow = row === 0 ? Math.min(3, list.length) : list.length - 3;
      const k = row === 0 ? i : i - 3;
      const x = cx - (inRow * s + (inRow - 1) * gap) / 2 + k * (s + gap) + s / 2;
      const y = cy - (s + gap) / 2 + row * (s + gap);
      return (
        <circle key={p.id} cx={x} cy={y} r={s / 2} fill={partyColor(g, p.party)} stroke={p.isPlayer ? '#e5b62b' : '#1b2a24'} strokeWidth={p.isPlayer ? 4 : 1.6} style={{ cursor: 'pointer' }} onClick={() => openWiki(`person:${p.id}`)}>
          <title>{`${fullName(p)} (${g.parties[p.party]?.short ?? p.party})`}</title>
        </circle>
      );
    });
  };
  const hm = hover ? members(hover) : [];
  return (
    <div className="vcm">
      <svg viewBox={`0 0 ${GEO.width} ${GEO.height}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Legislative Council regions">
        {GEO.panels.map((p) => (
          <g key={p.id}>
            <rect x={p.rect[0]} y={p.rect[1]} width={p.rect[2]} height={p.rect[3]} fill="#ffffff" stroke="#1b2a24" strokeWidth={3} />
            <path d={`M${p.frame[0] + p.frame[2]},${p.frame[1] + p.frame[3]} L${p.rect[0]},${p.rect[1] + p.rect[3]}`} stroke="#1b2a24" strokeWidth={3} fill="none" />
            <text x={p.rect[0] + 22} y={p.rect[1] + 50} fontSize={40} fontWeight={800} fill="#111">
              Metropolitan Melbourne
            </text>
          </g>
        ))}
        {regions.map((st) => (
          <path key={st} d={VIC_RG[st].d} fill={fill(st)} stroke="#ffffff" strokeWidth={2.5} strokeLinejoin="round" onMouseEnter={() => setHover(st)} onMouseLeave={() => setHover(null)} />
        ))}
        {regions.filter((st) => VIC_RG[st].inset).map((st) => (
          <path key={'i' + st} d={VIC_RG[st].inset} fill={fill(st)} stroke="#ffffff" strokeWidth={2.5} strokeLinejoin="round" onMouseEnter={() => setHover(st)} onMouseLeave={() => setHover(null)} />
        ))}
        {regions.map((st) => (
          <g key={'d' + st} onMouseEnter={() => setHover(st)} onMouseLeave={() => setHover(null)}>
            {dots(st)}
          </g>
        ))}
      </svg>
      <div className="region-line small">
        {hover ? (
          <>
            <b>{STATE_NAMES[hover] ?? hover}</b>: {hm.map((p) => `${fullName(p)} (${g.parties[p.party]?.short ?? p.party})`).join(', ')}
          </>
        ) : (
          'Eight regions, five members each. Shading shows the party with the most members in a region. Click a member for their page.'
        )}
      </div>
    </div>
  );
}
