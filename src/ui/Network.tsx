// The player's network: everyone who matters, sorted by how much they like you and how much they
// can do for you. A ring chart (warmer is closer, grouped by who they are) beside a sortable,
// searchable list, and a card for the person you pick with what they offer and how to work them.
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Avatar } from './Avatar';
import { partyColor } from './common';
import { fullName } from '../engine/people';
import { fmtDate } from '../engine/setup';
import { protegeIds } from '../engine/helpers';
import { SEAT_BY_ID } from '../engine/model';
import type { GameState, Person } from '../engine/types';

type Group = 'room' | 'faction' | 'other' | 'media' | 'money' | 'orgs' | 'proteges';
const GROUPS: { id: Group | 'all'; label: string; icon: string }[] = [
  { id: 'all', label: 'Everyone', icon: '🌐' },
  { id: 'room', label: 'Party Room', icon: '🏛️' },
  { id: 'faction', label: 'Your Faction', icon: '🧭' },
  { id: 'other', label: 'Other Parties', icon: '⚖️' },
  { id: 'media', label: 'Media', icon: '🎙️' },
  { id: 'money', label: 'Donors', icon: '💰' },
  { id: 'orgs', label: 'Unions & Lobbies', icon: '🤝' },
  { id: 'proteges', label: 'Protégés', icon: '🌱' },
];
const SECTOR: Group[] = ['room', 'other', 'media', 'money', 'orgs'];
const SECTOR_LABEL: Record<string, string> = { room: 'Party Room', other: 'Other Parties', media: 'Media', money: 'Donors', orgs: 'Unions & Lobbies' };
type Sort = 'warmth' | 'cold' | 'influence' | 'name';

function groupOf(g: GameState, p: Person, mePartyRoom: string): Group {
  if (p.kind === 'journalist') return 'media';
  if (p.kind === 'donor') return 'money';
  if (p.kind === 'unionist' || p.kind === 'lobbyist') return 'orgs';
  if (p.party === mePartyRoom || ((p.party === 'LIB' || p.party === 'LNP') && (mePartyRoom === 'LIB' || mePartyRoom === 'LNP'))) return 'room';
  return 'other';
}

/** How much someone can do for (or to) you, 0 to 10. */
export function influenceOf(g: GameState, p: Person) {
  let x = (p.quality ?? 5) * 0.35;
  if (Object.values(g.leaders).includes(p.id)) x += 6;
  else if (/Prime Minister|Premier|Treasurer|Deputy/.test(p.office ?? '')) x += 5;
  else if (p.portfolio || /Minister|Shadow/.test(p.office ?? '')) x += 3.5;
  if (Object.values(g.partyOrg ?? {}).some((o) => Object.values(o.factionLeaders).includes(p.id))) x += 3;
  if (p.kind === 'journalist') x += 2.5;
  if (p.kind === 'donor') x += 2;
  if (p.kind === 'unionist' || p.kind === 'lobbyist') x += 1.5;
  if (p.party === 'IND' && p.seatId && g.seats[p.seatId]?.memberId === p.id) x += 2.5;
  return Math.max(0, Math.min(10, x));
}

function offers(g: GameState, p: Person, me: Person) {
  const sitting = !!p.seatId && g.seats[p.seatId]?.memberId === p.id;
  if (p.kind === 'journalist') return `Coverage in ${p.outlet ?? 'the press'}: friendly stories, or the leak that sinks you`;
  if (p.kind === 'donor') return `Money for your campaigns${p.org ? ` (${p.org})` : ''}`;
  if (p.kind === 'unionist') return `${p.org ?? 'The union'}: volunteers, endorsements and doorknockers`;
  if (p.kind === 'lobbyist') return `${p.org ?? 'Their industry'}: backing for bills, and money`;
  if (p.party === me.party) return sitting ? `A vote in the party room${p.faction ? ` and a line into their faction` : ''}` : 'A future colleague and a branch vote';
  if (p.party === 'IND' && sitting) return 'A crossbench vote, up for grabs on every bill';
  return sitting ? 'A vote on your bills from across the aisle' : 'A contact in another party';
}

export function Network() {
  const g = useStore((s) => s.game)!;
  const openWiki = useStore((s) => s.openWiki);
  const openModal = useStore((s) => s.openModal);
  const me = g.people[g.player.personId];
  const [group, setGroup] = useState<Group | 'all'>('all');
  const [sort, setSort] = useState<Sort>('influence');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const proteges = protegeIds(g);
  const all = useMemo(() => {
    return Object.values(g.people)
      .filter((p) => {
        if (p.isPlayer || p.alive === false || p.retired || p.kind === 'staffer') return false;
        if (proteges.includes(p.id) || p.kind === 'journalist') return true;
        const sitting = (!!p.seatId && g.seats[p.seatId]?.memberId === p.id) || !!p.senate;
        if (p.kind === 'politician' || p.kind === 'candidate') return sitting ? p.party === me.party || !!p.office || Math.abs(p.warmth) >= 12 : Math.abs(p.warmth) >= 25;
        return Math.abs(p.warmth) >= 8 || !!p.org;
      })
      .map((p) => ({ p, group: groupOf(g, p, me.party), inf: influenceOf(g, p) }));
  }, [g.people, g.week]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: all.length, proteges: all.filter((x) => proteges.includes(x.p.id)).length, faction: all.filter((x) => x.group === 'room' && me.faction && x.p.faction === me.faction).length };
    for (const x of all) c[x.group] = (c[x.group] ?? 0) + 1;
    return c;
  }, [all]);
  const list = all
    .filter((x) => (group === 'all' ? true : group === 'proteges' ? proteges.includes(x.p.id) : group === 'faction' ? x.group === 'room' && !!me.faction && x.p.faction === me.faction : x.group === group))
    .filter((x) => !q || fullName(x.p).toLowerCase().includes(q.toLowerCase()) || (x.p.office ?? '').toLowerCase().includes(q.toLowerCase()) || (x.p.outlet ?? x.p.org ?? '').toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (sort === 'warmth' ? b.p.warmth - a.p.warmth : sort === 'cold' ? a.p.warmth - b.p.warmth : sort === 'name' ? a.p.last.localeCompare(b.p.last) : b.inf - a.inf || b.p.warmth - a.p.warmth));
  const tiers = { inner: all.filter((x) => x.p.warmth >= 50).length, allies: all.filter((x) => x.p.warmth >= 15 && x.p.warmth < 50).length, rivals: all.filter((x) => x.p.warmth <= -15).length };
  const chosen = sel ? g.people[sel] : undefined;
  // the ring chart: the 70 most influential in view, each group in its own sector, warmer nearer the centre
  const ring = list.slice().sort((a, b) => b.inf + Math.abs(b.p.warmth) / 25 - (a.inf + Math.abs(a.p.warmth) / 25)).slice(0, 56);
  const labelled = new Set(ring.slice().sort((a, b) => b.inf - a.inf).slice(0, 6).map((x) => x.p.id));
  const W = 560;
  const H = 470;
  const cx = W / 2;
  const cy = H / 2;
  const R = 205;
  const sectors: (Group | null)[] = group === 'all' ? SECTOR.filter((s) => ring.some((x) => x.group === s)) : [null];
  // each sector's arc is sized by how many people are in it (with a floor so small groups stay readable)
  const secCount = sectors.map((s) => (s ? ring.filter((y) => y.group === s).length : ring.length));
  const secW = secCount.map((n) => Math.max(n, ring.length * 0.1));
  const secTot = secW.reduce((a, b) => a + b, 0);
  const secStart = secW.map((_, i) => -Math.PI / 2 + (secW.slice(0, i).reduce((a, b) => a + b, 0) / secTot) * Math.PI * 2);
  const secSpan = secW.map((w) => (w / secTot) * Math.PI * 2);
  const nodes = ring.map((x) => {
    const si = group === 'all' ? Math.max(0, sectors.indexOf(x.group)) : 0;
    const inSec = ring.filter((y) => (group === 'all' ? y.group === x.group : true)).sort((a, b) => a.p.warmth - b.p.warmth);
    const k = inSec.indexOf(x);
    const a = secStart[si] + secSpan[si] * (0.06 + ((k + 0.5) / Math.max(1, inSec.length)) * 0.88);
    // warmer is closer; a little stagger keeps neighbours apart
    const r = ringR(x.p.warmth) + ((k % 3) - 1) * 8;
    return { ...x, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  });
  return (
    <main className="map-area nw">
      <div className="nw-head">
        <div>
          <b>Your Network</b>
          <span className="tiny muted"> · {all.length} contacts · {tiers.inner} inner circle · {tiers.allies} allies · {tiers.rivals} rivals</span>
        </div>
        <input className="input nw-search" placeholder="Search names, offices, outlets…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search your network" />
      </div>
      <div className="nw-groups" role="tablist">
        {GROUPS.map((x) => (
          <button key={x.id} role="tab" aria-selected={group === x.id} className={group === x.id ? 'on' : ''} onClick={() => setGroup(x.id)}>
            <span aria-hidden="true">{x.icon}</span> {x.label} <b className="num">{counts[x.id] ?? 0}</b>
          </button>
        ))}
      </div>
      <div className="nw-body">
        <section className="nw-chart">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Relationship rings: warmer contacts sit closer to the centre">
            {[{ r: 84, t: 'Inner circle' }, { r: 128, t: 'Allies' }, { r: 170, t: 'Neutral' }, { r: R, t: 'Rivals' }].map((c) => (
              <g key={c.t}>
                <circle cx={cx} cy={cy} r={c.r} className="nw-ring" />
                <text x={cx + 4} y={cy - c.r + 11} className="nw-ring-l">{c.t}</text>
              </g>
            ))}
            {group === 'all' &&
              sectors.map((s, i) => {
                const a = secStart[i] + secSpan[i] / 2;
                const a1 = secStart[i];
                return (
                  <g key={s ?? i}>
                    <line x1={cx} y1={cy} x2={cx + Math.cos(a1) * (R + 12)} y2={cy + Math.sin(a1) * (R + 12)} className="nw-spoke" />
                    <text x={cx + Math.cos(a) * (R + 22)} y={cy + Math.sin(a) * (R + 22)} textAnchor="middle" className="nw-sec-l">{SECTOR_LABEL[s!]}</text>
                  </g>
                );
              })}
            {nodes.map((n) => {
              const on = sel === n.p.id || hover === n.p.id;
              const col = n.p.warmth >= 15 ? 'var(--good)' : n.p.warmth <= -15 ? 'var(--bad)' : 'var(--muted)';
              return (
                <g key={n.p.id} className="nw-node" onClick={() => setSel(n.p.id)} onMouseEnter={() => setHover(n.p.id)} onMouseLeave={() => setHover(null)}>
                  <line x1={cx} y1={cy} x2={n.x} y2={n.y} stroke={col} strokeWidth={on ? 2 : 0.6 + Math.abs(n.p.warmth) / 60} opacity={on ? 0.9 : 0.28} />
                  <circle cx={n.x} cy={n.y} r={5 + n.inf * 0.75} fill={partyColor(g, n.p.kind === 'politician' || n.p.kind === 'candidate' ? n.p.party : undefined)} stroke={proteges.includes(n.p.id) ? '#e5b62b' : on ? 'var(--ink)' : '#fff'} strokeWidth={on || proteges.includes(n.p.id) ? 2.5 : 1.2} />
                  {(on || labelled.has(n.p.id)) && (
                    <text x={n.x} y={n.y - 9 - n.inf * 0.75} textAnchor="middle" className={`nw-name ${on ? 'on' : ''}`}>{n.p.first[0]}. {n.p.last}</text>
                  )}
                </g>
              );
            })}
            <circle cx={cx} cy={cy} r={24} fill={partyColor(g, me.party)} stroke="#fff" strokeWidth={3} />
            <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fill="#fff" fontWeight="700">You</text>
          </svg>
          <div className="nw-key tiny muted">Closer is warmer. Bigger is more influential. Gold ring: your protégé. Click anyone for their card.</div>
        </section>
        <section className="nw-side">
          {chosen ? (
            <PersonCard g={g} p={chosen} me={me} onClose={() => setSel(null)} onWiki={() => openWiki(`person:${chosen.id}`)} onAct={(id) => openModal({ kind: 'action', id, preset: { person: chosen.id } })} />
          ) : (
            <div className="nw-hint small muted">Pick someone on the rings or in the list to see what they can do for you, and how to work them.</div>
          )}
          <div className="nw-list-head">
            <span className="tiny muted">{list.length} shown</span>
            <select className="input sm" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort contacts">
              <option value="influence">Most influential</option>
              <option value="warmth">Warmest first</option>
              <option value="cold">Coldest first</option>
              <option value="name">By name</option>
            </select>
          </div>
          <div className="nw-list">
            {list.slice(0, 120).map(({ p, inf }) => (
              <button key={p.id} className={`nw-row ${sel === p.id ? 'on' : ''}`} onClick={() => setSel(p.id)} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)}>
                <Avatar spec={p.avatar} party={partyColor(g, p.kind === 'politician' || p.kind === 'candidate' ? p.party : undefined)} size={30} rounded="circle" />
                <span className="nw-who">
                  <b className="small">{fullName(p)}{proteges.includes(p.id) ? ' 🌱' : ''}</b>
                  <span className="tiny muted">{roleLine(g, p)}</span>
                </span>
                <span className="nw-meters">
                  <WarmBar v={p.warmth} />
                  <span className="nw-inf" title="Influence">{'●'.repeat(Math.round(inf / 2))}<span className="muted">{'●'.repeat(5 - Math.round(inf / 2))}</span></span>
                </span>
              </button>
            ))}
            {list.length === 0 && <div className="small muted" style={{ padding: 10 }}>Nobody here yet. Coffee meetings and working the phones build your network.</div>}
          </div>
        </section>
      </div>
    </main>
  );
}

/** Distance from you on the rings: the inner circle (50+), allies (15 to 50), neutral, then rivals. */
function ringR(w: number) {
  const band = (v: number, a: number, b: number, r0: number, r1: number) => r0 + ((Math.min(b, Math.max(a, v)) - a) / (b - a)) * (r1 - r0);
  if (w >= 50) return band(-w, -100, -50, 52, 80);
  if (w >= 15) return band(-w, -50, -15, 92, 124);
  if (w > -15) return band(-w, -15, 15, 136, 166);
  return band(-w, 15, 100, 178, 200);
}

function roleLine(g: GameState, p: Person) {
  if (p.kind === 'journalist') return `${p.outlet ?? 'Journalist'}`;
  if (p.kind === 'donor' || p.kind === 'unionist' || p.kind === 'lobbyist') return `${p.office ?? (p.kind === 'donor' ? 'Donor' : p.kind === 'unionist' ? 'Union official' : 'Lobbyist')}${p.org ? `, ${p.org}` : ''}`;
  const seat = p.seatId && g.seats[p.seatId]?.memberId === p.id ? SEAT_BY_ID[p.seatId]?.name : undefined;
  const fac = g.parties[p.party]?.factions.find((f) => f.id === p.faction)?.name;
  return [p.office ?? (seat ? `Member for ${seat}` : p.kind === 'candidate' ? 'Candidate' : 'Politician'), g.parties[p.party]?.short ?? (p.party === 'IND' ? 'Independent' : p.party), fac].filter(Boolean).join(' · ');
}

function WarmBar({ v }: { v: number }) {
  const w = Math.min(50, Math.abs(v) / 2);
  return (
    <span className="nw-warm" title={`Relationship ${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v))}`}>
      <i style={{ width: `${w}%`, [v >= 0 ? 'left' : 'right']: '50%', background: v >= 0 ? 'var(--good)' : 'var(--bad)' } as React.CSSProperties} />
    </span>
  );
}

function PersonCard({ g, p, me, onClose, onWiki, onAct }: { g: GameState; p: Person; me: Person; onClose: () => void; onWiki: () => void; onAct: (id: string) => void }) {
  const inf = influenceOf(g, p);
  const tier = p.warmth >= 50 ? 'Inner circle' : p.warmth >= 15 ? 'Ally' : p.warmth <= -50 ? 'Enemy' : p.warmth <= -15 ? 'Rival' : 'Neutral';
  const recent = [...p.history].slice(-3).reverse();
  const sameParty = p.party === me.party;
  const moves: { id: string; label: string }[] = [
    { id: 'meet', label: '☕ Coffee Meeting' },
    ...(sameParty && (p.kind === 'politician' || p.kind === 'candidate') ? [{ id: 'helpColleague', label: '🫱 Campaign For Them' }] : []),
    ...(p.warmth >= 25 ? [{ id: 'callFavour', label: '🤝 Call In A Favour' }] : []),
    ...(p.kind === 'journalist' ? [{ id: 'leak', label: '🕵️ Background Them' }] : []),
    ...(p.warmth <= -15 && p.kind === 'politician' ? [{ id: 'dirtFile', label: '🗂️ Dig Up Dirt' }] : []),
  ];
  return (
    <div className="nw-card">
      <div className="nw-card-top">
        <Avatar spec={p.avatar} party={partyColor(g, p.kind === 'politician' || p.kind === 'candidate' ? p.party : undefined)} size={56} rounded="circle" />
        <div className="grow">
          <b>{fullName(p)}</b>
          <div className="tiny muted">{roleLine(g, p)}</div>
          <span className={`chip ${p.warmth >= 15 ? 'pos' : p.warmth <= -15 ? 'neg' : ''}`}>{tier}</span>
          {p.grievance && <span className="chip neg">Holds a grudge</span>}
        </div>
        <button className="btn ghost sm" onClick={onClose} aria-label="Close card">✕</button>
      </div>
      <div className="nw-stats">
        <div><span className="tiny muted">Relationship</span><b className={`num ${p.warmth >= 0 ? 'pos-t' : 'neg-t'}`}>{p.warmth >= 0 ? '+' : '−'}{Math.abs(Math.round(p.warmth))}</b><WarmBar v={p.warmth} /></div>
        <div><span className="tiny muted">Influence</span><b className="num">{inf.toFixed(1)}</b><span className="nw-inf">{'●'.repeat(Math.round(inf / 2))}<span className="muted">{'●'.repeat(5 - Math.round(inf / 2))}</span></span></div>
      </div>
      <div className="nw-offer small"><b className="tiny">What they can do for you</b><span>{offers(g, p, me)}</span></div>
      {recent.length > 0 && (
        <div className="nw-hist">
          <b className="tiny">Lately</b>
          {recent.map((h, i) => (
            <div key={i} className="tiny"><span className="muted">{fmtDate(h.date, { month: 'short', year: 'numeric' })}</span> {h.text}</div>
          ))}
        </div>
      )}
      <div className="nw-moves">
        {moves.map((m) => (
          <button key={m.id} className="btn sm" onClick={() => onAct(m.id)}>{m.label}</button>
        ))}
        <button className="btn sm ghost" onClick={onWiki}>Open Page</button>
      </div>
    </div>
  );
}
