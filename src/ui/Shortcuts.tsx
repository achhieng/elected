import { useEffect } from 'react';
import { useStore, LEFT_TABS, RIGHT_TABS, type LeftTab, type RightTab } from '../store';
import { openTopTab, TOP_TABS } from './TopBar';
import { skipTime } from '../screens/GameScreen';
import { Glyph } from './Glyph';

/** Every shortcut, for the All Screens list and the rails' tooltips. */
export const SHORTCUTS: { keys: string; label: string; run: () => void }[] = [
  { keys: 'F1', label: 'Political Screen', run: () => { const st = useStore.getState(); st.openModal(null); st.setNationTab(st.nationTab ? null : 'overview'); } },
  { keys: 'F2', label: 'Actions', run: () => toggleRight('Player') },
  { keys: 'F3', label: 'Calendar', run: () => toggleRight('Calendar') },
  { keys: 'F4', label: 'Seats', run: () => toggleLeft('Seats') },
  { keys: 'F5', label: 'Statistics', run: () => useStore.getState().openModal({ kind: 'stats' }) },
  { keys: 'F6', label: 'Budget', run: () => useStore.getState().openModal({ kind: 'budget' }) },
  { keys: 'Shift+F6', label: 'Treasury', run: () => useStore.getState().openModal({ kind: 'treasury' }) },
  { keys: 'F7', label: 'Phone', run: () => useStore.getState().openModal({ kind: 'phone' }) },
  { keys: 'F8', label: 'Briefings', run: () => useStore.getState().openModal({ kind: 'briefings' }) },
  { keys: 'Shift+F1', label: 'Parties', run: () => toggleLeft('Parties') },
  { keys: 'Shift+F2', label: 'People and Organisations', run: () => toggleLeft('People') },
  { keys: 'Shift+F3', label: 'Laws', run: () => toggleLeft('Laws') },
  { keys: 'Shift+F4', label: 'Projects', run: () => toggleLeft('Projects') },
  { keys: 'Shift+F5', label: 'Your Parliamentary Work', run: () => toggleRight('MP') },
  { keys: 'Shift+F6', label: 'Your Finances', run: () => useStore.getState().openModal({ kind: 'money' }) },
  { keys: 'Shift+F7', label: 'Integrity and Scandals', run: () => useStore.getState().openModal({ kind: 'integrity' }) },
  { keys: 'Shift+F8', label: 'Headlines', run: () => useStore.getState().openModal({ kind: 'news' }) },
  ...TOP_TABS.map((t) => ({ keys: t.key, label: t.label, run: () => openTopTab(t.id) })),
  { keys: 'P', label: 'Pre-Selections Map', run: () => { const st = useStore.getState(); st.openModal(null); st.setPreselMap(true); } },
  { keys: 'L', label: 'Travel Line on the Map', run: () => useStore.getState().setShowTrail(!useStore.getState().showTrail) },
  { keys: 'Space', label: 'Skip a Week', run: () => skipTime('week') },
  { keys: 'Shift+Space', label: 'Skip a Month', run: () => skipTime('month') },
  { keys: '?', label: 'All Screens', run: () => useStore.getState().openModal({ kind: 'allScreens' }) },
  { keys: 'Esc', label: 'Close Panels, Then Menu', run: () => {} },
];

function toggleLeft(t: LeftTab) {
  const st = useStore.getState();
  st.openModal(null);
  st.setLeftTab(st.leftTab === t ? null : t);
}
function toggleRight(t: RightTab) {
  const st = useStore.getState();
  st.openModal(null);
  st.setRightTab(st.rightTab === t ? null : t);
}

const keyName = (e: KeyboardEvent) => {
  const k = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
  return e.shiftKey && k !== '?' && k !== 'Shift' ? `Shift+${k}` : k;
};

/** Hearts of Iron style: function keys open the side drawers and screens over the map. */
export function useShortcuts() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const st = useStore.getState();
      const g = st.game;
      if (!g || (g.phase !== 'term' && g.phase !== 'campaign')) return;
      const k = keyName(e);
      if (k === 'Escape') {
        if (st.modal) return; // the open screen closes itself
        if (document.querySelector('.popup, .scrim, .fullscreen-overlay')) return;
        if (st.leftTab || st.rightTab || st.nationTab || st.decOpen) {
          st.setLeftTab(null);
          st.setRightTab(null);
          st.setNationTab(null);
          st.setDecOpen(false);
        } else st.openModal({ kind: 'menu' });
        return;
      }
      // with a decision on screen, only the function keys work (Enter belongs to the decision)
      if (k === 'Enter') return;
      const hit = SHORTCUTS.find((s) => s.keys === k);
      if (!hit) return;
      if (/^(Shift\+)?Space$/.test(k) && document.querySelector('.popup, .scrim')) return;
      if (!/^(Shift\+)?F\d$/.test(k) && st.modal) {
        // letters only switch screens from the map or the political screen
        if (!['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', '?'].includes(k)) return;
      }
      e.preventDefault();
      hit.run();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
}

const LEFT_ICON: Record<LeftTab, string> = { Seats: 'vote', Parties: 'party', People: 'people', Laws: 'gavel', Projects: 'road' };
const LEFT_KEY: Record<LeftTab, string> = { Seats: 'F4', Parties: '⇧F1', People: '⇧F2', Laws: '⇧F3', Projects: '⇧F4' };
const RIGHT_ICON: Record<RightTab, string> = { Player: 'bolt', Calendar: 'archive', Party: 'star', MP: 'parliament', Seat: 'flag' };
const RIGHT_KEY: Record<RightTab, string> = { Player: 'F2', Calendar: 'F3', Party: 'Y', MP: '⇧F5', Seat: '' };
const RIGHT_LABEL: Record<RightTab, string> = { Player: 'Actions', Calendar: 'Calendar', Party: 'Party', MP: 'Parliament', Seat: 'Seat' };

/** The thin strips of buttons down each side of the map. */
export function Rail({ side }: { side: 'left' | 'right' }) {
  const leftTab = useStore((s) => s.leftTab);
  const rightTab = useStore((s) => s.rightTab);
  const setLeft = useStore((s) => s.setLeftTab);
  const setRight = useStore((s) => s.setRightTab);
  const open = useStore((s) => s.openModal);
  if (side === 'left')
    return (
      <nav className="rail left-rail" aria-label="Browse">
        <button className="rail-btn" onClick={() => open({ kind: 'nation' })} title="Political Screen (F1)">
          <Glyph name="columns" size={18} />
          <span>Nation</span>
          <kbd>F1</kbd>
        </button>
        {LEFT_TABS.map((t) => (
          <button key={t} className={`rail-btn ${leftTab === t ? 'on' : ''}`} onClick={() => setLeft(leftTab === t ? null : t)} title={`${t} (${LEFT_KEY[t]})`}>
            <Glyph name={LEFT_ICON[t]} size={18} />
            <span>{t}</span>
            <kbd>{LEFT_KEY[t]}</kbd>
          </button>
        ))}
      </nav>
    );
  return (
    <nav className="rail right-rail" aria-label="You">
      {RIGHT_TABS.map((t) => (
        <button key={t} className={`rail-btn ${rightTab === t ? 'on' : ''}`} onClick={() => setRight(rightTab === t ? null : t)} title={`${RIGHT_LABEL[t]}${RIGHT_KEY[t] ? ` (${RIGHT_KEY[t]})` : ''}`}>
          <Glyph name={RIGHT_ICON[t]} size={18} />
          <span>{RIGHT_LABEL[t]}</span>
          {RIGHT_KEY[t] && <kbd>{RIGHT_KEY[t]}</kbd>}
        </button>
      ))}
      <button className="rail-btn" onClick={() => open({ kind: 'phone' })} title="Phone (F7)">
        <Glyph name="chart" size={18} />
        <span>Phone</span>
        <kbd>F7</kbd>
      </button>
    </nav>
  );
}
