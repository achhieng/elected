// Name pools for procedurally generated fictional characters. Any resemblance
// of a generated combination to a real person is coincidental.
export const FIRST_F = [
  'Olivia', 'Charlotte', 'Amelia', 'Isla', 'Mia', 'Grace', 'Sophie', 'Chloe', 'Emily', 'Ruby', 'Zoe', 'Hannah', 'Jessica', 'Sarah', 'Rebecca', 'Kate', 'Lucy', 'Megan',
  'Jacinta', 'Bronwyn', 'Kylie', 'Leanne', 'Natalie', 'Tegan', 'Annabel', 'Harriet', 'Georgia', 'Madeleine', 'Penny', 'Fiona', 'Rosalind', 'Deborah', 'Margaret', 'Helen',
  'Priya', 'Anjali', 'Mei', 'Linh', 'Thanh', 'Yasmin', 'Leila', 'Fatima', 'Sofia', 'Giulia', 'Eleni', 'Despina', 'Maria', 'Ngozi', 'Aisha', 'Mele', 'Ana', 'Hana',
  'Tahlia', 'Kirra', 'Jarrah', 'Marlee', 'Shanice', 'Brooke', 'Courtney', 'Danielle', 'Tamsin', 'Imogen', 'Freya', 'Ivy', 'Willow', 'Matilda', 'Pippa', 'Clare',
];
export const FIRST_M = [
  'Jack', 'Oliver', 'William', 'Noah', 'Thomas', 'James', 'Lachlan', 'Henry', 'Liam', 'Ethan', 'Cooper', 'Riley', 'Harrison', 'Angus', 'Hamish', 'Callum', 'Fletcher',
  'Darren', 'Craig', 'Shane', 'Wayne', 'Brett', 'Scott', 'Glenn', 'Trent', 'Mitchell', 'Bradley', 'Rhys', 'Dominic', 'Patrick', 'Michael', 'Andrew', 'Peter', 'Malcolm',
  'Raj', 'Arjun', 'Wei', 'Jun', 'Minh', 'Khoa', 'Omar', 'Bilal', 'Tariq', 'Marco', 'Luca', 'Nikos', 'Giorgos', 'Kwame', 'Deng', 'Sione', 'Tama', 'Mateo', 'Diego',
  'Jarrod', 'Corey', 'Kieran', 'Tobias', 'Felix', 'Rupert', 'Barnaby', 'Alistair', 'Hugh', 'Edward', 'Sam', 'Ben', 'Joel', 'Nathan', 'Luke', 'Matt', 'Tim',
];
export const FIRST_X_BASE = ['Alex', 'Sam', 'Jordan', 'Riley', 'Charlie', 'Quinn', 'Rowan', 'Frankie', 'Jesse', 'Kai', 'Ashley', 'Robin'];

export const LAST = [
  'Smith', 'Jones', 'Williams', 'Brown', 'Wilson', 'Taylor', 'Johnson', 'White', 'Martin', 'Anderson', 'Thompson', 'Nguyen', 'Thomas', 'Walker', 'Harris', 'Lee', 'Ryan',
  'Robinson', 'Kelly', 'King', 'Davis', 'Wright', 'Evans', 'Roberts', 'Green', 'Hall', 'Wood', 'Jackson', 'Clarke', 'Patel', 'Khan', 'Lewis', 'James', 'Phillips', 'Mitchell',
  "O'Brien", "O'Connor", 'Murphy', 'McDonald', 'Campbell', 'Stewart', 'Fraser', 'Morrison', 'Henderson', 'Gallagher', 'Doyle', 'Byrne', 'Fitzgerald', 'Sullivan', 'Quinlan',
  'Papadopoulos', 'Nikolaidis', 'Kostas', 'Rossi', 'Romano', 'Ferraro', 'Esposito', 'Conti', 'Russo', 'Haddad', 'Nassar', 'Khoury', 'Saleh', 'Tran', 'Pham', 'Le', 'Vo',
  'Chen', 'Wang', 'Zhang', 'Liu', 'Huang', 'Li', 'Wong', 'Chan', 'Sharma', 'Singh', 'Gupta', 'Reddy', 'Fernando', 'Perera', 'Santos', 'Reyes', 'Garcia', 'Cruz',
  'Kowalski', 'Novak', 'Petrovic', 'Jovanovic', 'Schmidt', 'Muller', 'Becker', 'Vos', 'de Jong', 'Larsen', 'Hansen', 'Okafor', 'Mensah', 'Deng', 'Garang', 'Tuilagi',
  'Ashworth', 'Pemberton', 'Whitlock', 'Harrow', 'Kingsley', 'Thornbury', 'Lockhart', 'Calloway', 'Merriman', 'Blackwood', 'Hollis', 'Prendergast', 'Wakefield', 'Ellery',
  'Crossley', 'Fairweather', 'Gilmour', 'Haverford', 'Ingram', 'Jessup', 'Kerrigan', 'Lyndon', 'Marsh', 'Northcott', 'Ormond', 'Pascoe', 'Radford', 'Selwyn', 'Tremaine',
  'Upton', 'Vance', 'Wardell', 'Yardley', 'Brennan', 'Costello-Hayes', 'Dunstan', 'Everingham', 'Forsyth', 'Grieve', 'Hargreaves', 'Ives', 'Keneally-Ross', 'Leggett',
];

import { HERITAGE_NAMES } from './heritageNames';
/** Every heritage a character can have (the Creator lists them; generated people are weighted by community size). */
export const HERITAGES = Object.keys(HERITAGE_NAMES);
export const RELIGIONS = ['No religion', 'Catholic', 'Anglican', 'Uniting Church', 'Greek Orthodox', 'Pentecostal', 'Presbyterian', 'Buddhist', 'Hindu', 'Muslim', 'Jewish', 'Sikh', 'Spiritual but not religious', 'Baptist', 'Methodist', 'Latter-day Saint', 'Evangelical', 'Prefer not to say'];
export const SEXUALITIES = ['Heterosexual', 'Gay', 'Lesbian', 'Bisexual', 'Pansexual', 'Asexual', 'Queer', 'Prefer not to say'];
export const GENDERS = ['Female', 'Male', 'Non-binary'] as const;

export const BIRTHPLACES: Record<string, string[]> = {
  NSW: ['Sydney', 'Newcastle', 'Wollongong', 'Dubbo', 'Wagga Wagga', 'Orange', 'Tamworth', 'Lismore', 'Penrith', 'Parramatta', 'Gosford', 'Broken Hill'],
  VIC: ['Melbourne', 'Geelong', 'Ballarat', 'Bendigo', 'Shepparton', 'Mildura', 'Warrnambool', 'Traralgon', 'Frankston', 'Dandenong'],
  QLD: ['Brisbane', 'Townsville', 'Cairns', 'Toowoomba', 'Rockhampton', 'Mackay', 'Bundaberg', 'Gold Coast', 'Ipswich', 'Mount Isa'],
  WA: ['Perth', 'Fremantle', 'Bunbury', 'Geraldton', 'Kalgoorlie', 'Albany', 'Broome', 'Karratha', 'Mandurah'],
  SA: ['Adelaide', 'Mount Gambier', 'Whyalla', 'Port Augusta', 'Murray Bridge', 'Port Lincoln'],
  TAS: ['Hobart', 'Launceston', 'Devonport', 'Burnie', 'Ulverstone'],
  ACT: ['Canberra', 'Queanbeyan'],
  NT: ['Darwin', 'Alice Springs', 'Katherine', 'Palmerston'],
};
/** Where Americans are born: a few cities in each state. */
/** Canadian towns by province, for members' birthplaces. */
export const CA_BIRTHPLACES: Record<string, string[]> = {
  ON: ['Toronto', 'Ottawa', 'Hamilton', 'London', 'Kitchener', 'Windsor', 'Sudbury', 'Thunder Bay', 'Kingston', 'Barrie', 'Oshawa', 'Sault Ste. Marie', 'Peterborough', 'Mississauga', 'Brampton'],
  QC: ['Montréal', 'Québec City', 'Laval', 'Gatineau', 'Sherbrooke', 'Trois-Rivières', 'Saguenay', 'Rimouski', 'Lévis', 'Drummondville', 'Rouyn-Noranda', 'Granby'],
  BC: ['Vancouver', 'Victoria', 'Surrey', 'Burnaby', 'Kelowna', 'Kamloops', 'Nanaimo', 'Prince George', 'Abbotsford', 'Chilliwack'],
  AB: ['Calgary', 'Edmonton', 'Red Deer', 'Lethbridge', 'Medicine Hat', 'Grande Prairie', 'Fort McMurray', 'Camrose'],
  SK: ['Regina', 'Saskatoon', 'Prince Albert', 'Moose Jaw', 'Swift Current', 'Yorkton', 'North Battleford'],
  MB: ['Winnipeg', 'Brandon', 'Steinbach', 'Thompson', 'Portage la Prairie', 'Selkirk', 'Dauphin'],
  NB: ['Moncton', 'Saint John', 'Fredericton', 'Bathurst', 'Edmundston', 'Miramichi', 'Dieppe'],
  NS: ['Halifax', 'Dartmouth', 'Sydney', 'Truro', 'New Glasgow', 'Yarmouth', 'Antigonish', 'Kentville'],
  PE: ['Charlottetown', 'Summerside', 'Montague', 'Souris', 'Alberton'],
  NL: ["St. John's", 'Corner Brook', 'Gander', 'Grand Falls-Windsor', 'Mount Pearl', 'Labrador City', 'Happy Valley-Goose Bay'],
  YT: ['Whitehorse', 'Dawson City'],
  NT: ['Yellowknife', 'Inuvik', 'Hay River'],
  NU: ['Iqaluit', 'Rankin Inlet', 'Cambridge Bay'],
};
export const US_BIRTHPLACES: Record<string, string[]> = {
  AL: ['Birmingham', 'Montgomery', 'Mobile', 'Huntsville'], AK: ['Anchorage', 'Fairbanks', 'Juneau'], AZ: ['Phoenix', 'Tucson', 'Mesa', 'Flagstaff'], AR: ['Little Rock', 'Fayetteville', 'Fort Smith'],
  CA: ['Los Angeles', 'San Diego', 'San Jose', 'San Francisco', 'Fresno', 'Sacramento', 'Oakland', 'Bakersfield', 'Long Beach', 'Riverside'], CO: ['Denver', 'Colorado Springs', 'Aurora', 'Pueblo'],
  CT: ['Hartford', 'New Haven', 'Bridgeport', 'Stamford'], DE: ['Wilmington', 'Dover'], FL: ['Miami', 'Jacksonville', 'Tampa', 'Orlando', 'Tallahassee', 'Pensacola', 'Fort Lauderdale'],
  GA: ['Atlanta', 'Savannah', 'Augusta', 'Macon', 'Columbus'], HI: ['Honolulu', 'Hilo', 'Kailua'], ID: ['Boise', 'Idaho Falls', 'Pocatello'], IL: ['Chicago', 'Springfield', 'Peoria', 'Rockford', 'Naperville'],
  IN: ['Indianapolis', 'Fort Wayne', 'Evansville', 'South Bend'], IA: ['Des Moines', 'Cedar Rapids', 'Davenport', 'Sioux City'], KS: ['Wichita', 'Topeka', 'Kansas City', 'Lawrence'],
  KY: ['Louisville', 'Lexington', 'Bowling Green', 'Paducah'], LA: ['New Orleans', 'Baton Rouge', 'Shreveport', 'Lafayette'], ME: ['Portland', 'Bangor', 'Augusta', 'Lewiston'],
  MD: ['Baltimore', 'Silver Spring', 'Annapolis', 'Frederick'], MA: ['Boston', 'Worcester', 'Springfield', 'Lowell', 'Cambridge'], MI: ['Detroit', 'Grand Rapids', 'Lansing', 'Flint', 'Ann Arbor'],
  MN: ['Minneapolis', 'Saint Paul', 'Duluth', 'Rochester'], MS: ['Jackson', 'Gulfport', 'Hattiesburg', 'Tupelo'], MO: ['St. Louis', 'Kansas City', 'Springfield', 'Columbia'],
  MT: ['Billings', 'Missoula', 'Great Falls', 'Helena'], NE: ['Omaha', 'Lincoln', 'Grand Island'], NV: ['Las Vegas', 'Reno', 'Henderson', 'Carson City'], NH: ['Manchester', 'Nashua', 'Concord'],
  NJ: ['Newark', 'Jersey City', 'Paterson', 'Trenton', 'Camden'], NM: ['Albuquerque', 'Santa Fe', 'Las Cruces'], NY: ['New York', 'Buffalo', 'Rochester', 'Syracuse', 'Albany', 'Brooklyn', 'Queens'],
  NC: ['Charlotte', 'Raleigh', 'Greensboro', 'Durham', 'Asheville', 'Wilmington'], ND: ['Fargo', 'Bismarck', 'Grand Forks'], OH: ['Columbus', 'Cleveland', 'Cincinnati', 'Toledo', 'Akron', 'Dayton'],
  OK: ['Oklahoma City', 'Tulsa', 'Norman'], OR: ['Portland', 'Eugene', 'Salem', 'Bend'], PA: ['Philadelphia', 'Pittsburgh', 'Allentown', 'Erie', 'Scranton', 'Harrisburg'], RI: ['Providence', 'Warwick', 'Cranston'],
  SC: ['Charleston', 'Columbia', 'Greenville', 'Myrtle Beach'], SD: ['Sioux Falls', 'Rapid City', 'Pierre'], TN: ['Nashville', 'Memphis', 'Knoxville', 'Chattanooga'],
  TX: ['Houston', 'San Antonio', 'Dallas', 'Austin', 'Fort Worth', 'El Paso', 'Lubbock', 'Corpus Christi', 'Laredo'], UT: ['Salt Lake City', 'Provo', 'Ogden', 'St. George'], VT: ['Burlington', 'Montpelier', 'Rutland'],
  VA: ['Virginia Beach', 'Richmond', 'Norfolk', 'Arlington', 'Roanoke'], WA: ['Seattle', 'Spokane', 'Tacoma', 'Vancouver', 'Bellevue'], WV: ['Charleston', 'Huntington', 'Morgantown'],
  WI: ['Milwaukee', 'Madison', 'Green Bay', 'Kenosha'], WY: ['Cheyenne', 'Casper', 'Laramie'],
};
export const OVERSEAS = ['Auckland', 'London', 'Manchester', 'Glasgow', 'Dublin', 'Ho Chi Minh City', 'Hong Kong', 'Shanghai', 'Mumbai', 'Colombo', 'Manila', 'Beirut', 'Athens', 'Milan', 'Johannesburg', 'Juba', 'Suva', 'Apia'];

export const OCCUPATIONS = [
  'Lawyer', 'Barrister', 'Union official', 'Political staffer', 'Small business owner', 'Teacher', 'Nurse', 'Doctor', 'Farmer', 'Grazier', 'Electrician', 'Plumber', 'Engineer',
  'Accountant', 'Economist', 'Journalist', 'Police officer', 'Army officer', 'Social worker', 'Pharmacist', 'Real estate agent', 'Management consultant', 'Policy adviser',
  'Mining engineer', 'Paramedic', 'Academic', 'Banker', 'Winemaker', 'Publican', 'Community worker', 'Lobbyist', 'Local councillor', 'Mayor', 'Veterinarian', 'Architect',
  'Union organiser', 'Ministerial adviser', 'Electorate officer', 'Company director', 'Business executive', 'Not-for-profit chief executive', 'Small business owner', 'Tradie',
];
/** Universities and TAFEs by state, for plausible biographies. */
export const UNIS_BY_STATE: Record<string, string[]> = {
  NSW: ['University of Sydney', 'UNSW Sydney', 'Macquarie University', 'University of Technology Sydney', 'Western Sydney University', 'University of Newcastle', 'University of Wollongong', 'Charles Sturt University', 'University of New England', 'Southern Cross University'],
  VIC: ['University of Melbourne', 'Monash University', 'RMIT University', 'Deakin University', 'La Trobe University', 'Swinburne University', 'Victoria University', 'Federation University'],
  QLD: ['University of Queensland', 'Queensland University of Technology', 'Griffith University', 'James Cook University', 'University of Southern Queensland', 'CQUniversity', 'Bond University', 'University of the Sunshine Coast'],
  WA: ['University of Western Australia', 'Curtin University', 'Murdoch University', 'Edith Cowan University', 'University of Notre Dame Australia'],
  SA: ['University of Adelaide', 'Flinders University', 'University of South Australia'],
  TAS: ['University of Tasmania'],
  ACT: ['Australian National University', 'University of Canberra'],
  NT: ['Charles Darwin University'],
};
/** New Zealand's universities, and its polytechnics and institutes of technology. */
export const NZ_UNIS = ['University of Auckland', 'Auckland University of Technology', 'University of Waikato', 'Massey University', 'Victoria University of Wellington', 'University of Canterbury', 'Lincoln University', 'University of Otago'];
export const NZ_POLYTECHS = ['Unitec', 'Manukau Institute of Technology', 'Wintec', 'Toi Ohomai Institute of Technology', 'Eastern Institute of Technology', 'Whitireia', 'WelTec', 'Nelson Marlborough Institute of Technology', 'Ara Institute of Canterbury', 'Otago Polytechnic', 'Southern Institute of Technology', 'NorthTec'];
export const TAFE_BY_STATE: Record<string, string> = { NSW: 'TAFE NSW', VIC: 'Holmesglen TAFE', QLD: 'TAFE Queensland', WA: 'North Metropolitan TAFE', SA: 'TAFE SA', TAS: 'TasTAFE', ACT: 'Canberra Institute of Technology', NT: 'Charles Darwin University (VET)' };
/** Qualifications that suit particular jobs. */
export const DEGREE_FOR: Record<string, string[]> = {
  Lawyer: ['Bachelor of Laws'], Barrister: ['Bachelor of Laws'], Nurse: ['Bachelor of Nursing'], Doctor: ['Bachelor of Medicine'], Teacher: ['Bachelor of Education'],
  Engineer: ['Bachelor of Engineering'], 'Mining engineer': ['Bachelor of Engineering'], Accountant: ['Bachelor of Commerce'], Economist: ['Bachelor of Economics'], Banker: ['Bachelor of Commerce'],
  Pharmacist: ['Bachelor of Pharmacy'], Veterinarian: ['Bachelor of Veterinary Science'], Architect: ['Master of Architecture'], Paramedic: ['Bachelor of Paramedicine'], 'Social worker': ['Bachelor of Social Work'],
  Journalist: ['Bachelor of Journalism', 'Bachelor of Arts'], Academic: ['PhD', 'Master of Arts'], 'Policy adviser': ['Master of Public Policy', 'Bachelor of Arts'], 'Ministerial adviser': ['Bachelor of Arts', 'Master of Public Policy'],
  'Management consultant': ['Bachelor of Commerce', 'Master of Business Administration'], 'Company director': ['Bachelor of Commerce', 'Master of Business Administration'], 'Business executive': ['Bachelor of Business', 'Master of Business Administration'],
  Electrician: ['Certificate III in Electrotechnology'], Plumber: ['Certificate III in Plumbing'], Tradie: ['Certificate III in Carpentry', 'Certificate III in Electrotechnology'],
  Farmer: ['Diploma of Agriculture', 'Bachelor of Agricultural Science'], Grazier: ['Diploma of Agriculture'], Winemaker: ['Bachelor of Viticulture and Oenology'], 'Police officer': ['Diploma of Policing'],
};
export const UNIS = [
  'University of Sydney', 'University of Melbourne', 'Australian National University', 'University of Queensland', 'Monash University', 'UNSW Sydney', 'University of Adelaide',
  'University of Western Australia', 'University of Tasmania', 'Charles Darwin University', 'Macquarie University', 'Griffith University', 'Deakin University', 'RMIT University',
  'University of Newcastle', 'James Cook University', 'Charles Sturt University', 'University of Wollongong', 'Flinders University', 'Curtin University', 'Western Sydney University',
  'TAFE NSW', 'TAFE Queensland', 'Federation University', 'University of New England',
];
export const DEGREES = ['Bachelor of Laws', 'Bachelor of Arts', 'Bachelor of Commerce', 'Bachelor of Economics', 'Bachelor of Science', 'Bachelor of Nursing', 'Bachelor of Education', 'Bachelor of Engineering', 'Certificate III in Electrotechnology', 'Diploma of Agriculture', 'Master of Public Policy', 'Bachelor of Medicine'];

export const OUTLETS = [
  { name: 'The National Ledger', kind: 'broadsheet', lean: 0.3 },
  { name: 'The Harbour Herald', kind: 'broadsheet', lean: -0.2 },
  { name: 'The Daily Bulletin', kind: 'tabloid', lean: 0.6 },
  { name: 'Commonwealth Broadcasting Service', kind: 'public broadcaster', lean: -0.1 },
  { name: '3WK Talk Radio', kind: 'talkback', lean: 0.7 },
  { name: 'Southern Cross Online', kind: 'digital', lean: -0.3 },
] as const;

export const POLLSTERS = [
  { name: 'Harbourline Research', house: { ALP: 0.6, COAL: -0.4, GRN: 0.2, ONP: -0.3 }, sample: 1600 },
  { name: 'Polaris Insights', house: { ALP: -0.5, COAL: 0.7, GRN: -0.3, ONP: 0.4 }, sample: 1200 },
  { name: 'Wattle Analytics', house: { ALP: 0.1, COAL: 0.0, GRN: 0.6, ONP: -0.4 }, sample: 2400 },
  { name: 'Ochre Opinion', house: { ALP: -0.2, COAL: -0.2, GRN: -0.4, ONP: 0.9 }, sample: 1000 },
  { name: 'Southern Data Co.', house: { ALP: 0.3, COAL: 0.2, GRN: -0.2, ONP: -0.2 }, sample: 3000 },
] as const;

export const UNIONS = ['Australian Workers Federation', 'Teachers & Educators Union', 'Construction & Mining Workers Union', 'Nurses & Midwives Association', 'Retail & Fast Food Workers Union', 'Transport Workers Alliance'];
export const LOBBIES = ['Minerals Industry Council', 'Business Roundtable Australia', 'National Farmers Alliance', 'Clean Energy Collective', 'Property Developers Forum', 'Pharmacy Owners Guild', 'Clubs & Hotels Association', 'Climate Action Network'];

const uniq = (xs: string[]) => [...new Set(xs)];
export const FIRST_X = uniq([...FIRST_X_BASE, 'Morgan', 'Jamie', 'Taylor', 'Casey', 'Ari', 'Sasha', 'Remy', 'Emerson']);
FIRST_F.splice(0, FIRST_F.length, ...uniq([...FIRST_F, ...Object.values(HERITAGE_NAMES).flatMap((h) => h.f)]));
FIRST_M.splice(0, FIRST_M.length, ...uniq([...FIRST_M, ...Object.values(HERITAGE_NAMES).flatMap((h) => h.m)]));
LAST.splice(0, LAST.length, ...uniq([...LAST, ...Object.values(HERITAGE_NAMES).flatMap((h) => h.last)]));
