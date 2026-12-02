import { useId, type ReactNode } from 'react';
import type { AvatarSpec } from '../engine/types';

// Portraits are drawn on a 200 × 200 canvas. Every head shape has its own outline and
// measurements, and hair, beards, glasses and hats are drawn from those measurements, so
// any hairstyle fits any face. The crown of every hairstyle is the head's own outline,
// enlarged slightly and cut at the hairline, so there is never a gap between hair and scalp.

export const SKINS = ['#FBE3D0', '#F5D0B5', '#EDBC98', '#E0A47C', '#C98B62', '#A86B45', '#8A5233', '#6B3D24', '#4A2A18', '#FFEBDD', '#D69A6C', '#3A2214'];
export const HAIR_COLOURS = ['#1E1A1A', '#3B2618', '#6A4128', '#8E3B1F', '#C1622B', '#D9B060', '#8D8D8D', '#C9C9C9', '#E8DDC0', '#3A5FA0', '#D89A66', '#9A6B45', '#E07AA8', '#7E57C2'];
export const EYE_COLOURS = ['#4B2E1E', '#24160F', '#7A5A2E', '#3F7A4C', '#3F6FA8', '#6D7A86', '#9A6A2C'];
export const BGS = ['#E4ECEA', '#E9E3F5', '#F3E6DC', '#E3F0E6', '#F5EBC9', '#DCE8F7', '#F2DDE1', 'party'];

export const AVATAR_LABELS: Record<keyof AvatarSpec, string[]> = {
  skin: ['Porcelain', 'Fair', 'Light', 'Light medium', 'Medium', 'Tan', 'Brown', 'Dark brown', 'Deep', 'Very fair', 'Golden', 'Deepest'],
  head: ['Oval', 'Round', 'Square', 'Long', 'Heart', 'Strong jaw'],
  ears: ['Small', 'Medium', 'Large'],
  eyes: ['Dots', 'Almond', 'Round', 'Narrow', 'Tired', 'Wide', 'Hooded', 'Lashes', 'Upturned', 'Sleepy', 'Smiling', 'Bright'],
  eyeColor: ['Brown', 'Dark brown', 'Hazel', 'Green', 'Blue', 'Grey', 'Amber'],
  brows: ['Straight', 'Arched', 'Thick', 'Thin', 'Stern', 'Bushy', 'Raised', 'Worried', 'Soft'],
  nose: ['Small', 'Button', 'Long', 'Broad', 'Roman', 'Pointed', 'Wide', 'Hooked'],
  mouth: ['Smile', 'Grin', 'Neutral', 'Smirk', 'Laugh', 'Frown', 'Big laugh', 'Lipstick', 'Gentle', 'Open', 'Pursed'],
  hair: [
    'Bald', 'Buzz cut', 'Side part', 'Quiff', 'Short curls', 'Receding', 'Bob', 'Long straight', 'Long wavy', 'Bun', 'Ponytail', 'Pixie', 'Afro', 'Shoulder length',
    'Slicked back', 'Flat top', 'Undercut', 'Comb-over', 'Mullet', 'Long curls', 'Locs', 'Box braids', 'Cornrows', 'Tousled', 'Top knot', 'Long bob', 'Mohawk',
    'Curly mullet', 'Long mullet', 'Spiky mullet',
    'Textured crop', 'Spiky fringe', 'Swept-back part', 'Classic part', 'Ivy League', 'Caesar', 'Wavy crop', 'Side fringe', 'Combed back', 'Brush up', "Widow's peak",
  ],
  hairColor: ['Black', 'Dark brown', 'Brown', 'Auburn', 'Ginger', 'Blonde', 'Grey', 'Silver', 'Platinum', 'Blue', 'Strawberry blonde', 'Light brown', 'Pink', 'Purple'],
  facialHair: ['None', 'Stubble', 'Moustache', 'Goatee', 'Full beard', 'Short beard', 'Handlebar', 'Sideburns', 'Chinstrap', 'Van Dyke', 'Long beard', 'Soul patch', 'Horseshoe', 'Pencil moustache', 'Walrus moustache', 'Chevron moustache', 'Fu Manchu', 'Waxed moustache', 'Moustache and stubble'],
  glasses: ['None', 'Round', 'Rectangular', 'Half-rim', 'Aviators', 'Cat-eye', 'Sunglasses', 'Browline', 'Thick frames', 'Rimless', 'Reading glasses'],
  clothing: [
    'Suit and tie', 'Open-collar shirt', 'Blazer', 'Hi-vis vest', 'Cardigan', 'Party polo', 'Coat and party scarf',
    'White dress shirt', 'Shirt and tie', 'Plaid dress shirt', 'Flannel (lumberjack)', 'Surgeon scrubs', 'Nurse scrubs', 'Police uniform', 'Labourer hi-vis', 'Firefighter',
    'ADF camouflage', 'Chef whites', 'Lab coat', 'T-shirt', 'Hoodie', 'Turtleneck', 'Blazer and blouse', 'Wrap dress', 'Three-piece suit', 'Suit, no tie', 'Farmer', 'Polo shirt',
    'Pant suit', 'Dress suit', 'Turtleneck and blazer', 'Bow blouse and jacket', 'Suit and pocket square', 'Shell top and jacket',
  ],
  hat: ['None', 'Akubra', 'Hard hat', 'Party cap', 'Police cap', 'Surgical cap', 'Beanie', 'Bucket hat', 'Flat cap', 'Hijab', 'Turban', 'Slouch hat'],
  accessory: ['None', 'Akubra-style hat', 'Earrings', 'Party rosette', 'Hard hat', 'Lanyard', 'Pearl necklace', 'Flag lapel pin', 'Stethoscope', 'Hoop earrings', 'Surgical mask', 'Red poppy'],
  bg: ['Party gradient'],
  wrinkles: ['None', 'Fine lines', 'Lined', 'Deeply lined'],
  grey: ['None', 'Touch of grey', 'Salt and pepper', 'Mostly grey', 'White'],
};

/** Options kept only so older saves still draw (they now live under Hats). */
export const AVATAR_HIDDEN: Partial<Record<keyof AvatarSpec, number[]>> = { accessory: [1, 4] };

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function tint(hex: string, t: number) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * t);
  return `rgb(${mix((n >> 16) & 255)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

// ---------------------------------------------------------------- head shapes
interface HeadM {
  d: string;
  /** half-width at the ears */
  w: number;
  top: number;
  bottom: number;
}
const ell = (rx: number, ry: number, cy = 90) => `M${100 - rx},${cy} A${rx},${ry} 0 1 0 ${100 + rx},${cy} A${rx},${ry} 0 1 0 ${100 - rx},${cy}Z`;
export const HEADS: HeadM[] = [
  { d: ell(44, 53), w: 44, top: 37, bottom: 143 },
  { d: ell(48, 50), w: 48, top: 40, bottom: 140 },
  { d: 'M90,38 H110 A34,34 0 0 1 144,72 V110 A34,34 0 0 1 110,144 H90 A34,34 0 0 1 56,110 V72 A34,34 0 0 1 90,38Z', w: 44, top: 38, bottom: 144 },
  { d: ell(41, 57), w: 41, top: 33, bottom: 147 },
  { d: 'M100,146 C86,146 64,126 58,106 C52,86 52,60 66,46 C76,38 88,36 100,36 C112,36 124,38 134,46 C148,60 148,86 142,106 C136,126 114,146 100,146Z', w: 45, top: 36, bottom: 146 },
  { d: 'M100,147 C78,147 58,138 56,114 C54,92 55,62 66,47 C75,38 88,36 100,36 C112,36 125,38 134,47 C145,62 146,92 144,114 C142,138 122,147 100,147Z', w: 45, top: 36, bottom: 147 },
];

/** Mirror an element about the centre line. */
const MIRROR = 'matrix(-1 0 0 1 200 0)';
const both = (el: (key: string) => ReactNode) => (
  <>
    {el('l')}
    <g transform={MIRROR}>{el('r')}</g>
  </>
);

// ---------------------------------------------------------------- hair
/** Region above a hairline: hair fills the head (scaled up) only inside this region. */
function hairline(sideL: number, centre: number, sideR = sideL, peak = 100) {
  return `M-10,-60 H210 V${sideR} H140 C134,${centre + (sideR - centre) * 0.35} ${peak + 20},${centre} ${peak},${centre} C${peak - 20},${centre} 66,${centre + (sideL - centre) * 0.35} 60,${sideL} H-10Z`;
}
const SWEPT = 'M-10,-60 H210 V112 H148 C146,84 134,60 108,58 C88,58 72,64 64,74 C58,82 54,96 54,112 H-10Z';
const PARTED = 'M-10,-60 H210 V106 H146 C144,86 132,66 112,62 C106,61 102,58 100,52 C98,58 94,61 88,62 C68,66 56,86 54,106 H-10Z';

/** Styles drawn with a lot of height that would poke through a hat. */
const TALL = [3, 9, 12, 15, 16, 24, 26, 29];

function Cap({ m, region, c, s = 1.08, op = 1, id }: { m: HeadM; region: string; c: string; s?: number; op?: number; id: string }) {
  return (
    <g>
      <clipPath id={id}>
        <path d={region} />
      </clipPath>
      <path d={m.d} transform={`translate(100 92) scale(${s}) translate(-100 -92)`} fill={c} opacity={op} clipPath={`url(#${id})`} />
    </g>
  );
}

function HairBack({ style, c, m, hatted }: { style: number; c: string; m: HeadM; hatted: boolean }) {
  const L = 100 - m.w;
  const R = 100 + m.w;
  const T = m.top;
  const dark = shade(c, -28);
  const longTo = (y: number) => `M${L - 8},88 C${L - 10},${T - 16} ${R + 10},${T - 16} ${R + 8},88 L${R + 16},${y} C${R - 4},${y + 8} ${R - 20},${y} ${R - 24},${y - 12} L${L + 24},${y - 12} C${L + 20},${y} ${L + 4},${y + 8} ${L - 16},${y}Z`;
  switch (style) {
    case 6:
      return <path d={`M${L - 6},92 C${L - 10},${T - 14} ${R + 10},${T - 14} ${R + 6},92 L${R + 10},136 C${R - 2},142 ${R - 14},140 ${R - 20},132 L${L + 20},132 C${L + 14},140 ${L + 2},142 ${L - 10},136Z`} fill={c} />;
    case 7:
      return <path d={longTo(172)} fill={c} />;
    case 8:
      return (
        <path
          d={`M${L - 8},88 C${L - 10},${T - 16} ${R + 10},${T - 16} ${R + 8},88 Q${R + 20},108 ${R + 10},124 Q${R + 22},142 ${R + 10},160 Q${R + 14},178 ${R - 4},178 L${L + 4},178 Q${L - 14},178 ${L - 10},160 Q${L - 22},142 ${L - 10},124 Q${L - 20},108 ${L - 8},88Z`}
          fill={c}
        />
      );
    case 9:
      return hatted ? null : <circle cx="100" cy={T - 8} r="17" fill={c} />;
    case 24:
      return hatted ? null : <circle cx="100" cy={T - 5} r="12" fill={c} />;
    case 10:
      return <path d={`M${R - 8},${T + 26} C${R + 30},${T + 34} ${R + 30},${T + 96} ${R + 8},${T + 124} C${R + 16},${T + 92} ${R + 14},${T + 60} ${R - 6},${T + 46}Z`} fill={c} />;
    case 12:
      return hatted ? <path d={longTo(124)} fill={c} /> : <circle cx="100" cy="80" r={m.w + 26} fill={c} />;
    case 13:
      return <path d={longTo(146)} fill={c} />;
    case 25:
      return <path d={`M${L - 8},88 C${L - 10},${T - 16} ${R + 10},${T - 16} ${R + 8},88 L${R + 12},150 L${L - 12},150Z`} fill={c} />;
    case 18:
      return <path d={`M${L + 4},100 L${L - 2},160 Q${L + 10},168 ${L + 20},158 L${R - 20},158 Q${R - 10},168 ${R + 2},160 L${R - 4},100Z`} fill={c} />;
    case 27:
      return (
        <g fill={c}>
          <path d={`M${L + 4},100 L${L - 2},158 L${R + 2},158 L${R - 4},100Z`} />
          {[L - 2, L + 8, R - 8, R + 2].map((x) => (
            <circle key={x} cx={x} cy={160} r={10} />
          ))}
          {[L - 4, R + 4].map((x) => (
            <circle key={x} cx={x} cy={134} r={10} />
          ))}
        </g>
      );
    case 28:
      return <path d={`M${L + 6},100 L${L - 2},180 Q${L + 14},188 100,184 Q${R - 14},188 ${R + 2},180 L${R - 6},100Z`} fill={c} />;
    case 29:
      return <path d={`M${L + 4},100 L${L - 4},164 L${L + 6},156 L${L + 12},168 L${L + 20},156 L${R - 20},156 L${R - 12},168 L${R - 6},156 L${R + 4},164 L${R - 4},100Z`} fill={c} />;
    case 19: {
      const curls: [number, number][] = [];
      for (let y = 92; y <= 168; y += 13) curls.push([L - 8 + ((y / 13) % 2 ? 4 : -2), y], [R + 8 - ((y / 13) % 2 ? 4 : -2), y]);
      return (
        <g fill={c}>
          <path d={longTo(160)} />
          {curls.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={12} />
          ))}
        </g>
      );
    }
    case 20:
    case 21: {
      const xs: number[] = [];
      for (let x = L - 10; x <= R + 10; x += style === 20 ? 9 : 7) xs.push(x);
      return (
        <g>
          <path d={longTo(170)} fill={c} />
          {xs.map((x) => (
            <path key={x} d={`M${x},${T + 40} L${x + (x < 100 ? -2 : 2)},176`} stroke={dark} strokeWidth={style === 20 ? 1.4 : 1} strokeDasharray={style === 21 ? '3 2' : undefined} opacity={0.7} />
          ))}
        </g>
      );
    }
    default:
      return null;
  }
}

function HairFront({ style, c, m, uid, hatted }: { style: number; c: string; m: HeadM; uid: string; hatted: boolean }) {
  const L = 100 - m.w;
  const R = 100 + m.w;
  const T = m.top;
  const dark = shade(c, -35);
  const light = shade(c, 45);
  const k = (n: string) => `${uid}h${n}`;
  const cap = (region: string, s = 1.08, op = 1, n = '0') => <Cap key={n} id={k(n)} m={m} region={region} c={c} s={s} op={op} />;
  const tall = !hatted;
  /** keep strokes (parts, rows, strands) on the scalp */
  const onHead = (el: ReactNode, sc = 1.06) => (
    <g>
      <clipPath id={k(`s${Math.round(sc * 100)}`)}>
        <path d={m.d} transform={`translate(100 92) scale(${sc}) translate(-100 -92)`} />
      </clipPath>
      <g clipPath={`url(#${k(`s${Math.round(sc * 100)}`)})`}>{el}</g>
    </g>
  );
  // fringe lines stay above the brows on every face shape
  const F = (d: number) => Math.min(T + d, 66);
  /** a soft highlight across the crown, for volume */
  const sheen = (sc = 1.14) => onHead(<path d={`M${L + 14},${T + 8} Q100,${T - 8} ${R - 14},${T + 8}`} stroke={light} strokeWidth={3} fill="none" opacity={0.22} strokeLinecap="round" />, sc);
  // mullet variants share their front with a shorter style
  switch (({ 27: 4, 28: 2 } as Record<number, number>)[style] ?? style) {
    case 1:
      return cap(hairline(94, 56), 1.03, 0.78);
    case 30: // textured crop: full and swept right, with a flick
      return (
        <g>
          {cap(hairline(93, F(26), 93, 104), 1.14)}
          {sheen()}
          <path d={`M${R - 24},${T - 2} l9,-9 l-1,9Z`} fill={c} />
          <path d={`M${R - 20},${F(24)} l6,8 l2,-9Z`} fill={c} />
          {onHead(<path d={`M${L + 30},${T + 6} Q${R - 30},${T + 2} ${R - 10},${T + 22}`} stroke={dark} strokeWidth={1.2} fill="none" opacity={0.5} />, 1.14)}
        </g>
      );
    case 31: { // spiky fringe with a cowlick
      const f = F(26);
      return (
        <g>
          {cap(hairline(93, f - 6), 1.13)}
          {onHead(<path d={`M${L + 4},${f - 10} L${L + 12},${f + 2} L${L + 20},${f - 6} L${L + 30},${f + 4} L${L + 38},${f - 5} L100,${f + 3} L${R - 36},${f - 5} L${R - 26},${f + 3} L${R - 16},${f - 6} L${R - 8},${f + 1} L${R - 2},${f - 10} L${R - 2},${T + 4} L${L + 4},${T + 4}Z`} fill={c} />, 1.13)}
          {sheen()}
          <path d={`M98,${T - 4} q6,-10 16,-12 q-6,6 -8,13Z`} fill={c} />
        </g>
      );
    }
    case 32: // swept back with a side part and a high hairline
      return (
        <g>
          {cap(hairline(93, T + 14, 93, 108), 1.12)}
          {onHead(<path d={`M${R - 24},${T + 16} C${R - 22},${T - 6} ${R + 4},${T - 6} ${R + 8},${T + 14} L${R + 8},${T + 52} C${R},${T + 34} ${R - 14},${T + 22} ${R - 24},${T + 16}Z`} fill={c} />, 1.17)}
          {onHead(<path d={`M${R - 24},${T + 17} Q${R - 25},${T + 12} ${R - 22},${T + 8}`} stroke={dark} strokeWidth={1.3} fill="none" opacity={0.6} />, 1.12)}
          {sheen(1.12)}
        </g>
      );
    case 33: // classic side part, full
      return (
        <g>
          {cap(hairline(93, F(24), 93, 96), 1.14)}
          {onHead(
            <>
              <path d={`M${R - 16},${F(24) - 2} L${R - 22},${T + 2}`} stroke={dark} strokeWidth={2} />
              <path d={`M${L + 18},${T + 12} Q100,${T - 2} ${R - 24},${T + 6}`} stroke={light} strokeWidth={2.4} fill="none" opacity={0.25} />
            </>,
            1.14,
          )}
        </g>
      );
    case 34: // ivy league: short sides, a neat front and a small tuft
      return (
        <g>
          {cap(`M-10,-60 H210 V92 H142 L142,${T + 26} Q140,${F(22)} 130,${F(22)} L70,${F(22)} Q60,${F(22)} 58,${T + 26} L58,92 H-10Z`, 1.09)}
          <path d={`M106,${T - 3} q8,-8 16,-9 q-5,5 -6,10Z`} fill={c} />
          {sheen(1.09)}
        </g>
      );
    case 35: // caesar: very short, straight fringe line
      return (
        <g>
          {cap(`M-10,-60 H210 V92 H140 L140,${F(22)} L60,${F(22)} L60,92 H-10Z`, 1.06)}
          {sheen(1.06)}
        </g>
      );
    case 36: { // wavy crop with a scalloped hairline
      const f = F(22);
      const sc = `M-10,-60 H210 V93 H144 C142,${f + 8} 136,${f} 128,${f} Q120,${f + 7} 112,${f + 1} Q104,${f + 8} 96,${f + 1} Q88,${f + 8} 80,${f + 2} Q72,${f + 7} 66,${f + 4} C60,${f + 10} 57,80 56,93 H-10Z`;
      return (
        <g>
          {cap(sc, 1.15)}
          {onHead(
            [0, 1, 2].map((i) => <path key={i} d={`M${L + 12 + i * 4},${T + 10 + i * 6} Q${L + 30},${T + 2 + i * 6} ${100},${T + 8 + i * 6} T${R - 10 - i * 4},${T + 10 + i * 6}`} stroke={dark} strokeWidth={1.4} fill="none" opacity={0.45} />),
            1.15,
          )}
        </g>
      );
    }
    case 37: // long fringe swept across the forehead
      return (
        <g>
          {cap('M-10,-60 H210 V96 H144 C140,72 124,60 106,58 C88,58 72,64 64,70 C60,74 57,82 55,92 H-10Z', 1.13)}
          {onHead(<path d={`M${R - 6},${T + 14} C${R - 24},${T + 18} 84,58 ${L + 8},70 C${L + 4},64 ${L + 10},${T + 20} ${L + 24},${T + 10}Z`} fill={c} />, 1.13)}
          {onHead(<path d={`M${R - 12},${T + 12} Q100,${T + 18} ${L + 14},66`} stroke={dark} strokeWidth={1.3} fill="none" opacity={0.5} />, 1.13)}
        </g>
      );
    case 38: // combed back over receding temples
      return (
        <g>
          {cap(`M-10,-60 H210 V92 H143 C141,72 134,${T + 18} 122,${T + 14} Q100,${T + 22} 78,${T + 14} C66,${T + 18} 59,72 57,92 H-10Z`, 1.12)}
          {onHead(
            [L + 20, 90, 110, R - 22].map((x) => <path key={x} d={`M${x},${T + 18} Q${x + 3},${T + 4} ${x + 8},${T - 4}`} stroke={light} strokeWidth={1.5} fill="none" opacity={0.35} />),
            1.12,
          )}
        </g>
      );
    case 39: // brush up: short with a lifted front
      return (
        <g>
          {cap(`M-10,-60 H210 V92 H141 L141,${F(20)} L59,${F(20)} L59,92 H-10Z`, 1.1)}
          <path d={`M${L + 18},${T + 4} L${L + 22},${T - 6} L${L + 30},${T} L${L + 38},${T - 9} L${L + 46},${T - 2} L100,${T - 11} L${R - 44},${T - 3} L${R - 36},${T - 9} L${R - 28},${T} L${R - 20},${T - 6} L${R - 16},${T + 4}Z`} fill={c} />
          {sheen(1.1)}
        </g>
      );
    case 40: // slicked back with a widow's peak
      return (
        <g>
          {cap(`M-10,-60 H210 V92 H142 C140,70 130,${T + 14} 116,${T + 14} L100,${F(26)} L84,${T + 14} C70,${T + 14} 60,70 58,92 H-10Z`, 1.12)}
          {onHead(
            [L + 18, 88, 112, R - 20].map((x) => <path key={x} d={`M${x},${T + 20} Q${x + 2},${T + 4} ${x + 6},${T - 6}`} stroke={light} strokeWidth={1.5} fill="none" opacity={0.35} />),
            1.12,
          )}
        </g>
      );
    case 29:
      return (
        <g>
          {cap(hairline(94, 60), 1.05)}
          {tall && (
            <path
              d={`M${L + 8},${T + 20} L${L + 10},${T - 8} L${L + 20},${T + 6} L${L + 28},${T - 14} L${L + 38},${T + 2} L100,${T - 18} L${R - 38},${T + 2} L${R - 28},${T - 14} L${R - 20},${T + 6} L${R - 10},${T - 8} L${R - 8},${T + 20}Z`}
              fill={c}
            />
          )}
        </g>
      );
    case 2:
      return (
        <g>
          {cap(hairline(92, 58, 92, 82))}
          {onHead(
            <>
              <path d={`M${L + 26},${T + 2} Q${L + 22},${T + 14} ${L + 20},${T + 24}`} stroke={dark} strokeWidth={1.6} fill="none" strokeLinecap="round" />
              <path d={`M${L + 32},${T + 14} Q100,${T + 2} ${R - 10},${T + 16}`} stroke={light} strokeWidth={2} fill="none" opacity={0.35} strokeLinecap="round" />
            </>,
          )}
        </g>
      );
    case 3:
      return (
        <g>
          {cap(hairline(92, 56))}
          {tall && <path d={`M${L + 14},${T + 14} C${L + 14},${T - 16} ${R - 6},${T - 24} ${R + 2},${T + 4} C${R - 14},${T - 6} ${L + 34},${T - 4} ${L + 14},${T + 14}Z`} fill={c} />}
        </g>
      );
    case 4: {
      const pts: [number, number, number][] = [];
      for (let a = 192; a <= 348; a += 13) {
        const r = (a * Math.PI) / 180;
        pts.push([100 + (m.w + 2) * Math.cos(r), 92 + (92 - T + 3) * Math.sin(r), 10]);
      }
      for (let a = 215; a <= 325; a += 22) {
        const r = (a * Math.PI) / 180;
        pts.push([100 + (m.w - 14) * Math.cos(r), 80 + (92 - T - 12) * Math.sin(r), 9]);
      }
      return (
        <g>
          {cap(hairline(90, 58), 1.1)}
          <g fill={c}>
            {pts.map(([x, y, r], i) => (
              <circle key={i} cx={x} cy={y} r={r} />
            ))}
          </g>
        </g>
      );
    }
    case 5:
    case 17: {
      const sides = `M-10,${T + 22} H${L + 16} C${L + 14},70 ${L + 12},84 ${L + 12},96 H-10Z M210,${T + 22} H${R - 16} C${R - 14},70 ${R - 12},84 ${R - 12},96 H210Z`;
      return (
        <g>
          {cap(sides, 1.06, 1, 'a')}
          {cap(hairline(66, T + 14), 1.04, style === 17 ? 0.5 : 0.22, 'b')}
          {style === 17 &&
            [0, 6, 12].map((o) => <path key={o} d={`M${L + 12},${T + 24 - o / 2} Q100,${T + o / 2} ${R - 8},${T + 18 + o / 3}`} stroke={c} strokeWidth={2.4} fill="none" strokeLinecap="round" />)}
        </g>
      );
    }
    case 6:
      return cap(PARTED, 1.1);
    case 7:
    case 8:
    case 13:
      return cap(SWEPT, 1.1);
    case 25:
      return cap('M-10,-60 H210 V108 H146 C144,84 132,62 116,58 C96,56 74,62 62,80 C58,88 55,100 54,116 H-10Z', 1.1);
    case 9:
    case 10:
    case 24:
      return cap(hairline(90, T + 18), 1.05);
    case 11:
      return cap('M-10,-60 H210 V92 H144 C140,74 130,62 116,62 C104,58 86,58 74,66 C64,72 58,80 56,92 H-10Z', 1.08);
    case 12:
      return cap(hairline(92, T + 22), 1.12);
    case 14:
      return (
        <g>
          {cap(hairline(92, T + 12), 1.05)}
          {onHead(
            [L + 16, 88, 104, R - 24].map((x) => <path key={x} d={`M${x},${T + 16} Q${x + 4},${T + 4} ${x + 10},${T - 1}`} stroke={light} strokeWidth={1.6} fill="none" opacity={0.4} strokeLinecap="round" />),
          )}
        </g>
      );
    case 15:
      return (
        <g>
          {cap(hairline(92, T + 16), 1.04)}
          {tall && <path d={`M${L + 8},${T + 18} L${L + 10},${T - 6} Q100,${T - 10} ${R - 10},${T - 6} L${R - 8},${T + 18}Z`} fill={c} />}
        </g>
      );
    case 16:
      return (
        <g>
          {cap(hairline(94, 60), 1.03, 0.55)}
          {tall && <path d={`M${L + 10},${T + 24} C${L + 6},${T - 14} ${R + 4},${T - 16} ${R - 4},${T + 22} C${R - 22},${T + 10} ${L + 34},${T + 12} ${L + 10},${T + 24}Z`} fill={c} />}
        </g>
      );
    case 18:
      return cap(hairline(92, 58, 92, 82));
    case 19: {
      const pts: [number, number][] = [];
      for (let a = 196; a <= 344; a += 16) {
        const r = (a * Math.PI) / 180;
        pts.push([100 + (m.w + 4) * Math.cos(r), 94 + (94 - T + 4) * Math.sin(r)]);
      }
      return (
        <g>
          {cap(hairline(100, 62), 1.12)}
          <g fill={c}>
            {pts.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={10} />
            ))}
          </g>
        </g>
      );
    }
    case 20:
    case 21:
      return (
        <g>
          {cap(hairline(96, 60), 1.1)}
          {[L - 4, L + 3, R - 3, R + 4].map((x) => (
            <path key={x} d={`M${x},${96} L${x + (x < 100 ? -4 : 4)},${170}`} stroke={c} strokeWidth={style === 20 ? 6 : 4} strokeLinecap="round" />
          ))}
        </g>
      );
    case 22:
      return (
        <g>
          {cap(hairline(92, T + 12), 1.03)}
          {onHead(
            [-3, -2, -1, 0, 1, 2, 3].map((i) => <path key={i} d={`M${100 + i * 9},${T + 16} Q${100 + i * 11},${T + 2} ${100 + i * 13},${T - 6}`} stroke={dark} strokeWidth={1.4} fill="none" />),
            1.01,
          )}
        </g>
      );
    case 23: {
      const f = Math.min(T + 28, 64);
      return (
        <g>
          {cap(hairline(90, 58), 1.1)}
          <path
            d={`M${L + 6},${f - 4} L${L + 16},${f + 3} L${L + 24},${f - 6} L${L + 34},${f + 2} L100,${f - 8} L${R - 32},${f + 2} L${R - 22},${f - 6} L${R - 12},${f + 2} L${R - 4},${f - 8} L${R - 6},${T + 8} L${L + 8},${T + 8}Z`}
            fill={c}
          />
        </g>
      );
    }
    case 26:
      return (
        <g>
          {cap(hairline(94, 58), 1.03, 0.4)}
          {tall && <path d={`M91,${T + 26} C84,${T - 22} 116,${T - 22} 109,${T + 26}Z`} fill={c} />}
        </g>
      );
    default:
      return null;
  }
}

// ---------------------------------------------------------------- face
function Eyes({ v, iris }: { v: number; iris: string }) {
  const ink = '#2A211C';
  const y = 90;
  const eye = (x: number, r = 3.6, dy = 0) => (
    <g>
      <circle cx={x} cy={y + dy} r={r} fill={iris} />
      <circle cx={x} cy={y + dy} r={r * 0.5} fill={ink} />
      <circle cx={x + r * 0.4} cy={y + dy - r * 0.4} r={r * 0.28} fill="#fff" />
    </g>
  );
  const pair = (f: (x: number) => ReactNode) => (
    <g>
      {[82, 118].map((x) => (
        <g key={x}>{f(x)}</g>
      ))}
    </g>
  );
  const almond = (x: number) => <path d={`M${x - 9},${y} Q${x},${y - 7} ${x + 9},${y} Q${x},${y + 5} ${x - 9},${y}Z`} fill="#fff" stroke={ink} strokeWidth={1.2} />;
  switch (v) {
    case 0:
      return pair((x) => <circle cx={x} cy={y} r={3.6} fill={ink} />);
    case 1:
      return pair((x) => (
        <>
          {almond(x)}
          {eye(x, 3.4, -0.5)}
        </>
      ));
    case 2:
      return pair((x) => (
        <>
          <circle cx={x} cy={y} r={7} fill="#fff" stroke={ink} strokeWidth={1.2} />
          {eye(x + 1, 3.8, 1)}
        </>
      ));
    case 3:
      return pair((x) => <line x1={x - 6} y1={y} x2={x + 6} y2={y} stroke={ink} strokeWidth={2.6} strokeLinecap="round" />);
    case 4:
      return pair((x) => (
        <>
          <path d={`M${x - 8},${y} Q${x},${y - 6} ${x + 8},${y}`} fill="none" stroke={ink} strokeWidth={1.6} />
          <circle cx={x} cy={y - 1} r={3} fill={ink} />
          <path d={`M${x - 7},${y + 6} Q${x},${y + 9} ${x + 7},${y + 6}`} fill="none" stroke={ink} strokeWidth={1} opacity={0.4} />
        </>
      ));
    case 6:
      return pair((x) => (
        <>
          {almond(x)}
          {eye(x, 3.4, 0)}
          <path d={`M${x - 10},${y - 2} Q${x},${y - 9} ${x + 10},${y - 2}`} fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" />
        </>
      ));
    case 7:
      return pair((x) => (
        <>
          {almond(x)}
          {eye(x, 3.4, -0.5)}
          <path
            d={x < 100 ? `M${x - 9},${y} l-3,-3 M${x - 6},${y - 3} l-2,-4 M${x - 2},${y - 5} l-1,-4` : `M${x + 9},${y} l3,-3 M${x + 6},${y - 3} l2,-4 M${x + 2},${y - 5} l1,-4`}
            stroke={ink}
            strokeWidth={1.4}
            strokeLinecap="round"
          />
        </>
      ));
    case 8:
      return pair((x) => {
        const s = x < 100 ? -1 : 1;
        return (
          <>
            <path d={`M${x - 9 * s},${y + 1} Q${x - s},${y - 7} ${x + 10 * s},${y - 3} Q${x + 2 * s},${y + 5} ${x - 9 * s},${y + 1}Z`} fill="#fff" stroke={ink} strokeWidth={1.3} />
            {eye(x, 3.3, -1)}
            <path d={`M${x + 9 * s},${y - 3} l${3 * s},-2`} stroke={ink} strokeWidth={1.8} strokeLinecap="round" />
          </>
        );
      });
    case 9:
      return pair((x) => (
        <>
          <path d={`M${x - 9},${y} Q${x},${y - 4} ${x + 9},${y} Q${x},${y + 4} ${x - 9},${y}Z`} fill="#fff" />
          {eye(x, 3, 0.5)}
          <path d={`M${x - 9},${y} Q${x},${y - 4} ${x + 9},${y}`} fill="none" stroke={ink} strokeWidth={2.2} strokeLinecap="round" />
        </>
      ));
    case 10:
      return pair((x) => <path d={`M${x - 8},${y + 2} Q${x},${y - 7} ${x + 8},${y + 2}`} fill="none" stroke={ink} strokeWidth={2.4} strokeLinecap="round" />);
    case 11:
      return pair((x) => (
        <>
          <ellipse cx={x} cy={y} rx={9} ry={8} fill="#fff" stroke={ink} strokeWidth={1.2} />
          {eye(x, 5, 0.5)}
          <circle cx={x - 2} cy={y + 3} r={0.9} fill="#fff" />
        </>
      ));
    default:
      return pair((x) => (
        <>
          <ellipse cx={x} cy={y} rx={8} ry={6.5} fill="#fff" stroke={ink} strokeWidth={1.2} />
          {eye(x, 3.8)}
        </>
      ));
  }
}

function Brows({ v, c }: { v: number; c: string }) {
  const y = 75;
  const w = [2.6, 2.4, 4.6, 1.6, 3, 5.6, 2.6, 2.6, 2.2][v] ?? 2.6;
  const paths =
    [
      [`M72,${y} L92,${y}`, `M108,${y} L128,${y}`],
      [`M72,${y + 2} Q82,${y - 5} 92,${y + 1}`, `M108,${y + 1} Q118,${y - 5} 128,${y + 2}`],
      [`M71,${y + 1} Q82,${y - 3} 93,${y}`, `M107,${y} Q118,${y - 3} 129,${y + 1}`],
      [`M73,${y + 1} Q82,${y - 3} 91,${y}`, `M109,${y} Q118,${y - 3} 127,${y + 1}`],
      [`M72,${y - 2} L92,${y + 3}`, `M108,${y + 3} L128,${y - 2}`],
      [`M70,${y + 1} Q82,${y - 3} 93,${y}`, `M107,${y} Q118,${y - 3} 130,${y + 1}`],
      [`M72,${y - 3} Q82,${y - 10} 92,${y - 4}`, `M108,${y - 4} Q118,${y - 10} 128,${y - 3}`],
      [`M72,${y + 2} L92,${y - 3}`, `M108,${y - 3} L128,${y + 2}`],
      [`M73,${y + 1} Q83,${y - 4} 92,${y}`, `M108,${y} Q117,${y - 4} 127,${y + 1}`],
    ][v] ?? [];
  return (
    <g stroke={c} strokeWidth={w} strokeLinecap="round" fill="none">
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </g>
  );
}

function Nose({ v, skin }: { v: number; skin: string }) {
  const c = shade(skin, -55);
  const d =
    [
      'M100,96 Q97,108 102,110',
      'M96,106 Q100,112 104,106',
      'M100,92 L96,112 Q100,115 104,112',
      'M93,108 Q100,114 107,108 M96,100 Q100,96 104,100',
      'M100,90 Q107,104 100,113 Q96,113 95,110',
      'M100,92 L95,110 L103,111',
      'M90,108 Q94,113 98,110 M102,110 Q106,113 110,108 M98,98 L97,106',
      'M99,90 Q109,100 103,111 Q98,114 95,109',
    ][v] ?? '';
  return <path d={d} fill="none" stroke={c} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />;
}

function Mouth({ v }: { v: number }) {
  const ink = '#5A2B25';
  switch (v) {
    case 0:
      return <path d="M88,124 Q100,133 112,124" fill="none" stroke={ink} strokeWidth={2.2} strokeLinecap="round" />;
    case 1:
      return <path d="M86,122 Q100,138 114,122 Z" fill="#fff" stroke={ink} strokeWidth={1.8} strokeLinejoin="round" />;
    case 2:
      return <path d="M90,126 L110,126" stroke={ink} strokeWidth={2.2} strokeLinecap="round" />;
    case 3:
      return <path d="M89,127 Q102,129 112,121" fill="none" stroke={ink} strokeWidth={2.2} strokeLinecap="round" />;
    case 4:
      return <path d="M86,121 Q100,142 114,121 Z" fill="#7A2E2A" stroke={ink} strokeWidth={1.6} />;
    case 6:
      return (
        <g>
          <path d="M84,120 Q100,146 116,120 Z" fill="#7A2E2A" stroke={ink} strokeWidth={1.6} strokeLinejoin="round" />
          <path d="M86,121 L114,121 Q112,127 100,127 Q88,127 86,121Z" fill="#fff" />
          <path d="M92,138 Q100,134 108,138 Q100,141 92,138Z" fill="#D9676B" />
        </g>
      );
    case 7:
      return <path d="M88,125 Q94,120 100,123 Q106,120 112,125 Q100,134 88,125Z" fill="#B8323F" stroke="#8C2230" strokeWidth={1} />;
    case 8:
      return <path d="M93,125 Q100,129 107,125" fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" />;
    case 9:
      return <ellipse cx="100" cy="126" rx="5" ry="6" fill="#7A2E2A" stroke={ink} strokeWidth={1.4} />;
    case 10:
      return (
        <g stroke={ink} strokeLinecap="round" fill="none">
          <path d="M90,126 Q100,124 110,126" strokeWidth={2.4} />
          <path d="M87,124 Q86,126 87,128 M113,124 Q114,126 113,128" strokeWidth={1} opacity={0.5} />
        </g>
      );
    default:
      return <path d="M89,129 Q100,122 111,129" fill="none" stroke={ink} strokeWidth={2.2} strokeLinecap="round" />;
  }
}

function FacialHair({ v, c, m }: { v: number; c: string; m: HeadM }) {
  const L = 100 - m.w;
  const R = 100 + m.w;
  const B = m.bottom;
  const tash = <path d="M86,119 Q100,111 114,119 Q108,123 100,120 Q92,123 86,119Z" />;
  const beardTop = `C${R - 6},118 128,124 116,122 Q100,116 84,122 C72,124 ${L + 6},118 ${L + 2},96Z`;
  switch (v) {
    case 1:
      return <path d={`M${L + 6},110 C${L + 8},${B - 4} 82,${B + 5} 100,${B + 5} C118,${B + 5} ${R - 8},${B - 4} ${R - 6},110 C${R - 12},126 118,${B - 8} 100,${B - 8} C82,${B - 8} ${L + 12},126 ${L + 6},110Z`} fill={c} opacity={0.25} />;
    case 2:
      return <g fill={c}>{tash}</g>;
    case 3:
      return (
        <g fill={c}>
          {tash}
          <path d={`M92,134 Q100,${B + 9} 108,134 Q100,138 92,134Z`} />
        </g>
      );
    case 4:
      return <path d={`M${L + 2},96 C${L + 2},${B - 2} 80,${B + 12} 100,${B + 12} C120,${B + 12} ${R - 2},${B - 2} ${R - 2},96 ${beardTop}`} fill={c} />;
    case 5:
      return <path d={`M${L + 6},108 C${L + 8},${B - 4} 82,${B + 6} 100,${B + 6} C118,${B + 6} ${R - 8},${B - 4} ${R - 6},108 C${R - 12},124 120,128 112,126 Q100,122 88,126 C80,128 ${L + 12},124 ${L + 6},108Z`} fill={c} opacity={0.9} />;
    case 6:
      return <path d="M86,119 Q100,111 114,119 Q122,118 126,109 Q125,124 112,122 Q100,119 88,122 Q75,124 74,109 Q78,118 86,119Z" fill={c} />;
    case 7:
      return <g fill={c}>{both((k) => <path key={k} d={`M${L + 1},84 L${L + 9},84 L${L + 12},116 Q${L + 16},124 ${L + 21},127 L${L + 8},130 Q${L + 2},116 ${L + 1},84Z`} />)}</g>;
    case 8:
      return <path d={`M${L + 3},92 C${L + 4},${B - 4} 80,${B + 6} 100,${B + 6} C120,${B + 6} ${R - 4},${B - 4} ${R - 3},92`} stroke={c} strokeWidth={6} fill="none" strokeLinecap="round" />;
    case 9:
      return (
        <g fill={c}>
          <path d="M86,118 Q100,111 114,118 Q117,116 118,113 Q118,122 108,122 Q100,119 92,122 Q82,122 82,113 Q83,116 86,118Z" />
          <path d={`M93,133 Q100,${B + 14} 107,133 Q100,137 93,133Z`} />
        </g>
      );
    case 10:
      return <path d={`M${L + 2},96 C${L + 2},${B + 4} 84,${B + 34} 100,${B + 36} C116,${B + 34} ${R - 2},${B + 4} ${R - 2},96 ${beardTop}`} fill={c} />;
    case 11:
      return <path d="M97,133 L103,133 L100,141Z" fill={c} />;
    case 12:
      return <path d="M86,118 Q100,111 114,118 L116,139 L111,139 L109,122 Q100,119 91,122 L89,139 L84,139Z" fill={c} />;
    case 13:
      return <path d="M88,118.5 Q94,116 99,117.5 L101,117.5 Q106,116 112,118.5 Q106,119.5 101,119 L99,119 Q94,119.5 88,118.5Z" fill={c} />;
    case 14:
      return <path d="M82,122 Q84,110 100,112 Q116,110 118,122 Q115,127 111,123 Q108,128 104,124 Q100,128 96,124 Q92,128 89,123 Q85,127 82,122Z" fill={c} />;
    case 15:
      return <path d="M85,121 Q86,112 100,112 Q114,112 115,121 Q108,119 100,120 Q92,119 85,121Z" fill={c} />;
    case 16:
      return (
        <g fill={c}>
          {tash}
          <path d="M86,119 Q84,124 85,146 L89,146 Q88,128 90,121Z M114,119 Q116,124 115,146 L111,146 Q112,128 110,121Z" />
        </g>
      );
    case 17:
      return <path d="M88,118 Q100,112 112,118 Q118,118 122,113 Q124,111 125,112 Q122,121 112,121 Q100,119 88,121 Q78,121 75,112 Q76,111 78,113 Q82,118 88,118Z" fill={c} />;
    case 18:
      return (
        <g fill={c}>
          <path d={`M${L + 6},110 C${L + 8},${B - 4} 82,${B + 5} 100,${B + 5} C118,${B + 5} ${R - 8},${B - 4} ${R - 6},110 C${R - 12},126 118,${B - 8} 100,${B - 8} C82,${B - 8} ${L + 12},126 ${L + 6},110Z`} opacity={0.25} />
          {tash}
        </g>
      );
    default:
      return null;
  }
}

function Glasses({ v, m }: { v: number; m: HeadM }) {
  const c = '#2A2A2A';
  const L = 100 - m.w;
  const arms = (y: number, from = 70) => <path d={`M${from},${y} L${L + 1},${y - 4} M${200 - from},${y} L${200 - L - 1},${y - 4}`} fill="none" />;
  switch (v) {
    case 1:
      return (
        <g fill="none" stroke={c} strokeWidth={2}>
          <circle cx="82" cy="90" r="11" />
          <circle cx="118" cy="90" r="11" />
          <path d="M93,90 Q100,86 107,90" />
          {arms(88, 71)}
        </g>
      );
    case 2:
      return (
        <g fill="rgba(255,255,255,0.15)" stroke={c} strokeWidth={2.2}>
          <rect x="69" y="82" width="26" height="17" rx="3" />
          <rect x="105" y="82" width="26" height="17" rx="3" />
          <path d="M95,89 L105,89" fill="none" />
          {arms(87, 69)}
        </g>
      );
    case 3:
      return (
        <g fill="none" stroke={c} strokeWidth={2.4}>
          <path d="M69,84 L95,84 M105,84 L131,84" />
          <path d="M69,84 Q70,98 82,98 Q94,98 95,84 M105,84 Q106,98 118,98 Q130,98 131,84" strokeWidth={1} opacity={0.6} />
          <path d="M95,86 L105,86" />
          {arms(86, 69)}
        </g>
      );
    case 4:
      return (
        <g stroke="#B8963E" strokeWidth={1.6} fill="rgba(110,130,150,0.35)">
          {both((k) => <path key={k} d="M68,84 L95,84 Q97,97 87,103 Q73,106 69,93Z" />)}
          <path d="M95,85 Q100,82 105,85 M95,88 L105,88" fill="none" />
          {arms(86, 68)}
        </g>
      );
    case 5:
      return (
        <g stroke="#6B1F3A" strokeWidth={2.4} fill="rgba(255,255,255,0.12)">
          {both((k) => <path key={k} d="M66,82 Q80,80 96,85 Q96,98 84,98 Q70,98 68,88 Q66,85 66,82Z" />)}
          <path d="M96,87 L104,87" fill="none" />
          {arms(86, 67)}
        </g>
      );
    case 6:
      return (
        <g stroke="#111" strokeWidth={2}>
          {both((k) => <path key={k} d="M68,82 L96,82 L94,96 Q84,101 72,97Z" fill="#1C1C1C" opacity={0.92} />)}
          <path d="M96,85 L104,85" fill="none" />
          {arms(85, 68)}
        </g>
      );
    case 7:
      return (
        <g fill="none">
          <path d="M68,82 L96,82 L95,88 L69,88Z M104,82 L132,82 L131,88 L105,88Z" fill={c} />
          <path d="M69,88 Q70,100 82,100 Q94,100 95,88 M105,88 Q106,100 118,100 Q130,100 131,88" stroke="#9A9A9A" strokeWidth={1.2} />
          <path d="M96,85 L104,85" stroke={c} strokeWidth={2} />
          <g stroke={c} strokeWidth={2}>{arms(85, 68)}</g>
        </g>
      );
    case 8:
      return (
        <g fill="rgba(255,255,255,0.1)" stroke="#151515" strokeWidth={3.8}>
          <rect x="67" y="81" width="29" height="19" rx="4" />
          <rect x="104" y="81" width="29" height="19" rx="4" />
          <path d="M96,88 L104,88" fill="none" />
          {arms(86, 67)}
        </g>
      );
    case 9:
      return (
        <g fill="rgba(200,220,240,0.2)" stroke="rgba(70,70,70,0.4)" strokeWidth={1}>
          <rect x="70" y="83" width="25" height="16" rx="6" />
          <rect x="105" y="83" width="25" height="16" rx="6" />
          <path d="M95,88 L105,88" fill="none" stroke="#888" strokeWidth={1.4} />
          <g stroke="#888" strokeWidth={1.2}>{arms(87, 70)}</g>
        </g>
      );
    case 10:
      return (
        <g stroke={c} strokeWidth={1.8} fill="rgba(255,255,255,0.12)">
          {both((k) => <path key={k} d="M71,99 L94,99 Q94,108 83,108 Q71,108 71,99Z" />)}
          <path d="M94,100 Q100,97 106,100" fill="none" />
          {arms(99, 71)}
        </g>
      );
    default:
      return null;
  }
}

// ---------------------------------------------------------------- clothing
const BODY = 'M30,200 C34,166 60,154 82,150 L118,150 C140,154 166,166 170,200Z';

function Patterns({ uid, need }: { uid: string; need: Set<string> }) {
  return (
    <defs>
      {need.has('plaid') && (
        <pattern id={`${uid}plaid`} width="10" height="10" patternUnits="userSpaceOnUse">
          <rect width="10" height="10" fill="#DCE7F5" />
          <rect width="10" height="2.2" fill="#6E8FC7" opacity={0.7} />
          <rect width="2.2" height="10" fill="#6E8FC7" opacity={0.7} />
          <rect y="5" width="10" height="0.8" fill="#fff" opacity={0.8} />
        </pattern>
      )}
      {need.has('flannel') && (
        <pattern id={`${uid}flannel`} width="16" height="16" patternUnits="userSpaceOnUse">
          <rect width="16" height="16" fill="#B3262B" />
          <rect width="8" height="16" fill="#151515" opacity={0.5} />
          <rect width="16" height="8" fill="#151515" opacity={0.5} />
        </pattern>
      )}
      {need.has('farm') && (
        <pattern id={`${uid}farm`} width="12" height="12" patternUnits="userSpaceOnUse">
          <rect width="12" height="12" fill="#E9E2C9" />
          <rect width="12" height="3" fill="#5E7D4A" opacity={0.75} />
          <rect width="3" height="12" fill="#5E7D4A" opacity={0.75} />
        </pattern>
      )}
      {need.has('camo') && (
        <pattern id={`${uid}camo`} width="40" height="40" patternUnits="userSpaceOnUse">
          <rect width="40" height="40" fill="#7C8550" />
          <ellipse cx="8" cy="10" rx="10" ry="6" fill="#4B5530" />
          <ellipse cx="30" cy="28" rx="11" ry="7" fill="#8C7A4E" />
          <ellipse cx="26" cy="6" rx="6" ry="4" fill="#3A3626" />
          <ellipse cx="8" cy="32" rx="7" ry="5" fill="#3A3626" />
        </pattern>
      )}
      {need.has('chq') && (
        <pattern id={`${uid}chq`} width="8" height="8" patternUnits="userSpaceOnUse">
          <rect width="8" height="8" fill="#fff" />
          <rect width="4" height="4" fill="#1C2A4A" />
          <rect x="4" y="4" width="4" height="4" fill="#1C2A4A" />
        </pattern>
      )}
    </defs>
  );
}

const COLLAR = (fill: string, stroke: string) => <g fill={fill} stroke={stroke} strokeWidth={1}>{both((k) => <path key={k} d="M82,150 L92,167 L100,157 L90,148Z" />)}</g>;
const BUTTONS = (x = 100, c = '#B9C2CC') => [168, 180, 192].map((y) => <circle key={y} cx={x} cy={y} r={1.6} fill={c} />);
const LAPELS = (fill: string) => <path d="M84,150 L100,182 L80,200 L70,160Z M116,150 L100,182 L120,200 L130,160Z" fill={fill} />;

function Clothing({ v, party, skin, uid }: { v: number; party: string; skin: string; uid: string }) {
  const neck = shade(skin, -18);
  const tie = <path d="M96,156 L104,156 L106,190 L100,198 L94,190Z" fill={party} />;
  switch (v) {
    case 0:
      return (
        <g>
          <path d={BODY} fill="#27324A" />
          <path d="M84,150 L100,182 L116,150Z" fill="#fff" />
          {tie}
          {LAPELS('#1E2739')}
        </g>
      );
    case 1:
      return (
        <g>
          <path d={BODY} fill="#3D4A5C" />
          <path d="M84,150 L100,176 L116,150Z" fill="#DCE6F2" />
          <path d="M88,150 L100,170 L112,150" fill="none" stroke="#9FB2C8" strokeWidth={2} />
        </g>
      );
    case 2:
      return (
        <g>
          <path d={BODY} fill={shade(party, -30)} />
          <path d="M84,150 Q100,172 116,150Z" fill="#F4F0EA" />
          <path d="M84,150 L98,180 L78,200 L70,160Z M116,150 L102,180 L122,200 L130,160Z" fill={shade(party, -55)} />
        </g>
      );
    case 3:
      return (
        <g>
          <path d={BODY} fill="#2F5C8F" />
          <path d="M60,160 L84,150 L92,200 L52,200Z M140,160 L116,150 L108,200 L148,200Z" fill="#D9F01E" />
          <path d="M58,182 L90,182 M110,182 L142,182" stroke="#C9CDD2" strokeWidth={5} />
          <path d="M88,150 Q100,160 112,150" fill="none" stroke="#1E3F63" strokeWidth={3} />
        </g>
      );
    case 4:
      return (
        <g>
          <path d={BODY} fill="#8C7A64" />
          <path d="M86,150 L100,200 L114,150Z" fill="#EDE6DA" />
          <path d="M98,166 L98,200" stroke="#6E5E4B" strokeWidth={1} />
          {BUTTONS(94, '#4E4234')}
        </g>
      );
    case 5:
      return (
        <g>
          <path d={BODY} fill={party} />
          <path d="M88,150 L100,166 L112,150Z" fill={shade(party, -40)} />
          <path d="M100,166 L100,182" stroke={shade(party, -40)} strokeWidth={2} />
        </g>
      );
    case 6:
      return (
        <g>
          <path d={BODY} fill="#5B4A3E" />
          <path d="M76,150 Q100,170 124,150 L128,164 Q100,186 72,164Z" fill={party} />
          <path d="M108,170 L116,200 L104,200Z" fill={shade(party, -25)} />
        </g>
      );
    case 7:
      return (
        <g>
          <path d={BODY} fill="#F4F6F8" />
          <path d="M90,150 L100,168 L110,150Z" fill={neck} />
          {COLLAR('#fff', '#C9D1DA')}
          <path d="M100,168 L100,200" stroke="#D5DCE4" strokeWidth={1.2} />
          {BUTTONS()}
        </g>
      );
    case 8:
      return (
        <g>
          <path d={BODY} fill="#F4F6F8" />
          {tie}
          {COLLAR('#fff', '#C9D1DA')}
          <path d="M96,152 L104,152 L103,158 L97,158Z" fill={shade(party, -25)} />
        </g>
      );
    case 9:
      return (
        <g>
          <path d={BODY} fill={`url(#${uid}plaid)`} />
          <path d="M90,150 L100,166 L110,150Z" fill={neck} />
          {COLLAR(`url(#${uid}plaid)`, '#5C7AAE')}
          <path d="M100,166 L100,200" stroke="#5C7AAE" strokeWidth={1} />
          {BUTTONS(100, '#fff')}
        </g>
      );
    case 10:
      return (
        <g>
          <path d={BODY} fill={`url(#${uid}flannel)`} />
          <path d="M86,150 L100,200 L114,150Z" fill="#D8D8D8" />
          <path d="M88,150 Q100,158 112,150" fill="none" stroke="#BDBDBD" strokeWidth={3} />
          {COLLAR(`url(#${uid}flannel)`, '#3A0E10')}
        </g>
      );
    case 11:
    case 12: {
      const col = v === 11 ? '#3E8E7E' : '#2D4E7E';
      return (
        <g>
          <path d={BODY} fill={col} />
          <path d="M86,150 L100,174 L114,150Z" fill={neck} />
          <path d="M86,150 L100,174 L114,150" fill="none" stroke={shade(col, -25)} strokeWidth={2.5} />
          <rect x="58" y="178" width="20" height="16" rx="2" fill={shade(col, -14)} />
          {v === 12 ? (
            <g>
              <path d="M70,178 L70,170" stroke="#E04848" strokeWidth={2} strokeLinecap="round" />
              <circle cx="128" cy="176" r="5" fill="#E9EEF2" stroke="#9AA5AF" strokeWidth={1.2} />
              <path d="M128,173 L128,176 L130,177" stroke="#333" strokeWidth={0.8} fill="none" />
            </g>
          ) : (
            <path d="M66,178 L66,171 M72,178 L72,172" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />
          )}
        </g>
      );
    }
    case 13:
      return (
        <g>
          <path d={BODY} fill="#A9C4E0" />
          <path d="M90,150 L100,166 L110,150Z" fill={neck} />
          {COLLAR('#B8D0E8', '#7F9CBD')}
          <path d="M44,176 L74,160 L78,168 L48,184Z M156,176 L126,160 L122,168 L152,184Z" fill="#1C2A4A" />
          <path d="M60,170 L66,167 M140,170 L134,167" stroke="#fff" strokeWidth={1.6} />
          <path d="M62,178 L72,178 L72,188 Q67,193 62,188Z" fill="#D9B44A" stroke="#9C7C24" strokeWidth={0.8} />
          <rect x="126" y="180" width="18" height="5" rx="1" fill="#1C2A4A" />
          <path d="M100,166 L100,200" stroke="#7F9CBD" strokeWidth={1} />
          {BUTTONS(100, '#E8EEF5')}
        </g>
      );
    case 14:
      return (
        <g>
          <path d={BODY} fill="#FF7A1A" />
          <path d="M37,180 L163,180 L170,200 L30,200Z" fill="#1F2D4A" />
          <path d="M38,176 L162,176" stroke="#D7DCE0" strokeWidth={4} />
          <path d="M90,150 L100,164 L110,150Z" fill={neck} />
          {COLLAR('#1F2D4A', '#141E33')}
          <path d="M100,164 L100,200" stroke="#B85510" strokeWidth={1} />
        </g>
      );
    case 15:
      return (
        <g>
          <path d={BODY} fill="#D9B21C" />
          <path d="M80,150 L84,138 L116,138 L120,150Z" fill="#B8930F" />
          {[176, 192].map((y) => (
            <g key={y}>
              <path d={`M36,${y} L164,${y}`} stroke="#E9F23A" strokeWidth={7} />
              <path d={`M36,${y} L164,${y}`} stroke="#C9CED3" strokeWidth={3} />
            </g>
          ))}
          <path d="M100,150 L100,200" stroke="#5A4A10" strokeWidth={2} />
        </g>
      );
    case 16:
      return (
        <g>
          <path d={BODY} fill={`url(#${uid}camo)`} />
          <path d="M90,150 L100,166 L110,150Z" fill={neck} />
          {COLLAR(`url(#${uid}camo)`, '#3A3626')}
          <rect x="120" y="172" width="22" height="6" rx="1" fill="#4B5530" />
          <rect x="60" y="172" width="20" height="6" rx="1" fill="#4B5530" />
        </g>
      );
    case 17:
      return (
        <g>
          <path d={BODY} fill="#FAFAFA" stroke="#DADADA" strokeWidth={1} />
          <path d="M84,150 Q100,156 116,150 L116,142 Q100,148 84,142Z" fill="#F0F0F0" stroke="#D0D0D0" strokeWidth={1} />
          <path d="M116,154 L84,200" stroke="#DADADA" strokeWidth={1.2} />
          {[166, 180, 194].map((y) => (
            <g key={y} fill="#BFBFBF">
              <circle cx="90" cy={y} r="2" />
              <circle cx="112" cy={y} r="2" />
            </g>
          ))}
        </g>
      );
    case 18:
      return (
        <g>
          <path d={BODY} fill="#F7F7F7" stroke="#D5D5D5" strokeWidth={1} />
          <path d="M84,150 L100,186 L116,150Z" fill="#CFE0F4" />
          <path d="M97,156 L103,156 L104,184 L100,188 L96,184Z" fill={shade(party, -10)} />
          <path d="M84,150 L98,186 L82,200 L72,160Z M116,150 L102,186 L118,200 L128,160Z" fill="#ECECEC" stroke="#CCCCCC" strokeWidth={1} />
          <rect x="128" y="180" width="18" height="14" rx="1" fill="none" stroke="#CCCCCC" />
          <path d="M132,180 L132,172" stroke="#2F6FD0" strokeWidth={2} strokeLinecap="round" />
        </g>
      );
    case 19:
      return (
        <g>
          <path d={BODY} fill="#ECECEC" />
          <path d="M86,150 Q100,164 114,150" fill={neck} stroke="#CFCFCF" strokeWidth={4} />
        </g>
      );
    case 20:
      return (
        <g>
          <path d={BODY} fill="#5E6C7C" />
          <path d="M72,152 Q100,136 128,152 Q100,174 72,152Z" fill="#4A5664" />
          <path d="M94,162 L93,186 M106,162 L107,186" stroke="#E8E8E8" strokeWidth={1.6} strokeLinecap="round" />
          <path d="M66,186 L134,186 L136,200 L64,200Z" fill="#53606F" />
        </g>
      );
    case 21:
      return (
        <g>
          <path d={BODY} fill="#222" />
          <rect x="84" y="134" width="32" height="22" rx="7" fill="#2E2E2E" />
          {[90, 96, 102, 108].map((x) => (
            <path key={x} d={`M${x},137 L${x},153`} stroke="#3A3A3A" strokeWidth={1} />
          ))}
        </g>
      );
    case 22:
      return (
        <g>
          <path d={BODY} fill="#3A3F55" />
          <path d="M84,150 Q100,174 116,150Z" fill="#F2E6DA" />
          <path d="M84,150 L97,184 L80,200 L70,160Z M116,150 L103,184 L120,200 L130,160Z" fill="#2E3245" />
          <circle cx="100" cy="190" r="2" fill="#C9A94A" />
        </g>
      );
    case 23:
      return (
        <g>
          <path d={BODY} fill={party} />
          <path d="M86,150 L104,184 L114,150Z" fill={neck} />
          <path d="M114,150 L90,200 M86,150 L104,184" stroke={shade(party, -40)} strokeWidth={1.6} fill="none" />
        </g>
      );
    case 24:
      return (
        <g>
          <path d={BODY} fill="#2E2E38" />
          <path d="M86,150 L100,182 L114,150Z" fill="#fff" />
          {tie}
          <path d="M84,160 L100,196 L116,160 L118,200 L82,200Z" fill="#40404E" />
          {[176, 186].map((y) => (
            <circle key={y} cx="100" cy={y + 12} r="1.4" fill="#C9C9C9" />
          ))}
          {LAPELS('#23232C')}
        </g>
      );
    case 25:
      return (
        <g>
          <path d={BODY} fill="#2B3448" />
          <path d="M84,150 L100,182 L116,150Z" fill="#fff" />
          <path d="M92,150 L100,163 L108,150Z" fill={neck} />
          {LAPELS('#202839')}
        </g>
      );
    case 26:
      return (
        <g>
          <path d={BODY} fill={`url(#${uid}farm)`} />
          <path d="M90,150 L100,166 L110,150Z" fill={neck} />
          {COLLAR(`url(#${uid}farm)`, '#45603A')}
          <path d="M30,200 C34,166 60,154 82,150 L90,152 L94,200Z M170,200 C166,166 140,154 118,150 L110,152 L106,200Z" fill="#6B4A2B" />
          <path d="M90,152 L94,200 M110,152 L106,200" stroke="#4E361F" strokeWidth={1.4} />
        </g>
      );
    case 27:
      return (
        <g>
          <path d={BODY} fill="#24324F" />
          <path d="M92,150 L100,162 L108,150Z" fill={neck} />
          {COLLAR('#2C3B5C', '#18223A')}
          <path d="M100,162 L100,178" stroke="#18223A" strokeWidth={1.4} />
          {[166, 174].map((y) => (
            <circle key={y} cx="100" cy={y} r="1.3" fill="#C9D1DA" />
          ))}
        </g>
      );
    case 28: {
      // pant suit: a tailored jacket in a strong colour over a silk shell, wide notched lapels, one button
      const j = shade(party, -20);
      return (
        <g>
          <path d={BODY} fill={j} />
          <path d="M86,150 Q100,170 114,150Z" fill="#F6EFE6" />
          <path d="M86,150 L98,186 L76,200 L68,162 L80,156Z M114,150 L102,186 L124,200 L132,162 L120,156Z" fill={shade(j, -22)} />
          <circle cx="100" cy="192" r="2.2" fill={shade(j, -45)} />
        </g>
      );
    }
    case 29:
      // dress suit: collarless boucle jacket with braided trim over a dress
      return (
        <g>
          <path d={BODY} fill="#2A2F45" />
          <path d="M84,150 Q100,166 116,150 L114,200 L86,200Z" fill={shade(party, -10)} />
          <path d="M84,150 C86,170 88,186 86,200 M116,150 C114,170 112,186 114,200" fill="none" stroke="#E8DCC0" strokeWidth={2.2} />
          <path d="M84,150 Q100,166 116,150" fill="none" stroke="#E8DCC0" strokeWidth={1.4} />
          {[172, 186].map((y) => <circle key={y} cx="86" cy={y} r="1.6" fill="#D8B860" />)}
        </g>
      );
    case 30:
      // turtleneck under a blazer
      return (
        <g>
          <path d={BODY} fill="#3B3F4A" />
          <path d="M84,152 Q100,160 116,152 L114,200 L86,200Z" fill="#1F2026" />
          <rect x="85" y="136" width="30" height="20" rx="8" fill="#22232A" />
          <path d="M88,141 H112 M88,146 H112" stroke="#34353D" strokeWidth={1} />
          <path d="M86,154 L96,186 L80,200 L70,162Z M114,154 L104,186 L120,200 L130,162Z" fill="#30333D" />
        </g>
      );
    case 31:
      // pussy-bow blouse under a jacket
      return (
        <g>
          <path d={BODY} fill="#4B4F63" />
          <path d="M84,150 L100,186 L116,150Z" fill="#F2EEE8" />
          <path d="M100,160 C92,154 86,160 92,166 C96,166 98,163 100,160 C102,163 104,166 108,166 C114,160 108,154 100,160Z M98,162 L94,182 M102,162 L106,180" fill="#F2EEE8" stroke="#CFC6BA" strokeWidth={1.2} />
          <path d="M84,150 L97,186 L80,200 L70,160Z M116,150 L103,186 L120,200 L130,160Z" fill="#3D4153" />
        </g>
      );
    case 32:
      // suit with a pocket square in the party colour
      return (
        <g>
          <path d={BODY} fill="#1F2A44" />
          <path d="M84,150 L100,182 L116,150Z" fill="#EEF2F7" />
          <path d="M96,156 L104,156 L106,190 L100,198 L94,190Z" fill="#7A2434" />
          {LAPELS('#18213A')}
          <path d="M124,178 L136,176 L136,180 L124,182Z" fill="#E9EEF4" />
          <path d="M126,177 L129,172 L131,176.5 L134,173 L135,176Z" fill={party} />
        </g>
      );
    case 33:
      // shell top and an open jacket
      return (
        <g>
          <path d={BODY} fill="#E7E0D5" />
          <path d="M84,152 Q100,160 116,152 L112,200 L88,200Z" fill={party} />
          <path d="M30,200 C34,166 60,154 82,150 L86,152 L92,200Z M170,200 C166,166 140,154 118,150 L114,152 L108,200Z" fill="#D9D0C2" />
          <path d="M86,152 L92,200 M114,152 L108,200" stroke="#BDB2A2" strokeWidth={1.4} />
        </g>
      );
    default:
      return <path d={BODY} fill="#27324A" />;
  }
}

// ---------------------------------------------------------------- age
/** Lines that come with age: crow's feet and smile lines first, then the brow and under the eyes, then the jowls and neck. */
function Wrinkles({ v, skin, m }: { v: number; skin: string; m: HeadM }) {
  if (!v) return null;
  const c = shade(skin, -62);
  const o = 0.32 + v * 0.12;
  return (
    <g fill="none" stroke={c} strokeWidth={1.15} strokeLinecap="round" opacity={o}>
      {both((k) => (
        <g key={k}>
          <path d="M68,88 L63,86 M68,92 L63,93" />
          <path d="M91,112 Q86,119 88,128" />
          {v >= 2 && <path d="M76,98 Q82,101 88,98" />}
          {v >= 3 && <path d="M86,134 Q84,140 80,142 M70,121 Q72,128 76,131" />}
        </g>
      ))}
      {v >= 2 && <path d={`M84,${Math.max(m.top + 20, 60)} Q100,${Math.max(m.top + 17, 57)} 116,${Math.max(m.top + 20, 60)}`} />}
      {v >= 2 && <path d={`M88,${Math.max(m.top + 26, 66)} Q100,${Math.max(m.top + 23, 63)} 112,${Math.max(m.top + 26, 66)}`} />}
      {v >= 3 && <path d="M96,80 L97,85 M104,80 L103,85" />}
    </g>
  );
}

/** Hair greys with age: blend the natural colour towards silver and then white. */
export function greyed(c: string, grey: number) {
  if (!grey) return c;
  const t = [0, 0.22, 0.45, 0.72, 0.92][grey] ?? 0;
  const n = parseInt(c.slice(1), 16);
  const target = grey >= 4 ? [238, 236, 232] : [196, 196, 196];
  const mix = (v: number, i: number) => Math.round(v + (target[i] - v) * t);
  const r = mix((n >> 16) & 255, 0), g = mix((n >> 8) & 255, 1), b = mix(n & 255, 2);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** The background: always a shade of the party colour. */
function Backdrop({ party, uid }: { v?: number; party: string; uid: string }) {
  // every portrait sits on the same soft gradient of its party's colour
  const p = party.startsWith('#') && party.length === 7 ? party : '#888888';
  return (
    <>
      <defs>
        <linearGradient id={`${uid}bg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={tint(p, 0.82)} />
          <stop offset="1" stopColor={tint(p, 0.38)} />
        </linearGradient>
      </defs>
      <rect width="200" height="200" fill={`url(#${uid}bg)`} />
    </>
  );
}

// ---------------------------------------------------------------- hats and accessories
function Hat({ v, m, party, uid }: { v: number; m: HeadM; party: string; uid: string }) {
  const L = 100 - m.w;
  const R = 100 + m.w;
  const T = m.top;
  switch (v) {
    case 1:
    case 11: {
      const col = v === 1 ? '#8E6640' : '#8A7B55';
      return (
        <g>
          {v === 11 ? (
            <path d={`M${L - 30},${T + 16} Q100,${T + 28} ${R + 30},${T + 14} L${R + 4},${T + 14} L${L - 4},${T + 16}Z M${L - 26},${T + 14} Q${L - 20},${T - 20} ${L - 2},${T - 6}Z`} fill={shade(col, -14)} />
          ) : (
            <ellipse cx="100" cy={T + 14} rx={m.w + 30} ry="12" fill={shade(col, -22)} />
          )}
          <path d={`M${L + 4},${T + 14} C${L + 4},${T - 24} ${R - 4},${T - 24} ${R - 4},${T + 14}Z`} fill={col} />
          <path d={`M${L + 4},${T + 7} L${R - 4},${T + 7} L${R - 4},${T + 14} L${L + 4},${T + 14}Z`} fill={v === 1 ? '#4E3622' : '#3B3626'} />
          {v === 11 && <path d={`M${L - 14},${T - 4} l4,-6 l4,6 l-4,3Z`} fill="#C9A94A" />}
        </g>
      );
    }
    case 2:
      return (
        <g>
          <path d={`M${L - 2},${T + 16} C${L - 2},${T - 28} ${R + 2},${T - 28} ${R + 2},${T + 16}Z`} fill="#F2C230" />
          <rect x={L - 10} y={T + 12} width={2 * m.w + 20} height="8" rx="4" fill="#E0AE1A" />
          <rect x="96" y={T - 22} width="8" height={36} rx="3" fill="#E0AE1A" />
        </g>
      );
    case 3:
      return (
        <g>
          <path d={`M${L - 2},${T + 22} C${L - 2},${T - 24} ${R + 2},${T - 24} ${R + 2},${T + 22}Z`} fill={party} />
          <path d={`M${L + 2},${T + 21} Q100,${T + 40} ${R - 2},${T + 21} Q100,${T + 27} ${L + 2},${T + 21}Z`} fill={shade(party, -40)} />
          <circle cx="100" cy={T - 11} r="3" fill={shade(party, -40)} />
          <path d={`M100,${T - 8} L100,${T + 22}`} stroke={shade(party, -25)} strokeWidth={1} />
        </g>
      );
    case 4:
      return (
        <g>
          <path d={`M${L - 4},${T + 10} C${L - 8},${T - 24} ${R + 8},${T - 24} ${R + 4},${T + 10}Z`} fill="#1C2A4A" />
          <rect x={L - 3} y={T + 6} width={2 * m.w + 6} height="10" fill={`url(#${uid}chq)`} />
          <path d={`M${L + 4},${T + 16} Q100,${T + 30} ${R - 4},${T + 16}Z`} fill="#0E0E12" />
          <path d={`M95,${T - 6} L105,${T - 6} L105,${T + 2} Q100,${T + 6} 95,${T + 2}Z`} fill="#D9B44A" />
        </g>
      );
    case 5:
      return (
        <g>
          <path d={`M${L - 3},${T + 30} C${L - 6},${T - 18} ${R + 6},${T - 18} ${R + 3},${T + 30} Q100,${T + 20} ${L - 3},${T + 30}Z`} fill="#5BA4C9" />
          {[0, 1, 2, 3, 4].map((i) => (
            <circle key={i} cx={L + 12 + i * (m.w * 0.38)} cy={T + 6 + (i % 2) * 6} r="2" fill="#fff" opacity={0.6} />
          ))}
        </g>
      );
    case 6:
      return (
        <g>
          <path d={`M${L - 2},${T + 26} C${L - 4},${T - 26} ${R + 4},${T - 26} ${R + 2},${T + 26}Z`} fill={shade(party, -20)} />
          <rect x={L - 4} y={T + 12} width={2 * m.w + 8} height="16" rx="6" fill={shade(party, -45)} />
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M${L + 4 + i * ((2 * m.w - 8) / 8)},${T + 14} l0,12`} stroke={shade(party, -60)} strokeWidth={1} />
          ))}
          <circle cx="100" cy={T - 16} r="9" fill="#F2F2F2" />
        </g>
      );
    case 7:
      return (
        <g>
          <path d={`M${L - 14},${T + 28} L${L + 2},${T + 10} L${R - 2},${T + 10} L${R + 14},${T + 28} Q100,${T + 36} ${L - 14},${T + 28}Z`} fill="#A39470" />
          <path d={`M${L + 2},${T + 14} C${L + 4},${T - 18} ${R - 4},${T - 18} ${R - 2},${T + 14}Z`} fill="#B8A882" />
          <path d={`M${L + 2},${T + 10} L${R - 2},${T + 10}`} stroke="#7E7152" strokeWidth={3} />
        </g>
      );
    case 8:
      return (
        <g>
          <path d={`M${L - 2},${T + 20} C${L - 4},${T - 14} ${R + 8},${T - 18} ${R + 6},${T + 14}Z`} fill="#6B6A63" />
          <path d={`M${L + 6},${T + 20} Q100,${T + 31} ${R + 2},${T + 15} Q100,${T + 22} ${L + 6},${T + 20}Z`} fill="#4F4E48" />
          <path d={`M${L + 10},${T + 4} Q100,${T - 8} ${R},${T + 2}`} stroke="#55544E" strokeWidth={1} fill="none" />
        </g>
      );
    case 10:
      return (
        <g>
          <path d={`M${L - 5},${T + 30} C${L - 9},${T - 4} ${L + 18},${T - 30} 100,${T - 30} C${R - 18},${T - 30} ${R + 9},${T - 4} ${R + 5},${T + 30} Q100,${T + 16} ${L - 5},${T + 30}Z`} fill={shade(party, -10)} />
          <path d={`M${L - 2},${T + 22} Q${L + 30},${T - 6} 100,${T - 26} M${R + 2},${T + 22} Q${R - 30},${T - 6} 100,${T - 26} M${L + 4},${T + 10} Q${L + 30},${T - 10} 100,${T - 14}`} stroke={shade(party, -45)} strokeWidth={1.6} fill="none" />
        </g>
      );
    default:
      return null;
  }
}

function HijabBack({ m, col }: { m: HeadM; col: string }) {
  const L = 100 - m.w;
  const R = 100 + m.w;
  const T = m.top;
  return <path d={`M${L - 12},86 C${L - 14},${T - 16} ${R + 14},${T - 16} ${R + 12},86 L${R + 26},170 Q100,196 ${L - 26},170Z`} fill={col} />;
}
function HijabFront({ m, col }: { m: HeadM; col: string }) {
  const L = 100 - m.w;
  const R = 100 + m.w;
  const T = m.top;
  const face = `M100,${T + 14} C${R - 4},${T + 14} ${R - 2},96 ${R - 4},116 C${R - 8},140 112,${m.bottom + 2} 100,${m.bottom + 2} C88,${m.bottom + 2} ${L + 8},140 ${L + 4},116 C${L + 2},96 ${L + 4},${T + 14} 100,${T + 14}Z`;
  const outer = `M${L - 12},86 C${L - 14},${T - 16} ${R + 14},${T - 16} ${R + 12},86 L${R + 14},150 Q100,172 ${L - 14},150Z`;
  return <path d={`${outer} ${face}`} fill={col} fillRule="evenodd" stroke={shade(col, -25)} strokeWidth={1} />;
}

function Accessory({ v, party, m }: { v: number; party: string; m: HeadM }) {
  const L = 100 - m.w;
  const R = 100 + m.w;
  switch (v) {
    case 2:
      return (
        <g fill="#E8C35A">
          <circle cx={L} cy="108" r="3.5" />
          <circle cx={R} cy="108" r="3.5" />
        </g>
      );
    case 3:
      return (
        <g>
          <circle cx="132" cy="172" r="8" fill={party} stroke="#fff" strokeWidth={2} />
          <path d="M128,178 L126,192 L132,186 L138,192 L136,178" fill={party} />
        </g>
      );
    case 5:
      return (
        <g>
          <path d="M86,150 L98,186 M114,150 L102,186" stroke={party} strokeWidth={3.5} />
          <rect x="90" y="184" width="20" height="15" rx="2" fill="#fff" stroke="#AAB" strokeWidth={1} />
          <rect x="93" y="187" width="6" height="7" fill="#CCD" />
        </g>
      );
    case 6:
      return (
        <g fill="#F7F3EA" stroke="#D9D1C0" strokeWidth={0.6}>
          {Array.from({ length: 11 }, (_, i) => {
            const t = (i / 10) * Math.PI;
            return <circle key={i} cx={100 - 17 * Math.cos(t)} cy={148 + 12 * Math.sin(t)} r="2.6" />;
          })}
        </g>
      );
    case 7:
      return (
        <g>
          <rect x="124" y="168" width="14" height="9" fill="#1F3A7A" />
          <path d="M124,168 L131,172.5 M131,168 L124,172.5" stroke="#fff" strokeWidth={1} />
          <path d="M127.5,168 L127.5,172.5 M124,170.2 L131,170.2" stroke="#D02030" strokeWidth={1} />
          <circle cx="134" cy="174" r="0.9" fill="#fff" />
        </g>
      );
    case 8:
      return (
        <g fill="none">
          <path d="M80,150 C70,178 90,192 100,194 C110,192 130,178 120,150" stroke="#3A3A3A" strokeWidth={2.6} />
          <circle cx="100" cy="196" r="5" fill="#C8CDD2" stroke="#7D858C" />
        </g>
      );
    case 9:
      return (
        <g fill="none" stroke="#D9B44A" strokeWidth={1.8}>
          <circle cx={L} cy="112" r="5.5" />
          <circle cx={R} cy="112" r="5.5" />
        </g>
      );
    case 10:
      return (
        <g>
          <path d={`M${L + 4},96 L${L + 12},102 M${R - 4},96 L${R - 12},102`} stroke="#E8F0F5" strokeWidth={1.6} />
          <path d={`M${L + 12},100 Q100,96 ${R - 12},100 L${R - 14},128 Q100,${m.bottom - 2} ${L + 14},128Z`} fill="#CFE6F2" stroke="#9DBBD0" strokeWidth={1} />
          {[108, 116, 124].map((y) => (
            <path key={y} d={`M${L + 16},${y} Q100,${y + 3} ${R - 16},${y}`} stroke="#A9C6DA" strokeWidth={1} fill="none" />
          ))}
        </g>
      );
    case 11:
      return (
        <g>
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cx={70 + 4 * Math.cos((a * Math.PI) / 180)} cy={172 + 4 * Math.sin((a * Math.PI) / 180)} rx="4" ry="4" fill="#C8202A" />
          ))}
          <circle cx="70" cy="172" r="2.4" fill="#151515" />
        </g>
      );
    default:
      return null;
  }
}

// ---------------------------------------------------------------- portrait
export function Avatar({ spec, party = '#888888', size = 120, rounded = 18, ring, bare }: { spec: AvatarSpec; party?: string; size?: number; rounded?: number | 'circle'; ring?: string; bare?: boolean }) {
  const skin = SKINS[spec.skin] ?? SKINS[2];
  const hair = greyed(HAIR_COLOURS[spec.hairColor] ?? HAIR_COLOURS[1], spec.grey ?? 0);
  const iris = EYE_COLOURS[spec.eyeColor ?? 0] ?? EYE_COLOURS[0];
  const m = HEADS[spec.head] ?? HEADS[0];
  const earR = [6, 8, 10][spec.ears] ?? 8;
  const uid = `a${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const radius = rounded === 'circle' ? 100 : (rounded / size) * 200;
  // older saves kept hats under accessories
  const hat = spec.hat || (spec.accessory === 1 ? 1 : spec.accessory === 4 ? 2 : 0);
  const covered = hat === 9 || hat === 10;
  const hijab = hat === 9 ? shade(party.startsWith('#') ? party : '#888888', -15) : '';
  const hatted = hat > 0 && !covered;
  const need = new Set<string>();
  if (spec.clothing === 9) need.add('plaid');
  if (spec.clothing === 10) need.add('flannel');
  if (spec.clothing === 26) need.add('farm');
  if (spec.clothing === 16) need.add('camo');
  if (hat === 4) need.add('chq');
  // the flat-vector look: every layer gets a dark ink outline (a dilated silhouette drawn underneath it)
  const ink = (w: number) => (
    <filter id={`${uid}k${w}`} x="-10" y="-70" width="220" height="290" filterUnits="userSpaceOnUse">
      <feMorphology in="SourceAlpha" operator="dilate" radius={w} result="d" />
      <feFlood floodColor="#231a17" />
      <feComposite in2="d" operator="in" result="o" />
      <feMerge>
        <feMergeNode in="o" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  );
  const K = `url(#${uid}k1.6)`;
  const k = `url(#${uid}k1.1)`;
  const outline = size >= 30;
  const skinShade = shade(skin, -30);
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Character portrait" style={{ display: 'block', flexShrink: 0 }}>
      <defs>
        <clipPath id={`${uid}c`}>
          <rect width="200" height="200" rx={radius} />
        </clipPath>
        <clipPath id={`${uid}h`}>
          <path d={m.d} />
        </clipPath>
        <clipPath id={`${uid}b`}>
          <path d={BODY} />
        </clipPath>
        {outline && ink(1.6)}
        {outline && ink(1.1)}
        <filter id={`${uid}sil`} x="-10" y="-70" width="220" height="290" filterUnits="userSpaceOnUse">
          <feFlood floodColor="#2a1810" floodOpacity="0.2" />
          <feComposite in2="SourceAlpha" operator="in" />
        </filter>
        <linearGradient id={`${uid}cl`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.62" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.24" />
        </linearGradient>
      </defs>
      {need.size > 0 && <Patterns uid={uid} need={need} />}
      <g clipPath={`url(#${uid}c)`}>
        {!bare && <Backdrop v={spec.bg} party={party} uid={uid} />}
        {!covered && (
          <g filter={outline ? K : undefined}>
            <HairBack style={spec.hair} c={hair} m={m} hatted={hatted} />
          </g>
        )}
        <g filter={outline ? K : undefined}>
          <rect x="86" y="124" width="28" height="34" rx="8" fill={shade(skin, -14)} />
          <Clothing v={spec.clothing} party={party.startsWith('#') ? party : '#888888'} skin={skin} uid={uid} />
        </g>
        {/* soft shading: the chin's shadow on the neck, and the side of the clothes away from the light */}
        <ellipse cx="100" cy={m.bottom + 2} rx="17" ry="9" fill={skinShade} opacity={0.55} />
        <path d={BODY} fill={`url(#${uid}cl)`} />
        {hijab && <HijabBack m={m} col={hijab} />}
        <g filter={outline ? K : undefined}>
          {!hijab && (
            <>
              <ellipse cx={100 - m.w} cy="94" rx={earR * 0.7} ry={earR} fill={skin} />
              <ellipse cx={100 + m.w} cy="94" rx={earR * 0.7} ry={earR} fill={skin} />
            </>
          )}
          <path d={m.d} fill={skin} />
        </g>
        {!hijab && (
          <>
            <path d={`M${100 - m.w - earR * 0.2},88 q-3,6 0,12`} fill="none" stroke={skinShade} strokeWidth={1.4} strokeLinecap="round" />
            <path d={`M${100 + m.w + earR * 0.2},88 q3,6 0,12`} fill="none" stroke={skinShade} strokeWidth={1.4} strokeLinecap="round" />
          </>
        )}
        <g clipPath={`url(#${uid}h)`}>
          {/* the face turned slightly from the light: a soft shadow down the right cheek and jaw */}
          <ellipse cx={100 + m.w + 16} cy="98" rx={m.w * 0.62} ry="74" fill={skinShade} opacity={0.32} />
          <ellipse cx="100" cy={m.bottom + 16} rx={m.w} ry="22" fill={skinShade} opacity={0.22} />
          {/* hair casts a shadow on the forehead */}
          {!covered && spec.hair !== 0 && (
            <g filter={`url(#${uid}sil)`} transform="translate(2 5)">
              <HairFront style={spec.hair} c={hair} m={m} uid={`${uid}s`} hatted={hatted && TALL.includes(spec.hair)} />
            </g>
          )}
        </g>
        <ellipse cx="78" cy="108" rx="8" ry="4" fill="#E0707A" opacity={0.2} />
        <ellipse cx="122" cy="108" rx="8" ry="4" fill="#E0707A" opacity={0.2} />
        <Wrinkles v={spec.wrinkles ?? 0} skin={skin} m={m} />
        <g filter={outline ? k : undefined}>
          <FacialHair v={spec.facialHair} c={hair} m={m} />
        </g>
        <Eyes v={spec.eyes} iris={iris} />
        <Brows v={spec.brows} c={spec.hair === 0 || covered ? shade(skin, -90) : hair === HAIR_COLOURS[spec.hairColor] ? hair : greyed(HAIR_COLOURS[spec.hairColor] ?? hair, Math.max(0, (spec.grey ?? 0) - 1))} />
        <Nose v={spec.nose} skin={skin} />
        <Mouth v={spec.mouth} />
        {!covered && (
          <g filter={outline ? K : undefined}>
            <HairFront style={spec.hair} c={hair} m={m} uid={uid} hatted={hatted && TALL.includes(spec.hair)} />
          </g>
        )}
        {hijab && <HijabFront m={m} col={hijab} />}
        <Glasses v={spec.glasses} m={m} />
        <Accessory v={spec.accessory} party={party} m={m} />
        <g filter={outline ? k : undefined}>
          <Hat v={hat} m={m} party={party} uid={uid} />
        </g>
      </g>
      {ring && <rect x="2" y="2" width="196" height="196" rx={radius} fill="none" stroke={ring} strokeWidth={6} />}
    </svg>
  );
}
