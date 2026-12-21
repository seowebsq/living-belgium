import * as THREE from 'three';
import { AmbientLight, DirectionalLight, LinearToneMapping, PerspectiveCamera, SRGBColorSpace, Scene, WebGPURenderer } from 'three/webgpu';
import { FireSimulation } from '../../vendor/fire-pro/threejs-fire-pro.js';
import { U } from '../engine/env.ts';

/**
 * The explosion's first seconds as a real fluid, the burning ball tearing itself up into the cloud, simulated by Fire Pro (vendor/fire-pro). Fire Pro needs WebGPU and the city is
 * drawn with WebGL, so the fluid lives on a hidden canvas of its own, seen by a copy of the city's camera, and each frame is laid
 * into the city's scene as a picture with its own transparency. Loaded only when someone arms the explosion (live/blast.ts).
 */
/** metres of city per unit of simulation: the fluid is a fireball a few metres high, shown large, so that it rises as fast as the puffs' cloud */
const M = 240;
/** how much brighter than white the 8-bit canvas can carry: rendered 1/HDR as bright, multiplied back in the city's scene */
const HDR = 8, MAX_W = 1100, STEP = 1 / 60;

export class Fireball {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private scene = new Scene(); private cam = new PerspectiveCamera(); private sun = new DirectionalLight(); private sky = new AmbientLight();
  private tex: THREE.CanvasTexture; private dead = false; private fwd = new THREE.Vector3();
  private burst;

  private constructor(private r: WebGPURenderer, private sim: FireSimulation) {
    r.toneMapping = LinearToneMapping; r.toneMappingExposure = 1 / HDR; r.outputColorSpace = SRGBColorSpace; r.setClearColor(0, 0);
    this.scene.add(sim, this.sun, this.sun.target, this.sky); this.cam.matrixAutoUpdate = false;
    this.burst = sim.addExplosion({ radius: 0.8, charge: { flame: 0, heat: 3.5, smoke: 0.1, fuel: 0.62 }, outwardSpeed: 5, variation: { period: 0.4, strength: 0.55 } });
    this.burst.object.position.set(0, 0.8, 0);
    sim.addForce({ type: 'turbulence', strength: 2, scale: 1 }); sim.addForce({ type: 'turbulence', strength: 3, scale: 5 });
    // premultiplied on the canvas and kept so: flame is brighter than its own opacity, which un-premultiplying would clip
    this.tex = new THREE.CanvasTexture(r.domElement as HTMLCanvasElement); this.tex.premultiplyAlpha = true; this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { t: { value: this.tex }, z: { value: 0 }, k: { value: 1 } }, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'uniform float z; varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,z,1.); }',
      fragmentShader: `uniform sampler2D t; uniform float k; varying vec2 vUv; void main(){ vec4 c=texture2D(t,vUv); if(c.a+c.r<.002) discard;
        gl_FragColor=vec4(mix(c.rgb/12.92,pow((c.rgb+.055)/1.055,vec3(2.4)),step(.04045,c.rgb))*${HDR.toFixed(1)},c.a)*k; }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 60.5;
  }

  /** Null where the browser or the graphics card cannot run it: the caller then keeps its own cloud. */
  static async create(): Promise<Fireball | null> {
    let r: WebGPURenderer | undefined, sim: FireSimulation | undefined;
    try {
      if (!(await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }))) return null;
      r = new WebGPURenderer({ alpha: true, antialias: false, powerPreference: 'high-performance' }); r.setPixelRatio(1); r.setSize(64, 64, false);
      sim = new FireSimulation({
        voxelSize: 0.125, brickSize: 16, velocityDivisor: 2, smokeDivisor: 2, seed: 1, grid: { maxVoxels: 1.3e6, cutoff: 0.08, ground: true },
        flame: { lifespan: 5, heatRate: 0.78, smokeRate: 5, expansionRate: 6.2, cooling: 0.12, color: '#ffffff', brightness: 15, opacity: 1, temperature: 2630, sootGlow: 5 },
        smoke: { dissipation: 0.3, color: '#4a443e', density: 4.5, scattering: 0.38, shadowDensity: 5.2 },
        motion: { buoyancy: 2.2, smokeWeight: 0.2, damping: 0.1, vorticity: 1.1 }, fuel: { enabled: true, ignitionHeat: 0.4, burnRate: 4 },
        lighting: { illuminateScene: false, intensity: 1 }, rendering: { lightingDivisor: 4, filter: 'quadratic', raySteps: 96, halfResolution: true },
      });
      const f = new Fireball(r, sim); await sim.initialize(r);
      const device = (r.backend as unknown as { device: GPUDevice }).device; void device.lost.then(() => (f.dead = true)); device.addEventListener('uncapturederror', (e) => { console.warn('fireball:', e.error.message); f.dead = true; });
      // one small burst nobody sees, so every shader is compiled and proven before the real one
      f.cam.matrixWorld.makeTranslation(0, 1, 8); f.cam.matrixWorldInverse.copy(f.cam.matrixWorld).invert(); f.burst.trigger();
      for (let i = 0; i < 4; i++) { sim.update(STEP); r.render(f.scene, f.cam); await new Promise((ok) => setTimeout(ok, 30)); }
      await device.queue.onSubmittedWorkDone(); sim.reset(); if (f.dead) { f.dispose(); return null; }
      return f;
    } catch (e) { console.warn('fireball:', e); sim?.dispose(); r?.dispose(); return null; }
  }

  get ok() { return !this.dead; }
  get stats() { return this.sim.stats; }
  start() { this.sim.reset(); this.burst.trigger(); }

  /** One step of the fluid and its picture. `k`: how much of it still shows; `at`: where the blast is. */
  frame(dt: number, k: number, cam: THREE.PerspectiveCamera, at: THREE.Vector3, w: number, h: number) {
    const c = this.cam, s = Math.min(1, MAX_W / w), W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s)), cv = this.r.domElement;
    if (cv.width !== W || cv.height !== H) { this.r.setSize(W, H, false); this.tex.dispose(); }
    this.sim.update(dt);
    c.fov = cam.fov; c.aspect = cam.aspect; c.near = cam.near / M; c.far = cam.far / M; c.updateProjectionMatrix();
    c.matrixWorld.copy(cam.matrixWorld).setPosition((cam.position.x - at.x) / M, (cam.position.y - at.y) / M, (cam.position.z - at.z) / M); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.matrixWorldAutoUpdate = false;
    const lit = (l: DirectionalLight | AmbientLight, v: THREE.Vector3, g: number) => { const m = Math.max(v.x, v.y, v.z, 1e-4); l.color.setRGB(v.x / m, v.y / m, v.z / m); l.intensity = m * g; };
    lit(this.sun, U.uSunCol.value, 1); lit(this.sky, U.uSkyCol.value, 1); this.sun.position.copy(U.uSunDir.value).multiplyScalar(10);
    this.r.render(this.scene, c); this.tex.needsUpdate = true;
    // the picture stands a little in front of the blast's centre, so buildings nearer than that hide it and the rest do not
    const d = Math.max(cam.near * 1.01, this.fwd.copy(at).sub(cam.position).dot(cam.getWorldDirection(new THREE.Vector3())) - 350), n = cam.near, f = cam.far;
    this.mesh.material.uniforms.z.value = (f + n - (2 * f * n) / d) / (f - n); this.mesh.material.uniforms.k.value = k;
  }

  dispose() { this.dead = true; this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tex.dispose(); this.sim.dispose(); this.r.dispose(); }
}
