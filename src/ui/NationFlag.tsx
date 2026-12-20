// The flags of the list-PR nations (Norway, Sweden, Denmark, Finland, Cambodia), drawn simply.
import type { CSSProperties } from 'react';

export const NATION_FLAG_LABEL: Record<string, string> = { no: 'Flag of Norway', se: 'Flag of Sweden', dk: 'Flag of Denmark', fi: 'Flag of Finland', kh: 'Flag of Cambodia' };

/** Angkor Wat in outline: three towers on a stepped base (the Cambodian flag's emblem), about 44 × 22 units. */
function Angkor({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const tower = (cx: number, h: number, w: number) => `M${cx - w / 2} 16L${cx - w / 2} ${16 - h * 0.55}L${cx - w * 0.3} ${16 - h * 0.8}L${cx} ${16 - h}L${cx + w * 0.3} ${16 - h * 0.8}L${cx + w / 2} ${16 - h * 0.55}L${cx + w / 2} 16Z`;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#fff" stroke="#000" strokeWidth={0.5} strokeLinejoin="round">
      <path d="M0 22H44V19H41V16H3V19H0Z" />
      <path d={tower(9, 9, 7)} />
      <path d={tower(35, 9, 7)} />
      <path d={tower(22, 15, 9)} />
      <path d="M13 16V12H17V16M27 16V12H31V16" fill="none" />
    </g>
  );
}

export function NationFlag({ id, className, style, width }: { id: string; className?: string; style?: CSSProperties; width?: number }) {
  // on the scenario cards the flag fills its frame
  const fit = className === 'em-flag' ? { preserveAspectRatio: 'none' as const } : {};
  const size = width ? { width, height: (width * 8) / 11 } : {};
  if (id === 'kh')
    return (
      <svg viewBox="0 0 110 80" {...size} {...fit} className={className} style={style} role="img" aria-label={NATION_FLAG_LABEL.kh}>
        <rect width="110" height="80" fill="#032EA1" />
        <rect y="20" width="110" height="40" fill="#E00025" />
        <Angkor x={29} y={24} s={1.18} />
      </svg>
    );
  const [bg, cross, inner] = id === 'no' ? ['#BA0C2F', '#fff', '#00205B'] : id === 'se' ? ['#006AA7', '#FECC02', ''] : id === 'fi' ? ['#fff', '#003580', ''] : ['#C60C30', '#fff', ''];
  return (
    <svg viewBox="0 0 110 80" {...size} {...fit} className={className} style={style} role="img" aria-label={NATION_FLAG_LABEL[id] ?? 'Flag'}>
      <rect width="110" height="80" fill={bg} />
      <rect x="30" width="20" height="80" fill={cross} />
      <rect y="30" width="110" height="20" fill={cross} />
      {inner && <rect x="35" width="10" height="80" fill={inner} />}
      {inner && <rect y="35" width="110" height="10" fill={inner} />}
    </svg>
  );
}
