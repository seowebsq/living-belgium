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
