import { factionColour } from '../data/parties';
import { PartyText } from './PartyText';
import { useStore } from '../store';
import { Avatar } from './Avatar';
import { partyColor } from './common';
import { fullName } from '../engine/people';
import { withRng } from '../engine/helpers';
import { answerDebate } from '../engine/debate';

const STYLE_LABEL = { policy: 'Policy', personal: 'Personal', attack: 'Attack', deflect: 'Deflect' } as const;

export function DebateModal() {
  const g = useStore((s) => s.game);
  const act = useStore((s) => s.act);
  const d = g?.debate;
  if (!g || !d || g.partyRoom) return null;
  const me = g.people[g.player.personId];
  const others = (d.participants?.length ? d.participants : [d.opponentId ?? '']).map((id) => g.people[id]).filter(Boolean);
  const qi = d.answers.length;
  const q = d.questions[qi];
  const answer = (id: string) => act((s) => withRng(s, (rng) => answerDebate(s, rng, id)));
  const close = () => act((s) => (s.debate = undefined));
  const res = d.result;
  return (
    <div className="scrim popup-scrim">
      <div className="popup debate" role="alertdialog" aria-modal="true" aria-labelledby="debate-title">
        <div className="popup-kicker">
          <span>{d.kind === 'leadership' ? 'Leadership Debate' : d.kind === 'leaders' ? "Leaders' Debate" : "Candidates' Forum"}</span>
          <span className="tiny">{res ? 'Verdict' : `Question ${qi + 1} of ${d.questions.length}`}</span>
        </div>
        <div className="popup-body">
          <h2 id="debate-title">{d.title}</h2>
          <p className="tiny muted" style={{ marginTop: 2 }}>{d.setting}</p>
          <div className="db-stage">
            {[me, ...others].map((o, i) => {
              const size = others.length > 2 ? 48 : 64;
              // a leadership debate is within one party: show each contender's faction; otherwise their party
              const fac = g.parties[o.party]?.factions?.find((f) => f.id === o.faction)?.name;
              const sub = d.kind === 'leadership' ? fac ?? 'Non-aligned' : g.parties[o.party]?.short ?? o.party;
              return (
                <div key={o.id} className="db-slot">
                  {i > 0 && <span className="db-vs" style={{ height: size }}>vs</span>}
                  <div className="db-who">
                    <Avatar spec={o.avatar} party={partyColor(g, o.party)} size={size} rounded="circle" ring={partyColor(g, o.party)} />
                    <b className="small">{fullName(o)}{o.id === me.id ? ' (you)' : ''}</b>
                    <span className="tiny db-fac" style={d.kind === 'leadership' ? { color: factionColour(g.parties[o.party], o.faction), fontWeight: 700 } : undefined}>{sub}</span>
                  </div>
                </div>
              );
            })}
          </div>
          {!res && q && (
            <>
              <div className="db-q">
                <span className="tiny muted">{q.asker} asks:</span>
                <p>“{q.q}”</p>
              </div>
            </>
          )}
          {res && (
            <div className={`db-result ${res.net > 0.3 ? 'good' : res.net < -0.3 ? 'bad' : ''}`}>
              <div className="db-verdict">{res.verdict}</div>
              {res.lines.map((l, i) => (
                <p key={i} className="small" style={{ margin: '4px 0' }}><PartyText g={g} text={l} /></p>
              ))}
              {res.ranking && res.ranking.length > 2 && (
                <ol className="db-rank">
                  {res.ranking.map((r) => (
                    <li key={r.id} className={r.id === me.id ? 'me' : ''}>
                      <span className="sq" style={{ background: partyColor(g, g.people[r.id]?.party) }} /> {r.id === me.id ? 'You' : fullName(g.people[r.id])}
                    </li>
                  ))}
                </ol>
              )}
              {res.effect && <p className="small"><b><PartyText g={g} text={res.effect} /></b></p>}
            </div>
          )}
        </div>
        <div className="popup-actions">
          {!res && q
            ? q.options.map((o) => (
                <button key={o.id} className="btn answer" onClick={() => answer(o.id)}>
                  <span className="grow" style={{ textAlign: 'left' }}>
                    {o.label}
                    <span className="tiny muted" style={{ display: 'block', fontWeight: 400 }}>{STYLE_LABEL[o.style]}</span>
                  </span>
                </button>
              ))
            : (
              <button className="btn primary lg" onClick={close} autoFocus style={{ alignSelf: 'flex-end' }}>
                Continue
              </button>
            )}
        </div>
      </div>
    </div>
  );
}
