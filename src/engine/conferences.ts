// Party conferences: Labor's National Conference every three years, the Liberal Federal
// Council every year, and annual conferences or AGMs for the other parties. The player is
// invited (to give the keynote, to speak, or as a delegate) and chooses how to spend it.
import { ISSUES } from '../data/parties';
import { addVolunteers } from './nation';
import { JUR } from './jur';
import { CA_BIRTHPLACES, US_BIRTHPLACES } from '../data/names';
import { clamp, isLeader, isMP, money, news, player, playerBloc, playerParty, pressure, practise, skill, approvalHit } from './helpers';
import { addHistory, fullName } from './people';
import { fmtDate } from './setup';
import type { GameState } from './types';
import type { Rng } from './rng';

export interface ConferenceDef {
  party: string;
  name: string;
  /** 0 = January */
  month: number;
  every: number;
  /** a year it is held, for the cycle */
  base: number;
}

const CONFS: ConferenceDef[] = [
  { party: 'ALP', name: 'ALP National Conference', month: 7, every: 3, base: 2026 },
  { party: 'LIB', name: 'Liberal Party Federal Council', month: 5, every: 1, base: 2025 },
  { party: 'LNP', name: 'LNP State Convention', month: 6, every: 1, base: 2025 },
  { party: 'NAT', name: 'Nationals Federal Conference', month: 9, every: 1, base: 2025 },
  { party: 'CLP', name: 'CLP Annual Conference', month: 4, every: 1, base: 2025 },
  { party: 'GRN', name: 'Australian Greens National Conference', month: 10, every: 1, base: 2025 },
  { party: 'ONP', name: 'One Nation National Convention', month: 2, every: 1, base: 2025 },
];
const CITIES = ['Melbourne', 'Sydney', 'Brisbane', 'Adelaide', 'Perth', 'Canberra', 'Hobart', 'Darwin', 'the Gold Coast', 'Newcastle'];

// New Zealand's parties meet once a year, in its cities and larger towns
const NZ_CONFS: ConferenceDef[] = [
  { party: 'ALP', name: 'Labour Party Annual Conference', month: 10, every: 1, base: 2025 },
  { party: 'LIB', name: 'National Party Annual Conference', month: 7, every: 1, base: 2025 },
  { party: 'GRN', name: 'Green Party Annual General Meeting', month: 6, every: 1, base: 2025 },
  { party: 'ACTNZ', name: 'ACT Party Annual Conference', month: 2, every: 1, base: 2025 },
  { party: 'ONP', name: 'New Zealand First Annual Convention', month: 8, every: 1, base: 2025 },
  { party: 'TPM', name: 'Te Pāti Māori Hui-ā-Tau', month: 9, every: 1, base: 2025 },
  { party: 'TOPNZ', name: 'Opportunity Party Annual Conference', month: 4, every: 1, base: 2025 },
  { party: 'NZL', name: 'NZ Loyal Annual Meeting', month: 5, every: 1, base: 2025 },
];
const NZ_CITIES = ['Auckland', 'Wellington', 'Christchurch', 'Hamilton', 'Tauranga', 'Dunedin', 'Palmerston North', 'Napier', 'Nelson', 'Rotorua', 'New Plymouth', 'Queenstown'];
// a state branch meets in its own state
const STATE_CITIES: Record<string, string[]> = {
  nsw: ['Sydney', 'Newcastle', 'Wollongong', 'Parramatta'],
  vic: ['Melbourne', 'Geelong', 'Ballarat', 'Bendigo'],
  qld: ['Brisbane', 'the Gold Coast', 'Townsville', 'Cairns'],
  wa: ['Perth', 'Fremantle', 'Bunbury'],
  sa: ['Adelaide', 'Mount Gambier', 'Port Augusta'],
  tas: ['Hobart', 'Launceston', 'Devonport'],
  act: ['Canberra'],
  nt: ['Darwin', 'Alice Springs'],
};
// every other nation's parties meet in its own cities
const NATION_CITIES: Record<string, string[]> = {
  ca: ['Ottawa', 'Toronto', 'Montréal', 'Vancouver', 'Calgary', 'Edmonton', 'Winnipeg', 'Halifax', 'Québec City', 'Regina', 'Saskatoon', 'Victoria'],
  us: ['Chicago', 'Milwaukee', 'Philadelphia', 'Charlotte', 'Houston', 'Atlanta', 'Denver', 'Phoenix', 'Las Vegas', 'Nashville', 'Minneapolis', 'Cleveland'],
  no: ['Oslo', 'Bergen', 'Trondheim', 'Stavanger', 'Kristiansand', 'Tromsø', 'Lillestrøm', 'Gardermoen', 'Bodø', 'Hamar'],
  se: ['Stockholm', 'Gothenburg', 'Malmö', 'Örebro', 'Västerås', 'Norrköping', 'Uppsala', 'Linköping', 'Umeå', 'Karlstad'],
  dk: ['Copenhagen', 'Aarhus', 'Aalborg', 'Odense', 'Herning', 'Vejle', 'Esbjerg', 'Nyborg', 'Kolding', 'Fredericia'],
  fi: ['Helsinki', 'Tampere', 'Turku', 'Oulu', 'Jyväskylä', 'Lahti', 'Kuopio', 'Espoo', 'Vaasa', 'Rovaniemi'],
  kh: ['Phnom Penh', 'Siem Reap', 'Battambang', 'Kampong Cham', 'Sihanoukville', 'Takeo', 'Kampot', 'Prey Veng'],
};
/** What a nation's parties call their yearly meeting. */
const NATION_MEETING: Record<string, string> = {
  ca: 'National Convention', caprov: 'Annual Convention', us: 'National Committee Meeting', usst: 'State Convention',
  no: 'National Congress (Landsmøte)', se: 'Party Congress', dk: 'Annual Meeting (Landsmøde)', fi: 'Party Congress (Puoluekokous)', kh: 'Party Congress',
};
export const conferenceCities = () => {
  if (JUR.id === 'nz') return NZ_CITIES;
  // a province or an American state: its own towns
  if (JUR.id === 'caprov') return CA_BIRTHPLACES[JUR.code] ?? NATION_CITIES.ca;
  if (JUR.id === 'usst') return US_BIRTHPLACES[JUR.code] ?? NATION_CITIES.us;
  return NATION_CITIES[JUR.id] ?? STATE_CITIES[JUR.id] ?? CITIES;
};

export function conferenceFor(s: GameState, party: string): ConferenceDef {
  if (JUR.id === 'nz') return NZ_CONFS.find((c) => c.party === party) ?? { party, name: `${s.parties[party]?.short ?? party} Annual General Meeting`, month: 8, every: 1, base: 2025 };
  // another nation: the party's own yearly meeting, under the name it goes by there
  const meeting = NATION_MEETING[JUR.id];
  if (meeting) {
    const n = (s.parties[party]?.name ?? party).replace(/^The /, '');
    // spread the parties' meetings through the year (the main parties in spring and autumn)
    let h = 0;
    for (let i = 0; i < party.length; i++) h = (h * 31 + party.charCodeAt(i)) >>> 0;
    const month = party === 'ALP' ? 3 : party === 'LIB' ? 8 : [1, 2, 4, 5, 9, 10][h % 6];
    return { party, name: `\u2060${/Party|Alliance|League|Democrats|Liberals|Moderates|Venstre|FUNCINPEC|Bloc|Greens/.test(n) ? n : `${n} Party`} ${meeting}`, month, every: 1, base: 2025 };
  }
  // a state game: the party's state branch holds its own conference
  if (JUR.state) {
    const short = s.parties[party]?.name ?? party;
    return { party, name: `${short} State Conference`, month: (CONFS.find((c) => c.party === party)?.month ?? 8), every: 1, base: 2025 };
  }
  return CONFS.find((c) => c.party === party) ?? { party, name: `${s.parties[party]?.name ?? party} Annual General Meeting`, month: 8, every: 1, base: 2025 };
}

export type ConfActivity = 'speech' | 'motion' | 'floor' | 'dinner' | 'media';

export interface Conference {
  id: string;
  party: string;
  name: string;
  date: string;
  city: string;
  invite: 'keynote' | 'speaker' | 'delegate';
  results?: { activity: ConfActivity | 'skip'; title: string; text: string; gains: string[] }[];
}

/** Weekly: the player's party holds its conference in the first week of its month. */
export function conferenceWeekly(s: GameState, rng: Rng) {
  // America has no state party conferences of this kind: the parties meet at their conventions
  if (JUR.presidential) return;
  if (s.phase !== 'term' || s.conference) return;
  const party = playerParty(s);
  if (!party || party === 'IND' || !s.parties[party] || s.parties[party].defunct) return;
  const key = party === 'LNP' ? 'LNP' : party;
  const def = conferenceFor(s, key);
  const d = new Date(s.date + 'T00:00:00Z');
  const y = d.getUTCFullYear();
  if (d.getUTCMonth() !== def.month || d.getUTCDate() > 7) return;
  if ((((y - def.base) % def.every) + def.every) % def.every !== 0) return;
  const flag = `conf-${key}-${y}`;
  if (s.flags[flag]) return;
  s.flags[flag] = true;
  const me = player(s);
  const invite: Conference['invite'] = isLeader(s) ? 'keynote' : me.portfolio || me.office || s.player.stats.recognition > 45 ? 'speaker' : 'delegate';
  s.conference = { id: `${flag}`, party: key, name: def.name, date: s.date, city: rng.pick(conferenceCities()), invite };
}

export const ACTIVITIES: { id: ConfActivity; title: (c: Conference) => string; desc: string; icon: string }[] = [
  { id: 'speech', icon: '🎤', title: (c) => (c.invite === 'keynote' ? 'Deliver The Keynote Address' : c.invite === 'speaker' ? 'Speak In A Policy Session' : 'Speak From The Floor'), desc: 'The big moment. A strong speech lifts your profile, your party and, for a leader, your approval. A flat one is noticed too.' },
  { id: 'motion', icon: '📜', title: () => 'Move A Policy Motion', desc: 'Put a motion to the floor on an issue you care about. If it carries, it becomes party policy and your faction gains ground.' },
  { id: 'floor', icon: '🤝', title: () => 'Work The Delegates', desc: 'Drinks, breakfasts and corridor deals. Colleagues warm to you, and you bank political capital.' },
  { id: 'dinner', icon: '🍽️', title: () => 'Host A Fundraising Dinner', desc: 'Donors pay to sit with you. Money for your campaign and the party, and a few raised eyebrows.' },
  { id: 'media', icon: '📺', title: () => 'Work The Media Room', desc: 'Doorstops and live crosses from the conference floor. Recognition and a few volunteers.' },
];

export function runConference(s: GameState, rng: Rng, picks: ConfActivity[], issue: string) {
  const c = s.conference;
  if (!c) return;
  const me = player(s);
  const results: NonNullable<Conference['results']> = [];
  if (!picks.length) {
    s.player.stats.partyLoyalty = clamp(s.player.stats.partyLoyalty - 2, 0, 100);
    results.push({ activity: 'skip', title: 'You stayed away', text: `Your absence from ${c.city} was noted by colleagues.`, gains: ['Party loyalty −2'] });
    c.results = results;
    return;
  }
  s.player.energy = Math.max(0, s.player.energy - 8 * picks.length);
  const org = s.partyOrg?.[c.party === 'LNP' ? 'LNP' : c.party];
  for (const a of picks) {
    if (a === 'speech') {
      const roll = skill(s, 'oration') * 0.5 + skill(s, 'charisma') * 0.3 + skill(s, 'media') * 0.2 + rng.normal(0, 2) + (c.invite === 'keynote' ? 0.5 : 0);
      practise(s, 'oration', 1.5);
      const big = c.invite === 'keynote' ? 1.6 : c.invite === 'speaker' ? 1 : 0.6;
      if (roll > 5) {
        const rec = Math.round(5 * big);
        const vols = Math.round(25 * big);
        const donations = Math.round(15000 * big);
        s.player.stats.recognition += rec;
        s.player.stats.popularity += 1.5 * big;
        addVolunteers(s, vols);
        s.player.money += donations;
        if (org) org.stability = clamp((org.stability ?? 70) + 3 * big, 0, 100);
        const gains = [`Recognition +${rec}`, `Popularity +${(1.5 * big).toFixed(1)}`, `Volunteers +${vols}`, `Donations ${money(donations)}`];
        if (isLeader(s)) {
          const gov = s.government.pmId === me.id;
          if (gov) approvalHit(s, 'pm', (2));
          else approvalHit(s, 'opp', (2));
          pressure(s, playerBloc(s), 0.15, 'Party conferences');
          gains.push('Leader approval +2', 'Party vote up');
          news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(me)} rallies the faithful at the ${c.name}`, tone: 'good', about: [me.id] });
        }
        results.push({ activity: a, title: ACTIVITIES[0].title(c), text: rng.pick(['A standing ovation. The hall was on its feet by the end.', 'You hit every note: the delegates loved it and the clips ran on the evening news.', 'A confident, warmly received speech that will be remembered.']), gains });
      } else if (roll < 2.5) {
        s.player.stats.popularity -= 1;
        if (isLeader(s)) {
          if (s.government.pmId === me.id) approvalHit(s, 'pm', -(1));
          else approvalHit(s, 'opp', -(1));
        }
        results.push({ activity: a, title: ACTIVITIES[0].title(c), text: 'The speech fell flat: delegates checked their phones and a heckler got the bigger cheer.', gains: ['Popularity −1'] });
      } else {
        s.player.stats.recognition += 2;
        addVolunteers(s, 10);
        results.push({ activity: a, title: ACTIVITIES[0].title(c), text: 'Polite applause. A solid speech, if not a memorable one.', gains: ['Recognition +2', 'Volunteers +10'] });
      }
    }
    if (a === 'motion') {
      const party = s.parties[c.party] ?? s.parties[me.party];
      const chance = clamp(0.4 + skill(s, 'persuasion') * 0.04 + (s.player.factionInfluence ?? 10) / 150 + (isLeader(s) ? 0.25 : 0), 0.1, 0.95);
      practise(s, 'persuasion', 1);
      const name = ISSUES.find((i) => i.id === issue)?.name ?? 'policy';
      if (rng.chance(chance)) {
        if (party) party.issues[issue] = clamp((party.issues[issue] ?? 0) + 0.15, -1, 1);
        s.player.factionInfluence = (s.player.factionInfluence ?? 10) + 3;
        s.player.pc += 2;
        results.push({ activity: a, title: 'Move A Policy Motion', text: `Your motion on ${name.toLowerCase()} carried on the voices. It is now party policy.`, gains: ['Party policy shifts', 'Faction influence +3', 'Political capital +2'] });
      } else {
        s.player.pc = Math.max(0, s.player.pc - 1);
        results.push({ activity: a, title: 'Move A Policy Motion', text: `Your motion on ${name.toLowerCase()} was defeated after a heated debate.`, gains: ['Political capital −1'] });
      }
    }
    if (a === 'floor') {
      const colleagues = Object.values(s.people).filter((p) => p.party === me.party && !p.isPlayer && p.kind === 'politician');
      const met = rng.shuffle([...colleagues]).slice(0, 8);
      for (const p of met) p.warmth = clamp(p.warmth + rng.int(4, 9), -100, 100);
      practise(s, 'networking', 1.2);
      s.player.pc += 3;
      s.player.factionInfluence = (s.player.factionInfluence ?? 10) + 1;
      results.push({ activity: a, title: 'Work The Delegates', text: `Breakfasts, drinks and quiet words. ${met.length} colleagues are warmer towards you.`, gains: [`${met.length} relationships up`, 'Political capital +3', 'Faction influence +1'] });
    }
    if (a === 'dinner') {
      const raised = Math.round((20000 + skill(s, 'fundraising') * 6000 + s.player.stats.recognition * 300) * rng.range(0.8, 1.3));
      s.player.money += raised;
      if (org) org.funds += Math.round(raised * 0.5);
      s.player.scandalRisk += 0.5;
      practise(s, 'fundraising', 1);
      results.push({ activity: a, title: 'Host A Fundraising Dinner', text: `A full room at $500 a head.`, gains: [`Campaign funds ${money(raised)}`, `Party funds ${money(Math.round(raised * 0.5))}`] });
    }
    if (a === 'media') {
      s.player.stats.recognition += 3;
      addVolunteers(s, 12);
      practise(s, 'media', 1);
      results.push({ activity: a, title: 'Work The Media Room', text: 'You were on every channel from the conference floor.', gains: ['Recognition +3', 'Volunteers +12'] });
    }
  }
  addHistory(me, c.date, `${c.invite === 'keynote' ? 'Gave the keynote address at' : 'Attended'} the ${c.name} in ${c.city}`);
  c.results = results;
}

export function conferenceInviteText(s: GameState, c: Conference) {
  const me = player(s);
  const when = fmtDate(c.date, { day: 'numeric', month: 'long', year: 'numeric' });
  if (c.invite === 'keynote') return `As leader, you will close the ${c.name} in ${c.city} (${when}) with the keynote address. The party, the press gallery and the donors will all be watching.`;
  if (c.invite === 'speaker') return `You are invited to speak at the ${c.name} in ${c.city} (${when}).${isMP(s) ? ' Delegates expect members of your standing to take part.' : ''}`;
  return `The ${c.name} is in ${c.city} (${when}). As a ${isMP(s) ? 'member' : 'party member'}, ${me.first}, you can attend as a delegate.`;
}
