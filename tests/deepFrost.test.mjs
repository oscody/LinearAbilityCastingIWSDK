// Phase 14: both puzzles in one wave earn Deep Frost (ice hits harder and freezes longer).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const { ImpPool } = await import('../src/imps/ImpPool.js');
const { hurtImp } = await import('../src/imps/impHits.js');
const { KIND } = await import('../src/enemies/enemyKinds.js');
const { FirePuzzle, ALTAR_STATE } = await import('../src/puzzles/firePuzzle.js');
const { DEEP_FROST, deepFrost } = await import('../src/puzzles/deepFrost.js');

const SPOTS = [{ x: 10, z: 0 }, { x: 0, z: 10 }, { x: -10, z: 0 }, { x: 0, z: -10 }];
const freezeAll = (p) => SPOTS.forEach((s) => p.landedAt(s.x, s.z));

/** Hit one fresh imp with `effect`; returns the hp lost and the freeze and slow seconds. */
function hit(effect) {
  const p = new ImpPool(2);
  const i = p.spawn(0, 0, 0, 1000, 1, KIND.imp);
  hurtImp(p, i, effect, 1, 0);
  return { lost: 1000 - p.hp[i], freeze: p.freeze[i], slow: p.slow[i] };
}

test('fires then core in one wave marks both; the core alone or the fires alone do not', () => {
  const both = new FirePuzzle(SPOTS);
  both.needsCore = true;
  freezeAll(both);
  both.openWithCore();
  assert.equal(both.both, true);
  const coreOnly = new FirePuzzle(SPOTS);
  coreOnly.needsCore = true;
  coreOnly.openWithCore();
  assert.equal(coreOnly.both, false);
  const firesOnly = new FirePuzzle(SPOTS);
  freezeAll(firesOnly);
  assert.equal(firesOnly.both, false);
  // A new wave after the claim clears it.
  both.waveCleared();
  both.claim();
  both.waveStarted();
  assert.equal(both.state, ALTAR_STATE.sealed);
  assert.equal(both.both, false);
});

test('an empty altar survives a new wave, but filling it then gives only the normal upgrade', () => {
  const p = new FirePuzzle(SPOTS);
  p.needsCore = true;
  freezeAll(p);
  p.waveCleared();
  p.waveStarted();
  assert.equal(p.state, ALTAR_STATE.empty);
  assert.ok(p.openWithCore());
  p.waveCleared();
  assert.ok(p.claim());
  assert.equal(p.both, false);
  p.waveStarted();
  freezeAll(p);
  assert.ok(p.openWithCore());
  assert.equal(p.both, true, 'the next pair still works');
});

test('finishing both puzzles together preserves Deep Frost through a delayed claim', () => {
  const p = new FirePuzzle(SPOTS);
  p.needsCore = true;
  freezeAll(p);
  p.openWithCore();
  p.waveCleared();
  p.waveStarted();
  assert.ok(p.claim());
  assert.equal(p.both, true);
  p.reset();
  assert.ok(p.openWithCore());
  assert.equal(p.both, false);
});

test('Deep Frost: ice hits do more damage and freeze and slow longer; other hits do not change', () => {
  deepFrost.reset();
  const ice = { damage: 40, slow: 1, freeze: 1, ice: true };
  const fire = { damage: 40, slow: 1 };
  const plainIce = hit(ice), plainFire = hit(fire);
  deepFrost.start();
  const deepIce = hit(ice), deepFire = hit(fire);
  assert.equal(deepIce.lost, plainIce.lost * DEEP_FROST.damage);
  assert.ok(Math.abs(deepIce.freeze - plainIce.freeze * DEEP_FROST.freeze) < 1e-5);
  assert.ok(Math.abs(deepIce.slow - plainIce.slow * DEEP_FROST.freeze) < 1e-5);
  assert.deepEqual(deepFire, plainFire);
  deepFrost.reset();
});

test('Deep Frost ends when the next wave is cleared, or on a restart', () => {
  deepFrost.start();
  assert.equal(deepFrost.active, true);
  deepFrost.waveCleared();
  assert.equal(deepFrost.active, false);
  deepFrost.start();
  deepFrost.reset();
  assert.equal(deepFrost.active, false);
});
