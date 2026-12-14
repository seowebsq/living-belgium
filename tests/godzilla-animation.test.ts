import { expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import { CONTACT, godzillaModel, RECOVERY, STEP_LENGTH } from '../web/src/live/godzilla-model.ts';

it.each([-1, 1])('plants the support foot for a full step in direction %i', direction => {
  const model = godzillaModel();
  const foot = model.root.getObjectByName('ankle')!;
  for (let i = 0; i < 60; i++) model.animate(1/60, 0, direction, 0, -1, false);
  for (let i = 0; i <= 30; i++) {
    model.root.position.z = direction * STEP_LENGTH * i / 30;
    model.animate(1/60, i / 30, direction, 0, -1, false);
    const pos = foot.getWorldPosition(new Vector3());
    expect(pos.z).toBeCloseTo(direction * STEP_LENGTH / 2);
    expect(pos.y).toBeCloseTo(8);
  }
});

it('brings the claws down at impact and keeps the model above ground', () => {
  const model = godzillaModel();
  const claw = model.root.getObjectByName('hand-claw')!;
  for (let i = 0; i <= RECOVERY * 100; i++) {
    model.animate(.01, 0, 0, 0, i / 100, false);
    model.root.updateMatrixWorld(true);
    expect(new Box3().setFromObject(model.root, true).min.y).toBeGreaterThan(-.01);
    if (i / 100 === CONTACT) {
      expect(new Box3().setFromObject(claw, true).min.y).toBeLessThan(1);
      expect(Math.abs(claw.getWorldPosition(new Vector3()).z - 85)).toBeLessThan(4);
    }
  }
});

it('allows idle breathing to settle completely with reduced motion', () => {
  const model = godzillaModel();
  const sample = (reduced: boolean) => {
    model.animate(.1, 0, 0, 0, -1, reduced);
    model.root.updateMatrixWorld(true);
    return model.casters.map(mesh => mesh.matrixWorld.clone());
  };
  expect(sample(false)).not.toEqual(sample(false));
  expect(sample(true)).toEqual(sample(true));
});
