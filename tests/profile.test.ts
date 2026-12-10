import { expect, it } from 'vitest';
import { profile } from '../web/src/ui/profile.ts';

it('samples a line over the ground and adds up only its rises, with nothing across a break', () => {
  // ground that rises 1 m for every 10 m east; z is south, so a line north must not change the height
  const p = profile([[0, 0, 100, 0, 100, 100], [0, 500, 50, 500]], (x) => x / 10, 25);
  expect(p.km).toBeCloseTo(0.25); expect(p.climb).toBe(10 + 5); expect([p.lo, p.hi]).toEqual([0, 10]);
  expect(p.d.at(-1)).toBeCloseTo(250); expect(p.e.length).toBe(4 + 4 + 1 + 2 + 1);
});
