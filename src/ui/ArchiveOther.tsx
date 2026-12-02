// Another parliament's election result, opened from the archive as a full, live results page: its
// map, tabs, seat pages and voter trends all work. While it is open the module tables (seats, maps,
// parties) are that parliament's, so the rest of the game is not drawn until it closes.
import { useState } from 'react';
import { useStore } from '../store';
import { applyJurisdiction } from '../engine/jurisdiction';
import { JUR, type JurId } from '../engine/jur';
import { TimesPage } from './Times';
import { recordData } from './timesData';
import { Icon } from './common';

/** Put the right parliament's tables in place for this render, and report whether another parliament's record is open. */
export function useArchiveScope() {
  const other = useStore((s) => s.archiveOther);
  const main = useStore((s) => (s.game?.settings.jurisdiction ?? 'federal') as JurId);
  const inGame = useStore((s) => s.screen === 'game' && !!s.game);
  // only while a game is being played: the menu and the character creator set their own parliament
  // (New Zealand's creator would otherwise be put back to the federal parliament)
  if (!inGame && !other) return other;
  const want = other ? other.jur : main;
  if (JUR.id !== want) applyJurisdiction(want);
  return other;
}

export function ArchiveOther() {
  const g = useStore((s) => s.game)!;
  const other = useStore((s) => s.archiveOther)!;
  const setOther = useStore((s) => s.setArchiveOther);
  const openModal = useStore((s) => s.openModal);
  const [area, setArea] = useState('all');
  const o = g.others?.[other.jur];
  const rec = o?.elections.find((e) => `${other.jur}:${e.id}` === other.key);
  return (
    <div className="tt-screen tt-overlay" data-noloc="">
      <div className="tt-closebar">
        <button className="btn sm" onClick={() => setOther(null)}>
          <Icon name="back" size={14} /> All Results
        </button>
        <span className="grow" />
        <button
          className="btn sm"
          onClick={() => {
            setOther(null);
            openModal(null);
          }}
        >
          Close <Icon name="close" size={14} />
        </button>
      </div>
      {o && rec ? <TimesPage g={o} d={recordData(o, rec)} area={area} setArea={setArea} /> : <p className="tt-muted" style={{ padding: 24 }}>This result could not be opened.</p>}
    </div>
  );
}
