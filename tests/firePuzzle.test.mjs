// Phase 14 puzzle 1: freeze the braziers to open the altar; claim at the end of the wave.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALTAR_STATE, FIRE_PUZZLE, FirePuzzle, freezeSeconds } from '../src/puzzles/firePuzzle.js';

const SPOTS = [{ x: 10, z: 0 }, { x: 0, z: 10 }, { x: -10, z: 0 }, { x: 0, z: -10 }];
const freezeAll = (p) => SPOTS.forEach((s) => p.landedAt(s.x, s.z));

test('starts sealed with every fire lit', () => {
  const p = new FirePuzzle(SPOTS);
  assert.equal(p.state, ALTAR_STATE.sealed);
  assert.equal(p.frozenCount, 0);
});

test('a shard landing by a brazier freezes it; far away does nothing', () => {
  const p = new FirePuzzle(SPOTS);
  assert.equal(p.landedAt(10.5, 0.5), 0);
  assert.equal(p.landedAt(5, 5), -1);
  assert.equal(p.frozenCount, 1);
  assert.equal(p.freezes, 1);
});

test('a shard in the fire freezes it, but not below the bowl or above the flames', () => {
  const p = new FirePuzzle(SPOTS);
  assert.equal(p.inFire(0.3, 2, 10), 1);
  assert.equal(p.inFire(-10, 0.5, 0), -1);
  assert.equal(p.inFire(-10, FIRE_PUZZLE.flameTop + 0.1, 0), -1);
});

test('frozen braziers thaw; the fire comes back over the last seconds', () => {
  const p = new FirePuzzle(SPOTS);
  p.landedAt(10, 0);
  assert.equal(p.frozenAmount(0), 1);
  p.step(FIRE_PUZZLE.thaw - 1);
  assert.ok(p.frozenAmount(0) > 0 && p.frozenAmount(0) < 1);
  p.step(2);
  assert.equal(p.frozenCount, 0);
});

test('hitting a frozen brazier again restarts its thaw (not a second freeze)', () => {
  const p = new FirePuzzle(SPOTS);
  p.landedAt(10, 0);
  p.step(15);
  p.landedAt(10, 0);
  assert.equal(p.left[0], FIRE_PUZZLE.thaw);
  assert.equal(p.freezes, 1);
});

test('all four frozen at once opens the altar; it waits for the wave to end', () => {
  const p = new FirePuzzle(SPOTS);
  freezeAll(p);
  assert.equal(p.state, ALTAR_STATE.open);
  assert.equal(p.claim(), false, 'not yet: the wave is still on');
  p.step(60);
  assert.equal(p.state, ALTAR_STATE.open, 'an open altar does not thaw shut');
  p.waveCleared();
  assert.equal(p.state, ALTAR_STATE.ready);
  assert.equal(p.claim(), true);
  assert.equal(p.claim(), false, 'once only');
  assert.equal(p.state, ALTAR_STATE.spent);
});

test('three frozen and one thawed does not open it', () => {
  const p = new FirePuzzle(SPOTS);
  p.landedAt(10, 0);
  p.step(FIRE_PUZZLE.thaw);
  SPOTS.slice(1).forEach((s) => p.landedAt(s.x, s.z));
  assert.equal(p.state, ALTAR_STATE.sealed);
});

test('the fire relights a few seconds after a claim, whenever that is', () => {
  const p = new FirePuzzle(SPOTS);
  freezeAll(p);
  p.waveCleared();
  p.waveStarted(); // the break is short: the next wave is on before you reach the crystal
  assert.equal(p.state, ALTAR_STATE.ready, 'unclaimed: the crystal waits, the fires stay out');
  assert.equal(p.claim(), true);
  assert.equal(p.fresh, true);
  p.step(FIRE_PUZZLE.relight - 0.1);
  assert.equal(p.state, ALTAR_STATE.spent, 'not at once: the crush and its blast play first');
  p.step(0.2);
  assert.equal(p.state, ALTAR_STATE.sealed, 'lit again in the same wave');
  assert.equal(p.frozenCount, 0);
  assert.equal(p.firesBurn, true);
  assert.equal(p.relights, 1);
  // ...so this wave's puzzle can be done too.
  freezeAll(p);
  assert.equal(p.state, ALTAR_STATE.open);
  p.waveStarted();
  assert.equal(p.fresh, false);
  assert.equal(p.relights, 1, 'a wave starting does not relight an open altar');
});

test('the next wave relights the fire after a claim, not before', () => {
  const p = new FirePuzzle(SPOTS);
  freezeAll(p);
  p.waveStarted();
  assert.equal(p.state, ALTAR_STATE.open, 'unclaimed: stays open');
  p.waveCleared();
  p.claim();
  p.waveStarted();
  assert.equal(p.state, ALTAR_STATE.sealed);
  assert.equal(p.frozenCount, 0);
});

test('a restart (you died) loses an open altar', () => {
  const p = new FirePuzzle(SPOTS);
  freezeAll(p);
  p.reset();
  assert.equal(p.state, ALTAR_STATE.sealed);
  assert.equal(p.frozenCount, 0);
});

test('charging freezes longer: L1 20 s, +5 a level, +5 overcharged, shards stop at L4', () => {
  assert.equal(freezeSeconds(1), 20);
  assert.equal(freezeSeconds(2), 25);
  assert.equal(freezeSeconds(4), 35);
  assert.equal(freezeSeconds(4, true), 40);
  assert.equal(freezeSeconds(9), 35);
});

test('a weak hit never shortens a strong freeze; the ring shows the time left', () => {
  const p = new FirePuzzle(SPOTS);
  p.landedAt(10, 0, 40);
  p.step(10);
  p.landedAt(10, 0, 20);
  assert.equal(p.left[0], 30);
  assert.equal(p.timeLeft(0), 0.75);
  p.landedAt(10, 0, 40);
  assert.equal(p.timeLeft(0), 1);
});

test('with pillar ice the fires open an empty altar; the ice core completes it', () => {
  const p = new FirePuzzle(SPOTS);
  p.needsCore = true;
  freezeAll(p);
  assert.equal(p.state, ALTAR_STATE.empty);
  assert.equal(p.takesCore, true);
  p.waveCleared();
  assert.equal(p.state, ALTAR_STATE.empty, 'no crystal yet, so nothing to claim');
  assert.equal(p.claim(), false);
  p.step(120);
  assert.equal(p.state, ALTAR_STATE.empty, 'the fires stay out');
  assert.equal(p.openWithCore(), true);
  assert.equal(p.state, ALTAR_STATE.open);
  assert.equal(p.takesCore, false);
  p.waveCleared();
  assert.equal(p.claim(), true);
});

test('below pillar ice the fires alone still open it with a crystal', () => {
  const p = new FirePuzzle(SPOTS);
  freezeAll(p);
  assert.equal(p.state, ALTAR_STATE.open);
  assert.equal(p.openWithCore(), false, 'already has its crystal');
});

test('the core alone still opens a sealed altar; a restart loses an empty one', () => {
  const p = new FirePuzzle(SPOTS);
  p.needsCore = true;
  assert.equal(p.openWithCore(), true);
  assert.equal(p.state, ALTAR_STATE.open);
  const q = new FirePuzzle(SPOTS);
  q.needsCore = true;
  freezeAll(q);
  q.reset();
  assert.equal(q.state, ALTAR_STATE.sealed);
});

test('the core alone opens the altar but the fires keep burning (puzzle 1 not done)', () => {
  const p = new FirePuzzle(SPOTS);
  p.landedAt(10, 0); // one fire out
  assert.equal(p.openWithCore(), true);
  assert.equal(p.byCore, true);
  assert.equal(p.firesBurn, true);
  assert.equal(p.frozenAmount(1), 0, 'an unfrozen fire still burns');
  assert.equal(p.frozenAmount(0), 1, 'the frozen one is still out...');
  p.step(FIRE_PUZZLE.thaw + 1);
  assert.equal(p.frozenAmount(0), 0, '...and thaws as usual');
  assert.equal(p.freeze(2), true, 'ice still puts a burning fire out');
  assert.equal(p.state, ALTAR_STATE.open, 'but it opens nothing more');
  p.waveCleared();
  assert.equal(p.claim(), true);
  assert.equal(p.firesBurn, true, 'still burning after the claim');
  p.waveStarted();
  assert.equal(p.byCore, false);
});

test('fires first: they stay out after the altar opens', () => {
  const p = new FirePuzzle(SPOTS);
  freezeAll(p);
  assert.equal(p.firesBurn, false);
  assert.equal(p.frozenAmount(0), 1);
});

test('after the core alone, ice still puts a burning fire out for a while, but opens nothing', () => {
  const p = new FirePuzzle(SPOTS);
  p.openWithCore();
  freezeAll(p);
  assert.equal(p.frozenCount, 4);
  assert.equal(p.state, ALTAR_STATE.open, 'still just open');
  p.step(FIRE_PUZZLE.thaw + 1);
  assert.equal(p.frozenCount, 0, 'and they come back');
});

test('a frozen fire that thaws while the altar is sealed is counted once', async () => {
  const { FirePuzzle, FIRE_PUZZLE } = await import('../src/puzzles/firePuzzle.js');
  const p = new FirePuzzle([{ x: 0, z: 0 }, { x: 5, z: 0 }]);
  p.freeze(0, 1);
  for (let t = 0; t < 3; t += 1 / 60) p.step(1 / 60);
  assert.equal(p.thaws, 1);
  assert.ok(FIRE_PUZZLE.thaw > 0);
});
