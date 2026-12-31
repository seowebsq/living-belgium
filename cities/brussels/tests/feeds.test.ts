import { expect, it } from 'vitest';

it('turns Villo stations into docks with their bikes', async () => {
  const { docks } = await import('../adapters/transit/villo.ts');
  const info = [{ station_id: '2', name: '002 - ELOY', lat: 50.836151, lon: 4.326019, capacity: 25 }, { station_id: '9', name: 'FAR AWAY', lat: 48.85, lon: 2.35, capacity: 10 }, { station_id: '3', name: 'GONE', lat: 50.84, lon: 4.35, capacity: 10 }];
  const status = [
    { station_id: '2', num_bikes_available: 11, num_docks_available: 14, is_installed: true, is_renting: true, is_returning: false, last_reported: 1796702559, vehicle_types_available: [{ vehicle_type_id: 'mechanical', count: 5 }, { vehicle_type_id: 'electrical', count: 6 }] },
    { station_id: '9', num_bikes_available: 1, num_docks_available: 1, is_installed: true, is_renting: true, is_returning: true, last_reported: 1796702559 },
    { station_id: '3', num_bikes_available: 0, num_docks_available: 0, is_installed: false, is_renting: false, is_returning: false, last_reported: 1796702559 },
  ];
  const out = docks(info, status, 1796772652000);
  expect(out.length).toBe(1);                                              // outside the bounds and not installed are left out
  expect(out[0]).toMatchObject({ id: 'villo:2', kind: 'bikeshare', label: 'Eloy', t: 1796702559000, basis: 'observed', props: { bikes: 11, ebikes: 6, docks: 14, capacity: 25, status: 'Alleen ophalen' } });
});

it('gives an air station its newest readings and drops the stale ones', async () => {
  const { stations } = await import('../adapters/env/air.ts');
  const now = 1796772000000, H = 3600e3;
  const s = (id: number, label: string, lon: number, lat: number, ph: string, value: number, age: number) => ({ uom: 'µg/m³', station: { properties: { id, label }, geometry: { coordinates: [lon, lat, 'NaN'] } }, lastValue: { timestamp: now - age, value }, parameters: { phenomenon: { id: ph } } });
  const out = stations([
    s(1109, '41B001 - Arts-Loi', 4.3687, 50.8457, '8', 21.52, H), s(1109, '41B001 - Arts-Loi', 4.3687, 50.8457, '8', 99, 2 * H),   // two series: the newer wins
    s(1109, '41B001 - Arts-Loi', 4.3687, 50.8457, '5', 14, 2 * H), s(1109, '41B001 - Arts-Loi', 4.3687, 50.8457, '7', 40, 5 * H),   // ozone is too old
    s(1109, '41B001 - Arts-Loi', 4.3687, 50.8457, '10', 0.3, H),                                                                     // carbon monoxide is not asked for
    s(1738, '42BO01 - Bonheiden', 4.5165, 51.0271, '8', 9, H), s(2000, '41X000 - Stil', 4.35, 50.85, '8', 9, 30 * 24 * H),          // out of bounds; dead
  ], now);
  expect(out.length).toBe(1);
  expect(out[0]).toMatchObject({ id: 'irceline:1109', kind: 'sensor', label: 'Luchtmeetpunt Arts-Loi', t: now - H, basis: 'observed' });
  expect(out[0].props.readings).toEqual([{ name: 'Stikstofdioxide', value: 21.5, unit: 'µg/m³' }, { name: 'Fijnstof PM10', value: 14, unit: 'µg/m³' }]);
});

it('shows the roadworks that are on, and a closed street as a closure', async () => {
  const { works } = await import('../adapters/roads/works.ts');
  const now = Date.parse('2026-12-09T00:00:00Z');
  const f = (fid: number, p: object) => ({ geometry: { coordinates: [4.3362, 50.8546] }, properties: { fid, location_fr: 'Chaussée de Gand', location_nl: 'Steenweg op Gent', consequences_nl: 'Versmalde rijstroken | Voetpad versperd | Fietspad versperd', importance: '1', start_time: '2026-12-07T00:00:00Z', end_time: '2026-12-11T23:59:00Z', last_update: '2026-12-07T00:00:00Z', is_active: true, ...p } });
  const out = works([f(1, {}), f(2, { consequences_nl: 'Beide rijrichtingen afgesloten', importance: '3' }), f(3, { is_active: false }), f(4, { end_time: '2026-12-01T00:00:00Z' }), f(5, { consequences_nl: 'Een of meerdere afgesloten rijstroken' }), f(6, { consequences_nl: 'Een afgesloten rijrichting' })], now);
  expect(out.map((e) => e.id)).toEqual(['brussels-works:2', 'brussels-works:6', 'brussels-works:1', 'brussels-works:5']);   // closures first; inactive and ended are left out; closed lanes are not a closed street
  expect(out[0]).toMatchObject({ kind: 'road-closure', severity: 1, title: 'Beide rijrichtingen afgesloten', place: 'Chaussée de Gand - Steenweg op Gent', basis: 'scheduled' });
  expect(out[2]).toMatchObject({ kind: 'construction', severity: 0, title: 'Versmalde rijstroken, Voetpad versperd, …', start: Date.parse('2026-12-07T00:00:00Z') });
  expect(out[3].kind).toBe('construction');
});

it('puts the count of the hour and the day on a bike counter', async () => {
  const { counters } = await import('../adapters/roads/bike-counters.ts');
  const dev = (name: string, active: boolean) => ({ geometry: { coordinates: [4.302, 50.8206] }, properties: { device_name: name, active, road_nl: 'Veeweidekaai 11 - 1070 Anderlecht', road_fr: 'Quai de Veeweyde 11 - 1070 Anderlecht' } });
  const now = Date.parse('2026-12-09T08:30:00+01:00');
  const out = counters([dev('CAT17', true), dev('OFF1', false), dev('OLD1', true), dev('NONE', true)], { CAT17: { hour_cnt: 14, day_cnt: 120, year_cnt: 652230, cnt_time: '2026/12/09 08:24:02' }, OFF1: { hour_cnt: 1, day_cnt: 1, year_cnt: 1, cnt_time: '2026/12/09 08:24:02' }, OLD1: { hour_cnt: 1, day_cnt: 1, year_cnt: 1, cnt_time: '2026/12/08 08:24:02' } }, now);
  expect(out.length).toBe(1);                                              // switched off, a day old and without a count are left out
  expect(out[0]).toMatchObject({ id: 'bike-counters:CAT17', kind: 'sensor', label: 'Fietsteller Quai de Veeweyde - Veeweidekaai', t: Date.parse('2026-12-09T08:24:02+01:00') });
  expect(out[0].props.readings).toEqual([{ name: 'Fietsers dit uur', value: 14, unit: '' }, { name: 'Fietsers vandaag', value: 120, unit: '' }]);
});

it('turns Lambert 72 back into degrees', async () => {
  const { wgs84 } = await import('../adapters/civic/_building.ts');
  const [lat, lon] = wgs84(153933.5, 179764.06);                            // the address of the building test, the other way
  expect(lat).toBeCloseTo(50.92817082, 5); expect(lon).toBeCloseTo(4.42470348, 5);
});

it('shows a report about a public thing and nothing about a person', async () => {
  const { reports } = await import('../adapters/civic/fixmystreet.ts');
  const now = Date.parse('2026-12-11T10:00:00+01:00');
  const r = (id: number, p: object = {}, at: [number, number] = [4.3436, 50.8622]) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: at }, properties: { gid: id, fims_id: id, createddate: '2026-12-06', status: 'PROCESSING', head_category: 1002, category: 4011, road_fr: 'Rue de Ribaucourt', road_nl: 'de Ribaucourtstraat', housenr: '137', comment: 'a neighbour wrote this', comment_reporter: 'and this', pic_list: '{x.jpg}', ...p } });
  const out = reports([r(1), r(2, { head_category: 1200 }), r(3, { createddate: '2026-11-20' }), r(4, { head_category: 1004, status: 'CLOSED' }), r(5, {}, [5.9, 50.86]), r(6, { head_category: 4242 }), r(7, { createddate: 'yesterday' })], now);
  expect(out.map((e) => e.id)).toEqual(['fixmystreet:1', 'fixmystreet:4']);
  expect(out[0]).toMatchObject({ kind: '311', title: 'Openbare netheid', detail: 'Gemeld via Fix My Street op 06/12, in behandeling', place: 'Rue de Ribaucourt - de Ribaucourtstraat', lat: 50.8622, lon: 4.3436, severity: 0, basis: 'observed', t: Date.parse('2026-12-06T12:00:00+01:00'), props: { topic: 'litter', status: 'in behandeling' } });
  expect(out[1]).toMatchObject({ title: 'Melding over de openbare ruimte', props: { topic: 'other', status: 'afgehandeld' } });
  expect(JSON.stringify(out)).not.toMatch(/137|neighbour|x\.jpg/);
});

it('writes a king\'s number in capitals on a Villo station', async () => {
  const { villoName } = await import('../adapters/transit/villo.ts');
  expect(villoName('LEOPOLD II')).toBe('Leopold II'); expect(villoName('JOSEPH II / JOZEF II')).toBe('Joseph II / Jozef II'); expect(villoName('LEOPOLD III')).toBe('Leopold III');
  expect(villoName('CHARLES V / KAREL V')).toBe('Charles V / Karel V'); expect(villoName('002 - ELOY')).toBe('Eloy'); expect(villoName('VIVIER')).toBe('Vivier');
});

it('keeps the performances of the day from the agenda, with nobody\'s telephone or e-mail', async () => {
  const { happenings } = await import('../adapters/culture/agenda.ts');
  const day = '2026-12-09', at = (s: string) => Date.parse(`${day}T${s}+01:00`);
  const place = (nl: string, fr: string) => ({ location: { lon: 4.3572, lat: 50.8551 }, translations: { nl: { name: nl, email: 'zaal@example.org', phone_contact: '+32 2 000 00 00' }, fr: { name: fr } } });
  const e = (id: number, cat: string, dates: unknown, o: object = {}) => ({ id, publication_state: 'public', show_in_agenda: true, is_canceled: false, is_online: false, is_soldout: false, is_free: false, last_updated_at: '2026-11-26T01:01:32+01:00', categories: { main: { translations: { en: cat } } }, dates, place: place('Koninklijke Muntschouwburg', 'Théâtre Royal de la Monnaie'), translations: { nl: { name: 'Norma ', agenda_url: 'https://visit.brussels/nl/visitors/agenda/event-detail.' + id, email: 'info@example.org' }, fr: { name: 'Norma' } }, ...o });
  const d = (start: string, end: string | null, o: object = {}) => ({ day, start, end, is_canceled: false, is_soldout: false, ...o });
  const out = happenings([
    e(1, 'Concert', [d('20:00:00', '22:30:00'), { ...d('20:00:00', null), day: '2026-12-10' }], { is_free: true }),
    e(2, 'Theatre', d('19:00:00', null, { is_soldout: true })),                // one date comes as an object, not a list
    e(3, 'Cinema', [d('14:00:00', '16:00:00'), d('20:30:00', '22:30:00'), d('20:30:00', '22:30:00')]),    // two showings, one of them given twice, as the service does
    e(4, 'Clubbing', d('23:00:00', '05:00:00')),                               // ends the next morning
    e(5, 'Exhibitions', d('10:00:00', '18:00:00')), e(6, 'Festival', d('00:00:00', null)), e(7, 'Concert', d('20:00:00', null), { is_canceled: true }),
    e(8, 'Concert', d('20:00:00', null, { is_canceled: true })), e(9, 'Concert', d('20:00:00', null), { publication_state: 'option' }), e(10, 'Concert', d('20:00:00', null), { place: { ...place('Ver', 'Loin'), location: { lon: 2.35, lat: 48.85 } } }),
    e(11, 'Concert', { ...d('20:00:00', null), day: '2026-12-10' }),
    e(12, 'Cinema', [d('09:00:00', '22:00:00'), ...Array.from({ length: 200 }, (_, i) => ({ ...d('09:00:00', '22:00:00'), day: `2027-01-${i}` }))]),   // on every day of the year: an offer, not a showing
    e(13, 'Cinema', d('21:00:00', null), { translations: { nl: { name: 'Violette' }, fr: { name: "Changer l'eau des fleurs" }, en: { name: 'Violette ' } } }),
  ], day);
  expect(out.map((x) => x.id)).toEqual(['agenda-brussels:3:1400', 'agenda-brussels:2:1900', 'agenda-brussels:1:2000', 'agenda-brussels:3:2030', 'agenda-brussels:13:2100', 'agenda-brussels:4:2300']);
  // a name is given in another language only where it differs
  expect(out[4]).toMatchObject({ title: 'Violette', props: { titles: { fr: "Changer l'eau des fleurs" } } }); expect(out[2].props.titles).toBeUndefined();
  expect(out[2]).toMatchObject({ kind: 'concert', title: 'Norma', place: 'Théâtre Royal de la Monnaie - Koninklijke Muntschouwburg', lat: 50.8551, lon: 4.3572, start: at('20:00:00'), end: at('22:30:00'), basis: 'scheduled', severity: 0, url: 'https://visit.brussels/nl/visitors/agenda/event-detail.1', props: { free: true } });
  expect(out[1]).toMatchObject({ kind: 'theater', start: at('19:00:00'), props: { status: 'Uitverkocht' } }); expect(out[1].end).toBeUndefined();
  expect(out[0].kind).toBe('film'); expect(out[5].end).toBe(at('05:00:00') + 86400e3);
  expect(JSON.stringify(out)).not.toMatch(/example\.org|\+32/);
});

it('counts the late and cancelled trains of the coming hour on a station\'s board', async () => {
  const { boardStats } = await import('../../vilvoorde/adapters/transit/nmbs.ts');
  const now = Date.parse('2026-12-09T12:00:00+01:00'), dep = (min: number, delay = 0, canceled = '0') => ({ time: String(now / 1000 + min * 60), delay: String(delay * 60), canceled });
  expect(boardStats([dep(5), dep(10, 7), dep(20, 4), dep(30, 83), dep(40, 0, '1'), dep(90, 30), dep(-20, 12)], now)).toEqual({ departures: 5, late: 2, cancelled: 1, worstMin: 83 });
  expect(boardStats([], now)).toEqual({ departures: 0, late: 0, cancelled: 0, worstMin: 0 });
});

it('keeps the NMBS\'s disturbances of the last day and leaves planned works out', async () => {
  const { disturbances } = await import('../adapters/transit/nmbs-alerts.ts');
  const now = Date.parse('2026-12-09T12:00:00+01:00'), d = (id: string, type: string, ageH: number, title: string) => ({ id, type, title, description: 'Door een <b>storing</b> aan de seininrichting.  Vertragingen mogelijk.', link: 'https://www.belgiantrain.be/nl/x', timestamp: String(Math.round((now - ageH * 3600e3) / 1000)) });
  const out = disturbances([d('1', 'disturbance', 1, 'Jette - Dendermonde: Verstoord treinverkeer'), d('2', 'planned', 1, 'Hasselt - Genk'), d('3', 'disturbance', 30, 'Oud nieuws')], now);
  expect(out.length).toBe(1);
  expect(out[0]).toMatchObject({ id: `nmbs-alerts:${(now - 3600e3) / 1000}`, kind: 'transit-alert', title: 'Jette - Dendermonde: Verstoord treinverkeer', detail: 'Door een storing aan de seininrichting. Vertragingen mogelijk.', t: now - 3600e3, severity: 1, basis: 'observed', url: 'https://www.belgiantrain.be/nl/x' });
  expect(out[0].lat).toBeUndefined();
});

it('keeps the MIVB\'s messages that are not long-running works, once each, with their lines', async () => {
  const { messages } = await import('../adapters/transit/mivb-messages.ts');
  const m = (id: string, nl: string, lines: string[], priority = 4) => ({ id, type: 'LongText', priority, lines: JSON.stringify(lines.map((x) => ({ id: x }))), points: '[{"id":"1"}]', content: JSON.stringify([{ type: 'Description', text: [{ en: 'en ' + nl, fr: 'fr ' + nl, nl }] }]) });
  const now = Date.parse('2026-12-09T11:00:00+01:00');
  const out = messages([
    m('1', 'Betoging. 9/12 van 12u30 tot 15u, mogelijke storingen op lijnen 12 21.', ['12'], 6), m('2', 'Betoging. 9/12 van 12u30 tot 15u, mogelijke storingen op lijnen 12 21.', ['21'], 6),
    m('3', 'Werken. Tot eind december, bus 36 omgeleid.', ['36']), m('4', 'Tot 2028, werken. Tram 97 tijdelijk geschrapt.', []), m('5', 'Goede reis op onze lijnen.', ['50'], 9),
    m('6', 'Match. 10/12, 15.30u-1u, bus 75 omgeleid.', ['75']), { id: '7', content: 'not json', lines: '[]', priority: 4 },
  ], now);
  expect(out.map((e) => e.title)).toEqual(['Betoging. 9/12 van 12u30 tot 15u, mogelijke storingen op lijnen 12 21.', 'Match. 10/12, 15.30u-1u, bus 75 omgeleid.']);
  expect(out[0]).toMatchObject({ kind: 'transit-alert', source: 'mivb-messages', severity: 1, basis: 'observed', props: { lines: '12, 21', today: true } });
  expect(out[1]).toMatchObject({ severity: 0, props: { lines: '75' } }); expect(out[1].props.today).toBeUndefined();
  expect(out[0].id).toBe(messages([m('2', 'Betoging. 9/12 van 12u30 tot 15u, mogelijke storingen op lijnen 12 21.', ['21'], 6)], now)[0].id);   // the same text keeps its id whichever stop it hangs at
});

it("shows an event under its name in the visitor's language, where the feed gave one", async () => {
  const { titled } = await import('../../../web/src/live/store.ts');
  const e = { title: 'Violette', props: { titles: { fr: "Changer l'eau des fleurs" } } } as any;
  expect(titled({ ...e }, 'fr').title).toBe("Changer l'eau des fleurs"); expect(titled({ ...e }, 'en').title).toBe('Violette'); expect(titled({ ...e }, '').title).toBe('Violette');
  expect(titled({ title: 'A', props: {} } as any, 'fr').title).toBe('A'); expect(titled({ title: 'A', props: { titles: { fr: 7 } } } as any, 'fr').title).toBe('A');
});

it("keeps a citizen's newest fine-dust reading, and rounds where the house stands", async () => {
  const { citizenSensors } = await import('../../vilvoorde/adapters/env/citizen-air.ts');
  const now = Date.parse('2026-12-09T19:45:00Z');
  const r = (loc: number, at: string, values: Record<string, string>, o: { lat?: string; lon?: string; indoor?: number } = {}) => ({ sensor: { id: 20122, pin: '1', sensor_type: { name: 'SDS011' } }, timestamp: at, location: { id: loc, latitude: o.lat ?? '50.84812345678', longitude: o.lon ?? '4.33654321098', exact_location: 1, indoor: o.indoor ?? 0, country: 'BE' }, sensordatavalues: Object.entries(values).map(([value_type, value]) => ({ value_type, value })) });
  const out = citizenSensors([
    r(1, '2026-12-09 19:41:59', { P1: '21.77', P2: '9.27' }), r(1, '2026-12-09 19:39:20', { P1: '40.00', P2: '30.00' }),        // the newer of two
    r(1, '2026-12-09 19:42:10', { temperature: '11.40', humidity: '99.90' }),                                                   // its other sensor: not fine dust
    r(2, '2026-12-09 19:40:00', { P1: '999.90', P2: '999.90' }), r(3, '2026-12-09 19:40:00', { P2: '8' }, { indoor: 1 }),        // broken; indoors
    r(4, '2026-12-09 18:00:00', { P2: '8' }), r(5, '2026-12-09 19:40:00', { P2: '8' }, { lat: '48.85', lon: '2.35' }),           // old; far away
    r(6, '2026-12-09 19:40:00', { P2: '12.5' }, { lat: '50.851', lon: '4.36' }),
  ], now);
  expect(out.map((e) => e.id)).toEqual(['sensor-community:1', 'sensor-community:6']);
  expect(out[0]).toMatchObject({ kind: 'sensor', label: 'Fijnstofmeter van een burger', lat: 50.848, lon: 4.337, t: Date.parse('2026-12-09T19:41:59Z'), basis: 'observed' });
  expect(out[0].props.readings).toEqual([{ name: 'Fijnstof PM10', value: 21.8, unit: 'µg/m³' }, { name: 'Fijnstof PM2.5', value: 9.27, unit: 'µg/m³' }]);
  expect(out[1].props.readings).toEqual([{ name: 'Fijnstof PM2.5', value: 12.5, unit: 'µg/m³' }]);
  expect(JSON.stringify(out)).not.toMatch(/20122|12345678|SDS011/);          // nothing of the device, and no exact place
});

it('names a work of art in both languages, with its maker and year, and nothing of its keeper', async () => {
  const { works } = await import('../adapters/culture/art.ts');
  const f = (gid: number, p: object, at = [4.3587, 50.8629]) => ({ geometry: { type: 'Point', coordinates: at }, properties: { gid, type: 'MON', style: 'CTP', fr_name: 'La Couleur au Nord', du_name: '*De Kleur aan het Noorden', fr_ad_1: 'Boulevard du Roi Albert II', du_ad_1: 'Koning Albert II laan', artist: 'Pal Horvath', build_year: '1997', maint_1: 'Firma X', note: 'te herstellen', ori_val: '12.000,00 ?', cur_val: '15.000,00 ?', ...p } });
  const out = works([f(1, {}), f(2, { type: 'FON', fr_name: 'Fontaine Anspach', du_name: 'Fontaine Anspach', artist: null, build_year: null }), f(3, { fr_name: ' ', du_name: null }), f(4, {}, [2.35, 48.85])], 1796845000000);
  expect(out.map((e) => e.id)).toEqual(['brussels-public-art:1', 'brussels-public-art:2']);          // one without a name and one far away are left out
  expect(out[0]).toMatchObject({ kind: 'art', label: 'La Couleur au Nord - De Kleur aan het Noorden', lat: 50.8629, lon: 4.3587, props: { artist: 'Pal Horvath', year: 1997, type: 'Kunstwerk of monument', place: 'Boulevard du Roi Albert II - Koning Albert II laan' } });
  expect(out[1]).toMatchObject({ label: 'Fontaine Anspach', props: { type: 'Fontein' } }); expect(out[1].props.artist).toBeUndefined(); expect(out[1].props.year).toBeUndefined();
  expect(JSON.stringify(out)).not.toMatch(/Firma|herstellen|12\.000|15\.000/);
});

it('makes one station of the platforms of a name, and lists its next departures soonest first', async () => {
  const { stations, waits } = await import('../adapters/transit/mivb-stops.ts');
  const st = (key: string, name: string, lat: number, lon: number) => ({ key, name, lat, lon, s: 0 });
  const lineOf = (n: string) => ({ '5': { type: 1, color: '#E6B012' }, '92': { type: 0, color: '#E4222E' }, '38': { type: 3, color: '#8a2be2' } } as Record<string, { type: number; color: string }>)[n];
  const now = Date.parse('2026-12-09T23:00:00+01:00');
  const out = stations([
    { line: '92', dest: 'Schaerbeek G.', stops: [st('6361', 'Parc - Park', 50.8456, 4.3640), st('6400', 'Royale - Koning', 50.8440, 4.3620)] },
    { line: '92', dest: 'Fort-Jaco', stops: [st('6362', 'Parc - Park', 50.8458, 4.3642)] },
    { line: '5', dest: 'Herrmann-Debroux', stops: [st('8012', 'Parc - Park', 50.8457, 4.3641), st('9999', 'Ver', 48.85, 2.35)] },
    { line: '38', dest: 'Centraal Station', stops: [st('1971', 'Parc - Park', 50.8455, 4.3639), st('1972', 'Bushalte', 50.84, 4.36)] },
  ], lineOf, now);
  expect(out.map((e) => e.label).sort()).toEqual(['Parc - Park', 'Royale - Koning']);                       // no bus stop, nothing far away
  const park = out.find((e) => e.label === 'Parc - Park')!;
  expect(park).toMatchObject({ id: 'mivb-stops:6361', kind: 'station', props: { stopId: 'MIVB.6361.6362.8012', names: ['5', '92'], colors: ['#E6B012', '#E4222E'] } });   // the bus platform is not among them; metro first
  expect(park.lat).toBeCloseTo(50.8457, 4);
  const row = (pointid: string, lineid: string, times: [string, string, string][]) => ({ pointid, lineid, passingtimes: JSON.stringify(times.map(([at, fr, nl]) => ({ destination: { fr, nl }, expectedArrivalTime: at, lineId: lineid }))) });
  const w = waits([row('8012', '5', [['2026-12-09T23:11:10.047+01:00', 'HERRMANN-DEBROUX', 'HERRMANN-DEBROUX'], ['2026-12-09T22:50:00+01:00', 'X', 'X']]), row('6361', '92', [['2026-12-09T23:05:34+01:00', 'SCHAERBEEK G.', 'SCHAARBEEK S.']]), { pointid: '1', lineid: '5', passingtimes: 'not json' }], lineOf, now);
  expect(w.map((x) => `${x.name} ${x.headsign} ${x.minutes}`)).toEqual(['Tram 92 Schaerbeek G. - Schaarbeek S. 6', 'Metro 5 Herrmann-Debroux 11']);           // one that left ten minutes ago is not listed
  expect(w[1]).toMatchObject({ route: '5', color: '#E6B012', basis: 'estimated', t: Date.parse('2026-12-09T23:11:10.047+01:00') });
  // the waiting times know platform 706 as "0706": a station kept without the zeros must ask for both
  const { mivbDepartures } = await import('../adapters/transit/mivb-stops.ts'); let asked = '';
  await mivbDepartures({ secret: () => 'k', json: (async (u: string) => { asked = decodeURIComponent(u); return { results: [] }; }) as any }, 'MIVB.706.6361');
  expect(asked).toContain('"0706"'); expect(asked).toContain('"6361"');
});

it('counts shared scooters and bicycles by block, and keeps no vehicle of its own', async () => {
  const { blocks } = await import('../adapters/roads/shared.ts');
  const v = (lat: number, lon: number, type: string, more = {}) => ({ bike_id: 'secret-' + lat, lat, lon, vehicle_type_id: type, is_disabled: false, is_reserved: false, ...more });
  const out = blocks([v(50.8466, 4.3528, 's'), v(50.8468, 4.3532, 's'), v(50.8467, 4.3530, 'b'), v(50.8300, 4.3700, 's'),
    v(50.8466, 4.3528, 's', { is_disabled: true }), v(50.8466, 4.3528, 's', { is_reserved: true }), v(48.85, 2.35, 's'), v(NaN, 4.35, 's')], (t) => t !== 'b', 1e12);
  expect(out).toHaveLength(2);
  const big = out.find((e) => e.label === '3 deelvoertuigen')!;
  expect(big).toMatchObject({ kind: 'bikeshare', source: 'shared-vehicles', props: { bikes: 1, scooters: 2, titles: { en: '3 shared vehicles' } } });
  expect(big.lat).toBeCloseTo(50.8467, 4);
  expect(out.find((e) => e !== big)).toMatchObject({ label: '1 deelvoertuig', props: { bikes: 0, titles: { fr: '1 véhicule partagé' } } });
  expect(JSON.stringify(out)).not.toContain('secret');
});

it('gives a train its calls from the NMBS feed and the timetable, and counts a station\'s departures', async () => {
  const { stations, learn, calls, board, troubled, dayStart } = await import('../adapters/transit/nmbs.ts');
  const day = dayStart('20261214'), at = (hms: string) => day / 1000 + hms.split(':').reduce((s, v) => s * 60 + +v, 0);
  expect(day).toBe(Date.parse('2026-12-14T00:00:00+01:00')); expect(dayStart('20260701')).toBe(Date.parse('2026-07-01T00:00:00+02:00'));
  const f = Object.fromEntries(Object.entries({
    'translations.txt': 'table_name,field_name,record_id,record_sub_id,field_value,language,translation\nstops,stop_name,,,Bruxelles-Nord,nl,Brussel-Noord\n',
    'stops.txt': 'stop_id,stop_lat,stop_lon,stop_name\ngs:n:1,50.88,4.70,Leuven\ngs:n:8812005,50.86,4.36,Bruxelles-Nord\ngs:n:3,50.84,4.34,Midi\n',
    'routes.txt': 'route_id,route_short_name,route_type\nr1,IC,2\nr2,BUS,3\n',
    'trips.txt': 'route_id,trip_headsign,trip_id,trip_short_name\nr1,"Midi, par ici",t1,2203\nr2,x,t2,9\nr1,x,other,1\n',
    'stop_times.txt': 'arrival_time,departure_time,stop_id,stop_sequence,trip_id\n19:21:00,19:23:00,gs:n:8812005_4,2,t1\n19:03:00,19:06:00,gs:n:1_2,1,t1\n19:32:00,19:32:00,gs:n:3_8,3,t1\n10:00:00,10:00:00,gs:n:1_2,1,other\n',
  }).map(([k, v]) => [k, Buffer.from(v)]));
  const tt = { stops: stations(f), trips: new Map(), calls: new Map() }; learn(tt, f, new Set(['t1', 't2', 'gone']));
  expect([...tt.trips]).toEqual([['t1', { label: 'IC', number: '2203', bus: false }], ['t2', { label: 'BUS', number: '9', bus: true }], ['gone', { label: 'Trein', number: '', bus: false }]]);
  // Leuven: left 6 minutes late; Noord: nothing said, so the timetable's times, 6 minutes later, and as late; Midi: the feed's own time and delay
  const u = { trip: { tripId: 't1', startDate: '20261214' }, stopTimeUpdate: [{ stopSequence: 1, stopId: 'gs:n:1_2', departure: { time: at('19:12:00'), delay: 360 } }, { stopSequence: 2, stopId: 'gs:n:8812005_4', scheduleRelationship: 2 }, { stopSequence: 3, stopId: 'gs:n:3_7', arrival: { time: at('19:35:00'), delay: 180 } }] };
  const c = calls(u, tt);
  expect(c.map((s: any) => [s.name, s.station, (s.arr - day) / 60e3, (s.dep - day) / 60e3, s.delayMin])).toEqual([['Leuven', '1', 19 * 60 + 12, 19 * 60 + 12, 6], ['Brussel-Noord', '8812005', 19 * 60 + 27, 19 * 60 + 29, 6], ['Midi', '3', 19 * 60 + 35, 19 * 60 + 35, 3]]);
  const now = day + 19 * 3600e3, cancelled = calls({ ...u, trip: { ...u.trip, scheduleRelationship: 3 }, stopTimeUpdate: [] }, tt);
  expect(board([c, cancelled], ['8812005'], now)).toEqual({ departures: 2, late: 1, cancelled: 1, worstMin: 6 });
  // the delays tab's list: a train once, at the first station it leaves late or cancelled, the cancelled first
  expect(troubled([{ id: 'a', name: 'IC 2203', calls: c }, { id: 'b', name: 'IC 1', calls: cancelled }], ['8812005', '1'], now)).toEqual([{ id: 'b', train: 'IC 1', to: 'Midi', at: 'Leuven', t: day + (19 * 60 + 6) * 60e3, delay: 0, cancelled: true }, { id: 'a', train: 'IC 2203', to: 'Midi', at: 'Leuven', t: day + (19 * 60 + 12) * 60e3, delay: 6, cancelled: false }]);
  expect(troubled([{ id: 'a', name: 'IC 2203', calls: c }], ['3'], now)).toEqual([]);
  expect(board([c], ['1'], now)).toEqual({ departures: 1, late: 1, cancelled: 0, worstMin: 6 }); expect(board([c], ['3'], now).departures).toBe(0);
  // a train the timetable does not know keeps the calls the feed times
  expect(calls({ ...u, trip: { tripId: 'gone', startDate: '20261214' } }, tt).map((s: any) => s.name)).toEqual(['Leuven', 'Midi']);
});
