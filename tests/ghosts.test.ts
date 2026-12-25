import { expect, it } from 'vitest';
import { Ghosts, inList, stood, type Ghost } from '../web/src/live/ghosts.ts';

const g: Ghost = { id: 'volkshuis', n: ['Volkshuis', 'Maison du Peuple'], t: ['nl', 'fr'], u: [], y: [1899, 1965], x: 0, z: 0, b: [-10, -10, 10, 10, 25], r: [0, 0, 0, 0] };

it('shows a building that is gone while its layer is on, or in the years it stood', () => {
  expect(stood(g, 1899)).toBe(true); expect(stood(g, 1964)).toBe(true); expect(stood(g, 1965)).toBe(false); expect(stood(g, 1850)).toBe(false);
  const G = new Ghosts({} as any, () => 0); G.models = [g];
  expect(G.shown(g)).toBe(false); G.on = true; expect(G.shown(g)).toBe(true);
  G.on = false; G.year = 1930; expect(G.shown(g)).toBe(true); G.year = 2000; expect(G.shown(g)).toBe(false);
  G.year = Infinity; expect(G.shown(g)).toBe(false); // one step past today, the city to come
});

it('names it in the visitor\'s language, or in the list\'s first', () => {
  expect(inList(g.n, ['nl', 'fr'], 'fr')).toBe('Maison du Peuple'); expect(inList(g.n, ['nl', 'fr'], 'en')).toBe('Volkshuis'); expect(inList([], ['nl'], 'nl')).toBe('');
});

// a city that keeps a list of buildings that are gone keeps it whole: a form and its script for each, a text in every language
it('has a form, a script and words in every language for each building on the city\'s list', async () => {
  const { existsSync, readFileSync } = await import('node:fs'), { CITY } = await import('../shared/city.ts'), dir = `cities/${CITY.id}`;
  if (!existsSync(`${dir}/ghosts.json`)) return;
  const L = JSON.parse(readFileSync(`${dir}/ghosts.json`, 'utf8')) as { langs: string[]; note: string[]; models: { id: string; at: number[]; years: number[]; names: string[]; texts: string[]; pages: string[]; picture: string | null }[] };
  expect(L.note).toHaveLength(L.langs.length); expect(new Set(L.models.map((m) => m.id)).size).toBe(L.models.length);
  for (const m of L.models) {
    expect(m.id).toMatch(/^[a-z0-9-]{1,40}$/); expect(existsSync(`${dir}/ghosts/${m.id}.stl`), m.id + '.stl').toBe(true); expect(existsSync(`${dir}/ghosts/${m.id}.pipe`), m.id + '.pipe').toBe(true);
    expect(m.names).toHaveLength(L.langs.length); expect(m.texts).toHaveLength(L.langs.length); expect(m.texts.every((t) => t.length > 80)).toBe(true); expect(m.years[0]).toBeLessThan(m.years[1]);
    expect(m.at[0]).toBeGreaterThan(CITY.bounds.west); expect(m.at[0]).toBeLessThan(CITY.bounds.east); expect(m.at[1]).toBeGreaterThan(CITY.bounds.south); expect(m.at[1]).toBeLessThan(CITY.bounds.north);
    for (const u of m.pages) expect(u).toMatch(/^https:\/\//);
  }
});
