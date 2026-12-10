// Phase 12 E2: ice as a wall (devlog/Phase_12_Enemies/Plan.md).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const { Walls, segSegDistance, wayRound, pushOut, closestT } = await import('../src/imps/iceWalls.js');
const { ImpPool } = await import('../src/imps/ImpPool.js');
const { stepImps } = await import('../src/imps/impWalk.js');
const { IMPS } = await import('../src/imps/impSettings.js');
const { acrossLine, twisted } = await import('../src/aim/aimMath.js');
const { ICE_WALL } = await import('../src/config/iceWall.js');

test('segment distance: crossing is 0, parallel is the gap', () => {
  assert.equal(segSegDistance(0, -1, 0, 1, -1, 0, 1, 0), 0);
  assert.ok(Math.abs(segSegDistance(0, 0, 2, 0, 0, 1, 2, 1) - 1) < 1e-9);
  assert.ok(Math.abs(segSegDistance(0, 0, 1, 0, 3, 0, 4, 0) - 2) < 1e-9);
  assert.equal(closestT(0, 0, 10, 0, 5, 3), 0.5);
});

test('slots: claim, free, count', () => {
  const w = new Walls(2);
  const a = w.claim(), b = w.claim();
  assert.deepEqual([a, b, w.claim(), w.count], [0, 1, -1, 2]);
  w.free(a); w.free(a);
  assert.equal(w.count, 1);
  assert.equal(w.claim(), 0);
});

test('way round: a fence between imp and player sends it past the nearer end, on its own side', () => {
  const w = new Walls();
  const i = w.claim();
  w.set(i, -3, 0, 2, 0, 0.5); // fence along x at z = 0, from -3 to 2
  const out = new Float32Array(2);
  // Imp at z = 5, player at z = -5, both at x = 0: the +x end (2) is nearer.
  assert.equal(wayRound(w, 0, 5, 0, -5, 0.35, out), true);
  assert.ok(out[0] > 2, `past the +x end: ${out[0]}`);
  assert.ok(out[1] > 0, 'on the imp\'s side');
  // Nothing in the way: no detour.
  assert.equal(wayRound(w, 5, 5, 5, -5, 0.35, out), false);
});

test('push out: an imp inside the strip lands on its edge, on the side it was on', () => {
  const w = new Walls();
  w.set(w.claim(), -3, 0, 3, 0, 0.5);
  const out = new Float32Array(2);
  assert.equal(pushOut(w, 1, 0.2, 0.35, out), true);
  assert.ok(Math.abs(out[1] - 0.85) < 1e-6 && Math.abs(out[0] - 1) < 1e-6, `${out[0]}, ${out[1]}`);
  assert.equal(pushOut(w, 1, -0.2, 0.35, out), true);
  assert.ok(out[1] < -0.84);
  assert.equal(pushOut(w, 1, 2, 0.35, out), false);
});

test('a crowd behind a 7 m fence: nobody crosses it, they come round, and reach the player', () => {
  const p = new ImpPool(12);
  for (let k = 0; k < 10; k++) p.spawn(-3 + k * 0.7, 8 + (k % 3) * 0.6, Math.PI, 100);
  const w = new Walls();
  w.set(w.claim(), -3.5, 3, 3.5, 3, ICE_WALL.acrossHalfWidth * ICE_WALL.solidShare); // fence across at z = 3
  const obs = new Float32Array(0);
  const r = ICE_WALL.acrossHalfWidth * ICE_WALL.solidShare + IMPS.radius - 1e-3;
  let crossedInside = 0;
  for (let f = 0; f < 90 * 12; f++) {
    stepImps(p, 1 / 90, 0, 0, obs, IMPS, w);
    for (let i = 0; i < p.max; i++) {
      if (!p.alive[i]) continue;
      const t = closestT(-3.5, 3, 3.5, 3, p.x[i], p.z[i]);
      if (Math.hypot(p.x[i] - (-3.5 + 7 * t), p.z[i] - 3) < r) crossedInside++;
    }
  }
  assert.equal(crossedInside, 0, 'never inside the wall');
  let near = 0;
  for (let i = 0; i < p.max; i++) if (p.alive[i] && Math.hypot(p.x[i], p.z[i]) < 2.5) near++;
  assert.ok(near >= 8, `${near} of 10 reached the player round the ends`);
});

test('without the wall the same crowd walks straight in (control)', () => {
  const p = new ImpPool(12);
  for (let k = 0; k < 10; k++) p.spawn(-3 + k * 0.7, 8 + (k % 3) * 0.6, Math.PI, 100);
  for (let f = 0; f < 90 * 4; f++) stepImps(p, 1 / 90, 0, 0, new Float32Array(0), IMPS, null);
  let near = 0;
  for (let i = 0; i < p.max; i++) if (p.alive[i] && Math.hypot(p.x[i], p.z[i]) < 2.5) near++;
  assert.ok(near >= 8);
});

test('the fence is centred where you aim and lies across it', () => {
  const out = { x: 0, z: 0, dirX: 0, dirZ: 0, yaw: 0 };
  acrossLine({ x: 0, z: 0 }, { dirX: 0, dirZ: -1, distance: 8 }, 7, out);
  // Aimed down -z: the fence runs along x through (0, -8).
  assert.ok(Math.abs(out.dirZ) < 1e-9 && Math.abs(Math.abs(out.dirX) - 1) < 1e-9);
  assert.ok(Math.abs(out.x + out.dirX * 3.5) < 1e-9 && Math.abs(out.z + out.dirZ * 3.5 + 8) < 1e-9, 'its middle is the aim point');
});

test('wrist twist: on past 0.6, off below 0.45, no flicker in between', () => {
  const on = ICE_WALL.twistOn, off = ICE_WALL.twistOff;
  assert.equal(twisted(0.1, false, on, off), false);
  assert.equal(twisted(0.55, false, on, off), false);
  assert.equal(twisted(0.7, false, on, off), true);
  assert.equal(twisted(-0.7, false, on, off), true, 'either way round');
  assert.equal(twisted(0.5, true, on, off), true, 'stays on in the gap');
  assert.equal(twisted(0.4, true, on, off), false);
});
