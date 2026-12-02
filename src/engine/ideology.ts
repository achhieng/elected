import { BELIEFS } from '../data/creator';
import type { Party } from '../data/parties';
import type { BeliefPick } from './types';

export interface Ideology {
  econ: number;
  social: number;
  env: number;
  central: number;
}

export function ideologyOf(beliefs: BeliefPick[]): Ideology {
  let e = 0, s = 0, v = 0, c = 0, t = 0;
  for (const p of beliefs) {
    const b = BELIEFS.find((x) => x.id === p.id);
    if (!b) continue;
    e += b.econ * p.strength;
    s += b.social * p.strength;
    v += b.env * p.strength;
    c += b.central * p.strength;
    t += p.strength;
  }
  const d = Math.max(t, 12);
  const k = (x: number) => Math.max(-10, Math.min(10, (10 * x) / d));
  return { econ: k(e), social: k(s), env: k(v), central: k(c) };
}

export function ideologyLabel(i: Ideology, party?: string): string {
  const { econ, social, env } = i;
  if (party === 'ALP') return econ < -4.5 ? 'Labor Left' : econ > -1 ? 'Labor Right (centrist)' : 'Labor Right';
  if (party === 'LIB' || party === 'LNP') return social < 0 ? 'Moderate Liberal' : social > 5 ? 'Conservative Liberal' : econ > 6 ? 'Free-market Liberal' : 'Centre-Right Liberal';
  if (party === 'NAT') return econ < 2 ? 'Agrarian Nationalist' : 'Agrarian Conservative';
  if (party === 'ONP') return social > 9 ? 'Far-right Populist' : econ > 3.5 ? 'Right-wing National Conservative' : 'Mainstream One Nation';
  if (party === 'GRN') return econ < -7 ? 'Green Left' : 'Pragmatic Green';
  if (party === 'IND' && env < -3 && econ > -3) return 'Community Independent ("teal")';
  if (econ < -6 && social < -4) return 'Democratic Socialist';
  if (econ < -2 && social < -2) return 'Social Democrat';
  if (econ > 5 && social < -1) return 'Libertarian';
  if (econ > 2 && social > 5) return 'Hard-right Conservative';
  if (social > 6 && econ < 2) return 'Right-wing Populist';
  if (econ > 2 && social > 1) return 'Conservative';
  if (econ > 1 && social < 1) return 'Liberal Centrist';
  if (env < -5) return 'Environmentalist';
  return 'Centrist';
}

/** 0..100 alignment between a character and a party/faction. */
export function alignment(i: Ideology, party?: Party, factionId?: string) {
  if (!party || party.id === 'IND') return 100;
  const f = party.factions.find((x) => x.id === factionId);
  const pe = f?.econ ?? party.econ;
  const ps = f?.social ?? party.social;
  const dist = Math.hypot(i.econ - pe, i.social - ps);
  return Math.round(Math.max(0, Math.min(100, 100 - dist * 7.5)));
}

export function ideologyDistance(a: { econ: number; social: number }, b: { econ: number; social: number }) {
  return Math.hypot(a.econ - b.econ, a.social - b.social);
}
