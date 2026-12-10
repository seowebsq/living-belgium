import { expect, it } from 'vitest';
import { sortNear } from '../web/src/ui/near.ts';
import type { CityEvent, Entity } from '../shared/model.ts';

const ent = (id: string, kind: Entity['kind'], d: number) => ({ id, kind, source: 's', label: id, lat: 0, lon: 0, t: 1, basis: 'observed' as const, props: {}, d });
const evt = (id: string, kind: CityEvent['kind'], o: Partial<CityEvent> = {}): CityEvent => ({ id, kind, source: 's', title: id, t: 1, severity: 1, basis: 'observed', props: {}, ...o });

it('splits what is near into stops, what is on (soonest first) and disruptions (worst first), without what has ended', () => {
  const s = sortNear({ entities: [ent('cam', 'camera', 10), ent('a', 'station', 20), ent('b', 'station', 90)], weather: null,
    events: [{ ...evt('late', 'concert', { start: 900 }), d: 5 }, { ...evt('soon', 'market', { start: 200 }), d: 50 }, { ...evt('gone', 'concert', { end: 50 }), d: 5 }, { ...evt('jam', 'traffic'), d: 30 }, { ...evt('pothole', '311'), d: 1 }],
    alerts: [evt('storm', 'weather-alert', { severity: 3 }), evt('jam', 'traffic')] }, 100);
  expect(s.stops.map((x) => x.id)).toEqual(['a', 'b']); expect(s.events.map((x) => x.id)).toEqual(['soon', 'late']); expect(s.disruptions.map((x) => x.id)).toEqual(['storm', 'jam']);
});
