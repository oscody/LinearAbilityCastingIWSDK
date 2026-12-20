// Phase 18 arena extras: the mana crystals and rune tiles (rules, places, shapes).
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const {
  ArenaExtras, CRYSTAL, CRYSTAL_EFFECT, CRYSTAL_STATE, RUNE, RUNE_EFFECTS, RUNE_KIND, RUNE_STATE,
} = await import('../src/extras/arenaExtras.js');
const { crystalShard, runeTilePositions } = await import('../src/extras/extrasShapes.js');
const { CRYSTAL_SPOTS, RUNE_SPOTS, CRYSTAL_RING } = await import('../src/extras/extrasSpots.ts');
const { ImpPool } = await import('../src/imps/ImpPool.js');
const { Walls } = await import('../src/imps/iceWalls.js');
const { IMPS } = await import('../src/imps/impSettings.js');
const { arenaLayout, BRAZIER, COVER, gateClearance, GATE_HALF_WIDTH, RUIN } = await import('../src/arena/layout.ts');
const { STAIRS } = await import('../src/puzzles/stairsSpot.ts');
const { ICE_STEP } = await import('../src/puzzles/iceStep.js');

const DT = 1 / 60;
const run = (x, secs, pool = null, walls = null) => { for (let t = 0; t < secs; t += DT) x.step(DT, pool, walls); };
/** One crystal at the origin, one rune of each kind 20 m away either side. */
const small = () => new ArenaExtras([{ x: 0, z: 0 }], [{ x: 20, z: 0, kind: RUNE_KIND.frost }, { x: -20, z: 0, kind: RUNE_KIND.storm }]);

test('a shard into a grown crystal lights it; after the fuse it blasts enemies in reach, then regrows', () => {
  const x = small(), p = new ImpPool(4);
  const inside = p.spawn(CRYSTAL.blast - 0.5, 0, 0, IMPS.health);
  const outside = p.spawn(CRYSTAL.blast + 2, 0, 0, IMPS.health);
  assert.equal(x.shardAt(0.5, CRYSTAL.top + 0.5, 0), -1, 'over the top: flies past');
  assert.equal(x.shardAt(CRYSTAL.reach + 0.3, 1, 0), -1, 'wide: flies past');
  assert.equal(x.shardAt(0.5, 1, 0), 0);
  assert.equal(x.cState[0], CRYSTAL_STATE.lit);
  assert.equal(x.shardAt(0.5, 1, 0), -1, 'already lit: the next shard flies on');
  run(x, CRYSTAL.fuse * 0.5, p);
  assert.equal(x.blasts, 0, 'still on its fuse');
  assert.equal(p.hp[inside], IMPS.health);
  run(x, CRYSTAL.fuse, p);
  assert.equal(x.blasts, 1);
  assert.equal(x.cBlasts[0], 1);
  assert.ok(p.dying[inside] > 0, 'a plain imp in the blast dies');
  assert.equal(p.hp[outside], IMPS.health, 'out of reach: untouched');
  assert.equal(x.cState[0], CRYSTAL_STATE.broken);
  assert.equal(x.shardAt(0.5, 1, 0), -1, 'stumps: nothing to light');
  run(x, CRYSTAL.regrow * 0.5);
  assert.ok(x.grown(0) > 0.4 && x.grown(0) < 0.6);
  assert.equal(x.cState[0], CRYSTAL_STATE.broken);
  run(x, CRYSTAL.regrow * 0.5 + 0.1);
  assert.equal(x.cState[0], CRYSTAL_STATE.grown);
  assert.equal(x.regrows, 1);
  assert.equal(x.shardAt(0.5, 1, 0), 0, 'grown again: it lights');
});

test('a shard landing by a crystal lights it; landing far away does not', () => {
  const x = small();
  x.landedAt(CRYSTAL.floorReach + 0.4, 0);
  assert.equal(x.cState[0], CRYSTAL_STATE.grown);
  x.landedAt(CRYSTAL.floorReach - 0.2, 0);
  assert.equal(x.cState[0], CRYSTAL_STATE.lit);
});

test('the crystal blast shatters a frozen enemy', () => {
  const x = small(), p = new ImpPool(2);
  const i = p.spawn(2, 0, 0, 1000);
  p.freeze[i] = 3;
  x.light(0);
  run(x, CRYSTAL.fuse + 0.05, p);
  assert.equal(p.shatters, 1);
  assert.equal(p.hp[i], 1000 - CRYSTAL_EFFECT.damage * 2);
  assert.equal(p.freeze[i], 0);
});

test('a rune sleeps until ice wakes it, then the first enemy to step on it sets it off', () => {
  const x = small(), p = new ImpPool(4);
  const walker = p.spawn(20 + RUNE.radius + 3, 0, 0, 1000);
  run(x, 1, p);
  assert.equal(x.novas, 0, 'asleep: an enemy near it is safe');
  p.x[walker] = 20;
  run(x, 0.5, p);
  assert.equal(x.novas, 0, 'asleep: an enemy ON it is safe too');
  p.x[walker] = 20 + RUNE.radius + 3;
  x.landedAt(20 + RUNE.radius - 0.3, 0);
  assert.equal(x.rState[0], RUNE_STATE.armed);
  assert.equal(x.rState[1], RUNE_STATE.asleep, 'the other rune sleeps on');
  run(x, 2, p);
  assert.equal(x.novas, 0, 'awake, waiting');
  p.x[walker] = 20 + RUNE.radius + p.radius[walker] - 0.05; // its body just over the edge
  run(x, DT * 2, p);
  assert.equal(x.novas, 1);
  assert.equal(x.rNovas[0], 1);
  assert.equal(x.rState[0], RUNE_STATE.spent);
  assert.ok(p.freeze[walker] > 0, 'the frost rune froze it');
  assert.equal(p.hp[walker], 1000 - RUNE_EFFECTS[RUNE_KIND.frost].damage);
});

test('the storm rune hurts and throws enemies back, and shatters frozen ones', () => {
  const x = small(), p = new ImpPool(4);
  const a = p.spawn(-20 + 1, 0, 0, 1000), frozen = p.spawn(-20 - 1, 0, 0, 1000);
  p.freeze[frozen] = 3;
  x.arm(1);
  run(x, DT * 2, p);
  assert.equal(x.novas, 1);
  assert.equal(p.hp[a], 1000 - RUNE_EFFECTS[RUNE_KIND.storm].damage);
  assert.ok(p.x[a] > -20 + 1, 'thrown away from the middle');
  assert.equal(p.hp[frozen], 1000 - RUNE_EFFECTS[RUNE_KIND.storm].damage * 2);
  assert.equal(p.freeze[a], 0, 'storm does not freeze');
});

test('an awake rune nobody steps on goes back to sleep; a spent one fills again', () => {
  const x = small(), p = new ImpPool(2);
  x.arm(0);
  run(x, RUNE.armed - RUNE.fading + 1);
  assert.ok(x.armedLeft(0) < RUNE.fading && x.armedLeft(0) > 0);
  run(x, RUNE.fading);
  assert.equal(x.rState[0], RUNE_STATE.asleep, 'slept again, at no cost');
  assert.equal(x.arm(0), true, 'and can be woken at once');
  p.spawn(20, 0, 0, 1000);
  run(x, DT * 2, p);
  assert.equal(x.rState[0], RUNE_STATE.spent);
  assert.equal(x.arm(0), false, 'spent: ice does nothing');
  x.landedAt(20, 0);
  assert.equal(x.rState[0], RUNE_STATE.spent);
  run(x, RUNE.recharge * 0.5, p);
  assert.ok(x.charge(0) > 0.4 && x.charge(0) < 0.6);
  assert.equal(x.novas, 1, 'an enemy standing on a spent rune is safe');
  run(x, RUNE.recharge * 0.5 + 0.1, p);
  assert.equal(x.rState[0], RUNE_STATE.asleep);
  assert.equal(x.charge(0), 1);
});

test('a standing ice line lights a crystal and wakes a rune; a smashed one does neither', () => {
  for (const broken of [false, true]) {
    const x = small(), w = new Walls();
    const a = w.claim(); w.set(a, -3, 1, 3, 1, 1.2); // past the crystal, 1 m off its centre
    const b = w.claim(); w.set(b, 18, -4, 22, 4, 1.2); // across the frost rune
    if (broken) { w.smash(a); w.smash(b); }
    run(x, DT, null, w);
    assert.equal(x.cState[0], broken ? CRYSTAL_STATE.grown : CRYSTAL_STATE.lit);
    assert.equal(x.rState[0], broken ? RUNE_STATE.asleep : RUNE_STATE.armed);
    assert.equal(x.rState[1], RUNE_STATE.asleep);
  }
});

test('a blast wakes a rune it reaches and lights another crystal it reaches; a nova lights a crystal beside it', () => {
  const x = new ArenaExtras(
    [{ x: 0, z: 0 }, { x: CRYSTAL.blast + CRYSTAL.reach - 0.2, z: 0 }, { x: 60, z: 0 }],
    [{ x: 0, z: CRYSTAL.blast + RUNE.radius - 0.2, kind: RUNE_KIND.frost }, { x: 60 + RUNE.nova, z: 0, kind: RUNE_KIND.storm }],
  );
  x.light(0);
  run(x, CRYSTAL.fuse + DT);
  assert.equal(x.cState[1], CRYSTAL_STATE.lit, 'the chain');
  assert.equal(x.rState[0], RUNE_STATE.armed, 'the rune beside it woke');
  assert.equal(x.cState[2], CRYSTAL_STATE.grown, 'the far crystal did not');
  const p = new ImpPool(2);
  p.spawn(60 + RUNE.nova, 0, 0, 1000);
  x.arm(1);
  run(x, DT * 2, p);
  assert.equal(x.cState[2], CRYSTAL_STATE.lit, 'a nova lights the crystal beside it');
});

test('reset: every crystal grown, every rune asleep', () => {
  const x = small();
  x.light(0); run(x, CRYSTAL.fuse + DT); x.arm(0); x.arm(1);
  x.reset();
  assert.deepEqual([...x.cState], [CRYSTAL_STATE.grown]);
  assert.deepEqual([...x.rState], [RUNE_STATE.asleep, RUNE_STATE.asleep]);
  assert.equal(x.grown(0), 1);
});

test('nothing happens while paused (dt 0) and nothing breaks without enemies', () => {
  const x = small();
  x.light(0);
  for (let i = 0; i < 600; i++) x.step(0, null, null);
  assert.equal(x.cState[0], CRYSTAL_STATE.lit);
  x.arm(0);
  for (let i = 0; i < 600; i++) x.step(0, null, null);
  assert.equal(x.rState[0], RUNE_STATE.armed);
});

// --- Where they are ---------------------------------------------------------

test('the crystals grow on the outer cover pillars, never on the climb ring', () => {
  assert.notEqual(CRYSTAL_RING, COVER.climbRing);
  const { cover } = arenaLayout();
  assert.equal(CRYSTAL_SPOTS.length, COVER.rings[CRYSTAL_RING].angles.length);
  for (const c of CRYSTAL_SPOTS) {
    const pillar = cover.find((p) => Math.hypot(p.x - c.x, p.z - c.z) < 0.01);
    assert.ok(pillar, 'a cover pillar stands there');
    assert.ok(Math.hypot(c.x, c.z) > COVER.rings[COVER.climbRing].radius + CRYSTAL.blast, 'its blast stays off the climb pillars');
  }
  // No climb spot's ice marks light a crystal by accident.
  for (const spot of STAIRS.spots) {
    for (const m of [spot.step, spot.high]) {
      if (!m) continue;
      for (const c of CRYSTAL_SPOTS) assert.ok(Math.hypot(m.x - c.x, m.z - c.z) > CRYSTAL.floorReach + ICE_STEP.markRadius + 2);
    }
  }
});

test('a rune tile lies in each gate lane, clear of pillars, braziers, ruins and the climb marks', () => {
  const layout = arenaLayout();
  assert.equal(RUNE_SPOTS.length, 4);
  assert.deepEqual(RUNE_SPOTS.map((r) => r.kind), [RUNE_KIND.frost, RUNE_KIND.storm, RUNE_KIND.frost, RUNE_KIND.storm]);
  for (const r of RUNE_SPOTS) {
    assert.ok(gateClearance(r.x, r.z, 0) < 0, 'in a gate lane');
    assert.ok(RUNE.radius < GATE_HALF_WIDTH, 'and no wider than it');
    for (const o of [...layout.pillars, ...layout.cover, ...layout.gateposts, ...layout.rubble, ...layout.ruins]) {
      assert.ok(Math.hypot(o.x - r.x, o.z - r.z) > RUNE.radius + o.footprint, 'clear of scenery');
    }
    for (const b of layout.braziers) assert.ok(Math.hypot(b.x - r.x, b.z - r.z) > RUNE.radius + BRAZIER.footprint + 1);
    for (const spot of STAIRS.spots) {
      for (const m of [spot.step, spot.high]) if (m) assert.ok(Math.hypot(m.x - r.x, m.z - r.z) > RUNE.radius + ICE_STEP.markRadius + 1);
    }
    assert.ok(RUIN.radius > 0);
  }
});

test('each crystal\'s blast wakes exactly one rune: the gate beside it', () => {
  const reach = CRYSTAL.blast + RUNE.radius;
  const woken = new Set();
  for (const c of CRYSTAL_SPOTS) {
    const near = RUNE_SPOTS.map((r, i) => [i, Math.hypot(r.x - c.x, r.z - c.z)]).filter(([, d]) => d <= reach);
    assert.equal(near.length, 1);
    assert.ok(near[0][1] < reach - 0.4, 'with room to spare, not by a hair');
    woken.add(near[0][0]);
  }
  assert.equal(woken.size, RUNE_SPOTS.length, 'every rune has its crystal');
  // And the crystals are too far apart to chain into each other.
  for (const a of CRYSTAL_SPOTS) for (const b of CRYSTAL_SPOTS) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > CRYSTAL.blast + CRYSTAL.reach);
});

// --- Shapes -----------------------------------------------------------------

test('every rune tile triangle faces up and stays inside the tile', () => {
  for (const kind of [RUNE_KIND.frost, RUNE_KIND.storm]) {
    const p = runeTilePositions(kind);
    assert.equal(p.length % 9, 0);
    assert.ok(p.length / 9 > 100);
    for (let i = 0; i < p.length; i += 9) {
      const ux = p[i + 3] - p[i], uz = p[i + 5] - p[i + 2], vx = p[i + 6] - p[i], vz = p[i + 8] - p[i + 2];
      assert.ok(uz * vx - ux * vz > 0, 'normal is +Y');
      for (let v = 0; v < 9; v += 3) {
        assert.equal(p[i + v + 1], 0);
        assert.ok(Math.hypot(p[i + v], p[i + v + 2]) <= RUNE.radius + 1e-4);
      }
    }
  }
  assert.notDeepEqual(runeTilePositions(RUNE_KIND.frost), runeTilePositions(RUNE_KIND.storm), 'the two kinds read differently');
});

test('a crystal shard is closed round the sides, faces outward, and is shaded', () => {
  const { positions: p, colors: c } = crystalShard();
  assert.equal(p.length, c.length);
  assert.equal(p.length / 9, 18);
  for (let i = 0; i < p.length; i += 9) {
    const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2];
    const vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2];
    const nx = uy * vz - uz * vy, nz = ux * vy - uy * vx;
    const mx = (p[i] + p[i + 3] + p[i + 6]) / 3, mz = (p[i + 2] + p[i + 5] + p[i + 8]) / 3;
    assert.ok(nx * mx + nz * mz > 0, 'faces away from the axis');
  }
  assert.ok(Math.min(...c) > 0.2 && Math.max(...c) <= 1);
});

// Review 2026-12-18.
test('a shard crossing a crystal hits it at any frame rate, and the whole step is tested', () => {
  // Across the edge of the cluster, 32 m/s: the same line at 30, 60 and 90 frames a second.
  const z = CRYSTAL.reach - 0.05;
  for (const fps of [30, 60, 72, 90, 120]) {
    for (const offset of [0, 0.25, 0.5, 0.75]) {
      const x = small(), step = 32 / fps, out = new Float32Array(1);
      let hit = -1, at = 0;
      for (let a = -6 + offset * step; a < 6 && hit < 0; a += step) {
        hit = x.shardThrough(a, 1, z, a + step, 1, z, out);
        at = a + step * out[0];
      }
      assert.equal(hit, 0, `${fps} fps, offset ${offset}`);
      assert.ok(Math.abs(Math.hypot(at, z) - CRYSTAL.reach) < 1e-3, `bursts on the edge it went in by (${at.toFixed(3)})`);
    }
  }
  const x = small();
  assert.equal(x.shardThrough(-3, 1, CRYSTAL.reach + 0.1, 3, 1, CRYSTAL.reach + 0.1), -1, 'wide: flies past');
  assert.equal(x.shardThrough(-3, CRYSTAL.top + 0.3, 0, 3, CRYSTAL.top + 0.3, 0), -1, 'over the top: flies past');
  assert.equal(x.shardThrough(-3, CRYSTAL.top + 1, 0, 3, CRYSTAL.top + 1 - 6, 0), 0, 'dropping into it: hits');
  assert.equal(x.shardThrough(-3, 1, 0, 3, 1, 0), -1, 'already lit: the next shard flies on');
});

test('a shard bursting on an enemy wakes the rune the enemy stands on, from any side', () => {
  const body = 0.25;
  for (const angle of [0, 1.2, 2.4, 3.6, 4.8]) {
    // The enemy overlaps the tile's edge; the shard touches its far side, outside the tile.
    const x = small(), ex = 20 + (RUNE.radius + body * 0.6) * Math.cos(angle), ez = (RUNE.radius + body * 0.6) * Math.sin(angle);
    x.landedAt(ex, ez, body);
    assert.equal(x.rState[0], RUNE_STATE.armed, `angle ${angle}`);
  }
  const x = small();
  x.landedAt(20 + RUNE.radius + body + 0.2, 0, body);
  assert.equal(x.rState[0], RUNE_STATE.asleep, 'an enemy clear of the tile: nothing');
});

test('the frost rune still slows an enemy after it thaws', async () => {
  const { hurtImp } = await import('../src/imps/impHits.js');
  const p = new ImpPool(2), i = p.spawn(0, 0, 0, 1e6);
  hurtImp(p, i, RUNE_EFFECTS[RUNE_KIND.frost], 1, 0);
  assert.ok(p.freeze[i] > 0, 'frozen');
  assert.ok(p.slow[i] >= p.freeze[i] + 1.9, `slow ${p.slow[i].toFixed(2)} outlasts freeze ${p.freeze[i].toFixed(2)}`);
});

test('awake counts armed runes; reset is counted', () => {
  const x = small();
  assert.equal(x.awake, 0);
  x.landedAt(20, 0); x.landedAt(-20, 0);
  assert.equal(x.awake, 2);
  const r = x.resets;
  x.reset();
  assert.equal(x.awake, 0);
  assert.equal(x.resets, r + 1);
});

test('an ice crown lights the crystals it reaches and wakes runes inside it', async () => {
  const { ArenaExtras, CRYSTAL } = await import('../src/extras/arenaExtras.js');
  const x = new ArenaExtras([{ x: 10, z: 0 }, { x: 30, z: 0 }], [{ x: 0, z: 4, kind: 0 }, { x: 0, z: 20, kind: 0 }]);
  x.iceRing(5, 0, 5 - CRYSTAL.reach + 0.01); // 5 m from the first crystal
  assert.equal(x.lights, 1);
  assert.equal(x.arms, 0, 'the rune 6.4 m off stays asleep');
  x.iceRing(0, 0, 4.5);
  assert.equal(x.arms, 1);
  x.iceRing(0, 0, 4.5);
  assert.equal(x.arms, 1, 'once');
});
