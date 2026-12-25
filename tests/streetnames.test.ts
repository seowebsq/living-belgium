import { expect, it } from 'vitest';
import { inLang, namesakesIn, story, years } from '../web/src/live/streetnames.ts';

it('tells who a street is named after, in the visitor\'s language where there is one', () => {
  const d = { streets: { 'Rue Marie Curie - Marie Curiestraat': ['Q7186', 'Q0'] }, items: { Q7186: { n: { nl: 'Marie Curie', en: 'Marie Curie' }, d: { en: 'physicist and chemist' }, g: 'f', y: [1867, 1934] as [number, number] } } };
  const [who, ...rest] = namesakesIn(d, 'Rue Marie Curie - Marie Curiestraat');
  expect(rest).toEqual([]); expect(inLang(who.n, 'nl')).toBe('Marie Curie'); expect(inLang(who.d, 'fr')).toBe('physicist and chemist'); expect(inLang(undefined, '')).toBe('');
  expect(namesakesIn(d, 'Nieuwstraat')).toEqual([]); expect(namesakesIn(null, 'x')).toEqual([]);
  expect(story(who, 'nl')).toBe(' (1867–1934), physicist and chemist. '); expect(story({ n: {}, d: { en: 'French politician (1927–2017)' }, y: [1927, 2017] }, 'en')).toBe(', French politician (1927–2017). ');
  expect(years([1867, 1934])).toBe('1867–1934'); expect(years([-100, -44])).toBe('100 BC–44 BC'); expect(years([1950, null])).toBe('° 1950'); expect(years(undefined)).toBe('');
});
