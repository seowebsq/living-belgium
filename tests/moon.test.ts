import { expect, it } from 'vitest';
import * as THREE from 'three';
import { MOON, moonPose } from '../web/src/live/moon.ts';
import { sunMoon } from '../web/src/engine/sky.ts';

it('hangs the Moon where it stands in the sky, near side to the city, and hides it below the horizon', () => {
  const lat = 50.85, lon = 4.35, day = Date.UTC(2026, 11, 21, 22, 30); // Brussels, three days before full moon: high in the south-southwest
  const p = moonPose(day, lat, lon), m = sunMoon(day, lat, lon).moon, x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(); p.rot.extractBasis(x, y, z);
  expect(m.alt).toBeGreaterThan(50); expect(p.up).toBe(1); expect(p.pos.length()).toBeCloseTo(MOON.dist, 3);
  expect(p.pos.y / MOON.dist).toBeCloseTo(Math.sin((m.alt * Math.PI) / 180), 6); expect(p.pos.x).toBeLessThan(0); expect(p.pos.z).toBeGreaterThan(0); // west of south
  expect(x.dot(p.pos.clone().normalize())).toBeCloseTo(-1, 6); expect(x.dot(y)).toBeCloseTo(0, 6); expect(y.y).toBeGreaterThan(0); // the middle of the map looks back at the city, north up
  expect(p.sun.dot(p.pos.clone().normalize())).toBeLessThan(-0.5); // nearly full: the Sun stands behind the city as seen from the Moon
  expect(moonPose(day + 12 * 3600e3, lat, lon).up).toBe(0); // the next morning it has set
});
