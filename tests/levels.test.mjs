import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settings } from '../src/config/settings.js';
import { LEVELS, levelOverrides, levelValue, maxLevel, minLevel } from '../src/config/levels.js';

const built = () => Array.from({ length: maxLevel('ice') + 1 }, (_, l) => l).filter(l => l >= minLevel('ice'));

test('ice follows the v2 ladder: 0-10, Glacier 5-10 built, the top is exactly settings.ice', () => {
  assert.equal(maxLevel('ice'), 10);
  assert.equal(minLevel('ice'), 5);
  assert.equal(levelOverrides('ice', 10), null);
  assert.equal(levelValue('ice', 10, 'range'), settings.ice.range);
});

test('range grows and cooldown never shrinks with level', () => {
  const levels = built();
  for (let i = 1; i < levels.length; i++) {
    const [a, b] = [levels[i - 1], levels[i]];
    assert.ok(levelValue('ice', a, 'range') < levelValue('ice', b, 'range'), `range ${a}->${b}`);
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
    for (const key of Object.keys(row)) assert.ok(key in settings.ice, `level ${i}: unknown key ${key}`);
    assert.ok(levelValue('ice', i, 'range') > levelValue('ice', i, 'minRange'));
  }
});

test('spells without levels read their settings block', () => {
  assert.equal(maxLevel('thunder'), 0);
  assert.equal(minLevel('thunder'), 0);
  assert.equal(levelValue('thunder', 0, 'cooldown'), settings.thunder.cooldown);
});
