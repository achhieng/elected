// Text the player reads, with every party and faction named in it set in bold and in that party's (or
// faction's) colour, so who is who reads at a glance.
import { Fragment, type ReactNode } from 'react';
import { partyColor } from './common';
import { coalParty, JUR } from '../engine/jur';
import type { GameState } from '../engine/types';
import { FACTION_COLOURS } from '../data/parties';

interface Term {
  text: string;
  color: string;
}

let cache: { key: unknown; jur: string; re: RegExp; map: Map<string, string> } | undefined;

/** Words that name a party or faction, longest first, each with the colour it is shown in. */
function terms(g: GameState): { re: RegExp; map: Map<string, string> } | undefined {
  if (cache && cache.key === g.parties && cache.jur === JUR.id) return cache;
  const list: Term[] = [];
  const add = (text: string | undefined, color: string) => {
    const t = text?.trim();
    if (!t || t.length < 3 || /^(Others?|Unaligned|Party)$/i.test(t)) return;
    if (!list.some((x) => x.text === t)) list.push({ text: t, color });
  };
  const alias: Record<string, string[]> = {
    ALP: ['Labor Party', 'Labor'],
    LIB: ['Liberal Party', 'Liberals', 'Liberal'],
    GRN: ['The Greens', 'Greens'],
    NAT: ['The Nationals', 'National Party', 'Nationals'],
    SOC: ['The Socialists', 'Socialists'],
    ONP: ['One Nation'],
    LNP: ['LNP'],
    CLP: ['Country Liberals', 'CLP'],
  };
  // parties first (they win over a faction of the same name), then factions
  for (const p of Object.values(g.parties)) {
    if (p.defunct || p.id === 'IND') continue;
    const c = partyColor(g, p.id);
    add(p.name, c);
    for (const a of alias[p.id] ?? []) add(a, c);
    if (p.short && p.short !== 'Independent') add(p.short, c);
  }
  add('Coalition', partyColor(g, coalParty(JUR.id)));
  // independents are named too, in their colour
  add('Independents', partyColor(g, 'IND'));
  add('Independent', partyColor(g, 'IND'));
  for (const p of Object.values(g.parties)) {
    if (p.defunct) continue;
    for (const f of p.factions ?? []) if (f.name !== 'Unaligned') add(f.name, f.color ?? FACTION_COLOURS[f.name] ?? partyColor(g, p.id));
  }
  if (!list.length) return undefined;
  list.sort((a, b) => b.text.length - a.text.length);
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${list.map((t) => esc(t.text)).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  cache = { key: g.parties, jur: JUR.id, re, map: new Map(list.map((t) => [t.text, t.color])) };
  return cache;
}

/** Bold, coloured party and faction names inside a piece of text. */
export function PartyText({ g, text }: { g: GameState | null | undefined; text: string }): ReactNode {
  if (!g || !text) return text;
  const t = terms(g);
  if (!t) return text;
  const out: ReactNode[] = [];
  let last = 0;
  t.re.lastIndex = 0;
  for (let m = t.re.exec(text); m; m = t.re.exec(text)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      <b key={m.index} className="ptxt" style={{ color: t.map.get(m[1]) }}>
        {m[1]}
      </b>,
    );
    last = m.index + m[1].length;
  }
  if (!out.length) return text;
  if (last < text.length) out.push(text.slice(last));
  return <Fragment>{out}</Fragment>;
}
