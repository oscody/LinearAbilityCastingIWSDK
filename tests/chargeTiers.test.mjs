// Phase 14 hold-to-charge: every level is a step (owner 2026-12-14), the ceiling, held casts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHARGE, CHARGED, FIRST_LEVEL, charges, openTiers, stepLevels, tierAfter, tierFraction, tierLevel } from '../src/aim/chargeTiers.js';
import { LEVELS, levelValue, maxLevel } from '../src/config/levels.js';

test('every charged spell climbs its levels one at a time from level 1, held casts skipped', () => {
  for (const el of CHARGED) {
    assert.ok(LEVELS[el], el);
    const list = stepLevels(el);
    assert.equal(list[0], FIRST_LEVEL, el);
    assert.equal(list.at(-1), maxLevel(el), el);
    for (let i = 1; i < list.length; i++) assert.ok(list[i] > list[i - 1], el);
    for (const l of list) assert.ok(!['arc', 'lance'].includes(levelValue(el, l, 'form')), `${el} ${l}`);
  }
  assert.deepEqual(stepLevels('ice'), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(stepLevels('thunder'), [1, 2, 3, 5, 6, 7, 8, 9, 10]);
});

test('the ceiling: 1 unlocked = a tap only; 2 starts charging; each level adds a step', () => {
  assert.equal(openTiers('ice', 0), 0);
  assert.equal(openTiers('ice', 1), 1);
  assert.equal(openTiers('ice', 2), 2);
  assert.equal(openTiers('ice', 10), 10);
  assert.equal(tierLevel('ice', 0, 10), 1);
  assert.equal(tierLevel('ice', 9, 10), 10);
  assert.equal(tierLevel('ice', 2, 2), -1);
  assert.equal(charges('ice', 0), false);
  assert.equal(charges('ice', 1), true);
});

test('holding climbs one level per stepTime, up to the ceiling', () => {
  const s = CHARGE.stepTime;
  assert.equal(tierAfter('ice', 0, 10), 0);
  assert.equal(tierAfter('ice', s * 0.99, 10), 0);
  assert.equal(tierAfter('ice', s, 10), 1);
  assert.equal(tierAfter('ice', s * 9, 10), 9);
  assert.equal(tierAfter('ice', 60, 10), 9);
  assert.equal(tierAfter('ice', 60, 3), 2);
  assert.equal(tierFraction(0, 10), 0);
  assert.equal(tierFraction(9, 10), 1);
});

test('held casts (Arc, Lance): a ceiling on one turns charging off', () => {
  for (const el of ['thunder', 'beam']) {
    assert.ok(['arc', 'lance'].includes(levelValue(el, 4, 'form')), el);
    assert.equal(charges(el, 4), false, el);
    assert.equal(charges(el, 10), true, el);
  }
  // Thunder ceiling 6: 1, 2, 3, 5, 6 (4 skipped).
  assert.equal(openTiers('thunder', 6), 5);
  assert.equal(tierLevel('thunder', 3, 6), 5);
});

test('spells that do not charge (glacier) have no steps', () => {
  assert.equal(charges('glacier', 9), false);
  assert.equal(openTiers('glacier', 9), 0);
  assert.equal(tierAfter('glacier', 5, 9), -1);
});

test('overcharge: wait, then a window, then backfire', async () => {
  const { overState } = await import('../src/aim/chargeTiers.js');
  const c = CHARGE;
  assert.equal(overState(0), 0);
  assert.equal(overState(c.overWait - 0.01), 0);
  assert.equal(overState(c.overWait), 1);
  assert.equal(overState(c.overWait + c.overWindow - 0.01), 1);
  assert.equal(overState(c.overWait + c.overWindow), 2);
  assert.ok(c.overPower > 1);
});

test('enemies flinch and back away from a charging player', async () => {
  const { ImpPool } = await import('../src/imps/ImpPool.js');
  const { flinchImps, backAwayImps, SCARE } = await import('../src/imps/impScare.js');
  const { KIND } = await import('../src/enemies/enemyKinds.js');
  const P = new ImpPool(8);
  const near = P.spawn(1, 0, 0, 100, 0, 0);
  const far = P.spawn(10, 0, 0, 100, 0, 0);
  const boss = P.spawn(0, 1, 0, 100, 0, KIND.boss);
  const frozen = P.spawn(-1, 0, 0, 100, 0, 0);
  P.freeze[frozen] = 2;
  P.windup[near] = 0.3; P.windup[boss] = 0.3;
  const n = flinchImps(P, 0, 0);
  assert.equal(n, 2); // near + boss
  assert.ok(P.x[near] > 1 + 0.2, 'near imp pushed out');
  assert.equal(P.windup[near], 0, 'its swing is lost');
  assert.ok(Math.abs(P.windup[boss] - 0.3) < 1e-6, 'the boss keeps its swing');
  assert.ok(P.z[boss] - 1 < 0.05, 'the boss barely moves');
  assert.equal(P.x[far], 10);
  assert.equal(P.x[frozen], -1, 'frozen ones stay put');
  const x0 = P.x[near];
  backAwayImps(P, 0, 0, 0.5);
  assert.ok(P.x[near] > x0 && P.x[near] < SCARE.backRadius, 'edges away');
});
