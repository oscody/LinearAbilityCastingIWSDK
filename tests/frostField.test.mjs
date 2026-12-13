import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frostField, HOLD } from '../src/imps/frostField.js';

const pool = (xs) => ({
  max: xs.length,
  alive: new Uint8Array(xs.length).fill(1),
  dying: new Float32Array(xs.length),
  slow: new Float32Array(xs.length),
  x: Float32Array.from(xs.map(([x]) => x)),
  z: Float32Array.from(xs.map(([, z]) => z)),
});

test('imps on live frost are slowed; off it, or after it melts, they are not', () => {
  frostField.clear();
  frostField.add(0, 0, 2, 5); // counts out to 1.6 m for 4.5 s
  const p = pool([[0.5, 0], [1.5, 0], [3, 0]]);
  frostField.chill(p);
  assert.deepEqual(Array.from(p.slow, (v) => +v.toFixed(2)), [HOLD, HOLD, 0]);
  p.slow.fill(0);
  frostField.step(4.6);
  assert.equal(frostField.live, 0);
  frostField.chill(p);
  assert.deepEqual(Array.from(p.slow), [0, 0, 0]);
});

test('a longer slow from a hit is kept; dying imps are left alone; clear empties it', () => {
  frostField.clear();
  frostField.add(0, 0, 2, 5);
  const p = pool([[0, 0], [0.2, 0]]);
  p.slow[0] = 2;
  p.dying[1] = 0.5;
  frostField.chill(p);
  assert.equal(p.slow[0], 2);
  assert.equal(p.slow[1], 0);
  frostField.clear();
  assert.equal(frostField.live, 0);
});

test('when every slot is taken, the patch closest to melting is replaced', () => {
  frostField.clear();
  for (let i = 0; i < 256; i++) frostField.add(100 + i, 0, 1, 10 + i);
  frostField.add(0, 0, 2, 5);
  const p = pool([[0, 0]]);
  frostField.chill(p);
  assert.ok(Math.abs(p.slow[0] - HOLD) < 1e-6);
  assert.equal(frostField.live, 256);
  frostField.clear();
});

import { ImpPool } from '../src/imps/ImpPool.js';
import { hurtImp } from '../src/imps/impHits.js';
import { impAttacks } from '../src/game/gameRules.js';
import { KIND, KINDS } from '../src/enemies/enemyKinds.js';

test('ice freezes each kind by its weakness; a frozen enemy does not swing', () => {
  const p = new ImpPool(4);
  const ids = [KIND.imp, KIND.stalker, KIND.bruiser, KIND.boss].map((k, n) => p.spawn(n * 5, 0, 0, 10000, 0, k));
  for (const i of ids) hurtImp(p, i, { damage: 1, freeze: 2 }, 0, 0);
  assert.deepEqual(ids.map((i) => +p.freeze[i].toFixed(2)), [KIND.imp, KIND.stalker, KIND.bruiser, KIND.boss].map((k) => +(2 * KINDS[k].iceWeak).toFixed(2)));
  assert.ok(KINDS[KIND.stalker].iceWeak > KINDS[KIND.imp].iceWeak && KINDS[KIND.imp].iceWeak > KINDS[KIND.bruiser].iceWeak && KINDS[KIND.bruiser].iceWeak > KINDS[KIND.boss].iceWeak);
  // The imp stands right on you, frozen: no hit.
  p.x[ids[0]] = 0; p.z[ids[0]] = 0;
  assert.equal(impAttacks(p, 0.016, 0, 0, 1.2, 1), 0);
  p.freeze[ids[0]] = 0;
  assert.equal(impAttacks(p, 0.016, 0, 0, 1.2, 1), 1);
});

test('a hit without freeze (shards, other spells) does not freeze', () => {
  const p = new ImpPool(1);
  const i = p.spawn(0, 0, 0, 1000);
  hurtImp(p, i, { damage: 1, slow: 2 }, 0, 0);
  assert.equal(p.freeze[i], 0);
});
