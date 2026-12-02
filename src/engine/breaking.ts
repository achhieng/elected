// Breaking news: candidate controversies, scandals, leaks and good-news stories
// that move polling in particular seats or nationally. Each one pops up for the
// player with a list of its poll impacts.
import { SEATS as ALL_SEATS, SEAT_BY_ID, isListSeat } from './model';
// list places (New Zealand) are not places on the map: stories happen in electorates, and a list
// member's fortunes move with the party vote nationally
const SEATS_ = () => ALL_SEATS.filter((d) => !isListSeat(d.id));
import { addHistory, fullName, generatePerson } from './people';
import { clamp, msg, news, partyName, pressure, inGovernment, pickFresh, approvalHit, incumbencyMult, termsInOffice } from './helpers';
import { LIFE_MULT } from './lifeEvents';
import { OUTLETS } from '../data/names';
import { blocOf, type PollBloc } from '../data/parties';
import { fmtDate } from './setup';
import { JUR } from './jur';
import type { GameState, Person } from './types';
import type { Rng } from './rng';

export interface Impact {
  label: string;
  /** poll points; negative = lost */
  value: number;
  party?: string;
  seatId?: string;
}

/** pressure units -> approximate national poll points */
const PTS = 0.9;

const OLD_POSTS = [
  'old social media posts mocking pensioners',
  'a decade-old blog post on immigration',
  'offensive jokes at a 2016 footy club dinner',
  'leaked group-chat messages about colleagues',
  'past comments praising a foreign regime',
  'an undeclared conflict of interest with a developer',
  'a drink-driving conviction left off their CV',
  'claims they do not live in the electorate',
];
const PARTY_SCANDALS = [
  ['leaked internal memo admits the costings do not add up', 'Leaked memo'],
  ['donations from a property developer under ICAC-style investigation', 'Donations scandal'],
  ['branch-stacking allegations in a state division', 'Branch-stacking'],
  ['a staffer misconduct cover-up claim', 'Cover-up claim'],
  ['a backbencher publicly attacking the leadership', 'Open revolt'],
  ['a travel-expenses rort by a senior member', 'Expenses rort'],
] as const;
const GOOD_NEWS = [
  ['a popular state premier campaigns alongside the leader', 'Premier backing'],
  ['a policy launch gets glowing reviews from economists', 'Policy launch'],
  ['the leader wins the week in a televised debate', 'Debate win'],
  ['a major union and business group jointly endorse the plan', 'Joint endorsement'],
] as const;

const ROTATE = ['ALP', 'LIB', 'NAT', 'LNP', 'GRN', 'ONP'];

function bloc(s: GameState, party: string): PollBloc {
  return blocOf(party, s.parties);
}

/** Candidates (not the player) standing in a seat where the race matters. */
function contestedCandidates(s: GameState) {
  const out: { p: Person; seatId: string; party: string }[] = [];
  for (const d of SEATS_()) {
    const seat = s.seats[d.id];
    if (seat.vacant) continue;
    for (const [party, id] of Object.entries(seat.candidates)) {
      const p = s.people[id];
      if (!p || p.isPlayer || !p.alive || p.retired) continue;
      if (p.id === s.government.pmId || p.id === s.government.oppLeaderId) continue;
      out.push({ p, seatId: d.id, party });
    }
  }
  return out;
}

export function breakingTick(s: GameState, rng: Rng) {
  if (s.phase !== 'term' && s.phase !== 'campaign') return;
  const m = LIFE_MULT[s.settings.breakingNews ?? 'normal'];
  if (!m) return;
  // about one story every 14 weeks in a normal term, more often in a campaign
  const chance = (s.phase === 'campaign' ? 0.13 : 0.07) * m;
  // a long-serving government: the "time for a change" mood builds on its own
  const terms = termsInOffice(s);
  if (terms >= 3 && rng.chance(0.012 * (terms - 2) * m)) return timeForChange(s, rng, terms);
  if (!rng.chance(chance)) return;
  const r = rng.next();
  // scandals are the minority of breaking stories; local, regional and minor-party moments fill the rest
  if (r < 0.18) candidateControversy(s, rng);
  else if (r < 0.3) partyScandal(s, rng);
  else if (r < 0.5) goodNews(s, rng);
  else if (r < 0.7) localIssue(s, rng);
  else if (r < 0.88) regionalEvent(s, rng);
  else minorMoment(s, rng);
}

// ---------------------------------------------------------------- local, regional and minor-party moments
const LOCAL_ISSUES: [string, string, 1 | -1][] = [
  ['the emergency department at the local hospital is to close overnight', 'Hospital fury', -1],
  ['a long-promised bypass has opened ahead of schedule', 'Bypass opens', 1],
  ['the biggest employer in town is cutting hundreds of jobs', 'Factory closure', -1],
  ['flood recovery money is arriving faster than anyone expected', 'Flood funding', 1],
  ['the rebuild of the local high school has been quietly shelved', 'School shelved', -1],
  ['a new train station has finally been confirmed', 'Station confirmed', 1],
  ['the only bank branch in the main street is closing', 'Bank closure', -1],
  ['a new bulk-billing clinic has opened its doors', 'Clinic opens', 1],
];
const REGIONAL: [string, string, 'gov' | 'NAT' | 'GRN' | 'ONP' | 'opp', 1 | -1][] = [
  ['a drought declaration across the farming districts', 'Drought declared', 'NAT', 1],
  ['power bills rising faster than anywhere else in the country', 'Power price shock', 'gov', -1],
  ['ambulances ramped outside every major hospital for a week', 'Ramping crisis', 'gov', -1],
  ['a run of new mining approvals and the jobs that come with them', 'Mining boom', 'gov', 1],
  ['praise for the bushfire recovery effort', 'Fire recovery', 'gov', 1],
  ['a heatwave and rolling blackouts', 'Blackouts', 'gov', -1],
  ['a row over land clearing in koala habitat', 'Habitat row', 'GRN', 1],
  ['a spate of break-ins in regional towns', 'Crime fears', 'ONP', 1],
  ['rents rising faster than wages for a second straight year', 'Rent squeeze', 'opp', 1],
];
const MINOR: [string, string, 'GRN' | 'ONP', 1 | -1][] = [
  ['a viral climate rally fills the streets of every capital', 'Climate rally', 'GRN', 1],
  ['infighting spills into the open at its national council', 'Greens infighting', 'GRN', -1],
  ['its leader dominates the week on cost of living', 'One Nation surge', 'ONP', 1],
  ['a candidate is disendorsed over extremist links', 'One Nation disendorsement', 'ONP', -1],
];
/** the Opposition Leader's party: the main challenger to the government */
const opposition = (s: GameState) => s.people[s.government.oppLeaderId]?.party ?? (s.government.bloc === 'labor' ? 'LIB' : 'ALP');
const regionOf = (id: string) => {
  const d = SEAT_BY_ID[id] as { state?: string; area?: string; region?: string } | undefined;
  if (!d) return '';
  return JUR.id === 'federal' ? d.state ?? '' : d.area ?? d.region ?? '';
};
const REGION_NAME: Record<string, string> = { NSW: 'New South Wales', VIC: 'Victoria', QLD: 'Queensland', WA: 'Western Australia', SA: 'South Australia', TAS: 'Tasmania', ACT: 'the ACT', NT: 'the Northern Territory' };
const wide = () => (JUR.id === 'federal' || JUR.mmp ? 'nationwide' : 'statewide');

/** One seat: a local decision or blow moves the government's vote there, and its main challenger's. */
function localIssue(s: GameState, rng: Rng) {
  const list = SEATS_().filter((d) => !s.seats[d.id].vacant);
  if (!list.length) return;
  const d = rng.pick(list);
  const seat = s.seats[d.id];
  const gov = s.government.party;
  const [what, short, dir] = pickFresh(s, rng, 'localIssues', LOCAL_ISSUES);
  const amt = rng.range(1.2, 3.2) * (dir < 0 ? incumbencyMult(s) : 1);
  seat.localSwing[gov] = (seat.localSwing[gov] ?? 0) + dir * amt;
  const impacts: Impact[] = [{ label: `${partyName(s, gov)} in ${d.name}`, value: dir * amt, party: gov, seatId: d.id }];
  if (dir < 0) {
    const ch = seat.holder !== gov ? seat.holder : opposition(s);
    if (ch && ch !== gov) {
      seat.localSwing[ch] = (seat.localSwing[ch] ?? 0) + amt * 0.6;
      impacts.push({ label: `${partyName(s, ch)} in ${d.name}`, value: amt * 0.6, party: ch, seatId: d.id });
    }
  }
  const headline = `${short} in ${d.name}`;
  present(s, headline, `Voters in ${d.name} have learned that ${what}.
Local members on both sides are already out with statements, and the story is leading the local news.`, impacts, [], headline, dir > 0 ? 'good' : 'bad', rng.pick(OUTLETS).name);
}

/** A state (in a federal game) or a region (in a state game): every seat there moves together. */
function regionalEvent(s: GameState, rng: Rng) {
  const groups: Record<string, string[]> = {};
  for (const d of SEATS_()) {
    if (s.seats[d.id].vacant) continue;
    const r = regionOf(d.id);
    if (r) (groups[r] = groups[r] ?? []).push(d.id);
  }
  const keys = Object.keys(groups).filter((k) => groups[k].length >= 3);
  if (!keys.length) return;
  const reg = rng.pick(keys);
  const [what, short, who, dir] = pickFresh(s, rng, 'regional', REGIONAL);
  let party = who === 'gov' ? s.government.party : who === 'opp' ? opposition(s) : who;
  if (!s.parties[party] || !groups[reg].some((id) => s.seats[id].candidates[party])) party = s.government.party;
  let total = 0;
  for (const id of groups[reg]) {
    const g = dir * rng.range(0.6, 1.6) * (dir < 0 && party === s.government.party ? incumbencyMult(s) : 1);
    s.seats[id].localSwing[party] = (s.seats[id].localSwing[party] ?? 0) + g;
    total += g;
  }
  const name = REGION_NAME[reg] ?? reg;
  const impacts: Impact[] = [{ label: `${partyName(s, party)} across ${name} (${groups[reg].length} seats)`, value: total / groups[reg].length, party }];
  const headline = `${short}: ${partyName(s, party)} ${dir > 0 ? 'gains' : 'feels it'} across ${name}`;
  present(s, headline, `${what[0].toUpperCase()}${what.slice(1)} has ${name} talking.
The party's own research has it ${dir > 0 ? 'picking up support' : 'losing ground'} in every seat there.`, impacts, [], headline, dir > 0 ? 'good' : 'bad', rng.pick(OUTLETS).name);
}

/** The Greens or One Nation have a week that moves their vote across the board. */
function minorMoment(s: GameState, rng: Rng) {
  const options = MINOR.filter(([, , p]) => s.parties[p]);
  if (!options.length) return;
  const [what, short, party, dir] = pickFresh(s, rng, 'minorMoment', options);
  const amt = dir * rng.range(0.25, 0.6);
  pressure(s, bloc(s, party), amt, 'Breaking news');
  // three electorates where the party stands feel it most
  const impacts: Impact[] = [];
  for (const d of SEATS_().filter((x) => s.seats[x.id].candidates[party] && !s.seats[x.id].vacant).sort(() => rng.next() - 0.5).slice(0, 3)) {
    const v = dir * rng.range(1, 3);
    s.seats[d.id].localSwing[party] = (s.seats[d.id].localSwing[party] ?? 0) + v;
    impacts.push({ label: `${partyName(s, party)} in ${d.name}`, value: v, party, seatId: d.id });
  }
  impacts.push({ label: `${partyName(s, party)} ${wide()}`, value: amt * PTS, party });
  present(s, short, `${partyName(s, party)}: ${what}.\nThe pollsters expect it to show up in the next round of numbers.`, impacts, [], short, dir > 0 ? 'good' : 'bad', rng.pick(OUTLETS).name);
}

function present(s: GameState, title: string, body: string, impacts: Impact[], about: string[], headline: string, tone: 'good' | 'bad', outlet: string) {
  news(s, { outlet, headline, tone, about });
  msg(s, { from: outlet, title, body, kind: 'info', read: false, popup: true, data: { breaking: true, outlet, impacts } });
}

function candidateControversy(s: GameState, rng: Rng) {
  const pool = contestedCandidates(s);
  if (!pool.length) return;
  // prefer candidates for the main parties, and the player's own seat a bit more often
  const mine = s.player.personId && s.people[s.player.personId].seatId;
  const weighted = pool.filter((x) => ROTATE.includes(x.party) || x.seatId === mine || rng.chance(0.15));
  const { p, seatId, party } = rng.pick(weighted.length ? weighted : pool);
  const seat = s.seats[seatId];
  const name = SEAT_BY_ID[seatId].name;
  const what = pickFresh(s, rng, 'oldPosts', OLD_POSTS);
  const sitting = seat.memberId === p.id;
  const hit = rng.range(1.5, 4.5);
  const impacts: Impact[] = [];
  p.controversies.push(`${what} (${fmtDate(s.date, { month: 'short', year: 'numeric' })})`);
  p.quality = Math.max(1, p.quality - 1);
  seat.localSwing[party] = (seat.localSwing[party] ?? 0) - hit;
  impacts.push({ label: `${partyName(s, party)} in ${name}`, value: -hit, party, seatId });
  // a rival in the seat picks up some of it
  const rival = Object.keys(seat.candidates).filter((x) => x !== party);
  if (rival.length) {
    const gain = rng.pick(rival);
    const g = hit * rng.range(0.35, 0.6);
    seat.localSwing[gain] = (seat.localSwing[gain] ?? 0) + g;
    impacts.push({ label: `${partyName(s, gain)} in ${name}`, value: g, party: gain, seatId });
  }
  const nat = -rng.range(0.04, 0.12);
  if (party !== 'IND') {
    pressure(s, bloc(s, party), nat, 'Breaking news');
    impacts.push({ label: `${partyName(s, party)} ${wide()}`, value: nat * PTS, party });
  }
  let body = `${fullName(p)}, the ${partyName(s, party)} ${sitting ? 'Member' : 'candidate'} for ${name}, is under fire after ${what} surfaced.`;
  let title = `${fullName(p)} under fire over ${what.split(' ').slice(0, 4).join(' ')}…`;
  // disendorsement (not for sitting members, independents or the player)
  if (!sitting && party !== 'IND' && rng.chance(0.35)) {
    const extra = rng.range(0.5, 2);
    seat.localSwing[party] -= extra;
    impacts[0].value -= extra;
    if (s.phase === 'term') {
      const c = generatePerson(s, rng, { party, kind: 'candidate', state: SEAT_BY_ID[seatId].state, year: new Date(s.date).getFullYear(), minAge: 28, maxAge: 60 });
      c.seatId = seatId;
      seat.candidates[party] = c.id;
      addHistory(c, s.date, `Preselected as ${partyName(s, party)} candidate for ${name} after ${fullName(p)} was disendorsed`);
      body += `\n${partyName(s, party)} has disendorsed them and installed ${fullName(c)} as the new candidate.`;
    } else {
      body += `\n${partyName(s, party)} has disendorsed them, but nominations have closed, so their name stays on the ballot.`;
    }
    addHistory(p, s.date, `Disendorsed as ${partyName(s, party)} candidate for ${name} over ${what}`);
    title = `${partyName(s, party)} dumps ${name} candidate`;
  } else {
    addHistory(p, s.date, `Faced criticism over ${what}`);
    body += sitting ? '\nThey have apologised but say they will not resign.' : '\nThe party is standing by them, for now.';
  }
  present(s, title, body, impacts, [p.id], title, 'bad', rng.pick(OUTLETS).name);
}

function partyScandal(s: GameState, rng: Rng) {
  const parties = ['ALP', 'LIB', 'GRN', 'NAT', 'ONP'].filter((x) => s.parties[x]);
  const weights = parties.map((x) => (inGovernment(s, x) ? 3 : x === 'ALP' || x === 'LIB' ? 2 : 0.6));
  let t = rng.next() * weights.reduce((a, b) => a + b, 0);
  let party = parties[0];
  for (let i = 0; i < parties.length; i++) if ((t -= weights[i]) <= 0) { party = parties[i]; break; }
  const [what, short] = pickFresh(s, rng, 'partyScandals', PARTY_SCANDALS as unknown as [string, string][]);
  const amt = -rng.range(0.25, 0.6);
  pressure(s, bloc(s, party), amt, 'Breaking news');
  const impacts: Impact[] = [{ label: `${partyName(s, party)} ${wide()}`, value: amt * PTS, party }];
  const org = s.partyOrg?.[party];
  if (org) {
    const drop = rng.range(3, 8);
    org.stability = clamp((org.stability ?? 72) - drop, 0, 100);
    impacts.push({ label: `${partyName(s, party)} party unity`, value: -drop });
  }
  // the scandal hits hardest where the party's members are exposed
  const seats = SEATS_().filter((d) => s.seats[d.id].holder === party || s.seats[d.id].holder === (party === 'LIB' ? 'LNP' : party)).sort(() => rng.next() - 0.5).slice(0, 3);
  for (const d of seats) {
    const h = rng.range(1, 3) * (party === s.government.party ? incumbencyMult(s) : 1);
    s.seats[d.id].localSwing[party] = (s.seats[d.id].localSwing[party] ?? 0) - h;
    impacts.push({ label: `${partyName(s, party)} in ${d.name}`, value: -h, party, seatId: d.id });
  }
  const gov = inGovernment(s, party);
  if (gov) {
    approvalHit(s, 'pm', -(rng.range(1, 3)));
    impacts.push({ label: 'Prime Minister approval', value: -2 });
  }
  const outlet = rng.pick(OUTLETS).name;
  const headline = `${short}: ${partyName(s, party)} rocked by ${what}`;
  present(s, headline, `${partyName(s, party)} is reeling after reports of ${what}.\nColleagues are briefing against each other and the story is leading every bulletin.`, impacts, [], headline, 'bad', outlet);
}

function goodNews(s: GameState, rng: Rng) {
  const parties = ['ALP', 'LIB', 'GRN'].filter((x) => s.parties[x]);
  const party = rng.pick(parties);
  const [what, short] = pickFresh(s, rng, 'goodNews', GOOD_NEWS as unknown as [string, string][]);
  const amt = rng.range(0.2, 0.45);
  pressure(s, bloc(s, party), amt, 'Breaking news');
  const impacts: Impact[] = [{ label: `${partyName(s, party)} ${wide()}`, value: amt * PTS, party }];
  const seats = SEATS_().map((d) => ({ d, seat: s.seats[d.id] })).filter((x) => x.seat.candidates[party] && !x.seat.vacant).sort(() => rng.next() - 0.5).slice(0, 3);
  for (const { d, seat } of seats) {
    const g = rng.range(1, 3);
    seat.localSwing[party] = (seat.localSwing[party] ?? 0) + g;
    impacts.push({ label: `${partyName(s, party)} in ${d.name}`, value: g, party, seatId: d.id });
  }
  const headline = `${short}: ${partyName(s, party)} has a good week`;
  present(s, headline, `${what[0].toUpperCase()}${what.slice(1)}. Strategists say it could be worth votes.`, impacts, [], headline, 'good', rng.pick(OUTLETS).name);
}

const FATIGUE: [string, string][] = [
  ['A senior minister is caught out on a decade-old promise the government never kept', 'Broken promise'],
  ['Focus groups describe the government as "tired" and "out of ideas"', 'It\'s time'],
  ['Long-serving backbenchers quietly announce they will not recontest', 'Exodus'],
  ['A cabinet minister is accused of arrogance after dismissing a reporter\'s question', 'Arrogance row'],
];
/** After three or more terms, voters start to tire of a government whatever it does. */
function timeForChange(s: GameState, rng: Rng, terms: number) {
  const gov = s.government.party;
  const [what, short] = pickFresh(s, rng, 'fatigue', FATIGUE);
  const amt = -rng.range(0.2, 0.4);
  pressure(s, bloc(s, gov), amt, 'Government fatigue');
  const ord = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'][terms] ?? `${terms}th`;
  const headline = `${short}: a ${ord}-term government shows its age`;
  present(s, headline, `${what}.\nAfter ${terms} terms in office, every misstep lands harder: pollsters say the "time for a change" mood is setting in.`, [{ label: `${partyName(s, gov)} ${wide()}`, value: amt * incumbencyMult(s) * PTS, party: gov }], [], headline, 'bad', rng.pick(OUTLETS).name);
}
