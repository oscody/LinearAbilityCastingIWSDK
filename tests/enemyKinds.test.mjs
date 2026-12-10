// Phase 12 E1: enemy kinds in the imp pool (devlog/Phase_12_Enemies/Plan.md).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const { ImpPool } = await import('../src/imps/ImpPool.js');
const { stepImps } = await import('../src/imps/impWalk.js');
const { hurtImp, hitCircle, impAt } = await import('../src/imps/impHits.js');
const { blockMove } = await import('../src/imps/impBlock.js');
const { impAttacks, takeHits } = await import('../src/game/gameRules.js');
const { IMPS } = await import('../src/imps/impSettings.js');
const { Walls } = await import('../src/imps/iceWalls.js');
const { GAME } = await import('../src/game/gameSettings.js');
const { KIND, KINDS, kindOf } = await import('../src/enemies/enemyKinds.js');

const NO_OBS = new Float32Array(0);

test('a spawned kind carries its size and hit; unknown names are imps', () => {
  const p = new ImpPool(4);
  const b = p.spawn(0, 5, 0, 500, 0, KIND.bruiser);
  assert.ok(Math.abs(p.radius[b] - KINDS[KIND.bruiser].radius) < 1e-6);
  assert.ok(Math.abs(p.height[b] - KINDS[KIND.bruiser].height) < 1e-6);
  const i = p.spawn(3, 5, 0, 100);
  assert.equal(p.kind[i], KIND.imp);
  assert.ok(Math.abs(p.radius[i] - IMPS.radius) < 1e-6);
  assert.equal(kindOf('dragon'), KIND.imp);
});

test('each kind is worth its own points', () => {
  const p = new ImpPool(4);
  const a = p.spawn(0, 0, 0, 10), s = p.spawn(2, 0, 0, 10, 0, KIND.stalker), boss = p.spawn(5, 0, 0, 10, 0, KIND.boss);
  for (const i of [a, s, boss]) hurtImp(p, i, { damage: 99 }, 0, 0);
  assert.equal(p.points, KINDS[0].points + KINDS[KIND.stalker].points + KINDS[KIND.boss].points);
});

test('a big body is hit further from its centre, and a shard hits it higher up', () => {
  const p = new ImpPool(2);
  p.spawn(3.9, 0, 0, 100, 0, KIND.boss); // centre 3.9, body reaches to 2.8
  assert.equal(hitCircle(p, 0, 0, 3, { damage: 1 }), 1);
  assert.equal(impAt(p, 3.9, 3.0, 0, 0.1), 0, 'chest height on the boss');
  const q = new ImpPool(1);
  q.spawn(0, 0, 0, 100);
  assert.equal(impAt(q, 0, 3.0, 0, 0.1), -1, 'over an imp');
});

test('spells barely push a boss; an imp goes the full distance', () => {
  const p = new ImpPool(2);
  const i = p.spawn(0, 0, 0, 1000), b = p.spawn(5, 0, 0, 1000, 0, KIND.boss);
  hurtImp(p, i, { damage: 1, knock: 1 }, 1, 0);
  hurtImp(p, b, { damage: 1, knock: 1 }, 1, 0);
  assert.equal(p.x[i], 1);
  assert.ok(p.x[b] - 5 < 0.1);
});

test('the boss stops further out and still reaches you; its hit is the big one', () => {
  const p = new ImpPool(2);
  p.spawn(0, 10, 0, 1000, 1.5, KIND.boss);
  p.spawn(0, -10, 0, 100, 2);
  for (let t = 0; t < 15; t += 1 / 60) stepImps(p, 1 / 60, 0, 0, NO_OBS, IMPS);
  const bossD = Math.hypot(p.x[0], p.z[0]), impD = Math.hypot(p.x[1], p.z[1]);
  assert.ok(bossD > impD + 0.5, `boss ${bossD.toFixed(2)} m, imp ${impD.toFixed(2)} m`);
  let hits = impAttacks(p, 1 / 60, 0, 0, GAME.impReach, GAME.impAttackEvery);
  assert.equal(hits, 1, 'the imp at once; the boss winds up');
  hits = 0;
  for (let k = 0; k < 60 && hits === 0; k++) hits = impAttacks(p, 1 / 60, 0, 0, GAME.impReach, GAME.impAttackEvery); // through its wind-up
  assert.equal(hits, 1, 'the boss lands');
  assert.equal(p.hitDamage, KINDS[KIND.boss].damage);
  const you = { health: 100, safe: 0 };
  takeHits(you, hits, 1 / 60, GAME, p.hitDamage);
  assert.equal(you.health, 100 - KINDS[KIND.boss].damage);
});

test('a bruiser shoves imps aside, not the other way round', () => {
  const p = new ImpPool(2);
  const b = p.spawn(0, 0, 0, 500, 0, KIND.bruiser), i = p.spawn(0.3, 0, 0, 100);
  const bx = p.x[b];
  stepImps(p, 1 / 60, 0, 50, NO_OBS, { ...IMPS, speed: 0.0001 });
  assert.ok(Math.abs(p.x[b] - bx) < 0.01, 'bruiser held its ground');
  assert.ok(p.x[i] - p.x[b] >= KINDS[KIND.bruiser].radius + IMPS.radius - 0.01, 'imp pushed clear');
});

test('you can not walk into a bruiser any more than into an imp (its size counts)', () => {
  const p = new ImpPool(1);
  const extra = KINDS[KIND.bruiser].radius - IMPS.radius;
  p.spawn(0, IMPS.blockReach + extra, 0, 500, 0, KIND.bruiser); // right at its (bigger) reach
  const move = [0, 1];
  blockMove(p, 0, 0, move, IMPS.blockReach, IMPS.blockLead);
  assert.ok(move[1] < 1e-3, `stopped (${move[1]})`);
  // An imp at that distance would still let you step closer.
  const q = new ImpPool(1);
  q.spawn(0, IMPS.blockReach + extra, 0, 100);
  const m2 = [0, 1];
  blockMove(q, 0, 0, m2, IMPS.blockReach, IMPS.blockLead);
  assert.ok(m2[1] > 0.5);
});

// --- E3: the bruiser

const bruiserAt = (x, z, hp = 500) => { const p = new ImpPool(4); const i = p.spawn(x, z, 0, hp, 1.6, KIND.bruiser); return { p, i }; };

test('a bruiser winds up for its swing; step back in time and it misses', () => {
  const W = KINDS[KIND.bruiser].windup, dt = 1 / 60;
  const reachB = GAME.impReach + KINDS[KIND.bruiser].radius - IMPS.radius;
  // Stays close: lands after the wind-up, not before.
  let { p } = bruiserAt(0, reachB - 0.1);
  let total = 0, t = 0;
  for (; t < W - 2 * dt; t += dt) total += impAttacks(p, dt, 0, 0, GAME.impReach, GAME.impAttackEvery, GAME.dodge);
  assert.equal(total, 0, 'nothing during the wind-up');
  for (; t < W + 3 * dt; t += dt) total += impAttacks(p, dt, 0, 0, GAME.impReach, GAME.impAttackEvery, GAME.dodge);
  assert.equal(total, 1);
  // Steps back past reach + dodge during the wind-up: missed.
  ({ p } = bruiserAt(0, reachB - 0.1));
  impAttacks(p, dt, 0, 0, GAME.impReach, GAME.impAttackEvery, GAME.dodge);
  assert.ok(p.windup[0] > 0);
  total = 0;
  for (let k = 0; k < 60; k++) total += impAttacks(p, dt, 0, -(GAME.dodge + 0.2), GAME.impReach, GAME.impAttackEvery, GAME.dodge);
  assert.equal(total, 0, 'dodged');
});

test('snare: a bruiser is held half as long, and walks on slowly while held', () => {
  const { p, i } = bruiserAt(0, 8);
  hurtImp(p, i, { damage: 0, root: 1 }, 0, 0);
  assert.ok(Math.abs(p.root[i] - 0.5) < 1e-6);
  const z0 = p.z[i];
  stepImps(p, 0.25, 0, 0, NO_OBS, IMPS);
  const moved = z0 - p.z[i];
  assert.ok(moved > 0.05 && moved < 1.6 * 0.25 * 0.99, `moved ${moved.toFixed(3)} m: slowed, not stopped`);
  const q = new ImpPool(1); q.spawn(0, 8, 0, 100, 2);
  hurtImp(q, 0, { damage: 0, root: 1 }, 0, 0);
  stepImps(q, 0.25, 0, 0, NO_OBS, IMPS);
  assert.equal(q.z[0], 8, 'an imp is held still');
});

test('a bruiser walks into ice, winds up, smashes it, and walks on; imps go round', () => {
  const walls = new Walls();
  const w = walls.claim();
  walls.set(w, -3.5, 4, 3.5, 4, 0.5); // a fence 4 m out across the way
  const { p, i } = bruiserAt(0, 9);
  const dt = 1 / 60;
  let t = 0, touched = -1;
  while (t < 10 && walls.smashes === 0) {
    stepImps(p, dt, 0, 0, NO_OBS, IMPS, walls);
    if (touched < 0 && p.smash[i] > 0) touched = t;
    t += dt;
  }
  assert.equal(walls.smashes, 1, 'smashed');
  assert.ok(touched > 0 && t - touched >= KINDS[KIND.bruiser].smash - 2 * dt, `wound up ${(t - touched).toFixed(2)} s`);
  assert.ok(p.z[i] > 4 + 0.5 + 0.6, 'stopped at the ice, never inside it');
  // Broken: blocks nobody; the bruiser walks through to you.
  for (let k = 0; k < 600; k++) stepImps(p, dt, 0, 0, NO_OBS, IMPS, walls);
  assert.ok(Math.hypot(p.x[i], p.z[i]) < 2, 'reached you');
  // An imp in the same spot meets a new fence: it never smashes.
  const walls2 = new Walls(); walls2.set(walls2.claim(), -3.5, 4, 3.5, 4, 0.5);
  const q = new ImpPool(1); q.spawn(0, 9, 0, 100, 2);
  for (let k = 0; k < 600; k++) stepImps(q, dt, 0, 0, NO_OBS, IMPS, walls2);
  assert.equal(walls2.smashes, 0);
});

test('a freed and re-claimed wall slot is whole again', () => {
  const walls = new Walls();
  const w = walls.claim();
  walls.smash(w);
  assert.equal(walls.broken[w], 1);
  walls.free(w);
  assert.equal(walls.claim(), w);
  assert.equal(walls.broken[w], 0);
});
