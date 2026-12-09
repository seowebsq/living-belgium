import { expect, it } from 'vitest';
import { active, merge, type Report } from '../adapters/env/kmi.ts';

// Shaped like MeteoAlarm's feed for Belgium, December 2026: KMI files each warning in four languages.
const msg = (id: string, level: string, sent: string, expires: string, opts: { refs?: string; area?: string } = {}) => ({
  uuid: id, alert: {
    identifier: id, sender: 'kmi-irm', sent, status: 'Actual', msgType: opts.refs ? 'Update' : 'Alert', references: opts.refs,
    info: ['nl-BE', 'fr-BE', 'en-GB'].map((language) => ({
      language, event: { 'nl-BE': `${level} waarschuwing voor sneeuw ijzel`, 'fr-BE': 'Avertissement jaune de chute de neige verglas', 'en-GB': 'Yellow warning for ice snow' }[language],
      onset: '2026-12-09T07:00:00+01:00', expires, description: 'Plaatselijk gladheid door aanvriezing.', web: 'https://www.meteo.be/nl/weer/waarschuwingen/overzichtskaart-belgie',
      area: [{ areaDesc: 'Brabant', geocode: [{ value: opts.area ?? 'BE004', valueName: 'EMMA_ID' }] }],
      parameter: [{ valueName: 'awareness_level', value: level === 'Gele' ? '2; yellow; Moderate' : '1; Green; Minor' }, { valueName: 'awareness_type', value: '2; snow-ice' }],
    })),
  },
});
const now = Date.parse('2026-12-09T09:30:00+01:00');

it('keeps the newest yellow warning for the region, in its languages', () => {
  const first = msg('a', 'Gele', '2026-12-09T07:00:00+01:00', '2026-12-09T10:00:00+01:00');
  const update = msg('b', 'Gele', '2026-12-09T08:00:00+01:00', '2026-12-09T11:00:00+01:00', { refs: 'kmi-irm,a,2026-12-09T07:00:00+01:00' });
  const [w, ...rest] = active([first, update, msg('c', 'Gele', '2026-12-09T08:00:00+01:00', '2026-12-09T11:00:00+01:00', { area: 'BE34' })], 'BE004', now);
  expect(rest).toEqual([]);
  expect(w).toMatchObject({ id: 'kmi-warnings:BE004:2', title: 'Gele waarschuwing voor sneeuw ijzel', place: 'Brabant', severity: 1, end: Date.parse('2026-12-09T11:00:00+01:00'), props: { level: 'geel', titles: { en: 'Yellow warning for ice snow' } } });
});

it('drops a warning once green replaces it or it has run out', () => {
  const yellow = msg('a', 'Gele', '2026-12-09T07:00:00+01:00', '2026-12-09T11:00:00+01:00');
  expect(active([yellow, msg('b', 'Groene', '2026-12-09T09:00:00+01:00', '2026-12-09T11:00:00+01:00', { refs: 'kmi-irm,a,x' })], 'BE004', now)).toEqual([]);
  expect(active([yellow], 'BE004', Date.parse('2026-12-09T11:05:00+01:00'))).toEqual([]);
});

it('lays the nearest station over the model, and holds the model to the rain gauge', () => {
  const t = Date.parse('2026-12-09T17:20:00Z');
  const zaventem: Report = { name: 'Zaventem', km: 7.7, t: t - 20 * 60e3, tempC: 9.6, wind: { mps: 5, dir: 260, gust: 7 }, pressureHpa: 1020.9, cloud: 1 };
  const uccle: Report = { name: 'Uccle', km: 15.4, t, tempC: 9.2, humidity: 98, precip10: 0 };
  const far: Report = { name: 'Humain', km: 80, t, tempC: 7.7, precip10: 3 };
  const model = { value: { tempC: 7, humidity: 90, wx: 'rain', precipMmH: 1.2, rainMmH: 1.2, cloud: 0.9, visibilityM: 4000 }, t };
  const { value: w, basis } = merge(model, [uccle, far, zaventem])!;
  expect(basis).toBe('observed');
  expect(w).toMatchObject({ tempC: 9.6, humidity: 98, windMps: 5, pressureHpa: 1020.9, cloud: 1, visibilityM: 4000, wx: 'cloudy', precipMmH: 0, rainMmH: 0 });
  expect(merge(model, [far])).toMatchObject({ basis: 'estimated', value: { tempC: 7, wx: 'rain' } });
});
