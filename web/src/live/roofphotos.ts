import * as THREE from 'three';
import { toLat, toLon, toX, toZ } from '../../../shared/geo.ts';
import type { PastMaps } from './pastmaps.ts';

/**
 * The newest air photograph a city lists (past/maps.json), cut to one building tile so the roofs can wear it. Nothing new
 * is fetched from its maker: the picture is put together from the same relayed tiles the maps of earlier years use
 * (/city/past/<id>/<z>/<x>/<y>.jpg). A city without air photographs gets null and keeps its drawn roofs.
 * `px` is the side of the picture, a power of two, for the tile's 1000 m. Where a tile of the photograph is missing the
 * picture stays clear, and the shader keeps the drawn roof there.
 * ponytail: the photograph is not a true vertical one, so a tall roof lies a few metres off its walls (the shader leaves
 * tall buildings drawn), and the winter shadows in it do not move with the hour. Shift it by roof edges if that must go.
 */
const TILE = 1000;
// the server relays four tiles at a time and turns away a long queue (server/src/main.ts, `relay`), so no more are asked for at once
let busy = 0; const waiting: (() => void)[] = [];
async function tile(url: string): Promise<ImageBitmap | null> {
  if (busy >= 4) await new Promise<void>((ok) => waiting.push(ok)); busy++;
  try { const r = await fetch(url, { priority: 'low' }); return r.ok ? await createImageBitmap(await r.blob()) : null; } catch { return null; } finally { busy--; waiting.shift()?.(); }
}
export function roofPhotos(past: PastMaps) {
  return async (tx: number, ty: number, px: number): Promise<THREE.Texture | null> => {
    const x0 = tx * TILE, zN = -(ty + 1) * TILE, m = await past.best(x0 + TILE / 2, zN + TILE / 2, 9999); if (!m?.photo || typeof createImageBitmap !== 'function') return null;
    const lat = toLat(zN + TILE / 2), z = Math.min(m.z[1], Math.max(m.z[0], Math.ceil(Math.log2((156543.03 * Math.cos((lat * Math.PI) / 180) * px) / TILE)))), n = 2 ** z;
    const col = (lon: number) => Math.floor(((lon + 180) / 360) * n), row = (la: number) => Math.floor(((1 - Math.asinh(Math.tan((la * Math.PI) / 180)) / Math.PI) / 2) * n);
    const lonOf = (c: number) => (c / n) * 360 - 180, latOf = (r: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * r) / n))) * 180) / Math.PI;
    const cv = document.createElement('canvas'); cv.width = cv.height = px; const g = cv.getContext('2d')!, k = px / TILE; let drawn = 0;
    const jobs: Promise<void>[] = [];
    for (let c = col(toLon(x0)); c <= col(toLon(x0 + TILE)); c++) for (let r = row(toLat(zN)); r <= row(toLat(zN + TILE)); r++) jobs.push(tile(`/city/past/${m.id}/${z}/${c}/${r}.jpg`).then((b) => {
      if (!b) return; const X0 = (toX(lonOf(c)) - x0) * k, X1 = (toX(lonOf(c + 1)) - x0) * k, Y0 = (toZ(latOf(r)) - zN) * k, Y1 = (toZ(latOf(r + 1)) - zN) * k;
      // half a pixel wider than its place, so no seam of clear pixels is left between two tiles
      g.drawImage(b, X0 - 0.5, Y0 - 0.5, X1 - X0 + 1, Y1 - Y0 + 1); b.close(); drawn++;
    }));
    await Promise.all(jobs); if (!drawn) return null;
    // row 0 of the picture is the tile's north edge: the shader reads it with v growing southward, so it is not flipped
    const t = new THREE.CanvasTexture(cv); t.flipY = false; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.userData.px = px; return t;
  };
}
