// Supply crises. When a government loses its Budget the money to run the country starts to run out.
//
// Lost in the lower house, it is a loss of confidence: the Prime Minister (or Premier) must test the
// House, resign, or visit Government House and ask for an election, and the Governor-General may
// refuse a dissolution if someone else can command the House.
//
// Blocked in the upper house, it is a standoff, as in 1975: each week the government, the
// opposition, the crossbench, Treasury and the public have their say, the blame shifts, and the
// blockers' resolve wears down. If supply has still not passed when the money runs out, the
// Governor-General dismisses the government, commissions the Leader of the Opposition as caretaker
// on condition of an immediate election, and dissolves Parliament.
import { blocPolitics } from './mmp';
import { usShutdown } from './usa';
import { JUR } from './jur';
import { addDays, fmtDate } from './setup';
import { fullName, newId } from './people';
import { approvalHit, clamp, inGovernment, isLeader, isMP, isPM, log, msg, news, partyName, player, pressure, skill } from './helpers';
import { dissolveParliament, govCrisis, pmResigns, noConfidenceVote } from './crisis';
import { formGovernment } from './election';
import { enactBudgetBill } from './legislation';
import type { Bill, GameState, SupplyCrisis, SupplyEvent } from './types';
import type { Rng } from './rng';

const DAY = 864e5;
const govBloc = (s: GameState) => (s.government.bloc === 'labor' ? 'ALP' : 'COAL');
const oppBloc = (s: GameState) => (s.government.bloc === 'labor' ? 'COAL' : 'ALP');
const oppParty = (s: GameState) => (s.government.bloc === 'labor' ? 'LIB' : 'ALP');
const gg = () => JUR.governor ?? 'Governor-General';
const leaderTitle = () => JUR.leader ?? 'Prime Minister';
const weeksLeft = (c: SupplyCrisis, date: string) => Math.max(0, Math.ceil((new Date(c.deadline).getTime() - new Date(date).getTime()) / (7 * DAY)));
const weeksIn = (c: SupplyCrisis, date: string) => Math.floor((new Date(date).getTime() - new Date(c.start).getTime()) / (7 * DAY));

function note(s: GameState, c: SupplyCrisis, kind: SupplyEvent['kind'], who: string, text: string, tone: SupplyEvent['tone'] = 'neutral') {
  c.events.unshift({ date: s.date, kind, who, text, tone });
  if (c.events.length > 40) c.events.length = 40;
}

/** The player's place in the crisis. */
export function supplyRole(s: GameState): 'pm' | 'opp' | 'gov' | 'oppMp' | 'other' {
  const me = player(s);
  if (isPM(s)) return 'pm';
  if (isLeader(s) && me.id === s.government.oppLeaderId) return 'opp';
  if (!isMP(s) && !me.senate) return 'other';
  if (inGovernment(s, me.party)) return 'gov';
  if (me.party === oppParty(s) || (oppParty(s) === 'LIB' && ['LNP', 'NAT', 'CLP'].includes(me.party))) return 'oppMp';
  return 'other';
}

/** The Budget has been defeated: open the crisis. */
export function startSupplyCrisis(s: GameState, b: Bill, where: string) {
  // the United States: no appropriations, no government: a shutdown until Congress passes a stopgap
  if (JUR.presidential) {
    usShutdown(s, b.title, where);
    return;
  }
  if (s.supplyCrisis && s.supplyCrisis.stage !== 'over') return;
  const lower = where === 'House' || !!JUR.unicameral;
  const pm = s.people[s.government.pmId];
  const opp = s.people[s.government.oppLeaderId];
  const c: SupplyCrisis = {
    id: newId(s, 'sc'),
    billId: b.id,
    title: b.title,
    chamber: lower ? 'lower' : 'upper',
    where: lower ? JUR.house ?? 'House of Representatives' : JUR.upper ?? 'Senate',
    start: s.date,
    deadline: addDays(s.date, lower ? 14 : 42),
    stage: lower ? 'confidence' : 'standoff',
    resolve: 62,
    blame: clamp((s.national.pmApproval - 45) * 1.2, -40, 40),
    events: [],
    open: true,
  };
  s.supplyCrisis = c;
  const govVotes = b.house && lower ? `${b.house.ayes}–${b.house.noes}` : b.senate ? `${b.senate.ayes}–${b.senate.noes}` : '';
  note(s, c, 'parliament', c.where, `The ${b.title} is defeated${govVotes ? `, ${govVotes}` : ''}. Without it the government cannot draw money from the Consolidated Revenue Fund once current appropriations run out.`, 'bad');
  if (opp) note(s, c, 'opp', fullName(opp), lower ? `“This government has lost the confidence of the House. The ${leaderTitle()} should go to Government House today.”` : `“We will not pass this Budget. If the ${leaderTitle()} cannot govern, let the people decide.”`, 'bad');
  if (pm) note(s, c, 'gov', fullName(pm), lower ? '“The government will consider its position overnight. Nobody should panic.”' : `“The ${JUR.upper ?? 'Senate'} has never before been used to bring down a government that holds the confidence of the ${JUR.house ?? 'House'}. We will not be bullied.”`);
  note(s, c, 'gg', `Office of the ${gg()}`, `The ${gg()} is being kept informed and is awaiting the advice of the ${leaderTitle()}.`);
  note(s, c, 'treasury', 'Treasury', `Current appropriations run out in about ${lower ? 'two' : 'six'} weeks. After that, public servants, pensions and contractors cannot be paid.`, 'bad');
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: lower ? `Government loses its Budget in the ${c.where}: the ${leaderTitle()}'s survival in doubt` : `${c.where} blocks supply: constitutional crisis as the money runs out in six weeks`, tone: 'bad' });
  log(s, { kind: 'election', text: `The ${b.title} was defeated in the ${c.where}; supply is blocked` });
  pressure(s, govBloc(s), -0.25, 'Supply crisis');
}

/** Weekly: everyone acts, blame shifts, resolve wears down, and the deadline comes. */
export function supplyWeekly(s: GameState, rng: Rng) {
  if (JUR.presidential) return;
  const c = s.supplyCrisis;
  if (!c || c.stage === 'over') return;
  if (s.phase !== 'term') {
    c.stage = 'over';
    c.outcome = c.outcome ?? 'Parliament was dissolved for the election.';
    return;
  }
  // a fresh start each week: the screen reopens with the news
  if (s.date === c.start) return;
  c.open = true;
  const role = supplyRole(s);
  const pm = s.people[s.government.pmId];
  const opp = s.people[s.government.oppLeaderId];
  if (c.stage === 'confidence') {
    if (role === 'pm') {
      // the player has a fortnight to give advice; then the Governor-General asks for it
      if (s.date >= c.deadline) {
        note(s, c, 'gg', gg(), `The ${gg()} summoned you to Government House and asked for your advice. With no confidence motion won and no Budget passed, you advised an election.`, 'bad');
        end(s, c, 'The Governor-General dissolved Parliament on your advice after the government lost its Budget.');
        dissolveParliament(s, `its Budget in the ${c.where}`);
      } else note(s, c, 'gg', gg(), `Government House is waiting for the ${leaderTitle()}'s advice. The press pack is camped outside.`);
      return;
    }
    // an AI government: the existing convention plays out
    note(s, c, 'gov', pm ? fullName(pm) : leaderTitle(), 'Drove to Government House to see the ' + gg() + '.');
    end(s, c, 'The government lost its Budget in the lower house and the ' + leaderTitle() + ' went to Government House.');
    govCrisis(s, rng, `its Budget in the ${c.where}`);
    return;
  }
  // ---- the standoff in the upper house
  const wk = weeksIn(c, s.date);
  const left = weeksLeft(c, s.date);
  // the public: blame drifts with how each side is seen, and with the length of the crisis
  const drift = (s.national.pmApproval - s.national.oppApproval) * 0.15 + rng.normal(0, 4) + (wk > 2 ? 2 : 0);
  c.blame = clamp(c.blame + drift, -100, 100);
  const hurt = Math.min(0.2, 0.06 + Math.abs(c.blame) / 600);
  if (c.blame >= 0) {
    pressure(s, oppBloc(s), -hurt / 0.9, 'Supply crisis');
    pressure(s, govBloc(s), (hurt * 0.5) / 0.9, 'Supply crisis');
    approvalHit(s, 'opp', -1.2);
  } else {
    pressure(s, govBloc(s), -hurt / 0.9, 'Supply crisis');
    pressure(s, oppBloc(s), (hurt * 0.4) / 0.9, 'Supply crisis');
    approvalHit(s, 'pm', -1.2);
  }
  // the blockers' resolve wears down as the money runs out, faster when they carry the blame
  c.resolve = clamp(c.resolve - (3 + Math.max(0, c.blame) / 10 + wk * 0.8) + rng.range(-2, 3), 0, 100);
  // the week's activity
  const pollLine = `${c.blame >= 0 ? `${Math.round(50 + c.blame / 4)}% blame the opposition` : `${Math.round(50 - c.blame / 4)}% blame the government`} for the crisis`;
  note(s, c, 'public', 'Newspoll', `${pollLine}. ${Math.round(55 + Math.abs(c.blame) / 5)}% want the Budget passed.`, c.blame >= 0 ? 'good' : 'bad');
  note(s, c, 'treasury', 'Treasury', left > 1 ? `${left} weeks of money left. Departments have been told to defer non-essential spending.` : left === 1 ? 'One week of money left. Banks have been sounded out about lending to pay public servants.' : 'The money has run out.', 'bad');
  const crossbench = rng.pick(['Crossbench senators', 'The Greens', 'Independent senators', 'The minor parties']);
  if (rng.chance(0.6)) note(s, c, 'cross', crossbench, rng.pick([`Offer to pass supply in return for a ${rng.pick(['royal commission', 'jobs package for the regions', 'climate trigger', 'dental scheme', 'housing fund'])}.`, 'Call on both leaders to meet and end the standoff.', 'Say they will not be the ones to bring down the government.']));
  if (left <= 2) note(s, c, 'gg', `Office of the ${gg()}`, left <= 1 ? `The ${gg()} has sought legal advice on the reserve powers.` : `The ${gg()} has met the ${leaderTitle()} and the Leader of the Opposition separately.`, 'neutral');
  if (s.date >= c.deadline) {
    if (role !== 'opp' && c.resolve < 22) return oppBacksDown(s, rng, c);
    return dismissal(s, rng, c);
  }
  // the opposition, unless the player leads it
  if (role !== 'opp') {
    if (c.resolve < 25 || (c.blame > 40 && rng.chance(0.35))) return oppBacksDown(s, rng, c);
    if (opp) note(s, c, 'opp', fullName(opp), rng.pick(['“The answer is simple: call an election.”', '“Every day this goes on is a day the government chooses chaos over the voters.”', '“We will pass supply the day the ' + leaderTitle() + ' names an election date.”']), 'bad');
  }
  // the government, unless the player leads it
  if (role !== 'pm') {
    const gov = govBloc(s) === 'ALP' ? s.national.primary.ALP : s.national.primary.COAL;
    const op = govBloc(s) === 'ALP' ? s.national.primary.COAL : s.national.primary.ALP;
    if (rng.chance(0.22 + (c.blame < -20 ? 0.1 : 0))) return dealDone(s, rng, c, 'struck a deal with the crossbench');
    if (gov > op + 1 && rng.chance(0.18)) {
      note(s, c, 'gov', pm ? fullName(pm) : leaderTitle(), 'Has asked the ' + gg() + ' for an election to break the deadlock.', 'neutral');
      end(s, c, 'The ' + leaderTitle() + ' called an election to break the deadlock.');
      dissolveParliament(s, `supply in the ${c.where}`);
      return;
    }
    if (pm) note(s, c, 'gov', fullName(pm), rng.pick(['“We hold the confidence of the House. The opposition should do its job and pass the Budget.”', '“Pensions and pay packets are being held hostage.”', '“I will not be the first ' + leaderTitle() + ' to cut and run.”']));
  }
}

function end(s: GameState, c: SupplyCrisis, outcome: string) {
  c.stage = 'over';
  c.outcome = outcome;
  c.open = true;
}

function dealDone(s: GameState, rng: Rng, c: SupplyCrisis, how: string) {
  const b = s.bills.find((x) => x.id === c.billId);
  note(s, c, 'gov', 'The government', `Has ${how}. The Budget passes the ${c.where} with amendments.`, 'good');
  if (b) enactBudgetBill(s, rng, b, `Passed the ${c.where} after the government ${how}`);
  end(s, c, `Supply passed after the government ${how}.`);
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Supply crisis over: Budget passes after government ${how}`, tone: 'neutral' });
  pressure(s, govBloc(s), 0.1, 'Supply crisis');
}

function oppBacksDown(s: GameState, rng: Rng, c: SupplyCrisis) {
  const opp = s.people[s.government.oppLeaderId];
  const b = s.bills.find((x) => x.id === c.billId);
  note(s, c, 'opp', opp ? fullName(opp) : 'The opposition', '“In the national interest, we will allow the Budget to pass.”', 'good');
  if (b) enactBudgetBill(s, rng, b, `Passed the ${c.where} after the opposition backed down`);
  end(s, c, 'The opposition backed down and let the Budget through.');
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Opposition backs down: Budget passes, supply crisis over`, tone: 'neutral' });
  approvalHit(s, 'opp', -3);
  pressure(s, govBloc(s), 0.15, 'Supply crisis');
}

/** The money has run out: the Governor-General dismisses the government. */
function dismissal(s: GameState, rng: Rng, c: SupplyCrisis) {
  const pm = s.people[s.government.pmId];
  const opp = s.people[s.government.oppLeaderId];
  const wasMe = !!pm?.isPlayer;
  note(s, c, 'gg', gg(), `Withdrew the commission of ${pm ? fullName(pm) : `the ${leaderTitle()}`} and commissioned ${opp ? fullName(opp) : 'the Leader of the Opposition'} as caretaker ${leaderTitle()}, on condition of an immediate election.`, 'bad');
  log(s, { kind: 'election', text: `The ${gg()} dismissed the government of ${pm ? fullName(pm) : `the ${leaderTitle()}`} after supply was blocked in the ${c.where}` });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${gg()} dismisses the government: ${opp ? fullName(opp) : 'Opposition Leader'} sworn in as caretaker ${leaderTitle()}`, tone: 'bad', about: [pm?.id, opp?.id].filter(Boolean) as string[] });
  end(s, c, `The ${gg()} dismissed the government and called an election. ${opp ? fullName(opp) : 'The Leader of the Opposition'} leads a caretaker government until polling day.`);
  // the caretaker government, then the dissolution
  const bloc = s.government.bloc === 'labor' ? 'coalition' : 'labor';
  if (!blocPolitics()) formGovernment(s, rng, bloc, 'minority', []);
  dissolveParliament(s, `supply in the ${c.where} (the ${gg()} dismissed the government)`);
  // the dismissed side is fired up; voters split
  pressure(s, s.government.bloc === 'labor' ? 'COAL' : 'ALP', 0.3, 'Supply crisis');
  if (wasMe) msg(s, { from: s.chiefOfStaffId, title: `The ${gg()} has dismissed you`, body: `Supply ran out with the Budget still blocked in the ${c.where}. The ${gg()} withdrew your commission and swore in ${opp ? fullName(opp) : 'the Leader of the Opposition'} as caretaker ${leaderTitle()} on condition of an immediate election. You are now Leader of the Opposition, and you have a campaign to fight. "Maintain your rage."`, kind: 'info', popup: true, data: { breaking: true } });
}

// ---------------------------------------------------------------- the player's moves
export interface SupplyMove {
  id: string;
  label: string;
  desc: string;
  pc?: number;
  energy?: number;
  chance?: number;
}

export function supplyMoves(s: GameState): SupplyMove[] {
  const c = s.supplyCrisis;
  if (!c || c.stage === 'over' || c.acted === s.date) return [];
  const role = supplyRole(s);
  const per = skill(s, 'persuasion');
  if (c.stage === 'confidence') {
    if (role !== 'pm') return [{ id: 'speak', label: 'Make Your Case In The Media', desc: 'Back your side in the press gallery.', energy: 6 }];
    const minority = isMinority(s);
    return [
      { id: 'confidence', label: 'Move A Motion Of Confidence', desc: minority ? 'Ask the House, crossbench and all, to back the government. Win it and you can bring back a revised Budget.' : 'Your own side has the numbers if they hold. Win it and you can bring back a revised Budget.', pc: 6, chance: Math.round(confidenceChance(s) * 100) },
      { id: 'election', label: `Advise The ${gg()} To Dissolve Parliament`, desc: 'A snap election in about five weeks.' },
      { id: 'resign', label: `Resign As ${leaderTitle()}`, desc: 'The party room chooses a new leader, who is commissioned and must win the confidence of the House.' },
    ];
  }
  if (role === 'pm')
    return [
      { id: 'negotiate', label: 'Negotiate With The Crossbench', desc: 'Trade concessions for their votes. Success ends the crisis.', pc: 10, chance: Math.round(clamp(0.3 + per * 0.04 + (c.blame > 0 ? 0.1 : 0), 0.1, 0.8) * 100) },
      { id: 'revise', label: 'Bring Back A Revised Budget', desc: 'Drop the most contested measures. The opposition claims a win.', pc: 5, chance: Math.round(clamp(0.45 + (100 - c.resolve) / 200, 0.2, 0.9) * 100) },
      { id: 'campaign', label: 'Take It To The People', desc: 'Rallies, interviews and ads: shift the blame to the blockers.', energy: 15 },
      { id: 'election', label: `Advise The ${gg()} To Dissolve Parliament`, desc: JUR.id === 'federal' ? 'A double dissolution election: every seat in both houses.' : 'Go to the people now.' },
      { id: 'resign', label: `Resign As ${leaderTitle()}`, desc: 'Let a new leader try to end the standoff.' },
    ];
  if (role === 'opp')
    return [
      { id: 'hold', label: 'Hold The Line', desc: "Keep blocking. Your side's resolve firms, but more of the blame lands on you.", energy: 6 },
      { id: 'demand', label: 'Offer Supply For An Election', desc: `Pass the Budget if the ${leaderTitle()} names an election date. They may refuse.`, pc: 4, chance: Math.round(electionDealChance(s) * 100) },
      { id: 'backDown', label: 'Back Down And Pass Supply', desc: 'Ends the crisis. Your critics will call it a cave-in; your colleagues may agree.' },
    ];
  return [
    { id: 'speak', label: 'Back Your Side In The Media', desc: 'Interviews and doorstops: shift the blame to the other side.', energy: 6 },
    { id: 'broker', label: 'Broker A Compromise Behind The Scenes', desc: 'Quiet talks across the aisle. Wears down the standoff.', pc: 3 },
  ];
}

function isMinority(s: GameState) {
  const g = s.government.bloc === 'labor' ? ['ALP'] : ['LIB', 'LNP', 'NAT', 'CLP'];
  const all = [...g, ...(s.government.partners ?? [])];
  const seats = Object.values(s.seats).filter((x) => !x.vacant && all.includes(x.holder)).length;
  return seats * 2 <= Object.values(s.seats).filter((x) => !x.vacant).length;
}
function confidenceChance(s: GameState) {
  return clamp((isMinority(s) ? 0.35 : 0.75) + (s.national.pmApproval - 45) / 100 + skill(s, 'persuasion') * 0.02, 0.1, 0.92);
}
function electionDealChance(s: GameState) {
  const gov = govBloc(s) === 'ALP' ? s.national.primary.ALP : s.national.primary.COAL;
  const op = govBloc(s) === 'ALP' ? s.national.primary.COAL : s.national.primary.ALP;
  return clamp(0.35 + (gov - op) * 0.05, 0.1, 0.8);
}

export function supplyAction(s: GameState, rng: Rng, id: string): string {
  const c = s.supplyCrisis;
  if (!c || c.stage === 'over') return 'The crisis is over.';
  const mv = supplyMoves(s).find((m) => m.id === id);
  if (!mv) return 'You have already acted this week.';
  if (mv.pc && s.player.pc < mv.pc) return `You need ${mv.pc} political capital.`;
  if (mv.energy && s.player.energy < mv.energy) return 'You are too exhausted.';
  if (mv.pc) s.player.pc -= mv.pc;
  if (mv.energy) s.player.energy -= mv.energy;
  c.acted = s.date;
  const me = player(s);
  const b = s.bills.find((x) => x.id === c.billId);
  const media = skill(s, 'media');
  switch (id) {
    case 'confidence': {
      const v = noConfidenceVote(s, rng);
      const won = rng.chance(confidenceChance(s)) || !v.carried;
      if (won) {
        note(s, c, 'you', fullName(me), `Won a motion of confidence in the House, ${Math.max(v.noes, v.ayes)}–${Math.min(v.noes, v.ayes)}. A revised Budget passes the following week.`, 'good');
        if (b) enactBudgetBill(s, rng, b, 'Passed in revised form after the government won a confidence vote');
        approvalHit(s, 'pm', 2);
        end(s, c, 'You won a confidence vote and passed a revised Budget. The government survives.');
        return 'The House backs your government. A revised Budget passes, and the crisis is over.';
      }
      note(s, c, 'you', fullName(me), `Lost a motion of confidence in the House, ${v.ayes}–${v.noes}.`, 'bad');
      return gotoGG(s, rng, c, true);
    }
    case 'election':
      if (c.stage === 'confidence') return gotoGG(s, rng, c, false);
      note(s, c, 'you', fullName(me), `Advised the ${gg()} to dissolve Parliament.`, 'neutral');
      end(s, c, 'You called an election to break the deadlock.');
      dissolveParliament(s, `supply in the ${c.where}`);
      return `The ${gg()} accepted your advice. The election is on ${fmtDate(s.electionDate)}.`;
    case 'resign':
      note(s, c, 'you', fullName(me), `Resigned as ${leaderTitle()}.`, 'bad');
      end(s, c, `You resigned as ${leaderTitle()}. The party room is choosing your successor.`);
      pmResigns(s, rng, `its Budget in the ${c.where}`);
      return `You have resigned. The party room will choose a new leader to face the crisis.`;
    case 'negotiate': {
      const ch = (mv.chance ?? 30) / 100;
      if (rng.chance(ch)) {
        approvalHit(s, 'pm', -1);
        dealDone(s, rng, c, 'struck a deal with the crossbench');
        return 'The crossbench signs on. Supply passes; the concessions will cost you later, but the crisis is over.';
      }
      c.resolve = clamp(c.resolve + 4, 0, 100);
      note(s, c, 'you', fullName(me), 'Talks with the crossbench broke down without a deal.', 'bad');
      return 'The crossbench walked away from the table. The standoff goes on.';
    }
    case 'revise': {
      const ch = (mv.chance ?? 50) / 100;
      approvalHit(s, 'pm', -2);
      if (rng.chance(ch)) {
        dealDone(s, rng, c, 'dropped its most contested measures');
        return 'The revised Budget passes. The opposition crows, but the money flows again.';
      }
      c.resolve = clamp(c.resolve - 6, 0, 100);
      note(s, c, 'you', fullName(me), 'Brought back a revised Budget; the opposition blocked it again.', 'bad');
      return 'They blocked the revised Budget too, but voters noticed you tried. Their resolve is wearing.';
    }
    case 'campaign':
      c.blame = clamp(c.blame + 10 + media * 2.5 + rng.range(-4, 6), -100, 100);
      c.resolve = clamp(c.resolve - 4, 0, 100);
      note(s, c, 'you', fullName(me), 'Took the fight to the people: rallies, talkback, and ads asking “Who is holding your pension hostage?”', 'good');
      s.player.stats.recognition += 2;
      return 'The blame is shifting towards the blockers.';
    case 'hold':
      c.resolve = clamp(c.resolve + 12, 0, 100);
      c.blame = clamp(c.blame + 6, -100, 100);
      note(s, c, 'you', fullName(me), '“We will not blink.” The opposition party room holds the line.', 'neutral');
      return 'Your side holds firm. The public is starting to look at you.';
    case 'demand': {
      if (rng.chance((mv.chance ?? 35) / 100)) {
        note(s, c, 'gov', s.people[s.government.pmId] ? fullName(s.people[s.government.pmId]) : leaderTitle(), 'Accepted the deal: supply passes and an election is called.', 'good');
        if (b) enactBudgetBill(s, rng, b, 'Passed after the opposition offered supply for an election');
        end(s, c, 'Supply passed on the condition of an election, which the government called.');
        dissolveParliament(s, 'supply, in a deal with the opposition');
        return `The government took the deal. Supply passes, and the election is on ${fmtDate(s.electionDate)}.`;
      }
      c.resolve = clamp(c.resolve + 5, 0, 100);
      note(s, c, 'gov', s.people[s.government.pmId] ? fullName(s.people[s.government.pmId]) : leaderTitle(), '“We do not do deals with people holding a gun to the country\'s head.”', 'bad');
      return 'The government refused. The standoff goes on.';
    }
    case 'backDown': {
      oppBacksDown(s, rng, c);
      const org = s.partyOrg?.[me.party];
      if (org) org.stability = clamp((org.stability ?? 70) - 6, 0, 100);
      return 'You let the Budget through. The crisis is over; some colleagues think you blinked.';
    }
    case 'speak': {
      const mine = inGovernment(s, me.party);
      c.blame = clamp(c.blame + (mine ? 1 : -1) * (4 + media * 1.5), -100, 100);
      s.player.stats.recognition += 2;
      note(s, c, 'you', fullName(me), mine ? 'Hit the airwaves blaming the opposition for the chaos.' : 'Hit the airwaves blaming the government for the chaos.', 'neutral');
      return 'You made your side’s case. The blame shifts a little.';
    }
    case 'broker':
      c.resolve = clamp(c.resolve - 9, 0, 100);
      note(s, c, 'you', fullName(me), 'Held quiet talks across the aisle about a way out.', 'neutral');
      s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty - 2, 0, 100);
      return 'The talks are quiet but real. The standoff is softening.';
  }
  return '';
}

/** The Prime Minister asks for a dissolution; the Governor-General may instead send for the Leader of the Opposition. */
function gotoGG(s: GameState, rng: Rng, c: SupplyCrisis, lostConfidence: boolean): string {
  const pm = s.people[s.government.pmId];
  const opp = s.people[s.government.oppLeaderId];
  const recent = (new Date(s.date).getTime() - new Date(s.government.since).getTime()) / DAY < 200;
  // early in a hung parliament, the Governor-General can find another government rather than call an election
  if (isMinority(s) && recent && opp && !blocPolitics() && rng.chance(0.5)) {
    note(s, c, 'gg', gg(), `Declined to dissolve Parliament so soon after an election, and sent for ${fullName(opp)} to see whether they can command the House.`, 'bad');
    end(s, c, `The ${gg()} refused a dissolution and commissioned ${fullName(opp)}, who won the confidence of the House.`);
    formGovernment(s, rng, s.government.bloc === 'labor' ? 'coalition' : 'labor', 'minority', s.government.confidence ?? []);
    news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${gg()} refuses election, commissions ${fullName(opp)} as ${leaderTitle()}`, tone: 'bad', about: [opp.id] });
    if (pm?.isPlayer) msg(s, { from: s.chiefOfStaffId, title: `The ${gg()} refused your advice`, body: `So soon after an election, the ${gg()} would not dissolve Parliament and has commissioned ${fullName(opp)}, who has won the confidence of the House. You are now Leader of the Opposition.`, kind: 'info', popup: true, data: { breaking: true } });
    return `The ${gg()} refused to dissolve Parliament and sent for ${fullName(opp)}. You are now Leader of the Opposition.`;
  }
  note(s, c, 'gg', gg(), `Accepted the ${leaderTitle()}'s advice and dissolved Parliament.`, 'neutral');
  end(s, c, `The ${gg()} dissolved Parliament${lostConfidence ? ' after the government lost a confidence vote' : ''}.`);
  dissolveParliament(s, `its Budget in the ${c.where}`);
  return `The ${gg()} accepted your advice. The election is on ${fmtDate(s.electionDate)}.`;
}

/** Not used for decisions any more: the crisis screen handles them. Kept so old saves resolve. */
export const SUPPLY_RESOLVERS: Record<string, (s: GameState, rng: Rng, choice: string, data: Record<string, unknown>) => string> = {
  supply: (s, rng, choice) => supplyAction(s, rng, choice),
};

/** Some partyName uses for the screen. */
export const supplySides = (s: GameState) => ({ gov: partyName(s, s.government.party), opp: partyName(s, oppParty(s)) });
