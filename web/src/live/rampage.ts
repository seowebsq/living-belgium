export interface MonsterPose { x: number; z: number; angle: number }
/** Tank controls in world metres. Normalized turns and a bounded arena keep the damage texture aligned. */
export function moveMonster(p: MonsterPose, forward: number, turn: number, dt: number, origin: { x: number; z: number }): boolean {
  dt = Math.min(.1, Math.max(0, dt)); p.angle += turn * dt * 1.5;
  const x = p.x + Math.sin(p.angle) * forward * dt * 105, z = p.z + Math.cos(p.angle) * forward * dt * 105;
  const dx = x - origin.x, dz = z - origin.z, d = Math.hypot(dx, dz), k = d > 1750 ? 1750 / d : 1;
  const nx = origin.x + dx * k, nz = origin.z + dz * k, moving = Math.hypot(nx - p.x, nz - p.z) > .001;
  p.x = nx; p.z = nz; return moving;
}
