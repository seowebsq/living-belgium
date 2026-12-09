/**
 * How the weather is for a run, from the weather the scene already follows (the env reading "weather"): one word, and
 * the one reason that counts most when it is not good. Wind chill and heat are judged by what it feels like.
 * The lines drawn here are a runner's rule of thumb, not advice: thunder, snow, sleet, a downpour, a gale or a
 * feeling of -8° or 30° make it poor; any rain, frost, 24°, a stiff wind or fog make it fair.
 */
export type Why = 'thunder' | 'snow' | 'sleet' | 'rain' | 'cold' | 'heat' | 'wind' | 'fog';
export interface Running { level: 'good' | 'fair' | 'poor'; why?: Why }
export function running(w: { tempC?: number; feelsC?: number; windMps?: number; gustMps?: number; precipMmH?: number; wx?: string } | undefined | null): Running | null {
  if (!w || typeof w.tempC !== 'number') return null;
  const feels = w.feelsC ?? w.tempC, wind = w.windMps ?? 0, gust = Math.max(w.gustMps ?? 0, wind), rain = w.precipMmH ?? 0, poor = (why: Why): Running => ({ level: 'poor', why }), fair = (why: Why): Running => ({ level: 'fair', why });
  if (w.wx === 'thunder') return poor('thunder'); if (w.wx === 'sleet') return poor('sleet'); if (w.wx === 'snow') return poor('snow');
  if (rain >= 4) return poor('rain'); if (gust >= 20) return poor('wind'); if (feels <= -8) return poor('cold'); if (feels >= 30) return poor('heat');
  if (w.wx === 'rain' || rain >= 0.3) return fair('rain'); if (feels <= 0) return fair('cold'); if (feels >= 24) return fair('heat'); if (wind >= 9 || gust >= 14) return fair('wind'); if (w.wx === 'fog') return fair('fog');
  return { level: 'good' };
}
