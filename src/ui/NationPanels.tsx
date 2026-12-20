// Two national institutions shown above the local elections: Cambodia's regime (the opposition's standing
// with the election committee, and what the player can do about it) and Finland's presidency.
import { useStore } from '../store';
import { partyColor } from './common';
import { ActionCard } from './ActionCard';
import { ACTIONS } from '../engine/actions';
import { REGIME_MOVES, registrationOdds } from '../engine/regime';
import { daysToPresidential } from '../engine/president';
import { fmtDate } from '../engine/setup';

const Meter = ({ label, v, tip, bad }: { label: string; v: number; tip: string; bad?: boolean }) => (
  <div className="rg-meter" data-tip={tip} data-tip-title={label}>
    <div className="rg-meter-top">
      <span>{label}</span>
      <b className="num">{Math.round(v)}</b>
    </div>
    <div className="rg-track">
      <i style={{ width: `${Math.max(0, Math.min(100, v))}%`, background: bad ? (v > 66 ? '#a3242b' : v > 40 ? '#c98a1b' : '#1f6b4a') : v > 66 ? '#1f6b4a' : v > 40 ? '#c98a1b' : '#a3242b' }} />
    </div>
  </div>
);

export function RegimePanel() {
  const g = useStore((s) => s.game)!;
  const R = g.regime;
  if (!R) return null;
  const me = g.people[g.player.personId];
  const mine = me.party === R.party;
  const name = g.parties[R.party]?.short ?? R.party;
  const days = Math.round((Date.parse(g.electionDate) - Date.parse(g.date)) / 86400000);
  const status = R.status === 'registered' ? 'On the register: its candidates can stand' : R.status === 'dissolved' ? 'Dissolved by the Supreme Court' : 'Struck off: not on the ballot';
  return (
    <section className="rg" data-noloc>
      <header className="rg-head">
        <div>
          <span className="rg-kicker">A one-party state</span>
          <h3>
            <i className="rg-dot" style={{ background: partyColor(g, R.party) }} />
            {name}: <span className={`rg-status ${R.status}`}>{status}</span>
          </h3>
          <p className="small muted">
            The polls show how Cambodians would vote if every party could stand. The National Election Committee settles the ballot paper {days > 75 ? `75 days before polling day (in ${days - 75} days)` : R.ruled === g.electionDate ? 'for this election already' : 'now'}; a party left off it wins nothing, and its voters stay home, spoil their papers or are walked to the polls.
            {R.vessel ? ` ${name}’s candidates stand on the ${g.parties[R.vessel]?.short ?? R.vessel} line if it is still barred.` : ''}
            {R.status !== 'registered' ? ` If ${name} applied to register today, the chance would be about ${Math.round(registrationOdds(R) * 100)}%.` : ''}
          </p>
          {R.detainedUntil && R.detainedUntil > g.date && <p className="rg-jail">You are held at Prey Sar prison until {fmtDate(R.detainedUntil, { day: 'numeric', month: 'long', year: 'numeric' })}.</p>}
        </div>
        <div className="rg-meters">
          <Meter label="Regime pressure" v={R.pressure} bad tip="Lawsuits, arrests and inducements to defect. It rises as the opposition grows and eases under foreign pressure. High pressure costs the opposition votes even when it is on the ballot." />
          <Meter label="Room to organise" v={R.space} tip="Whether meetings, rallies and independent news are tolerated." />
          <Meter label="Foreign pressure" v={R.intl} tip="The EU’s trade preferences, aid and sanctions. It makes registration likelier and crackdowns costlier." />
          <Meter label="Commune network" v={R.network} tip="The party’s organisers and councillors in the communes: who collects thumbprints, finds candidates and gets the vote out." />
          <Meter label="Registration file" v={R.docs} tip="The paperwork the Interior Ministry demands before it will register the party." />
          {mine && <Meter label="Your legal jeopardy" v={R.charges} bad tip="Defamation suits and incitement charges against you. At 100 you are arrested and held for weeks." />}
        </div>
      </header>
      {mine ? (
        <div className="rg-moves">
          {REGIME_MOVES.map((m) => {
            const a = ACTIONS.find((x) => x.id === m.id);
            return a ? <ActionCard key={m.id} g={g} a={a} /> : null;
          })}
        </div>
      ) : (
        <p className="small muted">Only {name} has this fight on its hands. From {g.parties[me.party]?.short ?? 'your party'} you watch it, and vote on what the government does about it.</p>
      )}
      <details className="rg-log" open>
        <summary>What has happened</summary>
        <ul>
          {R.log.slice().reverse().slice(0, 14).map((e, i) => (
            <li key={i} className={e.tone}>
              <span className="num muted">{fmtDate(e.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span> {e.text}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

export function PresidentPanel() {
  const g = useStore((s) => s.game)!;
  const P = g.president;
  if (!P) return null;
  const days = daysToPresidential(g) ?? 0;
  const camp = ACTIONS.find((a) => a.id === 'presCampaign');
  const pname = (p: string) => (p === 'IND' ? 'Independent' : g.parties[p]?.short ?? p);
  const field = P.pending?.candidates ?? P.field;
  return (
    <section className="rg pr" data-noloc>
      <header className="rg-head">
        <div>
          <span className="rg-kicker">President of the Republic</span>
          <h3>
            <i className="rg-dot" style={{ background: partyColor(g, P.party) }} />
            {P.name} <span className="small muted">({pname(P.party)}), since {fmtDate(P.since, { month: 'long', year: 'numeric' })}{P.terms > 1 ? ', second term' : ''}</span>
          </h3>
          <p className="small muted">
            Elected directly for six years: if nobody wins more than half the vote, the top two meet again two weeks later. The President leads foreign policy with the government and commands the defence forces.
            {P.pending ? ` Second round: ${fmtDate(P.pending.runoff!, { day: 'numeric', month: 'long', year: 'numeric' })} (${days} days).` : ` Next election: ${fmtDate(P.next, { day: 'numeric', month: 'long', year: 'numeric' })} (${days} days).`}
          </p>
        </div>
        {camp && field && <ActionCard g={g} a={camp} />}
      </header>
      {field && (
        <div className="pr-field">
          <b className="small">{P.pending ? 'First round' : 'The candidates'}</b>
          {field.slice().sort((a, b) => (b.r1 ?? 0) - (a.r1 ?? 0)).map((c) => (
            <span key={c.name} className="pr-cand">
              <i className="rg-dot" style={{ background: partyColor(g, c.party) }} />
              {c.name} <span className="muted">{pname(c.party)}</span>
              {c.r1 !== undefined && <b className="num"> {c.r1.toFixed(1)}%</b>}
            </span>
          ))}
        </div>
      )}
      <div className="pr-hist">
        {P.history.slice().reverse().map((e) => {
          const ranked = e.candidates.slice().sort((a, b) => (b.r1 ?? 0) - (a.r1 ?? 0));
          const max = Math.max(...ranked.map((c) => c.r1 ?? 0), 1);
          return (
            <div key={e.date} className="pr-el">
              <h4>
                {e.date.slice(0, 4)} presidential election{e.real ? '' : ' (game)'} <span className="small muted">{fmtDate(e.date, { day: 'numeric', month: 'long' })}{e.runoff ? ` and ${fmtDate(e.runoff, { day: 'numeric', month: 'long' })}` : ''}</span>
              </h4>
              <table className="le-table small">
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th>Party</th>
                    <th className="r">First round</th>
                    <th className="r">Second round</th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.map((c) => (
                    <tr key={c.name} className={c.name === e.winner ? 'pr-won' : ''}>
                      <td>
                        <span className="le-bar" style={{ width: `${((c.r1 ?? 0) / max) * 100}%`, background: `color-mix(in srgb, ${partyColor(g, c.party)} 30%, transparent)`, borderLeftColor: partyColor(g, c.party) }} />
                        <span className="le-name">{c.name}{c.name === e.winner ? ' ✓' : ''}</span>
                      </td>
                      <td>{pname(c.party)}</td>
                      <td className="r num">{c.r1?.toFixed(2)}%</td>
                      <td className="r num">{c.r2 !== undefined ? `${c.r2.toFixed(2)}%` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
    </section>
  );
}
