import { expect, it } from 'vitest';
import { Intelligence } from '../../../server/src/intel/engine.ts';
import { Store } from '../../../server/src/core/store.ts';
import type { CityEvent, Entity } from '../../../shared/model.ts';
import { RULES } from '../rules.ts';

const now = Date.parse('2026-12-09T08:30:00+01:00');
const run = (f: (s: Store) => void) => { const s = new Store(); f(s); new Intelligence(s, null, RULES).tick(now); return [...s.observations.values()].map((x) => `${x.certainty}: ${x.text}`); };
const gauge = (id: string, status: string, cm: string): Entity => ({ id, kind: 'gauge', source: 'waterinfo-levels', label: 'Zenne, ' + id, lat: 50.93, lon: 4.42, t: now - 6e4, basis: 'observed', props: { status, readings: [{ name: 'Waterpeil', value: '9.10', unit: 'm TAW' }, { name: 'Laatste uur', value: cm, unit: 'cm' }] } });
const event = (id: string, o: Partial<CityEvent>): CityEvent => ({ id, kind: 'transit-alert', source: 'nmbs-alerts', title: 'Vilvoorde - Mechelen: Vertragingen', t: now - 3600e3, severity: 1, basis: 'observed', props: {}, ...o });

it('says nothing on a quiet day', () => expect(run((s) => {
  s.setEnv({ key: 'weather', value: { precipMmH: 0, gustMps: 3 }, t: now, source: 'weather-now', basis: 'observed' }); s.putEntity(gauge('a', 'stabiel', '0'));
  s.setEnv({ key: 'trains', value: { departures: 14, late: 1, cancelled: 0, worstMin: 6 }, t: now, source: 'nmbs-trains', basis: 'observed' });
})).toEqual([]));

it('speaks of its own stations, its water, the NMBS and the KMI', () => {
  const o = run((s) => {
    s.setEnv({ key: 'weather', value: { precipMmH: 1.8 }, t: now, source: 'weather-now', basis: 'observed' }); for (const g of 'abc') s.putEntity(gauge(g, 'stijgend', g === 'b' ? '+11' : '+3')); s.putEntity(gauge('d', 'stabiel', '0'));
    s.setEnv({ key: 'trains', value: { departures: 14, late: 6, cancelled: 1, worstMin: 22 }, t: now, source: 'nmbs-trains', basis: 'observed' });
    s.putEvent(event('nmbs-alerts:1', {})); s.putEvent(event('nmbs-alerts:2', { title: 'Zottegem - Burst: Vertragingen' })); /* far from here: not passed on */ s.putEvent(event('kmi-warnings:BE004:wind', { kind: 'weather-alert', source: 'kmi-warnings', title: 'Gele waarschuwing voor wind', start: now - 3600e3, end: now + 3600e3, basis: 'estimated' }));
  });
  expect(o).toEqual([
    'correlation: Het regent en het water stijgt op 3 van de 4 meetpunten.',
    'observed: Zenne, b: het water steeg 11 cm in het laatste uur.',
    'observed: 6 van de 14 treinen uit Vilvoorde en Brussels Airport - Zaventem vertrekken het komende uur met minstens 5 minuten vertraging, en 1 is afgeschaft.',
    'observed: NMBS: Vilvoorde - Mechelen: Vertragingen.',
    'observed: KMI: Gele waarschuwing voor wind, tot 09:30.',
  ]);
});

it('says when the motorways run slow, and names the slowest', () => {
  const m = (value: object) => (s: Store) => s.setEnv({ key: 'motorways', value, t: now, source: 'motorway-speeds', basis: 'observed' });
  const texts = (value: object) => run(m(value)).map((x: any) => (typeof x === 'string' ? x : `${x.certainty}: ${x.text}`));
  expect(texts({ sites: 80, slow: 12, jammed: 4, worst: { label: 'R0 kmpt 23,7', kmh: 9 } })).toEqual(['observed: Op 12 van de 80 meetpunten op de snelwegen rijdt het verkeer trager dan 50 km/u, op 4 trager dan 25.', 'observed: Traagst op de snelwegen: R0 kmpt 23,7, 9 km/u.']);
  expect(texts({ sites: 80, slow: 3, jammed: 0, worst: { label: 'E19 kmpt 8,1', kmh: 41 } })[0]).toBe('observed: Op 3 van de 80 meetpunten op de snelwegen rijdt het verkeer trager dan 50 km/u.');
  expect(texts({ sites: 80, slow: 2, jammed: 1, worst: { label: 'E19 kmpt 8,1', kmh: 12 } })).toEqual([]);     // two slow carriageways are an ordinary hour
});
