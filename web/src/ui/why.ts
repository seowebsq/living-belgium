/**
 * "Why am I seeing this?": where a vehicle or an event on a card comes from, how fresh it is and what of it is worked out
 * rather than reported, as whole sentences. Each is a word-list key with {source} (the source's name) and {age} ("5 min
 * ago") filled in after it is translated, so a language can put them where its grammar wants them.
 */
const VEHICLE: Record<string, string> = {
  observed: '{source} reported where this is {age}. Its movement between reports is smoothed here, not reported.',
  estimated: '{source} gives no position for this. It is placed from its timetable and any reported delay, last updated {age}.',
  scheduled: 'This is where the timetable of {source} puts it, as of {age}. It is not confirmed to be running.',
  historical: 'A recorded position from {source}, played back.',
  simulated: 'Simulated: a representative vehicle, not a real one.',
};
const EVENT: Record<string, string> = {
  observed: 'Published by {source} {age}.',
  estimated: 'Worked out from what {source} published {age}, not reported as such.',
  scheduled: 'Announced by {source} {age}. It is planned, not confirmed to be happening.',
  historical: 'A record from {source} of something that is over.',
  simulated: 'Simulated: representative only, not a real event.',
};
export function why(what: 'vehicle' | 'event', basis: string, health?: string): string[] {
  const s = (what === 'vehicle' ? VEHICLE : EVENT)[basis]; if (!s) return [];
  return health === 'stale' || health === 'error' ? [s, '{source} is not responding right now, so this may be out of date.'] : [s];
}
