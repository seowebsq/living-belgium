import { expect, it } from 'vitest';
import { sunPath, sunText, sunlit, terraceEntities } from '../web/src/live/terraces.ts';

it('says whether the sun clears the roofs round a terrace, and until or from when', () => {
  // four slices of the compass: a 40 degree wall to the south (the slice from 90 to 180 and the one from 180 to 270), open elsewhere
  const hz = Uint8Array.from([0, 40, 40, 0]), at = (t: number) => `t${t / 300e3}`;
  expect(sunlit(hz, 30, 135)).toBe(false); expect(sunlit(hz, 45, 135)).toBe(true); expect(sunlit(hz, 10, 300)).toBe(true); expect(sunlit(hz, -1, 300)).toBe(false); expect(sunlit(hz, 10, -60)).toBe(true);
  // a sun that climbs in the south-east, then swings west and sinks: 30 degrees up from bearing 100, ten degrees further each step
  const sun = (t: number) => { const k = t / 300e3; return { alt: 30 - Math.max(0, k - 20) * 3, az: 100 + k * 10 }; }, path = sunPath(0, sun);
  expect(path).toHaveLength(30); expect(sunText(hz, path, at)).toEqual({ sun: false, text: 'In the shade, sun from t17' });
  expect(sunText(hz, sunPath(17 * 300e3, sun), at)).toEqual({ sun: true, text: 'In the sun until sunset' });
  expect(sunText(Uint8Array.from([0, 0, 0, 60]), sunPath(0, sun), at)).toEqual({ sun: true, text: 'In the sun until t17' });
  expect(sunText(hz, sunPath(0, () => ({ alt: -5, az: 0 })), at)).toEqual({ sun: false, text: 'The sun is down' });
  const [e] = terraceEntities([{ name: 'Chez Nous', kind: 'cafe', lat: 50.85, lon: 4.35, hz }], path, 7, at);
  expect(e).toMatchObject({ id: 'terraces:0', kind: 'place', source: 'terraces', label: 'Chez Nous', basis: 'estimated', props: { sun: false, readings: [{ name: 'Direct sun', value: 'In the shade, sun from t17' }] } });
});
