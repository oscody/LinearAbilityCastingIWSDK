// Phase 11 G1: solid imps (devlog/Phase_11_Game/Plan.md).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const { ImpPool } = await import('../src/imps/ImpPool.js');
const { IMPS } = await import('../src/imps/impSettings.js');
const { blockMove } = await import('../src/imps/impBlock.js');

const DT = 1 / 72, SPEED = 5, REACH = IMPS.blockReach;
const LEAD = IMPS.blockLead;

/** Hold the stick toward (dx, dz) for `t` seconds; return the head path's end and closest approach.
 *  `every` frames share one decision, like the worker carrying on through a stalled main thread. */
function walk(p, x, z, dx, dz, t, dt = DT) {
  const m = new Float32Array(2);
  const len = Math.hypot(dx, dz);
  let closest = Infinity;
  for (let s = 0; s < t; s += dt) {
    m[0] = (dx / len) * SPEED; m[1] = (dz / len) * SPEED;
    blockMove(p, x, z, m, REACH, LEAD);
    x += m[0] * dt; z += m[1] * dt;
    for (let i = 0; i < p.max; i++) if (p.alive[i]) closest = Math.min(closest, Math.hypot(x - p.x[i], z - p.z[i]));
  }
  return { x, z, closest };
}

function ring(n, r, cx = 0, cz = 0) {
  const p = new ImpPool(16);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    p.spawn(cx + Math.cos(a) * r, cz + Math.sin(a) * r, 0, 100);
  }
  return p;
}

test('settings: blocking starts before imps would be shoved, and imps stop outside it', () => {
  assert.ok(IMPS.personalSpace < IMPS.blockReach, 'walking at an imp must not push it aside');
  assert.ok(IMPS.blockReach < IMPS.stopDistance, 'an imp standing at you does not block you already');
});

test('walking straight at an imp stops you at its edge', () => {
  const p = ring(1, 0, 0, -3); // one imp 3 m ahead
  const r = walk(p, 0, 0, 0, -1, 2);
  assert.ok(r.closest >= REACH - 1e-3, `got to ${r.closest.toFixed(3)} m`);
  assert.ok(r.z < -3 + REACH + 0.05, `stopped at ${r.z.toFixed(2)}, not short of it`);
});

test('a stalled frame (the worker keeps the last movement) still never takes you into an imp', () => {
  // Decisions only every 0.15 s: the longest stall the lead covers.
  const p = ring(8, IMPS.stopDistance);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + 0.1;
    const r = walk(p, 0, 0, Math.cos(a), Math.sin(a), 3, LEAD);
    assert.ok(r.closest >= REACH - 1e-3, `direction ${k}: ${r.closest.toFixed(3)} m`);
    assert.ok(Math.hypot(r.x, r.z) < IMPS.stopDistance, `direction ${k}: escaped`);
  }
  const one = ring(1, 0, 0, -3);
  assert.ok(walk(one, 0, 0, 0, -1, 2, 0.1).closest >= REACH - 1e-3, 'straight at one, 0.1 s steps');
});

test('far from imps the stick is untouched', () => {
  const p = ring(1, 0, 0, -3);
  const m = new Float32Array([0, -SPEED]);
  assert.equal(blockMove(p, 0, 0, m, REACH, LEAD), false);
  assert.equal(m[1], -SPEED);
});

test('walking at an angle slides round an imp and carries on', () => {
  const p = ring(1, 0, 0.3, -3);
  const r = walk(p, 0, 0, 0, -1, 2);
  assert.ok(r.z < -5, `got past (z ${r.z.toFixed(2)})`);
  assert.ok(r.closest >= REACH - 1e-3);
});

test('a ring of 8 imps boxes you in, whatever way you push', () => {
  const p = ring(8, IMPS.stopDistance);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + 0.1;
    const r = walk(p, 0, 0, Math.cos(a), Math.sin(a), 3);
    assert.ok(Math.hypot(r.x, r.z) < IMPS.stopDistance, `direction ${k}: escaped to ${Math.hypot(r.x, r.z).toFixed(2)} m`);
    assert.ok(r.closest >= REACH - 1e-3, `direction ${k}: ${r.closest.toFixed(3)} m into an imp`);
  }
});

test('a gap wider than your body lets you out; a narrow one does not', () => {
  // Two imps either side of your path, 3 m ahead.
  const wide = new ImpPool(2); wide.spawn(-0.8, -3, 0, 100); wide.spawn(0.8, -3, 0, 100);
  assert.ok(walk(wide, 0, 0, 0, -1, 2).z < -5, 'squeezed through a 1.6 m gap');
  const narrow = new ImpPool(2); narrow.spawn(-0.5, -3, 0, 100); narrow.spawn(0.5, -3, 0, 100);
  const r = walk(narrow, 0, 0, 0, -1, 2);
  assert.ok(r.z > -3, `stopped at a 1.0 m gap (z ${r.z.toFixed(2)})`);
});

test('you can always back out of an imp you stepped into in your room', () => {
  const p = ring(1, 0, 0, -0.3); // imp 0.3 m ahead, inside reach
  const m = new Float32Array([0, SPEED]); // stick backwards, away from it
  assert.equal(blockMove(p, 0, 0, m, REACH), false);
  assert.equal(m[1], SPEED);
  m[0] = 0; m[1] = -SPEED; // into it
  blockMove(p, 0, 0, m, REACH);
  assert.equal(m[1], 0);
});

test('dying imps do not block; nothing allocates the result', () => {
  const p = ring(1, 0, 0, -0.5);
  p.dying[0] = 0.2;
  const m = new Float32Array([0, -SPEED]);
  assert.equal(blockMove(p, 0, 0, m, REACH), false);
  assert.equal(m[1], -SPEED);
});
