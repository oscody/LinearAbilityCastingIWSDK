import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settings } from '../src/config/settings.js';
import { LEVELS, isBuilt, levelOverrides, levelValue, maxLevel, minLevel } from '../src/config/levels.js';

const LEVEL_ONLY = new Set(['form', 'shard', 'spray']);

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
  assert.equal(maxLevel('thunder'), 0);
  assert.equal(minLevel('thunder'), 0);
  assert.equal(levelValue('thunder', 0, 'cooldown'), settings.thunder.cooldown);
});

test('the shard ladder adds one thing per level', () => {
  const s = l => levelValue('ice', l, 'shard');
  assert.deepEqual([0, 1, 2, 3].map(l => s(l).count), [1, 1, 2, 2]);
  assert.deepEqual([0, 1, 2, 3].map(l => s(l).shatter), [false, true, true, true]);
  assert.deepEqual([0, 1, 2, 3].map(l => s(l).frostTrail), [false, false, false, true]);
});
