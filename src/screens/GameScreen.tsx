import { ConferenceView } from '../ui/Conference';
import { useMobile } from '../ui/useMobile';
import { MobileTop, MobileNav, MobileSeatChip } from '../ui/MobileShell';
import { WatchPrompt } from '../ui/WatchPrompt';
import { LocalNightPrompt, LocalNightView } from '../ui/LocalNight';
import { PrimaryPrompt } from '../ui/Primaries';
import { useEffect } from 'react';
import { NightMusic } from '../ui/NightMusic';
import { useStore } from '../store';
import { TopBar } from '../ui/TopBar';
import { LeftPanel } from '../ui/LeftPanel';
import { MapArea } from '../ui/MapArea';
import { RightPanel } from '../ui/RightPanel';
import { useShortcuts } from '../ui/Shortcuts';
import { TipLayer } from '../ui/TipLayer';
import { NationPanel } from '../ui/NationScreen';
import { DecisionsPanel } from '../ui/DecisionsPanel';
import { ModalRouter } from '../ui/Modals';
import { DecisionPopup, pendingPopup } from '../ui/DecisionPopup';
import { FirstSittingModal } from '../ui/Formation';
import { PartyRoom } from '../ui/PartyRoom';
import { QuarterlyReport } from '../ui/QuarterlyReport';
import { CaucusView } from '../ui/Caucus';
import { clearBlockers } from '../ui/Recover';
import { WebNight } from '../ui/Times';
import { SkipScreen } from '../ui/SkipScreen';
import { DivisionsOverlay } from '../ui/Divisions';
import { UsPrimaryNight } from '../ui/UsPrimaryNight';
import { AnnualReportView } from '../ui/AnnualReport';
import { SupplyCrisisView } from '../ui/SupplyCrisis';
import type { GameState } from '../engine/types';
import { DebateModal } from '../ui/Debate';
import { ElectionNightScreen } from './ElectionNight';
import { ResultsScreen } from './Results';
import { BallotScreen } from './Ballot';
import { JUR } from '../engine/jur';
import { NzBallotScreen } from './BallotNz';
import { HcBallotScreen } from './BallotHc';
import { ListBallotScreen } from './BallotList';
import { NationBallotScreen, CaBallotScreen } from './BallotNation';
import { UsBallotScreen } from './BallotUs';
import { ByElectionNightScreen } from './ByElectionNight';
import { RetiredScreen } from './Retired';
import { nextWeek } from '../engine/tick';
import { partyColor } from '../ui/common';

export function advanceWeek() {
  const st = useStore.getState();
  const g = st.game;
  if (!g || (g.phase !== 'term' && g.phase !== 'campaign') || blocking(g)) return false;
  const before = g.inbox.length;
  st.act((d) => nextWeek(d));
  const after = useStore.getState().game!;
  if (after.phase === 'electionNight' || after.phase === 'byElectionNight') {
    st.setSpeed(0);
    st.openModal(null);
  }
  const fresh = after.inbox.length - before;
  if (!pendingPopup(after) && fresh > 0 && st.speed === 0) st.toast(`${fresh} new message${fresh > 1 ? 's' : ''} in your inbox`);
  st.save('autosave');
  return true;
}

/** Anything the player must deal with before time can move on. */
export function blocking(g: GameState | null | undefined) {
  if (!g) return undefined;
  return pendingPopup(g)?.id ?? (g.watch?.length ? `watch-${g.watch[0].jur}-${g.watch[0].date}` : undefined) ?? (g.localNight ? `localnight-${g.localNight.date}` : undefined) ?? (g.primaryWatch ? `primary-${g.primaryWatch}` : undefined) ?? (g.usPrim?.night ? `usnight-${g.usPrim.night.date}` : undefined) ?? g.partyRoom?.id ?? g.debate?.id ?? (g.divisions ? `div-${g.divisions.date}` : undefined) ?? g.quarterly?.id ?? g.caucus?.id ?? g.annualReport?.id ?? g.conference?.id;
}

/** Skip ahead a week, a month or a quarter. Months and quarters run on the skip screen, pausing for decisions. */
export function skipTime(kind: 'week' | 'month' | 'quarter') {
  const st = useStore.getState();
  const g0 = st.game;
  if (!g0 || blocking(g0)) return;
  if (kind === 'week') {
    advanceWeek();
    return;
  }
  const target = new Date(g0.date + 'T00:00:00Z');
  target.setUTCMonth(target.getUTCMonth() + (kind === 'month' ? 1 : 3));
  st.openModal(null);
  st.setSkip({ kind, from: g0.date, target: target.toISOString().slice(0, 10) });
}

export function GameScreen() {
  const mobile = useMobile();
  useShortcuts();
  const mobileTab = useStore((s) => s.mobileTab);
  const game = useStore((s) => s.game);
  const speed = useStore((s) => s.speed);
  const modal = useStore((s) => s.modal);
  const phase = game?.phase;
  const popup = blocking(game);
  const skip = useStore((s) => s.skip);
  const setSkip = useStore((s) => s.setSkip);

  // drive a month or quarter skip one week at a time, pausing whenever the player is needed
  const spectatingNow = useStore((s) => s.spectating);
  useEffect(() => {
    if (!skip || !game) return;
    // watching another parliament's count: the skip waits and picks up again afterwards
    if (spectatingNow) return;
    if (game.phase !== 'term' && game.phase !== 'campaign') {
      setSkip(null);
      return;
    }
    if (popup || modal) return;
    if (game.date >= skip.target) {
      setSkip(null);
      return;
    }
    const t = setTimeout(() => {
      if (!advanceWeek()) setSkip(null);
    }, 260);
    return () => clearTimeout(t);
  }, [skip, game?.date, game?.phase, popup, modal, spectatingNow]);

  // background notifications (a Pollygram post going up): shown once as a toast, never as a pop-up
  const toast = useStore((s) => s.toast);
  useEffect(() => {
    if (!game) return;
    const fresh = game.inbox.filter((m) => typeof m.data?.toast === 'string' && !m.data?.toasted);
    if (!fresh.length) return;
    for (const m of fresh.slice(-2)) toast(m.data!.toast as string);
    useStore.getState().act((d) => {
      for (const m of d.inbox) if (typeof m.data?.toast === 'string') m.data = { ...m.data, toasted: true };
    });
  }, [game?.inbox.length, game?.inbox[game.inbox.length - 1]?.id]);

  // the election has been called: a party leader picks where the party will stand
  const openModal = useStore((s) => s.openModal);
  const act = useStore((s) => s.act);
  useEffect(() => {
    if (!game?.flags.candidatePlan || modal || popup) return;
    act((d) => {
      d.flags.candidatePlan = false;
    });
    openModal({ kind: 'candidates' });
  }, [game?.flags.candidatePlan, modal, popup]);

  // sixty days out: the leader launches the campaign with three pledges
  useEffect(() => {
    if (!game?.flags.pledgeDue || game.flags.pledgeDue === game.flags.pledgeShown || modal || popup) return;
    act((d) => {
      d.flags.pledgeShown = d.flags.pledgeDue;
    });
    openModal({ kind: 'pledges' });
  }, [game?.flags.pledgeDue, modal, popup]);

  useEffect(() => {
    if (!game?.flags.budgetDue || modal || popup) return;
    act((d) => {
      d.flags.budgetDue = false;
    });
    openModal({ kind: 'budget' });
  }, [game?.flags.budgetDue, modal, popup]);

  useEffect(() => {
    if (!speed || (phase !== 'term' && phase !== 'campaign') || modal || popup) return;
    const ms = [0, 2600, 1300, 600, 250][speed];
    const t = setInterval(() => advanceWeek(), ms);
    return () => clearInterval(t);
  }, [speed, phase, modal, popup]);

  // watching another parliament's count: once it is over, go back to your own
  const spectating = useStore((s) => s.spectating);
  const nightView = useStore((s) => s.nightView);
  const endSpectate = useStore((s) => s.endSpectate);
  // the count and then the results screen; back to your own parliament once the new term begins
  const nightOn = phase === 'electionNight' || phase === 'byElectionNight' || phase === 'results' || phase === 'negotiation';
  useEffect(() => {
    if (spectating && !nightOn) endSpectate();
  }, [spectating, nightOn]);
  if (!game) return null;
  if (spectating && !nightOn) return null;
  const me = game.people[game.player.personId];
  const color = partyColor(game, me.party);
  const style = { ['--party' as string]: color, ['--party-tint' as string]: `${color}22` };

  if (phase === 'electionNight' && game.flags.voted !== (game.night?.date ?? game.electionDate)) return <div style={style}>{JUR.presidential ? <UsBallotScreen /> : JUR.mmp ? <NzBallotScreen /> : JUR.nordic ? <NationBallotScreen /> : JUR.listPR ? <ListBallotScreen /> : JUR.hareClark ? <HcBallotScreen /> : JUR.canada ? <CaBallotScreen /> : <BallotScreen />}</div>;
  if ((phase === 'electionNight' || phase === 'byElectionNight') && game.night && nightView === 'web') return <div style={style}><WebNight /><NightMusic /><ModalRouter /></div>;
  if (phase === 'electionNight') return <div style={style}><ElectionNightScreen /><NightMusic /><ModalRouter /></div>;
  if (phase === 'byElectionNight' && game.night) return <div style={style}><ByElectionNightScreen /><NightMusic /></div>;
  if (phase === 'results' || phase === 'negotiation') return <div style={style}><ResultsScreen /><ModalRouter /></div>;
  if (phase === 'retired') return <div style={style}><RetiredScreen /><ModalRouter /></div>;

  if (mobile)
    return (
      <div className={`game mobile m-tab-${mobileTab}`} style={style}>
        <MobileTop />
        <div className="game-main">
          <LeftPanel />
          <MapArea />
          <RightPanel />
          {mobileTab === 'map' && <MobileSeatChip />}
        </div>
        <MobileNav />
        <ModalRouter />
        <DecisionPopup />
        <FirstSittingModal />
        <SkipScreen />
        <PartyRoom />
        <DebateModal />
        <DivisionsOverlay />
        <UsPrimaryNight />
        <QuarterlyReport />
        <CaucusView />
        <AnnualReportView />
        <SupplyCrisisView />
        <ConferenceView />
        <WatchPrompt />
      <LocalNightPrompt />
      <LocalNightView />
        <PrimaryPrompt />
      <PrimaryPrompt />
        <StuckChip />
      </div>
    );
  return (
    <div className="game map-first" style={style}>
      <TopBar />
      <div className="game-main">
        <MapArea />
        <NationPanel />
        <DecisionsPanel />
        <LeftPanel />
        <RightPanel />
      </div>
      <TipLayer />
      <ModalRouter />
      <DecisionPopup />
      <FirstSittingModal />
      <SkipScreen />
      <PartyRoom />
      <DebateModal />
      <DivisionsOverlay />
      <UsPrimaryNight />
      <QuarterlyReport />
      <CaucusView />
      <AnnualReportView />
      <SupplyCrisisView />
      <ConferenceView />
      <WatchPrompt />
      <LocalNightPrompt />
      <LocalNightView />
      <PrimaryPrompt />
      <StuckChip />
    </div>
  );
}

/**
 * Sits beneath every overlay: it only shows if the week is held up by something that has not
 * appeared on screen, and lets the player clear it rather than be stuck.
 */
function StuckChip() {
  const g = useStore((s) => s.game);
  const modal = useStore((s) => s.modal);
  const act = useStore((s) => s.act);
  const b = blocking(g);
  if (!b || modal) return null;
  return (
    <div className="stuck-chip" role="status">
      <span className="small">The week is waiting on a prompt that has not appeared.</span>
      <button className="btn sm primary" onClick={() => act((d) => clearBlockers(d))}>Clear It and Carry On</button>
    </div>
  );
}
// test hooks: what is holding up the week, and advancing it the way the game's own controls do
(globalThis as unknown as { __electedBlocking?: unknown }).__electedBlocking = () => blocking(useStore.getState().game);
(globalThis as unknown as { __electedAdvance?: unknown }).__electedAdvance = () => advanceWeek();
