// Phase 10 imps (devlog/Phase_10_Imps/Plan.md).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const { ImpPool } = await import('../src/imps/ImpPool.js');
const { IMPS } = await import('../src/imps/impSettings.js');

test('the pool fills, refuses when full, and reuses freed slots', () => {
  const p = new ImpPool(3);
  assert.deepEqual([p.spawn(0, 0, 0, 100), p.spawn(1, 0, 0, 100), p.spawn(2, 0, 0, 100)], [0, 1, 2]);
  assert.equal(p.spawn(3, 0, 0, 100), -1);
  assert.equal(p.count, 3);
  assert.equal(p.kill(1), true);
  assert.equal(p.kill(1), false);
  assert.equal(p.count, 2);
  assert.equal(p.spawn(4, 0, 0, 100), 1);
  assert.equal(p.x[1], 4);
  assert.equal(p.slow[1], 0);
});

test('a spawn resets the slot', () => {
  const p = new ImpPool(1);
  const i = p.spawn(0, 0, 0, 100);
  p.slow[i] = 2; p.root[i] = 1; p.flash[i] = 1; p.age[i] = 9; p.hp[i] = 5;
  p.kill(i);
  p.spawn(0, 0, 0, 100);
  assert.deepEqual([p.slow[i], p.root[i], p.flash[i], p.age[i], p.hp[i]], [0, 0, 0, 0, 100]);
});

test('imp settings are sane', () => {
  assert.ok(IMPS.max >= 60, 'room for the 60-imp test');
  assert.ok(IMPS.height > 2 * IMPS.radius);
  assert.ok(IMPS.spawnRadius < 29.5 - 0.6, 'spawn inside the courtyard wall');
});
