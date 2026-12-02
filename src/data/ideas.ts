// Policy ideas: more legislation for every parliament, from automation taxes to a space program.
// Each idea is written once at the federal scale and sized to the parliament it is offered in: money
// and jobs scale with the size of the economy, and a state gets the version a state can legislate
// (its own budget lines, its own wording), while federal-only and state-only ideas stay where they belong.
import type { CatOption, CatPolicy, GroupKey } from './catalogue';
import type { JurId } from '../engine/jur';

type Scope = 'both' | 'fed' | 'state';
interface Idea {
  id: string;
  name: string;
  /** a black-and-white symbol (a Glyph name) */
  icon: string;
  cat: RegExp;
  issue: string;
  scope: Scope;
  desc: string;
  /** budget line: federal, then state */
  ln: [string, string];
  measures: { id: string; label: string; options: (CatOption | string)[] }[];
}

const o = (label: string, fx: Omit<CatOption, 'label'>): CatOption => ({ label, ...fx });
type G = Partial<Record<GroupKey, number>>;
const g = (x: G) => x;

const ECON = /Economy and Industry|Workplace and Public Sector/;
const WORK = /Employment and Workplace|Workplace and Public Sector/;
const TAX = /^Tax$/;
const AGRI = /Agriculture|Regional|The Bush/;
const ENV = /Environment|Energy/;
const TRANS = /Infrastructure|Transport/;
const JUSTICE = /Justice|Police/;
const WELFARE = /Social Services|Families/;
const EDU = /Education/;
const HOUSE = /Housing/;
const COMMS = /Communications|Democracy/;
const DEMO = /Democracy/;
const DEF = /Defence|Economy and Industry/;

export const IDEAS: Idea[] = [
  // ---------------------------------------------------------------- economy and industry
  {
    id: 'automationTax', name: 'Automation Tax', icon: 'robot', cat: TAX, issue: 'economy', scope: 'both', ln: ['tax:company', 'tax:payroll'],
    desc: 'Technology is replacing jobs, and the income tax they paid with them. A levy on firms that automate away work makes up the difference.',
    measures: [{ id: 'rate', label: 'Automation levy', options: ['No automation tax', o('A 2% levy on the savings big firms make by automating jobs', { a: 3.2, g: -0.03, j: -3, e: -0.3, grp: g({ wk: 0.6, biz: -1 }), pro: ['Unions', 'Labor Left'], con: ['Business Groups', 'Tech Sector', 'Economists'] }), o('A full robot tax, paid per machine that replaces a worker', { a: 7, g: -0.08, j: -9, e: -0.55, grp: g({ wk: 0.9, biz: -1.8, yng: -0.2 }), pro: ['Unions', 'Greens'], con: ['Business Groups', 'Tech Sector', 'Economists', 'Small Business'] })] }],
  },
  {
    id: 'roboticsRevolution', name: 'Robotics Infrastructure Revolution', icon: 'robot', cat: ECON, issue: 'economy', scope: 'both', ln: ['spend:other', 'spend:other'],
    desc: 'Grants and cheap loans for factories, farms and hospitals that automate. Productivity rises; so do worries about the jobs it leaves behind.',
    measures: [{ id: 'grants', label: 'Robotics grants', options: ['None', o('$2.5bn a year in robotics grants and loans', { a: -2.5, g: 0.07, j: 9, jd: 1, w: 0.03, e: 0.1, grp: g({ biz: 1, wk: -0.3 }), pro: ['Tech Sector', 'Business Groups', 'Economists'], con: ['Unions'] }), o('$6bn a year: a national automation drive', { a: -6, g: 0.14, j: 16, jd: 2, w: 0.05, e: 0.15, grp: g({ biz: 1.5, wk: -0.6 }), pro: ['Tech Sector', 'Business Groups'], con: ['Unions', 'Fiscal Hawks'] })] }],
  },
  {
    id: 'aerospace', name: 'Aerospace Industry Subsidies', icon: 'plane', cat: ECON, issue: 'economy', scope: 'both', ln: ['spend:other', 'spend:other'],
    desc: 'Co-funding for aircraft parts, drones and satellites made at home: high-skill jobs and a foothold in a growing industry.',
    measures: [{ id: 'fund', label: 'Aerospace co-investment', options: ['None', o('$1.2bn a year of co-investment', { a: -1.2, g: 0.03, j: 6, jd: 0.5, e: 0.05, grp: g({ wk: 0.3, biz: 0.4 }), pro: ['Tech Sector', 'Defence Hawks', 'Unions'], con: ['Fiscal Hawks'] })] }],
  },
  {
    id: 'spaceProgram', name: 'Space Program', icon: 'rocket', cat: DEF, issue: 'economy', scope: 'fed', ln: ['spend:other', 'spend:other'],
    desc: 'A bigger space agency, launch sites in the north, and a seat at the table in the next Moon and Mars missions.',
    measures: [
      { id: 'agency', label: 'Space agency', options: ['Current small agency', o('Expand the space agency and fund a launch site ($1bn a year)', { a: -1, g: 0.02, j: 3, jd: 0.6, e: 0.05, grp: g({ yng: 0.4, reg: 0.2 }), pro: ['Tech Sector', 'Defence Hawks'], con: ['Fiscal Hawks'] }), o('A national launch program and a Moon base partnership ($3bn a year)', { a: -3, g: 0.04, j: 7, jd: 1.5, e: 0, grp: g({ yng: 0.6, low: -0.2 }), pro: ['Tech Sector', 'Defence Hawks', 'Young Voters'], con: ['Fiscal Hawks', 'Greens', 'Welfare Advocates'] })] },
      { id: 'private', label: 'Private space companies', options: ['Licensed case by case', o('Fast-track licences and tax breaks for private launches', { a: -0.3, g: 0.01, j: 1, e: 0.2, grp: g({ biz: 0.3 }), pro: ['Tech Sector', 'Libertarians'] }), o('Ban private space launches', { a: 0, j: -1, e: -0.2, s: 0.05, pro: ['Environmentalists'], con: ['Tech Sector', 'Business Groups'] })] },
    ],
  },
  {
    id: 'seti', name: 'Search For Extraterrestrial Life Grants', icon: 'alien', cat: EDU, issue: 'education', scope: 'fed', ln: ['spend:education', 'spend:education'],
    desc: 'Radio telescopes in the outback already listen to the sky. A small grant program would have them listen harder.',
    measures: [{ id: 'grants', label: 'Research grants', options: ['None', o('$50m a year for radio astronomy and SETI research', { a: -0.05, j: 0.2, jd: 0.2, grp: g({ yng: 0.15 }), pro: ['Educators', 'Tech Sector'], con: ['Fiscal Hawks'] })] }],
  },
  {
    id: 'smallBizGrants', name: 'Small Business Grants', icon: 'shop', cat: ECON, issue: 'economy', scope: 'both', ln: ['spend:other', 'spend:other'],
    desc: 'Start-up and expansion grants for businesses with fewer than 20 staff, and help with digital tools.',
    measures: [{ id: 'grants', label: 'Grants', options: ['None', o('$1.5bn a year of grants of up to $25,000', { a: -1.5, g: 0.04, j: 14, e: 0.05, grp: g({ biz: 1.3, wk: 0.2 }), pro: ['Small Business', 'Business Groups'], con: ['Economists'] }), o('Grants plus a payroll rebate for the first five hires', { a: -3, g: 0.06, j: 26, e: 0.05, grp: g({ biz: 1.8, wk: 0.4, yng: 0.3 }), pro: ['Small Business'], con: ['Economists', 'Fiscal Hawks'] })] }],
  },
  {
    id: 'youngEntrepreneur', name: 'Young Entrepreneur Scheme', icon: 'career', cat: ECON, issue: 'economy', scope: 'both', ln: ['spend:other', 'spend:other'],
    desc: 'Seed loans, mentoring and a year of income support for people under 30 who start a business.',
    measures: [{ id: 'scheme', label: 'Scheme', options: ['None', o('Seed loans and mentoring ($0.6bn a year)', { a: -0.6, g: 0.01, j: 5, e: 0.05, grp: g({ yng: 0.9, biz: 0.3 }), pro: ['Young Voters', 'Small Business'] })] }],
  },
  {
    id: 'workersOnBoards', name: 'Workers On Boards', icon: 'people', cat: WORK, issue: 'wages', scope: 'fed', ln: ['spend:other', 'spend:other'],
    desc: 'Employees elect a share of the directors of large companies, as they do in Germany.',
    measures: [{ id: 'share', label: 'Board seats for workers', options: ['None', o('A third of the board at companies with 500+ staff', { a: 0, g: -0.01, w: 0.05, e: -0.4, grp: g({ wk: 0.8, biz: -0.8 }), pro: ['Unions', 'Labor Left', 'Greens'], con: ['Business Groups'] }), o('Half the board at companies with 200+ staff', { a: 0, g: -0.03, w: 0.08, e: -0.65, grp: g({ wk: 1.1, biz: -1.4 }), pro: ['Unions', 'Greens'], con: ['Business Groups', 'Economists', 'Small Business'] })] }],
  },
  {
    id: 'ceoPay', name: 'Cap CEO Pay Multiplier', icon: 'scissors', cat: WORK, issue: 'wages', scope: 'fed', ln: ['tax:company', 'tax:payroll'],
    desc: 'Executive pay above a multiple of the lowest-paid worker loses its tax deduction.',
    measures: [{ id: 'cap', label: 'Pay multiple', options: ['No cap', o('No deduction above 100 times the lowest wage', { a: 0.4, e: -0.35, grp: g({ wk: 0.5, biz: -0.6 }), pro: ['Unions', 'Labor Left'], con: ['Business Groups'] }), o('No deduction above 50 times the lowest wage', { a: 0.9, g: -0.01, e: -0.55, grp: g({ wk: 0.8, low: 0.3, biz: -1 }), pro: ['Unions', 'Greens'], con: ['Business Groups', 'Economists'] })] }],
  },
  {
    id: 'workersDividends', name: 'Workers Dividends', icon: 'coin', cat: WORK, issue: 'wages', scope: 'fed', ln: ['tax:income', 'tax:payroll'],
    desc: 'Tax breaks for companies that give staff shares, so workers own a slice of what they build.',
    measures: [{ id: 'shares', label: 'Employee share schemes', options: ['Current rules', o('Tax-free employee shares up to $5,000 a year', { a: -0.8, w: 0.04, e: -0.05, grp: g({ wk: 0.7, biz: 0.2 }), pro: ['Unions', 'Business Groups'] })] }],
  },
  {
    id: 'jobGuarantee', name: 'Job Guarantee', icon: 'career', cat: WORK, issue: 'economy', scope: 'both', ln: ['spend:social', 'spend:social'],
    desc: 'A public job at the minimum wage for anyone who has been out of work for six months: care, conservation and local projects.',
    measures: [{ id: 'scope', label: 'Guarantee', options: ['None', o('For the long-term unemployed', { a: -6, g: 0.05, j: 55, jd: 50, w: 0.05, i: 0.04, e: -0.45, grp: g({ low: 1.8, yng: 0.7, wk: 0.3 }), pro: ['Unions', 'Welfare Advocates', 'Labor Left'], con: ['Fiscal Hawks', 'Business Groups'] }), o('For anyone who wants one', { a: -15, g: 0.1, j: 130, jd: 120, w: 0.12, i: 0.1, e: -0.8, grp: g({ low: 2.8, yng: 1.2, wk: 0.6, biz: -0.6 }), pro: ['Unions', 'Greens', 'Welfare Advocates'], con: ['Fiscal Hawks', 'Business Groups', 'Economists'] })] }],
  },
  {
    id: 'directInvest', name: 'Direct Government Investment', icon: 'tower', cat: ECON, issue: 'economy', scope: 'both', ln: ['spend:other', 'spend:other'],
    desc: 'The government takes stakes in new industries instead of only lending to them, and shares in the profits.',
    measures: [{ id: 'fund', label: 'Investment fund', options: ['None', o('$3bn a year in equity stakes', { a: -3, g: 0.05, j: 10, e: -0.35, grp: g({ wk: 0.4 }), pro: ['Unions', 'Labor Left'], con: ['Fiscal Hawks', 'Business Groups'] })] }],
  },
  {
    id: 'capitalControls', name: 'Capital Controls', icon: 'lock', cat: ECON, issue: 'economy', scope: 'fed', ln: ['tax:company', 'tax:payroll'],
    desc: 'Limits and taxes on short-term money flowing in and out of the country, to calm the dollar and the housing market.',
    measures: [{ id: 'controls', label: 'Controls', options: ['Open capital account', o('A tax on short-term foreign capital flows', { a: 0.6, g: -0.08, i: -0.05, e: -0.3, grp: g({ biz: -0.5, rnt: 0.2 }), pro: ['Labor Left', 'One Nation'], con: ['Economists', 'Business Groups'] })] }],
  },
  {
    id: 'bankLeverage', name: 'Banking Leverage Restrictions', icon: 'bank', cat: ECON, issue: 'economy', scope: 'fed', ln: ['tax:company', 'tax:payroll'],
    desc: 'Banks hold more capital and lend less against each dollar: safer when the next crash comes, dearer credit until then.',
    measures: [{ id: 'cap', label: 'Capital requirements', options: ['Current rules', o('Tighter capital and leverage limits', { a: 0, g: -0.04, i: -0.06, e: -0.15, grp: g({ biz: -0.3, fam: -0.2 }), pro: ['Economists', 'Labor Left'], con: ['Business Groups'] })] }],
  },
  {
    id: 'algoTrading', name: 'Limit Automated Trading', icon: 'chip', cat: TAX, issue: 'economy', scope: 'fed', ln: ['tax:company', 'tax:payroll'],
    desc: 'A small charge on every order cancelled within a second, to slow the high-frequency traders down.',
    measures: [{ id: 'charge', label: 'Order charge', options: ['None', o('A charge on high-frequency orders', { a: 0.4, g: -0.005, e: -0.15, grp: g({ biz: -0.1 }), pro: ['Economists', 'Labor Left'], con: ['Business Groups'] })] }],
  },
  {
    id: 'crypto', name: 'Cryptocurrency Rules', icon: 'crypto', cat: TAX, issue: 'economy', scope: 'fed', ln: ['tax:income', 'tax:payroll'],
    desc: 'Exchanges licensed and gains taxed properly, or crypto shut out altogether.',
    measures: [{ id: 'rules', label: 'Crypto', options: ['Light-touch rules', o('License exchanges and enforce tax on crypto gains', { a: 1.1, e: -0.1, grp: g({ yng: -0.4 }), pro: ['Economists', 'Consumer Groups'], con: ['Libertarians', 'Tech Sector'] }), o('Ban cryptocurrency trading', { a: 0.2, g: -0.02, j: -2, e: 0.1, s: 0.15, grp: g({ yng: -1 }), pro: ['Conservatives'], con: ['Tech Sector', 'Libertarians', 'Young Voters'] })] }],
  },
  {
    id: 'rareEarth', name: 'Rare Earth Metal Mining', icon: 'pick', cat: AGRI, issue: 'economy', scope: 'both', ln: ['tax:company', 'tax:royalties'],
    desc: 'Fast-tracked approvals and roads for rare earth mines: the metals in every battery and phone, and new royalties.',
    measures: [{ id: 'push', label: 'Rare earths', options: ['Normal approvals', o('Fast-track rare earth mines and processing', { a: 1.8, g: 0.04, j: 6, e: 0.25, grp: g({ reg: 0.6, biz: 0.4 }), pro: ['Miners', 'Business Groups', 'Nationals'], con: ['Environmentalists', 'Greens'] })] }],
  },
  {
    id: 'hemp', name: 'Hemp Revolution', icon: 'leaf', cat: AGRI, issue: 'economy', scope: 'both', ln: ['tax:company', 'tax:payroll'],
    desc: 'Industrial hemp for fibre, building materials and food, with easy licences for farmers.',
    measures: [{ id: 'licences', label: 'Hemp licences', options: ['Tight licensing', o('Open hemp licences to any farmer', { a: 0.3, g: 0.01, j: 3, e: 0.05, s: -0.1, grp: g({ reg: 0.5 }), pro: ['Farmers', 'Greens', 'Libertarians'], con: ['Conservatives'] })] }],
  },
  {
    id: 'agriSubsidy', name: 'Agriculture Subsidies', icon: 'wheat', cat: AGRI, issue: 'economy', scope: 'both', ln: ['spend:other', 'spend:regional'],
    desc: 'Direct payments to farmers for drought resilience, soil and water.',
    measures: [{ id: 'pay', label: 'Farm payments', options: ['None', o('$1.6bn a year of farm resilience payments', { a: -1.6, g: 0.01, j: 3, e: 0.05, grp: g({ reg: 1.4 }), pro: ['Farmers', 'Nationals', 'Regional Australians'], con: ['Economists'] })] }],
  },
  {
    id: 'organicFarming', name: 'Organic Farming Subsidy', icon: 'apple', cat: AGRI, issue: 'climate', scope: 'both', ln: ['spend:environment', 'spend:environment'],
    desc: 'Help for farms converting to organic methods, and a national organic label.',
    measures: [{ id: 'grants', label: 'Conversion grants', options: ['None', o('$0.3bn a year of conversion grants', { a: -0.3, j: 1, e: -0.05, s: -0.05, grp: g({ reg: 0.3, yng: 0.2 }), pro: ['Greens', 'Environmentalists', 'Farmers'] })] }],
  },
  {
    id: 'verticalFarms', name: 'Vertical Farm Subsidies', icon: 'factory', cat: AGRI, issue: 'climate', scope: 'both', ln: ['spend:environment', 'spend:environment'],
    desc: 'Indoor farms near the cities that grow food with a tenth of the water and none of the trucks.',
    measures: [{ id: 'grants', label: 'Grants', options: ['None', o('$0.4bn a year of grants', { a: -0.4, j: 2, e: 0, grp: g({ yng: 0.2 }), pro: ['Tech Sector', 'Environmentalists'], con: ['Farmers'] })] }],
  },
  {
    id: 'tradeUnions', name: 'Trade Union Rules', icon: 'lock', cat: WORK, issue: 'wages', scope: 'fed', ln: ['spend:other', 'spend:other'],
    desc: 'Who can strike and when, and how far union officials can go on a work site.',
    measures: [{ id: 'rules', label: 'Union rules', options: ['Current Fair Work rules', o('Restrict strikes and right of entry', { a: 0.1, g: 0.02, w: -0.06, e: 0.5, grp: g({ wk: -0.9, biz: 0.9 }), pro: ['Business Groups', 'Conservatives'], con: ['Unions', 'Labor Left', 'Greens'] }), o('Restore pattern bargaining and easier strikes', { a: 0, g: -0.02, w: 0.08, e: -0.5, grp: g({ wk: 0.9, biz: -1 }), pro: ['Unions', 'Labor Left'], con: ['Business Groups', 'Small Business'] })] }],
  },
  // ---------------------------------------------------------------- environment and energy
  {
    id: 'microgeneration', name: 'Mandatory Microgeneration', icon: 'sun', cat: ENV, issue: 'climate', scope: 'both', ln: ['spend:environment', 'spend:environment'],
    desc: 'Every new home and warehouse comes with rooftop solar and a battery-ready switchboard.',
    measures: [{ id: 'rule', label: 'New buildings', options: ['Optional', o('Solar required on new homes and warehouses', { a: -0.1, j: 4, i: 0.01, e: -0.1, s: -0.1, grp: g({ fam: -0.2, yng: 0.4 }), pro: ['Environmentalists', 'Greens'], con: ['Home Builders', 'Property Developers'] })] }],
  },
  {
    id: 'greenElectronics', name: 'Green Electronics Initiative', icon: 'recycle', cat: ENV, issue: 'climate', scope: 'both', ln: ['spend:environment', 'spend:environment'],
    desc: 'A right to repair, longer warranties and a recycling levy on phones and computers.',
    measures: [{ id: 'repair', label: 'Right to repair', options: ['None', o('Right to repair and a recycling levy', { a: 0.1, j: 1, e: -0.1, grp: g({ low: 0.3, yng: 0.3 }), pro: ['Consumer Groups', 'Environmentalists'], con: ['Tech Sector'] })] }],
  },
  {
    id: 'smartMeters', name: 'Smart Meter Program', icon: 'bolt', cat: ENV, issue: 'cost', scope: 'both', ln: ['spend:environment', 'spend:environment'],
    desc: 'A smart meter in every home, so households can see and cut what they use.',
    measures: [{ id: 'rollout', label: 'Rollout', options: ['Retailers decide', o('A funded rollout to every home by 2030', { a: -0.3, j: 2, jd: 0.4, e: -0.05, grp: g({ fam: 0.2 }), pro: ['Environmentalists', 'Consumer Groups'] })] }],
  },
  {
    id: 'desalination', name: 'Desalination Plants', icon: 'water', cat: ENV, issue: 'climate', scope: 'state', ln: ['spend:environment', 'spend:environment'],
    desc: 'New desalination capacity so the next drought does not mean water restrictions.',
    measures: [{ id: 'build', label: 'Desalination', options: ['Current plants', o('Build a new plant ($0.9bn a year over the build)', { a: -0.9, j: 2, jd: 0.4, e: 0, grp: g({ reg: 0.2, fam: 0.2 }), pro: ['Unions', 'Farmers'], con: ['Environmentalists'] })] }],
  },
  // ---------------------------------------------------------------- transport
  {
    id: 'freeTransit', name: 'Free Public Transport', icon: 'bus', cat: TRANS, issue: 'transport', scope: 'state', ln: ['spend:infrastructure', 'spend:transport'],
    desc: 'Buses, trains, trams and ferries free to ride: cheaper commutes and fewer cars, at a price.',
    measures: [{ id: 'fares', label: 'Fares', options: ['Current fares', o('Free for students, pensioners and concession holders', { a: -0.8, e: -0.2, grp: g({ yng: 0.7, ret: 0.6, low: 0.6 }), x: { 'inf.congestion': -0.03 }, pro: ['Public Transport Advocates', 'Greens'], con: ['Fiscal Hawks'] }), o('Free for everyone', { a: -2.8, j: 3, i: -0.05, e: -0.45, grp: g({ wk: 0.6, yng: 1, low: 1, ret: 0.5 }), x: { 'inf.congestion': -0.1 }, pro: ['Public Transport Advocates', 'Greens', 'Unions'], con: ['Fiscal Hawks', 'Economists'] })] }],
  },
  {
    id: 'cycling', name: 'Cycling Infrastructure', icon: 'bike', cat: TRANS, issue: 'transport', scope: 'both', ln: ['spend:infrastructure', 'spend:transport'],
    desc: 'Separated bike lanes on the main roads, end-of-trip facilities and e-bike rebates.',
    measures: [{ id: 'lanes', label: 'Bike lanes', options: ['Council-led', o('$0.25bn a year for separated bike lanes', { a: -0.25, j: 1.5, jd: 0.5, e: -0.1, s: -0.05, grp: g({ yng: 0.4 }), pro: ['Greens', 'Environmentalists'], con: ['Conservatives'] })] }],
  },
  // ---------------------------------------------------------------- housing
  {
    id: 'landlords', name: 'Landlord And Property Portfolio Limits', icon: 'house', cat: HOUSE, issue: 'housing', scope: 'state', ln: ['tax:land', 'tax:land'],
    desc: 'A landlord register, limits on how many homes one investor can hold, and a surcharge above the limit.',
    measures: [{ id: 'limit', label: 'Portfolio rules', options: ['No limits', o('A landlord register with minimum standards', { a: 0.05, e: -0.15, grp: g({ rnt: 0.8, ret: -0.1 }), pro: ['Renters', 'Housing Advocates'], con: ['Property Investors'] }), o('A land tax surcharge on investors with more than three homes', { a: 0.8, g: -0.01, e: -0.4, grp: g({ rnt: 1.2, ret: -0.5, biz: -0.3 }), x: { 'housing.supply': 0.2 }, pro: ['Renters', 'Housing Advocates', 'Greens'], con: ['Property Investors', 'Fiscal Hawks'] })] }],
  },
  // ---------------------------------------------------------------- justice and policing
  {
    id: 'bodyCameras', name: 'Body Cameras', icon: 'camera', cat: JUSTICE, issue: 'crime', scope: 'state', ln: ['spend:justice', 'spend:justice'],
    desc: 'Every frontline officer wears a camera: fewer complaints, better evidence, and a record of what really happened.',
    measures: [{ id: 'cams', label: 'Body-worn cameras', options: ['Some units', o('Compulsory for all frontline police', { a: -0.06, e: 0, s: -0.1, grp: g({ yng: 0.3 }), pro: ['Civil Libertarians', 'Aboriginal Legal Service'], con: ['Police Association'] })] }],
  },
  {
    id: 'policeDrones', name: 'Police Drones', icon: 'drone', cat: JUSTICE, issue: 'crime', scope: 'state', ln: ['spend:justice', 'spend:justice'],
    desc: 'Drones for searches, pursuits and crowds, with camera footage kept for a month.',
    measures: [{ id: 'drones', label: 'Police drones', options: ['Trials only', o('A drone fleet in every region', { a: -0.1, e: 0.05, s: 0.3, grp: g({ ret: 0.2, yng: -0.2 }), x: { 'cr.property': -1 }, pro: ['Law and Order', 'Police Association'], con: ['Civil Libertarians'] })] }],
  },
  {
    id: 'communityPolicing', name: 'Community Policing', icon: 'police', cat: JUSTICE, issue: 'crime', scope: 'state', ln: ['spend:justice', 'spend:justice'],
    desc: 'Officers on foot in the same streets every week, who know the shopkeepers and the kids.',
    measures: [{ id: 'beats', label: 'Beat police', options: ['Current numbers', o('500 extra community police ($0.4bn a year)', { a: -0.4, j: 1, jd: 1, s: 0.05, grp: g({ fam: 0.3, ret: 0.3 }), x: { 'cr.property': -3 }, pro: ['Police Association', 'Local Councils'] })] }],
  },
  {
    id: 'idCards', name: 'ID Cards', icon: 'idcard', cat: JUSTICE, issue: 'crime', scope: 'fed', ln: ['spend:justice', 'spend:justice'],
    desc: 'A national identity card, needed for government services, banking and voting.',
    measures: [{ id: 'card', label: 'National ID card', options: ['None', o('A voluntary digital ID', { a: -0.3, e: 0.05, s: 0.1, grp: g({ ret: 0.1 }), pro: ['Tech Sector'], con: ['Civil Libertarians'] }), o('A compulsory national ID card', { a: -0.8, e: 0.1, s: 0.45, grp: g({ yng: -0.6, ret: 0.3 }), pro: ['Law and Order', 'Conservatives'], con: ['Civil Libertarians', 'Libertarians', 'Greens'] })] }],
  },
  {
    id: 'unexplainedWealth', name: 'Unexplained Wealth Orders', icon: 'target', cat: JUSTICE, issue: 'crime', scope: 'both', ln: ['tax:income', 'tax:payroll'],
    desc: 'Anyone with assets they cannot explain must show where the money came from, or lose them.',
    measures: [{ id: 'orders', label: 'Orders', options: ['Narrow proceeds-of-crime laws', o('Unexplained wealth orders for assets over $100,000', { a: 0.2, s: 0.15, grp: g({ fam: 0.1 }), pro: ['Law and Order', 'Teal Independents'], con: ['Civil Libertarians', 'Bar Association'] })] }],
  },
  // ---------------------------------------------------------------- welfare, education and communications
  {
    id: 'freeMeals', name: 'Free School Meals', icon: 'apple', cat: EDU, issue: 'education', scope: 'both', ln: ['spend:education', 'spend:education'],
    desc: 'A free lunch every school day for every child at a public school.',
    measures: [{ id: 'meals', label: 'School lunches', options: ['None', o('Free lunches in the poorest schools', { a: -0.6, j: 4, jd: 4, e: -0.2, grp: g({ fam: 0.8, low: 0.7 }), x: { 'pov.child': -0.2 }, pro: ['Educators', 'Welfare Advocates'] }), o('Free lunches for every public school student', { a: -2, j: 12, jd: 12, e: -0.4, grp: g({ fam: 1.8, low: 1 }), x: { 'pov.child': -0.5, 'ed.score': 0.5 }, pro: ['Educators', 'Welfare Advocates', 'Greens'], con: ['Fiscal Hawks'] })] }],
  },
  {
    id: 'elderlyInternet', name: 'Elderly Internet Education', icon: 'wifi', cat: WELFARE, issue: 'welfare', scope: 'both', ln: ['spend:social', 'spend:social'],
    desc: 'Free classes in libraries and clubs so older people can bank, see a doctor and talk to family online.',
    measures: [{ id: 'classes', label: 'Classes', options: ['None', o('Free classes in every library ($50m a year)', { a: -0.05, j: 0.5, jd: 0.5, grp: g({ ret: 0.5 }), pro: ['Retirees', 'Local Councils'] })] }],
  },
  {
    id: 'broadcaster', name: 'Public Broadcaster Funding', icon: 'tv', cat: COMMS, issue: 'economy', scope: 'fed', ln: ['spend:other', 'spend:other'],
    desc: 'The public broadcaster’s budget: more local news and drama, or a leaner service.',
    measures: [{ id: 'funding', label: 'Funding', options: ['Current funding', o('Raise it by $0.3bn a year for regional news', { a: -0.3, j: 1, jd: 1, e: -0.15, s: -0.1, grp: g({ reg: 0.3, ret: 0.2 }), pro: ['Greens', 'Regional Australians'], con: ['Conservatives'] }), o('Cut it by $0.3bn a year', { a: 0.3, j: -1, jd: -1, e: 0.2, s: 0.15, grp: g({ reg: -0.3, ret: -0.2 }), pro: ['Conservatives', 'Fiscal Hawks'], con: ['Greens', 'Labor Left'] })] }],
  },
  {
    id: 'youthCouncil', name: 'Youth Politics Council', icon: 'vote', cat: DEMO, issue: 'integrity', scope: 'both', ln: ['spend:other', 'spend:other'],
    desc: 'An elected youth parliament that reports to the real one, and civics in every school.',
    measures: [{ id: 'council', label: 'Youth council', options: ['None', o('An elected youth parliament', { a: -0.01, s: -0.05, grp: g({ yng: 0.5 }), pro: ['Young Voters', 'Educators'] })] }],
  },
  {
    id: 'phoneVoting', name: 'Phone And Internet Voting', icon: 'phone', cat: DEMO, issue: 'integrity', scope: 'both', ln: ['spend:other', 'spend:other'],
    desc: 'Vote from a phone or computer, as well as at the booth.',
    measures: [{ id: 'evote', label: 'Online voting', options: ['Paper only', o('Online voting for every election', { a: -0.05, s: -0.1, grp: g({ yng: 0.6, reg: 0.2, ret: -0.2 }), pro: ['Tech Sector', 'Young Voters'], con: ['Civil Libertarians', 'Major Party Machines'] })] }],
  },
];

/** The ideas a parliament can legislate, sized to its economy and filed under its own categories. */
export function ideasFor(jur: JurId, k: number, categories: readonly string[]): CatPolicy[] {
  const state = jur !== 'federal' && jur !== 'nz';
  const scale = (x?: number) => (x === undefined ? undefined : Math.round(x * k * 1000) / 1000);
  const words = (t: string) =>
    state
      ? t.replace(/\bnational\b/gi, (m) => (m[0] === 'N' ? 'State' : 'state')).replace(/the country/g, 'the state').replace(/in Germany/, 'in Germany, for state-owned corporations and contractors')
      : jur === 'nz'
        ? t.replace(/in the outback/g, 'in the Mackenzie Basin')
        : t;
  return IDEAS.filter((i) => i.scope === 'both' || (i.scope === 'state') === state)
    .map((i): CatPolicy | null => {
      const cat = categories.find((c) => i.cat.test(c)) ?? (state ? categories.find((c) => /Workplace|Regional/.test(c)) : categories.find((c) => /Economy/.test(c))) ?? categories[0];
      if (!cat) return null;
      const ln = state ? i.ln[1] : i.ln[0];
      return {
        id: 'idea_' + i.id,
        name: i.name,
        cat,
        icon: i.icon,
        issue: i.issue,
        desc: words(i.desc),
        ln,
        measures: i.measures.map((m) => ({
          id: m.id,
          label: m.label,
          cur: 0,
          options: m.options.map((x) =>
            typeof x === 'string'
              ? { label: x }
              : { ...x, label: words(x.label).replace(/\$([\d.]+)(bn|m)/g, (_, n, u) => { const v = Number(n) * (u === 'bn' ? 1000 : 1) * k; return v >= 1000 ? `$${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}bn` : `$${Math.max(1, Math.round(v))}m`; }), a: scale(x.a), j: scale(x.j), jd: scale(x.jd), ln },
          ),
        })),
      };
    })
    .filter((x): x is CatPolicy => !!x);
}
