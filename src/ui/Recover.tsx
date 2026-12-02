// A safety net: if a screen fails to draw, the game offers a way back instead of a blank page.
import { Component, type ReactNode } from 'react';
import { useStore } from '../store';
import type { GameState } from '../engine/types';

/** Clear every overlay and pending prompt that could be holding up the week. */
export function clearBlockers(g: GameState) {
  for (const m of g.inbox) {
    if (m.popup) m.acked = true;
    if (m.choices && !m.resolved) m.resolved = m.choices[0]?.id;
  }
  g.partyRoom = undefined;
  g.debate = undefined;
  g.divisions = undefined;
  g.quarterly = undefined;
  g.caucus = undefined;
  g.annualReport = undefined;
  g.conference = undefined;
  g.watch = [];
}

export class Recover extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error('[Elected] screen failed', error);
  }
  render() {
    const e = this.state.error;
    if (!e) return this.props.children;
    const st = useStore.getState();
    const retry = () => this.setState({ error: undefined });
    return (
      <div className="recover">
        <div className="recover-card">
          <h2>Something went wrong on this screen</h2>
          <p className="small">The game hit an error while drawing it. Your career is safe: choose how to carry on.</p>
          <pre className="tiny">{e.message}</pre>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn primary" onClick={() => { st.openModal(null); try { st.act((g) => clearBlockers(g)); } catch { /* keep going */ } retry(); }}>Skip This Screen</button>
            <button className="btn" onClick={retry}>Try Again</button>
            <button className="btn" onClick={() => { try { st.save('autosave'); } catch { /* unsaved */ } st.setScreen('menu'); retry(); }}>Save and Return to the Menu</button>
          </div>
        </div>
      </div>
    );
  }
}
