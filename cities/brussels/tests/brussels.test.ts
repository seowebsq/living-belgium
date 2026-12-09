import { expect, it } from 'vitest';
import { CITY, defaultLanguage, defaultLocale, pickLanguage } from '../../../shared/city.ts';
import { translate } from '../../../web/src/ui/dom.ts';

const L = CITY.languages!, t = (lang: string, s: string) => translate(L[lang].words, s);
const about = `${CITY.description} The trains, buses, ferries and planes are real and moving where they were last reported, a few seconds behind. The sun, tide and weather follow the real ones.`;
const click = `Click anything to see its source and age. ${CITY.text?.form}`;

it('offers Dutch first, then French and English', () => {
  expect(Object.keys(L)).toEqual(['nl', 'fr', 'en']); expect(defaultLanguage()).toBe('nl'); expect(defaultLocale()).toBe('nl-BE');
  expect(pickLanguage(Object.keys(L), ['fr'])).toBe('fr'); expect(pickLanguage(Object.keys(L), [null, 'fr-BE', 'en'])).toBe('fr');
  expect(pickLanguage(Object.keys(L), ['de-DE', 'en-US'])).toBe('en'); expect(pickLanguage(Object.keys(L), ['de', undefined])).toBe('nl'); expect(pickLanguage(Object.keys(L), [])).toBe('nl');
});

it('puts the interface in Dutch and in French, and leaves English as it is', () => {
  expect(t('nl', 'Layers')).toBe('Lagen'); expect(t('fr', 'Layers')).toBe('Couches'); expect(t('en', 'Layers')).toBe('Layers');
  expect(t('fr', '1,234 moving · 12 sources live')).toBe('1,234 en mouvement · 12 sources en direct');
  // every text of the Dutch list has its French
  expect(Object.keys(L.nl.words!).filter((k) => !(k in L.fr.words!))).toEqual([]);
});

// these are keyed on a sentence that carries the city's own name or words: change one, change the other
it('carries the texts of the city itself into each language', () => {
  for (const lang of ['nl', 'fr', 'en']) {
    expect(t(lang, about), lang).not.toBe(about); expect(t(lang, click), lang).not.toBe(click);
    expect(t(lang, `Following the real sun over ${CITY.name}.`), lang).not.toMatch(/over Brussel\.$/);
  }
  for (const lang of ['fr', 'en']) for (const own of [CITY.text!.searchHint!, CITY.text!.standing!, CITY.text!.buildingRest!, 'Centrum', 'Hele stad', 'Waterpeil', 'spoor 3']) expect(t(lang, own), `${lang}: ${own}`).not.toBe(own);
});

it('places an MIVB vehicle between its stops and keeps its name', async () => {
  const { sequences, locate, Tracker, norm, both } = await import('../adapters/transit/_mivb.ts');
  const stop = (id: string, lat: number, lon: number, n: string) => ({ id, name: JSON.stringify({ fr: n, nl: n }), gpscoordinates: JSON.stringify({ latitude: lat, longitude: lon }) });
  const seqs = sequences([{ lineid: '7', direction: 'City', destination: '{"fr":"GARE DE L\'OUEST","nl":"WESTSTATION"}', points: JSON.stringify([{ id: '0010F', order: 1 }, { id: '20', order: 2 }, { id: '30B', order: 3 }]) }, { lineid: '7', direction: 'Suburb', destination: '{"fr":"A","nl":"A"}', points: JSON.stringify([{ id: '30', order: 1 }, { id: '20', order: 2 }, { id: '10', order: 3 }]) }],
    [stop('10', 50.85, 4.35, 'A'), stop('0020', 50.85, 4.36, 'B'), stop('30', 50.85, 4.37, 'C')]);
  expect(seqs.length).toBe(2); expect(seqs[0].dest).toBe("Gare de l'Ouest - Weststation"); expect(norm('0470F')).toBe('470'); expect(both('{"fr":"SIMONIS","nl":"SIMONIS"}')).toBe('Simonis');
  const leg = seqs[0].stops[1].s;                                         // about 700 m between two stops
  const a = locate(seqs, '7', '10', '30', leg / 2)!; expect(a.seq).toBe(0); expect(a.lon).toBeCloseTo(4.355, 4); expect(a.heading).toBeCloseTo(90, 0); expect(a.next).toBe('B'); expect(a.atStop).toBe(false);
  expect(locate(seqs, '7', '30', '10', 0)!.seq).toBe(1);                   // the other way, by its terminus
  expect(locate(seqs, '7', '10', '30', leg + 10)!.next).toBe('C');          // further than one stretch
  expect(locate(seqs, '7', '30', '30', 500)!.atStop).toBe(true);           // at the end of the line
  expect(locate(seqs, '9', '10', '30', 0)).toBeNull(); expect(locate(seqs, '7', '99', '30', 0)).toBeNull();
  const t = new Tracker(), first = t.assign('7|0', [100, 900]), then = t.assign('7|0', [1200, 350, 20]);
  expect(then[0]).toBe(first[1]); expect(then[1]).toBe(first[0]); expect(first).not.toContain(then[2]);     // both moved on, and a new one came in behind
});

it('writes a stop name as a sign would', async () => {
  const { both } = await import('../adapters/transit/_mivb.ts');
  expect(both({ fr: 'HERRMANN-DEBROUX', nl: 'HERRMANN-DEBROUX' })).toBe('Herrmann-Debroux');
  expect(both({ fr: 'PORTE DE NAMUR', nl: 'NAAMSEPOORT' })).toBe('Porte de Namur - Naamsepoort');
  expect(both({ fr: "GARE DE L'OUEST", nl: 'WESTSTATION' })).toBe("Gare de l'Ouest - Weststation");
});

it('finds the building under a place and says when it was built', async () => {
  const { lambert72, find, built } = await import('../adapters/civic/_building.ts');
  // an address as Geopunt gives it in both systems
  const [x, y] = lambert72(50.928170820928216, 4.4247034795188487); expect(Math.abs(x - 153933.5)).toBeLessThan(0.5); expect(Math.abs(y - 179764.06)).toBeLessThan(0.5);
  // a square of 20 m with a courtyard of 4 m in it, 100 m into cell 148_170
  const cell: [number, number] = [148, 170], list = [[1909, 4, 199, [1000, 1000, 200, 0, 0, 200, -200, 0], [1080, 1080, 40, 0, 0, 40, -40, 0]]];
  expect(find(cell, list, 148105, 170105)).toMatchObject({ year: 1909, exact: true, height: 19.9 });
  expect(find(cell, list, 148110, 170110)).toBeNull(); expect(find(cell, list, 148130, 170105)).toBeNull();
  expect(built(1909, true)).toBe('1909'); expect(built(1887, false)).toBe('between 1875 and 1899 (estimated for the neighbourhood)'); expect(built(0, false)).toBe('');
  expect(translate(L.fr.words, built(1887, false))).toBe('entre 1875 et 1899 (estimation pour le quartier)');
});

it('puts a metro under the ground between two stops on a tunnel', async () => {
  const { tunnels, below } = await import('../adapters/transit/_mivb.ts');
  // a tunnel from 4.350 to 4.360 along 50.85; stops A and B on it, C 700 m further in the open, D further still
  const t = tunnels([[5085000, 435000, 5085000, 436000]]), stop = (lon: number) => ({ key: '', name: '', lat: 50.85, lon, s: 0 }), stops = [stop(4.351), stop(4.359), stop(4.369), stop(4.379)];
  expect(t.near(50.85, 4.355)).toBe(true); expect(t.near(50.8503, 4.355)).toBe(true); expect(t.near(50.851, 4.355)).toBe(false); expect(t.near(50.85, 4.3615)).toBe(false);
  expect(below(t, stops, 0, 50.853, 4.355)).toBe(true);                      // between two stops below, even off the line
  expect(below(t, stops, 1, 50.85, 4.3595)).toBe(true); expect(below(t, stops, 1, 50.85, 4.365)).toBe(false);   // out through the mouth
  expect(below(t, stops, 2, 50.85, 4.37)).toBe(false); expect(below(t, stops, 3, 50.85, 4.379)).toBe(false);
});
