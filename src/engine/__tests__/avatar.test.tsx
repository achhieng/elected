import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Avatar, AVATAR_LABELS, HEADS } from '../../ui/Avatar';
import { AVATAR_COUNTS, randomAvatar } from '../people';
import { Rng } from '../rng';
import type { AvatarSpec } from '../types';

const base: AvatarSpec = { skin: 2, head: 0, ears: 1, eyes: 5, brows: 0, nose: 0, mouth: 0, hair: 2, hairColor: 1, facialHair: 0, glasses: 0, clothing: 0, accessory: 0, bg: 0 };

describe('character portraits', () => {
  it('every option has a label and draws something', () => {
    for (const cat of Object.keys(AVATAR_COUNTS) as (keyof AvatarSpec)[]) {
      expect(AVATAR_LABELS[cat].length, cat).toBe(AVATAR_COUNTS[cat]);
      for (let i = 0; i < AVATAR_COUNTS[cat]; i++) {
        const svg = renderToStaticMarkup(<Avatar spec={{ ...base, [cat]: i }} />);
        expect(svg, `${cat} ${i}`).not.toMatch(/NaN|undefined/);
      }
    }
  });
  it('every hairstyle and hat draws on every face shape', () => {
    expect(AVATAR_COUNTS.head).toBe(HEADS.length);
    for (let head = 0; head < HEADS.length; head++) {
      for (let hair = 0; hair < AVATAR_COUNTS.hair; hair++)
        for (const hat of [0, 3, 9]) {
          const svg = renderToStaticMarkup(<Avatar spec={{ ...base, head, hair, hat, facialHair: hair % AVATAR_COUNTS.facialHair, glasses: hair % AVATAR_COUNTS.glasses }} />);
          expect(svg).not.toMatch(/NaN|undefined/);
        }
    }
  });
  it('older saves without eye colour or hats still draw, and old hat accessories become hats', () => {
    const svg = renderToStaticMarkup(<Avatar spec={{ ...base, accessory: 1 }} />);
    expect(svg).toContain('#8E6640');
    const r = new Rng(3);
    for (let i = 0; i < 40; i++) {
      const a = randomAvatar(r, i % 2 ? 'Male' : 'Female', 30 + i, i % 3 ? 'Anglo-Australian' : 'Aboriginal');
      for (const k of Object.keys(AVATAR_COUNTS) as (keyof AvatarSpec)[]) expect((a[k] ?? 0) < AVATAR_COUNTS[k], k).toBe(true);
    }
  });
});
