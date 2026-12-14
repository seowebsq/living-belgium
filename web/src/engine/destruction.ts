import * as THREE from 'three';

const SIZE = 512, SPAN = 4096;
const empty = new THREE.DataTexture(new Float32Array(1), 1, 1, THREE.RedFormat, THREE.FloatType); empty.needsUpdate = true;
export const DAMAGE = { uDamage: { value: empty }, uDamageBox: { value: new THREE.Vector4(0, 0, SPAN, SPAN) }, uDamageTime: { value: 0 }, uDamageOn: { value: 0 } };

/** Shared by the building colour and shadow passes; the original geometry is never overwritten. */
export const DAMAGE_GLSL = /* glsl */ `
uniform sampler2D uDamage; uniform vec4 uDamageBox; uniform float uDamageTime,uDamageOn;
float damageAt(vec2 xz){
  if(uDamageOn<.5) return 0.;
  vec2 uv=(xz-uDamageBox.xy)/uDamageBox.zw;
  if(any(lessThan(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(1.)))) return 0.;
  float stamp=texture2D(uDamage,uv).r;
  return stamp>0.?smoothstep(0.,1.15,max(0.,uDamageTime-stamp+1.)):0.;
}
vec3 collapseBuilding(vec3 p,float height,vec2 center){
  float k=damageAt(center);
  p.y-=max(0.,height)*k*.96;
  return p;
}`;

/** Baked buildings are contiguous material runs. One sample point per run prevents torn roof triangles.
 * Only the opt-in game allocates this attribute; normal city views keep their original GPU memory budget. */
export function buildingCenters(p: Int16Array, a: Uint8Array, x: number, z: number): Float32Array {
  const n = p.length / 4, centers = new Float32Array(n * 2);
  for (let first = 0; first < n;) {
    let end = first + 1, x0 = p[first * 4], x1 = x0, z0 = p[first * 4 + 2], z1 = z0;
    while (end < n && a[end * 4] === a[first * 4] && a[end * 4 + 1] === a[first * 4 + 1] && a[end * 4 + 2] === a[first * 4 + 2] && a[end * 4 + 3] === a[first * 4 + 3]) {
      x0 = Math.min(x0, p[end * 4]); x1 = Math.max(x1, p[end * 4]); z0 = Math.min(z0, p[end * 4 + 2]); z1 = Math.max(z1, p[end * 4 + 2]); end++;
    }
    const cx = x + (x0 + x1) / 32, cz = z + (z0 + z1) / 32;
    for (let i = first; i < end; i++) { centers[i * 2] = cx; centers[i * 2 + 1] = cz; } first = end;
  }
  return centers;
}

/** A bounded, session-only damage field. Texture survives tile reloads and all building LODs. */
export class Destruction {
  private data: Float32Array | null = null; private texture: THREE.DataTexture | null = null;
  private x = 0; private z = 0; private time = 0;
  begin(x: number, z: number) {
    this.reset(); this.x = x - SPAN / 2; this.z = z - SPAN / 2; this.time = 0;
    this.data = new Float32Array(SIZE * SIZE);
    this.texture = new THREE.DataTexture(this.data, SIZE, SIZE, THREE.RedFormat, THREE.FloatType);
    this.texture.minFilter = this.texture.magFilter = THREE.NearestFilter; this.texture.needsUpdate = true;
    DAMAGE.uDamage.value = this.texture; DAMAGE.uDamageBox.value.set(this.x, this.z, SPAN, SPAN); DAMAGE.uDamageTime.value = 0; DAMAGE.uDamageOn.value = 1;
  }
  tick(dt: number) { if (this.data) { this.time += Math.max(0, dt); DAMAGE.uDamageTime.value = this.time; } }
  sample(x: number, z: number): number {
    const i = Math.floor((x - this.x) / SPAN * SIZE), j = Math.floor((z - this.z) / SPAN * SIZE);
    if (!this.data || i < 0 || j < 0 || i >= SIZE || j >= SIZE) return 0;
    const stamp = this.data[j * SIZE + i]; return stamp ? THREE.MathUtils.smoothstep(this.time - stamp + 1, 0, 1.15) : 0;
  }
  /** Stamp the entire building, not just vertices close to the impact. Include one cell of LOD margin. */
  hitBox(x0: number, z0: number, x1: number, z1: number): number {
    if (!this.data || ![x0, z0, x1, z1].every(Number.isFinite) || x1 < x0 || z1 < z0) return 0;
    const cell = SPAN / SIZE, left = Math.max(0, Math.floor((x0 - this.x) / cell) - 1), right = Math.min(SIZE - 1, Math.floor((x1 - this.x) / cell) + 1);
    const top = Math.max(0, Math.floor((z0 - this.z) / cell) - 1), bottom = Math.min(SIZE - 1, Math.floor((z1 - this.z) / cell) + 1); let count = 0;
    for (let j = top; j <= bottom; j++) for (let i = left; i <= right; i++) { const k = j * SIZE + i; if (this.data[k] === 0) { this.data[k] = this.time + 1; count++; } }
    if (count) this.texture!.needsUpdate = true; return count;
  }
  reset() { DAMAGE.uDamageOn.value = 0; DAMAGE.uDamage.value = empty; DAMAGE.uDamageTime.value = 0; this.texture?.dispose(); this.texture = null; this.data = null; }
}
export const destruction = new Destruction();
