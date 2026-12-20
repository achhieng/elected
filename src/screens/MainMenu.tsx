// The title screen: the Elected ballot box, the main menu, and the scenario picker. Elected is
// growing beyond Australia: Australia, Cambodia, Canada, Denmark, Finland, New Zealand, Norway, Sweden and the United States are playable (nine nations, each its own scenario).
import { NationFlag } from '../ui/NationFlag';
import { useRef, useState } from 'react';
import { useStore, savedSlots } from '../store';
import { Icon, Modal } from '../ui/common';
import { fmtDate } from '../engine/setup';

type ScenarioId = import('../engine/jur').Scenario;
interface Scenario {
  id: string;
  name: string;
  blurb: string;
  facts: string[];
  ready: boolean;
  accent: string;
}
const SCENARIOS: Scenario[] = [
  {
    id: 'au',
    name: 'Australia',
    blurb: 'Win preselection, survive the party room and fight a preferential election, from the 2025 results.',
    facts: ['Federal Parliament and all eight states and territories', '150 House seats, counted booth by booth', 'Preferences, the Senate and Hare-Clark'],
    ready: true,
    accent: '#1f5a46',
  },
  {
    id: 'nz',
    name: 'New Zealand',
    blurb: 'Two votes, one House: win an electorate, climb the party list and build a coalition under MMP, from the 2023 results.',
    facts: ['72 electorates (7 Māori) won first past the post', 'List seats from the party vote: 5% or one electorate', 'Overhang, coalitions and a three-year term'],
    ready: true,
    accent: '#012169',
  },
  {
    id: 'us',
    name: 'United States',
    blurb: 'Win your primary, take a district or a Senate seat, survive the midterms and reach for the White House, from the 2024 results.',
    facts: ['Congress or any of the 50 state legislatures, side by side', 'The Senate, governors, the Electoral College and primaries on real dates', 'Campaign HQ: openings, polls, endorsements and turnout drives'],
    ready: true,
    accent: '#1c2f5e',
  },
  {
    id: 'ca',
    name: 'Canada',
    blurb: 'Win your nomination, take a riding and form a government in the House of Commons or any of the ten provincial legislatures, from the real members and results.',
    facts: ['343 federal ridings, first past the post, from the 2025 results', 'All ten provinces, from Ontario’s MPPs and Québec’s MNAs to PEI', 'Real parties: Liberals, Conservatives, Bloc, NDP, PQ, CAQ, UCP, Sask Party and more'],
    ready: true,
    accent: '#a3242b',
  },
  {
    id: 'no',
    name: 'Norway',
    blurb: 'Climb your party’s list, win a seat in the Storting and keep a minority government alive, from the September 2025 result and the real members.',
    facts: ['169 representatives from 19 constituencies: party-list PR with levelling seats', 'Nomination meetings rank the lists', 'Red–green and non-socialist blocs; local elections in 2027'],
    ready: true,
    accent: '#00205b',
  },
  {
    id: 'se',
    name: 'Sweden',
    blurb: 'Win a place on the ballot paper, take a seat in the Riksdag and build a government between the blocs, from the September 2026 result.',
    facts: ['349 members from 29 constituencies, with adjustment seats and a 4% threshold', 'The Tidö parties against Andersson’s bloc', 'Regional and municipal elections on the same day'],
    ready: true,
    accent: '#006aa7',
  },
  {
    id: 'dk',
    name: 'Denmark',
    blurb: 'Win personal votes, take a seat in the Folketing and negotiate a government across the centre, from the March 2026 result.',
    facts: ['179 members: ten multi-member constituencies, Greenland and the Faroe Islands', 'Open lists: personal votes decide who is elected', 'Red and blue blocs, and an election the Prime Minister can call'],
    ready: true,
    accent: '#c60c30',
  },
  {
    id: 'fi',
    name: 'Finland',
    blurb: 'Win personal votes in your district, enter the Eduskunta and form a coalition, with the April 2027 election three months away.',
    facts: ['200 members from 13 electoral districts: open lists, D’Hondt, no threshold', 'Orpo’s four-party coalition against a Social Democratic lead in the polls', 'A directly elected President: two rounds, next in January 2030'],
    ready: true,
    accent: '#003580',
  },
  {
    id: 'kh',
    name: 'Cambodia',
    blurb: 'Lead an opposition party the state has struck off the ballot: organise under pressure, win back the right to stand, and take seats from a ruling party in power since 1979.',
    facts: ['125 seats in 25 provinces: the CPP holds 120', 'A one-party state: registration, lawsuits, arrests, defections and foreign pressure', 'Commune elections in June 2027; the general election in July 2028'],
    ready: true,
    accent: '#032ea1',
  },
].sort((a, b) => a.name.localeCompare(b.name));

export function MainMenu() {
  const setScreen = useStore((s) => s.setScreen);
  const setScenario = useStore((s) => s.setScenario);
  const load = useStore((s) => s.load);
  const loadGame = useStore((s) => s.loadGame);
  const toast = useStore((s) => s.toast);
  const [showLoad, setShowLoad] = useState(false);
  const [picking, setPicking] = useState(false);
  const hero = useHeroPaper();
  const slots = savedSlots();
  const auto = slots.find((s) => s.slot === 'autosave');
  const file = useRef<HTMLInputElement>(null);

  return (
    <div className="em-screen">
      <div className="em-glow" aria-hidden />
      {!picking ? (
        <main className="em-home">
          <BallotHero paper={hero.paper} onCycle={hero.next} />
          <h1 className="em-title">Elected</h1>
          <nav className="em-menu" aria-label="Main menu">
            <button className="em-btn primary" onClick={() => setPicking(true)}>
              <Icon name="plus" /> Start Game
            </button>
            {auto && !auto.empty && (
              <button
                className="em-btn"
                onClick={() => {
                  const r = load('autosave');
                  if (r !== 'Loaded' && r !== 'Loading') toast(r);
                }}
              >
                <Icon name="play" /> Continue{auto.meta?.name ? ` as ${auto.meta.name}` : ''}
              </button>
            )}
            <div className="em-row">
              <button className="em-btn" onClick={() => setShowLoad(true)}>
                Load Game
              </button>
              <button className="em-btn" onClick={() => file.current?.click()}>
                Import Save
              </button>
            </div>
            <input
              ref={file}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  loadGame(JSON.parse(await f.text()));
                } catch {
                  toast('That file is not an Elected save.');
                }
              }}
            />
          </nav>
          <p className="em-fine">Every journalist and pollster is fictional, and so is every politician outside Canada, the Nordic countries and Cambodia, whose parliaments start with real members. Seats and results come from official electoral data.</p>
          <p className="em-version">Version {appVersion()}</p>
        </main>
      ) : (
        <ScenarioPicker
          onBack={() => setPicking(false)}
          onPlay={(id) => {
            setScenario(id);
            setScreen('creator');
          }}
        />
      )}
      {showLoad && (
        <Modal title="Load Game" onClose={() => setShowLoad(false)} size="narrow">
          <div className="col">
            {slots.map((s) => (
              <button
                key={s.slot}
                className="btn"
                style={{ justifyContent: 'space-between', padding: 12 }}
                disabled={s.empty}
                onClick={() => {
                  const r = load(s.slot);
                  if (r !== 'Loaded' && r !== 'Loading') toast(r);
                }}
              >
                <span>{s.slot === 'autosave' ? 'Autosave' : `Slot ${s.slot.slice(-1)}`}</span>
                <span className="small muted">{s.empty ? 'Empty' : `${s.meta?.name} · ${s.meta?.party ?? ''} · ${s.meta?.date ? fmtDate(s.meta.date) : ''}`}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

function ScenarioPicker({ onBack, onPlay }: { onBack: () => void; onPlay: (id: ScenarioId) => void }) {
  return (
    <main className="em-pick">
      <header className="em-pick-head">
        <button className="em-back" onClick={onBack}>
          ← Back
        </button>
        <div>
          <span className="em-kicker">Start Game</span>
          <h2>Choose a Scenario</h2>
        </div>
      </header>
      <div className="em-cards">
        {SCENARIOS.map((sc) => (
          <button key={sc.id} className={`em-card ${sc.ready ? 'ready' : 'soon'}`} disabled={!sc.ready} onClick={sc.ready ? () => onPlay(sc.id as ScenarioId) : undefined} aria-label={sc.ready ? `Play ${sc.name}` : `${sc.name}: coming soon`}>
            <div className="em-card-art" style={{ ['--acc' as string]: sc.accent }}>
              <Flag id={sc.id} />
              {!sc.ready && <span className="em-soon">Coming Soon</span>}
            </div>
            <div className="em-card-body">
              <div className="em-card-title">
                <b>{sc.name}</b>
                {sc.ready ? <span className="em-tag play">Playable</span> : <span className="em-tag">Future Expansion</span>}
              </div>
              <p>{sc.blurb}</p>
              <ul>
                {sc.facts.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {sc.ready && (
                <span className="em-play">
                  Play {sc.name} <Icon name="play" />
                </span>
              )}
            </div>
          </button>
        ))}
      </div>
    </main>
  );
}

/** The Union Jack canton shared by the Australian and New Zealand flags (60 × 30 units). */
function UnionJack() {
  return (
    <g>
      <rect width="60" height="30" fill="#012169" />
      <path d="M0 0L60 30M60 0L0 30" stroke="#fff" strokeWidth="6" />
      <path d="M0 0L60 30M60 0L0 30" stroke="#C8102E" strokeWidth="2" clipPath="url(#uj-clip)" />
      <path d="M30 0V30M0 15H60" stroke="#fff" strokeWidth="10" />
      <path d="M30 0V30M0 15H60" stroke="#C8102E" strokeWidth="6" />
    </g>
  );
}
const star = (cx: number, cy: number, r: number, points = 5, inner = 0.4) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const a = (Math.PI * i) / points - Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    return `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`;
  }).join(' ');

/** The national flag of each scenario. */
function Flag({ id }: { id: string }) {
  if (id === 'no' || id === 'se' || id === 'dk' || id === 'fi' || id === 'kh') return <NationFlag id={id} className="em-flag" />;
  if (id === 'us')
    return (
      <svg viewBox="0 0 190 100" className="em-flag" role="img" aria-label="Flag of the United States">
        {Array.from({ length: 13 }, (_, i) => (
          <rect key={i} y={(i * 100) / 13} width="190" height={100 / 13} fill={i % 2 ? '#fff' : '#B22234'} />
        ))}
        <rect width="76" height={(7 * 100) / 13} fill="#3C3B6E" />
        <g fill="#fff">
          {Array.from({ length: 9 }, (_, r) =>
            Array.from({ length: r % 2 ? 5 : 6 }, (_, c) => <polygon key={`${r}-${c}`} points={star(6.3 + c * 12.6 + (r % 2 ? 6.3 : 0), 5.4 + r * 5.38, 2.1, 5, 0.38)} />),
          )}
        </g>
      </svg>
    );
  if (id === 'ca')
    return (
      <svg viewBox="0 0 240 120" className="em-flag" role="img" aria-label="Flag of Canada">
        <rect width="240" height="120" fill="#fff" />
        <rect width="60" height="120" fill="#D52B1E" />
        <rect x="180" width="60" height="120" fill="#D52B1E" />
        <path
          fill="#D52B1E"
          d="M120 18l-7.5 14c-.9 1.5-2.4 1.4-3.9.6l-5.4-2.8 4 21.4c.9 3.9-1.9 3.9-3.3 2.2l-9.5-10.6-1.5 5.4c-.2.7-1 1.4-2.1 1.2l-12-2.5 3.2 11.5c.7 2.6 1.2 3.6-.7 4.3l-4.3 2 20.6 16.8c.8.6 1.2 1.7.9 2.7l-1.8 6c7.1-.8 13.5-2.1 20.6-2.8.6-.1 1.7 1 1.7 1.7l-.9 21.9h3.5l-.6-21.9c0-.7 1-1.8 1.7-1.7 7.1.7 13.5 2 20.6 2.8l-1.8-6c-.3-1 .1-2.1.9-2.7l20.6-16.8-4.3-2c-1.9-.7-1.4-1.7-.7-4.3l3.2-11.5-12 2.5c-1.1.2-1.9-.5-2.1-1.2l-1.5-5.4-9.5 10.6c-1.4 1.7-4.2 1.7-3.3-2.2l4-21.4-5.4 2.8c-1.5.8-3 .9-3.9-.6z"
        />
      </svg>
    );
  const nz = id === 'nz';
  return (
    <svg viewBox="0 0 120 60" className="em-flag" role="img" aria-label={nz ? 'Flag of New Zealand' : 'Flag of Australia'}>
      <defs>
        <clipPath id="uj-clip">
          <path d="M30 15H60V30ZV30H0ZH0V0ZV0H60Z" />
        </clipPath>
      </defs>
      <rect width="120" height="60" fill="#012169" />
      <UnionJack />
      {nz ? (
        // the Southern Cross: four red stars edged in white
        [
          [90, 47, 3.6],
          [80, 27, 3.0],
          [99, 22, 2.8],
          [90, 10, 3.3],
        ].map(([x, y, r]) => (
          <g key={`${x}${y}`}>
            <polygon points={star(x, y, r + 1.1, 5, 0.4)} fill="#fff" />
            <polygon points={star(x, y, r, 5, 0.4)} fill="#C8102E" />
          </g>
        ))
      ) : (
        <g fill="#fff">
          {/* the Commonwealth Star and the Southern Cross */}
          <polygon points={star(30, 45, 9, 7, 0.45)} />
          <polygon points={star(90, 48, 4.5, 7, 0.45)} />
          <polygon points={star(75, 27, 4.5, 7, 0.45)} />
          <polygon points={star(90, 12, 4.5, 7, 0.45)} />
          <polygon points={star(103, 24, 4.5, 7, 0.45)} />
          <polygon points={star(96.5, 33, 2.4, 5, 0.45)} />
        </g>
      )}
    </svg>
  );
}

/** The Elected ballot box: a ballot paper going in, a pencil, and the count being tallied. */
const HERO_PAPERS = [
  { id: 'au', label: 'Australia · number every box' },
  { id: 'nz', label: 'New Zealand · two ticks: party and electorate' },
  { id: 'ca', label: 'Canada · an X in one circle' },
  { id: 'uk', label: 'United Kingdom · an X in one box' },
  { id: 'hc', label: 'Tasmania and the ACT · Hare-Clark, number at least as many as are elected' },
] as const;
type PaperKind = (typeof HERO_PAPERS)[number]['id'];

const SANS = 'Instrument Sans, Helvetica, Arial, sans-serif';
/** The four ballot papers the title screen cycles through, each drawn in a 104 × 128 card at (140, 20). */
function HeroPaper({ kind }: { kind: PaperKind }) {
  if (kind === 'nz') {
    // the New Zealand paper: party votes on the yellow half, candidates on the lilac half, a black strip between
    const rows = [58, 75, 92, 109, 126];
    return (
      <g>
        <rect x="140" y="20" width="104" height="128" rx="6" fill="#fbefc2" stroke="#8f8a6a" strokeWidth="2" />
        <path d="M192 21 H238 a5 5 0 0 1 5 5 V142 a5 5 0 0 1 -5 5 H192 Z" fill="#e3def2" />
        <text x="192" y="33" textAnchor="middle" fontSize="7" fontWeight="900" fill="#111" fontFamily={SANS}>
          YOU HAVE 2 VOTES
        </text>
        <text x="166" y="44" textAnchor="middle" fontSize="4.6" fontWeight="800" fill="#111" fontFamily={SANS}>
          PARTY VOTE
        </text>
        <text x="218" y="44" textAnchor="middle" fontSize="4.6" fontWeight="800" fill="#111" fontFamily={SANS}>
          ELECTORATE VOTE
        </text>
        <rect x="188" y="48" width="8" height="94" fill="#111" />
        {rows.map((y, i) => (
          <g key={y}>
            <rect x="146" y={y - 5} width="10" height="7" rx="1.5" fill={['#1d4fa0', '#d82a20', '#098137', '#fdc82f', '#111'][i]} />
            <rect x="159" y={y - 3} width={[20, 18, 15, 17, 14][i]} height="3" rx="1.5" fill="#7a755a" />
            <circle cx="183" cy={y - 1.5} r="4" fill="#fff" stroke="#111" strokeWidth="1.2" />
            <circle cx="201" cy={y - 1.5} r="4" fill="#fff" stroke="#111" strokeWidth="1.2" />
            <rect x="208" y={y - 4} width={[22, 20, 24, 18, 21][i]} height="3" rx="1.5" fill="#6d6788" />
            <rect x="208" y={y + 0.5} width="14" height="2" rx="1" fill="#a39fbb" />
          </g>
        ))}
        <path d="M180.6 56.5 l2 2.4 l4 -5" fill="none" stroke="#1d4fa0" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="em-one" />
        <path d="M198.6 90.5 l2 2.4 l4 -5" fill="none" stroke="#1d4fa0" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="em-one" />
      </g>
    );
  }
  if (kind === 'hc') {
    // the Hare-Clark paper: party columns of candidates, numbered across the columns
    const cols = [148, 172, 196, 220];
    const heads = ['#1d4fa0', '#d82a20', '#098137', '#777'];
    const marks: Record<string, string> = { '1-0': '2', '1-1': '4', '1-2': '1', '1-3': '5', '2-0': '3', '3-0': '7', '3-1': '6' };
    return (
      <g>
        <rect x="140" y="20" width="104" height="128" rx="6" fill="#fff" stroke="#7e7e7e" strokeWidth="2" />
        <text x="192" y="31" textAnchor="middle" fontSize="5" fontWeight="800" fill="#111" fontFamily={SANS}>
          House of Assembly
        </text>
        <text x="192" y="38" textAnchor="middle" fontSize="4" fill="#444" fontFamily={SANS}>
          Number at least 7 boxes
        </text>
        <rect x="145" y="42" width="94" height="92" fill="none" stroke="#111" strokeWidth="0.9" />
        {cols.map((x, c) => (
          <g key={x}>
            {c > 0 && <path d={`M${x - 3} 42 V134`} stroke="#111" strokeWidth=".7" />}
            <rect x={x} y="45" width="18" height="4" rx="1" fill={heads[c]} />
            {Array.from({ length: c === 3 ? 2 : c === 2 ? 3 : 4 }, (_, r) => {
              const y = 53 + r * 19;
              const m = marks[`${c}-${r}`];
              return (
                <g key={r}>
                  <rect x={x} y={y} width="8" height="8" fill="#fff" stroke="#111" strokeWidth=".8" />
                  {m && (
                    <text x={x + 4} y={y + 6.8} textAnchor="middle" fontSize="7" fontWeight="800" fill="#1d4fa0" fontFamily={SANS} className="em-one">
                      {m}
                    </text>
                  )}
                  <rect x={x + 10} y={y + 1.5} width="9" height="2" rx="1" fill="#555" />
                  <rect x={x + 10} y={y + 5} width="7" height="1.6" rx=".8" fill="#aaa" />
                </g>
              );
            })}
          </g>
        ))}
        <text x="192" y="142" textAnchor="middle" fontSize="3.6" fontWeight="700" fill="#111" fontFamily={SANS}>
          YOUR VOTE WILL NOT COUNT UNLESS YOU NUMBER AT LEAST 7 BOXES
        </text>
      </g>
    );
  }
  if (kind === 'ca') {
    // the Canadian paper: names on white strips over grey, a white circle to mark
    const rows = [36, 64, 92, 120];
    return (
      <g>
        <rect x="140" y="20" width="104" height="128" rx="6" fill="#8b8b8b" stroke="#5f5f5f" strokeWidth="2" />
        {rows.map((y, i) => (
          <g key={y}>
            <rect x="148" y={y} width="72" height="22" fill="#fff" />
            <path d={`M152 ${y + 7} h${[34, 30, 38, 32][i]}`} stroke="#c9c9c9" strokeWidth="1.2" strokeDasharray="2.4 1.6" />
            <rect x={[190, 186, 194, 188][i]} y={y + 4} width={[26, 30, 22, 28][i]} height="5" rx="1" fill="#222" />
            <path d={`M152 ${y + 16} h28`} stroke="#c9c9c9" strokeWidth="1.2" strokeDasharray="2.4 1.6" />
            <rect x="184" y={y + 13} width="32" height="3.4" rx="1" fill="#555" />
            <circle cx="232" cy={y + 11} r="8" fill="#fff" />
          </g>
        ))}
        <path d="M227 70 l10 10 M237 70 l-10 10" stroke="#111" strokeWidth="2.4" strokeLinecap="round" className="em-one" />
      </g>
    );
  }
  if (kind === 'uk') {
    // the British paper: a white sheet, names, emblems and a box on the right for the cross
    const rows = [50, 74, 98, 122];
    return (
      <g>
        <rect x="140" y="20" width="104" height="128" rx="6" fill="#fff" stroke="#7e7e7e" strokeWidth="2" />
        <text x="192" y="32" textAnchor="middle" fontSize="5.4" fontWeight="800" fill="#111" fontFamily={SANS}>
          Vote for only one candidate
        </text>
        <text x="192" y="40" textAnchor="middle" fontSize="4.4" fill="#444" fontFamily={SANS}>
          by putting a cross ✕ in the box
        </text>
        <path d="M146 44 H238" stroke="#111" strokeWidth="1" />
        {rows.map((y, i) => (
          <g key={y}>
            <rect x="149" y={y} width={[30, 34, 26, 32][i]} height="4" rx="1" fill="#111" />
            <rect x="149" y={y + 7} width="26" height="2.4" rx="1" fill="#999" />
            <rect x="149" y={y + 12} width={[24, 20, 26, 22][i]} height="2.6" rx="1" fill={['#e4a11b', '#2e9b45', '#d50032', '#0087dc'][i]} />
            <circle cx="203" cy={y + 8} r="6" fill={['#e4a11b', '#2e9b45', '#d50032', '#0087dc'][i]} opacity=".85" />
            <rect x="218" y={y} width="18" height="18" fill="#fff" stroke="#111" strokeWidth="1.3" />
            <path d={`M146 ${y + 21} H238`} stroke="#111" strokeWidth=".8" />
          </g>
        ))}
        <path d="M221 77 l12 12 M233 77 l-12 12" stroke="#111" strokeWidth="2.2" strokeLinecap="round" className="em-one" />
      </g>
    );
  }
  // the Australian paper: number every box
  return (
    <g>
      <rect x="140" y="20" width="104" height="128" rx="6" fill="url(#em-paper)" stroke="#7fa68b" strokeWidth="2" />
      <rect x="152" y="32" width="80" height="7" rx="2" fill="#1f5a46" opacity=".85" />
      <text x="192" y="52" textAnchor="middle" fontSize="7" fontWeight="800" letterSpacing="1.4" fill="#1f5a46" fontFamily={SANS}>
        BALLOT PAPER
      </text>
      {[
        [60, '1'],
        [82, '3'],
        [104, '2'],
        [126, '4'],
      ].map(([y, n]) => (
        <g key={String(y)}>
          <rect x="152" y={Number(y)} width="16" height="16" rx="2.5" fill="#fff" stroke="#1f5a46" strokeWidth="1.8" />
          <text x="160" y={Number(y) + 12.5} textAnchor="middle" fontSize="12" fontWeight="800" fill="#1f5a46" fontFamily={SANS} className="em-one">
            {n}
          </text>
          <rect x="174" y={Number(y) + 4} width={n === '1' ? 52 : 44} height="3.6" rx="1.8" fill="#7fa68b" />
          <rect x="174" y={Number(y) + 10} width="30" height="3" rx="1.5" fill="#a9c4b1" />
        </g>
      ))}
    </g>
  );
}

/** The ballot that drops in on the title screen, and which country it is. */
export function useHeroPaper() {
  const [paper, setPaper] = useState(0);
  return { paper, next: () => setPaper((p) => (p + 1) % HERO_PAPERS.length), label: HERO_PAPERS[paper].label };
}

/** The Elected ballot box with one country's paper above the slot; it drops in when `cast` is set. */
export function BallotBox({ kind, cast, className }: { kind: PaperKind; cast: boolean; className?: string }) {
  return <BallotHero paper={HERO_PAPERS.findIndex((x) => x.id === kind)} onCycle={() => {}} still cast={cast} className={className} />;
}

function BallotHero({ paper, onCycle, still, cast, className }: { paper: number; onCycle: () => void; still?: boolean; cast?: boolean; className?: string }) {
  return (
    <svg className={`em-hero ${still ? 'still' : ''} ${cast ? 'cast' : ''} ${className ?? ''}`} viewBox="0 0 420 300" role="img" aria-label="A ballot paper going into the Elected ballot box">
      <defs>
        <linearGradient id="em-box" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ead1a6" />
          <stop offset="1" stopColor="#c9a46c" />
        </linearGradient>
        <linearGradient id="em-lid" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#d9b98a" />
          <stop offset="1" stopColor="#bd965f" />
        </linearGradient>
        <linearGradient id="em-paper" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#f2f8f2" />
          <stop offset="1" stopColor="#dcebdf" />
        </linearGradient>
        <clipPath id="em-above">
          <rect x="0" y="0" width="420" height="158" />
        </clipPath>
      </defs>
      <ellipse cx="190" cy="282" rx="130" ry="9" fill="#000" opacity=".28" />
      {/* the ballot paper, sliding into the slot */}
      <g clipPath="url(#em-above)">
        <g className="em-paper" onAnimationIteration={(e) => e.target === e.currentTarget && onCycle()}>
          <g transform="rotate(-7 190 90)">
            <HeroPaper kind={HERO_PAPERS[paper].id} />
          </g>
          {/* the pencil */}
          <g className="em-pencil" transform="translate(228 18) rotate(32)">
            <rect x="0" y="0" width="12" height="70" rx="2" fill="#f2b632" />
            <rect x="0" y="0" width="4" height="70" fill="#e09a1c" />
            <rect x="0" y="-8" width="12" height="9" rx="2" fill="#e88aa0" />
            <rect x="0" y="-1" width="12" height="4" fill="#b9b9b9" />
            <path d="M0 70 L6 86 L12 70 Z" fill="#f0d6a8" />
            <path d="M4.2 81 L6 86 L7.8 81 Z" fill="#333" />
          </g>
        </g>
      </g>
      {/* the box */}
      <rect x="92" y="150" width="196" height="14" rx="4" fill="url(#em-lid)" />
      <rect x="150" y="153" width="80" height="6" rx="3" fill="#3a2914" />
      <path d="M98 164 H282 L276 276 H104 Z" fill="url(#em-box)" />
      <path d="M98 164 H282 V176 H98 Z" fill="#b98f55" opacity=".7" />
      <text x="190" y="218" textAnchor="middle" fontFamily="Instrument Sans, Helvetica, Arial, sans-serif" fontWeight="800" fontSize="22" letterSpacing="4" fill="#4a361f">
        ELECTED
      </text>
      <rect x="140" y="228" width="100" height="2.4" rx="1.2" fill="#4a361f" opacity=".5" />
      <text x="190" y="246" textAnchor="middle" fontFamily="Instrument Sans, Helvetica, Arial, sans-serif" fontWeight="700" fontSize="8" letterSpacing="2.2" fill="#6b5232">
        EVERY VOTE COUNTS
      </text>
      {/* seal */}
      <g transform="translate(262 176)">
        <rect x="0" y="0" width="14" height="40" rx="2" fill="#b3262f" />
        <text x="7" y="28" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#fff" transform="rotate(-90 7 24)" fontFamily="Instrument Sans, Helvetica, Arial, sans-serif">
          SEAL
        </text>
      </g>
      {/* the count */}
      <g className="em-count" transform="translate(312 92) rotate(4)">
        <rect x="0" y="0" width="78" height="104" rx="6" fill="#fbfbf8" stroke="#d9d6cc" />
        <text x="39" y="16" textAnchor="middle" fontSize="7.5" fontWeight="800" letterSpacing="1.6" fill="#7d7a70" fontFamily="Instrument Sans, Helvetica, Arial, sans-serif">
          COUNT
        </text>
        <rect x="10" y="22" width="58" height="1.2" fill="#e4e1d8" />
        <g stroke="#2b2b2b" strokeWidth="3" strokeLinecap="round">
          <path d="M18 34v22" className="em-t1" />
          <path d="M26 34v22" className="em-t2" />
          <path d="M34 34v22" className="em-t3" />
        </g>
        <g stroke="#9a978e" strokeWidth="2.4" strokeLinecap="round">
          <path d="M16 70v18M23 70v18M30 70v18M37 70v18M12 84l30-10" />
        </g>
      </g>
    </svg>
  );
}

/** "1.0.0" reads as "Version 1.0"; a patch release shows its third number ("1.0.2"). */
function appVersion() {
  const v = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '1.0.0';
  return v.replace(/^(\d+\.\d+)\.0$/, '$1');
}
