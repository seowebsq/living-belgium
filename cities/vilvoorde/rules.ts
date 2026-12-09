import type { Rule } from '../../server/src/intel/engine.ts';
import { RULES as BRUSSELS, transit } from '../brussels/rules.ts';

/**
 * What Vilvoorde notices across its sources: Brussels's rules, the ones Vilvoorde has the feeds for.
 *   water     rain beside rising water at the gauges of the Zenne and the Woluwe; a gauge that rises 10 cm in an hour
 *   transit   late and cancelled trains on the boards of its two stations; what the NMBS reports about its lines
 *   warning   the KMI's warnings for Brabant, while they hold
 *   motorways how many carriageways of the E19 and the ring run slow, and the slowest
 * Left with Brussels: its bicycles, air, street reports, bike counters and agenda, which Vilvoorde has no feed for, and its
 * closed streets, since the register Vilvoorde reads (GIPOD) gives a closure a place on the map and no street to name.
 */
const of = (id: string) => { const r = BRUSSELS.find((x) => x.id === id); if (!r) throw new Error(`Brussels has no rule "${id}"`); return r; };
/** The places a disturbance must name to matter here: Vilvoorde's own stations and the ends of the lines through them. */
const NEAR = /Vilvoorde|Zaventem|Luchthaven|Brussel|Mechelen|Antwerpen|Leuven/i;
export const RULES: Rule[] = [of('water'), transit('Vilvoorde en Brussels Airport - Zaventem', NEAR), of('warning'), of('motorways')];
