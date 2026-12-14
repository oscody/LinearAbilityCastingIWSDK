// Phase 14 puzzle 2 test: an ice line across the frost mark raises a step you can stand on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ICE_STEP, IceStep, STEP_STATE } from '../src/puzzles/iceStep.js';
import { Walls } from '../src/imps/iceWalls.js';

const MARK = { ...ICE_STEP, x: 0, z: -5 };

test('starts buried', () => {
  const s = new IceStep(MARK);
  assert.equal(s.state, STEP_STATE.down);
  assert.equal(s.lift, 0);
});

test('rises, stands for its stay, then sinks back down', () => {
  const s = new IceStep(MARK);
  assert.equal(s.raise(), true);
  s.step(MARK.riseTime / 2);
  assert.ok(s.lift > 0.4 && s.lift < 0.6);
  s.step(MARK.riseTime);
  assert.equal(s.state, STEP_STATE.up);
  assert.equal(s.lift, 1);
  s.step(MARK.stay - 1);
  assert.equal(s.state, STEP_STATE.up);
  assert.ok(Math.abs(s.left - 1) < 1e-6);
  s.step(1.01);
  assert.equal(s.state, STEP_STATE.sinking);
  s.step(MARK.sinkTime + 0.01);
  assert.equal(s.state, STEP_STATE.down);
  assert.equal(s.raises, 1);
});

test('ice again while it stands starts its stay over; while sinking it turns round', () => {
  const s = new IceStep(MARK);
  s.raise(); s.step(MARK.riseTime + 0.01); s.step(10);
  assert.equal(s.raise(), false);
  assert.equal(s.left, MARK.stay);
  s.step(MARK.stay + 0.01); s.step(MARK.sinkTime / 2);
  const lift = s.lift;
  assert.equal(s.raise(), true);
  assert.ok(Math.abs(s.lift - lift) < 1e-6, 'rises from where it was, no jump');
});

test('an ice line crossing the mark counts; one passing by does not', () => {
  const s = new IceStep(MARK);
  const w = new Walls();
  const i = w.claim();
  w.set(i, -3, -5, 3, -5, 0.3); // straight across the mark
  assert.equal(s.crossedBy(w.seg, w.on), true);
  w.set(i, -3, -8, 3, -8, 0.3); // 3 m away
  assert.equal(s.crossedBy(w.seg, w.on), false);
  w.set(i, 0, 0, 0, -4.5, 0.3); // a line from you that stops just short, within reach
  assert.equal(s.crossedBy(w.seg, w.on), true);
  w.set(i, 0, 0, 0, 0, 0); // claimed, nothing risen yet
  assert.equal(s.crossedBy(w.seg, w.on), false);
});
