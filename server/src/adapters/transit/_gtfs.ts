import { createInflateRaw, inflateRawSync } from 'node:zlib';
import { csv } from '../../core/adapter.ts';

/** Just enough protobuf for GTFS-realtime: fields by number, each a list of varints, 32/64-bit values or byte slices. */
type Field = number | Buffer;
export function pb(buf: Buffer): Map<number, Field[]> {
  const out = new Map<number, Field[]>(); let i = 0;
  const varint = () => { let r = 0, m = 1, b; do { if (i >= buf.length) throw new Error('truncated protobuf'); b = buf[i++]; r += (b & 127) * m; m *= 128; } while (b & 128); return r; };
  while (i < buf.length) {
    const tag = varint(), no = Math.floor(tag / 8), wt = tag & 7; let v: Field;
    if (wt === 0) v = varint();
    else if (wt === 1) { v = buf.subarray(i, i + 8); i += 8; }
    else if (wt === 2) { const n = varint(); if (i + n > buf.length) throw new Error('truncated protobuf'); v = buf.subarray(i, i + n); i += n; }
    else if (wt === 5) { v = buf.readFloatLE(i); i += 4; }
    else throw new Error('bad protobuf wire type ' + wt);
    (out.get(no) ?? out.set(no, []).get(no)!).push(v);
  }
  return out;
}
const msg = (m: Map<number, Field[]> | undefined, n: number) => { const v = m?.get(n)?.[0]; return Buffer.isBuffer(v) ? pb(v) : undefined; };
const str = (m: Map<number, Field[]> | undefined, n: number) => { const v = m?.get(n)?.[0]; return Buffer.isBuffer(v) ? v.toString('utf8') : undefined; };
const num = (m: Map<number, Field[]> | undefined, n: number) => { const v = m?.get(n)?.[0]; return typeof v === 'number' ? v : undefined; };

export interface RtVehicle { id: string; label?: string; trip?: string; route?: string; lat: number; lon: number; bearing?: number; speed?: number; t?: number; status?: number; stop?: string; occupancy?: number }
/** GTFS-realtime VehiclePositions. */
export function vehiclePositions(buf: Buffer): { t?: number; vehicles: RtVehicle[] } {
  const feed = pb(buf), head = msg(feed, 1), vehicles: RtVehicle[] = [];
  for (const e of feed.get(2) ?? []) {
    if (!Buffer.isBuffer(e)) continue;
    const ent = pb(e), v = msg(ent, 4), pos = msg(v, 2), trip = msg(v, 1), desc = msg(v, 8);
    const lat = num(pos, 1), lon = num(pos, 2); if (lat == null || lon == null || (!lat && !lon)) continue;
    const t = num(v, 5);
    vehicles.push({
      id: str(desc, 1) ?? str(ent, 1) ?? '', label: str(desc, 2), trip: str(trip, 1), route: str(trip, 5), lat, lon, bearing: num(pos, 3), speed: num(pos, 5),
      t: t ? t * 1000 : undefined, status: num(v, 4), stop: str(v, 7), occupancy: num(v, 9),
    });
  }
  const t = num(head, 3);
  return { t: t ? t * 1000 : undefined, vehicles };
}

/** Read selected files from a GTFS zip (central directory, stored or deflated; no zip64). */
export const unzip = (buf: Buffer, names: string[]): Record<string, string> => Object.fromEntries(Object.entries(unzipRaw(buf, names)).map(([k, v]) => [k, v.toString('utf8')]));
/** The same, as bytes, for a file too large to hold as text. `max` is the most a file may unpack to. */
export function unzipRaw(buf: Buffer, names: string[], max = 50e6): Record<string, Buffer> {
  const out: Record<string, Buffer> = {};
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip file');
  let p = buf.readUInt32LE(e + 16); const n = buf.readUInt16LE(e + 10);
  for (let k = 0; k < n && buf.readUInt32LE(p) === 0x02014b50; k++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    if (names.includes(name)) {
      const data = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), body = buf.subarray(data, data + size);
      out[name] = method === 8 ? inflateRawSync(body, { maxOutputLength: max }) : body;
    }
    p += 46 + nl + xl + cl;
  }
  return out;
}

/**
 * One file of a zip, line by line, without holding it unpacked: De Lijn's stop_times.txt is 1.4 GB. `line` gets each line
 * after the header, as text. Resolves with the number of lines read; rejects when the file is not in the zip.
 */
export function zipLines(buf: Buffer, name: string, line: (l: string) => void): Promise<number> {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) return Promise.reject(new Error('not a zip file'));
  let p = buf.readUInt32LE(e + 16); const n = buf.readUInt16LE(e + 10);
  for (let k = 0; k < n && buf.readUInt32LE(p) === 0x02014b50; k++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    if (buf.toString('utf8', p + 46, p + 46 + nl) === name) {
      const data = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), body = buf.subarray(data, data + size);
      return new Promise((done, fail) => {
        let rest = '', count = -1; // -1: the header is not counted
        const take = (s: string) => { const parts = (rest + s).split('\n'); rest = parts.pop()!; for (const l of parts) { if (count++ >= 0 && l) line(l.endsWith('\r') ? l.slice(0, -1) : l); } };
        if (method !== 8) { take(body.toString('utf8')); if (rest && count >= 0) line(rest); return done(Math.max(0, count)); }
        const z = createInflateRaw(); z.setEncoding('utf8');
        z.on('data', (s: string) => { try { take(s); } catch (err) { z.destroy(err as Error); } }); z.on('error', fail);
        z.on('end', () => { if (rest && count++ >= 0) line(rest); done(Math.max(0, count)); });
        // in slices, so the loop can serve visitors in between
        let i = 0; const feed = () => { while (i < body.length) { const more = z.write(body.subarray(i, (i += 1 << 20))); if (!more) return void z.once('drain', feed); } z.end(); }; feed();
      });
    }
    p += 46 + nl + xl + cl;
  }
  return Promise.reject(new Error(name + ' is not in the zip'));
}

/**
 * GTFS-realtime TripUpdates: how late each trip is, in seconds, by trip id (the delay at the last stop the feed names).
 * ponytail: a bus that is early reads as on time. A negative delay is a ten-byte varint that pb() cannot hold exactly;
 * read it as a signed value there if minutes early ever matter.
 */
export function tripDelays(buf: Buffer): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of pb(buf).get(2) ?? []) {
    if (!Buffer.isBuffer(e)) continue;
    const tu = msg(pb(e), 3), id = str(msg(tu, 1), 1), stops = tu?.get(2); if (!id || !stops?.length) continue;
    const last = stops[stops.length - 1], st = Buffer.isBuffer(last) ? pb(last) : undefined, d = num(msg(st, 3), 1) ?? num(msg(st, 2), 1) ?? 0;
    out.set(id, d > 0 && d < 6 * 3600 ? d : 0);
  }
  return out;
}

export interface GtfsRoute { name: string; color?: string; /** route_short_name, the number or letter riders use */ short?: string; /** GTFS route_type */ type?: number }
export function gtfsRoutes(zip: Buffer): Record<string, GtfsRoute> {
  const f = unzip(zip, ['routes.txt']), out: Record<string, GtfsRoute> = {};
  for (const r of csv(f['routes.txt'] ?? '')) out[r.route_id] = { name: r.route_long_name || r.route_short_name, color: /^[0-9a-f]{6}$/i.test(r.route_color) ? '#' + r.route_color : undefined, short: r.route_short_name || undefined, type: r.route_type === '' || r.route_type == null ? undefined : +r.route_type };
  return out;
}
