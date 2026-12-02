// A party conference: choose up to two things to do, then see how it went.
import { useState } from 'react';
import { useStore } from '../store';
import { partyColor } from './common';
import { ACTIVITIES, conferenceInviteText, runConference, type ConfActivity } from '../engine/conferences';
import { ISSUES } from '../data/parties';
import { withRng } from '../engine/helpers';

export function ConferenceView() {
  const g = useStore((s) => s.game);
  const act = useStore((s) => s.act);
  const [picks, setPicks] = useState<ConfActivity[]>([]);
  const [issue, setIssue] = useState('economy');
  if (!g?.conference || g.partyRoom || g.debate || g.divisions || g.quarterly || g.annualReport) return null;
  const c = g.conference;
  const color = partyColor(g, c.party === 'LNP' ? 'LNP' : c.party);
  const toggle = (id: ConfActivity) => setPicks((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 2 ? [p[1], id] : [...p, id]));
  const attend = (list: ConfActivity[]) => act((d) => withRng(d, (rng) => runConference(d, rng, list, issue)));
  const close = () => {
    setPicks([]);
    act((d) => (d.conference = undefined));
  };
  return (
    <div className="scrim popup-scrim">
      <div className="cf" role="dialog" aria-modal="true" aria-labelledby="cf-title">
        <header className="cf-band" style={{ background: `linear-gradient(135deg, ${color}, #17201c)` }}>
          <span className="dv-eyebrow">
            {c.invite === 'keynote' ? 'Keynote invitation' : c.invite === 'speaker' ? 'Speaking invitation' : 'Delegate'} · {c.city}
          </span>
          <h2 id="cf-title">{c.name}</h2>
          <span className="dv-sub">{conferenceInviteText(g, c)}</span>
        </header>
        {!c.results ? (
          <>
            <div className="cf-body">
              <p className="small muted" style={{ margin: '0 0 8px' }}>
                Choose up to two things to do this weekend ({picks.length}/2).
              </p>
              <div className="cf-grid">
                {ACTIVITIES.map((a) => {
                  const on = picks.includes(a.id);
                  return (
                    <button key={a.id} className={`cf-act ${on ? 'on' : ''} ${a.id === 'speech' && c.invite === 'keynote' ? 'star' : ''}`} onClick={() => toggle(a.id)} aria-pressed={on}>
                      <span className="cf-ico">{a.icon}</span>
                      <b>{a.title(c)}</b>
                      <span>{a.desc}</span>
                      <span className="cf-check">{on ? '✓ Chosen' : 'Choose'}</span>
                    </button>
                  );
                })}
              </div>
              {picks.includes('motion') && (
                <label className="field" style={{ marginTop: 10 }}>
                  Your motion is about
                  <select className="input" value={issue} onChange={(e) => setIssue(e.target.value)}>
                    {ISSUES.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <footer className="dv-foot dvr-foot">
              <button className="btn lg" onClick={() => attend([])}>
                Stay Away
              </button>
              <button className="btn primary lg" disabled={!picks.length} onClick={() => attend(picks)} autoFocus>
                Go To The Conference
              </button>
            </footer>
          </>
        ) : (
          <>
            <div className="cf-body">
              {c.results.map((r, i) => (
                <div key={i} className="cf-result">
                  <b>{r.title}</b>
                  <p>{r.text}</p>
                  <div className="cf-gains">
                    {r.gains.map((x) => (
                      <span key={x} className={`bw-chip ${/−/.test(x) ? 'neg' : 'pos'}`}>
                        {x}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <footer className="dv-foot">
              <button className="btn primary lg" style={{ width: '100%' }} onClick={close} autoFocus>
                Continue
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
