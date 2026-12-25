import * as THREE from 'three';

/**
 * Buildings that are gone, drawn where they stood as pale glass you can see through: a city may bake them as
 * /city/ghosts/meta.json (the list) and /city/ghosts/mesh.bin (their forms, tools/bake/ghosts.py has the layout).
 * They show while their layer is on, and by themselves when the time slider stands in a year in which they stood.
 * They are drawn through today's city, which often stands on the same spot, and take no light: a memory, not a model.
 */
export interface Ghost { id: string; /** names, texts and pages to read on, each in the order of the list's `langs` */ n: string[]; t: string[]; u: string[]; /** the year it was finished and the year it went */ y: [number, number]; /** where its middle stood, metres east and south of the centre */ x: number; z: number; /** its box on the plan and how tall it was: x0, z0, x1, z1, height */ b: [number, number, number, number, number]; /** where its form lies in the mesh: first corner, corners, first index, indices */ r: [number, number, number, number]; /** who made its picture and under which licence, where it has one (/city/ghosts/<id>.jpg) */ p?: string | null }
interface Meta { v: string; langs: string[]; note: string[]; models: Ghost[] }

const VERT = /* glsl */ `varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
// faint on a face seen straight on, brighter where it turns away from the eye (so the form reads), and a line at every floor
const FRAG = /* glsl */ `precision highp float; uniform vec3 uCol; varying vec3 vW;
void main(){
  vec3 N=normalize(cross(dFdx(vW),dFdy(vW))); float f=1.-abs(dot(N,normalize(cameraPosition-vW)));
  float wall=1.-smoothstep(.6,.9,abs(N.y)), line=smoothstep(.44,.5,abs(fract(vW.y/3.6)-.5));
  gl_FragColor=vec4(uCol*(.7+.6*f),.13+.5*f*f+.1*wall*line);
}`;

/** Whether a building stood in a year: from the year it was finished until the year before it went. */
export const stood = (g: Pick<Ghost, 'y'>, year: number) => year >= g.y[0] && year < g.y[1];
/** A text of the list in the visitor's language, or in the list's first. */
export const inList = (texts: string[], langs: string[], lang: string) => texts[Math.max(0, langs.indexOf(lang))] ?? texts[0] ?? '';

export class Ghosts {
  models: Ghost[] = []; langs: string[] = []; note: string[] = []; on = false; year: number | null = null;
  private meta: Meta | null = null; private meshes = new Map<string, THREE.Mesh>(); private ground = new Map<string, number>(); private loading: Promise<void> | null = null;
  constructor(private scene: THREE.Scene, private height: (x: number, z: number) => number) {}

  /** Learn whether this city has any. */
  async load() { try { const r = await fetch('/city/ghosts/meta.json', { priority: 'low' }); if (r.ok) { this.meta = (await r.json()) as Meta; this.models = this.meta.models; this.langs = this.meta.langs; this.note = this.meta.note ?? []; } } catch { /* a city without them */ } return this.models.length > 0; }

  /** Which of them show: all while the layer is on, else those that stood in the year the time slider shows. */
  shown(g: Ghost) { return this.on || (this.year != null && Number.isFinite(this.year) && stood(g, this.year)); }
  /** Set the layer and the year, and show accordingly; the forms are fetched the first time one is to be seen. */
  async show(on: boolean, year: number | null) {
    this.on = on; this.year = year; if (!this.models.some((g) => this.shown(g))) { for (const m of this.meshes.values()) m.visible = false; return; }
    if (!this.meshes.size) await (this.loading ??= this.build());
    for (const g of this.models) { const m = this.meshes.get(g.id); if (m) m.visible = this.shown(g); }
  }

  private async build() {
    try {
      const b = await (await fetch(`/city/ghosts/mesh.bin?v=${this.meta!.v}`)).arrayBuffer(), dv = new DataView(b);
      if (dv.getUint32(0, true) !== 0x3147424c) throw new Error('not a ghost mesh');           // "LBG1"
      const nv = dv.getUint32(4, true), ni = dv.getUint32(8, true), P = new Float32Array(b, 12, nv * 3), I = new Uint32Array(b, 12 + nv * 12, ni);
      const mat = new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color('#cfe6ff') } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false });
      for (const g of this.models) {
        // each stands on today's ground under its middle; in the file its own ground is at 0
        const [v0, vn, i0, n] = g.r, y0 = Math.max(0, this.height(g.x, g.z)), p = P.slice(v0 * 3, (v0 + vn) * 3); for (let k = 1; k < p.length; k += 3) p[k] += y0;
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setIndex(new THREE.BufferAttribute(I.slice(i0, i0 + n), 1));
        const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 44; m.visible = false; this.scene.add(m); this.meshes.set(g.id, m); this.ground.set(g.id, y0);
      }
    } catch { /* they stay unseen */ }
  }

  /** The ghost a ray meets first, by its box, and how far along the ray. */
  pick(ray: THREE.Ray): { g: Ghost; dist: number } | null {
    let best: Ghost | null = null, bt = Infinity; const o = ray.origin, d = ray.direction;
    for (const g of this.models) {
      if (!this.meshes.get(g.id)?.visible) continue; const [x0, z0, x1, z1, top] = g.b, y0 = this.ground.get(g.id) ?? 0; let lo = 0, hi = bt;
      for (const [a0, a1, oo, dd] of [[x0, x1, o.x, d.x], [y0, y0 + top, o.y, d.y], [z0, z1, o.z, d.z]]) { const a = (a0 - oo) / dd, c = (a1 - oo) / dd; lo = Math.max(lo, Math.min(a, c)); hi = Math.min(hi, Math.max(a, c)); }
      if (lo <= hi && lo < bt) { bt = lo; best = g; }
    }
    return best ? { g: best, dist: bt } : null;
  }
}
