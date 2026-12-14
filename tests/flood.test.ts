import { expect, test } from 'vitest';
import { floodLevels } from '../web/src/live/flood.ts';

test('a basin fills over the lowest connected sill, with no row wrapping', () => {
  const heights = new Float32Array([0, 7, 1, 0, 3, 1]);
  const sea = new Uint8Array([1, 0, 0, 0, 0, 0]);
  expect([...floodLevels(3, heights, sea)]).toEqual([0, 70, 30, 0, 30, 30]);
});

test('high ridges block diagonal flow even at peak surge', () => {
  const heights = new Float32Array([-1, 13, 14, 0]);
  expect([...floodLevels(2, heights, new Uint8Array([1, 0, 0, 0]))]).toEqual([0, 255, 255, 255]);
});
