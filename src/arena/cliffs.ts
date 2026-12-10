/**
 * The outer cliff wall: overlapping slabs all the way round, so the world has
 * an edge. Graybox boxes for now; noise-shaped rock comes with the art pass.
 */

import { BoxGeometry, Matrix4 } from '@iwsdk/core';
import { CLIFF, compassToXZ, type ArenaLayout, type CliffSpec } from './layout.js';
import { darkMaterial } from './palette.js';
import { Batch, composeMatrix } from './util.js';

const UNIT_BOX = new BoxGeometry(1, 1, 1);

/** Slab transform: inner face on `CLIFF.radius`, long side along the ring. */
function slabMatrix(c: CliffSpec): Matrix4 {
  const [x, z] = compassToXZ(c.angle, CLIFF.radius + CLIFF.thickness / 2);
  // Yaw -angle turns local X along the ring; then the lean tips the top in or
  // out about the slab's own long axis ('YXZ': yaw first).
  return composeMatrix([x, c.height / 2, z], [c.lean, -c.angle, 0], [c.width, c.height, CLIFF.thickness], 'YXZ');
}

export function addCliffs(batch: Batch, layout: ArenaLayout): void {
  for (const c of layout.cliffs) batch.add(UNIT_BOX, darkMaterial, slabMatrix(c));
}

/** The same slabs, for the collider: the wall that stops the player. */
export function cliffBlockers(layout: ArenaLayout): Matrix4[] {
  return layout.cliffs.map(slabMatrix);
}
