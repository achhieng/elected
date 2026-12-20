// A dominant-party state (Cambodia). The ruling party controls the election committee, the courts and
// the police, so the opposition's first fight is for the right to stand at all.
//
// The game keeps each party's *latent* vote (how the country would vote if every party could stand: the
// polls show it), and the regime decides what reaches the ballot paper:
//
//   * A party struck off the ballot ("barred", as the Candlelight Party was in May 2023, or "dissolved",
//     as the CNRP was in 2017) wins nothing. Its voters stay home, spoil their papers, are pressed into
//     voting for the ruling party, or drift to the small licensed parties: the 2023 pattern, when
//     FUNCINPEC took 9% and five seats.
//   * A barred party can lend its people to a registered party's ballot line (a "vessel", as Candlelight
//     did with the Khmer Will Party for the 2024 Senate election): most of its vote follows.
//   * Pressure (lawsuits, arrests, inducements to defect) suppresses part of the opposition's vote even when
//     it is on the ballot, and rises when the opposition is doing well.
//
// The player works on five things: the party's network in the communes, its registration file, the
// foreign pressure on the government (trade preferences and sanctions), the room there is to organise,
// and their own legal jeopardy.
import { JUR } from './jur';
import type { GameState } from './types';
import type { Rng } from './rng';
import { msg, news, player, pressure as pollPressure, clamp } from './helpers';
import { fullName } from './people';
import { ballotVote } from './ballot';

export interface Regime {
  /** the main opposition party's standing with the election committee */
  status: 'barred' | 'registered' | 'dissolved';
  party: string;
  /** a registered party carrying the barred party's candidates */
  vessel?: string;
  /** 0–100 */
  pressure: number;
  space: number;
  intl: number;
  network: number;
  docs: number;
  /** the player's own legal jeopardy, 0–100: at 100 they are arrested */
  charges: number;
  detainedUntil?: string;
  /** the election whose ballot the committee has already settled */
  ruled?: string;
  /** when the party last applied to register */
  applied?: string;
  log: { date: string; text: string; tone: 'good' | 'bad' | 'neutral' }[];
}

export const REGIME_START: Omit<Regime, 'log' | 'party'> = { status: 'barred', pressure: 72, space: 28, intl: 38, network: 42, docs: 15, charges: 12 };

export function regimeOf(s: Pick<GameState, 'regime'>): Regime | undefined {
  if (!JUR.oneParty) return undefined;
  const g = s as GameState;
  g.regime ??= {
    ...REGIME_START, party: 'ALP',
    log: [
      { date: '2017-11-16', text: 'The Supreme Court dissolves the Cambodia National Rescue Party and bans 118 of its politicians for five years.', tone: 'bad' },
      { date: '2022-06-05', text: 'Commune elections: the revived Candlelight Party takes 22% and 2,198 councillors.', tone: 'good' },
      { date: '2023-05-15', text: 'The National Election Committee refuses to register Candlelight for the general election: it cannot produce its original 1998 registration document, lost in a police raid in 2017.', tone: 'bad' },
      { date: '2023-07-23', text: 'General election without the main opposition: the CPP wins 120 of 125 seats. Hun Manet becomes Prime Minister a month later.', tone: 'bad' },
    ],
  };
  return g.regime;
}

const note = (s: GameState, R: Regime, text: string, tone: 'good' | 'bad' | 'neutral') => {
  R.log.push({ date: s.date, text, tone });
  if (R.log.length > 60) R.log.splice(4, R.log.length - 60);
};
const bump = (R: Regime, k: 'pressure' | 'space' | 'intl' | 'network' | 'docs' | 'charges', d: number) => {
  R[k] = clamp(R[k] + d, 0, 100);
};

export { onBallot, ballotVote } from './ballot';

/** The chance the election committee registers the party if it applies now. */
export function registrationOdds(R: Regime) {
  return clamp(0.03 + R.docs / 220 + R.intl / 320 - R.pressure / 260 + R.space / 500, 0.02, 0.9);
}

/** Days before polling day the committee settles which parties are on the ballot. */
const BALLOT_DAYS = 75;

export function regimeWeekly(s: GameState, rng: Rng) {
  const R = regimeOf(s);
  if (!R) return;
  const me = player(s);
  const mine = me.party === R.party;
  const latent = (s.national.primary as Record<string, number>)[R.party] ?? 0;
  const name = s.parties[R.party]?.short ?? 'the opposition';
  // the regime's reflexes: it presses harder as the opposition grows, eases under foreign pressure
  const target = clamp(58 + (latent - 20) * 1.3 - (R.intl - 38) * 0.35 + (R.status === 'registered' ? 6 : 0), 25, 96);
  bump(R, 'pressure', (target - R.pressure) * 0.08 + rng.normal(0, 1.1));
  bump(R, 'intl', (36 - R.intl) * 0.03 + rng.normal(0, 0.6));
  bump(R, 'space', (62 - R.pressure * 0.5 - R.space) * 0.06 + rng.normal(0, 0.6));
  bump(R, 'charges', -0.6);
  bump(R, 'network', (R.status === 'registered' ? 0.2 : -0.15) + (R.space - 30) * 0.01);

  // released from detention
  if (R.detainedUntil && s.date >= R.detainedUntil) {
    R.detainedUntil = undefined;
    R.charges = 35;
    note(s, R, `${fullName(me)} is released on bail.`, 'good');
    msg(s, { from: s.chiefOfStaffId, title: 'You are released on bail', body: 'The court grants bail. The charges stand, and can be revived whenever it suits the government. The party kept working while you were inside, and the embassies noticed.', kind: 'info', popup: true });
  }
  // the player's arrest
  if (mine && !R.detainedUntil && R.charges >= 100) {
    const weeks = rng.int(5, 11);
    R.detainedUntil = new Date(Date.parse(s.date) + weeks * 7 * 86400000).toISOString().slice(0, 10);
    R.charges = 60;
    bump(R, 'intl', 9);
    bump(R, 'network', -6);
    s.player.stats.recognition = Math.min(100, s.player.stats.recognition + 8);
    pollPressure(s, 'ALP', 0.5, 'The arrest of an opposition leader');
    note(s, R, `${fullName(me)} is arrested on a charge of incitement and held at Prey Sar prison.`, 'bad');
    news(s, { outlet: 'Mekong Wire', headline: `Opposition figure ${fullName(me)} arrested for “incitement”`, tone: 'bad' });
    msg(s, { from: s.chiefOfStaffId, title: 'You have been arrested', body: `Police came before dawn. The charge is incitement to commit a felony. You are held at Prey Sar for about ${weeks} weeks before a bail hearing: until then you can do nothing but wait. The arrest is reported abroad, and the foreign ministries that give Cambodia its trade preferences ask questions.`, kind: 'info', popup: true });
  }

  // the week's event
  const heat = R.pressure / 100;
  if (rng.chance(0.05 + heat * 0.13)) {
    const roll = rng.next();
    if (roll < 0.3) {
      bump(R, 'network', -rng.range(2, 5));
      pollPressure(s, 'ALP', -0.25, 'Defections to the ruling party');
      const post = rng.pick(['an under-secretary’s post', 'an advisory rank “equal to minister”', 'a seat on a provincial board', 'the dropping of the case against him']);
      const where = rng.pick(['Kampong Cham', 'Prey Veng', 'Siem Reap', 'Battambang', 'Takeo', 'Kandal', 'Phnom Penh']);
      note(s, R, `A senior ${name} organiser in ${where} defects to the CPP in return for ${post}.`, 'bad');
      news(s, { outlet: 'Mekong Wire', headline: `${name} official in ${where} joins the CPP “to serve the nation”`, tone: mine ? 'bad' : 'neutral' });
    } else if (roll < 0.55) {
      bump(R, 'network', -rng.range(1, 3));
      bump(R, 'intl', rng.range(2, 5));
      bump(R, 'space', -1.5);
      note(s, R, `${rng.int(2, 6)} ${name} activists are arrested for “incitement” after a ${rng.pick(['land protest', 'Facebook post', 'memorial for Kem Ley', 'meeting in a private house'])}.`, 'bad');
      news(s, { outlet: 'Mekong Wire', headline: 'Activists charged with incitement; rights groups protest', tone: 'bad' });
    } else if (roll < 0.72) {
      if (mine) bump(R, 'charges', rng.range(6, 14));
      note(s, R, `The CPP files a defamation suit against a ${name} vice-president, seeking $${rng.int(2, 10) * 100},000 in damages.`, 'bad');
      news(s, { outlet: 'Mekong Wire', headline: `Ruling party sues ${name} leader for defamation`, tone: 'bad' });
    } else if (roll < 0.84) {
      bump(R, 'intl', rng.range(4, 8));
      note(s, R, rng.pick(['The European Parliament passes a resolution on Cambodia and asks the Commission to review its trade preferences.', 'The US State Department’s rights report criticises the conduct of Cambodia’s elections.', 'The UN special rapporteur calls for all parties to be allowed to stand.']), 'good');
    } else if (roll < 0.93 && R.intl > 45) {
      bump(R, 'pressure', -rng.range(3, 7));
      bump(R, 'space', rng.range(2, 5));
      if (mine) bump(R, 'charges', -12);
      note(s, R, 'At the Prime Minister’s request the King pardons a group of jailed activists before a visit by foreign donors.', 'good');
      news(s, { outlet: 'Mekong Wire', headline: 'Royal pardon for jailed activists ahead of donor talks', tone: 'good' });
    } else {
      bump(R, 'space', -rng.range(2, 4));
      note(s, R, rng.pick(['The Information Ministry revokes the licence of an independent news site.', 'A new sub-decree routes all internet traffic through a national gateway.', 'Provincial governors are told to refuse permits for opposition gatherings.']), 'bad');
    }
  }

  // a registered opposition that is doing too well is struck off again, or dissolved outright
  const days = Math.round((Date.parse(s.electionDate) - Date.parse(s.date)) / 86400000);
  if (R.status === 'registered' && R.ruled !== s.electionDate && latent > 27 && R.pressure > 78 && rng.chance(0.025 + (latent - 27) * 0.004)) {
    if (latent > 36 && R.intl < 55 && rng.chance(0.5)) {
      R.status = 'dissolved';
      R.docs = 0;
      bump(R, 'network', -14);
      bump(R, 'intl', 14);
      note(s, R, `The Supreme Court dissolves ${name} for “conspiring with foreign powers” and bans its leaders from politics for five years.`, 'bad');
      news(s, { outlet: 'Mekong Wire', headline: `Supreme Court dissolves ${name}`, tone: 'bad' });
      if (mine) msg(s, { from: s.chiefOfStaffId, title: 'The party has been dissolved', body: 'The Supreme Court took one morning. The party no longer exists in law. Its voters do: the only way back to the ballot now is another party’s line, or a new registration from nothing.', kind: 'info', popup: true });
    } else {
      R.status = 'barred';
      R.docs = Math.min(R.docs, 40);
      bump(R, 'intl', 6);
      note(s, R, `The Interior Ministry suspends ${name}’s registration over “irregularities in its statute”.`, 'bad');
      news(s, { outlet: 'Mekong Wire', headline: `${name} struck off the party register`, tone: 'bad' });
      if (mine) msg(s, { from: s.chiefOfStaffId, title: 'Struck off the register', body: 'The ministry found a fault in the party statute it approved last year. Registration is suspended. The file has to be rebuilt and the application made again.', kind: 'info', popup: true });
    }
  }
  // the committee settles the ballot paper
  if (days <= BALLOT_DAYS && days > 0 && R.ruled !== s.electionDate) {
    R.ruled = s.electionDate;
    const on = R.status === 'registered';
    const via = !on && R.vessel ? s.parties[R.vessel]?.short ?? R.vessel : undefined;
    note(s, R, on ? `The National Election Committee publishes the ballot: ${name} is on it.` : via ? `The NEC publishes the ballot without ${name}; its candidates stand on the ${via} list.` : `The NEC publishes the ballot without ${name}.`, on ? 'good' : 'bad');
    news(s, { outlet: 'Mekong Wire', headline: on ? `${name} cleared to contest the general election` : `${name} left off the ballot for the general election`, tone: on ? 'good' : 'bad' });
    if (mine)
      msg(s, {
        from: s.chiefOfStaffId,
        title: on ? 'We are on the ballot' : 'We are not on the ballot',
        body: on
          ? 'The National Election Committee has published the list of parties and we are on it. Every vote we can hold through polling day now counts for seats. Expect the pressure to rise: lawsuits, visits from the village chief, offers to our candidates.'
          : via
            ? `The committee’s list does not include us. Our candidates stand on the ${via} line: most of our voters will find them, but not all.`
            : 'The committee’s list does not include us. Our voters will stay home, spoil their papers or be walked to the polls by the village chief. There will be another election, and the communes before it.',
        kind: 'info', popup: true,
      });
  }
}

// ---------------------------------------------------------------- the player's moves
export interface RegimeMove {
  id: string;
  name: string;
  desc: string;
  cost: { hours: number; energy: number; money?: number; pc?: number };
  unavailable?: (s: GameState, R: Regime) => string | null;
  run: (s: GameState, R: Regime, rng: Rng, skill: (k: string) => number) => string;
}
export const REGIME_MOVES: RegimeMove[] = [
  {
    id: 'regOrganise', name: 'Organise The Communes', cost: { hours: 12, energy: 12, money: 800 },
    desc: 'Travel the provinces quietly: rebuild the commune committees, find candidates and keep the councillors from defecting.',
    run: (s, R, rng, sk) => {
      const g = 2.5 + sk('networking') * 0.3 + rng.range(0, 2.5) + R.space * 0.02;
      bump(R, 'network', g);
      bump(R, 'pressure', 1.5);
      bump(R, 'charges', rng.range(2, 5));
      pollPressure(s, 'ALP', 0.12 + g * 0.03, 'Organising in the communes');
      s.player.stats.localPopularity = Math.min(100, s.player.stats.localPopularity + 1);
      return `The network grows (+${g.toFixed(1)}). The village chiefs take note of who came to the meetings.`;
    },
  },
  {
    id: 'regFile', name: 'Rebuild The Registration File', cost: { hours: 10, energy: 8, money: 1500 },
    desc: 'Reassemble what the ministry says is missing: the statute, members’ thumbprints from every province, the lost 1998 certificate.',
    unavailable: (_s, R) => (R.status === 'registered' ? 'The party is registered' : R.docs >= 100 ? 'The file is complete: apply to register' : null),
    run: (s, R, rng, sk) => {
      const g = 9 + sk('management') * 0.6 + R.network * 0.08 + rng.range(0, 6);
      bump(R, 'docs', g);
      bump(R, 'charges', 1);
      void s;
      return `The file is ${Math.round(R.docs)}% complete. ${R.docs >= 100 ? 'Nothing is missing that a lawyer can find.' : 'Thumbprints are hardest to collect where people are most afraid.'}`;
    },
  },
  {
    id: 'regApply', name: 'Apply To Register The Party', cost: { hours: 6, energy: 6, pc: 2 },
    desc: 'Lodge the file with the Interior Ministry and the election committee, which both answer to the ruling party.',
    unavailable: (s, R) => {
      if (R.status === 'registered') return 'The party is registered';
      if (R.ruled === s.electionDate) return 'The ballot for this election is settled: apply after polling day';
      if (R.applied && Date.parse(s.date) - Date.parse(R.applied) < 56 * 86400000) return 'The ministry is still “studying” the last application (eight weeks between applications)';
      if (R.status === 'dissolved' && R.docs < 60) return 'A dissolved party must be founded again: build the file first (60%)';
      return null;
    },
    run: (s, R, rng) => {
      R.applied = s.date;
      const p = registrationOdds(R);
      const name = s.parties[R.party]?.short ?? 'The party';
      if (rng.chance(p)) {
        R.status = 'registered';
        R.vessel = undefined;
        bump(R, 'space', 4);
        pollPressure(s, 'ALP', 0.6, 'Back on the party register');
        note(s, R, `The Interior Ministry accepts ${name}’s registration.`, 'good');
        news(s, { outlet: 'Mekong Wire', headline: `${name} registered: the opposition can stand`, tone: 'good' });
        return 'Registered. The ministry’s letter is two lines long. The party can stand in the communes and for the National Assembly, until someone finds another fault.';
      }
      bump(R, 'docs', -rng.range(4, 10));
      bump(R, 'intl', 3);
      note(s, R, `The ministry rejects ${name}’s application as “incomplete”.`, 'bad');
      return `Rejected (the chance was about ${Math.round(p * 100)}%). The ministry wants a document it knows was taken in a police raid. A fuller file, more foreign attention and a calmer government all improve the odds.`;
    },
  },
  {
    id: 'regLobby', name: 'Brief The Embassies', cost: { hours: 8, energy: 6, pc: 1 },
    desc: 'Take the party’s case to the EU, Tokyo, Washington and Canberra: trade preferences are the government’s soft spot.',
    run: (s, R, rng, sk) => {
      const g = 3.5 + sk('persuasion') * 0.35 + rng.range(0, 3);
      bump(R, 'intl', g);
      bump(R, 'charges', rng.range(3, 7));
      void s;
      return `Foreign pressure +${g.toFixed(1)}. The state press calls it “inviting foreign interference”, which is also a criminal charge.`;
    },
  },
  {
    id: 'regRally', name: 'Hold A Rally', cost: { hours: 10, energy: 14, money: 2500 },
    desc: 'Fill a field in the provinces: it shows the country the party is alive, and the police who came.',
    unavailable: (_s, R) => (R.space < 12 ? 'No gathering would be allowed to start' : null),
    run: (s, R, rng, sk) => {
      const stopped = rng.chance(clamp((70 - R.space) / 140, 0.05, 0.6));
      bump(R, 'charges', rng.range(5, 10));
      bump(R, 'pressure', 3.5);
      if (stopped) {
        bump(R, 'intl', 3);
        return 'Police block the roads and the rally never starts. The photographs of the roadblocks travel further than the speeches would have.';
      }
      const g = 0.35 + sk('oration') * 0.05 + rng.range(0, 0.3);
      pollPressure(s, 'ALP', g, 'Opposition rallies');
      bump(R, 'network', 2);
      s.player.stats.recognition = Math.min(100, s.player.stats.recognition + 2);
      return `Thousands come. The party’s support rises (+${g.toFixed(2)} points) and so does the government’s attention.`;
    },
  },
  {
    id: 'regDialogue', name: 'Open A Channel To The CPP', cost: { hours: 6, energy: 6, pc: 3 },
    desc: 'A private meeting with the Prime Minister’s office: cases are shelved, and your own side wonders what you gave away.',
    run: (s, R, rng, sk) => {
      const g = 5 + sk('persuasion') * 0.5 + rng.range(0, 3);
      bump(R, 'pressure', -g);
      bump(R, 'charges', -rng.range(8, 16));
      bump(R, 'network', -rng.range(1, 3));
      pollPressure(s, 'ALP', -0.3, 'Talks with the ruling party');
      return `Pressure eases (−${g.toFixed(1)}) and a case against you is quietly shelved. On Facebook the exiles call it surrender.`;
    },
  },
  {
    id: 'regVessel', name: 'Borrow A Ballot Line', cost: { hours: 8, energy: 8, pc: 4 },
    desc: 'Put your candidates on a small registered party’s list, and about two-thirds of your vote follows.',
    unavailable: (s, R) => {
      if (R.status === 'registered') return 'The party is on the register in its own name';
      if (R.vessel) return `Your candidates already stand on the ${s.parties[R.vessel]?.short ?? R.vessel} line`;
      if (R.ruled === s.electionDate) return 'The ballot for this election is settled';
      return null;
    },
    run: (s, R, rng) => {
      const v = (['KWP', 'NPP'] as const).filter((p) => s.parties[p]);
      R.vessel = rng.pick(v.length ? [...v] : ['KWP']);
      bump(R, 'pressure', 4);
      const n = s.parties[R.vessel]?.name ?? R.vessel;
      note(s, R, `${s.parties[R.party]?.short ?? 'The party'} agrees to stand its candidates on the ${n} list.`, 'neutral');
      return `Agreed with the ${n}. If you are still barred when the ballot is settled, your candidates stand on its line. The government now has a second party to lean on.`;
    },
  },
];

/** The commune and provincial councils: a barred party wins nothing there either. */
export function regimeTier<T extends { parties: Record<string, { pct: number; seats: number }>; seats: number }>(s: GameState, t: T): T {
  const R = (s as GameState).regime;
  if (!JUR.oneParty || !R || R.status === 'registered' || !t.parties[R.party]) return t;
  const pct = Object.fromEntries(Object.entries(t.parties).map(([p, r]) => [p, r.pct]));
  const v = ballotVote(s, pct);
  const tot = Object.values(v).reduce((a, b) => a + b, 0) || 1;
  const lost = t.parties[R.party].seats;
  const parties: Record<string, { pct: number; seats: number }> = {};
  for (const [p, x] of Object.entries(v)) parties[p] = { pct: Math.round((x / tot) * 10000) / 100, seats: t.parties[p]?.seats ?? 0 };
  parties[R.party] = { pct: 0, seats: 0 };
  // its councillors' seats go where its votes went
  const gain = Object.keys(parties).filter((p) => p !== R.party && (v[p] ?? 0) > (pct[p] ?? 0));
  const gsum = gain.reduce((a, p) => a + (v[p] - (pct[p] ?? 0)), 0) || 1;
  let given = 0;
  gain.forEach((p, i) => {
    const n = i === gain.length - 1 ? lost - given : Math.round((lost * (v[p] - (pct[p] ?? 0))) / gsum);
    given += n;
    parties[p].seats += n;
  });
  return { ...t, parties };
}
