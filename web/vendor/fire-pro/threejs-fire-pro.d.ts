// The part of Fire Pro's API that live/fireball.ts uses. Upstream: https://github.com/dgreenheck/threejs-fire-pro (MIT, see LICENSE),
// commit c284f0b, with f32.patch applied, `npm run build:lib`. It is not on npm and pins three 0.185.1, so the built file is kept here.
// The patch lets it run on cards without `shader-f16` (NVIDIA before RTX), and mends a 0 / 0 that such cards run into.
import type { Object3D } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
export class FireSimulation extends Object3D {
  constructor(options?: Record<string, unknown>);
  initialize(renderer: WebGPURenderer): Promise<void>;
  update(deltaSeconds: number): void;
  addExplosion(options?: Record<string, unknown>): { object: Object3D; trigger(): void };
  addForce(options: Record<string, unknown>): { configure(patch: Record<string, unknown>): unknown };
  readonly stats: { simulationTime: number; droppedTime: number; estimatedMemoryBytes: number; gridLimited: boolean; activeVoxels: number };
  reset(): void;
  dispose(): void;
}
