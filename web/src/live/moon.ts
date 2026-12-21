import * as THREE from 'three';
import { CENTER } from '../../../shared/model.ts';
import { dir, sunMoon } from '../engine/sky.ts';

/** The Moon as a globe in the diorama, seen once the camera has pulled far back. It hangs in the direction the Moon has from the city
 *  right now and is lit from where the Sun is, so its phase is today's. It is far too near: at this size the real Moon would be 885 km off. */
// ponytail: distance, size and the zoom at which it appears are one set for every city; make them city.json values if a city needs its own
export const MOON = { dist: 40000, radius: 4000, from: 60000, full: 110000 };
const S = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Where the globe hangs, how it is turned and where its light comes from, as the city sees it: the near side (the middle of the map) faces the city. */
// ponytail: north on the globe is the sky's north pole; the Moon's own axis leans up to 24 degrees from that over a month
export function moonPose(ms: number, lat: number = CENTER.lat, lon: number = CENTER.lon) {
  const { sun, moon } = sunMoon(ms, lat, lon), d = dir(moon.alt, moon.az, new THREE.Vector3()), x = d.clone().negate(), n = dir(lat, 0, new THREE.Vector3()), y = n.addScaledVector(x, -n.dot(x)).normalize();
  return { pos: d.multiplyScalar(MOON.dist), rot: new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)), sun: dir(sun.alt, sun.az, new THREE.Vector3()), /** 0 below the horizon */ up: S(-3, 3, moon.alt) };
}

export class Moon {
  private mesh: THREE.Mesh; private u = { uMap: { value: null as THREE.Texture | null }, uSun: { value: new THREE.Vector3() }, uA: { value: 0 } }; private asked = false; private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private x = new THREE.Vector3();
  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(MOON.radius, 64, 32), new THREE.ShaderMaterial({ transparent: true, uniforms: this.u, vertexShader: 'varying vec2 vU; varying vec3 vN; void main(){ vU=uv; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }', fragmentShader: 'precision highp float; uniform sampler2D uMap; uniform vec3 uSun; uniform float uA; varying vec2 vU; varying vec3 vN; void main(){ float l=max(dot(normalize(vN),uSun),0.); gl_FragColor=vec4(texture2D(uMap,vU).rgb*(.03+1.3*l),uA); }' }));
    this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; this.mesh.renderOrder = -50; scene.add(this.mesh);
  }
  /** ms: the moment the scene is lit for; eye: where the camera is; dist: how far back it is from what it looks at */
  update(ms: number, eye: THREE.Vector3, dist: number) {
    const far = S(MOON.from, MOON.full, dist); if (!far) { this.mesh.visible = false; return; }
    // the picture is only fetched by a visitor who zooms out this far
    if (!this.asked) { this.asked = true; new THREE.TextureLoader().load('/moon.jpg', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.u.uMap.value = t; }); }
    const p = moonPose(ms); this.u.uA.value = far * p.up;
    // the camera stands far to one side of the city and would see round the back of a globe this near: turn globe and sunlight together,
    // so the camera sees the face and the phase the city sees
    this.q.setFromUnitVectors(this.x.copy(p.pos).normalize().negate(), this.v.copy(eye).sub(p.pos).normalize()); p.rot.premultiply(new THREE.Matrix4().makeRotationFromQuaternion(this.q)); this.u.uSun.value.copy(p.sun).applyQuaternion(this.q); this.mesh.visible = !!this.u.uMap.value && this.u.uA.value > 0.01; this.mesh.matrix.copy(p.rot).setPosition(p.pos); this.mesh.matrixWorldNeedsUpdate = true;
  }
}
