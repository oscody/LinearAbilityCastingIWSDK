// Phase 12 E5: the boss's attacks (devlog/Phase_12_Enemies/Plan.md).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const { ImpPool } = await import('../src/imps/ImpPool.js');
const { stepImps } = await import('../src/imps/impWalk.js');
const { hurtImp } = await import('../src/imps/impHits.js');
const { impAttacks } = await import('../src/game/gameRules.js');
const { IMPS } = await import('../src/imps/impSettings.js');
const { Walls } = await import('../src/imps/iceWalls.js');
const { GAME } = await import('../src/game/gameSettings.js');
const { Waves } = await import('../src/game/waveRules.js');
const { KIND } = await import('../src/enemies/enemyKinds.js');
const { BOSS, Bolts, ATK_NONE, ATK_SLAM, ATK_BARRAGE, ATK_CHARGE, stepBoss, warnTime, isAngry } = await import('../src/enemies/bossAttacks.js');

const DT = 1 / 60;
const NO_OBS = new Float32Array(0);

/** A boss at (0, z) about to attack (its turn picks charge on even, barrage on odd). */
function boss(z, turn = 0, hp = 1000) {
  const p = new ImpPool(4);
  const i = p.spawn(0, z, Math.PI, hp, 1.5, KIND.boss);
  p.atkCd[i] = 0;
  p.atkTurn[i] = turn;
  return { p, i, b: new Bolts() };
}

/** Run until boss i's attack ends; `you(t)` gives where you stand at time t. */
function run(p, b, i, you, walls = null, max = 6) {
  let t = 0, started = false;
  while (t < max) {
    const [hx, hz] = you(t);
    stepBoss(p, b, DT, hx, hz, walls);
    t += DT;
    if (p.atk[i]) started = true;
    else if (started && b.count === 0) break;
  }
  return t;
}

test('close: it slams; standing in the ring you are hit, stepping out you are not', () => {
  for (const [dodge, want] of [[false, 1], [true, 0]]) {
    const { p, i, b } = boss(2);
    // Out of the 3.5 m ring: step back 2 m over 0.6 s, once it starts.
    run(p, b, i, (t) => [0, dodge ? -Math.min(2, t * 3.4) : 0]);
    assert.equal(p.bossAttacks, 1);
    assert.equal(p.landHits, want, dodge ? 'stepped out' : 'stood');
    if (want) assert.equal(p.landDamage, BOSS.slam.damage);
  }
});

test('the slam waits its full warning before it lands', () => {
  const { p, i, b } = boss(2);
  stepBoss(p, b, DT, 0, 0);
  assert.equal(p.atk[i], ATK_SLAM);
  let t = 0;
  while (p.atk[i]) { stepBoss(p, b, DT, 0, 0); t += DT; }
  assert.ok(Math.abs(t - BOSS.slam.warn) < 0.05, `landed after ${t.toFixed(2)} s`);
});

test('further off: a fan of bolts; the middle one hits you, a sidestep goes between', () => {
  for (const [dodge, want] of [[false, 1], [true, 0]]) {
    const { p, i, b } = boss(8, 1);
    stepBoss(p, b, DT, 0, 0);
    assert.equal(p.atk[i], ATK_BARRAGE);
    const warn = warnTime(p, i, ATK_BARRAGE);
    run(p, b, i, (t) => [dodge && t > warn ? Math.min(1.1, (t - warn) * 3) : 0, 0]);
    assert.equal(b.fired, BOSS.barrage.count);
    assert.equal(b.hits, want, dodge ? 'sidestepped' : 'stood');
    assert.equal(p.landHits, want);
  }
});

test('ice stops the bolts', () => {
  const { p, i, b } = boss(8, 1);
  const w = new Walls();
  const s = w.claim();
  w.set(s, -4, 4, 4, 4, 0.6); // a fence across, between it and you
  run(p, b, i, () => [0, 0], w);
  assert.equal(b.hits, 0);
  assert.ok(b.blocked >= 3, `blocked ${b.blocked}`);
});

test('far off: it charges down a lane; standing in it you are hit, stepping aside you are not', () => {
  for (const [dodge, want] of [[false, 1], [true, 0]]) {
    const { p, i, b } = boss(10, 0);
    stepBoss(p, b, DT, 0, 0);
    assert.equal(p.atk[i], ATK_CHARGE);
    // Lane half-width is 1.1 + 0.35: step 2 m sideways during the warning.
    run(p, b, i, (t) => [dodge ? Math.min(2, t * 3) : 0, 0]);
    assert.equal(p.landHits, want, dodge ? 'stepped aside' : 'stood');
    assert.ok(p.z[i] < -1, `it ran past you to z ${p.z[i].toFixed(1)}`);
  }
});

test('a snare slows the charge to about a third', () => {
  const free = boss(10, 0), held = boss(10, 0);
  for (const s of [free, held]) stepBoss(s.p, s.b, DT, 0, 0);
  const warn = warnTime(free.p, free.i, ATK_CHARGE);
  for (let t = 0; t < warn + 0.3; t += DT) {
    held.p.root[held.i] = 1;
    stepBoss(free.p, free.b, DT, 0, 30);
    stepBoss(held.p, held.b, DT, 0, 30);
  }
  const ran = (s) => s.p.atkRun[s.i];
  assert.ok(ran(held) > 0 && ran(held) < ran(free) * 0.45, `snared ${ran(held).toFixed(2)} vs ${ran(free).toFixed(2)}`);
});

test('the charge crashes through ice', () => {
  const { p, i, b } = boss(10, 0);
  const w = new Walls();
  const s = w.claim();
  w.set(s, -4, 5, 4, 5, 0.6);
  run(p, b, i, () => [3, 0], w);
  assert.equal(w.smashes, 1);
});

test('angry at half health: shorter warnings, more bolts, sooner again', () => {
  const { p, i, b } = boss(8, 1, 1000);
  const calm = warnTime(p, i, ATK_SLAM);
  hurtImp(p, i, { damage: 501 }, 0, 0);
  assert.ok(isAngry(p, i));
  assert.ok(warnTime(p, i, ATK_SLAM) < calm * 0.8);
  stepBoss(p, b, DT, 5, 0);
  while (p.atk[i]) stepBoss(p, b, DT, 5, 0);
  assert.equal(b.fired, BOSS.barrage.angryCount);
  assert.ok(Math.abs(p.atkCd[i] - BOSS.every * BOSS.angryEvery) < 0.05, `next in ${p.atkCd[i]}`);
});

test('attacking, it neither walks nor swings', () => {
  const { p, i, b } = boss(2);
  stepBoss(p, b, DT, 0, 0);
  const z = p.z[i];
  for (let t = 0; t < 0.5; t += DT) {
    stepImps(p, DT, 0, 0, NO_OBS, IMPS);
    impAttacks(p, DT, 0, 0, GAME.impReach, GAME.impAttackEvery, GAME.dodge);
  }
  assert.equal(p.z[i], z);
  assert.equal(p.windup[i], 0);
});

test('killing it counts, and ends its attack', () => {
  const { p, i, b } = boss(2);
  stepBoss(p, b, DT, 0, 0);
  hurtImp(p, i, { damage: 5000 }, 0, 0);
  assert.equal(p.bossKills, 1);
  assert.equal(p.atk[i], ATK_NONE);
});

test('every 3rd wave the boss walks in first, with half the others', () => {
  const c = { ...GAME, startWave: 1, firstWaveExtras: [], bruiserFrom: 0, stalkerFrom: 0, waveBurst: 1 };
  const v = new Waves(c);
  const firsts = [];
  for (let w = 1; w <= 6; w++) {
    const got = [];
    while (v.wave < w || v.onBreak) v.step(0.5, 0, (k) => (got.push(k), true));
    while (v.queue.length) v.step(0.5, 1, (k) => (got.push(k), true));
    firsts.push(got[0]);
    if (w === 3) assert.equal(got.length, 1 + Math.round((c.waveBase + c.wavePerWave * 3) * c.bossWaveShare));
    v.step(0.1, 0, () => true); // cleared
  }
  assert.deepEqual(firsts, ['imp', 'imp', 'boss', 'imp', 'imp', 'boss']);
});
