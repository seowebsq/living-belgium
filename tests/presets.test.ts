import { expect, it } from 'vitest';
import { presets } from '../web/src/ui/presets.ts';
import { sunMoon } from '../web/src/engine/sky.ts';
import { hourIn } from '../web/src/ui/dom.ts';

it('offers each replay moment on the latest recorded day that has it, sunset from the sun itself', () => {
  const to = Date.UTC(2026, 11, 9, 23, 0), p = Object.fromEntries(presets({ from: to - 3 * 86400e3, to }));
  expect(Object.keys(p)).toEqual(['Morning commute', 'Sunset', 'Last trains']);
  expect(hourIn(p['Morning commute'])).toBeCloseTo(8, 1); expect(to - p['Morning commute']).toBeLessThan(86400e3);
  expect(Math.abs(sunMoon(p['Sunset']).sun.alt + 0.833)).toBeLessThan(0.3); expect(sunMoon(p['Sunset'] - 30 * 60e3).sun.alt).toBeGreaterThan(0); expect(to - p['Sunset']).toBeLessThan(86400e3);
  // a recording of only the last hour reaches none of them
  expect(presets({ from: to - 3600e3, to })).toEqual([]);
});
