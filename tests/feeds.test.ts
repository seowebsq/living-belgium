import { expect, it } from 'vitest';
import { fromGeoJson, fromJsonLd, places } from '../server/src/adapters/feeds.ts';
import { CITY } from '../shared/city.ts';

const { lat, lon } = CITY.center;
const page = (list: object) => `<html><head><script type="application/ld+json">${JSON.stringify(list)}</script><script type="application/ld+json">{ not json</script></head></html>`;

it('reads the places a web page lists for search engines', () => {
  const html = page({ '@type': 'ItemList', itemListElement: [
    { '@type': 'ListItem', position: 1, item: { '@type': 'Playground', name: 'Chiro <b>Houtem</b>', url: 'https://example.org/chiro', address: { streetAddress: 'Kruipinstraat', addressLocality: 'Vilvoorde' }, geo: { latitude: lat, longitude: lon } } },
    { '@type': 'ListItem', position: 2, item: { '@type': 'Playground', name: 'No position' } },
    { '@type': 'ListItem', position: 3, item: { '@type': 'Playground', name: 'As text', url: 'javascript:alert(1)', geo: { latitude: String(lat + 0.001), longitude: String(lon) } } }] });
  expect(fromJsonLd(html)).toEqual([{ name: 'Chiro Houtem', lat, lon, address: 'Kruipinstraat, Vilvoorde', url: 'https://example.org/chiro' }, { name: 'As text', lat: lat + 0.001, lon, address: undefined, url: undefined }]);
});

it('reads named points from GeoJSON and nothing else', () => {
  const j = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { naam: 'Fietsenstalling', adres: 'Grote Markt' }, geometry: { type: 'Point', coordinates: [lon, lat] } }, { type: 'Feature', properties: { name: 'A line' }, geometry: { type: 'LineString', coordinates: [[lon, lat], [lon, lat]] } }, { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [lon, lat] } }] };
  expect(fromGeoJson(j)).toEqual([{ name: 'Fietsenstalling', lat, lon, address: 'Grote Markt', url: undefined }]);
});

it('takes who made a work and in which year, where the list says so', () => {
  const f = (properties: object) => ({ type: 'Feature', properties: { name: 'Muur', ...properties }, geometry: { type: 'Point', coordinates: [lon, lat] } });
  expect(fromGeoJson({ features: [f({ artist: ' Hergé ', year: '2005' }), f({ year: 'onbekend' }), f({ artist: '', year: 12 })] }).map((x) => [x.artist, x.year])).toEqual([['Hergé', 2005], [undefined, undefined], [undefined, undefined]]);
});

it('keeps each place once, inside the bounds, under its feed', () => {
  const f = (name: string, la: number, lo: number) => ({ type: 'Feature', properties: { name }, geometry: { type: 'Point', coordinates: [lo, la] } });
  const out = places('racks', 'geojson', JSON.stringify({ features: [f('Here', lat, lon), f('Here again', lat, lon), f('Far away', lat + 5, lon), f('Nowhere', NaN, lon)] }), 7);
  expect(out).toHaveLength(1); expect(out[0]).toMatchObject({ id: `feed-racks:${lat.toFixed(5)},${lon.toFixed(5)}`, kind: 'place', source: 'feed-racks', label: 'Here', t: 7 });
});
