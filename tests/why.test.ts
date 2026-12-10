import { expect, it } from 'vitest';
import { why } from '../web/src/ui/why.ts';

it('says where a vehicle or an event comes from, what is worked out, and when its source has gone quiet', () => {
  expect(why('vehicle', 'estimated')).toEqual(['{source} gives no position for this. It is placed from its timetable and any reported delay, last updated {age}.']);
  expect(why('event', 'observed', 'stale')).toEqual(['Published by {source} {age}.', '{source} is not responding right now, so this may be out of date.']);
  expect(why('vehicle', 'simulated', 'ok')[0]).not.toContain('{source}'); expect(why('event', 'nonsense')).toEqual([]);
});
