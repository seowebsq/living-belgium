import { expect, it } from 'vitest';
import { running } from '../web/src/ui/running.ts';

it('judges the weather for a run by the worst of it', () => {
  expect(running({ tempC: 14, feelsC: 13, windMps: 3, gustMps: 6, precipMmH: 0, wx: 'cloudy' })).toEqual({ level: 'good' });
  expect(running({ tempC: 2, feelsC: -2.9, windMps: 5.7, gustMps: 9.9, wx: 'cloudy' })).toEqual({ level: 'fair', why: 'cold' });
  expect(running({ tempC: 12, wx: 'rain', precipMmH: 1 })).toEqual({ level: 'fair', why: 'rain' });
  expect(running({ tempC: 12, wx: 'rain', precipMmH: 6 })).toEqual({ level: 'poor', why: 'rain' });
  expect(running({ tempC: 26, feelsC: 31, wx: 'clear' })).toEqual({ level: 'poor', why: 'heat' });
  expect(running({ tempC: 20, feelsC: 25, wx: 'clear' })).toEqual({ level: 'fair', why: 'heat' });
  expect(running({ tempC: 10, windMps: 10, gustMps: 22, wx: 'cloudy' })).toEqual({ level: 'poor', why: 'wind' });
  expect(running({ tempC: 10, windMps: 10, gustMps: 12, wx: 'cloudy' })).toEqual({ level: 'fair', why: 'wind' });
  expect(running({ tempC: 18, wx: 'thunder', precipMmH: 8 })).toEqual({ level: 'poor', why: 'thunder' });
  expect(running({ tempC: -1, feelsC: -4, wx: 'snow' })).toEqual({ level: 'poor', why: 'snow' });
  expect(running({ tempC: 8, wx: 'fog' })).toEqual({ level: 'fair', why: 'fog' });
  expect(running(undefined)).toBeNull(); expect(running({ wx: 'clear' })).toBeNull();
});
