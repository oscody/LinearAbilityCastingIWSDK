// The caster stands on the ground under their feet (the 0.3 m platform at
// spawn), not at a forced y = 0. The landing side stays on the floor plane.
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Raycaster, Vector3 } from '@iwsdk/core';

const { PLATFORM, FLOOR_RADIUS, arenaLayout, groundHeightAt } = await import('../src/arena/layout.ts');
const { buildAimSurface } = await import('../src/arena/aimSurface.ts');
const { buildArenaCollider } = await import('../src/scene-assets/arena-collider.scene-asset.ts');
const { Ability } = await import('../src/abilities/Ability.js');
const { ThunderAbility } = await import('../src/abilities/ThunderAbility.js');
const { AimIndicator } = await import('../src/effects/AimIndicator.js');

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);

test('ground height: platform top, open floor, and a straight ramp between', () => {
  near(groundHeightAt(0, 0), PLATFORM.height, 'centre');
  near(groundHeightAt(PLATFORM.radius, 0), PLATFORM.height, 'top edge');
  near(groundHeightAt(0, -PLATFORM.radius * 0.7), PLATFORM.height, 'on top');
  near(groundHeightAt(PLATFORM.footRadius, 0), 0, 'foot of the slope');
  near(groundHeightAt(10, -10), 0, 'open floor');
  near(groundHeightAt(0, FLOOR_RADIUS), 0, 'floor edge');
  const mid = (PLATFORM.radius + PLATFORM.footRadius) / 2;
  near(groundHeightAt(0, mid), PLATFORM.height / 2, 'half way down the slope');
  // Monotonic: never rises going outward.
  let last = Infinity;
  for (let r = 0; r <= PLATFORM.footRadius + 0.5; r += 0.05) {
    const y = groundHeightAt(r * 0.6, r * 0.8);
    assert.ok(y <= last + 1e-12 && y >= 0, `r=${r.toFixed(2)}`);
    last = y;
  }
});

test('ground height matches the walk collider (same frustum)', () => {
  const collider = buildArenaCollider();
  collider.updateMatrixWorld(true);
  for (const r of [0, 0.5, 1.4, 1.6, 1.8, 2.0, 2.3, 5]) {
    const hit = new Raycaster(new Vector3(r, 5, 0), new Vector3(0, -1, 0)).intersectObject(collider)[0];
    // The collider's slope is a 24-sided frustum, so allow the facet error.
    assert.ok(Math.abs(hit.point.y - groundHeightAt(r, 0)) < 0.01, `r=${r}: collider ${hit.point.y}`);
  }
});

test('cast ground follows the rotated ruin slabs, steps, stubs, plinths and octagonal shafts', () => {
  const collider = buildArenaCollider();
  collider.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  const layout = arenaLayout();
  for (const p of [...layout.ruins, ...layout.cover.filter(p => p.broken)]) {
    // Sample across the edges as well as the centre, including the floor beyond.
    for (let ix = -10; ix <= 10; ix++) {
      for (let iz = -10; iz <= 10; iz++) {
        const x = p.x + ix * 0.243, z = p.z + iz * 0.243;
        ray.ray.origin.set(x, 6, z);
        const y = ray.intersectObject(collider)[0].point.y;
        const actual = groundHeightAt(x, z);
        assert.ok(Math.abs(actual - y) < 0.001, `at (${x}, ${z}) got ${actual} vs collider ${y}`);
      }
    }
  }
});

test('the aim arrow covers the walkable tops without drawing across vertical drops', () => {
  const arrow = new AimIndicator(buildAimSurface());
  const mesh = arrow.object3D, g = mesh.geometry, pos = g.getAttribute('position');
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  ray.layers.mask = mesh.layers.mask;
  const { ruins, cover } = arenaLayout();
  try {
    const r = ruins[0];
    arrow.update(new Vector3(r.x, groundHeightAt(r.x, r.z), r.z), r.yaw, 7, 1, true);
    mesh.updateMatrixWorld(true);
    const u = mesh.material.uniforms;
    near(u.uOrigin.value.x, r.x, 'origin x');
    near(u.uOrigin.value.y, r.z, 'origin z');
    near(u.uForward.value.x, Math.sin(r.yaw), 'forward x');
    near(u.uForward.value.y, Math.cos(r.yaw), 'forward z');
    // Only the floor quad follows the aim. The other faces stay over the stone.
    const moving = g.getAttribute('aMoving');
    assert.equal(moving.array.reduce((a, b) => a + b), 4);
    for (const p of [{ x: 0, z: 0 }, ...ruins, ...cover.filter(p => p.broken)]) {
      ray.ray.origin.set(p.x, 6, p.z);
      const hit = ray.intersectObject(mesh)[0];
      assert.ok(hit && Math.abs(hit.point.y - mesh.position.y - groundHeightAt(p.x, p.z)) < 0.001,
        `arrow height at (${p.x}, ${p.z}) was ${hit?.point.y}`);
    }
    for (let i = 0; i < g.index.count; i += 3) {
      const a = g.index.getX(i), b = g.index.getX(i + 1), c = g.index.getX(i + 2);
      if (moving.getX(a)) continue;
      const up = (pos.getZ(b) - pos.getZ(a)) * (pos.getX(c) - pos.getX(a))
        - (pos.getX(b) - pos.getX(a)) * (pos.getZ(c) - pos.getZ(a));
      assert.ok(Math.abs(up) > 1e-8, 'no vertical faces');
    }
  } finally { arrow.dispose(); }
});

test('the aim origin and the debug cast use the ground height, not y = 0', () => {
  for (const path of ['src/aim/AimSystem.ts', 'src/abilities/CastSystem.ts']) {
    const src = read(path);
    assert.ok(!/origin\.y\s*=\s*0\s*;/.test(src), `${path} still forces the cast origin to y = 0`);
    assert.match(src, /origin\.y = groundHeightAt\(this\.origin\.x, this\.origin\.z\)/);
  }
  // Abilities get the same lookup through their context.
  assert.match(read('src/abilities/CastSystem.ts'), /^\s+groundHeightAt,$/m);
});

test('a cast keeps its line on the floor but remembers the caster height', () => {
  const ability = new Ability('thunder', { lights: { acquire: () => null }, groundHeightAt });
  ability.spawn(new Vector3(0, PLATFORM.height, 0), new Vector3(0, 0, -1), 10);
  assert.equal(ability.casterY, PLATFORM.height);
  assert.equal(ability.origin.y, 0, 'the cast line (landing side) stays at y = 0');
  const end = ability.pointAt(1, new Vector3());
  assert.equal(end.y, 0);
  near(ability.floorY(0, 0), PLATFORM.height, 'floorY on the platform');
  near(ability.floorY(0, -10), 0, 'floorY at the landing point');
  // No lookup in the context: everything on the floor, as before.
  const bare = new Ability('thunder', { lights: { acquire: () => null } });
  assert.equal(bare.floorY(0, 0), 0);
});

test('thunder leaves the hand at hand height above the platform and lands on the floor', () => {
  const ability = new Ability('thunder', { lights: { acquire: () => null }, groundHeightAt });
  // Thunder's axis is a lerp between its own hand and impact points (Phase 6),
  // so lend those too. Not posed: the source's fixed hand offsets.
  ability._handPoint = ThunderAbility.prototype._handPoint;
  ability._impactPoint = ThunderAbility.prototype._impactPoint;
  ability.spawn(new Vector3(0, PLATFORM.height, 0), new Vector3(0, 0, -1), 10);
  const c = ability.config;
  const hand = ThunderAbility.prototype._handPoint.call(ability, new Vector3());
  near(hand.y, c.handHeight + PLATFORM.height, 'hand point');
  const start = ThunderAbility.prototype._axisPoint.call(ability, 0, new Vector3());
  near(start.y, hand.y, 'bolt axis starts at the hand');
  const end = ThunderAbility.prototype._axisPoint.call(ability, 1, new Vector3());
  near(end.y, c.endHeight, 'bolt axis ends at the floor-relative impact height');

  // Cast from the open floor: unchanged from before.
  ability.spawn(new Vector3(5, 0, 5), new Vector3(0, 0, -1), 10);
  near(ThunderAbility.prototype._handPoint.call(ability, new Vector3()).y, c.handHeight, 'hand point on the floor');
});
