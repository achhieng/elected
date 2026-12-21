import { setUsStateCode, setCaProvCode, isListNation, type Scenario } from './engine/jur';
import { CA_PROVS } from './data/canada';
const CA_LEGIS_CODES: string[] = CA_PROVS;
import { UNIS_BY_STATE, TAFE_BY_STATE, NZ_UNIS, NZ_POLYTECHS } from './data/names';
import { callByElection } from './engine/byelection';
import { startSupplyCrisis, supplyWeekly } from './engine/supply';
import { makeBill, syncInForce } from './engine/legislation';
import { areaOf, neutralProvisions } from './data/policies';
import { DEFAULT_PARTIES } from './data/parties';
import { repairLeaders } from './engine/leadership';
import { registerSystems } from './engine/electoral';
import { syncPollParties } from './engine/newParty';
import { syncListPlaces } from './engine/model';
import type { JurId } from './engine/jur';
import { nextWeek } from './engine/tick';
import { create } from 'zustand';
import { holdLocalElections } from './engine/localElections';
import { produce, setAutoFreeze } from 'immer';
import type { GameState } from './engine/types';
import { performAction, type ActionParams } from './engine/actions';
import type { BillPreset } from './ui/BillWizard';
import { newGame, addDays, type CreatorConfig } from './engine/setup';
import { deliverBudget, emptyDraft } from './engine/budget';
import { chiefWelcome } from './engine/events';
import { publishPoll, recordTrend } from './engine/polls';
import { withRng } from './engine/helpers';
import { startFormation } from './engine/formation';
import { callCaucus } from './engine/caucus';
import { destabEvent } from './engine/destab';
import { installLeader } from './engine/leadership';
import { syncMmpBlocs } from './engine/mmp';
import { SEATS, lastFederal } from './engine/model';
import { startElectionNight, finishElection } from './engine/election';
import { advanceNight } from './engine/night';
import { ensurePartyOrg } from './engine/party';
import { ensureSenators } from './engine/senate';
import { dueByElections, startByElectionNight, finishByElection } from './engine/byelection';
import { migrateIssues } from './engine/dynamics';
import { migrateOthers } from './engine/model';
import { repairNational, migrateNzMinor } from './engine/polls';
import { trackOffices } from './engine/leadership';
import { normaliseAvatar } from './engine/people';
import { ensureStats } from './engine/stats';
import { applyJurisdiction } from './engine/jurisdiction';
import { shadePrimaries, enterUsRun } from './engine/usPrimary';
import { nameUsState } from './ui/jurs';
import { ensureOthers, switchParliament, skipWatch, settleNight, markBackground, noteResult } from './engine/switch';
import LZ from 'lz-string';
import { idbGet, idbPut } from './savestore';

setAutoFreeze(false);

export type Screen = 'menu' | 'creator' | 'game';
const isMobileStore = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 760px)').matches;

export const LEFT_TABS = ['Seats', 'Parties', 'People', 'Laws', 'Projects'] as const;
export type LeftTab = (typeof LEFT_TABS)[number];
export const RIGHT_TABS = ['Player', 'Calendar', 'Party', 'MP', 'Seat'] as const;
export type RightTab = (typeof RIGHT_TABS)[number];
export type NationTab = 'overview' | 'decisions' | 'parliament' | 'budget' | 'economy';

export type Modal =
  | null
  | { kind: 'inbox' }
  | { kind: 'polls' }
  | { kind: 'gram'; post?: string }
  | { kind: 'phone'; app?: 'home' | 'gram' | 'chirp'; post?: string }
  | { kind: 'money' }
  | { kind: 'briefings' }
  | { kind: 'wiki'; page?: string }
  | { kind: 'integrity' }
  | { kind: 'menu' }
  | { kind: 'concepts' }
  | { kind: 'jobs' }
  | { kind: 'laws'; area?: string }
  | { kind: 'stats'; page?: string }
  | { kind: 'numbers' }
  | { kind: 'times'; recId?: string }
  | { kind: 'billWizard'; area?: string; template?: string; preset?: BillPreset }
  | { kind: 'contacts' }
  | { kind: 'proteges' }
  | { kind: 'candidates' }
  | { kind: 'events' }
  | { kind: 'news' }
  | { kind: 'metrics' }
  | { kind: 'action'; id: string; preset?: import('./engine/actions').ActionParams }
  | { kind: 'interview' }
  | { kind: 'profile' }
  | { kind: 'allScreens' }
  | { kind: 'warRoom' }
  | { kind: 'reshuffle' }
  | { kind: 'budget' }
  | { kind: 'treasury' }
  | { kind: 'careerMove'; target: JurId }
  | { kind: 'pledges' }
  | { kind: 'nation'; tab?: 'overview' | 'decisions' | 'parliament' | 'budget' | 'economy' }
  | { kind: 'decisions' }
  | { kind: 'focusTree'; focus?: string; tab?: 'national' | 'personal' }
  | { kind: 'primaries'; season?: string; view?: 'web' | 'tv' | 'live' | 'final' }
  | { kind: 'primaryBallot' }
  | { kind: 'usCampaign' }
  | { kind: 'local' };

export interface Toast {
  id: number;
  text: string;
}

interface Store {
  screen: Screen;
  /** the country chosen on the title screen (Australia, New Zealand) */
  scenario: Scenario;
  setScenario: (s: Scenario) => void;
  game: GameState | null;
  modal: Modal;
  /** another parliament's election result open in the archive: the whole screen switches to that parliament's tables while it is open */
  archiveOther: { jur: JurId; key: string } | null;
  setArchiveOther: (x: { jur: JurId; key: string } | null) => void;
  wikiHistory: string[];
  wikiIndex: number;
  selectedSeat: string | null;
  view: 'map' | 'parliament' | 'network';
  /** phone layout: which panel fills the screen */
  mobileTab: 'map' | 'seats' | 'you' | 'act';
  setMobileTab: (t: Store['mobileTab']) => void;
  /** viewing the other parliament's map (null: your own) */
  mapJur: JurId | null;
  setMapJur: (j: JurId | null) => void;
  speed: number; // 0 paused, 1..3
  /** an in-progress time skip (month or quarter) */
  skip: { kind: 'month' | 'quarter'; from: string; target: string } | null;
  setSkip: (s: Store['skip']) => void;
  toasts: Toast[];
  setScreen: (s: Screen) => void;
  start: (cfg: CreatorConfig) => void;
  act: (fn: (g: GameState) => unknown) => unknown;
  openModal: (m: Modal) => void;
  openWiki: (page?: string) => void;
  wikiNav: (dir: -1 | 1) => void;
  selectSeat: (id: string | null) => void;
  /** the map-first layout: which side drawer is open, and on which tab (null: closed) */
  leftTab: LeftTab | null;
  /** the docked political screen (F1), on its tab; null when closed */
  nationTab: NationTab | null;
  /** the docked Events and Decisions panel (W) */
  decOpen: boolean;
  setDecOpen: (v: boolean) => void;
  setNationTab: (t: NationTab | null) => void;
  rightTab: RightTab | null;
  /** the local election night on screen: Elected TV or the Elected Times, for one result in the record */
  localView: { mode: 'tv' | 'times'; at: number } | null;
  showLocalNight: (mode: 'tv' | 'times' | null, at?: number) => void;
  setLeftTab: (t: LeftTab | null) => void;
  setRightTab: (t: RightTab | null) => void;
  showTrail: boolean;
  setShowTrail: (v: boolean) => void;
  /** ask the map to switch to the Pre-Selections mode */
  preselMap: boolean;
  setPreselMap: (v: boolean) => void;
  /** America: open the campaign trail on the map */
  trailMap: boolean;
  setTrailMap: (v: boolean) => void;
  /** choosing campaign electorates by clicking the map */
  mapPick: { id: string; params: ActionParams; max: number } | null;
  startMapPick: (p: { id: string; params: ActionParams; max: number }) => void;
  toggleMapPick: (seatId: string) => void;
  finishMapPick: (open: boolean) => void;
  setView: (v: Store['view']) => void;
  setSpeed: (n: number) => void;
  /** election night: the TV coverage or The Elected Times web page */
  nightView: 'tv' | 'web';
  setNightView: (v: 'tv' | 'web') => void;
  toast: (text: string) => void;
  dropToast: (id: number) => void;
  save: (slot: string) => string;
  load: (slot: string) => string;
  loadGame: (g: GameState) => void;
  /** resign and run for a seat in the other parliament */
  moveParliament: (target: JurId, seatId: string, party: string, opts?: { office?: 'house' | 'senate' }) => string;
  /** watching another parliament's election night: your own game waits here */
  spectating: { main: GameState; jur: JurId; resume?: { skip: Store['skip']; speed: number } } | null;
  /** watch another parliament's count; with toResult, jump straight to its results screen */
  watchOther: (jur: JurId, toResult?: boolean) => void;
  skipOther: (jur: JurId) => void;
  endSpectate: () => void;
}

let toastId = 1;

export const SLOTS = ['autosave', 'slot1', 'slot2', 'slot3'];
const KEY = (slot: string) => `elected:${slot}`;

// The other parliaments are saved compressed. Compressing one takes about a second, so the
// autosave reuses a recent copy of each (up to eight weeks old: it catches up when loaded).
const bgCache = new Map<string, { date: string; data: string }>();
/** With eight parliaments alongside, an autosave refreshes at most two of them (the stalest first),
 *  so no single week stalls; a world not yet cached is left out and rebuilt on load. */
function backgroundData(o: GameState, fresh: boolean, budget: { n: number }) {
  const key = `${o.seed}-${o.settings.jurisdiction}`;
  const c = bgCache.get(key);
  const age = c ? (new Date(o.date).getTime() - new Date(c.date).getTime()) / (7 * 864e5) : 99;
  if (fresh || ((!c || age >= 8 || age < 0) && budget.n > 0)) {
    budget.n--;
    const { night: _n, other: _o, others: _os, ...rest } = o;
    bgCache.set(key, { date: o.date, data: LZ.compressToUTF16(JSON.stringify(rest)) });
  }
  return bgCache.get(key)?.data;
}
const staleness = (o: GameState) => {
  const c = bgCache.get(`${o.seed}-${o.settings.jurisdiction}`);
  return c ? new Date(o.date).getTime() - new Date(c.date).getTime() : Infinity;
};

export function serialise(g: GameState, fresh = true) {
  // election-night booth data is large and regenerated on load
  const { night, other, others, ...rest } = g;
  const worlds: NonNullable<GameState['worlds']> = {};
  const budget = { n: fresh ? 99 : 2 };
  const list = Object.entries(others ?? {}).filter((x): x is [string, GameState] => !!x[1]).sort((a, b) => staleness(b[1]) - staleness(a[1]));
  for (const [j, w] of list) {
    const d = backgroundData(w, fresh, budget);
    if (d) worlds[j as 'federal'] = d;
  }
  if (other) {
    const d = backgroundData(other, fresh, budget);
    if (d) worlds[(other.settings.jurisdiction ?? 'federal') as 'federal'] = d;
  }
  if (Object.keys(worlds).length) rest.worlds = worlds;
  return JSON.stringify(rest);
}

export function savedSlots() {
  return SLOTS.map((slot) => {
    try {
      const raw = localStorage.getItem(KEY(slot)) ?? localStorage.getItem(KEY(slot) + ':meta');
      if (!raw) return { slot, empty: true as const };
      const meta = JSON.parse(localStorage.getItem(KEY(slot) + ':meta') ?? '{}');
      return { slot, empty: false as const, meta };
    } catch {
      return { slot, empty: true as const };
    }
  });
}

export const useStore = create<Store>((set, get) => ({
  screen: 'menu',
  scenario: 'au',
  setScenario: (scenario) => set({ scenario }),
  game: null,
  modal: null,
  archiveOther: null,
  setArchiveOther: (archiveOther) => set({ archiveOther }),
  wikiHistory: ['main'],
  wikiIndex: 0,
  selectedSeat: null,
  leftTab: null,
  rightTab: 'Player',
  setLeftTab: (leftTab) => set((st) => ({ leftTab, nationTab: leftTab ? null : st.nationTab, decOpen: leftTab ? false : st.decOpen })),
  nationTab: null,
  setNationTab: (nationTab) => set((st) => ({ nationTab, leftTab: nationTab ? null : st.leftTab, decOpen: nationTab ? false : st.decOpen })),
  decOpen: false,
  setDecOpen: (decOpen) => set((st) => ({ decOpen, nationTab: decOpen ? null : st.nationTab, leftTab: decOpen ? null : st.leftTab })),
  setRightTab: (rightTab) => set({ rightTab }),
  localView: null,
  showLocalNight: (mode, at) => {
    const g = get().game;
    const idx = at ?? g?.localNight?.at ?? (g?.local?.history.length ?? 1) - 1;
    // the prompt is answered either way: the night is not offered twice
    if (g?.localNight) get().act((d) => { delete d.localNight; });
    set({ localView: mode ? { mode, at: idx } : null, ...(mode ? { modal: null, speed: 0 } : {}) });
  },
  showTrail: true,
  setShowTrail: (showTrail) => set({ showTrail }),
  preselMap: false,
  setPreselMap: (preselMap) => set({ preselMap }),
  trailMap: false,
  setTrailMap: (trailMap) => set(trailMap ? { trailMap, view: 'map', modal: null, mapJur: null } : { trailMap }),
  view: 'map',
  mobileTab: 'map',
  setMobileTab: (mobileTab) => set({ mobileTab }),
  mapJur: null,
  setMapJur: (mapJur) => set({ mapJur, view: 'map' }),
  speed: 0,
  skip: null,
  setSkip: (skip) => set({ skip }),
  toasts: [],
  setScreen: (screen) => {
    // back to the menu or a new character: the federal world unless the creator picks NSW
    if (screen === 'menu') applyJurisdiction('federal');
    if (screen === 'creator') {
      registerSystems(null);
      const sc = get().scenario;
      applyJurisdiction(sc === 'nz' ? 'nz' : sc === 'us' ? 'us' : sc === 'ca' ? 'ca' : isListNation(sc) ? sc : 'federal');
    }
    set({ screen });
  },
  start: (cfg) => {
    // America: the state the player lives in (the state legislature runs beside Congress)
    if (cfg.settings.jurisdiction === 'us' || cfg.settings.jurisdiction === 'usst') {
      cfg.settings.usState = cfg.settings.usState ?? cfg.state;
      setUsStateCode(cfg.settings.usState);
      nameUsState(cfg.settings.usState);
    }
    // Canada: the province played (or the province the player lives in, beside the House of Commons)
    if (cfg.settings.jurisdiction === 'ca' || cfg.settings.jurisdiction === 'caprov') {
      const home = cfg.settings.caProv ?? (CA_LEGIS_CODES.includes(cfg.state) ? cfg.state : 'ON');
      cfg.settings.caProv = home;
      setCaProvCode(home);
    }
    applyJurisdiction(cfg.settings.jurisdiction);
    const g = newGame(cfg);
    withRng(g, (rng) => {
      for (let i = 0; i < 4; i++) publishPoll(g, rng);
    });
    recordTrend(g);
    withRng(g, (rng) => ensureStats(g, rng));
    chiefWelcome(g);
    set({ game: g, screen: 'game', modal: null, selectedSeat: g.people[g.player.personId].seatId ?? null, view: /^(us|usst|ca|caprov|no|se|dk)$/.test(g.settings.jurisdiction ?? '') ? 'parliament' : 'map', speed: 0, mapJur: null });
    // the other parliaments run alongside from day one (built just after the first screen appears)
    setTimeout(() => {
      get().act((d) => ensureOthers(d));
      get().save('autosave');
    }, 60);
  },
  act: (fn) => {
    const g = get().game;
    if (!g) return;
    let out: unknown;
    let next: GameState;
    try {
      next = produce(g, (draft) => {
        out = fn(draft as GameState);
      });
    } catch (e) {
      // a failed action leaves the game as it was, and says so, rather than leaving a button dead
      console.error('[Elected] action failed', e);
      get().toast(`That didn't work: ${(e as Error)?.message ?? 'an error'}. The game is unchanged.`);
      return undefined;
    }
    set({ game: next });
    return out;
  },
  // the political screen is a docked panel, not a modal: the map stays live beside it
  openModal: (modal) =>
    modal?.kind === 'nation'
      ? set({ nationTab: modal.tab ?? 'overview', leftTab: null, decOpen: false, modal: null })
      : modal?.kind === 'decisions'
        ? set({ decOpen: true, nationTab: null, leftTab: null, modal: null })
        : set({ modal }),
  openWiki: (page = 'main') => {
    const { wikiHistory, wikiIndex, modal } = get();
    const base = modal?.kind === 'wiki' ? wikiHistory.slice(0, wikiIndex + 1) : [];
    if (base[base.length - 1] === page) return set({ modal: { kind: 'wiki', page } });
    const h = [...base, page];
    set({ wikiHistory: h, wikiIndex: h.length - 1, modal: { kind: 'wiki', page } });
  },
  wikiNav: (dir) => {
    const { wikiHistory, wikiIndex } = get();
    const i = Math.max(0, Math.min(wikiHistory.length - 1, wikiIndex + dir));
    set({ wikiIndex: i, modal: { kind: 'wiki', page: wikiHistory[i] } });
  },
  // clicking an electorate opens the Seats drawer (F4) on it
  selectSeat: (selectedSeat) => set((st) => (selectedSeat && !st.mapPick && !isMobileStore() ? { selectedSeat, leftTab: 'Seats', nationTab: null, decOpen: false } : { selectedSeat })),
  mapPick: null,
  startMapPick: (mapPick) => set({ mapPick, modal: null, view: 'map' }),
  toggleMapPick: (seatId) =>
    set((st) => {
      if (!st.mapPick) return {};
      const seats = st.mapPick.params.seats ?? [];
      const next = seats.includes(seatId) ? seats.filter((x) => x !== seatId) : seats.length >= st.mapPick.max ? seats : [...seats, seatId];
      return { mapPick: { ...st.mapPick, params: { ...st.mapPick.params, seats: next } } };
    }),
  finishMapPick: (open) =>
    set((st) => (st.mapPick ? { mapPick: null, modal: open ? { kind: 'action', id: st.mapPick.id, preset: st.mapPick.params } : null } : {})),
  setView: (view) => set({ view }),
  setSpeed: (speed) => set({ speed }),
  nightView: (() => {
    try {
      return localStorage.getItem('elected:nightView') === 'web' ? 'web' : 'tv';
    } catch {
      return 'tv';
    }
  })(),
  setNightView: (nightView) => {
    try {
      localStorage.setItem('elected:nightView', nightView);
    } catch {
      /* storage unavailable */
    }
    set({ nightView });
  },
  toast: (text) => {
    const id = toastId++;
    set({ toasts: [...get().toasts.slice(-4), { id, text }] });
    // short notes go quickly; longer ones stay a little longer to be read
    setTimeout(() => get().dropToast(id), Math.min(4200, 1800 + text.length * 18));
  },
  dropToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  save: (slot) => {
    // while watching another parliament's count, your own game is what gets saved
    const g = get().spectating?.main ?? get().game;
    if (!g) return 'Nothing to save';
    try {
      const data = serialise(g, slot !== 'autosave');
      const p = g.people[g.player.personId];
      const meta = JSON.stringify({ name: `${p.first} ${p.last}`, party: g.parties[p.party]?.short, date: g.date, savedAt: new Date().toISOString(), office: p.office ?? g.player.role, jur: g.settings.jurisdiction });
      try {
        localStorage.removeItem(KEY(slot));
        localStorage.setItem(KEY(slot) + ':meta', meta);
      } catch {
        /* the summary is a convenience */
      }
      idbPut(KEY(slot), data).catch(() => {
        try {
          localStorage.setItem(KEY(slot), data);
        } catch {
          get().toast('Could not save: browser storage is full or unavailable. Try Export instead.');
        }
      });
      return 'Saved';
    } catch (e) {
      return 'Could not save: browser storage is full or unavailable. Try Export instead.';
    }
  },
  load: (slot) => {
    const fromLocal = () => localStorage.getItem(KEY(slot));
    idbGet(KEY(slot))
      .catch(() => undefined)
      .then((raw) => {
        const data = raw ?? fromLocal();
        if (!data) return get().toast('That slot is empty');
        try {
          get().loadGame(JSON.parse(data));
        } catch {
          get().toast('That save could not be read');
        }
      });
    return 'Loading';
  },
  spectating: null,
  watchOther: (jur, toResult) => {
    const g = get().game;
    const o = g?.others?.[jur];
    if (!g || !o) return;
    // a plain, editable copy of the other parliament becomes the game on screen for the night
    const w = structuredClone(o) as GameState;
    w.flags = { ...w.flags, voted: w.night?.date ?? w.electionDate, spectator: true };
    applyJurisdiction(jur);
    // a skip or fast-forward that was running picks up again afterwards
    const resume = { skip: get().skip, speed: get().speed };
    if (toResult && w.phase === 'electionNight') finishElection(w);
    set({ spectating: { main: g, jur, resume }, game: w, modal: null, speed: 0, mapJur: null, view: 'map' });
  },
  skipOther: (jur) => {
    get().act((d) => skipWatch(d, jur));
    get().save('autosave');
  },
  endSpectate: () => {
    const sp = get().spectating;
    const w = get().game;
    if (!sp || !w) return;
    const back = structuredClone(w) as GameState;
    applyJurisdiction(sp.jur);
    settleNight(back);
    delete back.flags.spectator;
    applyJurisdiction(sp.main.settings.jurisdiction ?? 'federal');
    const main = produce(sp.main, (d) => {
      const g = d as GameState;
      g.others = { ...(g.others ?? {}), [sp.jur]: markBackground(back) };
      g.watch = (g.watch ?? []).filter((x) => x.jur !== sp.jur);
    });
    const general = back.elections[back.elections.length - 1]?.kind !== 'by-election';
    set({ spectating: null, game: main, modal: null, speed: sp.resume?.speed ?? 0, skip: sp.resume?.skip ?? null, mapJur: null, view: 'map' });
    // a general election's results screen has just been shown: the result goes to the inbox without a pop-up
    get().act((d) => noteResult(d, sp.jur, general ? 'general' : 'by', !general));
    get().save('autosave');
  },
  moveParliament: (target, seatId, party, opts) => {
    const g = get().game;
    if (!g) return 'No game';
    try {
      const w = switchParliament(g, target, seatId, party, opts);
      set({ game: w, modal: null, selectedSeat: seatId, view: 'map', speed: 0, mapJur: null });
      get().save('autosave');
      return 'Moved';
    } catch (e) {
      applyJurisdiction(g.settings.jurisdiction ?? 'federal');
      return `The move failed: ${(e as Error).message}`;
    }
  },
  loadGame: (gIn) => {
    // older saves: the Victorian Socialists became The Socialists, standing everywhere
    let g = gIn;
    registerSystems(g);
    if (g.settings?.usState) { setUsStateCode(g.settings.usState); nameUsState(g.settings.usState); }
    if (g.settings?.caProv) setCaProvCode(g.settings.caProv);
    applyJurisdiction(g.settings?.jurisdiction ?? 'federal');
    syncListPlaces(g);
    migrateNzMinor(g);
    syncPollParties(g);
    try { shadePrimaries(g); } catch { /* a frozen save: the week's cycle recolours it */ }
    try {
      repairLeaders(g);
    } catch {
      /* an older save with no repair needed */
    }
    if (g.parties?.VS) {
      g = JSON.parse(JSON.stringify(g).replace(/"VS"/g, '"SOC"').replace(/Victorian Socialists/g, 'The Socialists'));
      Object.assign(g.parties.SOC, { name: 'The Socialists', short: 'Socialists', contestAll: true, blurb: 'Socialist party standing a candidate in every federal division.' });
    }
    if (g.phase === 'electionNight' && !g.night) startElectionNight(g);
    if (g.phase === 'byElectionNight' && !g.night) {
      const due = dueByElections(g);
      if (due.length) startByElectionNight(g, due);
      else g.phase = g.writsIssued ? 'campaign' : 'term';
    }
    withRng(g, (rng) => ensurePartyOrg(g, rng));
    withRng(g, (rng) => ensureSenators(g, rng));
    migrateIssues(g);
    migrateOthers(g);
    repairNational(g);
    if (g.parties.SOC && g.parties.SOC.color === '#b8312f') g.parties.SOC.color = '#1a1a1a';
    // older saves: bills from before the costed legislation system lapse
    for (const b of g.bills) if (!b.area && !['assent', 'defeated', 'lapsed'].includes(b.stage)) b.stage = 'lapsed';
    if (g.national.economy.debt === undefined) g.national.economy.debt = 34;
    withRng(g, (rng) => ensureStats(g, rng));
    trackOffices(g);
    try {
      ensureOthers(g);
    } catch {
      g.other = undefined;
      g.others = undefined;
    }
    // the Socialists go by their state branch's name in a state game
    const soc = DEFAULT_PARTIES.find((p) => p.id === 'SOC');
    if (g.parties.SOC && soc && g.parties.SOC.name === 'The Socialists' && soc.name !== 'The Socialists') Object.assign(g.parties.SOC, { name: soc.name, short: soc.short, blurb: soc.blurb });
    // New Zealand saves: people educated at Australian institutions by mistake study at home instead
    if (g.settings.jurisdiction === 'nz') {
      const au = new Set([...Object.values(UNIS_BY_STATE).flat(), ...Object.values(TAFE_BY_STATE)].filter((u) => !['Australian National University', 'University of Sydney', 'University of Melbourne'].includes(u)));
      for (const p of Object.values(g.people)) {
        const m = p.education?.match(/^(.*), ([^,]+)$/);
        if (!m || !au.has(m[2])) continue;
        let h = 0;
        for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        p.education = /^(Certificate|Diploma)/.test(m[1]) ? `${m[1].replace(/^Certificate (?:I{1,3}|IV) in /, 'New Zealand Certificate in ')}, ${NZ_POLYTECHS[h % NZ_POLYTECHS.length]}` : `${m[1]}, ${NZ_UNIS[h % NZ_UNIS.length]}`;
      }
    }
    // New Zealand National's liberal wing keeps its own name on screen
    for (const f of g.parties.LIB?.factions ?? []) if (g.settings.jurisdiction === 'nz' && f.name === 'Liberals') f.name = 'Lib\u2060erals';
    if (g.parties.LNP && /Queensland/.test(g.parties.LNP.name)) {
      g.parties.LNP.name = 'Liberal National Party';
      g.parties.LNP.short = 'Liberal National';
    }
    // only portraits from before the expanded creator (no eye colour) need taming
    for (const p of Object.values(g.people)) if (!p.isPlayer && p.avatar.eyeColor === undefined) p.avatar = normaliseAvatar(p.avatar);
    set({ game: g, screen: 'game', modal: null, speed: 0, selectedSeat: g.people[g.player.personId]?.seatId ?? null });
  },
}));

export const game = () => useStore.getState().game!;

(globalThis as unknown as { __elected?: unknown }).__elected = useStore;
// test hook: advance the simulation a week without the UI
(globalThis as unknown as { __electedWeek?: unknown }).__electedWeek = () =>
  useStore.getState().act((g) => {
    if (g.phase === 'byElectionNight') finishByElection(g);
    nextWeek(g);
    g.partyRoom = undefined;
    g.debate = undefined;
    g.quarterly = undefined;
    g.annualReport = undefined;
    g.divisions = undefined;
    g.conference = undefined;
    for (const m of g.inbox) {
      m.acked = true;
      m.popup = false;
    }
  });
// test hook: one week exactly as the game plays it, keeping any reports it raises
(globalThis as unknown as { __electedWeekRaw?: unknown }).__electedWeekRaw = () => useStore.getState().act((g) => nextWeek(g));
(globalThis as unknown as { __electedFinish?: unknown }).__electedFinish = () => useStore.getState().act((g) => { if (g.night) (g.phase === 'byElectionNight' ? finishByElection(g) : finishElection(g)); });
// test hook: file in this cycle's primary for an office (America)
(globalThis as unknown as { __electedRun?: unknown }).__electedRun = (office: 'senate' | 'governor' | 'president') => {
  let out = '';
  useStore.getState().act((g) => {
    out = withRng(g, (rng) => enterUsRun(g, rng, office));
  });
  return out;
};
/** Test hook: run one of the player's actions. */
(globalThis as unknown as { __electedAction?: unknown }).__electedAction = (id: string, params: Record<string, unknown> = {}) =>
  useStore.getState().act((g) => performAction(g, id, params as never));
/** Test hook: put a Budget with these provisions into law straight away (started half a year ago). */
(globalThis as unknown as { __electedEnactBudget?: unknown }).__electedEnactBudget = (prov: Record<string, number>) =>
  useStore.getState().act((g) => {
    const d = emptyDraft(g);
    d.prov = prov;
    const b = withRng(g, (rng) => deliverBudget(g, rng, d, false));
    if (!b) return;
    b.amendments = [];
    b.stage = 'assent';
    b.assentDate = g.date;
    b.startDate = addDays(g.date, -180);
  });
/** Test hook: the government's Budget is defeated in the given chamber, starting a supply crisis. */
(globalThis as unknown as { __electedSupply?: unknown }).__electedSupply = (where: string = 'Senate') =>
  useStore.getState().act((g) => {
    const d = emptyDraft(g);
    const b = withRng(g, (rng) => deliverBudget(g, rng, d, false));
    if (!b) return;
    b.stage = 'defeated';
    g.supplyCrisis = undefined;
    startSupplyCrisis(g, b, where);
  });
/** Test hook: one week of the supply crisis. */
(globalThis as unknown as { __electedSupplyWeek?: unknown }).__electedSupplyWeek = () =>
  useStore.getState().act((g) => {
    g.date = addDays(g.date, 7);
    withRng(g, (rng) => supplyWeekly(g, rng));
  });
/** Test hook: a whip's count with these members of the player's party set to rebel on a new government bill. */
(globalThis as unknown as { __electedWhipDemo?: unknown }).__electedWhipDemo = () =>
  useStore.getState().act((g) => {
    const me = g.people[g.player.personId];
    const area = areaOf('health')!;
    const b = makeBill(g, area, {}, g.people[g.government.pmId], { government: true });
    b.stage = 'committee';
    g.bills.push(b);
    const mine = Object.values(g.seats).filter((x) => x.holder === me.party && !x.vacant).map((x) => g.people[x.memberId]).filter((p) => p && !p.isPlayer);
    const rebels = mine.slice(0, 4);
    for (const p of rebels) p.faction = 'rebelx';
    b.rebels = [{ party: me.party, faction: 'rebelx', strength: 9, from: 'The Left' }];
    // the player's party holds 80 seats, rebels included; everyone else sits on a crossbench that opposes the bill
    let n = 1 + rebels.length;
    for (const x of Object.values(g.seats)) {
      const p = g.people[x.memberId];
      if (!p || p.isPlayer || rebels.includes(p) || x.vacant) continue;
      const party = n < 78 ? me.party : 'GRN';
      if (party === me.party) n++;
      x.holder = party;
      p.party = party;
    }
    for (const p of rebels) g.seats[p.seatId!].holder = me.party;
    b.loyal = Object.values(g.seats).filter((x) => x.holder === me.party).map((x) => x.memberId).filter((id) => !rebels.some((r) => r.id === id));
    b.effect = { ...b.effect!, lean: { econ: 0.3, social: 0.3 } };
    g.divisions = { date: g.date, billIds: [b.id] };
  });
/** Test hook: a vacancy in this seat, filled at once (a by-election, or a Hare-Clark countback). */
(globalThis as unknown as { __electedVacancy?: unknown }).__electedVacancy = (seatId: string) =>
  useStore.getState().act((g) => {
    withRng(g, (rng) => callByElection(g, rng, seatId, 'The member resigned to take up a job outside politics.'));
    if (g.byElections?.some((b) => b.seatId === seatId)) {
      startByElectionNight(g, [seatId]);
      finishByElection(g);
    }
  });
/** Test hook: turn the last election into a hung parliament (the government down to `keep` seats) and open the talks. */
(globalThis as unknown as { __electedHung?: unknown }).__electedHung = (keep = 70, unaligned: string[] = []) =>
  useStore.getState().act((g) => {
    for (const k of unaligned) if (g.parties[k]) g.parties[k].mmpBloc = 'none';
    syncMmpBlocs(g.parties, g.blocNames);
    const lead = g.government.party;
    let n = SEATS.filter((d) => g.seats[d.id].holder === lead).length;
    let i = 0;
    for (const d of SEATS) {
      if (n <= keep) break;
      const x = g.seats[d.id];
      const p = g.people[x.memberId];
      if (x.holder !== lead || !p || p.isPlayer || Object.values(g.leaders).includes(p.id)) continue;
      const to = i++ % 3 === 0 ? 'GRN' : 'IND';
      x.holder = to;
      p.party = to;
      n--;
    }
    const rec = lastFederal(g)!;
    const seats: Record<string, number> = {};
    for (const d of SEATS) if (!g.seats[d.id].vacant) seats[g.seats[d.id].holder] = (seats[g.seats[d.id].holder] ?? 0) + 1;
    rec.partySeats = seats;
    withRng(g, (rng) => startFormation(g, rng));
    g.phase = g.formation?.active ? 'negotiation' : 'results';
  });
/** Test hook: call a caucus meeting now (with a plot running, if `heat` is given). */
(globalThis as unknown as { __electedCaucus?: unknown }).__electedCaucus = (kind: 'quarterly' | 'special' = 'quarterly', heat = 0, lead = false) =>
  useStore.getState().act((g) => {
    const me = g.people[g.player.personId];
    const key = me.party === 'LNP' ? 'LIB' : me.party;
    if (lead) {
      const old = g.people[g.leaders[key]];
      if (old && old.id !== me.id) installLeader(g, key, me, 'in a test');
    }
    if (heat) destabEvent(g, key, heat, 'falling polls');
    g.quarterly = undefined;
    withRng(g, (rng) => callCaucus(g, rng, kind));
  });
/** Test hook: put a catalogue policy into law now (or before Parliament, with `pending`). */
(globalThis as unknown as { __electedLaw?: unknown }).__electedLaw = (areaId: string, prov: Record<string, number>, pending = false) =>
  useStore.getState().act((g) => {
    const area = areaOf(areaId);
    if (!area) return;
    const b = makeBill(g, area, { ...neutralProvisions(area), ...prov }, g.people[g.player.personId], { government: true });
    b.stage = pending ? 'debate' : 'assent';
    if (!pending) {
      b.startDate = g.date;
      b.assentDate = g.date;
    }
    g.bills.push(b);
    syncInForce(g);
  });

/** Test hook: hold the local elections now. */
(globalThis as unknown as { __electedLocal?: unknown }).__electedLocal = () => useStore.getState().act((g) => holdLocalElections(g));
/** Test hook: start the election night now and run the count to a given time (minutes after midnight; 1200 = 8pm). */
(globalThis as unknown as { __electedNight?: unknown }).__electedNight = (clock = 1200) =>
  useStore.getState().act((g) => {
    startElectionNight(g);
    if (g.night) {
      advanceNight(g, g.night, clock);
      g.night.speed = 0;
    }
  });
