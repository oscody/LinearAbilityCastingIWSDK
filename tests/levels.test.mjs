import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settings } from '../src/config/settings.js';
import { LEVELS, levelOverrides, levelValue, maxLevel } from '../src/config/levels.js';

test('ice has 3 levels; the top one is exactly settings.ice', () => {
  assert.equal(maxLevel('ice'), 2);
  assert.equal(levelOverrides('ice', 2), null);
  assert.equal(levelValue('ice', 2, 'range'), settings.ice.range);
});

test('level 0 is short range and short cooldown; both grow with level', () => {
  const r = [0, 1, 2].map(l => levelValue('ice', l, 'range'));
  const c = [0, 1, 2].map(l => levelValue('ice', l, 'cooldown'));
  assert.ok(r[0] < r[1] && r[1] < r[2], `range ${r}`);
  assert.ok(c[0] < c[1] && c[1] <= c[2], `cooldown ${c}`);
});

test('every override names a real ice setting, and no level is shorter than the minimum range', () => {
  for (const [i, row] of LEVELS.ice.entries()) {
    for (const key of Object.keys(row)) assert.ok(key in settings.ice, `level ${i}: unknown key ${key}`);
    assert.ok(levelValue('ice', i, 'range') > levelValue('ice', i, 'minRange'));
  }
});

test('spells without levels read their settings block', () => {
  assert.equal(maxLevel('thunder'), 0);
  assert.equal(levelValue('thunder', 0, 'cooldown'), settings.thunder.cooldown);
});
