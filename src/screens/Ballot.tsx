// Polling day: the player fills in their own House of Representatives ballot paper.
// Modelled on the AEC's green House ballot: full preferential, every box numbered.
import { JUR } from '../engine/jur';
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { LogoMark } from '../ui/Logo';
import { partyColor } from '../ui/common';
import { abbr } from '../ui/SeatCard';
import { SEAT_BY_ID, STATE_NAMES, modelPrimaries } from '../engine/model';
import { htvOrder } from '../engine/preferential';
import { Avatar } from '../ui/Avatar';
import type { GameState, Person } from '../engine/types';
import { addHistory } from '../engine/people';
import { fmtDate } from '../engine/setup';

function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function BallotScreen() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const me = g.people[g.player.personId];
  const seatId = me.seatId ?? Object.keys(g.seats)[0];
  const d = SEAT_BY_ID[seatId];
  const date = g.night?.date ?? g.electionDate;
  // the ballot draw: a fixed random order for this seat and election
  const cands = useMemo(() => {
    const list = Object.entries(g.seats[seatId].candidates)
      .map(([party, id]) => ({ party, person: g.people[id] }))
      .filter((c) => c.person);
    return list.sort((a, b) => hash(date + a.person.id) - hash(date + b.person.id));
  }, [seatId, date]);
  const n = cands.length;
  const [nums, setNums] = useState<Record<string, number>>({});
  const [cast, setCast] = useState(false);
  const used = new Set(Object.values(nums));
  const nextNum = () => {
    for (let i = 1; i <= n; i++) if (!used.has(i)) return i;
    return 0;
  };
  // NSW: optional preferential voting, so a single 1 is formal (any further numbers must run on from it)
  const k = Object.keys(nums).length;
  // Hare-Clark: number at least as many boxes as there are members to elect
  // first past the post: one mark for one candidate
  const fptp = !!JUR.fptp;
  const need = JUR.nsw || fptp ? 1 : JUR.hareClark ? Math.min(n, JUR.hareClark) : n;
  const complete = k >= need && Array.from({ length: k }, (_, i) => i + 1).every((x) => used.has(x));
  const click = (id: string) => {
    if (cast) return;
    if (nums[id]) {
      const { [id]: _, ...rest } = nums;
      setNums(rest);
    } else if (fptp) {
      setNums({ [id]: 1 });
    } else {
      const k = nextNum();
      if (k) setNums({ ...nums, [id]: k });
    }
  };
  const typed = (id: string, key: string) => {
    if (cast) return;
    const v = parseInt(key, 10);
    if (!v || v > n || (fptp && v !== 1)) return;
    const rest = Object.fromEntries(Object.entries(nums).filter(([k, x]) => k !== id && x !== v));
    setNums({ ...rest, [id]: v });
  };
  const castVote = () => {
    setCast(true);
    const first = cands.find((c) => nums[c.person.id] === 1);
    setTimeout(() => {
      act((s) => {
        s.flags.voted = date;
        s.flags.myFirstPref = first?.party ?? '';
        addHistory(s.people[s.player.personId], date, `Voted in the ${JUR.state ? 'District' : 'Division'} of ${d.name}`);
      });
    }, 1700);
  };
  /** A party's how-to-vote order: their candidate first, then the others in ideological tiers. */
  const htv = (from: string): Record<string, number> => {
    const own = cands.find((c) => c.party === from);
    const rest = cands.filter((c) => c !== own);
    const ranked = htvOrder(from, rest.map((c) => c.party), (p) => g.parties[p], g.deals);
    let order = [...(own ? [own] : []), ...ranked.map((p) => rest.find((c) => c.party === p)!)];
    // NSW how-to-votes: the major parties say "just vote 1"; others suggest a few preferences
    if (JUR.nsw) order = order.slice(0, ['ALP', 'LIB', 'NAT'].includes(from) ? 1 : 3);
    return Object.fromEntries(order.map((c, i) => [c.person.id, i + 1]));
  };
  const quickVote = () => {
    if (!cast) setNums(htv(me.party in g.parties || me.party === 'IND' ? me.party : cands[0].party));
  };
  // cards run in a U around the ballot, from the top left down, along the bottom and
  // up to the top right, in order of polling in the seat (largest first)
  const cards = useMemo(() => {
    const poll = modelPrimaries(g, seatId);
    return [...cands].sort((a, b) => (poll[b.party] ?? 0) - (poll[a.party] ?? 0));
  }, [cands]);
  // Canada has no how-to-vote cards: a cross in one circle
  const nL = JUR.canada ? 0 : Math.ceil(cards.length / 3);
  const nR = JUR.canada ? 0 : Math.min(nL, cards.length - nL);
  const left = cards.slice(0, nL);
  const bottom = JUR.canada ? [] : cards.slice(nL, cards.length - nR);
  const right = cards.slice(cards.length - nR).reverse();
  // overlap the side piles so they end roughly level with the bottom of the ballot
  const cardH = 330 + 20 * cards.length;
  const ballotH = 330 + 52 * cards.length;
  const step = nL > 1 ? Math.max(110, Math.min(230, (ballotH - cardH) / (nL - 1))) : 0;
  const colStyle = { ['--htv-overlap' as string]: `${-(cardH - step)}px` };
  const card = (c: (typeof cands)[number], i: number) => (
    <HtvCard key={c.person.id} g={g} c={c} i={i} cands={cands} order={htv(c.party)} partyLabel={party(c.party)} seatName={d.name} onUse={() => !cast && setNums(htv(c.party))} />
  );
  const party = (p: string) => (p === 'IND' ? 'INDEPENDENT' : g.parties[p]?.name.toUpperCase() ?? p);

  return (
    <div className="ballot-screen">
      <div className="ballot-intro">
        <LogoMark size={64} />
        <div>
          <div className="tiny muted">{fmtDate(date)} · Polling day</div>
          <h1>Cast Your Vote</h1>
          <p className="small">
            You are enrolled in {d.electorate ?? d.name}. {fptp ? 'Put a cross next to one candidate. Whoever has the most votes in the seat wins.' : JUR.nsw ? 'Put 1 next to your first choice. You can number as many other boxes as you like, or none.' : JUR.hareClark ? `Number at least ${need} boxes from 1 in the order of your choice (Hare-Clark: ${JUR.hareClark} members are elected here). You can go on numbering if you like.` : `Number every box from 1 to ${n} in the order of your choice.`}{fptp ? ' Click a box to mark it; click it again to clear it.' : ' Click a box to give it the next number, click it again to clear it, or type a number while a box is selected.'}
          </p>
        </div>
      </div>
      <div className="ballot-booth">
      <div className="htv-col left" style={colStyle} aria-label="How-to-vote cards">{left.map((c, i) => card(c, i))}</div>
      <div className={`ballot-wrap ${cast ? 'cast' : ''}`}>
        <div className="ballot-paper" aria-label={`House of Representatives ballot paper, Division of ${d.name}`}>
          <div className="bp-head">
            <div>
              <div className="bp-house">House of Representatives</div>
              <div className="bp-sub">Ballot Paper</div>
            </div>
            <div className="bp-stamp" aria-hidden="true">
              <span>Official</span>
              <span>Use Only</span>
            </div>
          </div>
          <div className="bp-state">{STATE_NAMES[d.state]}</div>
          <div className="bp-division">{JUR.hareClark ? `${JUR.id === 'tas' ? 'Division' : 'Electorate'} of ${d.electorate}` : `${JUR.state && JUR.id !== 'nt' ? 'Electoral District' : 'Electoral Division'} of ${d.name}`}</div>
          <div className="bp-instr">{fptp ? 'Vote for one candidate only by putting a cross in the box next to your choice' : JUR.hareClark ? `Number at least ${need} boxes from 1 in the order of your choice` : JUR.nsw ? 'Place the number 1 in the box next to the candidate of your choice. You may show more preferences by numbering other boxes' : `Number the boxes from 1 to ${n} in the order of your choice`}</div>
          <ol className="bp-list">
            {cands.map((c) => {
              const v = nums[c.person.id];
              return (
                <li key={c.person.id} className="bp-row">
                  <span className="bp-logo" style={c.party === 'IND' ? undefined : { background: partyColor(g, c.party) }} aria-hidden="true">
                    {c.party === 'IND' ? '' : abbr(g, c.party)}
                  </span>
                  <button
                    className={`bp-box ${v ? 'filled' : ''}`}
                    onClick={() => click(c.person.id)}
                    onKeyDown={(e) => {
                      if (/^[0-9]$/.test(e.key)) typed(c.person.id, e.key);
                      if (e.key === 'Backspace' || e.key === 'Delete') click(c.person.id);
                    }}
                    aria-label={`Preference for ${c.person.first} ${c.person.last}${v ? `: ${v}` : ''}`}
                  >
                    {v ? <span className="bp-num">{fptp ? '✕' : v}</span> : null}
                  </button>
                  <span className="bp-name">
                    <span>
                      <b>{c.person.last.toUpperCase()}</b>, {c.person.first}
                    </span>
                    <span className="bp-party">{party(c.party)}</span>
                  </span>
                  {c.person.isPlayer && <span className="bp-you">You</span>}
                </li>
              );
            })}
          </ol>
          <div className="bp-foot">{fptp ? 'Remember... mark one box only' : JUR.hareClark ? `Remember... number at least ${need} boxes` : JUR.nsw ? 'Remember... a 1 on its own is a formal vote' : 'Remember... number every box to make your vote count'}</div>
        </div>
        <div className="ballot-box" aria-hidden="true">
          <LogoMark size={150} />
        </div>
      </div>
      <div className="htv-col right" style={colStyle}>{right.map((c, i) => card(c, i))}</div>
      {bottom.length > 0 && <div className="htv-row">{bottom.map((c, i) => card(c, i))}</div>}
      </div>
      <div className="ballot-actions">
        <span className={`small ${complete ? '' : 'muted'}`}>{complete ? (fptp ? 'One box marked: your vote is formal.' : (JUR.nsw || JUR.hareClark) && k < n ? `${k === 1 ? 'Just a 1' : `${k} boxes numbered`}: your vote is formal.` : 'Every box is numbered. Your vote is formal.') : fptp ? 'No box marked yet' : `${Object.keys(nums).length} of ${n} boxes numbered`}</span>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" onClick={quickVote} disabled={cast} title="Number every box in your party's how-to-vote order">
            Quick Vote
          </button>
          <button className="btn" onClick={() => setNums({})} disabled={cast || !Object.keys(nums).length}>
            Start Again
          </button>
          <button className="btn primary lg" disabled={!complete || cast} onClick={castVote}>
            {cast ? 'Your Vote Is in the Box' : 'Place In The Ballot Box'}
          </button>
        </div>
      </div>
    </div>
  );
}

type BallotCand = { party: string; person: Person };

const SLOGANS: Record<string, string> = {
  ALP: 'Building a better future, together',
  LIB: 'Getting the country back on track',
  LNP: 'Getting Queensland back on track',
  NAT: 'Standing up for the regions',
  GRN: 'Change starts with your vote',
  ONP: 'Putting Australians first',
  IND: 'A strong, independent local voice',
};
const AUTH: Record<string, string> = { ALP: 'Canberra', LIB: 'Barton', NAT: 'Barton', LNP: 'Brisbane', GRN: 'Canberra', ONP: 'Brisbane' };

/** A how-to-vote card in the game's own type and colours, one for every candidate. */
function HtvCard({ g, c, i, cands, order, partyLabel, seatName, onUse }: { g: GameState; c: BallotCand; i: number; cands: BallotCand[]; order: Record<string, number>; partyLabel: string; seatName: string; onUse: () => void }) {
  const col = c.party === 'IND' ? '#1fa59a' : partyColor(g, c.party);
  const rot = ((hash(c.person.id) % 11) - 5) * 0.8;
  const shift = (hash(c.person.id + 'x') % 30) - 15;
  const pName = c.party === 'IND' ? 'Independent' : g.parties[c.party]?.name ?? partyLabel;
  const short = c.party === 'IND' ? 'IND' : g.parties[c.party]?.short ?? c.party;
  const auth = c.party === 'IND' ? `${c.person.first} ${c.person.last}, ${seatName}` : `${pName}, ${AUTH[c.party] ?? 'Canberra'}`;
  const ranked = [...cands];
  return (
    <button
      className="htv"
      style={{ ['--htv' as string]: col, transform: `translateX(${shift}px) rotate(${rot}deg)`, zIndex: 1 + i }}
      onClick={onUse}
      title={`Follow the ${pName} how-to-vote card`}
    >
      <span className="htv-band">
        <span className="htv-party">{pName}</span>
        <span className="htv-kicker">How to vote</span>
      </span>
      <span className="htv-hero">
        <Avatar spec={c.person.avatar} party={col} size={58} rounded="circle" ring={col} />
        <span className="htv-who">
          <span className="htv-first">{c.person.first}</span>
          <span className="htv-last">{c.person.last.toUpperCase()}</span>
          <span className="htv-for">for {seatName}</span>
        </span>
      </span>
      <span className="htv-callout">
        Vote <span className="htv-one">1</span> {c.party === 'IND' ? c.person.last.toUpperCase() : short}
      </span>
      <span className="htv-slogan">{SLOGANS[c.party] ?? (JUR.state ? `Your local voice in ${JUR.street}` : 'Your local voice in Canberra')}</span>
      <span className="htv-step">
        <b>House of Representatives</b>
        <span>{JUR.nsw ? (Object.keys(order).length <= 1 ? 'Just vote 1' : 'Number these boxes in the order shown') : 'Number every box in the order shown'}</span>
      </span>
      <span className="htv-mini">
        {ranked.map((x) => (
          <span key={x.person.id} className={x === c ? 'me' : ''}>
            <i>{order[x.person.id] ?? ''}</i>
            <span className="htv-mini-name">
              <b>{x.person.last.toUpperCase()}</b>, {x.person.first}
            </span>
            <span className="htv-mini-party" style={{ color: x.party === 'IND' ? '#1fa59a' : partyColor(g, x.party) }}>
              {abbr(g, x.party)}
            </span>
          </span>
        ))}
      </span>
      {!JUR.unicameral && <span className="htv-step senate">
        <b>Senate</b>
        <span>{JUR.state ? `Vote 1 ${c.party === 'IND' ? 'for your choice' : short} above the line. You may number more boxes if you wish` : c.party === 'IND' ? 'Number at least 6 boxes above the line, in your own order' : `Vote 1 ${short} above the line, then number at least 5 more`}</span>
      </span>}
      <span className="htv-auth">Authorised by {auth}.</span>
    </button>
  );
}
