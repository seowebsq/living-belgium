import { expect, test } from 'vitest';
import { MODELS } from '../web/src/live/models.ts';

test('close-range miniatures add detail without changing the footprint', () => {
  const near = Object.keys(MODELS).filter((k) => k.endsWith('+'));
  expect(near.length).toBeGreaterThan(0);
  for (const k of near) {
    const far = MODELS[k.slice(0, -1)], n = MODELS[k], a = far.geo.boundingBox!, b = n.geo.boundingBox!;
    expect(n.len).toBe(far.len);
    expect(n.geo.getAttribute('position').count).toBeGreaterThan(far.geo.getAttribute('position').count);
    expect(Array.from(n.geo.getAttribute('normal').array).every(Number.isFinite)).toBe(true);
    expect(b.min.y).toBeGreaterThanOrEqual(-1e-6); // wheels rest on the ground, not under it
    expect(Math.abs(b.max.z - b.min.z - (a.max.z - a.min.z))).toBeLessThan(0.5);
  }
});
