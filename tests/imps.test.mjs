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
    assert.ok(d <= IMPS.stopDistance + 0.05 && d >= IMPS.personalSpace - 1e-3, `gate ${g}: ${d.toFixed(2)} m after ${t.toFixed(1)} s`);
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
    assert.ok(r >= IMPS.personalSpace - 1e-3, 'not in the player');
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

// Pass I3: hits, damage, slow, root, death, respawn.
const { hitLine, hitCircle, hitRing, hurtImp, nearestImps, DEATH_TIME } = await import('../src/imps/impHits.js');
function row(xs, z = 0, extra = 0) { const p = new ImpPool(xs.length + extra); for (const x of xs) p.spawn(x, z, 0, 100); return p; }

test('a line hits what its width covers, counting the body', () => {
  const R = IMPS.radius;
  // Along +x from the origin, 10 m long, 0.5 m either side.
  const p = row([-0.5, 3, 9.9, 10 + R + 0.05], 0, 2);
  p.spawn(5, 0.5 + R - 0.01, 0, 100); // body just touches the edge
  p.spawn(5, 0.5 + R + 0.05, 0, 100); // just clear
  const n = hitLine(p, 0, 0, 1, 0, 10, 0.5, { damage: 10 });
  assert.equal(n, 3);
  assert.deepEqual([...p.hp], [100, 90, 90, 100, 90, 100]);
});

test('circles and rings', () => {
  const p = row([0, 2, 3.2, 5]);
  assert.equal(hitCircle(p, 0, 0, 3, { damage: 1 }), 3); // 0, 2, 3.2 (body reaches 2.95)
  assert.equal(hitRing(p, 0, 0, 2.5, 4, { damage: 1 }), 1); // only 3.2: 2 is inner - R = 2.25 away... 2 < 2.25
  assert.deepEqual([...p.hp], [99, 99, 98, 100]);
});

test('slow and root keep the longest; knock pushes away; flash set', () => {
  const p = row([2]);
  hurtImp(p, 0, { damage: 1, slow: 2, root: 1 }, 1, 0);
  hurtImp(p, 0, { damage: 1, slow: 1, root: 3 }, 1, 0);
  assert.deepEqual([p.slow[0], p.root[0]], [2, 3]);
  assert.ok(p.flash[0] > 0);
  hitCircle(p, 0, 0, 5, { damage: 1, knock: 1.5 });
  assert.ok(Math.abs(p.x[0] - 3.5) < 1e-5, 'pushed 1.5 m outward');
});

test('a kill counts once, the imp pops, then its slot frees and a new imp can walk in', () => {
  const p = row([1]);
  assert.equal(hurtImp(p, 0, { damage: 60 }, 0, 0), false);
  assert.equal(hurtImp(p, 0, { damage: 60 }, 0, 0), true);
  assert.equal(hurtImp(p, 0, { damage: 60 }, 0, 0), false, 'dying imps take no more hits');
  assert.equal(hitCircle(p, 1, 0, 2, { damage: 1 }), 0);
  assert.equal(p.kills, 1);
  assert.equal(p.count, 1, 'still there during the pop');
  for (let t = 0; t < DEATH_TIME + 0.05; t += DT) stepImps(p, DT, 0, 0, new Float32Array(0), IMPS);
  assert.equal(p.count, 0);
  assert.equal(p.spawn(5, 5, 0, 100), 0);
  assert.equal(p.hp[0], 100);
});

test('nearestImps: closest first, within range, skipping', () => {
  const p = row([1, 4, 2, 9]);
  const out = new Int32Array(4);
  const skip = new Uint8Array(4); skip[2] = 1;
  assert.deepEqual([...out.slice(0, nearestImps(p, 0, 0, 5, 3, null, out))], [0, 2, 1]);
  assert.deepEqual([...out.slice(0, nearestImps(p, 0, 0, 5, 3, skip, out))], [0, 1]);
});

test('a fast shard step can not skip past an imp (impOnSegment)', async () => {
  const { impOnSegment } = await import('../src/imps/impHits.js');
  const p = row([3, 5]);
  const t = new Float32Array(1);
  // 4 m in one step at waist height: hits the nearer imp, at its body's edge.
  assert.equal(impOnSegment(p, 0, 0.5, 0, 6, 0.5, 0, 0.05, t), 0);
  assert.ok(Math.abs(t[0] * 6 - (3 - IMPS.radius - 0.05)) < 1e-4);
  // Overhead: no hit.
  assert.equal(impOnSegment(p, 0, 2, 0, 6, 2, 0, 0.05, t), -1);
  // Passing 0.4 m to the side: no hit.
  assert.equal(impOnSegment(p, 0, 0.5, 0.4, 6, 0.5, 0.4, 0.05, t), -1);
});

test('I5 spam: every hit shape thrown at 60 walking imps for 40 s stays sane', async () => {
  const H = await import('../src/imps/impHits.js');
  const { FrontHits, impField } = await import('../src/imps/impField.js');
  const p = new ImpPool(IMPS.max);
  impField.pool = p;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const front = new FrontHits();
  const near = new Int32Array(4);
  let deaths = 0, spawned = 0, t = 0, frontAt = 0;
  for (let f = 0; f < 40 * 72; f++, t += DT) {
    // Keep 60 alive, entering from the gates.
    let alive = 0;
    for (let i = 0; i < p.max; i++) alive += p.alive[i];
    if (alive < 60) {
      const g = GATES[Math.floor(rnd() * GATES.length)];
      const [x, z] = compassToXZ(g.angle, IMPS.spawnRadius);
      if (p.spawn(x, z, g.angle + Math.PI, IMPS.health) >= 0) spawned++;
    }
    const before = p.kills;
    // A random spell every 0.25 s, aimed from the player down a random line.
    if (f % 18 === 0) {
      const a = rnd() * Math.PI * 2, dx = Math.sin(a), dz = -Math.cos(a), r = 3 + rnd() * 12;
      const e = { damage: 20 + rnd() * 80, slow: rnd() * 3, root: rnd() < 0.2 ? 1 : 0, knock: rnd() * 1.6 };
      switch (f / 18 % 6) {
        case 0: H.hitLine(p, 0, 0, dx, dz, r, 0.3 + rnd(), e); break;
        case 1: H.hitCircle(p, dx * r, dz * r, 0.5 + rnd() * 3, e); break;
        case 2: H.hitRing(p, dx * r, dz * r, 2, 4.5, e); break;
        case 3: H.hitCone(p, 0, 0, dx, dz, r, 0.4, e); break;
        case 4: { const i = H.impOnSegment(p, 0, 1, 0, dx * r, 0.3, dz * r, 0.05); if (i >= 0) H.hurtImp(p, i, e, dx, dz); break; }
        case 5: { const n = H.nearestImps(p, dx * r, dz * r, 5.2, 4, null, near); for (let k = 0; k < n; k++) H.hurtImp(p, near[k], e, dx, dz); break; }
      }
      front.reset(); frontAt = 0;
    }
    // A front sweeping out along +x the whole time.
    frontAt += 26 * DT;
    front.sweep(0, 0, 1, 0, frontAt, 1.5, { damage: 5 });
    deaths += p.kills - before;
    stepImps(p, DT, 0, 0, OBS, IMPS);
    for (let i = 0; i < p.max; i++) {
      if (!p.alive[i]) continue;
      assert.ok(Number.isFinite(p.x[i]) && Number.isFinite(p.z[i]) && Number.isFinite(p.hp[i]), `imp ${i} NaN at ${t.toFixed(2)} s`);
      assert.ok(Math.hypot(p.x[i], p.z[i]) <= IMPS.wallRadius + 0.01, `imp ${i} out past the wall`);
      assert.ok(Math.hypot(p.x[i], p.z[i]) >= IMPS.personalSpace - 0.01, `imp ${i} inside the player`);
      assert.ok(p.hp[i] >= 0 && p.slow[i] >= 0 && p.root[i] >= 0 && p.dying[i] >= 0);
    }
  }
  impField.pool = null;
  let alive = 0;
  for (let i = 0; i < p.max; i++) alive += p.alive[i];
  assert.equal(p.kills, deaths);
  assert.ok(deaths > 100, `only ${deaths} kills`);
  // Every imp ever made is alive, dying, or was killed and freed.
  assert.equal(spawned, alive + deaths - [...p.dying].filter((d, i) => p.alive[i] && d > 0).length);
});

// Phase 11 G6: snare combo.
test('snare combo: another spell on a held imp does ×1.75 and bursts; the snare\'s own ticks don\'t', () => {
  const p = row([2]);
  // The snare's tick roots it: plain damage, quiet (no hit counted), no combo.
  hurtImp(p, 0, { damage: 5, root: 0.75, tick: true }, 0, 0);
  assert.equal(p.hp[0], 95);
  assert.equal(p.hits, 0, 'snare ticks are not hits (no hit sound 4×/s)');
  assert.equal(p.combos, 0);
  // Another tick while held: still no combo.
  hurtImp(p, 0, { damage: 5, root: 0.75, tick: true }, 0, 0);
  assert.equal(p.hp[0], 90);
  // A beam hit on the held imp: 20 × 1.75 = 35.
  hurtImp(p, 0, { damage: 20 }, 0, 0);
  assert.equal(p.hp[0], 55);
  assert.equal(p.combos, 1);
  assert.equal(p.hits, 1);
  assert.ok(p.combo[0] > 0 && p.combo[0] <= IMPS.comboTime);
  // Once the hold runs out, back to plain damage.
  p.root[0] = 0;
  hurtImp(p, 0, { damage: 20 }, 0, 0);
  assert.equal(p.hp[0], 35);
  assert.equal(p.combos, 1);
});
