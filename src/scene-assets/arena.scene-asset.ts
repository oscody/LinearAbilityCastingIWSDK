/**
 * The visible arena: the Phase 7 layout dressed by the Phase 8 makeover.
 * Painted floor paved to a courtyard wall, pillars (ring + cover) with rune
 * bands, gate arches, braziers, a glowing ring round the platform, cliffs.
 * Built from `src/arena/layout.ts` and merged by material: floor, stone, dark,
 * glow, plus the brazier glow and flames = 6 draw calls.
 *
 * Deterministic: the editor and the runtime both evaluate this module and must
 * build the same arena (VR_BEST_PRACTICES 4.13). No shadows are cast; whether
 * the arena receives them is the scene node's `receiveShadow` (IWSDK overrides
 * the per-mesh flags from the scene JSON content).
 */

import { Group } from '@iwsdk/core';
import { addBraziers, buildBrazierGlow, buildFlames } from '../arena/braziers.js';
import { addCliffs } from '../arena/cliffs.js';
import { addOuterGround, buildFloor } from '../arena/floor.js';
import { arenaLayout } from '../arena/layout.js';
import { addPillars } from '../arena/pillars.js';
import { addCentreRing, addPlatform, addRuneCircle } from '../arena/platform.js';
import { addRuins } from '../arena/ruins.js';
import { addBanners } from '../arena/banners.js';
import { addSkyline } from '../arena/skyline.js';
import { addPortcullises } from '../arena/gates.js';
import { Batch, freeze } from '../arena/util.js';
import { addWalls } from '../arena/walls.js';
// Phase 15: moonlight and firelight on the stone material (patches it on import).
import '../arena/stoneLight.js';

export function buildArena(seed?: number): Group {
  const layout = arenaLayout(seed);
  const batch = new Batch();
  addPlatform(batch);
  addPillars(batch, layout);
  addWalls(batch, layout);
  addOuterGround(batch);
  addCliffs(batch, layout);
  addBraziers(batch, layout);
  addRuins(batch, layout);
  addBanners(batch, layout);
  addSkyline(batch, seed);
  addPortcullises(batch, layout);
  addCentreRing(batch);
  addRuneCircle(batch, seed);

  const arena = batch.build('Arena');
  arena.add(buildFloor());
  arena.add(buildBrazierGlow(layout));
  arena.add(buildFlames(layout));
  freeze(arena);
  return arena;
}

export default buildArena();
