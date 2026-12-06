/**
 * The floor: a flat paved disc at y = 0 (the aim plane) out to the courtyard
 * wall, plus the darker ground ring from there out to the back of the cliffs.
 *
 * Phase 8: the paving carries the painted flagstone texture (`textures.ts`),
 * with world-space UVs (one tile = `FLOOR_TILE_METRES`), and large soft light
 * and dark patches in its vertex colours so the tile doesn't read as a grid
 * from far away. Still one texture read per pixel (Plan rule 2).
 */

import { BufferAttribute, BufferGeometry, Matrix4, Mesh, RingGeometry } from '@iwsdk/core';
import { FLOOR_RADIUS, FLOOR_SEGMENTS, GROUND_RADIUS, PAVED_RADIUS, PAVING } from './layout.js';
import { darkMaterial, floorMaterial } from './palette.js';
import { FLOOR_TILE_METRES } from './textures.js';
import { Batch, noise2 } from './util.js';


/** Circle and Ring lie in XY facing +Z; this turns them to face +Y (VR_BEST_PRACTICES 5.3). */
const FACE_UP = new Matrix4().makeRotationX(-Math.PI / 2);

/** Brightness of the paving at (x, z): soft patches, a darker band near the wall. */
export function pavingShade(x: number, z: number): number {
  // Offsets only decorrelate the two noise layers.
  const big = noise2(x / PAVING.patchSize + 0.31, z / PAVING.patchSize + 0.17);
  const small = noise2(x / PAVING.detailSize + 0.92, z / PAVING.detailSize + 0.44);
  const n = big * 0.65 + small * 0.35;
  const r = Math.hypot(x, z);
  const beyondFight = r > FLOOR_RADIUS ? PAVING.beyondFight : 1;
  const nearWall = PAVING.wallDark + (1 - PAVING.wallDark) * Math.min(1, (PAVED_RADIUS - r) / PAVING.wallBand);
  return (PAVING.base + PAVING.spread * n) * beyondFight * nearWall;
}

/** The paved floor, its own mesh (textured, vertex-coloured). */
export function buildFloor(): Mesh {
  const geometry: BufferGeometry = new RingGeometry(0, PAVED_RADIUS, PAVING.segments, PAVING.rings);
  geometry.applyMatrix4(FACE_UP);
  const pos = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  // Same layout as position: one RGB triple per vertex.
  const color = new BufferAttribute(new Float32Array(pos.array.length), pos.itemSize);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, x / FLOOR_TILE_METRES, z / FLOOR_TILE_METRES);
    const k = pavingShade(x, z);
    color.setXYZ(i, k, k, k * 0.97); // a touch warm
  }
  geometry.setAttribute('color', color);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const floor = new Mesh(geometry, floorMaterial);
  floor.name = 'Arena floor';
  return floor;
}

/** The ground between the fighting floor and the back of the cliffs. */
export function addOuterGround(batch: Batch): void {
  const ring = new RingGeometry(PAVED_RADIUS, GROUND_RADIUS, FLOOR_SEGMENTS, 1);
  batch.add(ring, darkMaterial, FACE_UP);
}
