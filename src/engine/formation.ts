// Forming a government after an election with no majority, and the first sitting of the new
// Parliament.
//
// Talks: the two sides (Labor-led and Coalition/National-led) bargain with the parties and
// independents who hold the balance of power. Each side offers policies, parliamentary positions
// (the Speaker's chair, committee chairs) and, for a coalition, seats in Cabinet and the Deputy
// Prime Ministership. A party may join a coalition, give confidence and supply, or sit on the
// crossbench backing neither. Whoever can command a majority (or the most seats) forms the
// government.
//
// The first sitting: the House elects its Speaker, then votes on a motion of confidence in the new
// government. If that fails the Governor-General (or Governor) sends for the Leader of the
// Opposition if they can command the House; otherwise Parliament is dissolved for a snap election.
import { blocPolitics } from './mmp';
import { NORDIC_GOV } from '../data/nordic';
import { SEATS, SEAT_BY_ID, MAJORITY, lastFederal, coalitionSeats } from './model';
import { addHistory, fullName } from './people';
import { clamp, isLeader, log, msg, news, partyName, player, withRng, govLeadIds } from './helpers';
import { ideologyOf, ideologyDistance } from './ideology';
import { isCoalition } from '../data/parties';
import { mmpBlocs, nordicCabinet, sideLead, sideName, seatsNow } from './mmp';
import { JUR } from './jur';
import { addDays } from './setup';
import { formGovernment } from './election';
import { allocateCoalition } from './coalition';
import type { GameState, Person } from './types';
import type { Rng } from './rng';

export type Side = 'left' | 'right';
export type Kind = 'coalition' | 'cs' | 'none';
export interface FormationItem {
  id: string;
  name: string;
  /** political capital it costs the side that offers it */
  pc: number;
  /** what kind of deal it belongs in */
  only?: 'coalition';
  issue?: string;
  /** +1 a left-wing ask, −1 right-wing, 0 neither */
  dir?: number;
}
export interface FormationUnit {
  id: string;
  label: string;
  party: string;
  members: string[];
  seats: number;
  /** +1 leans to the left-led side, −1 to the right */
  lean: number;
  /** the issues it cares most about */
  wants: string[];
  side?: Side | 'none';
  kind?: Kind;
  got?: string[];
}
export interface Formation {
  active: boolean;
  house: number;
  majority: number;
  base: Record<Side, number>;
  units: FormationUnit[];
  /** what each side has put on the table, unit by unit */
  offers: Record<string, Partial<Record<Side, { kind: Kind; items: string[] }>>>;
  /** the player's own unit's position, if they hold the balance */
  myChoice?: { side: Side | 'none'; kind: Kind; demands: string[] };
  result?: { side: Side; total: number; type: 'majority' | 'minority' };
}
export interface FirstSitting {
  date: string;
  speakerId?: string;
  speakerVotes?: { for: number; against: number; rivalId?: string };
  confidence: { ayes: number; noes: number; abstain: number; passed: boolean };
  /** what happened when it failed */
  outcome?: 'commissioned' | 'dissolved';
  second?: { ayes: number; noes: number; abstain: number; passed: boolean; pmId: string };
  snap?: boolean;
  /** the day the new Parliament meets (three weeks after polling day), when the sitting is played out */
  due?: string;
  /** the player has sat through it */
  seen?: boolean;
  /** how the player voted, when they sit in the House */
  myVotes?: { speaker?: 'for' | 'against' | 'abstain'; confidence?: 'aye' | 'no' | 'abstain' };
}

const ISSUE_ITEMS: Record<string, [string, string, number]> = {
  climate: ['A higher 2035 emissions target and an end to new coal and gas', 'climate', 1],
  housing: ['Rent caps and a public housing build', 'housing', 1],
  health: ['Free dental care and more hospital funding', 'health', 1],
  education: ['Fees-free first year of tertiary study', 'education', 1],
  welfare: ['Higher benefits and a child poverty target', 'welfare', 1],
  economy: ['Tax cuts for small business and lower red tape', 'economy', -1],
  immigration: ['Lower immigration targets', 'immigration', -1],
  crime: ['Tougher sentencing and more police', 'crime', -1],
  transport: ['A rail and roads package for the regions', 'transport', 0],
  defence: ['Higher defence spending', 'defence', -1],
};
/** Everything that can be put on the table. */
export function catalogue(): FormationItem[] {
  const pol = Object.entries(ISSUE_ITEMS).map(([id, [name, issue, dir]]) => ({ id: 'pol:' + id, name, pc: 4, issue, dir }));
  return [
    ...pol,
    { id: 'integrity', name: 'A stronger anti-corruption commission', pc: 3, dir: 0 },
    { id: 'local', name: 'Major projects in their members’ electorates', pc: 3, dir: 0 },
    { id: 'chair', name: 'Committee chairs', pc: 2, dir: 0 },
    { id: 'speaker', name: 'The Speaker’s chair', pc: 4, dir: 0 },
    { id: 'min1', name: 'A seat in Cabinet', pc: 3, only: 'coalition', dir: 0 },
    { id: 'min2', name: 'Two more Cabinet posts', pc: 5, only: 'coalition', dir: 0 },
    { id: 'dpm', name: 'The Deputy Prime Ministership', pc: 6, only: 'coalition', dir: 0 },
  ];
}
const ITEM = (id: string) => catalogue().find((x) => x.id === id);

const sideOfLead = (s: GameState): Side => (s.government.bloc === 'labor' ? 'left' : 'right');
/** The player's side in the talks, if they negotiate for a major party. */
export function playerSide(s: GameState): Side | undefined {
  const me = player(s);
  if (!isMember(s, me)) return undefined;
  if (blocPolitics()) {
    const B = mmpBlocs();
    // the largest party of a side leads its talks
    const held = lastFederal(s)?.partySeats ?? seatsNow(s);
    if (B.left.includes(me.party) && me.party === sideLead(held, 'left')) return 'left';
    if (B.right.includes(me.party) && me.party === sideLead(held, 'right')) return 'right';
    if (isLeader(s) && B.left.includes(me.party)) return 'left';
    if (isLeader(s) && B.right.includes(me.party)) return 'right';
    return undefined;
  }
  return me.party === 'ALP' ? 'left' : isCoalition(me.party) ? 'right' : undefined;
}
const isMember = (s: GameState, p?: Person) => !!p && !!p.seatId && s.seats[p.seatId]?.memberId === p.id && !s.seats[p.seatId].vacant;
/** The player's unit, if they hold part of the balance (a crossbench leader or independent). */
export function playerUnit(s: GameState): string | undefined {
  const f = s.formation;
  const me = player(s);
  if (!f || !isMember(s, me)) return undefined;
  const u = f.units.find((x) => x.members.includes(me.id));
  if (!u) return undefined;
  return u.party === 'IND' || s.leaders[u.party] === me.id || !isMember(s, s.people[s.leaders[u.party] ?? '']) ? u.id : undefined;
}

/** Who holds the balance, and how each side stands, after an election. */
export function startFormation(s: GameState, rng: Rng) {
  const rec = lastFederal(s)!;
  const seats = rec.partySeats;
  const house = Object.values(seats).reduce((a, b) => a + b, 0);
  const majority = blocPolitics() ? Math.floor(house / 2) + 1 : MAJORITY;
  const B = mmpBlocs();
  const inLeft = (p: string) => (blocPolitics() ? B.left.includes(p) : p === 'ALP');
  const inRight = (p: string) => (blocPolitics() ? B.right.includes(p) : isCoalition(p));
  const base = { left: 0, right: 0 } as Record<Side, number>;
  for (const [p, n] of Object.entries(seats)) {
    if (inLeft(p)) base.left += n;
    else if (inRight(p)) base.right += n;
  }
  const units: FormationUnit[] = [];
  const members = SEATS.map((d) => s.seats[d.id]).filter((x) => !x.vacant && !inLeft(x.holder) && !inRight(x.holder)).map((x) => s.people[x.memberId]).filter((p): p is Person => !!p);
  for (const p of members) {
    const id = p.party === 'IND' ? p.id : p.party;
    let u = units.find((x) => x.id === id);
    if (!u) {
      const pt = s.parties[p.party];
      const i = ideologyOf(p.beliefs);
      const me = pt && p.party !== 'IND' ? { econ: pt.econ, social: pt.social } : { econ: i.econ, social: i.social };
      const dl = ideologyDistance(me, s.parties[blocPolitics() ? sideLead(seats, 'left') : 'ALP'] ?? s.parties.ALP);
      const dr = ideologyDistance(me, s.parties[blocPolitics() ? sideLead(seats, 'right') : 'LIB'] ?? s.parties.LIB);
      const wants = pt && p.party !== 'IND' ? Object.entries(pt.issues ?? {}).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).map(([k]) => k) : [rng.pick(['integrity', 'health', 'climate', 'transport', 'housing'])];
      if (pt?.flagship?.length) wants.unshift(...pt.flagship.filter((x) => !wants.includes(x)));
      u = { id, label: p.party === 'IND' ? fullName(p) : pt?.name ?? p.party, party: p.party, members: [], seats: 0, lean: clamp((dr - dl) / 10, -1, 1), wants: wants.slice(0, 3) };
      units.push(u);
    }
    u.members.push(p.id);
    u.seats++;
  }
  s.formation = { active: true, house, majority, base, units: units.sort((a, b) => b.seats - a.seats), offers: {} };
  log(s, { kind: 'election', text: `No side won a majority (${base.left}–${base.right} of ${house}). Talks to form a government have begun.` });
  news(s, { outlet: 'The National Ledger', headline: `Hung parliament: ${units.reduce((a, u) => a + u.seats, 0)} seats hold the balance of power`, tone: 'neutral' });
  // the AI sides make their opening offers
  for (const side of ['left', 'right'] as Side[]) if (side !== playerSide(s)) aiOffers(s, side);
  // the talks are shown to the player, who can watch them end; parliaments running in the
  // background (and a count being spectated) settle on their own
  const background = Object.getPrototypeOf(s) !== Object.prototype && Object.getPrototypeOf(s) !== null;
  if ((background || s.flags.spectator) && !playerSide(s) && !playerUnit(s)) concludeFormation(s, rng);
}

/** How much a unit values an item. */
export function appeal(u: FormationUnit, id: string) {
  const it = ITEM(id);
  if (!it) return 0;
  let a = 1;
  if (it.issue && u.wants.includes(it.issue)) a += 2.2;
  if (it.dir) a += it.dir * u.lean * 0.6;
  if (id === 'local') a = 1.5;
  if (id === 'speaker') a = u.seats <= 2 ? 1.6 : 1.1;
  if (id === 'min1') a = 2.4;
  if (id === 'min2') a = u.seats >= 4 ? 2.4 : 0.6;
  if (id === 'dpm') a = u.seats >= 5 ? 2.6 : 0.4;
  if (id === 'chair') a = 0.9;
  if (id === 'integrity') a = u.party === 'IND' ? 2.2 : 1;
  return Math.max(-2, a);
}

/** How a unit rates a side's offer: ideology, what is on the table, and the size of the side. */
export function rateOffer(s: GameState, u: FormationUnit, side: Side) {
  const f = s.formation!;
  const off = f.offers[u.id]?.[side];
  const ideo = u.lean * (side === 'left' ? 1 : -1) * 2.6;
  const items = (off?.items ?? []).reduce((a, id) => a + appeal(u, id), 0);
  const size = (f.base[side] - f.base[side === 'left' ? 'right' : 'left']) * 0.04;
  // the leader of the largest party has the first go at forming a government; the incumbent a little
  const other: Side = side === 'left' ? 'right' : 'left';
  const first = f.base[side] > f.base[other] ? 0.5 : 0;
  const incumbent = sideOfLead(s) === side ? 0.2 : 0;
  return { score: ideo + items + size + first + incumbent, kind: off?.kind ?? 'none' };
}
/** What a unit would do if the talks ended now. */
export function unitVerdict(s: GameState, u: FormationUnit): { side: Side | 'none'; kind: Kind } {
  const f = s.formation!;
  if (playerUnit(s) === u.id && f.myChoice) return { side: f.myChoice.side, kind: f.myChoice.kind };
  const l = rateOffer(s, u, 'left');
  const r = rateOffer(s, u, 'right');
  const best = l.score >= r.score ? { side: 'left' as Side, ...l } : { side: 'right' as Side, ...r };
  if (best.score < 1.4) return { side: 'none', kind: 'none' };
  // a party bigger than the side it leans to will not prop that side up as its junior partner
  if (!blocPolitics() && u.seats > f.base[best.side]) {
    const alt = best.side === 'left' ? r : l;
    const altSide: Side = best.side === 'left' ? 'right' : 'left';
    if (u.seats <= f.base[altSide] && alt.score >= 1.4) return { side: altSide, kind: 'cs' };
    return { side: 'none', kind: 'none' };
  }
  const kind: Kind = best.kind === 'coalition' && best.score >= 3.6 ? 'coalition' : 'cs';
  return { side: best.side, kind };
}

/** The AI side puts its offers on the table: what each unit wants most, a coalition for the big ones. */
function aiOffers(s: GameState, side: Side) {
  const f = s.formation!;
  const need = f.majority - f.base[side];
  for (const u of f.units) {
    const lean = u.lean * (side === 'left' ? 1 : -1);
    if (lean < -0.6 && need > 3) continue; // not worth courting
    const items = catalogue()
      .filter((x) => !x.only)
      .map((x) => ({ id: x.id, a: appeal(u, x.id) }))
      .filter((x) => x.a > 1.2 && (ITEM(x.id)!.dir ?? 0) * (side === 'left' ? 1 : -1) >= 0)
      .sort((a, b) => b.a - a.a)
      .slice(0, need > 0 ? 2 : 1)
      .map((x) => x.id);
    const coalition = blocPolitics() && u.seats >= 4 && need > 0;
    (f.offers[u.id] = f.offers[u.id] ?? {})[side] = { kind: coalition ? 'coalition' : 'cs', items: coalition ? [...items, 'min1', ...(u.seats >= 8 ? ['min2'] : [])] : items };
  }
}

/** The player's side makes (or changes) its offer to a unit. */
export function makeOffer(s: GameState, unitId: string, kind: Kind, items: string[]): string {
  const f = s.formation;
  const side = playerSide(s);
  if (!f || !side) return 'You are not negotiating for either side.';
  const u = f.units.find((x) => x.id === unitId);
  if (!u) return 'Nobody to negotiate with.';
  const clean = items.filter((id) => ITEM(id) && (kind === 'coalition' || ITEM(id)!.only !== 'coalition'));
  const before = f.offers[unitId]?.[side]?.items ?? [];
  const added = clean.filter((id) => !before.includes(id));
  const cost = added.reduce((a, id) => a + ITEM(id)!.pc, 0) + (isLeader(s) ? 0 : added.length);
  if (cost > s.player.pc) return `That offer costs ${cost} political capital; you have ${s.player.pc}.`;
  s.player.pc -= cost;
  (f.offers[unitId] = f.offers[unitId] ?? {})[side] = { kind, items: clean };
  const v = unitVerdict(s, u);
  for (const id of u.members) {
    const p = s.people[id];
    if (p) p.warmth = clamp(p.warmth + added.length * 4, -100, 100);
  }
  return `${u.label} ${v.side === side ? (v.kind === 'coalition' ? 'is ready to join you in coalition' : 'would back you on confidence and supply') : v.side === 'none' ? 'is still weighing it up' : 'still prefers the other side'}.${cost ? ` (${cost} PC)` : ''}`;
}

/** A crossbench player says where they stand and what they want. */
export function declarePosition(s: GameState, side: Side | 'none', kind: Kind, demands: string[]) {
  const f = s.formation;
  if (!f) return '';
  f.myChoice = { side, kind: side === 'none' ? 'none' : kind, demands: demands.slice(0, 4) };
  return side === 'none' ? 'You will sit on the crossbench and judge each bill on its merits.' : `You will ${kind === 'coalition' ? 'join' : 'give confidence and supply to'} the ${side === 'left' ? leftName(s) : rightName(s)} side${demands.length ? `, in return for ${demands.map((d) => ITEM(d)?.name.toLowerCase()).filter(Boolean).join(', ')}` : ''}.`;
}
export const leftName = (s: GameState) => (blocPolitics() ? sideName('left') : partyName(s, 'ALP'));
export const rightName = (s: GameState) => (blocPolitics() ? sideName('right') : JUR.noTpp ? partyName(s, 'LIB') : 'Coalition');

/** Where everyone ends up if the talks end now: each side's total. */
export function projection(s: GameState) {
  const f = s.formation!;
  const t: Record<Side, number> = { ...f.base };
  for (const u of f.units) {
    const v = unitVerdict(s, u);
    if (v.side !== 'none') t[v.side] += u.seats;
  }
  return t;
}

/** End the talks: each unit picks its side, the government is formed, and the new Parliament sits. */
export function concludeFormation(s: GameState, rngIn?: Rng) {
  const run = (rng: Rng) => {
    const f = s.formation!;
    // a crossbench player's demands: the side they back accepts if it needs them and can afford it
    const mine = playerUnit(s);
    for (const u of f.units) {
      let v = unitVerdict(s, u);
      if (u.id === mine && f.myChoice && v.side !== 'none') {
        const side = v.side as Side;
        const need = f.majority - f.base[side] > 0;
        const cost = f.myChoice.demands.reduce((a, d) => a + (ITEM(d)?.pc ?? 3), 0);
        const yes = rng.chance(clamp((need ? 0.85 : 0.45) - cost * 0.025 + (u.seats >= 3 ? 0.1 : 0), 0.1, 0.95));
        if (!yes) {
          msg(s, { from: s.chiefOfStaffId, title: 'Your demands were refused', body: `The ${side === 'left' ? leftName(s) : rightName(s)} side would not agree to everything you asked for. You sit on the crossbench without a deal.`, kind: 'info', popup: true });
          v = { side: 'none', kind: 'none' };
        } else u.got = [...f.myChoice.demands];
      } else if (v.side !== 'none') u.got = f.offers[u.id]?.[v.side as Side]?.items ?? [];
      u.side = v.side;
      u.kind = v.kind;
    }
    const t = projection(s);
    const side: Side = t.left === t.right ? (f.base.left === f.base.right ? sideOfLead(s) : f.base.left > f.base.right ? 'left' : 'right') : t.left > t.right ? 'left' : 'right';
    const total = f.units.filter((u) => u.side === side).reduce((a, u) => a + u.seats, f.base[side]);
    const type = total >= f.majority && f.units.filter((u) => u.side === side && u.kind === 'cs').length === 0 ? 'majority' : 'minority';
    f.result = { side, total, type: total >= f.majority ? (type === 'majority' ? 'majority' : 'minority') : 'minority' };
    f.active = false;
    installGovernment(s, rng, side);
    log(s, { kind: 'election', text: `${side === 'left' ? leftName(s) : rightName(s)} side forms government with ${total} of ${f.house} seats${f.units.filter((u) => u.side === side).length ? `, with ${f.units.filter((u) => u.side === side).map((u) => `${u.label} (${u.kind === 'coalition' ? 'coalition' : 'confidence and supply'})`).join(', ')}` : ''}` });
    // the player's promises and rewards
    const me = player(s);
    const ps = playerSide(s);
    for (const u of f.units) {
      if (!u.got?.length) continue;
      if (ps === u.side) for (const id of u.got) s.player.promises.push(`${ITEM(id)?.name} (deal with ${u.label})`);
      if (u.id === mine) {
        s.player.pc += 4;
        s.player.stats.recognition += 8;
        addHistory(me, s.date, `Won ${u.got.map((d) => ITEM(d)?.name.toLowerCase()).join(', ')} for ${u.kind === 'coalition' ? 'joining the government' : 'confidence and supply'}`);
      }
    }
    openParliament(s, rng);
  };
  if (rngIn) run(rngIn);
  else withRng(s, run);
}

/** Form the government the talks produced: its partners, its confidence-and-supply members, the deals. */
function installGovernment(s: GameState, rng: Rng, side: Side) {
  const f = s.formation;
  const bloc = side === 'left' ? 'labor' : 'coalition';
  const units = f ? f.units.filter((u) => u.side === side) : [];
  const B = mmpBlocs();
  const seats = lastFederal(s)!.partySeats;
  const nc = JUR.nordic ? nordicCabinet(seats, side, s.government) : undefined;
  const sideHead = sideLead(seats, side);
  const blocPartners = nc ? nc.partners : blocPolitics() ? (side === 'left' ? B.left : B.right).filter((p) => p !== sideHead && (seats[p] ?? 0) > 0) : [];
  const coalitionUnits = units.filter((u) => u.kind === 'coalition' && u.party !== 'IND').map((u) => u.party);
  // the Nordic bloc parties outside cabinet support the government from the floor
  const blocSupport = nc ? SEATS.filter((d) => nc.support.includes(s.seats[d.id].holder)).map((d) => s.seats[d.id].memberId) : [];
  const conf = [...units.filter((u) => u.kind === 'cs' || u.party === 'IND').flatMap((u) => u.members), ...blocSupport];
  const total = (f?.base[side] ?? 0) + units.reduce((a, u) => a + u.seats, 0);
  const majority = f?.majority ?? MAJORITY;
  const csSeats = units.filter((u) => u.kind !== 'coalition' || u.party === 'IND').reduce((a, u) => a + u.seats, 0) + (nc ? nc.support.reduce((a, p) => a + (seats[p] ?? 0), 0) : 0);
  formGovernment(s, rng, bloc, total - csSeats >= majority ? 'majority' : 'minority', conf, [...blocPartners, ...coalitionUnits]);
  // the deals: extra Cabinet posts, the Speaker's chair
  const extra: Record<string, number> = {};
  for (const u of units) if (u.kind === 'coalition') extra[u.party] = (u.got ?? []).filter((x) => x === 'min2').length * 2 + ((u.got ?? []).includes('min1') ? 0 : -1);
  if (Object.keys(extra).length && (s.government.partners ?? []).length) allocateCoalition(s, extra);
  const sp = units.find((u) => (u.got ?? []).includes('speaker'));
  if (sp) {
    const pick = sp.members.map((id) => s.people[id]).find((p) => p && !p.isPlayer && !Object.values(s.leaders).includes(p.id));
    if (pick) {
      const old = s.people[s.speakerId ?? ''];
      if (old) old.office = undefined;
      s.speakerId = pick.id;
      pick.office = 'Speaker of the House';
      addHistory(pick, s.date, `Elected Speaker of the ${JUR.house} under the deal with the new government`);
    }
  }
  for (const u of units) for (const id of u.members) addHistory(s.people[id], s.date, u.kind === 'coalition' ? `Joined the new government in coalition` : `Agreed to give the new government confidence and supply`);
}

// ---------------------------------------------------------------- the first sitting
const govSideParties = (s: GameState) => [...govLeadIds(s), ...(s.government.partners ?? [])];

/** Count a confidence motion in the government of the day. */
export function confidenceCount(s: GameState) {
  const f = s.formation;
  const gov = govSideParties(s);
  const conf = new Set(s.government.confidence ?? []);
  const side: Side = s.government.bloc === 'labor' ? 'left' : 'right';
  const other: Side = side === 'left' ? 'right' : 'left';
  let ayes = 0;
  let noes = 0;
  let abstain = 0;
  for (const d of SEATS) {
    const x = s.seats[d.id];
    if (x.vacant || x.memberId === s.speakerId) continue;
    const p = s.people[x.memberId];
    if (!p) continue;
    const u = f?.units.find((y) => y.members.includes(p.id));
    if (gov.includes(x.holder) || conf.has(p.id)) ayes++;
    else if (u) {
      if (u.side === side) ayes++;
      else if (u.side === other) noes++;
      else abstain++;
    } else noes++;
  }
  return { ayes, noes, abstain, passed: ayes > noes };
}

/** The confidence vote party by party, by the same rules as the count itself. */
export function confidenceByParty(s: GameState) {
  const f = s.formation;
  const gov = govSideParties(s);
  const conf = new Set(s.government.confidence ?? []);
  const side: Side = s.government.bloc === 'labor' ? 'left' : 'right';
  const other: Side = side === 'left' ? 'right' : 'left';
  const out: Record<string, { ayes: number; noes: number; abstain: number }> = {};
  for (const d of SEATS) {
    const x = s.seats[d.id];
    if (x.vacant || x.memberId === s.speakerId) continue;
    const p = s.people[x.memberId];
    if (!p) continue;
    const r = (out[x.holder] = out[x.holder] ?? { ayes: 0, noes: 0, abstain: 0 });
    const u = f?.units.find((y) => y.members.includes(p.id));
    if (gov.includes(x.holder) || conf.has(p.id)) r.ayes++;
    else if (u) {
      if (u.side === side) r.ayes++;
      else if (u.side === other) r.noes++;
      else r.abstain++;
    } else r.noes++;
  }
  return out;
}

/** The new Parliament meets: it elects a Speaker, then votes on confidence in the government. */
export function openParliament(s: GameState, rng: Rng) {
  const sp = s.people[s.speakerId ?? ''];
  const houseN = SEATS.filter((d) => !s.seats[d.id].vacant).length;
  const c = confidenceCount(s);
  const contested = s.government.type === 'minority';
  const rival = contested ? SEATS.map((d) => s.people[s.seats[d.id].memberId]).find((p) => p && !p.isPlayer && !govSideParties(s).includes(p.party) && p.quality >= 6 && !Object.values(s.leaders).includes(p.id)) : undefined;
  const forSp = contested ? c.ayes + Math.round(rng.range(0, c.abstain)) : houseN - 1 - Math.round(rng.range(0, 2));
  const sitting: FirstSitting = {
    date: s.date,
    speakerId: sp?.id,
    speakerVotes: { for: forSp, against: contested ? houseN - 1 - forSp : 0, rivalId: rival?.id },
    confidence: c,
    // the House meets three weeks after the election; a deadlocked Parliament is seen at once
    due: addDays(lastFederal(s)?.date ?? s.date, 21),
  };
  s.firstSitting = sitting;
  if (sp) log(s, { kind: 'world', text: `The ${JUR.house} elected ${fullName(sp)} Speaker${contested ? ` (${sitting.speakerVotes!.for}–${sitting.speakerVotes!.against})` : ' unopposed'}` });
  // the Nordic parliaments: negative parliamentarism. A government stands unless a majority votes against it
  if (JUR.nordic && c.noes < Math.floor(houseN / 2) + 1) {
    c.passed = true;
    sitting.confidence = c;
  }
  if (c.passed) {
    log(s, { kind: 'election', text: `The ${JUR.house} expressed confidence in the new government, ${c.ayes}–${c.noes}${c.abstain ? ` with ${c.abstain} abstaining` : ''}` });
    return;
  }
  // the confidence motion fails: can the other side command the House?
  const pm = s.people[s.government.pmId];
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `New government loses confidence vote ${c.noes}–${c.ayes} at the first sitting`, tone: 'bad', about: pm ? [pm.id] : [] });
  const f = s.formation;
  const side: Side = s.government.bloc === 'labor' ? 'left' : 'right';
  const other: Side = side === 'left' ? 'right' : 'left';
  const otherTotal = (f?.base[other] ?? 0) + (f?.units ?? []).filter((u) => u.side === other || u.side === 'none').reduce((a, u) => a + u.seats, 0);
  if (f && otherTotal > houseN / 2) {
    for (const u of f.units) if (u.side === 'none') u.side = other;
    installGovernment(s, rng, other);
    const c2 = confidenceCount(s);
    sitting.outcome = 'commissioned';
    sitting.second = { ...c2, pmId: s.government.pmId };
    news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${JUR.governor} commissions ${fullName(s.people[s.government.pmId])} after the government falls`, tone: 'neutral' });
    log(s, { kind: 'election', text: `The ${JUR.governor} commissioned ${fullName(s.people[s.government.pmId])}, who won a confidence vote ${c2.ayes}–${c2.noes}` });
    if (c2.passed) return;
  }
  // Norway's Storting cannot be dissolved, and a Nordic minority government is tolerated: the larger side governs
  if (JUR.nordic) {
    log(s, { kind: 'election', text: `No majority voted the government out: it governs as a minority, seeking support vote by vote` });
    return;
  }
  sitting.outcome = 'dissolved';
  sitting.snap = true;
  sitting.seen = true;
  s.flags.snapElection = true;
  log(s, { kind: 'election', text: `No government could command the ${JUR.house}. The ${JUR.governor} will dissolve Parliament for a fresh election.` });
}

/** After an election with a clear winner, the new Parliament still meets: Speaker, then confidence. */
export function firstSittingAfterMajority(s: GameState) {
  s.formation = undefined;
  withRng(s, (rng) => openParliament(s, rng));
}

export { ITEM, coalitionSeats, SEAT_BY_ID };

/** The first sitting is ready to be played out: the House has met and the player has not yet seen it. */
export function sittingDue(s: GameState | null | undefined) {
  const fs = s?.firstSitting;
  return !!s && !!fs && !fs.seen && !!fs.due && s.date >= fs.due && s.phase === 'term';
}
