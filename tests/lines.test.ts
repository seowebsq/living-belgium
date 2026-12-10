import { expect, it } from 'vitest';
import { about, ofStop, ofVehicle, runs, same, serves } from '../web/src/live/lines.ts';
import type { CityEvent, Entity } from '../shared/model.ts';

const ent = (id: string, o: Partial<Entity>): Entity => ({ id, kind: 'lightrail', source: 's', label: id, lat: 0, lon: 0, t: 1, basis: 'observed', props: {}, ...o });
const evt = (source: string, props: Record<string, unknown>): CityEvent => ({ id: source, kind: 'transit-alert', source, title: '', t: 1, severity: 1, basis: 'observed', props });

it('matches a line to its vehicles, stops and alerts only within its operator and only where a feed names it', () => {
  // a Brussels tram: keyed by its timetable id, known to riders (and to the stops and messages) by its number
  const tram = ofVehicle(ent('a', { source: 'mivb-vehicles', label: '7', props: { route: 'R7' } }))!, stop = ent('st', { kind: 'station', source: 'mivb-stops', label: 'Rogier', props: { stopId: 'MIVB.1', names: ['2', '7'] } });
  expect(runs(tram, ent('b', { source: 'mivb-vehicles', label: '7', props: { route: 'R7' } }))).toBe(true); expect(runs(tram, ent('c', { source: 'delijn-vehicles', kind: 'bus', label: '7', props: { route: '7' } }))).toBe(false);
  expect(serves(tram, stop)).toBe(true); expect(same(tram, ofStop(stop)[1])).toBe(true); expect(ofStop(stop)[1].stop).toEqual({ id: 'MIVB.1', n: 'Rogier' });
  expect(about(tram, evt('mivb-messages', { lines: '3, 7' }))).toBe(true); expect(about(tram, evt('mivb-messages', { lines: '17' }))).toBe(false); expect(about(tram, evt('delijn-alerts', { lines: '7' }))).toBe(false);
  // as Brussels really has it: tram 19 and bus 21 share the key "21", and a message for line 21 is the bus's
  const t19 = ofVehicle(ent('t', { source: 'mivb-vehicles', label: '19', props: { route: '21' } }))!, b21 = ent('u', { kind: 'bus', source: 'mivb-vehicles', label: '21', props: { route: '21' } });
  expect(runs(t19, b21)).toBe(false); expect(same(t19, ofVehicle(b21)!)).toBe(false); expect(about(t19, evt('mivb-messages', { lines: '21' }))).toBe(false); expect(about(ofVehicle(b21)!, evt('mivb-messages', { lines: '21' }))).toBe(true);
  // Boston: alerts list route ids; an operator whose alerts name no line gets none
  const red = ofVehicle(ent('r', { kind: 'subway', source: 'mbta-vehicles', label: 'Red Line', props: { route: 'Red' } }))!;
  expect(about(red, evt('mbta-alerts', { routes: ['Red', 'Orange'] }))).toBe(true); expect(about(red, evt('mbta-alerts', { routes: ['Blue'] }))).toBe(false); expect(about(red, evt('mbta-slow', {}))).toBe(false);
  expect(ofVehicle(ent('d', { kind: 'bus', source: 'delijn-vehicles', label: 'De Lijn', props: {} }))).toBeNull();
});
