// Forming a government in a hung parliament, and the first sitting of the new Parliament.
import { useState } from 'react';
import { fmtDate } from '../engine/setup';
import { useStore } from '../store';
import { JUR } from '../engine/jur';
import { mmpBlocs } from '../engine/mmp';
import { isCoalition } from '../data/parties';
import { lastFederal } from '../engine/model';
import { fullName } from '../engine/people';
import { isLeader } from '../engine/helpers';
import { concludeNegotiation } from '../engine/election';
import { sittingDue, confidenceByParty, catalogue, declarePosition, leftName, makeOffer, playerSide, playerUnit, projection, rateOffer, unitVerdict, type FormationUnit, type Kind, type Side } from '../engine/formation';
import { PartyDot, PersonLink, partyColor } from './common';
import { Avatar } from './Avatar';
import type { GameState } from '../engine/types';

const sideLabel = (g: GameState, side: Side | 'none') => (side === 'none' ? 'Neither side' : side === 'left' ? (JUR.mmp ? 'The Left' : g.parties.ALP.short) : JUR.mmp ? 'The Right' : g.parties.LIB?.short === 'LNP' ? 'The LNP' : 'The Coalition');
const sideParties = (side: Side) => {
  if (JUR.mmp) {
    const B = mmpBlocs();
    return side === 'left' ? B.left : B.right;
  }
  return side === 'left' ? ['ALP'] : ['LIB', 'LNP', 'NAT', 'CLP'];
};
const kindName = (k: Kind) => (k === 'coalition' ? 'In coalition' : k === 'cs' ? 'Confidence & supply' : 'Crossbench');

/** The House at a glance: each side, the parties in the middle, and the line for a majority. */
function SeatMeter({ g }: { g: GameState }) {
  const f = g.formation!;
  const seats = lastFederal(g)!.partySeats;
  const t = projection(g);
  const seg: { key: string; n: number; color: string; dim?: boolean; label: string }[] = [];
  for (const p of sideParties('left')) if (seats[p]) seg.push({ key: p, n: seats[p], color: partyColor(g, p), label: g.parties[p]?.short ?? p });
  const v = f.units.map((u) => ({ u, v: unitVerdict(g, u) }));
  for (const { u } of v.filter((x) => x.v.side === 'left')) seg.push({ key: u.id, n: u.seats, color: partyColor(g, u.party), dim: true, label: u.label });
  for (const { u } of v.filter((x) => x.v.side === 'none')) seg.push({ key: u.id, n: u.seats, color: '#b9b9b9', label: u.label });
  for (const { u } of v.filter((x) => x.v.side === 'right')) seg.push({ key: u.id, n: u.seats, color: partyColor(g, u.party), dim: true, label: u.label });
  for (const p of [...sideParties('right')].reverse()) if (seats[p]) seg.push({ key: p, n: seats[p], color: partyColor(g, p), label: g.parties[p]?.short ?? p });
  const pct = (n: number) => `${(n / f.house) * 100}%`;
  return (
    <div className="fm-meter">
      <div className="fm-meter-tot">
        <span><b style={{ color: partyColor(g, sideParties('left')[0]) }}>{t.left}</b> {sideLabel(g, 'left')}</span>
        <span className="tiny muted">{f.majority} for a majority of {f.house}</span>
        <span>{sideLabel(g, 'right')} <b style={{ color: partyColor(g, sideParties('right')[0]) }}>{t.right}</b></span>
      </div>
      <div className="fm-bar">
        {seg.map((x) => (
          <i key={x.key} title={`${x.label}: ${x.n}`} style={{ width: pct(x.n), background: x.color, opacity: x.dim ? 0.55 : 1 }} />
        ))}
        <em style={{ left: pct(f.majority - 0.5) }} />
        <em style={{ left: pct(f.house - f.majority + 0.5) }} />
      </div>
      <div className="tiny muted">Solid: each side’s own seats. Faded: those leaning their way if the talks ended now. Grey: undecided.</div>
    </div>
  );
}

function ItemPicker({ items, kind, picked, setPicked, owned, costs }: { items: ReturnType<typeof catalogue>; kind: Kind; picked: string[]; setPicked: (x: string[]) => void; owned: string[]; costs: boolean }) {
  return (
    <div className="fm-items">
      {items
        .filter((x) => kind === 'coalition' || x.only !== 'coalition')
        .map((x) => {
          const on = picked.includes(x.id);
          return (
            <button key={x.id} className={`fm-item ${on ? 'on' : ''} ${x.only ? 'cab' : x.id.startsWith('pol:') ? 'pol' : 'pos'}`} onClick={() => setPicked(on ? picked.filter((y) => y !== x.id) : [...picked, x.id])}>
              <span>{x.name}</span>
              {costs && <small>{owned.includes(x.id) ? 'tabled' : `${x.pc} PC`}</small>}
            </button>
          );
        })}
    </div>
  );
}

function UnitCard({ g, u, mySide }: { g: GameState; u: FormationUnit; mySide?: Side }) {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const f = g.formation!;
  const v = unitVerdict(g, u);
  const mine = mySide ? f.offers[u.id]?.[mySide] : undefined;
  const theirs = mySide ? f.offers[u.id]?.[mySide === 'left' ? 'right' : 'left'] : undefined;
  const [kind, setKind] = useState<Kind>(mine?.kind ?? (JUR.mmp && u.seats >= 3 ? 'coalition' : 'cs'));
  const [picked, setPicked] = useState<string[]>(mine?.items ?? []);
  const [open, setOpen] = useState(false);
  const items = catalogue();
  const name = (id: string) => items.find((x) => x.id === id)?.name ?? id;
  const newCost = picked.filter((id) => !(mine?.items ?? []).includes(id)).reduce((a, id) => a + (items.find((x) => x.id === id)?.pc ?? 0) + (isLeader(g) ? 0 : 1), 0);
  const leanPct = ((u.lean + 1) / 2) * 100;
  const score = mySide ? rateOffer(g, u, mySide).score : 0;
  const people = u.members.map((id) => g.people[id]).filter(Boolean);
  return (
    <div className="fm-unit" style={{ ['--pc' as string]: partyColor(g, u.party) }}>
      <div className="fm-unit-head">
        <div className="fm-seats">{u.seats}</div>
        <div className="grow">
          <b>{u.party === 'IND' ? <PersonLink id={u.id} /> : u.label}</b>
          <div className="tiny muted">{u.party === 'IND' ? 'Independent' : `${u.seats} member${u.seats === 1 ? '' : 's'}, negotiating as one`}{playerUnit(g) === u.id ? ' · you' : ''}</div>
        </div>
      </div>
      <span className={`fm-verdict ${v.side}`}>{v.side === 'none' ? 'Undecided if the talks ended now' : `If the talks ended now: ${sideLabel(g, v.side).replace(/^The /, 'the ')}, ${kindName(v.kind).toLowerCase()}`}</span>
      <div className="fm-lean" title="Where they sit between the two sides">
        <span className="tiny">{JUR.mmp ? 'Left' : g.parties.ALP.short}</span>
        <div><i style={{ left: `calc(${100 - leanPct}% - 5px)` }} /></div>
        <span className="tiny">{JUR.mmp ? 'Right' : 'Coalition'}</span>
      </div>
      <div className="fm-wants">
        <span className="tiny muted">Wants</span>
        {u.wants.map((w) => <span key={w} className="chip">{w}</span>)}
      </div>
      {people.length > 1 && <div className="tiny muted fm-members">{people.map((p) => fullName(p)).join(', ')}</div>}
      {mySide && (
        <div className="fm-offers">
          <div>
            <div className="tiny muted">Their offer from {sideLabel(g, mySide === 'left' ? 'right' : 'left').toLowerCase()}</div>
            {theirs?.items.length ? <ul>{theirs.items.map((id) => <li key={id}>{name(id)}</li>)}</ul> : <div className="small muted">Nothing tabled.</div>}
            {theirs && <span className="tiny">{kindName(theirs.kind)}</span>}
          </div>
          <div>
            <div className="tiny muted">Your offer</div>
            {mine?.items.length ? <ul>{mine.items.map((id) => <li key={id}>{name(id)}</li>)}</ul> : <div className="small muted">Nothing tabled yet.</div>}
            <div className="fm-warm"><i style={{ width: `${Math.max(4, Math.min(100, 50 + score * 9))}%` }} /></div>
          </div>
        </div>
      )}
      {mySide && (
        <>
          <button className="btn sm" onClick={() => setOpen(!open)}>{open ? 'Close' : mine ? 'Change Offer' : 'Make an Offer'}</button>
          {open && (
            <div className="fm-build">
              <div className="seg">
                {(['coalition', 'cs'] as Kind[]).map((k) => (
                  <button key={k} className={`btn sm ${kind === k ? 'primary' : ''}`} onClick={() => { setKind(k); if (k === 'cs') setPicked(picked.filter((id) => items.find((x) => x.id === id)?.only !== 'coalition')); }}>
                    {k === 'coalition' ? 'Coalition government' : 'Confidence & Supply'}
                  </button>
                ))}
              </div>
              <ItemPicker items={items} kind={kind} picked={picked} setPicked={setPicked} owned={mine?.items ?? []} costs />
              <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
                <span className="small">{newCost ? `${newCost} PC to table (you have ${g.player.pc})` : 'No new cost'}</span>
                <button className="btn primary sm" disabled={newCost > g.player.pc} onClick={() => { toast(act((d) => makeOffer(d, u.id, kind, picked)) as string); setOpen(false); }}>
                  Table the Offer
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** A crossbench player's own position: which side, what arrangement, and their price. */
function MyPosition({ g }: { g: GameState }) {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const f = g.formation!;
  const [side, setSide] = useState<Side | 'none'>(f.myChoice?.side ?? 'none');
  const [kind, setKind] = useState<Kind>(f.myChoice?.kind && f.myChoice.kind !== 'none' ? f.myChoice.kind : 'cs');
  const [demands, setDemands] = useState<string[]>(f.myChoice?.demands ?? []);
  return (
    <div className="fm-mine card">
      <b>Your Position</b>
      <p className="small muted" style={{ margin: '4px 0 8px' }}>You hold part of the balance of power. Name your side, the arrangement, and up to four demands. The bigger your price, the likelier it is refused.</p>
      <div className="seg">
        {(['left', 'none', 'right'] as const).map((s2) => (
          <button key={s2} className={`btn sm ${side === s2 ? 'primary' : ''}`} onClick={() => setSide(s2)}>{s2 === 'none' ? 'Back Neither' : `Back ${sideLabel(g, s2).replace(/^The /, 'the ')}`}</button>
        ))}
      </div>
      {side !== 'none' && (
        <>
          <div className="seg" style={{ marginTop: 6 }}>
            {(['coalition', 'cs'] as Kind[]).map((k) => (
              <button key={k} className={`btn sm ${kind === k ? 'primary' : ''}`} onClick={() => setKind(k)}>{k === 'coalition' ? 'Join in coalition' : 'Confidence & Supply'}</button>
            ))}
          </div>
          <ItemPicker items={catalogue()} kind={kind} picked={demands} setPicked={(x) => setDemands(x.slice(-4))} owned={[]} costs={false} />
        </>
      )}
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
        <button className="btn primary sm" onClick={() => toast(act((d) => declarePosition(d, side, kind, side === 'none' ? [] : demands)) as string)}>Declare</button>
      </div>
    </div>
  );
}

export function FormationPanel() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const f = g.formation!;
  const mySide = playerSide(g);
  const myUnit = playerUnit(g);
  return (
    <div className="panel results-box fm">
      <div className="fm-top">
        <div>
          <div className="tiny muted">Government formation</div>
          <h2 style={{ margin: '2px 0 4px' }}>Who will govern?</h2>
          <p className="small" style={{ margin: 0 }}>
            Neither side has {f.majority} seats. {f.units.length === 1 ? 'One party holds' : `${f.units.length} parties and independents hold`} the balance of power.{' '}
            {mySide ? `${isLeader(g) ? 'As leader you' : 'As one of the negotiators (each offer costs 1 PC more than for the leader) you'} can put policies, parliamentary posts${JUR.mmp ? ' and seats in Cabinet' : ''} on the table. You have ${g.player.pc} political capital.` : myUnit ? 'Your vote is one of those that decides it.' : 'The leaders are negotiating behind closed doors.'}
          </p>
        </div>
      </div>
      <SeatMeter g={g} />
      {myUnit && <MyPosition g={g} />}
      <div className="fm-units">
        {f.units.map((u) => <UnitCard key={u.id} g={g} u={u} mySide={mySide} />)}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12, gap: 8 }}>
        <span className="small muted grow">When the talks end, each party chooses its side. The {JUR.house} then meets to elect a Speaker and vote on confidence in the new government.</span>
        <button className="btn primary" disabled={!!myUnit && !f.myChoice} title={myUnit && !f.myChoice ? 'Declare your position first' : undefined} onClick={() => act((d) => concludeNegotiation(d))}>
          {mySide || myUnit ? 'Conclude the Talks' : 'See Who Forms Government'}
        </button>
      </div>
    </div>
  );
}

/** The deals that formed the government, and the first sitting: the Speaker, then confidence. */
export function FirstSittingCard() {
  const g = useStore((s) => s.game)!;
  const fs = g.firstSitting;
  const [all, setAll] = useState(false);
  if (!fs) return null;
  const sp = g.people[fs.speakerId ?? ''];
  const rival = g.people[fs.speakerVotes?.rivalId ?? ''];
  const f = g.formation;
  const deals = (f?.units ?? []).filter((u) => u.side && u.side !== 'none' && u.side === (g.government.bloc === 'labor' ? 'left' : 'right'));
  const items = catalogue();
  const shown = all ? deals : deals.slice(0, 4);
  const Vote = ({ c, title }: { c: { ayes: number; noes: number; abstain: number; passed: boolean }; title: string }) => {
    const tot = c.ayes + c.noes + c.abstain || 1;
    return (
      <div className="fs-vote">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b className="small">{title}</b>
          <span className={`fs-res ${c.passed ? 'ok' : 'no'}`}>{c.passed ? 'Carried' : 'Defeated'}</span>
        </div>
        <div className="fs-bar">
          <i className="ay" style={{ width: `${(c.ayes / tot) * 100}%` }} />
          <i className="ab" style={{ width: `${(c.abstain / tot) * 100}%` }} />
          <i className="no" style={{ width: `${(c.noes / tot) * 100}%` }} />
        </div>
        <div className="tiny row" style={{ justifyContent: 'space-between' }}>
          <span>Ayes {c.ayes}</span>
          {c.abstain > 0 && <span className="muted">Abstained {c.abstain}</span>}
          <span>Noes {c.noes}</span>
        </div>
      </div>
    );
  };
  return (
    <div className="panel results-box fs">
      <div className="tiny muted">The first sitting of the new Parliament</div>
      {deals.length > 0 && (
        <div className="fs-deals">
          <b className="small">The Deals</b>
          {shown.map((u) => (
            <div key={u.id} className="fs-deal" style={{ ['--pc' as string]: partyColor(g, u.party) }}>
              <PartyDot id={u.party} size={8} /> <b className="small">{u.label}</b> <span className="tiny muted">{u.kind === 'coalition' ? 'joins the government in coalition' : 'gives confidence and supply'}</span>
              {u.got?.length ? <div className="tiny">{u.got.map((id) => items.find((x) => x.id === id)?.name).filter(Boolean).join(' · ')}</div> : null}
            </div>
          ))}
          {deals.length > 4 && <button className="link small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `And ${deals.length - 4} more (${deals.slice(4).reduce((a, u) => a + u.seats, 0)} seats)`}</button>}
        </div>
      )}
      {sp && (
        <div className="row fs-speaker" style={{ gap: 10 }}>
          <Avatar spec={sp.avatar} party={partyColor(g, sp.party)} size={40} rounded="circle" />
          <div className="small">
            <PersonLink id={sp.id} /> elected Speaker{fs.speakerVotes?.against ? <> {fs.speakerVotes.for}–{fs.speakerVotes.against}{rival ? <>, over <PersonLink id={rival.id} /></> : null}</> : ' unopposed'}.
          </div>
        </div>
      )}
      <Vote c={fs.confidence} title="Motion of confidence in the government" />
      {fs.outcome === 'commissioned' && fs.second && (
        <>
          <p className="small" style={{ margin: '8px 0' }}>The government fell at its first test. The {JUR.governor} sent for <PersonLink id={fs.second.pmId} />, who could command the {JUR.house}.</p>
          <Vote c={fs.second} title="Confidence in the new government" />
        </>
      )}
      {fs.outcome === 'dissolved' && <div className="fs-snap"><b>No government can command the {JUR.house}.</b> The {JUR.governor} will dissolve Parliament and a fresh election will be held.</div>}
    </div>
  );
}

export { isCoalition, leftName };

// ---------------------------------------------------------------- the first sitting, played out
/**
 * Three weeks after polling day the new Parliament meets. The Clerk takes the chair and the House
 * elects its Speaker; then the government moves that the House has confidence in it. A member of the
 * House casts their own vote in each (against their side, it costs them); everyone else watches.
 */
export function FirstSittingModal() {
  const g = useStore((s) => s.game);
  const act = useStore((s) => s.act);
  const [step, setStep] = useState<'open' | 'speaker' | 'speakerDone' | 'confidence' | 'confidenceDone'>('open');
  const [mySp, setMySp] = useState<'for' | 'against' | 'abstain' | undefined>();
  const [myConf, setMyConf] = useState<'aye' | 'no' | 'abstain' | undefined>();
  if (!g || !sittingDue(g)) return null;
  const fs = g.firstSitting!;
  const me = g.people[g.player.personId];
  const inHouse = !!me?.seatId && g.seats[me.seatId]?.memberId === me.id && me.id !== fs.speakerId;
  const govParties = [g.government.party, ...(g.government.partners ?? [])];
  const govBloc = g.government.bloc === 'labor' ? ['ALP'] : ['LIB', 'LNP', 'NAT', 'CLP'];
  const onGovSide = !!me && (govParties.includes(me.party) || govBloc.includes(me.party) || (g.government.confidence ?? []).includes(me.id));
  const sp = g.people[fs.speakerId ?? ''];
  const rival = g.people[fs.speakerVotes?.rivalId ?? ''];
  const contested = !!rival && (fs.speakerVotes?.against ?? 0) > 0;
  const pm = g.people[g.government.pmId];
  const gname = `${pm ? `${pm.last} ` : ''}${g.parties[g.government.party]?.short ?? g.government.party}`;
  // the player's vote, moved from where their side's whip had it
  const spDefault: 'for' | 'against' = onGovSide || !contested ? 'for' : 'against';
  const confDefault: 'aye' | 'no' = onGovSide ? 'aye' : 'no';
  const spV = { ...(fs.speakerVotes ?? { for: 0, against: 0 }), abstain: 0 };
  if (inHouse && mySp && mySp !== spDefault) {
    spV[spDefault]--;
    spV[mySp]++;
  }
  const cV = { ...fs.confidence };
  if (inHouse && myConf && myConf !== confDefault) {
    cV[confDefault === 'aye' ? 'ayes' : 'noes']--;
    if (myConf === 'aye') cV.ayes++;
    else if (myConf === 'no') cV.noes++;
    else cV.abstain++;
  }
  // a single vote never decides it against the count already settled: the crossbench holds the line
  if (fs.confidence.passed && cV.ayes <= cV.noes) { cV.ayes = cV.noes + 1; }
  const finish = () =>
    act((d) => {
      const x = d.firstSitting;
      if (!x) return;
      x.seen = true;
      x.myVotes = inHouse ? { speaker: mySp, confidence: myConf } : undefined;
      const defied = inHouse && ((mySp && mySp !== spDefault) || (myConf && myConf !== confDefault));
      if (defied) {
        d.player.pc = Math.max(0, d.player.pc - 3);
        const p = d.people[d.player.personId];
        if (p) p.history = [...(p.history ?? []), { date: d.date, text: 'Voted against their own side at the first sitting of the new Parliament' }];
      }
    });
  const Tally = ({ a, b, c, la, lb }: { a: number; b: number; c?: number; la: string; lb: string }) => {
    const tot = a + b + (c ?? 0) || 1;
    return (
      <div className="fsm-tally">
        <div className="fsm-bar">
          <i className="ay" style={{ width: `${(a / tot) * 100}%` }} />
          {!!c && <i className="ab" style={{ width: `${(c / tot) * 100}%` }} />}
          <i className="no" style={{ width: `${(b / tot) * 100}%` }} />
          <em style={{ left: '50%' }} />
        </div>
        <div className="fsm-nums">
          <span><b>{a}</b> {la}</span>
          {!!c && <span className="muted">{c} abstained</span>}
          <span><b>{b}</b> {lb}</span>
        </div>
      </div>
    );
  };
  const Person = ({ id, note }: { id?: string; note: string }) => {
    const p = g.people[id ?? ''];
    if (!p) return null;
    return (
      <div className="fsm-person">
        <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={46} rounded="circle" />
        <div>
          <b>{fullName(p)}</b>
          <span className="tiny muted">{g.parties[p.party]?.short ?? p.party}{note ? ` · ${note}` : ''}</span>
        </div>
      </div>
    );
  };
  return (
    <div className="scrim popup-scrim">
      <div className="popup fsm" role="dialog" aria-modal="true" aria-labelledby="fsm-title">
        <div className="fsm-head">
          <div className="fsm-kicker">{JUR.house} · The First Sitting · {fmtDate(fs.due ?? g.date, { day: 'numeric', month: 'long', year: 'numeric' })}</div>
          <h2 id="fsm-title">{step === 'open' ? 'The New Parliament Meets' : step.startsWith('speaker') ? 'Election of the Speaker' : `Confidence in the ${gname} Government`}</h2>
          <div className="fsm-steps">
            {['The House Meets', 'The Speaker', 'Confidence'].map((t, i) => (
              <span key={t} className={(step === 'open' ? 0 : step.startsWith('speaker') ? 1 : 2) >= i ? 'on' : ''}>{t}</span>
            ))}
          </div>
        </div>
        <div className="fsm-body">
          {step === 'open' && (
            <>
              <p>The members elected three weeks ago take their oaths and affirmations. The Clerk of the House takes the chair: before anything else, the {JUR.house} must choose its Speaker, and then the government must show it has the confidence of the House.</p>
              {pm && <Person id={pm.id} note={`${JUR.leader ?? 'Prime Minister'}-designate`} />}
            </>
          )}
          {step === 'speaker' && (
            <>
              <p>The Clerk calls for nominations. {contested ? `Two members are nominated, so the House goes to a ballot.` : `Only one member is nominated.`}</p>
              <div className="fsm-cands">
                <Person id={sp?.id} note="nominated by the government" />
                {contested && <Person id={rival?.id} note="nominated from the crossbench and opposition" />}
              </div>
              {inHouse && contested ? (
                <div className="fsm-vote">
                  <span className="tiny muted">Your vote{` (your side backs ${spDefault === 'for' ? sp?.last : rival?.last})`}</span>
                  <div className="row" style={{ gap: 8 }}>
                    <button className="btn" onClick={() => { setMySp('for'); setStep('speakerDone'); }}>Vote for {sp?.last}</button>
                    <button className="btn" onClick={() => { setMySp('against'); setStep('speakerDone'); }}>Vote for {rival?.last}</button>
                    <button className="btn" onClick={() => { setMySp('abstain'); setStep('speakerDone'); }}>Abstain</button>
                  </div>
                </div>
              ) : null}
            </>
          )}
          {step === 'speakerDone' && (
            <>
              {contested ? <Tally a={spV.for} b={spV.against} c={spV.abstain} la={sp?.last ?? 'For'} lb={rival?.last ?? 'Against'} /> : null}
              <p><b>{sp ? fullName(sp) : 'The nominee'}</b> is elected Speaker{contested ? `, ${spV.for} votes to ${spV.against}` : ' unopposed'}, and is led to the chair by the {JUR.leader ?? 'Prime Minister'} and the Leader of the Opposition, with a show of reluctance as old as the office.</p>
              {mySp && <p className="tiny muted">You voted {mySp === 'abstain' ? 'to abstain' : `for ${mySp === 'for' ? sp?.last : rival?.last}`}{mySp !== spDefault ? ', against your side.' : '.'}</p>}
            </>
          )}
          {step === 'confidence' && (
            <>
              <blockquote className="fsm-motion">That this House has confidence in the {gname} government.</blockquote>
              <p>Moved by the {JUR.leader ?? 'Prime Minister'}. The Speaker calls a division: the bells ring for four minutes and the doors are locked.</p>
              {inHouse && (
                <div className="fsm-vote">
                  <span className="tiny muted">Your vote (your side votes {confDefault === 'aye' ? 'Aye' : 'No'})</span>
                  <div className="row" style={{ gap: 8 }}>
                    <button className="btn" onClick={() => { setMyConf('aye'); setStep('confidenceDone'); }}>Aye</button>
                    <button className="btn" onClick={() => { setMyConf('no'); setStep('confidenceDone'); }}>No</button>
                    <button className="btn" onClick={() => { setMyConf('abstain'); setStep('confidenceDone'); }}>Abstain</button>
                  </div>
                </div>
              )}
            </>
          )}
          {step === 'confidenceDone' && (
            <>
              <Tally a={cV.ayes} b={cV.noes} c={cV.abstain} la="Ayes" lb="Noes" />
              {(() => {
                // the division list, party by party, as for any bill
                const by = confidenceByParty(g);
                const myParty = me?.party;
                if (inHouse && myConf && myConf !== confDefault && myParty && by[myParty]) {
                  const r = by[myParty];
                  if (confDefault === 'aye') r.ayes--; else r.noes--;
                  if (myConf === 'aye') r.ayes++; else if (myConf === 'no') r.noes++; else r.abstain++;
                }
                const rows = Object.entries(by).sort((x, y) => y[1].ayes + y[1].noes + y[1].abstain - (x[1].ayes + x[1].noes + x[1].abstain));
                return (
                  <table className="fsm-div">
                    <thead><tr><th>Party</th><th className="r">Aye</th><th className="r">No</th><th className="r">Abstain</th></tr></thead>
                    <tbody>
                      {rows.map(([p, r]) => (
                        <tr key={p}>
                          <td><span className="fsm-sw" style={{ background: partyColor(g, p) }} />{p === 'IND' ? 'Independents' : g.parties[p]?.short ?? p}</td>
                          <td className={`r ${r.ayes ? 'ay' : 'z'}`}>{r.ayes || '–'}</td>
                          <td className={`r ${r.noes ? 'no' : 'z'}`}>{r.noes || '–'}</td>
                          <td className="r z">{r.abstain || '–'}</td>
                        </tr>
                      ))}
                      <tr className="tot"><td>Total</td><td className="r ay">{rows.reduce((a, [, r]) => a + r.ayes, 0)}</td><td className="r no">{rows.reduce((a, [, r]) => a + r.noes, 0)}</td><td className="r">{rows.reduce((a, [, r]) => a + r.abstain, 0) || '–'}</td></tr>
                    </tbody>
                  </table>
                );
              })()}
              <div className={`fsm-result ${cV.ayes > cV.noes ? 'ok' : 'no'}`}>{cV.ayes > cV.noes ? 'Motion carried' : 'Motion defeated'}</div>
              {fs.outcome === 'commissioned' && fs.second ? (
                <p>The government has lost the confidence of the House. The {JUR.governor} commissions {fullName(g.people[fs.second.pmId] ?? pm)}, whose government then wins its own confidence vote, {fs.second.ayes} to {fs.second.noes}.</p>
              ) : (
                <p>The {gname} government has the confidence of the House{cV.abstain ? `, with ${cV.abstain} abstaining` : ''}. The {JUR.governor} will open the Parliament, and the government can get on with governing.</p>
              )}
              {myConf && <p className="tiny muted">You voted {myConf === 'abstain' ? 'to abstain' : myConf === 'aye' ? 'Aye' : 'No'}{myConf !== confDefault ? ', against your side. It will be remembered.' : '.'}</p>}
            </>
          )}
        </div>
        <div className="popup-actions">
          {step === 'open' && <button className="btn primary" onClick={() => setStep('speaker')}>Elect the Speaker</button>}
          {step === 'speaker' && !(inHouse && contested) && <button className="btn primary" onClick={() => setStep('speakerDone')}>{contested ? 'Count the ballot' : 'Declare the Speaker elected'}</button>}
          {step === 'speakerDone' && <button className="btn primary" onClick={() => setStep('confidence')}>The confidence motion</button>}
          {step === 'confidence' && !inHouse && <button className="btn primary" onClick={() => setStep('confidenceDone')}>Watch the division</button>}
          {step === 'confidenceDone' && <button className="btn primary" onClick={finish}>Continue</button>}
        </div>
      </div>
    </div>
  );
}
