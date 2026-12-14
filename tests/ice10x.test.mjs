// Ice 10× (devlog/Phase_13_StartScreens/Ice10x.md): shatter (item 1) and
// each kind's ice personality (item 4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ImpPool } from '../src/imps/ImpPool.js';
import { hurtImp, hitCircle, SHATTER } from '../src/imps/impHits.js';
import { stepImps } from '../src/imps/impWalk.js';
import { KIND, KINDS } from '../src/enemies/enemyKinds.js';
import { LEAP_AIR } from '../src/enemies/stalkerLeap.js';

const SHARD = { damage: 40, shatter: true, ice: true };
const freeze = (p, i, t = 2) => hurtImp(p, i, { damage: 0, freeze: t, ice: true }, 0, 0);

test('item 1: a shard on a frozen imp does double damage, ends the freeze and queues a burst', () => {
  const p = new ImpPool(4);
  const i = p.spawn(3, 4, 0, 1000);
  freeze(p, i);
  assert.ok(p.freeze[i] > 0);
  hurtImp(p, i, SHARD, 0, 0);
  assert.equal(p.hp[i], 1000 - 40 * SHATTER.shatterDamage);
  assert.equal(p.freeze[i], 0);
  assert.equal(p.shatters, 1);
  assert.equal(p.shatterN, 1);
  assert.deepEqual([p.shatterX[0], p.shatterZ[0], p.shatterSlot[0]], [3, 4, i]);
});

test('item 1: a shard on an unfrozen imp is a normal hit; a freeze hit never shatters', () => {
  const p = new ImpPool(2);
  const i = p.spawn(0, 0, 0, 1000);
  hurtImp(p, i, SHARD, 0, 0);
  assert.equal(p.hp[i], 960);
  assert.equal(p.shatters, 0);
  freeze(p, i);
  hurtImp(p, i, { damage: 10, freeze: 2, ice: true, shatter: true }, 0, 0);
  assert.ok(p.freeze[i] > 0);
  assert.equal(p.shatters, 0);
});

test('item 1: the burst hurts the others but does not chain-shatter them', () => {
  const p = new ImpPool(3);
  const a = p.spawn(0, 0, 0, 1000), b = p.spawn(1, 0, 0, 1000);
  freeze(p, a); freeze(p, b);
  hurtImp(p, a, SHARD, 0, 0);
  const mask = new Uint8Array(3); mask[a] = 1;
  hitCircle(p, 0, 0, SHATTER.burstRadius, { damage: SHATTER.burstDamage, slow: 2, ice: true }, mask);
  assert.equal(p.hp[b], 1000 - SHATTER.burstDamage);
  assert.ok(p.freeze[b] > 0, 'b stays frozen');
  assert.equal(p.shatters, 1);
});

test('item 4: a bruiser breaks out when something other than ice hits it; ice does not free it', () => {
  const p = new ImpPool(2);
  const i = p.spawn(0, 0, 0, 1000, 0, KIND.bruiser);
  freeze(p, i);
  hurtImp(p, i, { damage: 5, ice: true }, 0, 0);
  assert.ok(p.freeze[i] > 0);
  hurtImp(p, i, { damage: 5 }, 0, 0); // thunder, fire...
  assert.equal(p.freeze[i], 0);
  assert.equal(p.breakouts, 1);
  // An imp does not break out.
  const j = p.spawn(5, 0, 0, 1000);
  freeze(p, j);
  hurtImp(p, j, { damage: 5 }, 0, 0);
  assert.ok(p.freeze[j] > 0);
});

test('item 4: a stalker frozen mid-leap drops to the floor', () => {
  const p = new ImpPool(1);
  const i = p.spawn(0, 0, 0, 1000, 0, KIND.stalker);
  p.leap[i] = LEAP_AIR; p.lift[i] = 1.2;
  freeze(p, i);
  assert.equal(p.leap[i], 0);
  assert.equal(p.lift[i], 0);
  assert.ok(p.freeze[i] > 0);
});

test('item 4: the boss is chilled after a freeze and cannot be frozen again at once', () => {
  const p = new ImpPool(1);
  const i = p.spawn(0, 0, 0, 100000, 0, KIND.boss);
  const def = KINDS[KIND.boss];
  freeze(p, i, 2);
  const t = 2 * def.iceWeak;
  assert.ok(Math.abs(p.freeze[i] - t) < 1e-6);
  assert.ok(p.slow[i] >= t + def.chill - 1e-6, 'chilled past the thaw');
  // Let the freeze run out but not the gap: casting again only slows.
  p.freeze[i] = 0;
  freeze(p, i, 2);
  assert.equal(p.freeze[i], 0);
  // After the gap it freezes again.
  p.iceImmune[i] = 0;
  freeze(p, i, 2);
  assert.ok(p.freeze[i] > 0);
});

test('item 4: repeated crowns cannot hold the boss frozen (2 min of casts every 2 s)', () => {
  const p = new ImpPool(1);
  const i = p.spawn(0, 0, 0, 1e9, 0, KIND.boss);
  const obs = new Float32Array(0);
  let frozenTime = 0;
  const dt = 0.05;
  for (let t = 0; t < 120; t += dt) {
    if (Math.abs(t % 2) < dt / 2) freeze(p, i, 2.5);
    if (p.freeze[i] > 0) frozenTime += dt;
    stepImps(p, dt, 50, 50, obs, { radius: 0.3, speed: 1, slowFactor: 0.45, stop: 1.2, turnRate: 6, lookAhead: 1, wallRadius: 100 });
  }
  assert.ok(frozenTime < 120 * 0.25, `frozen ${frozenTime.toFixed(1)} s of 120`);
});

import { stepBoss, ATK_NONE, Bolts } from '../src/enemies/bossAttacks.js';

test('review: a frozen boss stops its attack and starts none; knock does not move a frozen enemy', () => {
  const p = new ImpPool(2);
  const b = p.spawn(0, 10, 0, 1e6, 0, KIND.boss);
  p.atk[b] = 3; p.atkT[b] = 1; // mid-charge
  freeze(p, b, 10);
  const bolts = new Bolts(8);
  const z0 = p.z[b];
  for (let k = 0; k < 30; k++) stepBoss(p, bolts, 0.05, 0, 0);
  assert.equal(p.atk[b], ATK_NONE);
  assert.equal(p.z[b], z0);
  const i = p.spawn(5, 5, 0, 1000);
  freeze(p, i);
  hurtImp(p, i, { damage: 1, knock: 2 }, 1, 0);
  assert.equal(p.x[i], 5);
  p.shatterN = 3; p.clear(); assert.equal(p.shatterN, 0);
});
