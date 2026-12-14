import { afterEach, expect, it } from 'vitest';
import { DAMAGE, destruction, buildingCenters } from '../web/src/engine/destruction.ts';
import { moveMonster } from '../web/src/live/rampage.ts';
import { City } from '../web/src/engine/tiles.ts';
import * as THREE from 'three';

afterEach(() => destruction.reset());

it('gives every roof and wall vertex of a baked material run one collapse sample', () => {
  const p = Int16Array.from([-1600, 0, -1600, 0, 1600, 100, -1600, 100, 1600, 100, 1600, 100, 8000, 0, 8000, 0, 9600, 100, 9600, 100]);
  const a = Uint8Array.from([1, 21, 10, 0, 1, 21, 10, 0, 1, 21, 10, 0, 1, 22, 10, 0, 1, 22, 10, 0]);
  expect(Array.from(buildingCenters(p, a, 500, -500))).toEqual([500, -500, 500, -500, 500, -500, 1050, 50, 1050, 50]);
});

it('collapses only hit areas progressively, including world coordinates away from the origin', () => {
  destruction.begin(850, -1200); expect(destruction.hitBox(750, -1300, 950, -1100)).toBeGreaterThan(0);
  expect(destruction.sample(850, -1200)).toBe(0);
  destruction.tick(.575); expect(destruction.sample(850, -1200)).toBeCloseTo(.5);
  destruction.tick(.575); expect(destruction.sample(850, -1200)).toBe(1);
  expect(destruction.sample(1100, -1200)).toBe(0); expect(destruction.sample(100000, 100000)).toBe(0);
});

it('keeps damage between attacks and restores every cell at the end and on restart', () => {
  destruction.begin(0, 0); destruction.hitBox(-100, -100, 100, 100); destruction.tick(2);
  expect(destruction.hitBox(-100, -100, 100, 100)).toBe(0);
  destruction.hitBox(400, 400, 600, 600); destruction.tick(2); expect(destruction.sample(0, 0)).toBe(1);
  destruction.reset(); expect(destruction.sample(0, 0)).toBe(0); expect(DAMAGE.uDamageOn.value).toBe(0);
  destruction.begin(0, 0); expect(destruction.sample(500, 500)).toBe(0);
  expect(destruction.hitBox(-100, -100, 100, 100)).toBeGreaterThan(0);
});

it('ignores footprints outside the arena and invalid bounds', () => {
  destruction.begin(0, 0);
  for (const [x, z, x1, z1] of [[100000, 100000, 100010, 100010], [100, 0, -100, 0], [0, 100, 0, -100], [NaN, 0, 2, 2]]) expect(destruction.hitBox(x, z, x1, z1)).toBe(0);
  expect(destruction.sample(0, 0)).toBe(0);
});

it('crushes whole intersected city buildings and lowers their picking bounds, then restores them', () => {
  const city = Object.assign(Object.create(City.prototype) as City, { frame: 1 });
  // A 300m warehouse whose roof corners lie outside a 100m smash radius.
  Object.assign(city, { tiles: new Map([['b0_0', { key: 'b0_0', state: 2, used: 1, cx: 0, cz: 0, info: Int16Array.from([-600, -600, 600, 600, 0, 320, 0]), names: ['Warehouse'] }]]) });
  const ray = new THREE.Ray(new THREE.Vector3(0, 200, 0), new THREE.Vector3(0, -1, 0));
  expect(city.pick(ray)?.top).toBe(80); destruction.begin(0, 0);
  expect(city.crush(500, 500, 100)).toBe(0); expect(city.crush(0, 0, 100)).toBeGreaterThan(0); destruction.tick(2);
  expect(destruction.sample(150, 150)).toBe(1); expect(city.pick(ray)?.top).toBeCloseTo(3.2);
  destruction.reset(); expect(city.pick(ray)?.top).toBe(80);
});

it('collapses the corners as well as the centre of a warehouse wider than a smash', () => {
  destruction.begin(0, 0); expect(destruction.hitBox(-150, -150, 150, 150)).toBeGreaterThan(0); destruction.tick(2);
  for (const [x, z] of [[0, 0], [-150, -150], [150, -150], [-150, 150], [150, 150]]) expect(destruction.sample(x, z)).toBe(1);
  expect(destruction.sample(200, 200)).toBe(0); expect(destruction.hitBox(-150, -150, 150, 150)).toBe(0);
  destruction.reset(); expect(destruction.sample(150, 150)).toBe(0);
});

it('walks and turns in the facing direction with frame-rate-independent controls', () => {
  const origin = { x: 100, z: 300 }, a = { ...origin, angle: 0 }, b = { ...origin, angle: 0 };
  for (let i = 0; i < 10; i++) moveMonster(a, 1, 0, .1, origin);
  for (let i = 0; i < 100; i++) moveMonster(b, 1, 0, .01, origin);
  expect(a.x).toBe(100); expect(a.z).toBeCloseTo(405); expect(b.z).toBeCloseTo(a.z);
  moveMonster(a, 0, 1, .1, origin); expect(a.angle).toBeCloseTo(.15);
  const before = a.x; moveMonster(a, 1, 0, .1, origin); expect(a.x).toBeGreaterThan(before);
});

it('bounds movement inside the damage field and cannot jump after a stalled frame', () => {
  const origin = { x: -300, z: 600 }, pose = { x: -300, z: 2349, angle: 0 };
  moveMonster(pose, 1, 0, 10, origin); expect(Math.hypot(pose.x - origin.x, pose.z - origin.z)).toBeCloseTo(1750);
  expect(moveMonster(pose, 1, 0, .1, origin)).toBe(false);
  expect(moveMonster(pose, -1, 0, .1, origin)).toBe(true);
});
