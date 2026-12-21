// Pre-selections on screen: the race card (the Elected Times results style), the night itself (as a
// results page or as Elected TV, with ballots counted live), the ranked ballot paper, the prompt when
// the night is in, and the race panel on a seat.
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useStore } from '../store';
import type { GameState, Person } from '../engine/types';
import { seasonsOf, candAvatar, racePoll, resultLine, campaignRaces, nominationsOpen, playerBallotRaces, castBallot, nextNight, myRaces, nominate as nominateEngine, followedJurs, ballotSlots, type PrimarySeason, type PrimaryRace, type PrimaryCand } from '../engine/primaries';
import { Avatar } from './Avatar';
import { Glyph } from './Glyph';
import { fmtDate, addDays } from '../engine/setup';
import { GeoMap } from './GeoMap';
import { JUR, JURISDICTIONS, type JurId } from '../engine/jur';
import { JUR_NAME } from './jurs';
import { protegeIds, withRng } from '../engine/helpers';
import { withJur } from '../engine/switch';
import { sfx } from './sfx';
import { campaignIn, nominateIn, jurLabel } from '../engine/protegeJur';
import { fullName } from '../engine/people';
import { performAction } from '../engine/actions';
import { LogoMark } from './Logo';
import { SEAT_BY_ID } from '../engine/model';
import { candShade } from '../engine/usPrimary';
import { mixHex } from './TimesParts';

/** America: a primary's candidates are shades of the party's colour; nothing is coloured or counted by wing. */
const usWorld = (w: GameState) => ['us', 'usst'].includes(w.settings?.jurisdiction ?? 'federal');
const usParty = (w: GameState, p: string) => (p === 'ALP' ? 'Democratic' : p === 'LIB' ? 'Republican' : w.parties[p]?.short ?? p);

// ---------------------------------------------------------------- worlds and seasons
export type World = { jur: JurId; w: GameState; season: PrimarySeason };
const mainJur = (g: GameState) => (g.settings.jurisdiction ?? 'federal') as JurId;

/** Every pre-selection season in every parliament, newest first. */
export function allSeasons(g: GameState): World[] {
  const out: World[] = seasonsOf(g).map((season) => ({ jur: mainJur(g), w: g, season }));
  for (const [j, o] of Object.entries(g.others ?? {})) if (o) for (const season of seasonsOf(o as GameState)) out.push({ jur: j as JurId, w: o as GameState, season });
  return out.sort((a, b) => (a.season.date < b.season.date ? 1 : a.season.date > b.season.date ? -1 : 0));
}
/** The seasons held together on one night (state and federal pre-selections in the same year). */
export function nightOf(g: GameState, id?: string): World[] {
  const all = allSeasons(g);
  const one = all.find((x) => x.season.id === id) ?? all.find((x) => x.season.done && x.season.kind === 'general');
  if (!one) return [];
  if (one.season.kind === 'by') return [one];
  // the night as the player follows it: their own parliament, their home state's (or the federal), and the one asked for
  const follow = new Set<string>([mainJur(g), ...followedJurs(g), one.jur]);
  // federal first, then the state
  return all.filter((x) => x.season.kind === 'general' && x.season.date === one.season.date && x.season.done && follow.has(x.jur)).sort((a, b) => (a.jur === 'federal' ? -1 : b.jur === 'federal' ? 1 : a.jur === mainJur(g) ? -1 : b.jur === mainJur(g) ? 1 : 0));
}

// ---------------------------------------------------------------- helpers
const PARTY_CODE: Record<string, string> = { ALP: 'ALP', LIB: 'LIB', LNP: 'LNP', NAT: 'NAT', CLP: 'CLP', GRN: 'GRN', ONP: 'ONP', TPM: 'TPM', ACTNZ: 'ACT' };
const PARTY_WORDS = /^(Labor|Labour|Liberal|Liberals?|National|Nationals|Greens?|Party|The)$/i;
/** A faction's abbreviation, party first: Labor Left ALP-L, Liberal Moderates LIB-M, Centre-Right LIB-CR. */
export function factionAbbr(w: GameState, party: string, facId: string) {
  const nz = (w.settings?.jurisdiction ?? 'federal') === 'nz';
  const code = nz ? ({ ALP: 'LAB', LIB: 'NAT', ONP: 'NZF' } as Record<string, string>)[party] ?? PARTY_CODE[party] ?? party : PARTY_CODE[party] ?? party;
  const name = w.parties[party]?.factions.find((f) => f.id === facId)?.name ?? facId;
  const words = name.split(/[\s\-–]+/).filter(Boolean);
  const keep = words.filter((x) => !PARTY_WORDS.test(x));
  const use = keep.length ? keep : words;
  return `${code}-${use.map((x) => x[0]).join('').toUpperCase().slice(0, 3)}`;
}
const facOf = (w: GameState, party: string, id: string) => w.parties[party]?.factions.find((f) => f.id === id);
export const facColor = (w: GameState, party: string, id: string) => facOf(w, party, id)?.color ?? '#8a8f98';
export const facName = (w: GameState, party: string, id: string) => facOf(w, party, id)?.name ?? (id ? id : 'Unaligned');
function inkOn(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#fff';
  const n = parseInt(m[1], 16);
  const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.62 ? '#111' : '#fff';
}
const partyShort = (w: GameState, p: string) => w.parties[p]?.short ?? p;
const contested = (r: PrimaryRace) => r.cands.length > r.places;
const lastRound = (r: PrimaryRace) => r.rounds?.[r.rounds.length - 1] ?? {};
const winnersOf = (r: PrimaryRace) => (r.order ?? []).slice(0, r.places);
const upperLabel = (r: PrimaryRace) => (r.st && /^[A-Z]{2,4}$/.test(r.st) && ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'].includes(r.st) && r.kind === 'upper' ? 'Senate' : 'Council');
const h01 = (t: string) => {
  let h = 2166136261;
  for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10000) / 10000;
};

// ---------------------------------------------------------------- the race card
/** One pre-selection ballot, as the Elected Times prints it: candidate, faction, votes, share, bar. */
export function RaceCard({ w, r, date, reveal = 1, dark = false, people }: { w: GameState; r: PrimaryRace; date: string; reveal?: number; dark?: boolean; people?: Record<string, Person> }) {
  const [after, setAfter] = useState(true);
  const ppl = people ?? w.people;
  const year = Number(date.slice(0, 4));
  const pc = w.parties[r.party]?.color ?? '#666';
  const full = reveal >= 1;
  const unopp = !contested(r);
  const rounds = r.rounds ?? [];
  const showFinal = full && after && rounds.length > 1 && r.places === 1;
  const counts: Record<string, number> = showFinal ? lastRound(r) : Object.fromEntries(Object.entries(rounds[0] ?? {}).map(([k, v]) => [k, Math.round(v * Math.min(1, reveal))]));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const won = full ? winnersOf(r) : [];
  const rows = unopp
    ? r.cands
    : [...r.cands].sort((a, b) => (r.places > 1 && full ? (r.order ?? []).indexOf(a.id) - (r.order ?? []).indexOf(b.id) : (counts[b.id] ?? -1) - (counts[a.id] ?? -1) || (rounds[0]?.[b.id] ?? 0) - (rounds[0]?.[a.id] ?? 0)));
  const max = Math.max(1, ...Object.values(counts));
  const us = usWorld(w);
  const title = us && r.kind === 'seat' ? `${usParty(w, r.party)} Primary` : r.kind === 'seat' ? `${partyShort(w, r.party)} Pre-Selection` : r.kind === 'upper' ? `${partyShort(w, r.party)} ${upperLabel(r)} Ballot` : `${partyShort(w, r.party)} List Ballot`;
  return (
    <div className={`pr-card ${dark ? 'dark' : ''}`} style={{ ['--pc' as string]: pc } as CSSProperties}>
      <div className="pr-hd">
        <b>{title}</b>
        <span>{r.kind === 'seat' ? r.name : r.kind === 'upper' ? r.name : 'Top places on the party list'}</span>
      </div>
      <div className="pr-meta">
        <span>{unopp ? `${us ? 'Filing' : 'Nominations'} closed ${fmtDate(date, { day: 'numeric', month: 'short' })}` : full ? `Latest results from ${fmtDate(date, { day: 'numeric', month: 'short' })}` : `${Math.round(reveal * 100)}% of ${us ? 'the vote' : 'ballots'} counted`}</span>
        <b>{unopp ? 'UNOPPOSED' : full ? <>VOTE TOTALS CERTIFIED <Glyph name="check" size={12} /></> : 'COUNTING'}</b>
      </div>
      <table className="pr-tbl">
        <thead>
          <tr>
            <th>{r.places > 1 ? 'Place · Candidate' : 'Candidate'}</th>
            <th>{us ? 'Status' : 'Faction'}</th>
            {!unopp && <th className="r">Votes</th>}
            {!unopp && <th className="r">Pct.</th>}
            {!unopp && <th aria-hidden="true" />}
          </tr>
        </thead>
        <tbody>
          {rows.map((c, i) => {
            const fc = us ? candShade(r.party, r.cands.indexOf(c), pc) : facColor(w, r.party, c.faction);
            const win = unopp ? i < r.places : won.includes(c.id);
            const v = counts[c.id];
            const out = showFinal && v === undefined;
            const p = ppl[c.id];
            return (
              <tr key={c.id} className={`${win ? 'win' : ''} ${out ? 'out' : ''}`} style={{ ['--fc' as string]: fc, ['--fi' as string]: inkOn(fc) } as CSSProperties}>
                <td className="pr-who">
                  <span className="pr-av"><Avatar spec={candAvatar(ppl, c, year)} party={fc} size={30} rounded="circle" /></span>
                  <span className="pr-nm">
                    {r.places > 1 && full && !unopp && <em className="pr-pl">{(r.order ?? []).indexOf(c.id) + 1}</em>}
                    {c.name}
                    {win && <Glyph name="check" size={13} />}
                    {c.inc ? <small className="pr-inc">{us ? 'Incumbent' : r.kind === 'seat' ? 'MP' : 'Sitting'}</small> : null}
                    {p?.isPlayer && <small className="pr-you">You</small>}
                  </span>
                </td>
                <td className="pr-fac"><i style={{ background: fc }} />{us ? (c.inc ? 'Sitting member' : r.cands.some((y) => y.inc) ? 'Challenger' : 'Candidate') : facName(w, r.party, c.faction)}</td>
                {!unopp && <td className="r num">{out ? <span className="pr-x">Excluded</span> : (v ?? 0).toLocaleString()}</td>}
                {!unopp && <td className="r num"><b>{out ? '' : total ? `${(((v ?? 0) / total) * 100).toFixed(1)}${i === 0 ? '%' : ''}` : '–'}</b></td>}
                {!unopp && <td className="pr-barc">{!out && <span className="pr-bar" style={{ width: `${((v ?? 0) / max) * 100}%`, background: fc }} />}</td>}
              </tr>
            );
          })}
          {!unopp && (
            <tr className="pr-tot">
              <td colSpan={2}>Total reported{showFinal && r.exhausted?.length ? <small> · {r.exhausted[r.exhausted.length - 1]} exhausted</small> : ''}</td>
              <td className="r num">{total.toLocaleString()}</td>
              <td colSpan={2} className="tiny">{full ? (us ? `${r.turnout?.toLocaleString('en-US')} votes cast` : `${r.turnout?.toLocaleString()} of ${r.members.toLocaleString()} members`) : ''}</td>
            </tr>
          )}
        </tbody>
      </table>
      {full && rounds.length > 1 && r.places === 1 && (
        <div className="pr-foot">
          <button className={after ? '' : 'on'} onClick={() => setAfter(false)}>{us ? 'First Round' : 'First Preferences'}</button>
          <button className={after ? 'on' : ''} onClick={() => setAfter(true)}>{us ? 'Final Round' : `After Preferences (${rounds.length - 1} exclusion${rounds.length > 2 ? 's' : ''})`}</button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- faction totals
/** Every faction's first preferences and wins in a party's ballots, like an election-night tally. */
export function FactionTotals({ w, races, party, reveal }: { w: GameState; races: PrimaryRace[]; party: string; reveal?: (r: PrimaryRace) => number }) {
  const P = w.parties[party];
  const mine = races.filter((r) => r.party === party && r.kind === 'seat');
  const rows = (P?.factions ?? []).map((f) => {
    let votes = 0;
    let wins = 0;
    let unopp = 0;
    let cands = 0;
    for (const r of mine) {
      const k = reveal ? reveal(r) : 1;
      for (const c of r.cands) if (c.faction === f.id) {
        cands++;
        votes += Math.round((r.rounds?.[0]?.[c.id] ?? 0) * Math.min(1, k));
      }
      const wid = k >= 1 ? r.order?.[0] : undefined;
      const wc = r.cands.find((c) => c.id === wid);
      if (wc?.faction === f.id) {
        if (contested(r)) wins++;
        else unopp++;
      }
    }
    return { f, votes, wins, unopp, cands };
  }).filter((x) => x.cands > 0).sort((a, b) => b.wins + b.unopp - (a.wins + a.unopp) || b.votes - a.votes);
  const tot = rows.reduce((a, x) => a + x.votes, 0) || 1;
  const seats = rows.reduce((a, x) => a + x.wins + x.unopp, 0) || 1;
  const nC = mine.filter(contested).length;
  return (
    <div className="pr-ft">
      <div className="pr-ft-hd">
        <b>{P?.name ?? party}</b>
        <span>{mine.length} seats · {nC} contested · {mine.length - nC} unopposed</span>
      </div>
      <div className="pr-ft-strip" aria-hidden="true">
        {rows.map((x) => <i key={x.f.id} style={{ width: `${((x.wins + x.unopp) / seats) * 100}%`, background: x.f.color }} />)}
      </div>
      <table className="pr-tbl">
        <thead>
          <tr><th>Faction</th><th className="r">First Prefs</th><th className="r">Pct.</th><th className="r">Won</th><th className="r">Unopp.</th><th className="r">Seats</th></tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.f.id} style={{ ['--fc' as string]: x.f.color } as CSSProperties}>
              <td className="pr-fac"><i style={{ background: x.f.color }} /><b>{x.f.name}</b></td>
              <td className="r num">{x.votes.toLocaleString()}</td>
              <td className="r num"><b>{((x.votes / tot) * 100).toFixed(1)}%</b></td>
              <td className="r num">{x.wins}</td>
              <td className="r num">{x.unopp}</td>
              <td className="r num"><b>{x.wins + x.unopp}</b></td>
            </tr>
          ))}
          <tr className="pr-tot"><td>Total reported</td><td className="r num">{rows.reduce((a, x) => a + x.votes, 0).toLocaleString()}</td><td /><td className="r num">{rows.reduce((a, x) => a + x.wins, 0)}</td><td className="r num">{rows.reduce((a, x) => a + x.unopp, 0)}</td><td className="r num">{rows.reduce((a, x) => a + x.wins + x.unopp, 0)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

function partiesIn(races: PrimaryRace[]) {
  const order = ['ALP', 'LIB', 'LNP', 'NAT', 'CLP', 'GRN', 'ACTNZ', 'ONP', 'TPM'];
  return [...new Set(races.map((r) => r.party))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

function PartyToggle({ w, parties, party, setParty, dark }: { w: GameState; parties: string[]; party: string; setParty: (p: string) => void; dark?: boolean }) {
  return (
    <div className={`pr-ptog ${dark ? 'dark' : ''}`} role="tablist" aria-label="Party">
      {parties.map((p) => (
        <button key={p} role="tab" aria-selected={p === party} className={p === party ? 'on' : ''} style={{ ['--pc' as string]: w.parties[p]?.color ?? '#666' } as CSSProperties} onClick={() => setParty(p)}>
          <i />{partyShort(w, p)}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- the prompt
export function PrimaryPrompt() {
  const g = useStore((s) => s.game);
  const act = useStore((s) => s.act);
  const openModal = useStore((s) => s.openModal);
  const id = g?.primaryWatch;
  if (!g || !id) return null;
  const worlds = nightOf(g, id);
  if (!worlds.length) return null;
  const s0 = worlds[0].season;
  const done = (view?: 'web' | 'live') => {
    act((d) => {
      d.primaryWatch = undefined;
    });
    if (view) openModal({ kind: 'primaries', season: id, view });
  };
  const me = g.people[g.player.personId];
  const myLines = worlds[0].season.races.filter((r) => r.cands.some((c) => c.id === me.id || protegeIds(g).includes(c.id)) && contested(r));
  return <PromptCard worlds={worlds} myLines={myLines.map((r) => ({ id: r.id, line: resultLine(g, r), won: (r.order ?? []).slice(0, r.places).some((x) => x === me.id || protegeIds(g).includes(x)) }))} done={done} />;
}

/** The pre-selection night card: however many of the player's people are on the night, it stays on
 *  the screen: their results fold into a short list that opens to scroll, and Enter (or Escape) gets
 *  past it. */
function PromptCard({ worlds, myLines, done }: { worlds: ReturnType<typeof nightOf>; myLines: { id: string; line: string; won: boolean }[]; done: (view?: 'web' | 'live') => void }) {
  const [open, setOpen] = useState(false);
  const s0 = worlds[0].season;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        done('web');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        done();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [done]);
  const won = myLines.filter((x) => x.won).length;
  const SHOW = 3;
  const shown = open ? myLines : myLines.slice(0, SHOW);
  return (
    <div className="scrim popup-scrim">
      <div className="watch-card pn-card" role="dialog" aria-modal="true" aria-labelledby="pn-title" data-noloc>
        <div className="watch-head" style={{ background: '#121212' }}>
          <LogoMark size={40} />
          <div>
            <div className="watch-kicker">{worlds.map((x) => (x.jur === 'us' ? 'United States' : x.jur === 'usst' ? JURISDICTIONS.usst.name : x.jur === 'federal' ? 'Federal' : JUR_NAME[x.jur])).join(' and ')} · {fmtDate(s0.date)}</div>
            <h2 id="pn-title">{JUR.presidential ? 'Primary Elections: The Results' : 'Pre-Selection Night'}</h2>
          </div>
        </div>
        <div className="watch-body pn-body">
          <p>{JUR.presidential ? 'The primaries are over' : 'The branch ballots are in'}: {s0.races.filter(contested).length} contested {JUR.presidential ? 'primaries' : 'pre-selections'}{worlds.length > 1 ? `, and ${worlds.slice(1).reduce((a, x) => a + x.season.races.filter(contested).length, 0)} more in ${worlds.slice(1).map((x) => JUR_NAME[x.jur]).join(' and ')}` : ''}. Watch the count come in, read the results, or skip to the next week.</p>
          {myLines.length > 0 && (
            <>
              <div className="pn-sum">
                <b>Your people:</b> {won} of {myLines.length} won{myLines.length - won ? `, ${myLines.length - won} lost` : ''}
              </div>
              <div className={`pn-list ${open ? 'open' : ''}`}>
                {shown.map((x) => (
                  <p key={x.id} className={`small watch-why pn-line ${x.won ? 'won' : 'lost'}`}>
                    {x.line}
                  </p>
                ))}
              </div>
              {myLines.length > SHOW && (
                <button className="btn sm pn-more" onClick={() => setOpen(!open)}>
                  {open ? 'Show Fewer' : `Show All ${myLines.length} Results`}
                </button>
              )}
            </>
          )}
        </div>
        <div className="watch-foot pn-foot">
          <span className="tiny muted pn-keys">Enter to skip to the result · Esc for not now</span>
          <button className="btn" onClick={() => done()}>Not Now</button>
          <button className="btn" onClick={() => done('web')} autoFocus>Skip To The Result</button>
          <button className="btn primary" onClick={() => done('live')}>Watch The Count</button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the ballot paper
/** The ballots the player gets: their own parliament's, and their home state's (or the federal one). */
export function ballotsFor(g: GameState): { jur: JurId; w: GameState; r: PrimaryRace }[] {
  const out = playerBallotRaces(g).map((r) => ({ jur: mainJur(g), w: g, r }));
  for (const j of followedJurs(g)) {
    const o = g.others?.[j];
    if (o) for (const r of playerBallotRaces(o)) out.push({ jur: j, w: o, r });
  }
  return out;
}

export function PrimaryBallot({ onClose }: { onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const list = useMemo(() => ballotsFor(g), [g.primary?.id, g.week]);
  const [step, setStep] = useState(0);
  const [nums, setNums] = useState<Record<string, number>>({});
  const cur = list[step];
  const me = g.people[g.player.personId];
  if (!cur) {
    return (
      <div className="pb-wrap">
        <p className="small muted">There is no pre-selection ballot for you to fill in.</p>
        <button className="btn" onClick={onClose}>Close</button>
      </div>
    );
  }
  const { r, w, jur } = cur;
  const year = Number((w.primary?.date ?? g.date).slice(0, 4));
  const n = r.cands.length;
  const k = Object.keys(nums).length;
  const click = (id: string) => {
    if (nums[id]) {
      const v = nums[id];
      setNums(Object.fromEntries(Object.entries(nums).filter(([x]) => x !== id).map(([x, y]) => [x, y > v ? y - 1 : y])));
    } else setNums({ ...nums, [id]: k + 1 });
  };
  const quick = () => {
    // yourself and your protégés first, then your own faction, then the best known
    const order = [...r.cands].sort((a, b) => Number(b.id === me.id || b.id === w.player.personId) - Number(a.id === me.id || a.id === w.player.personId) || Number(protegeIds(g).includes(b.id)) - Number(protegeIds(g).includes(a.id)) || Number(b.faction === me.faction) - Number(a.faction === me.faction) || b.sup - a.sup);
    setNums(Object.fromEntries(order.map((c, i) => [c.id, i + 1])));
  };
  const submit = () => {
    const order = Object.entries(nums).sort((a, b) => a[1] - b[1]).map(([id]) => id);
    act((d) => castBallot(jur === mainJur(d) ? d : d.others![jur]!, r.id, order));
    if (step + 1 < list.length) {
      setStep(step + 1);
      setNums({});
    } else {
      toast(`Your pre-selection ballot${list.length > 1 ? 's are' : ' is'} in the box.`);
      onClose();
    }
  };
  const P = w.parties[r.party];
  const where = jur === mainJur(g) ? '' : jur === 'federal' ? 'Federal · ' : `${JUR_NAME[jur]} State · `;
  const slots = [mainJur(g), ...followedJurs(g)].flatMap((j) => {
    const ww = j === mainJur(g) ? g : g.others?.[j];
    if (!ww) return [];
    const one = JURISDICTIONS[j]?.unicameral;
    const sl = ballotSlots(ww);
    return [...sl.map((x) => ({ j, ...x })), ...(one && sl.length ? [{ j, kind: 'upper' as const, label: 'No upper house', status: 'none' as const, race: undefined }] : [])];
  });
  const jl = (j: JurId) => (j === 'federal' ? 'Federal' : j === 'nz' ? 'New Zealand' : JUR_NAME[j] ?? j);
  return (
    <div className="pb-wrap">
      <div className="pb-slots" aria-label="Your ballots">
        {slots.map((x, i) => (
          <span key={i} className={`pb-slot ${x.status} ${x.race && x.race.id === r.id ? 'on' : ''}`}>
            <small>{jl(x.j)} · {x.kind === 'seat' ? (x.j === 'federal' ? 'House' : JURISDICTIONS[x.j]?.mmp ? 'Electorate' : 'Assembly') : x.j === 'federal' ? 'Senate' : JURISDICTIONS[x.j]?.mmp ? 'List' : 'Council'}</small>
            <b>{x.label}</b>
            <em>{x.status === 'contested' ? `${x.race!.cands.length} nominees` : x.status === 'unopposed' ? 'Unopposed: no vote' : JURISDICTIONS[x.j]?.unicameral && x.kind === 'upper' ? 'One house only' : 'No ballot'}</em>
          </span>
        ))}
      </div>
      <div className="ballot-paper pb-paper" aria-label={`${P?.name ?? r.party} pre-selection ballot paper`}>
        <div className="bp-head">
          <div>
            <div className="bp-house">{P?.name ?? r.party}</div>
            <div className="bp-sub">{where}Pre-Selection Ballot Paper{list.length > 1 ? ` · ${step + 1} of ${list.length}` : ''}</div>
          </div>
          <div className="bp-stamp" aria-hidden="true"><span>Returning</span><span>Officer</span></div>
        </div>
        <div className="bp-state">{r.kind === 'seat' ? r.state : r.kind === 'upper' ? r.name : 'New Zealand'}</div>
        <div className="bp-division">{r.kind === 'seat' ? `Pre-Selection for the ${P?.short ?? r.party} Candidate for ${r.name}` : r.kind === 'upper' ? `The ${P?.short ?? r.party} ${upperLabel(r)} Ticket: ${r.places} places, elected by quota` : `The ${P?.short ?? r.party} List: the top ${r.places} places`}</div>
        <div className="bp-instr">Number the boxes from 1 to {n} in the order of your choice</div>
        <ol className={`bp-list ${n > 8 ? 'two' : ''}`}>
          {r.cands.map((c) => {
            const v = nums[c.id];
            const fc = facColor(w, r.party, c.faction);
            const [first, ...rest] = c.name.split(' ');
            return (
              <li key={c.id} className="bp-row">
                <span className="bp-face" style={{ background: fc }} data-tip={facName(w, r.party, c.faction)}>
                  <Avatar spec={candAvatar(w.people, c, year)} party={fc} size={38} rounded="circle" />
                </span>
                <button className={`bp-box ${v ? 'filled' : ''}`} onClick={() => click(c.id)} aria-label={`Preference for ${c.name}${v ? `: ${v}` : ''}`}>
                  {v ? <span className="bp-num">{v}</span> : null}
                </button>
                <span className="bp-name">
                  <span><b>{rest.join(' ').toUpperCase()}</b>, {first}</span>
                  <span className="bp-party"><i className="pv-fdot" style={{ background: fc }} />{facName(w, r.party, c.faction)}{c.inc ? (r.kind === 'seat' ? ' · Sitting Member' : ' · Sitting') : ''}</span>
                </span>
                {(c.id === me.id || c.id === w.player.personId) && <span className="bp-you">You</span>}
              </li>
            );
          })}
        </ol>
        <div className="bp-foot">Remember... number every box to make your vote count</div>
      </div>
      <div className="ballot-actions">
        <span className={`small ${k === n ? '' : 'muted'}`}>{k === n ? 'Every box is numbered. Your vote is formal.' : `${k} of ${n} boxes numbered`}</span>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" onClick={onClose}>Not Now</button>
          <button className="btn" onClick={quick}>Quick Vote</button>
          <button className="btn" onClick={() => setNums({})} disabled={!k}>Start Again</button>
          <button className="btn primary lg" disabled={k !== n} onClick={submit}>{step + 1 < list.length ? 'Next Ballot' : 'Place In The Ballot Box'}</button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the seat panel
/** The pre-selection races in a seat: who is standing, the branch poll, and the player's options. */
export function PreselSeatCard({ id, jur }: { id: string; jur?: JurId }) {
  const main = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const openModal = useStore((s) => s.openModal);
  const away = !!jur && jur !== JUR.id && !!main.others?.[jur];
  const g = away ? main.others![jur!]! : main;
  const [party, setParty] = useState<string>('');
  const me = main.people[main.player.personId];
  // read the other parliament with its own tables in place
  const info = (away ? (f: () => ReturnType<typeof prep>) => withJur(main, jur!, f) : (f: () => ReturnType<typeof prep>) => f())(() => prep());
  function prep() {
    const live = g.primary && !g.primary.done ? g.primary : undefined;
    const last = !live ? (g.primaryArchive ?? []).filter((x) => x.kind === 'general' && x.races.some((r) => r.seatId === id)).slice(-1)[0] : undefined;
    const season = live ?? last;
    const races = (season?.races ?? []).filter((r) => r.kind === 'seat' && r.seatId === id);
    const cur = races.find((r) => r.party === party) ?? races.find((r) => r.party === me.party) ?? races.find(contested) ?? races[0];
    const nx = nextNight(g);
    return { live, season, races, cur, nx, poll: cur ? racePoll(g, cur) : {}, open: !!live && nominationsOpen(g), result: cur && !live ? resultLine(g, cur) : '' };
  }
  const { live, season, races, cur, nx, poll, open } = info;
  if (!season || !cur) {
    return nx ? <div className="sd-card pv-card"><div className="sd-title">Pre-Selection{away ? ` · ${jurLabel(jur!)}` : ''}</div><p className="tiny muted">Candidates here are chosen on pre-selection night, {fmtDate(nx.night)}. Nominations open in January {nx.year}.</p></div> : null;
  }
  const mine = cur.party === me.party || (me.party === 'LNP' && cur.party === 'LIB');
  const canAct = !!live && (away ? mine && contested(cur) : campaignRaces(g).some((r) => r.id === cur.id));
  const backing = live?.backing?.[cur.id];
  const proIds = protegeIds(main);
  const pros = proIds.map((x) => main.people[x]).filter((p) => p && p.party === cur.party && !cur.cands.some((c) => c.id === p.id) && !(p.seatId && main.seats[p.seatId]?.memberId === p.id));
  const how = { preselLobby: 'canvass', preselEndorse: 'endorse', preselFaction: 'faction' } as const;
  const run = (aid: keyof typeof how, person: string) => { if (aid === 'preselLobby') sfx('ring'); return toast(act((d) => (away ? withRng(d, (rng) => campaignIn(d, rng, jur!, cur.id, person, how[aid])) : performAction(d, aid, { contest: cur.id, person }))) as string); };
  const nom = (person: string) => toast(act((d) => (away ? withRng(d, (rng) => nominateIn(d, rng, jur!, id, person)) : performAction(d, 'protegePresel', { seat: id, person }))) as string);
  const selfNom = () => toast(act((d) => withRng(d, (rng) => nominateEngine(d, rng, id, me.id))) as string);
  return (
    <div className="sd-card pv-card">
      <div className="pv-hd">
        <span className="sd-title">Pre-Selection{away ? <small> · {jurLabel(jur!)}</small> : null} {live ? <small>· ballot {fmtDate(season.date, { day: 'numeric', month: 'short' })}</small> : <small>· {season.year} result</small>}</span>
        <span className="grow" />
        {!live && <button className="btn sm" onClick={() => openModal({ kind: 'primaries', season: season.id, view: 'web' })}>Results ›</button>}
      </div>
      {races.length > 1 && (
        <div className="pv-ptog">
          {races.map((r) => (
            <button key={r.id} className={r.id === cur.id ? 'on' : ''} style={{ ['--pc' as string]: g.parties[r.party]?.color } as CSSProperties} onClick={() => setParty(r.party)}>
              <i />{partyShort(g, r.party)}{contested(r) ? <b>{r.cands.length}</b> : null}
            </button>
          ))}
        </div>
      )}
      <div className="pv-meta tiny muted">
        {partyShort(g, cur.party)} · {cur.members.toLocaleString()} branch members · {contested(cur) ? `${cur.cands.length} nominees` : 'unopposed'}
      </div>
      {live ? (
        <div className="pv-rows">
          {[...cur.cands].sort((a, b) => (poll[b.id] ?? 0) - (poll[a.id] ?? 0)).map((c) => {
            const fc = facColor(g, cur.party, c.faction);
            const sh = poll[c.id] ?? 0;
            const tagged = c.id === me.id ? 'You' : proIds.includes(c.id) ? 'Protégé' : backing === c.id ? 'Backing' : '';
            return (
              <div key={c.id} className="pv-row" style={{ ['--fc' as string]: fc } as CSSProperties}>
                <Avatar spec={candAvatar(g.people, c, season.year)} party={fc} size={30} rounded="circle" />
                <div className="grow">
                  <div className="small"><b>{c.name}</b>{c.inc ? <span className="pr-inc" data-noloc>{JUR.presidential ? 'INC' : 'MP'}</span> : null}{tagged && <span className="you-chip">{tagged}</span>}</div>
                  <div className="tiny muted"><i className="pv-fdot" style={{ background: fc }} />{facName(g, cur.party, c.faction)}</div>
                </div>
                {contested(cur) && (
                  <div className="pv-poll">
                    <b className="num">{Math.round(sh * 100)}%</b>
                    <span className="pv-bar"><i style={{ width: `${sh * 100}%`, background: fc }} /></span>
                  </div>
                )}
                {canAct && contested(cur) && (!backing || backing === c.id || c.id === me.id) && (
                  <div className="pv-acts">
                    <button className="btn sm" onClick={() => run('preselLobby', c.id)} data-tip-title="Canvass Members" data-tip="8 hours, 18 energy. Volunteers multiply it.">Canvass</button>
                    {c.id !== me.id && <button className="btn sm" onClick={() => run('preselEndorse', c.id)} data-tip-title="Campaign For A Candidate" data-tip="4 hours, 2 PC. Your endorsement moves more members the better known you are.">Endorse</button>}
                    <button className="btn sm" onClick={() => run('preselFaction', c.id)} data-tip-title="Call In Faction Numbers" data-tip="3 hours, 4 PC. Strongest for a candidate from your own faction.">Faction</button>
                  </div>
                )}
              </div>
            );
          })}
          {contested(cur) && <div className="tiny muted pv-note">Branch poll of first preferences, ±4 points. Preferences flow mostly within factions.</div>}
        </div>
      ) : (
        <div className="pv-res small">{info.result}</div>
      )}
      {open && mine && (
        <div className="pv-nom">
          {!away && !cur.cands.some((c) => c.id === me.id) && !(me.seatId && g.seats[me.seatId]?.memberId === me.id) && <button className="btn sm" onClick={selfNom}>Nominate Yourself</button>}
          {pros.map((p) => <button key={p.id} className="btn sm" onClick={() => nom(p.id)}>Nominate {fullName(p)}</button>)}
        </div>
      )}
    </div>
  );
}


// ---------------------------------------------------------------- the map mode
/** The Pre-Selections map: each seat coloured by the leading (or winning) candidate's faction. */
export function preselFill(g: GameState, party: string, id: string, fac?: string | null): { fill: string; opacity: number } {
  const season = shownSeason(g);
  const r = season?.races.find((x) => x.kind === 'seat' && x.seatId === id && (x.party === party || (party === 'LIB' && x.party === 'LNP')));
  if (!r) return { fill: '#e4e4e4', opacity: 1 };
  const lead = season!.done ? r.order?.[0] : Object.entries(racePoll(g, r)).sort((a, b) => b[1] - a[1])[0]?.[0];
  const c = r.cands.find((x) => x.id === lead) ?? r.cands[0];
  if (usWorld(g)) {
    // the party's colour by how the primary stands: the sitting member ahead, a new nominee, or the sitting member behind
    const pc = g.parties[r.party]?.color ?? '#6b7280';
    const inc = r.cands.find((x) => x.inc);
    return { fill: inc ? (c?.id === inc.id ? pc : mixHex(pc, '#000000', 0.45)) : mixHex(pc, '#ffffff', 0.45), opacity: contested(r) ? 1 : 0.38 };
  }
  const dim = fac && !r.cands.some((x) => x.faction === fac) ? 0.12 : fac && c?.faction !== fac ? 0.3 : 1;
  return { fill: facColor(g, r.party, c?.faction ?? ''), opacity: (contested(r) ? 1 : 0.38) * dim };
}
/** The season the map shows: the one under way, or the last night of this election cycle. */
export function shownSeason(g: GameState) {
  if (g.primary && !g.primary.done) return g.primary;
  const last = (g.primaryArchive ?? []).filter((x) => x.kind === 'general').slice(-1)[0];
  return last && last.electionDate >= g.date ? last : undefined;
}

const PRIMARY_ORDER = ['ALP', 'LIB', 'LNP', 'NAT', 'CLP', 'GRN', 'ACTNZ', 'ONP', 'TPM'];
/** The Pre-Selections map strip: the night's date and party toggles on one row, the factions below. */
export function PreselStrip({ party, setParty, fac, setFac, w }: { party: string; setParty: (p: string) => void; fac: string | null; setFac: (f: string | null) => void; w?: GameState }) {
  const g0 = useStore((s) => s.game)!;
  const g = w ?? g0;
  const openModal = useStore((s) => s.openModal);
  const select = useStore((s) => s.selectSeat);
  const live = g.primary && !g.primary.done ? g.primary : undefined;
  const season = shownSeason(g);
  const nx = nextNight(g);
  const parties = season ? partiesIn(season.races) : PRIMARY_ORDER.filter((p) => g.parties[p] && !g.parties[p].defunct);
  const mine = live && !w ? myRaces(g) : [];
  const night = season?.date ?? nx?.night;
  const factions = usWorld(g) ? [] : g.parties[party]?.factions ?? [];
  const status = live ? (g.writsIssued ? 'Nominations closed' : g.date < addDays(live.date, -6) ? `Nominations close ${fmtDate(addDays(live.date, -7), { day: 'numeric', month: 'short' })}` : 'Ballots out') : season ? 'Results declared' : nx ? `Nominations open ${fmtDate(nx.open, { day: 'numeric', month: 'short', year: 'numeric' })}` : '';
  return (
    <div className="pv-strip">
      <div className="pv-row1">
        <span className="pv-date"><Glyph name="calendar" size={13} /> Pre-Selections: <b>{night ? fmtDate(night, { day: 'numeric', month: 'long', year: 'numeric' }) : 'none due'}</b></span>
        {parties.length > 0 && <PartyToggle w={g} parties={parties} party={party} setParty={(p) => { setParty(p); setFac(null); }} />}
        {status && <span className="pv-status tiny">{status}</span>}
        {!JUR.presidential && ballotsFor(g0).length > 0 && <button className="btn sm" onClick={() => openModal({ kind: 'primaryBallot' })}>Your Ballot</button>}
        {season?.done && <button className="btn sm" onClick={() => openModal({ kind: 'primaries', season: season.id, view: 'web' })}>Results</button>}
      </div>
      {factions.length > 0 && (
        <div className="pv-row2" role="tablist" aria-label="Faction">
          {factions.map((f) => (
            <button key={f.id} role="tab" aria-selected={fac === f.id} className={fac === f.id ? 'on' : ''} style={{ ['--fc' as string]: f.color, ['--fi' as string]: inkOn(f.color ?? '#777') } as CSSProperties} onClick={() => setFac(fac === f.id ? null : f.id)}>
              <i />{f.name}
            </button>
          ))}
        </div>
      )}
      {mine.length > 0 && (
        <div className="pv-row3">
          {mine.map((r) => (
            <button key={r.id} className="pv-mine tiny" onClick={() => r.seatId && select(r.seatId)}>
              <Glyph name="target" size={11} /> {r.name}: {Math.round((racePoll(g, r)[r.cands.find((c) => c.id === g.player.personId || protegeIds(g).includes(c.id) || c.id === live?.backing?.[r.id])?.id ?? ''] ?? 0) * 100)}%
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The seat tooltip's pre-selection line: who is standing for the party, and the branch poll. */
export function PreselTip({ g, id, party }: { g: GameState; id: string; party: string }) {
  const season = shownSeason(g);
  const r = season?.races.find((x) => x.kind === 'seat' && x.seatId === id && (x.party === party || (party === 'LIB' && x.party === 'LNP')));
  if (!season || !r) return <div className="pv-tip tiny muted">No {partyShort(g, party)} pre-selection here.</div>;
  const poll = season.done ? Object.fromEntries((r.order ?? []).map((cid, i) => [cid, i === 0 ? 1 : 0])) : racePoll(g, r);
  return (
    <div className="pv-tip">
      <div className="tiny"><b>{partyShort(g, r.party)} pre-selection</b> · {contested(r) ? `${r.cands.length} nominees` : 'unopposed'}{season.done ? ' · decided' : ''}</div>
      {[...r.cands].sort((a, b) => (poll[b.id] ?? 0) - (poll[a.id] ?? 0)).slice(0, 4).map((c) => (
        <div key={c.id} className="pv-tip-row tiny">
          <i style={{ background: facColor(g, r.party, c.faction) }} />
          <span className="grow">{c.name}{c.inc ? ' (MP)' : ''}</span>
          {contested(r) && !season.done && <b className="num">{Math.round((poll[c.id] ?? 0) * 100)}%</b>}
          {season.done && r.order?.[0] === c.id && <Glyph name="check" size={11} />}
        </div>
      ))}
    </div>
  );
}
