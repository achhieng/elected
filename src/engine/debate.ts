// Debates: two questions, three ways to answer each. What lands depends on the
// question, your skills and a little luck on the night.
import { SEAT_BY_ID, projectAll } from './model';
import { fullName, newId } from './people';
import { clamp, isLeader, news, partyName, player, playerBloc, playerParty, pressure, skill, practise, approvalHit } from './helpers';
import { ISSUES } from '../data/parties';
import type { Debate, DebateOption, GameState, LeadershipContest, Person } from './types';
import type { Rng } from './rng';

type Q = Debate['questions'][number];

const ASKERS = ['A nurse from Penrith', 'A small-business owner', 'A first-home buyer', 'A retired farmer', 'A university student', 'The moderator', 'A tradie from Geelong', 'A single parent'];

function issueQuestion(s: GameState, rng: Rng, issue: string): Q {
  const name = ISSUES.find((i) => i.id === issue)?.name ?? issue;
  const bank: Record<string, string> = {
    economy: 'Prices keep going up and my pay does not. What will you actually do about the cost of living?',
    health: 'I waited nine hours in emergency last month. How will you fix the hospital system?',
    education: 'My kids’ school is overcrowded and underfunded. Why should I trust you on education?',
    climate: 'Power bills and emissions are both going up. What is your plan for energy?',
    housing: 'I will never be able to afford a home in the city I grew up in. What will you do?',
    immigration: 'Is the country growing too fast for its infrastructure to keep up?',
    crime: 'People in my suburb do not feel safe. What will you do about crime?',
    defence: 'With the world more dangerous, is Australia ready to defend itself?',
    transport: 'I spend two hours a day in traffic. Where is the transport plan?',
    welfare: 'Can people on JobSeeker really live on what they are paid?',
  };
  const best: DebateOption['style'] = (['economy', 'health', 'housing', 'welfare'].includes(issue) ? rng.pick(['personal', 'policy'] as const) : rng.pick(['policy', 'attack'] as const));
  return {
    q: bank[issue] ?? `What is your plan for ${name.toLowerCase()}?`,
    asker: rng.pick(ASKERS),
    best,
    options: [
      { id: 'policy', style: 'policy', label: `Walk through your costed ${name.toLowerCase()} policy, figure by figure` },
      { id: 'personal', style: 'personal', label: 'Tell a story about someone you met who is living this' },
      { id: 'attack', style: 'attack', label: 'Turn it on your opponent’s record' },
    ],
  };
}

const CHARACTER_QS: Q[] = [
  {
    q: 'Your opponent says you cannot be trusted. Why should voters believe you?',
    asker: 'The moderator',
    best: 'personal',
    options: [
      { id: 'personal', style: 'personal', label: 'Speak plainly about your values and where you come from' },
      { id: 'attack', style: 'attack', label: 'List your opponent’s broken promises' },
      { id: 'deflect', style: 'deflect', label: 'Laugh it off and pivot to your message' },
    ],
  },
  {
    q: 'Will you rule out any deal with minor parties or independents after the election?',
    asker: 'The moderator',
    best: 'deflect',
    options: [
      { id: 'deflect', style: 'deflect', label: '“We are campaigning to win in our own right.”' },
      { id: 'policy', style: 'policy', label: 'Set out exactly what you would and would not agree to' },
      { id: 'attack', style: 'attack', label: 'Warn about the chaos of a hung parliament under your opponent' },
    ],
  },
];

const LEADERSHIP_QS: Q[] = [
  {
    q: 'How will you unite a party that has just been through this contest?',
    asker: 'The moderator',
    best: 'personal',
    options: [
      { id: 'personal', style: 'personal', label: 'Promise a seat at the table for every faction' },
      { id: 'policy', style: 'policy', label: 'Lay out a plan for the first hundred days' },
      { id: 'attack', style: 'attack', label: 'Say your rival’s camp caused the division' },
    ],
  },
  {
    q: 'Why are you better placed than your rival to win the next election?',
    asker: 'A branch member from Ballarat',
    best: 'policy',
    options: [
      { id: 'policy', style: 'policy', label: 'Point to the seats you can win and how' },
      { id: 'attack', style: 'attack', label: 'Question your rival’s judgement and record' },
      { id: 'personal', style: 'personal', label: 'Talk about why you joined the party' },
    ],
  },
  {
    q: 'Members feel ignored by the parliamentary party. What will change under you?',
    asker: 'A branch secretary',
    best: 'policy',
    options: [
      { id: 'policy', style: 'policy', label: 'Commit to member votes on preselections and policy' },
      { id: 'personal', style: 'personal', label: 'Promise to visit every branch in your first year' },
      { id: 'deflect', style: 'deflect', label: 'Praise the members and move on' },
    ],
  },
];

function topIssues(s: GameState) {
  return Object.entries(s.national.salience ?? {})
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k);
}

function open(s: GameState, d: Omit<Debate, 'id' | 'answers'>) {
  s.debate = { id: newId(s, 'db'), answers: [], ...d };
}

/** Leaders' debates (if you lead the party) or a local candidates' forum, twice per campaign. */
export function debateTick(s: GameState, rng: Rng) {
  if (s.phase !== 'campaign' || s.debate) return;
  const days = (new Date(s.electionDate).getTime() - new Date(s.date).getTime()) / 864e5;
  const slot = days > 21 ? 'first' : days > 6 ? 'second' : '';
  if (!slot) return;
  const key = `debate-${s.electionDate}-${slot}`;
  if (s.flags[key]) return;
  const me = player(s);
  const party = playerParty(s);
  const seat = me.seatId ? s.seats[me.seatId] : undefined;
  const standing = seat && seat.candidates[party] === me.id;
  if (!standing && !isLeader(s)) return;
  s.flags[key] = true;
  const issues = topIssues(s);
  const leaders = debateLeaders(s);
  if (isLeader(s) && leaders.includes(me.id)) {
    const others = leaders.filter((id) => id !== me.id);
    const opp = s.people[others[0]];
    if (!opp) return;
    open(s, {
      kind: 'leaders',
      title: slot === 'first' ? "The Leaders' Debate" : "The Leaders' Debate: The Rematch",
      setting: `${slot === 'first' ? 'National Press Club, Canberra. Live on every network.' : 'A people’s forum in Western Sydney, with an undecided audience.'} On stage: the leader of every party polling above 20%.`,
      opponentId: opp.id,
      participants: others,
      questions: [issueQuestion(s, rng, issues[0] ?? 'economy'), rng.chance(0.5) ? rng.pick(CHARACTER_QS) : issueQuestion(s, rng, issues[1] ?? 'health')],
    });
    return;
  }
  if (!standing || !me.seatId) return;
  const others = localDebaters(s, me.seatId).filter((id) => id !== me.id);
  const opp = s.people[others[0]];
  if (!opp) return;
  open(s, {
    kind: 'local',
    title: `${SEAT_BY_ID[me.seatId].name} Candidates' Forum`,
    setting: `${slot === 'first' ? 'A community hall, hosted by the local paper.' : 'Local radio: a live debate with talkback callers.'} The top ${others.length + 1} candidates in the polls are on stage.`,
    opponentId: opp.id,
    participants: others,
    seatId: me.seatId,
    questions: [issueQuestion(s, rng, issues[rng.int(0, 2)] ?? 'economy'), issueQuestion(s, rng, issues[rng.int(2, 4)] ?? 'housing')],
  });
}

/** Leaders of every party polling above 20% (always at least the two biggest). */
export function debateLeaders(s: GameState): string[] {
  const BLOC_LEADER: Record<string, string> = { ALP: 'ALP', COAL: 'LIB', GRN: 'GRN', ONP: 'ONP' };
  const ranked = Object.entries(s.national.primary)
    .filter(([b]) => BLOC_LEADER[b] && s.leaders[BLOC_LEADER[b]])
    .sort((a, b) => b[1] - a[1]);
  const pick = ranked.filter(([, v], i) => v > 20 || i < 2);
  return pick.map(([b]) => s.leaders[BLOC_LEADER[b]]).filter((id) => s.people[id]);
}

/** The five candidates polling best in a seat (the player always among them). */
export function localDebaters(s: GameState, seatId: string): string[] {
  const seat = s.seats[seatId];
  const prim = projectAll(s)[seatId]?.prim ?? {};
  const me = player(s);
  const list = Object.entries(seat.candidates)
    .filter(([, id]) => s.people[id])
    .sort((a, b) => (prim[b[0]] ?? 0) - (prim[a[0]] ?? 0))
    .map(([, id]) => id);
  const top = list.slice(0, 5);
  if (list.includes(me.id) && !top.includes(me.id)) top[top.length - 1] = me.id;
  return top;
}

export function createLeadershipDebate(s: GameState, rng: Rng, c: LeadershipContest, rival: Person) {
  const qs = [...LEADERSHIP_QS].sort(() => rng.next() - 0.5).slice(0, 2);
  open(s, {
    kind: 'leadership',
    title: c.stage === 'members' ? `${partyName(s, c.party)} Leadership Debate: Members' Forum` : `${partyName(s, c.party)} Leadership Debate`,
    setting: c.stage === 'members' ? 'A packed hall of party members, streamed to every branch.' : 'Behind closed doors with the caucus, then on Sky after dark.',
    opponentId: rival.id,
    questions: qs,
  });
}

const SKILL_FOR: Record<DebateOption['style'], Parameters<typeof skill>[1][]> = {
  policy: ['intelligence', 'economics'],
  personal: ['empathy', 'charisma'],
  attack: ['debate', 'oration'],
  deflect: ['media', 'debate'],
};

/** Record an answer. After the second, score the debate and apply its effects. */
export function answerDebate(s: GameState, rng: Rng, optionId: string) {
  const d = s.debate;
  if (!d || d.result) return;
  d.answers.push(optionId);
  if (d.answers.length < d.questions.length) return;
  const lines: string[] = [];
  let score = 0;
  d.questions.forEach((q, i) => {
    const opt = q.options.find((o) => o.id === d.answers[i])!;
    const fit = opt.style === q.best ? 1 : opt.style === 'deflect' || q.best === 'deflect' ? 0.15 : 0.35;
    const sk = SKILL_FOR[opt.style].reduce((a, k) => a + skill(s, k), 0) / SKILL_FOR[opt.style].length;
    const luck = rng.normal(0, 0.45);
    const pts = fit + sk * 0.09 - 0.45 + luck;
    score += pts;
    for (const k of SKILL_FOR[opt.style]) practise(s, k, 0.5);
    lines.push(`Question ${i + 1}: ${pts > 0.6 ? 'your answer landed well' : pts > 0.1 ? 'a solid answer' : pts > -0.3 ? 'a so-so answer' : 'that answer fell flat'}${luck > 0.5 ? ' (and the room was with you)' : luck < -0.5 ? ' (a stumble on the night)' : ''}.`);
  });
  const opp = s.people[d.opponentId ?? ''];
  const rivals = (d.participants?.length ? d.participants : [d.opponentId ?? '']).map((id) => s.people[id]).filter(Boolean);
  const scored = rivals.map((p) => ({ id: p.id, score: ((p.quality ?? 5) - 5) * 0.12 + rng.normal(0, 0.45) + (s.people[p.id]?.skills?.debate ?? 5) * 0.03 - 0.15 }));
  const best = Math.max(...scored.map((x) => x.score), -9);
  const mean = scored.length ? scored.reduce((a, x) => a + x.score, 0) / scored.length : 0;
  const oppScore = scored.length > 1 ? best * 0.6 + mean * 0.4 : best;
  const net = score - oppScore;
  const ranking = [{ id: player(s).id, score }, ...scored].sort((a, b) => b.score - a.score);
  const verdict = net > 1 ? 'Clear win' : net > 0.3 ? 'Narrow win' : net > -0.3 ? 'A draw' : net > -1 ? 'Narrow loss' : 'Clear loss';
  let effect = '';
  const me = player(s);
  if (d.kind === 'leaders') {
    pressure(s, playerBloc(s), net * 0.3, 'Leaders’ debates');
    // the other leaders win or lose on the night too
    for (const r of scored) {
      const p = s.people[r.id];
      const bloc = p?.party === 'ALP' ? 'ALP' : p && ['LIB', 'LNP', 'NAT', 'CLP'].includes(p.party) ? 'COAL' : p?.party === 'GRN' ? 'GRN' : p?.party === 'ONP' ? 'ONP' : null;
      if (bloc && bloc !== playerBloc(s)) pressure(s, bloc, (r.score - mean) * 0.15, 'Leaders’ debates');
    }
    if (me.id === s.government.pmId) approvalHit(s, 'pm', (net * 2));
    else approvalHit(s, 'opp', (net * 2));
    s.player.stats.recognition += 4;
    effect = `${partyName(s, playerParty(s))} national vote ${net >= 0 ? 'up' : 'down'} about ${Math.abs(net * 0.27).toFixed(1)} points; your approval ${net >= 0 ? '+' : ''}${(net * 2).toFixed(1)}.`;
  } else if (d.kind === 'local' && d.seatId) {
    const seat = s.seats[d.seatId];
    const party = playerParty(s);
    seat.localSwing[party] = (seat.localSwing[party] ?? 0) + net * 0.8;
    for (const r of scored) {
      const p = s.people[r.id];
      if (p) seat.localSwing[p.party] = (seat.localSwing[p.party] ?? 0) + (r.score - mean) * 0.4;
    }
    s.player.stats.localPopularity = clamp(s.player.stats.localPopularity + net * 3, 0, 100);
    effect = `Your vote in ${SEAT_BY_ID[d.seatId].name} ${net >= 0 ? 'up' : 'down'} about ${Math.abs(net * 0.8).toFixed(1)} points.`;
  } else if (d.kind === 'leadership') {
    const c = s.leadershipContest;
    if (c) {
      if (c.stage === 'members') c.effort.members += net * 2;
      else c.effort.caucus += net * 2;
      effect = `${c.stage === 'members' ? 'Party members' : 'Colleagues'} ${net >= 0 ? 'warmed to you' : 'had doubts'}: campaign standing ${net >= 0 ? '+' : ''}${(net * 2).toFixed(1)}.`;
    }
  }
  const place = ranking.findIndex((r) => r.id === me.id) + 1;
  if (ranking.length > 2) lines.push(`The pundits placed you ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][place - 1] ?? place + 'th'} of ${ranking.length}.`);
  d.result = { net, verdict, lines, effect, ranking };
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${d.title}: ${net > 0.3 ? `${fullName(me)} wins the night` : net < -0.3 ? `${fullName(opp)} gets the better of ${fullName(me)}` : 'no knockout blow'}`, tone: net > 0.3 ? 'good' : net < -0.3 ? 'bad' : 'neutral', about: [me.id, opp?.id ?? ''] });
}
