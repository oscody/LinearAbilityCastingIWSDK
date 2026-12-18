// The dash: stamina for two, a refill after a pause.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Dash, DASH } from '../src/player/dashRules.js';

const DT = 1 / 72;
const run = (d, secs) => { let ended = 0; for (let t = 0; t < secs; t += DT) if (d.step(DT)) ended++; return ended; };

test('a dash goes the way asked, at length 1, for DASH.time, and ends once', () => {
  const d = new Dash();
  assert.ok(d.start(3, -4));
  assert.ok(Math.abs(d.dx - 0.6) < 1e-9 && Math.abs(d.dz + 0.8) < 1e-9);
  assert.ok(d.active);
  assert.equal(run(d, DASH.time + 0.05), 1);
  assert.ok(!d.active);
});

test('stamina holds two dashes; a third is refused and counted', () => {
  const d = new Dash();
  assert.ok(d.start(1, 0)); run(d, DASH.time + 0.02);
  assert.ok(d.ready);
  assert.ok(d.start(1, 0)); run(d, DASH.time + 0.02);
  assert.ok(!d.ready);
  assert.equal(d.start(1, 0), false);
  assert.equal(d.refusals, 1);
  assert.equal(d.dashes, 2);
  assert.ok(d.stamina < 0.05);
});

test('no second dash while one is going, and that is not a refusal', () => {
  const d = new Dash();
  d.start(1, 0);
  assert.equal(d.start(0, 1), false);
  assert.equal(d.refusals, 0);
  assert.equal(d.dx, 1);
});

test('stamina waits, then refills: one dash back in cost / refill seconds, never over 1', () => {
  const d = new Dash();
  d.start(1, 0); run(d, DASH.time + 0.02); d.start(1, 0); run(d, DASH.time + 0.001);
  const empty = d.stamina;
  run(d, DASH.refillDelay * 0.8);
  assert.equal(d.stamina, empty, 'still waiting');
  run(d, DASH.refillDelay * 0.2 + DASH.cost / DASH.refill + 0.1);
  assert.ok(d.ready);
  run(d, 20);
  assert.equal(d.stamina, 1);
});

test('a zero direction does nothing; reset fills up and stops a dash', () => {
  const d = new Dash();
  assert.equal(d.start(0, 0), false);
  assert.equal(d.stamina, 1);
  d.start(0, 1); d.reset();
  assert.ok(!d.active);
  assert.equal(d.stamina, 1);
});
