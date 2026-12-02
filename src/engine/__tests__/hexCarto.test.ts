import { describe, it, expect } from 'vitest';
import { applyJurisdiction } from '../jurisdiction';
import { hexLayout } from '../../ui/hexCarto';
import { GEO } from '../../data/geo';

describe('the proportional map (squares in offset rows)', () => {
  for (const j of ['federal', 'nsw', 'vic', 'qld', 'wa', 'sa', 'tas', 'act', 'nt', 'nz'] as const) {
    it(`${j}: every seat has its own hexagon, and each state or electorate is one piece`, () => {
      applyJurisdiction(j);
      const L = hexLayout()!;
      expect(L, j).toBeTruthy();
      const ids = Object.keys(GEO.seats).filter((id) => GEO.seats[id]?.label?.main);
      expect(Object.keys(L.pos).length).toBe(ids.length);
      const seen = new Set(Object.values(L.pos).map((p) => `${Math.round(p[0] / (L.W / 4))},${Math.round(p[1] / (L.R / 2))}`));
      expect(seen.size).toBe(ids.length);
      // each group joined up through neighbouring hexagons (New Zealand's two islands apart)
      const by: Record<string, string[]> = {};
      for (const [id, g] of Object.entries(L.group)) (by[g] = by[g] ?? []).push(id);
      for (const [g, list] of Object.entries(by)) {
        const left = new Set(list.slice(1));
        const st = [list[0]];
        while (st.length) {
          const a = L.pos[st.pop()!];
          for (const b of [...left]) if (Math.hypot(L.pos[b][0] - a[0], L.pos[b][1] - a[1]) < L.W * 1.15) { left.delete(b); st.push(b); }
        }
        if (j === 'nz' && g === 'all') expect(left.size, `${j} ${g}`).toBeLessThan(list.length * 0.6);
        else expect(left.size, `${j} ${g}`).toBe(0);
      }
    });
  }
  applyJurisdiction('federal');
});
