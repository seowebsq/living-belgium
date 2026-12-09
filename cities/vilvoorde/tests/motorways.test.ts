import { expect, it } from 'vitest';
import { lanes, speeds } from '../adapters/roads/motorways.ts';

// Shaped like Meten-in-Vlaanderen's two files, December 2026. Vilvoorde's bounds hold the E19 north of the ring.
const site = (id: number, code: string, lve: number, km: string, lat: string, lon: string, name = 'E19Z Snede kmpt ' + km) => `<meetpunt unieke_id="${id}"><beschrijvende_id>H${id}</beschrijvende_id><volledige_naam>${name}</volledige_naam><Ident_8>${code}</Ident_8><lve_nr>${lve}</lve_nr><Kmp_Rsys>${km}</Kmp_Rsys><Rijstrook>R10</Rijstrook><lengtegraad_EPSG_4326>${lon}</lengtegraad_EPSG_4326><breedtegraad_EPSG_4326>${lat}</breedtegraad_EPSG_4326></meetpunt>`;
const config = `<mivconfig>${[
  site(1, 'A0010001', 644, '8,1', '50,9300', '4,4600'), site(2, 'A0010001', 644, '8,1', '50,9300', '4,4602'),      // two lanes of one carriageway
  site(3, 'A0010001', 646, '8,7', '50,9354', '4,4600'), site(4, 'A0010001', 649, '11,4', '50,9597', '4,4600'),      // the next site, and one 2.7 km on
  site(5, 'A0010551', 644, '0,1', '50,9300', '4,4610'), site(6, 'N0210001', 12, '3,0', '50,9300', '4,4000'),        // a slip road; a national road
  site(7, 'A0010001', 700, '40,0', '51,2000', '4,4200'),                                                              // far outside the bounds
].join('')}</mivconfig>`;
const now = Date.parse('2026-12-09T08:26:00+01:00');
const loop = (id: number, cars: [number, number], trucks: [number, number] = [0, 0], o: { defect?: number; at?: string } = {}) => `<meetpunt beschrijvende_id="H${id}" unieke_id="${id}"><lve_nr>1</lve_nr><tijd_waarneming>${o.at ?? '2026-12-09T08:25:00+01:00'}</tijd_waarneming><actueel_publicatie>1</actueel_publicatie><beschikbaar>1</beschikbaar><defect>${o.defect ?? 0}</defect><geldig>0</geldig>`
  + `<meetdata klasse_id="1"><verkeersintensiteit>0</verkeersintensiteit><voertuigsnelheid_rekenkundig>0</voertuigsnelheid_rekenkundig><voertuigsnelheid_harmonisch>252</voertuigsnelheid_harmonisch></meetdata>`
  + `<meetdata klasse_id="2"><verkeersintensiteit>${cars[0]}</verkeersintensiteit><voertuigsnelheid_rekenkundig>${cars[1]}</voertuigsnelheid_rekenkundig></meetdata><meetdata klasse_id="5"><verkeersintensiteit>${trucks[0]}</verkeersintensiteit><voertuigsnelheid_rekenkundig>${trucks[1]}</voertuigsnelheid_rekenkundig></meetdata></meetpunt>`;

it('keeps the lanes of the motorway itself that lie inside the bounds', () => {
  const l = lanes(config);
  expect(l.map((x) => x.id)).toEqual(['1', '2', '3', '4']);                // no slip road, no national road, nothing far away
  expect(l[0]).toMatchObject({ group: 'A0010001-644', code: 'A0010001', road: 'E19', km: 8.1, lat: 50.93, lon: 4.46 });
});

it('gives each carriageway its speed, weighed by the vehicles, and draws it halfway to its neighbours', () => {
  const l = lanes(config), data = `<miv>${loop(1, [10, 20], [2, 14])}${loop(2, [8, 30])}${loop(3, [12, 95])}${loop(4, [3, 40])}</miv>`;
  const { entities, summary } = speeds(l, data, now), at = (g: string) => entities.find((e) => e.id === 'motorway-speeds:' + g)!;
  // 10 at 20, 2 at 14 and 8 at 30: 468 over 20 vehicles
  expect(at('A0010001-644')).toMatchObject({ kind: 'roadsegment', label: 'E19 E19Z Snede kmpt 8,1', t: Date.parse('2026-12-09T08:25:00+01:00'), basis: 'observed', props: { ratio: 0.23, status: 'file', readings: [{ name: 'Snelheid', value: 23, unit: 'km/u' }, { name: 'Voertuigen per uur', value: 1200, unit: '' }] } });
  // from its own place halfway to the next site; no site before it
  const path = at('A0010001-644').props.path as [number, number][]; expect(path.length).toBe(2); expect(path[1][0]).toBeCloseTo(50.9327, 4);
  expect(at('A0010001-646').props).toMatchObject({ ratio: 0.95 }); expect(at('A0010001-646').props.status).toBeUndefined(); expect((at('A0010001-646').props.path as unknown[]).length).toBe(2);   // the site 2.7 km on is too far to draw to
  // three vehicles at 40 are too few to call slow: shown, at full ratio
  expect(at('A0010001-649').props).toMatchObject({ ratio: 1 }); expect(at('A0010001-649').props.status).toBeUndefined(); expect((at('A0010001-649').props.path as unknown[]).length).toBe(1);
  expect(summary).toEqual({ sites: 3, slow: 1, jammed: 1, worst: { label: 'E19 E19Z Snede kmpt 8,1', kmh: 23 } });
});

it('leaves out a broken loop, an old minute and an empty road', () => {
  const l = lanes(config), data = `<miv>${loop(1, [10, 20], [0, 0], { defect: 1 })}${loop(2, [0, 0])}${loop(3, [12, 95], [0, 0], { at: '2026-12-09T07:25:00+01:00' })}</miv>`;
  expect(speeds(l, data, now)).toEqual({ entities: [], summary: { sites: 0, slow: 0, jammed: 0, worst: undefined } });
});
