import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { gtfsRoutes, type GtfsRoute } from '../../../../server/src/adapters/transit/_gtfs.ts';
import { kindOf } from '../../../../server/src/adapters/transit/gtfs-rt.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tilesDir } from '../../../../server/src/core/load.ts';
import { below, locate, sequences, Tracker, tunnels, type Seq } from './_mivb.ts';

/**
 * The MIVB's metro, trams and buses, from the Belgian Mobility Open Data Portal (data.belgianmobility.io; CC BY 4.0,
 * "Source: STIB-MIVB – Open Data"). A reading says how far each vehicle is past a stop; ./_mivb.ts places it between
 * that stop and the next, on the straight line, and the map then holds it to its baked line where that is near.
 *   BMC_KEY   a key of a free account on the portal: 12,000 requests a day, where this makes about 4,300 (one every
 *             20 seconds, as often as the positions are renewed). Without it the feed is dormant.
 *             BMC_KEY=anonymous tries it without an account, on the portal's 100 requests a day: half an hour's worth.
 * A metro or tram between two stops that lie on a tunnel is marked underground (the tunnels: bake/tunnels.py, from OpenStreetMap).
 * The stops and their order are read once a day, and the lines' numbers, kinds and colours from the timetable.
 */
const OPEN = 'https://api-management-discovery-production.azure-api.net/api', KEYED = 'https://api-management-opendata-production.azure-api.net/api', DAY = 24 * 3600e3;
let seqs: Seq[] = [], lines: Record<string, GtfsRoute & { id: string }> = {}, at = 0; const tracker = new Tracker();
/** What this feed has read of the network, for the feeds beside it (./mivb-stops.ts): the stops of each line in order, and a line's kind and colour by its number. Empty until the first poll. */
export const mivbSeqs = () => seqs, mivbLine = (short: string): (GtfsRoute & { id: string }) | undefined => lines[short];
// where the metro and the trams run under the ground; without the baked file everything stays on the surface
let under: Partial<Record<string, ReturnType<typeof tunnels>>> | undefined;
const load = (): NonNullable<typeof under> => { try { const d = JSON.parse(readFileSync(join(tilesDir(), 'rail/under.json'), 'utf8')); return { subway: tunnels(d.subway), lightrail: tunnels(d.tram) }; } catch { return {}; } };

export default defineAdapter({
  id: 'mivb-vehicles',
  intervalMs: 20e3,
  staleAfterMs: 3 * 60e3,
  requires: ['BMC_KEY'],
  async poll(ctx) {
    const key = ctx.secret('BMC_KEY')!, anon = key === 'anonymous', base = anon ? OPEN : KEYED, headers: Record<string, string> = anon ? {} : { 'bmc-partner-key': key }, now = Date.now();
    if (!seqs.length || now - at > DAY) {
      const [byLine, details] = await Promise.all([ctx.json<any>(`${base}/datasets/stibmivb/static/stopsByLine?limit=1000`, { headers, timeoutMs: 40e3 }), ctx.json<any>(`${base}/datasets/stibmivb/static/StopDetails?limit=-1`, { headers, timeoutMs: 40e3 })]);
      const next = sequences(byLine?.results, details?.results); if (!next.length) throw new Error('no line with known stops in the MIVB\'s lists');
      seqs = next; at = now;
      // numbers, kinds and colours of the lines: without them every vehicle is a bus with its line number, which is still true for most
      const r = await ctx.buffer(`${base}/gtfs/feed/stibmivb/static`, { headers, timeoutMs: 90e3, maxBytes: 80e6 }).then(gtfsRoutes).catch((e) => { ctx.log('timetable not read: ' + (e as Error).message); return null; });
      if (r) { lines = {}; for (const [id, v] of Object.entries(r)) if (v.short) lines[v.short] = { ...v, id }; }
    }
    const j = await ctx.json<any>(`${base}/datasets/stibmivb/rt/VehiclePositions?limit=1000`, { headers, timeoutMs: 15e3 }), out: Entity[] = [];
    for (const rec of j?.results ?? []) {
      const line = String(rec.lineid); let list: any[]; try { list = JSON.parse(rec.vehiclepositions); } catch { continue; }
      const found = list.map((v) => locate(seqs, line, v.pointId, v.directionId, v.distanceFromPoint)).filter((x): x is NonNullable<typeof x> => !!x), info = lines[line], kind = kindOf(info?.type), tun = (under ??= load())[kind];
      for (const n of new Set(found.map((f) => f.seq))) {
        const group = found.filter((f) => f.seq === n), ids = tracker.assign(`${line}|${n}`, group.map((f) => f.s));
        group.forEach((f, i) => {
          if (!inBounds(f.lat, f.lon, 0.02)) return;
          out.push({
            id: `mivb-vehicles:${line}-${ids[i]}`, kind, source: 'mivb-vehicles', basis: 'observed', label: line, lat: f.lat, lon: f.lon, heading: f.heading, t: now, expires: now + 90e3,
            props: { route: kind === 'bus' ? line : (info?.id ?? line), to: seqs[n].dest || undefined, stop: f.next, status: f.atStop ? 'STOPPED_AT' : 'IN_TRANSIT_TO', agency: 'MIVB-STIB', color: info?.color, underground: (tun && below(tun, seqs[n].stops, f.i, f.lat, f.lon)) || undefined },
          });
        });
      }
    }
    ctx.setEntities(out);
  },
});
