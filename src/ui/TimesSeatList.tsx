// The Elected Times seat tracker (under the results map), the polling-place map on a seat's page, and
// the seat's facts and past winners. All in the Times' own style: white, hairlines, party colours.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSticky } from './useSticky';
import { Avatar } from './Avatar';
import { partyColor } from './common';
import { abbr } from './SeatCard';
import { mixHex } from './TimesParts';
import { GEO } from './GeoMap';
import { SeatLocator, orientPair } from '../screens/ElectionNight';
import { hasSpots, realAddress, realCoord, realSpot } from '../engine/realBooths';
import { SeatTip } from './TimesParts';
import { StreetMap, type MapTheme, type StreetBooth } from './StreetMap';
import BOOTH_GEO from '../data/boothGeo.json';
import { fullName } from '../engine/people';
import { JUR, seatKind } from '../engine/jur';
import { SEAT_BY_ID, SEATS } from '../engine/model';
import { seatShares, VOTER_TYPES } from '../engine/voterTypes';
import { tcpLeadVotes, type TSeat, type TimesData } from './timesData';
import type { GameState, NightBooth, SeatData } from '../engine/types';

const short = (g: GameState, k?: string) => (!k ? '' : k === 'IND' ? 'IND' : abbr(g, k));
const pname = (g: GameState, k?: string) => (!k ? '' : k === 'IND' ? 'Independent' : (g.parties[k]?.name ?? k));
const pword = (g: GameState, k?: string) => (!k ? '' : k === 'IND' ? 'Independent' : (g.parties[k]?.short ?? k));
const isCalled = (s: TSeat) => s.status === 'called' || s.status === 'won';
const inDoubt = (s: TSeat) => s.status === 'leading' || s.status === 'tooClose' || s.status === 'likely';

/** The seat's two status tags, as the Elected count classifies it. */
function tags(g: GameState, s: TSeat): { text: string; party?: string; solid: boolean }[] {
  if (s.status === 'awaiting' || !s.winner)
    return [
      { text: 'Awaiting results', solid: false },
      { text: `${short(g, s.prev)} held`, party: s.prev, solid: true },
    ];
  const w = short(g, s.winner);
  if (s.status === 'tooClose')
    return [
      { text: 'Too close', solid: false },
      { text: `${short(g, s.prev)} held`, party: s.prev, solid: true },
    ];
  if (isCalled(s))
    return s.flip
      ? [
          { text: `${w} gain`, party: s.winner, solid: true },
          { text: `from ${short(g, s.prev)}`, party: s.prev, solid: true },
        ]
      : [{ text: `${w} retain`, party: s.winner, solid: true }];
  const word = s.status === 'likely' ? 'likely' : 'ahead';
  return s.flip
    ? [
        { text: `${w} ${word}`, party: s.winner, solid: false },
        { text: `${short(g, s.prev)} held`, party: s.prev, solid: true },
      ]
    : [{ text: `${w} ${word}`, party: s.winner, solid: false }];
}

function Tag({ g, t }: { g: GameState; t: { text: string; party?: string; solid: boolean } }) {
  const c = t.party ? partyColor(g, t.party) : '#777';
  const dark = t.text.startsWith('from ') || t.text.endsWith(' held');
  return (
    <span
      className={`tsl-tag ${t.solid ? 'solid' : ''}`}
      style={
        t.solid
          ? {
              background: dark ? mixHex(c, '#000000', 0.35) : c,
              borderColor: dark ? mixHex(c, '#000000', 0.35) : c,
            }
          : { borderColor: c, color: c }
      }
    >
      {t.text}
    </span>
  );
}

/** The swing ring: a grey half-ring, the swing filling from the top centre into the side of the party
 *  it went to (Labor and the Greens to the left, the Coalition to the right) in that party's colour,
 *  full at 10 points; the figure underneath carries on past that. */
function SwingDial({ g, s }: { g: GameState; s: TSeat }) {
  const to = s.shiftTo;
  const by = s.shiftBy ?? 0;
  const pair = s.tcp.length >= 2 ? s.tcp.slice(0, 2) : s.cands.slice(0, 2).map((c) => ({ party: c.party, pct: c.pct }));
  const waiting = s.status === 'awaiting' || pair.length < 2;
  const [L] = waiting ? [undefined] : orientPair(g, pair);
  const swing = !waiting && to ? (to === L!.party ? by : -by) : 0;
  const CAP = 10;
  const R = 34;
  const pt = (f: number) => {
    // f: -1 (full left) … 0 (top) … 1 (full right)
    const a = Math.PI / 2 - f * (Math.PI / 2);
    return [50 + R * Math.cos(a), 44 - R * Math.sin(a)] as const;
  };
  // swing is measured towards the left-hand party; the ring fills towards the side of whoever gained
  const f = Math.max(-1, Math.min(1, -swing / CAP));
  const arc = (f0: number, f1: number) => {
    const [x0, y0] = pt(f0);
    const [x1, y1] = pt(f1);
    return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 0 ${f1 > f0 ? 1 : 0} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  };
  const col = to ? partyColor(g, to) : '#999';
  const none = waiting || !to || by < 0.05;
  return (
    <span className="tsl-dial">
      <svg className="tsl-ring" viewBox="0 0 100 50" aria-hidden>
        <path d={arc(-1, 1)} className="trk" />
        {!none && <path d={arc(0, f < 0 ? Math.min(f, -0.02) : Math.max(f, 0.02))} stroke={col} className="fill" />}
        <line x1="50" y1={44 - R - 7} x2="50" y2={44 - R + 7} className="mid" />
      </svg>
      <small style={!none ? { color: col } : undefined}>{waiting ? 'No swing yet' : none ? 'No swing' : `${by.toFixed(1)}% swing to ${short(g, to)}`}</small>
    </span>
  );
}

/** Minutes since the seat last reported (the count night), for "updated 24m ago" and the Latest sort. */
function lastReport(g: GameState, id: string) {
  const ns = g.night?.seats[id];
  if (!ns) return undefined;
  let m = -1;
  for (const b of ns.booths) {
    if (b.reported) m = Math.max(m, b.reportAt);
    if (b.tcpReported) m = Math.max(m, b.tcpAt);
  }
  return m < 0 ? undefined : m;
}

/** What the parliament calls a seat, as one word: Division, District or Electorate. */
const kindWord = () => (JUR.id === 'federal' || JUR.id === 'tas' ? 'Division' : JUR.id === 'act' || JUR.id === 'nz' ? 'Electorate' : 'District');

/** Bullet points for an expanded seat. */
function bullets(g: GameState, d: TimesData, s: TSeat) {
  const out: string[] = [];
  const two = s.tcp.length >= 2 ? s.tcp : [];
  const nameOf = (party: string) => {
    const c = s.cands.find((x) => x.party === party);
    const p = c?.personId ? g.people[c.personId] : undefined;
    return p ? fullName(p) : pname(g, party);
  };
  if (s.status !== 'awaiting' && s.winner && two.length >= 2) {
    const votes = tcpLeadVotes(s);
    if (votes !== undefined) out.push(`${nameOf(s.winner)} ${isCalled(s) ? 'wins' : 'leads'} by ${votes.toLocaleString()} vote${votes === 1 ? '' : 's'}${d.live && !isCalled(s) && s.pctIn < 99.95 ? ' on the count so far' : ''}.`);
  }
  if (s.prev) out.push(`Previously held by ${short(g, s.prev)}${s.prevMargin !== undefined ? ` with a margin of ${Math.abs(s.prevMargin).toFixed(1)}%` : ''}.`);
  if (s.winner && s.flip && s.status !== 'awaiting') out.push(`${nameOf(s.winner)} ${isCalled(s) ? 'wins' : 'is on track to win'} ${s.name} for ${pname(g, s.winner)}.`);
  const mem = s.member ? g.people[s.member] : undefined;
  if (mem && s.status !== 'awaiting') {
    const ran = s.cands.find((c) => c.personId === mem.id);
    if (!ran) out.push(`${fullName(mem)} did not recontest.`);
    else if (s.winner && ran.party !== s.winner && isCalled(s)) out.push(`${fullName(mem)} is defeated.`);
    else if (s.winner === ran.party && isCalled(s)) out.push(`${fullName(mem)} is re-elected.`);
  }
  if (d.live && s.pctIn < 100 && s.status !== 'awaiting') out.push(`${s.pctIn.toFixed(1)}% of the expected vote counted.`);
  return out;
}

/** The two-candidate bar with faces, as in a seat's detail. */
export function PrefBar({ g, s }: { g: GameState; s: TSeat }) {
  if (s.tcp.length < 2) return null;
  const [a, b] = s.tcp;
  const cand = (party: string) => s.cands.find((c) => c.party === party);
  const face = (party: string) => {
    const p = cand(party)?.personId ? g.people[cand(party)!.personId!] : undefined;
    return p ? <Avatar spec={p.avatar} party={partyColor(g, party)} size={38} rounded={4} /> : <span className="tsl-noface" />;
  };
  const who = (party: string) => {
    const p = cand(party)?.personId ? g.people[cand(party)!.personId!] : undefined;
    return p ? fullName(p) : pname(g, party);
  };
  const votes = (pct: number) => Math.round((pct / 100) * (s.votesCounted || 0));
  const isMp = (party: string) => !!s.member && cand(party)?.personId === s.member;
  return (
    <div className="tsl-pref">
      <div className="tsl-pref-top">
        <span className="tsl-side">
          <span className="tsl-face">
            {face(a.party)}
            {isMp(a.party) && <i>{JUR.presidential ? 'INC' : 'MP'}</i>}
          </span>
          <span>
            <b>{a.pct.toFixed(1)}%</b>
            {s.votesCounted > 0 && <small>{votes(a.pct).toLocaleString()}</small>}
          </span>
        </span>
        <span className="tsl-side r">
          <span>
            <b>{b.pct.toFixed(1)}%</b>
            {s.votesCounted > 0 && <small>{votes(b.pct).toLocaleString()}</small>}
          </span>
          <span className="tsl-face">
            {face(b.party)}
            {isMp(b.party) && <i>{JUR.presidential ? 'INC' : 'MP'}</i>}
          </span>
        </span>
      </div>
      <div className="tsl-bar">
        <i style={{ width: `${a.pct}%`, background: partyColor(g, a.party) }} />
        <i style={{ width: `${b.pct}%`, background: partyColor(g, b.party) }} />
        <em />
      </div>
      <div className="tsl-pref-names">
        <span>
          <small style={{ color: partyColor(g, a.party) }}>{pname(g, a.party)}</small>
          <b>{who(a.party)}</b>
        </span>
        <span className="r">
          <small style={{ color: partyColor(g, b.party) }}>{pname(g, b.party)}</small>
          <b>{who(b.party)}</b>
        </span>
      </div>
    </div>
  );
}

type SortKey = 'az' | 'latest' | 'margin';
/** Every seat as a card: filter, sort, pin, and open one up for the two-candidate count and a summary. */
export function SeatTracker({ g, d, seats, onPick }: { g: GameState; d: TimesData; seats: TSeat[]; onPick: (id: string) => void }) {
  const pinKey = `times.pins.${JUR.id}.${d.date}`;
  const [pins, setPins] = useSticky<string[]>(pinKey, []);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [doubt, setDoubt] = useState(false);
  const [changing, setChanging] = useState(false);
  const [wonBy, setWonBy] = useState('');
  const [ledBy, setLedBy] = useState('');
  const [heldBy, setHeldBy] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useSticky<SortKey>('times.seatSort', 'latest');
  const [n, setN] = useState(12);
  const parties = useMemo(() => [...new Set(seats.flatMap((s) => [s.winner, s.prev]).filter(Boolean) as string[])].sort((a, b) => short(g, a).localeCompare(short(g, b))), [seats, g]);
  const list = useMemo(() => {
    let l = seats.filter((s) => !SEAT_BY_ID[s.id]?.list);
    if (doubt) l = l.filter(inDoubt);
    if (changing) l = l.filter((s) => s.flip && s.status !== 'awaiting');
    if (wonBy) l = l.filter((s) => s.winner === wonBy && (d.live ? isCalled(s) : s.status !== 'awaiting'));
    if (ledBy) l = l.filter((s) => s.winner === ledBy && s.status !== 'awaiting' && !isCalled(s));
    if (heldBy) l = l.filter((s) => s.prev === heldBy);
    const term = q.trim().toLowerCase();
    if (term)
      l = l.filter((s) => {
        if (s.name.toLowerCase().includes(term) || (s.area ?? '').toLowerCase().includes(term)) return true;
        const names = [...s.cands.map((c) => c.personId), s.member].map((id) => (id && g.people[id] ? fullName(g.people[id]).toLowerCase() : ''));
        return names.some((n) => n.includes(term));
      });
    const by = {
      az: (a: TSeat, b: TSeat) => a.name.localeCompare(b.name),
      margin: (a: TSeat, b: TSeat) => (a.status === 'awaiting' ? 1 : 0) - (b.status === 'awaiting' ? 1 : 0) || a.lead - b.lead,
      latest: (a: TSeat, b: TSeat) => (lastReport(g, b.id) ?? -1) - (lastReport(g, a.id) ?? -1) || a.lead - b.lead,
    }[d.live ? sort : sort === 'latest' ? 'margin' : sort];
    return [...l].sort(by);
  }, [seats, doubt, changing, wonBy, ledBy, heldBy, q, sort, d.live, d.clock, g]);
  const pinned = list.filter((s) => pins.includes(s.id));
  const rest = list.filter((s) => !pins.includes(s.id));
  const togglePin = (id: string) => setPins(pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id]);
  const card = (s: TSeat) => {
    const on = !!open[s.id];
    const pin = pins.includes(s.id);
    const last = d.live ? lastReport(g, s.id) : undefined;
    const ago = last !== undefined && d.clock !== undefined ? Math.max(0, Math.round(d.clock - last)) : undefined;
    return (
      <li
        key={s.id}
        className={`tsl-card ${on ? 'open' : ''}`}
        style={{
          ['--c' as string]: s.winner && s.status !== 'awaiting' ? partyColor(g, s.winner) : '#bbb',
        }}
      >
        <div className="tsl-row">
          <button
            className={`tsl-pin ${pin ? 'on' : ''}`}
            onClick={() => togglePin(s.id)}
            aria-pressed={pin}
            aria-label={pin ? `Unpin ${s.name}` : `Pin ${s.name}`}
            title={pin ? 'Unpin seat' : 'Pin seat to the top'}
          >
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
              <path d="M10.5 1.5l4 4-2 1-2.5 2.5.5 3-1.5 1.5-3-3L2 14.5 1.5 14 5.5 10l-3-3L4 5.5l3 .5L9.5 3.5z" fill={pin ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </button>
          <button className="tsl-head" onClick={() => setOpen({ ...open, [s.id]: !on })} aria-expanded={on}>
            <span className="tsl-name">
              <b>{s.name}</b> <span className="tsl-caret">{on ? '▴' : '▾'}</span>
              <small>{s.area}</small>
            </span>
            <span className="tsl-tags">
              {tags(g, s).map((t, i) => (
                <Tag key={i} g={g} t={t} />
              ))}
            </span>
            <span className="tsl-count">
              {s.status === 'awaiting' ? 'No votes counted yet' : `${s.pctIn.toFixed(1)}% counted`}
              {ago !== undefined && `, updated ${ago < 1 ? 'just now' : ago < 60 ? `${ago}m ago` : `${Math.floor(ago / 60)}h ago`}`}
            </span>
          </button>
          <SwingDial g={g} s={s} />
        </div>
        {on && (
          <div className="tsl-more">
            <div className="tsl-k">{JUR.mmp || JUR.fptp ? 'Electorate vote' : d.live && !isCalled(s) ? 'Preference estimate' : 'After preferences'}</div>
            {s.tcp.length >= 2 && !JUR.mmp && !JUR.fptp ? (
              <PrefBar g={g} s={s} />
            ) : (
              <ul className="tsl-prims">
                {s.cands.slice(0, 4).map((c) => (
                  <li key={c.party}>
                    <i
                      style={{
                        background: partyColor(g, c.party),
                        width: `${c.pct}%`,
                      }}
                    />
                    <span>{short(g, c.party)}</span>
                    <b>{c.pct.toFixed(1)}%</b>
                  </li>
                ))}
              </ul>
            )}
            <ul className="tsl-bul">
              {bullets(g, d, s).map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
            <div className="tsl-foot">
              <button className="tsl-link" onClick={() => togglePin(s.id)}>
                {pin ? 'Unpin seat' : 'Pin seat'}
              </button>
              <button className="tsl-detail" onClick={() => onPick(s.id)}>
                More Details →
              </button>
            </div>
          </div>
        )}
      </li>
    );
  };
  return (
    <section className="tsl" id="tt-seatlist">
      <h3 className="tt-h3">{d.live && !d.done ? 'Live Results' : 'Results'}</h3>
      <label className="tsl-search">
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setN(12);
          }}
          placeholder={`Search a ${kindWord()} or Candidate Name`}
          aria-label={`Search a ${kindWord()} or candidate name`}
        />
        {q && (
          <button className="tsl-clear" onClick={() => setQ('')} aria-label="Clear search">
            ×
          </button>
        )}
      </label>
      <div className="tsl-bar-top">
        <div className="tsl-group">
          <span className="tsl-lbl">Filters</span>
          <button className={`tsl-chip ${doubt ? 'on' : ''}`} onClick={() => setDoubt(!doubt)}>
            Seats in Doubt
          </button>
          <button className={`tsl-chip ${changing ? 'on' : ''}`} onClick={() => setChanging(!changing)}>
            Changing {kindWord()}s
          </button>
          <select className={`tsl-chip ${wonBy ? 'on' : ''}`} value={wonBy} onChange={(e) => setWonBy(e.target.value)} aria-label="Won by">
            <option value="">Won By</option>
            {parties.map((p) => (
              <option key={p} value={p}>
                {pname(g, p)}
              </option>
            ))}
          </select>
          {d.live && !d.done && (
            <select className={`tsl-chip ${ledBy ? 'on' : ''}`} value={ledBy} onChange={(e) => setLedBy(e.target.value)} aria-label="Led by">
              <option value="">Led By</option>
              {parties.map((p) => (
                <option key={p} value={p}>
                  {pname(g, p)}
                </option>
              ))}
            </select>
          )}
          <select className={`tsl-chip ${heldBy ? 'on' : ''}`} value={heldBy} onChange={(e) => setHeldBy(e.target.value)} aria-label="Held by">
            <option value="">Held By</option>
            {parties.map((p) => (
              <option key={p} value={p}>
                {pname(g, p)}
              </option>
            ))}
          </select>
        </div>
        <div className="tsl-group">
          <span className="tsl-lbl">Sort</span>
          <div className="tt-seg">
            <button className={sort === 'az' ? 'on' : ''} onClick={() => setSort('az')}>
              A–Z
            </button>
            {d.live && (
              <button className={sort === 'latest' ? 'on' : ''} onClick={() => setSort('latest')}>
                Latest
              </button>
            )}
            <button className={sort === 'margin' || (!d.live && sort === 'latest') ? 'on' : ''} onClick={() => setSort('margin')}>
              Margin
            </button>
          </div>
        </div>
      </div>
      {pinned.length > 0 && (
        <>
          <div className="tsl-sub">Pinned</div>
          <ul className="tsl-list">{pinned.map(card)}</ul>
        </>
      )}
      {pinned.length > 0 && rest.length > 0 && <div className="tsl-sub">All {kindWord()}s</div>}
      <ul className="tsl-list">{rest.slice(0, n).map(card)}</ul>
      {rest.length > n && (
        <button className="tsl-moreall" onClick={() => setN(n + 24)}>
          Show more ({rest.length - n} to go)
        </button>
      )}
      {!list.length && <p className="tt-muted">{q ? `No ${kindWord().toLowerCase()}s or candidates match “${q}”.` : `No ${kindWord().toLowerCase()}s match those filters.`}</p>}
    </section>
  );
}

// ---------------------------------------------------------------- polling places on the map
interface BoothView {
  b: NightBooth;
  /** the first of the pair's share after preferences at this booth (now, and last time) */
  bt?: number;
  bp?: number;
  /** Labor's two-party share at this booth */
  tpp?: number;
}
type Fit =
  | { d: number; x: number[]; y: number[] }
  | {
      via: 'main';
      frame: [number, number, number, number];
      rect: [number, number, number, number];
    };
const BG = BOOTH_GEO as unknown as Record<
  string,
  {
    fit: Record<string, Fit>;
    places: Record<string, Record<string, [number, number]>>;
  }
>;

/** Longitude and latitude on this parliament's drawing (main map or an inset), from the fitted projection. */
function project(lon: number, lat: number, key: string): [number, number] | undefined {
  const j = BG[JUR.id];
  const f = j?.fit[key];
  if (!f) return undefined;
  const poly = (q: { d: number; x: number[]; y: number[] }): [number, number] => {
    const Y = (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
    const c = [1, lon, Y];
    if (q.d >= 2) c.push(lon * lon, lon * Y, Y * Y);
    if (q.d >= 3) c.push(lon ** 3, lon * lon * Y, lon * Y * Y, Y ** 3);
    return [c.reduce((a, v, i) => a + v * (q.x[i] ?? 0), 0), c.reduce((a, v, i) => a + v * (q.y[i] ?? 0), 0)];
  };
  if ('via' in f) {
    const m = j.fit.main;
    if (!m || 'via' in m) return undefined;
    const [x, y] = poly(m);
    const [fx, fy, fw, fh] = f.frame;
    const [rx, ry, rw, rh] = f.rect;
    return [rx + ((x - fx) * rw) / fw, ry + ((y - fy) * rh) / fh];
  }
  return poly(f);
}

/** Where a booth is: the locality its name comes from, longest match first. */
function placeOf(seatId: string, name: string): [number, number] | undefined {
  const d = SEAT_BY_ID[seatId];
  const pl = BG[JUR.id]?.places[seatId] ?? (d?.electorate ? BG[JUR.id]?.places[d.electorate] : undefined);
  if (!pl) return undefined;
  const n = name.toLowerCase();
  let best: string | undefined;
  for (const p of Object.keys(pl)) if (n.includes(p.toLowerCase()) && (!best || p.length > best.length)) best = p;
  return best ? pl[best] : undefined;
}

const hashOf = (t: string) => {
  let h = 2166136261;
  for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};

/** Each polling place at its locality on the map (pulled just inside the seat where a locality straddles
 *  the boundary); places with no locality on file go somewhere inside the seat, the same every time. */
function BoothDots({
  seatId,
  d,
  mapKey,
  booths,
  width,
  colour,
  hot,
  setHot,
}: {
  seatId: string;
  d: string;
  mapKey: string;
  booths: BoothView[];
  width: number;
  colour: (v: BoothView) => string | undefined;
  hot: string | null;
  setHot: (x: { name: string; x: number; y: number } | null) => void;
}) {
  const ref = useRef<SVGPathElement>(null);
  const [pts, setPts] = useState<Record<string, [number, number]>>({});
  const [shared, setShared] = useState<Set<string>>(new Set());
  useLayoutEffect(() => {
    const el = ref.current;
    const svg = el?.ownerSVGElement;
    if (!el || !svg) return;
    const bb = el.getBBox();
    const size = Math.max(bb.width, bb.height);
    const cx = bb.x + bb.width / 2;
    const cy = bb.y + bb.height / 2;
    const pt = svg.createSVGPoint();
    const ins = (x: number, y: number) => {
      pt.x = x;
      pt.y = y;
      return el.isPointInFill(pt);
    };
    // a point inside the seat to pull outlying localities towards
    let core: [number, number] = [cx, cy];
    if (!ins(cx, cy)) {
      for (let k = 0; k < 400; k++) {
        const x = bb.x + bb.width * ((k * 0.618) % 1);
        const y = bb.y + bb.height * ((k * 0.382 + 0.5) % 1);
        if (ins(x, y)) {
          core = [x, y];
          break;
        }
      }
    }
    const out: Record<string, [number, number]> = {};
    const used: Record<string, number> = {};
    // a booth named for part of a locality ("Werribee South", "North Werribee") sits off that way
    const DIR: [RegExp, number, number][] = [
      [/\bnorth[- ]?east\b/i, 0.7, -0.7],
      [/\bnorth[- ]?west\b/i, -0.7, -0.7],
      [/\bsouth[- ]?east\b/i, 0.7, 0.7],
      [/\bsouth[- ]?west\b/i, -0.7, 0.7],
      [/\bnorth\b/i, 0, -1],
      [/\bsouth\b/i, 0, 1],
      [/\beast\b/i, 1, 0],
      [/\bwest\b/i, -1, 0],
      [/\b(upper|heights|hills?)\b/i, 0.3, -0.5],
      [/\b(lower|beach|waters|bay)\b/i, -0.3, 0.5],
    ];
    const max = Math.max(1, ...booths.map((v) => v.b.votes));
    const rad = (v: BoothView) => width * (0.006 + 0.03 * Math.sqrt(v.b.votes / max));
    // The booths' localities, laid over the seat's own outline: their spread in longitude and latitude is
    // stretched to the seat's extent, so the relative geography holds (north stays north) and the booths
    // fill the seat rather than bunching where the state-wide projection drifts. With fewer than three
    // distinct localities the state-wide projection is used as it is.
    // a real polling place stands where it is; otherwise the locality its name comes from
    const realOf = (v: BoothView) => (v.b.kind === 'postal' ? undefined : realCoord(JUR.id, seatId, v.b.name, v.b.kind));
    const llOf = (v: BoothView) => realOf(v) ?? placeOf(seatId, v.b.name);
    const lls = booths.map(llOf).filter(Boolean) as [number, number][];
    const nReal = booths.filter((v) => realOf(v)).length;
    const uniq = [...new Map(lls.map((x) => [`${x[0]},${x[1]}`, x])).values()];
    const lonA = Math.min(...uniq.map((x) => x[0]));
    const lonB = Math.max(...uniq.map((x) => x[0]));
    const latA = Math.min(...uniq.map((x) => x[1]));
    const latB = Math.max(...uniq.map((x) => x[1]));
    const local = uniq.length >= 3 && lonB - lonA > 1e-4 && latB - latA > 1e-4;
    const place = (ll: [number, number]): [number, number] | undefined => {
      const gp = project(ll[0], ll[1], mapKey);
      if (!local) return gp;
      const lp: [number, number] = [bb.x + bb.width * (0.08 + (0.84 * (ll[0] - lonA)) / (lonB - lonA)), bb.y + bb.height * (0.08 + (0.84 * (latB - ll[1])) / (latB - latA))];
      // lean on the stretched position, keep a little of the projected one
      return gp && ins(gp[0], gp[1]) ? [lp[0] * 0.7 + gp[0] * 0.3, lp[1] * 0.7 + gp[1] * 0.3] : lp;
    };
    // venues on file have their spot on this panel worked out already (fitted inside the seat, an island's
    // booth on its island); one with no spot here is off the part of the seat this panel shows
    const spotted = hasSpots(JUR.id, seatId);
    const spotOf = (v: BoothView) => realSpot(JUR.id, seatId, v.b.name, v.b.kind, mapKey);
    for (const v of booths) {
      if (spotted && spotOf(v)) {
        out[v.b.name] = [...spotOf(v)!];
        continue;
      }
      if (spotted && realOf(v)) continue;
      const isReal = !!realOf(v);
      const ll = llOf(v);
      let p = ll ? place(ll) : undefined;
      if (p && isReal && !ins(p[0], p[1])) {
        // just over the line: bring it in towards the middle
        for (let t = 0.05; t <= 1.0001; t += 0.05) {
          const x = p[0] + (core[0] - p[0]) * t;
          const y = p[1] + (core[1] - p[1]) * t;
          if (ins(x, y)) {
            p = [x, y];
            break;
          }
        }
      }
      if (p && !isReal) {
        const dir = DIR.find(([re]) => re.test(v.b.name));
        if (dir) p = [p[0] + dir[1] * size * 0.09, p[1] + dir[2] * size * 0.09];
        // more booths in the same locality spread around it, the same way every time
        const key = `${ll![0]},${ll![1]}`;
        const k = (used[key] = (used[key] ?? -1) + 1);
        if (k > 0) {
          const ang = k * 2.39996 + (hashOf(v.b.name) % 628) / 100;
          const r = size * 0.055 * Math.sqrt(k);
          p = [p[0] + Math.cos(ang) * r, p[1] + Math.sin(ang) * r];
        }
        if (!ins(p[0], p[1])) {
          // too far out to be this seat's locality: treat it as unknown
          const far = Math.hypot(p[0] - core[0], p[1] - core[1]) > size * 1.2;
          let got: [number, number] | undefined;
          if (!far) {
            for (let t = 0.05; t <= 1.0001 && !got; t += 0.05) {
              const x = p[0] + (core[0] - p[0]) * t;
              const y = p[1] + (core[1] - p[1]) * t;
              if (ins(x, y)) {
                const t2 = Math.min(1, t + 0.06);
                got = [p[0] + (core[0] - p[0]) * t2, p[1] + (core[1] - p[1]) * t2];
              }
            }
          }
          p = got;
        }
      }
      if (!p) {
        let sd = hashOf(v.b.name);
        const rnd = () => (sd = (Math.imul(sd ^ (sd >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296;
        for (let k = 0; k < 80 && !p; k++) {
          const x = bb.x + bb.width * (0.06 + 0.88 * rnd());
          const y = bb.y + bb.height * (0.06 + 0.88 * rnd());
          if (ins(x, y)) p = [x, y];
        }
      }
      out[v.b.name] = p ?? core;
    }
    // spread the booths over the seat: each one keeps a weak pull back to its own locality, but pushes
    // off its neighbours to a spacing set by the seat's area and how many booths it has, staying inside
    // an early voting centre in the same building as an election-day booth sits on top of it
    const host: Record<string, string> = {};
    for (const e of booths) {
      if (e.b.kind !== 'prepoll') continue;
      const pe = realOf(e);
      if (!pe) continue;
      const o = booths.find((x) => x.b.kind === 'ordinary' && out[x.b.name] && out[e.b.name] && realOf(x) && Math.hypot(realOf(x)![0] - pe[0], realOf(x)![1] - pe[1]) < 0.0009);
      if (o) host[e.b.name] = o.b.name;
    }
    const ids = booths.map((v) => v.b.name).filter((n) => !host[n] && out[n]);
    const R = Object.fromEntries(booths.map((v) => [v.b.name, rad(v)]));
    const home = Object.fromEntries(ids.map((n) => [n, [...out[n]] as [number, number]]));
    let inside = 0;
    for (let gx = 0; gx < 24; gx++) for (let gy = 0; gy < 24; gy++) if (ins(bb.x + (bb.width * (gx + 0.5)) / 24, bb.y + (bb.height * (gy + 0.5)) / 24)) inside++;
    const area = (inside / 576) * bb.width * bb.height;
    // real addresses keep close to where they are; booths placed by locality spread out more
    // a venue's own spot is where it is: just ease apart circles that sit on top of each other
    const spacing = spotted ? 0 : (nReal > booths.length / 2 ? 0.45 : 0.9) * Math.sqrt(area / Math.max(1, ids.length));
    const gap = width * 0.004;
    const tryMove = (n: string, x: number, y: number) => {
      const p = out[n];
      if (ins(x, y)) out[n] = [x, y];
      else if (ins((p[0] + x) / 2, (p[1] + y) / 2)) out[n] = [(p[0] + x) / 2, (p[1] + y) / 2];
    };
    for (let it = 0; it < 160; it++) {
      const cool = 1 - it / 200;
      const fx: Record<string, [number, number]> = Object.fromEntries(ids.map((n) => [n, [0, 0]]));
      for (let i = 0; i < ids.length; i++)
        for (let j = i + 1; j < ids.length; j++) {
          const A = out[ids[i]];
          const B = out[ids[j]];
          let dx = B[0] - A[0];
          let dy = B[1] - A[1];
          let dd = Math.hypot(dx, dy);
          const need = Math.max(R[ids[i]] + R[ids[j]] + gap, spacing);
          if (dd >= need) continue;
          if (dd < 1e-6) {
            const ang = (hashOf(ids[i] + ids[j]) % 628) / 100;
            dx = Math.cos(ang);
            dy = Math.sin(ang);
            dd = 1e-6;
          }
          // overlapping circles push hard; merely close ones ease apart
          const hard = dd < R[ids[i]] + R[ids[j]] + gap;
          const push = (need - dd) * (hard ? 0.5 : 0.18) * cool;
          const ux = dx / Math.max(dd, 1e-6);
          const uy = dy / Math.max(dd, 1e-6);
          fx[ids[i]][0] -= ux * push;
          fx[ids[i]][1] -= uy * push;
          fx[ids[j]][0] += ux * push;
          fx[ids[j]][1] += uy * push;
        }
      for (const n of ids) {
        const p = out[n];
        const h = home[n];
        const pull = spotted ? 0.08 : 0.012;
        tryMove(n, p[0] + fx[n][0] + (h[0] - p[0]) * pull, p[1] + fx[n][1] + (h[1] - p[1]) * pull);
      }
    }
    for (const [e, o] of Object.entries(host)) out[e] = out[o];
    setShared(new Set(Object.keys(host)));
    setPts(out);
  }, [d, mapKey, booths.length, seatId, width]);
  const max = Math.max(1, ...booths.map((v) => v.b.votes));
  // early voting centres underneath, then the booths biggest first, so the small ones stay on top
  const order = [...booths].sort((a, b) => (a.b.kind === 'prepoll' ? 0 : 1) - (b.b.kind === 'prepoll' ? 0 : 1) || b.b.votes - a.b.votes);
  const rOf = (v: BoothView) => width * (0.006 + 0.03 * Math.sqrt(v.b.votes / max));
  const hostR = (e: BoothView) => {
    // a ring around a booth in the same building is drawn wide enough to hold it
    const p = pts[e.b.name];
    const o = booths.find((x) => x.b.kind === 'ordinary' && pts[x.b.name] && p && pts[x.b.name][0] === p[0] && pts[x.b.name][1] === p[1]);
    return o ? rOf(o) : 0;
  };
  return (
    <g className="tsl-booths">
      <path ref={ref} d={d} fill="none" stroke="none" />
      {order.map((v) => {
        const p = pts[v.b.name];
        if (!p) return null;
        const c = v.b.reported ? colour(v) : undefined;
        const on = hot === v.b.name;
        const hover = {
          onPointerMove: (e: React.PointerEvent<SVGElement>) => {
            const host = (e.currentTarget.ownerSVGElement?.parentElement?.parentElement ?? e.currentTarget.ownerSVGElement)!.getBoundingClientRect();
            setHot({ name: v.b.name, x: e.clientX - host.left, y: e.clientY - host.top });
          },
          onPointerLeave: () => setHot(null),
        };
        if (v.b.kind === 'prepoll') {
          const inner = shared.has(v.b.name) ? hostR(v) : 0;
          const r = Math.max(rOf(v), inner + width * 0.008, width * 0.014);
          return (
            <g key={v.b.name} className="tsl-dot tsl-evc" {...hover}>
              <circle cx={p[0]} cy={p[1]} r={r} fill="#ffffff" fillOpacity={0.85} stroke={c ?? '#9a9a95'} strokeWidth={on ? 3.4 : 2.4} strokeDasharray={v.b.reported ? undefined : '3 2'} vectorEffect="non-scaling-stroke" />
              <circle cx={p[0]} cy={p[1]} r={r * 0.78} fill="none" stroke={c ?? '#b4b4ae'} strokeOpacity={0.55} strokeWidth={1} vectorEffect="non-scaling-stroke" />
              {!inner && <circle cx={p[0]} cy={p[1]} r={width * 0.0035} fill={c ?? '#9a9a95'} />}
            </g>
          );
        }
        return (
          <circle
            key={v.b.name}
            cx={p[0]}
            cy={p[1]}
            r={rOf(v)}
            fill={c ? mixHex(c, '#ffffff', 0.5) : '#ffffff'}
            fillOpacity={c ? 0.75 : 0.5}
            stroke={c ?? '#9a9a95'}
            strokeWidth={on ? 3 : 1.5}
            strokeDasharray={v.b.reported ? undefined : '3 2'}
            vectorEffect="non-scaling-stroke"
            className="tsl-dot"
            {...hover}
          />
        );
      })}
    </g>
  );
}

type Colour = 'primary' | 'tcp' | 'tpp';
/** The seat with its polling places as circles at their localities: sized by votes (early voting centres
 *  are the big ones), coloured by who won the booth on first preferences, after preferences, or Labor
 *  v Coalition. Hover one for its count, laid out like the results map's own hover box. */
export function BoothMap({
  g,
  s,
  booths,
  pair,
  tcpOf,
  prevTcpOf,
  prevYear,
  compact,
}: {
  compact?: boolean;
  g: GameState;
  s: TSeat;
  booths: NightBooth[];
  pair?: [string, string];
  tcpOf: (b: NightBooth) => number | undefined;
  prevTcpOf: (b: NightBooth) => number | undefined;
  prevYear?: number;
}) {
  const id = s.id;
  const [hot, setHot] = useState<{ name: string; x: number; y: number } | null>(null);
  const [mode, setMode] = useSticky<Colour>('times.boothColour', 'primary');
  const coal = s.cands.find((c) => ['LIB', 'LNP', 'NAT', 'CLP'].includes(c.party))?.party ?? 'LIB';
  const canTpp = !JUR.mmp && !JUR.hareClark && s.tpp !== undefined;
  const sumOf = (m: Record<string, number>) => Object.values(m).reduce((a, x) => a + x, 0) || 1;
  const placed = useMemo(() => {
    const alpS = s.cands.find((c) => c.party === 'ALP')?.pct ?? 0;
    const coalS = s.cands.filter((c) => ['LIB', 'LNP', 'NAT', 'CLP'].includes(c.party)).reduce((a, c) => a + c.pct, 0);
    return booths
      .filter((b) => b.kind !== 'postal')
      .map((b) => {
        const t = sumOf(b.cur);
        const alp = ((b.cur.ALP ?? 0) / t) * 100;
        const cl = (['LIB', 'LNP', 'NAT', 'CLP'].reduce((a, k) => a + (b.cur[k] ?? 0), 0) / t) * 100;
        return {
          b,
          bt: b.reported ? tcpOf(b) : undefined,
          bp: Object.keys(b.prev).length ? prevTcpOf(b) : undefined,
          tpp: canTpp && b.reported ? Math.max(1, Math.min(99, s.tpp! + (alp - cl - (alpS - coalS)) / 2)) : undefined,
        };
      });
  }, [booths, tcpOf, prevTcpOf, s, canTpp]);
  const geo = GEO.seats[id];
  const m = mode === 'tcp' && !pair ? 'primary' : mode === 'tpp' && !canTpp ? 'primary' : mode;
  const colour = (v: BoothView) => {
    if (m === 'tcp' && pair && v.bt !== undefined) return partyColor(g, v.bt >= 50 ? pair[0] : pair[1]);
    if (m === 'tpp' && v.tpp !== undefined) return partyColor(g, v.tpp >= 50 ? 'ALP' : coal);
    const top = Object.entries(v.b.cur).sort((a, b) => b[1] - a[1])[0]?.[0];
    return top ? partyColor(g, top) : undefined;
  };
  // the street map, where every booth has its real spot and the parliament's boundary file has the seat
  const [theme, setTheme] = useSticky<MapTheme>('times.boothTheme', 'light');
  const [base, setBase] = useSticky<'street' | 'game'>('times.boothBase', 'street');
  const [noStreet, setNoStreet] = useState<string | null>(null);
  const street = useMemo(() => {
    if (JUR.hareClark) return null;
    const out: { v: BoothView; sb: StreetBooth }[] = [];
    for (const v of placed) {
      const c = realCoord(JUR.id, id, v.b.name, v.b.kind);
      if (c) out.push({ v, sb: { name: v.b.name, lon: c[0], lat: c[1], votes: v.b.votes, early: v.b.kind === 'prepoll', reported: v.b.reported, colour: undefined } });
    }
    return out.length >= Math.max(2, placed.length * 0.6) ? out : null;
  }, [placed, id]);
  const streetBooths = useMemo(() => (street ? street.map(({ v, sb }) => ({ ...sb, colour: v.b.reported ? colour(v) : undefined })) : []), [street, m, pair, placed]);
  const canStreet = !!street && noStreet !== id;
  const useStreet = canStreet && base === 'street';
  const h = hot ? placed.find((v) => v.b.name === hot.name) : undefined;
  const reported = placed.filter((v) => v.b.reported).length;
  // the hover box: the booth laid out as if it were a seat, so it reads like the results map's own
  const tipSeat = (v: BoothView): TSeat => {
    const t = sumOf(v.b.cur);
    const cands = Object.entries(v.b.cur)
      .sort((a, b) => b[1] - a[1])
      .map(([party, x]) => ({
        party,
        personId: s.cands.find((c) => c.party === party)?.personId,
        pct: (x / t) * 100,
        votes: Math.round((x / t) * v.b.votes),
      }));
    const tcp =
      pair && v.bt !== undefined
        ? [
            { party: pair[0], pct: v.bt },
            { party: pair[1], pct: 100 - v.bt },
          ].sort((a, b) => b.pct - a.pct)
        : [];
    const winner = v.b.reported ? (tcp[0]?.party ?? cands[0]?.party) : undefined;
    const dl = v.bt !== undefined && v.bp !== undefined ? v.bt - v.bp : undefined;
    return {
      ...s,
      id: `${s.id}-booth`,
      name: v.b.name,
      area: `${v.b.kind === 'prepoll' ? 'Early voting centre' : 'Polling place'} · ${v.b.votes.toLocaleString()} votes`,
      status: v.b.reported ? 'won' : 'awaiting',
      pctIn: v.b.reported ? 100 : 0,
      winner,
      flip: false,
      cands: v.b.reported ? cands : [],
      tcp: v.b.reported ? tcp : [],
      lead: tcp.length >= 2 ? tcp[0].pct - 50 : cands.length >= 2 ? (cands[0].pct - cands[1].pct) / 2 : 0,
      votesCounted: v.b.reported ? v.b.votes : 0,
      votesExpected: v.b.votes,
      shiftTo: dl === undefined || !pair ? undefined : dl >= 0 ? pair[0] : pair[1],
      shiftBy: dl === undefined ? undefined : Math.abs(dl),
      shift: undefined,
    };
  };
  if (!placed.length || (!useStreet && !geo) || JUR.presidential || JUR.canada) return null;
  return (
    <section className={compact ? 'tsl-bside' : 'tt-sp-sec'}>
      <div className="tsl-bhead">
        {compact ? (
          <small className="tsl-bcount">
            {reported} of {placed.length} reported
          </small>
        ) : (
          <h4>{JUR.mmp ? 'Voting Place Results' : 'Polling Place Results'}</h4>
        )}
        <div className="tt-seg tsl-bseg" role="group" aria-label="Colour the polling places by">
          <button className={m === 'primary' ? 'on' : ''} onClick={() => setMode('primary')}>
            Primary
          </button>
          {pair && (
            <button className={m === 'tcp' ? 'on' : ''} onClick={() => setMode('tcp')}>
              2CP
            </button>
          )}
          {canTpp && (
            <button className={m === 'tpp' ? 'on' : ''} onClick={() => setMode('tpp')}>
              2PP
            </button>
          )}
        </div>
        {canStreet && (
          <div className="tt-seg tsl-bseg" role="group" aria-label="Map">
            <button className={base === 'street' ? 'on' : ''} onClick={() => setBase('street')}>
              Street Map
            </button>
            <button className={base === 'game' ? 'on' : ''} onClick={() => setBase('game')}>
              Game Map
            </button>
          </div>
        )}
      </div>
      {!compact && (
        <p className="tt-sub">
          {reported} of {placed.length} {JUR.mmp ? 'voting places' : 'polling places'} reported
          {prevYear ? '' : ''}. Each circle is a {JUR.mmp ? 'voting place' : 'polling place'}, sized by votes; rings are {JUR.mmp ? 'advance voting places' : 'early voting centres'} (a circle inside a ring is the election-day {JUR.mmp ? 'voting place' : 'booth'} in the same building). Coloured by who won it{' '}
          {m === 'primary' ? (JUR.mmp ? 'on the electorate vote' : 'on first preferences') : m === 'tcp' ? 'after preferences' : `on the two-party vote (Labor v ${short(g, coal)})`}. Dashed circles are still to report.
        </p>
      )}
      {useStreet ? (
        <div className="tsl-bmap tsl-street">
          <StreetMap
            jur={JUR.id}
            seatName={s.name}
            booths={streetBooths}
            theme={theme}
            height={compact ? 320 : 470}
            onHover={(x) => setHot(x ? { name: street![x.i].v.b.name, x: x.x, y: x.y } : null)}
            onFail={() => setNoStreet(id)}
          />
          <div className="tt-seg sm-theme" role="group" aria-label="Map style">
            <button className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}>
              Light
            </button>
            <button className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')}>
              Dark
            </button>
          </div>
          {h && hot && <SeatTip g={g} s={tipSeat(h)} sub={[realAddress(JUR.id, id, h.b.name, h.b.kind), h.b.kind === 'prepoll' ? 'Early voting centre' : 'Polling place'].filter(Boolean).join(' · ')} x={compact ? Math.min(hot.x, 60) : hot.x} y={hot.y + 14} shift={h.bp !== undefined ? 'seat' : undefined} />}
        </div>
      ) : (
      <div className="tsl-bmap">
        <div className="wiki-seatmap tt-loc">
          <SeatLocator
            id={id}
            color="#ecece8"
            fit={0.9}
            whole
            neighbourFill={() => '#f6f6f3'}
            overlay={(key, w) => (
              <BoothDots seatId={id} d={key === 'main' ? geo.main : geo.insets[key]} mapKey={key} booths={placed} width={w} colour={colour} hot={hot?.name ?? null} setHot={setHot} />
            )}
          />
        </div>
        {h && hot && <SeatTip g={g} s={tipSeat(h)} sub={[realAddress(JUR.id, id, h.b.name, h.b.kind), h.b.kind === 'prepoll' ? 'Early voting centre' : 'Polling place'].filter(Boolean).join(' · ')} x={compact ? Math.min(hot.x, 60) : hot.x} y={hot.y} shift={h.bp !== undefined ? 'seat' : undefined} />}
      </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- the seat's facts and past winners
// ---- where a seat is, and what kind of seat it is ----
type City = {
  name: string;
  at: [number, number];
  metro: number;
  capital?: boolean;
};
const CITIES: City[] = [
  { name: 'Sydney', at: [151.2093, -33.8688], metro: 55, capital: true },
  { name: 'Melbourne', at: [144.9631, -37.8136], metro: 55, capital: true },
  { name: 'Brisbane', at: [153.0251, -27.4698], metro: 50, capital: true },
  { name: 'Perth', at: [115.8605, -31.9505], metro: 50, capital: true },
  { name: 'Adelaide', at: [138.6007, -34.9285], metro: 35, capital: true },
  { name: 'Hobart', at: [147.3272, -42.8821], metro: 22, capital: true },
  { name: 'Darwin', at: [130.8456, -12.4634], metro: 22, capital: true },
  { name: 'Canberra', at: [149.13, -35.2809], metro: 22, capital: true },
  { name: 'Newcastle', at: [151.7817, -32.9283], metro: 22 },
  { name: 'Wollongong', at: [150.8931, -34.4278], metro: 18 },
  { name: 'the Central Coast', at: [151.3418, -33.4269], metro: 30 },
  { name: 'Geelong', at: [144.3617, -38.1499], metro: 16 },
  { name: 'the Gold Coast', at: [153.4, -28.0167], metro: 26 },
  { name: 'the Sunshine Coast', at: [153.09, -26.65], metro: 22 },
  { name: 'Townsville', at: [146.8169, -19.259], metro: 18 },
  { name: 'Cairns', at: [145.7781, -16.9186], metro: 18 },
  { name: 'Toowoomba', at: [151.9507, -27.5598], metro: 20 },
  { name: 'Mackay', at: [149.1868, -21.1411], metro: 20 },
  { name: 'Rockhampton', at: [150.5117, -23.3791], metro: 20 },
  { name: 'Ballarat', at: [143.8503, -37.5622], metro: 20 },
  { name: 'Bendigo', at: [144.2794, -36.757], metro: 20 },
  { name: 'Mandurah', at: [115.7231, -32.5269], metro: 14 },
  { name: 'Bunbury', at: [115.6396, -33.3271], metro: 20 },
  { name: 'Launceston', at: [147.1441, -41.4332], metro: 20 },
  { name: 'Albury', at: [146.9135, -36.0737], metro: 16 },
  { name: 'Wagga Wagga', at: [147.3598, -35.1082], metro: 16 },
  { name: 'Alice Springs', at: [133.8807, -23.698], metro: 20 },
];
const km = (a: [number, number], b: [number, number]) => {
  const r = Math.PI / 180;
  const dx = (b[0] - a[0]) * r * Math.cos(((a[1] + b[1]) / 2) * r);
  const dy = (b[1] - a[1]) * r;
  return Math.hypot(dx, dy) * 6371;
};
const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const DIRN = ['northern', 'north-eastern', 'eastern', 'south-eastern', 'southern', 'south-western', 'western', 'north-western'];
const bearing = (from: [number, number], to: [number, number]) => {
  const dx = (to[0] - from[0]) * Math.cos((from[1] * Math.PI) / 180);
  const dy = to[1] - from[1];
  const deg = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
  return Math.round(deg / 45) % 8;
};
const median = (v: number[]) => {
  const a = [...v].sort((x, y) => x - y);
  return a.length ? (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2) : NaN;
};
/** The middle of a seat, from its polling places' localities (the median, so a stray one doesn't pull it). */
function seatCentre(id: string): [number, number] | undefined {
  const pl = (BOOTH_GEO as unknown as Record<string, { places: Record<string, Record<string, [number, number]>> }>)[JUR.id]?.places[id];
  const pts = pl ? Object.values(pl) : [];
  if (!pts.length) return undefined;
  return [median(pts.map((p) => p[0])), median(pts.map((p) => p[1]))];
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** "Northern suburbs of Melbourne" → "Northern Suburbs of Melbourne": every word capitalised but the small ones. */
const titleWords = (t: string) => t.replace(/\b([a-z])([a-z-]*)/g, (m, a: string, b: string, i: number) => (i > 0 && /^(of|and|the|in|on|km)$/.test(m) ? m : a.toUpperCase() + b));
/** "Outer suburban" → "Outer-Suburban", "Inner metropolitan" → "Inner Metropolitan". */
const kindTitle = (k: string) => (k === 'Outer suburban' ? 'Outer-Suburban' : titleWords(k));
/** The seat's population, from its enrolment: about seven in ten residents are enrolled, fewer where
 *  more were born overseas (not yet citizens) or more are children. */
export function estPopulation(data: SeatData) {
  const ratio = 0.73 - 0.0016 * (data.demo?.bornOverseas ?? 28) - 0.002 * Math.max(0, 38 - (data.demo?.medianAge ?? 38));
  return Math.round(data.enrolment / Math.max(0.5, ratio) / 100) * 100;
}

/** Where the seat sits ("Northern suburbs of Perth", "South West, 50 km north of Albany") and what kind of seat it is. */
export function seatPlace(data: SeatData): { where: string; kind: string } {
  const c = seatCentre(data.id);
  let where = data.region || data.area || '';
  let metro: { city: City; d: number } | undefined;
  if (c) {
    const near = CITIES.map((city) => ({ city, d: km(city.at, c) })).sort((a, b) => a.d - b.d);
    // a seat named for a regional city is that city, whatever its polling places' spread says
    const named = near.find((n) => !n.city.capital && n.d < 80 && data.name.toLowerCase().startsWith(n.city.name.replace(/^the /, '').toLowerCase()));
    const inCity = named ? { ...named, d: Math.min(named.d, named.city.metro * 0.5) } : near.find((n) => n.d <= n.city.metro);
    if (inCity) {
      metro = inCity;
      const { city, d } = inCity;
      const dir = bearing(city.at, c);
      const bare = city.name.replace(/^the /, '');
      where = city.capital
        ? d < 6
          ? `Inner ${bare}`
          : d < city.metro * 0.4
            ? `${cap(DIRN[dir])} suburbs of ${bare}`
            : `Outer ${DIRN[dir]} ${bare}`
        : named && d >= 5
          ? `${bare} and surrounds`
          : d < 5
            ? `Central ${bare}`
            : city.name.startsWith('the ')
              ? `${cap(DIRN[dir])} ${bare}`
              : city.metro >= 20
                ? `${cap(DIRN[dir])} suburbs of ${bare}`
                : `${bare} and surrounds`;
    } else if (near.length) {
      const town = near[0].d > 100 ? (near.find((n) => n.city.capital) ?? near[0]) : near[0];
      const reg = data.region && !/metropolitan|^(regional|rural)\b/i.test(data.region) ? `${data.region}, ` : '';
      where = `${reg}${Math.round(town.d / 10) * 10} km ${DIRS[bearing(town.city.at, c)]} of ${town.city.name}`;
    }
  }
  const dm = data.demo;
  const kind =
    data.cls === 'inner'
      ? (metro ? metro.d < 8 : true) || (dm?.renters ?? 0) >= 40
        ? 'Inner metropolitan'
        : 'Metropolitan'
      : data.cls === 'outer'
        ? !metro && c
          ? 'Regional'
          : !metro
            ? 'Suburban'
            : metro.d > metro.city.metro * 0.45
              ? 'Outer suburban'
              : 'Suburban'
        : data.cls === 'provincial'
          ? metro?.city.capital
            ? 'Outer suburban'
            : metro
              ? 'Provincial'
              : 'Regional'
          : (dm?.agriculture ?? 0) >= 5
            ? 'Rural'
            : 'Regional';
  return { where, kind };
}

/** The voter groups a seat has most of compared with its state (federal) or the whole parliament,
 *  and the one thing that sets it apart if it ranks near the top on a census measure. */
export function seatDemographics(data: SeatData) {
  const peers = SEATS.filter((x) => !x.list && x.demo && (JUR.id !== 'federal' || x.state === data.state));
  const scope = JUR.id === 'federal' ? data.state : JUR.id === 'nz' ? 'the country' : JUR.territory ? 'the territory' : 'the state';
  const vs = JUR.id === 'federal' ? data.state : JUR.id === 'nz' ? 'national' : JUR.territory ? 'territory' : 'state';
  const sh = seatShares(data);
  const avg: Record<string, number> = {};
  for (const t of VOTER_TYPES) avg[t.id] = peers.reduce((a, d) => a + t.share(d), 0) / Math.max(1, peers.length);
  const rows = VOTER_TYPES.map((t) => ({
    t,
    pct: sh[t.id],
    gap: sh[t.id] - avg[t.id],
    avg: avg[t.id],
  }))
    .sort((a, b) => b.gap - a.gap)
    .slice(0, 5);
  // the headline: the census measure it ranks highest (or lowest) on among its peers
  const dm = data.demo;
  type M = {
    key: keyof SeatData['demo'];
    hi: string;
    lo?: string;
    fmt: (v: number) => string;
  };
  const MEAS: M[] = [
    {
      key: 'bornOverseas',
      hi: 'share of residents born overseas',
      fmt: (v) => `${v.toFixed(0)}%`,
    },
    {
      key: 'renters',
      hi: 'share of renters',
      fmt: (v) => `${v.toFixed(0)}% of homes`,
    },
    {
      key: 'degree',
      hi: 'share of university graduates',
      fmt: (v) => `${v.toFixed(0)}%`,
    },
    {
      key: 'income',
      hi: 'incomes',
      lo: 'incomes',
      fmt: (v) => `${Math.abs(v - 100).toFixed(0)}% ${v >= 100 ? 'above' : 'below'} average`,
    },
    {
      key: 'mining',
      hi: 'share working in mining',
      fmt: (v) => `${v.toFixed(0)}%`,
    },
    {
      key: 'agriculture',
      hi: 'share working in farming',
      fmt: (v) => `${v.toFixed(0)}%`,
    },
    {
      key: 'medianAge',
      hi: 'median age',
      lo: 'median age',
      fmt: (v) => `${v.toFixed(0)} years`,
    },
  ];
  const ord = (n: number) => (n === 1 ? 'Highest' : `${n}${n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}-highest`);
  const ordLo = (n: number) => (n === 1 ? 'Lowest' : `${n}${n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}-lowest`);
  let head: { text: string; rank: number } | undefined;
  if (dm && peers.length >= 5) {
    for (const m of MEAS) {
      const v = dm[m.key];
      if (peers.filter((x) => x.demo[m.key] === v).length > 1) continue;
      const hiRank = peers.filter((x) => x.demo[m.key] > v).length + 1;
      const loRank = peers.filter((x) => x.demo[m.key] < v).length + 1;
      if (hiRank <= 3 && (!head || hiRank < head.rank))
        head = {
          rank: hiRank,
          text: `${ord(hiRank)} ${m.hi} in ${scope} (${m.fmt(v)})`,
        };
      if (m.lo && loRank <= 3 && (!head || loRank < head.rank))
        head = {
          rank: loRank,
          text: `${ordLo(loRank)} ${m.lo} in ${scope} (${m.fmt(v)})`,
        };
    }
  }
  return { rows, head: head?.text, vs };
}

/** How safe a margin is, as the pendulum calls it. */
export function safety(m: number) {
  const a = Math.abs(m);
  return a < 3 ? 'Marginal' : a < 6 ? 'Fairly safe' : a < 10 ? 'Safe' : a < 15 ? 'Very safe' : 'Ultra safe';
}

export function SeatAbout({ g, d, s, onSeat }: { g: GameState; d: TimesData; s: TSeat; onSeat: (id: string) => void }) {
  const data = SEAT_BY_ID[s.id];
  if (!data) return null;
  const mem = s.member ? g.people[s.member] : undefined;
  const place = seatPlace(data);
  const demo = data.demo ? seatDemographics(data) : undefined;
  // past winners: the elections on record, then tonight's
  const recs = g.elections.filter((e) => e.seats[s.id] && e.date <= d.date).sort((a, b) => a.date.localeCompare(b.date));
  const yearOf = (iso: string) => new Date(iso).getFullYear();
  const chips: {
    year: string;
    y: number;
    party: string;
    by?: boolean;
    now?: boolean;
    called?: boolean;
    base?: boolean;
  }[] = [];
  // the election before the first on record: only who held it is known
  const first = recs[0];
  if (first?.seats[s.id]?.prevHolder) {
    const y = yearOf(first.date) - (JUR.id === 'federal' ? 3 : 4);
    chips.push({
      year: String(y),
      y,
      party: first.seats[s.id].prevHolder,
      base: true,
    });
  } else if (!recs.length && s.prev) chips.push({ year: 'Before', y: NaN, party: s.prev, base: true });
  for (const e of recs) {
    chips.push({
      year: `${yearOf(e.date)}${e.kind === 'by-election' ? (JUR.presidential ? ' special' : ' by') : ''}`,
      y: yearOf(e.date),
      party: e.seats[s.id].winner,
      by: e.kind === 'by-election',
    });
  }
  if (d.live && s.winner && s.status !== 'awaiting')
    chips.push({
      year: `${yearOf(d.date)}${d.by ? ' by' : ''}`,
      y: yearOf(d.date),
      party: s.winner,
      now: true,
      called: isCalled(s),
    });
  const list = SEATS.filter((x) => !x.list && (!JUR.hareClark || !x.slot || x.slot === 1)).sort((a, b) => a.name.localeCompare(b.name));
  const i = list.findIndex((x) => x.id === s.id);
  const prevS = i > 0 ? list[i - 1] : undefined;
  const nextS = i >= 0 && i < list.length - 1 ? list[i + 1] : undefined;
  // the margin it was held on going in; for the first election on record, the margin it was won by
  const m = s.prevMargin ?? (!d.live && s.status !== 'awaiting' ? s.lead : undefined);
  const mParty = s.prevMargin !== undefined ? s.prev : (s.winner ?? s.prev);
  const pc = partyColor(g, s.prev);
  const wc = !mem && !d.live && s.winner ? s.cands.find((c) => c.party === s.winner) : undefined;
  const winnerPerson = wc?.personId ? g.people[wc.personId] : undefined;
  // who holds it (going into tonight, or as of this record), and since when
  const held = chips.filter((c) => !c.now);
  const holder = held[held.length - 1]?.party ?? s.prev;
  let k = held.length - 1;
  while (k > 0 && held[k - 1].party === holder) k--;
  const sinceAll = k === 0;
  let since: number | undefined = held[k]?.y;
  const person = mem ?? winnerPerson;
  const personParty = mem ? s.prev : s.winner;
  if (sinceAll && person?.firstElected && personParty === holder && (!since || person.firstElected < since)) since = person.firstElected;
  const sinceTxt = since && !Number.isNaN(since) ? `${sinceAll && since === held[0]?.y ? 'at least ' : ''}${since}` : undefined;
  const live = chips[chips.length - 1]?.now ? chips[chips.length - 1] : undefined;
  // whether the member came in at a by-election
  const memSince = person?.firstElected;
  const byWin =
    !!person &&
    !!memSince &&
    g.elections.some((e) => e.kind === 'by-election' && yearOf(e.date) === memSince && e.seats[s.id] && (e.seats[s.id].winnerId === person.id || e.seats[s.id].winner === personParty));
  return (
    <section className="tt-sp-sec tsl-about">
      <div className="tsl-about-top">
        <span className="tsl-area">{s.area}</span>
        <span className="grow" />
        {prevS && (
          <button className="tsl-link" onClick={() => onSeat(prevS.id)}>
            ← {prevS.name}
          </button>
        )}
        {nextS && (
          <button className="tsl-link" onClick={() => onSeat(nextS.id)}>
            {nextS.name} →
          </button>
        )}
      </div>
      <div className="tsl-about-chips">
        {m !== undefined && (
          <span className="tsl-safe" style={{ background: partyColor(g, mParty) }}>
            {safety(m)} {short(g, mParty)} {Math.abs(m).toFixed(1)}%
          </span>
        )}
        <span className="tsl-cands">{s.cands.length} candidates</span>
      </div>
      <dl className="tsl-facts" style={{ ['--c' as string]: pc }}>
        <dt>{mem || !winnerPerson ? 'Held by' : 'Won by'}</dt>
        <dd>
          {person ? (
            <>
              <b>{fullName(person)}</b> ({pword(g, personParty)}){memSince ? (byWin ? ` since the ${memSince} by-election` : ` since ${memSince}`) : ''}
              {mem?.retiringAtElection && d.live ? ', retiring' : ''}
            </>
          ) : (
            <b>{pword(g, s.prev)}</b>
          )}
        </dd>
        <dt>{seatKind().one}</dt>
        <dd>
          {[place.where ? titleWords(place.where) : '', place.where && place.where.toLowerCase().includes(place.kind.toLowerCase()) ? '' : kindTitle(place.kind)].filter(Boolean).join(', ')}
          <small className="tsl-sub">
            {estPopulation(data).toLocaleString()} population · {data.enrolment.toLocaleString()} enrolled
          </small>
        </dd>
        {demo && (
          <>
            <dt>Demographics</dt>
            <dd>
              <ul className="tsl-demo">
                {demo.head && <li className="hd">{demo.head}</li>}
                {demo.rows.map((r) => (
                  <li key={r.t.id}>
                    <b>{r.pct.toFixed(0)}%</b> {r.t.name}{' '}
                    <small className={r.gap >= 0.5 ? 'up' : r.gap <= -0.5 ? 'down' : ''}>
                      ({r.gap >= 0 ? '+' : '−'}
                      {Math.abs(r.gap).toFixed(0)} on {demo.vs})
                    </small>
                  </li>
                ))}
              </ul>
            </dd>
          </>
        )}
        {holder && (
          <>
            <dt>History</dt>
            <dd>
              Currently held by {pword(g, holder)}
              {sinceTxt ? ` since ${sinceTxt}` : ''}.{live && live.party !== holder ? ` ${pword(g, live.party)} ${live.called ? 'wins it' : 'leads'} tonight.` : ''}
            </dd>
          </>
        )}
      </dl>
      {chips.length > 0 && (
        <>
          <div className="tsl-k">Past winning parties</div>
          <div className="tsl-past">
            {chips.map((c, k) => (
              <span key={k} className={`tsl-yr ${c.now && !c.called ? 'lead' : ''}`} style={{ ['--c' as string]: partyColor(g, c.party) }} title={c.now && !c.called ? 'Leading tonight' : undefined}>
                <small>{c.year}</small>
                <b>{short(g, c.party)}</b>
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
