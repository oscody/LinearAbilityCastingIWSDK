/**
 * The fighting floor: a flat disc at y = 0 (the aim plane), plus the darker
 * ground ring from its edge out to the back of the cliffs.
 */

import { BufferGeometry, CircleGeometry, Matrix4, Mesh, RingGeometry } from '@iwsdk/core';
import { FLOOR_RADIUS, FLOOR_SEGMENTS, GROUND_RADIUS } from './layout.js';
import { darkMaterial, floorMaterial } from './palette.js';
import { Batch } from './util.js';

/** Circle and Ring lie in XY facing +Z; this turns them to face +Y (VR_BEST_PRACTICES 5.3). */
const FACE_UP = new Matrix4().makeRotationX(-Math.PI / 2);

/** The fighting floor disc, its own mesh so it keeps UVs for a later texture. */
export function buildFloor(): Mesh {
  const geometry: BufferGeometry = new CircleGeometry(FLOOR_RADIUS, FLOOR_SEGMENTS);
  geometry.applyMatrix4(FACE_UP);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const floor = new Mesh(geometry, floorMaterial);
  floor.name = 'Arena floor';
  return floor;
}

/** The ground between the fighting floor and the back of the cliffs. */
export function addOuterGround(batch: Batch): void {
  const ring = new RingGeometry(FLOOR_RADIUS, GROUND_RADIUS, FLOOR_SEGMENTS, 1);
  batch.add(ring, darkMaterial, FACE_UP);
}
