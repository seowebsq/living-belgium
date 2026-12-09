import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'; import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'; import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { CameraRig } from '../engine/camera.ts';

/**
 * A run played again: its line lit up, and a dot going along it with the camera behind. A run is kept without its times
 * (server/src/runs.ts), so it is played at one even pace: six seconds to the kilometre, and never under half a minute
 * or over two. Taking the camera back, or choosing anything else on the map, ends it. A line asked to be kept (a
 * suggested loop) stays drawn after that, without the dot, until it is hidden or something else is played.
 */
export class Replay {
  private g: THREE.Group | null = null; private dot: THREE.Mesh | null = null; private pts: THREE.Vector3[] = []; private d: number[] = []; private s = 0; private speed = 0; private i = 1; private mine: (() => THREE.Vector3 | null) | null = null; private keep = false;
  constructor(private scene: THREE.Scene, private height: (x: number, z: number) => number, private rig: CameraRig, private ended: () => void) {}
  /** whether a line is on the map, being gone along or left drawn */
  get shown() { return !!this.g; }

  /** `lines` as the server keeps them: [x, n, x, n, ...] in metres east and north of the centre. `ended` is called when the end is reached. */
  play(lines: number[][], ended?: () => void, keep = false) {
    this.stop(); if (ended) this.ended = ended; this.keep = keep; this.pts = []; this.d = []; const P: number[] = [];
    for (const l of lines) for (let i = 0; i + 1 < l.length; i += 2) {
      const p = new THREE.Vector3(l[i], this.height(l[i], -l[i + 1]) + 3, -l[i + 1]), prev = this.pts[this.pts.length - 1];
      // where the line was broken (the edge of the map, a jump of the watch) the dot steps across at once
      this.d.push(prev ? this.d[this.d.length - 1] + (i === 0 ? 0 : prev.distanceTo(p)) : 0); if (prev && i > 0) P.push(prev.x, prev.y, prev.z, p.x, p.y, p.z); this.pts.push(p);
    }
    const total = this.d[this.d.length - 1] ?? 0; if (this.pts.length < 2 || total <= 0) return false;
    this.speed = total / Math.min(120, Math.max(30, (total / 1000) * 6)); this.s = 0; this.i = 1;
    const g = new THREE.Group(), line = new LineSegments2(new LineSegmentsGeometry().setPositions(P), new LineMaterial({ color: 0xffffff, linewidth: 3, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false })); line.renderOrder = 50; line.frustumCulled = false;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(4.5, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe08a, depthTest: false })); dot.renderOrder = 51; dot.position.copy(this.pts[0]);
    g.add(line, dot); this.scene.add(g); this.g = g; this.dot = dot;
    this.mine = () => dot.position; this.rig.startFollow(this.mine); this.rig.goal.dist = Math.min(this.rig.goal.dist, 900);
    return true;
  }
  tick(dt: number) {
    if (!this.g || !this.dot) return; if (this.rig.follow !== this.mine) { this.rest(); return; }
    this.s += this.speed * dt; const total = this.d[this.d.length - 1]; if (this.s >= total) { this.rest(); this.ended(); return; }
    while (this.i < this.d.length - 1 && this.d[this.i] < this.s) this.i++;
    const a = this.pts[this.i - 1], b = this.pts[this.i], span = this.d[this.i] - this.d[this.i - 1]; this.dot.position.lerpVectors(a, b, span > 0 ? (this.s - this.d[this.i - 1]) / span : 1);
  }
  /** The going round is over: the dot goes and the camera is let go; the line stays if it was asked to. */
  private rest() {
    if (!this.keep) { this.stop(); return; } if (!this.g || !this.dot) return;
    this.g.remove(this.dot); this.dot.geometry.dispose(); (this.dot.material as THREE.Material).dispose(); this.dot = null; if (this.rig.follow === this.mine) this.rig.follow = null; this.mine = null;
  }
  stop() {
    if (!this.g) return; this.scene.remove(this.g); this.g.traverse((m: any) => { m.geometry?.dispose(); m.material?.dispose(); });
    if (this.rig.follow === this.mine) this.rig.follow = null; this.g = this.dot = this.mine = null;
  }
}
