import { expect, test } from 'vitest';
import { floodLevels, nearestLevel } from '../web/src/live/flood.ts';

test('a basin fills over the lowest connected sill, with no row wrapping', () => {
  const heights = new Float32Array([0, 7, 1, 0, 3, 1]);
  const sea = new Uint8Array([1, 0, 0, 0, 0, 0]);
  expect([...floodLevels(3, heights, sea)]).toEqual([0, 70, 30, 0, 30, 30]);
});

test('high ridges block diagonal flow even at peak surge', () => {
  const heights = new Float32Array([-1, 13, 14, 0]);
  expect([...floodLevels(2, heights, new Uint8Array([1, 0, 0, 0]))]).toEqual([0, 255, 255, 255]);
});

test('counts a flood from the gauge nearest the centre that reports a level in metres', () => {
  const g = (label: string, lat: number, value: string, unit: string) => ({ label, lat, lon: 4.35, props: { readings: [{ name: 'Waterpeil', value, unit }] } });
  expect(nearestLevel([g('far', 51.2, '9.10', 'm TAW'), g('near', 50.86, '12.34', 'm TAW'), g('flow', 50.85, '3.2', 'm³/s'), g('broken', 50.85, 'x', 'm TAW')], 50.85, 4.35)).toEqual({ name: 'near', level: 12.34, unit: 'm TAW' });
  expect(nearestLevel([], 50.85, 4.35)).toBeNull();
});
