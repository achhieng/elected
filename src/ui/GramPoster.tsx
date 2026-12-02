// Pollygram posters, drawn in the manner of DEGV (Drew's Election Graphics Visualiser): a 4:5 social
// post built from layers (background, photo, label, kicker, headline, authorisation) in the party's
// colours, with the author's portrait as the photo. Six layouts: Breaking, Policy, Attack, Candidate,
// Quote and Event.
import { useId } from 'react';
import { Avatar, SKINS } from './Avatar';
import type { AvatarSpec } from '../engine/types';
import { partyColor } from './common';
import { acct, authLine, type GramPost } from '../engine/pollygram';
import type { Scene } from '../data/gramContent';
import type { GameState } from '../engine/types';

const W = 1080;
const H = 1350;
const CONDENSED = "'Oswald', 'Bebas Neue', Impact, 'Arial Narrow', sans-serif";
const SERIF = "'DM Serif Display', 'Source Serif 4', Georgia, serif";
const SANS = "'Instrument Sans', 'Helvetica Neue', Arial, sans-serif";

/** A font size that fits the longest line across the poster (condensed type is about 0.55 em a letter). */
const fit = (ls: string[], max: number, width = 960) => Math.min(max, Math.floor(width / (Math.max(...ls.map((l) => l.length), 1) * 0.6)));

const hex = (c: string) => (c.startsWith('#') && c.length === 7 ? c : '#556070');
function mix(a: string, b: string, t: number) {
  const x = parseInt(hex(a).slice(1), 16);
  const y = parseInt(hex(b).slice(1), 16);
  const ch = (s: number) => Math.round(((x >> s) & 255) + (((y >> s) & 255) - ((x >> s) & 255)) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

/** Break a headline into lines of at most n characters. */
function lines(text: string, n: number) {
  const out: string[] = [];
  let cur = '';
  for (const w of text.split(/\s+/)) {
    if ((cur + ' ' + w).trim().length > n && cur) {
      out.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) out.push(cur);
  return out;
}

function Photo({ g, id, x, y, size, party }: { g: GameState; id?: string; x: number; y: number; size: number; party: string }) {
  const a = id ? acct(g, id) : undefined;
  if (!a) return null;
  if (a.kind === 'party') return <PartyMark g={g} party={a.party} x={x + size * 0.15} y={y + size * 0.15} size={size * 0.7} />;
  return (
    <g transform={`translate(${x} ${y})`}>
      <Avatar spec={a.p!.avatar} party={party} size={size} rounded={0} bare />
    </g>
  );
}

/** A party's page picture: its initials on a disc in the party colour. */
export function PartyMark({ g, party, x, y, size }: { g: GameState; party: string; x: number; y: number; size: number }) {
  const c = hex(partyColor(g, party));
  const pt = g.parties[party];
  const ab = (pt?.short ?? party).replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 3).toUpperCase() || party;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx={size / 2} cy={size / 2} r={size / 2} fill={c} />
      <circle cx={size / 2} cy={size / 2} r={size / 2 - size * 0.05} fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={size * 0.02} />
      <text x={size / 2} y={size / 2 + size * 0.13} textAnchor="middle" fontFamily={CONDENSED} fontWeight={700} fontSize={size * (ab.length > 2 ? 0.34 : 0.42)} fill="#fff">{ab}</text>
    </g>
  );
}

/** Where a photo was taken, drawn flat: a café, a station, a market ... */
function SceneArt({ scene, c }: { scene: Scene; c: string }) {
  const sky = <rect width={W} height={H} fill="#cfe4f2" />;
  const ground = (col: string, y = 1000) => <rect y={y} width={W} height={H - y} fill={col} />;
  const sun = <circle cx={880} cy={200} r={90} fill="#fff4c7" opacity={0.9} />;
  switch (scene) {
    case 'cafe':
      return (
        <>
          <rect width={W} height={H} fill="#e9dccb" />
          <rect x={0} y={120} width={W} height={760} fill="#6b4a33" />
          <rect x={60} y={200} width={420} height={520} fill="#bcd9e8" stroke="#3d2a1d" strokeWidth={14} />
          <rect x={600} y={200} width={420} height={520} fill="#bcd9e8" stroke="#3d2a1d" strokeWidth={14} />
          <path d="M0,120 H1080 L1040,240 H40 Z" fill={c} />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <path key={i} d={`M${40 + i * 125},240 q62,50 125,0`} fill={i % 2 ? '#fff' : c} />)}
          <text x={540} y={205} textAnchor="middle" fontFamily={SERIF} fontSize={64} fill="#fff">Café</text>
          {ground('#b8a48c', 880)}
          <rect x={120} y={940} width={160} height={14} fill="#3d2a1d" />
          <rect x={190} y={954} width={18} height={140} fill="#3d2a1d" />
          <circle cx={180} cy={925} r={22} fill="#fff" stroke="#3d2a1d" strokeWidth={6} />
        </>
      );
    case 'shopfront':
      return (
        <>
          {sky}
          <rect x={40} y={180} width={1000} height={800} fill="#efe6d6" />
          <rect x={40} y={180} width={1000} height={140} fill={c} />
          <text x={540} y={275} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={72} fill="#fff">GENERAL STORE</text>
          <rect x={110} y={380} width={380} height={560} fill="#9ecbe0" stroke="#5b4a3a" strokeWidth={12} />
          <rect x={590} y={380} width={380} height={560} fill="#9ecbe0" stroke="#5b4a3a" strokeWidth={12} />
          {ground('#9a9a92')}
          <rect x={700} y={900} width={260} height={120} fill="#fff" stroke="#c9c9c9" strokeWidth={6} />
          <text x={830} y={975} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={36} fill={c}>TALK TO ME</text>
        </>
      );
    case 'station':
      return (
        <>
          {sky}
          <rect y={160} width={W} height={60} fill="#5f6b73" />
          {[100, 400, 700, 1000].map((x) => <rect key={x} x={x - 14} y={220} width={28} height={780} fill="#7c8890" />)}
          <rect x={60} y={340} width={360} height={110} rx={10} fill="#0b4a8b" />
          <text x={240} y={410} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={54} fill="#fff">PLATFORM 1</text>
          <rect x={0} y={560} width={W} height={300} fill="#d8dde0" />
          {[0, 1, 2].map((i) => <rect key={i} x={40 + i * 360} y={600} width={300} height={130} rx={14} fill="#f6c343" />)}
          {ground('#a7a9ab', 860)}
          <rect y={860} width={W} height={24} fill="#f2c94c" />
        </>
      );
    case 'market':
      return (
        <>
          {sky}
          {sun}
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${i * 360} 0)`}>
              <path d="M20,420 L180,300 L340,420 Z" fill={i === 1 ? c : '#e8e2d4'} />
              {[0, 1, 2, 3].map((k) => <rect key={k} x={20 + k * 80} y={420} width={80} height={60} fill={k % 2 ? '#fff' : i === 1 ? c : '#d9534f'} />)}
              <rect x={40} y={620} width={280} height={160} fill="#8a6a4a" />
              {[0, 1, 2, 3, 4].map((k) => <circle key={k} cx={70 + k * 55} cy={610} r={24} fill={['#e74c3c', '#f39c12', '#27ae60', '#e74c3c', '#f1c40f'][k]} />)}
            </g>
          ))}
          {ground('#c9b79c', 960)}
        </>
      );
    case 'school':
      return (
        <>
          {sky}
          <rect x={80} y={300} width={920} height={700} fill="#d9a066" />
          <path d="M60,310 L540,120 L1020,310 Z" fill="#8c4f2a" />
          {[0, 1, 2, 3].map((i) => <rect key={i} x={140 + i * 220} y={420} width={140} height={160} fill="#dff1fb" stroke="#fff" strokeWidth={10} />)}
          <rect x={470} y={700} width={140} height={300} fill="#5b3a24" />
          <text x={540} y={260} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={52} fill="#fff">PRIMARY SCHOOL</text>
          {ground('#7cb36a')}
        </>
      );
    case 'hospital':
      return (
        <>
          {sky}
          <rect x={120} y={140} width={840} height={860} fill="#f4f6f8" />
          {[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((k) => <rect key={`${r}${k}`} x={180 + k * 150} y={300 + r * 150} width={100} height={90} fill="#b9d8ea" />))}
          <rect x={470} y={170} width={140} height={100} fill="#e03131" />
          <path d="M540,185 V255 M505,220 H575" stroke="#fff" strokeWidth={22} />
          {ground('#9fa6ab')}
        </>
      );
    case 'footy':
      return (
        <>
          <rect width={W} height={H} fill="#bfe1f5" />
          {sun}
          <rect y={500} width={W} height={H - 500} fill="#4f9a45" />
          <path d="M0,700 Q540,560 1080,700" fill="none" stroke="#fff" strokeWidth={8} />
          {[380, 540, 700].map((x, i) => <rect key={x} x={x - 6} y={i === 1 ? 260 : 330} width={12} height={i === 1 ? 300 : 230} fill="#fff" />)}
          <rect y={430} width={W} height={70} fill={c} />
          <text x={540} y={482} textAnchor="middle" fontFamily={CONDENSED} fontWeight={700} fontSize={52} fill="#fff">GO TIGERS</text>
        </>
      );
    case 'beach':
      return (
        <>
          <rect width={W} height={H} fill="#9fd3ef" />
          {sun}
          <rect y={560} width={W} height={260} fill="#2a8fc4" />
          <path d="M0,600 Q135,570 270,600 T540,600 T810,600 T1080,600" fill="none" stroke="#fff" strokeWidth={10} opacity={0.7} />
          <rect y={800} width={W} height={H - 800} fill="#ecd9a8" />
          <rect x={820} y={520} width={16} height={330} fill="#7a5a3a" />
          <path d="M700,540 Q828,430 960,540 Z" fill="#e8483c" />
        </>
      );
    case 'farm':
      return (
        <>
          <rect width={W} height={H} fill="#cfe8f5" />
          {sun}
          <path d="M0,620 Q300,520 600,600 T1080,560 V1350 H0Z" fill="#b6c95a" />
          <path d="M0,780 Q400,700 1080,760 V1350 H0Z" fill="#d6b65a" />
          <rect x={620} y={380} width={300} height={260} fill="#b23a2e" />
          <path d="M600,390 L770,280 L940,390 Z" fill="#7d241c" />
          <rect x={720} y={500} width={100} height={140} fill="#fff" />
        </>
      );
    case 'worksite':
      return (
        <>
          <rect width={W} height={H} fill="#d5e6f0" />
          {[0, 1, 2, 3].map((r) => <rect key={r} x={140} y={240 + r * 180} width={800} height={20} fill="#6d7a83" />)}
          {[140, 400, 680, 920].map((x) => <rect key={x} x={x} y={240} width={20} height={760} fill="#6d7a83" />)}
          <rect x={900} y={60} width={24} height={600} fill="#f2b705" />
          <rect x={560} y={60} width={460} height={24} fill="#f2b705" />
          {ground('#b39a7a')}
          <rect x={60} y={940} width={360} height={60} fill="#f28c28" />
          <text x={240} y={985} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={34} fill="#fff">LOCAL JOBS</text>
        </>
      );
    case 'hall':
      return (
        <>
          <rect width={W} height={H} fill="#efe7d8" />
          <rect x={0} y={0} width={W} height={120} fill="#7a5a3a" />
          {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={60 + i * 170} y={200} width={100} height={260} fill="#cfe2ec" stroke="#7a5a3a" strokeWidth={10} />)}
          <rect x={300} y={520} width={480} height={90} fill={c} />
          <text x={540} y={580} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={44} fill="#fff">COMMUNITY FORUM</text>
          {ground('#a5815c', 900)}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <rect key={i} x={40 + i * 130} y={1020} width={90} height={70} rx={10} fill="#5b4a3a" />)}
        </>
      );
    case 'office':
      return (
        <>
          <rect width={W} height={H} fill="#e6ebef" />
          <rect x={80} y={160} width={920} height={500} fill="#cfdde6" />
          <rect x={240} y={200} width={600} height={120} fill={c} />
          <text x={540} y={278} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={48} fill="#fff" textLength={540} lengthAdjust="spacingAndGlyphs">ELECTORATE OFFICE</text>
          <rect x={120} y={380} width={250} height={240} fill="#fff" />
          <rect x={710} y={380} width={250} height={240} fill="#fff" />
          {ground('#7f8a93', 880)}
          <rect x={0} y={860} width={W} height={60} fill="#5d4a3a" />
        </>
      );
    case 'parliament':
      return (
        <>
          <rect width={W} height={H} fill="#e9eef2" />
          <rect y={0} width={W} height={180} fill="#d6dde3" />
          {[120, 330, 540, 750, 960].map((x) => <rect key={x} x={x - 40} y={180} width={80} height={760} fill="#f7f8f9" stroke="#cdd5dc" strokeWidth={4} />)}
          <rect y={940} width={W} height={H - 940} fill="#2f6b4f" />
          <path d="M0,940 H1080" stroke="#c8a24a" strokeWidth={10} />
        </>
      );
    default:
      return (
        <>
          {sky}
          {[60, 300, 560, 800].map((x, i) => <rect key={x} x={x} y={260 + (i % 2) * 80} width={220} height={740} fill={['#e8d5b9', '#d9c7aa', '#e9dcc8', '#d2bfa2'][i]} />)}
          {[60, 300, 560, 800].map((x) => [0, 1, 2].map((r) => <rect key={`${x}${r}`} x={x + 40} y={360 + r * 180} width={140} height={110} fill="#c4dbe7" />))}
          {ground('#9c9c96')}
          <rect y={1000} width={W} height={14} fill="#f2f2ee" />
        </>
      );
  }
}

/**
 * A few volunteers in the party's polo shirts behind the member, drawn in the same portrait style as
 * everyone else (softened, as if out of focus), one holding a placard.
 */
function Volunteers({ c, label, seed }: { c: string; label: string; seed: string }) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const rnd = (k: number, n: number) => (((h >>> (k % 24)) ^ (k * 2654435761)) >>> 0) % n;
  const people = [
    { x: 30, y: 470, size: 330, k: 1 },
    { x: 720, y: 450, size: 350, k: 2 },
  ];
  const spec = (k: number): AvatarSpec => {
    const female = rnd(k * 7, 2) === 0;
    return {
      skin: [0, 1, 2, 3, 4, 5, 6, 7, 9, 10][rnd(k * 11, 10)],
      head: rnd(k * 13, 6),
      ears: 1,
      eyes: [0, 1, 2, 5, 6, 8, 10, 11][rnd(k * 17, 8)],
      eyeColor: rnd(k * 19, 7),
      brows: [0, 1, 3, 8][rnd(k * 23, 4)],
      nose: rnd(k * 29, 4),
      mouth: [0, 1, 4, 8][rnd(k * 31, 4)],
      hair: female ? [6, 7, 9, 10, 13, 25][rnd(k * 37, 6)] : [1, 2, 3, 23, 30, 33, 36][rnd(k * 37, 7)],
      hairColor: [0, 1, 2, 3, 5, 11][rnd(k * 41, 6)],
      facialHair: !female && rnd(k * 43, 4) === 0 ? 1 : 0,
      glasses: rnd(k * 47, 4) === 0 ? 1 : 0,
      clothing: 5,
      accessory: 0,
      bg: 0,
      hat: rnd(k * 53, 6) === 0 ? 3 : 0,
    };
  };
  return (
    <g>
      {people.map((v, i) => (
        <g key={i} transform={`translate(${v.x} ${v.y})`}>
          <g style={{ filter: 'blur(1.4px) saturate(0.9)' }} opacity={0.95}>
            <Avatar spec={spec(v.k)} party={c} size={v.size} rounded={0} bare />
          </g>
          {i === 1 && (
            <g transform={`translate(${v.size * 0.62} ${-40}) rotate(6)`}>
              <rect x={60} y={90} width={12} height={260} fill="#8a6a4a" />
              <rect x={-30} y={-10} width={200} height={110} rx={10} fill="#fff" stroke={c} strokeWidth={8} />
              <text x={70} y={40} textAnchor="middle" fontFamily={CONDENSED} fontWeight={700} fontSize={30} fill="#333">VOTE</text>
              <text x={70} y={80} textAnchor="middle" fontFamily={CONDENSED} fontWeight={700} fontSize={34} fill={c} textLength={label.length > 6 ? 170 : undefined} lengthAdjust="spacingAndGlyphs">{label.toUpperCase().slice(0, 12)}</text>
            </g>
          )}
        </g>
      ))}
      {/* the street-stall table they stand behind */}
      <rect x={0} y={740} width={W} height={26} rx={4} fill="#e9eef1" />
      <rect x={0} y={766} width={W} height={150} fill={c} />
      <rect x={0} y={766} width={W} height={150} fill="#000" opacity={0.12} />
      <text x={170} y={862} textAnchor="middle" fontFamily={CONDENSED} fontWeight={700} fontSize={54} fill="#fff">{label.toUpperCase()}</text>
      <text x={910} y={862} textAnchor="middle" fontFamily={CONDENSED} fontWeight={700} fontSize={44} fill="#fff">TALK TO US</text>
      {[120, 960].map((x) => <rect key={x} x={x} y={916} width={14} height={120} fill="#6b7177" />)}
    </g>
  );
}

/**
 * A front-camera selfie: the member's arm runs from the shoulder down past the edge of the frame to the
 * phone (as in a real selfie, the hand holding it is out of shot), drawn in their jacket sleeve with a
 * shirt cuff showing.
 */
function SelfieArm({ sleeve }: { sleeve: string }) {
  return (
    <g>
      {/* the upper arm, foreshortened as it comes towards the camera */}
      <path d="M120,1040 C80,1120 20,1220 -60,1380 L230,1380 C240,1280 260,1180 280,1090 Z" fill={sleeve} stroke="#231a17" strokeWidth={5} strokeLinejoin="round" />
      <path d="M170,1090 C140,1170 100,1260 50,1360" fill="none" stroke="#000" strokeOpacity={0.18} strokeWidth={18} strokeLinecap="round" />
    </g>
  );
}

/** A thumbs-up, drawn properly: closed fingers, the thumb raised, a cuff and sleeve below. */
function ThumbsUp({ x, y, skin, sleeve, scale = 1 }: { x: number; y: number; skin: string; sleeve: string; scale?: number }) {
  const ink = '#231a17';
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* sleeve and cuff */}
      <path d="M-58,150 L-46,62 L54,62 L66,150 Z" fill={sleeve} stroke={ink} strokeWidth={5} strokeLinejoin="round" />
      <rect x={-50} y={48} width={100} height={22} rx={6} fill="#f4f6f8" stroke={ink} strokeWidth={5} />
      {/* the fist: four folded fingers stacked */}
      <rect x={-56} y={-40} width={112} height={92} rx={30} fill={skin} stroke={ink} strokeWidth={5} />
      {[-18, 4, 26].map((yy) => (
        <path key={yy} d={`M-10,${yy} Q20,${yy - 4} 52,${yy}`} fill="none" stroke={ink} strokeWidth={4} strokeLinecap="round" opacity={0.75} />
      ))}
      {/* the thumb, raised */}
      <path d="M-42,-30 C-46,-70 -38,-112 -14,-118 C8,-122 14,-104 8,-82 L0,-40 Z" fill={skin} stroke={ink} strokeWidth={5} strokeLinejoin="round" />
      <path d="M-30,-100 Q-20,-108 -8,-104" fill="none" stroke={ink} strokeWidth={3} opacity={0.5} />
    </g>
  );
}

export function GramPoster({ g, post, size = 320 }: { g: GameState; post: GramPost; size?: number }) {
  const uid = `gp${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const a = acct(g, post.authorId);
  const author = a?.p;
  const c = hex(partyColor(g, post.party));
  const dark = mix(c, '#000000', 0.55);
  const light = mix(c, '#ffffff', 0.78);
  const auth = authLine(g, a);
  let body: JSX.Element;
  switch (post.layout) {
    case 'breaking': {
      const hl = lines(post.headline.toUpperCase(), 17);
      const fs = fit(hl, 118);
      body = (
        <>
          <defs>
            <linearGradient id={`${uid}s`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#dbe7f5" />
              <stop offset="1" stopColor="#f3f6fa" />
            </linearGradient>
            <linearGradient id={`${uid}d`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#000" stopOpacity="0" />
              <stop offset="0.5" stopColor="#0b0d12" stopOpacity="0.97" />
              <stop offset="1" stopColor="#0b0d12" stopOpacity="1" />
            </linearGradient>
          </defs>
          <rect width={W} height={H} fill={`url(#${uid}s)`} />
          {[[200, 300, 160], [820, 220, 210], [560, 520, 140]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={0.55} />)}
          <Photo g={g} id={post.authorId} x={330} y={330} size={760} party={c} />
          <rect y={800} width={W} height={550} fill={`url(#${uid}d)`} />
          <rect x={60} y={70} width={390} height={78} fill="#a3182a" />
          <text x={80} y={134} fontFamily={CONDENSED} fontWeight={700} fontSize={66} fill="#fff" letterSpacing="2">{post.label ?? 'BREAKING'}</text>
          {post.kicker && (
            <g>
              <rect x={W / 2 - Math.min(460, post.kicker.length * 17 + 40)} y={930 - hl.length * 6} width={Math.min(920, post.kicker.length * 34 + 80)} height={74} fill="#a3182a" />
              <text x={W / 2} y={988 - hl.length * 6} textAnchor="middle" fontFamily={CONDENSED} fontWeight={700} fontSize={58} fill="#fff">{post.kicker.toUpperCase()}</text>
            </g>
          )}
          {hl.map((l, i) => (
            <text key={i} x={W / 2} y={1100 + i * fs * 0.95 - (hl.length - 1) * 30} textAnchor="middle" fontFamily={CONDENSED} fontWeight={700} fontSize={fs} fill="#fff">{l}</text>
          ))}
        </>
      );
      break;
    }
    case 'policy': {
      body = (
        <>
          <defs>
            <linearGradient id={`${uid}p`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={mix(c, '#000', 0.35)} />
              <stop offset="1" stopColor={mix(c, '#000', 0.05)} />
            </linearGradient>
          </defs>
          <rect width={W} height={H} fill={`url(#${uid}p)`} />
          <text x={W / 2} y={120} textAnchor="middle" fontFamily={SERIF} fontStyle="italic" fontSize={46} fill="#fff" opacity={0.95}>{post.label}</text>
          <text x={W / 2} y={168} textAnchor="middle" fontFamily={SANS} fontWeight={700} letterSpacing="8" fontSize={28} fill="#fff" opacity={0.85}>{(g.parties[post.party]?.short ?? '').toUpperCase()}</text>
          <text x={W / 2} y={360} textAnchor="middle" fontFamily={SERIF} fontSize={150} fill="#fff">{post.headline}</text>
          <text x={W / 2} y={510} textAnchor="middle" fontFamily={SERIF} fontStyle="italic" fontSize={160} fill={light}>{post.accent}</text>
          <rect x={0} y={640} width={W} height={710} fill="#fff" opacity={0.08} />
          <Photo g={g} id={post.authorId} x={190} y={H - 700 + 20} size={700} party={c} />
          <rect x={W / 2 - 230} y={1210} width={460} height={78} rx={39} fill={dark} stroke="#fff" strokeWidth={3} />
          <text x={W / 2} y={1262} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={38} fill="#fff">OurPlan.au</text>
        </>
      );
      break;
    }
    case 'attack': {
      const hl = lines(post.headline.toUpperCase(), 13);
      const fs = fit(hl, 150);
      body = (
        <>
          <defs>
            <radialGradient id={`${uid}a`} cx="0.5" cy="0.3" r="0.8">
              <stop offset="0" stopColor="#3a1216" />
              <stop offset="1" stopColor="#07080b" />
            </radialGradient>
            <filter id={`${uid}r`}>
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" result="n" />
              <feDisplacementMap in="SourceGraphic" in2="n" scale="7" />
            </filter>
          </defs>
          <rect width={W} height={H} fill={`url(#${uid}a)`} />
          <circle cx={900} cy={140} r={70} fill="#e9e4d8" opacity={0.85} />
          <g opacity={0.92} style={{ filter: 'saturate(0.5) contrast(1.2)' }}>
            <Photo g={g} id={post.targetId} x={190} y={40} size={700} party="#5a1015" />
          </g>
          <rect y={640} width={W} height={710} fill="#07080b" opacity={0.65} />
          <g filter={`url(#${uid}r)`}>
            {hl.map((l, i) => (
              <text key={i} x={W / 2} y={830 + i * fs} textAnchor="middle" fontFamily={CONDENSED} fontWeight={700} fontSize={fs} fill="#e0242f" letterSpacing="2">{l}</text>
            ))}
          </g>
          {post.sub && <text x={W / 2} y={830 + hl.length * fs + 10} textAnchor="middle" fontFamily={SANS} fontWeight={700} letterSpacing="5" fontSize={34} fill="#e6e1d6">{post.sub.toUpperCase()}</text>}
          <path d={`M0,${H - 120} Q300,${H - 170} 540,${H - 130} T1080,${H - 140} V${H} H0Z`} fill="#121418" />
        </>
      );
      break;
    }
    case 'candidate': {
      const [first, ...rest] = post.headline.split(' ');
      body = (
        <>
          <rect width={W} height={H} fill="#fff" />
          <rect width={W} height={900} fill={c} />
          <rect y={860} width={W} height={50} fill={dark} />
          <Photo g={g} id={post.authorId} x={140} y={100} size={800} party={c} />
          <text x={70} y={1010} fontFamily={CONDENSED} fontWeight={400} fontSize={92} fill={dark}>{first.toUpperCase()}</text>
          <text x={70} y={1120} fontFamily={CONDENSED} fontWeight={700} fontSize={128} fill={c}>{rest.join(' ').toUpperCase()}</text>
          {post.kicker && <text x={72} y={1180} fontFamily={SANS} fontWeight={700} fontSize={40} fill="#333">{post.kicker}</text>}
          <rect y={1210} width={W} height={80} fill={c} />
          {post.sub && <text x={W / 2} y={1264} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={40} fill="#fff">{post.sub}</text>}
        </>
      );
      break;
    }
    case 'quote': {
      const q = lines(post.headline, 24);
      body = (
        <>
          <rect width={W} height={H} fill={dark} />
          <rect x={60} y={60} width={W - 120} height={H - 120} fill="none" stroke={light} strokeOpacity={0.35} strokeWidth={4} />
          <text x={110} y={330} fontFamily={SERIF} fontSize={340} fill={c}>“</text>
          {q.map((l, i) => (
            <text key={i} x={120} y={420 + i * 92} fontFamily={SERIF} fontSize={78} fill="#fff">{l}</text>
          ))}
          <g transform={`translate(120 ${Math.min(1030, 480 + q.length * 92)})`}>
            <circle cx={95} cy={95} r={100} fill={c} />
            <g clipPath={`url(#${uid}cc)`}>
              <Photo g={g} id={post.authorId} x={-5} y={-5} size={200} party={c} />
            </g>
            <defs>
              <clipPath id={`${uid}cc`}>
                <circle cx={95} cy={95} r={92} />
              </clipPath>
            </defs>
            <text x={230} y={90} fontFamily={SANS} fontWeight={700} fontSize={48} fill="#fff">{a?.name ?? ''}</text>
            <text x={230} y={146} fontFamily={SANS} fontSize={34} fill={light}>{a?.office ?? g.parties[post.party]?.short}</text>
          </g>
        </>
      );
      break;
    }
    case 'photo':
    case 'selfie': {
      // a photo out and about: the place, volunteers behind, the member (and a colleague) in front
      const two = post.layout === 'selfie' && post.withId;
      const crowd = !two && ['street', 'shopfront', 'station', 'market', 'hall', 'footy', 'beach', 'worksite'].includes(post.scene ?? 'street');
      body = (
        <>
          <SceneArt scene={post.scene ?? 'street'} c={c} />
          {crowd && <Volunteers c={c} label={g.parties[post.party]?.short ?? ''} seed={post.id} />}
          {two ? (
            <>
              {/* front-camera selfie: the colleague leaning in behind, the member's arm out to the phone */}
              <Photo g={g} id={post.withId} x={440} y={H - 860} size={860} party={c} />
              <Photo g={g} id={post.authorId} x={-120} y={H - 1000} size={1000} party={c} />
              {(() => {
                const co = acct(g, post.withId!)?.p;
                return co ? <ThumbsUp x={930} y={1235} scale={0.95} skin={SKINS[co.avatar.skin] ?? SKINS[2]} sleeve={mix(c, '#000', 0.55)} /> : null;
              })()}
              <rect x={0} y={0} width={W} height={H} fill="none" stroke="#000" strokeOpacity={0.1} strokeWidth={36} />
            </>
          ) : (
            <Photo g={g} id={post.authorId} x={150} y={H - 780 + 50} size={780} party={c} />
          )}
          <defs>
            <linearGradient id={`${uid}v`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.7" stopColor="#000" stopOpacity="0" />
              <stop offset="1" stopColor="#000" stopOpacity="0.35" />
            </linearGradient>
          </defs>
          <rect width={W} height={H} fill={`url(#${uid}v)`} />
          {post.sticker &&
            lines(post.sticker, 22).map((l, i, arr) => (
              <g key={i}>
                <rect x={W / 2 - l.length * 15 - 30} y={640 + i * 86 - 60} width={l.length * 30 + 60} height={78} rx={14} fill="#fff" opacity={0.95} />
                <text x={W / 2} y={640 + i * 86} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={50} fill="#111">{l}</text>
              </g>
            ))}
        </>
      );
      break;
    }
    case 'bill': {
      const passed = post.label !== 'slammed';
      body = (
        <>
          <rect width={W} height={H} fill={passed ? mix(c, '#000', 0.25) : '#14161a'} />
          <rect x={60} y={60} width={W - 120} height={H - 120} fill="none" stroke={passed ? '#fff' : '#e0242f'} strokeOpacity={0.35} strokeWidth={6} />
          <circle cx={W / 2} cy={420} r={190} fill={passed ? '#2fb36d' : '#e0242f'} />
          <path d={passed ? 'M440,420 L515,500 L650,340' : 'M450,330 L630,510 M630,330 L450,510'} fill="none" stroke="#fff" strokeWidth={46} strokeLinecap="round" strokeLinejoin="round" />
          {(() => {
            const hl = lines(post.headline.toUpperCase(), 14);
            const fs = fit(hl, 140);
            return hl.map((l, i) => (
              <text key={i} x={W / 2} y={760 + i * fs * 0.95} textAnchor="middle" fontFamily={CONDENSED} fontWeight={700} fontSize={fs} fill="#fff">{l}</text>
            ));
          })()}
          {post.sub &&
            lines(post.sub, 30).slice(0, 3).map((l, i) => (
              <text key={i} x={W / 2} y={1010 + i * 60} textAnchor="middle" fontFamily={SANS} fontWeight={600} fontSize={46} fill={passed ? light : '#e6e1d6'}>{l}</text>
            ))}
          <PartyMark g={g} party={post.party} x={W / 2 - 60} y={1150} size={120} />
        </>
      );
      break;
    }
    default: {
      // event
      body = (
        <>
          <defs>
            <radialGradient id={`${uid}e`} cx="0.3" cy="0.2" r="1">
              <stop offset="0" stopColor={mix(c, '#fff', 0.2)} />
              <stop offset="1" stopColor={mix(c, '#000', 0.45)} />
            </radialGradient>
          </defs>
          <rect width={W} height={H} fill={`url(#${uid}e)`} />
          <circle cx={900} cy={1150} r={360} fill="#fff" opacity={0.06} />
          <text x={80} y={170} fontFamily={SANS} fontWeight={700} letterSpacing="8" fontSize={40} fill="#fff" opacity={0.85}>{(post.kicker ?? 'COMMUNITY EVENT').toUpperCase()}</text>
          {lines(post.headline, 14).map((l, i) => (
            <text key={i} x={80} y={300 + i * 120} fontFamily={CONDENSED} fontWeight={700} fontSize={124} fill="#fff">{l.toUpperCase()}</text>
          ))}
          <Photo g={g} id={post.authorId} x={460} y={500} size={620} party={c} />
          <rect x={60} y={980} width={W - 120} height={230} rx={28} fill="#fff" />
          <rect x={60} y={980} width={14} height={230} rx={7} fill={c} />
          <text x={120} y={1070} fontFamily={SANS} fontWeight={700} fontSize={50} fill="#1d2126">📅 {post.sub ?? ''}</text>
          <text x={120} y={1150} fontFamily={SANS} fontSize={40} fill="#4a525a">Bring a friend. Bring your questions.</text>
        </>
      );
    }
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={size} height={(size * H) / W} role="img" aria-label={`Pollygram post: ${post.headline}`} style={{ display: 'block' }}>
      <defs>
        <clipPath id={`${uid}clip`}>
          <rect width={W} height={H} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${uid}clip)`}>
        {body}
        <text x={W / 2} y={H - 26} textAnchor="middle" fontFamily={SANS} fontSize={24} fill={post.layout === 'candidate' ? '#fff' : '#ffffff'} opacity={0.75}>{auth}</text>
      </g>
    </svg>
  );
}
