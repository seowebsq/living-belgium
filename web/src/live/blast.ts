import * as THREE from 'three';
import { COMMON_FRAG, U } from '../engine/env.ts';
import type { Engine } from '../engine/engine.ts';
import type { Pose } from '../engine/camera.ts';
import type { Fireball } from './fireball.ts';

/**
 * A simulated explosion over the place the visitor clicks (the city centre when none is given), for show: a flash that lights the whole city, a fireball, a shock front through
 * the air (a fading dome, and a shake as it passes the camera), a ring of dust thrown out along the ground, and a mushroom
 * cloud that rises, rolls, spreads and drifts off on the wind. Nothing in the city is changed by it, and the page says so.
 *
 * The cloud is a few hundred soft billboards, each placed by formula from the time since the blast (no simulation state),
 * shaded with the scene's own sun and sky, glowing from inside while hot, and sorted far to near every frame.
 *
 * A cinematic, deliberately exaggerated sequence: incandescent ejecta, two ground-pressure rings, and a rolling cloud.
 * Cloud growth is compressed into seconds; this is a visual Easter egg, not a physical model. It clears after 90 seconds.
 * Where the browser has WebGPU and the card is up to it, the fireball is a simulated fluid instead of puffs (live/fireball.ts), if it
 * is ready by the time of the click. It burns for some eight seconds, while the cloud of puffs takes over from it.
 *
 * The camera pulls back for the rising cloud, then returns to the original view when the simulation ends.
 */
const FIRE = 56, CAP = 220, STEM = 90, DUST = 110, SPARK = 96, N = FIRE + CAP + STEM + DUST + SPARK, END = 90, TAU = Math.PI * 2;
/** the shock front's distance (m) at t seconds: fast at first, then the speed of sound */
export const shockFront = (t: number) => 343 * t + 700 * (1 - Math.exp(-t / 1.2));
const ease = (t: number, k: number) => 1 - Math.exp(-t / k), ramp = THREE.MathUtils.smoothstep;

const VERT = /* glsl */ `attribute vec4 iPos; attribute vec4 iCol; varying vec2 vUv; varying vec4 vCol; varying vec3 vR,vU,vF;
void main(){ vUv=position.xy; vCol=iCol; vR=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); vU=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vF=normalize(cameraPosition-iPos.xyz); gl_Position=projectionMatrix*viewMatrix*vec4(iPos.xyz+(vR*position.x+vU*position.y)*iPos.w,1.); }`;
const FRAG = COMMON_FRAG + /* glsl */ `varying vec2 vUv; varying vec4 vCol; varying vec3 vR,vU,vF;
void main(){ float r2=dot(vUv,vUv); if(r2>1.) discard; float heat=vCol.x, op=vCol.y, seed=vCol.z, kind=vCol.w;
  vec2 q=vUv*.65+seed*vec2(.37,.71)+uTime*vec2(.009,.014); float n=noise(q)*.5+noise(q*2.3+.2)*.3+noise(q*5.1+.5)*.2;
  if(kind>2.5){ float a=pow(max(0.,1.-r2),2.)*op; gl_FragColor=vec4(mix(vec3(5.,.65,.06),vec3(7.,4.,1.5),heat),a); return; }
  float a=smoothstep(0.,.5,(1.-r2)*(.55+.9*n)-.22)*op; if(a<.004) discard;
  ${'' /* a puff is lit as a lumpy ball: its normal leans toward the camera at the middle and outward at the rim */}
  vec3 N=normalize(vR*vUv.x+vU*vUv.y+vF*sqrt(1.-r2)*1.2+(n-.5)*.8*vU);
  vec3 alb=kind>1.5?vec3(.42,.34,.26):vec3(.27,.25,.24);
  vec3 c=alb*(uSunCol*(.28*max(dot(N,uSunDir),0.)+.04)+uSkyCol*.9+uGndCol*.3*max(-N.y,0.));
  c*=.4+.9*n;
  float glow=heat*mix(.18,1.,smoothstep(.3,.72,n));
  c+=mix(vec3(1.,.075,.008),vec3(1.,.85,.55),clamp(glow*1.3-.2,0.,1.))*glow*(1.-r2*.5)*6.;
  gl_FragColor=vec4(c,a); }`;

export class Blast {
  private t = -1; private base = 0; private group = new THREE.Group(); private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private seed = Float32Array.from({ length: N * 4 }, Math.random); private tmp = new Float32Array(N * 8); private d2 = new Float32Array(N); private order = Array.from({ length: N }, (_, i) => i);
  private iPos: THREE.InstancedBufferAttribute; private iCol: THREE.InstancedBufferAttribute;
  private rings: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  /** where it goes off, in the scene's metres: the centre unless start() is told another place */
  private ox = 0; private oz = 0;
  /** the simulated fluid once it is ready, and whether this explosion uses it */
  private fire: Fireball | null = null; private arming = false; private fluid = false; private at = new THREE.Vector3();
  private pose0: Pose | null = null; private reduced = false; private camera = false;

  constructor(private en: Engine, private note: (on: boolean) => void) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.iPos = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); this.iCol = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.iPos); g.setAttribute('iCol', this.iCol); g.instanceCount = N;
    const puffs = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false }));
    puffs.frustumCulled = false; puffs.renderOrder = 61;
    // the shock front through the air: a dome seen by its rim, as a condensation shell is
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 24, 0, TAU, 0, Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vN,vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform float k; varying vec3 vN,vW; void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(cameraPosition-vW))),4.); gl_FragColor=vec4(vec3(1.4,1.45,1.5),f*k); }',
    }));
    this.dome.frustumCulled = false; this.dome.renderOrder = 60;
    for (let j = 0; j < 2; j++) {
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms: { k: { value: 0 }, hot: { value: j === 0 ? 1 : 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'uniform float k,hot; varying vec2 vP; void main(){ float r=length(vP), e=(r-.88)/.025, w=(r-.81)/.10; float edge=exp(-e*e); float wake=exp(-w*w)*.3; gl_FragColor=vec4(mix(vec3(.65,.8,1.),vec3(2.,.65,.12),hot),(edge+wake)*k); }',
      }));
      ring.rotation.x = -Math.PI / 2; ring.frustumCulled = false; ring.renderOrder = 59; this.rings.push(ring); this.group.add(ring);
    }
    this.group.add(this.dome, puffs); this.group.visible = false; en.scene.add(this.group);
  }
  get on() { return this.t >= 0; }
  /** Someone is about to set one off: fetch and compile the fluid meanwhile. It is kept for the next one. */
  arm() {
    if (this.arming || !('gpu' in navigator) || !['medium', 'high'].includes(this.en.tier)) return; this.arming = true;
    void import('./fireball.ts').then((m) => m.Fireball.create()).then((f) => { if (f) { f.mesh.visible = false; this.group.add(f.mesh); this.fire = f; } }).catch((e) => console.warn('fireball:', e));
  }
  private fov0 = 20;
  start(x = 0, z = 0) {
    if (this.on) return; this.ox = x; this.oz = z;
    this.fov0 = this.en.rig.cam.fov; this.pose0 = { ...this.en.rig.pose }; this.reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.camera = !this.reduced && !this.en.rig.follow; this.base = this.en.city.height(x, z); this.t = 0; this.group.visible = true;
    this.fluid = !!this.fire?.ok; if (this.fire) this.fire.mesh.visible = this.fluid; if (this.fluid) { this.fire!.start(); this.at.set(x, this.base, z); }
    if (this.camera) this.en.rig.flyTo({ x, z, dist: Math.max(6500, Math.min(12000, this.en.rig.pose.dist)), tilt: 32 }, 1.2);
    this.tick(0); this.note(true);
  }
  stop() {
    if (!this.on) return;
    this.t = -1; this.group.visible = false;
    if (this.camera && !this.en.rig.follow && this.pose0) this.en.rig.snap(this.pose0);
    if (this.camera) { this.en.rig.cam.fov = this.fov0; this.en.rig.cam.updateProjectionMatrix(); }
    this.note(false);
  }

  tick(dt: number) {
    if (this.t < 0) return; const t0 = this.t, t = (this.t += dt); if (t > END) { this.stop(); return; }
    const en = this.en, b = this.base, s = this.seed, T = this.tmp, cam = en.rig.cam.position, ox = this.ox, oz = this.oz;
    // A ride or replay started during the effect owns the camera from this point on.
    if (this.camera && en.rig.follow) { this.camera = false; en.rig.cam.fov = this.fov0; en.rig.cam.updateProjectionMatrix(); }
    // The weather's shared flash envelope decays naturally, including after an early stop.
    if (t < 3 && !this.reduced) en.flash = Math.max(en.flash, 7 * Math.exp(-t * 2.2));
    // once the fireball has been seen, back away slowly as the cloud climbs
    if (t0 < 3 && t >= 3 && this.camera) en.rig.flyTo({ x: ox, z: oz, dist: 26000, tilt: 12 }, 14);
    const age = t * 5, fade = 1 - ramp(t, 48, END), wx = U.uWind.value.x * t * 6, wz = U.uWind.value.y * t * 6;
    const H = b + 8500 * ease(age, 90), Rc = 150 + 2400 * ease(age, 150), rc = 120 + 1400 * ease(age, 120), front = shockFront(t);
    if (this.fluid && !this.fire!.ok) { this.fluid = false; this.fire!.mesh.visible = false; } // the card gave up: back to puffs
    let i = 0; const puff = this.fluid ? 0 : 1, late = this.fluid ? 2.5 : 0;
    const put = (x: number, y: number, z: number, r: number, heat: number, op: number, kind: number) => { const k = i * 8; T[k] = x + ox; T[k + 1] = y; T[k + 2] = z + oz; T[k + 3] = r; T[k + 4] = heat; T[k + 5] = op; T[k + 6] = s[i * 4]; T[k + 7] = kind; i++; };
    // the fireball: grows in a breath, rises, and cools into the heart of the cap
    const Rf = 420 * ease(t, 0.45), fy = b + Rf * 0.9 + 110 * t;
    for (let j = 0; j < FIRE; j++) { const k = i * 4, th = s[k] * TAU, ph = Math.acos(2 * s[k + 1] - 1), rr = Math.cbrt(s[k + 2]) * Rf * 0.7;
      put(Math.sin(ph) * Math.cos(th) * rr + wx * 0.3, fy + Math.cos(ph) * rr, Math.sin(ph) * Math.sin(th) * rr + wz * 0.3, (40 + 60 * s[k + 3]) * (0.4 + Rf / 200), 1.4 * Math.exp(-t / 4.5), Math.min(1, t * 20) * (1 - ramp(t, 7, 16)) * puff, 0); }
    // the cap: a ring of smoke rolling over itself, up the middle and down the outside
    for (let j = 0; j < CAP; j++) { const k = i * 4, th = s[k] * TAU, ph = s[k + 1] * TAU - t * 0.06, w = Rc + rc * Math.cos(ph) * 0.9;
      put(Math.cos(th) * w + wx, H + rc * Math.sin(ph) * 0.62, Math.sin(th) * w + wz, (0.75 + 0.5 * s[k + 3]) * (120 + 700 * ease(age, 120)), Math.exp(-t / 12) * (0.5 - 0.5 * Math.sin(ph)) * 1.2, ramp(t, 0.6 + late, 3.5 + late * 1.5) * fade, 1); }
    // the stem: drawn up from the ground into the cap, twisting as it goes
    for (let j = 0; j < STEM; j++) { const k = i * 4, u = s[k], th = s[k + 1] * TAU + t * 0.16, rs = (50 + 550 * ease(age, 90)) * (0.6 + 0.6 * s[k + 2]);
      put(Math.cos(th) * rs + wx * u, b + u * Math.max(0, H - b - rc * 0.35), Math.sin(th) * rs + wz * u, (60 + 420 * ease(age, 90)) * (0.7 + 0.5 * s[k + 3]) * (0.7 + 0.5 * u), 0.9 * Math.exp(-t / 7) * (1 - u), ramp(t, 0.6 + late + u, 2 + late * 1.5 + u * 3) * fade, 1); }
    // The base surge: dust raised behind the shock front out to ~2 km, settling over the next minute.
    for (let j = 0; j < DUST; j++) { const k = i * 4, th = s[k] * TAU, rb = Math.min(front, 2000 + 300 * ease(t, 60)) * (0.8 + 0.35 * s[k + 1]), x = Math.cos(th) * rb, z = Math.sin(th) * rb;
      put(x, en.city.height(x + ox, z + oz) + (20 + 60 * s[k + 2]) * (0.5 + ease(t, 8)), z, (70 + 260 * ease(t, 8)) * (0.7 + 0.6 * s[k + 3]), 0.3 * Math.exp(-t / 3), 0.65 * ramp(t, 0.3, 1.5) * (1 - ramp(t, 22, 65)), 2); }
    // Ballistic embers: a hot crown that arcs outward and cools before it reaches the ground.
    for (let j = 0; j < SPARK; j++) { const k = i * 4, a = s[k] * TAU, life = Math.max(0, t - s[k + 3] * 1.2), speed = 80 + s[k + 1] * 210, r = speed * life;
      const y = b + 100 + (170 + s[k + 2] * 250) * life - 22 * life * life;
      put(Math.cos(a) * r, Math.max(b, y), Math.sin(a) * r, (9 + s[k + 2] * 18) * (1 + life * .05), Math.exp(-life / 4), ramp(life, 0, .2) * (1 - ramp(life, 4, 11)) * ramp(y - b, 0, 100), 3); }
    // far to near, so each puff is laid over the ones behind it
    for (let j = 0; j < N; j++) { const k = j * 8; this.d2[j] = (T[k] - cam.x) ** 2 + (T[k + 1] - cam.y) ** 2 + (T[k + 2] - cam.z) ** 2; }
    this.order.sort((a, c) => this.d2[c] - this.d2[a]);
    const P = this.iPos.array as Float32Array, C = this.iCol.array as Float32Array;
    for (let j = 0; j < N; j++) { const k = this.order[j] * 8; P.set(T.subarray(k, k + 4), j * 4); C.set(T.subarray(k + 4, k + 8), j * 4); }
    this.iPos.needsUpdate = true; this.iCol.needsUpdate = true;
    // the shock front through the air, and the jolt as it passes the camera (late, from far away)
    const d = Math.hypot(cam.x - ox, cam.y - b, cam.z - oz);
    this.dome.visible = t < 15; this.dome.position.set(ox, b, oz); this.dome.scale.setScalar(Math.max(1, front)); this.dome.material.uniforms.k.value = 0.55 * Math.max(0, 1 - t / 15) ** 1.5;
    for (const [j, ring] of this.rings.entries()) { const rt = Math.max(0, t - j * .65); ring.position.set(ox, b + 12 + j * 8, oz); ring.scale.setScalar(Math.max(1, shockFront(rt))); ring.material.uniforms.k.value = ramp(rt, 0, .2) * (1 - ramp(rt, 2, 9)) * .85; ring.visible = rt > 0 && rt < 9; }
    const jolt = 22 * Math.exp(-(((front - d) / 220) ** 2)) * Math.min(1, 4000 / d);
    if (jolt > 0.2 && this.camera) { cam.x += (Math.random() - 0.5) * jolt; cam.y += (Math.random() - 0.5) * jolt; cam.z += (Math.random() - 0.5) * jolt; en.rig.cam.updateMatrixWorld(); }
    // a lens just wide enough for the cloud's top, from wherever the camera is (the camera rig reads it every frame)
    const top = H + rc * 0.62 + (120 + 700 * ease(age, 120)) * 1.2, up = Math.atan2(top * 1.08 - cam.y, Math.hypot(cam.x - ox, cam.z - oz)) * (180 / Math.PI);
    // Reserve room above the cloud for the simulation banner, also in a narrow portrait viewport.
    const width = 2 * Math.atan2(Rc + rc + 120 + 700 * ease(age, 120), Math.max(1, d) * en.rig.cam.aspect) * (180 / Math.PI);
    const want = THREE.MathUtils.clamp(Math.max(2.6 * (up + en.rig.pose.tilt) + 6, width * 1.2), this.fov0, 70), c = en.rig.cam;
    if (this.camera) { c.fov += (want - c.fov) * Math.min(1, dt * 1.5); c.updateProjectionMatrix(); }
    if (this.fluid) { const k = 1 - ramp(t, 4, 8); this.fire!.mesh.visible = k > 0; if (k > 0) this.fire!.frame(dt, k, c, this.at, en.post.w, en.post.h); }
  }
}
