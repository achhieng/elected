// The Party Designer: a full-screen studio for founding a breakaway party. Identity, political
// direction, flagship issues and policy stances, the how-to-vote card (and where the party's
// preferences will most likely go), the first candidates and a launch poll estimate, all live.
import { BlocPicker } from './BlocPicker';
import { JUR, COAL_NAME } from '../engine/jur';
import { seriesName } from '../engine/newParty';
import { abbr } from './SeatCard';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { Avatar } from './Avatar';
import { partyColor } from './common';
import { ACTIONS, canAfford, performAction } from '../engine/actions';
import { ISSUES, isCoalition, type Party } from '../data/parties';
import { DIRECTIONS, PRESET_COLOURS, defaultIssues, launchEstimate, likelyFollowers, naturalTpp, prefSplit, seatAffinity, suggestedOrder, type NewPartyPlan } from '../engine/newParty';
import { SEATS, STATE_NAMES } from '../engine/model';
import { eligibleSeats, CANDIDATE_COST } from '../engine/realign';
import { ideologyOf } from '../engine/ideology';
import { fullName } from '../engine/people';
import { partyName } from '../engine/helpers';
import type { GameState } from '../engine/types';

const STEPS = ['Identity', 'Direction', 'Platform', 'Preferences', 'Launch'] as const;
type Step = (typeof STEPS)[number];

// New Zealand has no preferences: the fourth step is where the party sits for forming a government
const stepLabel = (st: Step) => (st === 'Preferences' && JUR.mmp ? 'Partners' : st);
const dirName = (d: { id: string; name: string }) => (JUR.mmp && d.id === 'teal' ? 'Blue-Green' : d.name);
const dirBlurb = (d: { id: string; blurb: string }) =>
  JUR.mmp && d.id === 'teal' ? 'Market-friendly environmentalism: climate, integrity and sound books.' : JUR.mmp && d.id === 'regional' ? 'Rural New Zealand first: farmers, water, roads and regional services.' : d.blurb;
/** "the Liberals", "the Greens", but in New Zealand plain "Labour", "National", "ACT" */
const theParty = (g: GameState, id: string) => {
  const n = partyName(g, id);
  return JUR.mmp && !/s$/.test(n) ? n : `the ${n}`;
};
const stanceWord = (v: number) => (v >= 0.75 ? 'Top priority' : v >= 0.4 ? 'Strong support' : v >= 0.1 ? 'Support' : v > -0.1 ? 'Neutral' : v > -0.5 ? 'Sceptical' : 'Oppose / cut');
const salWord = (v: number) => (v >= 7.5 ? 'Very high' : v >= 6 ? 'High' : v >= 4.5 ? 'Moderate' : 'Low');

export function PartyDesigner({ onClose }: { onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const me = g.people[g.player.personId];
  const from = me.party;
  const ideo = ideologyOf(me.beliefs);
  const nearest = DIRECTIONS.reduce((b, d) => (Math.abs(d.econ - ideo.econ) + Math.abs(d.social - ideo.social) < Math.abs(b.econ - ideo.econ) + Math.abs(b.social - ideo.social) ? d : b));
  const [step, setStep] = useState<Step>('Identity');
  const [plan, setPlan] = useState<NewPartyPlan>(() => ({
    name: '',
    short: '',
    color: PRESET_COLOURS[0],
    slogan: '',
    direction: nearest.id,
    econ: Math.round(ideo.econ),
    social: Math.round(ideo.social),
    flagship: Object.entries(nearest.issues).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k),
    issues: defaultIssues(nearest),
    prefOrder: [],
    slate: 'target',
    targetN: 6,
  }));
  const up = (p: Partial<NewPartyPlan>) => setPlan((x) => ({ ...x, ...p }));
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  // the card: suggested from where the party stands until the player reorders it
  const [touched, setTouched] = useState(false);
  const suggested = useMemo(() => suggestedOrder(g, { econ: plan.econ, social: plan.social, origin: from }, ''), [g, plan.econ, plan.social, from]);
  const order = touched && plan.prefOrder.length ? plan.prefOrder : suggested;
  const tpp = naturalTpp(g, plan.econ, plan.social, from, order);
  const split = useMemo(() => prefSplit(g, plan.econ, plan.social, tpp, order), [g, plan.econ, plan.social, tpp, order]);
  const followers = useMemo(() => likelyFollowers(g, plan), [g, plan.econ, plan.social]);
  const expFollowers = followers.reduce((a, f) => a + f.chance, 0);
  const est = launchEstimate(g, plan, from, Math.round(expFollowers));
  const action = ACTIONS.find((a) => a.id === 'breakaway')!;
  const cost = action.cost(g, {});
  const why = action.unavailable(g) ?? canAfford(g, cost);
  const ready = plan.name.trim().length >= 3 && plan.short.trim().length >= 2;

  // seats that suit the party most (for the first candidates)
  const tmpWorld = useMemo(() => {
    const tmp: Party = { ...(g.parties[from] ?? g.parties.ALP), id: '__new', custom: true, ownPoll: true, origin: from, direction: plan.direction, econ: plan.econ, social: plan.social, factions: [] };
    return { parties: { ...g.parties, __new: tmp }, seats: g.seats } as unknown as GameState;
  }, [g, from, plan.direction, plan.econ, plan.social]);
  const pool = useMemo(() => eligibleSeats(g, from === 'IND' ? 'ALP' : from).filter((d) => !d.electorate || true), [g, from]);
  const best = useMemo(() => SEATS.filter((d) => !d.list).map((d) => ({ d, a: seatAffinity(tmpWorld, '__new', d) })).sort((a, b) => b.a - a.a), [tmpWorld]);
  const affordable = Math.floor(20000 / CANDIDATE_COST);
  const slateN = plan.slate === 'followers' ? 0 : plan.slate === 'max' ? pool.length : plan.targetN ?? 6;

  const launch = () => {
    const res = act((d) => performAction(d, 'breakaway', { name: plan.name, short: plan.short, color: plan.color, plan: { ...plan, prefOrder: order } })) as string;
    toast(res);
    if (/^You founded/.test(res)) onClose();
  };
  const idx = STEPS.indexOf(step);
  const lean = tpp >= 55 ? { who: 'Labor', pct: tpp, c: partyColor(g, 'ALP') } : tpp <= 45 ? { who: 'the Coalition', pct: 100 - tpp, c: partyColor(g, 'LIB') } : null;
  const dir = DIRECTIONS.find((d) => d.id === plan.direction)!;
  const mmpBloc = plan.mmpBloc ?? (plan.econ < -1 ? 'left' : plan.econ > 1 ? 'right' : 'none');

  return (
    <div className="pd-wrap" role="dialog" aria-label="Found a new party">
      <header className="pd-top">
        <div className="pd-title">
          <span className="pd-kicker">Breakaway</span>
          <h1>Found a New Party</h1>
          <span className="pd-sub">Leaving {theParty(g, from)} · {cost.hours}h · {cost.energy} energy · {cost.pc} political capital</span>
        </div>
        <nav className="pd-steps">
          {STEPS.map((s, i) => (
            <button key={s} className={`pd-step ${s === step ? 'on' : ''} ${i < idx ? 'done' : ''}`} onClick={() => setStep(s)}>
              <b>{i + 1}</b> {stepLabel(s)}
            </button>
          ))}
        </nav>
        <button className="pd-x" onClick={onClose} aria-label="Close">
          ×
        </button>
      </header>

      <div className="pd-main">
        <section className="pd-stage">
          {step === 'Identity' && (
            <>
              <StageHead title="Who are you?" text="A name voters will remember, a short name for the ballot paper and the polls, a colour and a line to sell it." />
              <div className="pd-grid2">
                <label className="pd-field">
                  <span>Party Name</span>
                  <input className="input" value={plan.name} maxLength={48} placeholder="e.g. Australian Renewal Party" onChange={(e) => up({ name: e.target.value })} autoFocus />
                </label>
                <label className="pd-field">
                  <span>Short Name (ballot and polls)</span>
                  <input className="input" value={plan.short} maxLength={18} placeholder="e.g. Renewal" onChange={(e) => up({ short: e.target.value })} />
                </label>
                <label className="pd-field">
                  <span>Abbreviation (3 letters, for tickers and results)</span>
                  <input className="input" style={{ textTransform: 'uppercase', maxWidth: 120 }} value={plan.abbr ?? ''} maxLength={3} placeholder="e.g. REN" onChange={(e) => up({ abbr: e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3) })} />
                </label>
              </div>
              <label className="pd-field">
                <span>Slogan</span>
                <input className="input" value={plan.slogan} maxLength={60} placeholder="e.g. A fair go, for a change" onChange={(e) => up({ slogan: e.target.value })} />
              </label>
              <div className="pd-field">
                <span>Colour</span>
                <div className="pd-swatches">
                  {PRESET_COLOURS.map((c) => (
                    <button key={c} className={`pd-sw ${plan.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => up({ color: c })} aria-label={c} />
                  ))}
                  <label className="pd-sw pd-sw-custom" title="Custom colour">
                    <input type="color" value={plan.color} onChange={(e) => up({ color: e.target.value })} />+
                  </label>
                </div>
                {Object.values(g.parties).some((p) => !p.defunct && colourClash(p.color, plan.color)) && <span className="pd-warn">Close to {Object.values(g.parties).find((p) => !p.defunct && colourClash(p.color, plan.color))!.short}'s colour: voters may confuse you.</span>}
              </div>
            </>
          )}

          {step === 'Direction' && (
            <>
              <StageHead title="Political direction" text={JUR.mmp ? 'Where the party sits. It decides who you take party votes from, which electorates suit you, who you could govern with and which colleagues might follow.' : 'Where the party sits. It decides who you take votes from, which seats suit you, who your voters preference and which colleagues might follow.'} />
              <div className="pd-dirs">
                {DIRECTIONS.map((d) => (
                  <button key={d.id} className={`pd-dir ${plan.direction === d.id ? 'on' : ''}`} onClick={() => up({ direction: d.id, econ: d.econ, social: d.social, issues: defaultIssues(d), flagship: Object.entries(d.issues).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k) })}>
                    <b>{dirName(d)}</b>
                    <span>{dirBlurb(d)}</span>
                    {d.id === nearest.id && <em>Closest to your beliefs</em>}
                  </button>
                ))}
              </div>
              <div className="pd-tune">
                <div className="pd-sliders">
                  <Slider label="Economic" left="Left" right="Right" v={plan.econ} onChange={(v) => up({ econ: v })} />
                  <Slider label="Social" left="Progressive" right="Conservative" v={plan.social} onChange={(v) => up({ social: v })} />
                  <p className="pd-note">Your own beliefs sit at {ideo.econ.toFixed(1)} economic, {ideo.social.toFixed(1)} social. A party far from them is harder to lead convincingly.</p>
                </div>
                <Compass g={g} econ={plan.econ} social={plan.social} color={plan.color} label={plan.short || 'You'} origin={from} />
              </div>
            </>
          )}

          {step === 'Platform' && (
            <>
              <StageHead title="Flagship issues and policy" text="Pick up to three flagship issues. When they are in the news your vote rises; when they fade, so do you. Then set where you stand on everything else: it decides how your members vote on bills." />
              <div className="pd-issues">
                {ISSUES.map((i) => {
                  const on = plan.flagship.includes(i.id);
                  const sal = (g.national.salience as Record<string, number>)[i.id] ?? 5;
                  return (
                    <div key={i.id} className={`pd-issue ${on ? 'on' : ''}`}>
                      <button
                        className="pd-flag"
                        onClick={() => {
                          const f = on ? plan.flagship.filter((x) => x !== i.id) : plan.flagship.length < 3 ? [...plan.flagship, i.id] : plan.flagship;
                          up({ flagship: f, issues: on ? plan.issues : { ...plan.issues, [i.id]: Math.max(0.8, plan.issues[i.id] ?? 0) } });
                        }}
                        aria-pressed={on}
                      >
                        {on ? '★' : '☆'}
                      </button>
                      <div className="pd-issue-name">
                        <b>{i.name}</b>
                        <span className="pd-sal">
                          Voters care: <i style={{ width: `${sal * 10}%` }} /> {salWord(sal)}
                        </span>
                      </div>
                      <input type="range" min={-100} max={100} step={10} value={Math.round((plan.issues[i.id] ?? 0) * 100)} onChange={(e) => up({ issues: { ...plan.issues, [i.id]: +e.target.value / 100 } })} aria-label={`${i.name} stance`} />
                      <span className="pd-stance">{stanceWord(plan.issues[i.id] ?? 0)}</span>
                    </div>
                  );
                })}
              </div>
              <p className="pd-note">{plan.flagship.length}/3 flagship issues. On today's news cycle they are worth {est.parts.issues >= 0 ? '+' : ''}{est.parts.issues.toFixed(1)} points at launch.</p>
            </>
          )}

          {step === 'Preferences' && JUR.mmp && (
            <>
              <StageHead title="Which side are you on?" text="Under MMP there is no how-to-vote card. What matters is which bloc your party sits with: it decides whether your vote counts for the Left or the Right in the polls, and who you will talk to about forming a government. Unaligned parties can deal with either side." />
              <BlocPicker value={mmpBloc} onChange={(b) => up({ mmpBloc: b })} />
              <NzPartners g={g} econ={plan.econ} social={plan.social} bloc={mmpBloc} vote={est.vote} best={best.filter(({ d }) => !d.list).slice(0, 3).map(({ d }) => d.name)} />
            </>
          )}
          {step === 'Preferences' && !JUR.mmp && (
            <>
              <StageHead title="How-to-vote card" text="The order you ask your voters to number the other parties. Voters do not all follow the card: where your party stands and the party you came from shape where preferences really go. The count in every seat uses these flows." />
              <div className="pd-prefs">
                <div className="pd-card">
                  <div className="pd-card-head">
                    <b>{plan.short || 'Your party'} how-to-vote card</b>
                    <button
                      className="btn sm"
                      onClick={() => {
                        setTouched(false);
                        up({ prefOrder: [] });
                      }}
                    >
                      Use Suggested Order
                    </button>
                  </div>
                  <ol className="pd-order">
                    <li className="pd-order-self" style={{ borderColor: plan.color }}>
                      <span className="pd-n" style={{ background: plan.color }}>1</span>
                      <b>{plan.short || 'Your party'}</b>
                    </li>
                    {order.map((p, i) => (
                      <li key={p}>
                        <span className="pd-n">{i + 2}</span>
                        <span className="pd-pdot" style={{ background: partyColor(g, p) }} />
                        <span className="pd-oname">{g.parties[p]?.name ?? p}</span>
                        <span className="pd-oshare num">{(split.find((x) => x.party === p)?.pct ?? 0).toFixed(0)}%</span>
                        <span className="pd-move">
                          <button disabled={i === 0} onClick={() => move(order, i, -1, (o) => { setTouched(true); up({ prefOrder: o }); })} aria-label="Move up">▲</button>
                          <button disabled={i === order.length - 1} onClick={() => move(order, i, 1, (o) => { setTouched(true); up({ prefOrder: o }); })} aria-label="Move down">▼</button>
                        </span>
                      </li>
                    ))}
                  </ol>
                  <p className="pd-note">Percentages: the expected share of your voters' preferences each party receives once you are excluded.</p>
                </div>
                <div className="pd-flowbox">
                  <div className="pd-label">Two-party flow</div>
                  <div className="pd-tppbar">
                    <i style={{ width: `${tpp}%`, background: partyColor(g, 'ALP') }} />
                    <i style={{ width: `${100 - tpp}%`, background: partyColor(g, 'LIB') }} />
                  </div>
                  <div className="pd-tpprow">
                    <span>Labor {tpp.toFixed(0)}%</span>
                    <span>Coalition {(100 - tpp).toFixed(0)}%</span>
                  </div>
                  <p className="pd-verdict">
                    {lean ? (
                      <>
                        Your voters will <b>most likely preference {lean.who}</b>: about <b>{Math.round(lean.pct)}%</b> of your preferences will reach {lean.who === 'Labor' ? 'Labor' : 'the Coalition'} ahead of {lean.who === 'Labor' ? 'the Coalition' : 'Labor'}.
                      </>
                    ) : (
                      <>Your preferences will split <b>almost evenly</b> between the majors: you are the kingmaker no one can count on.</>
                    )}
                  </p>
                  <ul className="pd-why">
                    <li>Where you stand ({plan.econ >= 0 ? 'right' : 'left'} of centre economically, {plan.social >= 0 ? 'conservative' : 'progressive'} socially).</li>
                    <li>You came from the {partyName(g, from)}: some of your voters still lean back to it.</li>
                    <li>Your card puts {order.findIndex((p) => p === 'ALP') < order.findIndex((p) => isCoalition(p)) ? 'Labor above the Coalition' : 'the Coalition above Labor'}.</li>
                  </ul>
                </div>
              </div>
            </>
          )}

          {step === 'Launch' && (
            <>
              <StageHead title="Launch" text="Your first candidates, the colleagues who might come with you, and the first poll you can expect." />
              <div className="pd-launch">
                <div className="pd-panel">
                  <div className="pd-label">First Candidates</div>
                  <div className="pd-slate">
                    {(
                      [
                        ['followers', 'Followers only', 'Just the seats of colleagues who come with you, plus your own.'],
                        ['target', 'Target seats', 'Your best seats, as many as head office can afford.'],
                        ['max', 'Every seat', `Run everywhere you can, as money allows (${CANDIDATE_COST.toLocaleString('en-AU')} dollars a seat).`],
                      ] as const
                    ).map(([id, t, d]) => (
                      <button key={id} className={`pd-opt ${plan.slate === id ? 'on' : ''}`} onClick={() => up({ slate: id })}>
                        <b>{t}</b>
                        <span>{d}</span>
                      </button>
                    ))}
                  </div>
                  {plan.slate === 'target' && (
                    <label className="pd-field">
                      <span>
                        Target seats: <b>{plan.targetN}</b> <em className="muted">(start-up funds cover about {affordable})</em>
                      </span>
                      <input type="range" min={1} max={40} value={plan.targetN ?? 6} onChange={(e) => up({ targetN: +e.target.value })} />
                    </label>
                  )}
                  <div className="pd-label" style={{ marginTop: 12 }}>
                    Your Best Seats
                  </div>
                  <div className="pd-seatlist">
                    {best.slice(0, Math.max(8, Math.min(12, slateN || 8))).map(({ d, a }, i) => (
                      <span key={d.id} className={`pd-seat ${i < slateN ? 'pick' : ''}`}>
                        <b>{d.name}</b>
                        <em>{STATE_NAMES[d.state] ?? d.state}</em>
                        <i>{a >= 1.6 ? 'Strong' : a >= 1.1 ? 'Good' : 'Fair'}</i>
                      </span>
                    ))}
                  </div>
                </div>
                <div className="pd-panel">
                  <div className="pd-label">Who Might Follow</div>
                  {followers.length ? (
                    <div className="pd-follow">
                      {followers.slice(0, 8).map(({ p, chance }) => (
                        <div key={p.id} className="pd-fol">
                          <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={36} rounded={8} />
                          <span>
                            <b>{fullName(p)}</b>
                            <em>{p.office ?? (p.seatId ? `Member for ${SEATS.find((x) => x.id === p.seatId)?.name ?? ''}` : p.senate ? `Senator for ${STATE_NAMES[p.senate.state] ?? p.senate.state}` : 'Upper house')}</em>
                          </span>
                          <span className="pd-chance">
                            <i style={{ width: `${chance * 100}%` }} />
                          </span>
                          <b className="num">{Math.round(chance * 100)}%</b>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="pd-note">No colleague is close enough to you, or to this platform, to follow. You will go alone.</p>
                  )}
                </div>
              </div>
            </>
          )}
        </section>

        <aside className="pd-side">
          <div className="pd-preview" data-noloc style={{ ['--pc' as string]: plan.color }}>
            <div className="pd-logo" style={{ background: plan.color }}>
              {(plan.short || plan.name || 'New').slice(0, 14)}
            </div>
            <h2>{plan.name || 'Your New Party'}</h2>
            {plan.slogan && <p className="pd-slogan">“{plan.slogan}”</p>}
            <div className="pd-tags">
              <span>{dirName(dir)}</span>
              {plan.flagship.map((f) => (
                <span key={f}>★ {ISSUES.find((i) => i.id === f)?.name}</span>
              ))}
            </div>
          </div>
          <div className="pd-stat">
            <div className="pd-label">Expected Launch Poll</div>
            <div className="pd-big num" style={{ color: plan.color }}>
              {est.vote.toFixed(1)}%
            </div>
            <Breakdown
              rows={[
                ['Base', est.parts.base],
                ['Your profile', est.parts.profile],
                ['Colleagues following', est.parts.followers],
                ['Flagship issues', est.parts.issues],
                ['Room in the market', est.parts.room],
                ['Split from your old party', est.parts.split],
              ]}
            />
            <div className="pd-from">
              Takes from:{' '}
              {Object.entries(est.take)
                .filter(([, v]) => v >= 0.1)
                .sort((a, b) => b[1] - a[1])
                .map(([k, v]) => (
                  <span key={k}>
                    {seriesName(g, k, COAL_NAME[JUR.id])} −{v.toFixed(1)}
                  </span>
                ))}
            </div>
          </div>
          {JUR.mmp ? (
            <div className="pd-stat">
              <div className="pd-label">Threshold and Bloc</div>
              <div className="pd-thr">
                <i style={{ width: `${Math.min(100, (est.vote / 10) * 100)}%`, background: plan.color }} />
                <em style={{ left: '50%' }} title="5% threshold" />
              </div>
              <span className="pd-small">
                {est.vote >= 5 ? <>Over the <b>5%</b> threshold at launch: list seats if it holds.</> : <>Under the <b>5%</b> threshold at launch: you need {(5 - est.vote).toFixed(1)} more points, or an electorate.</>} · {mmpBloc === 'left' ? 'Left' : mmpBloc === 'right' ? 'Right' : 'Unaligned'}
              </span>
            </div>
          ) : (
            <div className="pd-stat">
            <div className="pd-label">Preferences</div>
            <div className="pd-tppbar sm">
              <i style={{ width: `${tpp}%`, background: partyColor(g, 'ALP') }} />
              <i style={{ width: `${100 - tpp}%`, background: partyColor(g, 'LIB') }} />
            </div>
            <span className="pd-small">{lean ? `Most likely to ${lean.who} (${Math.round(lean.pct)}%)` : 'Split evenly'} · first on card: {g.parties[order[0]]?.short ?? order[0]}</span>
          </div>
          )}
          <div className="pd-stat">
            <div className="pd-label">Followers</div>
            <span className="pd-small">
              About <b>{expFollowers.toFixed(1)}</b> colleague{Math.round(expFollowers) === 1 ? '' : 's'} expected to follow
            </span>
          </div>
        </aside>
      </div>

      <footer className="pd-foot">
        <button className="btn" onClick={idx ? () => setStep(STEPS[idx - 1]) : onClose}>
          {idx ? '← Back' : 'Cancel'}
        </button>
        <span className="pd-foot-msg">{!ready ? 'Name your party (and a short name) to launch.' : why ? why : 'Your old party will not forgive you. This cannot be undone.'}</span>
        {idx < STEPS.length - 1 ? (
          <button className="btn primary" onClick={() => setStep(STEPS[idx + 1])}>
            Next: {stepLabel(STEPS[idx + 1])} →
          </button>
        ) : (
          <button className="btn primary lg" disabled={!ready || !!why} onClick={launch} style={ready && !why ? { background: plan.color, borderColor: plan.color } : undefined}>
            Launch the {plan.short || 'Party'}
          </button>
        )}
      </footer>
    </div>
  );
}

function move(order: string[], i: number, d: number, set: (o: string[]) => void) {
  const o = [...order];
  [o[i], o[i + d]] = [o[i + d], o[i]];
  set(o);
}

function colourClash(a: string, b: string) {
  const h = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  try {
    const [p, q] = [h(a), h(b)];
    return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 60;
  } catch {
    return false;
  }
}

function StageHead({ title, text }: { title: string; text: string }) {
  return (
    <div className="pd-stagehead">
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}

function Slider({ label, left, right, v, onChange }: { label: string; left: string; right: string; v: number; onChange: (v: number) => void }) {
  return (
    <label className="pd-slider">
      <span className="pd-slider-top">
        <b>{label}</b> <em className="num">{v > 0 ? '+' : ''}{v}</em>
      </span>
      <input type="range" min={-10} max={10} value={v} onChange={(e) => onChange(+e.target.value)} />
      <span className="pd-slider-ends">
        <span>{left}</span>
        <span>{right}</span>
      </span>
    </label>
  );
}

function Breakdown({ rows }: { rows: [string, number][] }) {
  const max = Math.max(0.5, ...rows.map(([, v]) => Math.abs(v)));
  return (
    <div className="pd-bd">
      {rows.map(([k, v]) => (
        <div key={k} className="pd-bd-row">
          <span>{k}</span>
          <span className="pd-bd-bar">
            <i className={v >= 0 ? 'up' : 'down'} style={{ width: `${(Math.abs(v) / max) * 100}%` }} />
          </span>
          <b className="num">{v >= 0 ? '+' : '−'}{Math.abs(v).toFixed(1)}</b>
        </div>
      ))}
    </div>
  );
}

/** New Zealand: who the new party could govern with, read from where it stands and the bloc it picks. */
function NzPartners({ g, econ, social, bloc, vote, best }: { g: GameState; econ: number; social: number; bloc: 'left' | 'right' | 'none'; vote: number; best: string[] }) {
  const seats: Record<string, number> = {};
  for (const x of Object.values(g.seats)) seats[x.holder] = (seats[x.holder] ?? 0) + 1;
  const rows = Object.values(g.parties)
    .filter((p) => !p.defunct && p.id !== 'IND' && p.id !== 'OTH' && ((seats[p.id] ?? 0) > 0 || p.ownPoll))
    .map((p) => {
      const d = Math.hypot((p.econ ?? 0) - econ, (p.social ?? 0) - social);
      const side = p.mmpBloc ?? (p.id === 'ALP' || p.id === 'GRN' || p.id === 'TPM' ? 'left' : p.id === 'LIB' || p.id === 'ACTNZ' ? 'right' : 'none');
      const fit = d - (bloc !== 'none' && side === bloc ? 3 : 0) + (bloc !== 'none' && side !== 'none' && side !== bloc ? 4 : 0);
      return { p, d, fit, n: seats[p.id] ?? 0 };
    })
    .sort((a, b) => a.fit - b.fit);
  const word = (f: number) => (f < 4 ? ['Natural partner', 'good'] : f < 8 ? ['Could work with', 'mid'] : ['Unlikely partner', 'bad']);
  return (
    <div className="pd-launch" style={{ marginTop: 14 }}>
      <div className="pd-panel">
        <div className="pd-label">Who You Could Govern With</div>
        <div className="pd-partners">
          {rows.map(({ p, fit, n }) => {
            const [w, c] = word(fit);
            return (
              <div key={p.id} className="pd-partner">
                <i style={{ background: p.color }} />
                <b>{p.short}</b>
                <span className="muted tiny">{n} seat{n === 1 ? '' : 's'}</span>
                <em className={c}>{w}</em>
              </div>
            );
          })}
        </div>
        <p className="pd-note">Coalition talks follow the election: the parties closest to you, and on your side, are the ones you can deal with. A confidence and supply deal is always possible with a party that is merely unlikely.</p>
      </div>
      <div className="pd-panel">
        <div className="pd-label">Getting Into Parliament</div>
        <ul className="pd-facts">
          <li>Under MMP a party needs <b>5% of the party vote</b>, or to win <b>one electorate</b>, to share in the list seats.</li>
          <li>Your launch poll is <b>{vote.toFixed(1)}%</b>{vote >= 5 ? ': over the line, for now.' : `: ${(5 - vote).toFixed(1)} points short.`}</li>
          <li>Win an electorate and every point of party vote counts, even under 5%. Your best chances: {best.join(', ') || 'none yet'}.</li>
          <li>There are no preferences: a voter gives you their party vote or does not.</li>
        </ul>
      </div>
    </div>
  );
}

/** The political compass: every party in the game, the one you are leaving, and yours. Labels are placed so they never collide. */
function Compass({ g, econ, social, color, label, origin }: { g: GameState; econ: number; social: number; color: string; label: string; origin: string }): ReactNode {
  const S = 260;
  const X = (e: number) => S / 2 + (e / 10) * (S / 2 - 14);
  const Y = (s: number) => S / 2 - (s / 10) * (S / 2 - 14);
  const shown = Object.values(g.parties).filter(
    (p) => !p.defunct && p.id !== 'OTH' && p.id !== 'IND' && (['ALP', 'LIB', 'NAT', 'LNP', 'GRN', 'ONP', 'ACTNZ', 'TPM', 'TOPNZ'].includes(p.id) || p.custom || p.id === origin || (!JUR.mmp && ['TOP', 'SOC', 'LBT', 'CA', 'KAP'].includes(p.id))),
  );
  const nm = (id: string, short: string) => (short.length > 10 ? abbr(g, id) : short);
  // boxes already taken: the axes' captions and your own marker and its label
  const meX = X(econ);
  const meY = Y(social);
  const meLab = label.length > 14 ? label.slice(0, 13) + '…' : label;
  const taken: [number, number, number, number][] = [[meX - 11, meY - 11, meX + 11, meY + 11], [meX - meLab.length * 3.4, meY - 26, meX + meLab.length * 3.4, meY - 13]];
  const hit = (b: [number, number, number, number]) => b[0] < 2 || b[2] > S - 2 || b[1] < 2 || b[3] > S - 2 || taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
  for (const p of shown) taken.push([X(p.econ) - 6, Y(p.social) - 6, X(p.econ) + 6, Y(p.social) + 6]);
  const labels = shown.map((p) => {
    const t = nm(p.id, p.short);
    const w = t.length * 5.6 + 2;
    const cx = X(p.econ);
    const cy = Y(p.social);
    const tries: [number, number, 'start' | 'end' | 'middle'][] = [[cx + 9, cy + 4, 'start'], [cx - 9, cy + 4, 'end'], [cx, cy - 10, 'middle'], [cx, cy + 17, 'middle'], [cx + 9, cy - 8, 'start'], [cx - 9, cy - 8, 'end'], [cx + 9, cy + 15, 'start'], [cx - 9, cy + 15, 'end']];
    for (const [x, y, a] of tries) {
      const x0 = a === 'start' ? x : a === 'end' ? x - w : x - w / 2;
      const box: [number, number, number, number] = [x0, y - 9, x0 + w, y + 2];
      if (!hit(box)) {
        taken.push(box);
        return { p, t, x, y, a };
      }
    }
    return null;
  });
  return (
    <div className="pd-compass">
      <svg viewBox={`0 0 ${S} ${S}`} role="img" aria-label="Political compass">
        <rect x={0} y={0} width={S} height={S} rx={12} className="pd-cbg" />
        <line x1={S / 2} x2={S / 2} y1={8} y2={S - 8} className="pd-cax" />
        <line y1={S / 2} y2={S / 2} x1={8} x2={S - 8} className="pd-cax" />
        <text x={10} y={S / 2 - 6} className="pd-ct">Left</text>
        <text x={S - 10} y={S / 2 - 6} className="pd-ct" textAnchor="end">Right</text>
        <text x={S / 2 + 6} y={18} className="pd-ct">Conservative</text>
        <text x={S / 2 + 6} y={S - 10} className="pd-ct">Progressive</text>
        {shown.map((p) => (
          <circle key={p.id} cx={X(p.econ)} cy={Y(p.social)} r={p.id === origin ? 7 : 5} fill={p.color} stroke={p.id === origin ? '#111' : '#fff'} strokeWidth={p.id === origin ? 2 : 1.5} />
        ))}
        <circle cx={meX} cy={meY} r={10} fill={color} stroke="#111" strokeWidth={2.5} />
        {labels.map(
          (l) =>
            l && (
              <text key={l.p.id} x={l.x} y={l.y} className="pd-cl" textAnchor={l.a}>
                {l.t}
              </text>
            ),
        )}
        <text x={meX} y={meY - 15} className="pd-cme" textAnchor="middle" data-noloc>
          {meLab}
        </text>
      </svg>
      <span className="pd-note">Ringed: {g.parties[origin]?.short ?? 'the party'}, the party you are leaving.</span>
    </div>
  );
}
