// Phase 7 arena: layout rules, the walk collider, and the draw budget.
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const layoutMod = await import('../src/arena/layout.ts');
const {
  ARENA_SEED,
  CLIFF,
  FLOOR_RADIUS,
  GATES,
  GATE_HALF_WIDTH,
  GROUND_RADIUS,
  PILLAR,
  PILLAR_RING,
  PLATFORM,
  arenaLayout,
  compassToXZ,
  gateClearance,
} = layoutMod;

const SEEDS = [ARENA_SEED, 1, 2, 3, 42, 1234, 99999, 0xdeadbeef];
const everything = (l) => [...l.pillars, ...l.gateposts, ...l.rubble];

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

test('the same seed gives the same arena; another seed gives another', () => {
  assert.deepEqual(arenaLayout(ARENA_SEED), arenaLayout(ARENA_SEED));
  assert.deepEqual(arenaLayout(), arenaLayout(ARENA_SEED));
  assert.notDeepEqual(arenaLayout(1).pillars, arenaLayout(2).pillars);
});

test('pillar count is 8-12, with 4 gates at N, E, S, W', () => {
  const { pillars, gateposts } = arenaLayout();
  assert.ok(pillars.length >= 8 && pillars.length <= 12, `${pillars.length} pillars`);
  assert.equal(GATES.length, 4);
  assert.equal(gateposts.length, 8);
  const [nx, nz] = compassToXZ(GATES[0].angle, 1);
  const [ex, ez] = compassToXZ(GATES[1].angle, 1);
  assert.ok(Math.abs(nx) < 1e-12 && nz === -1, 'north is -Z');
  assert.ok(ex === 1 && Math.abs(ez) < 1e-12, 'east is +X');
});

test('no pillar, gatepost or rubble stands in a gate gap (many seeds)', () => {
  for (const seed of SEEDS) {
    for (const p of everything(arenaLayout(seed))) {
      const c = gateClearance(p.x, p.z, p.footprint);
      assert.ok(c >= 0, `seed ${seed}: (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) is ${(-c).toFixed(2)} m into a gate`);
    }
  }
});

test('gateClearance catches a pillar placed in a gate', () => {
  const [x, z] = compassToXZ(GATES[2].angle, 26);
  assert.ok(gateClearance(x, z, 0.5) < 0);
  assert.ok(gateClearance(GATE_HALF_WIDTH + 0.6, -26, 0.5) > 0);
});

test('the ring stays in the ring: nothing on the fighting floor or in the cliffs', () => {
  for (const seed of SEEDS) {
    for (const p of everything(arenaLayout(seed))) {
      const r = Math.hypot(p.x, p.z);
      assert.ok(r - p.footprint >= PILLAR_RING.inner - 1e-9, `seed ${seed}: inside the ring at r=${r.toFixed(2)}`);
      assert.ok(r + p.footprint <= PILLAR_RING.outer + 1e-9, `seed ${seed}: outside the ring at r=${r.toFixed(2)}`);
    }
  }
  assert.ok(PILLAR_RING.inner >= FLOOR_RADIUS);
  assert.ok(PILLAR_RING.outer < CLIFF.radius);
});
