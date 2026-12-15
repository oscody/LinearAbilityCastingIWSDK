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

test('rises, stands only while ice keeps it up, then sinks soon after the ice goes', () => {
  const s = new IceStep(MARK);
  assert.equal(s.raise(), true);
  s.step(MARK.riseTime / 2);
  assert.ok(s.lift > 0.4 && s.lift < 0.6);
  s.step(MARK.riseTime);
  assert.equal(s.state, STEP_STATE.up);
  assert.equal(s.lift, 1);
  // The ice stands 3 s: the system raises it every frame.
  for (let t = 0; t < 3; t += 1 / 60) { s.raise(); s.step(1 / 60); }
  assert.equal(s.state, STEP_STATE.up, 'up while the ice stands');
  // The ice is gone: a short grace, then it sinks.
  assert.ok(MARK.stay < 1, 'it does not outlast the ice by much');
  s.step(MARK.stay + 0.01);
  assert.equal(s.state, STEP_STATE.sinking);
  s.step(MARK.sinkTime + 0.01);
  assert.equal(s.state, STEP_STATE.down);
  assert.equal(s.raises, 1);
});

test('while sinking, ice again turns it round; the test hook holds it up with no ice', () => {
  const s = new IceStep(MARK);
  s.raise(); s.step(MARK.riseTime + 0.01);
  s.step(MARK.stay + 0.01); s.step(MARK.sinkTime / 2);
  assert.equal(s.state, STEP_STATE.sinking);
  const lift = s.lift;
  assert.equal(s.raise(), true);
  assert.ok(Math.abs(s.lift - lift) < 1e-6, 'rises from where it was, no jump');
  const h = new IceStep(MARK);
  h.raise(15); h.step(MARK.riseTime + 0.01); h.step(10);
  assert.equal(h.state, STEP_STATE.up, 'held by the hook');
  h.step(6);
  assert.equal(h.state, STEP_STATE.sinking);
  assert.equal(h.extra, 0);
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
  w.set(i, -3, -5, 3, -5, 0.3);
  w.smash(i); // a bruiser broke it: it holds nothing up
  assert.equal(s.crossedBy(w.seg, w.on, w.broken), false);
});
