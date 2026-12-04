import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveAim } from '../src/aim/aimMath.js';

const ice = { minRange: 2.5, range: 15 };
const fresh = () => ({ dirX: 0, dirZ: 1, yaw: 0, distance: 0, valid: false });

test('points along the floor from the feet to the hit', () => {
  const out = fresh();
  assert.equal(resolveAim({ x: 1, z: 1 }, { x: 1, z: 7 }, ice, out), true);
  assert.equal(out.dirX, 0); assert.equal(out.dirZ, 1);
  assert.equal(out.distance, 6); assert.equal(out.valid, true);
  assert.equal(out.yaw, 0);
});

test('inside minRange is refused but still aimed', () => {
  const out = fresh();
  resolveAim({ x: 0, z: 0 }, { x: 2, z: 0 }, ice, out);
  assert.equal(out.valid, false);
  assert.equal(out.distance, 2.5);
  assert.ok(Math.abs(out.yaw - Math.PI / 2) < 1e-12);
});

test('beyond range is clamped to range and stays legal', () => {
  const out = fresh();
  resolveAim({ x: 0, z: 0 }, { x: 0, z: -40 }, ice, out);
  assert.equal(out.distance, 15); assert.equal(out.valid, true); assert.equal(out.dirZ, -1);
});

test('no hit or a hit at the feet keeps the last heading, but is not legal', () => {
  const out = fresh();
  resolveAim({ x: 0, z: 0 }, { x: 5, z: 0 }, ice, out);
  assert.equal(resolveAim({ x: 0, z: 0 }, null, ice, out), false);
  assert.equal(out.dirX, 1); assert.equal(out.valid, false); assert.equal(out.distance, 5);
  assert.equal(resolveAim({ x: 3, z: 3 }, { x: 3, z: 3 }, ice, out), false);
  assert.equal(out.dirX, 1);
});

test('floorHit meets y = 0 along the ray, and misses level or upward rays', async () => {
  const { floorHit } = await import('../src/aim/aimMath.js');
  const out = { x: 0, y: 0, z: 0 };
  const d = { x: 0, y: -0.6, z: -0.8 }; // unit, pointing forward-down
  assert.equal(floorHit({ x: 1, y: 1.5, z: 0 }, d, out), true);
  assert.ok(Math.abs(out.x - 1) < 1e-12 && out.y === 0 && Math.abs(out.z + 2) < 1e-12);
  assert.equal(floorHit({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, out), false);
  assert.equal(floorHit({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0.5, z: -0.866 }, out), false);
  assert.equal(floorHit({ x: 0, y: -0.1, z: 0 }, d, out), false);
});

test('aimTarget: level or upward rays aim at max range in the hand direction', async () => {
  const { aimTarget } = await import('../src/aim/aimMath.js');
  const ice = { minRange: 2.5, range: 15 };
  const out = { x: 0, y: 0, z: 0 };
  const aim = { dirX: 0, dirZ: 1, yaw: 0, distance: 0, valid: false };
  const up = { x: 0.6, y: 0.2, z: -0.775 }; // raised above the horizon, forward-right
  assert.equal(aimTarget({ x: 0, y: 1.5, z: 0 }, up, out), true);
  resolveAim({ x: 0, z: 0 }, out, ice, aim);
  assert.equal(aim.valid, true);
  assert.equal(aim.distance, 15);
  assert.ok(Math.abs(aim.dirX - 0.6 / Math.hypot(0.6, 0.775)) < 1e-9);
  // Straight up has no compass direction: no target.
  assert.equal(aimTarget({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1, z: 0 }, out), false);
  // Downward rays still land on the floor exactly.
  assert.equal(aimTarget({ x: 0, y: 1.5, z: 0 }, { x: 0, y: -0.6, z: -0.8 }, out), true);
  assert.ok(Math.abs(out.z + 2) < 1e-12);
});
