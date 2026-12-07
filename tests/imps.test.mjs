// Phase 10 imps (devlog/Phase_10_Imps/Plan.md).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const { ImpPool } = await import('../src/imps/ImpPool.js');
const { IMPS } = await import('../src/imps/impSettings.js');

test('the pool fills, refuses when full, and reuses freed slots', () => {
  const p = new ImpPool(3);
  assert.deepEqual([p.spawn(0, 0, 0, 100), p.spawn(1, 0, 0, 100), p.spawn(2, 0, 0, 100)], [0, 1, 2]);
  assert.equal(p.spawn(3, 0, 0, 100), -1);
  assert.equal(p.count, 3);
  assert.equal(p.kill(1), true);
  assert.equal(p.kill(1), false);
  assert.equal(p.count, 2);
  assert.equal(p.spawn(4, 0, 0, 100), 1);
  assert.equal(p.x[1], 4);
  assert.equal(p.slow[1], 0);
});

test('a spawn resets the slot', () => {
  const p = new ImpPool(1);
  const i = p.spawn(0, 0, 0, 100);
  p.slow[i] = 2; p.root[i] = 1; p.flash[i] = 1; p.age[i] = 9; p.hp[i] = 5;
  p.kill(i);
  p.spawn(0, 0, 0, 100);
  assert.deepEqual([p.slow[i], p.root[i], p.flash[i], p.age[i], p.hp[i]], [0, 0, 0, 0, 100]);
});

test('imp settings are sane', () => {
  assert.ok(IMPS.max >= 60, 'room for the 60-imp test');
  assert.ok(IMPS.height > 2 * IMPS.radius);
  assert.ok(IMPS.spawnRadius < 29.5 - 0.6, 'spawn inside the courtyard wall');
});

// Pass I2: walking, run in node on the real arena layout.
const { buildObstacles, stepImps } = await import('../src/imps/impWalk.js');
const { arenaLayout, BRAZIER, GATES, GATE_HALF_WIDTH, compassToXZ } = await import('../src/arena/layout.ts');
const OBS = buildObstacles(arenaLayout(), BRAZIER.footprint);
const DT = 1 / 72;

function seeded(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
function spawnAtGate(p, g, side) {
  const [cx, cz] = compassToXZ(GATES[g].angle, IMPS.spawnRadius);
  const x = cx + Math.cos(GATES[g].angle) * side, z = cz + Math.sin(GATES[g].angle) * side;
  return p.spawn(x, z, Math.atan2(-x, -z), IMPS.health);
}
function deepestInObstacle(p) {
  let worst = 0;
  for (let i = 0; i < p.max; i++) {
    if (!p.alive[i]) continue;
    for (let k = 0; k < OBS.length / 3; k++) {
      const inside = OBS[k * 3 + 2] + IMPS.radius - Math.hypot(p.x[i] - OBS[k * 3], p.z[i] - OBS[k * 3 + 1]);
      worst = Math.max(worst, inside);
    }
  }
  return worst;
}

test('the arena gives the walkers obstacles (pillars, cover, posts, rubble, braziers)', () => {
  assert.ok(OBS.length / 3 > 20, `${OBS.length / 3} obstacles`);
});

test('one imp from each gate reaches the player and stops at stopDistance', () => {
  for (let g = 0; g < GATES.length; g++) {
    const p = new ImpPool(1);
    spawnAtGate(p, g, 0);
    let t = 0;
    while (t < 20 && Math.hypot(p.x[0], p.z[0]) > IMPS.stopDistance + 0.05) { stepImps(p, DT, 0, 0, OBS, IMPS); t += DT; }
    const d = Math.hypot(p.x[0], p.z[0]);
    assert.ok(d <= IMPS.stopDistance + 0.05 && d >= IMPS.stopDistance * 0.9 - 1e-3, `gate ${g}: ${d.toFixed(2)} m after ${t.toFixed(1)} s`);
    assert.ok(t < 26.5 / IMPS.speed * 1.4, `gate ${g} took ${t.toFixed(1)} s`);
  }
});

test('an imp walking at a cover pillar goes round it', () => {
  const cover = arenaLayout().cover[0];
  const p = new ImpPool(1);
  // Start 4 m behind the pillar on the line to the player.
  const d = Math.hypot(cover.x, cover.z);
  p.spawn(cover.x * (d + 4) / d, cover.z * (d + 4) / d, 0, 100);
  let worst = 0;
  for (let t = 0; t < 20; t += DT) { stepImps(p, DT, 0, 0, OBS, IMPS); worst = Math.max(worst, deepestInObstacle(p)); }
  assert.ok(Math.hypot(p.x[0], p.z[0]) < IMPS.stopDistance + 0.1, 'got past it');
  assert.ok(worst < 0.02, `was ${worst.toFixed(3)} m inside an obstacle`);
});

test('60 imps from all gates: never in a pillar, inside the wall, apart, and they arrive', () => {
  const rnd = seeded(7);
  const p = new ImpPool(IMPS.max);
  let worst = 0, timer = 0;
  for (let t = 0; t < 35; t += DT) {
    timer -= DT;
    if (p.count < 60 && timer <= 0) { spawnAtGate(p, (rnd() * 4) | 0, (rnd() * 2 - 1) * (GATE_HALF_WIDTH - 0.6)); timer = IMPS.spawnEvery; }
    stepImps(p, DT, 0, 0, OBS, IMPS);
    if ((t * 72 | 0) % 10 === 0) worst = Math.max(worst, deepestInObstacle(p));
  }
  assert.equal(p.count, 60);
  assert.ok(worst < 0.05, `deepest in a pillar ${worst.toFixed(3)} m`);
  let closest = Infinity, far = 0, mean = 0;
  for (let i = 0; i < 60; i++) {
    const r = Math.hypot(p.x[i], p.z[i]);
    assert.ok(r <= IMPS.wallRadius + 1e-3, 'inside the wall');
    assert.ok(r >= IMPS.stopDistance * 0.9 - 1e-3, 'not in the player');
    far = Math.max(far, r); mean += r / 60;
    for (let j = i + 1; j < 60; j++) closest = Math.min(closest, Math.hypot(p.x[i] - p.x[j], p.z[i] - p.z[j]));
  }
  assert.ok(closest > 2 * IMPS.radius * 0.7, `two imps ${closest.toFixed(2)} m apart`);
  assert.ok(mean < 6, `crowd mean distance ${mean.toFixed(1)} m (they gather round the player)`);
});

test('slowed imps walk at slowFactor; rooted imps stand still', () => {
  const p = new ImpPool(2);
  p.spawn(0, 12, Math.PI, 100); p.spawn(3, 12, Math.PI, 100);
  p.slow[0] = 5; p.root[1] = 1.5;
  const x1 = p.x[1], z1 = p.z[1];
  for (let t = 0; t < 1; t += DT) stepImps(p, DT, 0, 0, OBS, IMPS);
  assert.ok(Math.abs(12 - p.z[0] - IMPS.speed * IMPS.slowFactor) < 0.15, `slowed walked ${(12 - p.z[0]).toFixed(2)} m`);
  assert.ok(Math.hypot(p.x[1] - x1, p.z[1] - z1) < 0.05, 'rooted stayed');
  assert.ok(Math.abs(p.root[1] - 0.5) < 0.02 && Math.abs(p.slow[0] - 4) < 0.02, 'timers count down');
});
