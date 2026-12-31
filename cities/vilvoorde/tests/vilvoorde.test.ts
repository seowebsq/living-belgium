import { expect, it } from 'vitest';
import { CITY } from '../../../shared/city.ts';
import { translate } from '../../../web/src/ui/dom.ts';
import { along, place } from '../adapters/transit/_trains.ts';
import { rails, route } from '../adapters/transit/_rails.ts';

const t = (s: string) => translate(CITY.text?.words, s);

it('puts the interface in Dutch, numbers included', () => {
  expect(t('Layers')).toBe('Lagen');
  expect(t('1,234 moving · 12 sources live')).toBe('1,234 in beweging · 12 bronnen live');
  expect(t(' · 3 min ago')).toBe(' · 3 min geleden');
  expect(t('311 requests')).toBe('Meldingen');
});

it('leaves what it does not know alone', () => {
  expect(t('Leuvensestraat 16')).toBe('Leuvensestraat 16');
  expect(t('constructor')).toBe('constructor');
  expect(translate(undefined, 'Layers')).toBe('Layers');
});

// these two entries are keyed on a sentence that starts or ends with the city's own words: change one, change the other
it('keeps the About sentences in step with the description and the form', () => {
  expect(t(`${CITY.description} The trains, buses, ferries and planes are real and moving where they were last reported, a few seconds behind. The sun, tide and weather follow the real ones.`)).not.toMatch(/The trains/);
  expect(t(`Click anything to see its source and age. ${CITY.text?.form}`)).not.toMatch(/Click anything/);
});

it('places a train between its calls by the time', () => {
  const min = 60e3, stops = [{ name: 'Eppegem', lat: 50.96, lon: 4.46, arr: 0, dep: 1 * min }, { name: 'Vilvoorde', lat: 50.92, lon: 4.43, arr: 5 * min, dep: 7 * min }, { name: 'Haren', lat: 50.89, lon: 4.42, arr: 12 * min, dep: 13 * min }];
  expect(place(stops, 0.5 * min)).toMatchObject({ stop: 'Eppegem', stopped: true, lat: 50.96 });
  const mid = place(stops, 3 * min)!; expect(mid.stopped).toBe(false); expect(mid.stop).toBe('Vilvoorde'); expect(mid.lat).toBeCloseTo(50.94, 5); expect(mid.heading).toBeGreaterThan(180); expect(mid.speed).toBeGreaterThan(10);
  expect(place(stops, 6 * min)).toMatchObject({ stop: 'Vilvoorde', stopped: true });
  expect(place(stops, 9.5 * min)!.lat).toBeCloseTo(50.905, 5);
  expect(place(stops, 13 * min)).toBeNull(); expect(place(stops, -5 * min)).toBeNull(); expect(place(stops.slice(0, 1), 0)).toBeNull();
});

it('says how late a train is where it is placed', async () => {
  const { delayAt } = await import('../adapters/transit/nmbs.ts');
  const min = 60e3, call = (name: string, arr: number, dep: number, late: [number, number]) => ({ name, lat: 50.9, lon: 4.4, arr, dep, late });
  // leaves Eppegem 4 minutes late, reaches Vilvoorde 6 late and leaves it 5 late, reaches Haren, its last stop, 3 late
  const stops = [call('Eppegem', 0, 5 * min, [0, 4 * min]), call('Vilvoorde', 11 * min, 12 * min, [6 * min, 5 * min]), call('Haren', 15 * min, 15 * min, [3 * min, 0])];
  const at = (m: number) => delayAt(stops, place(stops, m * min)!);
  expect([at(4.5), at(8), at(11.5), at(13), at(15)]).toEqual([4, 6, 5, 3, 3]);
  expect(delayAt(stops, { lat: 0, lon: 0, speed: 0, stop: 'Elsewhere', stopped: true })).toBeUndefined();
});

it('takes a train round by the rails, not across the fields', () => {
  // a line running east from the station and then north, and a spur that leads nowhere
  const pt = (lat: number, lon: number) => [Math.round(lat * 1e5), Math.round(lon * 1e5)], r = rails({ n: [pt(50.9, 4.4), pt(50.9, 4.41), pt(50.9, 4.42), pt(50.91, 4.42), pt(50.92, 4.42), pt(50.95, 4.5), pt(50.951, 4.5)].flat(), w: [[0, 1, 2], [2, 3, 4], [5, 6]], t: [0, 1, 0] });
  const way = route(r, [50.9, 4.4], [50.92, 4.42])!; expect(way.length).toBe(5); expect(way[2]).toEqual([50.9, 4.42, 1]); expect(way.map((p) => p[2])).toEqual([0, 0, 1, 1, 0]);        // the second way is a tunnel
  expect(route(r, [50.9, 4.4], [50.95, 4.5])).toBeNull();        // not joined
  expect(route(r, [50.8, 4.4], [50.92, 4.42])).toBeNull();       // not on the network
  const half = along(way, 0.5); expect(half.lat).toBeCloseTo(50.9, 2); expect(half.lon).toBeGreaterThan(4.41); expect(along(way, 1).lat).toBeCloseTo(50.92, 5); expect(along(way, 0).lon).toBeCloseTo(4.4, 5);
  const min = 60e3, p = place([{ name: 'A', lat: 50.9, lon: 4.4, arr: 0, dep: 0, path: way }, { name: 'B', lat: 50.92, lon: 4.42, arr: 10 * min, dep: 11 * min }], 2 * min)!;
  expect(p.lat).toBeCloseTo(50.9, 4); expect(p.lon).toBeGreaterThan(4.4); expect(p.heading).toBeCloseTo(90, 0); expect(p.underground).toBe(false); expect(place([{ name: 'A', lat: 50.9, lon: 4.4, arr: 0, dep: 0, path: way }, { name: 'B', lat: 50.92, lon: 4.42, arr: 10 * min, dep: 11 * min }], 8 * min)!.underground).toBe(true);      // still heading east along the first stretch
});

it('links a building to its page on woningprofiel.be', async () => {
  const { adresPad, FLOOD, inventory, BUILDING } = await import('../adapters/civic/_building.ts');
  expect(adresPad('Spiegelstraat 48, 1800 Vilvoorde', 2280987)).toBe('/adres/spiegelstraat-48-vilvoorde-2280987');
  expect(adresPad('Nowélei (Jean Baptiste) 19, 1800 Vilvoorde', 5)).toBe('/adres/nowelei-jean-baptiste-19-vilvoorde-5');
  expect(FLOOD.length).toBe(4);
  // a photograph is only ever asked of the inventory itself, and only the Beeldbank's are passed on
  expect(await inventory('https://example.com/aanduidingsobjecten/1')).toEqual({});
  expect(BUILDING.images).toEqual(['https://beeldbank.onroerenderfgoed.be/images/']);
});

it('names a permit by what is asked for and marks it at the middle of its ground', async () => {
  const { permitTitle, middle } = await import('../adapters/civic/permits.ts');
  expect(permitTitle('Bouwen of herbouwen; Verwijderen van vrijstaande gebouwen; Bomen vellen')).toBe('Bouwen of herbouwen, Verwijderen van vrijstaande gebouwen, …');
  expect(permitTitle('Nieuwe publiciteitsinrichting (met inbegrip van vernieuwen van een bestaande vergunning)')).toBe('Nieuwe publiciteitsinrichting');
  expect(permitTitle(null)).toBe('Omgevingsvergunning');
  expect(middle([[[[4, 50], [6, 50], [6, 52], [4, 52], [4, 50]]]])).toEqual([5, 51]); expect(middle([])).toBeNull();
});
