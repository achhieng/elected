/**
 * Each ministry draws on one skill. A capable minister quietly helps the government (and its
 * standing); a poor one drags. Every effect is small and weekly, and the combined lift to the
 * government's poll support is capped at a twentieth of a point a week.
 */
import { clamp, pressure } from './helpers';
import { nationOf } from './nation';
import type { GameState, SkillId } from './types';

export interface MinisterFx {
  skill: SkillId;
  /** a short line for the hover card */
  what: string;
  kind: 'momentum' | 'issue' | 'faction' | 'corruption' | 'approval';
  target?: string;
  per: number;
}
const RULES: [RegExp, MinisterFx][] = [
  [/treasur/i, { skill: 'economics', what: 'economic momentum', kind: 'momentum', per: 0.25 }],
  [/financ/i, { skill: 'management', what: 'economic momentum', kind: 'momentum', per: 0.12 }],
  [/health/i, { skill: 'empathy', what: 'public mood on health', kind: 'issue', target: 'health', per: 0.06 }],
  [/educ|skill/i, { skill: 'intelligence', what: 'public mood on education', kind: 'issue', target: 'education', per: 0.06 }],
  [/social|welfare|disab/i, { skill: 'empathy', what: 'public mood on welfare', kind: 'issue', target: 'welfare', per: 0.06 }],
  [/employ|workplace|industrial/i, { skill: 'networking', what: 'Trade Unions opinion', kind: 'faction', target: 'unions', per: 0.12 }],
  [/attorney|integrity/i, { skill: 'debate', what: 'corruption', kind: 'corruption', per: -0.03 }],
  [/home affairs|police|justice|corrections/i, { skill: 'management', what: 'public mood on crime', kind: 'issue', target: 'crime', per: 0.06 }],
  [/defence/i, { skill: 'management', what: 'Defence and Security opinion', kind: 'faction', target: 'security', per: 0.12 }],
  [/foreign|trade/i, { skill: 'persuasion', what: 'leader approval', kind: 'approval', per: 0.01 }],
  [/infra|transport/i, { skill: 'management', what: 'economic momentum', kind: 'momentum', per: 0.12 }],
  [/climate|energy|environment/i, { skill: 'persuasion', what: 'public mood on climate', kind: 'issue', target: 'climate', per: 0.06 }],
  [/industry|resource/i, { skill: 'economics', what: 'Big Business opinion', kind: 'faction', target: 'business', per: 0.12 }],
  [/agri|region/i, { skill: 'networking', what: 'Farmers opinion', kind: 'faction', target: 'farmers', per: 0.12 }],
  [/housing/i, { skill: 'management', what: 'public mood on housing', kind: 'issue', target: 'housing', per: 0.06 }],
  [/prime|premier|chief minister/i, { skill: 'charisma', what: 'leader approval', kind: 'approval', per: 0.015 }],
];
const FALLBACK: MinisterFx = { skill: 'media', what: 'leader approval', kind: 'approval', per: 0.006 };

export function ministerFx(role: string): MinisterFx {
  return RULES.find(([re]) => re.test(role))?.[1] ?? FALLBACK;
}

/** How good a minister is at the job: their skill, centred on 5 (from −5 to +5). */
export function ministerEdge(s: GameState, personId: string, role: string) {
  const p = s.people[personId];
  if (!p) return 0;
  const fx = ministerFx(role);
  return clamp((p.skills[fx.skill] ?? 5) - 5, -5, 5);
}

/** The minister's weekly effect, as a short line for the hover card. */
export function ministerLine(s: GameState, personId: string, role: string) {
  const fx = ministerFx(role);
  const edge = ministerEdge(s, personId, role);
  const v = edge * fx.per;
  const support = edge * 0.001;
  const skill = fx.skill === 'darkArts' ? 'Dark Arts' : fx.skill.charAt(0).toUpperCase() + fx.skill.slice(1);
  const good = fx.kind === 'corruption' ? v < 0 : v > 0;
  return {
    skill,
    level: s.people[personId]?.skills[fx.skill] ?? 5,
    good: edge === 0 ? null : good,
    text: edge === 0 ? `No effect on ${fx.what}` : `${fx.what.charAt(0).toUpperCase() + fx.what.slice(1)} ${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)} a week`,
    support: edge === 0 ? '' : `Government support ${support > 0 ? '+' : '−'}${Math.abs(support).toFixed(3)} a week`,
  };
}

/** Weekly: every minister's portfolio effect, with the support lift capped. */
export function ministersWeekly(s: GameState) {
  const n = nationOf(s);
  let support = 0;
  for (const m of s.government.ministry) {
    const fx = ministerFx(m.role);
    const edge = ministerEdge(s, m.personId, m.role);
    if (!edge) continue;
    const v = edge * fx.per;
    support += edge * 0.001;
    if (fx.kind === 'momentum') n.econDrift = clamp(n.econDrift + v, -100, 100);
    else if (fx.kind === 'corruption') n.corruption = clamp(n.corruption + v, 0, 100);
    else if (fx.kind === 'issue' && fx.target && s.mood) s.mood.issues[fx.target] = clamp((s.mood.issues[fx.target] ?? 50) + v, 0, 100);
    else if (fx.kind === 'faction' && fx.target) {
      const f = n.factions.find((x) => x.id === fx.target);
      if (f) f.opinion = clamp(f.opinion + v, 0, 100);
    } else if (fx.kind === 'approval') {
      const sh = (s.national.apprShock = s.national.apprShock ?? { pm: 0, opp: 0 });
      sh.pm += v;
    }
  }
  // the ministry's competence shows in the polls, but only a little
  const lift = clamp(support, -0.05, 0.05);
  if (Math.abs(lift) > 0.001) pressure(s, s.government.bloc === 'labor' ? 'ALP' : 'COAL', lift, 'The ministry at work');
}
