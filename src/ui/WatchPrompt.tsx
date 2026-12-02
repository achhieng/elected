import { ELECTION_NAME, JURISDICTIONS, COAL_NAME } from '../engine/jur';
// Another parliament's election (or by-election) night: watch the count, or skip to the result.
import { useStore } from '../store';
import { fmtDate } from '../engine/setup';
import { JUR_NAME, JUR_TINT } from './jurs';
import { LogoMark } from './Logo';

export function WatchPrompt() {
  const g = useStore((s) => s.game);
  const watch = useStore((s) => s.watchOther);
  const skip = useStore((s) => s.skipOther);
  const w = g?.watch?.[0];
  if (!g || !w || !g.others?.[w.jur]) return null;
  const o = g.others[w.jur]!;
  const fed = w.jur === 'federal';
  const title =
    w.kind === 'general'
      ? `${ELECTION_NAME[w.jur]} Night`
      : `${w.seats?.join(' and ') ?? ''} By-Election${(w.seats?.length ?? 0) > 1 ? 's' : ''}`;
  const blurb =
    w.kind === 'general'
      ? fed
        ? 'Polls have closed across Australia. Watch the count for the House and the Senate, seat by seat, or skip straight to the result.'
        : `Polls have closed across ${JUR_NAME[w.jur]}. Watch the count for the ${JURISDICTIONS[w.jur].house}${JURISDICTIONS[w.jur].unicameral ? '' : ' and the Legislative Council'}, or skip straight to the result.`
      : `There is a by-election tonight in ${fed ? 'the federal Parliament' : JUR_NAME[w.jur]}. Do you want to watch the count, or just see the result?`;
  return (
    <div className="scrim popup-scrim">
      <div className="watch-card" role="dialog" aria-modal="true" aria-labelledby="watch-title" data-noloc>
        <div className="watch-head" style={{ background: JUR_TINT[w.jur] }}>
          <LogoMark size={40} />
          <div>
            <div className="watch-kicker">{fed ? 'Federal' : JUR_NAME[w.jur]} · {fmtDate(w.date)}</div>
            <h2 id="watch-title">{title}</h2>
          </div>
        </div>
        <div className="watch-body">
          <p>{blurb}</p>
          {w.kind !== 'general' && Object.values(o.night?.causes ?? {}).map((c, i) => (
            <p key={i} className="small watch-why">{c.split('\n')[0]}</p>
          ))}
          <p className="small muted">
            {o.government.bloc === 'labor' ? 'Labor' : COAL_NAME[w.jur]} {o.government.type} government going in. You are not a candidate here: your own parliament waits until you are done.
          </p>
        </div>
        <div className="watch-foot">
          <button className="btn" onClick={() => (w.kind === 'general' ? watch(w.jur, true) : skip(w.jur))}>
            Skip To The Result
          </button>
          <button className="btn primary" onClick={() => watch(w.jur)} autoFocus>
            Watch The Count
          </button>
        </div>
      </div>
    </div>
  );
}
