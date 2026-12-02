// Members of parliament are people: some die, some quit, some lose the whip.
// Rates are low (well under 5% of members in a term) except for members who
// have just been sacked, demoted or kicked out of the party room.
import { personalShare } from './independents';
import { SEATS, SEAT_BY_ID } from './model';
import { addHistory, ageOf, fullName, generatePerson } from './people';
import { news, log, partyName, pressure } from './helpers';
import { callByElection, vacateOffices } from './byelection';
import { OUTLETS } from '../data/names';
import { isCoalition } from '../data/parties';
import type { GameState, Person } from './types';
import type { Rng } from './rng';

export const LIFE_MULT = { off: 0, low: 0.5, normal: 1, high: 2 } as const;
export const lifeMult = (s: GameState) => LIFE_MULT[s.settings.lifeEvents ?? 'normal'];

const weeksSince = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / (7 * 864e5);

function isProtected(s: GameState, p: Person) {
  return p.isPlayer || p.id === s.government.pmId || p.id === s.government.oppLeaderId || Object.values(s.leaders).includes(p.id);
}

export function lifeEventsTick(s: GameState, rng: Rng) {
  const m = lifeMult(s);
  if (!m || (s.phase !== 'term' && s.phase !== 'campaign')) return;
  for (const d of SEATS) {
    const seat = s.seats[d.id];
    if (seat.vacant) continue;
    const p = s.people[seat.memberId];
    if (!p || !p.alive || p.retired || isProtected(s, p)) continue;
    const age = ageOf(p, s.date);
    const pDeath = m * (age < 55 ? 0.000004 : age < 65 ? 0.000015 : age < 75 ? 0.00005 : 0.00015);
    if (rng.chance(pDeath)) {
      die(s, rng, p, age);
      continue;
    }
    if (s.phase === 'campaign') continue;
    const sore = !!p.grievance && weeksSince(p.grievance, s.date) < 30;
    const pQuit = m * ((age > 62 ? 0.00009 : 0.00003) + (sore ? 0.012 : 0));
    if (rng.chance(pQuit)) quit(s, rng, p, sore);
  }
}

function die(s: GameState, rng: Rng, p: Person, age: number) {
  const seatId = p.seatId!;
  const how = age > 74 ? 'of natural causes' : rng.pick(['after a short illness', 'suddenly at home', 'after a long battle with cancer', 'of a heart attack']);
  p.alive = false;
  p.retired = true;
  addHistory(p, s.date, `Died in office ${how}, aged ${age}`);
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Vale ${fullName(p)}: Member for ${SEAT_BY_ID[seatId].name} dies aged ${age}`, tone: 'neutral', about: [p.id] });
  log(s, { kind: 'career', text: `${fullName(p)}, ${partyName(s, p.party)} Member for ${SEAT_BY_ID[seatId].name}, died ${how}`, people: [p.id], seats: [seatId] });
  for (const q of Object.values(s.people)) if (q.party === p.party && q.kind === 'politician') q.warmth = Math.min(100, q.warmth + 1);
  callByElection(s, rng, seatId, `${fullName(p)}, the ${partyName(s, p.party)} Member for ${SEAT_BY_ID[seatId].name}, has died ${how}, aged ${age}. Tributes have flowed from across the parliament.`);
}

function quit(s: GameState, rng: Rng, p: Person, sore: boolean) {
  const seatId = p.seatId!;
  const why = sore ? rng.pick(['after being dumped from the front bench', 'saying they had lost confidence in the leadership', 'after months of friction with the party room']) : rng.pick(['for family reasons', 'citing health reasons', 'to take up a role in the private sector', 'after a long career']);
  addHistory(p, s.date, `Resigned as Member for ${SEAT_BY_ID[seatId].name} ${why}`);
  news(s, { outlet: rng.pick(OUTLETS).name, headline: `${fullName(p)} quits Parliament ${why}`, tone: 'neutral', about: [p.id] });
  log(s, { kind: 'career', text: `${fullName(p)} resigned from Parliament ${why}`, people: [p.id], seats: [seatId] });
  callByElection(s, rng, seatId, `${fullName(p)}, the ${partyName(s, p.party)} Member for ${SEAT_BY_ID[seatId].name}, has resigned from Parliament ${why}.`);
}

/** A scandal's consequences for an AI member: stood down, whip removed or resignation. */
export function scandalFallout(s: GameState, rng: Rng, p: Person, what: string) {
  const m = lifeMult(s);
  if (isProtected(s, p)) return;
  if (p.portfolio && rng.chance(0.45)) {
    const role = p.office ?? p.portfolio;
    vacateOffices(s, p);
    p.grievance = s.date;
    addHistory(p, s.date, `Stood down as ${role} over ${what}`);
    news(s, { outlet: rng.pick(OUTLETS).name, headline: `${fullName(p)} stood down as ${role}`, tone: 'bad', about: [p.id] });
  }
  const sitting = !!p.seatId && s.seats[p.seatId]?.memberId === p.id && !s.seats[p.seatId].vacant;
  if (!sitting || !m || s.phase !== 'term') return;
  const r = rng.next();
  if (r < 0.08 * m) {
    addHistory(p, s.date, `Resigned from Parliament over ${what}`);
    news(s, { outlet: rng.pick(OUTLETS).name, headline: `${fullName(p)} quits Parliament over ${what}`, tone: 'bad', about: [p.id] });
    callByElection(s, rng, p.seatId!, `${fullName(p)}, the ${partyName(s, p.party)} Member for ${SEAT_BY_ID[p.seatId!].name}, has resigned from Parliament over ${what}.`);
  } else if (r < 0.18 * m && p.party !== 'IND') loseWhip(s, rng, p, what);
}

export function loseWhip(s: GameState, rng: Rng, p: Person, what: string) {
  const seat = s.seats[p.seatId!];
  const old = p.party;
  vacateOffices(s, p);
  p.party = 'IND';
  p.formerParty = old;
  p.faction = '';
  p.grievance = s.date;
  seat.holder = 'IND';
  if (seat.candidates[old] === p.id) delete seat.candidates[old];
  // most expelled members run again as independents; the rest bow out at the election
  const recontest = personalShare(s, p, p.seatId!) >= 0.16 || rng.chance(0.45);
  if (recontest) seat.candidates.IND = p.id;
  else {
    p.retiringAtElection = true;
    seat.retiring = true;
  }
  const c = generatePerson(s, rng, { party: old, kind: 'candidate', state: SEAT_BY_ID[p.seatId!].state, year: new Date(s.date).getFullYear(), minAge: 28, maxAge: 60 });
  c.seatId = p.seatId;
  seat.candidates[old] = c.id;
  addHistory(c, s.date, `Preselected as ${partyName(s, old)} candidate for ${SEAT_BY_ID[p.seatId!].name}`);
  addHistory(p, s.date, `Lost the ${partyName(s, old)} whip over ${what}; now sits as an independent${recontest ? ' and will recontest as one' : ' and will not recontest'}`);
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(p)} loses the ${partyName(s, old)} whip and moves to the crossbench`, tone: 'bad', about: [p.id] });
  log(s, { kind: 'career', text: `${fullName(p)} lost the ${partyName(s, old)} whip over ${what}`, people: [p.id] });
  pressure(s, old === 'ALP' ? 'ALP' : isCoalition(old) ? 'COAL' : 'OTH', -0.15, 'Events and scandals');
}
