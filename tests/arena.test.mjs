// Phase 7 arena: layout rules, the walk collider, and the draw budget.
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { DoubleSide, FrontSide, Raycaster, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { validateSceneDocument } from '@iwsdk/scene-composition';

const layoutMod = await import('../src/arena/layout.ts');
const { buildArena } = await import('../src/scene-assets/arena.scene-asset.ts');
const { buildArenaCollider } = await import('../src/scene-assets/arena-collider.scene-asset.ts');
const {
  ARENA_SEED,
  CLIFF,
  FLOOR_RADIUS,
  PAVED_RADIUS,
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

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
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

test('the built arena and collider are identical on every build (two JS realms)', () => {
  const positions = (root) => {
    const out = [];
    root.traverse((o) => o.isMesh && out.push(Array.from(o.geometry.getAttribute('position').array)));
    return out;
  };
  assert.deepEqual(positions(buildArena()), positions(buildArena()));
  assert.deepEqual(positions(buildArenaCollider()), positions(buildArenaCollider()));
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

test('all radii come from layout.ts: builders repeat none of its numbers', () => {
  const radii = new Set([
    FLOOR_RADIUS,
    PILLAR_RING.inner,
    PILLAR_RING.outer,
    CLIFF.radius,
    CLIFF.thickness,
    GROUND_RADIUS,
    PLATFORM.radius,
    PLATFORM.footRadius,
    PLATFORM.height,
    GATE_HALF_WIDTH,
    PILLAR.radius,
  ]);
  const files = [
    'src/arena/floor.ts',
    'src/arena/platform.ts',
    'src/arena/pillars.ts',
    'src/arena/cliffs.ts',
    'src/arena/palette.ts',
    'src/scene-assets/arena.scene-asset.ts',
    'src/scene-assets/arena-collider.scene-asset.ts',
  ];
  for (const path of files) {
    const file = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true);
    const visit = (node) => {
      if (ts.isNumericLiteral(node)) {
        const value = Number(node.text);
        assert.ok(!radii.has(value), `${path} repeats layout number ${node.text}; import it from layout.ts`);
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
});

// ---------------------------------------------------------------------------
// Built geometry
// ---------------------------------------------------------------------------

const down = new Vector3(0, -1, 0);
function dropOn(mesh, x, z) {
  const ray = new Raycaster(new Vector3(x, 20, z), down);
  mesh.updateMatrixWorld(true);
  const hits = ray.intersectObject(mesh, true);
  return hits.length ? hits[0] : null;
}

test('the visible floor is paved out to the wall (PAVED_RADIUS) at y = 0, facing up, textured', () => {
  const floor = buildArena().getObjectByName('Arena floor');
  const box = floor.geometry.boundingBox;
  assert.ok(PAVED_RADIUS > FLOOR_RADIUS, 'paving reaches past the fight radius');
  assert.ok(Math.abs(box.max.x - PAVED_RADIUS) < 1e-5 && Math.abs(box.min.z + PAVED_RADIUS) < 1e-5);
  assert.ok(floor.material.map, 'painted texture');
  assert.ok(floor.geometry.getAttribute('color'), 'vertex-colour patches');
  assert.ok(Math.abs(box.min.y) < 1e-9 && Math.abs(box.max.y) < 1e-9, 'flat at y = 0');
  assert.equal(floor.material.side, FrontSide);
  const hit = dropOn(floor, 3, 4);
  assert.ok(hit, 'a downward ray hits the floor front face');
  assert.ok(hit.face.normal.y > 0.99);
});

test('the collider is one plain, indexed mesh the locomotor can merge', () => {
  const collider = buildArenaCollider();
  assert.equal(collider.isMesh, true);
  assert.equal(collider.isInstancedMesh, undefined);
  assert.equal(collider.children.length, 0);
  assert.equal(collider.visible, false);
  assert.equal(collider.material.visible, false);
  // What @iwsdk/locomotor 0.5.3 does in processEnvironment():
  const geometry = collider.geometry.clone();
  geometry.applyMatrix4(collider.matrixWorld);
  const merged = mergeGeometries([geometry]);
  assert.ok(merged.index?.array.length > 0, 'merged collider keeps an index');
});

test('the collider floor faces up: spawn on the platform, walk to the cliffs', () => {
  const collider = buildArenaCollider();
  // Front faces only, like the locomotor's ground ray.
  assert.equal(collider.material.side, FrontSide);
  const at = (x, z) => dropOn(collider, x, z);
  const top = at(0, 0);
  assert.ok(Math.abs(top.point.y - PLATFORM.height) < 1e-5, `platform top at ${top.point.y}`);
  assert.ok(top.face.normal.y > 0.99);
  assert.ok(Math.abs(at(PLATFORM.radius * 0.9, 0).point.y - PLATFORM.height) < 1e-5);
  for (const [x, z] of [[5, 0], [0, -FLOOR_RADIUS + 0.5], [-17, 16]]) {
    assert.ok(Math.abs(at(x, z).point.y) < 1e-5, `floor at (${x}, ${z})`);
  }
  // Through each gate, the ground continues out to the cliffs.
  for (const gate of GATES) {
    const [x, z] = compassToXZ(gate.angle, CLIFF.radius - 0.5);
    assert.ok(Math.abs(at(x, z).point.y) < 1e-5, `ground behind gate ${gate.name}`);
  }
});

test('the collider walls the player in at the cliffs and blocks the pillars', () => {
  const collider = buildArenaCollider();
  collider.material.side = DoubleSide; // walls: any side counts for the capsule
  const layout = arenaLayout();
  const [cx, cz] = compassToXZ(layout.cliffs[0].angle, CLIFF.radius + CLIFF.thickness / 2);
  assert.ok(dropOn(collider, cx, cz).point.y > 2, 'cliff slab stands above head height');
  const p = layout.pillars[0];
  assert.ok(dropOn(collider, p.x, p.z).point.y > 0.5, 'pillar blocker stands at the pillar');
  // Sideways ray at waist height, from the centre out through a pillar-free arc
  // and through a gate: both end on the cliff wall, nowhere beyond it.
  for (const angle of [GATES[0].angle, layout.cliffs[7].angle]) {
    const [dx, dz] = compassToXZ(angle, 1);
    const ray = new Raycaster(new Vector3(0, 1, 0), new Vector3(dx, 0, dz));
    collider.updateMatrixWorld(true);
    const hits = ray.intersectObject(collider);
    assert.ok(hits.length > 0, `wall found at compass ${angle.toFixed(2)}`);
    assert.ok(hits[0].distance < GROUND_RADIUS, `stopped inside the ground (${hits[0].distance.toFixed(1)} m)`);
  }
  const [gx, gz] = compassToXZ(GATES[0].angle, 1);
  const gateHits = new Raycaster(new Vector3(0, 1, 0), new Vector3(gx, 0, gz)).intersectObject(collider);
  assert.ok(gateHits[0].distance > PILLAR_RING.outer, 'nothing blocks a gate before the cliffs');
});

test('budget (Phase 8 makeover): at most 8 draw calls and 30k triangles, no shadows cast', (t) => {
  const arena = buildArena();
  let drawCalls = 0;
  let triangles = 0;
  const materials = new Set();
  arena.traverse((o) => {
    if (!o.isMesh) return;
    assert.equal(o.isInstancedMesh, undefined);
    assert.equal(o.castShadow, false);
    assert.equal(o.matrixAutoUpdate, false, `${o.name} matrix is frozen`);
    drawCalls += 1;
    materials.add(o.material);
    const g = o.geometry;
    triangles += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  });
  const c = buildArenaCollider().geometry;
  const colliderTris = c.index.count / 3;
  t.diagnostic(`arena: ${drawCalls} draw calls, ${triangles} triangles, ${materials.size} materials`);
  t.diagnostic(`collider (never drawn): ${colliderTris} triangles`);
  assert.ok(drawCalls <= 8, `${drawCalls} draw calls`);
  assert.ok(triangles <= 30000, `${triangles} triangles`);
  assert.equal(drawCalls, materials.size, 'one mesh per material');
});

// ---------------------------------------------------------------------------
// Scene JSON
// ---------------------------------------------------------------------------

test('scene: arena + collider replace the board, spawn on the platform, valid', () => {
  const doc = JSON.parse(read('public/scenes/main.iwsdk.scene.json'));
  const ids = doc.nodes.map((n) => n.id);
  assert.ok(!ids.includes('ground-board'), 'the board is gone from the scene');
  const arena = doc.nodes.find((n) => n.id === 'arena');
  const collider = doc.nodes.find((n) => n.id === 'arena-collider');
  assert.equal(arena.content.asset, 'arena');
  assert.equal(arena.content.castShadow ?? false, false, 'the arena casts no shadows');
  assert.equal(arena.components?.LocomotionEnvironment, undefined, 'walk on the collider, not the visual');
  assert.equal(collider.content.asset, 'arena-collider');
  assert.deepEqual(collider.components.LocomotionEnvironment, {});
  assert.deepEqual(doc.player.transform.position, [0, PLATFORM.height, 0]);

  // Environment only on the level root (VR_BEST_PRACTICES 2.6).
  for (const n of doc.nodes) {
    for (const key of Object.keys(n.components ?? {})) {
      assert.ok(!/DomeGradient|IBLGradient|IBLTexture|DomeTexture/.test(key), `${n.id} carries ${key}`);
    }
  }

  const assets = read('src/assets.ts');
  for (const n of doc.nodes) {
    const id = n.content?.asset;
    if (id) assert.ok(assets.includes(`'${id}'`) || new RegExp(`^\\s+${id},`, 'm').test(assets), `asset ${id} registered`);
  }

  const result = validateSceneDocument(doc, { validateAuthoringWorkflow: false });
  assert.equal(result.valid, true, JSON.stringify(result.issues));
});
