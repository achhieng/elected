// The caucus room: every member in their seat, the agenda item by item, and the count on each vote.
// Also the leader's count of the numbers when a plot is running.
import { useEffect, useState } from 'react';
import { autoPrefs } from './sfx';
import { useStore } from '../store';
import { OpenCue } from './AutoRing';
import { Modal, PersonLink, partyColor } from './common';
import { Avatar } from './Avatar';
import { fullName } from '../engine/people';
import { fmtDate } from '../engine/setup';
import { withRng } from '../engine/helpers';
import { SEAT_BY_ID } from '../engine/model';
import { JUR } from '../engine/jur';
import { ISSUES } from '../data/parties';
import { SPEECHES, autoCaucus, motionIssues, closeCaucus, forecast, itemSupport, leaderSpeech, nextItem, policyMotionText, putQuestion, raiseItem, reactToReport, setStance, speakOn, type Caucus, type CaucusItem, type MyItem } from '../engine/caucus';
import { LEAN_LABEL, MOVES, countNumbers, numbersMove, type Lean } from '../engine/numbers';
import { callOwnSpill } from '../engine/leadership';
import { PLOT_STAGES, plotStatus, leadershipStability } from '../engine/destab';
import type { GameState, Person } from '../engine/types';

const FAC_COLOURS = ['#7a5cc2', '#d07a2c', '#2f8f83', '#b3456a', '#4b72c4', '#8a8f2a'];
const OTHER = '#8f969e';
/** The members of the upper house, as this parliament calls them. */
export function upperMember(plural = false) {
  if (JUR.unicameral) return plural ? 'members' : 'Member';
  return JUR.id === 'federal' || JUR.presidential ? (plural ? 'senators' : 'Senator') : plural ? 'MLCs' : 'MLC';
}
interface Bloc { id: string; name: string; colour: string; ids: string[] }
/** The room's faction blocs, left to right by where each faction sits, plus the unaligned. */
function blocsOf(g: GameState, c: Caucus, exclude: Set<string>): Bloc[] {
  const party = g.parties[c.party];
  const facs = [...(party?.factions ?? [])];
  const lnp = c.party === 'LIB' ? g.parties.LNP?.factions ?? [] : [];
  const all = [...facs, ...lnp.filter((f) => !facs.some((x) => x.id === f.id))].sort((a, b) => a.econ + a.social * 0.5 - (b.econ + b.social * 0.5));
  const blocs: Bloc[] = all.map((f, i) => ({ id: f.id, name: f.name, colour: f.color ?? FAC_COLOURS[i % FAC_COLOURS.length], ids: [] }));
  const other: Bloc = { id: '_', name: 'Unaligned', colour: OTHER, ids: [] };
  const rank = (p: Person) => (p.portfolio ? 0 : p.senate ? 2 : 1);
  const people = c.room.filter((id) => !exclude.has(id)).map((id) => g.people[id]).filter((p): p is Person => !!p);
  for (const p of people.sort((a, b) => rank(a) - rank(b) || a.last.localeCompare(b.last))) {
    const b = blocs.find((x) => x.id === p.faction && p.faction !== 'unaligned') ?? other;
    b.ids.push(p.id);
  }
  const named = blocs.filter((b) => b.ids.length);
  // the unaligned sit in the middle of the room
  if (other.ids.length) named.splice(Math.floor(named.length / 2), 0, other);
  return named;
}
type View = 'faction' | 'lean';
/** Diverging: red (no) through a pale neutral to green (yes). */
function leanColour(p: number) {
  return p >= 0.5 ? `color-mix(in srgb, #2e8b57 ${Math.round((p - 0.5) * 200)}%, #d9d3c7)` : `color-mix(in srgb, #c0392b ${Math.round((0.5 - p) * 200)}%, #d9d3c7)`;
}

/**
 * The room: the leader at the top table facing the members, flanked by the senior frontbench, and
 * the members in rows and columns, each faction seated together in its own bloc. Seats show the
 * faction, then how each member is leaning, then how they voted.
 */
function Room({ g, c, item }: { g: GameState; c: Caucus; item?: CaucusItem }) {
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [view, setView] = useState<View>('lean');
  const leader = g.people[g.leaders[c.party]];
  const res = item?.result;
  const voting = !!item && (item.kind === 'bill' || item.kind === 'motion');
  // the top table: the leader in the middle, the most senior frontbenchers either side
  const senior = c.room
    .map((id) => g.people[id])
    .filter((p): p is Person => !!p && p.id !== leader?.id && !!p.portfolio && !p.isPlayer)
    .sort((a, b) => Number(/Deputy/.test(b.office ?? '')) - Number(/Deputy/.test(a.office ?? '')) || Number(/Treasur/.test(b.office ?? '')) - Number(/Treasur/.test(a.office ?? '')) || b.quality - a.quality)
    .slice(0, 4);
  const table = [senior[2], senior[0], leader, senior[1], senior[3]].filter((p): p is Person => !!p);
  const blocs = blocsOf(g, c, new Set(table.map((p) => p.id)));
  const prob = (p: Person) => (voting && !res && !p.isPlayer ? itemSupport(g, c, item!, p) : undefined);
  const voteOf = (id: string) => (res ? (res.yes.includes(id) ? 'y' : res.no.includes(id) ? 'n' : 'x') : undefined);
  const seatStyle = (p: Person, colour: string) => {
    const v = voteOf(p.id);
    const pr = view === 'lean' ? prob(p) : undefined;
    const bg = v === 'y' ? '#2e8b57' : v === 'n' ? '#c0392b' : v === 'x' ? '#cfcfcf' : pr !== undefined ? leanColour(pr) : colour;
    return { background: bg, ['--fc' as string]: colour } as React.CSSProperties;
  };
  const focus = g.people[pinned ?? hover ?? ''];
  const focusBloc = focus ? blocs.find((b) => b.ids.includes(focus.id)) : undefined;
  let order = 0;
  const tally = res ? { y: res.yes.length, n: res.no.length } : undefined;
  return (
    <div className="ccr">
      <div className="ccr-bar">
        <div className="seg">
          <button className={`btn sm ${view === 'faction' || !voting ? 'primary' : ''}`} onClick={() => setView('faction')}>Factions</button>
          <button className={`btn sm ${view === 'lean' && voting ? 'primary' : ''}`} disabled={!voting} title={voting ? undefined : 'Shown when there is a vote before the room'} onClick={() => setView('lean')}>{res ? 'The Vote' : 'Who Is Leaning Where'}</button>
        </div>
        {tally && <span className="ccr-tally"><b className="pos-t">{tally.y} yes</b> · <b className="neg-t">{tally.n} no</b></span>}
      </div>
      <div className="ccr-front">
        <div className="ccr-table">
          {table.map((p) => {
            const isL = p.id === leader?.id;
            const v = voteOf(p.id);
            return (
              <button key={p.id} className={`ccr-top ${isL ? 'lead' : ''} ${v ? `v-${v}` : ''}`} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)} onClick={() => setPinned(pinned === p.id ? null : p.id)}>
                <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={isL ? 52 : 36} rounded="circle" />
                <span className="ccr-top-n">{isL ? (p.isPlayer ? 'You' : p.last) : p.last}</span>
                <span className="ccr-top-r">{isL ? 'Leader' : (p.office ?? p.portfolio ?? '').replace(/^Shadow Minister for |^Minister for /, '')}</span>
              </button>
            );
          })}
        </div>
        <div className="ccr-desk" />
      </div>
      <div className="ccr-floor">
        {blocs.map((b) => {
          const cols = Math.max(3, Math.min(9, Math.ceil(Math.sqrt(b.ids.length * 1.1))));
          const yes = res ? b.ids.filter((id) => res.yes.includes(id)).length : undefined;
          return (
            <div key={b.id} className={`ccr-bloc ${focusBloc?.id === b.id ? 'on' : ''}`} style={{ flexGrow: cols, ['--fc' as string]: b.colour }}>
              <div className="ccr-bloc-h">
                <i />
                <b>{b.name}</b>
                <span>{yes !== undefined ? `${yes}–${b.ids.length - yes}` : b.ids.length}</span>
              </div>
              <div className="ccr-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(14px, 26px))` }}>
                {b.ids.map((id) => {
                  const p = g.people[id];
                  const v = voteOf(id);
                  const n = order++;
                  return (
                    <button
                      key={id}
                      className={`ccr-seat ${p.isPlayer ? 'me' : ''} ${p.senate ? 'up' : ''} ${p.portfolio ? 'front' : ''} ${v ? 'voted' : ''} ${(pinned ?? hover) === id ? 'focus' : ''}`}
                      style={{ ...seatStyle(p, b.colour), animationDelay: v ? `${n * 12}ms` : undefined }}
                      onMouseEnter={() => setHover(id)}
                      onMouseLeave={() => setHover(null)}
                      onClick={() => setPinned(pinned === id ? null : id)}
                      aria-label={fullName(p)}
                    >
                      {p.isPlayer && <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={22} rounded="circle" />}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="ccr-info">
        {focus ? (
          <>
            <Avatar spec={focus.avatar} party={partyColor(g, focus.party)} size={36} rounded="circle" />
            <div className="grow">
              <PersonLink id={focus.id} />{focus.isPlayer ? ' (you)' : ''}
              <div className="tiny muted">
                {focus.id === leader?.id ? 'Leader · ' : focus.office ? `${focus.office} · ` : focus.portfolio ? `${focus.portfolio} · ` : focus.senate ? `${upperMember()} · ` : 'Backbench · '}
                {focus.seatId ? `${SEAT_BY_ID[focus.seatId]?.name ?? ''} · ` : ''}
                {focusBloc?.name ?? 'Unaligned'}
              </div>
            </div>
            <div className="ccr-info-v">
              {voteOf(focus.id) ? (
                <b className={voteOf(focus.id) === 'y' ? 'pos-t' : 'neg-t'}>Voted {voteOf(focus.id) === 'y' ? 'yes' : 'no'}</b>
              ) : prob(focus) !== undefined ? (
                <span className="small">{Math.round(prob(focus)! * 100)}% likely yes</span>
              ) : (
                <span className="small muted">Warmth to you {focus.isPlayer ? '—' : `${focus.warmth > 0 ? '+' : ''}${Math.round(focus.warmth)}`}</span>
              )}
            </div>
          </>
        ) : (
          <span className="tiny muted">Hover over a seat to see who sits there; click to keep them in view. Seats with a highlight are the frontbench{c.room.some((id) => g.people[id]?.senate) ? `; a white dot marks ${upperMember(true)}` : ''}. {voting && !res ? 'Seats are shaded by how each member is leaning: green for yes, red for no, pale if undecided.' : ''}</span>
        )}
      </div>
    </div>
  );
}

function Tally({ it }: { it: CaucusItem }) {
  const r = it.result!;
  const n = r.yes.length + r.no.length || 1;
  return (
    <div className="cc-tally">
      <div className="cc-tbar">
        <i className="y" style={{ width: `${(r.yes.length / n) * 100}%` }}>{r.yes.length}</i>
        <i className="n" style={{ width: `${(r.no.length / n) * 100}%` }}>{r.no.length}</i>
      </div>
      <b className={`cc-res ${r.passed ? 'ok' : 'no'}`}>{r.passed ? 'Carried' : 'Lost'}</b>
    </div>
  );
}

function ItemPanel({ g, c, it }: { g: GameState; c: Caucus; it: CaucusItem }) {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const me = g.people[g.player.personId];
  const iLead = g.leaders[c.party] === me.id;
  const [issue, setIssue] = useState('housing');
  const [dir, setDir] = useState(1);
  const run = (fn: (d: GameState) => string) => {
    const out = act((d) => fn(d)) as string;
    if (out) toast(out);
  };
  const mover = g.people[it.movedBy ?? ''];
  const spFor = g.people[it.speakers?.for ?? ''];
  const spAg = g.people[it.speakers?.against ?? ''];
  if (it.kind === 'report') {
    const leader = g.people[g.leaders[c.party]];
    return (
      <div className="cc-item">
        <div className="cc-item-k">The Leader's Report</div>
        <p className="small">{it.text}</p>
        {iLead && !it.done && (
          <div className="cc-speech">
            {SPEECHES.map((x) => (
              <button key={x.id} className="cc-sp" onClick={() => run((d) => withRng(d, (rng) => leaderSpeech(d, rng, x.id)))}>
                <b>{x.label}</b>
                <span>{x.desc}</span>
              </button>
            ))}
          </div>
        )}
        {!iLead && leader && (
          <div className="cc-quote">
            <Avatar spec={leader.avatar} party={partyColor(g, leader.party)} size={36} rounded="circle" />
            <span className="small">{(g.plots?.[c.party]?.stage ?? 0) >= 2 ? '“I know what is being said in the corridors, and I know who is saying it. The only people who benefit from this are our opponents. Get behind the team, or get out of the way.”' : (g.plots?.[c.party]?.stage ?? 0) === 1 ? '“Whoever is talking to the press gallery: stop. What is said in this room stays in this room. We win together or not at all.”' : '“The polls go up and down. What matters is that this room stays united behind the plan, and keeps the focus on the people we represent.”'}</span>
          </div>
        )}
        {!iLead && !it.done && (
          <>
            <div className="row" style={{ gap: 6, marginTop: 8 }}>
              <button className="btn sm primary" onClick={() => run((d) => reactToReport(d, 'applaud'))}>Lead the Applause</button>
              <button className="btn sm" onClick={() => run((d) => reactToReport(d, 'silent'))}>Sit On Your Hands</button>
            </div>
          </>
        )}
        {it.outcome && <div className="cc-out">{it.outcome}</div>}
      </div>
    );
  }
  if (it.kind === 'mine') {
    const opts: { id: MyItem; label: string; desc: string }[] = [
      { id: 'policy', label: 'Move a Policy Motion', desc: 'Put a policy to the room. Carry it and it binds the party.' },
      { id: 'local', label: 'Raise a Local Issue', desc: 'Something from your electorate: goodwill at home, and maybe a minister’s promise.' },
      ...(!iLead
        ? [
            { id: 'concerns' as MyItem, label: 'Voice Concerns About the Leadership', desc: 'Your faction notices. So does the leader, and the press might.' },
            { id: 'backLeader' as MyItem, label: 'Back the Leader', desc: 'Tell the room to stop talking about itself. Cools the plotting.' },
          ]
        : []),
      { id: 'unity', label: iLead ? 'Close With a Unity Speech' : 'Call for Unity', desc: iLead ? 'End on one team and one plan: lifts the room and cools the plotting.' : 'Ask colleagues to keep today in this room. The leader notices.' },
      { id: 'pass', label: 'Nothing to Raise', desc: 'Let the meeting close.' },
    ];
    return (
      <div className="cc-item">
        <div className="cc-item-k">General Business</div>
        <p className="small">{it.text}</p>
        {!it.done && (
          <>
            <div className="cc-speech">
              {opts.map((o) => (
                <button key={o.id} className="cc-sp" onClick={() => run((d) => withRng(d, (rng) => raiseItem(d, rng, o.id, issue, dir)))}>
                  <b>{o.label}</b>
                  <span>{o.desc}</span>
                </button>
              ))}
            </div>
            <div className="cc-motion-pick">
              <span className="tiny muted">Policy motion:</span>
              <select className="input" value={issue} onChange={(e) => setIssue(e.target.value)}>
                {ISSUES.filter((x) => motionIssues().includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
              <button className={`btn sm ${dir > 0 ? 'primary' : ''}`} onClick={() => setDir(1)}>Progressive</button>
              <button className={`btn sm ${dir < 0 ? 'primary' : ''}`} onClick={() => setDir(-1)}>Conservative</button>
              <div className="tiny cc-preview">“{policyMotionText(issue, dir)}”</div>
            </div>
          </>
        )}
        {it.outcome && <div className="cc-out">{it.outcome}</div>}
      </div>
    );
  }
  const fc = forecast(g, c, it);
  const b = it.billId ? g.bills.find((x) => x.id === it.billId) : undefined;
  return (
    <div className="cc-item">
      <div className="cc-item-k">{it.kind === 'bill' ? 'Legislation for Approval' : it.title}</div>
      <b className="cc-title">{it.kind === 'bill' ? it.title : `“${it.text}”`}</b>
      {it.kind === 'bill' && <p className="small" style={{ margin: '4px 0' }}>{it.text}{b?.cost ? ` Cost: $${(b.cost / 1000).toFixed(1)}bn.` : ''}</p>}
      <div className="cc-who small">
        {mover && <span>Moved by <PersonLink id={mover.id} />{mover.isPlayer ? ' (you)' : ''}</span>}
        <span className={`cc-stance ${it.leaderStance ?? 'neutral'}`}>Leadership {it.leaderStance === 'for' ? 'supports' : it.leaderStance === 'against' ? 'opposes' : 'is neutral'}</span>
      </div>
      {!it.result && (
        <div className="cc-debate small">
          {spFor && !spFor.isPlayer && <div><span className="cc-dot y" /><PersonLink id={spFor.id} /> spoke in favour.</div>}
          {spAg && !spAg.isPlayer && spAg.id !== spFor?.id && <div><span className="cc-dot n" /><PersonLink id={spAg.id} /> spoke against.</div>}
          <div className="muted">The whips’ count: about <b>{fc.yes}</b> of {fc.of} in favour{fc.yes * 2 > fc.of ? '' : ', short of a majority'}.</div>
        </div>
      )}
      {!it.result && iLead && it.kind === 'motion' && (
        <div className="row wrap" style={{ gap: 4, marginTop: 6 }}>
          <span className="tiny muted">Your position as leader:</span>
          {(['for', 'neutral', 'against'] as const).map((st) => (
            <button key={st} className={`btn sm ${it.leaderStance === st ? 'primary' : ''}`} onClick={() => act((d) => setStance(d, st))}>{st === 'for' ? 'Support' : st === 'against' ? 'Oppose' : 'Free Vote'}</button>
          ))}
        </div>
      )}
      {!it.result && (
        <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
          <button className="btn sm" disabled={!!it.spoke} onClick={() => run((d) => speakOn(d, 'for'))}>{it.spoke === 'for' ? 'Spoke For' : 'Speak For'}</button>
          <button className="btn sm" disabled={!!it.spoke} onClick={() => run((d) => speakOn(d, 'against'))}>{it.spoke === 'against' ? 'Spoke Against' : 'Speak Against'}</button>
          <span className="grow" />
          <button className="btn sm primary" onClick={() => run((d) => withRng(d, (rng) => putQuestion(d, rng, 'yes')))}>Vote Yes</button>
          <button className="btn sm danger" onClick={() => run((d) => withRng(d, (rng) => putQuestion(d, rng, 'no')))}>Vote No</button>
        </div>
      )}
      {it.result && (
        <>
          <Tally it={it} />
          <div className="cc-out">{it.outcome}</div>
        </>
      )}
    </div>
  );
}

/** With caucus pop-outs off, the meeting settles itself in the background the moment it is called. */
function AutoCaucus({ id }: { id: string }) {
  const act = useStore((s) => s.act);
  useEffect(() => {
    act((g) => withRng(g, (rng) => autoCaucus(g, rng)));
  }, [id, act]);
  return null;
}

export function CaucusView() {
  const g = useStore((s) => s.game);
  const act = useStore((s) => s.act);
  if (!g?.caucus || g.partyRoom || g.debate || g.divisions || g.quarterly || g.annualReport) return null;
  if (autoPrefs().caucus) return <AutoCaucus id={g.caucus.id} />;
  const c = g.caucus;
  const it = c.items[c.step];
  const color = partyColor(g, c.party);
  const pt = g.parties[c.party];
  return (
    <div className="scrim popup-scrim">
      <div className="cc" role="dialog" aria-modal="true" aria-labelledby="cc-title">
        <OpenCue kind="gavel" />
        <header className="cf-band" style={{ background: `linear-gradient(135deg, ${color}, #17201c)` }}>
          <span className="dv-eyebrow">{c.kind === 'quarterly' ? 'Quarterly meeting' : 'Special meeting: legislation'} · {fmtDate(c.date)}</span>
          <h2 id="cc-title">{pt?.name ?? c.party} {c.name}</h2>
          <span className="dv-sub">{c.room.length} members{c.room.some((id) => g.people[id]?.senate) ? `, ${c.room.filter((id) => g.people[id]?.senate).length} of them ${upperMember(true)}` : ''}</span>
        </header>
        <div className="cc-body">
          <div className="cc-left">
            <Room key={it?.id ?? 'end'} g={g} c={c} item={it} />
          </div>
          <div className="cc-right">
            <ol className="cc-agenda">
              {c.items.map((x, i) => (
                <li key={x.id} className={i === c.step ? 'on' : x.done ? 'done' : ''}>
                  <span>{x.done ? '✓' : i + 1}</span>
                  {x.kind === 'report' ? "Leader's report" : x.kind === 'mine' ? 'General business' : x.kind === 'bill' ? x.title : x.title}
                  {x.result && <small className={x.result.passed ? 'pos-t' : 'neg-t'}> {x.result.yes.length}–{x.result.no.length}</small>}
                </li>
              ))}
            </ol>
            {it && !c.done ? (
              <ItemPanel g={g} c={c} it={it} />
            ) : (
              <div className="cc-item">
                <div className="cc-item-k">The meeting closes</div>
                <ul className="small">{c.summary.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
            )}
            <div className="row" style={{ justifyContent: 'flex-end', gap: 6, marginTop: 10 }}>
              {it && !c.done && (
                <button className="btn" title="Leave the rest of the agenda to the room: every remaining vote is taken without you" onClick={() => act((d) => withRng(d, (rng) => closeCaucus(d, rng)))}>
                  Leave Early
                </button>
              )}
              {it && !c.done && (
                <button className="btn primary" disabled={!it.done} title={!it.done ? 'Deal with this item first' : undefined} onClick={() => act((d) => nextItem(d))}>
                  {c.step === c.items.length - 1 ? 'Close the Meeting' : 'Next Item'}
                </button>
              )}
              {(!it || c.done) && (
                <button className="btn primary" onClick={() => act((d) => withRng(d, (rng) => closeCaucus(d, rng)))}>Back to Work</button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- counting the numbers
const LEAN_ORDER: Lean[] = ['plotting', 'wavering', 'soft', 'loyal', 'solid'];
export function NumbersModal({ onClose }: { onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const me = g.people[g.player.personId];
  const key = me.party === 'LNP' ? 'LIB' : me.party;
  const n = countNumbers(g, key);
  const st = plotStatus(g, key);
  const stab = leadershipStability(g, key);
  const plot = g.plots?.[key];
  const [open, setOpen] = useState<Lean | null>('soft');
  if (!n.challenger || !n.leader) return <Modal title="Count the Numbers" onClose={onClose}><p className="small">There is nobody counting numbers against you.</p></Modal>;
  const safe = n.forL >= n.need;
  return (
    <Modal title="Count the Numbers" onClose={onClose} size="wide">
      <div className="nm-top">
        <div className="nm-score">
          <div className="tiny muted">If a spill were held today</div>
          <div className="nm-vs">
            <span><Avatar spec={me.avatar} party={partyColor(g, me.party)} size={34} rounded="circle" /> <b className="num">{n.forL}</b> you</span>
            <span className="muted">vs</span>
            <span><b className="num">{n.forC}</b> {fullName(n.challenger)} <Avatar spec={n.challenger.avatar} party={partyColor(g, n.challenger.party)} size={34} rounded="circle" /></span>
          </div>
          <div className="nm-bar"><i style={{ width: `${(n.forL / n.total) * 100}%` }} /><em style={{ left: `${(n.need / n.total) * 100}%` }} /></div>
          <div className={`tiny ${safe ? 'pos-t' : 'neg-t'}`}>{n.need} needed. {safe ? (n.forL - n.need < 4 ? 'You would hold on, just.' : 'You have the numbers.') : 'You would lose.'}</div>
        </div>
        <div className="nm-plot">
          <div className="row between"><b className="small">The plot</b><span className={`chip ${st.stage >= 3 ? 'neg' : st.stage === 0 ? 'pos' : ''}`}>{PLOT_STAGES[st.stage]}</span></div>
          <div className="tiny">Stability {stab}/100 · heat {st.heat}{st.reasons[0] ? ` · after ${st.reasons[0]}` : ''}</div>
          <div className="tiny muted">A plot that cannot count a third of the room stalls before it can challenge. Each colleague you bring back cools it.</div>
          <div className="row" style={{ gap: 6, marginTop: 6 }}>
            <button className="btn sm danger" disabled={st.stage === 0} title={st.stage === 0 ? 'There is no plot to flush out' : 'Declare your own leadership vacant: win and the plotters are silenced; lose and it is over'} onClick={() => { const out = act((d) => withRng(d, (rng) => callOwnSpill(d, rng, key))) as string; toast(out); onClose(); }}>
              Call a Spill On Your Terms
            </button>
          </div>
        </div>
      </div>
      <div className="nm-groups">
        {LEAN_ORDER.map((ln) => {
          const rows = n.rows.filter((r) => r.lean === ln);
          if (!rows.length) return null;
          return (
            <div key={ln} className={`nm-group ${ln}`}>
              <button className="nm-gh" onClick={() => setOpen(open === ln ? null : ln)}>
                <span className={`nm-sw ${ln}`} />
                <b>{LEAN_LABEL[ln]}</b>
                <span className="tiny muted">{rows.length}</span>
                <span className="grow" />
                <span className="tiny">{open === ln ? 'Hide' : 'Show'}</span>
              </button>
              {open === ln && (
                <div className="nm-rows">
                  {rows.map((r) => {
                    const p = g.people[r.id];
                    return (
                      <div key={r.id} className="nm-row">
                        <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={28} rounded="circle" />
                        <div className="grow">
                          <PersonLink id={p.id} />
                          <div className="tiny muted">
                            {p.portfolio ?? (p.senate ? upperMember() : 'Backbench')} · {g.parties[key]?.factions.find((f) => f.id === p.faction)?.name ?? 'Unaligned'} · {Math.round(r.prob * 100)}% against you
                            {(r.inPlot && (plot?.exposed || st.stage >= 3)) ? ' · in the plot' : ''}{r.cowed ? ' · brought into line' : ''}{r.squared ? ' · squared away' : ''}
                          </div>
                        </div>
                        <div className="nm-moves">
                          {MOVES.map((m) => (
                            <button key={m.id} className="btn sm" title={`${m.hint} (${[m.pc ? `${m.pc} PC` : '', `${m.hours}h`, `${m.energy} energy`].filter(Boolean).join(', ')})`} disabled={(m.id === 'call' && r.calledRecently) || g.player.pc < m.pc || (m.id === 'promote' && !!p.portfolio)} onClick={() => toast(act((d) => withRng(d, (rng) => numbersMove(d, rng, key, p.id, m.id))) as string)}>
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="tiny muted" style={{ marginTop: 8 }}>You have {g.player.pc} political capital, {Math.round(g.player.hours)} hours and {Math.round(g.player.energy)} energy this week.</div>
    </Modal>
  );
}
