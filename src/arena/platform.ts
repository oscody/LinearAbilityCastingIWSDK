/**
 * The centre platform, where the player spawns. A low frustum: flat top,
 * sloped sides, so the player can walk off it and back on.
 */

import { CylinderGeometry } from '@iwsdk/core';
import { PLATFORM } from './layout.js';
import { stoneMaterial } from './palette.js';
import { Batch } from './util.js';

/** Indexed frustum geometry with its base at y = 0 and its top at `PLATFORM.height`. */
export function platformGeometry(): CylinderGeometry {
  const g = new CylinderGeometry(PLATFORM.radius, PLATFORM.footRadius, PLATFORM.height, PLATFORM.segments);
  g.translate(0, PLATFORM.height / 2, 0);
  return g;
}

export function addPlatform(batch: Batch): void {
  batch.add(platformGeometry(), stoneMaterial);
}
