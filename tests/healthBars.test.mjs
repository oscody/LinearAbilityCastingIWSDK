// Phase 12 E1b: health bars (devlog/Phase_12_Enemies/Plan.md).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const { ImpPool } = await import('../src/imps/ImpPool.js');
const { hurtImp, FLASH_TIME } = await import('../src/imps/impHits.js');
const { BARS, barShown, barFill, stepBars } = await import('../src/imps/barRules.js');

test('no bar at full health; a bar from the first hit; none in the death pop', () => {
  const p = new ImpPool(2);
  const i = p.spawn(0, 0, 0, 200);
  assert.equal(barShown(p, i), false);
  hurtImp(p, i, { damage: 50 }, 0, 0);
  assert.equal(barShown(p, i), true);
  assert.equal(barFill(p, i), 0.75);
  hurtImp(p, i, { damage: 500 }, 0, 0);
  assert.equal(barShown(p, i), false, 'dying: the pop, no bar');
});

test('the chunk: holds through the hit flash, then shrinks to the fill, never below it', () => {
  const p = new ImpPool(1);
  const i = p.spawn(0, 0, 0, 100);
  hurtImp(p, i, { damage: 40 }, 0, 0);
  assert.equal(p.trail[i], 1);
  const dt = 1 / 90;
  // During the flash: held. (The flash counts down in stepImps; here by hand.)
  for (let t = 0; t < FLASH_TIME - dt; t += dt) { p.flash[i] -= dt; stepBars(p, dt); }
  assert.equal(p.trail[i], 1, 'held while the flash is on');
  p.flash[i] = 0;
  let frames = 0;
  while (p.trail[i] > 0.6 + 1e-6 && frames < 500) { stepBars(p, dt); frames++; }
  assert.ok(Math.abs(p.trail[i] - 0.6) < 1e-6, 'lands on the fill');
  const secs = frames * dt;
  assert.ok(secs > 0.2 && secs < 0.35, `a 40% chunk is gone in ${secs.toFixed(2)} s (~0.25)`);
  for (let k = 0; k < 50; k++) stepBars(p, dt);
  assert.ok(Math.abs(p.trail[i] - 0.6) < 1e-6, 'never below');
});

test('a new hit while the chunk is shrinking holds it again (the chunk covers both hits)', () => {
  const p = new ImpPool(1);
  const i = p.spawn(0, 0, 0, 100);
  hurtImp(p, i, { damage: 30 }, 0, 0);
  p.flash[i] = 0;
  for (let k = 0; k < 5; k++) stepBars(p, 1 / 90); // shrinking from 1 toward 0.7
  const mid = p.trail[i];
  assert.ok(mid < 1 && mid > 0.7);
  hurtImp(p, i, { damage: 30 }, 0, 0); // flash on again; fill 0.4
  stepBars(p, 1 / 90);
  assert.equal(p.trail[i], mid, 'held');
  assert.equal(barFill(p, i), 0.4);
});

test('a respawned slot starts with a full chunk and no bar', () => {
  const p = new ImpPool(1);
  const i = p.spawn(0, 0, 0, 100);
  hurtImp(p, i, { damage: 90 }, 0, 0);
  p.kill(i);
  const j = p.spawn(0, 0, 0, 120);
  assert.equal(j, i);
  assert.equal(p.trail[j], 1);
  assert.equal(barShown(p, j), false);
  assert.equal(p.maxHp[j], 120);
});

test('each kind has its own colour; the boss bar is the biggest', () => {
  const k = BARS.kinds;
  const colours = new Set([k.imp.color, k.stalker.color, k.bruiser.color, k.boss.color]);
  assert.equal(colours.size, 4);
  assert.ok(k.boss.scale > k.bruiser.scale && k.bruiser.scale > k.imp.scale);
});
