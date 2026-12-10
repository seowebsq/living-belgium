import { MOVING, type CityEvent, type Entity } from '../../../shared/model.ts';
/**
 * The visitor's own lines (lb.lines, this device only). A line is known by its operator (the first word of its feeds' ids:
 * mbta-vehicles, mbta-stations and mbta-alerts are one operator), its key in that operator's feeds (props.route) and the
 * name riders know it by (a vehicle's label, a stop's line name). Stops and alerts are matched only where the operator's own
 * feed names the line in a field (props.lines, props.names, props.routes); an alert that names it only in its text is not
 * matched, so a line can miss an alert but never gets one that is not its own.
 */
export interface Line { o: string; r: string; n: string; c?: string; stop?: { id: string; n: string } }
const op = (source: string) => source.split('-')[0];
const key = (e: Entity) => (e.props.route == null || e.props.route === '' ? null : String(e.props.route));
export const ofVehicle = (e: Entity): Line | null => { const r = key(e); return MOVING.has(e.kind) && r ? { o: op(e.source), r, n: e.label, c: typeof e.props.color === 'string' ? e.props.color : undefined } : null; };
/** a stop's lines, each with the stop, so its departures can be asked for */
// A key is never set against a name: in Brussels tram 19 and bus 21 both carry the key "21", and the messages' "lines" are
// names. So the name decides, and the key only narrows it where both sides have one. A stop that gives names alone makes a line without a key.
export const ofStop = (e: Entity): Line[] => { const p = e.props as any, ks: string[] | undefined = p.lines, ns: string[] = p.names ?? ks ?? []; return ns.map((n, i) => ({ o: op(e.source), r: String(ks?.[i] ?? ''), n: String(n), c: p.colors?.[i], stop: p.stopId ? { id: String(p.stopId), n: e.label } : undefined })); };
export const same = (a: Line, b: Line) => a.o === b.o && a.n === b.n && (!a.r || !b.r || a.r === b.r);
export const runs = (l: Line, e: Entity) => MOVING.has(e.kind) && op(e.source) === l.o && e.label === l.n && (!l.r || key(e) === l.r);
export const serves = (l: Line, e: Entity) => e.kind === 'station' && op(e.source) === l.o && ((Array.isArray(e.props.names) && e.props.names.includes(l.n)) || (!!l.r && Array.isArray(e.props.lines) && e.props.lines.includes(l.r)));
export const about = (l: Line, e: CityEvent) => op(e.source) === l.o && (Array.isArray(e.props.routes) ? !!l.r && e.props.routes.includes(l.r) : typeof e.props.lines === 'string' && e.props.lines.split(/,\s*/).includes(l.n));
/** one departure from /api/predictions is on the line when its name is the line's, or, where it has no name, its route is */
export const departs = (l: Line, d: { route?: string; name?: string }) => (d.name != null ? d.name === l.n : d.route === (l.r || l.n));

const load = <T>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem('lb.' + k) ?? 'null') ?? d; } catch { return d; } };
const save = (k: string, v: unknown) => { try { localStorage.setItem('lb.' + k, JSON.stringify(v)); } catch { /* private mode */ } };
/** read once and kept here, since the map asks about every vehicle every frame */
export const mine = { lines: load<Line[]>('lines', []), only: load('onlyLines', false) };
export function toggle(l: Line) { const i = mine.lines.findIndex((x) => same(x, l)); if (i >= 0) mine.lines.splice(i, 1); else mine.lines.push(l); save('lines', mine.lines); if (!mine.lines.length) setOnly(false); }
export function setOnly(on: boolean) { mine.only = on; save('onlyLines', on); }
export const isMine = (l: Line) => mine.lines.some((x) => same(x, l));
/** whether the map shows this vehicle while only the visitor's lines are on */
export const shown = (e: Entity) => !mine.only || !MOVING.has(e.kind) || mine.lines.some((l) => runs(l, e));
