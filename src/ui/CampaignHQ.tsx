// Campaign HQ: the player's primary campaign in America. The race and the polls, the money, the
// turnout operation, the endorsements, the week's campaign work, and the openings in the state.
import { useState } from 'react';
import { useStore } from '../store';
import { withRng } from '../engine/helpers';
import { fmtDate } from '../engine/setup';
import { US_STATE_NAMES } from '../data/us';
import { playerState, CAMP_ACTS, ENDORSERS, endorseChance, enterRace, factionLabel, myPCand, myPRace, openings, pollAvg, relocateAndRun, shares, campaignAct, type UsPRace } from '../engine/usPrimary';
import { CandCards, PrimaryPollChart } from './UsPrimaryCards';
import { PresBlock, RaceBlock, UsPrimaryResults } from './UsPrimaryResults';
import { partyColor, Modal } from './common';
import type { GameState } from '../engine/types';

type Tab = 'camp' | 'open' | 'races' | 'results';
const money = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}k` : `$${Math.round(n)}`);
const daysTo = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 864e5);

export function CampaignHQ({ onClose }: { onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const r = myPRace(g);
  const [tab, setTab] = useState<Tab>(r && !r.winner ? 'camp' : 'open');
  return (
    <Modal title="Campaign HQ" onClose={onClose} size="wide">
      <div className="hq">
        <nav className="hq-tabs">
          {(
            [
              ['camp', 'My Campaign'],
              ['open', 'Openings'],
              ['races', 'Races In My State'],
              ['results', 'Primary Results'],
            ] as [Tab, string][]
          ).map(([k, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </nav>
        {!g.usPrim ? (
          <p className="hq-empty">The primary season opens on 1 December before each election year. Until then, build your name and your war chest.</p>
        ) : tab === 'camp' ? (
          r ? <MyCampaign g={g} r={r} /> : <p className="hq-empty">You are not running in a primary this cycle. See the openings in your state.</p>
        ) : tab === 'open' ? (
          <Openings g={g} />
        ) : tab === 'races' ? (
          <StateRaces g={g} />
        ) : (
          <UsPrimaryResults g={g} date={`${g.usPrim.year}-11-01`} />
        )}
      </div>
    </Modal>
  );
}

function MyCampaign({ g, r }: { g: GameState; r: UsPRace }) {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const me = myPCand(g)!;
  const camp = g.usPrim!.camp!;
  const left = daysTo(g.date, r.date);
  const avg = pollAvg(r);
  const sh = shares(g, r);
  const run = (a: (typeof CAMP_ACTS)[number]['id'], arg?: string) => {
    let out = '';
    act((d) => {
      out = withRng(d, (rng) => campaignAct(d, rng, a, arg));
    });
    if (out) toast(out);
  };
  const res = r.runoff?.result ?? r.result;
  const pollRes = avg ? { pct: avg, votes: {}, turnout: 0, by: {} } : undefined;
  const live = r.cands.filter((c) => !c.out);
  const avail = ENDORSERS.filter((e) => (e.party === r.party || e.party === '*') && (!e.offices || e.offices.includes(r.office)) && !(e.id === 'potus' && g.us?.presParty !== 'LIB') && !(e.id === 'gov' && g.us?.governors[r.st]?.party !== r.party));
  return (
    <div className="hq-camp">
      <div className="hq-race" style={{ borderColor: partyColor(g, r.party) }}>
        <div>
          <span className="hq-kick">{r.party === 'ALP' ? 'DEMOCRATIC' : 'REPUBLICAN'} PRIMARY · {r.office === 'president' ? 'PRESIDENT' : r.office === 'senate' ? `U.S. SENATE · ${US_STATE_NAMES[r.st]}` : r.office === 'governor' ? `GOVERNOR · ${US_STATE_NAMES[r.st]}` : `U.S. HOUSE · ${r.name.toUpperCase()}`}</span>
          <h3>{r.winner ? (r.winner === me.id ? 'You won the nomination' : 'The primary is over') : r.office === 'president' ? `Next contest: ${(r.contests ?? []).find((k) => !k.done)?.label ?? '—'}` : left >= 0 ? `${left} days to primary day` : r.runoff && !r.runoff.result ? `Runoff on ${fmtDate(r.runoff.date)}` : 'Primary day'}</h3>
          <small>{r.office === 'president' ? `${(r.contests ?? []).filter((k) => k.done).length} of ${(r.contests ?? []).length} contest days held · ${(r.needed ?? 0).toLocaleString()} delegates to clinch` : `Primary: ${fmtDate(r.date)}${r.runoff ? ` · runoff ${fmtDate(r.runoff.date)}` : ''}`}</small>
        </div>
        <div className="hq-stats">
          <span><b>{money(g.player.money)}</b><small>Cash on hand</small></span>
          <span><b>{money(camp.raised)}</b><small>Raised</small></span>
          <span><b>{Math.round(me.field)}</b><small>Turnout operation</small></span>
          <span><b>{g.player.volunteers.toLocaleString()}</b><small>Volunteers</small></span>
          <span><b>{me.momentum >= 0 ? '+' : ''}{Math.round(me.momentum)}</b><small>Momentum</small></span>
        </div>
      </div>
      <div className="hq-grid">
        <section>
          <h4>{res ? 'Result' : avg ? 'Polling average' : 'The field'}</h4>
          <CandCards g={g} r={r} res={res ?? pollRes} called={r.winner} dels={r.office === 'president' ? r.delegates : undefined} compact={!res && !avg} />
          {!res && (
            <>
              <h4>Polls</h4>
              <PrimaryPollChart r={r} />
              {r.polls.length > 0 && (
                <table className="hq-polls">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Pollster</th>
                      {live.map((c) => (
                        <th key={c.id} style={{ color: c.color }}>{c.name.split(' ').slice(-1)[0]}</th>
                      ))}
                      <th>Und.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.polls.slice(0, 8).map((p) => (
                      <tr key={p.date + p.pollster}>
                        <td className="num">{fmtDate(p.date, { day: 'numeric', month: 'short' })}</td>
                        <td>{p.pollster} <small className="muted">n={p.n}</small></td>
                        {live.map((c) => {
                          const top = Math.max(...Object.values(p.pct));
                          return (
                            <td key={c.id} className="num" style={p.pct[c.id] === top ? { fontWeight: 800, color: c.color } : undefined}>
                              {p.pct[c.id]?.toFixed(0) ?? '—'}
                            </td>
                          );
                        })}
                        <td className="num muted">{p.und}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="small muted">Polls come monthly, and every week in the final two months. {left <= 56 && left >= 0 ? 'We are in the final stretch: polls weekly.' : ''} Your internal model has you on about {Math.round((sh[me.id] ?? 0) * 100)}% if the primary were held today.</p>
            </>
          )}
        </section>
        <section>
          {!r.winner && (
            <>
              <h4>This week on the campaign</h4>
              <p className="small muted">
                {g.player.hours} hours and {Math.round(g.player.energy)} energy left this week. Primary turnout is low (about a quarter of the party’s voters): a strong turnout operation is the biggest edge you can build.
              </p>
              <div className="hq-acts">
                {CAMP_ACTS.map((a) => {
                  const cost = a.money?.(r) ?? 0;
                  const ok = g.player.hours >= a.hours && g.player.energy >= a.energy && g.player.money >= cost && !(a.id === 'debate' && (!!camp.debated || left > 60));
                  return (
                    <button key={a.id} className="hq-act" disabled={!ok} onClick={() => run(a.id)} title={a.desc}>
                      <span className="hq-ico">{a.icon}</span>
                      <b>{a.name}</b>
                      <small>{a.desc}</small>
                      <em>
                        {a.hours}h · {a.energy} energy{cost ? ` · ${money(cost)}` : ''}
                      </em>
                    </button>
                  );
                })}
              </div>
              <h4>Endorsements</h4>
              <div className="hq-ends">
                {avail.map((e) => {
                  const has = r.cands.find((c) => c.endorse.includes(e.id));
                  const p = has ? 0 : endorseChance(g, r, me, e);
                  return (
                    <div key={e.id} className={`hq-end ${has ? (has.player ? 'mine' : 'theirs') : ''}`}>
                      <span>
                        <b>{e.name}</b>
                        <small>{e.blurb}</small>
                      </span>
                      {has ? (
                        <em style={{ background: has.color }}>{has.player ? 'Endorsed you' : `Backs ${has.name.split(' ').slice(-1)[0]}`}</em>
                      ) : (
                        <button className="btn small" disabled={g.player.hours < 4 || g.player.energy < 4} onClick={() => run('endorse', e.id)}>
                          Ask ({Math.round(p * 100)}%)
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
          <h4>Campaign diary</h4>
          <ul className="hq-log">
            {camp.log.slice(0, 14).map((l, i) => (
              <li key={i}>
                <small className="num">{fmtDate(l.date, { day: 'numeric', month: 'short' })}</small> {l.text}
              </li>
            ))}
          </ul>
          <h4>Your opponents</h4>
          <ul className="hq-opp">
            {r.cands.filter((c) => !c.player).map((c) => (
              <li key={c.id}>
                <i style={{ background: c.color }} />
                <b>{c.name}</b> {c.inc ? '(incumbent)' : ''} · {factionLabel(r.party, c.faction)}{c.job ? ` · ${c.job}` : ''} · {money(c.money)} raised · turnout operation {Math.round(c.field)}
                {c.endorse.length ? ` · endorsed by ${c.endorse.map((id) => ENDORSERS.find((x) => x.id === id)?.name).filter(Boolean).join(', ')}` : ''}
                {c.out ? ' · withdrew' : ''}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Openings({ g }: { g: GameState }) {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const list = openings(g);
  const mine = myPRace(g);
  const busy = !!mine && !mine.winner;
  const go = (o: (typeof list)[number]) => {
    let out = '';
    act((d) => {
      out = withRng(d, (rng) => (o.seatId ? relocateAndRun(d, rng, o.seatId) : enterRace(d, rng, o.raceId!)));
    });
    toast(out);
  };
  const st = playerState(g);
  return (
    <div className="hq-open">
      <p className="small">
        Every seat you could run for this cycle in {US_STATE_NAMES[st] ?? 'your state'}: House seats whose member is retiring (you would move into the district), and the Senate and governor’s races. A challenge to a sitting member of your own party is possible, but hard. Filing closes three weeks before each primary.
      </p>
      {busy && <p className="hq-note">You are already running in {mine!.name}. You can run in one primary at a time.</p>}
      {!list.length && <p className="hq-empty">No openings right now. Retirements are usually announced over the winter.</p>}
      <div className="hq-olist">
        {list.map((o) => (
          <div key={o.key} className={`hq-o ${o.kind}`}>
            <span className="hq-o-k">{o.kind === 'house' ? 'U.S. HOUSE' : o.kind === 'senate' ? 'U.S. SENATE' : 'GOVERNOR'}</span>
            <b>{o.title}</b>
            <small>{o.why} · primary {fmtDate(o.date)}</small>
            <button className="btn small primary" disabled={busy} onClick={() => go(o)}>
              {o.kind === 'house' ? 'Move And Run' : 'Run'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function StateRaces({ g }: { g: GameState }) {
  const st = playerState(g);
  const races = (g.usPrim?.races ?? []).filter((r) => (r.office === 'senate' || r.office === 'governor') && r.st === st);
  const pres = (g.usPrim?.races ?? []).filter((r) => r.office === 'president');
  return (
    <div>
      {pres.map((r) => (
        <PresBlock key={r.id} g={g} r={r} />
      ))}
      {!races.length && <p className="hq-empty">No statewide races in {US_STATE_NAMES[st] ?? 'your state'} this cycle.</p>}
      <div className="upr-grid">
        {races.map((r) => (
          <div key={r.id}>
            <RaceBlock g={g} r={r} />
            {!r.result && r.polls.length > 1 && <PrimaryPollChart r={r} />}
          </div>
        ))}
      </div>
    </div>
  );
}
