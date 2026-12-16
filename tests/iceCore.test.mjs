// Phase 14 puzzle 2, "climb the broken pillar": the ice core's rules, the
// spot by the broken pillar, and the ground on top of it.
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Raycaster, Vector3 } from '@iwsdk/core';

const { IceCore, CORE_STATE, ICE_CORE } = await import('../src/puzzles/iceCore.js');
const { FirePuzzle, ALTAR_STATE } = await import('../src/puzzles/firePuzzle.js');
const { ICE_STEP } = await import('../src/puzzles/iceStep.js');
const { STAIRS } = await import('../src/puzzles/stairsSpot.ts');
const { arenaLayout, COVER, PILLAR } = await import('../src/arena/layout.ts');
const { buildArenaCollider } = await import('../src/scene-assets/arena-collider.scene-asset.ts');

/** IWSDK's default jump height (m), as measured in Phase 16. */
const JUMP = 1.5;
// The rounded foot can ride up a ledge higher than the ideal jump apex.
const CAPSULE_RADIUS = 0.5;

test('take, carry, place at a sealed altar', () => {
  const c = new IceCore();
  assert.equal(c.state, CORE_STATE.pillar);
  assert.equal(c.tryPlace(0, 0, 0, 0, true), false, 'nothing to place before taking it');
  assert.equal(c.take('left'), true);
  assert.equal(c.hand, 'left');
  assert.equal(c.take('right'), false, 'only one core');
  assert.equal(c.tryPlace(ICE_CORE.placeReach + 0.5, 0, 0, 0, true), false, 'too far from the altar');
  assert.equal(c.tryPlace(0.3, 0.2, 0, 0, false), false, 'an open altar does not take it');
  assert.equal(c.state, CORE_STATE.carried);
  assert.equal(c.tryPlace(0.3, 0.2, 0, 0, true), true);
  assert.equal(c.state, CORE_STATE.placed);
  assert.equal(c.takes, 1);
  assert.equal(c.places, 1);
});

test('placing it opens the altar; a new wave after the claim puts a new core on the pillar', () => {
  const c = new IceCore(), fire = new FirePuzzle([{ x: 1, z: 0 }]);
  c.take();
  assert.ok(c.tryPlace(0, 0, 0, 0, fire.state === ALTAR_STATE.sealed));
  assert.equal(fire.openWithCore(), true);
  assert.equal(fire.state, ALTAR_STATE.open);
  assert.equal(fire.openWithCore(), false, 'already open');
  c.altarSealed(); // not sealed yet: nothing happens
  fire.waveCleared();
  assert.ok(fire.claim());
  fire.waveStarted();
  assert.equal(fire.state, ALTAR_STATE.sealed);
  c.altarSealed();
  assert.equal(c.state, CORE_STATE.pillar);
});

test('dying (a restart) sends a carried core back to the pillar', () => {
  const c = new IceCore();
  c.take();
  c.reset();
  assert.equal(c.state, CORE_STATE.pillar);
});

for (const [n, SPOT] of STAIRS.spots.entries()) {
  test(`climb pillar ${n}: the top is out of reach from the floor, but in reach up the ice steps`, () => {
    const top = SPOT.pillar.top;
    assert.ok(top > JUMP + 0.3, `top ${top.toFixed(2)} m must be too high to jump to from the floor`);
    // The heights you stand on, floor first, then each step, then the top.
    const heights = [0, ICE_STEP.height, ...(SPOT.high ? [ICE_STEP.highHeight] : []), top];
    for (let i = 1; i < heights.length; i++) {
      const up = heights[i] - heights[i - 1];
      assert.ok(up < JUMP - 0.25, `climb ${i} (${up.toFixed(2)} m) must be easy`);
    }
    if (SPOT.tall) {
      assert.ok(SPOT.high, 'a tall pillar has a high step');
      assert.ok(top - ICE_STEP.height > JUMP + CAPSULE_RADIUS, 'a tall top is out of reach from the low step alone');
      // The marks don't overlap, and the low one is further out.
      const d = Math.hypot(SPOT.step.x - SPOT.high.x, SPOT.step.z - SPOT.high.z);
      assert.ok(d > 2 * ICE_STEP.markRadius, `marks ${d.toFixed(2)} m apart`);
      assert.ok(Math.hypot(SPOT.step.x - SPOT.pillar.x, SPOT.step.z - SPOT.pillar.z) > Math.hypot(SPOT.high.x - SPOT.pillar.x, SPOT.high.z - SPOT.pillar.z));
    } else {
      assert.equal(SPOT.high, null);
    }
    assert.ok(SPOT.gap > 0.1 && SPOT.gap < 1.2, `gap across ${SPOT.gap.toFixed(2)} m`);
    // The steps stand toward the centre, clear of the pillar.
    const d = Math.hypot(SPOT.step.x, SPOT.step.z), dp = Math.hypot(SPOT.pillar.x, SPOT.pillar.z);
    assert.ok(d < dp, 'the step is on the centre side');
  });

  test(`climb pillar ${n}: the walking collider has ground on the top, and the core floats over it`, () => {
    const collider = buildArenaCollider();
    collider.updateMatrixWorld(true);
    const ray = new Raycaster(new Vector3(SPOT.pillar.x, 10, SPOT.pillar.z), new Vector3(0, -1, 0));
    const hit = ray.intersectObject(collider)[0];
    assert.ok(hit, 'something under the core');
    assert.ok(Math.abs(hit.point.y - SPOT.pillar.top) < 0.02, `ground at ${hit.point.y.toFixed(2)}, expected ${SPOT.pillar.top.toFixed(2)}`);
    // A player can land on the corners, then jump again. None may be a shortcut.
    const p = arenaLayout().cover.find((p) => p.x === SPOT.pillar.x && p.z === SPOT.pillar.z);
    const corner = PILLAR.radius * PILLAR.plinthScale * COVER.scale * Math.SQRT1_2 - 0.12;
    for (let k = 0; k < 4; k++) {
      const angle = Math.PI / 4 + k * Math.PI / 2 - p.yaw;
      ray.ray.origin.set(p.x + Math.cos(angle) * corner, 10, p.z + Math.sin(angle) * corner);
      const y = ray.intersectObject(collider)[0].point.y;
      assert.ok(Math.abs(y - PILLAR.plinthHeight) < 0.01, `corner ${k} must match the visible plinth`);
      const stoneReach = y + JUMP + CAPSULE_RADIUS;
      assert.ok(stoneReach < SPOT.pillar.top - ICE_CORE.topSlack, 'jumping from stone cannot take the core');
      if (SPOT.high) assert.ok(stoneReach < ICE_STEP.highHeight, 'the high step needs the low one');
    }
    // Off the shaft the ground is low: no standing on air.
    const r = SPOT.pillar.shaftRadius + 0.25;
    const side = new Raycaster(new Vector3(SPOT.pillar.x + r, 10, SPOT.pillar.z), new Vector3(0, -1, 0)).intersectObject(collider)[0];
    assert.ok(side && side.point.y < 1, `beside the shaft the ground is low (${side?.point.y.toFixed(2)})`);
    // Nothing solid over the steps' marks (they rise there).
    for (const at of [SPOT.step, SPOT.high]) {
      if (!at) continue;
      const mark = new Raycaster(new Vector3(at.x, 10, at.z), new Vector3(0, -1, 0)).intersectObject(collider)[0];
      assert.ok(mark && mark.point.y < 0.05, `the mark is on the floor (${mark?.point.y.toFixed(2)})`);
      // ...and round its foot, where the column stands (nothing else in the way).
      const foot = ICE_STEP.topRadius * 1.15 + 0.05;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const hit = new Raycaster(new Vector3(at.x + Math.cos(a) * foot, 10, at.z + Math.sin(a) * foot), new Vector3(0, -1, 0)).intersectObject(collider)[0];
        assert.ok(hit && hit.point.y < 0.05, `clear round the step (${hit?.point.y.toFixed(2)} at ${k})`);
      }
    }
  });
}

test('puzzle 2 moves to a different climb pillar each time', () => {
  assert.equal(STAIRS.spots.length, 4);
  assert.equal(STAIRS.spots.filter((s) => s.tall).length, 2, 'two of the four are tall (two steps)');
  const seen = new Set([STAIRS.index]);
  for (const r of [0, 0.3, 0.6, 0.99, 0.5]) {
    const was = STAIRS.index;
    STAIRS.move(r);
    assert.notEqual(STAIRS.index, was, 'never the same pillar twice in a row');
    assert.equal(STAIRS.pillar, STAIRS.spots[STAIRS.index].pillar);
    seen.add(STAIRS.index);
  }
  assert.ok(seen.size >= 3, `visits several pillars (${seen.size})`);
});

test('the core remembers where it was set in (the altar crystal grows from there)', () => {
  const c = new IceCore();
  c.take('right');
  assert.equal(c.tryPlace(0.4, 0.3, 0, 0, true, 1.2), true);
  assert.deepEqual(c.at, { x: 0.4, y: 1.2, z: 0.3 });
});

test('imps hurry toward you while you carry the core', async () => {
  const { ImpPool } = await import('../src/imps/ImpPool.js');
  const { stepImps } = await import('../src/imps/impWalk.js');
  const { IMPS } = await import('../src/imps/impSettings.js');
  const { CORE_HURRY } = await import('../src/puzzles/iceCore.js');
  const walk = (hurry) => {
    const p = new ImpPool(2);
    const i = p.spawn(0, 20, Math.PI, 100);
    for (let k = 0; k < 30; k++) stepImps(p, 1 / 60, 0, 0, new Float32Array(0), IMPS, null, hurry);
    return 20 - p.z[i];
  };
  const calm = walk(1), rushed = walk(CORE_HURRY);
  assert.ok(calm > 0);
  assert.ok(Math.abs(rushed / calm - CORE_HURRY) < 0.05, `${rushed} vs ${calm}`);
});

test('a carried core goes back to the pillar if the altar opens another way', () => {
  const c = new IceCore();
  c.backToPillar();
  assert.equal(c.state, CORE_STATE.pillar, 'nothing to do on the pillar');
  c.take('right');
  c.backToPillar();
  assert.equal(c.state, CORE_STATE.pillar);
  assert.equal(c.take('left'), true, 'it can be taken again');
});

test('a standing ice step can be sunk at once (the core moved away)', async () => {
  const { IceStep, STEP_STATE } = await import('../src/puzzles/iceStep.js');
  const s = new IceStep();
  s.raise();
  s.step(0.25); // half way up
  const lift = s.lift;
  s.sinkNow();
  assert.equal(s.state, STEP_STATE.sinking);
  assert.ok(Math.abs(s.lift - lift) < 1e-6, 'it sinks from where it was');
  s.step(5);
  assert.equal(s.state, STEP_STATE.down);
});
