/**
 * The invisible locomotion collider for the arena (VR_BEST_PRACTICES 5.5). The
 * scene node that places it carries `LocomotionEnvironment`.
 *
 * - One plain indexed mesh, no `InstancedMesh` (5.4). It must stay indexed:
 *   IWSDK 0.5.3's locomotor reads the merged index (see `mergeIndexed`).
 * - The walkable tops face +Y (5.3): a thin ground slab out to the back of the
 *   cliffs, and the platform frustum (top at `PLATFORM.height`, the spawn).
 * - Upright boxes at the pillars and gateposts, and the cliff slabs, so the
 *   locomotor's capsule stops at them. The 4 gates stay open to the cliffs.
 */

import { CylinderGeometry, BoxGeometry, Matrix4, Mesh } from '@iwsdk/core';
import { cliffBlockers } from '../arena/cliffs.js';
import { arenaLayout, PILLAR, COLLIDER_THICKNESS, FLOOR_SEGMENTS, GROUND_RADIUS } from '../arena/layout.js';
import { colliderMaterial } from '../arena/palette.js';
import { brazierBlockers } from '../arena/braziers.js';
import { brokenShaftBlockers, pillarBlockers } from '../arena/pillars.js';
import { wallBlockers } from '../arena/walls.js';
import { platformGeometry } from '../arena/platform.js';
import { ruinBlockers } from '../arena/ruins.js';
import { freeze, mergeIndexed } from '../arena/util.js';

export function buildArenaCollider(seed?: number): Mesh {
  const layout = arenaLayout(seed);
  const box = new BoxGeometry(1, 1, 1);
  const shaft = new CylinderGeometry(1, 1, 1, PILLAR.segments);
  const ground = new CylinderGeometry(GROUND_RADIUS, GROUND_RADIUS, COLLIDER_THICKNESS, FLOOR_SEGMENTS / 2);
  const identity = new Matrix4();

  const parts = [
    // Slab top flush with the floor at y = 0.
    { geometry: ground, matrix: new Matrix4().makeTranslation(0, -COLLIDER_THICKNESS / 2, 0) },
    { geometry: platformGeometry(), matrix: identity },
    ...pillarBlockers(layout).map((matrix) => ({ geometry: box, matrix })),
    // Phase 14 puzzle 2: broken cover pillars, climbable to their shaft top.
    ...brokenShaftBlockers(layout).map((matrix) => ({ geometry: shaft, matrix })),
    ...cliffBlockers(layout).map((matrix) => ({ geometry: box, matrix })),
    ...wallBlockers(layout).map((matrix) => ({ geometry: box, matrix })),
    ...brazierBlockers(layout).map((matrix) => ({ geometry: box, matrix })),
    ...ruinBlockers(layout).map((matrix) => ({ geometry: box, matrix })),
  ];

  const collider = new Mesh(mergeIndexed(parts), colliderMaterial);
  collider.name = 'Arena collider';
  collider.visible = false;
  collider.castShadow = false;
  collider.receiveShadow = false;
  freeze(collider);
  return collider;
}

export default buildArenaCollider();
