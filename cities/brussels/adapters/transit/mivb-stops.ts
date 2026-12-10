import { defineAdapter, type AdapterContext } from '../../../../server/src/core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { kindOf } from '../../../../server/src/adapters/transit/gtfs-rt.ts';
import { both, type Seq } from './_mivb.ts';
import { mivbLine, mivbSeqs } from './mivb.ts';

/**
 * The stops of the MIVB's metro and trams, each with its next departures when its card is opened (./_predictions.ts).
 * The stops and their lines are the ones the vehicle feed has already read (./mivb.ts): nothing more is asked for them.
 * A station is all the platforms of one name: the two directions of a tram stop, the four of a metro station where two
 * lines cross. Bus stops are left out: there are some two thousand.
 * The departures come from the MIVB's WaitingTimes on the Belgian Mobility Open Data Portal, with the key the vehicles
 * use (BMC_KEY), one request when a card is opened, kept 25 seconds by the engine.
 */
const KEYED = 'https://api-management-opendata-production.azure-api.net/api', MAX = 6;
type Line = { type?: number; color?: string } | undefined;
const rail = (l: Line) => { const k = kindOf(l?.type); return k === 'subway' || k === 'lightrail' ? k : null; };

/** One station for each name on a metro or tram line: its platforms (six at most), its lines with the metro first, and their colours. */
export function stations(seqs: Seq[], lineOf: (short: string) => Line, now: number): Entity[] {
  const by = new Map<string, { lat: number[]; lon: number[]; keys: Set<string>; lines: Map<string, { color: string; metro: boolean }> }>();
  for (const q of seqs) {
    const l = lineOf(q.line), k = rail(l); if (!k) continue;
    for (const st of q.stops) {
      if (!st.name || !inBounds(st.lat, st.lon)) continue;
      const e = by.get(st.name) ?? { lat: [] as number[], lon: [] as number[], keys: new Set<string>(), lines: new Map<string, { color: string; metro: boolean }>() }; by.set(st.name, e);
      if (!e.keys.has(st.key)) { e.keys.add(st.key); e.lat.push(st.lat); e.lon.push(st.lon); }
      e.lines.set(q.line, { color: /^#[0-9a-f]{6}$/i.test(l?.color ?? '') ? l!.color! : '#7a7f86', metro: k === 'subway' });
    }
  }
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  return [...by].map(([name, e]): Entity => {
    const lines = [...e.lines].sort((a, b) => Number(b[1].metro) - Number(a[1].metro) || a[0].localeCompare(b[0], undefined, { numeric: true }));
    return { id: 'mivb-stops:' + [...e.keys].sort()[0], kind: 'station', source: 'mivb-stops', basis: 'observed', label: name, lat: mean(e.lat), lon: mean(e.lon), t: now, expires: now + 2 * 24 * 3600e3,
      props: { stopId: 'MIVB.' + [...e.keys].sort().slice(0, MAX).join('.'), names: lines.map(([n]) => n), colors: lines.map(([, v]) => v.color) } };
  });
}

/** The MIVB's rows for some platforms, as the departures a station's card lists: soonest first, none that has left. */
export function waits(rows: any[], lineOf: (short: string) => Line, now: number, limit = 12) {
  const out: { route: string; name: string; color: string; headsign: string; dir: number; minutes: number; t: number; status: string; basis: 'estimated' }[] = [];
  for (const r of rows ?? []) {
    let list: any[]; try { list = JSON.parse(r.passingtimes); } catch { continue; }
    for (const p of list ?? []) {
      const t = Date.parse(p?.expectedArrivalTime), line = String(p?.lineId ?? r.lineid ?? ''); if (!Number.isFinite(t) || t < now - 60e3 || !line) continue;
      const l = lineOf(line), k = rail(l);
      out.push({ route: line, name: `${k === 'subway' ? 'Metro' : k === 'lightrail' ? 'Tram' : 'Bus'} ${line}`, color: /^#[0-9a-f]{6}$/i.test(l?.color ?? '') ? l!.color! : '#7a7f86', headsign: both(p.destination), dir: 0, minutes: Math.max(0, Math.round((t - now) / 60e3)), t, status: '', basis: 'estimated' });
    }
  }
  return out.sort((a, b) => a.t - b.t).slice(0, limit);
}

/** The next departures of a station: `stop` is "MIVB." and the numbers of its platforms, as `stations` wrote it. */
export async function mivbDepartures(ctx: Pick<AdapterContext, 'json' | 'secret'>, stop: string) {
  const ids = stop.split('.').slice(1); if (!/^MIVB(\.\d{1,6}){1,6}$/.test(stop)) throw new Error('not a stop of the MIVB');
  const key = ctx.secret('BMC_KEY'); if (!key || key === 'anonymous') return [];
  // the waiting times write a platform with four digits ("0706"), where a station's platforms are kept without the zeros (_mivb.ts norm): both are asked for
  const j = await ctx.json<any>(`${KEYED}/datasets/stibmivb/rt/WaitingTimes?limit=100&where=${encodeURIComponent(`pointid in (${[...new Set(ids.flatMap((i) => [i, i.padStart(4, '0')]))].map((i) => `"${i}"`).join(',')})`)}`, { headers: { 'bmc-partner-key': key }, timeoutMs: 15e3 });
  return waits(j?.results ?? [], mivbLine, Date.now());
}

export default defineAdapter({
  id: 'mivb-stops',
  intervalMs: 6 * 3600e3,
  staleAfterMs: 3 * 24 * 3600e3,
  requires: ['BMC_KEY'],
  async poll(ctx) {
    // ponytail: at start-up both feeds begin together, so this one waits up to a minute for the vehicles' first reading (the stops, then the lines' kinds)
    let out: Entity[] = [];
    for (let i = 0; i < 30 && !(out = stations(mivbSeqs(), mivbLine, Date.now())).length; i++) await new Promise((r) => setTimeout(r, 2000));
    if (!out.length) throw new Error('no metro or tram stop: the vehicle feed has not read the lines and their kinds');
    ctx.setEntities(out);
  },
});
