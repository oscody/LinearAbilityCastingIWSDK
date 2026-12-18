// Phase 18: floating damage numbers (src/imps/damageNumbers.js).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const { ImpPool } = await import('../src/imps/ImpPool.js');
const { hurtImp, hitCircle, SHATTER } = await import('../src/imps/impHits.js');
const { DMG, DamageNumbers, alphaAt, digitsOf, popAt, riseAt, shownAmount } = await import('../src/imps/damageNumbers.js');

const flat = () => 0;

test('every hit that takes health is queued with its amount; a hit of nothing is not', () => {
  const p = new ImpPool(4);
  const a = p.spawn(0, 0, 0, 100), b = p.spawn(5, 0, 0, 100);
  hurtImp(p, a, { damage: 25 }, 0, 0);
  hurtImp(p, b, { damage: 40 }, 0, 0);
  hurtImp(p, b, { damage: 0, slow: 2 }, 0, 0);
  assert.equal(p.dmgN, 2);
  assert.deepEqual([p.dmgSlot[0], p.dmgAmount[0], p.dmgSlot[1], p.dmgAmount[1]], [a, 25, b, 40]);
});

test('two hits on one enemy in the same frame add into one entry', () => {
  const p = new ImpPool(2);
  const i = p.spawn(0, 0, 0, 500);
  hurtImp(p, i, { damage: 25 }, 0, 0);
  hurtImp(p, i, { damage: 30 }, 0, 0);
  assert.equal(p.dmgN, 1);
  assert.equal(p.dmgAmount[0], 55);
});

test('the number is what the hit really took: a shatter shows double, marked big', () => {
  const p = new ImpPool(2);
  const i = p.spawn(0, 0, 0, 500);
  hurtImp(p, i, { damage: 10, freeze: 3, ice: true }, 0, 0);
  p.dmgN = 0;
  hurtImp(p, i, { damage: 50, shatter: true, ice: true }, 0, 0);
  assert.equal(p.dmgAmount[0], 50 * SHATTER.shatterDamage);
  assert.equal(p.dmgCrit[0], 1);
});

test('a full queue drops the extra numbers but every hit still hurts; clear() empties it', () => {
  const p = new ImpPool(DMG.queue + 4);
  for (let k = 0; k < DMG.queue + 4; k++) p.spawn(k, 0, 0, 100);
  assert.equal(hitCircle(p, 0, 0, 1000, { damage: 10 }), DMG.queue + 4);
  assert.equal(p.dmgN, DMG.queue);
  for (let k = 0; k < p.max; k++) assert.equal(p.hp[k], 90);
  p.clear();
  assert.equal(p.dmgN, 0);
});

test('drain starts a number above the enemy\'s head and empties the queue', () => {
  const p = new ImpPool(2);
  const i = p.spawn(3, -4, 0, 100);
  hurtImp(p, i, { damage: 25 }, 0, 0);
  const n = new DamageNumbers();
  n.drain(p, flat);
  assert.equal(p.dmgN, 0);
  assert.equal(n.count(), 1);
  assert.equal(n.amount[0], 25);
  assert.ok(Math.abs(n.x[0] - 3) < 1e-6 && Math.abs(n.z[0] + 4) < 1e-6);
  assert.ok(Math.abs(n.y[0] - (p.height[i] + DMG.above)) < 1e-6);
});

test('hits on one enemy close together add up; later ones get their own number', () => {
  const n = new DamageNumbers();
  n.add(2, 0, 1, 0, 25);
  n.step(DMG.merge * 0.5);
  n.add(2, 0, 1, 0, 30, true);
  assert.equal(n.count(), 1);
  assert.equal(n.amount[0], 55);
  assert.equal(n.crit[0], 1, 'a big hit makes the total big');
  assert.equal(n.age[0], 0, 'pops again');
  n.step(DMG.merge + 0.05);
  n.add(2, 0, 1, 0, 25);
  assert.equal(n.count(), 2);
  n.add(3, 0, 1, 0, 25);
  assert.equal(n.count(), 3, 'another enemy never merges');
});

test('a steady drain counts up in one number instead of spraying', () => {
  const n = new DamageNumbers();
  for (let k = 0; k < 4; k++) { n.add(1, 0, 1, 0, 5, false, true); n.step(0.25); }
  assert.equal(n.count(), 1);
  assert.equal(n.amount[0], 20);
});

test('a number lives `life` seconds; when all are in use the oldest gives way', () => {
  const n = new DamageNumbers();
  n.add(0, 0, 1, 0, 9);
  n.step(DMG.life - 0.01);
  assert.equal(n.count(), 1);
  n.step(0.02);
  assert.equal(n.count(), 0);
  for (let k = 0; k < DMG.max; k++) { n.add(k, k, 1, 0, k + 1); n.step(0.01); }
  assert.equal(n.count(), DMG.max);
  n.add(99, 0, 1, 0, 777);
  assert.equal(n.count(), DMG.max);
  assert.equal(n.amount[0], 777, 'the first (oldest) one was replaced');
  n.reset();
  assert.equal(n.count(), 0);
});

test('successive numbers step sideways so they do not stack', () => {
  const n = new DamageNumbers();
  const a = n.add(0, 0, 1, 0, 1), b = n.add(1, 0, 1, 0, 1), c = n.add(2, 0, 1, 0, 1);
  assert.equal(new Set([n.side[a], n.side[b], n.side[c]]).size, 3);
});

test('shown amount and digits', () => {
  assert.equal(shownAmount(0.2), 1);
  assert.equal(shownAmount(24.6), 25);
  assert.equal(shownAmount(123456), 9999);
  const out = new Uint8Array(DMG.digits);
  assert.equal(digitsOf(7, out), 1); assert.equal(out[0], 7);
  assert.equal(digitsOf(250, out), 3); assert.deepEqual([...out.slice(0, 3)], [2, 5, 0]);
  assert.equal(digitsOf(9999, out), 4); assert.deepEqual([...out], [9, 9, 9, 9]);
  assert.equal(digitsOf(100, out), 3); assert.deepEqual([...out.slice(0, 3)], [1, 0, 0]);
});

test('it rises and stops, pops then settles, and fades out at the end', () => {
  assert.equal(riseAt(0), 0);
  assert.ok(riseAt(DMG.life / 2) > DMG.rise / 2, 'fast at first');
  assert.ok(Math.abs(riseAt(DMG.life) - DMG.rise) < 1e-9);
  assert.ok(popAt(DMG.pop) > 1.3);
  assert.equal(popAt(DMG.life / 2), 1);
  assert.equal(alphaAt(0), 1);
  assert.ok(alphaAt(DMG.life - DMG.fade / 2) > 0.4 && alphaAt(DMG.life - DMG.fade / 2) < 0.6);
  assert.equal(alphaAt(DMG.life), 0);
});
