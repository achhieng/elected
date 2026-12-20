// Quarterly report: a dashboard of cards, some of which page through several views.
import { TrackChart } from './PollChart';
import { othersSplit } from '../engine/minorSplit';
import { abbr } from './SeatCard';
import { nationalTwoParty } from '../engine/model';
import { leadershipStability, plotStatus } from '../engine/destab';
import { COAL_NAME, JUR_TAG, JURISDICTIONS, coalParty, type JurId } from '../engine/jur';
import { inkOn } from './listMap';
import { useMemo, useState, type ReactNode } from 'react';
import { otherProjection } from '../engine/switch';
import { useStore } from '../store';
import { sittingDue } from '../engine/formation';
import { Avatar } from './Avatar';
import { partyColor, leftRightOrder } from './common';
import { ACTIONS } from '../engine/actions';
import { fmtDate } from '../engine/setup';
import { fullName } from '../engine/people';
import { SEAT_BY_ID } from '../engine/model';
import { isCoalition, type PollBloc } from '../data/parties';
import type { GameState, QuarterReport as QR } from '../engine/types';
import { preferredLeader, preferredAllLeaders } from '../engine/polls';
import { JUR_NAME, JUR_ORDER, JUR_SHORT, JUR_TINT, LEADERS, LOWER, asJur, type Jur } from './jurs';

const BLOC: Record<PollBloc, { label: string; colour: string }> = {
  ALP: { label: 'Lab.', colour: 'ALP' },
  COAL: { label: 'Coal.', colour: 'LIB' },
  GRN: { label: 'Grn.', colour: 'GRN' },
  ONP: { label: 'ONP', colour: 'ONP' },
  IND: { label: 'Ind.', colour: 'IND' },
  OTH: { label: 'Oth.', colour: 'OTH' },
};

/** A poll series' label and colour key: the fixed blocs, or a new party polled in its own right. */
const isUsW = (w?: GameState) => w?.settings.jurisdiction === 'us' || w?.settings.jurisdiction === 'usst';
/** A nation whose parties go by their own names and letters (Canada, the Nordic countries, Cambodia): never an Australian label. */
const isOwnW = (w?: GameState) => {
  const j = w ? JURISDICTIONS[asJur(w.settings.jurisdiction)] : undefined;
  return !!j && !!j.noTpp && !isUsW(w);
};
const slotOf = (b: string) => (b === 'COAL' ? 'LIB' : b);
const blocInfo = (b: string, w?: GameState) =>
  isOwnW(w) && b !== 'IND' && b !== 'OTH' ? { label: w!.parties[slotOf(b)]?.abbr ?? b, colour: slotOf(b) } :
  isUsW(w) && (b === 'ALP' || b === 'COAL') ? { label: b === 'ALP' ? 'Dem.' : 'Rep.', colour: b === 'ALP' ? 'ALP' : 'LIB' } : (BLOC as Record<string, { label: string; colour: string }>)[b] ?? { label: w?.parties[b]?.short ?? b, colour: b };
/** The name of the left's big party in a report ("Labor", "Democrats"). */
const leftName = (jur: string, w?: GameState) => (isOwnW(w) ? w!.parties.ALP?.short ?? 'Labour' : jur === 'us' || jur === 'usst' ? 'Democrats' : jur === 'nz' ? 'Left' : 'Labor');

/** ▲/▼ change, coloured; `goodUp` false flips the colours (e.g. inflation). */
function Delta({ v, digits = 1, goodUp = true, suffix = '' }: { v: number; digits?: number; goodUp?: boolean; suffix?: string }) {
  const r = Number(v.toFixed(digits));
  if (r === 0) return <span className="qd flat">–</span>;
  const up = r > 0;
  return (
    <span className={`qd ${up === goodUp ? 'good' : 'bad'}`}>
      {up ? '▲' : '▼'} {Math.abs(r).toFixed(digits)}
      {suffix}
    </span>
  );
}

function Card({ title, pages, className = '' }: { title: string; pages: ReactNode[]; className?: string }) {
  const [i, setI] = useState(0);
  const n = pages.length;
  return (
    <section className={`qcard ${className}`}>
      <header className="qcard-head">
        <h3>{title}</h3>
        {n > 1 && (
          <div className="qcard-nav">
            <button onClick={() => setI((i + n - 1) % n)} aria-label={`Previous ${title} view`}>‹</button>
            <button onClick={() => setI((i + 1) % n)} aria-label={`Next ${title} view`}>›</button>
          </div>
        )}
      </header>
      <div className="qcard-body">{pages[i]}</div>
      {n > 1 && (
        <div className="qcard-dots" aria-hidden="true">
          {pages.map((_, k) => (
            <span key={k} className={k === i ? 'on' : ''} />
          ))}
        </div>
      )}
    </section>
  );
}

const daysUntil = (g: GameState, d: string) => Math.round((new Date(d).getTime() - new Date(g.date).getTime()) / 864e5);

export function QuarterlyReport() {
  const g = useStore((s) => s.game);
  // nine parliaments run together: open on the player's own, with the rest a tap away
  const [view, setView] = useState<'all' | Jur>(() => asJur(g?.settings.jurisdiction));
  const act = useStore((s) => s.act);
  const r = g?.quarterly;
  if (!g || !r || g.partyRoom || g.debate || g.divisions || sittingDue(g)) return null;
  const close = () => act((d) => (d.quarterly = undefined));
  const jurs = sides(g, r).map((x) => x.jur);
  return (
    <div className="scrim popup-scrim">
      <div className="qr2" role="dialog" aria-modal="true" aria-labelledby="qr-title">
        <header className="qr2-head">
          <div>
            <div className="qr2-kicker">Quarterly Report</div>
            <h2 id="qr-title">{r.label}</h2>
          </div>
          {jurs.length > 1 && (
            <div className="seg-control qr2-jur" role="tablist" aria-label="Show parliament" data-noloc>
              {(['all', ...jurs] as ('all' | Jur)[]).map((j) => (
                <button key={j} role="tab" aria-selected={view === j} className={view === j ? 'on' : ''} style={view === j && j !== 'all' ? { background: JUR_COLOUR[j] } : undefined} onClick={() => setView(j)}>
                  {j === 'all' ? 'All' : j === 'federal' ? 'Federal' : JUR_SHORT[j]}
                </button>
              ))}
            </div>
          )}
        </header>
        <div className="qr2-grid">
          <Polling key={'p' + view} g={g} r={r} view={view} />
          <Tracking key={'t' + view} g={g} r={r} view={view} />
          <Approval key={'a' + view} g={g} r={r} view={view} />
          {(view === 'all' || view === asJur(g.settings.jurisdiction)) && <Projected g={g} r={r} />}
          <BigStory g={g} r={r} />
          <Economy r={r} />
          <Votes g={g} r={r} />
          <ComingUp g={g} r={r} />
        </div>
        <footer className="qr2-foot">
          <button className="btn primary lg qr2-continue" onClick={close} autoFocus>
            Continue
          </button>
        </footer>
      </div>
    </div>
  );
}

type Side = { jur: JurId; world: GameState; primary: QR['primary']; tpp: QR['tpp']; approval?: QR['approval'] };

/** Federal first, then the states: the player's parliament comes from the report, the others from the worlds running alongside. */
function sides(g: GameState, r: QR): Side[] {
  const mine: Side = { jur: asJur(g.settings.jurisdiction), world: g, primary: r.primary, tpp: r.tpp, approval: r.approval };
  const out = [mine];
  for (const o of r.others ?? []) {
    const w = g.others?.[o.jur];
    if (w) out.push({ jur: o.jur, world: w, primary: o.primary, tpp: o.tpp, approval: o.approval });
  }
  return out.sort((a, b) => JUR_ORDER.indexOf(a.jur) - JUR_ORDER.indexOf(b.jur));
}
const JUR_LABEL = JUR_NAME;
export const JUR_COLOUR = JUR_TINT;
// every parliament, New Zealand included (a nation: its leaders are the Prime Minister and the Leader of the Opposition)
const LEADER = Object.fromEntries(
  ([...JUR_ORDER, 'nz', 'us', 'usst'] as Jur[]).map((j) => [j, j === 'us' ? (['President', 'Minority Leader'] as const) : j === 'usst' ? (['Governor', 'Minority Leader'] as const) : j === 'federal' || j === 'nz' ? (['Prime Minister', 'Opposition Leader'] as const) : ([LEADERS[j]?.[0] ?? 'Leader', `Opposition Leader (${JUR_TAG[j] ?? j})`] as const)]),
) as Record<Jur, readonly [string, string]>;

function Kicker({ jur }: { jur: JurId }) {
  // inline so the state theme never recolours the federal green
  return <span className="qjur" style={{ background: JUR_COLOUR[jur] }}>{JUR_LABEL[jur]}</span>;
}

function Polling({ g, r, view }: { g: GameState; r: QR; view: 'all' | Jur }) {
  const [othOpen, setOthOpen] = useState(false);
  const [smallOpen, setSmallOpen] = useState(false);
  const order: PollBloc[] = ['ALP', 'COAL', 'GRN', 'ONP', 'IND', 'OTH'];
  const coal = (list: QR['seats'], k: 'before' | 'after') => list.filter((x) => isCoalition(x.party)).reduce((a, x) => a + x[k], 0);
  const alp = r.seats.find((x) => x.party === 'ALP');
  const cross = (k: 'before' | 'after') => r.seats.filter((x) => x.party !== 'ALP' && !isCoalition(x.party)).reduce((a, x) => a + x[k], 0);
  const pages: ReactNode[] = [];
  for (const sd of sides(g, r).filter((x) => view === 'all' || x.jur === view)) {
    const own = sd.primary.filter((p) => !order.includes(p.bloc)).map((p) => p.bloc);
    // largest first, independents and others at the foot
    const ranked = [...order.slice(0, 4), ...own].filter((k) => k !== 'ONP' || sd.world?.parties.ONP).map((k) => sd.primary.find((p) => p.bloc === k)).filter((p): p is QR['primary'][number] => !!p).sort((a, b) => b.after - a.after);
    const main = [...ranked, ...order.slice(4).map((k) => sd.primary.find((p) => p.bloc === k)).filter((p): p is QR['primary'][number] => !!p)];
    const cn = COAL_NAME[sd.jur];
    pages.push(
      <div className="qpoll" key={'p' + sd.jur} data-noloc>
        <span className="qsub"><Kicker jur={sd.jur} /> {sd.jur === 'nz' ? 'Party Vote' : isUsW(sd.world) ? 'Generic Ballot' : 'Primary Vote'}</span>
        <div className="qgrid-rows">
          {(() => {
            // many parties: each with its own letter and name; those under 3% fold into one line
            const nat = isOwnW(sd.world);
            const small = nat && main.length > 8 ? main.filter((p) => p.bloc !== 'OTH' && p.bloc !== 'IND' && p.after < 3) : [];
            const row = (p: QR['primary'][number], sub = false) => {
              const colour = partyColor(sd.world, p.bloc === 'COAL' ? coalParty(sd.jur) : blocInfo(p.bloc, sd.world).colour);
              const party = sd.world.parties[slotOf(p.bloc)];
              const named = nat && p.bloc !== 'OTH' && p.bloc !== 'IND';
              return [
                <div key={p.bloc} className={`qgr ${nat ? 'nat' : ''} ${sub ? 'qgr-small' : ''} ${p.bloc === 'OTH' ? 'qgr-click' : ''}`} onClick={() => p.bloc === 'OTH' && setOthOpen(!othOpen)}>
                  {named ? <span className="qab" style={{ background: colour, color: inkOn(colour) }}>{party?.abbr ?? p.bloc}</span> : <span className="qdot" style={{ background: colour }} />}
                  <span className="qgr-l" title={sd.jur === 'nz' || nat ? party?.name : undefined}>{p.bloc === 'OTH' ? (othOpen ? '▾ ' : '▸ ') : ''}{named ? party?.short ?? p.bloc : compactName(sd.jur === 'nz' ? nzShort(sd.world, p.bloc) ?? blocInfo(p.bloc, sd.world).label : p.bloc === 'COAL' ? COAL_NAME[sd.jur] : blocInfo(p.bloc, sd.world).label)}</span>
                  <span className="qgr-bar"><i style={{ width: `${Math.min(100, p.after * 2)}%`, background: colour }} /></span>
                  <b className="qgr-v num">{p.after.toFixed(1)}%</b>
                  <Delta v={p.after - p.before} />
                </div>,
                ...(p.bloc === 'OTH' && othOpen
                  ? othersSplit(sd.world, p.after).map((o) => (
                      <div key={'o' + o.name} className={`qgr qgr-sub ${nat ? 'nat' : ''}`}>
                        <span />
                        <span className="qgr-l">{o.name}</span>
                        <span />
                        <span className="qgr-v num">{o.pct < 0.1 ? '<0.1' : o.pct.toFixed(1)}%</span>
                        <span />
                      </div>
                    ))
                  : []),
              ];
            };
            const big = main.filter((p) => !small.includes(p));
            const tot = small.reduce((a, p) => a + p.after, 0);
            const was = small.reduce((a, p) => a + p.before, 0);
            return [
              ...big.filter((p) => p.bloc !== 'IND' && p.bloc !== 'OTH').flatMap((p) => row(p)),
              ...(small.length
                ? [
                    <div key="small" className="qgr nat qgr-click qgr-fold" onClick={() => setSmallOpen(!smallOpen)}>
                      <span className="qab fold">{smallOpen ? '▾' : '▸'}</span>
                      <span className="qgr-l">{small.length} under 3%</span>
                      <span className="qgr-bar"><i style={{ width: `${Math.min(100, tot * 2)}%`, background: '#9aa3a0' }} /></span>
                      <b className="qgr-v num">{tot.toFixed(1)}%</b>
                      <Delta v={tot - was} />
                    </div>,
                    ...(smallOpen ? small.flatMap((p) => row(p, true)) : []),
                  ]
                : []),
              ...big.filter((p) => p.bloc === 'IND' || p.bloc === 'OTH').flatMap((p) => row(p)),
            ];
          })()}
        </div>
        {(() => {
          // a new two-party contest when a third party outpolls Labor or the Coalition
          const after = Object.fromEntries(sd.primary.map((p) => [p.bloc, p.after]));
          const before = Object.fromEntries(sd.primary.map((p) => [p.bloc, p.before]));
          // no two-party figure where there is no preference count (first past the post, list PR)
          if (JURISDICTIONS[sd.jur]?.noTpp) return null;
          const two = sd.jur === 'nz' ? null : nationalTwoParty(after);
          if (two && !two.classic) {
            const was = nationalTwoParty(before);
            const d = !was.classic && was.a === two.a && was.b === two.b ? two.pct - was.pct : undefined;
            const col = (k: string) => partyColor(sd.world, k === 'COAL' ? coalParty(sd.jur) : blocInfo(k as PollBloc, sd.world).colour);
            const nm = (k: string) => compactName(k === 'COAL' ? cn : blocInfo(k as PollBloc, sd.world).label);
            return (
              <div className="qtpp" title="Two-candidate preferred: a third party now leads one of the old majors">
                <span className="qtpp-l" style={{ color: col(two.a) }}><b className="num">{two.pct.toFixed(1)}</b> {nm(two.a)} {d !== undefined && <Delta v={d} />}</span>
                <span className="qtpp-bar">
                  <i style={{ width: `${two.pct}%`, background: col(two.a) }} />
                  <i style={{ width: `${100 - two.pct}%`, background: col(two.b) }} />
                </span>
                <span className="qtpp-r" style={{ color: col(two.b) }}>{d !== undefined && <Delta v={-d} />} {nm(two.b)} <b className="num">{(100 - two.pct).toFixed(1)}</b></span>
              </div>
            );
          }
          return (
        <div className="qtpp">
          <span className="qtpp-l" style={{ color: partyColor(sd.world, 'ALP') }}>
            <b className="num">{sd.tpp.after.toFixed(1)}</b> {leftName(sd.jur, sd.world)} <Delta v={sd.tpp.after - sd.tpp.before} />
          </span>
          <span className="qtpp-bar">
            <i style={{ width: `${sd.tpp.after}%`, background: partyColor(sd.world, 'ALP') }} />
            <i style={{ width: `${100 - sd.tpp.after}%`, background: partyColor(sd.world, coalParty(sd.jur)) }} />
          </span>
          <span className="qtpp-r" style={{ color: partyColor(sd.world, coalParty(sd.jur)) }}>
            <Delta v={sd.tpp.before - sd.tpp.after} /> {sd.jur === 'nz' ? 'Right' : cn} <b className="num">{(100 - sd.tpp.after).toFixed(1)}</b>
          </span>
        </div>
          );
        })()}
      </div>,
    );
    // another parliament: its seats projected from its own polls, against the seats held now
    if (sd.jur !== asJur(g.settings.jurisdiction)) pages.push(<OtherSeats key={'s' + sd.jur} g={g} sd={sd} />);
  }
  const myJur = asJur(g.settings.jurisdiction);
  if (view === 'all' || view === myJur) pages.push(
    <div className="qcenter" key="s" data-noloc>
      <span className="qsub"><Kicker jur={myJur} /> Projected Seats ({LOWER[myJur]})</span>
      {myJur === 'nz' ? (
        // MMP: every party's projected seats, largest first
        <div className="qtiles">
          {[...r.seats].filter((x) => x.after > 0 || x.before > 0).sort((a, b) => b.after - a.after).map((x) => (
            <div key={x.party} className="qtile" style={{ borderTop: `4px solid ${partyColor(g, x.party)}` }}>
              <b className="num">{x.after}</b>
              <span>{g.parties[x.party]?.short ?? x.party}</span>
              <Delta v={x.after - x.before} digits={0} />
            </div>
          ))}
        </div>
      ) : (
      <div className="qtiles many">
        {[
          [leftName(myJur, g), alp?.after ?? 0, (alp?.after ?? 0) - (alp?.before ?? 0), 'ALP'],
          [COAL_NAME[myJur], coal(r.seats, 'after'), coal(r.seats, 'after') - coal(r.seats, 'before'), coalParty(myJur)],
          // the crossbench party by party, not one "others" lump
          ...r.seats
            .filter((x) => x.party !== 'ALP' && !isCoalition(x.party) && (x.after > 0 || x.before > 0))
            .sort((a, b) => b.after - a.after)
            .map((x) => [x.party === 'IND' ? 'Independents' : g.parties[x.party]?.short ?? x.party, x.after, x.after - x.before, x.party]),
        ].map(([k, v, d, c]) => (
          <div key={k as string} className="qtile" style={{ borderTop: `4px solid ${partyColor(g, c as string)}` }}>
            <b className="num">{v as number}</b>
            <span>{k as string}</span>
            <Delta v={d as number} digits={0} />
          </div>
        ))}
      </div>
      )}
    </div>,
    ...whyPages(g, r),
  );
  return <Card title="Opinion Polling" pages={pages} />;
}

/**
 * The quarter on one chart, as the polling centre draws it: each party's weekly poll average from the
 * end of last quarter to now, every published poll in between as a dot, and where each line finished.
 */
function Tracking({ g, r, view }: { g: GameState; r: QR; view: 'all' | Jur }) {
  const pages: ReactNode[] = [];
  for (const sd of sides(g, r).filter((x) => view === 'all' || x.jur === view)) {
    const w = sd.world;
    // the quarter, with a few weeks either side so the rolling average has something to lean on
    const t = w.trend.filter((x) => x.date >= r.from && x.date <= r.to).slice(-16);
    const tt = t.length >= 2 ? t : w.trend.slice(-14);
    if (tt.length < 2) continue;
    const from = tt[0].date;
    const polls = w.polls.filter((p) => p.date >= from && p.date <= (r.to ?? w.date));
    // a nation of many parties: the five largest in the polls
    const top5 = isOwnW(w) ? (Object.entries(tt[tt.length - 1].primary) as [PollBloc, number][]).filter(([k]) => k !== 'OTH' && k !== 'IND' && k !== 'ONP').sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k) : undefined;
    const keys = (top5 ?? (sd.jur === 'nz' ? (Object.keys(tt[tt.length - 1].primary) as PollBloc[]).filter((k) => k !== 'OTH' && k !== 'IND') : (['COAL', 'ALP', 'GRN', 'ONP'] as PollBloc[]))).filter((k) => (k !== 'ONP' || w.parties.ONP) && tt.some((x) => (x.primary[k] ?? 0) > 1));
    const col = (k: PollBloc) => partyColor(w, k === 'COAL' ? coalParty(sd.jur) : blocInfo(k, w).colour);
    const nm = (k: PollBloc) => (k === 'COAL' ? COAL_NAME[sd.jur] : sd.jur === 'nz' ? nzShort(sd.world, k) ?? blocInfo(k, sd.world).label : isOwnW(w) && k !== 'IND' && k !== 'OTH' ? w.parties[slotOf(k)]?.short ?? k : ({ ALP: leftName(sd.jur, sd.world), GRN: 'Greens', ONP: 'One Nation' } as Record<string, string>)[k] ?? blocInfo(k, sd.world).label);
    const arrow = (d: number, dp = 1) => (Math.abs(d) < 0.05 ? '–' : `${d > 0 ? '▲' : '▼'}${Math.abs(d).toFixed(dp)}`);
    // the end labels read the same figures as the polling rows and "What Moved": the quarter's poll average
    const endText = Object.fromEntries(
      keys.map((k) => {
        const q = sd.primary.find((x) => x.bloc === k);
        return [k, q ? `${q.after.toFixed(1)} ${nm(k)} ${arrow(q.after - q.before)}` : `${nm(k)}`];
      }),
    );
    const range = `${fmtDate(from, { day: 'numeric', month: 'short' })} to ${fmtDate(tt[tt.length - 1].date, { day: 'numeric', month: 'short' })}`;
    const dates = tt.map((x) => x.date);
    pages.push(
      <div key={'t' + sd.jur} className="qtrack" data-noloc>
        <span className="qsub"><Kicker jur={sd.jur} /> {sd.jur === 'nz' ? 'Party vote' : 'Primary vote'} this quarter · {range}</span>
        <TrackChart
          label="Tracking poll"
          dates={dates}
          series={keys.map((k) => ({ key: k, name: nm(k), color: col(k), values: tt.map((x) => x.primary[k] ?? null) }))}
          polls={polls.map((p) => ({ date: p.date, sample: p.sample, v: p.primary as Record<string, number> }))}
          endText={endText}
          foot="Each dot is a published poll, sized by sample. Lines are a weighted rolling average with a 95% band. The figure at the end is the quarter's poll average and its change since last quarter."
        />
      </div>,
    );
    // leaders: approval, and the head to head
    const pm = w.people[w.government.pmId];
    const op = w.people[w.government.oppLeaderId];
    const pmName = pm ? `${pm.first[0]}. ${pm.last}` : LEADER[sd.jur][0];
    const opName = op ? `${op.first[0]}. ${op.last}` : LEADER[sd.jur][1];
    const ap = sd.approval;
    pages.push(
      <div key={'a' + sd.jur} className="qtrack" data-noloc>
        <span className="qsub"><Kicker jur={sd.jur} /> Leader approval this quarter · {range}</span>
        <TrackChart
          label="Leader approval"
          marker={50}
          dates={dates}
          series={[
            { key: 'pm', name: pmName, color: partyColor(w, pm?.party ?? 'ALP'), values: tt.map((x) => x.pmApproval ?? null) },
            { key: 'opp', name: opName, color: partyColor(w, op?.party ?? 'LIB'), values: tt.map((x) => x.oppApproval ?? null) },
          ]}
          polls={polls.map((p) => ({ date: p.date, sample: p.sample, v: { pm: p.pmApproval, opp: p.oppApproval } }))}
          endText={ap ? { pm: `${pmName} ${Math.round(ap.pm[1])}% ${arrow(ap.pm[1] - ap.pm[0], 0)}`, opp: `${opName} ${Math.round(ap.opp[1])}% ${arrow(ap.opp[1] - ap.opp[0], 0)}` } : undefined}
          foot="Each dot is a published poll's approval rating. Lines are a weighted rolling average with a 95% band."
        />
      </div>,
    );
    const two = (x: { pmApproval: number; oppApproval: number }) => {
      const p = preferredLeader(x.pmApproval, x.oppApproval);
      return (p.pm / Math.max(1, p.pm + p.opp)) * 100;
    };
    pages.push(
      <div key={'b' + sd.jur} className="qtrack" data-noloc>
        <span className="qsub"><Kicker jur={sd.jur} /> {sd.jur === 'federal' || sd.jur === 'nz' ? 'Better Prime Minister' : 'Better Premier'}, head to head · {range}</span>
        <TrackChart
          label="Better Prime Minister"
          marker={50}
          dates={dates}
          series={[
            { key: 'pm', name: pmName, color: partyColor(w, pm?.party ?? 'ALP'), values: tt.map((x) => (x.pmApproval !== undefined && x.oppApproval !== undefined ? two(x as { pmApproval: number; oppApproval: number }) : null)) },
            { key: 'opp', name: opName, color: partyColor(w, op?.party ?? 'LIB'), values: tt.map((x) => (x.pmApproval !== undefined && x.oppApproval !== undefined ? 100 - two(x as { pmApproval: number; oppApproval: number }) : null)) },
          ]}
          polls={polls.filter((p) => p.preferredPM !== undefined).map((p) => ({ date: p.date, sample: p.sample, v: { pm: p.preferredPM, opp: 100 - p.preferredPM } }))}
          foot="Of those who chose one of the two. Each dot is a published poll; lines are a weighted rolling average with a 95% band."
        />
      </div>,
    );
  }
  if (!pages.length) return null;
  return <Card title="Tracking Poll" pages={pages} className="qcard-wide" />;
}

/**
 * If an election were held today: the House as a half circle, the parties left to right, the change
 * on last quarter's projection beside each, and the line a majority needs.
 */
function Projected({ g, r }: { g: GameState; r: QR }) {
  // as the election page has them: the left's biggest party at the left end, the right's at the right
  const raw = r.seats.filter((x) => x.after > 0 || x.before > 0);
  const ord = leftRightOrder(g, raw.map((x) => x.party), Object.fromEntries(raw.map((x) => [x.party, x.after])));
  const list = [...raw].sort((a, b) => ord.indexOf(a.party) - ord.indexOf(b.party));
  const total = list.reduce((a, x) => a + x.after, 0) || 1;
  const maj = Math.floor(total / 2) + 1;
  const seq = list.flatMap((x) => Array.from({ length: x.after }, () => x.party));
  const rows = Math.max(3, Math.round(Math.sqrt(total / 3.4)));
  const radii = Array.from({ length: rows }, (_, i) => 1 + (1.1 * i) / (rows - 1));
  const len = radii.reduce((a, b) => a + b, 0);
  const per = radii.map((x) => Math.round((x / len) * total));
  per[rows - 1] += total - per.reduce((a, b) => a + b, 0);
  const dots: { x: number; y: number; a: number }[] = [];
  radii.forEach((rad, i) => {
    for (let j = 0; j < per[i]; j++) {
      const a = Math.PI - (Math.PI * (j + 0.5)) / per[i];
      dots.push({ x: rad * Math.cos(a), y: -rad * Math.sin(a), a });
    }
  });
  dots.sort((p, q) => q.a - p.a);
  const sz = ((Math.PI * 2.1) / per[rows - 1]) * 0.42;
  const nm = (p: string) => (p === 'IND' ? 'Independents' : g.parties[p]?.short ?? p);
  return (
    <Card
      title="If an Election Were Held Today"
      pages={[
        <div key="p" className="qproj" data-noloc>
          <svg viewBox="-2.2 -2.25 4.4 2.4" width="100%">
            {dots.map((q, i) => <circle key={i} cx={q.x} cy={q.y} r={sz} fill={seq[i] ? partyColor(g, seq[i]) : '#e2e2e2'} />)}
            <text x={0} y={-0.32} textAnchor="middle" className="qproj-n">{maj}</text>
            <text x={0} y={-0.12} textAnchor="middle" className="qproj-l">for a majority</text>
          </svg>
          <div className={`qproj-key ${list.length > 9 ? 'many' : ''}`}>
            {list.filter((x) => x.after > 0 || x.before > 0).map((x) => {
              const ch = x.after - x.before;
              return (
                <span key={x.party} className="qpk" style={{ borderTopColor: partyColor(g, x.party) }}>
                  <small title={nm(x.party)}>{x.party === 'OTH' ? 'OTH' : abbr(g, x.party)}</small>
                  <b>{x.after}</b>
                  <em className={ch > 0 ? 'up' : ch < 0 ? 'down' : ''}>{ch === 0 ? '–' : `${ch > 0 ? '▲' : '▼'}${Math.abs(ch)}`}</em>
                </span>
              );
            })}
          </div>
        </div>,
      ]}
    />
  );
}

/** Seats projected from another parliament's polls, against the seats its parties hold now. */
function OtherSeats({ g, sd }: { g: GameState; sd: Side }) {
  const proj = useMemo(() => otherProjection(g, sd.jur), [g, sd.jur]);
  const now: Record<string, number> = {};
  for (const x of Object.values(sd.world.seats)) now[x.holder] = (now[x.holder] ?? 0) + 1;
  const then: Record<string, number> = {};
  for (const o of Object.values(proj)) then[o.winner] = (then[o.winner] ?? 0) + 1;
  const side = (m: Record<string, number>, k: 'ALP' | 'COAL' | 'X') => Object.entries(m).filter(([p]) => (k === 'ALP' ? p === 'ALP' : k === 'COAL' ? isCoalition(p) : p !== 'ALP' && !isCoalition(p))).reduce((a, [, n]) => a + n, 0);
  const total = Object.keys(sd.world.seats).length;
  const tiles: [string, 'ALP' | 'COAL' | 'X', string][] = [[leftName(sd.jur, sd.world), 'ALP', 'ALP'], [COAL_NAME[sd.jur], 'COAL', coalParty(sd.jur)]];
  const crossParties = [...new Set([...Object.keys(then), ...Object.keys(now)])].filter((p) => p !== 'ALP' && !isCoalition(p)).sort((a, b) => (then[b] ?? 0) - (then[a] ?? 0));
  return (
    <div className="qcenter" data-noloc>
      <span className="qsub"><Kicker jur={sd.jur} /> Projected Seats ({LOWER[sd.jur]})</span>
      <div className="qtiles many">
        {tiles.map(([label, k, c]) => (
          <div key={k} className="qtile" style={{ borderTop: `4px solid ${partyColor(sd.world, c)}` }}>
            <b className="num">{side(then, k)}</b>
            <span>{label}</span>
            <Delta v={side(then, k) - side(now, k)} digits={0} />
          </div>
        ))}
        {crossParties.map((p) => (
          <div key={p} className="qtile" style={{ borderTop: `4px solid ${partyColor(sd.world, p)}` }}>
            <b className="num">{then[p] ?? 0}</b>
            <span>{p === 'IND' ? 'Independents' : sd.world.parties[p]?.short ?? p}</span>
            <Delta v={(then[p] ?? 0) - (now[p] ?? 0)} digits={0} />
          </div>
        ))}
      </div>
      <span className="tiny muted">{Math.floor(total / 2) + 1} seats for a majority of {total}. Change against the seats held now.</span>
    </div>
  );
}

const BLOC_FULL: Record<PollBloc, string> = { ALP: 'Labor', COAL: 'the Coalition', GRN: 'the Greens', ONP: 'One Nation', IND: 'independents', OTH: 'others' };
/** A New Zealand party's name on the poll rows, short enough for the column (Te Pāti Māori as TPM). */
const nzShort = (w: GameState, bloc: string) => {
  if (bloc === 'IND') return 'Ind.';
  if (bloc === 'OTH') return 'Others';
  if (bloc === 'TPM') return 'Te Pāti Māori';
  return w.parties[bloc === 'COAL' ? 'LIB' : bloc]?.short;
};
/**
 * A party's name, short enough for a poll row: kept whole up to 12 characters; longer, a
 * many-word name becomes its initials (Te Pāti Māori: TPM; Legalise Cannabis Party: LCP) and a
 * single long word is cut at a natural break (Conservatives: Conserv.).
 */
export function compactName(n: string | undefined): string {
  if (!n) return '';
  if (n.length <= 12) return n;
  const words = n.replace(/[^\p{L}\p{N}\s'-]/gu, '').split(/\s+/).filter((w) => w && !/^(of|the|and|for|a|an)$/i.test(w));
  if (words.length >= 2) return words.map((w) => w[0].toUpperCase()).join('').slice(0, 5);
  const cut = n.slice(0, 8);
  const v = cut.search(/[aeiouāēīōū][^aeiouāēīōū]*$/i);
  return (v > 4 ? cut.slice(0, v + 1).replace(/[aeiouāēīōū]$/i, '') : cut).replace(/[aeiou]$/i, '') + '.';
}
/** A bloc's name in a sentence: New Zealand's parties go by their own names. */
const blocFull = (g: GameState, bloc: PollBloc): string | undefined =>
  isOwnW(g) && !['IND', 'OTH'].includes(bloc) ? g.parties[slotOf(bloc)]?.short ?? bloc : g.settings.jurisdiction === 'nz' && !['IND', 'OTH'].includes(bloc) ? (bloc === 'GRN' ? 'the Greens' : g.parties[bloc === 'COAL' ? 'LIB' : bloc]?.short ?? bloc) : BLOC_FULL[bloc];

/** What moved each major party's vote this quarter, cause by cause, as diverging bars. */
function whyPages(g: GameState, r: QR): ReactNode[] {
  const d = r.drivers;
  const items = d?.items ?? [];
  const govBloc: PollBloc = g.government.bloc === 'labor' ? 'ALP' : 'COAL';
  // the main parties, and any new party polled in its own right (the player's first)
  const own = r.primary.map((p) => p.bloc).filter((b) => !(b in BLOC)).sort((a) => (a === g.people[g.player.personId]?.party ? -1 : 1));
  // the minor parties too: a surge in Others is something to see and answer
  const blocs: PollBloc[] = [...new Set<PollBloc>([govBloc, govBloc === 'ALP' ? 'COAL' : 'ALP', ...own, 'GRN', ...(g.parties.ONP ? ['ONP' as PollBloc] : []), 'OTH'])].filter((b) => r.primary.some((p) => p.bloc === b));
  // older reports: the economy and new laws only
  if (!items.length) {
    const rows = [{ label: 'The economy', v: { [govBloc]: (d?.economy ?? 0) * 0.9 } }, ...(d?.laws ?? []).map((x) => ({ label: x.title.replace(/ \d{4}$/, ''), v: { [govBloc]: x.value * 0.9 } }))];
    return [<WhyBloc key="why" g={g} r={r} bloc={govBloc} items={rows} />];
  }
  return blocs.map((b) => <WhyBloc key={'why' + b} g={g} r={r} bloc={b} items={items} />);
}

/** Plain names for the causes the engine records. */
function causeLabel(l: string) {
  if (/campaign trend$/i.test(l)) return 'Election campaign';
  if (/^long-run trend$/i.test(l)) return 'Long-run trend';
  if (/^the leaders?$/i.test(l)) return 'Leaders';
  return l.replace(/ in the news$/i, '').replace(/^./, (m) => m.toUpperCase());
}

function WhyBloc({ g, r, bloc, items }: { g: GameState; r: QR; bloc: PollBloc; items: { label: string; v: Partial<Record<PollBloc, number>> }[] }) {
  const NOISE = 'Week-to-week polling noise';
  // merge causes that read the same once relabelled ("Housing in the news" and "Housing")
  const merged = new Map<string, number>();
  for (const x of items) {
    if (x.label === NOISE) continue;
    const k = causeLabel(x.label);
    merged.set(k, (merged.get(k) ?? 0) + (x.v[bloc] ?? 0));
  }
  const rows = [...merged.entries()].map(([label, v]) => ({ label, v })).filter((x) => Math.abs(x.v) >= 0.05).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
  const shown = rows.slice(0, 5);
  const rest = rows.slice(5).reduce((a, x) => a + x.v, 0);
  const p = r.primary.find((x) => x.bloc === bloc);
  const change = p ? p.after - p.before : undefined;
  const named = [...shown, ...(Math.abs(rest) >= 0.05 ? [{ label: 'Smaller factors', v: rest }] : [])];
  // everything the causes do not explain (sampling noise between polls, and support drifting back
  // towards its long-run level) is shown as its own line, so the rows always add up to the change
  const explained = named.reduce((a, x) => a + x.v, 0);
  const residual = change !== undefined ? change - explained : 0;
  const all = [...named, ...(Math.abs(residual) >= 0.05 ? [{ label: residual < 0 && explained > 0 ? 'Settling back and polling noise' : 'Polling noise and drift', v: residual, other: true }] : [])] as { label: string; v: number; other?: boolean }[];
  const max = Math.max(0.5, ...all.map((x) => Math.abs(x.v)));
  const c = partyColor(g, blocInfo(bloc, g).colour);
  const gov = (g.government.bloc === 'labor' ? 'ALP' : 'COAL') === bloc;
  const sign = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`;
  return (
    <div className="qwhy">
      <div className="qwhy-head">
        <span className="qsub">What Moved {(blocFull(g, bloc) ?? `the ${g.parties[bloc]?.short ?? bloc}`).replace(/^the /, 'The ').replace(/^./, (m) => m.toUpperCase())}{gov ? ' (Government)' : ''}</span>
        {p && (
          <span className="qwhy-now">
            <i style={{ background: c }} />
            <b className="num">{p.after.toFixed(1)}%</b> <Delta v={p.after - p.before} />
          </span>
        )}
      </div>
      {all.length === 0 ? (
        <p className="qsub">Nothing much moved {blocFull(g, bloc) ?? `the ${g.parties[bloc]?.short ?? bloc}`} this quarter.</p>
      ) : (
        <div className="qwhy-rows">
          {all.map((x) => (
            <div key={x.label} className={`qwhy-row ${x.other ? 'other' : ''}`}>
              <span className="qwhy-label" title={x.label}>{x.label}</span>
              <span className="qwhy-bar">
                <span className="qwhy-mid" />
                <i className={x.v >= 0 ? 'up' : 'down'} style={{ width: `${(Math.abs(x.v) / max) * 50}%`, [x.v >= 0 ? 'left' : 'right']: '50%', opacity: x.other ? 0.45 : 1 }} />
              </span>
              <b className={`num qwhy-v ${x.v >= 0 ? 'good' : 'bad'}`}>{sign(x.v)}</b>
            </div>
          ))}
        </div>
      )}
      <span className="tiny muted">Points of primary vote{change !== undefined ? `: together ${sign(change)} this quarter` : ''}.</span>
    </div>
  );
}

function Economy({ r }: { r: QR }) {
  const e = r.economy;
  if (!e) return <Card title="The Economy" pages={[<p key="x" className="qsub">No figures yet.</p>]} />;
  return (
    <Card
      title="The Economy"
      pages={[
        <div key="e" className="qecon">
          <span className="qsub">GDP Growth</span>
          <div className="qline">
            <b className="qhuge num">{e.growth[1].toFixed(1)}%</b>
            <Delta v={e.growth[1] - e.growth[0]} />
          </div>
          <div className="qkv">
            <span>Inflation</span>
            <b className="num">{e.inflation[1].toFixed(1)}%</b>
            <Delta v={e.inflation[1] - e.inflation[0]} goodUp={false} />
          </div>
          <div className="qkv">
            <span>Unemployment</span>
            <b className="num">{e.unemployment[1].toFixed(1)}%</b>
            <Delta v={e.unemployment[1] - e.unemployment[0]} goodUp={false} />
          </div>
          <div className="qkv">
            <span>Budget</span>
            <b className="num">{e.budget[1].toFixed(1)}% of GDP</b>
            <Delta v={e.budget[1] - e.budget[0]} />
          </div>
        </div>,
      ]}
    />
  );
}

function Person({ g, id, label, value, delta, jur }: { g: GameState; id: string; label: string; value: number; delta: number; jur?: JurId }) {
  const p = g.people[id];
  if (!p) return <p className="qsub">Vacant</p>;
  const c = partyColor(g, p.party);
  return (
    <div className="qperson" data-noloc={jur ? '' : undefined}>
      <span className="qavatar" style={{ background: c }}>
        <Avatar spec={p.avatar} party={c} size={84} rounded="circle" />
      </span>
      <div>
        <span className="qsub">{jur && <Kicker jur={jur} />} {label}</span>
        <b className="qname">{fullName(p)}</b>
        <div className="qline">
          <b className="qhuge num">{Math.round(value)}%</b>
          <Delta v={delta} digits={0} />
        </div>
      </div>
    </div>
  );
}

/** Better Prime Minister / Better Premier: the two leaders head to head. */
export function HeadToHead({ sd }: { sd: Side }) {
  const a = sd.approval!;
  const now = preferredLeader(a.pm[1], a.opp[1]);
  const was = preferredLeader(a.pm[0], a.opp[0]);
  const pm = sd.world.people[a.pmId];
  const op = sd.world.people[a.oppId];
  const title = sd.jur === 'federal' || sd.jur === 'nz' || sd.jur === 'ca' ? 'Preferred Prime Minister' : 'Preferred Premier';
  const one = (p: typeof pm, v: number, dv: number, role: string) => {
    if (!p) return <div className="qh2h-side"><span className="qsub">Vacant</span></div>;
    const c = partyColor(sd.world, p.party);
    return (
      <div className="qh2h-side">
        <span className="qavatar sm" style={{ background: c }}>
          <Avatar spec={p.avatar} party={c} size={56} rounded="circle" />
        </span>
        <b className="qname">{fullName(p)}</b>
        <span className="tiny muted">{role}</span>
        <div className="qline">
          <b className="qbig num" style={{ color: c }}>{Math.round(v)}%</b>
          <Delta v={dv} digits={0} />
        </div>
      </div>
    );
  };
  return (
    <div className="qh2h" data-noloc>
      <span className="qsub"><Kicker jur={sd.jur} /> {title}</span>
      <div className="qh2h-pair">
        {one(pm, now.pm, now.pm - was.pm, LEADER[sd.jur][0])}
        <span className="qh2h-vs">v</span>
        {one(op, now.opp, now.opp - was.opp, LEADER[sd.jur][1])}
      </div>
      <div className="qh2h-bar">
        <span style={{ width: `${now.pm}%`, background: pm ? partyColor(sd.world, pm.party) : '#999' }} />
        <span style={{ width: `${now.undecided}%`, background: 'var(--line, #d6dbd8)' }} />
        <span style={{ width: `${now.opp}%`, background: op ? partyColor(sd.world, op.party) : '#999' }} />
      </div>
      <span className="tiny muted">Undecided {Math.round(now.undecided)}%</span>
      {sd.jur === 'nz' &&
        (() => {
          // New Zealand's preferred Prime Minister polls name every party leader
          const all = preferredAllLeaders(sd.world);
          if (all.rows.length <= 2) return null;
          return (
            <div className="qallpref">
              <span className="tiny muted">With every party leader polled</span>
              {all.rows.map((r) => (
                <div key={r.id} className="qallpref-row">
                  <i style={{ background: partyColor(sd.world, r.party) }} />
                  <span>{fullName(sd.world.people[r.id])}</span>
                  <small>{sd.world.parties[r.party]?.short}</small>
                  <b className="num">{Math.round(r.share)}%</b>
                </div>
              ))}
            </div>
          );
        })()}
    </div>
  );
}

/** A minor party leader's approval, read from how their party is polling and how good they are. */
function minorApproval(p: { quality: number } | undefined, primary: number) {
  return Math.max(12, Math.min(62, 30 + (primary - 10) * 1.1 + ((p?.quality ?? 5) - 5) * 2));
}

type LeaderRow = { id: string; role: string; party: string; v: [number, number]; major: boolean };
/** Everyone leading a party in a parliament: the two big leaders, and any party polling over 10%. */
function leadersOf(sd: Side): LeaderRow[] {
  const a = sd.approval!;
  const head = LEADER[sd.jur]?.[0] ?? 'Leader';
  const opp = (LEADER[sd.jur]?.[1] ?? 'Opposition Leader').replace(/ \(.*\)/, '');
  const rows: LeaderRow[] = [];
  const pm = sd.world.people[a.pmId];
  const op = sd.world.people[a.oppId];
  if (pm) rows.push({ id: pm.id, role: head, party: pm.party, v: a.pm, major: true });
  if (op) rows.push({ id: op.id, role: opp, party: op.party, v: a.opp, major: true });
  const blocParty: Partial<Record<PollBloc, string[]>> = { GRN: ['GRN'], ONP: ['ONP'], COAL: ['NAT'] };
  // New Zealand: every party leader in the House (or polling 3% or more), each party polled in its own right
  const nz = sd.jur === 'nz';
  for (const pr of [...sd.primary].sort((x, y) => y.after - x.after)) {
    const inHouse = nz && Object.values(sd.world.seats).some((x) => x.holder === pr.bloc);
    if (nz ? pr.after < 3 && pr.before < 3 && !inHouse : pr.after < 10 && pr.before < 10) continue;
    for (const party of nz ? (['ALP', 'COAL', 'IND', 'OTH'].includes(pr.bloc) ? [] : [pr.bloc]) : blocParty[pr.bloc] ?? []) {
      const id = sd.world.leaders[party];
      const person = sd.world.people[id ?? ''];
      if (!person || rows.some((r) => r.id === person.id)) continue;
      const isNat = party === 'NAT';
      // the Nationals only count when they are a sizeable force on their own
      const share = isNat ? Object.values(sd.world.seats).filter((x) => x.holder === 'NAT').length / Math.max(1, Object.keys(sd.world.seats).length) * 100 : pr.after;
      if (isNat && share < 8) continue;
      rows.push({ id: person.id, role: `${sd.world.parties[party]?.short ?? party} Leader`, party, v: [minorApproval(person, isNat ? share : pr.before), minorApproval(person, isNat ? share : pr.after)], major: false });
    }
  }
  return rows;
}

function LeaderRowView({ sd, row }: { sd: Side; row: LeaderRow }) {
  const p = sd.world.people[row.id];
  const c = p ? partyColor(sd.world, p.party) : '#999';
  return (
    <div className="qlt-row">
      <span className="qlt-av" style={{ background: c }}>{p && <Avatar spec={p.avatar} party={c} size={24} rounded="circle" />}</span>
      <span className="qlt-name">
        <b>{p ? fullName(p) : 'Vacant'}</b>
        <small>{row.role}</small>
      </span>
      <span className="qlt-bar"><i style={{ width: `${row.v[1]}%`, background: c }} /></span>
      <b className="qlt-v num">{Math.round(row.v[1])}%</b>
      <span className="qlt-d"><Delta v={row.v[1] - row.v[0]} digits={0} /></span>
    </div>
  );
}

/** Every leader in view, one straight row each: approval and the change over the quarter. */
function LeaderTable({ all }: { all: Side[] }) {
  return (
    <div className="qlt" data-noloc>
      <span className="qsub">Leader Approval</span>
      {all.map((sd) => (
        <div key={sd.jur} className="qlt-group">
          <Kicker jur={sd.jur} />
          {leadersOf(sd).map((row) => <LeaderRowView key={row.id} sd={sd} row={row} />)}
        </div>
      ))}
    </div>
  );
}

/** Preferred leader: the head to head, with any other party leader taking a share of it. */
function preferredAll(sd: Side, k: 0 | 1) {
  const a = sd.approval!;
  const base = preferredLeader(a.pm[k], a.opp[k]);
  const rows = leadersOf(sd);
  const minors = rows.filter((r) => !r.major).map((r) => ({ id: r.id, share: Math.max(2, r.v[k] * 0.16) }));
  const take = minors.reduce((x, m) => x + m.share, 0);
  // the others draw from the undecided first, then evenly from the big two
  const fromUnd = Math.min(base.undecided - 4, take * 0.6);
  const rest = take - Math.max(0, fromUnd);
  const out: Record<string, number> = {};
  if (rows[0]) out[rows[0].id] = base.pm - rest / 2;
  if (rows[1]) out[rows[1].id] = base.opp - rest / 2;
  for (const m of minors) out[m.id] = m.share;
  return { shares: out, undecided: base.undecided - Math.max(0, fromUnd) };
}

/** Better Prime Minister / Better Premier, one straight row per parliament. */
function PreferredTable({ all }: { all: Side[] }) {
  return (
    <div className="qpt" data-noloc>
      <span className="qsub">Preferred Leader</span>
      {all.map((sd) => {
        const now = preferredAll(sd, 1);
        const was = preferredAll(sd, 0);
        const rows = leadersOf(sd);
        return (
          <div key={sd.jur} className="qpt-group">
            <div className="qpt-top">
              <Kicker jur={sd.jur} />
              <span className="tiny muted">{sd.jur === 'federal' || sd.jur === 'nz' || sd.jur === 'ca' ? 'Preferred Prime Minister' : 'Preferred Premier'} · undecided {Math.round(now.undecided)}%</span>
            </div>
            <span className="qpt-bar wide">
              {rows.map((r) => {
                const p = sd.world.people[r.id];
                return <i key={r.id} style={{ width: `${now.shares[r.id] ?? 0}%`, background: p ? partyColor(sd.world, p.party) : '#999' }} title={p ? fullName(p) : ''} />;
              })}
              <i style={{ width: `${now.undecided}%`, background: 'var(--line, #d6dbd8)' }} />
            </span>
            {rows.map((r) => {
              const p = sd.world.people[r.id];
              const c = p ? partyColor(sd.world, p.party) : '#999';
              const v = now.shares[r.id] ?? 0;
              return (
                <div key={r.id} className="qpt-line">
                  <span className="qdot" style={{ background: c }} />
                  <span className="qpt-name">{p ? fullName(p) : 'Vacant'} <small>{r.role}</small></span>
                  <b className="qpt-v num" style={{ color: c }}>{Math.round(v)}%</b>
                  <span className="qpt-d"><Delta v={v - (was.shares[r.id] ?? v)} digits={0} /></span>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/** The classic head to head: Premier or Prime Minister against the Opposition Leader. */
function HeadToHeadTable({ all }: { all: Side[] }) {
  return (
    <div className="qpt" data-noloc>
      <span className="qsub">Head to Head</span>
      {all.map((sd) => {
        const a = sd.approval!;
        const now = preferredLeader(a.pm[1], a.opp[1]);
        const was = preferredLeader(a.pm[0], a.opp[0]);
        const pm = sd.world.people[a.pmId];
        const op = sd.world.people[a.oppId];
        const pc = pm ? partyColor(sd.world, pm.party) : '#999';
        const oc = op ? partyColor(sd.world, op.party) : '#999';
        return (
          <div key={sd.jur} className="qpt-group">
            <div className="qpt-top">
              <Kicker jur={sd.jur} />
              <span className="tiny muted">{sd.jur === 'federal' || sd.jur === 'nz' ? 'Better Prime Minister' : 'Better Premier'} · undecided {Math.round(now.undecided)}%</span>
            </div>
            <div className="qpt-row">
              <span className="qpt-name">{pm ? fullName(pm) : 'Vacant'}</span>
              <b className="qpt-v num" style={{ color: pc }}>{Math.round(now.pm)}%</b>
              <span className="qpt-d"><Delta v={now.pm - was.pm} digits={0} /></span>
              <span className="qpt-bar">
                <i style={{ width: `${now.pm}%`, background: pc }} />
                <i style={{ width: `${now.undecided}%`, background: 'var(--line, #d6dbd8)' }} />
                <i style={{ width: `${now.opp}%`, background: oc }} />
              </span>
              <span className="qpt-d r"><Delta v={now.opp - was.opp} digits={0} /></span>
              <b className="qpt-v num r" style={{ color: oc }}>{Math.round(now.opp)}%</b>
              <span className="qpt-name r">{op ? fullName(op) : 'Vacant'}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** How secure each leader is: plotting, unity and the stage any plot has reached. */
function StabilityTable({ all }: { all: Side[] }) {
  return (
    <div className="qlt" data-noloc>
      <span className="qsub">Leadership Stability</span>
      {all.map((sd) => (
        <div key={sd.jur} className="qlt-group">
          <Kicker jur={sd.jur} />
          {['ALP', 'LIB', 'NAT', 'GRN'].map((key) => {
            const leader = sd.world.people[sd.world.leaders[key]];
            if (!leader || !sd.world.parties[key]) return null;
            const stab = leadershipStability(sd.world, key);
            const st = plotStatus(sd.world, key);
            const c = partyColor(sd.world, leader.party);
            const col = stab < 40 ? 'var(--bad, #c0392b)' : stab < 65 ? '#d9a514' : c;
            return (
              <div key={key} className="qlt-row">
                <span className="qlt-av" style={{ background: c }}><Avatar spec={leader.avatar} party={c} size={24} rounded="circle" /></span>
                <span className="qlt-name">
                  <b>{fullName(leader)}</b>
                  <small>{sd.world.parties[key]?.short} · {st.label}</small>
                </span>
                <span className="qlt-bar"><i style={{ width: `${stab}%`, background: col }} /></span>
                <b className="qlt-v num">{stab}</b>
                <span className="qlt-d" />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** The most popular politicians who are not party leaders: senior ministers and shadows, mostly. */
function Popular({ all }: { all: Side[] }) {
  const score = (sd: Side, id: string) => {
    const p = sd.world.people[id];
    if (!p) return 0;
    const prominence = p.office ? (/Treasurer|Deputy|Foreign|Health|Attorney/.test(p.office) ? 8 : 4) : p.portfolio ? 5 : 0;
    const known = Math.min(10, (new Date(sd.world.date).getUTCFullYear() - (p.firstElected ?? 2024)) * 0.8);
    // a steady, name-based wobble so the list does not shuffle every quarter
    const wob = ((p.id.charCodeAt(p.id.length - 1) * 7) % 9) - 4;
    return Math.max(15, Math.min(56, 16 + p.quality * 2.4 + prominence + known * 0.8 + wob));
  };
  return (
    <div className="qlt" data-noloc>
      <span className="qsub">Most Popular Politicians (excluding leaders)</span>
      {all.map((sd) => {
        const leaders = new Set(Object.values(sd.world.leaders));
        const list = Object.values(sd.world.people)
          .filter((p) => p.alive && !p.retired && p.kind === 'politician' && p.seatId && sd.world.seats[p.seatId]?.memberId === p.id && !leaders.has(p.id) && !p.isPlayer)
          .map((p) => ({ p, v: score(sd, p.id) }))
          .sort((x, y) => y.v - x.v)
          .slice(0, 4);
        return (
          <div key={sd.jur} className="qlt-group">
            <Kicker jur={sd.jur} />
            {list.map(({ p, v }) => {
              const c = partyColor(sd.world, p.party);
              return (
                <div key={p.id} className="qlt-row">
                  <span className="qlt-av" style={{ background: c }}><Avatar spec={p.avatar} party={c} size={24} rounded="circle" /></span>
                  <span className="qlt-name">
                    <b>{fullName(p)}</b>
                    <small>{p.office ?? (p.portfolio ? `Shadow ${p.portfolio}` : `${sd.world.parties[p.party]?.short ?? p.party} MP`)}</small>
                  </span>
                  <span className="qlt-bar"><i style={{ width: `${v}%`, background: c }} /></span>
                  <b className="qlt-v num">{Math.round(v)}%</b>
                  <span className="qlt-d" />
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/** Your standing at the three levels: your electorate, your state and the nation. */
function YouPage({ g, r }: { g: GameState; r: QR }) {
  const me = g.people[g.player.personId];
  const c = partyColor(g, me.party);
  const lv = r.player.levels;
  const rows: [string, [number, number]][] = lv
    ? [
        ['Electorate', lv.electorate],
        [g.settings.jurisdiction && g.settings.jurisdiction !== 'federal' ? 'State' : 'National', g.settings.jurisdiction && g.settings.jurisdiction !== 'federal' ? lv.state : lv.national],
        [g.settings.jurisdiction && g.settings.jurisdiction !== 'federal' ? 'National' : 'State', g.settings.jurisdiction && g.settings.jurisdiction !== 'federal' ? lv.national : lv.state],
      ]
    : [['Popularity', r.player.popularity]];
  return (
    <div className="qlt" data-noloc>
      <div className="row" style={{ gap: 10 }}>
        <span className="qavatar sm" style={{ background: c }}><Avatar spec={me.avatar} party={c} size={44} rounded="circle" /></span>
        <div>
          <span className="qsub">Your Popularity</span>
          <b className="qname">{fullName(me)}</b>
        </div>
      </div>
      {rows.map(([k, v]) => (
        <div key={k} className="qlt-row you">
          <span />
          <span className="qlt-name"><b>{k}</b></span>
          <span className="qlt-bar"><i style={{ width: `${Math.min(100, v[1])}%`, background: c }} /></span>
          <b className="qlt-v num">{Math.round(Math.min(100, v[1]))}%</b>
          <span className="qlt-d"><Delta v={Math.min(100, v[1]) - Math.min(100, v[0])} digits={0} /></span>
        </div>
      ))}
      <span className="tiny muted">Electorate popularity comes from local work: doorknocking, barbecues, mobile offices. State and national popularity is how the wider public sees you (as a leader, your approval).</span>
    </div>
  );
}

function Approval({ g, r, view }: { g: GameState; r: QR; view: 'all' | Jur }) {
  const me = g.player.personId;
  const acts = Object.entries(r.activity ?? {}).sort((a, b) => b[1] - a[1]);
  const all = sides(g, r).filter((sd) => sd.approval && (view === 'all' || sd.jur === view));
  const pages: ReactNode[] = [];
  if (all.length) pages.push(<LeaderTable key="lt" all={all} />, <HeadToHeadTable key="hh" all={all} />, <PreferredTable key="pt" all={all} />, <StabilityTable key="st" all={all} />, <Popular key="pp" all={all} />);
  pages.push(<YouPage key="me" g={g} r={r} />);
  pages.push(
    <div key="act" className="qact">
      <span className="qsub">Your Quarter</span>
      <div className="qkv">
        <span>Political Capital</span>
        <b className="num">{r.player.pc[1]}</b>
        <Delta v={r.player.pc[1] - r.player.pc[0]} digits={0} />
      </div>
      {acts.length === 0 ? (
        <p className="qsub">No actions taken.</p>
      ) : (
        acts.slice(0, 5).map(([id, n]) => (
          <div key={id} className="qkv">
            <span>{ACTIONS.find((a) => a.id === id)?.name ?? id}</span>
            <b className="num">×{n}</b>
            <span />
          </div>
        ))
      )}
    </div>,
  );
  return <Card title="Leaders" pages={pages} className="qcard-wide" />;
}

function BigStory({ g, r }: { g: GameState; r: QR }) {
  const b = r.bigStory;
  const p = b?.personId ? g.people[b.personId] : undefined;
  const scandals = r.scandals.slice(0, 4);
  const pages: ReactNode[] = [
    b ? (
      <div key="b" className="qperson story">
        {p && (
          <span className="qavatar" style={{ background: partyColor(g, p.party) }}>
            <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={56} rounded="circle" />
          </span>
        )}
        <div>
          <b className="qstory">{b.title}</b>
          <span className="qsub">{p ? `${p.office ?? fullName(p)}${p.seatId ? ` • ${SEAT_BY_ID[p.seatId]?.name}` : ''}` : b.sub}</span>
        </div>
      </div>
    ) : (
      <p key="n" className="qsub">A quiet quarter in Canberra.</p>
    ),
  ];
  if (scandals.length) pages.push(<div key="s" className="qlist"><span className="qsub">Scandals</span>{scandals.map((t, i) => <div key={i} className="small">{t}</div>)}</div>);
  if (r.leadership.length) pages.push(<div key="l" className="qlist"><span className="qsub">Leadership</span>{r.leadership.slice(0, 4).map((t, i) => <div key={i} className="small">{t}</div>)}</div>);
  if (r.elections.length) pages.push(<div key="e" className="qlist"><span className="qsub">Elections</span>{r.elections.map((id) => <div key={id} className="small">{g.elections.find((e) => e.id === id)?.label}</div>)}</div>);
  return <Card title="The Big Story" pages={pages} className="qcard-strip" />;
}

function Votes({ g, r }: { g: GameState; r: QR }) {
  const votes = r.votes ?? [];
  const passed = votes.filter((v) => v.passed).length;
  const pages: ReactNode[] = [
    <div key="sum" className="qtiles">
      {[
        [votes.length, 'Divisions'],
        [passed, 'Passed'],
        [votes.length - passed, 'Defeated'],
        [r.govDefeats ?? 0, 'Government defeats'],
      ].map(([v, k]) => (
        <div key={k as string} className="qtile">
          <b className="num">{v as number}</b>
          <span>{k as string}</span>
        </div>
      ))}
      {(r.bills.introduced.length > 0 || r.bills.passed.length > 0) && (
        <span className="qsub qfull">
          {r.bills.introduced.length} bill{r.bills.introduced.length === 1 ? '' : 's'} introduced · {r.bills.passed.length} became law
        </span>
      )}
    </div>,
    ...votes.slice(0, 6).map((v) => (
      <div key={v.id} className="qvote">
        <b className="qvote-title">{v.title}</b>
        <span className="qsub">House of Representatives · {fmtDate(v.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        <div className="qvote-nums">
          <div>
            <b className="qhuge num" style={{ color: 'var(--good)' }}>{v.ayes}</b>
            <span className="qsub">Ayes</span>
          </div>
          <span className={`qpill ${v.passed ? 'good' : 'bad'}`}>{v.passed ? 'Passed' : 'Defeated'}</span>
          <div style={{ textAlign: 'right' }}>
            <b className="qhuge num" style={{ color: 'var(--bad)' }}>{v.noes}</b>
            <span className="qsub">Noes</span>
          </div>
        </div>
        <div className="qvote-bar">
          <span style={{ width: `${(v.ayes / (v.ayes + v.noes || 1)) * 100}%` }} />
          <i />
        </div>
        <span className="qsub">{v.myVote ? <>You voted <b>{v.myVote}</b></> : 'You were not in the House'}</span>
      </div>
    )),
  ];
  return <Card title="Voting Outcomes" pages={pages} />;
}

function ComingUp({ g, r }: { g: GameState; r: QR }) {
  const items = (r.comingUp ?? []).filter((x) => daysUntil(g, x.date) >= 0).slice(0, 6);
  const page = items.length ? (
    <div className="qcoming" key="c">
      {items.map((x) => (
        <div key={x.label + x.date} className="qcoming-row">
          <b className="num">{fmtDate(x.date, { day: 'numeric', month: 'short' })}</b>
          <span>{x.label.replace(/^By-election: (.+)$/, (_, id) => `By-election: ${SEAT_BY_ID[id]?.name ?? id}`)}</span>
          <small className="num">{daysUntil(g, x.date)}d</small>
        </div>
      ))}
    </div>
  ) : (
    <p key="n" className="qsub">Nothing scheduled.</p>
  );
  return <Card title="Coming Up" pages={[page]} />;
}
