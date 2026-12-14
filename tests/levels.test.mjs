import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settings } from '../src/config/settings.js';
import { LEVELS, borrowedSpell, isBuilt, levelOverrides, levelValue, maxLevel, minLevel } from '../src/config/levels.js';

const LEVEL_ONLY = new Set(['form', 'shard', 'cast', 'castLevel']);
const THUNDER_LEVEL_ONLY = new Set(['form', 'fork', 'chain']);

const built = () => Array.from({ length: maxLevel('ice') + 1 }, (_, l) => l).filter(l => isBuilt('ice', l));

test('ice follows the v2 ladder: 0-10, Shard 0-3, Glacier 5-8 (8 is exactly settings.ice), 9-10 the crown', () => {
  assert.equal(maxLevel('ice'), 10);
  assert.equal(minLevel('ice'), 0);
  assert.deepEqual(built(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(levelValue('ice', 4, 'form'), 'shard'); // owner 2026-12-13: a spray of shards
  assert.equal(levelValue('ice', 4, 'shard').count, 5);
  for (const l of [0, 1, 2, 3]) assert.equal(levelValue('ice', l, 'form'), 'shard');
  assert.equal(levelValue('ice', 5, 'form'), undefined);
  assert.deepEqual(levelOverrides('ice', 8), {});
  assert.equal(levelValue('ice', 8, 'range'), settings.ice.range);
  assert.deepEqual(borrowedSpell('ice', 9), { element: 'glacier', level: 9 });
  // Owner 2026-12-13: ice and glacier are one branch; ice 10 casts the full crown.
  assert.deepEqual(borrowedSpell('ice', 10), { element: 'glacier', level: maxLevel('glacier') });
  for (const l of [0, 4, 5, 6, 8]) assert.deepEqual(borrowedSpell('ice', l), { element: 'ice', level: l });
  assert.deepEqual(borrowedSpell('glacier', 10), { element: 'glacier', level: 10 });
});

test('range grows within a form and cooldown never shrinks with level', () => {
  const levels = built().filter(l => borrowedSpell('ice', l).element === 'ice');
  for (let i = 1; i < levels.length; i++) {
    const [a, b] = [levels[i - 1], levels[i]];
    // The Frost spray is short-range on purpose (owner's sketch), so range only grows within a form.
    if (levelValue('ice', a, 'form') === levelValue('ice', b, 'form')) {
      assert.ok(levelValue('ice', a, 'range') < levelValue('ice', b, 'range'), `range ${a}->${b}`);
    }
    assert.ok(levelValue('ice', a, 'cooldown') <= levelValue('ice', b, 'cooldown'), `cooldown ${a}->${b}`);
  }
});

test('level 5 is one pillar, 6 the wave; the shockwave first appears at level 7', () => {
  assert.equal(levelValue('ice', 5, 'spikeCount'), 1);
  assert.ok(levelValue('ice', 6, 'spikeCount') >= 40);
  for (const l of [5, 6]) assert.ok(levelValue('ice', l, 'shockRadius') < 0.1, `level ${l}`);
  assert.ok(levelValue('ice', 7, 'shockRadius') > 1);
});

test('every override names a real ice setting, and no level is shorter than the minimum range', () => {
  for (const [i, row] of LEVELS.ice.entries()) {
    if (!row) continue;
    for (const key of Object.keys(row)) assert.ok(LEVEL_ONLY.has(key) || key in settings.ice, `level ${i}: unknown key ${key}`);
    assert.ok(levelValue('ice', i, 'range') > levelValue('ice', i, 'minRange'));
  }
});

test('spells without levels read their settings block', () => {
  // Phase 9: every ported spell has levels now; a block with no rows still falls back.
  settings.__unlevelled = { cooldown: 0.7 };
  try {
    assert.equal(maxLevel('__unlevelled'), 0);
    assert.equal(minLevel('__unlevelled'), 0);
    assert.equal(levelOverrides('__unlevelled', 0), null);
    assert.equal(levelValue('__unlevelled', 0, 'cooldown'), 0.7);
  } finally {
    delete settings.__unlevelled;
  }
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

// Phase 9: beam ladder (devlog/Phase_6_OtherSpells/concept/beam): Ray 0-3, Lance 4, Nova 5-10.
const BEAM_LEVEL_ONLY = new Set(['form', 'burstSmoke']);
test('beam ladder: 0-10, the top is exactly settings.beam, every key is real', () => {
  assert.equal(maxLevel('beam'), 10);
  assert.equal(minLevel('beam'), 0);
  assert.equal(levelOverrides('beam', 10), null);
  for (const [i, row] of LEVELS.beam.entries()) {
    for (const key of Object.keys(row)) assert.ok(BEAM_LEVEL_ONLY.has(key) || key in settings.beam, `level ${i}: unknown key ${key}`);
    assert.ok(levelValue('beam', i, 'range') > levelValue('beam', i, 'minRange'), `level ${i}`);
  }
});

test('beam follows its ladder: Ray 0-3, a held Lance at 4, Nova 5-10, one new part per level', () => {
  const v = (l, k) => levelValue('beam', l, k);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 10].map(l => v(l, 'form') ?? null), [null, null, null, null, 'lance', null, null]);
  assert.equal(v(0, 'orbSize'), 0); // the orb arrives at 1
  assert.ok(v(1, 'orbSize') > 0);
  assert.equal(v(1, 'scorchIntensity'), 0); // the hot spot at 2
  assert.ok(v(2, 'scorchIntensity') > 0);
  assert.equal(v(2, 'coils'), 0); // coils at 3
  assert.ok(v(3, 'coils') > 0);
  for (let l = 0; l <= 5; l++) assert.equal(v(l, 'rings'), 0, `discs at ${l}`); // discs at 6
  assert.ok(v(6, 'rings') > 0);
  for (const l of [0, 1, 2, 3, 5, 6]) assert.equal(v(l, 'scorchRate'), 0, `burn line at ${l}`); // the line at 7 (and the lance's drag)
  assert.ok(v(7, 'scorchRate') > 0 && v(7, 'smokeRate') > 0);
  for (let l = 0; l <= 8; l++) assert.ok(v(l, 'shockRadius') === 0 && v(l, 'dustRadius') === 0, `rings at ${l}`); // at 9
  assert.ok(v(9, 'shockRadius') > 0 && v(9, 'dustRadius') > 0);
  // Width, range and cooldown grow (range resets at the Lance evolution).
  for (let l = 1; l <= 10; l++) {
    assert.ok(v(l, 'radius') >= v(l - 1, 'radius'), `radius ${l}`);
    assert.ok(v(l, 'cooldown') >= v(l - 1, 'cooldown'), `cooldown ${l}`);
    if (l !== 4 && l !== 5) assert.ok(v(l, 'range') > v(l - 1, 'range'), `range ${l}`);
  }
});

// Phase 9: meteor ladder (devlog/Phase_6_OtherSpells/concept/meteor): Ember 0-3, Boulder 4, Meteor 5-10.
test('meteor ladder: 0-10, the top is exactly settings.meteor, every key is real', () => {
  assert.equal(maxLevel('meteor'), 10);
  assert.equal(levelOverrides('meteor', 10), null);
  for (const [i, row] of LEVELS.meteor.entries()) {
    for (const key of Object.keys(row)) assert.ok(key === 'fireTrail' || key in settings.meteor, `level ${i}: unknown key ${key}`);
    assert.ok(levelValue('meteor', i, 'range') > levelValue('meteor', i, 'minRange'), `level ${i}`);
  }
});

test('meteor follows its ladder: no fire volume below 5, chunks from 4, cracks from 5, ring from 7', () => {
  const v = (l, k) => levelValue('meteor', l, k);
  for (let l = 0; l <= 4; l++) assert.equal(v(l, 'fireTrail'), false, `fire at ${l}`);
  for (let l = 5; l <= 10; l++) assert.notEqual(v(l, 'fireTrail'), false, `no fire at ${l}`);
  for (let l = 0; l <= 3; l++) assert.equal(v(l, 'chunkCount'), 0, `chunks at ${l}`);
  assert.ok(v(4, 'chunkCount') > 0);
  for (let l = 0; l <= 4; l++) assert.equal(v(l, 'fissureRadius'), 0, `cracks at ${l}`);
  assert.ok(v(5, 'fissureRadius') > 0);
  for (let l = 0; l <= 6; l++) assert.equal(v(l, 'shockRadius'), 0, `ring at ${l}`);
  assert.ok(v(7, 'shockRadius') > 0);
  assert.equal(v(1, 'scorchIntensity'), 0); // the scorch at 2
  assert.ok(v(2, 'scorchIntensity') > 0);
  assert.equal(v(0, 'emberRate'), 0); // the fire tail at 1
  assert.ok(v(1, 'emberRate') > 0);
  for (let l = 1; l <= 10; l++) {
    assert.ok(v(l, 'radius') >= v(l - 1, 'radius'), `rock ${l}`);
    assert.ok(v(l, 'range') > v(l - 1, 'range'), `range ${l}`);
    assert.ok(v(l, 'cooldown') >= v(l - 1, 'cooldown'), `cooldown ${l}`);
    assert.ok(v(l, 'fissureArms') >= v(l - 1, 'fissureArms') || v(l - 1, 'fissureRadius') === 0, `arms ${l}`);
  }
});

// Phase 9: snare ladder (devlog/Phase_6_OtherSpells/concept/snare): Mark 0-3, Tether 4, Cage 5-10.
test('snare ladder: 0-10, the top is exactly settings.snare, every key is real', () => {
  assert.equal(maxLevel('snare'), 10);
  assert.equal(levelOverrides('snare', 10), null);
  for (const [i, row] of LEVELS.snare.entries()) {
    for (const key of Object.keys(row)) assert.ok(key === 'snapOvershoot' || key === 'burstSmoke' || key in settings.snare, `level ${i}: unknown key ${key}`);
  }
});

test('snare follows its ladder: leash 1, rim arcs 2, column 3, tendrils 4, cage 5, updraft 6, veins 7, snap 8', () => {
  const v = (l, k) => levelValue('snare', l, k);
  assert.equal(v(0, 'leashStrands'), 0); assert.ok(v(1, 'leashStrands') > 0);
  assert.equal(v(1, 'rimArcs'), 0); assert.ok(v(2, 'rimArcs') > 0);
  assert.equal(v(2, 'strands'), 0); assert.ok(v(3, 'strands') > 0);
  assert.equal(v(3, 'tendrils'), 0); assert.ok(v(4, 'tendrils') > 0);
  assert.equal(v(4, 'columnFlare'), 0); assert.ok(v(5, 'columnFlare') > 0);
  assert.equal(v(5, 'updraftRate'), 0); assert.ok(v(6, 'updraftRate') > 0);
  assert.equal(v(6, 'fieldVeins'), 0); assert.ok(v(7, 'fieldVeins') > 0);
  for (let l = 0; l <= 7; l++) assert.ok(v(l, 'shockRadius') === 0 && v(l, 'snapOvershoot') === 0, `snap at ${l}`);
  assert.ok(v(8, 'shockRadius') > 0 && (v(8, 'snapOvershoot') ?? 0.16) > 0);
  for (let l = 1; l <= 10; l++) {
    assert.ok(v(l, 'zoneRadius') > v(l - 1, 'zoneRadius'), `circle ${l}`);
    assert.ok(v(l, 'range') > v(l - 1, 'range'), `range ${l}`);
    assert.ok(v(l, 'cooldown') >= v(l - 1, 'cooldown'), `cooldown ${l}`);
    assert.ok(v(l, 'strands') >= v(l - 1, 'strands'), `strands ${l}`);
  }
  // The circle always fits: the cast reaches at least its own radius.
  for (let l = 0; l <= 10; l++) assert.ok(v(l, 'range') > v(l, 'zoneRadius') * 1.5, `reach ${l}`);
});

// Phase 9: glacier ladder (devlog/Phase_6_OtherSpells/concept/glacier): Rime 0-3, Wall 4, Crown 5-10.
test('glacier ladder: 0-10, the top is exactly settings.glacier, every key is real', () => {
  assert.equal(maxLevel('glacier'), 10);
  assert.equal(levelOverrides('glacier', 10), null);
  for (const [i, row] of LEVELS.glacier.entries())
    for (const key of Object.keys(row)) assert.ok(key in settings.glacier, `level ${i}: unknown key ${key}`);
});

test('glacier follows its ladder: path 1, thorns 2, wall 4, skirt 5, tips 6, mist 7, shatter 8, glitter 9', () => {
  const v = (l, k) => levelValue('glacier', l, k);
  assert.equal(v(0, 'trailFrostRate'), 0); assert.ok(v(1, 'trailFrostRate') > 0);
  assert.equal(v(1, 'spikeCount'), 0); assert.ok(v(2, 'spikeCount') > 0);
  assert.ok(v(3, 'ringHeight') <= 0.5 && v(4, 'ringHeight') >= 1); // thorns, then a wall
  for (let l = 2; l <= 4; l++) assert.equal(v(l, 'ringShare'), 1, `skirt at ${l}`);
  assert.ok(v(5, 'ringShare') < 1);
  assert.ok(v(5, 'tipGlow') < v(6, 'tipGlow'));
  for (let l = 0; l <= 6; l++) assert.ok(v(l, 'mistRate') === 0 && v(l, 'snowRate') === 0 && v(l, 'veil') === 0, `cold air at ${l}`);
  assert.ok(v(7, 'mistRate') > 0 && v(7, 'snowRate') > 0 && v(7, 'veil') > 0);
  for (let l = 0; l <= 7; l++) assert.ok(v(l, 'shatterShards') === 0 && v(l, 'shockRadius') === 0, `shatter at ${l}`);
  assert.ok(v(8, 'shatterShards') > 0 && v(8, 'shockRadius') > 0);
  for (let l = 0; l <= 8; l++) assert.equal(v(l, 'glitterRate'), 0, `glitter at ${l}`);
  assert.ok(v(9, 'glitterRate') > 0);
  for (let l = 1; l <= 10; l++) {
    assert.ok(v(l, 'zoneRadius') > v(l - 1, 'zoneRadius'), `circle ${l}`);
    assert.ok(v(l, 'range') > v(l - 1, 'range'), `range ${l}`);
    assert.ok(v(l, 'cooldown') >= v(l - 1, 'cooldown'), `cooldown ${l}`);
    assert.ok(v(l, 'spikeCount') >= v(l - 1, 'spikeCount'), `blades ${l}`);
  }
});

test('glacier is never planted close at the heavy levels (Quest cost, Phase 9 L-G)', () => {
  const v = (l, k) => levelValue('glacier', l, k);
  for (let l = 5; l <= 10; l++) {
    assert.ok(v(l, 'minRange') >= 7, `minRange at ${l}`);
    assert.ok(v(l, 'range') - v(l, 'minRange') >= 5, `aim window at ${l}`);
  }
  for (let l = 6; l <= 10; l++) assert.ok(v(l, 'minRange') >= v(l - 1, 'minRange'), `minRange grows at ${l}`);
});

test('every glacier level can be cast: minRange below range', () => {
  for (let l = 0; l <= 10; l++)
    assert.ok(levelValue('glacier', l, 'minRange') < levelValue('glacier', l, 'range'), `level ${l}`);
});

test('ice hurts imps at every level, more as it grows (Phase 10)', () => {
  const hit = (l) => {
    const form = levelValue('ice', l, 'form');
    if (form === 'shard') return levelValue('ice', l, 'shard').damage;
    return levelValue('ice', l, 'damage');
  };
  for (let l = 0; l <= 10; l++) assert.ok(hit(l) > 0, `level ${l}`);
  for (let l = 1; l <= 3; l++) assert.ok(hit(l) >= hit(l - 1), `shard ${l}`);
  for (let l = 6; l <= 10; l++) assert.ok(hit(l) >= hit(l - 1), `glacier ${l}`);
  assert.equal(levelValue('ice', 10, 'damage'), settings.ice.damage);
  assert.ok(levelValue('ice', 0, 'shard').damage < 50 && settings.ice.damage >= 100, 'level 0 does not one-shot; level 10 does');
});

test('thunder hurts imps at every level, its strip widening into the Storm (Phase 10)', () => {
  const v = (l, k) => levelValue('thunder', l, k);
  for (let l = 0; l <= 10; l++) assert.ok(v(l, 'damage') > 0 && v(l, 'hitWidth') > 0 && v(l, 'hitRadius') > 0, `level ${l}`);
  assert.ok(v(4, 'arcDps') > 0, 'the held arc hurts');
  for (let l = 6; l <= 10; l++) assert.ok(v(l, 'damage') >= v(l - 1, 'damage') && v(l, 'hitWidth') >= v(l - 1, 'hitWidth'), `storm ${l}`);
  assert.ok(v(0, 'damage') < 50 && v(10, 'damage') === settings.thunder.damage);
});

test('beam hurts imps at every level: a pass, then a burn; widening into the Nova (Phase 10)', () => {
  const v = (l, k) => levelValue('beam', l, k);
  for (let l = 0; l <= 10; l++) assert.ok(v(l, 'damage') > 0 && v(l, 'dps') > 0 && v(l, 'hitWidth') > 0, `level ${l}`);
  for (let l = 6; l <= 10; l++) assert.ok(v(l, 'hitWidth') >= v(l - 1, 'hitWidth'), `nova ${l}`);
  const total = (l) => v(l, 'damage') + v(l, 'dps') * v(l, 'lifetime');
  assert.ok(total(0) < 50 && total(10) >= 100, `level 0 ${total(0)}, level 10 ${total(10)}`);
});

test('meteor blasts imps at every level, the blast growing into the Meteor (Phase 10)', () => {
  const v = (l, k) => levelValue('meteor', l, k);
  for (let l = 0; l <= 10; l++) assert.ok(v(l, 'damage') > 0 && v(l, 'blastRadius') > 0 && v(l, 'knock') > 0, `level ${l}`);
  for (let l = 1; l <= 10; l++) if (l !== 5) assert.ok(v(l, 'blastRadius') >= v(l - 1, 'blastRadius'), `blast ${l}`);
  assert.ok(v(0, 'damage') < 50 && v(10, 'damage') === settings.meteor.damage);
});

test('snare holds and drains imps; it holds from level 1 (Phase 10)', () => {
  const v = (l, k) => levelValue('snare', l, k);
  for (let l = 0; l <= 10; l++) assert.ok(v(l, 'dps') > 0, `level ${l}`);
  assert.equal(v(0, 'root'), false);
  for (let l = 1; l <= 10; l++) assert.equal(v(l, 'root'), true, `level ${l}`);
  assert.equal(v(10, 'dps'), settings.snare.dps);
});

test('glacier ring hurts, slows and throws imps out at every level (Phase 10)', () => {
  const v = (l, k) => levelValue('glacier', l, k);
  for (let l = 0; l <= 10; l++) {
    assert.ok(v(l, 'damage') > 0 && v(l, 'slowTime') > 0 && v(l, 'knock') > 0, `level ${l}`);
    assert.ok(v(l, 'ringWidth') > 0 && v(l, 'ringWidth') < v(l, 'zoneRadius'), `ring ${l}`);
  }
  for (let l = 1; l <= 10; l++) assert.ok(v(l, 'damage') >= v(l - 1, 'damage'), `damage ${l}`);
  assert.equal(v(10, 'damage'), settings.glacier.damage);
});
