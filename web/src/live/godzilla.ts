import { Arcade } from './arcade.ts';
import { CITY } from '../../../shared/city.ts';
import { Rush, CHAIN_MS } from './rush.ts';
import * as THREE from 'three';
import type { Engine } from '../engine/engine.ts';
import type { Pose } from '../engine/camera.ts';
import { destruction } from '../engine/destruction.ts';
import { h, svg } from '../ui/dom.ts';
import { CONTACT, RECOVERY, STEP_LENGTH, godzillaModel, monsterDepth, monsterMaterial } from './godzilla-model.ts';
import { moveMonster, type MonsterPose } from './rampage.ts';

const MAX = 320, DUST = 96, COOLDOWN = 1.6;
type Fragment = { x: number; y: number; z: number; vx: number; vy: number; vz: number; floor: number; size: number; age: number; spin: number };

/** Player-controlled, resettable local simulation. Loaded only with ?godzilla. */
export class Godzilla {
  private active = false; private reduced = false; private walk = 0; private step = 0; private cooldown = 0; private attack = -1; private smashes = 0;
  private pose: MonsterPose = { x: 0, z: 0, angle: 0 }; private origin = { x: 0, z: 0 }; private saved: Pose | null = null; private fov = 20;
  private keys = new Set<string>(); private touches = new Map<number, string>(); private panel: HTMLElement | null = null;
  private button: HTMLButtonElement; private smashButton: HTMLButtonElement | null = null; private meter: HTMLProgressElement | null = null; private score: HTMLElement | null = null;
  private model: ReturnType<typeof godzillaModel> | null = null; private effects = new THREE.Group(); private rubble: THREE.InstancedMesh | null = null; private dust: THREE.Points | null = null; private target: THREE.Mesh | null = null;
  private fragments: (Fragment | undefined)[] = new Array(MAX); private cursor = 0; private dustCursor = 0; private clouds = new Float32Array(DUST * 5);
  private matrix = new THREE.Object3D(); private focus = new THREE.Vector3(); private follow = () => this.focus;
  private arcade = new Arcade();
  private rush: Rush | null = null;
  private best = 0;
  private readonly recordKey = 'kaiju.rush.v1.' + CITY.id;
  private readonly rushButton = h('button', { type: 'button', onclick: () => this.toggleRush() });
  private readonly stats = h('strong', { class: 'rush-stats' });
  private readonly chain = h('progress', { max: CHAIN_MS, value: 0, 'aria-label': 'Combo time remaining' });
  private readonly tip = h('span', { class: 'kaiju-hint' });
  get on() { return this.active; }

  constructor(private en: Engine, private beforeStart: () => void) {
    try { this.best = Number(localStorage.getItem(this.recordKey)) || 0; } catch { /* Session only */ }
    this.button = h('button', { id: 'b-godzilla', class: 'ib', title: 'Godzilla rampage', 'aria-label': 'Godzilla rampage', 'aria-pressed': 'false', onclick: () => this.on ? this.stop() : this.start() }, svg('M5 20l2-5-2-3 4 1 1-4-1-3 4-2 3 3-2 3 2 4 4 2-1 4h-4l-2-4-2 4z'));
    document.querySelector('.rail')?.append(this.button);
    addEventListener('keydown', (event) => this.key(event, true), true);
    addEventListener('keyup', (event) => this.key(event, false), true);
    addEventListener('blur', () => this.clearInput()); document.addEventListener('visibilitychange', () => this.clearInput());
    // The monster owns the canvas while playing; pointer map gestures must not steal its chase camera.
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'click', 'dblclick', 'contextmenu']) en.canvas.addEventListener(type, (event) => {
      if (this.on) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, { capture: true, passive: false });
  }
  private clearInput() { this.keys.clear(); this.touches.clear(); }
  private key(e: KeyboardEvent, down: boolean) {
    // A key released after focusing Search must still be released in the game.
    if (!down) this.keys.delete(e.key.toLowerCase());
    if (!this.on || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    const key = e.key.toLowerCase(), controls = ['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright', ' ', 'escape', 'q', 'e', 'r', 'f', '+', '=', '-', '_', 'n'];
    if (!controls.includes(key)) return;
    if (key === ' ' && (e.target as HTMLElement)?.closest?.('button')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (key === 'escape' && down) { this.stop(); return; }
    if (key === ' ' && down) this.smash();
    if (down) this.keys.add(key); else this.keys.delete(key);
  }
  private down(...names: string[]) { return names.some((key) => this.keys.has(key) || [...this.touches.values()].includes(key)); }
  private control(label: string, key: string, text: string) {
    const button = h('button', { type: 'button', 'aria-label': label, class: 'kaiju-direction', 'data-control': key }, text);
    button.addEventListener('pointerdown', (event) => { event.preventDefault(); button.setPointerCapture(event.pointerId); this.touches.set(event.pointerId, key); });
    button.addEventListener('click', (event) => { if (event.detail === 0 && this.on) { const id = -key.charCodeAt(0); this.touches.set(id, key); setTimeout(() => this.touches.delete(id), 180); } });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, (event) => this.touches.delete((event as PointerEvent).pointerId));
    return button;
  }
  start() {
    if (this.on) return; this.beforeStart(); this.active = true; this.walk = this.step = this.cooldown = this.smashes = 0; this.attack = -1; this.clearInput();
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rig = this.en.rig; rig.clearKeys(); this.saved = { ...rig.pose }; this.fov = rig.cam.fov;
    this.origin = { x: rig.pose.x, z: rig.pose.z }; this.pose = { ...this.origin, angle: Math.PI - rig.pose.az * Math.PI / 180 };
    destruction.begin(this.pose.x, this.pose.z);
    if (!this.model) { this.model = godzillaModel(); this.en.scene.add(this.model.root); this.buildEffects(); }
    this.model.root.visible = this.effects.visible = true; this.en.casters.push(...this.model.casters, this.rubble!);
    this.resetEffects();
    this.focus.set(this.pose.x, this.en.city.height(this.pose.x, this.pose.z), this.pose.z);
    rig.drift = 0; rig.cam.fov = 42; rig.snap({ x: this.pose.x, z: this.pose.z, az: rig.pose.az + 35, dist: 1100, tilt: 32 }); rig.startFollow(this.follow);
    this.button.classList.add('on'); this.button.setAttribute('aria-pressed', 'true'); document.body.classList.add('kaiju-playing');
    this.score = h('span', { class: 'kaiju-score', role: 'status' }, '0 smashes');
    this.meter = h('progress', { max: COOLDOWN, value: COOLDOWN, 'aria-label': 'Smash charge' });
    this.smashButton = h('button', { class: 'kaiju-smash', onclick: () => this.smash(), type: 'button' }, 'SMASH', h('small', {}, 'SPACE'));
    this.arcade.reset();
    this.rush = null;
    this.rushButton.textContent = 'Start 60s rush';
    this.stats.textContent = 'Best ' + this.best;
    this.chain.hidden = true;
    this.tip.textContent = 'Rush resets the city. Smash fresh buildings within 4s of each other for up to 5× points.';
    this.panel = h('section', { class: 'kaiju-hud', 'aria-label': 'Godzilla controls' },
      h('div', { class: 'kaiju-heading' }, h('div', {}, h('span', { class: 'kaiju-kicker' }, 'CREATURE FEATURE · SIMULATION'), h('h2', {}, 'Godzilla'), this.score), h('button', { class: 'kaiju-exit', onclick: () => this.stop() }, 'Restore city', h('small', {}, 'ESC'))),
      h('div', { class: 'kaiju-rush' }, this.rushButton, this.stats, this.chain),
      h('p', {}, 'W / S to walk · A / D to turn · Space to smash'),
      h('div', { class: 'kaiju-actions' }, h('div', { class: 'kaiju-pad' }, this.control('Walk forward', 'w', '↑'), this.control('Turn left', 'a', '←'), this.control('Walk backward', 's', '↓'), this.control('Turn right', 'd', '→')), h('div', { class: 'kaiju-attack' }, this.smashButton, this.meter)),
      this.arcade.panel, this.tip);
    document.body.append(this.panel); this.en.canvas.tabIndex = 0; this.en.canvas.focus({ preventScroll: true }); this.tick(0);
  }
  private toggleRush() {
    this.en.canvas.focus({ preventScroll: true });
    if (this.rush) {
      this.arcade.reset();
      this.rush = null;
      this.stats.textContent = 'Best ' + this.best;
      this.rushButton.textContent = 'Start 60s rush';
      this.chain.hidden = true;
      this.tip.textContent = 'Free roam. Start a rush to reset the city and try again.';
      return;
    }
    destruction.begin(this.origin.x, this.origin.z);
    this.pose = { ...this.origin, angle: Math.PI - this.saved!.az * Math.PI / 180 };
    this.clearInput();
    this.walk = this.step = this.cooldown = this.smashes = 0;
    this.attack = -1;
    this.resetEffects();
    this.score!.textContent = '0 smashes';
    this.rushButton.textContent = 'End rush';
    this.chain.hidden = false;
    this.tip.textContent = 'Fresh damage only. Steps +10 · Smash +100 · Chain smashes within 4s for up to 5×.';
    this.arcade.start(this.effects, this.pose.x, this.pose.z, this.pose.angle, (x, z) => this.en.city.height(x, z));
    this.rush = new Rush(performance.now());
    this.tick(0);
  }

  private updateRush(now: number) {
    const run = this.rush;
    if (!run) return;
    const left = run.seconds(now);
    if (left) {
      this.arcade.tick(run, now, this.pose.x, this.pose.z, this.reduced);
      this.chain.max = now < run.chainUntil ? 7000 : CHAIN_MS;
      this.chain.value = run.chainLeft(now);
      const label = left + 's · ' + run.points + ' pts · ' + (run.combo || 1) + '×';
      if (this.stats.textContent !== label) this.stats.textContent = label;
      return;
    }
    this.rush = null;
    this.arcade.finish(run);
    const record = run.points > this.best;
    if (record) {
      this.best = run.points;
      try { localStorage.setItem(this.recordKey, String(this.best)); } catch { /* Session only */ }
    }
    this.chain.hidden = true;
    this.stats.textContent = (record ? 'New best! ' : 'Final ') + run.points + ' pts';
    this.rushButton.textContent = 'Play again';
    this.tip.textContent = 'Free roam · Best ' + this.best + ' pts · Peak combo ' + run.peak + '×';
    this.score!.textContent = 'Time up! ' + run.points + ' points';
  }

  stop(restore = true) {
    if (!this.on) return; this.active = false; this.clearInput(); destruction.reset();
    this.model!.root.visible = this.effects.visible = false;
    const own = new Set<THREE.Object3D>([...this.model!.casters, this.rubble!]); this.en.casters = this.en.casters.filter((o) => !own.has(o));
    const rig = this.en.rig; rig.clearKeys();
    if (rig.follow === this.follow) { rig.follow = null; if (restore && this.saved) rig.snap(this.saved); }
    rig.cam.fov = this.fov; rig.cam.updateProjectionMatrix(); this.en.sDirty = true;
    this.arcade.reset();
    this.panel?.remove(); this.panel = null; this.button.classList.remove('on'); this.button.setAttribute('aria-pressed', 'false'); document.body.classList.remove('kaiju-playing');
    if (restore) this.button.focus({ preventScroll: true });
  }
  smash() { if (this.on && this.cooldown <= 0) { this.attack = 0; this.cooldown = COOLDOWN; } }
  tick(rawDt: number) {
    if (!this.on) return;
    if (this.en.rig.follow !== this.follow) { this.stop(false); return; }
    const dt = Math.min(.1, Math.max(0, rawDt)); destruction.tick(dt);
    if (document.activeElement?.matches('input,textarea,select,[contenteditable="true"]')) this.clearInput();
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.down(' ')) this.smash();
    const forward = Number(this.down('w', 'arrowup')) - Number(this.down('s', 'arrowdown')), turn = Number(this.down('a', 'arrowleft')) - Number(this.down('d', 'arrowright'));
    const { x, z } = this.pose;
    const moving = moveMonster(this.pose, this.attack >= 0 ? 0 : forward, turn, dt, this.origin);
    if (moving) {
      this.walk += Math.hypot(this.pose.x - x, this.pose.z - z) / STEP_LENGTH;
      if (this.walk >= this.step + 1) {
        this.step++;
        this.impact(this.pose.x, this.pose.z, 34, false);
      }
    }
    if (this.attack >= 0) {
      const before = this.attack; this.attack += dt;
      if (before < CONTACT && this.attack >= CONTACT) { this.impact(this.pose.x + Math.sin(this.pose.angle) * 85, this.pose.z + Math.cos(this.pose.angle) * 85, this.arcade.radius, true); this.score!.textContent = `${++this.smashes} ${this.smashes === 1 ? 'smash' : 'smashes'}`; }
      if (this.attack > RECOVERY) this.attack = -1;
    }
    const y = this.en.city.height(this.pose.x, this.pose.z); this.focus.set(this.pose.x, y, this.pose.z);
    const model = this.model!; model.root.position.set(this.pose.x, y, this.pose.z); model.root.rotation.y = this.pose.angle; model.animate(dt, this.walk, moving ? forward : 0, turn, this.attack, this.reduced); model.root.updateMatrixWorld(true);
    const tx = this.pose.x + Math.sin(this.pose.angle) * 85, tz = this.pose.z + Math.cos(this.pose.angle) * 85;
    this.target!.scale.setScalar(this.arcade.radius / 100);
    this.target!.position.set(tx, this.en.city.height(tx, tz) + 2, tz);
    const desired = 215 - this.pose.angle * 180 / Math.PI, rig = this.en.rig;
    rig.goal.az += ((((desired - rig.goal.az) % 360) + 540) % 360 - 180) * Math.min(1, dt * 2.5);
    this.meter!.value = COOLDOWN - this.cooldown; this.smashButton!.disabled = this.cooldown > 0;
    this.updateRush(performance.now());
    this.animateEffects(dt); this.en.sDirty = true;
  }
  private impact(x: number, z: number, radius: number, smash: boolean) {
    const changed = this.en.city.crush(x, z, radius); if (!changed) return;
    this.rush?.hit(performance.now(), changed, smash);
    const y = this.en.city.height(x, z), amount = smash ? 42 : 10;
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius * .7, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, size = 3 + Math.random() * (smash ? 12 : 5);
      this.fragments[this.cursor++ % MAX] = { x: px, y: this.en.city.height(px, pz) + 4, z: pz, vx: Math.sin(a) * (20 + Math.random() * 60), vy: 35 + Math.random() * 65, vz: Math.cos(a) * (20 + Math.random() * 60), floor: this.en.city.height(px, pz), size, age: 0, spin: Math.random() * 6 };
    }
    for (let i = 0; i < (smash ? 22 : 6); i++) { const k = this.dustCursor++ % DUST * 5, a = Math.random() * Math.PI * 2, r = Math.random() * radius; this.clouds.set([x + Math.sin(a) * r, y + 10, z + Math.cos(a) * r, 0, 25 + Math.random() * 40], k); }
    if (!this.reduced && smash) { this.en.rig.cam.position.y += 3; this.en.rig.cam.updateMatrixWorld(); }
  }
  private buildEffects() {
    this.target = new THREE.Mesh(new THREE.RingGeometry(98, 100, 64), new THREE.MeshBasicMaterial({ color: 0x92e6c6, transparent: true, opacity: .4, depthWrite: false, side: THREE.DoubleSide })); this.target.rotation.x = -Math.PI / 2; this.effects.add(this.target);
    const geometry = new THREE.IcosahedronGeometry(1, 0), material = monsterMaterial(0x5c5144);
    this.rubble = new THREE.InstancedMesh(geometry, material, MAX); this.rubble.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.rubble.frustumCulled = false; this.rubble.userData.depth = monsterDepth; this.effects.add(this.rubble);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3), 3)); g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(DUST), 1)); g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(DUST), 1));
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { scale: { value: 500 } }, transparent: true, depthWrite: false,
      vertexShader: 'attribute float size,alpha; uniform float scale; varying float vA; void main(){ vA=alpha; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=clamp(size*scale/max(1.,-p.z),1.,180.); }',
      fragmentShader: 'varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard; gl_FragColor=vec4(.42,.36,.28,(1.-smoothstep(.15,1.,r))*vA); }' }));
    this.dust.frustumCulled = false; this.dust.renderOrder = 62; this.effects.add(this.dust); this.en.scene.add(this.effects);
  }
  private resetEffects() {
    this.fragments.fill(undefined);
    this.clouds.fill(0);
    this.cursor = this.dustCursor = 0;
    this.rubble!.count = 0;
  }
  private animateEffects(dt: number) {
    const rubble = this.rubble!, m = this.matrix; rubble.count = Math.min(MAX, this.cursor);
    for (let i = 0; i < rubble.count; i++) {
      const p = this.fragments[i]!; p.age += dt;
      if (p.y > p.floor + p.size * .3 || p.vy > 0) {
        p.vy -= 130 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.floor = this.en.city.height(p.x, p.z);
        if (p.y <= p.floor + p.size * .3) { p.y = p.floor + p.size * .3; p.vx = p.vy = p.vz = 0; }
        p.spin += dt * 2;
      }
      m.position.set(p.x, p.y, p.z); m.rotation.set(p.spin, p.spin * .7, p.spin * 1.3); m.scale.set(p.size, p.size * .65, p.size * .8); m.updateMatrix(); rubble.setMatrixAt(i, m.matrix);
    }
    rubble.instanceMatrix.needsUpdate = true;
    const dust = this.dust!, P = dust.geometry.getAttribute('position') as THREE.BufferAttribute, S = dust.geometry.getAttribute('size') as THREE.BufferAttribute, A = dust.geometry.getAttribute('alpha') as THREE.BufferAttribute;
    for (let i = 0; i < DUST; i++) { const k = i * 5; this.clouds[k + 3] += dt; const age = this.clouds[k + 3], alive = this.clouds[k + 4] > 0 && age < 4;
      P.setXYZ(i, this.clouds[k] + age * 5, this.clouds[k + 1] + age * 14, this.clouds[k + 2]); S.setX(i, this.clouds[k + 4] * (1 + age * .8)); A.setX(i, alive ? (1 - age / 4) * .55 : 0);
    }
    P.needsUpdate = S.needsUpdate = A.needsUpdate = true; (dust.material as THREE.ShaderMaterial).uniforms.scale.value = this.en.canvas.clientHeight / (2 * Math.tan(this.en.rig.cam.fov * Math.PI / 360));
  }
}
