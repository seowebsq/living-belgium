import { afterEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Blast } from '../web/src/live/blast.ts';
import type { Engine } from '../web/src/engine/engine.ts';

afterEach(() => vi.unstubAllGlobals());

function setup(reduced = false) {
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  const pose = { x: 900, z: -300, dist: 6400, az: 318, tilt: 42 };
  const en = { scene: new THREE.Scene(), city: { height: () => 12 }, flash: 0,
    rig: { cam: new THREE.PerspectiveCamera(20, 1, 10, 200000), pose: { ...pose }, follow: null as (() => THREE.Vector3 | null) | null, flyTo: vi.fn(), snap: vi.fn() } };
  en.rig.cam.position.set(3000, 4000, 3000);
  const note = vi.fn(), blast = new Blast(en as unknown as Engine, note);
  return { en, pose, note, blast };
}

it('ends immediately, restores the lens and view, and can restart without adding scene objects', () => {
  const { en, pose, note, blast } = setup(), objects = en.scene.children.length;
  blast.start(); blast.start(); blast.tick(8);
  expect(note).toHaveBeenCalledTimes(1);
  blast.stop(); blast.stop();
  expect(blast.on).toBe(false); expect(en.scene.children[0].visible).toBe(false);
  expect(en.rig.snap).toHaveBeenCalledWith(pose); expect(en.rig.cam.fov).toBe(20);
  blast.start(); blast.tick(2);
  expect(blast.on).toBe(true); expect(en.scene.children.length).toBe(objects);
  blast.tick(90); expect(blast.on).toBe(false); expect(note.mock.calls.map(([on]) => on)).toEqual([true, false, true, false]);
});

it('goes off where it is told to, and at the centre when not', () => {
  const { en, blast } = setup(), dome = () => en.scene.children[0].children.find((o) => (o as THREE.Mesh).geometry?.type === 'SphereGeometry')!;
  blast.start(1500, -800); blast.tick(4);
  expect(en.rig.flyTo).toHaveBeenNthCalledWith(1, expect.objectContaining({ x: 1500, z: -800 }), 1.2);
  expect(en.rig.flyTo).toHaveBeenNthCalledWith(2, expect.objectContaining({ x: 1500, z: -800, dist: 26000 }), 14);
  expect([dome().position.x, dome().position.z]).toEqual([1500, -800]);
  blast.stop(); blast.start(); blast.tick(1); expect([dome().position.x, dome().position.z]).toEqual([0, 0]);
});

it('keeps the camera and exposure steady with reduced motion', () => {
  const { en, blast } = setup(true), position = en.rig.cam.position.clone();
  blast.start(); blast.tick(.1); expect(en.flash).toBe(0);
  blast.tick(8); expect(en.rig.flyTo).not.toHaveBeenCalled(); expect(en.rig.cam.position.equals(position)).toBe(true);
  expect(en.rig.cam.fov).toBe(20); blast.stop(); expect(en.rig.snap).not.toHaveBeenCalled();
});

it('leaves active follows and weather lightning alone', () => {
  const { en, blast } = setup(), follow = () => new THREE.Vector3();
  en.rig.follow = follow; blast.start(); blast.tick(8); en.flash = .4; blast.stop();
  expect(en.rig.follow).toBe(follow); expect(en.rig.flyTo).not.toHaveBeenCalled(); expect(en.rig.snap).not.toHaveBeenCalled();
  expect(en.rig.cam.fov).toBe(20); expect(en.flash).toBe(.4);
});

it('yields the camera to a follow started during the effect', () => {
  const { en, blast } = setup(); blast.start(); blast.tick(2);
  en.rig.flyTo.mockClear(); en.rig.follow = () => new THREE.Vector3(); blast.tick(2); blast.stop();
  expect(en.rig.flyTo).not.toHaveBeenCalled(); expect(en.rig.snap).not.toHaveBeenCalled(); expect(en.rig.cam.fov).toBe(20);
});

it('does not restore the old pose when a follow starts immediately before stopping', () => {
  const { en, blast } = setup(); blast.start(); en.rig.follow = () => new THREE.Vector3(); blast.stop();
  expect(en.rig.snap).not.toHaveBeenCalled(); expect(en.rig.cam.fov).toBe(20);
});

it('keeps every particle finite through ignition, cloud growth and dissipation', () => {
  const { en, blast } = setup(); blast.start();
  for (const dt of [0, .1, 1, 5, 15, 30, 38]) {
    blast.tick(dt);
    en.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      for (const name of ['iPos', 'iCol']) {
        const attribute = object.geometry.getAttribute(name);
        if (attribute) expect(Array.from(attribute.array).every(Number.isFinite)).toBe(true);
      }
    });
  }
});

it('lets the simulated fluid play the fireball, then hands over to the cloud, and falls back to puffs if it fails', () => {
  const { en, blast } = setup(); Object.assign(en, { post: { w: 800, h: 600 } });
  const fire = { ok: true, mesh: new THREE.Object3D(), start: vi.fn(), frame: vi.fn() }; Object.assign(blast, { fire });
  // opacity of the hot puffs: kind 0 is the fireball
  const ball = () => { const a = (en.scene.children[0].children.find((o) => (o as THREE.Mesh).geometry?.getAttribute('iCol')) as THREE.Mesh).geometry.getAttribute('iCol'); let sum = 0; for (let i = 0; i < a.count; i++) if (a.getW(i) === 0) sum += a.getY(i); return sum; };
  blast.start(); blast.tick(1); expect(fire.start).toHaveBeenCalledTimes(1); expect(fire.mesh.visible).toBe(true); expect(ball()).toBe(0);
  blast.tick(8); const n = fire.frame.mock.calls.length; expect(fire.mesh.visible).toBe(false); blast.tick(1); expect(fire.frame).toHaveBeenCalledTimes(n);
  blast.stop(); blast.start(); blast.tick(1); expect(fire.start).toHaveBeenCalledTimes(2);
  fire.ok = false; blast.tick(.5); expect(fire.mesh.visible).toBe(false); expect(ball()).toBeGreaterThan(0);
});
