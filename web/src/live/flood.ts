/** Lowest connected water level in decimetres, capped at 12 m.
 * Visit cells in rising order so the first route in crosses the lowest sill.
 * Four neighbours prevent leaking diagonally between two high cells. */
export function floodLevels(width: number, heights: Float32Array, sea: Uint8Array) {
  const levels = new Uint8Array(heights.length).fill(255);
  const buckets = Array.from({ length: 121 }, (): number[] => []);
  function visit(i: number, level: number) {
    if (levels[i] !== 255) return;
    const next = Math.max(level, Math.ceil(heights[i] * 10));
    if (next <= 120) {
      levels[i] = next;
      buckets[next].push(i);
    }
  }
  for (let i = 0; i < heights.length; i++) if (sea[i]) visit(i, 0);
  buckets.forEach((queue, level) => {
    for (const i of queue) {
      if (i % width) visit(i - 1, level);
      if (i % width !== width - 1) visit(i + 1, level);
      if (i >= width) visit(i - width, level);
      if (i + width < heights.length) visit(i + width, level);
    }
  });
  return levels;
}
/** What the river measures now, for the flood to count from: the gauge nearest the centre that reports a level in metres. */
export interface GaugeNow { name: string; level: number; unit: string }
export function nearestLevel(gauges: Iterable<{ label?: string; lat?: number; lon?: number; props: any }>, lat: number, lon: number): GaugeNow | null {
  let best: GaugeNow | null = null, d = Infinity;
  for (const g of gauges) { const r = g.props?.readings?.[0], v = Number(r?.value); if (!r || !Number.isFinite(v) || !/^m(\s|$)/.test(String(r.unit)) || g.lat == null || g.lon == null) continue; const k = Math.hypot(g.lat - lat, (g.lon - lon) * 0.63); if (k < d) { d = k; best = { name: String(g.label ?? ''), level: v, unit: String(r.unit) }; } }
  return best;
}
