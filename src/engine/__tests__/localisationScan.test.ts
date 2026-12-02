import { it, expect } from 'vitest';
import { applyJurisdiction } from '../jurisdiction';
import { registerSystems } from '../electoral';
import { POLICY_AREAS } from '../../data/policies';
import * as CAT from '../../data/catalogue';
import { termsText } from '../terms';
const TOK: Record<string, RegExp> = {
  nz: /\b(icare|NSW|New South Wales|Sydney|Medicare|TAFE|Centrelink|Opal|iVote|Minns|Hunter Valley|WorkCover|stamp duty|payroll tax|Legislative Council|GST|state government|State Government|AUKUS|Anzac Day)\b/,
  st: /\b(icare|NSW|New South Wales|Sydney|Opal|iVote|Minns|Hunter|Illawarra|Macquarie Street|Service NSW|Western Sydney|ClubsNSW|Eraring|Newcastle|Wollongong)\b/,
};
it('no other jurisdiction’s place names leak into a parliament’s policy book', () => {
  const bad: string[] = [];
  registerSystems(null);
  for (const j of ['nz', 'wa', 'sa', 'tas', 'act', 'nt', 'vic', 'qld']) {
    applyJurisdiction(j as never);
    const txt = JSON.stringify([POLICY_AREAS, CAT]);
    const re = new RegExp((j === 'nz' ? TOK.nz : TOK.st).source, 'g');
    const strs = txt.match(/"(?:[^"\\]|\\.)*"/g) ?? [];
    const hits: Record<string, number> = {};
    for (const s0 of strs) {
      const s = termsText(j, JSON.parse(s0));
      const m = s.match(re);
      if (m) for (const x of m) { const k = x + ' :: ' + s.slice(0, 110); hits[k] = (hits[k] ?? 0) + 1; }
    }
    for (const k of Object.keys(hits)) bad.push(`${j}: ${k}`);
  }
  expect(bad).toEqual([]);
}, 120000);

it('an office title never swallows the rest of a sentence (New Zealand spokespeople)', () => {
  const out = termsText('nz', 'Shadow Minister for Agriculture Patrick Hapeta holds Wigram with a 3.5% swing to him');
  expect(out).toContain('3.5% swing');
  expect(out).not.toMatch(/3 Spokesperson/);
});
