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
  const hits = impAttacks(p, 1 / 60, 0, 0, GAME.impReach, GAME.impAttackEvery);
  assert.equal(hits, 2);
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
