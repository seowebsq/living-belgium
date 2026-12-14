import { it, expect } from 'vitest';
import { Rush } from '../web/src/live/rush.ts';

it('ignores repeated damage and keeps footsteps out of the smash chain', () => {
  const run = new Rush(0);
  run.hit(0, 50, true);
  run.hit(2000, 0, true);
  run.hit(3999, 1, false);
  expect(run.points).toBe(110);
  run.hit(4000, 1, true);
  expect(run.combo).toBe(1);
  expect(run.points).toBe(210);
});

it('caps the multiplier and retains the peak after expiry', () => {
  const run = new Rush(0);
  for (let i = 0; i < 6; i++) run.hit(i * 2000, 1, true);
  expect(run.points).toBe(2000);
  expect(run.chainLeft(14000)).toBe(0);
  expect(run.combo).toBe(0);
  expect(run.peak).toBe(5);
});

it('ends exactly sixty seconds after starting, even across a skipped frame', () => {
  const run = new Rush(1234);
  expect(run.seconds(1234)).toBe(60);
  run.hit(61233, 1, true);
  run.hit(61234, 1, true);
  run.hit(70000, 1, false);
  expect(run.seconds(70000)).toBe(0);
  expect(run.points).toBe(100);
});
