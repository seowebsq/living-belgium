import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'; import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'; import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LAYERS, addLayer, type Layer } from './layers.ts';

/**
 * Lines and dots a city may bake beside its tiles: things that have a place but are not buildings or feeds, such as an old
 * shoreline, a flood line, power lines. /city/o/meta.json lists them; each is /city/o/<id>.json, in metres east and north
 * of the city's centre: { lines: [[x, n, x, n, ...], ...], points: [x, n, ...] }. Each becomes a layer, off until asked for.
 * Optional estimatedLines are separate inferred connections, shown green and dashed and independently hideable.
 * Optional moving (metres a second) puts lights on the lines that travel along them: the trams of a network that is gone.
 * They are drawn over the city and show through it: most of them are under the ground or not there yet. Lines are a few
 * pixels wide whatever the distance, with a faint wider band behind, since a hairline is lost against streets and roofs.
 */
/** colour, width in pixels and opacity of a line by how much it is used: once, a few times, often, most */
const HEAT: [string, number, number][] = [['#a8281c', 2, 0.75], ['#ff6a3c', 3, 0.95], ['#ffd24a', 4, 1], ['#ffffff', 5.5, 1]];
/** metres between two lights on a line that has them */
const GAP = 700;
interface OverlayInfo { id: string; name: string; color: string; group?: Layer['group']; note?: string }

export class Overlays {
  private objs = new Map<string, THREE.Object3D | 'loading'>(); private v = ''; private urls = new Map<string, string>();
  constructor(private scene: THREE.Scene, private height: (x: number, z: number) => number) {}

  /** Read the list and add its layers. Quiet in a city that has none. */
  async load(): Promise<boolean> {
    try {
      const r = await fetch('/city/o/meta.json', { priority: 'low' }); if (!r.ok) return false; const m = (await r.json()) as { v: string; overlays: OverlayInfo[] }; this.v = m.v;
      for (const o of m.overlays) addLayer({ id: 'o:' + o.id, name: o.name, group: o.group ?? 'Under the city', on: false, icon: 'dot', color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : '#c9a23f', far: 99, note: o.note, overlay: o.id });
      return m.overlays.length > 0;
    } catch { return false; }
  }

  /** A layer whose lines the server keeps and that can change while the page is open, such as the runs visitors upload. */
  addLive(o: OverlayInfo, url: string, on = false) { this.urls.set(o.id, url); addLayer({ id: 'o:' + o.id, name: o.name, group: o.group ?? 'Under the city', on, icon: 'dot', color: o.color, far: 99, note: o.note, overlay: o.id }); }
  /** Fetch a live layer again. */
  refresh(id: string) { const o = this.objs.get(id); if (o === 'loading') return; if (o) { this.scene.remove(o); o.traverse((m: any) => { m.geometry?.dispose(); m.material?.dispose(); }); } this.objs.delete(id); this.sync(); }

  /** Move the lights of the layers that have them (`moving`), while they show. */
  tick(dt: number) { for (const o of this.objs.values()) { if (o === 'loading' || !o.visible) continue; const m = o.getObjectByName('moving') as LineSegments2 | undefined; if (!m) continue; const mat = m.material as LineMaterial; mat.dashOffset = (mat.dashOffset - m.userData.v * dt) % (mat.dashSize + mat.gapSize); } }

  /** Show what is switched on, fetching each the first time. */
  sync() {
    for (const l of LAYERS) {
      if (!l.overlay) continue; const o = this.objs.get(l.overlay);
      if (o && o !== 'loading') { o.visible = l.on; const estimates = o.getObjectByName('estimates'); if (estimates) estimates.visible = l.estimates !== false; }
      else if (!o && l.on) { this.objs.set(l.overlay, 'loading'); void this.build(l).then((g) => { if (g) { g.visible = l.on; this.objs.set(l.overlay!, g); this.scene.add(g); } else this.objs.delete(l.overlay!); }); }
    }
  }

  private async build(l: Layer): Promise<THREE.Object3D | null> {
    try {
      const r = await fetch(this.urls.get(l.overlay!) ?? `/city/o/${l.overlay}.json?v=${this.v}`); if (!r.ok) return null; const d = (await r.json()) as { lines?: number[][]; points?: number[]; classes?: number[][][]; estimatedLines?: number[][]; moving?: number };
      const g = new THREE.Group(), col = new THREE.Color(l.color); let P: number[] = []; const at = (x: number, n: number, up: number) => { P.push(x, this.height(x, -n) + up, -n); };
      // long runs are cut every 40 m so they follow the ground instead of cutting through hills
      // lines sorted by how much they are used (the runs visitors upload): one pass each, brighter and wider the more
      (d.classes ?? []).forEach((ls, k) => { P = []; for (const s of ls) for (let i = 0; i + 3 < s.length; i += 2) { at(s[i], s[i + 1], 2.5); at(s[i + 2], s[i + 3], 2.5); } const [c, w, a] = HEAT[Math.min(k, HEAT.length - 1)]; if (P.length) { const m = new LineSegments2(new LineSegmentsGeometry().setPositions(P), new LineMaterial({ color: new THREE.Color(c), linewidth: w, transparent: true, opacity: a, depthTest: false, depthWrite: false })); m.renderOrder = 45 + k; m.frustumCulled = false; g.add(m); } }); P = [];
      const positions = (lines: number[][]) => { P = []; for (const s of lines) for (let i = 0; i + 3 < s.length; i += 2) { const k = Math.max(1, Math.ceil(Math.hypot(s[i + 2] - s[i], s[i + 3] - s[i + 1]) / 40)); for (let j = 0; j < k; j++) for (const f of [j / k, (j + 1) / k]) at(s[i] + (s[i + 2] - s[i]) * f, s[i + 1] + (s[i + 3] - s[i + 1]) * f, 2.5); } };
      positions(d.lines ?? []);
      if (P.length) { const geo = new LineSegmentsGeometry().setPositions(P); for (const [w, a] of [[7, 0.22], [2.6, 0.96]]) { const m = new LineSegments2(geo, new LineMaterial({ color: col, linewidth: w, transparent: true, opacity: a, depthTest: false, depthWrite: false })); m.renderOrder = 45; m.frustumCulled = false; g.add(m); } }
      // Lights along the lines: one short dash in a long gap, measured along each whole line (not each piece of it, as
      // computeLineDistances would) so a light keeps going round a bend, each line starting somewhere else along the gap.
      if (d.moving! > 0 && d.lines?.length) {
        P = []; const D: number[] = [];
        d.lines.forEach((s, n) => { let run = (n * 137) % GAP; for (let i = 0; i + 3 < s.length; i += 2) { const len = Math.hypot(s[i + 2] - s[i], s[i + 3] - s[i + 1]), k = Math.max(1, Math.ceil(len / 40)); for (let j = 0; j < k; j++) { for (const f of [j / k, (j + 1) / k]) { at(s[i] + (s[i + 2] - s[i]) * f, s[i + 1] + (s[i + 3] - s[i + 1]) * f, 3); D.push(run + len * f); } } run += len; } });
        const geo = new LineSegmentsGeometry().setPositions(P), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(D), 2, 1); geo.setAttribute('instanceDistanceStart', new THREE.InterleavedBufferAttribute(buf, 1, 0)); geo.setAttribute('instanceDistanceEnd', new THREE.InterleavedBufferAttribute(buf, 1, 1));
        const m = new LineSegments2(geo, new LineMaterial({ color: '#fff6d8', linewidth: 6, dashed: true, dashSize: 45, gapSize: GAP - 45, transparent: true, opacity: 1, depthTest: false, depthWrite: false })); m.name = 'moving'; m.userData.v = d.moving; m.renderOrder = 47; m.frustumCulled = false; g.add(m);
      }
      // Inferred links are green and dashed so colour is never the only distinction.
      positions(d.estimatedLines ?? []);
      if (P.length) { const m = new LineSegments2(new LineSegmentsGeometry().setPositions(P), new LineMaterial({ color: '#7ce69b', linewidth: 3.2, dashed: true, dashSize: 40, gapSize: 25, transparent: true, opacity: 0.96, depthTest: false, depthWrite: false })); m.computeLineDistances(); m.name = 'estimates'; m.visible = l.estimates !== false; m.renderOrder = 46; m.frustumCulled = false; g.add(m); }
      const Q: number[] = []; for (let i = 0; i + 1 < (d.points?.length ?? 0); i += 2) { const x = d.points![i], n = d.points![i + 1]; Q.push(x, this.height(x, -n) + 3, -n); }
      if (Q.length) { const m = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)), new THREE.PointsMaterial({ color: col, size: 8, sizeAttenuation: false, transparent: true, opacity: 0.95, depthTest: false })); m.renderOrder = 45; m.frustumCulled = false; g.add(m); }
      return g;
    } catch { return null; }
  }
}
