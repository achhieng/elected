import { resolveLeadRun } from './usLeadership';
import { resolveOpening, resolveUpNext, resolveCampEvent } from './usPrimary';
import { resolveCoalitionOffer } from './coalition';
import { keepInBounds, govPoll } from './helpers';
import { resolveCrisis } from './crisis';
import { addCommitment, lobbyAsk } from './commitments';
import { LEADERSHIP_RESOLVERS } from './leadership';
import { addVolunteers } from './nation';
import { resolveRequest } from './decisions';
import { UNREST_RESOLVERS } from './budgetPolitics';
import { DEFECTION_RESOLVERS, defectionEvent } from './defections';
import { SUPPLY_RESOLVERS } from './supply';
import { GRASSROOTS_RESOLVERS } from './grassroots';
import { LOCAL_RESOLVERS } from './localElections';
import { resolveByRun, resolveByPick } from './byelection';
import { OUTLETS } from '../data/names';
import { ISSUES, isCoalition } from '../data/parties';
import { SEAT_BY_ID, SEATS } from './model';
import { fullName, addHistory, ageOf, generatePerson } from './people';
import { msg, news, log, player, playerParty, partyName, pressure, clamp, isMP, isLeader, isPM, chief, money, inGovernment, skill, pickFresh, approvalHit } from './helpers';
import { fmtDate, playerPersonalVote } from './setup';
import type { GameState } from './types';
import { Rng } from './rng';
import { scandalFallout } from './lifeEvents';
import { FLAVOUR_EVENTS, FLAVOUR_RESOLVERS } from './flavour';
import { resolveNationEvent } from './nationEvents';
import { resolveSurplusPlan } from './treasury';

interface EventDef {
  id: string;
  /** a scandal involving the player: rationed to about one a year */
  scandal?: boolean;
  weight: (s: GameState) => number;
  fire: (s: GameState, rng: Rng) => void;
}

const freq = (s: GameState) => (s.settings.events === 'low' ? 0.6 : s.settings.events === 'high' ? 1.5 : 1);
const scandalFreq = (s: GameState) => (s.settings.scandals === 'low' ? 0.5 : s.settings.scandals === 'high' ? 1.8 : 1);

function challenge(s: GameState, eventId: string, title: string, body: string, choices: { id: string; label: string; hint?: string }[], data: Record<string, unknown> = {}) {
  msg(s, { from: s.chiefOfStaffId, title, body, kind: 'challenge', choices, eventId, data });
}

// ------------------------------------------------------------------ player events
const PLAYER_EVENTS: EventDef[] = [
  {
    id: 'hotMic',
    scandal: true,
    weight: (s) => 0.03 * freq(s) * (1 - s.player.stats.discipline / 200),
    fire: (s) =>
      challenge(s, 'hotMic', 'Caught on a hot mic', 'A microphone you thought was off caught you calling a local council "a bunch of clowns". The clip is spreading fast.', [
        { id: 'apologise', label: 'Apologise unreservedly', hint: 'Integrity up, small popularity hit' },
        { id: 'double', label: 'Double down: they are clowns', hint: 'Risky: could backfire or go viral in a good way' },
        { id: 'blame', label: 'Blame a staffer for the context', hint: 'Integrity and loyalty hit' },
      ]),
  },
  {
    id: 'donorOffer',
    weight: (s) => 0.035 * freq(s),
    fire: (s, rng) => {
      const donor = rng.pick(Object.values(s.people).filter((p) => p.kind === 'donor' || p.kind === 'lobbyist'));
      const amount = rng.int(3, 9) * 10000;
      challenge(s, 'donorOffer', `${fullName(donor)} offers ${money(amount)}`, `${fullName(donor)} (${donor.office}) wants to donate ${money(amount)} to your campaign. They would also "appreciate a meeting" about a planning matter.`, [
        { id: 'accept', label: `Accept the ${money(amount)}`, hint: 'Money now, scandal risk later' },
        { id: 'meetingOnly', label: 'Take the meeting but refuse the money' },
        { id: 'decline', label: 'Decline politely', hint: 'Integrity up' },
      ], { donorId: donor.id, amount });
    },
  },
  {
    id: 'flood',
    weight: (s) => {
      const seat = SEAT_BY_ID[player(s).seatId ?? ''];
      return seat && seat.cls !== 'inner' ? 0.02 * freq(s) : 0.005;
    },
    fire: (s) => {
      const seat = SEAT_BY_ID[player(s).seatId!];
      challenge(s, 'flood', `Flooding in ${seat.name}`, `Heavy rain has flooded towns across ${seat.region}. Residents are being evacuated and the cameras are on their way.`, [
        { id: 'visit', label: 'Go there now in gumboots', hint: '−20 energy, big local boost' },
        { id: 'statement', label: 'Issue a statement and follow up next week' },
        { id: 'stay', label: 'Stay in Canberra for a vote' },
      ], { seatId: seat.id });
    },
  },
  {
    id: 'journoLeak',
    weight: (s) => (isMP(s) && !isLeader(s) && !isPM(s) && !s.player.role.startsWith('leader') ? 0.025 * freq(s) : 0),
    fire: (s, rng) => {
      const j = rng.pick(Object.values(s.people).filter((p) => p.kind === 'journalist'));
      challenge(s, 'journoLeak', `${fullName(j)} wants a story`, `${fullName(j)} from ${j.outlet} has heard there is tension in your party room and asks if you can "add some colour" on background.`, [
        { id: 'leak', label: 'Give them something juicy', hint: 'Dark Arts; journalist warmth up; loyalty risk' },
        { id: 'refuse', label: 'Refuse and tell your whip', hint: 'Loyalty up' },
        { id: 'deflect', label: 'Offer an on-record policy story instead' },
      ], { journoId: j.id });
    },
  },
  {
    id: 'crypto',
    weight: (s) => (s.player.traits.includes('cryptoScandal') && !s.flags.cryptoDone && s.week > 6 ? 0.08 : 0),
    fire: (s) => {
      s.flags.cryptoDone = true;
      challenge(s, 'crypto', 'Questions about your crypto fortune', 'Reporters have found that the token you profited from collapsed weeks after you sold, wiping out thousands of small investors.', [
        { id: 'donate', label: 'Donate $100k to a financial counselling charity', hint: 'Costs money, limits the damage' },
        { id: 'legal', label: '"Everything I did was legal."' },
        { id: 'attack', label: 'Accuse the media of a smear campaign' },
      ]);
    },
  },
  {
    id: 'dynasty',
    weight: (s) => (s.player.traits.includes('dynasty') && !s.flags.dynastyDone && s.week > 3 ? 0.05 : 0),
    fire: (s) => {
      s.flags.dynastyDone = true;
      challenge(s, 'dynasty', 'The family name', 'A columnist writes that you are "a pale photocopy of your parent", who held the seat for two decades. Talkback is running with it.', [
        { id: 'embrace', label: 'Embrace the legacy at a family event' },
        { id: 'distance', label: 'Stress you are your own person with your own ideas' },
        { id: 'ignore', label: 'Ignore it' },
      ]);
    },
  },
  {
    id: 'endorsement',
    weight: (s) => 0.025 * freq(s),
    fire: (s, rng) => {
      const pool = Object.values(s.people).filter((p) => (p.kind === 'unionist' || p.kind === 'lobbyist') && p.org && p.alive && !p.retired);
      if (!pool.length) return;
      const org = rng.pick(pool);
      if (rng.chance(0.5)) {
        const ask = lobbyAsk(s, rng, org);
        challenge(s, 'lobbyAsk', `${ask.fromName} wants legislation`, `${fullName(org)} of the ${ask.fromName} will back you with ${money(ask.reward.money ?? 0)}${ask.reward.volunteers ? ` and ${ask.reward.volunteers} volunteers` : ''} if you commit to this: ${ask.text.charAt(0).toLowerCase()}${ask.text.slice(1)} (by ${fmtDate(ask.due)}). Half now, half when you deliver.`, [
          { id: 'accept', label: 'Make the commitment', hint: 'Money and volunteers now; you must deliver' },
          { id: 'counter', label: 'Ask for more support', hint: 'Persuasion: they may raise the offer, or walk away' },
          { id: 'decline', label: 'Decline' },
        ], { ask });
        return;
      }
      const issue = rng.pick(ISSUES);
      challenge(s, 'endorsement', `${org.org} wants a commitment`, `${fullName(org)} of the ${org.org} will endorse you and mobilise members if you publicly commit to their position on ${issue.name.toLowerCase()}.`, [
        { id: 'commit', label: 'Make the commitment', hint: 'Volunteers and money; locks in a promise' },
        { id: 'decline', label: 'Decline' },
      ], { orgId: org.id, issue: issue.id });
    },
  },
  {
    id: 'branchStack',
    scandal: true,
    weight: (s) => (playerParty(s) !== 'IND' && s.player.stats.partyLoyalty < 45 ? 0.03 * freq(s) : 0.004),
    fire: (s) =>
      challenge(s, 'branchStack', 'Branch-stacking allegations', 'Party head office has received complaints that new members in your local branches were signed up en masse by your supporters.', [
        { id: 'cooperate', label: 'Cooperate with the review', hint: 'Loyalty up, PC cost' },
        { id: 'deny', label: 'Deny everything' },
        { id: 'counter', label: 'Accuse your factional rivals of the same', hint: 'Dark Arts' },
      ]),
  },
  {
    id: 'challengeSoundout',
    weight: (s) => {
      if (!isMP(s) || isLeader(s) || playerParty(s) === 'IND') return 0;
      const party = playerParty(s);
      const leaderBad = inGovernment(s, party) ? s.national.pmApproval < 40 : s.national.oppApproval < 34;
      return leaderBad && s.player.stats.popularity > 30 ? 0.05 : 0;
    },
    fire: (s) =>
      challenge(s, 'soundout', 'Colleagues sound you out', 'A group of backbenchers say the leader is finished and want to know if you would put your hand up. "We think we have the numbers," one says.', [
        { id: 'interested', label: 'Say you are interested', hint: 'Opens a leadership spill (see Jobs)' },
        { id: 'loyal', label: 'Pledge loyalty to the leader', hint: 'Loyalty up' },
      ]),
  },
  {
    id: 'scandalRisk',
    scandal: true,
    weight: (s) => Math.max(0, (s.player.scandalRisk - 10) / 600) * scandalFreq(s),
    fire: (s, rng) => {
      // parliamentary scandals (expenses, entitlements, staff) only for sitting members
      const mpOnly = ['undeclared shares in a company you lobbied for', 'travel expenses claimed for a wedding', 'a staffer bullying complaint you ignored', 'a taxpayer-funded charter flight', 'family members on your electorate payroll', 'a second home claimed for allowances'];
      const anyone = ['a donor-funded overseas trip', 'an old social media post', 'a messy business dispute from your past', 'a campaign donation declared late', 'a party at a donor’s harbourside mansion', 'a parking-fine dispute that went to court'];
      const what = pickFresh(s, rng, 'playerScandal', isMP(s) ? [...mpOnly, ...anyone] : anyone);
      challenge(s, 'scandal', 'A scandal breaks', `${rng.pick(OUTLETS).name} has published a story about ${what}.`, [
        { id: 'repay', label: 'Apologise and repay / fix it immediately', hint: 'Costs money and popularity, ends the story' },
        { id: 'fight', label: 'Fight it in the media' },
        { id: 'stand', label: 'Stand aside from your role pending review', hint: 'Lose portfolio; integrity up' },
      ], { what });
    },
  },
];

const RESOLVERS: Record<string, (s: GameState, rng: Rng, choice: string, data: Record<string, unknown>) => string> = {
  nationEvent: (s, _rng, choice, data) => resolveNationEvent(s, choice, data),
  surplusPlan: (s, _rng, choice) => resolveSurplusPlan(s, choice),
  formTeam: (_s, _rng, choice) => (choice === 'pick' ? 'Opening the cabinet room.' : 'You keep the party office’s list.'),
  ...FLAVOUR_RESOLVERS,
  ...UNREST_RESOLVERS,
  ...DEFECTION_RESOLVERS,
  ...SUPPLY_RESOLVERS,
  ...GRASSROOTS_RESOLVERS,
  ...(LOCAL_RESOLVERS as Record<string, (s: GameState, rng: Rng, choice: string, data: Record<string, unknown>) => string>),
  factionAsk: (s, _rng, choice, data) => resolveRequest(s, String(data.faction), Number(data.req ?? -1), choice),
  mandate: () => 'Political capital +250.',
  budgetNight: () => 'Noted. The Budget goes to a vote at the end of the month.',
  primaryBallot: (_s, _r, choice) => (choice === 'vote' ? 'Your ballot paper is open: number every box.' : 'You let your pre-selection vote lapse.'),

  byRun: (s, rng, choice, data) => resolveByRun(s, rng, choice, String(data.seat)),
  usOpening: (s, rng, choice, data) => resolveOpening(s, rng, choice, data),
  usUpNext: (s, rng, choice) => resolveUpNext(s, rng, choice),
  usLeadRun: (s, rng, choice) => resolveLeadRun(s, rng, choice),
  usPrimEvent: (s, rng, choice, data) => resolveCampEvent(s, rng, choice, data),
  byPick: (s, rng, choice, data) => resolveByPick(s, rng, choice, String(data.seat)),
  coalitionOffer: (s, rng, choice, data) => resolveCoalitionOffer(s, rng, choice, String(data.party)),
  govCrisis: (s, rng, choice, data) => resolveCrisis(s, rng, choice, String(data.cause ?? 'the confidence of the House')),
  hotMic: (s, rng, c) => {
    const st = s.player.stats;
    if (c === 'apologise') {
      st.integrity += 3;
      st.popularity -= 1;
      return 'You apologised. The story died within a day.';
    }
    if (c === 'double') {
      if (rng.chance(0.4 + skill(s, 'charisma') * 0.04)) {
        st.popularity += 4;
        st.recognition += 6;
        return 'Turns out plenty of people agree. You have gone viral for the right reasons.';
      }
      st.popularity -= 4;
      st.recognition += 4;
      return 'It backfired. Councillors from every party lined up to condemn you.';
    }
    st.integrity -= 4;
    st.partyLoyalty -= 3;
    return 'Throwing your staff under the bus went down badly in the building.';
  },
  donorOffer: (s, rng, c, d) => {
    const donor = s.people[d.donorId as string];
    if (c === 'accept') {
      s.player.money += d.amount as number;
      s.player.scandalRisk += 8;
      s.player.stats.integrity -= 4;
      if (donor) donor.warmth += 20;
      return `You accepted ${money(d.amount as number)}. It will appear on the disclosure register.`;
    }
    if (c === 'meetingOnly') {
      if (donor) donor.warmth += 5;
      s.player.scandalRisk += 2;
      return 'You took the meeting and kept your distance from the money.';
    }
    s.player.stats.integrity += 2;
    if (donor) donor.warmth -= 10;
    return 'You declined. Your chief of staff looked relieved.';
  },
  flood: (s, rng, c, d) => {
    const st = s.player.stats;
    const seat = s.seats[d.seatId as string];
    if (c === 'visit') {
      s.player.energy = Math.max(0, s.player.energy - 20);
      st.localPopularity += 6;
      st.popularity += 2;
      seat.campaign[playerParty(s)] = (seat.campaign[playerParty(s)] ?? 0) + 0.4;
      return 'You spent two days filling sandbags. Locals noticed.';
    }
    if (c === 'statement') {
      st.localPopularity += 1;
      return 'Your statement was noted.';
    }
    st.localPopularity -= 6;
    news(s, { outlet: rng.pick(OUTLETS).name, headline: `${fullName(player(s))} missing in action as floods hit electorate`, tone: 'bad', about: [s.player.personId] });
    return 'Locals were furious you stayed away.';
  },
  journoLeak: (s, rng, c, d) => {
    const j = s.people[d.journoId as string];
    if (c === 'leak') {
      j.warmth += 15;
      s.player.skillXp.darkArts = (s.player.skillXp.darkArts ?? 0) + 2;
      if (rng.chance(0.25)) {
        s.player.stats.partyLoyalty -= 12;
        return 'The story ran, and the whip suspects you were the source.';
      }
      pressure(s, isCoalition(playerParty(s)) ? 'COAL' : playerParty(s) === 'ALP' ? 'ALP' : 'OTH', -0.1, 'Events and scandals');
      return 'The story ran. Nobody has pinned it on you.';
    }
    if (c === 'refuse') {
      s.player.stats.partyLoyalty += 5;
      j.warmth -= 5;
      return 'The whip appreciated the heads-up.';
    }
    j.warmth += 4;
    s.player.stats.recognition += 2;
    return 'You gave them a policy story instead. It ran on page 6.';
  },
  crypto: (s, rng, c) => {
    const st = s.player.stats;
    if (c === 'donate') {
      s.player.money -= Math.min(s.player.money, 100000);
      st.popularity -= 2;
      st.integrity += 2;
      return 'The donation took the heat out of the story.';
    }
    if (c === 'legal') {
      st.popularity -= 5;
      st.integrity -= 3;
      return '"Legal" was not the word voters wanted to hear.';
    }
    st.popularity -= rng.chance(0.5) ? 2 : 7;
    return 'Attacking the media rallied your base and alienated everyone else.';
  },
  dynasty: (s, rng, c) => {
    const st = s.player.stats;
    if (c === 'embrace') {
      st.localPopularity += 4;
      st.popularity -= 1;
      return 'Older locals loved it; younger voters rolled their eyes.';
    }
    if (c === 'distance') {
      st.popularity += 2;
      return 'The "own person" message landed well.';
    }
    return 'The story faded.';
  },
  lobbyAsk: (s, rng, c, d) => {
    const ask = d.ask as Parameters<typeof addCommitment>[1];
    const org = s.people[ask.from];
    if (c === 'decline') {
      if (org) org.warmth -= 6;
      return `You declined. ${ask.fromName} will look elsewhere.`;
    }
    if (c === 'counter') {
      if (!rng.chance(0.35 + skill(s, 'persuasion') * 0.05)) {
        if (org) org.warmth -= 10;
        return `${ask.fromName} did not appreciate the haggling and withdrew the offer.`;
      }
      ask.reward = { money: Math.round((ask.reward.money ?? 0) * 1.5), volunteers: Math.round((ask.reward.volunteers ?? 0) * 1.5) };
    }
    addCommitment(s, ask);
    if (org) org.warmth += 10;
    return `Commitment made to ${ask.fromName}: ${ask.text.charAt(0).toLowerCase()}${ask.text.slice(1)} by ${fmtDate(ask.due)}. They sent ${money(Math.round((ask.reward.money ?? 0) / 2))} now. Track it in the MP tab.`;
  },
  endorsement: (s, rng, c, d) => {
    const org = s.people[d.orgId as string];
    if (c === 'commit') {
      addVolunteers(s, 25);
      s.player.money += 15000;
      const name = org?.org ?? org?.office ?? 'the group';
      s.player.promises.push(`${ISSUES.find((i) => i.id === d.issue)?.name ?? 'Policy'} pledge to ${name}`);
      if (org) org.warmth += 15;
      return `${name} endorsed you and sent volunteers and $15k.`;
    }
    if (org) org.warmth -= 8;
    return 'You declined the endorsement.';
  },
  branchStack: (s, rng, c) => {
    const st = s.player.stats;
    if (c === 'cooperate') {
      st.partyLoyalty += 6;
      s.player.pc = Math.max(0, s.player.pc - 3);
      return 'The review found "irregularities" but no wrongdoing by you.';
    }
    if (c === 'deny') {
      if (rng.chance(0.4)) {
        st.integrity -= 6;
        st.partyLoyalty -= 6;
        return 'Membership forms in your handwriting surfaced. Awkward.';
      }
      return 'The allegations went nowhere.';
    }
    st.partyLoyalty -= 4;
    s.player.skillXp.darkArts = (s.player.skillXp.darkArts ?? 0) + 2;
    return 'The factional war is now out in the open.';
  },
  soundout: (s, rng, c) => {
    if (c === 'interested') {
      s.flags.spillInvited = true;
      s.player.pc += 3;
      return 'Word is out that you are interested. A spill is now on the table (see Jobs).';
    }
    s.player.stats.partyLoyalty += 8;
    return 'You pledged loyalty. The leader will remember it.';
  },
  scandal: (s, rng, c, d) => {
    const st = s.player.stats;
    const me = player(s);
    me.controversies.push(`Controversy over ${d.what} (${s.date.slice(0, 7)})`);
    s.player.scandalRisk = Math.max(0, s.player.scandalRisk - 12);
    if (c === 'repay') {
      s.player.money -= Math.min(s.player.money, 15000);
      st.popularity -= 3;
      st.integrity += 1;
      return 'You owned it. The story ran for two days.';
    }
    if (c === 'fight') {
      if (rng.chance(0.35 + skill(s, 'media') * 0.04)) {
        st.popularity -= 1;
        return 'You won the news cycle. Just.';
      }
      st.popularity -= 7;
      st.integrity -= 6;
      return 'Fighting it kept it on the front page for a week.';
    }
    me.portfolio = undefined;
    if (me.office && !['Prime Minister', 'Leader of the Opposition'].includes(me.office)) me.office = undefined;
    for (const l of [s.government.ministry, s.government.shadow]) {
      const slot = l.find((m) => m.personId === me.id);
      if (slot) slot.personId = '';
    }
    st.integrity += 4;
    st.popularity -= 2;
    return 'You stood aside from the front bench pending a review.';
  },
};

export function resolveChallenge(s: GameState, messageId: string, choice: string) {
  const m = s.inbox.find((x) => x.id === messageId);
  if (!m || m.resolved) return '';
  const fn = RESOLVERS[m.eventId ?? ''] ?? LEADERSHIP_RESOLVERS[m.eventId ?? ''];
  const rng = new Rng(s.rng);
  const text = fn ? fn(s, rng, choice, m.data ?? {}) : '';
  s.rng = rng.s;
  m.resolved = choice;
  m.read = true;
  m.body += `\n\n→ ${text}`;
  keepInBounds(s);
  const seatId = player(s).seatId;
  if (seatId) s.seats[seatId].playerPop = playerPersonalVote(s);
  return text;
}


// ------------------------------------------------------------------ world events
const WORLD_EVENTS: EventDef[] = [
  {
    id: 'aiScandal',
    weight: (s) => 0.06 * scandalFreq(s),
    fire: (s, rng) => {
      // only sitting members have parliamentary scandals
      const mps = Object.values(s.people).filter((p) => p.kind === 'politician' && !p.isPlayer && p.alive && !p.retired && p.party && isMP(s, p));
      if (!mps.length) return;
      const p = rng.pick(mps);
      const what = pickFresh(s, rng, 'aiScandal', [
        'an expenses claim for a family holiday',
        'undeclared shares',
        'comments at a private dinner',
        'a donor-funded trip to Bali',
        'a bullying complaint from former staff',
        'a $3,000 bottle of wine bought with taxpayer money',
        'a charter flight to a football final',
        'a relative hired on the electorate payroll',
        'a grant steered to a marginal seat',
        'a property deal with a developer',
        'a drink-driving charge',
        'leaked texts mocking a colleague',
        'a conflict of interest on a committee',
        'a lobbyist-funded ski trip',
        'misleading Parliament over a contract',
        'a second-residence allowance claim',
      ], 8);
      p.controversies.push(`Scandal over ${what} (${s.date.slice(0, 7)})`);
      p.quality = Math.max(1, p.quality - 1);
      const outlet = rng.pick(OUTLETS).name;
      news(s, { outlet, headline: `${fullName(p)} under fire over ${what}`, tone: 'bad', about: [p.id] });
      log(s, { kind: 'scandal', text: `${fullName(p)} (${partyName(s, p.party)}) embroiled in a scandal over ${what}`, people: [p.id] });
      const b = p.party === 'ALP' ? 'ALP' : isCoalition(p.party) ? 'COAL' : p.party === 'GRN' ? 'GRN' : 'OTH';
      pressure(s, b, p.office ? -0.35 : -0.12, 'Events and scandals');
      if (p.id === s.government.pmId) approvalHit(s, 'pm', -(4));
      if (p.id === s.government.oppLeaderId) approvalHit(s, 'opp', -(4));
      // stood down, whip removed or resignation
      scandalFallout(s, rng, p, what);
    },
  },
  {
    id: 'economy',
    weight: () => 0.15,
    fire: (s, rng) => {
      const e = s.national.economy;
      const good = rng.chance(0.5);
      if (good) {
        e.unemployment = Math.max(3, e.unemployment - 0.1);
        e.inflation = Math.max(1, e.inflation - 0.2);
        news(s, { outlet: 'The National Ledger', headline: rng.pick(['Inflation eases faster than expected', 'Jobless rate falls as hiring picks up', 'Wages growth outpaces prices']), tone: 'good' });
        pressure(s, govPoll(s), 0.18, 'Events and scandals');
      } else {
        e.unemployment += 0.1;
        e.inflation += 0.2;
        news(s, { outlet: 'The National Ledger', headline: rng.pick(['Inflation surprise piles pressure on households', 'Jobless rate ticks up', 'Rents hit another record high']), tone: 'bad' });
        s.national.salience.economy = clamp(s.national.salience.economy + 0.4, 0, 10);
        pressure(s, govPoll(s), -0.22, 'Events and scandals');
      }
    },
  },
  {
    id: 'rates',
    weight: (s) => {
      const d = new Date(s.date);
      return d.getUTCDate() <= 7 ? 0.5 : 0;
    },
    fire: (s, rng) => {
      const e = s.national.economy;
      const dir = e.inflation > 3 ? 1 : e.inflation < 2.6 ? -1 : 0;
      if (dir === 0 || rng.chance(0.55)) {
        news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Reserve Bank leaves cash rate on hold at ${e.cashRate.toFixed(2)}%`, tone: 'neutral' });
        return;
      }
      e.cashRate = Math.max(0.1, e.cashRate + dir * 0.25);
      news(s, { outlet: 'The National Ledger', headline: dir > 0 ? `Reserve Bank lifts rates to ${e.cashRate.toFixed(2)}%` : `Relief for borrowers as rates cut to ${e.cashRate.toFixed(2)}%`, tone: dir > 0 ? 'bad' : 'good' });
      pressure(s, govPoll(s), dir > 0 ? -0.3 : 0.3, 'Events and scandals');
    },
  },
  {
    id: 'disaster',
    weight: () => 0.04,
    fire: (s, rng) => {
      const seat = rng.pick(SEATS.filter((x) => x.cls !== 'inner'));
      const kind = rng.pick(['Bushfires', 'Floods', 'A cyclone']);
      news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${kind} devastate communities across ${seat.region}`, tone: 'bad', about: [seat.id] });
      log(s, { kind: 'world', text: `${kind} struck ${seat.region}`, seats: [seat.id] });
      s.national.salience.climate = clamp(s.national.salience.climate + 0.8, 0, 10);
      s.national.salience.transport = clamp(s.national.salience.transport + 0.5, 0, 10);
      // a good government response helps, a bad one hurts
      const pmQ = s.people[s.government.pmId]?.quality ?? 5;
      approvalHit(s, 'pm', (rng.normal((pmQ - 5) * 0.8, 2)));
    },
  },
  {
    id: 'foreign',
    weight: () => 0.03,
    fire: (s, rng) => {
      news(s, { outlet: 'The National Ledger', headline: rng.pick(['Tensions rise in the South China Sea', 'Trade dispute hits Australian exports', 'Pacific security pact signed', 'Allies announce new submarine timeline']), tone: 'neutral' });
      s.national.salience.defence = clamp(s.national.salience.defence + 0.9, 0, 10);
    },
  },
  {
    id: 'housingData',
    weight: () => 0.06,
    fire: (s, rng) => {
      const up = rng.chance(0.65);
      news(s, { outlet: 'The Harbour Herald', headline: up ? rng.pick(['House prices hit new record', 'Rental vacancy rate falls to record low', 'First-home buyers priced out, report finds']) : 'Home approvals jump, easing supply fears', tone: up ? 'bad' : 'good' });
      s.national.salience.housing = clamp(s.national.salience.housing + (up ? 0.5 : -0.3), 0, 10);
      if (up) pressure(s, 'GRN', 0.12, 'Events and scandals');
    },
  },
  {
    id: 'defection',
    weight: (s) => (s.phase === 'term' ? 0.014 : 0),
    fire: (s, rng) => defectionEvent(s, rng),
  },
  {
    id: 'retirement',
    weight: (s) => (s.phase === 'term' ? 0.06 : 0),
    fire: (s, rng) => {
      const mps = Object.values(s.people).filter((p) => p.kind === 'politician' && !p.isPlayer && p.seatId && s.seats[p.seatId]?.memberId === p.id && !p.retiringAtElection && ageOf(p, s.date) > 58 && (!Object.values(s.leaders).includes(p.id) || (ageOf(p, s.date) > 62 && (new Date(s.electionDate).getTime() - new Date(s.date).getTime()) / 864e5 < 520)));
      const p = rng.pick(mps);
      if (!p) return;
      p.retiringAtElection = true;
      s.seats[p.seatId!].retiring = true;
      news(s, { outlet: rng.pick(OUTLETS).name, headline: `${fullName(p)} to retire at next election`, tone: 'neutral', about: [p.id] });
      log(s, { kind: 'career', text: `${fullName(p)} announced their retirement from ${SEAT_BY_ID[p.seatId!].name} at the next election`, people: [p.id] });
      // new candidate for the holder party
      const party = s.seats[p.seatId!].holder;
      if (party !== 'IND') {
          const c = generatePerson(s, rng, { party, kind: 'candidate', state: SEAT_BY_ID[p.seatId!].state, year: new Date(s.date).getFullYear(), minAge: 28, maxAge: 55 });
        c.seatId = p.seatId;
        s.seats[p.seatId!].candidates[party] = c.id;
        addHistory(c, s.date, `Preselected as ${partyName(s, party)} candidate for ${SEAT_BY_ID[p.seatId!].name}`);
      } else {
        delete s.seats[p.seatId!].candidates.IND;
      }
    },
  },
];


export function runEvents(s: GameState, rng: Rng) {
  // at most one player challenge per week, plus world events
  // player scandals: roughly once a year at most
  const sinceScandal = s.flags.lastPlayerScandal ? (new Date(s.date).getTime() - new Date(String(s.flags.lastPlayerScandal)).getTime()) / (7 * 864e5) : 999;
  const mute = s.player.muteRequests ?? {};
  const muted = (id: string) => (id === 'donorOffer' && mute.donations) || (id === 'endorsement' && mute.commitments);
  // the small moments of life (the sausage sizzle, the sandwich, the fun run...) come round at most once a year each
  const lastFired = (id: string) => (s.flags[`ev_${id}`] ? (new Date(s.date).getTime() - new Date(String(s.flags[`ev_${id}`])).getTime()) / (7 * 864e5) : 999);
  const flavourIds = new Set(FLAVOUR_EVENTS.map((e) => e.id));
  const eligible = [...PLAYER_EVENTS, ...FLAVOUR_EVENTS].filter((e) => !muted(e.id) && !(flavourIds.has(e.id) && lastFired(e.id) < 52)).map((e) => ({ e, w: e.scandal ? (sinceScandal < 40 ? 0 : e.weight(s) * 0.6 + 0.004) : e.weight(s) })).filter((x) => x.w > 0);
  const pendingChallenges = s.inbox.filter((m) => m.kind === 'challenge' && !m.resolved).length;
  if (pendingChallenges < 2 && !s.flags.playerAway) {
    for (const { e, w } of rng.shuffle(eligible)) {
      if (rng.chance(w)) {
        e.fire(s, rng);
        if (e.scandal) s.flags.lastPlayerScandal = s.date;
        if (flavourIds.has(e.id)) s.flags[`ev_${e.id}`] = s.date;
        break;
      }
    }
  }
  for (const e of WORLD_EVENTS) {
    const w = e.weight(s) * freq(s);
    if (w > 0 && rng.chance(Math.min(0.9, w))) e.fire(s, rng);
  }
}

export function chiefWelcome(s: GameState) {
  const c = chief(s);
  const me = player(s);
  const seat = me.seatId ? SEAT_BY_ID[me.seatId] : undefined;
  msg(s, {
    from: c.id,
    title: 'Welcome to the office',
    body: `G'day ${me.first}. I'm ${fullName(c)}, your Chief of Staff. This is your inbox: messages, decisions and challenges land here. Each week you have a budget of hours and energy to spend on actions (right-hand panel). When you're done, skip ahead with the arrows at the top right: › one week, ›› a month, ››› three months. Anything you set to repeat, your staff will do every week you skip. Click any name, seat or party to open its Pollypedia page. The Concepts guide (? button) explains how everything works.`,
    kind: 'info',
  });
  const role = s.player.role;
  const tips: Record<string, string> = {
    member: `You are not yet a candidate. Open Jobs and seek preselection for a seat before the election on ${s.electionDate}.`,
    candidate: `You are the candidate for ${seat?.name}. Build your local vote with door knocking and community events, raise money, and keep an eye on seat polls.`,
    backbencher: `You hold ${seat?.name}. Keep the locals happy, build relationships in the party room, and look for a promotion in Jobs.`,
    frontbencher: `You hold ${seat?.name} and a portfolio. Policy announcements now move national numbers, but so do your mistakes.`,
    leader: `You lead the party. Your rallies, interviews and policies move national polling. The election is due on ${s.electionDate}. Don't let the party room get twitchy.`,
  };
  msg(s, { from: c.id, title: 'Your first week', body: tips[role] ?? tips.candidate, kind: 'action', popup: true });
}
