// Before a government bill (or the Budget) goes in: the party room, the factions and the coalition
// partners have their say. For each objection, compromise (water the measures down), spend
// political capital to shut it out, or ignore it and risk members voting against it on the floor.
// The reaction forecast shows how unions, business and others are likely to respond.
import { reactionsTo, pollImpact, summarise, type Objection } from '../engine/budgetPolitics';

export type Answer = 'compromise' | 'override' | 'ignore';

export function ObjectionReview({ objections, answers, setAnswer, pc, editable }: { objections: Objection[]; answers: Record<string, Answer>; setAnswer: (o: Objection, a: Answer) => void; pc: number; editable: boolean }) {
  if (!objections.length) return <p className="small">The party room, the factions and {objections.length ? '' : 'any coalition partners '}are on board. Nobody is threatening to vote against it.</p>;
  const spent = objections.reduce((a, o) => a + (answers[o.id] === 'override' ? o.pc : 0), 0);
  return (
    <div className="obj-list">
      {objections.map((o) => {
        const a = answers[o.id];
        const canPc = pc - spent + (a === 'override' ? o.pc : 0) >= o.pc;
        return (
          <div key={o.id} className={`obj sev${o.severity}`}>
            <div className="obj-head">
              <b className="small">{o.from}</b>
              <span className={`chip ${o.severity >= 3 ? 'neg' : o.severity === 2 ? 'warn' : ''}`}>{o.severity >= 3 ? 'Open revolt' : o.severity === 2 ? 'Serious concerns' : 'Grumbling'}</span>
              <span className="tiny muted">{o.mps} {o.kind === 'partner' ? 'coalition MPs' : 'MPs'}</span>
            </div>
            <p className="small obj-text">{o.text}</p>
            <div className="obj-choices">
              <button className={a === 'compromise' ? 'on' : ''} disabled={!editable} onClick={() => setAnswer(o, 'compromise')} title="Halve the measures they object to (or keep the law as it stands)">
                🤝 Compromise
                <small>Water down {Object.keys(o.compromise).length} measure{Object.keys(o.compromise).length === 1 ? '' : 's'}</small>
              </button>
              <button className={a === 'override' ? 'on' : ''} disabled={!editable || !canPc} onClick={() => setAnswer(o, 'override')} title="Lean on them: deals, promises and a firm hand">
                💼 Shut them out
                <small>{o.pc} political capital{o.kind === 'partner' ? ', strains the coalition' : ', some resentment'}</small>
              </button>
              <button className={a === 'ignore' ? 'on' : ''} disabled={!editable} onClick={() => setAnswer(o, 'ignore')} title="Press on regardless">
                ⚠️ Ignore
                <small>{o.kind === 'partner' ? (o.severity >= 3 ? 'They may vote it down' : 'They may not back it') : `Up to ${Math.round(o.severity * 11)}% of them may cross the floor`}</small>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** How unions, business and the rest will react, and the likely swing in the polls. */
export function ReactionForecast({ areaId, prov, compact }: { areaId: string; prov: Record<string, number>; compact?: boolean }) {
  const sm = summarise(areaId, prov);
  const rs = reactionsTo(sm);
  const swing = pollImpact(sm, rs);
  const fmtJobs = (k: number) => `${k >= 0 ? '+' : '−'}${Math.abs(Math.round(k * 1000)).toLocaleString()}`;
  return (
    <div className="rf">
      <div className="bud-kv"><span>Likely swing on the night</span><b className={`num ${swing >= 0 ? 'pos-t' : 'neg-t'}`}>{swing >= 0 ? '+' : '−'}{Math.abs(swing).toFixed(1)} pts</b></div>
      {sm.directCut >= 0.5 && <div className="bud-kv"><span>Public sector jobs cut</span><b className="num neg-t">{fmtJobs(-sm.directCut)}</b></div>}
      {rs.length === 0 && <span className="tiny muted">No strong reactions either way.</span>}
      {rs.slice(0, compact ? 5 : 8).map((r) => (
        <div key={r.group} className="rf-row">
          <span className="small">{r.label}</span>
          <span className={`chip ${r.score < 0 ? 'neg' : 'pos'}`}>{r.score <= -6 ? 'Furious: strikes likely' : r.score <= -3.5 ? 'Angry: will campaign' : r.score < 0 ? 'Unhappy' : r.score >= 5 ? 'Delighted' : 'Pleased'}</span>
        </div>
      ))}
    </div>
  );
}
