import { BlocPicker } from '../ui/BlocPicker';
import { SENATE_2025 } from '../data/parties';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { Avatar, AVATAR_HIDDEN, AVATAR_LABELS } from '../ui/Avatar';
import { Icon, Segments } from '../ui/common';
import { GeoMap } from '../ui/GeoMap';
import { backgroundsFor, SKILLS, SKILL_BUDGET, BELIEFS, BELIEF_LIMIT, BELIEF_POINTS, START_ROLES, PORTFOLIOS, FLAGSHIP, FLAGSHIP_LIMIT, POLICY_BELIEFS, isFlagship, partyFlagship, type Belief } from '../data/creator';
import { DEFAULT_PARTIES, type Party } from '../data/parties';
import { applyJurisdiction, partiesInPlay } from '../engine/jurisdiction';
import { pack } from '../data/statePack';
import { JUR, JURISDICTIONS, electionPhrase, setUsStateCode, setCaProvCode, statePollingDay, FIRST_STATE_ELECTION, isListNation, scenarioOf, type JurId } from '../engine/jur';
import { CA_PROVS, CA_LEGIS } from '../data/canada';
import { US_LEGIS, usStateCodes } from '../data/usState';
import { US_STATE_NAMES } from '../data/us';
import { JUR_NAME, JUR_ORDER, JUR_SHORT, JUR_TINT } from '../ui/jurs';
import { HERITAGE_NAMES } from '../data/heritageNames';
import { FIRST_F, FIRST_M, FIRST_X, LAST, HERITAGES, RELIGIONS, SEXUALITIES, GENDERS } from '../data/names';
import { SEATS, SEAT_BY_ID, STATES, STATE_NAMES } from '../engine/model';
import { AVATAR_COUNTS, randomAvatar } from '../engine/people';
import { ideologyOf, ideologyLabel, alignment } from '../engine/ideology';
import { Rng } from '../engine/rng';
import type { AvatarSpec, BeliefPick, Person, Settings, SkillId } from '../engine/types';
import { seatAtStart, START_DATES, FIRST_ELECTION, fmtDate, type CreatorConfig } from '../engine/setup';

const TABS = [
  { id: 'identity', name: 'Identity', icon: 'user' },
  { id: 'background', name: 'Background', icon: 'cap' },
  { id: 'skills', name: 'Skills', icon: 'chart' },
  { id: 'party', name: 'Party & Position', icon: 'flag' },
  { id: 'beliefs', name: 'Beliefs', icon: 'heart' },
  { id: 'settings', name: 'Game Settings', icon: 'cog' },
] as const;
type TabId = (typeof TABS)[number]['id'];

/** White or black text, whichever reads better on this colour. */
function inkOn(hex: string) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.36 ? '#111111' : '#ffffff';
}

const rng = new Rng((Date.now() ^ 0x9e3779b9) >>> 0);

function partyAllowedIn(party: string, state: string) {
  // (Australia's state-by-state party rules: nowhere else, where 'NT' is the Northwest Territories)
  if (scenarioOf(JUR.id) !== 'au') return true;
  if (party === 'LNP' || party === 'KAP') return state === 'QLD';
  if (party === 'CLP') return state === 'NT';
  if (party === 'CA') return state === 'SA';
  if (party === 'LIB' || party === 'NAT') return state !== 'QLD' && state !== 'NT';
  return true;
}

function randomName(gender: string, heritage?: string) {
  // a name that fits the family background chosen (when there is one)
  const h = heritage ? HERITAGE_NAMES[heritage] : undefined;
  if (h) {
    const own = gender === 'Female' ? h.f : gender === 'Male' ? h.m : FIRST_X;
    const eng = gender === 'Female' ? HERITAGE_NAMES['Anglo-Australian'].f : gender === 'Male' ? HERITAGE_NAMES['Anglo-Australian'].m : FIRST_X;
    return { first: rng.pick(h.anglo && rng.chance(h.anglo) ? eng : own), last: rng.pick(h.last) };
  }
  const first = gender === 'Female' ? rng.pick(FIRST_F) : gender === 'Male' ? rng.pick(FIRST_M) : rng.pick(FIRST_X);
  return { first, last: rng.pick(LAST) };
}

function randomSkills(): Record<SkillId, number> {
  const s = Object.fromEntries(SKILLS.map((k) => [k.id, 1])) as Record<SkillId, number>;
  let pts = SKILL_BUDGET - SKILLS.length;
  while (pts > 0) {
    const k = rng.pick(SKILLS).id;
    if (s[k] < 7) {
      s[k]++;
      pts--;
    }
  }
  return s;
}

function randomBeliefs(party: Party | undefined, faction: string): BeliefPick[] {
  const fac = party?.factions.find((f) => f.id === faction);
  const e = fac?.econ ?? party?.econ ?? 0;
  const so = fac?.social ?? party?.social ?? 0;
  const picks: BeliefPick[] = [];
  let pts = BELIEF_POINTS;
  const flag = (party ? partyFlagship(party) : FLAGSHIP.map((f) => f.id))
    .map((id) => FLAGSHIP.find((f) => f.id === id)!)
    .map((f) => ({ f, d: Math.hypot(f.econ * 8 - e, f.social * 8 - so) + rng.normal(0, 1.5) }))
    .sort((a, b) => a.d - b.d);
  for (const { f } of flag.slice(0, rng.int(1, 2))) {
    const st = rng.int(4, 7);
    picks.push({ id: f.id, strength: st });
    pts -= st;
  }
  const scored = POLICY_BELIEFS.map((b) => ({ b, s: b.econ * e + b.social * so + rng.normal(0, 2) }));
  scored.sort((a, b) => b.s - a.s);
  let policies = 0;
  for (const { b } of scored) {
    if (policies >= 6 || pts <= 0) break;
    if (picks.some((p) => b.conflicts?.includes(p.id) || BELIEFS.find((x) => x.id === p.id)?.conflicts?.includes(b.id))) continue;
    const st = Math.min(pts, rng.int(3, 6));
    picks.push({ id: b.id, strength: st });
    pts -= st;
    policies++;
  }
  return picks;
}

function initial(): CreatorConfig {
  if (JUR.state) return initialState();
  const gender = rng.pick(['Female', 'Male']) as Person['gender'];
  const age = rng.int(29, 55);
  const heritage = rng.weighted(HERITAGES, (h) => (h === 'Anglo-Australian' ? 6 : h === 'Other' ? 0.3 : 1));
  const seat = rng.pick(SEATS.filter((s) => s.holder !== 'ALP' || rng.chance(0.4)));
  const party = seat.state === 'QLD' ? rng.pick(['ALP', 'LNP']) : seat.state === 'NT' ? rng.pick(['ALP', 'CLP']) : rng.pick(['ALP', 'LIB', 'ALP', 'GRN', 'LIB', 'NAT']);
  const p = DEFAULT_PARTIES.find((x) => x.id === party)!;
  const faction = p.factions.length ? rng.pick(p.factions).id : '';
  return {
    ...randomName(gender),
    gender,
    age,
    heritage,
    religion: rng.pick(RELIGIONS.slice(0, 6)),
    sexuality: rng.weighted(SEXUALITIES, (s) => (s === 'Heterosexual' ? 10 : 1)),
    state: seat.state,
    seatId: seat.id,
    avatar: randomAvatar(rng, gender, age, heritage, true),
    backgrounds: [],
    skills: randomSkills(),
    party,
    faction,
    role: 'candidate',
    beliefs: randomBeliefs(p, faction),
    values: { pragmatism: 5, ambition: 6, boldness: 5, spin: 4 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: 'federal', seed: '', lifeEvents: 'normal', breakingNews: 'normal', recontest: 0.66 },
  };
}

/** A starting character for a state game: a seat in the Legislative Assembly. */
function initialState(): CreatorConfig {
  const gender = rng.pick(['Female', 'Male']) as Person['gender'];
  const age = rng.int(29, 55);
  const caQc = JUR.canada && (JUR.id === 'ca' || JUR.code === 'QC');
  const heritage = JUR.nordic
    ? (JUR.nordic === 'no' ? 'Norwegian' : JUR.nordic === 'se' ? 'Swedish' : JUR.nordic === 'fi' ? 'Finnish' : JUR.nordic === 'kh' ? 'Khmer' : 'Danish')
    : JUR.canada
    ? rng.weighted(HERITAGES, (h) => (h === 'Anglo-American' ? 6 : h === 'French-Canadian' ? (caQc ? 3 : 1) : ['Irish-Australian', 'Scottish-Australian', 'Italian', 'Chinese', 'Indian', 'Punjabi', 'Ukrainian', 'Filipino', 'German', 'First Nations'].includes(h) ? 0.6 : 0))
    : rng.weighted(HERITAGES, (h) => (h === 'Anglo-Australian' ? 6 : h === 'Other' ? 0.3 : 1));
  const seat = rng.pick(SEATS.filter((s) => !s.list && (s.holder !== 'ALP' || rng.chance(0.4))));
  const right = seat.state === 'QLD' ? 'LNP' : seat.state === 'NT' ? 'CLP' : 'LIB';
  // Canada: a party of the parliament (the federal parties, or the province's own)
  const caParties = JUR.canada || JUR.nordic ? DEFAULT_PARTIES.filter((x) => x.id !== 'IND' && x.id !== 'OTH' && !x.custom && (x.id !== 'BQ' || seat.state === 'QC')).map((x) => x.id) : [];
  // Cambodia is played from the opposition the regime keeps off the ballot
  const party = JUR.oneParty ? 'ALP' : JUR.nordic ? (rng.chance(0.6) ? rng.pick(['ALP', 'LIB']) : rng.pick(caParties.filter((p) => !DEFAULT_PARTIES.find((x) => x.id === p)?.states))) : JUR.canada ? (rng.chance(0.75) ? rng.pick(['ALP', 'LIB']) : rng.pick(caParties)) : seat.holder === 'NAT' && seat.state !== 'QLD' ? 'NAT' : seat.holder === 'ONP' && rng.chance(0.5) ? 'ONP' : rng.pick(['ALP', right, 'ALP', 'GRN', right]);
  const p = DEFAULT_PARTIES.find((x) => x.id === party)!;
  const faction = p.factions.length ? rng.pick(p.factions).id : '';
  return {
    ...randomName(gender, heritage), gender, age, heritage, religion: rng.pick(RELIGIONS.slice(0, 6)), sexuality: rng.weighted(SEXUALITIES, (s) => (s === 'Heterosexual' ? 10 : 1)),
    state: seat.state, seatId: seat.id, avatar: randomAvatar(rng, gender, age, heritage), backgrounds: [], skills: randomSkills(), party, faction, role: 'candidate',
    beliefs: randomBeliefs(p, faction), values: { pragmatism: 5, ambition: 6, boldness: 5, spin: 4 },
    settings: { difficulty: 'normal', events: 'normal', scandals: 'normal', pollAccuracy: 'normal', aiAggression: 'normal', ironman: false, start: 'jan2025', jurisdiction: JUR.id, seed: '', lifeEvents: 'normal', breakingNews: 'normal', recontest: 0.66 },
  };
}

/** Choose the parliament. Every parliament runs alongside the one you choose, week by week. */
function JurisdictionPicker({ value, onChange, compact, aboutOnly, usState, onUsState, caProv, onCaProv }: { value: JurId; onChange: (j: JurId) => void ; compact?: boolean; aboutOnly?: boolean; usState?: string; onUsState?: (code: string) => void; caProv?: string; onCaProv?: (code: string) => void }) {
  const about: Record<JurId, string> = {
    federal: 'House of Representatives (150 seats) and the Senate. The federal election is on 3 May 2025 (the next is due by 2028).',
    nsw: 'NSW Legislative Assembly (93 seats) and Legislative Council. Fixed four-year terms: the next state election is on 27 March 2027.',
    vic: 'Victorian Legislative Assembly (88 seats) and Legislative Council (40 members, eight regions). Fixed terms: the next state election is on 28 November 2026.',
    nz: 'New Zealand House of Representatives: 72 electorates won first past the post and list seats from the party vote (MMP), 123 members after 2023. The next general election is on 7 November 2026.',
    qld: 'Queensland Legislative Assembly (93 seats). One house only, and an LNP government elected in 2024. Fixed terms: the next state election is on 28 October 2028.',
    wa: 'WA Legislative Assembly (59 seats) and a 37-member Legislative Council elected statewide. A January 2025 start meets the Labor landslide parliament of 2021 (on the new districts) with the 8 March 2025 election ahead; later starts follow the 2025 result (Labor 46). Fixed terms: then 10 March 2029.',
    sa: 'SA House of Assembly (47 seats) and a 22-member Legislative Council, half elected each time. Starts before March 2026 meet the parliament elected in 2022 (on the new districts) with the 21 March 2026 election ahead; later starts follow the 2026 result, with One Nation the new force. Fixed terms: then 16 March 2030.',
    tas: 'Tasmanian House of Assembly: 35 members, seven from each of five divisions, elected by Hare-Clark, as elected in July 2025, with a Liberal minority government. You run on your party’s ticket in a division, like a Senate ticket: the party wins a seat per quota and its strongest candidates take them. The Legislative Council’s periodic contests are not played. Terms are not fixed: the next election is due by mid-2029.',
    act: 'ACT Legislative Assembly: 25 members, five from each of five electorates, elected by Hare-Clark, one house, and a Labor minority government with the Greens. You run on your party’s ticket in an electorate: the party wins a seat per quota and its strongest candidates take them. Fixed terms: the next territory election is on 21 October 2028.',
    nt: 'NT Legislative Assembly (25 divisions), one house, and a Country Liberal government elected in 2024. Fixed terms: the next territory election is on 26 August 2028.',
    usst: 'A state legislature: the state House (or Assembly) elected every two years in most states, the state Senate, and a Governor elected statewide. Real seat counts and party strength from January 2025; the districts are drawn for the game from the state’s congressional districts.',
    ca: 'The House of Commons: 343 ridings, first past the post, as it stands in December 2026: a Liberal majority under Mark Carney (176 seats), the Conservatives under Pierre Poilievre the Official Opposition, the Bloc Québécois and the NDP. Fixed elections: the next is due on 15 October 2029, unless one is called sooner.',
    no: 'The Storting: 169 representatives from 19 constituencies, elected by party-list proportional representation with 19 levelling seats, as elected in September 2025: Jonas Gahr Støre’s Labour minority government, with the Progress Party the largest opposition party. You stand on your party’s list in a constituency; the nomination meeting ranks the list by popularity. Fixed four-year terms: the next election is on 10 September 2029, and the local elections on 13 September 2027.',
    se: 'The Riksdag: 349 members from 29 constituencies, elected by party-list proportional representation (310 fixed and 39 adjustment seats), as elected in September 2026: Ulf Kristersson’s Moderate-led minority government with the Christian Democrats and Liberals, supported by the Sweden Democrats. You stand on your party’s ballot paper in a constituency, ranked by the nomination process. The next election, with the regional and municipal elections, is on 8 September 2030.',
    dk: 'The Folketing: 179 members, 175 from ten multi-member constituencies (with 40 compensatory seats) and two each from Greenland and the Faroe Islands, elected by open-list PR in March 2026: Mette Frederiksen’s third government (Social Democrats, Green Left, Moderates and Social Liberals). Personal votes decide who fills a party’s seats. The next election is due by March 2030; the municipal and regional elections in November 2029.',
    fi: 'The Eduskunta: 200 members from 13 electoral districts, elected by open-list proportional representation (D’Hondt, no threshold), as elected in April 2023: Petteri Orpo’s coalition of the National Coalition Party, the Finns Party, the Swedish People’s Party and the Christian Democrats. Personal votes alone decide who fills a party’s seats. The next parliamentary election is on 18 April 2027, three months after the game opens, with the Social Democrats ahead in the polls; the President (Alexander Stubb, elected in 2024) is next elected in January 2030.',
    kh: 'The National Assembly: 125 members from 25 provinces, elected by closed-list proportional representation. The Cambodian People’s Party has governed since 1979 and holds 120 seats; Hun Manet succeeded his father Hun Sen as Prime Minister in 2023. The main opposition, the Candlelight Party, was struck off the 2023 ballot. A one-party state plays differently: your party must win the right to stand before it can win votes, organising under surveillance, lawsuits and arrests. The commune elections are on 6 June 2027; the next general election is on 23 July 2028.',
    caprov: 'A provincial legislature: one house elected first past the post, with a Premier. Every province as it stands in December 2026, with its members, parties and last election by riding.',
    us: 'The United States Congress: the House of Representatives (435 districts, first past the post, every two years) and the Senate (100, a third elected every two years), with a Republican President. The midterms are on 3 November 2026; the presidential election on 7 November 2028.',
  };
  // a country played on its own (New Zealand) has one parliament to choose
  const own = JURISDICTIONS[value]?.nation;
  const us = value === 'us' || value === 'usst';
  const ca = value === 'ca' || value === 'caprov';
  // every nation is its own scenario: nothing to pick between
  const nordic = false as boolean;
  if (aboutOnly) return <p className="tiny muted jur-about" data-noloc>{about[value]}{ca ? ' The House of Commons and your province’s legislature run alongside each other week by week; you can move between them later.' : us ? ' Congress and your state’s legislature run alongside each other week by week; you can move between them later.' : own ? '' : ' Whichever you choose, the other parliaments run alongside it week by week.'}</p>;
  if (nordic)
    return (
      <div className={`setting jur-pick ${compact ? 'compact' : ''}`} data-noloc>
        <div>
          <b className="small">Country</b>
          {!compact && <div className="tiny muted">{about[value]}</div>}
        </div>
        <div className="segctl jur-grid">
          {(['no', 'se', 'dk'] as const).map((j) => (
            <button key={j} className={value === j ? 'on' : ''} style={value === j ? { background: JUR_TINT[j], borderColor: JUR_TINT[j], color: '#fff' } : undefined} onClick={() => onChange(j)}>
              {JUR_NAME[j]} ({JURISDICTIONS[j].house})
            </button>
          ))}
        </div>
      </div>
    );
  if (ca)
    return (
      <div className={`setting jur-pick ${compact ? 'compact' : ''}`} data-noloc>
        <div>
          <b className="small">Play In</b>
          {!compact && <div className="tiny muted">{about[value]}</div>}
        </div>
        <div className="segctl jur-grid">
          <button className={value === 'ca' ? 'on' : ''} style={value === 'ca' ? { background: JUR_TINT.ca, borderColor: JUR_TINT.ca, color: '#fff' } : undefined} onClick={() => onChange('ca')}>
            Federal (House of Commons)
          </button>
          <button className={value === 'caprov' ? 'on' : ''} style={value === 'caprov' ? { background: JUR_TINT.caprov, borderColor: JUR_TINT.caprov, color: '#fff' } : undefined} onClick={() => onChange('caprov')}>
            Provincial (Legislature)
          </button>
        </div>
        {value === 'caprov' && (
          <label className="small us-statepick">
            Province{' '}
            <select value={caProv ?? 'ON'} onChange={(e) => onCaProv?.(e.target.value)}>
              {CA_PROVS.map((c) => (
                <option key={c} value={c}>
                  {CA_LEGIS[c].name} ({CA_LEGIS[c].member}s)
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    );
  if (us)
    return (
      <div className={`setting jur-pick ${compact ? 'compact' : ''}`} data-noloc>
        <div>
          <b className="small">Play In</b>
          {!compact && <div className="tiny muted">{about[value]}</div>}
        </div>
        <div className="segctl jur-grid">
          <button className={value === 'us' ? 'on' : ''} style={value === 'us' ? { background: JUR_TINT.us, borderColor: JUR_TINT.us, color: '#fff' } : undefined} onClick={() => onChange('us')}>
            US Federal (Congress)
          </button>
          <button className={value === 'usst' ? 'on' : ''} style={value === 'usst' ? { background: JUR_TINT.usst, borderColor: JUR_TINT.usst, color: '#fff' } : undefined} onClick={() => onChange('usst')}>
            US State (Legislature)
          </button>
        </div>
        {value === 'usst' && (
          <label className="small us-statepick">
            State{' '}
            <select value={usState ?? 'PA'} onChange={(e) => onUsState?.(e.target.value)}>
              {usStateCodes().map((c) => (
                <option key={c} value={c}>
                  {US_STATE_NAMES[c]} — {US_LEGIS[c].lower === 'Legislature' ? 'Legislature' : US_LEGIS[c].lower} ({US_LEGIS[c].n}){US_LEGIS[c].up[0] ? `, Senate (${US_LEGIS[c].up[0]})` : ''}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    );
  if (own)
    return (
      <div className={`setting jur-pick ${compact ? 'compact' : ''}`} data-noloc>
        <div>
          <b className="small">Parliament</b>
          {!compact && <div className="tiny muted">{about[value]}</div>}
        </div>
        <div className="segctl jur-grid">
          <button className="on" style={{ background: JUR_TINT[value], borderColor: JUR_TINT[value], color: '#fff' }}>{JUR_NAME[value]}</button>
        </div>
      </div>
    );
  return (
    <div className={`setting jur-pick ${compact ? 'compact' : ''}`} data-noloc>
      <div>
        <b className="small">Parliament</b>
        {!compact && <div className="tiny muted">{about[value]} Whichever you choose, the other parliaments run alongside it week by week.</div>}
      </div>
      <div className="segctl jur-grid">
        {JUR_ORDER.map((j) => (
          <button key={j} className={value === j ? 'on' : ''} style={value === j ? { background: JUR_TINT[j], borderColor: JUR_TINT[j], color: '#fff' } : undefined} onClick={() => onChange(j)} title={JUR_NAME[j]}>
            {j === 'federal' ? 'Federal' : JUR_SHORT[j]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Creator() {
  const [cfg, setCfg] = useState<CreatorConfig>(initial);
  const [tab, setTab] = useState<TabId>('identity');
  const [parties, setParties] = useState<Party[]>(() => structuredClone(DEFAULT_PARTIES));
  const setScreen = useStore((s) => s.setScreen);
  const start = useStore((s) => s.start);
  const toast = useStore((s) => s.toast);
  const up = (patch: Partial<CreatorConfig>) => setCfg((c) => ({ ...c, ...patch }));
  const setUsState = (code: string) => {
    setUsStateCode(code);
    applyJurisdiction('usst');
    const fresh = initial();
    setCfg((c) => ({ ...c, state: fresh.state, seatId: fresh.seatId, party: fresh.party, faction: fresh.faction, role: 'candidate', beliefs: fresh.beliefs, startVote: undefined, seatSwings: undefined, settings: { ...c.settings, jurisdiction: 'usst', usState: code, start: 'jan2025' } }));
    setParties(structuredClone(DEFAULT_PARTIES));
  };
  const setCaProv = (code: string) => {
    setCaProvCode(code);
    applyJurisdiction('caprov');
    const fresh = initial();
    setCfg((c) => ({ ...c, state: fresh.state, seatId: fresh.seatId, party: fresh.party, faction: fresh.faction, role: 'candidate', beliefs: fresh.beliefs, startVote: undefined, seatSwings: undefined, settings: { ...c.settings, jurisdiction: 'caprov', caProv: code, start: 'jan2025' } }));
    setParties(structuredClone(DEFAULT_PARTIES));
  };
  const setJur = (j: JurId) => {
    if (j === cfg.settings.jurisdiction) return;
    if (j === 'caprov') {
      setCaProv(cfg.settings.caProv ?? 'ON');
      return;
    }
    if (j === 'usst') {
      setUsState(cfg.settings.usState ?? (cfg.state && US_LEGIS[cfg.state] ? cfg.state : 'PA'));
      return;
    }
    applyJurisdiction(j);
    const fresh = initial();
    // keep the person; the seat, party and settings follow the new parliament
    setCfg((c) => ({ ...c, state: fresh.state, seatId: fresh.seatId, party: fresh.party, faction: fresh.faction, role: 'candidate', beliefs: fresh.beliefs, startVote: undefined, seatSwings: undefined, settings: { ...c.settings, jurisdiction: j, start: 'jan2025' } }));
    setParties(structuredClone(DEFAULT_PARTIES));
  };
  const party = cfg.party === 'NEW' ? undefined : parties.find((p) => p.id === cfg.party);
  const color = cfg.party === 'NEW' ? cfg.newParty?.color ?? '#7a4bb3' : party?.color ?? '#1f5a46';
  const seat = SEAT_BY_ID[cfg.seatId];

  const bonus = useMemo(() => {
    const b: Partial<Record<SkillId, number>> = {};
    for (const id of cfg.backgrounds) for (const [k, v] of Object.entries(backgroundsFor(JUR.id).find((x) => x.id === id)?.skills ?? {})) b[k as SkillId] = (b[k as SkillId] ?? 0) + (v as number);
    return b;
  }, [cfg.backgrounds]);
  const spent = Object.values(cfg.skills).reduce((a, b) => a + b, 0);

  const problems: Record<TabId, string | null> = {
    identity: !cfg.first.trim() || !cfg.last.trim() ? 'Enter a name' : !seat ? 'Choose an electorate' : null,
    background: cfg.backgrounds.length > 3 ? 'Choose up to 3 stories' : null,
    skills: spent > SKILL_BUDGET ? `You have spent ${spent - SKILL_BUDGET} points too many` : null,
    party: roleProblem(cfg, seat ? seatAtStart(seat.id, START_DATES[cfg.settings.start]).holder : undefined, seat?.state),
    beliefs: !cfg.beliefs.some((b) => isFlagship(b.id)) ? 'Choose at least one flagship belief' : cfg.beliefs.filter((b) => !isFlagship(b.id)).length < 3 ? 'Choose at least 3 policy beliefs' : cfg.beliefs.reduce((a, b) => a + b.strength, 0) > BELIEF_POINTS ? 'Too many belief points' : null,
    settings: null,
  };
  const idx = TABS.findIndex((t) => t.id === tab);
  const firstProblem = TABS.find((t) => problems[t.id]);

  const finish = () => {
    if (firstProblem) {
      setTab(firstProblem.id);
      toast(problems[firstProblem.id]!);
      return;
    }
    const finalSkills = Object.fromEntries(SKILLS.map((s) => [s.id, Math.max(0, Math.min(10, cfg.skills[s.id] + (bonus[s.id] ?? 0)))])) as Record<SkillId, number>;
    start({ ...cfg, skills: finalSkills, partyEdits: Object.fromEntries(parties.map((p) => [p.id, { name: p.name, short: p.short, color: p.color, econ: p.econ, social: p.social }])) });
  };

  return (
    <div className="creator-screen" style={{ ['--party' as string]: color, ['--party-tint' as string]: `${color}22`, ['--party-ink' as string]: inkOn(color) }}>
      <div className="creator-backdrop" aria-hidden="true">
        <GeoMap key={cfg.settings.jurisdiction + cfg.settings.start} fill={(id) => (SEAT_BY_ID[id] ? DEFAULT_PARTIES.find((p) => p.id === seatAtStart(id, START_DATES[cfg.settings.start]).holder)?.color : undefined) ?? '#999'} interactive={false} selected={cfg.seatId} />
      </div>
      <div className="creator-card">
        <div className="creator-head" style={{ background: `linear-gradient(90deg, ${color}26, ${color}0d)` }}>
          <button className="btn icon-btn" onClick={() => setScreen('menu')} aria-label="Back to Menu">
            <Icon name="back" />
          </button>
          <Avatar spec={cfg.avatar} party={color} size={56} rounded="circle" />
          <div className="grow">
            <div className="creator-name">
              {cfg.first || 'First'} {cfg.last || 'Last'}
            </div>
            <div className="small muted">
              {cfg.gender}, age {cfg.age} · {seat?.name ?? 'No electorate'}
            </div>
          </div>
          <span className="pill" style={{ background: `${color}22`, color }}>
            <span className="dot" style={{ background: color }} />
            {cfg.party === 'NEW' ? cfg.newParty?.short || 'New party' : party?.short}
          </span>
        </div>
        <div className="creator-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={`ctab ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>
              <Icon name={t.icon} size={17} />
              <span>{t.name}</span>
              {problems[t.id] && <i className="warn-dot" title={problems[t.id]!} />}
            </button>
          ))}
        </div>
        <div className="creator-body">
          {tab === 'identity' && (
            <>
              <IdentityTab cfg={cfg} up={up} color={color} picker={<JurisdictionPicker value={cfg.settings.jurisdiction} onChange={setJur} compact usState={cfg.settings.usState} onUsState={setUsState} caProv={cfg.settings.caProv} onCaProv={setCaProv} />} about={<JurisdictionPicker value={cfg.settings.jurisdiction} onChange={setJur} aboutOnly />} />
            </>
          )}
          {tab === 'background' && <BackgroundTab cfg={cfg} up={up} />}
          {tab === 'skills' && <SkillsTab cfg={cfg} up={up} bonus={bonus} spent={spent} color={color} />}
          {tab === 'party' && <PartyTab cfg={cfg} up={up} parties={parties} setParties={setParties} />}
          {tab === 'beliefs' && <BeliefsTab cfg={cfg} up={up} party={party} color={color} />}
          {tab === 'settings' && (
            <>
              <JurisdictionPicker value={cfg.settings.jurisdiction} onChange={setJur} usState={cfg.settings.usState} onUsState={setUsState} caProv={cfg.settings.caProv} onCaProv={setCaProv} />
              <SettingsTab cfg={cfg} up={up} />
            </>
          )}
        </div>
        <div className="creator-foot">
          <button className="btn lg" disabled={idx === 0} onClick={() => setTab(TABS[idx - 1].id)} aria-label="Previous">
            <Icon name="back" />
          </button>
          <div className="grow small muted foot-msg">{problems[tab] ?? (tab === 'settings' ? 'Ready when you are.' : '')}</div>
          {idx < TABS.length - 1 ? (
            <button className="btn primary lg" onClick={() => setTab(TABS[idx + 1].id)} title={problems[tab] ?? ''}>
              Next <Icon name="fwd" />
            </button>
          ) : (
            <button className="btn primary lg" data-sfx="toll" onClick={finish} title={firstProblem ? problems[firstProblem.id]! : ''}>
              Start Career <Icon name="fwd" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function roleProblem(cfg: CreatorConfig, holder?: string, state?: string): string | null {
  if (!state) return 'Choose an electorate first';
  if (cfg.party !== 'NEW' && cfg.party !== 'IND' && !partyAllowedIn(cfg.party, state)) return `That party does not contest seats in ${state}. Change party or electorate.`;
  if (cfg.party === 'NEW' && !cfg.newParty?.name.trim()) return 'Name your new party';
  if (JUR.id === 'nz' && state === 'MAO' && cfg.party !== 'IND' && !/Māori/.test(cfg.heritage ?? '')) return 'The parties stand only Māori candidates in the Māori electorates: choose Māori heritage or a general electorate.';
  const needsSeat = ['backbencher', 'frontbencher', 'leader'].includes(cfg.role);
  if (JUR.id === 'nz' && cfg.party === 'TPM' && !cfg.listOnly && !SEAT_BY_ID[cfg.seatId]?.maori && cfg.role === 'candidate') return 'Te Pāti Māori stands candidates only in the Māori electorates. Choose a Māori electorate, or stand on the party list.';
  if (needsSeat && cfg.listOnly && JUR.mmp) {
    if (!SEATS.some((d) => d.list && d.holder === cfg.party)) return 'Your party has no list MPs. Choose an electorate it holds, or start as a candidate.';
  } else if (cfg.role === 'leader' && (cfg.party === 'NEW' || (cfg.party !== 'IND' && !SEATS.some((d) => d.holder === cfg.party || (cfg.party === 'LNP' && d.holder === 'LIB'))))) {
    // a party with no seats at all (Cambodia's opposition, a small party anywhere) is led from outside parliament:
    // its leader heads its list wherever they choose to stand
  } else if (needsSeat && holder !== cfg.party) {
    // a multi-member constituency: any of its places your party holds will do
    const e = SEAT_BY_ID[cfg.seatId]?.electorate;
    if (!e || !SEATS.some((d) => d.electorate === e && d.holder === cfg.party)) return `Your party does not hold ${e ? 'a seat in this' : 'this'} electorate. Choose ${e ? 'one where it does' : 'a seat it holds'}, or start as a candidate.`;
  }
  if (cfg.role === 'leader' && cfg.party === 'IND') return 'Independents do not have a party leader';
  if (cfg.party === 'NEW' && !['member', 'candidate', 'leader'].includes(cfg.role)) return 'A brand-new party has no members of parliament: start as its leader, a candidate or a party member';
  if (cfg.party === 'IND' && cfg.role === 'member') return 'Independents start as candidates';
  if (cfg.role === 'senator' && JUR.unicameral) return `${JUR.name.replace(/^the /, 'The ')} has no ${JUR.id === 'tas' ? 'elected upper house in the game' : 'upper house'}: start as a candidate, member or MP instead.`;
  if (cfg.role === 'senator') {
    const set = cfg.party === 'LNP' ? ['LIB', 'NAT'] : [cfg.party];
    const held = Object.entries(SENATE_2025[cfg.state] ?? {}).some(([p, n]) => set.includes(p) && n > 0);
    if (!held) return `Your party holds no Senate seats for ${cfg.state}. Choose another party or state.`;
  }
  if (cfg.role === 'frontbencher' && cfg.party === 'GRN') return null;
  // the United States: the Cabinet comes from outside Congress, and the President leads his party
  if (JUR.presidential && cfg.role === 'frontbencher') return 'Cabinet secretaries are appointed from outside Congress: start in the House or the Senate.';
  if (JUR.presidential && cfg.role === 'leader' && cfg.party === 'LIB') return 'The Republicans are led by the President. Start in the House or the Senate and win the nomination in 2028.';
  return null;
}

type TabProps = { cfg: CreatorConfig; up: (p: Partial<CreatorConfig>) => void };

// ---------------------------------------------------------------- identity
function IdentityTab({ cfg, up, color, picker, about }: TabProps & { color: string; picker?: ReactNode; about?: ReactNode }) {
  const [cat, setCat] = useState<keyof AvatarSpec>('hair');
  const [idTab, setIdTab] = useState<'general' | 'appearance' | 'seat'>('general');
  const [q, setQ] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useStore((s) => s.toast);
  const groups: { name: string; cats: (keyof AvatarSpec)[] }[] = [
    { name: 'Face', cats: ['skin', 'head', 'eyes', 'eyeColor', 'brows', 'nose', 'mouth', 'ears'] },
    { name: 'Hair', cats: ['hair', 'hairColor', 'facialHair'] },
    { name: 'Style', cats: ['clothing', 'hat', 'glasses', 'accessory'] },
    { name: 'Age', cats: ['grey', 'wrinkles'] },
  ];
  const catName: Record<string, string> = { skin: 'Skin tone', head: 'Face shape', ears: 'Ears', eyes: 'Eyes', eyeColor: 'Eye colour', brows: 'Brows', nose: 'Nose', mouth: 'Mouth', hair: 'Hairstyle', hairColor: 'Hair colour', facialHair: 'Facial hair', glasses: 'Glasses', clothing: 'Outfit', hat: 'Hats', accessory: 'Accessories', bg: 'Background', grey: 'Greying', wrinkles: 'Wrinkles' };
  const value = (c: keyof AvatarSpec) => cfg.avatar[c] ?? 0;
  const shuffleOne = () => {
    const n = AVATAR_COUNTS[cat];
    const options = Array.from({ length: n }, (_, i) => i).filter((i) => !AVATAR_HIDDEN[cat]?.includes(i) && i !== value(cat));
    up({ avatar: { ...cfg.avatar, [cat]: rng.pick(options) } });
  };
  const seats = SEATS.filter((s) => !s.list && s.state === cfg.state && s.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="identity v2">
      <div className="identity-side sticky">
        {picker}
        <div className="portrait">
          <Avatar spec={cfg.avatar} party={color} size={262} rounded={14} />
        </div>
        <div className="portrait-name">
          <b>{cfg.first} {cfg.last}</b>
          <span className="tiny muted">{cfg.gender} · {cfg.age} · {cfg.heritage}</span>
        </div>
        <button className="btn" onClick={() => {
          const g = rng.pick(['Female', 'Male']) as Person['gender'];
          const age = rng.int(28, 50);
          const h = rng.pick(HERITAGES);
          up({ gender: g, age, heritage: h, avatar: randomAvatar(rng, g, age, h, true), ...randomName(g, h) });
        }}>
          Surprise Me
        </button>
        <div className="row">
          <button
            className="btn grow"
            onClick={() => {
              const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = `${cfg.first}-${cfg.last}-character.json`;
              a.click();
            try { navigator.clipboard?.writeText(JSON.stringify(cfg, null, 2)).catch(() => undefined); } catch { /* clipboard unavailable */ }
            }}
          >
            Export
          </button>
          <button className="btn grow" onClick={() => fileRef.current?.click()}>
            Import
          </button>
          <input ref={fileRef} type="file" hidden accept=".json,application/json" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              const c = JSON.parse(await f.text());
              if (!c.first || !c.avatar) throw new Error();
              up(c);
            } catch {
              toast('That file is not a character export.');
            }
          }} />
        </div>
        {about}
      </div>
      <div className="identity-main">
        <div className="id-tabs" role="tablist">
          {(['general', 'appearance', 'seat'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={idTab === t} className={`id-tab ${idTab === t ? 'on' : ''}`} onClick={() => setIdTab(t)}>
              {t === 'general' ? 'General' : t === 'appearance' ? 'Appearance' : 'Electorate'}
            </button>
          ))}
        </div>
        <div className="id-panel">
          {idTab === 'general' && (
            <div className="identity-form">
        <div className="row between">
          <div className="section-title">Name</div>
          <button className="btn icon-btn" onClick={() => up(randomName(cfg.gender, cfg.heritage))} title="Random Name" aria-label="Random Name">
            <Icon name="dice" />
          </button>
        </div>
        <div className="row">
          <input className="input" value={cfg.first} onChange={(e) => up({ first: e.target.value })} placeholder="First name" aria-label="First name" />
          <input className="input" value={cfg.last} onChange={(e) => up({ last: e.target.value })} placeholder="Last name" aria-label="Last name" />
        </div>
        <div className="divider" />
        <div className="grid2">
          <label className="field">
            Gender
            <select className="input" value={cfg.gender} onChange={(e) => up({ gender: e.target.value as Person['gender'] })}>
              {GENDERS.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="row between">
              <span>Age</span>
              <b className="num">{cfg.age}</b>
            </span>
            <input type="range" min={18} max={80} value={cfg.age} onChange={(e) => up({ age: +e.target.value })} style={{ accentColor: color }} />
          </label>
        </div>
        <label className="field">
          Heritage
          <select className="input" value={cfg.heritage} onChange={(e) => up({ heritage: e.target.value })}>
            {HERITAGES.map((h) => (
              <option key={h}>{h}</option>
            ))}
          </select>
        </label>
        <div className="grid2">
          <label className="field">
            Religion
            <select className="input" value={cfg.religion} onChange={(e) => up({ religion: e.target.value })}>
              {RELIGIONS.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Sexuality
            <select className="input" value={cfg.sexuality} onChange={(e) => up({ sexuality: e.target.value })}>
              {SEXUALITIES.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="tiny muted">Identity shapes your story and can unlock community networks and events. It never costs you skill points.</p>
            </div>
          )}
          {idTab === 'seat' && (
            <div className="identity-form">
        <div className="grid2">
          <label className="field">
            {JUR.vic ? 'Region' : JUR.mmp ? 'Island' : 'Home State'}
            <select className="input" value={cfg.state} onChange={(e) => {
              const st = e.target.value;
              const first = SEATS.find((s) => s.state === st)!;
              up({ state: st, seatId: first.id });
            }}>
              {STATES.map((s) => (
                <option key={s} value={s}>
                  {STATE_NAMES[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Find an Electorate
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search seats" />
          </label>
        </div>
        {JUR.mmp && (
          // MMP: stand on the party list only, or start as one of the party's list MPs
          <button className={`seat-opt list-opt ${cfg.listOnly ? 'on' : ''}`} onClick={() => up({ listOnly: !cfg.listOnly })} aria-pressed={!!cfg.listOnly}>
            <span className="dot" style={{ background: '#6b7280' }} />
            <span className="grow">
              <b>Party List</b> <span className="tiny muted">(List MP)</span>
              <span className="tiny muted" style={{ display: 'block' }}>
                {cfg.listOnly
                  ? `On: ${['backbencher', 'frontbencher', 'leader'].includes(cfg.role) ? 'you start as one of your party’s list MPs' : 'you stand on the party list only, with no electorate'}. The electorate below is just where you live.`
                  : 'Stand on the party list instead of in an electorate. Parties rank their lists: the higher your place, the surer your seat.'}
              </span>
            </span>
            <span className="tiny">{cfg.listOnly ? '✓' : ''}</span>
          </button>
        )}
        <div className="seat-list" role="listbox" aria-label="Electorate">
          {seats.map((s) => {
            // who holds it on the chosen start date (before May 2025: the 2022 parliament)
            const at = seatAtStart(s.id, START_DATES[cfg.settings.start]);
            const p = DEFAULT_PARTIES.find((x) => x.id === at.holder)!;
            return (
              <button key={s.id} role="option" aria-selected={cfg.seatId === s.id} className={`seat-opt ${cfg.seatId === s.id ? 'on' : ''}`} onClick={() => up({ seatId: s.id })}>
                <span className="dot" style={{ background: p.color }} />
                <span className="grow">{s.name}</span>
                <span className="tiny muted">
                  {p.short} {at.margin.toFixed(1)}% · {s.cls === 'inner' ? 'inner metro' : s.cls === 'outer' ? 'outer metro' : s.cls}
                </span>
              </button>
            );
          })}
        </div>
            </div>
          )}
          {idTab === 'appearance' && (
      <div className="avatar-builder">
        <div className="avb-head">
          {groups.map((gr) => (
            <div key={gr.name} className="avb-group">
              <span className="avb-group-name">{gr.name}</span>
              <div className="avb-tabs" role="tablist">
                {gr.cats.map((c) => (
                  <button key={c} role="tab" aria-selected={cat === c} className={`avb-tab ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>
                    {catName[c]}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="avb-bar">
          <b className="small">{catName[cat]}</b>
          <span className="tiny muted">{AVATAR_LABELS[cat][value(cat)]}</span>
          <button className="btn sm" style={{ marginLeft: 'auto' }} onClick={shuffleOne}>
            <Icon name="dice" /> Random {catName[cat].toLowerCase()}
          </button>
        </div>
        <div className="avatar-options">
          {Array.from({ length: AVATAR_COUNTS[cat] }, (_, i) => i)
            .filter((i) => !AVATAR_HIDDEN[cat]?.includes(i))
            .map((i) => (
              <button key={i} className={`avatar-opt ${value(cat) === i ? 'on' : ''}`} onClick={() => up({ avatar: { ...cfg.avatar, [cat]: i } })} title={AVATAR_LABELS[cat][i]} aria-label={AVATAR_LABELS[cat][i]} aria-pressed={value(cat) === i}>
                <Avatar spec={{ ...cfg.avatar, [cat]: i }} party={color} size={64} rounded={8} />
                <span className="tiny">{AVATAR_LABELS[cat][i]}</span>
              </button>
            ))}
        </div>
      </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- background
function BackgroundTab({ cfg, up }: TabProps) {
  const toggle = (id: string) => {
    if (cfg.backgrounds.includes(id)) up({ backgrounds: cfg.backgrounds.filter((x) => x !== id) });
    else if (cfg.backgrounds.length < 3) up({ backgrounds: [...cfg.backgrounds, id] });
  };
  return (
    <div>
      <div className="row between" style={{ marginBottom: 10 }}>
        <div className="section-title" style={{ margin: 0 }}>Background Stories</div>
        <div className="row">
          <span className="small muted">{cfg.backgrounds.length}/3 selected</span>
          <button className="btn icon-btn" aria-label="Random stories" onClick={() => {
            const pool = backgroundsFor(JUR.id).filter((b) => !blocked(b.id, cfg));
            const picks: string[] = [];
            for (const b of rng.shuffle(pool.slice())) {
              if (picks.length >= 3) break;
              if (picks.some((p) => backgroundsFor(JUR.id).find((x) => x.id === p)?.excludes?.includes(b.id) || b.excludes?.includes(p))) continue;
              picks.push(b.id);
            }
            up({ backgrounds: picks });
          }}>
            <Icon name="dice" />
          </button>
        </div>
      </div>
      <div className="story-grid">
        {backgroundsFor(JUR.id).map((b) => {
          const on = cfg.backgrounds.includes(b.id);
          const why = blocked(b.id, cfg);
          const disabled = !on && (!!why || cfg.backgrounds.length >= 3);
          return (
            <button key={b.id} className={`story ${on ? 'on' : ''}`} disabled={disabled} title={why ?? (disabled ? 'You already have three stories' : '')} onClick={() => toggle(b.id)} aria-pressed={on}>
              <div className="story-title">{b.title}</div>
              <div className="story-text">{b.text}</div>
              <div className="row wrap" style={{ gap: 4 }}>
                {b.chips.map((c) => (
                  <span key={c} className={`chip ${c.startsWith('−') ? 'neg' : ''}`}>
                    {c}
                  </span>
                ))}
              </div>
              {why && !on && <div className="tiny muted" style={{ marginTop: 6 }}>{why}</div>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function blocked(id: string, cfg: CreatorConfig): string | null {
  const b = backgroundsFor(JUR.id).find((x) => x.id === id)!;
  if (b.requires?.maxAge && cfg.age > b.requires.maxAge) return `Only for characters aged ${b.requires.maxAge} or under`;
  if (b.requires?.minAge && cfg.age < b.requires.minAge) return `Only for characters aged ${b.requires.minAge} or over`;
  if (b.requires?.parties && !b.requires.parties.includes(cfg.party)) return 'Not available for your party';
  const clash = cfg.backgrounds.find((x) => x !== id && (b.excludes?.includes(x) || backgroundsFor(JUR.id).find((y) => y.id === x)?.excludes?.includes(id)));
  if (clash) return `Contradicts "${backgroundsFor(JUR.id).find((y) => y.id === clash)!.title}"`;
  return null;
}

// ---------------------------------------------------------------- skills
function SkillsTab({ cfg, up, bonus, spent, color }: TabProps & { bonus: Partial<Record<SkillId, number>>; spent: number; color: string }) {
  const set = (id: SkillId, v: number) => {
    const next = { ...cfg.skills, [id]: Math.max(0, Math.min(10, v)) };
    if (Object.values(next).reduce((a, b) => a + b, 0) > SKILL_BUDGET && v > cfg.skills[id]) return;
    up({ skills: next });
  };
  return (
    <div>
      <div className="row between">
        <div className="section-title" style={{ margin: 0 }}>Points Spent</div>
        <div className="row">
          <b className="num">
            {spent} / {SKILL_BUDGET}
          </b>
          <button className="btn icon-btn" onClick={() => up({ skills: randomSkills() })} aria-label="Random Skills">
            <Icon name="dice" />
          </button>
        </div>
      </div>
      <div className="bar" style={{ margin: '8px 0 12px', height: 8 }}>
        <i style={{ width: `${(spent / SKILL_BUDGET) * 100}%`, background: spent > SKILL_BUDGET ? 'var(--bad)' : color }} />
      </div>
      <div className="hint">Background stories add bonus points on top of these (shown in gold). Hover a skill to see what it does in the game.</div>
      <div className="skill-rows">
        {SKILLS.map((s) => {
          const v = cfg.skills[s.id];
          const b = bonus[s.id] ?? 0;
          const total = Math.max(0, Math.min(10, v + b));
          return (
            <div className="skill-row" key={s.id} title={s.affects}>
              <div className="skill-name">
                {s.name}
                <div className="tiny muted skill-affects">{s.affects}</div>
              </div>
              <button className="btn sm step" onClick={() => set(s.id, v - 1)} disabled={v <= 0} aria-label={`Lower ${s.name}`}>
                −
              </button>
              <div className="seg skill-seg">
                {Array.from({ length: 10 }, (_, i) => (
                  <span key={i} style={{ background: i < Math.min(v, total) ? color : i < total ? 'var(--wattle)' : undefined, opacity: i < Math.min(v, total) ? 0.55 + (i / 10) * 0.45 : 1 }} />
                ))}
              </div>
              <button className="btn sm step" onClick={() => set(s.id, v + 1)} disabled={v >= 10 || spent >= SKILL_BUDGET} aria-label={`Raise ${s.name}`}>
                +
              </button>
              <b className="num skill-val">
                {total}
                {b !== 0 && <span className="tiny" style={{ color: b > 0 ? '#9a7410' : 'var(--bad)' }}> ({b > 0 ? '+' : ''}{b})</span>}
              </b>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- party
function PartyTab({ cfg, up, parties, setParties }: TabProps & { parties: Party[]; setParties: (p: Party[]) => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const seat = SEAT_BY_ID[cfg.seatId];
  const party = parties.find((p) => p.id === cfg.party);
  const factions = cfg.party === 'NEW' || cfg.party === 'IND' ? [] : party?.factions ?? [];
  const pickParty = (id: string) => {
    const p = parties.find((x) => x.id === id);
    const fac = p?.factions[0]?.id ?? '';
    // the party and faction bring their beliefs with them: flagship and policy positions to match
    up({ party: id, faction: fac, beliefs: randomBeliefs(p, fac), newParty: id === 'NEW' ? cfg.newParty ?? { name: 'Common Ground Party', short: 'Common Ground', color: '#7a4bb3', econ: 0, social: -2 } : cfg.newParty, role: id === 'NEW' ? 'candidate' : cfg.role });
  };
  const ed = parties.find((p) => p.id === editing);
  return (
    <div className="col" style={{ gap: 18 }}>
      <section>
        <div className="section-title">Party</div>
        <div className="carousel">
          {parties
            .filter((p) => p.id !== 'OTH' && (!partiesInPlay(cfg.settings.jurisdiction) || partiesInPlay(cfg.settings.jurisdiction)!.includes(p.id)))
            .map((p) => {
              const ok = p.id === 'IND' || partyAllowedIn(p.id, seat.state);
              const on = cfg.party === p.id;
              return (
                <div key={p.id} className={`pcard ${on ? 'on' : ''} ${ok ? '' : 'off'}`} style={on ? { background: p.color, borderColor: p.color } : undefined}>
                  <button className="pcard-main" onClick={() => pickParty(p.id)} title={ok ? p.blurb : `Does not contest ${seat.state} seats`}>
                    <span className="dot" style={{ background: on ? '#fff' : p.color, width: 14, height: 14 }} />
                    <span className="pcard-name">{p.short}</span>
                  </button>
                  {p.id !== 'IND' && (
                    <button className="pcard-gear" onClick={() => setEditing(p.id)} aria-label={`Edit ${p.short}`}>
                      <Icon name="cog" size={14} />
                    </button>
                  )}
                  {on && <span className="pcard-check"><Icon name="check" size={12} stroke={3} /></span>}
                </div>
              );
            })}
          <div className={`pcard ${cfg.party === 'NEW' ? 'on' : ''}`} style={cfg.party === 'NEW' ? { background: cfg.newParty?.color, borderColor: cfg.newParty?.color } : undefined}>
            <button className="pcard-main" onClick={() => pickParty('NEW')}>
              <Icon name="plus" />
              <span className="pcard-name">New Party</span>
            </button>
          </div>
        </div>
        {cfg.party === 'NEW' && cfg.newParty && (
          <div className="card grid-party">
            <label className="field">
              Party Name
              <input className="input" value={cfg.newParty.name} onChange={(e) => up({ newParty: { ...cfg.newParty!, name: e.target.value } })} />
            </label>
            <label className="field">
              Short Name
              <input className="input" value={cfg.newParty.short} onChange={(e) => up({ newParty: { ...cfg.newParty!, short: e.target.value } })} />
            </label>
            <label className="field">
              Abbreviation (3 letters)
              <input className="input" style={{ width: 90, textTransform: 'uppercase' }} maxLength={3} placeholder="e.g. DFL" value={cfg.newParty.abbr ?? ''} onChange={(e) => up({ newParty: { ...cfg.newParty!, abbr: e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3) } })} />
            </label>
            <label className="field">
              Colour
              <input type="color" className="input" style={{ padding: 2, height: 38 }} value={cfg.newParty.color} onChange={(e) => up({ newParty: { ...cfg.newParty!, color: e.target.value } })} />
            </label>
            <label className="field">
              Economic: {cfg.newParty.econ < 0 ? 'left' : cfg.newParty.econ > 0 ? 'right' : 'centre'}
              <input type="range" min={-10} max={10} value={cfg.newParty.econ} onChange={(e) => up({ newParty: { ...cfg.newParty!, econ: +e.target.value } })} />
            </label>
            <label className="field">
              Social: {cfg.newParty.social < 0 ? 'progressive' : cfg.newParty.social > 0 ? 'conservative' : 'centre'}
              <input type="range" min={-10} max={10} value={cfg.newParty.social} onChange={(e) => up({ newParty: { ...cfg.newParty!, social: +e.target.value } })} />
            </label>
            {(JUR.mmp || JUR.nordic) && (
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                Bloc
                <BlocPicker value={cfg.newParty.mmpBloc ?? (JUR.oneParty ? 'left' : cfg.newParty.econ < -1 ? 'left' : cfg.newParty.econ > 1 ? 'right' : 'none')} onChange={(b) => up({ newParty: { ...cfg.newParty!, mmpBloc: b } })} />
              </div>
            )}
            <p className="tiny muted" style={{ gridColumn: '1 / -1' }}>
              New parties start from scratch: no machine, no money, no name recognition. You run as its candidate in {seat.name}.
            </p>
          </div>
        )}
      </section>

      {factions.length > 0 && (
        <section>
          <div className="section-title">Faction</div>
          <div className="carousel">
            {factions.map((f) => (
              <button key={f.id} className={`fcard ${cfg.faction === f.id ? 'on' : ''}`} onClick={() => up({ faction: f.id, beliefs: randomBeliefs(party, f.id) })}>
                <b>{f.name}</b>
                <span className="tiny">{Math.round(f.share * 100)}% of the party room</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="section-title">Starting Role</div>
        <div className="carousel">
          {START_ROLES.filter((r) => !(r.id === 'senator' && JUR.unicameral) && !(JUR.presidential && (r.id === 'frontbencher' || !r.available))).map((r) => {
            const prob = r.available ? roleProblem({ ...cfg, role: r.id }, seatAtStart(seat.id, START_DATES[cfg.settings.start]).holder, seat.state) : r.reason ?? 'Not available';
            const on = cfg.role === r.id;
            return (
              <button key={r.id} className={`rcard ${on ? 'on' : ''}`} disabled={!r.available} onClick={() => up({ role: r.id })} title={prob ?? ''}>
                <div className="row between">
                  <b>{r.title}</b>
                  <span className="tiny rcard-diff">{r.difficulty}</span>
                </div>
                <span className="small">{r.text}</span>
                {!r.available && <span className="tiny muted">{r.reason}</span>}
                {r.available && prob && <span className="tiny warn-text">{prob}</span>}
              </button>
            );
          })}
        </div>
        {cfg.role === 'frontbencher' && (
          <label className="field" style={{ maxWidth: 360, marginTop: 10 }}>
            Portfolio
            <select className="input" value={cfg.portfolio ?? 'Housing'} onChange={(e) => up({ portfolio: e.target.value })}>
              {PORTFOLIOS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        )}
      </section>


      {ed && (
        <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && setEditing(null)}>
          <div className="modal narrow">
            <div className="modal-head">
              <h2>Edit {ed.short}</h2>
            </div>
            <div className="modal-body col">
              <label className="field">
                Name
                <input className="input" value={ed.name} onChange={(e) => setParties(parties.map((p) => (p.id === ed.id ? { ...p, name: e.target.value } : p)))} />
              </label>
              <label className="field">
                Short Name
                <input className="input" value={ed.short} onChange={(e) => setParties(parties.map((p) => (p.id === ed.id ? { ...p, short: e.target.value } : p)))} />
              </label>
              <label className="field">
                Colour
                <input type="color" className="input" style={{ padding: 2, height: 38 }} value={ed.color} onChange={(e) => setParties(parties.map((p) => (p.id === ed.id ? { ...p, color: e.target.value } : p)))} />
              </label>
              <label className="field">
                Economic Position ({ed.econ})
                <input type="range" min={-10} max={10} value={ed.econ} onChange={(e) => setParties(parties.map((p) => (p.id === ed.id ? { ...p, econ: +e.target.value } : p)))} />
              </label>
              <label className="field">
                Social Position ({ed.social})
                <input type="range" min={-10} max={10} value={ed.social} onChange={(e) => setParties(parties.map((p) => (p.id === ed.id ? { ...p, social: +e.target.value } : p)))} />
              </label>
              <p className="tiny muted">Seats and starting votes stay as they were at the 2025 election.</p>
            </div>
            <div className="modal-foot">
              <button className="btn" onClick={() => setParties(parties.map((p) => (p.id === ed.id ? structuredClone(DEFAULT_PARTIES.find((d) => d.id === ed.id)!) : p)))}>
                Reset
              </button>
              <button className="btn primary" onClick={() => setEditing(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- beliefs
function BeliefsTab({ cfg, up, party, color }: TabProps & { party?: Party; color: string }) {
  const [q, setQ] = useState('');
  const used = cfg.beliefs.reduce((a, b) => a + b.strength, 0);
  const has = (id: string) => cfg.beliefs.some((b) => b.id === id);
  const conflict = (b: Belief) => cfg.beliefs.find((p) => b.conflicts?.includes(p.id) || BELIEFS.find((x) => x.id === p.id)?.conflicts?.includes(b.id));
  const cats = [...new Set(BELIEFS.map((b) => b.cat))];
  const ideo = ideologyOf(cfg.beliefs);
  const partyRef = cfg.party === 'NEW' && cfg.newParty ? ({ ...DEFAULT_PARTIES[0], id: 'NEW', econ: cfg.newParty.econ, social: cfg.newParty.social, factions: [] } as Party) : party;
  const align = alignment(ideo, partyRef, cfg.faction);
  const nFlag = cfg.beliefs.filter((x) => isFlagship(x.id)).length;
  const nPolicy = cfg.beliefs.length - nFlag;
  const full = (b: Belief) => (b.cat === 'Flagship' ? nFlag >= FLAGSHIP_LIMIT : nPolicy >= BELIEF_LIMIT);
  const toggle = (b: Belief) => {
    if (has(b.id)) up({ beliefs: cfg.beliefs.filter((x) => x.id !== b.id) });
    else if (!full(b) && !conflict(b)) up({ beliefs: [...cfg.beliefs, { id: b.id, strength: Math.max(1, Math.min(b.cat === 'Flagship' ? 5 : 3, BELIEF_POINTS - used)) }] });
  };
  const partyFlags = partyRef ? partyFlagship(partyRef) : [];
  const setStrength = (id: string, v: number) => {
    const cur = cfg.beliefs.find((b) => b.id === id)!;
    if (v > cur.strength && used >= BELIEF_POINTS) return;
    up({ beliefs: cfg.beliefs.map((b) => (b.id === id ? { ...b, strength: Math.max(1, Math.min(10, v)) } : b)) });
  };
  const sliders: { key: keyof CreatorConfig['values']; l: string; r: string }[] = [
    { key: 'pragmatism', l: 'Principle', r: 'Pragmatism' },
    { key: 'ambition', l: 'Loyalty', r: 'Ambition' },
    { key: 'boldness', l: 'Caution', r: 'Boldness' },
    { key: 'spin', l: 'Candour', r: 'Spin' },
  ];
  return (
    <div className="beliefs">
      <div className="beliefs-left">
        <div className="row between">
          <span className="small">
            Flagship {nFlag}/{FLAGSHIP_LIMIT} · Policy {nPolicy}/{BELIEF_LIMIT}
          </span>
          <span className="small" style={{ color: used <= BELIEF_POINTS ? 'var(--good)' : 'var(--bad)' }}>
            {used}/{BELIEF_POINTS} points
          </span>
        </div>
        <div className="row" style={{ gap: 6, margin: '6px 0 10px' }}>
          <Segments value={Math.round((cfg.beliefs.length / (BELIEF_LIMIT + FLAGSHIP_LIMIT)) * 10)} color="var(--good)" />
          <Segments value={Math.round((used / BELIEF_POINTS) * 10)} color="var(--good)" />
        </div>
        <div className="row">
          <input className="input" placeholder="Search beliefs" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn icon-btn" aria-label="Random beliefs" onClick={() => up({ beliefs: randomBeliefs(party, cfg.faction) })}>
            <Icon name="dice" />
          </button>
        </div>
        <div className="belief-scroll">
          {(['Flagship', ...cats.filter((c) => c !== 'Flagship')] as Belief['cat'][]).map((c, i) => {
            const list = BELIEFS.filter((b) => b.cat === c && b.name.toLowerCase().includes(q.toLowerCase()));
            if (!list.length) return null;
            return (
              <div key={c}>
                {c === 'Flagship' ? (
                  <div className="belief-head">
                    <b>Flagship Beliefs</b>
                    <span className="tiny muted">Ideologies. Choose one to three.{partyFlags.length ? ` Your party's flagship beliefs are marked.` : ''}</span>
                  </div>
                ) : (
                  <>
                    {i === 1 && (
                      <div className="belief-head">
                        <b>Policy Beliefs</b>
                        <span className="tiny muted">Positions on specific questions. Choose three to eight.</span>
                      </div>
                    )}
                    <div className="tiny muted belief-cat">{c}</div>
                  </>
                )}
                <div className={`belief-grid ${c === 'Flagship' ? 'flagship' : ''}`}>
                  {list.map((b) => {
                    const on = has(b.id);
                    const cl = !on ? conflict(b) : undefined;
                    const theirs = c === 'Flagship' && partyFlags.includes(b.id);
                    return (
                      <button key={b.id} className={`belief ${on ? 'on' : ''} ${theirs ? 'party-flag' : ''}`} style={on ? { background: color, borderColor: color } : theirs ? { borderColor: color } : undefined} disabled={!on && (!!cl || full(b))} onClick={() => toggle(b)} title={cl ? `Conflicts with ${BELIEFS.find((x) => x.id === cl.id)?.name}` : b.name}>
                        <Icon name={on ? 'check' : 'flag'} size={16} />
                        <span>{b.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="beliefs-right">
        <div className="section-title">Belief Strength</div>
        <div className="col" style={{ gap: 6 }}>
          {cfg.beliefs.length === 0 && <div className="empty small">Pick beliefs on the left.</div>}
          {[...cfg.beliefs].sort((x, y) => Number(isFlagship(y.id)) - Number(isFlagship(x.id))).map((p) => {
            const b = BELIEFS.find((x) => x.id === p.id)!;
            return (
              <div key={p.id} className="strength-row">
                <div className="row between">
                  <b className="small">
                    {b.name}
                    {b.cat === 'Flagship' && <span className="flag-chip">Flagship</span>}
                  </b>
                  <div className="row" style={{ gap: 4 }}>
                    <b className="num" style={{ color }}>{p.strength}</b>
                    <button className="btn ghost sm" onClick={() => up({ beliefs: cfg.beliefs.filter((x) => x.id !== p.id) })} aria-label={`Remove ${b.name}`}>
                      ×
                    </button>
                  </div>
                </div>
                <div className="row" style={{ gap: 4 }}>
                  <button className="btn sm step" onClick={() => setStrength(p.id, p.strength - 1)}>−</button>
                  <div className="numbar">
                    {Array.from({ length: 10 }, (_, i) => (
                      <button key={i} className={i < p.strength ? 'on' : ''} style={i < p.strength ? { background: color } : undefined} onClick={() => setStrength(p.id, i + 1)} aria-label={`Strength ${i + 1}`}>
                        {i + 1}
                      </button>
                    ))}
                  </div>
                  <button className="btn sm step" onClick={() => setStrength(p.id, p.strength + 1)}>+</button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="divider" />
        <div className="section-title">Values</div>
        {sliders.map((s) => (
          <div key={s.key} className="value-row">
            <span className="tiny">{s.l}</span>
            <input type="range" min={0} max={10} value={cfg.values[s.key]} onChange={(e) => up({ values: { ...cfg.values, [s.key]: +e.target.value } })} style={{ accentColor: color }} aria-label={`${s.l} to ${s.r}`} />
            <span className="tiny">{s.r}</span>
          </div>
        ))}
        <div className="divider" />
        <div className="section-title">Ideology</div>
        <div className="ideo">
          <Compass econ={ideo.econ} social={ideo.social} color={color} party={partyRef} />
          <div className="col" style={{ gap: 6 }}>
            <b>{ideologyLabel(ideo, cfg.party)}</b>
            <div className="tiny muted">
              Economic {ideo.econ.toFixed(1)} · Social {ideo.social.toFixed(1)} · Environment {ideo.env.toFixed(1)} · Centralism {ideo.central.toFixed(1)}
            </div>
            {cfg.party !== 'IND' && (
              <>
                <div className="row small">
                  <span>Fit with {cfg.party === 'NEW' ? 'your party' : partyRef?.short}</span>
                  <b className="num" style={{ marginLeft: 'auto' }}>{align}%</b>
                </div>
                <div className="bar"><i style={{ width: `${align}%`, background: align > 60 ? 'var(--good)' : align > 35 ? 'var(--wattle)' : 'var(--bad)' }} /></div>
                <span className="tiny muted">{align > 60 ? 'Comfortably within the party mainstream.' : align > 35 ? 'Some friction with the party room. Preselections will be harder.' : 'A natural rebel. Expect loyalty problems, but crossbench options open up.'}</span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Compass({ econ, social, color, party }: { econ: number; social: number; color: string; party?: Party }) {
  const s = 110;
  const px = (v: number) => s / 2 + (v / 10) * (s / 2 - 6);
  return (
    <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} role="img" aria-label="Political compass">
      <rect width={s} height={s} rx="8" fill="#f3f6f4" stroke="#dbe3df" />
      <line x1={s / 2} x2={s / 2} y1={4} y2={s - 4} stroke="#dbe3df" />
      <line y1={s / 2} y2={s / 2} x1={4} x2={s - 4} stroke="#dbe3df" />
      <text x={4} y={s / 2 - 4} fontSize="8" fill="#6b7a73">Left</text>
      <text x={s - 4} y={s / 2 - 4} fontSize="8" fill="#6b7a73" textAnchor="end">Right</text>
      <text x={s / 2 + 3} y={11} fontSize="8" fill="#6b7a73">Cons.</text>
      <text x={s / 2 + 3} y={s - 5} fontSize="8" fill="#6b7a73">Prog.</text>
      {DEFAULT_PARTIES.filter((p) => !['IND', 'OTH'].includes(p.id)).map((p) => (
        <circle key={p.id} cx={px(p.econ)} cy={s - px(p.social)} r={3} fill={p.color} opacity={party?.id === p.id ? 1 : 0.35} />
      ))}
      <circle cx={px(econ)} cy={s - px(social)} r={6.5} fill={color} stroke="#fff" strokeWidth={2} />
    </svg>
  );
}

// ---------------------------------------------------------------- settings
function SettingsTab({ cfg, up }: TabProps) {
  const s = cfg.settings;
  const set = (p: Partial<Settings>) => up({ settings: { ...s, ...p } });
  const opt = <K extends keyof Settings>(key: K, label: string, values: [Settings[K], string][], hint?: string) => (
    <div className="setting">
      <div>
        <b className="small">{label}</b>
        {hint && <div className="tiny muted">{hint}</div>}
      </div>
      <div className="segctl">
        {values.map(([v, l]) => (
          <button key={String(v)} className={s[key] === v ? 'on' : ''} onClick={() => set({ [key]: v } as Partial<Settings>)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
  const j = cfg.settings.jurisdiction;
  const nv = cfg.startVote ?? (j === 'nsw' ? { ALP: 37, COAL: 35.4, GRN: 9.7, ONP: 1.8 } : j === 'qld' ? { ALP: 32.6, COAL: 41.5, GRN: 9.9, ONP: 8 } : j === 'vic' ? { ALP: 36.7, COAL: 34.4, GRN: 11.5, ONP: 0.3 } : j !== 'federal' ? (() => { const p = pack(j).primary; return { ALP: p.ALP, COAL: p.COAL, GRN: p.GRN, ONP: p.ONP }; })() : { ALP: 34.6, COAL: 31.8, GRN: 12.2, ONP: 6.4 });
  return (
    <div className="col" style={{ gap: 4 }}>
      {isListNation(j)
        ? opt('start', 'Start Date', [['jan2025', START_DATES.year === START_DATES.jan2025 ? 'January 2027 (Now, Election Year)' : 'January 2027 (Now)'], ...((START_DATES.year === START_DATES.jan2025 ? [] : [['year', `${fmtDate(START_DATES.year, { month: 'long', year: 'numeric' })} (Election Year)`]]) as ['year', string][]), ['campaign', `${fmtDate(START_DATES.campaign, { month: 'long', year: 'numeric' })} (Campaign)`]], `\u2060The ${JURISDICTIONS[j].house} as it stands in December 2026. The next general election: ${fmtDate(statePollingDay(j, FIRST_STATE_ELECTION[j] ?? 2030), { day: 'numeric', month: 'long', year: 'numeric' })}.`)
        : j === 'ca' || j === 'caprov'
        ? opt('start', 'Start Date', [...((j === 'ca' ? [['jan2025', 'January 2025 (Trudeau’s last weeks)'], ['term', 'January 2027 (Now)']] : [['jan2025', 'January 2027 (Now)']]) as ['jan2025' | 'term', string][]), ['year' as const, `${fmtDate(START_DATES.year, { month: 'long', year: 'numeric' })} (Election Year)`], ['campaign' as const, `${fmtDate(START_DATES.campaign, { month: 'long', year: 'numeric' })} (Campaign)`]], cfg.settings.start === 'jan2025' && j === 'ca' ? '\u2060January 2025: Justin Trudeau has said he will go. The House elected in 2021 sits with its real MPs; Mark Carney wins the Liberal leadership on 9 March and calls the election for 28 April, with the real candidates in every riding, then the by-elections and floor-crossings of 2025 and 2026 as they happened (unless you change them).' : `\u2060The parliament starts as it stands in December 2026, with its real members. The next ${electionPhrase(j)} is due on ${fmtDate(FIRST_ELECTION)} under the fixed-date law, unless one is called sooner.`)
        : j === 'nsw'
        ? opt('start', 'Start Date', [['jan2025', 'January 2025'], ['term', 'July 2025 (Mid-Term)'], ['year', 'July 2026 (Budget, Election Ahead)'], ['campaign', 'January 2027 (Campaign)']], '\u2060The next NSW state election is fixed for Saturday 27 March 2027. In January 2025 the federal election of 3 May is still ahead.')
        : j === 'qld'
          ? opt('start', 'Start Date', [['jan2025', 'January 2025'], ['term', 'July 2025 (Mid-Term)'], ['year', 'January 2028 (Election Year)'], ['campaign', 'September 2028 (Campaign)']], '\u2060The next Queensland state election is fixed for Saturday 28 October 2028. The LNP has governed since October 2024. In January 2025 the federal election of 3 May is still ahead.')
        : j === 'vic'
          ? opt('start', 'Start Date', [['jan2025', 'January 2025'], ['term', 'July 2025 (Mid-Term)'], ['year', 'January 2026 (Election Year)'], ['campaign', 'October 2026 (Campaign)']], '\u2060The next Victorian state election is fixed for Saturday 28 November 2026. In January 2025 the federal election of 3 May is still ahead.')
          : j !== 'federal'
            ? opt('start', 'Start Date', [['jan2025', pack(j).pre && '2025-01-06' < pack(j).pre!.electionDate ? 'January 2025 (Election Ahead)' : 'January 2025'], ['term', pack(j).pre && '2025-07-07' < pack(j).pre!.electionDate ? 'July 2025 (Election Year)' : 'July 2025 (Mid-Term)'], ['year', `${fmtDate(START_DATES.year, { month: 'long', year: 'numeric' })} (Election Year)`], ['campaign', `${fmtDate(START_DATES.campaign, { month: 'long', year: 'numeric' })} (Campaign)`]], (() => {
                const pre = pack(j).pre;
                const ahead = pre && START_DATES[cfg.settings.start] < pre.electionDate;
                return ahead
                  ? `\u2060Before ${fmtDate(pre!.electionDate)} you start in the parliament elected at the ${pre!.base.baseLabel} (shown on the new district map), with the ${electionPhrase(j)} of ${fmtDate(pre!.electionDate)} still to be fought. Later starts follow the ${JUR.baseLabel}. In January 2025 the federal election of 3 May is still ahead.`
                  : `\u2060The next ${electionPhrase(j)} is due on ${fmtDate(FIRST_ELECTION)}${j === 'tas' ? ' (terms are not fixed: the Premier can go early)' : ''}. The parliament starts as elected at the ${JUR.baseLabel}. In January 2025 the federal election of 3 May is still ahead.`;
              })())
          : opt('start', 'Start Date', [['jan2025', 'January 2025 (Election Ahead)'], ['term', 'July 2025 (Full Term)'], ['year', 'January 2028 (Election Year)'], ['campaign', 'April 2028 (Campaign)']], 'January 2025 starts in the parliament elected in 2022, with the federal election on 3 May 2025. Later starts follow the 2025 result.')}
      {opt('difficulty', 'Difficulty', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']])}
      {opt('events', 'Random Events', [['low', 'Fewer'], ['normal', 'Normal'], ['high', 'More']])}
      {opt('flavour', 'Everyday Moments', [['off', 'Off'], ['low', 'Rare'], ['normal', 'Normal'], ['high', 'Frequent']], 'Small choices from political life: the sausage sizzle, talkback radio, the footy final, a colleague\'s birthday.')}
      {opt('scandals', 'Scandals', [['low', 'Rare'], ['normal', 'Normal'], ['high', 'Frequent']])}
      {opt('pollAccuracy', 'Poll Accuracy', [['accurate', 'Accurate'], ['normal', 'Realistic'], ['wild', 'Wild Misses']], 'How far published polls can stray from the real vote.')}
      {opt('aiAggression', 'AI Politicians', [['passive', 'Passive'], ['normal', 'Normal'], ['ruthless', 'Ruthless']], 'How hard AI campaigns fight and how often they knife leaders.')}
      {opt('breakingNews', 'Breaking News', [['off', 'Off'], ['low', 'Rare'], ['normal', 'Normal'], ['high', 'Frequent']], 'Candidate controversies, scandals, leaks and good-news stories that pop up and move the polls.')}
      {opt('lifeEvents', 'MP Life Events', [['off', 'Off'], ['low', 'Rare'], ['normal', 'Normal'], ['high', 'Frequent']], 'Members dying in office, resigning, retiring mid-term or losing the whip, and the by-elections that follow. Sacked or demoted members are much more likely to quit.')}
      {opt('recontest', 'Candidates Who Run Again', [[0.33, '33%'], [0.5, '50%'], [0.66, '66%'], [0.8, '80%'], [1, 'All']], 'Chance that a candidate who lost last time recontests the same seat.')}
      {opt('ironman', 'Ironman', [[false, 'Off'], [true, 'On']], 'A single autosave. No reloading your way out of a bad week.')}
      <div className="setting">
        <div>
          <b className="small">Random Seed</b>
          <div className="tiny muted">Share a seed to replay the same world.</div>
        </div>
        <input className="input" style={{ maxWidth: 220 }} placeholder="Random" value={s.seed} onChange={(e) => set({ seed: e.target.value })} />
      </div>
      <div className="divider" />
      <details className="scenario">
        <summary>
          <b>Custom scenario</b> <span className="small muted">Change the starting national vote or individual seats</span>
        </summary>
        <div className="col" style={{ marginTop: 10 }}>
          <label className="row small">
            <input type="checkbox" checked={!!cfg.startVote} onChange={(e) => up({ startVote: e.target.checked ? nv : undefined })} /> Override the starting primary vote (otherwise the {cfg.settings.jurisdiction === 'nsw' ? '2023 state' : cfg.settings.jurisdiction === 'vic' ? '2022 state' : cfg.settings.jurisdiction === 'qld' ? '2024 state' : '2025 federal'} result)
          </label>
          {cfg.startVote &&
            (['ALP', 'COAL', 'GRN', 'ONP'] as const).filter((k) => k !== 'ONP' || !JUR.noTpp).map((k) => (
              <div key={k} className="value-row">
                <span className="small" style={{ width: 80 }}>{k === 'COAL' ? 'Coalition' : k === 'ALP' ? 'Labor' : k === 'GRN' ? 'Greens' : 'One Nation'}</span>
                <input type="range" min={2} max={50} step={0.5} value={nv[k]} onChange={(e) => up({ startVote: { ...nv, [k]: +e.target.value } })} />
                <b className="num small" style={{ width: 44 }}>{nv[k].toFixed(1)}%</b>
              </div>
            ))}
          <SeatSwingEditor cfg={cfg} up={up} />
        </div>
      </details>
    </div>
  );
}

function SeatSwingEditor({ cfg, up }: TabProps) {
  const [seatId, setSeatId] = useState(SEAT_BY_ID.aston ? 'aston' : SEATS[0].id);
  const swings = cfg.seatSwings ?? {};
  return (
    <div className="card col" style={{ gap: 8 }}>
      <b className="small">Seat Adjustments</b>
      <div className="row">
        <select className="input" value={seatId} onChange={(e) => setSeatId(e.target.value)}>
          {SEATS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.state})
            </option>
          ))}
        </select>
        <input type="range" min={-10} max={10} step={0.5} value={swings[seatId] ?? 0} onChange={(e) => up({ seatSwings: { ...swings, [seatId]: +e.target.value } })} aria-label="Swing to sitting party" />
        <b className="num small" style={{ width: 54 }}>{(swings[seatId] ?? 0) > 0 ? '+' : ''}{(swings[seatId] ?? 0).toFixed(1)}</b>
      </div>
      <span className="tiny muted">Positive values strengthen the sitting party's primary vote in that seat; negative values weaken it.</span>
      {Object.entries(swings).filter(([, v]) => v !== 0).length > 0 && (
        <div className="row wrap" style={{ gap: 4 }}>
          {Object.entries(swings)
            .filter(([, v]) => v !== 0)
            .map(([id, v]) => (
              <span key={id} className="chip">
                {SEAT_BY_ID[id].name} {v > 0 ? '+' : ''}{v}
              </span>
            ))}
        </div>
      )}
    </div>
  );
}
