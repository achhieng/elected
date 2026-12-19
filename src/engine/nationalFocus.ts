/**
 * The national focus tree, Hearts of Iron style: the government works through one focus at a
 * time, each taking weeks, with prerequisites and mutually exclusive choices. Anyone can look at
 * it; only the head of government chooses. Otherwise the governing party picks its own path.
 */
import { JUR } from './jur';
import { msg, news, player, inGovernment, pressure, clamp } from './helpers';
import { addDays } from './setup';
import { nationOf, daysBetween, addVolunteers } from './nation';
import { applyPayoff, payoffText, bnScale, type Payoff } from './decisions';
import type { GameState } from './types';
import type { Rng } from './rng';

export type Branch = 'ideology' | 'economy' | 'industry' | 'domestic' | 'society';
export interface NFocus {
  id: string;
  name: string;
  icon: string;
  branch: Branch;
  /** grid position: column, row */
  x: number;
  y: number;
  /** every one of these must be complete */
  req?: string[];
  /** at least one of these must be complete */
  any?: string[];
  /** taking this rules these out, and the other way round */
  excl?: string[];
  days: number;
  pc: number;
  fx: Payoff;
  /** political capital a week for the government's members once complete */
  pcWeek?: number;
  /** which way the governing party leans for the AI to prefer it: -1 left, 0 any, 1 right */
  lean?: -1 | 0 | 1;
  desc: string;
  /** a later-term focus: opens once the government is re-elected, or far enough through the term before */
  term?: 2 | 3;
  /** a major development: twice as long as an ordinary focus */
  major?: boolean;
}

/** An ordinary focus takes three months; a major development or a capstone takes six. */
export const FOCUS_DAYS = 91;
export const MAJOR_DAYS = 182;
const N = (o: NFocus) => o;
export const NFOCUS: NFocus[] = [
  // ---- ideology: one of three paths
  N({ id: 'mandate', name: 'A Mandate for Change', icon: 'vote', branch: 'ideology', x: 3, y: 0, days: 35, pc: 25, fx: { approval: 0.5 }, pcWeek: 1, desc: 'The votes are counted and the keys to office handed over. Now the government must tell the country what it was elected to do, and make the first months count.' }),
  N({ id: 'progressive', name: 'Progressive Agenda', icon: 'scale', branch: 'ideology', x: 1, y: 1, req: ['mandate'], excl: ['centrist', 'conservative'], days: 35, pc: 30, lean: -1, fx: { factions: { unions: 6, community: 6, business: -4 } }, desc: 'The party room settles it: this will be a reforming government of the centre-left, judged by what it does for those doing it hardest.' }),
  N({ id: 'centrist', name: 'Sensible Centre', icon: 'columns', branch: 'ideology', x: 3, y: 1, req: ['mandate'], excl: ['progressive', 'conservative'], days: 35, pc: 30, lean: 0, fx: { approval: 0.4 }, desc: 'No grand crusades. The government will govern from the sensible middle, borrowing good ideas from wherever they come.' }),
  N({ id: 'conservative', name: 'Conservative Renewal', icon: 'house', branch: 'ideology', x: 5, y: 1, req: ['mandate'], excl: ['progressive', 'centrist'], days: 35, pc: 30, lean: 1, fx: { factions: { business: 6, faith: 6, unions: -4 } }, desc: 'The government will conserve what works and fix what doesn\'t, trusting families, small business and the institutions that hold the country together.' }),
  N({ id: 'fairGo', name: 'The Fair Go', icon: 'hands', branch: 'ideology', x: 0, y: 2, req: ['progressive'], days: 49, pc: 35, lean: -1, fx: { approval: 0.4, issues: { welfare: 4 } }, pcWeek: 1, desc: 'Every cabinet submission will now carry one question: is it fair? Advocates cheer; the Treasury quietly reaches for its calculator.' }),
  N({ id: 'climatePlan', name: 'Climate Action Plan', icon: 'leaf', branch: 'ideology', x: 2, y: 2, req: ['progressive'], days: 49, pc: 35, lean: -1, fx: { issues: { climate: 8 }, factions: { environment: 10, resources: -6 } }, desc: 'Emissions targets go into law, with a plan to meet them sector by sector. The mining lobby books time with every backbencher it can find.' }),
  N({ id: 'medicare', name: 'Strengthen Universal Health', icon: 'hospital', branch: 'ideology', x: 0, y: 3, req: ['fairGo'], days: 70, pc: 40, lean: -1, fx: { spending: 2, approval: 0.8, issues: { health: 8 } }, desc: 'Bulk-billing incentives are tripled and urgent care clinics open in the suburbs. Waiting rooms empty; the health budget does not.' }),
  N({ id: 'workersRights', name: 'Workers’ Rights Act', icon: 'fist', branch: 'ideology', x: 1, y: 3, req: ['fairGo'], days: 70, pc: 40, lean: -1, fx: { issues: { wages: 6 }, factions: { unions: 12, business: -8, smallbiz: -4 } }, pcWeek: 1, desc: 'Secure jobs, better pay and the right to switch off after hours, all in one bill. The unions call it historic; employer groups call their lawyers.' }),
  N({ id: 'renewSuper', name: 'Renewable Superpower', icon: 'sun', branch: 'ideology', x: 2, y: 3, req: ['climatePlan'], days: 70, pc: 40, lean: -1, fx: { momentum: 20, revenue: 0.6, factions: { environment: 8, tech: 4 } }, desc: 'Sun and wind, made into power, hydrogen and green metals for the world. Investors circle, and towns that lived on coal start to listen.' }),
  N({ id: 'fairerNation', name: 'A Fairer Nation', icon: 'family', branch: 'ideology', x: 1, y: 4, req: ['medicare', 'workersRights'], days: 70, pc: 50, lean: -1, fx: { approval: 1, factions: { community: 10 } }, pcWeek: 2, desc: 'Health, wages and work, tied together into one story about a fairer country. The government\'s critics struggle to find the line of attack.' }),
  N({ id: 'treaty', name: 'Treaty and Reconciliation', icon: 'koru', branch: 'ideology', x: 0, y: 5, req: ['fairerNation'], days: 70, pc: 50, lean: -1, fx: { factions: { iwi: 14, community: 6, farmers: -6 } }, desc: 'After generations of waiting, the government begins truth-telling and treaty negotiations with First Peoples. History is watching; so are the talkback hosts.' }),
  N({ id: 'greenDeal', name: 'Green New Deal', icon: 'leaf', branch: 'ideology', x: 2, y: 5, req: ['fairerNation', 'renewSuper'], days: 70, pc: 50, lean: -1, fx: { spending: 3, momentum: 25, issues: { climate: 10 } }, desc: 'A great public investment in a green economy: grids, transport, homes and jobs. It is expensive, and it is the boldest thing the government has done.' }),
  N({ id: 'evidence', name: 'Evidence-Based Government', icon: 'cap', branch: 'ideology', x: 3, y: 2, req: ['centrist'], days: 49, pc: 35, lean: 0, fx: { corruption: -2, factions: { universities: 8, publicService: 6 } }, pcWeek: 1, desc: 'The government promises to follow the evidence wherever it leads. Expert panels are convened; slogans are quietly retired.' }),
  N({ id: 'productivity', name: 'Productivity Agenda', icon: 'tower', branch: 'ideology', x: 3, y: 3, req: ['evidence'], days: 70, pc: 40, lean: 0, fx: { growth: 0.1, momentum: 20, factions: { business: 6 } }, desc: 'Competition reforms, skills and an assault on red tape. Economists are delighted; the rest of the country waits to feel the difference.' }),
  N({ id: 'consensus', name: 'Broad Consensus', icon: 'link', branch: 'ideology', x: 3, y: 4, req: ['productivity'], days: 70, pc: 50, lean: 0, fx: { approval: 1 }, pcWeek: 2, desc: 'The opposition is invited into the cabinet room for the hard questions. Not everyone in the government\'s own ranks is pleased.' }),
  N({ id: 'federation', name: 'Federation Reform', icon: 'map', branch: 'ideology', x: 3, y: 5, req: ['consensus'], days: 70, pc: 50, lean: 0, fx: { spending: -1.5, factions: { publicService: -6 } }, desc: 'An end to the duplication and blame-shifting between governments. Premiers are summoned; turf is defended.' }),
  N({ id: 'basics', name: 'Back to Basics', icon: 'check', branch: 'ideology', x: 4, y: 2, req: ['conservative'], days: 49, pc: 35, lean: 1, fx: { spending: -1, factions: { banks: 6 } }, pcWeek: 1, desc: 'Fewer press releases, fewer programs, better delivery. The government trims what it does to do it properly.' }),
  N({ id: 'lawOrder', name: 'Law and Order', icon: 'police', branch: 'ideology', x: 6, y: 2, req: ['conservative'], days: 49, pc: 35, lean: 1, fx: { approval: 0.5, issues: { crime: 6 }, factions: { security: 8 } }, desc: 'More police on the beat and tougher sentences for serious offenders. Victims\' groups applaud; civil libertarians sharpen their submissions.' }),
  N({ id: 'lowerTaxes', name: 'Lower Taxes', icon: 'coin', branch: 'ideology', x: 4, y: 3, req: ['basics'], days: 70, pc: 40, lean: 1, fx: { revenue: -3, momentum: 20, approval: 0.6, factions: { smallbiz: 10 } }, desc: 'Income tax cuts for working families, paid for by restraint elsewhere. It is the centrepiece of the government\'s pitch to aspiration.' }),
  N({ id: 'borders', name: 'Strong Borders', icon: 'shield', branch: 'ideology', x: 5, y: 3, req: ['lawOrder'], days: 70, pc: 40, lean: 1, fx: { approval: 0.4, issues: { immigration: 6 }, factions: { security: 6, universities: -4 } }, desc: 'The government tightens its hold on who comes and how, and says so loudly. Universities count the cost in international students.' }),
  N({ id: 'family', name: 'Family First', icon: 'family', branch: 'ideology', x: 6, y: 3, req: ['lawOrder'], days: 70, pc: 40, lean: 1, fx: { spending: 1, factions: { faith: 10 } }, pcWeek: 1, desc: 'Family payments rise and parents get more choice in schooling. The faith groups that campaigned for it say they will not forget.' }),
  N({ id: 'aspiration', name: 'Aspirational Nation', icon: 'up', branch: 'ideology', x: 5, y: 4, req: ['lowerTaxes', 'borders'], days: 70, pc: 50, lean: 1, fx: { approval: 1, momentum: 15 }, pcWeek: 2, desc: 'Lower taxes, safer streets and a government that backs those who have a go. The conservative project is complete.' }),
  N({ id: 'nuclear', name: 'Nuclear Power', icon: 'bolt', branch: 'ideology', x: 4, y: 5, req: ['aspiration'], days: 70, pc: 50, lean: 1, fx: { spending: 2, momentum: 15, factions: { resources: 8, environment: -12 } }, desc: 'The ban on nuclear power is lifted and sites are chosen. It is a generational bet, and the local town meetings are loud.' }),
  N({ id: 'smallGov', name: 'Smaller Government', icon: 'scissors', branch: 'ideology', x: 6, y: 5, req: ['aspiration', 'family'], days: 70, pc: 50, lean: 1, fx: { spending: -3, factions: { publicService: -12, banks: 8 } }, desc: 'Departments merged, agencies closed, a leaner state. The public service unions call a stop-work meeting.' }),
  // ---- the economy
  N({ id: 'econStatement', name: 'Economic Statement', icon: 'econ', branch: 'economy', x: 8.5, y: 0, days: 35, pc: 25, fx: { momentum: 10 }, desc: 'The Treasurer rises to set the economic course for the term. The markets listen for the one word that matters: discipline, or growth.' }),
  N({ id: 'repair', name: 'Budget Repair', icon: 'scissors', branch: 'economy', x: 8, y: 1, req: ['econStatement'], excl: ['stimulusPath'], days: 49, pc: 35, lean: 1, fx: { spending: -2, factions: { banks: 8, community: -6 } }, desc: 'The deficit is the enemy. Spending is held down and every new dollar must be found elsewhere.' }),
  N({ id: 'stimulusPath', name: 'Fiscal Stimulus', icon: 'up', branch: 'economy', x: 9, y: 1, req: ['econStatement'], excl: ['repair'], days: 49, pc: 35, lean: -1, fx: { spending: 4, days: 730, momentum: 35, growth: 0.15 }, desc: 'With the economy faltering, the government borrows to spend. The debt will grow; the hope is that jobs grow faster.' }),
  N({ id: 'review', name: 'Spending Review', icon: 'check', branch: 'economy', x: 7, y: 2, req: ['repair'], days: 49, pc: 35, fx: { spending: -1.5 }, desc: 'Every program, line by line. Some go, some shrink, and ministers learn to defend their budgets.' }),
  N({ id: 'taxReform', name: 'Tax Reform Inquiry', icon: 'coin', branch: 'economy', x: 8.5, y: 2, req: ['econStatement'], days: 49, pc: 35, fx: { factions: { business: 4 } }, pcWeek: 1, desc: 'A root-and-branch inquiry into the tax system. Everyone agrees it needs fixing; no one agrees how.' }),
  N({ id: 'infraPipe', name: 'Infrastructure Pipeline', icon: 'road', branch: 'economy', x: 10, y: 2, req: ['stimulusPath'], days: 70, pc: 40, fx: { spending: 2, momentum: 20, factions: { unions: 6 } }, desc: 'A decade of roads, rail and water, mapped out years ahead. Construction unions and the cement makers are equally happy.' }),
  N({ id: 'broadBase', name: 'Broaden the Tax Base', icon: 'balance', branch: 'economy', x: 8, y: 3, req: ['taxReform'], excl: ['companyCut'], days: 70, pc: 40, lean: -1, fx: { revenue: 4, approval: -0.6, factions: { business: -6 } }, desc: 'Loopholes closed and concessions trimmed. The revenue rolls in, and so do the complaints from those who lose out.' }),
  N({ id: 'companyCut', name: 'Company Tax Relief', icon: 'tower', branch: 'economy', x: 9, y: 3, req: ['taxReform'], excl: ['broadBase'], days: 70, pc: 40, lean: 1, fx: { revenue: -3, momentum: 25, factions: { business: 12, smallbiz: 6 } }, desc: 'A lower company tax rate to lure investment. Business is delighted; the revenue hole will need to be filled.' }),
  N({ id: 'surplus', name: 'Return to Surplus', icon: 'balance', branch: 'economy', x: 7, y: 3, req: ['review'], days: 70, pc: 45, fx: { spending: -1, approval: 0.4, factions: { banks: 8 } }, pcWeek: 1, desc: 'The books are balanced. The Treasurer frames the moment; the government\'s opponents ask what was cut to get there.' }),
  N({ id: 'nationFund', name: 'Nation-Building Fund', icon: 'bank', branch: 'economy', x: 10, y: 3, req: ['infraPipe'], days: 70, pc: 45, fx: { revenue: 0.8, momentum: 15 }, desc: 'A permanent fund to pay for the projects that build the nation. Future governments will thank, or raid, it.' }),
  N({ id: 'wealthFund', name: 'Sovereign Wealth Fund', icon: 'bank', branch: 'economy', x: 8.5, y: 4, any: ['surplus', 'nationFund', 'broadBase', 'companyCut'], days: 70, pc: 50, fx: { revenue: 2 }, pcWeek: 2, desc: 'The windfalls are banked for future generations rather than spent. A long-term investment in the country\'s fortunes.' }),
  // ---- industry
  N({ id: 'industryPolicy', name: 'Industry Policy', icon: 'tower', branch: 'industry', x: 13.5, y: 0, days: 35, pc: 25, fx: { factions: { business: 4, unions: 4 } }, desc: 'The government decides what the economy should make, and how it will help. Free-market purists wince.' }),
  N({ id: 'madeHere', name: 'Future Made Here', icon: 'tower', branch: 'industry', x: 12, y: 1, req: ['industryPolicy'], days: 49, pc: 35, fx: { factions: { unions: 8 } }, desc: 'A campaign to make things here again: manufacturing grants, local content rules, and a little patriotism.' }),
  N({ id: 'energyTransition', name: 'Energy Transition', icon: 'sun', branch: 'industry', x: 13, y: 1, req: ['industryPolicy'], days: 49, pc: 35, fx: { issues: { climate: 4 } }, desc: 'A plan to move off coal without leaving its towns behind. Power stations are given closing dates; workers are given promises.' }),
  N({ id: 'resourceStrategy', name: 'Resources Strategy', icon: 'pick', branch: 'industry', x: 14, y: 1, req: ['industryPolicy'], days: 49, pc: 35, fx: { revenue: 0.6, factions: { resources: 8 } }, desc: 'Mining and gas remain the backbone of the export economy, and the government means to get its share.' }),
  N({ id: 'agriFuture', name: 'Agriculture 2035', icon: 'wheat', branch: 'industry', x: 15, y: 1, req: ['industryPolicy'], days: 49, pc: 35, fx: { revenue: 0.3, factions: { farmers: 10 } }, desc: 'A ten-year plan for the farms: new markets, research and water security.' }),
  N({ id: 'advManufacturing', name: 'Advanced Manufacturing', icon: 'chip', branch: 'industry', x: 12, y: 2, req: ['madeHere'], days: 70, pc: 40, fx: { growth: 0.06, revenue: 0.5 }, desc: 'Robotics, medicines and defence industries, built on local research. High-wage jobs, if they come.' }),
  N({ id: 'hydrogen', name: 'Green Hydrogen', icon: 'leaf', branch: 'industry', x: 13, y: 2, req: ['energyTransition'], excl: ['gasLed'], days: 70, pc: 40, lean: -1, fx: { momentum: 15, factions: { environment: 8, resources: -4 } }, desc: 'The government bets that green hydrogen will be the fuel of the future, and that the country will make it.' }),
  N({ id: 'gasLed', name: 'Gas-Led Recovery', icon: 'bolt', branch: 'industry', x: 14, y: 2, req: ['resourceStrategy'], excl: ['hydrogen'], days: 70, pc: 40, lean: 1, fx: { revenue: 1.5, factions: { resources: 8, environment: -10 } }, desc: 'Cheap gas for industry and homes, from new fields opened up for the purpose. Climate groups are furious.' }),
  N({ id: 'drought', name: 'Drought-Proof Farms', icon: 'wheat', branch: 'industry', x: 15, y: 2, req: ['agriFuture'], days: 70, pc: 40, fx: { spending: 0.5, factions: { farmers: 8 } }, desc: 'Water storage, research and resilience funds, so the next drought does not break the bush.' }),
  N({ id: 'techHub', name: 'Tech and Startups', icon: 'chip', branch: 'industry', x: 12, y: 3, req: ['advManufacturing'], days: 70, pc: 45, fx: { growth: 0.05, factions: { tech: 12 } }, pcWeek: 1, desc: 'Visas for talent, capital for startups and links with the universities. The tech sector finally feels wanted.' }),
  N({ id: 'energySuper', name: 'Energy Superpower', icon: 'bolt', branch: 'industry', x: 13.5, y: 3, any: ['hydrogen', 'gasLed'], days: 70, pc: 45, fx: { revenue: 1.5, momentum: 20 }, pcWeek: 1, desc: 'Whatever the fuel, the country will power the region. Export deals are signed one after another.' }),
  N({ id: 'valueAdd', name: 'Value-Adding at Home', icon: 'pick', branch: 'industry', x: 15, y: 3, req: ['drought'], any: ['resourceStrategy'], days: 70, pc: 45, fx: { revenue: 1, factions: { resources: 4, unions: 4 } }, desc: 'Process the minerals and the food here instead of shipping them raw. More jobs, more revenue, more ambition.' }),
  // ---- domestic
  N({ id: 'domestic', name: 'Domestic Agenda', icon: 'house', branch: 'domestic', x: 18.5, y: 0, days: 35, pc: 25, fx: { approval: 0.3 }, desc: 'The government turns to the things that touch every household: hospitals, schools, homes and trust in politics.' }),
  N({ id: 'healthFirst', name: 'Health First', icon: 'hospital', branch: 'domestic', x: 17, y: 1, req: ['domestic'], days: 49, pc: 35, fx: { issues: { health: 4 } }, desc: 'The hospitals come first. Funding agreements are reopened and emergency departments put under the spotlight.' }),
  N({ id: 'education', name: 'Education Revolution', icon: 'cap', branch: 'domestic', x: 18, y: 1, req: ['domestic'], days: 49, pc: 35, fx: { issues: { education: 4 }, factions: { universities: 4 } }, desc: 'Schools, TAFE and universities: an education revolution, the government promises.' }),
  N({ id: 'housingSupply', name: 'Housing Supply', icon: 'house', branch: 'domestic', x: 19, y: 1, req: ['domestic'], days: 49, pc: 35, fx: { issues: { housing: 5 } }, desc: 'Build more homes, faster. Planning rules are loosened and councils pushed to approve.' }),
  N({ id: 'integrity', name: 'Integrity Commission', icon: 'gavel', branch: 'domestic', x: 20, y: 1, req: ['domestic'], days: 49, pc: 35, fx: { corruption: -6 }, desc: 'A watchdog with teeth, empowered to investigate any politician or official. A few colleagues look nervous.' }),
  N({ id: 'hospitalUpgrades', name: 'Hospital Upgrades', icon: 'hospital', branch: 'domestic', x: 17, y: 2, req: ['healthFirst'], days: 70, pc: 40, fx: { spending: 1.5, approval: 0.6, issues: { health: 6 } }, desc: 'More beds, more nurses, shorter waits. The ribbons are cut in marginal seats first.' }),
  N({ id: 'freeTafe', name: 'Free TAFE', icon: 'cap', branch: 'domestic', x: 18, y: 2, req: ['education'], days: 70, pc: 40, fx: { spending: 0.8, growth: 0.03, factions: { unions: 4 } }, desc: 'Fee-free TAFE for the courses the economy needs. Enrolments surge.' }),
  N({ id: 'buildToRent', name: 'Build to Rent', icon: 'house', branch: 'domestic', x: 19, y: 2, req: ['housingSupply'], days: 70, pc: 40, fx: { issues: { housing: 6 }, factions: { banks: 4 } }, desc: 'Tax breaks for big rental developments, and the cranes go up. Renters wait to see the rents.' }),
  N({ id: 'cleanGov', name: 'Clean Government', icon: 'shield', branch: 'domestic', x: 20, y: 2, req: ['integrity'], days: 70, pc: 40, fx: { corruption: -6, approval: 0.4 }, pcWeek: 1, desc: 'Donation caps, lobbying rules and real-time disclosure. Politics gets a little cleaner, and a little poorer.' }),
  N({ id: 'fairSociety', name: 'A Society That Works', icon: 'family', branch: 'domestic', x: 18.5, y: 5, req: ['freeTafe', 'buildToRent'], any: ['hospitalUpgrades', 'cleanGov'], days: 70, pc: 50, fx: { approval: 1 }, pcWeek: 2, desc: 'Services that work, for everyone. The domestic agenda is complete, and the government has a record to run on.' }),
  // ---- more domestic and industry
  N({ id: 'mentalHealth', name: 'Mental Health Reform', icon: 'hands', branch: 'domestic', x: 17, y: 3, req: ['hospitalUpgrades'], days: 70, pc: 40, fx: { spending: 0.6, approval: 0.4, issues: { health: 4 }, factions: { community: 6 } }, desc: 'Walk-in clinics and a workforce plan for mental health. Families who have waited years for help notice the difference first.' }),
  N({ id: 'teachers', name: 'Pay Teachers More', icon: 'cap', branch: 'domestic', x: 18, y: 4, req: ['freeTafe'], days: 70, pc: 40, fx: { spending: 1, issues: { education: 6 }, factions: { unions: 6 } }, desc: 'A pay rise for teachers to fill the classrooms. The unions claim the win; the Treasury counts the recurrent cost.' }),
  N({ id: 'firstHome', name: 'First Home Guarantee', icon: 'key', branch: 'domestic', x: 19, y: 3, req: ['housingSupply'], days: 49, pc: 35, fx: { spending: 0.4, approval: 0.5, factions: { banks: 4 } }, desc: 'Smaller deposits for first-home buyers, backed by the government. Young voters take note; economists warn about prices.' }),
  N({ id: 'publicHousing', name: 'Public Housing Blitz', icon: 'house', branch: 'domestic', x: 20, y: 3, req: ['housingSupply'], any: ['buildToRent'], days: 70, pc: 45, fx: { spending: 1.5, issues: { housing: 8 }, factions: { community: 8 } }, desc: 'The biggest public housing build in a generation. The waiting lists start to shrink.' }),
  N({ id: 'circular', name: 'Circular Economy', icon: 'leaf', branch: 'industry', x: 13, y: 4, any: ['hydrogen', 'energySuper'], days: 70, pc: 40, fx: { momentum: 10, factions: { environment: 6, business: 2 } }, desc: 'Recycling, repair and remanufacturing as an industry in its own right.' }),
  N({ id: 'spaceDefence', name: 'Sovereign Capability', icon: 'shield', branch: 'industry', x: 12, y: 4, req: ['techHub'], days: 70, pc: 45, fx: { spending: 0.8, growth: 0.04, factions: { security: 8, tech: 4 } }, desc: 'Space, cyber and defence industries built at home, so the country is never caught short.' }),
  // ---- communities and regions
  N({ id: 'communities', name: 'Stronger Communities', icon: 'people', branch: 'society', x: 23.5, y: 0, days: 35, pc: 25, fx: { approval: 0.3 }, desc: 'The government turns to the towns, suburbs and communities that feel forgotten.' }),
  N({ id: 'regionalDeals', name: 'Regional Deals', icon: 'road', branch: 'society', x: 22, y: 1, req: ['communities'], days: 49, pc: 35, fx: { spending: 0.5, factions: { farmers: 6 } }, desc: 'Ten-year deals with regional cities: hospitals, roads and university campuses.' }),
  N({ id: 'multicultural', name: 'Multicultural Strategy', icon: 'globe', branch: 'society', x: 23, y: 1, req: ['communities'], days: 49, pc: 35, fx: { approval: 0.3, factions: { community: 4 } }, desc: 'Language services, community grants and recognition for the country’s many cultures.' }),
  N({ id: 'arts', name: 'Arts and Culture', icon: 'star', branch: 'society', x: 24, y: 1, req: ['communities'], days: 49, pc: 30, fx: { spending: 0.3, factions: { universities: 4 } }, desc: 'Funding for galleries, music and the stories the nation tells itself.' }),
  N({ id: 'sport', name: 'Sport for All', icon: 'flag', branch: 'society', x: 25, y: 1, req: ['communities'], days: 49, pc: 30, fx: { spending: 0.3, approval: 0.4 }, desc: 'New grounds, pools and kits for local clubs. Every MP wants one in their seat.' }),
  N({ id: 'ruralHealth', name: 'Rural Health Guarantee', icon: 'hospital', branch: 'society', x: 22, y: 2, req: ['regionalDeals'], days: 70, pc: 40, fx: { spending: 0.6, factions: { farmers: 8 }, issues: { health: 3 } }, desc: 'A doctor within an hour of every town, and incentives to keep them there.' }),
  N({ id: 'disability', name: 'Disability Inclusion', icon: 'hands', branch: 'society', x: 23, y: 2, req: ['multicultural'], days: 70, pc: 40, fx: { spending: 0.8, factions: { community: 8 } }, desc: 'Accessible services, workplaces and transport. Advocates call it overdue.' }),
  N({ id: 'youthJobs', name: 'Youth Jobs Guarantee', icon: 'career', branch: 'society', x: 24.5, y: 2, any: ['arts', 'sport'], days: 70, pc: 40, fx: { spending: 0.7, growth: 0.02, factions: { unions: 4 } }, desc: 'A job, training place or apprenticeship for every young person out of work.' }),
  N({ id: 'seniors', name: 'Dignity in Ageing', icon: 'family', branch: 'society', x: 22.5, y: 3, req: ['ruralHealth', 'disability'], days: 70, pc: 45, fx: { spending: 1, approval: 0.6 }, desc: 'Aged care with enough staff, and the right to stay at home for longer.' }),
  N({ id: 'digital', name: 'Digital Inclusion', icon: 'chip', branch: 'society', x: 24.5, y: 3, req: ['youthJobs'], days: 70, pc: 40, fx: { growth: 0.02, factions: { tech: 6 } }, desc: 'Connectivity and skills so no household is left offline.' }),
  N({ id: 'fairGoNation', name: 'A Fair Go for Every Place', icon: 'map', branch: 'society', x: 23.5, y: 4, req: ['seniors', 'digital'], days: 70, pc: 50, fx: { approval: 1 }, pcWeek: 2, desc: 'From the biggest city to the smallest town, the government has kept faith. The communities agenda is complete.' }),
  // ---- second term: nine focuses across the tree, heavy on industry and revenue
  N({ id: 'secondTerm', name: 'A Second Term', icon: 'vote', branch: 'ideology', term: 2, x: 3, y: 7, days: 35, pc: 30, fx: { approval: 0.4, momentum: 10 }, pcWeek: 1, desc: 'Re-elected, or far enough through the first agenda to set the next one. The government resets its priorities for a second term.' }),
  N({ id: 'renewAgenda', name: 'Renew the Agenda', icon: 'star', branch: 'ideology', term: 2, x: 3, y: 8, req: ['secondTerm'], days: 35, pc: 40, fx: { approval: 0.6, factions: { community: 4, business: 4 } }, pcWeek: 1, desc: 'Fresh faces in cabinet and a sharper message. The flagship beliefs are restated for a country that has had time to judge them.' }),
  N({ id: 'taxPackage', name: 'Tax Reform Package', icon: 'coin', branch: 'economy', term: 2, x: 8.5, y: 8, req: ['secondTerm'], days: 35, pc: 40, fx: { revenue: 3, approval: -0.3, factions: { business: 2 } }, desc: 'The inquiry\'s findings become law: fewer concessions, simpler rates and a sturdier revenue base for the decade ahead.' }),
  N({ id: 'productivity2', name: 'Productivity Commission 2.0', icon: 'up', branch: 'economy', term: 2, x: 8.5, y: 9, req: ['taxPackage'], days: 35, pc: 40, fx: { growth: 0.08, momentum: 15 }, desc: 'A standing body with the power to clear regulatory bottlenecks across every portfolio. Growth edges up.' }),
  N({ id: 'mineralsProcessing', name: 'Critical Minerals Processing', icon: 'pick', branch: 'industry', term: 2, major: true, x: 13, y: 8, req: ['secondTerm'], days: 35, pc: 45, fx: { revenue: 2, growth: 0.05, factions: { resources: 8 } }, desc: 'Lithium, rare earths and nickel refined at home under production credits. A new export industry, and new royalties.' }),
  N({ id: 'reconstructionFund', name: 'National Reconstruction Fund', icon: 'bank', branch: 'industry', term: 2, major: true, x: 14, y: 8, req: ['secondTerm'], days: 35, pc: 45, fx: { spending: 1, revenue: 1, growth: 0.06, factions: { unions: 4, business: 4 } }, desc: 'Patient public capital for manufacturing, medicines and clean energy. It earns a return; the hope is that it builds an industrial base too.' }),
  N({ id: 'exportCorridors', name: 'Export Corridors', icon: 'road', branch: 'industry', term: 2, major: true, x: 13.5, y: 9, any: ['mineralsProcessing', 'reconstructionFund'], days: 35, pc: 50, fx: { revenue: 1.5, momentum: 20, spending: 0.6 }, pcWeek: 1, desc: 'Ports, rail and trade deals that carry the new industries to market. Every exporting region gets a link.' }),
  N({ id: 'housingAccord', name: 'National Housing Accord', icon: 'house', branch: 'domestic', term: 2, x: 18.5, y: 8, req: ['secondTerm'], days: 35, pc: 40, fx: { spending: 0.8, issues: { housing: 8 }, factions: { banks: 2, community: 4 } }, desc: 'Every level of government, the builders and the super funds sign on to a target for new homes, with money for those who hit it.' }),
  N({ id: 'growthCentres', name: 'Regional Growth Centres', icon: 'map', branch: 'society', term: 2, x: 23.5, y: 8, req: ['secondTerm'], days: 35, pc: 40, fx: { spending: 0.6, growth: 0.02, factions: { farmers: 6 } }, desc: 'A handful of regional cities chosen to grow: hospitals, campuses and fast rail, so the country spreads out.' }),
  // ---- second term, more: the government that won again has more to do
  N({ id: 'reshuffle', name: 'Cabinet Reshuffle', icon: 'people', branch: 'ideology', term: 2, x: 2, y: 8, req: ['secondTerm'], days: 35, pc: 30, fx: { approval: 0.3, corruption: -1 }, pcWeek: 1, desc: 'Tired ministers make way for the new generation. The front bench looks hungrier, and the backbench is reminded that loyalty is rewarded.' }),
  N({ id: 'promisesKept', name: 'Promises Kept', icon: 'check', branch: 'ideology', term: 2, x: 4, y: 8, req: ['secondTerm'], days: 35, pc: 35, fx: { approval: 0.5, factions: { community: 3 } }, desc: 'Every election promise is ticked off in public, one by one. Voters start to believe the government means what it says.' }),
  N({ id: 'secondMandate', name: 'The Second Mandate', icon: 'vote', branch: 'ideology', term: 2, x: 3, y: 9, any: ['renewAgenda', 'reshuffle', 'promisesKept'], days: 35, pc: 45, fx: { approval: 0.6, momentum: 10 }, pcWeek: 2, desc: 'Armed with a fresh win, the government takes on the reforms it was too cautious to try in its first term.' }),
  N({ id: 'fiscalRules', name: 'Fiscal Rules Act', icon: 'balance', branch: 'economy', term: 2, x: 7.5, y: 8, req: ['secondTerm'], days: 35, pc: 35, fx: { spending: -0.8, factions: { banks: 6 } }, desc: 'Spending caps and debt targets written into law. Ratings agencies approve; ministers lose a little freedom.' }),
  N({ id: 'superReform', name: 'Superannuation Reform', icon: 'bank', branch: 'economy', term: 2, x: 9.5, y: 8, req: ['secondTerm'], days: 35, pc: 40, fx: { revenue: 1.2, factions: { banks: -3, community: 3 } }, desc: 'Generous tax breaks for the biggest balances are wound back, and the low-paid get a better deal on their retirement savings.' }),
  N({ id: 'competition', name: 'Competition Overhaul', icon: 'scale', branch: 'economy', term: 2, x: 7.5, y: 9, req: ['fiscalRules'], days: 35, pc: 40, fx: { growth: 0.05, issues: { cost: 4 }, factions: { business: -2, smallbiz: 6 } }, desc: 'Supermarkets, banks and airlines face a tougher regulator and new merger rules. Prices edge down where competition returns.' }),
  N({ id: 'transmission', name: 'Transmission Superhighway', icon: 'bolt', branch: 'industry', term: 2, x: 12, y: 8, req: ['secondTerm'], days: 35, pc: 45, fx: { spending: 0.8, momentum: 15, issues: { climate: 3 } }, desc: 'Thousands of kilometres of new power lines link sun, wind and storage to the cities. Farmers along the route want compensation.' }),
  N({ id: 'defenceIndustry', name: 'Defence Industry Base', icon: 'shield', branch: 'industry', term: 2, x: 15, y: 8, req: ['secondTerm'], days: 35, pc: 45, fx: { spending: 1, growth: 0.04, factions: { security: 8, unions: 4 } }, desc: 'Ships, missiles and drones built at home under long contracts. Shipyard towns boom; the cost is counted in decades.' }),
  N({ id: 'skillsIndustry', name: 'Skills for Industry', icon: 'cap', branch: 'industry', term: 2, x: 12, y: 9, req: ['transmission'], days: 35, pc: 40, fx: { spending: 0.5, growth: 0.04, factions: { unions: 4, business: 4 } }, desc: 'Apprenticeships and fee-free courses matched to the trades the new industries need: sparkies, welders, engineers.' }),
  N({ id: 'urgentCare', name: 'Urgent Care Clinics', icon: 'hospital', branch: 'domestic', term: 2, x: 17, y: 8, req: ['secondTerm'], days: 35, pc: 40, fx: { spending: 0.6, approval: 0.4, issues: { health: 4 } }, desc: 'Bulk-billed clinics open late in every growing suburb, taking pressure off emergency departments.' }),
  N({ id: 'childcare', name: 'Universal Childcare', icon: 'family', branch: 'domestic', term: 2, x: 20, y: 8, req: ['secondTerm'], days: 35, pc: 45, fx: { spending: 1.2, growth: 0.03, approval: 0.4 }, desc: 'Cheap, high-quality early learning for every child. More parents go back to work, and the economy grows with them.' }),
  N({ id: 'schoolsDeal', name: 'Schools Funding Deal', icon: 'cap', branch: 'domestic', term: 2, x: 17.5, y: 9, req: ['urgentCare'], any: ['secondTerm'], days: 35, pc: 40, fx: { spending: 0.8, issues: { education: 6 }, factions: { universities: 2 } }, desc: 'Every public school funded to the full standard at last, with the money tied to results.' }),
  N({ id: 'renterRights', name: 'Renters’ Rights', icon: 'key', branch: 'domestic', term: 2, x: 19.5, y: 9, req: ['housingAccord'], days: 35, pc: 35, fx: { issues: { housing: 4 }, factions: { community: 4, banks: -2 } }, desc: 'Limits on rent rises, an end to no-grounds evictions and minimum standards for every rental.' }),
  N({ id: 'firstNations', name: 'First Nations Partnership', icon: 'hands', branch: 'society', term: 2, x: 22.5, y: 8, req: ['secondTerm'], days: 35, pc: 40, fx: { spending: 0.4, factions: { iwi: 8, community: 3 } }, desc: 'Communities set their own priorities for health, housing and jobs, with the money to deliver them.' }),
  N({ id: 'veterans', name: 'Veterans’ Covenant', icon: 'flag', branch: 'society', term: 2, x: 24.5, y: 8, req: ['secondTerm'], days: 35, pc: 35, fx: { spending: 0.3, approval: 0.3, factions: { security: 4 } }, desc: 'A promise in law to those who served: faster claims, better care and a job guarantee on discharge.' }),
  N({ id: 'regionalRail', name: 'Fast Rail to the Regions', icon: 'road', branch: 'society', term: 2, x: 23.5, y: 9, any: ['growthCentres', 'firstNations', 'veterans'], days: 35, pc: 45, fx: { spending: 1, momentum: 15, factions: { farmers: 6 } }, desc: 'Fast trains put the regional cities an hour from the capital. Commuters move out; property prices follow.' }),
  // ---- third term: the legacy
  N({ id: 'thirdTerm', name: 'A Third Term: Legacy', icon: 'flag', branch: 'ideology', term: 3, x: 3, y: 12, days: 35, pc: 35, fx: { approval: 0.4 }, pcWeek: 1, desc: 'A long-serving government thinks about what it will leave behind. Time is short and ambition is high.' }),
  N({ id: 'definingReform', name: 'The Defining Reform', icon: 'scale', branch: 'ideology', term: 3, major: true, x: 3, y: 13, req: ['thirdTerm'], days: 35, pc: 60, fx: { approval: 1, momentum: 20 }, pcWeek: 2, desc: 'The reform the government will be remembered for, carried through Parliament with everything it has left.' }),
  N({ id: 'rentTax', name: 'Resource Rent Tax', icon: 'balance', branch: 'economy', term: 3, x: 8, y: 13, req: ['thirdTerm'], excl: ['royaltyDeal'], days: 35, pc: 50, lean: -1, fx: { revenue: 4, factions: { resources: -10, unions: 4 } }, desc: 'A share of super-profits from the nation\'s resources, paid to the nation. The miners take out full-page advertisements.' }),
  N({ id: 'royaltyDeal', name: 'Royalties Partnership', icon: 'coin', branch: 'economy', term: 3, x: 9, y: 13, req: ['thirdTerm'], excl: ['rentTax'], days: 35, pc: 45, lean: 1, fx: { revenue: 2, momentum: 10, factions: { resources: 8 } }, desc: 'A negotiated deal with the resources industry: steady royalties in return for certainty on approvals.' }),
  N({ id: 'heartland', name: 'Industrial Heartland', icon: 'tower', branch: 'industry', term: 3, major: true, x: 13, y: 13, req: ['thirdTerm'], days: 35, pc: 50, fx: { growth: 0.1, revenue: 1.5, factions: { unions: 6 } }, desc: 'Special economic zones where energy, land and skills are cheap, and the factories follow.' }),
  N({ id: 'greenMetals', name: 'Green Metals and Fuels', icon: 'sun', branch: 'industry', term: 3, major: true, x: 14, y: 13, req: ['thirdTerm'], days: 35, pc: 50, fx: { revenue: 2, momentum: 15, factions: { environment: 4, resources: 4 } }, desc: 'Iron, aluminium and fuels made with cheap clean power, sold at a premium to a world that wants them.' }),
  N({ id: 'industrialPower', name: 'Industrial Superpower', icon: 'bolt', branch: 'industry', term: 3, major: true, x: 13.5, y: 14, req: ['heartland', 'greenMetals'], days: 35, pc: 60, fx: { revenue: 2.5, growth: 0.08, momentum: 30 }, pcWeek: 2, desc: 'The country makes, refines and exports as well as it digs. The industry project of three terms is complete.' }),
  N({ id: 'universalServices', name: 'Universal Services Guarantee', icon: 'hospital', branch: 'domestic', term: 3, x: 18.5, y: 13, req: ['thirdTerm'], days: 35, pc: 50, fx: { spending: 1.5, approval: 0.8, issues: { health: 4, education: 4 } }, desc: 'Health, schooling, care and transport guaranteed to a standard, wherever you live.' }),
  N({ id: 'nationRegions', name: 'A Nation of Regions', icon: 'people', branch: 'society', term: 3, x: 23.5, y: 13, req: ['thirdTerm'], days: 35, pc: 50, fx: { approval: 0.6, growth: 0.03, factions: { farmers: 6, community: 4 } }, pcWeek: 1, desc: 'Power, money and decisions moved out of the capital to the regions that earn the country\'s living.' }),
  // ---- third term, more: the legacy years
  N({ id: 'statesmanship', name: 'Statesmanship', icon: 'globe', branch: 'ideology', term: 3, x: 2, y: 13, req: ['thirdTerm'], days: 35, pc: 40, fx: { approval: 0.6 }, pcWeek: 1, desc: 'The leader rises above the daily fight: summits abroad, bipartisan deals at home, a steadier tone.' }),
  N({ id: 'constitution', name: 'Constitutional Renewal', icon: 'gavel', branch: 'ideology', term: 3, x: 4, y: 13, req: ['thirdTerm'], days: 35, pc: 55, fx: { approval: 0.4, corruption: -3, factions: { universities: 4 } }, desc: 'The founding rules are opened up for change: fixed terms, a modern preamble, a stronger integrity arm.' }),
  N({ id: 'succession', name: 'The Succession', icon: 'career', branch: 'ideology', term: 3, x: 3, y: 15, any: ['definingReform', 'statesmanship', 'constitution'], days: 35, pc: 50, fx: { approval: 0.5, momentum: 10 }, pcWeek: 2, desc: 'The next generation is ready to lead. A government that plans its own renewal can win a fourth time.' }),
  N({ id: 'productivityDividend', name: 'The Productivity Dividend', icon: 'up', branch: 'economy', term: 3, x: 7.5, y: 14, any: ['rentTax', 'royaltyDeal'], days: 35, pc: 45, fx: { growth: 0.08, revenue: 1 }, desc: 'Years of reform start to pay: wages rise faster than prices and the Budget gets the benefit.' }),
  N({ id: 'taxIndexation', name: 'Income Tax Indexation', icon: 'coin', branch: 'economy', term: 3, x: 9.5, y: 14, any: ['rentTax', 'royaltyDeal'], days: 35, pc: 45, lean: 1, fx: { revenue: -1.5, approval: 0.8, momentum: 10 }, desc: 'Tax brackets rise with prices every year, so inflation can no longer push workers into higher brackets by stealth.' }),
  N({ id: 'surplusDecade', name: 'A Decade of Surpluses', icon: 'balance', branch: 'economy', term: 3, x: 8.5, y: 15, any: ['productivityDividend', 'taxIndexation'], days: 35, pc: 55, fx: { spending: -1, factions: { banks: 8 } }, pcWeek: 2, desc: 'The debt is falling and the books are in the black, year after year. The opposition struggles to find an argument.' }),
  N({ id: 'spaceIndustry', name: 'Space and Advanced Industry', icon: 'chip', branch: 'industry', term: 3, x: 12, y: 14, any: ['heartland', 'greenMetals'], days: 35, pc: 50, fx: { growth: 0.05, factions: { tech: 8, security: 4 } }, desc: 'Launch sites, satellites and quantum labs: the frontier industries choose to set up here.' }),
  N({ id: 'zeroWaste', name: 'Zero-Waste Economy', icon: 'leaf', branch: 'industry', term: 3, x: 15, y: 14, any: ['heartland', 'greenMetals'], days: 35, pc: 45, fx: { momentum: 10, factions: { environment: 8, business: 2 } }, desc: 'Nothing is thrown away that could be made into something else. Recycling becomes an industry of its own.' }),
  N({ id: 'foodBowl', name: 'Food Bowl of Asia', icon: 'wheat', branch: 'industry', term: 3, x: 13.5, y: 15, req: ['industrialPower'], days: 35, pc: 50, fx: { revenue: 1.5, factions: { farmers: 10 } }, pcWeek: 1, desc: 'Irrigation, processing and trade deals turn the farms into the pantry of the world’s fastest-growing region.' }),
  N({ id: 'dental', name: 'Dental for All', icon: 'hospital', branch: 'domestic', term: 3, x: 17.5, y: 14, req: ['universalServices'], days: 35, pc: 50, fx: { spending: 1.2, approval: 0.8, issues: { health: 5 } }, desc: 'Check-ups and fillings covered like a visit to the doctor. The most popular thing the government ever did, the polls say.' }),
  N({ id: 'homeForAll', name: 'A Home for Everyone', icon: 'house', branch: 'domestic', term: 3, x: 19.5, y: 14, req: ['universalServices'], days: 35, pc: 55, fx: { spending: 1.5, issues: { housing: 8 }, factions: { community: 6 } }, desc: 'Homelessness is ended street by street, and every renter has a path to owning or a secure public lease.' }),
  N({ id: 'lifelong', name: 'Lifelong Learning', icon: 'cap', branch: 'domestic', term: 3, x: 18.5, y: 15, any: ['dental', 'homeForAll'], days: 35, pc: 45, fx: { growth: 0.04, issues: { education: 5 }, factions: { universities: 6 } }, desc: 'Every adult gets an account to retrain at any age. Careers change; the workforce keeps up.' }),
  N({ id: 'serviceYear', name: 'Community Service Year', icon: 'hands', branch: 'society', term: 3, x: 22.5, y: 14, req: ['nationRegions'], days: 35, pc: 40, fx: { approval: 0.3, factions: { community: 6 } }, desc: 'Young people give a paid year to bushfire brigades, aged care, schools or conservation, and come out with skills and a credit.' }),
  N({ id: 'liveableCities', name: 'Liveable Cities', icon: 'map', branch: 'society', term: 3, x: 24.5, y: 14, req: ['nationRegions'], days: 35, pc: 45, fx: { spending: 0.8, approval: 0.4, issues: { housing: 3 } }, desc: 'Trees, transport and twenty-minute neighbourhoods: the cities are rebuilt around the people who live in them.' }),
  N({ id: 'generational', name: 'A Generational Legacy', icon: 'star', branch: 'society', term: 3, x: 23.5, y: 15, any: ['serviceYear', 'liveableCities'], days: 35, pc: 55, fx: { approval: 0.8, momentum: 10 }, pcWeek: 2, desc: 'A generation from now, people will still name the things this government built. That is the point of power.' }),
];
// ordinary focuses take three months; major developments, industry builds and capstones take six
for (const f of NFOCUS) {
  if (f.branch === 'industry' && (f.req || f.any)) f.major = true;
  if ((f.pcWeek ?? 0) >= 2 || f.pc >= 50) f.major = true;
  f.days = f.major ? MAJOR_DAYS : FOCUS_DAYS;
}
export const nfocus = (id: string) => NFOCUS.find((f) => f.id === id);
export const BRANCH_ICON: Record<Branch, string> = { ideology: 'scale', economy: 'econ', industry: 'tower', domestic: 'house', society: 'people' };
export const TERM_ROW: Record<2 | 3, number> = { 2: 7, 3: 12 };
const T1_FOR_T2 = 10;
const T2_FOR_T3 = 6;
/** Which term's focuses are open: re-election, or enough of the term before done. */
export function treeTerm(s: GameState, t: TreeState) {
  const wins = s.elections.filter((e) => e.kind === 'federal' && e.date > (t.from ?? '') && e.government === t.party).length;
  // only this government's own work counts toward its next term: what it inherited does not
  const own = t.done.filter((id) => !(t.inherited ?? []).includes(id));
  const d1 = own.filter((id) => !nfocus(id)?.term).length;
  const d2 = own.filter((id) => nfocus(id)?.term === 2).length;
  let term = 1 + Math.min(2, wins);
  if (term < 2 && d1 >= T1_FOR_T2) term = 2;
  if (term < 3 && term >= 2 && d2 >= T2_FOR_T3) term = 3;
  return term;
}
export const TERM_HINT = { 2: `Opens on re-election, or after ${T1_FOR_T2} first-term focuses`, 3: `Opens on a third win, or after ${T2_FOR_T3} second-term focuses` } as const;
export const BRANCH_NAME: Record<Branch, string> = { ideology: 'Ideology and Flagship Beliefs', economy: 'The Economy', industry: 'Industry and Resources', domestic: 'Domestic Policy', society: 'Communities and Regions' };

/** The tree's state: what is done, what is under way. */
export function treeOf(s: GameState) {
  const n = nationOf(s);
  // a new governing party starts a fresh tree
  // a new governing party starts its ideology afresh, but the economic, industry and domestic work it inherits stands
  // later-term focuses belong to the government that earned them, and go with it
  const carries = (id: string) => nfocus(id)?.branch !== 'ideology' && !nfocus(id)?.term;
  if (!n.tree) n.tree = { party: s.government.party, done: [], from: s.date };
  else if (n.tree.party !== s.government.party) {
    const keep = n.tree.done.filter(carries);
    const act = n.tree.active && carries(n.tree.active.id) ? n.tree.active : undefined;
    n.mods = (n.mods ?? []).filter((m) => !m.id.startsWith('cont:'));
    // a new government starts in its first term, whatever its predecessor reached
    n.tree = { party: s.government.party, done: keep, inherited: keep, active: act, from: s.date, term: 1 };
  }
  n.tree.term = treeTerm(s, n.tree);
  return n.tree;
}

export type TreeState = { party: string; done: string[]; inherited?: string[]; active?: { id: string; since: string; done: string }; from?: string; term?: number; cont?: { id: string; since: string } };
export const focusState = (s: GameState, id: string) => focusStateOf(treeOf(s), id);
export function focusStateOf(t: TreeState, id: string): 'done' | 'active' | 'available' | 'excluded' | 'locked' {
  const f = nfocus(id)!;
  if (t.done.includes(id)) return 'done';
  if (t.active?.id === id) return 'active';
  if (f.excl?.some((x) => t.done.includes(x) || t.active?.id === x)) return 'excluded';
  if (f.term && (t.term ?? 1) < f.term) return 'locked';
  if (f.req && !f.req.every((r) => t.done.includes(r))) return 'locked';
  if (f.any && !f.any.some((r) => t.done.includes(r))) return 'locked';
  return 'available';
}

/** Only the head of government decides the national focus. */
export const leadsGovernment = (s: GameState) => s.government.pmId === player(s).id;

const f0 = (id: string) => nfocus(id);
export function startNationalFocus(s: GameState, id: string): string | null {
  if (!leadsGovernment(s)) return `Only the ${JUR.leader} chooses the ${FOCUS_WORD().toLowerCase()} focus`;
  const t = treeOf(s);
  if (t.active) return 'A focus is already under way';
  const st = focusState(s, id);
  if (st !== 'available') return st === 'done' ? 'Already complete' : st === 'excluded' ? 'Ruled out by an earlier choice' : f0(id)?.term && (t.term ?? 1) < f0(id)!.term! ? TERM_HINT[f0(id)!.term!] : 'Complete the focuses above it first';
  const f = nfocus(id)!;
  if (s.player.pc < f.pc) return `Needs ${f.pc} political capital`;
  s.player.pc -= f.pc;
  t.active = { id, since: s.date, done: addDays(s.date, f.days) };
  return null;
}
export function cancelNationalFocus(s: GameState) {
  const t = treeOf(s);
  t.active = undefined;
}

/** Weekly: progress the focus under way; the AI picks the next one when the player does not lead. */
export function nationalFocusWeekly(s: GameState, rng: Rng) {
  const t = treeOf(s);
  if (t.active && t.active.done <= s.date) {
    const f = nfocus(t.active.id)!;
    t.done.push(f.id);
    t.active = undefined;
    applyPayoff(s, f.fx, f.name);
    news(s, { outlet: 'The National Ledger', headline: `Government completes its focus: ${nfName(f)}`, tone: 'neutral' });
    // the pop-out: whoever is in charge, the jurisdiction has finished a focus
    if (!background(s)) {
      const mine = leadsGovernment(s);
      const gov = s.parties[s.government.party];
      msg(s, {
        from: s.chiefOfStaffId,
        title: `${FOCUS_WORD()} Focus Completed: ${nfName(f)}`,
        body: `${mine ? 'Your government has' : `The ${gov?.name ?? s.government.party} government has`} completed ${nfName(f)} in ${JUR.name}. ${payoffText(f.fx)}${f.pcWeek ? ` · +${f.pcWeek} PC a week` : ''}.${mine ? ' Choose the next focus in the tree.' : ''}${t.done.length === CONT_UNLOCK ? ` With ${CONT_UNLOCK} focuses done, the continuous focuses are now open.` : ''}`,
        kind: 'info',
        popup: true,
        data: { focusDone: { id: f.id, party: s.government.party, jur: JUR.id, n: t.done.length } },
      });
    }
  }
  // lasting political capital for the government's members
  if (inGovernment(s, player(s).party)) {
    const bonus = t.done.reduce((a, id) => a + (nfocus(id)?.pcWeek ?? 0), 0);
    s.player.pc += bonus;
  }
  if (!t.active && !leadsGovernment(s)) aiPick(s, rng);
  contWeekly(s, rng, t);
}

const background = (s: GameState) => (s.settings?.jurisdiction ?? 'federal') !== JUR.id;

// ---------------------------------------------------------------- continuous focuses
/** Continuous focuses open once this many focuses are done, and run until changed. */
export const CONT_UNLOCK = 10;
export interface ContFocus {
  id: string;
  icon: string;
  /** the name as it reads for this government */
  name: (s: GameState) => string;
  desc: (s: GameState) => string;
  /** a year, $bn before scaling, while it runs */
  revenue?: number;
  spending?: number;
  /** each week */
  week: { pc?: number; funds?: number; vote?: number; approval?: number; momentum?: number; volunteers?: number; factions?: Record<string, number>; corruption?: number };
  /** who it suits: -1 left, 0 any, 1 right */
  lean?: -1 | 0 | 1;
}
const govName = (s: GameState) => s.parties[s.government.party]?.name ?? s.government.party;
const leaderLast = (s: GameState) => s.people[s.government.pmId ?? '']?.last ?? '';
const IDEOLOGY: Record<string, string> = { ALP: 'Social Democracy', LAB: 'Social Democracy', LIB: 'Liberal Conservatism', LNP: 'Liberal Conservatism', NAT: 'Agrarian Conservatism', CLP: 'Liberal Conservatism', NATL: 'Liberal Conservatism', GRN: 'Green Politics', ONP: 'National Populism', ACT: 'Classical Liberalism', TPM: 'Tino Rangatiratanga', NZF: 'Nationalist Populism', TEAL: 'Independent Liberalism' };
export const ideologyWord = (s: GameState) => IDEOLOGY[s.government.party] ?? ((s.parties[s.government.party]?.econ ?? 0) < 0 ? 'Progressivism' : 'Conservatism');
export const CONT: ContFocus[] = [
  {
    id: 'warChest', icon: 'coin', name: () => 'Campaign War Chest', lean: 0,
    desc: (s) => `Ministers work the fundraising circuit every week: business lunches, gala dinners and members' appeals. The ${govName(s)}'s campaign accounts fill steadily, ready for the next election.`,
    week: { pc: -1, funds: 40000, corruption: 0.05 },
  },
  {
    id: 'revenue', icon: 'balance', name: () => 'Revenue Collection Drive', lean: -1,
    desc: () => 'Tax offices hire more auditors and chase unpaid debts, while concessions are reviewed one by one. Receipts rise; the business lobby is not amused.',
    revenue: 1.6, week: { factions: { business: -0.3, banks: -0.2 } },
  },
  {
    id: 'invest', icon: 'tower', name: () => 'Investment Attraction', lean: 1,
    desc: (s) => `A standing team courts global investors with fast approvals and co-investment funds, selling ${JUR.name} as the place to build. It costs money up front and pushes the economy toward a boom.`,
    spending: 0.8, week: { momentum: 1.5, factions: { business: 0.25 } },
  },
  {
    id: 'capital', icon: 'columns', name: () => 'Disciplined Cabinet', lean: 0,
    desc: () => 'No freelancing, no leaks, one message a day from the leader\'s office. The government banks political capital it can spend on the fights that matter.',
    week: { pc: 3 },
  },
  {
    id: 'ideology', icon: 'scale', name: (s) => `Champion ${ideologyWord(s)}`, lean: 0,
    desc: (s) => `The government argues for its creed in every forum it can find: think tanks, op-eds, school halls and the party's own members. The ${govName(s)} gains a little ground each week, at the cost of political capital and a growing communications budget.`,
    spending: 0.4, week: { pc: -2, vote: 0.05, volunteers: 1 },
  },
  {
    id: 'promote', icon: 'megaphone', name: (s) => `Promote the ${leaderLast(s)} ${s.parties[s.government.party]?.short ?? govName(s)} Government in ${JUR.name.replace(/^the /, '')}`.replace(/\s+/g, ' '), lean: 0,
    desc: (s) => `Billboards, television and a feed of glossy announcements: the ${leaderLast(s)} government sells itself. The polls lift a little every week; the advertising bill comes out of the Budget and the party's own campaign funds.`,
    spending: 0.9, week: { pc: -3, vote: 0.09, approval: 0.12, funds: -15000 },
  },
  {
    id: 'efficiency', icon: 'scissors', name: () => 'Lean Government', lean: 1,
    desc: () => 'Every department is told to find savings, every week, for as long as this runs. The Budget improves; the public service unions dig in.',
    spending: -1.2, week: { factions: { publicService: -0.35, unions: -0.15 } },
  },
  {
    id: 'outreach', icon: 'hands', name: () => 'Community Cabinet', lean: -1,
    desc: () => 'The cabinet meets in a different town each month and ministers take questions from anyone who turns up. Approval rises slowly and the volunteers keep coming.',
    spending: 0.2, week: { approval: 0.05, volunteers: 2, factions: { community: 0.2 } },
  },
];
export const contFocus = (id?: string) => CONT.find((c) => c.id === id);

/** What a continuous focus does, line by line (gains true, costs false). */
export function contParts(c: ContFocus): { text: string; good: boolean }[] {
  const k = bnScale();
  const out: { text: string; good: boolean }[] = [];
  const bn = (v: number) => `$${(Math.abs(v) * k).toFixed(Math.abs(v * k) >= 1 ? 1 : 2)}bn`;
  if (c.revenue) out.push({ text: `Budget revenue +${bn(c.revenue)} a year while active`, good: true });
  if (c.spending) out.push({ text: `Budget spending ${c.spending > 0 ? '+' : '−'}${bn(c.spending)} a year while active`, good: c.spending < 0 });
  const w = c.week;
  if (w.pc) out.push({ text: `Political capital ${w.pc > 0 ? '+' : '−'}${Math.abs(w.pc)} a week`, good: w.pc > 0 });
  if (w.funds) out.push({ text: `Party campaign funds ${w.funds > 0 ? '+' : '−'}$${Math.abs(w.funds / 1000)}k a week`, good: w.funds > 0 });
  if (w.vote) out.push({ text: `Governing party primary vote +${w.vote.toFixed(2)} points a week`, good: true });
  if (w.approval) out.push({ text: `Leader approval +${w.approval} a week`, good: true });
  if (w.momentum) out.push({ text: `Economic momentum +${w.momentum} a week (toward a boom)`, good: true });
  if (w.volunteers) out.push({ text: `+${w.volunteers} volunteers a week`, good: true });
  if (w.corruption) out.push({ text: `Corruption +${w.corruption} a week`, good: false });
  for (const [f, v] of Object.entries(w.factions ?? {})) out.push({ text: `${f[0].toUpperCase() + f.slice(1).replace(/([A-Z])/g, ' $1')} opinion ${v > 0 ? '+' : '−'}${Math.abs(v)} a week`, good: v > 0 });
  return out;
}

export function startCont(s: GameState, id: string): string | null {
  if (!leadsGovernment(s)) return `Only the ${JUR.leader} chooses the continuous focus`;
  const t = treeOf(s);
  if (t.done.length < CONT_UNLOCK) return `Complete ${CONT_UNLOCK - t.done.length} more focuses first`;
  if (t.cont?.id === id) return 'Already active';
  setCont(s, t, id);
  return null;
}
export function stopCont(s: GameState) {
  setCont(s, treeOf(s), undefined);
}
function setCont(s: GameState, t: TreeState, id: string | undefined) {
  const n = nationOf(s);
  n.mods = (n.mods ?? []).filter((m) => !m.id.startsWith('cont:'));
  t.cont = id ? { id, since: s.date } : undefined;
  const c = contFocus(id);
  if (c && (c.revenue || c.spending)) n.mods.push({ id: `cont:${c.id}`, label: c.name(s), revenue: (c.revenue ?? 0) * bnScale(), spending: (c.spending ?? 0) * bnScale() });
}

function contWeekly(s: GameState, rng: Rng, t: TreeState) {
  if (t.done.length >= CONT_UNLOCK && !t.cont && !leadsGovernment(s)) {
    const gov = s.parties[s.government.party];
    const lean = !gov ? 0 : gov.econ < -1.5 ? -1 : gov.econ > 1.5 ? 1 : 0;
    const pick = [...CONT].sort((a, b) => (b.lean === lean ? 2 : 0) + rng.next() * 2 - ((a.lean === lean ? 2 : 0) + rng.next() * 2))[0];
    setCont(s, t, pick.id);
  }
  const c = contFocus(t.cont?.id);
  if (!c) return;
  const w = c.week;
  const mine = leadsGovernment(s);
  if (w.pc && (mine || (w.pc > 0 && inGovernment(s, player(s).party)))) s.player.pc = Math.max(0, s.player.pc + w.pc);
  const org = s.partyOrg?.[s.government.party];
  if (w.funds && org) org.funds = Math.max(0, org.funds + w.funds * (JUR.state ? 0.5 : 1));
  if (w.vote) {
    const bloc = s.government.bloc === 'labor' ? 'ALP' : s.government.bloc === 'coalition' ? 'COAL' : s.government.party;
    pressure(s, bloc as 'ALP', w.vote, c.name(s));
  }
  const n = nationOf(s);
  if (w.approval) {
    const sh = (s.national.apprShock = s.national.apprShock ?? { pm: 0, opp: 0 });
    sh.pm += w.approval;
  }
  if (w.momentum) n.econDrift = clamp(n.econDrift + w.momentum, -100, 100);
  if (w.corruption) n.corruption = clamp(n.corruption + w.corruption, 0, 100);
  for (const [id, v] of Object.entries(w.factions ?? {})) {
    const f = n.factions.find((x) => x.id === id);
    if (f) f.opinion = clamp(f.opinion + v, 0, 100);
  }
  if (w.volunteers && inGovernment(s, player(s).party)) addVolunteers(s, w.volunteers, true);
}

function aiPick(s: GameState, rng: Rng) {
  const gov = s.parties[s.government.party];
  const lean = !gov ? 0 : gov.econ < -1.5 ? -1 : gov.econ > 1.5 ? 1 : 0;
  const open = NFOCUS.filter((f) => focusState(s, f.id) === 'available');
  if (!open.length) return;
  const score = (f: NFocus) => (f.lean === undefined ? 1 : f.lean === lean ? 3 : f.lean === 0 ? 1 : -2) + rng.next() * 1.5;
  const pick = open.sort((a, b) => score(b) - score(a))[0];
  if (score(pick) < 0) return;
  treeOf(s).active = { id: pick.id, since: s.date, done: addDays(s.date, pick.days) };
}

export const focusProgress = (s: GameState) => {
  const a = s.nation?.tree?.active;
  if (!a) return null;
  const total = Math.max(1, daysBetween(a.since, a.done));
  return { id: a.id, left: Math.max(0, daysBetween(s.date, a.done)), pct: Math.min(1, daysBetween(a.since, s.date) / total) };
};

/** "National Focus" in a nation, "State Focus" in a state or territory. */
export const FOCUS_WORD = () => (JUR.id === 'caprov' ? 'Provincial' : JUR.state && !JUR.nation ? 'State' : 'National');

/** The tree as it reads in this jurisdiction: states run hospitals and land tax, not borders or company tax. */
const STATE_TEXT: Record<string, { name?: string; desc?: string }> = {
  medicare: { name: 'Fix Our Hospitals', desc: 'Emergency departments expanded and elective surgery waits slashed. The health budget swells; the Premier promises it is worth it.' },
  federation: { name: 'A Fair Share of the GST', desc: 'The Premier takes the fight to Canberra for a fairer carve-up of the GST and an end to the blame game over hospitals and schools.' },
  borders: { name: 'Safer Communities', desc: 'Bail laws tightened and police given new powers to tackle youth crime. Legal groups warn of overreach; the suburbs approve.' },
  companyCut: { name: 'Payroll Tax Relief', desc: 'The payroll tax threshold is lifted so small and medium businesses can hire. Business groups cheer; the state budget feels it.' },
  broadBase: { name: 'Land Tax Reform', desc: 'Stamp duty phased out and replaced with a broad annual land tax. First-home buyers win; long-time owners grumble.' },
  wealthFund: { name: 'A State Future Fund', desc: 'Windfalls are banked in a state future fund to pay for the liabilities of tomorrow.' },
  nuclear: { desc: 'The government asks Canberra to lift the ban on nuclear power and offers a site. It is a generational bet, and the town meetings are loud.' },
  workersRights: { name: 'Fair Work for Public Servants', desc: 'Wage theft made a crime, portable leave for insecure workers and a better deal for nurses and teachers. The unions call it overdue.' },
};
const NZ_TEXT: Record<string, { name?: string; desc?: string }> = {
  medicare: { name: 'Strengthen Public Health', desc: 'GP visits made cheaper and urgent care clinics opened in the regions. The waiting rooms empty; Te Whatu Ora asks for more.' },
  federation: { name: 'Local Government Reform', desc: 'Councils merged and water services reorganised, ending decades of duplication. The mayors are not amused.' },
  treaty: { name: 'Honour Te Tiriti', desc: 'The government commits to honouring Te Tiriti o Waitangi in law and practice. Iwi welcome it; the debate it starts will run for years.' },
  borders: { desc: 'Tighter rules on who comes, and faster deportations for those who break the law. The universities count the cost in international students.' },
};
export function nfText(f: NFocus) {
  const o = JUR.mmp ? NZ_TEXT[f.id] : JUR.state && !JUR.nation ? STATE_TEXT[f.id] : undefined;
  return { name: o?.name ?? f.name, desc: o?.desc ?? f.desc };
}
export const nfName = (f: NFocus) => nfText(f).name;
