import type { GameState } from '../engine/types';
import { JUR } from '../engine/jur';
import { budgetOutlook, emptyDraft, portfolioSpend, stateFinances } from '../engine/budget';
import { PORTFOLIOS } from '../data/australia';
import { pollAverage } from '../engine/polls';
import { playerBloc, player } from '../engine/helpers';
import { leadershipStability } from '../engine/destab';
import { leaderKey } from '../engine/leadership';

/** The numbers on the top bar and the political screen, worked out once per week. */
const cache = new WeakMap<object, ReturnType<typeof compute>>();
export function nationFigures(g: GameState) {
  const key = g.national as object;
  const hit = cache.get(key);
  if (hit && hit.date === g.date && hit.pc === g.player.pc) return hit;
  const v = compute(g);
  cache.set(key, v);
  return v;
}

function compute(g: GameState) {
  const me = player(g);
  let out: ReturnType<typeof budgetOutlook> | null = null;
  try {
    out = budgetOutlook(g, emptyDraft(g));
  } catch {
    out = null;
  }
  const avg = pollAverage(g);
  const bloc = playerBloc(g);
  const support = (avg.primary as Record<string, number>)[bloc] ?? 0;
  return {
    date: g.date,
    pc: g.player.pc,
    support,
    stability: leadershipStability(g, leaderKey(me.party)),
    revenue: out?.revenue ?? 0,
    spending: out?.spending ?? 0,
    balance: out?.balanceNow ?? 0,
    debtBn: out?.debtBn ?? 0,
    debtPct: out?.debtPct ?? 0,
    gdp: out?.gdp ?? 0,
    spend: spendCategories(g),
  };
}

/** Billions, with a sign when asked. */
export function bn(v: number, sign = false) {
  const a = Math.abs(v);
  const t = a >= 100 ? a.toFixed(0) : a >= 10 ? a.toFixed(1) : a.toFixed(2);
  return `${v < 0 ? '−' : sign ? '+' : ''}$${t}bn`;
}

export const SPEND_CATS = [
  { id: 'bureaucracy', name: 'Bureaucracy', icon: 'columns', re: /other|admin|govern|premier|treasury|central/i },
  { id: 'defence', name: 'Defence', icon: 'shield', re: /defen/i },
  { id: 'security', name: 'Security', icon: 'police', re: /justice|police|law|order|safety|correct/i },
  { id: 'education', name: 'Education', icon: 'cap', re: /educ|school|skill/i },
  { id: 'health', name: 'Healthcare', icon: 'hospital', re: /health|hospital/i },
  { id: 'welfare', name: 'Welfare', icon: 'family', re: /social|ndis|welfare|disab|famil|commun|housing/i },
] as const;

/** Government spending in six broad categories, in $bn a year. */
export function spendCategories(g: GameState): { id: string; name: string; icon: string; value: number | null; note?: string }[] {
  let lines: { id: string; name: string; value: number }[] = [];
  try {
    lines = JUR.state ? stateFinances(g).spendLines.map((l) => ({ id: l.id, name: l.name, value: l.value })) : PORTFOLIOS.map((p) => ({ id: p.id, name: p.name, value: portfolioSpend(g, p.id) }));
  } catch {
    lines = [];
  }
  const used = new Set<string>();
  const res = SPEND_CATS.map((c) => {
    const hits = lines.filter((l) => !used.has(l.id) && (c.re.test(l.id) || c.re.test(l.name)) && !(c.id === 'bureaucracy' && /defen/i.test(l.name) && !JUR.mmp));
    for (const h of hits) used.add(h.id);
    return { id: c.id, name: c.name, icon: c.icon, value: hits.length ? hits.reduce((a, h) => a + h.value, 0) : null as number | null, note: undefined as string | undefined };
  });
  // New Zealand books defence with foreign affairs and core government: split it out at about a fifth
  if (JUR.mmp) {
    const b = res.find((r) => r.id === 'bureaucracy')!;
    const d = res.find((r) => r.id === 'defence')!;
    if (b.value !== null && d.value !== null && d.value === b.value) {
      d.value = b.value * 0.22;
      b.value = b.value * 0.78;
    } else if (b.value !== null && d.value === null) {
      d.value = b.value * 0.22;
      b.value = b.value * 0.78;
    }
  }
  for (const r of res) if (r.value === null && r.id === 'defence') r.note = 'A federal responsibility';
  return res;
}
