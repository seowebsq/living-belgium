import { expect, it } from 'vitest';
import { Store } from '../../../server/src/core/store.ts';
import type { Ctx } from '../../../server/src/intel/engine.ts';
import type { CityEvent, Entity } from '../../../shared/model.ts';
import { RULES, transit } from '../rules.ts';

// a fake engine whose baselines are given: what each rule says against them, and that it says nothing on too short a past
const now = Date.parse('2026-12-09T20:30:00+01:00');
function run(rule: string | ReturnType<typeof transit>, base: Record<string, { mean: number; sd: number; n: number }>, put: (s: Store) => void, env: Record<string, unknown> = {}) {
  const s = new Store(); put(s); const out: string[] = [], evs = [...s.events.values()], ens = [...s.entities.values()];
  const c: Ctx = { now, store: s, env: (k) => env[k] as any, events: (...k) => evs.filter((e) => k.includes(e.kind)), entities: (...k) => ens.filter((e) => k.includes(e.kind)), baseline: (k) => base[k] ?? { mean: 0, sd: 0, n: 0 }, seenBefore: () => false, emit: (o) => void out.push(`${o.certainty}: ${o.text}`) };
  (typeof rule === 'string' ? RULES.find((r) => r.id === rule)! : rule).run(c); return out;
}
const long = (mean: number, sd: number) => ({ mean, sd, n: 500 }), short = (mean: number, sd: number) => ({ mean, sd, n: 30 });
const sensor = (id: string, no2: number): Entity => ({ id, kind: 'sensor', source: 'irceline', label: id, lat: 50.85, lon: 4.35, t: now, basis: 'observed', props: { readings: [{ name: 'Stikstofdioxide', value: no2 }] } });
const gauge = (cm: string): Entity => ({ id: 'g', kind: 'gauge', source: 'waterinfo-levels', label: 'Zenne, Vilvoorde', lat: 50.93, lon: 4.42, t: now, basis: 'observed', props: { status: 'stijgend', readings: [{ name: 'Laatste uur', value: cm }] } });
const show = (i: number): CityEvent => ({ id: 'e' + i, kind: 'concert', source: 'agenda-brussels', title: 'e' + i, place: 'Flagey', lat: 50.827 + i * 1e-4, lon: 4.372, t: now, start: now - 3600e3, end: now + 3600e3, severity: 0, basis: 'observed', props: {} });

it('says when more trains run late than in the past hours, not when fewer do or the past is short', () => {
  const t = transit('Brussel-Noord'), board = { trains: { late: 12, departures: 40, cancelled: 0 } };
  expect(run(t, { 'trains-late-share': long(0.1, 0.05) }, () => {}, board)).toContain('observed: Meer vertraging dan de voorbije uren: 30% van de treinen uit Brussel-Noord vertrekt te laat, tegen gemiddeld 10%.');
  expect(run(t, { 'trains-late-share': long(0.5, 0.05) }, () => {}, board).some((x) => x.includes('voorbije uren'))).toBe(false);
  expect(run(t, { 'trains-late-share': short(0.1, 0.05) }, () => {}, board).some((x) => x.includes('voorbije uren'))).toBe(false);
});

it('says when the air is notably cleaner or dirtier than in the past hours', () => {
  expect(run('air-usual', { 'air:Stikstofdioxide': long(40, 5) }, (s) => { s.putEntity(sensor('a', 70)); s.putEntity(sensor('b', 80)); })).toEqual(['observed: Meer stikstofdioxide in de lucht dan de voorbije uren: gemiddeld 75 µg/m³ op 2 meetpunten, tegen 40.']);
  expect(run('air-usual', { 'air:Stikstofdioxide': long(40, 5) }, (s) => { s.putEntity(sensor('a', 10)); s.putEntity(sensor('b', 12)); })[0]).toMatch(/^observed: Minder stikstofdioxide/);
  expect(run('air-usual', { 'air:Stikstofdioxide': short(40, 5) }, (s) => { s.putEntity(sensor('a', 70)); s.putEntity(sensor('b', 80)); })).toEqual([]);
});

it('says when a gauge rises faster than in the past hours', () => {
  expect(run('water', { 'water-rise:g': long(0.5, 0.5) }, (s) => s.putEntity(gauge('+6')))).toEqual(['observed: Zenne, Vilvoorde: het water stijgt sneller dan de voorbije uren, 6 cm in het laatste uur tegen gemiddeld 1 cm.']);
  expect(run('water', { 'water-rise:g': short(0.5, 0.5) }, (s) => s.putEntity(gauge('+6')))).toEqual([]);
});

it('says when more is on at once around one place than in the past hours', () => {
  const six = (s: Store) => { for (let i = 0; i < 6; i++) s.putEvent(show(i)); };
  expect(run('busy-area', { 'events-knot': long(2, 1) }, six)).toEqual(['observed: 6 evenementen tegelijk binnen 600 m rond Flagey, meer dan de voorbije uren (gemiddeld 2).']);
  expect(run('busy-area', { 'events-knot': short(2, 1) }, six)).toEqual([]);
});
