/**
 * The centre platform, where the player spawns. A low frustum: flat top,
 * sloped sides, so the player can walk off it and back on.
 */

import { BoxGeometry, RingGeometry } from '@iwsdk/core';
import { CylinderGeometry } from '@iwsdk/core';
import { CENTRE_RING, compassToXZ, GATES, PLATFORM, STONE_AO } from './layout.js';
import { GLOW, glowMaterial, stoneMaterial } from './palette.js';
import { STONE_TILE_METRES } from './textures.js';
import { Batch, composeMatrix } from './util.js';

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
