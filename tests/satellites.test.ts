import { expect, it } from 'vitest';
import { DOME, domePos } from '../web/src/live/world.ts';
import type { Entity } from '../shared/model.ts';

const sat = (props: Record<string, unknown>): Entity => ({ id: 's', kind: 'satellite', source: 'celestrak', label: 's', lat: 0, lon: 0, t: 1000, basis: 'estimated', props });
const at = (props: Record<string, unknown>, t = 1000) => { const p = domePos(sat(props), t, { x: 0, y: 0, z: 0 }); return [p.x, p.y, p.z].map((v) => Math.round(v) + 0); };

it('draws a satellite on the dome where it stands in the sky, and moves it on by its rates', () => {
  expect(at({ az: 0, el: 0 })).toEqual([0, 0, -DOME]); // on the northern horizon: the north edge of the dome, on the ground
  expect(at({ az: 90, el: 0 })).toEqual([DOME, 0, 0]); // east
  expect(at({ az: 200, el: 90 })).toEqual([0, DOME, 0]); // overhead
  expect(at({ az: 0, el: 10, azRate: 1, elRate: 0.5 }, 21000)).toEqual(at({ az: 20, el: 20 })); // 20 s after the fix
  expect(at({ az: 0, el: 10, azRate: 1 }, 1e9)).toEqual(at({ az: 90, el: 10 })); // a fix that stopped coming is carried 90 s at most
  expect(at({ az: 0, el: 2, elRate: -1 }, 11000)[1]).toBe(0); // and never below the ground
});
