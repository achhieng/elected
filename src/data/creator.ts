import type { SkillId, Stats } from '../engine/types';

export interface Background {
  id: string;
  title: string;
  text: string;
  stats?: Partial<Stats>;
  skills?: Partial<Record<SkillId, number>>;
  money?: number;
  languages?: string[];
  traits?: string[];
  freePoints?: number;
  partyBonus?: { parties: string[]; stats: Partial<Stats> };
  requires?: { maxAge?: number; minAge?: number; parties?: string[] };
  excludes?: string[];
  chips: string[];
  flags?: string[];
}

export const BACKGROUNDS: Background[] = [
  { id: 'battler', title: 'Battler', text: 'Grew up doing it tough at the end of the train line. Voters see one of their own.', stats: { popularity: 10, localPopularity: 10 }, chips: ['+10 Popularity', '+10 Local Popularity'], excludes: ['sandstone'] },
  { id: 'union', title: 'Union Organiser', text: 'Years organising worksites: a loyal grassroots network and a very loud voice.', stats: { discipline: 5 }, partyBonus: { parties: ['ALP', 'GRN'], stats: { partyLoyalty: 15 } }, skills: { networking: 1 }, chips: ['+5 Discipline', '+15 Party Loyalty (Labor/Greens)', '+1 Networking'] },
  { id: 'adf', title: 'Army Veteran', text: 'Served overseas; came home with a straight back and no patience for waffle.', stats: { discipline: 10, integrity: 5 }, chips: ['+10 Discipline', '+5 Integrity'], requires: { minAge: 24 } },
  { id: 'tradie', title: 'Business Owner', text: 'Started with a ute and a toolbox. Now 30 staff and strong views on payroll tax.', skills: { economics: 2 }, money: 250000, chips: ['+2 Economics', '+$250k Money'] },
  { id: 'realityTv', title: 'Reality TV Star', text: 'Came fourth on a renovation show. The judges hated your tiling; the public did not.', stats: { recognition: 10, popularity: 5, integrity: -2 }, chips: ['+10 Recognition', '+5 Popularity', '−2 Integrity'], excludes: ['panel'] },
  { id: 'panel', title: 'Panel Comedian', text: 'A fixture on a late-night news panel. Quick with a one-liner, slow with a costing.', stats: { popularity: 10, recognition: 10 }, skills: { darkArts: 2 }, chips: ['+10 Popularity', '+10 Recognition', '+2 Dark Arts'], excludes: ['realityTv'] },
  { id: 'journo', title: 'Journalist', text: 'A decade in the press gallery. You know where the bodies are buried.', stats: { recognition: 5 }, skills: { darkArts: 2, media: 2 }, chips: ['+5 Recognition', '+2 Dark Arts', '+2 Media'], traits: ['mediaContacts'] },
  { id: 'staffer', title: 'Political Staffer', text: "Straight out of a minister's office. No campaigner, but you can recite the budget papers.", skills: { intelligence: 3, economics: 2, charisma: -1 }, chips: ['+3 Intelligence', '+2 Economics', '−1 Charisma', 'Max age 35'], requires: { maxAge: 35 } },
  { id: 'farmer', title: 'Farmer', text: 'Third generation on the land: droughts, floods, mice plagues and the bank manager.', stats: { ruralPopularity: 15, integrity: 5 }, partyBonus: { parties: ['NAT', 'LNP'], stats: { partyLoyalty: 10 } }, chips: ['+15 Rural Popularity', '+5 Integrity', 'Nationals bonus'] },
  { id: 'fifo', title: 'Miner', text: 'Two weeks on, one off in the Pilbara. You know the price of a flight home.', stats: { popularity: 4 }, money: 80000, traits: ['mining'], chips: ['+10 Popularity in mining seats', '+$80k Money'] },
  { id: 'lifesaver', title: 'Lifesaver', text: 'Red and yellow cap, countless rescues, and a jawline made for sunrise photos.', stats: { popularity: 5, recognition: 5 }, skills: { charisma: 1, stamina: 1 }, chips: ['+5 Popularity', '+5 Recognition', '+1 Charisma', '+1 Stamina'] },
  { id: 'footy', title: 'Club President', text: 'Ran the local footy club through three premierships and one canteen-float scandal.', stats: { localPopularity: 10 }, skills: { networking: 3 }, chips: ['+10 Local Popularity', '+3 Networking'] },
  { id: 'sandstone', title: 'Old Money', text: 'Private school, sandstone uni, an old school tie and a trust fund that helps.', stats: { popularity: -5 }, skills: { charisma: 2, networking: 5 }, money: 100000, chips: ['+2 Charisma', '+5 Networking', '+$100k Money', '−5 Popularity with working-class voters'], excludes: ['battler'] },
  { id: 'dynasty', title: 'Political Dynasty', text: 'A parent held this seat for 20 years. Heir apparent, or nepo baby?', stats: { experience: 10 }, skills: { networking: 2 }, chips: ['+10 Experience', '+2 Networking', 'Scandal risk if compared to parent'], flags: ['dynasty'] },
  { id: 'talkback', title: 'Radio Host', text: 'Years of hot morning talkback. Strong opinions on everything, especially roundabouts.', stats: { recognition: 10, integrity: -3 }, skills: { oration: 2, darkArts: 2 }, chips: ['+10 Recognition', '+2 Oration', '+2 Dark Arts', '−3 Integrity'] },
  { id: 'gp', title: 'Country Doctor', text: 'The only GP for 200 kilometres. The whole town has trusted you with something.', stats: { integrity: 5, localPopularity: 5 }, skills: { empathy: 2 }, chips: ['+5 Integrity', '+2 Empathy', '+5 Local Popularity'] },
  { id: 'barrister', title: 'Barrister', text: 'Devastating in cross-examination, with an hourly rate that made the Treasurer blush.', skills: { debate: 3, intelligence: 2 }, money: 150000, chips: ['+3 Debate', '+2 Intelligence', '+$150k Money'] },
  { id: 'community', title: 'Community Campaigner', text: 'Ran a kitchen-table integrity campaign and found a thousand volunteers.', stats: { localPopularity: 10, integrity: 5 }, traits: ['volunteerArmy'], chips: ['+10 Local Popularity', '+5 Integrity', 'Volunteer bonus'] },
  { id: 'nimby', title: 'NIMBY Councillor', text: 'The councillor against every development. Loved by the cul-de-sac, loathed by renters.', stats: { localPopularity: 20, popularity: -5 }, traits: ['nimby'], chips: ['+20 Local Popularity', '−5 Popularity', 'NIMBYism trait'], excludes: ['yimby'] },
  { id: 'yimby', title: 'YIMBY Advocate', text: 'Built a following arguing for apartments near stations, one viral thread at a time.', stats: { popularity: 5, localPopularity: -5 }, traits: ['yimby'], chips: ['+5 Popularity with renters and young voters', '−5 Local Popularity'], excludes: ['nimby'] },
  { id: 'jakarta', title: 'Trade Negotiator', text: 'Years negotiating trade deals in Jakarta. Your Bahasa beats your golf.', skills: { networking: 2 }, languages: ['Bahasa Indonesia (conversational)'], chips: ['Bahasa Indonesia (conversational)', '+2 Networking'] },
  { id: 'migrant', title: 'Migrant Family', text: 'Parents ran a corner shop seven days a week; you were first in the family at uni.', stats: { popularity: 5, localPopularity: 5 }, traits: ['multicultural'], chips: ['+5 Popularity', '+5 Local Popularity in multicultural seats'] },
  { id: 'sizzle', title: 'Sizzle Legend', text: 'Every weekend outside the hardware store with the tongs. Onions under the sausage.', stats: { popularity: 5 }, skills: { empathy: 1 }, chips: ['+5 Popularity', '+1 Empathy'] },
  { id: 'crypto', title: 'Crypto Trader', text: 'Bought early and sold at exactly the right time. Once.', stats: { integrity: -5 }, money: 500000, flags: ['cryptoScandal'], chips: ['+$500k Money', '−5 Integrity', 'Adds a later scandal event'] },
];

/** New Zealand versions of the backgrounds that only make sense in Australia. */
const NZ_BACKGROUND: Record<string, Partial<Background>> = {
  farmer: { text: 'Third generation on the land: droughts, floods, Gabrielle and the bank manager.', partyBonus: { parties: ['LIB'], stats: { partyLoyalty: 10 } }, chips: ['+15 Rural Popularity', '+5 Integrity', 'National bonus'] },
  fifo: { text: 'Two weeks on in the Pilbara, one week home in Greymouth. You know the price of the flight.' },
  lifesaver: { text: 'Red and yellow cap, countless rescues at Piha, and a jawline made for sunrise photos.' },
  footy: { text: 'Ran the local rugby club through three titles and one clubrooms bar-float scandal.' },
  sandstone: { text: 'Private school, varsity, an old school tie and a family trust that helps.' },
  sizzle: { text: 'Every weekend outside the hardware store with the tongs. White bread, tomato sauce.' },
  gp: { text: 'The only GP for 200 kilometres of back-country road. The whole town has trusted you with something.' },
};
const US_BACKGROUND: Record<string, Partial<Background>> = {
  battler: { text: 'Grew up in a trailer park at the edge of town. Voters see one of their own.' },
  union: { title: 'Union Organizer', text: 'Years organizing warehouses and auto plants: a loyal grassroots network and a very long memory.' },
  adf: { title: 'Marine Veteran', text: 'Two tours overseas; came home with a straight back and no patience for waffle.' },
  tradie: { text: 'Started with a pickup and a toolbox. Now 30 staff and strong views on regulation.' },
  realityTv: { text: 'Came fourth on a home-makeover show. The judges hated your tiling; America loved you.' },
  panel: { title: 'Late-Night Comedian', text: 'A fixture on a late-night show. Quick with a one-liner, slow with a policy.' },
  journo: { text: 'A decade in the White House press corps. You know where the bodies are buried.' },
  staffer: { title: 'Hill Staffer', text: 'Straight out of a senator’s office. No campaigner, but you can read a whip count.' },
  farmer: { text: 'Fourth generation on the farm: droughts, floods, tariffs and the bank.' },
  fifo: { title: 'Oil Field Worker', text: 'Two weeks on the rigs in the Permian Basin, one week home. You know the price of gas.' },
  lifesaver: { title: 'Firefighter', text: 'Twenty years on the engine, from house fires to the wildfire line.' },
  footy: { title: 'High School Coach', text: 'Took the varsity team to three state titles. Friday nights belong to you.' },
  sandstone: { text: 'Prep school, the Ivy League, a family name on a library and a trust fund that helps.' },
  talkback: { title: 'Talk Radio Host', text: 'Years of drive-time talk radio. Strong opinions on everything, especially the deep state.' },
  gp: { title: 'Country Doctor', text: 'The only doctor for a hundred miles of county road. The whole town has trusted you with something.' },
  barrister: { title: 'Trial Lawyer', text: 'Devastating in front of a jury, with a contingency fee that made the papers.' },
  nimby: { text: 'The councilmember against every development. Loved by the cul-de-sac, hated by renters.' },
  jakarta: { text: 'Years negotiating trade deals in Geneva and Beijing. Your Mandarin beats your small talk.' },
  migrant: { title: 'Immigrant Family', text: 'Parents ran a bodega seven days a week; you were first in the family to go to college.' },
  sizzle: { title: 'Pancake Breakfast Legend', text: 'Every Saturday at the fire hall with the griddle. Everyone knows your face.' },
};
const CA_BACKGROUND: Record<string, Partial<Background>> = {
  tradie: { text: 'Started with a pickup and a toolbox. Now 30 staff and strong views on payroll taxes.' },
  journo: { text: 'A decade in the Parliamentary Press Gallery. You know where the bodies are buried.' },
  farmer: { text: 'Fourth generation on the land: droughts, hail, grain prices and the bank manager.', partyBonus: { parties: ['LIB'], stats: { partyLoyalty: 10 } }, chips: ['+15 Rural Popularity', '+5 Integrity', 'Conservative bonus'] },
  fifo: { title: 'Oil Sands Worker', text: 'Two weeks on at Fort McMurray, one week home. You know the price of the flight.' },
  lifesaver: { title: 'Ski Patroller', text: 'Red jacket, countless rescues, and a jawline made for the tourism brochure.' },
  footy: { title: 'Hockey Coach', text: 'Ran the minor hockey association through three championships and one 50/50-draw scandal.' },
  sandstone: { text: 'Private school, an old university, a family cottage in Muskoka and a trust fund that helps.' },
  barrister: { title: 'Trial Lawyer', text: 'Devastating in cross-examination, with an hourly rate that made the finance minister blush.' },
  sizzle: { title: 'Pancake Breakfast Legend', text: 'Every Stampede and every Canada Day at the griddle. Everyone knows your face.' },
  jakarta: { text: 'Years negotiating trade deals in Washington and Brussels. Your French beats your golf.', languages: ['French (conversational)'] },
};
/** The Nordic countries: the same lives, lived by a fjord, a forest lake or a flat green island. */
const NORDIC_BACKGROUND = (jur: string): Record<string, Partial<Background>> => {
  const farm = ({ no: 'SP', se: 'CEN', dk: 'LIB', fi: 'KESK' } as Record<string, string>)[jur];
  const work: Partial<Background> =
    jur === 'no' ? { title: 'Oil Worker', text: 'Two weeks on a North Sea platform, four weeks off. You know the price of a helicopter seat.' }
    : jur === 'se' ? { title: 'Miner', text: 'Shifts a kilometre underground at Kiruna. You know what the north gives the rest of the country.' }
    : jur === 'dk' ? { title: 'Offshore Wind Technician', text: 'Two weeks out among the turbines off Esbjerg, two weeks home. You know what the wind is worth.' }
    : { title: 'Paper Mill Worker', text: 'Twenty years on the machine until the mill closed. You know what a town loses.' };
  const sausage = jur === 'dk' ? 'Pølsevogn Legend' : jur === 'se' ? 'Korv Kiosk Legend' : jur === 'fi' ? 'Makkara Legend' : 'Pølse Legend';
  const sport = jur === 'fi' ? 'ice hockey club' : jur === 'dk' ? 'handball club' : 'football club';
  return {
    battler: { text: 'Grew up in a tower block at the end of the metro line. Voters see one of their own.' },
    adf: { text: 'Served abroad with the UN and NATO; came home with a straight back and no patience for waffle.' },
    tradie: { text: 'Started with a van and a toolbox. Now 30 staff and strong views on employers’ contributions.' },
    journo: { text: 'A decade as a parliamentary correspondent. You know where the bodies are buried.' },
    farmer: { text: 'Third generation on the land: wet summers, milk prices, wolves and the bank manager.', partyBonus: { parties: [farm], stats: { partyLoyalty: 10 } }, chips: ['+15 Rural Popularity', '+5 Integrity', 'Farmers’ party bonus'] },
    fifo: work,
    lifesaver: { title: 'Sea Rescue Volunteer', text: 'Orange survival suit, countless call-outs, and a jawline made for the local paper.' },
    footy: { text: `Ran the local ${sport} through three promotions and one kiosk-float scandal.` },
    sandstone: { text: 'Private school, the old university, a family name and a trust fund that helps.' },
    talkback: { text: 'Years of morning phone-in radio. Strong opinions on everything, especially roundabouts.' },
    gp: { title: 'District Doctor', text: 'The only doctor for a whole valley of scattered farms. Everyone has trusted you with something.' },
    barrister: { title: 'Defence Lawyer', text: 'Devastating in cross-examination, with an hourly rate that made the finance minister blush.' },
    jakarta: { text: 'Years negotiating in Brussels and Geneva. Your French beats your golf.', languages: ['French (conversational)'] },
    migrant: { text: 'Parents ran a corner kiosk seven days a week; you were first in the family at university.' },
    sizzle: { title: sausage, text: 'Every weekend outside the hardware store with the tongs. Fried onions, no questions.' },
  };
};
const KH_BACKGROUND: Record<string, Partial<Background>> = {
  battler: { title: 'Village Child', text: 'Grew up in a wooden house on stilts in a rice village. Voters see one of their own.' },
  union: { title: 'Garment Union Organiser', text: 'Years organising the garment factories on Veng Sreng Boulevard: a loyal network, a loud voice and a police file.' },
  adf: { text: 'Served in the armed forces and on UN peacekeeping missions; came home with a straight back and no patience for waffle.' },
  tradie: { text: 'Started with a motorbike and a toolbox. Now 30 staff and strong views on unofficial fees.' },
  panel: { title: 'Television Comedian', text: 'A fixture of the weekend comedy shows. Quick with a one-liner, careful about whom it is aimed at.' },
  journo: { text: 'A decade at an independent newspaper, until it was closed. You know where the bodies are buried.' },
  staffer: { text: 'Straight out of a ministry’s cabinet office. No campaigner, but you can recite the budget law.' },
  farmer: { text: 'Third generation in the rice fields: droughts, floods, falling prices and the microfinance lender.', partyBonus: undefined, chips: ['+15 Rural Popularity', '+5 Integrity'] },
  fifo: { title: 'Migrant Worker', text: 'Years on building sites in Thailand and factories in Korea. You know what a remittance is worth.' },
  lifesaver: { title: 'Former Monk', text: 'Years in the saffron robe at the village pagoda. People still bring you their troubles.' },
  footy: { title: 'Pagoda Committee Chair', text: 'Ran the commune football club and the pagoda committee through three festivals and one donation-box scandal.' },
  sandstone: { text: 'An international school, a degree abroad, a family name and land that helps.' },
  talkback: { text: 'Years of call-in radio, until the licence was pulled. Strong opinions on everything.' },
  gp: { title: 'District Doctor', text: 'The only doctor at the district health centre. The whole district has trusted you with something.' },
  barrister: { title: 'Human Rights Lawyer', text: 'Defended land activists and trade unionists in courts that had already decided.' },
  nimby: { title: 'Commune Councillor', text: 'The councillor against every land concession. Loved by the village, loathed by the developers.' },
  yimby: { title: 'City Planner', text: 'Built a following arguing for drains, pavements and flats near the markets, one viral post at a time.' },
  jakarta: { text: 'Years at the ASEAN Secretariat in Jakarta. Your Bahasa beats your golf.' },
  migrant: { title: 'Returnee', text: 'Grew up in Long Beach after the refugee camps; came home with a degree and an accent.' },
  sizzle: { title: 'Noodle Stall Legend', text: 'Every morning at the market with the kuy teav pot. Everyone knows your face.' },
};
/** The background stories as they read in the given jurisdiction. */
export function backgroundsFor(jur: string): Background[] {
  const over = jur === 'us' || jur === 'usst' ? US_BACKGROUND : jur === 'nz' ? NZ_BACKGROUND : jur === 'ca' || jur === 'caprov' ? CA_BACKGROUND : jur === 'kh' ? KH_BACKGROUND : jur === 'no' || jur === 'se' || jur === 'dk' || jur === 'fi' ? NORDIC_BACKGROUND(jur) : undefined;
  if (!over) return BACKGROUNDS;
  return BACKGROUNDS.map((b) => (over[b.id] ? { ...b, ...over[b.id] } : b));
}

export const SKILLS: { id: SkillId; name: string; affects: string }[] = [
  { id: 'persuasion', name: 'Persuasion', affects: 'Winning over crossbenchers, preference deals, convincing caucus in spills' },
  { id: 'oration', name: 'Oration', affects: 'Rally effectiveness, speeches in Parliament, election-night speech reception' },
  { id: 'debate', name: 'Debate', affects: "Leaders' debates, Question Time, media interview mini-games" },
  { id: 'charisma', name: 'Charisma', affects: 'Base popularity growth, TV and social media impact, door-knocking conversion' },
  { id: 'intelligence', name: 'Intelligence', affects: 'Policy quality, costing accuracy, spotting traps in briefings' },
  { id: 'networking', name: 'Networking', affects: 'Preselection support, donor access, endorsements, factional deals' },
  { id: 'economics', name: 'Economics', affects: 'Budget outcomes, economic credibility polling, Treasury portfolio performance' },
  { id: 'empathy', name: 'Empathy', affects: 'Community events, disaster responses, regional and multicultural outreach' },
  { id: 'history', name: 'History', affects: 'Avoiding gaffes on national days and anniversaries, constitutional debates' },
  { id: 'darkArts', name: 'Dark Arts', affects: 'Leaks, backgrounding journalists, numbers in spills, opposition research; raises scandal risk' },
  { id: 'management', name: 'Management', affects: 'Running ministries and campaigns, staff efficiency, volunteer output' },
  { id: 'fundraising', name: 'Fundraising', affects: 'Size of fundraisers, donor retention' },
  { id: 'media', name: 'Media', affects: 'Press conference outcomes, controlling the news cycle' },
  { id: 'stamina', name: 'Stamina', affects: 'Energy recovery, actions per campaign week, barnstorming tour length' },
];

export const SKILL_BUDGET = 44;

export interface Belief {
  id: string;
  name: string;
  cat: 'Flagship' | 'Economy' | 'Society' | 'Environment' | 'Federation & Constitution' | 'Foreign Policy & Defence' | 'Industry' | 'Other';
  econ: number; // per strength point direction (-1 left .. +1 right)
  social: number; // -1 progressive .. +1 conservative
  env: number; // -1 pro-environment .. +1 pro-development
  central: number; // -1 federalist .. +1 centralist
  conflicts?: string[];
  issue?: string;
  stance?: number;
}

const b = (id: string, name: string, cat: Belief['cat'], econ: number, social: number, env: number, central: number, conflicts: string[] = [], issue?: string, stance?: number): Belief => ({ id, name, cat, econ, social, env, central, conflicts, issue, stance });

/** Flagship beliefs: the ideologies a politician or party is built around. */
const LEFT = ['communism', 'socialism', 'demSocialism', 'lwPopulism'];
const RIGHT = ['liberalism', 'libConservatism', 'conservatism', 'natConservatism', 'rwPopulism', 'nationalism'];
const fl = (id: string, name: string, econ: number, social: number, env: number, central: number, conflicts: string[] = []) => b(id, name, 'Flagship', econ, social, env, central, conflicts);
export const FLAGSHIP: Belief[] = [
  fl('communism', 'Communism', -1, -0.3, -0.2, 1, [...RIGHT, 'centrism', 'socialDemocracy']),
  fl('socialism', 'Socialism', -0.9, -0.4, -0.3, 0.6, [...RIGHT, 'centrism']),
  fl('lwPopulism', 'Left-Wing Populism', -0.7, -0.1, -0.1, 0.3, [...RIGHT, 'centrism', 'rwPopulism']),
  fl('demSocialism', 'Democratic Socialism', -0.8, -0.6, -0.5, 0.4, RIGHT),
  fl('tradeUnionism', 'Trade Unionism', -0.7, 0, 0, 0.2, ['liberalism', 'libConservatism']),
  fl('environmentalism', 'Environmentalism', -0.3, -0.5, -1, 0.2, []),
  fl('socialDemocracy', 'Social Democracy', -0.5, -0.4, -0.3, 0.3, ['communism', 'natConservatism', 'rwPopulism', 'nationalism']),
  fl('centrism', 'Centrism', 0, 0, 0, 0, ['communism', 'socialism', 'lwPopulism', 'rwPopulism']),
  fl('liberalism', 'Liberalism', 0.6, -0.5, 0.1, -0.2, [...LEFT, 'tradeUnionism', 'nationalism']),
  fl('libConservatism', 'Liberal Conservatism', 0.7, 0.3, 0.2, -0.1, [...LEFT, 'tradeUnionism']),
  fl('conservatism', 'Conservatism', 0.5, 0.8, 0.4, 0, LEFT),
  fl('natConservatism', 'National Conservatism', 0.3, 1, 0.5, 0.1, [...LEFT, 'socialDemocracy']),
  fl('rwPopulism', 'Right-Wing Populism', 0.1, 0.9, 0.5, 0, [...LEFT, 'centrism', 'socialDemocracy']),
  fl('nationalism', 'Nationalism', 0.1, 0.9, 0.3, 0.4, [...LEFT, 'liberalism', 'socialDemocracy']),
];
export const FLAGSHIP_LIMIT = 3;

/** Policy beliefs: positions on specific questions. */
export const POLICY_BELIEFS: Belief[] = [
  b('republic', 'Republicanism', 'Federation & Constitution', 0, -0.6, 0, 0.3, ['monarchy']),
  b('monarchy', 'Constitutional Monarchy', 'Federation & Constitution', 0.2, 0.8, 0, 0, ['republic']),
  b('treaty', 'Treaty & Voice Support', 'Federation & Constitution', -0.2, -0.8, 0, 0.2),
  b('federalism', "Federalism / States' Rights", 'Federation & Constitution', 0.3, 0.3, 0.1, -1, ['centralism']),
  b('centralism', 'Centralism', 'Federation & Constitution', -0.3, -0.1, 0, 1, ['federalism']),
  b('medicare', 'Medicare Expansion', 'Society', -0.8, -0.3, 0, 0.4, ['privateHealth'], 'health', 1),
  b('privateHealth', 'Private Health Support', 'Society', 0.8, 0.2, 0, -0.2, ['medicare'], 'health', -0.5),
  b('negGearing', 'Negative Gearing Reform', 'Economy', -0.8, -0.2, 0, 0.2, [], 'housing', 0.8),
  b('yimby', 'Housing Supply (YIMBY)', 'Economy', 0.2, -0.3, 0.4, 0.3, ['nimbyism'], 'housing', 1),
  b('nimbyism', 'NIMBYism', 'Other', 0.1, 0.5, -0.3, -0.5, ['yimby'], 'housing', -0.6),
  b('publicOwnership', 'Public Ownership', 'Economy', -1, 0, 0, 0.5, ['privatisation']),
  b('privatisation', 'Privatisation', 'Economy', 1, 0, 0.1, -0.2, ['publicOwnership']),
  b('keynes', 'Keynesianism', 'Economy', -0.7, 0, 0, 0.3, ['fiscalCons'], 'economy', 0.5),
  b('fiscalCons', 'Fiscal Conservatism', 'Economy', 0.9, 0.2, 0, -0.1, ['keynes'], 'economy', 0.6),
  b('freeTrade', 'Free Trade', 'Economy', 0.7, -0.1, 0.1, 0, ['protectionism']),
  b('protectionism', 'Australian Made Protectionism', 'Industry', -0.4, 0.4, 0, 0.3, ['freeTrade']),
  b('unionRights', 'Union Rights', 'Industry', -0.9, -0.1, 0, 0.2, ['dereg']),
  b('dereg', 'Workplace Deregulation', 'Industry', 0.9, 0.2, 0.1, 0, ['unionRights']),
  b('climateAction', 'Climate Action', 'Environment', -0.3, -0.4, -1, 0.3, ['climateSceptic'], 'climate', 1),
  b('renewables', 'Renewable Transition', 'Environment', -0.2, -0.3, -0.9, 0.2, ['coalGas'], 'climate', 0.9),
  b('nuclear', 'Nuclear Power', 'Environment', 0.5, 0.3, 0.3, 0.2, [], 'climate', -0.2),
  b('coalGas', 'Coal & Gas Support', 'Industry', 0.6, 0.4, 1, 0, ['renewables', 'climateAction'], 'climate', -1),
  b('climateSceptic', 'Climate Scepticism', 'Environment', 0.5, 0.7, 1, -0.2, ['climateAction'], 'climate', -1),
  b('waterBuybacks', 'Murray–Darling Water Buybacks', 'Environment', -0.2, -0.2, -0.8, 0.5, ['irrigators'], 'climate', 0.6),
  b('irrigators', 'Irrigator Rights', 'Industry', 0.4, 0.4, 0.7, -0.4, ['waterBuybacks'], 'economy', 0.4),
  b('bigAustralia', 'High Immigration ("Big Australia")', 'Society', 0.4, -0.5, 0.2, 0.2, ['lowImmigration'], 'immigration', 1),
  b('lowImmigration', 'Lower Immigration', 'Society', 0, 0.8, -0.1, 0.1, ['bigAustralia'], 'immigration', -1),
  b('multiculturalism', 'Multiculturalism', 'Society', -0.1, -0.7, 0, 0.1, [], 'immigration', 0.5),
  b('gunControl', 'Gun Control', 'Society', -0.1, -0.5, 0, 0.5, ['shooters']),
  b('shooters', 'Recreational Shooting Rights', 'Society', 0.3, 0.7, 0.2, -0.5, ['gunControl'], 'crime', -0.3),
  b('broadcasterFunding', 'Public Broadcaster Funding', 'Society', -0.5, -0.4, 0, 0.3, ['broadcasterCuts']),
  b('broadcasterCuts', 'Public Broadcaster Cuts', 'Society', 0.6, 0.6, 0, -0.1, ['broadcasterFunding']),
  b('aukus', 'AUKUS & Defence Spending', 'Foreign Policy & Defence', 0.4, 0.5, 0.1, 0.3, ['indepForeign'], 'defence', 1),
  b('indepForeign', 'Independent Foreign Policy', 'Foreign Policy & Defence', -0.4, -0.4, -0.1, 0, ['aukus'], 'defence', -0.6),
  b('drugReform', 'Drug Law Reform', 'Society', 0, -0.9, 0, 0, ['toughCrime'], 'crime', -0.8),
  b('toughCrime', 'Tough on Crime', 'Society', 0.3, 0.9, 0, 0.1, ['drugReform'], 'crime', 1),
  b('gambling', 'Gambling Reform', 'Society', -0.3, 0, 0, 0.4, [], 'welfare', 0.4),
  b('integrityFocus', 'Federal Integrity Focus', 'Other', -0.1, -0.3, 0, 0.3, [], 'crime', 0.3),
  b('socialCons', 'Social Conservatism', 'Society', 0.3, 1, 0.1, 0, ['progressivism']),
  b('progressivism', 'Progressivism', 'Society', -0.4, -1, -0.3, 0.2, ['socialCons']),
  b('libertarianism', 'Libertarianism', 'Economy', 0.9, -0.3, 0.3, -0.8, ['publicOwnership']),
  b('agrarianism', 'Agrarianism', 'Industry', 0.1, 0.6, 0.3, -0.4, [], 'transport', 0.6),
  b('costOfLiving', 'Cost-of-Living Relief', 'Economy', -0.4, 0, 0, 0.2, [], 'welfare', 1),
  b('freeEducation', 'Free TAFE & Education', 'Society', -0.7, -0.4, 0, 0.3, [], 'education', 1),
];

export const BELIEFS: Belief[] = [...FLAGSHIP, ...POLICY_BELIEFS];

/** What each belief is called where its Australian name means nothing (Medicare, negative gearing, the Murray–Darling). */
const AU_NAMES: Record<string, string> = Object.fromEntries(BELIEFS.map((x) => [x.id, x.name]));
const NORDIC_COMMON: Record<string, string> = {
  federalism: 'Local Self-Government', medicare: 'Public Healthcare Expansion', privateHealth: 'Private Healthcare Support', negGearing: 'Property Tax Reform', bigAustralia: 'High Immigration',
  aukus: 'NATO & Defence Spending', integrityFocus: 'Clean Government Focus', freeEducation: 'Free Education & Training', treaty: 'Sámi Rights',
};
const BELIEF_NAMES: Record<string, Record<string, string>> = {
  nz: { treaty: 'Te Tiriti Partnership', federalism: 'Localism', medicare: 'Public Health Expansion', negGearing: 'Capital Gains Tax', protectionism: 'Buy NZ Made Protectionism', waterBuybacks: 'Freshwater Protection', bigAustralia: 'High Immigration', aukus: 'AUKUS Pillar Two & Defence Spending', integrityFocus: 'Integrity Focus', freeEducation: 'Fees-Free Study & Trades' },
  us: { republic: 'Statehood For DC & Puerto Rico', monarchy: 'Constitutional Originalism', treaty: 'Tribal Sovereignty', medicare: 'Medicare For All', privateHealth: 'Private Insurance Support', negGearing: 'Mortgage Deduction Reform', protectionism: 'Buy American Protectionism', waterBuybacks: 'Colorado River Conservation', bigAustralia: 'High Immigration', aukus: 'Defense Spending', integrityFocus: 'Ethics Reform Focus', freeEducation: 'Free Community College' },
  ca: { treaty: 'Reconciliation & Treaty Rights', federalism: 'Provincial Rights', medicare: 'Pharmacare & Dental Expansion', negGearing: 'Capital Gains Reform', protectionism: 'Buy Canadian Protectionism', waterBuybacks: 'Great Lakes & River Protection', bigAustralia: 'High Immigration', aukus: 'NORAD & Defence Spending', freeEducation: 'Free Tuition' },
  no: { ...NORDIC_COMMON, protectionism: 'Protect Norwegian Industry', waterBuybacks: 'Wild Salmon & River Protection', irrigators: 'Hydropower & Fish-Farm Rights', coalGas: 'Oil & Gas Support' },
  se: { ...NORDIC_COMMON, protectionism: 'Protect Swedish Industry', waterBuybacks: 'Baltic Sea & River Protection', irrigators: 'Forestry & Landowner Rights', coalGas: 'Fossil Fuel Support' },
  dk: { ...NORDIC_COMMON, treaty: 'Greenland & Faroes Self-Rule', protectionism: 'Protect Danish Industry', waterBuybacks: 'Fjord & Groundwater Protection', irrigators: 'Farmers’ Rights', coalGas: 'North Sea Oil & Gas' },
  fi: { ...NORDIC_COMMON, republic: 'Parliamentary Republic', monarchy: 'Stronger Presidency', protectionism: 'Protect Finnish Industry', waterBuybacks: 'Baltic Sea & Lake Protection', irrigators: 'Forestry & Peat Rights', coalGas: 'Peat & Fossil Fuel Support' },
  kh: {
    treaty: 'Indigenous Land Rights', federalism: 'Power To The Communes', medicare: 'Universal Health Coverage', privateHealth: 'Private Clinic Support', negGearing: 'Land Title Reform', protectionism: 'Protect Cambodian Industry',
    waterBuybacks: 'Mekong & Tonlé Sap Protection', irrigators: 'Irrigation & Dam Building', bigAustralia: 'Open To Foreign Workers & Investors', lowImmigration: 'Limits On Foreign Workers', aukus: 'Military Spending',
    indepForeign: 'Non-Aligned Foreign Policy', integrityFocus: 'Anti-Corruption Focus', freeEducation: 'Free Schooling', coalGas: 'Coal & Hydropower Dams', gambling: 'Casino & Scam-Compound Crackdown',
  },
};
/** Name the beliefs for a parliament (called when the jurisdiction changes: every reader of a belief's name follows). */
export function nameBeliefs(jur: string) {
  const key = jur === 'usst' ? 'us' : jur === 'caprov' ? 'ca' : jur;
  const over = BELIEF_NAMES[key] ?? {};
  for (const x of BELIEFS) x.name = over[x.id] ?? AU_NAMES[x.id];
}
export const isFlagship = (id: string) => FLAGSHIP.some((f) => f.id === id);

/** Flagship beliefs for the default parties; custom parties take the nearest ideologies. */
const PARTY_FLAGSHIP: Record<string, string[]> = {
  ALP: ['socialDemocracy', 'tradeUnionism', 'demSocialism'],
  LIB: ['liberalism', 'libConservatism', 'conservatism'],
  LNP: ['libConservatism', 'conservatism', 'liberalism'],
  NAT: ['conservatism', 'natConservatism', 'libConservatism'],
  CLP: ['conservatism', 'libConservatism', 'natConservatism'],
  GRN: ['environmentalism', 'demSocialism', 'socialDemocracy'],
  ONP: ['rwPopulism', 'nationalism', 'natConservatism'],
  KAP: ['rwPopulism', 'natConservatism', 'nationalism'],
  CA: ['centrism', 'socialDemocracy', 'liberalism'],
  IND: ['centrism', 'environmentalism', 'liberalism'],
  OTH: ['centrism'],
};
export function partyFlagship(party: { id: string; econ: number; social: number }): string[] {
  if (PARTY_FLAGSHIP[party.id]) return PARTY_FLAGSHIP[party.id];
  return FLAGSHIP.map((f) => ({ id: f.id, d: Math.hypot(f.econ * 8 - party.econ, f.social * 8 - party.social) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map((x) => x.id);
}

export const BELIEF_LIMIT = 8; // policy beliefs
export const BELIEF_POINTS = 40;

export interface StartRole {
  id: string;
  title: string;
  text: string;
  difficulty: 'Easy' | 'Normal' | 'Hard' | 'Very hard';
  available: boolean;
  reason?: string;
}

export const START_ROLES: StartRole[] = [
  { id: 'member', title: 'Party Member', text: 'An ordinary branch member. Win preselection for a seat before the next election.', difficulty: 'Hard', available: true },
  { id: 'candidate', title: 'Preselected Candidate', text: 'You are the endorsed candidate for your electorate at the next federal election.', difficulty: 'Normal', available: true },
  { id: 'backbencher', title: 'Federal Backbencher', text: 'You hold your electorate. Start on the back bench and work your way up.', difficulty: 'Normal', available: true },
  { id: 'frontbencher', title: 'Shadow / Minister', text: 'A frontbench portfolio from day one: a minister in government, a shadow minister in opposition.', difficulty: 'Normal', available: true },
  { id: 'leader', title: 'Party Leader', text: 'Lead your party from day one. If it is in government, you are Prime Minister.', difficulty: 'Very hard', available: true },
  { id: 'councillor', title: 'Local Councillor', text: 'Start in local government.', difficulty: 'Hard', available: false, reason: 'Local government arrives with state elections in a later stage' },
  { id: 'stateMP', title: 'State Backbencher', text: 'Start in a state parliament.', difficulty: 'Normal', available: false, reason: 'State parliaments are planned for a later stage' },
  { id: 'senator', title: 'Senator', text: 'Sit in the Senate for your home state: no electorate to nurse, a six-year term, and a place in the party room.', difficulty: 'Normal', available: true },
];

export const PORTFOLIOS = [
  'Treasury', 'Finance', 'Health', 'Education', 'Defence', 'Foreign Affairs', 'Home Affairs', 'Attorney-General', 'Infrastructure & Transport', 'Climate Change & Energy',
  'Housing', 'Employment & Workplace Relations', 'Agriculture', 'Resources', 'Industry & Science', 'Social Services', 'Indigenous Australians', 'Communications', 'Trade', 'Immigration',
];
