// The caster stands on the ground under their feet (the 0.3 m platform at
// spawn), not at a forced y = 0. The landing side stays on the floor plane.
import './ts-loader.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Raycaster, Vector3 } from 'three';

const { PLATFORM, FLOOR_RADIUS, groundHeightAt } = await import('../src/arena/layout.ts');
const { buildArenaCollider } = await import('../src/scene-assets/arena-collider.scene-asset.ts');
const { Ability } = await import('../src/abilities/Ability.js');
const { ThunderAbility } = await import('../src/abilities/ThunderAbility.js');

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
