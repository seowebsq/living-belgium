import { nmbsTrains } from '../../../vilvoorde/adapters/transit/nmbs.ts';

/**
 * NMBS trains through Brussels, placed along the rails between their calls: Vilvoorde's feed, with the two stations that
 * nearly every train through the city calls at, one at each end of the north-south junction. Many more trains are
 * followed here than there, so a train's calls are asked for again every five minutes, not three: iRail is run by
 * volunteers. NMBS's own realtime feed is the proper source once this city is more than a first version.
 */
export default nmbsTrains(['Brussel-Noord', 'Brussel-Zuid'], 300e3);
