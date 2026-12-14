/**
 * The centre platform, where the player spawns. A low frustum: flat top,
 * sloped sides, so the player can walk off it and back on.
 */

import { BoxGeometry, RingGeometry } from '@iwsdk/core';
import { CylinderGeometry } from '@iwsdk/core';
import { ARENA_SEED, CENTRE_RING, compassToXZ, GATES, PLATFORM, STONE_AO } from './layout.js';
import { GLOW, glowMaterial, stoneMaterial } from './palette.js';
import { STONE_TILE_METRES } from './textures.js';
import { Batch, composeMatrix, makeRandom } from './util.js';

/** Height of the glowing ring and marks above the paving (under the spell decals). */
const RING_LIFT = 0.012;

/** Indexed frustum geometry with its base at y = 0 and its top at `PLATFORM.height`. */
export function platformGeometry(): CylinderGeometry {
  const g = new CylinderGeometry(PLATFORM.radius, PLATFORM.footRadius, PLATFORM.height, PLATFORM.segments);
  g.translate(0, PLATFORM.height / 2, 0);
  return g;
}

export function addPlatform(batch: Batch): void {
  batch.add(platformGeometry(), stoneMaterial, undefined, {
    uv: 'box',
    uvMetres: STONE_TILE_METRES,
    ao: { depth: PLATFORM.height, min: STONE_AO.min },
  });
}

/** Phase 8: the faint glowing ring round the platform, and a mark pointing at each gate. */
export function addCentreRing(batch: Batch): void {
  const ring = new RingGeometry(CENTRE_RING.inner, CENTRE_RING.outer, 64);
  ring.rotateX(-Math.PI / 2);
  batch.add(ring, glowMaterial, composeMatrix([0, RING_LIFT, 0]), { color: GLOW.ring });
  const mark = new BoxGeometry(CENTRE_RING.markWidth, 0, CENTRE_RING.markLength);
  for (const gate of GATES) {
    const [x, z] = compassToXZ(gate.angle, CENTRE_RING.markRadius);
    batch.put(mark, glowMaterial, [x, RING_LIFT, z], [0, -gate.angle, 0], 1, { color: GLOW.ring });
  }
}

/**
 * Phase 15 round 8: an engraved rune circle round the platform: a thin outer
 * ring and sixteen small glyphs between the gate marks, each three straight
 * strokes picked from the seed. Flat glow on the floor, merged into the glow
 * mesh (no draw call, nothing to trip on near the spawn).
 */
export const RUNE_CIRCLE = { ringRadius: 3.95, ringWidth: 0.05, glyphRadius: 3.35, glyphs: 16, size: 0.34, stroke: 0.035 } as const;
const GLYPH_GLOW: readonly [number, number, number] = [0.05, 0.17, 0.24];

export function addRuneCircle(batch: Batch, seed = ARENA_SEED): void {
  const rand = makeRandom(seed + 808);
  const ring = new RingGeometry(RUNE_CIRCLE.ringRadius - RUNE_CIRCLE.ringWidth / 2, RUNE_CIRCLE.ringRadius + RUNE_CIRCLE.ringWidth / 2, 96);
  ring.rotateX(-Math.PI / 2);
  batch.add(ring, glowMaterial, composeMatrix([0, RING_LIFT, 0]), { color: GLYPH_GLOW });
  const stroke = new BoxGeometry(1, 0, 1);
  for (let k = 0; k < RUNE_CIRCLE.glyphs; k++) {
    // Between the gate marks: never on an axis.
    const a = ((k + 0.5) / RUNE_CIRCLE.glyphs) * Math.PI * 2;
    const [cx, cz] = compassToXZ(a, RUNE_CIRCLE.glyphRadius);
    for (let n = 0; n < 3; n++) {
      // A stroke: from a point on a 3x3 grid, along one of 4 directions.
      const gx = (Math.floor(rand() * 3) - 1) * RUNE_CIRCLE.size * 0.33;
      const gz = (Math.floor(rand() * 3) - 1) * RUNE_CIRCLE.size * 0.33;
      const dir = Math.floor(rand() * 4) * (Math.PI / 4);
      const len = RUNE_CIRCLE.size * (0.45 + rand() * 0.45);
      // Turn the glyph so it reads facing the centre.
      const c = Math.cos(-a), s = Math.sin(-a);
      const x = cx + gx * c + gz * s, z = cz - gx * s + gz * c;
      batch.put(stroke, glowMaterial, [x, RING_LIFT, z], [0, -a + dir, 0], [RUNE_CIRCLE.stroke, 1, len], { color: GLYPH_GLOW });
    }
  }
}
