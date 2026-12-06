/**
 * The visible arena (Phase 7 graybox): fighting floor, centre platform, pillar
 * ring with gates, rubble, cliffs. Built from `src/arena/layout.ts` and merged
 * by material, so it costs one draw call per material (3 in all).
 *
 * Deterministic: the editor and the runtime both evaluate this module and must
 * build the same arena (VR_BEST_PRACTICES 4.13). No shadows are cast; whether
 * the arena receives them is the scene node's `receiveShadow` (IWSDK overrides
 * the per-mesh flags from the scene JSON content).
 */

import { Group } from '@iwsdk/core';
import { addCliffs } from '../arena/cliffs.js';
import { addOuterGround, buildFloor } from '../arena/floor.js';
import { arenaLayout } from '../arena/layout.js';
import { addPillars } from '../arena/pillars.js';
import { addPlatform } from '../arena/platform.js';
import { Batch, freeze } from '../arena/util.js';

export function buildArena(seed?: number): Group {
  const layout = arenaLayout(seed);
  const batch = new Batch();
  addPlatform(batch);
  addPillars(batch, layout);
  addOuterGround(batch);
  addCliffs(batch, layout);

  const arena = batch.build('Arena');
  arena.add(buildFloor());
  freeze(arena);
  return arena;
}

export default buildArena();
