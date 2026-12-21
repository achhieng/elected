import { daysToLocal, localCampaign, inCouncils, localOf } from './localElections';
import { membersBallot, membersBallotBlock, outsideParliament } from './grassroots';
import { REGIME_MOVES, regimeOf } from './regime';
import { presidentOf, presidentialCampaign } from './president';
import { rankLists } from './listpr';
import { leadBid, runForLeadership } from './usLeadership';
import { candidateIn, help } from './allies';
import { enterUsRun } from './usPrimary';
import { senateRunOpen, presRunOpen, declareRun, campaignTrail, usRun } from './usa';
import { foundFaction, runFactionSlate, pressForPlaces, myFaction } from './subfaction';
import { checkpoints } from './flows';
import { myListPlace, listCutoff } from './partyList';
import { addVolunteers } from './nation';
import { lockLists } from './partyList';
import { keepInBounds } from './helpers';
import { crossCampaignChoices, crossCampaignLabel, playerCrossCampaign } from './crossCampaign';
import { ISSUES, blocOf, isCoalition } from '../data/parties';
import { OUTLETS } from '../data/names';
import { SEAT_BY_ID, SEATS, modelPrimaries, prevPrimaries, seatOutcome, flowFor, lastFederal } from './model';
import { seatPollResult } from './polls';
import { fullName, addHistory, newId } from './people';
import { msg, news, log, player, playerParty, partyName, practise, pressure, playerBloc, clamp, money, skill, isMP, isLeader, isPM, inGovernment, chief, withRng, protegeIds, inParliament, isSenator, approvalHit } from './helpers';
import { playerPersonalVote, addDays, fmtDate } from './setup';
import type { CommissionedPoll, GameState, Person, SkillId } from './types';
import { runSpill, spillEstimate } from './career';
import { myContests, lobbyBranches, openPreselection, canContest } from './preselection';
import { campaignFor, campaignRaces } from './primaries';
import { contestAllSeats, eligibleSeats, playerMerge } from './realign';
import type { NewPartyPlan } from './newParty';
import { seekSenateSpot, senatePreselBlocked } from './senate';
import { committeeWork, lobbyMember, meetLobbyist, speakInDebate, tablePetition } from './parliament';
import { pollMembers, seekEndorsement, retiringLeaders } from './leadership';
import { canIntervene, courtIndependent, recruitToFaction, courtChance, recruitChance } from './defections';
import { donateToParty } from './party';
export { courtChance, recruitChance };
import { syncFactionShares, caucusOf, factionGathering, challengeFactionLeader, joinFaction, createFaction, defect, leaveParty, resignSeat, formBreakaway, recruitPolitician } from './party';
import type { Rng } from './rng';
import { JUR, calledBanner, calledTitle } from './jur';
import { coolPlot } from './destab';
import { gramAfterSocial, gramAfterAction } from './pollygram';
import { chirpFromSocial, chirpGram } from './chirp';

export interface ActionCost {
  hours: number;
  energy: number;
  money?: number;
  pc?: number;
}

export type ActionTarget = 'foundFaction' | 'slate' | 'none' | 'senateRank' | 'seat' | 'seats' | 'adCampaign' | 'issue' | 'person' | 'state' | 'skill' | 'party' | 'amount' | 'social' | 'pitch' | 'faction' | 'breakaway' | 'confirm' | 'presel' | 'colleague' | 'bill' | 'mp' | 'lobbyist' | 'merge' | 'indMP' | 'donate';

/** Player-tab categories, then the Party-tab sections. */
export const PLAYER_CATEGORIES = ['Local Campaign', 'Electorate', 'Campaign', 'Media', 'Money', 'Networking', 'Parliament', 'Personal', 'Dark Arts'] as const;
/** Shown in the Player tab (Parliament has its own tab). */
export const PLAYER_TAB_CATEGORIES = PLAYER_CATEGORIES.filter((c) => c !== 'Parliament');
export const PARTY_SECTIONS = ['Preselection', 'Leadership', 'Leadership Contest', 'Party Actions', 'Your Faction', 'Defection', 'Resignation'] as const;
export type Category = (typeof PLAYER_CATEGORIES)[number] | (typeof PARTY_SECTIONS)[number];

/** Actions your staff can run for you every week. */
// a day off runs first, so the energy it restores is there for the week's other work
export const AUTOMATABLE = ['rest', 'doorKnock', 'volunteers', 'fundraiser', 'onlineAppeal', 'mobileOffice', 'network', 'leaflets', 'partyFundraise', 'barnstorm', 'advertising', 'localAds'];

export interface ActionDef {
  id: string;
  name: string;
  desc: string;
  category: Category;
  icon: string;
  /** a name that depends on the game (e.g. which party you would campaign for) */
  label?: (s: GameState) => string;
  cost: (s: GameState, p?: ActionParams) => ActionCost;
  target: ActionTarget;
  maxTargets?: number;
  unavailable: (s: GameState) => string | null;
  /** not offered at all in this game (e.g. campaigning in another parliament's election in New Zealand, which has none) */
  hidden?: (s: GameState) => boolean;
  run: (s: GameState, rng: Rng, p: ActionParams) => string;
}

export interface ActionParams {
  seat?: string;
  seats?: string[];
  issue?: string;
  person?: string;
  state?: string;
  skill?: SkillId;
  party?: string;
  amount?: number;
  /** advertising: build up a candidate, tear down a rival, or both */
  adType?: 'promote' | 'attack' | 'contrast';
  /** advertising: the candidate the ads promote ('' = the party's candidate in each seat) */
  adFor?: string;
  /** advertising: the party the ads attack ('' = the strongest rival in each seat) */
  adTarget?: string;
  /** social media post */
  topic?: 'issue' | 'policy' | 'party';
  tone?: 'positive' | 'attack' | 'humour' | 'serious';
  /** policy pitch: expand / cut */
  stance?: 'expand' | 'cut';
  /** factions */
  faction?: string;
  factionName?: string;
  /** founding a faction: a sub-faction inside the player's faction, or a new one */
  sub?: 'sub' | 'new';
  /** breakaway party */
  name?: string;
  short?: string;
  /** a three-letter abbreviation for a renamed or new party */
  abbr?: string;
  color?: string;
  plan?: Partial<NewPartyPlan>;
  /** preselection contest */
  contest?: string;
  /** Senate ticket place (1 = top) */
  rank?: number;
  /** a bill before Parliament, and which side the player takes */
  bill?: string;
  side?: 'for' | 'against';
  /** how hard to push: a chat or an offer */
  how?: 'talk' | 'offer' | 'deal' | 'challenge' | 'open';
}

const ownSeat = (s: GameState) => player(s).seatId;
const contesting = (s: GameState) => {
  const p = player(s);
  return !!p.seatId && s.seats[p.seatId]?.candidates[p.party] === p.id;
};
const sittingWeek = (s: GameState) => isSittingWeek(s.date) && s.phase === 'term';

export function isSittingWeek(iso: string) {
  const d = new Date(iso + 'T00:00:00Z');
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  return [2, 3, 5, 6, 8, 9, 10, 11].includes(m) && ((day >= 1 && day <= 7) || (day >= 15 && day <= 21));
}

/**
 * Whose vote campaigning in a seat lifts. Coalition partners campaign for one another: a Liberal
 * campaigning in Queensland lifts the LNP, and in a seat where only the Nationals run, the Nationals.
 * Only in a three-cornered contest (the player's own party running too) does it lift their own party alone.
 */
export function creditParty(s: GameState, seatId: string, party: string) {
  const seat = s.seats[seatId];
  if (!seat || !isCoalition(party)) return party;
  if (seat.candidates[party]) return party;
  const st = SEAT_BY_ID[seatId]?.state;
  if (st === 'QLD' && party !== 'LNP' && (seat.candidates.LNP || seat.holder === 'LNP' || !Object.keys(seat.candidates).some(isCoalition))) return 'LNP';
  if (st === 'NT' && party !== 'CLP' && (seat.candidates.CLP || seat.holder === 'CLP' || !Object.keys(seat.candidates).some(isCoalition))) return 'CLP';
  const partner = Object.keys(seat.candidates).find((p) => isCoalition(p));
  if (partner) return partner;
  if (isCoalition(seat.holder)) return seat.holder;
  return party;
}

/** The election campaign proper: the 60 days before polling day, or once the writs are issued. */
export function campaignPeriod(s: GameState) {
  return s.phase === 'campaign' || (new Date(s.electionDate).getTime() - new Date(s.date).getTime()) / 864e5 <= 60;
}

/** Mark or unmark a seat as one of the player's campaign targets. */
export function toggleTarget(s: GameState, seatId: string) {
  const t = (s.player.targets = s.player.targets ?? []);
  const i = t.indexOf(seatId);
  if (i >= 0) t.splice(i, 1);
  else t.push(seatId);
  return i < 0;
}

function effort(s: GameState, seatId: string, party0: string, amount: number) {
  const party = creditParty(s, seatId, party0);
  const seat = s.seats[seatId];
  const fatigue = 1 / (1 + (seat.visits ?? 0) * 0.035);
  const add = amount * fatigue * (s.phase === 'campaign' ? 1.35 : 1);
  seat.campaign[party] = (seat.campaign[party] ?? 0) + add;
  seat.visits = (seat.visits ?? 0) + 1;
  return add;
}

function gaffeCheck(s: GameState, rng: Rng, base: number) {
  const risk = base * (1 - skill(s, 'history') * 0.05) * (1 - s.player.stats.discipline / 250);
  if (rng.chance(risk)) {
    s.player.stats.popularity -= 2;
    s.player.stats.recognition += 2;
    const outlet = rng.pick(OUTLETS).name;
    const line = rng.pick([
      'mixed up two neighbouring suburbs in front of the cameras',
      'got the price of a loaf of bread wrong by about four dollars',
      'was filmed eating a meat pie with a knife and fork',
      "forgot the name of the local footy team's captain",
      'referred to the wrong state premier in a press conference',
    ]);
    news(s, { outlet, headline: `${fullName(player(s))} ${line}`, tone: 'bad', about: [s.player.personId] });
    return ` But you ${line} and the clip is doing the rounds.`;
  }
  return '';
}

const issueName = (id?: string) => ISSUES.find((i) => i.id === id)?.name ?? 'the economy';
/** How much each issue matters to voters in a particular seat. */
export function localIssueWeights(s: GameState, seatId: string): Record<string, number> {
  const d = SEAT_BY_ID[seatId];
  const w = { ...s.national.salience } as Record<string, number>;
  w.housing += d.demo.renters / 12;
  w.transport += d.cls === 'outer' ? 2 : d.cls === 'rural' ? 1 : 0;
  w.crime += d.cls === 'outer' || d.cls === 'provincial' ? 1 : 0;
  w.climate += d.demo.degree / 15 - 1;
  w.immigration += d.cls === 'outer' ? 1 : 0;
  w.welfare += d.demo.income < 95 ? 1.5 : 0;
  w.economy += d.demo.mining / 4 + d.demo.agriculture / 6;
  return w;
}
/** Campaigning on an issue voters here care about (and your party owns) works better. */
function issueFit(s: GameState, seatId: string, issue?: string) {
  if (!issue) return 1;
  const w = localIssueWeights(s, seatId);
  const max = Math.max(...Object.values(w));
  const stance = s.parties[playerParty(s)]?.issues[issue] ?? 0.3;
  return (0.75 + 0.45 * Math.max(0, w[issue] ?? 0) / Math.max(1, max)) * (0.9 + Math.max(0, stance) * 0.2);
}
/** Volunteers multiply the effect of local, on-the-ground work. */
export function volunteerBoost(s: GameState) {
  return 1 + Math.min(2, Math.sqrt(Math.max(0, s.player.volunteers)) / 12);
}
const skillName = (sk: string) => sk.replace(/([A-Z])/g, ' $1').toLowerCase();

/** The name an action shows in this game. */
export const actionName = (a: ActionDef, s?: GameState | null) => (a.label && s ? a.label(s) : a.name);

export const ACTIONS: ActionDef[] = [
  {
    id: 'doorKnock', name: 'Doorstep Canvassing', label: () => (JUR.mmp ? 'Doorstep Canvassing (Electorate Vote)' : 'Doorstep Canvassing'), icon: '🚪', category: 'Local Campaign',
    desc: 'Knock on doors in your electorate, volunteers multiply the effect.',
    cost: () => ({ hours: 8, energy: 20 }), target: 'none',
    unavailable: (s) => (!ownSeat(s) ? 'You need a home electorate' : null),
    run: (s, rng) => {
      const seatId = ownSeat(s)!;
      const add = effort(s, seatId, playerParty(s), (0.1 + skill(s, 'charisma') * 0.018) * volunteerBoost(s));
      s.player.stats.localPopularity += 1 + rng.int(0, 2);
      practise(s, 'charisma');
      practise(s, 'empathy', 0.5);
      return `You knocked on ${rng.int(140, 260)} doors in ${SEAT_BY_ID[seatId].name}. Local vote +${add.toFixed(2)} pts.`;
    },
  },
  {
    id: 'bbq', name: 'Community Barbecue', icon: '🌭', category: 'Electorate',
    desc: 'Host a sausage sizzle to build local goodwill.',
    cost: () => ({ hours: 6, energy: 10, money: 1500 }), target: 'none',
    unavailable: (s) => (!ownSeat(s) ? 'You need a home electorate' : null),
    run: (s, rng) => {
      const seatId = ownSeat(s)!;
      const add = effort(s, seatId, playerParty(s), 0.06 + skill(s, 'empathy') * 0.012);
      s.player.stats.localPopularity += 2;
      addVolunteers(s, rng.int(2, 6));
      practise(s, 'empathy');
      return `Onions under the sausage, as is proper. ${rng.int(80, 220)} locals turned up. Local vote +${add.toFixed(2)}, a few new volunteers.`;
    },
  },
  {
    id: 'mobileOffice', name: 'Mobile Office And Casework', icon: '📋', category: 'Electorate',
    desc: 'Help constituents with Centrelink, visas and local problems.',
    cost: () => ({ hours: 6, energy: 6 }), target: 'none',
    unavailable: (s) => (!isMP(s) ? 'Only sitting members have an electorate office' : null),
    run: (s) => {
      const seatId = ownSeat(s)!;
      effort(s, seatId, playerParty(s), 0.05);
      s.player.stats.localPopularity += 2;
      s.player.stats.integrity += 1;
      practise(s, 'empathy');
      practise(s, 'management', 0.5);
      return 'You helped 31 constituents and promised to "look into" the roundabout on the main road.';
    },
  },
  {
    id: 'rally', name: 'Hold Rally', icon: '📣', category: 'Campaign',
    desc: 'Speak to a crowd in any seat, big effect, some risk of a gaffe.',
    cost: (s) => ({ hours: 8, energy: 20, money: isLeader(s) ? 15000 : 6000 }), target: 'seat',
    unavailable: () => null,
    run: (s, rng, p) => {
      const seatId = p.seat ?? ownSeat(s)!;
      const leaderMult = isLeader(s) ? 2.2 : s.player.stats.recognition > 40 ? 1.4 : 1;
      const power = (0.18 + skill(s, 'oration') * 0.03 + skill(s, 'charisma') * 0.01) * leaderMult;
      const add = effort(s, seatId, playerParty(s), power);
      if (p.issue) s.national.salience[p.issue] = clamp((s.national.salience[p.issue] ?? 3) + 0.3, 0, 10);
      if (isLeader(s)) pressure(s, playerBloc(s), 0.12 + skill(s, 'oration') * 0.015, 'Campaigning and announcements');
      s.player.stats.recognition += 1;
      practise(s, 'oration', 1.5);
      let extra = '';
      if (rng.chance(0.08)) {
        extra = ' Protesters interrupted the speech, but the crowd rallied behind you.';
        s.player.stats.popularity += 1;
      }
      extra += gaffeCheck(s, rng, 0.06);
      return `A crowd of ${rng.int(300, 2400)} in ${SEAT_BY_ID[seatId].name} heard you speak on ${issueName(p.issue).toLowerCase()}. Local vote +${add.toFixed(2)}.${extra}`;
    },
  },
  {
    id: 'barnstorm', name: 'Campaign On The Ground', label: () => (JUR.mmp ? 'Campaign In Electorates (Electorate Vote)' : 'Campaign On The Ground'), icon: '🚌', category: 'Campaign',
    desc: 'Campaign in person across up to ten seats, Coalition members lift their partner where they have no candidate.',
    cost: (s, p) => {
      const n = Math.max(1, (p?.seats ?? []).length);
      return { hours: 6 * n, energy: 12 * n, money: 2500 * n };
    },
    target: 'seats', maxTargets: 10,
    unavailable: () => null,
    run: (s, rng, p) => {
      const seats = (p.seats ?? []).slice(0, 10);
      if (!seats.length) return 'Pick at least one electorate.';
      const leaderMult = isLeader(s) ? 2 : s.player.stats.recognition > 40 ? 1.35 : 1;
      const tired = seats.length >= 8 ? 0.85 : seats.length >= 4 ? 0.92 : 1;
      if (p.issue) s.national.salience[p.issue] = clamp((s.national.salience[p.issue] ?? 3) + 0.04 * seats.length, 0, 10);
      const parts = seats.map((id) => {
        const vols = id === ownSeat(s) ? volunteerBoost(s) : 1 + (volunteerBoost(s) - 1) * 0.3;
        const add = effort(s, id, playerParty(s), (0.14 + skill(s, 'charisma') * 0.014 + skill(s, 'stamina') * 0.008) * leaderMult * tired * vols * issueFit(s, id, p.issue));
        if (id === ownSeat(s)) s.player.stats.localPopularity += 1;
        const cp = creditParty(s, id, playerParty(s));
        return `${SEAT_BY_ID[id].name} ${cp !== playerParty(s) ? `(${partyName(s, cp)}) ` : ''}+${add.toFixed(2)}`;
      });
      if (isLeader(s)) pressure(s, playerBloc(s), 0.04 * Math.min(6, seats.length), 'Campaigning and announcements');
      s.player.stats.recognition += seats.length;
      practise(s, 'stamina', seats.length * 0.5);
      practise(s, 'charisma', seats.length * 0.4);
      return `You campaigned on the ground${p.issue ? ` on ${issueName(p.issue).toLowerCase()}` : ''} in ${seats.length} electorate${seats.length > 1 ? 's' : ''}: ${parts.join(', ')}.${gaffeCheck(s, rng, 0.03 * seats.length)}`;
    },
  },
  {
    id: 'crossCampaign', name: 'Campaign For The Other Election', label: (s) => crossCampaignLabel(s), icon: '🤝', category: 'Campaign',
    desc: 'Campaign for your side in the other federal or state election under way in your state, leaders draw crowds.',
    cost: () => ({ hours: 10, energy: 16, money: 1500 }), target: 'none',
    hidden: (s) => s.settings.jurisdiction === 'nz',
    unavailable: (s) => {
      const c = crossCampaignChoices(s);
      if (!c.length) return 'No federal or state election campaign is under way in your state';
      return null;
    },
    run: (s, rng) => {
      const out = playerCrossCampaign(s, rng);
      practise(s, 'charisma', 0.8);
      practise(s, 'stamina', 0.6);
      return out;
    },
  },
  {
    id: 'advertising', name: 'Advertising Campaign', icon: '📺', category: 'Campaign',
    desc: 'Positive ads for a candidate, attack ads on a rival party, or both, in any seats you choose.',
    cost: (s, p) => {
      const n = Math.max(1, (p?.seats ?? []).length);
      // ads are produced by agencies: they cost money and a little time, not energy
      return { hours: Math.min(6, 1 + Math.ceil(n / 15)), energy: 0, money: (p?.amount ?? 10000) * n };
    },
    target: 'adCampaign', maxTargets: 150,
    unavailable: (s) => (s.player.money < 1000 ? 'You need at least $1k' : null),
    run: (s, rng, p) => runAds(s, rng, p),
  },
  {
    id: 'fundraiser', name: 'Fundraising Dinner', icon: '🍽️', category: 'Money',
    desc: 'A $250-a-head dinner with supporters, reliable money with no strings.',
    cost: () => ({ hours: 6, energy: 12 }), target: 'none',
    unavailable: () => null,
    run: (s, rng) => {
      const st = s.player.stats;
      const raised = Math.round((6000 + skill(s, 'fundraising') * 2800 + skill(s, 'networking') * 900 + st.recognition * 180) * rng.range(0.7, 1.3) * (isLeader(s) ? 2.5 : 1));
      s.player.money += raised;
      practise(s, 'fundraising', 1.5);
      return `The dinner raised ${money(raised)}. The chicken was dry but the cheques cleared.`;
    },
  },
  {
    id: 'donorLunch', name: 'Big-Donor Lunch', icon: '💼', category: 'Money',
    desc: 'Lunch with a wealthy donor, big money but they expect something back.',
    cost: () => ({ hours: 4, energy: 8 }), target: 'none',
    unavailable: (s) => (s.player.stats.recognition < 15 ? 'Donors need to know who you are (15 Recognition)' : null),
    run: (s, rng) => {
      const raised = Math.round(rng.range(25000, 70000) * (1 + skill(s, 'networking') * 0.06) * (isLeader(s) ? 2 : 1));
      s.player.money += raised;
      s.player.stats.integrity -= 2;
      s.player.scandalRisk += 4;
      practise(s, 'networking');
      return `A donor pledged ${money(raised)} "with no strings attached". Your scandal risk rose. Donations above the disclosure threshold will be published.`;
    },
  },
  {
    id: 'onlineAppeal', name: 'Online Appeal', icon: '📱', category: 'Money',
    desc: 'Ask small donors for money by email and social media.',
    cost: () => ({ hours: 2, energy: 3 }), target: 'none',
    unavailable: () => null,
    run: (s, rng) => {
      const raised = Math.round((500 + s.player.stats.recognition * 140 + s.player.volunteers * 40) * rng.range(0.6, 1.4));
      s.player.money += raised;
      practise(s, 'media', 0.5);
      return `${rng.int(40, 400)} small donors chipped in ${money(raised)}.`;
    },
  },
  {
    id: 'pressConference', name: 'Press Conference', icon: '🎤', category: 'Media',
    desc: 'Front the cameras to raise your profile, Media and Debate decide how it goes.',
    cost: () => ({ hours: 3, energy: 8 }), target: 'issue',
    unavailable: () => null,
    run: (s, rng, p) => {
      const roll = skill(s, 'media') * 0.6 + skill(s, 'debate') * 0.4 + rng.normal(0, 2.2);
      s.player.stats.recognition += 2;
      practise(s, 'media', 1.2);
      if (p.issue) s.national.salience[p.issue] = clamp((s.national.salience[p.issue] ?? 3) + 0.2, 0, 10);
      if (roll > 5) {
        s.player.stats.popularity += 2;
        if (isLeader(s)) pressure(s, playerBloc(s), 0.12, 'Campaigning and announcements');
        return `A sharp press conference on ${issueName(p.issue).toLowerCase()}. You led the evening bulletins.`;
      }
      if (roll < 2) {
        s.player.stats.popularity -= 2;
        if (isLeader(s)) pressure(s, playerBloc(s), -0.1, 'Campaigning and announcements');
        news(s, { outlet: rng.pick(OUTLETS).name, headline: `${fullName(player(s))} flounders under questioning on ${issueName(p.issue).toLowerCase()}`, tone: 'bad', about: [s.player.personId] });
        return 'The journalists smelled blood. You stumbled on a basic question and it led the news.';
      }
      return 'A solid but forgettable press conference.';
    },
  },
  {
    id: 'interview', name: 'Sit-Down Interview', icon: '🎙️', category: 'Media',
    desc: 'Sit down with a political journalist and answer three questions.',
    cost: () => ({ hours: 4, energy: 10 }), target: 'none',
    unavailable: () => null,
    run: () => 'interview',
  },
  {
    id: 'policy', name: 'Policy Announcement', icon: '📜', category: 'Campaign',
    desc: 'Announce a costed commitment, leaders move national polls, candidates win local votes.',
    cost: () => ({ hours: 6, energy: 10, pc: 2 }), target: 'issue',
    unavailable: (s) => (!isMP(s) && !contesting(s) ? 'You must be a member or a candidate' : null),
    run: (s, rng, p) => {
      const issue = p.issue ?? 'economy';
      const stance = s.parties[playerParty(s)]?.issues[issue] ?? 0.3;
      const sal = s.national.salience[issue] ?? 3;
      const quality = skill(s, 'intelligence') * 0.5 + skill(s, 'economics') * 0.3 + rng.normal(0, 1.5);
      s.player.promises.push(`${issueName(issue)} (${fmtDate(s.date, { month: 'short', year: 'numeric' })})`);
      practise(s, 'intelligence');
      if (isLeader(s) || s.player.role === 'frontbencher' || player(s).portfolio) {
        const effect = (0.1 + stance * 0.25 + sal * 0.03) * (quality > 3 ? 1 : -0.6) * (isLeader(s) ? 1.6 : 0.7);
        pressure(s, playerBloc(s), effect, 'Campaigning and announcements');
        s.national.salience[issue] = clamp(sal + 0.5, 0, 10);
        return quality > 3
          ? `Your ${issueName(issue).toLowerCase()} policy landed well with voters and commentators.`
          : 'Economists picked holes in your costings. The policy is now a liability.';
      }
      const add = effort(s, ownSeat(s)!, playerParty(s), 0.15 + sal * 0.015);
      return `You pledged local funding on ${issueName(issue).toLowerCase()}. Local vote +${add.toFixed(2)}.`;
    },
  },
  {
    id: 'listLobby', name: 'Lobby For A Higher List Place', icon: '📋', category: 'Networking',
    desc: 'Work the list-ranking committee and the leader’s office for a higher place on the party list.',
    cost: () => ({ hours: 8, energy: 8, pc: 2 }), target: 'none',
    hidden: () => !JUR.mmp,
    unavailable: (s) => {
      if (playerParty(s) === 'IND') return 'Independents stand no list';
      if (s.partyLists) return 'The lists are locked in for this election';
      if (!myListPlace(s)) return 'You are not on the party list: stand for an electorate or as a list candidate first';
      if (myListPlace(s)!.place === 1) return 'You are already at the top of the list';
      return null;
    },
    run: (s, rng) => {
      const before = myListPlace(s)!;
      const gain = 1 + skill(s, 'networking') * 0.12 + skill(s, 'persuasion') * 0.08 + rng.next();
      s.player.listBoost = (s.player.listBoost ?? 0) + gain;
      practise(s, 'networking', 1);
      const after = myListPlace(s)!;
      const cut = listCutoff(s, after.party);
      const outlook = !cut ? 'The party is polling below the threshold, so no list place is safe yet.' : after.place <= cut ? `On current polling the list elects about ${cut}: you would be in.` : `On current polling the list elects about ${cut}: you need to climb ${after.place - cut} more.`;
      return after.place < before.place ? `The ranking committee moves you up from #${before.place} to #${after.place} of ${after.of}. ${outlook}` : `You make your case, but you stay at #${after.place} for now. ${outlook}`;
    },
  },
  // a dominant-party state: the opposition's fight for the right to stand (engine/regime.ts)
  ...REGIME_MOVES.map((m): ActionDef => ({
    id: m.id, name: m.name, desc: m.desc, icon: '🕯️', category: 'Party Actions', target: 'none',
    cost: () => m.cost,
    hidden: () => !JUR.oneParty,
    unavailable: (s) => {
      const R = regimeOf(s);
      if (!R) return 'Not in this country';
      if (playerParty(s) !== R.party) return `Only ${s.parties[R.party]?.short ?? 'the opposition'} has this fight`;
      return m.unavailable?.(s, R) ?? null;
    },
    run: (s, rng) => m.run(s, regimeOf(s)!, rng, (k) => skill(s, k as Parameters<typeof skill>[1])),
  })),
  {
    id: 'presCampaign', name: 'Campaign For The Presidency', icon: '🏛️', category: 'Campaign',
    desc: 'Tour the market squares and the television studios for your party’s presidential candidate.',
    cost: () => ({ hours: 10, energy: 10, money: 1500 }), target: 'none',
    hidden: () => !JUR.electedPresident,
    unavailable: (s) => {
      const P = presidentOf(s);
      if (!P) return 'No presidential election here';
      const field = P.pending?.candidates ?? P.field;
      if (!field) return `The parties nominate about four months before the election (${P.next})`;
      const mine = P.pending ? P.pending.candidates.slice().sort((a, b) => (b.r1 ?? 0) - (a.r1 ?? 0)).slice(0, 2).find((c) => c.party === playerParty(s)) : field.find((c) => c.party === playerParty(s));
      if (!mine) return P.pending ? 'Your party’s candidate is not in the second round' : 'Your party has no candidate';
      return null;
    },
    run: (s, rng) => {
      const gain = presidentialCampaign(s, 0.25 + skill(s, 'oration') * 0.03 + skill(s, 'charisma') * 0.03 + rng.next() * 0.15);
      s.player.stats.recognition = Math.min(100, s.player.stats.recognition + 1);
      practise(s, 'oration', 1);
      return gain > 0.001 ? `Your candidate gains about ${gain.toFixed(2)} points, and the country sees more of you.` : 'You have given the campaign all one campaigner can.';
    },
  },
  {
    id: 'localCampaign', name: 'Campaign For The Local Elections', icon: '🏘️', category: 'Campaign',
    desc: 'Door-knock, stand at the stalls and speak at the council meetings for your party’s local candidates.',
    cost: () => ({ hours: 10, energy: 10, money: 1500 }), target: 'none',
    hidden: () => !JUR.nordic,
    unavailable: (s) => {
      const d = daysToLocal(s);
      if (d === undefined) return 'No local elections here';
      if (d > 150) return `The local campaign starts about five months out (${d} days to go)`;
      if (!inCouncils(s, playerParty(s)) && !localOf(s)?.entrants?.[playerParty(s)]) return d > 92 ? 'Your party has no councillors: it decides whether to stand three months out' : 'Your party is not standing in these local elections';
      if (playerParty(s) === 'IND') return 'Independents have no local lists to campaign for';
      return null;
    },
    run: (s, rng) => {
      const gain = localCampaign(s, 0.12 + skill(s, 'oration') * 0.02 + skill(s, 'charisma') * 0.015 + rng.next() * 0.08);
      s.player.stats.localPopularity = Math.min(100, s.player.stats.localPopularity + 1);
      s.player.stats.recognition = Math.min(100, s.player.stats.recognition + 0.5);
      practise(s, 'oration', 1);
      return gain > 0.001 ? `Your party's local vote +${gain.toFixed(2)} points nationally, and your own profile grows.` : 'You have done all a campaigner can: the local result now rests with the national mood.';
    },
  },
  {
    id: 'nomLobby', name: 'Work The Nomination Ballot', icon: '📋', category: 'Networking',
    desc: 'Win over the members who vote on your party’s list in your constituency.',
    cost: () => ({ hours: 8, energy: 8, pc: 2 }), target: 'none',
    hidden: () => !JUR.listPR,
    unavailable: (s) => {
      const me = player(s);
      if (playerParty(s) === 'IND') return 'Independents stand no list';
      if (!me.listRank) return 'You are not on a list';
      if (Math.round(me.listRank) <= 1) return 'You already head the list';
      if (s.writsIssued) return 'The lists are locked in for this election';
      return null;
    },
    run: (s, rng) => {
      const me = player(s);
      const before = Math.round(me.listRank ?? 99);
      const gain = 0.6 + skill(s, 'networking') * 0.1 + skill(s, 'persuasion') * 0.07 + rng.next() * 0.8;
      me.nomPush = (me.nomPush ?? 0) + gain;
      practise(s, 'networking', 1);
      const e = SEAT_BY_ID[me.seatId ?? '']?.electorate;
      rankLists(s, e);
      const after = Math.round(me.listRank ?? before);
      const won = e ? SEATS.filter((d) => d.electorate === e && s.seats[d.id].holder === me.party).length : 0;
      const outlook = after <= won ? `Your party holds ${won} seats here: on that, you would be elected.` : `Your party holds ${won} seat${won === 1 ? '' : 's'} here: you need to climb ${after - won} more, or the party needs more votes.`;
      const votes = me.nomVotes ? ` On today’s count you would win ${me.nomVotes.toLocaleString()} of the members’ votes.` : '';
      return after < before ? `More members will vote for you: you move up the list from #${before} to #${after}.${votes} ${outlook}` : `You make your case to the members; you stay #${after} for now.${votes} ${outlook}`;
    },
  },
  {
    id: 'network', name: 'Work The Phones', icon: '☎️', category: 'Networking',
    desc: 'Ring colleagues, branch members and powerbrokers to build political capital.',
    cost: () => ({ hours: 4, energy: 5 }), target: 'none',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents have no party room to work' : null),
    run: (s, rng) => {
      const party = playerParty(s);
      const colleagues = Object.values(s.people).filter((x) => x.party === party && !x.isPlayer && x.kind === 'politician' && x.alive && !x.retired);
      const n = Math.min(4, colleagues.length);
      const met = rng.shuffle(colleagues.slice()).slice(0, n);
      for (const m of met) m.warmth = clamp(m.warmth + rng.int(4, 10) + skill(s, 'networking') * 0.6, -100, 100);
      const gained = 1 + Math.round(skill(s, 'networking') * 0.3 + rng.next() * 2);
      s.player.pc += gained;
      s.player.stats.partyLoyalty += 1;
      practise(s, 'networking', 1.2);
      return `You spoke with ${met.map((m) => fullName(m)).join(', ') || 'branch members'}. +${gained} political capital.`;
    },
  },
  {
    id: 'sundayProgram', name: 'Front A Sunday Program', icon: '📺', category: 'Media',
    desc: 'Appear on a Sunday politics show, a good outing earns political capital, a bad one costs it.',
    cost: () => ({ hours: 4, energy: 8 }), target: 'none',
    unavailable: (s) => (s.player.stats.recognition < 10 && !isMP(s) ? 'The producers have not heard of you yet (need 10 recognition)' : null),
    run: (s, rng) => {
      const roll = skill(s, 'media') * 0.5 + skill(s, 'debate') * 0.3 + rng.normal(0, 1.6);
      practise(s, 'media', 1.2);
      s.player.stats.recognition += 3;
      if (roll > 4.5) {
        const pc = rng.int(2, 4);
        s.player.pc += pc;
        return `A polished interview on the Sunday program. Colleagues noticed: +${pc} political capital.`;
      }
      if (roll < 1.5) {
        s.player.stats.popularity -= 1;
        return 'The host caught you out on a detail. Not your finest half-hour.';
      }
      s.player.pc += 1;
      return 'A steady appearance. +1 political capital.';
    },
  },
  {
    id: 'communityFestival', name: 'Headline A Community Event', icon: '🎪', category: 'Electorate',
    desc: 'Open a festival or cut a ribbon for local goodwill and a little political capital.',
    cost: () => ({ hours: 5, energy: 8, money: 1500 }), target: 'none',
    unavailable: () => null,
    run: (s, rng) => {
      const pc = rng.int(1, 2);
      s.player.pc += pc;
      s.player.stats.localPopularity = clamp(s.player.stats.localPopularity + 1.5 + skill(s, 'charisma') * 0.15, 0, 100);
      practise(s, 'charisma', 0.8);
      return `The crowd loved it. Local standing up, +${pc} political capital.`;
    },
  },
  {
    id: 'canvassFor', name: 'Canvass For A Candidate', icon: '🚪', category: 'Networking',
    desc: "Knock on doors for your party's candidate in another seat, who owes you if they win.",
    cost: () => ({ hours: 7, energy: 14 }), target: 'seat',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents have no party candidates to help' : null),
    run: (s, rng, p) => {
      const t = candidateIn(s, p.seat);
      if (!t || !p.seat) return 'Your party has no other candidate in that seat.';
      const add = effort(s, p.seat, t.party, (0.07 + skill(s, 'charisma') * 0.012) * volunteerBoost(s));
      help(s, t, 8 + skill(s, 'empathy') * 0.5, 2);
      practise(s, 'charisma', 0.5);
      return `You knocked on ${rng.int(110, 220)} doors for ${fullName(t)} in ${SEAT_BY_ID[p.seat].name} (+${add.toFixed(2)} pts there). ${t.first} will not forget it, least of all with a win.`;
    },
  },
  {
    id: 'donateTo', name: 'Donate To A Candidate', icon: '✉️', category: 'Networking',
    desc: "Write a cheque to your party's candidate in a seat, for goodwill now and a debt later.",
    cost: () => ({ hours: 1, energy: 0, money: 2500 }), target: 'seat',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents have no party candidates to help' : null),
    run: (s, _rng, p) => {
      const t = candidateIn(s, p.seat);
      if (!t || !p.seat) return 'Your party has no other candidate in that seat.';
      effort(s, p.seat, t.party, 0.03);
      help(s, t, 6, 1);
      return `Your donation reached ${fullName(t)}'s campaign in ${SEAT_BY_ID[p.seat].name}, with a note. It was noticed.`;
    },
  },
  {
    id: 'fundraiseFor', name: 'Host A Fundraiser For A Candidate', icon: '🥂', category: 'Networking',
    desc: "Put your name and your donors behind your party's candidate in a seat, who owes you if they win.",
    cost: () => ({ hours: 5, energy: 10 }), target: 'seat',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents have no party candidates to help' : null),
    run: (s, rng, p) => {
      const t = candidateIn(s, p.seat);
      if (!t || !p.seat) return 'Your party has no other candidate in that seat.';
      const raised = Math.round((6000 + skill(s, 'networking') * 2200 + s.player.stats.recognition * 120) * rng.range(0.7, 1.3) / 100) * 100;
      effort(s, p.seat, t.party, 0.05 + raised / 600000);
      help(s, t, 10 + skill(s, 'networking') * 0.5, 2);
      practise(s, 'networking', 0.5);
      return `The fundraiser for ${fullName(t)} brought in $${raised.toLocaleString('en-US')} for the race in ${SEAT_BY_ID[p.seat].name}. ${t.first} thanked you from the stage.`;
    },
  },
  {
    id: 'helpColleague', name: 'Campaign For A Colleague', icon: '🫱', category: 'Networking',
    desc: "Campaign in a colleague's seat, they owe you political capital and goodwill.",
    cost: () => ({ hours: 6, energy: 10 }), target: 'person',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents have no colleagues to help' : null),
    run: (s, rng, p) => {
      const t = p.person ? s.people[p.person] : undefined;
      if (!t || t.party !== playerParty(s)) return 'Pick a colleague from your own party.';
      help(s, t, 12 + skill(s, 'charisma') * 0.8, 2);
      if (t.seatId) effort(s, t.seatId, t.party, 0.06);
      const pc = rng.int(2, 3);
      s.player.pc += pc;
      s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty + 2, 0, 100);
      return `${fullName(t)} was grateful for the help${t.seatId ? ` in ${SEAT_BY_ID[t.seatId].name}` : ''}. +${pc} political capital.`;
    },
  },
  {
    id: 'factionDeal', name: 'Strike A Factional Deal', icon: '🤝', category: 'Networking',
    desc: 'Trade support with another faction for capital and influence, at a small cost to your reputation.',
    cost: () => ({ hours: 3, energy: 5 }), target: 'none',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents have no factions' : !player(s).faction || player(s).faction === 'unaligned' ? 'You need to be in a faction' : null),
    run: (s, rng) => {
      const ok = rng.chance(0.55 + skill(s, 'persuasion') * 0.04 + skill(s, 'networking') * 0.03);
      practise(s, 'persuasion', 1);
      if (!ok) return 'The other side wanted too much. No deal this time.';
      const pc = rng.int(3, 5);
      s.player.pc += pc;
      s.player.factionInfluence = clamp((s.player.factionInfluence ?? 10) + 3, 0, 100);
      s.player.stats.integrity = clamp(s.player.stats.integrity - 1, 0, 100);
      return `Deal done. +${pc} political capital and more influence in your faction.`;
    },
  },
  {
    id: 'policyWin', name: 'Win A Policy Fight In The Party Room', icon: '📜', category: 'Parliament',
    desc: 'Push a policy through the party room to build capital and authority.',
    cost: () => ({ hours: 6, energy: 10 }), target: 'issue',
    unavailable: (s) => (!inParliament(s) ? `Only ${mpsWord()} sit in the party room` : playerParty(s) === 'IND' ? 'Independents have no party room' : null),
    run: (s, rng, p) => {
      const issue = p.issue ?? 'economy';
      const chance = clamp(0.35 + skill(s, 'persuasion') * 0.05 + skill(s, 'intelligence') * 0.03 + (s.player.factionInfluence ?? 10) / 200 + (player(s).portfolio ? 0.1 : 0), 0.1, 0.9);
      practise(s, 'persuasion', 1);
      if (!rng.chance(chance)) {
        s.player.pc = Math.max(0, s.player.pc - 1);
        return `The party room was not persuaded on ${issueName(issue).toLowerCase()}. −1 political capital.`;
      }
      const pc = rng.int(3, 5);
      s.player.pc += pc;
      s.player.stats.recognition += 2;
      const party = s.parties[playerParty(s)];
      if (party) party.issues[issue] = clamp((party.issues[issue] ?? 0) + 0.1, -1, 1);
      return `Your position on ${issueName(issue).toLowerCase()} is now party policy. +${pc} political capital.`;
    },
  },
  {
    id: 'meet', name: 'Coffee Meeting', icon: '☕', category: 'Networking',
    desc: 'Meet one person to build the relationship.',
    cost: () => ({ hours: 3, energy: 4 }), target: 'person',
    unavailable: () => null,
    run: (s, rng, p) => {
      const t = p.person ? s.people[p.person] : undefined;
      if (!t) return 'Pick someone to meet.';
      const gain = rng.int(6, 14) + Math.round(skill(s, 'charisma') * 0.5 + skill(s, 'empathy') * 0.3);
      t.warmth = clamp(t.warmth + gain, -100, 100);
      practise(s, 'networking', 0.6);
      return `Coffee with ${fullName(t)} went well (relationship +${gain}).`;
    },
  },
  {
    id: 'callFavour', name: 'Call In A Favour', icon: '🤝', category: 'Networking',
    desc: 'Ask a warm contact for political capital or money.',
    cost: () => ({ hours: 2, energy: 3 }), target: 'person',
    unavailable: () => null,
    run: (s, rng, p) => {
      const t = p.person ? s.people[p.person] : undefined;
      if (!t) return 'Pick someone.';
      if (t.warmth < 25) {
        t.warmth -= 5;
        return `${fullName(t)} politely declined. You are not close enough yet.`;
      }
      t.warmth -= 20;
      if (t.kind === 'donor' || t.kind === 'lobbyist') {
        const m = rng.int(15000, 50000);
        s.player.money += m;
        s.player.scandalRisk += 2;
        return `${fullName(t)} arranged ${money(m)} in support.`;
      }
      if (t.kind === 'journalist') {
        s.player.stats.recognition += 4;
        s.player.stats.popularity += 2;
        return `${fullName(t)} ran a glowing profile of you.`;
      }
      if (t.kind === 'unionist') {
        addVolunteers(s, 40);
        return `${fullName(t)} sent 40 union volunteers to your campaign.`;
      }
      s.player.pc += 4;
      return `${fullName(t)} owes you no longer. +4 political capital.`;
    },
  },
  {
    id: 'leak', name: 'Background A Journalist', icon: '🕵️', category: 'Dark Arts',
    desc: 'Leak damaging material about a rival, effective but you might get caught.',
    cost: () => ({ hours: 3, energy: 6, pc: 1 }), target: 'person',
    unavailable: (s) => (skill(s, 'darkArts') < 2 ? 'You need at least 2 Dark Arts' : null),
    run: (s, rng, p) => {
      const t = p.person ? s.people[p.person] : undefined;
      if (!t) return 'Pick a target.';
      const catchChance = 0.35 - skill(s, 'darkArts') * 0.03 + (s.player.values.spin < 4 ? 0.05 : 0);
      practise(s, 'darkArts', 1.5);
      t.controversies.push(`Damaging leak (${fmtDate(s.date, { month: 'short', year: 'numeric' })})`);
      t.quality = Math.max(1, t.quality - 1);
      if (t.party && t.party !== playerParty(s)) pressure(s, blocFor(s, t.party), -0.15, 'Campaigning and announcements');
      if (t.id === s.government.pmId) approvalHit(s, 'pm', -(2));
      if (t.id === s.government.oppLeaderId) approvalHit(s, 'opp', -(2));
      news(s, { outlet: rng.pick(OUTLETS).name, headline: `Leaked documents embarrass ${fullName(t)}`, tone: 'neutral', about: [t.id] });
      if (rng.chance(catchChance)) {
        s.player.stats.integrity -= 8;
        s.player.stats.partyLoyalty -= t.party === playerParty(s) ? 15 : 3;
        t.warmth = -60;
        news(s, { outlet: rng.pick(OUTLETS).name, headline: `${fullName(player(s))} named as source of leak`, tone: 'bad', about: [s.player.personId, t.id] });
        return `The leak worked, but the source was traced back to you. ${fullName(t)} will not forget it.`;
      }
      return `The story ran without your fingerprints on it. ${fullName(t)} is on the back foot.`;
    },
  },
  {
    id: 'questionTime', name: 'Table A Question', icon: '🙋', category: 'Parliament',
    desc: 'Ask or answer a question in Question Time, sitting weeks only.',
    cost: () => ({ hours: 3, energy: 8 }), target: 'none',
    unavailable: (s) => (!inParliament(s) ? `Only ${mpsWord()} ask questions in Parliament` : !sittingWeek(s) ? 'Parliament is not sitting this week' : null),
    run: (s, rng) => {
      const roll = skill(s, 'debate') * 0.7 + skill(s, 'oration') * 0.3 + rng.normal(0, 2);
      practise(s, 'debate', 1.5);
      if (roll > 5.5) {
        s.player.stats.recognition += 2;
        s.player.pc += 2;
        if (isLeader(s)) {
          pressure(s, playerBloc(s), 0.1, 'Campaigning and announcements');
          if (isPM(s)) approvalHit(s, 'pm', (1));
          else approvalHit(s, 'opp', (1));
        }
        return rng.pick(['A strong performance in Question Time. Your side was buoyed and the gallery took note.', 'You landed your points cleanly in Question Time: a confident, commanding performance.', 'A sharp, well-prepared contribution in Question Time.']);
      }
      if (roll < 2) {
        s.player.stats.popularity -= 1;
        return rng.pick(['A weak performance in Question Time: an interjection threw you off and the Speaker had to step in.', 'Question Time did not go to plan. You lost the thread under pressure.']);
      }
      s.player.stats.recognition += 1;
      return rng.pick(['A solid, steady performance in Question Time.', 'A competent showing in Question Time, without fireworks.', 'You held your ground in Question Time.']);
    },
  },
  {
    id: 'seatPoll', name: 'Commission Seat Poll', icon: '📊', category: 'Campaign',
    desc: 'Poll 600 voters in any seat, margin of error about 4%.',
    cost: () => ({ hours: 1, energy: 1, money: 12000 }), target: 'seat',
    unavailable: () => null,
    run: (s, rng, p) => {
      const seatId = p.seat ?? ownSeat(s)!;
      const prim = modelPrimaries(s, seatId);
      const res = seatPollResult(s, rng, prim);
      // preferences distributed from the polled primaries, as the respondents' second choices would fall
      const tcp = seatOutcome(s, seatId, res, flowFor(s)).tcp;
      const lines = Object.entries(res)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `${partyName(s, k)} ${v}%`)
        .join(' · ');
      msg(s, { from: 'Research team', title: `Seat poll: ${SEAT_BY_ID[seatId].name}`, body: `Primary votes (n=600, ±4%): ${lines}`, kind: 'info', data: { seatPoll: res, seatId } });
      recordCommissioned(s, {
        kind: 'seat',
        seatId,
        label: SEAT_BY_ID[seatId].name,
        state: SEAT_BY_ID[seatId].state,
        result: res,
        names: Object.fromEntries(Object.keys(res).map((k) => [k, partyName(s, k)])),
        colors: Object.fromEntries(Object.keys(res).map((k) => [k, s.parties[k]?.color ?? '#8a8f98'])),
        last: prevPrimaries(s, seatId),
        tcp: tcp.map((t) => ({ party: t.party, pct: Math.round(t.pct * 10) / 10 })),
        lastTcp: lastFederal(s)?.seats[seatId]?.tcp.map((t) => ({ party: t.party, pct: t.pct })),
        moe: 4,
        sample: 600,
      });
      return `Seat poll for ${SEAT_BY_ID[seatId].name}: ${lines}.${JUR.mmp || JUR.fptp ? '' : ` After preferences: ${tcp.map((t) => `${partyName(s, t.party)} ${t.pct.toFixed(1)}%`).join(' v ')}.`}`;
    },
  },
  {
    id: 'volunteers', name: 'Recruit Volunteers', icon: '🙋', category: 'Campaign',
    desc: 'Recruit volunteers for door knocking and polling-day booths.',
    cost: () => ({ hours: 5, energy: 8 }), target: 'none',
    unavailable: () => null,
    run: (s, rng) => {
      const n = addVolunteers(s, rng.int(0, 3) + (rng.chance(skill(s, 'management') * 0.08) ? 1 : 0), true);
      practise(s, 'management');
      return n ? `${n} new volunteer${n === 1 ? '' : 's'} signed up. You now have ${s.player.volunteers}.` : `Nobody new signed up this time. You still have ${s.player.volunteers}.`;
    },
  },
  {
    id: 'training', name: 'Professional Development', icon: '🎓', category: 'Personal',
    desc: 'Take a four-week course, the chosen skill rises by one when it ends.',
    cost: () => ({ hours: 6, energy: 6, money: 2500 }), target: 'skill',
    unavailable: (s) => (s.player.course ? `Already enrolled: ${s.player.course.weeksLeft} week${s.player.course.weeksLeft === 1 ? '' : 's'} left` : null),
    run: (s, rng, p) => {
      const sk = p.skill ?? 'media';
      if (s.player.skills[sk] >= 10) return 'You have mastered that skill already.';
      s.player.course = { skill: sk, weeksLeft: 4, started: s.date };
      return `You enrolled in a four-week ${skillName(sk)} course. It takes 4 hours a week; your ${skillName(sk)} rises when it finishes.`;
    },
  },
  {
    id: 'rest', name: 'Take A Day Off', icon: '🏖️', category: 'Personal',
    desc: 'Take a break to restore energy, or put it on repeat each week.',
    cost: () => ({ hours: 8, energy: 0 }), target: 'none',
    unavailable: () => null,
    run: (s) => {
      s.player.energy = Math.min(100, s.player.energy + 30);
      return 'A day at the beach. Energy restored.';
    },
  },
  {
    id: 'mentor', name: 'Mentor Your Protégé', icon: '🌱', category: 'Networking',
    desc: 'Train your protégé, who can inherit your seat when you retire.',
    cost: () => ({ hours: 3, energy: 4 }), target: 'none',
    unavailable: (s) => (!protegeIds(s).length ? 'Choose a protégé first (Protégé menu)' : null),
    run: (s, rng, p) => {
      const t = s.people[p.person && protegeIds(s).includes(p.person) ? p.person : protegeIds(s)[0]];
      t.mentored = (t.mentored ?? 0) + 1;
      t.quality = Math.min(10, t.quality + (rng.chance(0.4) ? 1 : 0));
      const sk = rng.pick(['debate', 'oration', 'charisma', 'networking', 'media'] as SkillId[]);
      t.skills[sk] = Math.min(10, (t.skills[sk] ?? 3) + 1);
      t.warmth = clamp(t.warmth + 5, -100, 100);
      return `You spent the afternoon coaching ${fullName(t)} on ${sk}.`;
    },
  },
  {
    id: 'speakDebate', name: 'Speak In Debate', icon: '🎙️', category: 'Parliament',
    desc: 'Speak for or against a bill to sway wavering members.',
    cost: () => ({ hours: 3, energy: 6 }), target: 'bill',
    unavailable: (s) => (!inParliament(s) ? `Only ${mpsWord()} speak in debate` : !sittingWeek(s) ? 'Parliament is not sitting this week' : !s.bills.some((b) => ['introduced', 'debate', 'committee'].includes(b.stage)) ? 'No bills are being debated' : null),
    run: (s, rng, p) => speakInDebate(s, rng, p.bill, p.side),
  },
  {
    id: 'lobbyMP', name: 'Lobby A Fellow MP', icon: '🤝', category: 'Parliament',
    desc: 'Persuade another member to back or oppose a bill.',
    cost: () => ({ hours: 2, energy: 4, pc: 1 }), target: 'mp',
    unavailable: (s) => (!s.bills.some((b) => ['introduced', 'debate', 'committee'].includes(b.stage)) ? 'No bills are before Parliament' : null),
    run: (s, rng, p) => lobbyMember(s, rng, p.person, p.bill, p.side),
  },
  {
    id: 'meetLobbyist', name: 'Meet A Lobby Group', icon: '💼', category: 'Parliament',
    desc: 'Hear out a lobby group or union, they offer support for legislation or your vote.',
    cost: () => ({ hours: 2, energy: 3 }), target: 'lobbyist',
    unavailable: () => null,
    run: (s, rng, p) => meetLobbyist(s, rng, p.person),
  },
  {
    id: 'committee', name: 'Committee Inquiry Work', icon: '📑', category: 'Parliament',
    desc: 'Question witnesses at committee hearings for experience and the odd headline.',
    cost: () => ({ hours: 5, energy: 6 }), target: 'none',
    unavailable: (s) => (!inParliament(s) ? `Only ${mpsWord()} sit on committees` : null),
    run: (s, rng) => committeeWork(s, rng),
  },
  {
    id: 'petition', name: 'Table A Petition', icon: '📜', category: 'Parliament',
    desc: "Present your constituents' petition to the House.",
    cost: () => ({ hours: 1, energy: 2 }), target: 'none',
    unavailable: (s) => (!inParliament(s) ? `Only ${mpsWord()} can table petitions` : !sittingWeek(s) ? 'Parliament is not sitting this week' : null),
    run: (s, rng) => tablePetition(s, rng),
  },
  {
    id: 'callElection', name: 'Call An Election', icon: '🗳️', category: 'Parliament',
    desc: 'Visit the Governor-General and call an election for five weeks away.',
    cost: () => ({ hours: 2, energy: 5, pc: 5 }), target: 'none',
    unavailable: (s) => (JUR.fixedTerm && JUR.id !== 'tas' ? `${JUR.name.replace(/^the /, 'The ')} has fixed four-year terms: the election is set for ${fmtDate(s.electionDate)}` : !isPM(s) ? 'Only the Prime Minister can call an election' : s.writsIssued ? 'The election has already been called' : weeksSinceLastElection(s) < 52 ? 'Too soon after the last election' : null),
    run: (s) => {
      const d = new Date(s.date + 'T00:00:00Z');
      const toSat = (6 - d.getUTCDay() + 7) % 7;
      s.electionDate = addDays(s.date, toSat + 35);
      s.writsIssued = true;
      s.phase = 'campaign';
      withRng(s, (r) => retiringLeaders(s, r, true));
      lockLists(s);
      log(s, { kind: 'election', text: `Prime Minister ${fullName(player(s))} called a federal election for ${fmtDate(s.electionDate)}` });
      news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Election called for ${fmtDate(s.electionDate)}`, tone: 'neutral' });
      if (isLeader(s) && s.parties[player(s).party]) s.flags.candidatePlan = true;
      msg(s, { from: s.chiefOfStaffId, title: calledTitle(JUR.id), data: calledBanner(JUR.id, false, s.electionDate), body: `You have called the election. Polling day is ${fmtDate(s.electionDate)}. You now get 60 hours a week, and every campaign action counts for more. Focus on marginal seats, raise money, and keep your volunteers busy.`, kind: 'action', popup: true });
      return `You have called the election for ${fmtDate(s.electionDate)}. The campaign begins now.`;
    },
  },
  // ---------------------------------------------------------------- leading the party: unity
  {
    id: 'contestAll', name: 'Run Candidates In Every Seat', icon: '🗳️', category: 'Leadership',
    desc: 'Run candidates everywhere your party can stand, paid from party funds and then your own money.',
    cost: () => ({ hours: 6, energy: 10, pc: 3 }), target: 'none',
    unavailable: (s) => {
      if (!isLeader(s)) return 'Only the party leader can do this';
      const party = playerParty(s);
      if (party === 'IND') return 'Independents have no party';
      return eligibleSeats(s, party).every((d) => s.seats[d.id].candidates[party]) ? 'Your party already has a candidate in every seat it can contest' : null;
    },
    run: (s, rng) => contestAllSeats(s, rng, false),
  },
  {
    id: 'goNational', name: 'Take The Party National', icon: '🇦🇺', category: 'Leadership',
    desc: 'Take a state-based party national with candidates across the country.',
    cost: () => ({ hours: 8, energy: 15, pc: 6 }), target: 'none',
    unavailable: (s) => {
      if (!isLeader(s)) return 'Only the party leader can do this';
      const p = s.parties[playerParty(s)];
      if (p && isCoalition(p.id)) return 'Unavailable to Coalition parties: the Coalition Agreement sets where each partner runs';
      return !p?.states ? 'Your party already runs nationally' : p.national ? 'Your party has already gone national' : null;
    },
    run: (s, rng) => contestAllSeats(s, rng, true),
  },
  {
    id: 'mergeParty', name: 'Merge With Another Party', icon: '🤝', category: 'Leadership',
    desc: 'Merge another party into yours, likelier when values are close.',
    cost: () => ({ hours: 10, energy: 15, pc: 8 }), target: 'merge',
    unavailable: (s) => (!isLeader(s) ? 'Only the party leader can negotiate a merger' : playerParty(s) === 'IND' ? 'Independents have no party' : null),
    run: (s, rng, p) => playerMerge(s, rng, p.party, p.name, p.short, p.abbr),
  },
  {
    id: 'unityAddress', name: 'Address The Party Room', icon: '🎤', category: 'Leadership',
    desc: 'Rally the party room behind your plan, works best if not repeated too often.',
    cost: () => ({ hours: 3, energy: 8 }), target: 'none',
    unavailable: (s) => leaderOnly(s),
    run: (s, rng) => {
      const st = orgOf(s);
      const fresh = s.flags.unityAddressWeek === s.week ? 0.35 : 1;
      const gain = rng.range(3, 6) * (1 + (skill(s, 'oration') + skill(s, 'persuasion')) * 0.04) * fresh;
      st.stability = clamp((st.stability ?? 72) + gain, 0, 100);
      s.flags.unityAddressWeek = s.week;
      coolPlot(s, playerParty(s), 3 * fresh);
      s.flags.spillMomentum = Number(s.flags.spillMomentum ?? 0) * 0.85;
      for (const p of caucusOf(s, playerParty(s))) if (!p.isPlayer) p.warmth = clamp(p.warmth + 1, -100, 100);
      practise(s, 'oration');
      return fresh < 1 ? `Colleagues have heard this speech before. Party unity +${gain.toFixed(1)} (now ${Math.round(st.stability ?? 0)}).` : `The room came away united, for now. Party unity +${gain.toFixed(1)} (now ${Math.round(st.stability ?? 0)}).`;
    },
  },
  {
    id: 'reachOut', name: 'Bring A Rival Into The Tent', icon: '🤝', category: 'Leadership',
    desc: 'Offer a disaffected colleague a senior role to turn a plotter into an ally.',
    cost: () => ({ hours: 3, energy: 6, pc: 4 }), target: 'colleague',
    unavailable: (s) => leaderOnly(s),
    run: (s, rng, p) => {
      const t = p.person ? s.people[p.person] : undefined;
      if (!t) return 'Pick a colleague.';
      const st = orgOf(s);
      const hostile = t.warmth < 0 || !!t.grievance;
      const other = t.faction && t.faction !== player(s).faction;
      const gain = rng.range(3, 6) + (hostile ? 4 : 0) + (other ? 2 : 0);
      st.stability = clamp((st.stability ?? 72) + gain, 0, 100);
      t.warmth = clamp(t.warmth + rng.range(18, 30), -100, 100);
      t.grievance = undefined;
      s.flags.spillMomentum = Number(s.flags.spillMomentum ?? 0) * 0.7;
      coolPlot(s, playerParty(s), hostile ? 8 : 4, t.id);
      if (t.faction) for (const q of caucusOf(s, playerParty(s))) if (q.faction === t.faction && !q.isPlayer) q.warmth = clamp(q.warmth + 3, -100, 100);
      addHistory(t, s.date, `Brought into the leadership team by ${fullName(player(s))}`);
      news(s, { outlet: rng.pick(OUTLETS).name, headline: `${fullName(player(s))} extends olive branch to ${fullName(t)}`, tone: 'good', about: [t.id, s.player.personId] });
      practise(s, 'persuasion');
      return `${fullName(t)} accepted. ${hostile ? 'A would-be plotter is now inside the tent. ' : ''}Party unity +${gain.toFixed(1)} (now ${Math.round(st.stability ?? 0)}).`;
    },
  },
  {
    id: 'factionPeace', name: 'Broker A Factional Peace Deal', icon: '🕊️', category: 'Leadership',
    desc: 'Share out frontbench spots and preselections between factions, a big unity boost at a price.',
    cost: () => ({ hours: 8, energy: 15, pc: 8 }), target: 'confirm',
    unavailable: (s) => leaderOnly(s),
    run: (s, rng) => {
      const st = orgOf(s);
      const gain = rng.range(9, 15) * (1 + skill(s, 'networking') * 0.03);
      st.stability = clamp((st.stability ?? 72) + gain, 0, 100);
      s.flags.spillMomentum = 0;
      s.flags.spillInvited = false;
      coolPlot(s, playerParty(s), 15);
      const mine = player(s).faction;
      for (const p of caucusOf(s, playerParty(s))) if (!p.isPlayer && p.faction !== mine) p.warmth = clamp(p.warmth + 6, -100, 100);
      s.player.factionInfluence = clamp((s.player.factionInfluence ?? 10) - 4, 0, 100);
      news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Factional truce: ${partyName(s, playerParty(s))} convenors sign peace deal`, tone: 'good', about: [s.player.personId] });
      return `The factions shook hands. Party unity +${gain.toFixed(1)} (now ${Math.round(st.stability ?? 0)}); any spill talk has gone quiet. Your own faction feels it gave up a little.`;
    },
  },
  {
    id: 'crackdown', name: 'Crack Down On Leakers', icon: '🔒', category: 'Leadership',
    desc: 'Threaten leakers with their preselections, restores discipline but breeds resentment.',
    cost: () => ({ hours: 2, energy: 6, pc: 3 }), target: 'none',
    unavailable: (s) => leaderOnly(s),
    run: (s, rng) => {
      const st = orgOf(s);
      const gain = rng.range(4, 8);
      st.stability = clamp((st.stability ?? 72) + gain, 0, 100);
      s.flags.spillMomentum = Number(s.flags.spillMomentum ?? 0) * 0.6;
      coolPlot(s, playerParty(s), 6);
      const back = caucusOf(s, playerParty(s)).filter((p) => !p.isPlayer && !p.portfolio);
      for (const p of back) if (rng.chance(0.3)) p.warmth = clamp(p.warmth - 6, -100, 100);
      if (rng.chance(0.3)) {
        pressure(s, playerBloc(s), -0.06, 'Campaigning and announcements');
        news(s, { outlet: rng.pick(OUTLETS).name, headline: `${fullName(player(s))} accused of "authoritarian" threats to MPs`, tone: 'bad', about: [s.player.personId] });
        return `Discipline restored (unity +${gain.toFixed(1)}), but the story leaked anyway and voters noticed.`;
      }
      return `The leaks have stopped. Party unity +${gain.toFixed(1)} (now ${Math.round(st.stability ?? 0)}), though a few backbenchers are sulking.`;
    },
  },
  {
    id: 'partyRetreat', name: 'Hold A Party Room Retreat', icon: '🏞️', category: 'Leadership',
    desc: 'Take the party room away for two days of strategy and team building.',
    cost: () => ({ hours: 14, energy: 20, money: 25000 }), target: 'none',
    unavailable: (s) => leaderOnly(s) ?? (s.phase === 'campaign' ? 'Not during a campaign' : null),
    run: (s, rng) => {
      const st = orgOf(s);
      const gain = rng.range(7, 12);
      st.stability = clamp((st.stability ?? 72) + gain, 0, 100);
      for (const p of caucusOf(s, playerParty(s))) if (!p.isPlayer) p.warmth = clamp(p.warmth + 4, -100, 100);
      s.flags.spillMomentum = Number(s.flags.spillMomentum ?? 0) * 0.7;
      coolPlot(s, playerParty(s), 9);
      practise(s, 'management');
      return `A good two days. Party unity +${gain.toFixed(1)} (now ${Math.round(st.stability ?? 0)}) and the whole room warmed to you a little.`;
    },
  },
  {
    id: 'lobbyCaucus', name: 'Work The Phones: Caucus', icon: '📞', category: 'Leadership Contest',
    desc: 'Ring colleagues one by one and ask for their vote in the ballot.',
    cost: () => ({ hours: 4, energy: 8 }), target: 'none',
    unavailable: (s) => (!inContest(s) ? 'Only while you (or a candidate you endorsed) are in a leadership contest' : s.leadershipContest!.stage !== 'caucus' ? 'The caucus has already voted' : null),
    run: (s, rng) => {
      const c = s.leadershipContest!;
      const gain = rng.range(0.6, 1.2) * (1 + skill(s, 'persuasion') * 0.06 + skill(s, 'networking') * 0.04);
      c.effort.caucus += gain;
      for (const p of caucusOf(s, playerParty(s))) if (!p.isPlayer && rng.chance(0.3)) p.warmth = clamp(p.warmth + 3, -100, 100);
      practise(s, 'persuasion');
      return `You worked through the caucus list. Your standing with colleagues improved (+${gain.toFixed(1)}). ${c.stageEnds - s.week} week${c.stageEnds - s.week === 1 ? '' : 's'} until the ballot.`;
    },
  },
  {
    id: 'memberPoll', name: "Commission A Members' Poll", icon: '📊', category: 'Leadership Contest',
    desc: 'Poll party members on the leadership ballot, results appear in the War Room.',
    cost: () => ({ hours: 1, energy: 1, money: 12000 }), target: 'none',
    unavailable: (s) => (!s.leadershipContest || s.leadershipContest.stage === 'nominations' || !s.leadershipContest.labor ? "Only during a Labor leadership contest (members vote)" : null),
    run: (s, rng) => {
      const out = pollMembers(s, rng);
      const c = s.leadershipContest;
      const poll = c?.memberPolls?.[c.memberPolls.length - 1];
      if (c && poll && poll.date === s.date)
        recordCommissioned(s, {
          kind: 'members',
          label: `${s.parties[c.party]?.short ?? c.party} leadership: members' ballot`,
          result: poll.shares,
          names: Object.fromEntries(Object.keys(poll.shares).map((id) => [id, s.people[id] ? `${s.people[id].first} ${s.people[id].last}` : id])),
          colors: Object.fromEntries(Object.keys(poll.shares).map((id, i) => [id, i === 0 ? s.parties[c.party]?.color ?? '#8a8f98' : '#8a8f98'])),
          moe: poll.moe,
          sample: 1000,
        });
      return out;
    },
  },
  {
    id: 'seekEndorsement', name: 'Seek An Endorsement', icon: '🤝', category: 'Leadership Contest',
    desc: "Win a union, faction or members' network endorsement to sway the ballot.",
    cost: () => ({ hours: 4, energy: 8, pc: 2 }), target: 'none',
    unavailable: (s) => (!inContest(s) || s.leadershipContest!.stage === 'nominations' ? 'Only while you (or a candidate you endorsed) are in a leadership contest' : null),
    run: (s, rng) => seekEndorsement(s, rng),
  },
  {
    id: 'memberCampaign', name: 'Campaign To Party Members', icon: '🗳️', category: 'Leadership Contest',
    desc: "Branch meetings, phone banks and mail-outs for the members' ballot.",
    cost: () => ({ hours: 8, energy: 14, money: 8000 }), target: 'none',
    unavailable: (s) => (!inContest(s) || s.leadershipContest!.stage !== 'members' ? "Only during a members' leadership ballot you are contesting (or backing a candidate in)" : null),
    run: (s, rng) => {
      const c = s.leadershipContest!;
      const gain = rng.range(0.7, 1.3) * (1 + skill(s, 'oration') * 0.05 + skill(s, 'charisma') * 0.05);
      c.effort.members += gain;
      practise(s, 'oration');
      return `Packed branch meetings and a phone bank. Your support among members grew (+${gain.toFixed(1)}).`;
    },
  },
  {
    id: 'backLeader', name: 'Publicly Back The Leader', icon: '🙌', category: 'Party Actions',
    desc: 'Back the leader on breakfast TV to calm spill talk and earn loyalty.',
    cost: () => ({ hours: 1, energy: 4 }), target: 'none',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents have no leader' : isLeader(s) ? 'You are the leader' : null),
    run: (s, rng) => {
      const st = orgOf(s);
      const gain = rng.range(1, 3);
      st.stability = clamp((st.stability ?? 72) + gain, 0, 100);
      s.flags.spillMomentum = Math.max(0, Number(s.flags.spillMomentum ?? 0) - 0.05);
      s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty + 3, 0, 100);
      const l = s.people[myLeaderId(s)];
      if (l) l.warmth = clamp(l.warmth + 5, -100, 100);
      return `"The leader has my full support." Party unity +${gain.toFixed(1)}.`;
    },
  },
  // ---------------------------------------------------------------- national campaign
  {
    id: 'nationalCampaign', name: 'Campaign Nationally', label: () => (JUR.mmp ? 'Campaign Nationally On An Issue (Party Vote)' : 'Campaign Nationally'), icon: '🗺️', category: 'Campaign',
    desc: "Tour the country with your party's message on one issue, repeatable.",
    cost: (s) => ({ hours: 12, energy: 30, money: isLeader(s) ? 40000 : 15000 }), target: 'issue',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents campaign locally' : null),
    run: (s, rng, p) => {
      const issue = p.issue ?? 'economy';
      const stance = Math.max(0, s.parties[playerParty(s)]?.issues[issue] ?? 0.3);
      const reach = (0.05 + skill(s, 'oration') * 0.008 + skill(s, 'media') * 0.006 + s.player.stats.recognition / 1500) * (isLeader(s) ? 2.2 : s.player.role === 'frontbencher' ? 1.3 : 1);
      const fit = 0.7 + stance * 0.5 + ((s.national.salience[issue] ?? 4) - 4) * 0.05;
      const effect = reach * fit * rng.range(0.7, 1.3);
      pressure(s, playerBloc(s), effect, 'Campaigning and announcements');
      s.national.salience[issue] = clamp((s.national.salience[issue] ?? 4) + 0.15, 0, 10);
      const party = playerParty(s);
      const marg = SEATS.map((d) => ({ d, m: modelPrimaries(s, d.id)[party] ?? 0 }))
        .filter((x) => x.m > 15)
        .sort(() => rng.next() - 0.5)
        .slice(0, 8);
      for (const { d } of marg) effort(s, d.id, party, 0.03 * fit);
      s.player.stats.recognition += 2;
      practise(s, 'oration', 0.8);
      practise(s, 'media', 0.6);
      return `You campaigned nationally on ${issueName(issue).toLowerCase()}, with stops in ${marg.slice(0, 3).map((x) => x.d.name).join(', ')} and more. ${partyName(s, party)}'s national vote nudged up by about ${(effect * 0.55).toFixed(2)} points.${gaffeCheck(s, rng, 0.05)}`;
    },
  },
  // ---------------------------------------------------------------- New Zealand: two votes
  {
    id: 'nzPartyVote', name: 'Campaign For The Party Vote', icon: '🗳️', category: 'Campaign',
    desc: 'Party vote, nationwide: ask every voter for the vote that decides how many seats your party gets.',
    cost: (s) => ({ hours: 10, energy: 25, money: isLeader(s) ? 40000 : 18000 }),
    target: 'none',
    unavailable: (s) => (!JUR.mmp ? 'Only under MMP' : playerParty(s) === 'IND' ? 'Independents have no party vote' : null),
    run: (s, rng) => {
      const reach = (0.07 + skill(s, 'oration') * 0.008 + skill(s, 'media') * 0.008 + s.player.stats.recognition / 1400) * (isLeader(s) ? 2.2 : s.player.role === 'frontbencher' ? 1.3 : 1);
      // a small party near the 5% line has everything to play for: the pitch sharpens
      const party = playerParty(s);
      const pv = (s.national.primary as Record<string, number>)[playerBloc(s)] ?? 0;
      const edge = pv > 3 && pv < 7 ? 1.3 : 1;
      const effect = reach * edge * rng.range(0.75, 1.25) * (s.phase === 'campaign' ? 1.3 : 1);
      pressure(s, playerBloc(s), effect, 'Campaigning and announcements');
      s.player.stats.recognition += 1;
      practise(s, 'media', 0.6);
      return `You asked for the party vote: ads, a news conference and a tour of the marginal list ground. ${partyName(s, party)}'s party vote nudged up by about ${(effect * 0.55).toFixed(2)} points nationwide.${pv > 3 && pv < 7 ? ' Near the 5% threshold, every point counts.' : ''}${gaffeCheck(s, rng, 0.04)}`;
    },
  },
  {
    id: 'nzTwoTicks', name: 'Two Ticks Campaign', icon: '✅', category: 'Local Campaign',
    desc: 'Both votes in your electorate: the electorate vote for you and the party vote for your party.',
    cost: () => ({ hours: 8, energy: 18, money: 3000 }),
    target: 'none',
    unavailable: (s) => (!JUR.mmp ? 'Only under MMP' : !ownSeat(s) ? 'You need a home electorate' : playerParty(s) === 'IND' ? 'Independents have no party vote' : null),
    run: (s, rng) => {
      const seatId = ownSeat(s)!;
      const add = effort(s, seatId, playerParty(s), (0.07 + skill(s, 'charisma') * 0.012) * volunteerBoost(s));
      const pv = 0.02 + skill(s, 'charisma') * 0.003;
      pressure(s, playerBloc(s), pv, 'Campaigning and announcements');
      s.player.stats.localPopularity += 1;
      practise(s, 'charisma', 0.7);
      return `"Two ticks for ${partyName(s, playerParty(s))}" across ${SEAT_BY_ID[seatId].name}: electorate vote +${add.toFixed(2)} pts, and the party vote here lifts with it.${rng.chance(0.2) ? ' A few told you they will split their votes anyway.' : ''}`;
    },
  },
  {
    id: 'nzElectorateVote', name: 'Electorate Vote Push', icon: '🎯', category: 'Local Campaign',
    desc: 'Electorate vote only: court voters who give their party vote elsewhere but could back you locally.',
    cost: () => ({ hours: 8, energy: 20, money: 2500 }),
    target: 'none',
    unavailable: (s) => (!JUR.mmp ? 'Only under MMP' : !ownSeat(s) ? 'You need a home electorate' : null),
    run: (s, rng) => {
      const seatId = ownSeat(s)!;
      const add = effort(s, seatId, playerParty(s), (0.13 + skill(s, 'empathy') * 0.016) * volunteerBoost(s));
      s.player.stats.localPopularity += 1 + rng.int(0, 1);
      practise(s, 'empathy');
      return `You worked the split voters in ${SEAT_BY_ID[seatId].name}: "your party vote is yours, give me the electorate vote." Electorate vote +${add.toFixed(2)} pts.`;
    },
  },
  // ---------------------------------------------------------------- dark arts
  {
    id: 'leakLeader', name: 'Leak Against The Leader', icon: '🗞️', category: 'Dark Arts',
    desc: 'Leak against your own leader, it weakens them but voters punish division.',
    cost: () => ({ hours: 3, energy: 8, pc: 2 }), target: 'none',
    unavailable: (s) => darkLeaderCheck(s),
    run: (s, rng) => {
      const st = orgOf(s);
      const hit = rng.range(5, 11) * (1 + skill(s, 'darkArts') * 0.05);
      st.stability = clamp((st.stability ?? 72) - hit, 0, 100);
      leaderApprovalHit(s, rng.range(1.5, 3.5));
      pressure(s, playerBloc(s), -0.12, 'Campaigning and announcements');
      s.flags.spillMomentum = Number(s.flags.spillMomentum ?? 0) + 0.08;
      practise(s, 'darkArts');
      const leader = s.people[myLeaderId(s)];
      news(s, { outlet: rng.pick(OUTLETS).name, headline: rng.pick([`Cabinet leak: ${fullName(leader)} overruled colleagues on key decision`, `Party insiders question ${fullName(leader)}'s judgement`, `Leaked polling shows ${fullName(leader)} dragging the party down`]), tone: 'bad', about: [leader.id] });
      return caught(s, rng, 0.22, leader.id) ?? `The story ran. Party unity fell to ${Math.round(st.stability ?? 0)} and ${fullName(leader)}'s authority took a hit.`;
    },
  },
  {
    id: 'whiteAnt', name: 'White-Ant The Leader', icon: '🐜', category: 'Dark Arts',
    desc: "Brief colleagues quietly that the leader can't win, preparing the ground for a spill.",
    cost: () => ({ hours: 5, energy: 10 }), target: 'none',
    unavailable: (s) => darkLeaderCheck(s),
    run: (s, rng) => {
      const st = orgOf(s);
      st.stability = clamp((st.stability ?? 72) - rng.range(2, 5), 0, 100);
      leaderApprovalHit(s, rng.range(0.5, 1.5));
      s.flags.spillMomentum = Number(s.flags.spillMomentum ?? 0) + 0.12 + skill(s, 'persuasion') * 0.01;
      s.player.factionInfluence = clamp((s.player.factionInfluence ?? 10) + 2, 0, 100);
      practise(s, 'darkArts');
      practise(s, 'persuasion', 0.6);
      return caught(s, rng, 0.1, myLeaderId(s)) ?? `${rng.int(4, 9)} colleagues heard your concerns over coffee. The numbers are shifting.`;
    },
  },
  {
    id: 'stalkingHorse', name: 'Run A Stalking Horse', icon: '🐎', category: 'Dark Arts',
    desc: 'Have an ally challenge the leader to wound them before your own run, needs 25 influence.',
    cost: () => ({ hours: 6, energy: 15, pc: 6 }), target: 'confirm',
    unavailable: (s) => darkLeaderCheck(s) ?? ((s.player.factionInfluence ?? 0) < 25 ? `You need 25 faction influence (you have ${s.player.factionInfluence ?? 0})` : null),
    run: (s, rng) => {
      const me = player(s);
      const leader = s.people[myLeaderId(s)];
      const ally = Object.values(s.people).filter((p) => p.party === me.party && p.faction === me.faction && !p.isPlayer && p.kind === 'politician' && p.alive && !p.retired && p.id !== leader.id && isMP(s, p)).sort((a, b) => b.warmth - a.warmth)[0];
      if (!ally) return 'No colleague in your faction will put their hand up.';
      const est = spillEstimate(s);
      const votes = Math.max(2, Math.round(est.caucus * rng.range(0.25, 0.42)));
      const st = orgOf(s);
      st.stability = clamp((st.stability ?? 72) - rng.range(15, 25), 0, 100);
      leaderApprovalHit(s, rng.range(5, 9));
      pressure(s, playerBloc(s), -0.35, 'Campaigning and announcements');
      s.flags.spillInvited = true;
      s.flags.spillMomentum = Number(s.flags.spillMomentum ?? 0) + 0.3;
      ally.grievance = s.date;
      ally.warmth = clamp(ally.warmth + 10, -100, 100);
      addHistory(ally, s.date, `Unsuccessfully challenged ${fullName(leader)} for the ${partyName(s, me.party)} leadership (${votes} votes)`);
      log(s, { kind: 'leadership', text: `${fullName(ally)} challenged ${fullName(leader)} for the ${partyName(s, me.party)} leadership and lost with ${votes} votes`, people: [ally.id, leader.id] });
      news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(leader)} survives spill, but ${votes} votes against leaves leader wounded`, tone: 'bad', about: [leader.id, ally.id] });
      practise(s, 'darkArts', 2);
      return caught(s, rng, 0.35, leader.id) ?? `${fullName(ally)} won ${votes} of ${est.caucus} votes. The leader survives, wounded; party unity is down to ${Math.round(st.stability ?? 0)}. Colleagues are now urging you to run.`;
    },
  },
  {
    id: 'countNumbers', name: 'Count The Numbers', icon: '🧾', category: 'Dark Arts',
    desc: 'Quietly count how a leadership spill would go.',
    cost: () => ({ hours: 3, energy: 4 }), target: 'none',
    unavailable: (s) => darkLeaderCheck(s) ?? (!inParliament(s) ? `Only ${mpsWord()} vote in the party room` : null),
    run: (s) => {
      const est = spillEstimate(s);
      practise(s, 'networking', 0.6);
      return `Your count: about ${est.votes} of ${est.caucus} would back you today (you need ${est.need}). Estimated chance of winning a spill: ${Math.round(est.chance * 100)}%. Party unity ${Math.round(orgOf(s).stability ?? 72)}.`;
    },
  },
  {
    id: 'dirtFile', name: 'Dig Up Dirt On A Rival', icon: '🗂️', category: 'Dark Arts',
    desc: 'Drop opposition research on a rival to a friendly outlet.',
    cost: () => ({ hours: 4, energy: 6, money: 8000 }), target: 'person',
    unavailable: (s) => (skill(s, 'darkArts') < 1 ? 'You need at least 1 Dark Arts' : null),
    run: (s, rng, p) => {
      const t = p.person ? s.people[p.person] : undefined;
      if (!t) return 'Pick a target.';
      const what = rng.pick(['old social media posts', 'an unpaid tax bill', 'a donor dinner they forgot to declare', 'comments at a 2014 university debate', 'a failed business venture']);
      t.controversies.push(`${what} (${fmtDate(s.date, { month: 'short', year: 'numeric' })})`);
      t.quality = Math.max(1, t.quality - 1);
      if (t.seatId && t.party) s.seats[t.seatId].localSwing[t.party] = (s.seats[t.seatId].localSwing[t.party] ?? 0) - rng.range(0.8, 2);
      if (t.party && t.party !== playerParty(s)) pressure(s, blocFor(s, t.party), t.office ? -0.12 : -0.05, 'Campaigning and announcements');
      news(s, { outlet: rng.pick(OUTLETS).name, headline: `${fullName(t)} under pressure over ${what}`, tone: 'bad', about: [t.id] });
      practise(s, 'darkArts');
      return caught(s, rng, 0.15, t.id) ?? `The story about ${fullName(t)}'s ${what} ran. ${t.seatId ? `Their vote in ${SEAT_BY_ID[t.seatId].name} has dipped.` : ''}`;
    },
  },
  // ---------------------------------------------------------------- media
  {
    id: 'socialPost', name: 'Social Media Post', icon: '💬', category: 'Media',
    desc: 'Post about an issue, a policy or a party, it can go viral or backfire.',
    cost: () => ({ hours: 1, energy: 3 }), target: 'social',
    unavailable: () => null,
    run: (s, rng, p) => socialPost(s, rng, p),
  },
  // ---------------------------------------------------------------- local campaign
  {
    id: 'localAds', name: 'Local Advertising', icon: '📰', category: 'Local Campaign',
    desc: 'Advertise in local papers, radio and social feeds.',
    cost: () => ({ hours: 2, energy: 0, money: 15000 }), target: 'none',
    unavailable: (s) => (!ownSeat(s) ? 'You need a home electorate' : null),
    run: (s) => {
      const seatId = ownSeat(s)!;
      const add = effort(s, seatId, playerParty(s), 0.16 * (1 + skill(s, 'media') * 0.04));
      s.player.stats.localPopularity += 1;
      practise(s, 'media', 0.4);
      return `Your face is on bus shelters across ${SEAT_BY_ID[seatId].name}. Local vote +${add.toFixed(2)}.`;
    },
  },
  {
    id: 'localRally', name: 'Hold Local Rally', icon: '📣', category: 'Local Campaign',
    desc: 'Hold a local event to fire up supporters.',
    cost: () => ({ hours: 6, energy: 30, money: 4000 }), target: 'none',
    unavailable: (s) => (!ownSeat(s) ? 'You need a home electorate' : null),
    run: (s, rng) => {
      const seatId = ownSeat(s)!;
      const add = effort(s, seatId, playerParty(s), (0.14 + skill(s, 'oration') * 0.022) * Math.sqrt(volunteerBoost(s)));
      addVolunteers(s, rng.int(3, 10));
      s.player.stats.localPopularity += 2;
      practise(s, 'oration');
      return `${rng.int(150, 900)} locals packed the community hall in ${SEAT_BY_ID[seatId].name}. Local vote +${add.toFixed(2)}, and new volunteers signed up.${gaffeCheck(s, rng, 0.04)}`;
    },
  },
  {
    id: 'leaflets', name: 'Distribute Leaflets', icon: '📬', category: 'Local Campaign',
    desc: 'Letterbox and hand out leaflets, volunteers make it go further.',
    cost: () => ({ hours: 5, energy: 15, money: 1500 }), target: 'none',
    unavailable: (s) => (!ownSeat(s) ? 'You need a home electorate' : null),
    run: (s, rng) => {
      const seatId = ownSeat(s)!;
      const add = effort(s, seatId, playerParty(s), 0.07 * volunteerBoost(s));
      practise(s, 'management', 0.5);
      return `${(rng.int(4, 12) * 1000 + s.player.volunteers * 60).toLocaleString()} leaflets went into letterboxes in ${SEAT_BY_ID[seatId].name}. Local vote +${add.toFixed(2)}.`;
    },
  },
  {
    id: 'localPoll', name: 'Commission Local Polling', icon: '📊', category: 'Local Campaign',
    desc: 'Poll your own electorate to see where you stand.',
    cost: () => ({ hours: 1, energy: 10, money: 8000 }), target: 'none',
    unavailable: (s) => (!ownSeat(s) ? 'You need a home electorate' : null),
    run: (s, rng) => ACTIONS.find((a) => a.id === 'seatPoll')!.run(s, rng, { seat: ownSeat(s) }),
  },
  // ---------------------------------------------------------------- party
  {
    id: 'partyEvent', name: 'Hold Campaign Event', icon: '🎪', category: 'Party Actions',
    desc: 'Speak and campaign for the party nationally.',
    cost: () => ({ hours: 6, energy: 15, pc: 5 }), target: 'none',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents have no party to campaign for' : null),
    run: (s, rng) => {
      const power = 0.05 + skill(s, 'oration') * 0.012 + s.player.stats.recognition / 1500;
      pressure(s, playerBloc(s), power * (isLeader(s) ? 2 : 1), 'Campaigning and announcements');
      s.player.stats.recognition += 2;
      s.player.stats.partyLoyalty += 2;
      practise(s, 'oration');
      return `You toured ${rng.pick(['three marginal seats', 'a manufacturing plant and a TAFE', 'morning TV and two radio studios', 'a party fundraiser and a street walk'])} for the party. ${partyName(s, playerParty(s))} vote nudged up.${gaffeCheck(s, rng, 0.04)}`;
    },
  },
  {
    id: 'pitchPolicy', name: 'Announce Policy', icon: '📜', category: 'Party Actions',
    desc: 'Pitch a policy to your leader for approval.',
    cost: () => ({ hours: 4, energy: 8 }), target: 'pitch',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents announce their own policies (use Policy Announcement)' : null),
    run: (s, rng, p) => pitchPolicy(s, rng, p),
  },
  {
    id: 'manageFactions', name: 'Manage Factions', icon: '🧭', category: 'Party Actions',
    desc: 'Join or create a faction in your party.',
    cost: () => ({ hours: 1, energy: 0 }), target: 'faction',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents have no factions' : null),
    run: (s, rng, p) => (p.faction === '__new' ? createFaction(s, p.factionName ?? '') : p.faction === '__sub' ? foundFaction(s, rng, p.factionName ?? '', true) : p.faction ? joinFaction(s, p.faction) : 'Choose a faction.'),
  },
  {
    id: 'donateParty', name: 'Give To The Party', icon: '💸', category: 'Party Actions',
    desc: 'Put your own money into party funds for campaigns, advertising and candidates.',
    cost: () => ({ hours: 1, energy: 0 }), target: 'donate',
    unavailable: (s) => (playerParty(s) === 'IND' || !s.partyOrg?.[playerParty(s)] ? 'Independents have no party to give to' : s.player.money < 1000 ? 'You have no money to give' : null),
    run: (s, _rng, p) => donateToParty(s, p.amount ?? 10000, 'party'),
  },
  {
    id: 'fundCandidates', name: 'Bankroll Candidates', icon: '🗳️', category: 'Preselection',
    desc: "Fund the party's candidate deposits and local campaigns from your own pocket.",
    cost: () => ({ hours: 1, energy: 0 }), target: 'donate',
    unavailable: (s) => (playerParty(s) === 'IND' || !s.partyOrg?.[playerParty(s)] ? 'Independents fund only themselves' : s.player.money < 3000 ? 'You need at least $3,000' : null),
    run: (s, _rng, p) => donateToParty(s, p.amount ?? 15000, 'candidates'),
  },
  {
    id: 'courtIndependent', name: 'Court An Independent', icon: '🫂', category: 'Party Actions',
    desc: 'Invite an independent member (back) into the party over dinner, or with a deal on their future.',
    cost: (_s, p) => ({ hours: 4, energy: 8, pc: p?.how === 'deal' ? 8 : 2 }), target: 'indMP',
    unavailable: (s) => {
      if (playerParty(s) === 'IND') return 'Independents have no party to bring them into';
      if (!canIntervene(s, playerParty(s))) return 'Only the leader, a minister or a frontbencher can make that offer';
      return Object.values(s.seats).some((x) => !x.vacant && s.people[x.memberId]?.party === 'IND' && !s.people[x.memberId].isPlayer) ? null : 'There are no independents in the House';
    },
    run: (s, rng, p) => courtIndependent(s, rng, p.person, p.how === 'deal' ? 'deal' : 'talk'),
  },
  {
    id: 'partyFundraise', name: 'Fundraise For Party', icon: '💰', category: 'Party Actions',
    desc: 'Raise money for the party and earn goodwill in head office.',
    cost: () => ({ hours: 6, energy: 25 }), target: 'none',
    unavailable: (s) => (!s.partyOrg?.[playerParty(s)] ? 'Independents have no party coffers' : null),
    run: (s, rng) => {
      const raised = Math.round((15000 + skill(s, 'fundraising') * 9000 + s.player.stats.recognition * 600) * rng.range(0.7, 1.3) * (isLeader(s) ? 3 : 1));
      s.partyOrg![playerParty(s)].funds += raised;
      s.player.stats.partyLoyalty += 3;
      if (rng.chance(0.5)) s.player.pc += 1;
      practise(s, 'fundraising');
      return `You raised ${money(raised)} for the ${partyName(s, playerParty(s))}. Head office noticed.`;
    },
  },
  {
    id: 'recruit', name: 'Recruit New Politicians', icon: '🧑‍💼', category: 'Party Actions',
    desc: "Replace the party's weakest candidate with your own recruit.",
    cost: () => ({ hours: 5, energy: 10, pc: 2 }), target: 'none',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents have no candidates to recruit' : null),
    run: (s, rng) => recruitPolitician(s, rng),
  },
  {
    id: 'challengeLeader', name: 'Challenge Party Leadership', icon: '⚔️', category: 'Party Actions',
    desc: 'Challenge the leader in a party-room ballot.',
    cost: () => ({ hours: 6, energy: 30, pc: 15 }), target: 'confirm',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents have no party room' : isLeader(s) ? 'You are the leader' : outsideParliament(s, playerParty(s)) ? 'Your party has no party room: stand in a ballot of the members instead' : !isMP(s) ? 'Only sitting members can challenge' : null),
    run: (s, rng) => runSpill(s, rng),
  },
  {
    id: 'membersBallot', name: 'Stand For Leader In A Members’ Ballot', icon: '🗳️', category: 'Party Actions',
    desc: 'Ask the party’s grassroots members to elect you leader, for parties with nobody in parliament.',
    cost: () => ({ hours: 8, energy: 20, pc: 5 }), target: 'confirm',
    hidden: (s) => playerParty(s) === 'IND' || !outsideParliament(s, playerParty(s)),
    unavailable: (s) => membersBallotBlock(s),
    run: (s, rng) => membersBallot(s, rng),
  },
  {
    id: 'breakaway', name: 'Form Breakaway Party', icon: '✂️', category: 'Party Actions',
    desc: 'Split off and form a new party, loyal faction colleagues may follow.',
    cost: () => ({ hours: 8, energy: 20, pc: 10 }), target: 'breakaway',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'You need a party to break away from' : isLeader(s) ? 'You lead the party already' : null),
    run: (s, rng, p) => formBreakaway(s, rng, p.name ?? '', p.short ?? '', p.color ?? '#7a4ea3', p.plan),
  },
  // ---------------------------------------------------------------- faction
  {
    id: 'recruitToFaction', name: 'Win A Colleague To Your Faction', icon: '🧲', category: 'Your Faction',
    desc: 'Talk a colleague into joining your faction, or make them an offer they will not refuse.',
    cost: (_s, p) => ({ hours: 3, energy: 6, pc: p?.how === 'offer' ? 5 : 1 }), target: 'colleague',
    unavailable: (s) => (!player(s).faction || playerParty(s) === 'IND' ? 'Join a faction first (Manage Factions)' : null),
    run: (s, rng, p) => recruitToFaction(s, rng, p.person, p.how === 'offer' ? 'offer' : 'talk'),
  },
  {
    id: 'factionGathering', name: 'Hold Faction Gathering', icon: '🫱', category: 'Your Faction',
    desc: 'Rally your faction to build influence.',
    cost: () => ({ hours: 4, energy: 15, money: 1500 }), target: 'none',
    unavailable: (s) => (!player(s).faction || playerParty(s) === 'IND' ? 'Join a faction first (Manage Factions)' : null),
    run: (s, rng) => factionGathering(s, rng),
  },
  {
    id: 'foundFaction', name: 'Found A Faction Or Sub-Faction', icon: '🚩', category: 'Your Faction',
    desc: 'Start a sub-faction inside your faction, or a new faction, that your protégés and admirers follow you into.',
    cost: (_s, p) => ({ hours: 6, energy: 15, pc: p?.sub === 'sub' ? 6 : 12 }), target: 'foundFaction',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'Independents have no factions' : isLeader(s) ? 'A party leader cannot also run a faction' : myFaction(s)?.founder === player(s).id ? `You already lead the ${myFaction(s)!.name}` : null),
    run: (s, rng, p) => foundFaction(s, rng, p.factionName ?? '', p.sub !== 'new'),
  },
  {
    id: 'factionSlate', name: 'Run A Faction Slate', icon: '📋', category: 'Your Faction',
    desc: 'As convenor, put a nominee from your faction into every pre-selection, even against sitting members.',
    cost: (_s, p) => ({ hours: 6, energy: 12, pc: p?.how === 'challenge' ? 10 : 5 }), target: 'slate',
    unavailable: (s) => (!myFaction(s) ? 'Only a faction convenor can run a slate' : s.writsIssued ? 'Nominations have closed for this election' : null),
    run: (s, rng, p) => runFactionSlate(s, rng, p.how === 'challenge'),
  },
  {
    id: 'factionPlaces', name: 'Press For Front-Bench Places', icon: '🪑', category: 'Your Faction',
    desc: 'As convenor, bargain with the leader for a front-bench place for one of your faction.',
    cost: () => ({ hours: 3, energy: 8, pc: 6 }), target: 'confirm',
    unavailable: (s) => (!myFaction(s) ? 'Only a faction convenor can bargain for places' : isLeader(s) ? 'You choose the front bench yourself' : null),
    run: (s, rng) => pressForPlaces(s, rng),
  },
  {
    id: 'challengeFaction', name: 'Challenge Faction Leadership', icon: '🏁', category: 'Your Faction',
    desc: 'Challenge the faction convenor, needs 35 influence.',
    cost: () => ({ hours: 4, energy: 20, pc: 8 }), target: 'confirm',
    unavailable: (s) => {
      const me = player(s);
      if (!me.faction || playerParty(s) === 'IND') return 'Join a faction first';
      if (isLeader(s)) return 'A party leader cannot also run a faction';
      if (s.partyOrg?.[me.party]?.factionLeaders[me.faction] === me.id) return 'You already lead your faction';
      return (s.player.factionInfluence ?? 0) < 35 ? `You need 35 faction influence (you have ${s.player.factionInfluence ?? 0})` : null;
    },
    run: (s, rng) => challengeFactionLeader(s, rng),
  },
  // ---------------------------------------------------------------- preselection
  {
    id: 'preselLobby', name: 'Canvass Members', icon: '📞', category: 'Preselection',
    desc: 'Canvass the branch members who vote in a pre-selection, with your volunteers, for any nominee you back.',
    cost: () => ({ hours: 8, energy: 18 }), target: 'presel',
    unavailable: (s) => (!myContests(s).length && !campaignRaces(s).length ? 'No pre-selection ballot under way (nominations open in January of an election year)' : null),
    run: (s, rng, p) => {
      practise(s, 'networking');
      // an old save's three-week contest still runs out the old way
      if (myContests(s).some((c) => c.id === p.contest) || (!p.contest && !campaignRaces(s).length && myContests(s).length)) return lobbyBranches(s, rng, p.contest, false);
      return campaignFor(s, rng, p.contest, p.person, 'canvass');
    },
  },
  {
    id: 'preselEndorse', name: 'Campaign For A Candidate', icon: '🫱', category: 'Preselection',
    desc: 'Publicly endorse a pre-selection nominee: the better known you are, the more members it moves.',
    cost: () => ({ hours: 4, energy: 8, pc: 2 }), target: 'presel',
    unavailable: (s) => (!campaignRaces(s).length ? 'No pre-selection ballot under way' : null),
    run: (s, rng, p) => campaignFor(s, rng, p.contest, p.person, 'endorse'),
  },
  {
    id: 'preselFaction', name: 'Call In Faction Numbers', icon: '🧮', category: 'Preselection',
    desc: 'Ask your faction to deliver branch votes, strongest for a nominee from your own faction.',
    cost: () => ({ hours: 3, energy: 5, pc: 4 }), target: 'presel',
    unavailable: (s) => (!myContests(s).length && !campaignRaces(s).length ? 'No pre-selection ballot under way' : !player(s).faction ? 'You are not in a faction' : null),
    run: (s, rng, p) => (myContests(s).some((c) => c.id === p.contest) || (!p.contest && !campaignRaces(s).length && myContests(s).length) ? lobbyBranches(s, rng, p.contest, true) : campaignFor(s, rng, p.contest, p.person, 'faction')),
  },
  {
    id: 'protegePresel', name: 'Nominate Protégé For Pre-Selection', icon: '🌱', category: 'Preselection',
    desc: 'Nominate your protégé for a seat, joining the field for pre-selection night in an election year.',
    cost: () => ({ hours: 4, energy: 8, pc: 3 }), target: 'seat',
    unavailable: (s) => {
      const ids = protegeIds(s);
      if (!ids.length) return 'Choose a protégé first (Protégé menu)';
      if (s.writsIssued) return 'Nominations have closed for this election';
      if (!ids.some((id) => protegeFree(s, s.people[id]) === null)) return protegeFree(s, s.people[ids[0]]);
      return null;
    },
    run: (s, rng, p) => {
      const pick = p.person && protegeIds(s).includes(p.person) ? p.person : protegeIds(s).find((id) => protegeFree(s, s.people[id]) === null);
      const pr = s.people[pick ?? ''];
      if (!pr) return 'Choose a protégé.';
      const busy = protegeFree(s, pr);
      if (busy) return busy;
      const seatId = p.seat ?? ownSeat(s);
      if (!seatId) return 'Choose an electorate.';
      if (!canContest(pr.party, SEAT_BY_ID[seatId])) return `${partyName(s, pr.party)} does not run candidates in ${SEAT_BY_ID[seatId].state}.`;
      if (s.seats[seatId].candidates[pr.party] === s.player.personId) return 'That is your own candidacy.';
      return openPreselection(s, rng, seatId, pr.party, pr.id);
    },
  },
  {
    id: 'senatePresel', name: 'Seek Senate Preselection', icon: '🏛️', category: 'Preselection',
    desc: "Seek a place on your party's Senate ticket, higher places are harder to win but safer.",
    cost: () => ({ hours: 4, energy: 8, pc: 3 }), target: 'senateRank',
    // no upper house (New Zealand, Queensland, the territories, and Tasmania's Council is not elected with the Assembly)
    hidden: () => JUR.unicameral,
    unavailable: (s) => (JUR.unicameral ? `${JUR.name.replace(/^the /, 'The ')} has no upper house to seek a place in` : senatePreselBlocked(s)),
    run: (s, rng, p) => seekSenateSpot(s, rng, p.state, p.rank ?? 2),
  },
  // ---------------------------------------------------------------- leaving
  {
    id: 'defect', name: 'Choose A Party', icon: '🔁', category: 'Defection',
    desc: 'Join a party closer to your beliefs, sitting members face a by-election.',
    cost: () => ({ hours: 4, energy: 10 }), target: 'party',
    unavailable: (s) => (isLeader(s) ? 'Resign the leadership first' : null),
    run: (s, rng, p) => defect(s, rng, p.party ?? ''),
  },
  {
    id: 'resignSeat', name: 'Resign Your Seat', icon: '🚪', category: 'Resignation',
    desc: 'Resign your seat, a by-election follows.',
    cost: () => ({ hours: 1, energy: 0 }), target: 'confirm',
    unavailable: (s) => (!isMP(s) ? 'You do not hold a seat' : null),
    run: (s, rng) => resignSeat(s, rng),
  },
  {
    id: 'leaveParty', name: 'Leave Party', icon: '🏳️', category: 'Resignation',
    desc: 'Leave the party and sit as an independent, keeping your seat.',
    cost: () => ({ hours: 1, energy: 0 }), target: 'confirm',
    unavailable: (s) => (playerParty(s) === 'IND' ? 'You are already an independent' : isLeader(s) ? 'Resign the leadership first' : null),
    run: (s, rng) => leaveParty(s, rng),
  },
  // ---- the United States: running statewide
  {
    id: 'usSenateRun', name: 'Run For The Senate', icon: '🏛️', category: 'Campaign',
    desc: 'Declare for your state’s Senate seat this cycle: win the primary and you give up your House seat.',
    cost: () => ({ hours: 8, energy: 15 }), target: 'confirm',
    hidden: () => !JUR.presidential,
    unavailable: (s) => (senateRunOpen(s).ok ? null : senateRunOpen(s).why ?? 'Not this cycle'),
    run: (s, rng) => (s.usPrim ? enterUsRun(s, rng, 'senate') : declareRun(s, 'senate')),
  },
  {
    id: 'usPresRun', name: 'Run For President', icon: '🇺🇸', category: 'Campaign',
    desc: 'Seek your party’s presidential nomination in the primaries, January to June of election year.',
    cost: () => ({ hours: 12, energy: 25, money: 50000 }), target: 'confirm',
    hidden: () => !JUR.presidential,
    unavailable: (s) => (presRunOpen(s).ok ? null : presRunOpen(s).why ?? 'Not this cycle'),
    run: (s, rng) => (s.usPrim ? enterUsRun(s, rng, 'president') : declareRun(s, 'president')),
  },
  {
    id: 'usTrail', name: 'Hit The Campaign Trail', icon: '🚌', category: 'Campaign',
    desc: 'Town halls, county fairs and rallies that build momentum for your statewide campaign.',
    cost: () => ({ hours: 10, energy: 15 }), target: 'none',
    hidden: () => !JUR.presidential,
    unavailable: (s) => (usRun(s) && !usRun(s)!.decided ? null : 'You are not running statewide'),
    run: (s, rng) => campaignTrail(s, rng),
  },
  {
    id: 'usLeadRun', name: 'Run For A Leadership Post', icon: '🗳️', category: 'Leadership',
    desc: 'Stand in your party conference’s election for the next rung: caucus chair, whip, then floor leader.',
    label: (s) => (leadBid(s).title ? `Run For ${leadBid(s).title}` : 'Run For A Leadership Post'),
    cost: () => ({ hours: 10, energy: 12, pc: 15 }), target: 'confirm',
    hidden: () => !JUR.presidential,
    unavailable: (s) => (leadBid(s).post ? null : leadBid(s).why ?? 'Not now'),
    run: (s, rng) => runForLeadership(s, rng),
  },
  {
    id: 'usGovRun', name: 'Run For Governor', icon: '🏛️', category: 'Campaign',
    desc: 'File for your party’s primary for governor of your state, when the governorship is up.',
    cost: () => ({ hours: 8, energy: 15 }), target: 'confirm',
    hidden: () => !JUR.presidential,
    unavailable: (s) => (!s.usPrim ? 'The primary season opens on 1 December' : s.usPrim.races.some((r) => r.office === 'governor' && !r.winner && r.party === s.people[s.player.personId].party && r.st === (s.player.homeState ?? s.people[s.player.personId].senate?.state ?? (s.people[s.player.personId].seatId ?? '').slice(0, 2).toUpperCase())) ? null : 'Your state’s governorship is not up this cycle'),
    run: (s, rng) => enterUsRun(s, rng, 'governor'),
  },
];

export function weeksSinceLastElection(s: GameState) {
  const last = s.elections.filter((e) => e.kind === 'federal').slice(-1)[0];
  if (!last) return 999;
  return (new Date(s.date).getTime() - new Date(last.date).getTime()) / (7 * 864e5);
}

function blocFor(s: GameState, party: string) {
  if (party === 'ALP') return 'ALP' as const;
  if (isCoalition(party)) return 'COAL' as const;
  if (party === 'GRN') return 'GRN' as const;
  if (party === 'ONP') return 'ONP' as const;
  if (party === 'IND') return 'IND' as const;
  return 'OTH' as const;
}

const BILL_TITLES: Record<string, string[]> = {
  housing: ['Housing Affordability (Build More Homes) Bill', 'Renters Protection Bill', 'Negative Gearing Reform Bill'],
  health: ['Medicare Bulk Billing Incentive Bill', 'Dental Care in Medicare Bill', 'Rural Health Workforce Bill'],
  climate: ['Climate Change (Net Zero Targets) Amendment Bill', 'Clean Energy Investment Bill', 'Gas Security Bill'],
  welfare: ['Social Security (Rent Assistance) Bill', 'Cost of Living Support Bill', 'Aged Care Reform Bill'],
  economy: ['Small Business Tax Relief Bill', 'Productivity Commission Amendment Bill', 'Budget Repair Bill'],
  immigration: ['Migration Amendment (Skilled Visas) Bill', 'Migration Caps Bill'],
  defence: ['Defence Industry Sovereign Capability Bill', 'Defence Amendment (Shipbuilding) Bill'],
  education: ['Free TAFE Bill', 'Student Debt Relief Bill', 'Schools Funding Bill'],
  crime: ['Crimes Amendment (Youth Offending) Bill', 'Bail Reform Bill', 'Victims of Crime Support Bill'],
  transport: ['High Speed Rail Authority Bill', 'National Roads Investment Bill', 'Urban Rail Funding Bill'],
};

// New Zealand's two-vote actions exist only under MMP: hide them everywhere else
for (const a of ACTIONS) if (a.id.startsWith('nz')) {
  const h = a.hidden;
  a.hidden = (s) => !JUR.mmp || !!h?.(s);
}

// In the campaign proper, campaigning takes half the energy: adrenaline and a travelling team.
const HALF_ENERGY_CATS = new Set<string>(['Campaign', 'Local Campaign', 'Electorate']);
for (const a of ACTIONS) {
  if (!HALF_ENERGY_CATS.has(a.category)) continue;
  const base = a.cost;
  a.cost = (s, p) => {
    const c = base(s, p);
    return campaignPeriod(s) ? { ...c, energy: Math.round(c.energy / 2) } : c;
  };
}

export function canAfford(s: GameState, c: ActionCost) {
  if (s.regime?.detainedUntil && s.date < s.regime.detainedUntil) return `You are held at Prey Sar prison until your bail hearing (${s.regime.detainedUntil})`;
  if (s.player.hours < c.hours) return 'Not enough hours left this week';
  if (s.player.energy < c.energy) return 'Not enough energy';
  if ((c.money ?? 0) > s.player.money) return 'Not enough money';
  if ((c.pc ?? 0) > s.player.pc) return 'Not enough political capital';
  return null;
}

/** Why a protégé cannot be sponsored for preselection right now (null if they can). */
export function protegeFree(s: GameState, pr: Person | undefined): string | null {
  if (!pr) return 'Choose a protégé';
  if (isMP(s, pr)) return `${fullName(pr)} already holds a seat`;
  if (pr.seatId && s.seats[pr.seatId]?.candidates[pr.party] === pr.id) return `${fullName(pr)} is already a candidate`;
  if ((s.preselections ?? []).some((c) => c.contenders.some((x) => x.personId === pr.id))) return `${fullName(pr)} is already in a preselection race`;
  return null;
}

const CAPITAL_SEAT: Record<string, string> = { federal: 'Canberra', nsw: 'Sydney', vic: 'Melbourne', qld: 'McConnel', wa: 'Perth', sa: 'Adelaide', tas: 'Clark', act: 'Kurrajong', nt: 'Port Darwin', nz: 'Wellington Central' };
/** The seat where the parliament sits, for the travel line. */
export function capitalSeat(s: GameState) {
  const name = CAPITAL_SEAT[JUR.id];
  return SEATS.find((x) => x.name === name)?.id ?? player(s).seatId ?? SEATS[0]?.id;
}
const AWAY = new Set(['Parliament', 'Media', 'Leadership', 'Party Actions', 'Your Faction', 'Leadership Contest', 'Dark Arts', 'Networking', 'Defection']);
/** Where the action took the player this week: the seat it targeted, home for local work, the capital for parliament. */
function noteTrail(s: GameState, a: { id: string; name: string; category: string }, params: ActionParams) {
  const seatId = params.seat ?? params.seats?.[0] ?? (AWAY.has(a.category) ? capitalSeat(s) : player(s).seatId ?? capitalSeat(s));
  if (!seatId || !SEAT_BY_ID[seatId]) return;
  const tr = (s.player.trail = (s.player.trail ?? []).filter((x) => x.date >= addDays(s.date, -7)));
  const last = tr[tr.length - 1];
  if (last && last.seatId === seatId && last.date === s.date) {
    if (!last.label.includes(a.name)) last.label = `${last.label} · ${a.name}`.slice(0, 120);
  } else tr.push({ date: s.date, seatId, label: a.name });
  if (tr.length > 30) tr.splice(0, tr.length - 30);
}

export function performAction(s: GameState, id: string, params: ActionParams = {}): string {
  const a = ACTIONS.find((x) => x.id === id);
  if (!a) return 'Unknown action';
  if (s.phase !== 'term' && s.phase !== 'campaign') return 'Not now';
  const why = a.unavailable(s) ?? canAfford(s, a.cost(s, params));
  if (why) return why;
  const c = a.cost(s, params);
  const money0 = s.player.money;
  const cp = checkpoints(s);
  s.player.hours -= c.hours;
  s.player.energy -= c.energy;
  s.player.money -= c.money ?? 0;
  s.player.pc -= c.pc ?? 0;
  const out = withRng(s, (rng) => a.run(s, rng, params));
  cp(a.name);
  noteTrail(s, a, params);
  // the money ledger: what each action brought in or cost
  const dm = s.player.money - money0;
  if (dm) {
    const L = (s.player.ledger = s.player.ledger ?? { now: {} });
    L.now[a.name] = (L.now[a.name] ?? 0) + dm;
  }
  // canvassing now and then ends up on Pollygram
  withRng(s, (rng) => gramAfterAction(s, rng, id));
  (s.player.activity = s.player.activity ?? {})[id] = (s.player.activity[id] ?? 0) + 1;
  syncFactionShares(s);
  // stats never leave 0–100, however many actions stack up in a week
  keepInBounds(s);
  // the personal vote follows the player's stats
  const seatId = player(s).seatId;
  if (seatId) s.seats[seatId].playerPop = playerPersonalVote(s);
  return out;
}

// ---- interview mini-game ---------------------------------------------------
export interface InterviewQ {
  q: string;
  answers: { id: string; text: string; style: 'candour' | 'spin' | 'attack' | 'policy' }[];
}

export function interviewQuestions(s: GameState, rng: Rng): { journalistId: string; qs: InterviewQ[] } {
  const journos = Object.values(s.people).filter((p) => p.kind === 'journalist');
  const j = rng.pick(journos);
  const party = partyName(s, playerParty(s));
  const issue = rng.pick(ISSUES);
  const qs: InterviewQ[] = [
    {
      q: `Voters say ${issue.name.toLowerCase()} is getting worse. What would ${party} actually do about it?`,
      answers: [
        { id: 'a', text: 'Give a specific, costed answer and admit it will take time.', style: 'policy' },
        { id: 'b', text: 'Pivot to talking points about "working families".', style: 'spin' },
        { id: 'c', text: 'Blame the other side for the mess.', style: 'attack' },
      ],
    },
    isLeader(s)
      ? {
          q: 'Some of your own colleagues are briefing against you. Is your leadership under threat?',
          answers: [
            { id: 'a', text: 'Confront it: "If anyone has a problem, say it to my face in the party room."', style: 'attack' },
            { id: 'b', text: 'Shore up support: list the colleagues and unions backing you, and talk about the plan.', style: 'policy' },
            { id: 'c', text: 'Acknowledge the frustration and promise to listen to the party room.', style: 'candour' },
          ],
        }
      : {
          q: 'Your colleagues are briefing against your leader. Do you have full confidence in them?',
          answers: [
            { id: 'a', text: '"Absolutely, one hundred per cent." (Said very quickly.)', style: 'spin' },
            { id: 'b', text: 'Admit there are frustrations, but back the leader.', style: 'candour' },
            { id: 'c', text: 'Refuse to engage with "Canberra gossip".', style: 'attack' },
          ],
        },
    {
      q: `There are reports about a donor connected to your campaign. Can you rule out any conflict of interest?`,
      answers: [
        { id: 'a', text: 'Commit to publishing every donation over $1,000.', style: 'candour' },
        { id: 'b', text: 'Say everything was declared "in accordance with the rules".', style: 'spin' },
        { id: 'c', text: "Point out the journalist's outlet has its own conflicts.", style: 'attack' },
      ],
    },
    {
      q: 'Name one thing your own side has got wrong in the last year.',
      answers: [
        { id: 'a', text: 'Name something real and say how you would fix it.', style: 'candour' },
        { id: 'b', text: '"I think we could have communicated better."', style: 'spin' },
        { id: 'c', text: 'Turn it into a policy pitch on the economy.', style: 'policy' },
      ],
    },
  ];
  return { journalistId: j.id, qs: rng.shuffle(qs).slice(0, 3) };
}

export function resolveInterview(s: GameState, journalistId: string, styles: InterviewQ['answers'][number]['style'][]) {
  return withRng(s, (rng) => {
    let score = 0;
    for (const st of styles) {
      const base = st === 'policy' ? skill(s, 'intelligence') * 0.4 + skill(s, 'economics') * 0.3 : st === 'spin' ? skill(s, 'media') * 0.5 + skill(s, 'darkArts') * 0.2 : st === 'attack' ? skill(s, 'debate') * 0.5 : skill(s, 'empathy') * 0.3 + s.player.stats.integrity * 0.04;
      score += base + rng.normal(0, 1.4) - 2.2;
      if (st === 'candour') s.player.stats.integrity += 1;
      if (st === 'spin') s.player.stats.integrity -= 1;
    }
    practise(s, 'media', 2);
    practise(s, 'debate', 1);
    const j = s.people[journalistId];
    s.player.stats.recognition += 3;
    let text: string;
    if (score > 3) {
      s.player.stats.popularity += 3;
      j.warmth = clamp(j.warmth + 8, -100, 100);
      if (isLeader(s)) pressure(s, playerBloc(s), 0.15, 'Campaigning and announcements');
      text = `A strong interview. ${fullName(j)} called it "the most candid ${party(s)} performance in years".`;
      news(s, { outlet: j.outlet ?? 'Press', headline: `${fullName(player(s))} impresses in wide-ranging interview`, tone: 'good', about: [s.player.personId] });
    } else if (score < -1) {
      s.player.stats.popularity -= 3;
      j.warmth = clamp(j.warmth - 4, -100, 100);
      if (isLeader(s)) pressure(s, playerBloc(s), -0.15, 'Campaigning and announcements');
      text = `A rough interview. ${fullName(j)} kept pressing and the evasions were obvious.`;
      news(s, { outlet: j.outlet ?? 'Press', headline: `${fullName(player(s))} squirms in tough interview`, tone: 'bad', about: [s.player.personId] });
    } else {
      s.player.stats.popularity += 1;
      text = `A competent interview with ${fullName(j)}. No disasters.`;
    }
    const seatId = player(s).seatId;
    if (seatId) s.seats[seatId].playerPop = playerPersonalVote(s);
    return text;
  });
}

const party = (s: GameState) => partyName(s, playerParty(s));

export function startInterview(s: GameState) {
  const a = ACTIONS.find((x) => x.id === 'interview')!;
  const why = a.unavailable(s) ?? canAfford(s, a.cost(s));
  if (why) return { error: why };
  const c = a.cost(s);
  s.player.hours -= c.hours;
  s.player.energy -= c.energy;
  return withRng(s, (rng) => interviewQuestions(s, rng));
}

export { chief, SEATS };

// ---- social media -----------------------------------------------------------
const HANDLE = (s: GameState) => '@' + (player(s).first + player(s).last).replace(/[^A-Za-z]/g, '');

export function postText(s: GameState, p: ActionParams) {
  const topic = p.topic ?? 'issue';
  const tone = p.tone ?? 'positive';
  const iss = issueName(p.issue).toLowerCase();
  const mine = partyName(s, playerParty(s));
  const other = p.party ? partyName(s, p.party) : 'the other mob';
  const T: Record<string, Record<string, string>> = {
    issue: {
      positive: `Spent the morning talking ${iss} with locals. Real people, real solutions. We're listening. 🇦🇺`,
      attack: `Ten years of excuses on ${iss}. Australians deserve better than this.`,
      humour: `Me explaining ${iss} policy at the family BBQ vs. my uncle who read one headline 🔥🌭`,
      serious: `A thread on ${iss}, why it matters and what we should do next. 🧵 (1/7)`,
    },
    policy: {
      positive: `Proud to back ${mine}'s plan on ${iss}. Costed, fair and ready to go.`,
      attack: `Our ${iss} plan is costed. Theirs fits on a napkin. Choose wisely.`,
      humour: `Our ${iss} policy has more detail than my group chat has memes. That's saying something.`,
      serious: `Here is exactly how ${mine}'s ${iss} policy works, who pays and who benefits.`,
    },
    party: {
      positive: `Credit where it's due: ${other} got this one right. Politics can be better than point-scoring.`,
      attack: `${other} had their chance and blew it. Every. Single. Time.`,
      humour: `${other}'s new slogan was clearly workshopped by a committee of ten people who've never met a voter 😂`,
      serious: `Let's look at ${other}'s record, line by line. The numbers don't lie.`,
    },
  };
  return T[topic][tone];
}

function socialPost(s: GameState, rng: Rng, p: ActionParams): string {
  const tone = p.tone ?? 'positive';
  const text = postText(s, p);
  const spread = tone === 'humour' ? 3.2 : tone === 'attack' ? 2.6 : 1.8;
  const roll = skill(s, 'media') * 0.55 + skill(s, 'charisma') * 0.3 + s.player.stats.recognition / 25 + rng.normal(0, spread) + (tone === 'serious' ? -0.6 : 0);
  practise(s, 'media', 0.8);
  const likes = Math.max(3, Math.round(Math.exp(2.5 + roll * 0.55) * rng.range(0.6, 1.4)));
  if (p.issue && (p.topic ?? 'issue') !== 'party') s.national.salience[p.issue] = clamp((s.national.salience[p.issue] ?? 3) + 0.05, 0, 10);
  news(s, { outlet: `Chirper · ${HANDLE(s)}`, headline: `“${text}”`, tone: roll > 7 ? 'good' : roll < 1 ? 'bad' : 'neutral', about: [s.player.personId] });
  // Pollygram: followers for every post, and a designed post every third time
  chirpFromSocial(s, rng, text, roll);
  const gp = gramAfterSocial(s, rng, { topic: p.topic, tone, issue: p.issue, party: p.party }, roll);
  if (gp) chirpGram(s, rng, gp.id, gp.caption);
  const gpLine = gp ? ` Your team also put up a new Pollygram post (${gp.likes.toLocaleString()} likes).` : '';
  if (roll > 7) {
    s.player.stats.recognition += rng.int(4, 8);
    s.player.stats.popularity += 2;
    if (p.topic === 'party' && tone === 'attack' && p.party) pressure(s, blocFor(s, p.party), -0.05, 'Campaigning and announcements');
    if (isLeader(s)) pressure(s, playerBloc(s), 0.05, 'Campaigning and announcements');
    return `Your post went viral: ${likes.toLocaleString()} likes and a pick-up on the evening news.${gpLine}`;
  }
  if (roll < 1) {
    s.player.stats.popularity -= 3;
    if (tone === 'attack') s.player.stats.integrity -= 1;
    news(s, { outlet: rng.pick(OUTLETS).name, headline: `${fullName(player(s))} slammed over social media post`, tone: 'bad', about: [s.player.personId] });
    return `The post backfired. ${likes.toLocaleString()} likes, but the quote-tweets are brutal and a journalist wrote it up.${gpLine}`;
  }
  s.player.stats.recognition += 1;
  return `Posted. ${likes.toLocaleString()} likes and a handful of replies.${gpLine}`;
}

// ---- policy pitch -------------------------------------------------------------
function pitchPolicy(s: GameState, rng: Rng, p: ActionParams): string {
  const issue = p.issue ?? 'economy';
  const party = s.parties[playerParty(s)];
  const leaderId = s.leaders[playerParty(s) === 'LNP' ? 'LIB' : playerParty(s)] ?? s.leaders[playerParty(s)];
  const leader = s.people[leaderId];
  const dir = p.stance === 'cut' ? -1 : 1;
  const fit = (party.issues[issue] ?? 0) * dir; // does the party already lean this way?
  const chance = isLeader(s) ? 1 : clamp(0.3 + (leader?.warmth ?? 0) / 200 + fit * 0.25 + skill(s, 'persuasion') * 0.04 + skill(s, 'intelligence') * 0.02 + s.player.stats.partyLoyalty / 400, 0.05, 0.95);
  practise(s, 'persuasion');
  const what = `${dir > 0 ? 'more' : 'less'} government action on ${issueName(issue).toLowerCase()}`;
  if (!rng.chance(chance)) {
    if (leader) leader.warmth = clamp(leader.warmth - 3, -100, 100);
    return `${leader ? fullName(leader) : 'The leader'} read your pitch for ${what} and said "not now".`;
  }
  party.issues[issue] = clamp((party.issues[issue] ?? 0) + dir * 0.15, -1, 1);
  s.national.salience[issue] = clamp((s.national.salience[issue] ?? 3) + 0.4, 0, 10);
  const sal = s.national.salience[issue];
  const quality = skill(s, 'intelligence') * 0.5 + skill(s, 'economics') * 0.3 + rng.normal(0, 1.5);
  pressure(s, playerBloc(s), (quality > 3 ? 1 : -0.5) * (0.06 + sal * 0.01) * (1 + fit), 'Campaigning and announcements');
  s.player.stats.recognition += 4;
  s.player.promises.push(`${issueName(issue)} (${fmtDate(s.date, { month: 'short', year: 'numeric' })})`);
  news(s, { outlet: rng.pick(OUTLETS).name, headline: `${partyName(s, playerParty(s))} commits to ${what}, announced by ${fullName(player(s))}`, tone: quality > 3 ? 'good' : 'bad', about: [s.player.personId] });
  return `Approved. You announced ${what} on behalf of the party.${quality > 3 ? ' It landed well.' : ' Economists have questions about the costings.'}`;
}

// ---- weekly automation and courses -------------------------------------------
/** Runs the player's automated actions at the start of a week; returns a summary. */
/** What the staff's repeated actions will cost, and raise, next week. */
export function projectedWeek(s: GameState) {
  let cost = 0;
  let income = 0;
  const auto = s.player.auto ?? {};
  for (const id of AUTOMATABLE) {
    const n = auto[id] ?? 0;
    if (!n) continue;
    const a = ACTIONS.find((x) => x.id === id)!;
    cost += (a.cost(s, s.player.autoParams?.[id] ?? {}).money ?? 0) * n;
    // income: what this action netted last week, per run, plus its cost back
    const last = s.player.ledger?.last?.[a.name];
    if (last !== undefined && last > 0) income += last;
  }
  return { cost, income };
}

export function runAutomation(s: GameState): string[] {
  const out: string[] = [];
  const auto = s.player.auto ?? {};
  for (const id of AUTOMATABLE) {
    const n = auto[id] ?? 0;
    for (let i = 0; i < n; i++) {
      const a = ACTIONS.find((x) => x.id === id)!;
      const params = s.player.autoParams?.[id] ?? {};
      if ((a.target === 'seats' || a.target === 'adCampaign') && !(params.seats ?? []).length) {
        out.push(`${a.name}: skipped (no electorates chosen)`);
        break;
      }
      if (id === 'rest' && s.player.energy >= 95) {
        out.push(`${a.name}: skipped (energy is already full)`);
        break;
      }
      const why = a.unavailable(s) ?? canAfford(s, a.cost(s, params));
      if (why) {
        out.push(`${a.name}: skipped (${why.toLowerCase()})`);
        break;
      }
      out.push(`${a.name}: ${performAction(s, id, params)}`);
    }
  }
  return out;
}

export function courseTick(s: GameState) {
  const c = s.player.course;
  if (!c) return;
  s.player.hours = Math.max(0, s.player.hours - 4);
  c.weeksLeft -= 1;
  if (c.weeksLeft > 0) return;
  const before = s.player.skills[c.skill];
  s.player.skills[c.skill] = Math.min(10, before + 1);
  s.player.course = undefined;
  msg(s, { from: s.chiefOfStaffId, title: 'Course complete', body: `You finished your ${skillName(c.skill)} course. ${skillName(c.skill).replace(/^./, (x) => x.toUpperCase())} is now ${s.player.skills[c.skill]}/10.`, kind: 'info', popup: true });
}


// ---- dark-arts helpers -------------------------------------------------------
function myLeaderId(s: GameState) {
  const party = playerParty(s);
  return s.leaders[party] ?? s.leaders[party === 'LNP' ? 'LIB' : party];
}
function orgOf(s: GameState) {
  const party = playerParty(s);
  s.partyOrg = s.partyOrg ?? {};
  return s.partyOrg[party] ?? s.partyOrg[party === 'LNP' ? 'LIB' : party] ?? { stability: 72, members: 0, fee: 0, funds: 0, officers: [], factionLeaders: {} };
}
function darkLeaderCheck(s: GameState) {
  if (playerParty(s) === 'IND') return 'Independents have no leader to undermine';
  if (isLeader(s)) return 'You are the leader';
  if (!s.people[myLeaderId(s)]) return 'Your party has no leader';
  return null;
}
function leaderApprovalHit(s: GameState, amt: number) {
  const id = myLeaderId(s);
  if (id === s.government.pmId) approvalHit(s, 'pm', -(amt));
  else if (id === s.government.oppLeaderId) approvalHit(s, 'opp', -(amt));
}
/** Returns a message if the player was found out, otherwise undefined. */
function caught(s: GameState, rng: Rng, base: number, victimId: string): string | undefined {
  const risk = Math.max(0.02, base - skill(s, 'darkArts') * 0.02 + (s.player.values.spin < 4 ? 0.04 : 0));
  if (!rng.chance(risk)) return undefined;
  const victim = s.people[victimId];
  s.player.stats.integrity -= 6;
  s.player.stats.partyLoyalty -= 15;
  if (victim) victim.warmth = clamp(victim.warmth - 40, -100, 100);
  news(s, { outlet: rng.pick(OUTLETS).name, headline: `${fullName(player(s))} exposed as the source of damaging briefings`, tone: 'bad', about: [s.player.personId] });
  return `It worked, but you were found out. ${victim ? `${fullName(victim)} knows it was you. ` : ''}Your standing in the party has taken a big hit.`;
}

function leaderOnly(s: GameState) {
  if (playerParty(s) === 'IND') return 'Independents have no party room';
  return isLeader(s) ? null : 'Only the party leader can do this';
}

function inContest(s: GameState) {
  const c = s.leadershipContest;
  return !!c && (c.candidates.includes(s.player.personId) || (!!c.championId && c.candidates.includes(c.championId)));
}

// Every routine action with no target can be put on repeat: staff carry it out each week,
// including every week skipped with the month and quarter buttons.
const NOT_AUTOMATABLE = new Set(['callElection', 'resignSeat', 'leaveParty', 'defect', 'breakaway', 'challengeLeader', 'challengeFaction', 'stalkingHorse', 'countNumbers', 'training', 'interview', 'seatPoll', 'localPoll', 'factionPeace', 'partyRetreat', 'crackdown', 'unityAddress', 'memberPoll', 'leakLeader', 'whiteAnt', 'leak']);
for (const a of ACTIONS) if ((a.target === 'none' || a.target === 'issue') && !NOT_AUTOMATABLE.has(a.id) && !AUTOMATABLE.includes(a.id)) AUTOMATABLE.push(a.id);

/** Keep a record of every poll the player pays for, for the Polling centre. */
export function recordCommissioned(s: GameState, p: Omit<CommissionedPoll, 'id' | 'date' | 'jur'>) {
  const list = (s.player.commissioned = s.player.commissioned ?? []);
  list.unshift({ ...p, id: newId(s, 'cp'), date: s.date, jur: s.settings.jurisdiction ?? 'federal' });
  if (list.length > 60) list.length = 60;
}


// ---------------------------------------------------------------- advertising

/** The rival an attack ad goes after in a seat: the holder if it is not you, else the strongest challenger. */
export function adRival(s: GameState, seatId: string, mine: string, want?: string): string | undefined {
  const seat = s.seats[seatId];
  const ours = (p: string) => p === mine || (isCoalition(p) && isCoalition(mine));
  if (want) return seat.candidates[want] && !ours(want) ? want : undefined;
  const prim = modelPrimaries(s, seatId);
  return Object.keys(seat.candidates)
    .filter((p) => !ours(p) && p !== 'OTH')
    .sort((a, b) => (prim[b] ?? 0) - (prim[a] ?? 0))[0];
}

/** The people an ad campaign can promote: you, your protégés, and colleagues standing for the party. */
export function adCandidates(s: GameState): Person[] {
  const me = player(s);
  const mine = playerParty(s);
  const pro = new Set(protegeIds(s));
  const standing = (p: Person) => !!p.seatId && (s.seats[p.seatId]?.candidates[p.party] === p.id || s.seats[p.seatId]?.memberId === p.id);
  return Object.values(s.people)
    .filter((p) => p.alive && !p.retired && (p.party === mine || (isCoalition(p.party) && isCoalition(mine))) && standing(p))
    .sort((a, b) => Number(b.id === me.id) - Number(a.id === me.id) || Number(pro.has(b.id)) - Number(pro.has(a.id)) || a.last.localeCompare(b.last));
}

function runAds(s: GameState, rng: Rng, p: ActionParams): string {
  const me = player(s);
  const mine = playerParty(s);
  const type = p.adType ?? 'promote';
  const who = p.adFor ? s.people[p.adFor] : undefined;
  // ads for one candidate run where they are standing
  const seats = (who?.seatId ? [who.seatId] : p.seats ?? []).slice(0, 150);
  if (!seats.length) return 'Pick at least one electorate.';
  const amount = p.amount ?? 10000;
  const up = type === 'promote' ? 1 : type === 'contrast' ? 0.55 : 0;
  const down = type === 'attack' ? 1 : type === 'contrast' ? 0.55 : 0;
  if (p.issue) s.national.salience[p.issue] = clamp((s.national.salience[p.issue] ?? 3) + 0.03 * seats.length, 0, 10);
  const media = 1 + skill(s, 'media') * 0.04;
  const rows: { id: string; up: number; down: number; rival?: string }[] = [];
  const hit: Record<string, number> = {};
  for (const id of seats) {
    const base = Math.log10(1 + amount / 2000) * 0.3 * media * issueFit(s, id, p.issue);
    const party = who?.party ?? mine;
    const r = { id, up: 0, down: 0, rival: undefined as string | undefined };
    if (up) r.up = effort(s, id, party, base * up * (who ? 1.15 : 1));
    if (down) {
      const rival = adRival(s, id, mine, p.adTarget || undefined);
      if (rival) {
        const seat = s.seats[id];
        // a sitting member has a record to attack, but a personal vote to shield them
        const cand = s.people[seat.candidates[rival]];
        const shield = seat.memberId && cand && seat.memberId === cand.id ? 0.85 : 1;
        const amt = base * down * 1.2 * shield * (s.phase === 'campaign' ? 1.35 : 1);
        seat.campaign[rival] = Math.max(-6, (seat.campaign[rival] ?? 0) - amt);
        // some of the votes you peel off come to you; most scatter
        r.up += effort(s, id, mine, amt * 0.22);
        r.down = amt;
        r.rival = rival;
        hit[rival] = (hit[rival] ?? 0) + amt;
      }
    }
    rows.push(r);
  }
  // a national buy moves the national conversation
  const scale = Math.min(0.12, Math.log10(1 + (amount * seats.length) / 200000) * 0.05);
  if (seats.length >= 40) {
    if (up) pressure(s, playerBloc(s), scale * up, 'Campaign advertising');
    const top = Object.entries(hit).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (top && down) pressure(s, blocOf(top, s.parties), -scale * down * 1.2, `${partyName(s, mine)} attack ads`);
  }
  // you, or the person you promoted, become better known
  const extra: string[] = [];
  if (up && (!who || who.isPlayer)) {
    s.player.stats.recognition += Math.min(6, Math.ceil(seats.length / 5));
    if (who?.isPlayer || seats.includes(me.seatId ?? '')) s.player.stats.popularity += Math.min(3, 0.6 + Math.log10(1 + amount / 5000));
  } else if (up && who) {
    who.warmth = clamp(who.warmth + 6, -100, 100);
    who.quality = Math.min(10, who.quality + 0.05);
    extra.push(`${fullName(who)} appreciated the support`);
  }
  // going negative: voters notice, and some of it bounces back
  if (down) {
    s.player.stats.integrity -= type === 'attack' ? 1.5 : 0.6;
    const risk = (type === 'attack' ? 0.1 : 0.05) * (1 - s.player.stats.discipline / 250);
    if (rng.chance(risk)) {
      for (const r of rows) {
        const back = r.down * 0.45;
        s.seats[r.id].campaign[mine] = (s.seats[r.id].campaign[mine] ?? 0) - back;
        r.up -= back;
      }
      s.player.stats.popularity -= 2;
      news(s, { outlet: 'The National Ledger', headline: `Backlash: voters recoil at ${partyName(s, mine)} attack ads`, tone: 'bad', about: [me.id] });
      extra.push('the attack ads backfired: a media backlash cost you support');
    } else for (const [rv, amt] of Object.entries(hit)) if (amt > 1.5) news(s, { outlet: 'Nine News', headline: `${partyName(s, mine)} goes negative on ${s.parties[rv]?.short ?? rv}`, tone: 'neutral', about: [me.id] });
  }
  practise(s, 'media', Math.min(4, 0.5 * seats.length));
  const nm = (x: string) => SEAT_BY_ID[x]?.name ?? x;
  const short = (x?: string) => (x ? s.parties[x]?.short ?? x : '');
  const list =
    rows.length <= 6
      ? rows.map((r) => `${nm(r.id)}: ${up || r.up ? `+${r.up.toFixed(2)} ${who ? fullName(who) : short(mine)}` : ''}${r.rival ? `${up || r.up ? ', ' : ''}−${r.down.toFixed(2)} ${short(r.rival)}` : down ? ' no rival to attack' : ''}`).join('; ')
      : `averaging ${up ? `+${(rows.reduce((a, r) => a + r.up, 0) / rows.length).toFixed(2)} for you` : ''}${down ? `${up ? ', ' : ''}−${(rows.reduce((a, r) => a + r.down, 0) / rows.length).toFixed(2)} for your rivals (${Object.keys(hit).map(short).join(', ')})` : ''} a seat`;
  const kind = type === 'promote' ? `positive ads for ${who ? (who.isPlayer ? 'you' : fullName(who)) : `${short(mine)} candidates`}` : type === 'attack' ? `attack ads against ${p.adTarget ? short(p.adTarget) : 'your strongest rivals'}` : `contrast ads (${who ? (who.isPlayer ? 'you' : fullName(who)) : short(mine)} against ${p.adTarget ? short(p.adTarget) : 'your rivals'})`;
  return `Your ${p.issue ? `${issueName(p.issue).toLowerCase()} ` : ''}${kind} ran in ${seats.length} electorate${seats.length > 1 ? 's' : ''} (${money(amount)} each, ${money(amount * seats.length)} in all): ${list}.${extra.length ? ' ' + extra.map((x) => x[0].toUpperCase() + x.slice(1)).join('. ') + '.' : ''}`;
}

/** Who sits in this parliament: members and senators federally, members of parliament elsewhere. */
function mpsWord() {
  return JUR.id === 'federal' ? 'members and senators' : JUR.unicameral ? 'members of parliament' : 'members of either house';
}
