import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settings } from '../src/config/settings.js';
import { LEVELS, isBuilt, levelOverrides, levelValue, maxLevel, minLevel } from '../src/config/levels.js';

const LEVEL_ONLY = new Set(['form', 'shard', 'spray']);
const THUNDER_LEVEL_ONLY = new Set(['form', 'fork', 'chain']);

const built = () => Array.from({ length: maxLevel('ice') + 1 }, (_, l) => l).filter(l => isBuilt('ice', l));

test('ice follows the v2 ladder: 0-10, Shard 0-3 and Glacier 5-10 built, the top is exactly settings.ice', () => {
  assert.equal(maxLevel('ice'), 10);
  assert.equal(minLevel('ice'), 0);
  assert.deepEqual(built(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(levelValue('ice', 4, 'form'), 'frost');
  for (const l of [0, 1, 2, 3]) assert.equal(levelValue('ice', l, 'form'), 'shard');
  assert.equal(levelValue('ice', 5, 'form'), undefined);
  assert.equal(levelOverrides('ice', 10), null);
  assert.equal(levelValue('ice', 10, 'range'), settings.ice.range);
});

test('range grows within a form and cooldown never shrinks with level', () => {
  const levels = built();
  for (let i = 1; i < levels.length; i++) {
    const [a, b] = [levels[i - 1], levels[i]];
    // The Frost spray is short-range on purpose (owner's sketch), so range only grows within a form.
    if (levelValue('ice', a, 'form') === levelValue('ice', b, 'form')) {
      assert.ok(levelValue('ice', a, 'range') < levelValue('ice', b, 'range'), `range ${a}->${b}`);
    }
    assert.ok(levelValue('ice', a, 'cooldown') <= levelValue('ice', b, 'cooldown'), `cooldown ${a}->${b}`);
  }
});

test('level 5 is one pillar; the shockwave first appears at level 8', () => {
  assert.equal(levelValue('ice', 5, 'spikeCount'), 1);
  for (const l of [5, 6, 7]) assert.ok(levelValue('ice', l, 'shockRadius') < 0.1, `level ${l}`);
  assert.ok(levelValue('ice', 8, 'shockRadius') > 1);
});

test('every override names a real ice setting, and no level is shorter than the minimum range', () => {
  for (const [i, row] of LEVELS.ice.entries()) {
    if (!row) continue;
    for (const key of Object.keys(row)) assert.ok(LEVEL_ONLY.has(key) || key in settings.ice, `level ${i}: unknown key ${key}`);
    assert.ok(levelValue('ice', i, 'range') > levelValue('ice', i, 'minRange'));
  }
});

test('spells without levels read their settings block', () => {
  assert.equal(maxLevel('meteor'), 0);
  assert.equal(minLevel('meteor'), 0);
  assert.equal(levelValue('meteor', 0, 'cooldown'), settings.meteor.cooldown);
});

test('the shard ladder adds one thing per level', () => {
  const s = l => levelValue('ice', l, 'shard');
  assert.deepEqual([0, 1, 2, 3].map(l => s(l).count), [1, 1, 2, 2]);
  assert.deepEqual([0, 1, 2, 3].map(l => s(l).shatter), [false, true, true, true]);
  assert.deepEqual([0, 1, 2, 3].map(l => s(l).frostTrail), [false, false, false, true]);
});

test('thunder ladder: 0-10, the top is exactly settings.thunder, every key is real', () => {
  assert.equal(maxLevel('thunder'), 10);
  assert.equal(minLevel('thunder'), 0);
  assert.equal(levelOverrides('thunder', 10), null);
  for (const [i, row] of LEVELS.thunder.entries()) {
    for (const key of Object.keys(row)) assert.ok(THUNDER_LEVEL_ONLY.has(key) || key in settings.thunder, `level ${i}: unknown key ${key}`);
    assert.ok(levelValue('thunder', i, 'range') > levelValue('thunder', i, 'minRange'), `level ${i}`);
  }
});

test('thunder follows the v2 ladder: Spark 0-3, Arc 4, Storm 5-10', () => {
  const form = l => levelValue('thunder', l, 'form');
  assert.deepEqual([0, 1, 2, 3].map(form), ['spark', 'spark', 'spark', 'spark']);
  assert.equal(form(4), 'arc');
  for (let l = 5; l <= 10; l++) assert.equal(form(l), undefined, `storm at ${l}`);
  assert.equal(levelValue('thunder', 2, 'fork'), 1);
  assert.equal(levelValue('thunder', 3, 'chain'), 2);
  // Sky strikes start at 7, roll at 9-10.
  assert.deepEqual([5, 6, 7, 8, 9, 10].map(l => levelValue('thunder', l, 'skyStrikes')), [0, 0, 1, 1, 4, 5]);
  for (let l = 0; l <= 6; l++) assert.equal(levelValue('thunder', l, 'skyStrikes'), 0, `sky at ${l}`);
});

test('thunder grows with level: range up within a form, filaments and cooldown never down', () => {
  for (let l = 1; l <= 10; l++) {
    const v = k => [levelValue('thunder', l - 1, k), levelValue('thunder', l, k)];
    const [f0, f1] = v('form');
    const [r0, r1] = v('range'); if (f0 === f1) assert.ok(r0 <= r1, `range ${l - 1}->${l}`);
    const [s0, s1] = v('strands'); assert.ok(s0 <= s1, `strands ${l - 1}->${l}`);
    const [c0, c1] = v('cooldown'); assert.ok(c0 <= c1, `cooldown ${l - 1}->${l}`);
  }
  assert.equal(levelValue('thunder', 0, 'strands'), 1);
  for (const l of [0, 1, 2, 3, 4, 5, 6, 7]) assert.ok(levelValue('thunder', l, 'shockRadius') < 0.1, `ring at ${l}`);
  assert.ok(levelValue('thunder', 8, 'shockRadius') > 1);
});
