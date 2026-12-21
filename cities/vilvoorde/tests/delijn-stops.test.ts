import { expect, it } from 'vitest';
import { busDepartures, busStopsNear, type Timetable } from '../adapters/transit/_delijn-stops.ts';
import { sortNear } from '../../../web/src/ui/near.ts';

// Thursday 17 December 2026, 12:00 in Vilvoorde (11:00 UTC)
const NOON = Date.UTC(2026, 11, 17, 11, 0, 0);
const TT: Timetable = {
  t: NOON,
  stops: [['A1', 'Kerkhof', 50.9406, 4.4307], ['A2', 'Kerkhof', 50.9407, 4.4309], ['B1', 'Station', 50.9245, 4.4328]],
  trips: [['t-today', 'S1', '82', '#123456', 'Mechelen'], ['t-other-day', 'S2', '1', '', 'Houtem'], ['t-late-night', 'S3', 'N', '', 'Brussel']],
  // A1: 12:10 today, 12:05 on a service that does not run today. A2: 24:20 of yesterday's service, which is 00:20 today.
  times: [[0, 12 * 3600 + 600, 1, 12 * 3600 + 300], [2, 24 * 3600 + 1200], []],
  days: { '20261217': ['S1'], '20261216': ['S3'], '20261218': ['S2'] },
};

it('lists a stop\'s buses of today\'s services, with the delay of the realtime feed', () => {
  const d = busDepartures('DELIJN.A1.A2', NOON, 12, TT, new Map([['t-today', 180]]));
  expect(d.map((x) => [x.route, x.headsign, x.minutes, x.status, x.basis])).toEqual([['82', 'Mechelen', 13, '+3 min', 'estimated']]);
  // without a delay it is the timetable's time, and says so
  expect(busDepartures('DELIJN.A1', NOON, 12, TT, new Map())[0]).toMatchObject({ minutes: 10, basis: 'scheduled', status: '' });
  // a bus after midnight belongs to yesterday's service
  const night = busDepartures('DELIJN.A2', NOON - 12 * 3600e3 + 10 * 60e3, 12, TT, new Map());
  expect(night.map((x) => [x.route, x.minutes])).toEqual([['N', 10]]);
});

it('gives the poles of one name as one stop, nearest first, and leaves room for the train', () => {
  const near = busStopsNear(50.9406, 4.4307, 500, NOON, TT);
  expect(near.map((e) => [e.label, e.props.stopId, e.d])).toEqual([['Kerkhof', 'DELIJN.A1.A2', 0]]);
  const bus = (d: number) => ({ ...near[0], d }), train = { ...near[0], source: 'nmbs-stations', label: 'Vilvoorde', d: 1790 };
  const s = sortNear({ entities: [bus(100), bus(200), bus(300), bus(400), train], events: [], weather: null, alerts: [] }, NOON);
  expect(s.stops.map((e) => e.d)).toEqual([100, 1790, 200, 300]);
});
