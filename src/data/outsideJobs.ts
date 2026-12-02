import type { SkillId } from '../engine/types';

/** Jobs outside Parliament for a player without a seat. Weekly effects support a comeback in different ways. */
export interface OutsideJob {
  id: string;
  title: string;
  desc: string;
  hours: number;
  income: number; // per week, into campaign/personal funds
  pc?: number; // political capital per week
  recognition?: number;
  localPopularity?: number;
  volunteers?: number;
  integrity?: number;
  loyalty?: number;
  scandalRisk?: number;
  skills: SkillId[];
  /** preselection bonus (0..0.2), optionally only for some parties */
  presel: number;
  preselParties?: string[];
  needs?: { skill: SkillId; min: number };
}

export const OUTSIDE_JOBS: OutsideJob[] = [
  { id: 'law', title: 'Lawyer at a commercial firm', desc: 'Long hours, good money and a network of well-connected clients.', hours: 22, income: 3500, pc: 0.2, skills: ['debate', 'intelligence'], presel: 0.04, needs: { skill: 'intelligence', min: 4 } },
  { id: 'commerce', title: 'Business development manager', desc: 'Commerce and corporate relationships. Donors start returning your calls.', hours: 20, income: 2800, pc: 0.15, skills: ['fundraising', 'networking'], presel: 0.03 },
  { id: 'banking', title: 'Investment banker', desc: 'The best money by far, but the rank and file may hold it against you.', hours: 28, income: 6500, integrity: -0.1, loyalty: -0.15, skills: ['economics', 'fundraising'], presel: -0.03, needs: { skill: 'economics', min: 4 } },
  { id: 'union', title: 'Union organiser', desc: 'Organise workplaces, build a base of volunteers and earn the movement’s trust.', hours: 22, income: 1600, pc: 0.4, volunteers: 1, skills: ['networking', 'oration'], presel: 0.12, preselParties: ['ALP', 'GRN'] },
  { id: 'labourer', title: 'Labourer on a building site', desc: 'Hard yakka. Locals see you as one of them.', hours: 24, income: 1400, localPopularity: 0.3, skills: ['stamina', 'empathy'], presel: 0.02 },
  { id: 'media', title: 'Media commentator', desc: 'Sky After Dark, breakfast radio and an opinion column. Your name stays in the headlines.', hours: 14, income: 2500, recognition: 0.6, skills: ['media', 'debate'], presel: 0.03, needs: { skill: 'media', min: 4 } },
  { id: 'thinktank', title: 'Think-tank fellow', desc: 'Write the policy papers your side will campaign on.', hours: 16, income: 2000, pc: 0.25, skills: ['economics', 'intelligence'], presel: 0.04 },
  { id: 'lobbyist', title: 'Government relations (lobbyist)', desc: 'Your contacts are now worth money. Useful, but it can look bad.', hours: 18, income: 4500, pc: 0.5, integrity: -0.1, scandalRisk: 0.2, skills: ['networking', 'persuasion'], presel: 0 },
  { id: 'community', title: 'Community organisation CEO', desc: 'Run a local charity. Volunteers and goodwill follow you.', hours: 20, income: 2200, localPopularity: 0.4, volunteers: 0.6, skills: ['empathy', 'management'], presel: 0.06 },
  { id: 'teacher', title: 'Teacher', desc: 'Back in the classroom. Parents at the school gate know you.', hours: 24, income: 1700, localPopularity: 0.2, skills: ['empathy', 'oration'], presel: 0.03 },
  { id: 'staffer', title: 'Adviser to a state minister', desc: 'Stay close to the party machine and its factions.', hours: 22, income: 2100, pc: 0.35, skills: ['networking', 'darkArts'], presel: 0.08 },
];

export const outsideJob = (id?: string) => OUTSIDE_JOBS.find((j) => j.id === id);
