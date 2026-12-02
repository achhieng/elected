/**
 * Black-and-white clip-art symbols for the political screen: focuses, factions and the top bar.
 * Drawn on a 24-unit grid with a heavy stroke so they read like printed emblems.
 */
const G: Record<string, string> = {
  fist: 'M7 10V6.5a1.5 1.5 0 0 1 3 0V10M10 9.5V5.5a1.5 1.5 0 0 1 3 0V10M13 9.5V6a1.5 1.5 0 0 1 3 0v4M16 10V8a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7h-1a5 5 0 0 1-5-5v-3a2 2 0 0 1 2-2h3',
  columns: 'M3 9l9-5 9 5M5 9v9M9.5 9v9M14.5 9v9M19 9v9M3 21h18M3 18h18',
  hands: 'M3 13l4-4 4 3 3-3 4 1 3 3M3 13l5 5 2-1M21 13l-5 5-3-1-3-2M11 12l3 3',
  scale: 'M12 3v18M7 21h10M4 7h16M4 7l-2.5 6a3 3 0 0 0 5 0zM20 7l-2.5 6a3 3 0 0 0 5 0z',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  check: 'M4 12.5l5 5L20 6.5',
  leaf: 'M5 19C5 10 10 5 20 4c0 10-5 15-14 15zM5 19l8-8',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  cap: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2.5 9 2.5 12 0v-5M22 9v6',
  scissors: 'M6 6a2.5 2.5 0 1 0 0 .1M6 18a2.5 2.5 0 1 0 0 .1M8 7.5L20 18M8 16.5L20 6',
  tower: 'M5 21V5l7-2v18M12 8h7v13M3 21h18M8 8v1M8 12v1M8 16v1M15 12v1M15 16v1',
  key: 'M8 14a4 4 0 1 0 0 .1M11 12l9-9M17 6l3 3M14.5 8.5l2 2',
  house: 'M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-6h4v6',
  bank: 'M3 9l9-5 9 5zM5 10v8M9 10v8M15 10v8M19 10v8M3 21h18',
  megaphone: 'M3 10v4h3l9 5V5l-9 5zM18 9a4 4 0 0 1 0 6M6 14l1.5 6h2.5l-1-6',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  paper: 'M4 5h13v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM17 9h3v10a2 2 0 0 1-2 2M7 9h7M7 13h7M7 17h4',
  wheat: 'M12 21V9M12 9c-2-1-3-3-3-5 2 1 3 3 3 5zM12 9c2-1 3-3 3-5-2 1-3 3-3 5zM12 13c-2-1-3-3-3-5 2 1 3 3 3 5zM12 13c2-1 3-3 3-5-2 1-3 3-3 5zM12 17c-2-1-3-3-3-5 2 1 3 3 3 5zM12 17c2-1 3-3 3-5-2 1-3 3-3 5z',
  road: 'M8 3L4 21M16 3l4 18M12 4v2.5M12 10v3M12 17v3',
  shop: 'M3 9l2-5h14l2 5M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 13v8h14v-8M10 21v-5h4v5',
  pick: 'M4 8c4-4 12-4 16 0M12 6L5 21M8.5 13.5l2 1',
  cross: 'M10 3h4v5h5v4h-5v9h-4v-9H5V8h5z',
  chip: 'M7 7h10v10H7zM10 10h4v4h-4zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4',
  koru: 'M12 21c-5 0-9-4-9-9s4-9 9-9 8 3.5 8 8-3 7-7 7-6-2.5-6-5.5 2-4.5 4.5-4.5 3.5 1.5 3.5 3.5-1 2.5-2.5 2.5',
  coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v10M14.5 9c-.5-1-1.5-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1.2 0-2.2-.6-2.6-1.6',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.5 3-6 7-6s7 2.5 7 6M16 4a3.5 3.5 0 0 1 0 7M18 14c2.5.5 4 2.8 4 6',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  anchor: 'M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 7v14M7 11h10M4 14c0 4 3.5 7 8 7s8-3 8-7',
  debt: 'M4 20h16M6 16V9M10 16V6M14 16V11M18 16V13M3 4l18 6',
  up: 'M4 18l6-6 4 4 6-8M15 8h5v5',
  down: 'M4 6l6 6 4-4 6 8M15 16h5v-5',
  balance: 'M12 3v18M6 21h12M3 8h18M7 8l-3 7h6zM17 8l-3 7h6z',
  inbox: 'M3 13h5l2 3h4l2-3h5M3 13l3-8h12l3 8v6H3z',
  decision: 'M12 3v5M12 8L5 14M12 8l7 6M5 14v4M19 14v4M3 21h4M17 21h4',
  career: 'M4 8h16v12H4zM9 8V5h6v3M4 13h16',
  chart: 'M4 20V4M4 20h16M8 16l3-5 3 3 5-7',
  parliament: 'M3 20a9 9 0 0 1 18 0M6.5 20a5.5 5.5 0 0 1 11 0M10 20a2 2 0 0 1 4 0',
  party: 'M12 3l2.5 5 5.5.8-4 3.9 1 5.5L12 15.6 7 18.2l1-5.5-4-3.9 5.5-.8z',
  book: 'M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z',
  archive: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
  menu: 'M4 6h16M4 12h16M4 18h16',
  vote: 'M4 12l3 3 6-7M14 4h6v16H4v-4',
  cross2: 'M12 3v18M7 8h10',
  econ: 'M4 20h16M6 16l4-5 3 3 5-7M15 7h3v3',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01',
  phone: 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',
  police: 'M6 7.5L12 4l6 3.5-1 1.5H7zM8.5 9v1.5a3.5 3.5 0 0 0 7 0V9M5 21c0-3.6 3.1-6 7-6s7 2.4 7 6M12 15l-1.5 3 1.5 1.5 1.5-1.5z',
  hospital: 'M4 21V8l8-4 8 4v13M2.5 21h19M10 21v-4h4v4M10.5 9.5h3M12 8v3M7 13h2M15 13h2',
  family: 'M7 7.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 7.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM4 15v-3.5a3 3 0 0 1 6 0V15M14 15v-3.5a3 3 0 0 1 6 0V15M10 13.5a1.5 1.5 0 1 0 4 0 1.5 1.5 0 1 0-4 0M9 21v-1.5a3 3 0 0 1 6 0V21M5 21v-6M19 21v-6',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9S9.5 5.5 12 3z',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2',
  lvl0: 'M3 5l6 7 4-3 8 10M21 13v6h-6',
  lvl1: 'M3 7l7 7 4-3 7 6M21 12v5h-5',
  lvl2: 'M3 12h4l2-2 3 3 2-2 3 2h4',
  lvl3: 'M3 16l6-4 4 2 8-6M16 8h5v5',
  lvl4: 'M3 18l6-7 4 3 8-9M15 5h6v6',
  lvl5: 'M3 20l5-7 4 3 9-12M15 4h6v6M7 7l1-3 1 3M11 5l1-3 1 3',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
  margin: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8 12h8',
  swing: 'M4 12h12M12 8l4 4-4 4M20 5v14',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  age: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  tree: 'M12 3v4M6 10V7h12v3M6 10v3M18 10v3M3 13h6v5H3zM15 13h6v5h-6zM12 7v11M9.5 18h5',
  pin: 'M12 21s-6.5-6.2-6.5-11.5a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  back: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6L6 18',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  gavel: 'M14 4l6 6M11 7l6 6M12.5 5.5l-4 4 6 6 4-4M9 13l-6 6',
  robot: 'M6 8h12v10H6zM12 4v4M10 4h4M9.5 12.5h.01M14.5 12.5h.01M9.5 15.5h5M3.5 11v4M20.5 11v4M8 18v3M16 18v3',
  rocket: 'M12 2.5c3 2.2 4.5 6 4 10.5l-4 3.5-4-3.5c-.5-4.5 1-8.3 4-10.5zM12 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM8 13l-3 3.5 1 2 3-1.2M16 13l3 3.5-1 2-3-1.2M10.5 18.5L12 21.5l1.5-3',
  plane: 'M21 12.5c0-.8-.7-1.5-1.5-1.5H14L9.5 3H7.5l2.5 8H5L3.5 9H2l1 3.5L2 16h1.5L5 14h5l-2.5 8h2L14 14h5.5c.8 0 1.5-.7 1.5-1.5z',
  alien: 'M12 3c-4.5 0-7.5 3-7.5 7.2C4.5 15 8.5 21 12 21s7.5-6 7.5-10.8C19.5 6 16.5 3 12 3zM7.5 11c1.2 2 2.8 2.6 3.5 2.4M16.5 11c-1.2 2-2.8 2.6-3.5 2.4M10.5 17h3',
  crypto: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM10 6.5v11M13 6.5v2M13 15.5v2M8.5 8.5h5a2 2 0 0 1 0 4h-5M8.5 12.5h5.5a2 2 0 0 1 0 4H8.5',
  apple: 'M12 7.5c-3-2-7.5-.5-7.5 4.5s3 9 5.3 9c1 0 1.5-.5 2.2-.5s1.2.5 2.2.5c2.3 0 5.3-4 5.3-9s-4.5-6.5-7.5-4.5zM12 7.5c0-2.2 1.2-4 3.5-4.5',
  factory: 'M3 21V11l5 3v-3l5 3v-3l4 2.5V4h3.5v17zM6.5 17.5h2M11 17.5h2M15.5 17.5h2M3 21h18',
  recycle: 'M9.5 4.5L12 3l2.5 1.5 2.3 4M18.5 10.5l2 3.5-1.2 2.5h-4.6M15 19.5H9.5L7 18l-2.3-4M5.5 10.5L7 8M16.8 8.5l-3 .3M14.7 16.5l1.6 2.7M7 15.5l-2.3-1.5',
  water: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11zM9 14.5a3 3 0 0 0 3 3',
  bus: 'M5 4h14v13H5zM5 11h14M8 17v3M16 17v3M8 14h.01M16 14h.01M8 7.5h8',
  bike: 'M6 17.5a3.2 3.2 0 1 0 0-.1M18 17.5a3.2 3.2 0 1 0 0-.1M6 17.5l3.8-7h5.7L18 17.5M9.8 10.5L12 17.5M8.5 7.5h3M14 7.5h2l-.5 3',
  camera: 'M4 8h4l1.5-2h5L16 8h4v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM17.5 10.5h.01',
  drone: 'M9 11h6v3H9zM12 14v2M4 7.5h5M15 7.5h5M6.5 7.5v2.5L9 11.5M17.5 7.5v2.5L15 11.5M10 18l2-2 2 2',
  idcard: 'M3 6h18v12H3zM8 9.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM5.3 15.5c.6-1.5 4.8-1.5 5.4 0M13 10h5M13 13h5M13 16h3',
  tv: 'M3 7h18v12H3zM8 3l4 4 4-4M7 22h10',
  church: 'M12 2v4M10 4h4M7.5 21V11l4.5-4 4.5 4v10M3.5 21v-6l4-2M20.5 21v-6l-4-2M10.5 21v-4a1.5 1.5 0 0 1 3 0v4M2.5 21h19',
  wifi: 'M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 16a5 5 0 0 1 6.4 0M12 19.5h.01',
};

export function Glyph({ name, size = 20, stroke = 1.9, title }: { name: string; size?: number; stroke?: number; title?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title && <title>{title}</title>}
      <path d={G[name] ?? G.star} />
    </svg>
  );
}

/** A focus or faction emblem: the glyph in a black roundel, like a badge. */
export function Emblem({ name, size = 44, on = true, title }: { name: string; size?: number; on?: boolean; title?: string }) {
  return (
    <span className={`emblem ${on ? 'on' : ''}`} style={{ width: size, height: size }} title={title}>
      <Glyph name={name} size={size * 0.56} stroke={on ? 2 : 1.7} />
    </span>
  );
}

/** The data still names policy areas with emoji; on screen they become black-and-white symbols. */
const EMOJI_GLYPH: [string, string][] = [
  ['🌏', 'globe'], ['🩺', 'hospital'], ['🛡', 'shield'], ['🛒', 'shop'], ['🛂', 'lock'], ['🗳', 'vote'], ['🏛', 'columns'], ['🏗', 'road'], ['🧸', 'family'],
  ['🤝', 'hands'], ['🛠', 'gavel'], ['🚔', 'police'], ['🔍', 'target'], ['📉', 'down'], ['👨', 'family'], ['🏪', 'shop'], ['🏦', 'bank'], ['🏥', 'hospital'],
  ['🎓', 'cap'], ['🌾', 'wheat'], ['⚖', 'scale'], ['🪙', 'coin'], ['🪃', 'koru'], ['🧾', 'paper'], ['🧮', 'balance'], ['🧠', 'cap'], ['🧑', 'hospital'],
  ['🦷', 'hospital'], ['🦘', 'flag'], ['🥗', 'leaf'], ['🟣', 'star'], ['🛏', 'house'], ['🚢', 'anchor'], ['🚗', 'road'], ['🚇', 'road'], ['🚆', 'road'],
  ['🗂', 'archive'], ['🔑', 'key'], ['📱', 'phone'], ['📡', 'chip'], ['📋', 'check'], ['📈', 'up'], ['💼', 'career'], ['💵', 'coin'], ['💰', 'coin'],
  ['💧', 'leaf'], ['💊', 'hospital'], ['👷', 'tower'], ['👵', 'family'], ['🐄', 'wheat'], ['🏭', 'tower'], ['🏫', 'cap'], ['🏢', 'tower'], ['🏡', 'house'],
  ['🏠', 'house'], ['🎭', 'star'], ['⛽', 'bolt'], ['⛵', 'anchor'], ['⛏', 'pick'], ['⚡', 'bolt'], ['⚙', 'tower'], ['⚕', 'hospital'], ['♿', 'hands'],
  ['🌿', 'leaf'], ['🌳', 'leaf'], ['🔥', 'bolt'], ['🏟', 'flag'], ['🎨', 'star'], ['📺', 'paper'], ['🗞', 'paper'], ['✈', 'globe'], ['🪖', 'shield'], ['👥', 'people'], ['📜', 'paper'], ['◎', 'chart'],
];
export function emojiGlyph(icon?: string) {
  if (!icon) return 'star';
  if (G[icon]) return icon;
  return EMOJI_GLYPH.find(([e]) => icon.startsWith(e))?.[1] ?? 'star';
}
/** A policy or category symbol from its emoji. */
export function IconOf({ icon, size = 16 }: { icon?: string; size?: number }) {
  return <Glyph name={emojiGlyph(icon)} size={size} />;
}
