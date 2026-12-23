import { describe, expect, it } from 'vitest';
import { CITY } from '../../../shared/city.ts';
import { fileNu } from '../adapters/roads/filenu.ts';

describe('fileNu.be', () => {
  const b = CITY.bounds, pos = [(b.west + b.east) / 2, (b.south + b.north) / 2], far = [b.east + 1, b.north + 1];
  const e = (id: string, o: object) => ({ id, pos, road: 'R0', near: 'Knooppunt Machelen', km: 0, lanes: 0, what: [], ...o });
  const out = fileNu([
    e('w', { cat: 'werken', lanes: 2 }), e('c', { cat: 'afsluiting', road: 'E19' }), e('j', { cat: 'file', km: 5.021, what: ['queuingTraffic'] }),
    e('s', { cat: 'file', km: 0.6, what: ['stationaryTraffic'], near: '' }), e('away', { cat: 'file', pos: far }), e('odd', { cat: 'iets' }), e('nowhere', { cat: 'file', pos: null }),
  ], 1000, { j: 400 });
  it('keeps what lies inside the bounds and is a jam, a closure or works, the gravest first', () => expect(out.map((x) => x.id)).toEqual(['filenu:j', 'filenu:c', 'filenu:s', 'filenu:w']));
  it('says what, where and how long, in Dutch', () => expect(out.map((x) => x.title)).toEqual(['File op de R0 bij Knooppunt Machelen, 5 km', 'E19 afgesloten bij Knooppunt Machelen', 'Stilstaand verkeer op de R0, 0,6 km', 'Wegenwerken op de R0 bij Knooppunt Machelen, 2 rijstroken dicht']));
  it('sorts them into traffic, closures and construction', () => expect(out.map((x) => [x.kind, x.severity])).toEqual([['traffic', 2], ['road-closure', 1], ['traffic', 1], ['construction', 0]]));
  it('counts an event from when it was first seen, and links to its road', () => { expect(out[0].t).toBe(400); expect(out[1].t).toBe(1000); expect(out[0].url).toBe('https://filenu.be/r0'); });
});
