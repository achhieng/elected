import { isDraft, original } from 'immer';
import { US_BIRTHPLACES } from '../data/names';
import { JUR } from './jur';
import { HERITAGE_NAMES, NEUTRAL_FIRST } from '../data/heritageNames';
import { CA_BIRTHPLACES } from '../data/names';
import { LAST, HERITAGES, RELIGIONS, BIRTHPLACES, OVERSEAS, OCCUPATIONS, DEGREES, UNIS_BY_STATE, TAFE_BY_STATE, DEGREE_FOR, NZ_UNIS, NZ_POLYTECHS } from '../data/names';
import { BELIEFS, FLAGSHIP, POLICY_BELIEFS, partyFlagship } from '../data/creator';
import type { Party } from '../data/parties';
import type { AvatarSpec, BeliefPick, GameState, Person, PersonKind, SkillId } from './types';
import type { Rng } from './rng';

export const AVATAR_COUNTS: Record<keyof AvatarSpec, number> = {
  skin: 12, head: 6, ears: 3, eyes: 12, eyeColor: 7, brows: 9, nose: 8, mouth: 11, hair: 41, hairColor: 14, facialHair: 19, glasses: 11, clothing: 34, hat: 12, accessory: 12, bg: 1, wrinkles: 4, grey: 5,
};
// hair styles: 0 bald, 1 buzz, 2 side part, 3 quiff, 4 short curls, 5 receding, 6 bob, 7 long straight,
// 8 long wavy, 9 bun, 10 ponytail, 11 pixie, 12 afro, 13 shoulder length, 14 slicked back, 15 flat top,
// 16 undercut, 17 comb-over, 18 mullet, 19 long curls, 20 locs, 21 box braids, 22 cornrows, 23 tousled,
// 24 top knot, 25 long bob, 26 mohawk, 27 curly mullet, 28 long mullet, 29 spiky mullet,
// 30 textured crop, 31 spiky fringe, 32 swept-back part, 33 classic part, 34 ivy league, 35 caesar,
// 36 wavy crop, 37 side fringe, 38 combed back, 39 brush up, 40 widow's peak

export function randomAvatar(rng: Rng, gender: string, age: number, heritage?: string, nice = false): AvatarSpec {
  // AI politicians look like ordinary politicians: conventional hair, suits, friendly faces
  const male = gender === 'Male';
  const darkHeritage = !!heritage && ['Aboriginal', 'Torres Strait Islander', 'South Sudanese', 'West African', 'Pacific Islander', 'Indian', 'Sri Lankan', 'Māori'].includes(heritage);
  const black = !!heritage && ['Aboriginal', 'Torres Strait Islander', 'South Sudanese', 'West African', 'Pacific Islander'].includes(heritage);
  const asian = !!heritage && ['Chinese', 'Vietnamese', 'Filipino', 'Korean', 'Japanese', 'Indonesian', 'Khmer', 'Cham'].includes(heritage);
  const skin = darkHeritage ? rng.pick([5, 6, 7, 8, 10, 11]) : asian ? rng.int(1, 3) : rng.pick([0, 1, 2, 3, 4, 9]);
  let hairColor = rng.weighted([0, 1, 2, 3, 4, 5, 10, 11], (c) => ({ 0: 3, 1: 4, 2: 4, 3: 1, 4: 0.4, 5: 1.6, 10: 0.4, 11: 1.6 })[c] ?? 1);
  if (darkHeritage || asian) hairColor = rng.pick([0, 0, 1]);
  // greying comes with age (kept separate from the natural colour, so it can carry on as the years pass)
  const grey = naturalGrey(rng, age);
  const maleHair = age > 55 && rng.chance(0.35) ? rng.pick([0, 5, 17]) : rng.pick(black ? [1, 1, 2, 12, 22, 4, 35, 39] : [1, 2, 2, 3, 5, 14, 15, 23, 4, 30, 33, 33, 34, 35, 36, 38, 39, 40]);
  const femaleHair = rng.pick(black ? [6, 12, 20, 21, 19, 13, 9] : [6, 6, 7, 7, 13, 13, 9, 11, 25, 25, 19, 10, 8]);
  const hair = gender === 'Non-binary' ? rng.pick([2, 6, 11, 13, 23]) : male ? maleHair : femaleHair;
  const lightEyes = !darkHeritage && !asian;
  return {
    skin,
    head: rng.pick([0, 0, 1, 2, 3, 4, 5]),
    ears: rng.pick([0, 1, 1]),
    eyes: rng.pick([0, 1, 1, 2, 5, 6, 8, 9]),
    eyeColor: lightEyes ? rng.weighted([0, 1, 2, 3, 4, 5], (c) => [4, 2, 2, 1.2, 2.5, 0.8][c]) : rng.pick([0, 1, 1]),
    brows: rng.pick([0, 1, 3, 8]),
    nose: rng.pick([0, 1, 2, 2, 5]),
    mouth: rng.pick([0, 0, 0, 2, 1, 8]),
    hair,
    hairColor,
    facialHair: male && rng.chance(0.22) ? rng.pick([1, 5, 5, 4, 2, 3]) : 0,
    glasses: rng.chance(age > 45 ? 0.35 : 0.15) ? rng.pick([1, 2, 3, 7, 8, 9]) : 0,
    clothing: male ? rng.pick([0, 0, 0, 0, 2, 2, 1, 8, 24, 25, 32, 32, 30]) : rng.pick([2, 22, 22, 1, 25, 23, 28, 28, 28, 29, 29, 30, 31, 31, 33, 33]),
    hat: 0,
    accessory: !male && rng.chance(0.25) ? rng.pick([2, 2, 9, 6]) : rng.chance(0.06) ? 7 : 0,
    bg: 0,
    wrinkles: naturalWrinkles(rng, age),
    grey,
    // a player's 'Surprise Me': a well-groomed, camera-ready face
    ...(nice
      ? {
          head: rng.pick([0, 1, 3]),
          eyes: rng.pick([1, 6, 9]),
          brows: rng.pick([0, 1, 3]),
          nose: rng.pick([0, 1, 4]),
          mouth: rng.pick([0, 3, 6, 6]),
          ears: 1,
          facialHair: male && rng.chance(0.15) ? rng.pick([1, 5]) : 0,
          glasses: rng.chance(0.12) ? rng.pick([1, 2, 7]) : 0,
          hair: gender === 'Non-binary' ? rng.pick([2, 11, 23, 30]) : male ? rng.pick(black ? [1, 12, 35, 39] : [2, 3, 23, 30, 32, 33, 34, 36, 38, 39]) : rng.pick(black ? [6, 12, 13, 19, 21] : [6, 7, 8, 13, 25, 10, 11]),
          clothing: male ? rng.pick([0, 0, 2, 32, 24]) : rng.pick([22, 28, 29, 31, 33, 2]),
          accessory: 0,
          wrinkles: Math.min(1, naturalWrinkles(rng, age)),
        }
      : {}),
  };
}

/** How grey a person of this age is likely to be (0 none … 4 white). */
export function naturalGrey(rng: Rng, age: number) {
  const g = (age - 38) / 9 + rng.normal(0, 0.8);
  return Math.max(0, Math.min(4, Math.round(g)));
}
/** How lined a face of this age is likely to be (0 none … 3 deeply lined). */
export function naturalWrinkles(rng: Rng, age: number) {
  const w = (age - 36) / 11 + rng.normal(0, 0.5);
  return Math.max(0, Math.min(3, Math.round(w)));
}
/** A birthday: hair greys and lines deepen, gradually and only ever one way. */
export function ageAvatar(rng: Rng, p: Person, age: number) {
  const a = p.avatar;
  if (!a) return;
  const g = naturalGrey(rng, age), w = naturalWrinkles(rng, age);
  if (g > (a.grey ?? 0) && rng.chance(0.35)) a.grey = (a.grey ?? 0) + 1;
  if (w > (a.wrinkles ?? 0) && rng.chance(0.35)) a.wrinkles = (a.wrinkles ?? 0) + 1;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function newId(state: Pick<GameState, 'idCounter'>, prefix = 'p') {
  state.idCounter++;
  return `${prefix}${state.idCounter}`;
}

export function partyBeliefs(rng: Rng, party: Party | undefined, factionId: string): BeliefPick[] {
  const fac = party?.factions.find((f) => f.id === factionId);
  const econ = fac?.econ ?? party?.econ ?? 0;
  const social = fac?.social ?? party?.social ?? 0;
  const picks: BeliefPick[] = [];
  let points = 40;
  // flagship beliefs: one or two of the party's, nearest to the faction first
  const flag = (party ? partyFlagship(party) : ['centrism'])
    .map((id) => FLAGSHIP.find((f) => f.id === id)!)
    .filter(Boolean)
    .map((f) => ({ f, d: Math.hypot(f.econ * 8 - econ, f.social * 8 - social) + rng.normal(0, 1.5) }))
    .sort((a, b) => a.d - b.d);
  for (const { f } of flag.slice(0, rng.int(1, 2))) {
    const st = rng.int(4, 8);
    picks.push({ id: f.id, strength: st });
    points -= st;
  }
  // policy beliefs: score by closeness to the ideology
  const scored = POLICY_BELIEFS.map((b) => ({ b, s: (b.econ * econ + b.social * social) / 10 + (b.econ * econ > 0 ? 0.3 : 0) + (b.social * social > 0 ? 0.3 : 0) + rng.normal(0, 0.35) }))
    .sort((a, b) => b.s - a.s);
  const want = picks.length + rng.int(4, 7);
  for (const { b } of scored) {
    if (picks.length >= want || points <= 0) break;
    if (picks.some((p) => b.conflicts?.includes(p.id) || BELIEFS.find((x) => x.id === p.id)?.conflicts?.includes(b.id))) continue;
    const st = Math.min(points, rng.int(2, 7));
    picks.push({ id: b.id, strength: st });
    points -= st;
  }
  return picks;
}

const POLITICAL_JOBS = ['Member of Parliament', 'Senator', 'Politician'];
/** A job held before entering parliament (older saves stored "Member of Parliament"). */
export function priorOccupation(p: Person) {
  if (!POLITICAL_JOBS.includes(p.occupation)) return p.occupation;
  let h = 0;
  for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pool = ['Political staffer', 'Union organiser', 'Lawyer', 'Small business owner', 'Ministerial adviser', 'Company director', 'Local councillor', 'Teacher', 'Electorate officer', 'Business executive'];
  return pool[h % pool.length];
}

/** Study in the state they grew up in, mostly; trades at TAFE; degrees that fit the job. */
export function educationFor(rng: Rng, st: string, occupation: string): string {
  const fit = DEGREE_FOR[occupation];
  const needsQual = !!fit;
  if (!needsQual && rng.chance(0.15)) return 'Left school after Year 12';
  const degree = fit ? rng.pick(fit) : rng.pick(DEGREES.filter((d) => !d.startsWith('Certificate') && !d.startsWith('Diploma') && d !== 'Bachelor of Medicine'));
  // New Zealand: its own universities, and trades at a polytechnic
  if (st === 'NZ' || JUR.id === 'nz') {
    if (/^(Certificate|Diploma of (Agriculture|Policing))/.test(degree)) return `${degree.replace(/^Certificate (?:I{1,3}|IV) in /, 'New Zealand Certificate in ').replace('Diploma of Policing', 'Certificate in Policing')}, ${degree === 'Diploma of Policing' ? 'Royal New Zealand Police College' : rng.pick(NZ_POLYTECHS)}`;
    return `${degree.replace('Bachelor of Medicine', 'Bachelor of Medicine and Bachelor of Surgery')}, ${rng.chance(0.93) ? rng.pick(NZ_UNIS) : rng.pick(['Australian National University', 'University of Sydney', 'University of Melbourne', 'University of Oxford'])}`;
  }
  if (/^(Certificate|Diploma of (Agriculture|Policing))/.test(degree)) return `${degree}, ${TAFE_BY_STATE[st] ?? 'TAFE NSW'}`;
  const home = UNIS_BY_STATE[st] ?? UNIS_BY_STATE.NSW;
  const r = rng.next();
  const uni = r < 0.9 ? rng.pick(home) : r < 0.98 ? rng.pick(['Australian National University', 'University of Melbourne', 'University of Sydney']) : rng.pick(Object.values(UNIS_BY_STATE).flat());
  return `${degree}, ${uni}`;
}

export interface GenOpts {
  party?: string;
  faction?: string;
  kind?: PersonKind;
  state?: string;
  minAge?: number;
  maxAge?: number;
  occupation?: string;
  year: number;
  quality?: number;
}

export function generatePerson(state: GameState, rng: Rng, o: GenOpts): Person {
  const g = rng.next();
  const gender: Person['gender'] = g < 0.47 ? 'Female' : g < 0.985 ? 'Male' : 'Non-binary';
  // family background first, then a name that fits it (second-generation Australians often have an English given name)
  // New Zealand: Pākehā, Māori, Pasifika and Asian New Zealanders; in a Māori electorate, mostly Māori
  const nzW: Record<string, number> = { 'New Zealander': 14, Māori: o.state === 'MAO' ? 60 : 4, 'Pacific Islander': 2, Chinese: 1.4, Indian: 1.4, English: 1.2, 'South African': 0.5, Filipino: 0.4, Korean: 0.3, Dutch: 0.4, 'Scottish-Australian': 0, 'Anglo-Australian': 0, 'Irish-Australian': 0, Aboriginal: 0, 'Torres Strait Islander': 0 };
  // the Māori electorates: the parties stand Māori candidates only
  // the United States: about 58% white, 19% Hispanic, 13% Black and 6% Asian American
  const usW: Record<string, number> = { 'Anglo-American': 40, 'Irish-Australian': 6, German: 5, Italian: 3.5, Polish: 1.5, Scandinavian: 1, Dutch: 0.5, French: 0.6, Greek: 0.4, Lebanese: 0.4, 'African American': 13, Hispanic: 18, Chinese: 1.5, Indian: 1.5, Korean: 0.6, Vietnamese: 0.6, Filipino: 1, Japanese: 0.3, Iranian: 0.2, 'West African': 0.3, Other: 0.4 };
  // Canada: English and French Canadians, First Nations and Métis, and Canadians of every background
  const caQc = JUR.canada && (o.state === 'QC' || (JUR.id === 'caprov' && JUR.code === 'QC'));
  const caW: Record<string, number> = { 'Anglo-American': caQc ? 1 : 22, 'Irish-Australian': caQc ? 0.5 : 5, 'Scottish-Australian': caQc ? 0.3 : 5, 'French-Canadian': caQc ? 70 : o.state === 'NB' ? 20 : 3, 'First Nations': 2.5, German: 2, Italian: caQc ? 2 : 3, Ukrainian: 2, Polish: 1, Dutch: 1, Portuguese: 1, Greek: 0.6, Lebanese: caQc ? 2 : 0.8, Chinese: caQc ? 1 : 4, Indian: caQc ? 0.5 : 4, Punjabi: caQc ? 0 : 3, Filipino: 1.5, Vietnamese: 0.6, Korean: 0.5, Iranian: 0.8, Hispanic: 1, 'West African': caQc ? 1.5 : 0.8, Haitian: caQc ? 2 : 0.2, 'African American': caQc ? 0 : 1, Pakistani: 1, Other: 0.5 };
  // the Nordic countries: mostly Norwegians, Swedes or Danes, with the larger immigrant communities
  const nordicW: Record<string, number> = JUR.nordic === 'no' ? { Norwegian: 80, Swedish: 1.5, Danish: 1, Pakistani: 2, Somali: 1.5, Polish: 2, Vietnamese: 0.6, Iranian: 0.8, Turkish: 0.5, Scandinavian: 1 } : JUR.nordic === 'se' ? { Swedish: 75, Norwegian: 0.8, Danish: 0.8, Scandinavian: 2, Iranian: 2, Turkish: 1.5, Lebanese: 1, Somali: 1.4, Polish: 1.2, Bosnian: 1, Serbian: 0.6, Croatian: 0.4, Afghan: 0.6 } : JUR.nordic === 'fi' ? { Finnish: 86, 'Finland-Swedish': 5, Swedish: 0.5, Somali: 0.8, Iranian: 0.4, Vietnamese: 0.3, Turkish: 0.3 } : JUR.nordic === 'kh' ? { Khmer: 92, Cham: 2.5, Chinese: 3, Vietnamese: 1 } : { Danish: 80, Swedish: 1, Norwegian: 1, Turkish: 2, Pakistani: 0.8, Lebanese: 0.8, Iranian: 0.6, Polish: 1.2, Somali: 0.6, German: 1, Bosnian: 0.5 };
  const heritage = JUR.id === 'nz' && o.state === 'MAO' ? 'Māori' : rng.weighted(HERITAGES, (h) => (JUR.nordic ? nordicW[h] ?? 0 : JUR.canada ? caW[h] ?? 0 : JUR.id === 'us' || JUR.id === 'usst' ? usW[h] ?? 0 : JUR.mmp ? nzW[h] ?? (HERITAGE_NAMES[h]?.weight ? 0.12 : 0) : HERITAGE_NAMES[h]?.weight ?? 0.5));
  const pool = HERITAGE_NAMES[heritage] ?? HERITAGE_NAMES['Anglo-Australian'];
  const anglo = HERITAGE_NAMES['Anglo-Australian'];
  const givenPool = (src: typeof pool) => (gender === 'Female' ? src.f : gender === 'Male' ? src.m : NEUTRAL_FIRST);
  const pickFirst = () => (pool.anglo && rng.chance(pool.anglo) ? rng.pick(givenPool(anglo)) : rng.pick(givenPool(pool)));
  const first = pickFirst();
  let last = rng.pick(pool.last);
  // avoid exact duplicate names among living people
  // (inside a game action the people are drafts: the check for a namesake reads the plain people the action began with)
  const known = isDraft(state.people) ? ((original(state.people) ?? state.people) as Record<string, Person>) : state.people;
  for (let i = 0; i < 6 && Object.values(known).some((p) => p.first === first && p.last === last); i++) last = rng.pick(pool.last.length > 6 ? pool.last : LAST);
  const age = rng.int(o.minAge ?? 32, o.maxAge ?? 68);
  // Victorian Council regions are in Victoria
  const st = o.state && /^(NMR|NEMR|SMR|SEMR|WMR|EVR|NVR|WVR)$/.test(o.state) ? 'VIC' : o.state ?? rng.pick(Object.keys(BIRTHPLACES));
  const overseas = !!pool.overseas && !['Anglo-Australian', 'Irish-Australian', 'Scottish-Australian', 'Aboriginal', 'Torres Strait Islander', 'Anglo-American', 'African American'].includes(heritage) && rng.chance(JUR.id === 'us' || JUR.id === 'usst' ? 0.25 : 0.45);
  // New Zealanders are born in New Zealand towns (list MPs and the Māori electorates included)
  const NZ_TOWNS = ['Auckland', 'Wellington', 'Christchurch', 'Hamilton', 'Tauranga', 'Dunedin', 'Palmerston North', 'Napier', 'Nelson', 'Rotorua', 'New Plymouth', 'Whangārei', 'Invercargill', 'Whanganui', 'Gisborne', 'Timaru', 'Blenheim', 'Masterton', 'Kaitaia', 'Ōpōtiki'];
  const nz = ['NI', 'SI', 'MAO', 'LIST', 'NZ'].includes(st) || JUR.id === 'nz';
  const usSt = JUR.id === 'us' || JUR.id === 'usst' ? (US_BIRTHPLACES[st] ? st : rng.pick(Object.keys(US_BIRTHPLACES))) : '';
  const caSt = JUR.canada ? (CA_BIRTHPLACES[o.state ?? ''] ? o.state! : JUR.id === 'caprov' ? JUR.code : rng.pick(['ON', 'ON', 'ON', 'QC', 'QC', 'BC', 'AB', 'MB', 'SK', 'NS', 'NB', 'NL', 'PE'])) : '';
  const NORDIC_TOWNS: Record<string, string[]> = {
    no: ['Oslo', 'Bergen', 'Trondheim', 'Stavanger', 'Kristiansand', 'Drammen', 'Tromsø', 'Bodø', 'Ålesund', 'Lillehammer', 'Hamar', 'Fredrikstad', 'Skien', 'Molde', 'Harstad', 'Alta'],
    se: ['Stockholm', 'Gothenburg', 'Malmö', 'Uppsala', 'Västerås', 'Örebro', 'Linköping', 'Umeå', 'Luleå', 'Jönköping', 'Växjö', 'Karlstad', 'Sundsvall', 'Gävle', 'Kalmar', 'Visby'],
    fi: ['Helsinki', 'Espoo', 'Tampere', 'Vantaa', 'Oulu', 'Turku', 'Jyväskylä', 'Kuopio', 'Lahti', 'Pori', 'Joensuu', 'Lappeenranta', 'Vaasa', 'Rovaniemi', 'Seinäjoki', 'Kotka'],
    kh: ['Phnom Penh', 'Battambang', 'Siem Reap', 'Kampong Cham', 'Takeo', 'Prey Veng', 'Kandal', 'Kampot', 'Svay Rieng', 'Kampong Thom', 'Pursat', 'Kratie', 'Sihanoukville', 'Kampong Speu', 'Kampong Chhnang', 'Banteay Meanchey'],
    dk: ['Copenhagen', 'Aarhus', 'Odense', 'Aalborg', 'Esbjerg', 'Randers', 'Kolding', 'Horsens', 'Vejle', 'Roskilde', 'Herning', 'Silkeborg', 'Næstved', 'Viborg', 'Rønne', 'Svendborg'],
  };
  const birthplace = JUR.nordic && !(overseas && pool.overseas && rng.chance(0.5) && !['Norwegian', 'Swedish', 'Danish', 'Finnish', 'Finland-Swedish', 'Khmer', 'Cham'].includes(heritage)) ? `${rng.pick(NORDIC_TOWNS[JUR.nordic])}, ${JUR.name}` : JUR.canada && !(overseas && pool.overseas && rng.chance(0.6)) ? `${rng.pick(CA_BIRTHPLACES[caSt])}, ${caSt}` : (JUR.id === 'us' || JUR.id === 'usst') && !(overseas && pool.overseas) ? `${rng.pick(US_BIRTHPLACES[usSt])}, ${usSt}` : overseas && !(nz && rng.chance(0.4)) ? rng.pick(pool.overseas ?? OVERSEAS) : nz ? `${rng.pick(NZ_TOWNS)}, New Zealand` : `${rng.pick(BIRTHPLACES[st] ?? BIRTHPLACES.NSW)}, ${st}`;
  const party = o.party ?? '';
  const p = state.parties[party];
  const faction = o.faction ?? (p && p.factions.length ? rng.weighted(p.factions, (f) => f.share).id : '');
  const skills: Partial<Record<SkillId, number>> = {};
  const base = o.quality ?? rng.range(3, 7);
  for (const s of ['persuasion', 'oration', 'debate', 'charisma', 'intelligence', 'networking', 'economics', 'empathy', 'darkArts', 'management', 'media'] as SkillId[]) {
    skills[s] = Math.max(0, Math.min(10, Math.round(base + rng.normal(0, 1.8))));
  }
  const languages = JUR.nordic === 'kh' ? ['Khmer (native)', ...(rng.chance(0.5) ? ['English (conversational)'] : []), ...(rng.chance(0.15) ? ['French (conversational)'] : [])] : JUR.nordic === 'fi' ? (heritage === 'Finland-Swedish' ? ['Swedish (native)', 'Finnish (fluent)', 'English (fluent)'] : ['Finnish (native)', 'English (fluent)', ...(rng.chance(0.4) ? ['Swedish (conversational)'] : [])]) : JUR.nordic ? [`${JUR.nordic === 'no' ? 'Norwegian' : JUR.nordic === 'se' ? 'Swedish' : 'Danish'} (native)`, 'English (fluent)'] : heritage === 'French-Canadian' ? ['French (native)', 'English (fluent)'] : ['English (native)'];
  if (JUR.canada && heritage !== 'French-Canadian' && rng.chance(caQc ? 0.9 : 0.3)) languages.push(caQc ? 'French (fluent)' : 'French (conversational)');
  if (pool.languages && rng.chance(overseas ? 0.85 : 0.5)) {
    const l = rng.pick(pool.languages);
    languages.push(overseas ? l : l.replace('(fluent)', '(conversational)'));
  }
  if (rng.chance(0.12)) languages.push(rng.pick(['French (basic)', 'Japanese (basic)', 'Bahasa Indonesia (basic)', 'Spanish (basic)', 'German (basic)']));
  const occupation = o.occupation ?? rng.pick(OCCUPATIONS);
  const person: Person = {
    id: newId(state),
    first,
    last,
    gender,
    born: o.year - age,
    bornDay: `${rng.int(1, 28)} ${rng.pick(MONTHS)}`,
    birthplace,
    heritage,
    religion: JUR.id === 'us' || JUR.id === 'usst'
      ? rng.weighted(RELIGIONS, (r) => ({ 'No religion': 6, Catholic: 5, Baptist: 4, Evangelical: 4, Methodist: 2, Pentecostal: 1.5, Presbyterian: 1, Anglican: 0.8, 'Latter-day Saint': 0.8, Jewish: 0.9, Muslim: 0.5, Hindu: 0.4, Buddhist: 0.3, 'Spiritual but not religious': 1 } as Record<string, number>)[r] ?? 0)
      : rng.weighted(RELIGIONS, (r) => (r === 'No religion' ? 8 : r === 'Catholic' ? 5 : r === 'Anglican' ? 3 : r === 'Prefer not to say' ? 0.5 : ['Baptist', 'Methodist', 'Latter-day Saint', 'Evangelical'].includes(r) ? 0.1 : 1)),
    party,
    faction,
    kind: o.kind ?? 'politician',
    occupation,
    education: educationFor(rng, nz ? 'NZ' : st, occupation),
    skills,
    beliefs: p ? partyBeliefs(rng, p, faction) : [],
    avatar: randomAvatar(rng, gender, age, heritage),
    history: [],
    controversies: [],
    languages,
    warmth: Math.round(rng.normal(0, 12)),
    ambition: rng.int(1, 10),
    alive: true,
    retired: false,
    quality: Math.max(1, Math.min(10, Math.round(base + rng.normal(0, 1.2)))),
  };
  state.people[person.id] = person;
  return person;
}

export function fullName(p?: Person) {
  return p ? `${p.first} ${p.last}` : 'Unknown';
}

export function ageOf(p: Person, date: string) {
  return new Date(date).getFullYear() - p.born;
}

export function addHistory(p: Person, date: string, text: string) {
  p.history.push({ date, text });
}

/** Tone down unusual looks on AI characters from older saves. */
export function normaliseAvatar(a: AvatarSpec): AvatarSpec {
  const map = (v: number, m: Record<number, number>) => (v in m ? m[v] : v);
  return {
    ...a,
    head: map(a.head, { 2: 0 }),
    eyes: map(a.eyes, { 3: 1, 4: 1, 5: 2 }),
    brows: map(a.brows, { 2: 0, 4: 1 }),
    mouth: map(a.mouth, { 3: 0, 4: 0, 5: 2 }),
    hair: map(a.hair, { 4: 2, 8: 7, 10: 9, 12: 13 }),
    hairColor: map(a.hairColor, { 8: 5, 9: 1 }),
    facialHair: map(a.facialHair, { 2: 5, 3: 5 }),
    clothing: map(a.clothing, { 3: 0, 4: 2, 5: 0, 6: 2 }),
    accessory: map(a.accessory, { 1: 0, 3: 0, 4: 0 }),
  };
}
