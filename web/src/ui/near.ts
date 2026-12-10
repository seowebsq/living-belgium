import type { CityEvent, Entity } from '../../../shared/model.ts';
/** What /api/near answers (server/src/core/store.ts near): things that stay put and events with their distance in metres, the weather, urgent area-wide alerts. */
export interface Near { entities: (Entity & { d: number })[]; events: (CityEvent & { d: number })[]; weather: { value: any; t: number; basis: string } | null; alerts: CityEvent[] }
/** Kinds of event that get in the way: the list page's "Disruptions". */
const DISRUPT = new Set(['transit-alert', 'elevator-outage', 'traffic', 'road-closure', 'crash', 'bridge', 'snow-emergency', 'weather-alert', 'emergency-alert', 'flood', 'power-outage', 'water-main', 'air-quality', 'water-quality', 'public-works']);
/** Kinds of event one might go to: the list page's "Events". Reports (311, crime, permits) are in neither. */
const GOING = new Set(['sports', 'concert', 'theater', 'festival', 'market', 'museum', 'university', 'lecture', 'parade', 'fireworks', 'demonstration', 'community', 'film', 'public-meeting']);
/** The list page's three lists from one answer: the nearest stops that can give departures, what is on (soonest first), and disruptions (worst first, near before area-wide). Anything that has ended is left out. */
export function sortNear(r: Near, now: number) {
  const on = (e: CityEvent) => !e.end || e.end > now;
  return {
    stops: r.entities.filter((e) => e.kind === 'station').slice(0, 4),
    events: r.events.filter((e) => GOING.has(e.kind) && on(e)).sort((a, b) => (a.start ?? a.t) - (b.start ?? b.t)).slice(0, 12),
    disruptions: [...r.events.filter((e) => DISRUPT.has(e.kind) && on(e)), ...r.alerts.filter((a) => on(a) && !r.events.some((e) => e.id === a.id))].sort((a, b) => b.severity - a.severity).slice(0, 12),
  };
}
