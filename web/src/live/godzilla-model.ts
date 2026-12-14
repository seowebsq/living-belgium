import * as THREE from 'three';
import { COMMON_FRAG, U } from '../engine/env.ts';

const VERT = /* glsl */ `varying vec3 vW; void main(){ vec4 p=vec4(position,1.);
#ifdef USE_INSTANCING
p=instanceMatrix*p;
#endif
vW=(modelMatrix*p).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
export const monsterDepth = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'void main(){}', colorWrite: false, side: THREE.DoubleSide });
export function monsterMaterial(color: number, glow = 0) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, color: { value: new THREE.Color(color) }, glow: { value: glow } }, vertexShader: VERT,
    fragmentShader: COMMON_FRAG + `varying vec3 vW; uniform vec3 color; uniform float glow;
void main(){ vec3 N=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(N,cameraPosition-vW)<0.) N=-N;
vec3 c=lit(color,N,vW,.85)+color*(glow+.2+uNight*.5);
float rim=1.-abs(dot(N,normalize(cameraPosition-vW))); c+=vec3(.035,.10,.08)*rim*rim;
gl_FragColor=vec4(fog(c,vW,cameraPosition),1.); }`, side: THREE.DoubleSide });
}

export const STEP_LENGTH = 52, CONTACT = .28, RECOVERY = .75;
const ease = THREE.MathUtils.smoothstep;

/** A deliberately faceted monster, built locally: articulated limbs, long tail, jaw and luminous dorsal plates. */
export function godzillaModel() {
  const root = new THREE.Group(), body = new THREE.Group(); const hips = new THREE.Group();
  root.add(hips); hips.add(body); body.position.y = -51;
  const skin = monsterMaterial(0x526e5f), belly = monsterMaterial(0x78846a), armor = monsterMaterial(0x344c43), plates = monsterMaterial(0x4abfc2, .8), eye = monsterMaterial(0xffbd51, 2), teeth = monsterMaterial(0xdacfa8);
  const casters: THREE.Mesh[] = [];
  const ball = new THREE.IcosahedronGeometry(1, 1), claw = new THREE.ConeGeometry(1, 1, 5), plate = new THREE.ConeGeometry(1, 1, 4);
  const part = (parent: THREE.Object3D, mat: THREE.ShaderMaterial, geo: THREE.BufferGeometry, pos: number[], scale: number[]) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(pos[0], pos[1], pos[2]); m.scale.set(scale[0], scale[1], scale[2]); m.userData.depth = monsterDepth; parent.add(m); casters.push(m); return m;
  };
  part(body, skin, ball, [0, 83, 0], [30, 48, 25]);
  part(body, belly, ball, [0, 77, 18], [21, 33, 12]);
  part(body, skin, ball, [0, 119, 3], [21, 26, 19]);
  const head = new THREE.Group(); head.position.set(0, 133, 12); body.add(head);
  part(head, skin, ball, [0, 7, 0], [21, 18, 24]);
  part(head, skin, ball, [0, -1, 22], [18, 10, 19]);
  const jaw = new THREE.Group(); head.add(jaw); jaw.position.set(0, -13, 2);
  part(jaw, armor, ball, [0, 0, 17], [17, 5, 20]);
  for (const side of [-1, 1]) {
    part(head, eye, ball, [side * 18, 10, 14], [2.4, 2.2, 4]);
    const brow = part(head, armor, ball, [side * 17, 14, 11], [7, 4, 9]); brow.rotation.z = side * -.2;
    for (let j = 0; j < 5; j++) { const tooth = part(head, teeth, claw, [side * (12 - j), -8, 8 + j * 6], [2, 7, 2]); tooth.rotation.z = Math.PI; }
  }
  const arms: THREE.Group[] = [], legs: { leg: THREE.Group; knee: THREE.Group; foot: THREE.Group }[] = [], tail: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * 28, 108, 6); body.add(arm); arms.push(arm);
    part(arm, skin, ball, [side * 4, -11, 6], [10, 20, 10]);
    part(arm, skin, ball, [side * 6, -26, 19], [9, 12, 16]);
    part(arm, armor, ball, [side * 6, -28, 31], [11, 9, 10]);
    for (let j = 0; j < 3; j++) { const c = part(arm, teeth, claw, [side * 6 + (j - 1) * 5, -31, 40], [2, 10, 2]); c.name = 'hand-claw'; c.rotation.x = Math.PI / 2; }
    const leg = new THREE.Group(); leg.position.set(side * 19, 51, 0); root.add(leg);
    part(leg, skin, ball, [0, -13, 0], [16, 25, 17]);
    const knee = new THREE.Group(); knee.position.y = -27; leg.add(knee);
    part(knee, armor, ball, [0, -11, 0], [12, 18, 12]);
    const foot = new THREE.Group(); foot.name = 'ankle'; foot.position.y = -25; knee.add(foot); legs.push({ leg, knee, foot });
    part(foot, skin, ball, [0, 0, 11], [15, 8, 24]);
    for (let j = 0; j < 3; j++) { const c = part(foot, teeth, claw, [(j - 1) * 9, 0, 32], [4, 13, 4]); c.rotation.x = Math.PI / 2; }
  }
  for (let j = 0; j < 8; j++) {
    const y = 44 + j * 12, z = -17 - Math.sin(j / 7 * Math.PI) * 10;
    const p = part(body, armor, plate, [0, y, z - 7], [13, 26, 12]); p.rotation.x = -.8;
    const glow = part(body, plates, plate, [0, y + 3, z - 10], [8, 22, 7]); glow.rotation.x = -.8;
  }
  let parent: THREE.Object3D = root;
  for (let j = 0; j < 9; j++) {
    const joint = new THREE.Group(); joint.position.set(0, j === 0 ? 49 : -3, j === 0 ? -17 : -22); parent.add(joint); tail.push(joint);
    part(joint, skin, ball, [0, -2, -13], [Math.max(3, 17 - j * 1.65), Math.max(3, 16 - j * 1.5), 19]);
    if (j < 7) part(joint, plates, plate, [0, 12 - j, -13], [6 - j * .5, 15 - j, 6]); parent = joint;
  }
  let clock = 0, drive = 0, steer = 0;
  return { root, casters, animate(dt: number, steps: number, direction: number, turn: number, attack: number, reduced: boolean) {
    if (!dt && !steps) clock = drive = steer = 0;
    clock += dt;
    drive = THREE.MathUtils.damp(drive, direction, 16, dt);
    steer = THREE.MathUtils.damp(steer, turn, 7, dt);
    const motion = reduced ? 0 : 1, pace = Math.abs(drive), phase = steps * Math.PI;
    const breath = Math.sin(clock * 2) * motion;
    const windup = ease(attack, 0, .16) * (1 - ease(attack, .16, CONTACT));
    const hit = ease(attack, .16, CONTACT) * (1 - ease(attack, .34, RECOVERY));
    const swing = drive * Math.cos(phase);
    const drop = motion * (3 * pace * Math.cos(phase) ** 2 + 7 * hit);
    hips.position.set(0, 51 - drop, 16 * hit * motion);
    hips.rotation.set((1.33 * hit - .18 * windup + .015 * breath * (1 - hit)) * (reduced ? .18 : 1),
      motion * (.10 * swing + .13 * steer), motion * .045 * pace * Math.sin(phase));
    head.rotation.set(motion * (.035 * breath - .25 * windup - .55 * hit), motion * (.24 * steer - .08 * swing), 0);
    legs.forEach(({ leg, knee, foot }, i) => {
      // The support foot travels backwards at ground speed. Solve both joints
      // for the ankle target and cancel their pitch to keep the sole level.
      const t = (steps + i) % 2;
      const travel = t < 1 ? .5 - t : ease(t, 1, 2) - .5;
      const z = drive * STEP_LENGTH * travel * (reduced ? .45 : 1) - hips.position.z;
      const lift = t < 1 ? 0 : Math.sin(Math.PI * t) ** 2 * pace * (reduced ? 3 : 12);
      const y = 43 - drop - lift;
      leg.position.y = hips.position.y;
      leg.position.z = hips.position.z;
      knee.rotation.x = Math.acos(THREE.MathUtils.clamp((y*y + z*z - 27*27 - 25*25) / (2*27*25), -1, 1));
      leg.rotation.x = -Math.atan2(z, y) - Math.atan2(25 * Math.sin(knee.rotation.x), 27 + 25 * Math.cos(knee.rotation.x));
      foot.rotation.x = -leg.rotation.x - knee.rotation.x;
      arms[i].rotation.x = ((i ? -1 : 1) * .42 * swing - 1.85 * windup - .70 * hit + .045 * breath * (1 - hit)) * (reduced ? .3 : 1);
    });
    tail[0].position.set(0, 49 - drop, -17 + hips.position.z);
    tail.forEach((joint, i) => {
      joint.rotation.y = motion * (Math.sin(clock * 1.6 - i * .55) * (.028 + .055 * pace) - steer * .085);
      joint.rotation.x = i === 0 ? drop / 175 : 0;
    });
    jaw.rotation.x = .035 * (motion + breath) + (windup + hit) * (reduced ? .15 : .55);
    plates.uniforms.glow.value = reduced ? .7 : .8 + .09 * breath + 1.8 * (windup + hit);
  } };
}
