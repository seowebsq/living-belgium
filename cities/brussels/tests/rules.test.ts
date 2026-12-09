import { expect, it } from 'vitest';
import { Intelligence } from '../../../server/src/intel/engine.ts';
import { Store } from '../../../server/src/core/store.ts';
import type { CityEvent, Entity } from '../../../shared/model.ts';
import { RULES } from '../rules.ts';

// a Wednesday at 08:30 in Brussels
const now = Date.parse('2026-12-09T08:30:00+01:00');
const ev = (id: string, o: Partial<CityEvent>): CityEvent => ({ id, kind: '311', source: 'fixmystreet', title: 'Openbare netheid: sluikstorten', place: 'Rue Haute - Hoogstraat', t: now - 6e5, severity: 0, basis: 'observed', props: { topic: 'litter' }, lat: 50.84, lon: 4.35, ...o });
const en = (id: string, o: Partial<Entity>): Entity => ({ id, kind: 'sensor', source: 's', label: id, t: now - 6e4, basis: 'observed', props: {}, lat: 50.85, lon: 4.35, ...o });
const run = (f: (s: Store) => void, at = now) => { const s = new Store(); f(s); new Intelligence(s, null, RULES).tick(at); return [...s.observations.values()]; };
const weather = (s: Store, value: object) => s.setEnv({ key: 'weather', value, t: now, source: 'weather-now', basis: 'estimated' });
const gauge = (id: string, status: string, cm: string) => en(id, { kind: 'gauge', source: 'waterinfo-levels', label: 'Zenne, ' + id, props: { status, readings: [{ name: 'Waterpeil', value: '4.65', unit: 'm TAW' }, { name: 'Laatste uur', value: cm, unit: 'cm' }] } });

it('says nothing on a quiet day', () => expect(run((s) => {
  weather(s, { gustMps: 3, precipMmH: 0, tempC: 10 }); s.putEntity(gauge('a', 'stabiel', '0'));
  s.putEntity(en('n', { source: 'irceline', label: 'Luchtmeetpunt Arts-Loi', props: { readings: [{ name: 'Stikstofdioxide', value: 30, unit: 'µg/m³' }] } }));
  s.putEvent(ev('one', {})); s.putEvent(ev('c', { kind: 'road-closure', source: 'brussels-works', title: 'Beide rijrichtingen afgesloten', start: now - 9 * 86400e3, end: now + 86400e3 }));
})).toEqual([]));

it('sets rain beside rising water as a coincidence, and names a gauge that rises fast', () => {
  const o = run((s) => { weather(s, { precipMmH: 2.4, wx: 'rain' }); s.putEntity(gauge('a', 'stijgend', '+3')); s.putEntity(gauge('b', 'stijgend', '+12')); s.putEntity(gauge('c', 'stijgend', '+4')); s.putEntity(gauge('d', 'stabiel', '0')); });
  expect(o.find((x) => x.id === 'water-rain')).toMatchObject({ text: 'Het regent en het water stijgt op 3 van de 4 meetpunten.', certainty: 'correlation' });
  expect(o.find((x) => x.id === 'water-fast:b')).toMatchObject({ text: 'Zenne, b: het water steeg 12 cm in het laatste uur.', certainty: 'observed' });
  // rising water without rain is not tied to the weather
  expect(run((s) => { weather(s, { precipMmH: 0 }); for (const g of 'abc') s.putEntity(gauge(g, 'stijgend', '+3')); }).some((x) => x.id === 'water-rain')).toBe(false);
});

it('reports a high reading of the air as what was measured, and still air only as a coincidence', () => {
  const o = run((s) => { weather(s, { windMps: 1.1 }); s.putEntity(en('a', { source: 'irceline', label: 'Luchtmeetpunt Arts-Loi', props: { readings: [{ name: 'Stikstofdioxide', value: 40, unit: 'µg/m³' }, { name: 'Fijnstof PM10', value: 61, unit: 'µg/m³' }] } })); });
  expect(o.length).toBe(1);
  expect(o[0]).toMatchObject({ id: 'air:a', text: 'Luchtmeetpunt Arts-Loi meet 61 µg/m³ fijnstof PM10, bij weinig wind.', certainty: 'correlation', evidence: ['a'] });
});

it('counts empty and full Villo stations only when many are', () => {
  const st = (i: number, bikes: number, docks: number) => en('v' + i, { kind: 'bikeshare', source: 'villo', props: { bikes, docks, capacity: 20 } });
  const o = run((s) => { for (let i = 0; i < 20; i++) s.putEntity(st(i, i < 7 ? 0 : 10, i >= 18 ? 0 : 10)); s.putEntity(en('off', { kind: 'bikeshare', source: 'villo', props: { bikes: 0, docks: 0, capacity: 20, status: 'Buiten dienst' } })); });
  expect(o.map((x) => x.text)).toEqual(['7 van de 20 Villo-stations zijn leeg en 2 staan vol.']);
  expect(run((s) => { for (let i = 0; i < 20; i++) s.putEntity(st(i, i < 2 ? 0 : 10, 10)); })).toEqual([]);
});

it('names streets shut since a day, and a knot of closed streets', () => {
  const c = (id: string, o: Partial<CityEvent>) => ev(id, { kind: 'road-closure', source: 'brussels-works', title: 'Beide rijrichtingen afgesloten', place: 'Chaussée de Gand - Steenweg op Gent', start: now - 9 * 86400e3, end: now + 86400e3, ...o });
  const o = run((s) => { s.putEvent(c('new', { start: now - 3 * 3600e3, lat: 50.80, lon: 4.30 })); s.putEvent(c('k1', {})); s.putEvent(c('k2', { lat: 50.841 })); s.putEvent(c('k3', { lat: 50.842 })); s.putEvent(c('over', { start: now - 2 * 3600e3, end: now - 3600e3 })); });
  expect(o.find((x) => x.id === 'shut:new')).toMatchObject({ text: 'Sinds vandaag afgesloten: Chaussée de Gand - Steenweg op Gent.', certainty: 'observed' });
  expect(o.find((x) => x.id.startsWith('shut-knot'))).toMatchObject({ text: '3 afgesloten straten binnen 600 m rond Chaussée de Gand - Steenweg op Gent.' });
  expect(o.some((x) => x.id === 'shut:over')).toBe(false);
});

it('finds a knot of the same report, and sets reports about trees beside a gale', () => {
  const o = run((s) => { weather(s, { gustMps: 21 }); for (let i = 0; i < 5; i++) s.putEvent(ev('d' + i, { lat: 50.84 + i * 0.0005 })); s.putEvent(ev('old', { t: now - 9 * 3600e3 })); for (let i = 0; i < 3; i++) s.putEvent(ev('t' + i, { title: 'Natuur: omgevallen boom', props: { topic: 'tree' }, lat: 50.80 + i * 0.02 })); });
  expect(o.find((x) => x.id.startsWith('reports:'))).toMatchObject({ text: '5 meldingen “sluikstorten” binnen 600 m rond Rue Haute - Hoogstraat.', certainty: 'observed' });
  expect(o.find((x) => x.id === 'gale-trees')).toMatchObject({ text: 'Rukwinden tot 76 km/u en 3 meldingen over bomen of groen.', certainty: 'correlation' });
});

it('names the busiest bike counter in the daytime, once the hour is a quarter old', () => {
  const k = (id: string, n: number) => en(id, { source: 'bike-counters', label: 'Fietsteller ' + id, props: { readings: [{ name: 'Fietsers dit uur', value: n, unit: '' }, { name: 'Fietsers vandaag', value: n * 3, unit: '' }] } });
  const put = (s: Store) => { s.putEntity(k('Wetstraat', 310)); s.putEntity(k('Kanaal', 120)); };
  expect(run(put).map((x) => x.text)).toEqual(['Drukste fietsteller dit uur: Wetstraat, 310 fietsers.']);
  expect(run(put, Date.parse('2026-12-09T08:05:00+01:00'))).toEqual([]);     // the hour has only begun
  expect(run(put, Date.parse('2026-12-09T03:30:00+01:00'))).toEqual([]);     // night
});

it('has the French and the English of each sentence that differs only in its numbers', async () => {
  const { CITY } = await import('../../../shared/city.ts'), { translate } = await import('../../../web/src/ui/dom.ts');
  for (const s of ['Het regent en het water stijgt op 3 van de 32 meetpunten.', '90 van de 344 Villo-stations zijn leeg en 12 staan vol.', 'Rukwinden tot 76 km/u en 3 meldingen over bomen of groen.', '12 van de 40 treinen uit Brussel-Noord en Brussel-Zuid vertrekken het komende uur met minstens 5 minuten vertraging.', '12 van de 40 treinen uit Brussel-Noord en Brussel-Zuid vertrekken het komende uur met minstens 5 minuten vertraging, en 3 zijn afgeschaft.', '12 van de 40 treinen uit Brussel-Noord en Brussel-Zuid vertrekken het komende uur met minstens 5 minuten vertraging, en 1 is afgeschaft.'])
    for (const lang of ['fr', 'en']) { const t = translate(CITY.languages![lang].words, s); expect(t, `${lang}: ${s}`).not.toBe(s); expect(t).toMatch(/\d/); }
});

it('says when a big event starts, is on and is over, with the transit around it as a second fact', () => {
  const at = (s: string) => Date.parse(`2026-12-09T${s}:00+01:00`);
  const big = (o: Partial<CityEvent> = {}) => ev('agenda-brussels:1:2000', { kind: 'concert', source: 'agenda-brussels', title: 'Indochine', place: 'Forest National - Vorst Nationaal', severity: 1, basis: 'scheduled', start: at('20:00'), end: at('23:00'), lat: 50.81, lon: 4.325, props: {}, ...o });
  const tram = (i: number, lat = 50.811) => en('t' + i, { kind: i % 2 ? 'lightrail' : 'bus', source: 'mivb-vehicles', lat, lon: 4.325 + i * 0.0005 });
  const put = (n: number) => (s: Store) => { s.putEvent(big()); s.putEvent(big({ id: 'agenda-brussels:2:2000', title: 'Klein concert', severity: 0 })); for (let i = 0; i < n; i++) s.putEntity(tram(i)); s.putEntity(tram(99, 50.9)); };
  const texts = (n: number, t: string) => run(put(n), at(t)).map((x) => `${x.certainty}: ${x.text}`);
  expect(texts(6, '19:10')).toEqual(['observed: Indochine in Forest National - Vorst Nationaal begint volgens de agenda om 20:00.', "correlation: 6 trams, bussen en metro's binnen 1 km van Forest National - Vorst Nationaal, terwijl Indochine bijna begint."]);
  expect(texts(2, '21:00')).toEqual(['observed: Indochine in Forest National - Vorst Nationaal is volgens de agenda bezig.']);        // too few around to say anything of them
  expect(texts(6, '23:20')[1]).toBe("correlation: 6 trams, bussen en metro's binnen 1 km van Forest National - Vorst Nationaal, terwijl Indochine uitgaat.");
  expect(texts(6, '16:00')).toEqual([]); expect(texts(6, '00:10')).toEqual([]);                                                       // hours before
  // without an end it is taken to last three hours
  expect(run((s) => s.putEvent(big({ end: undefined })), at('22:30')).map((x) => x.text)).toEqual(['Indochine in Forest National - Vorst Nationaal is volgens de agenda bezig.']);
});

it('says how many trains leave late, what the NMBS reports, and what the MIVB warns of for today', () => {
  const trains = (s: Store, value: object) => s.setEnv({ key: 'trains', value, t: now, source: 'nmbs-trains', basis: 'observed' });
  const alert = (id: string, o: Partial<CityEvent>) => ev(id, { kind: 'transit-alert', lat: undefined, lon: undefined, place: undefined, props: {}, ...o });
  const o = run((s) => {
    trains(s, { departures: 40, late: 12, cancelled: 3, worstMin: 83 });
    s.putEvent(alert('nmbs-alerts:1', { source: 'nmbs-alerts', title: 'Jette - Dendermonde: Verstoord treinverkeer', severity: 1, t: now - 3600e3 }));
    s.putEvent(alert('nmbs-alerts:2', { source: 'nmbs-alerts', title: 'Oud', severity: 1, t: now - 9 * 3600e3 }));
    s.putEvent(alert('mivb-messages:a', { source: 'mivb-messages', title: 'Betoging. 9/12 van 12u30 tot 15u, mogelijke storingen op lijnen 12 21.', severity: 1, props: { lines: '12, 21', today: true } }));
    s.putEvent(alert('mivb-messages:b', { source: 'mivb-messages', title: 'Match. 10/12, 15.30u-1u, bus 75 omgeleid.', props: { lines: '75' } }));
  }).map((x) => `${x.certainty}: ${x.text}`);
  expect(o).toEqual([
    'observed: 12 van de 40 treinen uit Brussel-Noord en Brussel-Zuid vertrekken het komende uur met minstens 5 minuten vertraging, en 3 zijn afgeschaft.',
    'observed: NMBS: Jette - Dendermonde: Verstoord treinverkeer.',
    'observed: MIVB: Betoging. 9/12 van 12u30 tot 15u, mogelijke storingen op lijnen 12 21.',
  ]);
  // a few late trains are an ordinary hour
  expect(run((s) => trains(s, { departures: 40, late: 3, cancelled: 0, worstMin: 9 }))).toEqual([]);
});

it('passes on a warning of the KMI while it holds, and not one that is over or yet to come', () => {
  const w = (id: string, o: Partial<CityEvent>) => ev(id, { kind: 'weather-alert', source: 'kmi-warnings', title: 'Gele waarschuwing voor wind', place: 'Brabant', severity: 1, basis: 'estimated', lat: undefined, lon: undefined, start: now - 3600e3, end: now + 3600e3, props: { level: 'geel' }, ...o });
  const o = run((s) => { s.putEvent(w('kmi-warnings:BE004:wind', {})); s.putEvent(w('kmi-warnings:BE004:rain', { title: 'Gele waarschuwing voor regen', start: now - 9 * 3600e3, end: now - 3600e3 })); s.putEvent(w('kmi-warnings:BE004:snow', { title: 'Oranje waarschuwing voor sneeuw ijzel', start: now + 5 * 3600e3, end: now + 9 * 3600e3 })); });
  expect(o.map((x) => `${x.certainty}: ${x.text}`)).toEqual(['observed: KMI: Gele waarschuwing voor wind, tot 09:30.']);
});

it('says when the motorways run slow, and names the slowest', () => {
  const m = (value: object) => (s: Store) => s.setEnv({ key: 'motorways', value, t: now, source: 'motorway-speeds', basis: 'observed' });
  const texts = (value: object) => run(m(value)).map((x: any) => (typeof x === 'string' ? x : `${x.certainty}: ${x.text}`));
  expect(texts({ sites: 80, slow: 12, jammed: 4, worst: { label: 'R0 kmpt 23,7', kmh: 9 } })).toEqual(['observed: Op 12 van de 80 meetpunten op de snelwegen rijdt het verkeer trager dan 50 km/u, op 4 trager dan 25.', 'observed: Traagst op de snelwegen: R0 kmpt 23,7, 9 km/u.']);
  expect(texts({ sites: 80, slow: 3, jammed: 0, worst: { label: 'E19 kmpt 8,1', kmh: 41 } })[0]).toBe('observed: Op 3 van de 80 meetpunten op de snelwegen rijdt het verkeer trager dan 50 km/u.');
  expect(texts({ sites: 80, slow: 2, jammed: 1, worst: { label: 'E19 kmpt 8,1', kmh: 12 } })).toEqual([]);     // two slow carriageways are an ordinary hour
});
