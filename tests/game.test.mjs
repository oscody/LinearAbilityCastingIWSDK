// Phase 11 G2: imps hit you (devlog/Phase_11_Game/Plan.md).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const { ImpPool } = await import('../src/imps/ImpPool.js');
const { GAME } = await import('../src/game/gameSettings.js');
/** The wave rules as Phase 11 had them: imps only (no Phase 12 kinds). */
const NO_EXTRAS = { ...GAME, startWave: 1, firstWaveExtras: [], bruiserFrom: 0, stalkerFrom: 0 };
const { impAttacks, takeHits } = await import('../src/game/gameRules.js');

const DT = 1 / 72;

function crowd(offsets) {
  const p = new ImpPool(16);
  for (const [x, z] of offsets) p.spawn(x, z, 0, 100);
  return p;
}

/** Stand at the origin for `t` seconds; return your health and when you died. */
function standIn(p, t) {
  const you = { health: GAME.maxHealth, safe: 0 };
  let hurt = 0, diedAt = -1, lastHurt = -1, minGap = Infinity;
  for (let s = 0; s < t; s += DT) {
    const hits = impAttacks(p, DT, 0, 0, GAME.impReach, GAME.impAttackEvery);
    if (takeHits(you, hits, DT, GAME)) {
      hurt++;
      if (lastHurt >= 0) minGap = Math.min(minGap, s - lastHurt);
      lastHurt = s;
    }
    if (you.health <= 0 && diedAt < 0) diedAt = s;
  }
  return { health: you.health, hurt, diedAt, minGap };
}

test('one imp beside you hits about every 0.85 s for 9', () => {
  // slot 0 swings at 0.82 × 0.85 = 0.70 s: hits at 0, 0.70, 1.39, 2.09, 2.79
  const r = standIn(crowd([[0.9, 0]]), 3);
  assert.equal(r.hurt, 5);
  assert.equal(r.health, GAME.maxHealth - 5 * GAME.impDamage);
});

test('swing rhythms average 0.85 s and differ between slots', async () => {
  const p = new ImpPool(64);
  for (let i = 0; i < 64; i++) p.spawn(0.9, 0, 0, 100);
  impAttacks(p, DT, 0, 0, GAME.impReach, GAME.impAttackEvery);
  const v = Array.from(p.attackCd);
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  assert.ok(Math.abs(mean - GAME.impAttackEvery) < 0.02, `mean ${mean.toFixed(3)}`);
  assert.ok(Math.min(...v) >= 0.82 * GAME.impAttackEvery - 1e-6 && Math.max(...v) <= 1.18 * GAME.impAttackEvery + 1e-6);
  assert.ok(new Set(v.slice(0, 8).map((x) => x.toFixed(3))).size === 8, 'the first 8 slots all differ');
});

test('8 imps arriving together kill you faster than 1 does', () => {
  const ring = [];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ring.push([Math.cos(a) * 0.9, Math.sin(a) * 0.9]); }
  const eight = standIn(crowd(ring), 20).diedAt;
  // One average imp: 11 swings of 0.85 s after the first = 9.35 s.
  const one = (Math.ceil(GAME.maxHealth / GAME.impDamage) - 1) * GAME.impAttackEvery;
  assert.ok(eight < one * 0.75, `8 imps ${eight.toFixed(1)} s, an average imp ${one.toFixed(1)} s`);
});

test('imps out of reach, and dying imps, do not hit', () => {
  const p = crowd([[1.5, 0], [0, 0.9]]);
  p.dying[1] = 0.2;
  assert.equal(standIn(p, 3).hurt, 0);
});

test('a crowd can never hurt you more than once per safe window', () => {
  const ring = [];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; ring.push([Math.cos(a) * 0.9, Math.sin(a) * 0.9]); }
  const p = crowd(ring);
  for (let i = 0; i < 10; i++) p.attackCd[i] = i * 0.09; // out of step, the worst case
  const r = standIn(p, 20);
  assert.ok(r.minGap >= GAME.safeWindow - DT, `two hurts ${r.minGap.toFixed(3)} s apart`);
  // 100 health / 9 = 12 hurts. At most one per safe window, so not sooner
  // than 11 windows; a crowd is never slower than one imp (one per 0.85 s).
  // Hits that land inside the window are wasted (that imp's timer restarts),
  // so the gaps are often longer than the window.
  const hurtsToDie = Math.ceil(GAME.maxHealth / GAME.impDamage);
  assert.ok(r.diedAt >= (hurtsToDie - 1) * GAME.safeWindow - 0.01, `died at ${r.diedAt.toFixed(2)} s`);
  assert.ok(r.diedAt <= (hurtsToDie - 1) * GAME.impAttackEvery + 0.01, `died at ${r.diedAt.toFixed(2)} s`);
  assert.equal(r.health, 0);
});

test('a new imp hits as soon as it reaches you; its timer resets on spawn', () => {
  const p = crowd([[0.9, 0]]);
  p.attackCd[0] = 0.5;
  p.kill(0);
  p._next = 0; // reuse the same slot
  assert.equal(p.spawn(0.9, 0, 0, 100), 0);
  assert.equal(p.attackCd[0], 0);
  assert.equal(impAttacks(p, DT, 0, 0, GAME.impReach, GAME.impAttackEvery), 1);
});

test('settings: imps stand within reach of you', async () => {
  const { IMPS } = await import('../src/imps/impSettings.js');
  assert.ok(IMPS.stopDistance < GAME.impReach, 'an imp that has walked up to you can hit you');
});

// G3 waves.
const { Waves, waveSize, spawnGap, impHealth, impSpeed } = await import('../src/game/waveRules.js');

test('wave numbers follow the donor', () => {
  assert.deepEqual([1, 2, 5].map((w) => waveSize(w, GAME)), [10, 14, 26]);
  assert.ok(Math.abs(spawnGap(1, GAME) - 0.98) < 1e-9);
  assert.equal(spawnGap(20, GAME), GAME.spawnGapMin);
  assert.equal(impHealth(1, GAME), 100);
  assert.ok(Math.abs(impHealth(5, GAME) - 146) < 1e-9);
  assert.equal(impSpeed(1, GAME), 2.2);
});

test('imps never get faster than you (5 m/s), in any wave', () => {
  for (let w = 1; w <= 100; w++) assert.ok(impSpeed(w, GAME) <= GAME.speedMax && GAME.speedMax < 5);
});

test('a wave: break, a burst of 4, the rest one at a time, then a break with health back, then the next', () => {
  const v = new Waves(NO_EXTRAS);
  let alive = 0, spawned = [], t = 0;
  const spawn = (kind, hp, speed) => { spawned.push({ t, kind, hp, speed }); alive++; return true; };
  const events = [];
  const run = (secs) => { for (let s = 0; s < secs; s += DT) { t += DT; const e = v.step(DT, alive, spawn); if (e) events.push([e, +t.toFixed(2), v.wave]); } };
  run(GAME.firstBreak - 0.1);
  assert.equal(spawned.length, 0, 'nobody during the first break');
  run(0.2);
  assert.deepEqual(events[0].slice(0, 1).concat(events[0][2]), ['wave', 1]);
  assert.equal(spawned.length, GAME.waveBurst, 'the burst');
  run(15);
  assert.equal(spawned.length, waveSize(1, GAME), 'the whole wave walked in');
  const gaps = spawned.slice(GAME.waveBurst).map((x, i, a) => i ? x.t - a[i - 1].t : null).slice(1);
  for (const g of gaps) assert.ok(Math.abs(g - spawnGap(1, GAME)) < 2 * DT, `gap ${g}`);
  assert.equal(events.length, 1, 'not cleared while imps are alive');
  alive = 0;
  run(DT * 2);
  assert.equal(events[1][0], 'cleared');
  assert.ok(v.onBreak);
  run(GAME.breakTime + 0.1);
  assert.deepEqual([events[2][0], events[2][2]], ['wave', 2]);
  assert.ok(Math.abs(spawned.at(-1).hp - impHealth(2, GAME)) < 1e-9 && spawned.at(-1).speed === impSpeed(2, GAME));
  run(20);
  assert.equal(spawned.length, waveSize(1, GAME) + waveSize(2, GAME));
});

test('startWave: the first wave is that one, and again after a reset', () => {
  const v = new Waves({ ...NO_EXTRAS, startWave: 5 });
  for (let n = 0; n < 2; n++) {
    assert.ok(v.onBreak);
    assert.equal(v.step(GAME.firstBreak + 0.01, 0, () => true), 'wave');
    assert.equal(v.wave, 5);
    v.reset();
  }
});

test('a full pool makes the wave wait, not lose imps', () => {
  const v = new Waves(NO_EXTRAS);
  let room = 2, spawned = 0;
  const spawn = () => { if (room <= 0) return false; room--; spawned++; return true; };
  for (let s = 0; s < GAME.firstBreak + 10; s += DT) v.step(DT, 99, spawn);
  assert.equal(spawned, 2);
  assert.equal(v.queue.length, waveSize(1, GAME) - 2);
  room = 100;
  for (let s = 0; s < 15; s += DT) v.step(DT, 99, spawn);
  assert.equal(spawned, waveSize(1, GAME));
});

test('the real game: wave 1 is imps only; `firstWaveExtras` can still lead it for a test', () => {
  let v = new Waves({ ...GAME, startWave: 1 });
  let kinds = [];
  v.step(GAME.firstBreak + 0.01, 0, (kind) => { kinds.push(kind); return true; });
  assert.ok([...kinds, ...v.queue].every((k) => k === 'imp'));
  assert.equal(kinds.length + v.queue.length, waveSize(1, GAME));
  v = new Waves({ ...GAME, startWave: 1, firstWaveExtras: ['stalker', 'bruiser'] });
  kinds = [];
  v.step(GAME.firstBreak + 0.01, 0, (kind) => { kinds.push(kind); return true; });
  assert.deepEqual(kinds.slice(0, 3), ['stalker', 'bruiser', 'imp']);
});

test('Phase 12 E3: bruisers from wave 2, spread through the wave, never in the opening burst', () => {
  const c = { ...GAME, startWave: 1, firstWaveExtras: [], stalkerFrom: 0 };
  const v = new Waves(c);
  const run = () => {
    const kinds = [];
    v.step(10, 0, (k) => { kinds.push(k); return true; });
    for (let t = 0; t < 200 && v.queue.length; t += 0.1) v.step(0.1, 1, (k) => { kinds.push(k); return true; });
    v.step(0.1, 0, () => true); // cleared
    return kinds;
  };
  assert.equal(run().filter((k) => k === 'bruiser').length, 0, 'wave 1');
  const w2 = run();
  assert.equal(w2.filter((k) => k === 'bruiser').length, 1, 'wave 2');
  assert.ok(w2.slice(0, GAME.waveBurst).every((k) => k === 'imp'));
  run();
  const w4 = run();
  assert.equal(w4.filter((k) => k === 'bruiser').length, 2, 'wave 4');
});

test('high ground is no safe spot: enemies reach further up at a player standing on it', async () => {
  const { reachAt } = await import('../src/game/gameRules.js');
  assert.equal(reachAt(0, GAME), GAME.impReach);
  assert.equal(reachAt(0.2, GAME), GAME.impReach, 'a kerb is not high ground');
  // A ruin platform: imps stop at its 2.3 m footprint, so about 2.5 m from its middle.
  assert.ok(reachAt(0.9, GAME) >= 2.6);
});

// Review 2026-12-19: the gates and the back of the wall were safe spots.
test('a player past the enemies\' line is still hit by the ones crowding it', async () => {
  const { meleeSpot } = await import('../src/game/gameRules.js');
  const { IMPS } = await import('../src/imps/impSettings.js');
  const { stepImps } = await import('../src/imps/impWalk.js');
  const limit = IMPS.wallRadius + GAME.wallReach;
  const spot = [0, 0];

  // Inside the line nothing changes.
  assert.deepEqual(meleeSpot(3, -4, limit, spot), [3, -4]);
  assert.deepEqual(meleeSpot(0, 0, limit, spot), [0, 0]);
  // Past it, the spot is pulled straight back toward the centre.
  meleeSpot(0, -31, limit, spot);
  assert.ok(Math.abs(spot[0]) < 1e-9 && Math.abs(spot[1] + limit) < 1e-9);

  for (const [hx, hz] of [[0, -28.6], [0, -29.5], [0, -31], [22, -22]]) {
    const p = new ImpPool(16);
    p.spawn(hx * 0.8, hz * 0.8, 0, 100);
    const you = { health: GAME.maxHealth, safe: 0 };
    let raw = 0, fixed = 0;
    for (let s = 0; s < 20; s += DT) {
      stepImps(p, DT, hx, hz, [], IMPS, null);
      assert.ok(Math.hypot(p.x[0], p.z[0]) <= IMPS.wallRadius + 1e-3, 'the imp stays inside its line');
      // What the game did before: measure from the real head.
      const d = Math.hypot(p.x[0] - hx, p.z[0] - hz);
      if (d <= GAME.impReach) raw++;
      meleeSpot(hx, hz, limit, spot);
      const hits = impAttacks(p, DT, spot[0], spot[1], GAME.impReach, GAME.impAttackEvery);
      if (takeHits(you, hits, DT, GAME, p.hitDamage)) fixed++;
    }
    assert.equal(raw, 0, `at ${Math.hypot(hx, hz).toFixed(1)} m the imp could not reach the real head`);
    assert.ok(fixed >= 5, `at ${Math.hypot(hx, hz).toFixed(1)} m the player took ${fixed} hits in 20 s`);
  }
});
