import { expect, it } from 'vitest';
import { riverView } from '../web/src/ui/senne.ts';

it('frames mapped river geometry and converts north to scene z', () => {
  expect(riverView({ lines: [[-100, 200, 300, 600], [0, -200, 100, 400]] })).toEqual({ x: 100, z: -200, dist: 1800, tilt: 25, az: 0 });
});

it('rejects missing, empty and malformed river geometry', () => {
  for (const data of [null, {}, { lines: [] }, { lines: [[]] }, { lines: [[1, 2, 3]] }, { lines: [[1, 2, NaN, 4]] }, { lines: [['1', 2, 3, 4]] }]) expect(riverView(data)).toBeNull();
});
