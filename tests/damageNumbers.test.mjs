// Phase 18: floating damage numbers (src/imps/damageNumbers.js).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const { ImpPool } = await import('../src/imps/ImpPool.js');
const { hurtImp, hitCircle, SHATTER } = await import('../src/imps/impHits.js');
const { KIND, KINDS } = await import('../src/enemies/enemyKinds.js');
const { CRYSTAL_EFFECT, RUNE_EFFECTS, RUNE_KIND } = await import('../src/extras/arenaExtras.js');
const {
  DMG, DamageNumbers, HIT, SEP, TINT, TINT_COLORS, WORD, WORDS, alphaAt, arcAt, digitsOf, driftAt, popAt, shownAmount, sizeOf, wordOf,
} = await import('../src/imps/damageNumbers.js');

const flat = () => 0;
const pointsOf = (kind) => KINDS[kind].points;
const near = (a, b, eps = 1e-5) => Math.abs(a - b) < eps;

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
  hurtImp(p, i, { damage: 30, ice: true }, 0, 0);
  assert.equal(p.dmgN, 1);
  assert.equal(p.dmgAmount[0], 55);
  assert.equal(p.dmgTint[0], TINT.ice, 'the coloured one wins');
});

test('the queue says what the hit did: froze, shattered (for double), killed', () => {
  const p = new ImpPool(2);
  const i = p.spawn(0, 0, 0, 500);
  hurtImp(p, i, { damage: 10, freeze: 3, ice: true }, 0, 0);
  assert.equal(p.dmgFlags[0], HIT.froze);
  assert.equal(p.dmgTint[0], TINT.ice);
  p.dmgN = 0;
  hurtImp(p, i, { damage: 50, shatter: true, ice: true }, 0, 0);
  assert.equal(p.dmgAmount[0], 50 * SHATTER.shatterDamage);
  assert.equal(p.dmgFlags[0], HIT.shatter);
  p.dmgN = 0;
  hurtImp(p, i, { damage: 9999 }, 0, 0);
  assert.equal(p.dmgFlags[0], HIT.kill);
  assert.equal(p.dmgTint[0], TINT.plain);
});

test('a freeze that takes no health is still noted (it shows FROZEN)', () => {
  const p = new ImpPool(1);
  const i = p.spawn(0, 0, 0, 100);
  hurtImp(p, i, { damage: 0, freeze: 3, ice: true }, 0, 0);
  assert.equal(p.dmgN, 1);
  const n = new DamageNumbers();
  n.drain(p, flat, pointsOf);
  assert.equal(n.amount[0], 0);
  assert.equal(n.word[0], WORD.frozen);
});

test('crystals and storm runes name their own colour; the frost rune is ice', () => {
  assert.equal(CRYSTAL_EFFECT.tint, TINT.crystal);
  assert.equal(RUNE_EFFECTS[RUNE_KIND.storm].tint, TINT.storm);
  const p = new ImpPool(3);
  for (let k = 0; k < 3; k++) p.spawn(k * 10, 0, 0, 1000);
  hurtImp(p, 0, CRYSTAL_EFFECT, 0, 0);
  hurtImp(p, 1, RUNE_EFFECTS[RUNE_KIND.storm], 0, 0);
  hurtImp(p, 2, RUNE_EFFECTS[RUNE_KIND.frost], 0, 0);
  assert.deepEqual([...p.dmgTint.slice(0, 3)], [TINT.crystal, TINT.storm, TINT.ice]);
  assert.equal(TINT_COLORS.length, Object.keys(TINT).length);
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
  n.drain(p, flat, pointsOf);
  assert.equal(p.dmgN, 0);
  assert.equal(n.count(), 1);
  assert.equal(n.amount[0], 25);
  assert.ok(near(n.x[0], 3) && near(n.z[0], -4));
  assert.ok(near(n.y[0], p.height[i] + DMG.above));
  assert.equal(n.word[0], WORD.none);
  assert.equal(n.tint[0], TINT.plain);
});

test('the killing hit carries KILL and the score, and swells in place for a short time', () => {
  const p = new ImpPool(2);
  const i = p.spawn(0, 0, 0, 100, 0, KIND.stalker);
  hurtImp(p, i, { damage: 500, ice: true }, 0, 0);
  const n = new DamageNumbers();
  n.drain(p, flat, pointsOf);
  assert.equal(n.word[0], WORD.kill);
  assert.equal(n.sep[0], SEP.plus);
  assert.equal(n.value[0], KINDS[KIND.stalker].points);
  assert.equal(n.still[0], 1);
  assert.ok(near(n.life[0], DMG.killLife));
  assert.equal(n.tint[0], TINT.ice);
});

test('a shatter is gold and says SHATTER!; a shatter that kills keeps the word and adds the score', () => {
  const n = new DamageNumbers();
  const a = n.add(0, 0, 1, 0, 100, HIT.shatter, TINT.ice);
  assert.equal(n.word[a], WORD.shatter);
  assert.equal(n.tint[a], TINT.gold);
  assert.equal(n.sep[a], SEP.none);
  const b = n.add(1, 0, 1, 0, 100, HIT.shatter | HIT.kill, TINT.crystal, false, 30);
  assert.equal(n.word[b], WORD.shatter);
  assert.equal(n.value[b], 30);
  assert.equal(n.tint[b], TINT.gold);
  assert.equal(wordOf(HIT.combo | HIT.kill), WORD.combo);
  assert.equal(wordOf(HIT.froze), WORD.frozen);
  assert.equal(wordOf(0), WORD.none);
  assert.equal(WORDS.length, Object.keys(WORD).length);
});

test('bigger hits are bigger and stay longer, within limits', () => {
  assert.equal(sizeOf(DMG.sizeBase), 1);
  assert.equal(sizeOf(1), DMG.sizeMin);
  assert.equal(sizeOf(1e9), DMG.sizeMax);
  assert.ok(sizeOf(7) < sizeOf(25) && sizeOf(25) < sizeOf(110) && sizeOf(110) < sizeOf(600));
  const n = new DamageNumbers();
  const small = n.add(0, 0, 1, 0, 7), big = n.add(1, 0, 1, 0, 600);
  assert.ok(n.scale[big] > n.scale[small] * 2);
  assert.ok(near(n.life[small], DMG.life));
  assert.ok(n.life[big] > DMG.life * 1.5 && n.life[big] <= DMG.life * DMG.lifeMax + 1e-6);
});

test('hits on one enemy close together add up; later ones get their own number', () => {
  const n = new DamageNumbers();
  n.add(2, 0, 1, 0, 25);
  n.step(DMG.merge * 0.5);
  n.add(2, 0, 1, 0, 30, HIT.shatter);
  assert.equal(n.count(), 1);
  assert.equal(n.amount[0], 55);
  assert.equal(n.word[0], WORD.shatter, 'what the second hit did shows on the total');
  assert.equal(n.age[0], 0, 'pops again');
  n.step(DMG.merge + 0.05);
  n.add(2, 0, 1, 0, 25);
  assert.equal(n.count(), 2);
  n.add(3, 0, 1, 0, 25);
  assert.equal(n.count(), 3, 'another enemy never merges');
});

test('a steady drain counts up in one number instead of spraying', () => {
  const n = new DamageNumbers();
  for (let k = 0; k < 4; k++) { n.add(1, 0, 1, 0, 5, 0, TINT.plain, true); n.step(0.25); }
  assert.equal(n.count(), 1);
  assert.equal(n.amount[0], 20);
});

test('a number lives its life; when all are in use the one nearest its end gives way', () => {
  const n = new DamageNumbers();
  n.add(0, 0, 1, 0, 25);
  n.step(DMG.life - 0.01);
  assert.equal(n.count(), 1);
  n.step(0.02);
  assert.equal(n.count(), 0);
  for (let k = 0; k < DMG.max; k++) { n.add(k, k, 1, 0, 25); n.step(0.01); }
  assert.equal(n.count(), DMG.max);
  n.add(99, 0, 1, 0, 777);
  assert.equal(n.count(), DMG.max);
  assert.equal(n.amount[0], 777, 'the first (oldest) one was replaced');
  n.reset();
  assert.equal(n.count(), 0);
});

test('numbers scatter: they start apart and fly off to alternate sides', () => {
  const n = new DamageNumbers();
  const ks = [0, 1, 2, 3].map((s) => n.add(s, 0, 1, 0, 25));
  assert.equal(new Set(ks.map((k) => n.side[k])).size, 4);
  for (const k of ks) {
    assert.ok(Math.abs(n.side[k]) <= DMG.side);
    assert.ok(Math.abs(n.drift[k]) >= DMG.driftMin && Math.abs(n.drift[k]) <= DMG.driftMax);
  }
  assert.ok(n.drift[ks[0]] * n.drift[ks[1]] < 0, 'left, then right');
});

test('TOTAL: a burst that hurts three or more enemies ends with one total over them', () => {
  const p = new ImpPool(8);
  for (let k = 0; k < 4; k++) p.spawn(k * 2, 0, 0, 1000);
  const n = new DamageNumbers();
  hitCircle(p, 0, 0, 100, { damage: 50 });
  n.drain(p, flat, pointsOf);
  n.step(0.2);
  hurtImp(p, 0, { damage: 40 }, 0, 0); // the same burst: still four enemies
  n.drain(p, flat, pointsOf);
  n.step(DMG.totalGap * 0.9);
  assert.equal(n.totals, 0, 'not while it is still going');
  n.step(DMG.totalGap * 0.2);
  assert.equal(n.totals, 1);
  let k = -1;
  for (let j = 0; j < DMG.max; j++) if (n.live[j] && n.word[j] === WORD.total) k = j;
  assert.ok(k >= 0);
  assert.equal(n.value[k], 240);
  assert.equal(n.amount[k], 0);
  assert.ok(near(n.x[k], 3), 'over the middle of them');
  assert.ok(near(n.y[k], p.height[0] + DMG.totalAbove));
  n.step(1);
  assert.equal(n.totals, 1, 'once');
});

test('TOTAL: a fight with no pause still gets its totals (a burst is cut at totalMax)', () => {
  const p = new ImpPool(8);
  for (let k = 0; k < 4; k++) p.spawn(k * 2, 0, 0, 1e6);
  const n = new DamageNumbers();
  for (let t = 0; t < 4; t += 0.3) { // a hit round every 0.3 s for 4 s: never a 0.45 s gap
    hitCircle(p, 0, 0, 100, { damage: 10 });
    n.drain(p, flat, pointsOf);
    for (let f = 0; f < 3; f++) n.step(0.1);
  }
  assert.ok(n.totals >= 2 && n.totals <= 4, `totals ${n.totals}`);
});

test('TOTAL: not for one or two enemies, and a drain does not count', () => {
  const p = new ImpPool(8);
  for (let k = 0; k < 4; k++) p.spawn(k * 2, 0, 0, 1000);
  const n = new DamageNumbers();
  hurtImp(p, 0, { damage: 50 }, 0, 0); hurtImp(p, 1, { damage: 50 }, 0, 0);
  n.drain(p, flat, pointsOf); n.step(DMG.totalGap + 0.1);
  assert.equal(n.totals, 0);
  for (let k = 0; k < 4; k++) hurtImp(p, k, { damage: 5, tick: true }, 0, 0);
  n.drain(p, flat, pointsOf); n.step(DMG.totalGap + 0.1);
  assert.equal(n.totals, 0);
});

test('a loose label (CHAIN x3) and your own damage (red, fixed size)', () => {
  const n = new DamageNumbers();
  const a = n.label(1, 3, 2, WORD.chain, SEP.times, 3, TINT.crystal, 1.3);
  assert.deepEqual([n.word[a], n.sep[a], n.value[a], n.tint[a], n.amount[a]], [WORD.chain, SEP.times, 3, TINT.crystal, 0]);
  assert.equal(n.drift[a], 0);
  const b = n.hurt(0, 1.5, -1.3, 14);
  assert.equal(n.tint[b], TINT.hurt);
  assert.equal(n.amount[b], 14);
  assert.ok(near(n.fixed[b], DMG.hurtSize));
  assert.equal(n.hurt(0, 0, 0, 0), -1, 'no number for no damage');
});

test('switched off: nothing new shows, and the queue is still emptied', () => {
  const p = new ImpPool(4);
  for (let k = 0; k < 4; k++) p.spawn(k, 0, 0, 1000);
  const n = new DamageNumbers();
  n.enabled = false;
  hitCircle(p, 0, 0, 100, { damage: 50 });
  n.drain(p, flat, pointsOf);
  n.step(DMG.totalGap + 0.1);
  assert.equal(p.dmgN, 0);
  assert.equal(n.count(), 0);
  assert.equal(n.totals, 0);
  assert.equal(n.label(0, 0, 0, WORD.chain), -1);
  assert.equal(n.hurt(0, 0, 0, 9), -1);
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

test('it arcs (up, over the top, a little back), flies sideways, pops then settles, and fades', () => {
  assert.equal(arcAt(0), 0);
  assert.ok(arcAt(0.8) > arcAt(1) && arcAt(1) > 0.7, 'over the top and a little back down');
  assert.ok(arcAt(0.3) > 0.45, 'fast at first');
  assert.equal(driftAt(0), 0); assert.equal(driftAt(1), 1); assert.ok(driftAt(0.5) > 0.7);
  assert.ok(popAt(DMG.pop) > 1.3);
  assert.equal(popAt(DMG.life / 2), 1);
  assert.equal(alphaAt(0), 1);
  assert.ok(alphaAt(1 - DMG.fadeShare / 2) > 0.4 && alphaAt(1 - DMG.fadeShare / 2) < 0.6);
  assert.equal(alphaAt(1), 0);
});
