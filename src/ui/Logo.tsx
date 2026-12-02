// The Elected mark: a green House of Representatives ballot paper, numbered 1,
// going into a cardboard ballot box with ELECTED across its front.
export const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
<defs>
<linearGradient id="bx" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#e2c393"/><stop offset="1" stop-color="#c9a46c"/></linearGradient>
<linearGradient id="pp" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#f1f7f1"/><stop offset="1" stop-color="#dcebdf"/></linearGradient>
</defs>
<ellipse cx="60" cy="113" rx="46" ry="4.5" fill="#000" opacity=".18"/>
<g transform="rotate(-9 58 40)">
<rect x="33" y="4" width="50" height="62" rx="3.5" fill="url(#pp)" stroke="#7fa68b" stroke-width="1.6"/>
<rect x="38" y="9" width="40" height="4" rx="1.5" fill="#1f5a46" opacity=".85"/>
<rect x="38" y="19" width="13" height="13" rx="2" fill="#fff" stroke="#1f5a46" stroke-width="1.8"/>
<path d="M42.6 23.4l3.4-2.2v9" stroke="#1f5a46" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="55" y="22" width="22" height="2.6" rx="1.3" fill="#7fa68b"/><rect x="55" y="27" width="15" height="2.2" rx="1.1" fill="#a9c4b1"/>
<rect x="38" y="37" width="13" height="13" rx="2" fill="#fff" stroke="#7fa68b" stroke-width="1.5"/>
<rect x="55" y="40" width="20" height="2.6" rx="1.3" fill="#a9c4b1"/>
<rect x="38" y="55" width="13" height="13" rx="2" fill="#fff" stroke="#7fa68b" stroke-width="1.5"/>
</g>
<rect x="30" y="58" width="58" height="6" rx="3" fill="#4a361f"/>
<path d="M14 64h92l-4 48H18z" fill="url(#bx)"/>
<path d="M14 64h92v8H14z" fill="#b98f55"/>
<text x="60.8" y="92" text-anchor="middle" font-family="Instrument Sans,Helvetica,Arial,sans-serif" font-weight="800" font-size="13" letter-spacing="1.6" fill="#4a361f">ELECTED</text>
<rect x="36" y="97" width="48" height="1.6" rx=".8" fill="#4a361f" opacity=".55"/>
</svg>`;

export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  return <span className={`logo-mark ${className ?? ''}`} style={{ width: size, height: size }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: LOGO_SVG.replace(/id="(bx|pp)"/g, 'id="$1-' + size + '"').replace(/url\(#(bx|pp)\)/g, 'url(#$1-' + size + ')') }} />;
}

export function Wordmark({ size = 40, sub }: { size?: number; sub?: string }) {
  return (
    <span className="wordmark" style={{ gap: size * 0.25 }}>
      <LogoMark size={size} />
      <span className="wordmark-text">
        <span className="wordmark-name" style={{ fontSize: size * 0.62 }}>
          Elected
        </span>
        {sub && <span className="wordmark-sub">{sub}</span>}
      </span>
    </span>
  );
}

/** Pollypedia's puzzle globe: a nod to Wikipedia's, with a serif P. */
export function PollypediaLogo({ size = 44 }: { size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style={{ display: 'block' }}>
      <defs>
        <radialGradient id={`pg-${size}`} cx="38%" cy="32%" r="70%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.6" stopColor="#d9dcdf" />
          <stop offset="1" stopColor="#9aa0a6" />
        </radialGradient>
        <clipPath id={`pc-${size}`}>
          <circle cx="50" cy="50" r="44" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="44" fill={`url(#pg-${size})`} stroke="#7d8389" strokeWidth="1.2" />
      <g clipPath={`url(#pc-${size})`} fill="none" stroke="#868c92" strokeWidth="1.1" opacity="0.75">
        <path d="M6 34 Q50 26 94 34" />
        <path d="M4 52 Q50 46 96 52" />
        <path d="M6 70 Q50 66 94 70" />
        <path d="M30 4 Q22 50 30 96" />
        <path d="M50 4 Q46 50 50 96" />
        <path d="M70 4 Q76 50 70 96" />
        {/* puzzle-piece knobs */}
        <path d="M30 30 q4 -6 8 0" />
        <path d="M60 48 q4 6 8 0" />
        <path d="M22 60 q-6 4 0 8" />
        <path d="M74 62 q6 4 0 8" />
      </g>
      {/* the missing piece at the top right */}
      <path d="M62 6 Q78 10 88 24 L74 32 Q70 26 64 24 Z" fill="#fff" stroke="#9aa0a6" strokeWidth="1" />
      <text x="49" y="66" textAnchor="middle" fontFamily="'Linux Libertine','Source Serif 4',Georgia,'Times New Roman',serif" fontSize="48" fill="#202122">
        P
      </text>
    </svg>
  );
}
