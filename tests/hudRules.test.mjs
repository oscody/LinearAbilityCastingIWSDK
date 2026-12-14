import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fader, cooldownFill, healthStep, slideToward } from '../src/ui/hudRules.js';

test('health colour steps match Subspace Hunter (51 % and 21 %)', () => {
  assert.equal(healthStep(1), 'normal');
  assert.equal(healthStep(0.51), 'normal');
  assert.equal(healthStep(0.5), 'orange');
  assert.equal(healthStep(0.21), 'orange');
  assert.equal(healthStep(0.2), 'red');
  assert.equal(healthStep(0), 'red');
});

test('the bar slides 25 % a second and stops on the target', () => {
  assert.equal(slideToward(1, 0.5, 1), 0.75);
  assert.equal(slideToward(0.6, 0.5, 1), 0.5);
  assert.equal(slideToward(0.2, 0.3, 0.2), 0.25);
});

test('a bar fades in on a change, stays 7 s, then fades out over 1 s', () => {
  const f = new Fader();
  const dt = 0.05;
  let o = 0;
  for (let t = 0; t < 0.3 + 1e-9; t += dt) o = f.update(1, dt);
  assert.ok(o > 0.99, `in after 0.3 s, got ${o}`);
  for (let t = 0; t < 6.5; t += dt) o = f.update(1, dt);
  assert.equal(o, 1, 'still shown before 7 s');
  for (let t = 0; t < 1.6; t += dt) o = f.update(1, dt);
  assert.equal(o, 0, 'gone after 7 s + 1 s');
  o = f.update(0.9, dt);
  assert.ok(o > 0, 'a new value brings it back');
});

test('cooldown arc is full when ready and empty just after a cast', () => {
  assert.equal(cooldownFill(0, 3), 1);
  assert.equal(cooldownFill(3, 3), 0);
  assert.equal(cooldownFill(1.5, 3), 0.5);
  assert.equal(cooldownFill(1, 0), 1);
});
