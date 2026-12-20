// A directly elected head of state: Finland's President of the Republic. Elected for six years by
// direct popular vote; if no candidate wins a majority on the fourth Sunday of January, the top two
// meet in a second round two weeks later. A President may serve two consecutive terms.
//
// The game holds the election on its real dates (28 January and 11 February 2024, as history; next
// 27 January 2030). Each parliamentary party may nominate: a candidate draws on their party's polling,
// their own standing (a presidential election is personal: in 2024 the Greens' Pekka Haavisto ran as
// an independent and took 25.8% against his party's 7%) and the campaign. The incumbent, if eligible,
// starts well ahead. The player can campaign for their party's candidate.
import { JUR } from './jur';
import type { GameState } from './types';
import type { Rng } from './rng';
import { msg, news, log, player } from './helpers';
import { fullName } from './people';

export interface PresCandidate {
  name: string;
  party: string;
  /** personal standing: points added to the party's share of the first-round vote */
  personal: number;
  r1?: number;
  r2?: number;
}
export interface PresElection {
  date: string;
  runoff?: string;
  candidates: PresCandidate[];
  winner: string;
  real?: boolean;
}
export interface PresidentState {
  name: string;
  party: string;
  since: string;
  terms: number;
  next: string;
  history: PresElection[];
  /** the field for the coming election, once the parties have nominated (about four months out) */
  field?: PresCandidate[];
  /** the player's campaigning for their party's candidate (first-round points) */
  push: number;
  /** a first round has been held and the runoff is pending */
  pending?: PresElection;
}

const HISTORY_2024: PresElection = {
  date: '2024-01-28', runoff: '2024-02-11', winner: 'Alexander Stubb', real: true,
  candidates: [
    { name: 'Alexander Stubb', party: 'LIB', personal: 0, r1: 27.21, r2: 51.62 },
    { name: 'Pekka Haavisto', party: 'GRN', personal: 0, r1: 25.8, r2: 48.38 },
    { name: 'Jussi Halla-aho', party: 'PS', personal: 0, r1: 18.99 },
    { name: 'Olli Rehn', party: 'KESK', personal: 0, r1: 15.32 },
    { name: 'Li Andersson', party: 'VAS', personal: 0, r1: 4.89 },
    { name: 'Jutta Urpilainen', party: 'ALP', personal: 0, r1: 4.34 },
    { name: 'Sari Essayah', party: 'KD', personal: 0, r1: 1.48 },
    { name: 'Mika Aaltola', party: 'IND', personal: 0, r1: 1.46 },
    { name: 'Hjallis Harkimo', party: 'LIIK', personal: 0, r1: 0.53 },
  ],
};

export function presidentOf(s: Pick<GameState, 'president'>): PresidentState | undefined {
  if (!JUR.electedPresident) return undefined;
  const g = s as GameState;
  g.president ??= { name: 'Alexander Stubb', party: 'LIB', since: '2024-03-01', terms: 1, next: '2030-01-27', history: [HISTORY_2024], push: 0 };
  return g.president;
}

/** The fourth Sunday of January, six years on. */
function nextAfter(date: string) {
  const y = +date.slice(0, 4) + 6;
  const d = new Date(Date.UTC(y, 0, 1));
  let sundays = 0;
  while (true) {
    if (d.getUTCDay() === 0 && ++sundays === 4) break;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d.toISOString().slice(0, 10);
}
const plusDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
export const daysToPresidential = (s: GameState) => {
  const P = presidentOf(s);
  return P ? Math.round((Date.parse(P.pending?.runoff ?? P.next) - Date.parse(s.date)) / 86400000) : undefined;
};

/** The parties nominate: the incumbent if eligible, the leaders or elder statesmen of the rest. */
function nominate(s: GameState, rng: Rng): PresCandidate[] {
  const P = presidentOf(s)!;
  const out: PresCandidate[] = [];
  const share = (p: string) => (s.national.primary as Record<string, number>)[p === 'LIB' ? 'COAL' : p] ?? 0;
  for (const p of Object.values(s.parties)) {
    if (p.id === 'IND' || p.id === 'OTH' || p.states?.length) continue;
    if (share(p.id) < 2 && p.id !== P.party) continue;
    if (p.id === P.party && P.terms < 2) {
      out.push({ name: P.name, party: p.id, personal: 14 + rng.range(-2, 4) });
      continue;
    }
    // a party's candidate is a figure with a name of their own: a leader, a former minister, a commissioner
    const leader = s.people[s.leaders[p.id]];
    const veterans = Object.values(s.people).filter((x) => x.party === p.id && x.id !== leader?.id && !x.isPlayer && (x.quality ?? 0) >= 6.5);
    const pick = rng.chance(0.45) && veterans.length ? rng.pick(veterans) : leader ?? veterans[0];
    if (!pick) continue;
    out.push({ name: fullName(pick), party: p.id, personal: (pick.quality - 6) * 2.2 + rng.normal(0, 2.5) });
  }
  // one independent from outside politics
  out.push({ name: rng.pick(['Mika Aaltola', 'Jarno Limnell', 'Kirsi Piha', 'Risto Siilasmaa']), party: 'IND', personal: 2 + rng.range(0, 5) });
  return out;
}

function firstRound(s: GameState, field: PresCandidate[], push: number, rng: Rng) {
  const share = (p: string) => (s.national.primary as Record<string, number>)[p === 'LIB' ? 'COAL' : p] ?? 0;
  const me = player(s).party;
  const raw = field.map((c) => Math.max(0.4, share(c.party) * (c.party === 'IND' ? 0 : 0.62) + c.personal + (c.party === me ? push : 0) + rng.normal(0, 1.6)));
  const tot = raw.reduce((a, b) => a + b, 0);
  field.forEach((c, i) => (c.r1 = Math.round((raw[i] / tot) * 10000) / 100));
}
/** How far apart two parties' voters are, for where a beaten candidate's vote goes in the runoff. */
function distance(s: GameState, a: string, b: string) {
  const A = s.parties[a];
  const B = s.parties[b];
  if (!A || !B) return 6;
  return Math.hypot((A.econ ?? 0) - (B.econ ?? 0), (A.social ?? 0) - (B.social ?? 0));
}

export function presidentWeekly(s: GameState, rng: Rng) {
  const P = presidentOf(s);
  if (!P) return;
  const me = player(s);
  const days = Math.round((Date.parse(P.next) - Date.parse(s.date)) / 86400000);
  // nominations, about four months out
  if (!P.field && !P.pending && days <= 125 && days > 0) {
    P.field = nominate(s, rng);
    P.push = 0;
    const mine = P.field.find((c) => c.party === me.party);
    news(s, { outlet: 'Nordic Broadcasting Service', headline: `Presidential election: ${P.field.length} candidates nominated`, tone: 'neutral' });
    msg(s, {
      from: s.chiefOfStaffId, title: `The presidential election: ${P.field.length} candidates`,
      body: `The parties have nominated for the presidential election of ${P.next}: ${P.field.map((c) => `${c.name} (${c.party === 'IND' ? 'independent' : s.parties[c.party]?.short ?? c.party})`).join(', ')}.\n\n${mine ? `${mine.name} carries our colours. You can campaign for ${mine.name.split(' ')[0]} from the Elections tab.` : 'Our party has nominated nobody.'} If nobody wins more than half the vote, the top two meet again two weeks later.`,
      kind: 'info',
    });
  }
  // the first round
  if (P.field && !P.pending && s.date >= P.next) {
    firstRound(s, P.field, P.push, rng);
    const ranked = P.field.slice().sort((a, b) => (b.r1 ?? 0) - (a.r1 ?? 0));
    const el: PresElection = { date: P.next, candidates: P.field, winner: '' };
    const line = ranked.slice(0, 5).map((c) => `${c.name} ${c.r1!.toFixed(1)}%`).join(', ');
    if ((ranked[0].r1 ?? 0) > 50) {
      el.winner = ranked[0].name;
      conclude(s, P, el, ranked[0]);
      log(s, { kind: 'election', text: `Presidential election: ${line}. ${ranked[0].name} is elected in the first round.` });
    } else {
      el.runoff = plusDays(P.next, 14);
      P.pending = el;
      news(s, { outlet: 'Nordic Broadcasting Service', headline: `Presidential election goes to a second round: ${ranked[0].name} against ${ranked[1].name}`, tone: 'neutral' });
      log(s, { kind: 'election', text: `Presidential election, first round: ${line}. Second round on ${el.runoff}.` });
      msg(s, { from: s.chiefOfStaffId, title: `First round: ${ranked[0].name} and ${ranked[1].name} go through`, body: `${line}.\n\nNobody has a majority, so ${ranked[0].name} and ${ranked[1].name} meet in the second round on ${el.runoff}.`, kind: 'info', popup: true });
    }
    P.field = undefined;
    return;
  }
  // the second round
  if (P.pending?.runoff && s.date >= P.pending.runoff) {
    const el = P.pending;
    const [a, b] = el.candidates.slice().sort((x, y) => (y.r1 ?? 0) - (x.r1 ?? 0));
    let va = a.r1 ?? 0;
    let vb = b.r1 ?? 0;
    for (const c of el.candidates) {
      if (c === a || c === b) continue;
      const da = distance(s, c.party, a.party);
      const db = distance(s, c.party, b.party);
      const toA = c.party === 'IND' ? 0.5 : db / Math.max(0.1, da + db);
      va += (c.r1 ?? 0) * toA * 0.9;
      vb += (c.r1 ?? 0) * (1 - toA) * 0.9;
    }
    va += rng.normal(0, 1.8) + (a.party === me.party ? P.push * 0.5 : 0);
    vb += rng.normal(0, 1.8) + (b.party === me.party ? P.push * 0.5 : 0);
    a.r2 = Math.round((va / (va + vb)) * 10000) / 100;
    b.r2 = Math.round((100 - a.r2) * 100) / 100;
    const w = a.r2 >= 50 ? a : b;
    el.winner = w.name;
    P.pending = undefined;
    conclude(s, P, el, w);
    log(s, { kind: 'election', text: `Presidential election, second round: ${a.name} ${a.r2.toFixed(1)}%, ${b.name} ${b.r2.toFixed(1)}%.` });
  }
}

function conclude(s: GameState, P: PresidentState, el: PresElection, w: PresCandidate) {
  const me = player(s);
  const same = w.name === P.name;
  P.history.push(el);
  P.terms = same ? P.terms + 1 : 1;
  P.name = w.name;
  P.party = w.party;
  P.since = plusDays(el.runoff ?? el.date, 18);
  P.next = nextAfter(el.date);
  P.push = 0;
  const pct = w.r2 ?? w.r1 ?? 0;
  news(s, { outlet: 'Nordic Broadcasting Service', headline: `${w.name} ${same ? 're-elected' : 'elected'} President of the Republic with ${pct.toFixed(1)}%`, tone: w.party === me.party ? 'good' : 'neutral' });
  if (w.party === me.party) s.player.pc += 2;
  msg(s, {
    from: s.chiefOfStaffId, title: `${w.name} ${same ? 're-elected' : 'elected'} President`,
    body: `${w.name} (${w.party === 'IND' ? 'independent' : s.parties[w.party]?.short ?? w.party}) wins the presidency with ${pct.toFixed(1)}% and takes office on 1 March. The President leads foreign policy with the government, commands the defence forces and appoints the Prime Minister the Eduskunta elects.${w.party === me.party ? ' A President from our own party lifts everyone who campaigned.' : ''}`,
    kind: 'info', popup: true,
  });
}

/** The player's campaigning for their party's candidate. */
export function presidentialCampaign(s: GameState, strength: number) {
  const P = presidentOf(s);
  if (!P) return 0;
  const add = Math.max(0, Math.min(2.5 - P.push, strength));
  P.push += add;
  return add;
}
