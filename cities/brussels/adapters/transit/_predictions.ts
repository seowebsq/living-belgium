import type { AdapterContext } from '../../../../server/src/core/adapter.ts';
import { departures } from '../../../vilvoorde/adapters/transit/_predictions.ts';
import { mivbDepartures } from './mivb-stops.ts';

/**
 * A station's next departures (the engine's /api/predictions). An NMBS station is asked of iRail, as Vilvoorde does; a
 * stop of the MIVB of the MIVB's own waiting times. The connection borrowed is the MIVB stops', which may read the key;
 * iRail needs none, so an NMBS station is answered through it as well.
 */
export const PREDICTIONS = { adapter: 'mivb-stops', run: (ctx: AdapterContext, stop: string) => (stop.startsWith('MIVB.') ? mivbDepartures(ctx, stop) : departures(ctx, stop)) };
